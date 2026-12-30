/**
 * Persistent SQLite History Store (`expo-sqlite`)
 * -----------------------------------------------
 * Stores:
 *   1. Per-villager chat messages & action cards with cursor pagination (scroll up for older messages).
 *   2. Player financial transactions ledger (Bank deposits/withdrawals/loans/repayments, NPC trades, shop, payroll).
 */

import * as SQLite from "expo-sqlite";

export interface PersistedChatMessageRow {
  readonly id: string;
  readonly npcId: string;
  readonly sender: "player" | "npc" | "system" | "action";
  readonly text: string;
  readonly actionTag: string | null;
  readonly createdAtMs: number;
}

export type PlayerTransactionKind =
  | "BANK_DEPOSIT"
  | "BANK_WITHDRAW"
  | "BANK_BORROW"
  | "BANK_REPAY"
  | "NPC_TRADE"
  | "NPC_GIFT"
  | "SHOP_BUY"
  | "SHOP_SELL"
  | "PAYDAY"
  | "HARVEST";

export interface PlayerTransactionRow {
  readonly id: string;
  readonly kind: PlayerTransactionKind;
  readonly label: string;
  readonly amountFc: number;
  readonly balanceAfterFc: number;
  readonly createdAtMs: number;
}

let historyDb: SQLite.SQLiteDatabase | null = null;

function getHistoryDb(): SQLite.SQLiteDatabase | null {
  if (historyDb !== null) {
    return historyDb;
  }

  try {
    const db = SQLite.openDatabaseSync("anvil_history_v1.db");

    db.execSync(`
      PRAGMA journal_mode = WAL;
      CREATE TABLE IF NOT EXISTS villager_chat_messages (
        id TEXT PRIMARY KEY NOT NULL,
        npc_id TEXT NOT NULL,
        sender TEXT NOT NULL,
        text TEXT NOT NULL,
        action_tag TEXT,
        created_at_ms INTEGER NOT NULL
      );
      CREATE INDEX IF NOT EXISTS idx_villager_chat_npc_time
        ON villager_chat_messages (npc_id, created_at_ms DESC);

      CREATE TABLE IF NOT EXISTS player_transactions (
        id TEXT PRIMARY KEY NOT NULL,
        kind TEXT NOT NULL,
        label TEXT NOT NULL,
        amount_fc INTEGER NOT NULL,
        balance_after_fc INTEGER NOT NULL,
        created_at_ms INTEGER NOT NULL
      );
      CREATE INDEX IF NOT EXISTS idx_player_tx_time
        ON player_transactions (created_at_ms DESC);
    `);

    historyDb = db;

    return db;
  } catch {
    return null;
  }
}

export function appendPersistedChatMessage(row: PersistedChatMessageRow): void {
  const db = getHistoryDb();

  if (db === null) {
    return;
  }

  try {
    db.runSync(
      `INSERT OR REPLACE INTO villager_chat_messages (id, npc_id, sender, text, action_tag, created_at_ms)
       VALUES (?, ?, ?, ?, ?, ?)`,
      [row.id, row.npcId, row.sender, row.text, row.actionTag, row.createdAtMs],
    );
  } catch {
    // Non-fatal persistence failure
  }
}

interface RawChatRow {
  readonly id: string;
  readonly npc_id: string;
  readonly sender: string;
  readonly text: string;
  readonly action_tag: string | null;
  readonly created_at_ms: number;
}

function parseChatSender(
  raw: string,
): "player" | "npc" | "system" | "action" {
  if (raw === "player" || raw === "npc" || raw === "action") {
    return raw;
  }

  return "system";
}

export interface VillagerChatPageResult {
  readonly rows: readonly PersistedChatMessageRow[];
  readonly hasMore: boolean;
}

export function loadVillagerChatPage(
  npcId: string,
  limit = 20,
  beforeCreatedAtMs?: number,
): VillagerChatPageResult {
  const db = getHistoryDb();

  if (db === null) {
    return { rows: [], hasMore: false };
  }

  try {
    const fetchCount = Math.max(1, Math.min(50, limit)) + 1;

    const rawRows =
      beforeCreatedAtMs !== undefined
        ? db.getAllSync<RawChatRow>(
            `SELECT id, npc_id, sender, text, action_tag, created_at_ms
             FROM villager_chat_messages
             WHERE npc_id = ? AND created_at_ms < ?
             ORDER BY created_at_ms DESC
             LIMIT ?`,
            [npcId, beforeCreatedAtMs, fetchCount],
          )
        : db.getAllSync<RawChatRow>(
            `SELECT id, npc_id, sender, text, action_tag, created_at_ms
             FROM villager_chat_messages
             WHERE npc_id = ?
             ORDER BY created_at_ms DESC
             LIMIT ?`,
            [npcId, fetchCount],
          );

    const hasMore = rawRows.length > limit;
    const sliced = hasMore ? rawRows.slice(0, limit) : rawRows;
    const chronological: PersistedChatMessageRow[] = [];

    for (let i = sliced.length - 1; i >= 0; i -= 1) {
      const r = sliced[i];

      chronological.push({
        id: r.id,
        npcId: r.npc_id,
        sender: parseChatSender(r.sender),
        text: r.text,
        actionTag: r.action_tag,
        createdAtMs: r.created_at_ms,
      });
    }

    return { rows: chronological, hasMore };
  } catch {
    return { rows: [], hasMore: false };
  }
}

