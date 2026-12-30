import { describe, expect, test } from 'bun:test';

import {
  findWellClusteredBuildingBlock,
  WELL_CLUSTER_CENTER_X,
  WELL_CLUSTER_CENTER_Y,
} from '@/game/cluster-placement';
import {
  isBlockOverlappingLake,
  type TownBuildingSpriteKey,
  VALLEY_STARTER_BUILDINGS,
  type ValleyBuildingPlacement,
} from '@/game/valley-zones';

describe('Well-Centered Radial Cluster Building Placement Algorithm', () => {
  test('1. 40 consecutive residences & shops form a 100% connected cluster around the Well with zero overlaps', () => {
    const buildings: ValleyBuildingPlacement[] = [...VALLEY_STARTER_BUILDINGS];
    const placedCoords = new Set<string>();

    for (let i = 0; i < buildings.length; i += 1) {
      placedCoords.add(`${buildings[i].blockX}_${buildings[i].blockY}`);
    }

    const distances: number[] = [];
    let northCount = 0;
    let southCount = 0;
    let eastCount = 0;
    let westCount = 0;

    for (let i = 0; i < 40; i += 1) {
      const spriteKey: TownBuildingSpriteKey =
        i % 3 === 0 ? 'bakery' : 'cottage';

      const plot = findWellClusteredBuildingBlock(buildings, { spriteKey });

      expect(plot).not.toBeNull();

      if (plot === null) {
        continue;
      }

      const key = `${plot.blockX}_${plot.blockY}`;

      // Zero duplicate / overlapping plots
      expect(placedCoords.has(key)).toBe(false);

      // Never touches Fishing Lake
      expect(isBlockOverlappingLake(plot.blockX, plot.blockY)).toBe(false);

      // Never overlaps Central Stone Well & Plaza promenade (26..29, 50)
      const isWellPlaza =
        plot.blockY === 50 && plot.blockX >= 26 && plot.blockX <= 29;

      expect(isWellPlaza).toBe(false);

      // Always clusters next to at least one existing building (zero isolated spawns)
      expect(plot.adjacentNeighbors).toBeGreaterThanOrEqual(1);

      distances.push(plot.wellDistance);

      if (plot.blockY < WELL_CLUSTER_CENTER_Y) {
        northCount += 1;
      } else {
        southCount += 1;
      }

      if (plot.blockX < WELL_CLUSTER_CENTER_X) {
        westCount += 1;
      } else {
        eastCount += 1;
      }

      placedCoords.add(key);
      buildings.push({
        id: `test_bld_${i}`,
        spriteKey,
        blockX: plot.blockX,
        blockY: plot.blockY,
        drawWidth: 306,
      });
    }

    // Concentric radial growth: inner batch avg distance < middle < outer
    const avg = (slice: readonly number[]): number => {
      let sum = 0;

      for (let i = 0; i < slice.length; i += 1) {
        sum += slice[i];
      }

      return sum / slice.length;
    };

    const innerAvg = avg(distances.slice(0, 10));
    const midAvg = avg(distances.slice(10, 25));
    const outerAvg = avg(distances.slice(25, 40));

    expect(innerAvg).toBeLessThan(midAvg);
    expect(midAvg).toBeLessThan(outerAvg);

    // Balanced multi-directional cluster around the Well (not a single-direction column)
    expect(northCount).toBeGreaterThanOrEqual(8);
    expect(southCount).toBeGreaterThanOrEqual(8);
    expect(westCount).toBeGreaterThanOrEqual(8);
    expect(eastCount).toBeGreaterThanOrEqual(8);
  });

  test('2. Residences show strong neighborhood affinity toward existing residences near the Well', () => {
    const plot = findWellClusteredBuildingBlock(VALLEY_STARTER_BUILDINGS, {
      spriteKey: 'cottage',
    });

    expect(plot).not.toBeNull();
    expect(plot!.wellDistance).toBeLessThanOrEqual(4.5);
    expect(plot!.adjacentNeighbors).toBeGreaterThanOrEqual(2);
  });

  test('3. All fish buildings (fishingPier & smokehouse) anchor right beside the Fishing Lake without overlapping water', () => {
    const pierPlot = findWellClusteredBuildingBlock(VALLEY_STARTER_BUILDINGS, {
      spriteKey: 'fishingPier',
    });

    expect(pierPlot).not.toBeNull();
    expect(isBlockOverlappingLake(pierPlot!.blockX, pierPlot!.blockY)).toBe(
      false
    );
    expect(
      Math.hypot(pierPlot!.blockX + 0.5 - 27.5, pierPlot!.blockY + 0.5 - 48)
    ).toBeLessThanOrEqual(2.5);

    const smokePlot = findWellClusteredBuildingBlock(
      [
        ...VALLEY_STARTER_BUILDINGS,
        {
          id: 'test_pier_2',
          spriteKey: 'fishingPier',
          blockX: pierPlot!.blockX,
          blockY: pierPlot!.blockY,
          drawWidth: 352,
        },
      ],
      { spriteKey: 'smokehouse' }
    );

    expect(smokePlot).not.toBeNull();
    expect(isBlockOverlappingLake(smokePlot!.blockX, smokePlot!.blockY)).toBe(
      false
    );
    expect(
      Math.hypot(smokePlot!.blockX + 0.5 - 27.5, smokePlot!.blockY + 0.5 - 48)
    ).toBeLessThanOrEqual(3.0);
  });
});
