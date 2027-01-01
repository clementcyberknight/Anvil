import { describe, expect, test } from 'bun:test';

import {
  BUILDING_MAX_LEVEL,
  BUILDING_MIN_LEVEL,
  BUILDING_UPGRADE_TIERS,
  clampBuildingLevel,
  computeUpgradeProgressRatio,
  evaluateBuildingUpgradeEligibility,
  formatUpgradeRemainingLabel,
  getBuildingTierSpec,
  getNextBuildingUpgradeSpec,
  isBuildingActivelyUpgrading,
} from '@/game/building-upgrade-tiers';

describe('building-upgrade-sync tier metadata & helpers', () => {
  test('defines exact Lv 1-5 backend tier costs, durations, workers, capacity, and pull', () => {
    expect(BUILDING_MIN_LEVEL).toBe(1);
    expect(BUILDING_MAX_LEVEL).toBe(5);
    expect(BUILDING_UPGRADE_TIERS).toHaveLength(5);

    expect(getBuildingTierSpec(1)).toEqual({
      level: 1,
      upgradeCostFc: 0,
      upgradeDurationSec: 0,
      upgradeDurationMs: 0,
      bonusWorkers: 0,
      capacityMultiplier: 1.0,
      attractionWeight: 1.0,
    });

    expect(getBuildingTierSpec(2)).toEqual({
      level: 2,
      upgradeCostFc: 120,
      upgradeDurationSec: 15,
      upgradeDurationMs: 15_000,
      bonusWorkers: 2,
      capacityMultiplier: 1.5,
      attractionWeight: 1.6,
    });

    expect(getBuildingTierSpec(3)).toEqual({
      level: 3,
      upgradeCostFc: 240,
      upgradeDurationSec: 25,
      upgradeDurationMs: 25_000,
      bonusWorkers: 4,
      capacityMultiplier: 2.2,
      attractionWeight: 2.4,
    });

    expect(getBuildingTierSpec(4)).toEqual({
      level: 4,
      upgradeCostFc: 420,
      upgradeDurationSec: 35,
      upgradeDurationMs: 35_000,
      bonusWorkers: 6,
      capacityMultiplier: 3.0,
      attractionWeight: 3.5,
    });

    expect(getBuildingTierSpec(5)).toEqual({
      level: 5,
      upgradeCostFc: 680,
      upgradeDurationSec: 45,
      upgradeDurationMs: 45_000,
      bonusWorkers: 8,
      capacityMultiplier: 4.0,
      attractionWeight: 5.0,
    });
  });

  test('clampBuildingLevel handles null, undefined, NaN, out-of-range, and decimals', () => {
    expect(clampBuildingLevel(undefined)).toBe(1);
    expect(clampBuildingLevel(null)).toBe(1);
    expect(clampBuildingLevel(Number.NaN)).toBe(1);
    expect(clampBuildingLevel(0)).toBe(1);
    expect(clampBuildingLevel(-3)).toBe(1);
    expect(clampBuildingLevel(2.9)).toBe(2);
    expect(clampBuildingLevel(5)).toBe(5);
    expect(clampBuildingLevel(99)).toBe(5);
  });

  test('getNextBuildingUpgradeSpec returns next tier or null at Lv 5', () => {
    expect(getNextBuildingUpgradeSpec(1)?.level).toBe(2);
    expect(getNextBuildingUpgradeSpec(1)?.upgradeCostFc).toBe(120);
    expect(getNextBuildingUpgradeSpec(4)?.level).toBe(5);
    expect(getNextBuildingUpgradeSpec(4)?.upgradeCostFc).toBe(680);
    expect(getNextBuildingUpgradeSpec(5)).toBeNull();
    expect(getNextBuildingUpgradeSpec(9)).toBeNull();
  });

  test('isBuildingActivelyUpgrading checks pending level and future completion timestamp', () => {
    expect(isBuildingActivelyUpgrading(2, 10_000, 5_000)).toBe(true);
    expect(isBuildingActivelyUpgrading(2, 5_000, 5_000)).toBe(false);
    expect(isBuildingActivelyUpgrading(2, 4_000, 5_000)).toBe(false);
    expect(isBuildingActivelyUpgrading(null, 10_000, 5_000)).toBe(false);
    expect(isBuildingActivelyUpgrading(1, 10_000, 5_000)).toBe(false);
  });

  test('formatUpgradeRemainingLabel formats seconds, minutes, and completion cleanly', () => {
    expect(formatUpgradeRemainingLabel(null, 1_000)).toBe('Completing...');
    expect(formatUpgradeRemainingLabel(1_000, 1_000)).toBe('Completing...');
    expect(formatUpgradeRemainingLabel(13_100, 1_000)).toBe('13s left');
    expect(formatUpgradeRemainingLabel(61_000, 1_000)).toBe('1m left');
    expect(formatUpgradeRemainingLabel(76_000, 1_000)).toBe('1m 15s left');
  });

  test('computeUpgradeProgressRatio clamps smoothly between 0 and 1', () => {
    expect(computeUpgradeProgressRatio(1_000, 16_000, 15_000, 1_000)).toBe(0);
    expect(computeUpgradeProgressRatio(1_000, 16_000, 15_000, 8_500)).toBe(0.5);
    expect(computeUpgradeProgressRatio(1_000, 16_000, 15_000, 20_000)).toBe(1);
    expect(computeUpgradeProgressRatio(null, 16_000, 15_000, 8_500)).toBe(0.5);
  });

  test('evaluateBuildingUpgradeEligibility enforces funds, active state, and max tier', () => {
    expect(evaluateBuildingUpgradeEligibility(1, 120, false)).toEqual({
      eligible: true,
      shortfallFc: 0,
      reason: null,
    });

    expect(evaluateBuildingUpgradeEligibility(1, 80, false)).toEqual({
      eligible: false,
      shortfallFc: 40,
      reason: 'Need 40 more FC to upgrade to Lv.2.',
    });

    expect(evaluateBuildingUpgradeEligibility(2, 500, true)).toEqual({
      eligible: false,
      shortfallFc: 0,
      reason: 'Upgrade already in progress.',
    });

    expect(evaluateBuildingUpgradeEligibility(5, 9999, false)).toEqual({
      eligible: false,
      shortfallFc: 0,
      reason: 'Building is already at max tier (Lv.5).',
    });
  });
});
