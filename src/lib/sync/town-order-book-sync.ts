import {
  applyLiveTransactionBatchToSnapshot,
  applyMarketOrderEventToSnapshot,
  createEmptyTownOrderBookSnapshot,
  parseTownOrderBookWireMessage,
  type TownLiveTransactionEntry,
  type TownOrderBookSnapshot,
} from '@/game/town-order-book';
import {
  cancelInterTownOrder,
  dispatchAuthenticatedSurvivalRpc,
  fulfillInterTownOrder,
} from '@/lib/anvil-live-sync';
import { sessionStorage } from '@/lib/storage';

const MAX_CACHED_TOWNS = 16;
const MMKV_ORDER_BOOK_KEY_PREFIX = 'bank.orderbook.v1.';
const NOTIFY_COALESCE_MS = 120;
const MMKV_PERSIST_DEBOUNCE_MS = 2_000;

type TownOrderBookListener = (snapshot: TownOrderBookSnapshot) => void;

const snapshotCacheByTown = new Map<string, TownOrderBookSnapshot>();
const listenersByTown = new Map<string, Set<TownOrderBookListener>>();
const dirtyNotifyTownIds = new Set<string>();
const dirtyPersistTownIds = new Set<string>();

let notifyFlushTimer: ReturnType<typeof setTimeout> | null = null;
let persistFlushTimer: ReturnType<typeof setTimeout> | null = null;

const pendingSnapshotByReqId = new Map<
  string,
  | { readonly ok: true; readonly snapshot: TownOrderBookSnapshot }
  | { readonly ok: false; readonly error: string }
>();

export type TownOrderBookRpcResult =
  | { readonly ok: true; readonly snapshot: TownOrderBookSnapshot }
  | { readonly ok: false; readonly error: string };

function persistCompactSnapshotToMmkv(snapshot: TownOrderBookSnapshot): void {
  try {
    const compactPayload = JSON.stringify({
      packetType: 'TOWN_ORDER_BOOK_SNAPSHOT',
      ok: true,
      townId: snapshot.townId,
      townName: snapshot.townName,
      bids: snapshot.bids.slice(0, 20),
      asks: snapshot.asks.slice(0, 20),
      transactions: snapshot.transactions.slice(0, 40),
      stats: snapshot.stats,
      generatedAtMs: snapshot.generatedAtMs,
    });

    sessionStorage.set(
      `${MMKV_ORDER_BOOK_KEY_PREFIX}${snapshot.townId}`,
      compactPayload
    );
  } catch {
    // Non-fatal cache write skip if MMKV storage is unavailable
  }
}

function flushDirtyNotifications(): void {
  notifyFlushTimer = null;

  if (dirtyNotifyTownIds.size === 0) {
    return;
  }

  for (const townId of dirtyNotifyTownIds) {
    const snap = snapshotCacheByTown.get(townId);
    const set = listenersByTown.get(townId);

    if (snap !== undefined && set !== undefined) {
      for (const listener of set) {
        listener(snap);
      }
    }
  }

  dirtyNotifyTownIds.clear();
}

function flushDirtyPersistence(): void {
  persistFlushTimer = null;

  if (dirtyPersistTownIds.size === 0) {
    return;
  }

  for (const townId of dirtyPersistTownIds) {
    const snap = snapshotCacheByTown.get(townId);

    if (snap !== undefined) {
      persistCompactSnapshotToMmkv(snap);
    }
  }

  dirtyPersistTownIds.clear();
}

function scheduleTownNotify(townId: string, immediate: boolean): void {
  if (immediate) {
    const snap = snapshotCacheByTown.get(townId);
    const set = listenersByTown.get(townId);

    dirtyNotifyTownIds.delete(townId);

    if (snap !== undefined && set !== undefined) {
      for (const listener of set) {
        listener(snap);
      }
    }

    return;
  }

  dirtyNotifyTownIds.add(townId);

  if (notifyFlushTimer === null) {
    notifyFlushTimer = setTimeout(flushDirtyNotifications, NOTIFY_COALESCE_MS);
  }
}

function scheduleTownPersist(townId: string): void {
  dirtyPersistTownIds.add(townId);

  if (persistFlushTimer === null) {
    persistFlushTimer = setTimeout(
      flushDirtyPersistence,
      MMKV_PERSIST_DEBOUNCE_MS
    );
  }
}

function hydrateCachedSnapshotFromMmkv(
  townId: string
): TownOrderBookSnapshot | null {
  try {
    const raw = sessionStorage.getString(
      `${MMKV_ORDER_BOOK_KEY_PREFIX}${townId}`
    );

    if (raw === undefined || raw.length === 0) {
      return null;
    }

    const parsed = parseTownOrderBookWireMessage(raw);

    if (parsed !== null && parsed.kind === 'SNAPSHOT') {
      return parsed.snapshot;
    }

    return null;
  } catch {
    return null;
  }
}

