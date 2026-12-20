import { useEffect, useRef } from 'react';
import { useMotionCapabilities } from '../client/useMotionCapabilities';

interface Flake {
  x: number;
  y: number;
  r: number;
  vy: number;
  amp: number;
  freq: number;
  phase: number;
  alpha: number;
  gold: boolean;
}

export function Snowfall() {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const { reducedMotion, tier, isPageVisible } = useMotionCapabilities();

  useEffect(() => {
    if (reducedMotion || !isPageVisible) return;
    const canvas = canvasRef.current;
    if (!canvas || typeof canvas.getContext !== 'function') return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    const count = tier === 'desktop' ? 42 : tier === 'tablet' ? 22 : 12;
    let width = window.innerWidth;
    let height = window.innerHeight;
    const dpr = Math.min(window.devicePixelRatio || 1, 1.5);

    const resize = () => {
      width = window.innerWidth;
      height = window.innerHeight;
      canvas.width = Math.floor(width * dpr);
      canvas.height = Math.floor(height * dpr);
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    };
    resize();

    const flakes: Flake[] = Array.from({ length: count }, (_, idx) => ({
      x: Math.random() * width,
      y: Math.random() * height,
      r: 1.3 + Math.random() * 2.4,
      vy: 14 + Math.random() * 20,
      amp: 8 + Math.random() * 14,
      freq: 0.35 + Math.random() * 0.4,
      phase: Math.random() * Math.PI * 2,
      alpha: 0.25 + Math.random() * 0.42,
      gold: idx % 5 === 0
    }));

    let raf = 0;
    let prev = performance.now();

    const tick = (now: number) => {
      const dt = Math.min((now - prev) / 1000, 0.05);
      prev = now;
      const t = now / 1000;

      ctx.clearRect(0, 0, width, height);
      for (const f of flakes) {
        f.y += f.vy * dt;
        const x = f.x + Math.sin(t * f.freq + f.phase) * f.amp;
        if (f.y > height + 8) {
          f.y = -8;
          f.x = Math.random() * width;
        }
        ctx.beginPath();
        ctx.arc(x, f.y, f.r, 0, Math.PI * 2);
        ctx.fillStyle = f.gold
          ? `rgba(240, 196, 107, ${f.alpha})`
          : `rgba(248, 251, 255, ${f.alpha})`;
        ctx.fill();
      }
      raf = requestAnimationFrame(tick);
    };

    window.addEventListener('resize', resize, { passive: true });
    raf = requestAnimationFrame(tick);

    return () => {
      cancelAnimationFrame(raf);
      window.removeEventListener('resize', resize);
    };
  }, [reducedMotion, tier, isPageVisible]);

  if (reducedMotion) return null;

  return <canvas ref={canvasRef} className="snowfall-layer" aria-hidden="true" />;
}
