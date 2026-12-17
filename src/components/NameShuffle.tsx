import { useEffect, useState } from 'react';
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

  const activeNames = participants.filter(p => p.status === 'active').map(p => p.name);
  const displayTokens = activeNames.length > 0 ? activeNames : ['Participant'];

  useEffect(() => {
    if (drawMetadata && phase === 'idle') {
      setPhase('complete');
    }
  }, [drawMetadata, phase]);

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
              className="btn-primary"
              onClick={() => void handleStartDraw()}
              disabled={phase === 'shuffling' || phase === 'settling'}
            >
              {phase === 'shuffling'
                ? 'Sampling valid draws...'
                : phase === 'settling'
                  ? 'Scoring handovers...'
                  : 'Generate Repair-Ready Draw'}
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
          <p className="mono-label">
            {phase === 'shuffling'
              ? `Sampling up to ${samples} valid matchings on server...`
              : 'Selecting lowest blocked-handover candidate...'}
          </p>
          <div className="shuffle-token-strip" aria-hidden="true">
            {displayTokens.slice(0, 5).map((name, idx) => {
              const highlighted = idx === activeIndex % Math.min(displayTokens.length, 5);
              return (
                <span
                  key={`${name}-${idx}`}
                  className={`shuffle-token-card ${highlighted ? 'is-active' : ''}`}
                >
                  {name}
                </span>
              );
            })}
          </div>
          <p className="small muted">
            Individual pairings remain private on the server and are never broadcast here.
          </p>
        </div>
      )}

      {phase === 'error' && errorMessage && (
        <div className="banner error" role="alert">
          <strong>Draw failed:</strong> {errorMessage}
        </div>
      )}

      {drawMetadata && phase !== 'shuffling' && phase !== 'settling' && (
        <div className="draw-complete-card" role="status">
          <div className="draw-complete-header">
            <span className="hud-chip chip-pine">Draw Sorted</span>
            <span className="mono-label">
              {drawMetadata.sampledValidDraws}/{drawMetadata.samplesRequested} valid draws sampled ·{' '}
              {drawMetadata.blockedHandovers} blocked direct handovers
            </span>
          </div>
          <p className="small muted">{drawMetadata.heuristicNote}</p>
        </div>
      )}
    </div>
  );
}
