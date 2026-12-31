import {
  ANVIL_CONTRACT_OBJECTS,
  ANVIL_FEE_DEFAULTS,
  ANVIL_INITIAL_SKUS,
  type AnvilSkuKindCode,
} from '@/constants/sui-contracts';
import {
  getStoreSkuArtUrl,
  V3_ASSET_GROUPS,
  type V3AssetId,
} from '@/constants/v3-asset-manifest';
import {
  DEFAULT_SUI_USD_ESTIMATE,
  formatMistToSui,
} from '@/lib/sui/sui-client';

export interface StoreCatalogItem {
  readonly skuId: string;
  readonly title: string;
  readonly description: string;
  readonly entitlementSummary: string;
  readonly stackingRule: string;
  readonly priceMist: bigint;
  readonly priceSui: string;
  readonly kind: AnvilSkuKindCode;
  readonly active: boolean;
  readonly buybackEligible: boolean;
  readonly durationMs: number;
  readonly assetKey: string;
  readonly assetUrl: string | null;
  readonly editionCap: number;
  readonly mintedCount: number;
  readonly feeBps: number;
}

export interface StoreCatalogResponse {
  readonly catalogVersion: number;
  readonly storeFeeBps: number;
  readonly storePaused: boolean;
  readonly suiUsdEstimate: number;
  readonly items: readonly StoreCatalogItem[];
  readonly source: 'API' | 'CHAIN_FALLBACK';
  readonly warning: string | null;
}

export interface SkuCopyMeta {
  readonly title: string;
  readonly description: string;
  readonly entitlementSummary: string;
  readonly stackingRule: string;
}

export const SKU_COPY_BY_ID = {
  hearth_stew_pack: {
    title: 'Emergency Hearth & Stew Pack',
    description:
      'Restores full HP & Hunger immediately when alive and packs 3 Fish Stew + 4 Firewood.',
    entitlementSummary: 'Full HP & Hunger + 3 Fish Stew + 4 Firewood',
    stackingRule:
      'If your Yeti is currently downed, this pack queues safely until Hospital revival.',
  },
  instant_rush_pickaxe: {
    title: 'Instant Rush & Pickaxe Reforge',
    description:
      'Repairs Pickaxe durability to 100% and completes your active Mine/Greenhouse timer or grants 1 Rush Token.',
    entitlementSummary: '100% Pickaxe Repair + 1 Rush Token',
    stackingRule:
      'Auto-completes an active mining expedition first; otherwise stored as a stackable Rush Token.',
  },
  peace_shield_24h: {
    title: '24h Sovereign Peace Shield',
    description:
      'Shields your home valley from rival raids for 24 hours with durable restart-safe protection.',
    entitlementSummary: '+24h Home Valley Peace Shield (72h cap)',
    stackingRule:
      'Extends active shield up to 72h max; cleared early if you launch an offensive raid.',
  },
  royal_yeti_pass_30d: {
    title: '30-Day Royal Yeti Pass',
    description:
      'Soulbound 30-day pass: daily Rush Token + 2 Fish Stew, weekly 12h shield, and 0% FC export fee.',
    entitlementSummary:
      'Soulbound Pass · Daily Stew & Rush · Weekly 12h Shield · 0% Export Fee',
    stackingRule:
      'Non-transferable soulbound receipt. Renewals extend expiration by +30 days.',
  },
  war_marshal_crate: {
    title: 'War Marshal Ration Crate',
    description:
      'Campaign supplies and garrison rations granting a temporary War Marshal raid & defense buff.',
    entitlementSummary: 'War Marshal Buff + Raid & Garrison Rations',
    stackingRule:
      'Delivered immediately to your linked Anvil account once Sui Testnet finality confirms.',
  },
  plaza_campaign_feast: {
    title: 'Plaza Campaign Feast',
    description:
      'Host a valley-wide banquet to rally citizens and boost mayoral approval during elections.',
    entitlementSummary: 'Plaza Feast Approval Rally + Citizen Banquet Buff',
    stackingRule:
      'Triggers a feast cooldown shared across your valley to prevent election spam.',
  },
  town_steward_7d: {
    title: '7-Day Town Steward + 2nd Build Slot',
    description:
      'Soulbound 7-day steward charter unlocking a concurrent second construction slot across your valley.',
    entitlementSummary: 'Soulbound Pass · 7d Steward · 2 Build Slots',
    stackingRule:
      'Non-transferable soulbound receipt. Renewals extend your 2nd build slot by +7 days.',
  },
  founders_golden_citadel: {
    title: "Founder's Golden Citadel Bundle",
    description:
      'Perpetual Golden Town Hall, Watchtower, Sovereign Outfit, VIP Gold Nameplate & 30d Royal Pass.',
    entitlementSummary:
      '4 Perpetual Cosmetics (Kiosk-tradable & Buyback-eligible) + 30d Pass',
    stackingRule:
      'Mints 4 perpetual NFTs sharing the bundle cost basis equally plus a soulbound 30d Royal Pass.',
  },
} as const satisfies Record<string, SkuCopyMeta>;

