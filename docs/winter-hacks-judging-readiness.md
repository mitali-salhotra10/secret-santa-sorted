# WeMakeDevs AWS Winter Hacks — Judging Readiness Evaluation

**Reference Rules:** `https://www.wemakedevs.org/aws/winter` & `https://www.wemakedevs.org/aws/winter/rules`  
**Date:** 2026-12-20

> **Mandatory Competition Rule:** Judging scores *only* what is submitted in the public repository, written summary, and **< 3-minute YouTube demo video** (no live defense calls). Features not shown in the demo video do not count, and local projects are judged fairly alongside deployed builds when AWS usage & architecture are honest.

---

## 1. Idea and Impact

- **What judges expect:** A genuine real-world problem, clear audience, meaningful solution over generic clones.
- **What the app implements:** Addresses the classic Secret Santa failure where one last-minute dropout breaks the gift ring after participants have already bought presents. Pre-draw candidate scoring minimizes fragile handovers, and shortest-augmenting-path BFS repairs around bought-gift locks with minimal reassignments (`1` change wherever possible).
- **Evidence:** `src/engine/draw.ts`, `src/engine/repair.ts`, `src/scripts/runBenchmark.ts`, `benchmarks/latest.json`.
- **Status:** **STRONG / COMPLETE**
- **Gap & highest-priority improvement:** Ensure the <3-minute demo video clearly contrasts *why* locked gifts make naive re-draws painful and demonstrates a real 1-change repair live in the browser.

## 2. Built on AWS

- **What judges expect:** Meaningful integration with AWS cloud services/tools, reproducible IaC, and honest explanation (never claiming live cloud deployment if running locally).
- **What the app implements:**
  - `template.yaml` defines AWS SAM infrastructure: **API Gateway HTTP API v2** (throttled + strict CORS) -> **AWS Lambda (`nodejs22.x`)** -> **Amazon DynamoDB** (`PAY_PER_REQUEST`, PITR enabled, conditional OCC writes via `DynamoExchangeStore` using `@aws-sdk/client-dynamodb` + `@aws-sdk/lib-dynamodb`).
  - `amplify.yml` defines AWS Amplify Hosting (`VITE_API_BASE_URL` required).
  - `sam validate --lint` and `sam build` both pass locally (`SAM CLI 1.175.0`).
  - **Honest Local Gap:** Live AWS deployment (`sam deploy`, Amplify app) has **not** executed because no AWS credentials (`aws sts get-caller-identity` -> `NoCredentials`) are configured locally. Locally, `npm run dev:api` runs Node HTTP + `FileExchangeStore`.
- **Status:** **ARCHITETURE READY / NOT YET DEPLOYED TO CLOUD**
- **Highest-priority improvement:** Do not misrepresent local `FileExchangeStore` as live cloud DynamoDB. Either configure payment-free AWS credentials to deploy `template.yaml` + Amplify before submission OR honestly demo both the live local app and the validated SAM/Lambda/DynamoDB codebase + `sam build` + `lambda-workflow.test.ts` / `dynamoStore.test.ts` integration suites.

## 3. Design and Usability

- **What judges expect:** Clear onboarding for both organizers and participants, intuitive actions, understandable errors, mobile responsiveness, cohesive aesthetics that support usability.
- **What the app implements:** Rebuilt Royal Crimson × Evergreen Velvet interface with floating circular capsule navbar, 4 focused rooms (`Courtyard`, `Village`, `Host Atelier`, `Gift Chamber` — evaluator-only `Proof` UI removed), bold `Fraunces` typography, 3D Conservatory + 5-chapter Christmas Village (with accessible 2D fallback), masked token inputs, explicit confirmation banners for destructive actions, and responsive `390×844` mobile drawer.
- **Status:** **STRONG / COMPLETE** (verified in Chromium QA across desktop `1440×900` and mobile `390×844` plus post-polish `68/68` unit/UI tests)
- **Gap & highest-priority improvement:** Plaintext Host Tokens and Participant Keys are intentionally shown once in memory (with clear copy buttons and backup banner); email distribution is out of scope for MVP, so the demo should show copying the Swap ID & Host Token cleanly.

## 4. Execution

- **What judges expect:** Working core flows, persistence, reliable APIs, enforced privacy/security, minimal bugs, meaningful tests.
- **What the app implements:** End-to-end organizer & participant workflows backed by `FileExchangeStore` locally and `DynamoExchangeStore` for AWS; SHA-256 hashed tokens (`timingSafeEqual`); optimistic concurrency control (`version` + bounded retry on `setGiftLock`); 68 passing tests across 15 Vitest files; double-submit and race-condition guards in `App.tsx`.
- **Status:** **COMPLETE**
- **Gap & highest-priority improvement:** Keep the working tree clean/committed only when user approves PR/commit, preserve public Git commit timeline matching event dates, and verify mobile + full end-to-end browser QA without regressions.

## 5. Demo Video Readiness (< 3 Minutes, YouTube Public/Unlisted)

- **Recommended 2m 45s Demo Sequence:**
  1. **0:00–0:25 — Hook & Courtyard (`1440×900`):** State the problem (1 dropout ruining bought Secret Santa presents), show the 3D Royal Conservatory Courtyard and click **Enter the Village**.
  2. **0:25–0:55 — Interactive 3D Village Chapters:** Walk through **I The Village -> III Dropout -> IV Ho Ho, Fixed!** in the 3D scene to visually explain minimal-change repair around locked houses.
  3. **0:55–1:45 — Live Host Atelier & Gift Chamber E2E:** Create a swap, copy Swap ID + Host Token, add 4 friends + mutual exclusion, run **Generate Smart Draw** (`Draw Sorted`, organizer sees zero matches), **Start Shopping**, open one participant's **Gift Chamber**, break the wax seal, and click **I Bought This Gift** (locking the present). Refresh page and reopen via **Open Existing Swap** to prove real server persistence.
  4. **1:45–2:20 — Dropout & Minimal Repair:** Mark a participant **Dropped Out** -> show `"HO HO, FIXED! Only 1 person needed a new match"` while the locked gift stays untouched!
  5. **2:20–2:45 — AWS Serverless Architecture & Engineering Proof:** Briefly show `template.yaml`, `DynamoExchangeStore` conditional writes, `lambda.ts`, and `68/68` passing Vitest tests + `sam validate`/`sam build` (honestly noting local JSON persistence during local demo vs SAM/DynamoDB deployment readiness).
