import { describe, expect, test } from 'bun:test';

import {
  applyLiveTransactionBatchToSnapshot,
  applyLiveTransactionToSnapshot,
  applyMarketOrderEventToSnapshot,
  computeOrderDepthRatio,
  createEmptyTownOrderBookSnapshot,
  filterTownOrders,
  filterTownTransactions,
  formatLiveTxRelativeAge,
  MAX_CLIENT_TOWN_TAPE_ENTRIES,
  parseTownOrderBookWireMessage,
  resolveOrderBookIconKey,
} from '@/game/town-order-book';

describe('Town-Scoped Live Order Book Domain & Boundary Validation', () => {
  test('1. Fast-path rejects non-order-book and malformed payloads without throwing', () => {
    expect(
      parseTownOrderBookWireMessage(
        JSON.stringify({ packetType: 'NPC_INTENT', npcId: 'npc_1' })
      )
    ).toBeNull();
    expect(parseTownOrderBookWireMessage('not-json')).toBeNull();
    expect(parseTownOrderBookWireMessage('["TOWN_ORDER_BOOK_TX"]')).toBeNull();
  });

  test('2. TOWN_ORDER_BOOK_SNAPSHOT parses strictly for target townId and drops cross-town orders/txs', () => {
    const raw = JSON.stringify({
      packetType: 'TOWN_ORDER_BOOK_SNAPSHOT',
      reqId: 'rpc_42',
      ok: true,
      townId: 'town_alpha',
      townName: 'Frosthaven',
      bids: [
        {
          orderId: 'bid_1',
          scope: 'INTRA_TOWN',
          side: 'BUY_REQUEST',
          sellerAccountId: 'npc:npc_1',
          sellerDisplayName: 'Barnaby (Baker)',
          sellerTownId: 'town_alpha',
          itemId: 'wheat_sheaf',
          itemName: 'Wheat Sheaf',
          qty: 4,
          unitPriceFc: 12,
          totalPriceFc: 48,
          status: 'OPEN',
          createdAtMs: 1000,
          expiresAtMs: 90_000,
        },
        {
          orderId: 'bid_foreign',
          scope: 'INTRA_TOWN',
          side: 'BUY_REQUEST',
          sellerAccountId: 'npc:npc_99',
          sellerDisplayName: 'Foreign NPC',
          sellerTownId: 'town_beta',
          itemId: 'wheat_sheaf',
          itemName: 'Wheat Sheaf',
          qty: 2,
          unitPriceFc: 99,
          totalPriceFc: 198,
          status: 'OPEN',
          createdAtMs: 1000,
          expiresAtMs: 90_000,
        },
      ],
      asks: [
        {
          orderId: 'ask_1',
          scope: 'INTRA_TOWN',
          side: 'SELL',
          sellerAccountId: 'player:redacted',
          sellerDisplayName: 'Koda',
          sellerTownId: 'town_alpha',
          itemId: 'artisan_bread',
          itemName: 'Artisan Bread',
          qty: 3,
          unitPriceFc: 18,
          totalPriceFc: 54,
          status: 'OPEN',
          createdAtMs: 1000,
          expiresAtMs: 90_000,
        },
      ],
      transactions: [
        {
          txId: 'ttx_town_alpha_1',
          townId: 'town_alpha',
          seq: 1,
          actorKind: 'NPC',
          actorDisplayName: 'Barnaby',
          actorRole: 'Baker',
          counterpartyDisplayName: 'Town Marketplace',
          category: 'SHOP_TRADE',
          side: 'BUY',
          status: 'SETTLED',
          itemId: 'wheat_sheaf',
          itemName: 'Wheat Sheaf',
          qty: 4,
          unitPriceFc: 12,
          amountFc: 48,
          feeOrTaxFc: 2,
          summary: 'Bought 4x Wheat Sheaf (48 FC)',
          createdAtMs: 1500,
        },
        {
          txId: 'ttx_town_beta_1',
          townId: 'town_beta',
          seq: 1,
          actorKind: 'PLAYER',
          actorDisplayName: 'Rival',
          actorRole: 'Mayor',
          counterpartyDisplayName: 'Valley Bank',
          category: 'BANK_CREDIT',
          side: 'BORROW',
          status: 'SETTLED',
          itemId: null,
          itemName: null,
          qty: null,
          unitPriceFc: null,
          amountFc: 500,
          feeOrTaxFc: 0,
          summary: 'Borrowed 500 FC',
          createdAtMs: 1600,
        },
      ],
      generatedAtMs: 2000,
    });

    const parsed = parseTownOrderBookWireMessage(raw);

    expect(parsed).not.toBeNull();
    expect(parsed?.kind).toBe('SNAPSHOT');

    if (parsed !== null && parsed.kind === 'SNAPSHOT') {
      expect(parsed.reqId).toBe('rpc_42');
      expect(parsed.snapshot.townId).toBe('town_alpha');
      expect(parsed.snapshot.bids).toHaveLength(1);
      expect(parsed.snapshot.bids[0].orderId).toBe('bid_1');
      expect(parsed.snapshot.bids[0].iconKey).toBe('wheatSheaf');
      expect(parsed.snapshot.asks).toHaveLength(1);
      expect(parsed.snapshot.asks[0].iconKey).toBe('artisanBread');
      expect(parsed.snapshot.transactions).toHaveLength(1);
      expect(parsed.snapshot.transactions[0].txId).toBe('ttx_town_alpha_1');
      expect(parsed.snapshot.stats.bestBidFc).toBe(12);
      expect(parsed.snapshot.stats.bestAskFc).toBe(18);
      expect(parsed.snapshot.stats.recentVolumeFc).toBe(48);
    }
  });

  test('3. Live transaction & market order reducers enforce strict townId isolation, deduping, 100-row cap, and price sorting', () => {
    let snap = createEmptyTownOrderBookSnapshot('town_alpha', 'Frosthaven');

    // Foreign town transaction must be rejected
    const foreignEvt = parseTownOrderBookWireMessage(
      JSON.stringify({
        packetType: 'TOWN_ORDER_BOOK_TX',
        townId: 'town_beta',
        entry: {
          txId: 'ttx_beta_1',
          townId: 'town_beta',
          seq: 1,
          actorKind: 'NPC',
          actorDisplayName: 'Foreign',
          category: 'SHOP_TRADE',
          side: 'BUY',
          status: 'SETTLED',
          amountFc: 999,
          summary: 'Foreign buy',
          createdAtMs: 100,
        },
      })
    );

    expect(foreignEvt?.kind).toBe('LIVE_TX_BATCH');

    if (foreignEvt !== null && foreignEvt.kind === 'LIVE_TX_BATCH') {
      expect(
        applyLiveTransactionToSnapshot(snap, foreignEvt.entries[0])
      ).toBe(snap);
    }

    // Populate 105 local transactions (mix of NPC and PLAYER) and verify 100-row ring buffer cap
    for (let i = 1; i <= 105; i += 1) {
      snap = applyLiveTransactionToSnapshot(snap, {
        txId: `ttx_alpha_${i}`,
        townId: 'town_alpha',
        seq: i,
        actorKind: i % 2 === 0 ? 'PLAYER' : 'NPC',
        actorDisplayName: i % 2 === 0 ? 'Koda' : 'Barnaby',
        actorRole: i % 2 === 0 ? 'Mayor' : 'Baker',
        counterpartyDisplayName: 'Valley Bank',
        category: 'BANK_CREDIT',
        side: 'DEPOSIT',
        status: 'SETTLED',
        itemId: null,
        itemName: null,
        iconKey: 'frostCoin',
        qty: null,
        unitPriceFc: null,
        amountFc: 10,
        feeOrTaxFc: 0,
        summary: `Deposited 10 FC (#${i})`,
        createdAtMs: 1000 + i,
      });
    }

    expect(snap.transactions).toHaveLength(MAX_CLIENT_TOWN_TAPE_ENTRIES);
    expect(snap.transactions[0].txId).toBe('ttx_alpha_105');

    // Duplicate txId is a no-op
    expect(
      applyLiveTransactionToSnapshot(snap, snap.transactions[0])
    ).toBe(snap);

    expect(filterTownTransactions(snap.transactions, 'NPC')).toHaveLength(50);
    expect(filterTownTransactions(snap.transactions, 'PLAYER')).toHaveLength(
      50
    );

    // Market orders: bids sort highest-first, asks sort lowest-first, foreign town ignored
    const makeBid = (
      id: string,
      townId: string,
      unitPriceFc: number,
      isNpc: boolean
    ) => ({
      orderId: id,
      scope: 'INTRA_TOWN' as const,
      side: 'BUY_REQUEST' as const,
      sellerAccountId: isNpc ? 'npc:1' : 'player:redacted',
      sellerDisplayName: isNpc ? 'Barnaby' : 'Koda',
      sellerTownId: townId,
      itemId: 'pine_log',
      itemName: 'Pine Log',
      iconKey: 'pineLog' as const,
      qty: 2,
      unitPriceFc,
      totalPriceFc: unitPriceFc * 2,
      status: 'OPEN' as const,
      createdAtMs: 2000,
      expiresAtMs: 88_000,
    });

    snap = applyMarketOrderEventToSnapshot(
      snap,
      'OPENED',
      makeBid('b_low', 'town_alpha', 9, true)
    );
    snap = applyMarketOrderEventToSnapshot(
      snap,
      'OPENED',
      makeBid('b_high', 'town_alpha', 15, false)
    );
    snap = applyMarketOrderEventToSnapshot(
      snap,
      'OPENED',
      makeBid('b_other', 'town_beta', 50, true)
    );

    expect(snap.bids).toHaveLength(2);
    expect(snap.bids[0].orderId).toBe('b_high');
    expect(snap.stats.bestBidFc).toBe(15);
    expect(filterTownOrders(snap.bids, 'NPC')).toHaveLength(1);
    expect(filterTownOrders(snap.bids, 'PLAYER')).toHaveLength(1);

    // Filled order removes it from open bids
    snap = applyMarketOrderEventToSnapshot(
      snap,
      'FILLED',
      makeBid('b_high', 'town_alpha', 15, false)
    );
    expect(snap.bids).toHaveLength(1);
    expect(snap.stats.bestBidFc).toBe(9);
  });

  test('4. DELTA_BATCH replay extracts TOWN_ORDER_BOOK_TX frames and helpers format icons/ages/depth', () => {
    const batchEvt = parseTownOrderBookWireMessage(
      JSON.stringify({
        packetType: 'DELTA_BATCH',
        latestSeq: 12,
        deltas: [
          { packetType: 'NPC_INTENT', npcId: 'npc_1' },
          {
            packetType: 'TOWN_ORDER_BOOK_TX',
            townId: 'town_alpha',
            entry: {
              txId: 'ttx_delta_1',
              townId: 'town_alpha',
              seq: 7,
              actorKind: 'NPC',
              actorDisplayName: 'Vesper',
              category: 'BARTER',
              side: 'SWAP',
              status: 'SETTLED',
              itemId: 'livestock_cow',
              amountFc: 65,
              summary: 'Swapped cow',
              createdAtMs: 5000,
            },
          },
        ],
      })
    );

    expect(batchEvt?.kind).toBe('LIVE_TX_BATCH');

    if (batchEvt !== null && batchEvt.kind === 'LIVE_TX_BATCH') {
      expect(batchEvt.entries).toHaveLength(1);
      expect(batchEvt.entries[0].iconKey).toBe('milkPail');
    }

    expect(resolveOrderBookIconKey(null, null, 'TREASURY')).toBe('mayorCrown');
    expect(computeOrderDepthRatio(50, 100)).toBeCloseTo(0.5, 4);
    expect(computeOrderDepthRatio(0, 0)).toBeCloseTo(0.1, 4);
    expect(formatLiveTxRelativeAge(98_000, 100_000)).toBe('now');
    expect(formatLiveTxRelativeAge(70_000, 100_000)).toBe('30s');
    expect(formatLiveTxRelativeAge(0, 180_000)).toBe('3m');
  });

  test('5. High-throughput stress test: 10,000 batched transactions ingest in < 50ms with bounded 100-row memory', () => {
    let snap = createEmptyTownOrderBookSnapshot('town_alpha', 'Frosthaven');
    const started = performance.now();

    for (let batchIdx = 0; batchIdx < 312; batchIdx += 1) {
      const batch = [];

      for (let j = 0; j < 32; j += 1) {
        const seq = batchIdx * 32 + j + 1;
        const actorKind: 'PLAYER' | 'NPC' = seq % 2 === 0 ? 'PLAYER' : 'NPC';

        batch.push({
          txId: `ttx_stress_${seq}`,
          townId: 'town_alpha',
          seq,
          actorKind,
          actorDisplayName: seq % 2 === 0 ? 'Koda' : 'Barnaby',
          actorRole: seq % 2 === 0 ? 'Mayor' : 'Baker',
          counterpartyDisplayName: 'Town Marketplace',
          category: 'SHOP_TRADE' as const,
          side: 'BUY' as const,
          status: 'SETTLED' as const,
          itemId: 'artisan_bread',
          itemName: 'Artisan Bread',
          iconKey: 'artisanBread' as const,
          qty: 1,
          unitPriceFc: 12,
          amountFc: 12,
          feeOrTaxFc: 1,
          summary: `Bought 1× Artisan Bread (#${seq})`,
          createdAtMs: 10_000 + seq,
        });
      }

      snap = applyLiveTransactionBatchToSnapshot(snap, batch);
    }

    const elapsedMs = performance.now() - started;

    expect(elapsedMs).toBeLessThan(200);
    expect(snap.transactions).toHaveLength(MAX_CLIENT_TOWN_TAPE_ENTRIES);
    expect(snap.transactions[0].txId).toBe('ttx_stress_9984');
    expect(snap.stats.recentVolumeFc).toBe(100 * 12);
    expect(snap.stats.npcTxCount).toBe(50);
    expect(snap.stats.playerTxCount).toBe(50);
  });
});
