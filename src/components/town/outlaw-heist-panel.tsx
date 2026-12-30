import * as Haptics from 'expo-haptics';
import { Image } from 'expo-image';
import { memo, useCallback, useEffect, useRef, useState } from 'react';
import {
  ActivityIndicator,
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
  withTiming,
} from 'react-native-reanimated';
import { scheduleOnRN } from 'react-native-worklets';

import type { HeistTargetContext } from '@/components/town/building-focus-card';
import { WOOD_THEME } from '@/components/town/wood-theme';
import {
  CRIME_ICONS_ATLAS_HEIGHT,
  CRIME_ICONS_ATLAS_WIDTH,
  CRIME_ICONS_FRAMES,
  type CrimeIconKey,
} from '@/game/crime-atlas';
import {
  commitPlayerCrime,
  fetchPlayerCrimeState,
  payCrimeBail,
  type PlayerCrimeKind,
  type PlayerCrimeRpcResult,
  type PlayerCrimeStatePayload,
  toggleOutlawMode,
} from '@/lib/anvil-live-sync';

const CRIME_ICONS_SOURCE = require('@/assets/criminal-asset/compiled/crime-icons-atlas.webp');
const BANK_VAULT_INTERIOR_SOURCE = require('@/assets/criminal-asset/compiled/bank-vault-interior.webp');
const JAIL_CELL_INTERIOR_SOURCE = require('@/assets/criminal-asset/compiled/jail-cell-interior.webp');

interface CrimeOptionSpec {
  readonly kind: PlayerCrimeKind;
  readonly icon: CrimeIconKey;
  readonly title: string;
  readonly riskLabel: string;
  readonly payoutLabel: string;
  readonly heatLabel: string;
  readonly description: string;
  readonly highlightGold: boolean;
}

const CRIME_OPTIONS: readonly CrimeOptionSpec[] = [
  {
    kind: 'PICKPOCKET',
    icon: 'pickpocketBag',
    title: 'Pickpocket Citizen',
    riskLabel: 'Low Risk · 25s CD',
    payoutLabel: '25–60 FC',
    heatLabel: '+12 Heat',
    description: 'Snatch a coin pouch in Town Square. Fast & quiet.',
    highlightGold: false,
  },
  {
    kind: 'SHOP_BURGLARY',
    icon: 'crowbarLoot',
    title: 'Shop Burglary',
    riskLabel: 'Medium Risk · 60s CD',
    payoutLabel: '80–185 FC',
    heatLabel: '+25 Heat',
    description: 'Pry open a Main Street merchant stall register.',
    highlightGold: false,
  },
  {
    kind: 'BANK_HEIST',
    icon: 'bankVault',
    title: 'Grand Valley Bank Heist',
    riskLabel: 'High Risk · 3m CD',
    payoutLabel: '180–900 FC (25% Vault)',
    heatLabel: '+45 Heat',
    description:
      'Crack the Valley Bank Treasury Vault — highest payout in town! Pull these off to become the richest Yeti in the valley.',
    highlightGold: true,
  },
];

function formatSeconds(ms: number): string {
  const sec = Math.max(0, Math.ceil(ms / 1000));
  const mins = Math.floor(sec / 60);
  const rem = sec % 60;

  if (mins > 0) {
    return `${mins}m ${String(rem).padStart(2, '0')}s`;
  }

  return `${sec}s`;
}

const CrimeIconSprite = memo(function CrimeIconSprite({
  iconKey,
  size,
}: {
  readonly iconKey: CrimeIconKey;
  readonly size: number;
}) {
  const frame = CRIME_ICONS_FRAMES[iconKey];
  const scale = size / frame.width;

  return (
    <View style={[styles.clipBox, { width: size, height: size }]}>
      <Image
        source={CRIME_ICONS_SOURCE}
        cachePolicy="memory"
        contentFit="fill"
        style={{
          position: 'absolute',
          width: CRIME_ICONS_ATLAS_WIDTH * scale,
          height: CRIME_ICONS_ATLAS_HEIGHT * scale,
          left: -frame.x * scale,
          top: -frame.y * scale,
        }}
      />
    </View>
  );
});

/**
 * Isolated 1s jail countdown leaf so ticking the jail sentence never
 * re-renders the entire Outlaw Hideout modal.
 */
const JailCountdownLeaf = memo(function JailCountdownLeaf({
  jailedUntilMs,
  onSentenceFinished,
}: {
  readonly jailedUntilMs: number;
  readonly onSentenceFinished: () => void;
}) {
  const [nowMs, setNowMs] = useState<number>(() => Date.now());
  const finishedRef = useRef<boolean>(false);

  useEffect(() => {
    finishedRef.current = false;

    const timer = setInterval(() => {
      const fresh = Date.now();

      setNowMs(fresh);

      if (!finishedRef.current && fresh >= jailedUntilMs) {
        finishedRef.current = true;
        onSentenceFinished();
      }
    }, 1000);

    return () => {
      clearInterval(timer);
    };
  }, [jailedUntilMs, onSentenceFinished]);

  const remMs = Math.max(0, jailedUntilMs - nowMs);

  return (
    <Text style={styles.jailTimerValue}>
      {remMs > 0 ? formatSeconds(remMs) : 'Released!'}
    </Text>
  );
});

