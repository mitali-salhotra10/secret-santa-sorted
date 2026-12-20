import { useGLTF } from '@react-three/drei';

export const MODEL_PATHS = {
  presentCubeRed: '/models/holiday/present-a-cube.glb',
  presentCubeGold: '/models/holiday/present-b-cube.glb',
  presentRound: '/models/holiday/present-a-round.glb',
  cabinWall: '/models/holiday/cabin-wall.glb',
  cabinWallWreath: '/models/holiday/cabin-wall-wreath.glb',
  cabinDoorway: '/models/holiday/cabin-doorway.glb',
  cabinWindowA: '/models/holiday/cabin-window-a.glb',
  cabinWindowB: '/models/holiday/cabin-window-b.glb',
  cabinRoofSnow: '/models/holiday/cabin-roof-snow.glb',
  cabinRoofChimney: '/models/holiday/cabin-roof-snow-chimney.glb',
  cabinRoofPoint: '/models/holiday/cabin-roof-snow-point.glb',
  cabinRoofDormer: '/models/holiday/cabin-roof-snow-dormer.glb',
  treeDecorated: '/models/holiday/tree-decorated-snow.glb',
  treeSnowA: '/models/holiday/tree-snow-a.glb',
  treeSnowB: '/models/holiday/tree-snow-b.glb',
  treeSnowC: '/models/holiday/tree-snow-c.glb',
  lantern: '/models/holiday/lantern.glb',
  lightsColored: '/models/holiday/lights-colored.glb',
  lightsRed: '/models/holiday/lights-red.glb',
  lightsGreen: '/models/holiday/lights-green.glb',
  candyCaneRed: '/models/holiday/candy-cane-red.glb',
  candyCaneGreen: '/models/holiday/candy-cane-green.glb',
  nutcracker: '/models/holiday/nutcracker.glb',
  wreathDecorated: '/models/holiday/wreath-decorated.glb',
  snowPile: '/models/holiday/snow-pile.glb',
  reindeer: '/models/holiday/reindeer.glb',
  sled: '/models/holiday/sled.glb',
  snowman: '/models/holiday/snowman-hat.glb',
  gingerbreadMan: '/models/holiday/gingerbread-man.glb',
  charFemaleA: '/models/mini-characters/character-female-a.glb',
  charFemaleC: '/models/mini-characters/character-female-c.glb',
  charMaleB: '/models/mini-characters/character-male-b.glb',
  charMaleE: '/models/mini-characters/character-male-e.glb',
  charSantaBase: '/models/mini-characters/character-male-f.glb'
} as const;

export const VILLAGER_MODEL_POOL = [
  MODEL_PATHS.charFemaleA,
  MODEL_PATHS.charMaleB,
  MODEL_PATHS.charFemaleC,
  MODEL_PATHS.charMaleE
] as const;

let hasPreloadedCore = false;
let hasPreloadedVillage = false;

export function preloadPortalAssets(): void {
  if (hasPreloadedCore) return;
  hasPreloadedCore = true;
  useGLTF.preload(MODEL_PATHS.presentCubeRed);
  useGLTF.preload(MODEL_PATHS.presentCubeGold);
}

export function preloadVillageAssets(): void {
  if (hasPreloadedVillage) return;
  hasPreloadedVillage = true;
  for (const path of Object.values(MODEL_PATHS)) {
    useGLTF.preload(path);
  }
}
