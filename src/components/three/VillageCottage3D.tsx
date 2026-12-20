import { useGLTF } from '@react-three/drei';
import { useFrame } from '@react-three/fiber';
import { useEffect, useMemo, useRef } from 'react';
import * as THREE from 'three';
import { MODEL_PATHS } from './CinematicAssetRegistry';

export type CottageMood = 'active' | 'locked' | 'dropped' | 'repaired' | 'selected';

interface VillageCottage3DProps {
  name: string;
  variantIndex: number;
  position: [number, number, number];
  rotationY: number;
  mood: CottageMood;
  selected: boolean;
  isChangedGiver?: boolean;
  reducedMotion?: boolean;
  onSelect: () => void;
}

function buildSignTexture(name: string, mood: CottageMood, selected: boolean, isChangedGiver: boolean): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 320;
  canvas.height = 88;
  const ctx = canvas.getContext('2d');
  if (ctx) {
    const bg =
      mood === 'dropped'
        ? 'rgba(38, 63, 102, 0.92)'
        : mood === 'repaired' || isChangedGiver
        ? 'rgba(22, 75, 59, 0.94)'
        : 'rgba(19, 46, 38, 0.92)';
    const border = selected
      ? '#C6A15B'
      : mood === 'locked'
      ? '#C6A15B'
      : mood === 'repaired' || isChangedGiver
      ? '#DCE8EF'
      : mood === 'dropped'
      ? '#789BB8'
      : 'rgba(238, 229, 211, 0.6)';

    ctx.fillStyle = bg;
    ctx.beginPath();
    ctx.roundRect(10, 12, 300, 64, 32);
    ctx.fill();

    ctx.lineWidth = selected ? 5 : 3;
    ctx.strokeStyle = border;
    ctx.stroke();

    const suffix =
      mood === 'dropped'
        ? ' · Out'
        : mood === 'locked'
        ? ' · Bought'
        : mood === 'repaired' || isChangedGiver
        ? ' · Rerouted'
        : '';
    const label = `${name}${suffix}`;
    ctx.font = '600 25px "DM Sans", system-ui, sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillStyle = mood === 'dropped' ? '#DCE8EF' : '#FAF8F1';
    ctx.fillText(label, 160, 45, 268);
  }
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.needsUpdate = true;
  return tex;
}

