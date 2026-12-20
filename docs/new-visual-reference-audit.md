# Secret Santa, Sorted — Visual Reference & Creative Library Audit (Phase A)

**Audit date:** 2026-12-20  
**Inspection environment:** Live Chromium (`1440×900` desktop viewport)

---

## 1. Visual Reference Websites (1–10)

### 1. OTTO Objects — `https://ottoobjects.com/`
- **Accessibility / Load Status:** Initial `page.goto` hit the `10000ms` navigation timeout (`Navigation timeout of 10000ms exceeded`) after painting its preloader (`<title>OTTO — Vase U (III)</title>`); follow-up DOM inspection on the same tab hit `OP_TIMEOUT`. Interactive content beyond the `0%` preloader could not be inspected.
- **Strictly Observed Visual Characteristics:**
  - Deep matte charcoal canvas (`~#1e1c1b`), zero top navigation clutter, extreme symmetry around a centered rosette mark, pinned edge metadata (`OTTO` mid-left, `0%` mid-right).
- **What Works for Us:** Restraint around a central focal subject and wide open spatial breathing room.
- **What Must Not Be Copied:** Never block initial rendering behind a `0%` WebGL preloader—render meaningful typography, warm lighting, and interactive entry immediately while 3D models hydrate seamlessly.

---

### 2. Catch That Santa — `https://santa.tote.co.jp/`
- **Accessibility / Load Status:** **Loaded (`HTTP 200`)** cleanly, including `.loading-button` preloader dismissal and multi-slide mouse-wheel progression (`Three.js r146` + bottom `Swiper` lyric ticker `1 / 5`–`5 / 5`).
- **Strongest Visual Characteristics & Interactions:**
  - Opens on a theatrical dark-navy & distressed red/emerald argyle preloader stage featuring a floating red Santa hat framed by circular hand-drawn lettering (`SOMETHING IS COMING`).
  - Clicking the center trigger reveals a continuous scroll-driven 3D parallax Christmas space featuring stylized characters (`Reindeer Astronaut`, tumbling Santa, flying sleigh/rocket cutouts) framed by subtle red/green striped border trim, audio equalizer toggle, and story caption progression (`SEARCH the SKY`, `ALMOST THERE...`, lyric footer synced to scroll).
- **Typography & Colour:** Distressed textured cream serif (`Chelsea Market` / display serif layering) contrasted with small handwritten cursive notes against crimson, emerald, cobalt, violet, and midnight-navy washes.
- **What Works for Us:** Full-viewport scroll-driven story beats, playful holiday warmth paired with high visual craft, audio toggle restraint, and making characters feel alive inside one continuous spatial stage.
- **What Must Not Be Copied:** Do not copy the galaxy/astronaut theme, diamond argyle wallpaper, or risograph collage clutter—our world should be architectural, royal, cozy Christmas village luxury rather than space sci-fi.

---

### 3. Changers Studio — `https://changers.studio/`
- **Accessibility / Load Status:** **Loaded (`HTTP 200`)** cleanly.
- **Strongest Visual Characteristics & Interactions:**
  - Dramatic pairing of high-contrast italic editorial serif and geometric grotesk sans-serif inside the same headline (`Designing change / Changing design`, `We create websites and brands that people remember emotionally`).
  - Centered sculptural prism object floating seamlessly in pure space without any visible rectangular `<canvas>` border, paired with oversized bleeding wordmark typography and razor-clean single-row top navigation (`Changers | Let's start | MENU | Contact now`).
- **Typography & Colour:** Custom `.woff` high-contrast serif italic mixed directly with clean sans; wide spatial offsets between sections (`Our Studio` upper-left vs. colossal right-aligned statement).
- **What Works for Us:** Expressive italic serif emphasis inside crisp headlines, invisible `<canvas>` boundaries seamlessly integrated with backdrop atmosphere, and ultra-restrained top navigation.
- **What Must Not Be Copied:** Avoid monochrome pure-black minimalism on every page—Secret Santa, Sorted needs royal Christmas reds, evergreens, winter blues, warm snow white, and brass-gold warmth.

---

### 4. Guerlain: Tale of Wonders — `https://www.velours.io/en/guerlain-conte-des-merveilles`
- **Accessibility / Load Status:** **Loaded (`HTTP 200`)** cleanly, including scroll zoom transition and lower carousel sections.
- **Strongest Visual Characteristics & Interactions:**
  - Opens on a deep midnight-navy starry field (`#020413`) centering an ornate deep-crimson and metallic-gold fairytale storybook hero object.
  - Scrolling smoothly zooms/elevates the golden storybook toward the viewer before transitioning cleanly across a `1px` full-width hairline divider into multi-column architectural credits and full-bleed sunlit editorial bands.
  - Adaptive navigation pill (`menu | contact`) pinned quietly at bottom center, while the top-left studio mark adds a soft dark backdrop automatically when crossing light media.
