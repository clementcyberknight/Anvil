import type { GameIconKey } from "@/game/icon-atlas";
import {
  TOWN_VILLAGERS,
  type TownVillagerProfile,
} from "@/game/town-villagers";
import type { Season } from "@/game/types";
import { VILLAGER_ROLE_ROW, type VillagerRoleKey } from "@/game/villager-atlas";

export type OfficeHolder =
  | "PLAYER"
  | "NPC_MAYOR"
  | "AI_BARNABY"
  | "AI_STERLING"
  | "AI_VESPER";

export type WinterPolicy =
  | "FULL_CUSHION"
  | "TARGETED_ESSENTIALS"
  | "MODERATE_RELIEF"
  | "AUSTERITY";

export type ArmyUnitKey =
  | "shieldguard"
  | "axeman"
  | "archer"
  | "rogue"
  | "ram"
  | "mystic"
  | "apothecary";

export interface ArmyUnitSpec {
  readonly key: ArmyUnitKey;
  readonly name: string;
  readonly roleSummary: string;
  readonly villagerRole: VillagerRoleKey;
  readonly roleRow: number;
  readonly iconKey: GameIconKey;
  readonly coinCost: number;
  readonly fishStewCost: number;
  readonly hp: number;
  readonly dps: number;
  readonly moveSpeed: number;
  readonly attackRange: number;
  readonly targetPriority: "DEFENSE" | "LOOT" | "ANY" | "ALLY_HEAL";
  readonly lootCarryMult: number;
}

export interface WarbandSlot {
  readonly unitKey: ArmyUnitKey;
  readonly count: number;
}

export interface WarBountyContract {
  readonly id: string;
  readonly targetTownId: string;
  readonly targetTownName: string;
  readonly rewardCoins: number;
  readonly approvalBonusPct: number;
  readonly completed: boolean;
}

export const MIN_BUSINESS_TAX_PCT = 0;
export const MAX_BUSINESS_TAX_PCT = 200;

export interface TownGovernanceState {
  readonly officeHolder: OfficeHolder;
  readonly officeHolderNpcId: string | null;
  readonly officeHolderName: string;
  readonly taxRatePct: number; // 0..200
  readonly winterPolicy: WinterPolicy;
  readonly townTreasuryFc: number;
  readonly approvalPct: number; // 0..100
  readonly authorityRank: number;
  readonly raidsWon: number;
  readonly reliefDonations: number;
  readonly electionCount: number;
  /** Seasonal `cycleNumber` of the last Summer election (`-1` if none yet). */
  readonly lastElectionCycle: number;
  /** Seasonal `cycleNumber` when Barracks upkeep was last auto-deducted from Treasury. */
  readonly lastBarracksPayCycle?: number;
  readonly warband: readonly WarbandSlot[];
  readonly activeBounty: WarBountyContract;
}

export interface RaidCommandRules {
  readonly mode: "OFFICIAL_MARSHAL" | "PRIVATEER";
  readonly modeLabel: string;
  readonly maxArmyCount: number;
  readonly trainingDiscountPct: number;
  readonly playerLootSharePct: number;
  readonly treasuryTributePct: number;
}

export interface ElectionBallotResult {
  readonly winner: OfficeHolder;
  readonly playerVotes: number;
  readonly rivalVotes: number;
  readonly rivalCandidate: OfficeHolder;
  readonly rivalNpcId: string | null;
  readonly rivalName: string;
  readonly rivalDriveLabel: string;
  readonly playerWon: boolean;
  readonly headline: string;
  readonly sampleQuotes: readonly string[];
}

export const OFFICE_HOLDER_META: Record<
  OfficeHolder,
  { readonly name: string; readonly title: string; readonly roleRow: number }
