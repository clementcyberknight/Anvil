import {
  Canvas,
  Fill,
  Group,
  Picture,
  Skia,
  type SkImage,
  type SkPicture,
  useImage,
} from "@shopify/react-native-skia";
import { useEffect, useRef, useState } from "react";
import {
  Modal,
  Pressable,
  StyleSheet,
  Text,
  useWindowDimensions,
  View,
} from "react-native";
import { useFrameCallback, useSharedValue } from "react-native-reanimated";
import { scheduleOnRN } from "react-native-worklets";

import { WOOD_THEME } from "@/components/town/wood-theme";
import {
  computeRaidOutcomeSummary,
  createRaidBattleState,
  deployRaidUnit,
  RAID_ARENA_HEIGHT,
  RAID_ARENA_WIDTH,
  type RaidBattleState,
  type RaidOutcomeSummary,
  type RivalTownBlueprint,
  stepRaidBattleInPlace,
  type TacticalOrderKey,
  triggerTacticalOrder,
} from "@/game/raid-engine";
import { TOWN_ATLAS_FRAMES } from "@/game/town-atlas";
import {
  ARMY_UNIT_SPECS,
  type ArmyUnitKey,
  type OfficeHolder,
  type WarbandSlot,
} from "@/game/town-governance";
import {
  VILLAGER_CELL_SIZE,
  VILLAGER_FRAMES_PER_DIR,
} from "@/game/villager-atlas";
import {
  getActiveRaidStreamDispatcher,
  type ServerRaidOutcomePayload,
  type ServerRaidSnapshotPayload,
} from "@/lib/anvil-live-sync";

interface RaidHudSnapshot {
  readonly remainingSecInt: number;
  readonly destructionPct: number;
  readonly stars: 0 | 1 | 2 | 3;
  readonly seizedCoins: number;
  readonly finished: boolean;
  readonly outcome: RaidOutcomeSummary | null;
  readonly deployReserve: readonly WarbandSlot[];
  readonly ordersUsed: readonly TacticalOrderKey[];
}

function createHudSnapshot(b: RaidBattleState): RaidHudSnapshot {
  return {
    remainingSecInt: Math.ceil(b.remainingSec),
    destructionPct: b.destructionPct,
    stars: b.stars,
    seizedCoins: b.seizedCoins,
    finished: b.finished,
    outcome: b.finished ? computeRaidOutcomeSummary(b) : null,
    deployReserve: b.deployReserve,
    ordersUsed: b.ordersUsed,
  };
}

function createEmptyRaidPicture(): SkPicture {
  const recorder = Skia.PictureRecorder();

  recorder.beginRecording(
    Skia.XYWHRect(0, 0, RAID_ARENA_WIDTH, RAID_ARENA_HEIGHT),
  );

  return recorder.finishRecordingAsPicture();
}

const EMPTY_RAID_PICTURE = createEmptyRaidPicture();

// Reusable Skia paints for imperative raid frame recording (zero per-frame Paint allocations)
const RAID_PERIMETER_PAINT = Skia.Paint();

RAID_PERIMETER_PAINT.setColor(Skia.Color("rgba(64, 167, 252, 0.08)"));

const RAID_HP_BG_PAINT = Skia.Paint();

RAID_HP_BG_PAINT.setColor(Skia.Color("rgba(15, 23, 42, 0.75)"));

const RAID_HP_DEF_PAINT = Skia.Paint();

RAID_HP_DEF_PAINT.setColor(Skia.Color("#EF4444"));

const RAID_HP_BLD_PAINT = Skia.Paint();

RAID_HP_BLD_PAINT.setColor(Skia.Color("#22C55E"));

const RAID_HP_ATK_PAINT = Skia.Paint();

RAID_HP_ATK_PAINT.setColor(Skia.Color("#40A7FC"));

const RAID_HP_GUARD_PAINT = Skia.Paint();

RAID_HP_GUARD_PAINT.setColor(Skia.Color("#F97316"));

