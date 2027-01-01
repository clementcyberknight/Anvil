import { dispatchAuthenticatedSurvivalRpc } from '@/lib/anvil-live-sync';

export type TravellerArchetype = 'WAYFARER' | 'EXPLORER' | 'TRADER';

export type TravellerExecutorState =
  | 'ENTERING'
  | 'WALK_TO_SHOP'
  | 'SHOPPING'
  | 'HOTEL_STAY'
  | 'STROLL_PLAZA'
  | 'DEPARTING';

export interface TravellerRouteWaypoint {
  readonly x: number;
  readonly y: number;
}

export interface TravellerPresence {
  readonly id: string;
  readonly name: string;
  readonly archetype: TravellerArchetype;
  readonly state: TravellerExecutorState;
  readonly tileX: number;
  readonly tileY: number;
  readonly targetBuildingId: string | null;
  readonly targetBuildingLevel?: number;
  readonly budgetRemainingFc: number;
  readonly totalSpentFc: number;
  readonly lastPurchaseLabel: string | null;
  readonly route?: readonly TravellerRouteWaypoint[];
  readonly departAtMs?: number;
  readonly arriveAtMs?: number;
}

export interface TownTravellerMetricsPayload {
  readonly prosperityTier: 1 | 2 | 3 | 4;
  readonly tierLabel: 'Hamlet' | 'Village' | 'Market Town' | 'Alpine City';
  readonly targetConcurrent: number;
  readonly spawnIntervalMs: number;
  readonly hourlySpendCapFc: number;
  readonly spentLastHourFc: number;
  readonly hotelCount: number;
  readonly activeCount: number;
  readonly activeVisitorsByBuilding?: Readonly<Record<string, number>>;
}

export interface TravellerPlayerSaleNotification {
  readonly travellerName: string;
  readonly archetype: TravellerArchetype;
  readonly buildingId: string;
  readonly buildingName: string;
  readonly ownerAccountId: string;
  readonly itemLabel: string;
  readonly qty: number;
  readonly ownerNetFc: number;
}

export interface TownTravellersSyncPayload {
  readonly townId: string;
  readonly travellers: readonly TravellerPresence[];
  readonly metrics: TownTravellerMetricsPayload;
  readonly playerSaleNotifications: readonly TravellerPlayerSaleNotification[];
  readonly liquidCoinsFc?: number;
}

export function formatTravellerArchetypeLabel(
  archetype: TravellerArchetype
): string {
  switch (archetype) {
    case 'EXPLORER':
      return 'Frostbite Explorer';
    case 'TRADER':
      return 'Frontier Trader';
    case 'WAYFARER':
    default:
      return 'Hungry Wayfarer';
  }
}

export async function setBuildingTaxRateRpc(
  buildingTaxRatePct: number
): Promise<{
  readonly ok: boolean;
  readonly summary?: string;
  readonly buildingTaxRatePct?: number;
}> {
  try {
    const clamped = Math.max(0, Math.min(20, Math.round(buildingTaxRatePct)));

    const env = await dispatchAuthenticatedSurvivalRpc((reqId) =>
      JSON.stringify({
        type: 'SET_BUILDING_TAX_RATE',
        reqId,
        buildingTaxRatePct: clamped,
      })
    );

    return {
      ok: env.ok === true,
      summary: env.summary,
      buildingTaxRatePct: env.municipalFinance?.buildingTaxRatePct ?? clamped,
    };
  } catch {
    return { ok: false, summary: 'Offline — reconnect to update Building Tax.' };
  }
}

export async function fetchTownTravellersRpc(): Promise<
  TownTravellersSyncPayload | null
> {
  try {
    const env = await dispatchAuthenticatedSurvivalRpc((reqId) =>
      JSON.stringify({
        type: 'GET_TRAVELLERS',
        reqId,
      })
    );

    if (
      env.ok === true &&
      env.travellers !== undefined &&
      env.metrics !== undefined
    ) {
      return {
        townId: '',
        travellers: env.travellers,
        metrics: env.metrics,
        playerSaleNotifications: env.playerSaleNotifications ?? [],
        liquidCoinsFc: env.liquidCoinsFc,
      };
    }

    return null;
  } catch {
    return null;
  }
}
