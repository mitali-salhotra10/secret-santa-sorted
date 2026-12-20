import { randomUUID } from 'node:crypto';
import { existsSync, readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { runBenchmark } from '../engine/benchmark.ts';
import type { BenchmarkComparisonReport, BenchmarkConfig } from '../engine/benchmark.ts';
import { isProductionEnv, parseAllowedOrigins, type AuthMode } from './config.ts';
import {
  isJwtLike,
  type CognitoJwtVerifier,
  type VerifiedJwtIdentity
} from './auth/cognitoJwt.ts';
import { AppError } from './errors.ts';
import { defaultServerLogger, type ServerLogger } from './logger.ts';
import { hashToken, verifyToken } from './security.ts';
import { ExchangeService } from './service.ts';
import type { ExchangeStore } from './store.ts';

export interface ApiRequest {
  method: string;
  path: string;
  headers: Record<string, string | undefined>;
  body?: unknown;
  requestId?: string;
}

export interface ApiResponse {
  status: number;
  headers: Record<string, string>;
  body: unknown;
}

const ALLOWED_METHODS = new Set(['GET', 'POST', 'DELETE', 'OPTIONS']);
const SAFE_ID_PATTERN = /^[A-Za-z0-9_-]{1,128}$/;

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

function getOrganizerToken(
  headers: Record<string, string | undefined>,
  bearerFallback?: string
): string | undefined {
  return getHeader(headers, 'x-organizer-token') ?? bearerFallback;
}

function getParticipantToken(
  headers: Record<string, string | undefined>,
  bearerFallback?: string
): string | undefined {
  return getHeader(headers, 'x-participant-token') ?? bearerFallback;
}

function requireObjectBody(body: unknown): Record<string, unknown> {
  if (!body || typeof body !== 'object' || Array.isArray(body)) {
    throw new AppError(400, 'INVALID_BODY', 'Request body must be a JSON object.');
  }
  return body as Record<string, unknown>;
}

function validateRouteId(raw: string, label: string): string {
  let decoded: string;
  try {
    decoded = decodeURIComponent(raw);
  } catch {
    throw new AppError(400, 'INVALID_PARAMETER', `Malformed ${label}.`);
  }
  if (!SAFE_ID_PATTERN.test(decoded)) {
    throw new AppError(400, 'INVALID_PARAMETER', `Invalid ${label} format.`);
  }
  return decoded;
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
  allowedOrigins?: string[];
  isProduction?: boolean;
  liveBenchmarksEnabled?: boolean;
  publicBenchmarksEnabled?: boolean;
  adminApiToken?: string;
  authMode?: AuthMode;
  cognitoVerifier?: CognitoJwtVerifier;
  logger?: ServerLogger;
}

export function createApiHandler(options: ApiHandlerOptions) {
  const service = new ExchangeService(options.store);
  const benchmarkPath = options.benchmarkPath ?? resolve(process.cwd(), 'benchmarks/latest.json');
  const isProduction = options.isProduction ?? isProductionEnv(process.env);
  const allowedOrigins =
    options.allowedOrigins ??
    parseAllowedOrigins(options.allowedOrigin ?? process.env.ALLOWED_ORIGIN, isProduction);
  const liveBenchmarksEnabled =
    options.liveBenchmarksEnabled ??
    (isProduction
      ? process.env.ENABLE_LIVE_BENCHMARKS === 'true'
      : process.env.ENABLE_LIVE_BENCHMARKS !== 'false');
  const publicBenchmarksEnabled =
    options.publicBenchmarksEnabled ?? process.env.EXPOSE_PUBLIC_BENCHMARKS !== 'false';
  const adminApiToken = options.adminApiToken ?? process.env.ADMIN_API_TOKEN?.trim();
  const adminTokenHash = adminApiToken ? hashToken(adminApiToken) : null;
  const authMode: AuthMode =
    options.authMode ?? (options.cognitoVerifier ? 'hybrid' : 'token');
  const cognitoVerifier = options.cognitoVerifier;
  const logger = options.logger ?? defaultServerLogger;

  function resolveCorsOrigin(requestOrigin: string | undefined): {
    allowed: boolean;
    headerValue: string | null;
  } {
    if (allowedOrigins.includes('*')) {
      return { allowed: true, headerValue: '*' };
    }
    if (!requestOrigin) {
      // Non-browser / same-origin requests without Origin header do not fail CORS.
      return { allowed: true, headerValue: null };
    }
    if (allowedOrigins.includes(requestOrigin)) {
      return { allowed: true, headerValue: requestOrigin };
    }
    return { allowed: false, headerValue: null };
  }

  function buildHeaders(
    requestId: string,
    corsHeaderValue: string | null
  ): Record<string, string> {
    const headers: Record<string, string> = {
      'Content-Type': 'application/json; charset=utf-8',
      'X-Request-Id': requestId,
      'Cache-Control': 'no-store',
      'X-Content-Type-Options': 'nosniff'
    };
    if (corsHeaderValue) {
      headers['Access-Control-Allow-Origin'] = corsHeaderValue;
      headers['Access-Control-Allow-Headers'] =
        'Content-Type, Authorization, X-Organizer-Token, X-Participant-Token, X-Admin-Token';
      headers['Access-Control-Allow-Methods'] = 'GET, POST, DELETE, OPTIONS';
      if (corsHeaderValue !== '*') {
        headers.Vary = 'Origin';
      }
    }
    return headers;
  }

  return async function handleApiRequest(req: ApiRequest): Promise<ApiResponse> {
    const startedAt = Date.now();
    const requestId = req.requestId ?? randomUUID();
    const method = req.method.toUpperCase();
    const path = req.path.split('?')[0].replace(/\/+$/, '') || '/';
    const requestOrigin = getHeader(req.headers, 'origin');
    const cors = resolveCorsOrigin(requestOrigin);

    function finish(status: number, body: unknown, errorCode?: string): ApiResponse {
      logger.log({
        level: status >= 500 ? 'error' : status >= 400 ? 'warn' : 'info',
        timestamp: new Date().toISOString(),
        requestId,
        method,
        path,
        status,
        durationMs: Date.now() - startedAt,
        ...(errorCode ? { errorCode } : {})
      });
      return {
        status,
        headers: buildHeaders(requestId, cors.headerValue),
        body
      };
    }

    if (method === 'OPTIONS') {
      if (!cors.allowed) {
        return finish(
          403,
          { error: { code: 'CORS_FORBIDDEN', message: 'Origin is not allowed.', requestId } },
          'CORS_FORBIDDEN'
        );
      }
      return finish(204, null);
    }

    if (!ALLOWED_METHODS.has(method)) {
      return finish(
        405,
        {
          error: {
            code: 'METHOD_NOT_ALLOWED',
            message: `HTTP method ${method} is not supported.`,
            requestId
          }
        },
        'METHOD_NOT_ALLOWED'
      );
    }

    if (!cors.allowed && requestOrigin) {
      return finish(
        403,
        { error: { code: 'CORS_FORBIDDEN', message: 'Origin is not allowed.', requestId } },
        'CORS_FORBIDDEN'
      );
    }

    try {
      if (method === 'GET' && path === '/api/health') {
        return finish(200, {
          data: {
            ok: true,
            storage: options.storageName ?? 'unknown',
            environment: isProduction ? 'production' : 'development',
            timestamp: new Date().toISOString()
          },
          requestId
        });
      }

      const explicitOrganizerHeader = getHeader(req.headers, 'x-organizer-token')?.trim();
      const explicitParticipantHeader = getHeader(req.headers, 'x-participant-token')?.trim();
      const rawBearer = extractBearer(req.headers);
      let verifiedIdentity: VerifiedJwtIdentity | undefined;
      let bearerFallbackToken: string | undefined = authMode === 'cognito' ? undefined : rawBearer;

      if (rawBearer && cognitoVerifier && (authMode === 'cognito' || isJwtLike(rawBearer))) {
        verifiedIdentity = await cognitoVerifier.verifyToken(rawBearer);
        bearerFallbackToken = undefined;
      } else if (authMode === 'cognito' && rawBearer) {
        throw new AppError(401, 'INVALID_TOKEN', 'A valid Cognito JWT bearer token is required.');
      }

      if (authMode === 'cognito' && path.startsWith('/api/exchanges')) {
        if (explicitOrganizerHeader || explicitParticipantHeader) {
          throw new AppError(
            403,
            'FORBIDDEN',
            'Legacy organizer/participant token headers are disabled when AUTH_MODE=cognito.'
          );
        }
        if (!verifiedIdentity) {
          throw new AppError(
            401,
            'UNAUTHORIZED',
            'Cognito JWT bearer token is required.'
          );
        }
      }

      if (
        explicitOrganizerHeader &&
        bearerFallbackToken &&
        explicitOrganizerHeader !== bearerFallbackToken
      ) {
        throw new AppError(403, 'FORBIDDEN', 'Conflicting organizer authentication credentials.');
      }

      if (
        explicitParticipantHeader &&
        bearerFallbackToken &&
        explicitParticipantHeader !== bearerFallbackToken
      ) {
        throw new AppError(403, 'FORBIDDEN', 'Conflicting participant authentication credentials.');
      }

      const organizerToken =
        authMode === 'cognito'
          ? undefined
          : getOrganizerToken(req.headers, bearerFallbackToken);
      const participantToken =
        authMode === 'cognito'
          ? undefined
          : getParticipantToken(req.headers, bearerFallbackToken);

      if (method === 'GET' && path === '/api/benchmarks/latest') {
        if (!publicBenchmarksEnabled) {
          throw new AppError(403, 'BENCHMARK_DISABLED', 'Public benchmark endpoint is disabled.');
        }
        const capability = {
          liveBenchmarksEnabled,
          liveBenchmarkRequiresAdmin: Boolean(adminTokenHash)
        };
        const stored = loadStoredBenchmark(benchmarkPath);
        if (stored) {
          return finish(200, { data: { source: 'stored', report: stored, ...capability }, requestId });
        }
        const fresh = runBenchmark({ trials: 100, participantCount: 10, repairReadySamples: 100 });
        return finish(200, { data: { source: 'computed', report: fresh, ...capability }, requestId });
      }

      if (method === 'POST' && path === '/api/benchmarks/run') {
        if (!liveBenchmarksEnabled) {
          throw new AppError(
            403,
            'BENCHMARK_DISABLED',
            'Live benchmark execution is disabled in production.'
          );
        }
        if (adminTokenHash) {
          const providedAdmin = getHeader(req.headers, 'x-admin-token');
          const hasAdminToken = Boolean(providedAdmin && verifyToken(providedAdmin, adminTokenHash));
          const hasAdminClaim = Boolean(verifiedIdentity?.roles.includes('admin'));
          if (!hasAdminToken && !hasAdminClaim) {
            throw new AppError(
              403,
              'FORBIDDEN',
              'Valid X-Admin-Token is required to execute live benchmarks.'
            );
          }
        }
        const payload = req.body === undefined ? {} : requireObjectBody(req.body);
        const config: BenchmarkConfig = {};
        if (payload.trials !== undefined) {
          if (
            typeof payload.trials !== 'number' ||
            !Number.isInteger(payload.trials) ||
            payload.trials < 1 ||
            payload.trials > 500
          ) {
            throw new AppError(400, 'INVALID_INPUT', 'trials must be an integer between 1 and 500.');
          }
          config.trials = payload.trials;
        }
        if (payload.participantCount !== undefined) {
          if (
            typeof payload.participantCount !== 'number' ||
            !Number.isInteger(payload.participantCount) ||
            payload.participantCount < 3 ||
            payload.participantCount > 25
          ) {
            throw new AppError(
              400,
              'INVALID_INPUT',
              'participantCount must be an integer between 3 and 25.'
            );
          }
          config.participantCount = payload.participantCount;
        }
        if (payload.repairReadySamples !== undefined) {
          if (
            typeof payload.repairReadySamples !== 'number' ||
            !Number.isInteger(payload.repairReadySamples) ||
            payload.repairReadySamples < 1 ||
            payload.repairReadySamples > 300
          ) {
            throw new AppError(
              400,
              'INVALID_INPUT',
              'repairReadySamples must be an integer between 1 and 300.'
            );
          }
          config.repairReadySamples = payload.repairReadySamples;
        }
        if (payload.lockedFraction !== undefined) {
          if (
            typeof payload.lockedFraction !== 'number' ||
            Number.isNaN(payload.lockedFraction) ||
            payload.lockedFraction < 0 ||
            payload.lockedFraction > 1
          ) {
            throw new AppError(400, 'INVALID_INPUT', 'lockedFraction must be between 0 and 1.');
          }
          config.lockedFraction = payload.lockedFraction;
        }
        if (payload.mutualExclusionPairs !== undefined) {
          if (
            typeof payload.mutualExclusionPairs !== 'number' ||
            !Number.isInteger(payload.mutualExclusionPairs) ||
            payload.mutualExclusionPairs < 0 ||
            payload.mutualExclusionPairs > 10
          ) {
            throw new AppError(
              400,
              'INVALID_INPUT',
              'mutualExclusionPairs must be an integer between 0 and 10.'
            );
          }
          config.mutualExclusionPairs = payload.mutualExclusionPairs;
        }
        const report = runBenchmark(config);
        return finish(200, { data: { source: 'live', report }, requestId });
      }

      if (method === 'POST' && path === '/api/exchanges') {
        if (authMode === 'cognito' && !verifiedIdentity) {
          throw new AppError(
            401,
            'UNAUTHORIZED',
            'Cognito JWT bearer token is required to create an exchange.'
          );
        }
        const payload = requireObjectBody(req.body);
        if (typeof payload.name !== 'string') {
          throw new AppError(400, 'INVALID_INPUT', 'name must be a string.');
        }
        if (payload.details !== undefined && typeof payload.details !== 'string') {
          throw new AppError(400, 'INVALID_INPUT', 'details must be a string.');
        }
        const result = await service.createExchange({
          name: payload.name,
          details: payload.details ?? '',
          organizerIdentity: verifiedIdentity
        });
        return finish(201, { data: result, requestId });
      }

      const exchangeMatch = /^\/api\/exchanges\/([^/]+)$/.exec(path);
      if (exchangeMatch && method === 'GET') {
        const exchangeId = validateRouteId(exchangeMatch[1], 'exchangeId');
        const exchange = await service.getExchange(
          exchangeId,
          organizerToken,
          verifiedIdentity
        );
        return finish(200, { data: { exchange }, requestId });
      }

      const participantsMatch = /^\/api\/exchanges\/([^/]+)\/participants$/.exec(path);
      if (participantsMatch && method === 'POST') {
        const exchangeId = validateRouteId(participantsMatch[1], 'exchangeId');
        const payload = requireObjectBody(req.body);
        if (typeof payload.name !== 'string') {
          throw new AppError(400, 'INVALID_INPUT', 'Participant name must be a string.');
        }
        if (payload.cognitoSubject !== undefined && typeof payload.cognitoSubject !== 'string') {
          throw new AppError(400, 'INVALID_INPUT', 'cognitoSubject must be a string.');
        }
        const result = await service.addParticipant(
          exchangeId,
          organizerToken,
          {
            name: payload.name,
            ...(typeof payload.cognitoSubject === 'string'
              ? { cognitoSubject: payload.cognitoSubject }
              : {})
          },
          verifiedIdentity
        );
        return finish(201, { data: result, requestId });
      }

      const participantDetailMatch = /^\/api\/exchanges\/([^/]+)\/participants\/([^/]+)$/.exec(path);
      if (participantDetailMatch && method === 'DELETE') {
        const exchangeId = validateRouteId(participantDetailMatch[1], 'exchangeId');
        const participantId = validateRouteId(participantDetailMatch[2], 'participantId');
        const exchange = await service.removeParticipant(
          exchangeId,
          organizerToken,
          participantId,
          verifiedIdentity
        );
        return finish(200, { data: { exchange }, requestId });
      }

      const rotateParticipantMatch =
        /^\/api\/exchanges\/([^/]+)\/participants\/([^/]+)\/rotate-token$/.exec(path);
      if (rotateParticipantMatch && method === 'POST') {
        const exchangeId = validateRouteId(rotateParticipantMatch[1], 'exchangeId');
        const participantId = validateRouteId(rotateParticipantMatch[2], 'participantId');
        const result = await service.rotateParticipantToken(
          exchangeId,
          organizerToken,
          participantId,
          verifiedIdentity
        );
        return finish(200, { data: result, requestId });
      }

      const revokeParticipantMatch =
        /^\/api\/exchanges\/([^/]+)\/participants\/([^/]+)\/revoke-token$/.exec(path);
      if (revokeParticipantMatch && method === 'POST') {
        const exchangeId = validateRouteId(revokeParticipantMatch[1], 'exchangeId');
        const participantId = validateRouteId(revokeParticipantMatch[2], 'participantId');
        const exchange = await service.revokeParticipantToken(
          exchangeId,
          organizerToken,
          participantId,
          verifiedIdentity
        );
        return finish(200, { data: { exchange }, requestId });
      }

      const rotateOrganizerMatch = /^\/api\/exchanges\/([^/]+)\/rotate-organizer-token$/.exec(path);
      if (rotateOrganizerMatch && method === 'POST') {
        const exchangeId = validateRouteId(rotateOrganizerMatch[1], 'exchangeId');
        const result = await service.rotateOrganizerToken(
          exchangeId,
          organizerToken,
          verifiedIdentity
        );
        return finish(200, { data: result, requestId });
      }

      const exclusionsMatch = /^\/api\/exchanges\/([^/]+)\/exclusions$/.exec(path);
      if (exclusionsMatch && (method === 'POST' || method === 'DELETE')) {
        const exchangeId = validateRouteId(exclusionsMatch[1], 'exchangeId');
        const payload = requireObjectBody(req.body);
        if (typeof payload.giverId !== 'string' || typeof payload.recipientId !== 'string') {
          throw new AppError(400, 'INVALID_INPUT', 'giverId and recipientId must be strings.');
        }
        if (payload.mutual !== undefined && typeof payload.mutual !== 'boolean') {
          throw new AppError(400, 'INVALID_INPUT', 'mutual must be a boolean.');
        }
        const giverId = validateRouteId(payload.giverId, 'giverId');
        const recipientId = validateRouteId(payload.recipientId, 'recipientId');
        const input = { giverId, recipientId, mutual: payload.mutual === true };
        const exchange =
          method === 'POST'
            ? await service.addExclusion(exchangeId, organizerToken, input, verifiedIdentity)
            : await service.removeExclusion(exchangeId, organizerToken, input, verifiedIdentity);
        return finish(200, { data: { exchange }, requestId });
      }

      const drawMatch = /^\/api\/exchanges\/([^/]+)\/draw$/.exec(path);
      if (drawMatch && method === 'POST') {
        const exchangeId = validateRouteId(drawMatch[1], 'exchangeId');
        const payload = req.body === undefined ? {} : requireObjectBody(req.body);
        if (payload.samples !== undefined && typeof payload.samples !== 'number') {
          throw new AppError(400, 'INVALID_INPUT', 'samples must be an integer.');
        }
        const samples = payload.samples === undefined ? 200 : payload.samples;
        const exchange = await service.generateDraw(
          exchangeId,
          organizerToken,
          { samples },
          verifiedIdentity
        );
        return finish(200, { data: { exchange }, requestId });
      }

      const activateMatch = /^\/api\/exchanges\/([^/]+)\/activate$/.exec(path);
      if (activateMatch && method === 'POST') {
        const exchangeId = validateRouteId(activateMatch[1], 'exchangeId');
        const exchange = await service.activateExchange(
          exchangeId,
          organizerToken,
          verifiedIdentity
        );
        return finish(200, { data: { exchange }, requestId });
      }

      const completeMatch = /^\/api\/exchanges\/([^/]+)\/complete$/.exec(path);
      if (completeMatch && method === 'POST') {
        const exchangeId = validateRouteId(completeMatch[1], 'exchangeId');
        const exchange = await service.completeExchange(
          exchangeId,
          organizerToken,
          verifiedIdentity
        );
        return finish(200, { data: { exchange }, requestId });
      }

      const recoverMatch = /^\/api\/exchanges\/([^/]+)\/recover$/.exec(path);
      if (recoverMatch && method === 'POST') {
        const exchangeId = validateRouteId(recoverMatch[1], 'exchangeId');
        const exchange = await service.recoverFromRepairFailure(
          exchangeId,
          organizerToken,
          verifiedIdentity
        );
        return finish(200, { data: { exchange }, requestId });
      }

      const dropoutsMatch = /^\/api\/exchanges\/([^/]+)\/dropouts$/.exec(path);
      if (dropoutsMatch && method === 'POST') {
        const exchangeId = validateRouteId(dropoutsMatch[1], 'exchangeId');
        const payload = requireObjectBody(req.body);
        if (typeof payload.participantId !== 'string') {
          throw new AppError(400, 'INVALID_INPUT', 'participantId must be a string.');
        }
        const participantId = validateRouteId(payload.participantId, 'participantId');
        const result = await service.processDropout(
          exchangeId,
          organizerToken,
          { participantId },
          verifiedIdentity
        );
        return finish(200, { data: result, requestId });
      }

      const assignmentMatch = /^\/api\/exchanges\/([^/]+)\/assignment$/.exec(path);
      if (assignmentMatch && method === 'GET') {
        const exchangeId = validateRouteId(assignmentMatch[1], 'exchangeId');
        const assignment = await service.getParticipantAssignment(
          exchangeId,
          participantToken,
          verifiedIdentity
        );
        return finish(200, { data: { assignment }, requestId });
      }

      const lockMatch = /^\/api\/exchanges\/([^/]+)\/lock$/.exec(path);
      if (lockMatch && method === 'POST') {
        const exchangeId = validateRouteId(lockMatch[1], 'exchangeId');
        const payload = requireObjectBody(req.body);
        if (typeof payload.locked !== 'boolean') {
          throw new AppError(400, 'INVALID_INPUT', 'locked must be a boolean.');
        }
        const assignment = await service.setGiftLock(
          exchangeId,
          participantToken,
          payload.locked,
          verifiedIdentity
        );
        return finish(200, { data: { assignment }, requestId });
      }

      return finish(
        404,
        {
          error: {
            code: 'NOT_FOUND',
            message: `No route matches ${method} ${path}`,
            requestId
          }
        },
        'NOT_FOUND'
      );
    } catch (error) {
      if (error instanceof AppError) {
        return finish(
          error.statusCode,
          {
            error: {
              code: error.code,
              message: error.statusCode >= 500 ? 'Internal server error.' : error.message,
              requestId
            }
          },
          error.code
        );
      }
      return finish(
        500,
        {
          error: {
            code: 'INTERNAL_ERROR',
            message: 'Internal server error.',
            requestId
          }
        },
        'INTERNAL_ERROR'
      );
    }
  };
}
