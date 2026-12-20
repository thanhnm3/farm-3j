export enum Season {
  Spring = 'spring',
  Summer = 'summer',
  Autumn = 'autumn',
  Winter = 'winter',
}

export enum Weather {
  Sunny = 'sunny',
  Rain = 'rain',
  Snow = 'snow',
}

export enum ToolId {
  Hoe = 'hoe',
  Water = 'water',
  Harvest = 'harvest',
  Seed = 'seed',
  Fertilize = 'fertilize',
  Build = 'build',
}

export enum TileKind {
  Grass = 'grass',
  Tilled = 'tilled',
  Water = 'water',
  Path = 'path',
  Reserved = 'reserved',
}

export type CropId =
  | 'wheat'
  | 'carrot'
  | 'strawberry'
  | 'tomato'
  | 'sunflower'
  | 'pumpkin'
  | 'corn'
  | 'frost_cabbage'
  | 'moonberry'
  | 'starwheat'
  | 'nebula_flower'
  | 'crystal_melon';

export type TreeId = 'apple' | 'orange' | 'cherry' | 'moon_blossom';

export type AnimalId = 'chicken' | 'pig' | 'cow' | 'sheep';

export type StructureId = 'sprinkler' | 'fence' | 'lantern' | 'stall' | 'path';

export type FishId =
  | 'carp'
  | 'salmon'
  | 'goldfish'
  | 'dragonfish'
  | 'moon_koi'
  | 'star_jelly'
  | 'nebula_ray';

export type BuildSelectionKind = 'tree' | 'animal' | 'structure' | 'remove';

export interface BuildSelection {
  kind: BuildSelectionKind;
  id: string;
}

export interface CropDef {
  id: CropId;
  name: string;
  cost: number;
  sellPrice: number;
  xp: number;
  growSeconds: number;
  favoredSeasons: Season[];
  unlockLevel: number;
  color: string;
  accentColor: string;
  yieldQty: number;
  lunar?: boolean;
}

export interface TreeDef {
  id: TreeId;
  name: string;
  cost: number;
  sellPrice: number;
  xp: number;
  regrowSeconds: number;
  favoredSeasons: Season[];
  unlockLevel: number;
  leafColor: string;
  fruitColor: string;
  trunkColor: string;
  productName: string;
  lunar?: boolean;
}

export interface AnimalDef {
  id: AnimalId;
  name: string;
  cost: number;
  feedCost: number;
  sellPrice: number;
  xp: number;
  produceSeconds: number;
  unlockLevel: number;
  bodyColor: string;
  accentColor: string;
  productName: string;
}

export interface StructureDef {
  id: StructureId;
  name: string;
  cost: number;
  unlockLevel: number;
  description: string;
  color: string;
}

export interface FishDef {
  id: FishId;
  name: string;
  sellPrice: number;
  xp: number;
  weight: number;
  color: string;
  rarity: 'common' | 'uncommon' | 'rare';
  lunar?: boolean;
}

export interface QuadrantDef {
  id: 'nw' | 'ne' | 'sw' | 'se';
  name: string;
  cost: number;
  gemCost: number;
  unlockLevel: number;
  minX: number;
  maxX: number;
  minZ: number;
  maxZ: number;
}

export interface FarmTile {
  x: number;
  z: number;
  kind: TileKind;
  watered: boolean;
  cropId?: CropId;
  cropProgress: number; // 0..1
  fertilized?: boolean;
  treeId?: TreeId;
  treeProgress: number; // 0..1
  structureId?: Exclude<StructureId, 'path'>;
}

export interface FarmAnimal {
  uid: number;
  id: AnimalId;
  x: number;
  z: number;
  homeGx?: number;
  homeGz?: number;
  targetX: number;
  targetZ: number;
  yaw: number;
  fed: boolean;
  produceProgress: number; // 0..1
  ready: boolean;
  moveTimer: number;
}

export interface FarmhandState {
  hired: boolean;
  x: number;
  z: number;
  targetX: number;
  targetZ: number;
  yaw: number;
  actionCooldown: number;
  status: string;
}

export type QuestKind = 'harvest_crop' | 'harvest_tree' | 'collect_animal' | 'catch_fish' | 'plant_any';

