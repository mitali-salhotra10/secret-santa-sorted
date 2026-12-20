# Security & Privacy Audit

**Date:** 2026-12-20  
**Scope:** Authentication, authorization boundaries, cryptography, privacy isolation, input bounds, CORS/rate limits, IAM policy, and frontend credential hygiene.

---

## 1. Authentication & Cryptographic Token Lifecycle

- **Generation (`src/server/security.ts`):** `generateAccessToken()` produces `randomBytes(24).toString('base64url')` (**192 bits** of CSPRNG entropy).
- **Storage & Comparison:** Only SHA-256 hex digests (`hashToken`) are saved in `StoredExchange` (`organizerTokenHash`, `participant.tokenHash`). Verification normalizes raw tokens by trimming whitespace and executes constant-time `crypto.timingSafeEqual(Buffer.from(candidateHash, 'hex'), Buffer.from(expectedHash, 'hex'))`.
- **Token Rotation:**
  - **Organizer (`POST /api/exchanges/:id/rotate-organizer-token`):** Immediately overwrites `organizerTokenHash` with a new hash and logs `organizer_token_rotated`; previous token is immediately rejected (`403 FORBIDDEN`).
  - **Participant (`POST /api/exchanges/:id/participants/:pid/rotate-token`):** Immediately overwrites `participant.tokenHash`, un-revokes access if previously revoked, clears any stale preview credentials matching that participant in the organizer's UI (`clearStaleParticipantPreview`), and logs `participant_token_rotated`.
- **Participant Token Revocation (`POST /api/exchanges/:id/participants/:pid/revoke-token`):** Sets `participant.tokenHash = null`, sets `tokenRevoked: true` in organizer views, blocks `/assignment` and `/lock` (`403 FORBIDDEN`), and clears stale preview state in `App.tsx`.

---

## 2. Privacy & Access Boundaries (Verified by Automated Tests & Browser QA)

| Security Control | Server Enforcement | Evidence | Status |
|---|---|---|---|
| **Organizer routes require valid `X-Organizer-Token`** | `requireOrganizer` returns `401 UNAUTHORIZED` when missing, `403 FORBIDDEN` when invalid | `api.test.ts`, `securityAndDeployment.test.ts`, `lambda-workflow.test.ts` | **PASS** |
| **Participant routes require valid `X-Participant-Token`** | `findParticipantByToken` returns `401` / `403` when missing/invalid/revoked | `securityAndDeployment.test.ts`, `lambda-workflow.test.ts`, Chrome QA | **PASS** |
| **Role isolation (no cross-role token privilege escalation)** | Participant tokens rejected (`403`) on organizer routes (`GET /exchanges/:id`, `/dropouts`, etc.); Organizer tokens rejected (`403`) on participant routes (`/assignment`, `/lock`) | `securityAndDeployment.test.ts` lines 52–92 | **PASS** |
| **Organizer never sees assignments** | `toExchangeView` returns only `hasAssignments: boolean`, `drawMetadata`, and per-participant `giftLocked` status — never the `assignments` map or recipient IDs | `api.test.ts`, `openExistingSwap.test.tsx`, Chrome QA | **PASS** |
| **Participant sees ONLY their own match** | `getParticipantAssignment` computes `recipient` strictly from `exchange.assignments[participant.id]` | `lambda-workflow.test.ts`, `api.test.ts`, Chrome QA | **PASS** |
| **No public exchange directory** | `GET /api/exchanges` returns `404 NOT_FOUND` so callers cannot enumerate other groups | `api.test.ts` line 23+, `securityAndDeployment.test.ts` | **PASS** |
| **Frontend bundle & storage isolation** | Static test verifies zero `node:crypto`, `engine/`, `server/`, `localStorage`, or `sessionStorage` references in `src/App.tsx`, `src/client/`, `src/components/` | `src/test/bundleBoundary.test.ts`, `openExistingSwap.test.tsx` | **PASS** |
| **Secrets & admin gating** | `ADMIN_API_TOKEN` optional hashed comparison in `app.ts`; production config fails startup if `LIVE_BENCHMARKS=true` without `ADMIN_API_TOKEN` or if `ALLOWED_ORIGIN` is missing or `*` / non-HTTPS | `config.ts`, `securityAndDeployment.test.ts` | **PASS** |
| **Safe operational logging** | Logger emits structured JSON (`requestId`, `method`, `path`, `status`, `durationMs`, `errorCode`) and never logs headers, request bodies, tokens, hashes, or assignments | `securityAndDeployment.test.ts` log assertion | **PASS** |

---

## 3. Infrastructure & Transport Security (`template.yaml`)

- **Body Size & JSON Validation:** Enforced identically (`1 MB` max payload -> `413 PAYLOAD_TOO_LARGE`; malformed JSON -> `400 INVALID_JSON`; route IDs checked against `/^[A-Za-z0-9_-]{1,128}$/`) in both `index.ts` and `lambda.ts`.
- **CORS:** `template.yaml` constrains `AllowedOrigin` to `^https://[A-Za-z0-9.-]+(:[0-9]+)?$` (no `*`), matching runtime `parseAllowedOrigins`.
- **Throttling:** `SecretSantaHttpApi` configures `ThrottlingBurstLimit: 50` and `ThrottlingRateLimit: 25` requests/sec.
- **IAM Least Privilege:** `SecretSantaApiFunction` policy grants `dynamodb:GetItem`, `dynamodb:PutItem`, `dynamodb:DeleteItem`, and `dynamodb:Scan` scoped strictly to `!GetAtt ExchangesTable.Arn` (`*` resources avoided).
  - *Note on `dynamodb:Scan`:* Included solely because `DynamoExchangeStore.list()` satisfies the `ExchangeStore` interface; no public HTTP endpoint exposes `Scan`, and removing `dynamodb:Scan` from IAM is safe if `list()` isn't needed in production Lambda admin tooling.

---

## 4. Residual Risks / Accepted MVP Trade-Offs

1. **Organizer Credential Recovery:** Plaintext host tokens are shown once at creation or rotation and cannot be recovered if lost (documented in [README.md](file:///c:/Users/MITALI%20SALHOTRA/OneDrive/Desktop/Secret%20Santa/secret-santa-sorted/README.md) / backend docs). Adding email-based magic-link recovery requires an outbound email service (e.g. Amazon SES) out of scope for MVP.
2. **Manual Participant Key Sharing:** The organizer copies and distributes each participant's private key manually (and `Local Preview` lets the organizer test a box in-session if needed — acceptable for trusted organizers creating tokens, though organizers who keep copied keys could open a guest's box unless the guest has not rotated or privacy guidelines emphasize handing keys off once).
3. **2-Cycle Elimination Inference Trade-off:** When an exchange has zero exclusions, choosing draws with zero mutual 2-cycles subtly implies a participant's recipient is not their own giver (explicitly disclosed in `benchmarks/latest.json` notes).
