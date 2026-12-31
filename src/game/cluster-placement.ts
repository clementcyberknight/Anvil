import {
  BLOCK_GRID_SIZE,
  type BuildingPlanningCategory,
  canPlaceBuildingOnBlock,
  DEFAULT_VALLEY_PROPS,
  getBuildingDoorTile,
  getBuildingPlanningCategory,
  getBuildingTileBounds,
  isBlockOverlappingLake,
  isTileBlockedForLandEdit,
  type TilePoint,
  type TownBuildingSpriteKey,
  VALLEY_BLOCK_COLS,
  VALLEY_BLOCK_ROWS,
  type ValleyBuildingPlacement,
  type ValleyPropPlacement,
} from '@/game/valley-zones';

export const PLANNER_DEFAULT_HALL_X = 27;
export const PLANNER_DEFAULT_HALL_Y = 47;
export const DEFAULT_PLANNER_MAX_RADIUS = 20;

export function isLakefrontFishBuilding(
  spriteKey: TownBuildingSpriteKey | undefined,
): boolean {
  return spriteKey === 'fishingPier' || spriteKey === 'smokehouse';
}

export interface ClusterPlacementOptions {
  readonly spriteKey?: TownBuildingSpriteKey;
  readonly props?: readonly ValleyPropPlacement[];
  readonly pathTiles?: readonly TilePoint[];
  readonly anchorBlock?: {
    readonly blockX: number;
    readonly blockY: number;
  };
  readonly maxRadiusBlocks?: number;
}

export interface ClusterPlotResult {
  readonly blockX: number;
  readonly blockY: number;
  readonly ring: number;
  readonly hallDistance: number;
  readonly adjacentNeighbors: number;
  readonly score: number;
}

export interface TownHallAnchor {
  readonly blockX: number;
  readonly blockY: number;
}

export function resolveTownHallAnchor(
  buildings: readonly ValleyBuildingPlacement[],
): TownHallAnchor {
  for (let i = 0; i < buildings.length; i += 1) {
    const b = buildings[i];

    if (b.spriteKey === 'townHall' || b.id === 'bld_town_hall') {
      return { blockX: b.blockX, blockY: b.blockY };
    }
  }

  return {
    blockX: PLANNER_DEFAULT_HALL_X,
    blockY: PLANNER_DEFAULT_HALL_Y,
  };
}

/**
 * Enumerates all `(dx, dy)` offsets on Chebyshev ring `radius` in deterministic
 * clockwise North -> East -> South -> West order.
 */
export function enumerateChebyshevRingClockwise(
  radius: number,
): { readonly dx: number; readonly dy: number }[] {
  const out: { readonly dx: number; readonly dy: number }[] = [];

  if (radius <= 0) {
    out.push({ dx: 0, dy: 0 });

    return out;
  }

  // North edge: left to right
  for (let dx = -radius; dx <= radius; dx += 1) {
    out.push({ dx, dy: -radius });
  }

  // East edge: top+1 to bottom
  for (let dy = -radius + 1; dy <= radius; dy += 1) {
    out.push({ dx: radius, dy });
  }

  // South edge: right-1 to left
  for (let dx = radius - 1; dx >= -radius; dx -= 1) {
    out.push({ dx, dy: radius });
  }

  // West edge: bottom-1 to top+1
  for (let dy = radius - 1; dy >= -radius + 1; dy -= 1) {
    out.push({ dx: -radius, dy });
  }

  return out;
}

export function isPlannerPlotValid(
  blockX: number,
  blockY: number,
  buildings: readonly ValleyBuildingPlacement[],
  probeId: string,
  spriteKey: TownBuildingSpriteKey = 'cottage',
  props: readonly ValleyPropPlacement[] = DEFAULT_VALLEY_PROPS,
): boolean {
  if (
    blockX < 2 ||
    blockX >= VALLEY_BLOCK_COLS - 2 ||
    blockY < 2 ||
    blockY >= VALLEY_BLOCK_ROWS - 2
  ) {
    return false;
  }

  if (isBlockOverlappingLake(blockX, blockY)) {
    return false;
  }

  const probe: ValleyBuildingPlacement = {
    id: probeId,
    spriteKey,
    blockX,
    blockY,
    drawWidth: 300,
  };

  if (
    !canPlaceBuildingOnBlock(
      blockX,
      blockY,
      [...buildings, probe],
      probeId,
      props,
    )
  ) {
    return false;
  }

  // Ensure the building's front doorway tile is not blocked by water, a well, or another building
  const door = getBuildingDoorTile(probe);

  if (isTileBlockedForLandEdit(door.tileX, door.tileY, buildings, props)) {
    return false;
  }

  return true;
}

