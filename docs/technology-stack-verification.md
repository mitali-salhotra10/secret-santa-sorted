# Technology Stack Verification

**Date:** 2026-12-20  
**Source Inspected:** `package.json`, `vite.config.ts`, `tsconfig.json`, `tsconfig.server.json`, `template.yaml`, `amplify.yml`, `src/` imports.

---

## Verified Technology Matrix

| Layer | Technology | Declared in `package.json` / Config | Actually Used Where | Configured Properly? | Necessary? |
|---|---|---|---|---|---|
| **UI Library** | **React** (`latest`, v19.x in `node_modules`) & **React DOM** | `dependencies`: `react`, `react-dom` | `src/main.tsx`, `src/App.tsx`, all `src/components/*.tsx` | Yes (`@vitejs/plugin-react`, `IS_REACT_ACT_ENVIRONMENT` in jsdom tests) | **Yes** |
| **Language** | **TypeScript** (`latest`) | `devDependencies`: `typescript` | Strict client check (`tsconfig.json` via `tsc -b`) + Node server check (`tsconfig.server.json`) | Yes; both `npm run build` and `npm run build:server` exit 0 | **Yes** |
| **Bundler / Dev Server** | **Vite** (`latest`, `v8.4.4`) | `dependencies`: `vite`, `@vitejs/plugin-react` | `vite.config.ts` (proxying `/api` -> `http://localhost:3001`), builds `dist/` | Yes | **Yes** |
| **CSS / Styling** | **Custom CSS + CSS Custom Properties** | **Tailwind CSS is NOT installed or configured** | `src/styles/tokens.css`, `src/style.css`, React Bits CSS (`SpotlightCard.css`) | Yes — zero Tailwind utility compiler needed | **Yes** (README accurately omits Tailwind) |
| **Animations** | **Motion (`motion/react`)** (`^15.0.3`) | `dependencies`: `motion` | `App.tsx` (`<MotionConfig reducedMotion="user">`), `CircularNavbar.tsx` (`AnimatePresence`, `layoutId`), `Act1GiftPortal.tsx`, `GiftReveal.tsx`, `NameShuffle.tsx`, `WorldExperienceShell.tsx` | Yes | **Yes** |
| **3D / WebGL** | **Three.js** (`^0.187.0`), **React Three Fiber** (`^9.8.2`), **Drei** (`^10.7.9`) | `dependencies`: `three`, `@react-three/fiber`, `@react-three/drei`, `@types/three` | Lazy-loaded `ThreeStageCanvas.tsx`, `UnwrapPortal3D.tsx`, `ChristmasVillage3D.tsx`, `VillageCottage3D.tsx`, `VillageCharacters3D.tsx`, `CinematicAssetRegistry.ts` (`public/models/*.glb`) | Yes, with WebGL detection & accessible 2D fallback (`CinematicCanvasStage.tsx`) | **Yes** for 3D Courtyard & Village |
| **Icons** | **Lucide React** (`^1.94.0`) | `dependencies`: `lucide-react` | Editorial icons across `CircularNavbar.tsx`, `Act1GiftPortal.tsx`, `WorldExperienceShell.tsx`, `ExchangeHUD.tsx`, `GiftReveal.tsx`, `WorldCommandDrawer.tsx`, `NameShuffle.tsx` | Yes | **Yes** |
| **Backend Runtime** | **Node.js `22+`** (running `v26.15.0` locally; SAM runtime `nodejs22.x`) | Built-in `node:http`, `node:crypto`, `node:fs`; `devDependencies`: `@types/node` | `src/server/index.ts`, `src/server/app.ts`, `src/server/service.ts`, `src/server/security.ts`, `src/server/store.ts`, `src/engine/` | Yes — native `.ts` type stripping works on Node 22.6+/26 locally and compiles to `.js` in `dist-server/` for Lambda `nodejs22.x` | **Yes** |
| **Cloud Database SDK** | **AWS SDK v3 DynamoDB** (`@aws-sdk/client-dynamodb`, `@aws-sdk/lib-dynamodb` `^3.1192.0`) | `dependencies` in `package.json`; copied into `dist-server/package.json` by `prepareServerManifest.ts` | `src/server/dynamoStore.ts` -> instantiated by `src/server/lambda.ts` (and `index.ts` if `STORAGE_DRIVER=dynamodb`) | Yes — packaged by `sam build` into `.aws-sam/build` | **Yes** (required for DynamoDB on Lambda) |
| **AWS IaC / Compute / Hosting** | **AWS SAM** (`template.yaml`: HTTP API v2 + Lambda + DynamoDB), **AWS Amplify** (`amplify.yml`) | CLI installed (`aws 2.44.2`, `sam 1.175.0`) | Infrastructure definitions ready and validated (`sam validate --lint`, `sam build` succeeded) | Ready to deploy once AWS credentials exist | **Yes** |
| **Testing** | **Vitest** + **jsdom** | `devDependencies`: `vitest`, `jsdom` | 15 test files (68 tests) across `src/test/` | Yes | **Yes** |

---

## Findings on Unused / Misstated Technologies

- **Tailwind CSS:** Earlier architecture drafts mentioned Tailwind, **but Tailwind CSS is NOT present** in `package.json`, `vite.config.ts`, or `src/`. Styling uses handwritten modern CSS + custom variables (`src/styles/tokens.css`, `src/style.css`). Do not claim Tailwind is installed.
- **Amazon Cognito:** Intentionally **not** included. Cryptographic random bearer tokens (`randomBytes(24)` SHA-256 hashed on server) provide role-scoped access without friction for ad-hoc friend/family gift groups.
- **Frontend vs. Server Build Packages:** Notice `dependencies` includes `vite` and `@vitejs/plugin-react` alongside runtime libraries (`prepareServerManifest.ts` deliberately filters ONLY `@aws-sdk/*` into `dist-server/package.json` so Vite is excluded from the Lambda deployment package).
- **Orphaned Background Files Check:** `src/components/backgrounds/CinemaBackdrops.tsx` and unused React Bits presets (`NeonGlyphs`, `ParticleRays`, `PixelSnow`) exist from earlier visual explorations and are not imported by any active screen (safe to keep untracked by Vite tree-shaking or clean up later, zero bundle impact).
