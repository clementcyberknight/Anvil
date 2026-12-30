import { describe, expect, test } from 'bun:test';

import {
  buildPureAggregatedShopCatalog,
  formatMarketplaceItemDisplayName,
} from '@/game/marketplace-aggregator';

describe('Client Marketplace Shop Aggregator & Livestock Display', () => {
  test('1. Aggregated catalog includes Pine Log, Cow, Chicken, Sheep, Bees, Animal Feed, Bread, and Seeds with 1 deduplicated row per item', () => {
    const rows = buildPureAggregatedShopCatalog(true, false);
    const icons = rows.map((r) => r.iconKey);

    expect(new Set(icons).size).toBe(icons.length);
    expect(icons).toContain('pineLog');
    expect(icons).toContain('milkPail');
    expect(icons).toContain('forageBasket');
    expect(icons).toContain('woolShears');
    expect(icons).toContain('beeSmoker');
    expect(icons).toContain('fertilizerBag');
    expect(icons).toContain('artisanBread');
    expect(icons).toContain('seedTurnip');

    const cow = rows.find((r) => r.iconKey === 'milkPail');

    expect(cow?.displayName).toBe('Cow (Dairy Calf)');
    expect(cow?.isCaravanImport).toBe(true);
    expect(cow?.dailyCap).toBe(4);
  });

  test('2. Livestock display formatter labels Cow, Chicken, Sheep, and Bees clearly', () => {
    expect(
      formatMarketplaceItemDisplayName('livestock_cow', 'Dairy Calf')
    ).toBe('Cow (Dairy Calf)');
    expect(
      formatMarketplaceItemDisplayName('livestock_chicken', 'Hatching Chick')
    ).toBe('Chicken (Hatching Chick)');
    expect(
      formatMarketplaceItemDisplayName('livestock_sheep', 'Wool Lamb')
    ).toBe('Sheep (Wool Lamb)');
    expect(
      formatMarketplaceItemDisplayName('livestock_bees', 'Queen Bee Brood')
    ).toBe('Bees (Queen Bee Brood)');
    expect(formatMarketplaceItemDisplayName('pine_log', 'Pine Log')).toBe(
      'Pine Log'
    );
  });
});
