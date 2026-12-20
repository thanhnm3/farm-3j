import {
  ANIMALS,
  CROPS,
  FISH_CATALOG,
  GRID_SIZE,
  QUADRANTS,
  SEASON_DURATION_SECONDS,
  SEASON_ORDER,
  Season,
  TileKind,
  TREES,
  Weather,
  type CropId,
  type FarmAnimal,
  type FarmQuest,
  type FarmSaveState,
  type FarmTile,
  type FishDef,
  type FishId,
  type QuestKind,
  type TreeId,
} from './types';

export function xpForNextLevel(level: number): number {
  return Math.round(90 + (level - 1) * 75 + Math.pow(level - 1, 1.35) * 28);
}

export function tileIndex(x: number, z: number): number {
  return z * GRID_SIZE + x;
}

export function inBounds(x: number, z: number): boolean {
  return x >= 0 && x < GRID_SIZE && z >= 0 && z < GRID_SIZE;
}

export function gridToWorld(gx: number, gz: number): { wx: number; wz: number } {
  return {
    wx: gx - GRID_SIZE / 2 + 0.5,
    wz: gz - GRID_SIZE / 2 + 0.5,
  };
}

export function worldToGrid(wx: number, wz: number): { gx: number; gz: number } {
  return {
    gx: Math.floor(wx + GRID_SIZE / 2),
    gz: Math.floor(wz + GRID_SIZE / 2),
  };
}

/**
 * Clamps a world position strictly inside the tile (gx, gz) with an inner safety margin
 * so animals and swimming fish never leave their own 1×1 block.
 */
export function clampPointToTile(
  wx: number,
  wz: number,
  gx: number,
  gz: number,
  margin = 0.2,
): { x: number; z: number } {
  const { wx: cx, wz: cz } = gridToWorld(gx, gz);
  const half = Math.max(0.05, 0.5 - margin);
  return {
    x: Math.max(cx - half, Math.min(cx + half, wx)),
    z: Math.max(cz - half, Math.min(cz + half, wz)),
  };
}

/**
 * Checks whether a tile is within the unlocked farming territory.
 * Center 12x24 strip (x in 6..17, z in 4..19) plus top/bottom 6..17 are unlocked at start.
 * Actually let's unlock center 12x12 (x: 6..17, z: 6..17) + the farmhouse/pond strip around it.
 */
export function isTileUnlocked(
  gx: number,
  gz: number,
  unlockedQuadrants: Array<'nw' | 'ne' | 'sw' | 'se'>,
): boolean {
  if (!inBounds(gx, gz)) return false;
  // Core starter zone: x in 6..17, z in 0..23 is available except locked wings
  if (gx >= 6 && gx <= 17) return true;
  for (const qId of unlockedQuadrants) {
    const q = QUADRANTS.find((item) => item.id === qId);
    if (q && gx >= q.minX && gx <= q.maxX && gz >= q.minZ && gz <= q.maxZ) {
      return true;
    }
  }
  return false;
}

export function getActionFootprint(
  gx: number,
  gz: number,
  tractorActive: boolean,
): Array<{ gx: number; gz: number }> {
  const out: Array<{ gx: number; gz: number }> = [];
  if (!tractorActive) {
    if (inBounds(gx, gz)) out.push({ gx, gz });
    return out;
  }
  for (let dz = -1; dz <= 1; dz++) {
    for (let dx = -1; dx <= 1; dx++) {
      const nx = gx + dx;
      const nz = gz + dz;
      if (inBounds(nx, nz)) out.push({ gx: nx, gz: nz });
    }
  }
  return out;
}

export function computeCropGrowthRate(
  cropId: CropId,
  watered: boolean,
  season: Season,
): number {
  const def = CROPS[cropId];
  const waterMult = watered ? 2.0 : 0.72;
  const seasonMult = def.favoredSeasons.includes(season) ? 1.35 : 0.85;
  return (1 / def.growSeconds) * waterMult * seasonMult;
}

export function computeTreeGrowthRate(treeId: TreeId, season: Season): number {
  const def = TREES[treeId];
  const seasonMult = def.favoredSeasons.includes(season) ? 1.35 : 0.9;
  return (1 / def.regrowSeconds) * seasonMult;
}

