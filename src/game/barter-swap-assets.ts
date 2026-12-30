import { getEconomyItem, type PouchEntry } from '@/game/economy-engine';
import type { GameIconKey } from '@/game/icon-atlas';
import {
  formatGameIconLabel,
  mapItemLabelToGameIcon,
} from '@/game/npc-ui-mappers';
import type { VillagerInventoryItem } from '@/game/town-villagers';

export const COIN_ASSET_ID = '__FROST_COINS__';

/** One tradable "token" in the swap: a pouch item or Frost Coins. */
export interface SwapAsset {
  readonly id: string;
  readonly kind: 'ITEM' | 'COINS';
  readonly label: string;
  readonly iconKey: GameIconKey;
  readonly available: number;
  readonly unitValueFc: number;
}

export interface PlayerCarryInventoryItem {
  readonly item: string;
  readonly qty: number;
  readonly itemId: GameIconKey;
  readonly unitValueFc: number;
}

export function buildPlayerCarryInventory(
  playerPouch: readonly PouchEntry[]
): readonly PlayerCarryInventoryItem[] {
  const out: PlayerCarryInventoryItem[] = [];

  for (let i = 0; i < playerPouch.length; i += 1) {
    const p = playerPouch[i];

    if (p.qty <= 0 || p.itemId === 'frostCoin') {
      continue;
    }

    const spec = getEconomyItem(p.itemId);

    out.push({
      item: spec !== null ? spec.name : formatGameIconLabel(p.itemId),
      qty: Math.floor(p.qty),
      itemId: p.itemId,
      unitValueFc: spec !== null ? Math.max(1, spec.refPrice) : 5,
    });
  }

  return out;
}

export function buildPlayerBarterAssets(
  playerPouch: readonly PouchEntry[],
  playerCoins: number
): readonly SwapAsset[] {
  const safeCoins = Number.isFinite(playerCoins)
    ? Math.max(0, Math.floor(playerCoins))
    : 0;

  const assets: SwapAsset[] = [
    {
      id: COIN_ASSET_ID,
      kind: 'COINS',
      label: 'Frost Coins',
      iconKey: 'frostCoin',
      available: safeCoins,
      unitValueFc: 1,
    },
  ];

  const carryList = buildPlayerCarryInventory(playerPouch);

  for (let i = 0; i < carryList.length; i += 1) {
    const c = carryList[i];

    assets.push({
      id: `p_${c.itemId}`,
      kind: 'ITEM',
      label: c.item,
      iconKey: c.itemId,
      available: c.qty,
      unitValueFc: c.unitValueFc,
    });
  }

  return assets;
}

export function buildVillagerBarterAssets(
  villagerInventory: readonly VillagerInventoryItem[],
  villagerCoins: number
): readonly SwapAsset[] {
  const safeCoins = Number.isFinite(villagerCoins)
    ? Math.max(0, Math.floor(villagerCoins))
    : 0;

  const assets: SwapAsset[] = [
    {
      id: COIN_ASSET_ID,
      kind: 'COINS',
      label: 'Frost Coins',
      iconKey: 'frostCoin',
      available: safeCoins,
      unitValueFc: 1,
    },
  ];

  for (let i = 0; i < villagerInventory.length; i += 1) {
    const v = villagerInventory[i];

    if (v.qty <= 0) {
      continue;
    }

    const mapped = mapItemLabelToGameIcon(v.item);
    const iconKey: GameIconKey = mapped ?? 'rawStone';
    const spec = mapped !== null ? getEconomyItem(mapped) : null;

    assets.push({
      id: `v_${v.item}`,
      kind: 'ITEM',
      label: v.item,
      iconKey,
      available: Math.floor(v.qty),
      unitValueFc: spec !== null ? Math.max(1, spec.refPrice) : 5,
    });
  }

  return assets;
}

export interface InitialSwapIds {
  readonly giveId: string | null;
  readonly receiveId: string | null;
}

export function pickInitialSwapIds(
  playerAssets: readonly SwapAsset[],
  villagerAssets: readonly SwapAsset[]
): InitialSwapIds {
  const playerItem =
    playerAssets.find((a) => a.kind === 'ITEM' && a.available > 0) ?? null;

  const playerCoin =
    playerAssets.find((a) => a.kind === 'COINS' && a.available > 0) ?? null;

  const villagerItem =
    villagerAssets.find((a) => a.kind === 'ITEM' && a.available > 0) ?? null;

  const villagerCoin =
    villagerAssets.find((a) => a.kind === 'COINS' && a.available > 0) ?? null;

  if (playerItem !== null && villagerCoin !== null) {
    return { giveId: playerItem.id, receiveId: villagerCoin.id };
  }

  if (playerCoin !== null && villagerItem !== null) {
    return { giveId: playerCoin.id, receiveId: villagerItem.id };
  }

  if (playerItem !== null && villagerItem !== null) {
    return { giveId: playerItem.id, receiveId: villagerItem.id };
  }

  const firstGive =
    playerItem ??
    playerCoin ??
    playerAssets.find((a) => a.kind === 'ITEM') ??
    playerAssets[0] ??
    null;

  const firstReceive =
    (firstGive?.kind === 'COINS'
      ? (villagerItem ?? villagerAssets.find((a) => a.kind === 'ITEM'))
      : (villagerCoin ?? villagerItem ?? villagerAssets[0])) ??
    villagerAssets[0] ??
    null;

  return {
    giveId: firstGive?.id ?? null,
    receiveId: firstReceive?.id ?? null,
  };
}
