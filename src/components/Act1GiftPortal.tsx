import { ArrowDown, ArrowRight, Gift, Sparkles } from 'lucide-react';
import { AnimatePresence, motion } from 'motion/react';
import { lazy, useEffect, useState } from 'react';
import { playHolidayChime } from '../client/soundEffects';
import { useMotionCapabilities } from '../client/useMotionCapabilities';
import BlurText from './reactbits/BlurText';
import Magnet from './reactbits/Magnet';
import { CinematicCanvasStage, supportsWebGL } from './three/CinematicCanvasStage';

const UnwrapPortal3D = lazy(() =>
  import('./three/UnwrapPortal3D').then(m => ({ default: m.UnwrapPortal3D }))
);

interface Act1GiftPortalProps {
  soundEnabled: boolean;
  onEnterWorld: (targetTab?: 'story' | 'organizer' | 'participant') => void;
}

export function Act1GiftPortal({ soundEnabled, onEnterWorld }: Act1GiftPortalProps) {
  const { reducedMotion, tier } = useMotionCapabilities();
  const [unwrapProgress, setUnwrapProgress] = useState(0);
  const [isUnwrapping, setIsUnwrapping] = useState(false);

  useEffect(() => {
    if (supportsWebGL()) {
      void import('./three/CinematicAssetRegistry').then(m => {
        m.preloadPortalAssets();
        m.preloadVillageAssets();
      });
    }
  }, []);

  useEffect(() => {
    if (isUnwrapping || reducedMotion) return;

    const handleWheel = (event: WheelEvent) => {
      if (window.scrollY > 40) return;
      if (event.deltaY <= 0) {
        setUnwrapProgress(prev => Math.max(0, prev - 0.14));
        return;
      }
      setUnwrapProgress(prev => {
        const next = Math.min(1, prev + 0.18);
        if (next >= 0.85) {
          setIsUnwrapping(true);
          playHolidayChime('unwrap', soundEnabled);
        }
        return next;
      });
    };

    window.addEventListener('wheel', handleWheel, { passive: true });
    return () => window.removeEventListener('wheel', handleWheel);
  }, [isUnwrapping, reducedMotion, soundEnabled]);

  useEffect(() => {
    if (!isUnwrapping) return;
    const timer = window.setTimeout(
      () => onEnterWorld('story'),
      reducedMotion ? 120 : 1100
    );
    return () => window.clearTimeout(timer);
  }, [isUnwrapping, onEnterWorld, reducedMotion]);

  function startUnwrap(destination: 'story' | 'organizer' | 'participant' = 'story') {
    playHolidayChime('unwrap', soundEnabled);
    if (reducedMotion || destination !== 'story') {
      onEnterWorld(destination);
      return;
    }
    setUnwrapProgress(1);
    setIsUnwrapping(true);
  }

  const fallbackGiftHero = (
    <button
      type="button"
      className="portal-fallback-centerpiece"
      onClick={() => startUnwrap('story')}
      aria-label="Open wrapped Secret Santa gift box"
    >
      <img
        src="/images/gift-box.webp"
        alt="Crimson and gold wrapped Christmas gift box"
        width={260}
        height={286}
      />
    </button>
  );

  return (
    <section
      id="portal"
      className={`hero-stage portal-stage-hero ${isUnwrapping ? 'is-diving' : ''} tier-${tier}`}
      aria-labelledby="portal-heading"
    >
      {/* Full-Viewport Cranberry-Pine-Midnight Studio Atmosphere */}
      <div className="hero-atmosphere portal-aurora-bg" aria-hidden="true" />

      {/* Unclipped Central 3D Gift Stage Occupying Generous Viewport */}
      <div className="hero-canvas-backdrop">
        <CinematicCanvasStage
          className="hero-canvas-full"
          cameraPosition={[0, tier === 'mobile' ? 1.45 : 1.4, tier === 'mobile' ? 4.4 : 3.9]}
          fov={tier === 'mobile' ? 45 : 38}
          fallback={fallbackGiftHero}
          ariaLabel="Interactive 3D Christmas gift box"
        >
          <UnwrapPortal3D
            unwrapProgress={unwrapProgress}
            unwrapping={isUnwrapping}
            onTriggerUnwrap={() => startUnwrap('story')}
            reducedMotion={reducedMotion}
            isCompact={tier === 'mobile'}
          />
        </CinematicCanvasStage>
      </div>

      {/* Editorial Narrative Composition Above & Below Central Gift */}
      <div className="hero-editorial-shell portal-overlay-content">
        <motion.header
          className="hero-header-copy portal-hero-copy"
          initial={reducedMotion ? false : { opacity: 0, y: -12 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.65, ease: [0.22, 1, 0.36, 1] }}
        >
          <span className="eyebrow-gold mono-label">
            Secret Santa, Sorted · Repair-Ready Gift Exchange
          </span>
          <h1 id="portal-heading" className="hero-display-headline portal-headline">
            {reducedMotion ? (
              <>
                Make Christmas <em>gifting</em> unforgettable.
              </>
            ) : (
              <>
                <BlurText
                  text="Make Christmas"
                  animateBy="words"
                  delay={60}
                  direction="bottom"
                  blur={8}
                  distance={18}
                  trigger="load"
                />{' '}
                <em>gifting</em>{' '}
                <BlurText
                  text="unforgettable."
                  animateBy="words"
                  delay={130}
                  direction="bottom"
                  blur={8}
                  distance={18}
                  trigger="load"
                />
              </>
            )}
          </h1>
          <p className="hero-supporting-copy portal-lead">
            Create your gift exchange. Let everyone find their surprise. And if someone drops out, we&apos;ve got Christmas covered.
          </p>
        </motion.header>

        <AnimatePresence>
          {!isUnwrapping && (
            <motion.footer
              className="hero-bottom-bar portal-bottom-actions"
              initial={reducedMotion ? false : { opacity: 0, y: 16 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: 16 }}
              transition={{ duration: 0.45 }}
            >
              <div className="hero-cta-pair portal-btn-row">
                <Magnet padding={40} disabled={reducedMotion || tier === 'mobile'} magnetStrength={3.5}>
                  <button
                    type="button"
                    className="btn-story-primary portal-primary-cta"
                    onClick={() => startUnwrap('story')}
                  >
                    <Gift size={17} aria-hidden="true" />
                    <span>Enter the Village</span>
                  </button>
                </Magnet>

                <button
                  type="button"
                  className="btn-story-secondary"
                  onClick={() => onEnterWorld('organizer')}
                >
                  <Sparkles size={16} aria-hidden="true" />
                  <span>Host a Swap</span>
                </button>

                <button
                  type="button"
                  className="btn-story-text"
                  onClick={() => onEnterWorld('participant')}
                >
                  <span>Already have a key? Open My Gift Box</span>
                  <ArrowRight size={14} aria-hidden="true" />
                </button>
              </div>

              <button
                type="button"
                className="hero-scroll-cue"
                onClick={() => startUnwrap('story')}
              >
                <span className="cue-ring" aria-hidden="true">
                  <ArrowDown size={14} />
                </span>
                <span className="mono-label">
                  {unwrapProgress > 0.08 ? 'Unwrapping Ribbon' : 'Scroll or Click Gift'}
                </span>
              </button>
            </motion.footer>
          )}
        </AnimatePresence>
      </div>
    </section>
  );
}
