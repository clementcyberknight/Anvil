import { describe, expect, test } from 'bun:test';

import {
  clampRaidCamera,
  computeInitialRaidCamera,
  formatRaidTimer,
  screenToRaidWorld,
} from '@/game/raid-camera';
import {
  createRaidBattleState,
  deployRaidUnit,
  RAID_ARENA_HEIGHT,
  RAID_ARENA_WIDTH,
  RAID_DURATION_SEC,
  type RivalTownBlueprint,
  stepRaidBattleInPlace,
} from '@/game/raid-engine';

describe('Raid 90s Duration, Camera Zoom/Pan/Tap, and Catapult Flying Stone', () => {
  test('1. Raid duration is 90 seconds (1.5 minutes) and timer formats mm:ss and ss cleanly', () => {
    expect(RAID_DURATION_SEC).toBe(90);
    expect(formatRaidTimer(90)).toBe('1:30');
    expect(formatRaidTimer(65)).toBe('1:05');
    expect(formatRaidTimer(60)).toBe('1:00');
    expect(formatRaidTimer(59)).toBe('59s');
    expect(formatRaidTimer(9)).toBe('9s');
    expect(formatRaidTimer(0)).toBe('0s');
    expect(formatRaidTimer(-5)).toBe('0s');
  });

  test('2. Camera bounds, pinch zoom clamping, pan clamping, and screen-to-world tap conversion', () => {
    const bounds = computeInitialRaidCamera(390, 844);

    expect(bounds.minScale).toBeGreaterThan(0.2);
    expect(bounds.initialScale).toBeGreaterThanOrEqual(bounds.minScale);
    expect(bounds.initialScale).toBeLessThanOrEqual(bounds.maxScale);
    expect(bounds.maxScale).toBeGreaterThan(bounds.initialScale);

    // Overshooting zoom clamps cleanly to [minScale, maxScale]
    const overZoom = clampRaidCamera(
      0,
      0,
      99,
      390,
      844,
      bounds.minScale,
      bounds.maxScale
    );

    expect(overZoom.scale).toBe(bounds.maxScale);

    const underZoom = clampRaidCamera(
      0,
      0,
      0.01,
      390,
      844,
      bounds.minScale,
      bounds.maxScale
    );

    expect(underZoom.scale).toBe(bounds.minScale);

    // Screen-to-world maps zoomed/panned tap to exact arena coordinate
    const pt = screenToRaidWorld(250, 400, -100, -50, 1.5);

    expect(pt.worldX).toBeCloseTo((250 - -100) / 1.5, 4);
    expect(pt.worldY).toBeCloseTo((400 - -50) / 1.5, 4);

    // Out-of-bounds taps clamp safely inside arena perimeter
    const clampedMin = screenToRaidWorld(-9999, -9999, 0, 0, 1);

    expect(clampedMin.worldX).toBe(24);
    expect(clampedMin.worldY).toBe(24);

    const clampedMax = screenToRaidWorld(9999, 9999, 0, 0, 1);

    expect(clampedMax.worldX).toBe(RAID_ARENA_WIDTH - 24);
    expect(clampedMax.worldY).toBe(RAID_ARENA_HEIGHT - 24);
  });

  test('3. Snowball Catapult fires slow-arcing flying stone (#CBD5E1) with 72px AoE splash damage', () => {
    const catapultTown: RivalTownBlueprint = {
      id: 'test_catapult_town',
      name: 'Stonepeak',
      tier: 2,
      subtitle: 'Catapult Test',
      lootableTreasuryFc: 500,
      totalLootCoins: 500,
      totalLootFish: 2,
      totalLootFirewood: 2,
      defenderGuardCount: 0,
      buildings: [
        {
          id: 'cat_1',
          spriteKey: 'snowballCatapult',
          label: 'Snowball Catapult',
          x: 450,
          y: 420,
          drawWidth: 132,
          maxHp: 500,
          hp: 500,
          isDefense: true,
          isLootBuilding: false,
          isTownHall: false,
          attackRange: 295,
          attackDps: 40,
          lootCoins: 0,
          lootFish: 0,
          lootFirewood: 0,
          cooldownSec: 0,
        },
        {
          id: 'hall_1',
          spriteKey: 'townHall',
          label: 'Stonepeak Hall',
          x: 450,
          y: 250,
          drawWidth: 190,
          maxHp: 600,
          hp: 600,
          isDefense: false,
          isLootBuilding: true,
          isTownHall: true,
          attackRange: 0,
          attackDps: 0,
          lootCoins: 0,
          lootFish: 2,
          lootFirewood: 2,
          cooldownSec: 0,
        },
      ],
    };

    let battle = createRaidBattleState(
      catapultTown,
      [{ unitKey: 'shieldguard', count: 3 }],
      'PLAYER'
    );

    expect(battle.remainingSec).toBe(90);

    // Deploy 2 clustered Shieldguards in range + 1 far Shieldguard outside splash radius
    battle = deployRaidUnit(battle, 'shieldguard', 450, 620);
    battle = deployRaidUnit(battle, 'shieldguard', 475, 635); // within 72px splash of first
    battle = deployRaidUnit(battle, 'shieldguard', 240, 620); // 210px away — outside splash

    const initialHp = battle.units[0].maxHp;

    stepRaidBattleInPlace(battle, 0.05);

    // Catapult should have fired a flying stone projectile
    const stoneProj = battle.projectiles.find((p) => p.color === '#CBD5E1');

    expect(stoneProj).toBeDefined();
    expect(battle.buildings[0].cooldownSec).toBeCloseTo(1.65, 2);

    // Primary target takes 1.45x attackDps (58), nearby clustered ally takes 0.8x splash (32), far ally untouched
    expect(battle.units[0].hp).toBeCloseTo(initialHp - 58, 1);
    expect(battle.units[1].hp).toBeCloseTo(initialHp - 32, 1);
    expect(battle.units[2].hp).toBe(initialHp);

    // Next tick advances the flying stone at 2.15/sec so the parabolic arc stays clearly visible
    stepRaidBattleInPlace(battle, 0.1);
    expect(battle.projectiles.length).toBeGreaterThanOrEqual(1);
    expect(battle.projectiles[0].progress).toBeCloseTo(0.215, 2);
  });
});
