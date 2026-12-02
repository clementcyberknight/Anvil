import type { TownSpriteKey } from "@/game/town-atlas";
import {
  type ArmyUnitKey,
  getArmyUnitSpec,
  getRaidCommandRules,
  type OfficeHolder,
  type WarbandSlot,
} from "@/game/town-governance";
import { VILLAGER_ROLE_ROW } from "@/game/villager-atlas";

export type TacticalOrderKey = "rallyHorn" | "fishStewDrop" | "frostMistPotion";

export interface RivalBuildingTarget {
  readonly id: string;
  readonly spriteKey: TownSpriteKey;
  readonly label: string;
  readonly x: number;
  readonly y: number;
  readonly drawWidth: number;
  readonly maxHp: number;
  hp: number;
  readonly isDefense: boolean;
  readonly isLootBuilding: boolean;
  readonly isTownHall: boolean;
  readonly attackRange: number;
  readonly attackDps: number;
  readonly lootCoins: number;
  readonly lootFish: number;
  readonly lootFirewood: number;
  cooldownSec: number;
}

export interface RivalTownBlueprint {
  readonly id: string;
  readonly name: string;
  readonly tier: 1 | 2 | 3;
  readonly subtitle: string;
  readonly unvaultedPoolFc: number;
  readonly totalLootCoins: number;
  readonly totalLootFish: number;
  readonly totalLootFirewood: number;
  readonly defenderGuardCount: number;
  readonly buildings: readonly RivalBuildingTarget[];
}

export interface ActiveRaidUnit {
  readonly id: string;
  readonly side: "ATTACKER" | "DEFENDER";
  readonly unitKey: ArmyUnitKey | "guard";
  readonly roleRow: number;
  x: number;
  y: number;
  hp: number;
  readonly maxHp: number;
  readonly dps: number;
  readonly moveSpeed: number;
  readonly attackRange: number;
  readonly targetPriority: "DEFENSE" | "LOOT" | "ANY" | "ALLY_HEAL";
  facingDir: number;
  walkPhase: number;
  isMoving: boolean;
  attackPulse: number;
}

export interface RaidProjectile {
  readonly id: string;
  readonly fromX: number;
  readonly fromY: number;
  readonly toX: number;
  readonly toY: number;
  progress: number;
  readonly color: string;
}

export interface RaidBattleState {
  readonly town: RivalTownBlueprint;
  readonly officeHolder: OfficeHolder;
  remainingSec: number;
  buildings: RivalBuildingTarget[];
  units: ActiveRaidUnit[];
  projectiles: RaidProjectile[];
  readonly deployReserve: readonly WarbandSlot[];
  rallyRemainingSec: number;
  mistRemainingSec: number;
  readonly ordersUsed: readonly TacticalOrderKey[];
  seizedCoins: number;
  seizedFish: number;
  seizedFirewood: number;
  destructionPct: number;
  stars: 0 | 1 | 2 | 3;
  finished: boolean;
  readonly nextUnitSeq: number;
}

export interface RaidOutcomeSummary {
  readonly townId: string;
  readonly townName: string;
  readonly won: boolean;
  readonly stars: 0 | 1 | 2 | 3;
  readonly destructionPct: number;
  readonly playerCoinsEarned: number;
  readonly treasuryTributeCoins: number;
  readonly fishEarned: number;
  readonly firewoodEarned: number;
  readonly authorityDelta: number;
}

export const RAID_ARENA_WIDTH = 900;
export const RAID_ARENA_HEIGHT = 1100;
export const RAID_DURATION_SEC = 60;
const RAID_ATTRITION_SINK = 0.15;

