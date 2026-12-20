import { mkdtempSync, readFileSync, rmSync, writeFileSync, existsSync } from 'node:fs';
import { createServer, type Server } from 'node:http';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterEach, describe, expect, it } from 'vitest';
import { validateRuntimeConfig } from '../server/config.ts';
import {
  createDynamoClient,
  DynamoExchangeStore,
  ensureExchangesTable
} from '../server/dynamoStore.ts';
import { ConcurrencyError } from '../server/errors.ts';
import { createNodeServer } from '../server/index.ts';
import { createLambdaHandler } from '../server/lambda.ts';
import { FileExchangeStore } from '../server/store.ts';
import type { ExchangeView, ParticipantAssignmentView, StoredExchange } from '../server/types.ts';

interface AttributeValueWire {
  S?: string;
  N?: string;
  BOOL?: boolean;
  NULL?: boolean;
  M?: Record<string, AttributeValueWire>;
  L?: AttributeValueWire[];
}

function fromWire(av: AttributeValueWire): unknown {
  if ('S' in av) return av.S;
  if ('N' in av) return Number(av.N);
  if ('BOOL' in av) return av.BOOL;
  if ('NULL' in av) return null;
  if ('L' in av && av.L) return av.L.map(fromWire);
  if ('M' in av && av.M) {
    const out: Record<string, unknown> = {};
    for (const [k, v] of Object.entries(av.M)) {
      out[k] = fromWire(v);
    }
    return out;
  }
  return undefined;
}

function toWire(val: unknown): AttributeValueWire {
  if (val === null || val === undefined) return { NULL: true };
  if (typeof val === 'string') return { S: val };
  if (typeof val === 'number') return { N: String(val) };
  if (typeof val === 'boolean') return { BOOL: val };
  if (Array.isArray(val)) return { L: val.map(toWire) };
  if (typeof val === 'object') {
    const m: Record<string, AttributeValueWire> = {};
    for (const [k, v] of Object.entries(val)) {
      if (v !== undefined) {
        m[k] = toWire(v);
      }
    }
    return { M: m };
  }
  return { NULL: true };
}

/**
 * Test-only HTTP server implementing the AWS DynamoDB JSON-1.0 RPC protocol
 * (`x-amz-target: DynamoDB_20120810.*`) backed by a temp disk JSON file.
 * Exercises real `@aws-sdk/client-dynamodb` + `@aws-sdk/lib-dynamodb` wire transport,
 * SigV4 signing, marshalling, and restart persistence without pretending to be AWS DynamoDB Local.
 */
