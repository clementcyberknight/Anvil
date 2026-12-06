import { describe, expect, test } from 'bun:test';

import {
  applyServerEconomySnapshotPrices,
  ECONOMY_ITEMS,
  getLiveItemBuyPrice,
  getLiveItemSellPrice,
  getPouchQty,
  type PouchEntry,
} from '@/game/economy-engine';
import {
  applyOrderCancelOrExpiryRefundToWallet,
  applyOrderEscrowToWallet,
  applyOrderFulfillToWallet,
  formatMarketOrderRemainingTtl,
  type MarketTickerPacketType,
  notifyMarketTicker,
  subscribeMarketTicker,
} from '@/lib/sync/market-ticker-bus';

const ONE_DAY_MS = 24 * 3_600_000;

describe('Client Market Trade & Dynamic Curve Pricing E2E Verification', () => {
  test('1. All 66 resources use dynamic curve buy/sell prices and update live from server EconomySnapshot', () => {
    expect(ECONOMY_ITEMS.length).toBeGreaterThanOrEqual(66);

    for (let i = 0; i < ECONOMY_ITEMS.length; i += 1) {
      const item = ECONOMY_ITEMS[i];
      const askFc = getLiveItemBuyPrice(item.id);
      const bidFc = getLiveItemSellPrice(item.id);

      expect(Number.isInteger(askFc)).toBe(true);
      expect(Number.isInteger(bidFc)).toBe(true);
      expect(bidFc).toBeGreaterThanOrEqual(1);
      expect(askFc).toBeGreaterThanOrEqual(bidFc);
    }

    applyServerEconomySnapshotPrices(
      [
        { itemId: 'firewood', buy: 49, sell: 36, winterMultiplier: 1 },
        { itemId: 'ironIngot', buy: 312, sell: 229, winterMultiplier: 1 },
      ],
      99,
    );

    expect(getLiveItemBuyPrice('firewood')).toBe(49);
    expect(getLiveItemSellPrice('firewood')).toBe(36);
    expect(getLiveItemBuyPrice('ironIngot')).toBe(312);
    expect(getLiveItemSellPrice('ironIngot')).toBe(229);

    // Stale version is ignored monotonically
    applyServerEconomySnapshotPrices(
      [{ itemId: 'firewood', buy: 9, sell: 5, winterMultiplier: 1 }],
      98,
    );

    expect(getLiveItemBuyPrice('firewood')).toBe(49);
    expect(getLiveItemSellPrice('firewood')).toBe(36);
  });

  test('2. 1-day (24h) TTL countdown formats hours, minutes, and expiry cleanly without layout overflow', () => {
    const t0 = 1_800_000_000_000;

    expect(
      formatMarketOrderRemainingTtl(
        { createdAtMs: t0, expiresAtMs: t0 + ONE_DAY_MS },
        t0,
      ),
    ).toBe('24h left');

    expect(
      formatMarketOrderRemainingTtl(
        { createdAtMs: t0, expiresAtMs: t0 + 5 * 3_600_000 + 30 * 60_000 },
        t0,
      ),
    ).toBe('5h 30m');

    expect(
      formatMarketOrderRemainingTtl(
        { createdAtMs: t0, expiresAtMs: t0 + 12 * 60_000 },
        t0,
      ),
    ).toBe('12m left');

    expect(
      formatMarketOrderRemainingTtl(
        { createdAtMs: t0, expiresAtMs: t0 + ONE_DAY_MS },
        t0 + ONE_DAY_MS + 1,
      ),
    ).toBe('expiring');
  });

  test('3. Live market ticker pub/sub bus notifies mounted boards and unsubscribes cleanly', () => {
    const received: MarketTickerPacketType[] = [];

    const unsub = subscribeMarketTicker((pkt) => {
      received.push(pkt);
    });

    notifyMarketTicker('MARKET_ORDER_OPENED');
    notifyMarketTicker('MARKET_ORDER_FILLED');
    unsub();
    notifyMarketTicker('MARKET_ORDER_CANCELLED');

    expect(received).toEqual(['MARKET_ORDER_OPENED', 'MARKET_ORDER_FILLED']);
  });

  test('4. Wallet reconciliation for SELL listing, BUY_REQUEST coin escrow, fulfillment, cancellation, and 24h expiry', () => {
    const initialPouch: readonly PouchEntry[] = [
      { itemId: 'firewood', qty: 6 },
      { itemId: 'ironIngot', qty: 3 },
    ];

    const startWallet = { coins: 1_000, pouch: initialPouch };

    // A) List 2x ironIngot at custom chosen price 315 FC/ea -> escrows items, coins unchanged
    const afterSellEscrow = applyOrderEscrowToWallet(startWallet, {
      side: 'SELL',
      itemId: 'ironIngot',
      qty: 2,
      unitPriceFc: 315,
    });

    expect(afterSellEscrow.coins).toBe(1_000);
    expect(getPouchQty(afterSellEscrow.pouch, 'ironIngot')).toBe(1);

    // Cancel / 24h expire SELL listing -> returns 2x ironIngot
    const afterSellCancel = applyOrderCancelOrExpiryRefundToWallet(
      afterSellEscrow,
      {
        itemId: 'ironIngot',
        qty: 2,
        refundedCoinsFc: 0,
      },
    );

    expect(afterSellCancel.coins).toBe(1_000);
    expect(getPouchQty(afterSellCancel.pouch, 'ironIngot')).toBe(3);

    // B) Post BUY_REQUEST for 4x wheatSheaf @ 45 FC/ea -> escrows 180 FC, pouch unchanged
    const afterReqEscrow = applyOrderEscrowToWallet(startWallet, {
      side: 'BUY_REQUEST',
      itemId: 'wheatSheaf',
      qty: 4,
      unitPriceFc: 45,
    });

    expect(afterReqEscrow.coins).toBe(820);
    expect(getPouchQty(afterReqEscrow.pouch, 'firewood')).toBe(6);

    // Cancel / 24h expire BUY_REQUEST -> refunds 180 FC
    const afterReqRefund = applyOrderCancelOrExpiryRefundToWallet(
      afterReqEscrow,
      {
        itemId: 'wheatSheaf',
        qty: 4,
        refundedCoinsFc: 180,
      },
    );

    expect(afterReqRefund.coins).toBe(1_000);

    // C) Fulfill someone else's SELL listing (Buy 3x pineLog for 150 FC)
    const afterBuyingListing = applyOrderFulfillToWallet(startWallet, {
      side: 'SELL',
      itemId: 'pineLog',
      qty: 3,
      coinsDeltaFc: -150,
    });

    expect(afterBuyingListing.coins).toBe(850);
    expect(getPouchQty(afterBuyingListing.pouch, 'pineLog')).toBe(3);

    // D) Supply someone else's BUY_REQUEST (Supply 2x firewood, earn +110 FC net)
    const afterSupplyingReq = applyOrderFulfillToWallet(startWallet, {
      side: 'BUY_REQUEST',
      itemId: 'firewood',
      qty: 2,
      coinsDeltaFc: 110,
    });

    expect(afterSupplyingReq.coins).toBe(1_110);
    expect(getPouchQty(afterSupplyingReq.pouch, 'firewood')).toBe(4);
  });
});
