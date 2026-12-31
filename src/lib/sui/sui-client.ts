import '@/lib/hermes-polyfills';

import { SuiClientTypes } from '@mysten/sui/client';
import { SuiGraphQLClient } from '@mysten/sui/graphql';
import { Transaction } from '@mysten/sui/transactions';

import {
  ANVIL_COMMODITY_BRIDGES,
  ANVIL_CONTRACT_OBJECTS,
  ANVIL_DEEPBOOK_TESTNET,
  ANVIL_FEE_DEFAULTS,
  ANVIL_INITIAL_SKUS,
  ANVIL_MOVE_TYPES,
  ANVIL_SUI_EXPLORER_OBJECT_URL,
  ANVIL_SUI_EXPLORER_TX_URL,
  ANVIL_SUI_GRAPHQL_URL,
  ANVIL_SUI_NETWORK,
  type AnvilSkuKindCode,
} from '@/constants/sui-contracts';

export const MIST_PER_SUI = 1_000_000_000n;
export const DEFAULT_STORE_GAS_BUFFER_MIST = 20_000_000n;
export const DEFAULT_SUI_RPC_TIMEOUT_MS = 15_000;
export const DEFAULT_SUI_USD_ESTIMATE = 0.6;

export interface StoreFeeSplit {
  readonly grossMist: bigint;
  readonly feeMist: bigint;
  readonly netMist: bigint;
  readonly feeBps: number;
}

export interface StorePurchaseBuildInput {
  readonly skuId: string;
  readonly kind: AnvilSkuKindCode;
  readonly expectedCatalogVersion: number;
  readonly expectedPriceMist: bigint;
  readonly recipientAddress: string;
  readonly recipientAccountId: string;
  readonly title?: string;
  readonly series?: string;
  readonly imageUrl?: string;
}

export interface BuybackBuildInput {
  readonly collectibleObjectId: string;
}

export interface KioskListBuildInput {
  readonly collectibleObjectId: string;
  readonly priceMist: bigint;
  readonly sellerAddress: string;
  readonly kioskId?: string;
  readonly kioskCapId?: string;
}

export interface KioskBuyBuildInput {
  readonly kioskId: string;
  readonly itemId: string;
  readonly listedPriceMist: bigint;
  readonly totalFeeBps?: number;
}

export interface CommodityBalanceSnapshot {
  readonly symbol: string;
  readonly coinType: string;
  readonly bridgeObjectId: string;
  readonly balance: bigint;
  readonly loaded: boolean;
  readonly error: string | null;
}

export interface CommodityCoinObject {
  readonly objectId: string;
  readonly balance: bigint;
}

export interface CommodityWithdrawBurnBuildInput {
  readonly symbol: string;
  readonly amount: bigint;
  readonly accountId: string;
  readonly feePaymentMist: bigint;
  readonly tokenCoinObjectIds: readonly string[];
}

export interface RedeemVoucherBuildInput {
  readonly voucherObjectId: string;
}

export type DeepBookSwapDirection = 'BASE_TO_QUOTE' | 'QUOTE_TO_BASE';

export interface DeepBookSwapBuildInput {
  readonly poolId: string;
  readonly pair: string;
  readonly baseCoinType: string;
  readonly quoteCoinType: string;
  readonly direction: DeepBookSwapDirection;
  readonly inputAmountRaw: bigint;
  readonly minOutRaw: bigint;
  readonly senderAddress: string;
  readonly inputCoinObjectIds?: readonly string[];
  readonly routerFeeMist?: bigint;
  readonly deepCoinObjectId?: string;
  readonly deepbookPackageId?: string;
  readonly deepCoinType?: string;
}

export interface DeepBookLimitOrderBuildInput {
  readonly poolId: string;
  readonly pair: string;
  readonly baseCoinType: string;
  readonly quoteCoinType: string;
  readonly isBid: boolean;
  readonly priceRaw: bigint;
  readonly quantityRaw: bigint;
  readonly depositAmountRaw: bigint;
  readonly notionalMist: bigint;
  readonly clientOrderId: bigint;
  readonly senderAddress: string;
  readonly orderType?: number;
  readonly selfMatchingOption?: number;
  readonly payWithDeep?: boolean;
  readonly expireTimestampMs?: bigint;
  readonly feePaymentMist?: bigint;
  readonly orderIdHint?: string;
  readonly balanceManagerId?: string;
  readonly depositCoinObjectIds?: readonly string[];
  readonly deepbookPackageId?: string;
}

export interface OwnedRewardVoucher {
  readonly objectId: string;
  readonly claimId: string;
  readonly achievementId: string;
  readonly owner: string;
  readonly suiAmountMist: bigint;
  readonly redeemed: boolean;
  readonly explorerUrl: string;
}

export interface KioskFeeSplit {
  readonly listedPriceMist: bigint;
  readonly feeMist: bigint;
  readonly totalBuyerMist: bigint;
  readonly totalFeeBps: number;
}

export interface WalletTransactionSummary {
  readonly digest: string;
  readonly timestampMs: number | null;
  readonly checkpoint: string | null;
  readonly success: boolean;
  readonly suiDeltaMist: bigint;
  readonly explorerUrl: string;
}

export interface OwnedAnvilAsset {
  readonly objectId: string;
  readonly assetKind: 'PASS' | 'COLLECTIBLE';
  readonly skuId: string;
  readonly title: string;
  readonly assetKey: string;
  readonly imageUrl: string | null;
  readonly startsAtMs: number | null;
  readonly expiresAtMs: number | null;
  readonly serial: number | null;
  readonly series: string | null;
  readonly explorerUrl: string;
}

export interface OnChainSkuSnapshot {
  readonly skuId: string;
  readonly priceMist: bigint;
  readonly kind: AnvilSkuKindCode;
  readonly active: boolean;
  readonly buybackEligible: boolean;
  readonly durationMs: number;
  readonly assetKey: string;
  readonly editionCap: number;
  readonly mintedCount: number;
}

export interface OnChainStoreCatalogSnapshot {
  readonly catalogVersion: number;
  readonly storeFeeBps: number;
  readonly storePaused: boolean;
  readonly skus: readonly OnChainSkuSnapshot[];
}

interface CatalogObjectWire {
  readonly version?: string | number;
  readonly skus?: {
    readonly id?: string;
  };
}

interface FeeScheduleObjectWire {
  readonly store_fee_bps?: string | number;
}

interface StoreStateObjectWire {
  readonly paused?: boolean;
}

interface SkuDynamicFieldWire {
  readonly value?: {
    readonly sku_id?: string;
    readonly price_mist?: string | number;
    readonly kind?: number | string;
    readonly active?: boolean;
    readonly buyback_eligible?: boolean;
    readonly duration_ms?: string | number;
    readonly asset_key?: string;
    readonly edition_cap?: string | number;
    readonly minted_count?: string | number;
  };
}