> = {
  PLAYER: {
    name: "Koda (You)",
    title: "Elected Mayor & Town Marshal",
    roleRow: VILLAGER_ROLE_ROW.hero,
  },
  NPC_MAYOR: {
    name: "Elected Rival",
    title: "Ambitious Challenger (AI Mayor)",
    roleRow: VILLAGER_ROLE_ROW.mayor,
  },
  AI_BARNABY: {
    name: "Elected Rival",
    title: "Civic Rival (AI Mayor)",
    roleRow: VILLAGER_ROLE_ROW.mayor,
  },
  AI_STERLING: {
    name: "Oligarch Rival",
    title: "Wealth Contender (AI Mayor)",
    roleRow: VILLAGER_ROLE_ROW.landlord,
  },
  AI_VESPER: {
    name: "Zealot Rival",
    title: "Frost Faction Leader (AI Mayor)",
    roleRow: VILLAGER_ROLE_ROW.cultist,
  },
};

export const ARMY_UNIT_SPECS: readonly ArmyUnitSpec[] = [
  {
    key: "shieldguard",
    name: "Shieldguard",
    roleSummary: "Heavy Tank · Draws Watchtower fire",
    villagerRole: "shieldguard",
    roleRow: VILLAGER_ROLE_ROW.shieldguard,
    iconKey: "kiteShield",
    coinCost: 24,
    fishStewCost: 1,
    hp: 260,
    dps: 18,
    moveSpeed: 58,
    attackRange: 34,
    targetPriority: "DEFENSE",
    lootCarryMult: 1,
  },
  {
    key: "axeman",
    name: "Battle-Axeman",
    roleSummary: "Melee Bruiser · High building DPS",
    villagerRole: "lumberjack",
    roleRow: VILLAGER_ROLE_ROW.lumberjack,
    iconKey: "battleAxe",
    coinCost: 20,
    fishStewCost: 1,
    hp: 155,
    dps: 34,
    moveSpeed: 74,
    attackRange: 34,
    targetPriority: "ANY",
    lootCarryMult: 1,
  },
  {
    key: "archer",
    name: "Ice-Archer",
    roleSummary: "Ranged DPS · Snipes towers & guards",
    villagerRole: "archer",
    roleRow: VILLAGER_ROLE_ROW.archer,
    iconKey: "iceCrystal",
    coinCost: 22,
    fishStewCost: 1,
    hp: 105,
    dps: 28,
    moveSpeed: 72,
    attackRange: 145,
    targetPriority: "DEFENSE",
    lootCarryMult: 1,
  },
  {
    key: "rogue",
    name: "Raider Rogue",
    roleSummary: "1.6× Speed · 2× Loot from Trade Post",
    villagerRole: "criminal",
    roleRow: VILLAGER_ROLE_ROW.criminal,
    iconKey: "frostCoin",
    coinCost: 18,
    fishStewCost: 0,
    hp: 95,
    dps: 24,
    moveSpeed: 112,
    attackRange: 32,
    targetPriority: "LOOT",
    lootCarryMult: 2,
  },
  {
    key: "ram",
    name: "Timber Ram Sapper",
    roleSummary: "3× Damage to Watchtowers & Catapults",
    villagerRole: "ram",
    roleRow: VILLAGER_ROLE_ROW.ram,
    iconKey: "anvilBreaker",
    coinCost: 34,
    fishStewCost: 1,
    hp: 210,
    dps: 54,
    moveSpeed: 64,
    attackRange: 36,
    targetPriority: "DEFENSE",
    lootCarryMult: 1,
  },
  {
    key: "mystic",
    name: "Frost Mystic",
    roleSummary: "Slows enemy Watchtowers by 30%",
    villagerRole: "cultist",
    roleRow: VILLAGER_ROLE_ROW.cultist,
    iconKey: "frostMistPotion",
    coinCost: 30,
    fishStewCost: 1,
    hp: 120,
    dps: 22,
    moveSpeed: 68,
    attackRange: 130,
    targetPriority: "DEFENSE",
    lootCarryMult: 1,
  },
  {
    key: "apothecary",
    name: "Field Apothecary",
    roleSummary: "Heals wounded Yetis mid-raid",
    villagerRole: "apothecary",
    roleRow: VILLAGER_ROLE_ROW.apothecary,
    iconKey: "healingSalve",
    coinCost: 28,
    fishStewCost: 1,
    hp: 115,
    dps: 26,
    moveSpeed: 70,
    attackRange: 125,
    targetPriority: "ALLY_HEAL",
    lootCarryMult: 1,
  },
];

