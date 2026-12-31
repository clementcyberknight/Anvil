import * as Haptics from 'expo-haptics';
import { Image, type ImageSource } from 'expo-image';
import { useEffect, useRef, useState } from 'react';
import {
  ActivityIndicator,
  Modal,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  View,
} from 'react-native';
import Animated, {
  Easing,
  cancelAnimation,
  useAnimatedStyle,
  useReducedMotion,
  useSharedValue,
  withRepeat,
  withSequence,
  withTiming,
} from 'react-native-reanimated';
import { scheduleOnRN } from 'react-native-worklets';

import { AtlasIconSprite } from '@/components/town/atlas-sprite';
import { WOOD_THEME } from '@/components/town/wood-theme';
import type { GameIconKey } from '@/game/icon-atlas';
import type { BackendPricingItemId } from '@/lib/anvil-live-sync';
import {
  type CraftStationMode,
  type CraftTimingResult,
  type MinigameQuality,
  type MinigameTimingProof,
  startMinigameChallengeRpc,
  submitCraftTimingRpc,
} from '@/lib/sync/occupation-minigames-sync';
import type { ClientShopSupplyState } from '@/lib/sync/shop-supply-sync';

interface CraftInputRequirement {
  readonly itemId: BackendPricingItemId;
  readonly iconKey: GameIconKey;
  readonly label: string;
  readonly qty: number;
}

interface CraftRecipeOption {
  readonly outputItemId: BackendPricingItemId;
  readonly outputIcon: GameIconKey;
  readonly label: string;
  readonly inputs: readonly CraftInputRequirement[];
}

type CraftPhase = 'IDLE' | 'ACTIVE' | 'SUBMITTING' | 'RESULT';

type StrikeMark = 'PENDING' | 'GOLD' | 'GOOD';

const TRACK_WIDTH_FALLBACK = 268;
const NEEDLE_WIDTH = 16;
const OVEN_GOLD_MIN = 0.42;
const OVEN_GOLD_MAX = 0.66;
const FORGE_GOLD_MIN = 0.39;
const FORGE_GOLD_MAX = 0.61;
const FORGE_TOTAL_STRIKES = 3;
const FORGE_DURATIONS_MS: readonly number[] = [900, 760, 660];

const STATION_BACKDROP: Readonly<Record<CraftStationMode, ImageSource>> = {
  BAKER_OVEN: require('@/assets/work-counter/compiled/station-bakery.webp'),
  BLACKSMITH_FORGE: require('@/assets/work-counter/compiled/station-forge.webp'),
};

const BAKER_RECIPES: readonly CraftRecipeOption[] = [
  {
    outputItemId: 'artisan_bread',
    outputIcon: 'artisanBread',
    label: 'Artisan Bread',
    inputs: [
      { itemId: 'flour_sack', iconKey: 'flourSack', label: 'Flour', qty: 1 },
      { itemId: 'firewood', iconKey: 'firewood', label: 'Firewood', qty: 1 },
    ],
  },
  {
    outputItemId: 'golden_cornbread',
    outputIcon: 'goldenCornbread',
    label: 'Cornbread',
    inputs: [
      { itemId: 'flour_sack', iconKey: 'flourSack', label: 'Flour', qty: 1 },
      {
        itemId: 'snow_hen_eggs',
        iconKey: 'snowHenEggs',
        label: 'Eggs',
        qty: 1,
      },
    ],
  },
  {
    outputItemId: 'berry_pie',
    outputIcon: 'berryPie',
    label: 'Berry Pie',
    inputs: [
      { itemId: 'flour_sack', iconKey: 'flourSack', label: 'Flour', qty: 1 },
      {
        itemId: 'mountain_berries',
        iconKey: 'mountainBerries',
        label: 'Berries',
        qty: 1,
      },
    ],
  },
  {
    outputItemId: 'yak_roast',
    outputIcon: 'yakRoast',
    label: 'Yak Roast',
    inputs: [
      {
        itemId: 'raw_yak_meat',
        iconKey: 'rawYakMeat',
        label: 'Yak Meat',
        qty: 1,
      },
      { itemId: 'firewood', iconKey: 'firewood', label: 'Firewood', qty: 1 },
    ],
  },
  {
    outputItemId: 'fish_stew',
    outputIcon: 'fishStew',
    label: 'Fish Stew',
    inputs: [
      { itemId: 'lake_trout', iconKey: 'lakeTrout', label: 'Trout', qty: 1 },
      { itemId: 'firewood', iconKey: 'firewood', label: 'Firewood', qty: 1 },
    ],
  },
];

