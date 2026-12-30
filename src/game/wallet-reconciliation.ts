import {
  adjustPouchItem,
  type PouchEntry,
} from '@/game/economy-engine';
import type { GameIconKey } from '@/game/icon-atlas';

export interface OutboxPouchHint {
  readonly cmdId: string;
  readonly kind: string;
  readonly itemId?: string | null;
  readonly qtyDelta?: number;
}

export interface CmdAckReconciliationInput {
  readonly applied: boolean;
  readonly duplicate: boolean;
  readonly rejected?: boolean;
  readonly liquidCoinsFc?: number;
  readonly backpack?: Readonly<Record<string, number | undefined>>;
}

export interface CmdAckReconciliationResult {
  readonly nextCoins: number;
  readonly nextPouch: PouchEntry[];
  readonly rolledBack: boolean;
}

/**
 * Clamps and rounds any server-reported Frost Coin balance to a non-negative integer.
 */
export function sanitizeServerCoins(value: number): number {
  if (!Number.isFinite(value)) {
    return 0;
  }

  return Math.max(0, Math.round(value));
}

/**
 * Replaces the local pouch unconditionally from the server backpack snapshot.
 * An empty server backpack returns `[]` so phantom local items are always cleared.
 */
export function hydratePouchFromServerBackpack(
  backpack: Readonly<Record<string, number | undefined>>,
  resolveIcon: (backendItemId: string) => GameIconKey | null
): PouchEntry[] {
  const keys = Object.keys(backpack);
  const restored: PouchEntry[] = [];

  for (let i = 0; i < keys.length; i += 1) {
    const key = keys[i];
    const qty = Math.floor(backpack[key] ?? 0);

    if (qty <= 0) {
      continue;
    }

    const iconKey = resolveIcon(key);

    if (iconKey !== null) {
      restored.push({ itemId: iconKey, qty });
    }
  }

  return restored;
}

/**
 * Reconciles client wallet coins and pouch after receiving a server `CMD_ACK`.
 * - Always snaps coins to `ack.liquidCoinsFc` when provided.
 * - Replaces the pouch with `ack.backpack` when provided (authoritative).
 * - Otherwise, if `applied === false && duplicate !== true`, rolls back `outboxEntry.qtyDelta`.
 */
export function reconcileCmdAck(
  currentCoins: number,
  currentPouch: readonly PouchEntry[],
  outboxEntry: OutboxPouchHint | undefined,
  ack: CmdAckReconciliationInput,
  resolveIcon: (backendItemId: string) => GameIconKey | null
): CmdAckReconciliationResult {
  const nextCoins =
    ack.liquidCoinsFc !== undefined && Number.isFinite(ack.liquidCoinsFc)
      ? sanitizeServerCoins(ack.liquidCoinsFc)
      : sanitizeServerCoins(currentCoins);

  if (ack.backpack !== undefined) {
    return {
      nextCoins,
      nextPouch: hydratePouchFromServerBackpack(ack.backpack, resolveIcon),
      rolledBack: !ack.applied && !ack.duplicate,
    };
  }

  if (
    !ack.applied &&
    !ack.duplicate &&
    outboxEntry?.itemId !== undefined &&
    outboxEntry.itemId !== null &&
    outboxEntry.qtyDelta !== undefined &&
    outboxEntry.qtyDelta !== 0
  ) {
    const iconKey = resolveIcon(outboxEntry.itemId);

    if (iconKey !== null) {
      return {
        nextCoins,
        nextPouch: adjustPouchItem(
          currentPouch,
          iconKey,
          -outboxEntry.qtyDelta
        ),
        rolledBack: true,
      };
    }
  }

  return {
    nextCoins,
    nextPouch: [...currentPouch],
    rolledBack: false,
  };
}
