# Secret Santa, Sorted — Cinematic UI Asset Inventory & Architecture Report

## 1. Referenced Sketchfab 3D Models — License & Availability Audit

| Referenced Asset | URL | Creator / License | Download Status | Animations | Disposition & Replacement |
| :--- | :--- | :--- | :--- | :--- | :--- |
| **Gift** | https://sketchfab.com/3d-models/gift-f3d8abcd3b9442f39a9a2017d59b56a1 | `gorzi` — CC Attribution (`CC BY 4.0`) | Free, downloadable on Sketchfab only with an authenticated Sketchfab session (`401 Unauthorized` unauthenticated `/download`) | None (`0`) | Replaced with verified CC0 **Kenney Holiday Kit** `present-a-cube.glb`, `present-b-cube.glb`, `present-a-round.glb` (separate `lid` node for real 3D lid animation). Attribution guidance retained if user later swaps in an authenticated CC BY download. |
| **Alchemist's House** | https://sketchfab.com/3d-models/alchemists-house-eb96a47b322b4295ae26f9ae175b23c2 | `Jessica` — No CC download license | **UNAVAILABLE** (`isDownloadable: false`) | None (`0`) | **Skipped** (never extracted from viewer). Replaced with **Kenney Holiday Kit (CC0)** cozy snow-roofed log cabin modules (`cabin-wall.glb`, `cabin-wall-wreath.glb`, `cabin-doorway.glb`, `cabin-window-a.glb`, `cabin-roof-snow.glb`, `cabin-roof-snow-chimney.glb`, `cabin-roof-snow-point.glb`, `lantern.glb`, `tree-decorated-snow.glb`). |
| **Girl Character** | https://sketchfab.com/3d-models/girl-character-27750fc31e594e0187c38b504f6bba27 | `JoseDiaz` — Paid Store Asset (`Standard`, `$15.00`) | **PAID / UNAVAILABLE** (`isDownloadable: false`) | `1` | **Strictly excluded** (never downloaded, purchased, extracted, or imitated). Replaced with **Kenney Mini Characters (CC0)** articulated characters (`character-female-a.glb`, `character-female-c.glb`, `character-male-b.glb`, `character-male-e.glb`) with `idle`, `walk`, `holding-both`, and `emote-yes` skeletal clips. |
| **Santa** | https://sketchfab.com/3d-models/santa-abe0b76027f6445ea496499cab9bf2d0 | `Kwin Heikoop` — CC Attribution (`CC BY 4.0`) | Free, downloadable on Sketchfab only with an authenticated Sketchfab session (`401 Unauthorized` unauthenticated `/download`) | None (`0`) | Replaced with verified **CC0 Kenney Mini Character + Holiday Kit** articulated Santa character (`character-male-f.glb` styled with Santa red coat/hat/white beard/gold-trimmed gift sack + `holiday/reindeer.glb` & `holiday/sled.glb`, driving `walk`, `idle`, `holding-both`, and `emote-yes` clips). |

## 2. Verified Installed Free Assets & Components

