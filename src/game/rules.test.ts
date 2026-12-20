import test from 'node:test';
import assert from 'node:assert/strict';
import {
  addInventoryItem,
  advanceQuests,
  applySprinklers,
  clampPointToTile,
  computeCropGrowthRate,
  createInitialFarmState,
  deserializeFarmState,
  getActionFootprint,
  getInventoryTotalCount,
  getNextSeason,
  getSellPriceMultiplier,
  grantXp,
  gridToWorld,
  isTileUnlocked,
  pickRandomFish,
  serializeFarmState,
  stepFarmSimulation,
  tileIndex,
  worldToGrid,
  xpForNextLevel,
} from './rules';
import { GRID_SIZE, Season, TileKind, Weather } from './types';

test('worldToGrid and gridToWorld round-trip accurately', () => {
  const { wx, wz } = gridToWorld(12, 7);
  const back = worldToGrid(wx, wz);
  assert.equal(back.gx, 12);
  assert.equal(back.gz, 7);
});

test('getActionFootprint returns 1 tile on foot and 3x3 on tractor', () => {
  const foot = getActionFootprint(10, 10, false);
  assert.equal(foot.length, 1);
  const tractor = getActionFootprint(10, 10, true);
  assert.equal(tractor.length, 9);
  const corner = getActionFootprint(0, 0, true);
  assert.equal(corner.length, 4);
});

test('isTileUnlocked allows core strip and unlocked quadrants only', () => {
  assert.equal(isTileUnlocked(11, 10, []), true);
  assert.equal(isTileUnlocked(2, 2, []), false);
  assert.equal(isTileUnlocked(2, 2, ['nw']), true);
  assert.equal(isTileUnlocked(20, 20, ['nw']), false);
  assert.equal(isTileUnlocked(20, 20, ['se']), true);
});

test('crop growth rate respects watering and favored season bonus', () => {
  const dryWinter = computeCropGrowthRate('strawberry', false, Season.Winter);
  const wetSpring = computeCropGrowthRate('strawberry', true, Season.Spring);
  assert.ok(wetSpring > dryWinter * 3.5);
});

test('applySprinklers waters surrounding 3x3 tilled tiles', () => {
  const state = createInitialFarmState();
  const center = state.tiles[tileIndex(12, 10)];
  center.structureId = 'sprinkler';
  const neighbor = state.tiles[tileIndex(13, 10)];
  neighbor.kind = TileKind.Tilled;
  neighbor.watered = false;

  applySprinklers(state.tiles);
  assert.equal(neighbor.watered, true);
});

test('grantXp levels up and rewards gems and coins', () => {
  const state = createInitialFarmState();
  const initialGems = state.gems;
  const need = xpForNextLevel(1);
  const gained = grantXp(state, need + 20);
  assert.equal(gained, 1);
  assert.equal(state.level, 2);
  assert.equal(state.xp, 20);
  assert.ok(state.gems > initialGems);
});

test('advanceQuests increments matching quests and reports completions', () => {
  const state = createInitialFarmState();
  const done = advanceQuests(state.quests, 'harvest_crop', 'wheat', 4);
  assert.equal(done, 1);
  assert.equal(state.quests[0].progress, 4);
});

test('rain auto-waters tilled plots and season cycles cleanly', () => {
  const state = createInitialFarmState();
  state.weather = Weather.Rain;
  const dryTile = state.tiles[tileIndex(8, 10)];
  dryTile.kind = TileKind.Tilled;
  dryTile.watered = false;
  state.seasonTimer = 94.5;

  const result = stepFarmSimulation(state, 1.0);
  assert.equal(dryTile.watered, true);
  assert.equal(result.seasonChanged, true);
  assert.equal(state.season, getNextSeason(Season.Spring));
});

test('sell price multiplier scales with stalls up to +32%', () => {
  const state = createInitialFarmState();
  assert.equal(getSellPriceMultiplier(state.tiles), 1);
  for (let i = 0; i < 6; i++) {
    state.tiles[tileIndex(8 + i, 19)].structureId = 'stall';
  }
  assert.equal(getSellPriceMultiplier(state.tiles), 1.32);
});

test('inventory helpers and fish picker behave deterministically', () => {
  const inv: Record<string, number> = {};
  addInventoryItem(inv, 'crop:wheat', 3);
  addInventoryItem(inv, 'fish:carp', 2);
  assert.equal(getInventoryTotalCount(inv), 5);
  assert.equal(pickRandomFish(0.01).id, 'carp');
  assert.equal(pickRandomFish(0.99).id, 'nebula_ray');
});

test('save serialization round-trips and rejects corrupted data', () => {
  const state = createInitialFarmState();
  assert.equal(state.tiles.length, GRID_SIZE * GRID_SIZE);
  state.coins = 999;
  const raw = serializeFarmState(state);
  const restored = deserializeFarmState(raw);
  assert.ok(restored);
  assert.equal(restored.coins, 999);
  assert.equal(deserializeFarmState('{broken json'), null);
  assert.equal(deserializeFarmState(JSON.stringify({ version: 99 })), null);
});

test('clampPointToTile confines animals and fish strictly inside their tile', () => {
  const { wx, wz } = gridToWorld(9, 15);
  const clamped = clampPointToTile(wx + 2.4, wz - 3.1, 9, 15, 0.2);
  assert.ok(clamped.x <= wx + 0.3001 && clamped.x >= wx - 0.3001);
  assert.ok(clamped.z <= wz + 0.3001 && clamped.z >= wz - 0.3001);
});

test('starter farm includes lunar crops and moon blossom tree with valid catalog flags', () => {
  const state = createInitialFarmState();
  const lunarCropTiles = state.tiles.filter(
    (t) => t.cropId && ['moonberry', 'starwheat', 'nebula_flower', 'crystal_melon'].includes(t.cropId),
  );
  const moonTreeTiles = state.tiles.filter((t) => t.treeId === 'moon_blossom');
  assert.ok(lunarCropTiles.length >= 6);
  assert.ok(moonTreeTiles.length >= 2);
});
