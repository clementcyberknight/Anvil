import {
  type EconomyItemSpec,
  getEconomyItem,
  getLiveItemBuyPrice,
  getServerSyncedItemPrice,
} from '@/game/economy-engine';
import type { GameIconKey } from '@/game/icon-atlas';
import type { WinterPolicy } from '@/game/town-governance';
import type { TownVillagerProfile } from '@/game/town-villagers';
import type { Season } from '@/game/types';
import {
  RESIDENTS_PER_RESIDENTIAL_BUILDING,
  type StoredValleyBuilding,
  type TownBuildingSpriteKey,
  VALLEY_BUILDING_LABELS,
} from '@/game/valley-zones';
import type { VillagerRoleKey } from '@/game/villager-atlas';
import { sessionStorage } from '@/lib/storage';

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

export const BANK_SAVINGS_INTEREST_PCT = 6;
export const MIN_COTTAGE_RENT_FC = 8;
export const MAX_COTTAGE_RENT_FC = 40;

const COTTAGE_RENTAL_PREFIX = 'town.cottageRental.v1.';

export interface CottageRentalState {
  readonly buildingId: string;
  readonly playerOwned: boolean;
  readonly rentedOut: boolean;
  readonly rentPerTenantFc: number;
}

export function loadCottageRental(
  buildingId: string,
  defaultRentFc = 18
): CottageRentalState {
  const isPlayerBuiltId = buildingId.startsWith('player_biz_');
  const raw = sessionStorage.getString(`${COTTAGE_RENTAL_PREFIX}${buildingId}`);

  if (raw !== undefined) {
    try {
      // SAFETY: Data at COTTAGE_RENTAL_PREFIX is exclusively serialized by saveCottageRental in this module.
      const parsed = JSON.parse(raw) as Partial<CottageRentalState>;

      const rent =
        parsed.rentPerTenantFc !== undefined &&
        Number.isFinite(parsed.rentPerTenantFc)
          ? Math.max(
              MIN_COTTAGE_RENT_FC,
              Math.min(MAX_COTTAGE_RENT_FC, Math.round(parsed.rentPerTenantFc))
            )
          : defaultRentFc;

      return {
        buildingId,
        playerOwned: parsed.playerOwned === true || isPlayerBuiltId,
        rentedOut: parsed.rentedOut === true,
        rentPerTenantFc: rent,
      };
    } catch {
      // Fall through to default state
    }
  }

  return {
    buildingId,
    playerOwned: isPlayerBuiltId,
    rentedOut: false,
    rentPerTenantFc: defaultRentFc,
  };
}

export function saveCottageRental(state: CottageRentalState): void {
  sessionStorage.set(
    `${COTTAGE_RENTAL_PREFIX}${state.buildingId}`,
    JSON.stringify(state)
  );
}

export function markCottagePlayerOwned(
  buildingId: string,
  defaultRentFc = 18
): CottageRentalState {
  const prev = loadCottageRental(buildingId, defaultRentFc);

  const next: CottageRentalState = {
    ...prev,
    playerOwned: true,
  };

  saveCottageRental(next);

  return next;
}

