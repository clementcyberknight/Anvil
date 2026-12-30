import {
  type BackendPricingItemId,
  dispatchAuthenticatedSurvivalRpc,
  type TownMunicipalFinancePayload,
} from '@/lib/anvil-live-sync';

export interface ClientShopSupplyState {
  readonly buildingId: string;
  readonly townId: string;
  readonly shopKind: string;
  readonly ownerType: 'TOWN' | 'PLAYER' | 'NPC';
  readonly ownerId: string;
  readonly autoBuyEnabled: boolean;
  readonly stockpile: Readonly<Partial<Record<BackendPricingItemId, number>>>;
  readonly shelfStock: Readonly<Partial<Record<BackendPricingItemId, number>>>;
  readonly haltedReason: string | null;
  readonly lastUpdatedAtMs: number;
}

export interface ClientVipContractOffer {
  readonly contractId: string;
  readonly patronNpcId: string;
  readonly patronName: string;
  readonly patronRole: string;
  readonly itemId: BackendPricingItemId;
  readonly qty: number;
  readonly payoutFc: number;
  readonly approvalBonusPct: number;
  readonly expiresAtMs: number;
}

export interface ShopSupplyRpcResult {
  readonly ok: boolean;
  readonly error?: string;
  readonly shopSupply?: ClientShopSupplyState | null;
  readonly shelfPricesFc?: Readonly<Record<string, number>>;
  readonly vipContracts?: readonly ClientVipContractOffer[];
  readonly vipContract?: ClientVipContractOffer | null;
  readonly earnedFc?: number;
  readonly tipMultiplier?: number;
  readonly approvalBoostedNpcName?: string | null;
  readonly unitPriceFc?: number;
  readonly totalCostFc?: number;
  readonly producedQty?: number;
  readonly liquidCoinsFc?: number;
  readonly treasuryFc?: number;
  readonly paidFromTreasury?: boolean;
  readonly municipalFinance?: TownMunicipalFinancePayload | null;
}

export async function fetchShopSupplyRpc(
  buildingId: string,
  buildingKind?: string
): Promise<ShopSupplyRpcResult> {
  try {
    const env = await dispatchAuthenticatedSurvivalRpc((reqId) =>
      JSON.stringify({
        type: 'SHOP_SUPPLY_GET',
        reqId,
        buildingId,
        buildingKind,
      })
    );

    return {
      ok: env.ok === true,
      error: env.error,
      shopSupply: env.shopSupply,
      shelfPricesFc: env.shelfPricesFc,
      vipContracts: env.vipContracts,
      liquidCoinsFc: env.liquidCoinsFc,
    };
  } catch {
    return { ok: false, error: 'Offline' };
  }
}

export async function depositShopInputRpc(
  buildingId: string,
  buildingKind: string,
  itemId: BackendPricingItemId,
  qty: number
): Promise<ShopSupplyRpcResult> {
  try {
    const env = await dispatchAuthenticatedSurvivalRpc((reqId) =>
      JSON.stringify({
        type: 'SHOP_DEPOSIT_INPUT',
        reqId,
        buildingId,
        buildingKind,
        itemId,
        qty,
      })
    );

    return {
      ok: env.ok === true,
      error: env.error,
      shopSupply: env.shopSupply,
      shelfPricesFc: env.shelfPricesFc,
      producedQty: env.producedQty,
      liquidCoinsFc: env.liquidCoinsFc,
    };
  } catch {
    return { ok: false, error: 'Could not deposit raw material' };
  }
}

export async function toggleShopAutoBuyRpc(
  buildingId: string,
  buildingKind: string,
  autoBuyEnabled: boolean
): Promise<ShopSupplyRpcResult> {
  try {
    const env = await dispatchAuthenticatedSurvivalRpc((reqId) =>
      JSON.stringify({
        type: 'SHOP_TOGGLE_AUTOBUY',
        reqId,
        buildingId,
        buildingKind,
        autoBuyEnabled,
      })
    );

    return {
      ok: env.ok === true,
      error: env.error,
      shopSupply: env.shopSupply,
      shelfPricesFc: env.shelfPricesFc,
      liquidCoinsFc: env.liquidCoinsFc,
    };
  } catch {
    return { ok: false, error: 'Could not update Auto-Buy setting' };
  }
}

export async function buyShopShelfItemRpc(
  buildingId: string,
  buildingKind: string,
  itemId: BackendPricingItemId,
  qty = 1
): Promise<ShopSupplyRpcResult> {
  try {
    const env = await dispatchAuthenticatedSurvivalRpc((reqId) =>
      JSON.stringify({
        type: 'SHOP_BUY_SHELF_ITEM',
        reqId,
        buildingId,
        buildingKind,
        itemId,
        qty,
      })
    );

    return {
      ok: env.ok === true,
      error: env.error,
      shopSupply: env.shopSupply,
      shelfPricesFc: env.shelfPricesFc,
      unitPriceFc: env.unitPriceFc,
      totalCostFc: env.totalCostFc,
      liquidCoinsFc: env.liquidCoinsFc,
      treasuryFc: env.treasuryFc,
      paidFromTreasury: env.paidFromTreasury,
      municipalFinance: env.municipalFinance,
    };
  } catch {
    return { ok: false, error: 'Could not buy from shop shelf' };
  }
}

export async function serveWorkCounterTicketRpc(input: {
  readonly buildingId: string;
  readonly buildingKind: string;
  readonly occupation: string;
  readonly customerNpcId: string;
  readonly consumedInputs: readonly {
    readonly itemId: BackendPricingItemId;
    readonly qty: number;
  }[];
  readonly outputItemId: BackendPricingItemId | null;
  readonly streakCount: number;
}): Promise<ShopSupplyRpcResult> {
  try {
    const env = await dispatchAuthenticatedSurvivalRpc((reqId) =>
      JSON.stringify({
        type: 'WORK_COUNTER_SERVE_TICKET',
        reqId,
        ...input,
      })
    );

    return {
      ok: env.ok === true,
      error: env.error,
      earnedFc: env.earnedFc,
      tipMultiplier: env.tipMultiplier,
      approvalBoostedNpcName: env.approvalBoostedNpcName,
      vipContract: env.vipContract,
      vipContracts: env.vipContracts,
      shopSupply: env.shopSupply,
      shelfPricesFc: env.shelfPricesFc,
      liquidCoinsFc: env.liquidCoinsFc,
    };
  } catch {
    return { ok: false, error: 'Could not serve customer order' };
  }
}

export async function fulfillVipContractRpc(
  contractId: string
): Promise<ShopSupplyRpcResult> {
  try {
    const env = await dispatchAuthenticatedSurvivalRpc((reqId) =>
      JSON.stringify({
        type: 'VIP_CONTRACT_FULFILL',
        reqId,
        contractId,
      })
    );

    return {
      ok: env.ok === true,
      error: env.error,
      earnedFc: env.earnedFc,
      vipContracts: env.vipContracts,
      liquidCoinsFc: env.liquidCoinsFc,
    };
  } catch {
    return { ok: false, error: 'Could not deliver VIP contract' };
  }
}