export function getSellPriceMultiplier(tiles: FarmTile[]): number {
  let stallCount = 0;
  for (const t of tiles) {
    if (t.structureId === 'stall') stallCount++;
  }
  return 1 + Math.min(stallCount, 4) * 0.08;
}

export function getItemLabel(key: string): { name: string; color: string; sellPrice: number; category: string; lunar?: boolean } {
  const [kind, id] = key.split(':');
  if (kind === 'crop' && id in CROPS) {
    const def = CROPS[id as CropId];
    return { name: def.name, color: def.color, sellPrice: def.sellPrice, category: def.lunar ? 'Cây Mặt Trăng' : 'Nông sản', lunar: def.lunar };
  }
  if (kind === 'tree' && id in TREES) {
    const def = TREES[id as TreeId];
    return { name: def.productName, color: def.fruitColor, sellPrice: def.sellPrice, category: def.lunar ? 'Trái cây Vũ trụ' : 'Trái cây', lunar: def.lunar };
  }
  if (kind === 'animal' && id in ANIMALS) {
    const def = ANIMALS[id as keyof typeof ANIMALS];
    return { name: def.productName, color: def.accentColor, sellPrice: def.sellPrice, category: 'Chăn nuôi' };
  }
  if (kind === 'fish' && id in FISH_CATALOG) {
    const def = FISH_CATALOG[id as FishId];
    return { name: def.name, color: def.color, sellPrice: def.sellPrice, category: def.lunar ? 'Cá Mặt Trăng' : 'Thủy sản', lunar: def.lunar };
  }
  return { name: key, color: '#cccccc', sellPrice: 10, category: 'Khác' };
}

export function getInventoryTotalCount(inventory: Record<string, number>): number {
  let sum = 0;
  for (const v of Object.values(inventory)) {
    if (v > 0) sum += v;
  }
  return sum;
}

export function addInventoryItem(
  inventory: Record<string, number>,
  key: string,
  qty: number,
): void {
  inventory[key] = (inventory[key] ?? 0) + qty;
}

export function grantXp(state: FarmSaveState, amount: number): number {
  state.xp += amount;
  let levelsGained = 0;
  while (state.xp >= xpForNextLevel(state.level)) {
    state.xp -= xpForNextLevel(state.level);
    state.level += 1;
    state.gems += 2;
    state.coins += 120 * state.level;
    levelsGained += 1;
  }
  return levelsGained;
}

export function advanceQuests(
  quests: FarmQuest[],
  kind: QuestKind,
  targetId?: string,
  qty = 1,
): number {
  let newlyCompleted = 0;
  for (const q of quests) {
    if (q.claimed || q.progress >= q.required) continue;
    if (q.kind !== kind) continue;
    if (q.targetId && q.targetId !== targetId) continue;
    q.progress = Math.min(q.required, q.progress + qty);
    if (q.progress >= q.required) newlyCompleted += 1;
  }
  return newlyCompleted;
}

