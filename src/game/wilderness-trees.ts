import {
  getTreeGrowthProgress,
  type ValleyPlantedTree,
} from '@/game/valley-zones';

/**
 * Maximum number of fully grown (mature) pine trees displayed on the valley map
 * at once. New saplings continue to sprout whenever mature trees are chopped down.
 */
export const MAX_MATURE_VALLEY_TREES = 36;

/**
 * Hard ceiling on total trees (mature + growing saplings) so Skia rendering and
 * memory stay bounded at 60fps on mid-tier Android devices.
 */
export const MAX_TOTAL_VALLEY_TREES = 44;

export const WILDERNESS_REFOREST_INTERVAL_MS = 15_000;
export const WILDERNESS_SPAWNS_PER_TICK = 2;

export function countMatureValleyTrees(
  trees: readonly ValleyPlantedTree[],
  nowMs: number,
): number {
  let mature = 0;

  for (let i = 0; i < trees.length; i += 1) {
    if (getTreeGrowthProgress(trees[i], nowMs) >= 1) {
      mature += 1;
    }
  }

  return mature;
}

export function countGrowingValleyTrees(
  trees: readonly ValleyPlantedTree[],
  nowMs: number,
): number {
  let growing = 0;

  for (let i = 0; i < trees.length; i += 1) {
    if (getTreeGrowthProgress(trees[i], nowMs) < 1) {
      growing += 1;
    }
  }

  return growing;
}

/**
 * Returns true when the forest is below BOTH the grown-tree cap and the hard
 * total tree ceiling, so cutting down mature trees triggers new saplings to grow.
 */
export function canSpawnWildernessSapling(
  trees: readonly ValleyPlantedTree[],
  nowMs: number,
): boolean {
  if (trees.length >= MAX_TOTAL_VALLEY_TREES) {
    return false;
  }

  return countMatureValleyTrees(trees, nowMs) < MAX_MATURE_VALLEY_TREES;
}

export type ValleyTreeGrowthStage =
  | 'SEEDLING'
  | 'SAPLING'
  | 'YOUNG'
  | 'MATURE';

export interface ValleyTreeChopYield {
  readonly stage: ValleyTreeGrowthStage;
  readonly stageLabel: string;
  readonly choppable: boolean;
  readonly pineLogQty: number;
  readonly pineSeedQty: number;
}

/**
 * Resolves stage-specific wood & seed output for a valley pine tree:
 * - SEEDLING (< 30%): too small to chop (0 logs)
 * - SAPLING (30%..64%): +1 Pine Log
 * - YOUNG (65%..99%): +2 Pine Log
 * - MATURE (100%): +3 Pine Log + 1 Pine Seed
 */
export function resolveValleyTreeChopYield(
  progress: number,
): ValleyTreeChopYield {
  if (progress < 0.3) {
    return {
      stage: 'SEEDLING',
      stageLabel: 'Pine Seedling',
      choppable: false,
      pineLogQty: 0,
      pineSeedQty: 0,
    };
  }

  if (progress < 0.65) {
    return {
      stage: 'SAPLING',
      stageLabel: 'Pine Sapling',
      choppable: true,
      pineLogQty: 1,
      pineSeedQty: 0,
    };
  }

  if (progress < 1) {
    return {
      stage: 'YOUNG',
      stageLabel: 'Young Pine',
      choppable: true,
      pineLogQty: 2,
      pineSeedQty: 0,
    };
  }

  return {
    stage: 'MATURE',
    stageLabel: 'Mature Pine',
    choppable: true,
    pineLogQty: 3,
    pineSeedQty: 1,
  };
}
