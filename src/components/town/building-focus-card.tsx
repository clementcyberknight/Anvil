import { Image } from 'expo-image';
import { useMemo, useState } from 'react';
import {
  Modal,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  View,
} from 'react-native';

import { WOOD_THEME } from '@/components/town/wood-theme';
import {
  BANK_SAVINGS_INTEREST_PCT,
  buildBuildingShopListings,
  computeBuildingSupplyDemandSignal,
  loadBuildingPriceMarkupPct,
  resolveBuildingDetails,
  saveBuildingPriceMarkupPct,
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
import type { Season } from '@/game/types';
import type {
  StoredValleyBuilding,
  TownBuildingSpriteKey,
} from '@/game/valley-zones';
import { getBuildingConstructionProgress } from '@/game/valley-zones';
import type { TownSocialSnapshotPayload } from '@/lib/anvil-live-sync';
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
  readonly onSelectResident: (villagerIndex: number) => void;
  readonly onSwitchPlayerOccupation?: (
    role: VillagerRoleKey,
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
  readonly onClose: () => void;
}

type BuildingCardTab = 'OVERVIEW' | 'SHOP';

function ShopItemSprite({ iconKey }: { readonly iconKey: GameIconKey }) {
  const frame = ICON_ATLAS_FRAMES[iconKey];
  const size = 30;
  const scale = size / ICON_CELL_SIZE;

  return (
    <View style={[styles.spriteBox, { width: size, height: size }]}>
      <Image
        source={ICONS_ATLAS_SOURCE}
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
export function BuildingFocusCard({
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
  onSelectResident,
  onSwitchPlayerOccupation,
  onRestockBusiness,
  onClaimBusinessProfit,
  onSackWorker,
  onBuyShopItem,
  onQuickBankDeposit,
  onQuickBankBorrow,
  onOpenFullBank,
  onOpenTownHall,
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

  const [priceMarkupPct, setPriceMarkupPct] = useState<number>(() =>
    loadBuildingPriceMarkupPct(building.id)
  );

  const [bizLedger, setBizLedger] = useState(() =>
    loadBusinessLedger(building)
  );

  const prodSpec = BUSINESS_PRODUCTION_SPECS[building.spriteKey];

  const activeOccupants = useMemo(
    () =>
      details.occupants.filter(
        (entry) => !bizLedger.firedNpcIds.includes(entry.villager.id)
      ),
    [details.occupants, bizLedger.firedNpcIds]
  );

  const canManageAsEmployer =
    bizLedger.playerOwned || governance.officeHolder === 'PLAYER';

  const demandSignal = useMemo(
    () =>
      computeBuildingSupplyDemandSignal(
        building.spriteKey,
        allBuildings,
        villagers.length,
        season
      ),
    [building.spriteKey, allBuildings, villagers.length, season]
  );

  const shopListings = useMemo(
    () =>
      buildBuildingShopListings(
        building.spriteKey,
        season,
        governance.winterPolicy,
        governance.townTreasuryFc,
        priceMarkupPct
      ),
    [
      building.spriteKey,
      season,
      governance.winterPolicy,
      governance.townTreasuryFc,
      priceMarkupPct,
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
    buildingRole !== null &&
    onSwitchPlayerOccupation !== undefined &&
    playerOccupation !== buildingRole &&
    (laborMarket.freeJobSwitchingOpen ||
      (thisBuildingJobSlot !== null && thisBuildingJobSlot.openSlots > 0));

  const playerWageOffer = useMemo(
    () =>
      computeOfferedPlayerWage(building, details.ownerVillager, bizLedger),
    [building, details.ownerVillager, bizLedger]
  );

  const adjustedRentFc = Math.max(
    0,
    Math.round(details.meta.dailyRentFc * (1 + priceMarkupPct / 100))
  );

  const handleAdjustMarkup = (nextPct: number): void => {
    const saved = saveBuildingPriceMarkupPct(building.id, nextPct);

    setPriceMarkupPct(saved);
  };

  const hasShop = shopListings.length > 0;
  const isBank = building.spriteKey === 'bank';
  const isTownHall = building.spriteKey === 'townHall';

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

  return (
    <Modal
      visible
      transparent
      animationType="fade"
      onRequestClose={onClose}
    >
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
                >
                  Building Info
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
                >
                  For Sale ({shopListings.length})
                </Text>
              </Pressable>
            </View>
          )}

          {activeTab === 'OVERVIEW' || !hasShop ? (
            <ScrollView
              contentContainerStyle={styles.scrollBody}
              showsVerticalScrollIndicator={false}
            >
              <View style={styles.infoCard}>
                <View style={styles.ownerRow}>
                  <VillagerAvatarThumb
                    roleRow={
                      details.ownerVillager !== null
                        ? details.ownerVillager.roleRow
                        : VILLAGER_ROLE_ROW.hero
                    }
                    size={40}
                  />
                  <View style={styles.ownerTextCol}>
                    <Text style={styles.metaLabel}>OWNER / HOLDER</Text>
                    <Text style={styles.ownerName} numberOfLines={1}>
                      {details.ownerDisplay}
                    </Text>
                  </View>
                </View>
                <View style={styles.metaDivider} />
                <View style={styles.metaRow}>
                  <Text style={styles.metaLabel}>STATUS & SERVICE RATE</Text>
                  <Text style={styles.metaValue} numberOfLines={1}>
                    {details.meta.dailyRentFc > 0
                      ? `${adjustedRentFc} FC / cycle`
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
                  {onSwitchPlayerOccupation !== undefined && (
                    <Pressable
                      accessibilityRole="button"
                      accessibilityLabel={`Switch occupation to ${thisBuildingJobSlot.roleLabel}`}
                      disabled={!canSwitchJobHere}
                      onPress={() => {
                        onSwitchPlayerOccupation(buildingRole, details.title);
                      }}
                      style={[
                        styles.suggestBtn,
                        !canSwitchJobHere && styles.btnDisabled,
                      ]}
                    >
                      <Text style={styles.suggestBtnText}>
                        {playerOccupation === buildingRole
                          ? `Working here as ${thisBuildingJobSlot.roleLabel}`
                          : canSwitchJobHere
                            ? `Switch Occupation to ${thisBuildingJobSlot.roleLabel}`
                            : 'No open vacancies (build more businesses)'}
                      </Text>
                    </Pressable>
                  )}
                </View>
              )}

              {(hasShop || details.meta.dailyRentFc > 0) && (
                <View style={styles.pricingCard}>
                  <View style={styles.pricingHeader}>
                    <Text style={styles.metaLabel}>SUPPLY & DEMAND PRICING</Text>
                    <View style={styles.demandBadge}>
                      <Text style={styles.demandBadgeText}>
                        {demandSignal.demandLabel}
                      </Text>
                    </View>
                  </View>
                  <Text style={styles.pricingHint}>{demandSignal.detailText}</Text>

                  <View style={styles.stepperRow}>
                    <Pressable
                      accessibilityRole="button"
                      accessibilityLabel="Decrease price by 10 percent"
                      disabled={priceMarkupPct <= -20}
                      onPress={() => {
                        handleAdjustMarkup(priceMarkupPct - 10);
                      }}
                      style={[
                        styles.stepBtn,
                        priceMarkupPct <= -20 && styles.btnDisabled,
                      ]}
                    >
                      <Text style={styles.stepBtnText}>-10%</Text>
                    </Pressable>

                    <View style={styles.priceCenterBox}>
                      <Text style={styles.priceMarkupValue}>
                        {priceMarkupPct > 0
                          ? `+${priceMarkupPct}%`
                          : `${priceMarkupPct}%`}
                      </Text>
                      <Text style={styles.priceMarkupSub}>
                        {priceMarkupPct === 0
                          ? 'Base Market'
                          : priceMarkupPct > 0
                            ? 'Surge Markup'
                            : 'Discount'}
                      </Text>
                    </View>

                    <Pressable
                      accessibilityRole="button"
                      accessibilityLabel="Increase price by 10 percent"
                      disabled={priceMarkupPct >= 60}
                      onPress={() => {
                        handleAdjustMarkup(priceMarkupPct + 10);
                      }}
                      style={[
                        styles.stepBtn,
                        priceMarkupPct >= 60 && styles.btnDisabled,
                      ]}
                    >
                      <Text style={styles.stepBtnText}>+10%</Text>
                    </Pressable>
                  </View>

                  {priceMarkupPct !== demandSignal.suggestedMarkupPct && (
                    <Pressable
                      accessibilityRole="button"
                      accessibilityLabel="Apply suggested supply and demand price"
                      onPress={() => {
                        handleAdjustMarkup(demandSignal.suggestedMarkupPct);
                      }}
                      style={styles.suggestBtn}
                    >
                      <Text style={styles.suggestBtnText}>
                        Match Market Demand (
                        {demandSignal.suggestedMarkupPct > 0
                          ? `+${demandSignal.suggestedMarkupPct}%`
                          : `${demandSignal.suggestedMarkupPct}%`}
                        )
                      </Text>
                    </Pressable>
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
                </View>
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
            </View>
          )}
        </View>
      </View>
    </Modal>
  );
}

const styles = StyleSheet.create({
  backdrop: {
    flex: 1,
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
});
