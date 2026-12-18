# Secret Santa, Sorted

A reliable Secret Santa exchange application built to **reduce the disruption caused by participant dropouts** and **repair dropouts using the fewest possible changes** to other participants' assignments.

## 1. Problem Statement

Traditional Secret Santa apps generate an arbitrary valid derangement and treat any later dropout as either an unrecoverable error or a trigger for a full re-draw. Once participants have already viewed their matches or purchased gifts, a full re-draw wastes money and breaks trust.

## 2. Core Technical Innovation

**Secret Santa, Sorted** pairs two complementary server-side mechanisms:

1. **Repair-Ready Draw Selection (`src/engine/draw.ts`)**:
   - Validates that the exchange rules admit a valid matching using exact bipartite matching (Kuhn's algorithm in `hasValidMatching`).
   - Samples valid candidate draws (default: `200`) using randomized backtracking with minimum-remaining-values ordering and `node:crypto` `randomInt`.
   - Scores each candidate draw by counting **blocked direct handovers** (`blockedHandoverCount`): the number of participants `d` whose Santa `g` cannot directly take `d`'s recipient `r` (`g === r` or `(g, r)` is excluded).
   - Selects randomly among the sampled candidates tied for the lowest score.

2. **Shortest Augmenting-Path Dropout Repair (`src/engine/repair.ts`)**:
   - When participant `d` drops out (`g -> d -> r`), removes `d` as both giver and recipient.
   - Performs a direct one-change handover (`g -> r`) when allowed and non-self.
   - Otherwise runs a breadth-first search (BFS) over unlocked active givers using `crypto.randomInt`-shuffled traversal order to find a minimum-changed-giver augmenting path from `g` to a giver who can take `r`.
   - Validates the resulting assignment (`validateAssignment`) before saving.

### Important Disclosures & Trade-Offs

- **Sampling heuristic, not a global optimum**: `generateRepairReadyDraw` selects the best draw among a finite sample of valid draws. Furthermore, randomized backtracking is not guaranteed to sample all valid matchings uniformly. It does not guarantee a globally optimal draw or eliminate all disruption.
- **Privacy trade-off**: When there are no exclusions, eliminating mutual 2-person pairs (`A <-> B`) means a participant can infer that their assigned recipient is not also their own Santa. This trade-off is intentionally disclosed to organizers and participants.

## 3. Gift Lock Semantics

Participants can mark their gift as purchased (`giftLocked: true`):

- **Protected givers**: Locks prevent the repair BFS from displacing any other giver who has already bought a gift.
- **Critical departing-Santa rule**: If a participant marked their gift as bought *for the person who dropped out* (`initialGiver`), they **must still be reassigned** so they are not left gifting to nobody. Their lock is **not** a reason to reject a repair; after reassignment, their lock resets for their new recipient while every other locked giver remains untouched.

## 4. System Architecture

See [docs/backend-architecture.md](docs/backend-architecture.md) and [docs/backend-audit.md](docs/backend-audit.md) for the full architecture diagram, concurrency model, DynamoDB schema limits, and security audit.

- **Server-Side Engine (`src/engine/`)**: Matching (`draw.ts`), repair (`repair.ts`), benchmarking (`benchmark.ts`), and domain types (`types.ts`). Never imported into the browser bundle (enforced by `src/test/bundleBoundary.test.ts` and `tsconfig.app.json`).
- **Hardened Backend Service & Storage (`src/server/`)**:
  - `service.ts`, `errors.ts`: Optimistic concurrency control (`version` + `ConcurrencyError`), bounded retries only for safe lock updates, explicit item-size limits (`100` participants, `500` exclusions, `300` events), SHA-256 token hashing with `timingSafeEqual`, token rotation/revocation, and deliberate `repair_failed` recovery.
  - `store.ts` & `dynamoStore.ts`: `MemoryExchangeStore` (tests), serialized `FileExchangeStore` (local dev), and `DynamoExchangeStore` (conditional `PutCommand`, paginated `ScanCommand`, conditional `DeleteCommand`).
  - `app.ts`, `config.ts`, `logger.ts`, `index.ts`, `lambda.ts`: Unified `{ data, requestId }` / `{ error: { code, message, requestId } }` responses, 1 MB body limit in both Node and Lambda, strict production CORS & env validation, production-gated live benchmarks, and secret-redacted structured logging.

## 5. API Overview

All success responses follow `{ data, requestId }` and error responses follow `{ error: { code, message, requestId } }`.

| Method & Path | Auth | Description |
| --- | --- | --- |
| `GET /api/health` | Public | Health check and storage/environment status |
| `GET /api/benchmarks/latest` | Public | Static stored benchmark report (`benchmarks/latest.json`) |
| `POST /api/benchmarks/run` | Disabled in prod unless `ENABLE_LIVE_BENCHMARKS=true` + `X-Admin-Token` | Run live comparison benchmark |
| `POST /api/exchanges` | Public | Create exchange; returns `organizerToken` once |
| `GET /api/exchanges/:id` | `X-Organizer-Token` | Sanitized exchange view (no assignments, no token hashes) |
| `POST /api/exchanges/:id/rotate-organizer-token` | `X-Organizer-Token` | Rotate organizer token & revoke old one |
| `POST /api/exchanges/:id/participants` | `X-Organizer-Token` | Add unique participant; returns `participantToken` once |
| `DELETE /api/exchanges/:id/participants/:pid` | `X-Organizer-Token` | Remove participant (pre-draw only) |
| `POST /api/exchanges/:id/participants/:pid/rotate-token` | `X-Organizer-Token` | Rotate participant token & revoke old one |
| `POST /api/exchanges/:id/participants/:pid/revoke-token` | `X-Organizer-Token` | Revoke participant token |
| `POST /api/exchanges/:id/exclusions` | `X-Organizer-Token` | Add one-way or mutual exclusion (pre-draw only) |
| `DELETE /api/exchanges/:id/exclusions` | `X-Organizer-Token` | Remove exclusion (pre-draw only) |
| `POST /api/exchanges/:id/draw` | `X-Organizer-Token` | Generate repair-ready draw (`samples` default `200`) |
| `POST /api/exchanges/:id/activate` | `X-Organizer-Token` | Transition exchange to `active` |
| `POST /api/exchanges/:id/complete` | `X-Organizer-Token` | Transition exchange to `completed` |
| `POST /api/exchanges/:id/recover` | `X-Organizer-Token` | Reset `repair_failed` exchange to pre-draw setup |
| `POST /api/exchanges/:id/dropouts` | `X-Organizer-Token` | Process single participant dropout & BFS repair |
| `GET /api/exchanges/:id/assignment` | `X-Participant-Token` | View only the authenticated participant's recipient |
| `POST /api/exchanges/:id/lock` | `X-Participant-Token` | Mark/unmark the authenticated participant's gift as bought |

## 6. Local Setup & Commands

Requires **Node.js 22+** (tested on Node `v26.15.0`).

```bash
npm ci
```

Run the backend API server and Vite frontend in two terminals:

```bash
# Terminal 1: API server on http://localhost:3001 (file persistence in .data/)
npm run dev:api

# Terminal 2: Vite dev server on http://localhost:5173 (proxies /api to :3001)
npm run dev
```

Or build both frontend and server and serve statically from Node:

```bash
npm run build
npm run build:server
SERVE_STATIC=true npm start
```

### Environment Variables

See `.env.example`:

- `PORT` (default `3001`): Local API server port.
- `STORAGE_DRIVER` (`file`, `memory`, or `dynamodb`; default `file` locally, `dynamodb` in Lambda).
- `DATA_DIR` (default `.data`): Directory for atomic JSON persistence.
- `SERVE_STATIC` (`true` or `false`, default `false`): Serve `dist/` from Node HTTP server.
- `ALLOWED_ORIGIN`: Comma-separated origin allowlist. Required HTTPS origin in production (`*` forbidden).
- `ENABLE_LIVE_BENCHMARKS` (`true` or `false`): Disabled by default in production (`NODE_ENV=production` / Lambda).
- `ADMIN_API_TOKEN`: Required if `ENABLE_LIVE_BENCHMARKS=true` in production.
- `EXPOSE_PUBLIC_BENCHMARKS` (default `true`): Controls `GET /api/benchmarks/latest`.
- `VITE_API_BASE_URL` (optional): API Gateway URL when hosting frontend separately on Amplify.
- `DYNAMODB_TABLE` (required in Lambda/DynamoDB mode): DynamoDB table name.

### Test & Build Commands

```bash
npm test             # Run all Vitest suites (engine, benchmark, concurrency, DynamoDB, API, security, lifecycle, UI, isolation)
npm run build        # TypeScript check (tsc -b) + Vite production build
npm run build:server # Compile server + Lambda package manifest to dist-server/
npm run benchmark    # Run reproducible benchmark and write benchmarks/latest.json
```

## 7. Benchmark Methodology & Measured Results

The reproducible runner (`src/scripts/runBenchmark.ts`) compares ordinary valid draws (`generateValidDraw`) against repair-ready sampled draws (`generateRepairReadyDraw`) across identical per-trial participant groups, mutual exclusions, randomly sampled gift locks, and dropout selections, using the same `repairDropout` algorithm.

### Measured Run (`benchmarks/latest.json`)

- **Environment**: Node `v26.15.0`, `win32` `x64`, `2026-12-17T08:39:07.061Z`, duration `4224 ms`
- **Parameters**: `300` trials, `12` participants, `200` repair-ready candidate samples, `40%` locked givers (`lockedFraction = 0.4`), `3` mutual exclusion pairs (`6` directed exclusion edges)

| Metric | Ordinary Valid Draw | Repair-Ready Sampled Draw |
| --- | --- | --- |
| Total trials | 300 | 300 |
| Successful repairs | 300 | 300 |
| One-change repairs | 259 | 300 |
| Failed repairs | 0 | 0 |
| Average changed givers (successful) | 1.1367 | 1.0000 |
| Worst-case changed givers | 2 | 1 |
| Avg blocked direct handovers | 1.6033 | 0.0000 |
| Change distribution | `{"1": 259, "2": 41}` | `{"1": 300}` |

## 8. AWS Deployment Instructions & Status

This repository includes:
- `amplify.yml` for **AWS Amplify Hosting** (verifies `VITE_API_BASE_URL` is set, installs with `npm ci`, and builds `dist/` via `npm run build`).
- `template.yaml` (AWS SAM) + `src/server/lambda.ts` + `src/server/dynamoStore.ts` + `dist-server/package.json` for **AWS Lambda + HTTP API (with throttling & strict CORS) + DynamoDB**.
- `.github/workflows/ci.yml` for automated CI on `main` and `feature/**` branches.

> **Deployment status**:
> - **AWS CLI:** Installed (`aws-cli/2.44.2`).
> - **SAM CLI:** Installed (`SAM CLI, version 1.175.0`).
> - **Docker:** Not installed (not required for `npm run build:server` or native `sam build` on `nodejs22.x`).
> - **Live AWS resources:** None deployed. Actual deployment is pending confirmation of a payment-free AWS account/credit option.

### Deployment Order (Once a Payment-Free AWS Account / Credit Option Is Ready)

Because the frontend needs the backend API URL (`VITE_API_BASE_URL`) and the backend CORS policy needs the Amplify frontend origin (`AllowedOrigin`), follow this exact sequence:

1. **Confirm your Amplify frontend origin** (connect the repository in AWS Amplify Console to reserve `https://<branch>.<app-id>.amplifyapp.com` before the final frontend build).
2. **Deploy the backend first (SAM + Lambda + API Gateway + DynamoDB):**
   ```bash
   npm run build:server
   sam validate --lint
   sam build
   sam deploy --guided --stack-name secret-santa-sorted --parameter-overrides AllowedOrigin=https://<YOUR-AMPLIFY-HTTPS-ORIGIN>
   ```
3. **Obtain the API endpoint:** Copy the `ApiEndpoint` output URL (`https://<api-id>.execute-api.<region>.amazonaws.com`) from the SAM stack outputs.
4. **Configure Amplify environment variable:** In **AWS Amplify Console → App settings → Environment variables**, set `VITE_API_BASE_URL` to the `ApiEndpoint` URL (no trailing slash).
5. **Deploy the frontend:** Trigger the Amplify build on `main`. `amplify.yml` verifies `VITE_API_BASE_URL` is present, runs `npm ci`, builds `dist/` with `npm run build`, and hosts the static Vite app. (Local development continues working without `VITE_API_BASE_URL` via the Vite `/api` proxy.)

## 9. Known Limitations

- Single-dropout repair handles one dropout event per call (sequential dropouts are supported across calls).
- If many givers are locked and exclusions are tight, no valid repair preserving other locked gifts may exist (`repair_failed`), in which case the organizer can explicitly reset via `POST /api/exchanges/:id/recover`.
- Participant access tokens are delivered manually by the organizer; no email/SMS delivery provider is configured.
- **Organizer host token recovery:** Managing or reopening an existing swap requires both the Swap ID and the organizer's host token—the Swap ID alone is not sufficient to regain organizer access. Because there is currently no email-based or self-service recovery mechanism if a host token is lost, organizers should save the initial Swap ID and host token securely when creating a swap. Organizer token rotation is available in the application to replace a known token, but it cannot recover a previously lost token.
- In-memory rate limiting is intentionally not used in Lambda; API Gateway HTTP API throttling protects production endpoints.

## 10. AI Tools Used During Development

- ChatGPT (initial scaffold drafting disclosure from the starter repository).
- Gemini (via Antigravity) for repository completion, matching-engine hardening, benchmark runner, UI/motion implementation, backend hardening, tests, CI, and documentation.
