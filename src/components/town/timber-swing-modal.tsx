import { Image } from 'expo-image';
import * as Haptics from 'expo-haptics';
import { useEffect, useRef, useState } from 'react';
import {
  ActivityIndicator,
  Modal,
  Pressable,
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
import {
  type MinigameQuality,
  type MinigameTimingProof,
  startMinigameChallengeRpc,
  submitTimberSwingRpc,
  type TimberSwingResult,
} from '@/lib/sync/occupation-minigames-sync';
import type { WorkPouchDestination } from '@/lib/sync/work-pouch-sync';

const TIMBER_STATION_ART = require('@/assets/work-counter/compiled/station-timber.webp');

type SwingPhase = 'IDLE' | 'SWINGING' | 'SUBMITTING' | 'RESULT';

type SwingMark = 'PENDING' | 'GOLD' | 'GOOD';

const TOTAL_SWINGS = 3;
const TRACK_WIDTH_FALLBACK = 276;
const NEEDLE_WIDTH = 16;
const GOLD_MIN = 0.4;
const GOLD_MAX = 0.6;
const SWING_DURATIONS_MS: readonly number[] = [920, 780, 680];

export interface TimberSwingModalProps {
  readonly visible: boolean;
  readonly buildingTitle?: string;
  readonly destination?: WorkPouchDestination;
  readonly employerLabel?: string | null;
  readonly isWorkHours?: boolean;
  readonly tileX?: number;
  readonly tileY?: number;
  readonly onResult?: (result: TimberSwingResult) => void;
  readonly onClose: () => void;
}

function triggerHitHaptic(isGold: boolean): void {
  if (isGold) {
    void Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);
  } else {
    void Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Medium);
  }
}

