import { AppState, type AppStateStatus } from 'react-native';

import type { BuilderBuildingKind } from '@/components/town/builder-catalog-section';
import type { GreenhouseFarmState } from '@/game/greenhouse-farm';
import type { LivestockRanchState } from '@/game/livestock-ranch';
import type { GameIconKey } from '@/game/icon-atlas';
import type { ArmyUnitKey, OfficeHolder } from '@/game/town-governance';
import type { NpcAmbitionDrive, StreetNodeId } from '@/game/town-villagers';
import {
  type IncomingBarterOfferWire,
  type IncomingBarterProposalOffer,
  sanitizeIncomingBarterOffer,
} from '@/lib/sync/npc-approach-offer';
import {
  clearStartingFateKey,
  loadStartingFateKey,
} from '@/lib/sync/starting-fate-storage';
import type {
  TownTravellerMetricsPayload,
  TownTravellersSyncPayload,
  TravellerPlayerSaleNotification,
  TravellerPresence,
} from '@/lib/sync/travellers-sync';
import {
  extendedBackendItemToClientIcon,
  extendedIconToBackendItem,
} from '@/lib/sync/extended-item-map';
import { sanitizePlayerUsername } from '@/lib/sync/player-username';
import type {
  TownCivicStatsPayload,
  TownRevenueSummaryPayload,
} from '@/lib/sync/civic-stats-sync';
import { notifyMarketTicker } from '@/lib/sync/market-ticker-bus';
import { ingestTownOrderBookWireFrame } from '@/lib/sync/town-order-book-sync';
import type {
  DeathAlertPayload,
  HospitalDoctorSummary,
  PlayerSurvivalPayload,
  SurvivalSnapshotPayload,
  TownDayCyclePayload,
  TownResetCompletePayload,
  WorldTombstonePayload,
} from '@/lib/sync/survival-sync';
import type {
  WorkPouchDestination,
  WorkPouchSyncPayload,
} from '@/lib/sync/work-pouch-sync';
import { sessionStorage } from '@/lib/storage';
import {
  ensureLocalSuiWallet,
  loadCachedSuiWalletSummarySync,
  markSuiAuthVerified,
  signPersonalChallengeWithLocalWallet,
} from '@/lib/sui-wallet';

const SYNC_KEYS = {
  accountId: 'mp.v1.accountId',
  sessionToken: 'mp.v1.sessionToken',
  displayName: 'mp.v1.displayName',
  homeTownId: 'mp.v1.homeTownId',
  visitingTownId: 'mp.v1.visitingTownId',
  outbox: 'mp.v1.outbox',
  seqPrefix: 'mp.v1.seq.',
  lastDiag: 'mp.v1.lastDiag',
} as const;

const STREET_NODE_RING: readonly StreetNodeId[] = [
  'civic_plaza',
  'west_builder',
  'west_sawmill',
  'west_blacksmith',
  'plaza_north',
  'east_harbor',
  'east_smokehouse',
  'east_main',
  'east_cottage',
  'east_ranch',
  'south_farm_mid',
  'lake_north_center',
];

export type BackendPricingItemId =
  | 'seed_maize'
  | 'seed_wheat'
  | 'seed_turnip'
  | 'seed_potato'
  | 'seed_barley'
  | 'seed_cabbage'
  | 'seed_pumpkin'
  | 'seed_berry'
  | 'seed_apple'
  | 'seed_pine'
  | 'lake_trout'
  | 'frost_carp'
  | 'glacier_salmon'
  | 'pine_log'
  | 'oak_log'
  | 'maize_cob'
  | 'wheat_sheaf'
  | 'snow_turnip'
  | 'frost_potato'
  | 'barley_sheaf'
  | 'winter_cabbage'
  | 'alpine_pumpkin'
  | 'alpine_apple'
  | 'mountain_berries'
  | 'forest_mushroom'
  | 'frost_mint'
  | 'yak_milk'
  | 'yak_wool'
  | 'snow_hen_eggs'
  | 'raw_yak_meat'
  | 'tanned_leather'
  | 'honey_jar'
  | 'animal_feed'
  | 'livestock_chicken'
  | 'livestock_cow'
  | 'livestock_sheep'
  | 'livestock_bees'
  | 'raw_stone'
  | 'coal_chunk'
  | 'copper_ore'
  | 'iron_ore'
  | 'silver_ore'
  | 'gold_ore'
  | 'raw_diamond'
  | 'ice_crystal'
  | 'ancient_relic'
  | 'firewood'
  | 'pine_planks'
  | 'flour_sack'
  | 'churned_butter'
  | 'iron_ingot'
  | 'gold_ingot'
  | 'steel_ingot'
  | 'iron_nails'
  | 'wool_cloth'
  | 'fish_stew'
  | 'smoked_fish'
  | 'artisan_bread'
  | 'golden_cornbread'
  | 'mushroom_soup'
  | 'alpine_cheese'
  | 'cured_meat'
  | 'yak_roast'
  | 'berry_pie'
  | 'spiced_ale'
  | 'warmth_tea'
  | 'healing_salve'
  | 'repair_kit'
  | 'fishing_rod'
  | 'iron_axe'
  | 'kite_shield'
  | 'winter_coat'
  | 'yeti_crown';

const BACKEND_PRICING_ITEM_IDS: readonly BackendPricingItemId[] = [
  'seed_maize',
  'seed_wheat',
  'seed_turnip',
  'seed_potato',
  'seed_barley',
  'seed_cabbage',
  'seed_pumpkin',
  'seed_berry',
  'seed_apple',
  'seed_pine',
  'lake_trout',
  'frost_carp',
  'glacier_salmon',
  'pine_log',
  'oak_log',
  'maize_cob',
  'wheat_sheaf',
  'snow_turnip',
  'frost_potato',
  'barley_sheaf',
  'winter_cabbage',
  'alpine_pumpkin',
  'alpine_apple',
  'mountain_berries',
  'forest_mushroom',
  'frost_mint',
  'yak_milk',
  'yak_wool',
  'snow_hen_eggs',
  'raw_yak_meat',
  'tanned_leather',
  'honey_jar',
  'animal_feed',
  'livestock_chicken',
  'livestock_cow',
  'livestock_sheep',
  'livestock_bees',
  'raw_stone',
  'coal_chunk',
  'copper_ore',
  'iron_ore',
  'silver_ore',
  'gold_ore',
  'raw_diamond',
  'ice_crystal',
  'ancient_relic',
  'firewood',
  'pine_planks',
  'flour_sack',
  'churned_butter',
  'iron_ingot',
  'gold_ingot',
  'steel_ingot',
  'iron_nails',
  'wool_cloth',
  'fish_stew',
  'smoked_fish',
  'artisan_bread',
  'golden_cornbread',
  'mushroom_soup',
  'alpine_cheese',
  'cured_meat',
  'yak_roast',
  'berry_pie',
  'spiced_ale',
  'warmth_tea',
  'healing_salve',
  'repair_kit',
  'fishing_rod',
  'iron_axe',
  'kite_shield',
  'winter_coat',
  'yeti_crown',
];

const BACKEND_PRICING_ITEM_BY_KEY = new Map<string, BackendPricingItemId>(
  BACKEND_PRICING_ITEM_IDS.map((id) => [id, id])
);

function parseBackendPricingItemId(raw: string): BackendPricingItemId | null {
  if (raw.length === 0) {
    return null;
  }

  return BACKEND_PRICING_ITEM_BY_KEY.get(raw) ?? null;
}

export interface LivePersonaSummary {
  readonly npcId: string;
  readonly role?: string;
  readonly source: 'SEED_PROCEDURAL' | 'AI_GENERATED';
  readonly version: number;
  readonly backstory: string;
  readonly voiceStyle: string;
  readonly coreMotivations: readonly string[];
  readonly quirksAndHabits: readonly string[];
  readonly economicPhilosophy: string;
  readonly politicalStance: string;
  readonly generatedByModel: string;
}

export interface MayorContenderPayload {
  readonly npcId: string;
  readonly name: string;
  readonly role: string;
  readonly ambitionDrive: NpcAmbitionDrive;
  readonly ambitionLevel: number;
  readonly campaignSupportPct: number;
  readonly coins: number;
}

export interface LiveVillagerOverlay {
  readonly backendNpcId: string;
  readonly name?: string;
  readonly ambitionDrive?: NpcAmbitionDrive;
  readonly ambitionLevel?: number;
  readonly campaignSupportPct?: number;
  readonly thought: string;
  readonly speech: string | null;
  readonly coinsAfter: number;
  readonly actionType: string;
  readonly isIndoors: boolean;
  readonly persona: LivePersonaSummary | null;
}

export interface DirectoryTownSummary {
  readonly id: string;
  readonly name: string;
  readonly season: 'WINTER' | 'SUMMER';
  readonly taxRatePct: number;
  readonly winterPolicy: string;
  readonly treasuryFc: number;
  readonly activeViewers: number;
  readonly npcCount?: number;
  readonly ownerAccountId?: string | null;
  readonly ownerDisplayName?: string | null;
  readonly isPlayerOwned?: boolean;
  readonly lootableTreasuryFc?: number;
  readonly visitorCount: number;
  readonly hasPeaceShield: boolean;
}

export type RaidDefenseUpgradeKey =
  | 'watchtower'
  | 'catapult'
  | 'trap'
  | 'barracks';

export type TownArmyUpgradesMap = Readonly<Partial<Record<ArmyUnitKey, number>>>;

export type TownDefenseUpgradesMap = Readonly<
  Partial<Record<RaidDefenseUpgradeKey, number>>
>;

export interface UpgradeCostEntry {
  readonly fc: number;
  readonly food: number;
  readonly maxLevel?: boolean;
}

export interface NextUpgradeCostsPayload {
  readonly army?: Readonly<Partial<Record<ArmyUnitKey, UpgradeCostEntry>>>;
  readonly defense?: Readonly<
    Partial<Record<RaidDefenseUpgradeKey, UpgradeCostEntry>>
  >;
}

export interface UpgradeArmyUnitClientMessage {
  readonly type: 'UPGRADE_ARMY_UNIT';
  readonly reqId: string;
  readonly unitKey: ArmyUnitKey;
  readonly townId?: string;
  readonly adminKey?: string;
}

export interface UpgradeDefenseClientMessage {
  readonly type: 'UPGRADE_DEFENSE';
  readonly reqId: string;
  readonly defenseKind: RaidDefenseUpgradeKey;
  readonly townId?: string;
  readonly adminKey?: string;
}

export type UpgradeWsClientMessage =
  | UpgradeArmyUnitClientMessage
  | UpgradeDefenseClientMessage;

export type MarketOrderScope = 'INTRA_TOWN' | 'INTER_TOWN';

export type MarketOrderSide = 'SELL' | 'BUY_REQUEST';

export interface InterTownMarketOrder {
  readonly orderId: string;
  readonly scope?: MarketOrderScope;
  readonly side?: MarketOrderSide;
  readonly sellerAccountId: string;
  readonly sellerDisplayName: string;
  readonly sellerTownId: string;
  readonly itemId: BackendPricingItemId;
  readonly itemName: string;
  readonly qty: number;
  readonly unitPriceFc: number;
  readonly totalPriceFc: number;
  readonly status: 'OPEN' | 'FILLED' | 'CANCELLED';
  readonly createdAtMs?: number;
  readonly expiresAtMs?: number;
}

export interface OutboxCommandEntry {
  readonly cmdId: string;
  readonly kind: 'HARVEST_GAIN' | 'CRAFT_DELTA' | 'LOCAL_SELL' | 'LOCAL_BUY';
  readonly itemId: BackendPricingItemId | null;
  readonly qtyDelta: number;
  readonly coinsDelta: number;
}

interface WireActionPayload {
  readonly type: string;
}

interface WireSnapshotNpc {
  readonly id: string;
  readonly name?: string;
  readonly role?: string;
  readonly ambitionDrive?: NpcAmbitionDrive;
  readonly ambitionLevel?: number;
  readonly campaignSupportPct?: number;
  readonly coins: number;
  readonly isIndoors: boolean;
  readonly currentAction: string;
  readonly speech: string | null;
  readonly thought: string | null;
}

interface WireTownHeader {
  readonly id: string;
  readonly name: string;
  readonly season: 'WINTER' | 'SUMMER';
  readonly taxRatePct: number;
  readonly treasuryFc: number;
  readonly officeHolder?: OfficeHolder;
  readonly officeHolderNpcId?: string | null;
  readonly officeHolderName?: string;
  readonly lastElectionCycle?: number;
  readonly armyUpgrades?: TownArmyUpgradesMap;
  readonly defenseUpgrades?: TownDefenseUpgradesMap;
}

interface WireAccountPayload {
  readonly accountId: string;
  readonly displayName: string;
  readonly homeTownId: string;
  readonly visitingTownId: string;
  readonly liquidCoinsFc: number;
  readonly authorityRank?: number;
  readonly backpack?: Readonly<Partial<Record<BackendPricingItemId, number>>>;
}

export interface ServerRaidBlueprintBuilding {
  readonly id: string;
  readonly spriteKey: string;
  readonly label: string;
  readonly x: number;
  readonly y: number;
  readonly drawWidth: number;
  readonly maxHp: number;
  readonly hp: number;
  readonly isDefense: boolean;
  readonly isLootBuilding: boolean;
  readonly isTownHall: boolean;
  readonly cooldownSec?: number;
}

export interface WireRaidLockdownState {
  readonly active?: boolean;
  readonly townId?: string;
  readonly raidId?: string;
  readonly battleId?: string | null;
  readonly attackerName?: string;
  readonly attackerTownName?: string | null;
  readonly startedAtMs?: number;
  readonly endsAtMs?: number | null;
  readonly shelteredCount?: number;
  readonly defenderCount?: number;
  readonly defenderWon?: boolean;
  readonly announcementBody?: string;
}

export interface ServerRouteWaypoint {
  readonly x: number;
  readonly y: number;
}

export interface ServerRaidSnapshotPayload {
  readonly raidId: string;
  readonly tick: number;
  readonly remainingSec: number;
  readonly destructionPct: number;
  readonly stars: 0 | 1 | 2 | 3;
  readonly seizedCoins: number;
  readonly seizedFish: number;
  readonly seizedFirewood: number;
  readonly rallyRemainingSec: number;
  readonly mistRemainingSec: number;
  readonly finished: boolean;
  readonly deployReserve: readonly {
    readonly unitKey: ArmyUnitKey;
    readonly count: number;
  }[];
  readonly ordersUsed: readonly ('rallyHorn' | 'fishStewDrop' | 'frostMistPotion')[];
  readonly buildings: readonly {
    readonly id: string;
    hp: number;
    cooldownSec: number;
  }[];
  readonly units: readonly {
    readonly id: string;
    readonly side: 'ATTACKER' | 'DEFENDER';
    readonly unitKey: ArmyUnitKey | 'guard';
    readonly roleRow: number;
    x: number;
    y: number;
    hp: number;
    readonly maxHp: number;
    facingDir: number;
    walkPhase: number;
    isMoving: boolean;
    attackPulse: number;
  }[];
  readonly projectiles: readonly {
    readonly id: string;
    readonly fromX: number;
    readonly fromY: number;
    readonly toX: number;
    readonly toY: number;
    progress: number;
    readonly color: string;
  }[];
}

export interface ServerRaidOutcomePayload {
  readonly townId: string;
  readonly townName: string;
  readonly won: boolean;
  readonly stars: 0 | 1 | 2 | 3;
  readonly destructionPct: number;
  readonly raiderTownTreasuryGainFc: number;
  readonly fishEarned: number;
  readonly firewoodEarned: number;
  readonly authorityDelta: number;
  readonly shieldAppliedUntilMs?: number | null;
}

export interface ServerSeasonStatePayload {
  readonly townId: string;
  readonly season: 'WINTER' | 'SUMMER';
  readonly cycleNumber: number;
  readonly seasonEpochMs: number;
  readonly seasonEndsAtMs: number;
  readonly winterMultiplier: number;
  readonly policy: string;
}

export interface ServerEconomySnapshotPayload {
  readonly townId: string;
  readonly pricesVersion: number;
  readonly season: 'WINTER' | 'SUMMER';
  readonly policy: string;
  readonly items: readonly {
    readonly id: BackendPricingItemId;
    readonly buy: number;
    readonly sell: number;
    readonly winterMultiplier: number;
  }[];
  readonly subsidies: readonly BackendPricingItemId[];
}

export interface ServerHarvestResultPayload {
  readonly townId: string;
  readonly nodeId: string;
  readonly itemId: BackendPricingItemId;
  readonly qty: number;
  readonly bonusCoins: number;
  readonly readyAtMs: number;
  readonly cmdId: string;
}

export interface SocialRelationshipSummary {
  readonly id: string;
  readonly townId: string;
  readonly partnerAId: string;
  readonly partnerAName: string;
  readonly partnerBId: string;
  readonly partnerBName: string;
  readonly status: 'DATING' | 'MARRIED';
  readonly homeBuildingId: string | null;
  readonly jointCreditScore: number;
  readonly weddingAtMs: number | null;
  readonly createdAtMs: number;
}

export interface SocialOffspringSummary {
  readonly id: string;
  readonly townId: string;
  readonly childNpcId: string;
  readonly childName: string;
  readonly parentAId: string;
  readonly parentBId: string;
  readonly homeBuildingId: string;
  readonly bornAtMs: number;
}

export interface NpcConstructionSummary {
  readonly id: string;
  readonly townId: string;
  readonly ownerNpcId: string;
  readonly ownerName: string;
  readonly builderNpcId: string;
  readonly builderName: string;
  readonly buildingKind:
    | 'COTTAGE'
    | 'BAKERY'
    | 'BLACKSMITH'
    | 'MARKET_STALL'
    | 'SAWMILL'
    | 'GREENHOUSE'
    | 'LIVESTOCK_RANCH'
    | 'FISHING_PIER'
    | 'SMOKEHOUSE'
    | 'HOTEL';
  readonly spriteKey: string;
  readonly label: string;
  readonly blockX: number;
  readonly blockY: number;
  readonly costFc: number;
  readonly startedAtMs: number;
  readonly completeAtMs: number;
  readonly status: 'UNDER_CONSTRUCTION' | 'COMPLETED';
}

export interface AgentChatSummary {
  readonly townId: string;
  readonly senderId: string;
  readonly senderName: string;
  readonly recipientId: string;
  readonly recipientName: string;
  readonly channelTopic:
    | 'COURTSHIP'
    | 'HIRE_BUILDER'
    | 'WEDDING_INVITE'
    | 'CAMPAIGN'
    | 'PROTEST'
    | 'PERSUASION'
    | 'CULT_INVITE'
    | 'OCCUPATION'
    | 'SOCIAL';
  readonly body: string;
  readonly createdAtMs: number;
}

export type TownChannelCategory =
  | 'CANDIDACY'
  | 'CAMPAIGN'
  | 'PROTEST'
  | 'CONSTRUCTION'
  | 'WEDDING_INVITE'
  | 'CULT_INVITE'
  | 'OCCUPATION_CHANGE'
  | 'ELECTION_RESULT'
  | 'TOWN_DECREE'
  | 'OBITUARY'
  | 'JOB_OFFER'
  | 'WANTED_ALERT'
  | 'MARKET_TRADE'
  | 'GENERAL';

export interface TownChannelPostPayload {
  readonly id: string;
  readonly townId: string;
  readonly authorId: string;
  readonly authorName: string;
  readonly authorRole: string;
  readonly category: TownChannelCategory;
  readonly body: string;
  readonly createdAtMs: number;
}

export interface TownChannelPagePayload {
  readonly posts: readonly TownChannelPostPayload[];
  readonly hasMore: boolean;
  readonly nextCursorMs: number | null;
}

export interface ElectionCandidateTallyPayload {
  readonly candidateId: string;
  readonly name: string;
  readonly role: string;
  readonly isPlayer: boolean;
  readonly isIncumbentMayor: boolean;
  readonly votes: number;
  readonly approvalPct: number;
  readonly ambitionLevel: number;
  readonly platform?: string;
}

export interface ElectionSessionPayload {
  readonly id: string;
  readonly townId: string;
  readonly cycleIndex: number;
  readonly status: 'OPEN' | 'COMPLETED';
  readonly totalEligibleVoters: number;
  readonly votesCast: number;
  readonly winnerCandidateId: string | null;
  readonly winnerName: string | null;
  readonly createdAtMs: number;
  readonly completedAtMs: number | null;
}

export interface ElectionPollStatePayload {
  readonly session: ElectionSessionPayload | null;
  readonly candidates: readonly ElectionCandidateTallyPayload[];
  readonly playerVotedCandidateId: string | null;
}

export interface SocialFriendshipSummary {
  readonly id: string;
  readonly townId: string;
  readonly entityAId: string;
  readonly entityAName: string;
  readonly entityBId: string;
  readonly entityBName: string;
  readonly createdAtMs: number;
}

export interface TownSocialSnapshotPayload {
  readonly relationships: readonly SocialRelationshipSummary[];
  readonly friendships?: readonly SocialFriendshipSummary[];
  readonly offspring: readonly SocialOffspringSummary[];
  readonly constructions: readonly NpcConstructionSummary[];
  readonly recentAgentMessages: readonly AgentChatSummary[];
}

export interface WeddingAnnouncedPayload {
  readonly relationshipId: string;
  readonly townId: string;
  readonly partnerAId: string;
  readonly partnerAName: string;
  readonly partnerBId: string;
  readonly partnerBName: string;
  readonly homeBuildingId: string;
  readonly jointCreditScore: number;
  readonly venue: 'TOWN_WELL';
  readonly invitedNpcIds: readonly string[];
  readonly weddingAtMs: number;
}

export type SovereignRating = 'AAA' | 'AA' | 'A' | 'BBB' | 'BB' | 'B' | 'D';

export type MunicipalLoanPurpose = 'PUBLIC_PROJECT' | 'SUBSIDY_CUSHION';

export interface TownMunicipalLoanSummary {
  readonly id: string;
  readonly townId: string;
  readonly purpose: MunicipalLoanPurpose;
  readonly principalFc: number;
  readonly remainingFc: number;
  readonly aprPct: number;
  readonly status: 'ACTIVE' | 'REPAID' | 'DEFAULTED';
  readonly createdAtMs: number;
  readonly repaidAtMs: number | null;
}

export interface TownItemSubsidyEntry {
  readonly itemId: BackendPricingItemId;
  readonly subsidyPct: number;
  readonly totalSpentFc: number;
}

export interface MayorSpendingRecordPayload {
  readonly id: string;
  readonly mayorId: string;
  readonly mayorName: string;
  readonly category: string;
  readonly amountFc: number;
  readonly description: string;
  readonly isPersonalUse: boolean;
  readonly createdAtMs: number;
}

export interface MayorSpendingSummaryPayload {
  readonly totalSpentFc: number;
  readonly civicSpentFc: number;
  readonly personalSpentFc: number;
  readonly entryCount: number;
  readonly recent: readonly MayorSpendingRecordPayload[];
}

export interface TownMunicipalFinancePayload {
  readonly townId: string;
  readonly treasuryFc: number;
  readonly taxRatePct?: number;
  readonly rentTaxRatePct?: number;
  readonly foodTaxRatePct?: number;
  readonly buildingTaxRatePct?: number;
  readonly bankInterestRatePct?: number;
  readonly score: number;
  readonly rating: SovereignRating;
  readonly maxLoanLimitFc: number;
  readonly availableCreditFc: number;
  readonly debtFc: number;
  readonly aprPct: number;
  readonly totalBorrowedFc: number;
  readonly totalRepaidFc: number;
  readonly loansCleared: number;
  readonly missedPayments: number;
  readonly nextServiceAtMs: number;
  readonly activeLoans: readonly TownMunicipalLoanSummary[];
  readonly itemSubsidies: readonly TownItemSubsidyEntry[];
  readonly civicStats?: TownCivicStatsPayload;
  readonly revenueSummary?: TownRevenueSummaryPayload;
  readonly mayorSpending?: MayorSpendingSummaryPayload;
  readonly trainedArmyUnits?: Readonly<Partial<Record<ArmyUnitKey, number>>>;
  readonly stockByItem?: Readonly<Partial<Record<BackendPricingItemId, number>>>;
  readonly armyUpgrades?: TownArmyUpgradesMap;
  readonly defenseUpgrades?: TownDefenseUpgradesMap;
  readonly nextUpgradeCosts?: NextUpgradeCostsPayload;
  readonly inBankReceivership?: boolean;
  readonly receivershipNote?: string | null;
}

export interface RemoteVisitorWire {
  readonly accountId: string;
  readonly displayName: string;
  readonly tileX: number;
  readonly tileY: number;
}

export interface PlayerAccountHydrationPayload {
  readonly accountId: string;
  readonly displayName: string;
  readonly homeTownId: string;
  readonly liquidCoinsFc: number;
  readonly authorityRank?: number;
  readonly backpack: Readonly<Partial<Record<BackendPricingItemId, number>>>;
}

export interface TownLayoutBuildingWire {
  readonly id: string;
  readonly blockX: number;
  readonly blockY: number;
  readonly spriteKey: string;
  readonly drawWidth: number;
  readonly facing?: string;
}

export interface SyncedPropLayout {
  readonly id: string;
  readonly spriteKey: string;
  readonly blockX: number;
  readonly blockY: number;
  readonly drawWidth: number;
  readonly glowRadius?: number;
}