export function updateCottageRental(
  buildingId: string,
  patch: {
    readonly rentedOut?: boolean;
    readonly rentPerTenantFc?: number;
  },
  defaultRentFc = 18
): CottageRentalState {
  const prev = loadCottageRental(buildingId, defaultRentFc);

  const nextRent =
    patch.rentPerTenantFc !== undefined
      ? Math.max(
          MIN_COTTAGE_RENT_FC,
          Math.min(MAX_COTTAGE_RENT_FC, Math.round(patch.rentPerTenantFc))
        )
      : prev.rentPerTenantFc;

  const next: CottageRentalState = {
    ...prev,
    rentedOut: patch.rentedOut ?? prev.rentedOut,
    rentPerTenantFc: nextRent,
  };

  saveCottageRental(next);

  return next;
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
    categoryLabel: 'Alpine Clinic & Ward',
    tagline:
      'Town Doctors treat low-Heart citizens, brew Healing Salve, and oversee Emergency Revival.',
    dailyRentFc: 0,
    matchedRoles: ['doctor', 'apothecary'],
    shopItems: ['healingSalve', 'warmthTea', 'honeyJar'],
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
    categoryLabel: 'Bakery & Hearth',
    tagline:
      'Fresh-baked alpine loaves, hot fish stew, mushroom soup, and warming winter tea.',
    dailyRentFc: 25,
    matchedRoles: ['baker'],
    shopItems: [
      'artisanBread',
      'goldenCornbread',
      'berryPie',
      'fishStew',
      'mushroomSoup',
      'warmthTea',
      'flourSack',
    ],
  },
  tradePost: {
    category: 'SHOP',
    categoryLabel: 'General Market',
    tagline:
      'Everyday valley essentials, crop seeds, firewood, and hearty trail rations.',
    dailyRentFc: 20,
    matchedRoles: ['citizen', 'landlord'],
    shopItems: [
      'firewood',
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
      'alpineApple',
      'yakMilk',
      'snowHenEggs',
      'rawYakMeat',
      'honeyJar',
      'tannedLeather',
      'fishStew',
      'smokedFish',
      'curedMeat',
      'mushroomSoup',
      'warmthTea',
      'churnedButter',
      'alpineCheese',
      'artisanBread',
      'goldenCornbread',
      'yakRoast',
      'berryPie',
      'spicedAle',
    ],
  },
  blacksmith: {
    category: 'WORKSHOP',
    categoryLabel: 'Forge & Smithy',
    tagline:
      'Smelted iron and gold ingots, coal fuel, and sturdy mountain ores.',
    dailyRentFc: 30,
    matchedRoles: ['blacksmith', 'miner'],
    shopItems: ['ironIngot', 'goldIngot', 'coalChunk', 'ironOre', 'rawStone'],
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
    category: 'SHOP',
    categoryLabel: 'Cellar & Provisions',
    tagline:
      'Aged cheese, churned butter, cured meats, yak roast, spiced ale, and spiced soup.',
    dailyRentFc: 22,
    matchedRoles: ['rancher', 'apothecary'],
    shopItems: [
      'alpineCheese',
      'churnedButter',
      'curedMeat',
      'yakRoast',
      'spicedAle',
      'mushroomSoup',
      'warmthTea',
      'mountainBerries',
    ],
  },
  fishingPier: {
    category: 'SHOP',
    categoryLabel: 'Lakeside Pier',
    tagline:
      'Fresh-caught Lake Trout, Frost Carp, and Glacier Salmon straight from the Frozen Lake.',
    dailyRentFc: 18,
    matchedRoles: ['angler'],
    shopItems: ['lakeTrout', 'frostCarp', 'glacierSalmon', 'fishStew'],
  },
  smokehouse: {
    category: 'SHOP',
    categoryLabel: 'Smokehouse',
    tagline:
      'Slow-smoked glacier fish and seasoned firewood bundles built to outlast Winter.',
    dailyRentFc: 22,
    matchedRoles: ['angler', 'baker'],
    shopItems: ['smokedFish', 'lakeTrout', 'firewood'],
  },
  greenhouse: {
    category: 'SHOP',
    categoryLabel: 'Sun Glass Greenhouse',
    tagline:
      'Heated glass dome growing 12 valley crops year-round through Winter and Summer.',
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
      'warmthTea',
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
} as const satisfies Record<TownBuildingSpriteKey, BuildingCatalogMeta>;

export interface BuildingOccupantEntry {
  readonly villagerIndex: number;
  readonly villager: TownVillagerProfile;
  readonly relationLabel:
    | 'Owner'
    | 'Operator'
    | 'Renter'
    | 'Resident'
    | 'Homeowner (Lives here · 0 FC rent)'
    | `Tenant · Pays ${number} FC / cycle`
    | `Tenant · Pays ${number} FC / cycle to Town Treasury`;
}

