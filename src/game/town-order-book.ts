import type { GameIconKey } from '@/game/icon-atlas';
import { mapItemLabelToGameIcon } from '@/game/npc-ui-mappers';

export const MAX_CLIENT_TOWN_TAPE_ENTRIES = 100;

export type TownTxActorKind = 'NPC' | 'PLAYER' | 'TOWN';

export type TownTxCategory =
  | 'MARKET_ORDER'
  | 'SHOP_TRADE'
  | 'BANK_CREDIT'
  | 'BARTER'
  | 'PAYROLL_RENT'
  | 'TREASURY';

export type TownTxSide =
  | 'BUY'
  | 'SELL'
  | 'DEPOSIT'
  | 'WITHDRAW'
  | 'BORROW'
  | 'REPAY'
  | 'SWAP'
  | 'PAYOUT';

export type TownTxStatus = 'OPEN' | 'FILLED' | 'SETTLED' | 'CANCELLED';

export type TownOrderBookActorFilter = 'ALL' | 'NPC' | 'PLAYER';

export type TownOrderBookViewMode = 'LIVE_TAPE' | 'BIDS_ASKS';

export type TownOrderSide = 'SELL' | 'BUY_REQUEST';

export interface TownEscrowOrderRow {
  readonly orderId: string;
  readonly scope: 'INTRA_TOWN' | 'INTER_TOWN';
  readonly side: TownOrderSide;
  readonly sellerAccountId: string;
  readonly sellerDisplayName: string;
  readonly sellerTownId: string;
  readonly itemId: string;
  readonly itemName: string;
  readonly iconKey: GameIconKey;
  readonly qty: number;
  readonly unitPriceFc: number;
  readonly totalPriceFc: number;
  readonly status: 'OPEN' | 'FILLED' | 'CANCELLED' | 'EXPIRED';
  readonly createdAtMs: number;
  readonly expiresAtMs: number;
}

export interface TownLiveTransactionEntry {
  readonly txId: string;
  readonly townId: string;
  readonly seq: number;
  readonly actorKind: TownTxActorKind;
  readonly actorDisplayName: string;
  readonly actorRole: string | null;
  readonly counterpartyDisplayName: string | null;
  readonly category: TownTxCategory;
  readonly side: TownTxSide;
  readonly status: TownTxStatus;
  readonly itemId: string | null;
  readonly itemName: string | null;
  readonly iconKey: GameIconKey;
  readonly qty: number | null;
  readonly unitPriceFc: number | null;
  readonly amountFc: number;
  readonly feeOrTaxFc: number;
  readonly summary: string;
  readonly createdAtMs: number;
}

export interface TownOrderBookStats {
  readonly openBidCount: number;
  readonly openAskCount: number;
  readonly bestBidFc: number | null;
  readonly bestAskFc: number | null;
  readonly totalBidEscrowFc: number;
  readonly totalAskValueFc: number;
  readonly recentVolumeFc: number;
  readonly npcTxCount: number;
  readonly playerTxCount: number;
}

export interface TownOrderBookSnapshot {
  readonly townId: string;
  readonly townName: string;
  readonly bids: readonly TownEscrowOrderRow[];
  readonly asks: readonly TownEscrowOrderRow[];
  readonly transactions: readonly TownLiveTransactionEntry[];
  readonly stats: TownOrderBookStats;
  readonly generatedAtMs: number;
}

interface RawOrderWire {
  readonly orderId?: string;
  readonly scope?: string;
  readonly side?: string;
  readonly sellerAccountId?: string;
  readonly sellerDisplayName?: string;
  readonly sellerTownId?: string;
  readonly itemId?: string;
  readonly itemName?: string;
  readonly qty?: number;
  readonly unitPriceFc?: number;
  readonly totalPriceFc?: number;
  readonly status?: string;
  readonly createdAtMs?: number;
  readonly expiresAtMs?: number;
}

interface RawTxEntryWire {
  readonly txId?: string;
  readonly townId?: string;
  readonly seq?: number;
  readonly actorKind?: string;
  readonly actorDisplayName?: string;
  readonly actorRole?: string | null;
  readonly counterpartyDisplayName?: string | null;
  readonly category?: string;
  readonly side?: string;
  readonly status?: string;
  readonly itemId?: string | null;
  readonly itemName?: string | null;
  readonly qty?: number | null;
  readonly unitPriceFc?: number | null;
  readonly amountFc?: number;
  readonly feeOrTaxFc?: number;
  readonly summary?: string;
  readonly createdAtMs?: number;
}

