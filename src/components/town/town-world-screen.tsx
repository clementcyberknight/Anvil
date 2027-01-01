import * as Haptics from "expo-haptics";
import { Image } from "expo-image";
import { useRouter } from "expo-router";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { Pressable, StyleSheet, Text, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";

import {
  AtlasIconSprite,
  HeroOutfitPortrait,
  VillagerSpritePortrait,
} from "@/components/town/atlas-sprite";
import { BuildingEditBar } from "@/components/town/building-edit-bar";
import {
    BuildingFocusCard,
    type HeistTargetContext,
} from "@/components/town/building-focus-card";
import { GreenhouseFarmModal } from "@/components/town/greenhouse-farm-modal";
import { WindmillGrinderModal } from "@/components/town/windmill-grinder-modal";
import { AltarOfferingModal } from "@/components/town/altar-offering-modal";
import {
    getReligionStateRpc,
    resolveReligionIdForSprite,
    type ReligionId,
    type TownReligionSnapshot,
} from "@/lib/sync/religion-sync";
import { LivestockRanchModal } from "@/components/town/livestock-ranch-modal";
import { type HeldTool, HeroPouchHud } from "@/components/town/hero-pouch-hud";
import { IncomingNpcBanner } from "@/components/town/incoming-npc-banner";
import { shouldShowHomeTownNotifications } from "@/game/town-notification-guard";
import { MiningExpeditionPanel } from "@/components/town/mining-expedition-panel";
import { HospitalSurvivalModal } from "@/components/town/hospital-survival-modal";
import { OutlawHeistPanel } from "@/components/town/outlaw-heist-panel";
import { RivalRaidScreen } from "@/components/town/rival-raid-screen";
import { ServerConnectionGate } from "@/components/town/server-connection-gate";
import {
    DayPhaseChip,
    SurvivalHudPill,
} from "@/components/town/survival-hud-pill";
import {
    TownHallModal,
    type TownHallTab,
} from "@/components/town/town-hall-modal";
import {
    type NodeCooldownEntry,
    type RemoteVisitorPresence,
    TownMapCanvas,
} from "@/components/town/town-map-canvas";
import { ValleyBankModal } from "@/components/town/valley-bank-modal";
import {
    type ChatEconomicDelta,
    VillagerChatModal,
} from "@/components/town/villager-chat-modal";
import { VillagerFocusCard } from "@/components/town/villager-focus-card";
import { WalletSettingsModal } from "@/components/town/wallet-settings-modal";
import { FishingMinigameModal } from "@/components/town/fishing-minigame-modal";
import { TimberSwingModal } from "@/components/town/timber-swing-modal";
import { CraftTimingModal } from "@/components/town/craft-timing-modal";
import { BuilderFramingModal } from "@/components/town/builder-framing-modal";
import { DoctorTriageModal } from "@/components/town/doctor-triage-modal";
import { BankUnderwritingModal } from "@/components/town/bank-underwriting-modal";
import { GuardPatrolModal } from "@/components/town/guard-patrol-modal";
import { WorkCounterModal } from "@/components/town/work-counter-modal";
import { submitFishingCatchRpc } from "@/lib/sync/fishing-sync";
import { resolveIncomingApproachOffer } from "@/lib/sync/npc-approach-offer";
import {
  setBuildingTaxRateRpc,
  type TownTravellerMetricsPayload,
  type TravellerPresence,
} from "@/lib/sync/travellers-sync";
import {
  rushBuildingUpgradeRpc,
  upgradeBuildingRpc,
} from "@/lib/sync/building-upgrade-sync";
import type { CraftStationMode } from "@/lib/sync/occupation-minigames-sync";
import {
    depositWorkPouchRpc,
    fetchWorkPouchRpc,
    type WorkPouchSyncPayload,
} from "@/lib/sync/work-pouch-sync";
import { WOOD_THEME } from "@/components/town/wood-theme";
import {
    markCottagePlayerOwned,
} from "@/game/building-catalog";
import {
    loadBusinessLedger,
    markBusinessPlayerOwned,
    runTownSixHourPaydayCycle,
} from "@/game/business-payroll";
import {
    adjustVillagerWalletCoins,
    borrowPlayerBankLoan,
    depositPlayerSavings,
    hydratePlayerCreditLedgerFromBackend,
    hydrateSingleVillagerCreditFromIntent,
    hydrateVillagerCreditsFromBackend,
    loadVillagerWalletCoins,
    recordPlayerEarning,
    recordPlayerSpending,
    setDynamicBankRatesFromEconomy,
} from "@/game/credit-bank";
import {
    hydratePouchFromServerBackpack,
    reconcileCmdAck,
    sanitizeServerCoins,
} from "@/game/wallet-reconciliation";
import {
    resolveVillagerIndexForAgent,
    type FriendOrChatAgentEntry,
} from "@/game/friends-chat-directory";
import {
    adjustPouchItem,
    applyServerEconomySnapshotPrices,
    CRAFT_RECIPES,
    CROP_DEFINITIONS,
    getCropGrowthProgress,
    getEconomyItem,
    getLiveItemBuyPrice,
    getLiveItemSellPrice,
    getMobileFoodNutrition,
    getPouchQty,
    type PouchEntry,
    VALLEY_WORLD_NODES,
    type ValleyPlantedCrop,
} from "@/game/economy-engine";
import type { GameIconKey } from "@/game/icon-atlas";
import type {
    RaidOutcomeSummary,
    RivalTownBlueprint,
} from "@/game/raid-engine";
import { renamePlayerAccountRpc } from "@/lib/sync/player-profile-sync";
import { sanitizePlayerUsername } from "@/lib/sync/player-username";
import {
    computeClientCommunityPlantFeeFc,
    GREENHOUSE_CROP_DEFINITIONS,
    GREENHOUSE_PLOT_UNLOCK_COST_FC,
    type GreenhouseFarmState,
} from "@/game/greenhouse-farm";
import {
    type LivestockRanchState,
    RANCH_ANIMAL_DEFINITIONS,
} from "@/game/livestock-ranch";
import {
    loadGreenhouseFarmState,
    saveGreenhouseFarmState,
} from "@/lib/sync/greenhouse-storage";
import {
    breedRanchPenRpc,
    butcherAdultFromPenRpc,
    claimGreenhousePassiveRpc,
    collectRanchPenRpc,
    feedRanchPenRpc,
    fetchGreenhouseStateRpc,
    fetchRanchStateRpc,
    harvestGreenhouseRpc,
    loadCachedLivestockRanchState,
    placeLivestockInPenRpc,
    plantGreenhousePlotRpc,
    saveCachedLivestockRanchState,
    sellAdultFromPenRpc,
    unlockGreenhousePlotRpc,
} from "@/lib/sync/homestead-sync";
import type {
    RanchBackpack,
    RanchRpcSuccessBase,
} from "@/lib/sync/ranch-rpc";
import { findWellClusteredBuildingBlock } from "@/game/cluster-placement";
import type { HeroOutfitKey } from "@/game/hero-outfit-atlas";
import { buildLivePlayerRaidBlueprint } from "@/game/raid-engine";
import {
    computeSeasonalClockState,
    deleteValleyCrop,
    deleteValleyCropAtTile,
    deleteValleyTile,
    deleteValleyTree,
    loadFounderCoins,
    loadOrInitSeasonEpochMs,
    loadPlayerName,
    loadPlayerOutfit,
    loadPouchEntries,
    loadTownGovernance,
    loadValleyBuildings,
    loadValleyCrops,
    loadValleyProps,
    loadValleyTiles,
    loadValleyTrees,
    replaceValleyProps,
    resetAllLocalTownData,
    saveFounderCoins,
    savePlayerName,
    savePlayerOutfit,
    saveSeasonEpochMs,
    savePouchEntries,
    saveTownGovernance,
    SEASON_DURATION_MS,
    type StoredValleyTile,
    upsertValleyBuilding,
    upsertValleyProp,
    upsertValleyTile,
    upsertValleyTree,
} from "@/game/town-db";
import {
    announceNewBuildingJobOpenings,
    loadNpcRoleOverride,
    loadPlayerOccupation,
    parseValidOccupationRole,
    resolvePlayerRoleRow,
    saveNpcRoleOverride,
    savePlayerOccupation,
} from "@/game/labor-market";
import {
    applySeasonalBarracksUpkeep,
    type ArmyUnitKey,
    canHoldSummerElection,
    computeProjectedApproval,
    countEconomyBuildings,
    type ElectionBallotResult,
    getArmyUnitSpec,
    getRaidCommandRules,
    getTotalWarbandCount,
    getUnitTrainingCoinCost,
    MAX_BUSINESS_TAX_PCT,
    MIN_BUSINESS_TAX_PCT,
    type OfficeHolder,
    resolveVillagerForOfficeHolder,
    runTownElection,
    type TownGovernanceState,
    type WarbandSlot,
} from "@/game/town-governance";
import {
    buildResidentialTownVillagers,
    resolveVillagerPortraitRoleRow,
    type ServerPolylineWaypoint,
    type StreetNodeId,
    TOWN_STREET_NODES,
    TOWN_VILLAGERS,
    type TownVillagerProfile,
    type VillagerInventoryItem,
} from "@/game/town-villagers";
import {
    type BuildingFacing,
    canPlaceBuildingOnBlock,
    canPlacePropAtBlock,
    computeConnectingPathTiles,
    computeNextValleyTreeWakeupMs,
    computeTownPopulationCap,
    countResidentialBuildings,
    getBuildingDoorTile,
    getBuildingTileBounds,
    getDefaultBuildingDrawWidth,
    getTreeGrowthProgress,
    getWellPropTileBounds,
    isFarFromVillageCenter,
    isLakeTile,
    isPlazaWellTile,
    isTileBlockedForLandEdit,
    RESIDENTIAL_COTTAGE_COST_FC,
    RESIDENTS_PER_RESIDENTIAL_BUILDING,
    STARTER_RESIDENTIAL_BUILDINGS,
    type StoredValleyBuilding,
    type TilePoint,
    type TownBuildingSpriteKey,
    VALLEY_BORDER_X,
    VALLEY_BORDER_Y,
    VALLEY_BUILDING_LABELS,
    VALLEY_PLAZA_CENTER,
    VALLEY_TILE_PX,
    VALLEY_TREE_GROW_MS,
    type ValleyPlantedTree,
    type ValleyPropPlacement,
    type ValleyPropSpriteKey,
} from "@/game/valley-zones";
import {
    MAX_TOTAL_VALLEY_TREES,
    WILDERNESS_REFOREST_INTERVAL_MS,
    WILDERNESS_SPAWNS_PER_TICK,
    canSpawnWildernessSapling,
    resolveValleyTreeChopYield,
} from "@/game/wilderness-trees";
import {
    VILLAGER_ROLE_LABEL,
    VILLAGER_ROLE_ROW,
    type VillagerRoleKey,
} from "@/game/villager-atlas";
import {
    AnvilMultiplexedSyncClient,
    type BackendPricingItemId,
    backendItemToClientIcon,
    clientIconToBackendItem,
    type ElectionPollStatePayload,
    fetchTownCrimeReport,
    type IncomingNpcApproachPayload,
    type LiveVillagerOverlay,
    type VillagerChatOffer,
    loadLastTownSeq,
    loadOutboxQueue,
    loadStoredAccountMeta,
    type MayorContenderPayload,
    type MiningRpcResult,
    type MiningStatePayload,
    type PlayerCrimeRpcResult,
    type PlayerCrimeStatePayload,
    type TownCrimeReportPayload,
    type MunicipalLoanPurpose,
    type NpcConstructionSummary,
    type ServerBusinessLedgerPayload,
    type ServerNpcCottageLeasePayload,
    type ServerSeasonStatePayload,
    type TownChannelPostPayload,
    type TownMunicipalFinancePayload,
    type TownSocialSnapshotPayload,
    type WeddingAnnouncedPayload,
} from "@/lib/anvil-live-sync";
import { ensureLocalSuiWallet } from "@/lib/sui-wallet";
import {
    collectCottageRentRpc,
    donateCampaignSupplyRpc,
    setBankInterestRateRpc,
    setFoodTaxRateRpc,
    setRentTaxRateRpc,
    setTownTaxRateRpc,
    switchPlayerOccupationRpc,
    trainArmyUnitRpc,
} from "@/lib/sync/governance-sync";
import {
    buyShopShelfItemRpc,
    type ClientShopSupplyState,
    type ClientVipContractOffer,
    depositShopInputRpc,
    fetchShopSupplyRpc,
    fulfillVipContractRpc,
    serveWorkCounterTicketRpc,
    toggleShopAutoBuyRpc,
} from "@/lib/sync/shop-supply-sync";
import {
    computeLocalDayCycle,
    type DeathAlertPayload,
    eatFoodRpc,
    hospitalHealRpc,
    type PlayerSurvivalPayload,
    resetTombstonedTownRpc,
    reviveAtHospitalRpc,
    type SurvivalSnapshotPayload,
} from "@/lib/sync/survival-sync";

function mapConstructionSpriteKey(
  rawKey: string,
): TownBuildingSpriteKey {
  switch (rawKey) {
    case "townHall":
    case "TOWN_HALL":
      return "townHall";
    case "policeStation":
    case "POLICE_STATION":
      return "policeStation";
    case "outlawHideout":
    case "OUTLAW_HIDEOUT":
      return "outlawHideout";
    case "hospital":
    case "HOSPITAL":
      return "hospital";
    case "greenhouse":
    case "GREENHOUSE":
      return "greenhouse";
    case "livestockRanch":
    case "LIVESTOCK_RANCH":
      return "livestockRanch";
    case "guardWatchtower":
    case "WATCHTOWER":
      return "guardWatchtower";
    case "snowballCatapult":
    case "SNOWBALL_CATAPULT":
      return "snowballCatapult";
    case "iceTrap":
    case "ICE_TRAP":
      return "iceTrap";
    case "barracks":
    case "BARRACKS":
      return "barracks";
    case "hotel":
    case "HOTEL":
      return "hotel";
    case "bank":
    case "BANK":
      return "bank";
    case "blacksmith":
    case "BLACKSMITH":
      return "blacksmith";
    case "minehead":
    case "MINEHEAD":
      return "minehead";
    case "tradePost":
    case "MARKET_STALL":
      return "tradePost";
    case "yetiLodge":
    case "YETI_LODGE":
      return "yetiLodge";
    case "bakery":
    case "BAKERY":
      return "bakery";
    case "windmill":
    case "WINDMILL":
      return "windmill";
    case "sawmill":
    case "SAWMILL":
      return "sawmill";
    case "builderShop":
    case "BUILDER_CAMP":
      return "builderShop";
    case "yakBarn":
    case "YAK_BARN":
      return "yakBarn";
    case "cheeseCellar":
    case "CHEESE_CELLAR":
      return "cheeseCellar";
    case "fishingPier":
    case "FISHING_PIER":
      return "fishingPier";
    case "smokehouse":
    case "SMOKEHOUSE":
      return "smokehouse";
    case "altarFrost":
    case "ALTAR_FROST":
      return "altarFrost";
    case "altarHearth":
    case "ALTAR_HEARTH":
      return "altarHearth";
    case "altarPine":
    case "ALTAR_PINE":
      return "altarPine";
    case "cottage":
    case "COTTAGE":
      return "cottage";
    default: {
      const norm = rawKey.replace(/[^a-z0-9]/gi, "").toLowerCase();

      switch (norm) {
        case "townhall":
          return "townHall";
        case "policestation":
          return "policeStation";
        case "outlawhideout":
          return "outlawHideout";
        case "hospital":
          return "hospital";
        case "greenhouse":
        case "communitygreenhouse":
          return "greenhouse";
        case "livestockranch":
          return "livestockRanch";
        case "guardwatchtower":
        case "watchtower":
          return "guardWatchtower";
        case "snowballcatapult":
        case "catapult":
          return "snowballCatapult";
        case "icetrap":
        case "trap":
          return "iceTrap";
        case "barracks":
        case "garrison":
          return "barracks";
        case "hotel":
          return "hotel";
        case "bank":
          return "bank";
        case "blacksmith":
          return "blacksmith";
        case "minehead":
        case "mine":
          return "minehead";
        case "tradepost":
        case "marketstall":
        case "marketplace":
          return "tradePost";
        case "yetilodge":
          return "yetiLodge";
        case "bakery":
          return "bakery";
        case "windmill":
          return "windmill";
        case "sawmill":
          return "sawmill";
        case "buildershop":
        case "buildercamp":
          return "builderShop";
        case "yakbarn":
          return "yakBarn";
        case "cheesecellar":
          return "cheeseCellar";
        case "fishingpier":
          return "fishingPier";
        case "smokehouse":
          return "smokehouse";
        case "altarfrost":
        case "frostshrine":
          return "altarFrost";
        case "altarhearth":
          return "altarHearth";
        case "altarpine":
          return "altarPine";
        default:
          return "cottage";
      }
    }
  }
}

function parseWireFacing(raw: string | number | undefined): BuildingFacing {
  if (raw === 1 || raw === "1" || raw === "LEFT") {
    return 1;
  }

  if (raw === 2 || raw === "2") {
    return 2;
  }

  if (raw === 3 || raw === "3") {
    return 3;
  }

  return 0;
}

function parseWirePropSpriteKey(raw: string): ValleyPropSpriteKey {
  if (raw === "stoneWell" || raw === "streetLantern" || raw === "signpost") {
    return raw;
  }

  return "streetLantern";
}

function formatInGameDateLabel(
  season: "WINTER" | "SUMMER",
  cycleNumber: number,
  remainingMs: number,
): string {
  const elapsedRatio =
    1 - Math.max(0, Math.min(1, remainingMs / SEASON_DURATION_MS));

  const year = Math.max(1, Math.floor((cycleNumber - 1) / 2) + 1);
  const dayOfSeason = Math.max(1, Math.min(30, Math.floor(elapsedRatio * 30) + 1));
  const seasonLabel = season === "WINTER" ? "Winter" : "Summer";

  return `${seasonLabel} · Yr ${year} · Day ${dayOfSeason}`;
}

const WORK_OCCUPATION_SPRITE_MAP: Readonly<
  Partial<Record<VillagerRoleKey, TownBuildingSpriteKey>>
> = {
  baker: "bakery",
  blacksmith: "blacksmith",
  builder: "builderShop",
  lumberjack: "sawmill",
  miller: "windmill",
  farmer: "greenhouse",
  rancher: "livestockRanch",
  angler: "fishingPier",
  miner: "minehead",
  banker: "bank",
  police: "policeStation",
  doctor: "hospital",
  criminal: "outlawHideout",
};

const CROP_STAGE_THRESHOLDS: readonly number[] = [0.18, 0.55, 1];
const WILDERNESS_MIN_BUILDING_DIST_TILES = 5;

function findWildernessTreeSpawnTile(
  buildings: readonly StoredValleyBuilding[],
  valleyTiles: readonly StoredValleyTile[],
  plantedTrees: readonly ValleyPlantedTree[],
): { readonly tileX: number; readonly tileY: number } | null {
  const centerTx = 110;
  const centerTy = 198;

  // Precompute occupied custom tiles & tree exclusion zones once into O(1) integer Set
  const occupiedKeys = new Set<number>();

  for (let i = 0; i < valleyTiles.length; i += 1) {
    occupiedKeys.add(valleyTiles[i].tileY * 1024 + valleyTiles[i].tileX);
  }

  for (let i = 0; i < plantedTrees.length; i += 1) {
    const t = plantedTrees[i];

    for (let dy = -2; dy <= 2; dy += 1) {
      for (let dx = -2; dx <= 2; dx += 1) {
        occupiedKeys.add((t.tileY + dy) * 1024 + (t.tileX + dx));
      }
    }
  }

  // Precompute padded building bounds once (zero per-attempt bound recomputation)
  const buildingBoxes: {
    readonly minTx: number;
    readonly maxTx: number;
    readonly minTy: number;
    readonly maxTy: number;
  }[] = [];

  for (let i = 0; i < buildings.length; i += 1) {
    const b = getBuildingTileBounds(buildings[i]);

    buildingBoxes.push({
      minTx: b.minTx - WILDERNESS_MIN_BUILDING_DIST_TILES,
      maxTx: b.maxTx + WILDERNESS_MIN_BUILDING_DIST_TILES,
      minTy: b.minTy - WILDERNESS_MIN_BUILDING_DIST_TILES,
      maxTy: b.maxTy + WILDERNESS_MIN_BUILDING_DIST_TILES,
    });
  }

  for (let attempt = 0; attempt < 40; attempt += 1) {
    const angle = Math.random() * Math.PI * 2;
    const radius = 10 + Math.random() * 18;
    const tx = Math.round(centerTx + Math.cos(angle) * radius);
    const ty = Math.round(centerTy + Math.sin(angle) * radius);

    if (
      tx < 6 ||
      tx > 218 ||
      ty < 6 ||
      ty > 394 ||
      occupiedKeys.has(ty * 1024 + tx) ||
      isLakeTile(tx, ty) ||
      isTileBlockedForLandEdit(tx, ty)
    ) {
      continue;
    }

    let tooCloseToBuilding = false;

    for (let i = 0; i < buildingBoxes.length; i += 1) {
      const box = buildingBoxes[i];

      if (
        tx >= box.minTx &&
        tx <= box.maxTx &&
        ty >= box.minTy &&
        ty <= box.maxTy
      ) {
        tooCloseToBuilding = true;
        break;
      }
    }

    if (!tooCloseToBuilding) {
      return { tileX: tx, tileY: ty };
    }
  }

  return null;
}

function getNowMs(): number {
  return Date.now();
}

function triggerLightHaptic(): void {
  if (process.env.EXPO_OS === "web") {
    return;
  }

  void Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
}

function triggerMediumHaptic(): void {
  if (process.env.EXPO_OS === "web") {
    return;
  }

  void Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Medium);
}

function computeNextWorldWakeupMs(
  trees: readonly ValleyPlantedTree[],
  crops: readonly ValleyPlantedCrop[],
  tiles: readonly StoredValleyTile[],
  cooldowns: readonly NodeCooldownEntry[],
  buildings: readonly StoredValleyBuilding[],
  nowMs: number,
): number | null {
  let nextMs = computeNextValleyTreeWakeupMs(trees, nowMs);

  for (let i = 0; i < crops.length; i += 1) {
    const crop = crops[i];
    const span = crop.matureAtMs - crop.plantedAtMs;

    if (span <= 0) {
      continue;
    }

    for (let s = 0; s < CROP_STAGE_THRESHOLDS.length; s += 1) {
      const stageMs = crop.plantedAtMs + span * CROP_STAGE_THRESHOLDS[s];

      if (stageMs > nowMs && (nextMs === null || stageMs < nextMs)) {
        nextMs = stageMs;
      }
    }
  }

  for (let i = 0; i < tiles.length; i += 1) {
    const tile = tiles[i];

    if (tile.kind !== "FARM_SOIL" || tile.refreezeAtMs === null) {
      continue;
    }

    const warnAt = tile.refreezeAtMs - 25_000;

    if (warnAt > nowMs && (nextMs === null || warnAt < nextMs)) {
      nextMs = warnAt;
    }

    if (
      tile.refreezeAtMs > nowMs &&
      (nextMs === null || tile.refreezeAtMs < nextMs)
    ) {
      nextMs = tile.refreezeAtMs;
    }
  }

  for (let i = 0; i < cooldowns.length; i += 1) {
    const readyAt = cooldowns[i].readyAtMs;

    if (readyAt > nowMs && (nextMs === null || readyAt < nextMs)) {
      nextMs = readyAt;
    }
  }

  const BUILD_MILESTONES: readonly number[] = [0.33, 0.66, 1];

  for (let i = 0; i < buildings.length; i += 1) {
    const b = buildings[i];
    const doneAt = b.constructionCompletedAtMs;

    if (doneAt === undefined || doneAt === null || doneAt <= nowMs) {
      continue;
    }

    const startAt = b.constructionStartedAtMs ?? doneAt - 15_000;
    const span = doneAt - startAt;

    if (span <= 0) {
      continue;
    }

    for (let m = 0; m < BUILD_MILESTONES.length; m += 1) {
      const milestoneMs = startAt + span * BUILD_MILESTONES[m];

      if (milestoneMs > nowMs && (nextMs === null || milestoneMs < nextMs)) {
        nextMs = milestoneMs;
      }
    }
  }

  return nextMs;
}

function resolveServerPouchIcon(backendItemId: string): GameIconKey | null {
  // SAFETY: server backpack keys are validated BackendPricingItemId values
  return backendItemToClientIcon(backendItemId as BackendPricingItemId);
}

const SCOUT_RETURN_HOME_ICON_SOURCE = require("@/assets/resource-asset/compiled/icon-scout-return-home.webp");
const SCOUT_ATTACK_RAID_ICON_SOURCE = require("@/assets/resource-asset/compiled/icon-scout-attack-raid.webp");

