import { useAnimations, useGLTF } from '@react-three/drei';
import { useFrame } from '@react-three/fiber';
import { useEffect, useMemo, useRef, useState } from 'react';
import * as THREE from 'three';
import { clone as cloneSkinned } from 'three/examples/jsm/utils/SkeletonUtils.js';
import { MODEL_PATHS, VILLAGER_MODEL_POOL } from './CinematicAssetRegistry';

interface DeliveryWalkerProps {
  modelIndex: number;
  waypoints: Array<[number, number, number]>;
  speed?: number;
  phaseOffset?: number;
  paused?: boolean;
  highlightColor?: string;
}

export function DeliveryWalker3D({
  modelIndex,
  waypoints,
  speed = 0.24,
  phaseOffset = 0,
  paused = false,
  highlightColor = '#f0c46b'
}: DeliveryWalkerProps) {
  const modelUrl = VILLAGER_MODEL_POOL[Math.abs(modelIndex) % VILLAGER_MODEL_POOL.length];
  const { scene, animations } = useGLTF(modelUrl);
  const presentGltf = useGLTF(
    modelIndex % 2 === 0 ? MODEL_PATHS.presentCubeGold : MODEL_PATHS.presentCubeRed
  );

  const groupRef = useRef<THREE.Group | null>(null);
  const [deliveringPause, setDeliveringPause] = useState(false);

  const clonedScene = useMemo(() => {
    const c = cloneSkinned(scene);
    c.traverse(obj => {
      if (obj instanceof THREE.Mesh) {
        obj.castShadow = true;
        obj.receiveShadow = true;
      }
    });
    return c;
  }, [scene]);

  const presentClone = useMemo(() => presentGltf.scene.clone(true), [presentGltf.scene]);

  const { actions } = useAnimations(animations, clonedScene);

  useEffect(() => {
    const clipName = paused ? 'idle' : deliveringPause ? 'emote-yes' : 'walk';
    const act =
      actions[clipName] ??
      actions['holding-both'] ??
      actions['idle'] ??
      Object.values(actions)[0];
    if (!act) return;
    act.reset().fadeIn(0.22).play();
    return () => {
      act.fadeOut(0.18);
    };
  }, [actions, paused, deliveringPause]);

  useFrame(state => {
    if (!groupRef.current || waypoints.length < 2) return;
    const cycle = (state.clock.elapsedTime * speed + phaseOffset) % 1;
    // Last 18% of cycle pauses at destination house to deliver & celebrate before returning
    const isAtStop = cycle > 0.82;
    if (isAtStop !== deliveringPause) {
      setDeliveringPause(isAtStop);
    }

    const moveRatio = isAtStop ? 1 : cycle / 0.82;
    const segFloat = moveRatio * (waypoints.length - 1);
    const segIndex = Math.min(waypoints.length - 2, Math.floor(segFloat));
    const localT = segFloat - segIndex;
    const p0 = waypoints[segIndex];
    const p1 = waypoints[segIndex + 1];

    const x = THREE.MathUtils.lerp(p0[0], p1[0], localT);
    const y = THREE.MathUtils.lerp(p0[1], p1[1], localT) + Math.sin(localT * Math.PI) * 0.04;
    const z = THREE.MathUtils.lerp(p0[2], p1[2], localT);
    groupRef.current.position.set(x, y + 0.02, z);

    const dx = p1[0] - p0[0];
    const dz = p1[2] - p0[2];
    if (!isAtStop && (Math.abs(dx) > 0.001 || Math.abs(dz) > 0.001)) {
      groupRef.current.rotation.y = Math.atan2(dx, dz);
    }
  });

  return (
    <group ref={groupRef} scale={[0.96, 0.96, 0.96]}>
      <primitive object={clonedScene} />
      <group position={[0, 0.36, 0.24]} scale={[0.55, 0.55, 0.55]}>
        <primitive object={presentClone} />
      </group>
      <mesh rotation={[-Math.PI / 2, 0, 0]} position={[0, 0.015, 0]}>
        <ringGeometry args={[0.19, 0.26, 24]} />
        <meshBasicMaterial color={highlightColor} transparent opacity={0.55} />
      </mesh>
    </group>
  );
}

interface SantaHeroProps {
  visible: boolean;
  stage: 'repair' | 'failed' | 'complete';
  reducedMotion?: boolean;
}

