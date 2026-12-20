# Secret Santa, Sorted — Virtual Christmas World Visual & Architecture Blueprint

## 0. Before-Rebuild Audit & What Was Replaced

Captured live Chromium screenshots of the previous build (`http://localhost:5173/` @ `1280×800`) prior to editing (`subagent a71be65a-d930-4e48-b077-76eff0cb1040`):
- **Legacy elements visibly present in the previous UI:**
  1. Boxed split hero (`GiftEntryPortal` placed a bordered `.portal-3d-canvas` on the left beside a dark `.cinema-glass-card` on the right over a black/red grid).
  2. Overlapping cream paper sheet (`.landing-sheet`) containing `FestiveParade` (`SCROLL & WATCH THEM MARCH`, 2D cartoon marquee banner, dotted 4-step badges).
  3. Old `#story` burgundy section housing `"How It Works (No Jargon!)"` and the 2D `<svg class="repair-svg">` box-and-arrow cycle diagram.
  4. Old green `#workspace` section with `"Your Gift Exchange Table"` header, dashed horizontal divider, two-column red-dashed `.craft-panel` cream form cards, and stacked footer bar.
- **Disposition:** All four legacy UI compositions are **completely replaced** by a full-viewport (`100vw × 100vh`) continuous **Virtual Christmas World** with integrated floating world controls, frosted winter-night HUD drawers, and connected 6-Act storytelling.

---

## 1. Visual Design System

- **Palette (Christmas Red × Deep Evergreen × Icy Winter Blue × Snow White × Champagne Gold × Midnight Sky):**
  - `--world-midnight`: `#081121` and `--world-indigo`: `#11223d` (atmospheric sky, moonlit depth, glass surfaces — *never flat black-and-red*)
  - `--christmas-red`: `#b81826`, `--red-velvet`: `#6f0c18`, `--berry-glow`: `#e4474e`
  - `--evergreen-deep`: `#0d3a27`, `--evergreen-pine`: `#195c40`, `--aurora-mint`: `#48d19b`
  - `--icy-blue`: `#7ed4ff`, `--frost-mist`: `#d9f1ff`
  - `--snow-white`: `#f8fbff`
  - `--champagne-gold`: `#f0c46b`, `--gold-spark`: `#ffe39f`
  - Glass panels: `rgba(10, 22, 43, 0.72)` with `backdrop-filter: blur(18px)` and crisp icy-blue/gold hairlines (`rgba(126, 212, 255, 0.24)` / `rgba(240, 196, 107, 0.34)`), completely eliminating cream dashed paper boxes.
- **Typography (Preserved Brand Fonts):**
  - Display: `'Playfair Display', Georgia, serif` — oversized expressive Act titles (`clamp(42px, 7vw, 96px)`), generous negative space.
  - UI / Narrative: `'DM Sans', system-ui, sans-serif`.
  - Telemetry / Swap IDs / Keys: `'DM Mono', ui-monospace, monospace`.

---

## 2. Homepage Composition & Continuous Navigation Architecture

- **Full-Viewport Persistent 3D World (`WorldViewport`):**
  - A persistent full-screen stage occupies the viewport cleanly (`z-index: 1`), transitioning smoothly from **Act 1 (The Gift Portal)** into **Acts 2–6 (The Miniature Christmas Village Valley)**.
  - Minimal floating **Top World Bar (`WorldTopBar`)**: concise crest, Exchange World indicator, **Act / Mode navigation** (`World`, `Host Village`, `My Gift Box`, `Lab Proof`), **Sound Toggle** (gentle Web Audio winter bell chime synth, muted-friendly), and instant **Skip Into World / Control Centre** button. No chunky multi-row red pill banners.
  - **Mobile Bottom Navigation:** Compact icy-glass dock drawer with large touch targets and zero hover dependencies.

---

## 3. Scene & Act Transition Architecture (6 Connected Acts)