function getCategoryBandScore(
  category: BuildingPlanningCategory,
  ring: number,
  bx: number,
  by: number,
): number {
  switch (category) {
    case 'DEFENSE': {
      // Defenses belong in inner ring (1..3) protecting Town Hall
      if (ring <= 3) {
        return ring * 1.15 - 4.0;
      }

      return (ring - 3) * 2.8;
    }

    case 'CIVIC_WORKSHOP': {
      // Civic, storage & workshops prefer mid ring (2..5)
      if (ring >= 2 && ring <= 5) {
        return ring * 1.2 - 2.2;
      }

      if (ring < 2) {
        return 1.2;
      }

      return (ring - 5) * 1.8 + 3.8;
    }

    case 'RESIDENTIAL': {
      // Housing radiates into outer rings (3..7), leaving inner ring for defenses & civic
      if (ring >= 3 && ring <= 7) {
        return ring * 1.1 - 2.4;
      }

      if (ring < 3) {
        return (3 - ring) * 2.2;
      }

      return (ring - 7) * 1.5 + 5.2;
    }

    case 'LAKEFRONT': {
      // Fishing piers & smokehouses prioritize legal shoreline blocks bordering the Fishing Lake
      const lakeDist = Math.hypot(bx + 0.5 - 27.5, by + 0.5 - 48.0);
      const isLakeShore = by >= 47 && by <= 49 && bx >= 26 && bx <= 29;

      return lakeDist * 2.2 + (isLakeShore ? -8.5 : 0);
    }
  }
}

/**
 * Unified Town-Centered Concentric-Ring Build Planner:
 * Anchors on the town's actual placed Town Hall `(hallX, hallY)` (fallback `(27, 47)`)
 * and dynamic active `props` (wells), scanning outward in deterministic clockwise
 * Chebyshev rings `r = 1..maxRadius`.
 */
export function findTownClusteredBuildingBlock(
  buildings: readonly ValleyBuildingPlacement[],
  options: ClusterPlacementOptions = {},
): ClusterPlotResult | null {
  const probeId = '__cluster_placement_probe__';
  const spriteKey = options.spriteKey ?? 'cottage';
  const category = getBuildingPlanningCategory(spriteKey);
  const activeProps = options.props ?? DEFAULT_VALLEY_PROPS;

  const maxRadius = Math.max(
    4,
    Math.min(48, options.maxRadiusBlocks ?? DEFAULT_PLANNER_MAX_RADIUS),
  );

  const hall = resolveTownHallAnchor(buildings);
  const occupiedMap = new Map<string, ValleyBuildingPlacement>();

  for (let i = 0; i < buildings.length; i += 1) {
    const b = buildings[i];

    occupiedMap.set(`${b.blockX}_${b.blockY}`, b);
  }

  const pathKeySet = new Set<string>();

  if (options.pathTiles !== undefined) {
    for (let i = 0; i < options.pathTiles.length; i += 1) {
      const pt = options.pathTiles[i];

      pathKeySet.add(`${pt.tileX}_${pt.tileY}`);
    }
  }

  let bestPlot: ClusterPlotResult | null = null;
  let bestScore = Number.POSITIVE_INFINITY;
  let bestTieKey = Number.POSITIVE_INFINITY;

  for (let ring = 1; ring <= maxRadius; ring += 1) {
    const ringOffsets = enumerateChebyshevRingClockwise(ring);

    for (let idx = 0; idx < ringOffsets.length; idx += 1) {
      const bx = hall.blockX + ringOffsets[idx].dx;
      const by = hall.blockY + ringOffsets[idx].dy;

      if (
        !isPlannerPlotValid(bx, by, buildings, probeId, spriteKey, activeProps)
      ) {
        continue;
      }

      let orthoNeighbors = 0;
      let diagNeighbors = 0;
      let sameCategoryNeighbors = 0;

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

          if (getBuildingPlanningCategory(neighbor.spriteKey) === category) {
            sameCategoryNeighbors += 1;
          }
        }
      }

      const hallDistance = Math.hypot(bx - hall.blockX, by - hall.blockY);
      const bandScore = getCategoryBandScore(category, ring, bx, by);

      let pathAdjacencyBonus = 0;

      if (pathKeySet.size > 0) {
        const doorTx = bx * BLOCK_GRID_SIZE + 1;
        const doorTy = (by + 1) * BLOCK_GRID_SIZE;

        if (
          pathKeySet.has(`${doorTx}_${doorTy}`) ||
          pathKeySet.has(`${doorTx + 1}_${doorTy}`) ||
          pathKeySet.has(`${doorTx - 1}_${doorTy}`)
        ) {
          pathAdjacencyBonus = -0.9;
        }
      }

      let anchorPenalty = 0;

      if (options.anchorBlock !== undefined) {
        anchorPenalty =
          Math.hypot(
            bx - options.anchorBlock.blockX,
            by - options.anchorBlock.blockY,
          ) * 0.18;
      }

      const isolationPenalty =
        orthoNeighbors === 0 && diagNeighbors === 0 ? 10 : 0;

      const landlockedPenalty = orthoNeighbors === 4 ? 2 : 0;

      const score =
        bandScore +
        hallDistance * 0.35 -
        Math.min(orthoNeighbors, 3) * 1.45 -
        Math.min(diagNeighbors, 3) * 0.45 -
        Math.min(sameCategoryNeighbors, 3) * 0.85 +
        pathAdjacencyBonus +
        isolationPenalty +
        landlockedPenalty +
        anchorPenalty;

      const tieKey = by * VALLEY_BLOCK_COLS + bx;

      const isBetter =
        score < bestScore - 1e-6 ||
        (Math.abs(score - bestScore) <= 1e-6 && tieKey < bestTieKey);

      if (isBetter) {
        bestScore = score;
        bestTieKey = tieKey;
        bestPlot = {
          blockX: bx,
          blockY: by,
          ring,
          hallDistance,
          adjacentNeighbors: orthoNeighbors + diagNeighbors,
          score,
        };
      }
    }

    // Early-stop when a valid in-zone connected plot is found and outer rings cannot beat it
    if (
      bestPlot !== null &&
      bestPlot.adjacentNeighbors > 0 &&
      category !== 'LAKEFRONT' &&
      ring >= 7 &&
      ring * 1.15 - 6.0 > bestScore
    ) {
      break;
    }
  }

  return bestPlot;
}