export function SantaHero3D({
  visible,
  stage,
  reducedMotion = false
}: SantaHeroProps) {
  const { scene, animations } = useGLTF(MODEL_PATHS.charSantaBase);
  const reindeerGltf = useGLTF(MODEL_PATHS.reindeer);
  const sledGltf = useGLTF(MODEL_PATHS.sled);
  const presentGltf = useGLTF(MODEL_PATHS.presentCubeGold);

  const rootRef = useRef<THREE.Group | null>(null);
  const arrivedRef = useRef(false);
  const [arrived, setArrived] = useState(reducedMotion);

  const santaModel = useMemo(() => {
    const c = cloneSkinned(scene);
    c.traverse(obj => {
      if (obj instanceof THREE.Mesh) {
        obj.castShadow = true;
        obj.receiveShadow = true;
      }
    });
    return c;
  }, [scene]);

  const reindeerModel = useMemo(() => reindeerGltf.scene.clone(true), [reindeerGltf.scene]);
  const sledModel = useMemo(() => sledGltf.scene.clone(true), [sledGltf.scene]);
  const presentModel = useMemo(() => presentGltf.scene.clone(true), [presentGltf.scene]);

  const { actions } = useAnimations(animations, santaModel);

  useEffect(() => {
    if (!visible) {
      arrivedRef.current = false;
      setArrived(reducedMotion);
      return;
    }
    const clip = reducedMotion
      ? 'idle'
      : stage === 'complete'
      ? 'emote-yes'
      : !arrived
      ? 'walk'
      : 'holding-both';
    const act = actions[clip] ?? actions['idle'] ?? Object.values(actions)[0];
    if (!act) return;
    act.reset().fadeIn(0.24).play();
    return () => {
      act.fadeOut(0.2);
    };
  }, [actions, visible, stage, arrived, reducedMotion]);

  useFrame((state, delta) => {
    if (!rootRef.current || !visible) return;
    const dt = Math.min(delta, 0.05);
    const targetZ = 0.55;
    const currZ = rootRef.current.position.z;
    if (Math.abs(currZ - targetZ) > 0.05 && !reducedMotion) {
      rootRef.current.position.z = THREE.MathUtils.lerp(currZ, targetZ, Math.min(1, dt * 1.9));
    } else if (!arrivedRef.current) {
      arrivedRef.current = true;
      setArrived(true);
    }

    if (!reducedMotion && arrivedRef.current) {
      rootRef.current.rotation.y = Math.sin(state.clock.elapsedTime * 0.65) * 0.28;
    }
  });

  if (!visible) return null;

  const auraColor = stage === 'failed' ? '#e4474e' : '#ffe39f';

  return (
    <group ref={rootRef} position={[0, 0.03, reducedMotion ? 0.55 : -4.2]}>
      {/* Articulated CC0 Santa Character with Glowing Gift Sack */}
      <group scale={[1.38, 1.38, 1.38]}>
        <primitive object={santaModel} />
        <group position={[0, 0.67, 0]}>
          <mesh position={[0, 0.05, 0]} castShadow>
            <cylinderGeometry args={[0.145, 0.16, 0.06, 16]} />
            <meshStandardMaterial color="#f8fbff" roughness={0.6} />
          </mesh>
          <mesh position={[0, 0.18, -0.02]} rotation={[-0.22, 0, 0]} castShadow>
            <coneGeometry args={[0.145, 0.28, 16]} />
            <meshStandardMaterial color="#b81826" roughness={0.42} />
          </mesh>
          <mesh position={[0, 0.31, -0.06]} castShadow>
            <sphereGeometry args={[0.048, 12, 12]} />
            <meshStandardMaterial color="#f8fbff" roughness={0.45} />
          </mesh>
        </group>

        <group position={[0.24, 0.3, -0.14]} rotation={[0.14, 0.2, -0.22]}>
          <mesh castShadow>
            <sphereGeometry args={[0.18, 16, 16]} />
            <meshStandardMaterial
              color="#7a111d"
              emissive={auraColor}
              emissiveIntensity={stage === 'failed' ? 0.18 : 0.62}
              roughness={0.5}
            />
          </mesh>
          <mesh position={[0, 0.15, 0]}>
            <torusGeometry args={[0.075, 0.018, 8, 16]} />
            <meshStandardMaterial color="#f0c46b" metalness={0.55} roughness={0.28} />
          </mesh>
        </group>
      </group>

      {/* Sleigh & Reindeer Companion */}
      <group position={[-0.95, 0, -0.2]} rotation={[0, 0.35, 0]}>
        <primitive object={sledModel} scale={[0.98, 0.98, 0.98]} />
        <group position={[0, 0.26, 0.04]} scale={[0.72, 0.72, 0.72]}>
          <primitive object={presentModel} />
        </group>
        <group position={[0, 0, 1.05]} scale={[0.8, 0.8, 0.8]}>
          <primitive object={reindeerModel} />
        </group>
      </group>

      <pointLight
        position={[0, 1.05, 0.45]}
        distance={5.5}
        decay={2}
        color={auraColor}
        intensity={stage === 'failed' ? 2.2 : 5.2}
      />
    </group>
  );
}
