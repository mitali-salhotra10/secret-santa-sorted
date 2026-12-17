import { randomInt } from 'node:crypto';
import type { AllowedEdge, Assignment, RepairResult } from './types.ts';

function shuffled<T>(items: T[]): T[] {
  const result = [...items];
  for (let i = result.length - 1; i > 0; i--) {
    const j = randomInt(i + 1);
    [result[i], result[j]] = [result[j], result[i]];
  }
  return result;
}

/**
 * Repairs one participant dropout using a shortest augmenting path.
 * The departing participant's Santa is always eligible to change recipient,
 * even if that giver had marked their original gift as bought. Locks protect
 * every other giver from being displaced.
 */
export function repairDropout(
  participants: string[],
  assignments: Assignment,
  dropout: string,
  allowed: AllowedEdge,
  lockedGivers: ReadonlySet<string> = new Set()
): RepairResult {
  if (participants.length < 2) {
    return { success: false, reason: 'At least two participants are required.' };
  }
  if (new Set(participants).size !== participants.length) {
    return { success: false, reason: 'Participant list contains duplicates.' };
  }
  if (!participants.includes(dropout)) {
    return { success: false, reason: 'Participant not found.' };
  }
  if (Object.keys(assignments).length !== participants.length) {
    return { success: false, reason: 'Assignment is incomplete.' };
  }

  const participantSet = new Set(participants);
  const inverse = new Map<string, string>();
  for (const giver of participants) {
    if (!Object.hasOwn(assignments, giver)) {
      return { success: false, reason: 'Assignment is incomplete.' };
    }
    const recipient = assignments[giver];
    if (!recipient || !participantSet.has(recipient)) {
      return { success: false, reason: 'Assignment contains an unknown recipient.' };
    }
    if (giver === recipient || !allowed(giver, recipient)) {
      return { success: false, reason: 'Original assignment violates a constraint.' };
    }
    if (inverse.has(recipient)) {
      return { success: false, reason: 'Assignment is not one-to-one.' };
    }
    inverse.set(recipient, giver);
  }

  const active = participants.filter(person => person !== dropout);
  if (active.length < 2) {
    return { success: false, reason: 'Cannot repair an exchange with fewer than two remaining participants.' };
  }
  const initialGiver = inverse.get(dropout);
  const vacantRecipient = assignments[dropout];
  if (!initialGiver || !vacantRecipient) {
    return { success: false, reason: 'Could not identify the affected assignment.' };
  }

  // Remove the dropout's outgoing edge and the incoming edge to the dropout.
  const repaired: Assignment = {};
  for (const giver of active) {
    if (giver !== initialGiver) repaired[giver] = assignments[giver];
  }

  // Direct handover is the one-edge (one changed giver) augmenting path.
  if (initialGiver !== vacantRecipient && allowed(initialGiver, vacantRecipient)) {
    repaired[initialGiver] = vacantRecipient;
    const validation = validateAssignment(active, repaired, allowed);
    if (!validation.valid) {
      return { success: false, reason: `Internal repair validation failed: ${validation.reason}` };
    }
    return { success: true, assignments: repaired, changedGivers: [initialGiver] };
  }

  // Shuffle traversal order with cryptographically secure randomness so equal-
  // length repairs are not consistently resolved by participant input order.
  const traversalOrder = shuffled(active);
  const queue: string[] = [initialGiver];
  let head = 0;
  const visitedGivers = new Set<string>([initialGiver]);
  const visitedRecipients = new Set<string>();
  const parentGiver = new Map<string, string>();
  const viaRecipient = new Map<string, string>();
  let finalGiver: string | null = null;

  while (head < queue.length && finalGiver === null) {
    const giver = queue[head++];
    for (const recipient of traversalOrder) {
      if (recipient === giver || visitedRecipients.has(recipient)) continue;
      if (!allowed(giver, recipient)) continue;

      if (recipient === vacantRecipient) {
        finalGiver = giver;
        break;
      }

      const owner = inverse.get(recipient);
      if (!owner || owner === giver || owner === dropout) continue;
      // Only other givers are protected by locks. initialGiver is deliberately
      // exempt because their original recipient (the dropout) no longer exists.
      if (lockedGivers.has(owner)) continue;

      visitedRecipients.add(recipient);
      if (!visitedGivers.has(owner)) {
        visitedGivers.add(owner);
        parentGiver.set(owner, giver);
        viaRecipient.set(owner, recipient);
        queue.push(owner);
      }
    }
  }

  if (finalGiver === null) {
    return { success: false, reason: 'No valid repair preserving other locked gifts exists.' };
  }

  const changedGivers: string[] = [];
  let giver = finalGiver;
  let recipient = vacantRecipient;
  while (true) {
    repaired[giver] = recipient;
    changedGivers.push(giver);
    if (giver === initialGiver) break;
    recipient = viaRecipient.get(giver)!;
    giver = parentGiver.get(giver)!;
  }

  changedGivers.reverse();

  const validation = validateAssignment(active, repaired, allowed);
  if (!validation.valid) {
    return { success: false, reason: `Internal repair validation failed: ${validation.reason}` };
  }
  return { success: true, assignments: repaired, changedGivers };
}

export function validateAssignment(
  participants: string[],
  assignments: Assignment,
  allowed: AllowedEdge
): { valid: boolean; reason?: string } {
  if (participants.length < 2) {
    return { valid: false, reason: 'At least two participants are required.' };
  }
  if (new Set(participants).size !== participants.length) {
    return { valid: false, reason: 'Duplicate participants.' };
  }
  if (Object.keys(assignments).length !== participants.length) {
    return { valid: false, reason: 'Wrong number of assignments.' };
  }
  const participantSet = new Set(participants);
  const recipients = new Set<string>();
  for (const giver of participants) {
    if (!Object.hasOwn(assignments, giver)) return { valid: false, reason: 'Missing giver assignment.' };
    const recipient = assignments[giver];
    if (!recipient || !participantSet.has(recipient)) return { valid: false, reason: 'Unknown recipient.' };
    if (giver === recipient) return { valid: false, reason: 'Self-assignment.' };
    if (!allowed(giver, recipient)) return { valid: false, reason: 'Forbidden edge.' };
    if (recipients.has(recipient)) return { valid: false, reason: 'Duplicate recipient.' };
    recipients.add(recipient);
  }
  return recipients.size === participants.length
    ? { valid: true }
    : { valid: false, reason: 'Not every participant receives exactly once.' };
}
