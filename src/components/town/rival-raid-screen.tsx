import {
  Canvas,
  Fill,
  Group,
  Picture,
  Skia,
  type SkImage,
  type SkPicture,
  useClock,
  useImage,
} from "@shopify/react-native-skia";
import * as Haptics from "expo-haptics";
import { Image } from "expo-image";
import { useEffect, useMemo, useRef, useState } from "react";
import {
  Modal,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  useWindowDimensions,
  View,
} from "react-native";
import {
  Gesture,
  GestureDetector,
  GestureHandlerRootView,
} from "react-native-gesture-handler";
import Animated, {
  cancelAnimation,
  FadeInDown,
  useAnimatedReaction,
  useAnimatedStyle,
  useDerivedValue,
  useFrameCallback,
  useReducedMotion,
  useSharedValue,
  withDecay,
  withDelay,
  withSequence,
  withSpring,
  withTiming,
} from "react-native-reanimated";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { scheduleOnRN } from "react-native-worklets";

import {
  ArmyUnitPortrait,
  AtlasIconSprite,
} from "@/components/town/atlas-sprite";
import { WOOD_THEME } from "@/components/town/wood-theme";
import {
  ARMY_ATTACK_FRAMES,
  ARMY_MOVE_FRAMES,
  getArmyActionAtlasAsset,
} from "@/game/army-action-atlas";
import {
  ARMY_TIER_FRAMES,
  getArmyTierAtlasAsset,
  resolveArmyUnitVisualTier,
} from "@/game/army-tier-atlas";
import type { GameIconKey } from "@/game/icon-atlas";
import {
  clampRaidCamera,
  computeInitialRaidCamera,
  formatRaidTimer,
  screenToRaidWorld,
} from "@/game/raid-camera";
import {
  computeRaidOutcomeSummary,
  createRaidBattleState,
  deployRaidUnit,
  RAID_ARENA_HEIGHT,
  RAID_ARENA_WIDTH,
  type RaidBattleState,
  type RaidOutcomeSummary,
  type RivalBuildingTarget,
  type RivalTownBlueprint,
  stepRaidBattleInPlace,
  type TacticalOrderKey,
  triggerTacticalOrder,
} from "@/game/raid-engine";
import {
  type AtlasSpriteFrame,
  TOWN_ATLAS_FRAMES,
  type TownSpriteKey,
} from "@/game/town-atlas";
import {
  ARMY_UNIT_SPECS,
  type ArmyUnitKey,
  type OfficeHolder,
  type WarbandSlot,
} from "@/game/town-governance";
import {
  VILLAGER_ATTACK_COL_START,
  VILLAGER_CELL_SIZE,
  VILLAGER_DEATH_COL_START,
  VILLAGER_FRAMES_PER_DIR,
  VILLAGER_ROLE_ROW,
  VILLAGER_SPECIAL_COL,
} from "@/game/villager-atlas";
import {
  getActiveRaidStreamDispatcher,
  type ServerRaidBlueprintBuilding,
  type ServerRaidOutcomePayload,
  type ServerRaidSnapshotPayload,
} from "@/lib/anvil-live-sync";

interface RaidHudSnapshot {
  readonly remainingSecInt: number;
  readonly destructionPct: number;
  readonly stars: 0 | 1 | 2 | 3;
  readonly seizedCoins: number;
  readonly rallySecInt: number;
  readonly mistSecInt: number;
  readonly finished: boolean;
  readonly outcome: RaidOutcomeSummary | null;
  readonly deployReserve: readonly WarbandSlot[];
  readonly ordersUsed: readonly TacticalOrderKey[];
}

function createHudSnapshot(
  b: RaidBattleState,
  isServerDriven: boolean,
): RaidHudSnapshot {
  return {
    remainingSecInt: Math.ceil(b.remainingSec),
    destructionPct: b.destructionPct,
    stars: b.stars,
    seizedCoins: b.seizedCoins,
    rallySecInt: Math.max(0, Math.ceil(b.rallyRemainingSec)),
    mistSecInt: Math.max(0, Math.ceil(b.mistRemainingSec)),
    finished: b.finished,
    outcome:
      b.finished && !isServerDriven ? computeRaidOutcomeSummary(b) : null,
    deployReserve: b.deployReserve,
    ordersUsed: b.ordersUsed,
  };
}

const SCOUT_RETURN_HOME_ICON_SOURCE = require("@/assets/resource-asset/compiled/icon-scout-return-home.webp");

const WINTER_SNOW_CANVAS_BG = "#EBF4FF";

const HUD_LAYERED_SHADOW =
  "0 2px 4px rgba(28, 16, 8, 0.14), 0 8px 18px rgba(28, 16, 8, 0.24)";

const CARD_LAYERED_SHADOW =
  "0 2px 4px rgba(28, 16, 8, 0.12), 0 6px 14px rgba(28, 16, 8, 0.22)";

const SHEET_LAYERED_SHADOW =
  "0 4px 10px rgba(28, 16, 8, 0.20), 0 16px 36px rgba(28, 16, 8, 0.38)";

const MAX_BUILDING_FX_SLOTS = 128;
const MAX_UNIT_TRACK_SLOTS = 128;
const DEATH_RING_CAPACITY = 64;
const DEATH_RING_MASK = DEATH_RING_CAPACITY - 1;
const BUILDING_COLLAPSE_DURATION_SEC = 0.65;
const UNIT_DEATH_DURATION_SEC = 0.55;

const UNIT_SHORT_LABELS: Readonly<Record<ArmyUnitKey, string>> = {
  shieldguard: "Shield",
  axeman: "Axeman",
  archer: "Archer",
  rogue: "Raider",
  ram: "Ram",
  mystic: "Mystic",
  apothecary: "Medic",
};

function resolveAliasedSpriteKey(normalized: string): TownSpriteKey | null {
  switch (normalized) {
    case "town_hall":
    case "townhall":
      return "townHall";
    case "guard_watchtower":
    case "guardwatchtower":
    case "watchtower":
      return "guardWatchtower";
    case "snowball_catapult":
    case "snowballcatapult":
    case "catapult":
      return "snowballCatapult";
    case "ice_trap":
    case "icetrap":
    case "trap":
      return "iceTrap";
    case "trade_post":
    case "tradepost":
    case "market_stall":
    case "marketstall":
      return "tradePost";
    case "police_station":
    case "policestation":
      return "policeStation";
    case "builder_shop":
    case "buildershop":
      return "builderShop";
    case "cheese_cellar":
    case "cheesecellar":
      return "cheeseCellar";
    case "fishing_pier":
    case "fishingpier":
      return "fishingPier";
    case "yak_barn":
    case "yakbarn":
      return "yakBarn";
    case "yeti_lodge":
    case "yetilodge":
      return "yetiLodge";
    case "grand_monument":
    case "grandmonument":
      return "grandMonument";
    case "outlaw_hideout":
    case "outlawhideout":
      return "outlawHideout";
    case "livestock_ranch":
    case "livestockranch":
    case "animal_farm":
    case "animalfarm":
      return "livestockRanch";
    case "garrison":
      return "barracks";
    default:
      return null;
  }
}

const UNIT_ROLE_ROW: Readonly<Record<ArmyUnitKey | "guard", number>> = {
  shieldguard: VILLAGER_ROLE_ROW.shieldguard,
  axeman: VILLAGER_ROLE_ROW.lumberjack,
  archer: VILLAGER_ROLE_ROW.archer,
  rogue: VILLAGER_ROLE_ROW.criminal,
  ram: VILLAGER_ROLE_ROW.ram,
  mystic: VILLAGER_ROLE_ROW.priest,
  apothecary: VILLAGER_ROLE_ROW.apothecary,
  guard: VILLAGER_ROLE_ROW.police,
};

function resolveUnitRoleRow(
  unitKey: ArmyUnitKey | "guard",
  fallbackRow: number,
): number {
  const mapped = UNIT_ROLE_ROW[unitKey];

  return mapped !== undefined ? mapped : fallbackRow;
}

function resolveTownSpriteKey(rawKey: string): TownSpriteKey {
  if (Object.prototype.hasOwnProperty.call(TOWN_ATLAS_FRAMES, rawKey)) {
    // SAFETY: Object.prototype.hasOwnProperty.call confirms rawKey is an own key of TOWN_ATLAS_FRAMES.
    return rawKey as TownSpriteKey;
  }

  const aliased = resolveAliasedSpriteKey(rawKey.trim().toLowerCase());

  if (aliased !== null) {
    return aliased;
  }

  return "cottage";
}

interface RaidFxScratch {
  lastFrameMs: number;
  animTimeSec: number;
  readonly buildingWasAlive: Uint8Array;
  readonly buildingCollapseSec: Float32Array;
  prevUnitCount: number;
  readonly prevUnitIds: string[];
  readonly prevUnitX: Float32Array;
  readonly prevUnitY: Float32Array;
  readonly prevUnitRoleRow: Int16Array;
  readonly prevUnitHp: Float32Array;
  readonly deathActive: Uint8Array;
  readonly deathX: Float32Array;
  readonly deathY: Float32Array;
  readonly deathRoleRow: Int16Array;
  readonly deathTimerSec: Float32Array;
  deathWriteIdx: number;
}

function createRaidFxScratch(): RaidFxScratch {
  const buildingWasAlive = new Uint8Array(MAX_BUILDING_FX_SLOTS);

  buildingWasAlive.fill(1);

  const prevUnitIds: string[] = [];

  for (let i = 0; i < MAX_UNIT_TRACK_SLOTS; i += 1) {
    prevUnitIds.push("");
  }

  return {
    lastFrameMs: 0,
    animTimeSec: 0,
    buildingWasAlive,
    buildingCollapseSec: new Float32Array(MAX_BUILDING_FX_SLOTS),
    prevUnitCount: 0,
    prevUnitIds,
    prevUnitX: new Float32Array(MAX_UNIT_TRACK_SLOTS),
    prevUnitY: new Float32Array(MAX_UNIT_TRACK_SLOTS),
    prevUnitRoleRow: new Int16Array(MAX_UNIT_TRACK_SLOTS),
    prevUnitHp: new Float32Array(MAX_UNIT_TRACK_SLOTS),
    deathActive: new Uint8Array(DEATH_RING_CAPACITY),
    deathX: new Float32Array(DEATH_RING_CAPACITY),
    deathY: new Float32Array(DEATH_RING_CAPACITY),
    deathRoleRow: new Int16Array(DEATH_RING_CAPACITY),
    deathTimerSec: new Float32Array(DEATH_RING_CAPACITY),
    deathWriteIdx: 0,
  };
}