const FORGE_RECIPES: readonly CraftRecipeOption[] = [
  {
    outputItemId: 'iron_ingot',
    outputIcon: 'ironIngot',
    label: 'Iron Ingot',
    inputs: [
      { itemId: 'iron_ore', iconKey: 'ironOre', label: 'Iron Ore', qty: 1 },
      { itemId: 'coal_chunk', iconKey: 'coalChunk', label: 'Coal', qty: 1 },
    ],
  },
  {
    outputItemId: 'iron_nails',
    outputIcon: 'ironNails',
    label: 'Iron Nails',
    inputs: [
      {
        itemId: 'iron_ingot',
        iconKey: 'ironIngot',
        label: 'Iron Ingot',
        qty: 1,
      },
      { itemId: 'coal_chunk', iconKey: 'coalChunk', label: 'Coal', qty: 1 },
    ],
  },
  {
    outputItemId: 'repair_kit',
    outputIcon: 'toolRepairKit',
    label: 'Repair Kit',
    inputs: [
      {
        itemId: 'iron_ingot',
        iconKey: 'ironIngot',
        label: 'Iron Ingot',
        qty: 1,
      },
      { itemId: 'pine_planks', iconKey: 'pinePlanks', label: 'Planks', qty: 1 },
    ],
  },
  {
    outputItemId: 'gold_ingot',
    outputIcon: 'goldIngot',
    label: 'Gold Ingot',
    inputs: [
      { itemId: 'gold_ore', iconKey: 'goldOre', label: 'Gold Ore', qty: 1 },
      { itemId: 'coal_chunk', iconKey: 'coalChunk', label: 'Coal', qty: 1 },
    ],
  },
];

export interface CraftTimingModalProps {
  readonly visible: boolean;
  readonly buildingId: string;
  readonly buildingTitle: string;
  readonly stationMode: CraftStationMode;
  readonly shopSupply: ClientShopSupplyState | null;
  readonly onResult?: (result: CraftTimingResult) => void;
  readonly onClose: () => void;
}

function triggerQualityHaptic(isGold: boolean): void {
  if (isGold) {
    void Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);
  } else {
    void Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Medium);
  }
}

function readMonotonicMs(): number {
  return Date.now();
}

