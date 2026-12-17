import { useEffect, useState } from 'react';
import type { PublicParticipantView, RepairOutcomeView } from '../client/api';
import { useMotionCapabilities } from '../client/useMotionCapabilities';

type IllustrativeScenario = 'repair-ready' | 'conventional';

interface IllustrativeProps {
  mode: 'illustrative';
}

interface OutcomeProps {
  mode: 'outcome';
  outcome: RepairOutcomeView;
  participants: PublicParticipantView[];
}

type RepairAnimationProps = IllustrativeProps | OutcomeProps;

export function RepairAnimation(props: RepairAnimationProps) {
  if (props.mode === 'illustrative') {
    return <IllustrativeRepairWalkthrough />;
  }
  return <LiveOutcomeRepairDiagram outcome={props.outcome} participants={props.participants} />;
}

function IllustrativeRepairWalkthrough() {
  const { reducedMotion, tier } = useMotionCapabilities();
  const [scenario, setScenario] = useState<IllustrativeScenario>('repair-ready');
  const [step, setStep] = useState<number>(reducedMotion ? 3 : 0);
  const [playing, setPlaying] = useState(false);

  useEffect(() => {
    if (!playing || reducedMotion) return;
    const timers: ReturnType<typeof setTimeout>[] = [];
    const interval = tier === 'mobile' ? 550 : 750;
    timers.push(setTimeout(() => setStep(1), interval));
    timers.push(setTimeout(() => setStep(2), interval * 2));
    timers.push(
      setTimeout(() => {
        setStep(3);
        setPlaying(false);
      }, interval * 3)
    );
    return () => timers.forEach(clearTimeout);
  }, [playing, reducedMotion, tier]);

  function startSimulation(nextScenario: IllustrativeScenario) {
    setScenario(nextScenario);
    if (reducedMotion) {
      setStep(3);
      setPlaying(false);
      return;
    }
    setStep(0);
    setPlaying(true);
  }

  const stepDescriptions: Record<number, string> = {
    0:
      scenario === 'repair-ready'
        ? 'Start: Alice gives to Bob, Bob gives to Carol, Carol gives to Dan, and Dan gives to Alice.'
        : 'Old random draw: Alice and Bob got each other! Carol and Dan got each other too.',
    1: 'Oh no — Bob has to drop out of the party!',
    2:
      scenario === 'repair-ready'
        ? 'Alice now has nobody to buy for. Carol and Dan already bought their gifts!'
        : 'Alice cannot buy for herself! So Carol or Dan has to switch—even if they already bought a gift.',
    3:
      scenario === 'repair-ready'
        ? 'Fixed in 1 step! Alice simply buys for Carol. Carol and Dan keep their gifts untouched!'
        : '2 people had to switch (Alice and Carol)—and if Carol locked her gift, the swap gets stuck!'
  };

  return (
    <div className={`repair-diagram-card ${reducedMotion ? 'is-static' : ''}`}>
      <div className="repair-card-header">
        <div>
          <span className="mono-label">Example Story · Watch How A Dropout Gets Fixed</span>
          <h3>Why our smart draw saves the party</h3>
        </div>
        <div className="btn-group">
          <button
            type="button"
            className={scenario === 'repair-ready' ? 'btn-stitched-green' : 'btn-stitched-cream'}
            onClick={() => startSimulation('repair-ready')}
          >
            ✨ Try Our Smart Draw (1 fix)
          </button>
          <button
            type="button"
            className={scenario === 'conventional' ? 'btn-stitched-red' : 'btn-stitched-cream'}
            onClick={() => startSimulation('conventional')}
          >
            🎲 Try Old Random Draw (gets messy)
          </button>
        </div>
      </div>

      <div className="repair-step-pills" aria-label="Animation steps">
        {['1. Start', '2. Bob Leaves', '3. Check Locks', '4. Fixed!'].map((label, idx) => (
          <button
            key={label}
            type="button"
            className={`step-pill ${step === idx ? 'is-active' : step > idx ? 'is-done' : ''}`}
            onClick={() => {
              setPlaying(false);
              setStep(idx);
            }}
          >
            {label}
          </button>
        ))}
      </div>

      <svg
        viewBox="0 0 560 220"
        className="repair-svg"
        role="img"
        aria-label={stepDescriptions[step]}
      >
        <defs>
          <marker id="arrow-pine" viewBox="0 0 10 10" refX="8" refY="5" markerWidth="6" markerHeight="6" orient="auto-start-reverse">
            <path d="M 0 1 L 10 5 L 0 9 z" fill="#2c5b41" />
          </marker>
          <marker id="arrow-gold" viewBox="0 0 10 10" refX="8" refY="5" markerWidth="6" markerHeight="6" orient="auto-start-reverse">
            <path d="M 0 1 L 10 5 L 0 9 z" fill="#e0ac4b" />
          </marker>
          <marker id="arrow-bright" viewBox="0 0 10 10" refX="8" refY="5" markerWidth="6" markerHeight="6" orient="auto-start-reverse">
            <path d="M 0 1 L 10 5 L 0 9 z" fill="#2d7a4d" />
          </marker>
        </defs>

        {scenario === 'repair-ready' ? (
          <>
            <line
              x1="120" y1="60" x2="245" y2="60"
              className={`edge ${step >= 1 ? 'edge-faded' : 'edge-pine'}`}
              markerEnd="url(#arrow-pine)"
            />
            <line
              x1="315" y1="60" x2="425" y2="60"
              className={`edge ${step >= 1 ? 'edge-faded' : 'edge-pine'}`}
              markerEnd="url(#arrow-pine)"
            />
            <line
              x1="460" y1="90" x2="460" y2="145"
              className="edge edge-pine"
              markerEnd="url(#arrow-pine)"
            />
            <line
              x1="415" y1="172" x2="135" y2="172"
              className="edge edge-pine"
              markerEnd="url(#arrow-pine)"
            />
            {step >= 2 && (
              <path
                d="M 110 42 Q 280 8 442 42"
                fill="none"
                className={`edge ${step === 2 ? 'edge-gold edge-animated' : 'edge-bright'}`}
                markerEnd={step === 2 ? 'url(#arrow-gold)' : 'url(#arrow-bright)'}
              />
            )}
          </>
        ) : (
          <>
            <path
              d="M 122 50 L 244 50"
              className={`edge ${step >= 1 ? 'edge-faded' : 'edge-pine'}`}
              markerEnd="url(#arrow-pine)"
            />
            <path
              d="M 244 72 L 122 72"
              className={`edge ${step >= 1 ? 'edge-faded' : 'edge-pine'}`}
              markerEnd="url(#arrow-pine)"
            />
            <path
              d="M 448 90 L 448 145"
              className={`edge ${step >= 3 ? 'edge-faded' : 'edge-pine'}`}
              markerEnd="url(#arrow-pine)"
            />
            <path
              d="M 472 145 L 472 90"
              className="edge edge-pine"
              markerEnd="url(#arrow-pine)"
            />
            {step >= 2 && (
              <>
                <line
                  x1="120" y1="80" x2="415" y2="165"
                  className={`edge ${step === 2 ? 'edge-gold edge-animated' : 'edge-gold'}`}
                  markerEnd="url(#arrow-gold)"
                />
                {step >= 3 && (
                  <path
                    d="M 425 56 Q 260 18 125 56"
                    fill="none"
                    className="edge edge-gold"
                    markerEnd="url(#arrow-gold)"
                  />
                )}
              </>
            )}
          </>
        )}

        <g transform="translate(80, 60)">
          <rect x="-46" y="-22" width="92" height="44" rx="10" className={`node-box ${step >= 2 ? 'node-affected' : 'node-pine'}`} />
          <text textAnchor="middle" y="4" className="node-label">Alice</text>
          {step >= 2 && <text textAnchor="middle" y="34" className="node-sub">Needs new match</text>}
        </g>

        <g transform="translate(280, 60)" className={step >= 1 ? 'node-removed' : ''}>
          <rect x="-42" y="-22" width="84" height="44" rx="10" className="node-box node-neutral" />
          <text textAnchor="middle" y="4" className="node-label">Bob</text>
          <text textAnchor="middle" y="34" className="node-sub">{step >= 1 ? 'Dropped out' : 'Friend'}</text>
        </g>

        <g transform="translate(460, 60)">
          <rect
            x="-46"
            y="-22"
            width="92"
            height="44"
            rx="10"
            className={`node-box ${
              scenario === 'repair-ready' && step >= 3
                ? 'node-bright'
                : scenario === 'conventional' && step >= 3
                  ? 'node-affected'
                  : 'node-pine'
            }`}
          />
          <text textAnchor="middle" y="4" className="node-label">Carol</text>
          <text textAnchor="middle" y="34" className="node-sub">
            {scenario === 'repair-ready' ? 'Locked · Safe!' : step >= 3 ? 'Had to switch!' : 'Locked'}
          </text>
        </g>

        <g transform="translate(460, 172)">
          <rect x="-46" y="-22" width="92" height="44" rx="10" className="node-box node-pine" />
          <text textAnchor="middle" y="4" className="node-label">Dan</text>
          <text textAnchor="middle" y="34" className="node-sub">Locked · Safe!</text>
        </g>
      </svg>

      <div
        className={`repair-caption ${step === 3 && scenario === 'repair-ready' ? 'is-success' : ''}`}
        role="status"
      >
        {stepDescriptions[step]}
      </div>
    </div>
  );
}

