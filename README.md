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

- **Server-Side Engine (`src/engine/`)**: Matching (`draw.ts`), repair (`repair.ts`), benchmarking (`benchmark.ts`), and domain types (`types.ts`). Uses `node:crypto` and is never imported into the browser bundle (enforced by `src/test/bundleBoundary.test.ts` and `tsconfig.app.json`).
- **Backend Service & Storage (`src/server/`)**:
  - `service.ts`: Exchange lifecycle state machine (`draft` → `ready_for_draw` → `draw_generated` → `active` → `participant_dropped_out` → `repair_completed` / `repair_failed` → `completed`), validation, token hashing (SHA-256 + `timingSafeEqual`), and event history.
  - `store.ts` & `dynamoStore.ts`: `ExchangeStore` interface with `MemoryExchangeStore` (tests), `FileExchangeStore` (atomic local JSON persistence), and `DynamoExchangeStore` (AWS DynamoDB adapter).
  - `app.ts`, `index.ts`, `lambda.ts`: Shared framework-free API handler running on both local Node HTTP and AWS Lambda HTTP API v2.
- **Minimal Functional Frontend (`src/App.tsx`, `src/client/api.ts`)**: Presentation and API calls only. Secret assignments are never placed in URLs, `localStorage`, `sessionStorage`, or logs.

## 5. API Overview

| Method & Path | Auth | Description |
| --- | --- | --- |
| `GET /api/health` | Public | Health check and storage driver status |
| `GET /api/exchanges` | Public | List non-secret exchange summaries |
| `POST /api/exchanges` | Public | Create exchange; returns `organizerToken` once |
| `GET /api/exchanges/:id` | Public | Sanitized exchange view (no assignments, no token hashes) |
| `POST /api/exchanges/:id/participants` | `X-Organizer-Token` | Add unique participant; returns `participantToken` once |
| `DELETE /api/exchanges/:id/participants/:pid` | `X-Organizer-Token` | Remove participant (pre-draw only) |
| `POST /api/exchanges/:id/participants/:pid/rotate-token` | `X-Organizer-Token` | Rotate a participant's private access token |
| `POST /api/exchanges/:id/exclusions` | `X-Organizer-Token` | Add one-way or mutual exclusion (pre-draw only) |
| `DELETE /api/exchanges/:id/exclusions` | `X-Organizer-Token` | Remove exclusion (pre-draw only) |
| `POST /api/exchanges/:id/draw` | `X-Organizer-Token` | Generate repair-ready draw (`samples` default `200`) |
| `POST /api/exchanges/:id/activate` | `X-Organizer-Token` | Transition exchange to `active` |
| `POST /api/exchanges/:id/complete` | `X-Organizer-Token` | Transition exchange to `completed` |
| `POST /api/exchanges/:id/dropouts` | `X-Organizer-Token` | Process single participant dropout & BFS repair |
| `GET /api/exchanges/:id/assignment` | `X-Participant-Token` | View only the authenticated participant's recipient |
| `POST /api/exchanges/:id/lock` | `X-Participant-Token` | Mark/unmark the authenticated participant's gift as bought |
| `GET /api/benchmarks/latest` | Public | Return stored benchmark report (`benchmarks/latest.json`) |
| `POST /api/benchmarks/run` | Public | Run live comparison benchmark with custom parameters |

## 6. Local Setup & Commands

Requires **Node.js 22+** (tested on Node `v26.15.0` with native TypeScript execution).

```bash
npm install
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
- `STORAGE_DRIVER` (`file` or `memory`, default `file`): Local storage backend.
- `DATA_DIR` (default `.data`): Directory for atomic JSON persistence.
- `SERVE_STATIC` (`true` or `false`, default `false`): Serve `dist/` from Node HTTP server.
- `ALLOWED_ORIGIN` (default `*` in local dev): CORS `Access-Control-Allow-Origin`.
- `VITE_API_BASE_URL` (optional): API Gateway URL when hosting frontend separately on Amplify.
- `DYNAMODB_TABLE` (AWS Lambda): DynamoDB table name for `DynamoExchangeStore`.

### Test Commands

```bash
npm test            # Run all Vitest unit, API, lifecycle, benchmark, and isolation tests
npm run build       # TypeScript check (tsc -b) + Vite production build
npm run build:server # Compile server + engine TypeScript to dist-server/
npm run benchmark   # Run reproducible benchmark and write benchmarks/latest.json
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

To reproduce with custom parameters:

```bash
npm run benchmark -- --trials=300 --participants=12 --samples=200 --locked=0.4 --couples=3
```

### Illustrative Example (Not Measured Benchmark Data)

> **Illustrative example only:** Consider 4 participants (`Alice, Bob, Carol, Dan`) with no exclusions, where `Bob` drops out:
> - **Conventional draw** `Alice -> Bob, Bob -> Alice, Carol -> Dan, Dan -> Carol`: `Alice` cannot directly take `Bob`'s recipient (`Alice` herself), forcing a 2-giver repair (`Alice` and `Carol`/`Dan`)—which fails completely if `Carol` and `Dan` have already locked their gifts.
> - **Repair-ready draw** `Alice -> Bob, Bob -> Carol, Carol -> Dan, Dan -> Alice`: `Alice` directly takes `Carol` in a 1-change repair even if `Alice`, `Carol`, and `Dan` all marked their gifts as purchased.

## 8. AWS Deployment Instructions

This repository includes:
- `amplify.yml` for **AWS Amplify Hosting** (builds `dist/` via `npm run build`).
- `template.yaml` (AWS SAM) + `src/server/lambda.ts` + `src/server/dynamoStore.ts` for **AWS Lambda + HTTP API + DynamoDB**.

> **Deployment status**: AWS credentials are not configured in the local development environment, so live AWS deployment has not been executed yet.

Remaining deployment steps once AWS CLI & SAM CLI credentials are configured:

1. Build the server bundle and deploy the SAM backend:
   ```bash
   npm run build:server
   sam build
   sam deploy --guided --stack-name secret-santa-sorted
   ```
2. Copy the `ApiEndpoint` output URL from the SAM stack.
3. In **AWS Amplify Console**, connect the GitHub repository `secret-santa-sorted` (`main` branch), keep `amplify.yml`, and set the environment variable `VITE_API_BASE_URL` to the SAM `ApiEndpoint` URL.
4. Set `AllowedOrigin` on the SAM stack to your Amplify app domain.

## 9. Known Limitations

- Single-dropout repair handles one dropout event per call (multiple sequential dropouts are supported as separate dropout actions, though each repair optimizes for the current state).
- If many givers are locked and exclusions are tight, no valid repair preserving other locked gifts may exist (`repair_failed`).
- `FileExchangeStore` is single-process local persistence intended for local dev/testing; production multi-instance deployment should use `DynamoExchangeStore` on AWS Lambda.
- The frontend is intentionally unpolished (functional MVP only, ready for the UI and visual design phase).

## 10. AI Tools Used During Development

- ChatGPT (initial scaffold drafting disclosure from the starter repository).
- Gemini (via Antigravity) for repository completion, matching-engine hardening, benchmark runner, backend API/storage, tests, and documentation.
