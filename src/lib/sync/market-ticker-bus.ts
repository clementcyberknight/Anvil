import {
  adjustPouchItem,
  type PouchEntry,
} from '@/game/economy-engine';
import type { GameIconKey } from '@/game/icon-atlas';

export type MarketTickerPacketType =
  | 'MARKET_ORDER_OPENED'
  | 'MARKET_ORDER_FILLED'
  | 'MARKET_ORDER_CANCELLED';

export type MarketTickerSide = 'SELL' | 'BUY_REQUEST';

export interface MarketOrderTtlInput {
  readonly createdAtMs?: number;
  readonly expiresAtMs?: number;
}

const ONE_DAY_MS = 24 * 3_600_000;

type MarketTickerListener = (packetType: MarketTickerPacketType) => void;

const listeners = new Set<MarketTickerListener>();

export function subscribeMarketTicker(
  listener: MarketTickerListener,
): () => void {
  listeners.add(listener);

  return () => {
    listeners.delete(listener);
  };
}

export function notifyMarketTicker(packetType: MarketTickerPacketType): void {
  for (const listener of listeners) {
    listener(packetType);
  }
}

export function formatMarketOrderRemainingTtl(
  order: MarketOrderTtlInput,
  nowMs: number,
): string {
  const expiresAt =
    order.expiresAtMs ??
    (order.createdAtMs !== undefined
      ? order.createdAtMs + ONE_DAY_MS
      : nowMs + ONE_DAY_MS);

  const remMs = Math.max(0, expiresAt - nowMs);
  const totalMinutes = Math.ceil(remMs / 60_000);

  if (totalMinutes <= 0) {
    return 'expiring';
  }

  if (totalMinutes < 60) {
    return `${totalMinutes}m left`;
  }

  const hours = Math.floor(totalMinutes / 60);
  const mins = totalMinutes % 60;

  return mins > 0 && hours < 6 ? `${hours}h ${mins}m` : `${hours}h left`;
}

export interface WalletSnapshot {
  readonly coins: number;
  readonly pouch: readonly PouchEntry[];
}

export function applyOrderEscrowToWallet(
  wallet: WalletSnapshot,
  input: {
    readonly side: MarketOrderSideOrTicker;
    readonly itemId: GameIconKey;
    readonly qty: number;
    readonly unitPriceFc: number;
  },
): WalletSnapshot {
  const cleanQty = Math.max(1, Math.floor(input.qty));
  const cleanUnit = Math.max(1, Math.floor(input.unitPriceFc));

  if (input.side === 'BUY_REQUEST') {
    const totalEscrowFc = cleanQty * cleanUnit;

    return {
      coins: Math.max(0, wallet.coins - totalEscrowFc),
      pouch: wallet.pouch,
    };
  }

  return {
    coins: wallet.coins,
    pouch: adjustPouchItem(wallet.pouch, input.itemId, -cleanQty),
  };
}

type MarketOrderSideOrTicker = MarketTickerSide;

export function applyOrderFulfillToWallet(
  wallet: WalletSnapshot,
  input: {
    readonly side: MarketTickerSide;
    readonly itemId: GameIconKey;
    readonly qty: number;
    readonly coinsDeltaFc: number;
  },
): WalletSnapshot {
  const cleanQty = Math.max(1, Math.floor(input.qty));
  const nextCoins = Math.max(0, wallet.coins + Math.round(input.coinsDeltaFc));

  const nextPouch =
    input.side === 'BUY_REQUEST'
      ? adjustPouchItem(wallet.pouch, input.itemId, -cleanQty)
      : adjustPouchItem(wallet.pouch, input.itemId, cleanQty);

  return {
    coins: nextCoins,
    pouch: nextPouch,
  };
}

export function applyOrderCancelOrExpiryRefundToWallet(
  wallet: WalletSnapshot,
  input: {
    readonly itemId: GameIconKey;
    readonly qty: number;
    readonly refundedCoinsFc: number;
  },
): WalletSnapshot {
  const cleanRefundFc = Math.max(0, Math.floor(input.refundedCoinsFc));

  if (cleanRefundFc > 0) {
    return {
      coins: wallet.coins + cleanRefundFc,
      pouch: wallet.pouch,
    };
  }

  return {
    coins: wallet.coins,
    pouch: adjustPouchItem(
      wallet.pouch,
      input.itemId,
      Math.max(1, Math.floor(input.qty)),
    ),
  };
}
