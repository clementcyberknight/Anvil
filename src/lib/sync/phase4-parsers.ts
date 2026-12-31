import {
  ANVIL_ACHIEVEMENT_CATALOG,
  type AchievementCategory,
} from '@/constants/phase4-catalog';
import { ANVIL_FEE_DEFAULTS } from '@/constants/sui-contracts';
import {
  parseMistBigInt,
  parseNonNegativeNum,
} from '@/lib/sync/store-catalog';

export type Phase4Result<T> =
  | { readonly ok: true; readonly data: T }
  | { readonly ok: false; readonly error: string; readonly status: number | null };

export interface BuybackQuotePayload {
  readonly objectId: string;
  readonly skuId: string;
  readonly eligible: boolean;
  readonly reason: string | null;
  readonly originalPriceMist: bigint;
  readonly buybackRateBps: number;
  readonly grossMist: bigint;
  readonly feeBps: number;
  readonly feeMist: bigint;
  readonly netMist: bigint;
  readonly cooldownRemainingMs: number;
  readonly expiresAtMs: number | null;
}

export type AchievementStatus = 'LOCKED' | 'UNLOCKED' | 'CLAIMED';

export interface AchievementProgressRecord {
  readonly achievementId: string;
  readonly title: string;
  readonly description: string;
  readonly category: AchievementCategory;
  readonly progress: number;
  readonly target: number;
  readonly status: AchievementStatus;
  readonly voucherRewardMist: bigint;
  readonly imageUrl: string | null;
  readonly unlockedAtMs: number | null;
  readonly claimedAtMs: number | null;
  readonly txDigest: string | null;
}

export interface AchievementsPayload {
  readonly accountId: string;
  readonly rewardVoucherBalanceMist: bigint;
  readonly unlockedCount: number;
  readonly totalCount: number;
  readonly items: readonly AchievementProgressRecord[];
}

export interface AchievementClaimResult {
  readonly achievementId: string;
  readonly status: AchievementStatus;
  readonly voucherRewardMist: bigint;
  readonly txDigest: string | null;
  readonly message: string | null;
}

export interface ExchangeCommodityOverview {
  readonly symbol: string;
  readonly name: string;
  readonly referencePriceMist: bigint;
  readonly backedSupply: bigint;
  readonly epochMintCap: bigint;
  readonly epochMinted: bigint;
  readonly depositFeeBps: number;
  readonly withdrawFeeBps: number;
  readonly paused: boolean;
}

export interface ExchangeOverviewPayload {
  readonly commodities: readonly ExchangeCommodityOverview[];
  readonly totalKioskListings: number;
  readonly kioskPlatformFeeBps: number;
  readonly kioskRoyaltyBps: number;
  readonly updatedAtMs: number | null;
}

export interface KioskListingRecord {
  readonly listingId: string;
  readonly kioskId: string;
  readonly itemId: string;
  readonly assetKey: string;
  readonly name: string;
  readonly series: string;
  readonly serial: number | null;
  readonly sellerAddress: string;
  readonly listedPriceMist: bigint;
  readonly buybackEligible: boolean;
  readonly imageUrl: string | null;
}

export interface KioskListingsPayload {
  readonly listings: readonly KioskListingRecord[];
  readonly floorByAssetKey: readonly {
    readonly assetKey: string;
    readonly floorMist: bigint;
  }[];
}

export interface TreasuryPoolSnapshot {
  readonly objectId: string;
  readonly balanceMist: bigint;
  readonly totalInflowsMist: bigint;
  readonly totalOutflowsMist: bigint;
  readonly reserveFloorMist: bigint;
  readonly paused: boolean;
}

export interface TreasuryTransparencyPayload {
  readonly feeVault: TreasuryPoolSnapshot;
  readonly treasuryLiquidityPool: TreasuryPoolSnapshot;
  readonly rewardPool: TreasuryPoolSnapshot;
  readonly storeFeeBps: number;
  readonly buybackRateBps: number;
  readonly buybackFeeBps: number;
  readonly kioskPlatformFeeBps: number;
  readonly kioskRoyaltyBps: number;
  readonly bridgeDepositFeeBps: number;
  readonly bridgeWithdrawFeeBps: number;
  readonly updatedAtMs: number | null;
}

export type CommodityBridgeDirection = 'DEPOSIT' | 'WITHDRAW';