interface RawStatsWire {
  readonly openBidCount?: number;
  readonly openAskCount?: number;
  readonly bestBidFc?: number | null;
  readonly bestAskFc?: number | null;
  readonly totalBidEscrowFc?: number;
  readonly totalAskValueFc?: number;
  readonly recentVolumeFc?: number;
  readonly npcTxCount?: number;
  readonly playerTxCount?: number;
}

interface RawDeltaItemWire {
  readonly packetType?: string;
  readonly townId?: string;
  readonly entry?: RawTxEntryWire;
}

interface RawOrderBookWireEnvelope {
  readonly packetType?: string;
  readonly reqId?: string;
  readonly ok?: boolean;
  readonly error?: string;
  readonly townId?: string;
  readonly townName?: string;
  readonly bids?: readonly RawOrderWire[];
  readonly asks?: readonly RawOrderWire[];
  readonly transactions?: readonly RawTxEntryWire[];
  readonly stats?: RawStatsWire;
  readonly generatedAtMs?: number;
  readonly entry?: RawTxEntryWire;
  readonly entries?: readonly RawTxEntryWire[];
  readonly order?: RawOrderWire;
  readonly deltas?: readonly RawDeltaItemWire[];
}

export type ParsedTownOrderBookWireEvent =
  | {
      readonly kind: 'SNAPSHOT';
      readonly reqId: string | null;
      readonly snapshot: TownOrderBookSnapshot;
    }
  | {
      readonly kind: 'SNAPSHOT_ERROR';
      readonly reqId: string | null;
      readonly error: string;
    }
  | {
      readonly kind: 'LIVE_TX_BATCH';
      readonly entries: readonly TownLiveTransactionEntry[];
    }
  | {
      readonly kind: 'MARKET_ORDER_EVENT';
      readonly eventKind: 'OPENED' | 'FILLED' | 'CANCELLED';
      readonly order: TownEscrowOrderRow;
    };

export function resolveOrderBookIconKey(
  itemId: string | null | undefined,
  itemName: string | null | undefined,
  category?: TownTxCategory
): GameIconKey {
  if (itemId !== undefined && itemId !== null && itemId.length > 0) {
    switch (itemId) {
      case 'livestock_chicken':
        return 'forageBasket';
      case 'livestock_cow':
        return 'milkPail';
      case 'livestock_sheep':
        return 'woolShears';
      case 'livestock_bees':
        return 'beeSmoker';
      case 'animal_feed':
        return 'fertilizerBag';
      default: {
        const byId = mapItemLabelToGameIcon(itemId);

        if (byId !== null) {
          return byId;
        }
      }
    }
  }

  if (itemName !== undefined && itemName !== null && itemName.length > 0) {
    const byName = mapItemLabelToGameIcon(itemName);

    if (byName !== null) {
      return byName;
    }
  }

  switch (category) {
    case 'TREASURY':
      return 'mayorCrown';
    case 'PAYROLL_RENT':
      return 'builderHammer';
    case 'BARTER':
      return 'founderPouch';
    case 'BANK_CREDIT':
    case 'MARKET_ORDER':
    case 'SHOP_TRADE':
    default:
      return 'frostCoin';
  }
}

function parseActorKind(raw: string | undefined): TownTxActorKind {
  if (raw === 'NPC' || raw === 'PLAYER' || raw === 'TOWN') {
    return raw;
  }

  return 'NPC';
}

function parseCategory(raw: string | undefined): TownTxCategory {
  if (
    raw === 'MARKET_ORDER' ||
    raw === 'SHOP_TRADE' ||
    raw === 'BANK_CREDIT' ||
    raw === 'BARTER' ||
    raw === 'PAYROLL_RENT' ||
    raw === 'TREASURY'
  ) {
    return raw;
  }

  return 'SHOP_TRADE';
}

function parseTxSide(raw: string | undefined): TownTxSide {
  if (
    raw === 'BUY' ||
    raw === 'SELL' ||
    raw === 'DEPOSIT' ||
    raw === 'WITHDRAW' ||
    raw === 'BORROW' ||
    raw === 'REPAY' ||
    raw === 'SWAP' ||
    raw === 'PAYOUT'
  ) {
    return raw;
  }

  return 'BUY';
}

