import type { GameIconKey } from '@/game/icon-atlas';
import type { ResourceNodeKey } from '@/game/resource-atlas';
import type { Season } from '@/game/types';
import {
  VALLEY_BLOCK_PX,
  VALLEY_BORDER_X,
  VALLEY_BORDER_Y,
} from '@/game/valley-zones';

/**
 * Anchored directly to our verified Quantitative Economy (config/economy-pricing.ts & config/anvil-economy-config.json):
 *   - Base Economic Unit U_0 = 120 FC / active hour (2.0 FC / min)
 *   - Starting Capital C_0   = 180 FC (verified 0% soft-lock at 5th-percentile Act I RNG)
 *   - NPC Ask (+20%) / NPC Bid (-28%), recursively clamped so multi-hop craft arbitrage = 0
 */
export const STARTING_CAPITAL_FC = 180;
export const BASE_LABOR_HOUR_FC = 120;

export type EconomyItemCategory =
  | 'seed'
  | 'raw'
  | 'ore'
  | 'intermediate'
  | 'food'
  | 'gear'
  | 'luxury';

export interface EconomyItemSpec {
  readonly id: GameIconKey;
  readonly name: string;
  readonly category: EconomyItemCategory;
  readonly tier: 1 | 2 | 3 | 4;
  readonly refPrice: number;
  readonly npcBuyPrice: number;
  readonly npcSellPrice: number;
  readonly winterMaxMult: number;
  readonly localSubsidyBound: boolean;
}

export interface CraftIngredient {
  readonly itemId: GameIconKey;
  readonly qty: number;
}

export interface CraftRecipeSpec {
  readonly id: string;
  readonly name: string;
  readonly outputItemId: GameIconKey;
  readonly outputQty: number;
  readonly stationLabel: string;
  readonly ingredients: readonly CraftIngredient[];
}

export interface PouchEntry {
  readonly itemId: GameIconKey;
  readonly qty: number;
}

export type CropKind =
  | 'turnip'
  | 'maize'
  | 'wheat'
  | 'potato'
  | 'pumpkin'
  | 'barley'
  | 'cabbage'
  | 'berry'
  | 'apple';

export interface CropDefinition {
  readonly kind: CropKind;
  readonly name: string;
  readonly seedItemId: GameIconKey;
  readonly harvestItemId: GameIconKey;
  readonly harvestQty: number;
  readonly growDurationMs: number;
  readonly winterHardy: boolean;
}

export interface ValleyPlantedCrop {
  readonly id: string;
  readonly tileX: number;
  readonly tileY: number;
  readonly cropKind: CropKind;
  readonly plantedAtMs: number;
  readonly matureAtMs: number;
}

export interface WorldResourceNode {
  readonly id: string;
  readonly spriteKey: ResourceNodeKey;
  readonly label: string;
  readonly x: number;
  readonly y: number;
  readonly drawSize: number;
  readonly kind: 'FISH_HOLE' | 'DEADFALL' | 'FORAGE' | 'ORCHARD';
  readonly respawnMs: number;
}

export interface GatherOutcome {
  readonly itemId: GameIconKey;
  readonly itemName: string;
  readonly qty: number;
  readonly bonusCoins: number;
}

/**
 * Verified zero-arbitrage item catalog synchronized with config/anvil-economy-config.json.
 */
