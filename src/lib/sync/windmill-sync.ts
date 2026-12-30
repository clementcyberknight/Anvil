import {
  type BackendPricingItemId,
  dispatchAuthenticatedSurvivalRpc,
} from '@/lib/anvil-live-sync';

export type WindmillRecipeId = 'CORN_TO_FEED' | 'WHEAT_TO_FLOUR';

export interface WindmillHopperSlot {
  readonly slotIndex: number;
  readonly status: 'IDLE' | 'MILLING' | 'READY';
  readonly recipeId: WindmillRecipeId | null;
  readonly inputItemId: BackendPricingItemId | null;
  readonly outputItemId: BackendPricingItemId | null;
  readonly outputQty: number;
  readonly startedAtMs: number | null;
  readonly readyAtMs: number | null;
}

export interface WindmillMillRpcResult {
  readonly ok: boolean;
  readonly error?: string;
  readonly buildingId: string;
  readonly slots: readonly WindmillHopperSlot[];
  readonly collectedItemId?: BackendPricingItemId;
  readonly collectedQty?: number;
  readonly backpack?: Readonly<Partial<Record<BackendPricingItemId, number>>>;
  readonly serverNowMs?: number;
}

export async function getWindmillMillRpc(
  buildingId: string,
): Promise<WindmillMillRpcResult> {
  try {
    const env = await dispatchAuthenticatedSurvivalRpc((reqId) =>
      JSON.stringify({
        type: 'WINDMILL_MILL_GET',
        reqId,
        buildingId,
      }),
    );

    return {
      ok: env.ok === true,
      error: env.error,
      buildingId,
      slots: env.slots ?? [],
      backpack: env.backpack,
      serverNowMs: env.serverNowMs,
    };
  } catch {
    return {
      ok: false,
      error: 'Offline — reconnect to use the Windmill.',
      buildingId,
      slots: [],
    };
  }
}

export async function loadWindmillGrainRpc(
  buildingId: string,
  slotIndex: number,
  recipeId: WindmillRecipeId,
): Promise<WindmillMillRpcResult> {
  try {
    const env = await dispatchAuthenticatedSurvivalRpc((reqId) =>
      JSON.stringify({
        type: 'WINDMILL_MILL_LOAD',
        reqId,
        buildingId,
        slotIndex,
        recipeId,
      }),
    );

    return {
      ok: env.ok === true,
      error: env.error,
      buildingId,
      slots: env.slots ?? [],
      backpack: env.backpack,
      serverNowMs: env.serverNowMs,
    };
  } catch {
    return {
      ok: false,
      error: 'Offline — could not load grain into mill.',
      buildingId,
      slots: [],
    };
  }
}

export async function collectWindmillProductRpc(
  buildingId: string,
  slotIndex: number,
): Promise<WindmillMillRpcResult> {
  try {
    const env = await dispatchAuthenticatedSurvivalRpc((reqId) =>
      JSON.stringify({
        type: 'WINDMILL_MILL_COLLECT',
        reqId,
        buildingId,
        slotIndex,
      }),
    );

    return {
      ok: env.ok === true,
      error: env.error,
      buildingId,
      slots: env.slots ?? [],
      collectedItemId: env.collectedItemId,
      collectedQty: env.collectedQty,
      backpack: env.backpack,
      serverNowMs: env.serverNowMs,
    };
  } catch {
    return {
      ok: false,
      error: 'Offline — could not collect finished product.',
      buildingId,
      slots: [],
    };
  }
}
