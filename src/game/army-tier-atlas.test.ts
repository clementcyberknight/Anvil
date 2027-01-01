import { existsSync } from 'node:fs';
import path from 'node:path';
import { describe, expect, test } from 'bun:test';
import sharp from 'sharp';

import {
  ARMY_ACTION_ATLAS_HEIGHT,
  ARMY_ACTION_ATLAS_WIDTH,
  ARMY_ATTACK_FRAMES,
  ARMY_MOVE_FRAMES,
} from '@/game/army-action-atlas';
import {
  ARMY_EVOLUTION_MILESTONES,
  ARMY_TIER_ATLAS_HEIGHT,
  ARMY_TIER_ATLAS_WIDTH,
  ARMY_TIER_FRAMES,
  getArmyTierVisualLabel,
  getNextArmyEvolutionMilestone,
  resolveArmyUnitVisualTier,
} from '@/game/army-tier-atlas';
import {
  createRaidBattleState,
  deployRaidUnit,
  RIVAL_TOWNS,
  stepRaidBattleInPlace,
} from '@/game/raid-engine';
import {
  ARMY_UNIT_SPECS,
  clampArmyUpgradeLevel,
  computeArmyTreasuryBudget,
  getArmyAttackMultiplier,
  getArmyHpMultiplier,
  getArmyUnitSpec,
  getArmyUpgradePreviewCost,
  MAX_ARMY_UPGRADE_LEVEL,
  type RaidUnitKey,
} from '@/game/town-governance';

const ALL_SOLDIER_KEYS: readonly RaidUnitKey[] = [
  'shieldguard',
  'axeman',
  'archer',
  'rogue',
  'ram',
  'mystic',
  'apothecary',
];