export interface TownLayoutSyncPayload {
  readonly buildings: readonly TownLayoutBuildingWire[];
  readonly tiles: readonly {
    readonly x: number;
    readonly y: number;
    readonly kind: string;
  }[];
  readonly props?: readonly SyncedPropLayout[];
  readonly version?: number;
  readonly updatedAtMs: number;
}

export type SyncedTownLayout = TownLayoutSyncPayload;

interface WireLayoutSyncEnvelope {
  readonly packetType: 'TOWN_LAYOUT_SYNC' | 'WORLD_LAYOUT_ACK';
  readonly reqId?: string;
  readonly seq?: number;
  readonly capabilities?: readonly string[];
  readonly townId?: string;
  readonly ok?: boolean;
  readonly error?: string;
  readonly version?: number;
  readonly updatedAtMs?: number;
  readonly buildings?: readonly TownLayoutBuildingWire[];
  readonly tiles?: readonly {
    readonly x: number;
    readonly y: number;
    readonly kind: string;
  }[];
  readonly props?: readonly SyncedPropLayout[];
  readonly townLayout?: TownLayoutSyncPayload | null;
}

export interface ServerWorldTimersPayload {
  readonly townId: string;
  readonly tiles: readonly {
    readonly key: string;
    readonly x: number;
    readonly y: number;
    readonly kind: string;
    readonly expiresAtMs: number | null;
  }[];
  readonly trees: readonly {
    readonly id: string;
    readonly x: number;
    readonly y: number;
    readonly plantedAtMs: number;
    readonly matureAtMs: number;
  }[];
  readonly crops: readonly {
    readonly id: string;
    readonly x: number;
    readonly y: number;
    readonly kind: string;
    readonly plantedAtMs: number;
    readonly matureAtMs: number;
  }[];
}

export interface ServerLaborAssignmentPayload {
  readonly npcId: string;
  readonly name: string;
  readonly role: string;
  readonly occupationTitle: string;
  readonly workplaceBuildingId: string | null;
  readonly wagePerCycleFc: number;
  readonly isFreelanceGatherer: boolean;
}

export interface ServerBusinessLedgerPayload {
  readonly buildingId: string;
  readonly townId: string;
  readonly name: string;
  readonly buildingKind: string;
  readonly ownerType: 'TOWN' | 'PLAYER' | 'NPC';
  readonly ownerId: string;
  readonly ownerName: string;
  readonly maxWorkers?: number;
  readonly workerNpcIds: readonly string[];
  readonly wageMarkupPct: number;
  readonly claimableProfitFc: number;
  readonly constructionRevenuePoolFc?: number;
  readonly lastRevenueFc: number;
  readonly lastWagesPaidFc: number;
  readonly lastTaxPaidFc: number;
  readonly lastNetProfitFc?: number;
  readonly lastOwnerShortfallFc: number;
  readonly level?: number;
  readonly pendingUpgradeLevel?: number | null;
  readonly upgradeStartedAtMs?: number | null;
  readonly upgradeCompleteAtMs?: number | null;
  readonly capacityMultiplier?: number;
  readonly attractionWeight?: number;
}

export interface ServerNpcCottageLeasePayload {
  readonly buildingId: string;
  readonly townId: string;
  readonly landlordNpcId: string;
  readonly landlordName: string;
  readonly rentPerTenantFc: number;
  readonly tenantNpcIds: readonly string[];
  readonly lastCollectedAtMs: number;
}

export interface ServerLaborMarketPayload {
  readonly nextPaydayAtMs: number;
  readonly assignments: readonly ServerLaborAssignmentPayload[];
  readonly businesses?: readonly ServerBusinessLedgerPayload[];
  readonly cottageLeases?: readonly ServerNpcCottageLeasePayload[];
  readonly summary?: string;
  readonly liquidCoinsFc?: number;
}

export type MiningDepthLevel = 1 | 2 | 3 | 4;

export interface HiredExpeditionMinerPayload {
  readonly npcId: string;
  readonly name: string;
  readonly role: string;
}

export interface MiningLootEntryPayload {
  readonly itemId: BackendPricingItemId;
  readonly itemName: string;
  readonly qty: number;
}

export interface ActiveMiningExpeditionPayload {
  readonly expeditionId: string;
  readonly townId: string;
  readonly depth: MiningDepthLevel;
  readonly depthName: string;
  readonly startedAtMs: number;
  readonly endsAtMs: number;
  readonly remainingMs: number;
  readonly hiredMiners: readonly HiredExpeditionMinerPayload[];
  readonly maxHiredMiners: number;
}

export interface MiningStatePayload {
  readonly accountId: string;
  readonly pickaxeDurability: number;
  readonly maxPickaxeDurability: number;
  readonly repairCostCoinsFc: number;
  readonly repairCostItemId: BackendPricingItemId;
  readonly repairCostItemQty: number;
  readonly totalExpeditions: number;
  readonly isReady: boolean;
  readonly active: ActiveMiningExpeditionPayload | null;
}

export interface MiningRpcResult {
  readonly miningState: MiningStatePayload;
  readonly loot?: readonly MiningLootEntryPayload[];
  readonly liquidCoinsFc?: number;
  readonly backpack?: Readonly<Partial<Record<BackendPricingItemId, number>>>;
}

export type TownSafetyStatus = 'SAFE' | 'WATCH' | 'HIGH_ALERT';

export interface TownCrimeIncidentPayload {
  readonly id: string;
  readonly criminalNpcId: string;
  readonly criminalName: string;
  readonly victimName: string;
  readonly targetKind: 'MERCHANT' | 'BANK';
  readonly stolenFc: number;
  readonly recoveredFc: number;
  readonly caught: boolean;
  readonly officerName: string | null;
  readonly createdAtMs: number;
}

export interface TownPoliceOfficerPayload {
  readonly npcId: string;
  readonly name: string;
  readonly coins: number;
  readonly currentAction: string;
  readonly isIndoors: boolean;
  readonly speech: string | null;
}

export interface TownWantedCriminalPayload {
  readonly npcId: string;
  readonly name: string;
  readonly coins: number;
  readonly offensesCount: number;
  readonly arrestsCount: number;
  readonly totalStolenFc: number;
  readonly currentAction: string;
  readonly speech: string | null;
  readonly status: 'AT_LARGE' | 'APPREHENDED';
  readonly isJailed?: boolean;
  readonly jailedUntilMs?: number;
}

export interface TownPrisonInmatePayload {
  readonly id: string;
  readonly kind: 'NPC' | 'PLAYER';
  readonly name: string;
  readonly offenseLabel: string;
  readonly arrestedBy: string | null;
  readonly jailedUntilMs: number;
  readonly remainingSec: number;
  readonly bailCostFc: number;
}

export interface TownCrimeReportPayload {
  readonly townId: string;
  readonly population: number;
  readonly activePoliceCount: number;
  readonly targetPoliceCount: number;
  readonly policePerCitizens: number;
  readonly activeCriminalCount: number;
  readonly crimeRatePct: number;
  readonly safetyStatus: TownSafetyStatus;
  readonly totalCrimes: number;
  readonly totalArrests: number;
  readonly arrestRatePct: number;
  readonly officers: readonly TownPoliceOfficerPayload[];
  readonly wantedCriminals: readonly TownWantedCriminalPayload[];
  readonly prisonInmates?: readonly TownPrisonInmatePayload[];
  readonly recentIncidents: readonly TownCrimeIncidentPayload[];
}

export type PlayerCrimeKind = 'PICKPOCKET' | 'SHOP_BURGLARY' | 'BANK_HEIST';

export interface PlayerCrimeStatePayload {
  readonly accountId: string;
  readonly isOutlawMode: boolean;
  readonly wantedHeat: number;
  readonly isJailed: boolean;
  readonly jailedUntilMs: number;
  readonly jailRemainingMs: number;
  readonly bailCostFc: number;
  readonly cooldowns: {
    readonly PICKPOCKET: number;
    readonly SHOP_BURGLARY: number;
    readonly BANK_HEIST: number;
  };
  readonly storeCooldowns?: readonly { readonly buildingId: string; readonly remainingMs: number }[];
  readonly totalCrimesAttempted: number;
  readonly totalHeistsSucceeded: number;
  readonly totalArrests: number;
  readonly totalStolenFc: number;
  readonly impeachmentsCount: number;
  readonly lastOutcomeHeadline: string | null;
}

export interface PlayerCrimeRpcResult {
  readonly playerCrimeState: PlayerCrimeStatePayload;
  readonly crimeReport?: TownCrimeReportPayload | null;
  readonly caught?: boolean;
  readonly stolenFc?: number;
  readonly finePaidFc?: number;
  readonly bailPaidFc?: number;
  readonly impeachedMayor?: boolean;
  readonly headline?: string;
  readonly liquidCoinsFc?: number;
  readonly treasuryAfterFc?: number;
  readonly officeHolder?: OfficeHolder;
  readonly officeHolderNpcId?: string | null;
  readonly officeHolderName?: string;
}

interface WireEnvelope {
  readonly packetType?: string;
  readonly capabilities?: readonly string[];
  readonly route?: readonly ServerRouteWaypoint[];
  readonly navVersion?: number;
  readonly props?: readonly SyncedPropLayout[];
  readonly version?: number;
  readonly updatedAtMs?: number;
  readonly raidId?: string;
  readonly snapshot?: ServerRaidSnapshotPayload;
  readonly tick?: number;
  readonly remainingSec?: number;
  readonly destructionPct?: number;
  readonly stars?: 0 | 1 | 2 | 3;
  readonly seizedCoins?: number;
  readonly seizedFish?: number;
  readonly seizedFirewood?: number;
  readonly rallyRemainingSec?: number;
  readonly mistRemainingSec?: number;
  readonly finished?: boolean;
  readonly deployReserve?: ServerRaidSnapshotPayload['deployReserve'];
  readonly ordersUsed?: ServerRaidSnapshotPayload['ordersUsed'];
  readonly buildings?: readonly (
    | ServerRaidSnapshotPayload['buildings'][number]
    | ServerRaidBlueprintBuilding
  )[];
  readonly units?: ServerRaidSnapshotPayload['units'];
  readonly projectiles?: ServerRaidSnapshotPayload['projectiles'];
  readonly outcome?: ServerRaidOutcomePayload;
  readonly activeRaidLockdown?: WireRaidLockdownState | null;
  readonly accountId?: string;
  readonly authorityRank?: number;
  readonly authorityDelta?: number;
  readonly cycleNumber?: number;
  readonly seasonEpochMs?: number;
  readonly seasonEndsAtMs?: number;
  readonly winterMultiplier?: number;
  readonly policy?: string;
  readonly pricesVersion?: number;
  readonly items?: ServerEconomySnapshotPayload['items'];
  readonly subsidies?: readonly BackendPricingItemId[];
  readonly nodeId?: string;
  readonly itemId?: BackendPricingItemId;
  readonly bonusCoins?: number;
  readonly readyAtMs?: number;
  readonly criminalNpcId?: string;
  readonly criminalName?: string;
  readonly criminalRole?: string;
  readonly policeName?: string;
  readonly targetKind?: 'BANK' | 'MERCHANT';
  readonly targetLabel?: string;
  readonly victimName?: string;
  readonly stolenFc?: number;
  readonly recoveredFc?: number;
  readonly reqId?: string;
  readonly seq?: number;
  readonly latestSeq?: number;
  readonly townId?: string;
  readonly applied?: boolean;
  readonly duplicate?: boolean;
  readonly rejected?: boolean;
  readonly npcId?: string;
  readonly ambitionDrive?: NpcAmbitionDrive;
  readonly ambitionLevel?: number;
  readonly campaignSupportPct?: number;
  readonly action?: WireActionPayload;
  readonly toTileX?: number;
  readonly toTileY?: number;
  readonly isIndoors?: boolean;
  readonly departAtMs?: number;
  readonly arriveAtMs?: number;
  readonly coinsAfter?: number;
  readonly savingsFc?: number;
  readonly refundedCoinsFc?: number;
  readonly sellerNetFc?: number;
  readonly side?: MarketOrderSide;
  readonly loanDebtFc?: number;
  readonly creditScore?: number;
  readonly speech?: string | null;
  readonly thought?: string;
  readonly cmdId?: string;
  readonly liquidCoinsFc?: number;
  readonly event?: string;
  readonly itemName?: string;
  readonly qty?: number;
  readonly netCoinsEarnedFc?: number;
  readonly sellerCoinsAfter?: number;
  readonly buyerCoinsAfter?: number;
  readonly buyerDisplayName?: string;
  readonly borrowerNpcName?: string;
  readonly repaidCoinsFc?: number;
  readonly npcs?: readonly WireSnapshotNpc[];
  readonly town?: WireTownHeader;
  readonly deltas?: readonly WireEnvelope[];
  readonly persona?: LivePersonaSummary;
  readonly message?: string;
  readonly error?: string;
  readonly status?: number;
  readonly residentialBuildingCount?: number;
  readonly housingCapacity?: number;
  readonly population?: number;
  readonly spawnedCount?: number;
  readonly playerCredit?: BackendCreditReportPayload;
  readonly npcCredits?: readonly BackendNpcCreditRowPayload[];
  readonly townName?: string;
  readonly officeHolder?: OfficeHolder;
  readonly officeHolderNpcId?: string | null;
  readonly officeHolderName?: string;
  readonly playerOccupation?: string;
  readonly steppedDownFromMayor?: boolean;
  readonly playerApprovalPct?: number;
  readonly incumbentApprovalPct?: number;
  readonly donatedCount?: number;
  readonly supportersGained?: number;
  readonly neutralCount?: number;
  readonly opposedCount?: number;
  readonly usedLiveDecider?: boolean;
  readonly mayorContenders?: readonly MayorContenderPayload[];
  readonly season?: 'WINTER' | 'SUMMER';
  readonly lastElectionCycle?: number;
  readonly ok?: boolean;
  readonly ran?: boolean;
  readonly treasuryAfterFc?: number;
  readonly taxCollectedFc?: number;
  readonly wagesPaidFc?: number;
  readonly summaryHeadline?: string;
  readonly nextPaydayAtMs?: number;
  readonly nextLiquidCoinsFc?: number;
  readonly report?: BackendCreditReportPayload;
  readonly result?: VillagerChatTurnPayload;
  readonly verified?: boolean;
  readonly account?: WireAccountPayload;
  readonly sessionToken?: string;
  readonly suiAddress?: string;
  readonly nonce?: string;
  readonly messageToSign?: string;
  readonly expiresAtMs?: number;
  readonly towns?: readonly DirectoryTownSummary[];
  readonly farmState?: GreenhouseFarmState;
  readonly plantFeePaidFc?: number;
  readonly claimedPassiveFc?: number;
  readonly ranchState?: LivestockRanchState;
  readonly harvested?: readonly {
    readonly cropKind: string;
    readonly itemId: BackendPricingItemId;
    readonly qty: number;
  }[];
  readonly seedItemId?: BackendPricingItemId;
  readonly usedFeedItemId?: BackendPricingItemId;
  readonly produceItemId?: BackendPricingItemId;
  readonly qtyCollected?: number;
  readonly livestockItemId?: BackendPricingItemId;
  readonly earnedFc?: number;
  readonly fishItemId?: BackendPricingItemId;
  readonly fishName?: string;
  readonly travellers?: readonly TravellerPresence[];
  readonly metrics?: TownTravellerMetricsPayload;
  readonly playerSaleNotifications?: readonly TravellerPlayerSaleNotification[];
  readonly slots?: readonly {
    readonly slotIndex: number;
    readonly status: 'IDLE' | 'MILLING' | 'READY';
    readonly recipeId: 'CORN_TO_FEED' | 'WHEAT_TO_FLOUR' | null;
    readonly inputItemId: BackendPricingItemId | null;
    readonly outputItemId: BackendPricingItemId | null;
    readonly outputQty: number;
    readonly startedAtMs: number | null;
    readonly readyAtMs: number | null;
  }[];
  readonly collectedItemId?: BackendPricingItemId;
  readonly collectedQty?: number;
  readonly serverNowMs?: number;
  readonly religionSnapshot?: {
    readonly townId: string;
    readonly playerReligionId:
      | 'ETERNAL_RIME'
      | 'HEARTHFIRE_COVENANT'
      | 'PINE_SPIRIT_CIRCLE'
      | null;
    readonly isPlayerPriest?: boolean;
    readonly religions: readonly {
      readonly id:
        | 'ETERNAL_RIME'
        | 'HEARTHFIRE_COVENANT'
        | 'PINE_SPIRIT_CIRCLE';
      readonly name: string;
      readonly altarBuildingId: string;
      readonly altarName: string;
      readonly tenet: string;
      readonly belief?: string;
      readonly pitchTemplate?: string;
      readonly beliefAuthorName?: string;
      readonly beliefSource?: 'PRIEST_AI' | 'PRIEST_PLAYER' | 'DEFAULT';
      readonly accentColor: string;
      readonly followerCount: number;
      readonly altarTreasuryFc: number;
      readonly totalOfferingsFc?: number;
      readonly totalDistributedToPriestsFc?: number;
      readonly priestNames: readonly string[];
    }[];
    readonly npcReligionById?: Readonly<
      Record<
        string,
        'ETERNAL_RIME' | 'HEARTHFIRE_COVENANT' | 'PINE_SPIRIT_CIRCLE'
      >
    >;
    readonly npcReligionByName?: Readonly<
      Record<
        string,
        'ETERNAL_RIME' | 'HEARTHFIRE_COVENANT' | 'PINE_SPIRIT_CIRCLE'
      >
    >;
  } | null;
  readonly backpack?: Readonly<Partial<Record<BackendPricingItemId, number>>>;
  readonly meatQty?: number;
  readonly leatherQty?: number;
  readonly producedQty?: number;
  readonly unitPriceFc?: number;
  readonly totalCostFc?: number;
  readonly tipMultiplier?: number;
  readonly approvalBoostedNpcName?: string | null;
  readonly shopSupply?: {
    readonly buildingId: string;
    readonly townId: string;
    readonly shopKind: string;
    readonly ownerType: 'TOWN' | 'PLAYER' | 'NPC';
    readonly ownerId: string;
    readonly autoBuyEnabled: boolean;
    readonly stockpile: Readonly<Partial<Record<BackendPricingItemId, number>>>;
    readonly shelfStock: Readonly<Partial<Record<BackendPricingItemId, number>>>;
    readonly haltedReason: string | null;
    readonly lastUpdatedAtMs: number;
  } | null;
  readonly shelfPricesFc?: Readonly<Record<string, number>>;
  readonly listings?: readonly AggregatedMarketplaceListingWire[];
  readonly marketFeePct?: number;
  readonly foodTaxPct?: number;
  readonly marketplaceFeeFc?: number;
  readonly isCaravanImport?: boolean;
  readonly vipContract?: {
    readonly contractId: string;
    readonly patronNpcId: string;
    readonly patronName: string;
    readonly patronRole: string;
    readonly itemId: BackendPricingItemId;
    readonly qty: number;
    readonly payoutFc: number;
    readonly approvalBonusPct: number;
    readonly expiresAtMs: number;
  } | null;
  readonly vipContracts?: readonly {
    readonly contractId: string;
    readonly patronNpcId: string;
    readonly patronName: string;
    readonly patronRole: string;
    readonly itemId: BackendPricingItemId;
    readonly qty: number;
    readonly payoutFc: number;
    readonly approvalBonusPct: number;
    readonly expiresAtMs: number;
  }[];
  readonly active?: boolean;
  readonly attackerName?: string;
  readonly endsAtMs?: number;
  readonly shelteredCount?: number;
  readonly defenderCount?: number;
  readonly defenderWon?: boolean;
  readonly announcementBody?: string;
  readonly orders?: readonly InterTownMarketOrder[];
  readonly order?: InterTownMarketOrder;
  readonly id?: string;
  readonly npcName?: string;
  readonly npcRole?: string;
  readonly npcTileX?: number;
  readonly npcTileY?: number;
  readonly targetTileX?: number;
  readonly targetTileY?: number;
  readonly topic?: string;
  readonly requestKind?:
    | 'CHAT'
    | 'COIN_REQUEST'
    | 'ITEM_REQUEST'
    | 'LOAN_REQUEST'
    | 'DATE_INVITE'
    | 'ADVICE_REQUEST'
    | 'FRIEND_REQUEST'
    | 'FAITH_INVITE'
    | 'BARTER_PROPOSAL';
  readonly offerId?: string;
  readonly barterOffer?: IncomingBarterOfferWire;
  readonly religionId?: string;
  readonly religionName?: string;
  readonly requestCoinsFc?: number;
  readonly requestItemId?: string | null;
  readonly requestQty?: number;
  readonly loanPrincipalFc?: number;
  readonly loanInterestPct?: number;
  readonly loanPaybackHours?: number;
  readonly loanRepayTotalFc?: number;
  readonly rewardFc?: number;
  readonly urgency?: 'LOW' | 'MEDIUM' | 'HIGH';
  readonly createdAtMs?: number;
  readonly treasuryFc?: number;
  readonly stockByItem?: Readonly<Partial<Record<BackendPricingItemId, number>>>;
  readonly armyUpgrades?: TownArmyUpgradesMap;
  readonly defenseUpgrades?: TownDefenseUpgradesMap;
  readonly nextUpgradeCosts?: NextUpgradeCostsPayload;
  readonly wedding?: WeddingAnnouncedPayload;
  readonly construction?: NpcConstructionSummary;
  readonly socialSnapshot?: TownSocialSnapshotPayload;
  readonly municipalFinance?: TownMunicipalFinancePayload | null;
  readonly visitors?: readonly RemoteVisitorWire[];
  readonly visitor?: RemoteVisitorWire;
  readonly playerAccount?: PlayerAccountHydrationPayload | null;
  readonly townLayout?: TownLayoutSyncPayload | null;
  readonly tiles?: ServerWorldTimersPayload['tiles'];
  readonly trees?: ServerWorldTimersPayload['trees'];
  readonly crops?: ServerWorldTimersPayload['crops'];
  readonly laborMarket?: ServerLaborMarketPayload | null;
  readonly assignments?: readonly ServerLaborAssignmentPayload[];
  readonly businesses?: readonly ServerBusinessLedgerPayload[];
  readonly cottageLeases?: readonly ServerNpcCottageLeasePayload[];
  readonly taxRatePct?: number;
  readonly playerLiquidCoinsFc?: number;
  readonly summary?: string;
  readonly post?: TownChannelPostPayload | null;
  readonly posts?: readonly TownChannelPostPayload[];
  readonly hasMore?: boolean;
  readonly nextCursorMs?: number | null;
  readonly townChannelPosts?: readonly TownChannelPostPayload[];
  readonly electionPoll?: ElectionPollStatePayload | null;
  readonly session?: ElectionSessionPayload | null;
  readonly candidates?: readonly ElectionCandidateTallyPayload[];
  readonly playerVotedCandidateId?: string | null;
  readonly finalized?: boolean;
  readonly miningState?: MiningStatePayload | null;
  readonly crimeReport?: TownCrimeReportPayload | null;
  readonly playerCrimeState?: PlayerCrimeStatePayload | null;
  readonly caught?: boolean;
  readonly finePaidFc?: number;
  readonly bailPaidFc?: number;
  readonly impeachedMayor?: boolean;
  readonly headline?: string;
  readonly loot?: readonly MiningLootEntryPayload[];
  readonly survival?: PlayerSurvivalPayload | null;
  readonly dayCycle?: TownDayCyclePayload | null;
  readonly tombstones?: readonly WorldTombstonePayload[];
  readonly hospitalHealFeeFc?: number;
  readonly reviveEstimateFc?: number;
  readonly doctors?: readonly HospitalDoctorSummary[];
  readonly tombstone?: WorldTombstonePayload | null;
  readonly deadTownId?: string;
  readonly freshTownId?: string;
  readonly tombstonesCreated?: readonly WorldTombstonePayload[];
  readonly ateItemId?: BackendPricingItemId;
  readonly isWorkHours?: boolean;
  readonly destination?: WorkPouchDestination;
  readonly employerBuildingId?: string | null;
  readonly employerLabel?: string | null;
  readonly workPouch?: Readonly<Partial<Record<BackendPricingItemId, number>>>;
  readonly depositedQty?: number;
  readonly reclaimedQty?: number;
  readonly quality?: 'GOOD' | 'PERFECT';
  readonly challengeId?: string;
  readonly durationsMs?: readonly number[];
  readonly biteDelayMs?: number;
  readonly goldMin?: number;
  readonly goldMax?: number;
  readonly trainedArmyUnits?: Readonly<Partial<Record<ArmyUnitKey, number>>>;
  readonly logsYielded?: number;
  readonly seedYielded?: number;
  readonly outputItemId?: BackendPricingItemId;
  readonly outputQty?: number;
  readonly activeConstructions?: readonly {
    readonly id: string;
    readonly label: string;
    readonly buildingKind: string;
    readonly builderName: string;
    readonly startedAtMs: number;
    readonly completeAtMs: number;
    readonly remainingMs: number;
  }[];
  readonly planksAvailable?: number;
  readonly nailsAvailable?: number;
  readonly speedBoostSec?: number;
  readonly patients?: readonly {
    readonly npcId: string;
    readonly name: string;
    readonly role: string;
    readonly hp: number;
    readonly warmth: number;
    readonly hunger: number;
    readonly symptom: 'INJURY' | 'FROSTBITE' | 'EXHAUSTION';
    readonly neededRemedy: 'healing_salve' | 'warmth_tea' | 'fish_stew';
    readonly clinicFeeFc: number;
  }[];
  readonly remedyStock?: {
    readonly healing_salve: number;
    readonly warmth_tea: number;
    readonly fish_stew: number;
  };
  readonly treatedNpcName?: string;
  readonly applicants?: readonly {
    readonly npcId: string;
    readonly name: string;
    readonly role: string;
    readonly coins: number;
    readonly loanDebtFc: number;
    readonly creditScore: number;
    readonly tier: string;
    readonly ownedAssetsCount: number;
    readonly maxLoanLimitFc: number;
    readonly requestedFc: number;
    readonly aprPct: number;
    readonly riskLevel: 'LOW' | 'MEDIUM' | 'HIGH';
  }[];
  readonly bankReserveFc?: number;
  readonly deterrencePct?: number;
  readonly checkpoints?: readonly {
    readonly sector: 'MARKET' | 'BANK' | 'STOREHOUSE' | 'GATE';
    readonly label: string;
    readonly readyAtMs: number;
  }[];
  readonly wantedOutlaws?: readonly {
    readonly npcId: string;
    readonly name: string;
    readonly coins: number;
    readonly tileX: number;
    readonly tileY: number;
    readonly bountyFc: number;
  }[];
}

