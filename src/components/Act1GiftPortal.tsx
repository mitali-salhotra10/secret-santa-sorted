import { ArrowDown, ArrowRight, Gift, KeyRound, Sparkles } from 'lucide-react';
import { AnimatePresence, motion } from 'motion/react';
import { lazy, useEffect, useState } from 'react';
import { playHolidayChime } from '../client/soundEffects';
import { useMotionCapabilities } from '../client/useMotionCapabilities';
import Magnet from './reactbits/Magnet';
import { CinematicCanvasStage, supportsWebGL } from './three/CinematicCanvasStage';

const UnwrapPortal3D = lazy(() =>
  import('./three/UnwrapPortal3D').then(m => ({ default: m.UnwrapPortal3D }))
);

interface Act1GiftPortalProps {
  soundEnabled: boolean;
  onEnterWorld: (targetTab?: 'story' | 'organizer' | 'participant') => void;
}

const COURTYARD_CALLOUTS = [
  {
    code: '01°',
    title: 'Protect Bought Gifts',
    detail: 'Locked presents stay intact even when plans change.'
  },
  {
    code: '02°',
    title: 'Minimum-Change Repair',
    detail: 'One dropout rewires only the fewest possible givers.'
  },
  {
    code: '03°',
    title: 'Sealed Privacy',
    detail: 'Private gift chambers ensure only you see your recipient.'
  }
];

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
      reducedMotion ? 120 : 1050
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

  const fallbackConservatory = (
    <button
      type="button"
      className="portal-fallback-centerpiece"
      onClick={() => startUnwrap('story')}
      aria-label="Enter the Royal Christmas Village"
    >
      <div className="fallback-medallion-frame">
        <img
          src="/images/gift-box.webp"
          alt="Royal crimson and gold Christmas parcel"
          width={210}
          height={231}
        />
        <span className="fallback-caption">Enter Winter Conservatory</span>
      </div>
    </button>
  );

  return (
    <section
      id="portal"
      className={`hero-stage portal-stage-hero ${isUnwrapping ? 'is-diving' : ''} tier-${tier}`}
      aria-labelledby="portal-heading"
    >
      {/* Royal Festive Red & Evergreen Dusk Atmosphere */}
      <div className="hero-atmosphere" aria-hidden="true" />
      <div className="hero-halo-glow" aria-hidden="true" />

      {/* Unified Vertical Centered Editorial Shell */}
      <div className="hero-editorial-shell">
        <motion.header
          className="hero-header-copy"
          initial={reducedMotion ? false : { opacity: 0, y: -10 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.65, ease: [0.22, 1, 0.36, 1] }}
        >
          <span className="eyebrow-gold mono-label">
            Royal Christmas Exchange · Repair-Ready Draw
          </span>
          <h1 id="portal-heading" className="hero-display-headline">
            Make Christmas
            <br />
            <em>gifting</em> unforgettable.
          </h1>
          <p className="hero-supporting-copy">
            Host an effortless gift exchange where everyone opens a sealed surprise — and if someone drops out, Christmas stays intact without spoiling bought presents.
          </p>
        </motion.header>

        {/* Dedicated Middle Showcase Slot (Never Collides With Headline or CTAs) */}
        <div className="hero-center-showcase">
          <CinematicCanvasStage
            className="hero-canvas-full"
            cameraPosition={[0, tier === 'mobile' ? 2.65 : 2.5, tier === 'mobile' ? 8.3 : 7.35]}
            fov={tier === 'mobile' ? 46 : 38}
            fallback={fallbackConservatory}
            ariaLabel="Interactive 3D Royal Winter Conservatory Diorama"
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

        {/* Symmetrical Centered Guarantee Strip */}
        <aside className="hero-callout-orbit" aria-label="Key guarantees">
          {COURTYARD_CALLOUTS.map((item, idx) => (
            <div key={item.code} className={`hero-callout-pin pin-${idx + 1}`}>
              <span className="pin-code mono-label">{item.code}</span>
              <strong className="pin-title">{item.title}</strong>
              <span className="pin-detail">{item.detail}</span>
            </div>
          ))}
        </aside>

        <AnimatePresence>
          {!isUnwrapping && (
            <motion.footer
              className="hero-bottom-bar"
              initial={reducedMotion ? false : { opacity: 0, y: 12 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: 12 }}
              transition={{ duration: 0.45 }}
            >
              <div className="hero-cta-pair">
                <Magnet padding={34} disabled={reducedMotion || tier === 'mobile'} magnetStrength={3}>
                  <button
                    type="button"
                    className="btn-royal-primary portal-primary-cta"
                    onClick={() => startUnwrap('story')}
                  >
                    <Gift size={16} aria-hidden="true" />
                    <span>Enter the Village</span>
                  </button>
                </Magnet>

                <button
                  type="button"
                  className="btn-royal-evergreen-outline"
                  onClick={() => onEnterWorld('organizer')}
                >
                  <Sparkles size={15} aria-hidden="true" />
                  <span>Host Atelier</span>
                </button>

                <button
                  type="button"
                  className="btn-royal-outline-light"
                  onClick={() => onEnterWorld('participant')}
                >
                  <KeyRound size={14} aria-hidden="true" />
                  <span>Open Gift Chamber</span>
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
                  {unwrapProgress > 0.08 ? 'Entering Village' : 'Scroll or Click Diorama'}
                </span>
              </button>
            </motion.footer>
          )}
        </AnimatePresence>
      </div>
    </section>
  );
}
