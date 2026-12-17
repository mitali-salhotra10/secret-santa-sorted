import { randomInt } from 'node:crypto';
import type { AllowedEdge, Assignment } from './types.ts';
import { validateAssignment } from './repair.ts';

function shuffle<T>(items: T[]): T[] {
  const result = [...items];
  for (let i = result.length - 1; i > 0; i--) {
    const j = randomInt(i + 1);
    [result[i], result[j]] = [result[j], result[i]];
  }
  return result;
}

/** Randomized backtracking sampler. Returns null if no valid draw is found. */
export function generateValidDraw(
  participants: string[],
  allowed: AllowedEdge,
  maxSearchNodes = 100_000
): Assignment | null {
  if (participants.length < 2 || new Set(participants).size !== participants.length) return null;

  const assignment: Assignment = {};
  const unassignedGivers = new Set(participants);
  const availableRecipients = new Set(participants);
  let visitedNodes = 0;

  function search(): boolean {
    if (++visitedNodes > maxSearchNodes) return false;
    if (unassignedGivers.size === 0) return availableRecipients.size === 0;

    // Minimum-remaining-values heuristic; random order breaks equal-size ties.
    let selected: string | null = null;
    let selectedOptions: string[] = [];
    for (const giver of shuffle([...unassignedGivers])) {
      const options = shuffle([...availableRecipients].filter(
        recipient => recipient !== giver && allowed(giver, recipient)
      ));
      if (selected === null || options.length < selectedOptions.length) {
        selected = giver;
        selectedOptions = options;
      }
    }
    if (selected === null || selectedOptions.length === 0) return false;

    unassignedGivers.delete(selected);
    for (const recipient of selectedOptions) {
      assignment[selected] = recipient;
      availableRecipients.delete(recipient);
      if (search()) return true;
      availableRecipients.add(recipient);
      delete assignment[selected];
    }
    unassignedGivers.add(selected);
    return false;
  }

  return search() ? { ...assignment } : null;
}

export function blockedHandoverCount(
  participants: string[],
  assignments: Assignment,
  allowed: AllowedEdge
): number {
  const santaFor = new Map<string, string>();
  for (const [giver, recipient] of Object.entries(assignments)) santaFor.set(recipient, giver);
  let blocked = 0;
  for (const dropout of participants) {
    const dropoutSanta = santaFor.get(dropout);
    const vacantRecipient = assignments[dropout];
    if (!dropoutSanta || !vacantRecipient || dropoutSanta === vacantRecipient || !allowed(dropoutSanta, vacantRecipient)) blocked++;
  }
  return blocked;
}

export interface RepairReadyDraw {
  assignments: Assignment;
  blockedHandovers: number;
  sampledValidDraws: number;
}

export function generateRepairReadyDraw(
  participants: string[],
  allowed: AllowedEdge,
  samples = 200
): RepairReadyDraw | null {
  let bestScore = Number.POSITIVE_INFINITY;
  let best: Assignment[] = [];
  let sampledValidDraws = 0;
  for (let i = 0; i < samples; i++) {
    const draw = generateValidDraw(participants, allowed);
    if (!draw) continue;
    sampledValidDraws++;
    const score = blockedHandoverCount(participants, draw, allowed);
    if (score < bestScore) {
      bestScore = score;
      best = [draw];
    } else if (score === bestScore) {
      best.push(draw);
    }
  }
  if (best.length === 0) return null;
  return {
    assignments: best[randomInt(best.length)],
    blockedHandovers: bestScore,
    sampledValidDraws
  };
}
