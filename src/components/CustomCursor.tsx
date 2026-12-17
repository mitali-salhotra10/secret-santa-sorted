import { useEffect, useState } from 'react';
import { useMotionCapabilities } from '../client/useMotionCapabilities';

export function CustomCursor() {
  const { reducedMotion, tier } = useMotionCapabilities();
  const [pos, setPos] = useState({ x: -100, y: -100, visible: false, label: '' });

  useEffect(() => {
    if (reducedMotion || tier !== 'desktop') return;

    const onMove = (e: MouseEvent) => {
      const target = e.target as HTMLElement | null;
      const cursorHost = target?.closest?.('[data-cursor]') as HTMLElement | null;
      const label = cursorHost?.getAttribute('data-cursor') ?? '';
      setPos({ x: e.clientX, y: e.clientY, visible: true, label });
    };

    const onLeave = () => setPos(prev => ({ ...prev, visible: false }));

    window.addEventListener('mousemove', onMove, { passive: true });
    document.addEventListener('mouseleave', onLeave);
    return () => {
      window.removeEventListener('mousemove', onMove);
      document.removeEventListener('mouseleave', onLeave);
    };
  }, [reducedMotion, tier]);

  if (reducedMotion || tier !== 'desktop' || !pos.visible) return null;

  return (
    <div
      className={`custom-cursor-ring ${pos.label ? 'has-label' : ''}`}
      style={{
        transform: `translate3d(${pos.x}px, ${pos.y}px, 0) translate(-50%, -50%)`
      }}
      aria-hidden="true"
    >
      {pos.label && <span className="cursor-badge-text">{pos.label}</span>}
    </div>
  );
}
