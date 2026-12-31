import {
  ANVIL_CONTRACT_OBJECTS,
  ANVIL_FEE_DEFAULTS,
  ANVIL_INITIAL_SKUS,
} from '@/constants/sui-contracts';
import {
  dispatchAuthenticatedSurvivalRpc,
  resolveBackendWsBaseUrl,
} from '@/lib/anvil-live-sync';
import { sessionStorage } from '@/lib/storage';
import {
  loadPendingStoreTxDigests,
  retirePendingStoreTxDigest,
} from '@/lib/sui-wallet';
import {
  createRpcTimeoutSignal,
  DEFAULT_SUI_USD_ESTIMATE,
  fetchOnChainStoreCatalog,
  formatMistToSui,
} from '@/lib/sui/sui-client';
import {
  buildStoreSkuCopyMeta,
  parseMistBigInt,
  parseNonNegativeNum,
  parseStoreCatalogPayload,
  resolveStoreSkuArtUrl,
  type StoreCatalogItem,
  type StoreCatalogResponse,
} from '@/lib/sync/store-catalog';

export type { StoreCatalogItem, StoreCatalogResponse } from '@/lib/sync/store-catalog';

export { parseStoreCatalogPayload } from '@/lib/sync/store-catalog';

const MMKV_ACCOUNT_ID_KEY = 'mp.v1.accountId';
const MMKV_SESSION_TOKEN_KEY = 'mp.v1.sessionToken';
const STORE_HTTP_TIMEOUT_MS = 15_000;
const STORE_CATALOG_RETRY_BACKOFF_MS = 400;
const STALE_PENDING_TX_MAX_AGE_MS = 7 * 24 * 3_600_000;

export type StorePurchaseStatus =
  | 'UNLINKED_PENDING'
  | 'CONFIRMED'
  | 'FULFILLED'
  | 'QUEUED'
  | 'FAILED';

export interface StorePurchaseRecord {
  readonly purchaseId: string;
  readonly txDigest: string;
  readonly eventSeq: number;
  readonly skuId: string;
  readonly skuKind: string;
  readonly grossMist: bigint;
  readonly feeMist: bigint;
  readonly netMist: bigint;
  readonly status: StorePurchaseStatus;
  readonly artifactObjectId: string | null;
  readonly createdAtMs: number;
}

export type EntitlementStatus =
  | 'UNLINKED_PENDING'
  | 'QUEUED'
  | 'ACTIVE'
  | 'CONSUMED'
  | 'EXPIRED'
  | 'REVOKED';

export interface PlayerEntitlementRecord {
  readonly entitlementId: string;
  readonly skuId: string;
  readonly kind: string;
  readonly status: EntitlementStatus;
  readonly quantity: number;
  readonly startsAtMs: number | null;
  readonly expiresAtMs: number | null;
  readonly sourceTxDigest: string;
}

export interface LinkedWalletRecord {
  readonly suiAddress: string;
  readonly isPrimary: boolean;
  readonly linkedVia: string;
  readonly linkedAtMs: number;
}

export interface WalletProfilePayload {
  readonly accountId: string;
  readonly linkedWallets: readonly LinkedWalletRecord[];
  readonly rushTokenCount: number;
  readonly activeRoyalPass: PlayerEntitlementRecord | null;
  readonly peaceShieldUntilMs: number | null;
  readonly warMarshalBuffUntilMs?: number | null;
  readonly warMarshalActive?: boolean;
  readonly plazaFeastCooldownUntilMs?: number | null;
  readonly stewardActive?: boolean;
  readonly stewardExpiresAtMs?: number | null;
  readonly maxConcurrentBuilds?: 1 | 2;
  readonly entitlements: readonly PlayerEntitlementRecord[];
}

export interface NotifyStoreTxResult {
  readonly ok: boolean;
  readonly indexed: boolean;
  readonly status: string | null;
  readonly error: string | null;
}

export interface StoreWsActionResult {
  readonly ok: boolean;
  readonly summary: string | null;
  readonly error: string | null;
  readonly profile: WalletProfilePayload | null;
}

