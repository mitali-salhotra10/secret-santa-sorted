import { Line, OrbitControls, useGLTF } from '@react-three/drei';
import { useFrame, useThree } from '@react-three/fiber';
import { useEffect, useMemo, useRef } from 'react';
import * as THREE from 'three';
import type { PublicParticipantView } from '../../client/api';
import { MODEL_PATHS, preloadVillageAssets } from './CinematicAssetRegistry';
import { DeliveryWalker3D, SantaHero3D } from './VillageCharacters3D';
import { VillageCottage3D, type CottageMood } from './VillageCottage3D';

export type VillageSceneMode =
  | 'village'
  | 'exchange'
  | 'dropout'
  | 'repair'
  | 'failed'
  | 'complete';

export interface ChristmasVillage3DProps {
  participants: PublicParticipantView[];
  sceneMode: VillageSceneMode;
  selectedParticipantId: string | null;
  onSelectParticipant: (id: string) => void;
  changedGiverNames?: string[];
  singlePrivateDelivery?: {
    giverId: string;
    recipientId: string;
  } | null;
  reducedMotion: boolean;
  isCompactViewport?: boolean;
}

const MAX_3D_HOUSES = 12;

export function ChristmasVillage3D({
  participants,
  sceneMode,
  selectedParticipantId,
  onSelectParticipant,
  changedGiverNames = [],
  singlePrivateDelivery = null,
  reducedMotion,
  isCompactViewport = false
}: ChristmasVillage3DProps) {
  const { camera } = useThree();
  const targetVecRef = useRef(new THREE.Vector3(0, 0.55, 0));

  useEffect(() => {
    preloadVillageAssets();
  }, []);

  const treeDecorGltf = useGLTF(MODEL_PATHS.treeDecorated);
  const treeSnowAGltf = useGLTF(MODEL_PATHS.treeSnowA);
  const treeSnowBGltf = useGLTF(MODEL_PATHS.treeSnowB);
  const treeSnowCGltf = useGLTF(MODEL_PATHS.treeSnowC);
  const lanternGltf = useGLTF(MODEL_PATHS.lantern);
  const snowmanGltf = useGLTF(MODEL_PATHS.snowman);
  const snowPileGltf = useGLTF(MODEL_PATHS.snowPile);
  const gingerbreadGltf = useGLTF(MODEL_PATHS.gingerbreadMan);

  const envClones = useMemo(() => {
    const prep = (g: THREE.Group) => g.clone(true);
    return {
      centerTree: prep(treeDecorGltf.scene),
      pines: [
        prep(treeSnowAGltf.scene),
        prep(treeSnowBGltf.scene),
        prep(treeSnowCGltf.scene),
        prep(treeSnowAGltf.scene),
        prep(treeSnowBGltf.scene),
        prep(treeSnowCGltf.scene)
      ],
      lanterns: [prep(lanternGltf.scene), prep(lanternGltf.scene), prep(lanternGltf.scene)],
      snowman: prep(snowmanGltf.scene),
      gingerbread: prep(gingerbreadGltf.scene),
      snowPiles: [prep(snowPileGltf.scene), prep(snowPileGltf.scene), prep(snowPileGltf.scene)]
    };
  }, [
    treeDecorGltf.scene,
    treeSnowAGltf.scene,
    treeSnowBGltf.scene,
    treeSnowCGltf.scene,
    lanternGltf.scene,
    snowmanGltf.scene,
    snowPileGltf.scene,
    gingerbreadGltf.scene
  ]);

  const mountainRing = useMemo(
    () =>
      Array.from({ length: 14 }, (_, i) => {
        const angle = (i / 14) * Math.PI * 2;
        const dist = 17.5 + (i % 3) * 1.4;
        const height = 5.2 + (i % 4) * 1.65;
        const radius = 3.2 + (i % 2) * 0.9;
        return {
          key: `mtn-${i}`,
          pos: [Math.cos(angle) * dist, height / 2 - 0.3, Math.sin(angle) * dist] as [
            number,
            number,
            number
          ],
          radius,
          height
        };
      }),
    []
  );

  const visibleParticipants = useMemo(() => {
    if (participants.length <= MAX_3D_HOUSES) return participants;
    const priorityIds = new Set<string>();
    if (selectedParticipantId) priorityIds.add(selectedParticipantId);
    if (singlePrivateDelivery) {
      priorityIds.add(singlePrivateDelivery.giverId);
      priorityIds.add(singlePrivateDelivery.recipientId);
    }
    const prioritized = participants.filter(p => priorityIds.has(p.id));
    const remaining = participants.filter(p => !priorityIds.has(p.id));
    return [...prioritized, ...remaining].slice(0, MAX_3D_HOUSES);
  }, [participants, selectedParticipantId, singlePrivateDelivery]);

  const changedNameSet = useMemo(
    () => new Set(changedGiverNames.map(n => n.toLowerCase())),
    [changedGiverNames]
  );

  const houseSlots = useMemo(() => {
    const count = Math.max(1, visibleParticipants.length);
    const radius = count <= 4 ? 3.8 : count <= 8 ? 4.65 : 5.4;
    return visibleParticipants.map((p, index) => {
      const angle = (index / count) * Math.PI * 2 - Math.PI / 2;
      const x = Math.cos(angle) * radius;
      const z = Math.sin(angle) * radius;
      const rotationY = Math.atan2(-x, -z);
      let mood: CottageMood = 'active';
      if (p.status === 'dropped_out') {
        mood = 'dropped';
      } else if (
        changedNameSet.has(p.name.toLowerCase()) &&
        (sceneMode === 'repair' || sceneMode === 'complete')
      ) {
        mood = 'repaired';
      } else if (p.giftLocked) {
        mood = 'locked';
      } else if (p.id === selectedParticipantId) {
        mood = 'selected';
      }
      return {
        participant: p,
        variantIndex: index,
        position: [x, 0, z] as [number, number, number],
        rotationY,
        mood,
        angle
      };
    });
  }, [visibleParticipants, changedNameSet, sceneMode, selectedParticipantId]);

  const slotById = useMemo(() => {
    const map = new Map<string, (typeof houseSlots)[number]>();
    for (const s of houseSlots) map.set(s.participant.id, s);
    return map;
  }, [houseSlots]);

  const ringPoints = useMemo(() => {
    const pts: Array<[number, number, number]> = [];
    const segs = 40;
    const r = houseSlots.length <= 4 ? 2.35 : 3.0;
    for (let i = 0; i <= segs; i++) {
      const a = (i / segs) * Math.PI * 2;
      pts.push([Math.cos(a) * r, 0.09, Math.sin(a) * r]);
    }
    return pts;
  }, [houseSlots.length]);

  const privateArcPoints = useMemo(() => {
    if (!singlePrivateDelivery) return null;
    const fromSlot = slotById.get(singlePrivateDelivery.giverId);
    const toSlot = slotById.get(singlePrivateDelivery.recipientId);
    if (!fromSlot || !toSlot) return null;
    const pts: Array<[number, number, number]> = [];
    const steps = 18;
    for (let i = 0; i <= steps; i++) {
      const t = i / steps;
      const x = THREE.MathUtils.lerp(fromSlot.position[0], toSlot.position[0], t);
      const z = THREE.MathUtils.lerp(fromSlot.position[2], toSlot.position[2], t);
      const y = 0.22 + Math.sin(t * Math.PI) * 1.2;
      pts.push([x, y, z]);
    }
    return {
      points: pts,
      waypoints: [
        fromSlot.position,
        [(fromSlot.position[0] + toSlot.position[0]) * 0.45, 0, (fromSlot.position[2] + toSlot.position[2]) * 0.45] as [number, number, number],
        toSlot.position
      ]
    };
  }, [singlePrivateDelivery, slotById]);

  const patrolWalkers = useMemo(() => {
    if (singlePrivateDelivery) return [];
    const activeSlots = houseSlots.filter(s => s.participant.status === 'active');
    if (activeSlots.length < 2) return [];
    const count = Math.min(3, Math.max(1, Math.floor(activeSlots.length / 2)));
    const ringRadius = houseSlots.length <= 4 ? 2.35 : 3.0;
    return Array.from({ length: count }, (_, idx) => {
      const base = (idx / count) * Math.PI * 2;
      const wp: Array<[number, number, number]> = [0, 0.35, 0.7, 1.05].map(offset => [
        Math.cos(base + offset) * ringRadius,
        0,
        Math.sin(base + offset) * ringRadius
      ]);
      return {
        key: `patrol-${idx}`,
        modelIndex: idx,
        waypoints: wp,
        phaseOffset: idx * 0.33
      };
    });
  }, [houseSlots, singlePrivateDelivery]);

  // Full-viewport village framing with wide margins so outer cottages & plaques never clip edges
  const desiredCam = useMemo(() => {
    const camScale = isCompactViewport ? 1.32 : 1.16;
    switch (sceneMode) {
      case 'village':
        return { pos: [0, 6.8 * camScale, 12.2 * camScale] as [number, number, number], target: [0, 0.55, 0] as [number, number, number] };
      case 'exchange':
        return { pos: [2.2 * camScale, 6.9 * camScale, 11.4 * camScale] as [number, number, number], target: [0, 0.55, 0] as [number, number, number] };
      case 'dropout':
        return { pos: [-2.2 * camScale, 6.0 * camScale, 10.6 * camScale] as [number, number, number], target: [0, 0.5, 0] as [number, number, number] };
      case 'repair':
      case 'failed':
        return { pos: [0, 5.2 * camScale, 9.8 * camScale] as [number, number, number], target: [0, 0.8, 0.25] as [number, number, number] };
      case 'complete':
        return { pos: [0, 6.2 * camScale, 11.6 * camScale] as [number, number, number], target: [0, 0.7, 0] as [number, number, number] };
    }
  }, [sceneMode, isCompactViewport]);

  const camFramesRef = useRef(0);
  useEffect(() => {
    camFramesRef.current = 50;
  }, [desiredCam]);

  useFrame((_, delta) => {
    if (camFramesRef.current <= 0) return;
    camFramesRef.current -= 1;
    const dt = Math.min(delta, 0.05);
    camera.position.lerp(new THREE.Vector3(...desiredCam.pos), Math.min(1, dt * 3.8));
    targetVecRef.current.lerp(new THREE.Vector3(...desiredCam.target), Math.min(1, dt * 3.8));
    camera.lookAt(targetVecRef.current);
  });

  const showSanta = sceneMode === 'repair' || sceneMode === 'failed' || sceneMode === 'complete';

  const sceneBg =
    sceneMode === 'dropout'
      ? '#263F66'
      : sceneMode === 'failed'
      ? '#641B27'
      : sceneMode === 'repair' || sceneMode === 'complete'
      ? '#164B3B'
      : '#1D334A';

  return (
    <>
      <color attach="background" args={[sceneBg]} />
      <fog attach="fog" args={[sceneBg, 18, 44]} />

      <ambientLight intensity={sceneMode === 'dropout' ? 0.45 : 0.7} color="#DCE8EF" />
      <directionalLight
        position={[8, 13, 8]}
        intensity={sceneMode === 'dropout' ? 1.2 : 2.3}
        color={sceneMode === 'failed' ? '#f5b5b9' : '#FAF8F1'}
      />
      <directionalLight position={[-8, 6, -6]} intensity={0.95} color="#789BB8" />

      <mesh rotation={[-Math.PI / 2, 0, 0]} position={[0, -0.02, 0]}>
        <circleGeometry args={[18, 64]} />
        <meshStandardMaterial color="#FAF8F1" roughness={0.9} metalness={0.04} />
      </mesh>

      <mesh rotation={[-Math.PI / 2, 0, 0]} position={[0, -0.005, 0]}>
        <ringGeometry args={[1.6, houseSlots.length <= 4 ? 3.0 : 3.6, 48]} />
        <meshStandardMaterial color="#263F66" roughness={0.65} metalness={0.18} />
      </mesh>

      <mesh rotation={[-Math.PI / 2, 0, 0]} position={[0, 0.004, 0]}>
        <ringGeometry args={[houseSlots.length <= 4 ? 2.95 : 3.55, houseSlots.length <= 4 ? 3.04 : 3.64, 64]} />
        <meshStandardMaterial color="#C6A15B" roughness={0.35} metalness={0.7} />
      </mesh>

      {mountainRing.map(m => (
        <group key={m.key} position={m.pos}>
          <mesh>
            <coneGeometry args={[m.radius, m.height, 6]} />
            <meshStandardMaterial color="#164B3B" roughness={0.9} />
          </mesh>
          <mesh position={[0, m.height * 0.25, 0]}>
            <coneGeometry args={[m.radius * 0.52, m.height * 0.52, 6]} />
            <meshStandardMaterial color="#FAF8F1" roughness={0.78} />
          </mesh>
        </group>
      ))}

      {!showSanta && (
        <group position={[0, 0, 0]} scale={[1.25, 1.25, 1.25]}>
          <primitive object={envClones.centerTree} />
          <pointLight position={[0, 1.85, 0]} distance={6} decay={2} color="#ffe39f" intensity={2.6} />
        </group>
      )}

      {[
        [-7.4, -5.8, 1.35],
        [7.6, -5.4, 1.45],
        [-7.1, 5.5, 1.2],
        [7.2, 5.1, 1.3],
        [-3.2, -7.2, 1.15],
        [3.8, -6.9, 1.25]
      ].map(([x, z, s], idx) => (
        <group key={`pine-${idx}`} position={[x, 0, z]} scale={[s, s, s]}>
          <primitive object={envClones.pines[idx]} />
        </group>
      ))}

      {[
        [-2.1, 2.25],
        [2.35, -2.15],
        [-2.25, -2.25]
      ].map(([x, z], idx) => (
        <group key={`lamp-${idx}`} position={[x, 0, z]} scale={[0.92, 0.92, 0.92]}>
          <primitive object={envClones.lanterns[idx]} />
          <pointLight position={[0, 1.35, 0]} distance={3.8} decay={2} color="#ffd788" intensity={1.7} />
        </group>
      ))}

      <group position={[2.6, 0, 2.4]} rotation={[0, -0.55, 0]} scale={[1.15, 1.15, 1.15]}>
        <primitive object={envClones.snowman} />
      </group>
      <group position={[-1.4, 0, 2.9]} rotation={[0, 0.4, 0]} scale={[0.95, 0.95, 0.95]}>
        <primitive object={envClones.gingerbread} />
      </group>
      {[
        [-4.5, 0.8],
        [4.8, -1.2],
        [0.4, -5.2]
      ].map(([x, z], idx) => (
        <group key={`pile-${idx}`} position={[x, 0, z]} scale={[1.1, 1.1, 1.1]}>
          <primitive object={envClones.snowPiles[idx]} />
        </group>
      ))}

      {(sceneMode === 'exchange' || sceneMode === 'repair' || sceneMode === 'complete') &&
        !singlePrivateDelivery && (
          <Line
            points={ringPoints}
            color={sceneMode === 'repair' ? '#48d19b' : sceneMode === 'complete' ? '#ffe39f' : '#7ed4ff'}
            lineWidth={sceneMode === 'repair' ? 3.2 : 2.2}
            transparent
            opacity={0.85}
          />
        )}

      {sceneMode === 'dropout' && (
        <Line
          points={[
            [-1.8, 0.14, -1.8],
            [-0.4, 0.25, -0.4],
            [0.3, 0.12, 0.5]
          ]}
          color="#e4474e"
          lineWidth={2.8}
          dashed
          dashSize={0.25}
          gapSize={0.18}
        />
      )}

      {privateArcPoints && (
        <>
          <Line points={privateArcPoints.points} color="#f0c46b" lineWidth={3.5} transparent opacity={0.95} />
          <DeliveryWalker3D
            modelIndex={0}
            waypoints={privateArcPoints.waypoints}
            paused={reducedMotion}
            highlightColor="#f0c46b"
          />
        </>
      )}

      {(sceneMode === 'exchange' || sceneMode === 'repair' || sceneMode === 'complete') &&
        patrolWalkers.map(w => (
          <DeliveryWalker3D
            key={w.key}
            modelIndex={w.modelIndex}
            waypoints={w.waypoints}
            phaseOffset={w.phaseOffset}
            paused={reducedMotion}
            highlightColor={sceneMode === 'repair' ? '#48d19b' : '#7ed4ff'}
          />
        ))}

      <SantaHero3D
        visible={showSanta}
        stage={sceneMode === 'failed' ? 'failed' : sceneMode === 'complete' ? 'complete' : 'repair'}
        reducedMotion={reducedMotion}
      />

      {houseSlots.map(slot => (
        <VillageCottage3D
          key={slot.participant.id}
          name={slot.participant.name}
          variantIndex={slot.variantIndex}
          position={slot.position}
          rotationY={slot.rotationY}
          mood={slot.mood}
          selected={slot.participant.id === selectedParticipantId}
          isChangedGiver={changedNameSet.has(slot.participant.name.toLowerCase())}
          reducedMotion={reducedMotion}
          onSelect={() => onSelectParticipant(slot.participant.id)}
        />
      ))}

      <OrbitControls
        enablePan={false}
        minDistance={5.2}
        maxDistance={16.5}
        minPolarAngle={Math.PI * 0.14}
        maxPolarAngle={Math.PI * 0.43}
        enableDamping
        dampingFactor={0.07}
        target={targetVecRef.current}
      />
    </>
  );
}
