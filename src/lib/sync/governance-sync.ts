import {
  type BackendPricingItemId,
  dispatchAuthenticatedSurvivalRpc,
  type MayorContenderPayload,
  type NextUpgradeCostsPayload,
  type RaidDefenseUpgradeKey,
  type TownArmyUpgradesMap,
  type TownDefenseUpgradesMap,
  type TownMunicipalFinancePayload,
  type UpgradeArmyUnitClientMessage,
  type UpgradeDefenseClientMessage,
} from '@/lib/anvil-live-sync';
import {
  type ArmyUnitKey,
  MAX_BUSINESS_TAX_PCT,
  MIN_BUSINESS_TAX_PCT,
  type OfficeHolder,
} from '@/game/town-governance';
import type { VillagerRoleKey } from '@/game/villager-atlas';

export async function trainArmyUnitRpc(unitKey: ArmyUnitKey): Promise<{
  readonly ok: boolean;
  readonly summaryHeadline?: string;
  readonly trainedArmyUnits?: Readonly<Partial<Record<ArmyUnitKey, number>>>;
  readonly error?: string;
}> {
  try {
    const env = await dispatchAuthenticatedSurvivalRpc((reqId) =>
      JSON.stringify({
        type: 'TRAIN_ARMY_UNIT',
        reqId,
        unitKey,
      }),
    );

    return {
      ok: env.ok === true,
      summaryHeadline: env.summaryHeadline,
      trainedArmyUnits: env.trainedArmyUnits,
      error: env.error,
    };
  } catch {
    return {
      ok: false,
      error: 'Could not sync soldier recruitment with server.',
    };
  }
}

export interface TownUpgradeRpcResult {
  readonly ok: boolean;
  readonly summaryHeadline?: string;
  readonly treasuryFc?: number;
  readonly stockByItem?: Readonly<Partial<Record<BackendPricingItemId, number>>>;
  readonly armyUpgrades?: TownArmyUpgradesMap;
  readonly defenseUpgrades?: TownDefenseUpgradesMap;
  readonly nextUpgradeCosts?: NextUpgradeCostsPayload;
  readonly municipalFinance?: TownMunicipalFinancePayload | null;
  readonly error?: string;
}

export async function upgradeArmyUnitRpc(
  unitKey: ArmyUnitKey,
): Promise<TownUpgradeRpcResult> {
  try {
    const env = await dispatchAuthenticatedSurvivalRpc((reqId) => {
      const msg: UpgradeArmyUnitClientMessage = {
        type: 'UPGRADE_ARMY_UNIT',
        reqId,
        unitKey,
      };

      return JSON.stringify(msg);
    });

    const ok = env.ok === true && env.packetType !== 'WS_RPC_ERROR';

    return {
      ok,
      summaryHeadline: env.summaryHeadline ?? env.summary,
      treasuryFc: env.treasuryFc ?? env.municipalFinance?.treasuryFc,
      stockByItem: env.stockByItem ?? env.municipalFinance?.stockByItem,
      armyUpgrades: env.armyUpgrades ?? env.municipalFinance?.armyUpgrades,
      defenseUpgrades:
        env.defenseUpgrades ?? env.municipalFinance?.defenseUpgrades,
      nextUpgradeCosts:
        env.nextUpgradeCosts ?? env.municipalFinance?.nextUpgradeCosts,
      municipalFinance: env.municipalFinance,
      error: env.error,
    };
  } catch {
    return {
      ok: false,
      error: 'Could not sync army upgrade with server.',
    };
  }
}

export async function upgradeDefenseRpc(
  defenseKind: RaidDefenseUpgradeKey,
): Promise<TownUpgradeRpcResult> {
  try {
    const env = await dispatchAuthenticatedSurvivalRpc((reqId) => {
      const msg: UpgradeDefenseClientMessage = {
        type: 'UPGRADE_DEFENSE',
        reqId,
        defenseKind,
      };

      return JSON.stringify(msg);
    });

    const ok = env.ok === true && env.packetType !== 'WS_RPC_ERROR';

    return {
      ok,
      summaryHeadline: env.summaryHeadline ?? env.summary,
      treasuryFc: env.treasuryFc ?? env.municipalFinance?.treasuryFc,
      stockByItem: env.stockByItem ?? env.municipalFinance?.stockByItem,
      armyUpgrades: env.armyUpgrades ?? env.municipalFinance?.armyUpgrades,
      defenseUpgrades:
        env.defenseUpgrades ?? env.municipalFinance?.defenseUpgrades,
      nextUpgradeCosts:
        env.nextUpgradeCosts ?? env.municipalFinance?.nextUpgradeCosts,
      municipalFinance: env.municipalFinance,
      error: env.error,
    };
  } catch {
    return {
      ok: false,
      error: 'Could not sync defense upgrade with server.',
    };
  }
}

