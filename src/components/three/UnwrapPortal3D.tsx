import { useGLTF } from '@react-three/drei';
import { useFrame, useThree } from '@react-three/fiber';
import { useEffect, useMemo, useRef } from 'react';
import * as THREE from 'three';
import { MODEL_PATHS, preloadVillageAssets } from './CinematicAssetRegistry';

interface UnwrapPortal3DProps {
  unwrapProgress: number;
  unwrapping: boolean;
  onTriggerUnwrap: () => void;
  reducedMotion: boolean;
  isCompact: boolean;
}

function createRadialHaloTexture(): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 256;
  canvas.height = 256;
  const ctx = canvas.getContext('2d');
  if (ctx) {
    const grad = ctx.createRadialGradient(128, 128, 12, 128, 128, 126);
    grad.addColorStop(0, 'rgba(198, 161, 91, 0.34)');
    grad.addColorStop(0.45, 'rgba(143, 29, 44, 0.16)');
    grad.addColorStop(0.75, 'rgba(38, 63, 102, 0.08)');
    grad.addColorStop(1, 'rgba(22, 75, 59, 0)');
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, 256, 256);
  }
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

/**
 * Multi-layered Royal Winter Conservatory Diorama replacing any plain geometric box:
 * Grand Christmas tree + sleigh + reindeer + frosted cottages + lanterns + nutcracker sentinels
 * orbiting gently on a royal evergreen-and-brass snow plinth.
 */
