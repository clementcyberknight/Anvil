export type BuildingLevel = 1 | 2 | 3 | 4 | 5;

export const BUILDING_MIN_LEVEL: BuildingLevel = 1;
export const BUILDING_MAX_LEVEL: BuildingLevel = 5;

export interface BuildingUpgradeTierSpec {
  readonly level: BuildingLevel;
  readonly upgradeCostFc: number;
  readonly upgradeDurationSec: number;
  readonly upgradeDurationMs: number;
  readonly bonusWorkers: number;
  readonly capacityMultiplier: number;
  readonly attractionWeight: number;
}

export const BUILDING_UPGRADE_TIERS: readonly BuildingUpgradeTierSpec[] = [
  {
    level: 1,
    upgradeCostFc: 0,
    upgradeDurationSec: 0,
    upgradeDurationMs: 0,
    bonusWorkers: 0,
    capacityMultiplier: 1.0,
    attractionWeight: 1.0,
  },
  {
    level: 2,
    upgradeCostFc: 120,
    upgradeDurationSec: 15,
    upgradeDurationMs: 15_000,
    bonusWorkers: 2,
    capacityMultiplier: 1.5,
    attractionWeight: 1.6,
  },
  {
    level: 3,
    upgradeCostFc: 240,
    upgradeDurationSec: 25,
    upgradeDurationMs: 25_000,
    bonusWorkers: 4,
    capacityMultiplier: 2.2,
    attractionWeight: 2.4,
  },
  {
    level: 4,
    upgradeCostFc: 420,
    upgradeDurationSec: 35,
    upgradeDurationMs: 35_000,
    bonusWorkers: 6,
    capacityMultiplier: 3.0,
    attractionWeight: 3.5,
  },
  {
    level: 5,
    upgradeCostFc: 680,
    upgradeDurationSec: 45,
    upgradeDurationMs: 45_000,
    bonusWorkers: 8,
    capacityMultiplier: 4.0,
    attractionWeight: 5.0,
  },
] as const;

export interface BuildingUpgradeEligibility {
  readonly eligible: boolean;
  readonly shortfallFc: number;
  readonly reason: string | null;
}

export function clampBuildingLevel(
  rawLevel: number | null | undefined,
): BuildingLevel {
  if (
    rawLevel === undefined ||
    rawLevel === null ||
    !Number.isFinite(rawLevel)
  ) {
    return 1;
  }

  const rounded = Math.floor(rawLevel);

  if (rounded <= 1) {
    return 1;
  }

  if (rounded === 2) {
    return 2;
  }

  if (rounded === 3) {
    return 3;
  }

  if (rounded === 4) {
    return 4;
  }

  return 5;
}

export function getBuildingTierSpec(
  level: number | null | undefined,
): BuildingUpgradeTierSpec {
  const clamped = clampBuildingLevel(level);

  return BUILDING_UPGRADE_TIERS[clamped - 1];
}

export function getNextBuildingUpgradeSpec(
  currentLevel: number | null | undefined,
): BuildingUpgradeTierSpec | null {
  const clamped = clampBuildingLevel(currentLevel);

  if (clamped >= BUILDING_MAX_LEVEL) {
    return null;
  }

  return BUILDING_UPGRADE_TIERS[clamped];
}

export function isBuildingActivelyUpgrading(
  pendingUpgradeLevel: number | null | undefined,
  upgradeCompleteAtMs: number | null | undefined,
  nowMs: number,
): boolean {
  return (
    pendingUpgradeLevel !== undefined &&
    pendingUpgradeLevel !== null &&
    pendingUpgradeLevel > BUILDING_MIN_LEVEL &&
    upgradeCompleteAtMs !== undefined &&
    upgradeCompleteAtMs !== null &&
    Number.isFinite(upgradeCompleteAtMs) &&
    upgradeCompleteAtMs > nowMs
  );
}

export function formatUpgradeRemainingLabel(
  upgradeCompleteAtMs: number | null | undefined,
  nowMs: number,
): string {
  if (
    upgradeCompleteAtMs === undefined ||
    upgradeCompleteAtMs === null ||
    !Number.isFinite(upgradeCompleteAtMs)
  ) {
    return 'Completing...';
  }

  const remainingMs = upgradeCompleteAtMs - nowMs;

  if (remainingMs <= 0) {
    return 'Completing...';
  }

  const totalSec = Math.ceil(remainingMs / 1000);

  if (totalSec < 60) {
    return `${totalSec}s left`;
  }

  const mins = Math.floor(totalSec / 60);
  const secs = totalSec % 60;

  return secs > 0 ? `${mins}m ${secs}s left` : `${mins}m left`;
}

export function computeUpgradeProgressRatio(
  upgradeStartedAtMs: number | null | undefined,
  upgradeCompleteAtMs: number | null | undefined,
  fallbackDurationMs: number,
  nowMs: number,
): number {
  if (
    upgradeCompleteAtMs === undefined ||
    upgradeCompleteAtMs === null ||
    !Number.isFinite(upgradeCompleteAtMs)
  ) {
    return 1;
  }

  if (nowMs >= upgradeCompleteAtMs) {
    return 1;
  }

  const safeStart =
    upgradeStartedAtMs !== undefined &&
    upgradeStartedAtMs !== null &&
    Number.isFinite(upgradeStartedAtMs)
      ? upgradeStartedAtMs
      : upgradeCompleteAtMs - Math.max(1000, fallbackDurationMs);

  const span = upgradeCompleteAtMs - safeStart;

  if (span <= 0) {
    return 1;
  }

  return Math.max(0, Math.min(1, (nowMs - safeStart) / span));
}

export function evaluateBuildingUpgradeEligibility(
  currentLevel: number | null | undefined,
  availableCoinsFc: number,
  isUpgrading: boolean,
): BuildingUpgradeEligibility {
  if (isUpgrading) {
    return {
      eligible: false,
      shortfallFc: 0,
      reason: 'Upgrade already in progress.',
    };
  }

  const nextSpec = getNextBuildingUpgradeSpec(currentLevel);

  if (nextSpec === null) {
    return {
      eligible: false,
      shortfallFc: 0,
      reason: 'Building is already at max tier (Lv.5).',
    };
  }

  const safeCoins = Number.isFinite(availableCoinsFc)
    ? Math.max(0, Math.floor(availableCoinsFc))
    : 0;

  if (safeCoins < nextSpec.upgradeCostFc) {
    const shortfallFc = nextSpec.upgradeCostFc - safeCoins;

    return {
      eligible: false,
      shortfallFc,
      reason: `Need ${shortfallFc} more FC to upgrade to Lv.${nextSpec.level}.`,
    };
  }

  return {
    eligible: true,
    shortfallFc: 0,
    reason: null,
  };
}
