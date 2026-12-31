import type { CosmeticSlot } from '@/game/cosmetic-skins';
import { dispatchAuthenticatedSurvivalRpc } from '@/lib/anvil-live-sync';
import { sessionStorage } from '@/lib/storage';
import { createRpcTimeoutSignal } from '@/lib/sui/sui-client';
import { resolveBackendHttpBaseUrl } from '@/lib/sync/store-sync';
import { parseMistBigInt } from '@/lib/sync/store-catalog';
import {
  parseAchievementsPayload,
  parseAchievementStatus,
  parseBuybackQuotePayload,
  parseCommodityBridgeQuotePayload,
  parseCosmeticsProfilePayload,
  parseDeepBookOrderBookPayload,
  parseDeepBookPoolsPayload,
  parseDeepBookSwapQuotePayload,
  parseExchangeOverviewPayload,
  parseKioskListingsPayload,
  parseTreasuryTransparencyPayload,
  sanitizeNullableString,
  sanitizeString,
  toBackendBridgeDirection,
  type AchievementClaimResult,
  type AchievementsPayload,
  type BuybackQuotePayload,
  type CommodityBridgeDirection,
  type CommodityBridgeQuotePayload,
  type CommodityBridgeRpcResult,
  type DeepBookOrderBookPayload,
  type DeepBookPoolsPayload,
  type DeepBookSwapQuotePayload,
  type DeepBookSwapSide,
  type EquippedCosmeticsPayload,
  type ExchangeOverviewPayload,
  type KioskListingsPayload,
  type Phase4Result,
  type TreasuryTransparencyPayload,
} from '@/lib/sync/phase4-parsers';

export type {
  AchievementClaimResult,
  AchievementProgressRecord,
  AchievementsPayload,
  AchievementStatus,
  BackendBridgeDirection,
  BuybackQuotePayload,
  CommodityBridgeDirection,
  CommodityBridgeQuotePayload,
  CommodityBridgeRpcResult,
  DeepBookLevel,
  DeepBookOrderBookPayload,
  DeepBookPoolsPayload,
  DeepBookPoolSummary,
  DeepBookSwapQuotePayload,
  DeepBookSwapSide,
  EquippedCosmeticsPayload,
  ExchangeCommodityOverview,
  ExchangeOverviewPayload,
  KioskListingRecord,
  KioskListingsPayload,
  Phase4Result,
  TreasuryPoolSnapshot,
  TreasuryTransparencyPayload,
} from '@/lib/sync/phase4-parsers';

export {
  parseAchievementsPayload,
  parseBuybackQuotePayload,
  parseCommodityBridgeQuotePayload,
  parseCosmeticsProfilePayload,
  parseDeepBookOrderBookPayload,
  parseDeepBookPoolsPayload,
  parseDeepBookSwapQuotePayload,
  parseExchangeOverviewPayload,
  parseKioskListingsPayload,
  parseTreasuryTransparencyPayload,
  toBackendBridgeDirection,
} from '@/lib/sync/phase4-parsers';

const MMKV_ACCOUNT_ID_KEY = 'mp.v1.accountId';
const MMKV_SESSION_TOKEN_KEY = 'mp.v1.sessionToken';
const PHASE4_HTTP_TIMEOUT_MS = 10_000;

interface AchievementClaimWire {
  readonly achievementId?: string;
  readonly achievement_id?: string;
  readonly status?: string;
  readonly voucherRewardMist?: string | number;
  readonly voucher_reward_mist?: string | number;
  readonly txDigest?: string | null;
  readonly tx_digest?: string | null;
  readonly message?: string | null;
  readonly error?: string;
}

function getAuthHeaders(includeJsonBody = false): Headers {
  const token = sanitizeNullableString(
    sessionStorage.getString(MMKV_SESSION_TOKEN_KEY)
  );

  const headers = new Headers();

  headers.set('Accept', 'application/json');

  if (includeJsonBody) {
    headers.set('Content-Type', 'application/json');
  }

  if (token !== null) {
    headers.set('Authorization', `Bearer ${token}`);
  }

  return headers;
}

