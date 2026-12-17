import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterEach, describe, expect, it } from 'vitest';
import { createApiHandler } from '../server/app.ts';
import { createNodeServer } from '../server/index.ts';
import { FileExchangeStore, MemoryExchangeStore } from '../server/store.ts';
import type {
  ExchangeView,
  ParticipantAssignmentView,
  RepairOutcomeView
} from '../server/types.ts';

const tempDirs: string[] = [];

afterEach(() => {
  while (tempDirs.length > 0) {
    const dir = tempDirs.pop()!;
    rmSync(dir, { recursive: true, force: true });
  }
});

describe('API validation, privacy, and persistence', () => {
  it('enforces organizer and participant access control and never leaks full assignments', async () => {
    const api = createApiHandler({
      store: new MemoryExchangeStore(),
      storageName: 'memory',
      isProduction: false
    });

    const created = await api({
      method: 'POST',
      path: '/api/exchanges',
      headers: {},
      body: { name: 'Engineering Winter Swap', details: '$20 limit' }
    });
    expect(created.status).toBe(201);
    const createdEnv = created.body as {
      data: { exchange: ExchangeView; organizerToken: string };
      requestId: string;
    };
    expect(createdEnv.requestId).toBeTruthy();
    const { exchange: initialExchange, organizerToken } = createdEnv.data;
    expect(initialExchange.status).toBe('draft');
    expect(initialExchange.version).toBe(1);
    expect(organizerToken).toBeTruthy();

    // Unauthenticated exchange listing is disabled
    const publicList = await api({ method: 'GET', path: '/api/exchanges', headers: {} });
    expect(publicList.status).toBe(404);

    // Unauthenticated exchange detail lookup is rejected
    const publicGet = await api({
      method: 'GET',
      path: `/api/exchanges/${initialExchange.id}`,
      headers: {}
    });
    expect(publicGet.status).toBe(401);

    // Unauthenticated or wrong-token organizer mutation must fail.
    const unauthAdd = await api({
      method: 'POST',
      path: `/api/exchanges/${initialExchange.id}/participants`,
      headers: {},
      body: { name: 'Alice' }
    });
    expect(unauthAdd.status).toBe(401);

    const wrongAuthAdd = await api({
      method: 'POST',
      path: `/api/exchanges/${initialExchange.id}/participants`,
      headers: { 'x-organizer-token': 'wrong-token' },
      body: { name: 'Alice' }
    });
    expect(wrongAuthAdd.status).toBe(403);

    // Add 4 participants
    const tokens: Record<string, string> = {};
    const ids: Record<string, string> = {};
    for (const name of ['Alice', 'Bob', 'Carol', 'Dan']) {
      const res = await api({
        method: 'POST',
        path: `/api/exchanges/${initialExchange.id}/participants`,
        headers: { 'x-organizer-token': organizerToken },
        body: { name }
      });
      expect(res.status).toBe(201);
      const body = (res.body as {
        data: { participant: { id: string; name: string }; participantToken: string };
      }).data;
      ids[name] = body.participant.id;
      tokens[name] = body.participantToken;
    }

    // Duplicate participant rejected
    const dupRes = await api({
      method: 'POST',
      path: `/api/exchanges/${initialExchange.id}/participants`,
      headers: { 'x-organizer-token': organizerToken },
      body: { name: 'alice' }
    });
    expect(dupRes.status).toBe(409);

    // Draw succeeds
    const drawn = await api({
      method: 'POST',
      path: `/api/exchanges/${initialExchange.id}/draw`,
      headers: { 'x-organizer-token': organizerToken },
      body: { samples: 100 }
    });
    expect(drawn.status).toBe(200);
    const drawnBody = (drawn.body as { data: { exchange: ExchangeView } }).data;
    expect(drawnBody.exchange.status).toBe('draw_generated');
    expect(drawnBody.exchange.hasAssignments).toBe(true);
    expect(JSON.stringify(drawnBody)).not.toContain('tokenHash');
    expect(JSON.stringify(drawnBody)).not.toContain('"assignments"');

    // Authorized organizer GET never exposes assignments or token hashes
    const orgView = await api({
      method: 'GET',
      path: `/api/exchanges/${initialExchange.id}`,
      headers: { 'x-organizer-token': organizerToken }
    });
    expect(orgView.status).toBe(200);
    const rawOrg = JSON.stringify(orgView.body);
    expect(rawOrg).not.toContain('"assignments"');
    expect(rawOrg).not.toContain('tokenHash');

    // Participant assignment endpoint rejects missing/wrong token
    const noParticipantToken = await api({
      method: 'GET',
      path: `/api/exchanges/${initialExchange.id}/assignment`,
      headers: {}
    });
    expect(noParticipantToken.status).toBe(401);

    const badParticipantToken = await api({
      method: 'GET',
      path: `/api/exchanges/${initialExchange.id}/assignment`,
      headers: { 'x-participant-token': 'bad-token' }
    });
    expect(badParticipantToken.status).toBe(403);

    // Each participant sees ONLY their own valid recipient
    const seenRecipients = new Set<string>();
    for (const name of ['Alice', 'Bob', 'Carol', 'Dan']) {
      const viewRes = await api({
        method: 'GET',
        path: `/api/exchanges/${initialExchange.id}/assignment`,
        headers: { 'x-participant-token': tokens[name] }
      });
      expect(viewRes.status).toBe(200);
      const { assignment } = (viewRes.body as { data: { assignment: ParticipantAssignmentView } }).data;
      expect(assignment.participant.name).toBe(name);
      expect(assignment.recipient).not.toBeNull();
      expect(assignment.recipient!.id).not.toBe(ids[name]);
      seenRecipients.add(assignment.recipient!.id);
    }
    expect(seenRecipients.size).toBe(4);
  });

  it('persists exchanges across FileExchangeStore restarts and serves over HTTP', async () => {
    const dir = mkdtempSync(join(tmpdir(), 'santa-store-'));
    tempDirs.push(dir);

    const storeA = new FileExchangeStore(dir);
    const server = createNodeServer({ storage: 'file', dataDir: dir, isProduction: false });

    await new Promise<void>(resolve => server.listen(0, '127.0.0.1', resolve));
    const address = server.address();
    const port = typeof address === 'object' && address ? address.port : 0;
    const baseUrl = `http://127.0.0.1:${port}`;

    try {
      const healthRes = await fetch(`${baseUrl}/api/health`);
      expect(healthRes.status).toBe(200);
      const healthEnv = (await healthRes.json()) as {
        data: { ok: boolean; storage: string };
        requestId: string;
      };
      expect(healthEnv.data.ok).toBe(true);
      expect(healthEnv.data.storage).toBe('file');
      expect(healthEnv.requestId).toBeTruthy();

      const createRes = await fetch(`${baseUrl}/api/exchanges`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ name: 'Persistent Party' })
      });
      expect(createRes.status).toBe(201);
      const createEnv = (await createRes.json()) as {
        data: { exchange: ExchangeView; organizerToken: string };
      };
      const { exchange, organizerToken } = createEnv.data;

      for (const name of ['A', 'B', 'C']) {
        const pRes = await fetch(`${baseUrl}/api/exchanges/${exchange.id}/participants`, {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            'X-Organizer-Token': organizerToken
          },
          body: JSON.stringify({ name })
        });
        expect(pRes.status).toBe(201);
      }

      const drawRes = await fetch(`${baseUrl}/api/exchanges/${exchange.id}/draw`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'X-Organizer-Token': organizerToken
        },
        body: JSON.stringify({ samples: 25 })
      });
      expect(drawRes.status).toBe(200);

      // Verify fresh FileExchangeStore instance reads saved state cleanly
      const storeB = new FileExchangeStore(dir);
      const reloaded = await storeB.get(exchange.id);
      expect(reloaded).not.toBeNull();
      expect(reloaded!.status).toBe('draw_generated');
      expect(reloaded!.version).toBe(5);
      expect(reloaded!.participants).toHaveLength(3);
      expect(reloaded!.assignments).not.toBeNull();
      expect(await storeA.list()).toHaveLength(1);
    } finally {
      await new Promise<void>((resolve, reject) =>
        server.close(err => (err ? reject(err) : resolve()))
      );
    }
  });

  it('serves stored and live benchmark endpoints in dev with validation', async () => {
    const api = createApiHandler({
      store: new MemoryExchangeStore(),
      storageName: 'memory',
      isProduction: false
    });

    const latestRes = await api({
      method: 'GET',
      path: '/api/benchmarks/latest',
      headers: {}
    });
    expect(latestRes.status).toBe(200);

    const badRun = await api({
      method: 'POST',
      path: '/api/benchmarks/run',
      headers: {},
      body: { trials: 0 }
    });
    expect(badRun.status).toBe(400);

    const liveRun = await api({
      method: 'POST',
      path: '/api/benchmarks/run',
      headers: {},
      body: {
        trials: 15,
        participantCount: 6,
        repairReadySamples: 20,
        lockedFraction: 0.3,
        mutualExclusionPairs: 1
      }
    });
    expect(liveRun.status).toBe(200);
    const body = (liveRun.body as {
      data: { source: string; report: { config: { trials: number } } };
    }).data;
    expect(body.source).toBe('live');
    expect(body.report.config.trials).toBe(15);
  });

  it('handles malformed JSON requests cleanly in HTTP server', async () => {
    const server = createNodeServer({ storage: 'memory', isProduction: false });
    await new Promise<void>(resolve => server.listen(0, '127.0.0.1', resolve));
    const address = server.address();
    const port = typeof address === 'object' && address ? address.port : 0;

    try {
      const res = await fetch(`http://127.0.0.1:${port}/api/exchanges`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: '{bad json'
      });
      expect(res.status).toBe(400);
      const body = (await res.json()) as { error: { code: string; requestId: string } };
      expect(body.error.code).toBe('INVALID_JSON');
      expect(body.error.requestId).toBeTruthy();
    } finally {
      await new Promise<void>((resolve, reject) =>
        server.close(err => (err ? reject(err) : resolve()))
      );
    }
  });

  it('exposes repair outcomes without revealing recipient names', async () => {
    const api = createApiHandler({
      store: new MemoryExchangeStore(),
      storageName: 'memory',
      isProduction: false
    });
    const created = await api({
      method: 'POST',
      path: '/api/exchanges',
      headers: {},
      body: { name: 'Privacy Test' }
    });
    const { exchange, organizerToken } = (created.body as {
      data: { exchange: ExchangeView; organizerToken: string };
    }).data;

    const participantIds: string[] = [];
    for (const name of ['P1', 'P2', 'P3', 'P4']) {
      const p = await api({
        method: 'POST',
        path: `/api/exchanges/${exchange.id}/participants`,
        headers: { 'x-organizer-token': organizerToken },
        body: { name }
      });
      participantIds.push(
        (p.body as { data: { participant: { id: string } } }).data.participant.id
      );
    }

    await api({
      method: 'POST',
      path: `/api/exchanges/${exchange.id}/draw`,
      headers: { 'x-organizer-token': organizerToken },
      body: { samples: 40 }
    });

    const dropRes = await api({
      method: 'POST',
      path: `/api/exchanges/${exchange.id}/dropouts`,
      headers: { 'x-organizer-token': organizerToken },
      body: { participantId: participantIds[0] }
    });
    expect(dropRes.status).toBe(200);
    const dropBody = (dropRes.body as {
      data: { exchange: ExchangeView; repairOutcome: RepairOutcomeView };
    }).data;
    expect(dropBody.repairOutcome.success).toBe(true);
    expect(JSON.stringify(dropBody)).not.toContain('"assignments"');
  });
});
