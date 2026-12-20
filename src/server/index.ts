import { randomUUID } from 'node:crypto';
import { createServer, type IncomingMessage, type ServerResponse } from 'node:http';
import { existsSync, readFileSync, statSync } from 'node:fs';
import { extname, join, resolve } from 'node:path';
import { createApiHandler } from './app.ts';
import {
  createCognitoVerifierFromConfig,
  type CognitoJwtVerifier
} from './auth/cognitoJwt.ts';
import { validateRuntimeConfig, type AuthMode } from './config.ts';
import { DynamoExchangeStore } from './dynamoStore.ts';
import { FileExchangeStore, MemoryExchangeStore } from './store.ts';

export const MAX_BODY_BYTES = 1024 * 1024;

function readJsonBody(req: IncomingMessage): Promise<unknown> {
  return new Promise((resolvePromise, rejectPromise) => {
    const chunks: Buffer[] = [];
    let size = 0;

    req.on('data', (chunk: Buffer) => {
      size += chunk.length;
      if (size > MAX_BODY_BYTES) {
        rejectPromise(new Error('PAYLOAD_TOO_LARGE'));
        req.destroy();
        return;
      }
      chunks.push(chunk);
    });

    req.on('end', () => {
      if (chunks.length === 0) {
        resolvePromise(undefined);
        return;
      }
      const raw = Buffer.concat(chunks).toString('utf8').trim();
      if (!raw) {
        resolvePromise(undefined);
        return;
      }
      try {
        resolvePromise(JSON.parse(raw));
      } catch {
        rejectPromise(new Error('INVALID_JSON'));
      }
    });

    req.on('error', rejectPromise);
  });
}

const MIME_TYPES: Record<string, string> = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'application/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.svg': 'image/svg+xml',
  '.png': 'image/png',
  '.jpg': 'image/jpeg',
  '.webp': 'image/webp',
  '.ico': 'image/x-icon'
};

function tryServeStatic(distDir: string, reqPath: string, res: ServerResponse): boolean {
  const safePath = reqPath === '/' ? '/index.html' : reqPath;
  const target = resolve(distDir, `.${safePath}`);
  if (!target.startsWith(distDir)) return false;

  const filePath =
    existsSync(target) && statSync(target).isFile() ? target : join(distDir, 'index.html');

  if (!existsSync(filePath)) return false;
  const ext = extname(filePath);
  res.writeHead(200, { 'Content-Type': MIME_TYPES[ext] ?? 'application/octet-stream' });
  res.end(readFileSync(filePath));
  return true;
}

export function createNodeServer(options?: {
  storage?: 'memory' | 'file' | 'dynamodb';
  dataDir?: string;
  dynamoTable?: string;
  dynamoEndpoint?: string;
  awsRegion?: string;
  serveStatic?: boolean;
  distDir?: string;
  allowedOrigins?: string[];
  isProduction?: boolean;
  liveBenchmarksEnabled?: boolean;
  adminApiToken?: string;
  authMode?: AuthMode;
  cognitoVerifier?: CognitoJwtVerifier;
}) {
  const config = validateRuntimeConfig(
    {
      ...process.env,
      ...(options?.storage ? { STORAGE_DRIVER: options.storage } : {}),
      ...(options?.dataDir ? { DATA_DIR: options.dataDir } : {}),
      ...(options?.dynamoTable ? { DYNAMODB_TABLE: options.dynamoTable } : {}),
      ...(options?.dynamoEndpoint ? { DYNAMODB_ENDPOINT: options.dynamoEndpoint } : {}),
      ...(options?.awsRegion ? { AWS_REGION: options.awsRegion } : {}),
      ...(options?.authMode ? { AUTH_MODE: options.authMode } : {}),
      ...(options?.serveStatic !== undefined ? { SERVE_STATIC: String(options.serveStatic) } : {}),
      ...(options?.isProduction !== undefined
        ? { NODE_ENV: options.isProduction ? 'production' : 'development' }
        : {})
    },
    'node'
  );

  const store =
    config.storageDriver === 'memory'
      ? new MemoryExchangeStore()
      : config.storageDriver === 'dynamodb'
        ? new DynamoExchangeStore(config.dynamoTable!, {
            endpoint: config.dynamoEndpoint,
            region: config.awsRegion
          })
        : new FileExchangeStore(config.dataDir);

  const cognitoVerifier =
    options?.cognitoVerifier ?? createCognitoVerifierFromConfig(config.cognito);

  const handleApi = createApiHandler({
    store,
    storageName: config.storageDriver,
    allowedOrigins: options?.allowedOrigins ?? config.allowedOrigins,
    isProduction: options?.isProduction ?? config.isProduction,
    liveBenchmarksEnabled: options?.liveBenchmarksEnabled ?? config.liveBenchmarksEnabled,
    publicBenchmarksEnabled: config.publicBenchmarksEnabled,
    adminApiToken: options?.adminApiToken ?? config.adminApiToken,
    authMode: options?.authMode ?? config.authMode,
    cognitoVerifier
  });

  const distDir = resolve(options?.distDir ?? resolve(process.cwd(), 'dist'));

  return createServer(async (req, res) => {
    const requestId = randomUUID();
    const urlPath = (req.url ?? '/').split('?')[0];

    if (urlPath.startsWith('/api/')) {
      let parsedBody: unknown;
      try {
        parsedBody = await readJsonBody(req);
      } catch (err) {
        const msg = err instanceof Error ? err.message : '';
        const status = msg === 'PAYLOAD_TOO_LARGE' ? 413 : 400;
        const code = status === 413 ? 'PAYLOAD_TOO_LARGE' : 'INVALID_JSON';
        res.writeHead(status, {
          'Content-Type': 'application/json; charset=utf-8',
          'X-Request-Id': requestId
        });
        res.end(
          JSON.stringify({
            error: {
              code,
              message:
                status === 413 ? 'Request body exceeds 1 MB limit.' : 'Malformed JSON request body.',
              requestId
            }
          })
        );
        return;
      }

      const headers: Record<string, string | undefined> = {};
      for (const [k, v] of Object.entries(req.headers)) {
        headers[k] = Array.isArray(v) ? v[0] : v;
      }

      const result = await handleApi({
        method: req.method ?? 'GET',
        path: urlPath,
        headers,
        body: parsedBody,
        requestId
      });

      res.writeHead(result.status, result.headers);
      res.end(result.body === null ? '' : JSON.stringify(result.body));
      return;
    }

    if (config.serveStatic && tryServeStatic(distDir, urlPath, res)) {
      return;
    }

    res.writeHead(404, {
      'Content-Type': 'application/json; charset=utf-8',
      'X-Request-Id': requestId
    });
    res.end(
      JSON.stringify({ error: { code: 'NOT_FOUND', message: 'Not found.', requestId } })
    );
  });
}

const isEntrypoint =
  process.argv[1] && resolve(process.argv[1]) === resolve(import.meta.filename);
if (isEntrypoint) {
  const config = validateRuntimeConfig(process.env, 'node');
  const server = createNodeServer();
  server.listen(config.port, () => {
    console.log(
      JSON.stringify({
        level: 'info',
        event: 'server_started',
        port: config.port,
        storage: config.storageDriver
      })
    );
  });
}