async function startDynamoWireHarness(persistFile: string): Promise<{
  server: Server;
  endpoint: string;
}> {
  interface PersistedState {
    tables: Record<string, Record<string, Record<string, AttributeValueWire>>>;
  }

  function loadState(): PersistedState {
    if (!existsSync(persistFile)) return { tables: {} };
    return JSON.parse(readFileSync(persistFile, 'utf8')) as PersistedState;
  }

  function saveState(state: PersistedState): void {
    writeFileSync(persistFile, JSON.stringify(state, null, 2), 'utf8');
  }

  const server = createServer((req, res) => {
    const chunks: Buffer[] = [];
    req.on('data', (chunk: Buffer) => chunks.push(chunk));
    req.on('end', () => {
      const target = String(req.headers['x-amz-target'] ?? '');
      const op = target.split('.').pop() ?? '';
      const payload = JSON.parse(Buffer.concat(chunks).toString('utf8') || '{}') as Record<
        string,
        unknown
      >;
      const state = loadState();

      const reply = (status: number, body: unknown) => {
        res.writeHead(status, { 'Content-Type': 'application/x-amz-json-1.0' });
        res.end(JSON.stringify(body));
      };

      const tableName = String(payload.TableName ?? '');

      if (op === 'DescribeTable') {
        if (!state.tables[tableName]) {
          reply(400, {
            __type: 'com.amazonaws.dynamodb.v20120810#ResourceNotFoundException',
            message: 'Requested resource not found'
          });
          return;
        }
        reply(200, {
          Table: {
            TableName: tableName,
            TableStatus: 'ACTIVE',
            AttributeDefinitions: [{ AttributeName: 'id', AttributeType: 'S' }],
            KeySchema: [{ AttributeName: 'id', KeyType: 'HASH' }]
          }
        });
        return;
      }

      if (op === 'CreateTable') {
        if (state.tables[tableName]) {
          reply(400, {
            __type: 'com.amazonaws.dynamodb.v20120810#ResourceInUseException',
            message: 'Table already exists'
          });
          return;
        }
        state.tables[tableName] = {};
        saveState(state);
        reply(200, {
          TableDescription: { TableName: tableName, TableStatus: 'ACTIVE' }
        });
        return;
      }

      const table = state.tables[tableName];
      if (!table) {
        reply(400, {
          __type: 'com.amazonaws.dynamodb.v20120810#ResourceNotFoundException',
          message: 'Requested resource not found'
        });
        return;
      }

      if (op === 'GetItem') {
        const key = payload.Key as Record<string, AttributeValueWire>;
        const id = key.id?.S ?? '';
        const item = table[id];
        reply(200, item ? { Item: item } : {});
        return;
      }

      if (op === 'PutItem') {
        const item = payload.Item as Record<string, AttributeValueWire>;
        const id = item.id?.S ?? '';
        const existing = table[id];
        const cond = String(payload.ConditionExpression ?? '');
        if (cond === 'attribute_not_exists(id)' && existing) {
          reply(400, {
            __type: 'com.amazonaws.dynamodb.v20120810#ConditionalCheckFailedException',
            message: 'The conditional request failed'
          });
          return;
        }
        if (cond === '#v = :expectedVersion') {
          const vals = payload.ExpressionAttributeValues as
            | Record<string, AttributeValueWire>
            | undefined;
          const expected = vals?.[':expectedVersion']?.N;
          if (!existing || existing.version?.N !== expected) {
            reply(400, {
              __type: 'com.amazonaws.dynamodb.v20120810#ConditionalCheckFailedException',
              message: 'The conditional request failed'
            });
            return;
          }
        }
        table[id] = item;
        saveState(state);
        reply(200, {});
        return;
      }

      if (op === 'Scan') {
        const items = Object.values(table);
        reply(200, { Items: items, Count: items.length, ScannedCount: items.length });
        return;
      }

      if (op === 'DeleteItem') {
        const key = payload.Key as Record<string, AttributeValueWire>;
        const id = key.id?.S ?? '';
        const existing = table[id];
        const cond = String(payload.ConditionExpression ?? '');
        if (cond === '#v = :expectedVersion') {
          const vals = payload.ExpressionAttributeValues as
            | Record<string, AttributeValueWire>
            | undefined;
          const expected = vals?.[':expectedVersion']?.N;
          if (!existing || existing.version?.N !== expected) {
            reply(400, {
              __type: 'com.amazonaws.dynamodb.v20120810#ConditionalCheckFailedException',
              message: 'The conditional request failed'
            });
            return;
          }
        }
        if (!existing) {
          reply(200, {});
          return;
        }
        delete table[id];
        saveState(state);
        reply(200, { Attributes: existing });
        return;
      }

      reply(400, { __type: 'UnknownOperationException', message: `Unsupported op ${op}` });
    });
  });

  await new Promise<void>(resolve => server.listen(0, '127.0.0.1', resolve));
  const address = server.address();
  if (!address || typeof address === 'string') {
    throw new Error('Failed to bind wire server address.');
  }
  return { server, endpoint: `http://127.0.0.1:${address.port}` };
}

function makeSampleExchange(id: string, version = 1): StoredExchange {
  const now = new Date().toISOString();
  return {
    id,
    version,
    name: `Wire Swap ${id}`,
    details: 'SDK integration check',
    status: 'draft',
    organizerTokenHash: 'hash',
    participants: [],
    exclusions: [],
    assignments: null,
    drawMetadata: null,
    events: [],
    createdAt: now,
    updatedAt: now
  };
}

