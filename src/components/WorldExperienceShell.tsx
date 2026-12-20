import { ArrowRight, Gift, Home, ShieldCheck, Sparkles, UserX } from 'lucide-react';
import { motion } from 'motion/react';
import { lazy, useEffect, useMemo, useState } from 'react';
import type {
  ExchangeView,
  PublicParticipantView,
  RepairOutcomeView
} from '../client/api';
import { useMotionCapabilities } from '../client/useMotionCapabilities';
import type { VillageSceneMode } from './three/ChristmasVillage3D';
import { CinematicCanvasStage } from './three/CinematicCanvasStage';

const ChristmasVillage3D = lazy(() =>
  import('./three/ChristmasVillage3D').then(m => ({ default: m.ChristmasVillage3D }))
);

const STORY_DEMO_PARTICIPANTS: PublicParticipantView[] = [
  { id: 'demo-alice', name: 'Alice', status: 'active', giftLocked: true, giftLockedAt: '2026-12-18T10:00:00Z' },
  { id: 'demo-bob', name: 'Bob', status: 'active', giftLocked: false, giftLockedAt: null },
  { id: 'demo-carol', name: 'Carol', status: 'active', giftLocked: false, giftLockedAt: null },
  { id: 'demo-david', name: 'David', status: 'active', giftLocked: true, giftLockedAt: '2026-12-18T11:00:00Z' },
  { id: 'demo-elena', name: 'Elena', status: 'active', giftLocked: false, giftLockedAt: null }
];

const STORY_CHAPTERS: Array<{ mode: VillageSceneMode; act: string; label: string }> = [
  { mode: 'village', act: 'Scene 02 · The Village', label: 'The Village' },
  { mode: 'exchange', act: 'Scene 03 · Gift Exchange', label: 'Deliveries' },
  { mode: 'dropout', act: 'Scene 04 · The Dropout', label: 'Dropout' },
  { mode: 'repair', act: 'Scene 05 · The Repair', label: 'Ho Ho, Fixed!' },
  { mode: 'complete', act: 'Scene 06 · Saved', label: 'Christmas Saved' }
];

function sceneModeFromExchange(exchange: ExchangeView | null): VillageSceneMode {
  if (!exchange) return 'village';
  switch (exchange.status) {
    case 'draft':
    case 'ready_for_draw':
      return 'village';
    case 'draw_generated':
    case 'active':
      return 'exchange';
    case 'participant_dropped_out':
      return 'dropout';
    case 'repair_completed':
      return 'repair';
    case 'repair_failed':
      return 'failed';
    case 'completed':
      return 'complete';
  }
}

function narrativeForMode(
  mode: VillageSceneMode,
  exchange: ExchangeView | null,
  repairOutcome: RepairOutcomeView | null
) {
  const isLive = Boolean(exchange && exchange.participants.length > 0);
  switch (mode) {
    case 'village':
      return {
        kicker: 'Scene 02 · The Village',
        heading: isLive ? exchange!.name : 'Christmas Village',
        copy: isLive
          ? 'Every friend receives a glowing snow-dusted cottage. Build your roster in Host Studio.'
          : 'Explore how repair-ready circles keep already-bought gifts safe when holiday plans change.'
      };
    case 'exchange':
      return {
        kicker: 'Scene 03 · Gift Exchange',
        heading: isLive ? 'Gifts in Motion' : 'Secret Deliveries',
        copy: isLive
          ? 'Matches remain encrypted on the server. Each guest opens only their own gift box.'
          : 'Our smart draw balances the circle so a future dropout disrupts the fewest possible friends.'
      };
    case 'dropout':
      return {
        kicker: 'Scene 04 · The Dropout',
        heading: 'One elf just left the workshop.',
        copy: 'The departed cottage goes dark and its handover breaks, while locked gifts stay untouchable.'
      };
    case 'repair':
      return {
        kicker: 'Scene 05 · Minimal Repair',
        heading: 'HO HO, FIXED!',
        copy: repairOutcome
          ? `One friend dropped out. Christmas isn't cancelled — Santa re-routed ${repairOutcome.changedGiversCount} giver(s) (${repairOutcome.changedGiverNames.join(', ') || 'minimally'}).`
          : "One friend dropped out. Christmas isn't cancelled."
      };
    case 'failed':
      return {
        kicker: 'Scene 05 · Repair Blocked',
        heading: 'Automatic detour blocked.',
        copy: 'Locked gifts were preserved untouched. Open Host Studio to reset and re-draw cleanly.'
      };
    case 'complete':
      return {
        kicker: 'Scene 06 · Christmas Saved',
        heading: 'Christmas is back on track.',
        copy: 'Every gift reaches its doorstep beneath winter lanterns and falling snow.'
      };
  }
}

