import { describe, expect, it } from 'vitest';
import { createApiHandler } from '../server/app.ts';
import { validateRuntimeConfig } from '../server/config.ts';
import { createLambdaHandler, MAX_LAMBDA_BODY_BYTES } from '../server/lambda.ts';
import type { LogEntry } from '../server/logger.ts';
import { MemoryExchangeStore } from '../server/store.ts';
import { EXCHANGE_LIMITS, type ExchangeView } from '../server/types.ts';

describe('Security, privacy, validation, CORS, rate limiting & Lambda hardening', () => {
  it('enforces strict role isolation, token rotation, revocation, and zero secret logging', async () => {
    const logs: LogEntry[] = [];
    const api = createApiHandler({
      store: new MemoryExchangeStore(),
      storageName: 'memory',
      isProduction: false,
      logger: { log: entry => logs.push(entry) }
    });

    const created = await api({
      method: 'POST',
      path: '/api/exchanges',
      headers: {},
      body: { name: 'Secret Audit Swap' }
    });
    const { exchange, organizerToken } = (created.body as {
      data: { exchange: ExchangeView; organizerToken: string };
    }).data;

    const p1 = await api({
      method: 'POST',
      path: `/api/exchanges/${exchange.id}/participants`,
      headers: { 'x-organizer-token': organizerToken },
      body: { name: 'Alice' }
    });
    const p2 = await api({
      method: 'POST',
      path: `/api/exchanges/${exchange.id}/participants`,
      headers: { 'x-organizer-token': organizerToken },
      body: { name: 'Bob' }
    });
    const alice = (p1.body as { data: { participant: { id: string }; participantToken: string } })
      .data;
    const bob = (p2.body as { data: { participant: { id: string }; participantToken: string } }).data;

    await api({
      method: 'POST',
      path: `/api/exchanges/${exchange.id}/draw`,
      headers: { 'x-organizer-token': organizerToken },
      body: { samples: 20 }
    });

    // Participant token cannot access organizer routes
    expect(
      (
        await api({
          method: 'GET',
          path: `/api/exchanges/${exchange.id}`,
          headers: { 'x-organizer-token': alice.participantToken }
        })
      ).status
    ).toBe(403);
    expect(
      (
        await api({
          method: 'POST',
          path: `/api/exchanges/${exchange.id}/dropouts`,
          headers: { 'x-organizer-token': alice.participantToken },
          body: { participantId: bob.participant.id }
        })
      ).status
    ).toBe(403);

    // Organizer token cannot access participant assignment or lock routes
    expect(
      (
        await api({
          method: 'GET',
          path: `/api/exchanges/${exchange.id}/assignment`,
          headers: { 'x-participant-token': organizerToken }
        })
      ).status
    ).toBe(403);
    expect(
      (
        await api({
          method: 'POST',
          path: `/api/exchanges/${exchange.id}/lock`,
          headers: { 'x-participant-token': organizerToken },
          body: { locked: true }
        })
      ).status
    ).toBe(403);

    // Participant token rotation revokes old token and logs audit event
    const rotatedParticipant = await api({
      method: 'POST',
      path: `/api/exchanges/${exchange.id}/participants/${alice.participant.id}/rotate-token`,
      headers: { 'x-organizer-token': organizerToken }
    });
    expect(rotatedParticipant.status).toBe(200);
    const newAliceToken = (rotatedParticipant.body as { data: { participantToken: string } }).data
      .participantToken;
    expect(newAliceToken).not.toBe(alice.participantToken);

    expect(
      (
        await api({
          method: 'GET',
          path: `/api/exchanges/${exchange.id}/assignment`,
          headers: { 'x-participant-token': alice.participantToken }
        })
      ).status
    ).toBe(403);
    expect(
      (
        await api({
          method: 'GET',
          path: `/api/exchanges/${exchange.id}/assignment`,
          headers: { 'x-participant-token': newAliceToken }
        })
      ).status
    ).toBe(200);

    // Participant token revocation blocks access until re-rotated
    const revokedRes = await api({
      method: 'POST',
      path: `/api/exchanges/${exchange.id}/participants/${alice.participant.id}/revoke-token`,
      headers: { 'x-organizer-token': organizerToken }
    });
    expect(revokedRes.status).toBe(200);
    expect(
      (
        await api({
          method: 'GET',
          path: `/api/exchanges/${exchange.id}/assignment`,
          headers: { 'x-participant-token': newAliceToken }
        })
      ).status
    ).toBe(403);

    // Organizer token rotation revokes old organizer token
    const rotatedOrg = await api({
      method: 'POST',
      path: `/api/exchanges/${exchange.id}/rotate-organizer-token`,
      headers: { 'x-organizer-token': organizerToken }
    });
    expect(rotatedOrg.status).toBe(200);
    const newOrgToken = (rotatedOrg.body as { data: { organizerToken: string } }).data.organizerToken;
    expect(newOrgToken).not.toBe(organizerToken);

    expect(
      (
        await api({
          method: 'GET',
          path: `/api/exchanges/${exchange.id}`,
          headers: { 'x-organizer-token': organizerToken }
        })
      ).status
    ).toBe(403);

    const orgAfter = await api({
      method: 'GET',
      path: `/api/exchanges/${exchange.id}`,
      headers: { 'x-organizer-token': newOrgToken }
    });
    expect(orgAfter.status).toBe(200);
    const eventTypes = (orgAfter.body as { data: { exchange: ExchangeView } }).data.exchange.events.map(
      e => e.type
    );
    expect(eventTypes).toContain('participant_token_rotated');
    expect(eventTypes).toContain('participant_token_revoked');
    expect(eventTypes).toContain('organizer_token_rotated');

    // Logs must never contain any tokens or assignment details
    const serializedLogs = JSON.stringify(logs);
    expect(serializedLogs).not.toContain(organizerToken);
    expect(serializedLogs).not.toContain(newOrgToken);
    expect(serializedLogs).not.toContain(alice.participantToken);
    expect(serializedLogs).not.toContain(newAliceToken);
    expect(serializedLogs).not.toContain(bob.participantToken);
  });

  it('disables live benchmarks in production and enforces strict CORS and admin checks', async () => {
    const prodApi = createApiHandler({
      store: new MemoryExchangeStore(),
      storageName: 'dynamodb',
      isProduction: true,
      allowedOrigins: ['https://main.example.amplifyapp.com'],
      liveBenchmarksEnabled: false
    });

    // Live benchmark blocked in production
    const benchRes = await prodApi({
      method: 'POST',
      path: '/api/benchmarks/run',
      headers: { origin: 'https://main.example.amplifyapp.com' },
      body: { trials: 5 }
    });
    expect(benchRes.status).toBe(403);
    expect(benchRes.headers['access-control-allow-origin'] ?? benchRes.headers['Access-Control-Allow-Origin']).toBe(
      'https://main.example.amplifyapp.com'
    );

    // Disallowed origin rejected
    const badCors = await prodApi({
      method: 'OPTIONS',
      path: '/api/health',
      headers: { origin: 'https://evil.example.com' }
    });
    expect(badCors.status).toBe(403);

    // Admin token required when enabled in production
    const adminApi = createApiHandler({
      store: new MemoryExchangeStore(),
      storageName: 'dynamodb',
      isProduction: true,
      allowedOrigins: ['https://main.example.amplifyapp.com'],
      liveBenchmarksEnabled: true,
      adminApiToken: 'super-secret-admin'
    });
    expect(
      (
        await adminApi({
          method: 'POST',
          path: '/api/benchmarks/run',
          headers: {},
          body: { trials: 5 }
        })
      ).status
    ).toBe(403);
    expect(
      (
        await adminApi({
          method: 'POST',
          path: '/api/benchmarks/run',
          headers: { 'x-admin-token': 'super-secret-admin' },
          body: { trials: 5, participantCount: 6, repairReadySamples: 10 }
        })
      ).status
    ).toBe(200);
  });

  it('validates production environment variables and Lambda body limits strictly', async () => {
    // Missing DYNAMODB_TABLE fails clearly
    expect(() =>
      validateRuntimeConfig(
        { NODE_ENV: 'production', ALLOWED_ORIGIN: 'https://app.example.com' },
        'lambda'
      )
    ).toThrow(/DYNAMODB_TABLE/);

    // Wildcard ALLOWED_ORIGIN forbidden in production
    expect(() =>
      validateRuntimeConfig(
        { NODE_ENV: 'production', DYNAMODB_TABLE: 'tbl', ALLOWED_ORIGIN: '*' },
        'lambda'
      )
    ).toThrow(/Wildcard/);

    // Non-HTTPS ALLOWED_ORIGIN forbidden in production
    expect(() =>
      validateRuntimeConfig(
        { NODE_ENV: 'production', DYNAMODB_TABLE: 'tbl', ALLOWED_ORIGIN: 'http://app.example.com' },
        'lambda'
      )
    ).toThrow(/https/);

    const lambda = createLambdaHandler({
      env: {
        NODE_ENV: 'production',
        DYNAMODB_TABLE: 'mock-table',
        ALLOWED_ORIGIN: 'https://main.example.amplifyapp.com'
      },
      store: new MemoryExchangeStore()
    });

    const health = await lambda({
      rawPath: '/api/health',
      requestContext: { requestId: 'req-1', http: { method: 'GET' } },
      headers: { origin: 'https://main.example.amplifyapp.com' }
    });
    expect(health.statusCode).toBe(200);
    expect(JSON.parse(health.body).data.environment).toBe('production');
    expect(health.headers['Access-Control-Allow-Origin']).toBe('https://main.example.amplifyapp.com');

    // Oversized body rejected in Lambda
    const oversized = await lambda({
      rawPath: '/api/exchanges',
      requestContext: { requestId: 'req-2', http: { method: 'POST' } },
      body: 'x'.repeat(MAX_LAMBDA_BODY_BYTES + 10)
    });
    expect(oversized.statusCode).toBe(413);

    // Malformed JSON rejected in Lambda
    const badJson = await lambda({
      rawPath: '/api/exchanges',
      requestContext: { requestId: 'req-3', http: { method: 'POST' } },
      body: '{invalid'
    });
    expect(badJson.statusCode).toBe(400);
  });

  it('enforces participant, exclusion, and event history bounds against DynamoDB 400KB limit', async () => {
    const store = new MemoryExchangeStore();
    const api = createApiHandler({ store, storageName: 'memory', isProduction: false });

    const created = await api({
      method: 'POST',
      path: '/api/exchanges',
      headers: {},
      body: { name: 'Bounds Test' }
    });
    const { exchange, organizerToken } = (created.body as {
      data: { exchange: ExchangeView; organizerToken: string };
    }).data;

    // Seed stored record near MAX_PARTICIPANTS
    const record = (await store.get(exchange.id))!;
    for (let i = 0; i < EXCHANGE_LIMITS.MAX_PARTICIPANTS; i++) {
      record.participants.push({
        id: `p_${i}`,
        name: `User ${i}`,
        status: 'active',
        giftLocked: false,
        giftLockedAt: null,
        tokenHash: 'hash'
      });
    }
    record.version = 2;
    await store.save(record, 1);

    const overCap = await api({
      method: 'POST',
      path: `/api/exchanges/${exchange.id}/participants`,
      headers: { 'x-organizer-token': organizerToken },
      body: { name: 'Overflow User' }
    });
    expect(overCap.status).toBe(409);

    // Seed near MAX_EVENTS
    const rec2 = (await store.get(exchange.id))!;
    while (rec2.events.length < EXCHANGE_LIMITS.MAX_EVENTS) {
      rec2.events.push({
        id: `e_${rec2.events.length}`,
        type: 'exclusion_updated',
        timestamp: new Date().toISOString(),
        message: 'evt'
      });
    }
    rec2.version = 3;
    await store.save(rec2, 2);

    const overEvents = await api({
      method: 'POST',
      path: `/api/exchanges/${exchange.id}/exclusions`,
      headers: { 'x-organizer-token': organizerToken },
      body: { giverId: 'p_0', recipientId: 'p_1' }
    });
    expect(overEvents.status).toBe(409);
  });
});
