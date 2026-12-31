import { Image } from 'expo-image';
import * as Haptics from 'expo-haptics';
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
import {
  type BuilderActiveConstruction,
  type BuilderFrameState,
  fetchBuilderFrameStateRpc,
  type MinigameQuality,
  type MinigameTimingProof,
  startMinigameChallengeRpc,
  submitBuilderFrameRpc,
} from '@/lib/sync/occupation-minigames-sync';

const BUILDER_STATION_ART = require('@/assets/work-counter/compiled/station-builder.webp');

type FramingPhase = 'IDLE' | 'FRAMING' | 'SUBMITTING' | 'RESULT';

type JointMark = 'PENDING' | 'GOLD' | 'GOOD';

const JOINT_LABELS: readonly string[] = ['Beam', 'Brace', 'Nails'];
const TRACK_WIDTH_FALLBACK = 272;
const NEEDLE_WIDTH = 16;
const GOLD_MIN = 0.4;
const GOLD_MAX = 0.6;
const JOINT_DURATIONS_MS: readonly number[] = [940, 800, 690];

export interface BuilderFramingModalProps {
  readonly visible: boolean;
  readonly buildingTitle?: string;
  readonly onResult?: (result: BuilderFrameState) => void;
  readonly onClose: () => void;
}

function formatRemaining(ms: number): string {
  const totalSec = Math.max(0, Math.ceil(ms / 1000));
  const mins = Math.floor(totalSec / 60);
  const secs = totalSec % 60;

  if (mins > 0) {
    return `${mins}m ${String(secs).padStart(2, '0')}s`;
  }

  return `${secs}s`;
}

function ConstructionCountdown({
  completeAtMs,
}: {
  readonly completeAtMs: number;
}) {
  const [nowMs, setNowMs] = useState<number>(() => Date.now());

  useEffect(() => {
    const timer = setInterval(() => {
      setNowMs(Date.now());
    }, 1000);

    return () => {
      clearInterval(timer);
    };
  }, []);

  const remaining = Math.max(0, completeAtMs - nowMs);

  return (
    <Text style={styles.siteTimer}>
      {remaining > 0 ? formatRemaining(remaining) : 'Ready!'}
    </Text>
  );
}

function triggerJointHaptic(isGold: boolean): void {
  if (isGold) {
    void Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);
  } else {
    void Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Medium);
  }
}