interface MovePassWire {
  readonly sku_id?: string;
  readonly asset_key?: string;
  readonly image_url?: string;
  readonly starts_at_ms?: string | number;
  readonly expires_at_ms?: string | number;
}

interface MoveCollectibleWire {
  readonly sku_id?: string;
  readonly asset_key?: string;
  readonly name?: string;
  readonly series?: string;
  readonly serial?: string | number;
  readonly image_url?: string;
}

interface DisplayOutputWire {
  readonly name?: string;
  readonly image_url?: string;
}

interface MoveRewardVoucherWire {
  readonly claim_id?: string;
  readonly achievement_id?: string;
  readonly owner?: string;
  readonly sui_amount_mist?: string | number;
  readonly redeemed?: boolean;
}

let sharedGraphQLClient: SuiGraphQLClient | null = null;

export function getSuiTestnetClient(): SuiGraphQLClient {
  if (sharedGraphQLClient === null) {
    sharedGraphQLClient = new SuiGraphQLClient({
      url: ANVIL_SUI_GRAPHQL_URL,
      network: ANVIL_SUI_NETWORK,
    });
  }

  return sharedGraphQLClient;
}

export interface RpcTimeoutHandle {
  readonly signal: AbortSignal;
  readonly cleanup: () => void;
}

export function createRpcTimeoutSignal(
  timeoutMs = DEFAULT_SUI_RPC_TIMEOUT_MS
): RpcTimeoutHandle {
  const controller = new AbortController();

  const timer = setTimeout(() => {
    controller.abort(new Error(`Sui RPC timed out after ${timeoutMs}ms`));
  }, timeoutMs);

  return {
    signal: controller.signal,
    cleanup: () => {
      clearTimeout(timer);
    },
  };
}

export function getSuiScanTxUrl(txDigest: string): string {
  return `${ANVIL_SUI_EXPLORER_TX_URL}${encodeURIComponent(txDigest)}`;
}

export function getSuiScanObjectUrl(objectId: string): string {
  return `${ANVIL_SUI_EXPLORER_OBJECT_URL}${encodeURIComponent(objectId)}`;
}

export function computeStoreFeeSplitMist(
  grossMist: bigint,
  feeBps: number = ANVIL_FEE_DEFAULTS.storeFeeBps
): StoreFeeSplit {
  const safeGross = grossMist < 0n ? 0n : grossMist;

  const normalizedBps = Number.isNaN(feeBps)
    ? ANVIL_FEE_DEFAULTS.storeFeeBps
    : Math.floor(feeBps);

  const clampedBps = Math.max(
    0,
    Math.min(ANVIL_FEE_DEFAULTS.bpsDenominator, normalizedBps)
  );

  const feeMist = (safeGross * BigInt(clampedBps)) / BigInt(ANVIL_FEE_DEFAULTS.bpsDenominator);
  const netMist = safeGross - feeMist;

  return {
    grossMist: safeGross,
    feeMist,
    netMist,
    feeBps: clampedBps,
  };
}

export function formatMistToSui(mist: bigint, fractionDigits = 2): string {
  const isNegative = mist < 0n;
  const absMist = isNegative ? -mist : mist;
  const safeDigits = Number.isNaN(fractionDigits) ? 2 : Math.floor(fractionDigits);
  const digits = Math.max(0, Math.min(9, safeDigits));
  const whole = absMist / MIST_PER_SUI;

  if (digits === 0) {
    return `${isNegative ? '-' : ''}${whole.toString()}`;
  }

  const remainder = absMist % MIST_PER_SUI;
  const scale = 10n ** BigInt(9 - digits);
  const frac = (remainder / scale).toString().padStart(digits, '0');

  return `${isNegative ? '-' : ''}${whole.toString()}.${frac}`;
}

export function formatMistToUsdEstimate(
  mist: bigint,
  usdPerSui: number = DEFAULT_SUI_USD_ESTIMATE
): string {
  if (mist <= 0n || !Number.isFinite(usdPerSui) || usdPerSui <= 0) {
    return '~$0.00 est.';
  }

  const wholeSui = Number(mist / MIST_PER_SUI);
  const fracSui = Number(mist % MIST_PER_SUI) / 1_000_000_000;
  const usd = (wholeSui + fracSui) * usdPerSui;

  if (usd > 0 && usd < 0.01) {
    return '<$0.01 est.';
  }

  return `~$${usd.toFixed(2)} est.`;
}

function parseNonNegativeInt(raw: string | number | undefined, fallback: number): number {
  if (raw === undefined || raw === null) {
    return fallback;
  }

  const tag = Object.prototype.toString.call(raw);

  if (tag === '[object String]' && String(raw).trim().length === 0) {
    return fallback;
  }

  if (tag !== '[object String]' && tag !== '[object Number]') {
    return fallback;
  }

  const parsed = Number(raw);

  if (!Number.isFinite(parsed) || parsed < 0) {
    return fallback;
  }

  return Math.floor(parsed);
}

function parseBigIntMist(raw: string | number | undefined, fallback: bigint): bigint {
  if (raw === undefined || raw === null) {
    return fallback;
  }

  const tag = Object.prototype.toString.call(raw);

  if (tag === '[object String]') {
    const trimmed = String(raw).trim();

    if (trimmed.length === 0) {
      return fallback;
    }

    try {
      const parsed = BigInt(trimmed);

      return parsed < 0n ? fallback : parsed;
    } catch {
      return fallback;
    }
  }

  if (tag === '[object Number]') {
    const num = Number(raw);

    if (!Number.isFinite(num) || !Number.isInteger(num) || num < 0) {
      return fallback;
    }

    try {
      return BigInt(num);
    } catch {
      return fallback;
    }
  }

  return fallback;
}

function parseSkuKindCode(raw: string | number | undefined, fallback: AnvilSkuKindCode): AnvilSkuKindCode {
  const value = parseNonNegativeInt(raw, fallback);

  if (value === 0 || value === 1 || value === 2 || value === 3 || value === 4) {
    return value;
  }

  return fallback;
}

function sanitizeImageUrl(raw: string | undefined): string | null {
  if (raw === undefined) {
    return null;
  }

  const trimmed = raw.trim();

  if (trimmed.startsWith('https://')) {
    return trimmed;
  }

  return null;
}

