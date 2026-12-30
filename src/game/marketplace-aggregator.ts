import { BUILDING_CATALOG } from '@/game/building-catalog-data';
import { getEconomyItem } from '@/game/economy-engine';
import type { GameIconKey } from '@/game/icon-atlas';

export type MarketplaceAggregatorCategory =
  | 'ALL'
  | 'LIVESTOCK_FEED'
  | 'TIMBER_ORE'
  | 'FOOD'
  | 'CROPS_FISH'
  | 'SEEDS'
  | 'TOOLS_CRAFT';

export interface PureAggregatedShopCandidate {
  readonly iconKey: GameIconKey;
  readonly displayName: string;
  readonly category: Exclude<MarketplaceAggregatorCategory, 'ALL'>;
  readonly unitPriceFc: number;
  readonly availableQty: number;
  readonly dailyCap: number | null;
  readonly isCaravanImport: boolean;
}

const AGGREGATED_SHOP_SPRITE_KEYS = [
  'tradePost',
  'sawmill',
  'bakery',
  'windmill',
  'minehead',
  'blacksmith',
  'fishingPier',
  'greenhouse',
  'yakBarn',
] as const;

export function formatMarketplaceItemDisplayName(
  itemIdOrIcon: string,
  fallbackName: string
): string {
  switch (itemIdOrIcon) {
    case 'livestock_cow':
    case 'milkPail':
      return 'Cow (Dairy Calf)';
    case 'livestock_chicken':
    case 'forageBasket':
      return 'Chicken (Hatching Chick)';
    case 'livestock_sheep':
    case 'woolShears':
      return 'Sheep (Wool Lamb)';
    case 'livestock_bees':
    case 'beeSmoker':
      return 'Bees (Queen Bee Brood)';
    default:
      return fallbackName;
  }
}

export function isLivestockIconKey(iconKey: GameIconKey): boolean {
  return (
    iconKey === 'forageBasket' ||
    iconKey === 'milkPail' ||
    iconKey === 'woolShears' ||
    iconKey === 'beeSmoker'
  );
}

export function classifyMarketplaceIconCategory(
  iconKey: GameIconKey
): Exclude<MarketplaceAggregatorCategory, 'ALL'> {
  if (
    isLivestockIconKey(iconKey) ||
    iconKey === 'fertilizerBag' ||
    iconKey === 'yakMilk' ||
    iconKey === 'snowHenEggs' ||
    iconKey === 'rawYakMeat' ||
    iconKey === 'yakWool' ||
    iconKey === 'honeyJar' ||
    iconKey === 'tannedLeather'
  ) {
    return 'LIVESTOCK_FEED';
  }

  if (iconKey.startsWith('seed')) {
    return 'SEEDS';
  }

  if (
    iconKey === 'pineLog' ||
    iconKey === 'oakLog' ||
    iconKey === 'pinePlanks' ||
    iconKey === 'firewood' ||
    iconKey === 'rawStone' ||
    iconKey === 'coalChunk' ||
    iconKey.endsWith('Ore')
  ) {
    return 'TIMBER_ORE';
  }

  const spec = getEconomyItem(iconKey);

  if (spec?.category === 'food' || iconKey === 'flourSack') {
    return 'FOOD';
  }

  if (
    iconKey === 'lakeTrout' ||
    iconKey === 'frostCarp' ||
    iconKey === 'glacierSalmon' ||
    spec?.category === 'raw'
  ) {
    return 'CROPS_FISH';
  }

  return 'TOOLS_CRAFT';
}

/**
 * Pure deduplicated catalog across all town shop blueprints (`1` best row per item).
 */
export function buildPureAggregatedShopCatalog(
  isWinter: boolean,
  isSubsidized: boolean
): readonly PureAggregatedShopCandidate[] {
  const bestByIcon = new Map<GameIconKey, PureAggregatedShopCandidate>();

  for (let s = 0; s < AGGREGATED_SHOP_SPRITE_KEYS.length; s += 1) {
    const spriteKey = AGGREGATED_SHOP_SPRITE_KEYS[s];
    const items = BUILDING_CATALOG[spriteKey].shopItems;

    for (let i = 0; i < items.length; i += 1) {
      const iconKey = items[i];
      const spec = getEconomyItem(iconKey);

      if (spec === null) {
        continue;
      }

      const rawMult = isWinter ? spec.winterMaxMult : 1;

      const effectiveMult =
        isWinter && isSubsidized && spec.localSubsidyBound
          ? 1 + (rawMult - 1) * 0.45
          : rawMult;

      const basePrice = Math.max(1, Math.round(spec.npcBuyPrice * effectiveMult));
      const isLivestock = isLivestockIconKey(iconKey);

      const unitPriceFc = isLivestock
        ? Math.max(1, Math.ceil(basePrice * 1.15))
        : basePrice;

      const existing = bestByIcon.get(iconKey);

      if (existing !== undefined && existing.unitPriceFc <= unitPriceFc) {
        continue;
      }

      bestByIcon.set(iconKey, {
        iconKey,
        displayName: formatMarketplaceItemDisplayName(iconKey, spec.name),
        category: classifyMarketplaceIconCategory(iconKey),
        unitPriceFc,
        availableQty: isLivestock ? 4 : 6,
        dailyCap: isLivestock ? 4 : null,
        isCaravanImport: isLivestock,
      });
    }
  }

  return Array.from(bestByIcon.values());
}
