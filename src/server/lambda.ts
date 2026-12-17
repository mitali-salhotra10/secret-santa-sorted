import { createApiHandler } from './app.ts';
import { DynamoExchangeStore, type DynamoCommandFactories, type DynamoDocumentClientLike } from './dynamoStore.ts';
import { MemoryExchangeStore } from './store.ts';

interface ApiGatewayHttpEvent {
  rawPath?: string;
  requestContext?: {
    http?: {
      method?: string;
      path?: string;
    };
  };
  headers?: Record<string, string | undefined>;
  body?: string | null;
  isBase64Encoded?: boolean;
}

interface ApiGatewayHttpResult {
  statusCode: number;
  headers: Record<string, string>;
  body: string;
}

let cachedHandler: ReturnType<typeof createApiHandler> | null = null;

async function getHandler() {
  if (cachedHandler) return cachedHandler;

  const tableName = process.env.DYNAMODB_TABLE;
  if (tableName) {
    // Dynamically import AWS SDK v3 in Lambda runtime so local dev needs no AWS SDK install.
    const dynamoClientMod = (await import('@aws-sdk/client-dynamodb' as string)) as {
      DynamoDBClient: new (config: Record<string, unknown>) => unknown;
    };
    const docMod = (await import('@aws-sdk/lib-dynamodb' as string)) as {
      DynamoDBDocumentClient: { from: (client: unknown) => DynamoDocumentClientLike };
    } & DynamoCommandFactories;

    const client = docMod.DynamoDBDocumentClient.from(new dynamoClientMod.DynamoDBClient({}));
    const store = new DynamoExchangeStore(tableName, client, {
      GetCommand: docMod.GetCommand,
      PutCommand: docMod.PutCommand,
      ScanCommand: docMod.ScanCommand,
      DeleteCommand: docMod.DeleteCommand
    });
    cachedHandler = createApiHandler({ store, storageName: 'dynamodb' });
    return cachedHandler;
  }

  cachedHandler = createApiHandler({
    store: new MemoryExchangeStore(),
    storageName: 'memory-fallback'
  });
  return cachedHandler;
}

export async function handler(event: ApiGatewayHttpEvent): Promise<ApiGatewayHttpResult> {
  const api = await getHandler();
  const method = event.requestContext?.http?.method ?? 'GET';
  const path = event.rawPath ?? event.requestContext?.http?.path ?? '/';

  let parsedBody: unknown;
  if (event.body) {
    const raw = event.isBase64Encoded
      ? Buffer.from(event.body, 'base64').toString('utf8')
      : event.body;
    try {
      parsedBody = JSON.parse(raw);
    } catch {
      return {
        statusCode: 400,
        headers: { 'Content-Type': 'application/json; charset=utf-8' },
        body: JSON.stringify({
          error: { code: 'INVALID_JSON', message: 'Malformed JSON request body.' }
        })
      };
    }
  }

  const response = await api({
    method,
    path,
    headers: event.headers ?? {},
    body: parsedBody
  });

  return {
    statusCode: response.status,
    headers: response.headers,
    body: response.body === null ? '' : JSON.stringify(response.body)
  };
}
