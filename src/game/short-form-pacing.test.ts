import { describe, expect, test } from 'bun:test';

import {
  GREENHOUSE_PASSIVE_CYCLE_MS as MODEL_PASSIVE_MS,
  PAYDAY_CYCLE_MS as MODEL_PAYDAY_MS,
  SEASON_DURATION_HOURS as MODEL_SEASON_HOURS,
  SHORT_FORM_OCCUPATION_COOLDOWN_MS,
} from '../../config/economy-model';
import {
  PAYDAY_CYCLE_LABEL,
  PAYDAY_CYCLE_MINUTES,
  PAYDAY_CYCLE_MS,
} from '@/game/payday-constants';
import { findWellClusteredBuildingBlock } from '@/game/cluster-placement';
import { CROP_DEFINITIONS } from '@/game/economy-engine';
import {
  GREENHOUSE_CROP_DEFINITIONS,
  GREENHOUSE_CROP_KINDS,
  GREENHOUSE_PASSIVE_CYCLE_MS,
} from '@/game/greenhouse-farm';
import {
  RANCH_ANIMAL_DEFINITIONS,
  RANCH_ANIMAL_KINDS,
} from '@/game/livestock-ranch';
import {
  isFarFromVillageCenter,
  VALLEY_BLOCK_COLS,
  VALLEY_BLOCK_ROWS,
  VALLEY_STARTER_BUILDINGS,
  type ValleyBuildingPlacement,
} from '@/game/valley-zones';

describe('Short-Form High-Velocity Timers, 2h Seasons & Multi-Ring Valley Expansion', () => {
  test('1. All client crop, passive greenhouse, livestock, payday, and season timers match short-form targets', () => {
    expect(SHORT_FORM_OCCUPATION_COOLDOWN_MS).toBe(12_000);
    expect(PAYDAY_CYCLE_MINUTES).toBe(20);
    expect(PAYDAY_CYCLE_LABEL).toBe('20m');
    expect(PAYDAY_CYCLE_MS).toBe(20 * 60_000);
    expect(MODEL_PAYDAY_MS).toBe(20 * 60_000);
    expect(MODEL_SEASON_HOURS).toBe(2);

    // Passive greenhouse = 5 min
    expect(GREENHOUSE_PASSIVE_CYCLE_MS).toBe(5 * 60_000);
    expect(MODEL_PASSIVE_MS).toBe(5 * 60_000);

    // All Greenhouse & Field crops harvest inside [8s, 15s]
    for (let i = 0; i < GREENHOUSE_CROP_KINDS.length; i += 1) {
      const kind = GREENHOUSE_CROP_KINDS[i];
      const spec = GREENHOUSE_CROP_DEFINITIONS[kind];

      expect(spec.growDurationMs).toBeGreaterThanOrEqual(8_000);
      expect(spec.growDurationMs).toBeLessThanOrEqual(15_000);
    }

    const fieldCrops = Object.values(CROP_DEFINITIONS);

    for (let i = 0; i < fieldCrops.length; i += 1) {
      const crop = fieldCrops[i];

      expect(crop.growDurationMs).toBeGreaterThanOrEqual(8_000);
      expect(crop.growDurationMs).toBeLessThanOrEqual(15_000);
    }

    // Livestock baby -> adult inside [8m, 15m] and produce inside [10m, 15m]
    for (let i = 0; i < RANCH_ANIMAL_KINDS.length; i += 1) {
      const kind = RANCH_ANIMAL_KINDS[i];
      const spec = RANCH_ANIMAL_DEFINITIONS[kind];

      expect(spec.matureDurationMs).toBeGreaterThanOrEqual(8 * 60_000);
      expect(spec.matureDurationMs).toBeLessThanOrEqual(15 * 60_000);
      expect(spec.cycleDurationMs).toBeGreaterThanOrEqual(10 * 60_000);
      expect(spec.cycleDurationMs).toBeLessThanOrEqual(15 * 60_000);
    }
  });

  test('2. Unlocked radial cluster placement cleanly places 200+ new buildings across the valley without overlap', () => {
    const placed: ValleyBuildingPlacement[] = [...VALLEY_STARTER_BUILDINGS];
    const occupiedKeys = new Set<string>();

    for (let i = 0; i < placed.length; i += 1) {
      const b = placed[i];

      occupiedKeys.add(`${b.blockX}_${b.blockY}`);
    }

    for (let n = 0; n < 200; n += 1) {
      const spriteKey =
        n % 5 === 0
          ? 'hotel'
          : n % 3 === 0
            ? 'bakery'
            : 'cottage';

      const slot = findWellClusteredBuildingBlock(placed, { spriteKey });

      expect(slot).not.toBeNull();
      expect(isFarFromVillageCenter(slot!.blockX, slot!.blockY)).toBe(false);

      const key = `${slot!.blockX}_${slot!.blockY}`;

      expect(occupiedKeys.has(key)).toBe(false);
      occupiedKeys.add(key);

      placed.push({
        id: `exp_bld_${n}`,
        spriteKey,
        blockX: slot!.blockX,
        blockY: slot!.blockY,
        drawWidth: 330,
      });
    }

    expect(placed.length).toBe(VALLEY_STARTER_BUILDINGS.length + 200);
    expect(isFarFromVillageCenter(0, 0)).toBe(true);
    expect(
      isFarFromVillageCenter(VALLEY_BLOCK_COLS - 1, VALLEY_BLOCK_ROWS - 1)
    ).toBe(true);
  });
});
