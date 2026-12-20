import { Gift, Lock, ShieldCheck, Sparkles, Unlock } from 'lucide-react';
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

  const assignmentKey = `${assignment.exchangeId}:${assignment.participant.id}:${assignment.recipient?.id ?? 'none'}`;

  useEffect(() => {
    setOpened(reducedMotion);
  }, [assignmentKey, reducedMotion]);

  useEffect(() => {
    onOpenedChange?.(opened);
  }, [opened, onOpenedChange]);

  const recipientName = assignment.recipient?.name ?? 'Pending Draw';

  return (
    <ClickSpark
      sparkColor={['#C6A15B', '#EEE5D3', '#8F1D2C', '#245C46']}
      sparkCount={18}
      sparkRadius={36}
    >
      <div
        className={`gift-sanctuary royal-velvet-parcel ${opened ? 'is-opened' : 'is-wrapped'} tier-${tier}`}
      >
        <div className="parcel-top-ribbon" aria-hidden="true" />

        <div className="gift-sanctuary-meta">
          <span className="mono-label parcel-exchange-label">{assignment.exchangeName}</span>
          <span className="parcel-guest-badge">
            For Guest: <strong>{assignment.participant.name}</strong>
          </span>
        </div>

        {!opened ? (
          <motion.div
            key="wrapped"
            initial={reducedMotion ? false : { opacity: 0, scale: 0.97 }}
            animate={{ opacity: 1, scale: 1 }}
            transition={{ duration: 0.35, ease: [0.22, 1, 0.36, 1] }}
            className="gift-wrapped-stage"
          >
            <button
              type="button"
              className="gift-box-interactive"
              onClick={() => setOpened(true)}
              aria-label="Break wax seal and open your private Secret Santa gift assignment"
            >
              <span className="velvet-lid-seal" aria-hidden="true">
                <span className="seal-ribbon-h" />
                <span className="seal-ribbon-v" />
                <span className="seal-medallion">
                  <Gift size={24} />
                </span>
              </span>
              <span className="gift-unseal-eyebrow mono-label">Sealed Private Match</span>
              <strong className="gift-unseal-title">Open Your Secret Parcel</strong>
              <span className="gift-unseal-sub">
                Break the wax crest to reveal who you are gifting this Christmas.
              </span>
              <span className="btn-royal-gold-pill">
                <Sparkles size={14} aria-hidden="true" />
                <span>Unseal Gift Box</span>
              </span>
            </button>
          </motion.div>
        ) : (
          <motion.div
            key="opened"
            initial={reducedMotion ? false : { opacity: 0, y: 12, scale: 0.98 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            transition={{ duration: 0.42, ease: [0.22, 1, 0.36, 1] }}
            className="gift-opened-stage"
          >
            <div className="ivory-reveal-card">
              <span className="corner-filigree tl" aria-hidden="true" />
              <span className="corner-filigree tr" aria-hidden="true" />
              <span className="corner-filigree bl" aria-hidden="true" />
              <span className="corner-filigree br" aria-hidden="true" />

              <span className="mono-label reveal-card-kicker">Your Secret Santa Recipient</span>
              <h3 className="gift-recipient-name">{recipientName}</h3>
              <p className="reveal-card-note">
                Choose something thoughtful, wrap it warmly, and mark it bought below so Santa repairs around your present if plans change.
              </p>

              {!reducedMotion && (
                <button
                  type="button"
                  className="btn-reseal-link"
                  onClick={() => setOpened(false)}
                >
                  Tuck card back inside parcel
                </button>
              )}
            </div>

            <div className="gift-lock-bar">
              <div className="gift-lock-status">
                <span className={`lock-state-icon ${assignment.participant.giftLocked ? 'is-locked' : ''}`}>
                  {assignment.participant.giftLocked ? (
                    <ShieldCheck size={18} aria-hidden="true" />
                  ) : (
                    <Unlock size={18} aria-hidden="true" />
                  )}
                </span>
                <div>
                  <strong>
                    {assignment.participant.giftLocked
                      ? 'Gift Bought & Protected'
                      : 'Bought Your Gift Already?'}
                  </strong>
                  <p>
                    {assignment.participant.giftLocked
                      ? 'Locked matches stay protected even if another guest drops out.'
                      : 'Lock your match once you purchase a present so Santa repairs around it.'}
                  </p>
                </div>
              </div>

              <button
                type="button"
                disabled={lockBusy || !assignment.recipient}
                className={
                  assignment.participant.giftLocked ? 'btn-royal-outline-dark' : 'btn-royal-primary'
                }
                onClick={() => void onToggleLock(!assignment.participant.giftLocked)}
              >
                {assignment.participant.giftLocked ? (
                  <>
                    <Unlock size={14} aria-hidden="true" />
                    <span>{lockBusy ? 'Updating...' : 'Unlock Gift'}</span>
                  </>
                ) : (
                  <>
                    <Lock size={14} aria-hidden="true" />
                    <span>{lockBusy ? 'Locking...' : 'I Bought This Gift'}</span>
                  </>
                )}
              </button>
            </div>
          </motion.div>
        )}
      </div>
    </ClickSpark>
  );
}