export function getArmyUnitSpec(key: ArmyUnitKey): ArmyUnitSpec {
  for (let i = 0; i < ARMY_UNIT_SPECS.length; i += 1) {
    if (ARMY_UNIT_SPECS[i].key === key) {
      return ARMY_UNIT_SPECS[i];
    }
  }

  return ARMY_UNIT_SPECS[0];
}

export function createDefaultGovernanceState(): TownGovernanceState {
  return {
    officeHolder: "PLAYER",
    officeHolderNpcId: null,
    officeHolderName: "Koda (You)",
    taxRatePct: 10,
    winterPolicy: "TARGETED_ESSENTIALS",
    townTreasuryFc: 620,
    approvalPct: 64,
    authorityRank: 100,
    raidsWon: 0,
    reliefDonations: 0,
    electionCount: 0,
    lastElectionCycle: -1,
    warband: [
      { unitKey: "shieldguard", count: 2 },
      { unitKey: "axeman", count: 2 },
      { unitKey: "archer", count: 2 },
      { unitKey: "rogue", count: 2 },
    ],
    activeBounty: {
      id: "bounty_ironcrag_1",
      targetTownId: "rival_ironcrag",
      targetTownName: "Ironcrag Hold",
      rewardCoins: 140,
      approvalBonusPct: 15,
      completed: false,
    },
  };
}

/**
 * Dual-Power War Command rules synced directly with economy-sim/economy_model.py:
 *   - Elected Mayor: 100% Barracks Cap (16), -25% Treasury gear subsidy, 80% personal / 20% Treasury
 *   - Privateer (Voted Out): 75% Warband Cap (12), full gear cost, 86% personal (14% smuggling tariff)
 */
export function getRaidCommandRules(
  officeHolder: OfficeHolder,
): RaidCommandRules {
  if (officeHolder === "PLAYER") {
    return {
      mode: "OFFICIAL_MARSHAL",
      modeLabel: "Official Town Marshal",
      maxArmyCount: 16,
      trainingDiscountPct: 25,
      playerLootSharePct: 80,
      treasuryTributePct: 20,
    };
  }

  return {
    mode: "PRIVATEER",
    modeLabel: "Privateer Warlord",
    maxArmyCount: 12,
    trainingDiscountPct: 0,
    playerLootSharePct: 86,
    treasuryTributePct: 0,
  };
}

export function getTotalWarbandCount(warband: readonly WarbandSlot[]): number {
  let total = 0;

  for (let i = 0; i < warband.length; i += 1) {
    total += warband[i].count;
  }

  return total;
}

export interface ArmyBudgetUnitBreakdown {
  readonly spec: ArmyUnitSpec;
  readonly count: number;
  readonly upkeepPerUnitFc: number;
  readonly totalUpkeepFc: number;
  readonly squadPower: number;
}

export interface ArmyTreasuryBudget {
  readonly totalUnits: number;
  readonly totalPower: number;
  readonly upkeepPerCycleFc: number;
  readonly allocatedBudgetFc: number;
  readonly treasurySharePct: number;
  readonly shortfallFc: number;
  readonly status: "FUNDED" | "STRAINED" | "DEFICIT";
  readonly units: readonly ArmyBudgetUnitBreakdown[];
}

export function getUnitUpkeepPerCycleFc(spec: ArmyUnitSpec): number {
  return Math.max(4, Math.round(spec.coinCost * 0.25));
}