export interface CommodityBridgeQuotePayload {
  readonly symbol: string;
  readonly direction: CommodityBridgeDirection;
  readonly amount: number;
  readonly feeBps: number;
  readonly feeMist: bigint;
  readonly netAmount: number;
  readonly expiresAtMs: number | null;
  readonly quoteId: string | null;
}

export interface EquippedCosmeticsPayload {
  readonly accountId: string;
  readonly townHallSkin: string | null;
  readonly watchtowerSkin: string | null;
  readonly heroOutfit: string | null;
  readonly nameplate: string | null;
  readonly ownedAssetKeys: readonly string[];
  readonly hasFoundersBundle: boolean;
}

interface BuybackQuoteWire {
  readonly objectId?: string;
  readonly object_id?: string;
  readonly skuId?: string;
  readonly sku_id?: string;
  readonly eligible?: boolean;
  readonly reason?: string | null;
  readonly originalPriceMist?: string | number;
  readonly original_price_mist?: string | number;
  readonly buybackRateBps?: number | string;
  readonly buyback_rate_bps?: number | string;
  readonly grossMist?: string | number;
  readonly gross_mist?: string | number;
  readonly feeBps?: number | string;
  readonly fee_bps?: number | string;
  readonly feeMist?: string | number;
  readonly fee_mist?: string | number;
  readonly netMist?: string | number;
  readonly net_mist?: string | number;
  readonly cooldownRemainingMs?: number | string;
  readonly cooldown_remaining_ms?: number | string;
  readonly expiresAtMs?: number | string | null;
  readonly expires_at_ms?: number | string | null;
}

interface AchievementItemWire {
  readonly achievementId?: string;
  readonly achievement_id?: string;
  readonly title?: string;
  readonly description?: string;
  readonly category?: string;
  readonly progress?: number | string;
  readonly target?: number | string;
  readonly status?: string;
  readonly unlocked?: boolean;
  readonly claimed?: boolean;
  readonly voucherRewardMist?: string | number;
  readonly voucher_reward_mist?: string | number;
  readonly imageUrl?: string | null;
  readonly image_url?: string | null;
  readonly unlockedAtMs?: number | string | null;
  readonly unlocked_at_ms?: number | string | null;
  readonly claimedAtMs?: number | string | null;
  readonly claimed_at_ms?: number | string | null;
  readonly txDigest?: string | null;
  readonly tx_digest?: string | null;
}

interface AchievementsResponseWire {
  readonly accountId?: string;
  readonly account_id?: string;
  readonly rewardVoucherBalanceMist?: string | number;
  readonly reward_voucher_balance_mist?: string | number;
  readonly items?: readonly AchievementItemWire[];
  readonly achievements?: readonly AchievementItemWire[];
}

interface ExchangeCommodityWire {
  readonly symbol?: string;
  readonly name?: string;
  readonly referencePriceMist?: string | number;
  readonly reference_price_mist?: string | number;
  readonly backedSupply?: string | number;
  readonly backed_supply?: string | number;
  readonly epochMintCap?: string | number;
  readonly epoch_mint_cap?: string | number;
  readonly epochMinted?: string | number;
  readonly epoch_minted?: string | number;
  readonly depositFeeBps?: number | string;
  readonly deposit_fee_bps?: number | string;
  readonly withdrawFeeBps?: number | string;
  readonly withdraw_fee_bps?: number | string;
  readonly paused?: boolean;
}

interface ExchangeOverviewWire {
  readonly commodities?: readonly ExchangeCommodityWire[];
  readonly totalKioskListings?: number | string;
  readonly total_kiosk_listings?: number | string;
  readonly kioskPlatformFeeBps?: number | string;
  readonly kiosk_platform_fee_bps?: number | string;
  readonly kioskRoyaltyBps?: number | string;
  readonly kiosk_royalty_bps?: number | string;
  readonly updatedAtMs?: number | string | null;
  readonly updated_at_ms?: number | string | null;
}

interface KioskListingWire {
  readonly listingId?: string;
  readonly listing_id?: string;
  readonly kioskId?: string;
  readonly kiosk_id?: string;
  readonly itemId?: string;
  readonly item_id?: string;
  readonly assetKey?: string;
  readonly asset_key?: string;
  readonly name?: string;
  readonly series?: string;
  readonly serial?: number | string | null;
  readonly sellerAddress?: string;
  readonly seller_address?: string;
  readonly listedPriceMist?: string | number;
  readonly listed_price_mist?: string | number;
  readonly buybackEligible?: boolean;
  readonly buyback_eligible?: boolean;
  readonly imageUrl?: string | null;
  readonly image_url?: string | null;
}

