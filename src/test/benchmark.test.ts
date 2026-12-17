import { describe, expect, it } from 'vitest';
import { calculateMetrics } from '../engine/benchmark.ts';

describe('benchmark metrics', () => {
  it('calculates average changes across successful repairs', () => {
    expect(calculateMetrics([1, 2, 3], 1)).toEqual({
      trials: 4,
      successfulRepairs: 3,
      oneChangeRepairs: 1,
      failedRepairs: 1,
      averageChanges: 2,
      worstCaseChanges: 3
    });
  });

  it('handles all-failure trials without dividing by zero', () => {
    expect(calculateMetrics([], 4).averageChanges).toBe(0);
  });
});