export function computeKioskFeeSplitMist(
  listedPriceMist: bigint,
  totalFeeBps: number = ANVIL_FEE_DEFAULTS.kioskPlatformFeeBps +
    ANVIL_FEE_DEFAULTS.kioskRoyaltyBps
): KioskFeeSplit {
  const safePrice = listedPriceMist < 0n ? 0n : listedPriceMist;

  const normalizedBps = Number.isNaN(totalFeeBps)
    ? ANVIL_FEE_DEFAULTS.kioskPlatformFeeBps + ANVIL_FEE_DEFAULTS.kioskRoyaltyBps
    : Math.floor(totalFeeBps);

  const clampedBps = Math.max(
    0,
    Math.min(ANVIL_FEE_DEFAULTS.bpsDenominator, normalizedBps)
  );

  const feeMist =
    (safePrice * BigInt(clampedBps)) / BigInt(ANVIL_FEE_DEFAULTS.bpsDenominator);

  return {
    listedPriceMist: safePrice,
    feeMist,
    totalBuyerMist: safePrice + feeMist,
    totalFeeBps: clampedBps,
  };
}

export function buildPurchaseBundleTransaction(
  tx: Transaction,
  input: StorePurchaseBuildInput
): Transaction {
  if (input.skuId.trim().length === 0) {
    throw new Error('SKU identifier is required');
  }

  if (input.expectedPriceMist <= 0n) {
    throw new Error('Store purchase price must be positive');
  }

  if (
    !Number.isSafeInteger(input.expectedCatalogVersion) ||
    input.expectedCatalogVersion <= 0
  ) {
    throw new Error('Catalog version must be positive');
  }

  const [paymentCoin] = tx.splitCoins(tx.gas, [input.expectedPriceMist]);

  tx.moveCall({
    target: `${ANVIL_CONTRACT_OBJECTS.packageId}::anvil_store::purchase_bundle`,
    arguments: [
      tx.object(ANVIL_CONTRACT_OBJECTS.storeStateId),
      tx.object(ANVIL_CONTRACT_OBJECTS.storeCatalogId),
      tx.object(ANVIL_CONTRACT_OBJECTS.feeScheduleId),
      tx.object(ANVIL_CONTRACT_OBJECTS.feeVaultId),
      tx.object(ANVIL_CONTRACT_OBJECTS.treasuryPoolId),
      tx.pure.string(input.skuId),
      tx.pure.u64(input.expectedCatalogVersion),
      tx.pure.u64(input.expectedPriceMist),
      paymentCoin,
      tx.pure.address(input.recipientAddress),
      tx.pure.string(input.recipientAccountId),
      tx.pure.string(input.imageUrl ?? ''),
      tx.object(ANVIL_CONTRACT_OBJECTS.clockObjectId),
    ],
  });

  return tx;
}

export function buildBuybackTransaction(
  tx: Transaction,
  input: BuybackBuildInput
): Transaction {
  const objectId = input.collectibleObjectId.trim();

  if (objectId.length === 0) {
    throw new Error('Collectible object ID is required for buyback');
  }

  tx.moveCall({
    target: `${ANVIL_CONTRACT_OBJECTS.packageId}::anvil_buyback::sell_back_collectible`,
    arguments: [
      tx.object(ANVIL_CONTRACT_OBJECTS.buybackConfigId),
      tx.object(ANVIL_CONTRACT_OBJECTS.storeCatalogId),
      tx.object(ANVIL_CONTRACT_OBJECTS.feeScheduleId),
      tx.object(ANVIL_CONTRACT_OBJECTS.feeVaultId),
      tx.object(ANVIL_CONTRACT_OBJECTS.treasuryPoolId),
      tx.object(ANVIL_CONTRACT_OBJECTS.inventoryVaultId),
      tx.object(objectId),
      tx.object(ANVIL_CONTRACT_OBJECTS.clockObjectId),
    ],
  });

  return tx;
}

export function buildKioskListTransaction(
  tx: Transaction,
  input: KioskListBuildInput
): Transaction {
  const collectibleObjectId = input.collectibleObjectId.trim();
  const sellerAddress = input.sellerAddress.trim();

  if (collectibleObjectId.length === 0) {
    throw new Error('Collectible object ID is required to list on Kiosk');
  }

  if (sellerAddress.length === 0) {
    throw new Error('Seller address is required to list on Kiosk');
  }

  if (input.priceMist <= 0n) {
    throw new Error('Kiosk listing price must be positive');
  }

  const existingKioskId = input.kioskId?.trim() ?? '';
  const existingCapId = input.kioskCapId?.trim() ?? '';

  if (existingKioskId.length > 0 && existingCapId.length > 0) {
    tx.moveCall({
      target: '0x2::kiosk::place_and_list',
      typeArguments: [ANVIL_MOVE_TYPES.collectible],
      arguments: [
        tx.object(existingKioskId),
        tx.object(existingCapId),
        tx.object(collectibleObjectId),
        tx.pure.u64(input.priceMist),
      ],
    });

    return tx;
  }

  const [newKiosk, newKioskCap] = tx.moveCall({
    target: '0x2::kiosk::new',
    arguments: [],
  });

  tx.moveCall({
    target: '0x2::kiosk::place_and_list',
    typeArguments: [ANVIL_MOVE_TYPES.collectible],
    arguments: [
      newKiosk,
      newKioskCap,
      tx.object(collectibleObjectId),
      tx.pure.u64(input.priceMist),
    ],
  });

  tx.moveCall({
    target: '0x2::transfer::public_share_object',
    typeArguments: ['0x2::kiosk::Kiosk'],
    arguments: [newKiosk],
  });

  tx.transferObjects([newKioskCap], tx.pure.address(sellerAddress));

  return tx;
}

export function buildKioskBuyTransaction(
  tx: Transaction,
  input: KioskBuyBuildInput
): Transaction {
  const kioskId = input.kioskId.trim();
  const itemId = input.itemId.trim();

  if (kioskId.length === 0) {
    throw new Error('Kiosk object ID is required');
  }

  if (itemId.length === 0) {
    throw new Error('Item object ID is required');
  }

  if (input.listedPriceMist <= 0n) {
    throw new Error('Kiosk purchase price must be positive');
  }

  const feeSplit = computeKioskFeeSplitMist(
    input.listedPriceMist,
    input.totalFeeBps
  );

  const [pricePayment, feePayment] = tx.splitCoins(tx.gas, [
    feeSplit.listedPriceMist,
    feeSplit.feeMist,
  ]);

  tx.moveCall({
    target: `${ANVIL_CONTRACT_OBJECTS.packageId}::anvil_kiosk_market::purchase_collectible`,
    arguments: [
      tx.object(kioskId),
      tx.object(ANVIL_CONTRACT_OBJECTS.transferPolicyId),
      tx.object(ANVIL_CONTRACT_OBJECTS.feeScheduleId),
      tx.object(ANVIL_CONTRACT_OBJECTS.feeVaultId),
      tx.pure.id(itemId),
      pricePayment,
      feePayment,
    ],
  });

  return tx;
}