function updateRaidFxScratch(fx: RaidFxScratch, battle: RaidBattleState): void {
  const nowMs = Date.now();

  const dtSec =
    fx.lastFrameMs > 0
      ? Math.min(0.15, Math.max(0.008, (nowMs - fx.lastFrameMs) / 1000))
      : 0.016;

  fx.lastFrameMs = nowMs;
  fx.animTimeSec += dtSec;

  const bldCount = Math.min(MAX_BUILDING_FX_SLOTS, battle.buildings.length);

  for (let i = 0; i < bldCount; i += 1) {
    const bld = battle.buildings[i];

    if (bld.hp <= 0) {
      if (fx.buildingWasAlive[i] === 1) {
        fx.buildingWasAlive[i] = 0;
        fx.buildingCollapseSec[i] = BUILDING_COLLAPSE_DURATION_SEC;
      } else if (fx.buildingCollapseSec[i] > 0) {
        fx.buildingCollapseSec[i] = Math.max(
          0,
          fx.buildingCollapseSec[i] - dtSec,
        );
      }
    } else {
      fx.buildingWasAlive[i] = 1;
      fx.buildingCollapseSec[i] = 0;
    }
  }

  for (let s = 0; s < DEATH_RING_CAPACITY; s += 1) {
    if (fx.deathActive[s] === 1) {
      const nextTimer = fx.deathTimerSec[s] - dtSec;

      if (nextTimer <= 0) {
        fx.deathActive[s] = 0;
        fx.deathTimerSec[s] = 0;
      } else {
        fx.deathTimerSec[s] = nextTimer;
      }
    }
  }

  const units = battle.units;

  if (battle.remainingSec > 0) {
    for (let p = 0; p < fx.prevUnitCount; p += 1) {
      if (fx.prevUnitHp[p] <= 0) {
        continue;
      }

      const prevId = fx.prevUnitIds[p];
      let stillAlive = false;

      for (let uIdx = 0; uIdx < units.length; uIdx += 1) {
        const cur = units[uIdx];

        if (cur.id === prevId) {
          stillAlive = cur.hp > 0;
          break;
        }
      }

      if (!stillAlive) {
        const slot = fx.deathWriteIdx;

        fx.deathActive[slot] = 1;
        fx.deathX[slot] = fx.prevUnitX[p];
        fx.deathY[slot] = fx.prevUnitY[p];
        fx.deathRoleRow[slot] = fx.prevUnitRoleRow[p];
        fx.deathTimerSec[slot] = UNIT_DEATH_DURATION_SEC;
        fx.deathWriteIdx = (slot + 1) & DEATH_RING_MASK;
      }
    }
  }

  const trackCount = Math.min(MAX_UNIT_TRACK_SLOTS, units.length);

  for (let i = 0; i < trackCount; i += 1) {
    const u = units[i];

    fx.prevUnitIds[i] = u.id;
    fx.prevUnitX[i] = u.x;
    fx.prevUnitY[i] = u.y;
    fx.prevUnitRoleRow[i] = resolveUnitRoleRow(u.unitKey, u.roleRow);
    fx.prevUnitHp[i] = u.hp;
  }

  fx.prevUnitCount = trackCount;
}

function createEmptyRaidPicture(): SkPicture {
  const recorder = Skia.PictureRecorder();

  recorder.beginRecording(
    Skia.XYWHRect(0, 0, RAID_ARENA_WIDTH, RAID_ARENA_HEIGHT),
  );

  return recorder.finishRecordingAsPicture();
}

const EMPTY_RAID_PICTURE = createEmptyRaidPicture();

// Preallocated reusable Skia rects & paints (zero per-frame Paint/Rect allocations)
const RAID_ARENA_RECT = Skia.XYWHRect(0, 0, RAID_ARENA_WIDTH, RAID_ARENA_HEIGHT);

const RAID_PERIMETER_RECT = Skia.XYWHRect(
  24,
  24,
  RAID_ARENA_WIDTH - 48,
  RAID_ARENA_HEIGHT - 48,
);

const RAID_SRC_RECT = Skia.XYWHRect(0, 0, 0, 0);
const RAID_DST_RECT = Skia.XYWHRect(0, 0, 0, 0);
const RAID_FX_SRC_RECT = Skia.XYWHRect(0, 0, 0, 0);
const RAID_FX_DST_RECT = Skia.XYWHRect(0, 0, 0, 0);
const RAID_HP_BG_RECT = Skia.XYWHRect(0, 0, 0, 0);
const RAID_HP_FG_RECT = Skia.XYWHRect(0, 0, 0, 0);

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

const RAID_IMG_PAINT = Skia.Paint();
const RAID_FX_PAINT = Skia.Paint();
const RAID_DEATH_PAINT = Skia.Paint();

const RAID_PERIMETER_STROKE_PAINT = Skia.Paint();

RAID_PERIMETER_STROKE_PAINT.setColor(Skia.Color("rgba(56, 132, 214, 0.28)"));

RAID_PERIMETER_STROKE_PAINT.setStyle(1);

RAID_PERIMETER_STROKE_PAINT.setStrokeWidth(3);

const RAID_STONE_SHADOW_PAINT = Skia.Paint();

RAID_STONE_SHADOW_PAINT.setColor(Skia.Color("rgba(15, 23, 42, 0.34)"));

const RAID_STONE_CORE_PAINT = Skia.Paint();

RAID_STONE_CORE_PAINT.setColor(Skia.Color("#64748B"));

const RAID_STONE_RIM_PAINT = Skia.Paint();

RAID_STONE_RIM_PAINT.setColor(Skia.Color("#E2E8F0"));

const RAID_STONE_TRAIL_PAINT = Skia.Paint();

RAID_STONE_TRAIL_PAINT.setColor(Skia.Color("rgba(226, 232, 240, 0.72)"));

const RAID_IMPACT_RING_PAINT = Skia.Paint();

RAID_IMPACT_RING_PAINT.setColor(Skia.Color("rgba(248, 250, 252, 0.9)"));

RAID_IMPACT_RING_PAINT.setStyle(1);

RAID_IMPACT_RING_PAINT.setStrokeWidth(4);

const RAID_OVAL_RECT = Skia.XYWHRect(0, 0, 0, 0);
const RAID_BLD_SORT_INDICES: number[] = [];
const RAID_UNIT_SORT_INDICES: number[] = [];

function isCatapultStoneProjectile(
  proj: RaidBattleState["projectiles"][number],
  projFrame: AtlasSpriteFrame,
): boolean {
  return (
    proj.color === "#CBD5E1" ||
    proj.color === "#E0F2FE" ||
    proj.color === "#FFFFFF" ||
    proj.color === "#F8FAFC" ||
    projFrame === TOWN_ATLAS_FRAMES.projSnowball
  );
}

function resolveProjectileFrame(
  proj: RaidBattleState["projectiles"][number],
  buildings: RaidBattleState["buildings"],
): AtlasSpriteFrame {
  const c = proj.color;

  if (c === "#34D399" || c === "#22C55E" || c === "#10B981") {
    return TOWN_ATLAS_FRAMES.projHealOrb;
  }

  if (c === "#CBD5E1" || c === "#E0F2FE" || c === "#FFFFFF" || c === "#F8FAFC") {
    return TOWN_ATLAS_FRAMES.projSnowball;
  }

  if (c === "#06B6D4" || c === "#22D3EE" || c === "#67E8F9" || c === "#38BDF8") {
    return TOWN_ATLAS_FRAMES.projIceShard;
  }

  if (c === "#F97316" || c === "#F59E0B") {
    let bestDistSq = 6400;
    let matchedKey: string | null = null;

    for (let i = 0; i < buildings.length; i += 1) {
      const bld = buildings[i];

      if (!bld.isDefense) {
        continue;
      }

      const dx = bld.x - proj.fromX;
      const dy = bld.y - 54 - proj.fromY;
      const dSq = dx * dx + dy * dy;

      if (dSq < bestDistSq) {
        bestDistSq = dSq;
        matchedKey = bld.spriteKey;
      }
    }

    if (matchedKey === "snowballCatapult") {
      return TOWN_ATLAS_FRAMES.projSnowball;
    }

    if (matchedKey === "iceTrap") {
      return TOWN_ATLAS_FRAMES.projIceShard;
    }
  }

  return TOWN_ATLAS_FRAMES.projArrow;
}