export function BuilderFramingModal({
  visible,
  buildingTitle = 'Builder Yard',
  onResult,
  onClose,
}: BuilderFramingModalProps) {
  const reducedMotion = useReducedMotion();

  const [loading, setLoading] = useState(false);
  const [loadError, setLoadError] = useState<string | null>(null);

  const [constructions, setConstructions] = useState<
    readonly BuilderActiveConstruction[]
  >([]);

  const [selectedSiteId, setSelectedSiteId] = useState<string | null>(null);
  const [planksAvailable, setPlanksAvailable] = useState(0);
  const [nailsAvailable, setNailsAvailable] = useState(0);
  const [phase, setPhase] = useState<FramingPhase>('IDLE');
  const [jointIndex, setJointIndex] = useState(0);

  const [jointMarks, setJointMarks] = useState<readonly JointMark[]>([
    'PENDING',
    'PENDING',
    'PENDING',
  ]);

  const [trackWidth, setTrackWidth] = useState(TRACK_WIDTH_FALLBACK);
  const [lastResult, setLastResult] = useState<BuilderFrameState | null>(null);

  const [goldWindow, setGoldWindow] = useState<{
    readonly min: number;
    readonly max: number;
  }>({ min: GOLD_MIN, max: GOLD_MAX });

  const mountedRef = useRef(true);
  const challengeIdRef = useRef<string | null>(null);
  const durationsRef = useRef<readonly number[]>(JOINT_DURATIONS_MS);
  const legStartMsRef = useRef<number>(0);
  const strikeTimingsRef = useRef<number[]>([]);
  const needlePos = useSharedValue(0);
  const hammerRecoil = useSharedValue(0);

  const applyFrameState = (state: BuilderFrameState) => {
    setConstructions(state.activeConstructions);
    setPlanksAvailable(state.planksAvailable);
    setNailsAvailable(state.nailsAvailable);

    if (state.activeConstructions.length === 0) {
      setSelectedSiteId(null);

      return;
    }

    let stillPresent = false;

    for (const site of state.activeConstructions) {
      if (site.id === selectedSiteId) {
        stillPresent = true;
        break;
      }
    }

    if (!stillPresent) {
      setSelectedSiteId(state.activeConstructions[0].id);
    }
  };

  const loadState = async () => {
    setLoading(true);
    setLoadError(null);

    const state = await fetchBuilderFrameStateRpc();

    if (!mountedRef.current) {
      return;
    }

    setLoading(false);

    if (!state.ok) {
      setLoadError(state.error ?? 'Could not load active constructions.');

      return;
    }

    applyFrameState(state);
  };

  useEffect(() => {
    mountedRef.current = true;

    return () => {
      mountedRef.current = false;
      cancelAnimation(needlePos);
      cancelAnimation(hammerRecoil);
    };
  }, [hammerRecoil, needlePos]);

  useEffect(() => {
    if (!visible) {
      cancelAnimation(needlePos);
      cancelAnimation(hammerRecoil);

      return;
    }

    let cancelled = false;

    void (async () => {
      await Promise.resolve();

      if (cancelled) {
        return;
      }

      setPhase('IDLE');
      setLastResult(null);
      setJointIndex(0);
      setJointMarks(['PENDING', 'PENDING', 'PENDING']);
      setLoading(true);
      setLoadError(null);

      const state = await fetchBuilderFrameStateRpc();

      if (cancelled || !mountedRef.current) {
        return;
      }

      setLoading(false);

      if (!state.ok) {
        setLoadError(state.error ?? 'Could not load active constructions.');

        return;
      }

      setConstructions(state.activeConstructions);
      setPlanksAvailable(state.planksAvailable);
      setNailsAvailable(state.nailsAvailable);
      setSelectedSiteId((prev) => {
        if (state.activeConstructions.length === 0) {
          return null;
        }

        if (state.activeConstructions.some((s) => s.id === prev)) {
          return prev;
        }

        return state.activeConstructions[0].id;
      });
    })();

    return () => {
      cancelled = true;
    };
  }, [hammerRecoil, needlePos, visible]);

  const startSweepForJoint = (idx: number, customDurations?: readonly number[]) => {
    const activeDurations = customDurations ?? durationsRef.current;
    const rawMs = activeDurations[idx];

    const duration =
      rawMs !== undefined
        ? rawMs
        : reducedMotion
          ? Math.round((JOINT_DURATIONS_MS[idx] ?? 780) * 1.45)
          : (JOINT_DURATIONS_MS[idx] ?? 780);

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

  const handleClose = () => {
    cancelAnimation(needlePos);
    cancelAnimation(hammerRecoil);
    setPhase('IDLE');
    onClose();
  };

  const handleStartFraming = () => {
    if (phase === 'FRAMING' || phase === 'SUBMITTING') {
      return;
    }

    void Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
    setLastResult(null);
    setJointIndex(0);
    setJointMarks(['PENDING', 'PENDING', 'PENDING']);
    strikeTimingsRef.current = [];
    challengeIdRef.current = null;

    void (async () => {
      const ch = await startMinigameChallengeRpc(
        'BUILDER_FRAME',
        Boolean(reducedMotion),
      );

      if (!mountedRef.current) return;

      if (
        ch.ok &&
        ch.challengeId !== undefined &&
        ch.durationsMs !== undefined &&
        ch.durationsMs.length >= JOINT_LABELS.length &&
        ch.goldMin !== undefined &&
        ch.goldMax !== undefined
      ) {
        challengeIdRef.current = ch.challengeId;
        durationsRef.current = ch.durationsMs;
        setGoldWindow({ min: ch.goldMin, max: ch.goldMax });
        setPhase('FRAMING');
        startSweepForJoint(0, ch.durationsMs);

        return;
      }

      durationsRef.current = JOINT_DURATIONS_MS.map((ms) =>
        reducedMotion ? Math.round(ms * 1.45) : ms,
      );
      setGoldWindow({ min: GOLD_MIN, max: GOLD_MAX });
      setPhase('FRAMING');
      startSweepForJoint(0, durationsRef.current);
    })();
  };

  const commitJoint = async (pos: number) => {
    const legElapsed = Math.max(45, Date.now() - legStartMsRef.current);
    const nextTimings = [...strikeTimingsRef.current, legElapsed];
    strikeTimingsRef.current = nextTimings;

    const isGold = pos >= goldWindow.min && pos <= goldWindow.max;
    const nextMark: JointMark = isGold ? 'GOLD' : 'GOOD';

    triggerJointHaptic(isGold);

    if (!reducedMotion) {
      hammerRecoil.set(
        withSequence(
          withTiming(1, { duration: 80, easing: Easing.out(Easing.quad) }),
          withTiming(0, { duration: 165, easing: Easing.inOut(Easing.quad) }),
        ),
      );
    }

    const updatedMarks: JointMark[] = [...jointMarks];

    updatedMarks[jointIndex] = nextMark;
    setJointMarks(updatedMarks);

    if (jointIndex + 1 < JOINT_LABELS.length) {
      const nextIdx = jointIndex + 1;

      setJointIndex(nextIdx);
      startSweepForJoint(nextIdx);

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

    const result = await submitBuilderFrameRpc(
      quality,
      selectedSiteId ?? undefined,
      proof,
    );

    if (!mountedRef.current) {
      return;
    }

    if (result.ok) {
      applyFrameState(result);
    }

    setLastResult(result);
    setPhase('RESULT');
    onResult?.(result);
  };

  const handleSetJoint = () => {
    if (phase !== 'FRAMING') {
      return;
    }

    const capturedPos = needlePos.get();

    cancelAnimation(needlePos);

    if (mountedRef.current) {
      scheduleOnRN(commitJoint, capturedPos);
    }
  };

  const needleAnimatedStyle = useAnimatedStyle(() => {
    const travel = Math.max(1, trackWidth - NEEDLE_WIDTH);
    const x = needlePos.get() * travel;

    return {
      transform: [{ translateX: x }],
    };
  });

  const hammerAnimatedStyle = useAnimatedStyle(() => {
    const deg = reducedMotion ? 0 : hammerRecoil.get() * -28;
    const ty = reducedMotion ? 0 : hammerRecoil.get() * 5;

    return {
      transform: [{ translateY: ty }, { rotate: `${deg}deg` }],
    };
  });

  const isRepairKitFallback = constructions.length === 0;
  const activeJointLabel = JOINT_LABELS[jointIndex] ?? 'Nails';

  let goldCount = 0;

  for (const mark of jointMarks) {
    if (mark === 'GOLD') {
      goldCount += 1;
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
                <AtlasIconSprite iconKey="builderHammer" size={28} />
              </View>
              <View style={styles.flexOne}>
                <Text style={styles.eyebrow}>BLUEPRINT TIMBER FRAMING</Text>
                <Text style={styles.title} numberOfLines={1}>
                  {buildingTitle}
                </Text>
              </View>
            </View>
            <Pressable
              accessibilityRole="button"
              accessibilityLabel="Close builder framing mini-game"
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
            <Image
              source={BUILDER_STATION_ART}
              cachePolicy="memory-disk"
              contentFit="cover"
              style={styles.stationBanner}
            />
            <View style={styles.materialsRow}>
              <View style={styles.materialPill}>
                <AtlasIconSprite iconKey="pinePlanks" size={18} />
                <Text style={styles.materialLabel}>Planks</Text>
                <Text style={styles.materialVal}>{planksAvailable}</Text>
              </View>
              <View style={styles.materialPill}>
                <AtlasIconSprite iconKey="ironNails" size={18} />
                <Text style={styles.materialLabel}>Nails</Text>
                <Text style={styles.materialVal}>{nailsAvailable}</Text>
              </View>
            </View>

            {loading ? (
              <View style={styles.stateCard}>
                <ActivityIndicator size="small" color={WOOD_THEME.ctaWoodBg} />
                <Text style={styles.stateTitle}>
                  Inspecting construction sites...
                </Text>
              </View>
            ) : loadError !== null ? (
              <View style={styles.errorCard}>
                <Text style={styles.errorText}>{loadError}</Text>
                <Pressable
                  accessibilityRole="button"
                  onPress={() => {
                    void loadState();
                  }}
                  style={styles.retryBtn}
                >
                  <Text style={styles.retryBtnText}>Retry</Text>
                </Pressable>
              </View>
            ) : isRepairKitFallback ? (
              <View style={styles.fallbackCard}>
                <AtlasIconSprite iconKey="toolRepairKit" size={28} />
                <View style={styles.flexOne}>
                  <Text style={styles.fallbackTitle}>
                    Pre-Frame Repair Kit Mode
                  </Text>
                  <Text style={styles.fallbackSub}>
                    No active sites under construction right now. Frame a
                    pre-built Repair Kit batch to earn Builder wages!
                  </Text>
                </View>
              </View>
            ) : (
              <View style={styles.sitesList}>
                <Text style={styles.sectionLabel}>
                  ACTIVE CONSTRUCTIONS ({constructions.length})
                </Text>
                {constructions.map((site) => {
                  const isSelected = site.id === selectedSiteId;

                  return (
                    <Pressable
                      key={site.id}
                      accessibilityRole="button"
                      onPress={() => {
                        if (phase !== 'FRAMING' && phase !== 'SUBMITTING') {
                          void Haptics.selectionAsync();
                          setSelectedSiteId(site.id);
                        }
                      }}
                      style={[
                        styles.siteRow,
                        isSelected && styles.siteRowSelected,
                      ]}
                    >
                      <AtlasIconSprite iconKey="pinePlanks" size={22} />
                      <View style={styles.flexOne}>
                        <Text style={styles.siteLabel} numberOfLines={1}>
                          {site.label}
                        </Text>
                        <Text style={styles.siteMeta} numberOfLines={1}>
                          Crew: {site.builderName}
                        </Text>
                      </View>
                      <ConstructionCountdown completeAtMs={site.completeAtMs} />
                    </Pressable>
                  );
                })}
              </View>
            )}

            <View style={styles.stageCard}>
              <View style={styles.stageIconsRow}>
                <AtlasIconSprite iconKey="pinePlanks" size={38} />
                <Animated.View style={[styles.hammerWrap, hammerAnimatedStyle]}>
                  <AtlasIconSprite iconKey="builderHammer" size={38} />
                </Animated.View>
                <AtlasIconSprite iconKey="ironNails" size={34} />
              </View>

              <View style={styles.jointsRow}>
                {JOINT_LABELS.map((label, idx) => {
                  const mark = jointMarks[idx] ?? 'PENDING';
                  const isActive = phase === 'FRAMING' && idx === jointIndex;

                  return (
                    <View
                      key={label}
                      style={[
                        styles.jointPip,
                        isActive && styles.jointPipActive,
                        mark === 'GOLD' && styles.jointPipGold,
                        mark === 'GOOD' && styles.jointPipGood,
                      ]}
                    >
                      <Text
                        style={[
                          styles.jointPipText,
                          (mark === 'GOLD' || mark === 'GOOD') &&
                            styles.jointPipTextLight,
                        ]}
                      >
                        {mark === 'GOLD'
                          ? `${label} · GOLD`
                          : mark === 'GOOD'
                            ? `${label} · SET`
                            : label}
                      </Text>
                    </View>
                  );
                })}
              </View>

              <Text style={styles.promptText}>
                {phase === 'IDLE'
                  ? isRepairKitFallback
                    ? 'Set Beam, Brace, and Nails on the blueprint jig to earn wages.'
                    : 'Set Beam, Brace, and Nails to cut build time by 15–25%!'
                  : phase === 'FRAMING'
                    ? `Joint ${jointIndex + 1}/3: ${activeJointLabel} — tap in the gold zone!`
                    : phase === 'SUBMITTING'
                      ? 'Logging blueprint progress...'
                      : lastResult?.ok
                        ? `Frame complete! (${goldCount}/3 Gold joints)`
                        : (lastResult?.error ?? 'Could not submit framing.')}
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
                <View style={styles.goodBand} />
                <View
                  style={[
                    styles.goldBand,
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
                  styles.resultBanner,
                  lastResult.ok ? styles.resultOk : styles.resultErr,
                ]}
              >
                {lastResult.ok ? (
                  <View style={styles.resultStatsRow}>
                    <View style={styles.resultStat}>
                      <AtlasIconSprite iconKey="builderHammer" size={18} />
                      <Text style={styles.resultStatVal}>
                        {lastResult.speedBoostSec !== undefined &&
                        lastResult.speedBoostSec > 0
                          ? `-${lastResult.speedBoostSec}s Build`
                          : 'Kit Framed'}
                      </Text>
                    </View>
                    <View style={styles.resultStat}>
                      <AtlasIconSprite iconKey="frostCoin" size={18} />
                      <Text style={styles.resultStatVal}>
                        +{Math.floor(lastResult.earnedFc ?? 0)} FC
                      </Text>
                    </View>
                  </View>
                ) : (
                  <Text style={styles.errorText}>
                    {lastResult.error ?? 'Framing submission failed.'}
                  </Text>
                )}
              </View>
            ) : null}

            <Pressable
              accessibilityRole="button"
              disabled={phase === 'SUBMITTING' || loading}
              onPress={() => {
                if (phase === 'FRAMING') {
                  handleSetJoint();
                } else {
                  handleStartFraming();
                }
              }}
              style={({ pressed }) => [
                phase === 'FRAMING' ? styles.driveBtn : styles.startBtn,
                (phase === 'SUBMITTING' || loading) && styles.disabledBtn,
                pressed && phase !== 'SUBMITTING' && !loading && styles.pressed,
              ]}
            >
              {phase === 'SUBMITTING' ? (
                <ActivityIndicator size="small" color={WOOD_THEME.inkOnDark} />
              ) : (
                <Text style={styles.ctaText}>
                  {phase === 'FRAMING'
                    ? `SET ${activeJointLabel.toUpperCase()} (${jointIndex + 1}/3)`
                    : isRepairKitFallback
                      ? 'Frame Pre-Built Repair Kit'
                      : 'Start 3-Joint Framing'}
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
  materialsRow: {
    flexDirection: 'row',
    gap: 8,
  },
  materialPill: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
    backgroundColor: WOOD_THEME.cardBg,
    borderRadius: 12,
    borderWidth: 1,
    borderColor: WOOD_THEME.cardBorder,
    paddingVertical: 8,
    paddingHorizontal: 10,
  },
  materialLabel: {
    fontSize: 12,
    fontWeight: '700',
    color: WOOD_THEME.inkSecondary,
  },
  materialVal: {
    fontSize: 13.5,
    fontWeight: '900',
    color: WOOD_THEME.inkPrimary,
    fontVariant: ['tabular-nums'],
  },
  stateCard: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 10,
    backgroundColor: WOOD_THEME.cardBg,
    borderRadius: 12,
    borderWidth: 1,
    borderColor: WOOD_THEME.cardBorder,
    padding: 14,
  },
  stateTitle: {
    fontSize: 13,
    fontWeight: '700',
    color: WOOD_THEME.inkSecondary,
  },
  errorCard: {
    backgroundColor: WOOD_THEME.ctaDangerSoftBg,
    borderRadius: 12,
    borderWidth: 1.5,
    borderColor: WOOD_THEME.ctaDangerBg,
    padding: 12,
    gap: 8,
    alignItems: 'center',
  },
  errorText: {
    fontSize: 12.5,
    fontWeight: '700',
    color: WOOD_THEME.ctaDangerText,
    textAlign: 'center',
  },
  retryBtn: {
    minHeight: 44,
    minWidth: 100,
    borderRadius: 10,
    backgroundColor: WOOD_THEME.ctaDangerBg,
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: 16,
  },
  retryBtnText: {
    fontSize: 13,
    fontWeight: '800',
    color: WOOD_THEME.inkOnDark,
  },
  fallbackCard: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    backgroundColor: WOOD_THEME.badgeGoldBg,
    borderRadius: 12,
    borderWidth: 1.5,
    borderColor: WOOD_THEME.badgeGoldBorder,
    padding: 11,
  },
  fallbackTitle: {
    fontSize: 13,
    fontWeight: '900',
    color: WOOD_THEME.badgeGoldText,
  },
  fallbackSub: {
    fontSize: 11.5,
    fontWeight: '600',
    color: WOOD_THEME.inkHeading,
  },
  sitesList: {
    gap: 7,
  },
  sectionLabel: {
    fontSize: 10.5,
    fontWeight: '800',
    letterSpacing: 0.6,
    color: WOOD_THEME.inkMuted,
  },
  siteRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 9,
    minHeight: 48,
    backgroundColor: WOOD_THEME.cardBg,
    borderRadius: 12,
    borderWidth: 1.5,
    borderColor: WOOD_THEME.cardBorder,
    paddingHorizontal: 10,
    paddingVertical: 8,
  },
  siteRowSelected: {
    backgroundColor: WOOD_THEME.cardHighlightBg,
    borderColor: WOOD_THEME.tabActiveBorder,
    borderWidth: 2,
  },
  siteLabel: {
    fontSize: 13,
    fontWeight: '800',
    color: WOOD_THEME.inkPrimary,
  },
  siteMeta: {
    fontSize: 11,
    fontWeight: '600',
    color: WOOD_THEME.inkMuted,
  },
  siteTimer: {
    fontSize: 12,
    fontWeight: '900',
    color: WOOD_THEME.ctaWoodBg,
    fontVariant: ['tabular-nums'],
  },
  stageCard: {
    backgroundColor: WOOD_THEME.cardBg,
    borderRadius: 16,
    borderWidth: 1.5,
    borderColor: WOOD_THEME.cardBorder,
    padding: 14,
    gap: 11,
    alignItems: 'center',
  },
  stageIconsRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 12,
    minHeight: 46,
  },
  hammerWrap: {
    alignItems: 'center',
    justifyContent: 'center',
  },
  jointsRow: {
    flexDirection: 'row',
    gap: 6,
    width: '100%',
  },
  jointPip: {
    flex: 1,
    minHeight: 30,
    borderRadius: 9,
    backgroundColor: WOOD_THEME.tabInactiveBg,
    borderWidth: 1,
    borderColor: WOOD_THEME.cardBorder,
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: 4,
  },
  jointPipActive: {
    borderColor: WOOD_THEME.ctaGoldBg,
    borderWidth: 2,
    backgroundColor: WOOD_THEME.cardHighlightBg,
  },
  jointPipGold: {
    backgroundColor: WOOD_THEME.ctaGoldBg,
    borderColor: WOOD_THEME.ctaGoldBorder,
  },
  jointPipGood: {
    backgroundColor: WOOD_THEME.ctaGreenBg,
    borderColor: WOOD_THEME.progressGood,
  },
  jointPipText: {
    fontSize: 10,
    fontWeight: '800',
    color: WOOD_THEME.inkHeading,
  },
  jointPipTextLight: {
    color: WOOD_THEME.inkOnDark,
  },
  promptText: {
    fontSize: 12.5,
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
  goodBand: {
    position: 'absolute',
    left: '22%',
    width: '56%',
    top: 0,
    bottom: 0,
    backgroundColor: WOOD_THEME.progressGood,
    opacity: 0.72,
  },
  goldBand: {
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
  resultBanner: {
    borderRadius: 12,
    borderWidth: 1.5,
    padding: 11,
  },
  resultOk: {
    backgroundColor: WOOD_THEME.cardHighlightBg,
    borderColor: WOOD_THEME.badgeGoldBorder,
  },
  resultErr: {
    backgroundColor: WOOD_THEME.ctaDangerSoftBg,
    borderColor: WOOD_THEME.ctaDangerBg,
  },
  resultStatsRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-around',
  },
  resultStat: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
  },
  resultStatVal: {
    fontSize: 13,
    fontWeight: '900',
    color: WOOD_THEME.inkPrimary,
    fontVariant: ['tabular-nums'],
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
  driveBtn: {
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
    marginBottom: 8,
  },
});