export interface ResolvedBuildingDetails {
  readonly title: string;
  readonly meta: BuildingCatalogMeta;
  readonly ownerDisplay: string;
  readonly ownerVillager: TownVillagerProfile | null;
  readonly tenureSummary: string;
  readonly occupants: readonly BuildingOccupantEntry[];
}

export interface BuildingSupplyDemandSignal {
  readonly demandLabel: string;
  readonly detailText: string;
  readonly suggestedMarkupPct: number;
}

const BUILDING_PRICE_MARKUP_PREFIX = 'town.buildingPriceMarkup.v1.';

export function loadBuildingPriceMarkupPct(buildingId: string): number {
  const raw = sessionStorage.getNumber(
    `${BUILDING_PRICE_MARKUP_PREFIX}${buildingId}`
  );

  if (raw === undefined || Number.isNaN(raw)) {
    return 0;
  }

  return Math.max(-20, Math.min(60, Math.round(raw / 10) * 10));
}

export function saveBuildingPriceMarkupPct(
  buildingId: string,
  markupPct: number
): number {
  const clamped = Math.max(-20, Math.min(60, Math.round(markupPct / 10) * 10));

  sessionStorage.set(`${BUILDING_PRICE_MARKUP_PREFIX}${buildingId}`, clamped);

  return clamped;
}

export function computeBuildingSupplyDemandSignal(
  spriteKey: TownBuildingSpriteKey,
  allBuildings: readonly StoredValleyBuilding[],
  villagerCount: number,
  season: Season
): BuildingSupplyDemandSignal {
  let sameTypeCount = 0;

  for (let i = 0; i < allBuildings.length; i += 1) {
    if (allBuildings[i].spriteKey === spriteKey) {
      sameTypeCount += 1;
    }
  }

  const ratio = villagerCount / Math.max(1, sameTypeCount * 8);

  if (season === 'WINTER' && ratio >= 1.2) {
    return {
      demandLabel: 'SURGE DEMAND · WINTER',
      detailText: `${villagerCount} citizens competing for ${sameTypeCount} local site(s)`,
      suggestedMarkupPct: 30,
    };
  }

  if (ratio >= 1.4) {
    return {
      demandLabel: 'HIGH DEMAND · LOW SUPPLY',
      detailText: `${villagerCount} citizens · only ${sameTypeCount} active site(s)`,
      suggestedMarkupPct: 20,
    };
  }

  if (ratio <= 0.7) {
    return {
      demandLabel: 'HIGH SUPPLY · BUYERS MARKET',
      detailText: `Multiple suppliers competing · lower markup boosts volume`,
      suggestedMarkupPct: -10,
    };
  }

  return {
    demandLabel: 'BALANCED SUPPLY & DEMAND',
    detailText: `Steady valley demand across ${villagerCount} citizens`,
    suggestedMarkupPct: 0,
  };
}

export interface BuildingShopListing {
  readonly item: EconomyItemSpec;
  readonly unitPriceFc: number;
  readonly isWinterSpike: boolean;
  readonly isSubsidized: boolean;
}

/**
 * Resolves live ownership, rental terms, and residents/workers for any tapped building
 * directly from the current town roster so every building reflects real villagers.
 */
