import { Image } from 'expo-image';
import { memo, useMemo, useState } from 'react';
import {
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  View,
} from 'react-native';

import { MarketOrderBoard } from '@/components/town/market-order-board';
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
  claimBusinessPassiveProfit,
  computeOfferedPlayerWage,
  describeWorkerLiveTask,
  loadBusinessLedger,
  PAYDAY_CYCLE_HOURS,
  restockBusinessRawMaterial,
  sackBusinessWorker,
  updateBusinessWageMarkup,
} from '@/game/business-payroll';
import { loadPlayerCreditReport } from '@/game/credit-bank';
import { getPouchQty, type PouchEntry } from '@/game/economy-engine';
import {
  computeTownLaborMarket,
  getPrimaryRoleForBuilding,
} from '@/game/labor-market';
import {
  type GameIconKey,
  ICON_ATLAS_FRAMES,
  ICON_ATLAS_HEIGHT,
  ICON_ATLAS_WIDTH,
  ICON_CELL_SIZE,
} from '@/game/icon-atlas';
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
import type {
  StoredValleyBuilding,
  TownBuildingSpriteKey,
} from '@/game/valley-zones';
import { getBuildingConstructionProgress } from '@/game/valley-zones';
import type {
  MarketOrderSide,
  ServerBusinessLedgerPayload,
  ServerNpcCottageLeasePayload,
  TownCrimeReportPayload,
  TownSocialSnapshotPayload,
} from '@/lib/anvil-live-sync';
import {
  VILLAGER_ATLAS_HEIGHT,
  VILLAGER_ATLAS_WIDTH,
  VILLAGER_CELL_SIZE,
  VILLAGER_ROLE_LABEL,
  VILLAGER_ROLE_ROW,
  type VillagerRoleKey,
} from '@/game/villager-atlas';

const ICONS_ATLAS_SOURCE = require('@/assets/resource-asset/compiled/icons-atlas.webp');
const WINTER_TOWN_ATLAS_SOURCE = require('@/assets/game_asset/compiled/town-atlas.webp');
const SUMMER_TOWN_ATLAS_SOURCE = require('@/assets/game_asset/compiled/town-atlas-summer.webp');
const VILLAGERS_ATLAS_SOURCE = require('@/assets/villager-asset/compiled/villagers-atlas.webp');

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
  readonly playerCoins: number;
  readonly pouchEntries?: readonly PouchEntry[];
  readonly playerOccupation?: VillagerRoleKey;
  readonly creditSyncVersion: number;
  readonly socialSnapshot?: TownSocialSnapshotPayload | null;
  readonly crimeReport?: TownCrimeReportPayload | null;
  readonly serverBusiness?: ServerBusinessLedgerPayload | null;
  readonly serverCottageLease?: ServerNpcCottageLeasePayload | null;
  readonly readOnlyScoutMode?: boolean;
  readonly onHireWorker?: (buildingId: string, npcId: string) => void;
  readonly onFireWorker?: (buildingId: string, npcId: string) => void;
  readonly onClaimServerProfit?: (buildingId: string) => void;
  readonly onBuildPersonalBusiness?: (
    buildingKind:
      | 'COTTAGE'
      | 'BAKERY'
      | 'SAWMILL'
      | 'MARKET_STALL'
      | 'BLACKSMITH'
      | 'GREENHOUSE'
      | 'LIVESTOCK_RANCH'
      | 'ICE_TRAP'
      | 'WATCHTOWER'
      | 'SNOWBALL_CATAPULT'
      | 'BARRACKS'
  ) => void;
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
  readonly onClose: () => void;
}