function parseTxStatus(raw: string | undefined): TownTxStatus {
  if (
    raw === 'OPEN' ||
    raw === 'FILLED' ||
    raw === 'SETTLED' ||
    raw === 'CANCELLED'
  ) {
    return raw;
  }

  return 'SETTLED';
}

function toNonNegInt(val: number | null | undefined, fallback = 0): number {
  if (val === undefined || val === null || !Number.isFinite(val)) {
    return fallback;
  }

  return Math.max(0, Math.round(val));
}

function nonEmptyStr(val: string | null | undefined): string | null {
  if (val === undefined || val === null || val.length === 0) {
    return null;
  }

  return val;
}

export function parseTownEscrowOrderRow(
  raw: RawOrderWire | undefined
): TownEscrowOrderRow | null {
  if (raw === undefined) {
    return null;
  }

  const orderId = nonEmptyStr(raw.orderId);
  const sellerTownId = nonEmptyStr(raw.sellerTownId);
  const itemId = nonEmptyStr(raw.itemId);

  if (orderId === null || sellerTownId === null || itemId === null) {
    return null;
  }

  const qty = Math.max(1, toNonNegInt(raw.qty, 1));
  const unitPriceFc = Math.max(1, toNonNegInt(raw.unitPriceFc, 1));

  const totalPriceFc = Math.max(
    unitPriceFc * qty,
    toNonNegInt(raw.totalPriceFc, unitPriceFc * qty)
  );

  const itemName = nonEmptyStr(raw.itemName) ?? itemId.replaceAll('_', ' ');

  const side: TownOrderSide =
    raw.side === 'BUY_REQUEST' ? 'BUY_REQUEST' : 'SELL';

  const scope = raw.scope === 'INTER_TOWN' ? 'INTER_TOWN' : 'INTRA_TOWN';

  const status =
    raw.status === 'FILLED' ||
    raw.status === 'CANCELLED' ||
    raw.status === 'EXPIRED'
      ? raw.status
      : 'OPEN';

  return {
    orderId,
    scope,
    side,
    sellerAccountId: nonEmptyStr(raw.sellerAccountId) ?? 'player:redacted',
    sellerDisplayName: nonEmptyStr(raw.sellerDisplayName) ?? 'Town Citizen',
    sellerTownId,
    itemId,
    itemName,
    iconKey: resolveOrderBookIconKey(itemId, itemName, 'MARKET_ORDER'),
    qty,
    unitPriceFc,
    totalPriceFc,
    status,
    createdAtMs: toNonNegInt(raw.createdAtMs, Date.now()),
    expiresAtMs: toNonNegInt(raw.expiresAtMs, Date.now() + 86_400_000),
  };
}

export function parseTownLiveTransactionEntry(
  raw: RawTxEntryWire | undefined
): TownLiveTransactionEntry | null {
  if (raw === undefined) {
    return null;
  }

  const txId = nonEmptyStr(raw.txId);
  const townId = nonEmptyStr(raw.townId);

  if (txId === null || townId === null) {
    return null;
  }

  const category = parseCategory(raw.category);
  const itemId = nonEmptyStr(raw.itemId);
  const itemName = nonEmptyStr(raw.itemName);

  const qty =
    raw.qty !== undefined &&
    raw.qty !== null &&
    Number.isFinite(raw.qty) &&
    raw.qty > 0
      ? Math.round(raw.qty)
      : null;

  const unitPriceFc =
    raw.unitPriceFc !== undefined &&
    raw.unitPriceFc !== null &&
    Number.isFinite(raw.unitPriceFc) &&
    raw.unitPriceFc > 0
      ? Math.round(raw.unitPriceFc)
      : null;

  return {
    txId,
    townId,
    seq: toNonNegInt(raw.seq, 0),
    actorKind: parseActorKind(raw.actorKind),
    actorDisplayName: nonEmptyStr(raw.actorDisplayName) ?? 'Town Citizen',
    actorRole: nonEmptyStr(raw.actorRole),
    counterpartyDisplayName: nonEmptyStr(raw.counterpartyDisplayName),
    category,
    side: parseTxSide(raw.side),
    status: parseTxStatus(raw.status),
    itemId,
    itemName,
    iconKey: resolveOrderBookIconKey(itemId, itemName, category),
    qty,
    unitPriceFc,
    amountFc: toNonNegInt(raw.amountFc, 0),
    feeOrTaxFc: toNonNegInt(raw.feeOrTaxFc, 0),
    summary: nonEmptyStr(raw.summary) ?? 'Settled town transaction',
    createdAtMs: toNonNegInt(raw.createdAtMs, Date.now()),
  };
}

