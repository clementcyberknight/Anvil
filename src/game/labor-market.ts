import { JOBS_PER_ECONOMY_BUILDING } from '@/game/town-governance';
import type { TownVillagerProfile } from '@/game/town-villagers';
import {
  type StoredValleyBuilding,
  type TownBuildingSpriteKey,
  VALLEY_BUILDING_LABELS,
} from '@/game/valley-zones';
import {
  VILLAGER_ROLE_LABEL,
  type VillagerRoleKey,
} from '@/game/villager-atlas';
import { sessionStorage } from '@/lib/storage';

const PLAYER_OCCUPATION_KEY = 'town.playerOccupation.v1';
const NPC_ROLE_OVERRIDE_PREFIX = 'town.npcRoleOverride.v1.';

export type TownLaborRegime =
  | 'LABOR_SHORTAGE'
  | 'BALANCED'
  | 'LABOR_SURPLUS';

export interface BuildingJobSlotSummary {
  readonly buildingId: string;
  readonly spriteKey: TownBuildingSpriteKey;
  readonly buildingTitle: string;
  readonly role: VillagerRoleKey;
  readonly roleLabel: string;
  readonly totalSlots: number;
  readonly filledSlots: number;
  readonly openSlots: number;
}

export interface TownLaborMarketSnapshot {
  readonly regime: TownLaborRegime;
  readonly regimeLabel: string;
  readonly economyBuildingCount: number;
  readonly jobCapacity: number;
  readonly totalCitizens: number;
  readonly totalOpenJobs: number;
  readonly unemployedCount: number;
  readonly criminalCount: number;
  readonly freeJobSwitchingOpen: boolean;
  readonly playerOccupation: VillagerRoleKey;
  readonly playerOccupationLabel: string;
  readonly buildingSlots: readonly BuildingJobSlotSummary[];
}

export interface NewBuildingJobAlert {
  readonly buildingId: string;
  readonly buildingTitle: string;
  readonly role: VillagerRoleKey;
  readonly roleLabel: string;
  readonly hiredNpcName: string | null;
  readonly remainingOpenSlots: number;
  readonly headline: string;
}

const VALID_OCCUPATION_ROLES = new Set<string>([
  'citizen',
  'builder',
  'baker',
  'blacksmith',
  'lumberjack',
  'farmer',
  'rancher',
  'miller',
  'angler',
  'banker',
  'police',
  'miner',
  'shieldguard',
  'archer',
  'ram',
  'apothecary',
  'unemployed',
  'criminal',
]);

function parseValidRole(raw: string | undefined): VillagerRoleKey | null {
  if (raw === undefined || !VALID_OCCUPATION_ROLES.has(raw)) {
    return null;
  }

  // SAFETY: raw is validated against the closed VALID_OCCUPATION_ROLES set of VillagerRoleKey literals.
  return raw as VillagerRoleKey;
}

export function getPrimaryRoleForBuilding(
  spriteKey: TownBuildingSpriteKey
): VillagerRoleKey | null {
  switch (spriteKey) {
    case 'bakery':
      return 'baker';
    case 'blacksmith':
      return 'blacksmith';
    case 'sawmill':
      return 'lumberjack';
    case 'windmill':
      return 'miller';
    case 'builderShop':
      return 'builder';
    case 'minehead':
      return 'miner';
    case 'yakBarn':
    case 'cheeseCellar':
      return 'rancher';
    case 'fishingPier':
    case 'smokehouse':
      return 'angler';
    case 'bank':
      return 'banker';
    case 'tradePost':
      return 'citizen';
    default:
      return null;
  }
}

export function loadPlayerOccupation(): VillagerRoleKey {
  const saved = sessionStorage.getString(PLAYER_OCCUPATION_KEY);

  return parseValidRole(saved) ?? 'citizen';
}

export function savePlayerOccupation(role: VillagerRoleKey): VillagerRoleKey {
  sessionStorage.set(PLAYER_OCCUPATION_KEY, role);

  return role;
}

export function loadNpcRoleOverride(villagerId: string): VillagerRoleKey | null {
  const saved = sessionStorage.getString(
    `${NPC_ROLE_OVERRIDE_PREFIX}${villagerId}`
  );

  return parseValidRole(saved);
}

export function saveNpcRoleOverride(
  villagerId: string,
  role: VillagerRoleKey
): void {
  sessionStorage.set(`${NPC_ROLE_OVERRIDE_PREFIX}${villagerId}`, role);
}

/**
 * Computes the town's real-time labor market from economy buildings vs population:
 * - More houses than economy businesses => LABOR_SURPLUS (drifters, unemployed & criminals rise)
 * - More economy businesses than workers => LABOR_SHORTAGE (any NPC or player can freely switch jobs)
 */
