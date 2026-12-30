import { describe, expect, test } from 'bun:test';

import { getPouchQty } from '@/game/economy-engine';
import type { GameIconKey } from '@/game/icon-atlas';
import {
  hydratePouchFromServerBackpack,
  reconcileCmdAck,
  sanitizeServerCoins,
} from '@/game/wallet-reconciliation';

const TEST_ICON_MAP = {
  pine_log: 'pineLog',
  firewood: 'firewood',
  fish_stew: 'fishStew',
  lake_trout: 'lakeTrout',
} as const satisfies Record<string, GameIconKey>;

const testResolveIcon = (id: string): GameIconKey | null => {
  switch (id) {
    case 'pine_log':
      return TEST_ICON_MAP.pine_log;
    case 'firewood':
      return TEST_ICON_MAP.firewood;
    case 'fish_stew':
      return TEST_ICON_MAP.fish_stew;
    case 'lake_trout':
      return TEST_ICON_MAP.lake_trout;
    default:
      return null;
  }
};

describe('Client Wallet & Pouch Server Reconciliation', () => {
  test('1. sanitizeServerCoins clamps negatives, rounds floats, and rejects NaN/Infinity', () => {
    expect(sanitizeServerCoins(123.7)).toBe(124);
    expect(sanitizeServerCoins(-50)).toBe(0);
    expect(sanitizeServerCoins(Number.NaN)).toBe(0);
    expect(sanitizeServerCoins(Number.POSITIVE_INFINITY)).toBe(0);
  });

  test('2. hydratePouchFromServerBackpack clears phantom items when server backpack is empty and skips unknown icons', () => {
    const empty = hydratePouchFromServerBackpack({}, testResolveIcon);

    expect(empty).toEqual([]);

    const populated = hydratePouchFromServerBackpack(
      {
        pine_log: 4,
        firewood: 0,
        fish_stew: 2,
        unknown_wire_item: 99,
      },
      testResolveIcon
    );

    expect(getPouchQty(populated, 'pineLog')).toBe(4);
    expect(getPouchQty(populated, 'fishStew')).toBe(2);
    expect(getPouchQty(populated, 'firewood')).toBe(0);
    expect(populated.length).toBe(2);
  });

  test('3. reconcileCmdAck snaps coins, prefers authoritative backpack, and rolls back rejected pouch deltas only when not duplicate', () => {
    const rejected = reconcileCmdAck(
      210,
      [{ itemId: 'pineLog', qty: 1 }],
      {
        cmdId: 'sell_1',
        kind: 'LOCAL_SELL',
        itemId: 'pine_log',
        qtyDelta: -2,
      },
      { applied: false, duplicate: false, liquidCoinsFc: 180 },
      testResolveIcon
    );

    expect(rejected.rolledBack).toBe(true);
    expect(rejected.nextCoins).toBe(180);
    expect(getPouchQty(rejected.nextPouch, 'pineLog')).toBe(3);

    const dup = reconcileCmdAck(
      180,
      [{ itemId: 'pineLog', qty: 1 }],
      {
        cmdId: 'sell_1',
        kind: 'LOCAL_SELL',
        itemId: 'pine_log',
        qtyDelta: -2,
      },
      { applied: false, duplicate: true, liquidCoinsFc: 180 },
      testResolveIcon
    );

    expect(dup.rolledBack).toBe(false);
    expect(getPouchQty(dup.nextPouch, 'pineLog')).toBe(1);

    const auth = reconcileCmdAck(
      999,
      [{ itemId: 'pineLog', qty: 99 }],
      {
        cmdId: 'buy_1',
        kind: 'LOCAL_BUY',
        itemId: 'pine_log',
        qtyDelta: 1,
      },
      {
        applied: true,
        duplicate: false,
        liquidCoinsFc: 150,
        backpack: { lake_trout: 5 },
      },
      testResolveIcon
    );

    expect(auth.nextCoins).toBe(150);
    expect(getPouchQty(auth.nextPouch, 'pineLog')).toBe(0);
    expect(getPouchQty(auth.nextPouch, 'lakeTrout')).toBe(5);
  });
});
