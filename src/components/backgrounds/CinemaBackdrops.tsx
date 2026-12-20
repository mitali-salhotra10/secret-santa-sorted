import { useEffect, useState } from 'react';
import { useMotionCapabilities } from '../../client/useMotionCapabilities';
import NeonGlyphs from './NeonGlyphs';
import ParticleRays from './ParticleRays';
import PixelSnow from './PixelSnow';

let cachedWebGL2: boolean | null = null;

function supportsWebGL2(): boolean {
  if (cachedWebGL2 !== null) return cachedWebGL2;
  if (typeof window === 'undefined' || typeof document === 'undefined') {
    cachedWebGL2 = false;
    return false;
  }
  try {
    const c = document.createElement('canvas');
    cachedWebGL2 = Boolean(c.getContext('webgl2'));
  } catch {
    cachedWebGL2 = false;
  }
  return cachedWebGL2;
}

interface BackdropProps {
  className?: string;
}

export function CinemaNeonBackdrop({ className = '' }: BackdropProps) {
  const { tier, reducedMotion, isPageVisible } = useMotionCapabilities();
  const [hasGl2, setHasGl2] = useState(() => supportsWebGL2());

  useEffect(() => {
    setHasGl2(supportsWebGL2());
  }, []);

  if (!hasGl2 || reducedMotion) {
    return <div className={`world-fallback-neon ${className}`} aria-hidden="true" />;
  }

  return (
    <NeonGlyphs
      className={`world-neonglyphs-layer ${className}`}
      colors={['#e4474e', '#29b879', '#7ed4ff', '#f0c46b', '#b81826']}
      characters="★❄✦🎁🎄*SECRET+SANTA"
      cellSize={tier === 'mobile' ? 44 : 36}
      density={tier === 'mobile' ? 0.38 : 0.56}
      speed={0.48}
      glow={1.0}
      trails={0.45}
      flicker={0.16}
      depth={0.65}
      sway={0.22}
      paused={!isPageVisible || reducedMotion}
      dpr={tier === 'mobile' ? 1 : 1.5}
      aria-hidden="true"
    />
  );
}

export function CinemaPixelSnowBackdrop({ className = '' }: BackdropProps) {
  const { tier, reducedMotion, isPageVisible } = useMotionCapabilities();
  const [hasGl2, setHasGl2] = useState(() => supportsWebGL2());

  useEffect(() => {
    setHasGl2(supportsWebGL2());
  }, []);

  if (!hasGl2 || reducedMotion) {
    return null;
  }

  return (
    <PixelSnow
      className={`world-pixelsnow-layer ${className}`}
      color="#f8fbff"
      variant="snowflake"
      density={tier === 'mobile' ? 0.24 : tier === 'tablet' ? 0.4 : 0.52}
      speed={0.58}
      wind={0.18}
      sway={0.38}
      flakeSize={tier === 'mobile' ? 0.85 : 1.05}
      pixelSize={tier === 'mobile' ? 2 : 1.5}
      brightness={0.92}
      glow={0.55}
      twinkle={0.4}
      accumulate={false}
      mouseInteraction={tier === 'desktop'}
      opacity={tier === 'mobile' ? 0.52 : 0.68}
      paused={!isPageVisible || reducedMotion}
      dpr={tier === 'mobile' ? 1 : 1.5}
      aria-hidden="true"
    />
  );
}

export function CinemaParticleRaysBackdrop({
  className = '',
  active = true,
  tint = '#f0c46b'
}: BackdropProps & { active?: boolean; tint?: string }) {
  const { tier, reducedMotion } = useMotionCapabilities();
  const [hasGl2, setHasGl2] = useState(() => supportsWebGL2());

  useEffect(() => {
    setHasGl2(supportsWebGL2());
  }, []);

  if (!hasGl2 || reducedMotion || !active) {
    return null;
  }

  return (
    <div className={`world-rays-layer ${className}`} aria-hidden="true">
      <ParticleRays
        color={tint}
        particleColor="#ffe39f"
        intensity={1.05}
        spread={1.15}
        length={0.95}
        originX={0.5}
        angle={0}
        rayCount={tier === 'mobile' ? 7 : 12}
        particleCount={tier === 'mobile' ? 30 : 72}
        particleSize={2.6}
        speed={0.48}
        sparkle={0.68}
      />
    </div>
  );
}
