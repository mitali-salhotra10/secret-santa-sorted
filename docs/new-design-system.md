# Secret Santa, Sorted — Royal Christmas Design System (Phase B & Phase C)

**Art Direction:** *Royal Christmas × Vintage Festive Illustration × Digital Wonderland × Tactile Editorial Universe*  
**Reference Synthesis:** Integrated visual study across all 10 audited live references (`docs/new-visual-reference-audit.md`) plus React Bits & Motion patterns.

---

## 1. Colour System & Tokens

Gold is reserved deliberately as a restrained filigree, wax-seal, brass dial, and candlestick highlight—never as a noisy background gradient.

| Token | Hex | Role |
| --- | --- | --- |
| `--royal-cranberry` | `#8F1D2C` | Signature primary CTAs, velvet seals, festive callouts |
| `--deep-festive-red` | `#641B27` | Hover/pressed crimson velvet, participant sanctuary accents |
| `--evergreen` | `#164B3B` | Deep pine headers, ink accents, secondary actions, active seals |
| `--royal-forest` | `#245C46` | Protected match indicators, valid status highlights |
| `--winter-blue` | `#789BB8` | Icy twilight accents, inactive/departed states, frost lines |
| `--deep-royal-blue` | `#263F66` | Benchmark folio headers, starry dusk skies, night contrast |
| `--warm-snow` | `#FAF8F1` | Primary paper & reading surface |
| `--antique-cream` | `#EEE5D3` | Warm cream workspace canvas, recessed fields, editorial margins |
| `--champagne-gold` | `#C6A15B` | Fine 1px dividers, monogram rings, warm glow sparks |
| `--muted-brass` | `#A9854C` | Subdued borders, icon strokes, caption accents |
| `--frosted-pale-blue` | `#DCE8EF` | Snow-globe photo mats, cool icy borders, glass highlights |

### Environmental Pairing Rules
- **3D Courtyard & Chapter Realm (`Story / Courtyard`):** Deep nocturnal Royal Forest (`#164B3B`) & Deep Royal Blue (`#263F66`) dusk warmed by Cranberry (`#8F1D2C`) ambient glow, filament amber lights, and Warm Snow (`#FAF8F1`) drifting snow.
- **Host Estate Atelier (`Organizer / Saved Ledger`):** Antique Cream (`#EEE5D3`) parchment backdrop with subtle SVG paper noise grain and `1px` `--champagne-gold` hairline geometry; open reading sheets in Warm Snow (`#FAF8F1`); crisp Evergreen (`#164B3B`) typography.
- **Private Gift Chamber (`Participant Box`):** Deep Festive Red (`#641B27`) & Deep Royal Blue (`#263F66`) evening candlelit velvet backdrop framing an ivory-and-gold embossed Gift Parcel.
- **Proof Folio (`Benchmarks`):** Deep Royal Blue (`#263F66`) monumental header transitioning into Warm Snow (`#FAF8F1`) architectural comparison tables accented in Cranberry (`#8F1D2C`) and Evergreen (`#164B3B`).

---

## 2. Typography Hierarchy

Three deliberate families + restrained monospace metadata:

| Token | Font Family | Use |
| --- | --- | --- |
| `--font-editorial` | `'Cormorant Garamond', Georgia, serif` | Dramatic campaign display statements, italic emphasis, narrative chapter titles |
| `--font-display` | `'Fraunces', Georgia, serif` | Characterful numerals, monogram crest, recipient name reveal, metric counters |
| `--font-sans` | `'DM Sans', system-ui, sans-serif` | Readable UI copy, navigation links, spacious form labels, buttons, validation feedback |
| `--font-mono` | `'DM Mono', ui-monospace, monospace` | Restrained strictly to Swap IDs, private tokens, timestamps, chapter indices (`01`, `02`) |

### Responsive Type Scale
- **Hero Display (`H1`):** `clamp(2.6rem, 5.8vw, 5.1rem)`, line-height `1.0`, tracking `-0.02em`, mixing crisp roman weights (`500`) with sweeping italic words (`italic 500` in `--champagne-gold`).
- **Editorial Room Title (`H1/H2`):** `clamp(2rem, 3.6vw, 3.1rem)`, line-height `1.08`.
- **Section Headings (`H3`):** `1.375rem`–`1.65rem` (`Cormorant Garamond`, `600`).
- **Body & Form Labels:** `0.95rem`–`1rem` (`DM Sans`, `1.55` line-height, comfortable breathing room).
- **Micro Labels:** `0.6875rem` (`DM Mono`, tracked uppercase `0.14em`).