- **Typography & Colour:** Condensed cream wordmark, refined sans headings (`Guerlain - Tale of wonders`), warm ivory/gold accents against deep starry navy.
- **What Works for Us:** Enchanted fairytale storybook mood, crimson-and-gold hero object lit in dark starry space, `1px` horizontal structural hairline dividers instead of stacked boxes, and scroll-zoom transition from hero into story.
- **What Must Not Be Copied:** Case-study agency credit tables or multi-slide agency footer structure.

---

### 5. Cartier: End of Year — `https://immersive-g.com/projects/cartier-end-of-year-22/`
- **Accessibility / Load Status:** **Loaded (`HTTP 200`)**, transitioning cleanly past its live percentage counter (`49% -> 70% -> 100%`) into the full editorial showcase.
- **Strongest Visual Characteristics & Interactions:**
  - Monumental centered classical serif typography (`Illuminating Cartier’s Festive Jewelry with an Interactive Digital Experience`) floating cleanly in gallery-grade negative space (`#e3e3e3`), balanced by delicate micro-navigation (`Back` pinned top-center, `See backstage ··` pinned right, single minimalist scroll-progress dot on far right).
  - Rich jewel-toned lit scenes (filament gold light bulbs, crimson & emerald reflections) nested neatly within calm neutral typography bands.
- **Typography & Colour:** High-contrast classical editorial serif headlines paired with understated sans micro-labels; high-whitespace gallery rhythm.
- **What Works for Us:** Restrained luxury typography hierarchy (`Cormorant Garamond` / `EB Garamond` style), warm antique light-canvas editorial rooms paired with jewel-toned dark festive scenes, and delicate hairline button/link treatments.
- **What Must Not Be Copied:** Do not hide core functional controls behind tiny minimalist `Back`/`Launch` text links; Secret Santa organizers need clear, spacious, self-explanatory forms.

---

### 6. TK Maxx: White Xmas — `https://www.crewstudio.co/work/white-xmas/`
- **Accessibility / Load Status:** **Loaded (`HTTP 200`)** for editorial layout and photography (`player.vimeo.com` third-party video iframe rendered unplayed inside sandbox due to cross-origin iframe permission restrictions).
- **Strongest Visual Characteristics & Interactions:**
  - Cool winter ice-slate showcase blocks (`#d6dfe7`) holding crisp angled previews of an interactive 3D snow-globe mountain scene (`SHAKE THE SNOW GLOBE`), accented with bold TK Maxx crimson-red badges and crisp black-on-white reading columns (`Client / Project type / Agency`).
- **Typography & Colour:** Stark white reading canvas with clean geometric grotesk sans, cool icy winter-blue photo mats (`#d6dfe7`), and crisp festive crimson highlights.
- **What Works for Us:** Icy frosted winter-blue mats framing snow-globe 3D visuals and high-legibility asymmetric reading columns for factual information (exclusions, benchmark proof, event instructions).
- **What Must Not Be Copied:** Transparent unbacked nav text overlapping scrolled body copy—always give sticky navigation a refined translucent blur/surface.

---

### 7. Proctor + Stevenson Christmas Campaign — `https://origin.proctorsgroup.com/work/proctor-and-stevenson`
- **Accessibility / Load Status:** **Loaded (`HTTP 200`)** via network document response (though initial `page.goto` hit an `8000ms` timeout on subresources and third-party `player.vimeo.com` embeds were cross-origin gated; hero, intro, navigation morph, and background band all captured visually).
- **Strongest Visual Characteristics & Interactions:**
  - Deep radial crimson-maroon-to-amber-gold spotlight hero (`#2b0305` → `#9e1d16` → `#d9823c`) centering a sculptural glossy crimson object (`Sléj de Procteurs`) surrounded symmetrically by four poised editorial serif callouts marked by hollow ring pointers (`°`).
  - Dynamic navigation transformation: full-width transparent top header with gold monogram (`P+S`) and outlined `CONTACT` button **morphs cleanly on scroll** into a compact floating translucent pill over white editorial sections.
  - Below the fold: spacious two-column band structure (`— BACKGROUND` uppercase tracked label left, clean copy & pill-bordered metadata right).
- **Typography & Colour:** High-contrast Didone/editorial serif callout headlines paired with crisp humanist sans subcopy; rich crimson-to-brass radial lighting transitioning cleanly to crisp light editorial sections.
- **What Works for Us:** **Radial spotlight composition with poised typographic callouts** around our central 3D Christmas centerpiece, adaptive scroll-morphing top bar, crimson-to-champagne lighting warmth, and crisp `— SECTION` two-column editorial reading bands.
- **What Must Not Be Copied:** Heavy floating CookieYes overlay clutter or external script failures (`SplitType`).

