import { Image } from 'expo-image';
import { memo, useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  ActivityIndicator,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  View,
} from 'react-native';
import Animated, {
  cancelAnimation,
  Easing,
  type SharedValue,
  useAnimatedStyle,
  useSharedValue,
  withRepeat,
  withTiming,
} from 'react-native-reanimated';

import { WOOD_THEME } from '@/components/town/wood-theme';
import { getPouchQty, type PouchEntry } from '@/game/economy-engine';
import {
  type GameIconKey,
  ICON_ATLAS_FRAMES,
  ICON_ATLAS_HEIGHT,
  ICON_ATLAS_WIDTH,
  ICON_CELL_SIZE,
} from '@/game/icon-atlas';
import {
  MINING_PROPS_ATLAS_HEIGHT,
  MINING_PROPS_ATLAS_WIDTH,
  MINING_PROPS_FRAMES,
  MINING_YETI_ATLAS_HEIGHT,
  MINING_YETI_ATLAS_WIDTH,
  MINING_YETI_CELL_SIZE,
  MINING_YETI_FRAMES_PER_ROW,
  type MiningPropKey,
} from '@/game/mining-atlas';
import {
  backendItemToClientIcon,
  claimMiningExpedition,
  fetchMiningState,
  hireExpeditionMiner,
  type MiningDepthLevel,
  type MiningLootEntryPayload,
  type MiningRpcResult,
  type MiningStatePayload,
  repairPickaxe,
  startMiningExpedition,
} from '@/lib/anvil-live-sync';

const ICONS_ATLAS_SOURCE = require('@/assets/resource-asset/compiled/icons-atlas.webp');
const MINING_YETIS_SOURCE = require('@/assets/mining-asset/compiled/mining-yetis-atlas.webp');
const MINING_PROPS_SOURCE = require('@/assets/mining-asset/compiled/mining-props-atlas.webp');

const CAVE_DEPTH_BACKDROPS: Readonly<Record<MiningDepthLevel, number>> = {
  1: require('@/assets/mining-asset/compiled/cave-depth-1.webp'),
  2: require('@/assets/mining-asset/compiled/cave-depth-2.webp'),
  3: require('@/assets/mining-asset/compiled/cave-depth-3.webp'),
  4: require('@/assets/mining-asset/compiled/cave-depth-4.webp'),
};

const MINER_LEFT_OFFSETS = [108, 162, 212] as const;
const MINER_BOTTOM_OFFSETS = [14, 22, 12] as const;
const MINER_SPEEDUP_FACTOR = 0.85;
const SWING_CYCLE_MS = 960; // 4 frames * 240ms on Reanimated UI thread

interface DepthDisplaySpec {
  readonly depth: MiningDepthLevel;
  readonly title: string;
  readonly badge: string;
  readonly durationMs: number;
  readonly durationLabel: string;
  readonly pickaxeWear: number;
  readonly lootRolls: number;
  readonly minerWageFc: number;
  readonly supplies: readonly {
    readonly itemId: GameIconKey;
    readonly label: string;
    readonly qty: number;
  }[];
  readonly previewDrops: readonly GameIconKey[];
  readonly dropSummary: string;
}

const DEPTH_DISPLAY_SPECS: readonly DepthDisplaySpec[] = [
  {
    depth: 1,
    title: 'L1 Surface Quarry',
    badge: '5m',
    durationMs: 5 * 60_000,
    durationLabel: '5 min',
    pickaxeWear: 8,
    lootRolls: 4,
    minerWageFc: 6,
    supplies: [{ itemId: 'firewood', label: 'Firewood', qty: 1 }],
    previewDrops: ['rawStone', 'coalChunk', 'copperOre', 'ironOre'],
    dropSummary: 'Stone, Coal, Copper, rare Iron',
  },
  {
    depth: 2,
    title: 'L2 Echo Caves Mid',
    badge: '30m',
    durationMs: 30 * 60_000,
    durationLabel: '30 min',
    pickaxeWear: 15,
    lootRolls: 8,
    minerWageFc: 18,
    supplies: [
      { itemId: 'fishStew', label: 'Fish Stew', qty: 1 },
      { itemId: 'firewood', label: 'Firewood', qty: 2 },
    ],
    previewDrops: ['coalChunk', 'copperOre', 'ironOre', 'silverOre'],
    dropSummary: 'Stone, Coal, Copper, Iron, rare Silver',
  },
  {
    depth: 3,
    title: 'L3 Deep Veins',
    badge: '90m',
    durationMs: 90 * 60_000,
    durationLabel: '1h 30m',
    pickaxeWear: 25,
    lootRolls: 12,
    minerWageFc: 40,
    supplies: [
      { itemId: 'fishStew', label: 'Fish Stew', qty: 2 },
      { itemId: 'firewood', label: 'Firewood', qty: 3 },
    ],
    previewDrops: ['ironOre', 'silverOre', 'goldOre', 'rawDiamond'],
    dropSummary: 'Coal, Iron, Silver, Gold, rare Diamond',
  },
  {
    depth: 4,
    title: 'L4 Glacier Cavern',
    badge: '4h',
    durationMs: 240 * 60_000,
    durationLabel: '4 hrs',
    pickaxeWear: 40,
    lootRolls: 16,
    minerWageFc: 75,
    supplies: [
      { itemId: 'fishStew', label: 'Fish Stew', qty: 3 },
      { itemId: 'firewood', label: 'Firewood', qty: 4 },
    ],
    previewDrops: ['goldOre', 'rawDiamond', 'iceCrystal', 'ancientRelic'],
    dropSummary: 'Iron, Silver, Gold, Diamond, Crystal, Relic',
  },
];