export function recomputeTownOrderBookStats(
  bids: readonly TownEscrowOrderRow[],
  asks: readonly TownEscrowOrderRow[],
  transactions: readonly TownLiveTransactionEntry[]
): TownOrderBookStats {
  let totalBidEscrowFc = 0;
  let totalAskValueFc = 0;
  let recentVolumeFc = 0;
  let npcTxCount = 0;
  let playerTxCount = 0;

  for (let i = 0; i < bids.length; i += 1) {
    totalBidEscrowFc += bids[i].totalPriceFc;
  }

  for (let i = 0; i < asks.length; i += 1) {
    totalAskValueFc += asks[i].totalPriceFc;
  }

  for (let i = 0; i < transactions.length; i += 1) {
    const tx = transactions[i];

    recentVolumeFc += tx.amountFc;

    if (tx.actorKind === 'NPC') {
      npcTxCount += 1;
    } else if (tx.actorKind === 'PLAYER') {
      playerTxCount += 1;
    }
  }

  return {
    openBidCount: bids.length,
    openAskCount: asks.length,
    bestBidFc: bids.length > 0 ? bids[0].unitPriceFc : null,
    bestAskFc: asks.length > 0 ? asks[0].unitPriceFc : null,
    totalBidEscrowFc,
    totalAskValueFc,
    recentVolumeFc,
    npcTxCount,
    playerTxCount,
  };
}

export function createEmptyTownOrderBookSnapshot(
  townId: string,
  townName?: string
): TownOrderBookSnapshot {
  return {
    townId,
    townName: townName ?? townId,
    bids: [],
    asks: [],
    transactions: [],
    stats: {
      openBidCount: 0,
      openAskCount: 0,
      bestBidFc: null,
      bestAskFc: null,
      totalBidEscrowFc: 0,
      totalAskValueFc: 0,
      recentVolumeFc: 0,
      npcTxCount: 0,
      playerTxCount: 0,
    },
    generatedAtMs: Date.now(),
  };
}