/**
 * Computes the Town Treasury budget allocated to sustain the active army.
 * Larger armies require a bigger upkeep share from the Town Treasury each cycle.
 */
export function computeArmyTreasuryBudget(
  warband: readonly WarbandSlot[],
  townTreasuryFc: number
): ArmyTreasuryBudget {
  const countByKey = new Map<ArmyUnitKey, number>();

  for (let i = 0; i < warband.length; i += 1) {
    countByKey.set(warband[i].unitKey, Math.max(0, warband[i].count));
  }

  const units: ArmyBudgetUnitBreakdown[] = [];
  let totalUnits = 0;
  let totalPower = 0;
  let upkeepPerCycleFc = 0;

  for (let i = 0; i < ARMY_UNIT_SPECS.length; i += 1) {
    const spec = ARMY_UNIT_SPECS[i];
    const count = countByKey.get(spec.key) ?? 0;
    const upkeepPerUnitFc = getUnitUpkeepPerCycleFc(spec);
    const totalUpkeepFc = count * upkeepPerUnitFc;
    const squadPower = count * Math.round(spec.hp / 10 + spec.dps * 2);

    totalUnits += count;
    totalPower += squadPower;
    upkeepPerCycleFc += totalUpkeepFc;

    units.push({
      spec,
      count,
      upkeepPerUnitFc,
      totalUpkeepFc,
      squadPower,
    });
  }

  const safeTreasury = Math.max(0, townTreasuryFc);
  const allocatedBudgetFc = Math.min(safeTreasury, upkeepPerCycleFc);
  const shortfallFc = Math.max(0, upkeepPerCycleFc - safeTreasury);

  const treasurySharePct =
    upkeepPerCycleFc <= 0
      ? 0
      : safeTreasury <= 0
        ? 100
        : Math.min(100, Math.round((upkeepPerCycleFc / safeTreasury) * 100));

  const status: ArmyTreasuryBudget["status"] =
    shortfallFc > 0
      ? "DEFICIT"
      : treasurySharePct >= 40
        ? "STRAINED"
        : "FUNDED";

  return {
    totalUnits,
    totalPower,
    upkeepPerCycleFc,
    allocatedBudgetFc,
    treasurySharePct,
    shortfallFc,
    status,
    units,
  };
}

export const JOBS_PER_ECONOMY_BUILDING = 2;

const ECONOMY_BUILDING_SPRITE_KEYS = new Set<string>([
  "bank",
  "bakery",
  "tradePost",
  "blacksmith",
  "minehead",
  "sawmill",
  "windmill",
  "builderShop",
  "yakBarn",
  "cheeseCellar",
  "fishingPier",
  "smokehouse",
]);

export interface SeasonalBarracksUpkeepResult {
  readonly applied: boolean;
  readonly deductedFc: number;
  readonly shortfallFc: number;
  readonly totalSoldiers: number;
  readonly nextGovernance: TownGovernanceState;
}

/**
 * Automatically deducts Barracks upkeep (feeding, training, and paying every
 * enlisted soldier NPC) from the Town Treasury once per season cycle.
 */
export function applySeasonalBarracksUpkeep(
  gov: TownGovernanceState,
  seasonCycleNumber: number
): SeasonalBarracksUpkeepResult {
  const prevCycle = gov.lastBarracksPayCycle ?? -1;

  if (seasonCycleNumber <= prevCycle) {
    return {
      applied: false,
      deductedFc: 0,
      shortfallFc: 0,
      totalSoldiers: getTotalWarbandCount(gov.warband),
      nextGovernance: gov,
    };
  }

  const budget = computeArmyTreasuryBudget(gov.warband, gov.townTreasuryFc);

  if (budget.totalUnits <= 0 || budget.allocatedBudgetFc <= 0) {
    return {
      applied: true,
      deductedFc: 0,
      shortfallFc: 0,
      totalSoldiers: 0,
      nextGovernance: {
        ...gov,
        lastBarracksPayCycle: seasonCycleNumber,
      },
    };
  }

  const deductedFc = Math.min(gov.townTreasuryFc, budget.allocatedBudgetFc);
  const shortfallFc = Math.max(0, budget.allocatedBudgetFc - deductedFc);
  const nextTreasury = Math.max(0, gov.townTreasuryFc - deductedFc);

  const nextApproval =
    shortfallFc > 0
      ? Math.max(5, gov.approvalPct - 6)
      : Math.min(100, gov.approvalPct + 1);

  return {
    applied: true,
    deductedFc,
    shortfallFc,
    totalSoldiers: budget.totalUnits,
    nextGovernance: {
      ...gov,
      townTreasuryFc: nextTreasury,
      approvalPct: nextApproval,
      lastBarracksPayCycle: seasonCycleNumber,
    },
  };
}