export interface RecentChatThreadRow {
  readonly npcId: string;
  readonly lastSender: "player" | "npc" | "system" | "action";
  readonly lastText: string;
  readonly lastActionTag: string | null;
  readonly lastCreatedAtMs: number;
  readonly messageCount: number;
}

interface RawRecentThreadRow {
  readonly npc_id: string;
  readonly sender: string;
  readonly text: string;
  readonly action_tag: string | null;
  readonly created_at_ms: number;
  readonly msg_count: number;
}

/**
 * Loads the most recent chat thread per NPC from local SQLite history,
 * ordered by most recent message timestamp descending.
 */
export function loadRecentVillagerChatThreads(
  limit = 40,
): readonly RecentChatThreadRow[] {
  const db = getHistoryDb();

  if (db === null) {
    return [];
  }

  try {
    const safeLimit = Math.max(1, Math.min(100, Math.floor(limit)));

    const rawRows = db.getAllSync<RawRecentThreadRow>(
      `WITH ranked AS (
         SELECT
           npc_id,
           sender,
           text,
           action_tag,
           created_at_ms,
           ROW_NUMBER() OVER (
             PARTITION BY npc_id
             ORDER BY created_at_ms DESC, id DESC
           ) AS rn,
           COUNT(*) OVER (PARTITION BY npc_id) AS msg_count
         FROM villager_chat_messages
       )
       SELECT npc_id, sender, text, action_tag, created_at_ms, msg_count
       FROM ranked
       WHERE rn = 1
       ORDER BY created_at_ms DESC
       LIMIT ?`,
      [safeLimit],
    );

    const threads: RecentChatThreadRow[] = [];

    for (let i = 0; i < rawRows.length; i += 1) {
      const r = rawRows[i];

      threads.push({
        npcId: r.npc_id,
        lastSender: parseChatSender(r.sender),
        lastText: r.text,
        lastActionTag: r.action_tag,
        lastCreatedAtMs: r.created_at_ms,
        messageCount: Math.max(1, Math.round(r.msg_count)),
      });
    }

    return threads;
  } catch {
    return [];
  }
}

export function recordPlayerTransaction(tx: {
  readonly kind: PlayerTransactionKind;
  readonly label: string;
  readonly amountFc: number;
  readonly balanceAfterFc: number;
  readonly createdAtMs?: number;
}): void {
  const db = getHistoryDb();

  if (db === null) {
    return;
  }

  const nowMs = tx.createdAtMs ?? Date.now();
  const id = `tx_${nowMs}_${Math.floor(Math.random() * 100_000)}`;

  try {
    db.runSync(
      `INSERT INTO player_transactions (id, kind, label, amount_fc, balance_after_fc, created_at_ms)
       VALUES (?, ?, ?, ?, ?, ?)`,
      [
        id,
        tx.kind,
        tx.label.slice(0, 120),
        Math.round(tx.amountFc),
        Math.max(0, Math.round(tx.balanceAfterFc)),
        nowMs,
      ],
    );
  } catch {
    // Non-fatal persistence failure
  }
}

interface RawTxRow {
  readonly id: string;
  readonly kind: string;
  readonly label: string;
  readonly amount_fc: number;
  readonly balance_after_fc: number;
  readonly created_at_ms: number;
}

function parseTxKind(raw: string): PlayerTransactionKind {
  switch (raw) {
    case "BANK_DEPOSIT":
    case "BANK_WITHDRAW":
    case "BANK_BORROW":
    case "BANK_REPAY":
    case "NPC_TRADE":
    case "NPC_GIFT":
    case "SHOP_BUY":
    case "SHOP_SELL":
    case "PAYDAY":
    case "HARVEST":
      return raw;
    default:
      return "NPC_TRADE";
  }
}

export function loadPlayerTransactions(
  limit = 60,
  offset = 0,
): readonly PlayerTransactionRow[] {
  const db = getHistoryDb();

  if (db === null) {
    return [];
  }

  try {
    const rawRows = db.getAllSync<RawTxRow>(
      `SELECT id, kind, label, amount_fc, balance_after_fc, created_at_ms
       FROM player_transactions
       ORDER BY created_at_ms DESC
       LIMIT ? OFFSET ?`,
      [Math.max(1, Math.min(200, limit)), Math.max(0, offset)],
    );

    const out: PlayerTransactionRow[] = [];

    for (let i = 0; i < rawRows.length; i += 1) {
      const r = rawRows[i];

      out.push({
        id: r.id,
        kind: parseTxKind(r.kind),
        label: r.label,
        amountFc: r.amount_fc,
        balanceAfterFc: r.balance_after_fc,
        createdAtMs: r.created_at_ms,
      });
    }

    return out;
  } catch {
    return [];
  }
}