export function resolveBuildingDetails(
  building: StoredValleyBuilding,
  allBuildings: readonly StoredValleyBuilding[],
  villagers: readonly TownVillagerProfile[],
  mayorName: string
): ResolvedBuildingDetails {
  const meta = BUILDING_CATALOG[building.spriteKey];
  const baseTitle = VALLEY_BUILDING_LABELS[building.spriteKey];

  if (building.spriteKey === 'yetiLodge') {
    return {
      title: baseTitle,
      meta,
      ownerDisplay: 'Koda (You)',
      ownerVillager: null,
      tenureSummary: 'Player Owned · 0 FC rent',
      occupants: [],
    };
  }

  if (building.spriteKey === 'townHall') {
    const civicStaff: BuildingOccupantEntry[] = [];

    for (let i = 0; i < villagers.length; i += 1) {
      const v = villagers[i];

      if (v.role === 'mayor' || v.role === 'police') {
        civicStaff.push({
          villagerIndex: i,
          villager: v,
          relationLabel: v.role === 'mayor' ? 'Owner' : 'Operator',
        });
      }
    }

    return {
      title: baseTitle,
      meta,
      ownerDisplay: `${mayorName} (Sole Mayor)`,
      ownerVillager: civicStaff[0]?.villager ?? null,
      tenureSummary: 'Public Civic Property · Funded by Town Treasury',
      occupants: civicStaff.slice(0, 4),
    };
  }

  if (building.spriteKey === 'cottage') {
    let cottageOrdinal = 0;

    for (let i = 0; i < allBuildings.length; i += 1) {
      if (allBuildings[i].spriteKey === 'cottage') {
        cottageOrdinal += 1;

        if (allBuildings[i].id === building.id) {
          break;
        }
      }
    }

    const startIdx = Math.max(
      0,
      (cottageOrdinal - 1) * RESIDENTS_PER_RESIDENTIAL_BUILDING
    );

    const residents: BuildingOccupantEntry[] = [];

    const rentalState = loadCottageRental(building.id, meta.dailyRentFc);
    const activeRentFc = rentalState.rentPerTenantFc;
    const isPrivateNpcCottage = building.id.startsWith('npc_bld_');

    const isTownHallStarterCottage =
      !rentalState.playerOwned && !isPrivateNpcCottage;

    let ownerAssigned = rentalState.playerOwned || isTownHallStarterCottage;

    for (
      let offset = 0;
      offset < RESIDENTS_PER_RESIDENTIAL_BUILDING;
      offset += 1
    ) {
      const idx = startIdx + offset;
      const v = villagers[idx];

      if (v !== undefined) {
        const qualifiesAsOwner =
          !ownerAssigned &&
          (v.housingStatus === 'Homeowner' ||
            v.housingStatus === 'Landlord' ||
            v.housingStatus === 'Business Owner');

        if (qualifiesAsOwner) {
          ownerAssigned = true;
        }

        residents.push({
          villagerIndex: idx,
          villager: v,
          relationLabel: qualifiesAsOwner
            ? 'Homeowner (Lives here · 0 FC rent)'
            : isTownHallStarterCottage
              ? `Tenant · Pays ${activeRentFc} FC / cycle to Town Treasury`
              : `Tenant · Pays ${activeRentFc} FC / cycle`,
        });
      }
    }

    let ownerDisplay = `Town Hall · Mayor ${mayorName}`;
    let ownerVillager: TownVillagerProfile | null = null;

    if (rentalState.playerOwned) {
      ownerDisplay = 'Koda (You · Homeowner)';
    } else if (isTownHallStarterCottage) {
      const sittingMayor =
        villagers.find(
          (v) =>
            v.role === 'mayor' ||
            v.name.toLowerCase() === mayorName.toLowerCase()
        ) ?? null;

      ownerDisplay = `Town Hall · Mayor ${mayorName}`;
      ownerVillager = sittingMayor;
    } else if (residents.some((r) => r.relationLabel.startsWith('Homeowner'))) {
      const homeOwner = residents.find((r) =>
        r.relationLabel.startsWith('Homeowner')
      );

      if (homeOwner !== undefined) {
        ownerDisplay = `${homeOwner.villager.name} (Homeowner)`;
        ownerVillager = homeOwner.villager;
      }
    }

    const occupiedCount = residents.length;

    const tenureSummary =
      occupiedCount > 0
        ? isTownHallStarterCottage
          ? `${occupiedCount}/${RESIDENTS_PER_RESIDENTIAL_BUILDING} tenants · ${activeRentFc} FC / cycle → Town Treasury`
          : `${occupiedCount}/${RESIDENTS_PER_RESIDENTIAL_BUILDING} residents · ${activeRentFc} FC / cycle rent`
        : `Vacant · Ready for new citizens (${activeRentFc} FC / cycle)`;

    return {
      title: `${baseTitle} #${Math.max(1, cottageOrdinal)}`,
      meta,
      ownerDisplay,
      ownerVillager,
      tenureSummary,
      occupants: residents,
    };
  }

  // Shops, Workshops & Valley Bank
  const staff: BuildingOccupantEntry[] = [];
  const matchedRoles: readonly VillagerRoleKey[] = meta.matchedRoles;

  for (let i = 0; i < villagers.length; i += 1) {
    const v = villagers[i];

    if (matchedRoles.includes(v.role)) {
      staff.push({
        villagerIndex: i,
        villager: v,
        relationLabel: staff.length === 0 ? 'Owner' : 'Operator',
      });
    }
  }

  // Fallback to deterministic town citizen if no exact role match spawned in random cast
  if (staff.length === 0 && villagers.length > 0) {
    let hash = 0;

    for (let i = 0; i < building.id.length; i += 1) {
      hash = (hash * 31 + building.id.charCodeAt(i)) >>> 0;
    }

    const idx = hash % villagers.length;
    staff.push({
      villagerIndex: idx,
      villager: villagers[idx],
      relationLabel: 'Operator',
    });
  }

  const lead = staff[0]?.villager;

  const ownerDisplay =
    lead !== undefined ? `${lead.name} (Proprietor)` : 'Town Guild';

  const tenureSummary =
    building.spriteKey === 'bank'
      ? `Savings +${BANK_SAVINGS_INTEREST_PCT}% interest · Regulated by Town Charter`
      : `Commercial Lease · ${meta.dailyRentFc} FC / cycle`;

  return {
    title: baseTitle,
    meta,
    ownerDisplay,
    ownerVillager: lead ?? null,
    tenureSummary,
    occupants: staff.slice(0, 4),
  };
}

