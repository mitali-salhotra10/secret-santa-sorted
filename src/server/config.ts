export type AuthMode = 'token' | 'hybrid' | 'cognito';

export interface CognitoAuthConfig {
  region: string;
  userPoolId?: string;
  issuer: string;
  audience: string;
  jwksUri: string;
}

export interface RuntimeConfig {
  isProduction: boolean;
  isSamLocal: boolean;
  storageDriver: 'memory' | 'file' | 'dynamodb';
  port: number;
  dataDir?: string;
  dynamoTable?: string;
  dynamoEndpoint?: string;
  awsRegion?: string;
  allowedOrigins: string[];
  liveBenchmarksEnabled: boolean;
  publicBenchmarksEnabled: boolean;
  adminApiToken?: string;
  serveStatic: boolean;
  authMode: AuthMode;
  cognito?: CognitoAuthConfig;
}

export function isProductionEnv(env: Record<string, string | undefined> = process.env): boolean {
  const isSamLocal = env.AWS_SAM_LOCAL === 'true';
  if (isSamLocal) {
    return env.NODE_ENV === 'production';
  }
  return env.NODE_ENV === 'production' || Boolean(env.AWS_LAMBDA_FUNCTION_NAME);
}

export function parseAllowedOrigins(
  rawOrigin: string | undefined,
  production: boolean
): string[] {
  const trimmed = rawOrigin?.trim();
  if (!trimmed) {
    if (production) {
      throw new Error(
        'CONFIG_ERROR: ALLOWED_ORIGIN must be explicitly set in production and cannot default to "*".'
      );
    }
    return ['http://localhost:5173', 'http://127.0.0.1:5173'];
  }

  const parts = trimmed
    .split(',')
    .map(item => item.trim())
    .filter(Boolean);

  if (parts.length === 0) {
    throw new Error('CONFIG_ERROR: ALLOWED_ORIGIN cannot be empty.');
  }

  if (parts.includes('*')) {
    if (production) {
      throw new Error('CONFIG_ERROR: Wildcard "*" ALLOWED_ORIGIN is forbidden in production.');
    }
    return ['*'];
  }

  for (const origin of parts) {
    let parsed: URL;
    try {
      parsed = new URL(origin);
    } catch {
      throw new Error(`CONFIG_ERROR: Invalid ALLOWED_ORIGIN URL "${origin}".`);
    }
    if (parsed.protocol !== 'http:' && parsed.protocol !== 'https:') {
      throw new Error(`CONFIG_ERROR: ALLOWED_ORIGIN "${origin}" must use http or https.`);
    }
    if (production && parsed.protocol !== 'https:') {
      throw new Error(`CONFIG_ERROR: Production ALLOWED_ORIGIN "${origin}" must use https.`);
    }
  }

  return parts.map(origin => new URL(origin).origin);
}

function parseOptionalHttpUrl(
  raw: string | undefined,
  label: string,
  requireHttps: boolean
): string | undefined {
  const trimmed = raw?.trim();
  if (!trimmed) return undefined;

  let parsed: URL;
  try {
    parsed = new URL(trimmed);
  } catch {
    throw new Error(`CONFIG_ERROR: Invalid ${label} URL "${trimmed}".`);
  }
  if (parsed.protocol !== 'http:' && parsed.protocol !== 'https:') {
    throw new Error(`CONFIG_ERROR: ${label} "${trimmed}" must use http or https.`);
  }
  if (requireHttps && parsed.protocol !== 'https:') {
    throw new Error(`CONFIG_ERROR: Production ${label} "${trimmed}" must use https.`);
  }
  return trimmed.replace(/\/+$/, '');
}

