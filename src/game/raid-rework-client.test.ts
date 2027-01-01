import { describe, expect, test } from "bun:test";

import { findTownClusteredBuildingBlock } from "@/game/cluster-placement";
import {
  buildLivePlayerRaidBlueprint,
  clampUpgradeLevel,
  computeRaidOutcomeSummary,
  createRaidBattleState,
  deployRaidUnit,
  getArmyUpgradePreviewCost,
  getDefenseUpgradePreviewCost,
  getUpgradeStatMultiplier,
  RIVAL_TOWNS,
  stepRaidBattleInPlace,
  type RaidOutcomeSummary,
} from "@/game/raid-engine";
import {
  getArmyUnitSpec,
  type ArmyUnitKey,
} from "@/game/town-governance";
import { isCombatantVillagerRole } from "@/game/town-villagers";
import {
  canPlaceBuildingOnBlock,
  canPlacePropAtBlock,
  isBlockOccupiedByWellProp,
  isPlazaWellTile,
  type ValleyBuildingPlacement,
  type ValleyPropPlacement,
} from "@/game/valley-zones";
import { VILLAGER_ROLE_ROW, type VillagerRoleKey } from "@/game/villager-atlas";

describe("Raid Rework Client Alignment, Upgrades, Lockdown & Movable Well Suite", () => {
  test("1. RaidOutcomeSummary carries single raiderTownTreasuryGainFc field and aligns star/authority rules", () => {
    const playerTarget = buildLivePlayerRaidBlueprint({
      id: "town_2",
      name: "Frostholm",
      treasuryFc: 1000,
    });

    expect(playerTarget.lootableTreasuryFc).toBe(800);

    const wonState = createRaidBattleState(
      playerTarget,
      [{ unitKey: "ram", count: 4 }],
      "PLAYER",
    );

    wonState.stars = 3;
    wonState.destructionPct = 100;
    const wonSummary: RaidOutcomeSummary = computeRaidOutcomeSummary(wonState);

    expect(wonSummary.raiderTownTreasuryGainFc).toBe(800);
    expect(wonSummary.authorityDelta).toBe(13);

    const lostState = createRaidBattleState(
      playerTarget,
      [{ unitKey: "ram", count: 4 }],
      "PLAYER",
    );

    lostState.stars = 0;
    lostState.destructionPct = 35;
    const lostSummary = computeRaidOutcomeSummary(lostState);

    expect(lostSummary.won).toBe(false);
    expect(lostSummary.raiderTownTreasuryGainFc).toBe(0);
    expect(lostSummary.fishEarned).toBe(0);
    expect(lostSummary.firewoodEarned).toBe(0);
    expect(lostSummary.authorityDelta).toBe(-2);

    // NPC rival practice towns stay lootless
    const npcState = createRaidBattleState(
      RIVAL_TOWNS[0],
      [{ unitKey: "ram", count: 4 }],
      "PLAYER",
    );

    npcState.stars = 2;
    npcState.destructionPct = 75;
    const npcSummary = computeRaidOutcomeSummary(npcState);

    expect(npcSummary.won).toBe(true);
    expect(npcSummary.raiderTownTreasuryGainFc).toBe(0);
    expect(npcSummary.authorityDelta).toBe(10);

    // Star threshold on RIVAL_TOWNS[0] (4 buildings): 1/4 = 25% -> 0 stars; 2/4 = 50% -> 1 star
    const thresh4 = createRaidBattleState(
      RIVAL_TOWNS[0],
      [{ unitKey: "shieldguard", count: 1 }],
      "PLAYER",
    );

    expect(thresh4.buildings.length).toBe(4);
    thresh4.buildings[1].hp = 0; // non-TH watchtower
    stepRaidBattleInPlace(thresh4, 0.01);
    expect(thresh4.destructionPct).toBe(25);
    expect(thresh4.stars).toBe(0);

    thresh4.buildings[2].hp = 0; // 2/4 = 50% -> 1 star
    stepRaidBattleInPlace(thresh4, 0.01);
    expect(thresh4.destructionPct).toBe(50);
    expect(thresh4.stars).toBe(1);

    // Star threshold on RIVAL_TOWNS[1] (5 buildings): 2/5 = 40% -> 0 stars; 3/5 = 60% -> 1 star
    const thresh5 = createRaidBattleState(
      RIVAL_TOWNS[1],
      [{ unitKey: "shieldguard", count: 1 }],
      "PLAYER",
    );

    expect(thresh5.buildings.length).toBe(5);

    for (let i = 0; i < thresh5.buildings.length; i += 1) {
      if (!thresh5.buildings[i].isTownHall && i <= 2) {
        thresh5.buildings[i].hp = 0;
      }
    }

    stepRaidBattleInPlace(thresh5, 0.01);
    expect(thresh5.destructionPct).toBe(40);
    expect(thresh5.stars).toBe(0);

    thresh5.buildings[3].hp = 0;
    stepRaidBattleInPlace(thresh5, 0.01);
    expect(thresh5.destructionPct).toBe(60);
    expect(thresh5.stars).toBe(1);
  });

  test("1b. stepRaidBattleInPlace preserves active projectiles across ticks until progress >= 1", () => {
    const bp = buildLivePlayerRaidBlueprint({
      id: "town_proj",
      name: "ProjTown",
      treasuryFc: 500,
    });

    // Place an archer right in range of the watchtower so both tower & archer exchange projectiles
    const battle = deployRaidUnit(
      createRaidBattleState(bp, [{ unitKey: "archer", count: 1 }], "PLAYER"),
      "archer",
      450,
      620,
    );

    let sawActiveProjectile = false;
    let sawMidFlightRetention = false;

    for (let tick = 0; tick < 15; tick += 1) {
      const prevCount = battle.projectiles.length;

      stepRaidBattleInPlace(battle, 0.1);

      if (battle.projectiles.length > 0) {
        sawActiveProjectile = true;

        if (prevCount > 0 && battle.projectiles.some((p) => p.progress > 0 && p.progress < 1)) {
          sawMidFlightRetention = true;
        }
      }
    }

    expect(sawActiveProjectile).toBe(true);
    expect(sawMidFlightRetention).toBe(true);
  });

  test("2. Upgrade stat scaling (+12%/lv) and preview costs align with backend formulas and cap at Lv.5", () => {
    expect(clampUpgradeLevel(undefined)).toBe(1);
    expect(clampUpgradeLevel(0)).toBe(1);
    expect(clampUpgradeLevel(99)).toBe(5);

    expect(getUpgradeStatMultiplier(1)).toBeCloseTo(1.0, 6);
    expect(getUpgradeStatMultiplier(2)).toBeCloseTo(1.12, 6);
    expect(getUpgradeStatMultiplier(5)).toBeCloseTo(1.48, 6);

    const units: readonly ArmyUnitKey[] = [
      "shieldguard",
      "axeman",
      "archer",
      "rogue",
      "ram",
      "mystic",
      "apothecary",
    ];

    for (const unitKey of units) {
      const spec = getArmyUnitSpec(unitKey);

      for (let lv = 1; lv <= 9; lv += 1) {
        const cost = getArmyUpgradePreviewCost(unitKey, lv);

        expect(cost.maxLevel).toBe(false);
        expect(cost.fc).toBe(Math.floor(spec.coinCost * 6 * lv));
        expect(cost.food).toBe(2 * lv);
      }

      const maxCost = getArmyUpgradePreviewCost(unitKey, 10);

      expect(maxCost).toEqual({ fc: 0, food: 0, maxLevel: true });
    }

    const defenseChecks: readonly (readonly [
      "watchtower" | "catapult" | "trap" | "barracks",
      number,
    ])[] = [
      ["watchtower", 180],
      ["catapult", 220],
      ["trap", 120],
      ["barracks", 200],
    ];

    for (const [typedKind, baseFc] of defenseChecks) {
      for (let lv = 1; lv <= 4; lv += 1) {
        const cost = getDefenseUpgradePreviewCost(typedKind, lv);

        expect(cost.maxLevel).toBe(false);
        expect(cost.fc).toBe(baseFc * lv);
        expect(cost.food).toBe(2 * lv);
      }

      expect(getDefenseUpgradePreviewCost(typedKind, 5)).toEqual({
        fc: 0,
        food: 0,
        maxLevel: true,
      });
    }

    // Attacker deployed unit & defense building receive +12%/lv preview scaling
    const bpLv5 = buildLivePlayerRaidBlueprint({
      id: "town_2",
      name: "Bastion",
      treasuryFc: 500,
      defenseUpgrades: { watchtower: 5 },
    });

    const towerLv5 = bpLv5.buildings.find((b) => b.spriteKey === "guardWatchtower")!;

    expect(towerLv5.maxHp).toBe(Math.round((240 + bpLv5.tier * 25) * 1.48));
    expect(towerLv5.attackDps).toBe(Math.round((20 + bpLv5.tier * 3) * 1.48));

    const battle = deployRaidUnit(
      createRaidBattleState(
        bpLv5,
        [{ unitKey: "axeman", count: 1 }],
        "PLAYER",
        { axeman: 4 },
      ),
      "axeman",
      450,
      900,
    );

    const deployedAxeman = battle.units.find((u) => u.side === "ATTACKER")!;
    const baseSpec = getArmyUnitSpec("axeman");

    expect(deployedAxeman.maxHp).toBe(Math.round(baseSpec.hp * 1.42));
    expect(deployedAxeman.dps).toBe(Math.round(baseSpec.dps * 1.54));
  });

  test("3. isCombatantVillagerRole isolates guards/soldiers during TOWN_RAID_LOCKDOWN and hides all civilians", () => {
    const allRoles: readonly VillagerRoleKey[] = [
      "hero",
      "mayor",
      "citizen",
      "builder",
      "baker",
      "blacksmith",
      "lumberjack",
      "farmer",
      "rancher",
      "miller",
      "angler",
      "banker",
      "landlord",
      "police",
      "criminal",
      "priest",
      "unemployed",
      "miner",
      "shieldguard",
      "archer",
      "ram",
      "apothecary",
      "doctor",
      "travellerWayfarer",
      "travellerExplorer",
      "travellerTrader",
    ];

    expect(allRoles.length).toBe(Object.keys(VILLAGER_ROLE_ROW).length);

    for (const role of allRoles) {
      if (role === "police") {
        expect(isCombatantVillagerRole(role)).toBe(true);
      } else {
        expect(isCombatantVillagerRole(role)).toBe(false);
      }
    }
  });

  test("4. Movable Stone Well collision follows dynamic props without hardcoded (27.5, 50) reservation", () => {
    const buildings: readonly ValleyBuildingPlacement[] = [
      {
        id: "bld_town_hall",
        spriteKey: "townHall",
        blockX: 27,
        blockY: 47,
        drawWidth: 360,
      },
    ];

    const movedWells: readonly ValleyPropPlacement[] = [
      {
        id: "well_1",
        spriteKey: "stoneWell",
        blockX: 24,
        blockY: 47,
        drawWidth: 164,
      },
    ];

    // Old default plaza tile (27*4+2 = 110, 50*4+2 = 202) is NO LONGER a well tile
    expect(isPlazaWellTile(110, 202, movedWells)).toBe(false);
    expect(isBlockOccupiedByWellProp(27, 50, movedWells)).toBe(false);
    expect(
      canPlaceBuildingOnBlock(
        27,
        50,
        [
          ...buildings,
          { id: "probe_cottage", spriteKey: "cottage", blockX: 27, blockY: 50, drawWidth: 300 },
        ],
        "probe_cottage",
        movedWells,
      ),
    ).toBe(true);

    // Moved well at (24, 47) blocks its own tiles and rejects overlapping building or prop placement
    expect(isPlazaWellTile(24 * 4 + 2, 47 * 4 + 2, movedWells)).toBe(true);
    expect(isBlockOccupiedByWellProp(24, 47, movedWells)).toBe(true);
    expect(
      canPlaceBuildingOnBlock(
        24,
        47,
        [
          ...buildings,
          { id: "probe_blocked", spriteKey: "cottage", blockX: 24, blockY: 47, drawWidth: 300 },
        ],
        "probe_blocked",
        movedWells,
      ),
    ).toBe(false);

    // Cannot drop a well onto Town Hall (27, 47) or onto Lake (27, 48)
    expect(canPlacePropAtBlock(27, 47, buildings, movedWells, "well_1")).toBe(false);
    expect(canPlacePropAtBlock(27, 48, buildings, movedWells, "well_1")).toBe(false);
    // Valid free ground block (25, 47) succeeds
    expect(canPlacePropAtBlock(25, 47, buildings, movedWells, "well_1")).toBe(true);
  });

  test("5. Client Town-Centered Concentric-Ring Planner matches backend deterministic plot choices", () => {
    const baseBuildings: ValleyBuildingPlacement[] = [
      { id: "bld_town_hall", spriteKey: "townHall", blockX: 27, blockY: 47, drawWidth: 360 },
    ];

    const props: readonly ValleyPropPlacement[] = [
      { id: "prop_plaza_well", spriteKey: "stoneWell", blockX: 27.5, blockY: 50.02, drawWidth: 164 },
    ];

    const wt = findTownClusteredBuildingBlock(baseBuildings, {
      spriteKey: "guardWatchtower",
      props,
    });

    expect(wt).not.toBeNull();
    expect(wt!.ring).toBe(1);

    const nextBuildings: ValleyBuildingPlacement[] = [
      ...baseBuildings,
      {
        id: "bld_wt_1",
        spriteKey: "guardWatchtower",
        blockX: wt!.blockX,
        blockY: wt!.blockY,
        drawWidth: 260,
      },
    ];

    const cottage = findTownClusteredBuildingBlock(nextBuildings, {
      spriteKey: "cottage",
      props,
    });

    expect(cottage).not.toBeNull();
    expect(cottage!.ring).toBeGreaterThanOrEqual(wt!.ring);
    expect(cottage!.blockX === wt!.blockX && cottage!.blockY === wt!.blockY).toBe(false);
  });
});