function formatCountdownMs(ms: number): string {
  const clampedSec = Math.max(0, Math.ceil(ms / 1000));
  const hours = Math.floor(clampedSec / 3600);
  const mins = Math.floor((clampedSec % 3600) / 60);
  const secs = clampedSec % 60;

  if (hours > 0) {
    return `${hours}h ${String(mins).padStart(2, '0')}m ${String(secs).padStart(2, '0')}s`;
  }

  return `${String(mins).padStart(2, '0')}:${String(secs).padStart(2, '0')}`;
}

const MiningPropSprite = memo(function MiningPropSprite({
  propKey,
  size,
}: {
  readonly propKey: MiningPropKey;
  readonly size: number;
}) {
  const frame = MINING_PROPS_FRAMES[propKey];
  const scale = size / frame.width;

  return (
    <View style={[styles.clipBox, { width: size, height: size }]}>
      <Image
        source={MINING_PROPS_SOURCE}
        cachePolicy="memory"
        contentFit="fill"
        style={{
          position: 'absolute',
          width: MINING_PROPS_ATLAS_WIDTH * scale,
          height: MINING_PROPS_ATLAS_HEIGHT * scale,
          left: -frame.x * scale,
          top: -frame.y * scale,
        }}
      />
    </View>
  );
});

const SmallItemIcon = memo(function SmallItemIcon({
  itemId,
  size = 20,
}: {
  readonly itemId: GameIconKey;
  readonly size?: number;
}) {
  const frame = ICON_ATLAS_FRAMES[itemId];
  const scale = size / ICON_CELL_SIZE;

  return (
    <View style={[styles.clipBox, { width: size, height: size }]}>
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
});

/**
 * UI-thread sprite-sheet actor: steps 4 frames via Reanimated `translateX`
 * and toggles spark/dust `opacity` on frame 2 without mounting/unmounting views
 * or triggering any JS-thread React re-renders.
 */
const MiningYetiActor = memo(function MiningYetiActor({
  row,
  size,
  phaseOffset,
  swingPhase,
  isActivelyMining,
  showDust,
  sparkSize,
  flipped = false,
}: {
  readonly row: 0 | 1;
  readonly size: number;
  readonly phaseOffset: number;
  readonly swingPhase: SharedValue<number>;
  readonly isActivelyMining: boolean;
  readonly showDust: boolean;
  readonly sparkSize: number;
  readonly flipped?: boolean;
}) {
  const scale = size / MINING_YETI_CELL_SIZE;
  const cellScaled = MINING_YETI_CELL_SIZE * scale;

  const sheetAnimatedStyle = useAnimatedStyle(() => {
    if (!isActivelyMining) {
      return {
        transform: [{ translateX: 0 }],
      };
    }

    const frame =
      Math.floor(swingPhase.value + phaseOffset) % MINING_YETI_FRAMES_PER_ROW;

    return {
      transform: [{ translateX: -frame * cellScaled }],
    };
  }, [isActivelyMining, phaseOffset, cellScaled]);

  const impactAnimatedStyle = useAnimatedStyle(() => {
    if (!isActivelyMining) {
      return { opacity: 0 };
    }

    const frame =
      Math.floor(swingPhase.value + phaseOffset) % MINING_YETI_FRAMES_PER_ROW;

    return {
      opacity: frame === 2 ? 1 : 0,
    };
  }, [isActivelyMining, phaseOffset]);

  return (
    <View style={{ width: size, height: size }}>
      <View
        style={[
          styles.clipBox,
          {
            width: size,
            height: size,
            transform: flipped ? [{ scaleX: -1 }] : undefined,
          },
        ]}
      >
        <Animated.View
          style={[
            {
              position: 'absolute',
              width: MINING_YETI_ATLAS_WIDTH * scale,
              height: MINING_YETI_ATLAS_HEIGHT * scale,
              left: 0,
              top: -row * cellScaled,
            },
            sheetAnimatedStyle,
          ]}
        >
          <Image
            source={MINING_YETIS_SOURCE}
            cachePolicy="memory"
            contentFit="fill"
            style={styles.fillParent}
          />
        </Animated.View>
      </View>

      <Animated.View
        pointerEvents="none"
        style={[styles.stageSparkAnchor, impactAnimatedStyle]}
      >
        <MiningPropSprite propKey="impactSpark" size={sparkSize} />
      </Animated.View>

      {showDust ? (
        <Animated.View
          pointerEvents="none"
          style={[styles.stageDustAnchor, impactAnimatedStyle]}
        >
          <MiningPropSprite propKey="rockDust" size={34} />
        </Animated.View>
      ) : null}
    </View>
  );
});

/**
 * Isolated countdown + progress header so the 1s clock tick only re-renders
 * this tiny leaf component instead of the entire Echo Cave modal.
 */
const ActiveExpeditionTimerSection = memo(function ActiveExpeditionTimerSection({
  startedAtMs,
  endsAtMs,
  lootRolls,
  isReady,
  onReachedReady,
  onHalfwayReached,
}: {
  readonly startedAtMs: number;
  readonly endsAtMs: number;
  readonly lootRolls: number;
  readonly isReady: boolean;
  readonly onReachedReady: () => void;
  readonly onHalfwayReached: () => void;
}) {
  const [nowMs, setNowMs] = useState<number>(() => Date.now());
  const notifiedReadyRef = useRef<boolean>(false);
  const notifiedHalfwayRef = useRef<boolean>(false);

  useEffect(() => {
    notifiedReadyRef.current = isReady;
    notifiedHalfwayRef.current = false;
  }, [startedAtMs, endsAtMs, isReady]);

  useEffect(() => {
    if (isReady) {
      return;
    }

    const tick = (): void => {
      const fresh = Date.now();

      setNowMs(fresh);

      const span = Math.max(1, endsAtMs - startedAtMs);

      if (!notifiedHalfwayRef.current && fresh - startedAtMs >= span * 0.5) {
        notifiedHalfwayRef.current = true;
        onHalfwayReached();
      }

      if (!notifiedReadyRef.current && fresh >= endsAtMs) {
        notifiedReadyRef.current = true;
        onReachedReady();
      }
    };

    tick();

    const timer = setInterval(tick, 1000);

    return () => {
      clearInterval(timer);
    };
  }, [startedAtMs, endsAtMs, isReady, onReachedReady, onHalfwayReached]);

  const remainingMs = isReady ? 0 : Math.max(0, endsAtMs - nowMs);
  const totalSpan = Math.max(1, endsAtMs - startedAtMs);

  const progressPct = isReady
    ? 100
    : Math.min(100, Math.max(0, Math.round(((nowMs - startedAtMs) / totalSpan) * 100)));

  return (
    <>
      <View style={styles.activeTopRow}>
        <View style={styles.activeTimeRow}>
          <MiningPropSprite propKey="expeditionHourglass" size={24} />
          <View>
            <Text style={styles.activeTimeLabel}>
              {isReady ? 'Expedition Complete' : 'Time Remaining'}
            </Text>
            <Text style={styles.activeTimeValue}>
              {isReady ? 'READY TO CLAIM' : formatCountdownMs(remainingMs)}
            </Text>
          </View>
        </View>

        <Text style={styles.activeRollsBadge}>{lootRolls} Ore Rolls</Text>
      </View>

      <View style={styles.progressTrack}>
        <View
          style={[
            styles.progressFill,
            {
              width: `${progressPct}%`,
              backgroundColor: isReady ? '#E5A93B' : '#40A7FC',
            },
          ]}
        />
      </View>
    </>
  );
});

export interface MiningExpeditionPanelProps {
  readonly visible: boolean;
  readonly miningState: MiningStatePayload | null;
  readonly playerCoins: number;
  readonly pouchEntries: readonly PouchEntry[];
  readonly onMiningResult: (result: MiningRpcResult) => void;
  readonly onClose: () => void;
}

export const MiningExpeditionPanel = memo(function MiningExpeditionPanel({
  visible,
  miningState,
  playerCoins,
  pouchEntries,
  onMiningResult,
  onClose,
}: MiningExpeditionPanelProps) {
  const [selectedDepth, setSelectedDepth] = useState<MiningDepthLevel>(1);
  const [hireCount, setHireCount] = useState<number>(0);
  const [busyAction, setBusyAction] = useState<string | null>(null);
  const [errorText, setErrorText] = useState<string | null>(null);

  const [lastClaimedLoot, setLastClaimedLoot] = useState<
    readonly MiningLootEntryPayload[] | null
  >(null);

  const [readyTransitionExpId, setReadyTransitionExpId] = useState<
    string | null
  >(null);

  const [halfwayExpId, setHalfwayExpId] = useState<string | null>(null);

  const isMountedRef = useRef<boolean>(true);
  const swingPhase = useSharedValue<number>(0);

  useEffect(() => {
    isMountedRef.current = true;

    return () => {
      isMountedRef.current = false;
      cancelAnimation(swingPhase);
    };
  }, [swingPhase]);

  const active = miningState?.active ?? null;
  const pickaxeDurability = miningState?.pickaxeDurability ?? 100;
  const maxPickaxeDurability = miningState?.maxPickaxeDurability ?? 100;
  const repairCostCoinsFc = miningState?.repairCostCoinsFc ?? 10;

  const isReady =
    active !== null &&
    (miningState?.isReady === true ||
      active.remainingMs <= 0 ||
      readyTransitionExpId === active.expeditionId);

  const isActivelyMining = active !== null && !isReady;

  // Refresh authoritative mining state whenever panel opens
  useEffect(() => {
    if (!visible) {
      return;
    }

    let cancelled = false;

    void fetchMiningState()
      .then((res) => {
        if (!cancelled && isMountedRef.current) {
          onMiningResult(res);
        }
      })
      .catch(() => {
        // Keep current cached miningState if offline or connecting
      });

    return () => {
      cancelled = true;
    };
  }, [visible, onMiningResult]);

  // UI-thread Reanimated pickaxe swing loop — zero JS-thread interval or re-renders
  useEffect(() => {
    if (!visible || !isActivelyMining) {
      cancelAnimation(swingPhase);
      swingPhase.value = 0;

      return;
    }

    swingPhase.value = 0;
    swingPhase.value = withRepeat(
      withTiming(MINING_YETI_FRAMES_PER_ROW, {
        duration: SWING_CYCLE_MS,
        easing: Easing.linear,
      }),
      -1,
      false
    );

    return () => {
      cancelAnimation(swingPhase);
    };
  }, [visible, isActivelyMining, swingPhase]);

  const activeDepthSpec = useMemo(() => {
    const targetDepth = active !== null ? active.depth : selectedDepth;

    for (let i = 0; i < DEPTH_DISPLAY_SPECS.length; i += 1) {
      if (DEPTH_DISPLAY_SPECS[i].depth === targetDepth) {
        return DEPTH_DISPLAY_SPECS[i];
      }
    }

    return DEPTH_DISPLAY_SPECS[0];
  }, [active, selectedDepth]);

  const selectedSpec = useMemo(() => {
    for (let i = 0; i < DEPTH_DISPLAY_SPECS.length; i += 1) {
      if (DEPTH_DISPLAY_SPECS[i].depth === selectedDepth) {
        return DEPTH_DISPLAY_SPECS[i];
      }
    }

    return DEPTH_DISPLAY_SPECS[0];
  }, [selectedDepth]);

  const previewDurationMs = useMemo(() => {
    const mult = Math.pow(MINER_SPEEDUP_FACTOR, hireCount);

    return Math.round(selectedSpec.durationMs * mult);
  }, [selectedSpec, hireCount]);

  const previewTotalWageFc = selectedSpec.minerWageFc * hireCount;
  const ironIngotQty = getPouchQty(pouchEntries, 'ironIngot');

  const hasEnoughSupplies = useMemo(() => {
    for (let i = 0; i < selectedSpec.supplies.length; i += 1) {
      const req = selectedSpec.supplies[i];

      if (getPouchQty(pouchEntries, req.itemId) < req.qty) {
        return false;
      }
    }

    return true;
  }, [selectedSpec, pouchEntries]);

  const canAffordStart =
    hasEnoughSupplies &&
    pickaxeDurability >= selectedSpec.pickaxeWear &&
    playerCoins >= previewTotalWageFc;

  const canRepair =
    pickaxeDurability < maxPickaxeDurability &&
    ironIngotQty >= 1 &&
    playerCoins >= repairCostCoinsFc;

  const handleReachedReady = useCallback(() => {
    if (active !== null && isMountedRef.current) {
      setReadyTransitionExpId(active.expeditionId);
    }
  }, [active]);

  const handleHalfwayReached = useCallback(() => {
    if (active !== null && isMountedRef.current) {
      setHalfwayExpId(active.expeditionId);
    }
  }, [active]);

  const handleStartExpedition = useCallback(async () => {
    setErrorText(null);
    setLastClaimedLoot(null);
    setBusyAction('START');

    try {
      const res = await startMiningExpedition(selectedDepth, hireCount);

      if (isMountedRef.current) {
        onMiningResult(res);
      }
    } catch (err) {
      if (isMountedRef.current) {
        setErrorText(
          err instanceof Error ? err.message : 'Could not start expedition.'
        );
      }
    } finally {
      if (isMountedRef.current) {
        setBusyAction(null);
      }
    }
  }, [selectedDepth, hireCount, onMiningResult]);

  const handleHireOneMore = useCallback(async () => {
    setErrorText(null);
    setBusyAction('HIRE');

    try {
      const res = await hireExpeditionMiner(1);

      if (isMountedRef.current) {
        onMiningResult(res);
      }
    } catch (err) {
      if (isMountedRef.current) {
        setErrorText(
          err instanceof Error ? err.message : 'Could not hire an NPC miner.'
        );
      }
    } finally {
      if (isMountedRef.current) {
        setBusyAction(null);
      }
    }
  }, [onMiningResult]);

  const handleClaimExpedition = useCallback(async () => {
    setErrorText(null);
    setBusyAction('CLAIM');

    try {
      const res = await claimMiningExpedition();

      if (isMountedRef.current) {
        setLastClaimedLoot(res.loot ?? null);
        onMiningResult(res);
      }
    } catch (err) {
      if (isMountedRef.current) {
        setErrorText(
          err instanceof Error ? err.message : 'Could not claim expedition loot.'
        );
      }
    } finally {
      if (isMountedRef.current) {
        setBusyAction(null);
      }
    }
  }, [onMiningResult]);

  const handleRepairPickaxe = useCallback(async () => {
    setErrorText(null);
    setBusyAction('REPAIR');

    try {
      const res = await repairPickaxe();

      if (isMountedRef.current) {
        onMiningResult(res);
      }
    } catch (err) {
      if (isMountedRef.current) {
        setErrorText(
          err instanceof Error ? err.message : 'Could not repair pickaxe.'
        );
      }
    } finally {
      if (isMountedRef.current) {
        setBusyAction(null);
      }
    }
  }, [onMiningResult]);

  if (!visible) {
    return null;
  }

  const stageDepth = active !== null ? active.depth : selectedDepth;
  const hiredMiners = active?.hiredMiners ?? [];

  const initialSpan =
    active !== null ? Math.max(1, active.endsAtMs - active.startedAtMs) : 1;

  const showFullCart =
    isReady ||
    (active !== null &&
      (halfwayExpId === active.expeditionId ||
        active.remainingMs <= initialSpan * 0.5));

  const durabilityPct = Math.max(
    0,
    Math.min(100, Math.round((pickaxeDurability / maxPickaxeDurability) * 100))
  );

  return (
    <View style={styles.backdrop}>
      <View style={styles.card}>
        {/* Header */}
        <View style={styles.headerRow}>
          <View style={styles.headerTitleGroup}>
            <MiningPropSprite propKey="lanternCrate" size={26} />
            <View>
              <Text style={styles.headerTitle}>Echo Cave Expeditions</Text>
              <Text style={styles.headerSubtitle}>
                {active !== null
                  ? isReady
                    ? `${active.depthName} · Ore Ready!`
                    : `${active.depthName} · Mining Underground`
                  : `Minehead · ${miningState?.totalExpeditions ?? 0} trips completed`}
              </Text>
            </View>
          </View>

          <Pressable
            onPress={onClose}
            style={styles.closeBtn}
            accessibilityRole="button"
            accessibilityLabel="Close Echo Cave panel"
          >
            <Text style={styles.closeBtnText}>✕</Text>
          </Pressable>
        </View>

        <ScrollView
          style={styles.scrollBody}
          contentContainerStyle={styles.scrollContent}
          showsVerticalScrollIndicator={false}
        >
          {/* Live In-Mine Animated Stage (60fps UI-Thread Reanimated) */}
          <View style={styles.stageFrame}>
            <Image
              source={CAVE_DEPTH_BACKDROPS[stageDepth]}
              cachePolicy="memory"
              contentFit="cover"
              style={styles.stageBackdrop}
            />

            <View style={styles.stageDepthBadge}>
              <Text style={styles.stageDepthBadgeText}>
                {activeDepthSpec.title}
              </Text>
            </View>

            {/* Minecart + Shimmer */}
            <View style={styles.stageCartAnchor}>
              <MiningPropSprite
                propKey={showFullCart ? 'minecartFull' : 'minecartEmpty'}
                size={56}
              />
              {isReady ? (
                <View style={styles.stageShimmerOverlay}>
                  <MiningPropSprite propKey="oreShimmer" size={38} />
                </View>
              ) : null}
            </View>

            {/* Hero Yeti Mining */}
            <View style={styles.stageHeroAnchor}>
              <MiningYetiActor
                row={0}
                size={88}
                phaseOffset={0}
                swingPhase={swingPhase}
                isActivelyMining={isActivelyMining}
                showDust
                sparkSize={38}
              />
            </View>

            {/* Hired NPC Miners (up to 3) */}
            {hiredMiners.map((miner, idx) => (
              <View
                key={miner.npcId}
                style={[
                  styles.stageMinerAnchor,
                  {
                    left: MINER_LEFT_OFFSETS[idx] ?? 110,
                    bottom: MINER_BOTTOM_OFFSETS[idx] ?? 14,
                  },
                ]}
              >
                <MiningYetiActor
                  row={1}
                  size={72}
                  phaseOffset={(idx + 1) * 1.25}
                  swingPhase={swingPhase}
                  isActivelyMining={isActivelyMining}
                  showDust={false}
                  sparkSize={28}
                  flipped={idx === 1}
                />
              </View>
            ))}

            {/* Status Pill Overlay */}
            <View style={styles.stageStatusPill}>
              <Text style={styles.stageStatusText}>
                {active === null
                  ? 'Select a depth below to send Koda into the cave'
                  : isReady
                    ? 'Cart full! Claim your Echo Cave haul'
                    : `Swinging picks · ${1 + hiredMiners.length} Yeti${hiredMiners.length > 0 ? 's' : ''} active`}
              </Text>
            </View>
          </View>

          {/* Pickaxe Durability Bar */}
          <View style={styles.durabilityCard}>
            <View style={styles.durabilityHeader}>
              <View style={styles.durabilityLabelRow}>
                <MiningPropSprite
                  propKey={pickaxeDurability < 25 ? 'crackedPickaxe' : 'repairKit'}
                  size={22}
                />
                <Text style={styles.durabilityTitle}>
                  Pickaxe Durability: {pickaxeDurability}/{maxPickaxeDurability}
                </Text>
              </View>

              {pickaxeDurability < maxPickaxeDurability ? (
                <Pressable
                  onPress={() => {
                    void handleRepairPickaxe();
                  }}
                  disabled={!canRepair || busyAction !== null}
                  style={[
                    styles.repairBtn,
                    (!canRepair || busyAction !== null) && styles.btnDisabled,
                  ]}
                >
                  <Text style={styles.repairBtnText}>
                    {busyAction === 'REPAIR'
                      ? 'Repairing…'
                      : `Repair (1 Iron + ${repairCostCoinsFc} FC)`}
                  </Text>
                </Pressable>
              ) : (
                <Text style={styles.durabilityFullTag}>Peak Edge</Text>
              )}
            </View>

            <View style={styles.progressTrack}>
              <View
                style={[
                  styles.progressFill,
                  {
                    width: `${durabilityPct}%`,
                    backgroundColor:
                      durabilityPct < 25
                        ? '#D9483B'
                        : durabilityPct < 55
                          ? '#D99B26'
                          : '#4FA95A',
                  },
                ]}
              />
            </View>
          </View>

          {/* Error Banner */}
          {errorText !== null ? (
            <View style={styles.errorBanner}>
              <Text style={styles.errorText}>{errorText}</Text>
            </View>
          ) : null}

          {/* Last Claimed Loot Banner */}
          {lastClaimedLoot !== null && lastClaimedLoot.length > 0 ? (
            <View style={styles.lootBanner}>
              <View style={styles.lootBannerHeader}>
                <MiningPropSprite propKey="lootCrate" size={24} />
                <Text style={styles.lootBannerTitle}>
                  Expedition Haul Added to Pouch!
                </Text>
              </View>
              <View style={styles.lootChipsRow}>
                {lastClaimedLoot.map((entry) => {
                  const iconKey = backendItemToClientIcon(entry.itemId);

                  return (
                    <View key={entry.itemId} style={styles.lootChip}>
                      <SmallItemIcon itemId={iconKey} size={18} />
                      <Text style={styles.lootChipText}>
                        +{entry.qty} {entry.itemName}
                      </Text>
                    </View>
                  );
                })}
              </View>
            </View>
          ) : null}

          {/* ACTIVE OR READY EXPEDITION VIEW */}
          {active !== null ? (
            <View style={styles.activeCard}>
              <ActiveExpeditionTimerSection
                startedAtMs={active.startedAtMs}
                endsAtMs={active.endsAtMs}
                lootRolls={activeDepthSpec.lootRolls}
                isReady={isReady}
                onReachedReady={handleReachedReady}
                onHalfwayReached={handleHalfwayReached}
              />

              {/* Hired NPC Crew */}
              <View style={styles.crewSection}>
                <View style={styles.crewHeaderRow}>
                  <MiningPropSprite propKey="minerHelmet" size={20} />
                  <Text style={styles.crewTitle}>
                    Hired Town Miners ({hiredMiners.length}/{active.maxHiredMiners})
                  </Text>
                </View>

                {hiredMiners.length > 0 ? (
                  <View style={styles.crewChipsRow}>
                    {hiredMiners.map((m) => (
                      <View key={m.npcId} style={styles.crewChip}>
                        <Text style={styles.crewChipText}>
                          {m.name} ({m.role})
                        </Text>
                      </View>
                    ))}
                  </View>
                ) : (
                  <Text style={styles.crewEmptyText}>
                    Koda is mining solo. Hire idle town miners to cut remaining time by 15% each.
                  </Text>
                )}

                {!isReady && hiredMiners.length < active.maxHiredMiners ? (
                  <Pressable
                    onPress={() => {
                      void handleHireOneMore();
                    }}
                    disabled={
                      busyAction !== null ||
                      playerCoins < activeDepthSpec.minerWageFc
                    }
                    style={[
                      styles.hireMoreBtn,
                      (busyAction !== null ||
                        playerCoins < activeDepthSpec.minerWageFc) &&
                        styles.btnDisabled,
                    ]}
                  >
                    {busyAction === 'HIRE' ? (
                      <ActivityIndicator size="small" color="#FFF7E4" />
                    ) : (
                      <Text style={styles.hireMoreBtnText}>
                        Hire +1 NPC Miner (-15% time · {activeDepthSpec.minerWageFc} FC)
                      </Text>
                    )}
                  </Pressable>
                ) : null}
              </View>

              {/* Claim CTA when Ready */}
              {isReady ? (
                <Pressable
                  onPress={() => {
                    void handleClaimExpedition();
                  }}
                  disabled={busyAction !== null}
                  style={[
                    styles.claimBtn,
                    busyAction !== null && styles.btnDisabled,
                  ]}
                >
                  {busyAction === 'CLAIM' ? (
                    <ActivityIndicator size="small" color="#2A1A09" />
                  ) : (
                    <Text style={styles.claimBtnText}>
                      Claim Expedition Ore ({activeDepthSpec.lootRolls} Rolls)
                    </Text>
                  )}
                </Pressable>
              ) : null}
            </View>
          ) : (
            /* IDLE VIEW: DEPTH SELECTOR + HIRE STEPPER + LAUNCH */
            <View style={styles.idleSection}>
              <Text style={styles.sectionTitle}>Choose Cave Depth</Text>

              <View style={styles.depthList}>
                {DEPTH_DISPLAY_SPECS.map((spec) => {
                  const isSelected = spec.depth === selectedDepth;

                  return (
                    <Pressable
                      key={spec.depth}
                      onPress={() => {
                        setSelectedDepth(spec.depth);
                        setErrorText(null);
                      }}
                      style={[
                        styles.depthCard,
                        isSelected && styles.depthCardSelected,
                      ]}
                    >
                      <View style={styles.depthCardTop}>
                        <Text style={styles.depthCardTitle}>{spec.title}</Text>
                        <View style={styles.depthBadgesRow}>
                          <Text style={styles.depthBadge}>{spec.badge}</Text>
                          <Text style={styles.depthWearBadge}>
                            -{spec.pickaxeWear} Pick
                          </Text>
                        </View>
                      </View>

                      <Text style={styles.depthDropSummary}>
                        {spec.lootRolls} rolls · {spec.dropSummary}
                      </Text>

                      <View style={styles.depthBottomRow}>
                        <View style={styles.supplyRow}>
                          {spec.supplies.map((req) => {
                            const owned = getPouchQty(pouchEntries, req.itemId);
                            const ok = owned >= req.qty;

                            return (
                              <View key={req.itemId} style={styles.supplyChip}>
                                <SmallItemIcon itemId={req.itemId} size={16} />
                                <Text
                                  style={[
                                    styles.supplyText,
                                    !ok && styles.supplyTextMissing,
                                  ]}
                                >
                                  {req.qty} {req.label} ({owned})
                                </Text>
                              </View>
                            );
                          })}
                        </View>

                        <View style={styles.previewIconsRow}>
                          {spec.previewDrops.map((iconId) => (
                            <SmallItemIcon
                              key={iconId}
                              itemId={iconId}
                              size={16}
                            />
                          ))}
                        </View>
                      </View>
                    </Pressable>
                  );
                })}
              </View>

              {/* Hire NPC Miners Stepper */}
              <View style={styles.hireStepperCard}>
                <View style={styles.hireStepperLeft}>
                  <MiningPropSprite propKey="minerHelmet" size={24} />
                  <View style={styles.flexOne}>
                    <Text style={styles.hireStepperTitle}>
                      Hire Town NPC Miners (-15% time each)
                    </Text>
                    <Text style={styles.hireStepperSub}>
                      Wages paid straight to NPC wallets ·{' '}
                      {selectedSpec.minerWageFc} FC / miner
                    </Text>
                  </View>
                </View>

                <View style={styles.stepperControls}>
                  <Pressable
                    onPress={() => {
                      setHireCount((prev) => Math.max(0, prev - 1));
                    }}
                    disabled={hireCount <= 0}
                    style={[
                      styles.stepperBtn,
                      hireCount <= 0 && styles.btnDisabled,
                    ]}
                  >
                    <Text style={styles.stepperBtnText}>−</Text>
                  </Pressable>

                  <Text style={styles.stepperValue}>{hireCount}</Text>

                  <Pressable
                    onPress={() => {
                      setHireCount((prev) => Math.min(3, prev + 1));
                    }}
                    disabled={hireCount >= 3}
                    style={[
                      styles.stepperBtn,
                      hireCount >= 3 && styles.btnDisabled,
                    ]}
                  >
                    <Text style={styles.stepperBtnText}>+</Text>
                  </Pressable>
                </View>
              </View>

              {/* Launch Summary + Primary Button */}
              <View style={styles.launchSummaryRow}>
                <Text style={styles.launchSummaryText}>
                  Est. Time: {formatCountdownMs(previewDurationMs)}
                </Text>
                <Text style={styles.launchSummaryText}>
                  Wages: {previewTotalWageFc} FC (You: {Math.floor(playerCoins)} FC)
                </Text>
              </View>

              <Pressable
                onPress={() => {
                  void handleStartExpedition();
                }}
                disabled={!canAffordStart || busyAction !== null}
                style={[
                  styles.launchBtn,
                  (!canAffordStart || busyAction !== null) && styles.btnDisabled,
                ]}
              >
                {busyAction === 'START' ? (
                  <ActivityIndicator size="small" color="#FFF9EC" />
                ) : (
                  <Text style={styles.launchBtnText}>
                    Enter Echo Cave · {selectedSpec.title}
                  </Text>
                )}
              </Pressable>

              {!canAffordStart ? (
                <Text style={styles.requirementHint}>
                  {pickaxeDurability < selectedSpec.pickaxeWear
                    ? `Repair your pickaxe first (needs ${selectedSpec.pickaxeWear} durability).`
                    : !hasEnoughSupplies
                      ? 'Craft or gather the required Fish Stew / Firewood supplies first.'
                      : `Need ${previewTotalWageFc} FC to pay hired NPC miner wages.`}
                </Text>
              ) : null}
            </View>
          )}
        </ScrollView>
      </View>
    </View>
  );
});

const styles = StyleSheet.create({
  clipBox: {
    overflow: 'hidden',
  },
  fillParent: {
    width: '100%',
    height: '100%',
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
    backgroundColor: 'rgba(10, 14, 24, 0.72)',
    justifyContent: 'center',
    alignItems: 'center',
    paddingHorizontal: 14,
    paddingVertical: 22,
    zIndex: 60,
  },
  card: {
    width: '100%',
    maxWidth: 440,
    maxHeight: '92%',
    backgroundColor: WOOD_THEME.sheetBg,
    borderRadius: 20,
    borderWidth: 3,
    borderColor: WOOD_THEME.sheetBorder,
    overflow: 'hidden',
  },
  headerRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    backgroundColor: WOOD_THEME.ctaWoodBg,
    paddingHorizontal: 14,
    paddingVertical: 11,
    borderBottomWidth: 2,
    borderBottomColor: WOOD_THEME.sheetBorder,
  },
  headerTitleGroup: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    flex: 1,
  },
  headerTitle: {
    fontSize: 16,
    fontWeight: '800',
    color: '#FFF8E8',
  },
  headerSubtitle: {
    fontSize: 11,
    fontWeight: '600',
    color: '#E7D4B5',
  },
  closeBtn: {
    width: 30,
    height: 30,
    borderRadius: 15,
    backgroundColor: 'rgba(0, 0, 0, 0.28)',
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
    height: 184,
    borderRadius: 14,
    overflow: 'hidden',
    borderWidth: 2,
    borderColor: WOOD_THEME.sheetBorder,
    backgroundColor: '#121926',
    position: 'relative',
  },
  stageBackdrop: {
    position: 'absolute',
    top: 0,
    right: 0,
    bottom: 0,
    left: 0,
  },
  stageDepthBadge: {
    position: 'absolute',
    top: 8,
    left: 8,
    backgroundColor: 'rgba(12, 18, 30, 0.78)',
    paddingHorizontal: 9,
    paddingVertical: 4,
    borderRadius: 8,
    borderWidth: 1,
    borderColor: 'rgba(192, 206, 245, 0.35)',
  },
  stageDepthBadgeText: {
    fontSize: 11,
    fontWeight: '800',
    color: '#EEF4FF',
  },
  stageCartAnchor: {
    position: 'absolute',
    right: 12,
    bottom: 28,
  },
  stageShimmerOverlay: {
    position: 'absolute',
    top: -10,
    left: 8,
  },
  stageHeroAnchor: {
    position: 'absolute',
    left: 16,
    bottom: 18,
  },
  stageSparkAnchor: {
    position: 'absolute',
    right: -12,
    top: 16,
  },
  stageDustAnchor: {
    position: 'absolute',
    right: -8,
    bottom: 6,
  },
  stageMinerAnchor: {
    position: 'absolute',
  },
  stageStatusPill: {
    position: 'absolute',
    left: 8,
    right: 8,
    bottom: 6,
    backgroundColor: 'rgba(10, 14, 22, 0.78)',
    borderRadius: 8,
    paddingHorizontal: 10,
    paddingVertical: 4,
  },
  stageStatusText: {
    fontSize: 11,
    fontWeight: '700',
    color: '#E9F1FF',
    textAlign: 'center',
  },
  durabilityCard: {
    backgroundColor: WOOD_THEME.sheetDeepBg,
    borderRadius: 12,
    padding: 10,
    borderWidth: 1.5,
    borderColor: WOOD_THEME.cardBorder,
    gap: 6,
  },
  durabilityHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 8,
  },
  durabilityLabelRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    flex: 1,
  },
  durabilityTitle: {
    fontSize: 12,
    fontWeight: '800',
    color: WOOD_THEME.inkPrimary,
  },
  durabilityFullTag: {
    fontSize: 11,
    fontWeight: '800',
    color: '#2E7D32',
  },
  repairBtn: {
    backgroundColor: '#3B6EA5',
    paddingHorizontal: 9,
    paddingVertical: 5,
    borderRadius: 8,
  },
  repairBtnText: {
    fontSize: 11,
    fontWeight: '800',
    color: '#FFFFFF',
  },
  progressTrack: {
    height: 8,
    borderRadius: 4,
    backgroundColor: 'rgba(58, 36, 18, 0.18)',
    overflow: 'hidden',
  },
  progressFill: {
    height: '100%',
    borderRadius: 4,
  },
  errorBanner: {
    backgroundColor: '#FDE8E6',
    borderWidth: 1,
    borderColor: '#D9483B',
    borderRadius: 10,
    paddingHorizontal: 10,
    paddingVertical: 7,
  },
  errorText: {
    fontSize: 12,
    fontWeight: '700',
    color: '#9C251B',
  },
  lootBanner: {
    backgroundColor: '#FFF5D6',
    borderWidth: 1.5,
    borderColor: '#D69A24',
    borderRadius: 12,
    padding: 10,
    gap: 8,
  },
  lootBannerHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  lootBannerTitle: {
    fontSize: 13,
    fontWeight: '800',
    color: '#5C3A06',
  },
  lootChipsRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 6,
  },
  lootChip: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    backgroundColor: '#FFFFFF',
    borderRadius: 8,
    paddingHorizontal: 7,
    paddingVertical: 4,
    borderWidth: 1,
    borderColor: '#E5C478',
  },
  lootChipText: {
    fontSize: 11,
    fontWeight: '700',
    color: WOOD_THEME.inkPrimary,
  },
  activeCard: {
    backgroundColor: WOOD_THEME.sheetDeepBg,
    borderRadius: 14,
    padding: 12,
    borderWidth: 1.5,
    borderColor: WOOD_THEME.cardBorder,
    gap: 10,
  },
  activeTopRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  activeTimeRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  activeTimeLabel: {
    fontSize: 11,
    fontWeight: '700',
    color: WOOD_THEME.inkMuted,
  },
  activeTimeValue: {
    fontSize: 17,
    fontWeight: '900',
    color: WOOD_THEME.inkPrimary,
  },
  activeRollsBadge: {
    fontSize: 11,
    fontWeight: '800',
    color: '#1E4A7A',
    backgroundColor: '#D8EAFF',
    paddingHorizontal: 8,
    paddingVertical: 4,
    borderRadius: 8,
  },
  crewSection: {
    gap: 7,
  },
  crewHeaderRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
  },
  crewTitle: {
    fontSize: 12,
    fontWeight: '800',
    color: WOOD_THEME.inkPrimary,
  },
  crewChipsRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 6,
  },
  crewChip: {
    backgroundColor: '#EAE0CC',
    borderRadius: 8,
    paddingHorizontal: 8,
    paddingVertical: 4,
    borderWidth: 1,
    borderColor: WOOD_THEME.cardBorder,
  },
  crewChipText: {
    fontSize: 11,
    fontWeight: '700',
    color: WOOD_THEME.inkPrimary,
  },
  crewEmptyText: {
    fontSize: 11,
    color: WOOD_THEME.inkMuted,
  },
  hireMoreBtn: {
    backgroundColor: '#2E6DA4',
    borderRadius: 10,
    paddingVertical: 10,
    alignItems: 'center',
  },
  hireMoreBtnText: {
    fontSize: 12,
    fontWeight: '800',
    color: '#FFF9EC',
  },
  claimBtn: {
    backgroundColor: '#E8A829',
    borderRadius: 12,
    paddingVertical: 12,
    alignItems: 'center',
    borderWidth: 1.5,
    borderColor: '#9C6808',
  },
  claimBtnText: {
    fontSize: 14,
    fontWeight: '900',
    color: '#2B1804',
  },
  idleSection: {
    gap: 9,
  },
  sectionTitle: {
    fontSize: 13,
    fontWeight: '800',
    color: WOOD_THEME.inkPrimary,
  },
  depthList: {
    gap: 8,
  },
  depthCard: {
    backgroundColor: WOOD_THEME.sheetDeepBg,
    borderRadius: 12,
    padding: 10,
    borderWidth: 1.5,
    borderColor: WOOD_THEME.cardBorder,
    gap: 5,
  },
  depthCardSelected: {
    borderColor: '#40A7FC',
    borderWidth: 2,
    backgroundColor: '#F3F8FF',
  },
  depthCardTop: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  depthCardTitle: {
    fontSize: 13,
    fontWeight: '800',
    color: WOOD_THEME.inkPrimary,
  },
  depthBadgesRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
  },
  depthBadge: {
    fontSize: 11,
    fontWeight: '800',
    color: '#1E4A7A',
    backgroundColor: '#D8EAFF',
    paddingHorizontal: 7,
    paddingVertical: 2,
    borderRadius: 6,
  },
  depthWearBadge: {
    fontSize: 11,
    fontWeight: '800',
    color: '#7A3E1E',
    backgroundColor: '#F5DFD3',
    paddingHorizontal: 7,
    paddingVertical: 2,
    borderRadius: 6,
  },
  depthDropSummary: {
    fontSize: 11,
    fontWeight: '600',
    color: WOOD_THEME.inkMuted,
  },
  depthBottomRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 6,
    marginTop: 2,
  },
  supplyRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 6,
    flex: 1,
  },
  supplyChip: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
  },
  supplyText: {
    fontSize: 11,
    fontWeight: '700',
    color: '#2A6A2E',
  },
  supplyTextMissing: {
    color: '#C0392B',
  },
  previewIconsRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 3,
  },
  hireStepperCard: {
    backgroundColor: WOOD_THEME.sheetDeepBg,
    borderRadius: 12,
    padding: 10,
    borderWidth: 1.5,
    borderColor: WOOD_THEME.cardBorder,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 8,
  },
  hireStepperLeft: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    flex: 1,
  },
  hireStepperTitle: {
    fontSize: 12,
    fontWeight: '800',
    color: WOOD_THEME.inkPrimary,
  },
  hireStepperSub: {
    fontSize: 10,
    fontWeight: '600',
    color: WOOD_THEME.inkMuted,
  },
  stepperControls: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  stepperBtn: {
    width: 28,
    height: 28,
    borderRadius: 8,
    backgroundColor: WOOD_THEME.ctaWoodBg,
    alignItems: 'center',
    justifyContent: 'center',
  },
  stepperBtnText: {
    color: '#FFF8E8',
    fontSize: 16,
    fontWeight: '900',
  },
  stepperValue: {
    fontSize: 15,
    fontWeight: '900',
    color: WOOD_THEME.inkPrimary,
    minWidth: 18,
    textAlign: 'center',
  },
  launchSummaryRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    paddingHorizontal: 2,
  },
  launchSummaryText: {
    fontSize: 11,
    fontWeight: '700',
    color: WOOD_THEME.inkMuted,
  },
  launchBtn: {
    backgroundColor: '#2B7CD3',
    borderRadius: 12,
    paddingVertical: 12,
    alignItems: 'center',
    borderWidth: 1.5,
    borderColor: '#1B4E87',
  },
  launchBtnText: {
    fontSize: 14,
    fontWeight: '900',
    color: '#FFFFFF',
  },
  requirementHint: {
    fontSize: 11,
    fontWeight: '700',
    color: '#9C251B',
    textAlign: 'center',
  },
  btnDisabled: {
    opacity: 0.45,
  },
});