export const ECONOMY_ITEMS: readonly EconomyItemSpec[] = [
  // Seeds
  { id: 'seedTurnip', name: 'Snow Turnip Seeds', category: 'seed', tier: 1, refPrice: 4, npcBuyPrice: 5, npcSellPrice: 2, winterMaxMult: 1.6, localSubsidyBound: false },
  { id: 'seedMaize', name: 'Maize Seeds', category: 'seed', tier: 1, refPrice: 3, npcBuyPrice: 4, npcSellPrice: 2, winterMaxMult: 1.4, localSubsidyBound: false },
  { id: 'seedWheat', name: 'Wheat Seeds', category: 'seed', tier: 1, refPrice: 3, npcBuyPrice: 4, npcSellPrice: 2, winterMaxMult: 1.4, localSubsidyBound: false },
  { id: 'seedPotato', name: 'Frost Potato Seeds', category: 'seed', tier: 1, refPrice: 4, npcBuyPrice: 5, npcSellPrice: 2, winterMaxMult: 1.5, localSubsidyBound: false },
  { id: 'seedPumpkin', name: 'Pumpkin Seeds', category: 'seed', tier: 1, refPrice: 5, npcBuyPrice: 6, npcSellPrice: 3, winterMaxMult: 1.5, localSubsidyBound: false },
  { id: 'seedBarley', name: 'Barley Seeds', category: 'seed', tier: 1, refPrice: 3.6, npcBuyPrice: 5, npcSellPrice: 2, winterMaxMult: 1.4, localSubsidyBound: false },
  { id: 'seedCabbage', name: 'Winter Cabbage Seeds', category: 'seed', tier: 1, refPrice: 4, npcBuyPrice: 5, npcSellPrice: 2, winterMaxMult: 1.55, localSubsidyBound: false },
  { id: 'seedBerryCutting', name: 'Berry Cuttings', category: 'seed', tier: 1, refPrice: 4, npcBuyPrice: 5, npcSellPrice: 2, winterMaxMult: 1.5, localSubsidyBound: false },
  { id: 'seedAppleSapling', name: 'Apple Orchard Sapling', category: 'seed', tier: 2, refPrice: 5.6, npcBuyPrice: 7, npcSellPrice: 4, winterMaxMult: 1.5, localSubsidyBound: false },
  { id: 'seedPinecone', name: 'Pinecone Seed', category: 'seed', tier: 1, refPrice: 3, npcBuyPrice: 4, npcSellPrice: 2, winterMaxMult: 1.3, localSubsidyBound: false },

  // Act I & Core Raw Goods
  { id: 'lakeTrout', name: 'Lake Trout', category: 'raw', tier: 1, refPrice: 7, npcBuyPrice: 9, npcSellPrice: 5, winterMaxMult: 1.65, localSubsidyBound: true },
  { id: 'frostCarp', name: 'Frost Carp', category: 'raw', tier: 2, refPrice: 18.9, npcBuyPrice: 23, npcSellPrice: 13, winterMaxMult: 1.85, localSubsidyBound: false },
  { id: 'glacierSalmon', name: 'Glacier Salmon', category: 'raw', tier: 2, refPrice: 20.6, npcBuyPrice: 25, npcSellPrice: 14, winterMaxMult: 1.9, localSubsidyBound: false },
  { id: 'pineLog', name: 'Pine Log', category: 'raw', tier: 1, refPrice: 6, npcBuyPrice: 8, npcSellPrice: 4, winterMaxMult: 1.75, localSubsidyBound: false },
  { id: 'oakLog', name: 'Hardwood Oak Log', category: 'raw', tier: 2, refPrice: 15.45, npcBuyPrice: 19, npcSellPrice: 11, winterMaxMult: 1.75, localSubsidyBound: false },
  { id: 'snowTurnip', name: 'Snow Turnip', category: 'raw', tier: 1, refPrice: 6.4, npcBuyPrice: 8, npcSellPrice: 4, winterMaxMult: 1.6, localSubsidyBound: true },
  { id: 'maizeCob', name: 'Maize Cob', category: 'raw', tier: 1, refPrice: 7, npcBuyPrice: 9, npcSellPrice: 5, winterMaxMult: 2.0, localSubsidyBound: false },
  { id: 'wheatSheaf', name: 'Wheat Sheaf', category: 'raw', tier: 1, refPrice: 7, npcBuyPrice: 9, npcSellPrice: 5, winterMaxMult: 2.0, localSubsidyBound: false },
  { id: 'barleySheaf', name: 'Barley Sheaf', category: 'raw', tier: 1, refPrice: 7.2, npcBuyPrice: 9, npcSellPrice: 5, winterMaxMult: 1.85, localSubsidyBound: false },
  { id: 'winterCabbage', name: 'Winter Cabbage', category: 'raw', tier: 1, refPrice: 8.0, npcBuyPrice: 10, npcSellPrice: 5, winterMaxMult: 1.7, localSubsidyBound: true },
  { id: 'frostPotato', name: 'Frost Potato', category: 'raw', tier: 1, refPrice: 7.6, npcBuyPrice: 10, npcSellPrice: 5, winterMaxMult: 1.8, localSubsidyBound: false },
  { id: 'alpinePumpkin', name: 'Alpine Pumpkin', category: 'raw', tier: 1, refPrice: 11, npcBuyPrice: 14, npcSellPrice: 7, winterMaxMult: 1.9, localSubsidyBound: false },
  { id: 'alpineApple', name: 'Alpine Apple', category: 'raw', tier: 1, refPrice: 7.2, npcBuyPrice: 9, npcSellPrice: 5, winterMaxMult: 1.7, localSubsidyBound: false },
  { id: 'forestMushroom', name: 'Forest Mushrooms', category: 'raw', tier: 1, refPrice: 6.4, npcBuyPrice: 8, npcSellPrice: 4, winterMaxMult: 1.55, localSubsidyBound: false },
  { id: 'frostMint', name: 'Frost Mint', category: 'raw', tier: 2, refPrice: 13.7, npcBuyPrice: 17, npcSellPrice: 9, winterMaxMult: 1.8, localSubsidyBound: false },
  { id: 'mountainBerries', name: 'Mountain Berries', category: 'raw', tier: 1, refPrice: 8, npcBuyPrice: 10, npcSellPrice: 5, winterMaxMult: 1.9, localSubsidyBound: false },
  { id: 'yakMilk', name: 'Yak Milk', category: 'raw', tier: 2, refPrice: 12.0, npcBuyPrice: 15, npcSellPrice: 8, winterMaxMult: 1.85, localSubsidyBound: false },
  { id: 'yakWool', name: 'Yak Wool', category: 'raw', tier: 2, refPrice: 13.74, npcBuyPrice: 17, npcSellPrice: 9, winterMaxMult: 1.9, localSubsidyBound: false },
  { id: 'snowHenEggs', name: 'Snow Hen Eggs', category: 'raw', tier: 1, refPrice: 6.8, npcBuyPrice: 9, npcSellPrice: 4, winterMaxMult: 1.75, localSubsidyBound: true },
  { id: 'rawYakMeat', name: 'Raw Yak Meat', category: 'raw', tier: 2, refPrice: 17.86, npcBuyPrice: 22, npcSellPrice: 12, winterMaxMult: 1.9, localSubsidyBound: false },
  { id: 'tannedLeather', name: 'Tanned Leather', category: 'raw', tier: 2, refPrice: 17.17, npcBuyPrice: 21, npcSellPrice: 12, winterMaxMult: 1.8, localSubsidyBound: false },
  { id: 'honeyJar', name: 'Wildflower Honey Jar', category: 'food', tier: 2, refPrice: 15.1, npcBuyPrice: 19, npcSellPrice: 10, winterMaxMult: 1.75, localSubsidyBound: false },
  { id: 'fertilizerBag', name: 'Milled Animal Feed', category: 'intermediate', tier: 1, refPrice: 9.0, npcBuyPrice: 11, npcSellPrice: 6, winterMaxMult: 1.6, localSubsidyBound: false },
  { id: 'forageBasket', name: 'Hatching Chick', category: 'raw', tier: 1, refPrice: 30.0, npcBuyPrice: 36, npcSellPrice: 21, winterMaxMult: 1.45, localSubsidyBound: false },
  { id: 'milkPail', name: 'Dairy Calf', category: 'raw', tier: 2, refPrice: 53.23, npcBuyPrice: 64, npcSellPrice: 38, winterMaxMult: 1.55, localSubsidyBound: false },
  { id: 'woolShears', name: 'Wool Lamb', category: 'raw', tier: 2, refPrice: 44.65, npcBuyPrice: 54, npcSellPrice: 32, winterMaxMult: 1.5, localSubsidyBound: false },
  { id: 'beeSmoker', name: 'Queen Bee Brood', category: 'raw', tier: 2, refPrice: 37.78, npcBuyPrice: 46, npcSellPrice: 27, winterMaxMult: 1.5, localSubsidyBound: false },

  // Mineable Ores, Diamonds & Crystals (L1 -> L4)
  { id: 'rawStone', name: 'Raw Stone', category: 'ore', tier: 1, refPrice: 3.6, npcBuyPrice: 5, npcSellPrice: 2, winterMaxMult: 1.4, localSubsidyBound: false },
  { id: 'coalChunk', name: 'Coal Chunk', category: 'ore', tier: 1, refPrice: 5.2, npcBuyPrice: 7, npcSellPrice: 3, winterMaxMult: 1.85, localSubsidyBound: false },
  { id: 'copperOre', name: 'Copper Ore', category: 'ore', tier: 1, refPrice: 7.6, npcBuyPrice: 10, npcSellPrice: 5, winterMaxMult: 1.6, localSubsidyBound: false },
  { id: 'ironOre', name: 'Iron Ore', category: 'ore', tier: 2, refPrice: 10.6, npcBuyPrice: 13, npcSellPrice: 7, winterMaxMult: 1.7, localSubsidyBound: false },
  { id: 'silverOre', name: 'Silver Ore', category: 'ore', tier: 3, refPrice: 14.6, npcBuyPrice: 18, npcSellPrice: 10, winterMaxMult: 1.7, localSubsidyBound: false },
  { id: 'goldOre', name: 'Gold Ore', category: 'ore', tier: 3, refPrice: 21.2, npcBuyPrice: 26, npcSellPrice: 15, winterMaxMult: 1.75, localSubsidyBound: false },
  { id: 'rawDiamond', name: 'Uncut Diamond', category: 'ore', tier: 4, refPrice: 30.7, npcBuyPrice: 37, npcSellPrice: 22, winterMaxMult: 1.75, localSubsidyBound: false },
  { id: 'iceCrystal', name: 'Glacier Crystal', category: 'ore', tier: 4, refPrice: 36.6, npcBuyPrice: 44, npcSellPrice: 26, winterMaxMult: 2.0, localSubsidyBound: false },
  { id: 'ancientRelic', name: 'Ancient Yeti Relic', category: 'luxury', tier: 4, refPrice: 56.0, npcBuyPrice: 68, npcSellPrice: 40, winterMaxMult: 1.5, localSubsidyBound: false },

  // Intermediates & Processed Goods
  { id: 'firewood', name: 'Split Firewood', category: 'intermediate', tier: 1, refPrice: 9.0, npcBuyPrice: 11, npcSellPrice: 6, winterMaxMult: 2.0, localSubsidyBound: true },
  { id: 'pinePlanks', name: 'Pine Planks', category: 'intermediate', tier: 1, refPrice: 16.4, npcBuyPrice: 20, npcSellPrice: 11, winterMaxMult: 1.75, localSubsidyBound: false },
  { id: 'flourSack', name: 'Fine Flour', category: 'intermediate', tier: 2, refPrice: 21.4, npcBuyPrice: 26, npcSellPrice: 15, winterMaxMult: 2.0, localSubsidyBound: false },
  { id: 'ironIngot', name: 'Iron Ingot', category: 'intermediate', tier: 2, refPrice: 36.1, npcBuyPrice: 44, npcSellPrice: 25, winterMaxMult: 1.75, localSubsidyBound: false },
  { id: 'goldIngot', name: 'Gold Ingot', category: 'intermediate', tier: 4, refPrice: 73.7, npcBuyPrice: 89, npcSellPrice: 53, winterMaxMult: 1.75, localSubsidyBound: false },
  { id: 'steelIngot', name: 'Tempered Steel Ingot', category: 'intermediate', tier: 3, refPrice: 98.72, npcBuyPrice: 119, npcSellPrice: 71, winterMaxMult: 1.85, localSubsidyBound: false },
  { id: 'ironNails', name: 'Box of Iron Nails', category: 'intermediate', tier: 2, refPrice: 41.74, npcBuyPrice: 51, npcSellPrice: 30, winterMaxMult: 1.7, localSubsidyBound: false },
  { id: 'woolCloth', name: 'Heavy Wool Cloth', category: 'intermediate', tier: 2, refPrice: 36.07, npcBuyPrice: 44, npcSellPrice: 25, winterMaxMult: 1.95, localSubsidyBound: false },

  // Foods & Consumables (Cheapest Act I survival = Fish Stew!)
  { id: 'churnedButter', name: 'Churned Yak Butter', category: 'food', tier: 2, refPrice: 30.2, npcBuyPrice: 37, npcSellPrice: 21, winterMaxMult: 1.85, localSubsidyBound: false },
  { id: 'fishStew', name: 'Hot Fish Stew', category: 'food', tier: 1, refPrice: 20.0, npcBuyPrice: 24, npcSellPrice: 14, winterMaxMult: 1.8, localSubsidyBound: true },
  { id: 'smokedFish', name: 'Smoked Glacier Fish', category: 'food', tier: 2, refPrice: 29.9, npcBuyPrice: 36, npcSellPrice: 21, winterMaxMult: 2.0, localSubsidyBound: false },
  { id: 'mushroomSoup', name: 'Mushroom Soup', category: 'food', tier: 1, refPrice: 22.0, npcBuyPrice: 27, npcSellPrice: 15, winterMaxMult: 1.75, localSubsidyBound: true },
  { id: 'artisanBread', name: 'Artisan Bread', category: 'food', tier: 2, refPrice: 37.9, npcBuyPrice: 46, npcSellPrice: 26, winterMaxMult: 2.0, localSubsidyBound: true },
  { id: 'goldenCornbread', name: 'Golden Cornbread', category: 'food', tier: 2, refPrice: 52.4, npcBuyPrice: 63, npcSellPrice: 37, winterMaxMult: 1.9, localSubsidyBound: true },
  { id: 'alpineCheese', name: 'Aged Alpine Cheese', category: 'food', tier: 2, refPrice: 32.6, npcBuyPrice: 40, npcSellPrice: 23, winterMaxMult: 1.9, localSubsidyBound: false },
  { id: 'curedMeat', name: 'Spiced Cured Meat', category: 'food', tier: 2, refPrice: 34.4, npcBuyPrice: 42, npcSellPrice: 24, winterMaxMult: 1.85, localSubsidyBound: false },
  { id: 'yakRoast', name: 'Hearth Yak Roast', category: 'food', tier: 3, refPrice: 47.6, npcBuyPrice: 58, npcSellPrice: 34, winterMaxMult: 1.95, localSubsidyBound: false },
  { id: 'berryPie', name: 'Warm Alpine Berry Pie', category: 'food', tier: 3, refPrice: 89.8, npcBuyPrice: 108, npcSellPrice: 64, winterMaxMult: 1.95, localSubsidyBound: false },
  { id: 'spicedAle', name: 'Barley Spiced Ale', category: 'food', tier: 2, refPrice: 47.1, npcBuyPrice: 57, npcSellPrice: 33, winterMaxMult: 1.85, localSubsidyBound: false },
  { id: 'warmthTea', name: 'Winter Warmth Tea', category: 'food', tier: 2, refPrice: 29.6, npcBuyPrice: 36, npcSellPrice: 21, winterMaxMult: 2.0, localSubsidyBound: true },
  { id: 'healingSalve', name: 'Healing Salve', category: 'food', tier: 3, refPrice: 38.3, npcBuyPrice: 46, npcSellPrice: 27, winterMaxMult: 1.85, localSubsidyBound: false },

  // Tools, Armor & Sovereign Luxury Gear (66/66 parity with server catalog)
  { id: 'toolRepairKit', name: 'Tool Repair Kit', category: 'gear', tier: 2, refPrice: 58.67, npcBuyPrice: 71, npcSellPrice: 42, winterMaxMult: 1.65, localSubsidyBound: false },
  { id: 'hatchet', name: 'Iron Battle Axe', category: 'gear', tier: 3, refPrice: 104.22, npcBuyPrice: 126, npcSellPrice: 75, winterMaxMult: 1.75, localSubsidyBound: false },
  { id: 'kiteShield', name: 'Alpine Kite Shield', category: 'gear', tier: 3, refPrice: 124.83, npcBuyPrice: 150, npcSellPrice: 89, winterMaxMult: 1.8, localSubsidyBound: false },
  { id: 'founderCoat', name: 'Heavy Winter Coat', category: 'gear', tier: 3, refPrice: 88.63, npcBuyPrice: 107, npcSellPrice: 63, winterMaxMult: 2.0, localSubsidyBound: false },
  { id: 'mayorCrown', name: 'Sovereign Yeti Crown', category: 'luxury', tier: 4, refPrice: 371.07, npcBuyPrice: 446, npcSellPrice: 267, winterMaxMult: 1.6, localSubsidyBound: false },
];

