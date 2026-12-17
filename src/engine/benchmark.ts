export interface BenchmarkMetrics {
  trials: number;
  successfulRepairs: number;
  oneChangeRepairs: number;
  failedRepairs: number;
  averageChanges: number;
  worstCaseChanges: number;
}

/** repairCounts contains changed-giver counts for successful trials only. */
export function calculateMetrics(
  repairCounts: number[],
  failedRepairs: number
): BenchmarkMetrics {
  const successfulRepairs = repairCounts.length;
  const totalTrials = successfulRepairs + failedRepairs;
  return {
    trials: totalTrials,
    successfulRepairs,
    oneChangeRepairs: repairCounts.filter(count => count === 1).length,
    failedRepairs,
    averageChanges: successfulRepairs === 0
      ? 0
      : repairCounts.reduce((sum, count) => sum + count, 0) / successfulRepairs,
    worstCaseChanges: successfulRepairs === 0 ? 0 : Math.max(...repairCounts)
  };
}