const LOCKPICK_TRACK_FALLBACK = 264;
const LOCKPICK_PIN_WIDTH = 16;
const LOCKPICK_SWEET_MIN = 0.4;
const LOCKPICK_SWEET_MAX = 0.6;
const LOCKPICK_DURATIONS_MS: readonly number[] = [880, 720];

type LockpickCrimeKind = 'SHOP_BURGLARY' | 'BANK_HEIST';

type LockpickPinStatus = 'LOCKED' | 'SWEET' | 'FORCED';

function triggerLockpickHaptic(hitSweetSpot: boolean): void {
  if (hitSweetSpot) {
    void Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);
  } else {
    void Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Medium);
  }
}

function LockpickPinBar({
  crimeKind,
  targetTitle,
  isBusy,
  onComplete,
  onCancel,
}: {
  readonly crimeKind: LockpickCrimeKind;
  readonly targetTitle: string;
  readonly isBusy: boolean;
  readonly onComplete: () => void;
  readonly onCancel: () => void;
}) {
  const reducedMotion = useReducedMotion();
  const totalPins = crimeKind === 'BANK_HEIST' ? 2 : 1;

  const [pinIndex, setPinIndex] = useState(0);

  const [pinStatuses, setPinStatuses] = useState<readonly LockpickPinStatus[]>(
    crimeKind === 'BANK_HEIST' ? ['LOCKED', 'LOCKED'] : ['LOCKED'],
  );

  const [trackWidth, setTrackWidth] = useState(LOCKPICK_TRACK_FALLBACK);
  const [unlocking, setUnlocking] = useState(false);

  const mountedRef = useRef(true);
  const finishTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const pinPos = useSharedValue(0);

  useEffect(() => {
    mountedRef.current = true;

    return () => {
      mountedRef.current = false;

      if (finishTimerRef.current !== null) {
        clearTimeout(finishTimerRef.current);
        finishTimerRef.current = null;
      }

      cancelAnimation(pinPos);
    };
  }, [pinPos]);

  useEffect(() => {
    const baseMs = LOCKPICK_DURATIONS_MS[pinIndex] ?? 760;
    const duration = reducedMotion ? Math.round(baseMs * 1.45) : baseMs;

    cancelAnimation(pinPos);
    pinPos.set(0);
    pinPos.set(
      withRepeat(
        withTiming(1, {
          duration,
          easing: Easing.inOut(Easing.quad),
        }),
        -1,
        true,
      ),
    );
  }, [pinIndex, pinPos, reducedMotion]);

  const commitPin = (pos: number) => {
    const hitSweetSpot = pos >= LOCKPICK_SWEET_MIN && pos <= LOCKPICK_SWEET_MAX;
    const nextStatuses: LockpickPinStatus[] = [...pinStatuses];

    nextStatuses[pinIndex] = hitSweetSpot ? 'SWEET' : 'FORCED';
    setPinStatuses(nextStatuses);
    triggerLockpickHaptic(hitSweetSpot);

    if (pinIndex + 1 < totalPins) {
      setPinIndex(pinIndex + 1);

      return;
    }

    setUnlocking(true);
    finishTimerRef.current = setTimeout(() => {
      if (mountedRef.current) {
        onComplete();
      }
    }, 220);
  };

  const handleSetPin = () => {
    if (unlocking || isBusy) {
      return;
    }

    const capturedPos = pinPos.get();

    cancelAnimation(pinPos);

    if (mountedRef.current) {
      scheduleOnRN(commitPin, capturedPos);
    }
  };

  const pinAnimatedStyle = useAnimatedStyle(() => {
    const travel = Math.max(1, trackWidth - LOCKPICK_PIN_WIDTH);
    const x = pinPos.get() * travel;

    return {
      transform: [{ translateX: x }],
    };
  });

  return (
    <View style={styles.lockpickCard}>
      <View style={styles.lockpickHeader}>
        <CrimeIconSprite
          iconKey={crimeKind === 'BANK_HEIST' ? 'bankVault' : 'crowbarLoot'}
          size={30}
        />
        <View style={styles.flexOne}>
          <Text style={styles.lockpickTitle}>
            {crimeKind === 'BANK_HEIST'
              ? 'Vault Tumbler Lockpick'
              : 'Register Lockpick'}
          </Text>
          <Text style={styles.lockpickSubtitle} numberOfLines={1}>
            {targetTitle} · Set {totalPins} {totalPins === 1 ? 'pin' : 'pins'}{' '}
            in the gold sweet spot
          </Text>
        </View>
      </View>

      <View style={styles.lockpickPinsRow}>
        {pinStatuses.map((status, idx) => {
          const isCurrent = !unlocking && idx === pinIndex;

          return (
            <View
              key={`pin_${idx}`}
              style={[
                styles.lockpickPinBadge,
                isCurrent && styles.lockpickPinActive,
                status === 'SWEET' && styles.lockpickPinSweet,
                status === 'FORCED' && styles.lockpickPinForced,
              ]}
            >
              <Text style={styles.lockpickPinBadgeText}>
                {status === 'SWEET'
                  ? `PIN ${idx + 1} · CLEAN`
                  : status === 'FORCED'
                    ? `PIN ${idx + 1} · SET`
                    : `PIN ${idx + 1}`}
              </Text>
            </View>
          );
        })}
      </View>

      <View
        style={styles.lockpickTrack}
        onLayout={(event) => {
          const w = Math.floor(event.nativeEvent.layout.width);

          if (w > 60) {
            setTrackWidth(w);
          }
        }}
      >
        <View style={styles.lockpickSweetBand} />
        <Animated.View style={[styles.lockpickPinMarker, pinAnimatedStyle]} />
      </View>

      <View style={styles.lockpickActionsRow}>
        <Pressable
          accessibilityRole="button"
          onPress={onCancel}
          disabled={unlocking || isBusy}
          style={[
            styles.lockpickCancelBtn,
            (unlocking || isBusy) && styles.btnDisabled,
          ]}
        >
          <Text style={styles.lockpickCancelText}>Cancel</Text>
        </Pressable>

        <Pressable
          accessibilityRole="button"
          onPress={handleSetPin}
          disabled={unlocking || isBusy}
          style={[
            styles.lockpickSetBtn,
            (unlocking || isBusy) && styles.btnDisabled,
          ]}
        >
          {unlocking || isBusy ? (
            <ActivityIndicator size="small" color="#2B1804" />
          ) : (
            <Text style={styles.lockpickSetText}>
              SET PIN ({pinIndex + 1}/{totalPins})
            </Text>
          )}
        </Pressable>
      </View>
    </View>
  );
}

