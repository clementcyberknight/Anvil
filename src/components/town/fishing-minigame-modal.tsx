import * as Haptics from 'expo-haptics';
import { Image } from 'expo-image';
import { useEffect, useRef, useState } from 'react';
import {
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
  withTiming,
} from 'react-native-reanimated';

import { AtlasIconSprite } from '@/components/town/atlas-sprite';
import { WOOD_THEME } from '@/components/town/wood-theme';
import type { GameIconKey } from '@/game/icon-atlas';
import type {
  FishingCatchQuality,
  FishingCatchRpcResult,
} from '@/lib/sync/fishing-sync';
import {
  type MinigameTimingProof,
  startMinigameChallengeRpc,
} from '@/lib/sync/occupation-minigames-sync';
import type { ClientShopSupplyState } from '@/lib/sync/shop-supply-sync';

type FishingPhase = 'IDLE' | 'WAITING' | 'BITING' | 'REELING' | 'RESULT';

interface LastCatchSummary {
  readonly ok: boolean;
  readonly quality?: FishingCatchQuality;
  readonly fishIcon?: GameIconKey;
  readonly fishName?: string;
  readonly earnedFc: number;
  readonly message: string;
}

export interface FishingMinigameModalProps {
  readonly visible: boolean;
  readonly buildingId: string;
  readonly buildingTitle: string;
  readonly fishingRodCount?: number;
  readonly season: 'WINTER' | 'SUMMER';
  readonly shopSupply: ClientShopSupplyState | null;
  readonly destination?: 'WORK_POUCH' | 'PERSONAL_POUCH';
  readonly employerLabel?: string | null;
  readonly isWorkHours?: boolean;
  readonly onSubmitCatch: (
    quality: FishingCatchQuality,
    proof?: MinigameTimingProof | null
  ) => Promise<FishingCatchRpcResult>;
  readonly onOpenMarket?: () => void;
  readonly onClose: () => void;
}

const TRACK_WIDTH_FALLBACK = 260;
const MARKER_SIZE = 28;
const GOOD_MIN = 0.32;
const GOOD_MAX = 0.68;
const PERFECT_MIN = 0.44;
const PERFECT_MAX = 0.56;

const FISHING_STAGE_BACKDROP = {
  WINTER: require('@/assets/work-counter/compiled/station-fishing-winter.webp'),
  SUMMER: require('@/assets/work-counter/compiled/station-fishing-summer.webp'),
} as const;

function triggerLightHaptic(): void {
  void Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
}

function triggerMediumHaptic(): void {
  void Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Medium);
}

function resolveFishIcon(itemId: string | undefined): GameIconKey {
  if (itemId === 'glacier_salmon') {
    return 'glacierSalmon';
  }

  if (itemId === 'frost_carp') {
    return 'frostCarp';
  }

  return 'lakeTrout';
}

