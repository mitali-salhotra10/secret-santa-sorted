import { randomUUID } from 'node:crypto';
import { createApiHandler } from './app.ts';
import {
  createCognitoVerifierFromConfig,
  type CognitoJwtVerifier
} from './auth/cognitoJwt.ts';
import { validateRuntimeConfig } from './config.ts';
import { DynamoExchangeStore } from './dynamoStore.ts';
import type { ExchangeStore } from './store.ts';

export const MAX_LAMBDA_BODY_BYTES = 1024 * 1024;

export interface ApiGatewayHttpEvent {
  version?: string;
  rawPath?: string;
  requestContext?: {
    requestId?: string;
    stage?: string;
    http?: {
      method?: string;
      path?: string;
    };
  };
  headers?: Record<string, string | undefined>;
  body?: string | null;
  isBase64Encoded?: boolean;
}

export interface ApiGatewayHttpResult {
  statusCode: number;
  headers: Record<string, string>;
  body: string;
}

let cachedLambdaRunner: ((event: ApiGatewayHttpEvent) => Promise<ApiGatewayHttpResult>) | null = null;

export function resetLambdaHandlerForTests(): void {
  cachedLambdaRunner = null;
}

function normalizeGatewayPath(event: ApiGatewayHttpEvent): string {
  const raw = event.rawPath ?? event.requestContext?.http?.path ?? '/';
  const stage = event.requestContext?.stage;
  if (stage && stage !== '$default' && raw.startsWith(`/${stage}/`)) {
    return raw.slice(stage.length + 1);
  }
  return raw;
}

export function createLambdaHandler(options?: {
  env?: Record<string, string | undefined>;
  store?: ExchangeStore;
  cognitoVerifier?: CognitoJwtVerifier;
}) {
  const env = options?.env ?? process.env;
  const config = validateRuntimeConfig(env, 'lambda');
  const store =
    options?.store ??
    new DynamoExchangeStore(config.dynamoTable!, {
      endpoint: config.dynamoEndpoint,
      region: config.awsRegion
    });
  const cognitoVerifier =
    options?.cognitoVerifier ?? createCognitoVerifierFromConfig(config.cognito);

  const api = createApiHandler({
    store,
    storageName: 'dynamodb',
    allowedOrigins: config.allowedOrigins,
    isProduction: config.isProduction,
    liveBenchmarksEnabled: config.liveBenchmarksEnabled,
    publicBenchmarksEnabled: config.publicBenchmarksEnabled,
    adminApiToken: config.adminApiToken,
    authMode: config.authMode,
    cognitoVerifier
  });

  return async function lambdaHandler(event: ApiGatewayHttpEvent): Promise<ApiGatewayHttpResult> {
    const requestId = event.requestContext?.requestId ?? randomUUID();
    const method = event.requestContext?.http?.method ?? 'GET';
    const path = normalizeGatewayPath(event);

    let parsedBody: unknown;
    if (event.body) {
      const rawBuffer = event.isBase64Encoded
        ? Buffer.from(event.body, 'base64')
        : Buffer.from(event.body, 'utf8');

      if (rawBuffer.byteLength > MAX_LAMBDA_BODY_BYTES) {
        return {
          statusCode: 413,
          headers: {
            'Content-Type': 'application/json; charset=utf-8',
            'X-Request-Id': requestId
          },
          body: JSON.stringify({
            error: {
              code: 'PAYLOAD_TOO_LARGE',
              message: 'Request body exceeds 1 MB limit.',
              requestId
            }
          })
        };
      }

      const raw = rawBuffer.toString('utf8').trim();
      if (raw) {
        try {
          parsedBody = JSON.parse(raw);
        } catch {
          return {
            statusCode: 400,
            headers: {
              'Content-Type': 'application/json; charset=utf-8',
              'X-Request-Id': requestId
            },
            body: JSON.stringify({
              error: {
                code: 'INVALID_JSON',
                message: 'Malformed JSON request body.',
                requestId
              }
            })
          };
        }
      }
    }

    const response = await api({
      method,
      path,
      headers: event.headers ?? {},
      body: parsedBody,
      requestId
    });

    return {
      statusCode: response.status,
      headers: response.headers,
      body: response.body === null ? '' : JSON.stringify(response.body)
    };
  };
}

export async function handler(event: ApiGatewayHttpEvent): Promise<ApiGatewayHttpResult> {
  if (!cachedLambdaRunner) {
    cachedLambdaRunner = createLambdaHandler();
  }
  return cachedLambdaRunner(event);
}
