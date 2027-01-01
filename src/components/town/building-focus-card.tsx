import { Image } from 'expo-image';
import { SymbolView } from 'expo-symbols';
import { memo, useEffect, useMemo, useState } from 'react';
import {
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  View,
} from 'react-native';

import { AtlasIconSprite } from '@/components/town/atlas-sprite';
import {
  type BuilderBuildingKind,
  BuilderCatalogSection,
} from '@/components/town/builder-catalog-section';
import { MarketOrderBoard } from '@/components/town/market-order-board';
import { MarketplaceAggregatorBoard } from '@/components/town/marketplace-aggregator-board';
import { WOOD_THEME } from '@/components/town/wood-theme';
import {
  BANK_SAVINGS_INTEREST_PCT,
  buildBuildingShopListings,
  loadCottageRental,
  MAX_COTTAGE_RENT_FC,
  MIN_COTTAGE_RENT_FC,
  resolveBuildingDetails,
  updateCottageRental,
} from '@/game/building-catalog';
import {
  BUSINESS_PRODUCTION_SPECS,
  describeWorkerLiveTask,
  loadBusinessLedger,
  PAYDAY_CYCLE_LABEL,
  sackBusinessWorker,
  updateBusinessWageMarkup,
} from '@/game/business-payroll';
import { loadPlayerCreditReport } from '@/game/credit-bank';
import { getPouchQty, type PouchEntry } from '@/game/economy-engine';
import {
  computeTownLaborMarket,
  getPrimaryRoleForBuilding,
} from '@/game/labor-market';
import { type GameIconKey } from '@/game/icon-atlas';
import {
  TOWN_ATLAS_FRAMES,
  TOWN_ATLAS_HEIGHT,
  TOWN_ATLAS_WIDTH,
  TOWN_SUMMER_ATLAS_FRAMES,
  TOWN_SUMMER_ATLAS_HEIGHT,
  TOWN_SUMMER_ATLAS_WIDTH,
} from '@/game/town-atlas';
import type { TownGovernanceState } from '@/game/town-governance';
import type { TownVillagerProfile } from '@/game/town-villagers';
import { computeCottageRentalDisplaySummary } from '@/game/npc-ui-mappers';
import type { Season } from '@/game/types';
import {
  getBuildingConstructionProgress,
  type StoredValleyBuilding,
  type TownBuildingSpriteKey,
} from '@/game/valley-zones';
import {
  clientIconToBackendItem,
  type MarketOrderSide,
  type TownMunicipalFinancePayload,
  type ServerBusinessLedgerPayload,
  type ServerNpcCottageLeasePayload,
  type TownCrimeReportPayload,
  type TownSocialSnapshotPayload,
} from '@/lib/anvil-live-sync';
import type { ClientShopSupplyState } from '@/lib/sync/shop-supply-sync';
import {
  BUILDING_MAX_LEVEL,
  clampBuildingLevel,
  computeUpgradeProgressRatio,
  evaluateBuildingUpgradeEligibility,
  formatUpgradeRemainingLabel,
  getBuildingTierSpec,
  getNextBuildingUpgradeSpec,
  isBuildingActivelyUpgrading,
} from '@/lib/sync/building-upgrade-sync';
import {
  VILLAGER_ATLAS_HEIGHT,
  VILLAGER_ATLAS_WIDTH,
  VILLAGER_CELL_SIZE,
  VILLAGER_ROLE_LABEL,
  VILLAGER_ROLE_ROW,
  type VillagerRoleKey,
} from '@/game/villager-atlas';

const WINTER_TOWN_ATLAS_SOURCE = require('@/assets/game_asset/compiled/town-atlas.webp');
const SUMMER_TOWN_ATLAS_SOURCE = require('@/assets/game_asset/compiled/town-atlas-summer.webp');
const VILLAGERS_ATLAS_SOURCE = require('@/assets/villager-asset/compiled/villagers-atlas.webp');

const ALTAR_THUMB_SOURCES = {
  WINTER: {
    altarFrost: require('@/assets/altars/compiled/altar-frost.webp'),
    altarHearth: require('@/assets/altars/compiled/altar-hearth.webp'),
    altarPine: require('@/assets/altars/compiled/altar-pine.webp'),
  },
  SUMMER: {
    altarFrost: require('@/assets/altars/compiled/altar-frost-summer.webp'),
    altarHearth: require('@/assets/altars/compiled/altar-hearth-summer.webp'),
    altarPine: require('@/assets/altars/compiled/altar-pine-summer.webp'),
  },
} as const;

export interface HeistTargetContext {
  readonly buildingId: string;
  readonly title: string;
  readonly spriteKey: TownBuildingSpriteKey;
}

interface BuildingFocusCardProps {
  readonly building: StoredValleyBuilding;
  readonly allBuildings: readonly StoredValleyBuilding[];
  readonly villagers: readonly TownVillagerProfile[];
  readonly season: Season;
  readonly governance: TownGovernanceState;
  readonly playerName?: string;
  readonly playerCoins: number;
  readonly treasuryCoins?: number;
  readonly pouchEntries?: readonly PouchEntry[];
  readonly playerOccupation?: VillagerRoleKey;
  readonly creditSyncVersion: number;
  readonly socialSnapshot?: TownSocialSnapshotPayload | null;
  readonly crimeReport?: TownCrimeReportPayload | null;
  readonly serverBusiness?: ServerBusinessLedgerPayload | null;
  readonly serverCottageLease?: ServerNpcCottageLeasePayload | null;
  readonly readOnlyScoutMode?: boolean;
  readonly isPlayerMayor?: boolean;
  readonly activeVisitors?: number;
  readonly onUpgradeBuilding?: (buildingId: string) => void;
  readonly onRushBuildingUpgrade?: (buildingId: string) => void;
  readonly onFireWorker?: (buildingId: string, npcId: string) => void;
  readonly onClaimServerProfit?: (buildingId: string) => void;
  readonly onBuildPersonalBusiness?: (buildingKind: BuilderBuildingKind) => void;
  readonly onSelectResident: (villagerIndex: number) => void;
  readonly onSwitchPlayerOccupation?: (
    role: VillagerRoleKey,
    buildingTitle: string,
    building: StoredValleyBuilding
  ) => void;
  readonly onWorkOccupationShift?: (
    role: VillagerRoleKey,
    buildingTitle: string,
    building: StoredValleyBuilding
  ) => void;
  readonly onCollectCottageRent?: (
    buildingId: string,
    rentFc: number,
    tenantCount: number,
    buildingTitle: string
  ) => void;
  readonly onRestockBusiness?: (
    itemId: GameIconKey,
    qty: number,
    payoutFc: number,
    buildingTitle: string
  ) => void;
  readonly onClaimBusinessProfit?: (
    claimedFc: number,
    buildingTitle: string
  ) => void;
  readonly onSackWorker?: (
    villagerId: string,
    villagerName: string,
    buildingTitle: string
  ) => void;
  readonly onBuyShopItem: (
    itemId: GameIconKey,
    itemName: string,
    unitPriceFc: number,
    shopTitle: string
  ) => void;
  readonly onQuickBankDeposit: (amountFc: number) => void;
  readonly onQuickBankBorrow: (amountFc: number) => void;
  readonly onOpenFullBank: () => void;
  readonly onOpenTownHall: () => void;
  readonly onOpenMiningExpeditions?: () => void;
  readonly onOpenOutlawHideout?: (target?: HeistTargetContext) => void;
  readonly onOpenHospital?: () => void;
  readonly onOpenGreenhousePlots?: () => void;
  readonly onOpenLivestockRanch?: () => void;
  readonly onOpenWindmillGrinder?: () => void;
  readonly activeTownId?: string;
  readonly liveConnected?: boolean;
  readonly onMarketItemEscrowed?: (itemId: GameIconKey, qty: number) => void;
  readonly onMarketCoinsEscrowed?: (totalCoinsFc: number) => void;
  readonly onMarketOrderCancelled?: (
    itemId: GameIconKey,
    qty: number,
    refundedCoinsFc: number
  ) => void;
  readonly onMarketOrderFulfilled?: (input: {
    readonly side: MarketOrderSide;
    readonly itemId: GameIconKey;
    readonly qty: number;
    readonly coinsDeltaFc: number;
  }) => void;
  readonly onOpenInterTownTrade?: () => void;
  readonly shopSupply?: ClientShopSupplyState | null;
  readonly shelfPricesFc?: Readonly<Record<string, number>>;
  readonly onDepositShopInput?: (itemId: GameIconKey, qty: number) => void;
  readonly onToggleShopAutoBuy?: (enabled: boolean) => void;
  readonly onBuyShelfItem?: (itemId: GameIconKey, itemName: string) => void;
  readonly onAggregatedPurchaseCompleted?: (input: {
    readonly iconKey: GameIconKey;
    readonly displayName: string;
    readonly qty: number;
    readonly totalCostFc: number;
    readonly nextLiquidCoinsFc?: number;
    readonly nextTreasuryFc?: number;
    readonly paidFromTreasury?: boolean;
    readonly municipalFinance?: TownMunicipalFinancePayload | null;
  }) => void;
  readonly onClose: () => void;
}

type BuildingCardTab = 'OVERVIEW' | 'SHOP' | 'INTRA_MARKET';

function ShopItemSprite({ iconKey }: { readonly iconKey: GameIconKey }) {
  return (
    <View style={[styles.spriteBox, { width: 30, height: 30 }]}>
      <AtlasIconSprite iconKey={iconKey} size={30} />
    </View>
  );
}

function BuildingSpriteThumb({
  spriteKey,
  season,
}: {
  readonly spriteKey: TownBuildingSpriteKey;
  readonly season: Season;
}) {
  const isSummer = season === 'SUMMER';
  const boxSize = 54;

  if (
    spriteKey === 'altarFrost' ||
    spriteKey === 'altarHearth' ||
    spriteKey === 'altarPine'
  ) {
    const altarSource = isSummer
      ? ALTAR_THUMB_SOURCES.SUMMER[spriteKey]
      : ALTAR_THUMB_SOURCES.WINTER[spriteKey];

    return (
      <View style={styles.buildingThumbFrame}>
        <Image
          source={altarSource}
          cachePolicy="memory-disk"
          contentFit="contain"
          style={{ width: boxSize, height: boxSize }}
        />
      </View>
    );
  }

  const frame = isSummer
    ? TOWN_SUMMER_ATLAS_FRAMES[spriteKey]
    : TOWN_ATLAS_FRAMES[spriteKey];

  const atlasW = isSummer ? TOWN_SUMMER_ATLAS_WIDTH : TOWN_ATLAS_WIDTH;
  const atlasH = isSummer ? TOWN_SUMMER_ATLAS_HEIGHT : TOWN_ATLAS_HEIGHT;
  const scale = Math.min(boxSize / frame.width, boxSize / frame.height);
  const drawW = frame.width * scale;
  const drawH = frame.height * scale;
  const offsetX = (boxSize - drawW) / 2;
  const offsetY = (boxSize - drawH) / 2;

  return (
    <View style={styles.buildingThumbFrame}>
      <View
        style={{
          width: drawW,
          height: drawH,
          marginLeft: offsetX,
          marginTop: offsetY,
          overflow: 'hidden',
        }}
      >
        <Image
          source={isSummer ? SUMMER_TOWN_ATLAS_SOURCE : WINTER_TOWN_ATLAS_SOURCE}
          cachePolicy="memory"
          contentFit="fill"
          style={{
            position: 'absolute',
            width: atlasW * scale,
            height: atlasH * scale,
            left: -frame.x * scale,
            top: -frame.y * scale,
          }}
        />
      </View>
    </View>
  );
}

function VillagerAvatarThumb({
  roleRow,
  size = 34,
}: {
  readonly roleRow: number;
  readonly size?: number;
}) {
  const scale = size / VILLAGER_CELL_SIZE;

  return (
    <View
      style={[
        styles.avatarCircle,
        { width: size, height: size, borderRadius: size / 2 },
      ]}
    >
      <Image
        source={VILLAGERS_ATLAS_SOURCE}
        cachePolicy="memory"
        contentFit="fill"
        style={{
          position: 'absolute',
          width: VILLAGER_ATLAS_WIDTH * scale,
          height: VILLAGER_ATLAS_HEIGHT * scale,
          left: 0,
          top: -roleRow * VILLAGER_CELL_SIZE * scale,
        }}
      />
    </View>
  );
}

/**
 * Lightweight wooden-parchment building modal matching ValleyBankModal:
 * - Zero nested Skia canvases (instant open, 0 GPU overhead)
 * - Shows ownership, rent/lease terms, and tappable residents/operators
 * - Bank buildings expose direct Deposit (6% interest) & Borrow Loan actions
 * - Bakeries, Markets & Workshops expose their full live item catalog
 */