export function FishingMinigameModal({
  visible,
  buildingTitle,
  season,
  shopSupply,
  destination = 'PERSONAL_POUCH',
  employerLabel = null,
  isWorkHours = false,
  onSubmitCatch,
  onClose,
}: FishingMinigameModalProps) {
  const reducedMotion = useReducedMotion();

  const [phase, setPhase] = useState<FishingPhase>('IDLE');
  const [sessionCatches, setSessionCatches] = useState(0);
  const [sessionEarnedFc, setSessionEarnedFc] = useState(0);
  const [lastCatch, setLastCatch] = useState<LastCatchSummary | null>(null);
  const [trackWidth, setTrackWidth] = useState(TRACK_WIDTH_FALLBACK);

  const [goldWindow, setGoldWindow] = useState<{
    readonly min: number;
    readonly max: number;
  }>({ min: PERFECT_MIN, max: PERFECT_MAX });

  const biteTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const escapeTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const challengeIdRef = useRef<string | null>(null);
  const biteStartedAtMsRef = useRef<number>(0);
  const mountedRef = useRef(true);

  const markerPos = useSharedValue(0);
  const bobberDip = useSharedValue(0);

  const goesToWorkPouch = destination === 'WORK_POUCH';

  const destinationLabel = goesToWorkPouch
    ? `Business Pouch · ${employerLabel ?? buildingTitle}`
    : 'Personal Pouch';

  const destinationHoursHint = goesToWorkPouch
    ? 'Shift Hours (07:00–18:00) · Deposit at pier for wages'
    : isWorkHours
      ? 'Off-duty / Self-employed · Kept in your pouch'
      : 'Off-Hours · Kept in your Personal Pouch';

  const troutStock = shopSupply?.shelfStock.lake_trout ?? 0;
  const carpStock = shopSupply?.shelfStock.frost_carp ?? 0;
  const salmonStock = shopSupply?.shelfStock.glacier_salmon ?? 0;

  const clearTimers = () => {
    if (biteTimerRef.current !== null) {
      clearTimeout(biteTimerRef.current);
      biteTimerRef.current = null;
    }

    if (escapeTimerRef.current !== null) {
      clearTimeout(escapeTimerRef.current);
      escapeTimerRef.current = null;
    }
  };

  useEffect(() => {
    mountedRef.current = true;

    return () => {
      mountedRef.current = false;
      clearTimers();
      cancelAnimation(markerPos);
      cancelAnimation(bobberDip);
    };
  }, [bobberDip, markerPos]);

  useEffect(() => {
    if (!visible) {
      clearTimers();
      cancelAnimation(markerPos);
      cancelAnimation(bobberDip);
    }
  }, [visible, bobberDip, markerPos]);

  const handleCloseModal = () => {
    clearTimers();
    cancelAnimation(markerPos);
    cancelAnimation(bobberDip);
    setPhase('IDLE');
    onClose();
  };

  const handleCastLine = () => {
    if (phase === 'WAITING' || phase === 'BITING' || phase === 'REELING') {
      return;
    }

    clearTimers();
    triggerLightHaptic();
    setLastCatch(null);
    setPhase('WAITING');
    markerPos.set(0);
    challengeIdRef.current = null;

    if (!reducedMotion) {
      bobberDip.set(0);
      bobberDip.set(
        withRepeat(
          withTiming(1, { duration: 750, easing: Easing.inOut(Easing.sin) }),
          -1,
          true
        )
      );
    }

    void (async () => {
      const ch = await startMinigameChallengeRpc(
        'FISHING_CATCH',
        Boolean(reducedMotion)
      );

      if (!mountedRef.current) return;

      const waitMs =
        ch.ok && ch.biteDelayMs !== undefined && ch.biteDelayMs >= 600
          ? ch.biteDelayMs
          : 1_100 + Math.floor(Math.random() * 1_100);

      const reelDuration =
        ch.ok && ch.durationsMs !== undefined && ch.durationsMs[0] !== undefined
          ? ch.durationsMs[0]
          : reducedMotion
            ? 1_450
            : 980;

      if (
        ch.ok &&
        ch.challengeId !== undefined &&
        ch.goldMin !== undefined &&
        ch.goldMax !== undefined
      ) {
        challengeIdRef.current = ch.challengeId;
        setGoldWindow({ min: ch.goldMin, max: ch.goldMax });
      } else {
        setGoldWindow({ min: PERFECT_MIN, max: PERFECT_MAX });
      }

      biteTimerRef.current = setTimeout(() => {
        if (!mountedRef.current) {
          return;
        }

        triggerMediumHaptic();
        cancelAnimation(bobberDip);
        bobberDip.set(1);
        biteStartedAtMsRef.current = Date.now();
        setPhase('BITING');

        markerPos.set(0);
        markerPos.set(
          withRepeat(
            withTiming(1, {
              duration: reelDuration,
              easing: Easing.inOut(Easing.quad),
            }),
            -1,
            true
          )
        );

        escapeTimerRef.current = setTimeout(() => {
          if (!mountedRef.current) {
            return;
          }

          cancelAnimation(markerPos);
          setPhase('RESULT');
          setLastCatch({
            ok: false,
            earnedFc: 0,
            message: 'The fish slipped off the hook! Cast again.',
          });
        }, 6_500);
      }, waitMs);
    })();
  };

  const handleReelIn = async () => {
    if (phase !== 'BITING') {
      return;
    }

    clearTimers();
    const pos = markerPos.get();

    cancelAnimation(markerPos);

    const reelElapsedMs = Math.max(45, Date.now() - biteStartedAtMsRef.current);
    const effectiveGoodMin = Math.min(GOOD_MIN, Math.max(0.08, goldWindow.min - 0.12));
    const effectiveGoodMax = Math.max(GOOD_MAX, Math.min(0.92, goldWindow.max + 0.12));

    if (pos < effectiveGoodMin || pos > effectiveGoodMax) {
      triggerLightHaptic();
      setPhase('RESULT');
      setLastCatch({
        ok: false,
        earnedFc: 0,
        message: 'Missed the sweet spot — line came up empty! Try again.',
      });

      return;
    }

    const quality: FishingCatchQuality =
      pos >= goldWindow.min && pos <= goldWindow.max ? 'PERFECT' : 'GOOD';

    const proof: MinigameTimingProof | null =
      challengeIdRef.current !== null
        ? {
            challengeId: challengeIdRef.current,
            strikeTimingsMs: [reelElapsedMs],
          }
        : null;

    triggerMediumHaptic();
    setPhase('REELING');

    const res = await onSubmitCatch(quality, proof);

    if (!mountedRef.current) {
      return;
    }

    if (!res.ok) {
      setPhase('RESULT');
      setLastCatch({
        ok: false,
        earnedFc: 0,
        message: res.error ?? 'Could not record catch right now.',
      });

      return;
    }

    const earned = res.earnedFc ?? 0;

    setSessionCatches((prev) => prev + 1);
    setSessionEarnedFc((prev) => prev + earned);
    setPhase('RESULT');
    setLastCatch({
      ok: true,
      quality,
      fishIcon: resolveFishIcon(res.fishItemId),
      fishName: res.fishName ?? 'Lake Trout',
      earnedFc: earned,
      message:
        earned > 0
          ? `${goesToWorkPouch ? `Sent to Business Pouch (${employerLabel ?? buildingTitle})` : 'Added to Personal Pouch'} · +${earned} FC`
          : goesToWorkPouch
            ? `Sent to Business Pouch (${employerLabel ?? buildingTitle})`
            : 'Added to Personal Pouch',
    });
  };

  const markerAnimatedStyle = useAnimatedStyle(() => {
    const travel = Math.max(1, trackWidth - MARKER_SIZE);
    const x = markerPos.get() * travel;

    return {
      transform: [{ translateX: x }],
    };
  });

  const bobberAnimatedStyle = useAnimatedStyle(() => {
    const dy = reducedMotion ? 0 : bobberDip.get() * 8;

    return {
      transform: [{ translateY: dy }],
    };
  });

  return (
    <Modal
      visible={visible}
      transparent
      animationType="fade"
      onRequestClose={handleCloseModal}
    >
      <View style={styles.backdrop}>
        <View style={styles.sheet}>
          <View style={styles.headerRow}>
            <View style={styles.headerLeft}>
              <View style={styles.rodBadge}>
                <AtlasIconSprite iconKey="fishingRod" size={28} />
              </View>
              <View style={styles.headerTextCol}>
                <Text style={styles.eyebrow}>
                  {season === 'WINTER' ? 'FROZEN LAKE FISHING' : 'ALPINE LAKE FISHING'}
                </Text>
                <Text style={styles.title} numberOfLines={1}>
                  {buildingTitle}
                </Text>
              </View>
            </View>
            <Pressable
              accessibilityRole="button"
              accessibilityLabel="Close fishing mini-game"
              onPress={handleCloseModal}
              style={({ pressed }) => [
                styles.closeBtn,
                pressed && styles.pressedScale,
              ]}
            >
              <Text style={styles.closeBtnText}>×</Text>
            </Pressable>
          </View>

          <View style={styles.statsStrip}>
            <View style={styles.statCell}>
              <Text style={styles.statLabel}>ROD</Text>
              <Text style={styles.statValue}>Ready (Tool Belt)</Text>
            </View>
            <View style={styles.statDivider} />
            <View style={styles.statCell}>
              <Text style={styles.statLabel}>CATCHES</Text>
              <Text style={styles.statValue}>{sessionCatches}</Text>
            </View>
            <View style={styles.statDivider} />
            <View style={styles.statCell}>
              <Text style={styles.statLabel}>EARNED</Text>
              <Text style={styles.statValue}>{sessionEarnedFc} FC</Text>
            </View>
          </View>

          <View
            style={[
              styles.destinationBar,
              goesToWorkPouch
                ? styles.destinationBarWork
                : styles.destinationBarPersonal,
            ]}
          >
            <AtlasIconSprite
              iconKey={goesToWorkPouch ? 'founderPouch' : 'lakeTrout'}
              size={18}
            />
            <View style={styles.destinationTextCol}>
              <Text style={styles.destinationTitle} numberOfLines={1}>
                Catches go to: {destinationLabel}
              </Text>
              <Text style={styles.destinationSub} numberOfLines={1}>
                {destinationHoursHint}
              </Text>
            </View>
          </View>

          <View style={styles.lakeStage}>
            <Image
              source={FISHING_STAGE_BACKDROP[season]}
              style={StyleSheet.absoluteFill}
              contentFit="cover"
              transition={180}
            />
            <View style={styles.lakeStageScrim} />

            <Animated.View style={[styles.bobberWrap, bobberAnimatedStyle]}>
              <AtlasIconSprite
                iconKey={
                  phase === 'RESULT' && lastCatch?.fishIcon !== undefined
                    ? lastCatch.fishIcon
                    : phase === 'BITING'
                      ? 'lakeTrout'
                      : 'fishingRod'
                }
                size={42}
              />
            </Animated.View>

            <View style={styles.promptPill}>
              <Text style={styles.stagePrompt}>
                {phase === 'IDLE'
                  ? goesToWorkPouch
                    ? `Cast your line to fill your Business Pouch for ${employerLabel ?? buildingTitle}.`
                    : 'Cast your line into the lake to catch fresh fish for your pouch.'
                  : phase === 'WAITING'
                    ? 'Line in the water... wait for a bite!'
                    : phase === 'BITING'
                      ? 'BITE! Tap REEL IN inside the green or gold zone!'
                      : phase === 'REELING'
                        ? 'Reeling in your catch...'
                        : lastCatch?.ok
                          ? `${lastCatch.quality === 'PERFECT' ? 'PERFECT CATCH! ' : ''}${lastCatch.fishName}`
                          : lastCatch?.message ?? 'Cast again!'}
              </Text>

              {phase === 'RESULT' && lastCatch?.ok && (
                <Text style={styles.depositNote}>{lastCatch.message}</Text>
              )}
            </View>

            <View
              style={styles.tensionTrack}
              onLayout={(e) => {
                const w = Math.floor(e.nativeEvent.layout.width);

                if (w > 40) {
                  setTrackWidth(w);
                }
              }}
            >
              <View style={styles.goodZone} />
              <View
                style={[
                  styles.perfectZone,
                  {
                    left: `${Math.round(goldWindow.min * 100)}%`,
                    width: `${Math.max(10, Math.round((goldWindow.max - goldWindow.min) * 100))}%`,
                  },
                ]}
              />
              <Animated.View
                style={[styles.fishMarker, markerAnimatedStyle]}
              >
                <View style={styles.fishMarkerInner} />
              </Animated.View>
            </View>
          </View>

          <Pressable
            accessibilityRole="button"
            disabled={phase === 'WAITING' || phase === 'REELING'}
            onPress={() => {
              if (phase === 'BITING') {
                void handleReelIn();
              } else {
                handleCastLine();
              }
            }}
            style={({ pressed }) => [
              phase === 'BITING' ? styles.reelBtn : styles.primaryBtn,
              (phase === 'WAITING' || phase === 'REELING') &&
                styles.disabledBtn,
              pressed &&
                phase !== 'WAITING' &&
                phase !== 'REELING' &&
                styles.pressedScale,
            ]}
          >
            <Text style={styles.primaryBtnText}>
              {phase === 'BITING'
                ? 'REEL IN!'
                : phase === 'WAITING'
                  ? 'Waiting for Bite...'
                  : phase === 'REELING'
                    ? 'Reeling...'
                    : 'Cast Fishing Line'}
            </Text>
          </Pressable>

          <View style={styles.pierStockRow}>
            <Text style={styles.pierStockLabel}>PIER STOCK</Text>
            <View style={styles.pierStockPills}>
              <View style={styles.stockPill}>
                <AtlasIconSprite iconKey="lakeTrout" size={16} />
                <Text style={styles.stockPillText}>{troutStock}</Text>
              </View>
              <View style={styles.stockPill}>
                <AtlasIconSprite iconKey="frostCarp" size={16} />
                <Text style={styles.stockPillText}>{carpStock}</Text>
              </View>
              <View style={styles.stockPill}>
                <AtlasIconSprite iconKey="glacierSalmon" size={16} />
                <Text style={styles.stockPillText}>{salmonStock}</Text>
              </View>
            </View>
          </View>
        </View>
      </View>
    </Modal>
  );
}

