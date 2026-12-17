import { useEffect, useState } from 'react';

export type ViewportTier = 'mobile' | 'tablet' | 'desktop';

export interface MotionCapabilities {
  reducedMotion: boolean;
  tier: ViewportTier;
  isPageVisible: boolean;
}

function detectTier(width: number): ViewportTier {
  if (width < 640) return 'mobile';
  if (width < 1024) return 'tablet';
  return 'desktop';
}

export function useMotionCapabilities(): MotionCapabilities {
  const [reducedMotion, setReducedMotion] = useState<boolean>(() => {
    if (typeof window === 'undefined' || typeof window.matchMedia !== 'function') return false;
    return window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  });

  const [tier, setTier] = useState<ViewportTier>(() => {
    if (typeof window === 'undefined') return 'desktop';
    return detectTier(window.innerWidth);
  });

  const [isPageVisible, setIsPageVisible] = useState<boolean>(() => {
    if (typeof document === 'undefined') return true;
    return document.visibilityState !== 'hidden';
  });

  useEffect(() => {
    if (typeof window === 'undefined') return;

    const media = typeof window.matchMedia === 'function'
      ? window.matchMedia('(prefers-reduced-motion: reduce)')
      : null;

    const onMediaChange = () => {
      if (media) setReducedMotion(media.matches);
    };
    const onResize = () => setTier(detectTier(window.innerWidth));
    const onVisibility = () => setIsPageVisible(document.visibilityState !== 'hidden');

    media?.addEventListener?.('change', onMediaChange);
    window.addEventListener('resize', onResize, { passive: true });
    document.addEventListener('visibilitychange', onVisibility);

    return () => {
      media?.removeEventListener?.('change', onMediaChange);
      window.removeEventListener('resize', onResize);
      document.removeEventListener('visibilitychange', onVisibility);
    };
  }, []);

  return { reducedMotion, tier, isPageVisible };
}