---

### 8. Acqua di Parma: Holiday Season 23 — `https://monogrid.com/en/project/acqua-di-parma-holiday-season-23/`
- **Accessibility / Load Status:** **Loaded (`HTTP 200`)** cleanly (`player.vimeo.com` cross-origin embed unplayed in sandbox).
- **Strongest Visual Characteristics & Interactions:**
  - Classical Italian workshop / artisan studio photography bathed in chiaroscuro golden Christmas-tree lighting inside an architectural hall (artisans around worktables assembling circular golden hatboxes and Advent discs).
  - Crisp asymmetric two-column editorial layout below the fold pairing focused visual proof with serif/sans commentary and clear `Release / Client / Deliverables` metadata.
- **What Works for Us:** Warm "holiday workshop" storytelling mood (connecting naturally to our Secret Santa "workshop & gift circle" metaphor!) and architectural artisan table framing.
- **What Must Not Be Copied:** Neon-green developer portfolio styling (`#39FF14`) — keep Secret Santa royal, warm, and festive.

---

### 9. Gucci Beauty Wishes — `https://www.commarts.com/webpicks/gucci-beauty-wishes`
- **Accessibility / Load Status:** **Loaded (`HTTP 200`)** cleanly, including editorial Q&A breakdown and full-resolution Gucci Beauty Wishes hero visual.
- **Strongest Visual Characteristics & Interactions:**
  - Enchanted nocturnal 3D winter garden (`three.js` + `GSAP` spline camera navigation + render targets) featuring midnight-indigo hills, wind-swayed evergreen trees, reflective water foreground, emerald-icy aurora lighting, and floating golden firefly particles.
  - Camera spline motion responds smoothly to normalized trackpad/wheel/drag velocity with bottom prompt (`SCROLL DOWN TO DISCOVER THE GARDEN`) and directional stepping controls, seamlessly concealing/revealing hidden gift products inside blooming elements.
- **Typography & Colour:** Centered refined classical serif brand seal (`GUCCI beauty`), midnight indigo/slate silhouettes, frosted ice/aurora glints, warm gold sparks, jewel-toned cranberry/plum highlights.
- **What Works for Us:** Real-time interactive 3D nocturnal pine landscape with shimmering ground plane, gentle camera spline glide between story stops driven cleanly by scroll or arrows, and hiding private gifts inside interactive 3D objects until deliberately revealed!
- **What Must Not Be Copied:** Dense magazine layout chrome of the CommArts host article.

---

### 10. Weekend Max Mara: The Holiday Edit — `https://www.monogrid.com/en/project/weekend-max-mara-the-holiday-edit/`
- **Accessibility / Load Status:** **Loaded (`HTTP 200`)** cleanly (`player.vimeo.com` cross-origin embed unplayed in sandbox).
- **Strongest Visual Characteristics & Interactions:**
  - **Tactile physical-meets-digital luxury diorama:** Rich espresso wood surface, deep emerald velvet theater drapes, warm bokeh fairy lights, glowing spotlighting, emerald velvet & glitter-gold satin gift boxes framing a tactile matte cream **retro View-Master / holiday slide-reel device** with an ornate spoked gold wheel showing miniature scenes inside its beveled aperture!
- **Typography & Colour:** Wide-tracked cream sans uppercase (`W E E K E N D`) over a crisp hairline and classic serif wordmark (`MaxMara`), paired with rich emerald velvet (`#164B3B`-family), warm antique ivory (`#FAF8F1`/`#EEE5D3`), crimson accents, and brushed champagne gold (`#C6A15B`).
- **What Works for Us:** **This color & material harmony matches our target Royal Christmas palette almost note-for-note!** Deep royal cranberry (`#8F1D2C`), deep emerald velvet (`#164B3B` / `#245C46`), warm antique ivory paper (`#EEE5D3`), brushed brass/champagne gold dials & trims (`#C6A15B`), and warm pinpoint bokeh light! Also directly inspires our tactile interactive story reel / selector controls!
- **What Must Not Be Copied:** Dark `#000000` outer portfolio shell with neon-green accents.

---

## 2. Animation & Asset Libraries Audited

