import { AlertCircle, CheckCircle2, Dices, ShieldCheck } from 'lucide-react';
import { motion } from 'motion/react';
import { useEffect, useState } from 'react';
import type { DrawMetadata, PublicParticipantView } from '../client/api';
import { useMotionCapabilities } from '../client/useMotionCapabilities';

interface NameShuffleProps {
  participants: PublicParticipantView[];
  samples: number;
  onSamplesChange: (val: number) => void;
  canDraw: boolean;
  drawMetadata: DrawMetadata | null;
  onExecuteDraw: () => Promise<void>;
}

export function NameShuffle({
  participants,
  samples,
  onSamplesChange,
  canDraw,
  drawMetadata,
  onExecuteDraw
}: NameShuffleProps) {
  const { reducedMotion } = useMotionCapabilities();
  const [phase, setPhase] = useState<'idle' | 'shuffling' | 'done'>(drawMetadata ? 'done' : 'idle');
  const [activeIndex, setActiveIndex] = useState(0);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);

  useEffect(() => {
    if (drawMetadata) {
      setPhase('done');
      setErrorMessage(null);
      return;
    }
    setPhase('idle');
    setErrorMessage(null);
    setActiveIndex(0);
  }, [drawMetadata]);

  useEffect(() => {
    if (phase !== 'shuffling' || reducedMotion || participants.length === 0) return;
    const interval = window.setInterval(() => {
      setActiveIndex(prev => (prev + 1) % participants.length);
    }, 110);
    return () => window.clearInterval(interval);
  }, [phase, reducedMotion, participants.length]);

  async function handleRunDraw() {
    if (!canDraw || phase === 'shuffling') return;
    setErrorMessage(null);
    setPhase('shuffling');
    try {
      await onExecuteDraw();
      setPhase('done');
    } catch (err) {
      setPhase('idle');
      setErrorMessage(err instanceof Error ? err.message : 'Unable to generate Secret Santa draw.');
    }
  }

  const activeNames = participants.filter(p => p.status === 'active');

  return (
    <div className="royal-shuffle-studio">
      <div className="shuffle-controls-row">
        <label className="royal-inline-field">
          <span className="field-caption">Repair-Ready Candidate Samples</span>
          <input
            type="number"
            min={20}
            max={500}
            value={samples}
            onChange={e => onSamplesChange(Number(e.target.value) || 20)}
            disabled={!canDraw || phase === 'shuffling'}
          />
        </label>

        <button
          type="button"
          className="btn-royal-primary"
          disabled={!canDraw || phase === 'shuffling'}
          onClick={() => void handleRunDraw()}
        >
          <Dices size={16} aria-hidden="true" />
          <span>
            {phase === 'shuffling'
              ? 'Balancing Gift Circle...'
              : drawMetadata
              ? 'Draw Completed'
              : 'Generate Smart Draw'}
          </span>
        </button>
      </div>

      {errorMessage && (
        <div className="banner error" role="alert">
          <AlertCircle size={15} aria-hidden="true" />
          <span>{errorMessage}</span>
        </div>
      )}

      {phase === 'shuffling' && activeNames.length > 0 && (
        <motion.div
          key="shuffling"
          initial={reducedMotion ? false : { opacity: 0, y: 6 }}
          animate={{ opacity: 1, y: 0 }}
          className="shuffle-deck-stage"
          aria-live="polite"
        >
          <span className="mono-label">Evaluating {samples} balanced pairings…</span>
          <div className="shuffle-ballot-cards">
            {activeNames.slice(0, 6).map((person, idx) => (
              <span
                key={person.id}
                className={`ballot-card ${idx === activeIndex % Math.min(6, activeNames.length) ? 'is-lit' : ''}`}
              >
                {person.name}
              </span>
            ))}
          </div>
        </motion.div>
      )}

      {drawMetadata && (
        <motion.div
          key="done"
          initial={reducedMotion ? false : { opacity: 0, y: 6 }}
          animate={{ opacity: 1, y: 0 }}
          className="draw-complete-card"
        >
          <div className="draw-complete-header">
            <CheckCircle2 size={18} aria-hidden="true" />
            <strong>Draw Sorted</strong>
          </div>
          <p className="draw-complete-meta">
            Evaluated <strong>{drawMetadata.sampledValidDraws}</strong> of{' '}
            <strong>{drawMetadata.samplesRequested}</strong> candidate circles · Blocked handovers:{' '}
            <strong>{drawMetadata.blockedHandovers}</strong> ·{' '}
            <span className="sealed-inline-note">
              <ShieldCheck size={13} aria-hidden="true" />
              Assignments sealed on server
            </span>
          </p>
        </motion.div>
      )}
    </div>
  );
}
