import { describe, expect, test } from 'bun:test';

import { BUILDING_CATALOG } from './building-catalog-data';
import { CRAFT_RECIPES, getEconomyItem } from './economy-engine';
import type { GameIconKey } from './icon-atlas';
import type { VillagerRoleKey } from './villager-atlas';
import {
  createWorkCounterTicket,
  getWorkCounterStation,
  matchWorkCounterRecipe,
} from './work-counter';

describe('Bakery Retail Food Monopoly & Occupation Work Counter', () => {
  test('Cozy Bakery is the SOLE retail cooked-food shop counter in town', () => {
    const bakeryShop = BUILDING_CATALOG.bakery.shopItems;
    const bakerySet: ReadonlySet<GameIconKey> = new Set(bakeryShop);

    expect(bakeryShop.length).toBeGreaterThanOrEqual(10);

    for (let i = 0; i < bakeryShop.length; i += 1) {
      const item = getEconomyItem(bakeryShop[i]);

      expect(item).not.toBeNull();
      expect(item?.category).toBe('food');
    }

    // General Market (tradePost) sells ZERO food items of any kind
    for (let i = 0; i < BUILDING_CATALOG.tradePost.shopItems.length; i += 1) {
      const spec = getEconomyItem(BUILDING_CATALOG.tradePost.shopItems[i]);

      expect(spec).not.toBeNull();
      expect(spec?.category).not.toBe('food');
    }

    // Zero Bakery cooked meals are sold at any other building counter in town
    const otherShops = [
      BUILDING_CATALOG.tradePost.shopItems,
      BUILDING_CATALOG.fishingPier.shopItems,
      BUILDING_CATALOG.greenhouse.shopItems,
      BUILDING_CATALOG.cheeseCellar.shopItems,
      BUILDING_CATALOG.smokehouse.shopItems,
      BUILDING_CATALOG.hospital.shopItems,
      BUILDING_CATALOG.blacksmith.shopItems,
      BUILDING_CATALOG.windmill.shopItems,
      BUILDING_CATALOG.sawmill.shopItems,
    ];

    for (let s = 0; s < otherShops.length; s += 1) {
      const items = otherShops[s];

      for (let i = 0; i < items.length; i += 1) {
        expect(bakerySet.has(items[i])).toBe(false);
      }
    }

    expect(BUILDING_CATALOG.cheeseCellar.shopItems).toEqual([]);
    expect(BUILDING_CATALOG.smokehouse.shopItems).toEqual([]);
    expect(BUILDING_CATALOG.hospital.shopItems).toEqual(['healingSalve']);
  });

  test('Player Pouch retains emergency Hot Fish Stew, Split Firewood, and Animal Feed so Day-1 players never soft-lock', () => {
    const recipeIds = CRAFT_RECIPES.map((r) => r.id);

    expect(recipeIds).toContain('craft_fish_stew');
    expect(recipeIds).toContain('craft_firewood');
    expect(recipeIds).toContain('craft_animal_feed');
    expect(recipeIds).not.toContain('craft_bread');
  });

  test('All paid occupation Work Counter stations define valid 2-slot recipes and order-independent workbench matching', () => {
    const paidRoles: readonly VillagerRoleKey[] = [
      'baker',
      'lumberjack',
      'blacksmith',
      'farmer',
      'miner',
      'angler',
      'builder',
      'doctor',
      'banker',
      'police',
    ];

    for (let i = 0; i < paidRoles.length; i += 1) {
      const station = getWorkCounterStation(paidRoles[i]);

      expect(station.recipes.length).toBeGreaterThan(0);
      expect(station.paletteIcons.length).toBeGreaterThanOrEqual(2);

      const firstRecipe = station.recipes[0];
      const [slotA, slotB] = firstRecipe.slotIcons;

      expect(matchWorkCounterRecipe(station, slotA, slotB)?.id).toBe(
        firstRecipe.id
      );
      expect(matchWorkCounterRecipe(station, slotB, slotA)?.id).toBe(
        firstRecipe.id
      );

      const ticket = createWorkCounterTicket(station, [], i, 1_000_000);

      expect(ticket.baseTipFc).toBeGreaterThan(0);
      expect(ticket.expiresAtMs).toBeGreaterThan(1_000_000);
    }
  });
});