export function buildLivePlayerRaidBlueprint(input: {
  readonly id: string;
  readonly name: string;
  readonly ownerDisplayName?: string | null;
  readonly treasuryFc: number;
  readonly unvaultedLootFc?: number;
  readonly npcCount?: number;
}): RivalTownBlueprint {
  const unvaultedPoolFc = Math.max(160, Math.round(input.treasuryFc));

  const totalLootCoins =
    input.unvaultedLootFc ?? Math.max(24, Math.floor(unvaultedPoolFc * 0.15));

  const hallCoins = Math.max(10, Math.round(totalLootCoins * 0.4));
  const storeCoins = Math.max(6, Math.round(totalLootCoins * 0.25));
  const marketCoins = Math.max(5, Math.round(totalLootCoins * 0.2));

  const towerCoins = Math.max(
    3,
    totalLootCoins - hallCoins - storeCoins - marketCoins,
  );

  const pop = input.npcCount ?? 20;
  const tier: 1 | 2 | 3 = pop >= 28 ? 3 : pop >= 24 ? 2 : 1;
  const guardCount = tier === 3 ? 4 : tier === 2 ? 3 : 2;
  const hallHp = 380 + tier * 40;
  const towerHp = 240 + tier * 25;
  const storeHp = 220 + tier * 20;
  const marketHp = 210 + tier * 20;

  const ownerLabel =
    input.ownerDisplayName !== undefined &&
    input.ownerDisplayName !== null &&
    input.ownerDisplayName.length > 0
      ? input.ownerDisplayName
      : "Player Founder";

  return {
    id: input.id,
    name: input.name,
    tier,
    subtitle: `${ownerLabel} · Treasury ${input.treasuryFc} FC`,
    unvaultedPoolFc,
    totalLootCoins,
    totalLootFish: 5,
    totalLootFirewood: 5,
    defenderGuardCount: guardCount,
    buildings: [
      {
        id: `${input.id}_raid_hall`,
        spriteKey: "townHall",
        label: `${input.name} Hall`,
        x: 450,
        y: 380,
        drawWidth: 190,
        maxHp: hallHp,
        hp: hallHp,
        isDefense: false,
        isLootBuilding: true,
        isTownHall: true,
        attackRange: 0,
        attackDps: 0,
        lootCoins: hallCoins,
        lootFish: 2,
        lootFirewood: 2,
        cooldownSec: 0,
      },
      {
        id: `${input.id}_raid_tower`,
        spriteKey: "guardWatchtower",
        label: "Garrison Watchtower",
        x: 450,
        y: 530,
        drawWidth: 126,
        maxHp: towerHp,
        hp: towerHp,
        isDefense: true,
        isLootBuilding: false,
        isTownHall: false,
        attackRange: 250,
        attackDps: 20 + tier * 3,
        lootCoins: towerCoins,
        lootFish: 0,
        lootFirewood: 0,
        cooldownSec: 0,
      },
      {
        id: `${input.id}_raid_store`,
        spriteKey: "sawmill",
        label: "Timber Sawmill",
        x: 265,
        y: 635,
        drawWidth: 170,
        maxHp: storeHp,
        hp: storeHp,
        isDefense: false,
        isLootBuilding: true,
        isTownHall: false,
        attackRange: 0,
        attackDps: 0,
        lootCoins: storeCoins,
        lootFish: 1,
        lootFirewood: 2,
        cooldownSec: 0,
      },
      {
        id: `${input.id}_raid_market`,
        spriteKey: "tradePost",
        label: "Market Trade Post",
        x: 635,
        y: 635,
        drawWidth: 170,
        maxHp: marketHp,
        hp: marketHp,
        isDefense: false,
        isLootBuilding: true,
        isTownHall: false,
        attackRange: 0,
        attackDps: 0,
        lootCoins: marketCoins,
        lootFish: 2,
        lootFirewood: 1,
        cooldownSec: 0,
      },
    ],
  };
}

