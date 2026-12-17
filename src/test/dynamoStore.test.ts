import { describe, expect, it } from 'vitest';
import {
  DynamoExchangeStore,
  type DynamoCommandFactories,
  type DynamoDocumentClientLike
} from '../server/dynamoStore.ts';
import { ConcurrencyError, StorageError } from '../server/errors.ts';
import type { StoredExchange } from '../server/types.ts';

class FakeGetCommand {
  readonly kind = 'get';
  readonly input: { TableName: string; Key: Record<string, unknown> };
  constructor(input: { TableName: string; Key: Record<string, unknown> }) {
    this.input = input;
  }
}

class FakePutCommand {
  readonly kind = 'put';
  readonly input: {
    TableName: string;
    Item: Record<string, unknown>;
    ConditionExpression?: string;
    ExpressionAttributeNames?: Record<string, string>;
    ExpressionAttributeValues?: Record<string, unknown>;
  };
  constructor(input: FakePutCommand['input']) {
    this.input = input;
  }
}

class FakeScanCommand {
  readonly kind = 'scan';
  readonly input: {
    TableName: string;
    ExclusiveStartKey?: Record<string, unknown>;
    Limit?: number;
  };
  constructor(input: FakeScanCommand['input']) {
    this.input = input;
  }
}

class FakeDeleteCommand {
  readonly kind = 'delete';
  readonly input: {
    TableName: string;
    Key: Record<string, unknown>;
    ConditionExpression?: string;
    ExpressionAttributeNames?: Record<string, string>;
    ExpressionAttributeValues?: Record<string, unknown>;
    ReturnValues?: 'ALL_OLD' | 'NONE';
  };
  constructor(input: FakeDeleteCommand['input']) {
    this.input = input;
  }
}

const fakeCommands: DynamoCommandFactories = {
  GetCommand: FakeGetCommand,
  PutCommand: FakePutCommand,
  ScanCommand: FakeScanCommand,
  DeleteCommand: FakeDeleteCommand
};

function makeExchange(id: string, version = 1, updatedAt = '2026-12-17T00:00:00.000Z'): StoredExchange {
  return {
    id,
    version,
    name: `Exchange ${id}`,
    details: '',
    status: 'draft',
    organizerTokenHash: 'hash',
    participants: [],
    exclusions: [],
    assignments: null,
    drawMetadata: null,
    events: [],
    createdAt: updatedAt,
    updatedAt
  };
}

describe('DynamoExchangeStore hardening', () => {
  it('uses conditional PutCommand for creation and versioned updates and translates conflicts', async () => {
    const records = new Map<string, StoredExchange>();
    const sentCommands: unknown[] = [];

    const fakeClient: DynamoDocumentClientLike = {
      async send(cmd: unknown) {
        sentCommands.push(cmd);
        if (cmd instanceof FakeGetCommand) {
          const item = records.get(String(cmd.input.Key.id));
          return item ? { Item: structuredClone(item) } : {};
        }
        if (cmd instanceof FakePutCommand) {
          const item = cmd.input.Item as unknown as StoredExchange;
          const existing = records.get(item.id);
          if (cmd.input.ConditionExpression === 'attribute_not_exists(id)') {
            if (existing) {
              const err = new Error('Conditional check failed');
              err.name = 'ConditionalCheckFailedException';
              throw err;
            }
            records.set(item.id, structuredClone(item));
            return {};
          }
          if (cmd.input.ConditionExpression === '#v = :expectedVersion') {
            const expected = cmd.input.ExpressionAttributeValues?.[':expectedVersion'];
            if (!existing || existing.version !== expected) {
              const err = new Error('Conditional check failed');
              err.name = 'ConditionalCheckFailedException';
              throw err;
            }
            records.set(item.id, structuredClone(item));
            return {};
          }
        }
        return {};
      }
    };

    const store = new DynamoExchangeStore('test-table', fakeClient, fakeCommands);
    const ex = makeExchange('ex-1', 1);

    await store.save(ex, 0);
    expect((sentCommands[0] as FakePutCommand).input.ConditionExpression).toBe(
      'attribute_not_exists(id)'
    );

    // Duplicate create rejected as ConcurrencyError
    await expect(store.save(ex, 0)).rejects.toBeInstanceOf(ConcurrencyError);

    // Valid versioned update succeeds
    const v2 = { ...ex, version: 2, name: 'Updated' };
    await store.save(v2, 1);

    // Stale version update rejected with ConcurrencyError without overwriting
    const stale = { ...ex, version: 2, name: 'Stale' };
    await expect(store.save(stale, 1)).rejects.toBeInstanceOf(ConcurrencyError);
    expect((await store.get('ex-1'))?.name).toBe('Updated');
  });

  it('paginates ScanCommand using ExclusiveStartKey and LastEvaluatedKey', async () => {
    const page1 = [makeExchange('a', 1, '2026-12-17T01:00:00Z')];
    const page2 = [makeExchange('b', 1, '2026-12-17T02:00:00Z')];
    let scanCalls = 0;

    const fakeClient: DynamoDocumentClientLike = {
      async send(cmd: unknown) {
        if (cmd instanceof FakeScanCommand) {
          scanCalls++;
          if (!cmd.input.ExclusiveStartKey) {
            return { Items: page1, LastEvaluatedKey: { id: 'a' } };
          }
          expect(cmd.input.ExclusiveStartKey).toEqual({ id: 'a' });
          return { Items: page2 };
        }
        return {};
      }
    };

    const store = new DynamoExchangeStore('test-table', fakeClient, fakeCommands);
    const all = await store.list();
    expect(scanCalls).toBe(2);
    expect(all.map(x => x.id)).toEqual(['b', 'a']);
  });

  it('supports conditional delete and wraps unexpected storage errors safely', async () => {
    const records = new Map<string, StoredExchange>([['ex-1', makeExchange('ex-1', 2)]]);

    const fakeClient: DynamoDocumentClientLike = {
      async send(cmd: unknown) {
        if (cmd instanceof FakeDeleteCommand) {
          const id = String(cmd.input.Key.id);
          const existing = records.get(id);
          if (cmd.input.ConditionExpression) {
            const expected = cmd.input.ExpressionAttributeValues?.[':expectedVersion'];
            if (!existing || existing.version !== expected) {
              const err = new Error('Condition failed');
              err.name = 'ConditionalCheckFailedException';
              throw err;
            }
          }
          if (!existing) return {};
          records.delete(id);
          return { Attributes: existing };
        }
        if (cmd instanceof FakeGetCommand) {
          throw new Error('DynamoDB throttling');
        }
        return {};
      }
    };

    const store = new DynamoExchangeStore('test-table', fakeClient, fakeCommands);
    await expect(store.delete('ex-1', 1)).rejects.toBeInstanceOf(ConcurrencyError);
    expect(await store.delete('ex-1', 2)).toBe(true);
    expect(await store.delete('ex-1')).toBe(false);
    await expect(store.get('ex-1')).rejects.toBeInstanceOf(StorageError);
  });
});