interface KioskFloorWire {
  readonly assetKey?: string;
  readonly asset_key?: string;
  readonly floorMist?: string | number;
  readonly floor_mist?: string | number;
}

interface KioskListingsResponseWire {
  readonly listings?: readonly KioskListingWire[];
  readonly items?: readonly KioskListingWire[];
  readonly floors?: readonly KioskFloorWire[];
}

interface PoolSnapshotWire {
  readonly objectId?: string;
  readonly object_id?: string;
  readonly balanceMist?: string | number;
  readonly balance_mist?: string | number;
  readonly totalInflowsMist?: string | number;
  readonly total_inflows_mist?: string | number;
  readonly totalOutflowsMist?: string | number;
  readonly total_outflows_mist?: string | number;
  readonly reserveFloorMist?: string | number;
  readonly reserve_floor_mist?: string | number;
  readonly paused?: boolean;
}

interface TreasuryTransparencyWire {
  readonly feeVault?: PoolSnapshotWire;
  readonly fee_vault?: PoolSnapshotWire;
  readonly treasuryLiquidityPool?: PoolSnapshotWire;
  readonly treasury_liquidity_pool?: PoolSnapshotWire;
  readonly rewardPool?: PoolSnapshotWire;
  readonly reward_pool?: PoolSnapshotWire;
  readonly storeFeeBps?: number | string;
  readonly store_fee_bps?: number | string;
  readonly buybackRateBps?: number | string;
  readonly buyback_rate_bps?: number | string;
  readonly buybackFeeBps?: number | string;
  readonly buyback_fee_bps?: number | string;
  readonly kioskPlatformFeeBps?: number | string;
  readonly kiosk_platform_fee_bps?: number | string;
  readonly kioskRoyaltyBps?: number | string;
  readonly kiosk_royalty_bps?: number | string;
  readonly bridgeDepositFeeBps?: number | string;
  readonly bridge_deposit_fee_bps?: number | string;
  readonly bridgeWithdrawFeeBps?: number | string;
  readonly bridge_withdraw_fee_bps?: number | string;
  readonly updatedAtMs?: number | string | null;
  readonly updated_at_ms?: number | string | null;
}

interface CommodityQuoteWire {
  readonly symbol?: string;
  readonly direction?: string;
  readonly amount?: number | string;
  readonly feeBps?: number | string;
  readonly fee_bps?: number | string;
  readonly feeMist?: string | number;
  readonly fee_mist?: string | number;
  readonly netAmount?: number | string;
  readonly net_amount?: number | string;
  readonly expiresAtMs?: number | string | null;
  readonly expires_at_ms?: number | string | null;
  readonly quoteId?: string | null;
  readonly quote_id?: string | null;
}

interface CosmeticsProfileWire {
  readonly accountId?: string;
  readonly account_id?: string;
  readonly townHallSkin?: string | null;
  readonly town_hall_skin?: string | null;
  readonly watchtowerSkin?: string | null;
  readonly watchtower_skin?: string | null;
  readonly heroOutfit?: string | null;
  readonly hero_outfit?: string | null;
  readonly nameplate?: string | null;
  readonly ownedAssetKeys?: readonly string[];
  readonly owned_asset_keys?: readonly string[];
  readonly hasFoundersBundle?: boolean;
  readonly has_founders_bundle?: boolean;
}

export function sanitizeString(
  raw: string | null | undefined,
  fallback = ''
): string {
  if (raw === undefined || raw === null) {
    return fallback;
  }

  if (Object.prototype.toString.call(raw) !== '[object String]') {
    return fallback;
  }

  const trimmed = raw.trim();

  return trimmed.length > 0 ? trimmed : fallback;
}

export function sanitizeNullableString(
  raw: string | null | undefined
): string | null {
  if (raw === undefined || raw === null) {
    return null;
  }

  if (Object.prototype.toString.call(raw) !== '[object String]') {
    return null;
  }

  const trimmed = raw.trim();

  return trimmed.length > 0 ? trimmed : null;
}