let questCounter = 1;
export function generateQuest(level: number, seed?: number): FarmQuest {
  const r = seed !== undefined ? Math.abs(Math.sin(seed * 12.9898) * 43758.5453) % 1 : Math.random();
  const id = `q_${Date.now()}_${questCounter++}_${Math.floor(r * 1000)}`;

  if (r < 0.35) {
    const unlockedCrops = Object.values(CROPS).filter((c) => c.unlockLevel <= level);
    const crop = unlockedCrops[Math.floor((r * 100) % unlockedCrops.length)] ?? CROPS.wheat;
    const req = 4 + Math.min(8, level * 2);
    return {
      id,
      title: `Thu hoạch ${req} ${crop.name}`,
      kind: 'harvest_crop',
      targetId: crop.id,
      required: req,
      progress: 0,
      rewardCoins: Math.round(crop.sellPrice * req * 0.85 + 60),
      rewardGems: 1 + (level >= 3 ? 1 : 0),
      rewardMedals: 1,
      rewardXp: 45 + level * 15,
      claimed: false,
    };
  }
  if (r < 0.58) {
    const req = 6 + Math.min(10, level * 2);
    return {
      id,
      title: `Gieo ${req} hạt giống bất kỳ`,
      kind: 'plant_any',
      required: req,
      progress: 0,
      rewardCoins: 110 + level * 35,
      rewardGems: 1,
      rewardMedals: 1,
      rewardXp: 38 + level * 12,
      claimed: false,
    };
  }
  if (r < 0.78) {
    const req = 2 + Math.min(4, Math.floor(level / 2));
    return {
      id,
      title: `Hái ${req} lần trái cây`,
      kind: 'harvest_tree',
      required: req,
      progress: 0,
      rewardCoins: 140 + level * 40,
      rewardGems: 2,
      rewardMedals: 1,
      rewardXp: 50 + level * 15,
      claimed: false,
    };
  }
  if (r < 0.9) {
    const req = 2 + Math.min(3, Math.floor(level / 2));
    return {
      id,
      title: `Thu sản phẩm chăn nuôi ${req} lần`,
      kind: 'collect_animal',
      required: req,
      progress: 0,
      rewardCoins: 165 + level * 45,
      rewardGems: 2,
      rewardMedals: 1,
      rewardXp: 55 + level * 18,
      claimed: false,
    };
  }
  const req = 2;
  return {
    id,
    title: `Câu được ${req} con cá tại ao`,
    kind: 'catch_fish',
    required: req,
    progress: 0,
    rewardCoins: 150 + level * 40,
    rewardGems: 2,
    rewardMedals: 2,
    rewardXp: 60 + level * 15,
    claimed: false,
  };
}

export function pickRandomFish(roll = Math.random()): FishDef {
  const list = Object.values(FISH_CATALOG);
  const totalWeight = list.reduce((sum, f) => sum + f.weight, 0);
  let target = Math.max(0, Math.min(0.9999, roll)) * totalWeight;
  for (const fish of list) {
    target -= fish.weight;
    if (target <= 0) return fish;
  }
  return list[0];
}

export function getNextSeason(season: Season): Season {
  const idx = SEASON_ORDER.indexOf(season);
  return SEASON_ORDER[(idx + 1) % SEASON_ORDER.length];
}

export function rollWeather(season: Season, roll = Math.random()): Weather {
  if (season === Season.Winter) {
    return roll < 0.42 ? Weather.Snow : Weather.Sunny;
  }
  if (season === Season.Spring) {
    return roll < 0.34 ? Weather.Rain : Weather.Sunny;
  }
  if (season === Season.Autumn) {
    return roll < 0.28 ? Weather.Rain : Weather.Sunny;
  }
  return roll < 0.18 ? Weather.Rain : Weather.Sunny;
}

export function applySprinklers(tiles: FarmTile[]): void {
  for (const t of tiles) {
    if (t.structureId !== 'sprinkler') continue;
    for (let dz = -1; dz <= 1; dz++) {
      for (let dx = -1; dx <= 1; dx++) {
        const nx = t.x + dx;
        const nz = t.z + dz;
        if (!inBounds(nx, nz)) continue;
        const target = tiles[tileIndex(nx, nz)];
        if (target && target.kind === TileKind.Tilled) {
          target.watered = true;
        }
      }
    }
  }
}

