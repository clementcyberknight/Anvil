import { FlashList } from '@shopify/flash-list';
import { SymbolView } from 'expo-symbols';
import { memo, useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
} from 'react-native';

import {
  ArmyUnitPortrait,
  AtlasIconSprite,
  HeroOutfitPortrait,
  VillagerSpritePortrait,
} from '@/components/town/atlas-sprite';
import { FriendsChatsPanel } from '@/components/town/friends-chats-panel';
import { MarketOrderBoard } from '@/components/town/market-order-board';
import { WOOD_THEME } from '@/components/town/wood-theme';
import { KeyboardChatFlashListScroll } from '@/components/ui/keyboard-chat-list-scroll';
import { ARMY_ATTACK_FRAMES } from '@/game/army-action-atlas';
import {
  getArmyTierVisualLabel,
  getNextArmyEvolutionMilestone,
  resolveArmyUnitVisualTier,
} from '@/game/army-tier-atlas';
import {
  computeMunicipalTreasuryCredit,
} from '@/game/business-payroll';
import {
  isCosmeticOwned,
  isV3HeroOutfitKey,
  loadEquippedCosmetics,
  saveEquippedCosmetics,
  type CosmeticSlot,
  type EquippedCosmetics,
} from '@/game/cosmetic-skins';
import { getPouchQty, type PouchEntry } from '@/game/economy-engine';
import {
  buildFriendsAndRecentChatsDirectory,
  type FriendOrChatAgentEntry,
} from '@/game/friends-chat-directory';
import {
  HERO_OUTFIT_OPTIONS,
  isHeroOutfitKey,
  type HeroOutfitKey,
} from '@/game/hero-outfit-atlas';
import { ensureCosmeticStorageRegistered } from '@/lib/cosmetic-storage';
import {
  equipCosmeticOnServer,
  fetchCosmeticsProfile,
} from '@/lib/sync/phase4-sync';
import type { GameIconKey } from '@/game/icon-atlas';
import {
  buildLivePlayerRaidBlueprint,
  clampUpgradeLevel,
  DEFENSE_UPGRADE_SPECS,
  getDefenseUpgradePreviewCost,
  getUpgradeStatMultiplier,
  MAX_UPGRADE_LEVEL,
  MILITARY_RATION_ITEM_ID,
  type RivalTownBlueprint,
} from '@/game/raid-engine';
import { loadRecentVillagerChatThreads } from '@/game/town-history-db';
import {
  type ArmyUnitKey,
  canHoldSummerElection,
  clampArmyUpgradeLevel,
  computeArmyTreasuryBudget,
  type ElectionBallotResult,
  getArmyAttackMultiplier,
  getArmyHpMultiplier,
  getArmyUpgradePreviewCost,
  getRaidCommandRules,
  getTotalWarbandCount,
  getUnitTrainingCoinCost,
  MAX_ARMY_UPGRADE_LEVEL,
  MAX_BUSINESS_TAX_PCT,
  MIN_BUSINESS_TAX_PCT,
  OFFICE_HOLDER_META,
  type TownGovernanceState,
} from '@/game/town-governance';
import { formatTownChannelCategoryLabel } from '@/game/npc-ui-mappers';
import {
  resolveVillagerPortraitRoleRow,
  type TownVillagerProfile,
} from '@/game/town-villagers';
import type { Season } from '@/game/types';
import {
  VILLAGER_ROLE_LABEL,
  VILLAGER_ROLE_ROW,
  type VillagerRoleKey,
} from '@/game/villager-atlas';
import {
  type BackendPricingItemId,
  castSummerElectionVote,
  type DirectoryTownSummary,
  type ElectionPollStatePayload,
  fetchTownChannelPage,
  fetchTownsDirectory,
  loadStoredAccountMeta,
  type MarketOrderSide,
  type MayorContenderPayload,
  type NextUpgradeCostsPayload,
  postTownChannelAnnouncement,
  type RaidDefenseUpgradeKey,
  type ServerBusinessLedgerPayload,
  startSummerElectionPoll,
  type TownArmyUpgradesMap,
  type TownChannelCategory,
  type TownChannelPostPayload,
  type TownDefenseUpgradesMap,
  type TownMunicipalFinancePayload,
  type TownSocialSnapshotPayload,
} from '@/lib/anvil-live-sync';
import {
  upgradeArmyUnitRpc,
  upgradeDefenseRpc,
} from '@/lib/sync/governance-sync';
import {
  resolveLiveTownCivicMetrics,
  resolveLiveTownRevenueSummary,
} from '@/lib/sync/civic-stats-sync';
import type { TownTravellerMetricsPayload } from '@/lib/sync/travellers-sync';
import {
  isLegacyOrWalletUsername,
  sanitizePlayerUsername,
} from '@/lib/sync/player-username';
import {
  formatReligionDisplayName,
  type TownReligionSnapshot,
} from '@/lib/sync/religion-sync';

interface TownHallModalProps {
  readonly visible: boolean;
  readonly season: Season;
  readonly seasonCycleNumber: number;
  readonly residentialCount: number;
  readonly economyBuildingCount: number;
  readonly populationCount: number;
  readonly populationCap: number;
  readonly coins: number;
  readonly pouchEntries: readonly PouchEntry[];
  readonly governance: TownGovernanceState;
  readonly lastElection: ElectionBallotResult | null;
  readonly villagers?: readonly TownVillagerProfile[];
  readonly mayorContenders?: readonly MayorContenderPayload[];
  readonly townChannelPosts?: readonly TownChannelPostPayload[];
  readonly electionPoll?: ElectionPollStatePayload | null;
  readonly onElectionPollUpdate?: (poll: ElectionPollStatePayload) => void;
  readonly initialTab?: TownHallTab;
  readonly liveConnected?: boolean;
  readonly playerName?: string;
  readonly playerOutfit?: HeroOutfitKey;
  readonly playerOccupation?: VillagerRoleKey;
  readonly socialSnapshot?: TownSocialSnapshotPayload | null;
  readonly religionSnapshot?: TownReligionSnapshot | null;
  readonly onSelectPlayerOutfit?: (outfit: HeroOutfitKey) => void;
  readonly equippedCosmetics?: EquippedCosmetics;
  readonly ownedCosmeticIds?: ReadonlySet<string> | readonly string[];
  readonly onEquipCosmetic?: (slot: CosmeticSlot, value: string | null) => void;
  readonly onRenamePlayer?: (nextName: string) => void;
  readonly onStartWorking?: () => void;
  readonly onOpenBank?: () => void;
  readonly onOpenWalletSettings?: () => void;
  readonly backendNpcIdByIndex?: ReadonlyMap<number, string>;
  readonly onOpenAgentChat?: (entry: FriendOrChatAgentEntry) => void;
  readonly activeTownId?: string;
  readonly lastSeq?: number;
  readonly outboxCount?: number;
  readonly onClose: () => void;
  readonly onChangeTaxRate: (delta: number) => void;
  readonly onChangeRentTaxRate?: (nextPct: number) => void;
  readonly onChangeFoodTaxRate?: (nextPct: number) => void;
  readonly onChangeBuildingTaxRate?: (nextPct: number) => void;
  readonly onChangeBankInterestRate?: (nextAprPct: number) => void;
  readonly travellerMetrics?: TownTravellerMetricsPayload | null;
  readonly municipalFinance?: TownMunicipalFinancePayload | null;
  readonly buildings?: readonly { readonly spriteKey: string }[];
  readonly onTownFinanceUpdated?: (
    finance: TownMunicipalFinancePayload
  ) => void;
  readonly serverBusinesses?: readonly ServerBusinessLedgerPayload[];
  readonly onSetItemSubsidy?: (
    itemId: BackendPricingItemId,
    subsidyPct: number
  ) => void;
  readonly onRunElection: () => void;
  readonly onDonateRelief: () => void;
  readonly onTrainUnit: (unitKey: ArmyUnitKey) => void;
  readonly onLaunchRaid: (town: RivalTownBlueprint) => void;
  readonly onSwitchVisitedTown?: (townId: string) => void;
  readonly onEscrowListed?: (itemId: GameIconKey, qty: number) => void;
  readonly onEscrowCoinsLocked?: (totalCoinsFc: number) => void;
  readonly onEscrowCancelledRefund?: (
    itemId: GameIconKey,
    qty: number,
    refundedCoinsFc?: number
  ) => void;
  readonly onEscrowFulfilled?: (input: {
    readonly side: MarketOrderSide;
    readonly itemId: GameIconKey;
    readonly qty: number;
    readonly coinsDeltaFc: number;
  }) => void;
}

export type TownHallTab =
  | 'PROFILE'
  | 'CHATS'
  | 'POLICY'
  | 'TAX'
  | 'ELECTION'
  | 'FEED'
  | 'WAR_ROOM'
  | 'BARRACKS'
  | 'INTER_TOWN';

function formatChannelCategoryLabel(category: TownChannelCategory): string {
  return formatTownChannelCategoryLabel(category);
}

function formatChannelRelativeTime(createdAtMs: number): string {
  const diffSec = Math.max(0, Math.floor((Date.now() - createdAtMs) / 1000));

  if (diffSec < 45) {
    return 'Just now';
  }

  const mins = Math.floor(diffSec / 60);

  if (mins < 60) {
    return `${mins}m ago`;
  }

  const hrs = Math.floor(mins / 60);

  if (hrs < 24) {
    return `${hrs}h ago`;
  }

  return `${Math.floor(hrs / 24)}d ago`;
}

const SUBSIDIZABLE_GOODS: readonly {
  readonly itemId: BackendPricingItemId;
  readonly label: string;
}[] = [
  { itemId: 'firewood', label: 'Firewood' },
  { itemId: 'fish_stew', label: 'Fish Stew' },
  { itemId: 'artisan_bread', label: 'Artisan Bread' },
  { itemId: 'warmth_tea', label: 'Warmth Tea' },
  { itemId: 'wheat_sheaf', label: 'Wheat Sheaf' },
  { itemId: 'lake_trout', label: 'Lake Trout' },
  { itemId: 'pine_planks', label: 'Pine Planks' },
  { itemId: 'iron_ingot', label: 'Iron Ingot' },
];

function AtlasIcon({
  iconKey,
  size,
}: {
  readonly atlas?: null;
  readonly iconKey: GameIconKey;
  readonly size: number;
}) {
  return <AtlasIconSprite iconKey={iconKey} size={size} />;
}

function YetiPortrait({
  roleRow,
  size,
}: {
  readonly atlas?: null;
  readonly roleRow: number;
  readonly size: number;
}) {
  return <VillagerSpritePortrait roleRow={roleRow} size={size} />;
}

const TownChannelPostRow = memo(function TownChannelPostRow({
  post,
  roleRow,
}: {
  readonly post: TownChannelPostPayload;
  readonly roleRow: number;
}) {
  const isWanted = post.category === 'WANTED_ALERT';
  const isHiring = post.category === 'JOB_OFFER';

  return (
    <View style={[styles.feedPostCard, isWanted && styles.feedPostCardWanted]}>
      <View style={styles.feedPostMainRow}>
        <View
          style={[
            styles.feedPortraitFrame,
            isWanted && styles.feedPortraitFrameWanted,
          ]}
        >
          <VillagerSpritePortrait roleRow={roleRow} size={34} />
          {isWanted && (
            <View style={styles.feedWantedStamp}>
              <Text style={styles.feedWantedStampText}>WANTED</Text>
            </View>
          )}
        </View>
        <View style={styles.feedPostTextCol}>
          <View style={styles.challengerHeaderRow}>
            <View style={styles.rivalNameRow}>
              <View
                style={[
                  styles.bountyTag,
                  isWanted && styles.wantedTag,
                  isHiring && styles.hiringTag,
                ]}
              >
                <Text
                  style={[
                    styles.bountyTagText,
                    isWanted && styles.wantedTagText,
                  ]}
                >
                  {formatChannelCategoryLabel(post.category)}
                </Text>
              </View>
              <Text style={styles.unitName} numberOfLines={1}>
                {post.authorName}
              </Text>
              <Text style={styles.unitSub}>
                {post.authorRole.replaceAll('_', ' ')}
              </Text>
            </View>
            <Text style={styles.unitSub}>
              {formatChannelRelativeTime(post.createdAtMs)}
            </Text>
          </View>
          <Text style={styles.feedPostBody}>{post.body}</Text>
        </View>
      </View>
    </View>
  );
});