export function parseTownOrderBookWireMessage(
  rawText: string
): ParsedTownOrderBookWireEvent | null {
  if (
    !rawText.includes('"TOWN_ORDER_BOOK_') &&
    !rawText.includes('"MARKET_ORDER_')
  ) {
    return null;
  }

  let parsed: RawOrderBookWireEnvelope | null = null;

  try {
    // SAFETY: Non-null, non-array JSON objects from anvil-backend are validated field-by-field below into concrete domain records.
    parsed = JSON.parse(rawText) as RawOrderBookWireEnvelope | null;
  } catch {
    return null;
  }

  if (parsed === null || Array.isArray(parsed)) {
    return null;
  }

  const reqId = nonEmptyStr(parsed.reqId);

  if (parsed.packetType === 'TOWN_ORDER_BOOK_SNAPSHOT') {
    const cleanTownId = nonEmptyStr(parsed.townId);

    if (parsed.ok === false || cleanTownId === null) {
      return {
        kind: 'SNAPSHOT_ERROR',
        reqId,
        error:
          nonEmptyStr(parsed.error) ?? 'Could not load town order book.',
      };
    }

    const bids: TownEscrowOrderRow[] = [];
    const asks: TownEscrowOrderRow[] = [];
    const transactions: TownLiveTransactionEntry[] = [];

    if (Array.isArray(parsed.bids)) {
      for (let i = 0; i < parsed.bids.length; i += 1) {
        const row = parseTownEscrowOrderRow(parsed.bids[i]);

        if (row !== null && row.sellerTownId === cleanTownId) {
          bids.push(row);
        }
      }
    }

    if (Array.isArray(parsed.asks)) {
      for (let i = 0; i < parsed.asks.length; i += 1) {
        const row = parseTownEscrowOrderRow(parsed.asks[i]);

        if (row !== null && row.sellerTownId === cleanTownId) {
          asks.push(row);
        }
      }
    }

    if (Array.isArray(parsed.transactions)) {
      for (let i = 0; i < parsed.transactions.length; i += 1) {
        const tx = parseTownLiveTransactionEntry(parsed.transactions[i]);

        if (tx !== null && tx.townId === cleanTownId) {
          transactions.push(tx);
        }
      }
    }

    bids.sort(
      (a, b) => b.unitPriceFc - a.unitPriceFc || b.createdAtMs - a.createdAtMs
    );
    asks.sort(
      (a, b) => a.unitPriceFc - b.unitPriceFc || b.createdAtMs - a.createdAtMs
    );

    const computedStats = recomputeTownOrderBookStats(
      bids,
      asks,
      transactions
    );

    return {
      kind: 'SNAPSHOT',
      reqId,
      snapshot: {
        townId: cleanTownId,
        townName: nonEmptyStr(parsed.townName) ?? cleanTownId,
        bids,
        asks,
        transactions,
        stats: computedStats,
        generatedAtMs: toNonNegInt(parsed.generatedAtMs, Date.now()),
      },
    };
  }

  if (
    parsed.packetType === 'TOWN_ORDER_BOOK_TX_BATCH' &&
    Array.isArray(parsed.entries)
  ) {
    const entries: TownLiveTransactionEntry[] = [];

    for (let i = 0; i < parsed.entries.length; i += 1) {
      const entry = parseTownLiveTransactionEntry(parsed.entries[i]);

      if (entry !== null) {
        entries.push(entry);
      }
    }

    if (entries.length === 0) {
      return null;
    }

    return {
      kind: 'LIVE_TX_BATCH',
      entries,
    };
  }

  if (parsed.packetType === 'TOWN_ORDER_BOOK_TX') {
    const entry = parseTownLiveTransactionEntry(parsed.entry);

    if (entry === null) {
      return null;
    }

    return {
      kind: 'LIVE_TX_BATCH',
      entries: [entry],
    };
  }

  if (parsed.packetType === 'DELTA_BATCH' && Array.isArray(parsed.deltas)) {
    const entries: TownLiveTransactionEntry[] = [];

    for (let i = 0; i < parsed.deltas.length; i += 1) {
      const delta = parsed.deltas[i];

      if (delta.packetType === 'TOWN_ORDER_BOOK_TX') {
        const entry = parseTownLiveTransactionEntry(delta.entry);

        if (entry !== null) {
          entries.push(entry);
        }
      }
    }

    if (entries.length === 0) {
      return null;
    }

    return {
      kind: 'LIVE_TX_BATCH',
      entries,
    };
  }

  if (
    parsed.packetType === 'MARKET_ORDER_OPENED' ||
    parsed.packetType === 'MARKET_ORDER_FILLED' ||
    parsed.packetType === 'MARKET_ORDER_CANCELLED'
  ) {
    const order = parseTownEscrowOrderRow(parsed.order);

    if (order === null) {
      return null;
    }

    const eventKind =
      parsed.packetType === 'MARKET_ORDER_OPENED'
        ? 'OPENED'
        : parsed.packetType === 'MARKET_ORDER_FILLED'
          ? 'FILLED'
          : 'CANCELLED';

    return {
      kind: 'MARKET_ORDER_EVENT',
      eventKind,
      order,
    };
  }

  return null;
}

export function applyLiveTransactionBatchToSnapshot(
  prev: TownOrderBookSnapshot,
  entries: readonly TownLiveTransactionEntry[]
): TownOrderBookSnapshot {
  if (entries.length === 0) {
    return prev;
  }

  const seenIds = new Set<string>();

  for (let i = 0; i < prev.transactions.length; i += 1) {
    seenIds.add(prev.transactions[i].txId);
  }

  const acceptedNewestFirst: TownLiveTransactionEntry[] = [];
  let maxCreatedAtMs = prev.generatedAtMs;

  // Iterate newest-to-oldest (tail of batch first) so newest items sit at index 0
  for (let i = entries.length - 1; i >= 0; i -= 1) {
    const entry = entries[i];

    if (entry.townId !== prev.townId || seenIds.has(entry.txId)) {
      continue;
    }

    seenIds.add(entry.txId);
    acceptedNewestFirst.push(entry);

    if (entry.createdAtMs > maxCreatedAtMs) {
      maxCreatedAtMs = entry.createdAtMs;
    }

    if (acceptedNewestFirst.length >= MAX_CLIENT_TOWN_TAPE_ENTRIES) {
      break;
    }
  }

  if (acceptedNewestFirst.length === 0) {
    return prev;
  }

  const remainingSlots =
    MAX_CLIENT_TOWN_TAPE_ENTRIES - acceptedNewestFirst.length;

  const copyLimit = Math.min(prev.transactions.length, remainingSlots);

  for (let i = 0; i < copyLimit; i += 1) {
    acceptedNewestFirst.push(prev.transactions[i]);
  }

  return {
    ...prev,
    transactions: acceptedNewestFirst,
    stats: recomputeTownOrderBookStats(
      prev.bids,
      prev.asks,
      acceptedNewestFirst
    ),
    generatedAtMs: maxCreatedAtMs,
  };
}

