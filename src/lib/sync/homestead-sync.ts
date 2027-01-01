import type {
  GreenhouseCropKind,
  GreenhouseFarmState,
} from '@/game/greenhouse-farm';
import {
  createInitialLivestockRanchState,
  type LivestockRanchState,
  type RanchAnimalKind,
} from '@/game/livestock-ranch';
import {
  type BackendPricingItemId,
  dispatchAuthenticatedSurvivalRpc,
} from '@/lib/anvil-live-sync';
import {
  parseRanchEnvelope,
  type RanchButcherRpcResult,
  type RanchCollectRpcResult,
  type RanchRpcResult,
  type RanchSellRpcResult,
} from '@/lib/sync/ranch-rpc';
import { sessionStorage } from '@/lib/storage';

const RANCH_STORAGE_KEY = 'town.v6.livestockRanch';

export function loadCachedLivestockRanchState(): LivestockRanchState {
  const raw = sessionStorage.getString(RANCH_STORAGE_KEY);

  if (raw === undefined || raw.length === 0) {
    return createInitialLivestockRanchState();
  }

  try {
    const parsed: { pens?: LivestockRanchState['pens'] } = JSON.parse(raw);

    if (
      parsed.pens !== undefined &&
      parsed.pens.chicken !== undefined &&
      Number.isFinite(parsed.pens.chicken.adultCount) &&
      Array.isArray(parsed.pens.chicken.babies) &&
      parsed.pens.cow !== undefined &&
      parsed.pens.sheep !== undefined &&
      parsed.pens.bees !== undefined
    ) {
      return { pens: parsed.pens };
    }
  } catch {
    // Fallback to initial state on corrupted cache
  }

  return createInitialLivestockRanchState();
}

export function saveCachedLivestockRanchState(state: LivestockRanchState): void {
  sessionStorage.set(RANCH_STORAGE_KEY, JSON.stringify(state));
}

export interface GreenhouseRpcResult {
  readonly ok: boolean;
  readonly error?: string;
  readonly farmState?: GreenhouseFarmState;
  readonly liquidCoinsFc?: number;
  readonly seedItemId?: BackendPricingItemId;
  readonly plantFeePaidFc?: number;
  readonly claimedPassiveFc?: number;
  readonly harvested?: readonly {
    readonly cropKind: string;
    readonly itemId: BackendPricingItemId;
    readonly qty: number;
  }[];
}

export async function fetchGreenhouseStateRpc(
  buildingId = 'bld_greenhouse'
): Promise<GreenhouseRpcResult> {
  try {
    const env = await dispatchAuthenticatedSurvivalRpc((reqId) =>
      JSON.stringify({
        type: 'GREENHOUSE_GET',
        reqId,
        buildingId,
      })
    );

    return {
      ok: env.ok === true,
      error: env.error,
      farmState: env.farmState,
      liquidCoinsFc: env.liquidCoinsFc,
    };
  } catch {
    return { ok: false, error: 'Could not sync Greenhouse with server.' };
  }
}

export async function plantGreenhousePlotRpc(
  buildingId: string,
  plotId: string,
  cropKind: GreenhouseCropKind
): Promise<GreenhouseRpcResult> {
  try {
    const env = await dispatchAuthenticatedSurvivalRpc((reqId) =>
      JSON.stringify({
        type: 'GREENHOUSE_PLANT',
        reqId,
        buildingId,
        plotId,
        cropKind,
      })
    );

    return {
      ok: env.ok === true,
      error: env.error,
      farmState: env.farmState,
      liquidCoinsFc: env.liquidCoinsFc,
      seedItemId: env.seedItemId,
      plantFeePaidFc: env.plantFeePaidFc,
    };
  } catch {
    return { ok: false, error: 'Could not plant seed on server.' };
  }
}

export async function claimGreenhousePassiveRpc(
  buildingId: string
): Promise<GreenhouseRpcResult> {
  try {
    const env = await dispatchAuthenticatedSurvivalRpc((reqId) =>
      JSON.stringify({
        type: 'GREENHOUSE_CLAIM_PASSIVE',
        reqId,
        buildingId,
      })
    );

    return {
      ok: env.ok === true,
      error: env.error,
      farmState: env.farmState,
      liquidCoinsFc: env.liquidCoinsFc,
      claimedPassiveFc: env.claimedPassiveFc,
    };
  } catch {
    return {
      ok: false,
      error: 'Could not claim passive Greenhouse yield from server.',
    };
  }
}

export async function harvestGreenhouseRpc(
  buildingId: string,
  plotId: string | null,
  harvestAll = false
): Promise<GreenhouseRpcResult> {
  try {
    const env = await dispatchAuthenticatedSurvivalRpc((reqId) =>
      JSON.stringify({
        type: 'GREENHOUSE_HARVEST',
        reqId,
        buildingId,
        plotId: plotId ?? undefined,
        harvestAll,
      })
    );

    return {
      ok: env.ok === true,
      error: env.error,
      farmState: env.farmState,
      liquidCoinsFc: env.liquidCoinsFc,
      harvested: env.harvested,
    };
  } catch {
    return { ok: false, error: 'Could not harvest crops on server.' };
  }
}