interface CatalogApiItemWire {
  readonly skuId?: string;
  readonly sku_id?: string;
  readonly title?: string;
  readonly description?: string;
  readonly priceMist?: string | number;
  readonly price_mist?: string | number;
  readonly priceSui?: string;
  readonly price_sui?: string;
  readonly kind?: number | string;
  readonly active?: boolean;
  readonly buybackEligible?: boolean;
  readonly buyback_eligible?: boolean;
  readonly durationMs?: number | string;
  readonly duration_ms?: number | string;
  readonly assetKey?: string;
  readonly asset_key?: string;
  readonly assetUrl?: string | null;
  readonly asset_url?: string | null;
  readonly editionCap?: number | string;
  readonly edition_cap?: number | string;
  readonly mintedCount?: number | string;
  readonly minted_count?: number | string;
  readonly feeBps?: number | string;
  readonly fee_bps?: number | string;
}

interface CatalogApiResponseWire {
  readonly catalogVersion?: number | string;
  readonly catalog_version?: number | string;
  readonly storeFeeBps?: number | string;
  readonly store_fee_bps?: number | string;
  readonly feeBps?: number | string;
  readonly storePaused?: boolean;
  readonly paused?: boolean;
  readonly suiUsdEstimate?: number | string;
  readonly items?: readonly CatalogApiItemWire[];
  readonly skus?: readonly CatalogApiItemWire[];
  readonly error?: string;
}