export function buildCommodityWithdrawBurnTransaction(
  tx: Transaction,
  input: CommodityWithdrawBurnBuildInput
): Transaction {
  const cleanSymbol = input.symbol.trim().toUpperCase();
  const bridge = ANVIL_COMMODITY_BRIDGES.find((b) => b.symbol === cleanSymbol);

  if (bridge === undefined) {
    throw new Error(`Unsupported commodity symbol: ${input.symbol}`);
  }

  const cleanAccountId = input.accountId.trim();

  if (cleanAccountId.length === 0) {
    throw new Error('Account ID hint is required for commodity bridge');
  }

  const amountBigInt = input.amount;

  if (amountBigInt <= 0n) {
    throw new Error('Commodity burn amount must be a positive integer');
  }

  if (input.feePaymentMist < 0n) {
    throw new Error('Bridge fee payment cannot be negative');
  }

  const validCoinIds: string[] = [];

  for (const rawId of input.tokenCoinObjectIds) {
    const cleanId = rawId.trim();

    if (cleanId.length > 0) {
      validCoinIds.push(cleanId);
    }
  }

  if (validCoinIds.length === 0) {
    throw new Error(`No on-chain ${cleanSymbol} coin objects provided`);
  }

  const primaryCoin = tx.object(validCoinIds[0]);

  if (validCoinIds.length > 1) {
    const extraCoins = validCoinIds.slice(1).map((id) => tx.object(id));

    tx.mergeCoins(primaryCoin, extraCoins);
  }

  const [burnCoin] = tx.splitCoins(primaryCoin, [amountBigInt]);
  const [feePayment] = tx.splitCoins(tx.gas, [input.feePaymentMist]);

  tx.moveCall({
    target: `${ANVIL_CONTRACT_OBJECTS.packageId}::anvil_commodity::withdraw_burn`,
    typeArguments: [bridge.coinType],
    arguments: [
      tx.object(bridge.bridgeObjectId),
      tx.object(ANVIL_CONTRACT_OBJECTS.feeScheduleId),
      tx.object(ANVIL_CONTRACT_OBJECTS.feeVaultId),
      feePayment,
      burnCoin,
      tx.pure.string(cleanAccountId),
    ],
  });

  return tx;
}

export function buildRedeemVoucherTransaction(
  tx: Transaction,
  input: RedeemVoucherBuildInput
): Transaction {
  const cleanVoucherId = input.voucherObjectId.trim();

  if (cleanVoucherId.length === 0) {
    throw new Error('Reward voucher object ID is required');
  }

  tx.moveCall({
    target: `${ANVIL_CONTRACT_OBJECTS.packageId}::anvil_achievements::redeem_voucher_for_sui`,
    arguments: [
      tx.object(ANVIL_CONTRACT_OBJECTS.rewardPoolId),
      tx.object(cleanVoucherId),
    ],
  });

  return tx;
}

const DEEPBOOK_MAX_U64 = 18_446_744_073_709_551_615n;
const DEFAULT_NON_SUI_ROUTER_GROSS_MIST = 1_000_000n;

function isSuiCoinType(coinType: string): boolean {
  const normalized = coinType.trim().toLowerCase();

  return (
    normalized === '0x2::sui::sui' ||
    normalized === ANVIL_DEEPBOOK_TESTNET.suiCoinType.toLowerCase() ||
    normalized.endsWith('::sui::sui')
  );
}

function collectValidObjectIds(
  ids: readonly string[] | undefined
): readonly string[] {
  if (ids === undefined) {
    return [];
  }

  const valid: string[] = [];

  for (const rawId of ids) {
    const cleaned = rawId.trim();

    if (cleaned.length > 0) {
      valid.push(cleaned);
    }
  }

  return valid;
}

export function parseDecimalToRawUnits(raw: string, decimals: number): bigint {
  const cleaned = raw.trim();

  if (
    cleaned.length === 0 ||
    !Number.isSafeInteger(decimals) ||
    decimals < 0 ||
    decimals > 18
  ) {
    return 0n;
  }

  if (!/^\d+(\.\d+)?$/.test(cleaned)) {
    return 0n;
  }

  const parts = cleaned.split('.');
  const wholePart = BigInt(parts[0] ?? '0');

  if (decimals === 0) {
    return wholePart;
  }

  const fracStr = (parts[1] ?? '').slice(0, decimals).padEnd(decimals, '0');
  const scale = 10n ** BigInt(decimals);

  return wholePart * scale + BigInt(fracStr);
}

export function scaleDeepBookLimitPriceRaw(
  priceText: string,
  baseDecimals: number,
  quoteDecimals: number
): bigint {
  const priceScaled9 = parseDecimalToRawUnits(priceText, 9);

  if (priceScaled9 <= 0n) {
    return 0n;
  }

  const quoteScale = 10n ** BigInt(quoteDecimals);
  const baseScale = 10n ** BigInt(baseDecimals);

  return (priceScaled9 * quoteScale) / baseScale;
}

export function computeOrderWrapperFeeMist(
  notionalMist: bigint,
  feeBps: number = ANVIL_FEE_DEFAULTS.orderWrapperFeeBps
): bigint {
  if (notionalMist <= 0n) {
    return 0n;
  }

  const normalizedBps = Number.isNaN(feeBps)
    ? ANVIL_FEE_DEFAULTS.orderWrapperFeeBps
    : Math.floor(feeBps);

  const clampedBps = Math.max(
    0,
    Math.min(ANVIL_FEE_DEFAULTS.bpsDenominator, normalizedBps)
  );

  return (
    (notionalMist * BigInt(clampedBps)) /
    BigInt(ANVIL_FEE_DEFAULTS.bpsDenominator)
  );
}

/**
 * Builds an atomic Sui PTB that collects Anvil's 100 bps market router fee via
 * `anvil_market_router::route_sui_swap_fee` and executes a DeepBook v3 swap
 * (`pool::swap_exact_base_for_quote` or `pool::swap_exact_quote_for_base`).
 */