export function countEconomyBuildings(
  buildings: readonly { readonly spriteKey: string }[]
): number {
  let count = 0;

  for (let i = 0; i < buildings.length; i += 1) {
    if (ECONOMY_BUILDING_SPRITE_KEYS.has(buildings[i].spriteKey)) {
      count += 1;
    }
  }

  return count;
}

export interface SocietyDriftReport {
  readonly residentialCount: number;
  readonly economyBuildingCount: number;
  readonly jobCapacity: number;
  readonly populationCount: number;
  readonly surplusPopulation: number;
  readonly driftPct: number;
  readonly approvalPenaltyPct: number;
  readonly tier: "BALANCED" | "RISING_DRIFT" | "HIGH_DRIFT";
}

/**
 * Measures societal drift when residential cottages outpace economy-contributing
 * buildings (bakeries, mills, forges, markets, barns, banks, piers).
 */
export function computeSocietyDriftReport(
  residentialCount: number,
  economyBuildingCount: number,
  populationCount: number
): SocietyDriftReport {
  const safeEcon = Math.max(0, economyBuildingCount);
  const safePop = Math.max(1, populationCount);
  const jobCapacity = safeEcon * JOBS_PER_ECONOMY_BUILDING;
  const surplusPopulation = Math.max(0, populationCount - jobCapacity);
  const driftPct = Math.min(100, Math.round((surplusPopulation / safePop) * 100));
  const approvalPenaltyPct = Math.min(25, Math.round(driftPct * 0.45));

  const tier: SocietyDriftReport["tier"] =
    driftPct > 30 ? "HIGH_DRIFT" : driftPct > 10 ? "RISING_DRIFT" : "BALANCED";

  return {
    residentialCount,
    economyBuildingCount: safeEcon,
    jobCapacity,
    populationCount,
    surplusPopulation,
    driftPct,
    approvalPenaltyPct,
    tier,
  };
}

export function getUnitTrainingCoinCost(
  unit: ArmyUnitSpec,
  officeHolder: OfficeHolder,
): number {
  const rules = getRaidCommandRules(officeHolder);

  return Math.max(
    8,
    Math.round(unit.coinCost * (1 - rules.trainingDiscountPct / 100)),
  );
}

export function computeProjectedApproval(
  gov: TownGovernanceState,
  season: Season,
): number {
  // Tax fairness pillar: 10% is neutral; >12% hurts fast, <=8% boosts approval
  const taxScore = 62 + (10 - gov.taxRatePct) * 3.8;

  // Winter survival pillar
  let policyBonus = 0;

  if (season === "WINTER") {
    if (gov.winterPolicy === "FULL_CUSHION") policyBonus = 16;
    else if (gov.winterPolicy === "TARGETED_ESSENTIALS") policyBonus = 8;
    else if (gov.winterPolicy === "MODERATE_RELIEF") policyBonus = -4;
    else policyBonus = -20;
  } else {
    policyBonus = gov.winterPolicy === "AUSTERITY" ? -4 : 6;
  }

  const raidPrideBonus = Math.min(18, gov.raidsWon * 5);
  const reliefBonus = Math.min(26, gov.reliefDonations * 9);

  return Math.max(
    10,
    Math.min(
      98,
      Math.round(taxScore + policyBonus + raidPrideBonus + reliefBonus),
    ),
  );
}