const BUILDER_CATALOG: readonly {
  readonly kind:
    | 'COTTAGE'
    | 'BAKERY'
    | 'SAWMILL'
    | 'MARKET_STALL'
    | 'BLACKSMITH'
    | 'GREENHOUSE'
    | 'LIVESTOCK_RANCH'
    | 'ICE_TRAP'
    | 'WATCHTOWER'
    | 'SNOWBALL_CATAPULT'
    | 'BARRACKS';
  readonly label: string;
  readonly costFc: number;
  readonly durationLabel: string;
  readonly description: string;
}[] = [
  {
    kind: 'COTTAGE',
    label: 'Personal Cottage',
    costFc: 75,
    durationLabel: '45s build',
    description: 'Your own home (required for marriage & family)',
  },
  {
    kind: 'BAKERY',
    label: 'Personal Bakery',
    costFc: 85,
    durationLabel: '55s build',
    description: 'Bake artisan bread & hire your own staff',
  },
  {
    kind: 'SAWMILL',
    label: 'Personal Sawmill',
    costFc: 90,
    durationLabel: '60s build',
    description: 'Mill timber into planks & earn owner profits',
  },
  {
    kind: 'MARKET_STALL',
    label: 'Personal Market Stall',
    costFc: 95,
    durationLabel: '65s build',
    description: 'Trade goods & keep net profits after tax',
  },
  {
    kind: 'BLACKSMITH',
    label: 'Personal Forge',
    costFc: 110,
    durationLabel: '75s build',
    description: 'Smelt ore into ingots & forge tools',
  },
  {
    kind: 'GREENHOUSE',
    label: 'Sun Glass Greenhouse',
    costFc: 115,
    durationLabel: '65s build',
    description: 'Grow 11 crops year-round through Winter & Summer',
  },
  {
    kind: 'LIVESTOCK_RANCH',
    label: 'Livestock Homestead',
    costFc: 130,
    durationLabel: '70s build',
    description: 'Rear Chickens, Cows, Sheep & Bees for produce',
  },
  {
    kind: 'ICE_TRAP',
    label: 'Defense · Frost Ice Trap',
    costFc: 75,
    durationLabel: '35s build',
    description: 'Perimeter snare that damages invading raiders',
  },
  {
    kind: 'WATCHTOWER',
    label: 'Defense · Garrison Watchtower',
    costFc: 120,
    durationLabel: '55s build',
    description: 'Long-range tower that fires arrows at enemy raiders',
  },
  {
    kind: 'SNOWBALL_CATAPULT',
    label: 'Defense · Snowball Catapult',
    costFc: 165,
    durationLabel: '65s build',
    description: 'Heavy siege launcher that batters enemy warbands',
  },
  {
    kind: 'BARRACKS',
    label: 'Defense · Watch Barracks',
    costFc: 180,
    durationLabel: '75s build',
    description: 'Adds +2 Defender Guards during enemy town raids',
  },
];

type BuildingCardTab = 'OVERVIEW' | 'SHOP' | 'INTRA_MARKET';

