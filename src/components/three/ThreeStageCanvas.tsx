import { Canvas } from '@react-three/fiber';
import type { ReactNode } from 'react';

interface ThreeStageCanvasProps {
  maxDpr: [number, number];
  shadows: boolean;
  shouldTick: boolean;
  cameraPosition: [number, number, number];
  fov: number;
  antialias: boolean;
  children: ReactNode;
}

export function ThreeStageCanvas({
  maxDpr,
  shadows,
  shouldTick,
  cameraPosition,
  fov,
  antialias,
  children
}: ThreeStageCanvasProps) {
  return (
    <Canvas
      style={{ width: '100%', height: '100%', display: 'block' }}
      dpr={maxDpr}
      shadows={shadows}
      frameloop={shouldTick ? 'always' : 'demand'}
      camera={{ position: cameraPosition, fov, near: 0.1, far: 120 }}
      gl={{
        antialias,
        alpha: true,
        powerPreference: 'high-performance'
      }}
      onCreated={({ gl }) => {
        gl.domElement.addEventListener(
          'webglcontextlost',
          event => {
            event.preventDefault();
          },
          false
        );
      }}
    >
      {children}
    </Canvas>
  );
}