export const BuildingFocusCard = memo(function BuildingFocusCard({
  building,
  allBuildings,
  villagers,
  season,
  governance,
  playerName,
  playerCoins,
  treasuryCoins,
  pouchEntries = [],
  playerOccupation = 'citizen',
  creditSyncVersion,
  socialSnapshot,
  crimeReport = null,
  serverBusiness,
  serverCottageLease = null,
  readOnlyScoutMode = false,
  isPlayerMayor = true,
  activeVisitors = 0,
  onUpgradeBuilding,
  onRushBuildingUpgrade,
  onFireWorker,
  onBuildPersonalBusiness,
  onSelectResident,
  onSwitchPlayerOccupation,
  onWorkOccupationShift,
  onRestockBusiness,
  onSackWorker,
  onBuyShopItem,
  onQuickBankDeposit,
  onQuickBankBorrow,
  onOpenFullBank,
  onOpenTownHall,
  onOpenMiningExpeditions,
  onOpenOutlawHideout,
  onOpenHospital,
  onOpenGreenhousePlots,
  onOpenLivestockRanch,
  onOpenWindmillGrinder,
  activeTownId = 'town_1',
  liveConnected = false,
  onMarketItemEscrowed,
  onMarketCoinsEscrowed,
  onMarketOrderCancelled,
  onMarketOrderFulfilled,
  onOpenInterTownTrade,
  shopSupply = null,
  shelfPricesFc,
  onDepositShopInput,
  onToggleShopAutoBuy,
  onBuyShelfItem,
  onAggregatedPurchaseCompleted,
  onClose,
}: BuildingFocusCardProps) {
  const [openedAtMs] = useState<number>(() => Date.now());

  const resolvedPlayerName =
    playerName !== undefined && playerName.trim().length > 0
      ? playerName.trim()
      : 'Yeti';

  const cleanSittingMayorName =
    governance.officeHolder === 'PLAYER'
      ? resolvedPlayerName
      : governance.officeHolderName.replace(/^Mayor\s+/i, '').trim() ||
        'Town Mayor';

  const currentMayorOwnerLabel =
    governance.officeHolder === 'PLAYER'
      ? `Mayor ${resolvedPlayerName} (You · Current Mayor)`
      : `Mayor ${cleanSittingMayorName} (Current Mayor)`;

  const sittingNpcMayorVillager =
    governance.officeHolder === 'PLAYER'
      ? null
      : (villagers.find(
          (v) =>
            v.role === 'mayor' ||
            v.name.toLowerCase() === cleanSittingMayorName.toLowerCase()
        ) ?? null);

  const details = useMemo(
    () =>
      resolveBuildingDetails(
        building,
        allBuildings,
        villagers,
        cleanSittingMayorName
      ),
    [building, allBuildings, villagers, cleanSittingMayorName]
  );

  const [bizLedger, setBizLedger] = useState(() =>
    loadBusinessLedger(building)
  );

  const isCottage = building.spriteKey === 'cottage';

  const [cottageRental, setCottageRental] = useState(() =>
    loadCottageRental(building.id, details.meta.dailyRentFc)
  );

  const cottageConstruction = isCottage
    ? socialSnapshot?.constructions.find((c) => c.id === building.id)
    : undefined;

  const isForeclosedCottage =
    isCottage &&
    (serverCottageLease?.landlordNpcId === 'TOWN_HALL' ||
      cottageConstruction?.ownerNpcId === 'TOWN_HALL');

  const isPlayerOwnedCottage =
    isCottage && !isForeclosedCottage && cottageRental.playerOwned;

  const prodSpec = BUSINESS_PRODUCTION_SPECS[building.spriteKey];

  const isPlayerOwnedBusiness =
    !isCottage &&
    (serverBusiness !== null && serverBusiness !== undefined
      ? serverBusiness.ownerType === 'PLAYER'
      : bizLedger.playerOwned || building.id.startsWith('player_biz_'));

  const activeOccupants = useMemo(
    () =>
      isPlayerOwnedBusiness
        ? details.occupants.filter(
            (entry) => !bizLedger.firedNpcIds.includes(entry.villager.id)
          )
        : details.occupants,
    [details.occupants, bizLedger.firedNpcIds, isPlayerOwnedBusiness]
  );

  const isPoliceStation = building.spriteKey === 'policeStation';

  const villagerIndexByKey = useMemo(() => {
    const indexMap = new Map<string, number>();

    if (!isPoliceStation) {
      return indexMap;
    }

    for (let i = 0; i < villagers.length; i += 1) {
      const v = villagers[i];

      indexMap.set(v.id, i);
      indexMap.set(v.name.toLowerCase(), i);
    }

    return indexMap;
  }, [isPoliceStation, villagers]);

  const resolvedCrimeReport = useMemo(() => {
    if (!isPoliceStation) {
      return null;
    }

    if (crimeReport !== null) {
      return crimeReport;
    }

    const localOfficers: {
      readonly npcId: string;
      readonly name: string;
      readonly coins: number;
      readonly currentAction: string;
      readonly isIndoors: boolean;
      readonly speech: string | null;
    }[] = [];

    const localCriminals: {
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
    }[] = [];

    for (let i = 0; i < villagers.length; i += 1) {
      const v = villagers[i];

      if (v.role === 'police') {
        localOfficers.push({
          npcId: v.id,
          name: v.name,
          coins: v.coins,
          currentAction: 'PATROL_TOWN',
          isIndoors: false,
          speech: null,
        });
      } else if (v.role === 'criminal') {
        localCriminals.push({
          npcId: v.id,
          name: v.name,
          coins: v.coins,
          offensesCount: 0,
          arrestsCount: 0,
          totalStolenFc: 0,
          currentAction: 'PROWL_ALLEY',
          speech: null,
          status: 'AT_LARGE',
        });
      }
    }

    const pop = villagers.length;
    const targetPolice = Math.max(2, Math.floor(pop / 8));
    const activePolice = localOfficers.length;
    const activeCriminals = localCriminals.length;

    let ratePct = 0;

    if (activeCriminals > 0) {
      const pressure = activeCriminals * 14;
      const relief = Math.min(pressure, activePolice * 5);
      const deficitPenalty = Math.max(0, targetPolice - activePolice) * 6;

      ratePct = Math.max(
        4,
        Math.min(100, Math.round(pressure - relief + deficitPenalty))
      );
    }

    const safetyStatus: 'SAFE' | 'WATCH' | 'HIGH_ALERT' =
      ratePct <= 15 ? 'SAFE' : ratePct <= 40 ? 'WATCH' : 'HIGH_ALERT';

    return {
      townId: 'local',
      population: pop,
      activePoliceCount: activePolice,
      targetPoliceCount: targetPolice,
      policePerCitizens: 8,
      activeCriminalCount: activeCriminals,
      crimeRatePct: ratePct,
      safetyStatus,
      totalCrimes: 0,
      totalArrests: 0,
      arrestRatePct: 100,
      officers: localOfficers,
      wantedCriminals: localCriminals,
      prisonInmates: [],
      recentIncidents: [],
    };
  }, [isPoliceStation, crimeReport, villagers]);

  const canManageServerBiz =
    !readOnlyScoutMode &&
    serverBusiness !== null &&
    serverBusiness !== undefined &&
    serverBusiness.ownerType === 'PLAYER';

  const canManageAsEmployer = !readOnlyScoutMode && isPlayerOwnedBusiness;

  const shopListings = useMemo(
    () =>
      buildBuildingShopListings(
        building.spriteKey,
        season,
        governance.winterPolicy,
        governance.townTreasuryFc
      ),
    [
      building.spriteKey,
      season,
      governance.winterPolicy,
      governance.townTreasuryFc,
    ]
  );

  const buildingRole = getPrimaryRoleForBuilding(building.spriteKey);

  const laborMarket = useMemo(
    () => computeTownLaborMarket(allBuildings, villagers, playerOccupation),
    [allBuildings, villagers, playerOccupation]
  );

  const thisBuildingJobSlot = useMemo(
    () =>
      laborMarket.buildingSlots.find((s) => s.buildingId === building.id) ??
      null,
    [laborMarket.buildingSlots, building.id]
  );

  const canSwitchJobHere =
    !readOnlyScoutMode &&
    buildingRole !== null &&
    buildingRole !== 'citizen' &&
    onSwitchPlayerOccupation !== undefined &&
    playerOccupation !== buildingRole;

  const hasShop = shopListings.length > 0;
  const isTradePost = building.spriteKey === 'tradePost';
  const isBank = building.spriteKey === 'bank';
  const isTownHall = building.spriteKey === 'townHall';

  const isStore =
    details.meta.category === 'SHOP' || details.meta.category === 'WORKSHOP';

  const [activeTab, setActiveTab] = useState<BuildingCardTab>(
    building.spriteKey === 'bakery' || building.spriteKey === 'tradePost'
      ? 'SHOP'
      : 'OVERVIEW'
  );

  const creditReport = useMemo(() => {
    void creditSyncVersion;

    return loadPlayerCreditReport(playerCoins);
  }, [playerCoins, creditSyncVersion]);

  const quickDepositAmt = Math.min(50, Math.max(10, playerCoins));
  const canDeposit = playerCoins >= 10;

  const isTownOwnedAsset =
    serverBusiness?.ownerType === 'TOWN' ||
    building.id.startsWith('town_bld_') ||
    (!isPlayerOwnedBusiness &&
      !isPlayerOwnedCottage &&
      serverBusiness?.ownerType !== 'NPC' &&
      !building.id.startsWith('npc_bld_') &&
      !building.id.startsWith('player_biz_'));

  const quickBorrowAmt = Math.min(100, creditReport.availableCreditFc);
  const canBorrow = quickBorrowAmt >= 10;

  const isUpgradableBuildingKind =
    !isCottage &&
    building.spriteKey !== 'townHall' &&
    building.spriteKey !== 'altarFrost' &&
    building.spriteKey !== 'altarHearth' &&
    building.spriteKey !== 'altarPine' &&
    building.spriteKey !== 'guardWatchtower' &&
    building.spriteKey !== 'snowballCatapult' &&
    building.spriteKey !== 'iceTrap';

  const canUpgradeThisBuilding =
    !readOnlyScoutMode &&
    isUpgradableBuildingKind &&
    (serverBusiness !== null && serverBusiness !== undefined
      ? serverBusiness.ownerType === 'PLAYER' ||
        (serverBusiness.ownerType === 'TOWN' && isPlayerMayor)
      : isPlayerOwnedBusiness || (isTownOwnedAsset && isPlayerMayor));

  const upgradeTargetBuildingId = serverBusiness?.buildingId ?? building.id;

  const currentBuildingLevel = clampBuildingLevel(
    serverBusiness?.level ?? building.level,
  );

  const pendingUpgradeLevel =
    serverBusiness?.pendingUpgradeLevel ?? building.pendingUpgradeLevel ?? null;

  const upgradeStartedAtMs = serverBusiness?.upgradeStartedAtMs ?? null;

  const upgradeCompleteAtMs =
    serverBusiness?.upgradeCompleteAtMs ?? building.upgradeCompleteAtMs ?? null;

  const [upgradeClockMs, setUpgradeClockMs] = useState<number>(() =>
    Date.now(),
  );

  const isUpgradingNow = isBuildingActivelyUpgrading(
    pendingUpgradeLevel,
    upgradeCompleteAtMs,
    upgradeClockMs,
  );

  useEffect(() => {
    if (!isUpgradingNow) {
      return;
    }

    const timer = setInterval(() => {
      setUpgradeClockMs(Date.now());
    }, 1000);

    return () => {
      clearInterval(timer);
    };
  }, [isUpgradingNow, upgradeCompleteAtMs]);

  if (readOnlyScoutMode) {
    const hasServerBiz =
      serverBusiness !== undefined && serverBusiness !== null;

    const ownerLabel = isTownOwnedAsset
      ? currentMayorOwnerLabel
      : hasServerBiz
        ? `${serverBusiness.ownerName} (${serverBusiness.ownerType})`
        : details.ownerDisplay;

    const workerCount = hasServerBiz
      ? serverBusiness.workerNpcIds.length
      : details.occupants.length;

    return (
      <View style={styles.backdrop}>
        <View style={styles.sheet}>
          <View style={styles.header}>
            <BuildingSpriteThumb
              spriteKey={building.spriteKey}
              season={season}
            />
            <View style={styles.headerTitleCol}>
              <Text style={styles.eyebrow}>
                SCOUT INTEL · {details.meta.categoryLabel.toUpperCase()}
              </Text>
              <Text style={styles.title} numberOfLines={1}>
                {details.title}
              </Text>
              <Text style={styles.taglineText} numberOfLines={2}>
                {details.meta.tagline}
              </Text>
            </View>

            <Pressable
              accessibilityRole="button"
              accessibilityLabel="Close scout intel"
              onPress={onClose}
              style={styles.closeBtn}
            >
              <Text style={styles.closeBtnText}>✕</Text>
            </Pressable>
          </View>

          <View style={styles.infoCard}>
            <View style={styles.metaRow}>
              <Text style={styles.metaLabel}>OWNER / HOLDER</Text>
              <Text style={styles.metaValue} numberOfLines={1}>
                {ownerLabel}
              </Text>
            </View>
            <View style={styles.metaDivider} />
            <View style={styles.metaRow}>
              <Text style={styles.metaLabel}>ASSIGNED CITIZENS</Text>
              <Text style={styles.metaValue}>{workerCount}</Text>
            </View>
            <View style={styles.metaDivider} />
            <View style={styles.metaRow}>
              <Text style={styles.metaLabel}>STATUS</Text>
              <Text style={styles.metaValue} numberOfLines={1}>
                {details.tenureSummary}
              </Text>
            </View>
          </View>

          {isPoliceStation && resolvedCrimeReport !== null && (
            <View style={styles.crimeCard}>
              <View style={styles.crimeHeaderRow}>
                <Text style={styles.crimeHeaderTitle}>
                  CRIME RATE: {resolvedCrimeReport.crimeRatePct}%
                </Text>
                <View
                  style={[
                    styles.crimeBadge,
                    resolvedCrimeReport.safetyStatus === 'SAFE'
                      ? styles.crimeBadgeSafe
                      : resolvedCrimeReport.safetyStatus === 'WATCH'
                        ? styles.crimeBadgeWatch
                        : styles.crimeBadgeAlert,
                  ]}
                >
                  <Text style={styles.crimeBadgeText}>
                    {resolvedCrimeReport.safetyStatus === 'SAFE'
                      ? 'SAFE'
                      : resolvedCrimeReport.safetyStatus === 'WATCH'
                        ? 'WATCH'
                        : 'HIGH ALERT'}
                  </Text>
                </View>
              </View>
              <Text style={styles.crimeSubText}>
                Officers: {resolvedCrimeReport.activePoliceCount}/
                {resolvedCrimeReport.targetPoliceCount} · Wanted Criminals:{' '}
                {resolvedCrimeReport.activeCriminalCount}
              </Text>
            </View>
          )}

          {isTownHall && onOpenTownHall !== undefined && (
            <Pressable
              accessibilityRole="button"
              onPress={() => {
                onClose();
                onOpenTownHall();
              }}
              style={styles.primaryFullBtn}
            >
              <Text style={styles.primaryFullBtnText}>View Current Mayor</Text>
            </Pressable>
          )}
        </View>
      </View>
    );
  }

  return (
    <View style={styles.backdrop}>
      <View style={styles.sheet}>
          <View style={styles.header}>
            <BuildingSpriteThumb
              spriteKey={building.spriteKey}
              season={season}
            />
            <View style={styles.headerTitleCol}>
              <Text style={styles.eyebrow}>
                {details.meta.categoryLabel.toUpperCase()}
              </Text>
              <Text style={styles.title} numberOfLines={1}>
                {details.title}
              </Text>
              <Text style={styles.taglineText} numberOfLines={2}>
                {details.meta.tagline}
              </Text>
            </View>

            <Pressable
              accessibilityRole="button"
              accessibilityLabel="Close building details"
              onPress={onClose}
              style={styles.closeBtn}
            >
              <Text style={styles.closeBtnText}>✕</Text>
            </Pressable>
          </View>

          {hasShop && (
            <View style={styles.tabRow}>
              <Pressable
                onPress={() => {
                  setActiveTab('OVERVIEW');
                }}
                style={[
                  styles.tabPill,
                  activeTab === 'OVERVIEW' && styles.tabPillActive,
                ]}
              >
                <Text
                  style={[
                    styles.tabPillText,
                    activeTab === 'OVERVIEW' && styles.tabPillTextActive,
                  ]}
                  numberOfLines={1}
                >
                  {isTradePost ? 'Info' : 'Building Info'}
                </Text>
              </Pressable>

              <Pressable
                onPress={() => {
                  setActiveTab('SHOP');
                }}
                style={[
                  styles.tabPill,
                  activeTab === 'SHOP' && styles.tabPillActive,
                ]}
              >
                <Text
                  style={[
                    styles.tabPillText,
                    activeTab === 'SHOP' && styles.tabPillTextActive,
                  ]}
                  numberOfLines={1}
                >
                  {isTradePost
                    ? 'Shop'
                    : `For Sale (${shopListings.length})`}
                </Text>
              </Pressable>

              {isTradePost && (
                <Pressable
                  onPress={() => {
                    setActiveTab('INTRA_MARKET');
                  }}
                  style={[
                    styles.tabPill,
                    activeTab === 'INTRA_MARKET' && styles.tabPillActive,
                  ]}
                >
                  <Text
                    style={[
                      styles.tabPillText,
                      activeTab === 'INTRA_MARKET' && styles.tabPillTextActive,
                    ]}
                    numberOfLines={1}
                  >
                    Town Market
                  </Text>
                </Pressable>
              )}
            </View>
          )}

          {activeTab === 'INTRA_MARKET' && isTradePost ? (
            <ScrollView
              style={styles.scrollViewport}
              nestedScrollEnabled
              keyboardShouldPersistTaps="handled"
              contentContainerStyle={styles.scrollBody}
              showsVerticalScrollIndicator
            >
              <MarketOrderBoard
                scope="INTRA_TOWN"
                activeTownId={activeTownId}
                liveConnected={liveConnected}
                playerCoins={playerCoins}
                pouchEntries={pouchEntries}
                onItemEscrowed={onMarketItemEscrowed}
                onCoinsEscrowed={onMarketCoinsEscrowed}
                onOrderCancelledRefund={onMarketOrderCancelled}
                onOrderFulfilled={onMarketOrderFulfilled}
                onOpenInterTownSwitch={onOpenInterTownTrade}
              />
            </ScrollView>
          ) : activeTab === 'OVERVIEW' || !hasShop ? (
            <ScrollView
              style={styles.scrollViewport}
              nestedScrollEnabled
              keyboardShouldPersistTaps="handled"
              contentContainerStyle={styles.scrollBody}
              showsVerticalScrollIndicator
            >
              <View style={styles.infoCard}>
                <View style={styles.ownerRow}>
                  <VillagerAvatarThumb
                    roleRow={
                      isPlayerOwnedBusiness || isPlayerOwnedCottage
                        ? VILLAGER_ROLE_ROW.hero
                        : isTownOwnedAsset
                          ? sittingNpcMayorVillager !== null
                            ? sittingNpcMayorVillager.roleRow
                            : VILLAGER_ROLE_ROW.hero
                          : details.ownerVillager !== null
                            ? details.ownerVillager.roleRow
                            : VILLAGER_ROLE_ROW.hero
                    }
                    size={40}
                  />
                  <View style={styles.ownerTextCol}>
                    <Text style={styles.metaLabel}>OWNER / HOLDER</Text>
                    <Text style={styles.ownerName} numberOfLines={1}>
                      {isCottage
                        ? isPlayerOwnedCottage
                          ? `${resolvedPlayerName} (You · Homeowner)`
                          : isTownOwnedAsset
                            ? currentMayorOwnerLabel
                            : socialSnapshot?.constructions.find(
                                  (c) => c.id === building.id
                                )?.ownerName !== undefined
                              ? `${
                                  socialSnapshot.constructions.find(
                                    (c) => c.id === building.id
                                  )?.ownerName ?? ''
                                }`
                              : details.ownerDisplay
                        : isPlayerOwnedBusiness
                          ? `${serverBusiness?.ownerName ?? resolvedPlayerName} (You)`
                          : isTownOwnedAsset
                            ? currentMayorOwnerLabel
                            : serverBusiness?.ownerType === 'NPC'
                              ? `${serverBusiness.ownerName} (Owner)`
                              : details.ownerDisplay}
                    </Text>
                  </View>
                </View>
                <View style={styles.metaDivider} />
                <View style={styles.metaRow}>
                  <Text style={styles.metaLabel}>STATUS & SERVICE RATE</Text>
                  <Text style={styles.metaValue} numberOfLines={1}>
                    {details.meta.dailyRentFc > 0
                      ? `${details.meta.dailyRentFc} FC / cycle`
                      : details.tenureSummary}
                  </Text>
                </View>

                {(() => {
                  const buildProgress = getBuildingConstructionProgress(
                    building,
                    openedAtMs
                  );

                  const constructionMeta = socialSnapshot?.constructions.find(
                    (c) => c.id === building.id
                  );

                  const marriedCouple = socialSnapshot?.relationships.find(
                    (r) =>
                      r.status === 'MARRIED' && r.homeBuildingId === building.id
                  );

                  const houseKids =
                    socialSnapshot?.offspring.filter(
                      (k) => k.homeBuildingId === building.id
                    ) ?? [];

                  return (
                    <>
                      {buildProgress < 1 && (
                        <>
                          <View style={styles.metaDivider} />
                          <View style={styles.metaRow}>
                            <Text style={styles.metaLabel}>
                              UNDER CONSTRUCTION
                            </Text>
                            <Text style={styles.metaValue} numberOfLines={1}>
                              {Math.round(buildProgress * 100)}%
                              {constructionMeta !== undefined
                                ? ` · Builder: ${constructionMeta.builderName}`
                                : ''}
                            </Text>
                          </View>
                        </>
                      )}

                      {marriedCouple !== undefined && (
                        <>
                          <View style={styles.metaDivider} />
                          <View style={styles.metaRow}>
                            <Text style={styles.metaLabel}>
                              MARRIED HOUSEHOLD
                            </Text>
                            <Text style={styles.metaValue} numberOfLines={2}>
                              {marriedCouple.partnerAName} &{' '}
                              {marriedCouple.partnerBName} · Joint Credit{' '}
                              {marriedCouple.jointCreditScore}
                            </Text>
                          </View>
                        </>
                      )}

                      {houseKids.length > 0 && (
                        <>
                          <View style={styles.metaDivider} />
                          <View style={styles.metaRow}>
                            <Text style={styles.metaLabel}>OFFSPRING</Text>
                            <Text style={styles.metaValue} numberOfLines={2}>
                              {houseKids.map((k) => k.childName).join(', ')}
                            </Text>
                          </View>
                        </>
                      )}
                    </>
                  );
                })()}
              </View>

              {building.spriteKey === 'builderShop' &&
                onBuildPersonalBusiness !== undefined && (
                  <BuilderCatalogSection
                    season={season}
                    playerCoins={playerCoins}
                    treasuryCoins={treasuryCoins ?? governance.townTreasuryFc}
                    isPlayerMayor={isPlayerMayor}
                    onBuild={onBuildPersonalBusiness}
                    onClose={onClose}
                  />
                )}

              {isCottage && (() => {
                const tenantEntries = activeOccupants.filter(
                  (e) => !e.relationLabel.startsWith('Homeowner')
                );

                const fallbackOwner =
                  socialSnapshot?.constructions.find(
                    (c) => c.id === building.id
                  )?.ownerName ?? details.ownerDisplay;

                const rentalSummary = computeCottageRentalDisplaySummary({
                  playerOwned: isPlayerOwnedCottage,
                  playerRentedOut: cottageRental.rentedOut,
                  localRentPerTenantFc: cottageRental.rentPerTenantFc,
                  fallbackOwnerDisplay: fallbackOwner,
                  residentTenantCount: tenantEntries.length,
                  totalOccupantCount: activeOccupants.length,
                  serverLease: serverCottageLease,
                });

                return (
                  <View style={styles.pricingCard}>
                    <View style={styles.pricingHeader}>
                      <Text style={styles.metaLabel}>
                        HOME OWNERSHIP & RENTALS
                      </Text>
                      <View style={styles.demandBadge}>
                        <Text style={styles.demandBadgeText}>
                          {rentalSummary.badgeLabel}
                        </Text>
                      </View>
                    </View>

                    <Text style={styles.pricingHint}>
                      Owner: {rentalSummary.ownerName} · Rent Rate:{' '}
                      {rentalSummary.rentPerTenantFc} FC / {PAYDAY_CYCLE_LABEL}
                      per tenant
                    </Text>
                    <Text style={styles.pricingHint}>
                      {rentalSummary.effectiveTenants > 0
                        ? `${rentalSummary.effectiveTenants} renting tenant${rentalSummary.effectiveTenants === 1 ? '' : 's'} paying ${rentalSummary.totalCycleRentFc} FC total${rentalSummary.badgeLabel === 'TOWN HALL' || (!isPlayerOwnedCottage && !building.id.startsWith('npc_bld_')) ? ' → Town Treasury' : ''} (auto-deducted every ${PAYDAY_CYCLE_LABEL}).`
                        : isPlayerOwnedCottage
                          ? 'No tenants yet — list this cottage for rent below to earn automatic Frost Coins.'
                          : 'Currently owner-occupied or vacant (0 FC rent collected).'}
                    </Text>

                    {isPlayerOwnedCottage && !readOnlyScoutMode && (
                      <>
                        <View style={styles.stepperRow}>
                          <Pressable
                            accessibilityRole="button"
                            accessibilityLabel="Decrease cottage rent by 2 Frost Coins"
                            disabled={
                              cottageRental.rentPerTenantFc <=
                              MIN_COTTAGE_RENT_FC
                            }
                            onPress={() => {
                              setCottageRental(
                                updateCottageRental(
                                  building.id,
                                  {
                                    rentPerTenantFc:
                                      cottageRental.rentPerTenantFc - 2,
                                  },
                                  details.meta.dailyRentFc
                                )
                              );
                            }}
                            style={[
                              styles.stepBtn,
                              cottageRental.rentPerTenantFc <=
                                MIN_COTTAGE_RENT_FC && styles.btnDisabled,
                            ]}
                          >
                            <Text style={styles.stepBtnText}>− 2 FC</Text>
                          </Pressable>

                          <View style={styles.priceCenterBox}>
                            <Text style={styles.priceMarkupValue}>
                              {cottageRental.rentPerTenantFc} FC
                            </Text>
                            <Text style={styles.priceMarkupSub}>
                              Rent / {PAYDAY_CYCLE_LABEL}
                            </Text>
                          </View>

                          <Pressable
                            accessibilityRole="button"
                            accessibilityLabel="Increase cottage rent by 2 Frost Coins"
                            disabled={
                              cottageRental.rentPerTenantFc >=
                              MAX_COTTAGE_RENT_FC
                            }
                            onPress={() => {
                              setCottageRental(
                                updateCottageRental(
                                  building.id,
                                  {
                                    rentPerTenantFc:
                                      cottageRental.rentPerTenantFc + 2,
                                  },
                                  details.meta.dailyRentFc
                                )
                              );
                            }}
                            style={[
                              styles.stepBtn,
                              cottageRental.rentPerTenantFc >=
                                MAX_COTTAGE_RENT_FC && styles.btnDisabled,
                            ]}
                          >
                            <Text style={styles.stepBtnText}>+ 2 FC</Text>
                          </Pressable>
                        </View>

                        <Pressable
                          accessibilityRole="button"
                          disabled={
                            getBuildingConstructionProgress(
                              building,
                              openedAtMs
                            ) < 1
                          }
                          onPress={() => {
                            setCottageRental(
                              updateCottageRental(
                                building.id,
                                { rentedOut: !cottageRental.rentedOut },
                                details.meta.dailyRentFc
                              )
                            );
                          }}
                          style={[
                            styles.suggestBtn,
                            getBuildingConstructionProgress(
                              building,
                              openedAtMs
                            ) < 1 && styles.btnDisabled,
                          ]}
                        >
                          <Text style={styles.suggestBtnText}>
                            {getBuildingConstructionProgress(
                              building,
                              openedAtMs
                            ) < 1
                              ? 'Under Construction — Rentals Unlock When Complete'
                              : cottageRental.rentedOut
                                ? 'Pause Rental Listing (Keep Personal)'
                                : 'Rent Out Cottage to Citizens'}
                          </Text>
                        </Pressable>

                        <Text style={styles.pricingHint}>
                          {getBuildingConstructionProgress(
                            building,
                            openedAtMs
                          ) < 1
                            ? 'Rent cannot be collected while this house is still under construction.'
                            : cottageRental.rentedOut
                              ? `Rent (+${rentalSummary.totalCycleRentFc} FC) is collected automatically every ${PAYDAY_CYCLE_LABEL} on Payday.`
                              : `Enable rentals to automatically collect rent every ${PAYDAY_CYCLE_LABEL} on Payday.`}
                        </Text>
                      </>
                    )}
                  </View>
                );
              })()}

              {canUpgradeThisBuilding && (() => {
                const currentSpec = getBuildingTierSpec(currentBuildingLevel);
                const nextSpec = getNextBuildingUpgradeSpec(currentBuildingLevel);

                const isTownFunded =
                  serverBusiness !== null && serverBusiness !== undefined
                    ? serverBusiness.ownerType === 'TOWN'
                    : isTownOwnedAsset && !isPlayerOwnedBusiness;

                const availableFundsFc = isTownFunded
                  ? (treasuryCoins ?? governance.townTreasuryFc)
                  : playerCoins;

                const eligibility = evaluateBuildingUpgradeEligibility(
                  currentBuildingLevel,
                  availableFundsFc,
                  isUpgradingNow,
                );

                const upgradeProgress = isUpgradingNow
                  ? computeUpgradeProgressRatio(
                      upgradeStartedAtMs,
                      upgradeCompleteAtMs,
                      nextSpec?.upgradeDurationMs ?? 15_000,
                      upgradeClockMs,
                    )
                  : 0;

                const remainingLabel = isUpgradingNow
                  ? formatUpgradeRemainingLabel(
                      upgradeCompleteAtMs,
                      upgradeClockMs,
                    )
                  : '';

                const targetLevelDisplay =
                  pendingUpgradeLevel ?? nextSpec?.level ?? BUILDING_MAX_LEVEL;

                return (
                  <View style={styles.upgradeCard}>
                    <View style={styles.upgradeHeaderRow}>
                      <View style={styles.upgradeTitleWrap}>
                        <SymbolView
                          name={{
                            ios: 'arrow.up.circle.fill',
                            android: 'upgrade',
                            web: 'upgrade',
                          }}
                          size={18}
                          tintColor={WOOD_THEME.ctaGoldBorder}
                        />
                        <Text style={styles.metaLabel}>BUILDING TIER</Text>
                      </View>

                      <View style={styles.upgradeBadgeRow}>
                        {activeVisitors > 0 && (
                          <View style={styles.visitorPill}>
                            <SymbolView
                              name={{
                                ios: 'figure.walk',
                                android: 'directions_walk',
                                web: 'directions_walk',
                              }}
                              size={12}
                              tintColor={WOOD_THEME.badgeIceText}
                            />
                            <Text style={styles.visitorPillText}>
                              {activeVisitors} Visiting
                            </Text>
                          </View>
                        )}
                        <View style={styles.tierBadgePill}>
                          <Text style={styles.tierBadgeText}>
                            Lv.{currentBuildingLevel}
                          </Text>
                        </View>
                      </View>
                    </View>

                    {currentBuildingLevel >= BUILDING_MAX_LEVEL ? (
                      <View style={styles.maxTierBlock}>
                        <View style={styles.maxTierPill}>
                          <SymbolView
                            name={{
                              ios: 'crown.fill',
                              android: 'workspace_premium',
                              web: 'workspace_premium',
                            }}
                            size={14}
                            tintColor={WOOD_THEME.badgeGoldText}
                          />
                          <Text style={styles.maxTierPillText}>
                            MAX TIER · LV.5
                          </Text>
                        </View>

                        <View style={styles.upgradeStatRow}>
                          <View style={styles.upgradeStatPill}>
                            <Text style={styles.upgradeStatValue}>
                              +{currentSpec.bonusWorkers} Workers
                            </Text>
                          </View>
                          <View style={styles.upgradeStatPill}>
                            <Text style={styles.upgradeStatValue}>
                              Capacity ×{currentSpec.capacityMultiplier.toFixed(1)}
                            </Text>
                          </View>
                          <View style={styles.upgradeStatPill}>
                            <Text style={styles.upgradeStatValue}>
                              Pull ×{currentSpec.attractionWeight.toFixed(1)}
                            </Text>
                          </View>
                        </View>
                      </View>
                    ) : isUpgradingNow ? (
                      <View style={styles.upgradingActiveBlock}>
                        <View style={styles.upgradingStatusRow}>
                          <Text style={styles.upgradingStatusText}>
                            Upgrading to Lv.{targetLevelDisplay} · {remainingLabel}
                          </Text>
                          <Text style={styles.upgradingPctText}>
                            {Math.round(upgradeProgress * 100)}%
                          </Text>
                        </View>

                        <View style={styles.upgradeProgressTrack}>
                          <View
                            style={[
                              styles.upgradeProgressFill,
                              {
                                width: `${Math.max(6, Math.round(upgradeProgress * 100))}%`,
                              },
                            ]}
                          />
                        </View>

                        {onRushBuildingUpgrade !== undefined && (
                          <Pressable
                            accessibilityRole="button"
                            accessibilityLabel={`Rush upgrade to Level ${targetLevelDisplay} with 1 Rush Token`}
                            onPress={() => {
                              onRushBuildingUpgrade(upgradeTargetBuildingId);
                            }}
                            style={({ pressed }) => [
                              styles.rushCtaBtn,
                              pressed && styles.pressedScale,
                            ]}
                          >
                            <SymbolView
                              name={{
                                ios: 'bolt.fill',
                                android: 'bolt',
                                web: 'bolt',
                              }}
                              size={15}
                              tintColor={WOOD_THEME.inkPrimary}
                            />
                            <Text style={styles.rushCtaBtnText}>
                              Rush (1 Token)
                            </Text>
                          </Pressable>
                        )}
                      </View>
                    ) : nextSpec !== null ? (
                      <View style={styles.upgradeNextBlock}>
                        <Text style={styles.pricingHint}>
                          Next Tier (Lv.{nextSpec.level}) unlocks:
                        </Text>

                        <View style={styles.upgradeStatRow}>
                          <View style={styles.upgradeStatPill}>
                            <Text style={styles.upgradeStatValue}>
                              +{nextSpec.bonusWorkers} Workers
                            </Text>
                          </View>
                          <View style={styles.upgradeStatPill}>
                            <Text style={styles.upgradeStatValue}>
                              Capacity ×{nextSpec.capacityMultiplier.toFixed(1)}
                            </Text>
                          </View>
                          <View style={styles.upgradeStatPill}>
                            <Text style={styles.upgradeStatValue}>
                              Pull ×{nextSpec.attractionWeight.toFixed(1)}
                            </Text>
                          </View>
                        </View>

                        {onUpgradeBuilding !== undefined && (
                          <Pressable
                            accessibilityRole="button"
                            accessibilityLabel={`Upgrade to Level ${nextSpec.level} for ${nextSpec.upgradeCostFc} Frost Coins`}
                            disabled={!eligibility.eligible}
                            onPress={() => {
                              onUpgradeBuilding(upgradeTargetBuildingId);
                            }}
                            style={({ pressed }) => [
                              styles.upgradeCtaBtn,
                              !eligibility.eligible && styles.btnDisabled,
                              pressed &&
                                eligibility.eligible &&
                                styles.pressedScale,
                            ]}
                          >
                            <SymbolView
                              name={{
                                ios: 'hammer.fill',
                                android: 'construction',
                                web: 'construction',
                              }}
                              size={15}
                              tintColor={WOOD_THEME.inkOnDark}
                            />
                            <Text style={styles.upgradeCtaBtnText}>
                              Upgrade to Lv.{nextSpec.level} ·{' '}
                              {nextSpec.upgradeCostFc} FC ·{' '}
                              {nextSpec.upgradeDurationSec}s
                            </Text>
                          </Pressable>
                        )}

                        {!eligibility.eligible && eligibility.reason !== null && (
                          <Text style={styles.upgradeShortfallHint}>
                            {eligibility.reason} (
                            {isTownFunded ? 'Town Treasury' : 'Your Wallet'}:{' '}
                            {availableFundsFc} FC)
                          </Text>
                        )}
                      </View>
                    ) : null}
                  </View>
                );
              })()}

              {!isCottage &&
                serverBusiness !== null &&
                serverBusiness !== undefined && (
                <View style={styles.pricingCard}>
                  <View style={styles.pricingHeader}>
                    <Text style={styles.metaLabel}>
                      AUTO-STAFFED WORKFORCE ({serverBusiness.workerNpcIds.length}/
                      {serverBusiness.maxWorkers ??
                        (building.spriteKey === 'builderShop' ? 5 : 8)}
                      )
                    </Text>
                    <View style={styles.demandBadge}>
                      <Text style={styles.demandBadgeText}>
                        {serverBusiness.ownerType === 'PLAYER'
                          ? 'YOUR BUSINESS'
                          : serverBusiness.ownerType === 'NPC'
                            ? `NPC: ${serverBusiness.ownerName}`
                            : 'TOWN TREASURY'}
                      </Text>
                    </View>
                  </View>

                  <Text style={styles.pricingHint}>
                    Last Revenue: {serverBusiness.lastRevenueFc} FC · Wages Paid:{' '}
                    {serverBusiness.lastWagesPaidFc} FC · Tax:{' '}
                    {serverBusiness.lastTaxPaidFc} FC
                    {(serverBusiness.constructionRevenuePoolFc ?? 0) > 0
                      ? ` · Build Vault: ${serverBusiness.constructionRevenuePoolFc ?? 0} FC`
                      : ''}
                  </Text>

                  {serverBusiness.ownerType === 'PLAYER' && (
                    <Text style={styles.pricingHint}>
                      {(serverBusiness.lastNetProfitFc ?? 0) >= 0
                        ? `Net Profit (+${serverBusiness.lastNetProfitFc ?? 0} FC) is credited directly to your wallet on payday.`
                        : `Wage Shortfall (${serverBusiness.lastNetProfitFc ?? 0} FC) was deducted directly from your wallet (no layoffs).`}
                    </Text>
                  )}

                  <Text style={styles.pricingHint}>
                    {serverBusiness.workerNpcIds.length > 0
                      ? `Active Staff: ${serverBusiness.workerNpcIds
                          .map(
                            (wid) =>
                              villagers.find((v) => v.id === wid)?.name ??
                              'Town Worker'
                          )
                          .join(', ')}`
                      : 'Staffed automatically by available town citizens on the next payroll cycle.'}
                  </Text>

                  {canManageServerBiz &&
                    onFireWorker !== undefined &&
                    serverBusiness.workerNpcIds.length > 0 && (
                      <View style={styles.stepperRow}>
                        {serverBusiness.workerNpcIds
                          .slice(0, 3)
                          .map((wid) => {
                            const wVil = villagers.find((v) => v.id === wid);

                            return (
                              <Pressable
                                key={wid}
                                onPress={() => {
                                  onFireWorker(serverBusiness.buildingId, wid);
                                }}
                                style={styles.stepBtn}
                              >
                                <Text style={styles.stepBtnText}>
                                  Sack {wVil?.name ?? 'Worker'}
                                </Text>
                              </Pressable>
                            );
                          })}
                      </View>
                    )}

                  {canManageServerBiz && (
                    <Text style={styles.pricingHint}>
                      Salary &amp; net business profits are paid automatically into
                      your wallet every {PAYDAY_CYCLE_LABEL} payday.
                    </Text>
                  )}
                </View>
              )}

              {!isCottage &&
                (serverBusiness === null || serverBusiness === undefined) &&
                prodSpec !== undefined && (() => {
                  const staffCount = Math.max(1, activeOccupants.length);
                  const seasonMult = season === 'WINTER' ? 1.15 : 1.0;

                  const estRevenueFc = Math.round(
                    prodSpec.baseGrossRevenueFc * seasonMult
                  );

                  const estWagesFc =
                    Math.round(
                      prodSpec.baseWageFc * (1 + bizLedger.wageMarkupPct / 100)
                    ) * staffCount;

                  const estTaxFc = Math.max(
                    0,
                    Math.round((estRevenueFc * governance.taxRatePct) / 100)
                  );

                  return (
                    <View style={styles.pricingCard}>
                      <View style={styles.pricingHeader}>
                        <Text style={styles.metaLabel}>
                          SHOP FINANCIALS (20M CYCLE)
                        </Text>
                        <View style={styles.demandBadge}>
                          <Text style={styles.demandBadgeText}>
                            {staffCount} STAFF · {governance.taxRatePct}% TAX
                          </Text>
                        </View>
                      </View>
                      <Text style={styles.pricingHint}>
                        Last Revenue: {estRevenueFc} FC · Wages Paid:{' '}
                        {estWagesFc} FC · Tax: {estTaxFc} FC
                      </Text>
                    </View>
                  );
                })()}

              {prodSpec !== undefined && (
                <View style={styles.pricingCard}>
                  <View style={styles.pricingHeader}>
                    <Text style={styles.metaLabel}>
                      RAW MATERIAL STOCKPILE
                    </Text>
                    {shopSupply !== null &&
                    onToggleShopAutoBuy !== undefined &&
                    (isPlayerOwnedBusiness ||
                      (isPlayerMayor && shopSupply.ownerType === 'TOWN')) ? (
                      <Pressable
                        accessibilityRole="button"
                        accessibilityLabel="Toggle automatic marketplace input buying"
                        onPress={() => {
                          onToggleShopAutoBuy(!shopSupply.autoBuyEnabled);
                        }}
                        style={[
                          styles.autoBuyPill,
                          shopSupply.autoBuyEnabled
                            ? styles.autoBuyPillOn
                            : styles.autoBuyPillOff,
                        ]}
                      >
                        <Text
                          style={[
                            styles.autoBuyPillText,
                            shopSupply.autoBuyEnabled
                              ? styles.autoBuyPillTextOn
                              : styles.autoBuyPillTextOff,
                          ]}
                        >
                          Auto-Buy: {shopSupply.autoBuyEnabled ? 'ON' : 'OFF'}
                        </Text>
                      </Pressable>
                    ) : (
                      <View style={styles.demandBadge}>
                        <Text style={styles.demandBadgeText}>
                          PRODUCES {prodSpec.outputLabel.toUpperCase()}
                        </Text>
                      </View>
                    )}
                  </View>

                  {shopSupply?.haltedReason !== null &&
                    shopSupply?.haltedReason !== undefined && (
                      <View style={styles.haltedBanner}>
                        <Text style={styles.haltedBannerText}>
                          {shopSupply.haltedReason}
                        </Text>
                      </View>
                    )}

                  {prodSpec.inputs.length === 0 ? (
                    <Text style={styles.pricingHint}>
                      Year-round natural harvesting — no raw input required.
                    </Text>
                  ) : (
                    prodSpec.inputs.map((req) => {
                      const backendReqId = clientIconToBackendItem(req.itemId);

                      const inStock =
                        shopSupply !== null && backendReqId !== null
                          ? (shopSupply.stockpile[backendReqId] ?? 0)
                          : (bizLedger.stockpile[req.itemId] ?? 0);

                      const playerHas = getPouchQty(pouchEntries, req.itemId);

                      const isEmployedLumberjackDeposit =
                        playerOccupation === 'lumberjack' &&
                        building.spriteKey === 'sawmill' &&
                        (req.itemId === 'pineLog' || req.itemId === 'oakLog');

                      const canOwnerDeposit =
                        shopSupply !== null &&
                        onDepositShopInput !== undefined &&
                        (isPlayerOwnedBusiness ||
                          (isPlayerMayor && shopSupply.ownerType === 'TOWN') ||
                          isEmployedLumberjackDeposit);

                      return (
                        <View key={req.itemId} style={styles.stockRow}>
                          <ShopItemSprite iconKey={req.itemId} />
                          <View style={styles.stockTextCol}>
                            <Text style={styles.stockName}>
                              {req.label} · ×{inStock}
                            </Text>
                            <Text style={styles.stockSub}>
                              {req.qtyPerCycle} / {PAYDAY_CYCLE_LABEL} · Pouch: {playerHas}
                            </Text>
                          </View>
                          {canOwnerDeposit ? (
                            <Pressable
                              accessibilityRole="button"
                              accessibilityLabel={`Deposit 1 ${req.label} into ${details.title}`}
                              disabled={playerHas < 1}
                              onPress={() => {
                                onDepositShopInput(req.itemId, 1);
                              }}
                              style={[
                                styles.restockBtn,
                                playerHas < 1 && styles.btnDisabled,
                              ]}
                            >
                              <Text style={styles.restockBtnText}>
                                +1 Deposit
                              </Text>
                            </Pressable>
                          ) : (
                            onRestockBusiness !== undefined && (
                              <Pressable
                                accessibilityRole="button"
                                accessibilityLabel={`Sell 1 ${req.label} to ${details.title}`}
                                disabled={playerHas < 1}
                                onPress={() => {
                                  // Route through server-authoritative sell/supply path — never mint local-only coins
                                  onRestockBusiness(
                                    req.itemId,
                                    1,
                                    0,
                                    details.title
                                  );
                                }}
                                style={[
                                  styles.restockBtn,
                                  playerHas < 1 && styles.btnDisabled,
                                ]}
                              >
                                <Text style={styles.restockBtnText}>
                                  +1 Sell
                                </Text>
                              </Pressable>
                            )
                          )}
                        </View>
                      );
                    })
                  )}
                </View>
              )}

              {prodSpec !== undefined && canManageAsEmployer && (
                <View style={styles.pricingCard}>
                  <View style={styles.pricingHeader}>
                    <Text style={styles.metaLabel}>
                      EMPLOYER PAYROLL (20M CYCLE)
                    </Text>
                    <View style={styles.demandBadge}>
                      <Text style={styles.demandBadgeText}>
                        VAULT {bizLedger.vaultCoinsFc} FC
                      </Text>
                    </View>
                  </View>
                  <Text style={styles.pricingHint}>
                    Raise wages to poach NPCs from rival shops. 2 missed paydays
                    trigger Bank auto-loan or layoffs.
                  </Text>
                  <View style={styles.stepperRow}>
                    <Pressable
                      accessibilityRole="button"
                      accessibilityLabel="Decrease worker wages by 10 percent"
                      disabled={bizLedger.wageMarkupPct <= -20}
                      onPress={() => {
                        setBizLedger(
                          updateBusinessWageMarkup(
                            building,
                            bizLedger.wageMarkupPct - 10
                          )
                        );
                      }}
                      style={[
                        styles.stepBtn,
                        bizLedger.wageMarkupPct <= -20 && styles.btnDisabled,
                      ]}
                    >
                      <Text style={styles.stepBtnText}>-10%</Text>
                    </Pressable>
                    <View style={styles.priceCenterBox}>
                      <Text style={styles.priceMarkupValue}>
                        {Math.round(
                          prodSpec.baseWageFc *
                            (1 + bizLedger.wageMarkupPct / 100)
                        )}{' '}
                        FC
                      </Text>
                      <Text style={styles.priceMarkupSub}>
                        Wage / {PAYDAY_CYCLE_LABEL} (
                        {bizLedger.wageMarkupPct > 0
                          ? `+${bizLedger.wageMarkupPct}%`
                          : `${bizLedger.wageMarkupPct}%`}
                        )
                      </Text>
                    </View>
                    <Pressable
                      accessibilityRole="button"
                      accessibilityLabel="Increase worker wages by 10 percent"
                      disabled={bizLedger.wageMarkupPct >= 60}
                      onPress={() => {
                        setBizLedger(
                          updateBusinessWageMarkup(
                            building,
                            bizLedger.wageMarkupPct + 10
                          )
                        );
                      }}
                      style={[
                        styles.stepBtn,
                        bizLedger.wageMarkupPct >= 60 && styles.btnDisabled,
                      ]}
                    >
                      <Text style={styles.stepBtnText}>+10%</Text>
                    </Pressable>
                  </View>

                  {bizLedger.playerOwned && (
                    <Text style={styles.pricingHint}>
                      Auto-paid every {PAYDAY_CYCLE_LABEL} directly into your
                      wallet (Last net: {bizLedger.lastNetProfitFc} FC · No
                      manual claim needed).
                    </Text>
                  )}
                </View>
              )}

              {activeOccupants.length > 0 && (
                <View style={styles.sectionBlock}>
                  <Text style={styles.sectionLabel}>
                    {building.spriteKey === 'cottage'
                      ? 'RESIDENTS & RENTERS'
                      : 'WORKERS & LIVE TASKS'}
                  </Text>
                  <View style={styles.workerList}>
                    {activeOccupants.map((entry) => {
                      const taskLine =
                        building.spriteKey === 'cottage'
                          ? entry.relationLabel
                          : describeWorkerLiveTask(
                              building,
                              entry.villager.role,
                              bizLedger
                            );

                      return (
                        <View
                          key={entry.villager.id}
                          style={styles.workerTaskRow}
                        >
                          <Pressable
                            accessibilityRole="button"
                            accessibilityLabel={`Inspect ${entry.villager.name}`}
                            onPress={() => {
                              onSelectResident(entry.villagerIndex);
                            }}
                            style={styles.workerMainTap}
                          >
                            <VillagerAvatarThumb
                              roleRow={entry.villager.roleRow}
                              size={34}
                            />
                            <View style={styles.occupantTextCol}>
                              <Text
                                style={styles.occupantName}
                                numberOfLines={1}
                              >
                                {entry.villager.name} ·{' '}
                                {VILLAGER_ROLE_LABEL[entry.villager.role]}
                              </Text>
                              <Text
                                style={styles.occupantMeta}
                                numberOfLines={2}
                              >
                                {taskLine}
                              </Text>
                            </View>
                          </Pressable>
                          {building.spriteKey !== 'cottage' &&
                            canManageAsEmployer &&
                            onSackWorker !== undefined && (
                              <Pressable
                                accessibilityRole="button"
                                accessibilityLabel={`Sack ${entry.villager.name}`}
                                onPress={() => {
                                  const next = sackBusinessWorker(
                                    building,
                                    entry.villager.id
                                  );

                                  setBizLedger(next);
                                  onSackWorker(
                                    entry.villager.id,
                                    entry.villager.name,
                                    details.title
                                  );
                                }}
                                style={styles.sackBtn}
                              >
                                <Text style={styles.sackBtnText}>Sack</Text>
                              </Pressable>
                            )}
                        </View>
                      );
                    })}
                  </View>
                </View>
              )}

              {isBank && (
                <View style={styles.bankPanel}>
                  <View style={styles.bankStatsRow}>
                    <View style={styles.bankStatCard}>
                      <Text style={styles.bankStatLabel}>YOUR SAVINGS</Text>
                      <Text style={styles.bankStatValue}>
                        {creditReport.ledger.savingsFc} FC
                      </Text>
                      <Text style={styles.bankStatHint}>
                        +{BANK_SAVINGS_INTEREST_PCT}% interest / cycle
                      </Text>
                    </View>

                    <View style={styles.bankStatCard}>
                      <Text style={styles.bankStatLabel}>LOAN / CREDIT</Text>
                      <Text style={styles.bankStatValue}>
                        {creditReport.ledger.loanDebtFc} FC debt
                      </Text>
                      <Text style={styles.bankStatHint}>
                        Score {creditReport.score} ·{' '}
                        {creditReport.interestRatePct}% APR
                      </Text>
                    </View>
                  </View>

                  <View style={styles.bankActionsRow}>
                    <Pressable
                      disabled={!canDeposit}
                      onPress={() => {
                        onQuickBankDeposit(quickDepositAmt);
                      }}
                      style={[
                        styles.bankActionBtn,
                        styles.bankDepositBtn,
                        !canDeposit && styles.btnDisabled,
                      ]}
                    >
                      <Text style={styles.bankActionText}>
                        Deposit {quickDepositAmt} FC
                      </Text>
                    </Pressable>

                    <Pressable
                      disabled={!canBorrow}
                      onPress={() => {
                        onQuickBankBorrow(quickBorrowAmt);
                      }}
                      style={[
                        styles.bankActionBtn,
                        styles.bankBorrowBtn,
                        !canBorrow && styles.btnDisabled,
                      ]}
                    >
                      <Text style={styles.bankActionText}>
                        Borrow{' '}
                        {quickBorrowAmt > 0 ? `${quickBorrowAmt} FC` : 'Maxed'}
                      </Text>
                    </Pressable>
                  </View>

                  <Pressable
                    onPress={onOpenFullBank}
                    style={styles.secondaryFullBtn}
                  >
                    <Text style={styles.secondaryFullBtnText}>
                      Open Full Valley Bank & Repay
                    </Text>
                  </Pressable>

                  {onOpenOutlawHideout !== undefined && (
                    <Pressable
                      onPress={() => {
                        onClose();
                        onOpenOutlawHideout({
                          buildingId: building.id,
                          title: details.title,
                          spriteKey: building.spriteKey,
                        });
                      }}
                      style={styles.heistLinkBtn}
                    >
                      <Text style={styles.heistLinkBtnText}>
                        Plan Grand Bank Heist (Outlaw)
                      </Text>
                    </Pressable>
                  )}
                </View>
              )}

              {buildingRole !== null &&
                thisBuildingJobSlot !== null &&
                (governance.officeHolder !== 'PLAYER' &&
                playerOccupation === buildingRole &&
                onWorkOccupationShift !== undefined ? (
                  <Pressable
                    accessibilityRole="button"
                    accessibilityLabel={`Work a shift as ${thisBuildingJobSlot.roleLabel}`}
                    onPress={() => {
                      onWorkOccupationShift(
                        buildingRole,
                        details.title,
                        building
                      );
                    }}
                    style={styles.primaryFullBtn}
                  >
                    <Text style={styles.primaryFullBtnText}>
                      {buildingRole === 'angler'
                        ? 'Start Fishing at Lake'
                        : buildingRole === 'lumberjack'
                          ? 'Start Timber Swing'
                          : buildingRole === 'baker'
                            ? 'Open Bakery Oven'
                            : buildingRole === 'blacksmith'
                              ? 'Open Forge Anvil'
                              : buildingRole === 'builder'
                                ? 'Open Framing Bench'
                                : buildingRole === 'doctor'
                                  ? 'Open Triage Ward'
                                  : buildingRole === 'banker'
                                    ? 'Open Loan Underwriting'
                                    : buildingRole === 'police'
                                      ? 'Open Guard Patrol Desk'
                                      : `Open ${thisBuildingJobSlot.roleLabel} Counter`}
                    </Text>
                  </Pressable>
                ) : (
                  onSwitchPlayerOccupation !== undefined && (
                    <Pressable
                      accessibilityRole="button"
                      accessibilityLabel={`Switch occupation to ${thisBuildingJobSlot.roleLabel}`}
                      disabled={!canSwitchJobHere}
                      onPress={() => {
                        onSwitchPlayerOccupation(
                          buildingRole,
                          details.title,
                          building
                        );
                      }}
                      style={[
                        styles.suggestBtn,
                        !canSwitchJobHere && styles.btnDisabled,
                      ]}
                    >
                      <Text style={styles.suggestBtnText}>
                        {governance.officeHolder === 'PLAYER'
                          ? `Step Down & Become ${thisBuildingJobSlot.roleLabel}`
                          : `Switch Occupation to ${thisBuildingJobSlot.roleLabel}`}
                      </Text>
                    </Pressable>
                  )
                ))}

              {isStore && onOpenOutlawHideout !== undefined && (
                <Pressable
                  onPress={() => {
                    onClose();
                    onOpenOutlawHideout({
                      buildingId: building.id,
                      title: details.title,
                      spriteKey: building.spriteKey,
                    });
                  }}
                  style={styles.heistLinkBtn}
                >
                  <Text style={styles.heistLinkBtnText}>
                    Plan {details.title} Heist (Outlaw)
                  </Text>
                </Pressable>
              )}

              {building.spriteKey === 'outlawHideout' &&
                onOpenOutlawHideout !== undefined && (
                  <Pressable
                    onPress={() => {
                      onClose();
                      onOpenOutlawHideout(undefined);
                    }}
                    style={styles.primaryFullBtn}
                  >
                    <Text style={styles.primaryFullBtnText}>
                      Enter Outlaw Hideout (Heists & Crimes)
                    </Text>
                  </Pressable>
                )}

              {building.spriteKey === 'hospital' &&
                onOpenHospital !== undefined && (
                  <Pressable
                    onPress={() => {
                      onClose();
                      onOpenHospital();
                    }}
                    style={styles.primaryFullBtn}
                  >
                    <Text style={styles.primaryFullBtnText}>
                      Open Town Hospital Clinic (Treat Wounds & Doctors)
                    </Text>
                  </Pressable>
                )}

              {building.spriteKey === 'windmill' &&
                onOpenWindmillGrinder !== undefined && (
                  <Pressable
                    onPress={() => {
                      onClose();
                      onOpenWindmillGrinder();
                    }}
                    style={styles.primaryFullBtn}
                  >
                    <Text style={styles.primaryFullBtnText}>
                      Open Grain Mill (Grind Corn & Wheat)
                    </Text>
                  </Pressable>
                )}

              {building.spriteKey === 'greenhouse' &&
                (building.id === 'bld_greenhouse' ||
                  building.id.startsWith('town_bld_') ||
                  building.id.startsWith('player_biz_')) &&
                onOpenGreenhousePlots !== undefined && (
                  <Pressable
                    onPress={() => {
                      onClose();
                      onOpenGreenhousePlots();
                    }}
                    style={styles.primaryFullBtn}
                  >
                    <Text style={styles.primaryFullBtnText}>
                      {building.id === 'bld_greenhouse'
                        ? 'Open Community Greenhouse Plots'
                        : 'Open Player Greenhouse Plots & Passive Till'}
                    </Text>
                  </Pressable>
                )}

              {building.spriteKey === 'livestockRanch' &&
                (building.id === 'bld_livestock_ranch' ||
                  building.id.startsWith('town_bld_') ||
                  building.id.startsWith('player_biz_')) &&
                onOpenLivestockRanch !== undefined && (
                  <Pressable
                    onPress={() => {
                      onClose();
                      onOpenLivestockRanch();
                    }}
                    style={styles.primaryFullBtn}
                  >
                    <Text style={styles.primaryFullBtnText}>
                      Open Livestock Ranch Pens
                    </Text>
                  </Pressable>
                )}

              {isPoliceStation && resolvedCrimeReport !== null && (
                <View style={styles.crimeSection}>
                  <View style={styles.crimeCard}>
                    <View style={styles.crimeHeaderRow}>
                      <View>
                        <Text style={styles.metaLabel}>TOWN CRIME RATE</Text>
                        <Text style={styles.crimeRateBig}>
                          {resolvedCrimeReport.crimeRatePct}%
                        </Text>
                      </View>
                      <View
                        style={[
                          styles.crimeBadge,
                          resolvedCrimeReport.safetyStatus === 'SAFE'
                            ? styles.crimeBadgeSafe
                            : resolvedCrimeReport.safetyStatus === 'WATCH'
                              ? styles.crimeBadgeWatch
                              : styles.crimeBadgeAlert,
                        ]}
                      >
                        <Text style={styles.crimeBadgeText}>
                          {resolvedCrimeReport.safetyStatus === 'SAFE'
                            ? 'LOW CRIME'
                            : resolvedCrimeReport.safetyStatus === 'WATCH'
                              ? 'ELEVATED'
                              : 'HIGH ALERT'}
                        </Text>
                      </View>
                    </View>

                    <View style={styles.crimeTrack}>
                      <View
                        style={[
                          styles.crimeFill,
                          {
                            width: `${resolvedCrimeReport.crimeRatePct}%`,
                            backgroundColor:
                              resolvedCrimeReport.safetyStatus === 'SAFE'
                                ? '#2F7D32'
                                : resolvedCrimeReport.safetyStatus === 'WATCH'
                                  ? '#D97706'
                                  : '#C62828',
                          },
                        ]}
                      />
                    </View>

                    <View style={styles.crimeStatsRow}>
                      <View style={styles.crimeStatPill}>
                        <Text style={styles.crimeStatLabel}>POLICE FORCE</Text>
                        <Text style={styles.crimeStatValue}>
                          {resolvedCrimeReport.activePoliceCount}/
                          {resolvedCrimeReport.targetPoliceCount}
                        </Text>
                      </View>
                      <View style={styles.crimeStatPill}>
                        <Text style={styles.crimeStatLabel}>CRIMINALS</Text>
                        <Text style={styles.crimeStatValue}>
                          {resolvedCrimeReport.activeCriminalCount}
                        </Text>
                      </View>
                      <View style={styles.crimeStatPill}>
                        <Text style={styles.crimeStatLabel} numberOfLines={1}>
                          IN PRISON
                        </Text>
                        <Text style={styles.crimeStatValue} numberOfLines={1}>
                          {(resolvedCrimeReport.prisonInmates ?? []).length}
                        </Text>
                      </View>
                      <View style={styles.crimeStatPill}>
                        <Text style={styles.crimeStatLabel} numberOfLines={1}>
                          ARREST RATE
                        </Text>
                        <Text style={styles.crimeStatValue} numberOfLines={1}>
                          {resolvedCrimeReport.arrestRatePct}%
                        </Text>
                      </View>
                    </View>

                    <Text style={styles.crimeScaleHint}>
                      Police grow automatically with your town: 1 officer per{' '}
                      {resolvedCrimeReport.policePerCitizens} citizens (min 2).
                      Population: {resolvedCrimeReport.population}.
                    </Text>
                  </View>

                  <View style={styles.crimeCard}>
                    <Text style={styles.metaLabel} numberOfLines={1}>
                      PRISON CELLS (
                      {(resolvedCrimeReport.prisonInmates ?? []).length}{' '}
                      {(resolvedCrimeReport.prisonInmates ?? []).length === 1
                        ? 'INMATE'
                        : 'INMATES'}
                      )
                    </Text>

                    {(resolvedCrimeReport.prisonInmates ?? []).length === 0 ? (
                      <Text style={styles.crimeCleanText}>
                        Prison cells are empty — no criminals currently locked
                        up.
                      </Text>
                    ) : (
                      <View style={styles.wantedList}>
                        {(resolvedCrimeReport.prisonInmates ?? []).map(
                          (inmate) => {
                            const matchIdx =
                              inmate.kind === 'NPC'
                                ? (villagerIndexByKey.get(inmate.id) ??
                                  villagerIndexByKey.get(
                                    inmate.name.toLowerCase()
                                  ) ??
                                  -1)
                                : -1;

                            const mins = Math.floor(inmate.remainingSec / 60);
                            const secs = inmate.remainingSec % 60;

                            const timerLabel =
                              mins > 0 ? `${mins}m ${secs}s` : `${secs}s`;

                            return (
                              <Pressable
                                key={`prison_${inmate.id}`}
                                disabled={matchIdx < 0}
                                onPress={() => {
                                  if (matchIdx >= 0) {
                                    onSelectResident(matchIdx);
                                  }
                                }}
                                style={styles.wantedRow}
                              >
                                <VillagerAvatarThumb
                                  roleRow={VILLAGER_ROLE_ROW.criminal}
                                  size={32}
                                />
                                <View style={styles.wantedTextCol}>
                                  <Text
                                    style={styles.wantedName}
                                    numberOfLines={1}
                                  >
                                    {inmate.name}
                                    {inmate.kind === 'PLAYER' ? ' (You)' : ''}
                                  </Text>
                                  <Text
                                    style={styles.wantedSub}
                                    numberOfLines={1}
                                  >
                                    {inmate.offenseLabel} · Officer{' '}
                                    {inmate.arrestedBy ?? 'Town Watch'} ·{' '}
                                    {timerLabel}
                                  </Text>
                                </View>
                                <View
                                  style={[
                                    styles.wantedStatusBadge,
                                    styles.prisonCellBadge,
                                  ]}
                                >
                                  <Text
                                    style={styles.prisonCellBadgeText}
                                    numberOfLines={1}
                                  >
                                    IN PRISON
                                  </Text>
                                </View>
                              </Pressable>
                            );
                          }
                        )}
                      </View>
                    )}
                  </View>

                  <View style={styles.crimeCard}>
                    <Text style={styles.metaLabel}>
                      WANTED CRIMINALS ({resolvedCrimeReport.wantedCriminals.length})
                    </Text>

                    {resolvedCrimeReport.wantedCriminals.length === 0 ? (
                      <Text style={styles.crimeCleanText}>
                        No active outlaws reported in town. Streets are calm!
                      </Text>
                    ) : (
                      <View style={styles.wantedList}>
                        {resolvedCrimeReport.wantedCriminals.map((crim) => {
                          const matchIdx =
                            villagerIndexByKey.get(crim.npcId) ??
                            villagerIndexByKey.get(crim.name.toLowerCase()) ??
                            -1;

                          return (
                            <Pressable
                              key={crim.npcId}
                              disabled={matchIdx < 0}
                              onPress={() => {
                                if (matchIdx >= 0) {
                                  onSelectResident(matchIdx);
                                }
                              }}
                              style={styles.wantedRow}
                            >
                              <VillagerAvatarThumb
                                roleRow={VILLAGER_ROLE_ROW.criminal}
                                size={32}
                              />
                              <View style={styles.wantedTextCol}>
                                <Text style={styles.wantedName} numberOfLines={1}>
                                  {crim.name}
                                </Text>
                                <Text style={styles.wantedSub} numberOfLines={1}>
                                  {crim.offensesCount > 0
                                    ? `${crim.offensesCount} crime${crim.offensesCount > 1 ? 's' : ''} · ${crim.totalStolenFc} FC stolen`
                                    : `Suspected outlaw · Wallet ${crim.coins} FC`}
                                </Text>
                              </View>
                              <View
                                style={[
                                  styles.wantedStatusBadge,
                                  crim.isJailed === true
                                    ? styles.prisonCellBadge
                                    : crim.status === 'APPREHENDED'
                                      ? styles.wantedCaughtBadge
                                      : styles.wantedAtLargeBadge,
                                ]}
                              >
                                <Text
                                  style={
                                    crim.isJailed === true
                                      ? styles.prisonCellBadgeText
                                      : styles.wantedStatusText
                                  }
                                  numberOfLines={1}
                                >
                                  {crim.isJailed === true
                                    ? 'IN PRISON'
                                    : crim.status === 'APPREHENDED'
                                      ? 'CAUGHT'
                                      : 'AT LARGE'}
                                </Text>
                              </View>
                            </Pressable>
                          );
                        })}
                      </View>
                    )}
                  </View>

                  {resolvedCrimeReport.recentIncidents.length > 0 && (
                    <View style={styles.crimeCard}>
                      <Text style={styles.metaLabel}>
                        RECENT CRIME & ARREST DISPATCH ({resolvedCrimeReport.totalCrimes} TOTAL)
                      </Text>
                      <View style={styles.incidentList}>
                        {resolvedCrimeReport.recentIncidents
                          .slice(0, 5)
                          .map((inc) => (
                            <View key={inc.id} style={styles.incidentRow}>
                              <Text style={styles.incidentText}>
                                {inc.caught
                                  ? `Arrested: ${inc.officerName ?? 'Officer'} caught ${inc.criminalName} (recovered ${inc.recoveredFc} FC for ${inc.victimName})`
                                  : `Robbery: ${inc.criminalName} stole ${inc.stolenFc} FC from ${inc.victimName} — fled`}
                              </Text>
                            </View>
                          ))}
                      </View>
                    </View>
                  )}
                </View>
              )}

              {building.spriteKey === 'minehead' &&
                onOpenMiningExpeditions !== undefined && (
                  <Pressable
                    onPress={() => {
                      onClose();
                      onOpenMiningExpeditions();
                    }}
                    style={styles.primaryFullBtn}
                  >
                    <Text style={styles.primaryFullBtnText}>
                      Enter Echo Cave (Mining Expeditions)
                    </Text>
                  </Pressable>
                )}

              {isTownHall &&
                (governance.officeHolder === 'PLAYER' ? (
                  <Pressable
                    onPress={onOpenTownHall}
                    style={styles.primaryFullBtn}
                  >
                    <Text style={styles.primaryFullBtnText}>
                      Open Town Hall (Policy, Elections & Barracks)
                    </Text>
                  </Pressable>
                ) : (
                  <View style={styles.infoCard}>
                    <Text style={styles.metaLabel}>MAYOR OFFICE LOCKED</Text>
                    <Text style={styles.taglineText}>
                      {governance.officeHolderName} currently holds Town Hall.
                      Mayor policies and treasury decrees are locked while you
                      are out of office.
                    </Text>
                    {onOpenInterTownTrade !== undefined && (
                      <Pressable
                        onPress={onOpenInterTownTrade}
                        style={styles.primaryFullBtn}
                      >
                        <Text style={styles.primaryFullBtnText}>
                          Open Inter-Town Player Trade
                        </Text>
                      </Pressable>
                    )}
                  </View>
                ))}
            </ScrollView>
          ) : isTradePost ? (
            <View style={styles.shopWrap}>
              <MarketplaceAggregatorBoard
                playerCoins={
                  governance.officeHolder === 'PLAYER' && isPlayerMayor
                    ? (treasuryCoins ?? governance.townTreasuryFc)
                    : playerCoins
                }
                isPlayerMayor={
                  governance.officeHolder === 'PLAYER' && isPlayerMayor
                }
                liveConnected={liveConnected}
                season={season}
                winterPolicy={governance.winterPolicy}
                treasuryFc={treasuryCoins ?? governance.townTreasuryFc}
                onPurchaseCompleted={(purchase) => {
                  if (onAggregatedPurchaseCompleted !== undefined) {
                    onAggregatedPurchaseCompleted(purchase);

                    return;
                  }

                  onBuyShopItem(
                    purchase.iconKey,
                    purchase.displayName,
                    purchase.totalCostFc,
                    details.title
                  );
                }}
              />

              {isStore && onOpenOutlawHideout !== undefined && (
                <Pressable
                  onPress={() => {
                    onClose();
                    onOpenOutlawHideout({
                      buildingId: building.id,
                      title: details.title,
                      spriteKey: building.spriteKey,
                    });
                  }}
                  style={styles.heistLinkBtn}
                >
                  <Text style={styles.heistLinkBtnText}>
                    Plan {details.title} Heist (Outlaw)
                  </Text>
                </Pressable>
              )}
            </View>
          ) : (
            <View style={styles.shopWrap}>
              {(() => {
                const isMayorTreasuryBuyer =
                  governance.officeHolder === 'PLAYER' && isPlayerMayor;

                const effectiveBuyFundsFc = isMayorTreasuryBuyer
                  ? (treasuryCoins ?? governance.townTreasuryFc)
                  : playerCoins;

                return (
                  <>
                    <View style={styles.shopHeaderRow}>
                      <Text style={styles.sectionLabel}>AVAILABLE GOODS</Text>
                      <View style={styles.walletBadge}>
                        <Text style={styles.walletBadgeText}>
                          {isMayorTreasuryBuyer
                            ? `Treasury: ${effectiveBuyFundsFc} FC`
                            : `Pouch: ${playerCoins} FC`}
                        </Text>
                      </View>
                    </View>

                    <ScrollView
                      style={styles.shopScroll}
                      contentContainerStyle={styles.shopList}
                      nestedScrollEnabled
                      showsVerticalScrollIndicator
                    >
                      {shopListings.map((listing) => {
                        const isFiniteBakeryShelf =
                          building.spriteKey === 'bakery' &&
                          shopSupply !== null &&
                          onBuyShelfItem !== undefined;

                        const backendShelfId = clientIconToBackendItem(
                          listing.item.id
                        );

                        const shelfQty =
                          isFiniteBakeryShelf && backendShelfId !== null
                            ? (shopSupply.shelfStock[backendShelfId] ?? 0)
                            : null;

                        const effectiveUnitPriceFc =
                          isFiniteBakeryShelf &&
                          backendShelfId !== null &&
                          shelfPricesFc?.[backendShelfId] !== undefined
                            ? shelfPricesFc[backendShelfId]
                            : listing.unitPriceFc;

                        const isSoldOut = shelfQty !== null && shelfQty <= 0;

                        const canAfford =
                          !isSoldOut &&
                          effectiveBuyFundsFc >= effectiveUnitPriceFc;

                        return (
                          <View key={listing.item.id} style={styles.shopRow}>
                            <View style={styles.shopItemLeft}>
                              <View style={styles.iconFrame}>
                                <ShopItemSprite iconKey={listing.item.id} />
                              </View>
                              <View style={styles.shopItemText}>
                                <Text
                                  style={styles.shopItemName}
                                  numberOfLines={1}
                                >
                                  {listing.item.name}
                                </Text>
                                <Text style={styles.shopItemSub}>
                                  {effectiveUnitPriceFc} FC
                                  {shelfQty !== null
                                    ? shelfQty > 0
                                      ? ` · ×${shelfQty} on shelf`
                                      : ' · Sold out'
                                    : listing.isWinterSpike
                                      ? ' · Winter Spike'
                                      : listing.isSubsidized
                                        ? ' · Subsidized'
                                        : ''}
                                </Text>
                              </View>
                            </View>

                            <Pressable
                              disabled={!canAfford}
                              onPress={() => {
                                if (
                                  isFiniteBakeryShelf &&
                                  onBuyShelfItem !== undefined
                                ) {
                                  onBuyShelfItem(
                                    listing.item.id,
                                    listing.item.name
                                  );

                                  return;
                                }

                                onBuyShopItem(
                                  listing.item.id,
                                  listing.item.name,
                                  effectiveUnitPriceFc,
                                  details.title
                                );
                              }}
                              style={[
                                styles.buyBtn,
                                !canAfford && styles.btnDisabled,
                              ]}
                            >
                              <Text style={styles.buyBtnText}>
                                {isSoldOut ? 'Out' : 'Buy'}
                              </Text>
                            </Pressable>
                          </View>
                        );
                      })}
                    </ScrollView>
                  </>
                );
              })()}

              {isStore && onOpenOutlawHideout !== undefined && (
                <Pressable
                  onPress={() => {
                    onClose();
                    onOpenOutlawHideout({
                      buildingId: building.id,
                      title: details.title,
                      spriteKey: building.spriteKey,
                    });
                  }}
                  style={styles.heistLinkBtn}
                >
                  <Text style={styles.heistLinkBtnText}>
                    Plan {details.title} Heist (Outlaw)
                  </Text>
                </Pressable>
              )}
            </View>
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
    zIndex: 40,
    backgroundColor: WOOD_THEME.backdrop,
    justifyContent: 'center',
    alignItems: 'center',
    padding: 16,
  },
  sheet: {
    width: '100%',
    maxWidth: 440,
    maxHeight: '84%',
    overflow: 'hidden',
    backgroundColor: WOOD_THEME.sheetBg,
    borderRadius: 24,
    borderWidth: 3,
    borderColor: WOOD_THEME.sheetBorder,
    padding: 16,
    gap: 11,
  },
  scrollViewport: {
    flexGrow: 0,
    flexShrink: 1,
  },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 10,
  },
  headerTitleCol: {
    flex: 1,
    gap: 2,
  },
  eyebrow: {
    color: WOOD_THEME.inkMuted,
    fontSize: 10,
    fontWeight: '800',
    letterSpacing: 0.7,
  },
  title: {
    color: WOOD_THEME.inkHeading,
    fontSize: 18,
    fontWeight: '900',
  },
  closeBtn: {
    width: 38,
    height: 38,
    borderRadius: 11,
    backgroundColor: WOOD_THEME.closeBg,
    alignItems: 'center',
    justifyContent: 'center',
  },
  closeBtnText: {
    color: '#FFFFFF',
    fontSize: 14,
    fontWeight: '900',
  },
  taglineText: {
    color: WOOD_THEME.inkSecondary,
    fontSize: 12.5,
    lineHeight: 17,
    fontWeight: '600',
  },
  tabRow: {
    flexDirection: 'row',
    backgroundColor: WOOD_THEME.sheetDeepBg,
    borderRadius: 12,
    padding: 4,
    gap: 4,
  },
  tabPill: {
    flex: 1,
    minHeight: 38,
    borderRadius: 9,
    alignItems: 'center',
    justifyContent: 'center',
  },
  tabPillActive: {
    backgroundColor: WOOD_THEME.tabActiveBg,
    borderWidth: 1.5,
    borderColor: WOOD_THEME.tabActiveBorder,
  },
  tabPillText: {
    color: WOOD_THEME.inkSecondary,
    fontSize: 12,
    fontWeight: '800',
  },
  tabPillTextActive: {
    color: WOOD_THEME.inkPrimary,
  },
  scrollBody: {
    gap: 11,
    paddingBottom: 4,
  },
  infoCard: {
    backgroundColor: WOOD_THEME.cardBg,
    borderWidth: 1.5,
    borderColor: WOOD_THEME.cardBorder,
    borderRadius: 16,
    paddingHorizontal: 13,
    paddingVertical: 11,
    gap: 8,
  },
  metaRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    gap: 10,
  },
  metaLabel: {
    color: WOOD_THEME.inkMuted,
    fontSize: 10,
    fontWeight: '800',
    letterSpacing: 0.6,
  },
  metaValue: {
    flex: 1,
    textAlign: 'right',
    color: WOOD_THEME.inkPrimary,
    fontSize: 12.5,
    fontWeight: '800',
  },
  metaDivider: {
    height: 1,
    backgroundColor: WOOD_THEME.cardBorder,
  },
  sectionBlock: {
    gap: 7,
  },
  sectionLabel: {
    color: WOOD_THEME.inkMuted,
    fontSize: 10,
    fontWeight: '800',
    letterSpacing: 0.7,
  },
  occupantTextCol: {
    flexShrink: 1,
    gap: 1,
  },
  buildingThumbFrame: {
    width: 60,
    height: 60,
    borderRadius: 16,
    backgroundColor: WOOD_THEME.cardBg,
    borderWidth: 1.5,
    borderColor: WOOD_THEME.cardBorder,
    alignItems: 'center',
    justifyContent: 'center',
    overflow: 'hidden',
  },
  avatarCircle: {
    backgroundColor: WOOD_THEME.sheetDeepBg,
    borderWidth: 1.5,
    borderColor: WOOD_THEME.cardBorder,
    overflow: 'hidden',
  },
  ownerRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
  },
  ownerTextCol: {
    flex: 1,
    gap: 2,
  },
  ownerName: {
    color: WOOD_THEME.inkHeading,
    fontSize: 14,
    fontWeight: '900',
  },
  pricingCard: {
    backgroundColor: WOOD_THEME.cardBg,
    borderWidth: 1.5,
    borderColor: WOOD_THEME.cardBorder,
    borderRadius: 16,
    paddingHorizontal: 13,
    paddingVertical: 11,
    gap: 8,
  },
  pricingHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 8,
  },
  demandBadge: {
    backgroundColor: WOOD_THEME.sheetDeepBg,
    borderRadius: 999,
    paddingHorizontal: 8,
    paddingVertical: 3,
  },
  demandBadgeText: {
    color: WOOD_THEME.inkHeading,
    fontSize: 9.5,
    fontWeight: '900',
    letterSpacing: 0.4,
  },
  pricingHint: {
    color: WOOD_THEME.inkSecondary,
    fontSize: 11.5,
    fontWeight: '600',
  },
  stepperRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 8,
  },
  stepBtn: {
    minWidth: 72,
    minHeight: 40,
    borderRadius: 11,
    backgroundColor: WOOD_THEME.ctaWoodSoftBg,
    borderWidth: 1,
    borderColor: WOOD_THEME.cardBorder,
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: 12,
  },
  stepBtnText: {
    color: WOOD_THEME.inkHeading,
    fontSize: 13,
    fontWeight: '900',
  },
  priceCenterBox: {
    flex: 1,
    alignItems: 'center',
    gap: 1,
  },
  priceMarkupValue: {
    color: WOOD_THEME.inkHeading,
    fontSize: 17,
    fontWeight: '900',
  },
  priceMarkupSub: {
    color: WOOD_THEME.inkMuted,
    fontSize: 10.5,
    fontWeight: '700',
  },
  suggestBtn: {
    minHeight: 36,
    borderRadius: 10,
    backgroundColor: WOOD_THEME.sheetDeepBg,
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: 10,
  },
  suggestBtnText: {
    color: WOOD_THEME.inkPrimary,
    fontSize: 11.5,
    fontWeight: '800',
  },
  stockRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    paddingTop: 6,
    borderTopWidth: 1,
    borderTopColor: WOOD_THEME.cardBorder,
  },
  stockTextCol: {
    flex: 1,
    gap: 1,
  },
  stockName: {
    color: WOOD_THEME.inkHeading,
    fontSize: 12.5,
    fontWeight: '800',
  },
  stockSub: {
    color: WOOD_THEME.inkMuted,
    fontSize: 10.5,
    fontWeight: '600',
  },
  restockBtn: {
    backgroundColor: WOOD_THEME.ctaWoodSoftBg,
    borderRadius: 9,
    paddingHorizontal: 10,
    paddingVertical: 7,
  },
  restockBtnText: {
    color: WOOD_THEME.inkPrimary,
    fontSize: 11,
    fontWeight: '800',
  },
  workerList: {
    gap: 8,
  },
  workerTaskRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    backgroundColor: WOOD_THEME.cardBg,
    borderWidth: 1.5,
    borderColor: WOOD_THEME.cardBorder,
    borderRadius: 14,
    padding: 9,
  },
  workerMainTap: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 9,
  },
  sackBtn: {
    backgroundColor: '#FEE2E2',
    borderWidth: 1,
    borderColor: '#FCA5A5',
    borderRadius: 9,
    paddingHorizontal: 10,
    paddingVertical: 7,
  },
  sackBtnText: {
    color: '#991B1B',
    fontSize: 11,
    fontWeight: '800',
  },
  occupantName: {
    color: WOOD_THEME.inkHeading,
    fontSize: 13,
    fontWeight: '900',
  },
  occupantMeta: {
    color: WOOD_THEME.inkMuted,
    fontSize: 11,
    fontWeight: '700',
  },
  bankPanel: {
    gap: 10,
  },
  bankStatsRow: {
    flexDirection: 'row',
    gap: 8,
  },
  bankStatCard: {
    flex: 1,
    backgroundColor: WOOD_THEME.cardBg,
    borderWidth: 1.5,
    borderColor: WOOD_THEME.cardBorder,
    borderRadius: 14,
    padding: 11,
    gap: 2,
  },
  bankStatLabel: {
    color: WOOD_THEME.inkMuted,
    fontSize: 9.5,
    fontWeight: '800',
    letterSpacing: 0.6,
  },
  bankStatValue: {
    color: WOOD_THEME.inkHeading,
    fontSize: 15,
    fontWeight: '900',
  },
  bankStatHint: {
    color: WOOD_THEME.inkSecondary,
    fontSize: 10.5,
    fontWeight: '700',
  },
  bankActionsRow: {
    flexDirection: 'row',
    gap: 8,
  },
  bankActionBtn: {
    flex: 1,
    borderRadius: 12,
    paddingVertical: 12,
    alignItems: 'center',
    justifyContent: 'center',
  },
  bankDepositBtn: {
    backgroundColor: WOOD_THEME.ctaGreenBg,
  },
  bankBorrowBtn: {
    backgroundColor: WOOD_THEME.ctaWoodBg,
  },
  bankActionText: {
    color: WOOD_THEME.inkOnDark,
    fontSize: 13,
    fontWeight: '900',
  },
  primaryFullBtn: {
    backgroundColor: WOOD_THEME.ctaWoodBg,
    borderRadius: 12,
    paddingVertical: 12,
    alignItems: 'center',
  },
  primaryFullBtnText: {
    color: WOOD_THEME.inkOnDark,
    fontSize: 13,
    fontWeight: '900',
  },
  secondaryFullBtn: {
    backgroundColor: WOOD_THEME.ctaWoodSoftBg,
    borderWidth: 1.5,
    borderColor: WOOD_THEME.cardBorder,
    borderRadius: 12,
    paddingVertical: 10,
    alignItems: 'center',
  },
  secondaryFullBtnText: {
    color: WOOD_THEME.inkHeading,
    fontSize: 12.5,
    fontWeight: '800',
  },
  shopWrap: {
    gap: 9,
  },
  shopHeaderRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  walletBadge: {
    backgroundColor: WOOD_THEME.badgeGoldBg,
    borderWidth: 1,
    borderColor: WOOD_THEME.badgeGoldBorder,
    borderRadius: 999,
    paddingHorizontal: 10,
    paddingVertical: 3,
  },
  walletBadgeText: {
    color: WOOD_THEME.badgeGoldText,
    fontSize: 11.5,
    fontWeight: '900',
  },
  shopScroll: {
    maxHeight: 340,
  },
  shopList: {
    gap: 8,
    paddingBottom: 4,
  },
  shopRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    backgroundColor: WOOD_THEME.cardBg,
    borderWidth: 1.5,
    borderColor: WOOD_THEME.cardBorder,
    borderRadius: 14,
    paddingHorizontal: 11,
    paddingVertical: 9,
    gap: 10,
  },
  shopItemLeft: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
  },
  iconFrame: {
    width: 36,
    height: 36,
    borderRadius: 10,
    backgroundColor: WOOD_THEME.sheetDeepBg,
    borderWidth: 1,
    borderColor: WOOD_THEME.cardBorder,
    alignItems: 'center',
    justifyContent: 'center',
  },
  spriteBox: {
    overflow: 'hidden',
  },
  shopItemText: {
    flex: 1,
    gap: 1,
  },
  shopItemName: {
    color: WOOD_THEME.inkHeading,
    fontSize: 13.5,
    fontWeight: '800',
  },
  shopItemSub: {
    color: WOOD_THEME.inkSecondary,
    fontSize: 11.5,
    fontWeight: '700',
  },
  buyBtn: {
    backgroundColor: WOOD_THEME.ctaWoodBg,
    borderRadius: 10,
    paddingHorizontal: 15,
    paddingVertical: 8,
  },
  buyBtnText: {
    color: WOOD_THEME.inkOnDark,
    fontSize: 12.5,
    fontWeight: '900',
  },
  btnDisabled: {
    opacity: 0.45,
  },
  crimeSection: {
    gap: 10,
  },
  crimeCard: {
    backgroundColor: WOOD_THEME.cardBg,
    borderRadius: 14,
    borderWidth: 1.5,
    borderColor: WOOD_THEME.cardBorder,
    padding: 12,
    gap: 8,
  },
  crimeHeaderRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 8,
  },
  crimeHeaderTitle: {
    color: WOOD_THEME.inkHeading,
    fontSize: 13,
    fontWeight: '900',
  },
  crimeRateBig: {
    color: WOOD_THEME.inkPrimary,
    fontSize: 22,
    fontWeight: '900',
  },
  crimeBadge: {
    borderRadius: 8,
    paddingHorizontal: 9,
    paddingVertical: 4,
  },
  crimeBadgeSafe: {
    backgroundColor: '#DCFCE7',
  },
  crimeBadgeWatch: {
    backgroundColor: '#FEF3C7',
  },
  crimeBadgeAlert: {
    backgroundColor: '#FEE2E2',
  },
  crimeBadgeText: {
    fontSize: 11,
    fontWeight: '900',
    color: WOOD_THEME.inkPrimary,
  },
  crimeTrack: {
    height: 8,
    borderRadius: 4,
    backgroundColor: WOOD_THEME.progressTrack,
    overflow: 'hidden',
  },
  crimeFill: {
    height: '100%',
    borderRadius: 4,
  },
  crimeStatsRow: {
    flexDirection: 'row',
    gap: 8,
  },
  crimeStatPill: {
    flex: 1,
    backgroundColor: WOOD_THEME.sheetDeepBg,
    borderRadius: 10,
    paddingVertical: 7,
    paddingHorizontal: 8,
    alignItems: 'center',
  },
  crimeStatLabel: {
    fontSize: 9.5,
    fontWeight: '800',
    color: WOOD_THEME.inkMuted,
  },
  crimeStatValue: {
    fontSize: 14,
    fontWeight: '900',
    color: WOOD_THEME.inkPrimary,
  },
  crimeScaleHint: {
    fontSize: 11,
    fontWeight: '600',
    color: WOOD_THEME.inkSecondary,
  },
  crimeSubText: {
    fontSize: 11.5,
    fontWeight: '700',
    color: WOOD_THEME.inkSecondary,
  },
  crimeCleanText: {
    fontSize: 12,
    fontWeight: '700',
    color: '#2F7D32',
  },
  wantedList: {
    gap: 7,
  },
  wantedRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 9,
    backgroundColor: WOOD_THEME.sheetDeepBg,
    borderRadius: 11,
    paddingHorizontal: 9,
    paddingVertical: 8,
    borderWidth: 1,
    borderColor: WOOD_THEME.cardBorder,
  },
  wantedTextCol: {
    flex: 1,
    minWidth: 0,
    gap: 1,
  },
  wantedName: {
    fontSize: 13,
    fontWeight: '800',
    color: WOOD_THEME.inkPrimary,
  },
  wantedSub: {
    fontSize: 11,
    fontWeight: '600',
    color: WOOD_THEME.inkSecondary,
  },
  wantedStatusBadge: {
    borderRadius: 7,
    paddingHorizontal: 7,
    paddingVertical: 3,
  },
  wantedAtLargeBadge: {
    backgroundColor: '#FEE2E2',
  },
  wantedCaughtBadge: {
    backgroundColor: '#DCFCE7',
  },
  prisonCellBadge: {
    backgroundColor: WOOD_THEME.ctaDangerSoftBg,
    borderWidth: 1,
    borderColor: WOOD_THEME.ctaDangerBg,
  },
  prisonCellBadgeText: {
    fontSize: 10,
    fontWeight: '900',
    color: WOOD_THEME.ctaDangerText,
  },
  wantedStatusText: {
    fontSize: 10,
    fontWeight: '900',
    color: WOOD_THEME.inkPrimary,
  },
  incidentList: {
    gap: 6,
  },
  incidentRow: {
    backgroundColor: WOOD_THEME.sheetDeepBg,
    borderRadius: 8,
    paddingHorizontal: 9,
    paddingVertical: 6,
  },
  incidentText: {
    fontSize: 11,
    fontWeight: '600',
    color: WOOD_THEME.inkPrimary,
  },
  heistLinkBtn: {
    backgroundColor: '#3E3554',
    borderRadius: 11,
    paddingVertical: 10,
    alignItems: 'center',
  },
  heistLinkBtnText: {
    fontSize: 12.5,
    fontWeight: '900',
    color: '#FDE68A',
  },
  autoBuyPill: {
    borderRadius: 999,
    paddingHorizontal: 10,
    paddingVertical: 4,
    borderWidth: 1,
  },
  autoBuyPillOn: {
    backgroundColor: WOOD_THEME.ctaGoldBg,
    borderColor: WOOD_THEME.ctaGoldBorder,
  },
  autoBuyPillOff: {
    backgroundColor: WOOD_THEME.tabInactiveBg,
    borderColor: WOOD_THEME.cardBorder,
  },
  autoBuyPillText: {
    fontSize: 10.5,
    fontWeight: '900',
  },
  autoBuyPillTextOn: {
    color: WOOD_THEME.inkOnDark,
  },
  autoBuyPillTextOff: {
    color: WOOD_THEME.inkSecondary,
  },
  haltedBanner: {
    backgroundColor: WOOD_THEME.ctaDangerSoftBg,
    borderWidth: 1,
    borderColor: WOOD_THEME.ctaDangerBg,
    borderRadius: 9,
    paddingHorizontal: 9,
    paddingVertical: 6,
  },
  haltedBannerText: {
    fontSize: 11,
    fontWeight: '800',
    color: WOOD_THEME.ctaDangerText,
  },
  pressedScale: {
    transform: [{ scale: 0.96 }],
  },
  upgradeCard: {
    backgroundColor: WOOD_THEME.cardHighlightBg,
    borderRadius: 14,
    borderWidth: 1.5,
    borderColor: WOOD_THEME.sheetInnerBorder,
    padding: 12,
    gap: 9,
  },
  upgradeHeaderRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 8,
  },
  upgradeTitleWrap: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
  },
  upgradeBadgeRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
  },
  tierBadgePill: {
    backgroundColor: WOOD_THEME.badgeGoldBg,
    borderWidth: 1,
    borderColor: WOOD_THEME.badgeGoldBorder,
    borderRadius: 999,
    paddingHorizontal: 9,
    paddingVertical: 3,
  },
  tierBadgeText: {
    color: WOOD_THEME.badgeGoldText,
    fontSize: 11,
    fontWeight: '900',
  },
  visitorPill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    backgroundColor: WOOD_THEME.badgeIceBg,
    borderWidth: 1,
    borderColor: WOOD_THEME.badgeIceBorder,
    borderRadius: 999,
    paddingHorizontal: 8,
    paddingVertical: 3,
  },
  visitorPillText: {
    color: WOOD_THEME.badgeIceText,
    fontSize: 10.5,
    fontWeight: '800',
  },
  upgradeNextBlock: {
    gap: 8,
  },
  upgradeStatRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 6,
  },
  upgradeStatPill: {
    backgroundColor: WOOD_THEME.cardBg,
    borderWidth: 1,
    borderColor: WOOD_THEME.cardBorder,
    borderRadius: 8,
    paddingHorizontal: 8,
    paddingVertical: 4,
  },
  upgradeStatValue: {
    color: WOOD_THEME.inkHeading,
    fontSize: 11,
    fontWeight: '800',
  },
  upgradeCtaBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 7,
    backgroundColor: WOOD_THEME.ctaWoodBg,
    borderRadius: 10,
    paddingVertical: 11,
    paddingHorizontal: 12,
  },
  upgradeCtaBtnText: {
    color: WOOD_THEME.inkOnDark,
    fontSize: 12.5,
    fontWeight: '900',
  },
  upgradeShortfallHint: {
    color: WOOD_THEME.ctaDangerText,
    fontSize: 11,
    fontWeight: '700',
  },
  upgradingActiveBlock: {
    gap: 8,
  },
  upgradingStatusRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 8,
  },
  upgradingStatusText: {
    color: WOOD_THEME.inkHeading,
    fontSize: 12,
    fontWeight: '800',
  },
  upgradingPctText: {
    color: WOOD_THEME.ctaGoldBorder,
    fontSize: 12,
    fontWeight: '900',
  },
  upgradeProgressTrack: {
    height: 8,
    borderRadius: 4,
    backgroundColor: WOOD_THEME.progressTrack,
    overflow: 'hidden',
  },
  upgradeProgressFill: {
    height: '100%',
    borderRadius: 4,
    backgroundColor: WOOD_THEME.ctaGoldBg,
  },
  rushCtaBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
    backgroundColor: WOOD_THEME.ctaGoldBg,
    borderWidth: 1.5,
    borderColor: WOOD_THEME.ctaGoldBorder,
    borderRadius: 10,
    paddingVertical: 10,
    paddingHorizontal: 12,
  },
  rushCtaBtnText: {
    color: WOOD_THEME.inkPrimary,
    fontSize: 12.5,
    fontWeight: '900',
  },
  maxTierBlock: {
    gap: 8,
  },
  maxTierPill: {
    alignSelf: 'flex-start',
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    backgroundColor: WOOD_THEME.badgeGoldBg,
    borderWidth: 1,
    borderColor: WOOD_THEME.badgeGoldBorder,
    borderRadius: 999,
    paddingHorizontal: 10,
    paddingVertical: 4,
  },
  maxTierPillText: {
    color: WOOD_THEME.badgeGoldText,
    fontSize: 11,
    fontWeight: '900',
  },
});
