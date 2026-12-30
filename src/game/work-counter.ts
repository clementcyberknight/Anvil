import type { GameIconKey } from '@/game/icon-atlas';
import type { TownVillagerProfile } from '@/game/town-villagers';
import {
  VILLAGER_ROLE_ROW,
  type VillagerRoleKey,
} from '@/game/villager-atlas';

export type StationBackdropKey =
  | 'bakery'
  | 'forge'
  | 'mill'
  | 'apothecary'
  | 'civic'
  | 'timber'
  | 'builder'
  | 'greenhouse'
  | 'ranch'
  | 'fishing'
  | 'bank'
  | 'guard'
  | 'mine';

export interface WorkCounterRecipe {
  readonly id: string;
  readonly slotIcons: readonly [GameIconKey, GameIconKey];
  readonly outputIcon: GameIconKey;
  readonly craftMs: number;
}

export interface WorkCounterStationSpec {
  readonly role: VillagerRoleKey;
  readonly title: string;
  readonly backdrop: StationBackdropKey;
  readonly usesShopStockpile: boolean;
  readonly paletteIcons: readonly GameIconKey[];
  readonly recipes: readonly WorkCounterRecipe[];
}

export interface WorkCounterTicket {
  readonly ticketId: string;
  readonly customerNpcId: string;
  readonly customerName: string;
  readonly customerRoleRow: number;
  readonly recipe: WorkCounterRecipe;
  readonly createdAtMs: number;
  readonly expiresAtMs: number;
  readonly baseTipFc: number;
}

export const WORK_COUNTER_TICKET_DURATION_MS = 45_000;

export const WORK_COUNTER_STATIONS: Readonly<
  Partial<Record<VillagerRoleKey, WorkCounterStationSpec>>