function extractApiErrorMessage(body: string, status: number): string {
  if (body.trim().length > 0) {
    try {
      const parsed: { readonly error?: string; readonly message?: string } | null =
        JSON.parse(body);

      if (
        parsed !== null &&
        Object.prototype.toString.call(parsed) === '[object Object]'
      ) {
        const msg = sanitizeNullableString(parsed.error ?? parsed.message);

        if (msg !== null) {
          return msg;
        }
      }
    } catch {
      // Fall through to generic sanitized HTTP status message
    }
  }

  return `Request failed (HTTP ${status}).`;
}

async function fetchPhase4Json(
  path: string,
  options?: {
    readonly method?: 'GET' | 'POST';
    readonly body?: string;
  }
): Promise<Phase4Result<string>> {
  const baseUrl = resolveBackendHttpBaseUrl();
  const { signal, cleanup } = createRpcTimeoutSignal(PHASE4_HTTP_TIMEOUT_MS);
  const method = options?.method ?? 'GET';

  try {
    const res = await fetch(`${baseUrl}${path}`, {
      method,
      headers: getAuthHeaders(options?.body !== undefined),
      body: options?.body,
      signal,
    });

    const text = await res.text();

    if (!res.ok) {
      return {
        ok: false,
        error: extractApiErrorMessage(text, res.status),
        status: res.status,
      };
    }

    return { ok: true, data: text };
  } catch (err) {
    return {
      ok: false,
      error:
        err instanceof Error
          ? err.message
          : 'Could not reach the Anvil server. Check your connection.',
      status: null,
    };
  } finally {
    cleanup();
  }
}

export async function fetchBuybackQuote(
  objectId: string
): Promise<Phase4Result<BuybackQuotePayload>> {
  const cleanId = objectId.trim();

  if (cleanId.length === 0) {
    return {
      ok: false,
      error: 'Collectible object ID is required.',
      status: null,
    };
  }

  const res = await fetchPhase4Json(
    `/api/v1/buyback/quote?objectId=${encodeURIComponent(cleanId)}`
  );

  if (!res.ok) {
    return res;
  }

  try {
    const parsed = parseBuybackQuotePayload(res.data, cleanId);

    if (parsed === null) {
      return {
        ok: false,
        error: 'Malformed buyback quote from server.',
        status: null,
      };
    }

    return { ok: true, data: parsed };
  } catch {
    return {
      ok: false,
      error: 'Could not decode buyback quote response.',
      status: null,
    };
  }
}

export async function fetchAchievements(
  accountIdOverride?: string
): Promise<Phase4Result<AchievementsPayload>> {
  const accountId = sanitizeString(
    accountIdOverride ?? sessionStorage.getString(MMKV_ACCOUNT_ID_KEY)
  );

  const query =
    accountId.length > 0 ? `?accountId=${encodeURIComponent(accountId)}` : '';

  const res = await fetchPhase4Json(`/api/v1/achievements${query}`);

  if (!res.ok) {
    return res;
  }

  try {
    const parsed = parseAchievementsPayload(res.data, accountId);

    if (parsed === null) {
      return {
        ok: false,
        error: 'Malformed achievements response from server.',
        status: null,
      };
    }

    return { ok: true, data: parsed };
  } catch {
    return {
      ok: false,
      error: 'Could not decode achievements response.',
      status: null,
    };
  }
}

export async function claimAchievementReward(
  achievementId: string
): Promise<Phase4Result<AchievementClaimResult>> {
  const cleanId = achievementId.trim();

  if (cleanId.length === 0) {
    return {
      ok: false,
      error: 'Achievement ID is required.',
      status: null,
    };
  }

  const res = await fetchPhase4Json('/api/v1/achievements/claim', {
    method: 'POST',
    body: JSON.stringify({ achievementId: cleanId }),
  });

  if (!res.ok) {
    return res;
  }

  try {
    const raw: AchievementClaimWire | null = JSON.parse(res.data);

    if (raw === null || Object.prototype.toString.call(raw) !== '[object Object]') {
      return {
        ok: false,
        error: 'Malformed achievement claim response.',
        status: null,
      };
    }

    return {
      ok: true,
      data: {
        achievementId: sanitizeString(
          raw.achievementId ?? raw.achievement_id,
          cleanId
        ),
        status: parseAchievementStatus(raw.status, true, true),
        voucherRewardMist: parseMistBigInt(
          raw.voucherRewardMist ?? raw.voucher_reward_mist,
          0n
        ),
        txDigest: sanitizeNullableString(raw.txDigest ?? raw.tx_digest),
        message: sanitizeNullableString(raw.message),
      },
    };
  } catch {
    return {
      ok: false,
      error: 'Could not decode achievement claim response.',
      status: null,
    };
  }
}