interface PurchaseApiWire {
  readonly purchaseId?: string;
  readonly purchase_id?: string;
  readonly txDigest?: string;
  readonly tx_digest?: string;
  readonly eventSeq?: number | string;
  readonly event_seq?: number | string;
  readonly skuId?: string;
  readonly sku_id?: string;
  readonly skuKind?: string;
  readonly sku_kind?: string;
  readonly grossMist?: string | number;
  readonly gross_mist?: string | number;
  readonly feeMist?: string | number;
  readonly fee_mist?: string | number;
  readonly netMist?: string | number;
  readonly net_mist?: string | number;
  readonly status?: string;
  readonly artifactObjectId?: string | null;
  readonly artifact_object_id?: string | null;
  readonly createdAtMs?: number | string;
  readonly created_at_ms?: number | string;
}

interface PurchasesApiResponseWire {
  readonly purchases?: readonly PurchaseApiWire[];
  readonly items?: readonly PurchaseApiWire[];
  readonly error?: string;
}

interface LinkedWalletWire {
  readonly suiAddress?: string;
  readonly sui_address?: string;
  readonly isPrimary?: boolean;
  readonly is_primary?: boolean;
  readonly linkedVia?: string;
  readonly linked_via?: string;
  readonly linkedAtMs?: number | string;
  readonly linked_at_ms?: number | string;
}

interface EntitlementWire {
  readonly entitlementId?: string;
  readonly entitlement_id?: string;
  readonly skuId?: string;
  readonly sku_id?: string;
  readonly kind?: string;
  readonly status?: string;
  readonly quantity?: number | string;
  readonly startsAtMs?: number | string | null;
  readonly starts_at_ms?: number | string | null;
  readonly expiresAtMs?: number | string | null;
  readonly expires_at_ms?: number | string | null;
  readonly sourceTxDigest?: string;
  readonly source_tx_digest?: string;
}

interface WalletProfileResponseWire {
  readonly accountId?: string;
  readonly account_id?: string;
  readonly linkedWallets?: readonly LinkedWalletWire[];
  readonly wallets?: readonly LinkedWalletWire[];
  readonly rushTokenCount?: number | string;
  readonly rush_token_count?: number | string;
  readonly rushTokens?: number | string;
  readonly activeRoyalPass?: EntitlementWire | null;
  readonly royalPassActive?: boolean;
  readonly royalPassExpiresAtMs?: number | string | null;
  readonly peaceShieldUntilMs?: number | string | null;
  readonly peace_shield_until_ms?: number | string | null;
  readonly warMarshalBuffUntilMs?: number | string | null;
  readonly warMarshalActive?: boolean;
  readonly plazaFeastCooldownUntilMs?: number | string | null;
  readonly stewardActive?: boolean;
  readonly stewardExpiresAtMs?: number | string | null;
  readonly maxConcurrentBuilds?: number | string;
  readonly entitlements?: readonly EntitlementWire[];
  readonly error?: string;
}

interface NotifyTxResponseWire {
  readonly ok?: boolean;
  readonly indexed?: boolean;
  readonly status?: string;
  readonly duplicate?: boolean;
  readonly processedEvents?: number;
  readonly duplicateEvents?: number;
  readonly skippedUnfinalized?: number;
  readonly error?: string;
}

interface AuthCredentials {
  readonly accountId: string;
  readonly sessionToken: string | null;
}

export function resolveBackendHttpBaseUrl(): string {
  const wsUrl = resolveBackendWsBaseUrl();

  if (wsUrl.startsWith('wss://')) {
    return `https://${wsUrl.slice('wss://'.length)}`;
  }

  if (wsUrl.startsWith('ws://')) {
    return `http://${wsUrl.slice('ws://'.length)}`;
  }

  return wsUrl;
}

