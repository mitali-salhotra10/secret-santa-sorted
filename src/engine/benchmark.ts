import { randomInt } from 'node:crypto';
import {
  blockedHandoverCount,
  generateRepairReadyDraw,
  generateValidDraw,
  hasValidMatching
} from './draw.ts';
import { repairDropout } from './repair.ts';
import type { AllowedEdge } from './types.ts';

export interface BenchmarkMetrics {
  trials: number;
  successfulRepairs: number;
  oneChangeRepairs: number;
  failedRepairs: number;
  averageChanges: number;
  worstCaseChanges: number;
}

export interface DetailedBenchmarkMetrics extends BenchmarkMetrics {
  changeDistribution: Record<number, number>;
  averageBlockedHandovers: number;
}

export interface BenchmarkConfig {
  trials?: number;
  participantCount?: number;
  repairReadySamples?: number;
  lockedFraction?: number;
  mutualExclusionPairs?: number;
  participants?: string[];
  exclusions?: Array<[string, string]>;
}

export interface IllustrativeComparisonExample {
  isIllustrative: true;
  label: string;
  participants: string[];
  dropout: string;
  conventionalDraw: Record<string, string>;
  conventionalOutcome: string;
  repairReadyDraw: Record<string, string>;
  repairReadyOutcome: string;
}

export interface BenchmarkComparisonReport {
  config: {
    trials: number;
    participantCount: number;
    repairReadySamples: number;
    lockedFraction: number;
    mutualExclusionPairs: number;
    exclusionEdgeCount: number;
  };
  environment: {
    nodeVersion: string;
    platform: string;
    arch: string;
    generatedAt: string;
  };
  durationMs: number;
  ordinary: DetailedBenchmarkMetrics;
  repairReady: DetailedBenchmarkMetrics;
  illustrativeExample: IllustrativeComparisonExample;
  notes: {
    heuristicDisclosure: string;
    privacyTradeOff: string;
  };
}

export const ILLUSTRATIVE_EXAMPLE: IllustrativeComparisonExample = {
  isIllustrative: true,
  label: 'Illustrative example only — not measured benchmark data',
  participants: ['Alice', 'Bob', 'Carol', 'Dan'],
  dropout: 'Bob',
  conventionalDraw: { Alice: 'Bob', Bob: 'Alice', Carol: 'Dan', Dan: 'Carol' },
  conventionalOutcome:
    'If Bob drops out, Alice cannot take Bob’s recipient (Alice herself), so a 2-giver repair is required and fails completely if Carol or Dan is locked.',
  repairReadyDraw: { Alice: 'Bob', Bob: 'Carol', Carol: 'Dan', Dan: 'Alice' },
  repairReadyOutcome:
    'If Bob drops out, Alice directly takes Carol in a 1-change repair even if Alice, Carol, and Dan have already marked their gifts as bought.'
};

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

export function calculateChangeDistribution(repairCounts: number[]): Record<number, number> {
  const distribution: Record<number, number> = {};
  for (const count of repairCounts) {
    distribution[count] = (distribution[count] ?? 0) + 1;
  }
  return distribution;
}

function buildScenario(config: BenchmarkConfig): {
  participants: string[];
  exclusions: Array<[string, string]>;
  allowed: AllowedEdge;
  trials: number;
  repairReadySamples: number;
  lockedFraction: number;
  mutualExclusionPairs: number;
} {
  const trials = config.trials ?? 300;
  if (!Number.isInteger(trials) || trials < 1) {
    throw new Error('trials must be a positive integer.');
  }
  const repairReadySamples = config.repairReadySamples ?? 200;
  if (!Number.isInteger(repairReadySamples) || repairReadySamples < 1) {
    throw new Error('repairReadySamples must be a positive integer.');
  }
  const lockedFraction = config.lockedFraction ?? 0.4;
  if (Number.isNaN(lockedFraction) || lockedFraction < 0 || lockedFraction > 1) {
    throw new Error('lockedFraction must be between 0 and 1.');
  }

  const participants = config.participants
    ? [...config.participants]
    : Array.from({ length: config.participantCount ?? 12 }, (_, idx) => `P${idx + 1}`);

  if (participants.length < 3 || new Set(participants).size !== participants.length) {
    throw new Error('Benchmark requires at least 3 unique participants.');
  }

  const mutualExclusionPairs = config.exclusions
    ? 0
    : Math.min(config.mutualExclusionPairs ?? 3, Math.floor(participants.length / 2));

  const exclusions: Array<[string, string]> = config.exclusions
    ? [...config.exclusions]
    : [];

  if (!config.exclusions) {
    for (let i = 0; i < mutualExclusionPairs; i++) {
      const a = participants[i * 2];
      const b = participants[i * 2 + 1];
      exclusions.push([a, b], [b, a]);
    }
  }

  const blockedPairs = new Set(exclusions.map(([g, r]) => `${g}->${r}`));
  const allowed: AllowedEdge = (giver, recipient) => !blockedPairs.has(`${giver}->${recipient}`);

  if (!hasValidMatching(participants, allowed)) {
    throw new Error('Benchmark exclusion configuration does not admit a valid matching.');
  }

  return {
    participants,
    exclusions,
    allowed,
    trials,
    repairReadySamples,
    lockedFraction,
    mutualExclusionPairs
  };
}