function recordRaidFramePicture(
  battle: RaidBattleState,
  townAtlas: SkImage | null,
  villagersAtlas: SkImage | null,
  armyTiersAtlas: SkImage | null,
  armyActionsAtlas: SkImage | null,
  fx: RaidFxScratch,
): SkPicture {
  updateRaidFxScratch(fx, battle);

  const recorder = Skia.PictureRecorder();
  const canvas = recorder.beginRecording(RAID_ARENA_RECT);

  canvas.drawRect(RAID_PERIMETER_RECT, RAID_PERIMETER_PAINT);
  canvas.drawRect(RAID_PERIMETER_RECT, RAID_PERIMETER_STROKE_PAINT);

  if (townAtlas !== null) {
    // Painter's-algorithm Y-sort so northern rooftops never Z-clip southern buildings
    RAID_BLD_SORT_INDICES.length = battle.buildings.length;

    for (let idx = 0; idx < battle.buildings.length; idx += 1) {
      RAID_BLD_SORT_INDICES[idx] = idx;
    }

    RAID_BLD_SORT_INDICES.sort((aIdx, bIdx) => {
      const ba = battle.buildings[aIdx];
      const bb = battle.buildings[bIdx];

      return ba.y - bb.y || ba.x - bb.x;
    });

    for (let orderIdx = 0; orderIdx < RAID_BLD_SORT_INDICES.length; orderIdx += 1) {
      const i = RAID_BLD_SORT_INDICES[orderIdx];
      const bld = battle.buildings[i];

      if (bld.hp <= 0) {
        const ruinsKey = bld.isTownHall
          ? "ruinsHall"
          : bld.isDefense
            ? "ruinsDefense"
            : "ruinsGeneric";

        const ruinsFrame = TOWN_ATLAS_FRAMES[ruinsKey];
        const ruinsScale = bld.drawWidth / ruinsFrame.width;
        const ruinsH = ruinsFrame.height * ruinsScale;
        const ruinsX = bld.x - bld.drawWidth * ruinsFrame.anchorX;
        const ruinsY = bld.y - ruinsH * ruinsFrame.anchorY;

        RAID_SRC_RECT.setXYWH(
          ruinsFrame.x,
          ruinsFrame.y,
          ruinsFrame.width,
          ruinsFrame.height,
        );
        RAID_DST_RECT.setXYWH(ruinsX, ruinsY, bld.drawWidth, ruinsH);
        canvas.drawImageRect(
          townAtlas,
          RAID_SRC_RECT,
          RAID_DST_RECT,
          RAID_IMG_PAINT,
        );

        if (i < MAX_BUILDING_FX_SLOTS && fx.buildingCollapseSec[i] > 0) {
          const dustTimer = fx.buildingCollapseSec[i];
          const dustProgress = 1 - dustTimer / BUILDING_COLLAPSE_DURATION_SEC;
          const dustFrame = TOWN_ATLAS_FRAMES.collapseDust;
          const dustW = bld.drawWidth * (0.92 + dustProgress * 0.42);
          const dustH = (dustFrame.height / dustFrame.width) * dustW;
          const dustX = bld.x - dustW * dustFrame.anchorX;
          const dustY = bld.y - dustH * 0.65 - dustProgress * 14;

          RAID_FX_PAINT.setAlphaf(Math.max(0.08, 1 - dustProgress));
          RAID_FX_SRC_RECT.setXYWH(
            dustFrame.x,
            dustFrame.y,
            dustFrame.width,
            dustFrame.height,
          );
          RAID_FX_DST_RECT.setXYWH(dustX, dustY, dustW, dustH);
          canvas.drawImageRect(
            townAtlas,
            RAID_FX_SRC_RECT,
            RAID_FX_DST_RECT,
            RAID_FX_PAINT,
          );
        }

        continue;
      }

      const frame = TOWN_ATLAS_FRAMES[bld.spriteKey];
      const drawScale = bld.drawWidth / frame.width;
      const drawH = frame.height * drawScale;
      const dstX = bld.x - bld.drawWidth * frame.anchorX;
      const dstY = bld.y - drawH * frame.anchorY;

      RAID_SRC_RECT.setXYWH(frame.x, frame.y, frame.width, frame.height);

      // Catapult launch recoil & sling kick right after firing a flying stone
      if (bld.spriteKey === "snowballCatapult" && bld.cooldownSec > 1.05) {
        const recoilT = Math.min(1, (bld.cooldownSec - 1.05) / 0.6);
        const kick = Math.sin(recoilT * Math.PI);
        const pivotX = bld.x;
        const pivotY = bld.y;

        canvas.save();
        canvas.translate(pivotX, pivotY);
        canvas.rotate(-7.5 * kick, 0, 0);
        canvas.scale(1 + 0.08 * kick, 1 - 0.1 * kick);
        RAID_DST_RECT.setXYWH(
          dstX - pivotX,
          dstY - pivotY,
          bld.drawWidth,
          drawH,
        );
        canvas.drawImageRect(
          townAtlas,
          RAID_SRC_RECT,
          RAID_DST_RECT,
          RAID_IMG_PAINT,
        );
        canvas.restore();
      } else {
        RAID_DST_RECT.setXYWH(dstX, dstY, bld.drawWidth, drawH);
        canvas.drawImageRect(
          townAtlas,
          RAID_SRC_RECT,
          RAID_DST_RECT,
          RAID_IMG_PAINT,
        );
      }

      const hpRatio = Math.max(0, bld.hp / Math.max(1, bld.maxHp));

      if (hpRatio < 0.66) {
        const isHeavyBurn = hpRatio < 0.33;

        const burnFrame = isHeavyBurn
          ? TOWN_ATLAS_FRAMES.burnHeavy
          : TOWN_ATLAS_FRAMES.burnLight;

        const flicker = Math.sin(fx.animTimeSec * 11 + i * 1.7);
        const bob = Math.cos(fx.animTimeSec * 8.5 + i * 2.3) * 3;

        const burnW =
          bld.drawWidth *
          (isHeavyBurn ? 0.62 : 0.44) *
          (0.92 + 0.1 * flicker);

        const burnH = (burnFrame.height / burnFrame.width) * burnW;
        const burnX = bld.x - burnW * burnFrame.anchorX + flicker * 3;
        const burnY = bld.y - drawH * 0.4 + bob - burnH * burnFrame.anchorY * 0.62;

        RAID_FX_PAINT.setAlphaf(isHeavyBurn ? 0.94 : 0.84);
        RAID_FX_SRC_RECT.setXYWH(
          burnFrame.x,
          burnFrame.y,
          burnFrame.width,
          burnFrame.height,
        );
        RAID_FX_DST_RECT.setXYWH(burnX, burnY, burnW, burnH);
        canvas.drawImageRect(
          townAtlas,
          RAID_FX_SRC_RECT,
          RAID_FX_DST_RECT,
          RAID_FX_PAINT,
        );
      }

      const muzzleThreshold =
        bld.spriteKey === "snowballCatapult" ? 1.15 : 0.45;

      if (bld.isDefense && bld.cooldownSec > muzzleThreshold) {
        const muzzleFrame =
          bld.spriteKey === "snowballCatapult"
            ? TOWN_ATLAS_FRAMES.muzzleCatapult
            : bld.spriteKey === "iceTrap"
              ? TOWN_ATLAS_FRAMES.muzzleIceTrap
              : TOWN_ATLAS_FRAMES.muzzleWatchtower;

        const muzzleAlpha = Math.min(
          1,
          (bld.cooldownSec - muzzleThreshold) / 0.45,
        );

        const muzzleW =
          bld.spriteKey === "snowballCatapult"
            ? 84
            : bld.spriteKey === "iceTrap"
              ? 76
              : 64;

        const muzzleH = (muzzleFrame.height / muzzleFrame.width) * muzzleW;

        const muzzleY =
          bld.spriteKey === "iceTrap"
            ? bld.y - drawH * 0.36
            : bld.y - drawH * 0.72;

        RAID_FX_PAINT.setAlphaf(muzzleAlpha);
        RAID_FX_SRC_RECT.setXYWH(
          muzzleFrame.x,
          muzzleFrame.y,
          muzzleFrame.width,
          muzzleFrame.height,
        );
        RAID_FX_DST_RECT.setXYWH(
          bld.x - muzzleW * muzzleFrame.anchorX,
          muzzleY - muzzleH * muzzleFrame.anchorY,
          muzzleW,
          muzzleH,
        );
        canvas.drawImageRect(
          townAtlas,
          RAID_FX_SRC_RECT,
          RAID_FX_DST_RECT,
          RAID_FX_PAINT,
        );
      }

      RAID_HP_BG_RECT.setXYWH(bld.x - 42, dstY - 12, 84, 8);
      RAID_HP_FG_RECT.setXYWH(bld.x - 40, dstY - 10, 80 * hpRatio, 4);
      canvas.drawRect(RAID_HP_BG_RECT, RAID_HP_BG_PAINT);
      canvas.drawRect(
        RAID_HP_FG_RECT,
        bld.isDefense ? RAID_HP_DEF_PAINT : RAID_HP_BLD_PAINT,
      );
    }
  }

  if (villagersAtlas !== null) {
    const drawSize = 72;

    // Render collapsing/dying units from bounded ring buffer before living units
    for (let s = 0; s < DEATH_RING_CAPACITY; s += 1) {
      if (fx.deathActive[s] !== 1) {
        continue;
      }

      const elapsed = UNIT_DEATH_DURATION_SEC - fx.deathTimerSec[s];
      const deathFrameOffset = elapsed < UNIT_DEATH_DURATION_SEC * 0.5 ? 0 : 1;
      const sx = (VILLAGER_DEATH_COL_START + deathFrameOffset) * VILLAGER_CELL_SIZE;
      const sy = fx.deathRoleRow[s] * VILLAGER_CELL_SIZE;
      const dstX = fx.deathX[s] - drawSize * 0.5;
      const dstY = fx.deathY[s] - drawSize * 0.88;

      const fade =
        elapsed > 0.35
          ? Math.max(0.12, (UNIT_DEATH_DURATION_SEC - elapsed) / 0.2)
          : 1;

      RAID_DEATH_PAINT.setAlphaf(fade);
      RAID_SRC_RECT.setXYWH(sx, sy, VILLAGER_CELL_SIZE, VILLAGER_CELL_SIZE);
      RAID_DST_RECT.setXYWH(dstX, dstY, drawSize, drawSize);
      canvas.drawImageRect(
        villagersAtlas,
        RAID_SRC_RECT,
        RAID_DST_RECT,
        RAID_DEATH_PAINT,
      );
    }

    RAID_UNIT_SORT_INDICES.length = battle.units.length;

    for (let uIdx = 0; uIdx < battle.units.length; uIdx += 1) {
      RAID_UNIT_SORT_INDICES[uIdx] = uIdx;
    }

    RAID_UNIT_SORT_INDICES.sort((aIdx, bIdx) => {
      const ua = battle.units[aIdx];
      const ub = battle.units[bIdx];

      return ua.y - ub.y || ua.x - ub.x;
    });

    for (let orderIdx = 0; orderIdx < RAID_UNIT_SORT_INDICES.length; orderIdx += 1) {
      const i = RAID_UNIT_SORT_INDICES[orderIdx];
      const u = battle.units[i];

      if (u.hp <= 0) {
        continue;
      }

      const safeDir = Math.max(0, Math.min(3, Math.floor(u.facingDir)));
      const roleRow = resolveUnitRoleRow(u.unitKey, u.roleRow);
      const isCaster = u.unitKey === "apothecary" || u.unitKey === "mystic";

      const unitTier =
        u.unitKey !== "guard"
          ? resolveArmyUnitVisualTier(u.upgradeLevel ?? 1)
          : 1;

      const hpRatio = Math.max(0, u.hp / Math.max(1, u.maxHp));
      const dstX = u.x - drawSize * 0.5;
      const dstY = u.y - drawSize * 0.88;

      if (u.unitKey !== "guard" && unitTier !== 1 && armyTiersAtlas !== null) {
        const attackFrame =
          u.attackPulse > 0 ? ARMY_ATTACK_FRAMES[u.unitKey]?.[unitTier] : undefined;

        const moveFrame =
          u.attackPulse <= 0 && u.isMoving && Math.floor(u.walkPhase * 2) % 2 === 1
            ? ARMY_MOVE_FRAMES[u.unitKey]?.[unitTier]
            : undefined;

        const actionFrame = attackFrame ?? moveFrame;

        const useActionAtlas =
          actionFrame !== undefined && armyActionsAtlas !== null;

        const srcFrame = useActionAtlas
          ? actionFrame
          : ARMY_TIER_FRAMES[u.unitKey][unitTier];

        const srcAtlas = useActionAtlas ? armyActionsAtlas : armyTiersAtlas;
        const facingLeft = safeDir === 3;
        const dirSign = facingLeft ? -1 : 1;

        const walkBounceY = u.isMoving
          ? -Math.abs(Math.sin(u.walkPhase * Math.PI)) * 5.5
          : 0;

        const walkTiltDeg = u.isMoving
          ? Math.sin(u.walkPhase * Math.PI * 2) * 4.5
          : 0;

        const attackLungeX =
          u.attackPulse > 0
            ? Math.sin(Math.min(1, u.attackPulse * 3) * Math.PI) * 8 * dirSign
            : 0;

        const attackScale = u.attackPulse > 0 ? 1.09 : 1;
        const evolvedSize = drawSize * attackScale;
        const pivotX = u.x + attackLungeX;
        const pivotY = u.y - evolvedSize * 0.38 + walkBounceY;

        RAID_SRC_RECT.setXYWH(
          srcFrame.x,
          srcFrame.y,
          srcFrame.width,
          srcFrame.height,
        );
        RAID_DST_RECT.setXYWH(
          -evolvedSize * 0.5,
          -evolvedSize * 0.5,
          evolvedSize,
          evolvedSize,
        );

        canvas.save();
        canvas.translate(pivotX, pivotY);

        if (walkTiltDeg !== 0) {
          canvas.rotate(walkTiltDeg, 0, 0);
        }

        if (facingLeft) {
          canvas.scale(-1, 1);
        }

        canvas.drawImageRect(
          srcAtlas,
          RAID_SRC_RECT,
          RAID_DST_RECT,
          RAID_IMG_PAINT,
        );
        canvas.restore();
      } else {
        const animCol =
          u.attackPulse > 0
            ? isCaster
              ? VILLAGER_SPECIAL_COL
              : VILLAGER_ATTACK_COL_START + safeDir
            : u.isMoving
              ? safeDir * VILLAGER_FRAMES_PER_DIR +
                (Math.floor(u.walkPhase) % VILLAGER_FRAMES_PER_DIR)
              : safeDir * VILLAGER_FRAMES_PER_DIR;

        const sx = animCol * VILLAGER_CELL_SIZE;
        const sy = roleRow * VILLAGER_CELL_SIZE;

        RAID_SRC_RECT.setXYWH(sx, sy, VILLAGER_CELL_SIZE, VILLAGER_CELL_SIZE);
        RAID_DST_RECT.setXYWH(dstX, dstY, drawSize, drawSize);
        canvas.drawImageRect(
          villagersAtlas,
          RAID_SRC_RECT,
          RAID_DST_RECT,
          RAID_IMG_PAINT,
        );
      }

      if (u.attackPulse > 0 && townAtlas !== null) {
        if (u.unitKey === "apothecary") {
          const healFrame = TOWN_ATLAS_FRAMES.healRing;
          const pulse = 0.85 + 0.25 * Math.sin(u.attackPulse * 14);
          const ringW = 66 * pulse;
          const ringH = (healFrame.height / healFrame.width) * ringW;

          RAID_FX_PAINT.setAlphaf(0.82);
          RAID_FX_SRC_RECT.setXYWH(
            healFrame.x,
            healFrame.y,
            healFrame.width,
            healFrame.height,
          );
          RAID_FX_DST_RECT.setXYWH(
            u.x - ringW * healFrame.anchorX,
            u.y - 18 - ringH * healFrame.anchorY,
            ringW,
            ringH,
          );
          canvas.drawImageRect(
            townAtlas,
            RAID_FX_SRC_RECT,
            RAID_FX_DST_RECT,
            RAID_FX_PAINT,
          );
        } else if (
          u.unitKey === "shieldguard" ||
          u.unitKey === "axeman" ||
          u.unitKey === "rogue" ||
          u.unitKey === "ram" ||
          u.unitKey === "guard"
        ) {
          const slashFrame = TOWN_ATLAS_FRAMES.slashArc;
          const slashW = 36;
          const slashH = (slashFrame.height / slashFrame.width) * slashW;

          const offX =
            safeDir === 1 ? 22 : safeDir === 3 ? -22 : 0;

          const offY =
            safeDir === 0 ? -4 : safeDir === 2 ? -46 : -24;

          const slashAngleDeg =
            safeDir === 0
              ? 90
              : safeDir === 2
                ? -90
                : safeDir === 3
                  ? 180
                  : 0;

          RAID_FX_PAINT.setAlphaf(0.88);
          canvas.save();
          canvas.translate(u.x + offX, u.y + offY);
          canvas.rotate(slashAngleDeg, 0, 0);
          RAID_FX_SRC_RECT.setXYWH(
            slashFrame.x,
            slashFrame.y,
            slashFrame.width,
            slashFrame.height,
          );
          RAID_FX_DST_RECT.setXYWH(
            -slashW * slashFrame.anchorX,
            -slashH * slashFrame.anchorY,
            slashW,
            slashH,
          );
          canvas.drawImageRect(
            townAtlas,
            RAID_FX_SRC_RECT,
            RAID_FX_DST_RECT,
            RAID_FX_PAINT,
          );
          canvas.restore();
        }
      }

      RAID_HP_BG_RECT.setXYWH(u.x - 18, dstY - 6, 36, 5);
      RAID_HP_FG_RECT.setXYWH(u.x - 17, dstY - 5, 34 * hpRatio, 3);
      canvas.drawRect(RAID_HP_BG_RECT, RAID_HP_BG_PAINT);
      canvas.drawRect(
        RAID_HP_FG_RECT,
        u.side === "ATTACKER" ? RAID_HP_ATK_PAINT : RAID_HP_GUARD_PAINT,
      );
    }
  }

  if (townAtlas !== null) {
    for (let i = 0; i < battle.projectiles.length; i += 1) {
      const p = battle.projectiles[i];
      const dx = p.toX - p.fromX;
      const dy = p.toY - p.fromY;
      const cx = p.fromX + dx * p.progress;
      const groundY = p.fromY + dy * p.progress;
      const projFrame = resolveProjectileFrame(p, battle.buildings);

      if (isCatapultStoneProjectile(p, projFrame)) {
        // Dramatic Clash-of-Clans parabolic flying boulder with ground shadow, stone trail & impact shockwave
        const dist = Math.sqrt(dx * dx + dy * dy);
        const apexHeight = Math.max(76, Math.min(185, dist * 0.44));
        const arcSin = Math.sin(p.progress * Math.PI);
        const arcLift = arcSin * apexHeight;
        const boulderY = groundY - arcLift;

        // 1. Ground shadow on the snow
        const shadowScale = 1 - arcSin * 0.44;
        const shadowW = 34 * shadowScale;
        const shadowH = 14 * shadowScale;

        RAID_STONE_SHADOW_PAINT.setAlphaf(0.38 * shadowScale);
        RAID_OVAL_RECT.setXYWH(
          cx - shadowW * 0.5,
          groundY + 6 - shadowH * 0.5,
          shadowW,
          shadowH,
        );
        canvas.drawOval(RAID_OVAL_RECT, RAID_STONE_SHADOW_PAINT);

        // 2. Trailing frost-stone puffs behind the flying boulder
        for (let t = 1; t <= 3; t += 1) {
          const tp = p.progress - t * 0.055;

          if (tp <= 0.02) continue;

          const tx = p.fromX + dx * tp;

          const ty =
            p.fromY + dy * tp - Math.sin(tp * Math.PI) * apexHeight;

          const puffR = Math.max(3, 9 - t * 2);

          RAID_STONE_TRAIL_PAINT.setAlphaf(0.55 - t * 0.14);
          canvas.drawCircle(tx, ty, puffR, RAID_STONE_TRAIL_PAINT);
        }

        // 3. Spinning 3D rocky frost-boulder scaled up at arc apex
        const boulderScale = 1 + arcSin * 0.48;
        const boulderSize = 36 * boulderScale;
        const spinDeg = p.progress * 540;

        canvas.save();
        canvas.translate(cx, boulderY);
        canvas.rotate(spinDeg, 0, 0);
        // Craggy stone core + frost highlight rim behind the snowball sprite
        canvas.drawCircle(0, 0, boulderSize * 0.38, RAID_STONE_CORE_PAINT);
        canvas.drawCircle(
          -boulderSize * 0.08,
          -boulderSize * 0.08,
          boulderSize * 0.24,
          RAID_STONE_RIM_PAINT,
        );
        RAID_FX_SRC_RECT.setXYWH(
          projFrame.x,
          projFrame.y,
          projFrame.width,
          projFrame.height,
        );
        RAID_FX_DST_RECT.setXYWH(
          -boulderSize * projFrame.anchorX,
          -boulderSize * projFrame.anchorY,
          boulderSize,
          boulderSize,
        );
        canvas.drawImageRect(
          townAtlas,
          RAID_FX_SRC_RECT,
          RAID_FX_DST_RECT,
          RAID_IMG_PAINT,
        );
        canvas.restore();

        // 4. Impact shockwave ring & stone/ice debris on landing
        if (p.progress >= 0.82) {
          const impactT = Math.min(1, (p.progress - 0.82) / 0.18);
          const ringR = 16 + impactT * 52;

          RAID_IMPACT_RING_PAINT.setAlphaf(Math.max(0.1, 1 - impactT));
          canvas.drawCircle(p.toX, p.toY, ringR, RAID_IMPACT_RING_PAINT);

          for (let k = 0; k < 5; k += 1) {
            const ang = (k / 5) * Math.PI * 2 + 0.4;
            const sx = p.toX + Math.cos(ang) * (12 + impactT * 36);
            const sy = p.toY + Math.sin(ang) * (8 + impactT * 24) - (1 - impactT) * 14;

            canvas.drawCircle(sx, sy, 4.2 * (1 - impactT * 0.45), RAID_STONE_CORE_PAINT);
          }
        }

        continue;
      }

      const angleDeg = (Math.atan2(dy, dx) * 180) / Math.PI;

      const drawW =
        projFrame === TOWN_ATLAS_FRAMES.projArrow
          ? 42
          : projFrame === TOWN_ATLAS_FRAMES.projIceShard
            ? 42
            : 28;

      const drawH = (projFrame.height / projFrame.width) * drawW;

      canvas.save();
      canvas.translate(cx, groundY);
      canvas.rotate(angleDeg, 0, 0);
      RAID_FX_SRC_RECT.setXYWH(
        projFrame.x,
        projFrame.y,
        projFrame.width,
        projFrame.height,
      );
      RAID_FX_DST_RECT.setXYWH(
        -drawW * projFrame.anchorX,
        -drawH * projFrame.anchorY,
        drawW,
        drawH,
      );
      canvas.drawImageRect(
        townAtlas,
        RAID_FX_SRC_RECT,
        RAID_FX_DST_RECT,
        RAID_IMG_PAINT,
      );
      canvas.restore();
    }
  }

  if (battle.mistRemainingSec > 0) {
    canvas.drawRect(RAID_ARENA_RECT, RAID_MIST_PAINT);
  }

  return recorder.finishRecordingAsPicture();
}

