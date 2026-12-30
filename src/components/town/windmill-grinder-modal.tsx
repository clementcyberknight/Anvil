import * as Haptics from 'expo-haptics';
import { Image } from 'expo-image';
import { useEffect, useState } from 'react';
import {
  ActivityIndicator,
  Modal,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  View,
} from 'react-native';

import { AtlasIconSprite } from '@/components/town/atlas-sprite';
import { WOOD_THEME } from '@/components/town/wood-theme';
import type { PouchEntry } from '@/game/economy-engine';
import { getPouchQty } from '@/game/economy-engine';
import type { GameIconKey } from '@/game/icon-atlas';
import type { BackendPricingItemId } from '@/lib/anvil-live-sync';
import {
  collectWindmillProductRpc,
  getWindmillMillRpc,
  loadWindmillGrainRpc,
  type WindmillHopperSlot,
  type WindmillRecipeId,
} from '@/lib/sync/windmill-sync';

const WINDMILL_STATION_ART = require('@/assets/work-counter/compiled/windmill-millstone-station.webp');

interface WindmillRecipeCardSpec {
  readonly id: WindmillRecipeId;
  readonly title: string;
  readonly inputIcon: GameIconKey;
  readonly inputLabel: string;
  readonly inputQty: number;
  readonly outputIcon: GameIconKey;
  readonly outputLabel: string;
  readonly outputQty: number;
  readonly durationSec: number;
}

const WINDMILL_RECIPE_CARDS: readonly WindmillRecipeCardSpec[] = [
  {
    id: 'CORN_TO_FEED',
    title: 'Corn -> Animal Feed',
    inputIcon: 'maizeCob',
    inputLabel: 'Corn (Maize)',
    inputQty: 1,
    outputIcon: 'fertilizerBag',
    outputLabel: 'Animal Feed',
    outputQty: 1,
    durationSec: 18,
  },
  {
    id: 'WHEAT_TO_FLOUR',
    title: 'Wheat -> Flour Sack',
    inputIcon: 'wheatSheaf',
    inputLabel: 'Wheat Sheaf',
    inputQty: 2,
    outputIcon: 'flourSack',
    outputLabel: 'Flour Sack',
    outputQty: 1,
    durationSec: 22,
  },
];

export interface WindmillGrinderModalProps {
  readonly visible: boolean;
  readonly buildingId: string;
  readonly buildingTitle: string;
  readonly pouchEntries: readonly PouchEntry[];
  readonly onBackpackSynced: (
    backpack: Readonly<Partial<Record<BackendPricingItemId, number>>>,
  ) => void;
  readonly onToast: (msg: string) => void;
  readonly onClose: () => void;
}

function resolveRecipeCard(
  recipeId: WindmillRecipeId | null,
): WindmillRecipeCardSpec {
  if (recipeId === 'WHEAT_TO_FLOUR') {
    return WINDMILL_RECIPE_CARDS[1];
  }

  return WINDMILL_RECIPE_CARDS[0];
}

