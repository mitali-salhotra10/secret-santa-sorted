import { randomBytes, randomUUID } from 'node:crypto';
import { generateRepairReadyDraw, hasValidMatching } from '../engine/draw.ts';
import { repairDropout, validateAssignment } from '../engine/repair.ts';
import type { AllowedEdge } from '../engine/types.ts';
import { generateAccessToken, hashToken, verifyToken } from './security.ts';
import type { ExchangeStore } from './store.ts';
import type {
  ExchangeEvent,
  ExchangeEventType,
  ExchangeStatus,
  ExchangeSummaryView,
  ExchangeView,
  ExclusionRule,
  ParticipantAssignmentView,
  PublicParticipantView,
  RepairOutcomeView,
  StoredExchange,
  StoredParticipant
} from './types.ts';

export class AppError extends Error {
  readonly statusCode: number;
  readonly code: string;

  constructor(statusCode: number, code: string, message: string) {
    super(message);
    this.statusCode = statusCode;
    this.code = code;
  }
}

function nowIso(): string {
  return new Date().toISOString();
}

function buildAllowedEdge(exclusions: ExclusionRule[]): AllowedEdge {
  const blocked = new Set(exclusions.map(rule => `${rule.giverId}->${rule.recipientId}`));
  return (giver, recipient) => !blocked.has(`${giver}->${recipient}`);
}

function toParticipantView(participant: StoredParticipant): PublicParticipantView {
  return {
    id: participant.id,
    name: participant.name,
    status: participant.status,
    giftLocked: participant.giftLocked,
    giftLockedAt: participant.giftLockedAt
  };
}

function evaluateRules(exchange: StoredExchange): { valid: boolean; reason: string | null } {
  const activeIds = exchange.participants
    .filter(p => p.status === 'active')
    .map(p => p.id);

  if (activeIds.length < 2) {
    return { valid: false, reason: 'Add at least 2 participants to run a Secret Santa draw.' };
  }
  const allowed = buildAllowedEdge(exchange.exclusions);
  if (!hasValidMatching(activeIds, allowed)) {
    return {
      valid: false,
      reason: 'Current exclusion rules do not allow a valid Secret Santa matching.'
    };
  }
  return { valid: true, reason: null };
}

function toExchangeView(exchange: StoredExchange): ExchangeView {
  const evaluation = evaluateRules(exchange);
  return {
    id: exchange.id,
    name: exchange.name,
    details: exchange.details,
    status: exchange.status,
    rulesValid: evaluation.valid,
    validationReason: evaluation.reason,
    participants: exchange.participants.map(toParticipantView),
    exclusions: [...exchange.exclusions],
    hasAssignments: exchange.assignments !== null,
    drawMetadata: exchange.drawMetadata,
    events: [...exchange.events],
    createdAt: exchange.createdAt,
    updatedAt: exchange.updatedAt
  };
}

function toSummaryView(exchange: StoredExchange): ExchangeSummaryView {
  return {
    id: exchange.id,
    name: exchange.name,
    details: exchange.details,
    status: exchange.status,
    participantCount: exchange.participants.length,
    activeParticipantCount: exchange.participants.filter(p => p.status === 'active').length,
    createdAt: exchange.createdAt,
    updatedAt: exchange.updatedAt
  };
}

function appendEvent(
  exchange: StoredExchange,
  type: ExchangeEventType,
  message: string,
  metadata?: ExchangeEvent['metadata']
): void {
  exchange.events.push({
    id: `evt_${randomBytes(6).toString('hex')}`,
    type,
    timestamp: nowIso(),
    message,
    ...(metadata ? { metadata } : {})
  });
}

const PRE_DRAW_STATUSES: ReadonlySet<ExchangeStatus> = new Set(['draft', 'ready_for_draw']);
const LIVE_EXCHANGE_STATUSES: ReadonlySet<ExchangeStatus> = new Set([
  'draw_generated',
  'active',
  'repair_completed'
]);