function getAuthCredentials(): AuthCredentials {
  const accountId = sessionStorage.getString(MMKV_ACCOUNT_ID_KEY) ?? '';
  const sessionToken = sessionStorage.getString(MMKV_SESSION_TOKEN_KEY) ?? null;

  const trimmedToken =
    sessionToken !== null && sessionToken.trim().length > 0
      ? sessionToken.trim()
      : null;

  return {
    accountId: accountId.trim(),
    sessionToken: trimmedToken,
  };
}

function parsePurchaseStatus(raw: string | undefined): StorePurchaseStatus {
  switch (raw) {
    case 'UNLINKED_PENDING':
    case 'CONFIRMED':
    case 'FULFILLED':
    case 'QUEUED':
    case 'FAILED':
      return raw;
    default:
      return 'CONFIRMED';
  }
}

function parseEntitlementStatus(raw: string | undefined): EntitlementStatus {
  switch (raw) {
    case 'UNLINKED_PENDING':
    case 'QUEUED':
    case 'ACTIVE':
    case 'CONSUMED':
    case 'EXPIRED':
    case 'REVOKED':
      return raw;
    default:
      return 'ACTIVE';
  }
}

function delayMs(ms: number): Promise<void> {
  return new Promise((resolve) => {
    setTimeout(resolve, ms);
  });
}

function buildSeedFallbackCatalog(warning: string): StoreCatalogResponse {
  const items: StoreCatalogItem[] = [];

  for (const seed of ANVIL_INITIAL_SKUS) {
    const copy = buildStoreSkuCopyMeta(seed.skuId, seed.title);

    items.push({
      skuId: seed.skuId,
      title: copy.title,
      description: copy.description,
      entitlementSummary: copy.entitlementSummary,
      stackingRule: copy.stackingRule,
      priceMist: seed.priceMist,
      priceSui: seed.priceSui,
      kind: seed.kind,
      active: seed.active,
      buybackEligible: seed.buybackEligible,
      durationMs: seed.durationMs,
      assetKey: seed.assetKey,
      assetUrl: resolveStoreSkuArtUrl(seed.skuId, seed.assetKey),
      editionCap: seed.editionCap,
      mintedCount: 0,
      feeBps: ANVIL_FEE_DEFAULTS.storeFeeBps,
    });
  }

  return {
    catalogVersion: ANVIL_CONTRACT_OBJECTS.catalogVersion,
    storeFeeBps: ANVIL_FEE_DEFAULTS.storeFeeBps,
    storePaused: false,
    suiUsdEstimate: DEFAULT_SUI_USD_ESTIMATE,
    items,
    source: 'CHAIN_FALLBACK',
    warning,
  };
}

async function fetchStoreCatalogApiAttempt(
  httpBase: string
): Promise<StoreCatalogResponse> {
  const { signal, cleanup } = createRpcTimeoutSignal(STORE_HTTP_TIMEOUT_MS);

  try {
    const res = await fetch(`${httpBase}/api/v1/store/catalog`, {
      method: 'GET',
      headers: { Accept: 'application/json' },
      signal,
    });

    if (res.ok) {
      const body = await res.text();
      const parsed = parseStoreCatalogPayload(body);

      if (parsed.items.length > 0) {
        return parsed;
      }
    }

    throw new Error(`Catalog API returned ${res.status}`);
  } finally {
    cleanup();
  }
}