export function sanitizeHttpsUrl(raw: string | null | undefined): string | null {
  const cleaned = sanitizeNullableString(raw);

  if (cleaned === null) {
    return null;
  }

  if (cleaned.startsWith('https://')) {
    return cleaned;
  }

  return null;
}

function parseAchievementCategory(
  raw: string | undefined,
  fallback: AchievementCategory
): AchievementCategory {
  switch (raw) {
    case 'Builder':
    case 'Raider':
    case 'Politics':
    case 'Trade':
    case 'Survival':
    case 'Special':
      return raw;
    default:
      return fallback;
  }
}

export function parseAchievementStatus(
  raw: string | undefined,
  unlocked: boolean | undefined,
  claimed: boolean | undefined
): AchievementStatus {
  if (raw === 'CLAIMED' || claimed === true) {
    return 'CLAIMED';
  }

  if (raw === 'UNLOCKED' || unlocked === true) {
    return 'UNLOCKED';
  }

  return 'LOCKED';
}

export function parseBuybackQuotePayload(
  rawJson: string,
  fallbackObjectId: string
): BuybackQuotePayload | null {
  const raw: BuybackQuoteWire | null = JSON.parse(rawJson);

  if (raw === null || Object.prototype.toString.call(raw) !== '[object Object]') {
    return null;
  }

  const expiresRaw = parseNonNegativeNum(
    raw.expiresAtMs ?? raw.expires_at_ms,
    0
  );

  return {
    objectId: sanitizeString(raw.objectId ?? raw.object_id, fallbackObjectId),
    skuId: sanitizeString(raw.skuId ?? raw.sku_id, ''),
    eligible: raw.eligible === true,
    reason: sanitizeNullableString(raw.reason),
    originalPriceMist: parseMistBigInt(
      raw.originalPriceMist ?? raw.original_price_mist,
      0n
    ),
    buybackRateBps: parseNonNegativeNum(
      raw.buybackRateBps ?? raw.buyback_rate_bps,
      ANVIL_FEE_DEFAULTS.buybackRateBps
    ),
    grossMist: parseMistBigInt(raw.grossMist ?? raw.gross_mist, 0n),
    feeBps: parseNonNegativeNum(
      raw.feeBps ?? raw.fee_bps,
      ANVIL_FEE_DEFAULTS.buybackFeeBps
    ),
    feeMist: parseMistBigInt(raw.feeMist ?? raw.fee_mist, 0n),
    netMist: parseMistBigInt(raw.netMist ?? raw.net_mist, 0n),
    cooldownRemainingMs: parseNonNegativeNum(
      raw.cooldownRemainingMs ?? raw.cooldown_remaining_ms,
      0
    ),
    expiresAtMs: expiresRaw > 0 ? expiresRaw : null,
  };
}

export function parseAchievementsPayload(
  rawJson: string,
  fallbackAccountId: string
): AchievementsPayload | null {
  const raw: AchievementsResponseWire | null = JSON.parse(rawJson);

  if (raw === null || Object.prototype.toString.call(raw) !== '[object Object]') {
    return null;
  }

  const wireList = Array.isArray(raw.items)
    ? raw.items
    : Array.isArray(raw.achievements)
      ? raw.achievements
      : [];

  const byId = new Map<string, AchievementItemWire>();

  for (const entry of wireList) {
    if (entry === null || Object.prototype.toString.call(entry) !== '[object Object]') {
      continue;
    }

    const id = sanitizeString(entry.achievementId ?? entry.achievement_id);

    if (id.length > 0) {
      byId.set(id, entry);
    }
  }

  const items: AchievementProgressRecord[] = [];
  let unlockedCount = 0;

  for (const seed of ANVIL_ACHIEVEMENT_CATALOG) {
    const wire = byId.get(seed.achievementId);

    const status =
      wire !== undefined
        ? parseAchievementStatus(wire.status, wire.unlocked, wire.claimed)
        : 'LOCKED';

    if (status === 'UNLOCKED' || status === 'CLAIMED') {
      unlockedCount += 1;
    }

    const target = Math.max(
      1,
      parseNonNegativeNum(wire?.target, seed.targetProgress)
    );

    const progress = parseNonNegativeNum(
      wire?.progress,
      status === 'LOCKED' ? 0 : target
    );

    const unlockedAt = parseNonNegativeNum(
      wire?.unlockedAtMs ?? wire?.unlocked_at_ms,
      0
    );

    const claimedAt = parseNonNegativeNum(
      wire?.claimedAtMs ?? wire?.claimed_at_ms,
      0
    );

    items.push({
      achievementId: seed.achievementId,
      title: sanitizeString(wire?.title, seed.title),
      description: sanitizeString(wire?.description, seed.description),
      category: parseAchievementCategory(wire?.category, seed.category),
      progress: Math.min(progress, target),
      target,
      status,
      voucherRewardMist: parseMistBigInt(
        wire?.voucherRewardMist ?? wire?.voucher_reward_mist,
        seed.voucherRewardMist
      ),
      imageUrl: sanitizeHttpsUrl(wire?.imageUrl ?? wire?.image_url) ?? seed.imageUrl,
      unlockedAtMs: unlockedAt > 0 ? unlockedAt : null,
      claimedAtMs: claimedAt > 0 ? claimedAt : null,
      txDigest: sanitizeNullableString(wire?.txDigest ?? wire?.tx_digest),
    });
  }

  return {
    accountId: sanitizeString(raw.accountId ?? raw.account_id, fallbackAccountId),
    rewardVoucherBalanceMist: parseMistBigInt(
      raw.rewardVoucherBalanceMist ?? raw.reward_voucher_balance_mist,
      0n
    ),
    unlockedCount,
    totalCount: items.length,
    items,
  };
}