export class ExchangeService {
  private readonly store: ExchangeStore;

  constructor(store: ExchangeStore) {
    this.store = store;
  }

  private async requireExchange(exchangeId: string): Promise<StoredExchange> {
    const exchange = await this.store.get(exchangeId);
    if (!exchange) {
      throw new AppError(404, 'EXCHANGE_NOT_FOUND', 'Exchange not found.');
    }
    return exchange;
  }

  private requireOrganizer(exchange: StoredExchange, organizerToken: string | undefined): void {
    if (!organizerToken) {
      throw new AppError(401, 'UNAUTHORIZED', 'Organizer token is required.');
    }
    if (!verifyToken(organizerToken, exchange.organizerTokenHash)) {
      throw new AppError(403, 'FORBIDDEN', 'Invalid organizer token.');
    }
  }

  private findParticipantByToken(
    exchange: StoredExchange,
    participantToken: string | undefined
  ): StoredParticipant {
    if (!participantToken) {
      throw new AppError(401, 'UNAUTHORIZED', 'Participant token is required.');
    }
    const found = exchange.participants.find(p => verifyToken(participantToken, p.tokenHash));
    if (!found) {
      throw new AppError(403, 'FORBIDDEN', 'Invalid participant access token.');
    }
    return found;
  }

  private syncPreDrawStatus(exchange: StoredExchange): void {
    const evaluation = evaluateRules(exchange);
    exchange.status = evaluation.valid ? 'ready_for_draw' : 'draft';
  }

  async listExchanges(): Promise<ExchangeSummaryView[]> {
    const all = await this.store.list();
    return all.map(toSummaryView);
  }

  async getExchange(exchangeId: string): Promise<ExchangeView> {
    const exchange = await this.requireExchange(exchangeId);
    return toExchangeView(exchange);
  }

  async createExchange(input: { name: string; details?: string }): Promise<{
    exchange: ExchangeView;
    organizerToken: string;
  }> {
    const name = typeof input.name === 'string' ? input.name.trim() : '';
    const details = typeof input.details === 'string' ? input.details.trim() : '';
    if (name.length < 1 || name.length > 100) {
      throw new AppError(400, 'INVALID_INPUT', 'Exchange name must be between 1 and 100 characters.');
    }
    if (details.length > 500) {
      throw new AppError(400, 'INVALID_INPUT', 'Exchange details must be 500 characters or less.');
    }

    const organizerToken = generateAccessToken();
    const now = nowIso();
    const exchange: StoredExchange = {
      id: randomUUID(),
      name,
      details,
      status: 'draft',
      organizerTokenHash: hashToken(organizerToken),
      participants: [],
      exclusions: [],
      assignments: null,
      drawMetadata: null,
      events: [],
      createdAt: now,
      updatedAt: now
    };
    appendEvent(exchange, 'exchange_created', `Exchange "${name}" created.`);
    await this.store.save(exchange);
    return { exchange: toExchangeView(exchange), organizerToken };
  }

  async addParticipant(
    exchangeId: string,
    organizerToken: string | undefined,
    input: { name: string }
  ): Promise<{
    exchange: ExchangeView;
    participant: PublicParticipantView;
    participantToken: string;
  }> {
    const exchange = await this.requireExchange(exchangeId);
    this.requireOrganizer(exchange, organizerToken);

    if (!PRE_DRAW_STATUSES.has(exchange.status)) {
      throw new AppError(
        409,
        'INVALID_STATE',
        `Cannot add participants while exchange is in "${exchange.status}" state.`
      );
    }

    const name = typeof input.name === 'string' ? input.name.trim() : '';
    if (name.length < 1 || name.length > 80) {
      throw new AppError(400, 'INVALID_INPUT', 'Participant name must be between 1 and 80 characters.');
    }

    const normalized = name.toLowerCase();
    if (exchange.participants.some(p => p.name.toLowerCase() === normalized)) {
      throw new AppError(409, 'DUPLICATE_PARTICIPANT', `Participant "${name}" already exists.`);
    }

    const participantToken = generateAccessToken();
    const participant: StoredParticipant = {
      id: `p_${randomBytes(6).toString('hex')}`,
      name,
      status: 'active',
      giftLocked: false,
      giftLockedAt: null,
      tokenHash: hashToken(participantToken)
    };

    exchange.participants.push(participant);
    this.syncPreDrawStatus(exchange);
    exchange.updatedAt = nowIso();
    appendEvent(exchange, 'participant_added', `Participant "${name}" added.`, {
      participantId: participant.id
    });

    await this.store.save(exchange);
    return {
      exchange: toExchangeView(exchange),
      participant: toParticipantView(participant),
      participantToken
    };
  }