function ShopItemSprite({ iconKey }: { readonly iconKey: GameIconKey }) {
  const frame = ICON_ATLAS_FRAMES[iconKey];
  const size = 30;
  const scale = size / ICON_CELL_SIZE;

  return (
    <View style={[styles.spriteBox, { width: size, height: size }]}>
      <Image
        source={ICONS_ATLAS_SOURCE}
        cachePolicy="memory"
        contentFit="fill"
        style={{
          position: 'absolute',
          width: ICON_ATLAS_WIDTH * scale,
          height: ICON_ATLAS_HEIGHT * scale,
          left: -frame.x * scale,
          top: -frame.y * scale,
        }}
      />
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

  const frame = isSummer
    ? TOWN_SUMMER_ATLAS_FRAMES[spriteKey]
    : TOWN_ATLAS_FRAMES[spriteKey];

  const atlasW = isSummer ? TOWN_SUMMER_ATLAS_WIDTH : TOWN_ATLAS_WIDTH;
  const atlasH = isSummer ? TOWN_SUMMER_ATLAS_HEIGHT : TOWN_ATLAS_HEIGHT;
  const boxSize = 54;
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
  playerCoins,
  pouchEntries = [],
  playerOccupation = 'citizen',
  creditSyncVersion,
  socialSnapshot,
  crimeReport = null,
  serverBusiness,
  serverCottageLease = null,
  readOnlyScoutMode = false,
  onHireWorker,
  onFireWorker,
  onClaimServerProfit,
  onBuildPersonalBusiness,
  onSelectResident,
  onSwitchPlayerOccupation,
  onWorkOccupationShift,
  onCollectCottageRent,
  onRestockBusiness,
  onClaimBusinessProfit,
  onSackWorker,
  onBuyShopItem,
  onQuickBankDeposit,
  onQuickBankBorrow,
  onOpenFullBank,
  onOpenTownHall,
  onOpenMiningExpeditions,
  onOpenOutlawHideout,
  onOpenHospital,
  activeTownId = 'town_1',
  liveConnected = false,
  onMarketItemEscrowed,
  onMarketCoinsEscrowed,
  onMarketOrderCancelled,
  onMarketOrderFulfilled,
  onOpenInterTownTrade,
  onClose,
}: BuildingFocusCardProps) {
  const [openedAtMs] = useState<number>(() => Date.now());

  const details = useMemo(
    () =>
      resolveBuildingDetails(
        building,
        allBuildings,
        villagers,
        governance.officeHolder === 'PLAYER'
          ? 'Koda (You)'
          : governance.officeHolderName
      ),
    [
      building,
      allBuildings,
      villagers,
      governance.officeHolder,
      governance.officeHolderName,
    ]
  );

  const [bizLedger, setBizLedger] = useState(() =>
    loadBusinessLedger(building)
  );

  const isCottage = building.spriteKey === 'cottage';

  const [cottageRental, setCottageRental] = useState(() =>
    loadCottageRental(building.id, details.meta.dailyRentFc)
  );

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

  const playerWageOffer = useMemo(
    () =>
      computeOfferedPlayerWage(building, details.ownerVillager, bizLedger),
    [building, details.ownerVillager, bizLedger]
  );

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
  const quickBorrowAmt = Math.min(100, creditReport.availableCreditFc);
  const canBorrow = quickBorrowAmt >= 10;

  if (readOnlyScoutMode) {
    const hasServerBiz =
      serverBusiness !== undefined && serverBusiness !== null;

    const ownerLabel = hasServerBiz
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
                    ? `Shop (${shopListings.length})`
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
              contentContainerStyle={styles.scrollBody}
              showsVerticalScrollIndicator={false}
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
              contentContainerStyle={styles.scrollBody}
              showsVerticalScrollIndicator={false}
            >
              <View style={styles.infoCard}>
                <View style={styles.ownerRow}>
                  <VillagerAvatarThumb
                    roleRow={
                      isPlayerOwnedBusiness ||
                      (isCottage && cottageRental.playerOwned)
                        ? VILLAGER_ROLE_ROW.hero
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
                        ? cottageRental.playerOwned
                          ? 'Koda (You · Homeowner)'
                          : socialSnapshot?.constructions.find(
                                (c) => c.id === building.id
                              )?.ownerName !== undefined
                            ? `${
                                socialSnapshot.constructions.find(
                                  (c) => c.id === building.id
                                )?.ownerName ?? ''
                              } (Homeowner)`
                            : details.ownerDisplay
                        : isPlayerOwnedBusiness
                          ? `${serverBusiness?.ownerName ?? 'Koda'} (You)`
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
                              🏗️ {Math.round(buildProgress * 100)}%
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
                              💍 {marriedCouple.partnerAName} &{' '}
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
                              🐣 {houseKids.map((k) => k.childName).join(', ')}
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
                  <View style={styles.pricingCard}>
                    <View style={styles.pricingHeader}>
                      <Text style={styles.metaLabel}>
                        BUILD PERSONAL PROPERTY (YOUR COINS: {playerCoins} FC)
                      </Text>
                      <View style={styles.demandBadge}>
                        <Text style={styles.demandBadgeText}>BUILD</Text>
                      </View>
                    </View>
                    <Text style={styles.pricingHint}>
                      Commission the Builder Camp using your own Frost Coins to
                      construct a home or business you personally own. All build
                      payments go into the Builder Camp vault (1 camp per town,
                      max 5 builders).
                    </Text>
                    {BUILDER_CATALOG.map((item) => {
                      const canAfford = playerCoins >= item.costFc;

                      return (
                        <Pressable
                          key={item.kind}
                          disabled={!canAfford}
                          onPress={() => {
                            onBuildPersonalBusiness(item.kind);
                            onClose();
                          }}
                          style={[
                            styles.suggestBtn,
                            !canAfford && styles.btnDisabled,
                          ]}
                        >
                          <Text style={styles.suggestBtnText}>
                            Build {item.label} · {item.costFc} FC ·{' '}
                            {item.durationLabel}
                          </Text>
                        </Pressable>
                      );
                    })}
                  </View>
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
                  playerOwned: cottageRental.playerOwned,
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
                      {rentalSummary.rentPerTenantFc} FC / {PAYDAY_CYCLE_HOURS}h
                      per tenant
                    </Text>
                    <Text style={styles.pricingHint}>
                      {rentalSummary.effectiveTenants > 0
                        ? `${rentalSummary.effectiveTenants} renting tenant${rentalSummary.effectiveTenants === 1 ? '' : 's'} paying ${rentalSummary.totalCycleRentFc} FC total${rentalSummary.badgeLabel === 'TOWN HALL' || (!cottageRental.playerOwned && !building.id.startsWith('npc_bld_')) ? ' → Town Treasury' : ''} (auto-deducted every ${PAYDAY_CYCLE_HOURS}h).`
                        : cottageRental.playerOwned
                          ? 'No tenants yet — list this cottage for rent below to earn automatic Frost Coins.'
                          : 'Currently owner-occupied or vacant (0 FC rent collected).'}
                    </Text>

                    {cottageRental.playerOwned && !readOnlyScoutMode && (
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
                              Rent / {PAYDAY_CYCLE_HOURS}h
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
                          onPress={() => {
                            setCottageRental(
                              updateCottageRental(
                                building.id,
                                { rentedOut: !cottageRental.rentedOut },
                                details.meta.dailyRentFc
                              )
                            );
                          }}
                          style={styles.suggestBtn}
                        >
                          <Text style={styles.suggestBtnText}>
                            {cottageRental.rentedOut
                              ? 'Pause Rental Listing (Keep Personal)'
                              : 'Rent Out Cottage to Citizens'}
                          </Text>
                        </Pressable>

                        {cottageRental.rentedOut &&
                          onCollectCottageRent !== undefined && (
                            <Pressable
                              accessibilityRole="button"
                              onPress={() => {
                                onCollectCottageRent(
                                  building.id,
                                  cottageRental.rentPerTenantFc,
                                  Math.max(1, rentalSummary.effectiveTenants),
                                  details.title
                                );
                              }}
                              style={styles.primaryFullBtn}
                            >
                              <Text style={styles.primaryFullBtnText}>
                                Collect Rent (+{rentalSummary.totalCycleRentFc}{' '}
                                FC)
                              </Text>
                            </Pressable>
                          )}
                      </>
                    )}
                  </View>
                );
              })()}

              {!isCottage &&
                serverBusiness !== null &&
                serverBusiness !== undefined && (
                <View style={styles.pricingCard}>
                  <View style={styles.pricingHeader}>
                    <Text style={styles.metaLabel}>
                      OWNER-CONTROLLED STAFF ({serverBusiness.workerNpcIds.length}/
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

                  {!canManageServerBiz ? (
                    <Text style={styles.pricingHint}>
                      {serverBusiness.ownerType === 'NPC'
                        ? `Owned by ${serverBusiness.ownerName}. Only the business owner can hire or dismiss workers here.`
                        : `Operated by ${details.ownerDisplay}. Only businesses you personally own allow hiring or sacking staff.`}
                    </Text>
                  ) : (
                    <>
                      {serverBusiness.claimableProfitFc > 0 &&
                        onClaimServerProfit !== undefined && (
                          <Pressable
                            onPress={() => {
                              onClaimServerProfit(serverBusiness.buildingId);
                            }}
                            style={styles.suggestBtn}
                          >
                            <Text style={styles.suggestBtnText}>
                              Claim +{serverBusiness.claimableProfitFc} FC Legacy Profit
                            </Text>
                          </Pressable>
                        )}

                      {onHireWorker !== undefined &&
                        serverBusiness.workerNpcIds.length <
                          (serverBusiness.maxWorkers ??
                            (building.spriteKey === 'builderShop' ? 5 : 8)) && (
                          <View style={styles.stepperRow}>
                            {villagers
                              .filter(
                                (v) =>
                                  !serverBusiness.workerNpcIds.includes(v.id)
                              )
                              .slice(0, 3)
                              .map((cand) => (
                                <Pressable
                                  key={cand.id}
                                  onPress={() => {
                                    onHireWorker(
                                      serverBusiness.buildingId,
                                      cand.id
                                    );
                                  }}
                                  style={styles.stepBtn}
                                >
                                  <Text style={styles.stepBtnText}>
                                    Hire {cand.name}
                                  </Text>
                                </Pressable>
                              ))}
                          </View>
                        )}

                      {onFireWorker !== undefined &&
                        serverBusiness.workerNpcIds.length > 0 && (
                          <View style={styles.stepperRow}>
                            {serverBusiness.workerNpcIds
                              .slice(0, 3)
                              .map((wid) => {
                                const wVil = villagers.find(
                                  (v) => v.id === wid
                                );

                                return (
                                  <Pressable
                                    key={wid}
                                    onPress={() => {
                                      onFireWorker(
                                        serverBusiness.buildingId,
                                        wid
                                      );
                                    }}
                                    style={styles.stepBtn}
                                  >
                                    <Text style={styles.stepBtnText}>
                                      Dismiss {wVil?.name ?? 'Worker'}
                                    </Text>
                                  </Pressable>
                                );
                              })}
                          </View>
                        )}
                    </>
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
                          SHOP FINANCIALS ({PAYDAY_CYCLE_HOURS}H CYCLE)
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

              {buildingRole !== null && thisBuildingJobSlot !== null && (
                <View style={styles.pricingCard}>
                  <View style={styles.pricingHeader}>
                    <Text style={styles.metaLabel}>EMPLOYMENT & JOBS</Text>
                    <View style={styles.demandBadge}>
                      <Text style={styles.demandBadgeText}>
                        {thisBuildingJobSlot.openSlots > 0
                          ? `${thisBuildingJobSlot.openSlots} OPEN SLOT`
                          : laborMarket.freeJobSwitchingOpen
                            ? 'OPEN SWITCHING'
                            : 'STAFFED'}
                      </Text>
                    </View>
                  </View>
                  <Text style={styles.pricingHint}>
                    {laborMarket.regimeLabel} · Your Role:{' '}
                    {VILLAGER_ROLE_LABEL[playerOccupation]}
                  </Text>
                  {playerWageOffer !== null && (
                    <Text style={styles.pricingHint}>
                      Pay Offer: {playerWageOffer.wagePerCycleFc} FC /{' '}
                      {PAYDAY_CYCLE_HOURS}h · {playerWageOffer.tierLabel} —{' '}
                      {playerWageOffer.reason}
                    </Text>
                  )}
                  {governance.officeHolder === 'PLAYER' &&
                    playerOccupation !== buildingRole &&
                    buildingRole !== 'citizen' && (
                      <Text style={styles.pricingHint}>
                        Taking a full-time occupation steps down from Mayor
                        office so you work as {thisBuildingJobSlot.roleLabel}.
                      </Text>
                    )}
                  {playerOccupation === buildingRole &&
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
                        Work {thisBuildingJobSlot.roleLabel} Shift (Earn Wage &
                        Goods)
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
                          {playerOccupation === buildingRole
                            ? `Working here as ${thisBuildingJobSlot.roleLabel}`
                            : `Switch Occupation to ${thisBuildingJobSlot.roleLabel}`}
                        </Text>
                      </Pressable>
                    )
                  )}
                </View>
              )}

              {prodSpec !== undefined && (
                <View style={styles.pricingCard}>
                  <View style={styles.pricingHeader}>
                    <Text style={styles.metaLabel}>
                      RAW MATERIAL STOCKPILE
                    </Text>
                    <View style={styles.demandBadge}>
                      <Text style={styles.demandBadgeText}>
                        PRODUCES {prodSpec.outputLabel.toUpperCase()}
                      </Text>
                    </View>
                  </View>
                  {prodSpec.supplierRole !== null && (
                    <Text style={styles.pricingHint}>
                      Hybrid supply: employs in-house{' '}
                      {VILLAGER_ROLE_LABEL[prodSpec.supplierRole]} or buys from
                      Market & Player.
                    </Text>
                  )}
                  {prodSpec.inputs.length === 0 ? (
                    <Text style={styles.pricingHint}>
                      Year-round natural harvesting — no raw input required.
                    </Text>
                  ) : (
                    prodSpec.inputs.map((req) => {
                      const inStock = bizLedger.stockpile[req.itemId] ?? 0;
                      const playerHas = getPouchQty(pouchEntries, req.itemId);

                      return (
                        <View key={req.itemId} style={styles.stockRow}>
                          <ShopItemSprite iconKey={req.itemId} />
                          <View style={styles.stockTextCol}>
                            <Text style={styles.stockName}>
                              {req.label} ({inStock} stored)
                            </Text>
                            <Text style={styles.stockSub}>
                              Needs {req.qtyPerCycle} per {PAYDAY_CYCLE_HOURS}h
                              cycle · You have {playerHas}
                            </Text>
                          </View>
                          {onRestockBusiness !== undefined && (
                            <Pressable
                              accessibilityRole="button"
                              accessibilityLabel={`Sell 1 ${req.label} to ${details.title}`}
                              disabled={playerHas < 1}
                              onPress={() => {
                                const res = restockBusinessRawMaterial(
                                  building,
                                  req.itemId,
                                  1
                                );

                                setBizLedger(res.nextLedger);
                                onRestockBusiness(
                                  req.itemId,
                                  1,
                                  res.payoutFc,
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
                      EMPLOYER PAYROLL ({PAYDAY_CYCLE_HOURS}H CYCLE)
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
                        Wage / {PAYDAY_CYCLE_HOURS}h (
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
                    <Pressable
                      accessibilityRole="button"
                      accessibilityLabel={`Claim ${bizLedger.claimableProfitFc} FC passive profit`}
                      disabled={bizLedger.claimableProfitFc <= 0}
                      onPress={() => {
                        const res = claimBusinessPassiveProfit(building);

                        setBizLedger(res.nextLedger);

                        if (res.claimedFc > 0) {
                          onClaimBusinessProfit?.(res.claimedFc, details.title);
                        }
                      }}
                      style={[
                        styles.primaryFullBtn,
                        bizLedger.claimableProfitFc <= 0 && styles.btnDisabled,
                      ]}
                    >
                      <Text style={styles.primaryFullBtnText}>
                        {bizLedger.claimableProfitFc > 0
                          ? `Claim Passive Profit (+${bizLedger.claimableProfitFc} FC)`
                          : `Passive Profit Ready Every ${PAYDAY_CYCLE_HOURS}h (Last: ${bizLedger.lastNetProfitFc} FC)`}
                      </Text>
                    </Pressable>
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
          ) : (
            <View style={styles.shopWrap}>
              <View style={styles.shopHeaderRow}>
                <Text style={styles.sectionLabel}>AVAILABLE GOODS</Text>
                <View style={styles.walletBadge}>
                  <Text style={styles.walletBadgeText}>
                    Pouch: {playerCoins} FC
                  </Text>
                </View>
              </View>

              <ScrollView
                style={styles.shopScroll}
                contentContainerStyle={styles.shopList}
                showsVerticalScrollIndicator={false}
              >
                {shopListings.map((listing) => {
                  const canAfford = playerCoins >= listing.unitPriceFc;

                  return (
                    <View key={listing.item.id} style={styles.shopRow}>
                      <View style={styles.shopItemLeft}>
                        <View style={styles.iconFrame}>
                          <ShopItemSprite iconKey={listing.item.id} />
                        </View>
                        <View style={styles.shopItemText}>
                          <Text style={styles.shopItemName} numberOfLines={1}>
                            {listing.item.name}
                          </Text>
                          <Text style={styles.shopItemSub}>
                            {listing.unitPriceFc} FC
                            {listing.isWinterSpike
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
                          onBuyShopItem(
                            listing.item.id,
                            listing.item.name,
                            listing.unitPriceFc,
                            details.title
                          );
                        }}
                        style={[
                          styles.buyBtn,
                          !canAfford && styles.btnDisabled,
                        ]}
                      >
                        <Text style={styles.buyBtnText}>Buy</Text>
                      </Pressable>
                    </View>
                  );
                })}
              </ScrollView>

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
    backgroundColor: WOOD_THEME.sheetBg,
    borderRadius: 24,
    borderWidth: 3,
    borderColor: WOOD_THEME.sheetBorder,
    padding: 16,
    gap: 11,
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
    maxHeight: 280,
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
});