interface RivalRaidScreenProps {
  readonly town: RivalTownBlueprint;
  readonly warband: readonly WarbandSlot[];
  readonly officeHolder: OfficeHolder;
  readonly armyUpgrades?: Readonly<Partial<Record<ArmyUnitKey, number>>>;
  readonly onFinishRaid: (summary: RaidOutcomeSummary) => void;
  readonly onRetreat: () => void;
}

const TACTICAL_ORDERS: readonly {
  readonly key: TacticalOrderKey;
  readonly iconKey: GameIconKey;
  readonly label: string;
  readonly badge: string;
}[] = [
  { key: "rallyHorn", iconKey: "rallyHorn", label: "Rally", badge: "+30%" },
  { key: "fishStewDrop", iconKey: "fishStew", label: "Heal", badge: "+38%" },
  { key: "frostMistPotion", iconKey: "frostMistPotion", label: "Cloak", badge: "5s" },
];

function AnimatedRaidStar({
  earned,
  size,
  delayMs,
}: {
  readonly earned: boolean;
  readonly size: number;
  readonly delayMs: number;
}) {
  const reducedMotion = useReducedMotion();
  const starScale = useSharedValue<number>(earned ? 1 : 0.88);
  const starRotate = useSharedValue<number>(0);
  const glowOpacity = useSharedValue<number>(0);

  useEffect(() => {
    if (!earned) {
      starScale.set(0.88);
      starRotate.set(0);
      glowOpacity.set(0);

      return;
    }

    if (reducedMotion) {
      starScale.set(withTiming(1, { duration: 160 }));
      glowOpacity.set(0);

      return;
    }

    starScale.set(
      withDelay(
        delayMs,
        withSequence(
          withSpring(1.36, { duration: 240, dampingRatio: 0.55 }),
          withSpring(1, { duration: 360, dampingRatio: 0.72 }),
        ),
      ),
    );
    starRotate.set(
      withDelay(
        delayMs,
        withSequence(
          withTiming(-14, { duration: 110 }),
          withSpring(0, { duration: 380, dampingRatio: 0.65 }),
        ),
      ),
    );
    glowOpacity.set(
      withDelay(
        delayMs,
        withSequence(
          withTiming(0.85, { duration: 140 }),
          withTiming(0, { duration: 480 }),
        ),
      ),
    );
  }, [earned, delayMs, reducedMotion, starScale, starRotate, glowOpacity]);

  const starStyle = useAnimatedStyle(() => ({
    transform: [
      { scale: starScale.get() },
      { rotate: `${starRotate.get()}deg` },
    ],
  }));

  const glowStyle = useAnimatedStyle(() => ({
    opacity: glowOpacity.get(),
    transform: [{ scale: 1 + glowOpacity.get() * 0.55 }],
  }));

  return (
    <View style={[styles.starSlot, { width: size + 4, height: size + 4 }]}>
      <Animated.View
        pointerEvents="none"
        style={[
          styles.starGlowRing,
          {
            width: size + 6,
            height: size + 6,
            borderRadius: (size + 6) * 0.5,
          },
          glowStyle,
        ]}
      />
      <Animated.Text
        style={[
          styles.starGlyph,
          { fontSize: size, lineHeight: size + 3 },
          earned ? styles.starEarned : styles.starUnearned,
          starStyle,
        ]}
      >
        {earned ? "★" : "☆"}
      </Animated.Text>
    </View>
  );
}

function AnimatedRaidStars({
  stars,
  size = 18,
  staggerMs = 0,
}: {
  readonly stars: 0 | 1 | 2 | 3;
  readonly size?: number;
  readonly staggerMs?: number;
}) {
  return (
    <View style={styles.starsRow}>
      <AnimatedRaidStar earned={stars >= 1} size={size} delayMs={0} />
      <AnimatedRaidStar earned={stars >= 2} size={size} delayMs={staggerMs} />
      <AnimatedRaidStar
        earned={stars >= 3}
        size={size}
        delayMs={staggerMs * 2}
      />
    </View>
  );
}

