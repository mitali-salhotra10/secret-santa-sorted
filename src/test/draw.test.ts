import { describe, expect, it } from 'vitest';
import { blockedHandoverCount, generateRepairReadyDraw, generateValidDraw } from '../engine/draw.ts';
import { validateAssignment } from '../engine/repair.ts';

const people = ['A', 'B', 'C', 'D', 'E', 'F'];
const unrestricted = () => true;

describe('draw generation and scoring', () => {
  it('generates a valid derangement', () => {
    const draw = generateValidDraw(people, unrestricted);
    expect(draw).not.toBeNull();
    expect(validateAssignment(people, draw!, unrestricted).valid).toBe(true);
  });

  it('counts blocked direct handovers', () => {
    const draw = { A: 'B', B: 'A', C: 'D', D: 'C', E: 'F', F: 'E' };
    expect(blockedHandoverCount(people, draw, unrestricted)).toBe(6);
  });

  it('returns a sampled valid draw with the best observed score', () => {
    const result = generateRepairReadyDraw(people, unrestricted, 30);
    expect(result).not.toBeNull();
    expect(result!.sampledValidDraws).toBeGreaterThan(0);
    expect(validateAssignment(people, result!.assignments, unrestricted).valid).toBe(true);
  });
});