const DEFAULT_RAILWAY_BACKEND_URL =
  'https://anvil-backend-production-1ce0df33.up.railway.app';

export function resolveBackendWsBaseUrl(): string {
  const configured =
    process.env.EXPO_PUBLIC_BACKEND_URL ?? DEFAULT_RAILWAY_BACKEND_URL;

  const normalized =
    process.env.EXPO_OS === 'android' && configured.includes('://localhost')
      ? configured.replace('://localhost', '://10.0.2.2')
      : configured.replace(/\/+$/, '');

  if (normalized.startsWith('wss://') || normalized.startsWith('ws://')) {
    return normalized;
  }

  if (normalized.startsWith('https://')) {
    return `wss://${normalized.slice('https://'.length)}`;
  }

  if (normalized.startsWith('http://')) {
    return `ws://${normalized.slice('http://'.length)}`;
  }

  return `ws://${normalized}`;
}

export function clientIconToBackendItem(
  icon: GameIconKey
): BackendPricingItemId | null {
  switch (icon) {
    case 'seedMaize':
      return 'seed_maize';
    case 'seedWheat':
      return 'seed_wheat';
    case 'seedTurnip':
      return 'seed_turnip';
    case 'seedPotato':
      return 'seed_potato';
    case 'seedPinecone':
      return 'seed_pine';
    case 'lakeTrout':
      return 'lake_trout';
    case 'frostCarp':
      return 'frost_carp';
    case 'pineLog':
      return 'pine_log';
    case 'maizeCob':
      return 'maize_cob';
    case 'wheatSheaf':
      return 'wheat_sheaf';
    case 'snowTurnip':
      return 'snow_turnip';
    case 'frostPotato':
      return 'frost_potato';
    case 'mountainBerries':
      return 'mountain_berries';
    case 'forestMushroom':
      return 'forest_mushroom';
    case 'frostMint':
      return 'frost_mint';
    case 'rawStone':
      return 'raw_stone';
    case 'coalChunk':
      return 'coal_chunk';
    case 'copperOre':
      return 'copper_ore';
    case 'ironOre':
      return 'iron_ore';
    case 'silverOre':
      return 'silver_ore';
    case 'goldOre':
      return 'gold_ore';
    case 'rawDiamond':
      return 'raw_diamond';
    case 'iceCrystal':
      return 'ice_crystal';
    case 'ancientRelic':
      return 'ancient_relic';
    case 'firewood':
      return 'firewood';
    case 'pinePlanks':
      return 'pine_planks';
    case 'flourSack':
      return 'flour_sack';
    case 'ironIngot':
      return 'iron_ingot';
    case 'goldIngot':
      return 'gold_ingot';
    case 'fishStew':
      return 'fish_stew';
    case 'smokedFish':
      return 'smoked_fish';
    case 'artisanBread':
      return 'artisan_bread';
    case 'warmthTea':
      return 'warmth_tea';
    case 'fishingRod':
      return 'fishing_rod';
    default:
      return extendedIconToBackendItem(icon);
  }
}

export function backendItemToClientIcon(
  itemId: BackendPricingItemId
): GameIconKey {
  switch (itemId) {
    case 'seed_maize':
      return 'seedMaize';
    case 'seed_wheat':
      return 'seedWheat';
    case 'seed_turnip':
      return 'seedTurnip';
    case 'seed_potato':
      return 'seedPotato';
    case 'seed_pine':
      return 'seedPinecone';
    case 'lake_trout':
      return 'lakeTrout';
    case 'frost_carp':
      return 'frostCarp';
    case 'pine_log':
      return 'pineLog';
    case 'maize_cob':
      return 'maizeCob';
    case 'wheat_sheaf':
      return 'wheatSheaf';
    case 'snow_turnip':
      return 'snowTurnip';
    case 'frost_potato':
      return 'frostPotato';
    case 'mountain_berries':
      return 'mountainBerries';
    case 'forest_mushroom':
      return 'forestMushroom';
    case 'frost_mint':
      return 'frostMint';
    case 'raw_stone':
      return 'rawStone';
    case 'coal_chunk':
      return 'coalChunk';
    case 'copper_ore':
      return 'copperOre';
    case 'iron_ore':
      return 'ironOre';
    case 'silver_ore':
      return 'silverOre';
    case 'gold_ore':
      return 'goldOre';
    case 'raw_diamond':
      return 'rawDiamond';
    case 'ice_crystal':
      return 'iceCrystal';
    case 'ancient_relic':
      return 'ancientRelic';
    case 'firewood':
      return 'firewood';
    case 'pine_planks':
      return 'pinePlanks';
    case 'flour_sack':
      return 'flourSack';
    case 'iron_ingot':
      return 'ironIngot';
    case 'gold_ingot':
      return 'goldIngot';
    case 'fish_stew':
      return 'fishStew';
    case 'smoked_fish':
      return 'smokedFish';
    case 'artisan_bread':
      return 'artisanBread';
    case 'warmth_tea':
      return 'warmthTea';
    case 'fishing_rod':
      return 'fishingRod';
    default:
      return extendedBackendItemToClientIcon(itemId) ?? 'snowTurnip';
  }
}

export interface StoredAccountMeta {
  readonly accountId: string;
  readonly sessionToken: string | null;
  readonly displayName: string;
  readonly homeTownId: string;
  readonly visitingTownId: string;
}

export interface FulfillOrderResult {
  readonly buyerCoinsAfter: number;
  readonly sellerNetFc?: number;
  readonly order: InterTownMarketOrder;
}

export interface CancelOrderResult {
  readonly order?: InterTownMarketOrder;
  readonly refundedCoinsFc: number;
}

export function loadStoredAccountMeta(): StoredAccountMeta {
  const cachedSui = loadCachedSuiWalletSummarySync();

  let accountId =
    cachedSui?.suiAddress ?? sessionStorage.getString(SYNC_KEYS.accountId);

  if (accountId === undefined || accountId.length === 0) {
    const suffix = Math.floor(1000 + Math.random() * 9000);

    accountId = `yeti_${suffix}_${Date.now().toString(36)}`;
    sessionStorage.set(SYNC_KEYS.accountId, accountId);
  }

  const displayName = sanitizePlayerUsername(
    sessionStorage.getString(SYNC_KEYS.displayName),
    'Yeti'
  );

  const homeTownId = sessionStorage.getString(SYNC_KEYS.homeTownId) ?? 'town_1';

  const visitingTownId =
    sessionStorage.getString(SYNC_KEYS.visitingTownId) ?? homeTownId;

  const sessionToken = sessionStorage.getString(SYNC_KEYS.sessionToken) ?? null;

  return {
    accountId,
    sessionToken,
    displayName,
    homeTownId,
    visitingTownId,
  };
}

const cachedSeqByTown = new Map<string, number>();
let cachedOutbox: OutboxCommandEntry[] | null = null;
let outboxDirty = false;
const dirtySeqTowns = new Set<string>();
let persistFlushTimer: ReturnType<typeof setTimeout> | null = null;

function flushSyncPersistenceNow(): void {
  if (persistFlushTimer !== null) {
    clearTimeout(persistFlushTimer);
    persistFlushTimer = null;
  }

  if (dirtySeqTowns.size > 0) {
    for (const townId of dirtySeqTowns) {
      const seq = cachedSeqByTown.get(townId);

      if (seq !== undefined && seq > 0) {
        sessionStorage.set(`${SYNC_KEYS.seqPrefix}${townId}`, seq);
      }
    }

    dirtySeqTowns.clear();
  }

  if (outboxDirty && cachedOutbox !== null) {
    outboxDirty = false;

    if (cachedOutbox.length === 0) {
      sessionStorage.remove(SYNC_KEYS.outbox);
    } else {
      const lines: string[] = [];
      const startIdx = Math.max(0, cachedOutbox.length - 64);

      for (let i = startIdx; i < cachedOutbox.length; i += 1) {
        const e = cachedOutbox[i];

        lines.push(
          `${e.cmdId}|${e.kind}|${e.itemId ?? ''}|${e.qtyDelta}|${e.coinsDelta}`
        );
      }

      sessionStorage.set(SYNC_KEYS.outbox, lines.join('\n'));
    }
  }
}

function scheduleSyncPersistenceFlush(): void {
  if (persistFlushTimer !== null) {
    return;
  }

  persistFlushTimer = setTimeout(() => {
    persistFlushTimer = null;
    flushSyncPersistenceNow();
  }, 1500);
}

export function loadLastTownSeq(townId: string): number {
  const cached = cachedSeqByTown.get(townId);

  if (cached !== undefined) {
    return cached;
  }

  const stored = sessionStorage.getNumber(`${SYNC_KEYS.seqPrefix}${townId}`) ?? 0;

  cachedSeqByTown.set(townId, stored);

  return stored;
}

export function loadLastSyncDiagnostic(): string | null {
  return sessionStorage.getString(SYNC_KEYS.lastDiag) ?? null;
}

function recordSyncDiagnostic(diag: string | null): void {
  if (diag === null || diag.length === 0) {
    sessionStorage.remove(SYNC_KEYS.lastDiag);

    return;
  }

  sessionStorage.set(SYNC_KEYS.lastDiag, diag);

  if (process.env.NODE_ENV !== 'production') {
    console.warn(`[AnvilSync] ${diag}`);
  }
}

export async function authenticateSuiSession(
  initialCoinsFc?: number
): Promise<boolean> {
  if (activeRpcDispatcher !== null) {
    return activeRpcDispatcher.authenticate(initialCoinsFc);
  }

  return false;
}

export function saveLastTownSeq(townId: string, seq: number): void {
  if (seq <= 0) {
    return;
  }

  if (cachedSeqByTown.get(townId) === seq) {
    return;
  }

  cachedSeqByTown.set(townId, seq);
  dirtySeqTowns.add(townId);
  scheduleSyncPersistenceFlush();
}

export function loadOutboxQueue(): OutboxCommandEntry[] {
  if (cachedOutbox !== null) {
    return [...cachedOutbox];
  }

  const raw = sessionStorage.getString(SYNC_KEYS.outbox);

  if (raw === undefined || raw.length === 0) {
    cachedOutbox = [];

    return [];
  }

  const lines = raw.split('\n');
  const entries: OutboxCommandEntry[] = [];

  for (let i = 0; i < lines.length; i += 1) {
    const parts = lines[i].split('|');

    if (parts.length < 5) {
      continue;
    }

    const cmdId = parts[0];
    const kindRaw = parts[1];
    const itemRaw = parts[2];
    const qtyDelta = Number(parts[3]) || 0;
    const coinsDelta = Number(parts[4]) || 0;

    if (
      kindRaw !== 'HARVEST_GAIN' &&
      kindRaw !== 'CRAFT_DELTA' &&
      kindRaw !== 'LOCAL_SELL' &&
      kindRaw !== 'LOCAL_BUY'
    ) {
      continue;
    }

    const itemId = parseBackendPricingItemId(itemRaw);

    entries.push({
      cmdId,
      kind: kindRaw,
      itemId,
      qtyDelta,
      coinsDelta,
    });
  }

  cachedOutbox = entries;

  return [...entries];
}

function saveOutboxQueue(entries: readonly OutboxCommandEntry[]): void {
  cachedOutbox = entries.length > 64 ? entries.slice(-64) : [...entries];
  outboxDirty = true;
  scheduleSyncPersistenceFlush();
}

export function enqueueOutboxCommand(entry: OutboxCommandEntry): number {
  const queue = loadOutboxQueue();

  queue.push(entry);
  saveOutboxQueue(queue);

  return queue.length;
}

export function peekOutboxCommand(
  cmdId: string
): OutboxCommandEntry | undefined {
  const queue = loadOutboxQueue();

  for (let i = 0; i < queue.length; i += 1) {
    if (queue[i].cmdId === cmdId) {
      return queue[i];
    }
  }

  return undefined;
}

export function acknowledgeOutboxCommand(cmdId: string): number {
  const queue = loadOutboxQueue();
  const remaining: OutboxCommandEntry[] = [];

  for (let i = 0; i < queue.length; i += 1) {
    if (queue[i].cmdId !== cmdId) {
      remaining.push(queue[i]);
    }
  }

  saveOutboxQueue(remaining);

  return remaining.length;
}

function mapActionAndTileToStreetNode(
  actionType: string,
  tileX: number,
  tileY: number
): StreetNodeId {
  switch (actionType) {
    case 'FISH_FROZEN_LAKE':
      return 'east_harbor';
    case 'GATHER_FOREST_TIMBER':
    case 'STROLL_FOREST_TRAIL':
      return 'west_sawmill';
    case 'CRAFT_RECIPE_BATCH':
      return tileX < 30 ? 'plaza_north' : 'west_blacksmith';
    case 'BUILD_STRUCTURAL_WORK':
      return 'west_builder';
    case 'BUY_MARKET_GOODS':
    case 'SELL_SURPLUS_GOODS':
      return 'east_main';
    case 'CAST_MAYOR_ELECTION_VOTE':
    case 'DEPOSIT_OR_BORROW_BANK':
      return 'civic_plaza';
    case 'TILL_AND_PLANT_CROP':
    case 'HARVEST_RIPE_CROP':
      return 'south_farm_end';
    case 'GUARD_PATROL_WATCH':
    case 'ARREST_SUSPECT_OUTLAW': {
      const patrolNodes: readonly StreetNodeId[] = [
        'east_main',
        'civic_plaza',
        'plaza_north',
        'west_sawmill',
      ];

      return patrolNodes[Math.abs(tileX + tileY * 3) % patrolNodes.length];
    }

    default: {
      const idx = Math.abs(tileX * 3 + tileY) % STREET_NODE_RING.length;

      return STREET_NODE_RING[idx];
    }
  }
}

export interface IncomingNpcApproachPayload {
  readonly id: string;
  readonly npcId: string;
  readonly villagerIndex: number;
  readonly npcName: string;
  readonly npcRole: string;
  readonly message: string;
  readonly topic: string;
  readonly requestKind:
    | 'CHAT'
    | 'COIN_REQUEST'
    | 'ITEM_REQUEST'
    | 'LOAN_REQUEST'
    | 'DATE_INVITE'
    | 'ADVICE_REQUEST'
    | 'FRIEND_REQUEST'
    | 'FAITH_INVITE'
    | 'BARTER_PROPOSAL';
  readonly offerId?: string;
  readonly barterOffer?: IncomingBarterProposalOffer;
  readonly religionId?: string;
  readonly religionName?: string;
  readonly requestCoinsFc: number;
  readonly requestItemId: string | null;
  readonly requestQty: number;
  readonly loanPrincipalFc?: number;
  readonly loanInterestPct?: number;
  readonly loanPaybackHours?: number;
  readonly loanRepayTotalFc?: number;
  readonly rewardFc: number;
  readonly urgency: 'LOW' | 'MEDIUM' | 'HIGH';
  readonly createdAtMs: number;
}

export interface LiveSyncCallbacks {
  readonly onDirectCanvasIntent: (
    villagerIndex: number,
    targetNode: StreetNodeId,
    isIndoors: boolean,
    durationMs: number,
    serverRoute?: readonly ServerRouteWaypoint[],
    navVersion?: number
  ) => void;
  readonly onConnectionChange: (
    connected: boolean,
    activeTownId: string,
    seq: number,
    outboxCount: number
  ) => void;
  readonly onSaleSettled: (
    itemName: string,
    qty: number,
    netCoinsEarnedFc: number,
    buyerName: string,
    sellerCoinsAfter?: number
  ) => void;
  readonly onRequestOrderDelivered?: (
    itemId: BackendPricingItemId,
    itemName: string,
    qty: number,
    supplierName: string
  ) => void;
  readonly onMarketOrderExpiredRefund?: (
    side: MarketOrderSide,
    itemId: BackendPricingItemId,
    itemName: string,
    qty: number,
    refundedCoinsFc: number,
    liquidCoinsFc?: number
  ) => void;
  readonly onP2pLoanRepaid?: (
    borrowerNpcName: string,
    repaidCoinsFc: number,
    liquidCoinsFc?: number
  ) => void;
  readonly onTownTreasurySync: (treasuryFc: number, taxRatePct: number) => void;
  readonly onTownHeaderSync?: (header: {
    readonly townName: string;
    readonly officeHolder: OfficeHolder;
    readonly officeHolderNpcId: string | null;
    readonly officeHolderName: string;
    readonly playerOccupation?: string;
    readonly playerApprovalPct?: number;
    readonly incumbentApprovalPct?: number;
    readonly mayorContenders: readonly MayorContenderPayload[];
    readonly armyUpgrades?: TownArmyUpgradesMap;
    readonly defenseUpgrades?: TownDefenseUpgradesMap;
  }) => void;
  readonly onNpcRosterSync?: (
    updates: readonly {
      readonly slotIndex: number;
      readonly npcId: string;
      readonly name: string;
      readonly ambitionDrive: NpcAmbitionDrive;
      readonly ambitionLevel: number;
      readonly campaignSupportPct: number;
      readonly coins: number;
    }[]
  ) => void;
  readonly onPaydaySettled?: (payload: {
    readonly ran: boolean;
    readonly treasuryAfterFc: number;
    readonly taxCollectedFc: number;
    readonly wagesPaidFc: number;
    readonly summaryHeadline: string;
    readonly nextPaydayAtMs: number;
  }) => void;
  readonly onCreditSync?: (payload: {
    readonly playerLedger: BackendCreditLedgerPayload | null;
    readonly playerReport?: BackendCreditReportPayload | null;
    readonly npcCredits: readonly BackendNpcCreditRowPayload[];
    readonly liquidCoinsFc?: number;
    readonly backpack?: Readonly<Partial<Record<BackendPricingItemId, number>>>;
    readonly ok?: boolean;
    readonly error?: string;
    readonly townName?: string;
    readonly officeHolder?: OfficeHolder;
    readonly officeHolderNpcId?: string | null;
    readonly officeHolderName?: string;
    readonly playerApprovalPct?: number;
    readonly incumbentApprovalPct?: number;
    readonly mayorContenders?: readonly MayorContenderPayload[];
    readonly lastElectionCycle?: number;
  }) => void;
  readonly onBankActionAck?: (ack: {
    readonly ok: boolean;
    readonly error: string | null;
    readonly nextLiquidCoinsFc: number;
    readonly ledger: BackendCreditLedgerPayload | null;
  }) => void;
  readonly onNpcIntentCredit?: (update: {
    readonly villagerIndex: number;
    readonly coinsAfter: number;
    readonly savingsFc?: number;
  readonly refundedCoinsFc?: number;
  readonly sellerNetFc?: number;
  readonly side?: MarketOrderSide;
    readonly loanDebtFc?: number;
    readonly ambitionDrive?: NpcAmbitionDrive;
    readonly ambitionLevel?: number;
    readonly campaignSupportPct?: number;
  }) => void;
  readonly onPersonaUpdated?: (
    villagerIndex: number,
    overlay: LiveVillagerOverlay
  ) => void;
  readonly onNpcSpawned?: (info: {
    readonly residentialBuildingCount: number;
    readonly housingCapacity: number;
    readonly population: number;
    readonly spawnedCount: number;
  }) => void;
  readonly onGovernanceUpdated?: (
    officeHolder: OfficeHolder,
    lastElectionCycle?: number,
    officeHolderNpcId?: string | null,
    officeHolderName?: string
  ) => void;
  readonly onElectionRejected?: (
    error: string,
    officeHolder?: OfficeHolder
  ) => void;
  readonly onNpcApproachPlayer?: (incoming: IncomingNpcApproachPayload) => void;
  readonly onCrimeEvent?: (event: {
    readonly kind: 'CRIME_ALERT' | 'CRIME_RESOLVED';
    readonly message: string;
    readonly criminalNpcId: string | null;
    readonly criminalName: string;
    readonly criminalRole: string;
    readonly targetKind: 'BANK' | 'MERCHANT';
    readonly targetLabel: string;
    readonly stolenFc: number;
    readonly recoveredFc: number;
    readonly policeName: string | null;
  }) => void;
  readonly onSeasonState?: (state: ServerSeasonStatePayload) => void;
  readonly onEconomySnapshot?: (snapshot: ServerEconomySnapshotPayload) => void;
  readonly onHarvestResult?: (result: ServerHarvestResultPayload) => void;
  readonly onHarvestRejected?: (nodeId: string, readyAtMs: number) => void;
  readonly onWeddingAnnounced?: (wedding: WeddingAnnouncedPayload) => void;
  readonly onNpcConstructionStarted?: (
    construction: NpcConstructionSummary
  ) => void;
  readonly onTownSocialSync?: (snapshot: TownSocialSnapshotPayload) => void;
  readonly onTownFinanceSync?: (
    finance: TownMunicipalFinancePayload,
    summary?: string
  ) => void;
  readonly onVisitorsSync?: (visitors: readonly RemoteVisitorWire[]) => void;
  readonly onTravellersSync?: (payload: TownTravellersSyncPayload) => void;
  readonly onVisitorMoved?: (visitor: RemoteVisitorWire) => void;
  readonly onPlayerAccountHydrate?: (
    account: PlayerAccountHydrationPayload
  ) => void;
  readonly onTownLayoutSync?: (layout: TownLayoutSyncPayload) => void;
  readonly onWorldTimersSync?: (timers: ServerWorldTimersPayload) => void;
  readonly onLaborMarketSync?: (market: ServerLaborMarketPayload) => void;
  readonly onCmdAckBalance?: (
    liquidCoinsFc: number,
    detail?: {
      readonly cmdId: string;
      readonly applied: boolean;
      readonly duplicate: boolean;
      readonly rejected: boolean;
      readonly backpack?: Readonly<Partial<Record<BackendPricingItemId, number>>>;
      readonly outboxEntry?: OutboxCommandEntry;
    }
  ) => void;
  readonly onSocialActionAck?: (ack: {
    readonly ok: boolean;
    readonly summary: string;
  }) => void;
  readonly onTownChannelSnapshot?: (
    posts: readonly TownChannelPostPayload[]
  ) => void;
  readonly onTownChannelPost?: (post: TownChannelPostPayload) => void;
  readonly onTownRaidLockdown?: (payload: {
    readonly townId?: string;
    readonly active: boolean;
    readonly raidId: string;
    readonly battleId?: string | null;
    readonly attackerName: string;
    readonly attackerTownName?: string | null;
    readonly endsAtMs?: number | null;
    readonly shelteredCount?: number;
    readonly defenderCount?: number;
    readonly defenderWon?: boolean;
    readonly announcementBody?: string;
  }) => void;
  readonly onElectionPollSync?: (poll: ElectionPollStatePayload) => void;
  readonly onMiningStateSync?: (state: MiningStatePayload) => void;
  readonly onCrimeReportSync?: (report: TownCrimeReportPayload) => void;
  readonly onPlayerCrimeStateSync?: (state: PlayerCrimeStatePayload) => void;
  readonly onSurvivalSync?: (payload: SurvivalSnapshotPayload) => void;
  readonly onWorkPouchSync?: (payload: WorkPouchSyncPayload) => void;
  readonly onDeathAlert?: (alert: DeathAlertPayload) => void;
  readonly onTownResetComplete?: (payload: TownResetCompletePayload) => void;
  readonly onReconnectExhausted?: () => void;
}

const STREAM_QUEUE_KEY = 'mp.v1.streamQueue';

interface PendingChatWaiter {
  readonly resolve: (res: VillagerChatTurnPayload | null) => void;
  readonly timer: ReturnType<typeof setTimeout>;
}

interface PendingRpcWaiter {
  readonly resolve: (env: WireEnvelope) => void;
  readonly reject: (err: Error) => void;
  readonly timer: ReturnType<typeof setTimeout>;
}

interface OpenWaiter {
  readonly resolve: (ready: boolean) => void;
  readonly timer: ReturnType<typeof setTimeout>;
}

interface RpcStreamDispatcher {
  readonly sendRpc: (
    buildFrame: (reqId: string) => string,
    timeoutMs?: number
  ) => Promise<WireEnvelope>;
  readonly authenticate: (initialCoinsFc?: number) => Promise<boolean>;
}

let activeChatStreamDispatcher:
  | ((input: SendVillagerChatInput) => Promise<VillagerChatTurnPayload | null>)
  | null = null;