  async removeParticipant(
    exchangeId: string,
    organizerToken: string | undefined,
    participantId: string
  ): Promise<ExchangeView> {
    const exchange = await this.requireExchange(exchangeId);
    this.requireOrganizer(exchange, organizerToken);

    if (!PRE_DRAW_STATUSES.has(exchange.status)) {
      throw new AppError(
        409,
        'INVALID_STATE',
        `Cannot remove participants while exchange is in "${exchange.status}" state.`
      );
    }

    const index = exchange.participants.findIndex(p => p.id === participantId);
    if (index === -1) {
      throw new AppError(404, 'PARTICIPANT_NOT_FOUND', 'Participant not found.');
    }

    const [removed] = exchange.participants.splice(index, 1);
    exchange.exclusions = exchange.exclusions.filter(
      rule => rule.giverId !== participantId && rule.recipientId !== participantId
    );
    this.syncPreDrawStatus(exchange);
    exchange.updatedAt = nowIso();
    appendEvent(exchange, 'participant_removed', `Participant "${removed.name}" removed.`, {
      participantId: removed.id
    });

    await this.store.save(exchange);
    return toExchangeView(exchange);
  }

  async addExclusion(
    exchangeId: string,
    organizerToken: string | undefined,
    input: { giverId: string; recipientId: string; mutual?: boolean }
  ): Promise<ExchangeView> {
    const exchange = await this.requireExchange(exchangeId);
    this.requireOrganizer(exchange, organizerToken);

    if (!PRE_DRAW_STATUSES.has(exchange.status)) {
      throw new AppError(
        409,
        'INVALID_STATE',
        `Cannot modify exclusions while exchange is in "${exchange.status}" state.`
      );
    }

    const { giverId, recipientId, mutual = false } = input;
    if (!giverId || !recipientId || giverId === recipientId) {
      throw new AppError(400, 'INVALID_EXCLUSION', 'Exclusion requires two distinct participants.');
    }

    const giver = exchange.participants.find(p => p.id === giverId);
    const recipient = exchange.participants.find(p => p.id === recipientId);
    if (!giver || !recipient) {
      throw new AppError(404, 'PARTICIPANT_NOT_FOUND', 'Both participants must belong to this exchange.');
    }

    const pairs: Array<[string, string]> = [[giverId, recipientId]];
    if (mutual) pairs.push([recipientId, giverId]);

    let added = 0;
    for (const [g, r] of pairs) {
      const exists = exchange.exclusions.some(rule => rule.giverId === g && rule.recipientId === r);
      if (!exists) {
        exchange.exclusions.push({ giverId: g, recipientId: r });
        added++;
      }
    }

    if (added > 0) {
      this.syncPreDrawStatus(exchange);
      exchange.updatedAt = nowIso();
      appendEvent(
        exchange,
        'exclusion_updated',
        mutual
          ? `Mutual exclusion added between "${giver.name}" and "${recipient.name}".`
          : `Exclusion added: "${giver.name}" cannot gift "${recipient.name}".`
      );
      await this.store.save(exchange);
    }

    return toExchangeView(exchange);
  }