export function buildDeepBookSwapWithRouterFeeTransaction(
  tx: Transaction,
  input: DeepBookSwapBuildInput
): Transaction {
  const poolId = input.poolId.trim();
  const pair = input.pair.trim();
  const baseCoinType = input.baseCoinType.trim();
  const quoteCoinType = input.quoteCoinType.trim();
  const senderAddress = input.senderAddress.trim();

  if (poolId.length === 0) {
    throw new Error('DeepBook pool object ID is required');
  }

  if (pair.length === 0) {
    throw new Error('DeepBook trading pair is required');
  }

  if (baseCoinType.length === 0 || quoteCoinType.length === 0) {
    throw new Error('DeepBook base and quote coin types are required');
  }

  if (senderAddress.length === 0) {
    throw new Error('Sender address is required for DeepBook swap');
  }

  if (input.inputAmountRaw <= 0n) {
    throw new Error('Swap input amount must be positive');
  }

  if (input.minOutRaw < 0n) {
    throw new Error('Minimum output amount cannot be negative');
  }

  if (input.routerFeeMist !== undefined && input.routerFeeMist < 0n) {
    throw new Error('Router fee cannot be negative');
  }

  const deepbookPackageId =
    input.deepbookPackageId?.trim() || ANVIL_DEEPBOOK_TESTNET.packageId;

  const deepCoinType =
    input.deepCoinType?.trim() || ANVIL_DEEPBOOK_TESTNET.deepCoinType;

  const inputCoinType =
    input.direction === 'BASE_TO_QUOTE' ? baseCoinType : quoteCoinType;

  const inputIsSui = isSuiCoinType(inputCoinType);

  let swapInputCoin: ReturnType<Transaction['splitCoins']>[0];

  if (inputIsSui) {
    const [grossSuiCoin] = tx.splitCoins(tx.gas, [input.inputAmountRaw]);

    const [netSuiCoin] = tx.moveCall({
      target: `${ANVIL_CONTRACT_OBJECTS.packageId}::anvil_market_router::route_sui_swap_fee`,
      arguments: [
        tx.object(ANVIL_CONTRACT_OBJECTS.feeScheduleId),
        tx.object(ANVIL_CONTRACT_OBJECTS.feeVaultId),
        grossSuiCoin,
        tx.pure.string(pair),
      ],
    });

    swapInputCoin = netSuiCoin;
  } else {
    const validCoinIds = collectValidObjectIds(input.inputCoinObjectIds);

    if (validCoinIds.length === 0) {
      throw new Error(
        'No on-chain input coin objects provided for DeepBook swap'
      );
    }

    const primaryCoin = tx.object(validCoinIds[0]);

    if (validCoinIds.length > 1) {
      const extraCoins = validCoinIds.slice(1).map((id) => tx.object(id));

      tx.mergeCoins(primaryCoin, extraCoins);
    }

    const [splitInputCoin] = tx.splitCoins(primaryCoin, [input.inputAmountRaw]);

    swapInputCoin = splitInputCoin;

    const routerGrossMist =
      input.routerFeeMist !== undefined && input.routerFeeMist > 0n
        ? input.routerFeeMist
        : DEFAULT_NON_SUI_ROUTER_GROSS_MIST;

    const [routerFeeSuiCoin] = tx.splitCoins(tx.gas, [routerGrossMist]);

    const [routerRemainderSui] = tx.moveCall({
      target: `${ANVIL_CONTRACT_OBJECTS.packageId}::anvil_market_router::route_sui_swap_fee`,
      arguments: [
        tx.object(ANVIL_CONTRACT_OBJECTS.feeScheduleId),
        tx.object(ANVIL_CONTRACT_OBJECTS.feeVaultId),
        routerFeeSuiCoin,
        tx.pure.string(pair),
      ],
    });

    tx.transferObjects([routerRemainderSui], tx.pure.address(senderAddress));
  }

  const deepCoinId = input.deepCoinObjectId?.trim() ?? '';

  const deepCoin =
    deepCoinId.length > 0
      ? tx.object(deepCoinId)
      : tx.moveCall({
          target: '0x2::coin::zero',
          typeArguments: [deepCoinType],
          arguments: [],
        })[0];

  const swapFunction =
    input.direction === 'BASE_TO_QUOTE'
      ? 'swap_exact_base_for_quote'
      : 'swap_exact_quote_for_base';

  const [outBaseCoin, outQuoteCoin, outDeepCoin] = tx.moveCall({
    target: `${deepbookPackageId}::pool::${swapFunction}`,
    typeArguments: [baseCoinType, quoteCoinType],
    arguments: [
      tx.object(poolId),
      swapInputCoin,
      deepCoin,
      tx.pure.u64(input.minOutRaw),
      tx.object(ANVIL_CONTRACT_OBJECTS.clockObjectId),
    ],
  });

  tx.transferObjects(
    [outBaseCoin, outQuoteCoin, outDeepCoin],
    tx.pure.address(senderAddress)
  );

  return tx;
}

/**
 * Builds an atomic Sui PTB that charges Anvil's 50 bps order-wrapper fee via
 * `anvil_order_wrapper::charge_limit_order_fee`, prepares/funds a DeepBook v3
 * `BalanceManager`, generates a `TradeProof`, and calls `pool::place_limit_order`.
 */
