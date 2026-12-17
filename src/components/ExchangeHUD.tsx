import type { ExchangeView } from '../client/api';

interface ExchangeHUDProps {
  exchange: ExchangeView;
}

const QUEST_STEPS = [
  { key: 'setup', label: '1. Add Friends' },
  { key: 'draw', label: '2. Draw Names' },
  { key: 'active', label: '3. Shop & Lock' },
  { key: 'done', label: '4. Party Time!' }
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
      return 'Adding friends';
    case 'ready_for_draw':
      return 'Ready to draw';
    case 'draw_generated':
      return 'Names drawn';
    case 'active':
      return 'Shopping live';
    case 'participant_dropped_out':
      return 'Fixing dropout';
    case 'repair_completed':
      return 'Circle repaired';
    case 'repair_failed':
      return 'Repair blocked';
    case 'completed':
      return 'All done!';
  }
}

export function ExchangeHUD({ exchange }: ExchangeHUDProps) {
  const activeParticipants = exchange.participants.filter(p => p.status === 'active');
  const lockedCount = activeParticipants.filter(p => p.giftLocked).length;
  const activeCount = activeParticipants.length;
  const lockedRatio = activeCount > 0 ? lockedCount / activeCount : 0;
  const currentStep = stepIndexForStatus(exchange.status);

  return (
    <section className="exchange-hud" aria-label="Exchange status tracker">
      <div className="hud-top-row">
        <div className="hud-title-block">
          <span className="mono-label">Your Swap Progress</span>
          <h3>{exchange.name}</h3>
        </div>
        <div className="hud-chips">
          <span className={`hud-chip status-${exchange.status}`}>
            {friendlyStatusLabel(exchange.status)}
          </span>
          <span className={`hud-chip ${exchange.rulesValid ? 'chip-pine' : 'chip-gold'}`}>
            {exchange.rulesValid ? 'Ready to Draw' : 'Add More Info'}
          </span>
        </div>
      </div>

      <div className="hud-metrics-grid">
        <div className="hud-metric">
          <span className="hud-metric-label">Friends In</span>
          <strong className="hud-metric-value" data-testid="hud-roster-count">
            {activeCount} / {exchange.participants.length}
          </strong>
        </div>

        <div className="hud-metric">
          <span className="hud-metric-label">Blocked Pairs</span>
          <strong className="hud-metric-value">{exchange.exclusions.length}</strong>
        </div>

        <div className="hud-metric hud-metric-wide">
          <div className="hud-progress-header">
            <span className="hud-metric-label">Gifts Already Bought</span>
            <strong className="hud-metric-value">
              {lockedCount} / {activeCount}
            </strong>
          </div>
          <div
            className="hud-progress-track"
            role="progressbar"
            aria-valuenow={lockedCount}
            aria-valuemin={0}
            aria-valuemax={Math.max(activeCount, 1)}
          >
            <div className="hud-progress-fill" style={{ transform: `scaleX(${lockedRatio})` }} />
          </div>
        </div>
      </div>

      <ol className="hud-quest-rail" aria-label="Exchange steps">
        {QUEST_STEPS.map((step, index) => {
          const isComplete = index < currentStep || (exchange.status === 'completed' && index === 3);
          const isCurrent = index === currentStep && exchange.status !== 'completed';
          return (
            <li
              key={step.key}
              className={`hud-quest-step ${isComplete ? 'is-complete' : ''} ${
                isCurrent ? 'is-current' : ''
              }`}
            >
              <span className="hud-step-dot" aria-hidden="true" />
              <span>{step.label}</span>
            </li>
          );
        })}
      </ol>
    </section>
  );
}