const RAID_MIST_PAINT = Skia.Paint();

RAID_MIST_PAINT.setColor(Skia.Color("rgba(147, 197, 253, 0.25)"));

const RAID_PROJ_PAINT = Skia.Paint();
const RAID_IMG_PAINT = Skia.Paint();

function recordRaidFramePicture(
  battle: RaidBattleState,
  townAtlas: SkImage | null,
  villagersAtlas: SkImage | null,
): SkPicture {
  const recorder = Skia.PictureRecorder();

  const canvas = recorder.beginRecording(
    Skia.XYWHRect(0, 0, RAID_ARENA_WIDTH, RAID_ARENA_HEIGHT),
  );

  canvas.drawRect(
    Skia.XYWHRect(24, 24, RAID_ARENA_WIDTH - 48, RAID_ARENA_HEIGHT - 48),
    RAID_PERIMETER_PAINT,
  );

  if (townAtlas !== null) {
    for (let i = 0; i < battle.buildings.length; i += 1) {
      const bld = battle.buildings[i];
      const key = bld.hp <= 0 ? "constructionScaffold" : bld.spriteKey;
      const frame = TOWN_ATLAS_FRAMES[key];
      const drawScale = bld.drawWidth / frame.width;
      const drawH = frame.height * drawScale;
      const dstX = bld.x - bld.drawWidth * frame.anchorX;
      const dstY = bld.y - drawH * frame.anchorY;

      canvas.drawImageRect(
        townAtlas,
        Skia.XYWHRect(frame.x, frame.y, frame.width, frame.height),
        Skia.XYWHRect(dstX, dstY, bld.drawWidth, drawH),
        RAID_IMG_PAINT,
      );

      if (bld.hp > 0) {
        const hpRatio = Math.max(0, bld.hp / bld.maxHp);

        canvas.drawRect(
          Skia.XYWHRect(bld.x - 42, dstY - 12, 84, 8),
          RAID_HP_BG_PAINT,
        );
        canvas.drawRect(
          Skia.XYWHRect(bld.x - 40, dstY - 10, 80 * hpRatio, 4),
          bld.isDefense ? RAID_HP_DEF_PAINT : RAID_HP_BLD_PAINT,
        );
      }
    }
  }

  if (villagersAtlas !== null) {
    const drawSize = 72;

    for (let i = 0; i < battle.units.length; i += 1) {
      const u = battle.units[i];

      const animFrame = u.isMoving
        ? Math.floor(u.walkPhase) % VILLAGER_FRAMES_PER_DIR
        : 0;

      const sx =
        (u.facingDir * VILLAGER_FRAMES_PER_DIR + animFrame) *
        VILLAGER_CELL_SIZE;

      const sy = u.roleRow * VILLAGER_CELL_SIZE;
      const dstX = u.x - drawSize * 0.5;
      const dstY = u.y - drawSize * 0.88;
      const hpRatio = Math.max(0, u.hp / u.maxHp);

      canvas.drawImageRect(
        villagersAtlas,
        Skia.XYWHRect(sx, sy, VILLAGER_CELL_SIZE, VILLAGER_CELL_SIZE),
        Skia.XYWHRect(dstX, dstY, drawSize, drawSize),
        RAID_IMG_PAINT,
      );
      canvas.drawRect(
        Skia.XYWHRect(u.x - 18, dstY - 6, 36, 5),
        RAID_HP_BG_PAINT,
      );
      canvas.drawRect(
        Skia.XYWHRect(u.x - 17, dstY - 5, 34 * hpRatio, 3),
        u.side === "ATTACKER" ? RAID_HP_ATK_PAINT : RAID_HP_GUARD_PAINT,
      );
    }
  }

  for (let i = 0; i < battle.projectiles.length; i += 1) {
    const p = battle.projectiles[i];
    const cx = p.fromX + (p.toX - p.fromX) * p.progress;
    const cy = p.fromY + (p.toY - p.fromY) * p.progress;

    RAID_PROJ_PAINT.setColor(Skia.Color(p.color));
    canvas.drawCircle(cx, cy, 8, RAID_PROJ_PAINT);
  }

  if (battle.mistRemainingSec > 0) {
    canvas.drawRect(
      Skia.XYWHRect(0, 0, RAID_ARENA_WIDTH, RAID_ARENA_HEIGHT),
      RAID_MIST_PAINT,
    );
  }

  return recorder.finishRecordingAsPicture();
}