### React Bits (`https://www.reactbits.dev/c/backgrounds`, `/c/text-animations`, `/c/components`, `/c/animations`)
- **Accessibility / Load Status:** Root `/backgrounds` & `/text-animations` return `404` on the latest site router; verified full live catalogs at `/c/backgrounds` (`68` components), `/c/text-animations` (`33` components), `/c/components` (`59` components), and `/c/animations` (`39` components) (`HTTP 200`).
- **Selected Components Worth Integrating (Purposefully & Lightly):**
  - **`BlurText`** (already locally customized in `src/components/reactbits/BlurText.tsx`) — staggered blur-to-crisp Motion reveal for dramatic editorial headlines while preserving `prefers-reduced-motion`.
  - **`Magnet`** (`src/components/reactbits/Magnet.tsx`) — restrained spring pull on primary CTAs & wax-seal buttons on pointer devices.
  - **`ClickSpark`** (`src/components/reactbits/ClickSpark.tsx`) — refined to champagne gold leaf (`#C6A15B`, `#D9AD62`, `#FAF8F1`) upon unwrapping a private match or sealing a bought gift.
  - **`SpotlightCard` / `ShinyText`** — adapted cleanly to warm antique-cream parchment hover sheen & gilded brass foil shimmer without dark-mode cyan neon glare.
  - **`Stepper` / `ScrollReveal` / `TiltedCard` patterns** (implemented cleanly via Motion springs & semantic HTML/CSS so zero heavy duplicate WebGL canvases compete with our Three.js Royal Christmas World!).

### Motion (`https://motion.dev/`)
- **Accessibility / Load Status:** **Loaded (`HTTP 200`)** (`motion` v15 already installed in `package.json`).
- **Patterns Adapted:** `AnimatePresence` orchestrated view transitions, `layoutId` shared hairline/pill active states in top navigation & chapter progression, `useScroll` / scroll-progress linked parallax and camera pacing, `useSpring` tactile gestures, and `MotionConfig reducedMotion="user"` compliance.

### Sketchfab (`https://sketchfab.com/search?features=downloadable&q=christmas+village+free&type=models`)
- **Accessibility / Load Status:** **Loaded (`HTTP 200`)** for browsing and license inspection (`CC0`, `CC BY`, etc.), **but downloading 3D model files requires a Sketchfab user login** (modal triggered on `Download 3D Model` on tested CC-BY asset `building-in-christmas`).
- **Asset Strategy Decision:** Preserve our verified, locally bundled **CC0 Kenney Holiday & Mini-Characters GLB suite** (`public/models/holiday/*.glb` + `public/models/mini-characters/*.glb` with shared `colormap.png` textures — already tested offline & zero external CDN dependency) **and dramatically upgrade how they are art-directed, composed, lit, and sculpted in Three.js**:
  - Replace the plain geometric cube hero with an **original multi-tiered Royal Winter Diorama & Animated Courtyard (`RoyalPortalDiorama3D`)**: snow-dressed pine archway, velvet-and-brass circular turntable plinth, lit Christmas tree, gilded sleigh & reindeer silhouette, warm-glowing lantern ring, animated gift boxes with delicate sculptural ribbons, and interactive pointer/scroll camera choreography inside one unified 3D realm!
  - Upgrade materials (`MeshStandardMaterial` richness, warm filament light bloom points, subtle gold brass trim, winter-blue rim lighting, snow drift relief geometry, and soft fog atmospheric depth) so every asset belongs coherently to one royal festive world.

---

## 3. Synthesized Creative Principles for Secret Santa, Sorted

1. **One Continuous Royal Christmas Universe (Not Hero Card + Dashboard Sidebar):** Follow **Guerlain** + **Gucci Beauty Wishes** + **Catch That Santa** — a persistent interactive 3D Winter Estate & Courtyard with smooth camera spline progression across scroll/chapter beats, opening smoothly into warm, spacious **Antique Cream (`#EEE5D3`) & Warm Snow White (`#FAF8F1`)** functional folios trimmed in Evergreen, Cranberry, Royal Blue, and brushed Champagne Gold.
2. **Royal Spotlight + Poised Editorial Callouts:** Borrow **Proctor + Stevenson**'s crimson-to-amber lighting warmth and subtle circular callout markers around a rich 3D diorama rather than stuffing hero CTAs over plain boxes.
3. **High-Contrast Classical Serif + Humanist UI Sans:** Combine **Cormorant Garamond** editorial headlines (with crisp italic emphasis inspired by **Cartier** & **Changers**) + **Fraunces** expressive display numerals/wordmarks + **DM Sans** clean readable forms + restrained **DM Mono** keys.
4. **Hairline Architecture Over Box Clutter:** Replace 3–4 layers of rounded SaaS boxes with fine `1px` antique-brass (`#C6A15B` / `#A9854C`) hairlines, asymmetric multi-column reading spreads (**Crew Studio** / **MONOGRID**), warm velvet textures (**Weekend Max Mara**), and clear progressive disclosure.
5. **Adaptive Navigation That Morphs With Environment:** Clean emoji-free editorial top bar (**Changers** / **Proctor + Stevenson**) using Lucide icons only where genuinely clarifying, adapting cleanly across dark nocturnal 3D scenes and warm cream editorial rooms.