export async function fetchExchangeOverview(): Promise<
  Phase4Result<ExchangeOverviewPayload>
> {
  const res = await fetchPhase4Json('/api/v1/exchange/overview');

  if (!res.ok) {
    return res;
  }

  try {
    const parsed = parseExchangeOverviewPayload(res.data);

    if (parsed === null) {
      return {
        ok: false,
        error: 'Malformed exchange overview response.',
        status: null,
      };
    }

    return { ok: true, data: parsed };
  } catch {
    return {
      ok: false,
      error: 'Could not decode exchange overview response.',
      status: null,
    };
  }
}

export async function fetchKioskListings(): Promise<
  Phase4Result<KioskListingsPayload>
> {
  const res = await fetchPhase4Json('/api/v1/exchange/kiosk');

  if (!res.ok) {
    return res;
  }

  try {
    const parsed = parseKioskListingsPayload(res.data);

    if (parsed === null) {
      return {
        ok: false,
        error: 'Malformed kiosk listings response.',
        status: null,
      };
    }

    return { ok: true, data: parsed };
  } catch {
    return {
      ok: false,
      error: 'Could not decode kiosk listings response.',
      status: null,
    };
  }
}

export async function fetchTreasuryTransparency(): Promise<
  Phase4Result<TreasuryTransparencyPayload>
> {
  const res = await fetchPhase4Json('/api/v1/treasury/transparency');

  if (!res.ok) {
    return res;
  }

  try {
    const parsed = parseTreasuryTransparencyPayload(res.data);

    if (parsed === null) {
      return {
        ok: false,
        error: 'Malformed treasury transparency response.',
        status: null,
      };
    }

    return { ok: true, data: parsed };
  } catch {
    return {
      ok: false,
      error: 'Could not decode treasury transparency response.',
      status: null,
    };
  }
}

export async function requestCommodityBridgeQuote(
  symbol: string,
  direction: CommodityBridgeDirection,
  amount: number
): Promise<Phase4Result<CommodityBridgeQuotePayload>> {
  const cleanSymbol = symbol.trim().toUpperCase();
  const safeAmount = Math.floor(amount);

  if (cleanSymbol.length === 0) {
    return { ok: false, error: 'Commodity symbol is required.', status: null };
  }

  if (!Number.isSafeInteger(safeAmount) || safeAmount <= 0) {
    return {
      ok: false,
      error: 'Bridge amount must be a positive whole number.',
      status: null,
    };
  }

  const backendDirection = toBackendBridgeDirection(direction);

  const res = await fetchPhase4Json('/api/v1/exchange/commodity-quote', {
    method: 'POST',
    body: JSON.stringify({
      symbol: cleanSymbol,
      direction: backendDirection,
      amount: safeAmount,
    }),
  });

  if (!res.ok) {
    return res;
  }

  try {
    const parsed = parseCommodityBridgeQuotePayload(
      res.data,
      cleanSymbol,
      backendDirection,
      safeAmount
    );

    if (parsed === null) {
      return {
        ok: false,
        error: 'Malformed commodity bridge quote response.',
        status: null,
      };
    }

    return { ok: true, data: parsed };
  } catch {
    return {
      ok: false,
      error: 'Could not decode commodity bridge quote response.',
      status: null,
    };
  }
}

interface BridgeOutWsFrame {
  readonly type: 'BRIDGE_COMMODITY_OUT';
  readonly reqId: string;
  readonly symbol: string;
  readonly amount: number;
  txDigest?: string;
}

