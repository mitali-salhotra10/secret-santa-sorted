import type { ExchangeStore } from './store.ts';
import type { StoredExchange } from './types.ts';

export interface DynamoDocumentClientLike {
  send(command: unknown): Promise<Record<string, unknown>>;
}

export interface DynamoCommandFactories {
  GetCommand: new (input: { TableName: string; Key: Record<string, unknown> }) => unknown;
  PutCommand: new (input: { TableName: string; Item: Record<string, unknown> }) => unknown;
  ScanCommand: new (input: { TableName: string }) => unknown;
  DeleteCommand: new (input: { TableName: string; Key: Record<string, unknown> }) => unknown;
}

/**
 * AWS DynamoDB ExchangeStore adapter using AWS SDK v3 DocumentClient interfaces.
 * Designed for AWS Lambda execution without forcing SDK dependencies in local dev.
 */
export class DynamoExchangeStore implements ExchangeStore {
  private readonly tableName: string;
  private readonly client: DynamoDocumentClientLike;
  private readonly commands: DynamoCommandFactories;

  constructor(
    tableName: string,
    client: DynamoDocumentClientLike,
    commands: DynamoCommandFactories
  ) {
    this.tableName = tableName;
    this.client = client;
    this.commands = commands;
  }

  async get(id: string): Promise<StoredExchange | null> {
    const result = await this.client.send(
      new this.commands.GetCommand({
        TableName: this.tableName,
        Key: { id }
      })
    );
    return (result.Item as StoredExchange | undefined) ?? null;
  }

  async save(exchange: StoredExchange): Promise<void> {
    await this.client.send(
      new this.commands.PutCommand({
        TableName: this.tableName,
        Item: exchange as unknown as Record<string, unknown>
      })
    );
  }

  async list(): Promise<StoredExchange[]> {
    const result = await this.client.send(
      new this.commands.ScanCommand({
        TableName: this.tableName
      })
    );
    const items = (result.Items as StoredExchange[] | undefined) ?? [];
    return items.sort((a, b) => b.updatedAt.localeCompare(a.updatedAt));
  }

  async delete(id: string): Promise<boolean> {
    await this.client.send(
      new this.commands.DeleteCommand({
        TableName: this.tableName,
        Key: { id }
      })
    );
    return true;
  }
}