function storeTownSnapshot(
  snapshot: TownOrderBookSnapshot,
  immediateNotify: boolean
): void {
  if (snapshotCacheByTown.has(snapshot.townId)) {
    snapshotCacheByTown.delete(snapshot.townId);
  } else if (snapshotCacheByTown.size >= MAX_CACHED_TOWNS) {
    const oldestKey = snapshotCacheByTown.keys().next().value;

    if (oldestKey !== undefined) {
      snapshotCacheByTown.delete(oldestKey);
    }
  }

  snapshotCacheByTown.set(snapshot.townId, snapshot);
  scheduleTownPersist(snapshot.townId);
  scheduleTownNotify(snapshot.townId, immediateNotify);
}

export function getCachedTownOrderBook(
  townId: string
): TownOrderBookSnapshot | null {
  const cleanId = townId.trim();

  if (cleanId.length === 0) {
    return null;
  }

  const mem = snapshotCacheByTown.get(cleanId);

  if (mem !== undefined) {
    return mem;
  }

  const disk = hydrateCachedSnapshotFromMmkv(cleanId);

  if (disk !== null) {
    snapshotCacheByTown.set(cleanId, disk);

    return disk;
  }

  return null;
}

export function subscribeTownOrderBook(
  townId: string,
  listener: TownOrderBookListener
): () => void {
  const cleanId = townId.trim();

  let set = listenersByTown.get(cleanId);

  if (set === undefined) {
    set = new Set<TownOrderBookListener>();
    listenersByTown.set(cleanId, set);
  }

  set.add(listener);

  return () => {
    const active = listenersByTown.get(cleanId);

    if (active !== undefined) {
      active.delete(listener);

      if (active.size === 0) {
        listenersByTown.delete(cleanId);
      }
    }
  };
}

/**
 * Called by the single multiplexed WebSocket frame handler on every raw frame.
 * Short-circuits in <1µs when the frame is not an order-book or market-order packet.
 */
export function ingestTownOrderBookWireFrame(rawText: string): void {
  const evt = parseTownOrderBookWireMessage(rawText);

  if (evt === null) {
    return;
  }

  if (evt.kind === 'SNAPSHOT') {
    if (evt.reqId !== null) {
      if (pendingSnapshotByReqId.size > 64) {
        pendingSnapshotByReqId.clear();
      }

      pendingSnapshotByReqId.set(evt.reqId, {
        ok: true,
        snapshot: evt.snapshot,
      });
    }

    storeTownSnapshot(evt.snapshot, true);

    return;
  }

  if (evt.kind === 'SNAPSHOT_ERROR') {
    if (evt.reqId !== null) {
      pendingSnapshotByReqId.set(evt.reqId, {
        ok: false,
        error: evt.error,
      });
    }

    return;
  }

  if (evt.kind === 'LIVE_TX_BATCH') {
    const grouped = new Map<string, TownLiveTransactionEntry[]>();

    for (let i = 0; i < evt.entries.length; i += 1) {
      const entry = evt.entries[i];
      let bucket = grouped.get(entry.townId);

      if (bucket === undefined) {
        bucket = [];
        grouped.set(entry.townId, bucket);
      }

      bucket.push(entry);
    }

    for (const [townId, entries] of grouped) {
      const base =
        getCachedTownOrderBook(townId) ??
        createEmptyTownOrderBookSnapshot(townId);

      const updated = applyLiveTransactionBatchToSnapshot(base, entries);

      if (updated !== base) {
        storeTownSnapshot(updated, false);
      }
    }

    return;
  }

  const targetTownId = evt.order.sellerTownId;
  const existing = getCachedTownOrderBook(targetTownId);

  if (existing !== null) {
    const updated = applyMarketOrderEventToSnapshot(
      existing,
      evt.eventKind,
      evt.order
    );

    storeTownSnapshot(updated, false);
  }
}

export async function fetchTownOrderBookRpc(
  townId: string
): Promise<TownOrderBookRpcResult> {
  const cleanId = townId.trim();

  if (cleanId.length === 0) {
    return { ok: false, error: 'Missing active town identifier.' };
  }

  const capturedReqIds: string[] = [];

  try {
    const env = await dispatchAuthenticatedSurvivalRpc((reqId) => {
      capturedReqIds.push(reqId);

      return JSON.stringify({
        type: 'GET_TOWN_ORDER_BOOK',
        reqId,
        townId: cleanId,
      });
    });

    for (let i = capturedReqIds.length - 1; i >= 0; i -= 1) {
      const id = capturedReqIds[i];
      const matched = pendingSnapshotByReqId.get(id);

      if (matched !== undefined) {
        pendingSnapshotByReqId.delete(id);

        return matched;
      }
    }

    if (env.ok === false) {
      return {
        ok: false,
        error: env.error ?? 'Could not load town order book.',
      };
    }

    const cached = getCachedTownOrderBook(cleanId);

    if (cached !== null) {
      return { ok: true, snapshot: cached };
    }

    return {
      ok: false,
      error: 'Town order book response could not be decoded.',
    };
  } catch (err) {
    for (let i = 0; i < capturedReqIds.length; i += 1) {
      pendingSnapshotByReqId.delete(capturedReqIds[i]);
    }

    return {
      ok: false,
      error:
        err instanceof Error
          ? err.message
          : 'Offline — showing last cached town order book.',
    };
  }
}

export {
  cancelInterTownOrder as cancelTownOrderRpc,
  fulfillInterTownOrder as fulfillTownOrderRpc,
};