export interface FarmQuest {
  id: string;
  title: string;
  kind: QuestKind;
  targetId?: string;
  required: number;
  progress: number;
  rewardCoins: number;
  rewardGems: number;
  rewardMedals: number;
  rewardXp: number;
  claimed: boolean;
}

export interface FarmSaveState {
  version: number;
  coins: number;
  gems: number;
  medals: number;
  level: number;
  xp: number;
  day: number;
  season: Season;
  seasonTimer: number; // seconds elapsed in current season
  weather: Weather;
  dayTime: number; // 0..1 (0.25 morning, 0.5 noon, 0.75 dusk, 0.0 night)
  tractorFuel: number; // 0..100
  maxTractorFuel: number;
  tractorUnlocked: boolean;
  unlockedQuadrants: Array<'nw' | 'ne' | 'sw' | 'se'>;
  inventory: Record<string, number>;
  stats: {
    totalHarvests: number;
    totalPlanted: number;
    totalFish: number;
    totalCoinsEarned: number;
    totalQuestsDone: number;
  };
  tiles: FarmTile[];
  animals: FarmAnimal[];
  farmhand: FarmhandState;
  quests: FarmQuest[];
  nextAnimalUid: number;
}

export interface HudSnapshot {
  mode: 'title' | 'playing' | 'paused';
  coins: number;
  gems: number;
  medals: number;
  level: number;
  xp: number;
  xpNext: number;
  day: number;
  season: Season;
  weather: Weather;
  dayTime: number;
  activeTool: ToolId;
  selectedSeed: CropId;
  selectedBuild: BuildSelection;
  tractorActive: boolean;
  tractorFuel: number;
  maxTractorFuel: number;
  inventoryCount: number;
  inventory: Record<string, number>;
  readyQuestsCount: number;
  quests: FarmQuest[];
  unlockedQuadrants: Array<'nw' | 'ne' | 'sw' | 'se'>;
  farmhandHired: boolean;
  animalCount: number;
  maxAnimals: number;
  speedMultiplier: 1 | 2;
  muted: boolean;
  nearPond: boolean;
  fishingActive: boolean;
  fishingBite: boolean;
  footActionLabel: string | null;
  hoveredInfo: string | null;
  stats: FarmSaveState['stats'];
}

export const GRID_SIZE = 24;
export const HALF_GRID = GRID_SIZE / 2;

export const SEASON_DURATION_SECONDS = 95;
export const DAY_DURATION_SECONDS = 65;

export const SEASON_META: Record<
  Season,
  { name: string; sky: string; fog: string; grassTint: string; sunColor: string; sunIntensity: number; hemiSky: string; hemiGround: string; foliageTint: string }
> = {
  [Season.Spring]: {
    name: 'Xuân',
    sky: '#060a14',
    fog: '#141d30',
    grassTint: '#5d9e4e',
    sunColor: '#eef4ff',
    sunIntensity: 1.65,
    hemiSky: '#6e8ec4',
    hemiGround: '#3d3f4d',
    foliageTint: '#4f9938',
  },
  [Season.Summer]: {
    name: 'Hạ',
    sky: '#050812',
    fog: '#182136',
    grassTint: '#4f8f42',
    sunColor: '#fff6de',
    sunIntensity: 1.78,
    hemiSky: '#7d9ed4',
    hemiGround: '#434552',
    foliageTint: '#3e852d',
  },
  [Season.Autumn]: {
    name: 'Thu',
    sky: '#0a0914',
    fog: '#211c30',
    grassTint: '#8c7e46',
    sunColor: '#ffdcb8',
    sunIntensity: 1.55,
    hemiSky: '#8c7da8',
    hemiGround: '#3f3842',
    foliageTint: '#bf5e21',
  },
  [Season.Winter]: {
    name: 'Đông',
    sky: '#040812',
    fog: '#152236',
    grassTint: '#8faec2',
    sunColor: '#dbeeff',
    sunIntensity: 1.48,
    hemiSky: '#8cb3d9',
    hemiGround: '#3b4859',
    foliageTint: '#7a9ca8',
  },
};

export const WEATHER_META: Record<Weather, { name: string }> = {
  [Weather.Sunny]: { name: 'Nắng đẹp' },
  [Weather.Rain]: { name: 'Mưa rào' },
  [Weather.Snow]: { name: 'Tuyết rơi' },
};

