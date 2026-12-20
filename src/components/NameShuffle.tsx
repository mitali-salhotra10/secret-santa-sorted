import { CheckCircle2, Sparkles } from 'lucide-react';
import { motion } from 'motion/react';
import { useEffect, useRef, useState } from 'react';
import type { DrawMetadata, PublicParticipantView } from '../client/api';
import { useMotionCapabilities } from '../client/useMotionCapabilities';
import ShinyText from './reactbits/ShinyText';

interface NameShuffleProps {
  participants: PublicParticipantView[];
  samples: number;
  onSamplesChange: (samples: number) => void;
  canDraw: boolean;
  drawMetadata: DrawMetadata | null;
  onExecuteDraw: () => Promise<void>;
}

type ShufflePhase = 'idle' | 'shuffling' | 'settling' | 'complete' | 'error';

export function NameShuffle({
  participants,
  samples,
  onSamplesChange,
  canDraw,
  drawMetadata,
  onExecuteDraw
}: NameShuffleProps) {
  const { reducedMotion, tier } = useMotionCapabilities();
  const [phase, setPhase] = useState<ShufflePhase>(drawMetadata ? 'complete' : 'idle');
  const [activeIndex, setActiveIndex] = useState(0);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const prevDrawMetadataRef = useRef<DrawMetadata | null>(drawMetadata);

  const activeNames = participants.filter(p => p.status === 'active').map(p => p.name);
  const displayTokens = activeNames.length > 0 ? activeNames : ['North Pole'];

  useEffect(() => {
    if (prevDrawMetadataRef.current === drawMetadata) return;
    prevDrawMetadataRef.current = drawMetadata;

    if (drawMetadata === null) {
      setPhase('idle');
      setActiveIndex(0);
      setErrorMessage(null);
      return;
    }

    setErrorMessage(null);
    setPhase(prev => (prev === 'shuffling' || prev === 'settling' ? prev : 'complete'));
  }, [drawMetadata]);

  useEffect(() => {
    if (phase !== 'shuffling' || reducedMotion) return;
    const interval = setInterval(() => {
      setActiveIndex(prev => (prev + 1) % displayTokens.length);
    }, tier === 'mobile' ? 140 : 105);
    return () => clearInterval(interval);
  }, [phase, reducedMotion, displayTokens.length, tier]);

  async function handleStartDraw() {
    setErrorMessage(null);
    setPhase('shuffling');

    const minShuffleMs = reducedMotion ? 0 : tier === 'mobile' ? 900 : 1650;
    const pauseMs = reducedMotion ? 0 : tier === 'mobile' ? 180 : 340;

    try {
      const apiPromise = onExecuteDraw();
      if (minShuffleMs > 0) {
        await new Promise(resolve => setTimeout(resolve, minShuffleMs));
      }
      setPhase('settling');
      if (pauseMs > 0) {
        await new Promise(resolve => setTimeout(resolve, pauseMs));
      }
      await apiPromise;
      setPhase('complete');
    } catch (err) {
      setPhase('error');
      setErrorMessage(err instanceof Error ? err.message : 'Draw generation failed.');
    }
  }

  return (
    <div className="draw-ritual-panel">
      <div className="shuffle-controls-row">
        {canDraw && (
          <>
            <label className="field-inline">
              <span className="mono-label">Candidate Samples</span>
              <input
                type="number"
                min={1}
                max={2000}
                value={samples}
                onChange={e => onSamplesChange(Number(e.target.value))}
                disabled={phase === 'shuffling' || phase === 'settling'}
              />
            </label>
            <button
              type="button"
              className="btn-editorial-cranberry"
              onClick={() => void handleStartDraw()}
              disabled={phase === 'shuffling' || phase === 'settling'}
            >
              <Sparkles size={15} aria-hidden="true" />
              <span>
                {phase === 'shuffling'
                  ? 'Balancing Circles...'
                  : phase === 'settling'
                  ? 'Sealing Match Keys...'
                  : 'Generate Smart Draw'}
              </span>
            </button>
          </>
        )}
      </div>

      {(phase === 'shuffling' || phase === 'settling') && (
        <div className="shuffle-stage" aria-live="polite">
          <div className="shuffle-orbit">
            {displayTokens.slice(0, tier === 'mobile' ? 4 : 6).map((token, idx) => {
              const isHighlighted = idx === activeIndex % Math.min(displayTokens.length, tier === 'mobile' ? 4 : 6);
              return (
                <motion.span
                  key={`${token}-${idx}`}
                  animate={
                    reducedMotion
                      ? undefined
                      : {
                          y: isHighlighted ? -4 : 0,
                          scale: isHighlighted ? 1.07 : 0.96,
                          opacity: isHighlighted ? 1 : 0.62
                        }
                  }
                  transition={{ duration: 0.16 }}
                  className={`shuffle-token-chip ${isHighlighted ? 'is-hot' : ''}`}
                >
                  {token}
                </motion.span>
              );
            })}
          </div>
          <p className="editorial-muted small">
            {phase === 'shuffling'
              ? 'Sampling resilient circles with fewer fragile direct handovers...'
              : 'Encrypting secret keys on the server...'}
          </p>
        </div>
      )}

      {phase === 'error' && errorMessage && (
        <div className="banner error" role="alert">
          {errorMessage}
        </div>
      )}

      {drawMetadata && phase !== 'shuffling' && phase !== 'settling' && (
        <motion.div
          initial={reducedMotion ? false : { opacity: 0, y: 8 }}
          animate={{ opacity: 1, y: 0 }}
          className="draw-complete-card"
        >
          <div className="draw-complete-header">
            <div className="draw-complete-badge">
              <CheckCircle2 size={16} aria-hidden="true" />
              <ShinyText
                text="Draw Sorted & Encrypted"
                speed={3.2}
                color="#0F352B"
                shineColor="#D9AD62"
                disabled={reducedMotion}
              />
            </div>
            <span className="editorial-pill good">
              {drawMetadata.blockedHandovers} Fragile Links
            </span>
          </div>
          <p className="editorial-muted small">
            Selected from {drawMetadata.sampledValidDraws}/{drawMetadata.samplesRequested} valid circles ({drawMetadata.heuristicNote}).
          </p>
        </motion.div>
      )}
    </div>
  );
}
