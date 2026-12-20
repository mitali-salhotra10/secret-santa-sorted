import type { Assignment } from '../engine/types.ts';

export const EXCHANGE_LIMITS = {
  MAX_PARTICIPANTS: 100,
  MAX_EXCLUSIONS: 500,
  MAX_EVENTS: 300,
  MAX_EXCHANGE_NAME: 100,
  MAX_EXCHANGE_DETAILS: 500,
  MAX_PARTICIPANT_NAME: 80
} as const;

export type ExchangeStatus =
  | 'draft'
  | 'ready_for_draw'
  | 'draw_generated'
  | 'active'
  | 'participant_dropped_out'
  | 'repair_completed'
  | 'repair_failed'
  | 'completed';

export type ParticipantStatus = 'active' | 'dropped_out';

export interface StoredParticipant {
  id: string;
  name: string;
  status: ParticipantStatus;
  giftLocked: boolean;
  giftLockedAt: string | null;
  tokenHash: string | null;
  cognitoSubject?: string | null;
}

export interface ExclusionRule {
  giverId: string;
  recipientId: string;
}

export type ExchangeEventType =
  | 'exchange_created'
  | 'participant_added'
  | 'participant_removed'
  | 'exclusion_updated'
  | 'draw_generated'
  | 'exchange_activated'
  | 'gift_locked'
  | 'gift_unlocked'
  | 'participant_dropped_out'
  | 'repair_completed'
  | 'repair_failed'
  | 'exchange_recovered'
  | 'organizer_token_rotated'
  | 'participant_token_rotated'
  | 'participant_token_revoked'
  | 'exchange_completed';

export interface ExchangeEvent {
  id: string;
  type: ExchangeEventType;
  timestamp: string;
  message: string;
  metadata?: {
    participantId?: string;
    changedGiversCount?: number;
    changedGiverNames?: string[];
    blockedHandovers?: number;
    sampledValidDraws?: number;
  };
}

export interface DrawMetadata {
  generatedAt: string;
  samplesRequested: number;
  sampledValidDraws: number;
  blockedHandovers: number;
  heuristicNote: string;
}

export interface StoredExchange {
  id: string;
  version: number;
  name: string;
  details: string;
  status: ExchangeStatus;
  organizerTokenHash: string;
  organizerSubject?: string | null;
  participants: StoredParticipant[];
  exclusions: ExclusionRule[];
  assignments: Assignment | null;
  drawMetadata: DrawMetadata | null;
  events: ExchangeEvent[];
  createdAt: string;
  updatedAt: string;
}

export interface PublicParticipantView {
  id: string;
  name: string;
  status: ParticipantStatus;
  giftLocked: boolean;
  giftLockedAt: string | null;
  tokenRevoked?: boolean;
}

export interface ExchangeSummaryView {
  id: string;
  version: number;
  name: string;
  details: string;
  status: ExchangeStatus;
  participantCount: number;
  activeParticipantCount: number;
  createdAt: string;
  updatedAt: string;
}

export interface ExchangeView {
  id: string;
  version: number;
  name: string;
  details: string;
  status: ExchangeStatus;
  rulesValid: boolean;
  validationReason: string | null;
  participants: PublicParticipantView[];
  exclusions: ExclusionRule[];
  hasAssignments: boolean;
  drawMetadata: DrawMetadata | null;
  events: ExchangeEvent[];
  createdAt: string;
  updatedAt: string;
}

export interface ParticipantAssignmentView {
  exchangeId: string;
  exchangeName: string;
  exchangeStatus: ExchangeStatus;
  participant: PublicParticipantView;
  recipient: {
    id: string;
    name: string;
  } | null;
}

export interface RepairOutcomeView {
  success: boolean;
  dropoutId: string;
  dropoutName: string;
  changedGiversCount: number;
  changedGiverNames: string[];
  reason?: string;
}