export const TownHallModal = memo(function TownHallModal({
  visible,
  playerName,
  season,
  seasonCycleNumber,
  residentialCount,
  economyBuildingCount,
  populationCount,
  populationCap,
  coins,
  pouchEntries,
  governance,
  lastElection,
  villagers = [],
  mayorContenders = [],
  townChannelPosts = [],
  electionPoll = null,
  onElectionPollUpdate,
  initialTab = 'POLICY',
  liveConnected = false,
  playerOutfit = 'explorer',
  playerOccupation = 'citizen',
  socialSnapshot = null,
  religionSnapshot = null,
  onSelectPlayerOutfit,
  equippedCosmetics,
  ownedCosmeticIds,
  onEquipCosmetic,
  onRenamePlayer,
  onStartWorking,
  onOpenBank,
  onOpenWalletSettings,
  backendNpcIdByIndex,
  onOpenAgentChat,
  activeTownId = 'town_1',
  onClose,
  onChangeTaxRate,
  onChangeRentTaxRate,
  onChangeFoodTaxRate,
  onChangeBuildingTaxRate,
  onChangeBankInterestRate,
  travellerMetrics = null,
  municipalFinance,
  buildings,
  onTownFinanceUpdated,
  serverBusinesses = [],
  onSetItemSubsidy,
  onRunElection,
  onDonateRelief,
  onTrainUnit,
  onLaunchRaid,
  onSwitchVisitedTown,
  onEscrowListed,
  onEscrowCoinsLocked,
  onEscrowCancelledRefund,
  onEscrowFulfilled,
}: TownHallModalProps) {
  const [activeTab, setActiveTab] = useState<TownHallTab>(
    initialTab === 'BARRACKS' ? 'WAR_ROOM' : initialTab
  );

  const [warSubTab, setWarSubTab] = useState<'ARMY' | 'TARGETS'>('ARMY');
  const [isEditingName, setIsEditingName] = useState<boolean>(false);
  const [nameDraft, setNameDraft] = useState<string>('');
  const [renameError, setRenameError] = useState<string | null>(null);
  const [outfitNotice, setOutfitNotice] = useState<string | null>(null);

  const [hydratedOwnedCosmeticIds, setHydratedOwnedCosmeticIds] = useState<
    readonly string[]
  >([]);

  const onSelectPlayerOutfitRef = useRef(onSelectPlayerOutfit);

  useEffect(() => {
    onSelectPlayerOutfitRef.current = onSelectPlayerOutfit;
  }, [onSelectPlayerOutfit]);

  useEffect(() => {
    if (!visible || activeTab !== 'PROFILE') {
      return;
    }

    let cancelled = false;

    const hydrateCosmetics = async (): Promise<void> => {
      const res = await fetchCosmeticsProfile();

      if (cancelled || !res.ok) {
        return;
      }

      setHydratedOwnedCosmeticIds(res.data.ownedAssetKeys);

      const serverOutfit =
        res.data.heroOutfit !== null && isHeroOutfitKey(res.data.heroOutfit)
          ? res.data.heroOutfit
          : null;

      if (serverOutfit !== null) {
        ensureCosmeticStorageRegistered();
        const currentLocal = loadEquippedCosmetics();

        if (currentLocal.heroOutfit !== serverOutfit) {
          saveEquippedCosmetics({ ...currentLocal, heroOutfit: serverOutfit });
        }

        onSelectPlayerOutfitRef.current?.(serverOutfit);
      }
    };

    void hydrateCosmetics();

    return () => {
      cancelled = true;
    };
  }, [visible, activeTab]);

  const effectiveOwnedCosmeticIds: readonly string[] = (() => {
    if (ownedCosmeticIds === undefined) {
      return hydratedOwnedCosmeticIds;
    }

    const merged = new Set<string>(hydratedOwnedCosmeticIds);

    for (const id of ownedCosmeticIds) {
      merged.add(id);
    }

    return Array.from(merged);
  })();

  const handleSelectHeroOutfit = (outfit: HeroOutfitKey) => {
    if (!isCosmeticOwned(outfit, effectiveOwnedCosmeticIds)) {
      return;
    }

    ensureCosmeticStorageRegistered();
    const prevCosmetics = equippedCosmetics ?? loadEquippedCosmetics();
    const next: EquippedCosmetics = { ...prevCosmetics, heroOutfit: outfit };

    saveEquippedCosmetics(next);
    onSelectPlayerOutfit?.(outfit);
    onEquipCosmetic?.('heroOutfit', outfit);
    setOutfitNotice(null);

    void equipCosmeticOnServer('heroOutfit', outfit).then((res) => {
      if (res.ok) {
        setHydratedOwnedCosmeticIds(res.data.ownedAssetKeys);
        setOutfitNotice(null);

        return;
      }

      ensureCosmeticStorageRegistered();
      saveEquippedCosmetics(prevCosmetics);
      onSelectPlayerOutfit?.(prevCosmetics.heroOutfit);
      setOutfitNotice(
        res.status === 403
          ? 'You do not own this outfit on your linked wallet.'
          : res.error
      );
    });
  };

  const [directoryTowns, setDirectoryTowns] = useState<DirectoryTownSummary[]>(
    []
  );

  const [isSyncLoading, setIsSyncLoading] = useState<boolean>(false);
  const [syncError, setSyncError] = useState<string | null>(null);

  const [pagedChannelPosts, setPagedChannelPosts] = useState<
    TownChannelPostPayload[]
  >([]);

  const [hasMoreChannelPosts, setHasMoreChannelPosts] =
    useState<boolean>(false);

  const [nextChannelCursorMs, setNextChannelCursorMs] = useState<number | null>(
    null
  );

  const [isChannelLoading, setIsChannelLoading] = useState<boolean>(false);
  const [loadedInitialFeed, setLoadedInitialFeed] = useState<boolean>(false);
  const [channelInputText, setChannelInputText] = useState<string>('');
  const [isPostingChannel, setIsPostingChannel] = useState<boolean>(false);
  const [isVotingBallot, setIsVotingBallot] = useState<boolean>(false);
  const [voteFeedbackMsg, setVoteFeedbackMsg] = useState<string | null>(null);

  const [upgradeSyncOverride, setUpgradeSyncOverride] = useState<{
    readonly townId: string;
    readonly baseFinanceRef: TownMunicipalFinancePayload | null | undefined;
    readonly treasuryFc?: number;
    readonly stockByItem?: Readonly<
      Partial<Record<BackendPricingItemId, number>>
    >;
    readonly armyUpgrades?: TownArmyUpgradesMap;
    readonly defenseUpgrades?: TownDefenseUpgradesMap;
    readonly nextUpgradeCosts?: NextUpgradeCostsPayload;
  } | null>(null);

  const [upgradingKey, setUpgradingKey] = useState<string | null>(null);

  const [attackPreviewUnitKey, setAttackPreviewUnitKey] = useState<
    ArmyUnitKey | null
  >(null);

  const [upgradeFeedback, setUpgradeFeedback] = useState<{
    readonly ok: boolean;
    readonly text: string;
  } | null>(null);

  const [accountMeta] = useState(() => loadStoredAccountMeta());
  const isFetchingChannelPageRef = useRef<boolean>(false);
  const lastRequestedCursorRef = useRef<number | null>(null);

  const loadChannelHistoryPage = useCallback(
    async (cursorMs?: number): Promise<void> => {
      if (isFetchingChannelPageRef.current) {
        return;
      }

      if (cursorMs !== undefined && lastRequestedCursorRef.current === cursorMs) {
        return;
      }

      isFetchingChannelPageRef.current = true;
      lastRequestedCursorRef.current = cursorMs ?? null;
      setIsChannelLoading(true);
      setSyncError(null);

      try {
        const page = await fetchTownChannelPage({
          beforeCreatedAtMs: cursorMs,
          limit: 15,
        });

        setLoadedInitialFeed(true);
        setHasMoreChannelPosts(page.hasMore);
        setNextChannelCursorMs(page.nextCursorMs);
        setPagedChannelPosts((prev) => {
          if (cursorMs === undefined) {
            return [...page.posts];
          }

          const seen = new Set<string>();
          const merged: TownChannelPostPayload[] = [];

          for (let i = 0; i < prev.length; i += 1) {
            const item = prev[i];

            if (!seen.has(item.id)) {
              seen.add(item.id);
              merged.push(item);
            }
          }

          for (let i = 0; i < page.posts.length; i += 1) {
            const item = page.posts[i];

            if (!seen.has(item.id)) {
              seen.add(item.id);
              merged.push(item);
            }
          }

          return merged.length > 150 ? merged.slice(0, 150) : merged;
        });
      } catch {
        // Allow retry on the same cursor if the network call failed
        if (cursorMs !== undefined) {
          lastRequestedCursorRef.current = null;
        }

        setSyncError('Could not load older Town Channel announcements.');
      } finally {
        isFetchingChannelPageRef.current = false;
        setIsChannelLoading(false);
      }
    },
    []
  );

  const handleFeedEndReached = useCallback(() => {
    if (
      !liveConnected ||
      !hasMoreChannelPosts ||
      nextChannelCursorMs === null ||
      isFetchingChannelPageRef.current
    ) {
      return;
    }

    void loadChannelHistoryPage(nextChannelCursorMs);
  }, [
    liveConnected,
    hasMoreChannelPosts,
    nextChannelCursorMs,
    loadChannelHistoryPage,
  ]);

  const channelKeyExtractor = useCallback(
    (post: TownChannelPostPayload) => post.id,
    []
  );

  const renderChannelPostItem = useCallback(
    ({ item }: { readonly item: TownChannelPostPayload }) => (
      <TownChannelPostRow
        post={item}
        roleRow={resolveVillagerPortraitRoleRow(
          item.authorRole,
          villagers,
          item.authorName,
          item.authorId
        )}
      />
    ),
    [villagers]
  );

  const combinedChannelPosts = useMemo(() => {
    if (pagedChannelPosts.length === 0) {
      return townChannelPosts;
    }

    const seen = new Set<string>();
    const merged: TownChannelPostPayload[] = [];

    for (let i = 0; i < townChannelPosts.length; i += 1) {
      const item = townChannelPosts[i];

      if (!seen.has(item.id)) {
        seen.add(item.id);
        merged.push(item);
      }
    }

    for (let i = 0; i < pagedChannelPosts.length; i += 1) {
      const item = pagedChannelPosts[i];

      if (!seen.has(item.id)) {
        seen.add(item.id);
        merged.push(item);
      }
    }

    merged.sort(
      (a, b) => b.createdAtMs - a.createdAtMs || b.id.localeCompare(a.id)
    );

    return merged;
  }, [townChannelPosts, pagedChannelPosts]);

  const refreshPlayerRaidDirectory = async (): Promise<void> => {
    setIsSyncLoading(true);
    setSyncError(null);

    try {
      const townsRes = await fetchTownsDirectory({
        onlyPlayers: true,
        limit: 30,
      });

      setDirectoryTowns(townsRes);
    } catch {
      setSyncError('Could not load live signed-up player towns right now.');
    } finally {
      setIsSyncLoading(false);
    }
  };

  const otherLivePlayerTowns = useMemo(() => {
    const myAcctLower = accountMeta.accountId.toLowerCase();
    const out: DirectoryTownSummary[] = [];

    for (let i = 0; i < directoryTowns.length; i += 1) {
      const entry = directoryTowns[i];

      if (entry.isPlayerOwned !== true) {
        continue;
      }

      if (entry.id === activeTownId || entry.id === accountMeta.homeTownId) {
        continue;
      }

      if (
        entry.ownerAccountId !== undefined &&
        entry.ownerAccountId !== null &&
        entry.ownerAccountId.toLowerCase() === myAcctLower
      ) {
        continue;
      }

      out.push(entry);
    }

    return out;
  }, [
    directoryTowns,
    activeTownId,
    accountMeta.homeTownId,
    accountMeta.accountId,
  ]);

  const iconsAtlas = null;
  const villagersAtlas = null;

  const isPlayerMayor = governance.officeHolder === 'PLAYER';
  const holderMeta = OFFICE_HOLDER_META[governance.officeHolder];

  const resolvedPlayerName = sanitizePlayerUsername(
    playerName ?? accountMeta.displayName,
    'Yeti'
  );

  const playerContestantDisplayName = `${resolvedPlayerName.replace(/\s*\(You\)\s*$/i, '').trim() || 'Yeti'} (You)`;

  const commandRules = getRaidCommandRules(governance.officeHolder);
  const totalArmy = getTotalWarbandCount(governance.warband);

  const activeUpgradeOverride =
    upgradeSyncOverride !== null &&
    upgradeSyncOverride.townId === activeTownId &&
    upgradeSyncOverride.baseFinanceRef === municipalFinance
      ? upgradeSyncOverride
      : null;

  const effectiveTreasuryFc =
    activeUpgradeOverride?.treasuryFc ??
    municipalFinance?.treasuryFc ??
    governance.townTreasuryFc;

  const effectiveStockByItem =
    activeUpgradeOverride?.stockByItem ?? municipalFinance?.stockByItem;

  const storehouseFishStewQty =
    effectiveStockByItem !== undefined
      ? Math.max(
          0,
          Math.floor(effectiveStockByItem[MILITARY_RATION_ITEM_ID] ?? 0)
        )
      : null;

  const effectiveArmyUpgrades: TownArmyUpgradesMap =
    activeUpgradeOverride?.armyUpgrades ??
    municipalFinance?.armyUpgrades ??
    {};

  const effectiveDefenseUpgrades: TownDefenseUpgradesMap =
    activeUpgradeOverride?.defenseUpgrades ??
    municipalFinance?.defenseUpgrades ??
    {};

  const effectiveNextUpgradeCosts: NextUpgradeCostsPayload | undefined =
    activeUpgradeOverride?.nextUpgradeCosts ??
    municipalFinance?.nextUpgradeCosts;

  const liveRentTaxPct = Math.max(
    0,
    Math.min(100, Math.round(municipalFinance?.rentTaxRatePct ?? 10))
  );

  const liveFoodTaxPct = Math.max(
    0,
    Math.min(100, Math.round(municipalFinance?.foodTaxRatePct ?? 5))
  );

  const liveBuildingTaxPct = Math.max(
    0,
    Math.min(20, Math.round(municipalFinance?.buildingTaxRatePct ?? 5))
  );

  const liveBankAprPct = Math.max(
    2,
    Math.min(
      30,
      Math.round(
        (municipalFinance?.bankInterestRatePct ??
          municipalFinance?.aprPct ??
          8) * 10
      ) / 10
    )
  );

  const armyBudget = computeArmyTreasuryBudget(
    governance.warband,
    effectiveTreasuryFc,
    effectiveArmyUpgrades
  );

  const municipalCredit = useMemo(() => {
    void visible;

    return computeMunicipalTreasuryCredit(
      governance,
      season,
      economyBuildingCount
    );
  }, [visible, governance, season, economyBuildingCount]);

  const inBankReceivership =
    municipalFinance?.inBankReceivership === true &&
    (municipalFinance?.debtFc ?? 0) > 0;

  const displayLoanDebtFc =
    municipalFinance?.debtFc ?? municipalCredit.loanDebtFc;

  const fishStewQty = getPouchQty(pouchEntries, 'fishStew');
  const firewoodQty = getPouchQty(pouchEntries, 'firewood');

  const liveApproval = Math.max(
    0,
    Math.min(100, Math.round(governance.approvalPct))
  );

  const civicMetrics = resolveLiveTownCivicMetrics({
    serverCivicStats: municipalFinance?.civicStats ?? null,
    isPlayerMayor,
    playerApprovalPct: liveApproval,
    incumbentApprovalPct: governance.incumbentApprovalPct,
    residentialCount,
    economyBuildingCount,
    populationCount,
    populationCap,
    serverBusinesses,
    villagers,
  });

  const revenueMetrics = resolveLiveTownRevenueSummary(
    municipalFinance?.revenueSummary ?? null,
    serverBusinesses
  );

  const sittingMayorApprovalPct = civicMetrics.mayorApprovalPct;

  const employmentFillRatioPct =
    civicMetrics.populationCount > 0
      ? Math.max(
          4,
          Math.min(
            100,
            Math.round(
              (civicMetrics.employedCitizens / civicMetrics.populationCount) *
                100
            )
          )
        )
      : 100;

  const donateTargetCount = Math.min(
    20,
    fishStewQty >= 1 ? fishStewQty : firewoodQty
  );

  const donateSupplyLabel = fishStewQty >= 1 ? 'Fish Stew' : 'Firewood';

  const canDonateRelief = fishStewQty >= 1 || firewoodQty >= 1;

  const electionWindow = canHoldSummerElection(
    season,
    seasonCycleNumber,
    governance.lastElectionCycle
  );

  const recentChatThreads = visible ? loadRecentVillagerChatThreads(40) : [];

  const friendsChatDirectory = buildFriendsAndRecentChatsDirectory({
    activeTownId,
    villagers,
    socialSnapshot,
    recentThreads: recentChatThreads,
    backendNpcIdByIndex,
  });

  if (!visible) {
    return null;
  }

  const handleUpgradeArmyUnit = (unitKey: ArmyUnitKey): void => {
    if (upgradingKey !== null) {
      return;
    }

    setUpgradingKey(`army_${unitKey}`);
    setUpgradeFeedback(null);

    void upgradeArmyUnitRpc(unitKey).then((res) => {
      setUpgradingKey(null);

      if (res.ok) {
        setUpgradeSyncOverride({
          townId: activeTownId,
          baseFinanceRef: municipalFinance,
          treasuryFc: res.treasuryFc,
          stockByItem: res.stockByItem,
          armyUpgrades: res.armyUpgrades,
          defenseUpgrades: res.defenseUpgrades,
          nextUpgradeCosts: res.nextUpgradeCosts,
        });

        if (
          res.municipalFinance !== undefined &&
          res.municipalFinance !== null
        ) {
          onTownFinanceUpdated?.(res.municipalFinance);
        }

        setUpgradeFeedback({
          ok: true,
          text: res.summaryHeadline ?? 'Army unit upgraded!',
        });
      } else {
        setUpgradeFeedback({
          ok: false,
          text: res.error ?? 'Could not complete army upgrade.',
        });
      }
    });
  };

  const handleUpgradeDefense = (defenseKind: RaidDefenseUpgradeKey): void => {
    if (upgradingKey !== null) {
      return;
    }

    setUpgradingKey(`defense_${defenseKind}`);
    setUpgradeFeedback(null);

    void upgradeDefenseRpc(defenseKind).then((res) => {
      setUpgradingKey(null);

      if (res.ok) {
        setUpgradeSyncOverride({
          townId: activeTownId,
          baseFinanceRef: municipalFinance,
          treasuryFc: res.treasuryFc,
          stockByItem: res.stockByItem,
          armyUpgrades: res.armyUpgrades,
          defenseUpgrades: res.defenseUpgrades,
          nextUpgradeCosts: res.nextUpgradeCosts,
        });

        if (
          res.municipalFinance !== undefined &&
          res.municipalFinance !== null
        ) {
          onTownFinanceUpdated?.(res.municipalFinance);
        }

        setUpgradeFeedback({
          ok: true,
          text: res.summaryHeadline ?? 'Defense structure upgraded!',
        });
      } else {
        setUpgradeFeedback({
          ok: false,
          text: res.error ?? 'Could not complete defense upgrade.',
        });
      }
    });
  };

  const isFullHeightListTab = activeTab === 'FEED' || activeTab === 'CHATS';

  return (
    <View style={styles.backdrop}>
      <View
        style={[
          styles.sheet,
          isFullHeightListTab && styles.sheetFullHeight,
        ]}
      >
          <View style={styles.header}>
            <View style={styles.headerLeft}>
              {activeTab === 'PROFILE' || activeTab === 'CHATS' ? (
                <View style={styles.headerOutfitThumb}>
                  <HeroOutfitPortrait outfit={playerOutfit} size={32} />
                </View>
              ) : (
                <AtlasIcon atlas={iconsAtlas} iconKey="mayorCrown" size={26} />
              )}
              <View style={styles.headerTitleCol}>
                <Text
                  style={styles.headerTitle}
                  numberOfLines={1}
                  ellipsizeMode="tail"
                >
                  {activeTab === 'PROFILE'
                    ? `${resolvedPlayerName} · Profile`
                    : activeTab === 'CHATS'
                      ? 'Friends & Chats'
                      : 'Town Hall & War Room'}
                </Text>
                <Text
                  style={styles.headerSub}
                  numberOfLines={1}
                  ellipsizeMode="tail"
                >
                  {activeTab === 'CHATS'
                    ? `${friendsChatDirectory.friends.length} Friends · ${friendsChatDirectory.recentChats.length} Recent Chats`
                    : `${isPlayerMayor ? 'Town Mayor' : VILLAGER_ROLE_LABEL[playerOccupation]} · ${commandRules.modeLabel} · Rank #${governance.authorityRank}`}
                </Text>
              </View>
            </View>
            <Pressable
              accessibilityRole="button"
              accessibilityLabel="Close profile modal"
              onPress={onClose}
              style={({ pressed }) => [
                styles.closeBtn,
                pressed && styles.pressedScale,
              ]}
              hitSlop={10}
            >
              <Text style={styles.closeText}>✕</Text>
            </Pressable>
          </View>

          <ScrollView
            horizontal
            showsHorizontalScrollIndicator={false}
            style={styles.tabScroll}
            contentContainerStyle={styles.tabRow}
          >
            {(
              [
                { key: 'PROFILE', label: 'Me', icon: 'founderCoat' },
                { key: 'CHATS', label: 'Chats', icon: 'rallyHorn' },
                { key: 'POLICY', label: 'Policy', icon: 'mayorCrown' },
                { key: 'TAX', label: 'Tax', icon: 'frostCoin' },
                { key: 'ELECTION', label: 'Vote', icon: 'ballotBox' },
                { key: 'FEED', label: 'Feed', icon: 'rallyHorn' },
                { key: 'WAR_ROOM', label: 'War', icon: 'raidAxesShield' },
                { key: 'INTER_TOWN', label: 'Trade', icon: 'frostCoin' },
              ] as const
            ).map((tab) => {
              const isSelected =
                activeTab === tab.key ||
                (tab.key === 'WAR_ROOM' && activeTab === 'BARRACKS');

              return (
                <Pressable
                  key={tab.key}
                  accessibilityRole="tab"
                  accessibilityState={{ selected: isSelected }}
                  onPress={() => {
                    setActiveTab(tab.key);

                    if (
                      tab.key === 'FEED' &&
                      liveConnected &&
                      !loadedInitialFeed &&
                      !isChannelLoading
                    ) {
                      void loadChannelHistoryPage(undefined);
                    }

                    if (tab.key === 'WAR_ROOM' && warSubTab === 'TARGETS') {
                      void refreshPlayerRaidDirectory();
                    }
                  }}
                  style={[styles.tabBtn, isSelected && styles.tabBtnActive]}
                >
                  <Text
                    style={[
                      styles.tabLabel,
                      isSelected && styles.tabLabelActive,
                    ]}
                    numberOfLines={1}
                  >
                    {tab.label}
                  </Text>
                </Pressable>
              );
            })}
          </ScrollView>

          {activeTab === 'CHATS' ? (
            <FriendsChatsPanel
              recentChats={friendsChatDirectory.recentChats}
              friends={friendsChatDirectory.friends}
              onSelectAgent={(entry) => {
                onOpenAgentChat?.(entry);
              }}
            />
          ) : activeTab === 'FEED' ? (
            <View style={[styles.sectionCard, styles.feedFullCard]}>
              <View style={styles.warHeaderRow}>
                <Text style={styles.sectionTitle}>
                  TOWN CHANNEL ({combinedChannelPosts.length})
                </Text>
                <Pressable
                  disabled={!liveConnected || isChannelLoading}
                  onPress={() => {
                    lastRequestedCursorRef.current = null;
                    void loadChannelHistoryPage(undefined);
                  }}
                  style={[
                    styles.trainBtn,
                    (!liveConnected || isChannelLoading) && styles.btnDisabled,
                  ]}
                >
                  <Text style={styles.trainBtnText}>
                    {isChannelLoading && combinedChannelPosts.length === 0
                      ? 'Loading…'
                      : 'Refresh'}
                  </Text>
                </Pressable>
              </View>

              <View style={styles.feedComposerRow}>
                <TextInput
                  value={channelInputText}
                  onChangeText={setChannelInputText}
                  placeholder={
                    isPlayerMayor
                      ? 'Post a Mayor decree or town update…'
                      : 'Post a campaign pitch or message…'
                  }
                  placeholderTextColor={WOOD_THEME.inkMuted}
                  maxLength={200}
                  style={styles.feedInput}
                />
                <Pressable
                  disabled={
                    !liveConnected ||
                    isPostingChannel ||
                    channelInputText.trim().length < 3
                  }
                  onPress={() => {
                    const body = channelInputText.trim();

                    if (body.length < 3) {
                      return;
                    }

                    setIsPostingChannel(true);
                    void postTownChannelAnnouncement(
                      body,
                      isPlayerMayor ? 'TOWN_DECREE' : 'CAMPAIGN'
                    )
                      .then((created) => {
                        setChannelInputText('');

                        if (created !== null) {
                          setPagedChannelPosts((prev) => [
                            created,
                            ...prev.filter((p) => p.id !== created.id),
                          ]);
                        }
                      })
                      .catch((err: Error) => {
                        setSyncError(err.message);
                      })
                      .finally(() => {
                        setIsPostingChannel(false);
                      });
                  }}
                  style={[
                    styles.trainBtn,
                    (!liveConnected ||
                      isPostingChannel ||
                      channelInputText.trim().length < 3) &&
                      styles.btnDisabled,
                  ]}
                >
                  <Text style={styles.trainBtnText}>Post</Text>
                </Pressable>
              </View>

              {syncError !== null && (
                <Text style={styles.syncWarnText}>{syncError}</Text>
              )}

              {combinedChannelPosts.length === 0 ? (
                <Text style={styles.sectionHint}>
                  {isChannelLoading
                    ? 'Loading Town Channel announcements…'
                    : 'No announcements yet — citizens autonomously post campaigns, protests, weddings, cult invites, and builds here.'}
                </Text>
              ) : (
                <View style={styles.feedFlexListWrap}>
                  <FlashList
                    data={combinedChannelPosts}
                    keyExtractor={channelKeyExtractor}
                    renderItem={renderChannelPostItem}
                    renderScrollComponent={KeyboardChatFlashListScroll}
                    keyboardDismissMode="interactive"
                    keyboardShouldPersistTaps="handled"
                    showsVerticalScrollIndicator={false}
                    onEndReached={handleFeedEndReached}
                    onEndReachedThreshold={0.45}
                    ListFooterComponent={
                      isChannelLoading ? (
                        <Text style={styles.feedFooterText}>
                          Loading older announcements…
                        </Text>
                      ) : !hasMoreChannelPosts ? (
                        <Text style={styles.feedFooterText}>
                          End of town history
                        </Text>
                      ) : null
                    }
                  />
                </View>
              )}
            </View>
          ) : (
            <ScrollView
              style={styles.bodyScroll}
              nestedScrollEnabled
              keyboardShouldPersistTaps="handled"
              showsVerticalScrollIndicator
              contentContainerStyle={styles.body}
            >
            {activeTab === 'PROFILE' &&
              (() => {
                let totalPouchItems = 0;

                for (let i = 0; i < pouchEntries.length; i += 1) {
                  totalPouchItems += Math.max(0, pouchEntries[i].qty);
                }

                const rel = socialSnapshot?.relationships.find(
                  (r) => r.partnerAId === 'PLAYER' || r.partnerBId === 'PLAYER'
                );

                const partnerName =
                  rel === undefined
                    ? null
                    : rel.partnerAId === 'PLAYER'
                      ? rel.partnerBName
                      : rel.partnerAName;

                const kids =
                  socialSnapshot?.offspring.filter(
                    (k) => k.parentAId === 'PLAYER' || k.parentBId === 'PLAYER'
                  ) ?? [];

                const handleCommitRename = (): void => {
                  const clean = nameDraft.trim().slice(0, 28);

                  if (clean.length < 2 || isLegacyOrWalletUsername(clean)) {
                    setRenameError(
                      "Use a real name (not 'Founder' or a wallet address)."
                    );

                    return;
                  }

                  setRenameError(null);
                  onRenamePlayer?.(clean);
                  setIsEditingName(false);
                };

                return (
                  <>
                    <View style={styles.incumbentCard}>
                      <View style={styles.meAvatarBox}>
                        <HeroOutfitPortrait outfit={playerOutfit} size={66} />
                      </View>
                      <View style={styles.flexOne}>
                        {isEditingName ? (
                          <View style={styles.meRenameCol}>
                            <View style={styles.meRenameRow}>
                              <TextInput
                                value={nameDraft}
                                onChangeText={(next) => {
                                  setRenameError(null);
                                  setNameDraft(next);
                                }}
                                placeholder="Your Yeti name"
                                placeholderTextColor={WOOD_THEME.inkMuted}
                                maxLength={28}
                                autoCapitalize="words"
                                returnKeyType="done"
                                onSubmitEditing={handleCommitRename}
                                style={styles.meRenameInput}
                              />
                              <Pressable
                                accessibilityRole="button"
                                onPress={handleCommitRename}
                                style={styles.trainBtn}
                              >
                                <Text style={styles.trainBtnText}>Save</Text>
                              </Pressable>
                            </View>
                            {renameError !== null && (
                              <Text style={styles.syncWarnText}>
                                {renameError}
                              </Text>
                            )}
                          </View>
                        ) : (
                          <View style={styles.warHeaderRow}>
                            <Text style={styles.cardTitle} numberOfLines={1}>
                              {resolvedPlayerName}
                            </Text>
                            {onRenamePlayer !== undefined && (
                              <Pressable
                                accessibilityRole="button"
                                onPress={() => {
                                  setRenameError(null);
                                  setNameDraft(resolvedPlayerName);
                                  setIsEditingName(true);
                                }}
                                style={styles.meRenamePill}
                              >
                                <Text style={styles.meRenamePillText}>
                                  Rename
                                </Text>
                              </Pressable>
                            )}
                          </View>
                        )}
                        <Text style={styles.cardSub}>
                          {isPlayerMayor
                            ? 'Sitting Town Mayor · Full-Time Office'
                            : `${VILLAGER_ROLE_LABEL[playerOccupation]} · Mayor Challenger`}
                        </Text>
                        <Text style={styles.metaLine}>
                          {coins} FC · {totalPouchItems}{' '}
                          {totalPouchItems === 1 ? 'Item' : 'Items'} in Pouch
                        </Text>
                      </View>
                    </View>

                    {!isPlayerMayor &&
                      onStartWorking !== undefined &&
                      playerOccupation !== 'citizen' &&
                      playerOccupation !== 'hero' &&
                      playerOccupation !== 'unemployed' && (
                        <Pressable
                          accessibilityRole="button"
                          accessibilityLabel={`Start working as ${VILLAGER_ROLE_LABEL[playerOccupation]}`}
                          onPress={() => {
                            onClose();
                            onStartWorking();
                          }}
                          style={({ pressed }) => [
                            styles.meWorkCtaBtn,
                            pressed && styles.pressedScale,
                          ]}
                        >
                          <Text
                            style={styles.meWorkCtaText}
                            numberOfLines={1}
                            ellipsizeMode="tail"
                          >
                            {playerOccupation === 'angler'
                              ? 'Start Working · Fish at Lake'
                              : playerOccupation === 'criminal'
                                ? 'Start Working · Outlaw Heist Board'
                                : `Start Working · ${VILLAGER_ROLE_LABEL[playerOccupation]}`}
                          </Text>
                        </Pressable>
                      )}

                    {onSelectPlayerOutfit !== undefined && (
                      <View style={styles.sectionCard}>
                        <View style={styles.wardrobeHeaderCol}>
                          <Text style={styles.sectionTitle} numberOfLines={1}>
                            WARDROBE · INSTANT OUTFIT
                          </Text>
                          <Text style={styles.sectionHint} numberOfLines={1}>
                            Keeps your role (
                            {isPlayerMayor
                              ? 'Town Mayor'
                              : VILLAGER_ROLE_LABEL[playerOccupation]}
                            )
                          </Text>
                        </View>
                        {outfitNotice !== null && (
                          <View style={styles.wardrobeNoticeBox}>
                            <SymbolView
                              name={{
                                ios: 'lock.fill',
                                android: 'lock',
                                web: 'lock',
                              }}
                              size={13}
                              tintColor={WOOD_THEME.badgeGoldText}
                            />
                            <Text style={styles.wardrobeNoticeText}>
                              {outfitNotice}
                            </Text>
                          </View>
                        )}
                        <ScrollView
                          horizontal
                          showsHorizontalScrollIndicator={false}
                          contentContainerStyle={styles.meWardrobeRow}
                        >
                          {HERO_OUTFIT_OPTIONS.map((opt) => {
                            const active = opt.id === playerOutfit;
                            const isV3 = isV3HeroOutfitKey(opt.id);

                            const owned = isCosmeticOwned(
                              opt.id,
                              effectiveOwnedCosmeticIds
                            );

                            return (
                              <Pressable
                                key={opt.id}
                                accessibilityRole="button"
                                accessibilityState={{
                                  selected: active,
                                  disabled: !owned,
                                }}
                                onPress={() => {
                                  if (!owned) {
                                    setOutfitNotice(
                                      `${opt.label} is locked. Unlock it in the Store or Collection.`
                                    );

                                    return;
                                  }

                                  setOutfitNotice(null);
                                  handleSelectHeroOutfit(opt.id);
                                }}
                                style={({ pressed }) => [
                                  styles.meWardrobeChip,
                                  active && styles.meWardrobeChipActive,
                                  !owned && styles.meWardrobeChipLocked,
                                  pressed && styles.meWardrobeChipPressed,
                                ]}
                              >
                                <View style={styles.meWardrobePortraitWrap}>
                                  <HeroOutfitPortrait outfit={opt.id} size={42} />
                                  {!owned && (
                                    <View style={styles.meWardrobeLockOverlay}>
                                      <SymbolView
                                        name={{
                                          ios: 'lock.fill',
                                          android: 'lock',
                                          web: 'lock',
                                        }}
                                        size={13}
                                        tintColor={WOOD_THEME.inkOnDark}
                                      />
                                    </View>
                                  )}
                                </View>
                                <Text
                                  style={[
                                    styles.meWardrobeText,
                                    active && styles.meWardrobeTextActive,
                                  ]}
                                  numberOfLines={1}
                                >
                                  {opt.shortLabel}
                                </Text>
                                {isV3 && (
                                  <Text
                                    style={
                                      owned
                                        ? styles.meWardrobeTierOwned
                                        : styles.meWardrobeTierLocked
                                    }
                                    numberOfLines={1}
                                  >
                                    {owned ? 'Owned' : 'Locked'}
                                  </Text>
                                )}
                              </Pressable>
                            );
                          })}
                        </ScrollView>
                      </View>
                    )}

                    <View style={styles.sectionCard}>
                      <Text style={styles.sectionTitle}>
                        TOWN & CIVIC STANDING
                      </Text>
                      <View style={styles.meStatGrid}>
                        <View style={styles.meStatBox}>
                          <Text style={styles.meStatLabel}>APPROVAL</Text>
                          <Text style={styles.meStatValue}>{liveApproval}%</Text>
                        </View>
                        <View style={styles.meStatBox}>
                          <Text style={styles.meStatLabel}>CITIZENS</Text>
                          <Text style={styles.meStatValue}>
                            {populationCount}/{populationCap}
                          </Text>
                        </View>
                        <View style={styles.meStatBox}>
                          <Text style={styles.meStatLabel}>BUILDINGS</Text>
                          <Text style={styles.meStatValue}>
                            {residentialCount + economyBuildingCount}
                          </Text>
                        </View>
                      </View>
                      <Text style={styles.sectionHint}>
                        Season: {season === 'WINTER' ? 'Winter' : 'Summer'} ·
                        Treasury: {governance.townTreasuryFc} FC · Election:
                        Always on Ballot
                      </Text>
                    </View>

                    <View style={styles.sectionCard}>
                      <Text style={styles.sectionTitle}>FAITH & RELIGION</Text>
                      <Text style={styles.unitName}>
                        {formatReligionDisplayName(
                          religionSnapshot?.playerReligionId
                        )}
                      </Text>
                      {(() => {
                        const myEntry = religionSnapshot?.playerReligionId
                          ? religionSnapshot.religions.find(
                              (r) => r.id === religionSnapshot.playerReligionId
                            )
                          : undefined;

                        if (myEntry?.belief) {
                          return (
                            <Text style={styles.sectionHint}>
                              &ldquo;{myEntry.belief}&rdquo;
                              {myEntry.beliefAuthorName &&
                              myEntry.beliefSource !== 'DEFAULT'
                                ? ` — Priest ${myEntry.beliefAuthorName}`
                                : ''}
                            </Text>
                          );
                        }

                        return (
                          <Text style={styles.sectionHint}>
                            {religionSnapshot?.playerReligionId
                              ? 'Visit your altar to give offerings or leave your faith.'
                              : 'Unaffiliated — visit a Valley Altar to join a religion.'}
                          </Text>
                        );
                      })()}
                    </View>

                    <View style={styles.sectionCard}>
                      <View style={styles.warHeaderRow}>
                        <Text
                          style={[styles.sectionTitle, styles.warHeaderTitle]}
                          numberOfLines={1}
                        >
                          FRIENDS & RECENT CHATS
                        </Text>
                        <Pressable
                          accessibilityRole="button"
                          onPress={() => {
                            setActiveTab('CHATS');
                          }}
                          style={styles.meRenamePill}
                        >
                          <Text style={styles.meRenamePillText}>View All</Text>
                        </Pressable>
                      </View>
                      <Text style={styles.unitName} numberOfLines={1}>
                        {friendsChatDirectory.friends.length}{' '}
                        {friendsChatDirectory.friends.length === 1
                          ? 'Friend'
                          : 'Friends'}{' '}
                        · {friendsChatDirectory.recentChats.length} Recent{' '}
                        {friendsChatDirectory.recentChats.length === 1
                          ? 'Chat'
                          : 'Chats'}
                      </Text>
                      {(() => {
                        const previewAgents =
                          friendsChatDirectory.recentChats.length > 0
                            ? friendsChatDirectory.recentChats.slice(0, 4)
                            : friendsChatDirectory.friends.slice(0, 4);

                        if (previewAgents.length === 0) {
                          return (
                            <Text style={styles.sectionHint}>
                              Chat with villagers or press Add Friend on their card to see them here.
                            </Text>
                          );
                        }

                        return (
                          <View style={styles.meChatPreviewRow}>
                            {previewAgents.map((agent) => (
                              <Pressable
                                key={agent.npcId}
                                accessibilityRole="button"
                                accessibilityLabel={`Chat with ${agent.name}`}
                                onPress={() => {
                                  onOpenAgentChat?.(agent);
                                }}
                                style={({ pressed }) => [
                                  styles.meChatPreviewChip,
                                  pressed && styles.pressedScale,
                                ]}
                              >
                                <View style={styles.meChatPreviewAvatar}>
                                  <VillagerSpritePortrait
                                    roleRow={agent.roleRow}
                                    size={30}
                                  />
                                </View>
                                <Text
                                  style={styles.meChatPreviewName}
                                  numberOfLines={1}
                                  ellipsizeMode="tail"
                                >
                                  {agent.name}
                                </Text>
                              </Pressable>
                            ))}
                          </View>
                        );
                      })()}
                    </View>

                    <View style={styles.sectionCard}>
                      <Text style={styles.sectionTitle}>
                        FAMILY & HOUSEHOLD
                      </Text>
                      <Text style={styles.unitName}>
                        {rel === undefined
                          ? 'Single · Chat with neighbors to start dating'
                          : rel.status === 'MARRIED'
                            ? `Married to ${partnerName ?? 'Spouse'} · Joint Credit ${rel.jointCreditScore}`
                            : `Dating ${partnerName ?? 'Partner'} (Own a cottage to marry)`}
                      </Text>
                      <Text style={styles.sectionHint}>
                        {kids.length > 0
                          ? `Offspring (${kids.length}): ${kids.map((k) => k.childName).join(', ')}`
                          : 'Offspring: None yet'}
                      </Text>
                    </View>

                    <View style={styles.meActionRow}>
                      {onOpenBank !== undefined && (
                        <Pressable
                          accessibilityRole="button"
                          onPress={() => {
                            onClose();
                            onOpenBank();
                          }}
                          style={styles.meSecondaryBtn}
                        >
                          <Text style={styles.meSecondaryBtnText}>
                            Valley Bank
                          </Text>
                        </Pressable>
                      )}
                      {onOpenWalletSettings !== undefined && (
                        <Pressable
                          accessibilityRole="button"
                          onPress={() => {
                            onClose();
                            onOpenWalletSettings();
                          }}
                          style={styles.meSecondaryBtn}
                        >
                          <Text style={styles.meSecondaryBtnText}>
                            Settings
                          </Text>
                        </Pressable>
                      )}
                    </View>
                  </>
                );
              })()}

            {activeTab === 'POLICY' && (
              <>
                <View style={styles.incumbentCard}>
                  <View style={styles.portraitCircle}>
                    <YetiPortrait
                      atlas={villagersAtlas}
                      roleRow={holderMeta.roleRow}
                      size={56}
                    />
                  </View>
                  <View style={styles.flexOne}>
                    <Text style={styles.cardTitle}>
                      {isPlayerMayor
                        ? `${resolvedPlayerName} (You)`
                        : governance.officeHolderName.trim().length > 0
                          ? governance.officeHolderName
                          : holderMeta.name}
                    </Text>
                    <Text style={styles.cardSub}>
                      {isPlayerMayor
                        ? holderMeta.title
                        : 'Sitting Town Mayor · Elected / Interim'}
                    </Text>
                    <Text style={styles.metaLine}>
                      Treasury: {effectiveTreasuryFc} FC · Approval:{' '}
                      {sittingMayorApprovalPct}%
                      {!isPlayerMayor ? ` · Your Support: ${liveApproval}%` : ''}
                    </Text>
                    <Text style={styles.cardSub}>
                      Mayor Salary: 56 FC / 20m from Treasury · All Mayor builds
                      are Town-Owned
                    </Text>
                  </View>
                </View>

                <View style={styles.sectionCard}>
                  <View style={styles.civicHeaderRow}>
                    <Text style={styles.sectionTitle} numberOfLines={1}>
                      MAYOR CIVIC TELEMETRY (LIVE)
                    </Text>
                    <View
                      style={[
                        styles.civicTierPill,
                        civicMetrics.driftTier === 'HIGH_DRIFT'
                          ? styles.civicTierPillDanger
                          : civicMetrics.driftTier === 'RISING_DRIFT'
                            ? styles.civicTierPillWarn
                            : styles.civicTierPillGood,
                      ]}
                    >
                      <Text
                        style={[
                          styles.civicTierPillText,
                          civicMetrics.driftTier === 'HIGH_DRIFT'
                            ? styles.civicTierTextDanger
                            : civicMetrics.driftTier === 'RISING_DRIFT'
                              ? styles.civicTierTextWarn
                              : styles.civicTierTextGood,
                        ]}
                        numberOfLines={1}
                      >
                        {civicMetrics.driftTier === 'HIGH_DRIFT'
                          ? 'HIGH UNEMPLOYMENT'
                          : civicMetrics.driftTier === 'RISING_DRIFT'
                            ? 'RISING DRIFT'
                            : 'BALANCED'}
                      </Text>
                    </View>
                  </View>

                  <View style={styles.civicLedgerSurface}>
                    <View style={styles.civicLedgerRow}>
                      <View style={styles.civicLedgerCell}>
                        <Text style={styles.civicCellLabel} numberOfLines={1}>
                          MAYOR APPROVAL
                        </Text>
                        <Text style={styles.civicCellValue} numberOfLines={1}>
                          {sittingMayorApprovalPct}%
                        </Text>
                        <Text style={styles.civicCellMeta} numberOfLines={1}>
                          {isPlayerMayor
                            ? 'Live citizen endorsements'
                            : `Your support: ${liveApproval}%`}
                        </Text>
                      </View>

                      <View style={styles.civicVerticalHairline} />

                      <View style={styles.civicLedgerCell}>
                        <Text style={styles.civicCellLabel} numberOfLines={1}>
                          CITIZEN HOUSING
                        </Text>
                        <Text style={styles.civicCellValue} numberOfLines={1}>
                          {civicMetrics.populationCount}/
                          {civicMetrics.housingCapacity}
                        </Text>
                        <Text style={styles.civicCellMeta} numberOfLines={1}>
                          {civicMetrics.residentialHouses}{' '}
                          {civicMetrics.residentialHouses === 1
                            ? 'cottage'
                            : 'cottages'}
                        </Text>
                      </View>
                    </View>

                    <View style={styles.civicHorizontalHairline} />

                    <View style={styles.civicLedgerRow}>
                      <View style={styles.civicLedgerCell}>
                        <Text style={styles.civicCellLabel} numberOfLines={1}>
                          ECONOMY
                        </Text>
                        <Text style={styles.civicCellValue} numberOfLines={1}>
                          {civicMetrics.economyBuildings}{' '}
                          {civicMetrics.economyBuildings === 1
                            ? 'Business'
                            : 'Businesses'}
                        </Text>
                        <Text style={styles.civicCellMeta} numberOfLines={1}>
                          {governance.taxRatePct}% business tax
                        </Text>
                      </View>

                      <View style={styles.civicVerticalHairline} />

                      <View style={styles.civicLedgerCell}>
                        <Text style={styles.civicCellLabel} numberOfLines={1}>
                          TOWN JOBS
                        </Text>
                        <Text style={styles.civicCellValue} numberOfLines={1}>
                          {civicMetrics.employedCitizens}/
                          {civicMetrics.jobCapacity}
                        </Text>
                        <Text style={styles.civicCellMeta} numberOfLines={1}>
                          {civicMetrics.unemployedDrifters} unemployed
                        </Text>
                      </View>
                    </View>
                  </View>

                  <View style={styles.civicGaugeBlock}>
                    <View style={styles.civicGaugeLabelRow}>
                      <Text style={styles.civicGaugeLabel} numberOfLines={1}>
                        Employment rate · {employmentFillRatioPct}%
                      </Text>
                      <Text style={styles.civicGaugeSub} numberOfLines={1}>
                        {civicMetrics.approvalPenaltyPct > 0
                          ? `-${civicMetrics.approvalPenaltyPct}% drift penalty`
                          : '0% drift penalty'}
                      </Text>
                    </View>
                    <View style={styles.progressTrack}>
                      <View
                        style={[
                          styles.progressFill,
                          civicMetrics.driftTier === 'HIGH_DRIFT'
                            ? styles.civicFillDanger
                            : civicMetrics.driftTier === 'RISING_DRIFT'
                              ? styles.civicFillWarn
                              : styles.civicFillGood,
                          { width: `${employmentFillRatioPct}%` },
                        ]}
                      />
                    </View>
                  </View>

                  {civicMetrics.driftTier !== 'BALANCED' ? (
                    <Text style={styles.syncWarnText}>
                      {civicMetrics.unemployedDrifters} unemployed citizens lower
                      approval and increase crime. Construct businesses in the
                      Builder Hut to open new job slots.
                    </Text>
                  ) : civicMetrics.populationCount >=
                    civicMetrics.housingCapacity ? (
                    <Text style={styles.sectionHint}>
                      Housing is full ({civicMetrics.populationCount}/
                      {civicMetrics.housingCapacity}). Construct cottages in the
                      Builder Hut to welcome new citizens.
                    </Text>
                  ) : (
                    <Text style={styles.sectionHint}>
                      Housing and employment are healthy — construct cottages or
                      businesses anytime in the Builder Hut.
                    </Text>
                  )}
                </View>

                <View style={styles.sectionCard}>
                  <View style={styles.civicHeaderRow}>
                    <Text style={styles.sectionTitle} numberOfLines={1}>
                      TOWN REVENUE (20M CYCLE)
                    </Text>
                    <View
                      style={[
                        styles.civicTierPill,
                        revenueMetrics.netTreasuryFlowFc >= 0
                          ? styles.civicTierPillGood
                          : styles.civicTierPillDanger,
                      ]}
                    >
                      <Text
                        style={[
                          styles.civicTierPillText,
                          revenueMetrics.netTreasuryFlowFc >= 0
                            ? styles.civicTierTextGood
                            : styles.civicTierTextDanger,
                        ]}
                        numberOfLines={1}
                      >
                        {revenueMetrics.netTreasuryFlowFc >= 0 ? '+' : ''}
                        {revenueMetrics.netTreasuryFlowFc} FC NET
                      </Text>
                    </View>
                  </View>

                  <View style={styles.civicLedgerSurface}>
                    <View style={styles.civicLedgerRow}>
                      <View style={styles.civicLedgerCell}>
                        <Text style={styles.civicCellLabel} numberOfLines={1}>
                          TOWN REVENUE
                        </Text>
                        <Text style={styles.civicCellValue} numberOfLines={1}>
                          +{revenueMetrics.totalTownRevenueFc} FC
                        </Text>
                        <Text style={styles.civicCellMeta} numberOfLines={1}>
                          Tax {revenueMetrics.taxRevenueFc} · Biz{' '}
                          {revenueMetrics.townBusinessProfitFc}
                          {revenueMetrics.rentRevenueFc > 0
                            ? ` · Rent ${revenueMetrics.rentRevenueFc}`
                            : ''}
                        </Text>
                      </View>

                      <View style={styles.civicVerticalHairline} />

                      <View style={styles.civicLedgerCell}>
                        <Text style={styles.civicCellLabel} numberOfLines={1}>
                          BUSINESS GROSS
                        </Text>
                        <Text style={styles.civicCellValue} numberOfLines={1}>
                          {revenueMetrics.totalBusinessRevenueFc} FC
                        </Text>
                        <Text style={styles.civicCellMeta} numberOfLines={1}>
                          {revenueMetrics.activeBusinessCount} active · Wages{' '}
                          {revenueMetrics.totalWagesPaidFc} FC
                        </Text>
                      </View>
                    </View>
                  </View>

                  <Text style={styles.sectionHint}>
                    Net Treasury Flow:{' '}
                    {revenueMetrics.netTreasuryFlowFc >= 0 ? '+' : ''}
                    {revenueMetrics.netTreasuryFlowFc} FC / 20m after{' '}
                    {revenueMetrics.mayorSalaryFc} FC Mayor salary.
                  </Text>
                </View>

                {municipalFinance?.mayorSpending !== undefined && (
                  <View style={styles.sectionCard}>
                    <View style={styles.civicHeaderRow}>
                      <Text style={styles.sectionTitle}>
                        PUBLIC MAYOR SPENDING LEDGER
                      </Text>
                      <Text style={styles.warCoins}>
                        {municipalFinance.mayorSpending.totalSpentFc} FC
                      </Text>
                    </View>
                    <View style={styles.mayorSpendingSummaryRow}>
                      <View
                        style={[
                          styles.civicTierPill,
                          styles.civicTierPillGood,
                        ]}
                      >
                        <Text style={styles.mayorSpendingPillText}>
                          Civic: {municipalFinance.mayorSpending.civicSpentFc} FC
                        </Text>
                      </View>
                      <View
                        style={[
                          styles.civicTierPill,
                          styles.civicTierPillWarn,
                        ]}
                      >
                        <Text style={styles.mayorSpendingPillText}>
                          Personal:{' '}
                          {municipalFinance.mayorSpending.personalSpentFc} FC
                        </Text>
                      </View>
                    </View>
                    {municipalFinance.mayorSpending.recent.length === 0 ? (
                      <Text style={styles.sectionHint}>
                        No Treasury expenditures recorded yet.
                      </Text>
                    ) : (
                      <ScrollView
                        style={styles.mayorSpendingScroll}
                        contentContainerStyle={styles.mayorSpendingList}
                        nestedScrollEnabled
                        showsVerticalScrollIndicator
                      >
                        {municipalFinance.mayorSpending.recent.map((entry) => (
                          <View
                            key={entry.id}
                            style={styles.mayorSpendingRow}
                          >
                            <Text
                              style={styles.mayorSpendingDesc}
                              numberOfLines={1}
                            >
                              {entry.isPersonalUse ? '[Personal] ' : '[Civic] '}
                              {entry.description}
                            </Text>
                            <Text style={styles.warCoins}>
                              -{entry.amountFc} FC
                            </Text>
                          </View>
                        ))}
                      </ScrollView>
                    )}
                  </View>
                )}

                {isPlayerMayor ? (
                  <View style={styles.sectionCard}>
                    <Text style={styles.sectionTitle}>
                      FISCAL &amp; BANKING CONTROLS
                    </Text>
                    <Text style={styles.sectionHint}>
                      Business Tax ({governance.taxRatePct}%), Rent Tax (
                      {liveRentTaxPct}%), Food Tax ({liveFoodTaxPct}%), Bank
                      Interest ({liveBankAprPct}% APR), and Commodity Subsidies
                      live in the dedicated Tax tab.
                    </Text>
                    <Pressable
                      accessibilityRole="button"
                      onPress={() => {
                        setActiveTab('TAX');
                      }}
                      style={({ pressed }) => [
                        styles.primaryBtn,
                        pressed && styles.pressedScale,
                      ]}
                    >
                      <Text style={styles.primaryBtnText}>
                        Open Tax, Rates &amp; Subsidies
                      </Text>
                    </Pressable>
                  </View>
                ) : (
                  <View style={styles.sectionCard}>
                    <Text style={styles.sectionTitle}>
                      OPPOSITION CAMPAIGN (AI MAYOR IN OFFICE)
                    </Text>
                    <Text style={styles.sectionHint}>
                      {holderMeta.name} sets Business Tax at{' '}
                      {governance.taxRatePct}%, Rent Tax at {liveRentTaxPct}%,
                      Food Tax at {liveFoodTaxPct}%, and Bank APR at{' '}
                      {liveBankAprPct}%. Donate Fish Stew or Firewood to up to
                      20 random citizens — each NPC&apos;s decision model
                      independently decides whether to support you!
                    </Text>
                    <Pressable
                      disabled={!canDonateRelief}
                      onPress={onDonateRelief}
                      style={[
                        styles.primaryBtn,
                        !canDonateRelief && styles.btnDisabled,
                      ]}
                    >
                      <Text style={styles.primaryBtnText} numberOfLines={1}>
                        {canDonateRelief
                          ? `Donate ${donateTargetCount} ${donateSupplyLabel} to ${donateTargetCount} NPCs`
                          : 'Need Fish Stew or Firewood (up to 20 NPCs)'}
                      </Text>
                    </Pressable>
                  </View>
                )}
              </>
            )}

            {activeTab === 'TAX' && (
              <>
                <View style={styles.sectionCard}>
                  <View style={styles.civicHeaderRow}>
                    <Text style={styles.sectionTitle}>
                      TOWN FISCAL LEDGER (LIVE)
                    </Text>
                    <Text style={styles.warCoins}>
                      Treasury: {effectiveTreasuryFc} FC
                    </Text>
                  </View>

                  <View style={styles.civicLedgerSurface}>
                    <View style={styles.civicLedgerRow}>
                      <View style={styles.civicLedgerCell}>
                        <Text style={styles.civicCellLabel} numberOfLines={1}>
                          BUSINESS TAX
                        </Text>
                        <Text style={styles.civicCellValue} numberOfLines={1}>
                          {governance.taxRatePct}%
                        </Text>
                        <Text style={styles.civicCellMeta} numberOfLines={1}>
                          20m shop revenue
                        </Text>
                      </View>

                      <View style={styles.civicVerticalHairline} />

                      <View style={styles.civicLedgerCell}>
                        <Text style={styles.civicCellLabel} numberOfLines={1}>
                          RENT TAX
                        </Text>
                        <Text style={styles.civicCellValue} numberOfLines={1}>
                          {liveRentTaxPct}%
                        </Text>
                        <Text style={styles.civicCellMeta} numberOfLines={1}>
                          Private cottage rent
                        </Text>
                      </View>
                    </View>

                    <View style={styles.civicHorizontalHairline} />

                    <View style={styles.civicLedgerRow}>
                      <View style={styles.civicLedgerCell}>
                        <Text style={styles.civicCellLabel} numberOfLines={1}>
                          FOOD TAX
                        </Text>
                        <Text style={styles.civicCellValue} numberOfLines={1}>
                          {liveFoodTaxPct}%
                        </Text>
                        <Text style={styles.civicCellMeta} numberOfLines={1}>
                          Bakery &amp; retail food
                        </Text>
                      </View>

                      <View style={styles.civicVerticalHairline} />

                      <View style={styles.civicLedgerCell}>
                        <Text style={styles.civicCellLabel} numberOfLines={1}>
                          BANK INTEREST
                        </Text>
                        <Text style={styles.civicCellValue} numberOfLines={1}>
                          {liveBankAprPct}% APR
                        </Text>
                        <Text style={styles.civicCellMeta} numberOfLines={1}>
                          Citizen &amp; NPC loans
                        </Text>
                      </View>
                    </View>
                  </View>

                  {inBankReceivership && (
                    <View style={styles.alertBox}>
                      <Text style={styles.alertTitle}>
                        VALLEY BANK RECEIVERSHIP ACTIVE
                      </Text>
                      <Text style={styles.alertBody}>
                        Valley Bank controls all taxes (28% Business, 22% Rent,
                        15% Food), froze subsidies at 0%, and sweeps incoming
                        revenue until the {displayLoanDebtFc} FC defaulted loan
                        is repaid in full.
                      </Text>
                    </View>
                  )}

                  {!isPlayerMayor && (
                    <Text style={styles.sectionHint}>
                      Read-only view · Sitting Mayor {holderMeta.name} sets all
                      taxes, interest rates, and subsidies. Win the Summer
                      election to take control.
                    </Text>
                  )}
                </View>

                {isPlayerMayor && !inBankReceivership && (
                  <>
                    <View style={styles.sectionCard}>
                      <Text style={styles.sectionTitle}>
                        TAX RATES &amp; BANK INTEREST
                      </Text>

                      <View style={styles.civicLedgerSurface}>
                        <View style={styles.taxControlBlock}>
                          <View style={styles.civicHeaderRow}>
                            <Text style={styles.policyLabel}>
                              Business Tax (0%–{MAX_BUSINESS_TAX_PCT}%)
                            </Text>
                            <Text style={styles.taxValueTabular}>
                              {governance.taxRatePct}%
                            </Text>
                          </View>
                          <View style={styles.stepperRow}>
                            <Pressable
                              accessibilityRole="button"
                              accessibilityLabel="Decrease business tax by 10 percent"
                              disabled={
                                governance.taxRatePct <= MIN_BUSINESS_TAX_PCT
                              }
                              onPress={() => {
                                onChangeTaxRate(-10);
                              }}
                              style={({ pressed }) => [
                                styles.stepBtnCompact,
                                governance.taxRatePct <= MIN_BUSINESS_TAX_PCT &&
                                  styles.btnDisabled,
                                pressed && styles.pressedScale,
                              ]}
                            >
                              <Text style={styles.stepBtnText}>−10%</Text>
                            </Pressable>
                            <Pressable
                              accessibilityRole="button"
                              accessibilityLabel="Decrease business tax by 2 percent"
                              disabled={
                                governance.taxRatePct <= MIN_BUSINESS_TAX_PCT
                              }
                              onPress={() => {
                                onChangeTaxRate(-2);
                              }}
                              style={({ pressed }) => [
                                styles.stepBtnCompact,
                                governance.taxRatePct <= MIN_BUSINESS_TAX_PCT &&
                                  styles.btnDisabled,
                                pressed && styles.pressedScale,
                              ]}
                            >
                              <Text style={styles.stepBtnText}>−2%</Text>
                            </Pressable>
                            <Pressable
                              accessibilityRole="button"
                              accessibilityLabel="Increase business tax by 2 percent"
                              disabled={
                                governance.taxRatePct >= MAX_BUSINESS_TAX_PCT
                              }
                              onPress={() => {
                                onChangeTaxRate(2);
                              }}
                              style={({ pressed }) => [
                                styles.stepBtnCompact,
                                governance.taxRatePct >= MAX_BUSINESS_TAX_PCT &&
                                  styles.btnDisabled,
                                pressed && styles.pressedScale,
                              ]}
                            >
                              <Text style={styles.stepBtnText}>+2%</Text>
                            </Pressable>
                            <Pressable
                              accessibilityRole="button"
                              accessibilityLabel="Increase business tax by 10 percent"
                              disabled={
                                governance.taxRatePct >= MAX_BUSINESS_TAX_PCT
                              }
                              onPress={() => {
                                onChangeTaxRate(10);
                              }}
                              style={({ pressed }) => [
                                styles.stepBtnCompact,
                                governance.taxRatePct >= MAX_BUSINESS_TAX_PCT &&
                                  styles.btnDisabled,
                                pressed && styles.pressedScale,
                              ]}
                            >
                              <Text style={styles.stepBtnText}>+10%</Text>
                            </Pressable>
                          </View>
                        </View>

                        <View style={styles.civicHorizontalHairline} />

                        <View style={styles.taxControlBlock}>
                          <View style={styles.stepperRow}>
                            <View style={styles.flexOne}>
                              <Text style={styles.policyLabel}>
                                Rent Tax ({liveRentTaxPct}%)
                              </Text>
                              <Text style={styles.policyHint}>
                                Levied on private cottage rent → Treasury
                              </Text>
                            </View>
                            <View style={styles.taxCompactStepper}>
                              <Pressable
                                accessibilityRole="button"
                                accessibilityLabel="Decrease rent tax by 5 percent"
                                disabled={
                                  liveRentTaxPct <= 0 ||
                                  onChangeRentTaxRate === undefined
                                }
                                onPress={() => {
                                  onChangeRentTaxRate?.(
                                    Math.max(0, liveRentTaxPct - 5)
                                  );
                                }}
                                style={({ pressed }) => [
                                  styles.stepBtnCompact,
                                  liveRentTaxPct <= 0 && styles.btnDisabled,
                                  pressed && styles.pressedScale,
                                ]}
                              >
                                <Text style={styles.stepBtnText}>−5%</Text>
                              </Pressable>
                              <Pressable
                                accessibilityRole="button"
                                accessibilityLabel="Increase rent tax by 5 percent"
                                disabled={
                                  liveRentTaxPct >= 100 ||
                                  onChangeRentTaxRate === undefined
                                }
                                onPress={() => {
                                  onChangeRentTaxRate?.(
                                    Math.min(100, liveRentTaxPct + 5)
                                  );
                                }}
                                style={({ pressed }) => [
                                  styles.stepBtnCompact,
                                  liveRentTaxPct >= 100 && styles.btnDisabled,
                                  pressed && styles.pressedScale,
                                ]}
                              >
                                <Text style={styles.stepBtnText}>+5%</Text>
                              </Pressable>
                            </View>
                          </View>
                        </View>

                        <View style={styles.civicHorizontalHairline} />

                        <View style={styles.taxControlBlock}>
                          <View style={styles.stepperRow}>
                            <View style={styles.flexOne}>
                              <Text style={styles.policyLabel}>
                                Food Tax ({liveFoodTaxPct}%)
                              </Text>
                              <Text style={styles.policyHint}>
                                Added to bakery &amp; retail food → Treasury
                              </Text>
                            </View>
                            <View style={styles.taxCompactStepper}>
                              <Pressable
                                accessibilityRole="button"
                                accessibilityLabel="Decrease food tax by 5 percent"
                                disabled={
                                  liveFoodTaxPct <= 0 ||
                                  onChangeFoodTaxRate === undefined
                                }
                                onPress={() => {
                                  onChangeFoodTaxRate?.(
                                    Math.max(0, liveFoodTaxPct - 5)
                                  );
                                }}
                                style={({ pressed }) => [
                                  styles.stepBtnCompact,
                                  liveFoodTaxPct <= 0 && styles.btnDisabled,
                                  pressed && styles.pressedScale,
                                ]}
                              >
                                <Text style={styles.stepBtnText}>−5%</Text>
                              </Pressable>
                              <Pressable
                                accessibilityRole="button"
                                accessibilityLabel="Increase food tax by 5 percent"
                                disabled={
                                  liveFoodTaxPct >= 100 ||
                                  onChangeFoodTaxRate === undefined
                                }
                                onPress={() => {
                                  onChangeFoodTaxRate?.(
                                    Math.min(100, liveFoodTaxPct + 5)
                                  );
                                }}
                                style={({ pressed }) => [
                                  styles.stepBtnCompact,
                                  liveFoodTaxPct >= 100 && styles.btnDisabled,
                                  pressed && styles.pressedScale,
                                ]}
                              >
                                <Text style={styles.stepBtnText}>+5%</Text>
                              </Pressable>
                            </View>
                          </View>
                        </View>

                        <View style={styles.civicHorizontalHairline} />

                        <View style={styles.taxControlBlock}>
                          <View style={styles.stepperRow}>
                            <View style={styles.flexOne}>
                              <Text style={styles.policyLabel}>
                                Building Tax ({liveBuildingTaxPct}%)
                              </Text>
                              <Text style={styles.policyHint}>
                                20m property levy across all cottages, shops &amp;
                                Hotels → Treasury
                              </Text>
                            </View>
                            <View style={styles.taxCompactStepper}>
                              <Pressable
                                accessibilityRole="button"
                                accessibilityLabel="Decrease building tax by 2 percent"
                                disabled={
                                  liveBuildingTaxPct <= 0 ||
                                  onChangeBuildingTaxRate === undefined
                                }
                                onPress={() => {
                                  onChangeBuildingTaxRate?.(
                                    Math.max(0, liveBuildingTaxPct - 2)
                                  );
                                }}
                                style={({ pressed }) => [
                                  styles.stepBtnCompact,
                                  liveBuildingTaxPct <= 0 && styles.btnDisabled,
                                  pressed && styles.pressedScale,
                                ]}
                              >
                                <Text style={styles.stepBtnText}>−2%</Text>
                              </Pressable>
                              <Pressable
                                accessibilityRole="button"
                                accessibilityLabel="Increase building tax by 2 percent"
                                disabled={
                                  liveBuildingTaxPct >= 20 ||
                                  onChangeBuildingTaxRate === undefined
                                }
                                onPress={() => {
                                  onChangeBuildingTaxRate?.(
                                    Math.min(20, liveBuildingTaxPct + 2)
                                  );
                                }}
                                style={({ pressed }) => [
                                  styles.stepBtnCompact,
                                  liveBuildingTaxPct >= 20 &&
                                    styles.btnDisabled,
                                  pressed && styles.pressedScale,
                                ]}
                              >
                                <Text style={styles.stepBtnText}>+2%</Text>
                              </Pressable>
                            </View>
                          </View>
                          {travellerMetrics !== null && (
                            <Text style={styles.policyHint}>
                              Tourism ({travellerMetrics.tierLabel}):{' '}
                              {travellerMetrics.activeCount}/
                              {travellerMetrics.targetConcurrent} travelers ·{' '}
                              {travellerMetrics.hotelCount} Hotels ·{' '}
                              {travellerMetrics.spentLastHourFc}/
                              {travellerMetrics.hourlySpendCapFc} FC/h
                            </Text>
                          )}
                        </View>

                        <View style={styles.civicHorizontalHairline} />

                        <View style={styles.taxControlBlock}>
                          <View style={styles.stepperRow}>
                            <View style={styles.flexOne}>
                              <Text style={styles.policyLabel}>
                                Bank Interest ({liveBankAprPct}% APR)
                              </Text>
                              <Text style={styles.policyHint}>
                                Sets loan APR (2%–30%) · Default triggers Bank
                                takeover
                              </Text>
                            </View>
                            <View style={styles.taxCompactStepper}>
                              <Pressable
                                accessibilityRole="button"
                                accessibilityLabel="Decrease bank interest by 1 percent"
                                disabled={
                                  liveBankAprPct <= 2 ||
                                  onChangeBankInterestRate === undefined
                                }
                                onPress={() => {
                                  onChangeBankInterestRate?.(
                                    Math.max(2, Math.round(liveBankAprPct - 1))
                                  );
                                }}
                                style={({ pressed }) => [
                                  styles.stepBtnCompact,
                                  liveBankAprPct <= 2 && styles.btnDisabled,
                                  pressed && styles.pressedScale,
                                ]}
                              >
                                <Text style={styles.stepBtnText}>−1%</Text>
                              </Pressable>
                              <Pressable
                                accessibilityRole="button"
                                accessibilityLabel="Increase bank interest by 1 percent"
                                disabled={
                                  liveBankAprPct >= 30 ||
                                  onChangeBankInterestRate === undefined
                                }
                                onPress={() => {
                                  onChangeBankInterestRate?.(
                                    Math.min(30, Math.round(liveBankAprPct + 1))
                                  );
                                }}
                                style={({ pressed }) => [
                                  styles.stepBtnCompact,
                                  liveBankAprPct >= 30 && styles.btnDisabled,
                                  pressed && styles.pressedScale,
                                ]}
                              >
                                <Text style={styles.stepBtnText}>+1%</Text>
                              </Pressable>
                            </View>
                          </View>
                        </View>
                      </View>
                    </View>

                    <View style={styles.sectionCard}>
                      <Text style={styles.sectionTitle}>
                        COMMODITY SUBSIDIES (0%–100%)
                      </Text>
                      <Text style={styles.sectionHint}>
                        Town Treasury covers the discount on every citizen
                        purchase while funds last.
                      </Text>
                      <View style={styles.civicLedgerSurface}>
                        {SUBSIDIZABLE_GOODS.map((good, idx) => {
                          const activeEntry =
                            municipalFinance?.itemSubsidies.find(
                              (s) => s.itemId === good.itemId
                            );

                          const currentPct = activeEntry?.subsidyPct ?? 0;

                          return (
                            <View key={good.itemId}>
                              {idx > 0 && (
                                <View style={styles.civicHorizontalHairline} />
                              )}
                              <View style={styles.taxControlBlock}>
                                <View style={styles.stepperRow}>
                                  <Text style={styles.policyLabel}>
                                    {good.label} ({currentPct}%)
                                  </Text>
                                  {onSetItemSubsidy !== undefined && (
                                    <View style={styles.taxCompactStepper}>
                                      <Pressable
                                        accessibilityRole="button"
                                        accessibilityLabel={`Decrease ${good.label} subsidy`}
                                        disabled={currentPct <= 0}
                                        onPress={() => {
                                          onSetItemSubsidy(
                                            good.itemId,
                                            Math.max(0, currentPct - 10)
                                          );
                                        }}
                                        style={({ pressed }) => [
                                          styles.stepBtnCompact,
                                          currentPct <= 0 && styles.btnDisabled,
                                          pressed && styles.pressedScale,
                                        ]}
                                      >
                                        <Text style={styles.stepBtnText}>
                                          −10%
                                        </Text>
                                      </Pressable>
                                      <Pressable
                                        accessibilityRole="button"
                                        accessibilityLabel={`Increase ${good.label} subsidy`}
                                        disabled={currentPct >= 100}
                                        onPress={() => {
                                          onSetItemSubsidy(
                                            good.itemId,
                                            Math.min(100, currentPct + 10)
                                          );
                                        }}
                                        style={({ pressed }) => [
                                          styles.stepBtnCompact,
                                          currentPct >= 100 &&
                                            styles.btnDisabled,
                                          pressed && styles.pressedScale,
                                        ]}
                                      >
                                        <Text style={styles.stepBtnText}>
                                          +10%
                                        </Text>
                                      </Pressable>
                                    </View>
                                  )}
                                </View>
                              </View>
                            </View>
                          );
                        })}
                      </View>
                    </View>
                  </>
                )}
              </>
            )}

            {activeTab === 'ELECTION' &&
              (() => {
                const activeSession = electionPoll?.session ?? null;

                const isPollForCurrentCycle =
                  activeSession !== null &&
                  (activeSession.status === 'OPEN' ||
                    activeSession.cycleIndex === seasonCycleNumber);

                const playerVotedId = isPollForCurrentCycle
                  ? (electionPoll?.playerVotedCandidateId ?? null)
                  : null;

                const contestantList: {
                  readonly id: string;
                  readonly backendCandidateId: string;
                  readonly name: string;
                  readonly roleLabel: string;
                  readonly roleRow: number;
                  readonly supportPct: number;
                  readonly votes: number;
                  readonly platform?: string;
                  readonly isCurrentMayor: boolean;
                  readonly isYou: boolean;
                }[] = [];

                // Strictly render ONLY live RPC candidates (from `electionPoll` or live RPC `mayorContenders`)
                // — never fabricate local/offline placeholder candidates or fake `incumbent_*` IDs.
                if (
                  electionPoll !== null &&
                  electionPoll.candidates.length > 0 &&
                  (activeSession === null || isPollForCurrentCycle)
                ) {
                  for (let i = 0; i < electionPoll.candidates.length; i += 1) {
                    const c = electionPoll.candidates[i];

                    const isYouRow =
                      c.isPlayer || c.candidateId === 'PLAYER';

                    if (!isYouRow && c.candidateId.trim().length === 0) {
                      continue;
                    }

                    const matched = villagers.find((v) => v.name === c.name);

                    contestantList.push({
                      id: c.candidateId,
                      backendCandidateId: isYouRow ? 'PLAYER' : c.candidateId,
                      name: isYouRow
                        ? playerContestantDisplayName
                        : c.name,
                      roleLabel: c.isIncumbentMayor
                        ? 'Current Mayor'
                        : isYouRow
                          ? 'Challenger'
                          : c.role.replaceAll('_', ' '),
                      roleRow: isYouRow
                        ? VILLAGER_ROLE_ROW.hero
                        : matched
                          ? matched.roleRow
                          : VILLAGER_ROLE_ROW.mayor,
                      supportPct: Math.max(
                        0,
                        Math.min(100, Math.round(c.approvalPct))
                      ),
                      votes: c.votes,
                      platform: c.platform,
                      isCurrentMayor: c.isIncumbentMayor,
                      isYou: isYouRow,
                    });
                  }
                } else if (liveConnected) {
                  contestantList.push({
                    id: 'PLAYER',
                    backendCandidateId: 'PLAYER',
                    name: playerContestantDisplayName,
                    roleLabel: isPlayerMayor ? 'Current Mayor' : 'Challenger',
                    roleRow: VILLAGER_ROLE_ROW.hero,
                    supportPct: Math.max(
                      0,
                      Math.min(100, Math.round(liveApproval))
                    ),
                    votes: 0,
                    isCurrentMayor: isPlayerMayor,
                    isYou: true,
                  });

                  const cleanHolderName = holderMeta.name
                    .replace(/^Mayor\s+/i, '')
                    .trim()
                    .toLowerCase();

                  for (let i = 0; i < mayorContenders.length; i += 1) {
                    const c = mayorContenders[i];

                    if (c.npcId.trim().length === 0) {
                      continue;
                    }

                    const matched = villagers.find((v) => v.name === c.name);

                    const isIncumbent =
                      !isPlayerMayor &&
                      c.name.trim().toLowerCase() === cleanHolderName;

                    contestantList.push({
                      id: c.npcId,
                      backendCandidateId: c.npcId,
                      name: c.name,
                      roleLabel: isIncumbent
                        ? 'Current Mayor'
                        : c.role.replaceAll('_', ' '),
                      roleRow: matched
                        ? matched.roleRow
                        : VILLAGER_ROLE_ROW.mayor,
                      supportPct: Math.max(
                        0,
                        Math.min(100, Math.round(c.campaignSupportPct))
                      ),
                      votes: 0,
                      isCurrentMayor: isIncumbent,
                      isYou: false,
                    });
                  }

                  contestantList.sort((a, b) => b.supportPct - a.supportPct);
                }

                const canCastDirectBallot =
                  electionWindow.allowed &&
                  playerVotedId === null &&
                  (!isPollForCurrentCycle ||
                    activeSession?.status !== 'COMPLETED');

                const handleCastVoteForCandidate = (
                  candidateId: string,
                  candidateName: string
                ): void => {
                  if (!liveConnected) {
                    onRunElection();

                    return;
                  }

                  setIsVotingBallot(true);
                  setVoteFeedbackMsg(null);

                  void castSummerElectionVote({
                    candidateId,
                    cycleIndex: seasonCycleNumber,
                    season: season === 'SUMMER' ? 'SUMMER' : 'WINTER',
                    approvalPct: liveApproval,
                  })
                    .then((res) => {
                      onElectionPollUpdate?.(res.poll);
                      setVoteFeedbackMsg(
                        res.finalized
                          ? `All ${res.poll.session?.totalEligibleVoters ?? 0} town ballots cast — ${res.poll.session?.winnerName ?? candidateName} wins Mayor!`
                          : `Ballot recorded for ${candidateName} (${res.poll.session?.votesCast ?? 1}/${res.poll.session?.totalEligibleVoters ?? 1} voted).`
                      );
                    })
                    .catch((err: Error) => {
                      setVoteFeedbackMsg(err.message);
                    })
                    .finally(() => {
                      setIsVotingBallot(false);
                    });
                };

                return (
                  <View style={styles.sectionCard}>
                    <View style={styles.warHeaderRow}>
                      <Text style={styles.sectionTitle}>
                        MAYOR CONTESTANTS ({contestantList.length})
                      </Text>
                      {isPollForCurrentCycle && activeSession !== null && (
                        <Text style={styles.warCoins}>
                          {activeSession.votesCast}/
                          {activeSession.totalEligibleVoters} Voted
                        </Text>
                      )}
                    </View>

                    {isPollForCurrentCycle && activeSession !== null && (
                      <Text style={styles.sectionHint}>
                        {activeSession.status === 'COMPLETED'
                          ? `All ${activeSession.totalEligibleVoters} citizens & Mayor voted. Winner: ${activeSession.winnerName ?? holderMeta.name}`
                          : playerVotedId === null
                            ? `${activeSession.votesCast} NPC ballots cast via Decider AI — cast your vote below to conclude the election!`
                            : `Waiting for remaining ballots (${activeSession.votesCast}/${activeSession.totalEligibleVoters}).`}
                      </Text>
                    )}

                    {contestantList.map((ch, idx) => {
                      const isVotedChoice =
                        playerVotedId !== null &&
                        playerVotedId === ch.backendCandidateId;

                      return (
                        <View
                          key={ch.id}
                          style={[
                            styles.challengerRow,
                            (ch.isYou || isVotedChoice) &&
                              styles.policyRowActive,
                          ]}
                        >
                          <View style={styles.unitIconBox}>
                            {ch.isYou ? (
                              <HeroOutfitPortrait
                                outfit={playerOutfit}
                                size={36}
                              />
                            ) : (
                              <YetiPortrait
                                atlas={villagersAtlas}
                                roleRow={ch.roleRow}
                                size={36}
                              />
                            )}
                          </View>
                          <View style={styles.flexOne}>
                            <View style={styles.challengerHeaderRow}>
                              <View style={styles.rivalNameRow}>
                                <Text style={styles.unitName}>
                                  #{idx + 1} {ch.name}
                                </Text>
                                {ch.isCurrentMayor && (
                                  <View style={styles.bountyTag}>
                                    <Text style={styles.bountyTagText}>
                                      MAYOR
                                    </Text>
                                  </View>
                                )}
                              </View>
                              <Text style={styles.challengerPct}>
                                {isPollForCurrentCycle
                                  ? `${ch.votes}v · ${ch.supportPct}%`
                                  : `${ch.supportPct}%`}
                              </Text>
                            </View>
                            <Text style={styles.unitSub}>{ch.roleLabel}</Text>
                            <View style={styles.challengerBarTrack}>
                              <View
                                style={[
                                  styles.challengerBarFill,
                                  {
                                    width: `${ch.supportPct}%`,
                                    backgroundColor: ch.isCurrentMayor
                                      ? '#22C55E'
                                      : '#D97706',
                                  },
                                ]}
                              />
                            </View>
                          </View>
                          {canCastDirectBallot ? (
                            <Pressable
                              disabled={isVotingBallot}
                              onPress={() => {
                                handleCastVoteForCandidate(
                                  ch.backendCandidateId,
                                  ch.name
                                );
                              }}
                              style={[
                                styles.trainBtn,
                                isVotingBallot && styles.btnDisabled,
                              ]}
                            >
                              <Text style={styles.trainBtnText}>Vote</Text>
                            </Pressable>
                          ) : isVotedChoice ? (
                            <View style={styles.bountyTag}>
                              <Text style={styles.bountyTagText}>VOTED</Text>
                            </View>
                          ) : null}
                        </View>
                      );
                    })}

                    {voteFeedbackMsg !== null && (
                      <Text style={styles.sectionHint}>{voteFeedbackMsg}</Text>
                    )}

                    {lastElection !== null && !isPollForCurrentCycle && (
                      <Text style={styles.sectionHint}>
                        Last Vote ({lastElection.playerVotes}–
                        {lastElection.rivalVotes}): {lastElection.headline}
                      </Text>
                    )}

                    <Pressable
                      disabled={
                        !electionWindow.allowed ||
                        isVotingBallot ||
                        (isPollForCurrentCycle &&
                          activeSession?.status === 'COMPLETED')
                      }
                      onPress={() => {
                        if (!liveConnected) {
                          onRunElection();

                          return;
                        }

                        if (!isPollForCurrentCycle) {
                          setIsVotingBallot(true);
                          setVoteFeedbackMsg(null);
                          void startSummerElectionPoll({
                            cycleIndex: seasonCycleNumber,
                            season: season === 'SUMMER' ? 'SUMMER' : 'WINTER',
                            approvalPct: liveApproval,
                          })
                            .then((poll) => {
                              onElectionPollUpdate?.(poll);
                              setVoteFeedbackMsg(
                                `${poll.session?.votesCast ?? 0}/${poll.session?.totalEligibleVoters ?? 1} citizens voted — tap Vote on your chosen candidate above to finish!`
                              );
                            })
                            .catch((err: Error) => {
                              setVoteFeedbackMsg(err.message);
                            })
                            .finally(() => {
                              setIsVotingBallot(false);
                            });
                        } else if (playerVotedId === null) {
                          handleCastVoteForCandidate(
                            'PLAYER',
                            `${resolvedPlayerName} (You)`
                          );
                        }
                      }}
                      style={[
                        styles.primaryBtn,
                        (!electionWindow.allowed ||
                          isVotingBallot ||
                          (isPollForCurrentCycle &&
                            activeSession?.status === 'COMPLETED')) &&
                          styles.btnDisabled,
                      ]}
                    >
                      <AtlasIcon
                        atlas={iconsAtlas}
                        iconKey="ballotBox"
                        size={20}
                      />
                      <Text style={styles.primaryBtnText}>
                        {!electionWindow.allowed
                          ? season === 'WINTER'
                            ? 'Elections Open in Summer'
                            : 'Next Election Next Summer'
                          : !isPollForCurrentCycle
                            ? 'Open Summer Poll (NPCs Vote)'
                            : activeSession?.status === 'COMPLETED'
                              ? 'Election Concluded'
                              : `Vote for ${resolvedPlayerName} (You)`}
                      </Text>
                    </Pressable>
                  </View>
                );
              })()}

            {(activeTab === 'WAR_ROOM' || activeTab === 'BARRACKS') &&
              (!isPlayerMayor ? (
                <View style={styles.sectionCard}>
                  <Text style={styles.sectionTitle}>
                    MAYOR-ONLY MILITARY COMMAND
                  </Text>
                  <Text style={styles.sectionHint}>
                    Raids, Barracks troop recruitment, and town defense
                    structures are strictly reserved for the sitting Town Mayor.
                    Current Mayor: {holderMeta.name}.
                  </Text>
                  <Text style={styles.sectionHint}>
                    Build citizen support and win the Summer election to reclaim
                    military command of your valley.
                  </Text>
                  <Pressable
                    accessibilityRole="button"
                    onPress={() => {
                      setActiveTab('ELECTION');
                    }}
                    style={styles.primaryBtn}
                  >
                    <Text style={styles.primaryBtnText}>
                      Go to Vote Tab
                    </Text>
                  </Pressable>
                </View>
              ) : (
                <>
                  <View style={styles.sectionCard}>
                    <View style={styles.warCommandTopRow}>
                      <Text style={styles.sectionTitle}>WARBAND COMMAND</Text>
                      <View
                        style={[
                          styles.civicTierPill,
                          armyBudget.status === 'DEFICIT'
                            ? styles.civicTierPillDanger
                            : armyBudget.status === 'STRAINED'
                              ? styles.civicTierPillWarn
                              : styles.civicTierPillGood,
                        ]}
                      >
                        <Text
                          style={[
                            styles.civicTierPillText,
                            armyBudget.status === 'DEFICIT'
                              ? styles.civicTierTextDanger
                              : armyBudget.status === 'STRAINED'
                                ? styles.civicTierTextWarn
                                : styles.civicTierTextGood,
                          ]}
                        >
                          {armyBudget.status}
                        </Text>
                      </View>
                    </View>

                    <View style={styles.warResourcePillRow}>
                      <View style={styles.warResourcePill}>
                        <Text style={styles.warResourcePillText}>
                          Treasury: {effectiveTreasuryFc} FC
                        </Text>
                      </View>
                      <View style={styles.warResourcePill}>
                        <Text style={styles.warResourcePillText}>
                          Stew: {fishStewQty}
                        </Text>
                      </View>
                      {storehouseFishStewQty !== null && (
                        <View style={styles.warResourcePill}>
                          <Text style={styles.warResourcePillText}>
                            Storehouse: {storehouseFishStewQty} Stew
                          </Text>
                        </View>
                      )}
                    </View>

                    <View style={styles.meStatGrid}>
                      <View style={styles.meStatBox}>
                        <Text style={styles.meStatLabel}>SOLDIERS</Text>
                        <Text style={styles.meStatValue}>
                          {totalArmy}/{commandRules.maxArmyCount}
                        </Text>
                      </View>
                      <View style={styles.meStatBox}>
                        <Text style={styles.meStatLabel}>POWER</Text>
                        <Text style={styles.meStatValue}>
                          {armyBudget.totalPower}
                        </Text>
                      </View>
                      <View style={styles.meStatBox}>
                        <Text style={styles.meStatLabel}>UPKEEP</Text>
                        <Text style={styles.meStatValue}>
                          {armyBudget.upkeepPerCycleFc} FC
                        </Text>
                      </View>
                    </View>

                    <View style={styles.progressTrack}>
                      <View
                        style={[
                          styles.progressFill,
                          armyBudget.status === 'DEFICIT'
                            ? styles.civicFillDanger
                            : armyBudget.status === 'STRAINED'
                              ? styles.civicFillWarn
                              : styles.civicFillGood,
                          {
                            width: `${Math.max(4, armyBudget.treasurySharePct)}%`,
                          },
                        ]}
                      />
                    </View>

                    {armyBudget.shortfallFc > 0 ? (
                      <Text style={styles.syncWarnText}>
                        Treasury shortfall: {armyBudget.shortfallFc} FC needed
                        for Barracks payroll.
                      </Text>
                    ) : (
                      <Text style={styles.sectionHint}>
                        {isPlayerMayor
                          ? 'Mayor Marshal: −25% recruit gear cost · Won raids claim 80% of rival Town Treasury.'
                          : 'Military command requires the sitting Town Mayor office.'}
                      </Text>
                    )}
                  </View>

                  <View style={styles.warSegmentBar}>
                    <Pressable
                      accessibilityRole="tab"
                      accessibilityState={{ selected: warSubTab === 'ARMY' }}
                      onPress={() => {
                        setWarSubTab('ARMY');
                      }}
                      style={[
                        styles.warSegmentPill,
                        warSubTab === 'ARMY' && styles.warSegmentPillActive,
                      ]}
                    >
                      <Text
                        style={[
                          styles.warSegmentText,
                          warSubTab === 'ARMY' && styles.warSegmentTextActive,
                        ]}
                      >
                        Recruit Army ({totalArmy}/{commandRules.maxArmyCount})
                      </Text>
                    </Pressable>

                    <Pressable
                      accessibilityRole="tab"
                      accessibilityState={{ selected: warSubTab === 'TARGETS' }}
                      onPress={() => {
                        setWarSubTab('TARGETS');
                        void refreshPlayerRaidDirectory();
                      }}
                      style={[
                        styles.warSegmentPill,
                        warSubTab === 'TARGETS' && styles.warSegmentPillActive,
                      ]}
                    >
                      <Text
                        style={[
                          styles.warSegmentText,
                          warSubTab === 'TARGETS' &&
                            styles.warSegmentTextActive,
                        ]}
                      >
                        Raid Valleys
                      </Text>
                    </Pressable>
                  </View>

                  {warSubTab === 'ARMY' ? (
                    <>
                      <View style={styles.sectionCard}>
                        <View style={styles.warCommandTopRow}>
                          <Text style={styles.sectionTitle}>MY SOLDIERS</Text>
                          <View style={styles.warOwnedPill}>
                            <Text style={styles.warOwnedPillText}>
                              {totalArmy}/{commandRules.maxArmyCount} Ready
                            </Text>
                          </View>
                        </View>

                        {totalArmy === 0 ? (
                          <Text style={styles.sectionHint}>
                            No soldiers recruited yet — recruit below to build
                            your warband.
                          </Text>
                        ) : (
                          <View style={styles.rosterGrid}>
                            {armyBudget.units.map((entry) => {
                              if (entry.count <= 0) {
                                return null;
                              }

                              const unitLevel = clampArmyUpgradeLevel(
                                effectiveArmyUpgrades[entry.spec.key]
                              );

                              const shortName = entry.spec.name.split(' ')[0];

                              return (
                                <View
                                  key={`roster_${entry.spec.key}`}
                                  style={[
                                    styles.rosterTile,
                                    unitLevel >= 7 && styles.rosterTileElite,
                                  ]}
                                >
                                  <View style={styles.rosterPortraitWrap}>
                                    <ArmyUnitPortrait
                                      unitKey={entry.spec.key}
                                      roleRow={entry.spec.roleRow}
                                      level={unitLevel}
                                      size={36}
                                    />
                                  </View>
                                  <Text
                                    style={styles.rosterTileName}
                                    numberOfLines={1}
                                  >
                                    {shortName}
                                  </Text>
                                  <View style={styles.rosterTileMetaRow}>
                                    <Text style={styles.rosterTileCount}>
                                      ×{entry.count}
                                    </Text>
                                    <Text style={styles.rosterTileLv}>
                                      Lv {unitLevel}
                                    </Text>
                                  </View>
                                </View>
                              );
                            })}
                          </View>
                        )}
                      </View>

                      {inBankReceivership && (
                        <View style={styles.sectionCard}>
                          <Text style={styles.syncWarnText}>
                            Bank Receivership active: Town Treasury upgrades are
                            frozen until municipal debt is repaid.
                          </Text>
                        </View>
                      )}

                      {upgradeFeedback !== null && (
                        <View
                          style={[
                            styles.upgradeFeedbackBox,
                            upgradeFeedback.ok
                              ? styles.upgradeFeedbackOk
                              : styles.upgradeFeedbackErr,
                          ]}
                        >
                          <Text
                            style={[
                              styles.upgradeFeedbackText,
                              upgradeFeedback.ok
                                ? styles.upgradeFeedbackTextOk
                                : styles.upgradeFeedbackTextErr,
                            ]}
                          >
                            {upgradeFeedback.text}
                          </Text>
                        </View>
                      )}

                      <View style={styles.soldierCardsStack}>
                        {armyBudget.units.map((entry) => {
                          const unitKey = entry.spec.key;

                          const costFc = getUnitTrainingCoinCost(
                            entry.spec,
                            governance.officeHolder
                          );

                          const unitLevel = clampArmyUpgradeLevel(
                            effectiveArmyUpgrades[unitKey]
                          );

                          const visualTier =
                            resolveArmyUnitVisualTier(unitLevel);

                          const tierLabel = getArmyTierVisualLabel(visualTier);

                          const nextMilestone =
                            getNextArmyEvolutionMilestone(unitLevel);

                          const serverCost =
                            effectiveNextUpgradeCosts?.army?.[unitKey];

                          const previewCost = getArmyUpgradePreviewCost(
                            unitKey,
                            unitLevel
                          );

                          const isMaxLevel =
                            unitLevel >= MAX_ARMY_UPGRADE_LEVEL ||
                            serverCost?.maxLevel === true;

                          const nextFc = serverCost?.fc ?? previewCost.fc;
                          const nextFood = serverCost?.food ?? previewCost.food;

                          const scaledHp = Math.round(
                            entry.spec.hp * getArmyHpMultiplier(unitLevel)
                          );

                          const scaledDps = Math.round(
                            entry.spec.dps * getArmyAttackMultiplier(unitLevel)
                          );

                          const nextScaledDps = isMaxLevel
                            ? scaledDps
                            : Math.round(
                                entry.spec.dps *
                                  getArmyAttackMultiplier(unitLevel + 1)
                              );

                          const nextDpsDelta = Math.max(
                            0,
                            nextScaledDps - scaledDps
                          );

                          const canRecruit =
                            totalArmy < commandRules.maxArmyCount &&
                            effectiveTreasuryFc >= costFc &&
                            fishStewQty >= entry.spec.fishStewCost;

                          let upgradeDisabledReason: string | null = null;

                          if (isMaxLevel) {
                            upgradeDisabledReason = `Max Level (${MAX_ARMY_UPGRADE_LEVEL})`;
                          } else if (!liveConnected) {
                            upgradeDisabledReason =
                              'Connect to server to upgrade';
                          } else if (!isPlayerMayor) {
                            upgradeDisabledReason = 'Sitting Player Mayor only';
                          } else if (inBankReceivership) {
                            upgradeDisabledReason =
                              'Blocked during Bank Receivership';
                          } else if (effectiveTreasuryFc < nextFc) {
                            upgradeDisabledReason = `Need ${nextFc} Treasury FC`;
                          } else if (
                            storehouseFishStewQty !== null &&
                            storehouseFishStewQty < nextFood
                          ) {
                            upgradeDisabledReason = `Need ${nextFood} Storehouse Stew`;
                          }

                          const isThisUpgrading =
                            upgradingKey === `army_${unitKey}`;

                          const isUpgradeDisabled =
                            upgradeDisabledReason !== null ||
                            upgradingKey !== null;

                          const hasAttackPoseAsset =
                            visualTier !== 1 &&
                            ARMY_ATTACK_FRAMES[unitKey]?.[visualTier] !==
                              undefined;

                          const showingAttackPose =
                            hasAttackPoseAsset &&
                            attackPreviewUnitKey === unitKey;

                          return (
                            <View key={unitKey} style={styles.soldierCard}>
                              <View style={styles.soldierTopRow}>
                                <Pressable
                                  accessibilityRole="button"
                                  accessibilityLabel={
                                    hasAttackPoseAsset
                                      ? `Preview ${entry.spec.name} attack move`
                                      : `${entry.spec.name} level ${unitLevel} portrait`
                                  }
                                  disabled={!hasAttackPoseAsset}
                                  onPress={() => {
                                    setAttackPreviewUnitKey((prev) =>
                                      prev === unitKey ? null : unitKey
                                    );
                                  }}
                                  style={({ pressed }) => [
                                    styles.soldierMedallion,
                                    unitLevel >= 7 &&
                                      styles.soldierMedallionGold,
                                    hasAttackPoseAsset &&
                                      pressed &&
                                      styles.pressedScale,
                                  ]}
                                >
                                  <ArmyUnitPortrait
                                    unitKey={unitKey}
                                    roleRow={entry.spec.roleRow}
                                    level={unitLevel}
                                    size={54}
                                    pose={showingAttackPose ? 'attack' : 'idle'}
                                  />
                                </Pressable>

                                <View style={styles.soldierInfoCol}>
                                  <View style={styles.soldierHeaderRow}>
                                    <Text style={styles.soldierName}>
                                      {entry.spec.name}
                                    </Text>
                                    <View style={styles.bountyTag}>
                                      <Text style={styles.bountyTagText}>
                                        Lv {unitLevel}/{MAX_ARMY_UPGRADE_LEVEL}
                                      </Text>
                                    </View>
                                    <View style={styles.warOwnedPill}>
                                      <Text style={styles.warOwnedPillText}>
                                        Owned: {entry.count}
                                      </Text>
                                    </View>
                                  </View>

                                  <Text style={styles.soldierRoleText}>
                                    {entry.spec.roleSummary}
                                  </Text>

                                  <Text style={styles.soldierTierText}>
                                    {tierLabel}
                                    {nextMilestone !== null
                                      ? ` · New art at Lv ${nextMilestone}`
                                      : ' · Final Evolution'}
                                  </Text>

                                  <View style={styles.soldierStatsRow}>
                                    <View style={styles.soldierStatPill}>
                                      <Text style={styles.soldierStatText}>
                                        ATK {scaledDps}
                                        {!isMaxLevel && nextDpsDelta > 0
                                          ? ` (+${nextDpsDelta})`
                                          : ''}
                                      </Text>
                                    </View>
                                    <View style={styles.soldierStatPill}>
                                      <Text style={styles.soldierStatText}>
                                        HP {scaledHp}
                                      </Text>
                                    </View>
                                    <View style={styles.soldierStatPill}>
                                      <Text style={styles.soldierStatText}>
                                        Upkeep {entry.upkeepPerUnitFc} FC
                                      </Text>
                                    </View>
                                  </View>

                                  {upgradeDisabledReason !== null &&
                                    !isMaxLevel && (
                                      <Text style={styles.syncWarnText}>
                                        {upgradeDisabledReason}
                                      </Text>
                                    )}
                                </View>
                              </View>

                              <View style={styles.soldierActionRow}>
                                <Pressable
                                  accessibilityRole="button"
                                  accessibilityLabel={`Recruit ${entry.spec.name}`}
                                  disabled={!canRecruit}
                                  onPress={() => {
                                    onTrainUnit(unitKey);
                                  }}
                                  style={({ pressed }) => [
                                    styles.soldierRecruitBtn,
                                    !canRecruit && styles.btnDisabled,
                                    pressed &&
                                      canRecruit &&
                                      styles.warBtnPressed,
                                  ]}
                                >
                                  <Text style={styles.soldierActionTitle}>
                                    Recruit
                                  </Text>
                                  <Text style={styles.soldierActionSub}>
                                    {costFc} FC
                                    {entry.spec.fishStewCost > 0
                                      ? ' + Stew'
                                      : ''}
                                  </Text>
                                </Pressable>

                                <Pressable
                                  accessibilityRole="button"
                                  accessibilityLabel={`Upgrade ${entry.spec.name}`}
                                  disabled={isUpgradeDisabled}
                                  onPress={() => {
                                    handleUpgradeArmyUnit(unitKey);
                                  }}
                                  style={({ pressed }) => [
                                    styles.soldierUpgradeBtn,
                                    isMaxLevel && styles.soldierUpgradeBtnMax,
                                    isUpgradeDisabled &&
                                      !isMaxLevel &&
                                      styles.btnDisabled,
                                    pressed &&
                                      !isUpgradeDisabled &&
                                      styles.warBtnPressed,
                                  ]}
                                >
                                  <Text
                                    style={[
                                      styles.soldierActionTitle,
                                      !isMaxLevel &&
                                        styles.soldierUpgradeTitleOnDark,
                                    ]}
                                  >
                                    {isThisUpgrading
                                      ? 'Upgrading…'
                                      : isMaxLevel
                                        ? `MAX LV ${MAX_ARMY_UPGRADE_LEVEL}`
                                        : `Upgrade → Lv ${unitLevel + 1}`}
                                  </Text>
                                  {!isMaxLevel && !isThisUpgrading && (
                                    <Text style={styles.soldierUpgradeSub}>
                                      {nextFc} FC · {nextFood} Stew
                                    </Text>
                                  )}
                                </Pressable>
                              </View>
                            </View>
                          );
                        })}
                      </View>

                      <View style={styles.sectionCard}>
                        <View style={styles.warCommandTopRow}>
                          <Text style={styles.sectionTitle}>
                            TOWN DEFENSES (4)
                          </Text>
                          <View style={styles.bountyTag}>
                            <Text style={styles.bountyTagText}>
                              Max Lv {MAX_UPGRADE_LEVEL}
                            </Text>
                          </View>
                        </View>

                        <View style={styles.warResourcePillRow}>
                          <View style={styles.warResourcePill}>
                            <Text style={styles.warResourcePillText}>
                              Treasury: {effectiveTreasuryFc} FC
                            </Text>
                          </View>
                          <View style={styles.warResourcePill}>
                            <Text style={styles.warResourcePillText}>
                              Storehouse:{' '}
                              {storehouseFishStewQty !== null
                                ? `${storehouseFishStewQty} Stew`
                                : '—'}
                            </Text>
                          </View>
                        </View>

                        <Text style={styles.sectionHint}>
                          Permanent fortification upgrades (+12% HP & DPS per
                          level above Lv 1, max Lv {MAX_UPGRADE_LEVEL}).
                        </Text>

                        {DEFENSE_UPGRADE_SPECS.map((defSpec) => {
                          const level = clampUpgradeLevel(
                            effectiveDefenseUpgrades[defSpec.kind]
                          );

                          const bonusPct = Math.round(
                            (getUpgradeStatMultiplier(level) - 1) * 100
                          );

                          const serverCost =
                            effectiveNextUpgradeCosts?.defense?.[defSpec.kind];

                          const previewCost = getDefenseUpgradePreviewCost(
                            defSpec.kind,
                            level
                          );

                          const isMaxLevel =
                            level >= MAX_UPGRADE_LEVEL ||
                            serverCost?.maxLevel === true;

                          const nextFc = serverCost?.fc ?? previewCost.fc;
                          const nextFood = serverCost?.food ?? previewCost.food;

                          const hasStructure =
                            buildings === undefined ||
                            buildings.some(
                              (b) => b.spriteKey === defSpec.buildingSpriteKey
                            );

                          let disabledReason: string | null = null;

                          if (isMaxLevel) {
                            disabledReason = `Max Level (${MAX_UPGRADE_LEVEL})`;
                          } else if (!liveConnected) {
                            disabledReason = 'Connect to server to upgrade';
                          } else if (!isPlayerMayor) {
                            disabledReason = 'Sitting Player Mayor only';
                          } else if (inBankReceivership) {
                            disabledReason = 'Blocked during Bank Receivership';
                          } else if (!hasStructure) {
                            disabledReason = `Build ${defSpec.label} in town first`;
                          } else if (effectiveTreasuryFc < nextFc) {
                            disabledReason = `Need ${nextFc} Treasury FC`;
                          } else if (
                            storehouseFishStewQty !== null &&
                            storehouseFishStewQty < nextFood
                          ) {
                            disabledReason = `Need ${nextFood} Storehouse Fish Stew`;
                          }

                          const isThisUpgrading =
                            upgradingKey === `defense_${defSpec.kind}`;

                          const isBtnDisabled =
                            disabledReason !== null || upgradingKey !== null;

                          return (
                            <View
                              key={`upg_${defSpec.kind}`}
                              style={styles.unitRow}
                            >
                              <View style={styles.unitIconBox}>
                                <AtlasIcon
                                  atlas={iconsAtlas}
                                  iconKey={defSpec.iconKey}
                                  size={26}
                                />
                              </View>
                              <View style={styles.soldierInfoCol}>
                                <View style={styles.rivalNameRow}>
                                  <Text style={styles.unitName}>
                                    {defSpec.label}
                                  </Text>
                                  <View style={styles.bountyTag}>
                                    <Text style={styles.bountyTagText}>
                                      Lv {level}/{MAX_UPGRADE_LEVEL}
                                    </Text>
                                  </View>
                                </View>
                                <Text style={styles.unitSub}>
                                  +{bonusPct}% Structure HP & Attack DPS
                                </Text>
                                {isMaxLevel ? (
                                  <Text style={styles.sectionHint}>
                                    Max level reached (+{bonusPct}% HP & DPS)
                                  </Text>
                                ) : (
                                  <Text style={styles.sectionHint}>
                                    Next Lv {level + 1}: {nextFc} FC +{' '}
                                    {nextFood} Fish Stew
                                  </Text>
                                )}
                                {disabledReason !== null && !isMaxLevel && (
                                  <Text style={styles.syncWarnText}>
                                    {disabledReason}
                                  </Text>
                                )}
                              </View>
                              <Pressable
                                accessibilityRole="button"
                                accessibilityLabel={`Upgrade ${defSpec.label}`}
                                disabled={isBtnDisabled}
                                onPress={() => {
                                  handleUpgradeDefense(defSpec.kind);
                                }}
                                style={({ pressed }) => [
                                  styles.upgradeBtn,
                                  isBtnDisabled && styles.btnDisabled,
                                  pressed &&
                                    !isBtnDisabled &&
                                    styles.warBtnPressed,
                                ]}
                              >
                                <Text style={styles.trainBtnText}>
                                  {isThisUpgrading
                                    ? 'Upgrading…'
                                    : isMaxLevel
                                      ? 'MAX'
                                      : 'Upgrade'}
                                </Text>
                              </Pressable>
                            </View>
                          );
                        })}
                      </View>
                    </>
                  ) : (
                  <View style={styles.sectionCard}>
                    <View style={styles.warHeaderRow}>
                      <Text style={styles.sectionTitle}>
                        RIVAL VALLEYS TO SCOUT & RAID
                      </Text>
                      <Pressable
                        disabled={isSyncLoading}
                        onPress={() => {
                          void refreshPlayerRaidDirectory();
                        }}
                        style={[
                          styles.trainBtn,
                          isSyncLoading && styles.btnDisabled,
                        ]}
                      >
                        <Text style={styles.trainBtnText}>
                          {isSyncLoading ? 'Syncing…' : 'Refresh'}
                        </Text>
                      </Pressable>
                    </View>

                    {totalArmy <= 0 && (
                      <Text style={styles.syncWarnText}>
                        Recruit at least 1 soldier in Recruit Army before
                        launching a raid.
                      </Text>
                    )}

                    {isSyncLoading && otherLivePlayerTowns.length === 0 ? (
                      <Text style={styles.sectionHint}>
                        Scanning neighboring valleys…
                      </Text>
                    ) : otherLivePlayerTowns.length === 0 ? (
                      <Text style={styles.sectionHint}>
                        No rival valleys found right now — tap Refresh when
                        connected to scout active towns.
                      </Text>
                    ) : (
                      otherLivePlayerTowns.map((t) => {
                        const blueprint = buildLivePlayerRaidBlueprint({
                          id: t.id,
                          name: t.name,
                          ownerDisplayName: t.ownerDisplayName,
                          treasuryFc: t.treasuryFc,
                          lootableTreasuryFc: t.lootableTreasuryFc,
                          npcCount: t.npcCount,
                          armyUpgrades: effectiveArmyUpgrades,
                        });

                        const canRaidTarget =
                          !t.hasPeaceShield && totalArmy > 0;

                        return (
                          <View key={t.id} style={styles.rivalCard}>
                            <View style={styles.flexOne}>
                              <View style={styles.rivalNameRow}>
                                <AtlasIcon
                                  atlas={iconsAtlas}
                                  iconKey={
                                    t.season === 'WINTER'
                                      ? 'iceCrystal'
                                      : 'wheatSheaf'
                                  }
                                  size={16}
                                />
                                <Text style={styles.unitName}>{t.name}</Text>
                                {t.hasPeaceShield && (
                                  <View style={styles.bountyTag}>
                                    <Text style={styles.bountyTagText}>
                                      12H SHIELD
                                    </Text>
                                  </View>
                                )}
                              </View>
                              <Text style={styles.unitSub}>
                                {sanitizePlayerUsername(
                                  t.ownerDisplayName,
                                  'Valley Leader'
                                )}{' '}
                                · {t.season === 'WINTER' ? 'Winter' : 'Summer'}{' '}
                                · Treasury {t.treasuryFc} FC
                              </Text>
                              <Text style={styles.lootLine}>
                                80% Treasury Raid: ~{blueprint.lootableTreasuryFc} FC ·{' '}
                                {blueprint.totalLootFish} Fish ·{' '}
                                {blueprint.totalLootFirewood} Firewood
                              </Text>
                            </View>

                            <View style={styles.stepperRow}>
                              <Pressable
                                accessibilityRole="button"
                                accessibilityLabel={`Scout ${t.name}`}
                                onPress={() => {
                                  onSwitchVisitedTown?.(t.id);
                                  onClose();
                                }}
                                style={styles.trainBtn}
                              >
                                <Text style={styles.trainBtnText}>Scout</Text>
                              </Pressable>

                              <Pressable
                                accessibilityRole="button"
                                accessibilityLabel={`Raid ${t.name}`}
                                disabled={!canRaidTarget}
                                onPress={() => {
                                  onLaunchRaid(blueprint);
                                }}
                                style={[
                                  styles.raidBtn,
                                  !canRaidTarget && styles.btnDisabled,
                                ]}
                              >
                                <AtlasIcon
                                  atlas={iconsAtlas}
                                  iconKey="raidAxesShield"
                                  size={16}
                                />
                                <Text style={styles.raidBtnText}>
                                  {t.hasPeaceShield ? 'Shielded' : 'Raid'}
                                </Text>
                              </Pressable>
                            </View>
                          </View>
                        );
                      })
                    )}

                    {syncError !== null && (
                      <Text style={styles.syncWarnText}>{syncError}</Text>
                    )}
                  </View>
                )}
              </>
              ))}

            {activeTab === 'INTER_TOWN' && (
              <MarketOrderBoard
                scope="INTER_TOWN"
                activeTownId={activeTownId}
                liveConnected={liveConnected}
                playerCoins={coins}
                pouchEntries={pouchEntries}
                onItemEscrowed={onEscrowListed}
                onCoinsEscrowed={onEscrowCoinsLocked}
                onOrderCancelledRefund={(itemId, qty, refundedCoinsFc) => {
                  onEscrowCancelledRefund?.(itemId, qty, refundedCoinsFc);
                }}
                onOrderFulfilled={onEscrowFulfilled}
              />
            )}
          </ScrollView>
          )}
        </View>
      </View>
  );
});

