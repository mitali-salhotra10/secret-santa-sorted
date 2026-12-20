# AWS Deployment Readiness Report

**Date:** 2026-12-20  
**Target Stack:** AWS SAM (`template.yaml`) + API Gateway HTTP API + AWS Lambda (`nodejs22.x`) + Amazon DynamoDB + AWS Amplify (`amplify.yml`)

---

## 1. Local Environment & Tooling Status (Verified)

- **AWS CLI:** `aws-cli/2.44.2` installed.
- **AWS Credentials:** **Not configured** (`aws sts get-caller-identity` -> `Unable to locate credentials`).
- **AWS SAM CLI:** `1.175.0` installed.
- **SAM Validation:** `sam validate --lint` passed (`template.yaml is a valid SAM Template`, exit `0`).
- **SAM Build:** `sam build` passed outside sandbox (`Build Succeeded` -> `.aws-sam\build`, packaging `dist-server/` + `@aws-sdk/client-dynamodb` + `@aws-sdk/lib-dynamodb`).
- **Docker:** Not required for `sam build` or `sam deploy` for pure JS `nodejs22.x` dependencies; only required if running `sam local start-api`.

---

## 2. Architecture & Parity Inspection

| Component | Configuration Inspected | Status | Local vs. AWS Parity Note |
|---|---|---|---|
| **Lambda Handler** | `dist-server/server/lambda.js` (`Handler: server/lambda.handler`), `MemorySize: 256`, `Timeout: 15`, `NODE_ENV: production` | **Ready** | Uses `validateRuntimeConfig(env, 'lambda')` forcing `storageDriver = 'dynamodb'`; `prepareServerManifest.ts` copies `@aws-sdk/*` deps into `dist-server/package.json`. |
| **API Gateway Routes** | `SecretSantaHttpApi` `ApiProxy` (`Path: /api/{proxy+}`, `Method: ANY`), throttling `25 rps / 50 burst` | **Ready** | `lambda.ts` parses both `rawPath` and `requestContext.http.path`, supports UTF-8 & Base64 bodies, caps at `1 MB`, and preserves `requestId`. |
| **DynamoDB Table** | `ExchangesTable` (`id` String Hash Key, `PAY_PER_REQUEST`, Point-in-Time Recovery enabled) | **Ready** | Single-item storage bounded by domain limits (`100` participants, `500` exclusions, `300` events) well under DynamoDB's 400 KB limit. |
| **IAM Permissions** | Scoped to `!GetAtt ExchangesTable.Arn` (`GetItem`, `PutItem`, `DeleteItem`, `Scan`) | **Ready** | Zero wildcard `*` resource permissions. |
| **CORS & Benchmarks** | `AllowedOrigin` regex `^https://...`; `EnableLiveBenchmarks` defaults `'false'` | **Ready** | Production refuses missing/`*`/HTTP `ALLOWED_ORIGIN` and blocks `POST /api/benchmarks/run` without `ENABLE_LIVE_BENCHMARKS=true` + `X-Admin-Token`. |
| **Amplify Frontend** | `amplify.yml` requires `VITE_API_BASE_URL`, runs `npm ci && npm run build`, publishes `dist/` | **Ready** | Local dev uses Vite `/api` proxy without `VITE_API_BASE_URL`; production Amplify sets `VITE_API_BASE_URL` to SAM's `ApiEndpoint`. |

---

## 3. Exact Pre-Deployment Checklist (Requires User Approval & AWS Access)

1. **Configure AWS Credentials / Account:** Authenticate AWS CLI with an active AWS account (cannot be automated without user credentials/account billing setup).
2. **Deploy Backend (`sam deploy`):**
   - `sam build` (already succeeds)
   - `sam deploy --guided` (or parameterized deploy) supplying:
     - `AllowedOrigin=https://<your-amplify-branch-domain>`
     - `EnableLiveBenchmarks=false`
     - `AdminApiToken=` (empty unless enabling admin benchmarks)
   - Record outputs: `ApiEndpoint`, `ExchangesTableName`, `FunctionName`.
3. **Deploy Frontend (AWS Amplify Hosting):**
   - Connect GitHub repository branch (`main` after PR merge).
   - Configure Amplify Environment Variable: `VITE_API_BASE_URL=<ApiEndpoint output>`.
   - Trigger build (`amplify.yml` builds `dist/` cleanly).
4. **Update Backend CORS (if Amplify domain was generated after initial SAM deploy):**
   - Re-run `sam deploy` setting `AllowedOrigin` to the exact assigned `https://*.amplifyapp.com` origin.
5. **Post-Deploy Live Smoke Check (Never against test fixtures that pollute prod):**
   - Check `GET <ApiEndpoint>/api/health` (`storage: "dynamodb"`, `environment: "production"`).
   - Create -> Add -> Draw -> Reopen -> Gift Lock -> Cleanup/verify DynamoDB write + read cycle.

## 4. Cost & Guardrail Summary

- Uses serverless on-demand tiers (`AWS Lambda`, `API Gateway HTTP API`, `DynamoDB PAY_PER_REQUEST`, `Amplify Hosting`) — no fixed hourly EC2/NAT/RDS instances.
- DynamoDB Point-in-Time Recovery incurs minor per-GB-month storage charges when items accumulate; HTTP API throttling (`25 rps / 50 burst`) and disabled live benchmarks prevent unexpected compute spikes.
- **No deployment commands were run, and no AWS resources or billing artifacts were created.**
