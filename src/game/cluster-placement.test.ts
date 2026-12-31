import { describe, expect, test } from 'bun:test';

import {
  doesBuildingOverlapAnyOther,
  findTownClusteredBuildingBlock,
  isPlannerPlotValid,
  PLANNER_DEFAULT_HALL_X,
  PLANNER_DEFAULT_HALL_Y,
  resolveSafeAltarBlock,
  resolveTownHallAnchor,
} from '@/game/cluster-placement';
import {
  createStarterValleyTrees,
  DEFAULT_VALLEY_PROPS,
  getBuildingTileBounds,
  isBlockOverlappingLake,
  isPlazaWellTile,
  type TownBuildingSpriteKey,
  VALLEY_STARTER_BUILDINGS,
  type ValleyBuildingPlacement,
  type ValleyPropPlacement,
} from '@/game/valley-zones';

describe('Unified Town-Centered Concentric-Ring Building Placement Algorithm', () => {
  test('1. 40 consecutive buildings cluster radially around Town Hall with zero overlaps and respect dynamic well & lake', () => {
    const buildings: ValleyBuildingPlacement[] = [...VALLEY_STARTER_BUILDINGS];
    const placedCoords = new Set<string>();

    for (let i = 0; i < buildings.length; i += 1) {
      placedCoords.add(`${buildings[i].blockX}_${buildings[i].blockY}`);
    }

    const hall = resolveTownHallAnchor(buildings);

    expect(hall.blockX).toBe(27);
    expect(hall.blockY).toBe(46);
    expect(resolveTownHallAnchor([])).toEqual({
      blockX: PLANNER_DEFAULT_HALL_X,
      blockY: PLANNER_DEFAULT_HALL_Y,
    });

    const distances: number[] = [];
    let northCount = 0;
    let southCount = 0;
    let eastCount = 0;
    let westCount = 0;

    for (let i = 0; i < 40; i += 1) {
      const spriteKey: TownBuildingSpriteKey =
        i % 5 === 0
          ? 'guardWatchtower'
          : i % 3 === 0
            ? 'bakery'
            : 'cottage';

      const plot = findTownClusteredBuildingBlock(buildings, {
        spriteKey,
        props: DEFAULT_VALLEY_PROPS,
      });

      expect(plot).not.toBeNull();

      if (plot === null) {
        continue;
      }

      const key = `${plot.blockX}_${plot.blockY}`;

      expect(placedCoords.has(key)).toBe(false);
      expect(isBlockOverlappingLake(plot.blockX, plot.blockY)).toBe(false);

      const placedBounds = getBuildingTileBounds({
        spriteKey,
        blockX: plot.blockX,
        blockY: plot.blockY,
      });

      for (let ty = placedBounds.minTy; ty <= placedBounds.maxTy; ty += 1) {
        for (let tx = placedBounds.minTx; tx <= placedBounds.maxTx; tx += 1) {
          expect(isPlazaWellTile(tx, ty, DEFAULT_VALLEY_PROPS)).toBe(false);
        }
      }

      expect(plot.adjacentNeighbors).toBeGreaterThanOrEqual(1);

      distances.push(plot.hallDistance);

      if (plot.blockY < hall.blockY) {
        northCount += 1;
      } else {
        southCount += 1;
      }

      if (plot.blockX < hall.blockX) {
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

    expect(innerAvg).toBeLessThan(outerAvg);
    expect(midAvg).toBeLessThan(outerAvg);

    expect(northCount).toBeGreaterThanOrEqual(8);
    expect(southCount).toBeGreaterThanOrEqual(8);
    expect(westCount).toBeGreaterThanOrEqual(8);
    expect(eastCount).toBeGreaterThanOrEqual(8);
  });

  test('2. Category zoning puts defenses in inner ring closer to Town Hall than outer housing', () => {
    const hallOnly: readonly ValleyBuildingPlacement[] = [
      {
        id: 'bld_town_hall',
        spriteKey: 'townHall',
        blockX: 27,
        blockY: 47,
        drawWidth: 360,
      },
    ];

    const defensePlot = findTownClusteredBuildingBlock(hallOnly, {
      spriteKey: 'guardWatchtower',
      props: [],
    });

    const catapultPlot = findTownClusteredBuildingBlock(hallOnly, {
      spriteKey: 'snowballCatapult',
      props: [],
    });

    const housingPlot = findTownClusteredBuildingBlock(hallOnly, {
      spriteKey: 'cottage',
      props: [],
    });

    expect(defensePlot).not.toBeNull();
    expect(catapultPlot).not.toBeNull();
    expect(housingPlot).not.toBeNull();
    expect(defensePlot!.ring).toBeLessThanOrEqual(housingPlot!.ring);
    expect(catapultPlot!.ring).toBeLessThanOrEqual(housingPlot!.ring);
    expect(defensePlot!.hallDistance).toBeLessThanOrEqual(
      housingPlot!.hallDistance,
    );
  });

  test('3. All fish buildings (fishingPier & smokehouse) anchor right beside the Fishing Lake without overlapping water', () => {
    const pierPlot = findTownClusteredBuildingBlock(VALLEY_STARTER_BUILDINGS, {
      spriteKey: 'fishingPier',
    });

    expect(pierPlot).not.toBeNull();
    expect(isBlockOverlappingLake(pierPlot!.blockX, pierPlot!.blockY)).toBe(
      false,
    );
    expect(
      Math.hypot(pierPlot!.blockX + 0.5 - 27.5, pierPlot!.blockY + 0.5 - 48),
    ).toBeLessThanOrEqual(2.5);

    const smokePlot = findTownClusteredBuildingBlock(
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
      { spriteKey: 'smokehouse' },
    );

    expect(smokePlot).not.toBeNull();
    expect(isBlockOverlappingLake(smokePlot!.blockX, smokePlot!.blockY)).toBe(
      false,
    );
    expect(
      Math.hypot(smokePlot!.blockX + 0.5 - 27.5, smokePlot!.blockY + 0.5 - 48),
    ).toBeLessThanOrEqual(3.5);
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

    const crowdedTown: ValleyBuildingPlacement[] = VALLEY_STARTER_BUILDINGS.filter(
      (b) => !b.spriteKey.startsWith('altar'),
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
      },
    );

    const starterAltars = VALLEY_STARTER_BUILDINGS.filter((b) =>
      b.spriteKey.startsWith('altar'),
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

      const distFromTown = Math.hypot(
        placed.blockX + 0.5 - PLANNER_DEFAULT_HALL_X,
        placed.blockY + 0.5 - PLANNER_DEFAULT_HALL_Y,
      );

      expect(distFromTown).toBeLessThanOrEqual(7.0);
      crowdedTown.push(placed);
    }

    for (let i = 0; i < 40; i += 1) {
      const next = findTownClusteredBuildingBlock(crowdedTown, {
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
      (b) => !b.spriteKey.startsWith('altar'),
    );

    for (const altar of starterAltars) {
      const safe = resolveSafeAltarBlock(altar, megaTownWithoutAltars);

      const placed: ValleyBuildingPlacement = {
        ...altar,
        blockX: safe.blockX,
        blockY: safe.blockY,
      };

      expect(doesBuildingOverlapAnyOther(placed, megaTownWithoutAltars)).toBe(
        false,
      );
      expect(isBlockOverlappingLake(placed.blockX, placed.blockY)).toBe(false);

      const distFromTown = Math.hypot(
        placed.blockX + 0.5 - PLANNER_DEFAULT_HALL_X,
        placed.blockY + 0.5 - PLANNER_DEFAULT_HALL_Y,
      );

      expect(distFromTown).toBeLessThanOrEqual(9.5);
      megaTownWithoutAltars.push(placed);
    }
  });

  test('5. Moving Town Hall and Stone Well props dynamically shifts concentric placements and unreserves old plaza blocks', () => {
    const movedHallBuildings: readonly ValleyBuildingPlacement[] = [
      {
        id: 'bld_town_hall',
        spriteKey: 'townHall',
        blockX: 18,
        blockY: 32,
        drawWidth: 360,
      },
    ];

    const movedAnchor = resolveTownHallAnchor(movedHallBuildings);

    expect(movedAnchor).toEqual({ blockX: 18, blockY: 32 });

    const wellAt1932: readonly ValleyPropPlacement[] = [
      {
        id: 'well_moved',
        spriteKey: 'stoneWell',
        blockX: 19,
        blockY: 32,
        drawWidth: 164,
      },
    ];

    const towerNearMovedHall = findTownClusteredBuildingBlock(
      movedHallBuildings,
      {
        spriteKey: 'guardWatchtower',
        props: wellAt1932,
      },
    );

    expect(towerNearMovedHall).not.toBeNull();
    expect(towerNearMovedHall!.ring).toBe(1);
    expect(
      towerNearMovedHall!.blockX === 19 && towerNearMovedHall!.blockY === 32,
    ).toBe(false);

    // Old default plaza (27, 50) is buildable when no stoneWell prop occupies it
    const hallNearOldPlaza: readonly ValleyBuildingPlacement[] = [
      {
        id: 'bld_town_hall',
        spriteKey: 'townHall',
        blockX: 26,
        blockY: 50,
        drawWidth: 360,
      },
      {
        id: 'occ_west',
        spriteKey: 'cottage',
        blockX: 25,
        blockY: 50,
        drawWidth: 300,
      },
      {
        id: 'occ_north',
        spriteKey: 'cottage',
        blockX: 26,
        blockY: 49,
        drawWidth: 300,
      },
      {
        id: 'occ_nw',
        spriteKey: 'cottage',
        blockX: 25,
        blockY: 49,
        drawWidth: 300,
      },
    ];

    expect(
      isPlannerPlotValid(
        27,
        50,
        hallNearOldPlaza,
        'probe_old_plaza',
        'bank',
        wellAt1932,
      ),
    ).toBe(true);
    expect(
      isPlannerPlotValid(
        27,
        50,
        hallNearOldPlaza,
        'probe_old_plaza',
        'bank',
        DEFAULT_VALLEY_PROPS,
      ),
    ).toBe(false);

    const placedAtOldPlaza = findTownClusteredBuildingBlock(hallNearOldPlaza, {
      spriteKey: 'guardWatchtower',
      props: wellAt1932,
    });

    expect(placedAtOldPlaza).not.toBeNull();
    expect(placedAtOldPlaza!.blockX).toBe(27);
    expect(placedAtOldPlaza!.blockY).toBe(50);
  });
});
