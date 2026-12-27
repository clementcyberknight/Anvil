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
import { getPouchQty, type PouchEntry } from '@/game/economy-engine';
import {
  formatGreenhouseCountdown,
  getGreenhousePlotProgress,
  GREENHOUSE_CROP_DEFINITIONS,
  GREENHOUSE_CROP_KINDS,
  type GreenhouseCropKind,
  GREENHOUSE_MAX_PLOTS,
  GREENHOUSE_PLOT_UNLOCK_COST_FC,
  type GreenhouseFarmState,
} from '@/game/greenhouse-farm';
import type { Season } from '@/game/types';

export interface GreenhouseFarmModalProps {
  readonly visible: boolean;
  readonly season: Season;
  readonly coins: number;
  readonly pouchEntries: readonly PouchEntry[];
  readonly farmState: GreenhouseFarmState;
  readonly onClose: () => void;
  readonly onPlantPlot: (plotId: string, cropKind: GreenhouseCropKind) => void;
  readonly onHarvestPlot: (plotId: string) => void;
  readonly onHarvestAll: () => void;
  readonly onUnlockPlot: () => void;
  readonly onOpenMarketplace: () => void;
}

export function GreenhouseFarmModal({
  visible,
  season,
  coins,
  pouchEntries,
  farmState,
  onClose,
  onPlantPlot,
  onHarvestPlot,
  onHarvestAll,
  onUnlockPlot,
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

  const selectedDef = GREENHOUSE_CROP_DEFINITIONS[selectedCrop];
  const selectedSeedQty = getPouchQty(pouchEntries, selectedDef.seedItemId);

  let readyCount = 0;
  let plantedCount = 0;

  for (let i = 0; i < farmState.plots.length; i += 1) {
    const plot = farmState.plots[i];
    const progress = getGreenhousePlotProgress(plot, nowMs);

    if (plot.cropKind !== null && progress.isReady) {
      readyCount += 1;
    } else if (plot.status === 'planted') {
      plantedCount += 1;
    }
  }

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
            <Text style={styles.title} numberOfLines={1}>
              Sun Glass Greenhouse
            </Text>
            <Text style={styles.subtitle} numberOfLines={1}>
              {season === 'WINTER'
                ? 'Heated dome · 12 crops grow year-round'
                : 'Sunlit dome · 12 crops grow year-round'}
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
                ACTIVE CROP · {Math.round(selectedDef.growDurationMs / 1000)}s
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
                      {Math.round(def.growDurationMs / 1000)}s · ×{def.harvestQty}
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
                        Plant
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
    maxHeight: '86%',
    backgroundColor: WOOD_THEME.sheetBg,
    borderWidth: 2,
    borderColor: WOOD_THEME.sheetBorder,
    borderRadius: 22,
    padding: 14,
    gap: 10,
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
  title: {
    color: WOOD_THEME.inkPrimary,
    fontSize: 17,
    fontWeight: '900',
  },
  subtitle: {
    color: WOOD_THEME.inkSecondary,
    fontSize: 11.5,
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
    width: 84,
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
    fontWeight: '600',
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
    fontSize: 9.5,
    fontWeight: '700',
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
});