export async function fetchStoreCatalogFromApi(): Promise<StoreCatalogResponse> {
  const httpBase = resolveBackendHttpBaseUrl();
  let lastApiError: Error | null = null;

  for (let attempt = 0; attempt < 2; attempt += 1) {
    if (attempt > 0) {
      await delayMs(STORE_CATALOG_RETRY_BACKOFF_MS);
    }

    try {
      return await fetchStoreCatalogApiAttempt(httpBase);
    } catch (err) {
      lastApiError =
        err instanceof Error
          ? err
          : new Error('Store catalog API unavailable.');
    }
  }

  try {
    const onChain = await fetchOnChainStoreCatalog();
    const items: StoreCatalogItem[] = [];

    for (const sku of onChain.skus) {
      const seed = ANVIL_INITIAL_SKUS.find((s) => s.skuId === sku.skuId);
      const copy = buildStoreSkuCopyMeta(sku.skuId, seed?.title ?? sku.skuId);

      items.push({
        skuId: sku.skuId,
        title: copy.title,
        description: copy.description,
        entitlementSummary: copy.entitlementSummary,
        stackingRule: copy.stackingRule,
        priceMist: sku.priceMist,
        priceSui: seed?.priceSui ?? formatMistToSui(sku.priceMist, 2),
        kind: sku.kind,
        active: sku.active,
        buybackEligible: sku.buybackEligible,
        durationMs: sku.durationMs,
        assetKey: sku.assetKey,
        assetUrl: resolveStoreSkuArtUrl(sku.skuId, sku.assetKey),
        editionCap: sku.editionCap,
        mintedCount: sku.mintedCount,
        feeBps: onChain.storeFeeBps,
      });
    }

    const msg =
      lastApiError !== null
        ? lastApiError.message
        : 'Store catalog API unavailable; showing on-chain prices.';

    return {
      catalogVersion: onChain.catalogVersion,
      storeFeeBps: onChain.storeFeeBps,
      storePaused: onChain.storePaused,
      suiUsdEstimate: DEFAULT_SUI_USD_ESTIMATE,
      items,
      source: 'CHAIN_FALLBACK',
      warning: `Live backend catalog unavailable (${msg}). Using Sui Testnet catalog state.`,
    };
  } catch {
    return buildSeedFallbackCatalog(
      'Offline or slow network — showing cached Hearth & Crown catalog.'
    );
  }
}

export async function fetchStorePurchasesFromApi(
  accountIdOverride?: string
): Promise<readonly StorePurchaseRecord[]> {
  const creds = getAuthCredentials();
  const accountId = accountIdOverride ?? creds.accountId;

  if (accountId.length === 0 || creds.sessionToken === null) {
    return [];
  }

  const httpBase = resolveBackendHttpBaseUrl();
  const { signal, cleanup } = createRpcTimeoutSignal(STORE_HTTP_TIMEOUT_MS);

  try {
    const res = await fetch(
      `${httpBase}/api/v1/store/purchases?accountId=${encodeURIComponent(accountId)}`,
      {
        method: 'GET',
        headers: {
          Accept: 'application/json',
          Authorization: `Bearer ${creds.sessionToken}`,
        },
        signal,
      }
    );

    if (!res.ok) {
      throw new Error(`Purchases API returned ${res.status}`);
    }

    const body = await res.text();
    const parsedRaw: PurchasesApiResponseWire | null = JSON.parse(body);

    if (
      parsedRaw === null ||
      Object.prototype.toString.call(parsedRaw) !== '[object Object]'
    ) {
      return [];
    }

    const list = Array.isArray(parsedRaw.purchases)
      ? parsedRaw.purchases
      : Array.isArray(parsedRaw.items)
        ? parsedRaw.items
        : [];

    const records: StorePurchaseRecord[] = [];

    for (const p of list) {
      if (p === null || Object.prototype.toString.call(p) !== '[object Object]') {
        continue;
      }

      const rawDigest = p.txDigest ?? p.tx_digest;

      const txDigest =
        Object.prototype.toString.call(rawDigest) === '[object String]'
          ? String(rawDigest).trim()
          : '';

      if (txDigest.length === 0) {
        continue;
      }

      const eventSeq = parseNonNegativeNum(p.eventSeq ?? p.event_seq, 0);

      const purchaseId = String(
        p.purchaseId ?? p.purchase_id ?? `${txDigest}:${eventSeq}`
      );

      records.push({
        purchaseId,
        txDigest,
        eventSeq,
        skuId: String(p.skuId ?? p.sku_id ?? 'unknown_sku'),
        skuKind: String(p.skuKind ?? p.sku_kind ?? 'CONSUMABLE'),
        grossMist: parseMistBigInt(p.grossMist ?? p.gross_mist, 0n),
        feeMist: parseMistBigInt(p.feeMist ?? p.fee_mist, 0n),
        netMist: parseMistBigInt(p.netMist ?? p.net_mist, 0n),
        status: parsePurchaseStatus(p.status),
        artifactObjectId: p.artifactObjectId ?? p.artifact_object_id ?? null,
        createdAtMs: parseNonNegativeNum(p.createdAtMs ?? p.created_at_ms, 0),
      });
    }

    return records;
  } finally {
    cleanup();
  }
}