export async function executeCommodityBridgeOutRpc(
  symbol: string,
  amount: number,
  txDigest?: string
): Promise<CommodityBridgeRpcResult> {
  const cleanSymbol = symbol.trim().toUpperCase();
  const safeAmount = Math.floor(amount);

  if (cleanSymbol.length === 0 || !Number.isSafeInteger(safeAmount) || safeAmount <= 0) {
    return {
      ok: false,
      idempotentReplay: false,
      symbol: cleanSymbol.length > 0 ? cleanSymbol : null,
      direction: 'OUT',
      amount: null,
      txDigest: null,
      pouchBalanceAfter: null,
      error: 'Provide a valid commodity symbol and positive whole amount.',
    };
  }

  try {
    const env = await dispatchAuthenticatedSurvivalRpc((reqId) => {
      const payload: BridgeOutWsFrame = {
        type: 'BRIDGE_COMMODITY_OUT',
        reqId,
        symbol: cleanSymbol,
        amount: safeAmount,
      };

      if (txDigest !== undefined && txDigest.trim().length > 0) {
        payload.txDigest = txDigest.trim();
      }

      return JSON.stringify(payload);
    });

    const ok = env.ok === true;

    return {
      ok,
      idempotentReplay: false,
      symbol: cleanSymbol,
      direction: 'OUT',
      amount: safeAmount,
      txDigest: txDigest ?? null,
      pouchBalanceAfter: null,
      error: ok ? null : (env.error ?? 'Bridge out failed on server.'),
    };
  } catch {
    return {
      ok: false,
      idempotentReplay: false,
      symbol: cleanSymbol,
      direction: 'OUT',
      amount: safeAmount,
      txDigest: txDigest ?? null,
      pouchBalanceAfter: null,
      error: 'Could not reach town server to bridge commodities out.',
    };
  }
}

export async function executeCommodityBridgeInRpc(
  symbol: string,
  amount: number,
  txDigest: string
): Promise<CommodityBridgeRpcResult> {
  const cleanSymbol = symbol.trim().toUpperCase();
  const cleanDigest = txDigest.trim();
  const safeAmount = Math.floor(amount);

  if (
    cleanSymbol.length === 0 ||
    cleanDigest.length === 0 ||
    !Number.isSafeInteger(safeAmount) ||
    safeAmount <= 0
  ) {
    return {
      ok: false,
      idempotentReplay: false,
      symbol: cleanSymbol.length > 0 ? cleanSymbol : null,
      direction: 'IN',
      amount: null,
      txDigest: cleanDigest.length > 0 ? cleanDigest : null,
      pouchBalanceAfter: null,
      error: 'Commodity symbol, positive amount, and confirmed txDigest are required.',
    };
  }

  try {
    const env = await dispatchAuthenticatedSurvivalRpc((reqId) =>
      JSON.stringify({
        type: 'BRIDGE_COMMODITY_IN',
        reqId,
        symbol: cleanSymbol,
        amount: safeAmount,
        txDigest: cleanDigest,
      })
    );

    const ok = env.ok === true;

    return {
      ok,
      idempotentReplay: false,
      symbol: cleanSymbol,
      direction: 'IN',
      amount: safeAmount,
      txDigest: cleanDigest,
      pouchBalanceAfter: null,
      error: ok ? null : (env.error ?? 'Bridge in verification failed on server.'),
    };
  } catch {
    return {
      ok: false,
      idempotentReplay: false,
      symbol: cleanSymbol,
      direction: 'IN',
      amount: safeAmount,
      txDigest: cleanDigest,
      pouchBalanceAfter: null,
      error: 'Could not reach town server to credit bridged commodities.',
    };
  }
}

export async function fetchDeepBookPools(): Promise<
  Phase4Result<DeepBookPoolsPayload>
> {
  const res = await fetchPhase4Json('/api/v1/exchange/deepbook/pools');

  if (!res.ok) {
    return res;
  }

  try {
    const parsed = parseDeepBookPoolsPayload(res.data);

    if (parsed === null) {
      return {
        ok: false,
        error: 'Malformed DeepBook pools response from server.',
        status: null,
      };
    }

    return { ok: true, data: parsed };
  } catch {
    return {
      ok: false,
      error: 'Could not decode DeepBook pools response.',
      status: null,
    };
  }
}