export function buildDeepBookLimitOrderWithWrapperTransaction(
  tx: Transaction,
  input: DeepBookLimitOrderBuildInput
): Transaction {
  const poolId = input.poolId.trim();
  const pair = input.pair.trim();
  const baseCoinType = input.baseCoinType.trim();
  const quoteCoinType = input.quoteCoinType.trim();
  const senderAddress = input.senderAddress.trim();

  if (poolId.length === 0) {
    throw new Error('DeepBook pool object ID is required');
  }

  if (pair.length === 0) {
    throw new Error('DeepBook trading pair is required');
  }

  if (baseCoinType.length === 0 || quoteCoinType.length === 0) {
    throw new Error('DeepBook base and quote coin types are required');
  }

  if (senderAddress.length === 0) {
    throw new Error('Sender address is required for DeepBook limit order');
  }

  if (input.priceRaw <= 0n) {
    throw new Error('Limit order price must be positive');
  }

  if (input.quantityRaw <= 0n) {
    throw new Error('Limit order quantity must be positive');
  }

  if (input.depositAmountRaw <= 0n) {
    throw new Error('Limit order deposit amount must be positive');
  }

  if (input.notionalMist <= 0n) {
    throw new Error('Limit order notional in MIST must be positive');
  }

  if (input.clientOrderId <= 0n) {
    throw new Error('Client order ID must be positive');
  }

  const orderType = input.orderType ?? 0;

  if (!Number.isInteger(orderType) || orderType < 0 || orderType > 3) {
    throw new Error('Order type must be an integer between 0 and 3');
  }

  const selfMatchingOption = input.selfMatchingOption ?? 0;

  if (
    !Number.isInteger(selfMatchingOption) ||
    selfMatchingOption < 0 ||
    selfMatchingOption > 3
  ) {
    throw new Error('Self-matching option must be an integer between 0 and 3');
  }

  const expireTimestampMs = input.expireTimestampMs ?? DEEPBOOK_MAX_U64;

  if (expireTimestampMs <= 0n) {
    throw new Error('Order expiration timestamp must be positive');
  }

  const minWrapperFeeMist = computeOrderWrapperFeeMist(input.notionalMist);
  const feePaymentMist = input.feePaymentMist ?? minWrapperFeeMist;

  if (feePaymentMist < minWrapperFeeMist) {
    throw new Error('Order wrapper fee payment is below required fee');
  }

  const deepbookPackageId =
    input.deepbookPackageId?.trim() || ANVIL_DEEPBOOK_TESTNET.packageId;

  const orderIdHint =
    input.orderIdHint?.trim() || input.clientOrderId.toString();

  const [feePaymentCoin] = tx.splitCoins(tx.gas, [feePaymentMist]);

  tx.moveCall({
    target: `${ANVIL_CONTRACT_OBJECTS.packageId}::anvil_order_wrapper::charge_limit_order_fee`,
    arguments: [
      tx.object(ANVIL_CONTRACT_OBJECTS.feeScheduleId),
      tx.object(ANVIL_CONTRACT_OBJECTS.feeVaultId),
      feePaymentCoin,
      tx.pure.u64(input.notionalMist),
      tx.pure.string(pair),
      tx.pure.string(orderIdHint),
    ],
  });

  const existingBalanceManagerId = input.balanceManagerId?.trim() ?? '';
  const createdBalanceManager = existingBalanceManagerId.length === 0;

  const balanceManager = createdBalanceManager
    ? tx.moveCall({
        target: `${deepbookPackageId}::balance_manager::new`,
        arguments: [],
      })[0]
    : tx.object(existingBalanceManagerId);

  const depositCoinType = input.isBid ? quoteCoinType : baseCoinType;

  let depositCoin: ReturnType<Transaction['splitCoins']>[0];

  if (isSuiCoinType(depositCoinType)) {
    const [suiDepositCoin] = tx.splitCoins(tx.gas, [input.depositAmountRaw]);

    depositCoin = suiDepositCoin;
  } else {
    const validCoinIds = collectValidObjectIds(input.depositCoinObjectIds);

    if (validCoinIds.length === 0) {
      throw new Error(
        'No on-chain deposit coin objects provided for DeepBook limit order'
      );
    }

    const primaryCoin = tx.object(validCoinIds[0]);

    if (validCoinIds.length > 1) {
      const extraCoins = validCoinIds.slice(1).map((id) => tx.object(id));

      tx.mergeCoins(primaryCoin, extraCoins);
    }

    const [splitDepositCoin] = tx.splitCoins(primaryCoin, [
      input.depositAmountRaw,
    ]);

    depositCoin = splitDepositCoin;
  }

  tx.moveCall({
    target: `${deepbookPackageId}::balance_manager::deposit`,
    typeArguments: [depositCoinType],
    arguments: [balanceManager, depositCoin],
  });

  const [tradeProof] = tx.moveCall({
    target: `${deepbookPackageId}::balance_manager::generate_proof_as_owner`,
    arguments: [balanceManager],
  });

  tx.moveCall({
    target: `${deepbookPackageId}::pool::place_limit_order`,
    typeArguments: [baseCoinType, quoteCoinType],
    arguments: [
      tx.object(poolId),
      balanceManager,
      tradeProof,
      tx.pure.u64(input.clientOrderId),
      tx.pure.u8(orderType),
      tx.pure.u8(selfMatchingOption),
      tx.pure.u64(input.priceRaw),
      tx.pure.u64(input.quantityRaw),
      tx.pure.bool(input.isBid),
      tx.pure.bool(input.payWithDeep ?? false),
      tx.pure.u64(expireTimestampMs),
      tx.object(ANVIL_CONTRACT_OBJECTS.clockObjectId),
    ],
  });

  if (createdBalanceManager) {
    tx.moveCall({
      target: '0x2::transfer::public_share_object',
      typeArguments: [ANVIL_DEEPBOOK_TESTNET.balanceManagerType],
      arguments: [balanceManager],
    });
  }

  return tx;
}

export function buildStorePurchaseTransaction(
  tx: Transaction,
  input: StorePurchaseBuildInput
): Transaction {
  if (input.kind === 4) {
    return buildPurchaseBundleTransaction(tx, input);
  }

  if (input.skuId.trim().length === 0) {
    throw new Error('SKU identifier is required');
  }

  if (input.expectedPriceMist <= 0n) {
    throw new Error('Store purchase price must be positive');
  }

  if (!Number.isSafeInteger(input.expectedCatalogVersion) || input.expectedCatalogVersion <= 0) {
    throw new Error('Catalog version must be positive');
  }

  const [paymentCoin] = tx.splitCoins(tx.gas, [input.expectedPriceMist]);

  const sharedArgs = [
    tx.object(ANVIL_CONTRACT_OBJECTS.storeStateId),
    tx.object(ANVIL_CONTRACT_OBJECTS.storeCatalogId),
    tx.object(ANVIL_CONTRACT_OBJECTS.feeScheduleId),
    tx.object(ANVIL_CONTRACT_OBJECTS.feeVaultId),
    tx.object(ANVIL_CONTRACT_OBJECTS.treasuryPoolId),
    tx.pure.string(input.skuId),
    tx.pure.u64(input.expectedCatalogVersion),
    tx.pure.u64(input.expectedPriceMist),
    paymentCoin,
  ];

  if (input.kind === 0 || input.kind === 1) {
    tx.moveCall({
      target: `${ANVIL_CONTRACT_OBJECTS.packageId}::anvil_store::purchase_consumable`,
      arguments: [
        ...sharedArgs,
        tx.pure.string(input.recipientAccountId),
        tx.object(ANVIL_CONTRACT_OBJECTS.clockObjectId),
      ],
    });

    return tx;
  }

  if (input.kind === 2) {
    tx.moveCall({
      target: `${ANVIL_CONTRACT_OBJECTS.packageId}::anvil_store::purchase_pass`,
      arguments: [
        ...sharedArgs,
        tx.pure.address(input.recipientAddress),
        tx.pure.string(input.recipientAccountId),
        tx.pure.string(input.imageUrl ?? ''),
        tx.object(ANVIL_CONTRACT_OBJECTS.clockObjectId),
      ],
    });

    return tx;
  }

  tx.moveCall({
    target: `${ANVIL_CONTRACT_OBJECTS.packageId}::anvil_store::purchase_collectible`,
    arguments: [
      ...sharedArgs,
      tx.pure.address(input.recipientAddress),
      tx.pure.string(input.recipientAccountId),
      tx.pure.string(input.title ?? input.skuId),
      tx.pure.string(input.series ?? 'Anvil'),
      tx.pure.string(input.imageUrl ?? ''),
      tx.object(ANVIL_CONTRACT_OBJECTS.clockObjectId),
    ],
  });

  return tx;
}

export function parseCommodityBalanceValue(
  rawBalance: string | number | undefined
): bigint {
  return parseBigIntMist(rawBalance, 0n);
}

