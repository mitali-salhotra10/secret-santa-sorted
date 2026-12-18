# Backend Production Hardening Audit

**Repository:** `secret-santa-sorted`  
**Branch:** `feature/backend-production-hardening` (branched from `main` at `50aa223`)  
**Scope:** Backend architecture, concurrency control, DynamoDB hardening, privacy & access control, validation, observability, Lambda/SAM packaging, CI, and AWS deployment readiness. (Frontend visuals are frozen.)

---

## 1. Existing Implementation Inventory

| Area | Current Files | What Already Works |
| --- | --- | --- |
| Matching & Repair Engine | `src/engine/draw.ts`, `src/engine/repair.ts`, `src/engine/types.ts` | Exact bipartite feasibility check (`hasValidMatching`), randomized backtracking draw, blocked-handover scoring (`generateRepairReadyDraw`), shortest augmenting-path BFS repair with `crypto.randomInt` tie-breaking, locked `initialGiver` exemption, post-repair `validateAssignment`. |
| Benchmark Runner | `src/engine/benchmark.ts`, `src/scripts/runBenchmark.ts`, `benchmarks/latest.json` | Reproducible ordinary vs. repair-ready comparison with change distributions and failure counts. |
| Service & Security | `src/server/service.ts`, `src/server/security.ts`, `src/server/types.ts` | Lifecycle state machine, SHA-256 token hashing with `timingSafeEqual`, event log, private single-recipient lookup, gift lock toggling. |
| Storage & Runtime | `src/server/store.ts`, `src/server/dynamoStore.ts`, `src/server/app.ts`, `src/server/index.ts`, `src/server/lambda.ts` | `ExchangeStore` abstraction (`MemoryExchangeStore`, `FileExchangeStore`, `DynamoExchangeStore`), framework-free HTTP router, local Node server, Lambda HTTP API v2 adapter. |
| Packaging & Infra | `template.yaml`, `amplify.yml`, `tsconfig.server.json`, `.env.example` | SAM template with HTTP API + DynamoDB table, Amplify frontend build spec, server TypeScript build (`dist-server/`). |
| Automated Tests | `src/test/*.test.{ts,tsx}` | 38 passing tests covering engine, benchmarks, API basics, lifecycle, bundle isolation, and UI components. |

---

## 2. Problems Identified

### A. Concurrent Data Updates (Critical)
- **No optimistic concurrency control:** `StoredExchange` has no `version` field. `ExchangeService` performs `get()` → mutate → `save()` unconditionally across `MemoryExchangeStore`, `FileExchangeStore`, and `DynamoExchangeStore`. Two concurrent requests (e.g., two simultaneous `addParticipant`, `setGiftLock`, or `processDropout` calls) silently overwrite each other.
- **Unsafe file-store concurrency:** `FileExchangeStore` reads and writes a single `exchanges.json` using a fixed `.tmp` filename (`exchanges.json.tmp`). Concurrent requests in the same Node process race on both the read-modify-write cycle and the temporary file path.

### B. DynamoDB Production Readiness & 400 KB Item Limit
- **Unconditional writes:** `DynamoExchangeStore.save()` calls `PutCommand` without a `ConditionExpression` distinguishing creation (`attribute_not_exists(id)`) from versioned updates (`#v = :expectedVersion`).
- **Missing pagination:** `DynamoExchangeStore.list()` performs a single unpaginated `ScanCommand` ignoring `LastEvaluatedKey`.
- **No error translation:** `ConditionalCheckFailedException` and AWS SDK failures are not mapped to typed domain errors.
- **No item-size guards:** A single `StoredExchange` document holds participants, exclusions, assignments, and `events`. Without hard bounds on participants, exclusions, and events, an unbounded exchange could approach DynamoDB's 400 KB item limit.

### C. Privacy & Access Control Gaps
- **Public exchange listing:** `GET /api/exchanges` exposes all exchange IDs, names, descriptions, and statuses without authentication.
- **Public exchange details:** `GET /api/exchanges/:id` returns participant names, gift-lock status, exclusion rules, and event history to unauthenticated callers.
- **Incomplete token lifecycle:** Organizer token rotation is missing; participant token rotation does not record an audit event; there is no explicit participant token revocation endpoint.

### D. API Validation, Response Envelope & Logging
- **Inconsistent contract:** Success payloads return bare domain objects without a `requestId`, and error responses lack `requestId`.
- **Lambda body-size gap:** `src/server/index.ts` enforces a `1 MB` JSON limit, but `src/server/lambda.ts` parses arbitrarily large `event.body` strings.
- **No structured logging:** Requests lack correlation `requestId`s and structured operational logs (with strict secret/token/assignment redaction).

### E. Benchmark Abuse, CORS & Production Env Validation
- **Unauthenticated expensive compute:** `POST /api/benchmarks/run` can be invoked publicly in production to run 1,000-trial simulations.
- **Wildcard CORS default:** Both `app.ts` and `template.yaml` default `ALLOWED_ORIGIN` to `'*'` with no API Gateway throttling configured.
- **Silent memory fallback in Lambda:** If `DYNAMODB_TABLE` is missing in `lambda.ts`, it silently falls back to `MemoryExchangeStore`, losing data across invocations.

### F. Lambda Dependencies & Packaging
- **Implicit SDK dependency:** `lambda.ts` dynamically imports `@aws-sdk/client-dynamodb` and `@aws-sdk/lib-dynamodb`, which are not declared in `package.json` or packaged into `dist-server/`.