const ECONOMY_ITEMS_BY_ID: ReadonlyMap<GameIconKey, EconomyItemSpec> = new Map(
  ECONOMY_ITEMS.map((item) => [item.id, item] as const)
);

export function getEconomyItem(id: GameIconKey): EconomyItemSpec | null {
  return ECONOMY_ITEMS_BY_ID.get(id) ?? null;
}

export const CRAFT_RECIPES: readonly CraftRecipeSpec[] = [
  {
    id: 'craft_fish_stew',
    name: 'Hot Fish Stew',
    outputItemId: 'fishStew',
    outputQty: 1,
    stationLabel: 'Stew Cauldron (Act I)',
    ingredients: [
      { itemId: 'lakeTrout', qty: 1 },
      { itemId: 'firewood', qty: 1 },
    ],
  },
  {
    id: 'craft_firewood',
    name: 'Split Firewood',
    outputItemId: 'firewood',
    outputQty: 2,
    stationLabel: 'Sawmill Block',
    ingredients: [{ itemId: 'pineLog', qty: 1 }],
  },
  {
    id: 'craft_pine_planks',
    name: 'Pine Planks',
    outputItemId: 'pinePlanks',
    outputQty: 1,
    stationLabel: 'Sawmill',
    ingredients: [{ itemId: 'pineLog', qty: 2 }],
  },
  {
    id: 'craft_smoked_fish',
    name: 'Smoked Glacier Fish',
    outputItemId: 'smokedFish',
    outputQty: 1,
    stationLabel: 'Smokehouse',
    ingredients: [
      { itemId: 'lakeTrout', qty: 2 },
      { itemId: 'firewood', qty: 1 },
    ],
  },
  {
    id: 'craft_mushroom_soup',
    name: 'Mushroom Soup',
    outputItemId: 'mushroomSoup',
    outputQty: 1,
    stationLabel: 'Tavern Hearth',
    ingredients: [
      { itemId: 'forestMushroom', qty: 2 },
      { itemId: 'firewood', qty: 1 },
    ],
  },
  {
    id: 'craft_iron_ingot',
    name: 'Iron Ingot',
    outputItemId: 'ironIngot',
    outputQty: 1,
    stationLabel: 'Blast Furnace',
    ingredients: [
      { itemId: 'ironOre', qty: 2 },
      { itemId: 'coalChunk', qty: 1 },
    ],
  },
  {
    id: 'craft_gold_ingot',
    name: 'Gold Ingot',
    outputItemId: 'goldIngot',
    outputQty: 1,
    stationLabel: 'Blast Furnace',
    ingredients: [
      { itemId: 'goldOre', qty: 2 },
      { itemId: 'coalChunk', qty: 2 },
    ],
  },
  {
    id: 'craft_flour',
    name: 'Fine Flour',
    outputItemId: 'flourSack',
    outputQty: 1,
    stationLabel: 'Windmill',
    ingredients: [{ itemId: 'wheatSheaf', qty: 2 }],
  },
  {
    id: 'craft_animal_feed',
    name: 'Milled Animal Feed',
    outputItemId: 'fertilizerBag',
    outputQty: 2,
    stationLabel: 'Windmill / Ranch',
    ingredients: [{ itemId: 'maizeCob', qty: 2 }],
  },
  {
    id: 'craft_bread',
    name: 'Artisan Bread',
    outputItemId: 'artisanBread',
    outputQty: 1,
    stationLabel: 'Cozy Bakery',
    ingredients: [
      { itemId: 'flourSack', qty: 1 },
      { itemId: 'firewood', qty: 1 },
    ],
  },
  {
    id: 'craft_warmth_tea',
    name: 'Winter Warmth Tea',
    outputItemId: 'warmthTea',
    outputQty: 1,
    stationLabel: 'Apothecary',
    ingredients: [
      { itemId: 'frostMint', qty: 1 },
      { itemId: 'firewood', qty: 1 },
    ],
  },
  {
    id: 'craft_butter',
    name: 'Churned Yak Butter',
    outputItemId: 'churnedButter',
    outputQty: 1,
    stationLabel: 'Cheese Cellar',
    ingredients: [{ itemId: 'yakMilk', qty: 2 }],
  },
  {
    id: 'craft_cheese',
    name: 'Aged Alpine Cheese',
    outputItemId: 'alpineCheese',
    outputQty: 1,
    stationLabel: 'Cheese Cellar',
    ingredients: [{ itemId: 'yakMilk', qty: 2 }],
  },
  {
    id: 'craft_cornbread',
    name: 'Golden Cornbread',
    outputItemId: 'goldenCornbread',
    outputQty: 1,
    stationLabel: 'Cozy Bakery',
    ingredients: [
      { itemId: 'maizeCob', qty: 1 },
      { itemId: 'flourSack', qty: 1 },
      { itemId: 'snowHenEggs', qty: 1 },
      { itemId: 'firewood', qty: 1 },
    ],
  },
  {
    id: 'craft_cured_meat',
    name: 'Spiced Cured Meat',
    outputItemId: 'curedMeat',
    outputQty: 1,
    stationLabel: 'Smokehouse',
    ingredients: [
      { itemId: 'rawYakMeat', qty: 1 },
      { itemId: 'firewood', qty: 1 },
    ],
  },
  {
    id: 'craft_yak_roast',
    name: 'Hearth Yak Roast',
    outputItemId: 'yakRoast',
    outputQty: 1,
    stationLabel: 'Tavern Hearth',
    ingredients: [
      { itemId: 'rawYakMeat', qty: 1 },
      { itemId: 'frostPotato', qty: 1 },
      { itemId: 'firewood', qty: 1 },
    ],
  },
  {
    id: 'craft_berry_pie',
    name: 'Warm Alpine Berry Pie',
    outputItemId: 'berryPie',
    outputQty: 1,
    stationLabel: 'Cozy Bakery',
    ingredients: [
      { itemId: 'mountainBerries', qty: 2 },
      { itemId: 'flourSack', qty: 1 },
      { itemId: 'churnedButter', qty: 1 },
      { itemId: 'firewood', qty: 1 },
    ],
  },
  {
    id: 'craft_spiced_ale',
    name: 'Barley Spiced Ale',
    outputItemId: 'spicedAle',
    outputQty: 1,
    stationLabel: 'Tavern Hearth',
    ingredients: [
      { itemId: 'barleySheaf', qty: 2 },
      { itemId: 'honeyJar', qty: 1 },
      { itemId: 'firewood', qty: 1 },
    ],
  },
  {
    id: 'craft_healing_salve',
    name: 'Healing Salve',
    outputItemId: 'healingSalve',
    outputQty: 1,
    stationLabel: 'Town Hospital',
    ingredients: [
      { itemId: 'frostMint', qty: 1 },
      { itemId: 'forestMushroom', qty: 2 },
    ],
  },
  {
    id: 'craft_steel_ingot',
    name: 'Tempered Steel Ingot',
    outputItemId: 'steelIngot',
    outputQty: 1,
    stationLabel: 'Blast Furnace',
    ingredients: [
      { itemId: 'ironIngot', qty: 2 },
      { itemId: 'coalChunk', qty: 2 },
    ],
  },
  {
    id: 'craft_iron_nails',
    name: 'Box of Iron Nails',
    outputItemId: 'ironNails',
    outputQty: 1,
    stationLabel: 'Anvil Forge',
    ingredients: [{ itemId: 'ironIngot', qty: 1 }],
  },
  {
    id: 'craft_wool_cloth',
    name: 'Heavy Wool Cloth',
    outputItemId: 'woolCloth',
    outputQty: 1,
    stationLabel: 'Village Loom',
    ingredients: [{ itemId: 'yakWool', qty: 2 }],
  },
  {
    id: 'craft_repair_kit',
    name: 'Tool Repair Kit',
    outputItemId: 'toolRepairKit',
    outputQty: 1,
    stationLabel: 'Anvil Forge',
    ingredients: [
      { itemId: 'ironIngot', qty: 1 },
      { itemId: 'pinePlanks', qty: 1 },
    ],
  },
  {
    id: 'craft_iron_axe',
    name: 'Iron Battle Axe',
    outputItemId: 'hatchet',
    outputQty: 1,
    stationLabel: 'Anvil Forge',
    ingredients: [
      { itemId: 'ironIngot', qty: 2 },
      { itemId: 'pinePlanks', qty: 1 },
    ],
  },
  {
    id: 'craft_kite_shield',
    name: 'Alpine Kite Shield',
    outputItemId: 'kiteShield',
    outputQty: 1,
    stationLabel: 'Anvil Forge',
    ingredients: [
      { itemId: 'ironIngot', qty: 2 },
      { itemId: 'woolCloth', qty: 1 },
    ],
  },
  {
    id: 'craft_winter_coat',
    name: 'Heavy Winter Coat',
    outputItemId: 'founderCoat',
    outputQty: 1,
    stationLabel: 'Village Loom',
    ingredients: [{ itemId: 'woolCloth', qty: 2 }],
  },
  {
    id: 'craft_yeti_crown',
    name: 'Sovereign Yeti Crown',
    outputItemId: 'mayorCrown',
    outputQty: 1,
    stationLabel: 'Royal Forge',
    ingredients: [
      { itemId: 'goldIngot', qty: 3 },
      { itemId: 'rawDiamond', qty: 2 },
      { itemId: 'iceCrystal', qty: 1 },
    ],
  },
];

