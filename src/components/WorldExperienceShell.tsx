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

const STORY_CHAPTERS: Array<{ mode: VillageSceneMode; numeral: string; label: string }> = [
  { mode: 'village', numeral: 'I', label: 'The Village' },
  { mode: 'exchange', numeral: 'II', label: 'Deliveries' },
  { mode: 'dropout', numeral: 'III', label: 'Dropout' },
  { mode: 'repair', numeral: 'IV', label: 'Ho Ho, Fixed!' },
  { mode: 'complete', numeral: 'V', label: 'Christmas Saved' }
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
        kicker: 'Chapter I · The Royal Village',
        heading: isLive ? exchange!.name : 'Christmas Village',
        copy: isLive
          ? 'Every friend receives an illuminated cottage around the winter plaza. Manage your guest ledger in Host Atelier.'
          : 'Explore how repair-ready circles keep already-bought gifts safe when December plans change.'
      };
    case 'exchange':
      return {
        kicker: 'Chapter II · Secret Deliveries',
        heading: isLive ? 'Gifts in Motion' : 'Secret Deliveries',
        copy: isLive
          ? 'Matches remain sealed on the server. Each guest opens only their own private gift chamber.'
          : 'Our smart draw balances the circle so any single dropout disrupts the fewest possible friends.'
      };
    case 'dropout':
      return {
        kicker: 'Chapter III · The Dropout',
        heading: 'One elf just left the workshop.',
        copy: 'The departed cottage cools to winter blue and pauses its handover, while locked presents stay untouched.'
      };
    case 'repair':
      return {
        kicker: 'Chapter IV · Minimal Repair',
        heading: 'HO HO, FIXED!',
        copy: repairOutcome
          ? `One friend dropped out. Christmas isn't cancelled — Santa re-routed ${repairOutcome.changedGiversCount} giver(s) (${repairOutcome.changedGiverNames.join(', ') || 'minimally'}).`
          : "One friend dropped out. Christmas isn't cancelled."
      };
    case 'failed':
      return {
        kicker: 'Chapter IV · Repair Blocked',
        heading: 'Automatic detour blocked.',
        copy: 'Bought gifts were preserved untouched. Open Host Atelier to reset and draw a fresh circle cleanly.'
      };
    case 'complete':
      return {
        kicker: 'Chapter V · Finale',
        heading: 'Christmas is back on track.',
        copy: 'Every parcel reaches its doorstep beneath golden lanterns and winter snowfall.'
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
    <div className="story-fallback-village" role="region" aria-label="Royal Christmas Village overview">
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
                {isOut ? 'Out' : p.giftLocked ? 'Bought' : isChanged ? 'Rerouted' : 'Active'}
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
      <div className="story-world-canvas-wrap">
        {isWorldActive ? (
          <CinematicCanvasStage
            className="story-village-canvas"
            cameraPosition={tier === 'mobile' ? [0, 9.2, 16.2] : [0, 8.0, 14.2]}
            fov={tier === 'mobile' ? 48 : 40}
            fallback={fallbackVillage}
            ariaLabel="Interactive 3D Royal Christmas Village"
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
                  <span className="chapter-num">{ch.numeral}</span>
                  <span>{ch.label}</span>
                </button>
              ))}
            </div>
          )}

          <div className="story-dock-meta">
            <div className="story-dock-status-group">
              {selectedParticipant && (
                <div className="story-focus-chip">
                  <Home size={14} aria-hidden="true" />
                  <strong>{selectedParticipant.name}</strong>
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
            </div>

            <div className="story-dock-actions">
              {onOpenGiftBox && (
                <button
                  type="button"
                  className="btn-royal-evergreen-outline compact"
                  onClick={onOpenGiftBox}
                >
                  <Gift size={14} aria-hidden="true" />
                  <span>Gift Chamber</span>
                </button>
              )}
              {onOpenHost && (
                <button
                  type="button"
                  className="btn-royal-primary compact"
                  onClick={onOpenHost}
                >
                  <span>{isLive ? 'Open Host Atelier' : 'Host an Exchange'}</span>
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
