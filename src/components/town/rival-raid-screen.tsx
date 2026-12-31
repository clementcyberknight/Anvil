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
    finished: b.finished,
    outcome:
      b.finished && !isServerDriven ? computeRaidOutcomeSummary(b) : null,
    deployReserve: b.deployReserve,
    ordersUsed: b.ordersUsed,
  };
}

const MAX_BUILDING_FX_SLOTS = 64;
const MAX_UNIT_TRACK_SLOTS = 128;
const DEATH_RING_CAPACITY = 64;
const DEATH_RING_MASK = DEATH_RING_CAPACITY - 1;
const BUILDING_COLLAPSE_DURATION_SEC = 0.65;
const UNIT_DEATH_DURATION_SEC = 0.55;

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

function resolveProjectileFrame(
  proj: RaidBattleState["projectiles"][number],
  buildings: RaidBattleState["buildings"],
): AtlasSpriteFrame {
  const c = proj.color;

  if (c === "#34D399" || c === "#22C55E" || c === "#10B981") {
    return TOWN_ATLAS_FRAMES.projHealOrb;
  }

  if (c === "#E0F2FE" || c === "#FFFFFF" || c === "#F8FAFC") {
    return TOWN_ATLAS_FRAMES.projSnowball;
  }

  if (c === "#06B6D4" || c === "#22D3EE" || c === "#67E8F9") {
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
  fx: RaidFxScratch,
): SkPicture {
  updateRaidFxScratch(fx, battle);

  const recorder = Skia.PictureRecorder();
  const canvas = recorder.beginRecording(RAID_ARENA_RECT);

  canvas.drawRect(RAID_PERIMETER_RECT, RAID_PERIMETER_PAINT);

  if (townAtlas !== null) {
    for (let i = 0; i < battle.buildings.length; i += 1) {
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
      RAID_DST_RECT.setXYWH(dstX, dstY, bld.drawWidth, drawH);
      canvas.drawImageRect(
        townAtlas,
        RAID_SRC_RECT,
        RAID_DST_RECT,
        RAID_IMG_PAINT,
      );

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

      if (bld.isDefense && bld.cooldownSec > 0.45) {
        const muzzleFrame =
          bld.spriteKey === "snowballCatapult"
            ? TOWN_ATLAS_FRAMES.muzzleCatapult
            : bld.spriteKey === "iceTrap"
              ? TOWN_ATLAS_FRAMES.muzzleIceTrap
              : TOWN_ATLAS_FRAMES.muzzleWatchtower;

        const muzzleAlpha = Math.min(1, (bld.cooldownSec - 0.45) / 0.35);
        const muzzleW = bld.spriteKey === "iceTrap" ? 76 : 64;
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

    for (let i = 0; i < battle.units.length; i += 1) {
      const u = battle.units[i];

      if (u.hp <= 0) {
        continue;
      }

      const safeDir = Math.max(0, Math.min(3, Math.floor(u.facingDir)));
      const roleRow = resolveUnitRoleRow(u.unitKey, u.roleRow);
      const isCaster = u.unitKey === "apothecary" || u.unitKey === "mystic";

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
      const dstX = u.x - drawSize * 0.5;
      const dstY = u.y - drawSize * 0.88;
      const hpRatio = Math.max(0, u.hp / Math.max(1, u.maxHp));

      RAID_SRC_RECT.setXYWH(sx, sy, VILLAGER_CELL_SIZE, VILLAGER_CELL_SIZE);
      RAID_DST_RECT.setXYWH(dstX, dstY, drawSize, drawSize);
      canvas.drawImageRect(
        villagersAtlas,
        RAID_SRC_RECT,
        RAID_DST_RECT,
        RAID_IMG_PAINT,
      );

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
      const cx = p.fromX + (p.toX - p.fromX) * p.progress;
      const cy = p.fromY + (p.toY - p.fromY) * p.progress;

      const angleDeg =
        (Math.atan2(p.toY - p.fromY, p.toX - p.fromX) * 180) / Math.PI;

      const projFrame = resolveProjectileFrame(p, battle.buildings);

      const drawW =
        projFrame === TOWN_ATLAS_FRAMES.projArrow
          ? 42
          : projFrame === TOWN_ATLAS_FRAMES.projIceShard
            ? 42
            : 28;

      const drawH = (projFrame.height / projFrame.width) * drawW;

      canvas.save();
      canvas.translate(cx, cy);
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
  const fxScratchRef = useRef<RaidFxScratch | null>(null);
  const townAtlasRef = useRef<SkImage | null>(null);
  const villagersAtlasRef = useRef<SkImage | null>(null);

  const [hud, setHud] = useState<RaidHudSnapshot>(() =>
    createHudSnapshot(initialBattle, false),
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

      // Keep outcome null on server raids until RAID_ENDED delivers authoritative settlement
      const nextHud: RaidHudSnapshot = {
        remainingSecInt: nextSecInt,
        destructionPct: snap.destructionPct,
        stars: snap.stars,
        seizedCoins: snap.seizedCoins,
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

    if (
      battleRef.current !== null &&
      (townAtlas !== null || villagersAtlas !== null)
    ) {
      raidPicture.set(
        recordRaidFramePicture(
          battleRef.current,
          townAtlas,
          villagersAtlas,
          getFxScratch(),
        ),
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
            <Text style={styles.lootText}>
              {town.id.startsWith("rival_")
                ? "Practice Siege"
                : hud.stars >= 1
                  ? `+${town.lootableTreasuryFc} FC (80%)`
                  : `Pool ${town.lootableTreasuryFc} FC`}
            </Text>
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
                getFxScratch(),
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
                        getFxScratch(),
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
                +{outcome.raiderTownTreasuryGainFc} FC to Town Treasury
              </Text>
              <Text style={styles.resultSubLine}>
                {outcome.won && !town.id.startsWith("rival_")
                  ? "80% Target Town Treasury"
                  : town.id.startsWith("rival_")
                    ? "Practice Siege (No Loot)"
                    : "Failed Raid (0 FC Looted)"}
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
  resultSubLine: {
    color: WOOD_THEME.inkSecondary,
    fontSize: 12,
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