export const CROP_DEFINITIONS: Record<CropKind, CropDefinition> = {
  turnip: {
    kind: 'turnip',
    name: 'Snow Turnip',
    seedItemId: 'seedTurnip',
    harvestItemId: 'snowTurnip',
    harvestQty: 2,
    growDurationMs: 28_000,
    winterHardy: true,
  },
  maize: {
    kind: 'maize',
    name: 'Maize',
    seedItemId: 'seedMaize',
    harvestItemId: 'maizeCob',
    harvestQty: 2,
    growDurationMs: 32_000,
    winterHardy: false,
  },
  wheat: {
    kind: 'wheat',
    name: 'Wheat',
    seedItemId: 'seedWheat',
    harvestItemId: 'wheatSheaf',
    harvestQty: 2,
    growDurationMs: 30_000,
    winterHardy: false,
  },
  potato: {
    kind: 'potato',
    name: 'Frost Potato',
    seedItemId: 'seedPotato',
    harvestItemId: 'frostPotato',
    harvestQty: 2,
    growDurationMs: 30_000,
    winterHardy: false,
  },
  pumpkin: {
    kind: 'pumpkin',
    name: 'Alpine Pumpkin',
    seedItemId: 'seedPumpkin',
    harvestItemId: 'alpinePumpkin',
    harvestQty: 1,
    growDurationMs: 40_000,
    winterHardy: false,
  },
  barley: {
    kind: 'barley',
    name: 'Barley',
    seedItemId: 'seedBarley',
    harvestItemId: 'barleySheaf',
    harvestQty: 2,
    growDurationMs: 30_000,
    winterHardy: false,
  },
  cabbage: {
    kind: 'cabbage',
    name: 'Winter Cabbage',
    seedItemId: 'seedCabbage',
    harvestItemId: 'winterCabbage',
    harvestQty: 2,
    growDurationMs: 29_000,
    winterHardy: true,
  },
  berry: {
    kind: 'berry',
    name: 'Mountain Berries',
    seedItemId: 'seedBerryCutting',
    harvestItemId: 'mountainBerries',
    harvestQty: 2,
    growDurationMs: 34_000,
    winterHardy: true,
  },
  apple: {
    kind: 'apple',
    name: 'Alpine Apple',
    seedItemId: 'seedAppleSapling',
    harvestItemId: 'alpineApple',
    harvestQty: 2,
    growDurationMs: 38_000,
    winterHardy: false,
  },
};

