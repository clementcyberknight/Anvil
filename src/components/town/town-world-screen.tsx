import * as Haptics from "expo-haptics";
import { useEffect, useMemo, useRef, useState } from "react";
import { Pressable, StyleSheet, Text, View } from "react-native";

import { BuildingEditBar } from "@/components/town/building-edit-bar";
import { BuildingFocusCard } from "@/components/town/building-focus-card";
import { type HeldTool, HeroPouchHud } from "@/components/town/hero-pouch-hud";
import { IncomingNpcBanner } from "@/components/town/incoming-npc-banner";
import { RivalRaidScreen } from "@/components/town/rival-raid-screen";
import {
    TownHallModal,
    type TownHallTab,
} from "@/components/town/town-hall-modal";
import {
    type NodeCooldownEntry,
    TownMapCanvas,
} from "@/components/town/town-map-canvas";
import { ValleyBankModal } from "@/components/town/valley-bank-modal";
import {
    type ChatEconomicDelta,
    VillagerChatModal,
} from "@/components/town/villager-chat-modal";
import { VillagerFocusCard } from "@/components/town/villager-focus-card";
import { WalletSettingsModal } from "@/components/town/wallet-settings-modal";
import { WOOD_THEME } from "@/components/town/wood-theme";
import {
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
    adjustPouchItem,
    applyCraftRecipe,
    applyServerEconomySnapshotPrices,
    CRAFT_RECIPES,
    CROP_DEFINITIONS,
    getCropGrowthProgress,
    getEconomyItem,
    getPouchQty,
    getServerSyncedItemPrice,
    type PouchEntry,
    VALLEY_WORLD_NODES,
    type ValleyPlantedCrop,
} from "@/game/economy-engine";
import type { GameIconKey } from "@/game/icon-atlas";
import type {
    RaidOutcomeSummary,
    RivalTownBlueprint,
} from "@/game/raid-engine";
import {
    computeSeasonalClockState,
    deleteValleyCrop,
    deleteValleyCropAtTile,
    deleteValleyTile,
    deleteValleyTree,
    loadFounderCoins,
    loadOrInitSeasonEpochMs,
    loadPouchEntries,
    loadTownGovernance,
    loadValleyBuildings,
    loadValleyCrops,
    loadValleyTiles,
    loadValleyTrees,
    saveFounderCoins,
    savePouchEntries,
    saveTownGovernance,
    type StoredValleyTile,
    upsertValleyBuilding,
    upsertValleyCrop,
    upsertValleyTile,
    upsertValleyTree,
    WINTER_SOIL_REFREEZE_MS,
} from "@/game/town-db";
import {
    announceNewBuildingJobOpenings,
    loadNpcRoleOverride,
    loadPlayerOccupation,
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
    resolveVillagerForOfficeHolder,
    runTownElection,
    type TownGovernanceState,
    type WarbandSlot,
    type WinterPolicy,
} from "@/game/town-governance";
import {
    buildResidentialTownVillagers,
    type ServerPolylineWaypoint,
    type StreetNodeId,
    TOWN_STREET_NODES,
    TOWN_VILLAGERS,
    type VillagerInventoryItem,
} from "@/game/town-villagers";
import {
    canPlaceBuildingOnBlock,
    computeNextValleyTreeWakeupMs,
    computeTownPopulationCap,
    countResidentialBuildings,
    findOpenResidentialBlock,
    getBuildingDoorTile,
    getBuildingTileBounds,
    getTreeGrowthProgress,
    isLakeTile,
    isTileBlockedForLandEdit,
    RESIDENTIAL_COTTAGE_COST_FC,
    RESIDENTS_PER_RESIDENTIAL_BUILDING,
    STARTER_RESIDENTIAL_BUILDINGS,
    type StoredValleyBuilding,
    type TownBuildingSpriteKey,
    VALLEY_BUILDING_LABELS,
    VALLEY_TREE_GROW_MS,
    type ValleyPlantedTree,
} from "@/game/valley-zones";
import {
    VILLAGER_ROLE_LABEL,
    type VillagerRoleKey,
} from "@/game/villager-atlas";
import {
    AnvilMultiplexedSyncClient,
    backendItemToClientIcon,
    clientIconToBackendItem,
    type IncomingNpcApproachPayload,
    type LiveVillagerOverlay,
    loadLastTownSeq,
    loadOutboxQueue,
    loadStoredAccountMeta,
    type MayorContenderPayload,
    type NpcConstructionSummary,
    type TownSocialSnapshotPayload,
    type WeddingAnnouncedPayload,
} from "@/lib/anvil-live-sync";
import { ensureLocalSuiWallet } from "@/lib/sui-wallet";

function mapConstructionSpriteKey(
  rawKey: string,
): TownBuildingSpriteKey {
  switch (rawKey) {
    case "bakery":
      return "bakery";
    case "blacksmith":
      return "blacksmith";
    case "tradePost":
      return "tradePost";
    case "sawmill":
      return "sawmill";
    default:
      return "cottage";
  }
}

function formatInGameDateLabel(
  season: "WINTER" | "SUMMER",
  cycleNumber: number,
  remainingMs: number,
): string {
  const seasonDurationMs = 72 * 3600 * 1000;

  const elapsedRatio =
    1 - Math.max(0, Math.min(1, remainingMs / seasonDurationMs));

  const year = Math.max(1, Math.floor((cycleNumber - 1) / 2) + 1);
  const dayOfSeason = Math.max(1, Math.min(30, Math.floor(elapsedRatio * 30) + 1));
  const icon = season === "WINTER" ? "❄️" : "☀️";

  return `${icon} Yr ${year} · Day ${dayOfSeason}`;
}