export function stepFarmSimulation(state: FarmSaveState, dt: number): {
  seasonChanged: boolean;
  weatherChanged: boolean;
} {
  let seasonChanged = false;
  let weatherChanged = false;
  const isRaining = state.weather === Weather.Rain;

  // Season & day time progression
  state.seasonTimer += dt;
  if (state.seasonTimer >= SEASON_DURATION_SECONDS) {
    state.seasonTimer -= SEASON_DURATION_SECONDS;
    state.season = getNextSeason(state.season);
    state.weather = rollWeather(state.season);
    seasonChanged = true;
    weatherChanged = true;
  }

  state.dayTime += dt / 65;
  if (state.dayTime >= 1) {
    state.dayTime -= 1;
    state.day += 1;
    state.weather = rollWeather(state.season);
    weatherChanged = true;
  }

  // Slow tractor fuel regen so player is never soft-locked
  if (state.tractorFuel < state.maxTractorFuel) {
    state.tractorFuel = Math.min(state.maxTractorFuel, state.tractorFuel + dt * 0.8);
  }

  // Rain auto-waters all tilled plots; sprinklers keep 3x3 wet
  applySprinklers(state.tiles);

  for (const tile of state.tiles) {
    if ((isRaining || state.weather === Weather.Rain) && tile.kind === TileKind.Tilled) {
      tile.watered = true;
    }
    if (tile.cropId && tile.cropProgress < 1) {
      const rate = computeCropGrowthRate(tile.cropId, tile.watered, state.season);
      tile.cropProgress = Math.min(1, tile.cropProgress + rate * dt);
    }
    if (tile.treeId && tile.treeProgress < 1) {
      const rate = computeTreeGrowthRate(tile.treeId, state.season);
      tile.treeProgress = Math.min(1, tile.treeProgress + rate * dt);
    }
  }

  // Animal production
  for (const animal of state.animals) {
    if (animal.fed && !animal.ready) {
      const def = ANIMALS[animal.id];
      animal.produceProgress = Math.min(1, animal.produceProgress + dt / def.produceSeconds);
      if (animal.produceProgress >= 1) {
        animal.ready = true;
      }
    }
  }

  return { seasonChanged, weatherChanged };
}