export function RivalRaidScreen({
  town,
  warband,
  officeHolder,
  armyUpgrades,
  onFinishRaid,
  onRetreat,
}: RivalRaidScreenProps) {
  const { width, height } = useWindowDimensions();
  const insets = useSafeAreaInsets();

  const townAtlas = useImage(
    require("@/assets/game_asset/compiled/town-atlas.webp"),
  );

  const villagersAtlas = useImage(
    require("@/assets/villager-asset/compiled/villagers-atlas.webp"),
  );

  const armyTiersAtlas = useImage(getArmyTierAtlasAsset());
  const armyActionsAtlas = useImage(getArmyActionAtlasAsset());

  const [initialBattle] = useState<RaidBattleState>(() =>
    createRaidBattleState(town, warband, officeHolder, armyUpgrades),
  );

  const battleRef = useRef<RaidBattleState>(initialBattle);
  const fxScratchRef = useRef<RaidFxScratch | null>(null);
  const townAtlasRef = useRef<SkImage | null>(null);
  const villagersAtlasRef = useRef<SkImage | null>(null);
  const armyTiersAtlasRef = useRef<SkImage | null>(null);
  const armyActionsAtlasRef = useRef<SkImage | null>(null);

  const [hud, setHud] = useState<RaidHudSnapshot>(() =>
    createHudSnapshot(initialBattle, false),
  );

  const [hasDeployedOnce, setHasDeployedOnce] = useState<boolean>(false);

  const [selectedUnit, setSelectedUnit] = useState<ArmyUnitKey>(() => {
    const firstAvailable = warband.find((s) => s.count > 0);

    return firstAvailable !== undefined
      ? firstAvailable.unitKey
      : "shieldguard";
  });

  const initialCamera = computeInitialRaidCamera(width, height);
  const camScale = useSharedValue<number>(initialCamera.initialScale);
  const camX = useSharedValue<number>(initialCamera.initialX);
  const camY = useSharedValue<number>(initialCamera.initialY);
  const isPinchingShared = useSharedValue<number>(0);
  const prevPinchScale = useSharedValue<number>(1);
  const prevFocalX = useSharedValue<number>(0);
  const prevFocalY = useSharedValue<number>(0);
  const tapCooldownUntilMs = useSharedValue<number>(0);
  const minScaleShared = useSharedValue<number>(initialCamera.minScale);
  const maxScaleShared = useSharedValue<number>(initialCamera.maxScale);
  const viewportWShared = useSharedValue<number>(width);
  const viewportHShared = useSharedValue<number>(height);

  useEffect(() => {
    const bounds = computeInitialRaidCamera(width, height);

    minScaleShared.set(bounds.minScale);
    maxScaleShared.set(bounds.maxScale);
    viewportWShared.set(width);
    viewportHShared.set(height);
    camScale.set(bounds.initialScale);
    camX.set(bounds.initialX);
    camY.set(bounds.initialY);
  }, [
    width,
    height,
    camScale,
    camX,
    camY,
    minScaleShared,
    maxScaleShared,
    viewportWShared,
    viewportHShared,
  ]);

  const prevStarsRef = useRef<number>(0);

  useEffect(() => {
    if (hud.stars > prevStarsRef.current) {
      prevStarsRef.current = hud.stars;
      void Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);
    }
  }, [hud.stars]);

  const pendingTapX = useSharedValue<number>(0);
  const pendingTapY = useSharedValue<number>(0);
  const pendingTapSeq = useSharedValue<number>(0);

  const raidPicture = useSharedValue<SkPicture>(EMPTY_RAID_PICTURE);
  const lastHudSyncRef = useRef<RaidHudSnapshot>(hud);
  const isRunningShared = useSharedValue<boolean>(true);
  const frameAccumSecShared = useSharedValue<number>(0);
  const serverRaidIdRef = useRef<string | null>(null);
  const isServerDrivenRef = useRef<boolean>(false);

  const getFxScratch = (): RaidFxScratch => {
    if (fxScratchRef.current === null) {
      fxScratchRef.current = createRaidFxScratch();
    }

    return fxScratchRef.current;
  };

  // P0b: When connected & backend advertises `raid_server`, offload combat simulation to Bun
  useEffect(() => {
    const client = getActiveRaidStreamDispatcher();

    if (client === null || !client.isConnected() || !client.hasCapability('raid_server')) {
      return;
    }

    let activeRaidId = `raid_${town.id}_${Date.now()}`;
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

    serverRaidIdRef.current = activeRaidId;
    isServerDrivenRef.current = true;
    isRunningShared.set(false);

    // 2.5s initial stall safeguard + 2.0s mid-raid disconnect watchdog so battle never freezes
    const stallFallbackTimer = setTimeout(() => {
      if (
        !receivedFirstSnapshot &&
        !raidEnded &&
        !lastHudSyncRef.current.finished &&
        isServerDrivenRef.current
      ) {
        isServerDrivenRef.current = false;
        isRunningShared.set(true);
      }
    }, 2500);

    const midRaidWatchdog = setInterval(() => {
      if (
        receivedFirstSnapshot &&
        !raidEnded &&
        !lastHudSyncRef.current.finished &&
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
              armyTiersAtlasRef.current,
              armyActionsAtlasRef.current,
              getFxScratch(),
            ),
          );
        }
      });
    };

    const handleServerSnapshot = (snap: ServerRaidSnapshotPayload): void => {
      if (snap.raidId !== activeRaidId || raidEnded) {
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
      const nextRallyInt = Math.max(0, Math.ceil(snap.rallyRemainingSec));
      const nextMistInt = Math.max(0, Math.ceil(snap.mistRemainingSec));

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
        prev.rallySecInt === nextRallyInt &&
        prev.mistSecInt === nextMistInt &&
        prev.finished === snap.finished
      ) {
        return;
      }

      // Keep outcome null on server raids until RAID_ENDED delivers authoritative settlement
      const nextHud: RaidHudSnapshot = {
        remainingSecInt: nextSecInt,
        destructionPct: snap.destructionPct,
        stars: snap.stars,
        seizedCoins: snap.seizedCoins,
        rallySecInt: nextRallyInt,
        mistSecInt: nextMistInt,
        finished: snap.finished,
        outcome: null,
        deployReserve: snap.deployReserve,
        ordersUsed: snap.ordersUsed,
      };

      lastHudSyncRef.current = nextHud;
      setHud(nextHud);
    };

    const handleServerStarted = (
      serverRaidId: string,
      serverBuildings?: readonly ServerRaidBlueprintBuilding[],
    ): void => {
      if (raidEnded || serverRaidId.length === 0) {
        return;
      }

      activeRaidId = serverRaidId;
      serverRaidIdRef.current = serverRaidId;
      client.adoptServerRaidId(serverRaidId);

      const b = battleRef.current;

      if (
        b !== null &&
        serverBuildings !== undefined &&
        serverBuildings.length > 0
      ) {
        const mappedBuildings: RivalBuildingTarget[] = [];

        for (let i = 0; i < serverBuildings.length; i += 1) {
          const sb = serverBuildings[i];
          const safeMaxHp = Math.max(1, Math.round(sb.maxHp));

          mappedBuildings.push({
            id: sb.id,
            spriteKey: resolveTownSpriteKey(sb.spriteKey),
            label: sb.spriteKey,
            x: sb.x,
            y: sb.y,
            drawWidth: sb.drawWidth,
            maxHp: safeMaxHp,
            hp: safeMaxHp,
            isDefense: sb.isDefense,
            isLootBuilding: !sb.isDefense,
            isTownHall: sb.isTownHall,
            attackRange: sb.isDefense ? 240 : 0,
            attackDps: sb.isDefense ? 24 : 0,
            lootCoins: 0,
            lootFish: 0,
            lootFirewood: 0,
            cooldownSec: 0,
          });
        }

        b.buildings = mappedBuildings;
        buildingsById.clear();

        for (let i = 0; i < mappedBuildings.length; i += 1) {
          buildingsById.set(mappedBuildings[i].id, mappedBuildings[i]);
        }

        const fx = getFxScratch();

        for (let i = 0; i < MAX_BUILDING_FX_SLOTS; i += 1) {
          fx.buildingWasAlive[i] = 1;
          fx.buildingCollapseSec[i] = 0;
        }

        raidPicture.set(
          recordRaidFramePicture(
            b,
            townAtlasRef.current,
            villagersAtlasRef.current,
            armyTiersAtlasRef.current,
            armyActionsAtlasRef.current,
            fx,
          ),
        );
      }
    };

    const handleServerEnded = (
      endedId: string,
      srvOutcome: ServerRaidOutcomePayload,
    ): void => {
      if (endedId !== activeRaidId || raidEnded) {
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

    client.setRaidListeners(
      handleServerSnapshot,
      handleServerEnded,
      handleServerStarted,
    );
    client.sendRaidStart(activeRaidId, town.id, warband, officeHolder);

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
    armyTiersAtlasRef.current = armyTiersAtlas;
    armyActionsAtlasRef.current = armyActionsAtlas;

    if (
      battleRef.current !== null &&
      (townAtlas !== null || villagersAtlas !== null)
    ) {
      raidPicture.set(
        recordRaidFramePicture(
          battleRef.current,
          townAtlas,
          villagersAtlas,
          armyTiersAtlas,
          armyActionsAtlas,
          getFxScratch(),
        ),
      );
    }
  }, [townAtlas, villagersAtlas, armyTiersAtlas, armyActionsAtlas, raidPicture]);

  const syncHudIfChanged = (b: RaidBattleState, force = false): void => {
    const prev = lastHudSyncRef.current;
    const nextSec = Math.ceil(b.remainingSec);
    const nextRally = Math.max(0, Math.ceil(b.rallyRemainingSec));
    const nextMist = Math.max(0, Math.ceil(b.mistRemainingSec));

    if (
      !force &&
      prev.remainingSecInt === nextSec &&
      prev.destructionPct === b.destructionPct &&
      prev.stars === b.stars &&
      prev.seizedCoins === b.seizedCoins &&
      prev.rallySecInt === nextRally &&
      prev.mistSecInt === nextMist &&
      prev.finished === b.finished
    ) {
      return;
    }

    const snap = createHudSnapshot(b, isServerDrivenRef.current);

    lastHudSyncRef.current = snap;
    setHud(snap);
  };

  const stepAndDrawFrame = (dtSec: number): void => {
    const b = battleRef.current;

    if (b === null || b.finished || isServerDrivenRef.current) {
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
        armyTiersAtlasRef.current,
        armyActionsAtlasRef.current,
        getFxScratch(),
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

  const availableUnits: {
    readonly spec: (typeof ARMY_UNIT_SPECS)[number];
    readonly count: number;
    readonly level: number;
  }[] = [];

  for (let i = 0; i < ARMY_UNIT_SPECS.length; i += 1) {
    const spec = ARMY_UNIT_SPECS[i];
    const slot = hud.deployReserve.find((s) => s.unitKey === spec.key);
    const count = slot !== undefined ? slot.count : 0;

    if (count > 0) {
      availableUnits.push({
        spec,
        count,
        level: armyUpgrades?.[spec.key] ?? 1,
      });
    }
  }

  const effectiveSelectedUnit: ArmyUnitKey =
    availableUnits.some((u) => u.spec.key === selectedUnit)
      ? selectedUnit
      : (availableUnits[0]?.spec.key ?? selectedUnit);

  const handleDeployAtWorld = (worldX: number, worldY: number): void => {
    const b = battleRef.current;

    if (b === null || b.finished) {
      return;
    }

    const activeSlot = hud.deployReserve.find(
      (s) => s.unitKey === effectiveSelectedUnit,
    );

    if (activeSlot === undefined || activeSlot.count <= 0) {
      return;
    }

    if (!hasDeployedOnce) {
      setHasDeployedOnce(true);
    }

    void Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);

    if (isServerDrivenRef.current && serverRaidIdRef.current !== null) {
      getActiveRaidStreamDispatcher()?.sendRaidDeploy(
        serverRaidIdRef.current,
        effectiveSelectedUnit,
        worldX,
        worldY,
      );

      return;
    }

    const next = deployRaidUnit(b, effectiveSelectedUnit, worldX, worldY);

    battleRef.current = next;
    raidPicture.set(
      recordRaidFramePicture(
        next,
        townAtlasRef.current,
        villagersAtlasRef.current,
        armyTiersAtlasRef.current,
        armyActionsAtlasRef.current,
        getFxScratch(),
      ),
    );
    syncHudIfChanged(next, true);
  };

  useAnimatedReaction(
    () => pendingTapSeq.get(),
    (seq, prev) => {
      if (seq > 0 && seq !== prev) {
        scheduleOnRN(handleDeployAtWorld, pendingTapX.get(), pendingTapY.get());
      }
    },
  );

  const reducedMotion = useReducedMotion();
  const raidClock = useClock();

  const handleResetCamera = (): void => {
    const bounds = computeInitialRaidCamera(width, height);

    if (reducedMotion) {
      camScale.set(bounds.initialScale);
      camX.set(bounds.initialX);
      camY.set(bounds.initialY);

      return;
    }

    camScale.set(
      withSpring(bounds.initialScale, { duration: 320, dampingRatio: 0.9 }),
    );
    camX.set(withSpring(bounds.initialX, { duration: 320, dampingRatio: 0.9 }));
    camY.set(withSpring(bounds.initialY, { duration: 320, dampingRatio: 0.9 }));
  };

  // Memoized on stable SharedValues only so 1Hz HUD timer re-renders NEVER cancel an active pan/pinch!
  const battlefieldGesture = useMemo(() => {
    const panGesture = Gesture.Pan()
      .minDistance(6)
      .maxPointers(1)
      .onStart(() => {
        "worklet";

        if (isPinchingShared.get() === 1) {
          return;
        }

        cancelAnimation(camX);
        cancelAnimation(camY);
      })
      .onChange((e) => {
        "worklet";

        if (isPinchingShared.get() === 1 || e.numberOfPointers > 1) {
          return;
        }

        const clamped = clampRaidCamera(
          camX.get() + e.changeX,
          camY.get() + e.changeY,
          camScale.get(),
          viewportWShared.get(),
          viewportHShared.get(),
          minScaleShared.get(),
          maxScaleShared.get(),
        );

        camX.set(clamped.x);
        camY.set(clamped.y);
      })
      .onEnd((e) => {
        "worklet";

        if (isPinchingShared.get() === 1) {
          return;
        }

        if (Math.abs(e.translationX) > 8 || Math.abs(e.translationY) > 8) {
          tapCooldownUntilMs.set(raidClock.get() + 140);
        }

        if (reducedMotion) {
          return;
        }

        const vx = Math.max(-2200, Math.min(2200, e.velocityX));
        const vy = Math.max(-2200, Math.min(2200, e.velocityY));

        if (Math.hypot(vx, vy) < 60) {
          return;
        }

        const scale = camScale.get();
        const vw = viewportWShared.get();
        const vh = viewportHShared.get();

        const minBound = clampRaidCamera(
          -1_000_000,
          -1_000_000,
          scale,
          vw,
          vh,
          minScaleShared.get(),
          maxScaleShared.get(),
        );

        const maxBound = clampRaidCamera(
          1_000_000,
          1_000_000,
          scale,
          vw,
          vh,
          minScaleShared.get(),
          maxScaleShared.get(),
        );

        camX.set(
          withDecay({
            velocity: vx,
            deceleration: 0.992,
            clamp: [minBound.x, maxBound.x],
          }),
        );
        camY.set(
          withDecay({
            velocity: vy,
            deceleration: 0.992,
            clamp: [minBound.y, maxBound.y],
          }),
        );
      });

    const pinchGesture = Gesture.Pinch()
      .onStart((e) => {
        "worklet";
        isPinchingShared.set(1);
        cancelAnimation(camX);
        cancelAnimation(camY);
        cancelAnimation(camScale);
        prevPinchScale.set(e.scale > 0 ? e.scale : 1);
        prevFocalX.set(e.focalX);
        prevFocalY.set(e.focalY);
      })
      .onUpdate((e) => {
        "worklet";

        if (e.numberOfPointers < 2) {
          return;
        }

        const curScale = camScale.get();
        const lastScale = prevPinchScale.get();

        const rawRatio =
          lastScale > 0 && e.scale > 0 ? e.scale / lastScale : 1;

        const safeRatio = Math.max(0.84, Math.min(1.18, rawRatio));
        prevPinchScale.set(e.scale > 0 ? e.scale : lastScale);

        const nextScale = Math.max(
          minScaleShared.get(),
          Math.min(maxScaleShared.get(), curScale * safeRatio),
        );

        const worldFocalX = (prevFocalX.get() - camX.get()) / curScale;
        const worldFocalY = (prevFocalY.get() - camY.get()) / curScale;

        prevFocalX.set(e.focalX);
        prevFocalY.set(e.focalY);

        const clamped = clampRaidCamera(
          e.focalX - worldFocalX * nextScale,
          e.focalY - worldFocalY * nextScale,
          nextScale,
          viewportWShared.get(),
          viewportHShared.get(),
          minScaleShared.get(),
          maxScaleShared.get(),
        );

        camScale.set(clamped.scale);
        camX.set(clamped.x);
        camY.set(clamped.y);
      })
      .onFinalize(() => {
        "worklet";
        isPinchingShared.set(0);
        tapCooldownUntilMs.set(raidClock.get() + 180);
      });

    const tapGesture = Gesture.Tap()
      .maxDistance(9)
      .onEnd((e, success) => {
        "worklet";

        if (
          !success ||
          isPinchingShared.get() === 1 ||
          raidClock.get() < tapCooldownUntilMs.get()
        ) {
          return;
        }

        const pt = screenToRaidWorld(
          e.x,
          e.y,
          camX.get(),
          camY.get(),
          camScale.get(),
        );

        pendingTapX.set(pt.worldX);
        pendingTapY.set(pt.worldY);
        pendingTapSeq.set(pendingTapSeq.get() + 1);
      });

    return Gesture.Simultaneous(panGesture, pinchGesture, tapGesture);
  }, [
    camScale,
    camX,
    camY,
    isPinchingShared,
    maxScaleShared,
    minScaleShared,
    pendingTapSeq,
    pendingTapX,
    pendingTapY,
    prevFocalX,
    prevFocalY,
    prevPinchScale,
    raidClock,
    reducedMotion,
    tapCooldownUntilMs,
    viewportHShared,
    viewportWShared,
  ]);

  const cameraTransform = useDerivedValue(() => [
    { translateX: camX.get() },
    { translateY: camY.get() },
    { scale: camScale.get() },
  ]);

  const isNpcPractice = town.id.startsWith("rival_");
  const isLowTime = hud.remainingSecInt <= 15 && !hud.finished;
  const clampedPct = Math.max(0, Math.min(100, hud.destructionPct));
  const { outcome } = hud;

  return (
    <Modal visible transparent={false} animationType="slide">
      <GestureHandlerRootView style={styles.root}>
        {/* Full-Screen Edge-to-Edge Snowy Battlefield with Pinch-to-Zoom, Pan & Tap-to-Deploy */}
        <GestureDetector gesture={battlefieldGesture}>
          <View style={StyleSheet.absoluteFill}>
            <Canvas opaque style={StyleSheet.absoluteFill}>
              <Fill color={WINTER_SNOW_CANVAS_BG} />
              <Group transform={cameraTransform}>
                <Picture picture={raidPicture} />
              </Group>
            </Canvas>
          </View>
        </GestureDetector>

        {/* Floating Carved-Parchment Top Raid HUD (2-Zone Balanced Layout matching TownWorldScreen) */}
        <View
          pointerEvents="box-none"
          style={[
            styles.floatingTopHud,
            { paddingTop: Math.max(insets.top + 8, 42) },
          ]}
        >
          <View pointerEvents="box-none" style={styles.topHudRow}>
            {/* Left: Target Town Plaque (outerRadius 20 = innerRadius 10 + padding 10) */}
            <View style={styles.townPlaque}>
              <Text style={styles.townName} numberOfLines={1}>
                {town.name}
              </Text>

              <View style={styles.progressRow}>
                <AnimatedRaidStars stars={hud.stars} size={17} />
                <Text style={styles.destructionPct}>{clampedPct}%</Text>
              </View>

              <View style={styles.destructionTrack}>
                <View
                  style={[
                    styles.destructionFill,
                    hud.stars >= 1 && styles.destructionFillWon,
                    { width: `${clampedPct}%` },
                  ]}
                />
              </View>

              <View style={styles.lootChip}>
                <AtlasIconSprite iconKey="frostCoin" size={14} />
                <Text style={styles.lootText} numberOfLines={1}>
                  {isNpcPractice
                    ? "Practice Siege"
                    : hud.stars >= 1
                      ? `+${town.lootableTreasuryFc} FC Won`
                      : `${town.lootableTreasuryFc} FC Pool`}
                </Text>
              </View>
            </View>

            {/* Right Stack: 90s Timer + Retreat Medallion Card + 1x Camera Reset */}
            <View pointerEvents="box-none" style={styles.topRightStack}>
              <View style={styles.topRightPrimaryRow}>
                <View
                  style={[
                    styles.timerPlaque,
                    isLowTime && styles.timerPlaqueUrgent,
                  ]}
                >
                  <Text style={styles.timerLabel}>TIME</Text>
                  <Text
                    style={[
                      styles.timerText,
                      isLowTime && styles.timerTextUrgent,
                    ]}
                  >
                    {formatRaidTimer(hud.remainingSecInt)}
                  </Text>
                </View>

                <Pressable
                  accessibilityRole="button"
                  accessibilityLabel="Retreat to home valley"
                  onPress={() => {
                    void Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Medium);
                    onRetreat();
                  }}
                  style={({ pressed }) => [
                    styles.retreatCard,
                    pressed && styles.pressedScale,
                  ]}
                >
                  <View style={styles.retreatMedallion}>
                    <Image
                      source={SCOUT_RETURN_HOME_ICON_SOURCE}
                      cachePolicy="memory-disk"
                      contentFit="contain"
                      style={styles.retreatIconArt}
                    />
                  </View>
                  <Text style={styles.retreatText} numberOfLines={1}>
                    Retreat
                  </Text>
                </Pressable>
              </View>

              <Pressable
                accessibilityRole="button"
                accessibilityLabel="Reset battlefield camera zoom"
                hitSlop={6}
                onPress={() => {
                  void Haptics.selectionAsync();
                  handleResetCamera();
                }}
                style={({ pressed }) => [
                  styles.resetZoomPill,
                  pressed && styles.pressedScale,
                ]}
              >
                <Text style={styles.resetZoomText}>1× Center View</Text>
              </Pressable>
            </View>
          </View>

          {!hud.finished && !hasDeployedOnce && availableUnits.length > 0 && (
            <View pointerEvents="none" style={styles.deployHint}>
              <Text style={styles.deployHintText}>
                Tap snow to deploy · Pinch to zoom · Drag to pan
              </Text>
            </View>
          )}
        </View>

        {/* Floating Bottom Visual Warband Dock + Illustrated Tactical Orders */}
        <View
          pointerEvents="box-none"
          style={[
            styles.floatingBottomDock,
            { paddingBottom: Math.max(insets.bottom + 10, 16) },
          ]}
        >
          {(hud.rallySecInt > 0 || hud.mistSecInt > 0) && (
            <View pointerEvents="none" style={styles.activeBuffRow}>
              {hud.rallySecInt > 0 && (
                <View style={styles.activeBuffGoldPill}>
                  <AtlasIconSprite iconKey="rallyHorn" size={14} />
                  <Text style={styles.activeBuffGoldText}>
                    Rally +30% · {hud.rallySecInt}s
                  </Text>
                </View>
              )}
              {hud.mistSecInt > 0 && (
                <View style={styles.activeBuffIcePill}>
                  <AtlasIconSprite iconKey="frostMistPotion" size={14} />
                  <Text style={styles.activeBuffIceText}>
                    Frost Cloak · {hud.mistSecInt}s
                  </Text>
                </View>
              )}
            </View>
          )}

          <View style={styles.orderRow}>
            {TACTICAL_ORDERS.map((ord) => {
              const used = hud.ordersUsed.includes(ord.key);
              const isDisabled = used || hud.finished;

              return (
                <Pressable
                  key={ord.key}
                  accessibilityRole="button"
                  accessibilityLabel={`${ord.label} (${ord.badge})`}
                  accessibilityState={{ disabled: isDisabled }}
                  disabled={isDisabled}
                  onPress={() => {
                    const b = battleRef.current;

                    if (b === null || b.finished) {
                      return;
                    }

                    void Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Medium);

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
                        armyTiersAtlasRef.current,
                        armyActionsAtlasRef.current,
                        getFxScratch(),
                      ),
                    );
                    syncHudIfChanged(next, true);
                  }}
                  style={({ pressed }) => [
                    styles.orderBtn,
                    used && styles.orderUsed,
                    pressed && !isDisabled && styles.pressedScale,
                  ]}
                >
                  <View style={styles.orderIconMedallion}>
                    <AtlasIconSprite iconKey={ord.iconKey} size={24} />
                  </View>
                  <View style={styles.orderLabelCol}>
                    <Text style={styles.orderBtnText} numberOfLines={1}>
                      {ord.label}
                    </Text>
                    <Text
                      style={[
                        styles.orderBadgeText,
                        used && styles.orderBadgeTextUsed,
                      ]}
                      numberOfLines={1}
                    >
                      {used ? "Used" : ord.badge}
                    </Text>
                  </View>
                </Pressable>
              );
            })}
          </View>

          {availableUnits.length > 0 ? (
            <ScrollView
              horizontal
              showsHorizontalScrollIndicator={false}
              contentContainerStyle={styles.unitTrayContent}
              style={styles.unitTrayScroll}
            >
              {availableUnits.map(({ spec, count, level }) => {
                const isSelected = effectiveSelectedUnit === spec.key;
                const isElite = level >= 7;

                return (
                  <Pressable
                    key={spec.key}
                    accessibilityRole="button"
                    accessibilityLabel={`${spec.name}, Level ${level}, ${count} remaining`}
                    accessibilityState={{ selected: isSelected }}
                    onPress={() => {
                      setSelectedUnit(spec.key);
                      void Haptics.selectionAsync();
                    }}
                    style={({ pressed }) => [
                      styles.unitCard,
                      isSelected && styles.unitCardActive,
                      pressed && styles.pressedScale,
                    ]}
                  >
                    <View
                      style={[
                        styles.unitCardPortraitFrame,
                        isElite && styles.unitCardPortraitFrameElite,
                      ]}
                    >
                      <ArmyUnitPortrait
                        unitKey={spec.key}
                        roleRow={spec.roleRow}
                        level={level}
                        size={56}
                      />
                    </View>

                    <View
                      style={[
                        styles.unitQtyBadge,
                        isSelected && styles.unitQtyBadgeActive,
                      ]}
                    >
                      <Text
                        style={[
                          styles.unitQtyText,
                          isSelected && styles.unitQtyTextActive,
                        ]}
                      >
                        ×{count}
                      </Text>
                    </View>

                    <View style={styles.unitCardFooter}>
                      <Text
                        style={[
                          styles.unitCardName,
                          isSelected && styles.unitCardNameActive,
                        ]}
                        numberOfLines={1}
                      >
                        {UNIT_SHORT_LABELS[spec.key]}
                      </Text>
                      <View
                        style={[
                          styles.unitLevelBadge,
                          isElite && styles.unitLevelBadgeElite,
                        ]}
                      >
                        <Text
                          style={[
                            styles.unitLevelText,
                            isElite && styles.unitLevelTextElite,
                          ]}
                        >
                          Lv {level}
                        </Text>
                      </View>
                    </View>
                  </Pressable>
                );
              })}
            </ScrollView>
          ) : (
            <View style={styles.allDeployedPill}>
              <AtlasIconSprite iconKey="raidAxesShield" size={16} />
              <Text style={styles.allDeployedText}>
                All soldiers deployed — battle in progress
              </Text>
            </View>
          )}
        </View>

        {/* Raid Victory / Result Sheet with Split Staggered Entrance & Illustrated Spoils Ledger */}
        {outcome !== null && (
          <View style={styles.resultOverlay}>
            <View style={styles.resultCard}>
              <Animated.View
                entering={
                  reducedMotion
                    ? undefined
                    : FadeInDown.duration(260).delay(0)
                }
                style={styles.resultHeaderChunk}
              >
                <View
                  style={[
                    styles.resultBannerPill,
                    outcome.won
                      ? styles.resultBannerWon
                      : styles.resultBannerLost,
                  ]}
                >
                  <AtlasIconSprite iconKey="raidAxesShield" size={16} />
                  <Text
                    style={[
                      styles.resultBannerText,
                      outcome.won
                        ? styles.resultBannerTextWon
                        : styles.resultBannerTextLost,
                    ]}
                  >
                    {outcome.won ? "SIEGE VICTORY" : "SIEGE REPELLED"}
                  </Text>
                </View>

                <Text style={styles.resultTitle} numberOfLines={1}>
                  {town.name}
                </Text>

                <View style={styles.resultStarsWrap}>
                  <AnimatedRaidStars
                    stars={outcome.stars}
                    size={36}
                    staggerMs={160}
                  />
                  <Text style={styles.resultPctText}>
                    {outcome.destructionPct}% Destroyed
                  </Text>
                </View>
              </Animated.View>

              <Animated.View
                entering={
                  reducedMotion
                    ? undefined
                    : FadeInDown.duration(260).delay(95)
                }
                style={styles.resultLedgerCard}
              >
                <View style={styles.resultLedgerRow}>
                  <View style={styles.resultLedgerLabelGroup}>
                    <AtlasIconSprite iconKey="frostCoin" size={18} />
                    <View>
                      <Text style={styles.resultLedgerLabel}>
                        Town Treasury Tribute
                      </Text>
                      <Text style={styles.resultSubLine}>
                        {outcome.won && !isNpcPractice
                          ? "80% Target Town Treasury"
                          : isNpcPractice
                            ? "Practice Siege (No Loot)"
                            : "Failed Raid (0 FC Looted)"}
                      </Text>
                    </View>
                  </View>
                  <Text style={styles.resultLedgerValueGold}>
                    +{outcome.raiderTownTreasuryGainFc} FC
                  </Text>
                </View>

                <View style={styles.resultHairline} />

                <View style={styles.resultLedgerRow}>
                  <View style={styles.resultLedgerLabelGroup}>
                    <AtlasIconSprite iconKey="lakeTrout" size={18} />
                    <Text style={styles.resultLedgerLabel}>Lake Trout</Text>
                  </View>
                  <Text style={styles.resultLedgerValue}>
                    +{outcome.fishEarned}
                  </Text>
                </View>

                <View style={styles.resultHairline} />

                <View style={styles.resultLedgerRow}>
                  <View style={styles.resultLedgerLabelGroup}>
                    <AtlasIconSprite iconKey="firewood" size={18} />
                    <Text style={styles.resultLedgerLabel}>Firewood</Text>
                  </View>
                  <Text style={styles.resultLedgerValue}>
                    +{outcome.firewoodEarned}
                  </Text>
                </View>

                <View style={styles.resultHairline} />

                <View style={styles.resultLedgerRow}>
                  <View style={styles.resultLedgerLabelGroup}>
                    <AtlasIconSprite iconKey="mayorCrown" size={18} />
                    <Text style={styles.resultLedgerLabel}>Authority Rank</Text>
                  </View>
                  <Text
                    style={[
                      styles.resultLedgerValue,
                      outcome.authorityDelta < 0 && styles.resultValueNegative,
                    ]}
                  >
                    {outcome.authorityDelta >= 0 ? "+" : ""}
                    {outcome.authorityDelta}
                  </Text>
                </View>
              </Animated.View>

              <Animated.View
                entering={
                  reducedMotion
                    ? undefined
                    : FadeInDown.duration(240).delay(190)
                }
                style={styles.claimBtnWrap}
              >
                <Pressable
                  accessibilityRole="button"
                  accessibilityLabel="Return to Valley"
                  onPress={() => {
                    void Haptics.notificationAsync(
                      Haptics.NotificationFeedbackType.Success,
                    );
                    onFinishRaid(outcome);
                  }}
                  style={({ pressed }) => [
                    styles.claimBtn,
                    pressed && styles.pressedScale,
                  ]}
                >
                  <Text style={styles.claimBtnText}>Return to Valley</Text>
                </Pressable>
              </Animated.View>
            </View>
          </View>
        )}
      </GestureHandlerRootView>
    </Modal>
  );
}

