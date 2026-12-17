import { describe, expect, it } from 'vitest';
import {
  blockedHandoverCount,
  generateRepairReadyDraw,
  generateValidDraw,
  hasValidMatching
} from '../engine/draw.ts';
import { validateAssignment } from '../engine/repair.ts';

const people = ['A', 'B', 'C', 'D', 'E', 'F'];
const unrestricted = () => true;

describe('draw generation and scoring', () => {
  it('detects valid and impossible matching configurations via exact bipartite check', () => {
    expect(hasValidMatching(people, unrestricted)).toBe(true);
    expect(hasValidMatching(['A'], unrestricted)).toBe(false);
    expect(hasValidMatching(['A', 'A'], unrestricted)).toBe(false);

    // A cannot gift to anyone.
    expect(hasValidMatching(['A', 'B', 'C'], giver => giver !== 'A')).toBe(false);

    // Hall's condition violation: B and C can only gift to A.
    const hallBlocked = (giver: string, recipient: string) => {
      if (giver === 'B' || giver === 'C') return recipient === 'A';
      return true;
    };
    expect(hasValidMatching(['A', 'B', 'C', 'D'], hallBlocked)).toBe(false);
  });

  it('generates a valid derangement respecting exclusions', () => {
    const forbidden = new Set(['A->B', 'B->A', 'C->D', 'D->C']);
    const allowed = (g: string, r: string) => !forbidden.has(`${g}->${r}`);
    const draw = generateValidDraw(people, allowed);
    expect(draw).not.toBeNull();
    expect(validateAssignment(people, draw!, allowed).valid).toBe(true);
  });

  it('returns null safely for impossible or invalid configurations', () => {
    expect(generateValidDraw(['A'], unrestricted)).toBeNull();
    expect(generateValidDraw(['A', 'B'], (g, r) => g === 'A' && r === 'B')).toBeNull();
    expect(generateRepairReadyDraw(['A', 'B', 'C'], giver => giver !== 'A', 50)).toBeNull();
    expect(generateRepairReadyDraw(people, unrestricted, 0)).toBeNull();
  });

  it('counts blocked direct handovers from both mutual pairs and exclusions', () => {
    const twoCycles = { A: 'B', B: 'A', C: 'D', D: 'C', E: 'F', F: 'E' };
    expect(blockedHandoverCount(people, twoCycles, unrestricted)).toBe(6);

    const cycle = { A: 'B', B: 'C', C: 'D', D: 'E', E: 'F', F: 'A' };
    expect(blockedHandoverCount(people, cycle, unrestricted)).toBe(0);

    // If A->C and C->E are forbidden, dropouts B (A->C) and D (C->E) are blocked.
    const allowed = (g: string, r: string) => !(g === 'A' && r === 'C') && !(g === 'C' && r === 'E');
    expect(blockedHandoverCount(people, cycle, allowed)).toBe(2);
  });

  it('returns a sampled valid draw with the lowest observed blocked handovers', () => {
    const result = generateRepairReadyDraw(people, unrestricted, 200);
    expect(result).not.toBeNull();
    expect(result!.sampledValidDraws).toBe(200);
    expect(result!.blockedHandovers).toBe(0);
    expect(validateAssignment(people, result!.assignments, unrestricted).valid).toBe(true);
  });
});
