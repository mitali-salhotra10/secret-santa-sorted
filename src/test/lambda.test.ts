import { describe, expect, it } from 'vitest';
import { createApiHandler } from '../server/app.ts';
import {
  createLambdaHandler,
  MAX_LAMBDA_BODY_BYTES,
  type ApiGatewayHttpEvent
} from '../server/lambda.ts';
import { MemoryExchangeStore } from '../server/store.ts';
import type { ExchangeView, ParticipantAssignmentView } from '../server/types.ts';

const TEST_ORIGIN = 'https://main.secret-santa-test.amplifyapp.com';

const TEST_LAMBDA_ENV: Record<string, string> = {
  NODE_ENV: 'production',
  DYNAMODB_TABLE: 'secret-santa-local-test-table',
  ALLOWED_ORIGIN: TEST_ORIGIN
};

function createTestLambda(store = new MemoryExchangeStore()) {
  return {
    store,
    lambda: createLambdaHandler({
      env: TEST_LAMBDA_ENV,
      store
    })
  };
}

describe('AWS Lambda HTTP API adapter integration', () => {
  it('handles GET /api/health with production environment, JSON content type, and strict CORS', async () => {
    const { lambda } = createTestLambda();

    const res = await lambda({
      rawPath: '/api/health',
      requestContext: {
        requestId: 'apigw-health-001',
        http: { method: 'GET', path: '/api/health' }
      },
      headers: { origin: TEST_ORIGIN }
    });

    expect(res.statusCode).toBe(200);
    expect(res.headers['Content-Type']).toBe('application/json; charset=utf-8');
    expect(res.headers['X-Request-Id']).toBe('apigw-health-001');
    expect(res.headers['Access-Control-Allow-Origin']).toBe(TEST_ORIGIN);
    expect(res.headers.Vary).toBe('Origin');

    const body = JSON.parse(res.body) as {
      data: { ok: boolean; storage: string; environment: string; timestamp: string };
      requestId: string;
    };
    expect(body.requestId).toBe('apigw-health-001');
    expect(body.data.ok).toBe(true);
    expect(body.data.storage).toBe('dynamodb');
    expect(body.data.environment).toBe('production');
  });

  it('propagates API Gateway requestId and generates one when absent', async () => {
    const { lambda } = createTestLambda();

    const withId = await lambda({
      rawPath: '/api/health',
      requestContext: { requestId: 'custom-trace-987', http: { method: 'GET' } }
    });
    expect(withId.headers['X-Request-Id']).toBe('custom-trace-987');
    expect(JSON.parse(withId.body).requestId).toBe('custom-trace-987');

    const withoutId = await lambda({
      rawPath: '/api/health',
      requestContext: { http: { method: 'GET' } }
    });
    const parsed = JSON.parse(withoutId.body) as { requestId: string };
    expect(parsed.requestId).toMatch(
      /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i
    );
    expect(withoutId.headers['X-Request-Id']).toBe(parsed.requestId);
  });

  it('routes HTTP methods, rawPath, requestContext.http.path fallback, and OPTIONS preflight', async () => {
    const { lambda } = createTestLambda();

    // Fallback to requestContext.http.path when rawPath is omitted
    const fallbackRes = await lambda({
      requestContext: {
        requestId: 'fallback-path-1',
        http: { method: 'GET', path: '/api/health' }
      }
    });
    expect(fallbackRes.statusCode).toBe(200);

    // rawPath takes precedence over requestContext.http.path
    const rawPathPrecedence = await lambda({
      rawPath: '/api/health',
      requestContext: {
        requestId: 'raw-precedence-1',
        http: { method: 'GET', path: '/api/nonexistent' }
      }
    });
    expect(rawPathPrecedence.statusCode).toBe(200);

    // Non-$default API Gateway stage prefix is normalized cleanly
    const stagedPathRes = await lambda({
      rawPath: '/prod/api/health',
      requestContext: {
        requestId: 'staged-path-1',
        stage: 'prod',
        http: { method: 'GET', path: '/prod/api/health' }
      }
    });
    expect(stagedPathRes.statusCode).toBe(200);

    // OPTIONS preflight returns 204 with empty body
    const preflight = await lambda({
      rawPath: '/api/exchanges',
      requestContext: { requestId: 'preflight-1', http: { method: 'OPTIONS' } },
      headers: { origin: TEST_ORIGIN }
    });
    expect(preflight.statusCode).toBe(204);
    expect(preflight.body).toBe('');
    expect(preflight.headers['Access-Control-Allow-Origin']).toBe(TEST_ORIGIN);

    // Unsupported method returns 405 with requestId
    const methodErr = await lambda({
      rawPath: '/api/health',
      requestContext: { requestId: 'method-405', http: { method: 'PUT' } }
    });
    expect(methodErr.statusCode).toBe(405);
    expect(methodErr.headers['Content-Type']).toBe('application/json; charset=utf-8');
    expect(JSON.parse(methodErr.body)).toEqual({
      error: {
        code: 'METHOD_NOT_ALLOWED',
        message: 'HTTP method PUT is not supported.',
        requestId: 'method-405'
      }
    });
  });

  it('parses valid UTF-8 JSON and Base64-encoded JSON bodies end-to-end against injected store', async () => {
    const { lambda, store } = createTestLambda();

    // 1. Plain UTF-8 JSON create
    const createRes = await lambda({
      rawPath: '/api/exchanges',
      requestContext: { requestId: 'create-utf8', http: { method: 'POST' } },
      headers: { origin: TEST_ORIGIN },
      body: JSON.stringify({ name: 'Lambda Integration Swap', details: 'Cozy gifts' }),
      isBase64Encoded: false
    });
    expect(createRes.statusCode).toBe(201);
    expect(createRes.headers['Content-Type']).toBe('application/json; charset=utf-8');
    const createdEnv = JSON.parse(createRes.body) as {
      data: { exchange: ExchangeView; organizerToken: string };
      requestId: string;
    };
    expect(createdEnv.requestId).toBe('create-utf8');
    const { exchange, organizerToken } = createdEnv.data;

    // 2. Base64-encoded JSON add participants
    const p1Payload = Buffer.from(JSON.stringify({ name: 'Alice' }), 'utf8').toString('base64');
    const p2Payload = Buffer.from(JSON.stringify({ name: 'Bob' }), 'utf8').toString('base64');

    const add1 = await lambda({
      rawPath: `/api/exchanges/${exchange.id}/participants`,
      requestContext: { requestId: 'add-b64-1', http: { method: 'POST' } },
      headers: { 'x-organizer-token': organizerToken },
      body: p1Payload,
      isBase64Encoded: true
    });
    expect(add1.statusCode).toBe(201);
    const aliceToken = (
      JSON.parse(add1.body) as { data: { participantToken: string }; requestId: string }
    ).data.participantToken;

    const add2 = await lambda({
      rawPath: `/api/exchanges/${exchange.id}/participants`,
      requestContext: { requestId: 'add-b64-2', http: { method: 'POST' } },
      headers: { 'x-organizer-token': organizerToken },
      body: p2Payload,
      isBase64Encoded: true
    });
    expect(add2.statusCode).toBe(201);

    // 3. Draw & private participant lookup through Lambda
    const drawRes = await lambda({
      rawPath: `/api/exchanges/${exchange.id}/draw`,
      requestContext: { requestId: 'draw-1', http: { method: 'POST' } },
      headers: { 'x-organizer-token': organizerToken },
      body: JSON.stringify({ samples: 20 })
    });
    expect(drawRes.statusCode).toBe(200);

    const assignRes = await lambda({
      rawPath: `/api/exchanges/${exchange.id}/assignment`,
      requestContext: { requestId: 'assign-1', http: { method: 'GET' } },
      headers: { 'x-participant-token': aliceToken }
    });
    expect(assignRes.statusCode).toBe(200);
    const assignEnv = JSON.parse(assignRes.body) as {
      data: { assignment: ParticipantAssignmentView };
      requestId: string;
    };
    expect(assignEnv.requestId).toBe('assign-1');
    expect(assignEnv.data.assignment.recipient?.name).toBe('Bob');

    const stored = await store.get(exchange.id);
    expect(stored?.participants).toHaveLength(2);
  });

  it('rejects malformed UTF-8 and Base64 JSON with HTTP 400 INVALID_JSON, Content-Type, and requestId', async () => {
    const { lambda } = createTestLambda();

    const rawMalformed = await lambda({
      rawPath: '/api/exchanges',
      requestContext: { requestId: 'bad-json-utf8', http: { method: 'POST' } },
      body: '{"name": "broken"'
    });
    expect(rawMalformed.statusCode).toBe(400);
    expect(rawMalformed.headers['Content-Type']).toBe('application/json; charset=utf-8');
    expect(rawMalformed.headers['X-Request-Id']).toBe('bad-json-utf8');
    expect(JSON.parse(rawMalformed.body)).toEqual({
      error: {
        code: 'INVALID_JSON',
        message: 'Malformed JSON request body.',
        requestId: 'bad-json-utf8'
      }
    });

    const b64Malformed = await lambda({
      rawPath: '/api/exchanges',
      requestContext: { requestId: 'bad-json-b64', http: { method: 'POST' } },
      body: Buffer.from('{not valid json', 'utf8').toString('base64'),
      isBase64Encoded: true
    });
    expect(b64Malformed.statusCode).toBe(400);
    expect(b64Malformed.headers['Content-Type']).toBe('application/json; charset=utf-8');
    expect(JSON.parse(b64Malformed.body).error.code).toBe('INVALID_JSON');
    expect(JSON.parse(b64Malformed.body).error.requestId).toBe('bad-json-b64');
  });

  it('rejects bodies over 1 MB with HTTP 413 PAYLOAD_TOO_LARGE and accepts payloads within limit', async () => {
    const { lambda } = createTestLambda();

    // UTF-8 body exceeding 1 MB
    const oversizedUtf8 = await lambda({
      rawPath: '/api/exchanges',
      requestContext: { requestId: 'too-big-utf8', http: { method: 'POST' } },
      body: 'a'.repeat(MAX_LAMBDA_BODY_BYTES + 1)
    });
    expect(oversizedUtf8.statusCode).toBe(413);
    expect(oversizedUtf8.headers['Content-Type']).toBe('application/json; charset=utf-8');
    expect(oversizedUtf8.headers['X-Request-Id']).toBe('too-big-utf8');
    expect(JSON.parse(oversizedUtf8.body)).toEqual({
      error: {
        code: 'PAYLOAD_TOO_LARGE',
        message: 'Request body exceeds 1 MB limit.',
        requestId: 'too-big-utf8'
      }
    });

    // Base64-encoded body whose decoded bytes exceed 1 MB
    const oversizedDecoded = Buffer.alloc(MAX_LAMBDA_BODY_BYTES + 1, 'b').toString('base64');
    const oversizedB64 = await lambda({
      rawPath: '/api/exchanges',
      requestContext: { requestId: 'too-big-b64', http: { method: 'POST' } },
      body: oversizedDecoded,
      isBase64Encoded: true
    });
    expect(oversizedB64.statusCode).toBe(413);
    expect(JSON.parse(oversizedB64.body).error.code).toBe('PAYLOAD_TOO_LARGE');
    expect(JSON.parse(oversizedB64.body).error.requestId).toBe('too-big-b64');

    // Valid JSON right at 1 MB byte ceiling passes the size gate (hits domain length check 400 instead of 413)
    const exactLimitBody = JSON.stringify({ name: 'x'.repeat(MAX_LAMBDA_BODY_BYTES - 11) });
    expect(Buffer.byteLength(exactLimitBody, 'utf8')).toBe(MAX_LAMBDA_BODY_BYTES);
    const boundaryRes = await lambda({
      rawPath: '/api/exchanges',
      requestContext: { requestId: 'exact-1mb', http: { method: 'POST' } },
      body: exactLimitBody
    });
    expect(boundaryRes.statusCode).toBe(400);
    expect(JSON.parse(boundaryRes.body).error.code).toBe('INVALID_INPUT');
  });

  it('includes requestId and JSON content type on API error responses and preserves createApiHandler envelope', async () => {
    const storeA = new MemoryExchangeStore();
    const storeB = new MemoryExchangeStore();

    const api = createApiHandler({
      store: storeA,
      storageName: 'dynamodb',
      isProduction: true,
      allowedOrigins: [TEST_ORIGIN]
    });
    const lambda = createLambdaHandler({
      env: TEST_LAMBDA_ENV,
      store: storeB
    });

    // Compare success envelope
    const apiSuccess = await api({
      method: 'GET',
      path: '/api/health',
      headers: { origin: TEST_ORIGIN },
      requestId: 'env-check-ok'
    });
    const lambdaSuccess = await lambda({
      rawPath: '/api/health',
      requestContext: { requestId: 'env-check-ok', http: { method: 'GET' } },
      headers: { origin: TEST_ORIGIN }
    });
    const apiOkBody = apiSuccess.body as { data: Record<string, unknown>; requestId: string };
    const lambdaOkBody = JSON.parse(lambdaSuccess.body) as {
      data: Record<string, unknown>;
      requestId: string;
    };
    expect(lambdaSuccess.statusCode).toBe(apiSuccess.status);
    expect(lambdaOkBody.requestId).toBe(apiOkBody.requestId);
    expect(Object.keys(lambdaOkBody.data)).toEqual(Object.keys(apiOkBody.data));

    // Compare 404 and 401 error envelopes
    const events: Array<{ event: ApiGatewayHttpEvent; method: string; path: string; reqId: string }> = [
      {
        method: 'GET',
        path: '/api/does-not-exist',
        reqId: 'err-404',
        event: {
          rawPath: '/api/does-not-exist',
          requestContext: { requestId: 'err-404', http: { method: 'GET' } }
        }
      },
      {
        method: 'GET',
        path: '/api/exchanges/11111111-1111-1111-1111-111111111111',
        reqId: 'err-401',
        event: {
          rawPath: '/api/exchanges/11111111-1111-1111-1111-111111111111',
          requestContext: { requestId: 'err-401', http: { method: 'GET' } }
        }
      }
    ];

    for (const tc of events) {
      const directRes = await api({
        method: tc.method,
        path: tc.path,
        headers: {},
        requestId: tc.reqId
      });
      const gwRes = await lambda(tc.event);

      expect(gwRes.statusCode).toBe(directRes.status);
      expect(gwRes.headers['Content-Type']).toBe('application/json; charset=utf-8');
      expect(gwRes.headers['X-Request-Id']).toBe(tc.reqId);
      expect(JSON.parse(gwRes.body)).toEqual(directRes.body);
      expect(JSON.parse(gwRes.body).error.requestId).toBe(tc.reqId);
    }
  });
});
