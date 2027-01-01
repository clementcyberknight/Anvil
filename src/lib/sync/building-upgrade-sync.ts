import {
  dispatchAuthenticatedSurvivalRpc,
  type ServerBusinessLedgerPayload,
} from '@/lib/anvil-live-sync';

export {
  BUILDING_MAX_LEVEL,
  BUILDING_MIN_LEVEL,
  BUILDING_UPGRADE_TIERS,
  type BuildingLevel,
  type BuildingUpgradeEligibility,
  type BuildingUpgradeTierSpec,
  clampBuildingLevel,
  computeUpgradeProgressRatio,
  evaluateBuildingUpgradeEligibility,
  formatUpgradeRemainingLabel,
  getBuildingTierSpec,
  getNextBuildingUpgradeSpec,
  isBuildingActivelyUpgrading,
} from '@/game/building-upgrade-tiers';

export interface UpgradeBuildingRpcResult {
  readonly ok: boolean;
  readonly error?: string;
  readonly summary?: string;
  readonly buildingId?: string;
  readonly level?: number;
  readonly pendingUpgradeLevel?: number | null;
  readonly upgradeStartedAtMs?: number | null;
  readonly upgradeCompleteAtMs?: number | null;
  readonly liquidCoinsFc?: number;
  readonly treasuryFc?: number;
  readonly businesses?: readonly ServerBusinessLedgerPayload[];
}

export async function upgradeBuildingRpc(
  buildingId: string,
): Promise<UpgradeBuildingRpcResult> {
  const cleanId = buildingId.trim();

  if (cleanId.length === 0) {
    return { ok: false, error: 'Missing building ID.' };
  }

  try {
    const env = await dispatchAuthenticatedSurvivalRpc((reqId) =>
      JSON.stringify({
        type: 'UPGRADE_BUILDING',
        reqId,
        buildingId: cleanId,
      }),
    );

    return {
      ok: env.ok === true,
      error: env.error,
      summary: env.summary,
      buildingId: env.buildingId ?? cleanId,
      level: env.level,
      pendingUpgradeLevel: env.pendingUpgradeLevel,
      upgradeStartedAtMs: env.upgradeStartedAtMs,
      upgradeCompleteAtMs: env.upgradeCompleteAtMs,
      liquidCoinsFc: env.liquidCoinsFc,
      treasuryFc: env.treasuryFc,
      businesses: env.businesses,
    };
  } catch {
    return {
      ok: false,
      error: 'Offline — reconnect to start a building upgrade.',
    };
  }
}

export async function rushBuildingUpgradeRpc(
  buildingId: string,
): Promise<UpgradeBuildingRpcResult> {
  const cleanId = buildingId.trim();

  if (cleanId.length === 0) {
    return { ok: false, error: 'Missing building ID.' };
  }

  try {
    const env = await dispatchAuthenticatedSurvivalRpc((reqId) =>
      JSON.stringify({
        type: 'USE_RUSH_TOKEN',
        reqId,
        buildingId: cleanId,
      }),
    );

    return {
      ok: env.ok === true,
      error: env.error,
      summary: env.summary,
      buildingId: env.buildingId ?? cleanId,
      level: env.level,
      pendingUpgradeLevel: env.pendingUpgradeLevel,
      upgradeStartedAtMs: env.upgradeStartedAtMs,
      upgradeCompleteAtMs: env.upgradeCompleteAtMs,
      liquidCoinsFc: env.liquidCoinsFc,
      treasuryFc: env.treasuryFc,
      businesses: env.businesses,
    };
  } catch {
    return {
      ok: false,
      error: 'Offline — reconnect to use a Rush Token.',
    };
  }
}