interface WorldExperienceShellProps {
  exchange: ExchangeView | null;
  repairOutcome: RepairOutcomeView | null;
  singlePrivateDelivery?: { giverId: string; recipientId: string } | null;
  isWorldActive: boolean;
  onOpenHost?: () => void;
  onOpenGiftBox?: () => void;
}

export function WorldExperienceShell({
  exchange,
  repairOutcome,
  singlePrivateDelivery = null,
  isWorldActive,
  onOpenHost,
  onOpenGiftBox
}: WorldExperienceShellProps) {
  const { reducedMotion, tier } = useMotionCapabilities();
  const [demoMode, setDemoMode] = useState<VillageSceneMode>('village');
  const [selectedParticipantId, setSelectedParticipantId] = useState<string | null>(null);

  const isLive = Boolean(exchange && exchange.participants.length > 0);
  const effectiveMode: VillageSceneMode = isLive ? sceneModeFromExchange(exchange) : demoMode;

  const displayParticipants = useMemo<PublicParticipantView[]>(() => {
    if (isLive && exchange) return exchange.participants;
    return STORY_DEMO_PARTICIPANTS.map(p => {
      if (
        (effectiveMode === 'dropout' || effectiveMode === 'repair' || effectiveMode === 'complete') &&
        p.id === 'demo-bob'
      ) {
        return { ...p, status: 'dropped_out' };
      }
      return p;
    });
  }, [isLive, exchange, effectiveMode]);

  useEffect(() => {
    if (selectedParticipantId && displayParticipants.some(p => p.id === selectedParticipantId)) {
      return;
    }
    setSelectedParticipantId(displayParticipants[0]?.id ?? null);
  }, [displayParticipants, selectedParticipantId]);

  const selectedParticipant =
    displayParticipants.find(p => p.id === selectedParticipantId) ?? displayParticipants[0] ?? null;

  const changedGiverNames = useMemo(() => {
    if (isLive) {
      if (repairOutcome?.changedGiverNames) return repairOutcome.changedGiverNames;
      const latestRepairEvt = [...(exchange?.events ?? [])]
        .reverse()
        .find(e => e.type === 'dropout_repaired' && e.metadata?.changedGiverNames);
      return latestRepairEvt?.metadata?.changedGiverNames ?? [];
    }
    return effectiveMode === 'repair' || effectiveMode === 'complete' ? ['Alice'] : [];
  }, [isLive, repairOutcome, exchange, effectiveMode]);

  const copy = narrativeForMode(effectiveMode, exchange, repairOutcome);

  const fallbackVillage = (
    <div className="story-fallback-village" role="region" aria-label="Christmas Village overview">
      <div className="story-fallback-houses">
        {displayParticipants.map(p => {
          const isOut = p.status === 'dropped_out';
          const isChanged = changedGiverNames.some(n => n.toLowerCase() === p.name.toLowerCase());
          return (
            <button
              key={p.id}
              type="button"
              className={`story-fallback-house ${isOut ? 'is-out' : ''} ${
                p.giftLocked ? 'is-locked' : ''
              } ${isChanged ? 'is-repaired' : ''} ${
                selectedParticipant?.id === p.id ? 'is-selected' : ''
              }`}
              onClick={() => setSelectedParticipantId(p.id)}
            >
              <span className="fallback-icon-wrap" aria-hidden="true">
                {isOut ? (
                  <UserX size={18} />
                ) : p.giftLocked ? (
                  <ShieldCheck size={18} />
                ) : isChanged ? (
                  <Sparkles size={18} />
                ) : (
                  <Home size={18} />
                )}
              </span>
              <strong>{p.name}</strong>
              <span className="mono-label">
                {isOut ? 'Out' : p.giftLocked ? 'Gift Bought' : isChanged ? 'Rerouted' : 'Active'}
              </span>
            </button>
          );
        })}
      </div>
    </div>
  );

  return (
    <section
      id="story"
      className={`story-world-stage mode-${effectiveMode}`}
      aria-labelledby="village-stage-heading"
    >
      {/* Full-Viewport Interactive 3D Village Canvas */}
      <div className="story-world-canvas-wrap">
        {isWorldActive ? (
          <CinematicCanvasStage
            className="story-village-canvas"
            cameraPosition={tier === 'mobile' ? [0, 8.6, 15.2] : [0, 7.2, 12.8]}
            fov={tier === 'mobile' ? 48 : 40}
            fallback={fallbackVillage}
            ariaLabel="Interactive 3D Christmas Village"
          >
            <ChristmasVillage3D
              participants={displayParticipants}
              sceneMode={effectiveMode}
              selectedParticipantId={selectedParticipant?.id ?? null}
              onSelectParticipant={setSelectedParticipantId}
              changedGiverNames={changedGiverNames}
              singlePrivateDelivery={singlePrivateDelivery}
              reducedMotion={reducedMotion}
              isCompactViewport={tier === 'mobile'}
            />
          </CinematicCanvasStage>
        ) : (
          fallbackVillage
        )}
      </div>

      {/* Floating Open Editorial HUD (No Boxy Chrome Walls) */}
      <div className="story-world-overlay">
        <motion.header
          key={`${effectiveMode}-${copy.heading}`}
          initial={reducedMotion ? false : { opacity: 0, y: 10 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.4, ease: [0.22, 1, 0.36, 1] }}
          className="story-narrative-header"
        >
          <span className="eyebrow-gold mono-label">{copy.kicker}</span>
          <h2 id="village-stage-heading" className="story-scene-headline">
            {copy.heading}
          </h2>
          <p className="story-scene-copy">{copy.copy}</p>
        </motion.header>

        <footer className="story-bottom-dock">
          {!isLive && (
            <div className="story-chapter-rail" role="tablist" aria-label="Village story chapters">
              {STORY_CHAPTERS.map(ch => (
                <button
                  key={ch.mode}
                  type="button"
                  role="tab"
                  aria-selected={effectiveMode === ch.mode}
                  className={`world-chapter-pill story-chapter-btn ${
                    effectiveMode === ch.mode ? 'is-active' : ''
                  }`}
                  onClick={() => setDemoMode(ch.mode)}
                >
                  {ch.label}
                </button>
              ))}
            </div>
          )}

          <div className="story-dock-meta">
            {selectedParticipant && (
              <div className="story-focus-chip">
                <Home size={14} aria-hidden="true" />
                <span>{selectedParticipant.name}</span>
                <span className="story-chip-tag">
                  {selectedParticipant.status === 'dropped_out'
                    ? 'Left'
                    : selectedParticipant.giftLocked
                    ? 'Bought'
                    : 'Active'}
                </span>
              </div>
            )}

            {displayParticipants.length > 12 && (
              <div className="story-focus-chip mono-label">
                12 of {displayParticipants.length} in 3D
              </div>
            )}

            <div className="story-dock-actions">
              {onOpenGiftBox && (
                <button
                  type="button"
                  className="btn-story-secondary compact"
                  onClick={onOpenGiftBox}
                >
                  <Gift size={14} aria-hidden="true" />
                  <span>My Gift Box</span>
                </button>
              )}
              {onOpenHost && (
                <button
                  type="button"
                  className="btn-story-primary compact"
                  onClick={onOpenHost}
                >
                  <span>{isLive ? 'Open Host Studio' : 'Host a Swap'}</span>
                  <ArrowRight size={14} aria-hidden="true" />
                </button>
              )}
            </div>
          </div>
        </footer>
      </div>
    </section>
  );
}
