import { describe, expect, it } from 'vitest';
import { repairDropout, validateAssignment } from '../engine/repair.ts';

const participants = ['A', 'B', 'C', 'D', 'E'];
const assignments = { A: 'B', B: 'C', C: 'D', D: 'E', E: 'A' };
const allowOriginal = (giver: string, recipient: string) =>
  assignments[giver as keyof typeof assignments] === recipient;

describe('repairDropout', () => {
  it('repairs by direct handover in one changed giver and removes dropout completely', () => {
    const allowed = (giver: string, recipient: string) =>
      allowOriginal(giver, recipient) || (giver === 'A' && recipient === 'C');
    const result = repairDropout(participants, assignments, 'B', allowed);
    expect(result.success).toBe(true);
    expect(result.changedGivers).toEqual(['A']);
    expect(result.assignments?.A).toBe('C');
    expect(Object.keys(result.assignments!)).not.toContain('B');
    expect(Object.values(result.assignments!)).not.toContain('B');
    expect(validateAssignment(['A', 'C', 'D', 'E'], result.assignments!, allowed).valid).toBe(true);
  });

  it('allows the dropout\'s Santa to change even when that giver is locked (direct handover)', () => {
    const allowed = (giver: string, recipient: string) =>
      allowOriginal(giver, recipient) || (giver === 'A' && recipient === 'C');
    const result = repairDropout(participants, assignments, 'B', allowed, new Set(['A']));
    expect(result.success).toBe(true);
    expect(result.changedGivers).toEqual(['A']);
    expect(result.assignments?.A).toBe('C');
  });

  it('uses shortest augmenting path (2 changes over 3 changes when both exist)', () => {
    const allowed = (giver: string, recipient: string) =>
      allowOriginal(giver, recipient) ||
      (giver === 'A' && recipient === 'E') ||
      (giver === 'D' && recipient === 'C') ||
      // Longer 3-change path A -> D -> E -> C
      (giver === 'A' && recipient === 'D') ||
      (giver === 'C' && recipient === 'E') ||
      (giver === 'D' && recipient === 'C');
    const result = repairDropout(participants, assignments, 'B', allowed);
    expect(result.success).toBe(true);
    expect(result.changedGivers).toHaveLength(2);
    expect(new Set(result.changedGivers)).toEqual(new Set(['A', 'D']));
    expect(result.assignments?.A).toBe('E');
    expect(result.assignments?.D).toBe('C');
    expect(validateAssignment(['A', 'C', 'D', 'E'], result.assignments!, allowed).valid).toBe(true);
  });

  it('finds a 3-giver BFS path when shorter paths are blocked', () => {
    const allowed = (giver: string, recipient: string) =>
      allowOriginal(giver, recipient) ||
      (giver === 'A' && recipient === 'D') ||
      (giver === 'C' && recipient === 'E') ||
      (giver === 'D' && recipient === 'C');
    const result = repairDropout(participants, assignments, 'B', allowed);
    expect(result.success).toBe(true);
    expect(result.changedGivers).toEqual(['A', 'C', 'D']);
    expect(result.assignments).toEqual({
      A: 'D',
      C: 'E',
      D: 'C',
      E: 'A'
    });
    expect(validateAssignment(['A', 'C', 'D', 'E'], result.assignments!, allowed).valid).toBe(true);
  });

  it('allows a locked dropout-Santa to move along a BFS repair path', () => {
    const allowed = (giver: string, recipient: string) =>
      allowOriginal(giver, recipient) ||
      (giver === 'A' && recipient === 'E') ||
      (giver === 'D' && recipient === 'C');
    const result = repairDropout(participants, assignments, 'B', allowed, new Set(['A']));
    expect(result.success).toBe(true);
    expect(result.changedGivers).toHaveLength(2);
    expect(result.assignments?.A).toBe('E');
    expect(result.assignments?.D).toBe('C');
  });

  it('routes around a locked giver onto a longer valid path without displacing the locked giver', () => {
    // 2-change path uses D (A->E, D->C). Lock D, allow 3-change path through C and E:
    // A->A? no, A->D (owner C), C->E (owner D locked!), wait: use E instead:
    // A->A invalid. Let's allow A->D (owner C), C->C invalid; C->E (D locked).
    // With original C->D, D->E, E->A: owners of D,E,A are C,D,E.
    // To route around D (owner of E), path must not take E: take D (owner C) and A (owner E):
    // A -> D (C displaced), C -> A (E displaced), E -> C (takes vacant C)!
    const allowed = (giver: string, recipient: string) =>
      allowOriginal(giver, recipient) ||
      (giver === 'A' && recipient === 'E') ||
      (giver === 'D' && recipient === 'C') ||
      (giver === 'A' && recipient === 'D') ||
      (giver === 'C' && recipient === 'A') ||
      (giver === 'E' && recipient === 'C');
    const result = repairDropout(participants, assignments, 'B', allowed, new Set(['D']));
    expect(result.success).toBe(true);
    expect(result.changedGivers).toEqual(['A', 'C', 'E']);
    expect(result.assignments?.D).toBe('E'); // Locked giver D is preserved!
    expect(validateAssignment(['A', 'C', 'D', 'E'], result.assignments!, allowed).valid).toBe(true);
  });

  it('does not displace another locked giver when no alternate path exists', () => {
    const allowed = (giver: string, recipient: string) =>
      allowOriginal(giver, recipient) ||
      (giver === 'A' && recipient === 'E') ||
      (giver === 'D' && recipient === 'C');
    const result = repairDropout(participants, assignments, 'B', allowed, new Set(['D']));
    expect(result.success).toBe(false);
    expect(result.reason).toContain('locked gifts');
  });

  it('prevents self-gifting when a 2-cycle member drops out and uses BFS instead', () => {
    const twoCycle = { A: 'B', B: 'A', C: 'D', D: 'E', E: 'C' };
    const result = repairDropout(participants, twoCycle, 'B', () => true);
    expect(result.success).toBe(true);
    expect(result.changedGivers).toHaveLength(2);
    expect(result.assignments?.A).not.toBe('A');
    expect(validateAssignment(['A', 'C', 'D', 'E'], result.assignments!, () => true).valid).toBe(true);
  });

  it('fails safely when no valid path exists or fewer than 2 participants remain', () => {
    expect(repairDropout(participants, assignments, 'B', allowOriginal).success).toBe(false);

    const pair = ['A', 'B'];
    const pairResult = repairDropout(pair, { A: 'B', B: 'A' }, 'B', () => true);
    expect(pairResult.success).toBe(false);
    expect(pairResult.reason).toContain('fewer than two');
  });

  it('rejects invalid or incomplete original matchings and unknown dropouts', () => {
    expect(repairDropout(participants, { ...assignments, A: 'A' }, 'B', () => true).success).toBe(false);
    expect(repairDropout(participants, { A: 'B', B: 'C' }, 'B', () => true).success).toBe(false);
    expect(repairDropout(participants, { ...assignments, A: 'Z' }, 'B', () => true).success).toBe(false);
    expect(repairDropout(participants, { ...assignments, E: 'B' }, 'B', () => true).success).toBe(false);
    expect(repairDropout(participants, assignments, 'Z', () => true).success).toBe(false);
    expect(repairDropout(['A', 'A', 'B'], assignments, 'B', () => true).success).toBe(false);
  });

  it('randomizes tie-breaking across equally short valid BFS paths', () => {
    // A->B(dropout)->C(vacant); two equal 2-change repairs: (A->D, C->C? no)
    // A can take E (owner D) or A (owner E).
    // Path 1: A->E (displaces D), D->C.
    // Path 2: A->A? invalid. Let's use 5-cycle A->B->C->D->E->A:
    // Path 1: A->E (owner D), D->C.
    // Path 2: A->D (owner C), C->C invalid -> need 4th? No, A->A invalid, D is owned by C, E is owned by D, A is owned by E.
    // So in 6-cycle A->B->C->D->E->F->A with B dropping out (initialGiver=A, vacant=C):
    // A->E (owner D), D->C  (length 2)
    // A->F (owner E), E->C  (length 2)
    const six = ['A', 'B', 'C', 'D', 'E', 'F'];
    const sixAssign = { A: 'B', B: 'C', C: 'D', D: 'E', E: 'F', F: 'A' };
    const allow = (g: string, r: string) =>
      sixAssign[g as keyof typeof sixAssign] === r ||
      (g === 'A' && (r === 'E' || r === 'F')) ||
      ((g === 'D' || g === 'E') && r === 'C');

    const chosenRecipientsForA = new Set<string>();
    for (let i = 0; i < 30; i++) {
      const res = repairDropout(six, sixAssign, 'B', allow);
      expect(res.success).toBe(true);
      expect(res.changedGivers).toHaveLength(2);
      chosenRecipientsForA.add(res.assignments!.A);
    }
    expect(chosenRecipientsForA).toEqual(new Set(['E', 'F']));
  });
});
