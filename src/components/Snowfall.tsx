import { useEffect, useRef } from 'react';
import { useMotionCapabilities } from '../client/useMotionCapabilities';

interface Flake {
  x: number;
  y: number;
  radius: number;
  speedY: number;
  driftAmp: number;
  driftFreq: number;
  phase: number;
  alpha: number;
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

    const count = tier === 'desktop' ? 28 : tier === 'tablet' ? 14 : 6;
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

    const flakes: Flake[] = Array.from({ length: count }, () => ({
      x: Math.random() * width,
      y: Math.random() * height,
      radius: 1.1 + Math.random() * 2.1,
      speedY: 14 + Math.random() * 20,
      driftAmp: 8 + Math.random() * 14,
      driftFreq: 0.35 + Math.random() * 0.45,
      phase: Math.random() * Math.PI * 2,
      alpha: 0.18 + Math.random() * 0.28
    }));

    let rafId = 0;
    let lastTime = performance.now();

    const frame = (now: number) => {
      const dt = Math.min((now - lastTime) / 1000, 0.05);
      lastTime = now;
      const t = now / 1000;

      ctx.clearRect(0, 0, width, height);

      for (const f of flakes) {
        f.y += f.speedY * dt;
        const x = f.x + Math.sin(t * f.driftFreq + f.phase) * f.driftAmp;
        if (f.y > height + 8) {
          f.y = -8;
          f.x = Math.random() * width;
        }

        ctx.beginPath();
        ctx.arc(x, f.y, f.radius, 0, Math.PI * 2);
        // Subtle warm-tinted snow particle visible on both dark hero and light parchment
        ctx.fillStyle = `rgba(235, 224, 206, ${f.alpha})`;
        ctx.fill();
      }

      rafId = requestAnimationFrame(frame);
    };

    window.addEventListener('resize', resize, { passive: true });
    rafId = requestAnimationFrame(frame);

    return () => {
      cancelAnimationFrame(rafId);
      window.removeEventListener('resize', resize);
    };
  }, [reducedMotion, tier, isPageVisible]);

  if (reducedMotion) return null;

  return (
    <canvas
      ref={canvasRef}
      className="snowfall-layer"
      aria-hidden="true"
    />
  );
}
