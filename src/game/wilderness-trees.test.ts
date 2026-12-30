import { describe, expect, it } from 'bun:test';

import {
  VALLEY_TREE_GROW_MS,
  createStarterValleyTrees,
  type ValleyPlantedTree,
} from './valley-zones';
import {
  MAX_MATURE_VALLEY_TREES,
  MAX_TOTAL_VALLEY_TREES,
  canSpawnWildernessSapling,
  countGrowingValleyTrees,
  countMatureValleyTrees,
  resolveValleyTreeChopYield,
} from './wilderness-trees';

function makeTree(
  id: string,
  nowMs: number,
  mature: boolean,
): ValleyPlantedTree {
  const plantedAtMs = mature ? nowMs - VALLEY_TREE_GROW_MS : nowMs;

  return {
    id,
    tileX: 90,
    tileY: 180,
    plantedAtMs,
    matureAtMs: plantedAtMs + VALLEY_TREE_GROW_MS,
  };
}

describe('wilderness tree cap & regrowth', () => {
  it('spawns a rich starter forest below the grown-tree cap so more trees can grow', () => {
    const now = 1_700_000_000_000;
    const starter = createStarterValleyTrees(now);

    expect(starter.length).toBeGreaterThanOrEqual(24);
    expect(countMatureValleyTrees(starter, now)).toBeLessThan(
      MAX_MATURE_VALLEY_TREES,
    );
    expect(countGrowingValleyTrees(starter, now)).toBeGreaterThan(0);
    expect(canSpawnWildernessSapling(starter, now)).toBe(true);
  });

  it('stops spawning once grown (mature) trees reach MAX_MATURE_VALLEY_TREES', () => {
    const now = 1_700_000_000_000;
    const fullMature: ValleyPlantedTree[] = [];

    for (let i = 0; i < MAX_MATURE_VALLEY_TREES; i += 1) {
      fullMature.push(makeTree(`m_${i}`, now, true));
    }

    expect(countMatureValleyTrees(fullMature, now)).toBe(
      MAX_MATURE_VALLEY_TREES,
    );
    expect(canSpawnWildernessSapling(fullMature, now)).toBe(false);

    // Chopping one mature tree immediately unlocks regrowth
    const afterChop = fullMature.slice(1);

    expect(countMatureValleyTrees(afterChop, now)).toBe(
      MAX_MATURE_VALLEY_TREES - 1,
    );
    expect(canSpawnWildernessSapling(afterChop, now)).toBe(true);
  });

  it('enforces MAX_TOTAL_VALLEY_TREES even when saplings are still growing', () => {
    const now = 1_700_000_000_000;
    const saplings: ValleyPlantedTree[] = [];

    for (let i = 0; i < MAX_TOTAL_VALLEY_TREES; i += 1) {
      saplings.push(makeTree(`s_${i}`, now, false));
    }

    expect(countMatureValleyTrees(saplings, now)).toBe(0);
    expect(canSpawnWildernessSapling(saplings, now)).toBe(false);
  });

  it('gives distinct outputs per tree growth stage (Seedling -> Sapling -> Young -> Mature)', () => {
    const seedling = resolveValleyTreeChopYield(0.15);

    expect(seedling.stage).toBe('SEEDLING');
    expect(seedling.choppable).toBe(false);
    expect(seedling.pineLogQty).toBe(0);

    const sapling = resolveValleyTreeChopYield(0.45);

    expect(sapling.stage).toBe('SAPLING');
    expect(sapling.choppable).toBe(true);
    expect(sapling.pineLogQty).toBe(1);
    expect(sapling.pineSeedQty).toBe(0);

    const young = resolveValleyTreeChopYield(0.8);

    expect(young.stage).toBe('YOUNG');
    expect(young.choppable).toBe(true);
    expect(young.pineLogQty).toBe(2);
    expect(young.pineSeedQty).toBe(0);

    const mature = resolveValleyTreeChopYield(1);

    expect(mature.stage).toBe('MATURE');
    expect(mature.choppable).toBe(true);
    expect(mature.pineLogQty).toBe(3);
    expect(mature.pineSeedQty).toBe(1);
  });
});