export const INITIAL_POUCH_ENTRIES: readonly PouchEntry[] = [
  { itemId: 'lakeTrout', qty: 3 },
  { itemId: 'fishStew', qty: 2 },
  { itemId: 'firewood', qty: 5 },
  { itemId: 'pineLog', qty: 4 },
  { itemId: 'seedTurnip', qty: 4 },
  { itemId: 'seedPinecone', qty: 4 },
];

export function getPouchQty(
  entries: readonly PouchEntry[],
  itemId: GameIconKey
): number {
  for (let i = 0; i < entries.length; i += 1) {
    if (entries[i].itemId === itemId) {
      return entries[i].qty;
    }
  }

  return 0;
}

export function adjustPouchItem(
  entries: readonly PouchEntry[],
  itemId: GameIconKey,
  delta: number
): PouchEntry[] {
  const next: PouchEntry[] = [];
  let found = false;

  for (let i = 0; i < entries.length; i += 1) {
    const entry = entries[i];

    if (entry.itemId === itemId) {
      found = true;
      const updated = Math.max(0, entry.qty + delta);

      if (updated > 0) {
        next.push({ itemId, qty: updated });
      }
    } else if (entry.qty > 0) {
      next.push(entry);
    }
  }

  if (!found && delta > 0) {
    next.push({ itemId, qty: delta });
  }

  return next;
}

