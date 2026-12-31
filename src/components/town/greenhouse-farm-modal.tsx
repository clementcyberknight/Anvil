import { Image } from 'expo-image';
import { useEffect, useState } from 'react';
import {
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  View,
} from 'react-native';

import { AtlasIconSprite } from '@/components/town/atlas-sprite';
import { WOOD_THEME } from '@/components/town/wood-theme';
import {
  getLiveItemSellPrice,
  getPouchQty,
  type PouchEntry,
} from '@/game/economy-engine';
import {
  computeClientCommunityPlantFeeFc,
  formatGreenhouseCountdown,
  getGreenhousePlotProgress,
  GREENHOUSE_CROP_DEFINITIONS,
  GREENHOUSE_CROP_KINDS,
  type GreenhouseCropKind,
  GREENHOUSE_MAX_PLOTS,
  type GreenhouseOwnershipMode,
  GREENHOUSE_PASSIVE_CYCLE_MS,
  GREENHOUSE_PLOT_UNLOCK_COST_FC,
  type GreenhouseFarmState,
} from '@/game/greenhouse-farm';
import type { Season } from '@/game/types';

const GREENHOUSE_STATION_ART = require('@/assets/work-counter/compiled/station-greenhouse.webp');

export interface GreenhouseFarmModalProps {
  readonly visible: boolean;
  readonly season: Season;
  readonly coins: number;
  readonly pouchEntries: readonly PouchEntry[];
  readonly farmState: GreenhouseFarmState;
  readonly greenhouseMode?: GreenhouseOwnershipMode;
  readonly taxRatePct?: number;
  readonly staffCount?: number;
  readonly lastStaffProfitFc?: number;
  readonly onClose: () => void;
  readonly onPlantPlot: (plotId: string, cropKind: GreenhouseCropKind) => void;
  readonly onHarvestPlot: (plotId: string) => void;
  readonly onHarvestAll: () => void;
  readonly onUnlockPlot: () => void;
  readonly onClaimPassive?: () => void;
  readonly onOpenStaffInfo?: () => void;
  readonly onOpenMarketplace: () => void;
}