export function parseExchangeOverviewPayload(
  rawJson: string
): ExchangeOverviewPayload | null {
  const raw: ExchangeOverviewWire | null = JSON.parse(rawJson);

  if (raw === null || Object.prototype.toString.call(raw) !== '[object Object]') {
    return null;
  }

  const wireCommodities = Array.isArray(raw.commodities) ? raw.commodities : [];
  const commodities: ExchangeCommodityOverview[] = [];

  for (const c of wireCommodities) {
    if (c === null || Object.prototype.toString.call(c) !== '[object Object]') {
      continue;
    }

    const symbol = sanitizeString(c.symbol).toUpperCase();

    if (symbol.length === 0) {
      continue;
    }

    commodities.push({
      symbol,
      name: sanitizeString(c.name, symbol),
      referencePriceMist: parseMistBigInt(
        c.referencePriceMist ?? c.reference_price_mist,
        0n
      ),
      backedSupply: parseMistBigInt(c.backedSupply ?? c.backed_supply, 0n),
      epochMintCap: parseMistBigInt(c.epochMintCap ?? c.epoch_mint_cap, 0n),
      epochMinted: parseMistBigInt(c.epochMinted ?? c.epoch_minted, 0n),
      depositFeeBps: parseNonNegativeNum(
        c.depositFeeBps ?? c.deposit_fee_bps,
        ANVIL_FEE_DEFAULTS.bridgeDepositFeeBps
      ),
      withdrawFeeBps: parseNonNegativeNum(
        c.withdrawFeeBps ?? c.withdraw_fee_bps,
        ANVIL_FEE_DEFAULTS.bridgeWithdrawFeeBps
      ),
      paused: c.paused === true,
    });
  }

  const updatedRaw = parseNonNegativeNum(raw.updatedAtMs ?? raw.updated_at_ms, 0);

  return {
    commodities,
    totalKioskListings: parseNonNegativeNum(
      raw.totalKioskListings ?? raw.total_kiosk_listings,
      0
    ),
    kioskPlatformFeeBps: parseNonNegativeNum(
      raw.kioskPlatformFeeBps ?? raw.kiosk_platform_fee_bps,
      ANVIL_FEE_DEFAULTS.kioskPlatformFeeBps
    ),
    kioskRoyaltyBps: parseNonNegativeNum(
      raw.kioskRoyaltyBps ?? raw.kiosk_royalty_bps,
      ANVIL_FEE_DEFAULTS.kioskRoyaltyBps
    ),
    updatedAtMs: updatedRaw > 0 ? updatedRaw : null,
  };
}

