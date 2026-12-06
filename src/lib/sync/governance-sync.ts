import {
  type BackendPricingItemId,
  type MayorContenderPayload,
  dispatchAuthenticatedSurvivalRpc,
} from '@/lib/anvil-live-sync';
import {
  MAX_BUSINESS_TAX_PCT,
  MIN_BUSINESS_TAX_PCT,
  type OfficeHolder,
} from '@/game/town-governance';
import type { VillagerRoleKey } from '@/game/villager-atlas';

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

export async function switchPlayerOccupationRpc(
  occupation: VillagerRoleKey,
  buildingTitle: string,
): Promise<{
  readonly ok: boolean;
  readonly officeHolder?: OfficeHolder;
  readonly officeHolderNpcId?: string | null;
  readonly officeHolderName?: string;
  readonly summaryHeadline?: string;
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
