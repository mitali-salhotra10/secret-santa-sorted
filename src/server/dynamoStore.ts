import { DynamoDBClient } from '@aws-sdk/client-dynamodb';
import {
  DeleteCommand,
  DynamoDBDocumentClient,
  GetCommand,
  PutCommand,
  ScanCommand
} from '@aws-sdk/lib-dynamodb';
import { ConcurrencyError, StorageError } from './errors.ts';
import type { ExchangeStore } from './store.ts';
import type { StoredExchange } from './types.ts';

export interface DynamoDocumentClientLike {
  send(command: unknown): Promise<Record<string, unknown>>;
}

export interface DynamoCommandFactories {
  GetCommand: new (input: { TableName: string; Key: Record<string, unknown> }) => unknown;
  PutCommand: new (input: {
    TableName: string;
    Item: Record<string, unknown>;
    ConditionExpression?: string;
    ExpressionAttributeNames?: Record<string, string>;
    ExpressionAttributeValues?: Record<string, unknown>;
  }) => unknown;
  ScanCommand: new (input: {
    TableName: string;
    ExclusiveStartKey?: Record<string, unknown>;
    Limit?: number;
  }) => unknown;
  DeleteCommand: new (input: {
    TableName: string;
    Key: Record<string, unknown>;
    ConditionExpression?: string;
    ExpressionAttributeNames?: Record<string, string>;
    ExpressionAttributeValues?: Record<string, unknown>;
    ReturnValues?: 'ALL_OLD' | 'NONE';
  }) => unknown;
}

const DEFAULT_COMMANDS: DynamoCommandFactories = {
  GetCommand,
  PutCommand,
  ScanCommand,
  DeleteCommand
};

function isConditionalFailure(err: unknown): boolean {
  if (!err || typeof err !== 'object') return false;
  const candidate = err as { name?: string; Code?: string; __type?: string };
  return (
    candidate.name === 'ConditionalCheckFailedException' ||
    candidate.Code === 'ConditionalCheckFailedException' ||
    candidate.__type === 'ConditionalCheckFailedException'
  );
}

/**
 * AWS DynamoDB ExchangeStore using AWS SDK v3 DocumentClient with
 * optimistic concurrency Control (`version` ConditionExpression) and paginated scans.
 */
export class DynamoExchangeStore implements ExchangeStore {
  private readonly tableName: string;
  private readonly client: DynamoDocumentClientLike;
  private readonly commands: DynamoCommandFactories;

  constructor(
    tableName: string,
    client?: DynamoDocumentClientLike,
    commands: DynamoCommandFactories = DEFAULT_COMMANDS
  ) {
    if (!tableName || !tableName.trim()) {
      throw new Error('DynamoExchangeStore requires a non-empty tableName.');
    }
    this.tableName = tableName.trim();
    this.client = client ?? DynamoDBDocumentClient.from(new DynamoDBClient({}));
    this.commands = commands;
  }

  async get(id: string): Promise<StoredExchange | null> {
    try {
      const result = await this.client.send(
        new this.commands.GetCommand({
          TableName: this.tableName,
          Key: { id }
        })
      );
      return (result.Item as StoredExchange | undefined) ?? null;
    } catch (err) {
      throw new StorageError(
        err instanceof Error ? `Failed to load exchange: ${err.message}` : 'Failed to load exchange.'
      );
    }
  }

  async save(exchange: StoredExchange, expectedVersion: number): Promise<void> {
    if (!Number.isInteger(expectedVersion) || expectedVersion < 0) {
      throw new ConcurrencyError('expectedVersion must be a non-negative integer.');
    }

    const isCreate = expectedVersion === 0;
    if (isCreate && exchange.version !== 1) {
      throw new ConcurrencyError('New exchange must start at version 1.');
    }
    if (!isCreate && exchange.version !== expectedVersion + 1) {
      throw new ConcurrencyError('Updated exchange version must increment by 1.');
    }

    try {
      await this.client.send(
        new this.commands.PutCommand(
          isCreate
            ? {
                TableName: this.tableName,
                Item: exchange as unknown as Record<string, unknown>,
                ConditionExpression: 'attribute_not_exists(id)'
              }
            : {
                TableName: this.tableName,
                Item: exchange as unknown as Record<string, unknown>,
                ConditionExpression: '#v = :expectedVersion',
                ExpressionAttributeNames: { '#v': 'version' },
                ExpressionAttributeValues: { ':expectedVersion': expectedVersion }
              }
        )
      );
    } catch (err) {
      if (isConditionalFailure(err)) {
        throw new ConcurrencyError(
          isCreate
            ? 'Exchange already exists.'
            : `Version conflict while saving exchange (expected ${expectedVersion}).`
        );
      }
      throw new StorageError(
        err instanceof Error ? `Failed to save exchange: ${err.message}` : 'Failed to save exchange.'
      );
    }
  }

  async list(limit?: number): Promise<StoredExchange[]> {
    const items: StoredExchange[] = [];
    let exclusiveStartKey: Record<string, unknown> | undefined;

    try {
      do {
        const remaining = typeof limit === 'number' && limit > 0 ? limit - items.length : undefined;
        if (remaining !== undefined && remaining <= 0) break;

        const result = await this.client.send(
          new this.commands.ScanCommand({
            TableName: this.tableName,
            ...(exclusiveStartKey ? { ExclusiveStartKey: exclusiveStartKey } : {}),
            ...(remaining !== undefined ? { Limit: remaining } : {})
          })
        );
        const pageItems = (result.Items as StoredExchange[] | undefined) ?? [];
        items.push(...pageItems);
        exclusiveStartKey = result.LastEvaluatedKey as Record<string, unknown> | undefined;
      } while (exclusiveStartKey);

      const sorted = items.sort((a, b) => b.updatedAt.localeCompare(a.updatedAt));
      return typeof limit === 'number' && limit > 0 ? sorted.slice(0, limit) : sorted;
    } catch (err) {
      throw new StorageError(
        err instanceof Error ? `Failed to list exchanges: ${err.message}` : 'Failed to list exchanges.'
      );
    }
  }

  async delete(id: string, expectedVersion?: number): Promise<boolean> {
    try {
      const result = await this.client.send(
        new this.commands.DeleteCommand({
          TableName: this.tableName,
          Key: { id },
          ReturnValues: 'ALL_OLD',
          ...(expectedVersion !== undefined
            ? {
                ConditionExpression: '#v = :expectedVersion',
                ExpressionAttributeNames: { '#v': 'version' },
                ExpressionAttributeValues: { ':expectedVersion': expectedVersion }
              }
            : {})
        })
      );
      return Boolean(result.Attributes);
    } catch (err) {
      if (isConditionalFailure(err)) {
        throw new ConcurrencyError(
          `Version conflict while deleting exchange (expected ${expectedVersion}).`
        );
      }
      throw new StorageError(
        err instanceof Error ? `Failed to delete exchange: ${err.message}` : 'Failed to delete exchange.'
      );
    }
  }
}