const styles = StyleSheet.create({
  backdrop: {
    flex: 1,
    backgroundColor: 'rgba(18, 12, 6, 0.62)',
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
  rodBadge: {
    width: 44,
    height: 44,
    borderRadius: 12,
    backgroundColor: WOOD_THEME.cardBg,
    borderWidth: 1.5,
    borderColor: WOOD_THEME.cardBorder,
    alignItems: 'center',
    justifyContent: 'center',
  },
  headerTextCol: {
    flex: 1,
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
    color: '#FFF9EC',
    lineHeight: 24,
  },
  statsStrip: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: WOOD_THEME.cardBg,
    borderRadius: 14,
    borderWidth: 1,
    borderColor: WOOD_THEME.cardBorder,
    paddingVertical: 10,
    paddingHorizontal: 12,
  },
  statCell: {
    flex: 1,
    alignItems: 'center',
  },
  statDivider: {
    width: 1,
    height: 24,
    backgroundColor: WOOD_THEME.cardBorder,
  },
  statLabel: {
    fontSize: 10,
    fontWeight: '800',
    color: WOOD_THEME.inkMuted,
    letterSpacing: 0.5,
  },
  statValue: {
    fontSize: 14,
    fontWeight: '900',
    color: WOOD_THEME.inkPrimary,
    fontVariant: ['tabular-nums'],
    marginTop: 2,
  },
  destinationBar: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    borderRadius: 12,
    borderWidth: 1,
    paddingHorizontal: 10,
    paddingVertical: 8,
  },
  destinationBarWork: {
    backgroundColor: WOOD_THEME.badgeGoldBg,
    borderColor: WOOD_THEME.badgeGoldBorder,
  },
  destinationBarPersonal: {
    backgroundColor: WOOD_THEME.cardBg,
    borderColor: WOOD_THEME.cardBorder,
  },
  destinationTextCol: {
    flex: 1,
    gap: 1,
  },
  destinationTitle: {
    fontSize: 12,
    fontWeight: '800',
    color: WOOD_THEME.inkPrimary,
  },
  destinationSub: {
    fontSize: 10.5,
    fontWeight: '600',
    color: WOOD_THEME.inkSecondary,
  },
  lakeStage: {
    borderRadius: 16,
    borderWidth: 1.5,
    borderColor: WOOD_THEME.sheetBorder,
    padding: 14,
    minHeight: 204,
    justifyContent: 'flex-end',
    alignItems: 'center',
    gap: 10,
    overflow: 'hidden',
    position: 'relative',
  },
  lakeStageScrim: {
    position: 'absolute',
    top: 0,
    right: 0,
    bottom: 0,
    left: 0,
    backgroundColor: 'rgba(12, 26, 40, 0.24)',
  },
  bobberWrap: {
    width: 62,
    height: 62,
    borderRadius: 31,
    backgroundColor: 'rgba(255, 249, 236, 0.88)',
    borderWidth: 2,
    borderColor: 'rgba(139, 90, 43, 0.55)',
    alignItems: 'center',
    justifyContent: 'center',
  },
  promptPill: {
    backgroundColor: 'rgba(255, 249, 236, 0.92)',
    borderRadius: 12,
    paddingHorizontal: 12,
    paddingVertical: 7,
    borderWidth: 1,
    borderColor: 'rgba(139, 90, 43, 0.35)',
    width: '100%',
    alignItems: 'center',
    gap: 2,
  },
  stagePrompt: {
    fontSize: 13,
    fontWeight: '800',
    textAlign: 'center',
    color: WOOD_THEME.inkPrimary,
  },
  depositNote: {
    fontSize: 12,
    fontWeight: '700',
    color: '#15803D',
    textAlign: 'center',
  },
  tensionTrack: {
    width: '100%',
    height: 32,
    borderRadius: 16,
    backgroundColor: '#0F3D5E',
    overflow: 'hidden',
    justifyContent: 'center',
    position: 'relative',
  },
  goodZone: {
    position: 'absolute',
    left: '32%',
    width: '36%',
    top: 0,
    bottom: 0,
    backgroundColor: '#22C55E',
    opacity: 0.78,
  },
  perfectZone: {
    position: 'absolute',
    left: '44%',
    width: '12%',
    top: 0,
    bottom: 0,
    backgroundColor: '#F59E0B',
  },
  fishMarker: {
    position: 'absolute',
    left: 0,
    width: MARKER_SIZE,
    height: MARKER_SIZE,
    borderRadius: MARKER_SIZE / 2,
    backgroundColor: '#FFF9EC',
    borderWidth: 3,
    borderColor: '#0C4A6E',
    alignItems: 'center',
    justifyContent: 'center',
  },
  fishMarkerInner: {
    width: 8,
    height: 8,
    borderRadius: 4,
    backgroundColor: '#0284C7',
  },
  primaryBtn: {
    minHeight: 48,
    borderRadius: 14,
    backgroundColor: WOOD_THEME.ctaGoldBg,
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: 16,
    width: '100%',
  },
  reelBtn: {
    minHeight: 52,
    borderRadius: 14,
    backgroundColor: '#16A34A',
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: 16,
    width: '100%',
  },
  disabledBtn: {
    opacity: 0.55,
  },
  primaryBtnText: {
    fontSize: 15,
    fontWeight: '900',
    color: '#FFF9EC',
  },
  pressedScale: {
    transform: [{ scale: 0.96 }],
  },
  pierStockRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    backgroundColor: WOOD_THEME.cardBg,
    borderRadius: 12,
    paddingVertical: 8,
    paddingHorizontal: 12,
    borderWidth: 1,
    borderColor: WOOD_THEME.cardBorder,
  },
  pierStockLabel: {
    fontSize: 11,
    fontWeight: '800',
    color: WOOD_THEME.inkMuted,
    letterSpacing: 0.5,
  },
  pierStockPills: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  stockPill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    backgroundColor: WOOD_THEME.sheetBg,
    borderRadius: 8,
    paddingHorizontal: 8,
    paddingVertical: 4,
  },
  stockPillText: {
    fontSize: 12,
    fontWeight: '800',
    color: WOOD_THEME.inkPrimary,
    fontVariant: ['tabular-nums'],
  },
});
