import { describe, expect, it } from 'vitest';
import {
  calculateChangeDistribution,
  calculateMetrics,
  ILLUSTRATIVE_EXAMPLE,
  runBenchmark
} from '../engine/benchmark.ts';

describe('benchmark metrics and runner', () => {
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

  it('computes repair change distributions', () => {
    expect(calculateChangeDistribution([1, 1, 2, 1, 3])).toEqual({
      1: 3,
      2: 1,
      3: 1
    });
  });

  it('runs a reproducible comparison benchmark between ordinary and repair-ready draws', () => {
    const report = runBenchmark({
      trials: 25,
      participantCount: 8,
      repairReadySamples: 40,
      lockedFraction: 0.25,
      mutualExclusionPairs: 2
    });

    expect(report.config.trials).toBe(25);
    expect(report.ordinary.trials).toBe(25);
    expect(report.repairReady.trials).toBe(25);
    expect(
      report.ordinary.successfulRepairs + report.ordinary.failedRepairs
    ).toBe(25);
    expect(
      report.repairReady.successfulRepairs + report.repairReady.failedRepairs
    ).toBe(25);
    expect(report.repairReady.averageBlockedHandovers).toBeLessThanOrEqual(
      report.ordinary.averageBlockedHandovers
    );
    expect(report.illustrativeExample.isIllustrative).toBe(true);
    expect(ILLUSTRATIVE_EXAMPLE.isIllustrative).toBe(true);
  });

  it('rejects impossible benchmark configurations safely', () => {
    expect(() =>
      runBenchmark({
        trials: 5,
        participants: ['A', 'B', 'C'],
        exclusions: [
          ['A', 'B'],
          ['A', 'C']
        ]
      })
    ).toThrow(/valid matching/i);
  });
});
