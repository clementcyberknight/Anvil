import { describe, expect, test } from "bun:test";
import {
  buildLivePlayerRaidBlueprint,
  computeRaidOutcomeSummary,
  createRaidBattleState,
} from "./raid-engine";
import {
  CRAFT_RECIPES,
  ECONOMY_ITEMS,
  adjustPouchItem,
  applyCraftRecipe,
  applyServerEconomySnapshotPrices,
  canCraftRecipe,
  getLiveItemBuyPrice,
  getLiveItemSellPrice,
  getPouchQty,
  type PouchEntry,
} from "./economy-engine";

function sumTotalItems(entries: readonly PouchEntry[]): number {
  let total = 0;

  for (let i = 0; i < entries.length; i += 1) {
    const row = entries[i];

    expect(Number.isInteger(row.qty)).toBe(true);
    expect(row.qty).toBeGreaterThan(0);
    total += row.qty;
  }

  return total;
}

describe("Client Pouch, Crafting & Price Curve Money/Resource Conservation", () => {
  test("1. adjustPouchItem consolidates duplicate rows without double-applying delta, strips 0-qty rows, and enforces integer quantities", () => {
    const fragmented: readonly PouchEntry[] = [
      { itemId: "pineLog", qty: 2 },
      { itemId: "lakeTrout", qty: 3 },
      { itemId: "pineLog", qty: 4 },
    ];

    // Total pineLog before = 6; adding +1 MUST yield 7 (never 2+1 + 4+1 = 8!)
    const afterGain = adjustPouchItem(fragmented, "pineLog", 1);

    expect(getPouchQty(afterGain, "pineLog")).toBe(7);
    expect(afterGain.filter((e) => e.itemId === "pineLog").length).toBe(1);
    expect(sumTotalItems(afterGain)).toBe(10);

    // Subtracting -2 MUST yield 5 (never 2-2 + 4-2 = 2!)
    const afterSpend = adjustPouchItem(fragmented, "pineLog", -2);

    expect(getPouchQty(afterSpend, "pineLog")).toBe(4);
    expect(sumTotalItems(afterSpend)).toBe(7);

    // Over-subtracting clamps cleanly to 0 and removes the slot (no ghost 0-qty or negative rows)
    const afterDrain = adjustPouchItem(afterSpend, "pineLog", -99);

    expect(getPouchQty(afterDrain, "pineLog")).toBe(0);
    expect(afterDrain.some((e) => e.itemId === "pineLog")).toBe(false);
    expect(sumTotalItems(afterDrain)).toBe(3);

    // Float or NaN inputs never corrupt integer pouch invariants
    const afterFloat = adjustPouchItem(afterDrain, "lakeTrout", 1.8);

    expect(getPouchQty(afterFloat, "lakeTrout")).toBe(5);
    expect(
      getPouchQty(adjustPouchItem(afterFloat, "lakeTrout", Number.NaN), "lakeTrout"),
    ).toBe(5);
  });

  test("2. applyCraftRecipe atomically deducts all ingredients and adds exact output (or fails closed with zero mutation when short)", () => {
    for (let r = 0; r < CRAFT_RECIPES.length; r += 1) {
      const recipe = CRAFT_RECIPES[r];
      let exactPouch: PouchEntry[] = [];
      let totalIngredientUnits = 0;

      for (let i = 0; i < recipe.ingredients.length; i += 1) {
        const ing = recipe.ingredients[i];

        exactPouch = adjustPouchItem(exactPouch, ing.itemId, ing.qty);
        totalIngredientUnits += ing.qty;
      }

      expect(canCraftRecipe(exactPouch, recipe)).toBe(true);
      const crafted = applyCraftRecipe(exactPouch, recipe);

      expect(crafted).not.toBeNull();
      expect(getPouchQty(crafted ?? [], recipe.outputItemId)).toBe(
        recipe.outputQty,
      );
      expect(sumTotalItems(crafted ?? [])).toBe(recipe.outputQty);

      // Missing 1 unit of the first ingredient MUST fail closed without mutating the caller's pouch
      const firstIng = recipe.ingredients[0];
      const shortPouch = adjustPouchItem(exactPouch, firstIng.itemId, -1);

      expect(canCraftRecipe(shortPouch, recipe)).toBe(false);
      expect(applyCraftRecipe(shortPouch, recipe)).toBeNull();
      expect(sumTotalItems(shortPouch)).toBe(totalIngredientUnits - 1);
    }
  });

  test("3. Every economy item enforces integer Frost Coin buy > sell >= 1 before and after server snapshot sync (zero round-trip arbitrage)", () => {
    for (let i = 0; i < ECONOMY_ITEMS.length; i += 1) {
      const item = ECONOMY_ITEMS[i];
      const buy = getLiveItemBuyPrice(item.id);
      const sell = getLiveItemSellPrice(item.id);

      expect(Number.isInteger(buy)).toBe(true);
      expect(Number.isInteger(sell)).toBe(true);
      expect(sell).toBeGreaterThanOrEqual(1);
      expect(buy).toBeGreaterThan(sell);
    }

    // Out-of-order stale pricesVersion is ignored so old packets never overwrite newer prices
    applyServerEconomySnapshotPrices(
      [{ itemId: "pineLog", buy: 18, sell: 11, winterMultiplier: 1.5 }],
      250,
    );
    expect(getLiveItemBuyPrice("pineLog")).toBe(18);
    expect(getLiveItemSellPrice("pineLog")).toBe(11);

    applyServerEconomySnapshotPrices(
      [{ itemId: "pineLog", buy: 99, sell: 88, winterMultiplier: 1.0 }],
      249,
    );
    expect(getLiveItemBuyPrice("pineLog")).toBe(18);
    expect(getLiveItemSellPrice("pineLog")).toBe(11);

    applyServerEconomySnapshotPrices(
      [{ itemId: "pineLog", buy: 8, sell: 4, winterMultiplier: 1.0 }],
      251,
    );
  });

  test("4. Live raid preview uses 80% treasury conservation (zero attrition sink, zero per-building coin loot, NPC rivals lootless)", () => {
    const bp = buildLivePlayerRaidBlueprint({
      id: "town_2",
      name: "Frostholm",
      treasuryFc: 755,
    });

    expect(bp.lootableTreasuryFc).toBe(604);
    expect(bp.totalLootCoins).toBe(604);

    for (let i = 0; i < bp.buildings.length; i += 1) {
      expect(bp.buildings[i].lootCoins).toBe(0);
    }

    const battle = createRaidBattleState(bp, [{ unitKey: "ram", count: 2 }], "PLAYER");

    battle.stars = 2;
    battle.destructionPct = 60;
    const summary = computeRaidOutcomeSummary(battle);

    expect(summary.raiderTownTreasuryGainFc).toBe(604);
    expect(Object.keys(summary).sort()).toEqual([
      "authorityDelta",
      "destructionPct",
      "firewoodEarned",
      "fishEarned",
      "raiderTownTreasuryGainFc",
      "stars",
      "townId",
      "townName",
      "won",
    ]);
  });
});