function decodeEntitlement(e: EntitlementWire | null): PlayerEntitlementRecord | null {
  if (e === null || Object.prototype.toString.call(e) !== '[object Object]') {
    return null;
  }

  const rawEntId = e.entitlementId ?? e.entitlement_id;
  const rawSkuId = e.skuId ?? e.sku_id;

  const entitlementId =
    Object.prototype.toString.call(rawEntId) === '[object String]'
      ? String(rawEntId).trim()
      : '';

  const skuId =
    Object.prototype.toString.call(rawSkuId) === '[object String]'
      ? String(rawSkuId).trim()
      : '';

  if (entitlementId.length === 0 || skuId.length === 0) {
    return null;
  }

  const startsAt = parseNonNegativeNum(e.startsAtMs ?? e.starts_at_ms, 0);
  const expiresAt = parseNonNegativeNum(e.expiresAtMs ?? e.expires_at_ms, 0);

  return {
    entitlementId,
    skuId,
    kind: String(e.kind ?? 'CONSUMABLE'),
    status: parseEntitlementStatus(e.status),
    quantity: parseNonNegativeNum(e.quantity, 0),
    startsAtMs: startsAt > 0 ? startsAt : null,
    expiresAtMs: expiresAt > 0 ? expiresAt : null,
    sourceTxDigest: String(e.sourceTxDigest ?? e.source_tx_digest ?? ''),
  };
}