### A. 3D Models (`public/models/`, License: CC0 1.0 Public Domain)
- **Source:** Kenney Game Assets — *Holiday Kit* & *Mini Characters* (via [`shorepine/kenney`](https://github.com/shorepine/kenney) pinned GLB distribution; CC0 1.0 Universal, zero royalties, no redistribution restrictions, commercial & open-source safe).
- **Format:** Binary glTF (`.glb`) with relative `Textures/colormap.png`.
- **Files:**
  - `public/models/holiday/present-a-cube.glb` (`18.5 KB`), `present-b-cube.glb` (`20.8 KB`), `present-a-round.glb` (`18.5 KB`) — gift props & Scene 1 opening gift box (`present-a-cube`, `lid`).
  - `public/models/holiday/cabin-*.glb` (`8–36 KB` each) — modular winter cottages assembled cleanly per exchange participant.
  - `public/models/holiday/tree-decorated-snow.glb`, `tree-snow-a.glb`, `lantern.glb`, `snowman-hat.glb`, `reindeer.glb`, `sled.glb` — environment dressing & festive companions.
  - `public/models/mini-characters/character-female-a.glb`, `character-female-c.glb`, `character-male-b.glb`, `character-male-e.glb`, `character-male-f.glb` — rigged character walkers with embedded animations (`idle`, `walk`, `sprint`, `jump`, `holding-both`, `emote-yes`, `pick-up`).

### B. Background & Motion Components (`src/components/backgrounds/`)
- **Source:** [`DavidHDev/react-bits`](https://github.com/DavidHDev/react-bits) (`src/ts-default/Backgrounds/`).
- **License:** MIT + Commons Clause v1.0 (permitted free and commercial use as part of this application/website; components themselves are not resold/redistributed standalone).
- **Adapted Components:**
  1. `NeonGlyphs` (`src/components/backgrounds/NeonGlyphs.tsx`) — Scene 1 dark crimson/champagne-gold opening backdrop.
  2. `PixelSnow` (`src/components/backgrounds/PixelSnow.tsx`) — persistent responsive pixel snow across the winter village and workshop sections (scales density/DPR per viewport tier and pauses when offscreen or under `prefers-reduced-motion`).
  3. `ParticleRays` (`src/components/backgrounds/ParticleRays.tsx`) — Scene 5 Santa repair breakthrough & Scene 6 completion celebration glow.

### C. Existing Local Illustration Assets (`public/images/`, preserved for `<noscript>` / WebGL fallbacks & inline cards)
- `/images/gift-box.webp`, `/images/santa-cartoon.webp`, `/images/santa-breakout.webp`, `/images/reindeer.webp`, `/images/gingerbread.webp`.

## 3. Architecture & Privacy Plan

1. **Brand & Typography Continuity:** Preserve `Playfair Display` (`--font-display`), `DM Sans` (`--font-sans`), `DM Mono` (`--font-mono`), oxblood/holly Christmas reds (`#49040c`, `#6e0f1a`, `#b51623`), forest greens (`#0e3b28`, `#1e5f3d`), parchment cream (`#fbf5eb`), and champagne gold (`#e0ac4b`, `#f7d47c`), anchored on a dark cinematic opening canvas (`#0d0b0d`).
2. **8-Stage Modular Frontend Layout:**
   - `src/styles/tokens.css` & `src/style.css` — unified dark-cinema + festive parchment palette, responsive shell, accessible reduced-motion rules.
   - `src/components/backgrounds/` — React Bits `NeonGlyphs`, `PixelSnow`, `ParticleRays` adapted cleanly to strict TypeScript (`tsconfig.app.json`) and our existing plain-CSS setup.
   - `src/components/three/` — lazy-loaded `@react-three/fiber` + `three` 3D scenes with WebGL support detection, `ErrorBoundary` fallback cards, `OrbitControls`/scroll choreography, and GPU cleanup:
     - `CinematicAssetLoader.ts` — GLB preloading + safe disposal / material cloning.
     - `UnwrapPortal3D.tsx` — Scene 1 interactive 3D gift box + lid opening & particle burst.
     - `ChristmasVillage3D.tsx` — Scene 2–6 responsive 3D village showing:
       - Scene 2: Cottages labeled strictly with public participant names & active/dropped/locked status indicators (minimap/compact list mode when participant count is large).
       - Scene 3: Permitted delivery walkers (`organizer` sees anonymous celebratory perimeter patrol / draw completion **without any giver→recipient links**; `participant` in their own secret box view sees ONLY their own single delivery path to their private recipient!).
       - Scene 4: Post-API dropout dimming & route disconnection on the dropped participant's house (`processDropout` verified response only).
       - Scene 5 & 6: Santa enters carrying glowing gift sack (`"Relax. Christmas isn't cancelled."` / `"One friend dropped out. We found a way to keep the gifts flowing."` + `"HO HO, FIXED!"` -> `"Back on the Nice List"`), highlighting only changed giver names returned by `RepairOutcomeView` (never hidden pairs), or honest failure recovery trigger (`recoverFromRepairFailure`).
   - **Privacy & Security Guarantee:** No `assignments` object, hidden pairing list, plaintext participant token (outside organizer creation/rotation session state), host token, `localStorage`, or `sessionStorage` is ever placed in 3D scene props, React state for organizer mode, DOM attributes, or client logs.
3. **Preserved Application & Test Contracts:**
   - Existing `apiClient` (`src/client/api.ts`), backend (`src/server/`), and matching engine (`src/engine/`) remain untouched.
   - Existing test selectors/contracts in `src/test/openExistingSwap.test.tsx`, `src/test/bundleBoundary.test.ts`, and `src/test/ui.test.tsx` remain honored, alongside new unit and browser E2E tests for the 3D scenes, WebGL fallback, and reduced-motion behavior.
