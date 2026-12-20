import { CheckCircle2, Gift, Lock, ShieldCheck, Unlock } from 'lucide-react';
import { motion } from 'motion/react';
import { useEffect, useState } from 'react';
import type { ParticipantAssignmentView } from '../client/api';
import { useMotionCapabilities } from '../client/useMotionCapabilities';
import ClickSpark from './reactbits/ClickSpark';

interface GiftRevealProps {
  assignment: ParticipantAssignmentView;
  onToggleLock: (locked: boolean) => Promise<void>;
  lockBusy: boolean;
  onOpenedChange?: (opened: boolean) => void;
}

export function GiftReveal({
  assignment,
  onToggleLock,
  lockBusy,
  onOpenedChange
}: GiftRevealProps) {
  const { reducedMotion, tier } = useMotionCapabilities();
  const [opened, setOpened] = useState(reducedMotion);

  useEffect(() => {
    setOpened(reducedMotion);
    onOpenedChange?.(reducedMotion);
  }, [assignment.participant.id, assignment.recipient?.id, reducedMotion, onOpenedChange]);

  if (!assignment.recipient) {
    return (
      <div className="editorial-sheet gift-empty-card" role="status">
        <span className="mono-label">{assignment.exchangeName}</span>
        <h3>{assignment.participant.name}</h3>
        <p className="editorial-muted">
          {assignment.participant.status === 'dropped_out'
            ? 'You left this exchange, so your gift box is inactive.'
            : 'Names have not been drawn yet. Ask your host to generate the draw.'}
        </p>
      </div>
    );
  }

  function toggleOpened() {
    const next = !opened;
    setOpened(next);
    onOpenedChange?.(next);
  }

  return (
    <ClickSpark sparkColor={['#FFD166', '#5CE0A8', '#FF4D6D', '#8CE0FF']} sparkCount={16} sparkRadius={32}>
      <div className={`gift-sanctuary funky-gift-card ${opened ? 'is-opened' : 'is-wrapped'} tier-${tier}`}>
        <div className="candy-ribbon-strip" aria-hidden="true" />
        <div className="gift-sanctuary-meta">
          <span className="mono-label">{assignment.exchangeName}</span>
          <span className="editorial-pill">{assignment.exchangeStatus.replace(/_/g, ' ')}</span>
        </div>

        <p className="gift-greeting">
          Welcome, <strong>{assignment.participant.name}</strong>. Unwrap your sealed parcel privately:
        </p>

        <button
          type="button"
          className={`gift-box-interactive parcel-card-btn ${opened ? 'is-opened' : ''}`}
          onClick={toggleOpened}
          aria-expanded={opened}
          aria-label={
            opened
              ? `Hide assignment for ${assignment.recipient.name}`
              : 'Open your wrapped Secret Santa gift box to reveal your recipient'
          }
        >
          <motion.div
            className="parcel-lid-banner"
            animate={
              reducedMotion
                ? undefined
                : opened
                ? { y: -10, rotate: -1.5, scale: 1.02 }
                : { y: 0, rotate: 0, scale: 1 }
            }
            transition={{ type: 'spring', stiffness: 260, damping: 22 }}
          >
            <span className="parcel-seal-dot" aria-hidden="true">
              <Gift size={14} />
            </span>
            <span className="mono-label">{opened ? 'Seal Opened' : 'Sealed Parcel'}</span>
          </motion.div>

          {!opened ? (
            <motion.div
              key="sealed"
              initial={reducedMotion ? false : { opacity: 0 }}
              animate={{ opacity: 1 }}
              className="parcel-sealed-content"
            >
              <div className="parcel-emblem" aria-hidden="true">
                <Gift size={34} strokeWidth={1.5} />
              </div>
              <strong>Tap to Reveal Your Secret Match</strong>
              <span className="editorial-muted small">
                Private to this session only and never written to browser storage
              </span>
            </motion.div>
          ) : (
            <motion.div
              key="revealed"
              initial={reducedMotion ? false : { opacity: 0, scale: 0.95, y: 8 }}
              animate={{ opacity: 1, scale: 1, y: 0 }}
              transition={{ type: 'spring', stiffness: 220, damping: 22 }}
              className="parcel-revealed-content"
              aria-live="polite"
            >
              <span className="mono-label">You are secretly gifting</span>
              <h3 className="gift-recipient-name">{assignment.recipient.name}</h3>
              <span className="editorial-muted small">
                Click card again to re-seal when finished · Mark bought below once purchased
              </span>
            </motion.div>
          )}
        </button>

        <div className="gift-lock-bar editorial-lock-bar">
          <div className="lock-copy">
            <div className="lock-title-row">
              {assignment.participant.giftLocked ? (
                <ShieldCheck size={18} className="icon-evergreen" aria-hidden="true" />
              ) : (
                <Lock size={17} className="icon-muted" aria-hidden="true" />
              )}
              <strong>
                {assignment.participant.giftLocked ? 'Gift Bought & Protected' : 'Lock Bought Gift'}
              </strong>
            </div>
            <p className="editorial-muted small">
              {assignment.participant.giftLocked
                ? 'If someone cancels later, repair keeps your pairing intact.'
                : 'Already bought their present? Lock it before the exchange moves forward.'}
            </p>
          </div>
          <button
            type="button"
            className={assignment.participant.giftLocked ? 'btn-editorial-outline' : 'btn-editorial-cranberry'}
            onClick={() => void onToggleLock(!assignment.participant.giftLocked)}
            disabled={lockBusy || assignment.exchangeStatus === 'completed'}
          >
            {assignment.participant.giftLocked ? (
              <Unlock size={15} aria-hidden="true" />
            ) : (
              <CheckCircle2 size={15} aria-hidden="true" />
            )}
            <span>
              {lockBusy
                ? 'Saving...'
                : assignment.participant.giftLocked
                ? 'Unlock Gift'
                : 'Mark Gift Bought'}
            </span>
          </button>
        </div>
      </div>
    </ClickSpark>
  );
}
