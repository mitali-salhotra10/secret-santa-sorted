import { Check, Lock, Sparkles, Users } from 'lucide-react';
import type { ExchangeStatus, ExchangeView } from '../client/api';

interface ExchangeHUDProps {
  exchange: ExchangeView;
}

const MILESTONE_STEPS = [
  { id: 'setup', numeral: 'I', label: 'Guest Ledger' },
  { id: 'draw', numeral: 'II', label: 'Royal Draw' },
  { id: 'active', numeral: 'III', label: 'Exchange Live' },
  { id: 'complete', numeral: 'IV', label: 'Finale' }
] as const;

function currentMilestoneIndex(status: ExchangeStatus): number {
  switch (status) {
    case 'draft':
    case 'ready_for_draw':
      return 0;
    case 'draw_generated':
      return 1;
    case 'active':
    case 'participant_dropped_out':
    case 'repair_completed':
    case 'repair_failed':
      return 2;
    case 'completed':
      return 3;
  }
}

function formatStatusLabel(status: ExchangeStatus): string {
  switch (status) {
    case 'draft':
      return 'Draft';
    case 'ready_for_draw':
      return 'Ready for Draw';
    case 'draw_generated':
      return 'Draw Sorted';
    case 'active':
      return 'Gifting Live';
    case 'participant_dropped_out':
      return 'Dropout Notice';
    case 'repair_completed':
      return 'Minimally Repaired';
    case 'repair_failed':
      return 'Needs Reset';
    case 'completed':
      return 'Completed';
  }
}

export function ExchangeHUD({ exchange }: ExchangeHUDProps) {
  const activeParticipants = exchange.participants.filter(p => p.status === 'active');
  const activeCount = activeParticipants.length;
  const totalCount = exchange.participants.length;
  const lockedCount = activeParticipants.filter(p => p.giftLocked).length;
  const lockedPct = activeCount > 0 ? Math.round((lockedCount / activeCount) * 100) : 0;
  const activeStep = currentMilestoneIndex(exchange.status);

  return (
    <section className="royal-ledger-hud" aria-label="Exchange overview">
      <div className="hud-header-band">
        <div className="hud-title-block">
          <div className="hud-kicker-row">
            <span className="mono-label">Active Exchange Folio</span>
            <span className={`royal-status-badge status-${exchange.status}`}>
              <Sparkles size={11} aria-hidden="true" />
              <span>{formatStatusLabel(exchange.status)}</span>
            </span>
          </div>
          <h2 className="hud-exchange-title">{exchange.name}</h2>
          {exchange.details && <p className="hud-exchange-note">{exchange.details}</p>}
        </div>

        <div className="hud-metrics-strip">
          <div className="hud-metric">
            <span className="hud-metric-label">
              <Users size={13} aria-hidden="true" />
              <span>Guests</span>
            </span>
            <strong className="hud-metric-value" data-testid="hud-roster-count">
              {activeCount} / {totalCount}
            </strong>
          </div>

          <div className="hud-metric-divider" aria-hidden="true" />

          <div className="hud-metric">
            <span className="hud-metric-label">
              <Lock size={13} aria-hidden="true" />
              <span>Gifts Protected</span>
            </span>
            <strong className="hud-metric-value">
              {lockedCount} / {activeCount}
            </strong>
            <div
              className="hud-progress-track"
              role="progressbar"
              aria-label="Protected gifts progress"
              aria-valuemin={0}
              aria-valuemax={Math.max(1, activeCount)}
              aria-valuenow={lockedCount}
            >
              <div className="hud-progress-fill" style={{ width: `${lockedPct}%` }} />
            </div>
          </div>
        </div>
      </div>

      <ol className="hud-stepper" aria-label="Exchange milestones">
        {MILESTONE_STEPS.map((step, idx) => {
          const isDone = idx < activeStep || (idx === activeStep && exchange.status === 'completed');
          const isCurrent = idx === activeStep && exchange.status !== 'completed';
          return (
            <li
              key={step.id}
              className={`hud-step ${isDone ? 'is-done' : ''} ${isCurrent ? 'is-current' : ''}`}
            >
              <span className="hud-step-marker" aria-hidden="true">
                {isDone ? <Check size={12} /> : step.numeral}
              </span>
              <span className="hud-step-label">{step.label}</span>
            </li>
          );
        })}
      </ol>
    </section>
  );
}