export const RIVAL_TOWNS: readonly RivalTownBlueprint[] = [
  {
    id: "rival_ironcrag",
    name: "Ironcrag Hold",
    tier: 1,
    subtitle: "Border Lumber & Fish Outpost · 15% Unvaulted Loot",
    unvaultedPoolFc: 990,
    totalLootCoins: 148,
    totalLootFish: 4,
    totalLootFirewood: 5,
    defenderGuardCount: 2,
    buildings: [
      {
        id: "ic_hall",
        spriteKey: "townHall",
        label: "Ironcrag Town Hall",
        x: 450,
        y: 430,
        drawWidth: 196,
        maxHp: 420,
        hp: 420,
        isDefense: false,
        isLootBuilding: true,
        isTownHall: true,
        attackRange: 0,
        attackDps: 0,
        lootCoins: 52,
        lootFish: 1,
        lootFirewood: 1,
        cooldownSec: 0,
      },
      {
        id: "ic_tower_w",
        spriteKey: "guardWatchtower",
        label: "West Watchtower",
        x: 280,
        y: 520,
        drawWidth: 126,
        maxHp: 260,
        hp: 260,
        isDefense: true,
        isLootBuilding: false,
        isTownHall: false,
        attackRange: 230,
        attackDps: 24,
        lootCoins: 14,
        lootFish: 0,
        lootFirewood: 0,
        cooldownSec: 0,
      },
      {
        id: "ic_tower_e",
        spriteKey: "guardWatchtower",
        label: "East Watchtower",
        x: 620,
        y: 520,
        drawWidth: 126,
        maxHp: 260,
        hp: 260,
        isDefense: true,
        isLootBuilding: false,
        isTownHall: false,
        attackRange: 230,
        attackDps: 24,
        lootCoins: 14,
        lootFish: 0,
        lootFirewood: 0,
        cooldownSec: 0,
      },
      {
        id: "ic_trade",
        spriteKey: "tradePost",
        label: "Trade Post",
        x: 340,
        y: 660,
        drawWidth: 170,
        maxHp: 250,
        hp: 250,
        isDefense: false,
        isLootBuilding: true,
        isTownHall: false,
        attackRange: 0,
        attackDps: 0,
        lootCoins: 42,
        lootFish: 2,
        lootFirewood: 1,
        cooldownSec: 0,
      },
      {
        id: "ic_sawmill",
        spriteKey: "sawmill",
        label: "Sawmill",
        x: 560,
        y: 660,
        drawWidth: 172,
        maxHp: 230,
        hp: 230,
        isDefense: false,
        isLootBuilding: true,
        isTownHall: false,
        attackRange: 0,
        attackDps: 0,
        lootCoins: 26,
        lootFish: 1,
        lootFirewood: 3,
        cooldownSec: 0,
      },
    ],
  },
  {
    id: "rival_frostbite",
    name: "Frostbite Crossing",
    tier: 2,
    subtitle: "Fortified Market & Catapult Ridge · High Coin Loot",
    unvaultedPoolFc: 1690,
    totalLootCoins: 252,
    totalLootFish: 6,
    totalLootFirewood: 6,
    defenderGuardCount: 3,
    buildings: [
      {
        id: "fb_hall",
        spriteKey: "townHall",
        label: "Frostbite Town Hall",
        x: 450,
        y: 410,
        drawWidth: 196,
        maxHp: 520,
        hp: 520,
        isDefense: false,
        isLootBuilding: true,
        isTownHall: true,
        attackRange: 0,
        attackDps: 0,
        lootCoins: 76,
        lootFish: 1,
        lootFirewood: 2,
        cooldownSec: 0,
      },
      {
        id: "fb_bank",
        spriteKey: "bank",
        label: "Overflow Treasury",
        x: 300,
        y: 500,
        drawWidth: 174,
        maxHp: 340,
        hp: 340,
        isDefense: false,
        isLootBuilding: true,
        isTownHall: false,
        attackRange: 0,
        attackDps: 0,
        lootCoins: 84,
        lootFish: 0,
        lootFirewood: 0,
        cooldownSec: 0,
      },
      {
        id: "fb_catapult",
        spriteKey: "snowballCatapult",
        label: "Snowball Catapult",
        x: 610,
        y: 480,
        drawWidth: 146,
        maxHp: 300,
        hp: 300,
        isDefense: true,
        isLootBuilding: false,
        isTownHall: false,
        attackRange: 270,
        attackDps: 32,
        lootCoins: 18,
        lootFish: 0,
        lootFirewood: 0,
        cooldownSec: 0,
      },
      {
        id: "fb_tower_s",
        spriteKey: "guardWatchtower",
        label: "South Watchtower",
        x: 450,
        y: 620,
        drawWidth: 126,
        maxHp: 310,
        hp: 310,
        isDefense: true,
        isLootBuilding: false,
        isTownHall: false,
        attackRange: 240,
        attackDps: 28,
        lootCoins: 18,
        lootFish: 0,
        lootFirewood: 0,
        cooldownSec: 0,
      },
      {
        id: "fb_smokehouse",
        spriteKey: "smokehouse",
        label: "Smokehouse",
        x: 290,
        y: 680,
        drawWidth: 164,
        maxHp: 260,
        hp: 260,
        isDefense: false,
        isLootBuilding: true,
        isTownHall: false,
        attackRange: 0,
        attackDps: 0,
        lootCoins: 28,
        lootFish: 4,
        lootFirewood: 2,
        cooldownSec: 0,
      },
      {
        id: "fb_barracks",
        spriteKey: "barracks",
        label: "Watch Barracks",
        x: 615,
        y: 680,
        drawWidth: 170,
        maxHp: 300,
        hp: 300,
        isDefense: true,
        isLootBuilding: false,
        isTownHall: false,
        attackRange: 160,
        attackDps: 18,
        lootCoins: 28,
        lootFish: 1,
        lootFirewood: 2,
        cooldownSec: 0,
      },
    ],
  },
];

