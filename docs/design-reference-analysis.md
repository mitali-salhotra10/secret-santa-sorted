# Design Reference Analysis — Secret Santa, Sorted (Phase 2)

**Inspection date:** 2026-12-19  
**Environment:** Live Chromium browser (`1440×900` desktop viewport)

---

## 1. Inspected Live Websites

### A. `https://ottoobjects.com/`
- **Browser Load Result:** `ACTION_FAILED` — `page.goto("https://ottoobjects.com/")` timed out at `10000ms` (`Navigation timeout of 10000ms exceeded`). Document parsed `<title>OTTO — Vase U (III)</title>` with `InteractiveNodes: 0`; subsequent reads on that tab timed out (`OP_TIMEOUT`), indicating heavy initial preloading stalled past initial frame.
- **Strictly Observed Visual Evidence (Preloader screen captured):**
  - Full-bleed dark charcoal (`~#1e1c1b`) preloader with minimal horizontal edge labels (`OTTO` pinned mid-left, `0%` pinned mid-right) and centered white emblem badge.
  - Zero navbar chrome, zero cards, full spatial restraint around the central axis.
- **Adapted Principle & Safeguard:**
  - Use **generous spatial margin around a singular central object** rather than surrounding the hero with chrome boxes—**while strictly avoiding a blocking `0%` preloader** by rendering editorial copy + seamless atmosphere on Frame 1 before 3D geometry settles.

---

### B. `https://santa.tote.co.jp/` (*CATCH THAT SANTA*)
- **Browser Load Result:** Loaded `HTTP 200` cleanly (`canvasCount: 1`, `<canvas data-engine="three.js r146">`, vertical `Swiper` 5-slide stage, `.loading-voice` audio toggle, `.page-tap` prompt).
- **Strictly Observed Details:**
  - **Typography:** Loads expressive display serif/handcrafted Google Font `Chelsea Market`, splitting phrases letter-by-letter (`We wish you a Merry christmas`, `TAP TO NEXT`, `SOMETHING IS COMING`) for tactile pacing.
  - **Color & Framing:** Bold, unapologetic Christmas atmosphere pairing rich cranberry/festive red, evergreen/emerald, midnight navy stage cutout (`~#080b1a`), and warm off-white highlights—proving holiday design succeeds when deep greens/reds frame focused dark/atmospheric moments instead of monochrome dark-navy everywhere.
  - **Object & Motion:** Central object floating inside a crisp architectural stage aperture with subtle radial motion ticks, minimal bottom-left 3-bar audio equalizer button, and fullscreen 5-act slide/scroll pacing rather than floating telemetry cards.
- **Adapted Principle:**
  - Build a **true 6-scene full-screen story progression** (Unwrap → Snowy Village → Gift Exchange → Dropout → Ho Ho, Fixed! → Christmas Saved) with tactile festive framing, sound toggle restraint, and interactive tap/scroll reveals—with **original architectural craft** (no copied diamond argyle patterns).

---

### C. `https://changers.studio/` (*Changers*)
- **Browser Load Result:** Loaded `HTTP 200` cleanly (`canvasCount: 0`, `svgCount: 1`, two custom `.woff` fonts + sculptural glass/chrome renders).
- **Strictly Observed Details:**
  - **Typography Contrast:** Expressive oversized **high-contrast italic editorial serif paired directly inline with clean geometric sans-serif** (e.g., mixed inside `"Designing change / Changing design"` and `"We create websites and brands that people remember emotionally"`).
  - **Hero Composition:** Massive negative space around a central sculpted prism object whose translucent reflections float seamlessly into the pure background—zero rectangular bounding border around the hero object—anchored by bold bleeding editorial display type.
  - **Navigation Restraint:** Single razor-clean top bar with brand wordmark left, quiet minimal center menu trigger (`MENU`), and one clear right CTA—no cluttered pills or icons.
  - **Pacing:** Deliberate wide breathing room between narrative statements and sculpted objects across scroll transitions.
- **Adapted Principle:**
  - Pair **Fraunces italic editorial display** seamlessly with **Manrope geometric UI/headings** for signature Secret Santa statements (*"Make Christmas **gifting** unforgettable."*), use ultra-clean **emoji-free minimal top navigation**, and render the central 3D Gift seamless over open studio atmosphere without square `<canvas>` edges or floating box clutter.

---