export const CROPS: Record<CropId, CropDef> = {
  wheat: {
    id: 'wheat',
    name: 'Lúa mì',
    cost: 10,
    sellPrice: 22,
    xp: 8,
    growSeconds: 14,
    favoredSeasons: [Season.Spring, Season.Summer, Season.Autumn, Season.Winter],
    unlockLevel: 1,
    color: '#e5b94c',
    accentColor: '#8d6c24',
    yieldQty: 2,
  },
  carrot: {
    id: 'carrot',
    name: 'Cà rốt',
    cost: 18,
    sellPrice: 34,
    xp: 12,
    growSeconds: 18,
    favoredSeasons: [Season.Spring, Season.Autumn],
    unlockLevel: 1,
    color: '#ef7f2d',
    accentColor: '#4e9a36',
    yieldQty: 2,
  },
  strawberry: {
    id: 'strawberry',
    name: 'Dâu tây',
    cost: 30,
    sellPrice: 52,
    xp: 18,
    growSeconds: 24,
    favoredSeasons: [Season.Spring],
    unlockLevel: 1,
    color: '#e03e52',
    accentColor: '#4f9c3f',
    yieldQty: 2,
  },
  tomato: {
    id: 'tomato',
    name: 'Cà chua',
    cost: 40,
    sellPrice: 68,
    xp: 22,
    growSeconds: 28,
    favoredSeasons: [Season.Summer],
    unlockLevel: 2,
    color: '#d93829',
    accentColor: '#488d34',
    yieldQty: 2,
  },
  sunflower: {
    id: 'sunflower',
    name: 'Hướng dương',
    cost: 55,
    sellPrice: 125,
    xp: 30,
    growSeconds: 34,
    favoredSeasons: [Season.Summer],
    unlockLevel: 2,
    color: '#f7c927',
    accentColor: '#5c3c19',
    yieldQty: 1,
  },
  corn: {
    id: 'corn',
    name: 'Ngô vàng',
    cost: 48,
    sellPrice: 82,
    xp: 26,
    growSeconds: 30,
    favoredSeasons: [Season.Summer, Season.Autumn],
    unlockLevel: 3,
    color: '#f2ca38',
    accentColor: '#589436',
    yieldQty: 2,
  },
  pumpkin: {
    id: 'pumpkin',
    name: 'Bí ngô',
    cost: 75,
    sellPrice: 190,
    xp: 42,
    growSeconds: 40,
    favoredSeasons: [Season.Autumn],
    unlockLevel: 3,
    color: '#e36f1c',
    accentColor: '#4e6f2b',
    yieldQty: 1,
  },
  frost_cabbage: {
    id: 'frost_cabbage',
    name: 'Cải tuyết',
    cost: 90,
    sellPrice: 230,
    xp: 50,
    growSeconds: 42,
    favoredSeasons: [Season.Winter],
    unlockLevel: 4,
    color: '#6ec4c7',
    accentColor: '#d9f2f7',
    yieldQty: 1,
  },
  moonberry: {
    id: 'moonberry',
    name: 'Dâu Ánh Trăng',
    cost: 24,
    sellPrice: 58,
    xp: 18,
    growSeconds: 18,
    favoredSeasons: [Season.Spring, Season.Summer, Season.Autumn, Season.Winter],
    unlockLevel: 1,
    color: '#5ee6ff',
    accentColor: '#485cb8',
    yieldQty: 2,
    lunar: true,
  },
  starwheat: {
    id: 'starwheat',
    name: 'Lúa Mì Sao',
    cost: 44,
    sellPrice: 96,
    xp: 26,
    growSeconds: 24,
    favoredSeasons: [Season.Spring, Season.Summer, Season.Autumn, Season.Winter],
    unlockLevel: 2,
    color: '#dceeff',
    accentColor: '#ffd95e',
    yieldQty: 2,
    lunar: true,
  },
  nebula_flower: {
    id: 'nebula_flower',
    name: 'Hoa Tinh Vân',
    cost: 72,
    sellPrice: 195,
    xp: 42,
    growSeconds: 32,
    favoredSeasons: [Season.Spring, Season.Summer, Season.Autumn, Season.Winter],
    unlockLevel: 3,
    color: '#c46bff',
    accentColor: '#ff8ce3',
    yieldQty: 1,
    lunar: true,
  },
  crystal_melon: {
    id: 'crystal_melon',
    name: 'Dưa Pha Lê',
    cost: 115,
    sellPrice: 320,
    xp: 62,
    growSeconds: 42,
    favoredSeasons: [Season.Spring, Season.Summer, Season.Autumn, Season.Winter],
    unlockLevel: 4,
    color: '#48f0d4',
    accentColor: '#b3fff2',
    yieldQty: 1,
    lunar: true,
  },
};