---

## 3. Surfaces, Textures, Shadows & Lighting

- **Paper Grain & Tactility:** Subtle inline SVG noise overlay (`opacity: 0.03`) across Antique Cream & Velvet surfaces gives printed Christmas stationery warmth without hurting text clarity.
- **Hairline Architecture (Zero SaaS Box Soup):** Prefer open columns divided by `1px solid rgba(169, 133, 76, 0.35)` brass hairlines and asymmetric spacing rather than nesting 3–4 bordered rounded rectangles.
- **Frosted Winter Glass (Over Live 3D Only):** `rgba(22, 75, 59, 0.68)` or `rgba(38, 63, 102, 0.68)` with `backdrop-filter: blur(18px)` and `1px solid rgba(220, 232, 239, 0.24)`.
- **Lighting & Shadows:** Long, soft warm-tinted elevation (`0 22px 54px rgba(34, 18, 22, 0.14)` on paper; warm radial glow `#C6A15B` at `16%` opacity behind focal hero gifts and 3D lanterns).

---

## 4. Motion Principles

- Powered consistently by **Motion (`motion/react`)** + Three.js `useFrame` camera choreography:
  - **Editorial Easing:** `cubic-bezier(0.22, 1, 0.36, 1)` for text, drawer, and page transitions.
  - **Tactile Springs:** `{ stiffness: 260, damping: 24, mass: 0.9 }` for navigation underline (`layoutId`), gift-seal unwrapping, and card lift (`-2px`).
  - **Scroll-Linked Depth:** Vertical wheel/scroll advances the camera smoothly around the 3D Winter Estate Courtyard (`Chapter I → II → III → IV`) with **one unified WebGL scene**, never six disconnected mini-canvases.
  - **Zero Blocking Preloaders & Accessible Fallback:** Typography and controls render on Frame 1; WebGL hydrates cleanly without hiding content behind a `0%` lock; `prefers-reduced-motion: reduce` disables automatic ambient drifts and opens functional views cleanly without animated delay.

---

## 5. Navigation & Component Architecture (Phase C)

### Navigation System (`RoyalNavbar`)
- **Emoji-Free & Single-Row on Desktop:** Left `S·S` Crimson Wax Seal & `Secret Santa, Sorted` wordmark; center spaced links (**`Estate`** / **`Courtyard`**, **`Host Atelier`**, **`Gift Chamber`**, **`Proof Folio`**) using shared-layout brass hairline indicator; right **Saved Swaps** counter trigger, quiet Lucide audio toggle (`Volume2`/`VolumeX`), and Royal Cranberry primary CTA (**`Host an Exchange`**).
- **Adaptive Chrome:** Frosted Pine/Royal Blue glass over nocturnal 3D stages, morphing smoothly into warm linen-cream (`#FAF8F1`) with brass rule over reading studios (**Proctor + Stevenson** pattern).
- **Mobile (`<= 860px`):** Sticky slim header with brand mark, sound toggle, and `44×44` menu trigger opening an accessible full-width slide-down parlor menu with spacious touch targets (`>= 44px`).

### Unified Visual Journey Mapping Every Product State

1. **Courtyard Entrance & 4-Chapter Interactive 3D World (`CourtyardExperience`):**
   - **Full-Viewport 3D Royal Estate (`RoyalEstate3D`):** **Not** a plain cube present! A richly composed, architectural **Winter Palace Courtyard**: central tiered **Royal Christmas Tree** flanked by snow-dressed pine woods, wrought-iron filament lanterns, **golden sleigh & reindeer**, nutcracker guards, tiered circular **velvet-and-brass snow plaza** ringed by warm-lit participant **Alpine Cottages**, surrounded by faceted dusk mountains and drifting winter snow particles.
   - **Scroll / Stepper Choreography (Four Seamless Acts Inside One Scene):**
     - **Act I — Arrival at the Royal Estate (`scroll 0`):** Centered dramatic framing above the illuminated sleigh & tree; poised circular `°` editorial callouts (`° Protect Bought Gifts`, `° Minimum-Change Repair`, `° Sealed Privacy`); primary CTA **`Enter the Courtyard`** + secondary **`Host an Exchange`** + **`Skip to Workspace`** option + gentle scroll cue.
     - **Act II — Cottages Lit for the Draw:** Camera orbits gracefully down to courtyard level as cottages warm amber windows (`Alice`, `Bob`, `Carol`, `David`, `Elena`—or **live real exchange roster** when an exchange is open!).
     - **Act III — When One Lantern Dims (Dropout):** Camera glides smoothly toward a departed cottage cooling into Royal Winter Blue (`#789BB8`), illustrating broken links leaving locked cottages untouched.
     - **Act IV — The Royal Detour (Ho Ho, Fixed!):** Santa & gilded reindeer sleigh illuminate an evergreen-and-brass repaired arc while cottages glow brightly (`Christmas is back on track`), inviting the visitor seamlessly into **`Host Atelier`** or **`Gift Chamber`**.
   - **Graceful 2D Fallback:** When WebGL is unavailable, renders an interactive miniature Royal Estate Courtyard panorama on Deep Royal Blue & Evergreen dusk with clickable cottage seals and chapter transitions.