export function GreenhouseFarmModal({
  visible,
  season,
  coins,
  pouchEntries,
  farmState,
  greenhouseMode = 'COMMUNITY',
  taxRatePct = 10,
  staffCount = 0,
  lastStaffProfitFc = 0,
  onClose,
  onPlantPlot,
  onHarvestPlot,
  onHarvestAll,
  onUnlockPlot,
  onClaimPassive,
  onOpenStaffInfo,
  onOpenMarketplace,
}: GreenhouseFarmModalProps) {
  const [selectedCrop, setSelectedCrop] =
    useState<GreenhouseCropKind>('turnip');

  const [seedPickerOpen, setSeedPickerOpen] = useState<boolean>(false);
  const [nowMs, setNowMs] = useState<number>(() => Date.now());

  useEffect(() => {
    if (!visible) {
      return;
    }

    const interval = setInterval(() => {
      setNowMs(Date.now());
    }, 1_000);

    return () => {
      clearInterval(interval);
    };
  }, [visible]);

  if (!visible) {
    return null;
  }

  const resolvedMode: GreenhouseOwnershipMode =
    farmState.greenhouseType ?? greenhouseMode;

  const isPlayerOwned = resolvedMode === 'PLAYER';
  const safeTaxPct = Math.max(0, Math.round(taxRatePct));

  const selectedDef = GREENHOUSE_CROP_DEFINITIONS[selectedCrop];
  const selectedSeedQty = getPouchQty(pouchEntries, selectedDef.seedItemId);
  const selectedHarvestSellFc = getLiveItemSellPrice(selectedDef.harvestItemId);

  const selectedPlantFeeFc = isPlayerOwned
    ? 0
    : computeClientCommunityPlantFeeFc(
        selectedCrop,
        selectedHarvestSellFc,
        safeTaxPct
      );

  let readyCount = 0;
  let plantedCount = 0;
  let idleCount = 0;

  for (let i = 0; i < farmState.plots.length; i += 1) {
    const plot = farmState.plots[i];
    const progress = getGreenhousePlotProgress(plot, nowMs);

    if (plot.cropKind !== null && progress.isReady) {
      readyCount += 1;
    } else if (plot.status === 'planted') {
      plantedCount += 1;
    } else {
      idleCount += 1;
    }
  }

  const claimablePassiveFc = Math.max(
    0,
    Math.floor(farmState.claimablePassiveFc ?? 0)
  );

  const grossPassiveCycleFc = idleCount;

  const passiveTaxPerCycleFc = Math.min(
    grossPassiveCycleFc,
    Math.round((grossPassiveCycleFc * Math.min(100, safeTaxPct)) / 100)
  );

  const projectedNetPerCycleFc =
    farmState.passiveNetPerCycleFc !== undefined
      ? farmState.passiveNetPerCycleFc
      : Math.max(0, grossPassiveCycleFc - passiveTaxPerCycleFc);

  const nextPassiveAtMs =
    farmState.nextPassiveCycleAtMs ??
    (idleCount > 0 ? nowMs + GREENHOUSE_PASSIVE_CYCLE_MS : null);

  const passiveRemainingSec =
    nextPassiveAtMs !== null
      ? Math.max(0, Math.ceil((nextPassiveAtMs - nowMs) / 1_000))
      : 0;

  const canUnlockMore = farmState.unlockedCount < GREENHOUSE_MAX_PLOTS;
  const canAffordUnlock = coins >= GREENHOUSE_PLOT_UNLOCK_COST_FC;

  return (
    <View style={styles.backdrop}>
      <Pressable
        accessibilityRole="button"
        accessibilityLabel="Close greenhouse"
        onPress={onClose}
        style={StyleSheet.absoluteFill}
      />

      <View style={styles.sheet}>
        <View style={styles.headerRow}>
          <View style={styles.headerTitleCol}>
            <View style={styles.titleLine}>
              <Text style={styles.title} numberOfLines={1}>
                {isPlayerOwned ? 'Player Greenhouse' : 'Community Greenhouse'}
              </Text>
              <View
                style={[
                  styles.modeBadge,
                  isPlayerOwned
                    ? styles.modeBadgePlayer
                    : styles.modeBadgeCommunity,
                ]}
              >
                <Text
                  style={[
                    styles.modeBadgeText,
                    isPlayerOwned
                      ? styles.modeBadgeTextPlayer
                      : styles.modeBadgeTextCommunity,
                  ]}
                  numberOfLines={1}
                >
                  {isPlayerOwned ? 'OWNED · 0% FEE' : `PUBLIC · ${safeTaxPct}% FEE`}
                </Text>
              </View>
            </View>
            <Text style={styles.subtitle} numberOfLines={1}>
              {isPlayerOwned
                ? `${season === 'WINTER' ? 'Heated dome' : 'Sunlit dome'} · 0% fee · Earns passive FC while idle`
                : `${season === 'WINTER' ? 'Heated' : 'Sunlit'} town dome · Planting pays ${safeTaxPct}% Mayor tax → Treasury`}
            </Text>
          </View>

          <View style={styles.headerRight}>
            <View style={styles.coinPill}>
              <Text style={styles.coinPillText}>{coins} FC</Text>
            </View>
            <Pressable
              accessibilityRole="button"
              accessibilityLabel="Close greenhouse"
              onPress={onClose}
              style={styles.closeBtn}
            >
              <Text style={styles.closeBtnText}>✕</Text>
            </Pressable>
          </View>
        </View>

        <Image
          source={GREENHOUSE_STATION_ART}
          cachePolicy="memory-disk"
          contentFit="cover"
          style={styles.stationBanner}
        />

        {isPlayerOwned ? (
          <View style={styles.passiveCard}>
            <View style={styles.passiveTopRow}>
              <View style={styles.passiveInfoCol}>
                <Text style={styles.passiveHeaderLabel} numberOfLines={1}>
                  PASSIVE AUTO-FARM & STAFF EARNINGS
                </Text>
                <Text style={styles.passiveRateText} numberOfLines={1}>
                  {idleCount > 0
                    ? `${idleCount}/${farmState.unlockedCount} idle plots · +${projectedNetPerCycleFc} FC / 5m (${passiveRemainingSec > 0 ? formatGreenhouseCountdown(passiveRemainingSec) : 'Cycling'})`
                    : 'All plots actively planted · 0% planting fee'}
                </Text>
                <Text style={styles.passiveStaffText} numberOfLines={1}>
                  {staffCount > 0
                    ? `${staffCount} NPC Farmer(s) on 20m payroll${lastStaffProfitFc > 0 ? ` · Last +${lastStaffProfitFc} FC` : ''}`
                    : 'Auto-hiring NPC Farmers on 20m payroll'}
                </Text>
              </View>

              <View style={styles.passiveActionCol}>
                {claimablePassiveFc > 0 && onClaimPassive !== undefined && (
                  <Pressable
                    accessibilityRole="button"
                    accessibilityLabel={`Collect ${claimablePassiveFc} Frost Coins`}
                    onPress={onClaimPassive}
                    style={styles.claimPassiveBtn}
                  >
                    <Text style={styles.claimPassiveBtnText} numberOfLines={1}>
                      Collect +{claimablePassiveFc} FC
                    </Text>
                  </Pressable>
                )}

                {onOpenStaffInfo !== undefined && (
                  <Pressable
                    accessibilityRole="button"
                    accessibilityLabel="Open Greenhouse Staff and Business Info"
                    onPress={onOpenStaffInfo}
                    style={styles.staffInfoBtn}
                  >
                    <Text style={styles.staffInfoBtnText} numberOfLines={1}>
                      Staff & Info
                    </Text>
                  </Pressable>
                )}
              </View>
            </View>
          </View>
        ) : (
          <View style={styles.communityFeeCard}>
            <View style={styles.communityFeeRow}>
              <Text style={styles.communityFeeTitle} numberOfLines={1}>
                Planting Fee: {selectedPlantFeeFc} FC / plot ({safeTaxPct}% Mayor Tax → Treasury)
              </Text>
            </View>
            <Text style={styles.communityFeeHint} numberOfLines={2}>
              Build your own Player Greenhouse at the Builder Camp for 0% planting fee and passive FC earnings even when you are not farming.
            </Text>
          </View>
        )}

        <View style={styles.seedBar}>
          <Pressable
            accessibilityRole="button"
            onPress={() => {
              setSeedPickerOpen((prev) => !prev);
            }}
            style={styles.seedBarMain}
          >
            <View style={styles.seedIconBox}>
              <AtlasIconSprite iconKey={selectedDef.harvestItemId} size={26} />
            </View>
            <View style={styles.seedBarTextCol}>
              <Text style={styles.seedBarLabel} numberOfLines={1}>
                ACTIVE CROP · {Math.round(selectedDef.growDurationMs / 1000)}s ·{' '}
                {isPlayerOwned ? '0 FC FEE' : `${selectedPlantFeeFc} FC FEE`}
              </Text>
              <Text style={styles.seedBarName} numberOfLines={1}>
                {selectedDef.name} (Seeds: ×{selectedSeedQty})
              </Text>
            </View>
            <View style={styles.changeSeedPill}>
              <Text style={styles.changeSeedText}>
                {seedPickerOpen ? 'Done' : 'Crops'}
              </Text>
            </View>
          </Pressable>

          {selectedSeedQty === 0 && (
            <Pressable
              accessibilityRole="button"
              onPress={() => {
                onClose();
                onOpenMarketplace();
              }}
              style={styles.marketShortcutBtn}
            >
              <Text style={styles.marketShortcutText} numberOfLines={1}>
                Market
              </Text>
            </Pressable>
          )}
        </View>

        {seedPickerOpen && (
          <View style={styles.seedPickerPanel}>
            <ScrollView
              horizontal
              showsHorizontalScrollIndicator={false}
              contentContainerStyle={styles.seedPickerRow}
            >
              {GREENHOUSE_CROP_KINDS.map((kind) => {
                const def = GREENHOUSE_CROP_DEFINITIONS[kind];
                const qty = getPouchQty(pouchEntries, def.seedItemId);
                const active = kind === selectedCrop;
                const cropSellFc = getLiveItemSellPrice(def.harvestItemId);

                const cropFeeFc = isPlayerOwned
                  ? 0
                  : computeClientCommunityPlantFeeFc(
                      kind,
                      cropSellFc,
                      safeTaxPct
                    );

                return (
                  <Pressable
                    key={kind}
                    accessibilityRole="button"
                    onPress={() => {
                      setSelectedCrop(kind);
                      setSeedPickerOpen(false);
                    }}
                    style={[
                      styles.seedCard,
                      active && styles.seedCardActive,
                    ]}
                  >
                    <AtlasIconSprite iconKey={def.harvestItemId} size={28} />
                    <Text style={styles.seedCardName} numberOfLines={1}>
                      {def.name}
                    </Text>
                    <Text style={styles.seedCardTime} numberOfLines={1}>
                      {isPlayerOwned
                        ? `${Math.round(def.growDurationMs / 1000)}s · ×${def.harvestQty}`
                        : `Fee ${cropFeeFc} FC · ×${def.harvestQty}`}
                    </Text>
                    <View
                      style={[
                        styles.seedQtyBadge,
                        qty === 0 && styles.seedQtyBadgeEmpty,
                      ]}
                    >
                      <Text
                        style={[
                          styles.seedQtyText,
                          qty === 0 && styles.seedQtyTextEmpty,
                        ]}
                      >
                        ×{qty}
                      </Text>
                    </View>
                  </Pressable>
                );
              })}
            </ScrollView>

            <Pressable
              accessibilityRole="button"
              onPress={() => {
                onClose();
                onOpenMarketplace();
              }}
              style={styles.buyAtMarketLink}
            >
              <Text style={styles.buyAtMarketText}>
                Need seeds? Buy them at the Town Marketplace →
              </Text>
            </Pressable>
          </View>
        )}

        <View style={styles.statusStrip}>
          <Text style={styles.statusText}>
            Plots: {farmState.unlockedCount}/{GREENHOUSE_MAX_PLOTS} · Growing:{' '}
            {plantedCount} · Ready: {readyCount}
          </Text>

          {readyCount > 0 && (
            <Pressable
              accessibilityRole="button"
              onPress={onHarvestAll}
              style={styles.harvestAllBtn}
            >
              <Text style={styles.harvestAllText}>
                Harvest All ({readyCount})
              </Text>
            </Pressable>
          )}
        </View>

        <ScrollView
          showsVerticalScrollIndicator={false}
          contentContainerStyle={styles.gridScroll}
        >
          <View style={styles.grid}>
            {farmState.plots.map((plot) => {
              const { remainingSec, progress, isReady } =
                getGreenhousePlotProgress(plot, nowMs);

              if (plot.status === 'empty' || plot.cropKind === null) {
                return (
                  <Pressable
                    key={plot.id}
                    accessibilityRole="button"
                    accessibilityLabel={`Plant ${selectedDef.name} in plot ${plot.index + 1}`}
                    onPress={() => {
                      onPlantPlot(plot.id, selectedCrop);
                    }}
                    style={({ pressed }) => [
                      styles.tileWrapper,
                      pressed && styles.tilePressed,
                    ]}
                  >
                    <View style={[styles.tile, styles.tileEmpty]}>
                      <Text style={styles.emptyPlus}>＋</Text>
                      <Text style={styles.emptyHint} numberOfLines={1}>
                        {isPlayerOwned
                          ? 'Plant · 0 FC'
                          : `Plant · ${selectedPlantFeeFc} FC`}
                      </Text>
                    </View>
                  </Pressable>
                );
              }

              const cropDef = GREENHOUSE_CROP_DEFINITIONS[plot.cropKind];

              if (isReady) {
                return (
                  <Pressable
                    key={plot.id}
                    accessibilityRole="button"
                    accessibilityLabel={`Harvest ${cropDef.name}`}
                    onPress={() => {
                      onHarvestPlot(plot.id);
                    }}
                    style={({ pressed }) => [
                      styles.tileWrapper,
                      pressed && styles.tilePressed,
                    ]}
                  >
                    <View style={[styles.tile, styles.tileReady]}>
                      <AtlasIconSprite
                        iconKey={cropDef.harvestItemId}
                        size={30}
                      />
                      <Text style={styles.cropName} numberOfLines={1}>
                        {cropDef.name}
                      </Text>
                      <View style={styles.readyBadge}>
                        <Text style={styles.readyBadgeText}>HARVEST</Text>
                      </View>
                    </View>
                  </Pressable>
                );
              }

              const isAlmostReady = remainingSec <= 8 && remainingSec > 0;
              const pctWidth = `${Math.round(progress * 100)}%` as const;

              return (
                <View key={plot.id} style={styles.tileWrapper}>
                  <View
                    style={[
                      styles.tile,
                      styles.tilePlanted,
                      isAlmostReady && styles.tileAlmostReady,
                    ]}
                  >
                    <AtlasIconSprite iconKey={cropDef.seedItemId} size={26} />
                    <Text style={styles.cropName} numberOfLines={1}>
                      {cropDef.name}
                    </Text>
                    <View style={styles.progressTrack}>
                      <View
                        style={[styles.progressFill, { width: pctWidth }]}
                      />
                    </View>
                    <Text style={styles.timerText} numberOfLines={1}>
                      {formatGreenhouseCountdown(remainingSec)}
                    </Text>
                  </View>
                </View>
              );
            })}

            {canUnlockMore && (
              <Pressable
                accessibilityRole="button"
                accessibilityLabel={`Unlock farm plot for ${GREENHOUSE_PLOT_UNLOCK_COST_FC} FC`}
                disabled={!canAffordUnlock}
                onPress={onUnlockPlot}
                style={({ pressed }) => [
                  styles.tileWrapper,
                  pressed && canAffordUnlock && styles.tilePressed,
                  !canAffordUnlock && styles.btnDisabled,
                ]}
              >
                <View style={[styles.tile, styles.tileUnlock]}>
                  <Text style={styles.unlockPlus}>＋</Text>
                  <Text style={styles.unlockLabel} numberOfLines={1}>
                    Unlock
                  </Text>
                  <Text style={styles.unlockCost} numberOfLines={1}>
                    {GREENHOUSE_PLOT_UNLOCK_COST_FC} FC
                  </Text>
                </View>
              </Pressable>
            )}
          </View>
        </ScrollView>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  backdrop: {
    position: 'absolute',
    top: 0,
    right: 0,
    bottom: 0,
    left: 0,
    backgroundColor: WOOD_THEME.backdrop,
    justifyContent: 'center',
    alignItems: 'center',
    paddingHorizontal: 14,
    paddingVertical: 24,
    zIndex: 60,
  },
  sheet: {
    width: '100%',
    maxWidth: 420,
    maxHeight: '88%',
    backgroundColor: WOOD_THEME.sheetBg,
    borderWidth: 2,
    borderColor: WOOD_THEME.sheetBorder,
    borderRadius: 22,
    padding: 14,
    gap: 9,
  },
  headerRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 8,
  },
  headerTitleCol: {
    flex: 1,
    minWidth: 0,
    gap: 2,
  },
  titleLine: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    flexWrap: 'nowrap',
  },
  title: {
    color: WOOD_THEME.inkPrimary,
    fontSize: 16,
    fontWeight: '900',
    flexShrink: 1,
  },
  modeBadge: {
    borderRadius: 999,
    paddingHorizontal: 7,
    paddingVertical: 2,
    borderWidth: 1,
  },
  modeBadgePlayer: {
    backgroundColor: WOOD_THEME.cardHighlightBg,
    borderColor: WOOD_THEME.ctaGreenBg,
  },
  modeBadgeCommunity: {
    backgroundColor: WOOD_THEME.badgeGoldBg,
    borderColor: WOOD_THEME.badgeGoldBorder,
  },
  modeBadgeText: {
    fontSize: 9,
    fontWeight: '900',
    letterSpacing: 0.3,
  },
  modeBadgeTextPlayer: {
    color: WOOD_THEME.ctaGreenBg,
  },
  modeBadgeTextCommunity: {
    color: WOOD_THEME.badgeGoldText,
  },
  subtitle: {
    color: WOOD_THEME.inkSecondary,
    fontSize: 11,
    fontWeight: '600',
  },
  headerRight: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 7,
  },
  coinPill: {
    backgroundColor: WOOD_THEME.badgeGoldBg,
    borderWidth: 1,
    borderColor: WOOD_THEME.badgeGoldBorder,
    borderRadius: 999,
    paddingHorizontal: 9,
    paddingVertical: 4,
  },
  coinPillText: {
    color: WOOD_THEME.badgeGoldText,
    fontSize: 11.5,
    fontWeight: '900',
  },
  closeBtn: {
    width: 30,
    height: 30,
    borderRadius: 15,
    backgroundColor: WOOD_THEME.closeBg,
    alignItems: 'center',
    justifyContent: 'center',
  },
  closeBtnText: {
    color: WOOD_THEME.inkOnDark,
    fontSize: 13,
    fontWeight: '900',
  },
  passiveCard: {
    backgroundColor: WOOD_THEME.cardHighlightBg,
    borderWidth: 1.5,
    borderColor: WOOD_THEME.ctaGoldBorder,
    borderRadius: 13,
    paddingHorizontal: 10,
    paddingVertical: 8,
  },
  passiveTopRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 8,
  },
  passiveInfoCol: {
    flex: 1,
    minWidth: 0,
    gap: 2,
  },
  passiveHeaderLabel: {
    color: WOOD_THEME.badgeGoldText,
    fontSize: 9.5,
    fontWeight: '900',
    letterSpacing: 0.4,
  },
  passiveRateText: {
    color: WOOD_THEME.inkPrimary,
    fontSize: 11.5,
    fontWeight: '800',
  },
  passiveStaffText: {
    color: WOOD_THEME.inkSecondary,
    fontSize: 10.5,
    fontWeight: '600',
  },
  passiveActionCol: {
    alignItems: 'flex-end',
    gap: 5,
  },
  claimPassiveBtn: {
    backgroundColor: WOOD_THEME.ctaGoldBg,
    borderWidth: 1,
    borderColor: WOOD_THEME.ctaGoldBorder,
    borderRadius: 9,
    paddingHorizontal: 10,
    paddingVertical: 6,
  },
  claimPassiveBtnText: {
    color: WOOD_THEME.inkPrimary,
    fontSize: 11,
    fontWeight: '900',
  },
  staffInfoBtn: {
    backgroundColor: WOOD_THEME.ctaWoodBg,
    borderRadius: 8,
    paddingHorizontal: 9,
    paddingVertical: 4.5,
  },
  staffInfoBtnText: {
    color: WOOD_THEME.inkOnDark,
    fontSize: 10,
    fontWeight: '800',
  },
  communityFeeCard: {
    backgroundColor: WOOD_THEME.cardMutedBg,
    borderWidth: 1,
    borderColor: WOOD_THEME.cardBorder,
    borderRadius: 12,
    paddingHorizontal: 10,
    paddingVertical: 7,
    gap: 2,
  },
  communityFeeRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  communityFeeTitle: {
    color: WOOD_THEME.inkPrimary,
    fontSize: 11.5,
    fontWeight: '900',
  },
  communityFeeHint: {
    color: WOOD_THEME.inkSecondary,
    fontSize: 10.5,
    fontWeight: '600',
    lineHeight: 14,
  },
  seedBar: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
  },
  seedBarMain: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 9,
    backgroundColor: WOOD_THEME.cardBg,
    borderWidth: 1.5,
    borderColor: WOOD_THEME.cardBorder,
    borderRadius: 13,
    paddingHorizontal: 10,
    paddingVertical: 7,
  },
  seedIconBox: {
    width: 36,
    height: 36,
    borderRadius: 10,
    backgroundColor: WOOD_THEME.cardMutedBg,
    borderWidth: 1,
    borderColor: WOOD_THEME.cardBorder,
    alignItems: 'center',
    justifyContent: 'center',
  },
  seedBarTextCol: {
    flex: 1,
    minWidth: 0,
  },
  seedBarLabel: {
    color: WOOD_THEME.inkMuted,
    fontSize: 9.5,
    fontWeight: '800',
    letterSpacing: 0.4,
  },
  seedBarName: {
    color: WOOD_THEME.inkPrimary,
    fontSize: 13,
    fontWeight: '900',
  },
  changeSeedPill: {
    backgroundColor: WOOD_THEME.ctaWoodBg,
    borderRadius: 8,
    paddingHorizontal: 9,
    paddingVertical: 5,
  },
  changeSeedText: {
    color: WOOD_THEME.inkOnDark,
    fontSize: 11,
    fontWeight: '800',
  },
  marketShortcutBtn: {
    backgroundColor: WOOD_THEME.ctaWoodBg,
    borderRadius: 11,
    paddingHorizontal: 11,
    paddingVertical: 12,
    alignItems: 'center',
    justifyContent: 'center',
  },
  marketShortcutText: {
    color: WOOD_THEME.inkOnDark,
    fontSize: 11,
    fontWeight: '900',
  },
  seedPickerPanel: {
    backgroundColor: WOOD_THEME.sheetDeepBg,
    borderRadius: 13,
    paddingVertical: 8,
    gap: 7,
  },
  seedPickerRow: {
    paddingHorizontal: 8,
    gap: 7,
  },
  seedCard: {
    width: 86,
    backgroundColor: WOOD_THEME.cardBg,
    borderWidth: 1,
    borderColor: WOOD_THEME.cardBorder,
    borderRadius: 12,
    padding: 7,
    alignItems: 'center',
    gap: 3,
  },
  seedCardActive: {
    backgroundColor: WOOD_THEME.cardHighlightBg,
    borderColor: WOOD_THEME.ctaGoldBorder,
    borderWidth: 1.5,
  },
  seedCardName: {
    color: WOOD_THEME.inkPrimary,
    fontSize: 10.5,
    fontWeight: '800',
    textAlign: 'center',
  },
  seedCardTime: {
    color: WOOD_THEME.inkMuted,
    fontSize: 9.5,
    fontWeight: '700',
  },
  seedQtyBadge: {
    backgroundColor: WOOD_THEME.badgeGoldBg,
    borderRadius: 999,
    paddingHorizontal: 7,
    paddingVertical: 1,
  },
  seedQtyBadgeEmpty: {
    backgroundColor: WOOD_THEME.cardMutedBg,
  },
  seedQtyText: {
    color: WOOD_THEME.badgeGoldText,
    fontSize: 10,
    fontWeight: '900',
  },
  seedQtyTextEmpty: {
    color: WOOD_THEME.inkMuted,
  },
  buyAtMarketLink: {
    paddingHorizontal: 10,
    paddingVertical: 3,
    alignItems: 'center',
  },
  buyAtMarketText: {
    color: WOOD_THEME.ctaWoodBg,
    fontSize: 11,
    fontWeight: '800',
  },
  statusStrip: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 8,
    paddingHorizontal: 2,
  },
  statusText: {
    color: WOOD_THEME.inkSecondary,
    fontSize: 11.5,
    fontWeight: '700',
  },
  harvestAllBtn: {
    backgroundColor: WOOD_THEME.ctaGreenBg,
    borderRadius: 8,
    paddingHorizontal: 10,
    paddingVertical: 5,
  },
  harvestAllText: {
    color: WOOD_THEME.inkOnDark,
    fontSize: 11,
    fontWeight: '900',
  },
  gridScroll: {
    paddingBottom: 6,
  },
  grid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 8,
    justifyContent: 'flex-start',
  },
  tileWrapper: {
    width: '22.8%',
    aspectRatio: 1,
  },
  tilePressed: {
    opacity: 0.82,
    transform: [{ scale: 0.96 }],
  },
  tile: {
    flex: 1,
    borderRadius: 13,
    alignItems: 'center',
    justifyContent: 'center',
    padding: 5,
    borderWidth: 1.5,
    gap: 2,
  },
  tileEmpty: {
    backgroundColor: WOOD_THEME.cardMutedBg,
    borderColor: WOOD_THEME.sheetInnerBorder,
    borderStyle: 'dashed',
  },
  emptyPlus: {
    color: WOOD_THEME.inkHeading,
    fontSize: 20,
    fontWeight: '900',
    lineHeight: 22,
  },
  emptyHint: {
    color: WOOD_THEME.inkMuted,
    fontSize: 9,
    fontWeight: '800',
  },
  tilePlanted: {
    backgroundColor: WOOD_THEME.cardBg,
    borderColor: WOOD_THEME.ctaGoldBorder,
  },
  tileAlmostReady: {
    backgroundColor: WOOD_THEME.cardHighlightBg,
    borderColor: WOOD_THEME.ctaGreenBg,
  },
  tileReady: {
    backgroundColor: WOOD_THEME.cardHighlightBg,
    borderColor: WOOD_THEME.ctaGreenBg,
    borderWidth: 2,
  },
  cropName: {
    color: WOOD_THEME.inkPrimary,
    fontSize: 9,
    fontWeight: '800',
    textAlign: 'center',
    width: '100%',
  },
  progressTrack: {
    width: '86%',
    height: 4,
    backgroundColor: WOOD_THEME.progressTrack,
    borderRadius: 3,
    overflow: 'hidden',
  },
  progressFill: {
    height: '100%',
    backgroundColor: WOOD_THEME.progressGood,
    borderRadius: 3,
  },
  timerText: {
    color: WOOD_THEME.inkSecondary,
    fontSize: 9,
    fontWeight: '700',
  },
  readyBadge: {
    backgroundColor: WOOD_THEME.ctaGreenBg,
    borderRadius: 5,
    paddingHorizontal: 5,
    paddingVertical: 1.5,
  },
  readyBadgeText: {
    color: WOOD_THEME.inkOnDark,
    fontSize: 7.5,
    fontWeight: '900',
    letterSpacing: 0.4,
  },
  tileUnlock: {
    backgroundColor: WOOD_THEME.sheetDeepBg,
    borderColor: WOOD_THEME.cardBorder,
    borderStyle: 'dashed',
  },
  unlockPlus: {
    color: WOOD_THEME.inkSecondary,
    fontSize: 17,
    fontWeight: '900',
    lineHeight: 19,
  },
  unlockLabel: {
    color: WOOD_THEME.inkHeading,
    fontSize: 9.5,
    fontWeight: '800',
  },
  unlockCost: {
    color: WOOD_THEME.badgeGoldText,
    fontSize: 9,
    fontWeight: '900',
  },
  btnDisabled: {
    opacity: 0.45,
  },
  stationBanner: {
    width: '100%',
    height: 108,
    borderRadius: 12,
    borderWidth: 1.5,
    borderColor: WOOD_THEME.sheetBorder,
    backgroundColor: WOOD_THEME.cardMutedBg,
    marginBottom: 8,
  },
});