export function createRaidBattleState(
  town: RivalTownBlueprint,
  warband: readonly WarbandSlot[],
  officeHolder: OfficeHolder,
): RaidBattleState {
  const defenderUnits: ActiveRaidUnit[] = [];

  for (let i = 0; i < town.defenderGuardCount; i += 1) {
    const angle = (i / Math.max(1, town.defenderGuardCount)) * Math.PI * 2;

    defenderUnits.push({
      id: `def_guard_${i}`,
      side: "DEFENDER",
      unitKey: "guard",
      roleRow: VILLAGER_ROLE_ROW.police,
      x: 450 + Math.cos(angle) * 115,
      y: 540 + Math.sin(angle) * 85,
      hp: 150 + town.tier * 35,
      maxHp: 150 + town.tier * 35,
      dps: 18 + town.tier * 4,
      moveSpeed: 64,
      attackRange: 34,
      targetPriority: "ANY",
      facingDir: 0,
      walkPhase: i * 1.1,
      isMoving: false,
      attackPulse: 0,
    });
  }

  return {
    town,
    officeHolder,
    remainingSec: RAID_DURATION_SEC,
    buildings: town.buildings.map((b) => ({ ...b })),
    units: defenderUnits,
    projectiles: [],
    deployReserve: warband.map((s) => ({ ...s })),
    rallyRemainingSec: 0,
    mistRemainingSec: 0,
    ordersUsed: [],
    seizedCoins: 0,
    seizedFish: 0,
    seizedFirewood: 0,
    destructionPct: 0,
    stars: 0,
    finished: false,
    nextUnitSeq: 1,
  };
}

