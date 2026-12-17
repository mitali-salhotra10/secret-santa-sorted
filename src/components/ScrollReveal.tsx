import { useEffect, useRef, useState, type ReactNode } from 'react';
import { useMotionCapabilities } from '../client/useMotionCapabilities';

interface ScrollRevealProps {
  children: ReactNode;
  variant?: 'fade-up' | 'fade-left' | 'scale-soft' | 'mask-reveal';
  delayMs?: number;
  className?: string;
}

export function ScrollReveal({
  children,
  variant = 'fade-up',
  delayMs = 0,
  className = ''
}: ScrollRevealProps) {
  const ref = useRef<HTMLDivElement | null>(null);
  const { reducedMotion, tier } = useMotionCapabilities();
  const [visible, setVisible] = useState(
    () => reducedMotion || typeof IntersectionObserver === 'undefined'
  );

  useEffect(() => {
    if (reducedMotion || typeof IntersectionObserver === 'undefined') {
      setVisible(true);
      return;
    }
    const el = ref.current;
    if (!el) return;

    const observer = new IntersectionObserver(
      entries => {
        if (entries.some(entry => entry.isIntersecting)) {
          setVisible(true);
          observer.disconnect();
        }
      },
      { threshold: 0.1, rootMargin: '0px 0px -24px 0px' }
    );

    observer.observe(el);
    return () => observer.disconnect();
  }, [reducedMotion]);

  const effectiveVariant = tier === 'mobile' && variant === 'scale-soft' ? 'fade-up' : variant;

  return (
    <div
      ref={ref}
      className={`scroll-reveal variant-${effectiveVariant} ${visible ? 'is-visible' : ''} ${className}`.trim()}
      style={{ transitionDelay: reducedMotion ? '0ms' : `${delayMs}ms` }}
    >
      {children}
    </div>
  );
}
