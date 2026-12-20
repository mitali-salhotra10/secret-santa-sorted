# Matching & Dropout-Repair Algorithm Validation

**Date:** 2026-12-20  
**Modules Audited:** `src/engine/draw.ts`, `src/engine/repair.ts`, `src/engine/benchmark.ts`, `src/engine/types.ts`, `src/test/draw.test.ts`, `src/test/repair.test.ts`, `src/test/benchmark.test.ts`.

---

## 1. Matching Algorithm (`src/engine/draw.ts`)

1. **Exact Feasibility Check (`hasValidMatching`):**
   - Uses Kuhn's augmenting-path bipartite matching algorithm over `(Giver, Recipient)` excluding self-edges (`recipient === giver`) and exclusion rules (`!allowed(giver, recipient)`).
   - Rejects groups with fewer than 2 active participants, duplicate participant IDs, or empty IDs.
   - Verified against Hall's marriage condition violations and impossible exclusion graphs (`src/test/draw.test.ts`).
2. **Valid Randomized Sampling (`generateValidDraw`):**
   - Uses Minimum Remaining Values (MRV) variable ordering with cryptographically random tie-breaking (`crypto.randomInt`) bounded by `maxSearchNodes = 100_000`.
   - Validates every candidate through `validateAssignment` (no self-assignment, every participant gives once, every participant receives once, zero forbidden edges).
3. **Repair-Ready Heuristic Selection (`generateRepairReadyDraw`):**
   - Evaluates up to `samples` valid candidate draws (default `200`, UI min `20`, API max `2000`).
   - Scores each draw via `blockedHandoverCount`: counts how many single dropouts would block a 1-change direct bypass `(Santa(dropout) -> recipient(dropout))` due to either a 2-cycle (`Santa(dropout) === recipient(dropout)`) or an exclusion rule (`!allowed(Santa(dropout), recipient(dropout))`).
   - Chooses uniformly via `randomInt` among the sampled draws with the lowest `blockedHandovers`.

---

## 2. Minimal-Change Dropout Repair Algorithm (`src/engine/repair.ts`)

1. **Pre-Validation (`repairDropout`):** Verifies `>= 2` original participants, no duplicate IDs, `dropout` membership, exact bijection, zero constraint violations, and `>= 2` remaining active participants.
2. **Gift Lock Rule:**
   - The departing person's Santa (`initialGiver = inverse.get(dropout)`) **is always eligible to change recipients** even if they marked their gift as bought, because their original recipient dropped out of the exchange.
   - Every **other** locked giver (`lockedGivers.has(owner)`) is strictly protected and never displaced along the augmenting path (`if (lockedGivers.has(owner)) continue;`).
3. **Shortest Augmenting Path Search:**
   - Fast path (`1` change): Tests direct handover `initialGiver -> vacantRecipient` if `initialGiver !== vacantRecipient && allowed(initialGiver, vacantRecipient)`.
   - General minimal path (`k >= 2` changes): Executes breadth-first search (BFS) from `initialGiver` over randomized active participants (`shuffled(active)` using `randomInt`) to locate a shortest chain of unlocked givers terminating at `vacantRecipient`.
   - Post-condition: Runs `validateAssignment(active, repaired, allowed)` before returning `success: true`, ensuring zero duplicate recipients, zero self-assignments, zero exclusion violations, and removal of `dropout` from both givers and recipients.
4. **Honest Failure Handling:** Returns `{ success: false, reason }` without mutating assignments if all paths are blocked by exclusions or other guests' locked gifts (`repair_failed` state on server, recoverable explicitly via `recoverFromRepairFailure`).

---

## 3. Verified Properties & Honest Limitations

- **Verified Guarantees (27 engine & lifecycle tests passing):**
  - Never introduces self-assignments, duplicates, or exclusion violations.
  - Strictly preserves all non-`initialGiver` gift locks.
  - Chooses the fewest changed givers reachable across active unlocked edges under single-dropout transitions (`changedGivers` minimal by BFS depth).
  - Concurrent mutation attempts fail safely via optimistic version checks (`ConcurrencyError` -> `409 CONFLICT`) without corrupting assignment maps.
- **Honest Non-Claims (Explicitly Disclosed):**
  - `generateRepairReadyDraw` is a **sampling-based heuristic**, not a global combinatorial optimum across all $N!$ matchings.
  - Eliminating 2-cycles in zero-exclusion exchanges reveals to a participant that their recipient is not also gifting back to them (`privacyTradeOff` in `benchmarks/latest.json`).
  - Current stored benchmark comparison (`benchmarks/latest.json`, `300` synthetic trials, `12` participants, `40%` locked, `3` mutual exclusion pairs): `repairReady` completed `300/300` in 1 change (avg `1.00`, worst `1`) vs. `ordinary` `259/300` in 1 change (avg `1.1367`, worst `2`). *Benchmark metrics are synthetic simulation outputs, not real user telemetry.*
