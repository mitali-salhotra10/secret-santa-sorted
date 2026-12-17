import { createServer, type IncomingMessage, type ServerResponse } from 'node:http';
import { existsSync, readFileSync, statSync } from 'node:fs';
import { extname, join, resolve } from 'node:path';
import { createApiHandler } from './app.ts';
import { FileExchangeStore, MemoryExchangeStore } from './store.ts';

const MAX_BODY_BYTES = 1024 * 1024;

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
  '.ico': 'image/x-icon'
};

function tryServeStatic(distDir: string, reqPath: string, res: ServerResponse): boolean {
  const safePath = reqPath === '/' ? '/index.html' : reqPath;
  const target = resolve(distDir, `.${safePath}`);
  if (!target.startsWith(distDir)) return false;

  const filePath = existsSync(target) && statSync(target).isFile()
    ? target
    : join(distDir, 'index.html');

  if (!existsSync(filePath)) return false;
  const ext = extname(filePath);
  res.writeHead(200, { 'Content-Type': MIME_TYPES[ext] ?? 'application/octet-stream' });
  res.end(readFileSync(filePath));
  return true;
}

export function createNodeServer(options?: {
  storage?: 'memory' | 'file';
  dataDir?: string;
  serveStatic?: boolean;
  distDir?: string;
}) {
  const storageMode = options?.storage ?? (process.env.STORAGE_DRIVER === 'memory' ? 'memory' : 'file');
  const store = storageMode === 'memory'
    ? new MemoryExchangeStore()
    : new FileExchangeStore(options?.dataDir ?? process.env.DATA_DIR);

  const handleApi = createApiHandler({
    store,
    storageName: storageMode
  });

  const serveStatic = options?.serveStatic ?? process.env.SERVE_STATIC === 'true';
  const distDir = resolve(options?.distDir ?? resolve(process.cwd(), 'dist'));

  return createServer(async (req, res) => {
    const urlPath = (req.url ?? '/').split('?')[0];

    if (urlPath.startsWith('/api/')) {
      let parsedBody: unknown;
      try {
        parsedBody = await readJsonBody(req);
      } catch (err) {
        const msg = err instanceof Error ? err.message : '';
        const status = msg === 'PAYLOAD_TOO_LARGE' ? 413 : 400;
        res.writeHead(status, { 'Content-Type': 'application/json; charset=utf-8' });
        res.end(JSON.stringify({
          error: {
            code: status === 413 ? 'PAYLOAD_TOO_LARGE' : 'INVALID_JSON',
            message: status === 413 ? 'Request body too large.' : 'Malformed JSON request body.'
          }
        }));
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
        body: parsedBody
      });

      res.writeHead(result.status, result.headers);
      res.end(result.body === null ? '' : JSON.stringify(result.body));
      return;
    }

    if (serveStatic && tryServeStatic(distDir, urlPath, res)) {
      return;
    }

    res.writeHead(404, { 'Content-Type': 'application/json; charset=utf-8' });
    res.end(JSON.stringify({ error: { code: 'NOT_FOUND', message: 'Not found.' } }));
  });
}

const isEntrypoint = process.argv[1] && resolve(process.argv[1]) === resolve(import.meta.filename);
if (isEntrypoint) {
  const port = Number(process.env.PORT ?? 3001);
  const server = createNodeServer();
  server.listen(port, () => {
    console.log(`Secret Santa, Sorted API listening on http://localhost:${port}`);
  });
}
