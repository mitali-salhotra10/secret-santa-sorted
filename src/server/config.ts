export interface RuntimeConfig {
  isProduction: boolean;
  storageDriver: 'memory' | 'file' | 'dynamodb';
  port: number;
  dataDir?: string;
  dynamoTable?: string;
  allowedOrigins: string[];
  liveBenchmarksEnabled: boolean;
  publicBenchmarksEnabled: boolean;
  adminApiToken?: string;
  serveStatic: boolean;
}

export function isProductionEnv(env: Record<string, string | undefined> = process.env): boolean {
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

export function validateRuntimeConfig(
  env: Record<string, string | undefined> = process.env,
  runtime: 'node' | 'lambda' = 'node'
): RuntimeConfig {
  const production = isProductionEnv(env);
  const allowedOrigins = parseAllowedOrigins(env.ALLOWED_ORIGIN, production);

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

  return {
    isProduction: production,
    storageDriver,
    port,
    dataDir: env.DATA_DIR,
    dynamoTable,
    allowedOrigins,
    liveBenchmarksEnabled,
    publicBenchmarksEnabled: env.EXPOSE_PUBLIC_BENCHMARKS !== 'false',
    adminApiToken,
    serveStatic: env.SERVE_STATIC === 'true'
  };
}