const styles = StyleSheet.create({
  backdrop: {
    position: 'absolute',
    top: 0,
    right: 0,
    bottom: 0,
    left: 0,
    zIndex: 44,
    backgroundColor: WOOD_THEME.backdrop,
    justifyContent: 'center',
    alignItems: 'center',
    padding: 14,
  },
  sheet: {
    width: '100%',
    maxWidth: 440,
    maxHeight: '88%',
    overflow: 'hidden',
    backgroundColor: WOOD_THEME.sheetBg,
    borderRadius: 24,
    borderWidth: 3,
    borderColor: WOOD_THEME.sheetBorder,
    padding: 15,
    gap: 12,
  },
  sheetFullHeight: {
    height: '86%',
  },
  bodyScroll: {
    flexGrow: 0,
    flexShrink: 1,
  },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 10,
  },
  headerLeft: {
    flex: 1,
    minWidth: 0,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
  },
  headerTitleCol: {
    flex: 1,
    minWidth: 0,
    gap: 1,
  },
  headerTitle: {
    color: WOOD_THEME.inkHeading,
    fontSize: 17,
    fontWeight: '800',
  },
  headerSub: {
    color: WOOD_THEME.inkSecondary,
    fontSize: 11.5,
    fontWeight: '700',
  },
  closeBtn: {
    width: 36,
    height: 36,
    borderRadius: 11,
    backgroundColor: WOOD_THEME.closeBg,
    alignItems: 'center',
    justifyContent: 'center',
    flexShrink: 0,
  },
  closeText: {
    color: '#FFFFFF',
    fontSize: 14,
    fontWeight: '900',
  },
  tabScroll: {
    flexGrow: 0,
    flexShrink: 0,
  },
  tabRow: {
    flexDirection: 'row',
    gap: 6,
    paddingVertical: 1,
    paddingRight: 4,
  },
  tabBtn: {
    minWidth: 50,
    minHeight: 36,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 5,
    paddingHorizontal: 10,
    paddingVertical: 7,
    borderRadius: 11,
    borderCurve: 'continuous',
    backgroundColor: WOOD_THEME.tabInactiveBg,
  },
  taxControlBlock: {
    paddingHorizontal: 12,
    paddingVertical: 10,
    gap: 8,
  },
  taxCompactStepper: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
  },
  taxValueTabular: {
    color: WOOD_THEME.inkHeading,
    fontSize: 15,
    fontWeight: '900',
    fontVariant: ['tabular-nums'],
  },
  pressedScale: {
    transform: [{ scale: 0.96 }],
  },
  tabBtnActive: {
    backgroundColor: WOOD_THEME.tabActiveBg,
    borderWidth: 1.5,
    borderColor: WOOD_THEME.tabActiveBorder,
  },
  tabLabel: {
    color: WOOD_THEME.inkSecondary,
    fontSize: 11.5,
    fontWeight: '700',
  },
  tabLabelActive: {
    color: WOOD_THEME.inkPrimary,
    fontWeight: '800',
  },
  body: {
    gap: 12,
    paddingBottom: 8,
  },
  incumbentCard: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    backgroundColor: WOOD_THEME.cardBg,
    borderRadius: 16,
    borderWidth: 1,
    borderColor: WOOD_THEME.cardBorder,
    padding: 12,
  },
  portraitCircle: {
    width: 60,
    height: 60,
    borderRadius: 30,
    backgroundColor: WOOD_THEME.cardMutedBg,
    borderWidth: 2,
    borderColor: WOOD_THEME.sheetInnerBorder,
    overflow: 'hidden',
    alignItems: 'center',
    justifyContent: 'center',
  },
  flexOne: {
    flex: 1,
    minWidth: 0,
    gap: 2,
  },
  cardTitle: {
    color: WOOD_THEME.inkPrimary,
    fontSize: 15.5,
    fontWeight: '800',
  },
  cardSub: {
    color: WOOD_THEME.inkSecondary,
    fontSize: 12,
    fontWeight: '600',
  },
  metaLine: {
    color: WOOD_THEME.badgeGoldText,
    fontSize: 11.5,
    fontWeight: '800',
    marginTop: 2,
  },
  sectionCard: {
    backgroundColor: WOOD_THEME.cardBg,
    borderRadius: 16,
    padding: 12,
    gap: 8,
    borderWidth: 1,
    borderColor: WOOD_THEME.cardBorder,
  },
  sectionTitle: {
    color: WOOD_THEME.inkHeading,
    fontSize: 11.5,
    fontWeight: '800',
    letterSpacing: 0.5,
  },
  sectionHint: {
    color: WOOD_THEME.inkSecondary,
    fontSize: 11.5,
    lineHeight: 16,
  },
  stepperRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 12,
    marginTop: 2,
  },
  stepBtn: {
    paddingHorizontal: 16,
    paddingVertical: 9,
    borderRadius: 10,
    backgroundColor: WOOD_THEME.ctaWoodSoftBg,
    borderWidth: 1,
    borderColor: WOOD_THEME.cardBorder,
  },
  stepBtnCompact: {
    minHeight: 44,
    minWidth: 44,
    paddingHorizontal: 10,
    paddingVertical: 8,
    borderRadius: 10,
    borderCurve: 'continuous',
    backgroundColor: WOOD_THEME.ctaWoodSoftBg,
    borderWidth: 1,
    borderColor: WOOD_THEME.cardBorder,
    alignItems: 'center',
    justifyContent: 'center',
  },
  stepBtnText: {
    color: WOOD_THEME.inkPrimary,
    fontWeight: '800',
    fontSize: 13,
  },
  taxDisplay: {
    color: WOOD_THEME.inkHeading,
    fontSize: 22,
    fontWeight: '900',
  },
  policyRow: {
    padding: 10,
    borderRadius: 12,
    backgroundColor: WOOD_THEME.cardMutedBg,
    borderWidth: 1.5,
    borderColor: 'transparent',
  },
  policyRowActive: {
    backgroundColor: WOOD_THEME.cardHighlightBg,
    borderColor: WOOD_THEME.sheetInnerBorder,
  },
  policyLabel: {
    color: WOOD_THEME.inkPrimary,
    fontSize: 13,
    fontWeight: '800',
  },
  policyHint: {
    color: WOOD_THEME.inkSecondary,
    fontSize: 11,
    fontWeight: '600',
  },
  progressTrack: {
    height: 10,
    borderRadius: 999,
    backgroundColor: WOOD_THEME.progressTrack,
    overflow: 'hidden',
  },
  progressFill: {
    height: '100%',
    borderRadius: 999,
  },
  primaryBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
    backgroundColor: WOOD_THEME.ctaGoldBg,
    borderWidth: 1,
    borderColor: WOOD_THEME.ctaGoldBorder,
    borderRadius: 12,
    paddingVertical: 11,
    paddingHorizontal: 12,
    marginTop: 4,
  },
  primaryBtnText: {
    color: WOOD_THEME.inkPrimary,
    fontSize: 13,
    fontWeight: '800',
  },
  btnDisabled: {
    opacity: 0.4,
  },
  resultHeadline: {
    color: WOOD_THEME.inkHeading,
    fontSize: 13,
    fontWeight: '800',
  },
  quoteLine: {
    color: WOOD_THEME.inkSecondary,
    fontSize: 11.5,
    fontWeight: '600',
  },
  warHeaderRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    gap: 8,
  },
  warHeaderTitle: {
    flex: 1,
    flexShrink: 1,
  },
  warCoins: {
    color: WOOD_THEME.badgeGoldText,
    fontSize: 12,
    fontWeight: '800',
  },
  unitRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    paddingVertical: 6,
    borderTopWidth: 1,
    borderTopColor: WOOD_THEME.cardBorder,
  },
  unitIconBox: {
    width: 42,
    height: 42,
    borderRadius: 12,
    backgroundColor: WOOD_THEME.cardMutedBg,
    borderWidth: 1,
    borderColor: WOOD_THEME.cardBorder,
    alignItems: 'center',
    justifyContent: 'center',
    overflow: 'hidden',
  },
  unitName: {
    color: WOOD_THEME.inkPrimary,
    fontSize: 13,
    fontWeight: '800',
  },
  unitSub: {
    color: WOOD_THEME.inkSecondary,
    fontSize: 10.5,
    fontWeight: '600',
  },
  trainBtn: {
    backgroundColor: WOOD_THEME.ctaGoldBg,
    borderRadius: 9,
    paddingHorizontal: 9,
    paddingVertical: 6,
  },
  trainBtnText: {
    color: WOOD_THEME.inkPrimary,
    fontSize: 11,
    fontWeight: '800',
  },
  rivalCard: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    backgroundColor: WOOD_THEME.cardMutedBg,
    borderRadius: 14,
    padding: 10,
    borderWidth: 1.5,
    borderColor: WOOD_THEME.cardBorder,
  },
  rivalNameRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    flexWrap: 'wrap',
  },
  bountyTag: {
    backgroundColor: WOOD_THEME.badgeGoldBg,
    borderWidth: 1,
    borderColor: WOOD_THEME.badgeGoldBorder,
    borderRadius: 999,
    paddingHorizontal: 7,
    paddingVertical: 2,
  },
  bountyTagText: {
    color: WOOD_THEME.badgeGoldText,
    fontSize: 9.5,
    fontWeight: '800',
  },
  lootLine: {
    color: WOOD_THEME.inkHeading,
    fontSize: 11,
    fontWeight: '700',
    marginTop: 2,
  },
  raidBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    backgroundColor: WOOD_THEME.ctaDangerBg,
    borderRadius: 11,
    paddingHorizontal: 12,
    paddingVertical: 9,
  },
  raidBtnText: {
    color: '#FFFFFF',
    fontSize: 12.5,
    fontWeight: '800',
  },
  syncWarnText: {
    color: '#B45309',
    fontSize: 11,
    fontWeight: '700',
  },
  escrowQuickRow: {
    flexDirection: 'row',
    gap: 8,
  },
  flexOneBtn: {
    flex: 1,
    alignItems: 'center',
  },
  ordersListWrap: {
    height: 260,
  },
  challengerRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    backgroundColor: WOOD_THEME.cardBg,
    borderRadius: 12,
    borderWidth: 1,
    borderColor: WOOD_THEME.cardBorder,
    padding: 9,
  },
  challengerHeaderRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 6,
  },
  challengerPct: {
    color: WOOD_THEME.inkPrimary,
    fontSize: 12,
    fontWeight: '800',
  },
  buildPickerGrid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 8,
  },
  buildOptionCard: {
    width: '48%',
    backgroundColor: WOOD_THEME.sheetDeepBg,
    borderRadius: 12,
    borderWidth: 1.5,
    borderColor: 'transparent',
    paddingHorizontal: 10,
    paddingVertical: 9,
    gap: 2,
  },
  buildOptionCardActive: {
    backgroundColor: WOOD_THEME.tabActiveBg,
    borderColor: WOOD_THEME.tabActiveBorder,
  },
  buildOptionTitle: {
    color: WOOD_THEME.inkHeading,
    fontSize: 12,
    fontWeight: '900',
  },
  buildOptionMeta: {
    color: WOOD_THEME.inkMuted,
    fontSize: 10,
    fontWeight: '700',
  },
  buildOptionCost: {
    color: WOOD_THEME.inkPrimary,
    fontSize: 11,
    fontWeight: '800',
    marginTop: 2,
  },
  alertBox: {
    backgroundColor: '#FEF2F2',
    borderWidth: 1,
    borderColor: '#FCA5A5',
    borderRadius: 12,
    padding: 10,
    gap: 4,
  },
  alertTitle: {
    color: '#991B1B',
    fontSize: 10,
    fontWeight: '900',
    letterSpacing: 0.6,
  },
  alertBody: {
    color: '#7F1D1D',
    fontSize: 11.5,
    fontWeight: '700',
  },
  alertTip: {
    color: '#991B1B',
    fontSize: 11,
    fontWeight: '600',
  },
  challengerBarTrack: {
    height: 6,
    borderRadius: 999,
    backgroundColor: WOOD_THEME.cardBorder,
    overflow: 'hidden',
    marginTop: 4,
  },
  challengerBarFill: {
    height: '100%',
    borderRadius: 999,
    backgroundColor: '#F59E0B',
  },
  feedComposerRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  feedInput: {
    flex: 1,
    backgroundColor: WOOD_THEME.cardMutedBg,
    borderWidth: 1,
    borderColor: WOOD_THEME.cardBorder,
    borderRadius: 10,
    paddingHorizontal: 10,
    paddingVertical: 7,
    color: WOOD_THEME.inkPrimary,
    fontSize: 12,
    fontWeight: '600',
  },
  feedFullCard: {
    flex: 1,
    minHeight: 360,
  },
  feedFlexListWrap: {
    flex: 1,
    minHeight: 260,
  },
  feedPostCard: {
    backgroundColor: WOOD_THEME.cardMutedBg,
    borderRadius: 12,
    borderWidth: 1,
    borderColor: WOOD_THEME.cardBorder,
    padding: 9,
    marginBottom: 7,
    gap: 4,
  },
  feedPostCardWanted: {
    backgroundColor: '#FFF7ED',
    borderWidth: 1.5,
    borderColor: '#9A3412',
  },
  feedPostMainRow: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: 9,
  },
  feedPortraitFrame: {
    width: 40,
    height: 42,
    borderRadius: 10,
    backgroundColor: WOOD_THEME.cardBg,
    borderWidth: 1,
    borderColor: WOOD_THEME.cardBorder,
    alignItems: 'center',
    justifyContent: 'flex-start',
    overflow: 'hidden',
  },
  feedPortraitFrameWanted: {
    borderWidth: 1.5,
    borderColor: '#991B1B',
  },
  feedWantedStamp: {
    position: 'absolute',
    bottom: 0,
    left: 0,
    right: 0,
    backgroundColor: '#991B1B',
    paddingVertical: 1,
    alignItems: 'center',
  },
  feedWantedStampText: {
    color: '#FEF3C7',
    fontSize: 7.5,
    fontWeight: '900',
    letterSpacing: 0.5,
  },
  feedPostTextCol: {
    flex: 1,
    gap: 4,
  },
  wantedTag: {
    backgroundColor: '#991B1B',
  },
  wantedTagText: {
    color: '#FEF3C7',
  },
  hiringTag: {
    backgroundColor: '#D97706',
  },
  feedPostBody: {
    color: WOOD_THEME.inkPrimary,
    fontSize: 12,
    lineHeight: 16.5,
    fontWeight: '600',
  },
  feedFooterText: {
    color: WOOD_THEME.inkMuted,
    fontSize: 11,
    fontWeight: '700',
    textAlign: 'center',
    paddingVertical: 10,
  },
  headerOutfitThumb: {
    width: 34,
    height: 34,
    borderRadius: 10,
    backgroundColor: '#E8F1FD',
    borderWidth: 1,
    borderColor: WOOD_THEME.cardBorder,
    alignItems: 'center',
    justifyContent: 'center',
    overflow: 'hidden',
  },
  meAvatarBox: {
    width: 72,
    height: 72,
    borderRadius: 16,
    backgroundColor: '#E8F1FD',
    borderWidth: 2,
    borderColor: WOOD_THEME.cardBorder,
    alignItems: 'center',
    justifyContent: 'center',
    overflow: 'hidden',
  },
  meRenameCol: {
    gap: 4,
  },
  meRenameRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
  },
  meRenameInput: {
    flex: 1,
    minHeight: 34,
    backgroundColor: WOOD_THEME.sheetBg,
    borderWidth: 1,
    borderColor: WOOD_THEME.cardBorder,
    borderRadius: 9,
    paddingHorizontal: 10,
    color: WOOD_THEME.inkPrimary,
    fontSize: 13,
    fontWeight: '700',
  },
  meRenamePill: {
    backgroundColor: WOOD_THEME.ctaWoodSoftBg,
    borderRadius: 999,
    paddingHorizontal: 9,
    paddingVertical: 3,
  },
  meRenamePillText: {
    color: WOOD_THEME.inkPrimary,
    fontSize: 11,
    fontWeight: '800',
  },
  meWardrobeRow: {
    gap: 8,
    paddingVertical: 2,
  },
  wardrobeHeaderCol: {
    gap: 2,
  },
  meWorkCtaBtn: {
    minHeight: 44,
    backgroundColor: WOOD_THEME.ctaGoldBg,
    borderWidth: 1.5,
    borderColor: WOOD_THEME.ctaGoldBorder,
    borderRadius: 12,
    paddingHorizontal: 14,
    paddingVertical: 10,
    alignItems: 'center',
    justifyContent: 'center',
  },
  meWorkCtaText: {
    color: WOOD_THEME.inkPrimary,
    fontSize: 13,
    fontWeight: '800',
  },
  meChatPreviewRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 8,
    marginTop: 2,
  },
  meChatPreviewChip: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    maxWidth: '48%',
    backgroundColor: WOOD_THEME.sheetBg,
    borderWidth: 1,
    borderColor: WOOD_THEME.cardBorder,
    borderRadius: 10,
    paddingHorizontal: 8,
    paddingVertical: 6,
  },
  meChatPreviewAvatar: {
    width: 30,
    height: 30,
    borderRadius: 8,
    backgroundColor: WOOD_THEME.cardBg,
    borderWidth: 1,
    borderColor: WOOD_THEME.cardBorder,
    alignItems: 'center',
    justifyContent: 'center',
    overflow: 'hidden',
    flexShrink: 0,
  },
  meChatPreviewName: {
    color: WOOD_THEME.inkHeading,
    fontSize: 11.5,
    fontWeight: '800',
    flexShrink: 1,
  },
  meWardrobeChip: {
    width: 76,
    alignItems: 'center',
    gap: 4,
    paddingVertical: 8,
    paddingHorizontal: 6,
    borderRadius: 12,
    borderCurve: 'continuous',
    backgroundColor: WOOD_THEME.sheetBg,
    borderWidth: 1.5,
    borderColor: WOOD_THEME.cardBorder,
  },
  meWardrobeChipPressed: {
    transform: [{ scale: 0.96 }],
  },
  meWardrobeChipActive: {
    backgroundColor: WOOD_THEME.tabActiveBg,
    borderColor: WOOD_THEME.tabActiveBorder,
  },
  meWardrobeText: {
    color: WOOD_THEME.inkSecondary,
    fontSize: 10.5,
    fontWeight: '700',
  },
  meWardrobeTextActive: {
    color: WOOD_THEME.inkPrimary,
    fontWeight: '900',
  },
  meStatGrid: {
    flexDirection: 'row',
    gap: 8,
  },
  meStatBox: {
    flex: 1,
    backgroundColor: WOOD_THEME.sheetBg,
    borderWidth: 1,
    borderColor: WOOD_THEME.cardBorder,
    borderRadius: 12,
    paddingVertical: 8,
    paddingHorizontal: 8,
    alignItems: 'center',
    gap: 2,
  },
  meStatLabel: {
    color: WOOD_THEME.inkMuted,
    fontSize: 9.5,
    fontWeight: '800',
    letterSpacing: 0.4,
  },
  meStatValue: {
    color: WOOD_THEME.inkHeading,
    fontSize: 14,
    fontWeight: '900',
    fontVariant: ['tabular-nums'],
  },
  meActionRow: {
    flexDirection: 'row',
    gap: 8,
  },
  meSecondaryBtn: {
    flex: 1,
    minHeight: 42,
    backgroundColor: WOOD_THEME.ctaWoodSoftBg,
    borderWidth: 1.5,
    borderColor: WOOD_THEME.cardBorder,
    borderRadius: 12,
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: 10,
  },
  meSecondaryBtnText: {
    color: WOOD_THEME.inkPrimary,
    fontSize: 12.5,
    fontWeight: '800',
  },
  warSegmentBar: {
    flexDirection: 'row',
    gap: 6,
    backgroundColor: WOOD_THEME.tabInactiveBg,
    borderRadius: 12,
    padding: 4,
  },
  warSegmentPill: {
    flex: 1,
    minHeight: 36,
    borderRadius: 9,
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: 8,
  },
  warSegmentPillActive: {
    backgroundColor: WOOD_THEME.tabActiveBg,
    borderWidth: 1.5,
    borderColor: WOOD_THEME.tabActiveBorder,
  },
  warSegmentText: {
    color: WOOD_THEME.inkSecondary,
    fontSize: 11.5,
    fontWeight: '700',
  },
  warSegmentTextActive: {
    color: WOOD_THEME.inkPrimary,
    fontWeight: '900',
  },
  civicHeaderRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 8,
  },
  mayorSpendingSummaryRow: {
    flexDirection: 'row',
    alignItems: 'center',
    flexWrap: 'wrap',
    gap: 8,
  },
  mayorSpendingPillText: {
    color: WOOD_THEME.inkHeading,
    fontSize: 11.5,
    fontWeight: '800',
  },
  mayorSpendingScroll: {
    maxHeight: 240,
  },
  mayorSpendingList: {
    gap: 6,
    paddingRight: 4,
  },
  mayorSpendingRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 10,
    paddingVertical: 5,
    borderBottomWidth: StyleSheet.hairlineWidth,
    borderBottomColor: WOOD_THEME.cardBorder,
  },
  mayorSpendingDesc: {
    flex: 1,
    color: WOOD_THEME.inkSecondary,
    fontSize: 12,
    fontWeight: '600',
  },
  civicTierPill: {
    borderRadius: 999,
    paddingHorizontal: 8,
    paddingVertical: 3,
    borderWidth: StyleSheet.hairlineWidth,
  },
  civicTierPillGood: {
    backgroundColor: WOOD_THEME.cardHighlightBg,
    borderColor: WOOD_THEME.ctaGreenBg,
  },
  civicTierPillWarn: {
    backgroundColor: WOOD_THEME.badgeGoldBg,
    borderColor: WOOD_THEME.badgeGoldBorder,
  },
  civicTierPillDanger: {
    backgroundColor: WOOD_THEME.ctaDangerSoftBg,
    borderColor: WOOD_THEME.ctaDangerBg,
  },
  civicTierPillText: {
    fontSize: 9.5,
    fontWeight: '900',
    letterSpacing: 0.3,
  },
  civicTierTextGood: {
    color: WOOD_THEME.ctaGreenBg,
  },
  civicTierTextWarn: {
    color: WOOD_THEME.badgeGoldText,
  },
  civicTierTextDanger: {
    color: WOOD_THEME.ctaDangerText,
  },
  civicLedgerSurface: {
    backgroundColor: WOOD_THEME.cardMutedBg,
    borderRadius: 8,
    borderCurve: 'continuous',
    borderWidth: StyleSheet.hairlineWidth,
    borderColor: WOOD_THEME.cardBorder,
    overflow: 'hidden',
  },
  civicLedgerRow: {
    flexDirection: 'row',
    alignItems: 'stretch',
  },
  civicLedgerCell: {
    flex: 1,
    minWidth: 0,
    paddingHorizontal: 12,
    paddingVertical: 10,
    gap: 2,
  },
  civicVerticalHairline: {
    width: StyleSheet.hairlineWidth,
    backgroundColor: WOOD_THEME.cardBorder,
  },
  civicHorizontalHairline: {
    height: StyleSheet.hairlineWidth,
    backgroundColor: WOOD_THEME.cardBorder,
  },
  civicCellLabel: {
    color: WOOD_THEME.inkMuted,
    fontSize: 9.5,
    fontWeight: '800',
    letterSpacing: 0.4,
  },
  civicCellValue: {
    color: WOOD_THEME.inkPrimary,
    fontSize: 15,
    fontWeight: '900',
    fontVariant: ['tabular-nums'],
  },
  civicCellMeta: {
    color: WOOD_THEME.inkSecondary,
    fontSize: 10.5,
    fontWeight: '600',
    fontVariant: ['tabular-nums'],
  },
  civicGaugeBlock: {
    gap: 4,
  },
  civicGaugeLabelRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 8,
  },
  civicGaugeLabel: {
    color: WOOD_THEME.inkHeading,
    fontSize: 11,
    fontWeight: '800',
    fontVariant: ['tabular-nums'],
  },
  civicGaugeSub: {
    color: WOOD_THEME.inkMuted,
    fontSize: 10.5,
    fontWeight: '700',
    fontVariant: ['tabular-nums'],
  },
  upgradeGroupLabel: {
    color: WOOD_THEME.inkHeading,
    fontSize: 10.5,
    fontWeight: '900',
    letterSpacing: 0.5,
    marginTop: 6,
  },
  upgradeBtn: {
    backgroundColor: WOOD_THEME.ctaGoldBg,
    borderWidth: 1,
    borderColor: WOOD_THEME.ctaGoldBorder,
    borderRadius: 9,
    minHeight: 36,
    minWidth: 74,
    paddingHorizontal: 10,
    paddingVertical: 7,
    alignItems: 'center',
    justifyContent: 'center',
  },
  upgradeFeedbackBox: {
    borderRadius: 10,
    borderWidth: 1,
    paddingHorizontal: 10,
    paddingVertical: 7,
  },
  upgradeFeedbackOk: {
    backgroundColor: WOOD_THEME.cardHighlightBg,
    borderColor: WOOD_THEME.ctaGreenBg,
  },
  upgradeFeedbackErr: {
    backgroundColor: WOOD_THEME.ctaDangerSoftBg,
    borderColor: WOOD_THEME.ctaDangerBg,
  },
  upgradeFeedbackText: {
    fontSize: 11.5,
    fontWeight: '700',
  },
  upgradeFeedbackTextOk: {
    color: WOOD_THEME.ctaGreenBg,
  },
  upgradeFeedbackTextErr: {
    color: WOOD_THEME.ctaDangerText,
  },
  civicFillGood: {
    backgroundColor: WOOD_THEME.progressGood,
  },
  civicFillWarn: {
    backgroundColor: WOOD_THEME.progressWarn,
  },
  civicFillDanger: {
    backgroundColor: WOOD_THEME.ctaDangerBg,
  },
  meWardrobeChipLocked: {
    opacity: 0.78,
  },
  meWardrobePortraitWrap: {
    width: 42,
    height: 42,
    borderRadius: 10,
    borderCurve: 'continuous',
    overflow: 'hidden',
    alignItems: 'center',
    justifyContent: 'center',
  },
  meWardrobeLockOverlay: {
    position: 'absolute',
    inset: 0,
    backgroundColor: WOOD_THEME.backdrop,
    alignItems: 'center',
    justifyContent: 'center',
  },
  meWardrobeTierOwned: {
    color: WOOD_THEME.ctaGreenBg,
    fontSize: 9,
    fontWeight: '800',
  },
  meWardrobeTierLocked: {
    color: WOOD_THEME.inkMuted,
    fontSize: 9,
    fontWeight: '700',
  },
  wardrobeNoticeBox: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    backgroundColor: WOOD_THEME.badgeGoldBg,
    borderWidth: 1,
    borderColor: WOOD_THEME.badgeGoldBorder,
    borderRadius: 10,
    borderCurve: 'continuous',
    paddingHorizontal: 10,
    paddingVertical: 6,
  },
  wardrobeNoticeText: {
    flex: 1,
    color: WOOD_THEME.badgeGoldText,
    fontSize: 11,
    fontWeight: '700',
  },
  warCommandTopRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 8,
  },
  warResourcePillRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 8,
  },
  warResourcePill: {
    backgroundColor: WOOD_THEME.cardMutedBg,
    borderWidth: 1,
    borderColor: WOOD_THEME.cardBorder,
    borderRadius: 999,
    borderCurve: 'continuous',
    paddingHorizontal: 10,
    paddingVertical: 4,
  },
  warResourcePillText: {
    color: WOOD_THEME.badgeGoldText,
    fontSize: 11,
    fontWeight: '800',
    fontVariant: ['tabular-nums'],
  },
  warOwnedPill: {
    backgroundColor: WOOD_THEME.badgeIceBg,
    borderWidth: 1,
    borderColor: WOOD_THEME.badgeIceBorder,
    borderRadius: 999,
    borderCurve: 'continuous',
    paddingHorizontal: 8,
    paddingVertical: 2,
  },
  warOwnedPillText: {
    color: WOOD_THEME.badgeIceText,
    fontSize: 9.5,
    fontWeight: '800',
    fontVariant: ['tabular-nums'],
  },
  rosterGrid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 8,
  },
  rosterTile: {
    width: '23%',
    minWidth: 74,
    backgroundColor: WOOD_THEME.sheetBg,
    borderWidth: 1,
    borderColor: WOOD_THEME.cardBorder,
    borderRadius: 12,
    borderCurve: 'continuous',
    paddingVertical: 7,
    paddingHorizontal: 6,
    alignItems: 'center',
    gap: 3,
  },
  rosterTileElite: {
    backgroundColor: WOOD_THEME.cardHighlightBg,
    borderColor: WOOD_THEME.badgeGoldBorder,
  },
  rosterPortraitWrap: {
    width: 40,
    height: 40,
    borderRadius: 10,
    borderCurve: 'continuous',
    borderWidth: 1,
    borderColor: WOOD_THEME.imageOutline,
    backgroundColor: WOOD_THEME.cardBg,
    alignItems: 'center',
    justifyContent: 'center',
    overflow: 'hidden',
  },
  rosterTileName: {
    color: WOOD_THEME.inkHeading,
    fontSize: 10,
    fontWeight: '800',
  },
  rosterTileMetaRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
  },
  rosterTileCount: {
    color: WOOD_THEME.inkPrimary,
    fontSize: 10.5,
    fontWeight: '900',
    fontVariant: ['tabular-nums'],
  },
  rosterTileLv: {
    color: WOOD_THEME.badgeGoldText,
    fontSize: 9.5,
    fontWeight: '800',
    fontVariant: ['tabular-nums'],
  },
  soldierCardsStack: {
    gap: 10,
  },
  soldierCard: {
    backgroundColor: WOOD_THEME.cardBg,
    borderRadius: 18,
    borderCurve: 'continuous',
    borderWidth: 1.5,
    borderColor: WOOD_THEME.cardBorder,
    padding: 12,
    gap: 10,
  },
  soldierTopRow: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: 10,
  },
  soldierMedallion: {
    width: 60,
    height: 60,
    borderRadius: 14,
    borderCurve: 'continuous',
    borderWidth: 1,
    borderColor: WOOD_THEME.imageOutline,
    backgroundColor: WOOD_THEME.cardMutedBg,
    alignItems: 'center',
    justifyContent: 'center',
    overflow: 'hidden',
    flexShrink: 0,
  },
  soldierMedallionGold: {
    borderWidth: 2,
    borderColor: WOOD_THEME.badgeGoldBorder,
    backgroundColor: WOOD_THEME.cardHighlightBg,
  },
  soldierInfoCol: {
    flex: 1,
    minWidth: 0,
    gap: 4,
  },
  soldierHeaderRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    alignItems: 'center',
    gap: 6,
  },
  soldierName: {
    color: WOOD_THEME.inkPrimary,
    fontSize: 13.5,
    fontWeight: '900',
  },
  soldierRoleText: {
    color: WOOD_THEME.inkSecondary,
    fontSize: 11,
    fontWeight: '600',
  },
  soldierTierText: {
    color: WOOD_THEME.badgeGoldText,
    fontSize: 10.5,
    fontWeight: '800',
  },
  soldierStatsRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 6,
    marginTop: 2,
  },
  soldierStatPill: {
    backgroundColor: WOOD_THEME.sheetBg,
    borderWidth: 1,
    borderColor: WOOD_THEME.cardBorder,
    borderRadius: 8,
    borderCurve: 'continuous',
    paddingHorizontal: 7,
    paddingVertical: 3,
  },
  soldierStatText: {
    color: WOOD_THEME.inkHeading,
    fontSize: 10.5,
    fontWeight: '800',
    fontVariant: ['tabular-nums'],
  },
  soldierActionRow: {
    flexDirection: 'row',
    gap: 8,
  },
  soldierRecruitBtn: {
    flex: 1,
    minHeight: 44,
    backgroundColor: WOOD_THEME.ctaGoldBg,
    borderWidth: 1.5,
    borderColor: WOOD_THEME.ctaGoldBorder,
    borderRadius: 12,
    borderCurve: 'continuous',
    paddingHorizontal: 10,
    paddingVertical: 6,
    alignItems: 'center',
    justifyContent: 'center',
    gap: 1,
  },
  soldierUpgradeBtn: {
    flex: 1,
    minHeight: 44,
    backgroundColor: WOOD_THEME.ctaWoodBg,
    borderWidth: 1.5,
    borderColor: WOOD_THEME.sheetBorder,
    borderRadius: 12,
    borderCurve: 'continuous',
    paddingHorizontal: 10,
    paddingVertical: 6,
    alignItems: 'center',
    justifyContent: 'center',
    gap: 1,
  },
  soldierUpgradeBtnMax: {
    backgroundColor: WOOD_THEME.badgeGoldBg,
    borderColor: WOOD_THEME.badgeGoldBorder,
  },
  soldierActionTitle: {
    color: WOOD_THEME.inkPrimary,
    fontSize: 11.5,
    fontWeight: '900',
  },
  soldierUpgradeTitleOnDark: {
    color: WOOD_THEME.inkOnDark,
  },
  soldierActionSub: {
    color: WOOD_THEME.inkHeading,
    fontSize: 10,
    fontWeight: '700',
    fontVariant: ['tabular-nums'],
  },
  soldierUpgradeSub: {
    color: WOOD_THEME.badgeGoldBg,
    fontSize: 10,
    fontWeight: '700',
    fontVariant: ['tabular-nums'],
  },
  warBtnPressed: {
    transform: [{ scale: 0.96 }],
  },
});