export async function fetchDeepBookOrderBook(
  poolKey: string
): Promise<Phase4Result<DeepBookOrderBookPayload>> {
  const cleanKey = poolKey.trim().toUpperCase();

  if (cleanKey.length === 0) {
    return { ok: false, error: 'DeepBook poolKey is required.', status: null };
  }

  const res = await fetchPhase4Json(
    `/api/v1/exchange/deepbook/orderbook?poolKey=${encodeURIComponent(cleanKey)}`
  );

  if (!res.ok) {
    return res;
  }

  try {
    const parsed = parseDeepBookOrderBookPayload(res.data, cleanKey);

    if (parsed === null) {
      return {
        ok: false,
        error: 'Malformed DeepBook order book response.',
        status: null,
      };
    }

    return { ok: true, data: parsed };
  } catch {
    return {
      ok: false,
      error: 'Could not decode DeepBook order book response.',
      status: null,
    };
  }
}

export async function fetchDeepBookSwapQuote(
  poolKey: string,
  side: DeepBookSwapSide,
  amount: number
): Promise<Phase4Result<DeepBookSwapQuotePayload>> {
  const cleanKey = poolKey.trim().toUpperCase();

  if (cleanKey.length === 0) {
    return { ok: false, error: 'DeepBook poolKey is required.', status: null };
  }

  if (!Number.isFinite(amount) || amount <= 0) {
    return {
      ok: false,
      error: 'Swap amount must be greater than zero.',
      status: null,
    };
  }

  const res = await fetchPhase4Json(
    `/api/v1/exchange/deepbook/quote?poolKey=${encodeURIComponent(cleanKey)}&side=${encodeURIComponent(side)}&amount=${encodeURIComponent(String(amount))}`
  );

  if (!res.ok) {
    return res;
  }

  try {
    const parsed = parseDeepBookSwapQuotePayload(res.data, cleanKey, side);

    if (parsed === null) {
      return {
        ok: false,
        error: 'Malformed DeepBook swap quote response.',
        status: null,
      };
    }

    return { ok: true, data: parsed };
  } catch {
    return {
      ok: false,
      error: 'Could not decode DeepBook swap quote response.',
      status: null,
    };
  }
}

export async function equipCosmeticOnServer(
  slot: CosmeticSlot,
  cosmeticId: string | null
): Promise<Phase4Result<EquippedCosmeticsPayload>> {
  const accountId = sanitizeString(
    sessionStorage.getString(MMKV_ACCOUNT_ID_KEY)
  );

  const cleanId =
    cosmeticId !== null && cosmeticId.trim().length > 0
      ? cosmeticId.trim()
      : null;

  const res = await fetchPhase4Json('/api/v1/cosmetics/equip', {
    method: 'POST',
    body: JSON.stringify({
      slot,
      cosmeticId: cleanId,
    }),
  });

  if (!res.ok) {
    return res;
  }

  try {
    const parsed = parseCosmeticsProfilePayload(res.data, accountId);

    if (parsed === null) {
      return {
        ok: false,
        error: 'Malformed cosmetics equip response.',
        status: null,
      };
    }

    return { ok: true, data: parsed };
  } catch {
    return {
      ok: false,
      error: 'Could not decode cosmetics equip response.',
      status: null,
    };
  }
}

export async function fetchCosmeticsProfile(): Promise<
  Phase4Result<EquippedCosmeticsPayload>
> {
  const accountId = sanitizeString(
    sessionStorage.getString(MMKV_ACCOUNT_ID_KEY)
  );

  const res = await fetchPhase4Json('/api/v1/cosmetics');

  if (!res.ok) {
    return res;
  }

  try {
    const parsed = parseCosmeticsProfilePayload(res.data, accountId);

    if (parsed === null) {
      return {
        ok: false,
        error: 'Malformed cosmetics profile response.',
        status: null,
      };
    }

    return { ok: true, data: parsed };
  } catch {
    return {
      ok: false,
      error: 'Could not decode cosmetics profile response.',
      status: null,
    };
  }
}
