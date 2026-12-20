# Data Persistence & Complete API Flow Audit

**Date:** 2026-12-20  
**Branch:** `feature/virtual-christmas-world-rebuild`

---

## 1. End-to-End Request & Persistence Architecture

```mermaid
flowchart LR
  UI["React UI (src/App.tsx)"] -->|JSON + X-Organizer-Token / X-Participant-Token| Client["API Client (src/client/api.ts)"]
  Client -->|Local Dev: Vite /api Proxy -> :3001| NodeSrv["Node HTTP Server (src/server/index.ts)"]
  Client -->|AWS Prod: HTTPS VITE_API_BASE_URL| APIGW["API Gateway HTTP API v2 (template.yaml)"]
  APIGW -->|ApiProxy /api/{proxy+}| Lambda["Lambda Adapter (src/server/lambda.ts)"]
  NodeSrv --> Router["Shared API Router (src/server/app.ts)"]
  Lambda --> Router
  Router --> Service["ExchangeService (src/server/service.ts)"]
  Service --> Engine["Matching & Repair Engine (src/engine/)"]
  Service --> Store{"ExchangeStore"}
  Store -->|Local Dev Default STORAGE_DRIVER=file| FileStore["FileExchangeStore (.data/exchanges.json)"]
  Store -->|Unit / Integration Tests| MemStore["MemoryExchangeStore"]
  Store -->|Lambda Runtime DYNAMODB_TABLE| DynamoStore["DynamoExchangeStore (src/server/dynamoStore.ts)"]
  DynamoStore -->|Conditional PutCommand / GetCommand / ScanCommand / DeleteCommand| DDB["Amazon DynamoDB ExchangesTable"]
```

---

## 2. Frontend Checks (`src/client/api.ts` & `src/App.tsx`)

- **API Base URL:** Configured via `import.meta.env.VITE_API_BASE_URL` (`src/client/api.ts` line 96). Locally, `VITE_API_BASE_URL` is unset so requests go to relative `/api/...`, which Vite (`vite.config.ts`) proxies to `http://localhost:3001`. In Amplify production (`amplify.yml`), builds fail cleanly unless `VITE_API_BASE_URL` is supplied.
- **No `localStorage` / `sessionStorage` Fallback:** Verified by `src/test/bundleBoundary.test.ts` (static regex check across `App.tsx`, `main.tsx`, `client/`, and `components/`) and direct code inspection: zero `localStorage` or `sessionStorage` calls exist anywhere in the codebase.
- **What Lives in Browser Memory Only vs. Server:**
  - **Browser Memory Only (`useState`):** `organizerToken`, `organizerTokensById`, `freshHostCredential`, `issuedTokens`, `participantToken`, `assignmentView`, and the quick-switch `exchanges` (`Saved Swaps`) list. On browser refresh, React state clears intentionally so secrets are never written to browser storage; reopening a swap via `Open Existing Swap` or `Open My Gift Box` fetches authoritative state back from the server.
  - **Server Persisted (`StoredExchange`):** Exchange metadata, `version`, `status`, `organizerTokenHash`, `participants` (names, statuses, `giftLocked`, `giftLockedAt`, `tokenHash`), `exclusions`, sealed `assignments` map, `drawMetadata`, and `events` audit trail.
- **Response Parsing & Error Handling:** `request()` safely inspects `res.text()`, attempts `JSON.parse`, never throws a raw `SyntaxError` on HTML/plain-text gateway errors, and unwraps `{ data, requestId }` envelopes.
- **Stale-Request & Double-Submit Protection:** Request sequence refs (`openRequestSeqRef`, `participantAddSeqRef`, `removeParticipantSeqRef`, `rotateHostSeqRef`, `dropoutSeqRef`, `completeSeqRef`, `recoverSeqRef`, `lookupSeqRef`, etc.) and busy flags (`createBusy`, `reopenBusy`, `addParticipantBusy`, `removingParticipantById`, `exclusionBusy`, `drawBusy`, `activateBusy`, `completeBusy`, `recoverBusy`, `dropoutBusy`, `lookupBusy`, `lockBusy`) prevent out-of-order overwrites and duplicate submissions.

---

## 3. Backend & Persistence Checks (`src/server/`)

- **Local Development Server (`npm run dev:api` -> `src/server/index.ts`):**
  - Uses `validateRuntimeConfig(process.env, 'node')`.
  - Default `STORAGE_DRIVER` is `'file'` (`src/server/config.ts` line 77), writing atomically via serialized in-process queue + unique temp file + `renameSync` to `.data/exchanges.json` (`FileExchangeStore`).
  - Verified live `.data/exchanges.json` exists in workspace (`59,691` bytes populated during interactive QA sessions).