const styles = StyleSheet.create({
  root: {
    flex: 1,
    backgroundColor: WINTER_SNOW_CANVAS_BG,
  },
  pressedScale: {
    transform: [{ scale: 0.96 }],
  },
  floatingTopHud: {
    position: "absolute",
    top: 0,
    left: 0,
    right: 0,
    paddingHorizontal: 12,
    gap: 8,
  },
  topHudRow: {
    flexDirection: "row",
    alignItems: "flex-start",
    justifyContent: "space-between",
    gap: 10,
  },
  // Concentric: outerRadius 20 = innerRadius 10 + padding 10
  townPlaque: {
    flex: 1,
    maxWidth: 204,
    backgroundColor: WOOD_THEME.sheetBg,
    borderRadius: 20,
    borderCurve: "continuous",
    borderWidth: 2.5,
    borderColor: WOOD_THEME.sheetBorder,
    padding: 10,
    gap: 5,
    boxShadow: HUD_LAYERED_SHADOW,
  },
  townName: {
    color: WOOD_THEME.inkHeading,
    fontSize: 14,
    fontWeight: "900",
    letterSpacing: 0.15,
  },
  progressRow: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    gap: 6,
  },
  destructionPct: {
    color: WOOD_THEME.inkPrimary,
    fontSize: 13,
    fontWeight: "900",
    fontVariant: ["tabular-nums"],
  },
  destructionTrack: {
    height: 6,
    borderRadius: 999,
    backgroundColor: WOOD_THEME.progressTrack,
    overflow: "hidden",
  },
  destructionFill: {
    position: "absolute",
    left: 0,
    top: 0,
    bottom: 0,
    borderRadius: 999,
    backgroundColor: WOOD_THEME.ctaGoldBg,
  },
  destructionFillWon: {
    backgroundColor: WOOD_THEME.progressGood,
  },
  starsRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: 2,
  },
  starSlot: {
    alignItems: "center",
    justifyContent: "center",
  },
  starGlowRing: {
    position: "absolute",
    backgroundColor: WOOD_THEME.badgeGoldBg,
  },
  starGlyph: {
    fontWeight: "900",
    textAlign: "center",
  },
  starEarned: {
    color: WOOD_THEME.ctaGoldBg,
    textShadowColor: WOOD_THEME.badgeGoldText,
    textShadowOffset: { width: 0, height: 1 },
    textShadowRadius: 2,
  },
  starUnearned: {
    color: WOOD_THEME.cardBorder,
  },
  lootChip: {
    flexDirection: "row",
    alignItems: "center",
    gap: 5,
    backgroundColor: WOOD_THEME.cardBg,
    borderWidth: 1,
    borderColor: WOOD_THEME.cardBorder,
    borderRadius: 10,
    borderCurve: "continuous",
    paddingHorizontal: 8,
    paddingVertical: 4,
  },
  lootText: {
    flex: 1,
    color: WOOD_THEME.ctaGreenBg,
    fontSize: 11,
    fontWeight: "800",
    fontVariant: ["tabular-nums"],
  },
  topRightStack: {
    alignItems: "flex-end",
    gap: 6,
  },
  topRightPrimaryRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: 6,
  },
  timerPlaque: {
    minWidth: 68,
    minHeight: 46,
    backgroundColor: WOOD_THEME.sheetBg,
    borderWidth: 2.5,
    borderColor: WOOD_THEME.sheetBorder,
    borderRadius: 16,
    borderCurve: "continuous",
    paddingHorizontal: 11,
    paddingVertical: 4,
    alignItems: "center",
    justifyContent: "center",
    boxShadow: HUD_LAYERED_SHADOW,
  },
  timerPlaqueUrgent: {
    backgroundColor: WOOD_THEME.ctaDangerSoftBg,
    borderColor: WOOD_THEME.ctaDangerBg,
  },
  timerLabel: {
    color: WOOD_THEME.inkSecondary,
    fontSize: 8.5,
    fontWeight: "900",
    letterSpacing: 0.6,
  },
  timerText: {
    color: WOOD_THEME.inkHeading,
    fontSize: 16,
    fontWeight: "900",
    lineHeight: 19,
    fontVariant: ["tabular-nums"],
  },
  timerTextUrgent: {
    color: WOOD_THEME.ctaDangerText,
  },
  // Concentric: outerRadius 16 = innerMedallionRadius 11 + padding 5
  retreatCard: {
    minHeight: 46,
    flexDirection: "row",
    alignItems: "center",
    gap: 7,
    backgroundColor: WOOD_THEME.ctaDangerSoftBg,
    borderWidth: 2.5,
    borderColor: WOOD_THEME.ctaDangerBg,
    borderRadius: 16,
    borderCurve: "continuous",
    padding: 5,
    paddingRight: 11,
    boxShadow: HUD_LAYERED_SHADOW,
  },
  retreatMedallion: {
    width: 32,
    height: 32,
    borderRadius: 11,
    borderCurve: "continuous",
    backgroundColor: WOOD_THEME.cardBg,
    borderWidth: 1,
    borderColor: WOOD_THEME.imageOutline,
    alignItems: "center",
    justifyContent: "center",
    overflow: "hidden",
  },
  retreatIconArt: {
    width: 26,
    height: 26,
  },
  retreatText: {
    color: WOOD_THEME.ctaDangerText,
    fontSize: 12.5,
    fontWeight: "900",
  },
  resetZoomPill: {
    minHeight: 34,
    backgroundColor: WOOD_THEME.sheetBg,
    borderWidth: 2,
    borderColor: WOOD_THEME.sheetBorder,
    borderRadius: 999,
    paddingHorizontal: 11,
    paddingVertical: 5,
    alignItems: "center",
    justifyContent: "center",
    boxShadow: CARD_LAYERED_SHADOW,
  },
  resetZoomText: {
    color: WOOD_THEME.inkHeading,
    fontSize: 11,
    fontWeight: "800",
  },
  deployHint: {
    alignSelf: "center",
    backgroundColor: WOOD_THEME.dockBg,
    borderWidth: 1.5,
    borderColor: WOOD_THEME.dockBorder,
    borderRadius: 999,
    paddingHorizontal: 14,
    paddingVertical: 6,
    boxShadow: CARD_LAYERED_SHADOW,
  },
  deployHintText: {
    color: WOOD_THEME.inkOnDark,
    fontSize: 11.5,
    fontWeight: "700",
  },
  floatingBottomDock: {
    position: "absolute",
    left: 0,
    right: 0,
    bottom: 0,
    paddingHorizontal: 12,
    gap: 8,
  },
  activeBuffRow: {
    flexDirection: "row",
    justifyContent: "center",
    flexWrap: "wrap",
    gap: 8,
  },
  activeBuffGoldPill: {
    flexDirection: "row",
    alignItems: "center",
    gap: 5,
    backgroundColor: WOOD_THEME.badgeGoldBg,
    borderWidth: 1.5,
    borderColor: WOOD_THEME.badgeGoldBorder,
    borderRadius: 999,
    paddingHorizontal: 10,
    paddingVertical: 4,
    boxShadow: CARD_LAYERED_SHADOW,
  },
  activeBuffGoldText: {
    color: WOOD_THEME.badgeGoldText,
    fontSize: 11,
    fontWeight: "900",
    fontVariant: ["tabular-nums"],
  },
  activeBuffIcePill: {
    flexDirection: "row",
    alignItems: "center",
    gap: 5,
    backgroundColor: WOOD_THEME.badgeIceBg,
    borderWidth: 1.5,
    borderColor: WOOD_THEME.badgeIceBorder,
    borderRadius: 999,
    paddingHorizontal: 10,
    paddingVertical: 4,
    boxShadow: CARD_LAYERED_SHADOW,
  },
  activeBuffIceText: {
    color: WOOD_THEME.badgeIceText,
    fontSize: 11,
    fontWeight: "900",
    fontVariant: ["tabular-nums"],
  },
  orderRow: {
    flexDirection: "row",
    justifyContent: "center",
    gap: 8,
  },
  // Concentric: outerRadius 16 = innerMedallionRadius 11 + padding 5
  orderBtn: {
    flex: 1,
    maxWidth: 126,
    minHeight: 46,
    flexDirection: "row",
    alignItems: "center",
    gap: 7,
    backgroundColor: WOOD_THEME.sheetBg,
    borderWidth: 2,
    borderColor: WOOD_THEME.sheetBorder,
    borderRadius: 16,
    borderCurve: "continuous",
    padding: 5,
    paddingRight: 9,
    boxShadow: CARD_LAYERED_SHADOW,
  },
  orderUsed: {
    opacity: 0.44,
    borderColor: WOOD_THEME.cardBorder,
  },
  orderIconMedallion: {
    width: 34,
    height: 34,
    borderRadius: 11,
    borderCurve: "continuous",
    backgroundColor: WOOD_THEME.cardBg,
    borderWidth: 1,
    borderColor: WOOD_THEME.imageOutline,
    alignItems: "center",
    justifyContent: "center",
  },
  orderLabelCol: {
    flex: 1,
    minWidth: 0,
    alignItems: "flex-start",
    gap: 1,
  },
  orderBtnText: {
    color: WOOD_THEME.inkHeading,
    fontSize: 11.5,
    fontWeight: "900",
    lineHeight: 13,
  },
  orderBadgeText: {
    color: WOOD_THEME.ctaGreenBg,
    fontSize: 10,
    fontWeight: "800",
    lineHeight: 12,
    fontVariant: ["tabular-nums"],
  },
  orderBadgeTextUsed: {
    color: WOOD_THEME.inkMuted,
  },
  unitTrayScroll: {
    flexGrow: 0,
    overflow: "visible",
  },
  unitTrayContent: {
    flexGrow: 1,
    justifyContent: "center",
    alignItems: "flex-end",
    gap: 10,
    paddingHorizontal: 10,
    paddingTop: 16,
    paddingBottom: 10,
  },
  // Concentric: outerRadius 18 = innerPortraitRadius 12 + padding 6
  unitCard: {
    width: 82,
    backgroundColor: WOOD_THEME.sheetBg,
    borderRadius: 18,
    borderCurve: "continuous",
    borderWidth: 2.5,
    borderColor: WOOD_THEME.sheetBorder,
    padding: 6,
    alignItems: "center",
    gap: 4,
    boxShadow: HUD_LAYERED_SHADOW,
  },
  unitCardActive: {
    borderColor: WOOD_THEME.ctaGoldBg,
    backgroundColor: WOOD_THEME.cardHighlightBg,
    transform: [{ translateY: -5 }],
  },
  unitCardPortraitFrame: {
    width: 65,
    height: 62,
    borderRadius: 12,
    borderCurve: "continuous",
    borderWidth: 1,
    borderColor: WOOD_THEME.imageOutline,
    backgroundColor: WOOD_THEME.cardBg,
    alignItems: "center",
    justifyContent: "center",
    overflow: "hidden",
  },
  unitCardPortraitFrameElite: {
    borderWidth: 1.5,
    borderColor: WOOD_THEME.badgeGoldBorder,
    backgroundColor: WOOD_THEME.cardHighlightBg,
  },
  unitQtyBadge: {
    position: "absolute",
    top: -6,
    right: -4,
    minWidth: 24,
    height: 20,
    borderRadius: 999,
    backgroundColor: WOOD_THEME.ctaWoodBg,
    borderWidth: 1.5,
    borderColor: WOOD_THEME.sheetBg,
    paddingHorizontal: 5,
    alignItems: "center",
    justifyContent: "center",
  },
  unitQtyBadgeActive: {
    backgroundColor: WOOD_THEME.ctaGoldBg,
    borderColor: WOOD_THEME.ctaGoldBorder,
  },
  unitQtyText: {
    color: WOOD_THEME.inkOnDark,
    fontSize: 10.5,
    fontWeight: "900",
    fontVariant: ["tabular-nums"],
  },
  unitQtyTextActive: {
    color: WOOD_THEME.inkPrimary,
  },
  unitCardFooter: {
    width: "100%",
    alignItems: "center",
    gap: 2,
  },
  unitCardName: {
    color: WOOD_THEME.inkSecondary,
    fontSize: 11,
    fontWeight: "900",
  },
  unitCardNameActive: {
    color: WOOD_THEME.inkHeading,
  },
  unitLevelBadge: {
    backgroundColor: WOOD_THEME.cardMutedBg,
    borderWidth: 1,
    borderColor: WOOD_THEME.cardBorder,
    borderRadius: 999,
    paddingHorizontal: 6,
    paddingVertical: 1,
  },
  unitLevelBadgeElite: {
    backgroundColor: WOOD_THEME.badgeGoldBg,
    borderColor: WOOD_THEME.badgeGoldBorder,
  },
  unitLevelText: {
    color: WOOD_THEME.inkSecondary,
    fontSize: 9,
    fontWeight: "800",
    fontVariant: ["tabular-nums"],
  },
  unitLevelTextElite: {
    color: WOOD_THEME.badgeGoldText,
    fontWeight: "900",
  },
  allDeployedPill: {
    alignSelf: "center",
    flexDirection: "row",
    alignItems: "center",
    gap: 7,
    backgroundColor: WOOD_THEME.sheetBg,
    borderWidth: 2.5,
    borderColor: WOOD_THEME.sheetBorder,
    borderRadius: 999,
    paddingHorizontal: 16,
    paddingVertical: 10,
    boxShadow: HUD_LAYERED_SHADOW,
  },
  allDeployedText: {
    color: WOOD_THEME.inkHeading,
    fontSize: 12,
    fontWeight: "800",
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
  // Concentric: outerRadius 24 = innerRadius 10 + padding 14
  resultCard: {
    width: "100%",
    maxWidth: 360,
    backgroundColor: WOOD_THEME.sheetBg,
    borderRadius: 24,
    borderCurve: "continuous",
    borderWidth: 3,
    borderColor: WOOD_THEME.sheetBorder,
    padding: 14,
    alignItems: "center",
    gap: 12,
    boxShadow: SHEET_LAYERED_SHADOW,
  },
  resultHeaderChunk: {
    width: "100%",
    alignItems: "center",
    gap: 4,
    paddingTop: 2,
  },
  resultBannerPill: {
    flexDirection: "row",
    alignItems: "center",
    gap: 6,
    borderRadius: 999,
    borderWidth: 1.5,
    paddingHorizontal: 12,
    paddingVertical: 4,
  },
  resultBannerWon: {
    backgroundColor: WOOD_THEME.badgeGoldBg,
    borderColor: WOOD_THEME.badgeGoldBorder,
  },
  resultBannerLost: {
    backgroundColor: WOOD_THEME.ctaDangerSoftBg,
    borderColor: WOOD_THEME.ctaDangerBg,
  },
  resultBannerText: {
    fontSize: 11,
    fontWeight: "900",
    letterSpacing: 0.6,
  },
  resultBannerTextWon: {
    color: WOOD_THEME.badgeGoldText,
  },
  resultBannerTextLost: {
    color: WOOD_THEME.ctaDangerText,
  },
  resultTitle: {
    color: WOOD_THEME.inkHeading,
    fontSize: 20,
    fontWeight: "900",
  },
  resultStarsWrap: {
    alignItems: "center",
    gap: 2,
    marginTop: 2,
  },
  resultPctText: {
    color: WOOD_THEME.inkSecondary,
    fontSize: 12.5,
    fontWeight: "800",
    fontVariant: ["tabular-nums"],
  },
  resultLedgerCard: {
    width: "100%",
    backgroundColor: WOOD_THEME.cardBg,
    borderRadius: 10,
    borderCurve: "continuous",
    borderWidth: 1.5,
    borderColor: WOOD_THEME.cardBorder,
    paddingHorizontal: 12,
    paddingVertical: 10,
    gap: 8,
  },
  resultLedgerRow: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    gap: 8,
  },
  resultLedgerLabelGroup: {
    flex: 1,
    flexDirection: "row",
    alignItems: "center",
    gap: 8,
  },
  resultLedgerLabel: {
    color: WOOD_THEME.inkPrimary,
    fontSize: 13,
    fontWeight: "800",
  },
  resultSubLine: {
    color: WOOD_THEME.inkSecondary,
    fontSize: 10.5,
    fontWeight: "700",
  },
  resultLedgerValueGold: {
    color: WOOD_THEME.ctaGreenBg,
    fontSize: 14,
    fontWeight: "900",
    fontVariant: ["tabular-nums"],
  },
  resultLedgerValue: {
    color: WOOD_THEME.inkHeading,
    fontSize: 13.5,
    fontWeight: "900",
    fontVariant: ["tabular-nums"],
  },
  resultValueNegative: {
    color: WOOD_THEME.ctaDangerText,
  },
  resultHairline: {
    height: StyleSheet.hairlineWidth,
    backgroundColor: WOOD_THEME.cardBorder,
  },
  claimBtnWrap: {
    width: "100%",
  },
  claimBtn: {
    width: "100%",
    minHeight: 48,
    backgroundColor: WOOD_THEME.ctaGoldBg,
    borderWidth: 1.5,
    borderColor: WOOD_THEME.ctaGoldBorder,
    borderRadius: 10,
    borderCurve: "continuous",
    paddingHorizontal: 24,
    paddingVertical: 12,
    alignItems: "center",
    justifyContent: "center",
  },
  claimBtnText: {
    color: WOOD_THEME.inkPrimary,
    fontSize: 14.5,
    fontWeight: "900",
  },
});
