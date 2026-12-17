import { existsSync, readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { runBenchmark } from '../engine/benchmark.ts';
import type { BenchmarkComparisonReport, BenchmarkConfig } from '../engine/benchmark.ts';
import { AppError, ExchangeService } from './service.ts';
import type { ExchangeStore } from './store.ts';

export interface ApiRequest {
  method: string;
  path: string;
  headers: Record<string, string | undefined>;
  body?: unknown;
}

export interface ApiResponse {
  status: number;
  headers: Record<string, string>;
  body: unknown;
}

function getHeader(headers: Record<string, string | undefined>, name: string): string | undefined {
  const target = name.toLowerCase();
  for (const [key, value] of Object.entries(headers)) {
    if (key.toLowerCase() === target) return value;
  }
  return undefined;
}

function extractBearer(headers: Record<string, string | undefined>): string | undefined {
  const auth = getHeader(headers, 'authorization');
  if (!auth) return undefined;
  const match = /^Bearer\s+(.+)$/i.exec(auth.trim());
  return match ? match[1].trim() : undefined;
}

function getOrganizerToken(headers: Record<string, string | undefined>): string | undefined {
  return getHeader(headers, 'x-organizer-token') ?? extractBearer(headers);
}

function getParticipantToken(headers: Record<string, string | undefined>): string | undefined {
  return getHeader(headers, 'x-participant-token') ?? extractBearer(headers);
}

function requireObjectBody(body: unknown): Record<string, unknown> {
  if (!body || typeof body !== 'object' || Array.isArray(body)) {
    throw new AppError(400, 'INVALID_BODY', 'Request body must be a JSON object.');
  }
  return body as Record<string, unknown>;
}

function loadStoredBenchmark(benchmarkPath: string): BenchmarkComparisonReport | null {
  if (!existsSync(benchmarkPath)) return null;
  const raw = readFileSync(benchmarkPath, 'utf8');
  return JSON.parse(raw) as BenchmarkComparisonReport;
}

export interface ApiHandlerOptions {
  store: ExchangeStore;
  storageName?: string;
  benchmarkPath?: string;
  allowedOrigin?: string;
}

export function createApiHandler(options: ApiHandlerOptions) {
  const service = new ExchangeService(options.store);
  const benchmarkPath = options.benchmarkPath ?? resolve(process.cwd(), 'benchmarks/latest.json');
  const allowedOrigin = options.allowedOrigin ?? process.env.ALLOWED_ORIGIN ?? '*';

  function respond(status: number, body: unknown): ApiResponse {
    return {
      status,
      headers: {
        'Content-Type': 'application/json; charset=utf-8',
        'Access-Control-Allow-Origin': allowedOrigin,
        'Access-Control-Allow-Headers': 'Content-Type, Authorization, X-Organizer-Token, X-Participant-Token',
        'Access-Control-Allow-Methods': 'GET, POST, DELETE, OPTIONS',
        'Cache-Control': 'no-store'
      },
      body
    };
  }

  return async function handleApiRequest(req: ApiRequest): Promise<ApiResponse> {
    const method = req.method.toUpperCase();
    const path = req.path.split('?')[0].replace(/\/+$/, '') || '/';

    if (method === 'OPTIONS') {
      return respond(204, null);
    }

    try {
      if (method === 'GET' && path === '/api/health') {
        return respond(200, {
          ok: true,
          storage: options.storageName ?? 'unknown',
          timestamp: new Date().toISOString()
        });
      }

      if (method === 'GET' && path === '/api/benchmarks/latest') {
        const stored = loadStoredBenchmark(benchmarkPath);
        if (stored) {
          return respond(200, { source: 'stored', report: stored });
        }
        const fresh = runBenchmark({ trials: 100, participantCount: 10, repairReadySamples: 100 });
        return respond(200, { source: 'computed', report: fresh });
      }

      if (method === 'POST' && path === '/api/benchmarks/run') {
        const payload = req.body === undefined ? {} : requireObjectBody(req.body);
        const config: BenchmarkConfig = {};
        if (payload.trials !== undefined) {
          if (typeof payload.trials !== 'number' || !Number.isInteger(payload.trials) || payload.trials < 1 || payload.trials > 1000) {
            throw new AppError(400, 'INVALID_INPUT', 'trials must be an integer between 1 and 1000.');
          }
          config.trials = payload.trials;
        }
        if (payload.participantCount !== undefined) {
          if (typeof payload.participantCount !== 'number' || !Number.isInteger(payload.participantCount) || payload.participantCount < 3 || payload.participantCount > 30) {
            throw new AppError(400, 'INVALID_INPUT', 'participantCount must be an integer between 3 and 30.');
          }
          config.participantCount = payload.participantCount;
        }
        if (payload.repairReadySamples !== undefined) {
          if (typeof payload.repairReadySamples !== 'number' || !Number.isInteger(payload.repairReadySamples) || payload.repairReadySamples < 1 || payload.repairReadySamples > 500) {
            throw new AppError(400, 'INVALID_INPUT', 'repairReadySamples must be an integer between 1 and 500.');
          }
          config.repairReadySamples = payload.repairReadySamples;
        }
        if (payload.lockedFraction !== undefined) {
          if (typeof payload.lockedFraction !== 'number' || payload.lockedFraction < 0 || payload.lockedFraction > 1) {
            throw new AppError(400, 'INVALID_INPUT', 'lockedFraction must be between 0 and 1.');
          }
          config.lockedFraction = payload.lockedFraction;
        }
        if (payload.mutualExclusionPairs !== undefined) {
          if (typeof payload.mutualExclusionPairs !== 'number' || !Number.isInteger(payload.mutualExclusionPairs) || payload.mutualExclusionPairs < 0 || payload.mutualExclusionPairs > 10) {
            throw new AppError(400, 'INVALID_INPUT', 'mutualExclusionPairs must be an integer between 0 and 10.');
          }
          config.mutualExclusionPairs = payload.mutualExclusionPairs;
        }
        const report = runBenchmark(config);
        return respond(200, { source: 'live', report });
      }

      if (method === 'GET' && path === '/api/exchanges') {
        const exchanges = await service.listExchanges();
        return respond(200, { exchanges });
      }

      if (method === 'POST' && path === '/api/exchanges') {
        const payload = requireObjectBody(req.body);
        const result = await service.createExchange({
          name: typeof payload.name === 'string' ? payload.name : '',
          details: typeof payload.details === 'string' ? payload.details : ''
        });
        return respond(201, result);
      }

      const exchangeMatch = /^\/api\/exchanges\/([^/]+)$/.exec(path);
      if (exchangeMatch && method === 'GET') {
        const exchange = await service.getExchange(decodeURIComponent(exchangeMatch[1]));
        return respond(200, { exchange });
      }

      const participantsMatch = /^\/api\/exchanges\/([^/]+)\/participants$/.exec(path);
      if (participantsMatch && method === 'POST') {
        const payload = requireObjectBody(req.body);
        const result = await service.addParticipant(
          decodeURIComponent(participantsMatch[1]),
          getOrganizerToken(req.headers),
          { name: typeof payload.name === 'string' ? payload.name : '' }
        );
        return respond(201, result);
      }

      const participantDetailMatch = /^\/api\/exchanges\/([^/]+)\/participants\/([^/]+)$/.exec(path);
      if (participantDetailMatch && method === 'DELETE') {
        const exchange = await service.removeParticipant(
          decodeURIComponent(participantDetailMatch[1]),
          getOrganizerToken(req.headers),
          decodeURIComponent(participantDetailMatch[2])
        );
        return respond(200, { exchange });
      }

      const rotateTokenMatch = /^\/api\/exchanges\/([^/]+)\/participants\/([^/]+)\/rotate-token$/.exec(path);
      if (rotateTokenMatch && method === 'POST') {
        const result = await service.rotateParticipantToken(
          decodeURIComponent(rotateTokenMatch[1]),
          getOrganizerToken(req.headers),
          decodeURIComponent(rotateTokenMatch[2])
        );
        return respond(200, result);
      }

      const exclusionsMatch = /^\/api\/exchanges\/([^/]+)\/exclusions$/.exec(path);
      if (exclusionsMatch && (method === 'POST' || method === 'DELETE')) {
        const payload = requireObjectBody(req.body);
        const input = {
          giverId: typeof payload.giverId === 'string' ? payload.giverId : '',
          recipientId: typeof payload.recipientId === 'string' ? payload.recipientId : '',
          mutual: payload.mutual === true
        };
        const exchange = method === 'POST'
          ? await service.addExclusion(decodeURIComponent(exclusionsMatch[1]), getOrganizerToken(req.headers), input)
          : await service.removeExclusion(decodeURIComponent(exclusionsMatch[1]), getOrganizerToken(req.headers), input);
        return respond(200, { exchange });
      }

      const drawMatch = /^\/api\/exchanges\/([^/]+)\/draw$/.exec(path);
      if (drawMatch && method === 'POST') {
        const payload = req.body === undefined ? {} : requireObjectBody(req.body);
        const samples = payload.samples === undefined ? 200 : Number(payload.samples);
        const exchange = await service.generateDraw(
          decodeURIComponent(drawMatch[1]),
          getOrganizerToken(req.headers),
          { samples }
        );
        return respond(200, { exchange });
      }

      const activateMatch = /^\/api\/exchanges\/([^/]+)\/activate$/.exec(path);
      if (activateMatch && method === 'POST') {
        const exchange = await service.activateExchange(
          decodeURIComponent(activateMatch[1]),
          getOrganizerToken(req.headers)
        );
        return respond(200, { exchange });
      }

      const completeMatch = /^\/api\/exchanges\/([^/]+)\/complete$/.exec(path);
      if (completeMatch && method === 'POST') {
        const exchange = await service.completeExchange(
          decodeURIComponent(completeMatch[1]),
          getOrganizerToken(req.headers)
        );
        return respond(200, { exchange });
      }

      const dropoutsMatch = /^\/api\/exchanges\/([^/]+)\/dropouts$/.exec(path);
      if (dropoutsMatch && method === 'POST') {
        const payload = requireObjectBody(req.body);
        if (typeof payload.participantId !== 'string' || !payload.participantId.trim()) {
          throw new AppError(400, 'INVALID_INPUT', 'participantId is required.');
        }
        const result = await service.processDropout(
          decodeURIComponent(dropoutsMatch[1]),
          getOrganizerToken(req.headers),
          { participantId: payload.participantId.trim() }
        );
        return respond(200, result);
      }

      const assignmentMatch = /^\/api\/exchanges\/([^/]+)\/assignment$/.exec(path);
      if (assignmentMatch && method === 'GET') {
        const assignment = await service.getParticipantAssignment(
          decodeURIComponent(assignmentMatch[1]),
          getParticipantToken(req.headers)
        );
        return respond(200, { assignment });
      }

      const lockMatch = /^\/api\/exchanges\/([^/]+)\/lock$/.exec(path);
      if (lockMatch && method === 'POST') {
        const payload = requireObjectBody(req.body);
        if (typeof payload.locked !== 'boolean') {
          throw new AppError(400, 'INVALID_INPUT', 'locked must be a boolean.');
        }
        const assignment = await service.setGiftLock(
          decodeURIComponent(lockMatch[1]),
          getParticipantToken(req.headers),
          payload.locked
        );
        return respond(200, { assignment });
      }

      return respond(404, {
        error: {
          code: 'NOT_FOUND',
          message: `No route matches ${method} ${path}`
        }
      });
    } catch (error) {
      if (error instanceof AppError) {
        return respond(error.statusCode, {
          error: {
            code: error.code,
            message: error.message
          }
        });
      }
      const message = error instanceof Error ? error.message : 'Internal server error.';
      return respond(500, {
        error: {
          code: 'INTERNAL_ERROR',
          message
        }
      });
    }
  };
}
