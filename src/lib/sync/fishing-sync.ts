import {
  type BackendPricingItemId,
  dispatchAuthenticatedSurvivalRpc,
  type TownMunicipalFinancePayload,
} from '@/lib/anvil-live-sync';
import type { ClientShopSupplyState } from '@/lib/sync/shop-supply-sync';
import type { WorkPouchDestination } from '@/lib/sync/work-pouch-sync';

export type FishingCatchQuality = 'GOOD' | 'PERFECT';

export interface FishingCatchRpcResult {
  readonly ok: boolean;
  readonly error?: string;
  readonly buildingId?: string;
  readonly fishItemId?: BackendPricingItemId;
  readonly fishName?: string;
  readonly destination?: WorkPouchDestination;
  readonly isWorkHours?: boolean;
  readonly workPouch?: Readonly<Partial<Record<BackendPricingItemId, number>>>;
  readonly backpack?: Readonly<Partial<Record<BackendPricingItemId, number>>>;
  readonly earnedFc?: number;
  readonly shopSupply?: ClientShopSupplyState | null;
  readonly shelfPricesFc?: Readonly<Record<string, number>>;
  readonly liquidCoinsFc?: number;
  readonly treasuryFc?: number;
  readonly municipalFinance?: TownMunicipalFinancePayload | null;
}

export async function submitFishingCatchRpc(
  buildingId: string,
  catchQuality: FishingCatchQuality
): Promise<FishingCatchRpcResult> {
  try {
    const env = await dispatchAuthenticatedSurvivalRpc((reqId) =>
      JSON.stringify({
        type: 'FISHING_CATCH_SUBMIT',
        reqId,
        buildingId,
        catchQuality,
      })
    );

    return {
      ok: env.ok === true,
      error: env.error,
      buildingId,
      fishItemId: env.fishItemId,
      fishName: env.fishName,
      destination: env.destination,
      isWorkHours: env.isWorkHours,
      workPouch: env.workPouch,
      backpack: env.backpack,
      earnedFc: env.earnedFc,
      shopSupply: env.shopSupply,
      shelfPricesFc: env.shelfPricesFc,
      liquidCoinsFc: env.liquidCoinsFc,
      treasuryFc: env.treasuryFc,
      municipalFinance: env.municipalFinance,
    };
  } catch {
    return { ok: false, error: 'Offline — reconnect to fish at the lake.' };
  }
}