  async removeExclusion(
    exchangeId: string,
    organizerToken: string | undefined,
    input: { giverId: string; recipientId: string; mutual?: boolean }
  ): Promise<ExchangeView> {
    const exchange = await this.requireExchange(exchangeId);
    this.requireOrganizer(exchange, organizerToken);

    if (!PRE_DRAW_STATUSES.has(exchange.status)) {
      throw new AppError(
        409,
        'INVALID_STATE',
        `Cannot modify exclusions while exchange is in "${exchange.status}" state.`
      );
    }

    const { giverId, recipientId, mutual = false } = input;
    const before = exchange.exclusions.length;
    exchange.exclusions = exchange.exclusions.filter(rule => {
      if (rule.giverId === giverId && rule.recipientId === recipientId) return false;
      if (mutual && rule.giverId === recipientId && rule.recipientId === giverId) return false;
      return true;
    });

    if (exchange.exclusions.length !== before) {
      this.syncPreDrawStatus(exchange);
      exchange.updatedAt = nowIso();
      appendEvent(exchange, 'exclusion_updated', 'Exclusion rule removed.');
      await this.store.save(exchange);
    }

    return toExchangeView(exchange);
  }

  async generateDraw(
    exchangeId: string,
    organizerToken: string | undefined,
    input: { samples?: number } = {}
  ): Promise<ExchangeView> {
    const exchange = await this.requireExchange(exchangeId);
    this.requireOrganizer(exchange, organizerToken);

    if (exchange.status !== 'ready_for_draw') {
      throw new AppError(
        409,
        'INVALID_STATE',
        exchange.status === 'draft'
          ? evaluateRules(exchange).reason ?? 'Exchange rules are not ready for a draw.'
          : `Draw cannot be generated while exchange is in "${exchange.status}" state.`
      );
    }

    const samples = input.samples ?? 200;
    if (!Number.isInteger(samples) || samples < 1 || samples > 2000) {
      throw new AppError(400, 'INVALID_INPUT', 'samples must be an integer between 1 and 2000.');
    }

    const activeIds = exchange.participants.filter(p => p.status === 'active').map(p => p.id);
    const allowed = buildAllowedEdge(exchange.exclusions);
    if (!hasValidMatching(activeIds, allowed)) {
      throw new AppError(409, 'IMPOSSIBLE_MATCHING', 'No valid Secret Santa matching exists for these exclusions.');
    }

    const drawn = generateRepairReadyDraw(activeIds, allowed, samples);
    if (!drawn) {
      throw new AppError(500, 'DRAW_FAILED', 'Failed to sample a valid Secret Santa draw.');
    }

    const validation = validateAssignment(activeIds, drawn.assignments, allowed);
    if (!validation.valid) {
      throw new AppError(500, 'DRAW_VALIDATION_FAILED', validation.reason ?? 'Generated draw failed validation.');
    }

    const now = nowIso();
    exchange.assignments = drawn.assignments;
    exchange.drawMetadata = {
      generatedAt: now,
      samplesRequested: samples,
      sampledValidDraws: drawn.sampledValidDraws,
      blockedHandovers: drawn.blockedHandovers,
      heuristicNote:
        'Selected randomly among sampled valid draws with the fewest blocked direct handovers. This is a sampling-based heuristic, not a global optimum guarantee.'
    };
    exchange.status = 'draw_generated';
    exchange.updatedAt = now;
    appendEvent(
      exchange,
      'draw_generated',
      `Repair-ready draw generated (${drawn.sampledValidDraws} samples, ${drawn.blockedHandovers} blocked direct handovers).`,
      {
        blockedHandovers: drawn.blockedHandovers,
        sampledValidDraws: drawn.sampledValidDraws
      }
    );

    await this.store.save(exchange);
    return toExchangeView(exchange);
  }