export function TimberSwingModal({
  visible,
  buildingTitle = 'Pine Timber Grove',
  destination = 'PERSONAL_POUCH',
  employerLabel = null,
  isWorkHours = false,
  tileX,
  tileY,
  onResult,
  onClose,
}: TimberSwingModalProps) {
  const reducedMotion = useReducedMotion();

  const [phase, setPhase] = useState<SwingPhase>('IDLE');
  const [swingIndex, setSwingIndex] = useState(0);

  const [marks, setMarks] = useState<readonly SwingMark[]>([
    'PENDING',
    'PENDING',
    'PENDING',
  ]);

  const [trackWidth, setTrackWidth] = useState(TRACK_WIDTH_FALLBACK);
  const [lastResult, setLastResult] = useState<TimberSwingResult | null>(null);

  const [resolvedDestination, setResolvedDestination] =
    useState<WorkPouchDestination>(destination);

  const [resolvedEmployer, setResolvedEmployer] = useState<string | null>(
    employerLabel,
  );

  const [goldWindow, setGoldWindow] = useState<{
    readonly min: number;
    readonly max: number;
  }>({ min: GOLD_MIN, max: GOLD_MAX });

  const mountedRef = useRef(true);
  const challengeIdRef = useRef<string | null>(null);
  const durationsRef = useRef<readonly number[]>(SWING_DURATIONS_MS);
  const legStartMsRef = useRef<number>(0);
  const strikeTimingsRef = useRef<number[]>([]);
  const needlePos = useSharedValue(0);
  const axeRecoil = useSharedValue(0);

  useEffect(() => {
    mountedRef.current = true;

    return () => {
      mountedRef.current = false;
      cancelAnimation(needlePos);
      cancelAnimation(axeRecoil);
    };
  }, [axeRecoil, needlePos]);

  useEffect(() => {
    if (!visible) {
      cancelAnimation(needlePos);
      cancelAnimation(axeRecoil);
    }
  }, [axeRecoil, needlePos, visible]);

  const startNeedleForSwing = (idx: number, customDurations?: readonly number[]) => {
    const activeDurations = customDurations ?? durationsRef.current;
    const rawMs = activeDurations[idx];

    const duration =
      rawMs !== undefined
        ? rawMs
        : reducedMotion
          ? Math.round((SWING_DURATIONS_MS[idx] ?? 760) * 1.45)
          : (SWING_DURATIONS_MS[idx] ?? 760);

    legStartMsRef.current = Date.now();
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

  const resetSession = () => {
    cancelAnimation(needlePos);
    cancelAnimation(axeRecoil);
    needlePos.set(0);
    axeRecoil.set(0);
    setSwingIndex(0);
    setMarks(['PENDING', 'PENDING', 'PENDING']);
    setLastResult(null);
    setPhase('IDLE');
  };

  const handleClose = () => {
    resetSession();
    onClose();
  };

  const handleStartChopping = () => {
    if (phase === 'SWINGING' || phase === 'SUBMITTING') {
      return;
    }

    void Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
    setLastResult(null);
    setMarks(['PENDING', 'PENDING', 'PENDING']);
    setSwingIndex(0);
    strikeTimingsRef.current = [];
    challengeIdRef.current = null;

    void (async () => {
      const ch = await startMinigameChallengeRpc(
        'TIMBER_SWING',
        Boolean(reducedMotion),
      );

      if (!mountedRef.current) return;

      if (
        ch.ok &&
        ch.challengeId !== undefined &&
        ch.durationsMs !== undefined &&
        ch.durationsMs.length >= TOTAL_SWINGS &&
        ch.goldMin !== undefined &&
        ch.goldMax !== undefined
      ) {
        challengeIdRef.current = ch.challengeId;
        durationsRef.current = ch.durationsMs;
        setGoldWindow({ min: ch.goldMin, max: ch.goldMax });
        setPhase('SWINGING');
        startNeedleForSwing(0, ch.durationsMs);

        return;
      }

      durationsRef.current = SWING_DURATIONS_MS.map((ms) =>
        reducedMotion ? Math.round(ms * 1.45) : ms,
      );
      setGoldWindow({ min: GOLD_MIN, max: GOLD_MAX });
      setPhase('SWINGING');
      startNeedleForSwing(0, durationsRef.current);
    })();
  };

  const commitSwing = async (pos: number) => {
    const legElapsed = Math.max(45, Date.now() - legStartMsRef.current);
    const nextTimings = [...strikeTimingsRef.current, legElapsed];
    strikeTimingsRef.current = nextTimings;

    const isGold = pos >= goldWindow.min && pos <= goldWindow.max;
    const nextMark: SwingMark = isGold ? 'GOLD' : 'GOOD';

    triggerHitHaptic(isGold);

    if (!reducedMotion) {
      axeRecoil.set(
        withSequence(
          withTiming(1, { duration: 90, easing: Easing.out(Easing.quad) }),
          withTiming(0, { duration: 180, easing: Easing.inOut(Easing.quad) }),
        ),
      );
    }

    const updatedMarks: SwingMark[] = [...marks];

    updatedMarks[swingIndex] = nextMark;
    setMarks(updatedMarks);

    if (swingIndex + 1 < TOTAL_SWINGS) {
      const nextIdx = swingIndex + 1;

      setSwingIndex(nextIdx);
      startNeedleForSwing(nextIdx);

      return;
    }

    cancelAnimation(needlePos);
    setPhase('SUBMITTING');

    let goldHits = 0;

    for (const mark of updatedMarks) {
      if (mark === 'GOLD') {
        goldHits += 1;
      }
    }

    const quality: MinigameQuality = goldHits >= 2 ? 'PERFECT' : 'GOOD';

    const proof: MinigameTimingProof | null =
      challengeIdRef.current !== null
        ? {
            challengeId: challengeIdRef.current,
            strikeTimingsMs: nextTimings,
          }
        : null;

    const result = await submitTimberSwingRpc(quality, tileX, tileY, proof);

    if (!mountedRef.current) {
      return;
    }

    setResolvedDestination(result.destination);

    if (result.employerLabel !== undefined && result.employerLabel !== null) {
      setResolvedEmployer(result.employerLabel);
    }

    setLastResult(result);
    setPhase('RESULT');
    onResult?.(result);
  };

  const handlePressStrike = () => {
    if (phase !== 'SWINGING') {
      return;
    }

    const capturedPos = needlePos.get();

    cancelAnimation(needlePos);

    if (mountedRef.current) {
      scheduleOnRN(commitSwing, capturedPos);
    }
  };

  const needleAnimatedStyle = useAnimatedStyle(() => {
    const travel = Math.max(1, trackWidth - NEEDLE_WIDTH);
    const x = needlePos.get() * travel;

    return {
      transform: [{ translateX: x }],
    };
  });

  const axeAnimatedStyle = useAnimatedStyle(() => {
    const angle = reducedMotion ? 0 : axeRecoil.get() * -28;
    const ty = reducedMotion ? 0 : axeRecoil.get() * 6;

    return {
      transform: [{ translateY: ty }, { rotate: `${angle}deg` }],
    };
  });

  const goesToWorkPouch = resolvedDestination === 'WORK_POUCH';

  const badgeTitle = goesToWorkPouch
    ? `Business Pouch · ${resolvedEmployer ?? buildingTitle}`
    : 'Personal Pouch';

  const badgeHint = goesToWorkPouch
    ? 'Shift Hours (07:00–18:00) · Logs routed to your employer'
    : isWorkHours
      ? 'Self-employed · Logs kept in your Personal Pouch'
      : 'Off-Hours · Logs kept in your Personal Pouch';

  let goldCountSoFar = 0;

  for (const mark of marks) {
    if (mark === 'GOLD') {
      goldCountSoFar += 1;
    }
  }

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
                <AtlasIconSprite iconKey="hatchet" size={28} />
              </View>
              <View style={styles.flexOne}>
                <Text style={styles.eyebrow}>TIMBER HARVEST</Text>
                <Text style={styles.title} numberOfLines={1}>
                  {buildingTitle}
                </Text>
              </View>
            </View>
            <Pressable
              accessibilityRole="button"
              accessibilityLabel="Close timber swing mini-game"
              onPress={handleClose}
              style={({ pressed }) => [
                styles.closeBtn,
                pressed && styles.pressed,
              ]}
            >
              <Text style={styles.closeBtnText}>×</Text>
            </Pressable>
          </View>

          <Image
            source={TIMBER_STATION_ART}
            cachePolicy="memory-disk"
            contentFit="cover"
            style={styles.stationBanner}
          />

          <View
            style={[
              styles.destBadge,
              goesToWorkPouch ? styles.destBadgeWork : styles.destBadgePersonal,
            ]}
          >
            <AtlasIconSprite
              iconKey={goesToWorkPouch ? 'founderPouch' : 'pineLog'}
              size={20}
            />
            <View style={styles.flexOne}>
              <Text style={styles.destTitle} numberOfLines={1}>
                {badgeTitle}
              </Text>
              <Text style={styles.destHint} numberOfLines={1}>
                {badgeHint}
              </Text>
            </View>
          </View>

          <View style={styles.stageCard}>
            <View style={styles.trunkCluster}>
              <AtlasIconSprite iconKey="pineLog" size={50} />
              <Animated.View style={[styles.axeWrap, axeAnimatedStyle]}>
                <AtlasIconSprite iconKey="hatchet" size={44} />
              </Animated.View>
            </View>

            <View style={styles.pipsRow}>
              {marks.map((mark, idx) => {
                const isActive = phase === 'SWINGING' && idx === swingIndex;

                return (
                  <View
                    key={`swing_${idx}`}
                    style={[
                      styles.pip,
                      isActive && styles.pipActive,
                      mark === 'GOLD' && styles.pipGold,
                      mark === 'GOOD' && styles.pipGood,
                    ]}
                  >
                    <Text
                      style={[
                        styles.pipText,
                        (mark === 'GOLD' || mark === 'GOOD') &&
                          styles.pipTextFilled,
                      ]}
                    >
                      {mark === 'GOLD'
                        ? 'GOLD'
                        : mark === 'GOOD'
                          ? 'HIT'
                          : `SWING ${idx + 1}`}
                    </Text>
                  </View>
                );
              })}
            </View>

            <Text style={styles.promptText}>
              {phase === 'IDLE'
                ? 'Land 2+ Gold strikes across 3 swings for PERFECT bonus yield.'
                : phase === 'SWINGING'
                  ? `Swing ${swingIndex + 1} of ${TOTAL_SWINGS} — tap STRIKE inside the gold wedge!`
                  : phase === 'SUBMITTING'
                    ? 'Splitting timber & checking pouch...'
                    : lastResult?.ok
                      ? `${lastResult.quality === 'PERFECT' ? 'PERFECT FELL!' : 'CLEAN FELL!'} (${goldCountSoFar}/3 Gold)`
                      : (lastResult?.error ?? 'Could not record timber harvest.')}
            </Text>

            <View
              style={styles.track}
              onLayout={(event) => {
                const w = Math.floor(event.nativeEvent.layout.width);

                if (w > 60) {
                  setTrackWidth(w);
                }
              }}
            >
              <View style={styles.trackGoodBand} />
              <View
                style={[
                  styles.trackGoldBand,
                  {
                    left: `${Math.round(goldWindow.min * 100)}%`,
                    width: `${Math.max(10, Math.round((goldWindow.max - goldWindow.min) * 100))}%`,
                  },
                ]}
              />
              <Animated.View style={[styles.needle, needleAnimatedStyle]} />
            </View>
          </View>

          {phase === 'RESULT' && lastResult !== null ? (
            <View
              style={[
                styles.resultCard,
                lastResult.ok ? styles.resultCardOk : styles.resultCardError,
              ]}
            >
              {lastResult.ok ? (
                <View style={styles.resultStatsRow}>
                  <View style={styles.resultStat}>
                    <AtlasIconSprite iconKey="pineLog" size={20} />
                    <Text style={styles.resultStatVal}>
                      +{lastResult.logsYielded} Logs
                    </Text>
                  </View>
                  <View style={styles.resultStat}>
                    <AtlasIconSprite iconKey="seedPinecone" size={20} />
                    <Text style={styles.resultStatVal}>
                      +{lastResult.seedYielded} Seeds
                    </Text>
                  </View>
                  <View style={styles.resultStat}>
                    <AtlasIconSprite iconKey="frostCoin" size={20} />
                    <Text style={styles.resultStatVal}>
                      +{Math.floor(lastResult.earnedFc)} FC
                    </Text>
                  </View>
                </View>
              ) : (
                <Text style={styles.errorText}>
                  {lastResult.error ?? 'Harvest failed.'}
                </Text>
              )}
            </View>
          ) : null}

          <Pressable
            accessibilityRole="button"
            disabled={phase === 'SUBMITTING'}
            onPress={() => {
              if (phase === 'SWINGING') {
                handlePressStrike();
              } else {
                handleStartChopping();
              }
            }}
            style={({ pressed }) => [
              phase === 'SWINGING' ? styles.strikeBtn : styles.startBtn,
              phase === 'SUBMITTING' && styles.disabledBtn,
              pressed && phase !== 'SUBMITTING' && styles.pressed,
            ]}
          >
            {phase === 'SUBMITTING' ? (
              <ActivityIndicator size="small" color={WOOD_THEME.inkOnDark} />
            ) : (
              <Text style={styles.ctaText}>
                {phase === 'SWINGING'
                  ? `STRIKE (${swingIndex + 1}/${TOTAL_SWINGS})`
                  : phase === 'RESULT'
                    ? 'Chop Again'
                    : 'Start 3-Swing Chop'}
              </Text>
            )}
          </Pressable>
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
    padding: 18,
  },
  sheet: {
    width: '100%',
    maxWidth: 400,
    backgroundColor: WOOD_THEME.sheetBg,
    borderRadius: 24,
    borderWidth: 2,
    borderColor: WOOD_THEME.sheetBorder,
    padding: 16,
    gap: 12,
  },
  headerRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 10,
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
    fontSize: 18,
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
  destBadge: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    borderRadius: 12,
    borderWidth: 1.5,
    paddingHorizontal: 10,
    paddingVertical: 8,
  },
  destBadgeWork: {
    backgroundColor: WOOD_THEME.badgeGoldBg,
    borderColor: WOOD_THEME.badgeGoldBorder,
  },
  destBadgePersonal: {
    backgroundColor: WOOD_THEME.cardBg,
    borderColor: WOOD_THEME.cardBorder,
  },
  destTitle: {
    fontSize: 12.5,
    fontWeight: '800',
    color: WOOD_THEME.inkPrimary,
  },
  destHint: {
    fontSize: 11,
    fontWeight: '600',
    color: WOOD_THEME.inkSecondary,
  },
  stageCard: {
    backgroundColor: WOOD_THEME.cardBg,
    borderRadius: 16,
    borderWidth: 1.5,
    borderColor: WOOD_THEME.cardBorder,
    padding: 14,
    gap: 12,
    alignItems: 'center',
  },
  trunkCluster: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 10,
    minHeight: 58,
  },
  axeWrap: {
    alignItems: 'center',
    justifyContent: 'center',
  },
  pipsRow: {
    flexDirection: 'row',
    gap: 8,
    width: '100%',
  },
  pip: {
    flex: 1,
    minHeight: 32,
    borderRadius: 10,
    backgroundColor: WOOD_THEME.tabInactiveBg,
    borderWidth: 1,
    borderColor: WOOD_THEME.cardBorder,
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: 4,
  },
  pipActive: {
    borderColor: WOOD_THEME.ctaGoldBorder,
    borderWidth: 2,
    backgroundColor: WOOD_THEME.cardHighlightBg,
  },
  pipGold: {
    backgroundColor: WOOD_THEME.ctaGoldBg,
    borderColor: WOOD_THEME.ctaGoldBorder,
  },
  pipGood: {
    backgroundColor: WOOD_THEME.ctaGreenBg,
    borderColor: WOOD_THEME.progressGood,
  },
  pipText: {
    fontSize: 10.5,
    fontWeight: '800',
    color: WOOD_THEME.inkHeading,
  },
  pipTextFilled: {
    color: WOOD_THEME.inkOnDark,
  },
  promptText: {
    fontSize: 13,
    fontWeight: '700',
    color: WOOD_THEME.inkPrimary,
    textAlign: 'center',
  },
  track: {
    width: '100%',
    height: 34,
    borderRadius: 17,
    backgroundColor: WOOD_THEME.inkHeading,
    borderWidth: 1.5,
    borderColor: WOOD_THEME.sheetBorder,
    overflow: 'hidden',
    justifyContent: 'center',
    position: 'relative',
  },
  trackGoodBand: {
    position: 'absolute',
    left: '22%',
    width: '56%',
    top: 0,
    bottom: 0,
    backgroundColor: WOOD_THEME.progressGood,
    opacity: 0.72,
  },
  trackGoldBand: {
    position: 'absolute',
    left: '40%',
    width: '20%',
    top: 0,
    bottom: 0,
    backgroundColor: WOOD_THEME.ctaGoldBg,
  },
  needle: {
    position: 'absolute',
    left: 0,
    width: NEEDLE_WIDTH,
    height: 30,
    borderRadius: 8,
    backgroundColor: WOOD_THEME.inkOnDark,
    borderWidth: 2.5,
    borderColor: WOOD_THEME.inkPrimary,
  },
  resultCard: {
    borderRadius: 14,
    borderWidth: 1.5,
    padding: 12,
  },
  resultCardOk: {
    backgroundColor: WOOD_THEME.cardHighlightBg,
    borderColor: WOOD_THEME.badgeGoldBorder,
  },
  resultCardError: {
    backgroundColor: WOOD_THEME.ctaDangerSoftBg,
    borderColor: WOOD_THEME.ctaDangerBg,
  },
  resultStatsRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-around',
    gap: 8,
  },
  resultStat: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
  },
  resultStatVal: {
    fontSize: 13,
    fontWeight: '900',
    color: WOOD_THEME.inkPrimary,
    fontVariant: ['tabular-nums'],
  },
  errorText: {
    fontSize: 12.5,
    fontWeight: '700',
    color: WOOD_THEME.ctaDangerText,
    textAlign: 'center',
  },
  startBtn: {
    minHeight: 48,
    borderRadius: 14,
    backgroundColor: WOOD_THEME.ctaGoldBg,
    borderWidth: 1.5,
    borderColor: WOOD_THEME.ctaGoldBorder,
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: 16,
  },
  strikeBtn: {
    minHeight: 52,
    borderRadius: 14,
    backgroundColor: WOOD_THEME.ctaGreenBg,
    borderWidth: 1.5,
    borderColor: WOOD_THEME.inkHeading,
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: 16,
  },
  ctaText: {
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
  stationBanner: {
    width: '100%',
    height: 112,
    borderRadius: 12,
    borderWidth: 1.5,
    borderColor: WOOD_THEME.sheetBorder,
    backgroundColor: WOOD_THEME.cardMutedBg,
  },
});