export async function setTownTaxRateRpc(taxRatePct: number): Promise<{
  readonly ok: boolean;
  readonly error?: string;
}> {
  const clamped = Math.max(
    MIN_BUSINESS_TAX_PCT,
    Math.min(MAX_BUSINESS_TAX_PCT, Math.round(taxRatePct)),
  );

  try {
    const env = await dispatchAuthenticatedSurvivalRpc((reqId) =>
      JSON.stringify({
        type: 'SET_TOWN_TAX_RATE',
        reqId,
        taxRatePct: clamped,
      }),
    );

    return {
      ok: env.ok === true,
      error: env.error,
    };
  } catch {
    return {
      ok: false,
      error: 'Could not sync tax rate with server.',
    };
  }
}

export async function setRentTaxRateRpc(rentTaxRatePct: number): Promise<{
  readonly ok: boolean;
  readonly error?: string;
}> {
  const clamped = Math.max(0, Math.min(100, Math.round(rentTaxRatePct)));

  try {
    const env = await dispatchAuthenticatedSurvivalRpc((reqId) =>
      JSON.stringify({
        type: 'SET_RENT_TAX_RATE',
        reqId,
        rentTaxRatePct: clamped,
      }),
    );

    return {
      ok: env.ok === true,
      error: env.error,
    };
  } catch {
    return {
      ok: false,
      error: 'Could not sync rent tax rate with server.',
    };
  }
}

export async function setFoodTaxRateRpc(foodTaxRatePct: number): Promise<{
  readonly ok: boolean;
  readonly error?: string;
}> {
  const clamped = Math.max(0, Math.min(100, Math.round(foodTaxRatePct)));

  try {
    const env = await dispatchAuthenticatedSurvivalRpc((reqId) =>
      JSON.stringify({
        type: 'SET_FOOD_TAX_RATE',
        reqId,
        foodTaxRatePct: clamped,
      }),
    );

    return {
      ok: env.ok === true,
      error: env.error,
    };
  } catch {
    return {
      ok: false,
      error: 'Could not sync food tax rate with server.',
    };
  }
}

export async function setBankInterestRateRpc(interestRatePct: number): Promise<{
  readonly ok: boolean;
  readonly error?: string;
}> {
  const clamped = Math.max(
    2,
    Math.min(30, Math.round(interestRatePct * 10) / 10),
  );

  try {
    const env = await dispatchAuthenticatedSurvivalRpc((reqId) =>
      JSON.stringify({
        type: 'SET_BANK_INTEREST_RATE',
        reqId,
        interestRatePct: clamped,
      }),
    );

    return {
      ok: env.ok === true,
      error: env.error,
    };
  } catch {
    return {
      ok: false,
      error: 'Could not sync Valley Bank interest rate with server.',
    };
  }
}

export async function switchPlayerOccupationRpc(
  occupation: VillagerRoleKey,
  buildingTitle: string,
): Promise<{
  readonly ok: boolean;
  readonly officeHolder?: OfficeHolder;
  readonly officeHolderNpcId?: string | null;
  readonly officeHolderName?: string;
  readonly summaryHeadline?: string;
  readonly backpack?: Readonly<Record<string, number>>;
  readonly treasuryFc?: number;
  readonly municipalFinance?: TownMunicipalFinancePayload | null;
  readonly error?: string;
}> {
  try {
    const env = await dispatchAuthenticatedSurvivalRpc((reqId) =>
      JSON.stringify({
        type: 'SWITCH_PLAYER_OCCUPATION',
        reqId,
        occupation,
        buildingTitle,
      }),
    );

    return {
      ok: env.ok === true,
      officeHolder: env.officeHolder,
      officeHolderNpcId: env.officeHolderNpcId,
      officeHolderName: env.officeHolderName,
      summaryHeadline: env.summaryHeadline,
      backpack: env.backpack,
      treasuryFc: env.treasuryFc,
      municipalFinance: env.municipalFinance,
      error: env.error,
    };
  } catch {
    return {
      ok: false,
      error: 'Could not sync occupation switch with server.',
    };
  }
}

