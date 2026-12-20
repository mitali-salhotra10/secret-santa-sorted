import { ensureExchangesTable } from '../server/dynamoStore.ts';

async function main() {
  const tableName = process.env.DYNAMODB_TABLE?.trim() || 'secret-santa-sorted-exchanges';
  const endpoint = process.env.DYNAMODB_ENDPOINT?.trim() || 'http://127.0.0.1:8000';
  const region = process.env.AWS_REGION?.trim() || 'us-east-1';

  const result = await ensureExchangesTable(tableName, { endpoint, region });
  console.log(
    JSON.stringify({
      ok: true,
      tableName,
      endpoint,
      region,
      status: result
    })
  );
}

main().catch(err => {
  console.error(err instanceof Error ? err.message : String(err));
  process.exit(1);
});