/**
 * Compatibility alias delegating to the Town-Centered Concentric-Ring Planner.
 */
export function findWellClusteredBuildingBlock(
  buildings: readonly ValleyBuildingPlacement[],
  options: ClusterPlacementOptions = {},
): ClusterPlotResult | null {
  return findTownClusteredBuildingBlock(buildings, options);
}

/**
 * Checks whether `candidate` overlaps any other building (excluding `candidate.id`)
 * either on the same block or on any footprint tile.
 */
export function doesBuildingOverlapAnyOther(
  candidate: ValleyBuildingPlacement,
  buildings: readonly ValleyBuildingPlacement[],
): boolean {
  const cBounds = getBuildingTileBounds(candidate);

  for (let i = 0; i < buildings.length; i += 1) {
    const other = buildings[i];

    if (other.id === candidate.id) {
      continue;
    }

    if (
      other.blockX === candidate.blockX &&
      other.blockY === candidate.blockY
    ) {
      return true;
    }

    const oBounds = getBuildingTileBounds(other);

    if (
      !(
        cBounds.maxTx < oBounds.minTx ||
        cBounds.minTx > oBounds.maxTx ||
        cBounds.maxTy < oBounds.minTy ||
        cBounds.minTy > oBounds.maxTy
      )
    ) {
      return true;
    }
  }

  return false;
}

export interface SafeBlockCoord {
  readonly blockX: number;
  readonly blockY: number;
}

/**
 * Resolves a guaranteed non-overlapping block for a sacred altar using the
 * Town-Centered Concentric-Ring Planner anchored on the Town Hall & active props.
 */
export function resolveSafeAltarBlock(
  preferred: ValleyBuildingPlacement,
  buildings: readonly ValleyBuildingPlacement[],
  props: readonly ValleyPropPlacement[] = DEFAULT_VALLEY_PROPS,
): SafeBlockCoord {
  if (
    !doesBuildingOverlapAnyOther(preferred, buildings) &&
    isPlannerPlotValid(
      preferred.blockX,
      preferred.blockY,
      buildings,
      preferred.id,
      preferred.spriteKey,
      props,
    )
  ) {
    return { blockX: preferred.blockX, blockY: preferred.blockY };
  }

  const clustered = findTownClusteredBuildingBlock(buildings, {
    spriteKey: preferred.spriteKey,
    props,
    anchorBlock: { blockX: preferred.blockX, blockY: preferred.blockY },
    maxRadiusBlocks: 24,
  });

  if (clustered !== null) {
    const candidate: ValleyBuildingPlacement = {
      ...preferred,
      blockX: clustered.blockX,
      blockY: clustered.blockY,
    };

    if (!doesBuildingOverlapAnyOther(candidate, buildings)) {
      return { blockX: clustered.blockX, blockY: clustered.blockY };
    }
  }

  const hall = resolveTownHallAnchor(buildings);

  for (let radius = 1; radius <= 28; radius += 1) {
    const ringOffsets = enumerateChebyshevRingClockwise(radius);
    let bestInRing: SafeBlockCoord | null = null;
    let bestDist = Number.POSITIVE_INFINITY;

    for (let i = 0; i < ringOffsets.length; i += 1) {
      const bx = hall.blockX + ringOffsets[i].dx;
      const by = hall.blockY + ringOffsets[i].dy;

      if (
        !isPlannerPlotValid(
          bx,
          by,
          buildings,
          preferred.id,
          preferred.spriteKey,
          props,
        )
      ) {
        continue;
      }

      const candidate: ValleyBuildingPlacement = {
        ...preferred,
        blockX: bx,
        blockY: by,
      };

      if (doesBuildingOverlapAnyOther(candidate, buildings)) {
        continue;
      }

      const dist =
        Math.hypot(bx - hall.blockX, by - hall.blockY) +
        Math.hypot(bx - preferred.blockX, by - preferred.blockY) * 0.15;

      if (dist < bestDist) {
        bestDist = dist;
        bestInRing = { blockX: bx, blockY: by };
      }
    }

    if (bestInRing !== null) {
      return bestInRing;
    }
  }

  return { blockX: preferred.blockX, blockY: preferred.blockY };
}