> = {
  baker: {
    role: 'baker',
    title: 'Bakery Oven Counter',
    backdrop: 'bakery',
    usesShopStockpile: true,
    paletteIcons: [
      'flourSack',
      'firewood',
      'snowHenEggs',
      'mountainBerries',
      'rawYakMeat',
      'lakeTrout',
    ],
    recipes: [
      {
        id: 'bake_bread',
        slotIcons: ['flourSack', 'firewood'],
        outputIcon: 'artisanBread',
        craftMs: 900,
      },
      {
        id: 'bake_cornbread',
        slotIcons: ['flourSack', 'snowHenEggs'],
        outputIcon: 'goldenCornbread',
        craftMs: 1_000,
      },
      {
        id: 'bake_pie',
        slotIcons: ['flourSack', 'mountainBerries'],
        outputIcon: 'berryPie',
        craftMs: 1_100,
      },
      {
        id: 'bake_roast',
        slotIcons: ['rawYakMeat', 'firewood'],
        outputIcon: 'yakRoast',
        craftMs: 1_100,
      },
      {
        id: 'bake_stew',
        slotIcons: ['lakeTrout', 'firewood'],
        outputIcon: 'fishStew',
        craftMs: 850,
      },
    ],
  },
  blacksmith: {
    role: 'blacksmith',
    title: 'Anvil Forge Counter',
    backdrop: 'forge',
    usesShopStockpile: true,
    paletteIcons: ['ironOre', 'coalChunk', 'ironIngot', 'pinePlanks', 'goldOre'],
    recipes: [
      {
        id: 'forge_ingot',
        slotIcons: ['ironOre', 'coalChunk'],
        outputIcon: 'ironIngot',
        craftMs: 1_000,
      },
      {
        id: 'forge_nails',
        slotIcons: ['ironIngot', 'coalChunk'],
        outputIcon: 'ironNails',
        craftMs: 900,
      },
      {
        id: 'forge_repair',
        slotIcons: ['ironIngot', 'pinePlanks'],
        outputIcon: 'toolRepairKit',
        craftMs: 950,
      },
      {
        id: 'forge_gold',
        slotIcons: ['goldOre', 'coalChunk'],
        outputIcon: 'goldIngot',
        craftMs: 1_100,
      },
    ],
  },
  miller: {
    role: 'miller',
    title: 'Grain Mill Bench',
    backdrop: 'mill',
    usesShopStockpile: true,
    paletteIcons: ['wheatSheaf', 'maizeCob', 'barleySheaf'],
    recipes: [
      {
        id: 'mill_flour',
        slotIcons: ['wheatSheaf', 'wheatSheaf'],
        outputIcon: 'flourSack',
        craftMs: 850,
      },
      {
        id: 'mill_feed',
        slotIcons: ['maizeCob', 'maizeCob'],
        outputIcon: 'fertilizerBag',
        craftMs: 850,
      },
      {
        id: 'mill_mix',
        slotIcons: ['wheatSheaf', 'barleySheaf'],
        outputIcon: 'flourSack',
        craftMs: 850,
      },
    ],
  },
  lumberjack: {
    role: 'lumberjack',
    title: 'Timber Saw Bench',
    backdrop: 'timber',
    usesShopStockpile: true,
    paletteIcons: ['pineLog', 'oakLog', 'firewood'],
    recipes: [
      {
        id: 'saw_firewood',
        slotIcons: ['pineLog', 'pineLog'],
        outputIcon: 'pinePlanks',
        craftMs: 850,
      },
      {
        id: 'split_logs',
        slotIcons: ['pineLog', 'firewood'],
        outputIcon: 'firewood',
        craftMs: 750,
      },
      {
        id: 'saw_oak',
        slotIcons: ['oakLog', 'pineLog'],
        outputIcon: 'pinePlanks',
        craftMs: 950,
      },
    ],
  },
  builder: {
    role: 'builder',
    title: 'Builder Framing Bench',
    backdrop: 'builder',
    usesShopStockpile: true,
    paletteIcons: ['pinePlanks', 'ironNails', 'rawStone'],
    recipes: [
      {
        id: 'frame_wall',
        slotIcons: ['pinePlanks', 'ironNails'],
        outputIcon: 'pinePlanks',
        craftMs: 950,
      },
      {
        id: 'frame_foundation',
        slotIcons: ['rawStone', 'pinePlanks'],
        outputIcon: 'toolRepairKit',
        craftMs: 950,
      },
    ],
  },
  doctor: {
    role: 'doctor',
    title: 'Clinic Apothecary Bench',
    backdrop: 'apothecary',
    usesShopStockpile: false,
    paletteIcons: ['frostMint', 'forestMushroom', 'honeyJar', 'mountainBerries'],
    recipes: [
      {
        id: 'brew_salve',
        slotIcons: ['frostMint', 'forestMushroom'],
        outputIcon: 'healingSalve',
        craftMs: 900,
      },
      {
        id: 'brew_tonic',
        slotIcons: ['frostMint', 'honeyJar'],
        outputIcon: 'warmthTea',
        craftMs: 850,
      },
    ],
  },
  apothecary: {
    role: 'apothecary',
    title: 'Herbal Apothecary Bench',
    backdrop: 'apothecary',
    usesShopStockpile: false,
    paletteIcons: ['frostMint', 'forestMushroom', 'honeyJar'],
    recipes: [
      {
        id: 'herb_salve',
        slotIcons: ['frostMint', 'forestMushroom'],
        outputIcon: 'healingSalve',
        craftMs: 900,
      },
      {
        id: 'herb_tea',
        slotIcons: ['frostMint', 'honeyJar'],
        outputIcon: 'warmthTea',
        craftMs: 850,
      },
    ],
  },
  farmer: {
    role: 'farmer',
    title: 'Greenhouse Packing Table',
    backdrop: 'greenhouse',
    usesShopStockpile: false,
    paletteIcons: ['wheatSheaf', 'maizeCob', 'snowTurnip', 'frostPotato'],
    recipes: [
      {
        id: 'pack_grain',
        slotIcons: ['wheatSheaf', 'maizeCob'],
        outputIcon: 'wheatSheaf',
        craftMs: 800,
      },
      {
        id: 'pack_roots',
        slotIcons: ['snowTurnip', 'frostPotato'],
        outputIcon: 'snowTurnip',
        craftMs: 800,
      },
    ],
  },
  rancher: {
    role: 'rancher',
    title: 'Homestead Dairy & Barn Counter',
    backdrop: 'ranch',
    usesShopStockpile: false,
    paletteIcons: ['yakMilk', 'snowHenEggs', 'honeyJar', 'yakWool'],
    recipes: [
      {
        id: 'churn_butter_counter',
        slotIcons: ['yakMilk', 'yakMilk'],
        outputIcon: 'churnedButter',
        craftMs: 900,
      },
      {
        id: 'pack_eggs_honey',
        slotIcons: ['snowHenEggs', 'honeyJar'],
        outputIcon: 'alpineCheese',
        craftMs: 900,
      },
      {
        id: 'weave_wool',
        slotIcons: ['yakWool', 'yakWool'],
        outputIcon: 'woolCloth',
        craftMs: 950,
      },
    ],
  },
  miner: {
    role: 'miner',
    title: 'Minehead Ore Sorting Table',
    backdrop: 'mine',
    usesShopStockpile: false,
    paletteIcons: ['ironOre', 'coalChunk', 'rawStone', 'copperOre'],
    recipes: [
      {
        id: 'sort_iron_coal',
        slotIcons: ['ironOre', 'coalChunk'],
        outputIcon: 'ironOre',
        craftMs: 800,
      },
      {
        id: 'sort_copper_stone',
        slotIcons: ['copperOre', 'rawStone'],
        outputIcon: 'copperOre',
        craftMs: 800,
      },
    ],
  },
  angler: {
    role: 'angler',
    title: 'Lakeside Fish Cleaning Counter',
    backdrop: 'fishing',
    usesShopStockpile: false,
    paletteIcons: ['lakeTrout', 'frostCarp', 'glacierSalmon', 'firewood'],
    recipes: [
      {
        id: 'smoke_trout',
        slotIcons: ['lakeTrout', 'firewood'],
        outputIcon: 'smokedFish',
        craftMs: 850,
      },
      {
        id: 'fillet_catch',
        slotIcons: ['lakeTrout', 'frostCarp'],
        outputIcon: 'lakeTrout',
        craftMs: 800,
      },
    ],
  },
  banker: {
    role: 'banker',
    title: 'Valley Bank Teller Window',
    backdrop: 'bank',
    usesShopStockpile: false,
    paletteIcons: ['frostCoin', 'goldIngot'],
    recipes: [
      {
        id: 'underwrite_loan',
        slotIcons: ['frostCoin', 'frostCoin'],
        outputIcon: 'frostCoin',
        craftMs: 750,
      },
    ],
  },
  police: {
    role: 'police',
    title: 'Precinct Dispatch Desk',
    backdrop: 'guard',
    usesShopStockpile: false,
    paletteIcons: ['kiteShield', 'frostCoin'],
    recipes: [
      {
        id: 'dispatch_patrol',
        slotIcons: ['kiteShield', 'frostCoin'],
        outputIcon: 'kiteShield',
        craftMs: 750,
      },
    ],
  },
};