  async activateExchange(
    exchangeId: string,
    organizerToken: string | undefined
  ): Promise<ExchangeView> {
    const exchange = await this.requireExchange(exchangeId);
    this.requireOrganizer(exchange, organizerToken);

    if (exchange.status !== 'draw_generated' && exchange.status !== 'repair_completed') {
      throw new AppError(
        409,
        'INVALID_STATE',
        `Cannot activate exchange from "${exchange.status}" state.`
      );
    }

    exchange.status = 'active';
    exchange.updatedAt = nowIso();
    appendEvent(exchange, 'exchange_activated', 'Exchange is now active.');
    await this.store.save(exchange);
    return toExchangeView(exchange);
  }

  async completeExchange(
    exchangeId: string,
    organizerToken: string | undefined
  ): Promise<ExchangeView> {
    const exchange = await this.requireExchange(exchangeId);
    this.requireOrganizer(exchange, organizerToken);

    if (!LIVE_EXCHANGE_STATUSES.has(exchange.status)) {
      throw new AppError(
        409,
        'INVALID_STATE',
        `Cannot complete exchange from "${exchange.status}" state.`
      );
    }

    exchange.status = 'completed';
    exchange.updatedAt = nowIso();
    appendEvent(exchange, 'exchange_completed', 'Exchange marked as completed.');
    await this.store.save(exchange);
    return toExchangeView(exchange);
  }

  async rotateParticipantToken(
    exchangeId: string,
    organizerToken: string | undefined,
    participantId: string
  ): Promise<{ participantId: string; participantToken: string }> {
    const exchange = await this.requireExchange(exchangeId);
    this.requireOrganizer(exchange, organizerToken);

    const participant = exchange.participants.find(p => p.id === participantId);
    if (!participant) {
      throw new AppError(404, 'PARTICIPANT_NOT_FOUND', 'Participant not found.');
    }

    const participantToken = generateAccessToken();
    participant.tokenHash = hashToken(participantToken);
    exchange.updatedAt = nowIso();
    await this.store.save(exchange);
    return { participantId: participant.id, participantToken };
  }

  async getParticipantAssignment(
    exchangeId: string,
    participantToken: string | undefined
  ): Promise<ParticipantAssignmentView> {
    const exchange = await this.requireExchange(exchangeId);
    const participant = this.findParticipantByToken(exchange, participantToken);

    let recipient: { id: string; name: string } | null = null;
    if (
      participant.status === 'active' &&
      exchange.assignments &&
      Object.hasOwn(exchange.assignments, participant.id)
    ) {
      const recipientId = exchange.assignments[participant.id];
      const recipientRecord = exchange.participants.find(p => p.id === recipientId);
      if (recipientRecord) {
        recipient = { id: recipientRecord.id, name: recipientRecord.name };
      }
    }

    return {
      exchangeId: exchange.id,
      exchangeName: exchange.name,
      exchangeStatus: exchange.status,
      participant: toParticipantView(participant),
      recipient
    };
  }

  async setGiftLock(
    exchangeId: string,
    participantToken: string | undefined,
    locked: boolean
  ): Promise<ParticipantAssignmentView> {
    const exchange = await this.requireExchange(exchangeId);
    const participant = this.findParticipantByToken(exchange, participantToken);

    if (!LIVE_EXCHANGE_STATUSES.has(exchange.status)) {
      throw new AppError(
        409,
        'INVALID_STATE',
        `Gift locks cannot be changed while exchange is in "${exchange.status}" state.`
      );
    }
    if (participant.status !== 'active') {
      throw new AppError(409, 'PARTICIPANT_DROPPED_OUT', 'Dropped-out participants cannot modify gift locks.');
    }

    participant.giftLocked = locked;
    participant.giftLockedAt = locked ? nowIso() : null;
    exchange.updatedAt = nowIso();
    appendEvent(
      exchange,
      locked ? 'gift_locked' : 'gift_unlocked',
      `${participant.name} ${locked ? 'marked their gift as purchased (locked)' : 'unlocked their gift status'}.`,
      { participantId: participant.id }
    );

    await this.store.save(exchange);
    return this.getParticipantAssignment(exchangeId, participantToken);
  }

