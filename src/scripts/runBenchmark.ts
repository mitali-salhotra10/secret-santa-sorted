import { mkdirSync, writeFileSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { runBenchmark } from '../engine/benchmark.ts';

function readNumericArg(name: string, fallback: number): number {
  const prefix = `--${name}=`;
  const match = process.argv.find(arg => arg.startsWith(prefix));
  if (!match) return fallback;
  const parsed = Number(match.slice(prefix.length));
  if (Number.isNaN(parsed)) {
    throw new Error(`Invalid numeric value for --${name}: ${match.slice(prefix.length)}`);
  }
  return parsed;
}

const trials = readNumericArg('trials', 300);
const participantCount = readNumericArg('participants', 12);
const repairReadySamples = readNumericArg('samples', 200);
const lockedFraction = readNumericArg('locked', 0.4);
const mutualExclusionPairs = readNumericArg('couples', 3);

const report = runBenchmark({
  trials,
  participantCount,
  repairReadySamples,
  lockedFraction,
  mutualExclusionPairs
});

const outPath = resolve(process.cwd(), 'benchmarks/latest.json');
mkdirSync(dirname(outPath), { recursive: true });
writeFileSync(outPath, `${JSON.stringify(report, null, 2)}\n`, 'utf8');

console.log(JSON.stringify(report, null, 2));