export function getWorkCounterStation(
  role: VillagerRoleKey
): WorkCounterStationSpec {
  return WORK_COUNTER_STATIONS[role] ?? WORK_COUNTER_STATIONS.baker!;
}

export function matchWorkCounterRecipe(
  station: WorkCounterStationSpec,
  slotA: GameIconKey | null,
  slotB: GameIconKey | null
): WorkCounterRecipe | null {
  if (slotA === null || slotB === null) {
    return null;
  }

  for (let i = 0; i < station.recipes.length; i += 1) {
    const r = station.recipes[i];
    const [reqA, reqB] = r.slotIcons;

    if (
      (slotA === reqA && slotB === reqB) ||
      (slotA === reqB && slotB === reqA)
    ) {
      return r;
    }
  }

  return null;
}

export function createWorkCounterTicket(
  station: WorkCounterStationSpec,
  villagers: readonly TownVillagerProfile[],
  seedIndex: number,
  nowMs: number
): WorkCounterTicket {
  const recipe = station.recipes[seedIndex % station.recipes.length];

  const fallbackVillager =
    villagers.length > 0
      ? villagers[(seedIndex * 3 + 1) % villagers.length]
      : null;

  return {
    ticketId: `tkt_${nowMs}_${seedIndex}`,
    customerNpcId: fallbackVillager?.id ?? `npc_${seedIndex + 1}`,
    customerName: fallbackVillager?.name ?? 'Torin',
    customerRoleRow: fallbackVillager?.roleRow ?? VILLAGER_ROLE_ROW.miner,
    recipe,
    createdAtMs: nowMs,
    expiresAtMs: nowMs + WORK_COUNTER_TICKET_DURATION_MS,
    baseTipFc: 8,
  };
}
