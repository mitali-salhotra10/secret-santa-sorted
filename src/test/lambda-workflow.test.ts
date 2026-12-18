import { describe, expect, it } from 'vitest';
import { createLambdaHandler, type ApiGatewayHttpEvent } from '../server/lambda.ts';
import { MemoryExchangeStore } from '../server/store.ts';
import type {
  ExchangeView,
  ParticipantAssignmentView,
  PublicParticipantView
} from '../server/types.ts';

const TEST_ENV: Record<string, string> = {
  NODE_ENV: 'production',
  DYNAMODB_TABLE: 'local-workflow-test-table',
  ALLOWED_ORIGIN: 'https://main.example.amplifyapp.com'
};

function makeV2Event(params: {
  method: string;
  path: string;
  requestId: string;
  headers?: Record<string, string>;
  body?: unknown;
}): ApiGatewayHttpEvent {
  return {
    rawPath: params.path,
    requestContext: {
      requestId: params.requestId,
      http: {
        method: params.method,
        path: params.path
      }
    },
    headers: {
      'content-type': 'application/json',
      ...(params.headers ?? {})
    },
    body: params.body === undefined ? null : JSON.stringify(params.body),
    isBase64Encoded: false
  };
}

describe('AWS Lambda HTTP API v2 full Secret Santa workflow', () => {
  it('completes create -> add participants -> draw -> private assignment lookup and enforces auth errors', async () => {
    const store = new MemoryExchangeStore();
    const lambda = createLambdaHandler({ env: TEST_ENV, store });

    // 1. Create exchange
    const createRes = await lambda(
      makeV2Event({
        method: 'POST',
        path: '/api/exchanges',
        requestId: 'wf-create-1',
        body: { name: 'Local Test Secret Santa', details: 'Integration test' }
      })
    );
    expect(createRes.statusCode).toBe(201);

    // 2. Extract exchange ID and organizer token from { data: { exchange, organizerToken }, requestId }
    const createBody = JSON.parse(createRes.body) as {
      data: { exchange: ExchangeView; organizerToken: string };
      requestId: string;
    };
    expect(createBody.requestId).toBe('wf-create-1');
    const exchangeId = createBody.data.exchange.id;
    const organizerToken = createBody.data.organizerToken;
    expect(exchangeId).toBeTruthy();
    expect(organizerToken).toBeTruthy();
    expect(createBody.data.exchange.status).toBe('draft');

    // 3. Add three participants using x-organizer-token
    const participantNames = ['Alice', 'Bob', 'Carol'];
    const participants: Record<string, { info: PublicParticipantView; token: string }> = {};

    for (const [index, name] of participantNames.entries()) {
      const addRes = await lambda(
        makeV2Event({
          method: 'POST',
          path: `/api/exchanges/${exchangeId}/participants`,
          requestId: `wf-add-${index + 1}`,
          headers: { 'x-organizer-token': organizerToken },
          body: { name }
        })
      );
      expect(addRes.statusCode).toBe(201);
      const addBody = JSON.parse(addRes.body) as {
        data: {
          exchange: ExchangeView;
          participant: PublicParticipantView;
          participantToken: string;
        };
        requestId: string;
      };
      expect(addBody.requestId).toBe(`wf-add-${index + 1}`);
      expect(addBody.data.participant.name).toBe(name);
      expect(addBody.data.participantToken).toBeTruthy();
      participants[name] = {
        info: addBody.data.participant,
        token: addBody.data.participantToken
      };
    }

    // 4. Generate the draw
    const drawRes = await lambda(
      makeV2Event({
        method: 'POST',
        path: `/api/exchanges/${exchangeId}/draw`,
        requestId: 'wf-draw-1',
        headers: { 'x-organizer-token': organizerToken },
        body: { samples: 50 }
      })
    );
    expect(drawRes.statusCode).toBe(200);

    // 5. Verify draw succeeds and the stored exchange contains valid assignments
    const drawBody = JSON.parse(drawRes.body) as {
      data: { exchange: ExchangeView };
      requestId: string;
    };
    expect(drawBody.requestId).toBe('wf-draw-1');
    expect(drawBody.data.exchange.status).toBe('draw_generated');
    expect(drawBody.data.exchange.hasAssignments).toBe(true);
    expect(drawBody.data.exchange.participants).toHaveLength(3);
    expect(drawRes.body).not.toContain('"assignments"');

    const stored = await store.get(exchangeId);
    expect(stored).not.toBeNull();
    expect(stored!.assignments).not.toBeNull();
    expect(Object.keys(stored!.assignments!)).toHaveLength(3);

    // 6. Retrieve a participant's assignment with x-participant-token
    const alice = participants.Alice;
    const assignRes = await lambda(
      makeV2Event({
        method: 'GET',
        path: `/api/exchanges/${exchangeId}/assignment`,
        requestId: 'wf-assign-alice',
        headers: { 'x-participant-token': alice.token }
      })
    );
    expect(assignRes.statusCode).toBe(200);

    // 7. Verify participant sees only their own assignment and NOT the full assignment map
    const assignBody = JSON.parse(assignRes.body) as {
      data: { assignment: ParticipantAssignmentView };
      requestId: string;
    };
    expect(assignBody.requestId).toBe('wf-assign-alice');
    const assignment = assignBody.data.assignment;
    expect(assignment.exchangeId).toBe(exchangeId);
    expect(assignment.participant.id).toBe(alice.info.id);
    expect(assignment.participant.name).toBe('Alice');
    expect(assignment.recipient).not.toBeNull();
    expect(assignment.recipient!.id).not.toBe(alice.info.id);
    expect(['Bob', 'Carol']).toContain(assignment.recipient!.name);

    // Ensure response exposes only the single assignment and never full exchange maps/hashes
    expect(Object.keys(assignment).sort()).toEqual([
      'exchangeId',
      'exchangeName',
      'exchangeStatus',
      'participant',
      'recipient'
    ]);
    expect(assignRes.body).not.toContain('"assignments"');
    expect(assignRes.body).not.toContain('tokenHash');
    expect(assignRes.body).not.toContain('organizerTokenHash');

    // Verify stored server assignment matches Alice's returned recipient
    expect(stored!.assignments![alice.info.id]).toBe(assignment.recipient!.id);

    // 8. Verify unauthenticated organizer request is rejected
    const unauthOrgGet = await lambda(
      makeV2Event({
        method: 'GET',
        path: `/api/exchanges/${exchangeId}`,
        requestId: 'wf-unauth-org-get'
      })
    );
    expect(unauthOrgGet.statusCode).toBe(401);
    expect(JSON.parse(unauthOrgGet.body)).toEqual({
      error: {
        code: 'UNAUTHORIZED',
        message: 'Organizer token is required.',
        requestId: 'wf-unauth-org-get'
      }
    });

    const unauthOrgPost = await lambda(
      makeV2Event({
        method: 'POST',
        path: `/api/exchanges/${exchangeId}/participants`,
        requestId: 'wf-unauth-org-post',
        body: { name: 'Mallory' }
      })
    );
    expect(unauthOrgPost.statusCode).toBe(401);
    expect(JSON.parse(unauthOrgPost.body).error.code).toBe('UNAUTHORIZED');

    // 9. Verify invalid participant token is rejected
    const invalidParticipantRes = await lambda(
      makeV2Event({
        method: 'GET',
        path: `/api/exchanges/${exchangeId}/assignment`,
        requestId: 'wf-invalid-part-token',
        headers: { 'x-participant-token': 'not-a-valid-participant-token' }
      })
    );
    expect(invalidParticipantRes.statusCode).toBe(403);
    expect(JSON.parse(invalidParticipantRes.body)).toEqual({
      error: {
        code: 'FORBIDDEN',
        message: 'Invalid or revoked participant access token.',
        requestId: 'wf-invalid-part-token'
      }
    });
  });
});