export function VillageCottage3D({
  name,
  variantIndex,
  position,
  rotationY,
  mood,
  selected,
  isChangedGiver = false,
  reducedMotion = false,
  onSelect
}: VillageCottage3DProps) {
  const doorGltf = useGLTF(MODEL_PATHS.cabinDoorway);
  const windowAGltf = useGLTF(MODEL_PATHS.cabinWindowA);
  const windowBGltf = useGLTF(MODEL_PATHS.cabinWindowB);
  const wallGltf = useGLTF(MODEL_PATHS.cabinWall);
  const wreathWallGltf = useGLTF(MODEL_PATHS.cabinWallWreath);
  const roofPointGltf = useGLTF(MODEL_PATHS.cabinRoofPoint);
  const lightsGltf = useGLTF(MODEL_PATHS.lightsColored);
  const candyGltf = useGLTF(MODEL_PATHS.candyCaneRed);
  const nutcrackerGltf = useGLTF(MODEL_PATHS.nutcracker);
  const presentGltf = useGLTF(
    variantIndex % 2 === 0 ? MODEL_PATHS.presentCubeRed : MODEL_PATHS.presentCubeGold
  );

  const rootRef = useRef<THREE.Group | null>(null);
  const glowRef = useRef<THREE.PointLight | null>(null);
  const windowMatRef = useRef<THREE.MeshStandardMaterial | null>(null);

  const parts = useMemo(() => {
    const cloneMesh = (src: THREE.Group) => {
      const c = src.clone(true);
      c.traverse(o => {
        if (o instanceof THREE.Mesh) {
          o.castShadow = true;
          o.receiveShadow = true;
        }
      });
      return c;
    };

    const variant = variantIndex % 4;
    const sideLeftSrc = variant % 2 === 0 ? windowAGltf.scene : windowBGltf.scene;

    return {
      frontDoor: cloneMesh(doorGltf.scene),
      backWall: cloneMesh(wallGltf.scene),
      leftWindow: cloneMesh(sideLeftSrc),
      rightWreath: cloneMesh(wreathWallGltf.scene),
      roofCentered: cloneMesh(roofPointGltf.scene),
      lights: cloneMesh(lightsGltf.scene),
      prop: cloneMesh(variant % 2 === 0 ? candyGltf.scene : nutcrackerGltf.scene),
      gift: cloneMesh(presentGltf.scene)
    };
  }, [
    variantIndex,
    doorGltf.scene,
    wallGltf.scene,
    windowAGltf.scene,
    windowBGltf.scene,
    wreathWallGltf.scene,
    roofPointGltf.scene,
    lightsGltf.scene,
    candyGltf.scene,
    nutcrackerGltf.scene,
    presentGltf.scene
  ]);

  const signTexture = useMemo(
    () => buildSignTexture(name, mood, selected, isChangedGiver),
    [name, mood, selected, isChangedGiver]
  );

  useEffect(() => {
    return () => {
      signTexture.dispose();
    };
  }, [signTexture]);

  const windowColor =
    mood === 'dropped'
      ? '#21314d'
      : mood === 'locked'
      ? '#ffe39f'
      : mood === 'repaired' || isChangedGiver
      ? '#48d19b'
      : '#ffb95e';

  const haloColor =
    mood === 'dropped'
      ? '#4b6182'
      : mood === 'locked'
      ? '#f0c46b'
      : mood === 'repaired' || isChangedGiver
      ? '#48d19b'
      : '#7ed4ff';

  useFrame((state, delta) => {
    const dt = Math.min(delta, 0.05);
    if (!rootRef.current) return;

    const targetY =
      mood === 'dropped'
        ? position[1] - 0.14
        : selected
        ? position[1] + 0.12
        : reducedMotion
        ? position[1]
        : position[1] + Math.sin(state.clock.elapsedTime * 1.3 + variantIndex) * 0.014;
    rootRef.current.position.y = THREE.MathUtils.lerp(
      rootRef.current.position.y,
      targetY,
      Math.min(1, dt * 5)
    );

    const targetScale = mood === 'dropped' ? 0.84 : selected ? 1.1 : 1.0;
    const nextScale = THREE.MathUtils.lerp(
      rootRef.current.scale.x,
      targetScale,
      Math.min(1, dt * 5)
    );
    rootRef.current.scale.setScalar(nextScale);

    const targetLight =
      mood === 'dropped'
        ? 0.05
        : selected
        ? 4.2
        : mood === 'locked'
        ? 3.1
        : mood === 'repaired' || isChangedGiver
        ? 3.4
        : 2.15;

    if (glowRef.current) {
      const flicker =
        mood === 'dropped' || reducedMotion
          ? 1
          : 0.9 + Math.sin(state.clock.elapsedTime * 3.4 + variantIndex * 1.7) * 0.1;
      glowRef.current.intensity = THREE.MathUtils.lerp(
        glowRef.current.intensity,
        targetLight * flicker,
        Math.min(1, dt * 5)
      );
    }

    if (windowMatRef.current) {
      const targetEmissive = mood === 'dropped' ? 0.05 : 1.85;
      windowMatRef.current.emissiveIntensity = THREE.MathUtils.lerp(
        windowMatRef.current.emissiveIntensity,
        targetEmissive,
        Math.min(1, dt * 4)
      );
    }
  });

  const baseScale = variantIndex % 3 === 1 ? 1.03 : 0.95;

  return (
    <group
      ref={rootRef}
      position={position}
      rotation={[0, rotationY, 0]}
      onClick={e => {
        e.stopPropagation();
        onSelect();
      }}
      onPointerOver={() => {
        document.body.style.cursor = 'pointer';
      }}
      onPointerOut={() => {
        document.body.style.cursor = '';
      }}
    >
      <group scale={[baseScale, baseScale, baseScale]}>
        <primitive object={parts.frontDoor} />
        <primitive object={parts.backWall} rotation={[0, Math.PI, 0]} />
        <primitive object={parts.leftWindow} rotation={[0, Math.PI / 2, 0]} />
        <primitive object={parts.rightWreath} rotation={[0, -Math.PI / 2, 0]} />

        {/* Clean single-piece snow-covered cottage roof */}
        <group position={[0, 0.96, 0]}>
          <primitive object={parts.roofCentered} />
        </group>

        {/* Cozy stone chimney */}
        <mesh position={[0.32, 1.82, -0.22]} castShadow>
          <boxGeometry args={[0.2, 0.42, 0.2]} />
          <meshStandardMaterial color="#6d3a36" roughness={0.85} />
        </mesh>

        {mood !== 'dropped' && (
          <group position={[0, 0.92, 0.62]} scale={[0.9, 0.9, 0.9]}>
            <primitive object={parts.lights} />
          </group>
        )}

        <mesh position={[0, 0.48, 0]}>
          <boxGeometry args={[0.72, 0.62, 0.72]} />
          <meshStandardMaterial
            ref={windowMatRef}
            color={windowColor}
            emissive={windowColor}
            emissiveIntensity={mood === 'dropped' ? 0.05 : 1.85}
            roughness={0.38}
          />
        </mesh>

        {mood !== 'dropped' && (
          <>
            <group position={[-0.45, 0, 0.72]} scale={[0.68, 0.68, 0.68]}>
              <primitive object={parts.prop} />
            </group>
            <group position={[0.32, 0, 0.76]} scale={[0.7, 0.7, 0.7]}>
              <primitive object={parts.gift} />
            </group>
          </>
        )}
      </group>

      <mesh rotation={[-Math.PI / 2, 0, 0]} position={[0, 0.02, 0]}>
        <ringGeometry args={[0.84, 0.98, 32]} />
        <meshBasicMaterial
          color={haloColor}
          transparent
          opacity={mood === 'dropped' ? 0.2 : selected ? 0.92 : 0.48}
        />
      </mesh>

      <pointLight
        ref={glowRef}
        position={[0, 0.68, 0.85]}
        distance={3.8}
        decay={2}
        color={windowColor}
        intensity={mood === 'dropped' ? 0.05 : 2.2}
      />

      {/* Native 3D billboard sign (zero ReactDOM portal race on resize) */}
      <sprite
        position={[0, 2.38, 0]}
        scale={[1.85, 0.51, 1]}
        onClick={e => {
          e.stopPropagation();
          onSelect();
        }}
      >
        <spriteMaterial map={signTexture} transparent depthTest={false} />
      </sprite>
    </group>
  );
}
