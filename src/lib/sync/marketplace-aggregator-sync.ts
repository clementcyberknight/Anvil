import type { GameIconKey } from '@/game/icon-atlas';
import {
  buildPureAggregatedShopCatalog,
  formatMarketplaceItemDisplayName,
  type MarketplaceAggregatorCategory,
} from '@/game/marketplace-aggregator';
import type { WinterPolicy } from '@/game/town-governance';
import type { Season } from '@/game/types';
import {
  type AggregatedMarketplaceListingWire,
  backendItemToClientIcon,
  type BackendPricingItemId,
  clientIconToBackendItem,
  dispatchAuthenticatedSurvivalRpc,
  type TownMunicipalFinancePayload,
} from '@/lib/anvil-live-sync';

export { formatMarketplaceItemDisplayName, type MarketplaceAggregatorCategory };

export interface ClientAggregatedShopItem {
  readonly backendItemId: BackendPricingItemId;
  readonly iconKey: GameIconKey;
  readonly displayName: string;
  readonly category: Exclude<MarketplaceAggregatorCategory, 'ALL'>;
  readonly unitPriceFc: number;
  readonly foodTaxPerUnitFc: number;
  readonly availableQty: number;
  readonly dailyCap: number | null;
  readonly isCaravanImport: boolean;
}

export interface MarketplaceAggregatorStateResult {
  readonly ok: boolean;
  readonly error?: string;
  readonly marketFeePct: number;
  readonly foodTaxPct: number;
  readonly listings: readonly ClientAggregatedShopItem[];
  readonly liquidCoinsFc?: number;
  readonly treasuryFc?: number;
  readonly paidFromTreasury?: boolean;
  readonly municipalFinance?: TownMunicipalFinancePayload | null;
  readonly totalCostFc?: number;
  readonly marketplaceFeeFc?: number;
}

function mapWireRowsToClientItems(
  rows: readonly AggregatedMarketplaceListingWire[]
): ClientAggregatedShopItem[] {
  const out: ClientAggregatedShopItem[] = [];

  for (let i = 0; i < rows.length; i += 1) {
    const row = rows[i];
    const iconKey = backendItemToClientIcon(row.itemId);

    if (iconKey === null) {
      continue;
    }

    out.push({
      backendItemId: row.itemId,
      iconKey,
      displayName: formatMarketplaceItemDisplayName(row.itemId, row.itemName),
      category: row.category,
      unitPriceFc: row.unitPriceFc,
      foodTaxPerUnitFc: row.foodTaxPerUnitFc,
      availableQty: row.availableQty,
      dailyCap: row.dailyCap,
      isCaravanImport: row.isCaravanImport,
    });
  }

  return out;
}

export function buildOfflineAggregatedFallbackListings(
  season: Season,
  winterPolicy: WinterPolicy,
  treasuryFc: number
): readonly ClientAggregatedShopItem[] {
  const isSubsidized =
    season === 'WINTER' &&
    (winterPolicy === 'FULL_CUSHION' ||
      winterPolicy === 'TARGETED_ESSENTIALS') &&
    treasuryFc >= 50;

  const pureRows = buildPureAggregatedShopCatalog(
    season === 'WINTER',
    isSubsidized
  );

  const out: ClientAggregatedShopItem[] = [];

  for (let i = 0; i < pureRows.length; i += 1) {
    const row = pureRows[i];
    const backendId = clientIconToBackendItem(row.iconKey);

    if (backendId === null) {
      continue;
    }

    out.push({
      backendItemId: backendId,
      iconKey: row.iconKey,
      displayName: row.displayName,
      category: row.category,
      unitPriceFc: row.unitPriceFc,
      foodTaxPerUnitFc: 0,
      availableQty: row.availableQty,
      dailyCap: row.dailyCap,
      isCaravanImport: row.isCaravanImport,
    });
  }

  return out;
}

export async function fetchMarketplaceAggregatorRpc(): Promise<MarketplaceAggregatorStateResult> {
  try {
    const env = await dispatchAuthenticatedSurvivalRpc((reqId) =>
      JSON.stringify({
        type: 'MARKETPLACE_AGGREGATOR_GET',
        reqId,
      })
    );

    if (env.ok !== true || env.listings === undefined) {
      return {
        ok: false,
        error: env.error ?? 'Could not load Town Marketplace catalog.',
        marketFeePct: 5,
        foodTaxPct: 5,
        listings: [],
      };
    }

    return {
      ok: true,
      marketFeePct: env.marketFeePct ?? 5,
      foodTaxPct: env.foodTaxPct ?? 5,
      listings: mapWireRowsToClientItems(env.listings),
      liquidCoinsFc: env.liquidCoinsFc,
    };
  } catch {
    return {
      ok: false,
      error: 'Offline — showing last known town shop prices.',
      marketFeePct: 5,
      foodTaxPct: 5,
      listings: [],
    };
  }
}

export async function buyMarketplaceAggregatorItemRpc(
  itemId: BackendPricingItemId,
  qty = 1
): Promise<MarketplaceAggregatorStateResult> {
  try {
    const env = await dispatchAuthenticatedSurvivalRpc((reqId) =>
      JSON.stringify({
        type: 'MARKETPLACE_AGGREGATOR_BUY',
        reqId,
        itemId,
        qty,
      })
    );

    return {
      ok: env.ok === true,
      error: env.error,
      marketFeePct: env.marketFeePct ?? 5,
      foodTaxPct: env.foodTaxPct ?? 5,
      listings:
        env.listings !== undefined ? mapWireRowsToClientItems(env.listings) : [],
      liquidCoinsFc: env.liquidCoinsFc,
      treasuryFc: env.treasuryFc,
      paidFromTreasury: env.paidFromTreasury,
      municipalFinance: env.municipalFinance,
      totalCostFc: env.totalCostFc,
      marketplaceFeeFc: env.marketplaceFeeFc,
    };
  } catch {
    return {
      ok: false,
      error: 'Server connection required to purchase from the Marketplace.',
      marketFeePct: 5,
      foodTaxPct: 5,
      listings: [],
    };
  }
}