export function createInitialFarmState(): FarmSaveState {
  const tiles: FarmTile[] = [];
  for (let z = 0; z < GRID_SIZE; z++) {
    for (let x = 0; x < GRID_SIZE; x++) {
      tiles.push({
        x,
        z,
        kind: TileKind.Grass,
        watered: false,
        cropProgress: 0,
        treeProgress: 0,
      });
    }
  }

  const setTile = (x: number, z: number, patch: Partial<FarmTile>) => {
    if (!inBounds(x, z)) return;
    Object.assign(tiles[tileIndex(x, z)], patch);
  };

  // Reserve north center for Farmhouse & Windmill pad (x: 8..15, z: 1..4)
  for (let z = 1; z <= 4; z++) {
    for (let x = 8; x <= 15; x++) {
      setTile(x, z, { kind: TileKind.Reserved });
    }
  }

  // Central stone walkway from farmhouse down through the farm
  for (let z = 5; z <= 18; z++) {
    setTile(11, z, { kind: TileKind.Path });
    setTile(12, z, { kind: TileKind.Path });
  }
  // Cross path
  for (let x = 7; x <= 16; x++) {
    setTile(x, 11, { kind: TileKind.Path });
  }

  // Voxel Fishing Pond (south-east of core zone: x: 13..16, z: 14..17)
  for (let z = 14; z <= 17; z++) {
    for (let x = 13; x <= 16; x++) {
      setTile(x, z, { kind: TileKind.Water });
    }
  }

  // Starter tilled & planted plots so farm looks alive immediately!
  // Left bed: Wheat & Carrots (some nearly ripe, some fully ripe for instant satisfaction!)
  for (let z = 7; z <= 9; z++) {
    for (let x = 7; x <= 9; x++) {
      const ripe = z === 7;
      setTile(x, z, {
        kind: TileKind.Tilled,
        watered: true,
        cropId: z === 9 ? 'carrot' : 'wheat',
        cropProgress: ripe ? 1 : z === 8 ? 0.68 : 0.35,
      });
    }
  }
  // Right bed: Strawberries & one Auto-Sprinkler showcase!
  for (let z = 7; z <= 9; z++) {
    for (let x = 14; x <= 16; x++) {
      if (x === 15 && z === 8) {
        setTile(x, z, {
          kind: TileKind.Grass,
          structureId: 'sprinkler',
        });
      } else {
        setTile(x, z, {
          kind: TileKind.Tilled,
          watered: true,
          cropId: x === 14 ? 'strawberry' : 'wheat',
          cropProgress: z === 7 ? 1 : 0.55,
        });
      }
    }
  }

  // Starter glowing lunar crop showcase framing the entrance walkway!
  setTile(7, 10, { kind: TileKind.Tilled, watered: true, cropId: 'moonberry', cropProgress: 1 });
  setTile(8, 10, { kind: TileKind.Tilled, watered: true, cropId: 'moonberry', cropProgress: 0.65 });
  setTile(9, 10, { kind: TileKind.Tilled, watered: true, cropId: 'moonberry', cropProgress: 1 });
  setTile(14, 10, { kind: TileKind.Tilled, watered: true, cropId: 'starwheat', cropProgress: 1 });
  setTile(15, 10, { kind: TileKind.Tilled, watered: true, cropId: 'nebula_flower', cropProgress: 1 });
  setTile(16, 10, { kind: TileKind.Tilled, watered: true, cropId: 'crystal_melon', cropProgress: 0.78 });

  // Spacious starter orchard grove (clearly zoned along flanks & South-East with open sightline to crop beds!)
  setTile(17, 11, { kind: TileKind.Grass, treeId: 'apple', treeProgress: 1 });
  setTile(16, 13, { kind: TileKind.Grass, treeId: 'orange', treeProgress: 0.85 });
  setTile(14, 19, { kind: TileKind.Grass, treeId: 'apple', treeProgress: 1 });
  setTile(16, 19, { kind: TileKind.Grass, treeId: 'cherry', treeProgress: 1 });
  setTile(15, 21, { kind: TileKind.Grass, treeId: 'orange', treeProgress: 0.72 });
  setTile(17, 21, { kind: TileKind.Grass, treeId: 'apple', treeProgress: 0.9 });
  setTile(7, 12, { kind: TileKind.Grass, treeId: 'cherry', treeProgress: 1 });
  setTile(6, 10, { kind: TileKind.Grass, treeId: 'apple', treeProgress: 0.78 });
  setTile(6, 7, { kind: TileKind.Grass, treeId: 'moon_blossom', treeProgress: 1 });
  setTile(17, 15, { kind: TileKind.Grass, treeId: 'moon_blossom', treeProgress: 1 });

  // Starter cozy lanterns along central walkway
  setTile(10, 5, { kind: TileKind.Grass, structureId: 'lantern' });
  setTile(13, 5, { kind: TileKind.Grass, structureId: 'lantern' });
  setTile(10, 12, { kind: TileKind.Grass, structureId: 'lantern' });
  setTile(13, 12, { kind: TileKind.Grass, structureId: 'lantern' });

  // Generous fenced animal pasture (5x8 = 40 blocks! x: 6..10, z: 14..21)
  for (let x = 6; x <= 10; x++) {
    setTile(x, 21, { kind: TileKind.Grass, structureId: 'fence' });
  }
  for (let z = 14; z <= 20; z++) {
    setTile(6, z, { kind: TileKind.Grass, structureId: 'fence' });
  }
  setTile(7, 14, { kind: TileKind.Grass, structureId: 'fence' });
  setTile(8, 14, { kind: TileKind.Grass, structureId: 'fence' });
  setTile(10, 20, { kind: TileKind.Grass, structureId: 'fence' });
  setTile(10, 19, { kind: TileKind.Grass, structureId: 'fence' });
  setTile(10, 15, { kind: TileKind.Grass, structureId: 'fence' });

  // Starter animals — each strictly lives inside its own 1×1 tile pen inside the pasture!
  const makeTileAnimal = (
    uid: number,
    id: FarmAnimal['id'],
    gx: number,
    gz: number,
    yaw: number,
    fed: boolean,
    produceProgress: number,
    ready: boolean,
  ): FarmAnimal => {
    const { wx, wz } = gridToWorld(gx, gz);
    return {
      uid,
      id,
      x: wx,
      z: wz,
      homeGx: gx,
      homeGz: gz,
      targetX: wx,
      targetZ: wz,
      yaw,
      fed,
      produceProgress,
      ready,
      moveTimer: 1.5 + (uid % 3) * 0.8,
    };
  };

  const animals: FarmAnimal[] = [
    makeTileAnimal(1, 'chicken', 9, 15, 0.6, true, 1, true),
    makeTileAnimal(2, 'cow', 9, 18, -0.9, true, 0.65, false),
    makeTileAnimal(3, 'pig', 7, 18, 0.85, false, 0, false),
    makeTileAnimal(4, 'sheep', 7, 15, 0.35, true, 1, true),
  ];

  // Starter quests
  const quests: FarmQuest[] = [
    {
      id: 'q_init_wheat',
      title: 'Thu hoạch 4 Lúa mì',
      kind: 'harvest_crop',
      targetId: 'wheat',
      required: 4,
      progress: 0,
      rewardCoins: 140,
      rewardGems: 2,
      rewardMedals: 1,
      rewardXp: 55,
      claimed: false,
    },
    {
      id: 'q_init_plant',
      title: 'Gieo 6 hạt giống bất kỳ',
      kind: 'plant_any',
      required: 6,
      progress: 0,
      rewardCoins: 120,
      rewardGems: 1,
      rewardMedals: 1,
      rewardXp: 45,
      claimed: false,
    },
    {
      id: 'q_init_fish',
      title: 'Câu được 2 con cá tại ao',
      kind: 'catch_fish',
      required: 2,
      progress: 0,
      rewardCoins: 160,
      rewardGems: 2,
      rewardMedals: 2,
      rewardXp: 65,
      claimed: false,
    },
  ];

  return {
    version: 1,
    coins: 420,
    gems: 8,
    medals: 2,
    level: 1,
    xp: 0,
    day: 1,
    season: Season.Spring,
    seasonTimer: 0,
    weather: Weather.Sunny,
    dayTime: 0.36, // bright morning-noon golden sunlight!
    tractorFuel: 100,
    maxTractorFuel: 100,
    tractorUnlocked: true,
    unlockedQuadrants: [],
    inventory: {
      'crop:wheat': 2,
    },
    stats: {
      totalHarvests: 0,
      totalPlanted: 0,
      totalFish: 0,
      totalCoinsEarned: 0,
      totalQuestsDone: 0,
    },
    tiles,
    animals,
    farmhand: {
      hired: false,
      x: 0.5,
      z: -4.2,
      targetX: 0.5,
      targetZ: -4.2,
      yaw: 0,
      actionCooldown: 0,
      status: 'Đang chờ thuê',
    },
    quests,
    nextAnimalUid: 5,
  };
}