export async function fetchWalletProfileFromApi(
  accountIdOverride?: string
): Promise<WalletProfilePayload | null> {
  const creds = getAuthCredentials();
  const accountId = accountIdOverride ?? creds.accountId;

  if (accountId.length === 0 || creds.sessionToken === null) {
    return null;
  }

  const httpBase = resolveBackendHttpBaseUrl();
  const { signal, cleanup } = createRpcTimeoutSignal(STORE_HTTP_TIMEOUT_MS);

  try {
    const res = await fetch(
      `${httpBase}/api/v1/wallet/profile?accountId=${encodeURIComponent(accountId)}`,
      {
        method: 'GET',
        headers: {
          Accept: 'application/json',
          Authorization: `Bearer ${creds.sessionToken}`,
        },
        signal,
      }
    );

    if (!res.ok) {
      throw new Error(`Wallet profile API returned ${res.status}`);
    }

    const body = await res.text();
    const parsedRaw: WalletProfileResponseWire | null = JSON.parse(body);

    if (
      parsedRaw === null ||
      Object.prototype.toString.call(parsedRaw) !== '[object Object]'
    ) {
      return null;
    }

    const parsed = parsedRaw;

    const rawWallets = Array.isArray(parsed.linkedWallets)
      ? parsed.linkedWallets
      : Array.isArray(parsed.wallets)
        ? parsed.wallets
        : [];

    const linkedWallets: LinkedWalletRecord[] = [];

    for (const w of rawWallets) {
      if (w === null || Object.prototype.toString.call(w) !== '[object Object]') {
        continue;
      }

      const rawAddr = w.suiAddress ?? w.sui_address;

      const suiAddress =
        Object.prototype.toString.call(rawAddr) === '[object String]'
          ? String(rawAddr).trim()
          : '';

      if (suiAddress.length === 0) {
        continue;
      }

      linkedWallets.push({
        suiAddress,
        isPrimary: w.isPrimary === true || w.is_primary === true,
        linkedVia: String(w.linkedVia ?? w.linked_via ?? 'PRIMARY_AUTH'),
        linkedAtMs: parseNonNegativeNum(w.linkedAtMs ?? w.linked_at_ms, 0),
      });
    }

    const entitlements: PlayerEntitlementRecord[] = [];
    const rawEnts = Array.isArray(parsed.entitlements) ? parsed.entitlements : [];

    let rushTokenCount = parseNonNegativeNum(
      parsed.rushTokenCount ?? parsed.rush_token_count,
      0
    );

    let activeRoyalPass =
      parsed.activeRoyalPass !== undefined && parsed.activeRoyalPass !== null
        ? decodeEntitlement(parsed.activeRoyalPass)
        : null;

    for (const rawEnt of rawEnts) {
      const decoded = decodeEntitlement(rawEnt);

      if (decoded === null) {
        continue;
      }

      entitlements.push(decoded);

      if (decoded.skuId === 'rush_token' && decoded.status === 'ACTIVE') {
        rushTokenCount = Math.max(rushTokenCount, decoded.quantity);
      }

      if (
        decoded.skuId === 'royal_yeti_pass_30d' &&
        decoded.status === 'ACTIVE' &&
        activeRoyalPass === null
      ) {
        activeRoyalPass = decoded;
      }
    }

    const shieldUntil = parseNonNegativeNum(
      parsed.peaceShieldUntilMs ?? parsed.peace_shield_until_ms,
      0
    );

    const warMarshalUntil = parseNonNegativeNum(
      parsed.warMarshalBuffUntilMs,
      0
    );

    const plazaFeastCooldownUntil = parseNonNegativeNum(
      parsed.plazaFeastCooldownUntilMs,
      0
    );

    const stewardExpires = parseNonNegativeNum(parsed.stewardExpiresAtMs, 0);

    const maxBuildsRaw = parseNonNegativeNum(parsed.maxConcurrentBuilds, 1);

    const rushCountFinal = Math.max(
      rushTokenCount,
      parseNonNegativeNum(parsed.rushTokens, 0)
    );

    return {
      accountId: String(parsed.accountId ?? parsed.account_id ?? accountId),
      linkedWallets,
      rushTokenCount: rushCountFinal,
      activeRoyalPass,
      peaceShieldUntilMs: shieldUntil > 0 ? shieldUntil : null,
      warMarshalBuffUntilMs: warMarshalUntil > 0 ? warMarshalUntil : null,
      warMarshalActive: parsed.warMarshalActive === true,
      plazaFeastCooldownUntilMs:
        plazaFeastCooldownUntil > 0 ? plazaFeastCooldownUntil : null,
      stewardActive: parsed.stewardActive === true,
      stewardExpiresAtMs: stewardExpires > 0 ? stewardExpires : null,
      maxConcurrentBuilds: maxBuildsRaw >= 2 ? 2 : 1,
      entitlements,
    };
  } finally {
    cleanup();
  }
}

export async function notifyStoreTxDigest(
  txDigest: string
): Promise<NotifyStoreTxResult> {
  const creds = getAuthCredentials();

  if (creds.sessionToken === null) {
    return {
      ok: false,
      indexed: false,
      status: null,
      error: 'Connect to town server before syncing store purchase.',
    };
  }

  const httpBase = resolveBackendHttpBaseUrl();
  const { signal, cleanup } = createRpcTimeoutSignal(STORE_HTTP_TIMEOUT_MS);

  try {
    const res = await fetch(`${httpBase}/api/v1/store/notify-tx`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Accept: 'application/json',
        Authorization: `Bearer ${creds.sessionToken}`,
      },
      body: JSON.stringify({ txDigest }),
      signal,
    });

    const body = await res.text();
    const parsedRaw: NotifyTxResponseWire | null = body.length > 0 ? JSON.parse(body) : {};

    const parsed: NotifyTxResponseWire =
      parsedRaw !== null &&
      Object.prototype.toString.call(parsedRaw) === '[object Object]'
        ? parsedRaw
        : {};

    const status = parsed.status ?? null;
    const processedEvents = parsed.processedEvents ?? 0;
    const duplicateEvents = parsed.duplicateEvents ?? 0;

    const indexed =
      parsed.indexed === true ||
      parsed.duplicate === true ||
      processedEvents > 0 ||
      duplicateEvents > 0 ||
      status === 'CONFIRMED' ||
      status === 'FULFILLED' ||
      status === 'QUEUED';

    if (res.ok && indexed) {
      retirePendingStoreTxDigest(txDigest);

      return {
        ok: true,
        indexed: true,
        status,
        error: null,
      };
    }

    return {
      ok: res.ok,
      indexed: false,
      status,
      error: parsed.error ?? (res.ok ? null : `Indexing status ${res.status}`),
    };
  } catch (err) {
    return {
      ok: false,
      indexed: false,
      status: null,
      error:
        err instanceof Error
          ? err.message
          : 'Could not reach backend to index transaction.',
    };
  } finally {
    cleanup();
  }
}