export function canCraftRecipe(
  entries: readonly PouchEntry[],
  recipe: CraftRecipeSpec
): boolean {
  for (let i = 0; i < recipe.ingredients.length; i += 1) {
    const ing = recipe.ingredients[i];

    if (getPouchQty(entries, ing.itemId) < ing.qty) {
      return false;
    }
  }

  return true;
}

export function applyCraftRecipe(
  entries: readonly PouchEntry[],
  recipe: CraftRecipeSpec
): PouchEntry[] | null {
  if (!canCraftRecipe(entries, recipe)) {
    return null;
  }

  let next = [...entries];

  for (let i = 0; i < recipe.ingredients.length; i += 1) {
    const ing = recipe.ingredients[i];

    next = adjustPouchItem(next, ing.itemId, -ing.qty);
  }

  return adjustPouchItem(next, recipe.outputItemId, recipe.outputQty);
}

export function getCropGrowthProgress(
  crop: ValleyPlantedCrop,
  nowMs: number
): number {
  const span = Math.max(1, crop.matureAtMs - crop.plantedAtMs);

  return Math.max(0, Math.min(1, (nowMs - crop.plantedAtMs) / span));
}

export function resolveCropSpriteKey(
  crop: ValleyPlantedCrop,
  season: Season,
  nowMs: number
): ResourceNodeKey {
  const def = CROP_DEFINITIONS[crop.cropKind];

  if (season === 'WINTER' && !def.winterHardy) {
    return 'cropWithered';
  }

  const progress = getCropGrowthProgress(crop, nowMs);

  if (progress < 0.18) {
    return 'cropSeedMound';
  }

  if (crop.cropKind === 'turnip') {
    if (progress < 0.55) {
      return 'turnipStage1';
    }

    if (progress < 1) {
      return 'turnipStage2';
    }

    return 'cropSnowTurnip';
  }

  if (crop.cropKind === 'maize') {
    if (progress < 0.55) {
      return 'maizeStage1';
    }

    if (progress < 1) {
      return 'maizeStage2';
    }

    return 'maizeStage3';
  }

  if (crop.cropKind === 'wheat') {
    if (progress < 0.55) {
      return 'wheatStage1';
    }

    if (progress < 1) {
      return 'wheatStage2';
    }

    return 'wheatStage3';
  }

  if (crop.cropKind === 'potato') {
    if (progress < 0.55) {
      return 'potatoStage1';
    }

    if (progress < 1) {
      return 'potatoStage2';
    }

    return 'potatoStage3';
  }

  if (crop.cropKind === 'barley') {
    if (progress < 0.55) {
      return 'barleyStage1';
    }

    if (progress < 1) {
      return 'barleyStage2';
    }

    return 'barleyStage3';
  }

  if (crop.cropKind === 'cabbage') {
    if (progress < 0.55) {
      return 'cabbageStage1';
    }

    if (progress < 1) {
      return 'cabbageStage2';
    }

    return 'cropWinterCabbage';
  }

  if (crop.cropKind === 'berry') {
    if (progress < 0.55) {
      return 'berryStage1';
    }

    if (progress < 1) {
      return 'berryStage2';
    }

    return season === 'SUMMER' ? 'nodeBerryBushSummer' : 'nodeBerryBush';
  }

  if (crop.cropKind === 'apple') {
    if (progress < 0.55) {
      return 'appleStage1';
    }

    if (progress < 1) {
      return 'appleStage2';
    }

    return 'treeAppleOrchard';
  }

  if (progress < 0.55) {
    return 'pumpkinStage1';
  }

  if (progress < 1) {
    return 'pumpkinStage2';
  }

  return 'pumpkinStage3';
}