export function parseMistBigInt(
  raw: string | number | undefined,
  fallback: bigint
): bigint {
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
      const val = BigInt(trimmed);

      return val < 0n ? fallback : val;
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

export function parseNonNegativeNum(
  raw: string | number | null | undefined,
  fallback: number
): number {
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

function parseSkuKind(
  raw: string | number | undefined,
  fallback: AnvilSkuKindCode
): AnvilSkuKindCode {
  const n = parseNonNegativeNum(raw, fallback);

  if (n === 0 || n === 1 || n === 2 || n === 3 || n === 4) {
    return n;
  }

  return fallback;
}

function parseHttpsUrlOrNull(raw: string | null | undefined): string | null {
  if (raw === undefined || raw === null) {
    return null;
  }

  const trimmed = raw.trim();

  if (trimmed.startsWith('https://')) {
    return trimmed;
  }

  return null;
}

function lookupSkuCopy(skuId: string): SkuCopyMeta | null {
  switch (skuId) {
    case 'hearth_stew_pack':
      return SKU_COPY_BY_ID.hearth_stew_pack;
    case 'instant_rush_pickaxe':
      return SKU_COPY_BY_ID.instant_rush_pickaxe;
    case 'peace_shield_24h':
      return SKU_COPY_BY_ID.peace_shield_24h;
    case 'royal_yeti_pass_30d':
      return SKU_COPY_BY_ID.royal_yeti_pass_30d;
    case 'war_marshal_crate':
      return SKU_COPY_BY_ID.war_marshal_crate;
    case 'plaza_campaign_feast':
      return SKU_COPY_BY_ID.plaza_campaign_feast;
    case 'town_steward_7d':
      return SKU_COPY_BY_ID.town_steward_7d;
    case 'founders_golden_citadel':
      return SKU_COPY_BY_ID.founders_golden_citadel;
    default:
      return null;
  }
}

export function resolveStoreSkuArtUrl(
  skuId: string,
  assetKey?: string
): string | null {
  switch (skuId) {
    case 'hearth_stew_pack':
    case 'instant_rush_pickaxe':
    case 'peace_shield_24h':
    case 'royal_yeti_pass_30d':
    case 'war_marshal_crate':
    case 'plaza_campaign_feast':
    case 'town_steward_7d':
    case 'founders_golden_citadel':
      return getStoreSkuArtUrl(skuId);
    default:
      break;
  }

  if (assetKey !== undefined && assetKey in V3_ASSET_GROUPS) {
    // SAFETY: Checked membership on V3_ASSET_GROUPS keys directly above.
    return getStoreSkuArtUrl(assetKey as V3AssetId);
  }

  return null;
}

export function buildStoreSkuCopyMeta(
  skuId: string,
  fallbackTitle: string
): SkuCopyMeta {
  const existing = lookupSkuCopy(skuId);

  if (existing !== null) {
    return existing;
  }

  return {
    title: fallbackTitle,
    description: 'Anvil digital store item backed by Sui Testnet.',
    entitlementSummary: fallbackTitle,
    stackingRule: 'Delivered to your linked Anvil account after Sui finality.',
  };
}

export function parseStoreCatalogPayload(rawJson: string): StoreCatalogResponse {
  const parsedRaw: CatalogApiResponseWire | null = JSON.parse(rawJson);

  if (
    parsedRaw === null ||
    Object.prototype.toString.call(parsedRaw) !== '[object Object]'
  ) {
    return {
      catalogVersion: ANVIL_CONTRACT_OBJECTS.catalogVersion,
      storeFeeBps: ANVIL_FEE_DEFAULTS.storeFeeBps,
      storePaused: false,
      suiUsdEstimate: DEFAULT_SUI_USD_ESTIMATE,
      items: [],
      source: 'API',
      warning: null,
    };
  }

  const parsed = parsedRaw;

  const catalogVersion = parseNonNegativeNum(
    parsed.catalogVersion ?? parsed.catalog_version,
    ANVIL_CONTRACT_OBJECTS.catalogVersion
  );

  const storeFeeBps = parseNonNegativeNum(
    parsed.storeFeeBps ?? parsed.store_fee_bps ?? parsed.feeBps,
    ANVIL_FEE_DEFAULTS.storeFeeBps
  );

  const storePaused = parsed.storePaused === true || parsed.paused === true;

  const rawUsd = Number(parsed.suiUsdEstimate ?? DEFAULT_SUI_USD_ESTIMATE);

  const suiUsdEstimate =
    Number.isFinite(rawUsd) && rawUsd > 0 ? rawUsd : DEFAULT_SUI_USD_ESTIMATE;

  const wireItems = Array.isArray(parsed.items)
    ? parsed.items
    : Array.isArray(parsed.skus)
      ? parsed.skus
      : [];

  const items: StoreCatalogItem[] = [];

  for (const w of wireItems) {
    if (w === null || Object.prototype.toString.call(w) !== '[object Object]') {
      continue;
    }

    const rawSku = w.skuId ?? w.sku_id;

    const skuId =
      Object.prototype.toString.call(rawSku) === '[object String]'
        ? String(rawSku).trim()
        : '';

    if (skuId.length === 0) {
      continue;
    }

    const seed = ANVIL_INITIAL_SKUS.find((s) => s.skuId === skuId);
    const copy = buildStoreSkuCopyMeta(skuId, String(w.title ?? seed?.title ?? skuId));
    const priceMist = parseMistBigInt(w.priceMist ?? w.price_mist, seed?.priceMist ?? 0n);
    const assetKey = String(w.assetKey ?? w.asset_key ?? seed?.assetKey ?? skuId);

    const priceSui = String(
      w.priceSui ?? w.price_sui ?? seed?.priceSui ?? formatMistToSui(priceMist, 2)
    );

    items.push({
      skuId,
      title: String(w.title ?? copy.title),
      description: String(w.description ?? copy.description),
      entitlementSummary: copy.entitlementSummary,
      stackingRule: copy.stackingRule,
      priceMist,
      priceSui,
      kind: parseSkuKind(w.kind, seed?.kind ?? 0),
      active: w.active === true,
      buybackEligible: w.buybackEligible === true || w.buyback_eligible === true,
      durationMs: parseNonNegativeNum(w.durationMs ?? w.duration_ms, seed?.durationMs ?? 0),
      assetKey,
      assetUrl:
        parseHttpsUrlOrNull(w.assetUrl ?? w.asset_url) ??
        resolveStoreSkuArtUrl(skuId, assetKey),
      editionCap: parseNonNegativeNum(w.editionCap ?? w.edition_cap, seed?.editionCap ?? 0),
      mintedCount: parseNonNegativeNum(w.mintedCount ?? w.minted_count, 0),
      feeBps: parseNonNegativeNum(w.feeBps ?? w.fee_bps, storeFeeBps),
    });
  }

  return {
    catalogVersion,
    storeFeeBps,
    storePaused,
    suiUsdEstimate,
    items,
    source: 'API',
    warning: null,
  };
}