const CROP_STAGE_THRESHOLDS: readonly number[] = [0.18, 0.55, 1];
const MAX_WILDERNESS_TREES = 24;
const WILDERNESS_MIN_BUILDING_DIST_TILES = 6;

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

  for (let attempt = 0; attempt < 28; attempt += 1) {
    const angle = Math.random() * Math.PI * 2;
    const radius = 12 + Math.random() * 18;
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

    const startAt = b.constructionStartedAtMs ?? doneAt - 45_000;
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

export function TownWorldScreen() {
  const [seasonEpochMs, setSeasonEpochMs] = useState<number>(() =>
    loadOrInitSeasonEpochMs(),
  );

  const [coins, setCoins] = useState<number>(() => loadFounderCoins());

  const [pouchEntries, setPouchEntries] = useState<PouchEntry[]>(() =>
    loadPouchEntries(),
  );

  const [governance, setGovernance] = useState<TownGovernanceState>(() =>
    loadTownGovernance(),
  );

  const [buildings, setBuildings] = useState<StoredValleyBuilding[]>(() =>
    loadValleyBuildings(),
  );

  const [editingBuilding, setEditingBuilding] =
    useState<StoredValleyBuilding | null>(null);

  const [pendingBuildCostFc, setPendingBuildCostFc] = useState<number>(
    RESIDENTIAL_COTTAGE_COST_FC,
  );

  const [playerOccupation, setPlayerOccupation] = useState<VillagerRoleKey>(
    () => loadPlayerOccupation(),
  );

  const [laborMarketTick, setLaborMarketTick] = useState<number>(0);

  const [valleyTiles, setValleyTiles] = useState<StoredValleyTile[]>(() =>
    loadValleyTiles(buildings),
  );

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

  const [walletSettingsOpen, setWalletSettingsOpen] = useState<boolean>(false);
  const [bankOpen, setBankOpen] = useState<boolean>(false);

  const [chatVillagerIndex, setChatVillagerIndex] = useState<number | null>(
    null,
  );

  const [chatInitialMessage, setChatInitialMessage] = useState<
    string | undefined
  >(undefined);

  const [incomingNpcApproach, setIncomingNpcApproach] =
    useState<IncomingNpcApproachPayload | null>(null);

  const [socialSnapshot, setSocialSnapshot] =
    useState<TownSocialSnapshotPayload | null>(null);

  const [activeWedding, setActiveWedding] =
    useState<WeddingAnnouncedPayload | null>(null);

  const [villagerInventories, setVillagerInventories] = useState<
    ReadonlyMap<string, readonly VillagerInventoryItem[]>
  >(() => new Map());

  const [villagerWalletTick, setVillagerWalletTick] = useState<number>(0);
  const [remoteBankError, setRemoteBankError] = useState<string | null>(null);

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
  const cmdSeqRef = useRef<number>(0);
  const lastSyncedBuildingSigRef = useRef<string>("");
  const lastSyncedTilesRef = useRef<Map<string, string>>(new Map());

  const seasonalClock = computeSeasonalClockState(seasonEpochMs, nowMs);
  const season = seasonalClock.season;

  const residentialCount = countResidentialBuildings(buildings);
  const economyBuildingCount = countEconomyBuildings(buildings);

  const populationCap = computeTownPopulationCap(
    buildings,
    TOWN_VILLAGERS.length,
  );

  const activeVillagers = useMemo(() => {
    void laborMarketTick;

    return buildResidentialTownVillagers(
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
  }, [
    residentialCount,
    economyBuildingCount,
    governance.officeHolder,
    governance.warband,
    laborMarketTick,
  ]);

  const activeVillagersRef = useRef(activeVillagers);
  const focusedVillagerIndexRef = useRef<number | null>(focusedVillagerIndex);
  const bankOpenRef = useRef<boolean>(bankOpen);
  const governanceRef = useRef<TownGovernanceState>(governance);
  const buildingsRef = useRef<readonly StoredValleyBuilding[]>(buildings);
  const valleyTilesRef = useRef<readonly StoredValleyTile[]>(valleyTiles);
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
    plantedTrees,
    economyBuildingCount,
    pouchEntries,
    coins,
  ]);

  const showToast = (msg: string): void => {
    setToastMessage(msg);

    if (toastTimerRef.current !== null) {
      clearTimeout(toastTimerRef.current);
    }

    toastTimerRef.current = setTimeout(() => {
      setToastMessage(null);
      toastTimerRef.current = null;
    }, 2400);
  };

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
      onSaleSettled: (itemName, qty, netCoinsEarnedFc, buyerName) => {
        setCoins((prev) => {
          const updated = prev + netCoinsEarnedFc;

          saveFounderCoins(updated);

          return updated;
        });
        triggerMediumHaptic();
        showToast(
          `💰 ${buyerName} bought ${qty}× ${itemName} (+${netCoinsEarnedFc} FC)!`,
        );
      },
      onTownTreasurySync: (treasuryFc, taxRatePct) => {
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
        if (header.mayorContenders.length > 0) {
          setMayorContenders(header.mayorContenders);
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
          const nextHolder = payload.officeHolder;
          const nextCycle = payload.lastElectionCycle;

          setGovernance((prev) => {
            if (
              prev.officeHolder === nextHolder &&
              (nextCycle === undefined || prev.lastElectionCycle === nextCycle)
            ) {
              return prev;
            }

            const updated: TownGovernanceState = {
              ...prev,
              officeHolder: nextHolder,
              lastElectionCycle: nextCycle ?? prev.lastElectionCycle,
            };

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

        if (bankOpenRef.current || focusedVillagerIndexRef.current !== null) {
          setVillagerWalletTick((t) => t + 1);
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
      onGovernanceUpdated: (officeHolder, lastElectionCycle) => {
        setGovernance((prev) => {
          const updated: TownGovernanceState = {
            ...prev,
            officeHolder,
            lastElectionCycle: lastElectionCycle ?? prev.lastElectionCycle,
          };

          saveTownGovernance(updated);

          return updated;
        });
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
        showToast(event.message);
        triggerLightHaptic();
      },
      onWeddingAnnounced: (wedding) => {
        setActiveWedding(wedding);
        triggerMediumHaptic();
        showToast(
          `💍 ${wedding.partnerAName} & ${wedding.partnerBName} are getting married at the Town Well!`,
        );

        const bridge = liveIntentBridgeRef.current;

        if (bridge !== null) {
          const guestCount = Math.min(8, activeVillagersRef.current.length);

          for (let i = 0; i < guestCount; i += 1) {
            bridge(i, "civic_plaza", false, 5200);
          }
        }
      },
      onNpcConstructionStarted: (construction: NpcConstructionSummary) => {
        const spriteKey = mapConstructionSpriteKey(construction.spriteKey);
        const drawWidth = spriteKey === "cottage" ? 104 : 118;

        const nextBld: StoredValleyBuilding = {
          id: construction.id,
          spriteKey,
          blockX: construction.blockX,
          blockY: construction.blockY,
          drawWidth,
          facing: 0,
          constructionStartedAtMs: construction.startedAtMs,
          constructionCompletedAtMs: construction.completeAtMs,
        };

        setBuildings((prev) => {
          for (let i = 0; i < prev.length; i += 1) {
            if (prev[i].id === nextBld.id) {
              return prev;
            }
          }

          upsertValleyBuilding(nextBld);

          return [...prev, nextBld];
        });

        triggerLightHaptic();
        showToast(
          `🏗️ ${construction.builderName} started building ${construction.label}!`,
        );
      },
      onTownSocialSync: (snapshot) => {
        setSocialSnapshot(snapshot);

        if (snapshot.constructions.length > 0) {
          setBuildings((prev) => {
            const existingIds = new Set<string>();

            for (let i = 0; i < prev.length; i += 1) {
              existingIds.add(prev[i].id);
            }

            const additions: StoredValleyBuilding[] = [];

            for (let i = 0; i < snapshot.constructions.length; i += 1) {
              const c = snapshot.constructions[i];

              if (!existingIds.has(c.id)) {
                const spriteKey = mapConstructionSpriteKey(c.spriteKey);

                const created: StoredValleyBuilding = {
                  id: c.id,
                  spriteKey,
                  blockX: c.blockX,
                  blockY: c.blockY,
                  drawWidth: spriteKey === "cottage" ? 104 : 118,
                  facing: 0,
                  constructionStartedAtMs: c.startedAtMs,
                  constructionCompletedAtMs: c.completeAtMs,
                };

                upsertValleyBuilding(created);
                additions.push(created);
              }
            }

            return additions.length > 0 ? [...prev, ...additions] : prev;
          });
        }
      },
      onSeasonState: (state) => {
        if (Number.isFinite(state.seasonEpochMs) && state.seasonEpochMs > 0) {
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
  }, []);

  // Refresh the 72-hour seasonal countdown once per minute & run pure seasonal/6h payroll settlements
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
        // Server-authoritative 6h payroll settlement on Bun backend (prevents client treasury drift)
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
  }, [seasonEpochMs]);

  // Natural wilderness reforestation: saplings sprout automatically on free land away from buildings
  useEffect(() => {
    const interval = setInterval(() => {
      const currentTrees = plantedTreesRef.current;

      if (currentTrees.length >= MAX_WILDERNESS_TREES) {
        return;
      }

      const spot = findWildernessTreeSpawnTile(
        buildingsRef.current,
        valleyTilesRef.current,
        currentTrees,
      );

      if (spot === null) {
        return;
      }

      const now = Date.now();

      const wildTree: ValleyPlantedTree = {
        id: `wild_tree_${now}_${spot.tileX}_${spot.tileY}`,
        tileX: spot.tileX,
        tileY: spot.tileY,
        plantedAtMs: now,
        matureAtMs: now + VALLEY_TREE_GROW_MS,
      };

      upsertValleyTree(wildTree);
      setPlantedTrees((prev) =>
        prev.length >= MAX_WILDERNESS_TREES ? prev : [...prev, wildTree],
      );
    }, 45_000);

    return () => {
      clearInterval(interval);
    };
  }, []);

  // Sync dynamic Valley Bank loan APR / savings APY whenever town economy changes
  useEffect(() => {
    setDynamicBankRatesFromEconomy({
      season,
      treasuryFc: governance.townTreasuryFc,
      isSubsidized: governance.winterPolicy !== "AUSTERITY",
    });
  }, [season, governance.townTreasuryFc, governance.winterPolicy]);

  // Zero-polling exact wakeup timer for trees, crops, Winter soil refreeze & node respawns
  useEffect(() => {
    const nowSnapshot = Date.now();

    const nextWakeupMs = computeNextWorldWakeupMs(
      plantedTrees,
      plantedCrops,
      valleyTiles,
      nodeCooldowns,
      buildings,
      nowSnapshot,
    );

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
  }, [plantedTrees, plantedCrops, valleyTiles, nodeCooldowns, buildings, nowMs]);

  const commitCoins = (nextCoins: number): void => {
    const safe = Math.max(0, Math.round(nextCoins));

    saveFounderCoins(safe);
    setCoins(safe);
  };

  const commitPouch = (nextEntries: PouchEntry[]): void => {
    savePouchEntries(nextEntries);
    setPouchEntries(nextEntries);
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

    const nextPouch = applyCraftRecipe(pouchEntries, recipe);

    if (nextPouch === null) {
      showToast("Missing ingredients for craft");

      return;
    }

    commitPouch(nextPouch);
    triggerMediumHaptic();
    showToast(`Crafted +${recipe.outputQty} ${recipe.name}!`);
  };

  const handleSellItem = (itemId: GameIconKey): void => {
    if (!requireServerConnection("sell items")) {
      return;
    }

    const spec = getEconomyItem(itemId);

    if (spec === null || getPouchQty(pouchEntries, itemId) <= 0) {
      return;
    }

    const sellPriceFc =
      getServerSyncedItemPrice(itemId)?.sell ?? spec.npcSellPrice;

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

    const buyPriceFc =
      getServerSyncedItemPrice(seedItemId)?.buy ?? spec.npcBuyPrice;

    if (coins < buyPriceFc) {
      showToast("Not enough Frost Coins");

      return;
    }

    commitCoins(coins - buyPriceFc);
    recordPlayerSpending(buyPriceFc);
    commitPouch(adjustPouchItem(pouchEntries, seedItemId, 1));
    const backendSeedId = clientIconToBackendItem(seedItemId);

    if (backendSeedId !== null) {
      cmdSeqRef.current += 1;
      syncClientRef.current?.dispatchOptimisticCommand({
        cmdId: `buy_${seedItemId}_${Date.now()}_${cmdSeqRef.current}`,
        kind: "LOCAL_BUY",
        itemId: backendSeedId,
        qtyDelta: 1,
        coinsDelta: -buyPriceFc,
      });
    }

    triggerLightHaptic();
    showToast(`Bought +1 ${spec.name} (-${buyPriceFc} FC)`);
  };

  const handleOpenTownHall = (tab: TownHallTab = "POLICY"): void => {
    setFocusedVillagerIndex(null);
    setChatVillagerIndex(null);
    setWalletSettingsOpen(false);
    setBankOpen(false);
    setEditingBuilding(null);
    setTownHallTab(tab);
    setTownHallOpen(true);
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
    syncClientRef.current?.sendPlayerPositionStream(
      Math.round((tileX / 220) * 63),
      Math.round((tileY / 220) * 63),
    );

    if (editingBuilding !== null) {
      handleMoveEditingBuilding(blockX, blockY);

      return;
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
        triggerLightHaptic();
        setFocusedVillagerIndex(null);
        setFocusedOverlay(undefined);
        setFocusedBuildingId(b.id);

        return;
      }
    }

    if (focusedBuildingId !== null) {
      setFocusedBuildingId(null);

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
        commitPouch(
          adjustPouchItem(pouchEntries, def.harvestItemId, def.harvestQty),
        );
        setNowMs(currentNow);
        triggerMediumHaptic();
        showToast(`Harvested +${def.harvestQty} ${def.name}!`);
      } else {
        showToast(`Growing ${def.name} (${Math.round(progress * 100)}%)`);
      }

      return;
    }

    if (existingTree !== undefined) {
      const progress = getTreeGrowthProgress(existingTree, currentNow);

      if (progress >= 1) {
        deleteValleyTree(existingTree.id);
        setPlantedTrees((prev) => prev.filter((t) => t.id !== existingTree.id));
        commitPouch(adjustPouchItem(pouchEntries, "pineLog", 2));
        setNowMs(currentNow);
        triggerMediumHaptic();
        showToast("Chopped Pine Tree (+2 Pine Log)");
      }

      return;
    }

    // 3. Default HAND mode: never accidentally digs or alters empty snow/grass
    if (heldTool.kind === "HAND") {
      return;
    }

    if (isTileBlockedForLandEdit(tileX, tileY, buildings)) {
      showToast("Space is occupied by a building, lake, or plaza well");

      return;
    }

    // 4. HOE: till 1x1 Farm Soil (Winter soil refreezes back to snow after 90s!)
    if (heldTool.kind === "HOE") {
      const nextTile: StoredValleyTile = {
        tileX,
        tileY,
        kind: "FARM_SOIL",
        createdAtMs: currentNow,
        refreezeAtMs:
          season === "WINTER" ? currentNow + WINTER_SOIL_REFREEZE_MS : null,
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
      setNowMs(currentNow);
      triggerMediumHaptic();
      showToast(
        season === "WINTER"
          ? "Tilled Farm Soil (snow reclaims it in 90s!)"
          : "Tilled Farm Soil square",
      );

      return;
    }

    // 5. SHOVEL: lay permanent 1x1 Village Path (never refreezes in Winter!)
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
      triggerMediumHaptic();
      showToast("Laid Permanent Village Path (+35% citizen speed)");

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

    const isTilledSoil =
      existingTile !== undefined &&
      existingTile.kind === "FARM_SOIL" &&
      (existingTile.refreezeAtMs === null ||
        existingTile.refreezeAtMs > currentNow);

    if (!isTilledSoil) {
      showToast("Equip the Hoe first to till a 1×1 Farm Soil square!");

      return;
    }

    const cropDef = CROP_DEFINITIONS[heldTool.seed];
    const seedQty = getPouchQty(pouchEntries, cropDef.seedItemId);

    if (seedQty <= 0) {
      showToast(`No ${cropDef.name} seeds — buy more in Pouch!`);

      return;
    }

    const newCrop: ValleyPlantedCrop = {
      id: `vcrop_${tileX}_${tileY}`,
      tileX,
      tileY,
      cropKind: heldTool.seed,
      plantedAtMs: currentNow,
      matureAtMs: currentNow + cropDef.growDurationMs,
    };

    commitPouch(adjustPouchItem(pouchEntries, cropDef.seedItemId, -1));
    upsertValleyCrop(newCrop);
    setPlantedCrops((prev) => [...prev, newCrop]);
    syncClientRef.current?.sendTileTimerAction(
      "PLANT",
      tileX,
      tileY,
      heldTool.seed,
    );
    setNowMs(currentNow);
    triggerLightHaptic();

    if (season === "WINTER" && !cropDef.winterHardy) {
      showToast(`Warning: ${cropDef.name} freezes in Dead Winter!`);
    } else {
      showToast(`Planted ${cropDef.name}`);
    }
  };

  /**
   * Long-press any building to enter Move & Rotate mode.
   */
  const handleBlockLongPress = (blockX: number, blockY: number): void => {
    if (!requireServerConnection("move buildings")) {
      return;
    }

    const tappedBuilding = buildings.find(
      (b) => b.blockX === blockX && b.blockY === blockY,
    );

    if (tappedBuilding !== undefined) {
      setFocusedVillagerIndex(null);
      setEditingBuilding({ ...tappedBuilding });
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
    editingBuilding !== null &&
    canPlaceBuildingOnBlock(
      editingBuilding.blockX,
      editingBuilding.blockY,
      buildings,
      editingBuilding.id,
    );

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
          constructionCompletedAtMs: now + 45_000,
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

    setValleyTiles((prev) =>
      prev.filter(
        (t) =>
          t.tileX < bounds.minTx ||
          t.tileX > bounds.maxTx ||
          t.tileY < bounds.minTy ||
          t.tileY > bounds.maxTy,
      ),
    );
    setPlantedCrops((prev) =>
      prev.filter(
        (c) =>
          c.tileX < bounds.minTx ||
          c.tileX > bounds.maxTx ||
          c.tileY < bounds.minTy ||
          c.tileY > bounds.maxTy,
      ),
    );
    setBuildings((prev) => {
      if (creatingCottage) {
        return [...prev, committed];
      }

      const next: StoredValleyBuilding[] = [];

      for (let i = 0; i < prev.length; i += 1) {
        const item = prev[i];

        next.push(item.id === committed.id ? committed : item);
      }

      return next;
    });

    setEditingBuilding(null);
    setIsPlacingNewCottage(false);
    triggerMediumHaptic();

    if (creatingCottage) {
      commitCoins(coins - pendingBuildCostFc);
      recordPlayerSpending(pendingBuildCostFc);

      if (committed.spriteKey === "cottage") {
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
  ): void => {
    if (!requireServerConnection("complete villager trades or gifts")) {
      return;
    }

    const nextPlayerCoins = Math.max(
      0,
      Math.round(coins + delta.playerCoinsDelta),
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

    if (delta.playerCoinsDelta !== 0 || delta.villagerCoinsDelta !== 0) {
      syncClientRef.current?.sendNpcTradeDeltaStream(
        villagerIndex,
        delta.playerCoinsDelta,
        delta.villagerCoinsDelta,
        nextPlayerCoins,
      );
    }

    let nextPouch = pouchEntries;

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

    if (nextPouch !== pouchEntries) {
      commitPouch(nextPouch);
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
    syncClientRef.current?.switchTown(nextTownId);
    setActiveTownId(nextTownId);
    triggerMediumHaptic();
    showToast(
      nextTownId === loadStoredAccountMeta().homeTownId
        ? "Returned to Home Valley"
        : `🧭 Visited ${nextTownId} (1-frame hop)`,
    );
  };

  const handleChangeTaxRate = (delta: number): void => {
    if (!requireServerConnection("change tax rate")) {
      return;
    }

    const nextTax = Math.max(5, Math.min(18, governance.taxRatePct + delta));
    const draft: TownGovernanceState = { ...governance, taxRatePct: nextTax };

    commitGovernance({
      ...draft,
      approvalPct: computeProjectedApproval(draft, season),
    });
    triggerLightHaptic();
  };

  const handleChangeWinterPolicy = (policy: WinterPolicy): void => {
    if (!requireServerConnection("change Winter policy")) {
      return;
    }

    const draft: TownGovernanceState = { ...governance, winterPolicy: policy };

    commitGovernance({
      ...draft,
      approvalPct: computeProjectedApproval(draft, season),
    });
    triggerLightHaptic();
  };

  const handleDonateRelief = (): void => {
    if (!requireServerConnection("donate relief")) {
      return;
    }

    const stewQty = getPouchQty(pouchEntries, "fishStew");
    const woodQty = getPouchQty(pouchEntries, "firewood");

    if (stewQty >= 1) {
      commitPouch(adjustPouchItem(pouchEntries, "fishStew", -1));
    } else if (woodQty >= 2) {
      commitPouch(adjustPouchItem(pouchEntries, "firewood", -2));
    } else {
      showToast("Need 1 Fish Stew or 2 Firewood to donate");

      return;
    }

    const nextApproval = Math.min(98, governance.approvalPct + 10);

    commitGovernance({
      ...governance,
      approvalPct: nextApproval,
      reliefDonations: governance.reliefDonations + 1,
    });
    triggerMediumHaptic();
    showToast(`Relief donated! Citizen approval → ${nextApproval}%`);
  };

  const handleStartBuildTownBuilding = (
    spriteKey: TownBuildingSpriteKey,
    costFc: number,
  ): void => {
    if (!requireServerConnection("build town structures")) {
      return;
    }

    const label = VALLEY_BUILDING_LABELS[spriteKey];

    if (coins < costFc) {
      showToast(`Need ${costFc} FC to build ${label}`);

      return;
    }

    const spot = findOpenResidentialBlock(buildings);

    if (spot === null) {
      showToast("No open village plots remaining");

      return;
    }

    const draftBuilding: StoredValleyBuilding = {
      id: `bld_${spriteKey}_${Date.now()}`,
      spriteKey,
      blockX: spot.blockX,
      blockY: spot.blockY,
      drawWidth: spriteKey === "cottage" ? 306 : 344,
      facing: 0,
    };

    setTownHallOpen(false);
    setFocusedVillagerIndex(null);
    setFocusedBuildingId(null);
    setFocusedOverlay(undefined);
    setPendingBuildCostFc(costFc);
    setIsPlacingNewCottage(true);
    setEditingBuilding(draftBuilding);
    triggerLightHaptic();
    showToast(`Tap or drag on the map to choose where to build ${label}`);
  };

  const handleBuildResidentialCottage = (): void => {
    handleStartBuildTownBuilding("cottage", RESIDENTIAL_COTTAGE_COST_FC);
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

    const spec = getArmyUnitSpec(unitKey);
    const rules = getRaidCommandRules(governance.officeHolder);
    const totalArmy = getTotalWarbandCount(governance.warband);
    const costFc = getUnitTrainingCoinCost(spec, governance.officeHolder);
    const stewQty = getPouchQty(pouchEntries, "fishStew");

    if (
      totalArmy >= rules.maxArmyCount ||
      coins < costFc ||
      stewQty < spec.fishStewCost
    ) {
      return;
    }

    commitCoins(coins - costFc);

    if (spec.fishStewCost > 0) {
      commitPouch(
        adjustPouchItem(pouchEntries, "fishStew", -spec.fishStewCost),
      );
    }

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

    commitGovernance({ ...governance, warband: nextWarband });
    triggerLightHaptic();
    showToast(`Trained +1 ${spec.name}`);
  };

  const handleLaunchRaid = (town: RivalTownBlueprint): void => {
    if (!requireServerConnection("launch raids")) {
      return;
    }

    setTownHallOpen(false);
    setActiveRaidTown(town);
    triggerMediumHaptic();
  };

  const handleFinishRaid = (summary: RaidOutcomeSummary): void => {
    const bountyHit =
      summary.won &&
      activeRaidTown !== null &&
      !governance.activeBounty.completed &&
      governance.activeBounty.targetTownId === activeRaidTown.id;

    const bountyCoins = bountyHit ? governance.activeBounty.rewardCoins : 0;

    const bountyApproval = bountyHit
      ? governance.activeBounty.approvalBonusPct
      : 0;

    commitCoins(coins + summary.playerCoinsEarned + bountyCoins);

    let nextPouch = [...pouchEntries];

    if (summary.fishEarned > 0) {
      nextPouch = adjustPouchItem(nextPouch, "lakeTrout", summary.fishEarned);
    }

    if (summary.firewoodEarned > 0) {
      nextPouch = adjustPouchItem(
        nextPouch,
        "firewood",
        summary.firewoodEarned,
      );
    }

    commitPouch(nextPouch);

    commitGovernance({
      ...governance,
      townTreasuryFc: governance.townTreasuryFc + summary.treasuryTributeCoins,
      authorityRank: Math.max(
        0,
        governance.authorityRank + summary.authorityDelta,
      ),
      raidsWon: governance.raidsWon + (summary.won ? 1 : 0),
      approvalPct: Math.min(98, governance.approvalPct + bountyApproval),
      activeBounty: bountyHit
        ? { ...governance.activeBounty, completed: true }
        : governance.activeBounty,
    });

    setActiveRaidTown(null);
    triggerMediumHaptic();
    showToast(
      bountyHit
        ? `Bounty Claimed! +${summary.playerCoinsEarned + bountyCoins} FC & +${bountyApproval}% Approval`
        : `Raid Spoils: +${summary.playerCoinsEarned} FC`,
    );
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

    if (coins < unitPriceFc) {
      showToast(`Need ${unitPriceFc} FC to buy ${itemName}.`);

      return;
    }

    commitCoins(coins - unitPriceFc);
    commitPouch(adjustPouchItem(pouchEntries, itemId, 1));
    recordPlayerSpending(unitPriceFc);

    const backendItem = clientIconToBackendItem(itemId);

    if (backendItem !== null) {
      syncClientRef.current?.dispatchOptimisticCommand({
        cmdId: `buy_${Date.now().toString(36)}`,
        kind: "LOCAL_BUY",
        itemId: backendItem,
        qtyDelta: 1,
        coinsDelta: -unitPriceFc,
      });
    }

    triggerMediumHaptic();
    showToast(`Bought 1× ${itemName} at ${shopTitle} (-${unitPriceFc} FC)`);
  };

  const handleQuickBankDeposit = (amountFc: number): void => {
    if (!requireServerConnection("deposit coins")) {
      return;
    }

    const prevCoins = coins;
    const res = depositPlayerSavings(prevCoins, amountFc);

    if (!res.ok) {
      showToast(res.error ?? "Deposit declined.");

      return;
    }

    commitCoins(res.nextLiquidCoinsFc);
    setVillagerWalletTick((t) => t + 1);
    syncClientRef.current?.sendBankActionStream("DEPOSIT", amountFc, prevCoins);
    triggerMediumHaptic();
    showToast(`Deposited ${amountFc} FC (+6% interest / cycle)`);
  };

  const handleQuickBankBorrow = (amountFc: number): void => {
    if (!requireServerConnection("borrow loans")) {
      return;
    }

    const prevCoins = coins;
    const res = borrowPlayerBankLoan(prevCoins, amountFc);

    if (!res.ok) {
      showToast(res.error ?? "Loan declined.");

      return;
    }

    commitCoins(res.nextLiquidCoinsFc);
    setVillagerWalletTick((t) => t + 1);
    syncClientRef.current?.sendBankActionStream("BORROW", amountFc, prevCoins);
    triggerMediumHaptic();
    showToast(`Borrowed ${amountFc} FC from Valley Bank`);
  };

  // P0a: Register town building & tile layout with Bun backend (debounced 350ms + tile deltas + monotonic version)
  useEffect(() => {
    if (!liveConnected) {
      lastSyncedBuildingSigRef.current = "";
      lastSyncedTilesRef.current.clear();

      return;
    }

    const timer = setTimeout(() => {
      const client = syncClientRef.current;

      if (client === null) {
        return;
      }

      layoutVersionRef.current += 1;

      const buildingSig = buildings
        .map((b) => `${b.id}:${b.blockX},${b.blockY},${b.facing}`)
        .join("|");

      const nextTilesMap = new Map<string, string>();

      for (let i = 0; i < valleyTiles.length; i += 1) {
        const t = valleyTiles[i];

        nextTilesMap.set(`${t.tileX},${t.tileY}`, t.kind);
      }

      if (
        lastSyncedBuildingSigRef.current !== "" &&
        lastSyncedBuildingSigRef.current === buildingSig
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
          client.sendSyncWorldLayoutDelta(
            addedTiles,
            removedTiles,
            layoutVersionRef.current,
          );
        }

        return;
      }

      lastSyncedBuildingSigRef.current = buildingSig;
      lastSyncedTilesRef.current = nextTilesMap;

      client.sendSyncWorldLayout(
        buildings.map((b) => ({
          id: b.id,
          blockX: b.blockX,
          blockY: b.blockY,
          spriteKey: b.spriteKey,
          drawWidth: b.drawWidth,
          facing: b.facing,
        })),
        valleyTiles.map((t) => ({
          x: t.tileX,
          y: t.tileY,
          kind: t.kind,
        })),
        layoutVersionRef.current,
      );
    }, 350);

    return () => {
      clearTimeout(timer);
    };
  }, [liveConnected, buildings, valleyTiles]);

  const [homeTownId] = useState<string>(
    () => loadStoredAccountMeta().homeTownId,
  );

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

  const handleSelectVillagerFromCanvas = (idx: number | null): void => {
    setFocusedBuildingId(null);
    handleSelectVillager(idx);
  };

  const handleOpenTownHallFromCanvas = (): void => {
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

  const focusedLocationLabel =
    focusedVillager !== null
      ? TOWN_STREET_NODES[focusedVillager.startNode].label
      : "";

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
        buildings={buildings}
        villagers={activeVillagers}
        editingBuilding={editingBuilding}
        isEditPlacementValid={isEditPlacementValid}
        valleyTiles={valleyTiles}
        plantedTrees={plantedTrees}
        plantedCrops={plantedCrops}
        nodeCooldowns={nodeCooldowns}
        focusedVillagerIndex={focusedVillagerIndex}
        liveIntentBridgeRef={liveIntentBridgeRef}
        onSelectVillager={handleSelectVillagerFromCanvas}
        onMoveEditingBuilding={handleMoveEditingBuilding}
        onHarvestWorldNode={handleHarvestWorldNode}
        onOpenTownHall={handleOpenTownHallFromCanvas}
        onTileTap={handleTileTap}
        onBlockLongPress={handleBlockLongPress}
      />

      {!liveConnected && (
        <View style={styles.visitingBannerWrap} pointerEvents="box-none">
          <Pressable
            onPress={() => {
              setReconnectExhausted(false);
              syncClientRef.current?.manualReconnect();
              showToast('Reconnecting to valley server…');
            }}
            style={styles.visitingPill}
          >
            <Text style={styles.visitingPillText}>
              {reconnectExhausted
                ? 'Server Disconnected · Tap to Reconnect'
                : 'Connecting to Server · Read-Only'}
            </Text>
          </Pressable>
        </View>
      )}

      {activeRaidTown === null && (
        <View style={styles.topHudBar} pointerEvents="box-none">
          <View style={styles.topHudLeft}>
            <Pressable
              accessibilityRole="button"
              accessibilityLabel="Open Town Hall & Menu"
              onPress={() => {
                triggerLightHaptic();
                handleOpenTownHall("POLICY");
              }}
              style={styles.topHudCircleBtn}
            >
              <Text style={styles.topHudCircleText}>☰</Text>
            </Pressable>

            <Pressable
              accessibilityRole="button"
              accessibilityLabel="Open Valley Bank"
              onPress={() => {
                triggerLightHaptic();
                setBankOpen(true);
              }}
              style={styles.topHudPill}
            >
              <View style={styles.topHudCoinDot}>
                <Text style={styles.topHudCoinGlyph}>●</Text>
              </View>
              <Text style={styles.topHudPillValue}>{coins}</Text>
            </Pressable>
          </View>

          <View style={styles.topHudPill}>
            <Text style={styles.topHudDateText}>
              {formatInGameDateLabel(
                season,
                seasonalClock.cycleNumber,
                seasonalClock.remainingMs,
              )}
            </Text>
          </View>
        </View>
      )}

      {activeWedding !== null && activeRaidTown === null && (
        <View style={styles.weddingBannerWrap} pointerEvents="box-none">
          <View style={styles.weddingBanner}>
            <View style={styles.weddingTextCol}>
              <Text style={styles.weddingTitle}>
                💍 {activeWedding.partnerAName} & {activeWedding.partnerBName}
              </Text>
              <Text style={styles.weddingSub} numberOfLines={2}>
                Married at the Town Well! Joint Credit{" "}
                {activeWedding.jointCreditScore} · Citizens gathering now
              </Text>
            </View>
            <Pressable
              onPress={() => {
                setActiveWedding(null);
                showToast("Heading to the Town Well ceremony!");
              }}
              style={styles.weddingCtaBtn}
            >
              <Text style={styles.weddingCtaText}>Town Well</Text>
            </Pressable>
          </View>
        </View>
      )}

      {activeTownId !== homeTownId && (
        <View style={styles.visitingBannerWrap} pointerEvents="box-none">
          <Pressable
            onPress={() => {
              handleSwitchVisitedTown(homeTownId);
            }}
            style={styles.visitingPill}
          >
            <Text style={styles.visitingPillText}>
              🧭 Visiting {activeTownId} · Tap to Return Home
            </Text>
          </Pressable>
        </View>
      )}

      {toastMessage !== null && (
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
        activeRaidTown === null && (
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
              setChatVillagerIndex(targetIdx);
            }}
            onDismiss={() => {
              setIncomingNpcApproach(null);
            }}
          />
        )}

      {editingBuilding === null &&
        focusedVillager === null &&
        focusedBuilding === null &&
        chatVillagerIndex === null &&
        !townHallOpen &&
        !walletSettingsOpen &&
        !bankOpen &&
        activeRaidTown === null && (
          <HeroPouchHud
            seasonalClock={seasonalClock}
            coins={coins}
            pouchEntries={pouchEntries}
            governance={governance}
            heldTool={heldTool}
            citizenCount={activeVillagers.length}
            buildingCount={buildings.length}
            socialSnapshot={socialSnapshot}
            visible
            onSelectHeldTool={setHeldTool}
            onCraftRecipe={handleCraftRecipe}
            onSellItem={handleSellItem}
            onBuySeed={handleBuySeed}
            onOpenTownHall={handleOpenTownHall}
            onOpenBank={() => {
              triggerLightHaptic();
              setFocusedVillagerIndex(null);
              setChatVillagerIndex(null);
              setTownHallOpen(false);
              setWalletSettingsOpen(false);
              setBankOpen(true);
            }}
            onOpenWalletSettings={() => {
              triggerLightHaptic();
              setFocusedVillagerIndex(null);
              setChatVillagerIndex(null);
              setTownHallOpen(false);
              setBankOpen(false);
              setWalletSettingsOpen(true);
            }}
          />
        )}

      {walletSettingsOpen && (
        <WalletSettingsModal
          visible
          onClose={() => {
            setWalletSettingsOpen(false);
          }}
        />
      )}

      {bankOpen && (
        <ValleyBankModal
          visible
          villagers={activeVillagers}
          playerCoins={coins}
          liveConnected={liveConnected}
          creditSyncVersion={villagerWalletTick}
          remoteBankError={remoteBankError}
          onRequestCreditSync={() => {
            syncClientRef.current?.requestCreditSyncStream(coins);
          }}
          onStreamBankAction={(action, amountFc, prevLiquidCoinsFc) => {
            setRemoteBankError(null);
            syncClientRef.current?.sendBankActionStream(
              action,
              amountFc,
              prevLiquidCoinsFc,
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

      {editingBuilding !== null && (
        <BuildingEditBar
          draft={editingBuilding}
          isPlacementValid={isEditPlacementValid}
          onRotate={handleRotateEditingBuilding}
          onConfirm={handleConfirmEditingBuilding}
          onCancel={handleCancelEditingBuilding}
        />
      )}

      {editingBuilding === null &&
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
            playerCoins={coins}
            pouchEntries={pouchEntries}
            playerOccupation={playerOccupation}
            creditSyncVersion={villagerWalletTick}
            socialSnapshot={socialSnapshot}
            onSelectResident={(villagerIdx) => {
              setFocusedBuildingId(null);
              handleSelectVillager(villagerIdx);
            }}
            onSwitchPlayerOccupation={(nextRole, buildingTitle) => {
              const saved = savePlayerOccupation(nextRole);

              setPlayerOccupation(saved);
              setLaborMarketTick((t) => t + 1);
              triggerMediumHaptic();
              showToast(
                `Switched occupation to ${VILLAGER_ROLE_LABEL[saved]} at ${buildingTitle}!`,
              );
            }}
            onRestockBusiness={(itemId, qty, payoutFc, buildingTitle) => {
              commitPouch(adjustPouchItem(pouchEntries, itemId, -qty));
              commitCoins(coins + payoutFc);
              recordPlayerEarning(payoutFc);
              triggerLightHaptic();
              showToast(
                `Supplied ${qty}× to ${buildingTitle} for +${payoutFc} FC!`,
              );
            }}
            onClaimBusinessProfit={(claimedFc, buildingTitle) => {
              commitCoins(coins + claimedFc);
              recordPlayerEarning(claimedFc);
              triggerMediumHaptic();
              showToast(
                `Claimed +${claimedFc} FC passive profit from ${buildingTitle}!`,
              );
            }}
            onSackWorker={(villagerId, villagerName, buildingTitle) => {
              saveNpcRoleOverride(villagerId, "unemployed");
              setLaborMarketTick((t) => t + 1);
              triggerMediumHaptic();
              showToast(
                `${villagerName} was sacked from ${buildingTitle} and is now seeking work.`,
              );
            }}
            onBuyShopItem={handleBuyBuildingShopItem}
            onQuickBankDeposit={handleQuickBankDeposit}
            onQuickBankBorrow={handleQuickBankBorrow}
            onOpenFullBank={() => {
              setFocusedBuildingId(null);
              setBankOpen(true);
            }}
            onOpenTownHall={() => {
              setFocusedBuildingId(null);
              handleOpenTownHall("POLICY");
            }}
            onClose={() => {
              setFocusedBuildingId(null);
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
            inventoryItems={
              villagerInventories.get(focusedVillager.id) ??
              focusedVillager.inventory
            }
            onOpenChat={() => {
              triggerLightHaptic();
              setTownHallOpen(false);
              setWalletSettingsOpen(false);
              setBankOpen(false);
              setChatInitialMessage(undefined);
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
            onApplyEconomicDelta={(delta) => {
              const target = activeVillagers[chatVillagerIndex];

              handleApplyChatEconomicDelta(
                chatVillagerIndex,
                target.id,
                target.inventory,
                delta,
              );
            }}
            onOpenBank={() => {
              setChatVillagerIndex(null);
              setChatInitialMessage(undefined);
              setFocusedVillagerIndex(null);
              setBankOpen(true);
            }}
            onClose={() => {
              setChatVillagerIndex(null);
              setChatInitialMessage(undefined);
            }}
          />
        )}

      {townHallOpen && (
        <TownHallModal
          key={townHallTab}
          visible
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
          initialTab={townHallTab}
          liveConnected={liveConnected}
          activeTownId={activeTownId}
          lastSeq={lastSeq}
          outboxCount={outboxCount}
          onClose={() => {
            setTownHallOpen(false);
          }}
          onChangeTaxRate={handleChangeTaxRate}
          onChangeWinterPolicy={handleChangeWinterPolicy}
          onBuildResidentialCottage={handleBuildResidentialCottage}
          onBuildTownBuilding={handleStartBuildTownBuilding}
          onRunElection={handleRunElection}
          onDonateRelief={handleDonateRelief}
          onTrainUnit={handleTrainUnit}
          onLaunchRaid={handleLaunchRaid}
          onSwitchVisitedTown={handleSwitchVisitedTown}
          onEscrowListed={(itemId, qty) => {
            commitPouch(adjustPouchItem(pouchEntries, itemId, -qty));
            triggerMediumHaptic();
            showToast(`Listed ${qty}× to Inter-Town Escrow!`);
          }}
          onEscrowCancelledRefund={(itemId, qty) => {
            commitPouch(adjustPouchItem(pouchEntries, itemId, qty));
            triggerLightHaptic();
            showToast(`Escrow cancelled — refunded +${qty}× to Pouch`);
          }}
          onEscrowPurchased={(itemId, qty, totalCostFc) => {
            commitCoins(coins - totalCostFc);
            commitPouch(adjustPouchItem(pouchEntries, itemId, qty));
            triggerMediumHaptic();
            showToast(`Bought +${qty}× from Inter-Town Market!`);
          }}
        />
      )}

      {activeRaidTown !== null && (
        <RivalRaidScreen
          key={activeRaidTown.id}
          town={activeRaidTown}
          warband={governance.warband}
          officeHolder={governance.officeHolder}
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
    left: 14,
    right: 14,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
  },
  topHudLeft: {
    flexDirection: "row",
    alignItems: "center",
    gap: 8,
  },
  topHudCircleBtn: {
    width: 38,
    height: 38,
    borderRadius: 19,
    backgroundColor: "#FFFFFF",
    alignItems: "center",
    justifyContent: "center",
    shadowColor: "#1F2937",
    shadowOpacity: 0.18,
    shadowRadius: 6,
    shadowOffset: { width: 0, height: 3 },
    elevation: 5,
  },
  topHudCircleText: {
    color: "#334155",
    fontSize: 16,
    fontWeight: "900",
  },
  topHudPill: {
    flexDirection: "row",
    alignItems: "center",
    gap: 7,
    backgroundColor: "#FFFFFF",
    borderRadius: 999,
    paddingHorizontal: 13,
    paddingVertical: 7,
    shadowColor: "#1F2937",
    shadowOpacity: 0.18,
    shadowRadius: 6,
    shadowOffset: { width: 0, height: 3 },
    elevation: 5,
  },
  topHudCoinDot: {
    width: 22,
    height: 22,
    borderRadius: 11,
    backgroundColor: "#F59E0B",
    borderWidth: 2,
    borderColor: "#FDE68A",
    alignItems: "center",
    justifyContent: "center",
  },
  topHudCoinGlyph: {
    color: "#FEF3C7",
    fontSize: 9,
    fontWeight: "900",
  },
  topHudPillValue: {
    color: "#1E293B",
    fontSize: 15,
    fontWeight: "900",
    fontVariant: ["tabular-nums"],
  },
  topHudDateText: {
    color: "#1E293B",
    fontSize: 13,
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
  visitingPill: {
    backgroundColor: WOOD_THEME.sheetBg,
    borderWidth: 2,
    borderColor: WOOD_THEME.sheetBorder,
    borderRadius: 999,
    paddingHorizontal: 13,
    paddingVertical: 7,
    elevation: 5,
  },
  visitingPillText: {
    color: WOOD_THEME.inkHeading,
    fontSize: 11.5,
    fontWeight: "800",
  },
});
