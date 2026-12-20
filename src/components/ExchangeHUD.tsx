import type { ExchangeView } from '../client/api';

interface ExchangeHUDProps {
  exchange: ExchangeView;
}

const QUEST_STEPS = [
  { key: 'setup', label: '1. Guest List' },
  { key: 'draw', label: '2. Draw' },
  { key: 'active', label: '3. Exchange' },
  { key: 'done', label: '4. Finale' }
] as const;

function stepIndexForStatus(status: ExchangeView['status']): number {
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

function friendlyStatusLabel(status: ExchangeView['status']): string {
  switch (status) {
    case 'draft':
      return 'Setting Up';
    case 'ready_for_draw':
      return 'Ready for Draw';
    case 'draw_generated':
      return 'Drawn';
    case 'active':
      return 'Live Exchange';
    case 'participant_dropped_out':
      return 'Dropout Detected';
    case 'repair_completed':
      return 'Repaired';
    case 'repair_failed':
      return 'Repair Blocked';
    case 'completed':
      return 'Completed';
  }
}

export function ExchangeHUD({ exchange }: ExchangeHUDProps) {
  const activeParticipants = exchange.participants.filter(p => p.status === 'active');
  const lockedCount = activeParticipants.filter(p => p.giftLocked).length;
  const activeCount = activeParticipants.length;
  const lockedRatio = activeCount > 0 ? lockedCount / activeCount : 0;
  const currentStep = stepIndexForStatus(exchange.status);

  return (
    <section className="editorial-hud" aria-label="Exchange status tracker">
      <div className="editorial-hud-header">
        <div>
          <span className="mono-label">Active Exchange</span>
          <h2 className="editorial-hud-title">{exchange.name}</h2>
          {exchange.details && <p className="editorial-muted small">{exchange.details}</p>}
        </div>
        <div className="hud-chips">
          <span className={`editorial-pill status-${exchange.status}`}>
            {friendlyStatusLabel(exchange.status)}
          </span>
          <span className={`editorial-pill ${exchange.rulesValid ? 'good' : 'warn'}`}>
            {exchange.rulesValid ? 'Rules Valid' : 'Needs Setup'}
          </span>
        </div>
      </div>

      <div className="editorial-metrics-strip">
        <div className="editorial-metric">
          <span className="mono-label">Participants</span>
          <strong className="metric-big" data-testid="hud-roster-count">
            {activeCount} / {exchange.participants.length}
          </strong>
        </div>

        <div className="editorial-metric">
          <span className="mono-label">Exclusions</span>
          <strong className="metric-big">{exchange.exclusions.length}</strong>
        </div>

        <div className="editorial-metric wide">
          <div className="hud-progress-header">
            <span className="mono-label">Protected Bought Gifts</span>
            <strong>
              {lockedCount} / {activeCount}
            </strong>
          </div>
          <div
            className="hud-progress-track"
            role="progressbar"
            aria-valuenow={lockedCount}
            aria-valuemin={0}
            aria-valuemax={Math.max(1, activeCount)}
            aria-label="Protected gifts locked"
          >
            <div
              className="hud-progress-fill"
              style={{ width: `${Math.round(lockedRatio * 100)}%` }}
            />
          </div>
        </div>
      </div>

      <ol className="editorial-stepper" aria-label="Exchange progress stages">
        {QUEST_STEPS.map((step, idx) => {
          const state = idx < currentStep ? 'done' : idx === currentStep ? 'active' : 'upcoming';
          return (
            <li key={step.key} className={`editorial-step is-${state}`}>
              <span className="step-dot" aria-hidden="true" />
              <span className="step-label">{step.label}</span>
            </li>
          );
        })}
      </ol>
    </section>
  );
}