let activeRpcDispatcher: RpcStreamDispatcher | null = null;

function loadStreamQueue(): string[] {
  const raw = sessionStorage.getString(STREAM_QUEUE_KEY);

  if (raw === undefined || raw.length === 0) {
    return [];
  }

  return raw.split('\n').filter((line) => line.length > 0);
}

function appendToStreamQueue(serializedFrame: string): void {
  const existing = loadStreamQueue();

  existing.push(serializedFrame);
  const capped = existing.slice(-48);

  sessionStorage.set(STREAM_QUEUE_KEY, capped.join('\n'));
}

export interface RaidStreamDispatcher {
  readonly isConnected: () => boolean;
  readonly hasCapability: (cap: string) => boolean;
  readonly setRaidListeners: (
    onSnapshot: ((snapshot: ServerRaidSnapshotPayload) => void) | null,
    onEnded: ((raidId: string, outcome: ServerRaidOutcomePayload) => void) | null,
    onStarted?:
      | ((
          raidId: string,
          buildings?: readonly ServerRaidBlueprintBuilding[]
        ) => void)
      | null
  ) => void;
  readonly onRaidStarted: (
    listener:
      | ((
          raidId: string,
          buildings?: readonly ServerRaidBlueprintBuilding[]
        ) => void)
      | null
  ) => void;
  readonly adoptServerRaidId: (raidId: string | null) => void;
  readonly getAdoptedServerRaidId: () => string | null;
  readonly sendRaidStart: (
    raidId: string,
    rivalTownId: string,
    warband: readonly { readonly unitKey: ArmyUnitKey; readonly count: number }[],
    officeHolder: OfficeHolder
  ) => boolean;
  readonly sendRaidDeploy: (
    raidId: string,
    unitKey: ArmyUnitKey,
    x: number,
    y: number
  ) => boolean;
  readonly sendRaidOrder: (
    raidId: string,
    orderKey: 'rallyHorn' | 'fishStewDrop' | 'frostMistPotion'
  ) => boolean;
  readonly sendRaidRetreat: (raidId: string) => boolean;
}

let activeRaidStreamDispatcher: RaidStreamDispatcher | null = null;

export function getActiveRaidStreamDispatcher(): RaidStreamDispatcher | null {
  return activeRaidStreamDispatcher;
}

const MAX_RECONNECT_ATTEMPTS = 8;
const WS_HEARTBEAT_INTERVAL_MS = 25_000;
const WS_HEARTBEAT_TIMEOUT_MS = 38_000;
const WS_BACKPRESSURE_LIMIT_BYTES = 64_000;

export class AnvilMultiplexedSyncClient {
  private ws: WebSocket | null = null;
  private reconnectTimer: ReturnType<typeof setTimeout> | null = null;
  private heartbeatTimer: ReturnType<typeof setInterval> | null = null;
  private lastServerActivityMs = 0;
  private readonly lastChatInventoryDigestByNpc = new Map<string, string>();
  private stopped = false;
  private initialCoinsFc = 180;
  private pendingAuthPromise: Promise<boolean> | null = null;
  private backoffMs = 1200;
  private reconnectAttempts = 0;
  private authBlocked = false;
  private isAppBackgrounded = false;
  private appStateSub: { remove: () => void } | null = null;
  private activeTownId: string;
  private readonly callbacks: LiveSyncCallbacks;
  private readonly overlays = new Map<number, LiveVillagerOverlay>();
  private readonly pendingChats = new Map<string, PendingChatWaiter>();
  private readonly pendingRpcs = new Map<string, PendingRpcWaiter>();
  private readonly openWaiters: OpenWaiter[] = [];
  private chatReqSeq = 1;
  private rpcReqSeq = 1;

  private readonly chatDispatcher = (
    input: SendVillagerChatInput
  ): Promise<VillagerChatTurnPayload | null> =>
    this.isConnected ? this.sendChatStream(input) : Promise.resolve(null);

  private readonly rpcDispatcher: RpcStreamDispatcher = {
    sendRpc: (buildFrame, timeoutMs) => this.sendRpcFrame(buildFrame, timeoutMs),
    authenticate: (initialCoins) => this.authenticateOverActiveSocket(initialCoins),
  };

  private readonly raidDispatcher: RaidStreamDispatcher = {
    isConnected: () => this.isConnected,
    hasCapability: (cap) => this.hasCapability(cap),
    setRaidListeners: (onSnapshot, onEnded, onStarted) => {
      this.setRaidListeners(onSnapshot, onEnded, onStarted);
    },
    onRaidStarted: (listener) => {
      this.onRaidStarted(listener);
    },
    adoptServerRaidId: (raidId) => {
      this.adoptServerRaidId(raidId);
    },
    getAdoptedServerRaidId: () => this.activeServerRaidId,
    sendRaidStart: (raidId, rivalTownId, warband, officeHolder) =>
      this.sendRaidStart(raidId, rivalTownId, warband, officeHolder),
    sendRaidDeploy: (raidId, unitKey, x, y) =>
      this.sendRaidDeploy(raidId, unitKey, x, y),
    sendRaidOrder: (raidId, orderKey) => this.sendRaidOrder(raidId, orderKey),
    sendRaidRetreat: (raidId) => this.sendRaidRetreat(raidId),
  };

  constructor(callbacks: LiveSyncCallbacks) {
    const meta = loadStoredAccountMeta();

    this.activeTownId = meta.visitingTownId;
    this.callbacks = callbacks;
  }

  public get currentTownId(): string {
    return this.activeTownId;
  }

  public get isConnected(): boolean {
    return this.ws !== null && this.ws.readyState === WebSocket.OPEN;
  }

  private readonly serverCapabilities = new Set<string>();
  private raidSnapshotListener:
    | ((snapshot: ServerRaidSnapshotPayload) => void)
    | null = null;
  private raidEndedListener:
    | ((raidId: string, outcome: ServerRaidOutcomePayload) => void)
    | null = null;
  private raidStartedListener:
    | ((
        raidId: string,
        buildings?: readonly ServerRaidBlueprintBuilding[]
      ) => void)
    | null = null;
  private activeServerRaidId: string | null = null;

  public hasCapability(cap: string): boolean {
    return this.serverCapabilities.has(cap);
  }

  public setRaidListeners(
    onSnapshot: ((snapshot: ServerRaidSnapshotPayload) => void) | null,
    onEnded: ((raidId: string, outcome: ServerRaidOutcomePayload) => void) | null,
    onStarted?:
      | ((
          raidId: string,
          buildings?: readonly ServerRaidBlueprintBuilding[]
        ) => void)
      | null
  ): void {
    this.raidSnapshotListener = onSnapshot;
    this.raidEndedListener = onEnded;

    if (onStarted !== undefined) {
      this.raidStartedListener = onStarted;
    } else if (onSnapshot === null && onEnded === null) {
      this.raidStartedListener = null;
      this.activeServerRaidId = null;
    }
  }

  public onRaidStarted(
    listener:
      | ((
          raidId: string,
          buildings?: readonly ServerRaidBlueprintBuilding[]
        ) => void)
      | null
  ): void {
    this.raidStartedListener = listener;
  }

  public adoptServerRaidId(raidId: string | null): void {
    this.activeServerRaidId = raidId;
  }

  public sendSyncWorldLayout(
    buildings: readonly {
      readonly id: string;
      readonly blockX: number;
      readonly blockY: number;
      readonly spriteKey: string;
      readonly drawWidth: number;
      readonly facing?: number | string;
    }[],
    tiles: readonly { readonly x: number; readonly y: number; readonly kind: string }[],
    serverVersion: number,
    props?: readonly SyncedPropLayout[]
  ): boolean {
    return this.sendOrQueueStreamFrame(
      JSON.stringify({
        type: 'SYNC_WORLD_LAYOUT',
        buildings,
        tiles,
        props,
        serverVersion,
      }),
      false
    );
  }

  public sendSyncWorldLayoutDelta(
    addedTiles: readonly { readonly x: number; readonly y: number; readonly kind: string }[],
    removedTiles: readonly { readonly x: number; readonly y: number }[],
    serverVersion: number,
    propDelta?: {
      readonly addedProps?: readonly SyncedPropLayout[];
      readonly removedPropIds?: readonly string[];
    }
  ): boolean {
    if (this.hasSocketBackpressure()) {
      return false;
    }

    return this.sendOrQueueStreamFrame(
      JSON.stringify({
        type: 'SYNC_WORLD_LAYOUT_DELTA',
        addedTiles,
        removedTiles,
        addedProps: propDelta?.addedProps,
        removedPropIds: propDelta?.removedPropIds,
        serverVersion,
      }),
      false
    );
  }

  private hasSocketBackpressure(): boolean {
    return (
      this.ws !== null &&
      this.ws.readyState === WebSocket.OPEN &&
      (this.ws.bufferedAmount ?? 0) >= WS_BACKPRESSURE_LIMIT_BYTES
    );
  }

  private stopHeartbeat(): void {
    if (this.heartbeatTimer !== null) {
      clearInterval(this.heartbeatTimer);
      this.heartbeatTimer = null;
    }
  }

  private startHeartbeat(socket: WebSocket): void {
    this.stopHeartbeat();
    this.lastServerActivityMs = Date.now();

    this.heartbeatTimer = setInterval(() => {
      if (this.ws !== socket || socket.readyState !== WebSocket.OPEN) {
        this.stopHeartbeat();

        return;
      }

      const now = Date.now();

      if (now - this.lastServerActivityMs > WS_HEARTBEAT_TIMEOUT_MS) {
        this.stopHeartbeat();

        try {
          socket.close();
        } catch {
          // Ignore close error
        }

        return;
      }

      if (!this.hasSocketBackpressure()) {
        try {
          socket.send(JSON.stringify({ type: 'PING', ts: now }));
        } catch {
          // Handled on close
        }
      }
    }, WS_HEARTBEAT_INTERVAL_MS);
  }

  public sendRaidStart(
    raidId: string,
    rivalTownId: string,
    warband: readonly {
      readonly unitKey: ArmyUnitKey;
      readonly count: number;
    }[],
    officeHolder: OfficeHolder
  ): boolean {
    return this.sendOrQueueStreamFrame(
      JSON.stringify({
        type: 'RAID_START',
        raidId,
        rivalTownId,
        warband,
        officeHolder,
      }),
      false
    );
  }

  public sendRaidDeploy(
    raidId: string,
    unitKey: ArmyUnitKey,
    x: number,
    y: number
  ): boolean {
    return this.sendOrQueueStreamFrame(
      JSON.stringify({
        type: 'RAID_DEPLOY',
        raidId,
        unitKey,
        x,
        y,
      }),
      false
    );
  }

  public sendRaidOrder(
    raidId: string,
    orderKey: 'rallyHorn' | 'fishStewDrop' | 'frostMistPotion'
  ): boolean {
    return this.sendOrQueueStreamFrame(
      JSON.stringify({
        type: 'RAID_ORDER',
        raidId,
        orderKey,
      }),
      false
    );
  }

  public sendRaidRetreat(raidId: string): boolean {
    return this.sendOrQueueStreamFrame(
      JSON.stringify({
        type: 'RAID_RETREAT',
        raidId,
      }),
      false
    );
  }

  public sendTileTimerAction(
    type: 'PLANT' | 'TILL' | 'SHOVEL' | 'CHOP',
    x: number,
    y: number,
    tileKind?: string
  ): boolean {
    return this.sendOrQueueStreamFrame(
      JSON.stringify({
        type,
        x,
        y,
        tileKind,
      }),
      true
    );
  }

  public sendHarvestNode(nodeId: string, cmdId: string): boolean {
    return this.sendOrQueueStreamFrame(
      JSON.stringify({
        type: 'HARVEST',
        nodeId,
        cmdId,
      }),
      true
    );
  }

  public getVillagerOverlay(
    villagerIndex: number
  ): LiveVillagerOverlay | undefined {
    return this.overlays.get(villagerIndex);
  }

  public setVillagerPersona(
    villagerIndex: number,
    persona: LivePersonaSummary
  ): void {
    const prev = this.overlays.get(villagerIndex);

    const updated: LiveVillagerOverlay = {
      backendNpcId: persona.npcId,
      thought: prev?.thought ?? persona.backstory,
      speech: prev?.speech ?? null,
      coinsAfter: prev?.coinsAfter ?? 180,
      actionType: prev?.actionType ?? 'IDLE_BREATHE',
      isIndoors: prev?.isIndoors ?? false,
      persona,
    };

    this.overlays.set(villagerIndex, updated);
    this.callbacks.onPersonaUpdated?.(villagerIndex, updated);
  }

  public async start(initialCoinsFc: number): Promise<void> {
    this.stopped = false;
    this.authBlocked = false;
    this.reconnectAttempts = 0;
    this.backoffMs = 1200;
    this.initialCoinsFc = initialCoinsFc;
    activeRaidStreamDispatcher = this.raidDispatcher;
    activeRpcDispatcher = this.rpcDispatcher;
    activeChatStreamDispatcher = this.chatDispatcher;

    if (this.appStateSub === null) {
      this.appStateSub = AppState.addEventListener(
        'change',
        (nextState: AppStateStatus) => {
          const goingBackground = nextState !== 'active';

          if (goingBackground) {
            this.isAppBackgrounded = true;
            this.stopHeartbeat();

            if (this.reconnectTimer !== null) {
              clearTimeout(this.reconnectTimer);
              this.reconnectTimer = null;
            }

            return;
          }

          const wasBackgrounded = this.isAppBackgrounded;

          this.isAppBackgrounded = false;

          if (wasBackgrounded && !this.stopped && !this.authBlocked) {
            if (this.ws === null) {
              this.reconnectAttempts = 0;
              this.backoffMs = 1200;
              this.openSocket();
            } else if (this.ws.readyState === WebSocket.OPEN) {
              this.startHeartbeat(this.ws);
            }
          }
        }
      );
    }

    await ensureLocalSuiWallet();
    this.openSocket();
  }

  public manualReconnect(): void {
    if (this.stopped) {
      return;
    }

    this.authBlocked = false;
    this.reconnectAttempts = 0;
    this.backoffMs = 1200;

    if (this.reconnectTimer !== null) {
      clearTimeout(this.reconnectTimer);
      this.reconnectTimer = null;
    }

    if (this.ws === null) {
      this.openSocket();
    }
  }

  public stop(): void {
    this.stopped = true;
    this.stopHeartbeat();

    if (this.appStateSub !== null) {
      this.appStateSub.remove();
      this.appStateSub = null;
    }

    if (activeRaidStreamDispatcher === this.raidDispatcher) {
      activeRaidStreamDispatcher = null;
    }

    if (activeRpcDispatcher === this.rpcDispatcher) {
      activeRpcDispatcher = null;
    }

    if (activeChatStreamDispatcher === this.chatDispatcher) {
      activeChatStreamDispatcher = null;
    }

    for (let i = 0; i < this.openWaiters.length; i += 1) {
      clearTimeout(this.openWaiters[i].timer);
      this.openWaiters[i].resolve(false);
    }

    this.openWaiters.length = 0;

    for (const [, waiter] of this.pendingChats) {
      clearTimeout(waiter.timer);
      waiter.resolve(null);
    }

    this.pendingChats.clear();

    for (const [, rpcWaiter] of this.pendingRpcs) {
      clearTimeout(rpcWaiter.timer);
      rpcWaiter.reject(new Error('WebSocket sync client stopped'));
    }

    this.pendingRpcs.clear();

    if (this.reconnectTimer !== null) {
      clearTimeout(this.reconnectTimer);
      this.reconnectTimer = null;
    }

    flushSyncPersistenceNow();

    if (this.ws !== null) {
      this.ws.onopen = null;
      this.ws.onmessage = null;
      this.ws.onerror = null;
      this.ws.onclose = null;
      this.ws.close();
      this.ws = null;
    }
  }

  public dispatchOptimisticCommand(entry: OutboxCommandEntry): void {
    const pendingCount = enqueueOutboxCommand(entry);

    if (this.ws !== null && this.ws.readyState === WebSocket.OPEN) {
      this.sendOutboxEntryOverSocket(entry);
    } else {
      this.callbacks.onConnectionChange(
        false,
        this.activeTownId,
        loadLastTownSeq(this.activeTownId),
        pendingCount
      );
    }
  }

  public switchTown(nextTownId: string): void {
    this.activeTownId = nextTownId;
    sessionStorage.set(SYNC_KEYS.visitingTownId, nextTownId);

    if (this.ws !== null && this.ws.readyState === WebSocket.OPEN) {
      this.ws.send(
        JSON.stringify({
          type: 'SWITCH_TOWN',
          townId: nextTownId,
          lastSeq: loadLastTownSeq(nextTownId),
        })
      );
    }
  }

  private sendOrQueueStreamFrame(frameJson: string, queueWhenOffline: boolean): boolean {
    if (this.ws !== null && this.ws.readyState === WebSocket.OPEN) {
      this.ws.send(frameJson);

      return true;
    }

    if (queueWhenOffline) {
      appendToStreamQueue(frameJson);
    }

    return false;
  }

  /** Streams the player's chosen Town Name + startup initialization (`START_TOWN`) over WebSocket. */
  public sendStartTownStream(
    townName: string,
    townId?: string,
    founderName?: string
  ): boolean {
    const targetTownId = townId ?? this.activeTownId;

    if (targetTownId.length > 0 && targetTownId !== this.activeTownId) {
      this.activeTownId = targetTownId;
      sessionStorage.set(SYNC_KEYS.visitingTownId, targetTownId);
    }

    return this.sendOrQueueStreamFrame(
      JSON.stringify({
        type: 'START_TOWN',
        townId: targetTownId,
        townName: townName.trim().slice(0, 48),
        founderName,
        startingRole: loadStartingFateKey() ?? undefined,
        lastSeq: loadLastTownSeq(targetTownId),
      }),
      true
    );
  }

  private lastPlayerPosTx = -1;
  private lastPlayerPosTy = -1;
  private lastPlayerPosSentAtMs = 0;

  /** Streams the player's current 64x64 town tile coordinates (throttled & deduped) so autonomous NPCs can walk up and talk. */
  public sendPlayerPositionStream(
    tileX: number,
    tileY: number,
    displayName?: string
  ): boolean {
    if (this.ws === null || this.ws.readyState !== WebSocket.OPEN) {
      return false;
    }

    const tx = Math.max(0, Math.min(63, Math.round(tileX)));
    const ty = Math.max(0, Math.min(63, Math.round(tileY)));
    const now = Date.now();

    if (
      tx === this.lastPlayerPosTx &&
      ty === this.lastPlayerPosTy &&
      now - this.lastPlayerPosSentAtMs < 15_000
    ) {
      return false;
    }

    if (now - this.lastPlayerPosSentAtMs < 1200 || this.hasSocketBackpressure()) {
      return false;
    }

    try {
      this.ws.send(
        JSON.stringify({
          type: 'PLAYER_POSITION',
          tx,
          ty,
          displayName,
        })
      );
      this.lastPlayerPosTx = tx;
      this.lastPlayerPosTy = ty;
      this.lastPlayerPosSentAtMs = now;

      return true;
    } catch {
      return false;
    }
  }

  /** Requests fresh player + NPC credit scores over the open WebSocket stream (0 HTTP overhead). */
  public requestCreditSyncStream(playerCoins: number): boolean {
    return this.sendOrQueueStreamFrame(
      JSON.stringify({
        type: 'SYNC_CREDIT',
        playerCoins: Math.max(0, Math.round(playerCoins)),
      }),
      false
    );
  }

  /** Streams a player Valley Bank action (`DEPOSIT`/`WITHDRAW`/`BORROW`/`REPAY`) over WebSocket. */
  public sendBankActionStream(
    action: 'DEPOSIT' | 'WITHDRAW' | 'BORROW' | 'REPAY',
    amountFc: number,
    currentLiquidCoinsFc: number
  ): boolean {
    return this.sendOrQueueStreamFrame(
      JSON.stringify({
        type: 'BANK_ACTION',
        action,
        amountFc: Math.max(1, Math.floor(amountFc)),
        currentLiquidCoinsFc: Math.max(0, Math.round(currentLiquidCoinsFc)),
      }),
      true
    );
  }

  public isSocketOpen(): boolean {
    return this.ws !== null && this.ws.readyState === WebSocket.OPEN;
  }

  /** Requests server-authoritative 6h business payroll & supply-chain settlement. */
  public sendRunPaydayCycle(): boolean {
    return this.sendOrQueueStreamFrame(
      JSON.stringify({
        type: 'RUN_PAYDAY_CYCLE',
        townId: this.activeTownId,
      }),
      false
    );
  }

  /** Streams an NPC bank cycle trigger over WebSocket (server broadcasts `TOWN_CREDIT_SYNC`). */
  public sendRunNpcBankCycleStream(playerCoins: number): boolean {
    return this.sendOrQueueStreamFrame(
      JSON.stringify({
        type: 'RUN_NPC_BANK_CYCLE',
        playerCoins: Math.max(0, Math.round(playerCoins)),
      }),
      false
    );
  }

  /** Streams a newly built residential Cottage over WebSocket (grows NPCs on server). */
  public sendBuildResidentialStream(building: {
    readonly buildingId: string;
    readonly name: string;
    readonly doorTileX: number;
    readonly doorTileY: number;
  }): boolean {
    return this.sendOrQueueStreamFrame(
      JSON.stringify({
        type: 'BUILD_RESIDENTIAL',
        buildingId: building.buildingId,
        name: building.name,
        doorTileX: building.doorTileX,
        doorTileY: building.doorTileY,
      }),
      true
    );
  }

  /** Streams a Summer-only election ballot over WebSocket (approval is derived authoritatively on the server). */
  public sendHoldElectionStream(
    _ignoredApprovalPct: number,
    season: 'WINTER' | 'SUMMER',
    cycleIndex: number
  ): boolean {
    return this.sendOrQueueStreamFrame(
      JSON.stringify({
        type: 'HOLD_ELECTION',
        season,
        cycleIndex,
      }),
      true
    );
  }

  /** Sends a server-authoritative `CRAFT_ITEM` RPC and resolves with the updated backpack. */
  public async sendCraftItemRpc(
    recipeId: string
  ): Promise<{
    readonly ok: boolean;
    readonly error?: string;
    readonly liquidCoinsFc?: number;
    readonly backpack?: Readonly<Partial<Record<BackendPricingItemId, number>>>;
  }> {
    try {
      const env = await this.sendRpcFrame((reqId) =>
        JSON.stringify({
          type: 'CRAFT_ITEM',
          reqId,
          recipeId,
        })
      );

      return {
        ok: env.ok === true,
        error: env.error,
        liquidCoinsFc: env.liquidCoinsFc,
        backpack: env.backpack,
      };
    } catch (err) {
      return {
        ok: false,
        error: err instanceof Error ? err.message : 'Crafting unavailable offline.',
      };
    }
  }

  /** Streams a Player <-> NPC coin/trade delta over WebSocket so backend NPC & Player credit stay synced. */
  public sendNpcTradeDeltaStream(
    npcSlotIndex: number,
    playerCoinsDelta: number,
    villagerCoinsDelta: number,
    currentLiquidCoinsFc: number,
    extra?: {
      readonly npcId?: string;
      readonly name?: string;
      readonly offerId?: string;
      readonly loanInterestPct?: number;
      readonly loanPaybackHours?: number;
      readonly loanRepayTotalFc?: number;
      readonly loanReason?: string;
    },
  ): boolean {
    return this.sendOrQueueStreamFrame(
      JSON.stringify({
        type: 'NPC_TRADE_DELTA',
        npcSlotIndex,
        npcId: extra?.npcId,
        name: extra?.name,
        playerCoinsDelta,
        villagerCoinsDelta,
        currentLiquidCoinsFc: Math.max(0, Math.round(currentLiquidCoinsFc)),
        offerId: extra?.offerId,
        loanInterestPct: extra?.loanInterestPct,
        loanPaybackHours: extra?.loanPaybackHours,
        loanRepayTotalFc: extra?.loanRepayTotalFc,
        loanReason: extra?.loanReason,
      }),
      true
    );
  }

  /** Streams a citizen persona lookup (`GET_PERSONA` -> `NPC_PERSONA_UPDATED`) over WebSocket. */
  public requestPersonaStream(backendNpcId: string): boolean {
    return this.sendOrQueueStreamFrame(
      JSON.stringify({
        type: 'GET_PERSONA',
        npcId: backendNpcId,
      }),
      false
    );
  }

  /** Streams a player social action (friendship, dating, marriage proposal, or welcoming offspring). */
  public sendSocialActionStream(
    type:
      | 'MAKE_FRIEND'
      | 'START_RELATIONSHIP'
      | 'PROPOSE_MARRIAGE'
      | 'HAVE_OFFSPRING',
    npcId: string,
    buildingId?: string,
    name?: string,
  ): boolean {
    return this.sendOrQueueStreamFrame(
      JSON.stringify({
        type,
        npcId,
        name,
        buildingId,
      }),
      true
    );
  }

  /** Mayor borrows Frost Coins from Valley Bank into Town Treasury. */
  public sendTownBorrowLoan(
    amountFc: number,
    purpose: MunicipalLoanPurpose
  ): boolean {
    return this.sendOrQueueStreamFrame(
      JSON.stringify({
        type: 'TOWN_BORROW_LOAN',
        amountFc: Math.max(25, Math.round(amountFc)),
        purpose,
      }),
      true
    );
  }