function LiveOutcomeRepairDiagram({
  outcome,
  participants
}: {
  outcome: RepairOutcomeView;
  participants: PublicParticipantView[];
}) {
  const { reducedMotion } = useMotionCapabilities();
  const [stage, setStage] = useState(reducedMotion ? 2 : 0);

  useEffect(() => {
    if (reducedMotion) {
      setStage(2);
      return;
    }
    setStage(0);
    const t1 = setTimeout(() => setStage(1), 420);
    const t2 = setTimeout(() => setStage(2), 950);
    return () => {
      clearTimeout(t1);
      clearTimeout(t2);
    };
  }, [outcome, reducedMotion]);

  const preservedLocked = participants.filter(
    p =>
      p.status === 'active' &&
      p.giftLocked &&
      !outcome.changedGiverNames.includes(p.name)
  );

  return (
    <div
      className={`live-repair-diagram ${outcome.success ? 'is-success' : 'is-failure'} ${
        reducedMotion ? 'is-static' : ''
      }`}
      role="status"
      aria-live="polite"
    >
      <div className="live-repair-header">
        <span className={`hud-chip ${outcome.success ? 'chip-pine' : 'chip-crimson'}`}>
          {outcome.success ? 'Repair Completed' : 'Repair Failed'}
        </span>
        <span className="mono-label">
          {outcome.success
            ? `${outcome.changedGiversCount} giver(s) reassigned`
            : 'No changes made — existing gifts stayed intact'}
        </span>
      </div>

      <div className="live-repair-flow">
        <div className={`repair-actor-pill actor-dropout ${stage >= 1 ? 'is-dimmed' : ''}`}>
          <span className="mono-label">Left the Swap</span>
          <strong>{outcome.dropoutName}</strong>
        </div>

        <span className="repair-flow-arrow" aria-hidden="true">→</span>

        {outcome.success ? (
          <div className={`repair-actor-pill actor-reassigned ${stage >= 2 ? 'is-resolved' : ''}`}>
            <span className="mono-label">Got a New Match</span>
            <strong>{outcome.changedGiverNames.join(', ')}</strong>
            <span className="small muted">Their new recipient stays secret</span>
          </div>
        ) : (
          <div className="repair-actor-pill actor-failed">
            <span className="mono-label">Could Not Fix</span>
            <strong>No valid repair path</strong>
            <span className="small">{outcome.reason}</span>
          </div>
        )}

        <div className="repair-actor-pill actor-preserved">
          <span className="mono-label">Locked &amp; Untouched</span>
          <strong>
            {preservedLocked.length > 0
              ? preservedLocked.map(p => p.name).join(', ')
              : '0 other locked gifts'}
          </strong>
        </div>
      </div>
    </div>
  );
}