interface RivalRaidScreenProps {
  readonly town: RivalTownBlueprint;
  readonly warband: readonly WarbandSlot[];
  readonly officeHolder: OfficeHolder;
  readonly onFinishRaid: (summary: RaidOutcomeSummary) => void;
  readonly onRetreat: () => void;
}

const TACTICAL_ORDERS: readonly {
  readonly key: TacticalOrderKey;
  readonly label: string;
}[] = [
  { key: "rallyHorn", label: "Rally Horn (+30% DPS)" },
  { key: "fishStewDrop", label: "Stew Drop (+38% HP)" },
  { key: "frostMistPotion", label: "Frost Veil (5s Cloak)" },
];

export function RivalRaidScreen({
  town,
  warband,
  officeHolder,
  onFinishRaid,
  onRetreat,
}: RivalRaidScreenProps) {
  const { width, height } = useWindowDimensions();

  const townAtlas = useImage(
    require("@/assets/game_asset/compiled/town-atlas.webp"),
  );

  const villagersAtlas = useImage(
    require("@/assets/villager-asset/compiled/villagers-atlas.webp"),
  );

  const [initialBattle] = useState<RaidBattleState>(() =>
    createRaidBattleState(town, warband, officeHolder),
  );

  const battleRef = useRef<RaidBattleState>(initialBattle);
  const townAtlasRef = useRef<SkImage | null>(null);
  const villagersAtlasRef = useRef<SkImage | null>(null);

  const [hud, setHud] = useState<RaidHudSnapshot>(() =>
    createHudSnapshot(initialBattle),
  );

  const [selectedUnit, setSelectedUnit] = useState<ArmyUnitKey>(() => {
    const firstAvailable = warband.find((s) => s.count > 0);

    return firstAvailable !== undefined
      ? firstAvailable.unitKey
      : "shieldguard";
  });

  const raidPicture = useSharedValue<SkPicture>(EMPTY_RAID_PICTURE);
  const lastHudSyncRef = useRef<RaidHudSnapshot>(hud);
  const isRunningShared = useSharedValue<boolean>(true);
  const frameAccumSecShared = useSharedValue<number>(0);
  const serverRaidIdRef = useRef<string | null>(null);
  const isServerDrivenRef = useRef<boolean>(false);

  // P0b: When connected & backend advertises `raid_server`, offload combat simulation to Bun
  useEffect(() => {
    const client = getActiveRaidStreamDispatcher();

    if (client === null || !client.isConnected() || !client.hasCapability('raid_server')) {
      return;
    }

    const raidId = `raid_${town.id}_${Date.now()}`;
    let receivedFirstSnapshot = false;
    let lastSnapshotAtMs = Date.now();
    let raidEnded = false;
    let pendingPicRaf: number | null = null;

    const buildingsById = new Map<string, RaidBattleState["buildings"][number]>();

    if (battleRef.current !== null) {
      for (let i = 0; i < battleRef.current.buildings.length; i += 1) {
        const bld = battleRef.current.buildings[i];

        buildingsById.set(bld.id, bld);
      }
    }

    serverRaidIdRef.current = raidId;
    isServerDrivenRef.current = true;
    isRunningShared.set(false);

    // 2.5s initial stall safeguard + 2.0s mid-raid disconnect watchdog so battle never freezes
    const stallFallbackTimer = setTimeout(() => {
      if (!receivedFirstSnapshot && !raidEnded && isServerDrivenRef.current) {
        isServerDrivenRef.current = false;
        isRunningShared.set(true);
      }
    }, 2500);

    const midRaidWatchdog = setInterval(() => {
      if (
        receivedFirstSnapshot &&
        !raidEnded &&
        isServerDrivenRef.current &&
        Date.now() - lastSnapshotAtMs > 2000
      ) {
        isServerDrivenRef.current = false;
        isRunningShared.set(true);
      }
    }, 1000);

    const scheduleCoalescedPictureRecord = (): void => {
      if (pendingPicRaf !== null) {
        return;
      }

      pendingPicRaf = requestAnimationFrame(() => {
        pendingPicRaf = null;

        const latest = battleRef.current;

        if (latest !== null) {
          raidPicture.set(
            recordRaidFramePicture(
              latest,
              townAtlasRef.current,
              villagersAtlasRef.current,
            ),
          );
        }
      });
    };

    const handleServerSnapshot = (snap: ServerRaidSnapshotPayload): void => {
      if (snap.raidId !== raidId || raidEnded) {
        return;
      }

      lastSnapshotAtMs = Date.now();

      if (!receivedFirstSnapshot) {
        receivedFirstSnapshot = true;
        clearTimeout(stallFallbackTimer);
      }

      // Restore server-authoritative control if the 2.5s local fallback had started
      if (!isServerDrivenRef.current) {
        isServerDrivenRef.current = true;
        isRunningShared.set(false);
      }

      const b = battleRef.current;

      if (b === null) {
        return;
      }

      b.remainingSec = snap.remainingSec;
      b.destructionPct = snap.destructionPct;
      b.stars = snap.stars;
      b.seizedCoins = snap.seizedCoins;
      b.seizedFish = snap.seizedFish;
      b.seizedFirewood = snap.seizedFirewood;
      b.rallyRemainingSec = snap.rallyRemainingSec;
      b.mistRemainingSec = snap.mistRemainingSec;
      b.finished = snap.finished;

      // Match server building state strictly by building ID (never array index)
      for (let i = 0; i < snap.buildings.length; i += 1) {
        const srvBld = snap.buildings[i];
        const localBld = buildingsById.get(srvBld.id);

        if (localBld !== undefined) {
          localBld.hp = srvBld.hp;
          localBld.cooldownSec = srvBld.cooldownSec;
        }
      }

      // SAFETY: Server-driven raids treat unit/projectile arrays as read-only between snapshots, avoiding per-message cloning.
      b.units = snap.units as RaidBattleState["units"];
      // SAFETY: Server-driven raids treat projectile arrays as read-only between snapshots, avoiding per-message cloning.
      b.projectiles = snap.projectiles as RaidBattleState["projectiles"];

      scheduleCoalescedPictureRecord();

      const prev = lastHudSyncRef.current;
      const nextSecInt = Math.ceil(snap.remainingSec);

      let reserveChanged =
        prev.deployReserve.length !== snap.deployReserve.length;

      if (!reserveChanged) {
        for (let i = 0; i < snap.deployReserve.length; i += 1) {
          if (
            prev.deployReserve[i].count !== snap.deployReserve[i].count ||
            prev.deployReserve[i].unitKey !== snap.deployReserve[i].unitKey
          ) {
            reserveChanged = true;
            break;
          }
        }
      }

      const ordersChanged =
        prev.ordersUsed.length !== snap.ordersUsed.length;

      if (
        !snap.finished &&
        !reserveChanged &&
        !ordersChanged &&
        prev.remainingSecInt === nextSecInt &&
        prev.destructionPct === snap.destructionPct &&
        prev.stars === snap.stars &&
        prev.seizedCoins === snap.seizedCoins &&
        prev.finished === snap.finished
      ) {
        return;
      }

      const nextHud: RaidHudSnapshot = {
        remainingSecInt: nextSecInt,
        destructionPct: snap.destructionPct,
        stars: snap.stars,
        seizedCoins: snap.seizedCoins,
        finished: snap.finished,
        outcome: snap.finished ? computeRaidOutcomeSummary(b) : null,
        deployReserve: snap.deployReserve,
        ordersUsed: snap.ordersUsed,
      };

      lastHudSyncRef.current = nextHud;
      setHud(nextHud);
    };

    const handleServerEnded = (
      endedId: string,
      srvOutcome: ServerRaidOutcomePayload
    ): void => {
      if (endedId !== raidId || raidEnded) {
        return;
      }

      raidEnded = true;
      clearTimeout(stallFallbackTimer);
      clearInterval(midRaidWatchdog);
      isRunningShared.set(false);

      if (pendingPicRaf !== null) {
        cancelAnimationFrame(pendingPicRaf);
        pendingPicRaf = null;
      }

      const prev = lastHudSyncRef.current;

      const finalHud: RaidHudSnapshot = {
        ...prev,
        finished: true,
        destructionPct: srvOutcome.destructionPct,
        stars: srvOutcome.stars,
        outcome: srvOutcome,
      };

      lastHudSyncRef.current = finalHud;
      setHud(finalHud);
    };

    client.setRaidListeners(handleServerSnapshot, handleServerEnded);
    client.sendRaidStart(raidId, town.id, warband, officeHolder);

    return () => {
      raidEnded = true;
      clearTimeout(stallFallbackTimer);
      clearInterval(midRaidWatchdog);

      if (pendingPicRaf !== null) {
        cancelAnimationFrame(pendingPicRaf);
        pendingPicRaf = null;
      }

      client.setRaidListeners(null, null);

      if (serverRaidIdRef.current !== null && !lastHudSyncRef.current.finished) {
        client.sendRaidRetreat(serverRaidIdRef.current);
      }

      serverRaidIdRef.current = null;
      isServerDrivenRef.current = false;
    };
  }, [town.id, warband, officeHolder, isRunningShared, raidPicture]);

  useEffect(() => {
    townAtlasRef.current = townAtlas;
    villagersAtlasRef.current = villagersAtlas;

    if (
      battleRef.current !== null &&
      (townAtlas !== null || villagersAtlas !== null)
    ) {
      raidPicture.set(
        recordRaidFramePicture(battleRef.current, townAtlas, villagersAtlas),
      );
    }
  }, [townAtlas, villagersAtlas, raidPicture]);

  const syncHudIfChanged = (b: RaidBattleState, force = false): void => {
    const prev = lastHudSyncRef.current;
    const nextSec = Math.ceil(b.remainingSec);

    if (
      !force &&
      prev.remainingSecInt === nextSec &&
      prev.destructionPct === b.destructionPct &&
      prev.stars === b.stars &&
      prev.seizedCoins === b.seizedCoins &&
      prev.finished === b.finished
    ) {
      return;
    }

    const snap = createHudSnapshot(b);

    lastHudSyncRef.current = snap;
    setHud(snap);
  };

  const stepAndDrawFrame = (dtSec: number): void => {
    const b = battleRef.current;

    if (b === null || b.finished) {
      isRunningShared.set(false);

      return;
    }

    const clampedDt = Math.min(0.08, Math.max(0.008, dtSec));

    stepRaidBattleInPlace(b, clampedDt);
    raidPicture.set(
      recordRaidFramePicture(
        b,
        townAtlasRef.current,
        villagersAtlasRef.current,
      ),
    );

    if (b.finished) {
      isRunningShared.set(false);
    }

    syncHudIfChanged(b, b.finished);
  };

  // Reanimated UI-thread frame callback throttled to 20 Hz (offline fallback only; online runs on Bun)
  useFrameCallback((frameInfo) => {
    if (!isRunningShared.get()) {
      return;
    }

    const dtSec =
      frameInfo.timeSincePreviousFrame !== null
        ? frameInfo.timeSincePreviousFrame / 1000
        : 0.016;

    const nextAccum = frameAccumSecShared.get() + dtSec;

    if (nextAccum < 0.05) {
      frameAccumSecShared.set(nextAccum);

      return;
    }

    frameAccumSecShared.set(0);
    scheduleOnRN(stepAndDrawFrame, nextAccum);
  });

  const arenaHeightPx = Math.max(360, height - 210);

  const scale = Math.min(
    width / RAID_ARENA_WIDTH,
    arenaHeightPx / RAID_ARENA_HEIGHT,
  );

  const offsetX = (width - RAID_ARENA_WIDTH * scale) * 0.5;
  const offsetY = (arenaHeightPx - RAID_ARENA_HEIGHT * scale) * 0.5;

  const { outcome } = hud;

  return (
    <Modal visible transparent={false} animationType="slide">
      <View style={styles.root}>
        {/* Top Raid HUD */}
        <View style={styles.topHud}>
          <View>
            <Text style={styles.townName}>{town.name}</Text>
            <Text style={styles.subText}>
              {hud.destructionPct}% Destroyed · {"★".repeat(hud.stars)}
              {"☆".repeat(3 - hud.stars)}
            </Text>
          </View>
          <View style={styles.timerBox}>
            <Text style={styles.timerText}>{hud.remainingSecInt}s</Text>
            <Text style={styles.lootText}>+{hud.seizedCoins} FC</Text>
          </View>
          <Pressable onPress={onRetreat} style={styles.retreatBtn}>
            <Text style={styles.retreatText}>Retreat</Text>
          </Pressable>
        </View>

        {/* Interactive Imperative Skia Picture Raid Arena (zero per-tick React tree rebuild) */}
        <Pressable
          style={[styles.arenaTouch, { height: arenaHeightPx }]}
          onPress={(ev) => {
            const b = battleRef.current;

            if (b === null || b.finished) {
              return;
            }

            const worldX = (ev.nativeEvent.locationX - offsetX) / scale;
            const worldY = (ev.nativeEvent.locationY - offsetY) / scale;

            if (isServerDrivenRef.current && serverRaidIdRef.current !== null) {
              getActiveRaidStreamDispatcher()?.sendRaidDeploy(
                serverRaidIdRef.current,
                selectedUnit,
                worldX,
                worldY,
              );

              return;
            }

            const next = deployRaidUnit(b, selectedUnit, worldX, worldY);

            battleRef.current = next;
            raidPicture.set(
              recordRaidFramePicture(
                next,
                townAtlasRef.current,
                villagersAtlasRef.current,
              ),
            );
            syncHudIfChanged(next, true);
          }}
        >
          <Canvas style={styles.canvas}>
            <Fill color="#DCEBFF" />
            <Group
              transform={[
                { translateX: offsetX },
                { translateY: offsetY },
                { scale },
              ]}
            >
              <Picture picture={raidPicture} />
            </Group>
          </Canvas>

          {!hud.finished && (
            <View style={styles.deployHint}>
              <Text style={styles.deployHintText}>
                Tap anywhere on the snow to deploy selected Yetis
              </Text>
            </View>
          )}
        </Pressable>

        {/* Bottom Warband Deployment Tray + Off-Map Tactical Orders */}
        <View style={styles.bottomTray}>
          <View style={styles.orderRow}>
            {TACTICAL_ORDERS.map((ord) => {
              const used = hud.ordersUsed.includes(ord.key);

              return (
                <Pressable
                  key={ord.key}
                  disabled={used || hud.finished}
                  onPress={() => {
                    const b = battleRef.current;

                    if (b === null || b.finished) {
                      return;
                    }

                    if (isServerDrivenRef.current && serverRaidIdRef.current !== null) {
                      getActiveRaidStreamDispatcher()?.sendRaidOrder(
                        serverRaidIdRef.current,
                        ord.key,
                      );

                      return;
                    }

                    const next = triggerTacticalOrder(b, ord.key);

                    battleRef.current = next;
                    raidPicture.set(
                      recordRaidFramePicture(
                        next,
                        townAtlasRef.current,
                        villagersAtlasRef.current,
                      ),
                    );
                    syncHudIfChanged(next, true);
                  }}
                  style={[styles.orderBtn, used && styles.orderUsed]}
                >
                  <Text style={styles.orderBtnText}>{ord.label}</Text>
                </Pressable>
              );
            })}
          </View>

          <View style={styles.unitTrayRow}>
            {ARMY_UNIT_SPECS.map((spec) => {
              const slot = hud.deployReserve.find(
                (s) => s.unitKey === spec.key,
              );

              const count = slot !== undefined ? slot.count : 0;
              const isSelected = selectedUnit === spec.key;

              return (
                <Pressable
                  key={spec.key}
                  disabled={count <= 0}
                  onPress={() => {
                    setSelectedUnit(spec.key);
                  }}
                  style={[
                    styles.unitChip,
                    isSelected && styles.unitChipActive,
                    count <= 0 && styles.unitChipEmpty,
                  ]}
                >
                  <Text style={styles.unitChipName} numberOfLines={1}>
                    {spec.name.split(" ")[0]}
                  </Text>
                  <Text style={styles.unitChipQty}>×{count}</Text>
                </Pressable>
              );
            })}
          </View>
        </View>

        {/* Raid Victory / Result Overlay */}
        {outcome !== null && (
          <View style={styles.resultOverlay}>
            <View style={styles.resultCard}>
              <Text style={styles.resultTitle}>
                {outcome.won ? "RAID VICTORY!" : "RAID REPELLED"}
              </Text>
              <Text style={styles.resultStars}>
                {"★".repeat(outcome.stars)}
                {"☆".repeat(3 - outcome.stars)} · {outcome.destructionPct}%
              </Text>
              <Text style={styles.resultLine}>
                Founder Spoils: +{outcome.playerCoinsEarned} FC
                {outcome.treasuryTributeCoins > 0
                  ? ` (+${outcome.treasuryTributeCoins} FC Treasury)`
                  : ""}
              </Text>
              <Text style={styles.resultLine}>
                Plundered: +{outcome.fishEarned} Lake Trout · +
                {outcome.firewoodEarned} Firewood
              </Text>
              <Text style={styles.resultLine}>
                Authority Rank: {outcome.authorityDelta >= 0 ? "+" : ""}
                {outcome.authorityDelta}
              </Text>
              <Pressable
                onPress={() => {
                  onFinishRaid(outcome);
                }}
                style={styles.claimBtn}
              >
                <Text style={styles.claimBtnText}>Return to Valley</Text>
              </Pressable>
            </View>
          </View>
        )}
      </View>
    </Modal>
  );
}