  /** Mayor repays active municipal loan from Town Treasury to Valley Bank. */
  public sendTownRepayLoan(amountFc: number): boolean {
    return this.sendOrQueueStreamFrame(
      JSON.stringify({
        type: 'TOWN_REPAY_LOAN',
        amountFc: Math.max(1, Math.round(amountFc)),
      }),
      true
    );
  }

  /** Mayor sets a per-commodity subsidy percentage (0%..100%) funded by Town Treasury. */
  public sendSetItemSubsidy(
    itemId: BackendPricingItemId,
    subsidyPct: number
  ): boolean {
    return this.sendOrQueueStreamFrame(
      JSON.stringify({
        type: 'SET_ITEM_SUBSIDY',
        itemId,
        subsidyPct: Math.max(0, Math.min(100, Math.round(subsidyPct))),
      }),
      true
    );
  }

  /** Requests server-authoritative municipal Treasury finance & live civic telemetry. */
  public requestTownFinanceStream(): boolean {
    return this.sendOrQueueStreamFrame(
      JSON.stringify({
        type: 'GET_TOWN_FINANCE',
        townId: this.activeTownId,
      }),
      false
    );
  }

  /** Requests server-authoritative NPC job assignments & next payday timestamp. */
  public requestLaborMarketStream(): boolean {
    return this.sendOrQueueStreamFrame(
      JSON.stringify({
        type: 'GET_LABOR_MARKET',
        townId: this.activeTownId,
      }),
      false
    );
  }

  /** Builds a personal business or town defense funded by the player's OWN Frost Coins (not Town Treasury). */
  public sendBuildPersonalBusiness(
    buildingKind: BuilderBuildingKind,
    blockX?: number,
    blockY?: number
  ): boolean {
    return this.sendOrQueueStreamFrame(
      JSON.stringify({
        type: 'BUILD_PERSONAL_BUSINESS',
        buildingKind,
        blockX,
        blockY,
      }),
      true
    );
  }

  /** Owner-only explicit worker hire for a business. */
  public sendHireWorker(buildingId: string, npcId: string): boolean {
    return this.sendOrQueueStreamFrame(
      JSON.stringify({
        type: 'HIRE_WORKER',
        buildingId,
        npcId,
      }),
      true
    );
  }

  /** Owner-only explicit worker dismissal for a business. */
  public sendFireWorker(buildingId: string, npcId: string): boolean {
    return this.sendOrQueueStreamFrame(
      JSON.stringify({
        type: 'FIRE_WORKER',
        buildingId,
        npcId,
      }),
      true
    );
  }

  /** Owner-only business wage markup update (-20% .. +60%). */
  public sendSetBusinessWage(
    buildingId: string,
    wageMarkupPct: number
  ): boolean {
    return this.sendOrQueueStreamFrame(
      JSON.stringify({
        type: 'SET_BUSINESS_WAGE',
        buildingId,
        wageMarkupPct: Math.max(-20, Math.min(60, Math.round(wageMarkupPct))),
      }),
      true
    );
  }

  /** Owner-only claim of accrued business profits into personal wallet. */
  public sendClaimBusinessProfit(buildingId: string): boolean {
    return this.sendOrQueueStreamFrame(
      JSON.stringify({
        type: 'CLAIM_BUSINESS_PROFIT',
        buildingId,
      }),
      true
    );
  }

  /** Broadcasts the player's live tile position to other players in the same town. */
  public sendVisitorMove(tileX: number, tileY: number): boolean {
    return this.sendOrQueueStreamFrame(
      JSON.stringify({
        type: 'VISITOR_MOVE',
        tx: Math.round(tileX),
        ty: Math.round(tileY),
      }),
      false
    );
  }

  /** Streams 1-on-1 villager dialogue & swap verification (`NPC_CHAT` -> `NPC_CHAT_REPLY`) over WebSocket. */
  public sendChatStream(
    input: SendVillagerChatInput
  ): Promise<VillagerChatTurnPayload | null> {
    if (this.ws === null || this.ws.readyState !== WebSocket.OPEN) {
      return Promise.resolve(null);
    }

    const reqId = `chat_${Date.now()}_${this.chatReqSeq}`;

    this.chatReqSeq += 1;

    return new Promise((resolve) => {
      const timer = setTimeout(() => {
        this.pendingChats.delete(reqId);
        resolve(null);
      }, 15_000);

      this.pendingChats.set(reqId, { resolve, timer });

      // Send inventory snapshot only when changed & cap client history to 4 turns (<= 2 KB wire budget)
      const invDigest = `${input.villagerCoins}:${input.playerCoins}:${input.villagerInventory
        .map((e) => `${e.item}=${e.qty}`)
        .join(',')}|${input.playerInventory.map((e) => `${e.item}=${e.qty}`).join(',')}`;

      const prevDigest = this.lastChatInventoryDigestByNpc.get(
        input.backendNpcId
      );

      const inventoryChanged = prevDigest !== invDigest;

      if (inventoryChanged) {
        this.lastChatInventoryDigestByNpc.set(input.backendNpcId, invDigest);
      }

      const compactHistory = input.history.slice(-4);

      this.ws?.send(
        JSON.stringify({
          type: 'NPC_CHAT',
          reqId,
          npcId: input.backendNpcId,
          payload: {
            villagerName: input.villagerName,
            villagerRole: input.villagerRole,
            villagerPersonality: input.villagerPersonality,
            villagerAmbitionDrive: input.villagerAmbitionDrive,
            villagerAmbitionLevel: input.villagerAmbitionLevel,
            villagerCampaignSupportPct: input.villagerCampaignSupportPct,
            villagerCoins: input.villagerCoins,
            villagerCreditScore: input.villagerCreditScore,
            villagerInventory: inventoryChanged ? input.villagerInventory : [],
            playerCoins: input.playerCoins,
            playerCreditScore: input.playerCreditScore,
            playerInventory: inventoryChanged ? input.playerInventory : [],
            playerMessage: input.playerMessage,
            history: compactHistory,
            proposedBarter: input.proposedBarter,
          },
        })
      );
    });
  }

  private waitForSocketOpen(timeoutMs = 3500): Promise<boolean> {
    if (this.ws !== null && this.ws.readyState === WebSocket.OPEN) {
      return Promise.resolve(true);
    }

    if (
      this.ws === null ||
      this.ws.readyState !== WebSocket.CONNECTING ||
      this.stopped
    ) {
      return Promise.resolve(false);
    }

    return new Promise((resolve) => {
      let settled = false;
      let timer: ReturnType<typeof setTimeout> | undefined;

      const finish = (ready: boolean): void => {
        if (settled) {
          return;
        }

        settled = true;

        if (timer !== undefined) {
          clearTimeout(timer);
        }

        resolve(ready);
      };

      const waiter: OpenWaiter = {
        resolve: finish,
        timer: setTimeout(() => {
          const idx = this.openWaiters.indexOf(waiter);

          if (idx >= 0) {
            this.openWaiters.splice(idx, 1);
          }

          finish(false);
        }, timeoutMs),
      };

      timer = waiter.timer;
      this.openWaiters.push(waiter);
    });
  }

  public async sendRpcFrame(
    buildFrame: (reqId: string) => string,
    timeoutMs = 10_000
  ): Promise<WireEnvelope> {
    if (this.ws === null || this.ws.readyState !== WebSocket.OPEN) {
      const becameReady = await this.waitForSocketOpen(3500);

      if (
        !becameReady ||
        this.ws === null ||
        this.ws.readyState !== WebSocket.OPEN
      ) {
        throw new Error('Live stream offline — reconnect to continue.');
      }
    }

    const reqId = `rpc_${Date.now()}_${this.rpcReqSeq}`;

    this.rpcReqSeq += 1;
    const frameJson = buildFrame(reqId);

    return new Promise((resolve, reject) => {
      const timer = setTimeout(() => {
        this.pendingRpcs.delete(reqId);
        reject(new Error('Stream request timed out'));
      }, timeoutMs);

      this.pendingRpcs.set(reqId, { resolve, reject, timer });
      this.ws?.send(frameJson);
    });
  }

  public async authenticateOverActiveSocket(
    initialCoinsFc?: number
  ): Promise<boolean> {
    if (this.pendingAuthPromise !== null) {
      return this.pendingAuthPromise;
    }

    const coins = initialCoinsFc ?? this.initialCoinsFc;

    const task = (async (): Promise<boolean> => {
      const wallet = await ensureLocalSuiWallet();
      const meta = loadStoredAccountMeta();

      try {
        const challengeEnv = await this.sendRpcFrame((reqId) =>
          JSON.stringify({
            type: 'AUTH_CHALLENGE',
            reqId,
            suiAddress: wallet.suiAddress,
          })
        );

        if (
          challengeEnv.packetType !== 'AUTH_CHALLENGE' ||
          challengeEnv.messageToSign === undefined
        ) {
          recordSyncDiagnostic(
            challengeEnv.error ?? 'Sui auth challenge failed over stream'
          );

          return false;
        }

        const signed = await signPersonalChallengeWithLocalWallet(
          challengeEnv.messageToSign
        );

        const verifyEnv = await this.sendRpcFrame((reqId) =>
          JSON.stringify({
            type: 'AUTH_VERIFY',
            reqId,
            suiAddress: signed.suiAddress,
            signature: signed.signature,
            displayName: meta.displayName,
            homeTownId: meta.homeTownId,
            initialCoinsFc: coins,
          })
        );

        if (
          verifyEnv.packetType !== 'AUTH_VERIFIED' ||
          verifyEnv.verified !== true ||
          verifyEnv.sessionToken === undefined ||
          verifyEnv.account === undefined
        ) {
          recordSyncDiagnostic(
            verifyEnv.error ?? 'Sui signature verification rejected over stream'
          );

          return false;
        }

        sessionStorage.set(SYNC_KEYS.sessionToken, verifyEnv.sessionToken);
        sessionStorage.set(SYNC_KEYS.accountId, verifyEnv.account.accountId);
        markSuiAuthVerified(true);
        this.authBlocked = false;
        recordSyncDiagnostic(null);

        if (
          verifyEnv.account.backpack !== undefined ||
          verifyEnv.account.authorityRank !== undefined ||
          verifyEnv.authorityRank !== undefined
        ) {
          this.callbacks.onPlayerAccountHydrate?.({
            accountId: verifyEnv.account.accountId,
            displayName: verifyEnv.account.displayName,
            homeTownId: verifyEnv.account.homeTownId,
            liquidCoinsFc: verifyEnv.account.liquidCoinsFc,
            authorityRank:
              verifyEnv.account.authorityRank ?? verifyEnv.authorityRank,
            backpack: verifyEnv.account.backpack ?? {},
          });
        }

        this.emitActiveRaidLockdownIfPresent(verifyEnv);

        return true;
      } catch (err) {
        const reason = err instanceof Error ? err.message : 'Stream auth offline';

        recordSyncDiagnostic(`Stream auth deferred (${reason})`);

        return false;
      }
    })();

    this.pendingAuthPromise = task;

    try {
      return await task;
    } finally {
      this.pendingAuthPromise = null;
    }
  }

  public async reconnectWithWallet(initialCoinsFc: number): Promise<void> {
    this.stop();
    await this.start(initialCoinsFc);
  }

  private flushQueuedFrames(socket: WebSocket): void {
    if (socket.readyState !== WebSocket.OPEN) {
      return;
    }

    const queue = loadOutboxQueue();

    if (queue.length > 1) {
      socket.send(
        JSON.stringify({
          type: 'PLAYER_CMD_BATCH',
          commands: queue.map((entry) => ({
            cmdId: entry.cmdId,
            kind: entry.kind,
            itemId: entry.itemId,
            qtyDelta: entry.qtyDelta,
            coinsDelta: entry.coinsDelta,
          })),
        })
      );
    } else if (queue.length === 1) {
      this.sendOutboxEntryOverSocket(queue[0]);
    }

    const pendingFrames = loadStreamQueue();

    if (pendingFrames.length > 0) {
      sessionStorage.remove(STREAM_QUEUE_KEY);

      for (let i = 0; i < pendingFrames.length; i += 1) {
        socket.send(pendingFrames[i]);
      }
    }
  }

  private openSocket(): void {
    if (this.stopped) {
      return;
    }

    if (
      this.ws !== null &&
      (this.ws.readyState === WebSocket.OPEN ||
        this.ws.readyState === WebSocket.CONNECTING)
    ) {
      return;
    }

    const meta = loadStoredAccountMeta();
    const wsBase = resolveBackendWsBaseUrl();
    const lastSeq = loadLastTownSeq(this.activeTownId);

    const tokenPart =
      meta.sessionToken !== null
        ? `&token=${encodeURIComponent(meta.sessionToken)}`
        : "";

    const url = `${wsBase}/ws?townId=${encodeURIComponent(this.activeTownId)}${tokenPart}&lastSeq=${lastSeq}`;

    try {
      const socket = new WebSocket(url);

      this.ws = socket;

      socket.onopen = () => {
        if (this.ws !== socket) {
          socket.close();

          return;
        }

        this.backoffMs = 1200;
        this.reconnectAttempts = 0;

        for (let i = 0; i < this.openWaiters.length; i += 1) {
          clearTimeout(this.openWaiters[i].timer);
          this.openWaiters[i].resolve(true);
        }

        this.openWaiters.length = 0;

        const queue = loadOutboxQueue();

        const cachedWallet = loadCachedSuiWalletSummarySync();
        const isWalletVerified = cachedWallet?.isAuthVerified === true;

        const savedTownName = sessionStorage.getString('town.v6.name');
        const hasStarted = sessionStorage.getBoolean('town.v6.started') === true;

        const dispatchStartTownIfReady = (): void => {
          if (
            hasStarted &&
            savedTownName !== undefined &&
            savedTownName.trim().length > 0 &&
            this.ws === socket &&
            socket.readyState === WebSocket.OPEN
          ) {
            const currentMeta = loadStoredAccountMeta();

            socket.send(
              JSON.stringify({
                type: 'START_TOWN',
                townId: this.activeTownId,
                townName: savedTownName.trim().slice(0, 48),
                founderName: currentMeta.displayName,
                startingRole: loadStartingFateKey() ?? undefined,
              })
            );
          }
        };

        if (meta.sessionToken !== null && isWalletVerified) {
          dispatchStartTownIfReady();
          this.flushQueuedFrames(socket);
        } else {
          void this.authenticateOverActiveSocket(this.initialCoinsFc).then((ok) => {
            if (ok && this.ws === socket && socket.readyState === WebSocket.OPEN) {
              dispatchStartTownIfReady();
              this.flushQueuedFrames(socket);
            }
          });
        }

        this.startHeartbeat(socket);

        this.callbacks.onConnectionChange(
          true,
          this.activeTownId,
          loadLastTownSeq(this.activeTownId),
          queue.length
        );
      };

      socket.onmessage = (event) => {
        if (this.ws !== socket || !event.data) {
          return;
        }

        this.lastServerActivityMs = Date.now();
        this.handleRawFrame(String(event.data));
      };

      socket.onerror = () => {
        // Handled cleanly in `onclose` exponential backoff
      };

      socket.onclose = () => {
        if (this.ws !== socket) {
          return;
        }

        this.stopHeartbeat();
        this.ws = null;

        for (let i = 0; i < this.openWaiters.length; i += 1) {
          clearTimeout(this.openWaiters[i].timer);
          this.openWaiters[i].resolve(false);
        }

        this.openWaiters.length = 0;

        for (const [, waiter] of this.pendingChats) {
          clearTimeout(waiter.timer);
          waiter.resolve(null);
        }

        this.pendingChats.clear();

        for (const [, rpcWaiter] of this.pendingRpcs) {
          clearTimeout(rpcWaiter.timer);
          rpcWaiter.reject(new Error('WebSocket disconnected before response'));
        }

        this.pendingRpcs.clear();

        this.callbacks.onConnectionChange(
          false,
          this.activeTownId,
          loadLastTownSeq(this.activeTownId),
          loadOutboxQueue().length
        );

        if (
          !this.stopped &&
          !this.isAppBackgrounded &&
          !this.authBlocked &&
          this.reconnectAttempts < MAX_RECONNECT_ATTEMPTS
        ) {
          this.reconnectAttempts += 1;

          // Full ±30% jitter prevents thundering-herd reconnect storms on server restart
          const jitterFactor = 0.7 + Math.random() * 0.6;
          const wait = Math.round(this.backoffMs * jitterFactor);

          this.backoffMs = Math.min(15_000, Math.round(this.backoffMs * 1.8));
          this.reconnectTimer = setTimeout(() => {
            this.reconnectTimer = null;
            this.openSocket();
          }, wait);
        } else if (
          !this.stopped &&
          this.reconnectAttempts >= MAX_RECONNECT_ATTEMPTS
        ) {
          recordSyncDiagnostic(
            'Server connection required — tap Reconnect to resume gameplay'
          );
          this.callbacks.onReconnectExhausted?.();
        }
      };
    } catch {
      // Retry on timer if WebSocket constructor fails
    }
  }

  private sendOutboxEntryOverSocket(entry: OutboxCommandEntry): void {
    if (this.ws === null || this.ws.readyState !== WebSocket.OPEN) {
      return;
    }

    this.ws.send(
      JSON.stringify({
        type: 'PLAYER_CMD',
        cmdId: entry.cmdId,
        kind: entry.kind,
        itemId: entry.itemId ?? undefined,
        qtyDelta: entry.qtyDelta,
        coinsDelta: entry.coinsDelta,
      })
    );
  }

  private emitActiveRaidLockdownIfPresent(env: WireEnvelope): void {
    if (env.activeRaidLockdown === undefined) {
      return;
    }

    const lockdown = env.activeRaidLockdown;

    if (lockdown !== null && lockdown.active !== false) {
      this.callbacks.onTownRaidLockdown?.({
        townId: lockdown.townId ?? env.townId ?? this.activeTownId,
        active: true,
        raidId: lockdown.raidId ?? lockdown.battleId ?? 'raid_live',
        battleId: lockdown.battleId ?? lockdown.raidId ?? null,
        attackerName:
          lockdown.attackerName ?? lockdown.attackerTownName ?? 'Rival Raider',
        attackerTownName:
          lockdown.attackerTownName ?? lockdown.attackerName ?? null,
        endsAtMs: lockdown.endsAtMs ?? undefined,
        shelteredCount: lockdown.shelteredCount,
        defenderCount: lockdown.defenderCount,
        announcementBody: lockdown.announcementBody,
      });

      return;
    }

    this.callbacks.onTownRaidLockdown?.({
      townId: env.townId ?? this.activeTownId,
      active: false,
      raidId: '',
      battleId: null,
      attackerName: '',
      attackerTownName: null,
      endsAtMs: null,
    });
  }

