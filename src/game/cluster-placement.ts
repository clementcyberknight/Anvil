import {
  canPlaceBuildingOnBlock,
  isResidentialBuilding,
  type TownBuildingSpriteKey,
  VALLEY_BLOCK_COLS,
  VALLEY_BLOCK_ROWS,
  type ValleyBuildingPlacement,
} from '@/game/valley-zones';

export const WELL_CLUSTER_CENTER_X = 27.5;
export const WELL_CLUSTER_CENTER_Y = 50;
export const LAKE_CLUSTER_CENTER_X = 27.5;
export const LAKE_CLUSTER_CENTER_Y = 48;

export function isLakefrontFishBuilding(
  spriteKey: TownBuildingSpriteKey | undefined
): boolean {
  return spriteKey === 'fishingPier' || spriteKey === 'smokehouse';
}

export interface ClusterPlacementOptions {
  readonly spriteKey?: TownBuildingSpriteKey;
  readonly anchorBlock?: {
    readonly blockX: number;
    readonly blockY: number;
  };
  readonly maxRadiusBlocks?: number;
}

export interface ClusterPlotResult {
  readonly blockX: number;
  readonly blockY: number;
  readonly wellDistance: number;
  readonly adjacentNeighbors: number;
}

function isReservedWellPlazaBlock(blockX: number, blockY: number): boolean {
  // Keep the Central Stone Well (27,50)-(28,50) and its immediate East/West lantern promenade open
  return blockY === 50 && blockX >= 26 && blockX <= 29;
}

function isPlotValid(
  blockX: number,
  blockY: number,
  buildings: readonly ValleyBuildingPlacement[],
  probeId: string
): boolean {
  if (
    blockX < 2 ||
    blockX >= VALLEY_BLOCK_COLS - 2 ||
    blockY < 2 ||
    blockY >= VALLEY_BLOCK_ROWS - 2
  ) {
    return false;
  }

  if (isReservedWellPlazaBlock(blockX, blockY)) {
    return false;
  }

  return canPlaceBuildingOnBlock(blockX, blockY, buildings, probeId);
}

/**
 * Radial Well-Centered Cluster Placement Algorithm:
 * Places new residences and resident-built buildings in organic, cohesive clusters
 * radiating outward from the Central Stone Well (27.5, 50.0).
 *
 * Scoring favors:
 *  1. Proximity to the Stone Well center (balanced radial rings).
 *  2. Direct orthogonal & diagonal adjacency to existing buildings (tight clusters, zero isolation).
 *  3. Same-category neighborhood affinity (residences cluster near residences; shops cluster near shops/homes).
 *  4. Breathable layouts (avoids landlocking a plot on all 4 cardinal sides when open-front plots exist).
 */