2. **Host Atelier & Saved Swaps Ledger (`HostAtelierView`):**
   - Top deep **Evergreen (`#164B3B`)** banner with editorial headline & direct toggle to inspect the active swap inside the **Live 3D Estate** or browse **Saved Swaps** (`Saved Swaps` drawer / lower spread preserving `.exchange-list-item`).
   - Clean unboxed **Antique Cream (`#EEE5D3`)** 2-column Folio spread divided by a fine vertical brass rule (`Create a Swap` left, `Open Existing Swap` right with masked token inputs).
   - **Active Exchange Estate Desk:**
     - **Folio Header (`ExchangeHUD`):** Clean Roman numeral / milestone journey (`I. Guest Ledger` · `II. Rules` · `III. Royal Draw` · `IV. Exchange & Repair`), single authoritative **One-Time Credential Notice** (never duplicated), and **Host Secret Key Vault** (`type="password"`, Copy, Rotate confirmation).
     - **Integrated Live 3D Estate Preview Strip:** Toggleable architectural panorama of the organizer's live exchange (cottage badges showing bought/active/dropped status with zero private assignment leaks!).
     - **Guest Ledger (`Roster`):** Hairline-divided rows (`<= 1px` dividers, no heavy boxy cards), inline invite form, expandable **Stewardship Controls** (`Rotate Key`, `Revoke Key`, `Remove`, `Dropped Out` confirmation—hidden cleanly on already `dropped_out` members!), plus issued key bar with Copy + `Open gift box` local preview.
     - **Exclusions & Royal Draw Ritual (`NameShuffle`):** Tactile lottery card shuffle + sample counter + `Start Shopping`, `Finish Party` confirmation, and `Reset & Re-draw Exchange` on `repair_failed`.

3. **Participant Gift Chamber (`GiftChamberView` & `GiftReveal`):**
   - Deep **Royal Festive Red (`#641B27`) × Deep Royal Blue (`#263F66`)** evening atmosphere with subtle gold-leaf bokeh and drifting snow.
   - Spacious ivory parchment **Sealed Invitation** lookup form (`Swap ID` + `Your Private Token`, `type="password"`).
   - Once opened, the parcel card rises to center stage: **wax-sealed Royal Velvet Parcel** that unseals cleanly with `ClickSpark` gold confetti to display `assignment.recipient.name` in `Cormorant Garamond` gold over deep crimson-evergreen velvet, paired directly with the **Gift Bought & Protected Lock Seal (`Mark Gift Bought` / `Unlock Gift`)**.

4. **Proof Folio (`ProofFolioView`):**
   - Monumental **Deep Royal Blue (`#263F66`)** editorial top chapter flowing into a crisp **Warm Snow (`#FAF8F1`)** ledger displaying restrained comparison stat blocks (`Cranberry`, `Evergreen`, `Winter Blue`, `Brass Gold`), crisp table contrasting ordinary vs. repair-ready draws, honest heuristic notes, and live comparison controls faithfully respecting `liveBenchmarksMode`.

---

## 6. Responsive Architecture

- **Large Desktop (`1440px+`):** Full wide margins (`max-width: 1240px` folios), 4 radial hero callouts around the 3D estate, spacious 2-column Atelier grids.
- **Laptop (`1280×800`):** Hero CTAs and 3D centerpiece fit 100% above the fold without clipping; typography scales smoothly via `clamp()`.
- **Tablet (`<= 1000px`):** Multi-column folios gracefully collapse to single architectural columns; 3D estate pulls camera cleanly outward (`camScale * 1.25`).
- **Mobile (`<= 760px`):** Hero callouts dock into a compact scrollable/swipeable narrative strip beneath the 3D window; slim top mobile navbar with spacious `>= 44px` drawer actions; `scrollWidth <= innerWidth` strictly enforced across every route.
