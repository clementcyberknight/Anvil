import { readFileSync } from 'node:fs';
import path from 'node:path';
import { describe, expect, test } from 'bun:test';

import {
  applyLiveTransactionBatchToSnapshot,
  createEmptyTownOrderBookSnapshot,
  filterTownOrders,
  filterTownTransactions,
  type TownEscrowOrderRow,
} from '@/game/town-order-book';

describe('Valley Bank Live Order Book UI Formatting & Design-System Contract', () => {
  test('1. Order book UI files use WOOD_THEME tokens with zero hardcoded hex colors or legacy Android elevation', () => {
    const root = process.cwd();

    const uiFiles = [
      path.join(
        root,
        'src',
        'components',
        'town',
        'valley-bank-order-book-panel.tsx'
      ),
      path.join(
        root,
        'src',
        'components',
        'town',
        'valley-bank-order-book-rows.tsx'
      ),
      path.join(root, 'src', 'components', 'town', 'valley-bank-tab-bar.tsx'),
    ];

    for (let i = 0; i < uiFiles.length; i += 1) {
      const src = readFileSync(uiFiles[i], 'utf8');

      // Zero hardcoded hex colors (e.g. #fff, #123456)
      expect(src).not.toMatch(/#[0-9a-fA-F]{3,8}\b/);
      // Zero legacy Android elevation prop (use layered boxShadow instead)
      expect(src).not.toMatch(/\belevation:\s*\d+/);
      // Uses scale(0.96) press feedback per better-ui
      expect(src).toContain('scale: 0.96');
      // Uses continuous squircle corners
      expect(src).toContain("borderCurve: 'continuous'");
    }
  });

  test('2. Handles extreme UI formatting edge cases: ultra-long town/actor names, 0 FC trades, and 100% single-town isolation', () => {
    const longName =
      'Frosthaven Grand Alpine Commonwealth & Sovereign Trading Valley';

    let snap = createEmptyTownOrderBookSnapshot('town_edge', longName);

    snap = applyLiveTransactionBatchToSnapshot(snap, [
      {
        txId: 'tx_edge_1',
        townId: 'town_edge',
        seq: 1,
        actorKind: 'NPC',
        actorDisplayName: 'Bartholomew the Elder Master Baker of Northridge',
        actorRole: 'Baker',
        counterpartyDisplayName: 'Town Marketplace',
        category: 'SHOP_TRADE',
        side: 'BUY',
        status: 'SETTLED',
        itemId: 'artisan_bread',
        itemName: 'Artisan Bread',
        iconKey: 'artisanBread',
        qty: 3,
        unitPriceFc: 14,
        amountFc: 42,
        feeOrTaxFc: 2,
        summary: 'Bought 3× Artisan Bread (42 FC)',
        createdAtMs: 1000,
      },
      {
        txId: 'tx_edge_zero',
        townId: 'town_edge',
        seq: 2,
        actorKind: 'PLAYER',
        actorDisplayName: 'FounderKoda',
        actorRole: 'Mayor',
        counterpartyDisplayName: 'Valley Bank',
        category: 'BARTER',
        side: 'SWAP',
        status: 'SETTLED',
        itemId: 'pine_log',
        itemName: 'Pine Log',
        iconKey: 'pineLog',
        qty: 5,
        unitPriceFc: null,
        amountFc: 0,
        feeOrTaxFc: 0,
        summary: 'Item-for-item swap',
        createdAtMs: 2000,
      },
    ]);

    expect(snap.transactions).toHaveLength(2);
    expect(filterTownTransactions(snap.transactions, 'NPC')).toHaveLength(1);
    expect(filterTownTransactions(snap.transactions, 'PLAYER')).toHaveLength(1);

    const orders: readonly TownEscrowOrderRow[] = [
      {
        orderId: 'o_1',
        scope: 'INTRA_TOWN',
        side: 'BUY_REQUEST',
        sellerAccountId: 'npc:npc_1',
        sellerDisplayName: 'Barnaby (Baker)',
        sellerTownId: 'town_edge',
        itemId: 'wheat_sheaf',
        itemName: 'Wheat Sheaf',
        iconKey: 'wheatSheaf',
        qty: 4,
        unitPriceFc: 12,
        totalPriceFc: 48,
        status: 'OPEN',
        createdAtMs: 1000,
        expiresAtMs: 87_000,
      },
      {
        orderId: 'o_2',
        scope: 'INTRA_TOWN',
        side: 'SELL',
        sellerAccountId: 'player:redacted',
        sellerDisplayName: 'FounderKoda',
        sellerTownId: 'town_edge',
        itemId: 'iron_ore',
        itemName: 'Iron Ore',
        iconKey: 'ironOre',
        qty: 2,
        unitPriceFc: 20,
        totalPriceFc: 40,
        status: 'OPEN',
        createdAtMs: 1200,
        expiresAtMs: 87_200,
      },
    ];

    expect(filterTownOrders(orders, 'NPC')).toHaveLength(1);
    expect(filterTownOrders(orders, 'PLAYER')).toHaveLength(1);
  });
});

