import type { GameIconKey } from '@/game/icon-atlas';
import type { TownBuildingSpriteKey } from '@/game/valley-zones';
import type { VillagerRoleKey } from '@/game/villager-atlas';

export type BuildingCategory =
  | 'CIVIC'
  | 'FINANCE'
  | 'SHOP'
  | 'WORKSHOP'
  | 'RESIDENTIAL';

export interface BuildingCatalogMeta {
  readonly category: BuildingCategory;
  readonly categoryLabel: string;
  readonly tagline: string;
  readonly dailyRentFc: number;
  readonly matchedRoles: readonly VillagerRoleKey[];
  readonly shopItems: readonly GameIconKey[];
}

export const BUILDING_CATALOG = {
  townHall: {
    category: 'CIVIC',
    categoryLabel: 'Civic Hall',
    tagline:
      'Seat of town governance, tax decrees, Winter relief, and Summer elections.',
    dailyRentFc: 0,
    matchedRoles: ['mayor'],
    shopItems: [],
  },
  policeStation: {
    category: 'CIVIC',
    categoryLabel: 'Police Precinct',
    tagline:
      'Dedicated headquarters for Town Guards patrolling the valley, tracking crime rate, and pursuing outlaws.',
    dailyRentFc: 0,
    matchedRoles: ['police'],
    shopItems: [],
  },
  hospital: {
    category: 'CIVIC',
    categoryLabel: 'Alpine Clinic & Apothecary',
    tagline:
      'Town Doctors treat injured citizens, compound Healing Salve, and oversee Emergency Revival.',
    dailyRentFc: 0,
    matchedRoles: ['doctor', 'apothecary'],
    shopItems: ['healingSalve'],
  },
  outlawHideout: {
    category: 'CIVIC',
    categoryLabel: 'Shadow Den',
    tagline:
      'Hidden forest-edge outlaw den for planning pickpockets, shop burglaries, and Grand Bank Heists.',
    dailyRentFc: 0,
    matchedRoles: ['criminal'],
    shopItems: [],
  },
  bank: {
    category: 'FINANCE',
    categoryLabel: 'Valley Bank',
    tagline:
      'Deposit Frost Coins to earn 6% interest per cycle or borrow capital backed by your credit score.',
    dailyRentFc: 35,
    matchedRoles: ['banker'],
    shopItems: [],
  },
  bakery: {
    category: 'SHOP',
    categoryLabel: 'Town Food Counter · Bakery',
    tagline:
      'Sole town food counter — bakes finite shelf meals from deposited Flour, Firewood & farm ingredients.',
    dailyRentFc: 25,
    matchedRoles: ['baker'],
    shopItems: [
      'artisanBread',
      'goldenCornbread',
      'berryPie',
      'yakRoast',
      'fishStew',
      'mushroomSoup',
      'smokedFish',
      'curedMeat',
      'alpineCheese',
      'spicedAle',
      'warmthTea',
    ],
  },
  tradePost: {
    category: 'SHOP',
    categoryLabel: 'General Market',
    tagline:
      'Crop seeds, animal feed, livestock broods, and the Intra-Town Order Book (cooked meals sold at Bakery only).',
    dailyRentFc: 20,
    matchedRoles: ['citizen', 'landlord'],
    shopItems: [
      'seedTurnip',
      'seedWheat',
      'seedMaize',
      'seedPotato',
      'seedBarley',
      'seedCabbage',
      'seedPumpkin',
      'seedBerryCutting',
      'seedPinecone',
      'fertilizerBag',
      'forageBasket',
      'milkPail',
      'woolShears',
      'beeSmoker',
    ],
  },
  blacksmith: {
    category: 'WORKSHOP',
    categoryLabel: 'Forge & Smithy',
    tagline:
      'Smelts Miner Ore & Coal into Ingots, Iron Nails for Builders, and Tool Repair Kits.',
    dailyRentFc: 30,
    matchedRoles: ['blacksmith', 'miner'],
    shopItems: ['ironIngot', 'ironNails', 'toolRepairKit', 'goldIngot'],
  },
  minehead: {
    category: 'WORKSHOP',
    categoryLabel: 'Alpine Minehead',
    tagline:
      'Deep mountain shaft supplying coal chunks, iron ore, and quarried alpine stone.',
    dailyRentFc: 26,
    matchedRoles: ['miner'],
    shopItems: ['coalChunk', 'ironOre', 'rawStone', 'goldIngot'],
  },
  sawmill: {
    category: 'WORKSHOP',
    categoryLabel: 'Timber Mill',
    tagline:
      'Split firewood for Winter hearths, milled pine planks, and fresh timber logs.',
    dailyRentFc: 22,
    matchedRoles: ['lumberjack'],
    shopItems: ['firewood', 'pinePlanks', 'pineLog', 'seedPinecone'],
  },
  windmill: {
    category: 'WORKSHOP',
    categoryLabel: 'Grain Mill',
    tagline:
      'Stone-ground fine flour, golden wheat sheaves, and valley grain supplies.',
    dailyRentFc: 22,
    matchedRoles: ['miller', 'farmer'],
    shopItems: [
      'flourSack',
      'fertilizerBag',
      'wheatSheaf',
      'maizeCob',
      'seedWheat',
    ],
  },
  builderShop: {
    category: 'WORKSHOP',
    categoryLabel: 'Builder Guild',
    tagline:
      'Construction planks, quarried stone, and forged fittings for cottage expansion.',
    dailyRentFc: 24,
    matchedRoles: ['builder'],
    shopItems: ['pinePlanks', 'rawStone', 'ironIngot', 'firewood'],
  },
  yakBarn: {
    category: 'WORKSHOP',
    categoryLabel: 'Farm & Barn',
    tagline:
      'Hearty root vegetables, alpine pumpkins, yak dairy, honey, fresh eggs, and cuts of meat.',
    dailyRentFc: 20,
    matchedRoles: ['rancher', 'farmer'],
    shopItems: [
      'snowTurnip',
      'frostPotato',
      'winterCabbage',
      'alpinePumpkin',
      'maizeCob',
      'barleySheaf',
      'yakMilk',
      'snowHenEggs',
      'rawYakMeat',
      'honeyJar',
    ],
  },
  cheeseCellar: {
    category: 'WORKSHOP',
    categoryLabel: 'Dairy Processor',
    tagline:
      'Churns Fresh Milk into Yak Butter and Aged Cheese to supply the Bakery and Intra-Town Order Book.',
    dailyRentFc: 22,
    matchedRoles: ['rancher', 'apothecary'],
    shopItems: [],
  },
  fishingPier: {
    category: 'SHOP',
    categoryLabel: 'Lakeside Pier',
    tagline:
      'Fresh-caught Lake Trout, Frost Carp, and Glacier Salmon straight from the Frozen Lake.',
    dailyRentFc: 18,
    matchedRoles: ['angler'],
    shopItems: ['fishingRod', 'lakeTrout', 'frostCarp', 'glacierSalmon'],
  },
  smokehouse: {
    category: 'WORKSHOP',
    categoryLabel: 'Curing Smokehouse',
    tagline:
      'Cures raw meat and fish over firewood smoke to supply the Bakery and Intra-Town Order Book.',
    dailyRentFc: 22,
    matchedRoles: ['angler', 'baker'],
    shopItems: [],
  },
  greenhouse: {
    category: 'SHOP',
    categoryLabel: 'Sun Glass Greenhouse',
    tagline:
      'Heated glass dome growing 11 valley crops year-round through Winter and Summer.',
    dailyRentFc: 24,
    matchedRoles: ['farmer'],
    shopItems: [
      'snowTurnip',
      'maizeCob',
      'wheatSheaf',
      'frostPotato',
      'alpinePumpkin',
      'barleySheaf',
      'winterCabbage',
      'mountainBerries',
      'forestMushroom',
      'frostMint',
    ],
  },
  livestockRanch: {
    category: 'SHOP',
    categoryLabel: 'Alpine Livestock Homestead',
    tagline:
      'Cozy alpine homestead rearing Chickens, Dairy Cows, Wool Sheep, and Honey Bees year-round.',
    dailyRentFc: 26,
    matchedRoles: ['rancher'],
    shopItems: [
      'snowHenEggs',
      'yakMilk',
      'yakWool',
      'honeyJar',
      'rawYakMeat',
      'tannedLeather',
      'forageBasket',
      'milkPail',
      'woolShears',
      'beeSmoker',
    ],
  },
  hotel: {
    category: 'SHOP',
    categoryLabel: 'Travelers Inn & Lodging',
    tagline:
      'Welcomes passing Travelling NPCs for overnight stays, boosting visitor capacity and earning steady lodging Frost Coins.',
    dailyRentFc: 30,
    matchedRoles: ['citizen'],
    shopItems: [],
  },
  yetiLodge: {
    category: 'RESIDENTIAL',
    categoryLabel: 'Your Lodge',
    tagline:
      'Your personal alpine residence and warm hearth in the heart of the valley.',
    dailyRentFc: 0,
    matchedRoles: ['hero'],
    shopItems: [],
  },
  cottage: {
    category: 'RESIDENTIAL',
    categoryLabel: 'Residential Cottage',
    tagline:
      'Cozy timber home housing up to 4 townsfolk; each new cottage grows town population.',
    dailyRentFc: 18,
    matchedRoles: [],
    shopItems: [],
  },
  guardWatchtower: {
    category: 'CIVIC',
    categoryLabel: 'Town Defense · Tower',
    tagline:
      'Elevated alpine archer tower that automatically fires at attacking raiders during town raids.',
    dailyRentFc: 0,
    matchedRoles: ['archer', 'shieldguard'],
    shopItems: [],
  },
  snowballCatapult: {
    category: 'CIVIC',
    categoryLabel: 'Town Defense · Siege',
    tagline:
      'Long-range frosted boulder launcher that batters enemy warbands approaching the valley.',
    dailyRentFc: 0,
    matchedRoles: ['shieldguard'],
    shopItems: [],
  },
  iceTrap: {
    category: 'CIVIC',
    categoryLabel: 'Town Defense · Trap',
    tagline:
      'Hidden glacier snare that slows and damages invading raiders at the perimeter.',
    dailyRentFc: 0,
    matchedRoles: [],
    shopItems: [],
  },
  barracks: {
    category: 'CIVIC',
    categoryLabel: 'Town Defense · Garrison',
    tagline:
      'Fortified Watch Barracks adding +2 Defender Guards to repel enemy raids.',
    dailyRentFc: 0,
    matchedRoles: ['shieldguard', 'archer'],
    shopItems: [],
  },
  altarFrost: {
    category: 'CIVIC',
    categoryLabel: 'Sacred Altar · Eternal Rime',
    tagline:
      'Shrine of the Order of the Eternal Rime. Offer Frost Coins to support its Priests and fellowship.',
    dailyRentFc: 0,
    matchedRoles: ['priest'],
    shopItems: [],
  },
  altarHearth: {
    category: 'CIVIC',
    categoryLabel: 'Sacred Altar · Hearthfire',
    tagline:
      'Shrine of the Hearthfire Covenant. Warmth shared multiplies through fellowship offerings.',
    dailyRentFc: 0,
    matchedRoles: ['priest'],
    shopItems: [],
  },
  altarPine: {
    category: 'CIVIC',
    categoryLabel: 'Sacred Altar · Whispering Pine',
    tagline:
      'Shrine of the Whispering Pine Circle. Honor the valley with offerings and join the faith.',
    dailyRentFc: 0,
    matchedRoles: ['priest'],
    shopItems: [],
  },
} as const satisfies Record<TownBuildingSpriteKey, BuildingCatalogMeta>;