export async function workOccupationShiftRpc(
  occupation: VillagerRoleKey,
): Promise<{
  readonly ok: boolean;
  readonly liquidCoinsFc?: number;
  readonly itemId?: BackendPricingItemId;
  readonly qty?: number;
  readonly officeHolder?: OfficeHolder;
  readonly officeHolderNpcId?: string | null;
  readonly officeHolderName?: string;
  readonly summaryHeadline?: string;
  readonly error?: string;
}> {
  try {
    const env = await dispatchAuthenticatedSurvivalRpc((reqId) =>
      JSON.stringify({
        type: 'WORK_OCCUPATION_SHIFT',
        reqId,
        occupation,
      }),
    );

    return {
      ok: env.ok === true,
      liquidCoinsFc: env.liquidCoinsFc,
      itemId: env.itemId,
      qty: env.qty,
      officeHolder: env.officeHolder,
      officeHolderNpcId: env.officeHolderNpcId,
      officeHolderName: env.officeHolderName,
      summaryHeadline: env.summaryHeadline,
      error: env.error,
    };
  } catch {
    return {
      ok: false,
      error: 'Could not complete occupation shift right now.',
    };
  }
}

export async function collectCottageRentRpc(
  buildingId: string,
  rentFc: number,
  tenantCount: number,
): Promise<{
  readonly ok: boolean;
  readonly liquidCoinsFc?: number;
  readonly summaryHeadline?: string;
  readonly error?: string;
}> {
  try {
    const env = await dispatchAuthenticatedSurvivalRpc((reqId) =>
      JSON.stringify({
        type: 'COLLECT_COTTAGE_RENT',
        reqId,
        buildingId,
        rentFc,
        tenantCount,
      }),
    );

    return {
      ok: env.ok === true,
      liquidCoinsFc: env.liquidCoinsFc,
      summaryHeadline: env.summaryHeadline,
      error: env.error,
    };
  } catch {
    return {
      ok: false,
      error: 'Could not collect cottage rent right now.',
    };
  }
}

export async function donateCampaignSupplyRpc(
  itemId?: BackendPricingItemId,
  maxRecipients = 20,
): Promise<{
  readonly ok: boolean;
  readonly error?: string;
  readonly itemId?: BackendPricingItemId;
  readonly itemName?: string;
  readonly donatedCount: number;
  readonly supportersGained: number;
  readonly neutralCount: number;
  readonly opposedCount: number;
  readonly playerApprovalPct?: number;
  readonly incumbentApprovalPct?: number;
  readonly usedLiveDecider?: boolean;
  readonly mayorContenders?: readonly MayorContenderPayload[];
}> {
  try {
    const env = await dispatchAuthenticatedSurvivalRpc((reqId) =>
      JSON.stringify({
        type: 'DONATE_CAMPAIGN_SUPPLY',
        reqId,
        itemId,
        maxRecipients: Math.max(1, Math.min(20, Math.floor(maxRecipients))),
      }),
    );

    return {
      ok: env.ok === true,
      error: env.error,
      itemId: env.itemId,
      itemName: env.itemName,
      donatedCount: env.donatedCount ?? 0,
      supportersGained: env.supportersGained ?? 0,
      neutralCount: env.neutralCount ?? 0,
      opposedCount: env.opposedCount ?? 0,
      playerApprovalPct: env.playerApprovalPct,
      incumbentApprovalPct: env.incumbentApprovalPct,
      usedLiveDecider: env.usedLiveDecider,
      mayorContenders: env.mayorContenders,
    };
  } catch {
    return {
      ok: false,
      error: 'Could not reach server to distribute supplies to citizens.',
      donatedCount: 0,
      supportersGained: 0,
      neutralCount: 0,
      opposedCount: 0,
    };
  }
}