export function deployRaidUnit(
  state: RaidBattleState,
  unitKey: ArmyUnitKey,
  x: number,
  y: number,
): RaidBattleState {
  if (state.finished) {
    return state;
  }

  const slot = state.deployReserve.find((s) => s.unitKey === unitKey);

  if (slot === undefined || slot.count <= 0) {
    return state;
  }

  const spec = getArmyUnitSpec(unitKey);

  const nextReserve: WarbandSlot[] = [];

  for (let i = 0; i < state.deployReserve.length; i += 1) {
    const item = state.deployReserve[i];

    nextReserve.push(
      item.unitKey === unitKey ? { unitKey, count: item.count - 1 } : item,
    );
  }

  const clampedX = Math.max(70, Math.min(RAID_ARENA_WIDTH - 70, x));
  const clampedY = Math.max(120, Math.min(RAID_ARENA_HEIGHT - 120, y));

  const newUnit: ActiveRaidUnit = {
    id: `atk_${state.nextUnitSeq}`,
    side: "ATTACKER",
    unitKey,
    roleRow: spec.roleRow,
    x: clampedX,
    y: clampedY,
    hp: spec.hp,
    maxHp: spec.hp,
    dps: spec.dps,
    moveSpeed: spec.moveSpeed,
    attackRange: spec.attackRange,
    targetPriority: spec.targetPriority,
    facingDir: clampedY > 550 ? 2 : 0,
    walkPhase: state.nextUnitSeq * 0.7,
    isMoving: true,
    attackPulse: 0,
  };

  return {
    ...state,
    deployReserve: nextReserve,
    units: [...state.units, newUnit],
    nextUnitSeq: state.nextUnitSeq + 1,
  };
}

export function triggerTacticalOrder(
  state: RaidBattleState,
  order: TacticalOrderKey,
): RaidBattleState {
  if (state.finished || state.ordersUsed.includes(order)) {
    return state;
  }

  const nextOrders = [...state.ordersUsed, order];

  if (order === "rallyHorn") {
    return {
      ...state,
      rallyRemainingSec: 8,
      ordersUsed: nextOrders,
    };
  }

  if (order === "frostMistPotion") {
    return {
      ...state,
      mistRemainingSec: 5.5,
      ordersUsed: nextOrders,
    };
  }

  // Hot Fish Stew Drop: heals all living attackers by 38% max HP
  const healedUnits: ActiveRaidUnit[] = [];

  for (let i = 0; i < state.units.length; i += 1) {
    const u = state.units[i];

    if (u.side === "ATTACKER" && u.hp > 0) {
      healedUnits.push({
        ...u,
        hp: Math.min(u.maxHp, u.hp + u.maxHp * 0.38),
      });
    } else {
      healedUnits.push(u);
    }
  }

  return {
    ...state,
    units: healedUnits,
    ordersUsed: nextOrders,
  };
}

function calcDir(dx: number, dy: number, fallback: number): number {
  if (Math.abs(dx) < 0.2 && Math.abs(dy) < 0.2) {
    return fallback;
  }

  if (Math.abs(dx) >= Math.abs(dy)) {
    return dx >= 0 ? 1 : 3;
  }

  return dy >= 0 ? 0 : 2;
}

const GUARD_ENGAGE_DIST_SQ = 115 * 115;

/**
 * Zero-clone, squared-distance in-place battle stepper designed for 30–60fps
 * imperative Skia Picture rendering with zero React state churn or GC spikes.
 */
