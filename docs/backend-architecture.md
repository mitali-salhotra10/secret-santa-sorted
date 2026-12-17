# Backend Architecture, Security & Storage Design

## 1. System Architecture Diagram

```mermaid
flowchart LR
  Client["React Frontend (src/App.tsx, src/client/api.ts)"] -->|HTTPS JSON + Tokens| APIGW["AWS HTTP API (Throttled + Strict CORS)"]
  APIGW --> Lambda["AWS Lambda (dist-server/server/lambda.js)"]
  Client -->|Local Dev Proxy /api| NodeHTTP["Local Node Server (src/server/index.ts)"]
  NodeHTTP --> Router["Shared API Router (src/server/app.ts)"]
  Lambda --> Router
  Router --> Validator["Config & Request Validator + Safe Logger"]
  Router --> Service["ExchangeService (src/server/service.ts)"]
  Service --> Engine["Matching & Repair Engine (src/engine/)"]
  Service --> Store["ExchangeStore Interface"]
  Store --> Mem["MemoryExchangeStore (Tests)"]
  Store --> File["FileExchangeStore (Serialized Local JSON)"]
  Store --> Dynamo["DynamoExchangeStore (Conditional Put + Paginated Scan)"]
  Dynamo --> DDB["Amazon DynamoDB (Exchanges Table)"]
```

## 2. Optimistic Concurrency & Storage Design

- Every `StoredExchange` carries a monotonic `version` integer (`1` at creation, incremented by `1` on every committed mutation).
- `ExchangeStore.save(exchange, expectedVersion)` enforces atomic compare-and-swap:
  - Creation (`expectedVersion === 0`): fails with `ConcurrencyError` (`409 CONFLICT`) if an item with the same `id` already exists.
  - Updates (`expectedVersion >= 1`): fails with `ConcurrencyError` if the stored version differs from `expectedVersion`.
- **Store Implementations:**
  - `MemoryExchangeStore`: Synchronous version assertion.
  - `FileExchangeStore`: Serializes reads/writes through an in-process async queue and writes via unique per-process/UUID temp files before atomic `renameSync`.
  - `DynamoExchangeStore`: Uses `ConditionExpression: 'attribute_not_exists(id)'` for creation, `ConditionExpression: '#v = :expectedVersion'` for updates/conditional deletes, translates `ConditionalCheckFailedException` into `ConcurrencyError`, and paginates `ScanCommand` via `ExclusiveStartKey` / `LastEvaluatedKey`.
- **Bounded Retry Policy:**
  - Only `setGiftLock` (toggling the caller's own lock to a target boolean) uses a bounded retry loop (`MAX_CONFLICT_RETRIES = 3`) because re-reading and re-applying a boolean lock is safe and idempotent.
  - All non-idempotent or race-sensitive operations (`addParticipant`, `removeParticipant`, `addExclusion`, `removeExclusion`, `generateDraw`, `activateExchange`, `completeExchange`, `processDropout`, `recoverFromRepairFailure`, token rotations) fail fast with `409 CONFLICT` so concurrent requests never produce duplicate events or overwrite each other.

## 3. DynamoDB Single-Item Schema & 400 KB Safety Limits

- **Table Key:** `id` (`S`, Partition Key), `PAY_PER_REQUEST` billing, Point-in-Time Recovery enabled.
- **Why single-item storage:** Keeping participants, exclusions, assignments, locks, and events in one item guarantees atomic multi-field transitions (for example, updating `assignments`, resetting `initialGiver.giftLocked`, marking `dropout`, and recording `repair_completed` in a single conditional `PutCommand`).
- **Explicit Domain Limits (`EXCHANGE_LIMITS`):**
  - `MAX_PARTICIPANTS = 100`
  - `MAX_EXCLUSIONS = 500`
  - `MAX_EVENTS = 300` (enforced explicitly with `409 EVENT_LIMIT_REACHED`; audit events are never silently discarded)
  - `MAX_EXCHANGE_NAME = 100`, `MAX_EXCHANGE_DETAILS = 500`, `MAX_PARTICIPANT_NAME = 80`
- **Scale Path Beyond 300 Events:** Move `events` to a separate `(exchangeId PK, eventId SK)` DynamoDB table using `TransactWriteItems` if exchanges ever need long-lived multi-year audit logs.

## 4. Access Control & Token Lifecycle

- **Public Routes:** `GET /api/health` and `GET /api/benchmarks/latest` (unless `EXPOSE_PUBLIC_BENCHMARKS=false`). Public exchange listing (`GET /api/exchanges`) and unauthenticated `GET /api/exchanges/:id` are disabled.
- **Organizer Routes (`X-Organizer-Token`):** Reading exchange details/events, managing participants and exclusions, drawing names, activating/completing exchanges, processing dropouts, recovering from `repair_failed`, rotating organizer/participant tokens, and revoking participant tokens.
- **Participant Routes (`X-Participant-Token`):** Reading only the caller's own recipient (`GET /api/exchanges/:id/assignment`) and toggling only the caller's own gift lock (`POST /api/exchanges/:id/lock`).
- **Token Security & Recovery:**
  - Tokens are 192-bit `randomBytes(24)` base64url strings stored solely as SHA-256 hashes and verified with `timingSafeEqual`.
  - Plaintext tokens are returned once on creation or rotation and never stored or logged.
  - **Revocation & Recovery:** Organizers can revoke a compromised participant token (`revoke-token`) or issue a fresh replacement (`rotate-token`, which immediately invalidates the old hash and logs an audit event). Organizers can rotate their own token via `rotate-organizer-token`. (If an organizer loses their own token with no backup, manual admin/database recovery is required since plaintext tokens are never persisted.)
  - **Limitation:** In this MVP, the organizer distributes one-time participant tokens manually without an email/SMS provider.

## 5. Lifecycle & `repair_failed` Policy

- `draft ↔ ready_for_draw → draw_generated → active → participant_dropped_out → repair_completed / repair_failed → completed`.
- Once in `repair_failed`, existing assignments remain untouched and further draws, locks, or dropouts are rejected (`409 INVALID_STATE`).
- If the group chooses to restart after an unrepairable lock conflict, the organizer may call `POST /api/exchanges/:id/recover` to clear assignments and locks, preserve remaining active participants and exclusions, and return to `ready_for_draw` (or `draft`) with an `exchange_recovered` audit entry.