export function CraftTimingModal({
  visible,
  buildingId,
  buildingTitle,
  stationMode,
  shopSupply,
  onResult,
  onClose,
}: CraftTimingModalProps) {
  const reducedMotion = useReducedMotion();
  const isOven = stationMode === 'BAKER_OVEN';
  const recipes = isOven ? BAKER_RECIPES : FORGE_RECIPES;

  const [selectedRecipeId, setSelectedRecipeId] = useState<BackendPricingItemId>(
    recipes[0].outputItemId,
  );

  const [phase, setPhase] = useState<CraftPhase>('IDLE');
  const [strikeIndex, setStrikeIndex] = useState(0);

  const [strikeMarks, setStrikeMarks] = useState<readonly StrikeMark[]>([
    'PENDING',
    'PENDING',
    'PENDING',
  ]);

  const [trackWidth, setTrackWidth] = useState(TRACK_WIDTH_FALLBACK);
  const [lastResult, setLastResult] = useState<CraftTimingResult | null>(null);

  const [liveSupply, setLiveSupply] = useState<ClientShopSupplyState | null>(
    null,
  );

  const [goldWindow, setGoldWindow] = useState<{
    readonly min: number;
    readonly max: number;
  }>({
    min: isOven ? OVEN_GOLD_MIN : FORGE_GOLD_MIN,
    max: isOven ? OVEN_GOLD_MAX : FORGE_GOLD_MAX,
  });

  const mountedRef = useRef(true);
  const challengeIdRef = useRef<string | null>(null);
  const durationsRef = useRef<readonly number[]>(FORGE_DURATIONS_MS);
  const legStartMsRef = useRef<number>(0);
  const strikeTimingsRef = useRef<number[]>([]);
  const needlePos = useSharedValue(0);
  const toolPulse = useSharedValue(0);

  let selectedRecipe = recipes[0];

  for (const recipe of recipes) {
    if (recipe.outputItemId === selectedRecipeId) {
      selectedRecipe = recipe;
      break;
    }
  }

  useEffect(() => {
    mountedRef.current = true;

    return () => {
      mountedRef.current = false;
      cancelAnimation(needlePos);
      cancelAnimation(toolPulse);
    };
  }, [needlePos, toolPulse]);

  useEffect(() => {
    if (!visible) {
      cancelAnimation(needlePos);
      cancelAnimation(toolPulse);
    }
  }, [needlePos, toolPulse, visible]);

  const activeSupply =
    liveSupply !== null && liveSupply.buildingId === buildingId
      ? liveSupply
      : shopSupply;

  let canAffordInputs = true;

  for (const req of selectedRecipe.inputs) {
    const stock = activeSupply?.stockpile[req.itemId] ?? 0;

    if (stock < req.qty) {
      canAffordInputs = false;
    }
  }

  const startOvenSweep = (customDurationMs?: number) => {
    const duration =
      customDurationMs ?? (reducedMotion ? 3_400 : 2_350);

    legStartMsRef.current = readMonotonicMs();
    cancelAnimation(needlePos);
    needlePos.set(0);
    needlePos.set(
      withTiming(1, {
        duration,
        easing: Easing.inOut(Easing.sin),
      }),
    );
  };

  const startForgeSweep = (idx: number, customDurations?: readonly number[]) => {
    const activeDurations = customDurations ?? durationsRef.current;
    const rawMs = activeDurations[idx];

    const duration =
      rawMs !== undefined
        ? rawMs
        : reducedMotion
          ? Math.round((FORGE_DURATIONS_MS[idx] ?? 760) * 1.45)
          : (FORGE_DURATIONS_MS[idx] ?? 760);

    legStartMsRef.current = readMonotonicMs();
    cancelAnimation(needlePos);
    needlePos.set(0);
    needlePos.set(
      withRepeat(
        withTiming(1, {
          duration,
          easing: Easing.inOut(Easing.quad),
        }),
        -1,
        true,
      ),
    );
  };

  const handleClose = () => {
    cancelAnimation(needlePos);
    cancelAnimation(toolPulse);
    setPhase('IDLE');
    setLastResult(null);
    onClose();
  };

  const handleSelectRecipe = (itemId: BackendPricingItemId) => {
    if (phase === 'ACTIVE' || phase === 'SUBMITTING') {
      return;
    }

    void Haptics.selectionAsync();
    setSelectedRecipeId(itemId);
    setLastResult(null);
    setPhase('IDLE');
    setStrikeIndex(0);
    setStrikeMarks(['PENDING', 'PENDING', 'PENDING']);
  };

  const submitCraft = async (
    quality: MinigameQuality,
    timings: readonly number[],
  ) => {
    setPhase('SUBMITTING');

    const proof: MinigameTimingProof | null =
      challengeIdRef.current !== null
        ? {
            challengeId: challengeIdRef.current,
            strikeTimingsMs: timings,
          }
        : null;

    const result = await submitCraftTimingRpc(
      buildingId,
      stationMode,
      selectedRecipe.outputItemId,
      quality,
      proof,
    );

    if (!mountedRef.current) {
      return;
    }

    if (result.shopSupply !== undefined && result.shopSupply !== null) {
      setLiveSupply(result.shopSupply);
    }

    setLastResult(result);
    setPhase('RESULT');
    onResult?.(result);
  };

  const commitOvenPull = (pos: number) => {
    const legElapsed = Math.max(45, readMonotonicMs() - legStartMsRef.current);
    const isPerfect = pos >= goldWindow.min && pos <= goldWindow.max;
    const quality: MinigameQuality = isPerfect ? 'PERFECT' : 'GOOD';

    triggerQualityHaptic(isPerfect);
    void submitCraft(quality, [legElapsed]);
  };

  const commitForgeStrike = (pos: number) => {
    const legElapsed = Math.max(45, readMonotonicMs() - legStartMsRef.current);
    const nextTimings = [...strikeTimingsRef.current, legElapsed];
    strikeTimingsRef.current = nextTimings;

    const isGold = pos >= goldWindow.min && pos <= goldWindow.max;
    const nextMark: StrikeMark = isGold ? 'GOLD' : 'GOOD';

    triggerQualityHaptic(isGold);

    if (!reducedMotion) {
      toolPulse.set(
        withSequence(
          withTiming(1, { duration: 85, easing: Easing.out(Easing.quad) }),
          withTiming(0, { duration: 160, easing: Easing.inOut(Easing.quad) }),
        ),
      );
    }

    const updatedMarks: StrikeMark[] = [...strikeMarks];

    updatedMarks[strikeIndex] = nextMark;
    setStrikeMarks(updatedMarks);

    if (strikeIndex + 1 < FORGE_TOTAL_STRIKES) {
      const nextIdx = strikeIndex + 1;

      setStrikeIndex(nextIdx);
      startForgeSweep(nextIdx);

      return;
    }

    let goldHits = 0;

    for (const mark of updatedMarks) {
      if (mark === 'GOLD') {
        goldHits += 1;
      }
    }

    const quality: MinigameQuality = goldHits >= 2 ? 'PERFECT' : 'GOOD';

    void submitCraft(quality, nextTimings);
  };

  const handlePrimaryAction = () => {
    if (phase === 'SUBMITTING') {
      return;
    }

    if (phase === 'ACTIVE') {
      const capturedPos = needlePos.get();

      cancelAnimation(needlePos);

      if (mountedRef.current) {
        if (isOven) {
          scheduleOnRN(commitOvenPull, capturedPos);
        } else {
          scheduleOnRN(commitForgeStrike, capturedPos);
        }
      }

      return;
    }

    void Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
    setLastResult(null);
    setStrikeIndex(0);
    setStrikeMarks(['PENDING', 'PENDING', 'PENDING']);
    strikeTimingsRef.current = [];
    challengeIdRef.current = null;

    void (async () => {
      const ch = await startMinigameChallengeRpc(
        isOven ? 'CRAFT_OVEN' : 'CRAFT_FORGE',
        Boolean(reducedMotion),
      );

      if (!mountedRef.current) return;

      if (
        ch.ok &&
        ch.challengeId !== undefined &&
        ch.durationsMs !== undefined &&
        ch.durationsMs.length >= (isOven ? 1 : FORGE_TOTAL_STRIKES) &&
        ch.goldMin !== undefined &&
        ch.goldMax !== undefined
      ) {
        challengeIdRef.current = ch.challengeId;
        durationsRef.current = ch.durationsMs;
        setGoldWindow({ min: ch.goldMin, max: ch.goldMax });
        setPhase('ACTIVE');

        if (isOven) {
          startOvenSweep(ch.durationsMs[0]);
        } else {
          startForgeSweep(0, ch.durationsMs);
        }

        return;
      }

      durationsRef.current = FORGE_DURATIONS_MS.map((ms) =>
        reducedMotion ? Math.round(ms * 1.45) : ms,
      );
      setGoldWindow({
        min: isOven ? OVEN_GOLD_MIN : FORGE_GOLD_MIN,
        max: isOven ? OVEN_GOLD_MAX : FORGE_GOLD_MAX,
      });
      setPhase('ACTIVE');

      if (isOven) {
        startOvenSweep();
      } else {
        startForgeSweep(0, durationsRef.current);
      }
    })();
  };

  const needleAnimatedStyle = useAnimatedStyle(() => {
    const travel = Math.max(1, trackWidth - NEEDLE_WIDTH);
    const x = needlePos.get() * travel;

    return {
      transform: [{ translateX: x }],
    };
  });

  const toolAnimatedStyle = useAnimatedStyle(() => {
    const rotateDeg = reducedMotion ? 0 : toolPulse.get() * -26;
    const scaleVal = reducedMotion ? 1 : 1 + toolPulse.get() * 0.08;

    return {
      transform: [{ rotate: `${rotateDeg}deg` }, { scale: scaleVal }],
    };
  });

  const shelfQty = activeSupply?.shelfStock[selectedRecipe.outputItemId] ?? 0;

  return (
    <Modal
      visible={visible}
      transparent
      animationType="fade"
      onRequestClose={handleClose}
    >
      <View style={styles.backdrop}>
        <View style={styles.sheet}>
          <View style={styles.headerRow}>
            <View style={styles.headerLeft}>
              <View style={styles.iconBadge}>
                <AtlasIconSprite
                  iconKey={isOven ? 'bakingPeel' : 'forgeTongs'}
                  size={28}
                />
              </View>
              <View style={styles.flexOne}>
                <Text style={styles.eyebrow}>
                  {isOven ? 'BAKERY OVEN' : 'BLACKSMITH FORGE'}
                </Text>
                <Text style={styles.title} numberOfLines={1}>
                  {buildingTitle}
                </Text>
              </View>
            </View>
            <Pressable
              accessibilityRole="button"
              accessibilityLabel="Close craft timing mini-game"
              onPress={handleClose}
              style={({ pressed }) => [
                styles.closeBtn,
                pressed && styles.pressed,
              ]}
            >
              <Text style={styles.closeBtnText}>×</Text>
            </Pressable>
          </View>

          <ScrollView
            style={styles.scrollArea}
            contentContainerStyle={styles.scrollContent}
            showsVerticalScrollIndicator={false}
          >
            <Text style={styles.sectionLabel}>
              {isOven ? 'CHOOSE RECIPE TO BAKE' : 'CHOOSE ITEM TO FORGE'}
            </Text>

            <View style={styles.recipeGrid}>
              {recipes.map((recipe) => {
                const isSelected =
                  recipe.outputItemId === selectedRecipe.outputItemId;

                const stockOnShelf =
                  activeSupply?.shelfStock[recipe.outputItemId] ?? 0;

                return (
                  <Pressable
                    key={recipe.outputItemId}
                    accessibilityRole="button"
                    onPress={() => {
                      handleSelectRecipe(recipe.outputItemId);
                    }}
                    style={[
                      styles.recipeChip,
                      isSelected && styles.recipeChipSelected,
                    ]}
                  >
                    <AtlasIconSprite iconKey={recipe.outputIcon} size={24} />
                    <View style={styles.flexOne}>
                      <Text
                        style={[
                          styles.recipeChipTitle,
                          isSelected && styles.recipeChipTitleSelected,
                        ]}
                        numberOfLines={1}
                      >
                        {recipe.label}
                      </Text>
                      <Text style={styles.recipeChipSub}>
                        Shelf: {stockOnShelf}
                      </Text>
                    </View>
                  </Pressable>
                );
              })}
            </View>

            <View style={styles.inputsBar}>
              <Text style={styles.inputsHeading}>
                INPUTS VS {isOven ? 'BAKERY' : 'FORGE'} STOCKPILE
              </Text>
              <View style={styles.inputsRow}>
                {selectedRecipe.inputs.map((req) => {
                  const have = activeSupply?.stockpile[req.itemId] ?? 0;
                  const enough = have >= req.qty;

                  return (
                    <View
                      key={`${selectedRecipe.outputItemId}_${req.itemId}`}
                      style={[
                        styles.inputPill,
                        enough ? styles.inputPillOk : styles.inputPillShort,
                      ]}
                    >
                      <AtlasIconSprite iconKey={req.iconKey} size={18} />
                      <Text style={styles.inputPillLabel}>{req.label}</Text>
                      <Text
                        style={[
                          styles.inputPillQty,
                          enough ? styles.qtyOk : styles.qtyShort,
                        ]}
                      >
                        {have}/{req.qty}
                      </Text>
                    </View>
                  );
                })}
                <View style={styles.shelfSummaryPill}>
                  <AtlasIconSprite
                    iconKey={selectedRecipe.outputIcon}
                    size={16}
                  />
                  <Text style={styles.shelfSummaryText}>Shelf {shelfQty}</Text>
                </View>
              </View>
            </View>

            <View style={styles.stageFrame}>
              <Image
                source={STATION_BACKDROP[stationMode]}
                style={StyleSheet.absoluteFill}
                contentFit="cover"
                transition={160}
              />
              <View style={styles.stageScrim} />

              <Animated.View style={[styles.toolCircle, toolAnimatedStyle]}>
                <AtlasIconSprite
                  iconKey={
                    phase === 'RESULT' && lastResult?.ok
                      ? selectedRecipe.outputIcon
                      : isOven
                        ? 'bakingPeel'
                        : 'builderHammer'
                  }
                  size={38}
                />
              </Animated.View>

              {!isOven ? (
                <View style={styles.strikePipsRow}>
                  {strikeMarks.map((mark, idx) => {
                    const isCurrent =
                      phase === 'ACTIVE' && idx === strikeIndex;

                    return (
                      <View
                        key={`strike_${idx}`}
                        style={[
                          styles.strikePip,
                          isCurrent && styles.strikePipActive,
                          mark === 'GOLD' && styles.strikePipGold,
                          mark === 'GOOD' && styles.strikePipGood,
                        ]}
                      >
                        <Text
                          style={[
                            styles.strikePipText,
                            (mark === 'GOLD' || mark === 'GOOD') &&
                              styles.strikePipTextLight,
                          ]}
                        >
                          {mark === 'GOLD'
                            ? 'GOLD'
                            : mark === 'GOOD'
                              ? 'HIT'
                              : `HIT ${idx + 1}`}
                        </Text>
                      </View>
                    );
                  })}
                </View>
              ) : null}

              <View style={styles.promptPill}>
                <Text style={styles.promptText}>
                  {phase === 'IDLE'
                    ? isOven
                      ? 'Tap Bake, then Pull Tray at golden crust for +2 shelf stock!'
                      : 'Tap Heat & Hammer, land 2+ gold anvil strikes for +2 shelf stock!'
                    : phase === 'ACTIVE'
                      ? isOven
                        ? 'COOL → GOLDEN CRUST → SCORCHED! Tap PULL TRAY now!'
                        : `Strike ${strikeIndex + 1} of ${FORGE_TOTAL_STRIKES} — hit the gold sweet spot!`
                      : phase === 'SUBMITTING'
                        ? isOven
                          ? 'Pulling tray from oven...'
                          : 'Quenching steel & shelving...'
                        : lastResult?.ok
                          ? `${lastResult.quality === 'PERFECT' ? 'PERFECT CRAFT! ' : 'GOOD CRAFT! '}+${lastResult.outputQty} ${selectedRecipe.label} · +${Math.floor(lastResult.earnedFc)} FC`
                          : (lastResult?.error ??
                            'Could not complete crafting.')}
                </Text>
              </View>

              <View
                style={styles.track}
                onLayout={(event) => {
                  const w = Math.floor(event.nativeEvent.layout.width);

                  if (w > 60) {
                    setTrackWidth(w);
                  }
                }}
              >
                {isOven ? (
                  <>
                    <View style={styles.ovenCoolBand} />
                    <View
                      style={[
                        styles.ovenGoldBand,
                        {
                          left: `${Math.round(goldWindow.min * 100)}%`,
                          width: `${Math.max(10, Math.round((goldWindow.max - goldWindow.min) * 100))}%`,
                        },
                      ]}
                    />
                    <View style={styles.ovenScorchBand} />
                  </>
                ) : (
                  <>
                    <View style={styles.forgeGoodBand} />
                    <View
                      style={[
                        styles.forgeGoldBand,
                        {
                          left: `${Math.round(goldWindow.min * 100)}%`,
                          width: `${Math.max(10, Math.round((goldWindow.max - goldWindow.min) * 100))}%`,
                        },
                      ]}
                    />
                  </>
                )}
                <Animated.View style={[styles.needle, needleAnimatedStyle]} />
              </View>
            </View>

            {phase === 'RESULT' && lastResult !== null ? (
              <View
                style={[
                  styles.resultBanner,
                  lastResult.ok ? styles.resultOk : styles.resultErr,
                ]}
              >
                {lastResult.ok ? (
                  <View style={styles.resultRow}>
                    <View style={styles.resultStat}>
                      <AtlasIconSprite
                        iconKey={selectedRecipe.outputIcon}
                        size={20}
                      />
                      <Text style={styles.resultStatText}>
                        +{lastResult.outputQty} Shelf Stock
                      </Text>
                    </View>
                    <View style={styles.resultStat}>
                      <AtlasIconSprite iconKey="frostCoin" size={20} />
                      <Text style={styles.resultStatText}>
                        +{Math.floor(lastResult.earnedFc)} FC
                      </Text>
                    </View>
                  </View>
                ) : (
                  <Text style={styles.errText}>
                    {lastResult.error ?? 'Missing raw materials.'}
                  </Text>
                )}
              </View>
            ) : null}

            <Pressable
              accessibilityRole="button"
              disabled={phase === 'SUBMITTING'}
              onPress={handlePrimaryAction}
              style={({ pressed }) => [
                phase === 'ACTIVE'
                  ? styles.actionActiveBtn
                  : canAffordInputs
                    ? styles.actionStartBtn
                    : styles.actionMutedBtn,
                phase === 'SUBMITTING' && styles.disabledBtn,
                pressed && phase !== 'SUBMITTING' && styles.pressed,
              ]}
            >
              {phase === 'SUBMITTING' ? (
                <ActivityIndicator size="small" color={WOOD_THEME.inkOnDark} />
              ) : (
                <Text style={styles.actionBtnText}>
                  {phase === 'ACTIVE'
                    ? isOven
                      ? 'PULL TRAY'
                      : `STRIKE ANVIL (${strikeIndex + 1}/${FORGE_TOTAL_STRIKES})`
                    : isOven
                      ? canAffordInputs
                        ? 'Bake'
                        : 'Try Bake (Low Stock)'
                      : canAffordInputs
                        ? 'Heat & Hammer'
                        : 'Try Forge (Low Stock)'}
                </Text>
              )}
            </Pressable>
          </ScrollView>
        </View>
      </View>
    </Modal>
  );
}

