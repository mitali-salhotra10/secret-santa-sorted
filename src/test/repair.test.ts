import { describe, expect, it } from 'vitest';
import { repairDropout, validateAssignment } from '../engine/repair.ts';

const participants = ['A', 'B', 'C', 'D', 'E'];
const assignments = { A: 'B', B: 'C', C: 'D', D: 'E', E: 'A' };
const allowOriginal = (giver: string, recipient: string) => assignments[giver as keyof typeof assignments] === recipient;

describe('repairDropout', () => {
  it('repairs by direct handover in one changed giver', () => {
    const allowed = (giver: string, recipient: string) =>
      allowOriginal(giver, recipient) || (giver === 'A' && recipient === 'C');
    const result = repairDropout(participants, assignments, 'B', allowed);
    expect(result.success).toBe(true);
    expect(result.changedGivers).toEqual(['A']);
    expect(result.assignments?.A).toBe('C');
    expect(validateAssignment(['A', 'C', 'D', 'E'], result.assignments!, allowed).valid).toBe(true);
  });

  it('allows the dropout\'s Santa to change even when that giver is locked', () => {
    const allowed = (giver: string, recipient: string) =>
      allowOriginal(giver, recipient) || (giver === 'A' && recipient === 'C');
    const result = repairDropout(participants, assignments, 'B', allowed, new Set(['A']));
    expect(result.success).toBe(true);
    expect(result.changedGivers).toEqual(['A']);
    expect(result.assignments?.A).toBe('C');
  });

  it('uses a two-giver augmenting path when direct handover is forbidden', () => {
    const allowed = (giver: string, recipient: string) =>
      allowOriginal(giver, recipient) ||
      (giver === 'A' && recipient === 'E') ||
      (giver === 'D' && recipient === 'C');
    const result = repairDropout(participants, assignments, 'B', allowed);
    expect(result.success).toBe(true);
    expect(result.changedGivers).toHaveLength(2);
    expect(new Set(result.changedGivers)).toEqual(new Set(['A', 'D']));
    expect(result.assignments?.A).toBe('E');
    expect(result.assignments?.D).toBe('C');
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

  it('does not displace another locked giver', () => {
    const allowed = (giver: string, recipient: string) =>
      allowOriginal(giver, recipient) ||
      (giver === 'A' && recipient === 'E') ||
      (giver === 'D' && recipient === 'C');
    const result = repairDropout(participants, assignments, 'B', allowed, new Set(['D']));
    expect(result.success).toBe(false);
    expect(result.reason).toContain('locked gifts');
  });

  it('fails safely when no valid path exists', () => {
    const result = repairDropout(participants, assignments, 'B', allowOriginal);
    expect(result.success).toBe(false);
  });

  it('rejects an invalid original matching', () => {
    const invalid = { ...assignments, A: 'A' };
    const result = repairDropout(participants, invalid, 'B', () => true);
    expect(result.success).toBe(false);
    expect(result.reason).toContain('violates a constraint');
  });
});