function sampleLockedGivers(participants: string[], lockedFraction: number): Set<string> {
  if (lockedFraction <= 0) return new Set();
  const targetCount = Math.round(participants.length * lockedFraction);
  const pool = [...participants];
  for (let i = pool.length - 1; i > 0; i--) {
    const j = randomInt(i + 1);
    [pool[i], pool[j]] = [pool[j], pool[i]];
  }
  return new Set(pool.slice(0, targetCount));
}

export function runBenchmark(config: BenchmarkConfig = {}): BenchmarkComparisonReport {
  const startedAt = Date.now();
  const scenario = buildScenario(config);

  const ordinaryCounts: number[] = [];
  let ordinaryFailures = 0;
  let ordinaryBlockedTotal = 0;

  const repairReadyCounts: number[] = [];
  let repairReadyFailures = 0;
  let repairReadyBlockedTotal = 0;

  for (let t = 0; t < scenario.trials; t++) {
    const dropout = scenario.participants[randomInt(scenario.participants.length)];
    const lockedGivers = sampleLockedGivers(scenario.participants, scenario.lockedFraction);

    const ordinaryDraw = generateValidDraw(scenario.participants, scenario.allowed);
    if (!ordinaryDraw) {
      throw new Error('Failed to sample an ordinary valid draw during benchmark.');
    }
    ordinaryBlockedTotal += blockedHandoverCount(
      scenario.participants,
      ordinaryDraw,
      scenario.allowed
    );
    const ordinaryRepair = repairDropout(
      scenario.participants,
      ordinaryDraw,
      dropout,
      scenario.allowed,
      lockedGivers
    );
    if (ordinaryRepair.success && ordinaryRepair.changedGivers) {
      ordinaryCounts.push(ordinaryRepair.changedGivers.length);
    } else {
      ordinaryFailures++;
    }

    const sampledReady = generateRepairReadyDraw(
      scenario.participants,
      scenario.allowed,
      scenario.repairReadySamples
    );
    if (!sampledReady) {
      throw new Error('Failed to sample a repair-ready draw during benchmark.');
    }
    repairReadyBlockedTotal += sampledReady.blockedHandovers;
    const readyRepair = repairDropout(
      scenario.participants,
      sampledReady.assignments,
      dropout,
      scenario.allowed,
      lockedGivers
    );
    if (readyRepair.success && readyRepair.changedGivers) {
      repairReadyCounts.push(readyRepair.changedGivers.length);
    } else {
      repairReadyFailures++;
    }
  }

  const ordinaryBase = calculateMetrics(ordinaryCounts, ordinaryFailures);
  const readyBase = calculateMetrics(repairReadyCounts, repairReadyFailures);

  return {
    config: {
      trials: scenario.trials,
      participantCount: scenario.participants.length,
      repairReadySamples: scenario.repairReadySamples,
      lockedFraction: scenario.lockedFraction,
      mutualExclusionPairs: scenario.mutualExclusionPairs,
      exclusionEdgeCount: scenario.exclusions.length
    },
    environment: {
      nodeVersion: process.version,
      platform: process.platform,
      arch: process.arch,
      generatedAt: new Date().toISOString()
    },
    durationMs: Date.now() - startedAt,
    ordinary: {
      ...ordinaryBase,
      changeDistribution: calculateChangeDistribution(ordinaryCounts),
      averageBlockedHandovers: ordinaryBlockedTotal / scenario.trials
    },
    repairReady: {
      ...readyBase,
      changeDistribution: calculateChangeDistribution(repairReadyCounts),
      averageBlockedHandovers: repairReadyBlockedTotal / scenario.trials
    },
    illustrativeExample: ILLUSTRATIVE_EXAMPLE,
    notes: {
      heuristicDisclosure:
        'Repair-ready selection is a sampling-based heuristic over valid draws generated by randomized backtracking (which is not guaranteed to sample uniformly). It is not a globally optimal draw.',
      privacyTradeOff:
        'When there are no exclusions, eliminating mutual 2-person pairs means a participant can infer that their assigned recipient is not also their own Santa.'
    }
  };
}