  private handleRawFrame(rawText: string): void {
    ingestTownOrderBookWireFrame(rawText);
    const env = decodeWireEnvelope(rawText);

    if (env === null) {
      return;
    }

    if (env.seq !== undefined && env.seq > 0) {
      saveLastTownSeq(this.activeTownId, env.seq);
    }

    if (
      env.packetType === 'TOWN_LAYOUT_SYNC' ||
      env.packetType === 'WORLD_LAYOUT_ACK'
    ) {
      if (env.townId === undefined || env.townId === this.activeTownId) {
        if (env.townLayout !== undefined && env.townLayout !== null) {
          this.callbacks.onTownLayoutSync?.({
            buildings: env.townLayout.buildings,
            tiles: env.townLayout.tiles,
            props: env.townLayout.props,
            version: env.townLayout.version ?? env.version,
            updatedAtMs: env.townLayout.updatedAtMs,
          });
        } else {
          const layoutEnv = decodeLayoutEnvelope(rawText);

          if (
            layoutEnv !== null &&
            (layoutEnv.buildings !== undefined ||
              layoutEnv.tiles !== undefined ||
              layoutEnv.props !== undefined)
          ) {
            this.callbacks.onTownLayoutSync?.({
              buildings: layoutEnv.buildings ?? [],
              tiles: layoutEnv.tiles ?? [],
              props: layoutEnv.props,
              version: layoutEnv.version,
              updatedAtMs: layoutEnv.updatedAtMs ?? Date.now(),
            });
          }
        }
      }

      return;
    }

    if (env.reqId !== undefined && env.packetType !== 'NPC_CHAT_REPLY') {
      const rpcWaiter = this.pendingRpcs.get(env.reqId);

      if (rpcWaiter !== undefined) {
        clearTimeout(rpcWaiter.timer);
        this.pendingRpcs.delete(env.reqId);
        rpcWaiter.resolve(env);

        return;
      }
    }

    if (env.capabilities !== undefined) {
      this.serverCapabilities.clear();

      for (let i = 0; i < env.capabilities.length; i += 1) {
        this.serverCapabilities.add(env.capabilities[i]);
      }
    }

    switch (env.packetType) {
      case 'TOWN_SNAPSHOT':
      case 'TOWN_SWITCHED':
      case 'TOWN_STARTED': {
        if (env.packetType === 'TOWN_STARTED' && env.ok !== false) {
          clearStartingFateKey();
        }

        const pendingStartingFate = loadStartingFateKey();

        const isAwaitingNonMayorFateApply =
          env.packetType !== 'TOWN_STARTED' &&
          pendingStartingFate !== null &&
          pendingStartingFate !== 'mayor';

        const resolvedTownName = env.townName ?? env.town?.name;
        const resolvedOfficeHolder = env.officeHolder ?? env.town?.officeHolder;

        const resolvedHolderNpcId =
          env.officeHolderNpcId !== undefined
            ? env.officeHolderNpcId
            : (env.town?.officeHolderNpcId ?? null);

        const resolvedHolderName =
          env.officeHolderName ??
          env.town?.officeHolderName ??
          (resolvedOfficeHolder === 'PLAYER' ? 'Koda (You)' : 'Elected Mayor');

        if (env.town !== undefined) {
          this.activeTownId = env.town.id;
          const pctWhole = Math.round(env.town.taxRatePct * 100);

          this.callbacks.onTownTreasurySync(env.town.treasuryFc, pctWhole);
        }

        const resolvedArmyUpgrades =
          env.armyUpgrades ??
          env.town?.armyUpgrades ??
          env.municipalFinance?.armyUpgrades;

        const resolvedDefenseUpgrades =
          env.defenseUpgrades ??
          env.town?.defenseUpgrades ??
          env.municipalFinance?.defenseUpgrades;

        if (
          !isAwaitingNonMayorFateApply &&
          (resolvedTownName !== undefined || resolvedOfficeHolder !== undefined)
        ) {
          this.callbacks.onTownHeaderSync?.({
            townName: resolvedTownName ?? 'Frosthaven',
            officeHolder: resolvedOfficeHolder ?? 'PLAYER',
            officeHolderNpcId: resolvedHolderNpcId,
            officeHolderName: resolvedHolderName,
            playerOccupation: env.playerOccupation,
            playerApprovalPct: env.playerApprovalPct,
            incumbentApprovalPct: env.incumbentApprovalPct,
            mayorContenders: env.mayorContenders ?? [],
            armyUpgrades: resolvedArmyUpgrades,
            defenseUpgrades: resolvedDefenseUpgrades,
          });
        }

        const rosterUpdates: {
          readonly slotIndex: number;
          readonly npcId: string;
          readonly name: string;
          readonly ambitionDrive: NpcAmbitionDrive;
          readonly ambitionLevel: number;
          readonly campaignSupportPct: number;
          readonly coins: number;
        }[] = [];

        if (env.npcs !== undefined) {
          for (let i = 0; i < env.npcs.length; i += 1) {
            const n = env.npcs[i];
            const prev = this.overlays.get(i);
            const slotIdx = extractNpcSlotIndex(n.id);
            const resolvedSlot = slotIdx >= 0 ? slotIdx : i;

            this.overlays.set(resolvedSlot, {
              backendNpcId: n.id,
              name: n.name ?? prev?.name,
              ambitionDrive: n.ambitionDrive ?? prev?.ambitionDrive,
              ambitionLevel: n.ambitionLevel ?? prev?.ambitionLevel,
              campaignSupportPct: n.campaignSupportPct ?? prev?.campaignSupportPct,
              thought: n.thought ?? 'Working in the valley.',
              speech: n.speech,
              coinsAfter: n.coins,
              actionType: n.currentAction,
              isIndoors: n.isIndoors,
              persona: prev?.persona ?? null,
            });

            if (n.name !== undefined && n.name.length > 0) {
              rosterUpdates.push({
                slotIndex: resolvedSlot,
                npcId: n.id,
                name: n.name,
                ambitionDrive: n.ambitionDrive ?? 'NONE',
                ambitionLevel: n.ambitionLevel ?? 40,
                campaignSupportPct: n.campaignSupportPct ?? 0,
                coins: n.coins,
              });
            }
          }
        } else if (env.npcCredits !== undefined) {
          for (let i = 0; i < env.npcCredits.length; i += 1) {
            const c = env.npcCredits[i];
            const slotIdx = extractNpcSlotIndex(c.npcId);

            if (slotIdx >= 0 && c.name.length > 0) {
              rosterUpdates.push({
                slotIndex: slotIdx,
                npcId: c.npcId,
                name: c.name,
                ambitionDrive: c.ambitionDrive ?? 'NONE',
                ambitionLevel: c.ambitionLevel ?? 40,
                campaignSupportPct: c.campaignSupportPct ?? 0,
                coins: c.coins,
              });
            }
          }
        }

        if (rosterUpdates.length > 0) {
          this.callbacks.onNpcRosterSync?.(rosterUpdates);
        }

        if (env.socialSnapshot !== undefined) {
          this.callbacks.onTownSocialSync?.(env.socialSnapshot);
        }

        if (
          env.municipalFinance !== undefined &&
          env.municipalFinance !== null
        ) {
          const mergedFinance: TownMunicipalFinancePayload = {
            ...env.municipalFinance,
            stockByItem: env.stockByItem ?? env.municipalFinance.stockByItem,
            armyUpgrades:
              env.armyUpgrades ?? env.municipalFinance.armyUpgrades,
            defenseUpgrades:
              env.defenseUpgrades ?? env.municipalFinance.defenseUpgrades,
            nextUpgradeCosts:
              env.nextUpgradeCosts ?? env.municipalFinance.nextUpgradeCosts,
          };

          this.callbacks.onTownFinanceSync?.(mergedFinance);
        }

        if (env.visitors !== undefined) {
          this.callbacks.onVisitorsSync?.(env.visitors);
        }

        if (env.playerAccount !== undefined && env.playerAccount !== null) {
          this.callbacks.onPlayerAccountHydrate?.({
            ...env.playerAccount,
            authorityRank:
              env.playerAccount.authorityRank ?? env.authorityRank,
          });
        }

        this.emitActiveRaidLockdownIfPresent(env);

        if (env.townLayout !== undefined && env.townLayout !== null) {
          this.callbacks.onTownLayoutSync?.(env.townLayout);
        }

        if (env.laborMarket !== undefined && env.laborMarket !== null) {
          this.callbacks.onLaborMarketSync?.(env.laborMarket);
        }

        if (env.townChannelPosts !== undefined) {
          this.callbacks.onTownChannelSnapshot?.(env.townChannelPosts);
        }

        if (env.electionPoll !== undefined && env.electionPoll !== null) {
          this.callbacks.onElectionPollSync?.(env.electionPoll);
        }

        if (env.miningState !== undefined && env.miningState !== null) {
          this.callbacks.onMiningStateSync?.(env.miningState);
        }

        if (env.crimeReport !== undefined && env.crimeReport !== null) {
          this.callbacks.onCrimeReportSync?.(env.crimeReport);
        }

        if (env.playerCrimeState !== undefined && env.playerCrimeState !== null) {
          this.callbacks.onPlayerCrimeStateSync?.(env.playerCrimeState);
        }

        if (env.playerCredit !== undefined || env.npcCredits !== undefined) {
          this.callbacks.onCreditSync?.({
            playerLedger: env.playerCredit?.ledger ?? null,
            playerReport: env.playerCredit ?? null,
            npcCredits: env.npcCredits ?? [],
            townName: resolvedTownName,
            officeHolder: resolvedOfficeHolder,
            officeHolderNpcId: resolvedHolderNpcId,
            officeHolderName: resolvedHolderName,
            mayorContenders: env.mayorContenders,
            lastElectionCycle:
              env.lastElectionCycle ?? env.town?.lastElectionCycle,
          });
        }

        this.callbacks.onConnectionChange(
          true,
          this.activeTownId,
          env.seq ?? loadLastTownSeq(this.activeTownId),
          loadOutboxQueue().length
        );
        break;
      }

      case 'PAYDAY_SETTLED': {
        if (env.ran === true && env.treasuryAfterFc !== undefined) {
          this.callbacks.onPaydaySettled?.({
            ran: true,
            treasuryAfterFc: env.treasuryAfterFc,
            taxCollectedFc: env.taxCollectedFc ?? 0,
            wagesPaidFc: env.wagesPaidFc ?? 0,
            summaryHeadline: env.summaryHeadline ?? '6h Business Payday settled.',
            nextPaydayAtMs: env.nextPaydayAtMs ?? 0,
          });
        }

        if (
          env.businesses !== undefined ||
          env.playerLiquidCoinsFc !== undefined
        ) {
          this.callbacks.onLaborMarketSync?.({
            nextPaydayAtMs: env.nextPaydayAtMs ?? 0,
            assignments: env.assignments ?? [],
            businesses: env.businesses,
            liquidCoinsFc: env.playerLiquidCoinsFc,
          });
        }

        break;
      }

      case 'TOWN_CREDIT_SYNC': {
        if (env.townName !== undefined || env.officeHolder !== undefined) {
          this.callbacks.onTownHeaderSync?.({
            townName: env.townName ?? 'Frosthaven',
            officeHolder: env.officeHolder ?? 'PLAYER',
            officeHolderNpcId: env.officeHolderNpcId ?? null,
            officeHolderName: env.officeHolderName ?? 'Koda (You)',
            playerApprovalPct: env.playerApprovalPct,
            incumbentApprovalPct: env.incumbentApprovalPct,
            mayorContenders: env.mayorContenders ?? [],
          });
        }

        if (env.npcCredits !== undefined && env.npcCredits.length > 0) {
          const updates: {
            readonly slotIndex: number;
            readonly npcId: string;
            readonly name: string;
            readonly ambitionDrive: NpcAmbitionDrive;
            readonly ambitionLevel: number;
            readonly campaignSupportPct: number;
            readonly coins: number;
          }[] = [];

          for (let i = 0; i < env.npcCredits.length; i += 1) {
            const row = env.npcCredits[i];
            const slotIdx = extractNpcSlotIndex(row.npcId);

            if (slotIdx >= 0) {
              const prev = this.overlays.get(slotIdx);

              this.overlays.set(slotIdx, {
                backendNpcId: row.npcId,
                name: row.name,
                ambitionDrive: row.ambitionDrive ?? prev?.ambitionDrive,
                ambitionLevel: row.ambitionLevel ?? prev?.ambitionLevel,
                campaignSupportPct:
                  row.campaignSupportPct ?? prev?.campaignSupportPct,
                thought: prev?.thought ?? 'Working in the valley.',
                speech: prev?.speech ?? null,
                coinsAfter: row.coins,
                actionType: prev?.actionType ?? 'IDLE_BREATHE',
                isIndoors: prev?.isIndoors ?? false,
                persona: prev?.persona ?? null,
              });

              updates.push({
                slotIndex: slotIdx,
                npcId: row.npcId,
                name: row.name,
                ambitionDrive: row.ambitionDrive ?? 'NONE',
                ambitionLevel: row.ambitionLevel ?? 40,
                campaignSupportPct: row.campaignSupportPct ?? 0,
                coins: row.coins,
              });
            }
          }

          if (updates.length > 0) {
            this.callbacks.onNpcRosterSync?.(updates);
          }
        }

        this.callbacks.onCreditSync?.({
          playerLedger: env.playerCredit?.ledger ?? null,
          playerReport: env.playerCredit ?? null,
          npcCredits: env.npcCredits ?? [],
          liquidCoinsFc: env.liquidCoinsFc,
          backpack: env.backpack,
          ok: env.ok,
          error: env.error,
          townName: env.townName,
          officeHolder: env.officeHolder,
          officeHolderNpcId: env.officeHolderNpcId,
          officeHolderName: env.officeHolderName,
          playerApprovalPct: env.playerApprovalPct,
          incumbentApprovalPct: env.incumbentApprovalPct,
          mayorContenders: env.mayorContenders,
          lastElectionCycle: env.lastElectionCycle,
        });
        break;
      }

      case 'BANK_ACTION_ACK': {
        this.callbacks.onBankActionAck?.({
          ok: env.ok === true,
          error: env.error ?? null,
          nextLiquidCoinsFc: env.nextLiquidCoinsFc ?? 0,
          ledger: env.report?.ledger ?? null,
        });

        if (env.ok === true && env.report !== undefined) {
          this.callbacks.onCreditSync?.({
            playerLedger: env.report.ledger,
            playerReport: env.report,
            npcCredits: [],
            liquidCoinsFc: env.nextLiquidCoinsFc,
          });
        }

        break;
      }

      case 'NPC_SPAWNED': {
        this.callbacks.onNpcSpawned?.({
          residentialBuildingCount: env.residentialBuildingCount ?? 0,
          housingCapacity: env.housingCapacity ?? 0,
          population: env.population ?? 0,
          spawnedCount: env.spawnedCount ?? 0,
        });

        if (env.npcCredits !== undefined && env.npcCredits.length > 0) {
          this.callbacks.onCreditSync?.({
            playerLedger: null,
            npcCredits: env.npcCredits,
          });
        }

        break;
      }

      case 'GOVERNANCE_UPDATED': {
        if (env.officeHolder !== undefined) {
          this.callbacks.onGovernanceUpdated?.(
            env.officeHolder,
            env.lastElectionCycle,
            env.officeHolderNpcId,
            env.officeHolderName
          );
        }

        break;
      }

      case 'ELECTION_REJECTED': {
        this.callbacks.onElectionRejected?.(
          env.error ?? 'Elections are held every Summer.',
          env.officeHolder
        );
        break;
      }

      case 'TOWN_CHANNEL_POST': {
        if (env.post !== undefined && env.post !== null) {
          this.callbacks.onTownChannelPost?.(env.post);
        }

        break;
      }

      case 'TOWN_RAID_LOCKDOWN': {
        if (env.active === true || env.active === false) {
          this.callbacks.onTownRaidLockdown?.({
            active: env.active,
            raidId: env.raidId ?? 'raid_live',
            attackerName: env.attackerName ?? 'Rival Raider',
            endsAtMs: env.endsAtMs,
            shelteredCount: env.shelteredCount,
            defenderCount: env.defenderCount,
            defenderWon: env.defenderWon,
            announcementBody: env.announcementBody,
          });
        }

        break;
      }

      case 'ELECTION_POLL_STATE': {
        this.callbacks.onElectionPollSync?.({
          session: env.session ?? null,
          candidates: env.candidates ?? [],
          playerVotedCandidateId: env.playerVotedCandidateId ?? null,
        });
        break;
      }

      case 'NPC_CHAT_REPLY': {
        if (env.reqId !== undefined) {
          const waiter = this.pendingChats.get(env.reqId);

          if (waiter !== undefined) {
            clearTimeout(waiter.timer);
            this.pendingChats.delete(env.reqId);
            waiter.resolve(env.ok === true && env.result !== undefined ? env.result : null);
          }
        }

        break;
      }

      case 'DELTA_BATCH': {
        if (env.latestSeq !== undefined) {
          saveLastTownSeq(this.activeTownId, env.latestSeq);
        }

        if (env.deltas !== undefined) {
          for (let i = 0; i < env.deltas.length; i += 1) {
            this.applySingleIntentEnvelope(env.deltas[i]);
          }
        }

        if (env.playerCredit !== undefined || env.npcCredits !== undefined) {
          this.callbacks.onCreditSync?.({
            playerLedger: env.playerCredit?.ledger ?? null,
            playerReport: env.playerCredit ?? null,
            npcCredits: env.npcCredits ?? [],
            officeHolder: env.officeHolder,
            lastElectionCycle: env.lastElectionCycle,
          });
        }

        if (env.socialSnapshot !== undefined) {
          this.callbacks.onTownSocialSync?.(env.socialSnapshot);
        }

        if (
          env.municipalFinance !== undefined &&
          env.municipalFinance !== null
        ) {
          const mergedFinance: TownMunicipalFinancePayload = {
            ...env.municipalFinance,
            stockByItem: env.stockByItem ?? env.municipalFinance.stockByItem,
            armyUpgrades:
              env.armyUpgrades ?? env.municipalFinance.armyUpgrades,
            defenseUpgrades:
              env.defenseUpgrades ?? env.municipalFinance.defenseUpgrades,
            nextUpgradeCosts:
              env.nextUpgradeCosts ?? env.municipalFinance.nextUpgradeCosts,
          };

          this.callbacks.onTownFinanceSync?.(mergedFinance);
        }

        if (env.visitors !== undefined) {
          this.callbacks.onVisitorsSync?.(env.visitors);
        }

        if (env.playerAccount !== undefined && env.playerAccount !== null) {
          this.callbacks.onPlayerAccountHydrate?.({
            ...env.playerAccount,
            authorityRank:
              env.playerAccount.authorityRank ?? env.authorityRank,
          });
        }

        this.emitActiveRaidLockdownIfPresent(env);

        if (env.townLayout !== undefined && env.townLayout !== null) {
          this.callbacks.onTownLayoutSync?.(env.townLayout);
        }

        if (env.laborMarket !== undefined && env.laborMarket !== null) {
          this.callbacks.onLaborMarketSync?.(env.laborMarket);
        }

        if (env.townChannelPosts !== undefined) {
          this.callbacks.onTownChannelSnapshot?.(env.townChannelPosts);
        }

        if (env.electionPoll !== undefined && env.electionPoll !== null) {
          this.callbacks.onElectionPollSync?.(env.electionPoll);
        }

        if (env.miningState !== undefined && env.miningState !== null) {
          this.callbacks.onMiningStateSync?.(env.miningState);
        }

        if (env.crimeReport !== undefined && env.crimeReport !== null) {
          this.callbacks.onCrimeReportSync?.(env.crimeReport);
        }

        if (env.playerCrimeState !== undefined && env.playerCrimeState !== null) {
          this.callbacks.onPlayerCrimeStateSync?.(env.playerCrimeState);
        }

        if (env.survival !== undefined && env.survival !== null && env.dayCycle !== undefined && env.dayCycle !== null) {
          this.callbacks.onSurvivalSync?.({
            survival: env.survival,
            dayCycle: env.dayCycle,
            tombstones: env.tombstones ?? [],
            hospitalHealFeeFc: env.hospitalHealFeeFc ?? 30,
            reviveEstimateFc: env.reviveEstimateFc ?? 150,
            doctors: env.doctors ?? [],
          });
        }

        this.callbacks.onConnectionChange(
          true,
          this.activeTownId,
          loadLastTownSeq(this.activeTownId),
          loadOutboxQueue().length
        );
        break;
      }

      case 'NPC_INTENT': {
        this.applySingleIntentEnvelope(env);
        break;
      }

      case 'WEDDING_ANNOUNCED': {
        if (env.wedding !== undefined) {
          this.callbacks.onWeddingAnnounced?.(env.wedding);
        }

        break;
      }

      case 'TRAVELLERS_SYNC': {
        if (env.travellers !== undefined && env.metrics !== undefined) {
          this.callbacks.onTravellersSync?.({
            townId: env.townId ?? '',
            travellers: env.travellers,
            metrics: env.metrics,
            playerSaleNotifications: env.playerSaleNotifications ?? [],
            liquidCoinsFc: env.liquidCoinsFc,
          });
        }

        break;
      }

      case 'BUILDING_CONSTRUCTION_STARTED': {
        if (env.construction !== undefined) {
          this.callbacks.onNpcConstructionStarted?.(env.construction);
        }

        break;
      }

      case 'TOWN_SOCIAL_SYNC': {
        if (env.socialSnapshot !== undefined) {
          this.callbacks.onTownSocialSync?.(env.socialSnapshot);
        }

        if (
          env.municipalFinance !== undefined &&
          env.municipalFinance !== null
        ) {
          const mergedFinance: TownMunicipalFinancePayload = {
            ...env.municipalFinance,
            stockByItem: env.stockByItem ?? env.municipalFinance.stockByItem,
            armyUpgrades:
              env.armyUpgrades ?? env.municipalFinance.armyUpgrades,
            defenseUpgrades:
              env.defenseUpgrades ?? env.municipalFinance.defenseUpgrades,
            nextUpgradeCosts:
              env.nextUpgradeCosts ?? env.municipalFinance.nextUpgradeCosts,
          };

          this.callbacks.onTownFinanceSync?.(mergedFinance);
        }

        if (env.visitors !== undefined) {
          this.callbacks.onVisitorsSync?.(env.visitors);
        }

        if (env.playerAccount !== undefined && env.playerAccount !== null) {
          this.callbacks.onPlayerAccountHydrate?.({
            ...env.playerAccount,
            authorityRank:
              env.playerAccount.authorityRank ?? env.authorityRank,
          });
        }

        this.emitActiveRaidLockdownIfPresent(env);

        if (env.townLayout !== undefined && env.townLayout !== null) {
          this.callbacks.onTownLayoutSync?.(env.townLayout);
        }

        if (env.laborMarket !== undefined && env.laborMarket !== null) {
          this.callbacks.onLaborMarketSync?.(env.laborMarket);
        }

        if (env.townChannelPosts !== undefined) {
          this.callbacks.onTownChannelSnapshot?.(env.townChannelPosts);
        }

        if (env.electionPoll !== undefined && env.electionPoll !== null) {
          this.callbacks.onElectionPollSync?.(env.electionPoll);
        }

        if (env.miningState !== undefined && env.miningState !== null) {
          this.callbacks.onMiningStateSync?.(env.miningState);
        }

        if (env.crimeReport !== undefined && env.crimeReport !== null) {
          this.callbacks.onCrimeReportSync?.(env.crimeReport);
        }

        if (env.playerCrimeState !== undefined && env.playerCrimeState !== null) {
          this.callbacks.onPlayerCrimeStateSync?.(env.playerCrimeState);
        }

        break;
      }

      case 'TOWN_FINANCE_SYNC': {
        if (
          env.municipalFinance !== undefined &&
          env.municipalFinance !== null
        ) {
          const mergedFinance: TownMunicipalFinancePayload = {
            ...env.municipalFinance,
            stockByItem: env.stockByItem ?? env.municipalFinance.stockByItem,
            armyUpgrades:
              env.armyUpgrades ?? env.municipalFinance.armyUpgrades,
            defenseUpgrades:
              env.defenseUpgrades ?? env.municipalFinance.defenseUpgrades,
            nextUpgradeCosts:
              env.nextUpgradeCosts ?? env.municipalFinance.nextUpgradeCosts,
          };

          this.callbacks.onTownFinanceSync?.(mergedFinance, env.summary);

          if (env.taxRatePct !== undefined && Number.isFinite(env.taxRatePct)) {
            this.callbacks.onTownTreasurySync(
              mergedFinance.treasuryFc,
              Math.round(env.taxRatePct * 100)
            );
          }
        }

        break;
      }

      case 'VISITOR_MOVED': {
        if (env.visitor !== undefined) {
          this.callbacks.onVisitorMoved?.(env.visitor);
        }

        break;
      }

      case 'WORLD_TIMERS': {
        if (
          env.tiles !== undefined ||
          env.trees !== undefined ||
          env.crops !== undefined
        ) {
          this.callbacks.onWorldTimersSync?.({
            townId: env.townId ?? this.activeTownId,
            tiles: env.tiles ?? [],
            trees: env.trees ?? [],
            crops: env.crops ?? [],
          });
        }

        break;
      }

      case 'LABOR_MARKET_SYNC': {
        if (env.assignments !== undefined) {
          this.callbacks.onLaborMarketSync?.({
            nextPaydayAtMs: env.nextPaydayAtMs ?? Date.now(),
            assignments: env.assignments,
            businesses: env.businesses,
            cottageLeases: env.cottageLeases,
            summary: env.summary,
            liquidCoinsFc: env.liquidCoinsFc,
          });
        }

        break;
      }

      case 'BUSINESS_ACTION_ACK': {
        if (env.summary !== undefined) {
          this.callbacks.onSocialActionAck?.({
            ok: env.ok === true,
            summary: env.summary,
          });
        }

        break;
      }

      case 'SOCIAL_ACTION_ACK': {
        if (env.socialSnapshot !== undefined) {
          this.callbacks.onTownSocialSync?.(env.socialSnapshot);
        }

        if (env.wedding !== undefined) {
          this.callbacks.onWeddingAnnounced?.(env.wedding);
        }

        if (
          env.municipalFinance !== undefined &&
          env.municipalFinance !== null
        ) {
          const mergedFinance: TownMunicipalFinancePayload = {
            ...env.municipalFinance,
            stockByItem: env.stockByItem ?? env.municipalFinance.stockByItem,
            armyUpgrades:
              env.armyUpgrades ?? env.municipalFinance.armyUpgrades,
            defenseUpgrades:
              env.defenseUpgrades ?? env.municipalFinance.defenseUpgrades,
            nextUpgradeCosts:
              env.nextUpgradeCosts ?? env.municipalFinance.nextUpgradeCosts,
          };

          this.callbacks.onTownFinanceSync?.(mergedFinance);
        }

        if (env.visitors !== undefined) {
          this.callbacks.onVisitorsSync?.(env.visitors);
        }

        if (env.playerAccount !== undefined && env.playerAccount !== null) {
          this.callbacks.onPlayerAccountHydrate?.({
            ...env.playerAccount,
            authorityRank:
              env.playerAccount.authorityRank ?? env.authorityRank,
          });
        }

        this.emitActiveRaidLockdownIfPresent(env);

        if (env.townLayout !== undefined && env.townLayout !== null) {
          this.callbacks.onTownLayoutSync?.(env.townLayout);
        }

        if (env.laborMarket !== undefined && env.laborMarket !== null) {
          this.callbacks.onLaborMarketSync?.(env.laborMarket);
        }

        if (env.townChannelPosts !== undefined) {
          this.callbacks.onTownChannelSnapshot?.(env.townChannelPosts);
        }

        if (env.electionPoll !== undefined && env.electionPoll !== null) {
          this.callbacks.onElectionPollSync?.(env.electionPoll);
        }

        if (env.miningState !== undefined && env.miningState !== null) {
          this.callbacks.onMiningStateSync?.(env.miningState);
        }

        if (env.crimeReport !== undefined && env.crimeReport !== null) {
          this.callbacks.onCrimeReportSync?.(env.crimeReport);
        }

        if (env.playerCrimeState !== undefined && env.playerCrimeState !== null) {
          this.callbacks.onPlayerCrimeStateSync?.(env.playerCrimeState);
        }

        if (env.summary !== undefined) {
          this.callbacks.onSocialActionAck?.({
            ok: env.ok === true,
            summary: env.summary,
          });
        }

        break;
      }

      case 'NPC_APPROACH_PLAYER': {
        if (env.npcId !== undefined && env.message !== undefined) {
          const idx = extractNpcSlotIndex(env.npcId);

          if (idx >= 0) {
            const prev = this.overlays.get(idx);

            this.overlays.set(idx, {
              backendNpcId: env.npcId,
              name: env.npcName ?? prev?.name,
              ambitionDrive: prev?.ambitionDrive,
              ambitionLevel: prev?.ambitionLevel,
              campaignSupportPct: prev?.campaignSupportPct,
              thought: prev?.thought ?? env.message,
              speech: env.message,
              coinsAfter: prev?.coinsAfter ?? 180,
              actionType: 'CHAT_WITH_NEIGHBOR',
              isIndoors: false,
              persona: prev?.persona ?? null,
            });

            const targetNode = mapActionAndTileToStreetNode(
              'CHAT_WITH_NEIGHBOR',
              env.targetTileX ?? 32,
              env.targetTileY ?? 32
            );

            this.callbacks.onDirectCanvasIntent(idx, targetNode, false, 4500);
          }

          const parsedBarterOffer = sanitizeIncomingBarterOffer(
            env.barterOffer,
            env.offerId
          );

          this.callbacks.onNpcApproachPlayer?.({
            id: env.id ?? `approach_${env.npcId}_${Date.now()}`,
            npcId: env.npcId,
            villagerIndex: idx >= 0 ? idx : 0,
            npcName: env.npcName ?? 'Villager',
            npcRole: env.npcRole ?? 'CITIZEN',
            message: env.message,
            topic: env.topic ?? 'FRIENDLY_GREETING',
            requestKind:
              parsedBarterOffer !== undefined
                ? 'BARTER_PROPOSAL'
                : (env.requestKind ?? 'CHAT'),
            offerId: env.offerId,
            barterOffer: parsedBarterOffer,
            requestCoinsFc: env.requestCoinsFc ?? 0,
            requestItemId: env.requestItemId ?? null,
            requestQty: env.requestQty ?? 0,
            loanPrincipalFc: env.loanPrincipalFc,
            loanInterestPct: env.loanInterestPct,
            loanPaybackHours: env.loanPaybackHours,
            loanRepayTotalFc: env.loanRepayTotalFc,
            rewardFc: env.rewardFc ?? 0,
            urgency: env.urgency ?? 'LOW',
            createdAtMs: env.createdAtMs ?? Date.now(),
          });
        }

        break;
      }

      case 'CRIME_ALERT': {
        const who = env.criminalName ?? 'Outlaw';
        const where = env.targetLabel ?? env.victimName ?? 'Valley Bank Vault';
        const amt = env.stolenFc ?? 0;

        this.callbacks.onCrimeEvent?.({
          kind: 'CRIME_ALERT',
          message: `Wanted Alert: ${who} robbed ${where} for ${amt} FC — Town Watch in pursuit!`,
          criminalNpcId: env.criminalNpcId ?? null,
          criminalName: who,
          criminalRole: env.criminalRole ?? 'OUTLAW',
          targetKind: env.targetKind ?? 'MERCHANT',
          targetLabel: where,
          stolenFc: amt,
          recoveredFc: 0,
          policeName: null,
        });

        break;
      }

      case 'CRIME_RESOLVED': {
        const police = env.policeName ?? 'Town Guard';
        const who = env.criminalName ?? 'Outlaw';
        const where = env.targetLabel ?? env.victimName ?? 'Valley Bank Vault';
        const rec = env.recoveredFc ?? 0;

        this.callbacks.onCrimeEvent?.({
          kind: 'CRIME_RESOLVED',
          message: `${police} caught ${who} at ${where} and recovered ${rec} FC!`,
          criminalNpcId: env.criminalNpcId ?? null,
          criminalName: who,
          criminalRole: env.criminalRole ?? 'OUTLAW',
          targetKind: env.targetKind ?? 'MERCHANT',
          targetLabel: where,
          stolenFc: env.stolenFc ?? rec,
          recoveredFc: rec,
          policeName: police,
        });

        if (env.crimeReport !== undefined && env.crimeReport !== null) {
          this.callbacks.onCrimeReportSync?.(env.crimeReport);
        }

        if (env.playerCrimeState !== undefined && env.playerCrimeState !== null) {
          this.callbacks.onPlayerCrimeStateSync?.(env.playerCrimeState);
        }

        break;
      }

      case 'TOWN_CRIME_REPORT': {
        if (env.crimeReport !== undefined && env.crimeReport !== null) {
          this.callbacks.onCrimeReportSync?.(env.crimeReport);
        }

        if (env.playerCrimeState !== undefined && env.playerCrimeState !== null) {
          this.callbacks.onPlayerCrimeStateSync?.(env.playerCrimeState);
        }

        break;
      }

      case 'SURVIVAL_STATE': {
        if (
          env.survival !== undefined &&
          env.survival !== null &&
          env.dayCycle !== undefined &&
          env.dayCycle !== null
        ) {
          this.callbacks.onSurvivalSync?.({
            survival: env.survival,
            dayCycle: env.dayCycle,
            tombstones: env.tombstones ?? [],
            hospitalHealFeeFc: env.hospitalHealFeeFc ?? 30,
            reviveEstimateFc: env.reviveEstimateFc ?? 150,
            doctors: env.doctors ?? [],
            ateItemId: env.ateItemId,
            error: env.error,
          });
        }

        break;
      }

      case 'WORK_POUCH_SYNC': {
        this.callbacks.onWorkPouchSync?.({
          packetType: 'WORK_POUCH_SYNC',
          reqId: env.reqId,
          ok: env.ok === true,
          error: env.error,
          isWorkHours: env.isWorkHours === true,
          destination: env.destination,
          employerBuildingId: env.employerBuildingId ?? null,
          employerLabel: env.employerLabel ?? null,
          workPouch: env.workPouch ?? {},
          backpack: env.backpack ?? {},
          depositedQty: env.depositedQty,
          reclaimedQty: env.reclaimedQty,
        });

        break;
      }

      case 'DEATH_ALERT': {
        if (env.tombstone !== undefined && env.tombstone !== null) {
          this.callbacks.onDeathAlert?.({
            packetType: 'DEATH_ALERT',
            townId: env.townId ?? this.activeTownId,
            townName: env.townName ?? 'Anvil Valley',
            tombstone: env.tombstone,
            headline: env.headline ?? `${env.tombstone.victimName} passed away.`,
          });
        }

        break;
      }

      case 'TOWN_RESET_COMPLETE': {
        if (env.freshTownId !== undefined) {
          this.callbacks.onTownResetComplete?.({
            packetType: 'TOWN_RESET_COMPLETE',
            ok: env.ok ?? true,
            deadTownId: env.deadTownId ?? this.activeTownId,
            freshTownId: env.freshTownId,
            tombstonesCreated: env.tombstonesCreated ?? [],
            survival: env.survival ?? undefined,
            dayCycle: env.dayCycle ?? undefined,
            tombstones: env.tombstones ?? [],
          });
        }

        break;
      }

      case 'NPC_PERSONA_UPDATED': {
        if (env.persona !== undefined && env.npcId !== undefined) {
          const idx = extractNpcSlotIndex(env.npcId);

          if (idx >= 0) {
            this.setVillagerPersona(idx, env.persona);
          }
        }

        break;
      }

      case 'CMD_ACK': {
        if (env.cmdId !== undefined) {
          const priorEntry = peekOutboxCommand(env.cmdId);
          const left = acknowledgeOutboxCommand(env.cmdId);

          if (env.liquidCoinsFc !== undefined) {
            this.callbacks.onCmdAckBalance?.(env.liquidCoinsFc, {
              cmdId: env.cmdId,
              applied: env.applied === true,
              duplicate: env.duplicate === true,
              rejected: env.rejected === true,
              backpack: env.backpack,
              outboxEntry: priorEntry,
            });
          }

          if (env.playerCredit !== undefined) {
            this.callbacks.onCreditSync?.({
              playerLedger: env.playerCredit.ledger,
              playerReport: env.playerCredit,
              npcCredits: [],
              liquidCoinsFc: env.liquidCoinsFc,
            });
          }

          if (
            env.municipalFinance !== undefined &&
            env.municipalFinance !== null
          ) {
            this.callbacks.onTownFinanceSync?.(env.municipalFinance);
          }

          this.callbacks.onConnectionChange(
            true,
            this.activeTownId,
            env.seq ?? loadLastTownSeq(this.activeTownId),
            left
          );
        }

        break;
      }

      case 'ACCOUNT_EVENT': {
        if (env.event === 'ORDER_FILLED') {
          if (env.side === 'BUY_REQUEST' && env.itemId !== undefined) {
            this.callbacks.onRequestOrderDelivered?.(
              env.itemId,
              env.itemName ?? env.itemId,
              env.qty ?? 1,
              env.buyerDisplayName ?? 'Valley Supplier'
            );
          } else if (
            env.itemName !== undefined &&
            env.netCoinsEarnedFc !== undefined
          ) {
            this.callbacks.onSaleSettled(
              env.itemName,
              env.qty ?? 1,
              env.netCoinsEarnedFc,
              env.buyerDisplayName ?? 'Valley Trader',
              env.sellerCoinsAfter
            );
          }
        } else if (env.event === 'ORDER_EXPIRED' && env.itemId !== undefined) {
          this.callbacks.onMarketOrderExpiredRefund?.(
            env.side ?? 'SELL',
            env.itemId,
            env.itemName ?? env.itemId,
            env.qty ?? 1,
            env.refundedCoinsFc ?? 0,
            env.liquidCoinsFc
          );
        } else if (
          env.event === 'P2P_LOAN_REPAID' &&
          env.repaidCoinsFc !== undefined &&
          env.repaidCoinsFc > 0
        ) {
          this.callbacks.onP2pLoanRepaid?.(
            env.borrowerNpcName ?? 'Citizen',
            env.repaidCoinsFc,
            env.liquidCoinsFc
          );
        } else if (env.event === 'RAID_SETTLED') {
          const meta = loadStoredAccountMeta();

          if (env.playerAccount !== undefined && env.playerAccount !== null) {
            this.callbacks.onPlayerAccountHydrate?.({
              ...env.playerAccount,
              authorityRank:
                env.playerAccount.authorityRank ?? env.authorityRank,
            });
          } else if (
            env.backpack !== undefined ||
            env.liquidCoinsFc !== undefined ||
            env.authorityRank !== undefined
          ) {
            this.callbacks.onPlayerAccountHydrate?.({
              accountId: env.accountId ?? meta.accountId,
              displayName: meta.displayName,
              homeTownId: meta.homeTownId,
              liquidCoinsFc: env.liquidCoinsFc ?? this.initialCoinsFc,
              authorityRank: env.authorityRank,
              backpack: env.backpack ?? {},
            });
          }
        }

        break;
      }

      case 'ACCOUNT_SESSION':
      case 'AUTH_VERIFIED': {
        if (env.account !== undefined) {
          if (
            env.account.backpack !== undefined ||
            env.account.authorityRank !== undefined ||
            env.authorityRank !== undefined
          ) {
            this.callbacks.onPlayerAccountHydrate?.({
              accountId: env.account.accountId,
              displayName: env.account.displayName,
              homeTownId: env.account.homeTownId,
              liquidCoinsFc: env.account.liquidCoinsFc,
              authorityRank: env.account.authorityRank ?? env.authorityRank,
              backpack: env.account.backpack ?? {},
            });
          }
        }

        this.emitActiveRaidLockdownIfPresent(env);
        break;
      }

      case 'AUTH_REQUIRED': {
        recordSyncDiagnostic(
          env.message ?? 'Session token expired — re-authenticating Sui wallet'
        );
        sessionStorage.remove(SYNC_KEYS.sessionToken);

        if (!this.stopped) {
          void this.authenticateOverActiveSocket(this.initialCoinsFc).then(
            (ok) => {
              if (ok) {
                this.authBlocked = false;

                if (this.ws !== null && this.ws.readyState === WebSocket.OPEN) {
                  this.flushQueuedFrames(this.ws);
                }
              } else {
                this.authBlocked = true;
              }
            }
          );
        }

        break;
      }

      case 'ERROR': {
        recordSyncDiagnostic(env.message ?? 'WebSocket server frame error');

        break;
      }

      case 'RAID_STARTED': {
        const startedId = env.raidId ?? env.snapshot?.raidId;

        const blueprintBuildings =
          env.buildings !== undefined
            ? extractBlueprintBuildings(env.buildings)
            : undefined;

        if (startedId !== undefined && startedId.length > 0) {
          this.activeServerRaidId = startedId;
          this.raidStartedListener?.(
            startedId,
            blueprintBuildings !== undefined && blueprintBuildings.length > 0
              ? blueprintBuildings
              : undefined
          );
        }

        if (env.snapshot !== undefined) {
          this.raidSnapshotListener?.(env.snapshot);
        }

        break;
      }

      case 'RAID_SNAPSHOT': {
        if (
          env.raidId !== undefined &&
          env.tick !== undefined &&
          env.buildings !== undefined &&
          env.units !== undefined &&
          env.projectiles !== undefined
        ) {
          this.raidSnapshotListener?.({
            raidId: env.raidId,
            tick: env.tick,
            remainingSec: env.remainingSec ?? 0,
            destructionPct: env.destructionPct ?? 0,
            stars: env.stars ?? 0,
            seizedCoins: env.seizedCoins ?? 0,
            seizedFish: env.seizedFish ?? 0,
            seizedFirewood: env.seizedFirewood ?? 0,
            rallyRemainingSec: env.rallyRemainingSec ?? 0,
            mistRemainingSec: env.mistRemainingSec ?? 0,
            finished: env.finished === true,
            deployReserve: env.deployReserve ?? [],
            ordersUsed: env.ordersUsed ?? [],
            buildings: extractSnapshotBuildings(env.buildings),
            units: env.units,
            projectiles: env.projectiles,
          });
        }

        break;
      }

      case 'RAID_ENDED': {
        if (env.raidId !== undefined && env.outcome !== undefined) {
          if (this.activeServerRaidId === env.raidId) {
            this.activeServerRaidId = null;
          }

          this.raidEndedListener?.(env.raidId, env.outcome);
        }

        break;
      }

      case 'SEASON_STATE': {
        if (
          env.townId !== undefined &&
          env.season !== undefined &&
          env.seasonEndsAtMs !== undefined
        ) {
          this.callbacks.onSeasonState?.({
            townId: env.townId,
            season: env.season,
            cycleNumber: env.cycleNumber ?? 0,
            seasonEpochMs: env.seasonEpochMs ?? 0,
            seasonEndsAtMs: env.seasonEndsAtMs,
            winterMultiplier: env.winterMultiplier ?? 1,
            policy: env.policy ?? 'LAISSEZ_FAIRE',
          });
        }

        break;
      }

      case 'ECONOMY_SNAPSHOT': {
        if (
          env.townId !== undefined &&
          env.season !== undefined &&
          env.items !== undefined
        ) {
          this.callbacks.onEconomySnapshot?.({
            townId: env.townId,
            pricesVersion: env.pricesVersion ?? 1,
            season: env.season,
            policy: env.policy ?? 'LAISSEZ_FAIRE',
            items: env.items,
            subsidies: env.subsidies ?? [],
          });
        }

        break;
      }

      case 'HARVEST_RESULT': {
        if (
          env.townId !== undefined &&
          env.nodeId !== undefined &&
          env.itemId !== undefined &&
          env.cmdId !== undefined
        ) {
          this.callbacks.onHarvestResult?.({
            townId: env.townId,
            nodeId: env.nodeId,
            itemId: env.itemId,
            qty: env.qty ?? 1,
            bonusCoins: env.bonusCoins ?? 0,
            readyAtMs: env.readyAtMs ?? 0,
            cmdId: env.cmdId,
          });
        }

        break;
      }

      case 'HARVEST_COOLDOWN': {
        if (env.nodeId !== undefined) {
          this.callbacks.onHarvestRejected?.(
            env.nodeId,
            env.readyAtMs ?? 0
          );
        }

        break;
      }

      case 'MARKET_ORDER_OPENED':
      case 'MARKET_ORDER_FILLED':
      case 'MARKET_ORDER_CANCELLED': {
        notifyMarketTicker(env.packetType);

        break;
      }

      default:
        break;
    }
  }