export function UnwrapPortal3D({
  unwrapProgress,
  unwrapping,
  onTriggerUnwrap,
  reducedMotion,
  isCompact
}: UnwrapPortal3DProps) {
  const { camera } = useThree();

  useEffect(() => {
    preloadVillageAssets();
  }, []);

  const treeDecorGltf = useGLTF(MODEL_PATHS.treeDecorated);
  const treeSnowAGltf = useGLTF(MODEL_PATHS.treeSnowA);
  const treeSnowBGltf = useGLTF(MODEL_PATHS.treeSnowB);
  const sleighGltf = useGLTF(MODEL_PATHS.sled);
  const reindeerGltf = useGLTF(MODEL_PATHS.reindeer);
  const lanternGltf = useGLTF(MODEL_PATHS.lantern);
  const nutcrackerGltf = useGLTF(MODEL_PATHS.nutcracker);
  const presentRedGltf = useGLTF(MODEL_PATHS.presentCubeRed);
  const presentGoldGltf = useGLTF(MODEL_PATHS.presentCubeGold);
  const presentRoundGltf = useGLTF(MODEL_PATHS.presentRound);
  const cabinWallGltf = useGLTF(MODEL_PATHS.cabinWallWreath);
  const cabinRoofGltf = useGLTF(MODEL_PATHS.cabinRoofChimney);
  const snowmanGltf = useGLTF(MODEL_PATHS.snowman);

  const diorama = useMemo(() => {
    const clone = (g: THREE.Group) => {
      const c = g.clone(true);
      c.traverse(obj => {
        if (obj instanceof THREE.Mesh) {
          obj.castShadow = true;
          obj.receiveShadow = true;
        }
      });
      return c;
    };
    return {
      centerTree: clone(treeDecorGltf.scene),
      pines: [clone(treeSnowAGltf.scene), clone(treeSnowBGltf.scene), clone(treeSnowAGltf.scene), clone(treeSnowBGltf.scene)],
      sleigh: clone(sleighGltf.scene),
      reindeerA: clone(reindeerGltf.scene),
      reindeerB: clone(reindeerGltf.scene),
      lanternA: clone(lanternGltf.scene),
      lanternB: clone(lanternGltf.scene),
      nutcrackerA: clone(nutcrackerGltf.scene),
      nutcrackerB: clone(nutcrackerGltf.scene),
      gifts: [clone(presentRedGltf.scene), clone(presentGoldGltf.scene), clone(presentRoundGltf.scene), clone(presentGoldGltf.scene)],
      cabinWall: clone(cabinWallGltf.scene),
      cabinRoof: clone(cabinRoofGltf.scene),
      snowman: clone(snowmanGltf.scene)
    };
  }, [
    treeDecorGltf.scene,
    treeSnowAGltf.scene,
    treeSnowBGltf.scene,
    sleighGltf.scene,
    reindeerGltf.scene,
    lanternGltf.scene,
    nutcrackerGltf.scene,
    presentRedGltf.scene,
    presentGoldGltf.scene,
    presentRoundGltf.scene,
    cabinWallGltf.scene,
    cabinRoofGltf.scene,
    snowmanGltf.scene
  ]);

  const haloTexture = useMemo(() => createRadialHaloTexture(), []);
  const rootRef = useRef<THREE.Group | null>(null);
  const floatRingRef = useRef<THREE.Group | null>(null);
  const burstPointsRef = useRef<THREE.Points | null>(null);
  const progressLerpRef = useRef(0);

  const sparkleGeo = useMemo(() => {
    const count = 110;
    const positions = new Float32Array(count * 3);
    for (let i = 0; i < count; i++) {
      const a = (i / count) * Math.PI * 2;
      const rad = 0.75 + (i % 7) * 0.34;
      positions[i * 3] = Math.cos(a) * rad;
      positions[i * 3 + 1] = 0.25 + ((i * 0.19) % 2.4);
      positions[i * 3 + 2] = Math.sin(a) * rad;
    }
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.BufferAttribute(positions, 3));
    return g;
  }, []);

  useEffect(() => {
    return () => {
      haloTexture.dispose();
      sparkleGeo.dispose();
    };
  }, [haloTexture, sparkleGeo]);

  useFrame((state, delta) => {
    const dt = Math.min(delta, 0.05);
    const targetOpen = unwrapping ? 1 : THREE.MathUtils.clamp(unwrapProgress, 0, 1);
    progressLerpRef.current = THREE.MathUtils.lerp(progressLerpRef.current, targetOpen, Math.min(1, dt * 4));
    const open = progressLerpRef.current;

    if (rootRef.current) {
      if (!reducedMotion) {
        rootRef.current.rotation.y += dt * 0.16;
      }
      const pointerTiltX = state.pointer.x * 0.16;
      const pointerTiltY = state.pointer.y * 0.08;
      rootRef.current.rotation.z = THREE.MathUtils.lerp(rootRef.current.rotation.z, -pointerTiltX * 0.14, Math.min(1, dt * 3.5));
      rootRef.current.rotation.x = THREE.MathUtils.lerp(rootRef.current.rotation.x, pointerTiltY * 0.14, Math.min(1, dt * 3.5));
      const bob = reducedMotion ? 0 : Math.sin(state.clock.elapsedTime * 1.1) * 0.03;
      rootRef.current.position.y = (isCompact ? -0.95 : -0.92) + bob;
    }

    if (floatRingRef.current && !reducedMotion) {
      floatRingRef.current.rotation.y -= dt * 0.22;
      floatRingRef.current.position.y = Math.sin(state.clock.elapsedTime * 1.4) * 0.04;
    }

    if (burstPointsRef.current && !reducedMotion) {
      burstPointsRef.current.rotation.y += dt * 0.18;
    }

    // Center the Royal Conservatory cleanly inside the middle showcase band
    const dive = THREE.MathUtils.clamp(open, 0, 1);
    const baseDist = isCompact ? 8.3 : 7.35;
    const baseHeight = isCompact ? 2.65 : 2.5;
    camera.position.z = THREE.MathUtils.lerp(camera.position.z, THREE.MathUtils.lerp(baseDist, 1.9, dive), Math.min(1, dt * 4));
    camera.position.y = THREE.MathUtils.lerp(camera.position.y, THREE.MathUtils.lerp(baseHeight, 1.45, dive), Math.min(1, dt * 4));
    camera.lookAt(0, 0.25 - dive * 0.15, 0);
  });

  const stageScale = isCompact ? 0.78 : 0.94;

  return (
    <>
      <ambientLight intensity={0.62} color="#DCE8EF" />
      <directionalLight position={[6, 10, 6]} intensity={2.1} color="#FAF8F1" />
      <directionalLight position={[-6, 4, -5]} intensity={1.15} color="#789BB8" />
      <spotLight position={[0, 8, 3]} intensity={3.2} angle={0.5} penumbra={0.85} color="#C6A15B" />
      <pointLight position={[-3.2, 1.8, 2.2]} intensity={1.9} color="#8F1D2C" distance={9} />

      <group
        ref={rootRef}
        position={[0, -0.98, 0]}
        scale={[stageScale, stageScale, stageScale]}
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
        {/* Sculpted Snow Plinth & Brass Ring */}
        <mesh position={[0, -0.06, 0]} receiveShadow>
          <cylinderGeometry args={[2.15, 2.35, 0.22, 64]} />
          <meshStandardMaterial color="#FAF8F1" roughness={0.82} metalness={0.06} />
        </mesh>
        <mesh rotation={[-Math.PI / 2, 0, 0]} position={[0, 0.055, 0]}>
          <ringGeometry args={[1.95, 2.08, 64]} />
          <meshStandardMaterial color="#C6A15B" metalness={0.78} roughness={0.28} />
        </mesh>
        <mesh rotation={[-Math.PI / 2, 0, 0]} position={[0, 0.052, 0]}>
          <circleGeometry args={[1.95, 64]} />
          <meshStandardMaterial color="#164B3B" roughness={0.72} metalness={0.12} />
        </mesh>

        {/* Towering Decorated Royal Christmas Tree */}
        <group position={[0, 0.06, 0]} scale={[1.38, 1.38, 1.38]}>
          <primitive object={diorama.centerTree} />
          <pointLight position={[0, 1.85, 0]} distance={6} decay={2} color="#C6A15B" intensity={2.6} />
        </group>

        {/* Snowy Pine Perimeter */}
        {[
          [-1.35, -1.05, 0.85],
          [1.38, -1.02, 0.92],
          [-1.45, 0.85, 0.72],
          [1.42, 0.88, 0.78]
        ].map(([x, z, s], idx) => (
          <group key={`pine-${idx}`} position={[x, 0.06, z]} scale={[s, s, s]}>
            <primitive object={diorama.pines[idx]} />
          </group>
        ))}

        {/* Architectural Cabin Pavilions Framing Background */}
        <group position={[0, 0.06, -1.38]} scale={[0.62, 0.62, 0.62]}>
          <primitive object={diorama.cabinWall} />
          <group position={[0, 0.95, 0]}>
            <primitive object={diorama.cabinRoof} />
          </group>
        </group>

        {/* Royal Sleigh & Reindeer Arrival */}
        <group position={[0.92, 0.06, 0.65]} rotation={[0, -0.58, 0]} scale={[0.88, 0.88, 0.88]}>
          <primitive object={diorama.sleigh} />
        </group>
        <group position={[0.32, 0.06, 1.15]} rotation={[0, -0.55, 0]} scale={[0.85, 0.85, 0.85]}>
          <primitive object={diorama.reindeerA} />
        </group>
        <group position={[-0.25, 0.06, 1.32]} rotation={[0, -0.45, 0]} scale={[0.82, 0.82, 0.82]}>
          <primitive object={diorama.reindeerB} />
        </group>

        {/* Nutcracker Guards & Lanterns */}
        <group position={[-1.08, 0.06, 0.55]} rotation={[0, 0.45, 0]} scale={[0.88, 0.88, 0.88]}>
          <primitive object={diorama.nutcrackerA} />
        </group>
        <group position={[-0.68, 0.06, -0.68]} rotation={[0, 0.3, 0]} scale={[0.86, 0.86, 0.86]}>
          <primitive object={diorama.nutcrackerB} />
        </group>
        <group position={[-1.18, 0.06, -0.18]} scale={[0.9, 0.9, 0.9]}>
          <primitive object={diorama.lanternA} />
          <pointLight position={[0, 1.3, 0]} distance={4} decay={2} color="#FFD38C" intensity={1.8} />
        </group>
        <group position={[1.18, 0.06, -0.18]} scale={[0.9, 0.9, 0.9]}>
          <primitive object={diorama.lanternB} />
          <pointLight position={[0, 1.3, 0]} distance={4} decay={2} color="#FFD38C" intensity={1.8} />
        </group>
        <group position={[-0.85, 0.06, 1.08]} rotation={[0, 0.35, 0]} scale={[0.78, 0.78, 0.78]}>
          <primitive object={diorama.snowman} />
        </group>

        {/* Gently Orbiting Royal Gifts */}
        <group ref={floatRingRef}>
          {[
            [0.62, 0.14, -0.48, 0.82],
            [-0.58, 0.14, 0.38, 0.76],
            [0.12, 0.14, -0.78, 0.74],
            [-0.82, 0.14, -0.52, 0.72]
          ].map(([x, y, z, s], idx) => (
            <group key={`gift-${idx}`} position={[x, y, z]} scale={[s, s, s]}>
              <primitive object={diorama.gifts[idx]} />
            </group>
          ))}
        </group>

        {/* Floating Champagne Gold Particles */}
        <points ref={burstPointsRef} geometry={sparkleGeo}>
          <pointsMaterial
            color="#C6A15B"
            size={0.055}
            transparent
            opacity={0.78}
            depthWrite={false}
          />
        </points>

        {/* Soft Feathered Floor Halo */}
        <mesh rotation={[-Math.PI / 2, 0, 0]} position={[0, -0.18, 0]}>
          <planeGeometry args={[7.2, 7.2]} />
          <meshBasicMaterial map={haloTexture} transparent depthWrite={false} />
        </mesh>
      </group>
    </>
  );
}