/**
 * Isolated per-button cooldown leaf: runs zero intervals when ready, and only
 * re-renders this single button once per second while cooling down.
 */
const CrimeExecuteButton = memo(function CrimeExecuteButton({
  kind,
  actionText,
  highlightGold,
  readyAtMs,
  isBusy,
  anyBusy,
  onExecute,
}: {
  readonly kind: PlayerCrimeKind;
  readonly actionText: string;
  readonly highlightGold: boolean;
  readonly readyAtMs: number;
  readonly isBusy: boolean;
  readonly anyBusy: boolean;
  readonly onExecute: (kind: PlayerCrimeKind) => void;
}) {
  const [nowMs, setNowMs] = useState<number>(() => Date.now());
  const remMs = Math.max(0, readyAtMs - nowMs);
  const onCooldown = remMs > 0;

  useEffect(() => {
    if (readyAtMs <= Date.now()) {
      return;
    }

    const timer = setInterval(() => {
      const fresh = Date.now();

      setNowMs(fresh);

      if (fresh >= readyAtMs) {
        clearInterval(timer);
      }
    }, 1000);

    return () => {
      clearInterval(timer);
    };
  }, [readyAtMs]);

  return (
    <Pressable
      onPress={() => {
        onExecute(kind);
      }}
      disabled={anyBusy || onCooldown}
      style={[
        styles.commitBtn,
        highlightGold && styles.commitBtnGold,
        (anyBusy || onCooldown) && styles.btnDisabled,
      ]}
    >
      {isBusy ? (
        <ActivityIndicator size="small" color="#FFF9EC" />
      ) : (
        <Text
          style={[
            styles.commitBtnText,
            highlightGold && styles.commitBtnTextGold,
          ]}
        >
          {onCooldown
            ? `Cooling Down (${formatSeconds(remMs)})`
            : actionText}
        </Text>
      )}
    </Pressable>
  );
});

export interface OutlawHeistPanelProps {
  readonly visible: boolean;
  readonly crimeState: PlayerCrimeStatePayload | null;
  readonly targetStore?: HeistTargetContext | null;
  readonly playerCoins: number;
  readonly townTreasuryFc: number;
  readonly isPlayerMayor: boolean;
  readonly onCrimeResult: (result: PlayerCrimeRpcResult) => void;
  readonly onClose: () => void;
}

