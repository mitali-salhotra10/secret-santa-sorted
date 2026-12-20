# Browser Interaction & Usability Test Report (Phase 5 & Phase 9)

**Date:** 2026-12-20  
**Target URL:** `http://localhost:5173/` (proxied to Node API `http://127.0.0.1:3001`)  
**Browser:** Live Chromium (`1440×900` desktop, `1280×800` laptop, `390×844` mobile)

---

## Summary Metrics

- **Console Errors:** `0` across all journeys and viewports.
- **Unexpected Failed Network Requests:** `0` (`50/50` requests succeeded on initial load; `0` calls to `/api/benchmarks/latest`; intentional negative auth/validation checks returned expected `403` / `409`).
- **Horizontal Overflow (`390×844` mobile & `1440×900` desktop):** `0` (`bodyWidth: 375`, `overflowCount: 0`).

---

## Complete Interaction Inventory

| Control / Element | Screen / Route | Expected Action | Observed Action & API Call | Error / Validation Tested | Status |
|---|---|---|---|---|---|
| Navbar links (`Courtyard`, `Village`, `Host Atelier`, `Gift Chamber`) | Global Pill Navbar | Navigate across strictly the 4 user-facing rooms (`Proof` removed) | Switched rooms smoothly; zero `Proof` link | — | **PASS** |
| Workspace tabs (`Host a Swap`, `Open My Gift Box`) | Studio Header | Toggle organizer vs. participant rooms | Switched tabs cleanly; zero `Proof` tab | — | **PASS** |
| **Enter the Village** CTA & **Village** chapter tabs (`I`–`V`) | Courtyard / Village | Enter 3D Village & step through 5 story chapters | Transitioned scenes, updated headlines, cottage clicks updated active focus chip (`Alice · Bought` -> `Carol · Active` -> `David · Bought`) | — | **PASS** |
| **Create New Swap** form | Host Atelier | Create exchange (`"Audit Gala 2026"`, `"$25 max"`); block double submit | Double submit sent single `POST /api/exchanges` (`201`); displayed Swap ID + one-time Host Token; `"I saved these"` dismissed banner | Required name field & busy lock | **PASS** |
| **Invite Friend** / **Remove** | Host Atelier (`Guest Ledger`) | Add `"Alice"`, `"Bob"`, `"Carol"`, `"Dave"`; remove & re-add `"Dave"` before draw | `POST .../participants` (`201`), `DELETE .../participants/:pid` (`200`) | Duplicate `"Alice"` returned `409` (`Participant "Alice" already exists.`) | **PASS** |
| **Block Pair** / **Remove exclusion** | Host Atelier (`Restricted Pairs`) | Mutual exclusion `Alice <-> Bob`, partial remove (`Alice -> Bob`) | `POST` / `DELETE /api/exchanges/:id/exclusions` (`200`) | Blocked all targets for Alice (`Alice -> Carol`, `Alice -> Dave`) -> correctly disabled draw (`Current exclusion rules do not allow a valid Secret Santa matching.`) | **PASS** |
| **Generate Smart Draw** (`NameShuffle`) | Host Atelier (`Matching & Lifecycle`) | Generate repair-ready draw (`200` samples) | `POST .../draw` (`200`); displayed `"Draw Sorted"`, zero secret recipients shown to organizer | Disabled when rules invalid | **PASS** |
| **Start Shopping** | Host Atelier | Activate exchange (`draw_generated` -> `active`) | `POST .../activate` (`200`, badge `"Gifting Live"`) | — | **PASS** |
| **Open My Gift Box** & **Unseal Gift Box** (`GiftReveal`) | Gift Chamber | Open Alice's box via private token, unwrap parcel, verify match respects exclusion | `GET .../assignment` (`200`); revealed `"Dave"` (not Alice/Bob) | Wrong token returned `403` (`Invalid or revoked participant access token.`) | **PASS** |
| **I Bought This Gift** | Gift Chamber | Lock Alice's assignment (`giftLocked: true`) | `POST .../lock` (`200`); persisted `"Gift Bought & Protected"` (`Gifts Protected 1 / 4`) | — | **PASS** |
| **Page Reload + Open Existing Swap** | Host Atelier (`Returning Host`) | Reload browser -> verify `Saved Swaps (0)` (no storage leak) -> reopen with Swap ID + Host Token | `GET /api/exchanges/:id` (`200`); restored `"Audit Gala 2026"`, 4 guests, Alice `"Gift Bought"`, 1 exclusion, `"Gifting Live"` | — | **PASS** |
| **Rotate Host Token** | Host Atelier (`Host Vault`) | Confirm rotation; invalidate old token; activate new token | `POST .../rotate-organizer-token` (`200`); old token rejected (`403 Invalid organizer token.`), new token succeeded (`200`) | Explicit `"Confirm Rotate"` required | **PASS** |
| **Rotate Key** / **Revoke Key** (Participant) | Host Atelier (`Guest Ledger`) | Rotate Carol's key; revoke Carol's key; verify revoked key blocked in Gift Chamber | `POST .../rotate-token` (`200`), `POST .../revoke-token` (`200`, badge `"Key Revoked"`); Gift Chamber rejected revoked token (`403`) | Confirmation required on revoke | **PASS** |
| **Dropped Out** -> **Confirm Dropout** | Host Atelier (`Guest Ledger`) | Process Bob's dropout -> minimal repair preserving Alice's lock | `POST .../dropouts` (`200`); `"HO HO, FIXED! (1 giver reassigned)"`, Bob `"Left Village"`, Alice stayed `"Gift Bought"` | Explicit `"Confirm Dropout"` required | **PASS** |
| **Finish Party** -> **Confirm Finish Party** | Host Atelier (`Matching & Lifecycle`) | Complete exchange and lock further mutations | `POST .../complete` (`200`, badge `"Completed"`); management mutations disabled | Explicit `"Confirm Finish Party"` required | **PASS** |
| Mobile hamburger drawer (`390×844`) | Mobile Viewport | Open circular drawer & check Host Atelier overflow | Drawer toggled cleanly; zero horizontal overflow (`bodyWidth: 375 <= 390`) | — | **PASS** |

---

## Minor UX Observations Fixed After QA Run

1. **Cross-tab error banner carryover:** Navigating from Gift Chamber after a `403` error kept the red error banner visible in Host Atelier until the next action -> fixed by calling `clearMessages()` in `handleNavigate` and `onSelectTab` (`src/App.tsx`).
2. **Post-draw rule badge label:** `"Rules balanced — ready for draw"` still displayed after draw/completion -> clarified to `"Exclusion rules valid"` once past setup (`src/components/WorldCommandDrawer.tsx`).