export function applyLiveTransactionToSnapshot(
  prev: TownOrderBookSnapshot,
  entry: TownLiveTransactionEntry
): TownOrderBookSnapshot {
  return applyLiveTransactionBatchToSnapshot(prev, [entry]);
}

export function applyMarketOrderEventToSnapshot(
  prev: TownOrderBookSnapshot,
  eventKind: 'OPENED' | 'FILLED' | 'CANCELLED',
  order: TownEscrowOrderRow
): TownOrderBookSnapshot {
  if (order.sellerTownId !== prev.townId) {
    return prev;
  }

  const isBid = order.side === 'BUY_REQUEST';
  const nextBids: TownEscrowOrderRow[] = [];
  const nextAsks: TownEscrowOrderRow[] = [];

  for (let i = 0; i < prev.bids.length; i += 1) {
    if (prev.bids[i].orderId !== order.orderId) {
      nextBids.push(prev.bids[i]);
    }
  }

  for (let i = 0; i < prev.asks.length; i += 1) {
    if (prev.asks[i].orderId !== order.orderId) {
      nextAsks.push(prev.asks[i]);
    }
  }

  if (eventKind === 'OPENED' && order.status === 'OPEN') {
    if (isBid) {
      nextBids.push(order);
      nextBids.sort(
        (a, b) => b.unitPriceFc - a.unitPriceFc || b.createdAtMs - a.createdAtMs
      );
    } else {
      nextAsks.push(order);
      nextAsks.sort(
        (a, b) => a.unitPriceFc - b.unitPriceFc || b.createdAtMs - a.createdAtMs
      );
    }
  }

  return {
    ...prev,
    bids: nextBids,
    asks: nextAsks,
    stats: recomputeTownOrderBookStats(nextBids, nextAsks, prev.transactions),
    generatedAtMs: Date.now(),
  };
}

export function filterTownTransactions(
  rows: readonly TownLiveTransactionEntry[],
  actorFilter: TownOrderBookActorFilter
): readonly TownLiveTransactionEntry[] {
  if (actorFilter === 'ALL') {
    return rows;
  }

  const out: TownLiveTransactionEntry[] = [];

  for (let i = 0; i < rows.length; i += 1) {
    const row = rows[i];

    if (actorFilter === 'NPC' && row.actorKind === 'NPC') {
      out.push(row);
    } else if (actorFilter === 'PLAYER' && row.actorKind === 'PLAYER') {
      out.push(row);
    }
  }

  return out;
}

export function filterTownOrders(
  rows: readonly TownEscrowOrderRow[],
  actorFilter: TownOrderBookActorFilter
): readonly TownEscrowOrderRow[] {
  if (actorFilter === 'ALL') {
    return rows;
  }

  const out: TownEscrowOrderRow[] = [];

  for (let i = 0; i < rows.length; i += 1) {
    const row = rows[i];
    const isNpc = row.sellerAccountId.startsWith('npc:');

    if (actorFilter === 'NPC' && isNpc) {
      out.push(row);
    } else if (actorFilter === 'PLAYER' && !isNpc) {
      out.push(row);
    }
  }

  return out;
}

export function computeOrderDepthRatio(
  totalPriceFc: number,
  maxSideTotalFc: number
): number {
  if (maxSideTotalFc <= 0 || totalPriceFc <= 0) {
    return 0.1;
  }

  const raw = totalPriceFc / maxSideTotalFc;

  return Math.max(0.1, Math.min(1, raw));
}

export function formatLiveTxRelativeAge(
  createdAtMs: number,
  nowMs: number
): string {
  const diffSec = Math.max(0, Math.floor((nowMs - createdAtMs) / 1000));

  if (diffSec < 5) {
    return 'now';
  }

  if (diffSec < 60) {
    return `${diffSec}s`;
  }

  const mins = Math.floor(diffSec / 60);

  if (mins < 60) {
    return `${mins}m`;
  }

  const hours = Math.floor(mins / 60);

  if (hours < 24) {
    return `${hours}h`;
  }

  return `${Math.floor(hours / 24)}d`;
}