export function parseKioskListingsPayload(
  rawJson: string
): KioskListingsPayload | null {
  const raw: KioskListingsResponseWire | null = JSON.parse(rawJson);

  if (raw === null || Object.prototype.toString.call(raw) !== '[object Object]') {
    return null;
  }

  const wireListings = Array.isArray(raw.listings)
    ? raw.listings
    : Array.isArray(raw.items)
      ? raw.items
      : [];

  const listings: KioskListingRecord[] = [];

  for (const l of wireListings) {
    if (l === null || Object.prototype.toString.call(l) !== '[object Object]') {
      continue;
    }

    const itemId = sanitizeString(l.itemId ?? l.item_id);
    const kioskId = sanitizeString(l.kioskId ?? l.kiosk_id);

    if (itemId.length === 0 || kioskId.length === 0) {
      continue;
    }

    const serialNum = parseNonNegativeNum(l.serial, 0);

    listings.push({
      listingId: sanitizeString(l.listingId ?? l.listing_id, `${kioskId}:${itemId}`),
      kioskId,
      itemId,
      assetKey: sanitizeString(l.assetKey ?? l.asset_key),
      name: sanitizeString(l.name, 'Anvil Collectible'),
      series: sanitizeString(l.series, 'Anvil Heirlooms Series 1'),
      serial: serialNum > 0 ? serialNum : null,
      sellerAddress: sanitizeString(l.sellerAddress ?? l.seller_address),
      listedPriceMist: parseMistBigInt(
        l.listedPriceMist ?? l.listed_price_mist,
        0n
      ),
      buybackEligible: l.buybackEligible === true || l.buyback_eligible === true,
      imageUrl: sanitizeHttpsUrl(l.imageUrl ?? l.image_url),
    });
  }

  const floorByAssetKey: {
    readonly assetKey: string;
    readonly floorMist: bigint;
  }[] = [];

  if (Array.isArray(raw.floors)) {
    for (const f of raw.floors) {
      if (f === null || Object.prototype.toString.call(f) !== '[object Object]') {
        continue;
      }

      const key = sanitizeString(f.assetKey ?? f.asset_key);

      if (key.length > 0) {
        floorByAssetKey.push({
          assetKey: key,
          floorMist: parseMistBigInt(f.floorMist ?? f.floor_mist, 0n),
        });
      }
    }
  }

  return { listings, floorByAssetKey };
}

function parsePoolSnapshot(wire: PoolSnapshotWire | undefined): TreasuryPoolSnapshot {
  if (wire === undefined || Object.prototype.toString.call(wire) !== '[object Object]') {
    return {
      objectId: '',
      balanceMist: 0n,
      totalInflowsMist: 0n,
      totalOutflowsMist: 0n,
      reserveFloorMist: 0n,
      paused: false,
    };
  }

  return {
    objectId: sanitizeString(wire.objectId ?? wire.object_id),
    balanceMist: parseMistBigInt(wire.balanceMist ?? wire.balance_mist, 0n),
    totalInflowsMist: parseMistBigInt(
      wire.totalInflowsMist ?? wire.total_inflows_mist,
      0n
    ),
    totalOutflowsMist: parseMistBigInt(
      wire.totalOutflowsMist ?? wire.total_outflows_mist,
      0n
    ),
    reserveFloorMist: parseMistBigInt(
      wire.reserveFloorMist ?? wire.reserve_floor_mist,
      0n
    ),
    paused: wire.paused === true,
  };
}