export async function replayPendingStoreTransactions(): Promise<{
  readonly attempted: number;
  readonly retired: number;
}> {
  const pending = loadPendingStoreTxDigests();

  if (pending.length === 0) {
    return { attempted: 0, retired: 0 };
  }

  const nowMs = Date.now();
  let attempted = 0;
  let retired = 0;
  const maxBatch = Math.min(pending.length, 10);

  for (let i = 0; i < maxBatch; i += 1) {
    const entry = pending[i];

    if (nowMs - entry.createdAtMs > STALE_PENDING_TX_MAX_AGE_MS) {
      retirePendingStoreTxDigest(entry.txDigest);
      retired += 1;
      continue;
    }

    attempted += 1;

    const result = await notifyStoreTxDigest(entry.txDigest);

    if (result.indexed) {
      retired += 1;
    }
  }

  return { attempted, retired };
}

export async function activateRushTokenRpc(target?: {
  readonly buildingId?: string;
  readonly plotIndex?: number;
}): Promise<StoreWsActionResult> {
  try {
    const env = await dispatchAuthenticatedSurvivalRpc((reqId) =>
      JSON.stringify({
        type: 'USE_RUSH_TOKEN',
        reqId,
        buildingId: target?.buildingId,
        plotIndex: target?.plotIndex,
      })
    );

    const ok = env.ok === true;
    const profile = ok ? await fetchWalletProfileFromApi().catch(() => null) : null;

    return {
      ok,
      summary: env.summaryHeadline ?? env.summary ?? null,
      error: env.error ?? null,
      profile,
    };
  } catch {
    return {
      ok: false,
      summary: null,
      error: 'Could not reach town server to use Rush Token.',
      profile: null,
    };
  }
}

export async function claimPassDailyRpc(): Promise<StoreWsActionResult> {
  try {
    const env = await dispatchAuthenticatedSurvivalRpc((reqId) =>
      JSON.stringify({
        type: 'CLAIM_PASS_DAILY',
        reqId,
      })
    );

    const ok = env.ok === true;
    const profile = ok ? await fetchWalletProfileFromApi().catch(() => null) : null;

    return {
      ok,
      summary: env.summaryHeadline ?? env.summary ?? null,
      error: env.error ?? null,
      profile,
    };
  } catch {
    return {
      ok: false,
      summary: null,
      error: 'Could not claim Royal Pass daily reward right now.',
      profile: null,
    };
  }
}

export async function claimPassWeeklyShieldRpc(): Promise<StoreWsActionResult> {
  try {
    const env = await dispatchAuthenticatedSurvivalRpc((reqId) =>
      JSON.stringify({
        type: 'CLAIM_PASS_WEEKLY_SHIELD',
        reqId,
      })
    );

    const ok = env.ok === true;
    const profile = ok ? await fetchWalletProfileFromApi().catch(() => null) : null;

    return {
      ok,
      summary: env.summaryHeadline ?? env.summary ?? null,
      error: env.error ?? null,
      profile,
    };
  } catch {
    return {
      ok: false,
      summary: null,
      error: 'Could not claim weekly peace shield right now.',
      profile: null,
    };
  }
}