export function computeTownLaborMarket(
  buildings: readonly StoredValleyBuilding[],
  villagers: readonly TownVillagerProfile[],
  playerOccupation: VillagerRoleKey
): TownLaborMarketSnapshot {
  const workersByRole = new Map<VillagerRoleKey, number>();
  let unemployedCount = 0;
  let criminalCount = 0;

  for (let i = 0; i < villagers.length; i += 1) {
    const role = villagers[i].role;

    workersByRole.set(role, (workersByRole.get(role) ?? 0) + 1);

    if (role === 'unemployed') {
      unemployedCount += 1;
    } else if (role === 'criminal') {
      criminalCount += 1;
    }
  }

  // Count the player's own active occupation toward filled seats
  workersByRole.set(
    playerOccupation,
    (workersByRole.get(playerOccupation) ?? 0) + 1
  );

  const buildingSlots: BuildingJobSlotSummary[] = [];
  const consumedByRole = new Map<VillagerRoleKey, number>();
  let economyBuildingCount = 0;
  let totalOpenJobs = 0;

  for (let i = 0; i < buildings.length; i += 1) {
    const b = buildings[i];
    const role = getPrimaryRoleForBuilding(b.spriteKey);

    if (role === null) {
      continue;
    }

    economyBuildingCount += 1;

    const totalForRole = workersByRole.get(role) ?? 0;
    const alreadyCounted = consumedByRole.get(role) ?? 0;
    const remainingWorkers = Math.max(0, totalForRole - alreadyCounted);
    const filledSlots = Math.min(JOBS_PER_ECONOMY_BUILDING, remainingWorkers);
    const openSlots = Math.max(0, JOBS_PER_ECONOMY_BUILDING - filledSlots);

    consumedByRole.set(role, alreadyCounted + filledSlots);
    totalOpenJobs += openSlots;

    buildingSlots.push({
      buildingId: b.id,
      spriteKey: b.spriteKey,
      buildingTitle: VALLEY_BUILDING_LABELS[b.spriteKey],
      role,
      roleLabel: VILLAGER_ROLE_LABEL[role],
      totalSlots: JOBS_PER_ECONOMY_BUILDING,
      filledSlots,
      openSlots,
    });
  }

  const jobCapacity = economyBuildingCount * JOBS_PER_ECONOMY_BUILDING;
  const totalCitizens = villagers.length;

  const regime: TownLaborRegime =
    jobCapacity > totalCitizens || totalOpenJobs >= 3
      ? 'LABOR_SHORTAGE'
      : totalCitizens > jobCapacity + 2
        ? 'LABOR_SURPLUS'
        : 'BALANCED';

  const regimeLabel =
    regime === 'LABOR_SHORTAGE'
      ? 'Worker Shortage · Free Job Switching'
      : regime === 'LABOR_SURPLUS'
        ? 'Job Shortage · Unemployed & Crime Rising'
        : 'Balanced Labor Market';

  return {
    regime,
    regimeLabel,
    economyBuildingCount,
    jobCapacity,
    totalCitizens,
    totalOpenJobs,
    unemployedCount,
    criminalCount,
    freeJobSwitchingOpen: regime === 'LABOR_SHORTAGE' || totalOpenJobs > 0,
    playerOccupation,
    playerOccupationLabel: VILLAGER_ROLE_LABEL[playerOccupation],
    buildingSlots,
  };
}

/**
 * Announces job openings across town when a new economy building is built.
 * Automatically recruits 1 unemployed/drifter (or willing citizen) NPC into the
 * new occupation while keeping the remaining slot open for the player or another NPC.
 */
export function announceNewBuildingJobOpenings(
  building: StoredValleyBuilding,
  villagers: readonly TownVillagerProfile[]
): NewBuildingJobAlert | null {
  const role = getPrimaryRoleForBuilding(building.spriteKey);

  if (role === null) {
    return null;
  }

  const buildingTitle = VALLEY_BUILDING_LABELS[building.spriteKey];
  const roleLabel = VILLAGER_ROLE_LABEL[role];

  // Prioritize unemployed drifters, then opportunistic criminals seeking honest work, then general citizens
  let candidate: TownVillagerProfile | null = null;

  for (let i = 0; i < villagers.length; i += 1) {
    if (villagers[i].role === 'unemployed') {
      candidate = villagers[i];
      break;
    }
  }

  if (candidate === null) {
    for (let i = 0; i < villagers.length; i += 1) {
      if (villagers[i].role === 'criminal' || villagers[i].role === 'citizen') {
        candidate = villagers[i];
        break;
      }
    }
  }

  let hiredNpcName: string | null = null;

  if (candidate !== null) {
    saveNpcRoleOverride(candidate.id, role);
    hiredNpcName = candidate.name;
  }

  const remainingOpenSlots = Math.max(
    1,
    JOBS_PER_ECONOMY_BUILDING - (hiredNpcName !== null ? 1 : 0)
  );

  const headline =
    hiredNpcName !== null
      ? `Job Alert: New ${buildingTitle} hiring ${roleLabel}s! ${hiredNpcName} switched jobs — ${remainingOpenSlots} opening left for you or citizens.`
      : `Job Alert: New ${buildingTitle} opened ${JOBS_PER_ECONOMY_BUILDING} ${roleLabel} positions! Tap to switch occupation.`;

  return {
    buildingId: building.id,
    buildingTitle,
    role,
    roleLabel,
    hiredNpcName,
    remainingOpenSlots,
    headline,
  };
}