function parseCognitoConfig(
  env: Record<string, string | undefined>,
  awsRegion: string | undefined,
  requireHttps: boolean
): { authMode: AuthMode; cognito?: CognitoAuthConfig } {
  const userPoolId = env.COGNITO_USER_POOL_ID?.trim() || undefined;
  const audience =
    env.COGNITO_AUDIENCE?.trim() || env.COGNITO_CLIENT_ID?.trim() || undefined;
  const explicitIssuer = parseOptionalHttpUrl(env.COGNITO_ISSUER, 'COGNITO_ISSUER', requireHttps);
  const explicitJwksUri = parseOptionalHttpUrl(
    env.COGNITO_JWKS_URI,
    'COGNITO_JWKS_URI',
    requireHttps
  );

  const hasAnyCognitoSetting = Boolean(
    userPoolId || audience || explicitIssuer || explicitJwksUri
  );

  const rawAuthMode = env.AUTH_MODE?.trim().toLowerCase();
  let authMode: AuthMode;
  if (!rawAuthMode) {
    authMode = hasAnyCognitoSetting ? 'hybrid' : 'token';
  } else if (rawAuthMode === 'token' || rawAuthMode === 'hybrid' || rawAuthMode === 'cognito') {
    authMode = rawAuthMode;
  } else {
    throw new Error(`CONFIG_ERROR: Unsupported AUTH_MODE "${rawAuthMode}".`);
  }

  if (authMode === 'token' && !hasAnyCognitoSetting) {
    return { authMode };
  }

  if (!hasAnyCognitoSetting && (authMode === 'hybrid' || authMode === 'cognito')) {
    throw new Error(
      `CONFIG_ERROR: AUTH_MODE="${authMode}" requires COGNITO_USER_POOL_ID (or COGNITO_ISSUER) and COGNITO_CLIENT_ID / COGNITO_AUDIENCE.`
    );
  }

  if (!audience) {
    throw new Error(
      'CONFIG_ERROR: COGNITO_CLIENT_ID or COGNITO_AUDIENCE is required when Cognito auth is configured.'
    );
  }

  const inferredPoolRegion =
    userPoolId && userPoolId.includes('_') ? userPoolId.split('_')[0] : undefined;
  const region =
    env.COGNITO_REGION?.trim() || awsRegion || inferredPoolRegion || 'us-east-1';

  const issuer =
    explicitIssuer ??
    (userPoolId
      ? `https://cognito-idp.${region}.amazonaws.com/${userPoolId}`
      : undefined);
  if (!issuer) {
    throw new Error(
      'CONFIG_ERROR: COGNITO_USER_POOL_ID or COGNITO_ISSUER must be set when Cognito auth is configured.'
    );
  }

  const jwksUri = explicitJwksUri ?? `${issuer}/.well-known/jwks.json`;

  return {
    authMode,
    cognito: {
      region,
      ...(userPoolId ? { userPoolId } : {}),
      issuer,
      audience,
      jwksUri
    }
  };
}

export function validateRuntimeConfig(
  env: Record<string, string | undefined> = process.env,
  runtime: 'node' | 'lambda' = 'node'
): RuntimeConfig {
  const isSamLocal = env.AWS_SAM_LOCAL === 'true';
  const production = isProductionEnv(env);
  const allowedOrigins = parseAllowedOrigins(env.ALLOWED_ORIGIN, production);
  const awsRegion = env.AWS_REGION?.trim() || env.AWS_DEFAULT_REGION?.trim() || undefined;

  let storageDriver: 'memory' | 'file' | 'dynamodb';
  if (runtime === 'lambda') {
    storageDriver = 'dynamodb';
  } else {
    const rawDriver = (env.STORAGE_DRIVER ?? 'file').trim().toLowerCase();
    if (rawDriver !== 'memory' && rawDriver !== 'file' && rawDriver !== 'dynamodb') {
      throw new Error(`CONFIG_ERROR: Unsupported STORAGE_DRIVER "${rawDriver}".`);
    }
    storageDriver = rawDriver;
  }

  const dynamoTable = env.DYNAMODB_TABLE?.trim();
  if (storageDriver === 'dynamodb' && !dynamoTable) {
    throw new Error(
      'CONFIG_ERROR: DYNAMODB_TABLE must be configured when using DynamoDB/Lambda storage.'
    );
  }

  const dynamoEndpoint = parseOptionalHttpUrl(
    env.DYNAMODB_ENDPOINT,
    'DYNAMODB_ENDPOINT',
    production && !isSamLocal
  );

  const rawPort = env.PORT ?? '3001';
  const port = Number(rawPort);
  if (!Number.isInteger(port) || port < 1 || port > 65535) {
    throw new Error(`CONFIG_ERROR: Invalid PORT "${rawPort}".`);
  }

  const liveBenchmarksEnabled = production
    ? env.ENABLE_LIVE_BENCHMARKS === 'true'
    : env.ENABLE_LIVE_BENCHMARKS !== 'false';

  const adminApiToken = env.ADMIN_API_TOKEN?.trim() || undefined;
  if (production && liveBenchmarksEnabled && !adminApiToken) {
    throw new Error(
      'CONFIG_ERROR: ADMIN_API_TOKEN is required when ENABLE_LIVE_BENCHMARKS=true in production.'
    );
  }

  const { authMode, cognito } = parseCognitoConfig(
    env,
    awsRegion,
    production && !isSamLocal
  );

  return {
    isProduction: production,
    isSamLocal,
    storageDriver,
    port,
    dataDir: env.DATA_DIR,
    dynamoTable,
    dynamoEndpoint,
    awsRegion,
    allowedOrigins,
    liveBenchmarksEnabled,
    publicBenchmarksEnabled: env.EXPOSE_PUBLIC_BENCHMARKS !== 'false',
    adminApiToken,
    serveStatic: env.SERVE_STATIC === 'true',
    authMode,
    ...(cognito ? { cognito } : {})
  };
}