const styles = StyleSheet.create({
  root: {
    flex: 1,
    backgroundColor: WOOD_THEME.sheetBg,
  },
  topHud: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    paddingHorizontal: 14,
    paddingTop: 34,
    paddingBottom: 10,
    backgroundColor: WOOD_THEME.sheetBg,
    borderBottomWidth: 3,
    borderBottomColor: WOOD_THEME.sheetBorder,
  },
  townName: {
    color: WOOD_THEME.inkHeading,
    fontSize: 16,
    fontWeight: "800",
  },
  subText: {
    color: WOOD_THEME.inkSecondary,
    fontSize: 12,
    fontWeight: "700",
  },
  timerBox: {
    alignItems: "center",
    backgroundColor: WOOD_THEME.cardBg,
    borderWidth: 1,
    borderColor: WOOD_THEME.cardBorder,
    borderRadius: 12,
    paddingHorizontal: 12,
    paddingVertical: 4,
  },
  timerText: {
    color: WOOD_THEME.inkHeading,
    fontSize: 17,
    fontWeight: "900",
  },
  lootText: {
    color: WOOD_THEME.ctaGreenBg,
    fontSize: 11.5,
    fontWeight: "800",
  },
  retreatBtn: {
    backgroundColor: WOOD_THEME.ctaDangerSoftBg,
    borderWidth: 1.5,
    borderColor: WOOD_THEME.ctaDangerBg,
    borderRadius: 10,
    paddingHorizontal: 12,
    paddingVertical: 7,
  },
  retreatText: {
    color: WOOD_THEME.ctaDangerText,
    fontSize: 12,
    fontWeight: "800",
  },
  arenaTouch: {
    width: "100%",
  },
  canvas: {
    flex: 1,
  },
  deployHint: {
    position: "absolute",
    top: 10,
    alignSelf: "center",
    backgroundColor: WOOD_THEME.sheetBg,
    borderWidth: 2,
    borderColor: WOOD_THEME.sheetBorder,
    borderRadius: 999,
    paddingHorizontal: 14,
    paddingVertical: 5,
  },
  deployHintText: {
    color: WOOD_THEME.inkPrimary,
    fontSize: 11.5,
    fontWeight: "700",
  },
  bottomTray: {
    flex: 1,
    backgroundColor: WOOD_THEME.sheetBg,
    borderTopWidth: 3,
    borderTopColor: WOOD_THEME.sheetBorder,
    paddingHorizontal: 10,
    paddingVertical: 10,
    gap: 8,
    justifyContent: "center",
  },
  orderRow: {
    flexDirection: "row",
    gap: 6,
  },
  orderBtn: {
    flex: 1,
    backgroundColor: WOOD_THEME.ctaGoldBg,
    borderWidth: 1,
    borderColor: WOOD_THEME.ctaGoldBorder,
    borderRadius: 10,
    paddingVertical: 8,
    alignItems: "center",
  },
  orderUsed: {
    opacity: 0.35,
  },
  orderBtnText: {
    color: WOOD_THEME.inkPrimary,
    fontSize: 10.5,
    fontWeight: "800",
  },
  unitTrayRow: {
    flexDirection: "row",
    gap: 5,
  },
  unitChip: {
    flex: 1,
    backgroundColor: WOOD_THEME.cardBg,
    borderRadius: 10,
    borderWidth: 1.5,
    borderColor: WOOD_THEME.cardBorder,
    paddingVertical: 8,
    alignItems: "center",
  },
  unitChipActive: {
    borderColor: WOOD_THEME.sheetBorder,
    backgroundColor: WOOD_THEME.cardHighlightBg,
  },
  unitChipEmpty: {
    opacity: 0.38,
  },
  unitChipName: {
    color: WOOD_THEME.inkSecondary,
    fontSize: 9.5,
    fontWeight: "700",
  },
  unitChipQty: {
    color: WOOD_THEME.inkHeading,
    fontSize: 12,
    fontWeight: "900",
  },
  resultOverlay: {
    position: "absolute",
    top: 0,
    right: 0,
    bottom: 0,
    left: 0,
    backgroundColor: WOOD_THEME.backdrop,
    alignItems: "center",
    justifyContent: "center",
    padding: 20,
  },
  resultCard: {
    width: "100%",
    maxWidth: 360,
    backgroundColor: WOOD_THEME.sheetBg,
    borderRadius: 24,
    borderWidth: 3,
    borderColor: WOOD_THEME.sheetBorder,
    padding: 20,
    alignItems: "center",
    gap: 8,
  },
  resultTitle: {
    color: WOOD_THEME.inkHeading,
    fontSize: 22,
    fontWeight: "900",
  },
  resultStars: {
    color: WOOD_THEME.ctaGoldBg,
    fontSize: 22,
    fontWeight: "800",
  },
  resultLine: {
    color: WOOD_THEME.inkPrimary,
    fontSize: 13.5,
    fontWeight: "700",
  },
  claimBtn: {
    marginTop: 10,
    backgroundColor: WOOD_THEME.ctaGoldBg,
    borderWidth: 1,
    borderColor: WOOD_THEME.ctaGoldBorder,
    borderRadius: 12,
    paddingHorizontal: 26,
    paddingVertical: 12,
  },
  claimBtnText: {
    color: WOOD_THEME.inkPrimary,
    fontSize: 14,
    fontWeight: "900",
  },
});
