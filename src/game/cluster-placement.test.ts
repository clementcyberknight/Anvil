import { describe, expect, test } from 'bun:test';

import {
  doesBuildingOverlapAnyOther,
  findWellClusteredBuildingBlock,
  resolveSafeAltarBlock,
  WELL_CLUSTER_CENTER_X,
  WELL_CLUSTER_CENTER_Y,
} from '@/game/cluster-placement';
import {
  createStarterValleyTrees,
  getBuildingTileBounds,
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

  test('4. Sacred altars never overlap starter trees or existing houses/buildings (including crowded saves)', () => {
    const starterTrees = createStarterValleyTrees(1_700_000_000_000);

    for (const bld of VALLEY_STARTER_BUILDINGS) {
      const box = getBuildingTileBounds(bld);

      for (const tree of starterTrees) {
        const inside =
          tree.tileX >= box.minTx &&
          tree.tileX <= box.maxTx &&
          tree.tileY >= box.minTy &&
          tree.tileY <= box.maxTy;

        expect(inside).toBe(false);
      }
    }

    // Simulate an older crowded save where player/NPC houses already occupy all 3 default altar blocks
    const crowdedTown: ValleyBuildingPlacement[] = VALLEY_STARTER_BUILDINGS.filter(
      (b) => !b.spriteKey.startsWith('altar')
    );

    crowdedTown.push(
      {
        id: 'existing_house_1',
        spriteKey: 'cottage',
        blockX: 24,
        blockY: 46,
        drawWidth: 300,
      },
      {
        id: 'existing_house_2',
        spriteKey: 'cottage',
        blockX: 30,
        blockY: 46,
        drawWidth: 300,
      },
      {
        id: 'existing_house_3',
        spriteKey: 'cottage',
        blockX: 24,
        blockY: 51,
        drawWidth: 300,
      }
    );

    const starterAltars = VALLEY_STARTER_BUILDINGS.filter((b) =>
      b.spriteKey.startsWith('altar')
    );

    expect(starterAltars.length).toBe(3);

    for (const altar of starterAltars) {
      const safe = resolveSafeAltarBlock(altar, crowdedTown);

      const placed: ValleyBuildingPlacement = {
        ...altar,
        blockX: safe.blockX,
        blockY: safe.blockY,
      };

      expect(doesBuildingOverlapAnyOther(placed, crowdedTown)).toBe(false);
      expect(isBlockOverlappingLake(placed.blockX, placed.blockY)).toBe(false);

      // Must stay close to the town center (Central Stone Well at 27.5, 50)
      const distFromTown = Math.hypot(
        placed.blockX + 0.5 - 27.5,
        placed.blockY + 0.5 - 50
      );

      expect(distFromTown).toBeLessThanOrEqual(7.0);
      crowdedTown.push(placed);
    }

    // Stress-test a heavily grown 50-building town: relocated altars must still sit near town with zero overlaps
    for (let i = 0; i < 40; i += 1) {
      const next = findWellClusteredBuildingBlock(crowdedTown, {
        spriteKey: 'cottage',
      });

      expect(next).not.toBeNull();
      crowdedTown.push({
        id: `stress_house_${i}`,
        spriteKey: 'cottage',
        blockX: next!.blockX,
        blockY: next!.blockY,
        drawWidth: 300,
      });
    }

    const megaTownWithoutAltars = crowdedTown.filter(
      (b) => !b.spriteKey.startsWith('altar')
    );

    for (const altar of starterAltars) {
      const safe = resolveSafeAltarBlock(altar, megaTownWithoutAltars);

      const placed: ValleyBuildingPlacement = {
        ...altar,
        blockX: safe.blockX,
        blockY: safe.blockY,
      };

      expect(doesBuildingOverlapAnyOther(placed, megaTownWithoutAltars)).toBe(
        false
      );
      expect(isBlockOverlappingLake(placed.blockX, placed.blockY)).toBe(false);

      const distFromTown = Math.hypot(
        placed.blockX + 0.5 - 27.5,
        placed.blockY + 0.5 - 50
      );

      expect(distFromTown).toBeLessThanOrEqual(8.5);
      megaTownWithoutAltars.push(placed);
    }
  });
});