### D. `https://www.reactbits.dev/` (*React Bits*)
- **Browser Load Result:** Loaded `HTTP 200` cleanly (`canvasCount: 2`, `svgCount: 84`, `--rb-boot-bg: #0b0b0c`, preloaded `Geist` + `Bricolage Grotesque`).
- **Strictly Observed Details:**
  - High-contrast typography against restrained muted chrome, single-row top nav (`Brand | Links` left, `Primary CTA` right), cohesive dark/light surface boundaries (`1px` subtle borders, clean spacing rhythm), and focused single-canvas atmospheric backdrop rather than stacking multiple competing WebGL effects.
- **Adapted Principle:**
  - Keep **at most one active WebGL stage per viewport**, implement lightweight CSS/Motion interactive components (`BlurText`, `Magnet`, `SpotlightCard` refined to warm cream/evergreen tokens, restrained `PixelSnow` canvas), and ensure every functional screen works flawlessly without WebGL.

---

## 2. Original Visual Identity Blueprint for Secret Santa, Sorted

1. **Environmental Contrast (No More Dark-Navy Monotony):**
   - **Storytelling Acts (Full-Viewport):** Midnight Pine (`#0F352B`), Cranberry Velvet (`#741C2B` / `#B91F35`), Midnight Navy (`#14263C`), and Icy Winter (`#B9DDF4` / `#426D98`) accented with Champagne Gold (`#D9AD62`).
   - **Editorial Functional Workspaces (Host a Swap, Saved Swaps, Organizer Controls, Participant Gift Box, Benchmark Proof):** Warm Cream (`#F4EBDD`), Snow White (`#F7F8F4`), and deep Evergreen (`#174C3A`) ink—high legibility, print-editorial calm, progressive disclosure.
2. **Coherent Typographic System (3 Fonts Max):**
   - `--font-display`: `'Fraunces'` (italic emphasis inside hero & editorial headings)
   - `--font-sans`: `'Manrope'` (forms, buttons, body, navigation)
   - `--font-mono`: `'DM Mono'` (Exchange IDs, private tokens, numerical metrics)
3. **Hero & Storytelling Structure:**
   - Homepage opens on the interactive full-viewport 3D Christmas Gift centerpiece floating cleanly in warm crimson/pine/midnight atmosphere (no square canvas clip), with `"Make Christmas gifting unforgettable."`, concise explanation copy, `"Host a Swap"` + `"Enter the Village"`, and a clear scroll cue leading directly into the 6-scene interactive Christmas Story before branching into warm-cream workspaces.

---

## 3. Extended Festive & Funky Color Study (Workspace Refinement)

Following initial review, four additional live Christmas web experiences were inspected in Chromium (`1440×900`) to replace the muted cream functional background with a bolder, playful Christmas color scheme:

1. **`https://christmas-2024.riven.ch/` (`HTTP 200`):** Rich oxblood/burgundy radial canvas with warm parchment-cream framing and subtle drifting snow.
2. **`https://santatracker.google.com/` (`HTTP 200`):** Saturated color-blocked activity tiles (ocean/cobalt blue, emerald green, violet/plum, golden amber) with scalloped crimson holiday badges and crisp white labels.
3. **`https://xmas.designplus.gr/` (`HTTP 200`):** Multi-zone cherry/scarlet red and deep wine-burgundy sections paired with warm amber string-light accents and pure white editorial controls.
4. **`https://addemzbalah.github.io/secret-santa-laine/`:** Deep cranberry felt backdrop accented with emerald green ribbons, plum/berry/coral gift boxes, and golden sparkles.

**Applied Palette Updates:**
- **Workspaces Backdrop (`env-cream`):** Deep cherry-burgundy velvet gradient (`#741226` -> `#480A19`) flowing into rich evergreen pine (`#0D3C2C`) with twinkling snowfall and frosted pine navigation.
- **My Gift Box:** Candy-stripe diagonal top ribbon (`#D6243E`, `#FFFDF8`, `#14744F`, `#FFD166`), crimson-plum-emerald gift wrap gradient (`#D6243E` -> `#6E256D` -> `#14744F`), festive confetti `ClickSpark` particles, and mint-holly lock protection bar (`#E6F8EF`).
- **Proof (`Benchmarks`):** Color-blocked holiday summary tiles (`tile-cranberry`, `tile-emerald`, `tile-winter`, `tile-plum`) above an emerald-highlighted comparison table.