export interface MobileFoodNutritionSpec {
  readonly itemId: GameIconKey;
  readonly hungerRestore: number;
  readonly hpRestore: number;
  readonly isRaw: boolean;
}

export const MOBILE_EDIBLE_FOODS: readonly MobileFoodNutritionSpec[] = [
  { itemId: 'snowTurnip', hungerRestore: 14, hpRestore: 4, isRaw: true },
  { itemId: 'maizeCob', hungerRestore: 14, hpRestore: 3, isRaw: true },
  { itemId: 'wheatSheaf', hungerRestore: 8, hpRestore: 0, isRaw: true },
  { itemId: 'frostPotato', hungerRestore: 15, hpRestore: 4, isRaw: true },
  { itemId: 'barleySheaf', hungerRestore: 9, hpRestore: 0, isRaw: true },
  { itemId: 'winterCabbage', hungerRestore: 16, hpRestore: 5, isRaw: true },
  { itemId: 'alpinePumpkin', hungerRestore: 20, hpRestore: 6, isRaw: true },
  { itemId: 'alpineApple', hungerRestore: 18, hpRestore: 8, isRaw: true },
  { itemId: 'mountainBerries', hungerRestore: 14, hpRestore: 6, isRaw: true },
  { itemId: 'forestMushroom', hungerRestore: 12, hpRestore: 3, isRaw: true },
  { itemId: 'frostMint', hungerRestore: 6, hpRestore: 5, isRaw: true },
  { itemId: 'lakeTrout', hungerRestore: 16, hpRestore: 2, isRaw: true },
  { itemId: 'frostCarp', hungerRestore: 18, hpRestore: 2, isRaw: true },
  { itemId: 'glacierSalmon', hungerRestore: 22, hpRestore: 4, isRaw: true },
  { itemId: 'snowHenEggs', hungerRestore: 16, hpRestore: 4, isRaw: true },
  { itemId: 'yakMilk', hungerRestore: 18, hpRestore: 6, isRaw: true },
  { itemId: 'rawYakMeat', hungerRestore: 14, hpRestore: 0, isRaw: true },
  { itemId: 'honeyJar', hungerRestore: 22, hpRestore: 12, isRaw: true },
  { itemId: 'churnedButter', hungerRestore: 24, hpRestore: 8, isRaw: false },
  { itemId: 'alpineCheese', hungerRestore: 38, hpRestore: 14, isRaw: false },
  { itemId: 'curedMeat', hungerRestore: 44, hpRestore: 16, isRaw: false },
  { itemId: 'fishStew', hungerRestore: 42, hpRestore: 18, isRaw: false },
  { itemId: 'mushroomSoup', hungerRestore: 38, hpRestore: 16, isRaw: false },
  { itemId: 'smokedFish', hungerRestore: 52, hpRestore: 22, isRaw: false },
  { itemId: 'artisanBread', hungerRestore: 48, hpRestore: 18, isRaw: false },
  { itemId: 'goldenCornbread', hungerRestore: 56, hpRestore: 22, isRaw: false },
  { itemId: 'yakRoast', hungerRestore: 75, hpRestore: 34, isRaw: false },
  { itemId: 'berryPie', hungerRestore: 70, hpRestore: 38, isRaw: false },
  { itemId: 'spicedAle', hungerRestore: 28, hpRestore: 18, isRaw: false },
  { itemId: 'warmthTea', hungerRestore: 24, hpRestore: 20, isRaw: false },
  { itemId: 'healingSalve', hungerRestore: 0, hpRestore: 55, isRaw: false },
];