export const CROP_LIST: CropDef[] = Object.values(CROPS);

export const TREES: Record<TreeId, TreeDef> = {
  apple: {
    id: 'apple',
    name: 'Cây Táo',
    cost: 120,
    sellPrice: 48,
    xp: 20,
    regrowSeconds: 30,
    favoredSeasons: [Season.Spring, Season.Autumn],
    unlockLevel: 1,
    leafColor: '#4b9e3f',
    fruitColor: '#df3630',
    trunkColor: '#734b2c',
    productName: 'Táo đỏ',
  },
  orange: {
    id: 'orange',
    name: 'Cây Cam',
    cost: 180,
    sellPrice: 68,
    xp: 28,
    regrowSeconds: 36,
    favoredSeasons: [Season.Summer],
    unlockLevel: 2,
    leafColor: '#3f8c36',
    fruitColor: '#f28c1d',
    trunkColor: '#694326',
    productName: 'Cam ngọt',
  },
  cherry: {
    id: 'cherry',
    name: 'Cây Anh đào',
    cost: 260,
    sellPrice: 95,
    xp: 40,
    regrowSeconds: 42,
    favoredSeasons: [Season.Spring],
    unlockLevel: 3,
    leafColor: '#f2a4b8',
    fruitColor: '#b51f47',
    trunkColor: '#5c3c2a',
    productName: 'Anh đào',
  },
  moon_blossom: {
    id: 'moon_blossom',
    name: 'Cây Ánh Sao',
    cost: 320,
    sellPrice: 125,
    xp: 48,
    regrowSeconds: 36,
    favoredSeasons: [Season.Spring, Season.Summer, Season.Autumn, Season.Winter],
    unlockLevel: 2,
    leafColor: '#8ad4f0',
    fruitColor: '#ffe46b',
    trunkColor: '#57627a',
    productName: 'Quả Ánh Sao',
    lunar: true,
  },
};

export const TREE_LIST: TreeDef[] = Object.values(TREES);

export const ANIMALS: Record<AnimalId, AnimalDef> = {
  chicken: {
    id: 'chicken',
    name: 'Gà',
    cost: 110,
    feedCost: 8,
    sellPrice: 42,
    xp: 18,
    produceSeconds: 26,
    unlockLevel: 1,
    bodyColor: '#f7f3e8',
    accentColor: '#d9382e',
    productName: 'Trứng gà',
  },
  pig: {
    id: 'pig',
    name: 'Lợn',
    cost: 210,
    feedCost: 14,
    sellPrice: 78,
    xp: 28,
    produceSeconds: 34,
    unlockLevel: 2,
    bodyColor: '#f2a6a6',
    accentColor: '#c97575',
    productName: 'Nấm Truffle',
  },
  cow: {
    id: 'cow',
    name: 'Bò sữa',
    cost: 280,
    feedCost: 18,
    sellPrice: 105,
    xp: 36,
    produceSeconds: 40,
    unlockLevel: 2,
    bodyColor: '#f2eee6',
    accentColor: '#3d332c',
    productName: 'Sữa tươi',
  },
  sheep: {
    id: 'sheep',
    name: 'Cừu',
    cost: 340,
    feedCost: 22,
    sellPrice: 130,
    xp: 44,
    produceSeconds: 44,
    unlockLevel: 3,
    bodyColor: '#e8e4dc',
    accentColor: '#665b52',
    productName: 'Lông cừu',
  },
};

export const ANIMAL_LIST: AnimalDef[] = Object.values(ANIMALS);