- **Lambda Runtime (`src/server/lambda.ts`):**
  - Forces `storageDriver = 'dynamodb'` (`validateRuntimeConfig(env, 'lambda')`).
  - Requires `DYNAMODB_TABLE` (throws explicit `CONFIG_ERROR` if absent) and strict HTTPS `ALLOWED_ORIGIN` in production.
  - Instantiates `DynamoExchangeStore(config.dynamoTable!)` (`src/server/dynamoStore.ts`), enforcing optimistic concurrency via `ConditionExpression: 'attribute_not_exists(id)'` on create (`expectedVersion === 0`) and `ConditionExpression: '#v = :expectedVersion'` on versioned updates/deletes.

---

## 4. Direct Persistence Test Evidence (Including Server Restart)

Executed isolated real-HTTP persistence check (`scratch/verify-persistence.mjs`) against two sequential Node HTTP servers (`FileExchangeStore` backed by an isolated temp directory):

1. **Server 1** served `GET /api/health` (`storage: "file"`), created `"Restart Audit Swap"`, added 4 guests (`Alice`, `Bob`, `Carol`, `Dave`), added mutual exclusion `Alice <-> Bob`, ran smart draw (`50` samples), activated the exchange, and locked `Alice`'s gift via `POST /api/exchanges/:id/lock`.
2. **Server 1 was closed completely.** Raw `exchanges.json` inspection confirmed `version: 9`, 4 participants, and zero plaintext `organizerToken` strings persisted on disk.
3. **Server 2** started on a fresh port reading only the temp directory:
   - `GET /api/exchanges/:id` returned `status: "active"`, `exclusions.length === 2`, `hasAssignments: true`, and `participants[0].giftLocked === true`.
   - `GET /api/exchanges/:id/assignment` with Alice's token returned her persisted recipient (`"Dave"`, honoring `Alice <-> Bob` exclusion) and `giftLocked: true`.
   - `POST /api/exchanges/:id/dropouts` (dropping `Bob`) succeeded after restart (`changedGiversCount: 1`).
4. **Browser Refresh Persistence (Chromium QA):** Creating an exchange in Chrome, adding guests/exclusions, locking a gift, reloading the browser page (`Saved Swaps (0)`), and submitting `Open Existing Swap` restored the complete persisted state from the running Node API server.

---

## 5. Mandatory Verification Answers

- **Is the frontend connected to the backend?** **Yes.** React calls `apiClient` in `src/client/api.ts`, proxied by Vite (`/api` -> `http://localhost:3001`) locally.
- **Is the backend running?** **Yes.** `npm run dev:api` is active locally on `http://127.0.0.1:3001` (`task-1628`), returning HTTP `200` on `/api/health`.
- **Does the API respond correctly?** **Yes.** All CRUD, exclusion, draw, assignment lookup, gift lock, token rotate/revoke, dropout repair, recovery reset, and error paths (`400`/`401`/`403`/`404`/`409`/`413`) return structured `{ data, requestId }` or `{ error: { code, message, requestId } }` responses.
- **Is DynamoDB configured?** **In code and SAM template (`template.yaml` + `DynamoExchangeStore`), yes; live AWS deployment, no.** `DynamoExchangeStore` is implemented, packaged into `dist-server` / `.aws-sam/build`, and verified against an injected client mock (`dynamoStore.test.ts`), while live DynamoDB table provisioning awaits AWS credentials/account activation.
- **Does the application write records and read them back?** **Yes.** Verified both in real browser QA against the running server and in isolated `FileExchangeStore` HTTP tests.
- **Does data survive browser refresh?** **Yes, on the backend.** Refresh clears in-memory React state/tokens cleanly (no browser storage leaks), and re-entering Swap ID + Host/Participant token reads back the complete persisted exchange and assignment.
- **Does data survive server restart?** **Yes.** Confirmed via `verify-persistence.mjs` across two sequential Node server processes reading the persisted `exchanges.json` file.
- **What storage is currently active locally?** **Local JSON file persistence (`FileExchangeStore` at `.data/exchanges.json`)** — NOT in-memory-only (`MemoryExchangeStore` is used only when `STORAGE_DRIVER=memory` or inside unit/Lambda tests) and NOT cloud DynamoDB yet.
- **What still requires AWS deployment?** Active AWS account credentials, running `sam deploy` to provision `ExchangesTable`, `SecretSantaHttpApi`, and `SecretSantaApiFunction`, setting `VITE_API_BASE_URL` to the deployed `ApiEndpoint`, and deploying the frontend via AWS Amplify.