describe('army-tier-atlas & Lv 10 army scaling', () => {
  test('resolveArmyUnitVisualTier maps levels to milestones 1, 3, 5, 7, 10', () => {
    expect(resolveArmyUnitVisualTier(-5)).toBe(1);
    expect(resolveArmyUnitVisualTier(0)).toBe(1);
    expect(resolveArmyUnitVisualTier(Number.NaN)).toBe(1);
    expect(resolveArmyUnitVisualTier(1)).toBe(1);
    expect(resolveArmyUnitVisualTier(2)).toBe(1);
    expect(resolveArmyUnitVisualTier(3)).toBe(3);
    expect(resolveArmyUnitVisualTier(4)).toBe(3);
    expect(resolveArmyUnitVisualTier(5)).toBe(5);
    expect(resolveArmyUnitVisualTier(6)).toBe(5);
    expect(resolveArmyUnitVisualTier(7)).toBe(7);
    expect(resolveArmyUnitVisualTier(8)).toBe(7);
    expect(resolveArmyUnitVisualTier(9)).toBe(7);
    expect(resolveArmyUnitVisualTier(10)).toBe(10);
    expect(resolveArmyUnitVisualTier(99)).toBe(10);
  });

  test('getNextArmyEvolutionMilestone returns next visual milestone or null at Lv 10', () => {
    expect(getNextArmyEvolutionMilestone(1)).toBe(3);
    expect(getNextArmyEvolutionMilestone(2)).toBe(3);
    expect(getNextArmyEvolutionMilestone(3)).toBe(5);
    expect(getNextArmyEvolutionMilestone(4)).toBe(5);
    expect(getNextArmyEvolutionMilestone(5)).toBe(7);
    expect(getNextArmyEvolutionMilestone(6)).toBe(7);
    expect(getNextArmyEvolutionMilestone(7)).toBe(10);
    expect(getNextArmyEvolutionMilestone(8)).toBe(10);
    expect(getNextArmyEvolutionMilestone(9)).toBe(10);
    expect(getNextArmyEvolutionMilestone(10)).toBeNull();
    expect(getNextArmyEvolutionMilestone(15)).toBeNull();
  });

  test('getArmyTierVisualLabel returns readable tier titles for all visual tiers', () => {
    expect(getArmyTierVisualLabel(1)).toBe('Recruit');
    expect(getArmyTierVisualLabel(3)).toBe('Iron Veteran');
    expect(getArmyTierVisualLabel(5)).toBe('Frost Champion');
    expect(getArmyTierVisualLabel(7)).toBe('Gilded Warlord');
    expect(getArmyTierVisualLabel(10)).toBe('Mythic Sovereign');
  });

  test('all 28 evolved soldier frames fit strictly within atlas bounds with unique coords', () => {
    const seenCoords = new Set<string>();
    let totalFrames = 0;

    for (let u = 0; u < ALL_SOLDIER_KEYS.length; u += 1) {
      const unitKey = ALL_SOLDIER_KEYS[u];
      const unitFrames = ARMY_TIER_FRAMES[unitKey];

      for (let m = 0; m < ARMY_EVOLUTION_MILESTONES.length; m += 1) {
        const tier = ARMY_EVOLUTION_MILESTONES[m];
        const frame = unitFrames[tier];

        expect(frame.width).toBeGreaterThan(0);
        expect(frame.height).toBeGreaterThan(0);
        expect(frame.x).toBeGreaterThanOrEqual(0);
        expect(frame.y).toBeGreaterThanOrEqual(0);
        expect(frame.x + frame.width).toBeLessThanOrEqual(ARMY_TIER_ATLAS_WIDTH);
        expect(frame.y + frame.height).toBeLessThanOrEqual(
          ARMY_TIER_ATLAS_HEIGHT
        );

        const coordKey = `${frame.x},${frame.y}`;

        expect(seenCoords.has(coordKey)).toBe(false);
        seenCoords.add(coordKey);
        totalFrames += 1;
      }
    }

    expect(totalFrames).toBe(28);
    expect(ARMY_UNIT_SPECS.length).toBe(ALL_SOLDIER_KEYS.length);
  });

  test('clampArmyUpgradeLevel clamps cleanly to 1..10', () => {
    expect(MAX_ARMY_UPGRADE_LEVEL).toBe(10);
    expect(clampArmyUpgradeLevel(undefined)).toBe(1);
    expect(clampArmyUpgradeLevel(Number.NaN)).toBe(1);
    expect(clampArmyUpgradeLevel(-3)).toBe(1);
    expect(clampArmyUpgradeLevel(0)).toBe(1);
    expect(clampArmyUpgradeLevel(1)).toBe(1);
    expect(clampArmyUpgradeLevel(5.9)).toBe(5);
    expect(clampArmyUpgradeLevel(10)).toBe(10);
    expect(clampArmyUpgradeLevel(42)).toBe(10);
  });

  test('getArmyAttackMultiplier (+18%/lv) and getArmyHpMultiplier (+14%/lv) scale Lv 1..10', () => {
    expect(getArmyAttackMultiplier(undefined)).toBeCloseTo(1.0, 6);
    expect(getArmyAttackMultiplier(1)).toBeCloseTo(1.0, 6);
    expect(getArmyAttackMultiplier(2)).toBeCloseTo(1.18, 6);
    expect(getArmyAttackMultiplier(5)).toBeCloseTo(1.72, 6);
    expect(getArmyAttackMultiplier(10)).toBeCloseTo(2.62, 6);
    expect(getArmyAttackMultiplier(99)).toBeCloseTo(2.62, 6);

    expect(getArmyHpMultiplier(undefined)).toBeCloseTo(1.0, 6);
    expect(getArmyHpMultiplier(1)).toBeCloseTo(1.0, 6);
    expect(getArmyHpMultiplier(2)).toBeCloseTo(1.14, 6);
    expect(getArmyHpMultiplier(5)).toBeCloseTo(1.56, 6);
    expect(getArmyHpMultiplier(10)).toBeCloseTo(2.26, 6);
    expect(getArmyHpMultiplier(99)).toBeCloseTo(2.26, 6);
  });

  test('getArmyUpgradePreviewCost scales across Lv 1..9 and returns zeroed maxLevel at Lv 10', () => {
    for (let u = 0; u < ALL_SOLDIER_KEYS.length; u += 1) {
      const unitKey = ALL_SOLDIER_KEYS[u];
      const spec = getArmyUnitSpec(unitKey);

      for (let lv = 1; lv <= 9; lv += 1) {
        const cost = getArmyUpgradePreviewCost(unitKey, lv);

        expect(cost.maxLevel).toBe(false);
        expect(cost.fc).toBe(Math.floor(spec.coinCost * 6 * lv));
        expect(cost.food).toBe(2 * lv);
      }

      const maxCost = getArmyUpgradePreviewCost(unitKey, 10);

      expect(maxCost).toEqual({ fc: 0, food: 0, maxLevel: true });
      expect(getArmyUpgradePreviewCost(unitKey, 25)).toEqual({
        fc: 0,
        food: 0,
        maxLevel: true,
      });
    }
  });

  test('computeArmyTreasuryBudget increases warband power when armyUpgrades are provided', () => {
    const warband = [{ unitKey: 'shieldguard' as const, count: 2 }];
    const baseBudget = computeArmyTreasuryBudget(warband, 500);

    const lv10Budget = computeArmyTreasuryBudget(warband, 500, {
      shieldguard: 10,
    });

    expect(baseBudget.totalUnits).toBe(2);
    expect(lv10Budget.totalUnits).toBe(2);
    expect(lv10Budget.totalPower).toBeGreaterThan(baseBudget.totalPower * 2);
  });

  test('compiled WebP atlases & HUD icons exist on disk, match exact manifest dimensions, and contain real non-transparent pixels in every frame', async () => {
    const root = process.cwd();

    const tiersPath = path.join(
      root,
      'assets',
      'villager-asset',
      'compiled',
      'army-tiers-atlas.webp'
    );

    const actionsPath = path.join(
      root,
      'assets',
      'villager-asset',
      'compiled',
      'army-actions-atlas.webp'
    );

    const hudIcons = [
      path.join(
        root,
        'assets',
        'resource-asset',
        'compiled',
        'icon-scout-return-home.webp'
      ),
      path.join(
        root,
        'assets',
        'resource-asset',
        'compiled',
        'icon-scout-attack-raid.webp'
      ),
      path.join(
        root,
        'assets',
        'resource-asset',
        'compiled',
        'icon-hearth-crown-shop.webp'
      ),
    ];

    expect(existsSync(tiersPath)).toBe(true);
    expect(existsSync(actionsPath)).toBe(true);

    for (let i = 0; i < hudIcons.length; i += 1) {
      expect(existsSync(hudIcons[i])).toBe(true);
      const meta = await sharp(hudIcons[i]).metadata();

      expect(meta.format).toBe('webp');
      expect(meta.width).toBe(192);
      expect(meta.height).toBe(192);
    }

    const tiersRaw = await sharp(tiersPath)
      .ensureAlpha()
      .raw()
      .toBuffer({ resolveWithObject: true });

    expect(tiersRaw.info.width).toBe(ARMY_TIER_ATLAS_WIDTH);
    expect(tiersRaw.info.height).toBe(ARMY_TIER_ATLAS_HEIGHT);

    // Every one of the 28 evolved frames must have substantial visible artwork (> 500 opaque pixels)
    for (let u = 0; u < ALL_SOLDIER_KEYS.length; u += 1) {
      const unitKey = ALL_SOLDIER_KEYS[u];

      for (let m = 0; m < ARMY_EVOLUTION_MILESTONES.length; m += 1) {
        const tier = ARMY_EVOLUTION_MILESTONES[m];
        const frame = ARMY_TIER_FRAMES[unitKey][tier];
        let opaqueCount = 0;

        for (let y = frame.y; y < frame.y + frame.height; y += 2) {
          for (let x = frame.x; x < frame.x + frame.width; x += 2) {
            if (tiersRaw.data[(y * tiersRaw.info.width + x) * 4 + 3] > 128) {
              opaqueCount += 1;
            }
          }
        }

        expect(opaqueCount).toBeGreaterThan(500);
      }
    }

    const actionsRaw = await sharp(actionsPath)
      .ensureAlpha()
      .raw()
      .toBuffer({ resolveWithObject: true });

    expect(actionsRaw.info.width).toBe(ARMY_ACTION_ATLAS_WIDTH);
    expect(actionsRaw.info.height).toBe(ARMY_ACTION_ATLAS_HEIGHT);
    expect(ARMY_ACTION_ATLAS_WIDTH).toBeLessThanOrEqual(2048);
    expect(ARMY_ACTION_ATLAS_HEIGHT).toBeLessThanOrEqual(2048);

    const actionMaps = [ARMY_ATTACK_FRAMES, ARMY_MOVE_FRAMES] as const;
    const seenActionCoords = new Set<string>();
    let totalActionFrames = 0;

    for (let a = 0; a < actionMaps.length; a += 1) {
      const actionMap = actionMaps[a];

      for (let u = 0; u < ALL_SOLDIER_KEYS.length; u += 1) {
        const unitKey = ALL_SOLDIER_KEYS[u];
        const unitActions = actionMap[unitKey];

        expect(unitActions).toBeDefined();

        if (unitActions !== undefined) {
          for (let m = 0; m < ARMY_EVOLUTION_MILESTONES.length; m += 1) {
            const tier = ARMY_EVOLUTION_MILESTONES[m];
            const frame = unitActions[tier];

            expect(frame.x + frame.width).toBeLessThanOrEqual(
              ARMY_ACTION_ATLAS_WIDTH
            );
            expect(frame.y + frame.height).toBeLessThanOrEqual(
              ARMY_ACTION_ATLAS_HEIGHT
            );

            const coordKey = `${frame.x},${frame.y}`;

            expect(seenActionCoords.has(coordKey)).toBe(false);
            seenActionCoords.add(coordKey);
            totalActionFrames += 1;

            let opaqueCount = 0;

            for (let y = frame.y; y < frame.y + frame.height; y += 2) {
              for (let x = frame.x; x < frame.x + frame.width; x += 2) {
                if (
                  actionsRaw.data[(y * actionsRaw.info.width + x) * 4 + 3] > 128
                ) {
                  opaqueCount += 1;
                }
              }
            }

            expect(opaqueCount).toBeGreaterThan(500);
          }
        }
      }
    }

    expect(totalActionFrames).toBe(56);
  });

  test('200-tick live client raid simulation: Lv 10 evolved units populate upgradeLevel, animate move/attack, and out-damage Lv 1', () => {
    const rival = RIVAL_TOWNS[0];

    const warband = [
      { unitKey: 'shieldguard' as const, count: 2 },
      { unitKey: 'axeman' as const, count: 2 },
      { unitKey: 'ram' as const, count: 1 },
    ];

    let lv1Battle = createRaidBattleState(rival, warband, 'PLAYER', {
      shieldguard: 1,
      axeman: 1,
      ram: 1,
    });

    let lv10Battle = createRaidBattleState(rival, warband, 'PLAYER', {
      shieldguard: 10,
      axeman: 10,
      ram: 10,
    });

    const deployCoords: readonly (readonly [RaidUnitKey, number, number])[] = [
      ['shieldguard', 240, 820],
      ['shieldguard', 320, 820],
      ['axeman', 280, 840],
      ['axeman', 360, 840],
      ['ram', 300, 860],
    ];

    for (let i = 0; i < deployCoords.length; i += 1) {
      const [key, x, y] = deployCoords[i];

      lv1Battle = deployRaidUnit(lv1Battle, key, x, y);
      lv10Battle = deployRaidUnit(lv10Battle, key, x, y);
    }

    const lv10Attackers = lv10Battle.units.filter((u) => u.side === 'ATTACKER');

    expect(lv10Attackers.length).toBe(5);

    for (let i = 0; i < lv10Attackers.length; i += 1) {
      expect(lv10Attackers[i].upgradeLevel).toBe(10);
    }

    let sawMovement = false;
    let sawAttackPulse = false;

    for (let tick = 0; tick < 200; tick += 1) {
      stepRaidBattleInPlace(lv1Battle, 0.05);
      stepRaidBattleInPlace(lv10Battle, 0.05);

      for (let i = 0; i < lv10Battle.units.length; i += 1) {
        const u = lv10Battle.units[i];

        expect(Number.isFinite(u.x)).toBe(true);
        expect(Number.isFinite(u.y)).toBe(true);
        expect(Number.isFinite(u.hp)).toBe(true);

        if (u.side === 'ATTACKER' && u.isMoving && u.walkPhase > 1) {
          sawMovement = true;
        }

        if (u.side === 'ATTACKER' && u.attackPulse > 0) {
          sawAttackPulse = true;
        }
      }
    }

    expect(sawMovement).toBe(true);
    expect(sawAttackPulse).toBe(true);

    const sumRemainingHp = (b: typeof lv1Battle): number => {
      let total = 0;

      for (let i = 0; i < b.buildings.length; i += 1) {
        total += Math.max(0, b.buildings[i].hp);
      }

      return total;
    };

    expect(sumRemainingHp(lv10Battle)).toBeLessThan(sumRemainingHp(lv1Battle));
  });
});