  private applySingleIntentEnvelope(env: WireEnvelope): void {
    if (env.npcId === undefined) {
      return;
    }

    const idx = extractNpcSlotIndex(env.npcId);

    if (idx < 0) {
      return;
    }

    const actionType = env.action?.type ?? 'WALK_TO_LANDMARK';
    const isIndoors = env.isIndoors === true;
    const prev = this.overlays.get(idx);

    this.overlays.set(idx, {
      backendNpcId: env.npcId,
      name: prev?.name,
      ambitionDrive: env.ambitionDrive ?? prev?.ambitionDrive,
      ambitionLevel: env.ambitionLevel ?? prev?.ambitionLevel,
      campaignSupportPct: env.campaignSupportPct ?? prev?.campaignSupportPct,
      thought: env.thought ?? prev?.thought ?? 'Focused on today’s task.',
      speech: env.speech ?? null,
      coinsAfter: env.coinsAfter ?? prev?.coinsAfter ?? 180,
      actionType,
      isIndoors,
      persona: prev?.persona ?? null,
    });

    const targetNode = mapActionAndTileToStreetNode(
      actionType,
      env.toTileX ?? 32,
      env.toTileY ?? 32
    );

    const durationMs = Math.max(
      2800,
      (env.arriveAtMs ?? 0) - (env.departAtMs ?? 0)
    );

    // Zero React re-render: routes directly into Skia SharedValue flat buffer, passing server polyline to skip local A*!
    this.callbacks.onDirectCanvasIntent(
      idx,
      targetNode,
      isIndoors,
      durationMs,
      env.route,
      env.navVersion
    );

    if (
      env.coinsAfter !== undefined ||
      env.ambitionDrive !== undefined ||
      env.campaignSupportPct !== undefined
    ) {
      this.callbacks.onNpcIntentCredit?.({
        villagerIndex: idx,
        coinsAfter: env.coinsAfter ?? prev?.coinsAfter ?? 180,
        savingsFc: env.savingsFc,
        loanDebtFc: env.loanDebtFc,
        ambitionDrive: env.ambitionDrive,
        ambitionLevel: env.ambitionLevel,
        campaignSupportPct: env.campaignSupportPct,
      });
    }
  }
}

function decodeWireEnvelope(rawText: string): WireEnvelope | null {
  try {
    // SAFETY: Non-null, non-array JSON objects from `anvil-backend` conform to `WireEnvelope`.
    const parsed = JSON.parse(rawText) as WireEnvelope | null;

    if (parsed === null || Array.isArray(parsed)) {
      return null;
    }

    return parsed;
  } catch {
    return null;
  }
}

function decodeLayoutEnvelope(rawText: string): WireLayoutSyncEnvelope | null {
  try {
    // SAFETY: Packet type was verified as `TOWN_LAYOUT_SYNC` or `WORLD_LAYOUT_ACK` from `anvil-backend`.
    const parsed = JSON.parse(rawText) as WireLayoutSyncEnvelope | null;

    if (parsed === null || Array.isArray(parsed)) {
      return null;
    }

    return parsed;
  } catch {
    return null;
  }
}

function extractBlueprintBuildings(
  items: readonly (
    | ServerRaidSnapshotPayload['buildings'][number]
    | ServerRaidBlueprintBuilding
  )[]
): ServerRaidBlueprintBuilding[] {
  const out: ServerRaidBlueprintBuilding[] = [];

  for (let i = 0; i < items.length; i += 1) {
    const item = items[i];

    if ('x' in item && 'spriteKey' in item && 'maxHp' in item) {
      out.push(item);
    }
  }

  return out;
}

function extractSnapshotBuildings(
  items: readonly (
    | ServerRaidSnapshotPayload['buildings'][number]
    | ServerRaidBlueprintBuilding
  )[]
): ServerRaidSnapshotPayload['buildings'][number][] {
  const out: ServerRaidSnapshotPayload['buildings'][number][] = [];

  for (let i = 0; i < items.length; i += 1) {
    const item = items[i];

    if (!('x' in item)) {
      out.push(item);
    }
  }

  return out;
}

function extractNpcSlotIndex(npcId: string): number {
  const marker = '_npc_';
  const pos = npcId.lastIndexOf(marker);

  if (pos < 0) {
    return -1;
  }

  const num = Number(npcId.slice(pos + marker.length));

  if (!Number.isFinite(num) || num < 1) {
    return -1;
  }

  return Math.floor(num) - 1;
}

function requireActiveRpcDispatcher(): RpcStreamDispatcher {
  if (activeRpcDispatcher === null) {
    throw new Error('Live stream client is not initialized');
  }

  return activeRpcDispatcher;
}

export async function fetchTownsDirectory(options?: {
  readonly onlyPlayers?: boolean;
  readonly limit?: number;
}): Promise<DirectoryTownSummary[]> {
  const dispatcher = requireActiveRpcDispatcher();

  const env = await dispatcher.sendRpc((reqId) =>
    JSON.stringify({
      type: 'GET_TOWNS_DIRECTORY',
      reqId,
      limit: options?.limit ?? 30,
      onlyPlayers: options?.onlyPlayers === true,
    })
  );

  if (env.towns === undefined) {
    throw new Error(env.error ?? 'Failed to stream towns directory');
  }

  return [...env.towns];
}

export async function fetchTownChannelPage(options?: {
  readonly beforeCreatedAtMs?: number;
  readonly limit?: number;
}): Promise<TownChannelPagePayload> {
  const dispatcher = requireActiveRpcDispatcher();

  const env = await dispatcher.sendRpc((reqId) =>
    JSON.stringify({
      type: 'GET_TOWN_CHANNEL_HISTORY',
      reqId,
      beforeCreatedAtMs: options?.beforeCreatedAtMs,
      limit: options?.limit ?? 15,
    })
  );

  if (env.posts === undefined) {
    throw new Error(env.error ?? 'Failed to load Town Channel history');
  }

  return {
    posts: [...env.posts],
    hasMore: env.hasMore === true,
    nextCursorMs: env.nextCursorMs ?? null,
  };
}

export async function postTownChannelAnnouncement(
  body: string,
  category?: TownChannelCategory
): Promise<TownChannelPostPayload | null> {
  const dispatcher = requireActiveRpcDispatcher();

  let env = await dispatcher.sendRpc((reqId) =>
    JSON.stringify({
      type: 'POST_TOWN_CHANNEL',
      reqId,
      body,
      category,
    })
  );

  if (
    (env.status === 401 || env.packetType === 'AUTH_REQUIRED') &&
    (await dispatcher.authenticate())
  ) {
    env = await dispatcher.sendRpc((reqId) =>
      JSON.stringify({
        type: 'POST_TOWN_CHANNEL',
        reqId,
        body,
        category,
      })
    );
  }

  if (env.ok !== true) {
    throw new Error(env.error ?? 'Could not post announcement');
  }

  return env.post ?? null;
}

export async function startSummerElectionPoll(options: {
  readonly cycleIndex: number;
  readonly season: 'WINTER' | 'SUMMER';
  readonly approvalPct?: number;
}): Promise<ElectionPollStatePayload> {
  const dispatcher = requireActiveRpcDispatcher();

  let env = await dispatcher.sendRpc((reqId) =>
    JSON.stringify({
      type: 'START_ELECTION_POLL',
      reqId,
      cycleIndex: options.cycleIndex,
      season: options.season,
      approvalPct: options.approvalPct,
    })
  );

  if (
    (env.status === 401 || env.packetType === 'AUTH_REQUIRED') &&
    (await dispatcher.authenticate())
  ) {
    env = await dispatcher.sendRpc((reqId) =>
      JSON.stringify({
        type: 'START_ELECTION_POLL',
        reqId,
        cycleIndex: options.cycleIndex,
        season: options.season,
        approvalPct: options.approvalPct,
      })
    );
  }

  if (env.packetType === 'ELECTION_REJECTED') {
    throw new Error(env.error ?? 'Elections open in Summer.');
  }

  return {
    session: env.session ?? null,
    candidates: env.candidates ?? [],
    playerVotedCandidateId: env.playerVotedCandidateId ?? null,
  };
}

export async function castSummerElectionVote(options: {
  readonly candidateId: string;
  readonly cycleIndex: number;
  readonly season: 'WINTER' | 'SUMMER';
  readonly approvalPct?: number;
}): Promise<{
  readonly poll: ElectionPollStatePayload;
  readonly finalized: boolean;
}> {
  const dispatcher = requireActiveRpcDispatcher();

  let env = await dispatcher.sendRpc((reqId) =>
    JSON.stringify({
      type: 'CAST_ELECTION_VOTE',
      reqId,
      candidateId: options.candidateId,
      cycleIndex: options.cycleIndex,
      season: options.season,
      approvalPct: options.approvalPct,
    })
  );

  if (
    (env.status === 401 || env.packetType === 'AUTH_REQUIRED') &&
    (await dispatcher.authenticate())
  ) {
    env = await dispatcher.sendRpc((reqId) =>
      JSON.stringify({
        type: 'CAST_ELECTION_VOTE',
        reqId,
        candidateId: options.candidateId,
        cycleIndex: options.cycleIndex,
        season: options.season,
        approvalPct: options.approvalPct,
      })
    );
  }

  if (env.packetType === 'ELECTION_REJECTED') {
    throw new Error(env.error ?? 'Could not cast vote right now.');
  }

  return {
    poll: {
      session: env.session ?? null,
      candidates: env.candidates ?? [],
      playerVotedCandidateId: env.playerVotedCandidateId ?? null,
    },
    finalized: env.finalized === true,
  };
}

async function sendMiningRpc(
  buildFrame: (reqId: string) => string
): Promise<MiningRpcResult> {
  const dispatcher = requireActiveRpcDispatcher();
  let env = await dispatcher.sendRpc(buildFrame);

  if (
    (env.status === 401 || env.packetType === 'AUTH_REQUIRED') &&
    (await dispatcher.authenticate())
  ) {
    env = await dispatcher.sendRpc(buildFrame);
  }

  if (env.packetType === 'WS_RPC_ERROR' || env.ok === false) {
    throw new Error(env.error ?? 'Echo Cave expedition request failed.');
  }

  if (env.miningState === undefined || env.miningState === null) {
    throw new Error(env.error ?? 'Missing mining state from server.');
  }

  return {
    miningState: env.miningState,
    loot: env.loot,
    liquidCoinsFc: env.liquidCoinsFc,
    backpack: env.backpack,
  };
}

export async function fetchMiningState(): Promise<MiningRpcResult> {
  return sendMiningRpc((reqId) =>
    JSON.stringify({
      type: 'GET_MINING_STATE',
      reqId,
    })
  );
}

export async function startMiningExpedition(
  depth: MiningDepthLevel,
  hireMinerCount: number
): Promise<MiningRpcResult> {
  return sendMiningRpc((reqId) =>
    JSON.stringify({
      type: 'START_MINING_EXPEDITION',
      reqId,
      depth,
      hireMinerCount: Math.max(0, Math.min(3, Math.floor(hireMinerCount))),
    })
  );
}

export async function hireExpeditionMiner(
  hireMinerCount: number
): Promise<MiningRpcResult> {
  return sendMiningRpc((reqId) =>
    JSON.stringify({
      type: 'HIRE_EXPEDITION_MINER',
      reqId,
      hireMinerCount: Math.max(1, Math.min(3, Math.floor(hireMinerCount))),
    })
  );
}

export async function claimMiningExpedition(): Promise<MiningRpcResult> {
  return sendMiningRpc((reqId) =>
    JSON.stringify({
      type: 'CLAIM_MINING_EXPEDITION',
      reqId,
    })
  );
}

export async function repairPickaxe(): Promise<MiningRpcResult> {
  return sendMiningRpc((reqId) =>
    JSON.stringify({
      type: 'REPAIR_PICKAXE',
      reqId,
    })
  );
}

export async function fetchTownCrimeReport(
  townId?: string
): Promise<TownCrimeReportPayload> {
  const dispatcher = requireActiveRpcDispatcher();

  const env = await dispatcher.sendRpc((reqId) =>
    JSON.stringify({
      type: 'GET_TOWN_CRIME_REPORT',
      reqId,
      townId,
    })
  );

  if (env.crimeReport === undefined || env.crimeReport === null) {
    throw new Error(env.error ?? 'Failed to load town crime report.');
  }

  return env.crimeReport;
}