### G. Lifecycle Recovery Policy
- **`repair_failed` deadlock:** When an exchange hits `repair_failed` (e.g., locked gifts block every augmenting path), existing assignments are preserved, but there is no explicit, auditable organizer recovery mechanism if the group chooses to reset to setup.

---

## 3. Implementation Decisions

1. **Optimistic Concurrency (`version` + `ConcurrencyError`):**
   - `StoredExchange` starts at `version: 1` and increments on every `save(exchange, expectedVersion)` (`expectedVersion = 0` for creation).
   - `MemoryExchangeStore`, `FileExchangeStore` (protected by a serialized async write queue + unique temp file), and `DynamoExchangeStore` (`ConditionExpression`) all enforce atomic compare-and-swap and throw `ConcurrencyError`.
   - **Bounded retry policy:** Safe idempotent/re-checkable operations (specifically `setGiftLock`) retry up to 3 times on `ConcurrencyError` by re-reading the latest state. Non-idempotent or race-sensitive operations (`processDropout`, `generateDraw`, `activateExchange`, `completeExchange`, token rotations, participant/exclusion edits) fail fast with `409 CONFLICT` rather than silently retrying.
2. **DynamoDB Limits & Schema:**
   - Keep the single-table single-item design for hackathon simplicity and atomic multi-field transitions (`assignments` + `participants` + `events` committed together in one `PutCommand`), guarded by hard domain limits:
     - `MAX_PARTICIPANTS = 100`
     - `MAX_EXCLUSIONS = 500`
     - `MAX_EVENTS = 300` (never silently discarded; capped with explicit error and documented split-table migration path beyond 300 events).
   - Add full `LastEvaluatedKey` / `ExclusiveStartKey` pagination in `DynamoExchangeStore.list()` (note: public listing route is removed; `list()` remains available for internal/admin tooling).
3. **Strict Access Policy:**
   - Public routes: `GET /api/health` and `GET /api/benchmarks/latest` (synthetic aggregate benchmark data only).
   - Remove `GET /api/exchanges` from public routes (`404` / disabled).
   - Require `X-Organizer-Token` on `GET /api/exchanges/:id` and all organizer management endpoints.
   - Require `X-Participant-Token` on `GET /api/exchanges/:id/assignment` and `POST /api/exchanges/:id/lock`.
   - Add organizer token rotation (`POST /api/exchanges/:id/rotate-organizer-token`), participant token revocation (`POST /api/exchanges/:id/participants/:pid/revoke-token`), and audit events for all token rotations/revocations.
   - Update `src/client/api.ts` (and minimal session-list state in `src/App.tsx` without touching any visual design or layout) so the frontend sends `X-Organizer-Token` when loading an exchange and unwraps `{ data, requestId }`.
4. **Unified Response Envelope & Validation:**
   - Standardize responses to `{ data, requestId }` and `{ error: { code, message, requestId } }`.
   - Enforce `1 MB` body limit and strict JSON/parameter/body validation in both Node HTTP and Lambda handlers, plus structured safe logging (never logging tokens, request bodies of auth/secret endpoints, or assignment maps).
5. **Benchmark Restriction, CORS & Production Config:**
   - Disable `POST /api/benchmarks/run` in production unless `ENABLE_LIVE_BENCHMARKS=true` and valid `X-Admin-Token` (`ADMIN_API_TOKEN`) is provided.
   - Require explicit non-`*` `ALLOWED_ORIGIN` in production; support comma-separated origin allowlists with `Vary: Origin`.
   - Fail clearly at Lambda/server startup in production if `DYNAMODB_TABLE` or `ALLOWED_ORIGIN` is missing or invalid.
6. **Deliberate `repair_failed` Recovery Policy:**
   - Keep `repair_failed` locked against draw/dropout/lock mutations, and expose an explicit organizer-only `POST /api/exchanges/:id/recover` action that clears `assignments` and locks, preserves active participants and exclusions, transitions to `ready_for_draw` (or `draft`), and logs `exchange_recovered_from_failure`.
7. **AWS Packaging & CI:**
   - Explicitly install `@aws-sdk/client-dynamodb` and `@aws-sdk/lib-dynamodb` in `package.json`, bundle the Lambda handler cleanly (or include runtime deps in SAM build), configure HTTP API throttling and strict CORS in `template.yaml`, and add `.github/workflows/ci.yml`.

---

## 4. Remaining Deployment Blockers

- **AWS Credentials & Account Access:** AWS CLI (`2.44.2`) and SAM CLI (`1.175.0`) are installed locally (Docker is not installed), but AWS credentials are not configured locally, no AWS resources have been deployed, and AWS account activation / payment-free deployment access is still unresolved.

---

## 5. Hardening Verification Coverage Added

- Added dedicated local AWS Lambda runtime integration tests in `src/test/lambda.test.ts` and `src/test/lambda-workflow.test.ts` covering `GET /api/health`, API Gateway `requestId` propagation, `rawPath`/`http.path` routing, UTF-8 and Base64 JSON parsing, `400 INVALID_JSON`, `413 PAYLOAD_TOO_LARGE`, response headers, `{ data, requestId }` / `{ error }` envelope parity, and full `create -> participants -> draw -> private assignment -> 401/403` workflows using an injected `MemoryExchangeStore` (no live AWS calls or credentials).
- **Current Environment & Deployment Status:**
  - AWS CLI `2.44.2` is installed.
  - SAM CLI `1.175.0` is installed.
  - Docker is not installed.
  - AWS credentials are not configured.
  - No AWS resources have been deployed.
  - AWS account activation/payment-free deployment access is still unresolved.
