import { ECONOMY_ITEMS, getEconomyItem } from "@/game/economy-engine";
import { type GameIconKey, ICON_ATLAS_FRAMES } from "@/game/icon-atlas";
import type {
  PerformedChatActionPayload,
  ServerNpcCottageLeasePayload,
  TownChannelCategory,
} from "@/lib/anvil-live-sync";

function normalizeItemLookupKey(raw: string): string {
  return raw
    .trim()
    .toLowerCase()
    .replaceAll("_", " ")
    .replace(/\s+/g, " ");
}

function camelKeyToSpacedLabel(key: string): string {
  return key
    .replace(/([a-z0-9])([A-Z])/g, "$1 $2")
    .replace(/[_-]+/g, " ")
    .trim();
}

const DYNAMIC_ICON_LABEL_MAP = ((): ReadonlyMap<string, GameIconKey> => {
  const map = new Map<string, GameIconKey>();

  for (let i = 0; i < ECONOMY_ITEMS.length; i += 1) {
    const spec = ECONOMY_ITEMS[i];

    map.set(normalizeItemLookupKey(spec.name), spec.id);
    map.set(normalizeItemLookupKey(spec.id), spec.id);
    map.set(
      normalizeItemLookupKey(camelKeyToSpacedLabel(spec.id)),
      spec.id,
    );
  }

  // SAFETY: Object.keys of the closed literal-keyed ICON_ATLAS_FRAMES map yields only GameIconKey members.
  const atlasKeys = Object.keys(ICON_ATLAS_FRAMES) as GameIconKey[];

  for (let i = 0; i < atlasKeys.length; i += 1) {
    const key = atlasKeys[i];
    const lower = normalizeItemLookupKey(key);
    const spaced = normalizeItemLookupKey(camelKeyToSpacedLabel(key));

    if (!map.has(lower)) {
      map.set(lower, key);
    }

    if (!map.has(spaced)) {
      map.set(spaced, key);
    }
  }

  return map;
})();

export function formatGameIconLabel(iconKey: GameIconKey): string {
  const spec = getEconomyItem(iconKey);

  if (spec !== null) {
    return spec.name;
  }

  const spaced = camelKeyToSpacedLabel(iconKey);

  if (spaced.length === 0) {
    return iconKey;
  }

  return spaced.replace(/\b\w/g, (ch) => ch.toUpperCase());
}

export function mapItemLabelToGameIcon(label: string): GameIconKey | null {
  const clean = label.trim().toLowerCase();

  switch (clean) {
    case "fish stew":
    case "hot fish stew":
      return "fishStew";
    case "smoked fish":
      return "smokedFish";
    case "firewood":
    case "split firewood":
      return "firewood";
    case "pine log":
    case "pine logs":
      return "pineLog";
    case "pine planks":
      return "pinePlanks";
    case "lake trout":
    case "frost trout":
      return "lakeTrout";
    case "frost carp":
      return "frostCarp";
    case "snow turnip":
      return "snowTurnip";
    case "maize":
    case "maize cob":
      return "maizeCob";
    case "wheat":
    case "wheat sheaf":
    case "wheat sheaves":
      return "wheatSheaf";
    case "flour":
    case "wheat flour":
    case "flour sack":
    case "grain sack":
      return "flourSack";
    case "artisan bread":
    case "warm bread":
    case "crusty bread":
    case "stolen bread":
    case "bread":
    case "fresh bread":
      return "artisanBread";
    case "yak milk":
      return "yakMilk";
    case "alpine cheese":
      return "alpineCheese";
    case "pine seeds":
      return "seedPinecone";
    case "iron nails":
      return "ironNails";
    case "warmth tea":
    case "herbal tea":
      return "warmthTea";
    case "frost potato":
      return "frostPotato";
    case "mountain berries":
      return "mountainBerries";
    case "forest mushroom":
      return "forestMushroom";
    case "raw stone":
      return "rawStone";
    case "coal":
    case "coal chunk":
      return "coalChunk";
    case "copper ore":
      return "copperOre";
    case "iron ore":
      return "ironOre";
    case "iron ingot":
      return "ironIngot";
    case "silver ore":
      return "silverOre";
    case "gold ore":
      return "goldOre";
    case "gold ingot":
      return "goldIngot";
    case "ice crystal":
    case "frost crystal":
      return "iceCrystal";
    case "raw diamond":
    case "diamond":
      return "rawDiamond";
    case "ancient relic":
    case "relic":
      return "ancientRelic";
    case "frost mint":
      return "frostMint";
    case "winter cabbage":
    case "cabbage":
      return "winterCabbage";
    case "alpine pumpkin":
    case "pumpkin":
      return "alpinePumpkin";
    case "butter":
    case "butter churn":
    case "churned butter":
    case "yak butter":
      return "churnedButter";
    default: {
      const normalized = normalizeItemLookupKey(clean);

      return DYNAMIC_ICON_LABEL_MAP.get(normalized) ?? null;
    }
  }
}

