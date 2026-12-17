import { useEffect, useState } from 'react';
import { useMotionCapabilities } from '../client/useMotionCapabilities';
import { SantaCameo } from './SantaCameo';

interface CinematicHeroProps {
  onStartExchange: () => void;
  onExploreHow: () => void;
}

export function CinematicHero({ onStartExchange, onExploreHow }: CinematicHeroProps) {
  const { reducedMotion, tier } = useMotionCapabilities();
  const [entered, setEntered] = useState(reducedMotion);

  useEffect(() => {
    if (reducedMotion) {
      setEntered(true);
      return;
    }
    const id = requestAnimationFrame(() => setEntered(true));
    return () => cancelAnimationFrame(id);
  }, [reducedMotion]);

  return (
    <section
      className={`cinematic-hero ${entered ? 'is-entered' : ''} tier-${tier}`}
      aria-labelledby="hero-heading"
    >
      <div className="hero-media" aria-hidden="true">
        <img
          src="/images/hero-living-room.jpg"
          alt=""
          className="hero-backdrop-img"
        />
        <div className="hero-overlay" />
      </div>

      <div className="hero-inner">
        <div className="hero-content">
          <p className="hero-eyebrow mono-label">
            North Post Exchange · Repair-Ready Secret Santa
          </p>
          <h1 id="hero-heading" className="hero-title">
            Good things
            <br />
            <em>find their way.</em>
          </h1>
          <p className="hero-description">
            A cozy gift exchange engineered to keep its promises when plans change.
            We choose a repair-ready initial draw and resolve late dropouts with the
            fewest possible reassignments—protecting every gift already bought.
          </p>
          <div className="hero-actions">
            <button
              type="button"
              className="btn-primary hero-primary-cta"
              onClick={onStartExchange}
            >
              Open Exchange Workspace
            </button>
            <button
              type="button"
              className="btn-ghost-light"
              onClick={onExploreHow}
            >
              See How Repair Works
            </button>
          </div>
        </div>

        <div className="hero-aside">
          <SantaCameo />
        </div>
      </div>
    </section>
  );
}
