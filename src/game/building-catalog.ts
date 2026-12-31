import {
  BUILDING_CATALOG,
  type BuildingCatalogMeta,
  type BuildingCategory,
} from '@/game/building-catalog-data';
import { resolveGreenhouseBuildingIdentity } from '@/game/greenhouse-farm';
import {
  type EconomyItemSpec,
  getEconomyItem,
  getLiveItemBuyPrice,
  getServerSyncedItemPrice,
} from '@/game/economy-engine';
import type { VillagerRoleKey } from '@/game/villager-atlas';
import type { WinterPolicy } from '@/game/town-governance';
import type { TownVillagerProfile } from '@/game/town-villagers';
import type { Season } from '@/game/types';
import {
  RESIDENTS_PER_RESIDENTIAL_BUILDING,
  type StoredValleyBuilding,
  type TownBuildingSpriteKey,
  VALLEY_BUILDING_LABELS,
} from '@/game/valley-zones';
import { sessionStorage } from '@/lib/storage';

export { BUILDING_CATALOG, type BuildingCatalogMeta, type BuildingCategory };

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

  if (building.spriteKey === 'greenhouse') {
    const ghIdentity = resolveGreenhouseBuildingIdentity(
      building.id,
      mayorName
    );

    if (ghIdentity.mode === 'COMMUNITY') {
      const sittingMayor =
        villagers.find(
          (v) =>
            v.role === 'mayor' ||
            v.name.toLowerCase() === mayorName.toLowerCase()
        ) ?? null;

      return {
        title: ghIdentity.title,
        meta,
        ownerDisplay: ghIdentity.ownerDisplay,
        ownerVillager: sittingMayor,
        tenureSummary: ghIdentity.tenureSummary,
        occupants: [],
      };
    }

    if (ghIdentity.mode === 'PLAYER') {
      return {
        title: ghIdentity.title,
        meta,
        ownerDisplay: ghIdentity.ownerDisplay,
        ownerVillager: null,
        tenureSummary: ghIdentity.tenureSummary,
        occupants: [],
      };
    }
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

  // Shops, Workshops, Defenses, Hotels & Valley Bank
  const staff: BuildingOccupantEntry[] = [];
  const matchedRoles: readonly VillagerRoleKey[] = meta.matchedRoles;
  const isPrivateNpcBuilding = building.id.startsWith('npc_bld_');
  const isPrivatePlayerBuilding = building.id.startsWith('player_biz_');
  const isTownOwnedBuilding = !isPrivateNpcBuilding && !isPrivatePlayerBuilding;

  for (let i = 0; i < villagers.length; i += 1) {
    const v = villagers[i];

    if (matchedRoles.includes(v.role)) {
      staff.push({
        villagerIndex: i,
        villager: v,
        relationLabel:
          !isTownOwnedBuilding && staff.length === 0 ? 'Owner' : 'Operator',
      });
    }
  }

  // Fallback to deterministic town citizen operator if no exact role match spawned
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

  const cleanMayorLabel = mayorName.replace(/^Mayor\s+/i, '').trim();

  const sittingNpcMayor =
    villagers.find(
      (v) =>
        v.role === 'mayor' ||
        v.name.toLowerCase() === cleanMayorLabel.toLowerCase()
    ) ?? null;

  const lead = staff[0]?.villager;

  const ownerDisplay = isTownOwnedBuilding
    ? `Mayor ${cleanMayorLabel} (Current Mayor)`
    : isPrivatePlayerBuilding
      ? `${cleanMayorLabel} (Owner)`
      : lead !== undefined
        ? `${lead.name} (Proprietor)`
        : 'Town Guild';

  const ownerVillager = isTownOwnedBuilding
    ? sittingNpcMayor
    : isPrivatePlayerBuilding
      ? null
      : (lead ?? null);

  const tenureSummary =
    building.spriteKey === 'bank'
      ? `Savings +${BANK_SAVINGS_INTEREST_PCT}% interest · Regulated by Town Charter`
      : isTownOwnedBuilding
        ? `Town-Owned Civic Asset · Managed by Current Mayor`
        : `Commercial Lease · ${meta.dailyRentFc} FC / cycle`;

  return {
    title: baseTitle,
    meta,
    ownerDisplay,
    ownerVillager,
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