/**
 * Computes live seasonal shop listings for any shop/workshop building,
 * honoring Winter price spikes, Mayor Treasury subsidies, and player supply/demand markup.
 */
export function buildBuildingShopListings(
  spriteKey: TownBuildingSpriteKey,
  season: Season,
  winterPolicy: WinterPolicy,
  treasuryFc: number,
  priceMarkupPct = 0
): BuildingShopListing[] {
  const meta = BUILDING_CATALOG[spriteKey];
  const listings: BuildingShopListing[] = [];
  const playerPriceMult = Math.max(0.5, 1 + priceMarkupPct / 100);

  for (let i = 0; i < meta.shopItems.length; i += 1) {
    const item = getEconomyItem(meta.shopItems[i]);

    if (item === null) {
      continue;
    }

    const serverPrice = getServerSyncedItemPrice(item.id);

    const rawMult =
      serverPrice !== null
        ? serverPrice.winterMultiplier
        : season === 'WINTER'
          ? item.winterMaxMult
          : 1;

    const subsidized =
      season === 'WINTER' &&
      (winterPolicy === 'FULL_CUSHION' ||
        winterPolicy === 'TARGETED_ESSENTIALS') &&
      item.localSubsidyBound &&
      treasuryFc >= 50;

    const effectiveMult = subsidized ? 1 + (rawMult - 1) * 0.45 : rawMult;

    const baseBuyPrice =
      serverPrice !== null
        ? serverPrice.buy
        : getLiveItemBuyPrice(item.id) * effectiveMult;

    const serverFullySubsidized = serverPrice !== null && serverPrice.buy === 0;

    const unitPriceFc = serverFullySubsidized
      ? 0
      : Math.max(1, Math.round(baseBuyPrice * playerPriceMult));

    listings.push({
      item,
      unitPriceFc,
      isWinterSpike: season === 'WINTER' && rawMult > 1.25 && !subsidized && !serverFullySubsidized,
      isSubsidized: subsidized || serverFullySubsidized,
    });
  }

  return listings;
}