const styles = StyleSheet.create({
  flexOne: {
    flex: 1,
  },
  backdrop: {
    flex: 1,
    backgroundColor: WOOD_THEME.backdrop,
    justifyContent: 'center',
    alignItems: 'center',
    padding: 16,
  },
  sheet: {
    width: '100%',
    maxWidth: 420,
    maxHeight: '92%',
    backgroundColor: WOOD_THEME.sheetBg,
    borderRadius: 24,
    borderWidth: 2,
    borderColor: WOOD_THEME.sheetBorder,
    overflow: 'hidden',
  },
  headerRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 10,
    paddingHorizontal: 16,
    paddingTop: 14,
    paddingBottom: 10,
    borderBottomWidth: 1,
    borderBottomColor: WOOD_THEME.cardBorder,
  },
  headerLeft: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    flex: 1,
  },
  iconBadge: {
    width: 44,
    height: 44,
    borderRadius: 12,
    backgroundColor: WOOD_THEME.cardBg,
    borderWidth: 1.5,
    borderColor: WOOD_THEME.cardBorder,
    alignItems: 'center',
    justifyContent: 'center',
  },
  eyebrow: {
    fontSize: 10,
    fontWeight: '800',
    letterSpacing: 0.8,
    color: WOOD_THEME.ctaWoodBg,
  },
  title: {
    fontSize: 17,
    fontWeight: '900',
    color: WOOD_THEME.inkPrimary,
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
    fontSize: 22,
    fontWeight: '800',
    color: WOOD_THEME.inkOnDark,
    lineHeight: 24,
  },
  scrollArea: {
    width: '100%',
  },
  scrollContent: {
    padding: 14,
    gap: 11,
  },
  sectionLabel: {
    fontSize: 10.5,
    fontWeight: '800',
    letterSpacing: 0.6,
    color: WOOD_THEME.inkMuted,
  },
  recipeGrid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 7,
  },
  recipeChip: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 7,
    minWidth: '47%',
    flexGrow: 1,
    minHeight: 46,
    backgroundColor: WOOD_THEME.tabInactiveBg,
    borderRadius: 12,
    borderWidth: 1.5,
    borderColor: WOOD_THEME.cardBorder,
    paddingHorizontal: 9,
    paddingVertical: 7,
  },
  recipeChipSelected: {
    backgroundColor: WOOD_THEME.cardHighlightBg,
    borderColor: WOOD_THEME.tabActiveBorder,
    borderWidth: 2,
  },
  recipeChipTitle: {
    fontSize: 12,
    fontWeight: '800',
    color: WOOD_THEME.inkHeading,
  },
  recipeChipTitleSelected: {
    color: WOOD_THEME.inkPrimary,
  },
  recipeChipSub: {
    fontSize: 10.5,
    fontWeight: '600',
    color: WOOD_THEME.inkMuted,
    fontVariant: ['tabular-nums'],
  },
  inputsBar: {
    backgroundColor: WOOD_THEME.cardBg,
    borderRadius: 12,
    borderWidth: 1,
    borderColor: WOOD_THEME.cardBorder,
    paddingHorizontal: 10,
    paddingVertical: 8,
    gap: 6,
  },
  inputsHeading: {
    fontSize: 9.5,
    fontWeight: '800',
    letterSpacing: 0.5,
    color: WOOD_THEME.inkMuted,
  },
  inputsRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    alignItems: 'center',
    gap: 6,
  },
  inputPill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    borderRadius: 9,
    borderWidth: 1,
    paddingHorizontal: 7,
    paddingVertical: 4,
  },
  inputPillOk: {
    backgroundColor: WOOD_THEME.cardHighlightBg,
    borderColor: WOOD_THEME.progressGood,
  },
  inputPillShort: {
    backgroundColor: WOOD_THEME.ctaDangerSoftBg,
    borderColor: WOOD_THEME.ctaDangerBg,
  },
  inputPillLabel: {
    fontSize: 11,
    fontWeight: '700',
    color: WOOD_THEME.inkPrimary,
  },
  inputPillQty: {
    fontSize: 11,
    fontWeight: '900',
    fontVariant: ['tabular-nums'],
  },
  qtyOk: {
    color: WOOD_THEME.progressGood,
  },
  qtyShort: {
    color: WOOD_THEME.ctaDangerText,
  },
  shelfSummaryPill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    backgroundColor: WOOD_THEME.sheetDeepBg,
    borderRadius: 9,
    paddingHorizontal: 7,
    paddingVertical: 4,
    marginLeft: 'auto',
  },
  shelfSummaryText: {
    fontSize: 11,
    fontWeight: '800',
    color: WOOD_THEME.inkHeading,
    fontVariant: ['tabular-nums'],
  },
  stageFrame: {
    borderRadius: 16,
    borderWidth: 1.5,
    borderColor: WOOD_THEME.sheetBorder,
    padding: 12,
    minHeight: 196,
    justifyContent: 'flex-end',
    alignItems: 'center',
    gap: 9,
    overflow: 'hidden',
    position: 'relative',
  },
  stageScrim: {
    position: 'absolute',
    top: 0,
    right: 0,
    bottom: 0,
    left: 0,
    backgroundColor: 'rgba(28, 16, 8, 0.34)',
  },
  toolCircle: {
    width: 56,
    height: 56,
    borderRadius: 28,
    backgroundColor: 'rgba(255, 249, 236, 0.92)',
    borderWidth: 2,
    borderColor: WOOD_THEME.sheetBorder,
    alignItems: 'center',
    justifyContent: 'center',
  },
  strikePipsRow: {
    flexDirection: 'row',
    gap: 6,
    width: '100%',
  },
  strikePip: {
    flex: 1,
    minHeight: 26,
    borderRadius: 8,
    backgroundColor: 'rgba(255, 249, 236, 0.88)',
    borderWidth: 1,
    borderColor: WOOD_THEME.cardBorder,
    alignItems: 'center',
    justifyContent: 'center',
  },
  strikePipActive: {
    borderColor: WOOD_THEME.ctaGoldBg,
    borderWidth: 2,
  },
  strikePipGold: {
    backgroundColor: WOOD_THEME.ctaGoldBg,
    borderColor: WOOD_THEME.ctaGoldBorder,
  },
  strikePipGood: {
    backgroundColor: WOOD_THEME.ctaGreenBg,
    borderColor: WOOD_THEME.progressGood,
  },
  strikePipText: {
    fontSize: 10,
    fontWeight: '800',
    color: WOOD_THEME.inkHeading,
  },
  strikePipTextLight: {
    color: WOOD_THEME.inkOnDark,
  },
  promptPill: {
    width: '100%',
    backgroundColor: 'rgba(255, 249, 236, 0.94)',
    borderRadius: 10,
    borderWidth: 1,
    borderColor: WOOD_THEME.cardBorder,
    paddingHorizontal: 10,
    paddingVertical: 6,
  },
  promptText: {
    fontSize: 12,
    fontWeight: '800',
    color: WOOD_THEME.inkPrimary,
    textAlign: 'center',
  },
  track: {
    width: '100%',
    height: 32,
    borderRadius: 16,
    backgroundColor: WOOD_THEME.inkHeading,
    borderWidth: 1.5,
    borderColor: WOOD_THEME.sheetBorder,
    overflow: 'hidden',
    justifyContent: 'center',
    position: 'relative',
  },
  ovenCoolBand: {
    position: 'absolute',
    left: 0,
    width: '42%',
    top: 0,
    bottom: 0,
    backgroundColor: '#5B8FB9',
    opacity: 0.72,
  },
  ovenGoldBand: {
    position: 'absolute',
    left: '42%',
    width: '24%',
    top: 0,
    bottom: 0,
    backgroundColor: WOOD_THEME.ctaGoldBg,
  },
  ovenScorchBand: {
    position: 'absolute',
    left: '66%',
    width: '34%',
    top: 0,
    bottom: 0,
    backgroundColor: WOOD_THEME.ctaDangerBg,
    opacity: 0.85,
  },
  forgeGoodBand: {
    position: 'absolute',
    left: '22%',
    width: '56%',
    top: 0,
    bottom: 0,
    backgroundColor: WOOD_THEME.progressGood,
    opacity: 0.78,
  },
  forgeGoldBand: {
    position: 'absolute',
    left: '39%',
    width: '22%',
    top: 0,
    bottom: 0,
    backgroundColor: WOOD_THEME.ctaGoldBg,
  },
  needle: {
    position: 'absolute',
    left: 0,
    width: NEEDLE_WIDTH,
    height: 28,
    borderRadius: 7,
    backgroundColor: WOOD_THEME.inkOnDark,
    borderWidth: 2.5,
    borderColor: WOOD_THEME.inkPrimary,
  },
  resultBanner: {
    borderRadius: 12,
    borderWidth: 1.5,
    padding: 10,
  },
  resultOk: {
    backgroundColor: WOOD_THEME.cardHighlightBg,
    borderColor: WOOD_THEME.badgeGoldBorder,
  },
  resultErr: {
    backgroundColor: WOOD_THEME.ctaDangerSoftBg,
    borderColor: WOOD_THEME.ctaDangerBg,
  },
  resultRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-around',
  },
  resultStat: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
  },
  resultStatText: {
    fontSize: 13,
    fontWeight: '900',
    color: WOOD_THEME.inkPrimary,
    fontVariant: ['tabular-nums'],
  },
  errText: {
    fontSize: 12,
    fontWeight: '700',
    color: WOOD_THEME.ctaDangerText,
    textAlign: 'center',
  },
  actionStartBtn: {
    minHeight: 48,
    borderRadius: 14,
    backgroundColor: WOOD_THEME.ctaGoldBg,
    borderWidth: 1.5,
    borderColor: WOOD_THEME.ctaGoldBorder,
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: 16,
  },
  actionMutedBtn: {
    minHeight: 48,
    borderRadius: 14,
    backgroundColor: WOOD_THEME.ctaWoodBg,
    borderWidth: 1.5,
    borderColor: WOOD_THEME.sheetBorder,
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: 16,
  },
  actionActiveBtn: {
    minHeight: 52,
    borderRadius: 14,
    backgroundColor: WOOD_THEME.ctaGreenBg,
    borderWidth: 1.5,
    borderColor: WOOD_THEME.inkHeading,
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: 16,
  },
  actionBtnText: {
    fontSize: 15,
    fontWeight: '900',
    color: WOOD_THEME.inkOnDark,
  },
  disabledBtn: {
    opacity: 0.55,
  },
  pressed: {
    transform: [{ scale: 0.96 }],
  },
});