| Act | Title / Copy | Visual & Motion Choreography | Backend / Privacy Trigger |
| :--- | :--- | :--- | :--- |
| **Act 1** | **The Gift Portal** (`Secret Santa, Sorted.`) | Full-screen `NeonGlyphs` (red + evergreen + icy blue), huge central 3D velvet gift box (`present-a-cube.glb` + articulated ribbon & golden bow), soft floor reflection, pointer tilt & rotation, `React Bits BlurText`/`ShinyText`, scroll or tap opens ribbon & lid (`rotX`), `ParticleRays` & snow burst, camera flies **into the gift interior**. | Interactive scroll/tap entrance + immediate Skip-to-World trigger. |
| **Act 2** | **The Christmas World** | Continuous snowy valley with distant snow mountains, winding cobblestone/ice pathways, uniquely varied decorated cabins (`cabin-*`, colored lights, candy canes, nutcrackers, wreaths), pine trees, street lanterns, atmospheric sky & persistent `PixelSnow`. Each active friend has a house with floating sign; drag/orbit/zoom/click house to focus. | Hydrated from live `ExchangeView.participants` (capped to 14 active 3D cabins + pager/focus drawer for very large groups) or illustrative story preview prior to creation. |
| **Act 3** | **The Gift Journey** | Rigged CC0 GLB walkers (`character-female-*`, `character-male-*`) visibly play **`walk` → `holding-both` → `emote-yes` → `idle`** clips carrying presents along lit snowy paths between houses. | Organizer sees festive anonymous town-square patrol (**zero hidden pairings**); authenticated Participant sees ONLY their single path to their own `recipient`. |
| **Act 4** | **The Dropout** (`"One elf just left the workshop."`) | Selected dropped house dims/cools its warm windows, lowers softly into frost, and fractures/disconnects its path sparks while already-bought houses glow golden. | Strictly driven by verified `apiClient.processDropout` completion (or interactive Story Mode chapter). |
| **Act 5** | **HO HO, FIXED!** (`"One friend dropped out. Christmas isn't cancelled."`) | Animated 3D Santa rig arrives beside sleigh & reindeer carrying a glowing gift sack (`walk` → inspect → `emote-yes`). Broken link highlights -> replacement emerald-gold route connects town square -> changed giver house sparkles green (`changedGiverNames`). | Awaits real backend repair API. On `repair_failed`, Santa displays honest blocked notice + `Reset & Re-draw Exchange` control—never fakes repair. |
| **Act 6** | **Christmas Is Saved** (`"Christmas is back on track."`) | Village Christmas lights flare brightly, Santa celebrates, snow & `ParticleRays` glow across restored cottages, seamlessly opening the World Control Centre drawer. | Driven by `repair_completed` / `completed` state cleanly. |

---

## 4. Redesigned Functional Views (Integrated Frosted Midnight-Glass HUD Drawers)

All organizer, participant, and benchmark controls live inside sleek translucent frosted drawers (`Motion AnimatePresence` + `React Bits SpotlightCard` + `ClickSpark`) anchored alongside the live 3D village—no legacy cream forms or tables:
1. **Create / Open Village (`Host a Swap`):** Launch a new Christmas village, reopen an existing village (`Swap ID` + `Organizer Host Token`), or enter Saved Christmas Worlds. Initial one-time host credentials appear in a sleek Vault panel with copy buttons.
2. **Invite Friends & Rules (`Organizer Control Centre`):** Add villagers (houses spawn directly in the 3D valley), remove villagers, set couple/mutual exclusions, rotate/revoke participant keys, copy private share links/tokens, rotate host token, activate/complete swap, trigger confirmed dropout, recover from repair failure.
3. **Personal Gift Box (`Open My Gift Box`):** Immersive participant-only gift spotlight drawer—masked token entry, click-to-unwrap private 3D/interactive box revealing ONLY their single match, toggle `"I Bought Their Gift!"` lock.
4. **Workshop Proof (`Benchmarks`):** Dark frosted glass proof drawer displaying capability-gated live simulator status (`ENABLE_LIVE_BENCHMARKS` / admin-only notice) + ordinary vs. repair-ready comparison metrics.

---

## 5. Responsive Design Plan