export async function fetchCommodityBalances(
  ownerAddress: string
): Promise<readonly CommodityBalanceSnapshot[]> {
  const client = getSuiTestnetClient();
  const { signal, cleanup } = createRpcTimeoutSignal();

  try {
    const settled = await Promise.allSettled(
      ANVIL_COMMODITY_BRIDGES.map(async (bridge) => {
        const res = await client.getBalance({
          owner: ownerAddress,
          coinType: bridge.coinType,
          signal,
        });

        return parseCommodityBalanceValue(res.balance.balance);
      })
    );

    const results: CommodityBalanceSnapshot[] = [];

    for (let i = 0; i < ANVIL_COMMODITY_BRIDGES.length; i += 1) {
      const bridge = ANVIL_COMMODITY_BRIDGES[i];
      const entry = settled[i];

      if (entry !== undefined && entry.status === 'fulfilled') {
        results.push({
          symbol: bridge.symbol,
          coinType: bridge.coinType,
          bridgeObjectId: bridge.bridgeObjectId,
          balance: entry.value,
          loaded: true,
          error: null,
        });
      } else {
        const msg =
          entry !== undefined &&
          entry.status === 'rejected' &&
          entry.reason instanceof Error
            ? entry.reason.message
            : 'Balance unavailable';

        results.push({
          symbol: bridge.symbol,
          coinType: bridge.coinType,
          bridgeObjectId: bridge.bridgeObjectId,
          balance: 0n,
          loaded: false,
          error: msg,
        });
      }
    }

    return results;
  } finally {
    cleanup();
  }
}

export async function fetchSuiBalanceMist(suiAddress: string): Promise<bigint> {
  const client = getSuiTestnetClient();
  const { signal, cleanup } = createRpcTimeoutSignal();

  try {
    const res = await client.getBalance({
      owner: suiAddress,
      coinType: '0x2::sui::SUI',
      signal,
    });

    return parseBigIntMist(res.balance.balance, 0n);
  } finally {
    cleanup();
  }
}

export async function fetchWalletTransactions(
  suiAddress: string,
  limit = 15
): Promise<readonly WalletTransactionSummary[]> {
  const client = getSuiTestnetClient();
  const normalizedAddress = suiAddress.toLowerCase();
  const cappedLimit = Math.max(1, Math.min(30, Math.floor(limit)));
  const { signal, cleanup } = createRpcTimeoutSignal();

  try {
    const response = await client.listTransactions({
      filter: { affectedAddress: suiAddress },
      order: 'descending',
      limit: cappedLimit,
      include: { balanceChanges: true, effects: true },
      signal,
    });

    const summaries: WalletTransactionSummary[] = [];

    for (const entry of response.transactions) {
      const tx =
        entry.$kind === 'Transaction' ? entry.Transaction : entry.FailedTransaction;

      let suiDeltaMist = 0n;

      for (const change of tx.balanceChanges) {
        const matchesOwner = change.address.toLowerCase() === normalizedAddress;

        const isSuiCoin =
          change.coinType === '0x2::sui::SUI' || change.coinType.endsWith('::sui::SUI');

        if (matchesOwner && isSuiCoin) {
          try {
            suiDeltaMist += BigInt(change.amount);
          } catch {
            // Ignore malformed numeric delta from wire
          }
        }
      }

      summaries.push({
        digest: tx.digest,
        timestampMs: tx.timestampMs,
        checkpoint: tx.checkpoint,
        success: tx.status.success,
        suiDeltaMist,
        explorerUrl: getSuiScanTxUrl(tx.digest),
      });
    }

    return summaries;
  } finally {
    cleanup();
  }
}

function decodePassAsset(
  obj: SuiClientTypes.Object<{ readonly json: true; readonly display: true }>
): OwnedAnvilAsset {
  const rawJson = obj.json !== null ? JSON.stringify(obj.json) : '{}';
  const parsed: MovePassWire = JSON.parse(rawJson);
  const rawDisplay = obj.display?.output != null ? JSON.stringify(obj.display.output) : '{}';
  const display: DisplayOutputWire = JSON.parse(rawDisplay);

  const skuId = String(parsed.sku_id ?? 'anvil_pass');
  const assetKey = String(parsed.asset_key ?? skuId);

  const matchingSeed = ANVIL_INITIAL_SKUS.find((s) => s.skuId === skuId);

  const title =
    display.name !== undefined && display.name.trim().length > 0
      ? display.name
      : matchingSeed?.title ?? skuId;

  const startsAt = parseNonNegativeInt(parsed.starts_at_ms, 0);
  const expiresAt = parseNonNegativeInt(parsed.expires_at_ms, 0);

  return {
    objectId: obj.objectId,
    assetKind: 'PASS',
    skuId,
    title,
    assetKey,
    imageUrl: sanitizeImageUrl(display.image_url) ?? sanitizeImageUrl(parsed.image_url),
    startsAtMs: startsAt > 0 ? startsAt : null,
    expiresAtMs: expiresAt > 0 ? expiresAt : null,
    serial: null,
    series: 'Soulbound Pass',
    explorerUrl: getSuiScanObjectUrl(obj.objectId),
  };
}

function decodeCollectibleAsset(
  obj: SuiClientTypes.Object<{ readonly json: true; readonly display: true }>
): OwnedAnvilAsset {
  const rawJson = obj.json !== null ? JSON.stringify(obj.json) : '{}';
  const parsed: MoveCollectibleWire = JSON.parse(rawJson);
  const rawDisplay = obj.display?.output != null ? JSON.stringify(obj.display.output) : '{}';
  const display: DisplayOutputWire = JSON.parse(rawDisplay);

  const skuId = String(parsed.sku_id ?? 'anvil_collectible');
  const assetKey = String(parsed.asset_key ?? skuId);

  const title =
    parsed.name !== undefined && parsed.name.trim().length > 0
      ? parsed.name
      : display.name !== undefined && display.name.trim().length > 0
        ? display.name
        : skuId;

  const serialNum = parseNonNegativeInt(parsed.serial, 0);

  return {
    objectId: obj.objectId,
    assetKind: 'COLLECTIBLE',
    skuId,
    title,
    assetKey,
    imageUrl: sanitizeImageUrl(display.image_url) ?? sanitizeImageUrl(parsed.image_url),
    startsAtMs: null,
    expiresAtMs: null,
    serial: serialNum > 0 ? serialNum : null,
    series: parsed.series !== undefined ? String(parsed.series) : null,
    explorerUrl: getSuiScanObjectUrl(obj.objectId),
  };
}

export async function fetchCommodityCoins(
  ownerAddress: string,
  coinType: string
): Promise<readonly CommodityCoinObject[]> {
  const client = getSuiTestnetClient();
  const { signal, cleanup } = createRpcTimeoutSignal();

  try {
    const res = await client.listCoins({
      owner: ownerAddress,
      coinType,
      limit: 50,
      signal,
    });

    const coins: CommodityCoinObject[] = [];

    for (const coin of res.objects) {
      coins.push({
        objectId: coin.objectId,
        balance: parseCommodityBalanceValue(coin.balance),
      });
    }

    return coins;
  } finally {
    cleanup();
  }
}