export function WindmillGrinderModal({
  visible,
  buildingId,
  buildingTitle,
  pouchEntries,
  onBackpackSynced,
  onToast,
  onClose,
}: WindmillGrinderModalProps) {
  const [selectedRecipe, setSelectedRecipe] =
    useState<WindmillRecipeId>('CORN_TO_FEED');

  const [slots, setSlots] = useState<readonly WindmillHopperSlot[]>([]);
  const [loading, setLoading] = useState(true);
  const [busySlot, setBusySlot] = useState<number | null>(null);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [nowMs, setNowMs] = useState<number>(() => Date.now());
  const [clockOffsetMs, setClockOffsetMs] = useState<number>(0);

  useEffect(() => {
    if (!visible) {
      return;
    }

    let cancelled = false;

    void (async () => {
      await Promise.resolve();

      if (cancelled) {
        return;
      }

      setLoading(true);
      setErrorMsg(null);

      const res = await getWindmillMillRpc(buildingId);

      if (cancelled) {
        return;
      }

      setLoading(false);

      if (res.ok) {
        setSlots(res.slots);

        if (res.serverNowMs !== undefined) {
          setClockOffsetMs(res.serverNowMs - Date.now());
        }

        if (res.backpack !== undefined) {
          onBackpackSynced(res.backpack);
        }
      } else {
        setErrorMsg(res.error ?? 'Could not load Windmill hoppers.');
      }
    })();

    return () => {
      cancelled = true;
    };
  }, [visible, buildingId, onBackpackSynced]);

  // 1s display ticker only while at least one hopper is actively milling
  const hasRunningHopper = slots.some(
    (s) => s.recipeId !== null && s.readyAtMs !== null && nowMs + clockOffsetMs < s.readyAtMs,
  );

  useEffect(() => {
    if (!visible || !hasRunningHopper) {
      return;
    }

    const timer = setInterval(() => {
      setNowMs(Date.now());
    }, 500);

    return () => {
      clearInterval(timer);
    };
  }, [visible, hasRunningHopper]);

  const effectiveNowMs = nowMs + clockOffsetMs;
  const activeRecipeSpec = resolveRecipeCard(selectedRecipe);
  const pouchInputCount = getPouchQty(pouchEntries, activeRecipeSpec.inputIcon);

  const handleLoadSlot = async (slotIndex: number) => {
    if (busySlot !== null) {
      return;
    }

    setBusySlot(slotIndex);
    setErrorMsg(null);
    void Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);

    const res = await loadWindmillGrainRpc(
      buildingId,
      slotIndex,
      selectedRecipe,
    );

    setBusySlot(null);

    if (res.ok) {
      setSlots(res.slots);

      if (res.serverNowMs !== undefined) {
        setNowMs(res.serverNowMs - clockOffsetMs);
      }

      if (res.backpack !== undefined) {
        onBackpackSynced(res.backpack);
      }

      void Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Medium);
      onToast(
        `Loaded ${activeRecipeSpec.inputQty}× ${activeRecipeSpec.inputLabel} into Hopper ${slotIndex + 1} (${activeRecipeSpec.durationSec}s)`,
      );
    } else {
      setErrorMsg(res.error ?? 'Could not load grain.');
    }
  };

  const handleCollectSlot = async (slotIndex: number) => {
    if (busySlot !== null) {
      return;
    }

    setBusySlot(slotIndex);
    setErrorMsg(null);
    void Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);

    const res = await collectWindmillProductRpc(buildingId, slotIndex);

    setBusySlot(null);

    if (res.ok) {
      setSlots(res.slots);

      if (res.serverNowMs !== undefined) {
        setNowMs(res.serverNowMs - clockOffsetMs);
      }

      if (res.backpack !== undefined) {
        onBackpackSynced(res.backpack);
      }

      void Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Medium);

      const label =
        res.collectedItemId === 'flour_sack' ? 'Flour Sack' : 'Animal Feed';

      onToast(`Collected +${res.collectedQty ?? 1} ${label} from Windmill!`);
    } else {
      setErrorMsg(res.error ?? 'Could not collect finished product.');
    }
  };

  return (
    <Modal
      visible={visible}
      transparent
      animationType="slide"
      onRequestClose={onClose}
    >
      <View style={styles.backdrop}>
        <View style={styles.sheet}>
          <View style={styles.header}>
            <View style={styles.headerTextCol}>
              <Text style={styles.kicker}>GRAIN MILLSTONE STATION</Text>
              <Text style={styles.title} numberOfLines={1}>
                {buildingTitle}
              </Text>
            </View>
            <Pressable
              accessibilityRole="button"
              accessibilityLabel="Close Windmill grinder"
              onPress={onClose}
              style={styles.closeBtn}
            >
              <Text style={styles.closeBtnText}>✕</Text>
            </Pressable>
          </View>

          <ScrollView
            showsVerticalScrollIndicator={false}
            contentContainerStyle={styles.scrollContent}
          >
            <View style={styles.heroFrame}>
              <Image
                source={WINDMILL_STATION_ART}
                style={styles.heroImage}
                contentFit="cover"
                transition={150}
              />
              <View style={styles.heroCaptionBar}>
                <Text style={styles.heroCaptionText}>
                  Load Corn or Wheat into a hopper, wait for the millstone, then
                  collect your finished goods.
                </Text>
              </View>
            </View>

            <Text style={styles.sectionLabel}>1. CHOOSE GRAIN TO LOAD</Text>
            <View style={styles.recipeRow}>
              {WINDMILL_RECIPE_CARDS.map((recipe) => {
                const isSelected = selectedRecipe === recipe.id;
                const haveQty = getPouchQty(pouchEntries, recipe.inputIcon);

                return (
                  <Pressable
                    key={recipe.id}
                    accessibilityRole="button"
                    onPress={() => {
                      void Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
                      setSelectedRecipe(recipe.id);
                    }}
                    style={[
                      styles.recipeCard,
                      isSelected && styles.recipeCardActive,
                    ]}
                  >
                    <View style={styles.recipeIconsRow}>
                      <AtlasIconSprite iconKey={recipe.inputIcon} size={26} />
                      <Text style={styles.arrowText}>→</Text>
                      <AtlasIconSprite iconKey={recipe.outputIcon} size={26} />
                    </View>
                    <Text style={styles.recipeTitle} numberOfLines={1}>
                      {recipe.outputLabel}
                    </Text>
                    <Text style={styles.recipeMeta} numberOfLines={1}>
                      {recipe.inputQty}× {recipe.inputLabel} · {recipe.durationSec}s
                    </Text>
                    <Text
                      style={[
                        styles.recipePouch,
                        haveQty < recipe.inputQty && styles.recipePouchLow,
                      ]}
                    >
                      In pouch: {haveQty}
                    </Text>
                  </Pressable>
                );
              })}
            </View>

            {errorMsg !== null && (
              <View style={styles.errorBanner}>
                <Text style={styles.errorText}>{errorMsg}</Text>
              </View>
            )}

            <Text style={styles.sectionLabel}>2. MILLSTONE HOPPERS (3 SLOTS)</Text>

            {loading ? (
              <View style={styles.loadingBox}>
                <ActivityIndicator color={WOOD_THEME.inkSecondary} />
                <Text style={styles.loadingText}>Syncing millstones...</Text>
              </View>
            ) : (
              <View style={styles.hopperList}>
                {(slots.length > 0
                  ? slots
                  : [0, 1, 2].map((idx) => ({
                      slotIndex: idx,
                      status: 'IDLE' as const,
                      recipeId: null,
                      inputItemId: null,
                      outputItemId: null,
                      outputQty: 0,
                      startedAtMs: null,
                      readyAtMs: null,
                    }))
                ).map((slot) => {
                  const slotRecipe = resolveRecipeCard(slot.recipeId);
                  const isSlotBusy = busySlot === slot.slotIndex;

                  const isRunning =
                    slot.recipeId !== null &&
                    slot.readyAtMs !== null &&
                    effectiveNowMs < slot.readyAtMs;

                  const isReady =
                    slot.recipeId !== null &&
                    slot.readyAtMs !== null &&
                    effectiveNowMs >= slot.readyAtMs;

                  const totalMs =
                    slot.startedAtMs !== null && slot.readyAtMs !== null
                      ? Math.max(1, slot.readyAtMs - slot.startedAtMs)
                      : slotRecipe.durationSec * 1000;

                  const remMs =
                    slot.readyAtMs !== null
                      ? Math.max(0, slot.readyAtMs - effectiveNowMs)
                      : 0;

                  const progressRatio = isReady
                    ? 1
                    : isRunning
                      ? Math.max(0.06, Math.min(1, 1 - remMs / totalMs))
                      : 0;

                  const canLoadSelected =
                    pouchInputCount >= activeRecipeSpec.inputQty &&
                    busySlot === null;

                  return (
                    <View key={slot.slotIndex} style={styles.hopperCard}>
                      <View style={styles.hopperLeft}>
                        <View style={styles.hopperIconWrap}>
                          <AtlasIconSprite
                            iconKey={
                              slot.recipeId !== null
                                ? slotRecipe.outputIcon
                                : activeRecipeSpec.inputIcon
                            }
                            size={28}
                          />
                        </View>
                        <View style={styles.hopperInfo}>
                          <Text style={styles.hopperTitle}>
                            Hopper {slot.slotIndex + 1} ·{' '}
                            {isReady
                              ? `${slotRecipe.outputLabel} Ready!`
                              : isRunning
                                ? `Grinding ${slotRecipe.outputLabel}...`
                                : 'Empty'}
                          </Text>
                          {isRunning ? (
                            <View style={styles.progressWrap}>
                              <View style={styles.progressTrack}>
                                <View
                                  style={[
                                    styles.progressFill,
                                    {
                                      transform: [{ scaleX: progressRatio }],
                                    },
                                  ]}
                                />
                              </View>
                              <Text style={styles.timerText}>
                                {Math.ceil(remMs / 1000)}s
                              </Text>
                            </View>
                          ) : (
                            <Text style={styles.hopperSub}>
                              {isReady
                                ? `Tap Collect to receive +${slot.outputQty} ${slotRecipe.outputLabel}`
                                : `Load ${activeRecipeSpec.inputQty}× ${activeRecipeSpec.inputLabel} (${activeRecipeSpec.durationSec}s)`}
                            </Text>
                          )}
                        </View>
                      </View>

                      {isReady ? (
                        <Pressable
                          accessibilityRole="button"
                          disabled={isSlotBusy}
                          onPress={() => {
                            void handleCollectSlot(slot.slotIndex);
                          }}
                          style={[
                            styles.collectBtn,
                            isSlotBusy && styles.btnDisabled,
                          ]}
                        >
                          <Text style={styles.collectBtnText}>
                            {isSlotBusy ? '...' : 'Collect'}
                          </Text>
                        </Pressable>
                      ) : isRunning ? (
                        <View style={styles.millingPill}>
                          <Text style={styles.millingPillText}>Grinding</Text>
                        </View>
                      ) : (
                        <Pressable
                          accessibilityRole="button"
                          disabled={!canLoadSelected}
                          onPress={() => {
                            void handleLoadSlot(slot.slotIndex);
                          }}
                          style={[
                            styles.loadBtn,
                            !canLoadSelected && styles.btnDisabled,
                          ]}
                        >
                          <Text style={styles.loadBtnText}>
                            {isSlotBusy ? '...' : 'Load'}
                          </Text>
                        </Pressable>
                      )}
                    </View>
                  );
                })}
              </View>
            )}
          </ScrollView>
        </View>
      </View>
    </Modal>
  );
}