const MOBILE_EDIBLE_BY_ID: ReadonlyMap<GameIconKey, MobileFoodNutritionSpec> =
  new Map(MOBILE_EDIBLE_FOODS.map((f) => [f.itemId, f] as const));

export function getMobileFoodNutrition(
  itemId: GameIconKey
): MobileFoodNutritionSpec | null {
  return MOBILE_EDIBLE_BY_ID.get(itemId) ?? null;
}

function bx(blockX: number): number {
  return VALLEY_BORDER_X + (blockX + 0.5) * VALLEY_BLOCK_PX;
}

function by(blockY: number): number {
  return VALLEY_BORDER_Y + (blockY + 0.5) * VALLEY_BLOCK_PX;
}

/**
 * Interactive world harvestable nodes placed naturally around the Lake and Forest
 * so Act I players can Fish, Chop Deadfall, and Forage Mushrooms/Frost Mint/Berries.
 * All ore mining happens inside Echo Cave time-based expeditions at the Minehead.
 */
export const VALLEY_WORLD_NODES: readonly WorldResourceNode[] = [
  // Act I Ice-Fishing Hole right on the Fishing Lake
  {
    id: 'world_ice_hole_1',
    spriteKey: 'nodeIceHole',
    label: 'Ice-Fishing Hole',
    x: bx(27.85),
    y: by(48.12),
    drawSize: 112,
    kind: 'FISH_HOLE',
    respawnMs: 8_000,
  },
  // Act I Fallen Pine Deadfall Logs near West Sawmill Woods
  {
    id: 'world_deadfall_1',
    spriteKey: 'nodePineDeadfall',
    label: 'Pine Deadfall Logs',
    x: bx(24.3),
    y: by(48.4),
    drawSize: 108,
    kind: 'DEADFALL',
    respawnMs: 10_000,
  },
  {
    id: 'world_deadfall_2',
    spriteKey: 'nodePineDeadfall',
    label: 'Pine Deadfall Logs',
    x: bx(24.3),
    y: by(49.7),
    drawSize: 108,
    kind: 'DEADFALL',
    respawnMs: 10_000,
  },
  // Forest Foraging: Mushrooms, Frost Mint & Wild Berry Bush
  {
    id: 'world_mushrooms_1',
    spriteKey: 'nodeMushrooms',
    label: 'Forest Mushrooms',
    x: bx(24.35),
    y: by(51.1),
    drawSize: 94,
    kind: 'FORAGE',
    respawnMs: 12_000,
  },
  {
    id: 'world_frost_mint_1',
    spriteKey: 'nodeFrostMint',
    label: 'Frost Mint Patch',
    x: bx(26.15),
    y: by(46.25),
    drawSize: 94,
    kind: 'FORAGE',
    respawnMs: 14_000,
  },
  {
    id: 'world_berry_bush_1',
    spriteKey: 'nodeBerryBush',
    label: 'Wild Berry Bush',
    x: bx(30.45),
    y: by(48.95),
    drawSize: 98,
    kind: 'FORAGE',
    respawnMs: 14_000,
  },
  {
    id: 'world_apple_orchard_1',
    spriteKey: 'treeAppleOrchard',
    label: 'Alpine Apple Orchard',
    x: bx(30.85),
    y: by(51.45),
    drawSize: 124,
    kind: 'ORCHARD',
    respawnMs: 16_000,
  },
];

export interface ServerItemPriceOverride {
  readonly buy: number;
  readonly sell: number;
  readonly winterMultiplier: number;
}

const serverEconomyPricesByItem = new Map<GameIconKey, ServerItemPriceOverride>();
let serverEconomyPricesVersion = 0;

export function applyServerEconomySnapshotPrices(
  entries: readonly {
    readonly itemId: GameIconKey;
    readonly buy: number;
    readonly sell: number;
    readonly winterMultiplier: number;
  }[],
  pricesVersion: number
): void {
  if (pricesVersion < serverEconomyPricesVersion) {
    return;
  }

  serverEconomyPricesVersion = pricesVersion;
  serverEconomyPricesByItem.clear();

  for (let i = 0; i < entries.length; i += 1) {
    const entry = entries[i];

    serverEconomyPricesByItem.set(entry.itemId, {
      buy: entry.buy,
      sell: entry.sell,
      winterMultiplier: entry.winterMultiplier,
    });
  }
}

export function getServerSyncedItemPrice(
  itemId: GameIconKey
): ServerItemPriceOverride | null {
  return serverEconomyPricesByItem.get(itemId) ?? null;
}

/**
 * Live dynamic curve cost price (buy/ask) synced from the server's `ECONOMY_SNAPSHOT`.
 * Before the first snapshot arrives, derives the target-stock curve baseline from `refPrice`.
 */
export function getLiveItemBuyPrice(itemId: GameIconKey): number {
  const synced = serverEconomyPricesByItem.get(itemId);

  if (synced !== undefined) {
    return synced.buy;
  }

  const spec = getEconomyItem(itemId);

  if (spec === null) {
    return 2;
  }

  return Math.max(2, Math.ceil(spec.refPrice * 1.15));
}

/**
 * Live dynamic curve sell price (bid) synced from the server's `ECONOMY_SNAPSHOT`.
 * Before the first snapshot arrives, derives the target-stock curve baseline from `refPrice`.
 */
export function getLiveItemSellPrice(itemId: GameIconKey): number {
  const synced = serverEconomyPricesByItem.get(itemId);

  if (synced !== undefined) {
    return synced.sell;
  }

  const spec = getEconomyItem(itemId);

  if (spec === null) {
    return 1;
  }

  const ask = Math.max(2, Math.ceil(spec.refPrice * 1.15));

  return Math.max(1, Math.min(ask - 1, Math.floor(spec.refPrice * 0.85)));
}