export interface RivalContenderSummary {
  readonly officeHolder: OfficeHolder;
  readonly contender: TownVillagerProfile;
  readonly driveLabel: string;
}

export function pickRivalContender(
  villagers: readonly TownVillagerProfile[] = TOWN_VILLAGERS,
): RivalContenderSummary {
  let topAspirant: TownVillagerProfile | null = null;
  let topAspirantScore = -1;
  let fallback: TownVillagerProfile = villagers[0] ?? TOWN_VILLAGERS[0];
  let fallbackScore = -1;

  for (let i = 0; i < villagers.length; i += 1) {
    const v = villagers[i];

    if (v.isHero) {
      continue;
    }

    const score = v.campaignSupportPct * 2 + v.ambitionLevel + v.coins * 0.05;

    if (v.ambitionDrive === "MAYOR_ASPIRANT" && score > topAspirantScore) {
      topAspirantScore = score;
      topAspirant = v;
    } else if (score > fallbackScore) {
      fallbackScore = score;
      fallback = v;
    }
  }

  const chosen = topAspirant ?? fallback;

  return {
    officeHolder: "NPC_MAYOR",
    contender: chosen,
    driveLabel:
      chosen.ambitionDrive === "MAYOR_ASPIRANT"
        ? "Mayor Aspirant"
        : chosen.ambitionDrive === "RUTHLESS_WEALTH"
          ? "Ruthless Profiteer"
          : chosen.archetype,
  };
}

export function pickRivalCandidate(
  gov: TownGovernanceState,
  villagers: readonly TownVillagerProfile[] = TOWN_VILLAGERS,
): OfficeHolder {
  if (gov.officeHolder !== "PLAYER" && gov.officeHolder !== "NPC_MAYOR") {
    return gov.officeHolder;
  }

  return pickRivalContender(villagers).officeHolder;
}

/**
 * Deterministic Town Hall Election: every autonomous Yeti citizen casts a real ballot!
 */
export function runTownElection(
  gov: TownGovernanceState,
  season: Season,
  activeVillagers: readonly TownVillagerProfile[] = TOWN_VILLAGERS,
): ElectionBallotResult {
  const rivalInfo = pickRivalContender(activeVillagers);
  const rival = rivalInfo.officeHolder;
  const rivalName = rivalInfo.contender.name;

  const effectiveApproval =
    gov.officeHolder === "PLAYER"
      ? computeProjectedApproval(gov, season)
      : gov.approvalPct;

  let playerVotes = 0;
  let rivalVotes = 0;
  const quotes: string[] = [];

  for (let i = 0; i < activeVillagers.length; i += 1) {
    const citizen = activeVillagers[i];

    if (citizen.isHero) {
      continue;
    }

    let bias = 0;

    if (citizen.id === rivalInfo.contender.id) {
      bias -= 45;
    } else if (citizen.ambitionDrive === "MAYOR_ASPIRANT") {
      bias -= 18;
    } else if (
      citizen.ambitionDrive === "RUTHLESS_WEALTH" &&
      gov.taxRatePct >= 12
    ) {
      bias -= 16;
    }

    if (
      (citizen.archetype === "Hopeful Drifter" ||
        citizen.archetype === "Frugal Saver") &&
      season === "WINTER" &&
      gov.winterPolicy === "AUSTERITY"
    ) {
      bias -= 22;
    }

    if (citizen.archetype === "Civic Protector" && gov.raidsWon > 0) {
      bias += 14;
    }

    const citizenScore = effectiveApproval + bias + ((i % 5) - 2) * 4;

    if (citizenScore >= 52) {
      playerVotes += 1;

      if (quotes.length < 3) {
        quotes.push(`${citizen.name} (${citizen.archetype}): Voted for Koda!`);
      }
    } else {
      rivalVotes += 1;

      if (quotes.length < 3) {
        quotes.push(
          `${citizen.name} (${citizen.archetype}): Voted for ${rivalName}.`,
        );
      }
    }
  }

  const playerWon = playerVotes >= rivalVotes;
  const winner: OfficeHolder = playerWon ? "PLAYER" : rival;

  const headline = playerWon
    ? `Koda wins Town Hall (${playerVotes}–${rivalVotes})! Full Official Marshal powers active.`
    : `Mayor ${rivalName} wins Town Hall (${rivalVotes}–${playerVotes})! You now command as Privateer Warlord.`;

  return {
    winner,
    playerVotes,
    rivalVotes,
    rivalCandidate: rival,
    rivalNpcId: rivalInfo.contender.id,
    rivalName,
    rivalDriveLabel: rivalInfo.driveLabel,
    playerWon,
    headline,
    sampleQuotes: quotes,
  };
}