export function findWellClusteredBuildingBlock(
  buildings: readonly ValleyBuildingPlacement[],
  options: ClusterPlacementOptions = {}
): ClusterPlotResult | null {
  const probeId = '__cluster_placement_probe__';

  const targetIsLakefront = isLakefrontFishBuilding(options.spriteKey);

  const targetIsResidential = isResidentialBuilding(
    options.spriteKey ?? 'cottage'
  );

  const maxRadius = Math.max(4, Math.min(28, options.maxRadiusBlocks ?? 18));

  const occupiedMap = new Map<string, ValleyBuildingPlacement>();

  for (let i = 0; i < buildings.length; i += 1) {
    const b = buildings[i];

    occupiedMap.set(`${b.blockX}_${b.blockY}`, b);
  }

  const centerX = targetIsLakefront
    ? LAKE_CLUSTER_CENTER_X
    : WELL_CLUSTER_CENTER_X;

  const centerY = targetIsLakefront
    ? LAKE_CLUSTER_CENTER_Y
    : WELL_CLUSTER_CENTER_Y;

  const centerBx = Math.floor(centerX);
  const centerBy = Math.floor(centerY);

  let bestPlot: ClusterPlotResult | null = null;
  let bestScore = Number.POSITIVE_INFINITY;
  let bestAngle = Number.POSITIVE_INFINITY;

  for (let radius = 1; radius <= maxRadius; radius += 1) {
    const minBx = Math.max(2, centerBx - radius);
    const maxBx = Math.min(VALLEY_BLOCK_COLS - 3, centerBx + radius);
    const minBy = Math.max(2, centerBy - radius);
    const maxBy = Math.min(VALLEY_BLOCK_ROWS - 3, centerBy + radius);

    for (let by = minBy; by <= maxBy; by += 1) {
      for (let bx = minBx; bx <= maxBx; bx += 1) {
        const onPerimeter =
          bx === minBx || bx === maxBx || by === minBy || by === maxBy;

        if (!onPerimeter) {
          continue;
        }

        if (!isPlotValid(bx, by, buildings, probeId)) {
          continue;
        }

        let orthoNeighbors = 0;
        let diagNeighbors = 0;
        let sameTypeNeighbors = 0;

        for (let dy = -1; dy <= 1; dy += 1) {
          for (let dx = -1; dx <= 1; dx += 1) {
            if (dx === 0 && dy === 0) {
              continue;
            }

            const neighbor = occupiedMap.get(`${bx + dx}_${by + dy}`);

            if (neighbor === undefined) {
              continue;
            }

            if (dx === 0 || dy === 0) {
              orthoNeighbors += 1;
            } else {
              diagNeighbors += 1;
            }

            if (isResidentialBuilding(neighbor.spriteKey) === targetIsResidential) {
              sameTypeNeighbors += 1;
            }
          }
        }

        const dxWell = bx + 0.5 - centerX;
        const dyWell = by + 0.5 - centerY;
        const wellDistance = Math.hypot(dxWell, dyWell);

        const isAdjacentToLakeShore =
          by >= 47 && by <= 49 && bx >= 26 && bx <= 29;

        const lakeShoreBonus =
          targetIsLakefront && isAdjacentToLakeShore ? -2.5 : 0;

        let anchorPenalty = 0;

        if (options.anchorBlock !== undefined) {
          const anchorDist = Math.hypot(
            bx - options.anchorBlock.blockX,
            by - options.anchorBlock.blockY
          );

          anchorPenalty = anchorDist * 0.18;
        }

        const isolationPenalty =
          orthoNeighbors === 0 && diagNeighbors === 0 ? 12 : 0;

        const landlockedPenalty = orthoNeighbors === 4 ? 2 : 0;

        const distanceWeight = targetIsLakefront ? 2.2 : 1.35;

        const score =
          wellDistance * distanceWeight -
          Math.min(orthoNeighbors, 3) * 1.65 -
          Math.min(diagNeighbors, 3) * 0.55 -
          Math.min(sameTypeNeighbors, 3) * 0.85 +
          isolationPenalty +
          landlockedPenalty +
          anchorPenalty +
          lakeShoreBonus;

        const angle = Math.atan2(dyWell, dxWell);

        const isBetter =
          score < bestScore - 1e-6 ||
          (Math.abs(score - bestScore) <= 1e-6 &&
            (bestPlot === null ||
              wellDistance < bestPlot.wellDistance - 1e-6 ||
              (Math.abs(wellDistance - bestPlot.wellDistance) <= 1e-6 &&
                angle < bestAngle)));

        if (isBetter) {
          bestScore = score;
          bestAngle = angle;
          bestPlot = {
            blockX: bx,
            blockY: by,
            wellDistance,
            adjacentNeighbors: orthoNeighbors + diagNeighbors,
          };
        }
      }
    }

    // Early stop once we have a cohesive clustered plot and no outer ring can beat it
    if (bestPlot !== null) {
      const candidate: ClusterPlotResult = bestPlot;

      if (candidate.adjacentNeighbors > 0 && radius * 1.35 - 7.5 > bestScore) {
        break;
      }
    }
  }

  return bestPlot;
}
