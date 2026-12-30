import { describe, expect, test } from 'bun:test';

import {
  buildPlayerBarterAssets,
  buildPlayerCarryInventory,
  buildVillagerBarterAssets,
  COIN_ASSET_ID,
  pickInitialSwapIds,
} from '@/game/barter-swap-assets';
import {
  formatGameIconLabel,
  mapItemLabelToGameIcon,
} from '@/game/npc-ui-mappers';

describe('Barter Swap Assets — Coins on Both Sides & Full Pouch Support', () => {
  test('1. Always includes Frost Coins on both player and villager sides even at 0 FC', () => {
    const playerAssets = buildPlayerBarterAssets(
      [
        { itemId: 'firewood', qty: 3 },
        { itemId: 'fishingRod', qty: 1 },
        { itemId: 'frostCoin', qty: 99 },
        { itemId: 'honeyJar', qty: 0 },
      ],
      0
    );

    expect(playerAssets[0]?.id).toBe(COIN_ASSET_ID);
    expect(playerAssets[0]?.kind).toBe('COINS');
    expect(playerAssets[0]?.available).toBe(0);
    // Non-economy pouch tool item ('fishingRod') is still included & frostCoin isn't duplicated
    expect(playerAssets.some((a) => a.iconKey === 'fishingRod')).toBe(true);
    expect(playerAssets.some((a) => a.iconKey === 'firewood')).toBe(true);
    expect(playerAssets.filter((a) => a.kind === 'COINS').length).toBe(1);
    expect(playerAssets.some((a) => a.iconKey === 'honeyJar')).toBe(false);

    const villagerAssets = buildVillagerBarterAssets(
      [{ item: 'Frost Trout', qty: 7 }],
      0
    );

    expect(villagerAssets[0]?.id).toBe(COIN_ASSET_ID);
    expect(villagerAssets[0]?.kind).toBe('COINS');
    expect(villagerAssets[0]?.available).toBe(0);
    expect(villagerAssets[1]?.iconKey).toBe('lakeTrout');
    expect(villagerAssets[1]?.available).toBe(7);

    const carry = buildPlayerCarryInventory([
      { itemId: 'fishingRod', qty: 1 },
      { itemId: 'firewood', qty: 2 },
    ]);

    expect(carry.map((c) => c.itemId)).toEqual(['fishingRod', 'firewood']);
  });

  test('2. pickInitialSwapIds never defaults to COINS -> COINS and prefers ITEM <-> COINS', () => {
    const pWithItemAndCoin = buildPlayerBarterAssets(
      [{ itemId: 'firewood', qty: 2 }],
      100
    );

    const vWithItemAndCoin = buildVillagerBarterAssets(
      [{ item: 'Frost Trout', qty: 5 }],
      25
    );

    const sellPair = pickInitialSwapIds(pWithItemAndCoin, vWithItemAndCoin);

    expect(sellPair.giveId).toBe('p_firewood');
    expect(sellPair.receiveId).toBe(COIN_ASSET_ID);

    const vBroke = buildVillagerBarterAssets(
      [{ item: 'Frost Trout', qty: 5 }],
      0
    );

    const buyPair = pickInitialSwapIds(pWithItemAndCoin, vBroke);

    expect(buyPair.giveId).toBe(COIN_ASSET_ID);
    expect(buyPair.receiveId).toBe('v_Frost Trout');
  });

  test('3. mapItemLabelToGameIcon resolves every economy & atlas pouch item cleanly', () => {
    expect(mapItemLabelToGameIcon('Honey Jar')).toBe('honeyJar');
    expect(mapItemLabelToGameIcon('Healing Salve')).toBe('healingSalve');
    expect(mapItemLabelToGameIcon('Berry Pie')).toBe('berryPie');
    expect(mapItemLabelToGameIcon('Fishing Rod')).toBe('fishingRod');
    expect(mapItemLabelToGameIcon('Snow Turnip Seeds')).toBe('seedTurnip');
    expect(mapItemLabelToGameIcon('Spiced Ale')).toBe('spicedAle');
    expect(mapItemLabelToGameIcon('Churned Butter')).toBe('churnedButter');
    expect(formatGameIconLabel('fishingRod')).toBe('Alpine Fishing Rod');
    expect(formatGameIconLabel('frostCoin')).toBe('Frost Coin');
  });
});
