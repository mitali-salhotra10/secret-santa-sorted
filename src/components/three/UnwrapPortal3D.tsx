import { useGLTF } from '@react-three/drei';
import { useFrame, useThree } from '@react-three/fiber';
import { useEffect, useMemo, useRef } from 'react';
import * as THREE from 'three';
import { MODEL_PATHS } from './CinematicAssetRegistry';

interface UnwrapPortal3DProps {
  unwrapProgress: number;
  unwrapping: boolean;
  onTriggerUnwrap: () => void;
  reducedMotion: boolean;
  isCompact: boolean;
}

function createSoftGlowTexture(): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 256;
  canvas.height = 256;
  const ctx = canvas.getContext('2d');
  if (ctx) {
    const grad = ctx.createRadialGradient(128, 128, 8, 128, 128, 126);
    grad.addColorStop(0, 'rgba(217, 173, 98, 0.36)');
    grad.addColorStop(0.45, 'rgba(185, 221, 244, 0.14)');
    grad.addColorStop(1, 'rgba(20, 38, 60, 0)');
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, 256, 256);
  }
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

export function UnwrapPortal3D({
  unwrapProgress,
  unwrapping,
  onTriggerUnwrap,
  reducedMotion,
  isCompact
}: UnwrapPortal3DProps) {
  const { scene } = useGLTF(MODEL_PATHS.presentCubeRed);
  const { camera } = useThree();

  const rootRef = useRef<THREE.Group | null>(null);
  const lidNodeRef = useRef<THREE.Object3D | null>(null);
  const haloRingRef = useRef<THREE.Mesh | null>(null);
  const innerLightRef = useRef<THREE.PointLight | null>(null);
  const burstPointsRef = useRef<THREE.Points | null>(null);
  const openLerpRef = useRef(0);

  const giftClone = useMemo(() => {
    const cloned = scene.clone(true);
    cloned.traverse(obj => {
      if (obj instanceof THREE.Mesh) {
        obj.castShadow = true;
        obj.receiveShadow = true;
        const mat = obj.material;
        if (mat instanceof THREE.MeshStandardMaterial) {
          mat.roughness = Math.min(mat.roughness ?? 0.38, 0.32);
          mat.metalness = Math.max(mat.metalness ?? 0.14, 0.2);
          mat.envMapIntensity = 1.2;
        }
      }
    });
    return cloned;
  }, [scene]);

  const glowTexture = useMemo(() => createSoftGlowTexture(), []);

  useEffect(() => {
    lidNodeRef.current = giftClone.getObjectByName('lid') ?? null;
    return () => {
      lidNodeRef.current = null;
      glowTexture.dispose();
    };
  }, [giftClone, glowTexture]);

  const burstGeo = useMemo(() => {
    const count = 96;
    const positions = new Float32Array(count * 3);
    const velocities = new Float32Array(count * 3);
    for (let i = 0; i < count; i++) {
      const theta = (i / count) * Math.PI * 2;
      const r = 0.05 + (i % 7) * 0.025;
      positions[i * 3] = Math.cos(theta) * r;
      positions[i * 3 + 1] = 0.28 + (i % 5) * 0.04;
      positions[i * 3 + 2] = Math.sin(theta) * r;
      velocities[i * 3] = Math.cos(theta) * (0.42 + (i % 4) * 0.15);
      velocities[i * 3 + 1] = 0.78 + (i % 6) * 0.22;
      velocities[i * 3 + 2] = Math.sin(theta) * (0.42 + (i % 4) * 0.15);
    }
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.BufferAttribute(positions, 3));
    g.setAttribute('velocity', new THREE.BufferAttribute(velocities, 3));
    return g;
  }, []);

  useEffect(() => {
    return () => {
      burstGeo.dispose();
    };
  }, [burstGeo]);

  useFrame((state, delta) => {
    const dt = Math.min(delta, 0.05);
    const targetOpen = unwrapping ? 1 : THREE.MathUtils.clamp(unwrapProgress, 0, 1);
    openLerpRef.current = THREE.MathUtils.lerp(openLerpRef.current, targetOpen, Math.min(1, dt * 4.5));
    const open = openLerpRef.current;

    if (rootRef.current) {
      if (!reducedMotion) {
        rootRef.current.rotation.y += dt * 0.34;
      }
      const pX = state.pointer.x * 0.26;
      const pY = state.pointer.y * 0.12;
      rootRef.current.rotation.z = THREE.MathUtils.lerp(rootRef.current.rotation.z, -pX * 0.28, Math.min(1, dt * 4));
      rootRef.current.rotation.x = THREE.MathUtils.lerp(rootRef.current.rotation.x, pY * 0.26, Math.min(1, dt * 4));
      const bob = reducedMotion ? 0 : Math.sin(state.clock.elapsedTime * 1.35) * 0.06;
      rootRef.current.position.y = (isCompact ? -0.22 : -0.24) + bob;
    }

    const lidOpen = THREE.MathUtils.clamp((open - 0.12) / 0.65, 0, 1);
    if (lidNodeRef.current) {
      lidNodeRef.current.position.y = 0.28 + lidOpen * 0.56;
      lidNodeRef.current.position.z = -lidOpen * 0.26;
      lidNodeRef.current.rotation.x = -lidOpen * 1.08;
    }

    if (haloRingRef.current) {
      const pulse = reducedMotion ? 1 : 1 + Math.sin(state.clock.elapsedTime * 1.8) * 0.04;
      haloRingRef.current.scale.set(pulse, pulse, 1);
    }

    if (innerLightRef.current) {
      innerLightRef.current.intensity = 1.4 + lidOpen * 14;
    }

    if (burstPointsRef.current) {
      const posAttr = burstGeo.getAttribute('position') as THREE.BufferAttribute;
      const velAttr = burstGeo.getAttribute('velocity') as THREE.BufferAttribute;
      for (let i = 0; i < posAttr.count; i++) {
        const vx = velAttr.getX(i);
        const vy = velAttr.getY(i);
        const vz = velAttr.getZ(i);
        const spread = 0.08 + lidOpen * 1.9;
        posAttr.setXYZ(i, vx * spread, 0.3 + vy * lidOpen * 1.75, vz * spread);
      }
      posAttr.needsUpdate = true;
    }

    const dive = THREE.MathUtils.clamp((open - 0.45) / 0.55, 0, 1);
    const baseDist = isCompact ? 4.4 : 3.9;
    const targetZ = THREE.MathUtils.lerp(baseDist, 0.95, dive);
    const targetY = THREE.MathUtils.lerp(isCompact ? 1.45 : 1.4, 1.05, dive);
    camera.position.z = THREE.MathUtils.lerp(camera.position.z, targetZ, Math.min(1, dt * 4.5));
    camera.position.y = THREE.MathUtils.lerp(camera.position.y, targetY, Math.min(1, dt * 4.5));
    camera.lookAt(0, 0.12 - dive * 0.1, 0);
  });

  const giftScale = isCompact ? 1.85 : 2.4;

  return (
    <>
      <ambientLight intensity={0.68} color="#d6ebfb" />
      <directionalLight position={[5, 8, 5]} intensity={2.4} color="#f7f8f4" />
      <directionalLight position={[-5, 3, -4]} intensity={1.35} color="#b9ddf4" />
      <spotLight position={[0, 7.5, 3]} intensity={3.8} angle={0.46} penumbra={0.9} color="#d9ad62" />
      <pointLight position={[-3.4, 1.6, 2.5]} intensity={2.0} color="#b91f35" distance={8} />

      <group
        ref={rootRef}
        position={[0, -0.24, 0]}
        scale={[giftScale, giftScale, giftScale]}
        onClick={e => {
          e.stopPropagation();
          onTriggerUnwrap();
        }}
        onPointerOver={() => {
          document.body.style.cursor = 'pointer';
        }}
        onPointerOut={() => {
          document.body.style.cursor = '';
        }}
      >
        <primitive object={giftClone} />

        {/* Warm interior surprise light & floating golden dust */}
        <pointLight ref={innerLightRef} position={[0, 0.34, 0]} distance={6} decay={2} color="#d9ad62" />
        <points ref={burstPointsRef} geometry={burstGeo}>
          <pointsMaterial
            color="#d9ad62"
            size={0.07}
            transparent
            opacity={unwrapping || unwrapProgress > 0.12 ? 0.96 : 0.22}
            depthWrite={false}
          />
        </points>
      </group>

      {/* Seamless feathered studio glow beneath floating gift (zero hard edge clipping) */}
      <mesh rotation={[-Math.PI / 2, 0, 0]} position={[0, -0.96, 0]}>
        <planeGeometry args={[4.4, 4.4]} />
        <meshBasicMaterial map={glowTexture} transparent depthWrite={false} />
      </mesh>
      <mesh ref={haloRingRef} rotation={[-Math.PI / 2, 0, 0]} position={[0, -0.95, 0]}>
        <ringGeometry args={[0.92, 0.96, 64]} />
        <meshBasicMaterial color="#d9ad62" transparent opacity={0.28} depthWrite={false} />
      </mesh>
    </>
  );
}