- **Desktop (`>= 1024px`):** Full-screen WebGL 3D world, OrbitControls drag + zoom, camera glide presets per Act, sleek floating side drawer (`420px`) alongside visible 3D village (`70%+` viewport focus).
- **Tablet (`640px – 1023px`):** Balanced camera pull-back, touch orbit, compact top HUD + bottom/side glass sheet drawer.
- **Mobile (`< 640px`):** Dedicated portrait FOV & pulled-back camera framing, reduced snow particle count & DPR `[1, 1.25]`, capped 3D trees/props for 60fps, tap-to-progress Act bar, bottom full-width frosted sheet drawer, zero hover-only actions, `overflow-x: hidden` + `min-width: 0` grid discipline, graceful fallback if WebGL unsupported, and complete `prefers-reduced-motion` static support.

---

## 6. Asset Inventory (100% Free CC0 + Permitted Open Source)

| Asset Category | Source & License | Files / Props | Animations / Role |
| :--- | :--- | :--- | :--- |
| **3D Houses & Village Props** | Kenney *Holiday Kit* (`shorepine/kenney`, **CC0 1.0 Public Domain**) | `cabin-*`, `lights-colored.glb`, `lights-red.glb`, `lights-green.glb`, `candy-cane-*.glb`, `nutcracker.glb`, `wreath-decorated.glb`, `tree-decorated-snow.glb`, `tree-snow-a/b/c.glb`, `lantern.glb`, `snow-pile.glb`, `reindeer.glb`, `sled.glb`, `present-*.glb` (with `lid` node) | Procedural 3D lid rotation & ribbon opening; multi-variant cottages & winter valley props. Attribution: *Assets by Kenney (CC0)*. |
| **3D Rigged Characters & Santa** | Kenney *Mini Characters* (`shorepine/kenney`, **CC0 1.0 Public Domain**) | `character-female-a.glb`, `character-female-c.glb`, `character-male-b.glb`, `character-male-e.glb`, `character-male-f.glb` | Skeletal rigs cloned via `SkeletonUtils.clone` with `idle`, `walk`, `holding-both`, `pick-up`, `emote-yes` clips. |
| **Paid / Non-Downloadable Sketchfab Exclusions** | Sketchfab API Audit | `Girl Character` ($15 paid store), `Alchemist's House` (non-downloadable), `Gift` & `Santa` (`401` login-gated API) | Strictly excluded; never scraped, bypassed, or imitated. |
| **React Bits Components** | `DavidHDev/react-bits` (**MIT + Commons Clause v1.0**) | `NeonGlyphs`, `PixelSnow`, `ParticleRays`, `BlurText`, `ShinyText`, `ClickSpark`, `SpotlightCard` | WebGL2 interactive backdrops, motion text reveals, gold click sparks, spotlight glass cards. |
| **UI Motion** | `motion` (`motion/react`, **MIT**) | `AnimatePresence`, `motion.*`, spring transitions | Drawer & HUD panel transitions, step state choreography. |

---

## 7. Real Browser Animation Verification Plan

In live Chromium (`1280×800` desktop + `390×844` mobile), verify visually and programmatically (including frame-delta checks, WebGL pixel checks, zero console/network errors):
1. Initial Act 1 screen (`NeonGlyphs` red/green/icy-blue shader + 3D gift canvas visible + rotating/breathing).
2. Gift unwrapping (clicking/scrolling opens the 3D gift lid > 30°, particle burst, camera advances into Act 2).
3. Village scene (3D valley, mountains, trees, multiple varied cottages, lamps, active `PixelSnow`, interactive cottage click & camera focus).
4. Gift exchange (`walk` / `holding-both` GLB characters visibly changing world coordinates frame-to-frame along paths, strict privacy check).
5. Dropout (real API dropout dims target cottage and shows `"One elf just left the workshop."`).
6. Santa repair (real API repair triggers `"HO HO, FIXED!"`, animated 3D Santa + sleigh + reindeer, `"One friend dropped out. Christmas isn't cancelled."`, `ParticleRays`, emerald route highlight).
7. Repaired finale (`"Christmas is back on track."` illuminated village).
8. Redesigned frosted-glass functional workflows (Create swap, Open swap, Invite friend, Exclusions, Draw, Lock, Token rotation/revocation, Participant privacy, Benchmarks) + Mobile 390px responsiveness (`scrollWidth <= innerWidth`).
