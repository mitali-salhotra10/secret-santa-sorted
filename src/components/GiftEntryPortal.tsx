import { useEffect, useRef, useState } from 'react';
import { useMotionCapabilities } from '../client/useMotionCapabilities';
import { SantaCameo } from './SantaCameo';

interface GiftEntryPortalProps {
  onStartExchange: () => void;
  onOpenGiftBox: () => void;
  onExploreHow: () => void;
}

export function GiftEntryPortal({
  onStartExchange,
  onOpenGiftBox,
  onExploreHow
}: GiftEntryPortalProps) {
  const trackRef = useRef<HTMLElement | null>(null);
  const { reducedMotion, tier } = useMotionCapabilities();
  const [progress, setProgress] = useState(0);
  const [entered, setEntered] = useState(reducedMotion);

  useEffect(() => {
    if (reducedMotion) {
      setEntered(true);
      setProgress(0);
      return;
    }

    const rafEnter = requestAnimationFrame(() => setEntered(true));

    const updateScroll = () => {
      const el = trackRef.current;
      if (!el) return;
      const rect = el.getBoundingClientRect();
      const totalScrollable = Math.max(el.offsetHeight - window.innerHeight, 1);
      const scrolled = Math.min(Math.max(-rect.top, 0), totalScrollable);
      setProgress(scrolled / totalScrollable);
    };

    updateScroll();
    window.addEventListener('scroll', updateScroll, { passive: true });
    window.addEventListener('resize', updateScroll, { passive: true });
    return () => {
      cancelAnimationFrame(rafEnter);
      window.removeEventListener('scroll', updateScroll);
      window.removeEventListener('resize', updateScroll);
    };
  }, [reducedMotion]);

  // Derived scroll choreography (safe under reduced motion -> progress = 0)
  const portalScale = 1 + progress * (tier === 'mobile' ? 0.22 : 0.45);
  const curtainShift = Math.min(progress * 140, 108);
  const glowOpacity = 0.35 + Math.min(progress * 0.9, 0.65);
  const mascotOrbitX = progress * (tier === 'mobile' ? 34 : 110);
  const mascotOrbitY = -Math.sin(progress * Math.PI) * (tier === 'mobile' ? 16 : 42);
  const hintFade = Math.max(1 - progress * 4, 0);

  return (
    <section
      ref={trackRef}
      className={`gift-portal-track tier-${tier} ${entered ? 'is-entered' : ''} ${
        reducedMotion ? 'is-static' : ''
      }`}
      aria-labelledby="portal-heading"
    >
      <div className="gift-portal-sticky">
        {/* Hand-stitched pine corner drapes */}
        <div className="felt-drape drape-left" aria-hidden="true" />
        <div className="felt-drape drape-right" aria-hidden="true" />

        {/* Golden radial magic inside the gift box */}
        <div
          className="gift-portal-glow"
          style={{ opacity: glowOpacity, transform: `scale(${0.85 + progress * 0.75})` }}
          aria-hidden="true"
        />

        {/* Split ribbon curtains that part as you scroll into the gift */}
        <div
          className="portal-ribbon-curtain curtain-left"
          style={{ transform: `translate3d(-${curtainShift}%, 0, 0)` }}
          aria-hidden="true"
        />
        <div
          className="portal-ribbon-curtain curtain-right"
          style={{ transform: `translate3d(${curtainShift}%, 0, 0)` }}
          aria-hidden="true"
        />

        <div className="portal-stage-inner">
          {/* Animated Cartoon Characters flanking the Gift Box */}
          <div
            className="portal-mascot mascot-reindeer"
            style={{
              transform: `translate3d(-${mascotOrbitX}px, ${mascotOrbitY}px, 0) rotate(${
                -4 - progress * 10
              }deg)`
            }}
            aria-hidden="true"
          >
            <img src="/images/reindeer.webp" alt="" width={200} height={316} />
          </div>

          <div
            className="portal-mascot mascot-gingerbread"
            style={{
              transform: `translate3d(${mascotOrbitX}px, ${mascotOrbitY}px, 0) rotate(${
                5 + progress * 12
              }deg)`
            }}
            aria-hidden="true"
          >
            <img src="/images/gingerbread.webp" alt="" width={190} height={246} />
          </div>

          {/* Centerpiece Cartoon Gift Box you zoom into */}
          <div className="portal-center-column">
            <div
              className="portal-gift-zoom"
              style={{ transform: `scale(${portalScale})` }}
              data-cursor="SCROLL"
            >
              <img
                src="/images/gift-box.webp"
                alt="Festive red Christmas gift box with golden bow and holly"
                className="portal-gift-img"
                width={260}
                height={286}
              />
            </div>

            <div className="portal-copy-card">
              <p className="portal-eyebrow mono-label">
                Retro Holiday Exchange · Smart Dropout Fix
              </p>
              <h1 id="portal-heading" className="portal-title">
                Secret Santa,
                <br />
                <em>Sorted.</em>
              </h1>
              <p className="portal-subtitle">
                Pick names with friends in seconds. If someone drops out later, we fix
                just the broken link—so everyone else&apos;s gift stays safe!
              </p>
              <div className="portal-actions">
                <button
                  type="button"
                  className="btn-stitched-green portal-primary-cta"
                  data-cursor="HOST"
                  onClick={onStartExchange}
                >
                  🎄 Host an Exchange
                </button>
                <button
                  type="button"
                  className="btn-stitched-cream"
                  data-cursor="OPEN"
                  onClick={onOpenGiftBox}
                >
                  🎁 Open My Gift Box
                </button>
                <button
                  type="button"
                  className="btn-link-cream"
                  onClick={onExploreHow}
                >
                  How does it work? ↓
                </button>
              </div>
            </div>

            <div
              className="scroll-inside-cue"
              style={{ opacity: hintFade }}
              aria-hidden="true"
            >
              <span className="cue-ring">↓</span>
              <span>Scroll down to step inside the gift</span>
            </div>
          </div>

          <div className="portal-cameo-corner">
            <SantaCameo />
          </div>
        </div>
      </div>
    </section>
  );
}