const styles = StyleSheet.create({
  backdrop: {
    flex: 1,
    backgroundColor: 'rgba(18, 12, 7, 0.58)',
    justifyContent: 'flex-end',
  },
  sheet: {
    backgroundColor: WOOD_THEME.sheetBg,
    borderTopLeftRadius: 24,
    borderTopRightRadius: 24,
    borderTopWidth: 2,
    borderColor: WOOD_THEME.sheetBorder,
    maxHeight: '88%',
    paddingBottom: 24,
  },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 18,
    paddingTop: 16,
    paddingBottom: 12,
    borderBottomWidth: 1,
    borderBottomColor: WOOD_THEME.cardBorder,
  },
  headerTextCol: {
    flex: 1,
    paddingRight: 12,
  },
  kicker: {
    fontSize: 11,
    fontWeight: '800',
    letterSpacing: 0.9,
    color: WOOD_THEME.inkSecondary,
  },
  title: {
    fontSize: 20,
    fontWeight: '800',
    color: WOOD_THEME.inkPrimary,
    marginTop: 2,
  },
  closeBtn: {
    width: 44,
    height: 44,
    borderRadius: 12,
    backgroundColor: WOOD_THEME.closeBg,
    alignItems: 'center',
    justifyContent: 'center',
  },
  closeBtnText: {
    color: WOOD_THEME.inkOnDark,
    fontSize: 16,
    fontWeight: '800',
  },
  scrollContent: {
    paddingHorizontal: 18,
    paddingTop: 14,
    paddingBottom: 16,
    gap: 12,
  },
  heroFrame: {
    borderRadius: 16,
    overflow: 'hidden',
    borderWidth: 1.5,
    borderColor: WOOD_THEME.sheetBorder,
    backgroundColor: WOOD_THEME.cardBg,
  },
  heroImage: {
    width: '100%',
    height: 156,
  },
  heroCaptionBar: {
    paddingHorizontal: 12,
    paddingVertical: 8,
    backgroundColor: WOOD_THEME.cardBg,
  },
  heroCaptionText: {
    fontSize: 12.5,
    color: WOOD_THEME.inkSecondary,
    lineHeight: 17,
  },
  sectionLabel: {
    fontSize: 11,
    fontWeight: '800',
    letterSpacing: 0.8,
    color: WOOD_THEME.inkSecondary,
    marginTop: 4,
  },
  recipeRow: {
    flexDirection: 'row',
    gap: 10,
  },
  recipeCard: {
    flex: 1,
    borderRadius: 14,
    padding: 12,
    backgroundColor: WOOD_THEME.cardBg,
    borderWidth: 1.5,
    borderColor: WOOD_THEME.cardBorder,
    gap: 4,
  },
  recipeCardActive: {
    borderColor: WOOD_THEME.ctaGoldBg,
    backgroundColor: WOOD_THEME.cardHighlightBg,
  },
  recipeIconsRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    marginBottom: 2,
  },
  arrowText: {
    fontSize: 14,
    fontWeight: '800',
    color: WOOD_THEME.inkSecondary,
  },
  recipeTitle: {
    fontSize: 14,
    fontWeight: '800',
    color: WOOD_THEME.inkPrimary,
  },
  recipeMeta: {
    fontSize: 11.5,
    color: WOOD_THEME.inkSecondary,
  },
  recipePouch: {
    fontSize: 12,
    fontWeight: '700',
    color: WOOD_THEME.ctaGreenBg,
    fontVariant: ['tabular-nums'],
  },
  recipePouchLow: {
    color: WOOD_THEME.ctaDangerBg,
  },
  errorBanner: {
    borderRadius: 12,
    paddingHorizontal: 12,
    paddingVertical: 9,
    backgroundColor: WOOD_THEME.ctaDangerSoftBg,
    borderWidth: 1,
    borderColor: '#FCA5A5',
  },
  errorText: {
    fontSize: 12.5,
    fontWeight: '700',
    color: WOOD_THEME.ctaDangerText,
  },
  loadingBox: {
    paddingVertical: 24,
    alignItems: 'center',
    gap: 8,
  },
  loadingText: {
    fontSize: 13,
    color: WOOD_THEME.inkSecondary,
  },
  hopperList: {
    gap: 10,
  },
  hopperCard: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 10,
    padding: 12,
    borderRadius: 14,
    backgroundColor: WOOD_THEME.cardBg,
    borderWidth: 1,
    borderColor: WOOD_THEME.cardBorder,
  },
  hopperLeft: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
  },
  hopperIconWrap: {
    width: 44,
    height: 44,
    borderRadius: 12,
    backgroundColor: WOOD_THEME.sheetBg,
    borderWidth: 1,
    borderColor: WOOD_THEME.cardBorder,
    alignItems: 'center',
    justifyContent: 'center',
  },
  hopperInfo: {
    flex: 1,
    gap: 3,
  },
  hopperTitle: {
    fontSize: 13.5,
    fontWeight: '800',
    color: WOOD_THEME.inkPrimary,
  },
  hopperSub: {
    fontSize: 12,
    color: WOOD_THEME.inkSecondary,
  },
  progressWrap: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    marginTop: 2,
  },
  progressTrack: {
    flex: 1,
    height: 8,
    borderRadius: 4,
    backgroundColor: WOOD_THEME.progressTrack,
    overflow: 'hidden',
  },
  progressFill: {
    width: '100%',
    height: '100%',
    backgroundColor: WOOD_THEME.ctaGoldBg,
    transformOrigin: 'left',
  },
  timerText: {
    fontSize: 12,
    fontWeight: '800',
    color: WOOD_THEME.inkHeading,
    minWidth: 28,
    textAlign: 'right',
    fontVariant: ['tabular-nums'],
  },
  loadBtn: {
    minWidth: 74,
    minHeight: 44,
    borderRadius: 12,
    backgroundColor: WOOD_THEME.ctaWoodBg,
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: 14,
  },
  loadBtnText: {
    color: WOOD_THEME.inkOnDark,
    fontSize: 13,
    fontWeight: '800',
  },
  collectBtn: {
    minWidth: 78,
    minHeight: 44,
    borderRadius: 12,
    backgroundColor: WOOD_THEME.ctaGoldBg,
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: 14,
  },
  collectBtnText: {
    color: WOOD_THEME.inkPrimary,
    fontSize: 13,
    fontWeight: '900',
  },
  millingPill: {
    minWidth: 74,
    minHeight: 36,
    borderRadius: 10,
    backgroundColor: WOOD_THEME.tabInactiveBg,
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: 10,
  },
  millingPillText: {
    color: WOOD_THEME.inkSecondary,
    fontSize: 12,
    fontWeight: '700',
  },
  btnDisabled: {
    opacity: 0.45,
  },
});