export const STRUCTURES: Record<StructureId, StructureDef> = {
  path: {
    id: 'path',
    name: 'Đường đá',
    cost: 12,
    unlockLevel: 1,
    description: 'Tăng 25% tốc độ di chuyển khi đi trên đường',
    color: '#9c968b',
  },
  fence: {
    id: 'fence',
    name: 'Hàng rào gỗ',
    cost: 18,
    unlockLevel: 1,
    description: 'Trang trí và khoanh vùng chuồng trại',
    color: '#966b43',
  },
  sprinkler: {
    id: 'sprinkler',
    name: 'Vòi tưới 3x3',
    cost: 150,
    unlockLevel: 1,
    description: 'Tự động giữ ẩm 9 ô xung quanh liên tục',
    color: '#4ea8de',
  },
  lantern: {
    id: 'lantern',
    name: 'Đèn lồng',
    cost: 45,
    unlockLevel: 1,
    description: 'Thắp sáng nông trại ấm áp khi về đêm',
    color: '#f5b841',
  },
  stall: {
    id: 'stall',
    name: 'Quầy chợ',
    cost: 240,
    unlockLevel: 2,
    description: 'Tăng 8% giá bán nông sản mỗi quầy (tối đa +32%)',
    color: '#c94f3d',
  },
};

export const STRUCTURE_LIST: StructureDef[] = Object.values(STRUCTURES);

export const FISH_CATALOG: Record<FishId, FishDef> = {
  carp: {
    id: 'carp',
    name: 'Cá chép',
    sellPrice: 38,
    xp: 16,
    weight: 45,
    color: '#d97b38',
    rarity: 'common',
  },
  salmon: {
    id: 'salmon',
    name: 'Cá hồi',
    sellPrice: 65,
    xp: 26,
    weight: 30,
    color: '#e06c65',
    rarity: 'uncommon',
  },
  goldfish: {
    id: 'goldfish',
    name: 'Cá vàng',
    sellPrice: 120,
    xp: 42,
    weight: 18,
    color: '#f7be2d',
    rarity: 'rare',
  },
  dragonfish: {
    id: 'dragonfish',
    name: 'Cá rồng',
    sellPrice: 240,
    xp: 80,
    weight: 7,
    color: '#3ec7c9',
    rarity: 'rare',
  },
  moon_koi: {
    id: 'moon_koi',
    name: 'Cá Koi Mặt Trăng',
    sellPrice: 145,
    xp: 48,
    weight: 22,
    color: '#8cd8ff',
    rarity: 'uncommon',
    lunar: true,
  },
  star_jelly: {
    id: 'star_jelly',
    name: 'Cá Sứa Sao',
    sellPrice: 280,
    xp: 88,
    weight: 10,
    color: '#c694ff',
    rarity: 'rare',
    lunar: true,
  },
  nebula_ray: {
    id: 'nebula_ray',
    name: 'Cá Đuối Tinh Vân',
    sellPrice: 420,
    xp: 120,
    weight: 5,
    color: '#5ef2e6',
    rarity: 'rare',
    lunar: true,
  },
};

export const QUADRANTS: QuadrantDef[] = [
  { id: 'nw', name: 'Khu Tây Bắc', cost: 450, gemCost: 0, unlockLevel: 1, minX: 0, maxX: 5, minZ: 0, maxZ: 11 },
  { id: 'ne', name: 'Khu Đông Bắc', cost: 700, gemCost: 2, unlockLevel: 2, minX: 18, maxX: 23, minZ: 0, maxZ: 11 },
  { id: 'sw', name: 'Khu Tây Nam', cost: 950, gemCost: 4, unlockLevel: 3, minX: 0, maxX: 5, minZ: 12, maxZ: 23 },
  { id: 'se', name: 'Khu Đông Nam', cost: 1300, gemCost: 6, unlockLevel: 4, minX: 18, maxX: 23, minZ: 12, maxZ: 23 },
];

export const SEASON_ORDER: Season[] = [Season.Spring, Season.Summer, Season.Autumn, Season.Winter];

export const SAVE_STORAGE_KEY = 'khoi_nong_trai_save_v1';
export const FARMHAND_COST = 350;
export const FERTILIZER_COST = 15;
export const FUEL_REFILL_COST = 25;
export const MAX_ANIMALS_BASE = 14;