export async function unlockGreenhousePlotRpc(
  buildingId: string
): Promise<GreenhouseRpcResult> {
  try {
    const env = await dispatchAuthenticatedSurvivalRpc((reqId) =>
      JSON.stringify({
        type: 'GREENHOUSE_UNLOCK_PLOT',
        reqId,
        buildingId,
      })
    );

    return {
      ok: env.ok === true,
      error: env.error,
      farmState: env.farmState,
      liquidCoinsFc: env.liquidCoinsFc,
    };
  } catch {
    return { ok: false, error: 'Could not unlock plot on server.' };
  }
}

export async function fetchRanchStateRpc(
  buildingId = 'bld_livestock_ranch'
): Promise<RanchRpcResult> {
  try {
    const env = await dispatchAuthenticatedSurvivalRpc((reqId) =>
      JSON.stringify({
        type: 'RANCH_GET',
        reqId,
        buildingId,
      })
    );

    return parseRanchEnvelope(env, 'Could not sync Livestock Homestead.');
  } catch {
    return { ok: false, error: 'Could not sync Livestock Homestead.' };
  }
}

export async function feedRanchPenRpc(
  buildingId: string,
  animalKind: RanchAnimalKind
): Promise<RanchRpcResult> {
  try {
    const env = await dispatchAuthenticatedSurvivalRpc((reqId) =>
      JSON.stringify({
        type: 'RANCH_FEED',
        reqId,
        buildingId,
        animalKind,
      })
    );

    return parseRanchEnvelope(env, 'Could not feed livestock on server.');
  } catch {
    return { ok: false, error: 'Could not feed livestock on server.' };
  }
}

export async function collectRanchPenRpc(
  buildingId: string,
  animalKind: RanchAnimalKind
): Promise<RanchCollectRpcResult> {
  try {
    const env = await dispatchAuthenticatedSurvivalRpc((reqId) =>
      JSON.stringify({
        type: 'RANCH_COLLECT',
        reqId,
        buildingId,
        animalKind,
      })
    );

    const base = parseRanchEnvelope(
      env,
      'Could not collect livestock produce.',
    );

    if (!base.ok) {
      return base;
    }

    if (env.produceItemId === undefined) {
      return {
        ok: false,
        error: 'Could not collect livestock produce. (server returned no produce item)',
      };
    }

    if (env.qtyCollected === undefined) {
      return {
        ok: false,
        error: 'Could not collect livestock produce. (server returned no collected quantity)',
      };
    }

    return {
      ...base,
      produceItemId: env.produceItemId,
      qtyCollected: env.qtyCollected,
    };
  } catch {
    return { ok: false, error: 'Could not collect livestock produce.' };
  }
}

export async function placeLivestockInPenRpc(
  buildingId: string,
  animalKind: RanchAnimalKind
): Promise<RanchRpcResult> {
  try {
    const env = await dispatchAuthenticatedSurvivalRpc((reqId) =>
      JSON.stringify({
        type: 'RANCH_PLACE_ANIMAL',
        reqId,
        buildingId,
        animalKind,
      })
    );

    return parseRanchEnvelope(env, 'Could not place livestock in pen.');
  } catch {
    return { ok: false, error: 'Could not place livestock in pen.' };
  }
}

export async function breedRanchPenRpc(
  buildingId: string,
  animalKind: RanchAnimalKind
): Promise<RanchRpcResult> {
  try {
    const env = await dispatchAuthenticatedSurvivalRpc((reqId) =>
      JSON.stringify({
        type: 'RANCH_BREED',
        reqId,
        buildingId,
        animalKind,
      })
    );

    return parseRanchEnvelope(env, 'Could not breed livestock.');
  } catch {
    return { ok: false, error: 'Could not breed livestock.' };
  }
}

export async function sellAdultFromPenRpc(
  buildingId: string,
  animalKind: RanchAnimalKind
): Promise<RanchSellRpcResult> {
  try {
    const env = await dispatchAuthenticatedSurvivalRpc((reqId) =>
      JSON.stringify({
        type: 'RANCH_SELL_ANIMAL',
        reqId,
        buildingId,
        animalKind,
      })
    );

    const base = parseRanchEnvelope(env, 'Could not sell adult livestock.');

    if (!base.ok) {
      return base;
    }

    if (env.earnedFc === undefined) {
      return {
        ok: false,
        error: 'Could not sell adult livestock. (server returned no sale amount)',
      };
    }

    return {
      ...base,
      earnedFc: env.earnedFc,
    };
  } catch {
    return { ok: false, error: 'Could not sell adult livestock.' };
  }
}

export async function butcherAdultFromPenRpc(
  buildingId: string,
  animalKind: RanchAnimalKind
): Promise<RanchButcherRpcResult> {
  try {
    const env = await dispatchAuthenticatedSurvivalRpc((reqId) =>
      JSON.stringify({
        type: 'RANCH_BUTCHER_ANIMAL',
        reqId,
        buildingId,
        animalKind,
      })
    );

    const base = parseRanchEnvelope(
      env,
      'Could not butcher adult livestock.',
    );

    if (!base.ok) {
      return base;
    }

    if (env.meatQty === undefined) {
      return {
        ok: false,
        error: 'Could not butcher adult livestock. (server returned no meat quantity)',
      };
    }

    if (env.leatherQty === undefined) {
      return {
        ok: false,
        error: 'Could not butcher adult livestock. (server returned no leather quantity)',
      };
    }

    return {
      ...base,
      meatQty: env.meatQty,
      leatherQty: env.leatherQty,
    };
  } catch {
    return { ok: false, error: 'Could not butcher adult livestock.' };
  }
}