export async function claimQueuedEntitlementRpc(
  entitlementId: string
): Promise<StoreWsActionResult> {
  try {
    const env = await dispatchAuthenticatedSurvivalRpc((reqId) =>
      JSON.stringify({
        type: 'CLAIM_ENTITLEMENT',
        reqId,
        entitlementId,
      })
    );

    const ok = env.ok === true;
    const profile = ok ? await fetchWalletProfileFromApi().catch(() => null) : null;

    return {
      ok,
      summary: env.summaryHeadline ?? env.summary ?? null,
      error: env.error ?? null,
      profile,
    };
  } catch {
    return {
      ok: false,
      summary: null,
      error: 'Could not claim queued entitlement right now.',
      profile: null,
    };
  }
}

interface TownActionWsFrame {
  readonly type:
    | 'ACTIVATE_WAR_MARSHAL'
    | 'ACTIVATE_PLAZA_FEAST'
    | 'STEWARD_DAILY_SWEEP';
  readonly reqId: string;
  townId?: string;
}

export async function activateWarMarshalRpc(
  townId?: string
): Promise<StoreWsActionResult> {
  try {
    const env = await dispatchAuthenticatedSurvivalRpc((reqId) => {
      const payload: TownActionWsFrame = {
        type: 'ACTIVATE_WAR_MARSHAL',
        reqId,
      };

      if (townId !== undefined && townId.trim().length > 0) {
        payload.townId = townId.trim();
      }

      return JSON.stringify(payload);
    });

    const ok = env.ok === true;
    const profile = ok ? await fetchWalletProfileFromApi().catch(() => null) : null;

    return {
      ok,
      summary:
        env.summaryHeadline ??
        env.summary ??
        (ok ? 'War Marshal Ration Crate activated (+24h buff).' : null),
      error: env.error ?? null,
      profile,
    };
  } catch {
    return {
      ok: false,
      summary: null,
      error: 'Could not activate War Marshal Ration Crate right now.',
      profile: null,
    };
  }
}

export async function activatePlazaFeastRpc(
  townId?: string
): Promise<StoreWsActionResult> {
  try {
    const env = await dispatchAuthenticatedSurvivalRpc((reqId) => {
      const payload: TownActionWsFrame = {
        type: 'ACTIVATE_PLAZA_FEAST',
        reqId,
      };

      if (townId !== undefined && townId.trim().length > 0) {
        payload.townId = townId.trim();
      }

      return JSON.stringify(payload);
    });

    const ok = env.ok === true;
    const profile = ok ? await fetchWalletProfileFromApi().catch(() => null) : null;

    return {
      ok,
      summary:
        env.summaryHeadline ??
        env.summary ??
        (ok ? 'Plaza Campaign Feast hosted! Citizens rallied.' : null),
      error: env.error ?? null,
      profile,
    };
  } catch {
    return {
      ok: false,
      summary: null,
      error: 'Could not host Plaza Campaign Feast right now.',
      profile: null,
    };
  }
}

export async function runStewardDailySweepRpc(
  townId?: string
): Promise<StoreWsActionResult> {
  try {
    const env = await dispatchAuthenticatedSurvivalRpc((reqId) => {
      const payload: TownActionWsFrame = {
        type: 'STEWARD_DAILY_SWEEP',
        reqId,
      };

      if (townId !== undefined && townId.trim().length > 0) {
        payload.townId = townId.trim();
      }

      return JSON.stringify(payload);
    });

    const ok = env.ok === true;
    const profile = ok ? await fetchWalletProfileFromApi().catch(() => null) : null;

    return {
      ok,
      summary:
        env.summaryHeadline ??
        env.summary ??
        (ok ? 'Town Steward daily rent & profit sweep complete.' : null),
      error: env.error ?? null,
      profile,
    };
  } catch {
    return {
      ok: false,
      summary: null,
      error: 'Could not run Town Steward daily sweep right now.',
      profile: null,
    };
  }
}