export async function fetchOwnedRewardVouchers(
  suiAddress: string
): Promise<readonly OwnedRewardVoucher[]> {
  const client = getSuiTestnetClient();
  const { signal, cleanup } = createRpcTimeoutSignal();

  try {
    const res = await client.listOwnedObjects({
      owner: suiAddress,
      type: ANVIL_MOVE_TYPES.rewardVoucher,
      limit: 50,
      include: { json: true },
      signal,
    });

    const vouchers: OwnedRewardVoucher[] = [];

    for (const obj of res.objects) {
      const rawJson = obj.json !== null ? JSON.stringify(obj.json) : '{}';
      const parsed: MoveRewardVoucherWire = JSON.parse(rawJson);

      vouchers.push({
        objectId: obj.objectId,
        claimId: String(parsed.claim_id ?? ''),
        achievementId: String(parsed.achievement_id ?? ''),
        owner: String(parsed.owner ?? suiAddress),
        suiAmountMist: parseBigIntMist(parsed.sui_amount_mist, 0n),
        redeemed: parsed.redeemed === true,
        explorerUrl: getSuiScanObjectUrl(obj.objectId),
      });
    }

    return vouchers;
  } finally {
    cleanup();
  }
}

export async function fetchOwnedAnvilAssets(
  suiAddress: string
): Promise<readonly OwnedAnvilAsset[]> {
  const client = getSuiTestnetClient();
  const { signal, cleanup } = createRpcTimeoutSignal();

  try {
    const [passRes, collectibleRes] = await Promise.all([
      client.listOwnedObjects({
        owner: suiAddress,
        type: ANVIL_MOVE_TYPES.pass,
        limit: 50,
        include: { json: true, display: true },
        signal,
      }),
      client.listOwnedObjects({
        owner: suiAddress,
        type: ANVIL_MOVE_TYPES.collectible,
        limit: 50,
        include: { json: true, display: true },
        signal,
      }),
    ]);

    const assets: OwnedAnvilAsset[] = [];

    for (const passObj of passRes.objects) {
      assets.push(decodePassAsset(passObj));
    }

    for (const itemObj of collectibleRes.objects) {
      assets.push(decodeCollectibleAsset(itemObj));
    }

    return assets;
  } finally {
    cleanup();
  }
}

export async function fetchOnChainStoreCatalog(): Promise<OnChainStoreCatalogSnapshot> {
  const client = getSuiTestnetClient();
  const { signal, cleanup } = createRpcTimeoutSignal();

  try {
    const res = await client.getObjects({
      objectIds: [
        ANVIL_CONTRACT_OBJECTS.storeCatalogId,
        ANVIL_CONTRACT_OBJECTS.feeScheduleId,
        ANVIL_CONTRACT_OBJECTS.storeStateId,
      ],
      include: { json: true },
      signal,
    });

    const [catalogObj, feeObj, storeObj] = res.objects;

    let catalogVersion: number = ANVIL_CONTRACT_OBJECTS.catalogVersion;
    let skuTableId: string | null = null;

    if (catalogObj !== undefined && !(catalogObj instanceof Error) && catalogObj.json !== null) {
      const parsedCatalog: CatalogObjectWire = JSON.parse(JSON.stringify(catalogObj.json));

      catalogVersion = parseNonNegativeInt(parsedCatalog.version, catalogVersion);

      if (parsedCatalog.skus?.id !== undefined && parsedCatalog.skus.id.startsWith('0x')) {
        skuTableId = parsedCatalog.skus.id;
      }
    }

    let storeFeeBps: number = ANVIL_FEE_DEFAULTS.storeFeeBps;

    if (feeObj !== undefined && !(feeObj instanceof Error) && feeObj.json !== null) {
      const parsedFee: FeeScheduleObjectWire = JSON.parse(JSON.stringify(feeObj.json));

      storeFeeBps = parseNonNegativeInt(parsedFee.store_fee_bps, storeFeeBps);
    }

    let storePaused = false;

    if (storeObj !== undefined && !(storeObj instanceof Error) && storeObj.json !== null) {
      const parsedStore: StoreStateObjectWire = JSON.parse(JSON.stringify(storeObj.json));

      storePaused = parsedStore.paused === true;
    }

    const onChainSkus: OnChainSkuSnapshot[] = [];

    if (skuTableId !== null) {
      const fieldsRes = await client.listDynamicFields({
        parentId: skuTableId,
        limit: 50,
        signal,
      });

      const fieldIds: string[] = [];

      for (const field of fieldsRes.dynamicFields) {
        fieldIds.push(field.fieldId);
      }

      if (fieldIds.length > 0) {
        const fieldObjects = await client.getObjects({
          objectIds: fieldIds,
          include: { json: true },
          signal,
        });

        for (const fieldObj of fieldObjects.objects) {
          if (fieldObj instanceof Error || fieldObj.json === null) {
            continue;
          }

          const parsedField: SkuDynamicFieldWire = JSON.parse(JSON.stringify(fieldObj.json));
          const skuVal = parsedField.value;

          if (skuVal === undefined || skuVal.sku_id === undefined) {
            continue;
          }

          const matchingSeed = ANVIL_INITIAL_SKUS.find((s) => s.skuId === skuVal.sku_id);

          onChainSkus.push({
            skuId: skuVal.sku_id,
            priceMist: parseBigIntMist(skuVal.price_mist, matchingSeed?.priceMist ?? 0n),
            kind: parseSkuKindCode(skuVal.kind, matchingSeed?.kind ?? 0),
            active: skuVal.active === true,
            buybackEligible: skuVal.buyback_eligible === true,
            durationMs: parseNonNegativeInt(skuVal.duration_ms, matchingSeed?.durationMs ?? 0),
            assetKey: String(skuVal.asset_key ?? matchingSeed?.assetKey ?? skuVal.sku_id),
            editionCap: parseNonNegativeInt(skuVal.edition_cap, matchingSeed?.editionCap ?? 0),
            mintedCount: parseNonNegativeInt(skuVal.minted_count, 0),
          });
        }
      }
    }

    if (onChainSkus.length === 0) {
      for (const seed of ANVIL_INITIAL_SKUS) {
        onChainSkus.push({
          skuId: seed.skuId,
          priceMist: seed.priceMist,
          kind: seed.kind,
          active: seed.active,
          buybackEligible: seed.buybackEligible,
          durationMs: seed.durationMs,
          assetKey: seed.assetKey,
          editionCap: seed.editionCap,
          mintedCount: 0,
        });
      }
    }

    return {
      catalogVersion,
      storeFeeBps,
      storePaused,
      skus: onChainSkus,
    };
  } finally {
    cleanup();
  }
}