export function serializeFarmState(state: FarmSaveState): string {
  return JSON.stringify(state);
}

export function deserializeFarmState(raw: string | null): FarmSaveState | null {
  if (!raw) return null;
  try {
    const parsed = JSON.parse(raw) as Partial<FarmSaveState>;
    if (
      !parsed ||
      parsed.version !== 1 ||
      !Array.isArray(parsed.tiles) ||
      parsed.tiles.length !== GRID_SIZE * GRID_SIZE ||
      typeof parsed.coins !== 'number' ||
      typeof parsed.level !== 'number'
    ) {
      return null;
    }
    return {
      ...createInitialFarmState(),
      ...parsed,
      tiles: parsed.tiles,
      animals: Array.isArray(parsed.animals)
        ? parsed.animals.map((a) => {
            const g = worldToGrid(a.x, a.z);
            const homeGx = typeof a.homeGx === 'number' ? a.homeGx : Math.max(0, Math.min(GRID_SIZE - 1, g.gx));
            const homeGz = typeof a.homeGz === 'number' ? a.homeGz : Math.max(0, Math.min(GRID_SIZE - 1, g.gz));
            const clamped = clampPointToTile(a.x, a.z, homeGx, homeGz, 0.22);
            return { ...a, homeGx, homeGz, x: clamped.x, z: clamped.z, targetX: clamped.x, targetZ: clamped.z };
          })
        : [],
      quests: Array.isArray(parsed.quests) && parsed.quests.length > 0 ? parsed.quests : createInitialFarmState().quests,
      inventory: parsed.inventory && typeof parsed.inventory === 'object' ? parsed.inventory : {},
      unlockedQuadrants: Array.isArray(parsed.unlockedQuadrants) ? parsed.unlockedQuadrants : [],
      stats: parsed.stats ?? createInitialFarmState().stats,
      farmhand: parsed.farmhand ?? createInitialFarmState().farmhand,
    };
  } catch {
    return null;
  }
}