describe('AWS SDK v3 DynamoExchangeStore wire-protocol & restart integration (test-only HTTP DynamoDB wire harness)', () => {
  const tempDirs: string[] = [];

  afterEach(() => {
    for (const dir of tempDirs.splice(0)) {
      rmSync(dir, { recursive: true, force: true });
    }
  });

  it('supports DYNAMODB_ENDPOINT configuration locally while preserving FileExchangeStore default and AWS SDK prod defaults', () => {
    const defaultConfig = validateRuntimeConfig({}, 'node');
    expect(defaultConfig.storageDriver).toBe('file');
    expect(defaultConfig.dynamoEndpoint).toBeUndefined();

    const localDynamoCfg = validateRuntimeConfig(
      {
        STORAGE_DRIVER: 'dynamodb',
        DYNAMODB_TABLE: 'local-exchanges',
        DYNAMODB_ENDPOINT: 'http://127.0.0.1:8000',
        AWS_REGION: 'us-east-1'
      },
      'node'
    );
    expect(localDynamoCfg.storageDriver).toBe('dynamodb');
    expect(localDynamoCfg.dynamoEndpoint).toBe('http://127.0.0.1:8000');

    // In real production Lambda (not AWS_SAM_LOCAL), insecure http:// DYNAMODB_ENDPOINT is blocked
    expect(() =>
      validateRuntimeConfig(
        {
          NODE_ENV: 'production',
          DYNAMODB_TABLE: 'prod-table',
          ALLOWED_ORIGIN: 'https://app.example.com',
          DYNAMODB_ENDPOINT: 'http://127.0.0.1:8000'
        },
        'lambda'
      )
    ).toThrow(/https/i);

    // SAM Local allows local http:// DYNAMODB_ENDPOINT & http://localhost CORS when NODE_ENV=development
    const samLocalCfg = validateRuntimeConfig(
      {
        AWS_SAM_LOCAL: 'true',
        AWS_LAMBDA_FUNCTION_NAME: 'SecretSantaApiFunction',
        NODE_ENV: 'development',
        DYNAMODB_TABLE: 'local-exchanges',
        DYNAMODB_ENDPOINT: 'http://host.docker.internal:8000',
        ALLOWED_ORIGIN: 'http://localhost:5173'
      },
      'lambda'
    );
    expect(samLocalCfg.isProduction).toBe(false);
    expect(samLocalCfg.isSamLocal).toBe(true);

    // Normal AWS SDK client preserves default endpoint (undefined) when no endpoint is supplied
    const realAwsClient = createDynamoClient({ region: 'us-east-1' });
    expect(realAwsClient.config.endpoint).toBeUndefined();
    realAwsClient.destroy();

    const fileFallbackServer = createNodeServer({ dataDir: tmpdir() });
    fileFallbackServer.close();
    expect(new FileExchangeStore(tmpdir())).toBeDefined();
    expect(toWire(fromWire(toWire({ ok: true })))).toEqual({ M: { ok: { BOOL: true } } });
  });

  it('runs real @aws-sdk/client-dynamodb CRUD, OCC, Lambda routing, and server restart recovery over HTTP', async () => {
    const tempDir = mkdtempSync(join(tmpdir(), 'ss-ddb-wire-'));
    tempDirs.push(tempDir);
    const persistFile = join(tempDir, 'dynamo-wire-table.json');
    const harness = await startDynamoWireHarness(persistFile);

    try {
      const tableName = 'secret-santa-sorted-local-test';

      // 1. Table initialization (matches template.yaml schema)
      expect(
        await ensureExchangesTable(tableName, { endpoint: harness.endpoint, region: 'us-east-1' })
      ).toBe('created');
      expect(
        await ensureExchangesTable(tableName, { endpoint: harness.endpoint, region: 'us-east-1' })
      ).toBe('already_exists');

      // 2. Real DynamoExchangeStore CRUD + OCC over HTTP
      const store = new DynamoExchangeStore(tableName, {
        endpoint: harness.endpoint,
        region: 'us-east-1'
      });
      const rec1 = makeSampleExchange('wire-1', 1);
      await store.save(rec1, 0);
      expect((await store.get('wire-1'))?.name).toBe('Wire Swap wire-1');

      await expect(store.save(rec1, 0)).rejects.toBeInstanceOf(ConcurrencyError);

      await store.save({ ...rec1, version: 2, name: 'Wire Swap Updated' }, 1);
      expect((await store.list()).map(item => item.id)).toContain('wire-1');

      await expect(store.save({ ...rec1, version: 2, name: 'Stale' }, 1)).rejects.toBeInstanceOf(
        ConcurrencyError
      );
      await expect(store.delete('wire-1', 1)).rejects.toBeInstanceOf(ConcurrencyError);
      expect(await store.delete('wire-1', 2)).toBe(true);
      expect(await store.get('wire-1')).toBeNull();

      // 3. Full Node HTTP + Lambda + Restart Persistence flow against the same DynamoDB endpoint
      const srv1 = createNodeServer({
        storage: 'dynamodb',
        dynamoTable: tableName,
        dynamoEndpoint: harness.endpoint,
        awsRegion: 'us-east-1',
        isProduction: false
      });
      await new Promise<void>(resolve => srv1.listen(0, '127.0.0.1', resolve));
      const addr1 = srv1.address();
      if (!addr1 || typeof addr1 === 'string') throw new Error('Expected TCP port');
      const base1 = `http://127.0.0.1:${addr1.port}`;

      const createRes = await (
        await fetch(`${base1}/api/exchanges`, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ name: 'Dynamo Restart Swap', details: 'Local wire test' })
        })
      ).json() as { data: { exchange: ExchangeView; organizerToken: string } };
      const exId = createRes.data.exchange.id;
      const orgToken = createRes.data.organizerToken;

      const added = [];
      for (const name of ['Alice', 'Bob', 'Carol']) {
        const res = await (
          await fetch(`${base1}/api/exchanges/${exId}/participants`, {
            method: 'POST',
            headers: { 'Content-Type': 'application/json', 'X-Organizer-Token': orgToken },
            body: JSON.stringify({ name })
          })
        ).json() as { data: { participant: { id: string }; participantToken: string } };
        added.push(res.data);
      }

      await fetch(`${base1}/api/exchanges/${exId}/draw`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', 'X-Organizer-Token': orgToken },
        body: JSON.stringify({ samples: 25 })
      });
      await fetch(`${base1}/api/exchanges/${exId}/activate`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', 'X-Organizer-Token': orgToken }
      });
      await fetch(`${base1}/api/exchanges/${exId}/lock`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'X-Participant-Token': added[0].participantToken
        },
        body: JSON.stringify({ locked: true })
      });

      await new Promise<void>(resolve => srv1.close(() => resolve()));

      // Server 2 (simulates full application restart reading DynamoDB endpoint)
      const lambdaRestarted = createLambdaHandler({
        env: {
          AWS_SAM_LOCAL: 'true',
          NODE_ENV: 'development',
          DYNAMODB_TABLE: tableName,
          DYNAMODB_ENDPOINT: harness.endpoint,
          AWS_REGION: 'us-east-1',
          ALLOWED_ORIGIN: 'http://localhost:5173'
        }
      });

      const readRes = await lambdaRestarted({
        rawPath: `/api/exchanges/${exId}`,
        requestContext: { requestId: 'ddb-restart-1', http: { method: 'GET' } },
        headers: { 'x-organizer-token': orgToken }
      });
      expect(readRes.statusCode).toBe(200);
      const loadedView = (JSON.parse(readRes.body) as { data: { exchange: ExchangeView } }).data
        .exchange;
      expect(loadedView.name).toBe('Dynamo Restart Swap');
      expect(loadedView.status).toBe('active');
      expect(loadedView.participants[0].giftLocked).toBe(true);

      const assignRes = await lambdaRestarted({
        rawPath: `/api/exchanges/${exId}/assignment`,
        requestContext: { requestId: 'ddb-restart-2', http: { method: 'GET' } },
        headers: { 'x-participant-token': added[0].participantToken }
      });
      expect(assignRes.statusCode).toBe(200);
      expect(
        (
          JSON.parse(assignRes.body) as {
            data: { assignment: ParticipantAssignmentView };
          }
        ).data.assignment.recipient?.name
      ).toBeTruthy();
    } finally {
      await new Promise<void>(resolve => harness.server.close(() => resolve()));
    }
  });
});