  async processDropout(
    exchangeId: string,
    organizerToken: string | undefined,
    input: { participantId: string }
  ): Promise<{ exchange: ExchangeView; repairOutcome: RepairOutcomeView }> {
    const exchange = await this.requireExchange(exchangeId);
    this.requireOrganizer(exchange, organizerToken);

    if (!LIVE_EXCHANGE_STATUSES.has(exchange.status) || !exchange.assignments) {
      throw new AppError(
        409,
        'INVALID_STATE',
        `Cannot process dropout while exchange is in "${exchange.status}" state.`
      );
    }

    const dropoutParticipant = exchange.participants.find(p => p.id === input.participantId);
    if (!dropoutParticipant) {
      throw new AppError(404, 'PARTICIPANT_NOT_FOUND', 'Participant not found.');
    }
    if (dropoutParticipant.status === 'dropped_out') {
      throw new AppError(
        409,
        'ALREADY_DROPPED_OUT',
        `Participant "${dropoutParticipant.name}" has already dropped out.`
      );
    }

    const activeParticipants = exchange.participants.filter(p => p.status === 'active');
    const activeIds = activeParticipants.map(p => p.id);
    const lockedGivers = new Set(
      activeParticipants.filter(p => p.giftLocked).map(p => p.id)
    );
    const allowed = buildAllowedEdge(exchange.exclusions);

    exchange.status = 'participant_dropped_out';
    appendEvent(
      exchange,
      'participant_dropped_out',
      `Participant "${dropoutParticipant.name}" dropped out.`,
      { participantId: dropoutParticipant.id }
    );

    const repair = repairDropout(
      activeIds,
      exchange.assignments,
      dropoutParticipant.id,
      allowed,
      lockedGivers
    );

    const nameById = new Map(exchange.participants.map(p => [p.id, p.name]));

    if (repair.success && repair.assignments && repair.changedGivers) {
      dropoutParticipant.status = 'dropped_out';
      dropoutParticipant.giftLocked = false;
      dropoutParticipant.giftLockedAt = null;

      // Any reassigned giver (specifically the dropout's Santa, if locked) has a new recipient
      // and therefore starts unlocked for their newly assigned recipient.
      for (const giverId of repair.changedGivers) {
        const giver = exchange.participants.find(p => p.id === giverId);
        if (giver) {
          giver.giftLocked = false;
          giver.giftLockedAt = null;
        }
      }

      exchange.assignments = repair.assignments;
      exchange.status = 'repair_completed';
      exchange.updatedAt = nowIso();

      const changedGiverNames = repair.changedGivers.map(id => nameById.get(id) ?? id);
      appendEvent(
        exchange,
        'repair_completed',
        `Repair completed for "${dropoutParticipant.name}": ${changedGiverNames.length} giver(s) reassigned.`,
        {
          participantId: dropoutParticipant.id,
          changedGiversCount: changedGiverNames.length,
          changedGiverNames
        }
      );

      await this.store.save(exchange);
      return {
        exchange: toExchangeView(exchange),
        repairOutcome: {
          success: true,
          dropoutId: dropoutParticipant.id,
          dropoutName: dropoutParticipant.name,
          changedGiversCount: changedGiverNames.length,
          changedGiverNames
        }
      };
    }

    dropoutParticipant.status = 'dropped_out';
    exchange.status = 'repair_failed';
    exchange.updatedAt = nowIso();
    const reason = repair.reason ?? 'No valid repair exists.';
    appendEvent(
      exchange,
      'repair_failed',
      `Repair failed for "${dropoutParticipant.name}": ${reason}`,
      { participantId: dropoutParticipant.id }
    );

    await this.store.save(exchange);
    return {
      exchange: toExchangeView(exchange),
      repairOutcome: {
        success: false,
        dropoutId: dropoutParticipant.id,
        dropoutName: dropoutParticipant.name,
        changedGiversCount: 0,
        changedGiverNames: [],
        reason
      }
    };
  }
}