async function sendPlayerCrimeRpc(
  buildFrame: (reqId: string) => string
): Promise<PlayerCrimeRpcResult> {
  const dispatcher = requireActiveRpcDispatcher();
  let env = await dispatcher.sendRpc(buildFrame);

  if (
    (env.status === 401 || env.packetType === 'AUTH_REQUIRED') &&
    (await dispatcher.authenticate())
  ) {
    env = await dispatcher.sendRpc(buildFrame);
  }

  if (env.packetType === 'WS_RPC_ERROR' || env.ok === false) {
    throw new Error(env.error ?? 'Outlaw action failed.');
  }

  if (env.playerCrimeState === undefined || env.playerCrimeState === null) {
    throw new Error(env.error ?? 'Missing outlaw state from server.');
  }

  return {
    playerCrimeState: env.playerCrimeState,
    crimeReport: env.crimeReport ?? null,
    caught: env.caught,
    stolenFc: env.stolenFc,
    finePaidFc: env.finePaidFc,
    bailPaidFc: env.bailPaidFc,
    impeachedMayor: env.impeachedMayor,
    headline: env.headline,
    liquidCoinsFc: env.liquidCoinsFc,
    treasuryAfterFc: env.treasuryAfterFc,
    officeHolder: env.officeHolder,
    officeHolderNpcId: env.officeHolderNpcId,
    officeHolderName: env.officeHolderName,
  };
}

export async function fetchPlayerCrimeState(): Promise<PlayerCrimeRpcResult> {
  return sendPlayerCrimeRpc((reqId) =>
    JSON.stringify({
      type: 'GET_PLAYER_CRIME_STATE',
      reqId,
    })
  );
}

export async function toggleOutlawMode(
  outlawEnabled: boolean
): Promise<PlayerCrimeRpcResult> {
  return sendPlayerCrimeRpc((reqId) =>
    JSON.stringify({
      type: 'TOGGLE_OUTLAW_MODE',
      reqId,
      outlawEnabled,
    })
  );
}

export async function commitPlayerCrime(
  crimeKind: PlayerCrimeKind,
  targetBuildingId?: string,
  targetLabel?: string
): Promise<PlayerCrimeRpcResult> {
  return sendPlayerCrimeRpc((reqId) =>
    JSON.stringify({ type: 'COMMIT_PLAYER_CRIME', reqId, crimeKind, buildingId: targetBuildingId, name: targetLabel })
  );
}

export async function payCrimeBail(): Promise<PlayerCrimeRpcResult> {
  return sendPlayerCrimeRpc((reqId) =>
    JSON.stringify({
      type: 'PAY_CRIME_BAIL',
      reqId,
    })
  );
}

export async function fetchInterTownOrders(options?: {
  readonly scope?: MarketOrderScope;
  readonly townId?: string;
}): Promise<InterTownMarketOrder[]> {
  const dispatcher = requireActiveRpcDispatcher();

  const env = await dispatcher.sendRpc((reqId) =>
    JSON.stringify({
      type: 'GET_MARKET_ORDERS',
      reqId,
      scope: options?.scope,
      townId: options?.townId,
    })
  );

  if (env.orders === undefined) {
    throw new Error(env.error ?? 'Failed to stream marketplace orders');
  }

  return [...env.orders];
}

export async function postInterTownOrder(
  itemId: BackendPricingItemId,
  qty: number,
  unitPriceFc: number,
  options?: {
    readonly scope?: MarketOrderScope;
    readonly side?: MarketOrderSide;
    readonly townId?: string;
  }
): Promise<InterTownMarketOrder> {
  const dispatcher = requireActiveRpcDispatcher();
  let meta = loadStoredAccountMeta();

  const buildBody = (reqId: string, sellerAccountId: string): string =>
    JSON.stringify({
      type: 'POST_MARKET_ORDER',
      reqId,
      sellerAccountId,
      itemId,
      qty,
      unitPriceFc,
      scope: options?.scope ?? 'INTER_TOWN',
      side: options?.side ?? 'SELL',
      townId: options?.townId,
    });

  let env = await dispatcher.sendRpc((reqId) =>
    buildBody(reqId, meta.accountId)
  );

  if (
    (env.status === 401 || env.packetType === 'AUTH_REQUIRED') &&
    (await dispatcher.authenticate())
  ) {
    meta = loadStoredAccountMeta();
    env = await dispatcher.sendRpc((reqId) => buildBody(reqId, meta.accountId));
  }

  if (env.ok !== true || env.order === undefined) {
    throw new Error(env.error ?? 'Order failed over live stream');
  }

  return env.order;
}

export async function fulfillInterTownOrder(
  orderId: string
): Promise<FulfillOrderResult> {
  const dispatcher = requireActiveRpcDispatcher();
  let meta = loadStoredAccountMeta();

  let env = await dispatcher.sendRpc((reqId) =>
    JSON.stringify({
      type: 'FULFILL_MARKET_ORDER',
      reqId,
      orderId,
      buyerAccountId: meta.accountId,
    })
  );

  if (
    (env.status === 401 || env.packetType === 'AUTH_REQUIRED') &&
    (await dispatcher.authenticate())
  ) {
    meta = loadStoredAccountMeta();
    env = await dispatcher.sendRpc((reqId) =>
      JSON.stringify({
        type: 'FULFILL_MARKET_ORDER',
        reqId,
        orderId,
        buyerAccountId: meta.accountId,
      })
    );
  }

  if (
    env.ok !== true ||
    env.order === undefined ||
    env.buyerCoinsAfter === undefined
  ) {
    throw new Error(env.error ?? 'Fulfill failed over live stream');
  }

  return {
    buyerCoinsAfter: env.buyerCoinsAfter,
    sellerNetFc: env.sellerNetFc,
    order: env.order,
  };
}

export async function cancelInterTownOrder(
  orderId: string
): Promise<CancelOrderResult> {
  const dispatcher = requireActiveRpcDispatcher();
  let meta = loadStoredAccountMeta();

  let env = await dispatcher.sendRpc((reqId) =>
    JSON.stringify({
      type: 'CANCEL_MARKET_ORDER',
      reqId,
      orderId,
      requesterAccountId: meta.accountId,
    })
  );

  if (
    (env.status === 401 || env.packetType === 'AUTH_REQUIRED') &&
    (await dispatcher.authenticate())
  ) {
    meta = loadStoredAccountMeta();
    env = await dispatcher.sendRpc((reqId) =>
      JSON.stringify({
        type: 'CANCEL_MARKET_ORDER',
        reqId,
        orderId,
        requesterAccountId: meta.accountId,
      })
    );
  }

  if (env.ok !== true) {
    throw new Error(env.error ?? 'Cancel failed over live stream');
  }

  return {
    order: env.order,
    refundedCoinsFc: env.refundedCoinsFc ?? 0,
  };
}

export interface VillagerChatCarryItem {
  readonly item: string;
  readonly qty: number;
}

export interface VillagerChatHistoryLine {
  readonly sender: 'player' | 'npc';
  readonly text: string;
}

export type VillagerChatOffer =
  | { readonly kind: 'NONE' }
  | {
      readonly kind: 'GIFT_TO_PLAYER';
      readonly offerId?: string;
      readonly coinsFc: number;
      readonly itemName: string | null;
      readonly itemQty: number;
    }
  | {
      readonly kind: 'REQUEST_FROM_PLAYER';
      readonly offerId?: string;
      readonly coinsFc: number;
      readonly reason: string;
    }
  | {
      readonly kind: 'LOAN_REQUEST_FROM_PLAYER';
      readonly offerId?: string;
      readonly principalFc: number;
      readonly interestPct: number;
      readonly paybackHours: number;
      readonly repayTotalFc: number;
      readonly reason: string;
    }
  | {
      readonly kind: 'DATE_INVITE';
      readonly message: string;
    }
  | {
      readonly kind: 'FAITH_INVITE';
      readonly religionId: string;
      readonly religionName: string;
      readonly message: string;
    }
  | {
      readonly kind: 'FRIEND_REQUEST';
      readonly message: string;
    }
  | {
      readonly kind: 'BARTER_PROPOSAL';
      readonly offerId?: string;
      readonly npcGivesItem: string | null;
      readonly npcGivesQty: number;
      readonly npcGivesCoinsFc: number;
      readonly playerGivesItem: string | null;
      readonly playerGivesQty: number;
      readonly playerGivesCoinsFc: number;
    };

export type VillagerBarterDecision = 'NONE' | 'ACCEPT' | 'DECLINE' | 'COUNTER';

export interface PerformedChatActionPayload {
  readonly tool:
    | 'CHANGE_OCCUPATION'
    | 'SEND_MONEY_TO_NPC'
    | 'SEND_MONEY_TO_PLAYER'
    | 'JOIN_MOVEMENT'
    | 'INSPECT_SELF'
    | 'INSPECT_NPC'
    | 'START_RELATIONSHIP'
    | 'PROPOSE_MARRIAGE'
    | 'HAVE_OFFSPRING'
    | 'COMMISSION_BUILDER'
    | 'MESSAGE_AGENT'
    | 'APPROACH_AND_CHAT'
    | 'REQUEST_FROM_PLAYER'
    | 'MINE_ECHO_CAVE'
    | 'COMBINE_AND_SELL'
    | 'FARM_VALLEY_CROP'
    | 'TRADE_ON_MARKETPLACE'
    | 'PROPOSE_BARTER_SWAP'
    | 'POST_JOB_OFFER'
    | 'COMMIT_HEIST'
    | 'DECLARE_MAYOR_CANDIDACY'
    | 'CAMPAIGN_TO_NEIGHBOR'
    | 'ANNOUNCE_TO_TOWN'
    | 'ORGANIZE_PROTEST'
    | 'MANAGE_BUSINESS_STAFF'
    | 'MANAGE_COTTAGE_RENTAL'
    | 'ENACT_MAYOR_GOVERNANCE'
    | 'LEAD_MINING_EXPEDITION'
    | 'REPAIR_PICKAXE'
    | 'PICKPOCKET_TARGET'
    | 'PAY_CRIME_BAIL'
    | 'VALLEY_BANK_LOAN'
    | 'BUY_FROM_MARKETPLACE'
    | 'ADJUST_SELLING_PRICE'
    | 'INSPECT_ALL_NPCS'
    | 'INSPECT_MARKET_GOODS'
    | 'REQUEST_PERSONAL_LOAN'
    | 'ASK_FOR_ADVICE'
    | 'MAKE_FRIEND';
  readonly summary: string;
  readonly actorNpcName: string;
  readonly targetNpcName?: string;
  readonly amountFc?: number;
  readonly newOccupation?: string;
  readonly movement?: string;
  readonly buildingKind?: string;
  readonly jointCreditScore?: number;
  readonly childName?: string;
  readonly homeBuildingId?: string;
  readonly timestampMs: number;
}

export interface VillagerChatTurnPayload {
  readonly reply: string;
  readonly offer: VillagerChatOffer;
  readonly barterDecision: VillagerBarterDecision;
  readonly usedLiveModel: boolean;
  readonly errorReason?: string;
  readonly performedActions?: readonly PerformedChatActionPayload[];
  readonly settledOnServer?: boolean;
  readonly authoritativePlayerCoinsFc?: number;
  readonly authoritativePlayerBackpack?: Readonly<Partial<Record<BackendPricingItemId, number>>>;
  readonly authoritativeNpcCoinsFc?: number;
}

/** Wallet-style swap the player builds in the Barter drawer; the villager's LLM decides ACCEPT / COUNTER / DECLINE. */
export interface ProposedBarterInput {
  readonly playerGivesItem: string | null;
  readonly playerGivesQty: number;
  readonly playerGivesCoinsFc: number;
  readonly npcGivesItem: string | null;
  readonly npcGivesQty: number;
  readonly npcGivesCoinsFc: number;
  readonly playerOfferValueFc: number;
  readonly npcAskValueFc: number;
}

export interface SendVillagerChatInput {
  readonly proposedBarter?: ProposedBarterInput;
  readonly backendNpcId: string;
  readonly villagerName: string;
  readonly villagerRole: string;
  readonly villagerPersonality: string;
  readonly villagerAmbitionDrive?: NpcAmbitionDrive;
  readonly villagerAmbitionLevel?: number;
  readonly villagerCampaignSupportPct?: number;
  readonly villagerCoins: number;
  readonly villagerCreditScore: number;
  readonly villagerInventory: readonly VillagerChatCarryItem[];
  readonly playerCoins: number;
  readonly playerCreditScore: number;
  readonly playerInventory: readonly VillagerChatCarryItem[];
  readonly playerMessage: string;
  readonly history: readonly VillagerChatHistoryLine[];
}

export type SendVillagerChatResult =
  | { readonly ok: true; readonly turn: VillagerChatTurnPayload }
  | { readonly ok: false; readonly error: string };

export async function sendVillagerChatMessage(
  input: SendVillagerChatInput
): Promise<SendVillagerChatResult> {
  if (activeChatStreamDispatcher === null) {
    return {
      ok: false,
      error: 'Not connected to the Anvil AI server. Check your connection and try again.',
    };
  }

  const wsResult = await activeChatStreamDispatcher(input);

  if (wsResult === null) {
    return {
      ok: false,
      error: 'Live AI chat is temporarily unavailable on the server. Please try again shortly.',
    };
  }

  if (wsResult.usedLiveModel === false) {
    return {
      ok: false,
      error:
        wsResult.errorReason ??
        'Live AI chat model is currently unavailable (check OpenRouter API quota).',
    };
  }

  return { ok: true, turn: wsResult };
}

export type { TownRevenueSummaryPayload };

export interface SurvivalRpcEnvelopeOut {
  readonly packetType?: string;
  readonly reqId?: string;
  readonly ok?: boolean;
  readonly error?: string;
  readonly summary?: string;
  readonly treasuryFc?: number;
  readonly stockByItem?: Readonly<Partial<Record<BackendPricingItemId, number>>>;
  readonly armyUpgrades?: TownArmyUpgradesMap;
  readonly defenseUpgrades?: TownDefenseUpgradesMap;
  readonly nextUpgradeCosts?: NextUpgradeCostsPayload;
  readonly paidFromTreasury?: boolean;
  readonly steppedDownFromMayor?: boolean;
  readonly municipalFinance?: TownMunicipalFinancePayload | null;
  readonly isWorkHours?: boolean;
  readonly destination?: WorkPouchDestination;
  readonly employerBuildingId?: string | null;
  readonly employerLabel?: string | null;
  readonly workPouch?: Readonly<Partial<Record<BackendPricingItemId, number>>>;
  readonly depositedQty?: number;
  readonly reclaimedQty?: number;
  readonly liquidCoinsFc?: number;
  readonly farmState?: GreenhouseFarmState;
  readonly plantFeePaidFc?: number;
  readonly claimedPassiveFc?: number;
  readonly ranchState?: LivestockRanchState;
  readonly harvested?: readonly {
    readonly cropKind: string;
    readonly itemId: BackendPricingItemId;
    readonly qty: number;
  }[];
  readonly seedItemId?: BackendPricingItemId;
  readonly usedFeedItemId?: BackendPricingItemId;
  readonly produceItemId?: BackendPricingItemId;
  readonly qtyCollected?: number;
  readonly livestockItemId?: BackendPricingItemId;
  readonly earnedFc?: number;
  readonly fishItemId?: BackendPricingItemId;
  readonly fishName?: string;
  readonly travellers?: readonly TravellerPresence[];
  readonly metrics?: TownTravellerMetricsPayload;
  readonly playerSaleNotifications?: readonly TravellerPlayerSaleNotification[];
  readonly slots?: readonly {
    readonly slotIndex: number;
    readonly status: 'IDLE' | 'MILLING' | 'READY';
    readonly recipeId: 'CORN_TO_FEED' | 'WHEAT_TO_FLOUR' | null;
    readonly inputItemId: BackendPricingItemId | null;
    readonly outputItemId: BackendPricingItemId | null;
    readonly outputQty: number;
    readonly startedAtMs: number | null;
    readonly readyAtMs: number | null;
  }[];
  readonly collectedItemId?: BackendPricingItemId;
  readonly collectedQty?: number;
  readonly serverNowMs?: number;
  readonly religionSnapshot?: {
    readonly townId: string;
    readonly playerReligionId:
      | 'ETERNAL_RIME'
      | 'HEARTHFIRE_COVENANT'
      | 'PINE_SPIRIT_CIRCLE'
      | null;
    readonly isPlayerPriest?: boolean;
    readonly religions: readonly {
      readonly id:
        | 'ETERNAL_RIME'
        | 'HEARTHFIRE_COVENANT'
        | 'PINE_SPIRIT_CIRCLE';
      readonly name: string;
      readonly altarBuildingId: string;
      readonly altarName: string;
      readonly tenet: string;
      readonly belief?: string;
      readonly pitchTemplate?: string;
      readonly beliefAuthorName?: string;
      readonly beliefSource?: 'PRIEST_AI' | 'PRIEST_PLAYER' | 'DEFAULT';
      readonly accentColor: string;
      readonly followerCount: number;
      readonly altarTreasuryFc: number;
      readonly totalOfferingsFc?: number;
      readonly totalDistributedToPriestsFc?: number;
      readonly priestNames: readonly string[];
    }[];
    readonly npcReligionById?: Readonly<
      Record<
        string,
        'ETERNAL_RIME' | 'HEARTHFIRE_COVENANT' | 'PINE_SPIRIT_CIRCLE'
      >
    >;
    readonly npcReligionByName?: Readonly<
      Record<
        string,
        'ETERNAL_RIME' | 'HEARTHFIRE_COVENANT' | 'PINE_SPIRIT_CIRCLE'
      >
    >;
  } | null;
  readonly backpack?: Readonly<Partial<Record<BackendPricingItemId, number>>>;
  readonly meatQty?: number;
  readonly leatherQty?: number;
  readonly producedQty?: number;
  readonly unitPriceFc?: number;
  readonly totalCostFc?: number;
  readonly tipMultiplier?: number;
  readonly approvalBoostedNpcName?: string | null;
  readonly shopSupply?: {
    readonly buildingId: string;
    readonly townId: string;
    readonly shopKind: string;
    readonly ownerType: 'TOWN' | 'PLAYER' | 'NPC';
    readonly ownerId: string;
    readonly autoBuyEnabled: boolean;
    readonly stockpile: Readonly<Partial<Record<BackendPricingItemId, number>>>;
    readonly shelfStock: Readonly<Partial<Record<BackendPricingItemId, number>>>;
    readonly haltedReason: string | null;
    readonly lastUpdatedAtMs: number;
  } | null;
  readonly shelfPricesFc?: Readonly<Record<string, number>>;
  readonly listings?: readonly AggregatedMarketplaceListingWire[];
  readonly marketFeePct?: number;
  readonly foodTaxPct?: number;
  readonly marketplaceFeeFc?: number;
  readonly isCaravanImport?: boolean;
  readonly vipContract?: {
    readonly contractId: string;
    readonly patronNpcId: string;
    readonly patronName: string;
    readonly patronRole: string;
    readonly itemId: BackendPricingItemId;
    readonly qty: number;
    readonly payoutFc: number;
    readonly approvalBonusPct: number;
    readonly expiresAtMs: number;
  } | null;
  readonly vipContracts?: readonly {
    readonly contractId: string;
    readonly patronNpcId: string;
    readonly patronName: string;
    readonly patronRole: string;
    readonly itemId: BackendPricingItemId;
    readonly qty: number;
    readonly payoutFc: number;
    readonly approvalBonusPct: number;
    readonly expiresAtMs: number;
  }[];
  readonly vaultedCoinsFc?: number;
  readonly itemId?: BackendPricingItemId;
  readonly itemName?: string;
  readonly qty?: number;
  readonly donatedCount?: number;
  readonly supportersGained?: number;
  readonly neutralCount?: number;
  readonly opposedCount?: number;
  readonly playerApprovalPct?: number;
  readonly incumbentApprovalPct?: number;
  readonly usedLiveDecider?: boolean;
  readonly mayorContenders?: readonly MayorContenderPayload[];
  readonly officeHolder?: OfficeHolder;
  readonly officeHolderNpcId?: string | null;
  readonly officeHolderName?: string;
  readonly summaryHeadline?: string;
  readonly survival?: PlayerSurvivalPayload | null;
  readonly dayCycle?: TownDayCyclePayload | null;
  readonly tombstones?: readonly WorldTombstonePayload[];
  readonly hospitalHealFeeFc?: number;
  readonly reviveEstimateFc?: number;
  readonly doctors?: readonly HospitalDoctorSummary[];
  readonly freshTownId?: string;
  readonly deadTownId?: string;
  readonly tombstonesCreated?: readonly WorldTombstonePayload[];
  readonly quality?: 'GOOD' | 'PERFECT';
  readonly challengeId?: string;
  readonly durationsMs?: readonly number[];
  readonly biteDelayMs?: number;
  readonly goldMin?: number;
  readonly goldMax?: number;
  readonly trainedArmyUnits?: Readonly<Partial<Record<ArmyUnitKey, number>>>;
  readonly logsYielded?: number;
  readonly seedYielded?: number;
  readonly outputItemId?: BackendPricingItemId;
  readonly outputQty?: number;
  readonly activeConstructions?: readonly {
    readonly id: string;
    readonly label: string;
    readonly buildingKind: string;
    readonly builderName: string;
    readonly startedAtMs: number;
    readonly completeAtMs: number;
    readonly remainingMs: number;
  }[];
  readonly planksAvailable?: number;
  readonly nailsAvailable?: number;
  readonly speedBoostSec?: number;
  readonly patients?: readonly {
    readonly npcId: string;
    readonly name: string;
    readonly role: string;
    readonly hp: number;
    readonly warmth: number;
    readonly hunger: number;
    readonly symptom: 'INJURY' | 'FROSTBITE' | 'EXHAUSTION';
    readonly neededRemedy: 'healing_salve' | 'warmth_tea' | 'fish_stew';
    readonly clinicFeeFc: number;
  }[];
  readonly remedyStock?: {
    readonly healing_salve: number;
    readonly warmth_tea: number;
    readonly fish_stew: number;
  };
  readonly treatedNpcName?: string;
  readonly applicants?: readonly {
    readonly npcId: string;
    readonly name: string;
    readonly role: string;
    readonly coins: number;
    readonly loanDebtFc: number;
    readonly creditScore: number;
    readonly tier: string;
    readonly ownedAssetsCount: number;
    readonly maxLoanLimitFc: number;
    readonly requestedFc: number;
    readonly aprPct: number;
    readonly riskLevel: 'LOW' | 'MEDIUM' | 'HIGH';
  }[];
  readonly bankReserveFc?: number;
  readonly deterrencePct?: number;
  readonly checkpoints?: readonly {
    readonly sector: 'MARKET' | 'BANK' | 'STOREHOUSE' | 'GATE';
    readonly label: string;
    readonly readyAtMs: number;
  }[];
  readonly wantedOutlaws?: readonly {
    readonly npcId: string;
    readonly name: string;
    readonly coins: number;
    readonly tileX: number;
    readonly tileY: number;
    readonly bountyFc: number;
  }[];
  readonly recoveredFc?: number;
  readonly buildingId?: string;
  readonly level?: number;
  readonly pendingUpgradeLevel?: number | null;
  readonly upgradeStartedAtMs?: number | null;
  readonly upgradeCompleteAtMs?: number | null;
  readonly businesses?: readonly ServerBusinessLedgerPayload[];
}

export interface AggregatedMarketplaceListingWire {
  readonly itemId: BackendPricingItemId;
  readonly itemName: string;
  readonly category:
    | 'LIVESTOCK_FEED'
    | 'TIMBER_ORE'
    | 'FOOD'
    | 'CROPS_FISH'
    | 'SEEDS'
    | 'TOOLS_CRAFT';
  readonly unitPriceFc: number;
  readonly baseShopUnitFc: number;
  readonly foodTaxPerUnitFc: number;
  readonly availableQty: number;
  readonly dailyCap: number | null;
  readonly isCaravanImport: boolean;
}

export async function dispatchAuthenticatedSurvivalRpc(
  buildFrame: (reqId: string) => string
): Promise<SurvivalRpcEnvelopeOut> {
  const dispatcher = requireActiveRpcDispatcher();
  let env = await dispatcher.sendRpc(buildFrame);

  if (
    (env.status === 401 || env.packetType === 'AUTH_REQUIRED') &&
    (await dispatcher.authenticate())
  ) {
    env = await dispatcher.sendRpc(buildFrame);
  }

  return env;
}

export interface BackendCreditLedgerPayload {
  readonly liquidCoinsFc: number;
  readonly savingsFc: number;
  readonly totalEarnedFc: number;
  readonly totalSpentFc: number;
  readonly loanDebtFc: number;
  readonly totalRepaidFc: number;
  readonly loansCleared: number;
}

export interface BackendCreditReportPayload {
  readonly score: number;
  readonly tier: 'Excellent' | 'Good' | 'Fair' | 'Building';
  readonly maxLoanLimitFc: number;
  readonly availableCreditFc: number;
  readonly interestRatePct: number;
  readonly savingsBonusPts: number;
  readonly earningBonusPts: number;
  readonly spendingDisciplinePts: number;
  readonly debtHistoryPts: number;
  readonly ledger: BackendCreditLedgerPayload;
}

export interface BackendNpcCreditRowPayload {
  readonly npcId: string;
  readonly name: string;
  readonly role: string;
  readonly ambitionDrive?: NpcAmbitionDrive;
  readonly ambitionLevel?: number;
  readonly campaignSupportPct?: number;
  readonly coins: number;
  readonly savingsFc: number;
  readonly loanDebtFc: number;
  readonly totalEarnedFc?: number;
  readonly totalSpentFc?: number;
  readonly totalRepaidFc?: number;
  readonly loansCleared?: number;
  readonly score: number;
  readonly tier: 'Excellent' | 'Good' | 'Fair' | 'Building';
}