export function stepRaidBattleInPlace(
  state: RaidBattleState,
  dtSec: number,
): void {
  if (state.finished) {
    return;
  }

  const nextRemaining = Math.max(0, state.remainingSec - dtSec);
  const nextRally = Math.max(0, state.rallyRemainingSec - dtSec);
  const nextMist = Math.max(0, state.mistRemainingSec - dtSec);

  state.remainingSec = nextRemaining;
  state.rallyRemainingSec = nextRally;
  state.mistRemainingSec = nextMist;

  const buildings = state.buildings;
  const units = state.units;
  const projectiles = state.projectiles;

  // Compact active projectiles in place (zero array allocation)
  let projWrite = 0;

  for (let i = 0; i < projectiles.length; i += 1) {
    const p = projectiles[i];

    p.progress += dtSec * 3.4;

    if (p.progress < 1) {
      projectiles[projWrite] = p;
    }
  }

  projectiles.length = projWrite;

  let hasMysticAlive = false;

  for (let i = 0; i < units.length; i += 1) {
    const u = units[i];

    if (u.side === "ATTACKER" && u.hp > 0 && u.unitKey === "mystic") {
      hasMysticAlive = true;
      break;
    }
  }

  const towerSlowMult = hasMysticAlive ? 0.7 : 1.0;
  const rallySpeedMult = nextRally > 0 ? 1.28 : 1.0;
  const rallyDpsMult = nextRally > 0 ? 1.3 : 1.0;

  // 1. Update every living unit using squared-distance checks (zero Math.hypot)
  for (let i = 0; i < units.length; i += 1) {
    const u = units[i];

    if (u.hp <= 0) {
      continue;
    }

    const attackRangeSq = u.attackRange * u.attackRange;

    if (u.side === "ATTACKER") {
      if (u.targetPriority === "ALLY_HEAL") {
        let woundedIdx = -1;
        let lowestRatio = 0.95;

        for (let j = 0; j < units.length; j += 1) {
          const ally = units[j];

          if (ally.side === "ATTACKER" && ally.hp > 0 && j !== i) {
            const r = ally.hp / ally.maxHp;

            if (r < lowestRatio) {
              lowestRatio = r;
              woundedIdx = j;
            }
          }
        }

        if (woundedIdx >= 0) {
          const ally = units[woundedIdx];
          const dx = ally.x - u.x;
          const dy = ally.y - u.y;
          const distSq = dx * dx + dy * dy;

          if (distSq <= attackRangeSq) {
            ally.hp = Math.min(ally.maxHp, ally.hp + u.dps * dtSec);
            u.isMoving = false;
            u.facingDir = calcDir(dx, dy, u.facingDir);
            continue;
          }

          const dist = Math.sqrt(distSq);
          const step = u.moveSpeed * rallySpeedMult * dtSec;

          u.x += (dx / Math.max(dist, 1)) * step;
          u.y += (dy / Math.max(dist, 1)) * step;
          u.isMoving = true;
          u.walkPhase += step / 22;
          u.facingDir = calcDir(dx, dy, u.facingDir);
          continue;
        }
      }

      // Check nearby living defender guards first if within engagement distance
      let targetGuardIdx = -1;
      let bestGuardDistSq = GUARD_ENGAGE_DIST_SQ;

      if (u.targetPriority !== "LOOT") {
        for (let g = 0; g < units.length; g += 1) {
          const enemy = units[g];

          if (enemy.side === "DEFENDER" && enemy.hp > 0) {
            const edx = enemy.x - u.x;
            const edy = enemy.y - u.y;
            const dSq = edx * edx + edy * edy;

            if (dSq < bestGuardDistSq) {
              bestGuardDistSq = dSq;
              targetGuardIdx = g;
            }
          }
        }
      }

      if (targetGuardIdx >= 0) {
        const guard = units[targetGuardIdx];
        const dx = guard.x - u.x;
        const dy = guard.y - u.y;
        const distSq = dx * dx + dy * dy;

        if (distSq <= attackRangeSq) {
          guard.hp = Math.max(0, guard.hp - u.dps * rallyDpsMult * dtSec);
          u.isMoving = false;
          u.facingDir = calcDir(dx, dy, u.facingDir);
          continue;
        }

        const dist = Math.sqrt(distSq);
        const step = u.moveSpeed * rallySpeedMult * dtSec;

        u.x += (dx / Math.max(dist, 1)) * step;
        u.y += (dy / Math.max(dist, 1)) * step;
        u.isMoving = true;
        u.walkPhase += step / 22;
        u.facingDir = calcDir(dx, dy, u.facingDir);
        continue;
      }

      // Choose highest-priority standing building using squared-distance bucket
      let targetBldIdx = -1;
      let bestDistSq = Number.POSITIVE_INFINITY;
      let bestPreferred = false;

      for (let b = 0; b < buildings.length; b += 1) {
        const bld = buildings[b];

        if (bld.hp <= 0) {
          continue;
        }

        const preferred =
          (u.targetPriority === "DEFENSE" && bld.isDefense) ||
          (u.targetPriority === "LOOT" && bld.isLootBuilding);

        if (bestPreferred && !preferred) {
          continue;
        }

        const bdx = bld.x - u.x;
        const bdy = bld.y - u.y;
        const dSq = bdx * bdx + bdy * bdy;

        if ((preferred && !bestPreferred) || dSq < bestDistSq) {
          bestPreferred = preferred;
          bestDistSq = dSq;
          targetBldIdx = b;
        }
      }

      if (targetBldIdx >= 0) {
        const bld = buildings[targetBldIdx];
        const dx = bld.x - u.x;
        const dy = bld.y - u.y;
        const distSq = dx * dx + dy * dy;
        const engageRadius = u.attackRange + bld.drawWidth * 0.28;

        if (distSq <= engageRadius * engageRadius) {
          const defenseBonus = u.unitKey === "ram" && bld.isDefense ? 1.8 : 1.0;

          const dmg = u.dps * rallyDpsMult * defenseBonus * dtSec;
          const prevHp = bld.hp;

          bld.hp = Math.max(0, bld.hp - dmg);
          u.isMoving = false;
          u.facingDir = calcDir(dx, dy, u.facingDir);
          u.attackPulse += dtSec;

          if (u.attackRange > 80 && u.attackPulse >= 0.7) {
            u.attackPulse = 0;
            projectiles.push({
              id: `proj_u_${i}_${Math.round(nextRemaining * 100)}`,
              fromX: u.x,
              fromY: u.y - 26,
              toX: bld.x,
              toY: bld.y - 20,
              progress: 0,
              color: u.unitKey === "mystic" ? "#A855F7" : "#38BDF8",
            });
          }

          if (prevHp > 0 && bld.hp <= 0) {
            state.seizedCoins += bld.lootCoins;
            state.seizedFish += bld.lootFish;
            state.seizedFirewood += bld.lootFirewood;
          }
        } else {
          const dist = Math.sqrt(distSq);
          const step = u.moveSpeed * rallySpeedMult * dtSec;

          u.x += (dx / Math.max(dist, 1)) * step;
          u.y += (dy / Math.max(dist, 1)) * step;
          u.isMoving = true;
          u.walkPhase += step / 22;
          u.facingDir = calcDir(dx, dy, u.facingDir);
        }
      }
    } else {
      // Defending Town Guard intercepts nearest visible attacker
      if (nextMist > 0) {
        u.isMoving = false;
        continue;
      }

      let targetAtkIdx = -1;
      let bestDistSq = Number.POSITIVE_INFINITY;

      for (let a = 0; a < units.length; a += 1) {
        const atk = units[a];

        if (atk.side === "ATTACKER" && atk.hp > 0) {
          const adx = atk.x - u.x;
          const ady = atk.y - u.y;
          const dSq = adx * adx + ady * ady;

          if (dSq < bestDistSq) {
            bestDistSq = dSq;
            targetAtkIdx = a;
          }
        }
      }

      if (targetAtkIdx >= 0) {
        const atk = units[targetAtkIdx];
        const dx = atk.x - u.x;
        const dy = atk.y - u.y;
        const distSq = dx * dx + dy * dy;

        if (distSq <= attackRangeSq) {
          atk.hp = Math.max(0, atk.hp - u.dps * dtSec);
          u.isMoving = false;
          u.facingDir = calcDir(dx, dy, u.facingDir);
        } else {
          const dist = Math.sqrt(distSq);
          const step = u.moveSpeed * dtSec;

          u.x += (dx / Math.max(dist, 1)) * step;
          u.y += (dy / Math.max(dist, 1)) * step;
          u.isMoving = true;
          u.walkPhase += step / 22;
          u.facingDir = calcDir(dx, dy, u.facingDir);
        }
      }
    }
  }

  // 2. Defending Watchtowers & Snowball Catapults fire at visible attackers
  if (nextMist <= 0) {
    for (let b = 0; b < buildings.length; b += 1) {
      const bld = buildings[b];

      if (!bld.isDefense || bld.hp <= 0 || bld.attackDps <= 0) {
        continue;
      }

      bld.cooldownSec = Math.max(0, bld.cooldownSec - dtSec * towerSlowMult);

      let nearestAtk = -1;
      let bestDistSq = bld.attackRange * bld.attackRange;

      for (let a = 0; a < units.length; a += 1) {
        const atk = units[a];

        if (atk.side === "ATTACKER" && atk.hp > 0) {
          const adx = atk.x - bld.x;
          const ady = atk.y - bld.y;
          const dSq = adx * adx + ady * ady;

          if (dSq < bestDistSq) {
            bestDistSq = dSq;
            nearestAtk = a;
          }
        }
      }

      if (nearestAtk >= 0 && bld.cooldownSec <= 0) {
        const target = units[nearestAtk];

        target.hp = Math.max(0, target.hp - bld.attackDps * 0.85);
        bld.cooldownSec = 0.85;
        projectiles.push({
          id: `proj_b_${b}_${Math.round(nextRemaining * 100)}`,
          fromX: bld.x,
          fromY: bld.y - 54,
          toX: target.x,
          toY: target.y - 24,
          progress: 0,
          color: bld.spriteKey === "snowballCatapult" ? "#E0F2FE" : "#F59E0B",
        });
      }
    }
  }

  // Compact living units in place + check attackersAlive in one pass
  let unitWrite = 0;
  let attackersAlive = false;

  for (let i = 0; i < units.length; i += 1) {
    const u = units[i];

    if (u.hp > 0) {
      units[unitWrite] = u;
      unitWrite += 1;

      if (u.side === "ATTACKER") {
        attackersAlive = true;
      }
    }
  }

  units.length = unitWrite;

  // 3. Calculate destruction %, stars, and finish condition
  let destroyedCount = 0;
  let townHallDown = false;

  for (let b = 0; b < buildings.length; b += 1) {
    if (buildings[b].hp <= 0) {
      destroyedCount += 1;

      if (buildings[b].isTownHall) {
        townHallDown = true;
      }
    }
  }

  const destructionPct = Math.round(
    (destroyedCount / Math.max(1, buildings.length)) * 100,
  );

  let stars: 0 | 1 | 2 | 3 = 0;

  if (destructionPct >= 100) {
    stars = 3;
  } else if (townHallDown && destructionPct >= 40) {
    stars = 2;
  } else if (destructionPct >= 40 || townHallDown) {
    stars = 1;
  }

  let reserveRemaining = 0;

  for (let i = 0; i < state.deployReserve.length; i += 1) {
    reserveRemaining += state.deployReserve[i].count;
  }

  const allCleared = destroyedCount === buildings.length;
  const outOfTroops = reserveRemaining === 0 && !attackersAlive;

  state.destructionPct = destructionPct;
  state.stars = stars;
  state.finished = nextRemaining <= 0 || allCleared || outOfTroops;
}

export function computeRaidOutcomeSummary(
  state: RaidBattleState,
): RaidOutcomeSummary {
  const rules = getRaidCommandRules(state.officeHolder);

  const netAfterAttrition = Math.round(
    state.seizedCoins * (1 - RAID_ATTRITION_SINK),
  );

  const playerCoinsEarned = Math.round(
    (netAfterAttrition * rules.playerLootSharePct) / 100,
  );

  const treasuryTributeCoins = Math.round(
    (netAfterAttrition * rules.treasuryTributePct) / 100,
  );

  const won = state.stars >= 1;
  const authorityDelta = won ? state.stars * 18 : -10;

  return {
    townId: state.town.id,
    townName: state.town.name,
    won,
    stars: state.stars,
    destructionPct: state.destructionPct,
    playerCoinsEarned,
    treasuryTributeCoins,
    fishEarned: state.seizedFish,
    firewoodEarned: state.seizedFirewood,
    authorityDelta,
  };
}
