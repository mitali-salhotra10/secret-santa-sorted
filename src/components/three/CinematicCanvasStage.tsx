import {
  Component,
  lazy,
  Suspense,
  useEffect,
  useRef,
  useState,
  type ErrorInfo,
  type ReactNode
} from 'react';
import { useMotionCapabilities } from '../../client/useMotionCapabilities';

const ThreeStageCanvas = lazy(() =>
  import('./ThreeStageCanvas').then(m => ({ default: m.ThreeStageCanvas }))
);

let cachedWebGLSupported: boolean | null = null;

export function supportsWebGL(): boolean {
  if (cachedWebGLSupported !== null) return cachedWebGLSupported;
  if (typeof window === 'undefined' || typeof document === 'undefined') {
    cachedWebGLSupported = false;
    return false;
  }
  try {
    const probe = document.createElement('canvas');
    const gl =
      probe.getContext('webgl2', { failIfMajorPerformanceCaveat: false }) ??
      probe.getContext('webgl', { failIfMajorPerformanceCaveat: false }) ??
      probe.getContext('experimental-webgl', { failIfMajorPerformanceCaveat: false });
    cachedWebGLSupported = Boolean(gl);
  } catch {
    cachedWebGLSupported = false;
  }
  return cachedWebGLSupported;
}

interface ErrorBoundaryProps {
  fallback: ReactNode;
  children: ReactNode;
}

interface ErrorBoundaryState {
  hasError: boolean;
}

class ThreeStageBoundary extends Component<ErrorBoundaryProps, ErrorBoundaryState> {
  state: ErrorBoundaryState = { hasError: false };

  static getDerivedStateFromError(): ErrorBoundaryState {
    return { hasError: true };
  }

  componentDidCatch(error: Error, _info: ErrorInfo): void {
    console.warn('[3D stage fallback active]', error.message);
  }

  render() {
    if (this.state.hasError) return this.props.fallback;
    return this.props.children;
  }
}

interface CinematicCanvasStageProps {
  children: ReactNode;
  fallback: ReactNode;
  loadingPlaceholder?: ReactNode;
  cameraPosition?: [number, number, number];
  fov?: number;
  className?: string;
  ariaLabel: string;
}

export function CinematicCanvasStage({
  children,
  fallback,
  loadingPlaceholder,
  cameraPosition = [0, 2.2, 6.2],
  fov = 42,
  className = '',
  ariaLabel
}: CinematicCanvasStageProps) {
  const { tier, reducedMotion, isPageVisible } = useMotionCapabilities();
  const hostRef = useRef<HTMLDivElement | null>(null);
  const [webglReady, setWebglReady] = useState(() => supportsWebGL());
  // Keep WebGL context options stable across resizes to prevent Chromium context rebuilds.
  const [initialGlConfig] = useState(() => ({
    shadows: tier === 'desktop',
    antialias: tier !== 'mobile'
  }));

  useEffect(() => {
    setWebglReady(supportsWebGL());
  }, []);

  if (!webglReady) {
    return (
      <div className={`world-canvas-shell is-fallback ${className}`} ref={hostRef} aria-label={ariaLabel}>
        {fallback}
      </div>
    );
  }

  const maxDpr: [number, number] =
    tier === 'mobile' ? [1, 1.3] : tier === 'tablet' ? [1, 1.55] : [1, 1.85];
  const shouldTick = isPageVisible && !reducedMotion;

  const defaultLoading = (
    <div className="world-canvas-loading" aria-hidden="true">
      <span className="loading-lantern-ring" />
    </div>
  );

  return (
    <div
      className={`world-canvas-shell ${className}`}
      ref={hostRef}
      role="region"
      aria-label={ariaLabel}
    >
      <ThreeStageBoundary fallback={fallback}>
        <Suspense fallback={loadingPlaceholder ?? defaultLoading}>
          <ThreeStageCanvas
            maxDpr={maxDpr}
            shadows={initialGlConfig.shadows}
            shouldTick={shouldTick}
            cameraPosition={cameraPosition}
            fov={fov}
            antialias={initialGlConfig.antialias}
          >
            {children}
          </ThreeStageCanvas>
        </Suspense>
      </ThreeStageBoundary>
    </div>
  );
}