export function parseTreasuryTransparencyPayload(
  rawJson: string
): TreasuryTransparencyPayload | null {
  const raw: TreasuryTransparencyWire | null = JSON.parse(rawJson);

  if (raw === null || Object.prototype.toString.call(raw) !== '[object Object]') {
    return null;
  }

  const updatedRaw = parseNonNegativeNum(raw.updatedAtMs ?? raw.updated_at_ms, 0);

  return {
    feeVault: parsePoolSnapshot(raw.feeVault ?? raw.fee_vault),
    treasuryLiquidityPool: parsePoolSnapshot(
      raw.treasuryLiquidityPool ?? raw.treasury_liquidity_pool
    ),
    rewardPool: parsePoolSnapshot(raw.rewardPool ?? raw.reward_pool),
    storeFeeBps: parseNonNegativeNum(
      raw.storeFeeBps ?? raw.store_fee_bps,
      ANVIL_FEE_DEFAULTS.storeFeeBps
    ),
    buybackRateBps: parseNonNegativeNum(
      raw.buybackRateBps ?? raw.buyback_rate_bps,
      ANVIL_FEE_DEFAULTS.buybackRateBps
    ),
    buybackFeeBps: parseNonNegativeNum(
      raw.buybackFeeBps ?? raw.buyback_fee_bps,
      ANVIL_FEE_DEFAULTS.buybackFeeBps
    ),
    kioskPlatformFeeBps: parseNonNegativeNum(
      raw.kioskPlatformFeeBps ?? raw.kiosk_platform_fee_bps,
      ANVIL_FEE_DEFAULTS.kioskPlatformFeeBps
    ),
    kioskRoyaltyBps: parseNonNegativeNum(
      raw.kioskRoyaltyBps ?? raw.kiosk_royalty_bps,
      ANVIL_FEE_DEFAULTS.kioskRoyaltyBps
    ),
    bridgeDepositFeeBps: parseNonNegativeNum(
      raw.bridgeDepositFeeBps ?? raw.bridge_deposit_fee_bps,
      ANVIL_FEE_DEFAULTS.bridgeDepositFeeBps
    ),
    bridgeWithdrawFeeBps: parseNonNegativeNum(
      raw.bridgeWithdrawFeeBps ?? raw.bridge_withdraw_fee_bps,
      ANVIL_FEE_DEFAULTS.bridgeWithdrawFeeBps
    ),
    updatedAtMs: updatedRaw > 0 ? updatedRaw : null,
  };
}

export function parseCommodityBridgeQuotePayload(
  rawJson: string,
  fallbackSymbol: string,
  fallbackDirection: CommodityBridgeDirection,
  fallbackAmount: number
): CommodityBridgeQuotePayload | null {
  const raw: CommodityQuoteWire | null = JSON.parse(rawJson);

  if (raw === null || Object.prototype.toString.call(raw) !== '[object Object]') {
    return null;
  }

  const direction: CommodityBridgeDirection =
    raw.direction === 'WITHDRAW' || raw.direction === 'DEPOSIT'
      ? raw.direction
      : fallbackDirection;

  const expiresRaw = parseNonNegativeNum(
    raw.expiresAtMs ?? raw.expires_at_ms,
    0
  );

  return {
    symbol: sanitizeString(raw.symbol, fallbackSymbol).toUpperCase(),
    direction,
    amount: parseNonNegativeNum(raw.amount, fallbackAmount),
    feeBps: parseNonNegativeNum(
      raw.feeBps ?? raw.fee_bps,
      direction === 'DEPOSIT'
        ? ANVIL_FEE_DEFAULTS.bridgeDepositFeeBps
        : ANVIL_FEE_DEFAULTS.bridgeWithdrawFeeBps
    ),
    feeMist: parseMistBigInt(raw.feeMist ?? raw.fee_mist, 0n),
    netAmount: parseNonNegativeNum(
      raw.netAmount ?? raw.net_amount,
      fallbackAmount
    ),
    expiresAtMs: expiresRaw > 0 ? expiresRaw : null,
    quoteId: sanitizeNullableString(raw.quoteId ?? raw.quote_id),
  };
}

export function parseCosmeticsProfilePayload(
  rawJson: string,
  fallbackAccountId: string
): EquippedCosmeticsPayload | null {
  const raw: CosmeticsProfileWire | null = JSON.parse(rawJson);

  if (raw === null || Object.prototype.toString.call(raw) !== '[object Object]') {
    return null;
  }

  const rawKeys = Array.isArray(raw.ownedAssetKeys)
    ? raw.ownedAssetKeys
    : Array.isArray(raw.owned_asset_keys)
      ? raw.owned_asset_keys
      : [];

  const ownedAssetKeys: string[] = [];

  for (const k of rawKeys) {
    const cleaned = sanitizeNullableString(k);

    if (cleaned !== null) {
      ownedAssetKeys.push(cleaned);
    }
  }

  return {
    accountId: sanitizeString(raw.accountId ?? raw.account_id, fallbackAccountId),
    townHallSkin: sanitizeNullableString(raw.townHallSkin ?? raw.town_hall_skin),
    watchtowerSkin: sanitizeNullableString(
      raw.watchtowerSkin ?? raw.watchtower_skin
    ),
    heroOutfit: sanitizeNullableString(raw.heroOutfit ?? raw.hero_outfit),
    nameplate: sanitizeNullableString(raw.nameplate),
    ownedAssetKeys,
    hasFoundersBundle:
      raw.hasFoundersBundle === true || raw.has_founders_bundle === true,
  };
}
