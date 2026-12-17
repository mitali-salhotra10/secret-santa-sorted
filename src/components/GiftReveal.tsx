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
            ? 'You left this exchange, so you do not have a gift match right now.'
            : 'Names have not been drawn yet! Ask the host to draw names first.'}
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
        Hey <strong>{assignment.participant.name}</strong>! Make sure nobody else is peeking, then tap your gift box:
      </p>

      <div className="gift-box-scene">
        <button
          type="button"
          className={`gift-box-interactive ${opened ? 'is-opened' : ''}`}
          data-cursor={opened ? 'HIDE' : 'UNWRAP'}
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
              <i>★</i>
              <i>✦</i>
              <i>★</i>
              <i>✧</i>
            </span>

            {!opened ? (
              <div className="gift-sealed-prompt">
                <img
                  src="/images/gift-box.webp"
                  alt=""
                  width={84}
                  height={92}
                  className="gift-box-thumb"
                  aria-hidden="true"
                />
                <span className="mono-label">Shh! It&apos;s a secret</span>
                <strong>Tap to open your gift box</strong>
              </div>
            ) : (
              <div className="gift-revealed-card" aria-live="polite">
                <span className="mono-label">You are buying a gift for</span>
                <h3 className="gift-recipient-name">{assignment.recipient.name}</h3>
                <span className="small muted">
                  Only visible to you right now · Never saved in browser storage
                </span>
              </div>
            )}
          </div>
        </button>
      </div>

      {opened && assignment.participant.status === 'active' && (
        <div className="gift-lock-bar">
          <div>
            <strong>Did you buy their gift already?</strong>
            <p className="small muted">
              {assignment.participant.giftLocked
                ? 'Locked! Even if someone else drops out, your match stays the same.'
                : 'Tap this once you buy your gift so we protect your match during any dropout fix.'}
            </p>
          </div>
          <button
            type="button"
            className={assignment.participant.giftLocked ? 'btn-stitched-green' : 'btn-stitched-red'}
            onClick={() => void onToggleLock(!assignment.participant.giftLocked)}
            disabled={lockBusy}
          >
            {lockBusy
              ? 'Saving...'
              : assignment.participant.giftLocked
                ? '✓ Gift Bought (Tap to Unlock)'
                : '🔒 I Bought Their Gift!'}
          </button>
        </div>
      )}
    </div>
  );
}