export function formatPerformedActionTag(
  tool: PerformedChatActionPayload["tool"],
): string {
  switch (tool) {
    case "SEND_MONEY_TO_NPC":
      return "TRANSFER";
    case "SEND_MONEY_TO_PLAYER":
      return "GIFT";
    case "REQUEST_FROM_PLAYER":
      return "REQUEST";
    case "CHANGE_OCCUPATION":
      return "OCCUPATION";
    case "JOIN_MOVEMENT":
      return "MOVEMENT";
    case "INSPECT_SELF":
    case "INSPECT_NPC":
      return "INSPECT";
    case "INSPECT_ALL_NPCS":
      return "TOWN ROSTER";
    case "INSPECT_MARKET_GOODS":
      return "MARKET SCAN";
    case "START_RELATIONSHIP":
      return "ROMANCE";
    case "PROPOSE_MARRIAGE":
      return "WEDDING";
    case "HAVE_OFFSPRING":
      return "FAMILY";
    case "COMMISSION_BUILDER":
      return "BUILDER";
    case "MESSAGE_AGENT":
      return "AGENT CHAT";
    case "APPROACH_AND_CHAT":
      return "APPROACH";
    case "MINE_ECHO_CAVE":
      return "MINING";
    case "LEAD_MINING_EXPEDITION":
      return "EXPEDITION";
    case "REPAIR_PICKAXE":
      return "TOOL REPAIR";
    case "COMBINE_AND_SELL":
      return "CRAFT & SELL";
    case "FARM_VALLEY_CROP":
      return "FARMING";
    case "TRADE_ON_MARKETPLACE":
      return "MARKETPLACE";
    case "PROPOSE_BARTER_SWAP":
      return "BARTER";
    case "POST_JOB_OFFER":
      return "JOB OFFER";
    case "MANAGE_BUSINESS_STAFF":
      return "STAFFING";
    case "MANAGE_COTTAGE_RENTAL":
      return "LANDLORD";
    case "ENACT_MAYOR_GOVERNANCE":
      return "MAYOR DECREE";
    case "COMMIT_HEIST":
      return "HEIST";
    case "PICKPOCKET_TARGET":
      return "PICKPOCKET";
    case "PAY_CRIME_BAIL":
      return "BAIL PAID";
    case "DECLARE_MAYOR_CANDIDACY":
      return "CANDIDACY";
    case "CAMPAIGN_TO_NEIGHBOR":
      return "CAMPAIGN";
    case "ANNOUNCE_TO_TOWN":
      return "TOWN FEED";
    case "ORGANIZE_PROTEST":
      return "PROTEST";
    case "VALLEY_BANK_LOAN":
      return "BANK LOAN";
    case "BUY_FROM_MARKETPLACE":
      return "MARKET BUY";
    case "ADJUST_SELLING_PRICE":
      return "PRICE UPDATE";
    case "REQUEST_PERSONAL_LOAN":
      return "LOAN REQUEST";
    case "ASK_FOR_ADVICE":
      return "ADVICE";
    case "MAKE_FRIEND":
      return "FRIENDS";
  }
}

export function formatTownChannelCategoryLabel(
  category: TownChannelCategory,
): string {
  switch (category) {
    case "CANDIDACY":
      return "CANDIDACY";
    case "CAMPAIGN":
      return "CAMPAIGN";
    case "PROTEST":
      return "PROTEST";
    case "CONSTRUCTION":
      return "BUILD";
    case "WEDDING_INVITE":
      return "WEDDING";
    case "CULT_INVITE":
      return "FAITH";
    case "OCCUPATION_CHANGE":
      return "NEW JOB";
    case "ELECTION_RESULT":
      return "ELECTION";
    case "TOWN_DECREE":
      return "DECREE";
    case "OBITUARY":
      return "OBITUARY";
    case "JOB_OFFER":
      return "JOB OFFER";
    case "WANTED_ALERT":
      return "WANTED";
    case "MARKET_TRADE":
      return "MARKET";
    case "GENERAL":
      return "TOWN";
  }
}

export interface CottageRentalDisplaySummary {
  readonly badgeLabel: string;
  readonly ownerName: string;
  readonly effectiveTenants: number;
  readonly rentPerTenantFc: number;
  readonly totalCycleRentFc: number;
}

export function computeCottageRentalDisplaySummary(input: {
  readonly playerOwned: boolean;
  readonly playerRentedOut: boolean;
  readonly localRentPerTenantFc: number;
  readonly fallbackOwnerDisplay: string;
  readonly residentTenantCount: number;
  readonly totalOccupantCount: number;
  readonly serverLease: ServerNpcCottageLeasePayload | null;
}): CottageRentalDisplaySummary {
  const effectiveTenants = input.playerOwned
    ? Math.max(input.residentTenantCount, input.playerRentedOut ? 2 : 0)
    : input.serverLease !== null
      ? Math.max(
          input.residentTenantCount,
          input.serverLease.tenantNpcIds.length,
        )
      : input.residentTenantCount;

  const rentPerTenantFc = input.playerOwned
    ? input.localRentPerTenantFc
    : (input.serverLease?.rentPerTenantFc ?? input.localRentPerTenantFc);

  const totalCycleRentFc = effectiveTenants * rentPerTenantFc;

  const isTownHallLease =
    input.serverLease !== null &&
    input.serverLease.landlordNpcId === "TOWN_HALL";

  const ownerName = input.playerOwned
    ? "Koda (You)"
    : isTownHallLease
      ? input.serverLease?.landlordName.includes("Valley Bank")
        ? input.serverLease.landlordName
        : input.fallbackOwnerDisplay
      : (input.serverLease?.landlordName ?? input.fallbackOwnerDisplay);

  const badgeLabel = input.playerOwned
    ? input.playerRentedOut
      ? "RENTED OUT"
      : "YOUR HOME"
    : isTownHallLease
      ? "TOWN HALL"
      : input.serverLease !== null && effectiveTenants > 0
        ? "NPC LEASED"
        : `${input.totalOccupantCount}/4 RESIDENTS`;

  return {
    badgeLabel,
    ownerName,
    effectiveTenants,
    rentPerTenantFc,
    totalCycleRentFc,
  };
}
