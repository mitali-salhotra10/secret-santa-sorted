import { useEffect, useState } from 'react';
import type { ParticipantAssignmentView } from '../client/api';
import { useMotionCapabilities } from '../client/useMotionCapabilities';

interface GiftRevealProps {
  assignment: ParticipantAssignmentView;
  onToggleLock: (locked: boolean) => Promise<void>;
  lockBusy: boolean;
}

export function GiftReveal({ assignment, onToggleLock, lockBusy }: GiftRevealProps) {
  const { reducedMotion, tier } = useMotionCapabilities();
  const [opened, setOpened] = useState(reducedMotion);

  // Reset wrapped state whenever a different participant or recipient loads
  useEffect(() => {
    setOpened(reducedMotion);
  }, [assignment.participant.id, assignment.recipient?.id, reducedMotion]);

  if (!assignment.recipient) {
    return (
      <div className="gift-empty-card" role="status">
        <span className="mono-label">{assignment.exchangeName}</span>
        <h3>{assignment.participant.name}</h3>
        <p className="muted">
          {assignment.participant.status === 'dropped_out'
            ? 'You are marked as dropped out of this exchange and have no active recipient.'
            : 'No recipient has been assigned yet. Check back once the organizer runs the draw.'}
        </p>
      </div>
    );
  }

  return (
    <div
      className={`gift-reveal-stage ${opened ? 'is-opened' : 'is-wrapped'} tier-${tier} ${
        reducedMotion ? 'is-static' : ''
      }`}
    >
      <div className="gift-reveal-meta">
        <span className="mono-label">{assignment.exchangeName}</span>
        <span className="hud-chip">{assignment.exchangeStatus.replace(/_/g, ' ')}</span>
      </div>

      <p className="gift-greeting">
        Hello, <strong>{assignment.participant.name}</strong>. Your private Secret Santa recipient is sealed inside:
      </p>

      <div className="gift-box-scene">
        <button
          type="button"
          className={`gift-box-interactive ${opened ? 'is-opened' : ''}`}
          onClick={() => setOpened(prev => !prev)}
          aria-expanded={opened}
          aria-label={
            opened
              ? `Hide assignment for ${assignment.recipient.name}`
              : 'Open your wrapped Secret Santa gift box to reveal your recipient'
          }
        >
          <div className="gift-lid" aria-hidden="true">
            <span className="gift-bow" />
            <span className="gift-lid-band" />
          </div>

          <div className="gift-base">
            <span className="gift-vertical-ribbon" aria-hidden="true" />
            <span className="gift-sparkles" aria-hidden="true">
              <i>✦</i>
              <i>✧</i>
              <i>✦</i>
            </span>

            {!opened ? (
              <div className="gift-sealed-prompt">
                <span className="mono-label">Sealed Assignment</span>
                <strong>Click or press Enter to unwrap</strong>
              </div>
            ) : (
              <div className="gift-revealed-card" aria-live="polite">
                <span className="mono-label">You are gifting to</span>
                <h3 className="gift-recipient-name">{assignment.recipient.name}</h3>
                <span className="small muted">
                  Private to your token · Not stored in browser storage
                </span>
              </div>
            )}
          </div>
        </button>
      </div>

      {opened && assignment.participant.status === 'active' && (
        <div className="gift-lock-bar">
          <div>
            <strong>Gift Purchase Lock</strong>
            <p className="small muted">
              {assignment.participant.giftLocked
                ? 'Locked — protected from reassignment if another participant drops out.'
                : 'Mark as bought once you purchase their gift so future repairs preserve this match.'}
            </p>
          </div>
          <button
            type="button"
            className={assignment.participant.giftLocked ? 'btn-pine' : 'btn-primary'}
            onClick={() => void onToggleLock(!assignment.participant.giftLocked)}
            disabled={lockBusy}
          >
            {lockBusy
              ? 'Saving...'
              : assignment.participant.giftLocked
                ? 'Purchased (Locked) · Unlock'
                : 'Mark Gift as Purchased'}
          </button>
        </div>
      )}
    </div>
  );
}