export const OutlawHeistPanel = memo(function OutlawHeistPanel({
  visible,
  crimeState,
  targetStore = null,
  playerCoins,
  townTreasuryFc,
  isPlayerMayor,
  onCrimeResult,
  onClose,
}: OutlawHeistPanelProps) {
  const [busyAction, setBusyAction] = useState<string | null>(null);
  const [errorText, setErrorText] = useState<string | null>(null);
  const [syncedAtMs, setSyncedAtMs] = useState<number>(() => Date.now());

  const [pendingLockpickKind, setPendingLockpickKind] =
    useState<LockpickCrimeKind | null>(null);

  const [lastOutcome, setLastOutcome] = useState<{
    readonly caught: boolean;
    readonly impeached: boolean;
    readonly headline: string;
  } | null>(null);

  const isMountedRef = useRef<boolean>(true);

  useEffect(() => {
    isMountedRef.current = true;

    return () => {
      isMountedRef.current = false;
    };
  }, []);

  const refreshState = useCallback(() => {
    void fetchPlayerCrimeState()
      .then((res) => {
        if (isMountedRef.current) {
          setSyncedAtMs(Date.now());
          onCrimeResult(res);
        }
      })
      .catch(() => {
        // Keep cached state if offline
      });
  }, [onCrimeResult]);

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

      setLastOutcome(null);
      setErrorText(null);
      setPendingLockpickKind(null);
      refreshState();
    })();

    return () => {
      cancelled = true;
    };
  }, [visible, targetStore?.buildingId, refreshState]);

  const handleToggleOutlaw = useCallback(async () => {
    const nextEnabled = !(crimeState?.isOutlawMode ?? false);

    setErrorText(null);
    setBusyAction('TOGGLE');

    try {
      const res = await toggleOutlawMode(nextEnabled);

      if (isMountedRef.current) {
        onCrimeResult(res);
      }
    } catch (err) {
      if (isMountedRef.current) {
        setErrorText(
          err instanceof Error ? err.message : 'Could not update Outlaw status.'
        );
      }
    } finally {
      if (isMountedRef.current) {
        setBusyAction(null);
      }
    }
  }, [crimeState?.isOutlawMode, onCrimeResult]);

  const handleCommitCrime = useCallback(
    async (crimeKind: PlayerCrimeKind) => {
      setErrorText(null);
      setBusyAction(crimeKind);

      try {
        const isSpecificStoreHeist =
          crimeKind === 'SHOP_BURGLARY' &&
          targetStore !== null &&
          targetStore.spriteKey !== 'bank';

        const res = await commitPlayerCrime(
          crimeKind,
          isSpecificStoreHeist ? targetStore.buildingId : undefined,
          isSpecificStoreHeist ? targetStore.title : undefined
        );

        if (isMountedRef.current) {
          setSyncedAtMs(Date.now());

          if (res.headline !== undefined) {
            setLastOutcome({
              caught: res.caught === true,
              impeached: res.impeachedMayor === true,
              headline: res.headline,
            });
          }

          onCrimeResult(res);
        }
      } catch (err) {
        if (isMountedRef.current) {
          setErrorText(
            err instanceof Error ? err.message : 'Could not attempt heist.'
          );
        }
      } finally {
        if (isMountedRef.current) {
          setBusyAction(null);
        }
      }
    },
    [onCrimeResult, targetStore]
  );

  const handlePayBail = useCallback(async () => {
    setErrorText(null);
    setBusyAction('BAIL');

    try {
      const res = await payCrimeBail();

      if (isMountedRef.current) {
        setLastOutcome({
          caught: false,
          impeached: false,
          headline:
            res.headline ?? 'Posted bail and left the Police Holding Cell!',
        });
        onCrimeResult(res);
      }
    } catch (err) {
      if (isMountedRef.current) {
        setErrorText(
          err instanceof Error ? err.message : 'Could not pay bail.'
        );
      }
    } finally {
      if (isMountedRef.current) {
        setBusyAction(null);
      }
    }
  }, [onCrimeResult]);

  const handleExecuteOption = useCallback(
    (kind: PlayerCrimeKind) => {
      if (kind === 'PICKPOCKET') {
        void handleCommitCrime(kind);

        return;
      }

      void Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
      setErrorText(null);
      setPendingLockpickKind(kind);
    },
    [handleCommitCrime]
  );

  const handleCompleteLockpick = useCallback(() => {
    const kind = pendingLockpickKind;

    setPendingLockpickKind(null);

    if (kind !== null) {
      void handleCommitCrime(kind);
    }
  }, [handleCommitCrime, pendingLockpickKind]);

  const handleCancelLockpick = useCallback(() => {
    setPendingLockpickKind(null);
  }, []);

  if (!visible) {
    return null;
  }

  const isJailed = crimeState?.isJailed === true;
  const wantedHeat = crimeState?.wantedHeat ?? 0;
  const isOutlawMode = crimeState?.isOutlawMode === true;
  const bailCostFc = crimeState?.bailCostFc ?? 0;
  const estBankVaultCut = Math.min(900, Math.round(townTreasuryFc * 0.25));

  const isBankTarget =
    targetStore !== null && targetStore.spriteKey === 'bank';

  const isStoreTarget =
    targetStore !== null && targetStore.spriteKey !== 'bank';

  const visibleCrimeOptions: readonly (CrimeOptionSpec & {
    readonly actionText: string;
    readonly topBadgeText?: string;
  })[] = isStoreTarget
    ? [
        {
          kind: 'SHOP_BURGLARY',
          icon: 'crowbarLoot',
          title: `${targetStore.title} Heist`,
          riskLabel: 'Medium Risk · 60s CD',
          payoutLabel: '80–185 FC',
          heatLabel: '+25 Heat',
          description: `Break into ${targetStore.title}'s cash register & till under cover of shadows.`,
          highlightGold: true,
          actionText: `Rob ${targetStore.title}`,
          topBadgeText: 'TARGET STORE',
        },
      ]
    : isBankTarget
      ? [
          {
            ...CRIME_OPTIONS[2],
            actionText: 'Crack Valley Bank Vault',
            topBadgeText: 'HIGHEST PAY',
          },
        ]
      : CRIME_OPTIONS.map((opt) => ({
          ...opt,
          actionText:
            opt.kind === 'BANK_HEIST'
              ? 'Crack Valley Bank Vault'
              : `Execute ${opt.title}`,
          topBadgeText: opt.highlightGold ? 'HIGHEST PAY' : undefined,
        }));

  return (
    <View style={styles.backdrop}>
      <View style={styles.card}>
        {/* Header */}
        <View style={styles.headerRow}>
          <View style={styles.headerTitleGroup}>
            <CrimeIconSprite
              iconKey={isJailed ? 'jailBars' : 'banditMask'}
              size={28}
            />
            <View style={styles.flexOne}>
              <Text style={styles.headerTitle} numberOfLines={1}>
                {isJailed
                  ? 'Police Holding Cell'
                  : targetStore !== null
                    ? `Heist Plan: ${targetStore.title}`
                    : 'Outlaw Hideout & Heists'}
              </Text>
              <Text style={styles.headerSubtitle}>
                {isJailed
                  ? 'Busted by Town Police · Serve sentence or post bail'
                  : `Wanted Heat ${wantedHeat}% · Wallet ${Math.floor(playerCoins)} FC`}
              </Text>
            </View>
          </View>

          {!isJailed && (
            <Pressable
              onPress={onClose}
              style={styles.closeBtn}
              accessibilityRole="button"
              accessibilityLabel="Close Outlaw Hideout"
            >
              <Text style={styles.closeBtnText}>✕</Text>
            </Pressable>
          )}
        </View>

        <ScrollView
          style={styles.scrollBody}
          contentContainerStyle={styles.scrollContent}
          showsVerticalScrollIndicator={false}
        >
          {/* Interior Stage (Bank Vault OR Jail Holding Cell) */}
          <View style={styles.stageFrame}>
            <Image
              source={
                isJailed
                  ? JAIL_CELL_INTERIOR_SOURCE
                  : BANK_VAULT_INTERIOR_SOURCE
              }
              cachePolicy="memory"
              contentFit="cover"
              style={styles.stageBackdrop}
            />

            <View style={styles.stageTopBadge}>
              <CrimeIconSprite
                iconKey={isJailed ? 'handcuffs' : 'policeSiren'}
                size={18}
              />
              <Text style={styles.stageTopBadgeText}>
                {isJailed
                  ? 'LOCKED UP IN PRECINCT'
                  : `WANTED HEAT: ${wantedHeat}%`}
              </Text>
            </View>

            <View style={styles.stageBottomPill}>
              <Text style={styles.stageBottomText}>
                {isJailed
                  ? 'Stolen loot confiscated. Wait out your sentence or pay bail below.'
                  : isStoreTarget
                    ? `Target Store: ${targetStore.title} · Est. Register Take 80–185 FC`
                    : `Valley Bank Vault Reserve: ${Math.floor(townTreasuryFc)} FC (Est. Heist Cut ~${estBankVaultCut} FC)`}
              </Text>
            </View>
          </View>

          {/* Mayor Impeachment Risk Warning */}
          {isPlayerMayor && !isJailed ? (
            <View style={styles.mayorWarningBanner}>
              <CrimeIconSprite iconKey="brokenCrown" size={28} />
              <View style={styles.flexOne}>
                <Text style={styles.mayorWarningTitle}>
                  Active Mayor Impeachment Risk!
                </Text>
                <Text style={styles.mayorWarningSub}>
                  You are currently Mayor. If Police catch you committing ANY
                  crime, you will be immediately impeached and stripped of
                  office!
                </Text>
              </View>
            </View>
          ) : null}

          {/* Last Outcome / Impeachment Scandal Banner */}
          {lastOutcome !== null ? (
            <View
              style={[
                styles.outcomeBanner,
                lastOutcome.impeached
                  ? styles.outcomeImpeached
                  : lastOutcome.caught
                    ? styles.outcomeCaught
                    : styles.outcomeSuccess,
              ]}
            >
              <CrimeIconSprite
                iconKey={
                  lastOutcome.impeached
                    ? 'gavelScandal'
                    : lastOutcome.caught
                      ? 'handcuffs'
                      : 'lootSackGold'
                }
                size={28}
              />
              <Text style={styles.outcomeText}>{lastOutcome.headline}</Text>
            </View>
          ) : null}

          {/* Error Banner */}
          {errorText !== null ? (
            <View style={styles.errorBanner}>
              <Text style={styles.errorText}>{errorText}</Text>
            </View>
          ) : null}

          {/* JAILED VIEW */}
          {isJailed && crimeState !== null ? (
            <View style={styles.jailCard}>
              <View style={styles.jailRow}>
                <CrimeIconSprite iconKey="jailBars" size={34} />
                <View style={styles.flexOne}>
                  <Text style={styles.jailLabel}>REMAINING JAIL SENTENCE</Text>
                  <JailCountdownLeaf
                    jailedUntilMs={crimeState.jailedUntilMs}
                    onSentenceFinished={refreshState}
                  />
                </View>
              </View>

              <Pressable
                onPress={() => {
                  void handlePayBail();
                }}
                disabled={busyAction !== null || playerCoins < bailCostFc}
                style={[
                  styles.bailBtn,
                  (busyAction !== null || playerCoins < bailCostFc) &&
                    styles.btnDisabled,
                ]}
              >
                {busyAction === 'BAIL' ? (
                  <ActivityIndicator size="small" color="#FFF9EC" />
                ) : (
                  <Text style={styles.bailBtnText}>
                    Post Bail & Walk Free ({bailCostFc} FC)
                  </Text>
                )}
              </Pressable>
            </View>
          ) : (
            /* HEIST & CRIME OPTIONS (Available Anytime — No Coin Gate!) */
            <View style={styles.crimeList}>
              <View style={styles.modeRow}>
                <View style={styles.modeLabelCol}>
                  <Text style={styles.sectionTitle}>
                    Commit a Crime Anytime
                  </Text>
                  <Text style={styles.modeSubText}>
                    Status:{' '}
                    {isOutlawMode ? 'Active Outlaw' : 'Undercover Citizen'} ·
                    No coin limit required
                  </Text>
                </View>

                <Pressable
                  onPress={() => {
                    void handleToggleOutlaw();
                  }}
                  disabled={busyAction !== null}
                  style={[
                    styles.outlawToggleBtn,
                    isOutlawMode && styles.outlawToggleActive,
                  ]}
                >
                  <Text
                    style={[
                      styles.outlawToggleText,
                      isOutlawMode && styles.outlawToggleTextActive,
                    ]}
                  >
                    {isOutlawMode ? 'Outlaw ON' : 'Go Outlaw'}
                  </Text>
                </Pressable>
              </View>

              {pendingLockpickKind !== null ? (
                <LockpickPinBar
                  key={`${pendingLockpickKind}_${targetStore?.buildingId ?? 'all'}`}
                  crimeKind={pendingLockpickKind}
                  targetTitle={
                    pendingLockpickKind === 'BANK_HEIST'
                      ? 'Valley Bank Vault'
                      : (targetStore?.title ?? 'Main Street Register')
                  }
                  isBusy={busyAction === pendingLockpickKind}
                  onComplete={handleCompleteLockpick}
                  onCancel={handleCancelLockpick}
                />
              ) : (
                visibleCrimeOptions.map((opt) => {
                  const storeCdEntry = isStoreTarget
                    ? crimeState?.storeCooldowns?.find(
                        (s) => s.buildingId === targetStore.buildingId
                      )
                    : undefined;

                  const cdMs = isStoreTarget
                    ? (storeCdEntry?.remainingMs ?? 0)
                    : (crimeState?.cooldowns[opt.kind] ?? 0);

                  const readyAtMs = cdMs > 0 ? syncedAtMs + cdMs : 0;

                  return (
                    <View
                      key={`${opt.kind}_${targetStore?.buildingId ?? 'all'}`}
                      style={[
                        styles.crimeOptionCard,
                        opt.highlightGold && styles.crimeOptionGold,
                      ]}
                    >
                      <View style={styles.crimeOptionTop}>
                        <CrimeIconSprite iconKey={opt.icon} size={38} />
                        <View style={styles.flexOne}>
                          <View style={styles.crimeOptionTitleRow}>
                            <Text style={styles.crimeOptionTitle}>
                              {opt.title}
                            </Text>
                            {opt.topBadgeText !== undefined ? (
                              <Text style={styles.topPayBadge}>
                                {opt.topBadgeText}
                              </Text>
                            ) : null}
                          </View>
                          <Text style={styles.crimeOptionMeta}>
                            {opt.payoutLabel} · {opt.riskLabel} · {opt.heatLabel}
                          </Text>
                        </View>
                      </View>

                      <Text style={styles.crimeOptionDesc}>
                        {opt.description}
                      </Text>

                      <CrimeExecuteButton
                        kind={opt.kind}
                        actionText={opt.actionText}
                        highlightGold={opt.highlightGold}
                        readyAtMs={readyAtMs}
                        isBusy={busyAction === opt.kind}
                        anyBusy={busyAction !== null}
                        onExecute={handleExecuteOption}
                      />
                    </View>
                  );
                })
              )}
            </View>
          )}

          {/* Outlaw Career Record */}
          <View style={styles.statsCard}>
            <View style={styles.statPill}>
              <Text style={styles.statLabel}>HEISTS WON</Text>
              <Text style={styles.statValue}>
                {crimeState?.totalHeistsSucceeded ?? 0}
              </Text>
            </View>
            <View style={styles.statPill}>
              <Text style={styles.statLabel}>TOTAL STOLEN</Text>
              <Text style={styles.statValue}>
                {crimeState?.totalStolenFc ?? 0} FC
              </Text>
            </View>
            <View style={styles.statPill}>
              <Text style={styles.statLabel}>ARRESTS</Text>
              <Text style={styles.statValue}>
                {crimeState?.totalArrests ?? 0}
              </Text>
            </View>
          </View>
        </ScrollView>
      </View>
    </View>
  );
});