export function TownWorldScreen() {
  const router = useRouter();
  const insets = useSafeAreaInsets();

  const [seasonEpochMs, setSeasonEpochMs] = useState<number>(() =>
    loadOrInitSeasonEpochMs(),
  );

  const [serverSeasonState, setServerSeasonState] =
    useState<ServerSeasonStatePayload | null>(null);

  const [coins, setCoins] = useState<number>(() => loadFounderCoins());

  const [playerName, setPlayerName] = useState<string>(() => loadPlayerName());

  const [playerOutfit, setPlayerOutfit] = useState<HeroOutfitKey>(() =>
    loadPlayerOutfit(),
  );

  const [pouchEntries, setPouchEntries] = useState<PouchEntry[]>(() =>
    loadPouchEntries(),
  );

  const [miningState, setMiningState] = useState<MiningStatePayload | null>(
    null,
  );

  const [crimeReport, setCrimeReport] = useState<TownCrimeReportPayload | null>(
    null,
  );

  const crimeReportRef = useRef<TownCrimeReportPayload | null>(null);
  const focusedBuildingSpriteRef = useRef<TownBuildingSpriteKey | null>(null);
  const isDonatingSupplyRef = useRef<boolean>(false);

  const [playerCrimeState, setPlayerCrimeState] =
    useState<PlayerCrimeStatePayload | null>(null);

  const isPlayerJailed = playerCrimeState?.isJailed === true;

  const [crimePanelOpen, setCrimePanelOpen] = useState<boolean>(false);

  const [crimeTargetStore, setCrimeTargetStore] =
    useState<HeistTargetContext | null>(null);

  const [miningPanelOpen, setMiningPanelOpen] = useState<boolean>(false);

  const [governance, setGovernance] = useState<TownGovernanceState>(() =>
    loadTownGovernance(),
  );

  const [buildings, setBuildings] = useState<StoredValleyBuilding[]>(() =>
    loadValleyBuildings(),
  );

  const [valleyProps, setValleyProps] = useState<ValleyPropPlacement[]>(() =>
    loadValleyProps(),
  );

  const [editingBuilding, setEditingBuilding] =
    useState<StoredValleyBuilding | null>(null);

  const [editingProp, setEditingProp] =
    useState<ValleyPropPlacement | null>(null);

  const pendingBuildCostFc = RESIDENTIAL_COTTAGE_COST_FC;

  const [playerOccupation, setPlayerOccupation] = useState<VillagerRoleKey>(
    () => loadPlayerOccupation(),
  );

  const playerOccupationRef = useRef<VillagerRoleKey>(playerOccupation);

  useEffect(() => {
    playerOccupationRef.current = playerOccupation;
  }, [playerOccupation]);

  const [heroWorkplaceTarget, setHeroWorkplaceTarget] = useState<{
    readonly worldX: number;
    readonly worldY: number;
    readonly seq: number;
  } | null>(null);

  const [laborMarketTick, setLaborMarketTick] = useState<number>(0);

  const [valleyTiles, setValleyTiles] = useState<StoredValleyTile[]>(() =>
    loadValleyTiles(buildings, valleyProps).filter((t) => t.kind !== "FARM_SOIL"),
  );

  const [greenhouseOpen, setGreenhouseOpen] = useState<boolean>(false);

  const [activeGreenhouseId, setActiveGreenhouseId] =
    useState<string>("bld_greenhouse");

  const [greenhouseFarm, setGreenhouseFarm] = useState<GreenhouseFarmState>(
    () => loadGreenhouseFarmState(),
  );

  const [ranchOpen, setRanchOpen] = useState<boolean>(false);

  const [activeRanchId, setActiveRanchId] =
    useState<string>("bld_livestock_ranch");

  const [ranchState, setRanchState] = useState<LivestockRanchState>(() =>
    loadCachedLivestockRanchState(),
  );

  const [activeRaidLockdown, setActiveRaidLockdown] = useState<{
    readonly attackerName: string;
    readonly endsAtMs: number;
    readonly shelteredCount: number;
    readonly announcementBody: string;
  } | null>(null);

  const [plantedTrees, setPlantedTrees] = useState<ValleyPlantedTree[]>(() =>
    loadValleyTrees(),
  );

  const [plantedCrops, setPlantedCrops] = useState<ValleyPlantedCrop[]>(() =>
    loadValleyCrops(),
  );

  const [heldTool, setHeldTool] = useState<HeldTool>({ kind: "HAND" });
  const [nodeCooldowns, setNodeCooldowns] = useState<NodeCooldownEntry[]>([]);
  const [nowMs, setNowMs] = useState<number>(() => Date.now());

  const [focusedVillagerIndex, setFocusedVillagerIndex] = useState<
    number | null
  >(null);

  const [focusedBuildingId, setFocusedBuildingId] = useState<string | null>(
    null,
  );

  const [isPlacingNewCottage, setIsPlacingNewCottage] =
    useState<boolean>(false);

  const [townHallOpen, setTownHallOpen] = useState<boolean>(false);
  const [townHallTab, setTownHallTab] = useState<TownHallTab>("POLICY");

  const [lastElection, setLastElection] = useState<ElectionBallotResult | null>(
    null,
  );

  const [activeRaidTown, setActiveRaidTown] =
    useState<RivalTownBlueprint | null>(null);

  const [toastMessage, setToastMessage] = useState<string | null>(null);
  const toastTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  const [liveConnected, setLiveConnected] = useState<boolean>(false);

  const [homeTownId] = useState<string>(
    () => loadStoredAccountMeta().homeTownId,
  );

  const [activeTownId, setActiveTownId] = useState<string>(
    () => loadStoredAccountMeta().visitingTownId,
  );

  const [lastSeq, setLastSeq] = useState<number>(() =>
    loadLastTownSeq(loadStoredAccountMeta().visitingTownId),
  );

  const [outboxCount, setOutboxCount] = useState<number>(
    () => loadOutboxQueue().length,
  );

  const [focusedOverlay, setFocusedOverlay] = useState<
    LiveVillagerOverlay | undefined
  >(undefined);

  const [townHallNpcIdByIndex, setTownHallNpcIdByIndex] = useState<
    ReadonlyMap<number, string>
  >(() => new Map());

  const [walletSettingsOpen, setWalletSettingsOpen] = useState<boolean>(false);
  const [bankOpen, setBankOpen] = useState<boolean>(false);
  const [hudSheetOpen, setHudSheetOpen] = useState<boolean>(false);

  const [chatVillagerIndex, setChatVillagerIndex] = useState<number | null>(
    null,
  );

  const [chatInitialMessage, setChatInitialMessage] = useState<
    string | undefined
  >(undefined);

  const [chatInitialOffer, setChatInitialOffer] = useState<
    VillagerChatOffer | undefined
  >(undefined);

  const [incomingNpcApproach, setIncomingNpcApproach] =
    useState<IncomingNpcApproachPayload | null>(null);

  const [socialSnapshot, setSocialSnapshot] =
    useState<TownSocialSnapshotPayload | null>(null);

  const [religionSnapshot, setReligionSnapshot] =
    useState<TownReligionSnapshot | null>(null);

  useEffect(() => {
    if (!liveConnected) {
      return;
    }

    let cancelled = false;

    void getReligionStateRpc().then((res) => {
      if (
        !cancelled &&
        res.ok &&
        res.religionSnapshot !== undefined &&
        res.religionSnapshot !== null
      ) {
        setReligionSnapshot(res.religionSnapshot);
      }
    });

    return () => {
      cancelled = true;
    };
  }, [liveConnected, activeTownId]);

  const [municipalFinance, setMunicipalFinance] =
    useState<TownMunicipalFinancePayload | null>(null);

  const [serverBusinesses, setServerBusinesses] = useState<
    readonly ServerBusinessLedgerPayload[]
  >([]);

  const [serverCottageLeases, setServerCottageLeases] = useState<
    readonly ServerNpcCottageLeasePayload[]
  >([]);

  const [townChannelPosts, setTownChannelPosts] = useState<
    readonly TownChannelPostPayload[]
  >([]);

  const [electionPoll, setElectionPoll] =
    useState<ElectionPollStatePayload | null>(null);

  const [visitedTownIntel, setVisitedTownIntel] = useState<{
    readonly townName: string;
    readonly officeHolder: OfficeHolder;
    readonly officeHolderName: string;
    readonly taxRatePct: number;
    readonly treasuryFc: number;
  } | null>(null);

  const [visitedMayorModalOpen, setVisitedMayorModalOpen] =
    useState<boolean>(false);

  const activeTownIdRef = useRef<string>(activeTownId);

  useEffect(() => {
    activeTownIdRef.current = activeTownId;
  }, [activeTownId]);

  const [remoteVisitors, setRemoteVisitors] = useState<
    readonly RemoteVisitorPresence[]
  >([]);

  const [travellers, setTravellers] = useState<readonly TravellerPresence[]>(
    [],
  );

  const [travellerMetrics, setTravellerMetrics] =
    useState<TownTravellerMetricsPayload | null>(null);

  const [activeWedding, setActiveWedding] =
    useState<WeddingAnnouncedPayload | null>(null);

  const [activeWantedHeist, setActiveWantedHeist] = useState<{
    readonly criminalNpcId: string | null;
    readonly criminalName: string;
    readonly roleRow: number;
    readonly targetKind: "BANK" | "MERCHANT";
    readonly targetLabel: string;
    readonly stolenFc: number;
    readonly caught: boolean;
    readonly policeName: string | null;
    readonly villagerIndex: number | null;
  } | null>(null);

  useEffect(() => {
    if (activeWedding === null) {
      return;
    }

    const timer = setTimeout(() => {
      setActiveWedding(null);
    }, 25_000);

    return () => {
      clearTimeout(timer);
    };
  }, [activeWedding]);

  useEffect(() => {
    if (activeWantedHeist === null) {
      return;
    }

    const timer = setTimeout(() => {
      setActiveWantedHeist(null);
    }, 18_000);

    return () => {
      clearTimeout(timer);
    };
  }, [activeWantedHeist]);

  const [villagerInventories, setVillagerInventories] = useState<
    ReadonlyMap<string, readonly VillagerInventoryItem[]>
  >(() => new Map());

  const [villagerWalletTick, setVillagerWalletTick] = useState<number>(0);
  const [remoteBankError, setRemoteBankError] = useState<string | null>(null);

  const [survivalSnapshot, setSurvivalSnapshot] =
    useState<SurvivalSnapshotPayload | null>(null);

  const [hospitalOpen, setHospitalOpen] = useState<boolean>(false);
  const [hospitalBusy, setHospitalBusy] = useState<boolean>(false);

  const [activeShopSupply, setActiveShopSupply] =
    useState<ClientShopSupplyState | null>(null);

  const [activeShelfPricesFc, setActiveShelfPricesFc] = useState<
    Readonly<Record<string, number>>
  >({});

  const [vipContracts, setVipContracts] = useState<
    readonly ClientVipContractOffer[]
  >([]);

  const [workCounterTarget, setWorkCounterTarget] = useState<{
    readonly buildingId: string;
    readonly buildingKind: string;
    readonly role: VillagerRoleKey;
  } | null>(null);

  const [fishingModalTarget, setFishingModalTarget] = useState<{
    readonly buildingId: string;
    readonly buildingTitle: string;
  } | null>(null);

  const [timberSwingTarget, setTimberSwingTarget] = useState<{
    readonly buildingTitle: string;
    readonly tileX?: number;
    readonly tileY?: number;
    readonly treeId?: string;
  } | null>(null);

  const [craftTimingTarget, setCraftTimingTarget] = useState<{
    readonly buildingId: string;
    readonly buildingTitle: string;
    readonly stationMode: CraftStationMode;
  } | null>(null);

  const [builderFramingTarget, setBuilderFramingTarget] = useState<{
    readonly buildingTitle: string;
  } | null>(null);

  const [doctorTriageTarget, setDoctorTriageTarget] = useState<{
    readonly buildingTitle: string;
  } | null>(null);

  const [bankUnderwriteTarget, setBankUnderwriteTarget] = useState<{
    readonly buildingTitle: string;
  } | null>(null);

  const [guardPatrolTarget, setGuardPatrolTarget] = useState<{
    readonly buildingTitle: string;
  } | null>(null);

  const [workPouch, setWorkPouch] = useState<
    Readonly<Partial<Record<BackendPricingItemId, number>>>
  >({});

  const [workPouchEmployerBuildingId, setWorkPouchEmployerBuildingId] =
    useState<string | null>(null);

  const [workPouchEmployerLabel, setWorkPouchEmployerLabel] = useState<
    string | null
  >(null);

  const [isWorkHoursServer, setIsWorkHoursServer] = useState<boolean | null>(
    null,
  );

  const [morningShiftDismissedCycle, setMorningShiftDismissedCycle] = useState<
    number | null
  >(null);

  const [depositReminderDismissedQty, setDepositReminderDismissedQty] =
    useState<number | null>(null);

  const [windmillGrinderTarget, setWindmillGrinderTarget] = useState<{
    readonly buildingId: string;
    readonly buildingTitle: string;
  } | null>(null);

  const [altarTarget, setAltarTarget] = useState<{
    readonly buildingId: string;
    readonly religionId: ReligionId;
  } | null>(null);

  const [activeDeathAlert, setActiveDeathAlert] =
    useState<DeathAlertPayload | null>(null);

  const liveIntentBridgeRef = useRef<
    | ((
        villagerIndex: number,
        targetNodeId: StreetNodeId,
        isIndoors: boolean,
        durationMs: number,
        serverRoute?: readonly ServerPolylineWaypoint[],
        navVersion?: number,
      ) => void)
    | null
  >(null);

  const syncClientRef = useRef<AnvilMultiplexedSyncClient | null>(null);
  const layoutVersionRef = useRef<number>(0);
  const pendingOutgoingLayoutVersionRef = useRef<number>(0);
  const applyingServerLayoutRef = useRef<boolean>(false);
  const cmdSeqRef = useRef<number>(0);
  const lastSyncedBuildingSigRef = useRef<string>("");
  const lastSyncedTilesRef = useRef<Map<string, string>>(new Map());
  const lastSyncedPropSigRef = useRef<string>("");

  const seasonalClock =
    serverSeasonState !== null
      ? serverSeasonState.seasonEpochMs > 0 &&
        nowMs >= serverSeasonState.seasonEndsAtMs
        ? computeSeasonalClockState(serverSeasonState.seasonEpochMs, nowMs)
        : {
            season: serverSeasonState.season,
            cycleNumber: serverSeasonState.cycleNumber + 1,
            remainingMs: Math.max(0, serverSeasonState.seasonEndsAtMs - nowMs),
            nextSeason:
              serverSeasonState.season === "WINTER"
                ? ("SUMMER" as const)
                : ("WINTER" as const),
          }
      : computeSeasonalClockState(seasonEpochMs, nowMs);

  const season = seasonalClock.season;

  const residentialCount = countResidentialBuildings(buildings);
  const economyBuildingCount = countEconomyBuildings(buildings);

  const populationCap = computeTownPopulationCap(
    buildings,
    TOWN_VILLAGERS.length,
  );

  const rawActiveVillagers = useMemo(() => {
    void laborMarketTick;

    const baseCast = buildResidentialTownVillagers(
      residentialCount,
      STARTER_RESIDENTIAL_BUILDINGS,
      RESIDENTS_PER_RESIDENTIAL_BUILDING,
      (v) => resolveVillagerForOfficeHolder(v, governance.officeHolder),
      undefined,
      undefined,
      economyBuildingCount,
      governance.warband,
      loadNpcRoleOverride,
    );

    const offspringList = socialSnapshot?.offspring;

    if (offspringList === undefined || offspringList.length === 0) {
      return baseCast;
    }

    const existingIds = new Set<string>();
    const existingNames = new Set<string>();

    for (let i = 0; i < baseCast.length; i += 1) {
      existingIds.add(baseCast[i].id);
      existingNames.add(baseCast[i].name.toLowerCase());
    }

    const combined: TownVillagerProfile[] = [...baseCast];

    for (let i = 0; i < offspringList.length; i += 1) {
      const kid = offspringList[i];

      if (
        existingIds.has(kid.childNpcId) ||
        existingNames.has(kid.childName.toLowerCase())
      ) {
        continue;
      }

      const seedIdx = i + 1;

      combined.push({
        id: kid.childNpcId,
        name: kid.childName,
        role: "unemployed",
        roleRow: VILLAGER_ROLE_ROW.unemployed,
        isHero: false,
        hp: 100,
        hunger: 90,
        isAlive: true,
        archetype: "Hopeful Drifter",
        ambitionDrive: "NONE",
        ambitionLevel: 25,
        campaignSupportPct: 0,
        housingStatus: "Homeowner",
        homeLabel: "Family Cottage",
        workplaceLabel: "Town Square",
        coins: 10,
        rentSummary: "Lives at home",
        activity: "Exploring the valley",
        thought: "Born into a loving Yeti household",
        inventory: [],
        preferredNodes: ["civic_plaza", "plaza_south", "plaza_east"],
        speedPxPerSec: 34,
        startNode: "civic_plaza",
        laneOffsetX: ((seedIdx * 17) % 21) - 10,
        laneOffsetY: ((seedIdx * 13) % 15) - 7,
        phaseSeed: (seedIdx * 0.73) % (Math.PI * 2),
      });
      existingIds.add(kid.childNpcId);
      existingNames.add(kid.childName.toLowerCase());
    }

    return combined;
  }, [
    residentialCount,
    economyBuildingCount,
    governance.officeHolder,
    governance.warband,
    laborMarketTick,
    socialSnapshot?.offspring,
  ]);

  const activeVillagers = useMemo(() => {
    const tombstones = survivalSnapshot?.tombstones;

    if (tombstones === undefined || tombstones.length === 0) {
      return rawActiveVillagers;
    }

    const deadNpcNames = new Set<string>();

    for (let i = 0; i < tombstones.length; i += 1) {
      const t = tombstones[i];

      if (t.victimKind === "NPC" && t.deadTownId === activeTownId) {
        deadNpcNames.add(t.victimName.toLowerCase());
      }
    }

    if (deadNpcNames.size === 0) {
      return rawActiveVillagers;
    }

    return rawActiveVillagers.map((v) =>
      deadNpcNames.has(v.name.toLowerCase()) ? { ...v, isAlive: false } : v,
    );
  }, [rawActiveVillagers, survivalSnapshot?.tombstones, activeTownId]);

  const activeDayCycle =
    survivalSnapshot?.dayCycle ?? computeLocalDayCycle(nowMs);

  const hour24 = Math.floor((activeDayCycle.progress * 24 + 6) % 24);

  const effectiveIsWorkHours =
    isWorkHoursServer !== null ? isWorkHoursServer : hour24 >= 7 && hour24 < 18;

  const workPouchEntries: PouchEntry[] = [];
  let workPouchTotal = 0;
  const workPouchRawEntries = Object.entries(workPouch);

  for (let i = 0; i < workPouchRawEntries.length; i += 1) {
    const [rawItemId, rawQty] = workPouchRawEntries[i];

    if (rawQty === undefined || !Number.isFinite(rawQty) || rawQty <= 0) {
      continue;
    }

    const qty = Math.floor(rawQty);
    const iconKey = resolveServerPouchIcon(rawItemId);

    if (iconKey === null || qty <= 0) {
      continue;
    }

    workPouchEntries.push({ itemId: iconKey, qty });
    workPouchTotal += qty;
  }

  const assignedWorkplaceSprite = WORK_OCCUPATION_SPRITE_MAP[playerOccupation];

  const assignedWorkplaceBuilding =
    workPouchEmployerBuildingId !== null
      ? buildings.find((b) => b.id === workPouchEmployerBuildingId)
      : assignedWorkplaceSprite !== undefined
        ? buildings.find((b) => b.spriteKey === assignedWorkplaceSprite)
        : undefined;

  const isPlayerOwnerOfWorkplace = (() => {
    if (workPouchEmployerBuildingId?.startsWith("player_biz_") === true) {
      return true;
    }

    if (
      assignedWorkplaceBuilding !== undefined &&
      assignedWorkplaceBuilding.id.startsWith("player_biz_")
    ) {
      return true;
    }

    if (assignedWorkplaceBuilding !== undefined) {
      const matchedBiz = serverBusinesses.find(
        (b) => b.buildingId === assignedWorkplaceBuilding.id,
      );

      if (matchedBiz?.ownerType === "PLAYER") {
        return true;
      }
    }

    return false;
  })();

  const isPlayerEmployedNonOwner =
    playerOccupation !== "citizen" &&
    playerOccupation !== "hero" &&
    playerOccupation !== "unemployed" &&
    playerOccupation !== "criminal" &&
    governance.officeHolder !== "PLAYER" &&
    !isPlayerOwnerOfWorkplace;

  const resolvedWorkplaceLabel =
    workPouchEmployerLabel ??
    (assignedWorkplaceBuilding !== undefined
      ? assignedWorkplaceBuilding.spriteKey === "smokehouse"
        ? "Lakeside Smokehouse"
        : assignedWorkplaceBuilding.spriteKey === "fishingPier"
          ? "Lakeside Fishing Pier"
          : VILLAGER_ROLE_LABEL[playerOccupation]
      : VILLAGER_ROLE_LABEL[playerOccupation]);

  const applyWorkPouchSyncPayload = (payload: WorkPouchSyncPayload): void => {
    setIsWorkHoursServer(payload.isWorkHours);
    setWorkPouchEmployerBuildingId(payload.employerBuildingId ?? null);
    setWorkPouchEmployerLabel(payload.employerLabel ?? null);

    if (payload.ok) {
      setWorkPouch(payload.workPouch);

      const restored = hydratePouchFromServerBackpack(
        payload.backpack,
        resolveServerPouchIcon,
      );

      pouchEntriesRef.current = restored;
      setPouchEntries(restored);
      savePouchEntries(restored);
    }
  };

  const activePlayerSurvival: PlayerSurvivalPayload =
    survivalSnapshot?.survival ?? {
      accountId: loadStoredAccountMeta().accountId,
      hp: 100,
      hunger: 100,
      isDead: false,
      hospitalDebtFc: 0,
      deathsCount: 0,
      revivalsCount: 0,
      lastUpkeepAtMs: nowMs,
      shelterHeated: true,
      updatedAtMs: nowMs,
    };

  const activeVillagersRef = useRef(activeVillagers);
  const focusedVillagerIndexRef = useRef<number | null>(focusedVillagerIndex);
  const bankOpenRef = useRef<boolean>(bankOpen);
  const governanceRef = useRef<TownGovernanceState>(governance);
  const buildingsRef = useRef<readonly StoredValleyBuilding[]>(buildings);
  const valleyTilesRef = useRef<readonly StoredValleyTile[]>(valleyTiles);
  const valleyPropsRef = useRef<readonly ValleyPropPlacement[]>(valleyProps);
  const plantedTreesRef = useRef<readonly ValleyPlantedTree[]>(plantedTrees);
  const economyBuildingCountRef = useRef<number>(economyBuildingCount);
  const pouchEntriesRef = useRef<readonly PouchEntry[]>(pouchEntries);
  const coinsRef = useRef<number>(coins);

  const inFlightHarvestNodesRef = useRef<Set<string>>(new Set());

  const incomingApproachTimerRef = useRef<ReturnType<typeof setTimeout> | null>(
    null,
  );

  useEffect(() => {
    activeVillagersRef.current = activeVillagers;
    focusedVillagerIndexRef.current = focusedVillagerIndex;
    bankOpenRef.current = bankOpen;
    governanceRef.current = governance;
    buildingsRef.current = buildings;
    valleyTilesRef.current = valleyTiles;
    valleyPropsRef.current = valleyProps;
    plantedTreesRef.current = plantedTrees;
    economyBuildingCountRef.current = economyBuildingCount;
    pouchEntriesRef.current = pouchEntries;
    coinsRef.current = coins;
  }, [
    activeVillagers,
    focusedVillagerIndex,
    bankOpen,
    governance,
    buildings,
    valleyTiles,
    valleyProps,
    plantedTrees,
    economyBuildingCount,
    pouchEntries,
    coins,
  ]);

  useEffect(() => {
    if (activeRaidLockdown === null) {
      return;
    }

    const remainingMs = Math.max(0, activeRaidLockdown.endsAtMs - Date.now());

    const timer = setTimeout(() => {
      setActiveRaidLockdown(null);
    }, remainingMs + 500);

    return () => {
      clearTimeout(timer);
    };
  }, [activeRaidLockdown]);

  const showToast = useCallback((msg: string): void => {
    setToastMessage(msg);

    if (toastTimerRef.current !== null) {
      clearTimeout(toastTimerRef.current);
    }

    toastTimerRef.current = setTimeout(() => {
      setToastMessage(null);
      toastTimerRef.current = null;
    }, 2400);
  }, []);

  useEffect(() => {
    return () => {
      if (toastTimerRef.current !== null) {
        clearTimeout(toastTimerRef.current);
      }
    };
  }, []);

  const [reconnectExhausted, setReconnectExhausted] = useState<boolean>(false);

  const [mayorContenders, setMayorContenders] = useState<
    readonly MayorContenderPayload[]
  >([]);

  useEffect(() => {
    void ensureLocalSuiWallet();
  }, []);

  // Multiplexed Zero-Rerender Native WebSocket + MMKV Outbox Sync Client
  useEffect(() => {
    const initialCoins = loadFounderCoins();

    const client = new AnvilMultiplexedSyncClient({
      onDirectCanvasIntent: (
        villagerIndex,
        targetNode,
        isIndoors,
        durationMs,
        serverRoute,
        navVersion,
      ) => {
        liveIntentBridgeRef.current?.(
          villagerIndex,
          targetNode,
          isIndoors,
          durationMs,
          serverRoute,
          navVersion,
        );
      },
      onConnectionChange: (connected, townId, seq, queued) => {
        setLiveConnected((prev) => (prev === connected ? prev : connected));

        if (connected) {
          setReconnectExhausted(false);
        }

        setActiveTownId((prev) => (prev === townId ? prev : townId));
        setLastSeq((prev) => (prev === seq ? prev : seq));
        setOutboxCount((prev) => (prev === queued ? prev : queued));
      },
      onReconnectExhausted: () => {
        setReconnectExhausted(true);
      },
      onSaleSettled: (
        itemName,
        qty,
        netCoinsEarnedFc,
        buyerName,
        sellerCoinsAfter,
      ) => {
        setCoins((prev) => {
          const updated =
            sellerCoinsAfter !== undefined && Number.isFinite(sellerCoinsAfter)
              ? sanitizeServerCoins(sellerCoinsAfter)
              : sanitizeServerCoins(prev + netCoinsEarnedFc);

          coinsRef.current = updated;
          saveFounderCoins(updated);

          return updated;
        });
        triggerMediumHaptic();
        showToast(
          `${buyerName} bought ${qty}× ${itemName} (+${netCoinsEarnedFc} FC)!`,
        );
      },
      onP2pLoanRepaid: (borrowerNpcName, repaidCoinsFc, liquidCoinsFc) => {
        setCoins((prev) => {
          const updated =
            liquidCoinsFc !== undefined && Number.isFinite(liquidCoinsFc)
              ? Math.max(0, Math.round(liquidCoinsFc))
              : prev + repaidCoinsFc;

          saveFounderCoins(updated);

          return updated;
        });
        recordPlayerEarning(repaidCoinsFc);
        triggerMediumHaptic();
        showToast(
          `${borrowerNpcName} repaid your loan (+${repaidCoinsFc} FC)!`,
        );
      },
      onRequestOrderDelivered: (itemId, itemName, qty, supplierName) => {
        const clientItem = backendItemToClientIcon(itemId);

        if (clientItem !== null && qty > 0) {
          const nextPouch = adjustPouchItem(
            pouchEntriesRef.current,
            clientItem,
            qty,
          );

          pouchEntriesRef.current = nextPouch;
          setPouchEntries(nextPouch);
          savePouchEntries(nextPouch);
        }

        triggerMediumHaptic();
        showToast(
          `${supplierName} supplied ${qty}× ${itemName} to your pouch!`,
        );
      },
      onMarketOrderExpiredRefund: (
        side,
        itemId,
        itemName,
        qty,
        refundedCoinsFc,
        liquidCoinsFc,
      ) => {
        if (side === "BUY_REQUEST" && refundedCoinsFc > 0) {
          setCoins((prev) => {
            const updated =
              liquidCoinsFc !== undefined && Number.isFinite(liquidCoinsFc)
                ? sanitizeServerCoins(liquidCoinsFc)
                : sanitizeServerCoins(prev + refundedCoinsFc);

            coinsRef.current = updated;
            saveFounderCoins(updated);

            return updated;
          });
          showToast(
            `${itemName} request expired (24h) — refunded +${refundedCoinsFc} FC`,
          );

          return;
        }

        const clientItem = backendItemToClientIcon(itemId);

        if (clientItem !== null && qty > 0) {
          const nextPouch = adjustPouchItem(
            pouchEntriesRef.current,
            clientItem,
            qty,
          );

          pouchEntriesRef.current = nextPouch;
          setPouchEntries(nextPouch);
          savePouchEntries(nextPouch);
        }

        showToast(
          `${itemName} listing expired (24h) — refunded +${qty}× to pouch`,
        );
      },
      onTownTreasurySync: (treasuryFc, taxRatePct) => {
        if (activeTownIdRef.current !== loadStoredAccountMeta().homeTownId) {
          setVisitedTownIntel((prev) => ({
            townName: prev?.townName ?? activeTownIdRef.current,
            officeHolder: prev?.officeHolder ?? "PLAYER",
            officeHolderName: prev?.officeHolderName ?? "Town Mayor",
            taxRatePct,
            treasuryFc,
          }));

          return;
        }

        setGovernance((prev) => {
          if (
            prev.townTreasuryFc === treasuryFc &&
            prev.taxRatePct === taxRatePct
          ) {
            return prev;
          }

          const next = {
            ...prev,
            townTreasuryFc: treasuryFc,
            taxRatePct,
          };

          saveTownGovernance(next);

          return next;
        });
      },
      onTownHeaderSync: (header) => {
        setMayorContenders(header.mayorContenders);

        if (activeTownIdRef.current !== loadStoredAccountMeta().homeTownId) {
          setVisitedTownIntel((prev) => ({
            townName: header.townName,
            officeHolder: header.officeHolder,
            officeHolderName: header.officeHolderName,
            taxRatePct: prev?.taxRatePct ?? 10,
            treasuryFc: prev?.treasuryFc ?? 0,
          }));
        } else {
          setGovernance((prev) => {
            const updated: TownGovernanceState = {
              ...prev,
              townName: header.townName,
              officeHolder: header.officeHolder,
              officeHolderNpcId: header.officeHolderNpcId,
              officeHolderName: header.officeHolderName,
              approvalPct: header.playerApprovalPct ?? prev.approvalPct,
              incumbentApprovalPct:
                header.incumbentApprovalPct ?? prev.incumbentApprovalPct,
            };

            governanceRef.current = updated;
            saveTownGovernance(updated);

            return updated;
          });

          if (header.officeHolder === "PLAYER") {
            const clearedRole = savePlayerOccupation("citizen");

            playerOccupationRef.current = clearedRole;
            setPlayerOccupation(clearedRole);
          } else {
            const parsedOcc = parseValidOccupationRole(header.playerOccupation);

            if (parsedOcc !== null) {
              const nextRole = savePlayerOccupation(parsedOcc);

              playerOccupationRef.current = nextRole;
              setPlayerOccupation(nextRole);
            }
          }
        }
      },
      onPaydaySettled: (payday) => {
        setGovernance((prev) => {
          const updated: TownGovernanceState = {
            ...prev,
            townTreasuryFc: payday.treasuryAfterFc,
          };

          saveTownGovernance(updated);

          return updated;
        });
        showToast(payday.summaryHeadline);
      },
      onCreditSync: (payload) => {
        if (
          payload.mayorContenders !== undefined &&
          payload.mayorContenders.length > 0
        ) {
          setMayorContenders(payload.mayorContenders);
        }

        if (
          payload.liquidCoinsFc !== undefined &&
          Number.isFinite(payload.liquidCoinsFc)
        ) {
          const safeCoins = sanitizeServerCoins(payload.liquidCoinsFc);

          coinsRef.current = safeCoins;
          saveFounderCoins(safeCoins);
          setCoins(safeCoins);
        }

        if (payload.backpack !== undefined) {
          const nextPouch = hydratePouchFromServerBackpack(
            payload.backpack,
            resolveServerPouchIcon,
          );

          pouchEntriesRef.current = nextPouch;
          setPouchEntries(nextPouch);
          savePouchEntries(nextPouch);
        }

        if (payload.ok === false && payload.error) {
          showToast(payload.error);
        }

        if (payload.playerLedger !== null) {
          hydratePlayerCreditLedgerFromBackend(
            payload.playerLedger,
            payload.playerReport,
          );
        }

        if (payload.npcCredits.length > 0) {
          hydrateVillagerCreditsFromBackend(
            activeVillagersRef.current,
            payload.npcCredits,
          );
        }

        if (payload.officeHolder !== undefined) {
          // Server is authoritative: holding Mayor office always clears any second occupation.
          const nextHolder = payload.officeHolder;

          if (
            nextHolder === "PLAYER" &&
            playerOccupationRef.current !== "citizen" &&
            playerOccupationRef.current !== "hero"
          ) {
            const clearedRole = savePlayerOccupation("citizen");

            playerOccupationRef.current = clearedRole;
            setPlayerOccupation(clearedRole);
          }

          const nextCycle = payload.lastElectionCycle;

          setGovernance((prev) => {
            const resolvedNpcId =
              payload.officeHolderNpcId !== undefined
                ? payload.officeHolderNpcId
                : nextHolder === "PLAYER"
                  ? null
                  : prev.officeHolderNpcId;

            const resolvedName =
              payload.officeHolderName ?? prev.officeHolderName;

            if (
              prev.officeHolder === nextHolder &&
              prev.officeHolderNpcId === resolvedNpcId &&
              prev.officeHolderName === resolvedName &&
              (nextCycle === undefined || prev.lastElectionCycle === nextCycle) &&
              (payload.playerApprovalPct === undefined ||
                prev.approvalPct === payload.playerApprovalPct) &&
              (payload.incumbentApprovalPct === undefined ||
                prev.incumbentApprovalPct === payload.incumbentApprovalPct)
            ) {
              return prev;
            }

            const updated: TownGovernanceState = {
              ...prev,
              officeHolder: nextHolder,
              officeHolderNpcId: resolvedNpcId,
              officeHolderName: resolvedName,
              lastElectionCycle: nextCycle ?? prev.lastElectionCycle,
              approvalPct: payload.playerApprovalPct ?? prev.approvalPct,
              incumbentApprovalPct:
                payload.incumbentApprovalPct ?? prev.incumbentApprovalPct,
            };

            governanceRef.current = updated;
            saveTownGovernance(updated);

            return updated;
          });
        }

        if (bankOpenRef.current || focusedVillagerIndexRef.current !== null) {
          setVillagerWalletTick((t) => t + 1);
        }
      },
      onBankActionAck: (ack) => {
        if (!ack.ok) {
          setRemoteBankError(ack.error ?? "Bank action declined.");

          return;
        }

        setRemoteBankError(null);

        if (Number.isFinite(ack.nextLiquidCoinsFc)) {
          const safeCoins = sanitizeServerCoins(ack.nextLiquidCoinsFc);

          coinsRef.current = safeCoins;
          saveFounderCoins(safeCoins);
          setCoins(safeCoins);
        }

        if (bankOpenRef.current || focusedVillagerIndexRef.current !== null) {
          setVillagerWalletTick((t) => t + 1);
        }
      },
      onCmdAckBalance: (liquidCoinsFc, detail) => {
        const reconciled = reconcileCmdAck(
          coinsRef.current,
          pouchEntriesRef.current,
          detail?.outboxEntry,
          {
            applied: detail?.applied ?? true,
            duplicate: detail?.duplicate ?? false,
            rejected: detail?.rejected ?? false,
            liquidCoinsFc,
            backpack: detail?.backpack,
          },
          resolveServerPouchIcon,
        );

        coinsRef.current = reconciled.nextCoins;
        saveFounderCoins(reconciled.nextCoins);
        setCoins(reconciled.nextCoins);

        if (detail?.backpack !== undefined || reconciled.rolledBack) {
          pouchEntriesRef.current = reconciled.nextPouch;
          savePouchEntries(reconciled.nextPouch);
          setPouchEntries(reconciled.nextPouch);
        }

        if (reconciled.rolledBack) {
          showToast("Trade declined by server — pouch restored.");
        }
      },
      onNpcIntentCredit: (update) => {
        const target = activeVillagersRef.current[update.villagerIndex];

        if (target === undefined) {
          return;
        }

        hydrateSingleVillagerCreditFromIntent(
          target,
          update.coinsAfter,
          update.savingsFc,
          update.loanDebtFc,
        );

        if (focusedVillagerIndexRef.current === update.villagerIndex) {
          setVillagerWalletTick((t) => t + 1);
        }
      },
      onPersonaUpdated: (villagerIndex, overlay) => {
        if (focusedVillagerIndexRef.current === villagerIndex) {
          setFocusedOverlay(overlay);
        }
      },
      onGovernanceUpdated: (
        officeHolder,
        lastElectionCycle,
        officeHolderNpcId,
        officeHolderName,
      ) => {
        setGovernance((prev) => {
          const updated: TownGovernanceState = {
            ...prev,
            officeHolder,
            officeHolderNpcId:
              officeHolderNpcId !== undefined
                ? officeHolderNpcId
                : prev.officeHolderNpcId,
            officeHolderName: officeHolderName ?? prev.officeHolderName,
            lastElectionCycle: lastElectionCycle ?? prev.lastElectionCycle,
          };

          governanceRef.current = updated;
          saveTownGovernance(updated);

          return updated;
        });

        if (officeHolder === "PLAYER") {
          const resetRole = savePlayerOccupation("citizen");

          setPlayerOccupation(resetRole);
        }

        triggerMediumHaptic();
        showToast(
          officeHolder === "PLAYER"
            ? `${officeHolderName ?? "You"} now holds the Mayor office!`
            : `${officeHolderName ?? "Interim Mayor"} now holds the Mayor office!`,
        );
      },
      onElectionRejected: (errorMsg, authoritativeHolder) => {
        if (authoritativeHolder !== undefined) {
          setGovernance((prev) => {
            if (prev.officeHolder === authoritativeHolder) {
              return prev;
            }

            const corrected: TownGovernanceState = {
              ...prev,
              officeHolder: authoritativeHolder,
            };

            saveTownGovernance(corrected);

            return corrected;
          });
        }

        showToast(errorMsg);
      },
      onCrimeEvent: (event) => {
        const cast = activeVillagersRef.current;
        let matchedIdx: number | null = null;
        const cleanCriminal = event.criminalName.trim().toLowerCase();

        for (let i = 0; i < cast.length; i += 1) {
          const v = cast[i];

          if (
            (event.criminalNpcId !== null && v.id === event.criminalNpcId) ||
            v.name.toLowerCase() === cleanCriminal
          ) {
            matchedIdx = i;
            break;
          }
        }

        const roleRow = resolveVillagerPortraitRoleRow(
          event.criminalRole,
          cast,
          event.criminalName,
          event.criminalNpcId,
        );

        setActiveWantedHeist({
          criminalNpcId: event.criminalNpcId,
          criminalName: event.criminalName,
          roleRow,
          targetKind: event.targetKind,
          targetLabel: event.targetLabel,
          stolenFc: event.stolenFc,
          caught: event.kind === "CRIME_RESOLVED",
          policeName: event.policeName,
          villagerIndex: matchedIdx,
        });

        if (matchedIdx !== null && liveIntentBridgeRef.current !== null) {
          liveIntentBridgeRef.current(
            matchedIdx,
            event.kind === "CRIME_ALERT" ? "west_main" : "civic_plaza",
            false,
            4800,
          );
        }

        showToast(event.message);
        triggerMediumHaptic();
      },
      onWeddingAnnounced: (wedding) => {
        const isPlayerWedding =
          wedding.partnerAId === "PLAYER" || wedding.partnerBId === "PLAYER";

        setActiveWedding(wedding);
        triggerMediumHaptic();

        if (isPlayerWedding) {
          setHeroWorkplaceTarget((prev) => ({
            worldX: VALLEY_PLAZA_CENTER.x,
            worldY: VALLEY_PLAZA_CENTER.y + 44,
            seq: (prev?.seq ?? 0) + 1,
          }));
          showToast(
            "Your Town Well wedding is starting! All friends are gathering.",
          );
        } else {
          showToast(
            `Wedding Invite: ${wedding.partnerAName} & ${wedding.partnerBName} at the Town Well!`,
          );
        }

        const bridge = liveIntentBridgeRef.current;

        if (bridge !== null) {
          const cast = activeVillagersRef.current;
          const spouseA = wedding.partnerAName.trim().toLowerCase();
          const spouseB = wedding.partnerBName.trim().toLowerCase();
          const invitedSet = new Set<string>(wedding.invitedNpcIds);
          let guestsRouted = 0;

          for (let i = 0; i < cast.length; i += 1) {
            const member = cast[i];
            const lower = member.name.toLowerCase();

            const overlayBackendId =
              syncClientRef.current?.getVillagerOverlay(i)?.backendNpcId;

            const isSpouse =
              lower === spouseA ||
              lower === spouseB ||
              member.id === wedding.partnerAId ||
              member.id === wedding.partnerBId ||
              (overlayBackendId !== undefined &&
                (overlayBackendId === wedding.partnerAId ||
                  overlayBackendId === wedding.partnerBId));

            const isInvitedFriend =
              invitedSet.has(member.id) ||
              (overlayBackendId !== undefined &&
                invitedSet.has(overlayBackendId));

            if (isSpouse) {
              bridge(i, "civic_plaza", false, 8500);
            } else if (isInvitedFriend || guestsRouted < 16) {
              bridge(i, "civic_plaza", false, 6200);
              guestsRouted += 1;
            }
          }
        }
      },
      onNpcConstructionStarted: (construction: NpcConstructionSummary) => {
        if (activeTownIdRef.current !== loadStoredAccountMeta().homeTownId) {
          return;
        }

        const spriteKey = mapConstructionSpriteKey(construction.spriteKey);
        const drawWidth = getDefaultBuildingDrawWidth(spriteKey);

        setBuildings((prev) => {
          for (let i = 0; i < prev.length; i += 1) {
            if (prev[i].id === construction.id) {
              return prev;
            }
          }

          let blockX = construction.blockX;
          let blockY = construction.blockY;
          const activeProps = valleyPropsRef.current;

          if (
            isFarFromVillageCenter(blockX, blockY) ||
            !canPlaceBuildingOnBlock(
              blockX,
              blockY,
              prev,
              construction.id,
              activeProps,
            )
          ) {
            const openPlot = findWellClusteredBuildingBlock(prev, {
              spriteKey,
              props: activeProps,
            });

            if (openPlot !== null) {
              blockX = openPlot.blockX;
              blockY = openPlot.blockY;
            }
          }

          const nextBld: StoredValleyBuilding = {
            id: construction.id,
            spriteKey,
            blockX,
            blockY,
            drawWidth,
            facing: 0,
            constructionStartedAtMs: construction.startedAtMs,
            constructionCompletedAtMs: construction.completeAtMs,
          };

          const bounds = getBuildingTileBounds(nextBld);

          for (let ty = bounds.minTy; ty <= bounds.maxTy; ty += 1) {
            for (let tx = bounds.minTx; tx <= bounds.maxTx; tx += 1) {
              deleteValleyTile(tx, ty);
              deleteValleyCropAtTile(tx, ty);
            }
          }

          upsertValleyBuilding(nextBld);

          if (construction.id.startsWith("player_biz_")) {
            if (spriteKey === "cottage") {
              markCottagePlayerOwned(nextBld.id);
            } else {
              markBusinessPlayerOwned(nextBld);
            }
          }

          const nextAll = [...prev, nextBld];

          setValleyTiles((prevTiles) => {
            const filtered = prevTiles.filter(
              (t) =>
                t.tileX < bounds.minTx ||
                t.tileX > bounds.maxTx ||
                t.tileY < bounds.minTy ||
                t.tileY > bounds.maxTy,
            );

            const pathPoints: TilePoint[] = [];

            for (let i = 0; i < filtered.length; i += 1) {
              if (filtered[i].kind === "PATH") {
                pathPoints.push({
                  tileX: filtered[i].tileX,
                  tileY: filtered[i].tileY,
                });
              }
            }

            const needed = computeConnectingPathTiles(
              nextBld,
              nextAll,
              pathPoints,
              activeProps,
            );

            if (needed.length === 0) {
              return filtered;
            }

            const nowTileMs = Date.now();
            const createdTiles: StoredValleyTile[] = [];

            for (let i = 0; i < needed.length; i += 1) {
              const pt = needed[i];

              const newTile: StoredValleyTile = {
                tileX: pt.tileX,
                tileY: pt.tileY,
                kind: "PATH",
                createdAtMs: nowTileMs,
                refreezeAtMs: null,
              };

              upsertValleyTile(newTile);
              createdTiles.push(newTile);
            }

            return [...filtered, ...createdTiles];
          });

          return nextAll;
        });

        triggerLightHaptic();
        showToast(
          `${construction.builderName} started building ${construction.label}!`,
        );
      },
      onTownSocialSync: (snapshot) => {
        setSocialSnapshot(snapshot);

        if (activeTownIdRef.current !== loadStoredAccountMeta().homeTownId) {
          return;
        }

        if (snapshot.constructions.length > 0) {
          setBuildings((prev) => {
            const nextList = [...prev];
            const indexById = new Map<string, number>();
            const activeProps = valleyPropsRef.current;

            for (let i = 0; i < nextList.length; i += 1) {
              indexById.set(nextList[i].id, i);
            }

            const newlyConnected: StoredValleyBuilding[] = [];
            let changed = false;

            for (let i = 0; i < snapshot.constructions.length; i += 1) {
              const c = snapshot.constructions[i];
              const spriteKey = mapConstructionSpriteKey(c.spriteKey);
              const existingIdx = indexById.get(c.id);

              if (existingIdx !== undefined) {
                const existing = nextList[existingIdx];

                if (
                  isFarFromVillageCenter(existing.blockX, existing.blockY) ||
                  existing.drawWidth < 250
                ) {
                  const others = nextList.filter((b) => b.id !== existing.id);

                  const openPlot = isFarFromVillageCenter(
                    existing.blockX,
                    existing.blockY,
                  )
                    ? findWellClusteredBuildingBlock(others, {
                        spriteKey: existing.spriteKey,
                        props: activeProps,
                      })
                    : null;

                  const fixed: StoredValleyBuilding = {
                    ...existing,
                    blockX: openPlot !== null ? openPlot.blockX : existing.blockX,
                    blockY: openPlot !== null ? openPlot.blockY : existing.blockY,
                    drawWidth:
                      existing.drawWidth < 250
                        ? getDefaultBuildingDrawWidth(existing.spriteKey)
                        : existing.drawWidth,
                  };

                  nextList[existingIdx] = fixed;
                  upsertValleyBuilding(fixed);
                  newlyConnected.push(fixed);
                  changed = true;
                }

                continue;
              }

              let blockX = c.blockX;
              let blockY = c.blockY;

              if (
                isFarFromVillageCenter(blockX, blockY) ||
                !canPlaceBuildingOnBlock(
                  blockX,
                  blockY,
                  nextList,
                  c.id,
                  activeProps,
                )
              ) {
                const openPlot = findWellClusteredBuildingBlock(nextList, {
                  spriteKey,
                  props: activeProps,
                });

                if (openPlot !== null) {
                  blockX = openPlot.blockX;
                  blockY = openPlot.blockY;
                }
              }

              const created: StoredValleyBuilding = {
                id: c.id,
                spriteKey,
                blockX,
                blockY,
                drawWidth: getDefaultBuildingDrawWidth(spriteKey),
                facing: 0,
                constructionStartedAtMs: c.startedAtMs,
                constructionCompletedAtMs: c.completeAtMs,
              };

              upsertValleyBuilding(created);
              indexById.set(created.id, nextList.length);
              nextList.push(created);
              newlyConnected.push(created);
              changed = true;
            }

            if (!changed) {
              return prev;
            }

            if (newlyConnected.length > 0) {
              setValleyTiles((prevTiles) => {
                const working = [...prevTiles];
                const pathPoints: TilePoint[] = [];

                for (let i = 0; i < working.length; i += 1) {
                  if (working[i].kind === "PATH") {
                    pathPoints.push({
                      tileX: working[i].tileX,
                      tileY: working[i].tileY,
                    });
                  }
                }

                const nowTileMs = Date.now();
                let addedAny = false;

                for (let bIdx = 0; bIdx < newlyConnected.length; bIdx += 1) {
                  const needed = computeConnectingPathTiles(
                    newlyConnected[bIdx],
                    nextList,
                    pathPoints,
                    activeProps,
                  );

                  for (let j = 0; j < needed.length; j += 1) {
                    const pt = needed[j];

                    const newTile: StoredValleyTile = {
                      tileX: pt.tileX,
                      tileY: pt.tileY,
                      kind: "PATH",
                      createdAtMs: nowTileMs,
                      refreezeAtMs: null,
                    };

                    upsertValleyTile(newTile);
                    working.push(newTile);
                    pathPoints.push(pt);
                    addedAny = true;
                  }
                }

                return addedAny ? working : prevTiles;
              });
            }

            return nextList;
          });
        }
      },
      onSocialActionAck: (ack) => {
        if (ack.ok) {
          triggerMediumHaptic();
        } else {
          triggerLightHaptic();
        }

        showToast(ack.summary);
      },
      onTownFinanceSync: (finance, summary) => {
        setMunicipalFinance(finance);
        setGovernance((prev) => {
          if (prev.townTreasuryFc === finance.treasuryFc) {
            return prev;
          }

          const updated: TownGovernanceState = {
            ...prev,
            townTreasuryFc: finance.treasuryFc,
          };

          saveTownGovernance(updated);

          return updated;
        });

        if (summary !== undefined && summary.length > 0) {
          triggerMediumHaptic();
          showToast(summary);
        }
      },
      onVisitorsSync: (visitors) => {
        const myId = loadStoredAccountMeta().accountId.toLowerCase();
        const filtered: RemoteVisitorPresence[] = [];

        for (let i = 0; i < visitors.length; i += 1) {
          const v = visitors[i];

          if (v.accountId.toLowerCase() !== myId) {
            filtered.push({
              accountId: v.accountId,
              displayName: sanitizePlayerUsername(v.displayName, "Visitor Yeti"),
              tileX: v.tileX,
              tileY: v.tileY,
            });
          }
        }

        setRemoteVisitors(filtered);
      },
      onTravellersSync: (payload) => {
        const meta = loadStoredAccountMeta();

        const isMyHomeTown =
          payload.townId === "" || payload.townId === meta.homeTownId;

        if (
          payload.townId === "" ||
          payload.townId === meta.visitingTownId
        ) {
          setTravellers(payload.travellers);
          setTravellerMetrics(payload.metrics);
        }

        if (
          payload.liquidCoinsFc !== undefined &&
          isMyHomeTown &&
          loadOutboxQueue().length === 0
        ) {
          const reconciled = sanitizeServerCoins(payload.liquidCoinsFc);

          coinsRef.current = reconciled;
          saveFounderCoins(reconciled);
          setCoins(reconciled);
        }

        if (payload.playerSaleNotifications.length > 0) {
          const myIdLower = meta.accountId.toLowerCase();

          for (let i = 0; i < payload.playerSaleNotifications.length; i += 1) {
            const sale = payload.playerSaleNotifications[i];

            const isMine =
              sale.ownerAccountId === "PLAYER"
                ? isMyHomeTown
                : sale.ownerAccountId.toLowerCase() === myIdLower;

            if (isMine) {
              showToast(
                `${sale.travellerName} bought ${sale.qty}x ${sale.itemLabel} at ${sale.buildingName} (+${sale.ownerNetFc} FC)!`,
              );
              break;
            }
          }
        }
      },
      onVisitorMoved: (visitor) => {
        const myId = loadStoredAccountMeta().accountId.toLowerCase();

        if (visitor.accountId.toLowerCase() === myId) {
          return;
        }

        setRemoteVisitors((prev) => {
          const next: RemoteVisitorPresence[] = [];
          let found = false;

          for (let i = 0; i < prev.length; i += 1) {
            const p = prev[i];

            if (p.accountId === visitor.accountId) {
              next.push(visitor);
              found = true;
            } else {
              next.push(p);
            }
          }

          if (!found) {
            next.push(visitor);
          }

          return next;
        });
      },
      onPlayerAccountHydrate: (acct) => {
        if (Number.isFinite(acct.liquidCoinsFc) && acct.liquidCoinsFc >= 0) {
          const safeCoins = sanitizeServerCoins(acct.liquidCoinsFc);

          coinsRef.current = safeCoins;
          setCoins(safeCoins);
          saveFounderCoins(safeCoins);
        }

        // Always replace pouch unconditionally (empty server backpack clears phantom local items)
        const restored = hydratePouchFromServerBackpack(
          acct.backpack,
          resolveServerPouchIcon,
        );

        pouchEntriesRef.current = restored;
        setPouchEntries(restored);
        savePouchEntries(restored);

        if (
          acct.authorityRank !== undefined &&
          Number.isFinite(acct.authorityRank)
        ) {
          const safeAuthorityRank = Math.max(0, Math.round(acct.authorityRank));

          setGovernance((prev) => {
            if (prev.authorityRank === safeAuthorityRank) {
              return prev;
            }

            const updated: TownGovernanceState = {
              ...prev,
              authorityRank: safeAuthorityRank,
            };

            governanceRef.current = updated;
            saveTownGovernance(updated);

            return updated;
          });
        }
      },
      onTownLayoutSync: (layout) => {
        if (
          layout.version !== undefined &&
          Number.isFinite(layout.version) &&
          layout.version < layoutVersionRef.current
        ) {
          return;
        }

        if (layout.version !== undefined && Number.isFinite(layout.version)) {
          layoutVersionRef.current = layout.version;
          pendingOutgoingLayoutVersionRef.current = layout.version;
        }

        const isVisiting =
          activeTownIdRef.current !== loadStoredAccountMeta().homeTownId;

        const existingById = new Map<string, StoredValleyBuilding>();
        const prevBuildings = buildingsRef.current;

        for (let i = 0; i < prevBuildings.length; i += 1) {
          existingById.set(prevBuildings[i].id, prevBuildings[i]);
        }

        const mappedBuildings: StoredValleyBuilding[] = [];

        for (let i = 0; i < layout.buildings.length; i += 1) {
          const b = layout.buildings[i];
          const mappedKey = mapConstructionSpriteKey(b.spriteKey);
          const existing = isVisiting ? undefined : existingById.get(b.id);

          mappedBuildings.push({
            id: b.id,
            spriteKey: mappedKey,
            blockX: b.blockX,
            blockY: b.blockY,
            drawWidth: b.drawWidth,
            facing: parseWireFacing(b.facing),
            constructionStartedAtMs: existing?.constructionStartedAtMs ?? null,
            constructionCompletedAtMs:
              existing?.constructionCompletedAtMs ?? null,
          });
        }

        const mappedTiles: StoredValleyTile[] = [];

        for (let i = 0; i < layout.tiles.length; i += 1) {
          const t = layout.tiles[i];

          mappedTiles.push({
            tileX: t.x,
            tileY: t.y,
            kind: t.kind === "PATH" ? "PATH" : "FARM_SOIL",
            createdAtMs: layout.updatedAtMs,
            refreezeAtMs: null,
          });
        }

        const mappedProps: ValleyPropPlacement[] | null =
          layout.props !== undefined
            ? layout.props.map((p) => ({
                id: p.id,
                spriteKey: parseWirePropSpriteKey(p.spriteKey),
                blockX: p.blockX,
                blockY: p.blockY,
                drawWidth: p.drawWidth,
                glowRadius: p.glowRadius,
              }))
            : null;

        if (isVisiting) {
          // Strict 1:1 host layout parity: never inject local defaults or leave stale home tiles/props
          setBuildings(mappedBuildings);
          setValleyTiles(mappedTiles);
          setValleyProps(mappedProps ?? []);

          return;
        }

        // Home town: apply authoritative server layout & sync signatures to prevent echo loops
        applyingServerLayoutRef.current = true;

        if (
          mappedBuildings.length > 0 ||
          (layout.version !== undefined && layout.version > 1)
        ) {
          setBuildings(mappedBuildings);

          for (let i = 0; i < mappedBuildings.length; i += 1) {
            upsertValleyBuilding(mappedBuildings[i]);
          }

          lastSyncedBuildingSigRef.current = mappedBuildings
            .map((b) => `${b.id}:${b.blockX},${b.blockY},${b.facing}`)
            .join("|");
        }

        if (
          mappedTiles.length > 0 ||
          (layout.version !== undefined && layout.version > 1)
        ) {
          setValleyTiles(mappedTiles);

          const tileSigMap = new Map<string, string>();

          for (let i = 0; i < mappedTiles.length; i += 1) {
            const mt = mappedTiles[i];

            tileSigMap.set(`${mt.tileX},${mt.tileY}`, mt.kind);
          }

          lastSyncedTilesRef.current = tileSigMap;
        }

        if (mappedProps !== null) {
          setValleyProps(mappedProps);
          replaceValleyProps(mappedProps);
          lastSyncedPropSigRef.current = mappedProps
            .map((p) => `${p.id}:${p.spriteKey},${p.blockX},${p.blockY}`)
            .join("|");
        }
      },
      onWorldTimersSync: (timers) => {
        if (timers.trees.length > 0) {
          const restoredTrees: ValleyPlantedTree[] = [];

          for (let i = 0; i < timers.trees.length; i += 1) {
            const tr = timers.trees[i];

            restoredTrees.push({
              id: tr.id,
              tileX: tr.x,
              tileY: tr.y,
              plantedAtMs: tr.plantedAtMs,
              matureAtMs: tr.matureAtMs,
            });
          }

          setPlantedTrees(restoredTrees);
        }

        if (timers.crops.length > 0) {
          const restoredCrops: ValleyPlantedCrop[] = [];

          for (let i = 0; i < timers.crops.length; i += 1) {
            const cr = timers.crops[i];

            const cropKind =
              cr.kind === "maize" ||
              cr.kind === "wheat" ||
              cr.kind === "potato" ||
              cr.kind === "pumpkin"
                ? cr.kind
                : "turnip";

            restoredCrops.push({
              id: cr.id,
              tileX: cr.x,
              tileY: cr.y,
              cropKind,
              plantedAtMs: cr.plantedAtMs,
              matureAtMs: cr.matureAtMs,
            });
          }

          setPlantedCrops(restoredCrops);
        }
      },
      onLaborMarketSync: (market) => {
        if (market.businesses !== undefined) {
          setServerBusinesses(market.businesses);
        }

        if (market.cottageLeases !== undefined) {
          setServerCottageLeases(market.cottageLeases);
        }

        if (
          market.liquidCoinsFc !== undefined &&
          Number.isFinite(market.liquidCoinsFc)
        ) {
          setCoins(market.liquidCoinsFc);
          saveFounderCoins(market.liquidCoinsFc);
        }

        if (market.summary !== undefined && market.summary.length > 0) {
          triggerMediumHaptic();
          showToast(market.summary);
        }

        const currentVils = activeVillagersRef.current;
        let changed = false;

        for (let i = 0; i < market.assignments.length && i < currentVils.length; i += 1) {
          const assignment = market.assignments[i];
          const vil = currentVils[i];
          const rawRole = assignment.role.toUpperCase();

          const mappedRole: VillagerRoleKey | null =
            rawRole === "BAKER"
              ? "baker"
              : rawRole === "BLACKSMITH"
                ? "blacksmith"
                : rawRole === "BUILDER"
                  ? "builder"
                  : rawRole === "LUMBERJACK"
                    ? "lumberjack"
                    : rawRole === "FARMER"
                      ? "farmer"
                      : rawRole === "ANGLER"
                        ? "angler"
                        : rawRole === "MINER"
                          ? "miner"
                          : rawRole === "BANKER"
                            ? "banker"
                            : rawRole === "TOWN_GUARD"
                              ? "police"
                              : rawRole === "OUTLAW"
                                ? "criminal"
                                : rawRole === "CULT_PREACHER"
                                  ? "priest"
                                  : assignment.isFreelanceGatherer
                                    ? "unemployed"
                                    : null;

          if (mappedRole !== null && vil.role !== mappedRole) {
            saveNpcRoleOverride(vil.id, mappedRole);
            changed = true;
          }
        }

        if (changed) {
          setLaborMarketTick((t) => t + 1);
        }
      },
      onSeasonState: (state) => {
        setServerSeasonState(state);

        if (Number.isFinite(state.seasonEpochMs) && state.seasonEpochMs > 0) {
          saveSeasonEpochMs(state.seasonEpochMs);
          setSeasonEpochMs((prev) =>
            Math.abs(prev - state.seasonEpochMs) > 5000
              ? state.seasonEpochMs
              : prev,
          );
        }
      },
      onEconomySnapshot: (snapshot) => {
        const mappedPrices: {
          readonly itemId: GameIconKey;
          readonly buy: number;
          readonly sell: number;
          readonly winterMultiplier: number;
        }[] = [];

        for (let i = 0; i < snapshot.items.length; i += 1) {
          const entry = snapshot.items[i];
          const clientKey = backendItemToClientIcon(entry.id);

          if (clientKey !== null) {
            mappedPrices.push({
              itemId: clientKey,
              buy: entry.buy,
              sell: entry.sell,
              winterMultiplier: entry.winterMultiplier,
            });
          }
        }

        applyServerEconomySnapshotPrices(mappedPrices, snapshot.pricesVersion);
        setVillagerWalletTick((v) => v + 1);
        setDynamicBankRatesFromEconomy({
          season: snapshot.season,
          treasuryFc: governanceRef.current.townTreasuryFc,
          isSubsidized: snapshot.subsidies.length > 0,
        });
      },
      onHarvestResult: (result) => {
        inFlightHarvestNodesRef.current.delete(result.nodeId);

        const clientItem = backendItemToClientIcon(result.itemId);

        if (clientItem !== null && result.qty > 0) {
          const nextPouch = adjustPouchItem(
            pouchEntriesRef.current,
            clientItem,
            result.qty,
          );

          pouchEntriesRef.current = nextPouch;
          savePouchEntries(nextPouch);
          setPouchEntries(nextPouch);

          const spec = getEconomyItem(clientItem);
          const itemLabel = spec !== null ? spec.name : clientItem;

          showToast(
            result.bonusCoins > 0
              ? `+${result.qty} ${itemLabel} (+${result.bonusCoins} FC)`
              : `+${result.qty} ${itemLabel}`,
          );
          triggerMediumHaptic();
        }

        if (result.bonusCoins > 0) {
          const nextCoins = Math.max(
            0,
            Math.round(coinsRef.current + result.bonusCoins),
          );

          coinsRef.current = nextCoins;
          saveFounderCoins(nextCoins);
          setCoins(nextCoins);
          recordPlayerEarning(result.bonusCoins);
        }

        if (result.readyAtMs > Date.now()) {
          setNodeCooldowns((prev) => {
            const next = prev.filter((c) => c.id !== result.nodeId);

            next.push({ id: result.nodeId, readyAtMs: result.readyAtMs });

            return next;
          });
        }
      },
      onHarvestRejected: (rejectedNodeId, serverReadyAtMs) => {
        inFlightHarvestNodesRef.current.delete(rejectedNodeId);

        setNodeCooldowns((prev) => {
          const next = prev.filter((c) => c.id !== rejectedNodeId);

          if (serverReadyAtMs > Date.now()) {
            next.push({ id: rejectedNodeId, readyAtMs: serverReadyAtMs });
          }

          return next;
        });
      },
      onNpcApproachPlayer: (incoming) => {
        setIncomingNpcApproach((prev) => {
          if (
            prev !== null &&
            prev.requestKind !== "CHAT" &&
            incoming.requestKind === "CHAT"
          ) {
            return prev;
          }

          return incoming;
        });
        triggerLightHaptic();

        if (incomingApproachTimerRef.current !== null) {
          clearTimeout(incomingApproachTimerRef.current);
        }

        incomingApproachTimerRef.current = setTimeout(() => {
          setIncomingNpcApproach(null);
          incomingApproachTimerRef.current = null;
        }, 18_000);
      },
      onTownChannelSnapshot: (posts) => {
        setTownChannelPosts(posts);
      },
      onTownRaidLockdown: (payload) => {
        if (payload.active) {
          setActiveRaidLockdown({
            attackerName: payload.attackerName,
            endsAtMs: payload.endsAtMs ?? Date.now() + 60_000,
            shelteredCount: payload.shelteredCount ?? 0,
            announcementBody:
              payload.announcementBody ??
              `TOWN UNDER ATTACK! ${payload.attackerName} is raiding the valley — citizens sheltering indoors!`,
          });
          triggerMediumHaptic();
          showToast(
            `UNDER ATTACK! ${payload.attackerName} is raiding! Citizens sheltering indoors!`,
          );
        } else {
          setActiveRaidLockdown(null);
          showToast(
            payload.defenderWon === true
              ? `ALL CLEAR! Town defenses repelled ${payload.attackerName}'s raid!`
              : `RAID ENDED: ${payload.attackerName}'s raiders have retreated.`,
          );
        }
      },
      onTownChannelPost: (post) => {
        setTownChannelPosts((prev) => {
          for (let i = 0; i < prev.length; i += 1) {
            if (prev[i].id === post.id) {
              return prev;
            }
          }

          return [post, ...prev].slice(0, 50);
        });

        if (
          post.category === "CANDIDACY" ||
          post.category === "PROTEST" ||
          post.category === "WEDDING_INVITE" ||
          post.category === "CULT_INVITE" ||
          post.category === "OCCUPATION_CHANGE" ||
          post.category === "ELECTION_RESULT" ||
          post.category === "JOB_OFFER" ||
          post.category === "WANTED_ALERT"
        ) {
          showToast(
            `${post.authorName}: ${post.body.slice(0, 76)}${post.body.length > 76 ? "…" : ""}`,
          );
        }
      },
      onElectionPollSync: (poll) => {
        setElectionPoll(poll);
      },
      onMiningStateSync: (state) => {
        setMiningState(state);
      },
      onCrimeReportSync: (report) => {
        crimeReportRef.current = report;

        if (focusedBuildingSpriteRef.current === "policeStation") {
          setCrimeReport(report);
        }
      },
      onPlayerCrimeStateSync: (state) => {
        setPlayerCrimeState(state);

        if (state.isJailed) {
          setFocusedBuildingId(null);
          setFocusedVillagerIndex(null);
          setChatVillagerIndex(null);
          setGreenhouseOpen(false);
          setRanchOpen(false);
          setBankOpen(false);
          setTownHallOpen(false);
          setMiningPanelOpen(false);
          setCrimePanelOpen(true);
        }
      },
      onSurvivalSync: (snapshot) => {
        setSurvivalSnapshot(snapshot);

        if (snapshot.survival.isDead) {
          setHospitalOpen(true);
        }
      },
      onWorkPouchSync: (payload) => {
        applyWorkPouchSyncPayload(payload);
      },
      onDeathAlert: (alert) => {
        setActiveDeathAlert(alert);
        setSurvivalSnapshot((prev) => {
          if (prev === null) {
            return null;
          }

          const exists = prev.tombstones.some(
            (t) => t.tombstoneId === alert.tombstone.tombstoneId,
          );

          if (exists) {
            return prev;
          }

          return {
            ...prev,
            tombstones: [alert.tombstone, ...prev.tombstones].slice(0, 60),
          };
        });
        setChatVillagerIndex((currIdx) => {
          if (currIdx === null) {
            return null;
          }

          const chattingNpc = activeVillagersRef.current[currIdx];

          if (
            chattingNpc !== undefined &&
            alert.tombstone.victimKind === "NPC" &&
            chattingNpc.name.toLowerCase() ===
              alert.tombstone.victimName.toLowerCase()
          ) {
            return null;
          }

          return currIdx;
        });
        showToast(alert.headline);
      },
    });

    syncClientRef.current = client;
    void client.start(initialCoins);

    return () => {
      if (incomingApproachTimerRef.current !== null) {
        clearTimeout(incomingApproachTimerRef.current);
        incomingApproachTimerRef.current = null;
      }

      client.stop();
      syncClientRef.current = null;
    };
  }, [showToast]);

  // Hydrate server-authoritative Business Pouch & work-hours flag on connect
  useEffect(() => {
    if (!liveConnected) {
      return;
    }

    let cancelled = false;

    void fetchWorkPouchRpc().then((res) => {
      if (cancelled || !res.ok) {
        return;
      }

      applyWorkPouchSyncPayload(res);
    });

    return () => {
      cancelled = true;
    };
  }, [liveConnected]);

  // Reconcile any pre-existing non-citizen occupation so holding a job never coexists with Mayor office
  useEffect(() => {
    if (
      activeTownId !== homeTownId ||
      playerOccupation === "citizen" ||
      playerOccupation === "hero" ||
      governance.officeHolder !== "PLAYER"
    ) {
      return;
    }

    const fallbackMayor =
      activeVillagersRef.current.find((v) => v.role !== "criminal") ??
      activeVillagersRef.current[0];

    setGovernance((prev) => {
      if (prev.officeHolder !== "PLAYER") {
        return prev;
      }

      const updated: TownGovernanceState = {
        ...prev,
        officeHolder: "NPC_MAYOR",
        officeHolderNpcId: fallbackMayor?.id ?? null,
        officeHolderName: fallbackMayor?.name ?? "Mayor Barnaby",
      };

      governanceRef.current = updated;
      saveTownGovernance(updated);

      return updated;
    });

    if (!liveConnected) {
      return;
    }

    let cancelled = false;

    void switchPlayerOccupationRpc(playerOccupation, "").then((rpcRes) => {
      if (cancelled || !rpcRes.ok || rpcRes.officeHolder === undefined) {
        return;
      }

      const resolvedHolder = rpcRes.officeHolder;

      setGovernance((prev) => {
        const updated: TownGovernanceState = {
          ...prev,
          officeHolder: resolvedHolder,
          officeHolderNpcId:
            rpcRes.officeHolderNpcId !== undefined
              ? rpcRes.officeHolderNpcId
              : prev.officeHolderNpcId,
          officeHolderName: rpcRes.officeHolderName ?? prev.officeHolderName,
        };

        governanceRef.current = updated;
        saveTownGovernance(updated);

        return updated;
      });
    });

    return () => {
      cancelled = true;
    };
  }, [
    liveConnected,
    activeTownId,
    homeTownId,
    playerOccupation,
    governance.officeHolder,
  ]);

  // Refresh the 2-hour seasonal countdown once per minute & run pure seasonal/20m payroll settlements
  useEffect(() => {
    const interval = setInterval(() => {
      const freshNow = Date.now();

      setNowMs(freshNow);

      const nextClock = computeSeasonalClockState(seasonEpochMs, freshNow);
      const currentGov = governanceRef.current;
      let updated = currentGov;
      let toastToEmit: string | null = null;

      const upkeep = applySeasonalBarracksUpkeep(
        currentGov,
        nextClock.cycleNumber,
      );

      if (upkeep.applied) {
        updated = upkeep.nextGovernance;

        if (upkeep.deductedFc > 0 || upkeep.shortfallFc > 0) {
          toastToEmit =
            upkeep.shortfallFc > 0
              ? `Barracks Seasonal Pay: -${upkeep.deductedFc} FC from Treasury (${upkeep.shortfallFc} FC shortfall for ${upkeep.totalSoldiers} soldiers)`
              : `Barracks Seasonal Pay: -${upkeep.deductedFc} FC auto-deducted from Treasury for ${upkeep.totalSoldiers} soldiers`;
        }
      }

      if (syncClientRef.current?.isSocketOpen() === true) {
        // Server-authoritative 20m payroll settlement on Bun backend (prevents client treasury drift)
        syncClientRef.current.sendRunPaydayCycle();
      } else {
        const payday = runTownSixHourPaydayCycle({
          buildings: buildingsRef.current,
          governance: updated,
          season: nextClock.season,
          economyBuildingCount: economyBuildingCountRef.current,
          nowMs: freshNow,
        });

        if (payday.ran) {
          updated = payday.nextGovernance;
          toastToEmit = payday.summaryHeadline;

          if (payday.autoPaidPlayerFc > 0) {
            const nextWalletCoins = Math.max(
              0,
              Math.round(coinsRef.current + payday.autoPaidPlayerFc),
            );

            coinsRef.current = nextWalletCoins;
            saveFounderCoins(nextWalletCoins);
            setCoins(nextWalletCoins);
          }
        }
      }

      if (updated !== currentGov) {
        governanceRef.current = updated;
        saveTownGovernance(updated);
        setGovernance(updated);
      }

      if (toastToEmit !== null) {
        showToast(toastToEmit);
      }
    }, 60_000);

    return () => {
      clearInterval(interval);
    };
  }, [seasonEpochMs, showToast]);

  // Natural wilderness reforestation: saplings sprout automatically up to the grown-tree cap
  useEffect(() => {
    const interval = setInterval(() => {
      const now = Date.now();
      const workingTrees: ValleyPlantedTree[] = [...plantedTreesRef.current];

      if (!canSpawnWildernessSapling(workingTrees, now)) {
        return;
      }

      const newlySprouted: ValleyPlantedTree[] = [];

      for (let s = 0; s < WILDERNESS_SPAWNS_PER_TICK; s += 1) {
        if (!canSpawnWildernessSapling(workingTrees, now)) {
          break;
        }

        const spot = findWildernessTreeSpawnTile(
          buildingsRef.current,
          valleyTilesRef.current,
          workingTrees,
        );

        if (spot === null) {
          break;
        }

        const wildTree: ValleyPlantedTree = {
          id: `wild_tree_${now}_${s}_${spot.tileX}_${spot.tileY}`,
          tileX: spot.tileX,
          tileY: spot.tileY,
          plantedAtMs: now,
          matureAtMs: now + VALLEY_TREE_GROW_MS,
        };

        upsertValleyTree(wildTree);
        newlySprouted.push(wildTree);
        workingTrees.push(wildTree);
      }

      if (newlySprouted.length > 0) {
        setPlantedTrees((prev) => {
          const room = Math.max(0, MAX_TOTAL_VALLEY_TREES - prev.length);

          if (room <= 0) {
            return prev;
          }

          return [...prev, ...newlySprouted.slice(0, room)];
        });
      }
    }, WILDERNESS_REFOREST_INTERVAL_MS);

    return () => {
      clearInterval(interval);
    };
  }, []);

  // Sync dynamic Valley Bank loan APR / savings APY whenever town economy or Mayor rate changes
  useEffect(() => {
    setDynamicBankRatesFromEconomy({
      season,
      treasuryFc: governance.townTreasuryFc,
      isSubsidized: governance.winterPolicy !== "AUSTERITY",
      mayorInterestRatePct: municipalFinance?.bankInterestRatePct,
    });
  }, [
    season,
    governance.townTreasuryFc,
    governance.winterPolicy,
    municipalFinance?.bankInterestRatePct,
  ]);

  // Zero-polling exact wakeup timer for trees, crops, Winter soil refreeze & node respawns
  useEffect(() => {
    const nowSnapshot = Date.now();

    const baseWakeupMs = computeNextWorldWakeupMs(
      plantedTrees,
      plantedCrops,
      valleyTiles,
      nodeCooldowns,
      buildings,
      nowSnapshot,
    );

    const activeMiningEndsAtMs = miningState?.active?.endsAtMs ?? null;

    const miningWakeupMs =
      activeMiningEndsAtMs !== null && activeMiningEndsAtMs > nowSnapshot
        ? activeMiningEndsAtMs
        : null;

    const nextWakeupMs =
      baseWakeupMs !== null && miningWakeupMs !== null
        ? Math.min(baseWakeupMs, miningWakeupMs)
        : (baseWakeupMs ?? miningWakeupMs);

    if (nextWakeupMs === null) {
      return;
    }

    const delayMs = Math.max(50, nextWakeupMs - nowSnapshot + 25);

    const timer = setTimeout(() => {
      const freshNow = Date.now();
      const expiredKeys = new Set<string>();

      for (let i = 0; i < valleyTiles.length; i += 1) {
        const tile = valleyTiles[i];

        if (
          tile.kind === "FARM_SOIL" &&
          tile.refreezeAtMs !== null &&
          tile.refreezeAtMs <= freshNow
        ) {
          deleteValleyTile(tile.tileX, tile.tileY);
          deleteValleyCropAtTile(tile.tileX, tile.tileY);
          expiredKeys.add(`${tile.tileX}_${tile.tileY}`);
        }
      }

      if (expiredKeys.size > 0) {
        setValleyTiles((prev) =>
          prev.filter((t) => !expiredKeys.has(`${t.tileX}_${t.tileY}`)),
        );
        setPlantedCrops((prev) =>
          prev.filter((c) => !expiredKeys.has(`${c.tileX}_${c.tileY}`)),
        );
      }

      setNowMs(freshNow);
      setNodeCooldowns((prev) => {
        const next = prev.filter((c) => c.readyAtMs > freshNow);

        return next.length === prev.length ? prev : next;
      });
    }, delayMs);

    return () => {
      clearTimeout(timer);
    };
  }, [
    plantedTrees,
    plantedCrops,
    valleyTiles,
    nodeCooldowns,
    buildings,
    miningState?.active?.endsAtMs,
    nowMs,
  ]);

  const commitCoins = (nextCoins: number): void => {
    const safe = Math.max(0, Math.round(nextCoins));

    saveFounderCoins(safe);
    setCoins(safe);
  };

  const commitPouch = (nextEntries: PouchEntry[]): void => {
    savePouchEntries(nextEntries);
    setPouchEntries(nextEntries);
  };

  const hydrateRanchPouch = (backpack: RanchBackpack): PouchEntry[] => {
    const nextPouch = hydratePouchFromServerBackpack(
      backpack,
      resolveServerPouchIcon,
    );

    commitPouch(nextPouch);

    return nextPouch;
  };

  const applyRanchSuccess = (res: RanchRpcSuccessBase): PouchEntry[] => {
    const nextPouch = hydrateRanchPouch(res.backpack);

    setRanchState(res.ranchState);
    saveCachedLivestockRanchState(res.ranchState);
    commitCoins(res.liquidCoinsFc);

    return nextPouch;
  };

  const commitGovernance = (nextGov: TownGovernanceState): void => {
    saveTownGovernance(nextGov);
    setGovernance(nextGov);
  };

  const requireServerConnection = (actionLabel: string): boolean => {
    if (!liveConnected) {
      showToast(`Server connection required to ${actionLabel}.`);

      return false;
    }

    return true;
  };

  const handleHarvestWorldNode = (nodeId: string): void => {
    if (activeTownIdRef.current !== homeTownId) {
      return;
    }

    if (!requireServerConnection("harvest resources")) {
      return;
    }

    const node = VALLEY_WORLD_NODES.find((n) => n.id === nodeId);

    if (node === undefined) {
      return;
    }

    const currentNow = Date.now();
    const existingCd = nodeCooldowns.find((c) => c.id === nodeId);

    if (existingCd !== undefined && existingCd.readyAtMs > currentNow) {
      const waitSec = Math.ceil((existingCd.readyAtMs - currentNow) / 1000);

      showToast(`${node.label} regenerating (${waitSec}s)`);

      return;
    }

    if (inFlightHarvestNodesRef.current.has(nodeId)) {
      return;
    }

    // Single server-authoritative harvest request; rewards & exact cooldown apply strictly from server `onHarvestResult` / `onHarvestRejected`
    inFlightHarvestNodesRef.current.add(nodeId);
    setTimeout(() => {
      inFlightHarvestNodesRef.current.delete(nodeId);
    }, 2500);

    cmdSeqRef.current += 1;
    const harvestCmdId = `harv_${nodeId}_${currentNow}_${cmdSeqRef.current}`;

    syncClientRef.current?.sendHarvestNode(nodeId, harvestCmdId);
    setNowMs(currentNow);
    triggerLightHaptic();
  };

  const handleCraftRecipe = (recipeId: string): void => {
    if (!requireServerConnection("craft items")) {
      return;
    }

    const recipe = CRAFT_RECIPES.find((r) => r.id === recipeId);

    if (recipe === undefined) {
      return;
    }

    const client = syncClientRef.current;

    if (!client) {
      showToast("Connecting to server...");

      return;
    }

    void client.sendCraftItemRpc(recipeId).then((res) => {
      if (!res.ok) {
        showToast(res.error ?? "Missing ingredients for craft");

        return;
      }

      if (res.liquidCoinsFc !== undefined) {
        const safeCoins = sanitizeServerCoins(res.liquidCoinsFc);

        coinsRef.current = safeCoins;
        saveFounderCoins(safeCoins);
        setCoins(safeCoins);
      }

      if (res.backpack !== undefined) {
        const nextPouch = hydratePouchFromServerBackpack(
          res.backpack,
          resolveServerPouchIcon,
        );

        pouchEntriesRef.current = nextPouch;
        savePouchEntries(nextPouch);
        setPouchEntries(nextPouch);
      }

      triggerMediumHaptic();
      showToast(`Crafted +${recipe.outputQty} ${recipe.name}!`);
    });
  };

  const handleSellItem = (itemId: GameIconKey): void => {
    if (!requireServerConnection("sell items")) {
      return;
    }

    if (!isVisitingOtherTown && governanceRef.current.officeHolder === "PLAYER") {
      showToast(
        "Anti-Corruption Law: Sitting Mayor cannot sell items while in office.",
      );

      return;
    }

    const spec = getEconomyItem(itemId);

    if (spec === null || getPouchQty(pouchEntries, itemId) <= 0) {
      return;
    }

    const sellPriceFc = getLiveItemSellPrice(itemId);

    const nextPouch = adjustPouchItem(pouchEntries, itemId, -1);

    commitPouch(nextPouch);
    commitCoins(coins + sellPriceFc);
    recordPlayerEarning(sellPriceFc);
    const backendSellId = clientIconToBackendItem(itemId);

    if (backendSellId !== null) {
      cmdSeqRef.current += 1;
      syncClientRef.current?.dispatchOptimisticCommand({
        cmdId: `sell_${itemId}_${Date.now()}_${cmdSeqRef.current}`,
        kind: "LOCAL_SELL",
        itemId: backendSellId,
        qtyDelta: -1,
        coinsDelta: sellPriceFc,
      });
    }

    triggerLightHaptic();
    showToast(`Sold ${spec.name} (+${sellPriceFc} FC)`);
  };

  const handleBuySeed = (seedItemId: GameIconKey): void => {
    if (!requireServerConnection("buy seeds")) {
      return;
    }

    const spec = getEconomyItem(seedItemId);

    if (spec === null) {
      return;
    }

    const buyPriceFc = getLiveItemBuyPrice(seedItemId);

    const isSittingMayor =
      !isVisitingOtherTown && governanceRef.current.officeHolder === "PLAYER";

    if (isSittingMayor) {
      if (governanceRef.current.townTreasuryFc < buyPriceFc) {
        showToast("Town Treasury does not have enough Frost Coins");

        return;
      }

      setGovernance((prev) => {
        const updated: TownGovernanceState = {
          ...prev,
          townTreasuryFc: Math.max(0, prev.townTreasuryFc - buyPriceFc),
        };

        governanceRef.current = updated;
        saveTownGovernance(updated);

        return updated;
      });
    } else {
      if (coins < buyPriceFc) {
        showToast("Not enough Frost Coins");

        return;
      }

      commitCoins(coins - buyPriceFc);
      recordPlayerSpending(buyPriceFc);
    }

    commitPouch(adjustPouchItem(pouchEntries, seedItemId, 1));
    const backendSeedId = clientIconToBackendItem(seedItemId);

    if (backendSeedId !== null) {
      cmdSeqRef.current += 1;
      syncClientRef.current?.dispatchOptimisticCommand({
        cmdId: `buy_${seedItemId}_${Date.now()}_${cmdSeqRef.current}`,
        kind: "LOCAL_BUY",
        itemId: backendSeedId,
        qtyDelta: 1,
        coinsDelta: isSittingMayor ? 0 : -buyPriceFc,
      });
    }

    triggerLightHaptic();
    showToast(
      isSittingMayor
        ? `Bought +1 ${spec.name} from Town Treasury (-${buyPriceFc} FC · Public)`
        : `Bought +1 ${spec.name} (-${buyPriceFc} FC)`,
    );
  };

  const handleEatItem = (itemId: GameIconKey): void => {
    if (!requireServerConnection("eat food")) {
      return;
    }

    const spec = getEconomyItem(itemId);
    const nutrition = getMobileFoodNutrition(itemId);

    if (spec === null || nutrition === null || getPouchQty(pouchEntries, itemId) <= 0) {
      return;
    }

    commitPouch(adjustPouchItem(pouchEntries, itemId, -1));
    triggerLightHaptic();

    void eatFoodRpc(itemId).then((res) => {
      if (res.snapshot !== undefined) {
        setSurvivalSnapshot(res.snapshot);
      }

      if (!res.ok) {
        commitPouch(adjustPouchItem(pouchEntriesRef.current, itemId, 1));
        showToast(res.error ?? "Could not eat food right now.");

        return;
      }

      showToast(
        `Ate ${spec.name} (+${nutrition.hungerRestore} Hunger${
          nutrition.hpRestore > 0 ? `, +${nutrition.hpRestore} HP` : ""
        })`,
      );
    });
  };

  const handleTreatWounds = (): void => {
    if (!requireServerConnection("visit Valley Hospital") || hospitalBusy) {
      return;
    }

    setHospitalBusy(true);
    void hospitalHealRpc().then((res) => {
      setHospitalBusy(false);

      if (res.snapshot !== undefined) {
        setSurvivalSnapshot(res.snapshot);
      }

      if (res.liquidCoinsFc !== undefined) {
        commitCoins(res.liquidCoinsFc);
      }

      if (!res.ok) {
        showToast(res.error ?? "Doctor could not treat wounds right now.");

        return;
      }

      triggerMediumHaptic();
      showToast("Doctor treated your wounds — fully healed!");
    });
  };

  const handleReviveAtHospital = (): void => {
    if (!requireServerConnection("revive at Hospital") || hospitalBusy) {
      return;
    }

    setHospitalBusy(true);
    void reviveAtHospitalRpc().then((res) => {
      setHospitalBusy(false);

      if (res.snapshot !== undefined) {
        setSurvivalSnapshot(res.snapshot);
      }

      if (res.liquidCoinsFc !== undefined) {
        commitCoins(res.liquidCoinsFc);
      }

      if (!res.ok) {
        showToast(res.error ?? "Hospital revival failed.");

        return;
      }

      setHospitalOpen(false);
      triggerMediumHaptic();
      showToast("Revived at Valley Hospital with 3 Hearts & 50 Hunger!");
    });
  };

  const handleBuryTownAndReset = (): void => {
    if (!requireServerConnection("bury town and start over") || hospitalBusy) {
      return;
    }

    setHospitalBusy(true);
    void resetTombstonedTownRpc().then((res) => {
      setHospitalBusy(false);

      if (!res.ok) {
        showToast(res.error ?? "Could not reset town right now.");

        return;
      }

      setHospitalOpen(false);
      syncClientRef.current?.stop();
      resetAllLocalTownData();
    });
  };

  const handleOpenTownHall = (tab: TownHallTab = "POLICY"): void => {
    const npcIdMap = new Map<number, string>();

    for (let i = 0; i < activeVillagers.length; i += 1) {
      const overlay = syncClientRef.current?.getVillagerOverlay(i);

      if (
        overlay?.backendNpcId !== undefined &&
        overlay.backendNpcId.trim().length > 0
      ) {
        npcIdMap.set(i, overlay.backendNpcId);
      }
    }

    setTownHallNpcIdByIndex(npcIdMap);
    setFocusedVillagerIndex(null);
    setChatVillagerIndex(null);
    setWalletSettingsOpen(false);
    setBankOpen(false);
    setEditingBuilding(null);
    setTownHallTab(tab);
    setTownHallOpen(true);
    syncClientRef.current?.requestTownFinanceStream();
    syncClientRef.current?.requestLaborMarketStream();
    triggerLightHaptic();
  };

  /**
   * Tool-driven 1x1 tile interaction (no accidental digging in Hand mode!):
   * - BROOM: clears any 1x1 soil, path, or crop back to natural snow/grass.
   * - HOE: tills 1x1 Farm Soil (refreezes back to snow in Dead Winter after 90s).
   * - SHOVEL: lays permanent 1x1 Village Path (never refreezes; speeds up villagers).
   * - SEED: plants the held Seed onto tilled Farm Soil (or Pine Sapling on open ground).
   * - HAND (default): safely harvests mature crops / chops mature trees without modifying land.
   */
  const handleTileTap = (
    blockX: number,
    blockY: number,
    tileX: number,
    tileY: number,
  ): void => {
    const isScouting = activeTownIdRef.current !== homeTownId;

    if (!isScouting) {
      syncClientRef.current?.sendPlayerPositionStream(
        Math.round((tileX / 220) * 63),
        Math.round((tileY / 220) * 63),
      );

      if (editingBuilding !== null) {
        handleMoveEditingBuilding(blockX, blockY);

        return;
      }

      if (editingProp !== null) {
        handleMoveEditingProp(blockX, blockY);

        return;
      }
    }

    for (let i = 0; i < buildings.length; i += 1) {
      const b = buildings[i];
      const bounds = getBuildingTileBounds(b);

      if (
        (b.blockX === blockX && b.blockY === blockY) ||
        (tileX >= bounds.minTx &&
          tileX <= bounds.maxTx &&
          tileY >= bounds.minTy &&
          tileY <= bounds.maxTy)
      ) {
        if (isPlayerJailed) {
          setCrimePanelOpen(true);
          showToast(
            "Locked in Police Holding Cell — cannot interact with buildings while in prison.",
          );

          return;
        }

        triggerLightHaptic();
        setFocusedVillagerIndex(null);
        setFocusedOverlay(undefined);

        if (isScouting && b.spriteKey === "townHall") {
          setFocusedBuildingId(null);
          setVisitedMayorModalOpen(true);
        } else if (
          !isScouting &&
          heldTool.kind === "FISHING_ROD" &&
          (b.spriteKey === "fishingPier" || b.spriteKey === "smokehouse")
        ) {
          setFocusedBuildingId(null);
          setFishingModalTarget({
            buildingId: b.id,
            buildingTitle:
              b.spriteKey === "smokehouse"
                ? "Lakeside Smokehouse"
                : "Lakeside Fishing Pier",
          });

          if (liveConnected) {
            void fetchShopSupplyRpc(b.id, b.spriteKey).then((res) => {
              if (!res.ok) {
                return;
              }

              setActiveShopSupply(res.shopSupply ?? null);
              setActiveShelfPricesFc(res.shelfPricesFc ?? {});
            });
          }
        } else if (
          !isScouting &&
          (b.spriteKey === "greenhouse" || b.spriteKey === "livestockRanch")
        ) {
          // Open BuildingFocusCard so players can switch occupation to Farmer/Rancher AND open plots/pens
          setFocusedBuildingId(b.id);
        } else if (
          !isScouting &&
          resolveReligionIdForSprite(b.spriteKey) !== null
        ) {
          const relId = resolveReligionIdForSprite(b.spriteKey)!;

          setFocusedBuildingId(null);
          setAltarTarget({
            buildingId: b.id,
            religionId: relId,
          });
        } else {
          setFocusedBuildingId(b.id);
        }

        return;
      }
    }

    if (focusedBuildingId !== null) {
      setFocusedBuildingId(null);

      return;
    }

    if (isScouting) {
      return;
    }

    if (heldTool.kind === "FISHING_ROD" && isLakeTile(tileX, tileY)) {
      const pier =
        buildings.find((b) => b.spriteKey === "fishingPier") ??
        buildings.find((b) => b.spriteKey === "smokehouse");

      const targetId = pier?.id ?? "bld_fishing_pier";

      const targetTitle =
        pier?.spriteKey === "smokehouse"
          ? "Lakeside Smokehouse"
          : "Lakeside Fishing Pier";

      triggerLightHaptic();
      setFocusedBuildingId(null);
      setFishingModalTarget({
        buildingId: targetId,
        buildingTitle: targetTitle,
      });

      if (liveConnected && pier !== undefined) {
        void fetchShopSupplyRpc(pier.id, pier.spriteKey).then((res) => {
          if (!res.ok) {
            return;
          }

          setActiveShopSupply(res.shopSupply ?? null);
          setActiveShelfPricesFc(res.shelfPricesFc ?? {});
        });
      }

      return;
    }

    if (!requireServerConnection("modify land or harvest crops")) {
      return;
    }

    const currentNow = getNowMs();

    const existingCrop = plantedCrops.find(
      (c) => c.tileX === tileX && c.tileY === tileY,
    );

    const existingTree = plantedTrees.find(
      (t) => t.tileX === tileX && t.tileY === tileY,
    );

    const existingTile = valleyTiles.find(
      (t) => t.tileX === tileX && t.tileY === tileY,
    );

    // 1. BROOM: cleanly clear any 1x1 tile, path, or crop back to natural snow/grass
    if (heldTool.kind === "BROOM") {
      if (existingCrop !== undefined) {
        deleteValleyCrop(existingCrop.id);
        setPlantedCrops((prev) => prev.filter((c) => c.id !== existingCrop.id));
      }

      if (existingTile !== undefined) {
        deleteValleyTile(tileX, tileY);
        setValleyTiles((prev) =>
          prev.filter((t) => t.tileX !== tileX || t.tileY !== tileY),
        );
        triggerLightHaptic();
        showToast(
          existingTile.kind === "PATH"
            ? "Removed Path square"
            : "Cleared Farm Soil back to snow",
        );

        return;
      }

      if (existingCrop !== undefined) {
        triggerLightHaptic();
        showToast("Cleared crop square");
      }

      return;
    }

    // 2. Always allow harvesting mature/withered crops & mature trees when tapped
    if (existingCrop !== undefined) {
      const def = CROP_DEFINITIONS[existingCrop.cropKind];

      if (season === "WINTER" && !def.winterHardy) {
        deleteValleyCrop(existingCrop.id);
        setPlantedCrops((prev) => prev.filter((c) => c.id !== existingCrop.id));
        triggerLightHaptic();
        showToast(`Cleared frost-withered ${def.name} (grows in Summer)`);

        return;
      }

      const progress = getCropGrowthProgress(existingCrop, currentNow);

      if (progress >= 1) {
        deleteValleyCrop(existingCrop.id);
        setPlantedCrops((prev) => prev.filter((c) => c.id !== existingCrop.id));
        syncClientRef.current?.sendTileTimerAction("CHOP", tileX, tileY);

        const withHarvest = adjustPouchItem(
          pouchEntries,
          def.harvestItemId,
          def.harvestQty,
        );

        commitPouch(adjustPouchItem(withHarvest, def.seedItemId, 1));
        setNowMs(currentNow);
        triggerMediumHaptic();
        showToast(`Harvested +${def.harvestQty} ${def.name} & +1 Seed!`);
      } else {
        showToast(`Growing ${def.name} (${Math.round(progress * 100)}%)`);
      }

      return;
    }

    if (existingTree !== undefined) {
      const progress = getTreeGrowthProgress(existingTree, currentNow);
      const chopYield = resolveValleyTreeChopYield(progress);

      if (!chopYield.choppable) {
        showToast(
          `${chopYield.stageLabel} growing (${Math.round(progress * 100)}%) — too small to chop`,
        );

        return;
      }

      if (playerOccupation === "lumberjack") {
        triggerLightHaptic();
        setTimberSwingTarget({
          buildingTitle: "Pine Timber Grove",
          tileX,
          tileY,
          treeId: existingTree.id,
        });

        return;
      }

      deleteValleyTree(existingTree.id);

      const remainingTrees = plantedTreesRef.current.filter(
        (t) => t.id !== existingTree.id,
      );

      let replacementTree: ValleyPlantedTree | null = null;

      if (canSpawnWildernessSapling(remainingTrees, currentNow)) {
        const spot = findWildernessTreeSpawnTile(
          buildingsRef.current,
          valleyTilesRef.current,
          remainingTrees,
        );

        if (spot !== null) {
          replacementTree = {
            id: `wild_tree_${currentNow}_${spot.tileX}_${spot.tileY}`,
            tileX: spot.tileX,
            tileY: spot.tileY,
            plantedAtMs: currentNow,
            matureAtMs: currentNow + VALLEY_TREE_GROW_MS,
          };

          upsertValleyTree(replacementTree);
        }
      }

      setPlantedTrees((prev) => {
        const filtered = prev.filter((t) => t.id !== existingTree.id);

        if (
          replacementTree !== null &&
          filtered.length < MAX_TOTAL_VALLEY_TREES
        ) {
          return [...filtered, replacementTree];
        }

        return filtered;
      });

      syncClientRef.current?.sendTileTimerAction("CHOP", tileX, tileY);

      const routeLogsToWorkPouch =
        isPlayerEmployedNonOwner && effectiveIsWorkHours;

      if (routeLogsToWorkPouch) {
        setWorkPouch((prev) => ({
          ...prev,
          pine_log: (prev.pine_log ?? 0) + chopYield.pineLogQty,
        }));

        if (chopYield.pineSeedQty > 0) {
          commitPouch(
            adjustPouchItem(pouchEntries, "seedPinecone", chopYield.pineSeedQty),
          );
        }
      } else {
        let nextPouch = adjustPouchItem(
          pouchEntries,
          "pineLog",
          chopYield.pineLogQty,
        );

        if (chopYield.pineSeedQty > 0) {
          nextPouch = adjustPouchItem(
            nextPouch,
            "seedPinecone",
            chopYield.pineSeedQty,
          );
        }

        commitPouch(nextPouch);
      }

      setNowMs(currentNow);
      triggerMediumHaptic();

      const seedSuffix =
        chopYield.pineSeedQty > 0
          ? ` & +${chopYield.pineSeedQty} Pine Seed`
          : "";

      const depositHint = routeLogsToWorkPouch
        ? ` → Business Pouch (${resolvedWorkplaceLabel})`
        : "";

      showToast(
        `Chopped ${chopYield.stageLabel} (+${chopYield.pineLogQty} Pine Log${seedSuffix}${depositHint})`,
      );

      return;
    }

    // 3. Default HAND mode: never accidentally digs or alters empty snow/grass
    if (heldTool.kind === "HAND") {
      if (isPlazaWellTile(tileX, tileY, valleyProps)) {
        showToast("Long-press the Stone Well to relocate it");
      }

      return;
    }

    if (isTileBlockedForLandEdit(tileX, tileY, buildings, valleyProps)) {
      showToast("Space is occupied by a building, lake, or plaza well");

      return;
    }

    // 4. SHOVEL: lay permanent 1x1 Village Path (never refreezes in Winter!)
    if (heldTool.kind === "SHOVEL") {
      const nextTile: StoredValleyTile = {
        tileX,
        tileY,
        kind: "PATH",
        createdAtMs: currentNow,
        refreezeAtMs: null,
      };

      upsertValleyTile(nextTile);
      setValleyTiles((prev) => {
        const next: StoredValleyTile[] = [];

        for (let i = 0; i < prev.length; i += 1) {
          if (prev[i].tileX !== tileX || prev[i].tileY !== tileY) {
            next.push(prev[i]);
          }
        }

        next.push(nextTile);

        return next;
      });
      syncClientRef.current?.sendTileTimerAction(
        "SHOVEL",
        tileX,
        tileY,
        "PATH",
      );
      triggerMediumHaptic();
      showToast("Laid Permanent Village Path (+35% citizen speed)");

      return;
    }

    // 5. FISHING_ROD only interacts with lake water / pier (handled above)
    if (heldTool.kind !== "SEED") {
      return;
    }

    // 6. SEED: plant the currently held Seed!
    if (heldTool.seed === "pine") {
      const coneQty = getPouchQty(pouchEntries, "seedPinecone");

      if (coneQty > 0) {
        commitPouch(adjustPouchItem(pouchEntries, "seedPinecone", -1));
      }

      const newTree: ValleyPlantedTree = {
        id: `vtree_${tileX}_${tileY}`,
        tileX,
        tileY,
        plantedAtMs: currentNow,
        matureAtMs: currentNow + VALLEY_TREE_GROW_MS,
      };

      upsertValleyTree(newTree);
      setPlantedTrees((prev) => [...prev, newTree]);
      syncClientRef.current?.sendTileTimerAction(
        "PLANT",
        tileX,
        tileY,
        "pineTree",
      );
      setNowMs(currentNow);
      triggerLightHaptic();
      showToast("Planted Pine Sapling");

      return;
    }

    // Crop seeds are planted inside the Player Greenhouse (if owned) or Community Greenhouse!
    const ownedGh = buildings.find(
      (b) => b.spriteKey === "greenhouse" && b.id.startsWith("player_biz_"),
    );

    const targetGhId = ownedGh?.id ?? "bld_greenhouse";

    setActiveGreenhouseId(targetGhId);
    setGreenhouseFarm(loadGreenhouseFarmState(targetGhId));
    setGreenhouseOpen(true);
    void fetchGreenhouseStateRpc(targetGhId).then((res) => {
      if (res.ok && res.farmState !== undefined) {
        setGreenhouseFarm(res.farmState);
        saveGreenhouseFarmState(res.farmState, targetGhId);
      }
    });
    showToast(
      ownedGh !== undefined
        ? "Plant crops inside your Player Greenhouse (0% fee)!"
        : "Plant crops inside the Community Greenhouse!",
    );
  };

  /**
   * Long-press any building or movable Plaza Stone Well to enter Move & Rotate mode.
   */
  const handleBlockLongPress = (blockX: number, blockY: number): void => {
    if (activeTownIdRef.current !== homeTownId) {
      return;
    }

    if (!requireServerConnection("move buildings")) {
      return;
    }

    const tappedBuilding = buildings.find(
      (b) => b.blockX === blockX && b.blockY === blockY,
    );

    if (tappedBuilding !== undefined) {
      setFocusedVillagerIndex(null);
      setEditingProp(null);
      setEditingBuilding({ ...tappedBuilding });
      triggerMediumHaptic();

      return;
    }

    const blockMinTx = blockX * 4;
    const blockMaxTx = blockMinTx + 3;
    const blockMinTy = blockY * 4;
    const blockMaxTy = blockMinTy + 3;

    const tappedProp = valleyProps.find((p) => {
      if (p.spriteKey !== "stoneWell") {
        return (
          Math.floor(p.blockX) === blockX && Math.floor(p.blockY) === blockY
        );
      }

      const wBounds = getWellPropTileBounds(p);

      return (
        wBounds.minTx <= blockMaxTx &&
        wBounds.maxTx >= blockMinTx &&
        wBounds.minTy <= blockMaxTy &&
        wBounds.maxTy >= blockMinTy
      );
    });

    if (tappedProp !== undefined) {
      setFocusedVillagerIndex(null);
      setEditingBuilding(null);
      setEditingProp({ ...tappedProp });
      triggerMediumHaptic();
    }
  };

  const handleMoveEditingBuilding = (blockX: number, blockY: number): void => {
    setEditingBuilding((prev) => {
      if (prev === null) {
        return null;
      }

      if (prev.blockX === blockX && prev.blockY === blockY) {
        return prev;
      }

      return { ...prev, blockX, blockY };
    });
    triggerLightHaptic();
  };

  const handleMoveEditingProp = (blockX: number, blockY: number): void => {
    setEditingProp((prev) => {
      if (prev === null) {
        return null;
      }

      if (prev.blockX === blockX && prev.blockY === blockY) {
        return prev;
      }

      return { ...prev, blockX, blockY };
    });
    triggerLightHaptic();
  };

  const handleRotateEditingBuilding = (): void => {
    setEditingBuilding((prev) => {
      if (prev === null) {
        return null;
      }

      return { ...prev, facing: prev.facing === 1 ? 0 : 1 };
    });
    triggerLightHaptic();
  };

  const isEditPlacementValid =
    editingBuilding !== null
      ? canPlaceBuildingOnBlock(
          editingBuilding.blockX,
          editingBuilding.blockY,
          buildings,
          editingBuilding.id,
          valleyProps,
        )
      : editingProp !== null
        ? canPlacePropAtBlock(
            editingProp.blockX,
            editingProp.blockY,
            buildings,
            valleyProps,
            editingProp.id,
          )
        : false;

  const handleConfirmEditingProp = (): void => {
    if (!requireServerConnection("move town props")) {
      return;
    }

    if (editingProp === null || !isEditPlacementValid) {
      return;
    }

    const committedProp = editingProp;

    upsertValleyProp(committedProp);
    setValleyProps((prev) =>
      prev.map((p) => (p.id === committedProp.id ? committedProp : p)),
    );
    setEditingProp(null);
    triggerMediumHaptic();
    showToast("Relocated Plaza Stone Well");
  };

  const handleCancelEditingProp = (): void => {
    setEditingProp(null);
    triggerLightHaptic();
  };

  const handleConfirmEditingBuilding = (): void => {
    if (!requireServerConnection("place buildings")) {
      return;
    }

    if (editingBuilding === null || !isEditPlacementValid) {
      return;
    }

    if (isPlacingNewCottage && coins < pendingBuildCostFc) {
      showToast(
        `Need ${pendingBuildCostFc} FC to build ${VALLEY_BUILDING_LABELS[editingBuilding.spriteKey]}`,
      );

      return;
    }

    const now = Date.now();
    const creatingCottage = isPlacingNewCottage;

    const committed: StoredValleyBuilding = creatingCottage
      ? {
          ...editingBuilding,
          constructionStartedAtMs: now,
          constructionCompletedAtMs: now + 13_000,
        }
      : editingBuilding;

    const bounds = getBuildingTileBounds(committed);

    upsertValleyBuilding(committed);

    for (let ty = bounds.minTy; ty <= bounds.maxTy; ty += 1) {
      for (let tx = bounds.minTx; tx <= bounds.maxTx; tx += 1) {
        deleteValleyTile(tx, ty);
        deleteValleyCropAtTile(tx, ty);
      }
    }

    const nextBuildingsAfterCommit = creatingCottage
      ? [...buildings, committed]
      : buildings.map((item) => (item.id === committed.id ? committed : item));

    setValleyTiles((prev) => {
      const filtered = prev.filter(
        (t) =>
          t.tileX < bounds.minTx ||
          t.tileX > bounds.maxTx ||
          t.tileY < bounds.minTy ||
          t.tileY > bounds.maxTy,
      );

      const pathPoints: TilePoint[] = [];

      for (let i = 0; i < filtered.length; i += 1) {
        if (filtered[i].kind === "PATH") {
          pathPoints.push({
            tileX: filtered[i].tileX,
            tileY: filtered[i].tileY,
          });
        }
      }

      const needed = computeConnectingPathTiles(
        committed,
        nextBuildingsAfterCommit,
        pathPoints,
        valleyProps,
      );

      if (needed.length === 0) {
        return filtered;
      }

      const added: StoredValleyTile[] = [];

      for (let i = 0; i < needed.length; i += 1) {
        const pt = needed[i];

        const newTile: StoredValleyTile = {
          tileX: pt.tileX,
          tileY: pt.tileY,
          kind: "PATH",
          createdAtMs: now,
          refreezeAtMs: null,
        };

        upsertValleyTile(newTile);
        added.push(newTile);
      }

      return [...filtered, ...added];
    });
    setPlantedCrops((prev) =>
      prev.filter(
        (c) =>
          c.tileX < bounds.minTx ||
          c.tileX > bounds.maxTx ||
          c.tileY < bounds.minTy ||
          c.tileY > bounds.maxTy,
      ),
    );
    setBuildings(nextBuildingsAfterCommit);

    setEditingBuilding(null);
    setIsPlacingNewCottage(false);
    triggerMediumHaptic();

    if (creatingCottage) {
      commitCoins(coins - pendingBuildCostFc);
      recordPlayerSpending(pendingBuildCostFc);

      if (committed.spriteKey === "cottage") {
        markCottagePlayerOwned(committed.id);

        const nextNum = residentialCount + 1;

        showToast(
          `Building Citizen Cottage #${nextNum}! +${RESIDENTS_PER_RESIDENTIAL_BUILDING} new citizens moving in`,
        );

        const door = getBuildingDoorTile(committed);

        syncClientRef.current?.sendBuildResidentialStream({
          buildingId: committed.id,
          name: `Citizen Cottage #${nextNum}`,
          doorTileX: door.tileX,
          doorTileY: door.tileY,
        });
      } else {
        markBusinessPlayerOwned(committed);

        const jobAlert = announceNewBuildingJobOpenings(
          committed,
          activeVillagers,
        );

        if (jobAlert !== null) {
          setLaborMarketTick((t) => t + 1);
          showToast(jobAlert.headline);
        } else {
          showToast(
            `Construction started: ${VALLEY_BUILDING_LABELS[committed.spriteKey]}! Builder on site.`,
          );
        }
      }
    }
  };

  const handleCancelEditingBuilding = (): void => {
    setEditingBuilding(null);
    setIsPlacingNewCottage(false);
    triggerLightHaptic();
  };

  const handleSelectVillager = (villagerIndex: number | null): void => {
    if (villagerIndex !== null && isPlayerJailed) {
      setCrimePanelOpen(true);
      showToast(
        "Locked in Police Holding Cell — cannot interact with NPCs while in prison.",
      );

      return;
    }

    setFocusedVillagerIndex(villagerIndex);

    if (villagerIndex !== null) {
      setEditingBuilding(null);
      setChatVillagerIndex(null);
      setTownHallOpen(false);
      setWalletSettingsOpen(false);
      setBankOpen(false);
      triggerLightHaptic();

      const existingOverlay =
        syncClientRef.current?.getVillagerOverlay(villagerIndex);

      setFocusedOverlay(existingOverlay);

      const townPrefix = syncClientRef.current?.currentTownId ?? activeTownId;

      const backendNpcId =
        existingOverlay?.backendNpcId ??
        `${townPrefix}_npc_${villagerIndex + 1}`;

      if (existingOverlay?.persona === null || existingOverlay === undefined) {
        syncClientRef.current?.requestPersonaStream(backendNpcId);
      }
    } else {
      setFocusedOverlay(undefined);
    }
  };

  const handleApplyChatEconomicDelta = (
    villagerIndex: number,
    villagerId: string,
    baseInventory: readonly VillagerInventoryItem[],
    delta: ChatEconomicDelta,
    villagerName?: string,
  ): void => {
    if (!requireServerConnection("complete villager trades or gifts")) {
      return;
    }

    // Only send to server when NOT already settled inside handleNpcChat.
    // Do NOT mutate local coins or pouch ahead of server — TOWN_CREDIT_SYNC snaps both authoritatively!
    if (
      delta.alreadySettledOnServer !== true &&
      (delta.playerCoinsDelta !== 0 ||
        delta.villagerCoinsDelta !== 0 ||
        delta.offerId !== undefined)
    ) {
      syncClientRef.current?.sendNpcTradeDeltaStream(
        villagerIndex,
        delta.playerCoinsDelta,
        delta.villagerCoinsDelta,
        coinsRef.current,
        {
          npcId:
            delta.backendNpcId ??
            syncClientRef.current?.getVillagerOverlay(villagerIndex)
              ?.backendNpcId,
          name: villagerName,
          offerId: delta.offerId,
          loanInterestPct: delta.loanTerms?.interestPct,
          loanPaybackHours: delta.loanTerms?.paybackHours,
          loanRepayTotalFc: delta.loanTerms?.repayTotalFc,
          loanReason: delta.loanTerms?.reason,
        },
      );
      showToast(delta.summaryToast);

      return;
    }

    const nextPlayerCoins = sanitizeServerCoins(
      coinsRef.current + delta.playerCoinsDelta,
    );

    if (delta.playerCoinsDelta !== 0) {
      commitCoins(nextPlayerCoins);

      if (delta.playerCoinsDelta > 0) {
        recordPlayerEarning(delta.playerCoinsDelta);
      } else {
        recordPlayerSpending(-delta.playerCoinsDelta);
      }
    }

    if (delta.villagerCoinsDelta !== 0) {
      adjustVillagerWalletCoins(villagerId, delta.villagerCoinsDelta);
      setVillagerWalletTick((t) => t + 1);
    }

    let nextPouch = pouchEntriesRef.current;

    if (delta.playerItemGive !== null) {
      nextPouch = adjustPouchItem(
        nextPouch,
        delta.playerItemGive.itemId,
        -delta.playerItemGive.qty,
      );
    }

    if (delta.playerItemGain !== null) {
      nextPouch = adjustPouchItem(
        nextPouch,
        delta.playerItemGain.itemId,
        delta.playerItemGain.qty,
      );
    }

    if (nextPouch !== pouchEntriesRef.current) {
      commitPouch([...nextPouch]);
    }

    if (delta.villagerItemDelta !== null || delta.villagerItemGain !== null) {
      setVillagerInventories((prev) => {
        const current = prev.get(villagerId) ?? baseInventory;
        const updated: VillagerInventoryItem[] = [];

        for (let i = 0; i < current.length; i += 1) {
          const entry = current[i];
          let qty = entry.qty;

          if (
            delta.villagerItemDelta !== null &&
            entry.item.toLowerCase() ===
              delta.villagerItemDelta.item.toLowerCase()
          ) {
            qty += delta.villagerItemDelta.qtyDelta;
          }

          if (qty > 0) {
            updated.push({ item: entry.item, qty });
          }
        }

        if (delta.villagerItemGain !== null) {
          const g = delta.villagerItemGain;

          const existingPos = updated.findIndex(
            (u) => u.item.toLowerCase() === g.item.toLowerCase(),
          );

          if (existingPos >= 0) {
            updated[existingPos] = {
              item: updated[existingPos].item,
              qty: updated[existingPos].qty + g.qty,
            };
          } else {
            updated.push({ item: g.item, qty: g.qty });
          }
        }

        const nextMap = new Map(prev);

        nextMap.set(villagerId, updated);

        return nextMap;
      });
    }

    triggerMediumHaptic();
    showToast(delta.summaryToast);
  };

  const handleSwitchVisitedTown = (nextTownId: string): void => {
    const returningHome = nextTownId === homeTownId;

    activeTownIdRef.current = nextTownId;
    setFocusedBuildingId(null);
    setFocusedVillagerIndex(null);
    setFocusedOverlay(undefined);
    setTownHallOpen(false);
    setVisitedMayorModalOpen(false);
    setEditingBuilding(null);
    setEditingProp(null);
    setActiveWedding(null);
    setActiveWantedHeist(null);
    setActiveRaidLockdown(null);

    layoutVersionRef.current = 0;
    pendingOutgoingLayoutVersionRef.current = 0;
    lastSyncedBuildingSigRef.current = "";
    lastSyncedTilesRef.current.clear();
    lastSyncedPropSigRef.current = "";

    if (returningHome) {
      const homeProps = loadValleyProps();
      const homeBuildings = loadValleyBuildings();

      setVisitedTownIntel(null);
      setValleyProps(homeProps);
      setBuildings(homeBuildings);
      setValleyTiles(
        loadValleyTiles(homeBuildings, homeProps).filter(
          (t) => t.kind !== "FARM_SOIL",
        ),
      );
      setGovernance(loadTownGovernance());
    } else {
      setBuildings([]);
      setValleyTiles([]);
      setValleyProps([]);
      setVisitedTownIntel({
        townName: nextTownId,
        officeHolder: "PLAYER",
        officeHolderName: "Town Mayor",
        taxRatePct: 10,
        treasuryFc: 0,
      });
    }

    syncClientRef.current?.switchTown(nextTownId);
    setActiveTownId(nextTownId);
    triggerMediumHaptic();
    showToast(
      returningHome
        ? "Returned to Home Valley"
        : "Scout Mode — tap buildings or Mayor to inspect, or Attack",
    );
  };

  const handleChangeTaxRate = (delta: number): void => {
    if (!requireServerConnection("change tax rate")) {
      return;
    }

    if (governance.officeHolder !== "PLAYER") {
      showToast("Only the sitting Mayor can adjust town tax rates.");

      return;
    }

    const nextTax = Math.max(
      MIN_BUSINESS_TAX_PCT,
      Math.min(MAX_BUSINESS_TAX_PCT, governance.taxRatePct + delta),
    );

    if (nextTax === governance.taxRatePct) {
      return;
    }

    const draft: TownGovernanceState = { ...governance, taxRatePct: nextTax };

    commitGovernance({
      ...draft,
      approvalPct: computeProjectedApproval(draft, season),
    });
    triggerLightHaptic();
    void setTownTaxRateRpc(nextTax);
  };

  const handleDonateRelief = (): void => {
    if (!requireServerConnection("donate supplies to citizens")) {
      return;
    }

    if (isDonatingSupplyRef.current) {
      return;
    }

    const stewQty = getPouchQty(pouchEntries, "fishStew");
    const woodQty = getPouchQty(pouchEntries, "firewood");

    if (stewQty < 1 && woodQty < 1) {
      showToast("Need Fish Stew or Firewood in your pouch to donate");

      return;
    }

    const chosenBackendItem = stewQty >= 1 ? "fish_stew" : "firewood";
    const chosenClientItem = stewQty >= 1 ? "fishStew" : "firewood";
    const maxCount = Math.min(20, stewQty >= 1 ? stewQty : woodQty);

    isDonatingSupplyRef.current = true;

    void donateCampaignSupplyRpc(chosenBackendItem, maxCount)
      .then((res) => {
        if (!res.ok) {
          showToast(res.error ?? "Could not distribute supplies right now.");

          return;
        }

        if (res.donatedCount > 0) {
          const nextPouch = adjustPouchItem(
            pouchEntriesRef.current,
            chosenClientItem,
            -res.donatedCount,
          );

          commitPouch(nextPouch);
        }

        if (res.mayorContenders !== undefined) {
          setMayorContenders(res.mayorContenders);
        }

        setGovernance((prev) => {
          const updated: TownGovernanceState = {
            ...prev,
            approvalPct: res.playerApprovalPct ?? prev.approvalPct,
            incumbentApprovalPct:
              res.incumbentApprovalPct ?? prev.incumbentApprovalPct,
            reliefDonations: prev.reliefDonations + res.donatedCount,
          };

          saveTownGovernance(updated);

          return updated;
        });
        triggerMediumHaptic();
        showToast(
          `Donated ${res.donatedCount}× ${res.itemName ?? "supplies"} to ${res.donatedCount} citizens — ${res.supportersGained} backed you (${res.playerApprovalPct ?? governance.approvalPct}% approval)!`,
        );
      })
      .finally(() => {
        isDonatingSupplyRef.current = false;
      });
  };

  const handleRunElection = (): void => {
    if (!requireServerConnection("hold elections")) {
      return;
    }

    const windowStatus = canHoldSummerElection(
      season,
      seasonalClock.cycleNumber,
      governance.lastElectionCycle,
    );

    if (!windowStatus.allowed) {
      showToast(windowStatus.reason ?? "Elections are held every Summer.");

      return;
    }

    const result = runTownElection(governance, season);

    setLastElection(result);
    commitGovernance({
      ...governance,
      officeHolder: result.winner,
      electionCount: governance.electionCount + 1,
      lastElectionCycle: seasonalClock.cycleNumber,
      taxRatePct:
        result.winner === "AI_STERLING"
          ? 15
          : result.winner === "AI_BARNABY"
            ? 10
            : governance.taxRatePct,
      winterPolicy:
        result.winner === "AI_VESPER"
          ? "AUSTERITY"
          : result.winner === "AI_BARNABY"
            ? "TARGETED_ESSENTIALS"
            : governance.winterPolicy,
    });
    triggerMediumHaptic();
    showToast(result.headline);

    const liveApproval = computeProjectedApproval(governance, season);

    syncClientRef.current?.sendHoldElectionStream(
      liveApproval,
      season,
      seasonalClock.cycleNumber,
    );
  };

  const handleTrainUnit = (unitKey: ArmyUnitKey): void => {
    if (!requireServerConnection("train units")) {
      return;
    }

    if (governance.officeHolder !== "PLAYER") {
      showToast(
        "Only the sitting Town Mayor can recruit army units. Win the Summer election to command the military!",
      );

      return;
    }

    const spec = getArmyUnitSpec(unitKey);
    const rules = getRaidCommandRules(governance.officeHolder);
    const totalArmy = getTotalWarbandCount(governance.warband);
    const costFc = getUnitTrainingCoinCost(spec, governance.officeHolder);
    const stewQty = getPouchQty(pouchEntries, "fishStew");

    const currentTreasuryFc =
      municipalFinance?.treasuryFc ?? governance.townTreasuryFc;

    if (
      totalArmy >= rules.maxArmyCount ||
      currentTreasuryFc < costFc ||
      stewQty < spec.fishStewCost
    ) {
      if (currentTreasuryFc < costFc) {
        showToast(
          `Need ${costFc} FC in Town Treasury to recruit ${spec.name} (Treasury has ${currentTreasuryFc} FC).`,
        );
      }

      return;
    }

    if (spec.fishStewCost > 0) {
      commitPouch(
        adjustPouchItem(pouchEntries, "fishStew", -spec.fishStewCost),
      );
    }

    const nextTreasuryFc = Math.max(0, currentTreasuryFc - costFc);
    setMunicipalFinance((prev) =>
      prev === null ? null : { ...prev, treasuryFc: nextTreasuryFc },
    );

    const nextWarband: WarbandSlot[] = [];
    let updated = false;

    for (let i = 0; i < governance.warband.length; i += 1) {
      const slot = governance.warband[i];

      if (slot.unitKey === unitKey) {
        nextWarband.push({ unitKey, count: slot.count + 1 });
        updated = true;
      } else {
        nextWarband.push(slot);
      }
    }

    if (!updated) {
      nextWarband.push({ unitKey, count: 1 });
    }

    const prevGovernance = governance;
    commitGovernance({
      ...governance,
      townTreasuryFc: nextTreasuryFc,
      warband: nextWarband,
    });
    void trainArmyUnitRpc(unitKey).then((res) => {
      if (!res.ok) {
        commitGovernance(prevGovernance);

        if (res.error !== undefined) {
          showToast(res.error);
        }

        return;
      }

      if (res.trainedArmyUnits !== undefined) {
        const syncedWarband: WarbandSlot[] = [];

        for (const [k, v] of Object.entries(res.trainedArmyUnits)) {
          const cnt = Math.max(0, Math.floor(v ?? 0));

          if (cnt > 0) {
            // SAFETY: `trainedArmyUnits` keys are validated `ArmyUnitKey` literals from `SurvivalRpcEnvelopeOut`.
            syncedWarband.push({ unitKey: k as ArmyUnitKey, count: cnt });
          }
        }

        commitGovernance({
          ...governanceRef.current,
          warband: syncedWarband,
        });
      }
    });
    triggerLightHaptic();
    showToast(`Recruited +1 ${spec.name} (-${costFc} FC from Town Treasury)`);
  };

  const handleLaunchRaid = (town: RivalTownBlueprint): void => {
    if (!requireServerConnection("launch raids")) {
      return;
    }

    if (governance.officeHolder !== "PLAYER") {
      showToast(
        "Only the sitting Town Mayor can launch raids. Win the Summer election to command the military!",
      );

      return;
    }

    setTownHallOpen(false);
    setActiveRaidTown(town);
    triggerMediumHaptic();
  };

  const handleFinishRaid = (summary: RaidOutcomeSummary): void => {
    setActiveRaidTown(null);
    triggerMediumHaptic();

    // Server broadcasts (RAID_ENDED, TOWN_FINANCE_SYNC, TOWN_SNAPSHOT, AUTH_VERIFIED)
    // authoritatively update town treasury, backpack/pouch items, and authorityRank.
    syncClientRef.current?.requestTownFinanceStream();

    if (summary.won) {
      const parts: string[] = [];

      if (summary.raiderTownTreasuryGainFc > 0) {
        parts.push(`+${summary.raiderTownTreasuryGainFc} FC Treasury`);
      }

      if (summary.fishEarned > 0) {
        parts.push(`+${summary.fishEarned} Trout`);
      }

      if (summary.firewoodEarned > 0) {
        parts.push(`+${summary.firewoodEarned} Wood`);
      }

      parts.push(
        `Authority ${summary.authorityDelta >= 0 ? "+" : ""}${summary.authorityDelta}`,
      );

      showToast(`Raid Victory (${summary.stars}★): ${parts.join(" · ")}`);
    } else {
      showToast(
        `Raid Ended (${summary.destructionPct}% · Authority ${summary.authorityDelta})`,
      );
    }
  };

  const handleBuyBuildingShopItem = (
    itemId: GameIconKey,
    itemName: string,
    unitPriceFc: number,
    shopTitle: string,
  ): void => {
    if (!requireServerConnection("buy shop goods")) {
      return;
    }

    const isSittingMayor =
      !isVisitingOtherTown && governanceRef.current.officeHolder === "PLAYER";

    const availableTreasuryFc =
      municipalFinance?.treasuryFc ?? governanceRef.current.townTreasuryFc;

    if (isSittingMayor) {
      if (availableTreasuryFc < unitPriceFc) {
        showToast(
          `Need ${unitPriceFc} FC in Town Treasury to buy ${itemName}.`,
        );

        return;
      }

      const nextTreasury = Math.max(0, availableTreasuryFc - unitPriceFc);

      setGovernance((prev) => {
        const updated: TownGovernanceState = {
          ...prev,
          townTreasuryFc: nextTreasury,
        };

        governanceRef.current = updated;
        saveTownGovernance(updated);

        return updated;
      });
    } else {
      if (coins < unitPriceFc) {
        showToast(`Need ${unitPriceFc} FC to buy ${itemName}.`);

        return;
      }

      commitCoins(coins - unitPriceFc);
    }

    commitPouch(adjustPouchItem(pouchEntries, itemId, 1));
    recordPlayerSpending(unitPriceFc);

    const backendItem = clientIconToBackendItem(itemId);

    if (backendItem !== null) {
      syncClientRef.current?.dispatchOptimisticCommand({
        cmdId: `buy_${Date.now().toString(36)}`,
        kind: "LOCAL_BUY",
        itemId: backendItem,
        qtyDelta: 1,
        coinsDelta: isSittingMayor ? 0 : -unitPriceFc,
      });
    }

    triggerMediumHaptic();
    showToast(
      isSittingMayor
        ? `Bought 1× ${itemName} from Town Treasury (-${unitPriceFc} FC · Public)`
        : `Bought 1× ${itemName} at ${shopTitle} (-${unitPriceFc} FC)`,
    );
  };

  const handleQuickBankDeposit = (amountFc: number): void => {
    if (!requireServerConnection("deposit coins")) {
      return;
    }

    const prevCoins = coinsRef.current;
    const res = depositPlayerSavings(prevCoins, amountFc);

    if (!res.ok) {
      showToast(res.error ?? "Deposit declined.");

      return;
    }

    // Wait for authoritative BANK_ACTION_ACK before mutating wallet balance
    syncClientRef.current?.sendBankActionStream("DEPOSIT", amountFc, prevCoins);
    triggerMediumHaptic();
    showToast(`Submitting ${amountFc} FC deposit...`);
  };

  const handleQuickBankBorrow = (amountFc: number): void => {
    if (!requireServerConnection("borrow loans")) {
      return;
    }

    const prevCoins = coinsRef.current;
    const res = borrowPlayerBankLoan(prevCoins, amountFc);

    if (!res.ok) {
      showToast(res.error ?? "Loan declined.");

      return;
    }

    syncClientRef.current?.sendBankActionStream("BORROW", amountFc, prevCoins);
    triggerMediumHaptic();
    showToast(`Requesting ${amountFc} FC loan...`);
  };

  // P0a: Register town building, tile & prop layout with Bun backend (debounced 350ms + tile deltas + monotonic version)
  useEffect(() => {
    if (!liveConnected || activeTownId !== homeTownId) {
      lastSyncedBuildingSigRef.current = "";
      lastSyncedTilesRef.current.clear();
      lastSyncedPropSigRef.current = "";

      return;
    }

    if (applyingServerLayoutRef.current) {
      applyingServerLayoutRef.current = false;

      return;
    }

    const timer = setTimeout(() => {
      const client = syncClientRef.current;

      if (client === null) {
        return;
      }

      const buildingSig = buildings
        .map((b) => `${b.id}:${b.blockX},${b.blockY},${b.facing}`)
        .join("|");

      const propSig = valleyProps
        .map((p) => `${p.id}:${p.spriteKey},${p.blockX},${p.blockY}`)
        .join("|");

      const nextTilesMap = new Map<string, string>();

      for (let i = 0; i < valleyTiles.length; i += 1) {
        const t = valleyTiles[i];

        nextTilesMap.set(`${t.tileX},${t.tileY}`, t.kind);
      }

      const nextVersion =
        Math.max(
          layoutVersionRef.current,
          pendingOutgoingLayoutVersionRef.current,
        ) + 1;

      if (
        lastSyncedBuildingSigRef.current !== "" &&
        lastSyncedBuildingSigRef.current === buildingSig &&
        lastSyncedPropSigRef.current === propSig
      ) {
        const prevMap = lastSyncedTilesRef.current;

        const addedTiles: {
          readonly x: number;
          readonly y: number;
          readonly kind: string;
        }[] = [];

        const removedTiles: { readonly x: number; readonly y: number }[] = [];

        for (let i = 0; i < valleyTiles.length; i += 1) {
          const t = valleyTiles[i];
          const key = `${t.tileX},${t.tileY}`;

          if (prevMap.get(key) !== t.kind) {
            addedTiles.push({ x: t.tileX, y: t.tileY, kind: t.kind });
          }
        }

        for (const [key] of prevMap) {
          if (!nextTilesMap.has(key)) {
            const parts = key.split(",");

            removedTiles.push({
              x: Number(parts[0]),
              y: Number(parts[1]),
            });
          }
        }

        lastSyncedTilesRef.current = nextTilesMap;

        if (addedTiles.length > 0 || removedTiles.length > 0) {
          pendingOutgoingLayoutVersionRef.current = nextVersion;
          client.sendSyncWorldLayoutDelta(
            addedTiles,
            removedTiles,
            nextVersion,
          );
        }

        return;
      }

      lastSyncedBuildingSigRef.current = buildingSig;
      lastSyncedTilesRef.current = nextTilesMap;
      lastSyncedPropSigRef.current = propSig;
      pendingOutgoingLayoutVersionRef.current = nextVersion;

      client.sendSyncWorldLayout(
        buildings.map((b) => ({
          id: b.id,
          blockX: b.blockX,
          blockY: b.blockY,
          spriteKey: b.spriteKey,
          drawWidth: b.drawWidth,
          facing: String(b.facing),
        })),
        valleyTiles.map((t) => ({
          x: t.tileX,
          y: t.tileY,
          kind: t.kind,
        })),
        nextVersion,
        valleyProps.map((p) => ({
          id: p.id,
          spriteKey: p.spriteKey,
          blockX: p.blockX,
          blockY: p.blockY,
          drawWidth: p.drawWidth,
          glowRadius: p.glowRadius,
        })),
      );
    }, 350);

    return () => {
      clearTimeout(timer);
    };
  }, [liveConnected, activeTownId, homeTownId, buildings, valleyTiles, valleyProps]);

  const chatVillagerCoins = useMemo(() => {
    void villagerWalletTick;

    if (chatVillagerIndex === null) {
      return 0;
    }

    const target = activeVillagers[chatVillagerIndex];

    if (target === undefined) {
      return 0;
    }

    return loadVillagerWalletCoins(target, focusedOverlay?.coinsAfter);
  }, [
    chatVillagerIndex,
    activeVillagers,
    focusedOverlay?.coinsAfter,
    villagerWalletTick,
  ]);

  const isVisitingOtherTown = activeTownId !== homeTownId;

  const handleSelectVillagerFromCanvas = (idx: number | null): void => {
    if (isVisitingOtherTown) {
      return;
    }

    setFocusedBuildingId(null);
    handleSelectVillager(idx);
  };

  const handleOpenTownHallFromCanvas = (): void => {
    if (isVisitingOtherTown) {
      triggerLightHaptic();
      setFocusedBuildingId(null);
      setVisitedMayorModalOpen(true);

      return;
    }

    const hall = buildings.find((b) => b.spriteKey === "townHall");

    if (hall !== undefined) {
      triggerLightHaptic();
      setFocusedVillagerIndex(null);
      setFocusedOverlay(undefined);
      setFocusedBuildingId(hall.id);
    } else {
      handleOpenTownHall("POLICY");
    }
  };

  const focusedVillager =
    focusedVillagerIndex !== null
      ? (activeVillagers[focusedVillagerIndex] ?? null)
      : null;

  const focusedBuilding =
    focusedBuildingId !== null
      ? (buildings.find((b) => b.id === focusedBuildingId) ?? null)
      : null;

  useEffect(() => {
    focusedBuildingSpriteRef.current = focusedBuilding?.spriteKey ?? null;

    const sprite = focusedBuilding?.spriteKey ?? null;

    const isSupplyShop =
      sprite === "bakery" ||
      sprite === "windmill" ||
      sprite === "sawmill" ||
      sprite === "blacksmith" ||
      sprite === "cheeseCellar" ||
      sprite === "smokehouse" ||
      sprite === "builderShop";

    if (focusedBuilding !== null && isSupplyShop && liveConnected) {
      const targetId = focusedBuilding.id;
      const targetKind = focusedBuilding.spriteKey;
      let supplyCancelled = false;

      void fetchShopSupplyRpc(targetId, targetKind).then((res) => {
        if (supplyCancelled || !res.ok) {
          return;
        }

        setActiveShopSupply(res.shopSupply ?? null);
        setActiveShelfPricesFc(res.shelfPricesFc ?? {});

        if (res.vipContracts !== undefined) {
          setVipContracts(res.vipContracts);
        }
      });

      return () => {
        supplyCancelled = true;
      };
    }

    if (focusedBuilding?.spriteKey !== "policeStation") {
      return;
    }

    let cancelled = false;

    void fetchTownCrimeReport(activeTownId)
      .then((report) => {
        if (!cancelled) {
          crimeReportRef.current = report;
          setCrimeReport(report);
        }
      })
      .catch(() => {
        if (!cancelled && crimeReportRef.current !== null) {
          setCrimeReport(crimeReportRef.current);
        }
      });

    return () => {
      cancelled = true;
    };
  }, [focusedBuilding, activeTownId, liveConnected]);

  const focusedLocationLabel =
    focusedVillager !== null
      ? TOWN_STREET_NODES[focusedVillager.startNode].label
      : "";

  const handleMiningRpcResult = useCallback((result: MiningRpcResult) => {
    setMiningState(result.miningState);

    if (result.liquidCoinsFc !== undefined) {
      setCoins(result.liquidCoinsFc);
      saveFounderCoins(result.liquidCoinsFc);
    }

    if (result.backpack !== undefined) {
      // SAFETY: backpack keys are validated BackendPricingItemId values from server PlayerAccount
      const keys = Object.keys(result.backpack) as BackendPricingItemId[];
      const nextPouch: PouchEntry[] = [];

      for (let i = 0; i < keys.length; i += 1) {
        const bk = keys[i];
        const qty = result.backpack[bk] ?? 0;

        if (qty > 0) {
          nextPouch.push({
            itemId: backendItemToClientIcon(bk),
            qty,
          });
        }
      }

      setPouchEntries(nextPouch);
      savePouchEntries(nextPouch);
    }

    if (result.loot !== undefined && result.loot.length > 0) {
      triggerMediumHaptic();
      showToast(
        `Claimed ${result.loot.length} ore type${result.loot.length > 1 ? "s" : ""} from Echo Cave!`,
      );
    }
  }, [showToast]);

  const handlePlayerCrimeResult = useCallback(
    (result: PlayerCrimeRpcResult) => {
      setPlayerCrimeState(result.playerCrimeState);

      if (result.crimeReport !== undefined && result.crimeReport !== null) {
        crimeReportRef.current = result.crimeReport;

        if (focusedBuildingSpriteRef.current === "policeStation") {
          setCrimeReport(result.crimeReport);
        }
      }

      if (result.liquidCoinsFc !== undefined) {
        setCoins(result.liquidCoinsFc);
        saveFounderCoins(result.liquidCoinsFc);
      }

      if (
        result.treasuryAfterFc !== undefined ||
        result.officeHolder !== undefined ||
        result.caught === true
      ) {
        setGovernance((prev) => {
          const fallbackMayor =
            activeVillagersRef.current.find((v) => v.role !== "criminal") ??
            activeVillagersRef.current[0];

          const strippedByArrest =
            result.caught === true && prev.officeHolder === "PLAYER";

          const nextHolder: OfficeHolder =
            result.officeHolder ??
            (strippedByArrest ? "NPC_MAYOR" : prev.officeHolder);

          const updated: TownGovernanceState = {
            ...prev,
            townTreasuryFc: result.treasuryAfterFc ?? prev.townTreasuryFc,
            officeHolder: nextHolder,
            officeHolderNpcId:
              result.officeHolderNpcId !== undefined
                ? result.officeHolderNpcId
                : strippedByArrest
                  ? (fallbackMayor?.id ?? null)
                  : prev.officeHolderNpcId,
            officeHolderName:
              result.officeHolderName ??
              (strippedByArrest
                ? (fallbackMayor?.name ?? "Mayor Barnaby")
                : prev.officeHolderName),
          };

          governanceRef.current = updated;
          saveTownGovernance(updated);

          return updated;
        });
      }

      if (result.caught === true) {
        const savedOutlaw = savePlayerOccupation("criminal");

        setPlayerOccupation(savedOutlaw);
        setLaborMarketTick((t) => t + 1);
      }

      if (result.impeachedMayor === true) {
        triggerMediumHaptic();
        showToast(
          `IMPEACHED! Caught by Police — stripped of Mayor office!`,
        );
      } else if (result.headline !== undefined && result.headline.length > 0) {
        triggerLightHaptic();
        showToast(result.headline);
      }
    },
    [showToast],
  );

  const handleCloseCrimePanel = useCallback(() => {
    setCrimePanelOpen(false);
    setCrimeTargetStore(null);
  }, []);

  const handleCloseMiningPanel = useCallback(() => {
    setMiningPanelOpen(false);
  }, []);

  const isMapPaused =
    focusedBuilding !== null ||
    workCounterTarget !== null ||
    altarTarget !== null ||
    greenhouseOpen ||
    ranchOpen ||
    chatVillagerIndex !== null ||
    townHallOpen ||
    visitedMayorModalOpen ||
    walletSettingsOpen ||
    bankOpen ||
    miningPanelOpen ||
    crimePanelOpen ||
    hospitalOpen ||
    hudSheetOpen ||
    activeRaidTown !== null;

  const handleDepositWorkPouch = (): void => {
    if (!liveConnected) {
      showToast("Connect to town server to deposit your Business Pouch.");

      return;
    }

    triggerMediumHaptic();

    void depositWorkPouchRpc().then((res) => {
      if (!res.ok) {
        showToast(res.error ?? "Could not deposit Business Pouch right now.");

        return;
      }

      applyWorkPouchSyncPayload(res);
      setDepositReminderDismissedQty(null);

      const qty = res.depositedQty ?? 0;
      const target = res.employerLabel ?? resolvedWorkplaceLabel;

      showToast(
        qty > 0
          ? `Deposited ${qty} ${qty === 1 ? "item" : "items"} at ${target}!`
          : `Business Pouch synced with ${target}.`,
      );
    });
  };

  const syncReconciledCoins = (liquidCoinsFc: number | undefined): void => {
    if (liquidCoinsFc === undefined) {
      return;
    }

    const reconciled = Math.max(0, Math.round(liquidCoinsFc));

    coinsRef.current = reconciled;
    saveFounderCoins(reconciled);
    setCoins(reconciled);
  };

  const syncFinanceFromRpc = (
    treasuryFc?: number,
    nextMunicipalFinance?: TownMunicipalFinancePayload | null,
  ): void => {
    if (nextMunicipalFinance !== undefined && nextMunicipalFinance !== null) {
      setMunicipalFinance(nextMunicipalFinance);
    }

    const resolvedTreasury =
      treasuryFc !== undefined && Number.isFinite(treasuryFc)
        ? Math.max(0, Math.round(treasuryFc))
        : nextMunicipalFinance !== undefined && nextMunicipalFinance !== null
          ? Math.max(0, Math.round(nextMunicipalFinance.treasuryFc))
          : undefined;

    if (resolvedTreasury !== undefined) {
      setGovernance((prev) => {
        if (prev.townTreasuryFc === resolvedTreasury) {
          return prev;
        }

        const updated: TownGovernanceState = {
          ...prev,
          townTreasuryFc: resolvedTreasury,
        };

        governanceRef.current = updated;
        saveTownGovernance(updated);

        return updated;
      });
    }
  };

  const openOccupationMinigame = (
    role: VillagerRoleKey,
    buildingId: string,
    buildingKind: string,
    buildingTitle: string,
  ): void => {
    if (role === "criminal") {
      setCrimePanelOpen(true);
    } else if (role === "angler") {
      setFishingModalTarget({ buildingId, buildingTitle });
    } else if (role === "lumberjack") {
      setTimberSwingTarget({ buildingTitle });
    } else if (role === "baker") {
      setCraftTimingTarget({
        buildingId,
        buildingTitle,
        stationMode: "BAKER_OVEN",
      });
    } else if (role === "blacksmith") {
      setCraftTimingTarget({
        buildingId,
        buildingTitle,
        stationMode: "BLACKSMITH_FORGE",
      });
    } else if (role === "builder") {
      setBuilderFramingTarget({ buildingTitle });
    } else if (role === "doctor") {
      setDoctorTriageTarget({ buildingTitle });
    } else if (role === "banker") {
      setBankUnderwriteTarget({ buildingTitle });
    } else if (role === "police") {
      setGuardPatrolTarget({ buildingTitle });
    } else if (role === "miller") {
      setWindmillGrinderTarget({ buildingId, buildingTitle });
    } else if (role === "farmer") {
      setActiveGreenhouseId(buildingId);
      setGreenhouseFarm(loadGreenhouseFarmState(buildingId));
      setGreenhouseOpen(true);
      void fetchGreenhouseStateRpc(buildingId).then((res) => {
        if (res.ok && res.farmState !== undefined) {
          setGreenhouseFarm(res.farmState);
          saveGreenhouseFarmState(res.farmState, buildingId);
        }
      });
    } else if (role === "rancher") {
      const ranchBld = buildings.find((b) => b.spriteKey === "livestockRanch");
      const ranchId = ranchBld?.id ?? "bld_livestock_ranch";

      setActiveRanchId(ranchId);
      setRanchOpen(true);
      void fetchRanchStateRpc(ranchId).then((res) => {
        if (!res.ok) {
          showToast(res.error);

          return;
        }

        applyRanchSuccess(res);
      });
    } else if (role === "miner") {
      setMiningPanelOpen(true);
    } else {
      setWorkCounterTarget({ buildingId, buildingKind, role });
    }
  };

  const handleOpenActiveWorkStation = (): void => {
    if (governanceRef.current.officeHolder === "PLAYER") {
      showToast(
        "You are the sitting Town Mayor — govern from Town Hall or switch occupation at a workplace to step down.",
      );

      return;
    }

    if (playerOccupation === "criminal") {
      triggerLightHaptic();
      setFocusedBuildingId(null);
      setCrimePanelOpen(true);

      return;
    }

    if (playerOccupation === "angler") {
      const pier =
        buildings.find((b) => b.spriteKey === "fishingPier") ??
        buildings.find((b) => b.spriteKey === "smokehouse");

      if (pier !== undefined) {
        const door = getBuildingDoorTile(pier);
        const targetWx = VALLEY_BORDER_X + (door.tileX + 0.5) * VALLEY_TILE_PX;
        const targetWy = VALLEY_BORDER_Y + (door.tileY + 0.5) * VALLEY_TILE_PX;

        setHeroWorkplaceTarget((prev) => ({
          worldX: targetWx,
          worldY: targetWy,
          seq: (prev?.seq ?? 0) + 1,
        }));
        setFishingModalTarget({
          buildingId: pier.id,
          buildingTitle:
            pier.spriteKey === "smokehouse"
              ? "Lakeside Smokehouse"
              : "Lakeside Fishing Pier",
        });

        if (liveConnected) {
          void fetchShopSupplyRpc(pier.id, pier.spriteKey).then((res) => {
            if (!res.ok) {
              return;
            }

            setActiveShopSupply(res.shopSupply ?? null);
            setActiveShelfPricesFc(res.shelfPricesFc ?? {});
          });
        }

        return;
      }
    }

    const desiredSprite = WORK_OCCUPATION_SPRITE_MAP[playerOccupation];

    const workplace =
      desiredSprite !== undefined
        ? buildings.find((b) => b.spriteKey === desiredSprite)
        : undefined;

    if (workplace !== undefined) {
      const door = getBuildingDoorTile(workplace);
      const targetWx = VALLEY_BORDER_X + (door.tileX + 0.5) * VALLEY_TILE_PX;
      const targetWy = VALLEY_BORDER_Y + (door.tileY + 0.5) * VALLEY_TILE_PX;

      setHeroWorkplaceTarget((prev) => ({
        worldX: targetWx,
        worldY: targetWy,
        seq: (prev?.seq ?? 0) + 1,
      }));

      const title =
        VILLAGER_ROLE_LABEL[playerOccupation] ?? "Workplace";

      openOccupationMinigame(
        playerOccupation,
        workplace.id,
        workplace.spriteKey,
        title,
      );

      if (liveConnected) {
        void fetchShopSupplyRpc(workplace.id, workplace.spriteKey).then(
          (res) => {
            if (!res.ok) {
              return;
            }

            setActiveShopSupply(res.shopSupply ?? null);
            setActiveShelfPricesFc(res.shelfPricesFc ?? {});
          },
        );
      }
    } else {
      showToast(
        `No workplace building found for ${VILLAGER_ROLE_LABEL[playerOccupation]} yet.`,
      );
    }
  };

  const showMorningShiftBanner =
    activeRaidTown === null &&
    !isVisitingOtherTown &&
    hour24 === 7 &&
    isPlayerEmployedNonOwner &&
    morningShiftDismissedCycle !== activeDayCycle.cycleNumber;

  const showDepositReminderBanner =
    activeRaidTown === null &&
    !isVisitingOtherTown &&
    workPouchTotal > 0 &&
    (workPouchTotal >= 6 || (hour24 >= 16 && hour24 < 18)) &&
    depositReminderDismissedQty !== workPouchTotal;

  const isHudVisible =
    !isVisitingOtherTown &&
    editingBuilding === null &&
    editingProp === null &&
    focusedVillager === null &&
    focusedBuilding === null &&
    workCounterTarget === null &&
    chatVillagerIndex === null &&
    !townHallOpen &&
    !visitedMayorModalOpen &&
    !walletSettingsOpen &&
    !bankOpen &&
    !miningPanelOpen &&
    !crimePanelOpen &&
    !hospitalOpen &&
    activeRaidTown === null;

  const canvasHandlersRef = useRef({
    selectVillager: handleSelectVillagerFromCanvas,
    moveEditingBuilding: handleMoveEditingBuilding,
    moveEditingProp: handleMoveEditingProp,
    harvestWorldNode: handleHarvestWorldNode,
    openTownHall: handleOpenTownHallFromCanvas,
    tileTap: (blockX: number, blockY: number, tileX: number, tileY: number) => {
      if (activeTownIdRef.current === homeTownId) {
        syncClientRef.current?.sendVisitorMove(tileX, tileY);
      }

      handleTileTap(blockX, blockY, tileX, tileY);
    },
    blockLongPress: handleBlockLongPress,
  });

  useEffect(() => {
    canvasHandlersRef.current = {
      selectVillager: handleSelectVillagerFromCanvas,
      moveEditingBuilding: handleMoveEditingBuilding,
      moveEditingProp: handleMoveEditingProp,
      harvestWorldNode: handleHarvestWorldNode,
      openTownHall: handleOpenTownHallFromCanvas,
      tileTap: (
        blockX: number,
        blockY: number,
        tileX: number,
        tileY: number,
      ) => {
        syncClientRef.current?.sendVisitorMove(tileX, tileY);
        handleTileTap(blockX, blockY, tileX, tileY);
      },
      blockLongPress: handleBlockLongPress,
    };
  });

  const stableSelectVillager = useCallback(
    (idx: number | null) => {
      canvasHandlersRef.current.selectVillager(idx);
    },
    [],
  );

  const stableMoveEditingBuilding = useCallback(
    (bx: number, by: number) => {
      canvasHandlersRef.current.moveEditingBuilding(bx, by);
    },
    [],
  );

  const stableMoveEditingProp = (bx: number, by: number): void => {
    canvasHandlersRef.current.moveEditingProp(bx, by);
  };

  const stableHarvestWorldNode = useCallback(
    (nodeId: string) => {
      canvasHandlersRef.current.harvestWorldNode(nodeId);
    },
    [],
  );

  const stableOpenTownHallFromCanvas = useCallback(() => {
    canvasHandlersRef.current.openTownHall();
  }, []);

  const stableTileTap = useCallback(
    (bx: number, by: number, tx: number, ty: number) => {
      canvasHandlersRef.current.tileTap(bx, by, tx, ty);
    },
    [],
  );

  const stableBlockLongPress = useCallback((bx: number, by: number) => {
    canvasHandlersRef.current.blockLongPress(bx, by);
  }, []);

  const handleOpenBankFromHud = useCallback(() => {
    triggerLightHaptic();
    setFocusedVillagerIndex(null);
    setChatVillagerIndex(null);
    setTownHallOpen(false);
    setWalletSettingsOpen(false);
    setBankOpen(true);
  }, []);

  const handleOpenWalletSettingsFromHud = useCallback(() => {
    triggerLightHaptic();
    setFocusedVillagerIndex(null);
    setChatVillagerIndex(null);
    setTownHallOpen(false);
    setBankOpen(false);
    setWalletSettingsOpen(true);
  }, []);

  const handleOpenStoreFromHud = () => {
    triggerLightHaptic();
    setFocusedVillagerIndex(null);
    setChatVillagerIndex(null);
    setTownHallOpen(false);
    setBankOpen(false);
    setWalletSettingsOpen(false);
    router.push('/store');
  };

  const enrichedMapBuildings = (() => {
    if (serverBusinesses.length === 0) {
      return buildings;
    }

    const byId = new Map<string, ServerBusinessLedgerPayload>();
    const townByKind = new Map<string, ServerBusinessLedgerPayload>();

    for (let i = 0; i < serverBusinesses.length; i += 1) {
      const biz = serverBusinesses[i];

      byId.set(biz.buildingId, biz);

      if (biz.ownerType === "TOWN") {
        townByKind.set(biz.buildingKind.toUpperCase(), biz);
      }
    }

    const kindForSprite: Partial<Record<TownBuildingSpriteKey, string>> = {
      bakery: "BAKERY",
      blacksmith: "BLACKSMITH",
      sawmill: "SAWMILL",
      windmill: "WINDMILL",
      fishingPier: "FISHING_PIER",
      smokehouse: "SMOKEHOUSE",
      cheeseCellar: "CHEESE_CELLAR",
      minehead: "MINEHEAD",
      hospital: "HOSPITAL",
      hotel: "HOTEL",
      greenhouse: "GREENHOUSE",
      livestockRanch: "LIVESTOCK_RANCH",
      tradePost: "MARKET_STALL",
      bank: "BANK",
      builderShop: "BUILDER_CAMP",
    };

    const result: StoredValleyBuilding[] = [];

    for (let i = 0; i < buildings.length; i += 1) {
      const b = buildings[i];
      let matched = byId.get(b.id);

      if (
        matched === undefined &&
        !b.id.startsWith("npc_bld_") &&
        !b.id.startsWith("player_biz_") &&
        !b.id.startsWith("town_bld_")
      ) {
        const expectedKind = kindForSprite[b.spriteKey];

        if (expectedKind !== undefined) {
          matched = townByKind.get(expectedKind);
        }
      }

      if (
        matched !== undefined &&
        (matched.level !== undefined ||
          matched.pendingUpgradeLevel !== undefined ||
          matched.upgradeCompleteAtMs !== undefined)
      ) {
        result.push({
          ...b,
          level: matched.level ?? b.level,
          pendingUpgradeLevel:
            matched.pendingUpgradeLevel ?? b.pendingUpgradeLevel,
          upgradeCompleteAtMs:
            matched.upgradeCompleteAtMs ?? b.upgradeCompleteAtMs,
        });
      } else {
        result.push(b);
      }
    }

    return result;
  })();

  return (
    <View
      style={[
        styles.root,
        season === "WINTER" ? styles.winterBg : styles.summerBg,
      ]}
    >
      <TownMapCanvas
        season={season}
        nowMs={nowMs}
        paused={isMapPaused}
        buildings={enrichedMapBuildings}
        villagers={activeVillagers}
        editingBuilding={editingBuilding}
        editingProp={editingProp}
        isEditPlacementValid={isEditPlacementValid}
        valleyTiles={valleyTiles}
        valleyProps={valleyProps}
        plantedTrees={plantedTrees}
        plantedCrops={plantedCrops}
        nodeCooldowns={nodeCooldowns}
        focusedVillagerIndex={focusedVillagerIndex}
        remoteVisitors={remoteVisitors}
        travellers={travellers}
        nightDarkness={activeDayCycle.nightDarkness}
        weddingActive={activeWedding !== null}
        raidLockdownActive={activeRaidLockdown !== null}
        tombstones={survivalSnapshot?.tombstones}
        heroRoleRow={resolvePlayerRoleRow(
          governance.officeHolder === "PLAYER",
          playerOccupation,
        )}
        heroOutfit={playerOutfit}
        heroWorkplaceTarget={heroWorkplaceTarget}
        liveIntentBridgeRef={liveIntentBridgeRef}
        onSelectVillager={stableSelectVillager}
        onMoveEditingBuilding={stableMoveEditingBuilding}
        onMoveEditingProp={stableMoveEditingProp}
        onHarvestWorldNode={stableHarvestWorldNode}
        onOpenTownHall={stableOpenTownHallFromCanvas}
        onTileTap={stableTileTap}
        onBlockLongPress={stableBlockLongPress}
      />

      {!liveConnected && (
        <ServerConnectionGate
          reconnectExhausted={reconnectExhausted}
          onReconnect={() => {
            setReconnectExhausted(false);
            syncClientRef.current?.manualReconnect();
          }}
        />
      )}

      {activeRaidTown === null && !isVisitingOtherTown && (
        <View style={styles.topHudBar} pointerEvents="box-none">
          <View style={styles.topHudLeft}>
            <Pressable
              accessibilityRole="button"
              accessibilityLabel="Open Player Profile and Town Hall"
              onPress={() => {
                triggerLightHaptic();
                handleOpenTownHall("PROFILE");
              }}
              style={styles.topHudAvatarBtn}
            >
              <View style={styles.topHudAvatarClip}>
                <HeroOutfitPortrait outfit={playerOutfit} size={48} />
              </View>
              {governance.officeHolder === "PLAYER" && (
                <View style={styles.topHudCrownBadge} pointerEvents="none">
                  <AtlasIconSprite iconKey="mayorCrown" size={20} />
                </View>
              )}
            </Pressable>

            <SurvivalHudPill
              survival={activePlayerSurvival}
              dayCycle={activeDayCycle}
              onPressHospital={() => {
                triggerLightHaptic();
                setFocusedBuildingId(null);
                setHospitalOpen(true);
              }}
            />
          </View>

          <View style={styles.topHudRightStack} pointerEvents="box-none">
            <View style={styles.topHudPlaque}>
              <AtlasIconSprite
                iconKey={season === "WINTER" ? "iceCrystal" : "wheatSheaf"}
                size={18}
              />
              <Text style={styles.topHudDateText}>
                {formatInGameDateLabel(
                  season,
                  seasonalClock.cycleNumber,
                  seasonalClock.remainingMs,
                )}
              </Text>
            </View>

            <View style={styles.topHudRightRow} pointerEvents="box-none">
              <Pressable
                accessibilityRole="button"
                accessibilityLabel="Open Valley Bank"
                onPress={() => {
                  triggerLightHaptic();
                  setBankOpen(true);
                }}
                style={styles.topHudCoinPill}
              >
                <AtlasIconSprite iconKey="frostCoin" size={17} />
                <Text style={styles.topHudCoinValue}>{coins}</Text>
                <Text style={styles.topHudUnitText}>FC</Text>
              </Pressable>

              <DayPhaseChip dayCycle={activeDayCycle} />
            </View>

            {miningState?.active !== null && miningState?.active !== undefined && (
              <Pressable
                accessibilityRole="button"
                accessibilityLabel="Open Echo Cave Expedition"
                onPress={() => {
                  triggerLightHaptic();
                  setFocusedBuildingId(null);
                  setMiningPanelOpen(true);
                }}
                style={[
                  styles.topHudCoinPill,
                  (miningState.isReady || miningState.active.endsAtMs <= nowMs) &&
                    styles.miningReadyChip,
                ]}
              >
                <AtlasIconSprite iconKey="ironOre" size={16} />
                <Text style={styles.topHudDateText}>
                  {miningState.isReady || miningState.active.endsAtMs <= nowMs
                    ? "Ore Ready!"
                    : `Mine · ${Math.max(1, Math.ceil((miningState.active.endsAtMs - nowMs) / 60_000))}m`}
                </Text>
              </Pressable>
            )}
          </View>
        </View>
      )}

      {showMorningShiftBanner && (
        <View style={styles.shiftBannerWrap} pointerEvents="box-none">
          <View style={styles.shiftBanner}>
            <View style={styles.shiftIconBadge}>
              <AtlasIconSprite iconKey="founderPouch" size={24} />
            </View>
            <View style={styles.weddingTextCol}>
              <Text style={styles.shiftBannerTitle} numberOfLines={2}>
                Morning Shift Started at {resolvedWorkplaceLabel} — Resume work
                &amp; fill your Business Pouch!
              </Text>
            </View>
            <Pressable
              accessibilityRole="button"
              onPress={() => {
                setMorningShiftDismissedCycle(activeDayCycle.cycleNumber);
                handleOpenActiveWorkStation();
              }}
              style={styles.shiftCtaBtn}
            >
              <Text style={styles.shiftCtaText}>Go to Work</Text>
            </Pressable>
            <Pressable
              accessibilityRole="button"
              accessibilityLabel="Dismiss morning shift alert"
              onPress={() => {
                setMorningShiftDismissedCycle(activeDayCycle.cycleNumber);
              }}
              style={styles.shiftDismissBtn}
            >
              <Text style={styles.bannerDismissText}>×</Text>
            </Pressable>
          </View>
        </View>
      )}

      {showDepositReminderBanner && (
        <View
          style={[
            styles.shiftBannerWrap,
            showMorningShiftBanner && styles.shiftBannerStacked,
          ]}
          pointerEvents="box-none"
        >
          <View style={styles.depositReminderBanner}>
            <View style={styles.shiftIconBadge}>
              <AtlasIconSprite iconKey="founderPouch" size={24} />
            </View>
            <View style={styles.weddingTextCol}>
              <Text style={styles.shiftBannerTitle} numberOfLines={2}>
                Deposit your Business Pouch ({workPouchTotal}{" "}
                {workPouchTotal === 1 ? "item" : "items"}) at{" "}
                {resolvedWorkplaceLabel} before 18:00 to get paid!
              </Text>
            </View>
            <Pressable
              accessibilityRole="button"
              onPress={handleDepositWorkPouch}
              style={styles.depositCtaBtn}
            >
              <Text style={styles.depositCtaText}>Deposit</Text>
            </Pressable>
            <Pressable
              accessibilityRole="button"
              accessibilityLabel="Dismiss deposit reminder"
              onPress={() => {
                setDepositReminderDismissedQty(workPouchTotal);
              }}
              style={styles.shiftDismissBtn}
            >
              <Text style={styles.bannerDismissText}>×</Text>
            </Pressable>
          </View>
        </View>
      )}

      {activeDeathAlert !== null &&
        activeRaidTown === null &&
        !isVisitingOtherTown && (
        <View style={styles.deathBannerWrap} pointerEvents="box-none">
          <View style={styles.deathBanner}>
            <View style={styles.weddingTextCol}>
              <Text style={styles.deathBannerTitle} numberOfLines={2}>
                {activeDeathAlert.headline}
              </Text>
              <Text style={styles.deathBannerSub} numberOfLines={2}>
                {activeDeathAlert.tombstone.epitaph}
              </Text>
            </View>
            <Pressable
              onPress={() => {
                setActiveDeathAlert(null);
              }}
              style={styles.deathBannerCloseBtn}
            >
              <Text style={styles.deathBannerCloseText}>OK</Text>
            </Pressable>
          </View>
        </View>
      )}

      {activeWantedHeist !== null &&
        activeRaidTown === null &&
        !isVisitingOtherTown && (
        <View style={styles.wantedBannerWrap} pointerEvents="box-none">
          <View style={styles.wantedBanner}>
            <View style={styles.wantedPortraitBox}>
              <VillagerSpritePortrait
                roleRow={activeWantedHeist.roleRow}
                size={40}
              />
              <View style={styles.wantedPosterStamp}>
                <Text style={styles.wantedPosterStampText}>
                  {activeWantedHeist.caught ? "CAUGHT" : "WANTED"}
                </Text>
              </View>
            </View>
            <View style={styles.weddingTextCol}>
              <Text style={styles.wantedTitle} numberOfLines={1}>
                {activeWantedHeist.caught
                  ? `HEIST FOILED · ${activeWantedHeist.criminalName}`
                  : `ONGOING ${activeWantedHeist.targetKind === "BANK" ? "BANK" : "SHOP"} HEIST · ${activeWantedHeist.criminalName}`}
              </Text>
              <Text style={styles.wantedSub} numberOfLines={2}>
                {activeWantedHeist.caught
                  ? `${activeWantedHeist.policeName ?? "Town Guard"} recovered loot from ${activeWantedHeist.targetLabel}`
                  : `Robbing ${activeWantedHeist.targetLabel} (${activeWantedHeist.stolenFc} FC) — Town Watch in pursuit!`}
              </Text>
            </View>
            <Pressable
              accessibilityRole="button"
              onPress={() => {
                triggerLightHaptic();

                if (activeWantedHeist.villagerIndex !== null) {
                  setFocusedVillagerIndex(activeWantedHeist.villagerIndex);
                  setActiveWantedHeist(null);
                } else {
                  setActiveWantedHeist(null);
                  handleOpenTownHall("FEED");
                }
              }}
              style={styles.wantedTrackBtn}
            >
              <Text style={styles.weddingCtaText}>
                {activeWantedHeist.villagerIndex !== null ? "Track" : "Board"}
              </Text>
            </Pressable>
            <Pressable
              accessibilityLabel="Dismiss wanted alert"
              onPress={() => {
                setActiveWantedHeist(null);
              }}
              style={styles.bannerDismissBtn}
            >
              <Text style={styles.bannerDismissText}>×</Text>
            </Pressable>
          </View>
        </View>
      )}

      {activeWedding !== null &&
        activeRaidTown === null &&
        !isVisitingOtherTown &&
        (() => {
          const isPlayerWedding =
            activeWedding.partnerAId === "PLAYER" ||
            activeWedding.partnerBId === "PLAYER";

          return (
            <View
              style={[
                styles.weddingBannerWrap,
                activeWantedHeist !== null && styles.weddingBannerStacked,
              ]}
              pointerEvents="box-none"
            >
              <View style={styles.weddingBanner}>
                <View style={styles.weddingCouplePortraits}>
                  <VillagerSpritePortrait
                    roleRow={resolveVillagerPortraitRoleRow(
                      "CITIZEN",
                      activeVillagers,
                      activeWedding.partnerAName,
                    )}
                    size={30}
                  />
                  <VillagerSpritePortrait
                    roleRow={resolveVillagerPortraitRoleRow(
                      "CITIZEN",
                      activeVillagers,
                      activeWedding.partnerBName,
                    )}
                    size={30}
                  />
                </View>
                <View style={styles.weddingTextCol}>
                  <Text style={styles.weddingTitle} numberOfLines={1}>
                    {activeWedding.partnerAName} & {activeWedding.partnerBName}
                  </Text>
                  <Text style={styles.weddingSub} numberOfLines={2}>
                    {isPlayerWedding
                      ? `Your Town Well Wedding · Joint Credit ${activeWedding.jointCreditScore}`
                      : "Wedding Invite · Town Well · Choose to attend"}
                  </Text>
                </View>
                <Pressable
                  accessibilityRole="button"
                  onPress={() => {
                    triggerLightHaptic();
                    setHeroWorkplaceTarget((prev) => ({
                      worldX: VALLEY_PLAZA_CENTER.x,
                      worldY: VALLEY_PLAZA_CENTER.y + 44,
                      seq: (prev?.seq ?? 0) + 1,
                    }));
                    showToast(
                      isPlayerWedding
                        ? "Walking to your Town Well wedding!"
                        : "Attending the Town Well wedding ceremony!",
                    );
                  }}
                  style={styles.weddingCtaBtn}
                >
                  <Text style={styles.weddingCtaText}>
                    {isPlayerWedding ? "Go to Well" : "Attend"}
                  </Text>
                </Pressable>
                <Pressable
                  accessibilityLabel={
                    isPlayerWedding
                      ? "Dismiss wedding announcement"
                      : "Skip wedding invite"
                  }
                  onPress={() => {
                    setActiveWedding(null);
                  }}
                  style={styles.bannerDismissBtn}
                >
                  <Text style={styles.bannerDismissText}>×</Text>
                </Pressable>
              </View>
            </View>
          );
        })()}

      {isVisitingOtherTown && activeRaidTown === null && (
        <>
          <View
            pointerEvents="box-none"
            style={[
              styles.scoutTopBannerWrap,
              { top: Math.max(48, insets.top + 8) },
            ]}
          >
            <View style={styles.scoutTownPlaque}>
              <Text style={styles.scoutTownPlaqueText} numberOfLines={1}>
                {visitedTownIntel?.townName ?? activeTownId}
              </Text>
            </View>
          </View>

          <View
            pointerEvents="box-none"
            style={[
              styles.scoutBottomDock,
              { bottom: Math.max(20, insets.bottom + 12) },
            ]}
          >
            <Pressable
              accessibilityRole="button"
              accessibilityLabel="Return Home"
              onPress={() => {
                triggerLightHaptic();
                setVisitedMayorModalOpen(false);
                handleSwitchVisitedTown(homeTownId);
              }}
              style={({ pressed }) => [
                styles.scoutReturnCard,
                pressed && styles.scoutActionPressed,
              ]}
            >
              <View style={styles.scoutReturnMedallion}>
                <Image
                  source={SCOUT_RETURN_HOME_ICON_SOURCE}
                  cachePolicy="memory-disk"
                  contentFit="contain"
                  style={styles.scoutActionArt}
                />
              </View>
              <Text style={styles.scoutReturnLabel} numberOfLines={1}>
                Return Home
              </Text>
            </Pressable>

            <Pressable
              accessibilityRole="button"
              accessibilityLabel={`Attack ${visitedTownIntel?.townName ?? activeTownId}`}
              onPress={() => {
                triggerMediumHaptic();
                setVisitedMayorModalOpen(false);
                handleLaunchRaid(
                  buildLivePlayerRaidBlueprint({
                    id: activeTownId,
                    name: visitedTownIntel?.townName ?? activeTownId,
                    treasuryFc: visitedTownIntel?.treasuryFc ?? 0,
                  }),
                );
              }}
              style={({ pressed }) => [
                styles.scoutAttackCard,
                pressed && styles.scoutActionPressed,
              ]}
            >
              <Text style={styles.scoutAttackLabel} numberOfLines={1}>
                Attack
              </Text>
              <View style={styles.scoutAttackMedallion}>
                <Image
                  source={SCOUT_ATTACK_RAID_ICON_SOURCE}
                  cachePolicy="memory-disk"
                  contentFit="contain"
                  style={styles.scoutActionArt}
                />
              </View>
            </Pressable>
          </View>
        </>
      )}

      {visitedMayorModalOpen &&
        isVisitingOtherTown &&
        activeRaidTown === null && (
          <View style={styles.scoutBackdrop}>
            <View style={styles.scoutSheet}>
              <View style={styles.scoutHeader}>
                <View style={styles.scoutHeaderLeft}>
                  <VillagerSpritePortrait
                    roleRow={
                      visitedTownIntel?.officeHolder === "PLAYER"
                        ? VILLAGER_ROLE_ROW.hero
                        : VILLAGER_ROLE_ROW.mayor
                    }
                    size={42}
                  />
                  <View style={styles.scoutHeaderText}>
                    <Text style={styles.scoutEyebrow}>SCOUTING TOWN MAYOR</Text>
                    <Text style={styles.scoutTitle} numberOfLines={1}>
                      {visitedTownIntel?.officeHolderName ?? "Town Mayor"}
                    </Text>
                    <Text style={styles.scoutSub} numberOfLines={1}>
                      {visitedTownIntel?.townName ?? activeTownId} ·{" "}
                      {visitedTownIntel?.officeHolder === "PLAYER"
                        ? "Player Mayor"
                        : "NPC Mayor"}
                    </Text>
                  </View>
                </View>
                <Pressable
                  accessibilityRole="button"
                  onPress={() => {
                    setVisitedMayorModalOpen(false);
                  }}
                  style={styles.scoutCloseBtn}
                >
                  <Text style={styles.scoutCloseText}>✕</Text>
                </Pressable>
              </View>

              <View style={styles.scoutInfoCard}>
                <View style={styles.scoutStatRow}>
                  <Text style={styles.scoutStatLabel}>TOWN TREASURY</Text>
                  <Text style={styles.scoutStatValue}>
                    {visitedTownIntel?.treasuryFc ?? 0} FC (
                    {Math.floor((visitedTownIntel?.treasuryFc ?? 0) * 0.8)} FC
                    raidable · 80%)
                  </Text>
                </View>
                <View style={styles.scoutStatRow}>
                  <Text style={styles.scoutStatLabel}>BUSINESS TAX</Text>
                  <Text style={styles.scoutStatValue}>
                    {visitedTownIntel?.taxRatePct ?? 10}%
                  </Text>
                </View>
                <View style={styles.scoutStatRow}>
                  <Text style={styles.scoutStatLabel}>POPULATION / BUILDS</Text>
                  <Text style={styles.scoutStatValue}>
                    {activeVillagers.length} citizens · {buildings.length}{" "}
                    buildings
                  </Text>
                </View>
              </View>

              {mayorContenders.length > 0 && (
                <View style={styles.scoutInfoCard}>
                  <Text style={styles.scoutEyebrow}>
                    MAYOR CONTESTANTS ({mayorContenders.length})
                  </Text>
                  {mayorContenders.slice(0, 3).map((c) => (
                    <View key={c.npcId} style={styles.scoutStatRow}>
                      <Text style={styles.scoutStatValue}>
                        {c.name} ({c.role.replaceAll("_", " ")})
                      </Text>
                      <Text style={styles.scoutStatLabel}>
                        {c.campaignSupportPct}%
                      </Text>
                    </View>
                  ))}
                </View>
              )}

              <Pressable
                accessibilityRole="button"
                onPress={() => {
                  setVisitedMayorModalOpen(false);
                  handleLaunchRaid(
                    buildLivePlayerRaidBlueprint({
                      id: activeTownId,
                      name: visitedTownIntel?.townName ?? activeTownId,
                      treasuryFc: visitedTownIntel?.treasuryFc ?? 0,
                    }),
                  );
                }}
                style={styles.scoutAttackBtn}
              >
                <Text style={styles.attackTownPillText}>Attack This Town</Text>
              </Pressable>
            </View>
          </View>
        )}

      {activeRaidLockdown !== null &&
        shouldShowHomeTownNotifications({
          isVisitingOtherTown,
          isActiveRaid: activeRaidTown !== null,
        }) && (
        <View pointerEvents="none" style={styles.raidLockdownWrap}>
          <View style={styles.raidLockdownCard}>
            <Text style={styles.raidLockdownTitle} numberOfLines={1}>
              TOWN UNDER ATTACK · {activeRaidLockdown.attackerName}
            </Text>
            <Text style={styles.raidLockdownBody} numberOfLines={2}>
              {activeRaidLockdown.announcementBody}
            </Text>
          </View>
        </View>
      )}

      {toastMessage !== null &&
        shouldShowHomeTownNotifications({
          isVisitingOtherTown,
          isActiveRaid: activeRaidTown !== null,
        }) && (
        <View pointerEvents="none" style={styles.toastWrap}>
          <View style={styles.toastPill}>
            <Text style={styles.toastText}>{toastMessage}</Text>
          </View>
        </View>
      )}

      {incomingNpcApproach !== null &&
        chatVillagerIndex === null &&
        !townHallOpen &&
        !walletSettingsOpen &&
        !bankOpen &&
        shouldShowHomeTownNotifications({
          isVisitingOtherTown,
          isActiveRaid: activeRaidTown !== null,
        }) && (
          <IncomingNpcBanner
            incoming={incomingNpcApproach}
            onReply={(incoming) => {
              const targetIdx =
                activeVillagers[incoming.villagerIndex] !== undefined
                  ? incoming.villagerIndex
                  : 0;

              setIncomingNpcApproach(null);
              setFocusedVillagerIndex(targetIdx);
              setFocusedOverlay(
                syncClientRef.current?.getVillagerOverlay(targetIdx),
              );
              setChatInitialMessage(incoming.message);
              setChatInitialOffer(resolveIncomingApproachOffer(incoming));
              setChatVillagerIndex(targetIdx);
            }}
            onDismiss={() => {
              setIncomingNpcApproach(null);
            }}
          />
        )}

      <HeroPouchHud
        playerName={playerName}
        playerOutfit={playerOutfit}
        religionSnapshot={religionSnapshot}
        onOpenGreenhouse={() => {
          const ownedGh = buildings.find(
            (b) =>
              b.spriteKey === "greenhouse" && b.id.startsWith("player_biz_"),
          );

          const targetId = ownedGh?.id ?? "bld_greenhouse";

          setFocusedBuildingId(null);
          setActiveGreenhouseId(targetId);
          setGreenhouseFarm(loadGreenhouseFarmState(targetId));
          setGreenhouseOpen(true);
          void fetchGreenhouseStateRpc(targetId).then((res) => {
            if (res.ok && res.farmState !== undefined) {
              setGreenhouseFarm(res.farmState);
              saveGreenhouseFarmState(res.farmState, targetId);
            }
          });
        }}
        onSelectPlayerOutfit={(nextOutfit) => {
          setPlayerOutfit(savePlayerOutfit(nextOutfit));
        }}
        onRenamePlayer={(nextName) => {
          const clean = savePlayerName(nextName);

          setPlayerName(clean);
          setGovernance((prev) => {
            if (prev.officeHolder !== 'PLAYER') {
              return prev;
            }

            const updated = { ...prev, officeHolderName: clean };

            saveTownGovernance(updated);

            return updated;
          });
          void renamePlayerAccountRpc(clean);
        }}
        seasonalClock={seasonalClock}
        coins={coins}
        pouchEntries={pouchEntries}
        workPouchEntries={workPouchEntries}
        workPouchEmployerLabel={resolvedWorkplaceLabel}
        isWorkHours={effectiveIsWorkHours}
        isEmployedNonOwner={isPlayerEmployedNonOwner}
        onDepositWorkPouch={handleDepositWorkPouch}
        onStartWorking={handleOpenActiveWorkStation}
        governance={governance}
        playerOccupation={playerOccupation}
        heldTool={heldTool}
        citizenCount={activeVillagers.length}
        buildingCount={buildings.length}
        socialSnapshot={socialSnapshot}
        visible={isHudVisible}
        onSheetOpenChange={setHudSheetOpen}
        onSelectHeldTool={setHeldTool}
        onCraftRecipe={handleCraftRecipe}
        onSellItem={handleSellItem}
        onEatItem={handleEatItem}
        onBuySeed={handleBuySeed}
        onOpenTownHall={handleOpenTownHall}
        onOpenBank={handleOpenBankFromHud}
        onOpenWalletSettings={handleOpenWalletSettingsFromHud}
        onOpenStore={handleOpenStoreFromHud}
      />

      {walletSettingsOpen && (
        <WalletSettingsModal
          visible
          onClose={() => {
            setWalletSettingsOpen(false);
          }}
          onOpenStore={handleOpenStoreFromHud}
        />
      )}

      {bankOpen && (
        <ValleyBankModal
          visible
          townId={activeTownId}
          townName={
            isVisitingOtherTown
              ? (visitedTownIntel?.townName ?? activeTownId)
              : governance.townName
          }
          villagers={activeVillagers}
          playerCoins={coins}
          playerPouch={pouchEntries}
          liveConnected={liveConnected}
          creditSyncVersion={villagerWalletTick}
          remoteBankError={remoteBankError}
          isPlayerMayor={governance.officeHolder === "PLAYER"}
          municipalFinance={municipalFinance}
          onOrderFulfilled={({
            side,
            iconKey,
            qty,
            nextLiquidCoinsFc,
            summary,
          }) => {
            commitCoins(Math.max(0, nextLiquidCoinsFc));
            commitPouch(
              adjustPouchItem(
                pouchEntries,
                iconKey,
                side === "BUY_REQUEST" ? -qty : qty,
              ),
            );
            triggerMediumHaptic();
            showToast(summary);
          }}
          onOrderCancelled={({ iconKey, qty, refundedCoinsFc, summary }) => {
            if (qty > 0) {
              commitPouch(adjustPouchItem(pouchEntries, iconKey, qty));
            }

            if (refundedCoinsFc > 0) {
              commitCoins(coins + refundedCoinsFc);
            }

            triggerLightHaptic();
            showToast(summary);
          }}
          onBorrowTownLoan={(amountFc: number, purpose: MunicipalLoanPurpose) => {
            triggerLightHaptic();
            setRemoteBankError(null);

            return (
              syncClientRef.current?.sendTownBorrowLoan(amountFc, purpose) ??
              false
            );
          }}
          onRepayTownLoan={(amountFc: number) => {
            triggerLightHaptic();
            setRemoteBankError(null);

            return syncClientRef.current?.sendTownRepayLoan(amountFc) ?? false;
          }}
          onRequestCreditSync={() => {
            const sent =
              syncClientRef.current?.requestCreditSyncStream(coins) ?? false;

            if (!sent) {
              setRemoteBankError(
                'Could not refresh Valley Bank data. Reconnect and try again.',
              );
            }
          }}
          onStreamBankAction={(action, amountFc, prevLiquidCoinsFc) => {
            setRemoteBankError(null);

            return (
              syncClientRef.current?.sendBankActionStream(
                action,
                amountFc,
                prevLiquidCoinsFc,
              ) ?? false
            );
          }}
          onStreamNpcBankCycle={() =>
            syncClientRef.current?.sendRunNpcBankCycleStream(coins) ?? false
          }
          onCommitPlayerCoins={(nextCoinsFc, toastMsg) => {
            commitCoins(nextCoinsFc);
            triggerMediumHaptic();
            showToast(toastMsg);
          }}
          onClose={() => {
            setBankOpen(false);
            setRemoteBankError(null);
          }}
        />
      )}

      {(editingBuilding !== null || editingProp !== null) && (
        <BuildingEditBar
          draft={editingBuilding}
          propDraft={editingProp}
          isPlacementValid={isEditPlacementValid}
          onRotate={
            editingBuilding !== null ? handleRotateEditingBuilding : undefined
          }
          onConfirm={
            editingProp !== null
              ? handleConfirmEditingProp
              : handleConfirmEditingBuilding
          }
          onCancel={
            editingProp !== null
              ? handleCancelEditingProp
              : handleCancelEditingBuilding
          }
        />
      )}

      {editingBuilding === null &&
        editingProp === null &&
        focusedBuilding !== null &&
        focusedVillager === null &&
        chatVillagerIndex === null &&
        !townHallOpen &&
        !walletSettingsOpen &&
        !bankOpen &&
        activeRaidTown === null && (
          <BuildingFocusCard
            key={focusedBuilding.id}
            building={focusedBuilding}
            allBuildings={buildings}
            villagers={activeVillagers}
            season={season}
            governance={governance}
            playerName={playerName}
            playerCoins={coins}
            treasuryCoins={
              municipalFinance?.treasuryFc ?? governance.townTreasuryFc
            }
            pouchEntries={pouchEntries}
            playerOccupation={playerOccupation}
            creditSyncVersion={villagerWalletTick}
            socialSnapshot={socialSnapshot}
            crimeReport={crimeReport}
            readOnlyScoutMode={isVisitingOtherTown}
            serverCottageLease={
              focusedBuilding.spriteKey === "cottage"
                ? (serverCottageLeases.find(
                    (c) => c.buildingId === focusedBuilding.id,
                  ) ?? null)
                : null
            }
            serverBusiness={(() => {
              if (focusedBuilding.spriteKey === "cottage") {
                return null;
              }

              const exact = serverBusinesses.find(
                (b) => b.buildingId === focusedBuilding.id,
              );

              if (exact !== undefined) {
                return exact;
              }

              if (
                focusedBuilding.id.startsWith("npc_bld_") ||
                focusedBuilding.id.startsWith("player_biz_") ||
                focusedBuilding.id.startsWith("town_bld_")
              ) {
                return null;
              }

              const kindForSprite: Partial<
                Record<TownBuildingSpriteKey, string>
              > = {
                bakery: "BAKERY",
                blacksmith: "BLACKSMITH",
                sawmill: "SAWMILL",
                windmill: "WINDMILL",
                fishingPier: "FISHING_PIER",
                smokehouse: "SMOKEHOUSE",
                cheeseCellar: "CHEESE_CELLAR",
                minehead: "MINEHEAD",
                hospital: "HOSPITAL",
                hotel: "HOTEL",
                greenhouse: "GREENHOUSE",
                livestockRanch: "LIVESTOCK_RANCH",
                tradePost: "MARKET_STALL",
                bank: "BANK",
                builderShop: "BUILDER_CAMP",
              };

              const expectedKind = kindForSprite[focusedBuilding.spriteKey];

              if (expectedKind === undefined) {
                return null;
              }

              return (
                serverBusinesses.find(
                  (b) =>
                    b.ownerType === "TOWN" &&
                    b.buildingKind.toUpperCase() === expectedKind,
                ) ?? null
              );
            })()}
            onCollectCottageRent={(buildingId, rentFc, tenantCount) => {
              void collectCottageRentRpc(buildingId, rentFc, tenantCount).then(
                (res) => {
                  if (!res.ok) {
                    showToast(
                      res.error ?? "Next rent collection is cooling down.",
                    );

                    return;
                  }

                  if (
                    res.liquidCoinsFc !== undefined &&
                    Number.isFinite(res.liquidCoinsFc)
                  ) {
                    setCoins(res.liquidCoinsFc);
                    saveFounderCoins(res.liquidCoinsFc);
                  }

                  triggerMediumHaptic();
                  showToast(res.summaryHeadline ?? "Collected cottage rent!");
                },
              );
            }}
            onFireWorker={(buildingId, npcId) => {
              triggerLightHaptic();
              syncClientRef.current?.sendFireWorker(buildingId, npcId);
            }}
            activeVisitors={
              travellerMetrics?.activeVisitorsByBuilding?.[
                focusedBuilding.id
              ] ?? 0
            }
            onUpgradeBuilding={(buildingId) => {
              triggerMediumHaptic();
              void upgradeBuildingRpc(buildingId).then((res) => {
                if (!res.ok) {
                  showToast(res.error ?? "Unable to start building upgrade.");

                  return;
                }

                if (res.businesses !== undefined) {
                  setServerBusinesses(res.businesses);
                } else if (
                  res.level !== undefined ||
                  res.pendingUpgradeLevel !== undefined ||
                  res.upgradeCompleteAtMs !== undefined
                ) {
                  setServerBusinesses((prev) =>
                    prev.map((biz) =>
                      biz.buildingId === buildingId
                        ? {
                            ...biz,
                            level: res.level ?? biz.level,
                            pendingUpgradeLevel:
                              res.pendingUpgradeLevel !== undefined
                                ? res.pendingUpgradeLevel
                                : biz.pendingUpgradeLevel,
                            upgradeStartedAtMs:
                              res.upgradeStartedAtMs !== undefined
                                ? res.upgradeStartedAtMs
                                : biz.upgradeStartedAtMs,
                            upgradeCompleteAtMs:
                              res.upgradeCompleteAtMs !== undefined
                                ? res.upgradeCompleteAtMs
                                : biz.upgradeCompleteAtMs,
                          }
                        : biz,
                    ),
                  );
                }

                if (
                  res.liquidCoinsFc !== undefined &&
                  Number.isFinite(res.liquidCoinsFc)
                ) {
                  const nextCoins = sanitizeServerCoins(res.liquidCoinsFc);

                  coinsRef.current = nextCoins;
                  saveFounderCoins(nextCoins);
                  setCoins(nextCoins);
                }

                if (
                  res.treasuryFc !== undefined &&
                  Number.isFinite(res.treasuryFc)
                ) {
                  setMunicipalFinance((prev) =>
                    prev !== null
                      ? { ...prev, treasuryFc: res.treasuryFc ?? prev.treasuryFc }
                      : prev,
                  );
                }

                showToast(res.summary ?? "Building upgrade started!");
              });
            }}
            onRushBuildingUpgrade={(buildingId) => {
              triggerMediumHaptic();
              void rushBuildingUpgradeRpc(buildingId).then((res) => {
                if (!res.ok) {
                  showToast(
                    res.error ?? "No Rush Tokens available for this upgrade.",
                  );

                  return;
                }

                if (res.businesses !== undefined) {
                  setServerBusinesses(res.businesses);
                } else if (res.level !== undefined) {
                  setServerBusinesses((prev) =>
                    prev.map((biz) =>
                      biz.buildingId === buildingId
                        ? {
                            ...biz,
                            level: res.level ?? biz.level,
                            pendingUpgradeLevel: null,
                            upgradeStartedAtMs: null,
                            upgradeCompleteAtMs: null,
                          }
                        : biz,
                    ),
                  );
                }

                showToast(res.summary ?? "Upgrade completed with Rush Token!");
              });
            }}
            onClaimServerProfit={(buildingId) => {
              triggerMediumHaptic();
              syncClientRef.current?.sendClaimBusinessProfit(buildingId);
            }}
            onBuildPersonalBusiness={(kind) => {
              triggerMediumHaptic();
              syncClientRef.current?.sendBuildPersonalBusiness(kind);
            }}
            onSelectResident={(villagerIdx) => {
              setFocusedBuildingId(null);
              handleSelectVillager(villagerIdx);
            }}
            onSwitchPlayerOccupation={(nextRole, buildingTitle, targetBuilding) => {
              const saved = savePlayerOccupation(nextRole);

              setPlayerOccupation(saved);
              setLaborMarketTick((t) => t + 1);

              const door = getBuildingDoorTile(targetBuilding);
              const targetWx = VALLEY_BORDER_X + (door.tileX + 0.5) * VALLEY_TILE_PX;
              const targetWy = VALLEY_BORDER_Y + (door.tileY + 0.5) * VALLEY_TILE_PX;

              setHeroWorkplaceTarget((prev) => ({
                worldX: targetWx,
                worldY: targetWy,
                seq: (prev?.seq ?? 0) + 1,
              }));
              setFocusedBuildingId(null);

              const wasMayor = governanceRef.current.officeHolder === "PLAYER";

              if (wasMayor) {
                const fallbackMayor =
                  activeVillagersRef.current.find(
                    (v) => v.role !== "criminal",
                  ) ?? activeVillagersRef.current[0];

                setGovernance((prev) => {
                  const updated: TownGovernanceState = {
                    ...prev,
                    officeHolder: "NPC_MAYOR",
                    officeHolderNpcId: fallbackMayor?.id ?? null,
                    officeHolderName: fallbackMayor?.name ?? "Mayor Barnaby",
                  };

                  governanceRef.current = updated;
                  saveTownGovernance(updated);

                  return updated;
                });
              }

              triggerMediumHaptic();
              showToast(
                wasMayor
                  ? `Stepped down as Mayor — now working full-time as ${VILLAGER_ROLE_LABEL[saved]} at ${buildingTitle}!`
                  : `Switched occupation to ${VILLAGER_ROLE_LABEL[saved]} at ${buildingTitle}!`,
              );

              void switchPlayerOccupationRpc(saved, buildingTitle).then(
                (rpcRes) => {
                  if (!rpcRes.ok) {
                    return;
                  }

                  if (rpcRes.officeHolder !== undefined) {
                    const resolvedHolder = rpcRes.officeHolder;

                    setGovernance((prev) => {
                      const updated: TownGovernanceState = {
                        ...prev,
                        officeHolder: resolvedHolder,
                        officeHolderNpcId:
                          rpcRes.officeHolderNpcId !== undefined
                            ? rpcRes.officeHolderNpcId
                            : prev.officeHolderNpcId,
                        officeHolderName:
                          rpcRes.officeHolderName ?? prev.officeHolderName,
                      };

                      governanceRef.current = updated;
                      saveTownGovernance(updated);

                      return updated;
                    });
                  }

                  if (rpcRes.backpack !== undefined) {
                    commitPouch(
                      hydratePouchFromServerBackpack(
                        rpcRes.backpack,
                        resolveServerPouchIcon,
                      ),
                    );
                  }

                  syncFinanceFromRpc(
                    rpcRes.treasuryFc,
                    rpcRes.municipalFinance,
                  );
                },
              );
            }}
            onWorkOccupationShift={(role, _buildingTitle, targetBuilding) => {
              const door = getBuildingDoorTile(targetBuilding);
              const targetWx = VALLEY_BORDER_X + (door.tileX + 0.5) * VALLEY_TILE_PX;
              const targetWy = VALLEY_BORDER_Y + (door.tileY + 0.5) * VALLEY_TILE_PX;

              setHeroWorkplaceTarget((prev) => ({
                worldX: targetWx,
                worldY: targetWy,
                seq: (prev?.seq ?? 0) + 1,
              }));

              triggerLightHaptic();
              setFocusedBuildingId(null);

              openOccupationMinigame(
                role,
                targetBuilding.id,
                targetBuilding.spriteKey,
                _buildingTitle,
              );

              if (liveConnected) {
                void fetchShopSupplyRpc(
                  targetBuilding.id,
                  targetBuilding.spriteKey,
                ).then((res) => {
                  if (!res.ok) {
                    return;
                  }

                  setActiveShopSupply(res.shopSupply ?? null);
                  setActiveShelfPricesFc(res.shelfPricesFc ?? {});

                  if (res.vipContracts !== undefined) {
                    setVipContracts(res.vipContracts);
                  }
                });
              }
            }}
            shopSupply={
              activeShopSupply !== null &&
              activeShopSupply.buildingId === focusedBuilding.id
                ? activeShopSupply
                : null
            }
            shelfPricesFc={activeShelfPricesFc}
            onDepositShopInput={(itemId, qty) => {
              if (!requireServerConnection("deposit shop supplies")) {
                return;
              }

              const backendId = clientIconToBackendItem(itemId);

              if (backendId === null) {
                showToast("This item cannot be deposited here.");

                return;
              }

              void depositShopInputRpc(
                focusedBuilding.id,
                focusedBuilding.spriteKey,
                backendId,
                qty,
              ).then((res) => {
                if (!res.ok) {
                  showToast(res.error ?? "Not enough in pouch to deposit.");

                  return;
                }

                commitPouch(adjustPouchItem(pouchEntriesRef.current, itemId, -qty));

                if (res.shopSupply !== undefined) {
                  setActiveShopSupply(res.shopSupply);
                }

                if (res.shelfPricesFc !== undefined) {
                  setActiveShelfPricesFc(res.shelfPricesFc);
                }

                triggerMediumHaptic();
                showToast(
                  (res.producedQty ?? 0) > 0
                    ? `Deposited +${qty}× — baked +${res.producedQty ?? 0} onto shelf!`
                    : `Deposited +${qty}× into stockpile!`,
                );
              });
            }}
            onToggleShopAutoBuy={(enabled) => {
              if (!requireServerConnection("toggle Auto-Buy")) {
                return;
              }

              void toggleShopAutoBuyRpc(
                focusedBuilding.id,
                focusedBuilding.spriteKey,
                enabled,
              ).then((res) => {
                if (!res.ok) {
                  showToast(res.error ?? "Could not change Auto-Buy.");

                  return;
                }

                if (res.shopSupply !== undefined) {
                  setActiveShopSupply(res.shopSupply);
                }

                triggerLightHaptic();
                showToast(
                  enabled
                    ? "Auto-Buy ON — shop buys missing inputs from Marketplace!"
                    : "Auto-Buy OFF — manual Pouch deposits only.",
                );
              });
            }}
            onBuyShelfItem={(itemId, itemName) => {
              if (!requireServerConnection("buy from Bakery shelf")) {
                return;
              }

              const backendId = clientIconToBackendItem(itemId);

              if (backendId === null) {
                return;
              }

              void buyShopShelfItemRpc(
                focusedBuilding.id,
                focusedBuilding.spriteKey,
                backendId,
                1,
              ).then((res) => {
                if (!res.ok) {
                  showToast(res.error ?? `${itemName} is sold out!`);

                  return;
                }

                if (
                  res.liquidCoinsFc !== undefined &&
                  Number.isFinite(res.liquidCoinsFc)
                ) {
                  commitCoins(res.liquidCoinsFc);
                }

                syncFinanceFromRpc(res.treasuryFc, res.municipalFinance);
                commitPouch(adjustPouchItem(pouchEntriesRef.current, itemId, 1));

                if (res.shopSupply !== undefined) {
                  setActiveShopSupply(res.shopSupply);
                }

                if (res.shelfPricesFc !== undefined) {
                  setActiveShelfPricesFc(res.shelfPricesFc);
                }

                triggerLightHaptic();
                showToast(
                  res.paidFromTreasury === true
                    ? `Bought 1× ${itemName} from Town Treasury (${res.unitPriceFc ?? 0} FC · Public)`
                    : `Bought 1× ${itemName} (${res.unitPriceFc ?? 0} FC)`,
                );
              });
            }}
            onRestockBusiness={(itemId, _qty, _payoutFc, buildingTitle) => {
              if (
                !isVisitingOtherTown &&
                governanceRef.current.officeHolder === "PLAYER"
              ) {
                handleSellItem(itemId);

                return;
              }

              // Route strictly through server-authoritative LOCAL_SELL (never mint local-only coins)
              handleSellItem(itemId);
              showToast(`Selling 1× to ${buildingTitle}...`);
            }}
            onClaimBusinessProfit={(_claimedFc, buildingTitle) => {
              // Profits are paid automatically into player wallet by server payday (no manual client coin mint)
              showToast(
                `${buildingTitle} profits are deposited automatically on payday.`,
              );
            }}
            onSackWorker={(villagerId, villagerName, buildingTitle) => {
              const matchedServerBiz = serverBusinesses.find(
                (b) => b.buildingId === focusedBuilding.id,
              );

              const ownsFocusedBusiness =
                matchedServerBiz !== undefined
                  ? matchedServerBiz.ownerType === "PLAYER"
                  : loadBusinessLedger(focusedBuilding).playerOwned ||
                    focusedBuilding.id.startsWith("player_biz_");

              if (!ownsFocusedBusiness) {
                showToast("Only the business owner can sack staff here.");

                return;
              }

              if (matchedServerBiz?.ownerType === "PLAYER") {
                syncClientRef.current?.sendFireWorker(
                  focusedBuilding.id,
                  villagerId,
                );
              }

              saveNpcRoleOverride(villagerId, "unemployed");
              setLaborMarketTick((t) => t + 1);
              triggerMediumHaptic();
              showToast(
                `${villagerName} was sacked from ${buildingTitle} and is now seeking work.`,
              );
            }}
            onBuyShopItem={handleBuyBuildingShopItem}
            onAggregatedPurchaseCompleted={(purchase) => {
              const isSittingMayor =
                !isVisitingOtherTown &&
                governanceRef.current.officeHolder === "PLAYER";

              if (purchase.nextLiquidCoinsFc !== undefined) {
                commitCoins(sanitizeServerCoins(purchase.nextLiquidCoinsFc));
              } else if (!isSittingMayor) {
                commitCoins(
                  sanitizeServerCoins(coinsRef.current - purchase.totalCostFc),
                );
              }

              if (purchase.nextTreasuryFc !== undefined || purchase.municipalFinance !== undefined) {
                syncFinanceFromRpc(
                  purchase.nextTreasuryFc,
                  purchase.municipalFinance,
                );
              } else if (isSittingMayor) {
                setGovernance((prev) => {
                  const nextTreasury = Math.max(
                    0,
                    prev.townTreasuryFc - purchase.totalCostFc,
                  );

                  const updated: TownGovernanceState = {
                    ...prev,
                    townTreasuryFc: nextTreasury,
                  };

                  governanceRef.current = updated;
                  saveTownGovernance(updated);

                  return updated;
                });
              }

              commitPouch(
                adjustPouchItem(
                  pouchEntriesRef.current,
                  purchase.iconKey,
                  purchase.qty,
                ),
              );
              recordPlayerSpending(purchase.totalCostFc);
              triggerLightHaptic();
              showToast(
                isSittingMayor
                  ? `Bought ${purchase.qty}× ${purchase.displayName} from Town Treasury (${purchase.totalCostFc} FC · Public)`
                  : `Bought ${purchase.qty}× ${purchase.displayName} (${purchase.totalCostFc} FC)!`,
              );
            }}
            onQuickBankDeposit={handleQuickBankDeposit}
            onQuickBankBorrow={handleQuickBankBorrow}
            onOpenFullBank={() => {
              setFocusedBuildingId(null);
              setBankOpen(true);
            }}
            onOpenTownHall={() => {
              setFocusedBuildingId(null);

              if (isVisitingOtherTown) {
                setVisitedMayorModalOpen(true);
              } else {
                handleOpenTownHall("POLICY");
              }
            }}
            onOpenMiningExpeditions={() => {
              triggerLightHaptic();
              setFocusedBuildingId(null);
              setMiningPanelOpen(true);
            }}
            onOpenOutlawHideout={(target) => {
              triggerLightHaptic();
              setFocusedBuildingId(null);
              setCrimeTargetStore(target ?? null);
              setCrimePanelOpen(true);
            }}
            onOpenHospital={() => {
              triggerLightHaptic();
              setFocusedBuildingId(null);
              setHospitalOpen(true);
            }}
            onOpenGreenhousePlots={() => {
              const ghId = focusedBuilding.id;

              triggerLightHaptic();
              setFocusedBuildingId(null);
              setActiveGreenhouseId(ghId);
              setGreenhouseFarm(loadGreenhouseFarmState(ghId));
              setGreenhouseOpen(true);
              void fetchGreenhouseStateRpc(ghId).then((res) => {
                if (res.ok && res.farmState !== undefined) {
                  setGreenhouseFarm(res.farmState);
                  saveGreenhouseFarmState(res.farmState, ghId);
                }
              });
            }}
            onOpenLivestockRanch={() => {
              const rId = focusedBuilding.id;

              triggerLightHaptic();
              setFocusedBuildingId(null);
              setActiveRanchId(rId);
              setRanchOpen(true);
              void fetchRanchStateRpc(rId).then((res) => {
                if (!res.ok) {
                  showToast(res.error);

                  return;
                }

                applyRanchSuccess(res);
              });
            }}
            activeTownId={activeTownId}
            liveConnected={liveConnected}
            onMarketItemEscrowed={(itemId, qty) => {
              commitPouch(adjustPouchItem(pouchEntries, itemId, -qty));
              triggerMediumHaptic();
              showToast(`Listed ${qty}× on Town Marketplace (1d TTL)!`);
            }}
            onMarketCoinsEscrowed={(totalCoinsFc) => {
              commitCoins(Math.max(0, coins - totalCoinsFc));
              triggerMediumHaptic();
              showToast(`Escrowed ${totalCoinsFc} FC for Town Market request (1d TTL)!`);
            }}
            onMarketOrderCancelled={(itemId, qty, refundedCoinsFc) => {
              if (qty > 0) {
                commitPouch(adjustPouchItem(pouchEntries, itemId, qty));
              }

              if (refundedCoinsFc > 0) {
                commitCoins(coins + refundedCoinsFc);
              }

              triggerLightHaptic();
              showToast(
                refundedCoinsFc > 0
                  ? `Request cancelled — refunded +${refundedCoinsFc} FC`
                  : `Listing cancelled — refunded +${qty}× to Pouch`
              );
            }}
            onMarketOrderFulfilled={({ side, itemId, qty, coinsDeltaFc }) => {
              commitCoins(Math.max(0, coins + coinsDeltaFc));
              commitPouch(
                adjustPouchItem(
                  pouchEntries,
                  itemId,
                  side === "BUY_REQUEST" ? -qty : qty
                )
              );
              triggerMediumHaptic();
              showToast(
                side === "BUY_REQUEST"
                  ? `Supplied ${qty}× to Town Market (+${coinsDeltaFc} FC)!`
                  : `Bought +${qty}× from Town Marketplace!`
              );
            }}
            onOpenInterTownTrade={() => {
              triggerLightHaptic();
              setFocusedBuildingId(null);
              handleOpenTownHall("INTER_TOWN");
            }}
            onOpenWindmillGrinder={() => {
              triggerLightHaptic();
              const targetId = focusedBuilding.id;

              const targetTitle =
                VALLEY_BUILDING_LABELS[focusedBuilding.spriteKey] ??
                "Windmill Cottage";

              setFocusedBuildingId(null);
              setWindmillGrinderTarget({
                buildingId: targetId,
                buildingTitle: targetTitle,
              });
            }}
            onClose={() => {
              setFocusedBuildingId(null);
            }}
          />
        )}

      {altarTarget !== null && (
        <AltarOfferingModal
          visible={!isVisitingOtherTown && activeRaidTown === null}
          buildingId={altarTarget.buildingId}
          religionId={altarTarget.religionId}
          season={season}
          playerCoins={coins}
          playerOccupation={playerOccupation}
          initialSnapshot={religionSnapshot}
          onBecamePriest={(stepDown) => {
            const priestRole = savePlayerOccupation('priest');

            playerOccupationRef.current = priestRole;
            setPlayerOccupation(priestRole);

            if (
              stepDown?.officeHolder === 'NPC_MAYOR' ||
              governanceRef.current.officeHolder === 'PLAYER'
            ) {
              const fallbackMayor =
                activeVillagersRef.current.find((v) => v.role !== 'criminal') ??
                activeVillagersRef.current[0];

              setGovernance((prev) => {
                const updated: TownGovernanceState = {
                  ...prev,
                  officeHolder: stepDown?.officeHolder ?? 'NPC_MAYOR',
                  officeHolderNpcId:
                    stepDown?.officeHolderNpcId !== undefined
                      ? stepDown.officeHolderNpcId
                      : (fallbackMayor?.id ?? prev.officeHolderNpcId),
                  officeHolderName:
                    stepDown?.officeHolderName ??
                    fallbackMayor?.name ??
                    'Interim Mayor',
                };

                governanceRef.current = updated;
                saveTownGovernance(updated);

                return updated;
              });
            }
          }}
          onReligionSnapshotSynced={(snap) => {
            setReligionSnapshot(snap);
          }}
          onCoinsSynced={(liquidCoinsFc) => {
            const safe = sanitizeServerCoins(liquidCoinsFc);

            coinsRef.current = safe;
            saveFounderCoins(safe);
            setCoins(safe);
          }}
          onToast={(msg) => {
            showToast(msg);
          }}
          onClose={() => {
            setAltarTarget(null);
          }}
        />
      )}

      {windmillGrinderTarget !== null && (
        <WindmillGrinderModal
          visible={!isVisitingOtherTown && activeRaidTown === null}
          buildingId={windmillGrinderTarget.buildingId}
          buildingTitle={windmillGrinderTarget.buildingTitle}
          pouchEntries={pouchEntries}
          onBackpackSynced={(backpack) => {
            const hydrated = hydratePouchFromServerBackpack(
              backpack,
              resolveServerPouchIcon,
            );

            commitPouch(hydrated);
          }}
          onToast={(msg) => {
            showToast(msg);
          }}
          onClose={() => {
            setWindmillGrinderTarget(null);
          }}
        />
      )}

      <GreenhouseFarmModal
        visible={
          greenhouseOpen && !isVisitingOtherTown && activeRaidTown === null
        }
        season={season}
        coins={
          (activeGreenhouseId === "bld_greenhouse" ||
            activeGreenhouseId.startsWith("town_bld_")) &&
          governance.officeHolder === "PLAYER"
            ? (municipalFinance?.treasuryFc ?? governance.townTreasuryFc)
            : coins
        }
        pouchEntries={pouchEntries}
        farmState={greenhouseFarm}
        greenhouseMode={
          activeGreenhouseId === "bld_greenhouse" ||
          activeGreenhouseId.startsWith("town_bld_")
            ? "COMMUNITY"
            : "PLAYER"
        }
        taxRatePct={governance.taxRatePct}
        staffCount={
          serverBusinesses.find((b) => b.buildingId === activeGreenhouseId)
            ?.workerNpcIds.length ?? 0
        }
        lastStaffProfitFc={
          serverBusinesses.find((b) => b.buildingId === activeGreenhouseId)
            ?.lastNetProfitFc ?? 0
        }
        onClose={() => {
          setGreenhouseOpen(false);
        }}
        onOpenStaffInfo={
          activeGreenhouseId !== "bld_greenhouse"
            ? () => {
                triggerLightHaptic();
                setGreenhouseOpen(false);
                setFocusedBuildingId(activeGreenhouseId);
              }
            : undefined
        }
        onClaimPassive={() => {
          if (!requireServerConnection("claim passive greenhouse earnings")) {
            return;
          }

          void claimGreenhousePassiveRpc(activeGreenhouseId).then((res) => {
            if (!res.ok || res.farmState === undefined) {
              showToast(res.error ?? "No passive earnings ready yet");

              return;
            }

            if (res.liquidCoinsFc !== undefined) {
              commitCoins(res.liquidCoinsFc);
            } else if (res.claimedPassiveFc !== undefined) {
              commitCoins(coins + res.claimedPassiveFc);
            }

            setGreenhouseFarm(res.farmState);
            saveGreenhouseFarmState(res.farmState, activeGreenhouseId);
            triggerMediumHaptic();
            showToast(
              `Collected +${res.claimedPassiveFc ?? 0} FC passive Greenhouse earnings!`,
            );
          });
        }}
        onOpenMarketplace={() => {
          const marketBld = buildings.find((b) => b.spriteKey === "tradePost");

          if (marketBld !== undefined) {
            setFocusedBuildingId(marketBld.id);
          } else {
            handleOpenTownHall("INTER_TOWN");
          }
        }}
        onPlantPlot={(plotId, cropKind) => {
          if (!requireServerConnection("plant greenhouse crops")) {
            return;
          }

          const def = GREENHOUSE_CROP_DEFINITIONS[cropKind];
          const heldSeeds = getPouchQty(pouchEntries, def.seedItemId);

          if (heldSeeds <= 0) {
            showToast(`No ${def.name} seeds — buy seeds at the Marketplace!`);

            return;
          }

          const isCommunityDome =
            activeGreenhouseId === "bld_greenhouse" ||
            activeGreenhouseId.startsWith("town_bld_");

          const expectedUnitSellFc = getLiveItemSellPrice(def.harvestItemId);

          const estPlantFeeFc = isCommunityDome
            ? computeClientCommunityPlantFeeFc(
                cropKind,
                expectedUnitSellFc,
                governance.taxRatePct,
              )
            : 0;

          if (estPlantFeeFc > 0 && coins < estPlantFeeFc) {
            showToast(
              `Need ${estPlantFeeFc} FC Community Greenhouse planting fee (${governance.taxRatePct}% Mayor tax).`,
            );

            return;
          }

          void plantGreenhousePlotRpc(activeGreenhouseId, plotId, cropKind).then(
            (res) => {
              if (!res.ok || res.farmState === undefined) {
                showToast(res.error ?? "Could not plant seed");

                return;
              }

              if (res.liquidCoinsFc !== undefined) {
                commitCoins(res.liquidCoinsFc);
              } else if (
                res.plantFeePaidFc !== undefined &&
                res.plantFeePaidFc > 0
              ) {
                commitCoins(Math.max(0, coins - res.plantFeePaidFc));
              }

              setGreenhouseFarm(res.farmState);
              saveGreenhouseFarmState(res.farmState, activeGreenhouseId);
              commitPouch(adjustPouchItem(pouchEntries, def.seedItemId, -1));
              triggerLightHaptic();

              if (res.plantFeePaidFc !== undefined && res.plantFeePaidFc > 0) {
                showToast(
                  `Planted ${def.name} (-${res.plantFeePaidFc} FC Community tax → Treasury)`,
                );
              }
            },
          );
        }}
        onHarvestPlot={(plotId) => {
          if (!requireServerConnection("harvest greenhouse crops")) {
            return;
          }

          void harvestGreenhouseRpc(activeGreenhouseId, plotId, false).then(
            (res) => {
              if (
                !res.ok ||
                res.farmState === undefined ||
                res.harvested === undefined ||
                res.harvested.length === 0
              ) {
                showToast(res.error ?? "Crop not ready yet");

                return;
              }

              let nextPouch = pouchEntries;
              let totalQty = 0;

              for (let i = 0; i < res.harvested.length; i += 1) {
                const h = res.harvested[i];
                const icon = backendItemToClientIcon(h.itemId);

                if (icon !== null) {
                  nextPouch = adjustPouchItem(nextPouch, icon, h.qty);
                  totalQty += h.qty;
                }
              }

              setGreenhouseFarm(res.farmState);
              saveGreenhouseFarmState(res.farmState, activeGreenhouseId);
              commitPouch(nextPouch);
              triggerMediumHaptic();
              showToast(`Harvested +${totalQty} fresh produce!`);
            },
          );
        }}
        onHarvestAll={() => {
          if (!requireServerConnection("harvest greenhouse crops")) {
            return;
          }

          void harvestGreenhouseRpc(activeGreenhouseId, null, true).then(
            (res) => {
              if (
                !res.ok ||
                res.farmState === undefined ||
                res.harvested === undefined ||
                res.harvested.length === 0
              ) {
                showToast(res.error ?? "No crops ready to harvest");

                return;
              }

              let nextPouch = pouchEntries;
              let totalQty = 0;

              for (let i = 0; i < res.harvested.length; i += 1) {
                const h = res.harvested[i];
                const icon = backendItemToClientIcon(h.itemId);

                if (icon !== null) {
                  nextPouch = adjustPouchItem(nextPouch, icon, h.qty);
                  totalQty += h.qty;
                }
              }

              setGreenhouseFarm(res.farmState);
              saveGreenhouseFarmState(res.farmState, activeGreenhouseId);
              commitPouch(nextPouch);
              triggerMediumHaptic();
              showToast(
                `Harvested ${totalQty} crops from ${res.harvested.length} plots!`,
              );
            },
          );
        }}
        onUnlockPlot={() => {
          if (!requireServerConnection("unlock greenhouse plots")) {
            return;
          }

          const isCommunityMayorUnlock =
            (activeGreenhouseId === "bld_greenhouse" ||
              activeGreenhouseId.startsWith("town_bld_")) &&
            governance.officeHolder === "PLAYER";

          const unlockBudgetFc = isCommunityMayorUnlock
            ? (municipalFinance?.treasuryFc ?? governance.townTreasuryFc)
            : coins;

          if (unlockBudgetFc < GREENHOUSE_PLOT_UNLOCK_COST_FC) {
            showToast(
              isCommunityMayorUnlock
                ? `Need ${GREENHOUSE_PLOT_UNLOCK_COST_FC} FC in Town Treasury to unlock another Community Greenhouse plot.`
                : `Need ${GREENHOUSE_PLOT_UNLOCK_COST_FC} FC to unlock another plot.`,
            );

            return;
          }

          void unlockGreenhousePlotRpc(activeGreenhouseId).then((res) => {
            if (!res.ok || res.farmState === undefined) {
              showToast(res.error ?? "Could not unlock plot");

              return;
            }

            if (res.liquidCoinsFc !== undefined) {
              commitCoins(res.liquidCoinsFc);
            } else if (!isCommunityMayorUnlock) {
              commitCoins(coins - GREENHOUSE_PLOT_UNLOCK_COST_FC);
            }

            setGreenhouseFarm(res.farmState);
            saveGreenhouseFarmState(res.farmState, activeGreenhouseId);
            triggerMediumHaptic();
            showToast(
              isCommunityMayorUnlock
                ? `Unlocked Community Greenhouse Plot #${res.farmState.unlockedCount} (-${GREENHOUSE_PLOT_UNLOCK_COST_FC} FC from Town Treasury)`
                : `Unlocked Greenhouse Plot #${res.farmState.unlockedCount} (-${GREENHOUSE_PLOT_UNLOCK_COST_FC} FC)`,
            );
          });
        }}
      />

      <LivestockRanchModal
        visible={ranchOpen && !isVisitingOtherTown && activeRaidTown === null}
        season={season}
        coins={coins}
        pouchEntries={pouchEntries}
        ranchState={ranchState}
        showSellAction={governance.officeHolder !== "PLAYER"}
        onClose={() => {
          setRanchOpen(false);
        }}
        onOpenMarketplace={() => {
          const marketBld = buildings.find((b) => b.spriteKey === "tradePost");

          if (marketBld !== undefined) {
            setFocusedBuildingId(marketBld.id);
          } else {
            handleOpenTownHall("INTER_TOWN");
          }
        }}
        onPlaceAnimal={(animalKind) => {
          if (!requireServerConnection("place livestock")) {
            return;
          }

          const def = RANCH_ANIMAL_DEFINITIONS[animalKind];

          void placeLivestockInPenRpc(activeRanchId, animalKind).then((res) => {
            if (!res.ok) {
              showToast(res.error);

              return;
            }

            const nextPouch = applyRanchSuccess(res);
            const leftInPouch = getPouchQty(nextPouch, def.livestockItemId);

            triggerLightHaptic();
            showToast(
              `Placed ${def.babyStageLabel} in ${def.penLabel}! ${leftInPouch} left in pouch.`,
            );
          });
        }}
        onBreedAnimal={(animalKind) => {
          if (!requireServerConnection("breed livestock")) {
            return;
          }

          const def = RANCH_ANIMAL_DEFINITIONS[animalKind];

          void breedRanchPenRpc(activeRanchId, animalKind).then((res) => {
            if (!res.ok) {
              showToast(res.error);

              return;
            }

            applyRanchSuccess(res);
            triggerMediumHaptic();
            showToast(`New ${def.babyStageLabel} born in ${def.penLabel}!`);
          });
        }}
        onSellAdult={(animalKind) => {
          if (!requireServerConnection("sell livestock")) {
            return;
          }

          const def = RANCH_ANIMAL_DEFINITIONS[animalKind];

          void sellAdultFromPenRpc(activeRanchId, animalKind).then((res) => {
            if (!res.ok) {
              showToast(res.error);

              return;
            }

            applyRanchSuccess(res);
            triggerMediumHaptic();
            showToast(
              `Sold adult ${def.adultStageLabel} (+${res.earnedFc} FC)!`,
            );
          });
        }}
        onButcherAdult={(animalKind) => {
          if (!requireServerConnection("butcher livestock")) {
            return;
          }

          const def = RANCH_ANIMAL_DEFINITIONS[animalKind];

          void butcherAdultFromPenRpc(activeRanchId, animalKind).then((res) => {
            if (!res.ok) {
              showToast(res.error);

              return;
            }

            applyRanchSuccess(res);
            triggerMediumHaptic();
            showToast(
              res.leatherQty > 0
                ? `Butchered ${def.adultStageLabel}: +${res.meatQty} Meat & +${res.leatherQty} Leather`
                : `Butchered ${def.adultStageLabel}: +${res.meatQty} Meat`,
            );
          });
        }}
        onFeedAnimal={(animalKind) => {
          if (!requireServerConnection("feed livestock")) {
            return;
          }

          const def = RANCH_ANIMAL_DEFINITIONS[animalKind];

          void feedRanchPenRpc(activeRanchId, animalKind).then((res) => {
            if (!res.ok) {
              showToast(res.error);

              return;
            }

            applyRanchSuccess(res);
            triggerLightHaptic();
            showToast(`Fed ${def.name}!`);
          });
        }}
        onCollectAnimal={(animalKind) => {
          if (!requireServerConnection("collect livestock produce")) {
            return;
          }

          const def = RANCH_ANIMAL_DEFINITIONS[animalKind];

          void collectRanchPenRpc(activeRanchId, animalKind).then((res) => {
            if (!res.ok) {
              showToast(res.error);

              return;
            }

            applyRanchSuccess(res);
            triggerMediumHaptic();
            showToast(`Collected +${res.qtyCollected} ${def.produceLabel}!`);
          });
        }}
      />

      <OutlawHeistPanel
        visible={
          (crimePanelOpen || isPlayerJailed) &&
          !isVisitingOtherTown &&
          activeRaidTown === null
        }
        crimeState={playerCrimeState}
        targetStore={crimeTargetStore}
        playerCoins={coins}
        townTreasuryFc={governance.townTreasuryFc}
        isPlayerMayor={governance.officeHolder === "PLAYER"}
        onCrimeResult={handlePlayerCrimeResult}
        onClose={() => {
          if (isPlayerJailed) {
            return;
          }

          handleCloseCrimePanel();
        }}
      />

      <MiningExpeditionPanel
        visible={miningPanelOpen && !isVisitingOtherTown && activeRaidTown === null}
        miningState={miningState}
        playerCoins={coins}
        pouchEntries={pouchEntries}
        onMiningResult={handleMiningRpcResult}
        onClose={handleCloseMiningPanel}
      />

      <HospitalSurvivalModal
        visible={hospitalOpen}
        survival={activePlayerSurvival}
        hospitalHealFeeFc={survivalSnapshot?.hospitalHealFeeFc ?? 30}
        reviveEstimateFc={survivalSnapshot?.reviveEstimateFc ?? 150}
        doctors={survivalSnapshot?.doctors ?? []}
        tombstones={survivalSnapshot?.tombstones ?? []}
        coins={coins}
        isBusy={hospitalBusy}
        onTreatWounds={handleTreatWounds}
        onReviveAtHospital={handleReviveAtHospital}
        onBuryTownAndReset={handleBuryTownAndReset}
        onClose={() => {
          setHospitalOpen(false);
        }}
      />

      <FishingMinigameModal
        visible={fishingModalTarget !== null}
        buildingId={fishingModalTarget?.buildingId ?? "bld_fishing_pier"}
        buildingTitle={
          fishingModalTarget?.buildingTitle ?? "Lakeside Fishing Pier"
        }
        fishingRodCount={getPouchQty(pouchEntries, "fishingRod")}
        season={season}
        destination={
          playerOccupation === "angler" &&
          isPlayerEmployedNonOwner &&
          effectiveIsWorkHours
            ? "WORK_POUCH"
            : "PERSONAL_POUCH"
        }
        employerLabel={resolvedWorkplaceLabel}
        isWorkHours={effectiveIsWorkHours}
        shopSupply={
          activeShopSupply !== null &&
          fishingModalTarget !== null &&
          activeShopSupply.buildingId === fishingModalTarget.buildingId
            ? activeShopSupply
            : null
        }
        onSubmitCatch={async (quality, proof) => {
          const targetId =
            fishingModalTarget?.buildingId ?? "bld_fishing_pier";

          const res = await submitFishingCatchRpc(targetId, quality, proof);

          if (res.ok) {
            if (res.shopSupply !== undefined) {
              setActiveShopSupply(res.shopSupply ?? null);
            }

            if (res.shelfPricesFc !== undefined) {
              setActiveShelfPricesFc(res.shelfPricesFc);
            }

            if (res.backpack !== undefined) {
              commitPouch(
                hydratePouchFromServerBackpack(
                  res.backpack,
                  resolveServerPouchIcon,
                ),
              );
            }

            if (res.workPouch !== undefined) {
              setWorkPouch(res.workPouch);
            }

            syncFinanceFromRpc(res.treasuryFc, res.municipalFinance);

            if (res.liquidCoinsFc !== undefined) {
              const reconciled = Math.max(0, Math.round(res.liquidCoinsFc));

              coinsRef.current = reconciled;
              saveFounderCoins(reconciled);
              setCoins(reconciled);
            }
          }

          return res;
        }}
        onOpenMarket={() => {
          setFishingModalTarget(null);
          const tradePost = buildings.find((b) => b.spriteKey === "tradePost");

          if (tradePost !== undefined) {
            setFocusedBuildingId(tradePost.id);
          }
        }}
        onClose={() => {
          setFishingModalTarget(null);
        }}
      />

      {timberSwingTarget !== null && (
        <TimberSwingModal
          visible={!isVisitingOtherTown && activeRaidTown === null}
          buildingTitle={timberSwingTarget.buildingTitle}
          destination={
            isPlayerEmployedNonOwner && effectiveIsWorkHours
              ? "WORK_POUCH"
              : "PERSONAL_POUCH"
          }
          employerLabel={resolvedWorkplaceLabel}
          isWorkHours={effectiveIsWorkHours}
          tileX={timberSwingTarget.tileX}
          tileY={timberSwingTarget.tileY}
          onResult={(result) => {
            if (!result.ok) {
              return;
            }

            setWorkPouch(result.workPouch);

            const hydrated = hydratePouchFromServerBackpack(
              result.backpack,
              resolveServerPouchIcon,
            );

            commitPouch(hydrated);
            syncReconciledCoins(result.liquidCoinsFc);

            const felledId = timberSwingTarget.treeId;

            if (felledId !== undefined) {
              const currentNow = Date.now();

              deleteValleyTree(felledId);

              const remainingTrees = plantedTreesRef.current.filter(
                (t) => t.id !== felledId,
              );

              let replacementTree: ValleyPlantedTree | null = null;

              if (canSpawnWildernessSapling(remainingTrees, currentNow)) {
                const spot = findWildernessTreeSpawnTile(
                  buildingsRef.current,
                  valleyTilesRef.current,
                  remainingTrees,
                );

                if (spot !== null) {
                  replacementTree = {
                    id: `wild_tree_${currentNow}_${spot.tileX}_${spot.tileY}`,
                    tileX: spot.tileX,
                    tileY: spot.tileY,
                    plantedAtMs: currentNow,
                    matureAtMs: currentNow + VALLEY_TREE_GROW_MS,
                  };

                  upsertValleyTree(replacementTree);
                }
              }

              setPlantedTrees((prev) => {
                const filtered = prev.filter((t) => t.id !== felledId);

                if (
                  replacementTree !== null &&
                  filtered.length < MAX_TOTAL_VALLEY_TREES
                ) {
                  return [...filtered, replacementTree];
                }

                return filtered;
              });
              setNowMs(currentNow);
              setTimberSwingTarget((prev) =>
                prev !== null ? { ...prev, treeId: undefined } : null,
              );
            }

            const destNote =
              result.destination === "WORK_POUCH"
                ? ` -> Business Pouch (${result.employerLabel ?? resolvedWorkplaceLabel})`
                : "";

            const seedNote =
              result.seedYielded > 0
                ? ` +${result.seedYielded} Pine Seed`
                : "";

            showToast(
              `Chopped +${result.logsYielded} Pine Logs${seedNote}${destNote}`,
            );
          }}
          onClose={() => {
            setTimberSwingTarget(null);
          }}
        />
      )}

      {craftTimingTarget !== null && (
        <CraftTimingModal
          key={`${craftTimingTarget.buildingId}_${craftTimingTarget.stationMode}`}
          visible={!isVisitingOtherTown && activeRaidTown === null}
          buildingId={craftTimingTarget.buildingId}
          buildingTitle={craftTimingTarget.buildingTitle}
          stationMode={craftTimingTarget.stationMode}
          shopSupply={
            activeShopSupply !== null &&
            activeShopSupply.buildingId === craftTimingTarget.buildingId
              ? activeShopSupply
              : null
          }
          onResult={(result) => {
            if (!result.ok) {
              return;
            }

            if (result.shopSupply !== undefined) {
              setActiveShopSupply(result.shopSupply ?? null);
            }

            const hydrated = hydratePouchFromServerBackpack(
              result.backpack,
              resolveServerPouchIcon,
            );

            commitPouch(hydrated);
            syncReconciledCoins(result.liquidCoinsFc);
            syncFinanceFromRpc(result.treasuryFc, result.municipalFinance);
            showToast(
              `Crafted +${result.outputQty} (${result.quality})${result.earnedFc > 0 ? ` · +${result.earnedFc} FC` : ""}`,
            );
          }}
          onClose={() => {
            setCraftTimingTarget(null);
          }}
        />
      )}

      {builderFramingTarget !== null && (
        <BuilderFramingModal
          visible={!isVisitingOtherTown && activeRaidTown === null}
          buildingTitle={builderFramingTarget.buildingTitle}
          onResult={(result) => {
            if (!result.ok) {
              return;
            }

            if (result.backpack !== undefined) {
              commitPouch(
                hydratePouchFromServerBackpack(
                  result.backpack,
                  resolveServerPouchIcon,
                ),
              );
            }

            syncReconciledCoins(result.liquidCoinsFc);
            syncFinanceFromRpc(result.treasuryFc, result.municipalFinance);

            const boost = result.speedBoostSec ?? 0;
            const pay = result.earnedFc ?? 0;

            showToast(
              `Framing secured!${boost > 0 ? ` -${boost}s build time` : ""}${pay > 0 ? ` · +${pay} FC` : ""}`,
            );
          }}
          onClose={() => {
            setBuilderFramingTarget(null);
          }}
        />
      )}

      {doctorTriageTarget !== null && (
        <DoctorTriageModal
          visible={!isVisitingOtherTown && activeRaidTown === null}
          buildingTitle={doctorTriageTarget.buildingTitle}
          onCoinsUpdated={(nextCoins) => {
            syncReconciledCoins(nextCoins);
          }}
          onFinanceUpdated={(nextTreasury, nextFinance) => {
            syncFinanceFromRpc(nextTreasury, nextFinance);
          }}
          onBackpackUpdated={(bp) => {
            commitPouch(
              hydratePouchFromServerBackpack(bp, resolveServerPouchIcon),
            );
          }}
          onToast={(msg) => {
            showToast(msg);
          }}
          onClose={() => {
            setDoctorTriageTarget(null);
          }}
        />
      )}

      {bankUnderwriteTarget !== null && (
        <BankUnderwritingModal
          visible={!isVisitingOtherTown && activeRaidTown === null}
          buildingTitle={bankUnderwriteTarget.buildingTitle}
          onCoinsUpdated={(nextCoins) => {
            syncReconciledCoins(nextCoins);
          }}
          onFinanceUpdated={(nextTreasury, nextFinance) => {
            syncFinanceFromRpc(nextTreasury, nextFinance);
          }}
          onToast={(msg) => {
            showToast(msg);
          }}
          onClose={() => {
            setBankUnderwriteTarget(null);
          }}
        />
      )}

      {guardPatrolTarget !== null && (
        <GuardPatrolModal
          visible={!isVisitingOtherTown && activeRaidTown === null}
          buildingTitle={guardPatrolTarget.buildingTitle}
          onCoinsUpdated={(nextCoins) => {
            syncReconciledCoins(nextCoins);
          }}
          onFinanceUpdated={(nextTreasury, nextFinance) => {
            syncFinanceFromRpc(nextTreasury, nextFinance);
          }}
          onToast={(msg) => {
            showToast(msg);
          }}
          onClose={() => {
            setGuardPatrolTarget(null);
          }}
        />
      )}

      {workCounterTarget !== null && (
        <WorkCounterModal
          key={`${workCounterTarget.buildingId}_${workCounterTarget.role}`}
          visible={true}
          buildingId={workCounterTarget.buildingId}
          buildingKind={workCounterTarget.buildingKind}
          role={workCounterTarget.role}
          coins={coins}
          pouchEntries={pouchEntries}
          villagers={activeVillagers}
          shopSupply={activeShopSupply}
          vipContracts={vipContracts}
          onServeTicket={async ({
            customerNpcId,
            slotIcons,
            outputIcon,
            streakCount,
          }) => {
            if (!liveConnected) {
              showToast("Connect to town server to serve customers.");

              return { ok: false };
            }

            const isVirtualDesk =
              workCounterTarget.role === "banker" ||
              workCounterTarget.role === "police";

            const consumedMap = new Map<BackendPricingItemId, number>();

            if (!isVirtualDesk) {
              for (let i = 0; i < slotIcons.length; i += 1) {
                const bid = clientIconToBackendItem(slotIcons[i]);

                if (bid !== null) {
                  consumedMap.set(bid, (consumedMap.get(bid) ?? 0) + 1);
                }
              }
            }

            const consumedInputs = Array.from(consumedMap.entries()).map(
              ([itemId, qty]) => ({ itemId, qty }),
            );

            const outputItemId = isVirtualDesk
              ? null
              : clientIconToBackendItem(outputIcon);

            const prevShopStock = activeShopSupply?.stockpile ?? {};

            const res = await serveWorkCounterTicketRpc({
              buildingId: workCounterTarget.buildingId,
              buildingKind: workCounterTarget.buildingKind,
              occupation: workCounterTarget.role,
              customerNpcId,
              consumedInputs,
              outputItemId,
              streakCount,
            });

            if (!res.ok) {
              showToast(res.error ?? "Missing ingredients to serve order.");

              return { ok: false };
            }

            if (!isVirtualDesk) {
              let nextPouch: PouchEntry[] = [...pouchEntriesRef.current];

              for (let i = 0; i < consumedInputs.length; i += 1) {
                const req = consumedInputs[i];
                const shopBefore = prevShopStock[req.itemId] ?? 0;

                const shopAfter =
                  res.shopSupply?.stockpile[req.itemId] ?? 0;

                const usedFromShop = Math.max(0, shopBefore - shopAfter);
                const usedFromPouch = Math.max(0, req.qty - usedFromShop);
                const cIcon = backendItemToClientIcon(req.itemId);

                if (cIcon !== null && usedFromPouch > 0) {
                  nextPouch = adjustPouchItem(nextPouch, cIcon, -usedFromPouch);
                }
              }

              commitPouch(nextPouch);
            }

            if (
              res.liquidCoinsFc !== undefined &&
              Number.isFinite(res.liquidCoinsFc)
            ) {
              commitCoins(res.liquidCoinsFc);
            }

            if (res.shopSupply !== undefined) {
              setActiveShopSupply(res.shopSupply);
            }

            if (res.shelfPricesFc !== undefined) {
              setActiveShelfPricesFc(res.shelfPricesFc);
            }

            if (res.vipContracts !== undefined) {
              setVipContracts(res.vipContracts);
            }

            triggerMediumHaptic();

            return {
              ok: true,
              earnedFc: res.earnedFc,
              approvalBoosted:
                res.approvalBoostedNpcName !== null &&
                res.approvalBoostedNpcName !== undefined,
            };
          }}
          onFulfillVipContract={(contractId) => {
            const matched = vipContracts.find(
              (c) => c.contractId === contractId,
            );

            void fulfillVipContractRpc(contractId).then((res) => {
              if (!res.ok) {
                showToast(res.error ?? "Need items in pouch for VIP contract.");

                return;
              }

              if (matched !== undefined) {
                const cIcon = backendItemToClientIcon(matched.itemId);

                if (cIcon !== null) {
                  commitPouch(
                    adjustPouchItem(
                      pouchEntriesRef.current,
                      cIcon,
                      -matched.qty,
                    ),
                  );
                }
              }

              if (
                res.liquidCoinsFc !== undefined &&
                Number.isFinite(res.liquidCoinsFc)
              ) {
                commitCoins(res.liquidCoinsFc);
              }

              if (res.vipContracts !== undefined) {
                setVipContracts(res.vipContracts);
              }

              triggerMediumHaptic();
              showToast(
                `VIP Contract Delivered! +${res.earnedFc ?? matched?.payoutFc ?? 0} FC`,
              );
            });
          }}
          onOpenMarketplace={() => {
            setWorkCounterTarget(null);

            const tradePost = buildings.find(
              (b) => b.spriteKey === "tradePost",
            );

            if (tradePost !== undefined) {
              setFocusedBuildingId(tradePost.id);
            }
          }}
          onClose={() => {
            setWorkCounterTarget(null);
          }}
        />
      )}

      {editingBuilding === null &&
        focusedVillager !== null &&
        chatVillagerIndex === null &&
        !townHallOpen &&
        !walletSettingsOpen &&
        !bankOpen &&
        activeRaidTown === null && (
          <VillagerFocusCard
            key={focusedVillager.id}
            villager={focusedVillager}
            currentLocationLabel={focusedLocationLabel}
            liveOverlay={focusedOverlay}
            creditSyncVersion={villagerWalletTick}
            socialSnapshot={socialSnapshot}
            religionSnapshot={religionSnapshot}
            inventoryItems={
              villagerInventories.get(focusedVillager.id) ??
              focusedVillager.inventory
            }
            onOpenChat={() => {
              if (focusedVillager.isAlive === false) {
                showToast(
                  `${focusedVillager.name} passed away and cannot chat.`,
                );

                return;
              }

              triggerLightHaptic();
              setTownHallOpen(false);
              setWalletSettingsOpen(false);
              setBankOpen(false);

              if (
                incomingNpcApproach !== null &&
                incomingNpcApproach.villagerIndex === focusedVillagerIndex
              ) {
                setChatInitialMessage(incomingNpcApproach.message);
                setChatInitialOffer(
                  resolveIncomingApproachOffer(incomingNpcApproach),
                );
                setIncomingNpcApproach(null);
              } else {
                setChatInitialMessage(undefined);
                setChatInitialOffer(undefined);
              }

              setChatVillagerIndex(focusedVillagerIndex);
            }}
            onOpenBank={() => {
              triggerLightHaptic();
              setFocusedVillagerIndex(null);
              setChatVillagerIndex(null);
              setTownHallOpen(false);
              setWalletSettingsOpen(false);
              setBankOpen(true);
            }}
            onSocialAction={(action, targetNpcId) => {
              const ownedCottage = buildings.find(
                (b) => b.spriteKey === "cottage" || b.spriteKey === "yetiLodge",
              );

              triggerLightHaptic();
              syncClientRef.current?.sendSocialActionStream(
                action,
                targetNpcId,
                ownedCottage?.id,
                action === "HAVE_OFFSPRING"
                  ? undefined
                  : focusedVillagerIndex !== null
                    ? activeVillagers[focusedVillagerIndex]?.name
                    : undefined,
              );
            }}
            onClose={() => {
              setFocusedVillagerIndex(null);
              setFocusedOverlay(undefined);
            }}
          />
        )}

      {chatVillagerIndex !== null &&
        activeVillagers[chatVillagerIndex] !== undefined && (
          <VillagerChatModal
            key={`${activeVillagers[chatVillagerIndex].id}-chat`}
            visible
            villager={activeVillagers[chatVillagerIndex]}
            backendNpcId={
              focusedOverlay?.backendNpcId ??
              townHallNpcIdByIndex.get(chatVillagerIndex) ??
              `${activeTownId}_npc_${chatVillagerIndex + 1}`
            }
            villagerPersonality={
              focusedOverlay?.persona?.role ===
              activeVillagers[chatVillagerIndex].role
                ? (focusedOverlay.persona?.backstory ??
                  activeVillagers[chatVillagerIndex].thought)
                : activeVillagers[chatVillagerIndex].thought
            }
            villagerCoins={chatVillagerCoins}
            villagerInventory={
              villagerInventories.get(activeVillagers[chatVillagerIndex].id) ??
              activeVillagers[chatVillagerIndex].inventory
            }
            playerCoins={coins}
            playerPouch={pouchEntries}
            initialNpcMessage={chatInitialMessage}
            initialNpcOffer={chatInitialOffer}
            isFriend={Boolean(
              socialSnapshot?.friendships?.some((f) => {
                const targetId =
                  focusedOverlay?.backendNpcId ??
                  activeVillagers[chatVillagerIndex].id;

                return (
                  (f.entityAId === "PLAYER" && f.entityBId === targetId) ||
                  (f.entityBId === "PLAYER" && f.entityAId === targetId)
                );
              }),
            )}
            onAddFriend={() => {
              const npcId =
                focusedOverlay?.backendNpcId ??
                syncClientRef.current?.getVillagerOverlay(chatVillagerIndex)
                  ?.backendNpcId ??
                activeVillagers[chatVillagerIndex].id;

              syncClientRef.current?.sendSocialActionStream(
                "MAKE_FRIEND",
                npcId,
                undefined,
                activeVillagers[chatVillagerIndex].name,
              );
              showToast(
                `You and ${activeVillagers[chatVillagerIndex].name} are now friends!`,
              );
            }}
            onApplyEconomicDelta={(delta) => {
              const target = activeVillagers[chatVillagerIndex];

              handleApplyChatEconomicDelta(
                chatVillagerIndex,
                target.id,
                target.inventory,
                delta,
                target.name,
              );
            }}
            onOpenBank={() => {
              setChatVillagerIndex(null);
              setChatInitialMessage(undefined);
              setChatInitialOffer(undefined);
              setFocusedVillagerIndex(null);
              setBankOpen(true);
            }}
            onClose={() => {
              setChatVillagerIndex(null);
              setChatInitialMessage(undefined);
              setChatInitialOffer(undefined);
            }}
          />
        )}

      {townHallOpen && (
        <TownHallModal
          key={townHallTab}
          visible
          playerName={playerName}
          season={season}
          seasonCycleNumber={seasonalClock.cycleNumber}
          residentialCount={residentialCount}
          economyBuildingCount={economyBuildingCount}
          populationCount={activeVillagers.length}
          populationCap={populationCap}
          coins={coins}
          pouchEntries={pouchEntries}
          governance={governance}
          lastElection={lastElection}
          villagers={activeVillagers}
          mayorContenders={mayorContenders}
          townChannelPosts={townChannelPosts}
          electionPoll={electionPoll}
          onElectionPollUpdate={setElectionPoll}
          initialTab={townHallTab}
          playerOutfit={playerOutfit}
          playerOccupation={playerOccupation}
          socialSnapshot={socialSnapshot}
          religionSnapshot={religionSnapshot}
          onSelectPlayerOutfit={(nextOutfit) => {
            setPlayerOutfit(savePlayerOutfit(nextOutfit));
          }}
          onRenamePlayer={(nextName) => {
            const clean = savePlayerName(nextName);

            setPlayerName(clean);
            setGovernance((prev) => {
              if (prev.officeHolder !== "PLAYER") {
                return prev;
              }

              const updated = { ...prev, officeHolderName: clean };

              saveTownGovernance(updated);

              return updated;
            });
            void renamePlayerAccountRpc(clean);
          }}
          onStartWorking={() => {
            handleOpenActiveWorkStation();
          }}
          onOpenBank={handleOpenBankFromHud}
          onOpenWalletSettings={handleOpenWalletSettingsFromHud}
          backendNpcIdByIndex={townHallNpcIdByIndex}
          onOpenAgentChat={(entry: FriendOrChatAgentEntry) => {
            const resolvedIdx =
              entry.villagerIndex !== null &&
              activeVillagers[entry.villagerIndex] !== undefined
                ? entry.villagerIndex
                : resolveVillagerIndexForAgent(
                    entry.npcId,
                    activeVillagers,
                    activeTownId,
                    entry.name,
                  );

            if (resolvedIdx === null) {
              showToast(`${entry.name} is currently away from town.`);

              return;
            }

            const targetVillager = activeVillagers[resolvedIdx];

            if (targetVillager.isAlive === false) {
              showToast(
                `${targetVillager.name} passed away and cannot chat.`,
              );

              return;
            }

            triggerLightHaptic();
            setFocusedOverlay(
              syncClientRef.current?.getVillagerOverlay(resolvedIdx),
            );
            setFocusedVillagerIndex(null);
            setTownHallOpen(false);
            setWalletSettingsOpen(false);
            setBankOpen(false);
            setChatInitialMessage(undefined);
            setChatInitialOffer(undefined);
            setChatVillagerIndex(resolvedIdx);
          }}
          liveConnected={liveConnected}
          activeTownId={activeTownId}
          lastSeq={lastSeq}
          outboxCount={outboxCount}
          onClose={() => {
            setTownHallOpen(false);
          }}
          onChangeTaxRate={handleChangeTaxRate}
          onChangeBuildingTaxRate={(nextPct: number) => {
            if (!requireServerConnection("change building tax")) {
              return;
            }

            triggerLightHaptic();
            setMunicipalFinance((prev) =>
              prev === null ? null : { ...prev, buildingTaxRatePct: nextPct },
            );
            void setBuildingTaxRateRpc(nextPct).then((res) => {
              if (res.summary !== undefined) {
                showToast(res.summary);
              }
            });
          }}
          travellerMetrics={travellerMetrics}
          onChangeRentTaxRate={(nextPct: number) => {
            if (!requireServerConnection("change rent tax")) {
              return;
            }

            triggerLightHaptic();
            setMunicipalFinance((prev) =>
              prev === null ? null : { ...prev, rentTaxRatePct: nextPct },
            );
            void setRentTaxRateRpc(nextPct).then((res) => {
              if (!res.ok && res.error !== undefined) {
                showToast(res.error);
              }
            });
          }}
          onChangeFoodTaxRate={(nextPct: number) => {
            if (!requireServerConnection("change food tax")) {
              return;
            }

            triggerLightHaptic();
            setMunicipalFinance((prev) =>
              prev === null ? null : { ...prev, foodTaxRatePct: nextPct },
            );
            void setFoodTaxRateRpc(nextPct).then((res) => {
              if (!res.ok && res.error !== undefined) {
                showToast(res.error);
              }
            });
          }}
          onChangeBankInterestRate={(nextAprPct: number) => {
            if (!requireServerConnection("change bank interest rate")) {
              return;
            }

            triggerLightHaptic();
            setMunicipalFinance((prev) =>
              prev === null
                ? null
                : { ...prev, bankInterestRatePct: nextAprPct },
            );
            void setBankInterestRateRpc(nextAprPct).then((res) => {
              if (!res.ok && res.error !== undefined) {
                showToast(res.error);
              }
            });
          }}
          municipalFinance={municipalFinance}
          buildings={buildings}
          onTownFinanceUpdated={(finance) => {
            syncFinanceFromRpc(finance.treasuryFc, finance);
          }}
          serverBusinesses={serverBusinesses}
          onSetItemSubsidy={(itemId: BackendPricingItemId, subsidyPct: number) => {
            triggerLightHaptic();
            syncClientRef.current?.sendSetItemSubsidy(itemId, subsidyPct);
          }}
          onRunElection={handleRunElection}
          onDonateRelief={handleDonateRelief}
          onTrainUnit={handleTrainUnit}
          onLaunchRaid={handleLaunchRaid}
          onSwitchVisitedTown={handleSwitchVisitedTown}
          onEscrowListed={(itemId, qty) => {
            commitPouch(adjustPouchItem(pouchEntries, itemId, -qty));
            triggerMediumHaptic();
            showToast(`Listed ${qty}× to Inter-Town Trade (1d TTL)!`);
          }}
          onEscrowCoinsLocked={(totalCoinsFc) => {
            commitCoins(Math.max(0, coins - totalCoinsFc));
            triggerMediumHaptic();
            showToast(`Escrowed ${totalCoinsFc} FC for Inter-Town request (1d TTL)!`);
          }}
          onEscrowCancelledRefund={(itemId, qty, refundedCoinsFc = 0) => {
            if (qty > 0) {
              commitPouch(adjustPouchItem(pouchEntries, itemId, qty));
            }

            if (refundedCoinsFc > 0) {
              commitCoins(coins + refundedCoinsFc);
            }

            triggerLightHaptic();
            showToast(
              refundedCoinsFc > 0
                ? `Inter-Town request cancelled — refunded +${refundedCoinsFc} FC`
                : `Inter-Town listing cancelled — refunded +${qty}× to Pouch`
            );
          }}
          onEscrowFulfilled={({ side, itemId, qty, coinsDeltaFc }) => {
            commitCoins(Math.max(0, coins + coinsDeltaFc));
            commitPouch(
              adjustPouchItem(
                pouchEntries,
                itemId,
                side === "BUY_REQUEST" ? -qty : qty
              )
            );
            triggerMediumHaptic();
            showToast(
              side === "BUY_REQUEST"
                ? `Supplied ${qty}× to Inter-Town request (+${coinsDeltaFc} FC)!`
                : `Bought +${qty}× from Inter-Town Market!`
            );
          }}
        />
      )}

      {activeRaidTown !== null && (
        <RivalRaidScreen
          key={activeRaidTown.id}
          town={activeRaidTown}
          warband={governance.warband}
          officeHolder={governance.officeHolder}
          armyUpgrades={municipalFinance?.armyUpgrades}
          onFinishRaid={handleFinishRaid}
          onRetreat={() => {
            setActiveRaidTown(null);
            showToast("Warband retreated to Frostpeak Valley");
          }}
        />
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  root: {
    flex: 1,
  },
  winterBg: {
    backgroundColor: "#EBF4FF",
  },
  summerBg: {
    backgroundColor: "#76A63E",
  },
  toastWrap: {
    position: "absolute",
    top: 46,
    left: 16,
    right: 16,
    alignItems: "center",
  },
  toastPill: {
    backgroundColor: WOOD_THEME.toastBg,
    borderWidth: 2.5,
    borderColor: WOOD_THEME.toastBorder,
    borderRadius: 999,
    paddingHorizontal: 16,
    paddingVertical: 8,
    shadowColor: "#2E1A0B",
    shadowOpacity: 0.28,
    shadowRadius: 8,
    shadowOffset: { width: 0, height: 4 },
    elevation: 6,
  },
  toastText: {
    color: WOOD_THEME.inkPrimary,
    fontSize: 12.5,
    fontWeight: "800",
  },
  visitingBannerWrap: {
    position: "absolute",
    top: 98,
    left: 14,
  },
  topHudBar: {
    position: "absolute",
    top: 48,
    left: 12,
    right: 12,
    flexDirection: "row",
    alignItems: "flex-start",
    justifyContent: "space-between",
  },
  topHudLeft: {
    flexDirection: "row",
    alignItems: "center",
    gap: 8,
  },
  topHudAvatarBtn: {
    width: 54,
    height: 54,
    borderRadius: 15,
    backgroundColor: WOOD_THEME.sheetBg,
    borderWidth: 2.5,
    borderColor: WOOD_THEME.sheetBorder,
    alignItems: "center",
    justifyContent: "center",
    shadowColor: "#2E1A0B",
    shadowOpacity: 0.3,
    shadowRadius: 7,
    shadowOffset: { width: 0, height: 4 },
    elevation: 6,
  },
  topHudAvatarClip: {
    width: 48,
    height: 48,
    borderRadius: 11,
    overflow: "hidden",
    alignItems: "center",
    justifyContent: "center",
    backgroundColor: "#E8F1FD",
  },
  topHudCrownBadge: {
    position: "absolute",
    top: -8,
    left: -7,
    width: 24,
    height: 24,
    borderRadius: 12,
    backgroundColor: WOOD_THEME.dockBg,
    borderWidth: 1.5,
    borderColor: "#F59E0B",
    alignItems: "center",
    justifyContent: "center",
  },
  topHudRightRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: 6,
  },
  topHudCoinPill: {
    flexDirection: "row",
    alignItems: "center",
    gap: 5,
    minHeight: 30,
    backgroundColor: WOOD_THEME.sheetBg,
    borderWidth: 2,
    borderColor: WOOD_THEME.sheetBorder,
    borderRadius: 999,
    paddingHorizontal: 10,
    paddingVertical: 3,
    shadowColor: "#2E1A0B",
    shadowOpacity: 0.24,
    shadowRadius: 5,
    shadowOffset: { width: 0, height: 2 },
    elevation: 4,
  },
  topHudRightStack: {
    alignItems: "flex-end",
    gap: 5,
  },
  topHudPlaque: {
    flexDirection: "row",
    alignItems: "center",
    gap: 5,
    minHeight: 34,
    backgroundColor: WOOD_THEME.sheetBg,
    borderWidth: 2,
    borderColor: WOOD_THEME.sheetBorder,
    borderRadius: 999,
    paddingHorizontal: 10,
    paddingVertical: 4,
    shadowColor: "#2E1A0B",
    shadowOpacity: 0.24,
    shadowRadius: 6,
    shadowOffset: { width: 0, height: 3 },
    elevation: 5,
  },
  topHudCoinValue: {
    color: WOOD_THEME.inkPrimary,
    fontSize: 14.5,
    fontWeight: "900",
    fontVariant: ["tabular-nums"],
  },
  topHudUnitText: {
    color: WOOD_THEME.inkSecondary,
    fontSize: 11,
    fontWeight: "800",
  },
  topHudDateText: {
    color: WOOD_THEME.inkPrimary,
    fontSize: 12.5,
    fontWeight: "800",
    fontVariant: ["tabular-nums"],
  },
  weddingBannerWrap: {
    position: "absolute",
    top: 96,
    left: 14,
    right: 14,
    alignItems: "center",
  },
  weddingBannerStacked: {
    top: 168,
  },
  wantedBannerWrap: {
    position: "absolute",
    top: 96,
    left: 14,
    right: 14,
    alignItems: "center",
  },
  wantedBanner: {
    width: "100%",
    maxWidth: 430,
    flexDirection: "row",
    alignItems: "center",
    gap: 9,
    backgroundColor: WOOD_THEME.sheetBg,
    borderWidth: 2.5,
    borderColor: "#9A3412",
    borderRadius: 16,
    paddingHorizontal: 11,
    paddingVertical: 9,
    shadowColor: "#2E1A0B",
    shadowOpacity: 0.28,
    shadowRadius: 8,
    shadowOffset: { width: 0, height: 4 },
    elevation: 8,
  },
  wantedPortraitBox: {
    width: 46,
    height: 48,
    borderRadius: 11,
    backgroundColor: WOOD_THEME.cardMutedBg,
    borderWidth: 1.5,
    borderColor: "#B45309",
    alignItems: "center",
    justifyContent: "flex-start",
    overflow: "hidden",
  },
  wantedPosterStamp: {
    position: "absolute",
    bottom: 0,
    left: 0,
    right: 0,
    backgroundColor: "#991B1B",
    paddingVertical: 1,
    alignItems: "center",
  },
  wantedPosterStampText: {
    color: "#FEF3C7",
    fontSize: 8,
    fontWeight: "900",
    letterSpacing: 0.6,
  },
  wantedTitle: {
    color: "#7C2D12",
    fontSize: 12.5,
    fontWeight: "900",
  },
  wantedSub: {
    color: WOOD_THEME.inkSecondary,
    fontSize: 11,
    fontWeight: "700",
  },
  wantedTrackBtn: {
    backgroundColor: "#B45309",
    borderRadius: 999,
    paddingHorizontal: 11,
    paddingVertical: 7,
  },
  weddingCouplePortraits: {
    flexDirection: "row",
    alignItems: "center",
    gap: 2,
    backgroundColor: WOOD_THEME.cardMutedBg,
    borderRadius: 12,
    borderWidth: 1,
    borderColor: WOOD_THEME.cardBorder,
    paddingHorizontal: 4,
    paddingVertical: 2,
  },
  bannerDismissBtn: {
    width: 24,
    height: 24,
    borderRadius: 12,
    backgroundColor: WOOD_THEME.cardMutedBg,
    alignItems: "center",
    justifyContent: "center",
  },
  bannerDismissText: {
    color: WOOD_THEME.inkHeading,
    fontSize: 14,
    fontWeight: "900",
    lineHeight: 16,
  },
  weddingBanner: {
    width: "100%",
    maxWidth: 420,
    flexDirection: "row",
    alignItems: "center",
    gap: 10,
    backgroundColor: "#FFF7ED",
    borderWidth: 2,
    borderColor: "#D97706",
    borderRadius: 16,
    paddingHorizontal: 12,
    paddingVertical: 10,
    shadowColor: "#78350F",
    shadowOpacity: 0.24,
    shadowRadius: 8,
    shadowOffset: { width: 0, height: 4 },
    elevation: 7,
  },
  weddingTextCol: {
    flex: 1,
    gap: 2,
  },
  weddingTitle: {
    color: "#7C2D12",
    fontSize: 13.5,
    fontWeight: "900",
  },
  weddingSub: {
    color: "#9A3412",
    fontSize: 11.5,
    fontWeight: "700",
  },
  weddingCtaBtn: {
    backgroundColor: "#D97706",
    borderRadius: 999,
    paddingHorizontal: 12,
    paddingVertical: 7,
  },
  weddingCtaText: {
    color: "#FFFFFF",
    fontSize: 11.5,
    fontWeight: "800",
  },
  scoutTopBannerWrap: {
    position: "absolute",
    left: 16,
    right: 16,
    alignItems: "center",
    zIndex: 30,
  },
  scoutTownPlaque: {
    maxWidth: "88%",
    backgroundColor: WOOD_THEME.sheetBg,
    borderWidth: 2.5,
    borderColor: WOOD_THEME.sheetBorder,
    borderRadius: 999,
    paddingHorizontal: 20,
    paddingVertical: 9,
    boxShadow: "0 4px 12px rgba(46, 26, 11, 0.24)",
  },
  scoutTownPlaqueText: {
    color: WOOD_THEME.inkHeading,
    fontSize: 14,
    fontWeight: "900",
    letterSpacing: 0.2,
  },
  scoutBottomDock: {
    position: "absolute",
    left: 14,
    right: 14,
    flexDirection: "row",
    alignItems: "flex-end",
    justifyContent: "space-between",
    zIndex: 32,
  },
  scoutReturnCard: {
    flexDirection: "row",
    alignItems: "center",
    gap: 10,
    minHeight: 64,
    padding: 8,
    paddingRight: 16,
    borderRadius: 22,
    borderCurve: "continuous",
    backgroundColor: WOOD_THEME.sheetBg,
    borderWidth: 2.5,
    borderColor: WOOD_THEME.sheetBorder,
    boxShadow: "0 6px 16px rgba(28, 16, 8, 0.28)",
  },
  scoutReturnMedallion: {
    width: 48,
    height: 48,
    borderRadius: 14,
    borderCurve: "continuous",
    backgroundColor: WOOD_THEME.cardBg,
    borderWidth: 1,
    borderColor: WOOD_THEME.imageOutline,
    alignItems: "center",
    justifyContent: "center",
  },
  scoutReturnLabel: {
    color: WOOD_THEME.inkHeading,
    fontSize: 14,
    fontWeight: "900",
  },
  scoutAttackCard: {
    flexDirection: "row",
    alignItems: "center",
    gap: 10,
    minHeight: 64,
    padding: 8,
    paddingLeft: 16,
    borderRadius: 22,
    borderCurve: "continuous",
    backgroundColor: WOOD_THEME.ctaDangerBg,
    borderWidth: 2.5,
    borderColor: WOOD_THEME.ctaGoldBg,
    boxShadow: "0 6px 16px rgba(28, 16, 8, 0.36)",
  },
  scoutAttackMedallion: {
    width: 48,
    height: 48,
    borderRadius: 14,
    borderCurve: "continuous",
    backgroundColor: WOOD_THEME.dockBg,
    borderWidth: 1,
    borderColor: WOOD_THEME.imageOutline,
    alignItems: "center",
    justifyContent: "center",
  },
  scoutAttackLabel: {
    color: WOOD_THEME.inkOnDark,
    fontSize: 15,
    fontWeight: "900",
    letterSpacing: 0.2,
  },
  scoutActionArt: {
    width: 42,
    height: 42,
  },
  scoutActionPressed: {
    transform: [{ scale: 0.96 }],
  },
  attackTownPillText: {
    color: WOOD_THEME.inkOnDark,
    fontSize: 11.5,
    fontWeight: "800",
  },
  scoutBackdrop: {
    position: "absolute",
    top: 0,
    right: 0,
    bottom: 0,
    left: 0,
    zIndex: 45,
    backgroundColor: "rgba(18, 12, 6, 0.56)",
    justifyContent: "center",
    paddingHorizontal: 18,
  },
  scoutSheet: {
    backgroundColor: WOOD_THEME.sheetBg,
    borderWidth: 2.5,
    borderColor: WOOD_THEME.sheetBorder,
    borderRadius: 20,
    padding: 14,
    gap: 10,
    shadowColor: "#2E1A0B",
    shadowOpacity: 0.3,
    shadowRadius: 12,
    shadowOffset: { width: 0, height: 6 },
    elevation: 10,
  },
  scoutHeader: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    gap: 10,
  },
  scoutHeaderLeft: {
    flex: 1,
    flexDirection: "row",
    alignItems: "center",
    gap: 10,
  },
  scoutHeaderText: {
    flex: 1,
    gap: 1,
  },
  scoutEyebrow: {
    color: WOOD_THEME.inkMuted,
    fontSize: 10,
    fontWeight: "800",
    letterSpacing: 0.6,
  },
  scoutTitle: {
    color: WOOD_THEME.inkHeading,
    fontSize: 16,
    fontWeight: "900",
  },
  scoutSub: {
    color: WOOD_THEME.inkSecondary,
    fontSize: 11.5,
    fontWeight: "700",
  },
  scoutCloseBtn: {
    width: 30,
    height: 30,
    borderRadius: 15,
    backgroundColor: WOOD_THEME.closeBg,
    alignItems: "center",
    justifyContent: "center",
  },
  scoutCloseText: {
    color: "#FFFFFF",
    fontWeight: "800",
  },
  scoutInfoCard: {
    backgroundColor: WOOD_THEME.cardBg,
    borderRadius: 14,
    borderWidth: 1,
    borderColor: WOOD_THEME.cardBorder,
    padding: 11,
    gap: 7,
  },
  scoutStatRow: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    gap: 8,
  },
  scoutStatLabel: {
    color: WOOD_THEME.inkMuted,
    fontSize: 10.5,
    fontWeight: "800",
  },
  scoutStatValue: {
    color: WOOD_THEME.inkPrimary,
    fontSize: 12,
    fontWeight: "800",
  },
  scoutAttackBtn: {
    backgroundColor: "#B91C1C",
    borderWidth: 1.5,
    borderColor: "#FCA5A5",
    borderRadius: 12,
    paddingVertical: 11,
    alignItems: "center",
  },
  miningReadyChip: {
    backgroundColor: "#FDE68A",
    borderColor: "#D97706",
  },
  deathBannerWrap: {
    position: "absolute",
    top: 56,
    left: 14,
    right: 14,
    alignItems: "center",
    zIndex: 25,
  },
  deathBanner: {
    width: "100%",
    maxWidth: 430,
    flexDirection: "row",
    alignItems: "center",
    gap: 10,
    backgroundColor: WOOD_THEME.sheetBg,
    borderWidth: 2,
    borderColor: WOOD_THEME.sheetBorder,
    borderRadius: 14,
    paddingHorizontal: 12,
    paddingVertical: 10,
    shadowColor: "#2E1A0B",
    shadowOpacity: 0.26,
    shadowRadius: 8,
    shadowOffset: { width: 0, height: 4 },
    elevation: 8,
  },
  deathBannerTitle: {
    color: WOOD_THEME.inkHeading,
    fontSize: 13,
    fontWeight: "900",
  },
  deathBannerSub: {
    color: WOOD_THEME.inkSecondary,
    fontSize: 11.5,
    fontWeight: "600",
  },
  deathBannerCloseBtn: {
    backgroundColor: WOOD_THEME.ctaWoodBg,
    borderRadius: 10,
    paddingHorizontal: 11,
    paddingVertical: 6,
  },
  deathBannerCloseText: {
    color: "#FFFFFF",
    fontSize: 12,
    fontWeight: "900",
  },
  shiftBannerWrap: {
    position: "absolute",
    top: 108,
    left: 14,
    right: 14,
    alignItems: "center",
    zIndex: 24,
  },
  shiftBannerStacked: {
    top: 174,
  },
  shiftBanner: {
    width: "100%",
    maxWidth: 430,
    flexDirection: "row",
    alignItems: "center",
    gap: 8,
    backgroundColor: WOOD_THEME.sheetBg,
    borderWidth: 2,
    borderColor: WOOD_THEME.sheetInnerBorder,
    borderRadius: 14,
    paddingHorizontal: 10,
    paddingVertical: 8,
    shadowColor: "#2E1A0B",
    shadowOpacity: 0.24,
    shadowRadius: 7,
    shadowOffset: { width: 0, height: 3 },
    elevation: 6,
  },
  depositReminderBanner: {
    width: "100%",
    maxWidth: 430,
    flexDirection: "row",
    alignItems: "center",
    gap: 8,
    backgroundColor: WOOD_THEME.badgeGoldBg,
    borderWidth: 2,
    borderColor: WOOD_THEME.ctaGoldBorder,
    borderRadius: 14,
    paddingHorizontal: 10,
    paddingVertical: 8,
    shadowColor: "#2E1A0B",
    shadowOpacity: 0.24,
    shadowRadius: 7,
    shadowOffset: { width: 0, height: 3 },
    elevation: 6,
  },
  shiftIconBadge: {
    width: 36,
    height: 36,
    borderRadius: 10,
    backgroundColor: WOOD_THEME.cardBg,
    borderWidth: 1,
    borderColor: WOOD_THEME.cardBorder,
    alignItems: "center",
    justifyContent: "center",
  },
  shiftBannerTitle: {
    color: WOOD_THEME.inkPrimary,
    fontSize: 11.5,
    fontWeight: "800",
    lineHeight: 15,
  },
  shiftCtaBtn: {
    minHeight: 44,
    borderRadius: 10,
    backgroundColor: WOOD_THEME.ctaGoldBg,
    borderWidth: 1,
    borderColor: WOOD_THEME.ctaGoldBorder,
    paddingHorizontal: 10,
    alignItems: "center",
    justifyContent: "center",
  },
  shiftCtaText: {
    color: WOOD_THEME.inkPrimary,
    fontSize: 11,
    fontWeight: "900",
  },
  depositCtaBtn: {
    minHeight: 44,
    borderRadius: 10,
    backgroundColor: WOOD_THEME.ctaGreenBg,
    paddingHorizontal: 11,
    alignItems: "center",
    justifyContent: "center",
  },
  depositCtaText: {
    color: "#FFFFFF",
    fontSize: 11,
    fontWeight: "900",
  },
  shiftDismissBtn: {
    minWidth: 44,
    minHeight: 44,
    borderRadius: 8,
    alignItems: "center",
    justifyContent: "center",
  },
  raidLockdownWrap: {
    position: "absolute",
    top: 66,
    left: 16,
    right: 16,
    zIndex: 42,
    alignItems: "center",
  },
  raidLockdownCard: {
    width: "100%",
    maxWidth: 460,
    backgroundColor: WOOD_THEME.ctaDangerBg,
    borderWidth: 2,
    borderColor: WOOD_THEME.ctaGoldBg,
    borderRadius: 14,
    paddingHorizontal: 14,
    paddingVertical: 10,
    gap: 3,
  },
  raidLockdownTitle: {
    color: WOOD_THEME.inkOnDark,
    fontSize: 12,
    fontWeight: "900",
    letterSpacing: 0.5,
  },
  raidLockdownBody: {
    color: WOOD_THEME.inkOnDark,
    fontSize: 11,
    fontWeight: "600",
    lineHeight: 15,
  },
});
