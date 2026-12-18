import { useEffect, useRef, useState } from 'react';
import type { DrawMetadata, PublicParticipantView } from '../client/api';
import { useMotionCapabilities } from '../client/useMotionCapabilities';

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
  const displayTokens = activeNames.length > 0 ? activeNames : ['Santa Hat'];

  useEffect(() => {
    if (prevDrawMetadataRef.current === drawMetadata) {
      return;
    }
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
    }, tier === 'mobile' ? 140 : 110);
    return () => clearInterval(interval);
  }, [phase, reducedMotion, displayTokens.length, tier]);

  async function handleStartDraw() {
    setErrorMessage(null);
    setPhase('shuffling');

    const minShuffleMs = reducedMotion ? 0 : tier === 'mobile' ? 950 : 1850;
    const pauseMs = reducedMotion ? 0 : tier === 'mobile' ? 200 : 380;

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
    <div className="name-shuffle-panel">
      <div className="shuffle-controls-row">
        {canDraw && (
          <>
            <label className="field-inline">
              <span className="mono-label">Tries to pick best draw</span>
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
              className="btn-stitched-red"
              data-cursor="DRAW"
              onClick={() => void handleStartDraw()}
              disabled={phase === 'shuffling' || phase === 'settling'}
            >
              {phase === 'shuffling'
                ? 'Shuffling Santa Hat...'
                : phase === 'settling'
                  ? 'Picking Safest Circle...'
                  : '🎁 Draw Names Now'}
            </button>
          </>
        )}
      </div>

      {(phase === 'shuffling' || phase === 'settling') && (
        <div
          className={`shuffle-stage phase-${phase} ${reducedMotion ? 'is-static' : ''}`}
          role="status"
          aria-live="polite"
        >
          <div className="shuffle-stage-top">
            <img
              src="/images/santa-cartoon.webp"
              alt=""
              className="shuffle-mascot"
              width={54}
              height={100}
              aria-hidden="true"
            />
            <div>
              <p className="mono-label">
                {phase === 'shuffling'
                  ? `Shuffling ${samples} practice hats on our server...`
                  : 'Found the safest circle — locking it in!'}
              </p>
              <p className="small">
                Nobody can see who got who—names stay secret on the server.
              </p>
            </div>
          </div>
          <div className="shuffle-token-strip" aria-hidden="true">
            {displayTokens.slice(0, 6).map((name, idx) => {
              const highlighted = idx === activeIndex % Math.min(displayTokens.length, 6);
              return (
                <span
                  key={`${name}-${idx}`}
                  className={`shuffle-token-card ${highlighted ? 'is-active' : ''}`}
                >
                  🎁 {name}
                </span>
              );
            })}
          </div>
        </div>
      )}

      {phase === 'error' && errorMessage && (
        <div className="banner error" role="alert">
          <strong>Could not draw names:</strong> {errorMessage}
        </div>
      )}

      {drawMetadata && phase !== 'shuffling' && phase !== 'settling' && (
        <div className="draw-complete-card" role="status">
          <div className="draw-complete-header">
            <span className="hud-chip chip-pine">Draw Sorted</span>
            <span className="mono-label">
              Checked {drawMetadata.sampledValidDraws} circles ·{' '}
              {drawMetadata.blockedHandovers} tricky handovers left
            </span>
          </div>
          <p className="small muted">
            Names are safely drawn! Share each person&apos;s private token below so they can unwrap their own gift box.
          </p>
        </div>
      )}
    </div>
  );
}