const styles = StyleSheet.create({
  clipBox: {
    overflow: 'hidden',
  },
  flexOne: {
    flex: 1,
  },
  backdrop: {
    position: 'absolute',
    top: 0,
    right: 0,
    bottom: 0,
    left: 0,
    backgroundColor: 'rgba(12, 10, 20, 0.76)',
    justifyContent: 'center',
    alignItems: 'center',
    paddingHorizontal: 14,
    paddingVertical: 22,
    zIndex: 62,
  },
  card: {
    width: '100%',
    maxWidth: 440,
    maxHeight: '92%',
    backgroundColor: WOOD_THEME.sheetBg,
    borderRadius: 20,
    borderWidth: 3,
    borderColor: '#3E3554',
    overflow: 'hidden',
  },
  headerRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    backgroundColor: '#2D263E',
    paddingHorizontal: 14,
    paddingVertical: 11,
    borderBottomWidth: 2,
    borderBottomColor: '#1E182B',
  },
  headerTitleGroup: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    flex: 1,
  },
  headerTitle: {
    fontSize: 16,
    fontWeight: '900',
    color: '#FFF8E8',
  },
  headerSubtitle: {
    fontSize: 11,
    fontWeight: '600',
    color: '#D4CBE8',
  },
  closeBtn: {
    width: 30,
    height: 30,
    borderRadius: 15,
    backgroundColor: 'rgba(255, 255, 255, 0.14)',
    alignItems: 'center',
    justifyContent: 'center',
  },
  closeBtnText: {
    color: '#FFF8E8',
    fontSize: 15,
    fontWeight: '800',
  },
  scrollBody: {
    width: '100%',
  },
  scrollContent: {
    padding: 12,
    gap: 10,
    paddingBottom: 20,
  },
  stageFrame: {
    height: 170,
    borderRadius: 14,
    overflow: 'hidden',
    borderWidth: 2,
    borderColor: '#3E3554',
    backgroundColor: '#16131F',
    position: 'relative',
  },
  stageBackdrop: {
    position: 'absolute',
    top: 0,
    right: 0,
    bottom: 0,
    left: 0,
  },
  stageTopBadge: {
    position: 'absolute',
    top: 8,
    left: 8,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    backgroundColor: 'rgba(18, 14, 28, 0.84)',
    paddingHorizontal: 9,
    paddingVertical: 4,
    borderRadius: 8,
    borderWidth: 1,
    borderColor: 'rgba(245, 198, 92, 0.45)',
  },
  stageTopBadgeText: {
    fontSize: 11,
    fontWeight: '900',
    color: '#FFF5D6',
  },
  stageBottomPill: {
    position: 'absolute',
    left: 8,
    right: 8,
    bottom: 7,
    backgroundColor: 'rgba(14, 12, 22, 0.84)',
    borderRadius: 8,
    paddingHorizontal: 10,
    paddingVertical: 5,
  },
  stageBottomText: {
    fontSize: 11,
    fontWeight: '700',
    color: '#F5EFE2',
    textAlign: 'center',
  },
  mayorWarningBanner: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    backgroundColor: '#FEF2F2',
    borderWidth: 1.5,
    borderColor: '#DC2626',
    borderRadius: 12,
    padding: 10,
  },
  mayorWarningTitle: {
    fontSize: 12.5,
    fontWeight: '900',
    color: '#991B1B',
  },
  mayorWarningSub: {
    fontSize: 11,
    fontWeight: '600',
    color: '#7F1D1D',
  },
  outcomeBanner: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    borderRadius: 12,
    padding: 10,
    borderWidth: 1.5,
  },
  outcomeSuccess: {
    backgroundColor: '#FEF9C3',
    borderColor: '#CA8A04',
  },
  outcomeCaught: {
    backgroundColor: '#FEE2E2',
    borderColor: '#DC2626',
  },
  outcomeImpeached: {
    backgroundColor: '#FCE7F3',
    borderColor: '#BE123C',
  },
  outcomeText: {
    flex: 1,
    fontSize: 12,
    fontWeight: '800',
    color: WOOD_THEME.inkPrimary,
  },
  errorBanner: {
    backgroundColor: '#FEE2E2',
    borderWidth: 1,
    borderColor: '#DC2626',
    borderRadius: 10,
    paddingHorizontal: 10,
    paddingVertical: 7,
  },
  errorText: {
    fontSize: 12,
    fontWeight: '700',
    color: '#991B1B',
  },
  jailCard: {
    backgroundColor: WOOD_THEME.sheetDeepBg,
    borderRadius: 14,
    padding: 12,
    borderWidth: 1.5,
    borderColor: '#991B1B',
    gap: 10,
  },
  jailRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
  },
  jailLabel: {
    fontSize: 10.5,
    fontWeight: '800',
    color: '#991B1B',
  },
  jailTimerValue: {
    fontSize: 20,
    fontWeight: '900',
    color: WOOD_THEME.inkPrimary,
  },
  bailBtn: {
    backgroundColor: '#2B6CB0',
    borderRadius: 11,
    paddingVertical: 11,
    alignItems: 'center',
  },
  bailBtnText: {
    fontSize: 13.5,
    fontWeight: '900',
    color: '#FFFFFF',
  },
  crimeList: {
    gap: 9,
  },
  modeRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 8,
  },
  modeLabelCol: {
    flex: 1,
  },
  sectionTitle: {
    fontSize: 13.5,
    fontWeight: '900',
    color: WOOD_THEME.inkPrimary,
  },
  modeSubText: {
    fontSize: 11,
    fontWeight: '600',
    color: WOOD_THEME.inkMuted,
  },
  outlawToggleBtn: {
    backgroundColor: WOOD_THEME.ctaWoodSoftBg,
    borderRadius: 9,
    paddingHorizontal: 11,
    paddingVertical: 7,
    borderWidth: 1.5,
    borderColor: WOOD_THEME.sheetBorder,
  },
  outlawToggleActive: {
    backgroundColor: '#3E3554',
    borderColor: '#1E182B',
  },
  outlawToggleText: {
    fontSize: 11.5,
    fontWeight: '900',
    color: WOOD_THEME.inkPrimary,
  },
  outlawToggleTextActive: {
    color: '#FFF8E8',
  },
  crimeOptionCard: {
    backgroundColor: WOOD_THEME.cardBg,
    borderRadius: 14,
    padding: 11,
    borderWidth: 1.5,
    borderColor: WOOD_THEME.cardBorder,
    gap: 8,
  },
  crimeOptionGold: {
    backgroundColor: '#FFFBEB',
    borderColor: '#D97706',
    borderWidth: 2,
  },
  crimeOptionTop: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
  },
  crimeOptionTitleRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    flexWrap: 'wrap',
  },
  crimeOptionTitle: {
    fontSize: 14,
    fontWeight: '900',
    color: WOOD_THEME.inkPrimary,
  },
  topPayBadge: {
    fontSize: 9.5,
    fontWeight: '900',
    color: '#78350F',
    backgroundColor: '#FDE68A',
    paddingHorizontal: 6,
    paddingVertical: 2,
    borderRadius: 5,
  },
  crimeOptionMeta: {
    fontSize: 11,
    fontWeight: '700',
    color: WOOD_THEME.inkSecondary,
  },
  crimeOptionDesc: {
    fontSize: 11.5,
    fontWeight: '600',
    color: WOOD_THEME.inkMuted,
  },
  commitBtn: {
    backgroundColor: '#3E3554',
    borderRadius: 10,
    paddingVertical: 10,
    alignItems: 'center',
  },
  commitBtnGold: {
    backgroundColor: '#E8A829',
    borderWidth: 1.5,
    borderColor: '#9C6808',
  },
  commitBtnText: {
    fontSize: 13,
    fontWeight: '900',
    color: '#FFF9EC',
  },
  commitBtnTextGold: {
    color: '#2B1804',
  },
  statsCard: {
    flexDirection: 'row',
    gap: 8,
  },
  statPill: {
    flex: 1,
    backgroundColor: WOOD_THEME.sheetDeepBg,
    borderRadius: 11,
    paddingVertical: 8,
    paddingHorizontal: 6,
    alignItems: 'center',
    borderWidth: 1,
    borderColor: WOOD_THEME.cardBorder,
  },
  statLabel: {
    fontSize: 9.5,
    fontWeight: '800',
    color: WOOD_THEME.inkMuted,
  },
  statValue: {
    fontSize: 13.5,
    fontWeight: '900',
    color: WOOD_THEME.inkPrimary,
  },
  btnDisabled: {
    opacity: 0.45,
  },
  lockpickCard: {
    backgroundColor: '#2D263E',
    borderRadius: 15,
    borderWidth: 2,
    borderColor: '#E8A829',
    padding: 13,
    gap: 11,
  },
  lockpickHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
  },
  lockpickTitle: {
    fontSize: 14.5,
    fontWeight: '900',
    color: '#FFF8E8',
  },
  lockpickSubtitle: {
    fontSize: 11,
    fontWeight: '600',
    color: '#D4CBE8',
  },
  lockpickPinsRow: {
    flexDirection: 'row',
    gap: 8,
  },
  lockpickPinBadge: {
    flex: 1,
    minHeight: 28,
    borderRadius: 8,
    backgroundColor: 'rgba(255, 255, 255, 0.1)',
    borderWidth: 1,
    borderColor: 'rgba(255, 255, 255, 0.22)',
    alignItems: 'center',
    justifyContent: 'center',
  },
  lockpickPinActive: {
    borderColor: '#F5C65C',
    borderWidth: 2,
  },
  lockpickPinSweet: {
    backgroundColor: '#E8A829',
    borderColor: '#FDE68A',
  },
  lockpickPinForced: {
    backgroundColor: '#4B5563',
    borderColor: '#9CA3AF',
  },
  lockpickPinBadgeText: {
    fontSize: 10.5,
    fontWeight: '900',
    color: '#FFF8E8',
  },
  lockpickTrack: {
    width: '100%',
    height: 36,
    borderRadius: 18,
    backgroundColor: '#16131F',
    borderWidth: 2,
    borderColor: '#4A4063',
    overflow: 'hidden',
    justifyContent: 'center',
    position: 'relative',
  },
  lockpickSweetBand: {
    position: 'absolute',
    left: '40%',
    width: '20%',
    top: 0,
    bottom: 0,
    backgroundColor: '#F59E0B',
  },
  lockpickPinMarker: {
    position: 'absolute',
    left: 0,
    width: LOCKPICK_PIN_WIDTH,
    height: 30,
    borderRadius: 8,
    backgroundColor: '#FFF9EC',
    borderWidth: 2.5,
    borderColor: '#16131F',
  },
  lockpickActionsRow: {
    flexDirection: 'row',
    gap: 8,
  },
  lockpickCancelBtn: {
    minHeight: 48,
    minWidth: 90,
    borderRadius: 11,
    backgroundColor: 'rgba(255, 255, 255, 0.14)',
    borderWidth: 1,
    borderColor: 'rgba(255, 255, 255, 0.25)',
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: 14,
  },
  lockpickCancelText: {
    fontSize: 13,
    fontWeight: '800',
    color: '#FFF8E8',
  },
  lockpickSetBtn: {
    flex: 1,
    minHeight: 48,
    borderRadius: 11,
    backgroundColor: '#E8A829',
    borderWidth: 1.5,
    borderColor: '#FDE68A',
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: 14,
  },
  lockpickSetText: {
    fontSize: 13.5,
    fontWeight: '900',
    color: '#2B1804',
  },
});
