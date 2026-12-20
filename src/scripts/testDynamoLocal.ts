import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import { DeleteTableCommand } from '@aws-sdk/client-dynamodb';
import {
  createDynamoClient,
  DynamoExchangeStore,
  ensureExchangesTable
} from '../server/dynamoStore.ts';
import { ConcurrencyError } from '../server/errors.ts';
import { createNodeServer } from '../server/index.ts';
import type { ExchangeView, StoredExchange } from '../server/types.ts';

/**
 * Real external DynamoDB Local / LocalStack verification script (`npm run test:dynamo-local`).
 * Requires a running DynamoDB-compatible endpoint (e.g. AWS DynamoDB Local on http://127.0.0.1:8000).
 */
async function main() {
  const endpoint = process.env.DYNAMODB_ENDPOINT?.trim() || 'http://127.0.0.1:8000';
  const region = process.env.AWS_REGION?.trim() || 'us-east-1';
  const tableName = `secret-santa-local-it-${randomUUID().slice(0, 8)}`;

  console.log(`Verifying real DynamoDB Local endpoint=${endpoint} table=${tableName}`);
  const status = await ensureExchangesTable(tableName, { endpoint, region });
  assert.equal(status, 'created');

  const store = new DynamoExchangeStore(tableName, { endpoint, region });
  const now = new Date().toISOString();
  const sample: StoredExchange = {
    id: 'local-ddb-1',
    version: 1,
    name: 'DynamoDB Local Test',
    details: 'Real endpoint check',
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

  try {
    await store.save(sample, 0);
    assert.equal((await store.get('local-ddb-1'))?.name, 'DynamoDB Local Test');
    await store.save({ ...sample, version: 2, name: 'Updated' }, 1);
    await assert.rejects(
      store.save({ ...sample, version: 2, name: 'Conflict' }, 1),
      ConcurrencyError
    );
    assert.ok((await store.list()).some(item => item.id === 'local-ddb-1'));
    assert.equal(await store.delete('local-ddb-1', 2), true);

    const srv1 = createNodeServer({
      storage: 'dynamodb',
      dynamoTable: tableName,
      dynamoEndpoint: endpoint,
      awsRegion: region,
      isProduction: false
    });
    await new Promise<void>(resolve => srv1.listen(0, '127.0.0.1', resolve));
    const addr1 = srv1.address();
    assert.ok(addr1 && typeof addr1 !== 'string');
    const created = (await (
      await fetch(`http://127.0.0.1:${addr1.port}/api/exchanges`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ name: 'Persistent Local Dynamo Swap' })
      })
    ).json()) as { data: { exchange: ExchangeView; organizerToken: string } };
    await new Promise<void>(resolve => srv1.close(() => resolve()));

    const srv2 = createNodeServer({
      storage: 'dynamodb',
      dynamoTable: tableName,
      dynamoEndpoint: endpoint,
      awsRegion: region,
      isProduction: false
    });
    await new Promise<void>(resolve => srv2.listen(0, '127.0.0.1', resolve));
    const addr2 = srv2.address();
    assert.ok(addr2 && typeof addr2 !== 'string');
    const loaded = (await (
      await fetch(`http://127.0.0.1:${addr2.port}/api/exchanges/${created.data.exchange.id}`, {
        headers: { 'X-Organizer-Token': created.data.organizerToken }
      })
    ).json()) as { data: { exchange: ExchangeView } };
    assert.equal(loaded.data.exchange.name, 'Persistent Local Dynamo Swap');
    await new Promise<void>(resolve => srv2.close(() => resolve()));

    console.log('DYNAMODB_LOCAL_INTEGRATION_OK');
  } finally {
    const raw = createDynamoClient({ endpoint, region });
    await raw.send(new DeleteTableCommand({ TableName: tableName })).catch(() => undefined);
    raw.destroy();
  }
}

main().catch(err => {
  console.error(err instanceof Error ? err.message : String(err));
  process.exit(1);
});
