export type ExchangeStatus =
  | 'draft'
  | 'ready_for_draw'
  | 'draw_generated'
  | 'active'
  | 'participant_dropped_out'
  | 'repair_completed'
  | 'repair_failed'
  | 'completed';

export interface PublicParticipantView {
  id: string;
  name: string;
  status: 'active' | 'dropped_out';
  giftLocked: boolean;
  giftLockedAt: string | null;
  tokenRevoked?: boolean;
}

export interface ExclusionRule {
  giverId: string;
  recipientId: string;
}

export interface ExchangeEvent {
  id: string;
  type: string;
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

export interface DetailedBenchmarkMetrics {
  trials: number;
  successfulRepairs: number;
  oneChangeRepairs: number;
  failedRepairs: number;
  averageChanges: number;
  worstCaseChanges: number;
  changeDistribution: Record<number, number>;
  averageBlockedHandovers: number;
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
  illustrativeExample: {
    isIllustrative: true;
    label: string;
    participants: string[];
    dropout: string;
    conventionalDraw: Record<string, string>;
    conventionalOutcome: string;
    repairReadyDraw: Record<string, string>;
    repairReadyOutcome: string;
  };
  notes: {
    heuristicDisclosure: string;
    privacyTradeOff: string;
  };
}

const API_BASE = (import.meta.env.VITE_API_BASE_URL ?? '').replace(/\/+$/, '');

interface ApiEnvelope<T> {
  data?: T;
  requestId?: string;
  error?: {
    code?: string;
    message?: string;
    requestId?: string;
  };
}

async function request<T>(path: string, init?: RequestInit): Promise<T> {
  const res = await fetch(`${API_BASE}${path}`, {
    ...init,
    headers: {
      'Content-Type': 'application/json',
      ...(init?.headers ?? {})
    }
  });

  let payload: ApiEnvelope<T> | null = null;
  if (typeof res.text === 'function') {
    const rawText = (await res.text()).trim();
    if (rawText.length > 0) {
      try {
        payload = JSON.parse(rawText) as ApiEnvelope<T>;
      } catch {
        payload = null;
      }
    }
  } else {
    try {
      payload = (await res.json()) as ApiEnvelope<T>;
    } catch {
      payload = null;
    }
  }

  if (!res.ok) {
    const statusLabel = res.statusText ? `${res.status} ${res.statusText}` : `${res.status}`;
    throw new Error(payload?.error?.message ?? `Request failed (HTTP ${statusLabel}).`);
  }

  if (payload === null) {
    throw new Error(`Server returned an unexpected non-JSON response (HTTP ${res.status}).`);
  }

  return (payload.data ?? payload) as T;
}

export const apiClient = {
  getExchange: (id: string, organizerToken: string) =>
    request<{ exchange: ExchangeView }>(`/api/exchanges/${encodeURIComponent(id)}`, {
      headers: { 'X-Organizer-Token': organizerToken }
    }),
  createExchange: (name: string, details: string) =>
    request<{ exchange: ExchangeView; organizerToken: string }>('/api/exchanges', {
      method: 'POST',
      body: JSON.stringify({ name, details })
    }),
  addParticipant: (exchangeId: string, organizerToken: string, name: string) =>
    request<{
      exchange: ExchangeView;
      participant: PublicParticipantView;
      participantToken: string;
    }>(`/api/exchanges/${encodeURIComponent(exchangeId)}/participants`, {
      method: 'POST',
      headers: { 'X-Organizer-Token': organizerToken },
      body: JSON.stringify({ name })
    }),
  removeParticipant: (exchangeId: string, organizerToken: string, participantId: string) =>
    request<{ exchange: ExchangeView }>(
      `/api/exchanges/${encodeURIComponent(exchangeId)}/participants/${encodeURIComponent(participantId)}`,
      {
        method: 'DELETE',
        headers: { 'X-Organizer-Token': organizerToken }
      }
    ),
  rotateOrganizerToken: (exchangeId: string, organizerToken: string) =>
    request<{ exchangeId: string; organizerToken: string }>(
      `/api/exchanges/${encodeURIComponent(exchangeId)}/rotate-organizer-token`,
      {
        method: 'POST',
        headers: { 'X-Organizer-Token': organizerToken }
      }
    ),
  rotateParticipantToken: (exchangeId: string, organizerToken: string, participantId: string) =>
    request<{ participantId: string; participantToken: string }>(
      `/api/exchanges/${encodeURIComponent(exchangeId)}/participants/${encodeURIComponent(participantId)}/rotate-token`,
      {
        method: 'POST',
        headers: { 'X-Organizer-Token': organizerToken }
      }
    ),
  revokeParticipantToken: (exchangeId: string, organizerToken: string, participantId: string) =>
    request<{ exchange: ExchangeView }>(
      `/api/exchanges/${encodeURIComponent(exchangeId)}/participants/${encodeURIComponent(participantId)}/revoke-token`,
      {
        method: 'POST',
        headers: { 'X-Organizer-Token': organizerToken }
      }
    ),
  addExclusion: (
    exchangeId: string,
    organizerToken: string,
    giverId: string,
    recipientId: string,
    mutual: boolean
  ) =>
    request<{ exchange: ExchangeView }>(`/api/exchanges/${encodeURIComponent(exchangeId)}/exclusions`, {
      method: 'POST',
      headers: { 'X-Organizer-Token': organizerToken },
      body: JSON.stringify({ giverId, recipientId, mutual })
    }),
  removeExclusion: (
    exchangeId: string,
    organizerToken: string,
    giverId: string,
    recipientId: string,
    mutual: boolean
  ) =>
    request<{ exchange: ExchangeView }>(`/api/exchanges/${encodeURIComponent(exchangeId)}/exclusions`, {
      method: 'DELETE',
      headers: { 'X-Organizer-Token': organizerToken },
      body: JSON.stringify({ giverId, recipientId, mutual })
    }),
  generateDraw: (exchangeId: string, organizerToken: string, samples: number) =>
    request<{ exchange: ExchangeView }>(`/api/exchanges/${encodeURIComponent(exchangeId)}/draw`, {
      method: 'POST',
      headers: { 'X-Organizer-Token': organizerToken },
      body: JSON.stringify({ samples })
    }),
  activateExchange: (exchangeId: string, organizerToken: string) =>
    request<{ exchange: ExchangeView }>(`/api/exchanges/${encodeURIComponent(exchangeId)}/activate`, {
      method: 'POST',
      headers: { 'X-Organizer-Token': organizerToken }
    }),
  completeExchange: (exchangeId: string, organizerToken: string) =>
    request<{ exchange: ExchangeView }>(`/api/exchanges/${encodeURIComponent(exchangeId)}/complete`, {
      method: 'POST',
      headers: { 'X-Organizer-Token': organizerToken }
    }),
  recoverFromRepairFailure: (exchangeId: string, organizerToken: string) =>
    request<{ exchange: ExchangeView }>(`/api/exchanges/${encodeURIComponent(exchangeId)}/recover`, {
      method: 'POST',
      headers: { 'X-Organizer-Token': organizerToken }
    }),
  processDropout: (exchangeId: string, organizerToken: string, participantId: string) =>
    request<{ exchange: ExchangeView; repairOutcome: RepairOutcomeView }>(
      `/api/exchanges/${encodeURIComponent(exchangeId)}/dropouts`,
      {
        method: 'POST',
        headers: { 'X-Organizer-Token': organizerToken },
        body: JSON.stringify({ participantId })
      }
    ),
  getParticipantAssignment: (exchangeId: string, participantToken: string) =>
    request<{ assignment: ParticipantAssignmentView }>(
      `/api/exchanges/${encodeURIComponent(exchangeId)}/assignment`,
      {
        headers: { 'X-Participant-Token': participantToken }
      }
    ),
  setGiftLock: (exchangeId: string, participantToken: string, locked: boolean) =>
    request<{ assignment: ParticipantAssignmentView }>(
      `/api/exchanges/${encodeURIComponent(exchangeId)}/lock`,
      {
        method: 'POST',
        headers: { 'X-Participant-Token': participantToken },
        body: JSON.stringify({ locked })
      }
    ),
  getLatestBenchmark: () =>
    request<{
      source: string;
      report: BenchmarkComparisonReport;
      liveBenchmarksEnabled?: boolean;
      liveBenchmarkRequiresAdmin?: boolean;
    }>('/api/benchmarks/latest'),
  runBenchmark: (config: {
    trials: number;
    participantCount: number;
    repairReadySamples: number;
    lockedFraction: number;
    mutualExclusionPairs: number;
  }) =>
    request<{ source: string; report: BenchmarkComparisonReport }>('/api/benchmarks/run', {
      method: 'POST',
      body: JSON.stringify(config)
    })
};