export interface ElectionWindowStatus {
  readonly allowed: boolean;
  readonly reason: string | null;
}

/**
 * Elections hold strictly once every Summer cycle.
 * Player starts the game as sole Mayor (`officeHolder === 'PLAYER'`).
 */
export function canHoldSummerElection(
  season: Season,
  cycleNumber: number,
  lastElectionCycle: number,
): ElectionWindowStatus {
  if (season !== "SUMMER") {
    return {
      allowed: false,
      reason:
        "Elections are held every Summer. Wait for the Summer Thaw to vote.",
    };
  }

  if (lastElectionCycle === cycleNumber) {
    return {
      allowed: false,
      reason:
        "This Summer’s election is complete. Next vote opens next Summer.",
    };
  }

  return { allowed: true, reason: null };
}

/**
 * Enforces the Single-Mayor invariant across every citizen profile:
 * Either the Player (`officeHolder === 'PLAYER'`) is the sole Mayor, OR
 * exactly one elected NPC wears the Mayor title — never two Mayors at once.
 */
export function resolveVillagerForOfficeHolder(
  villager: TownVillagerProfile,
  officeHolder: OfficeHolder,
  officeHolderNpcId?: string | null,
): TownVillagerProfile {
  const isThisNpcMayor =
    officeHolder !== "PLAYER" &&
    (officeHolderNpcId !== undefined &&
    officeHolderNpcId !== null &&
    officeHolderNpcId.length > 0
      ? villager.id === officeHolderNpcId ||
        villager.id.endsWith(`_${officeHolderNpcId}`)
      : (officeHolder === "NPC_MAYOR" &&
          (villager.id === "vil_mayor" || villager.id === "vil_1")) ||
        (officeHolder === "AI_BARNABY" &&
          (villager.id === "vil_mayor" || villager.id === "vil_1")) ||
        (officeHolder === "AI_STERLING" && villager.role === "landlord") ||
        (officeHolder === "AI_VESPER" && villager.role === "cultist"));

  if (isThisNpcMayor) {
    const cleanName = villager.name.startsWith("Mayor ")
      ? villager.name
      : `Mayor ${villager.name}`;

    return {
      ...villager,
      name: cleanName,
      role: "mayor",
      roleRow: VILLAGER_ROLE_ROW.mayor,
      archetype: "Town Sovereign",
      housingStatus: "Town Hall Official",
      homeLabel: "Town Hall",
    };
  }

  if (villager.role === "mayor" && officeHolder === "PLAYER") {
    return {
      ...villager,
      role: "citizen",
      roleRow: VILLAGER_ROLE_ROW.citizen,
      archetype:
        villager.ambitionDrive === "MAYOR_ASPIRANT"
          ? "Mayor Contender"
          : "Community Artisan",
      housingStatus: "Homeowner",
      homeLabel: "Council Cottage",
    };
  }

  return villager;
}
