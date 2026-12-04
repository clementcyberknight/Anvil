import type { GameIconKey } from '@/game/icon-atlas';
import {
  type BackendPricingItemId,
  clientIconToBackendItem,
  dispatchAuthenticatedSurvivalRpc,
} from '@/lib/anvil-live-sync';

export type DayPhase = 'DAY' | 'DUSK' | 'NIGHT' | 'DAWN';

export interface TownDayCyclePayload {
  readonly phase: DayPhase;
  readonly isNight: boolean;
  readonly progress: number;
  readonly nightDarkness: number;
  readonly cycleNumber: number;
}

export interface PlayerSurvivalPayload {
  readonly accountId: string;
  readonly hp: number;
  readonly hunger: number;
  readonly isDead: boolean;
  readonly hospitalDebtFc: number;
  readonly deathsCount: number;
  readonly revivalsCount: number;
  readonly lastUpkeepAtMs: number;
  readonly shelterHeated: boolean;
  readonly updatedAtMs: number;
}

export interface WorldTombstonePayload {
  readonly tombstoneId: string;
  readonly deadTownId: string;
  readonly accountId: string | null;
  readonly victimKind: 'PLAYER' | 'NPC' | 'TOWN';
  readonly victimName: string;
  readonly epitaph: string;
  readonly npcCount: number;
  readonly tileX: number;
  readonly tileY: number;
  readonly diedAtMs: number;
}

export interface HospitalDoctorSummary {
  readonly id: string;
  readonly name: string;
  readonly isIndoors: boolean;
}

export interface SurvivalSnapshotPayload {
  readonly survival: PlayerSurvivalPayload;
  readonly dayCycle: TownDayCyclePayload;
  readonly tombstones: readonly WorldTombstonePayload[];
  readonly hospitalHealFeeFc: number;
  readonly reviveEstimateFc: number;
  readonly doctors: readonly HospitalDoctorSummary[];
  readonly ateItemId?: BackendPricingItemId;
  readonly error?: string;
}

export interface DeathAlertPayload {
  readonly packetType: 'DEATH_ALERT';
  readonly townId: string;
  readonly townName: string;
  readonly tombstone: WorldTombstonePayload;
  readonly headline: string;
}

export interface TownResetCompletePayload {
  readonly packetType: 'TOWN_RESET_COMPLETE';
  readonly ok: boolean;
  readonly deadTownId: string;
  readonly freshTownId: string;
  readonly tombstonesCreated: readonly WorldTombstonePayload[];
  readonly survival?: PlayerSurvivalPayload;
  readonly dayCycle?: TownDayCyclePayload;
  readonly tombstones?: readonly WorldTombstonePayload[];
}

export const DAY_CYCLE_DURATION_MS = 1_440_000;

export function computeLocalDayCycle(nowMs = Date.now()): TownDayCyclePayload {
  const safeEpoch = 1_700_000_000_000;
  const elapsed = Math.max(0, nowMs - safeEpoch);
  const cycleNumber = Math.floor(elapsed / DAY_CYCLE_DURATION_MS);
  const progress = (elapsed % DAY_CYCLE_DURATION_MS) / DAY_CYCLE_DURATION_MS;

  if (progress < 0.5) {
    return { phase: 'DAY', isNight: false, progress, nightDarkness: 0, cycleNumber };
  }

  if (progress < 0.583) {
    const t = (progress - 0.5) / 0.083;

    return {
      phase: 'DUSK',
      isNight: false,
      progress,
      nightDarkness: Math.round(t * 0.58 * 1000) / 1000,
      cycleNumber,
    };
  }

  if (progress < 0.917) {
    return {
      phase: 'NIGHT',
      isNight: true,
      progress,
      nightDarkness: 0.58,
      cycleNumber,
    };
  }

  const t = (progress - 0.917) / 0.083;

  return {
    phase: 'DAWN',
    isNight: false,
    progress,
    nightDarkness: Math.round((1 - t) * 0.58 * 1000) / 1000,
    cycleNumber,
  };
}

export function extendedIconToBackendItem(
  icon: GameIconKey
): BackendPricingItemId | null {
  switch (icon) {
    case 'seedBarley':
      return 'seed_barley';
    case 'seedCabbage':
      return 'seed_cabbage';
    case 'seedPumpkin':
      return 'seed_pumpkin';
    case 'seedBerryCutting':
      return 'seed_berry';
    case 'seedAppleSapling':
      return 'seed_apple';
    case 'barleySheaf':
      return 'barley_sheaf';
    case 'winterCabbage':
      return 'winter_cabbage';
    case 'alpinePumpkin':
      return 'alpine_pumpkin';
    case 'alpineApple':
      return 'alpine_apple';
    case 'glacierSalmon':
      return 'glacier_salmon';
    case 'snowHenEggs':
      return 'snow_hen_eggs';
    case 'rawYakMeat':
      return 'raw_yak_meat';
    case 'yakMilk':
      return 'yak_milk';
    case 'yakWool':
      return 'yak_wool';
    case 'honeyJar':
      return 'honey_jar';
    case 'churnedButter':
      return 'churned_butter';
    case 'curedMeat':
      return 'cured_meat';
    case 'goldenCornbread':
      return 'golden_cornbread';
    case 'mushroomSoup':
      return 'mushroom_soup';
    case 'alpineCheese':
      return 'alpine_cheese';
    case 'yakRoast':
      return 'yak_roast';
    case 'berryPie':
      return 'berry_pie';
    case 'spicedAle':
      return 'spiced_ale';
    case 'healingSalve':
      return 'healing_salve';
    case 'oakLog':
      return 'oak_log';
    case 'steelIngot':
      return 'steel_ingot';
    case 'ironNails':
      return 'iron_nails';
    case 'woolCloth':
      return 'wool_cloth';
    case 'toolRepairKit':
      return 'repair_kit';
    case 'hatchet':
      return 'iron_axe';
    case 'kiteShield':
      return 'kite_shield';
    case 'founderCoat':
      return 'winter_coat';
    case 'mayorCrown':
      return 'yeti_crown';
    default:
      return null;
  }
}

export function extendedBackendItemToClientIcon(
  itemId: BackendPricingItemId
): GameIconKey | null {
  switch (itemId) {
    case 'seed_barley':
      return 'seedBarley';
    case 'seed_cabbage':
      return 'seedCabbage';
    case 'seed_pumpkin':
      return 'seedPumpkin';
    case 'seed_berry':
      return 'seedBerryCutting';
    case 'seed_apple':
      return 'seedAppleSapling';
    case 'barley_sheaf':
      return 'barleySheaf';
    case 'winter_cabbage':
      return 'winterCabbage';
    case 'alpine_pumpkin':
      return 'alpinePumpkin';
    case 'alpine_apple':
      return 'alpineApple';
    case 'glacier_salmon':
      return 'glacierSalmon';
    case 'snow_hen_eggs':
      return 'snowHenEggs';
    case 'raw_yak_meat':
      return 'rawYakMeat';
    case 'yak_milk':
      return 'yakMilk';
    case 'yak_wool':
      return 'yakWool';
    case 'honey_jar':
      return 'honeyJar';
    case 'churned_butter':
      return 'churnedButter';
    case 'cured_meat':
      return 'curedMeat';
    case 'golden_cornbread':
      return 'goldenCornbread';
    case 'mushroom_soup':
      return 'mushroomSoup';
    case 'alpine_cheese':
      return 'alpineCheese';
    case 'yak_roast':
      return 'yakRoast';
    case 'berry_pie':
      return 'berryPie';
    case 'spiced_ale':
      return 'spicedAle';
    case 'healing_salve':
      return 'healingSalve';
    case 'oak_log':
      return 'oakLog';
    case 'steel_ingot':
      return 'steelIngot';
    case 'iron_nails':
      return 'ironNails';
    case 'wool_cloth':
      return 'woolCloth';
    case 'repair_kit':
      return 'toolRepairKit';
    case 'iron_axe':
      return 'hatchet';
    case 'kite_shield':
      return 'kiteShield';
    case 'winter_coat':
      return 'founderCoat';
    case 'yeti_crown':
      return 'mayorCrown';
    default:
      return null;
  }
}

export async function requestSurvivalStateRpc(): Promise<SurvivalSnapshotPayload | null> {
  const env = await dispatchAuthenticatedSurvivalRpc((reqId) =>
    JSON.stringify({ type: 'GET_SURVIVAL_STATE', reqId })
  );

  if (!env.survival || !env.dayCycle) {
    return null;
  }

  return {
    survival: env.survival,
    dayCycle: env.dayCycle,
    tombstones: env.tombstones ?? [],
    hospitalHealFeeFc: env.hospitalHealFeeFc ?? 30,
    reviveEstimateFc: env.reviveEstimateFc ?? 150,
    doctors: env.doctors ?? [],
    error: env.error,
  };
}

export async function eatFoodRpc(
  itemId: GameIconKey
): Promise<{ readonly ok: boolean; readonly error?: string; readonly snapshot?: SurvivalSnapshotPayload }> {
  const backendId = clientIconToBackendItem(itemId);

  if (!backendId) {
    return { ok: false, error: 'This item cannot be eaten.' };
  }

  const env = await dispatchAuthenticatedSurvivalRpc((reqId) =>
    JSON.stringify({ type: 'EAT_FOOD', reqId, itemId: backendId })
  );

  return {
    ok: env.ok === true,
    error: env.error,
    snapshot:
      env.survival && env.dayCycle
        ? {
            survival: env.survival,
            dayCycle: env.dayCycle,
            tombstones: env.tombstones ?? [],
            hospitalHealFeeFc: env.hospitalHealFeeFc ?? 30,
            reviveEstimateFc: env.reviveEstimateFc ?? 150,
            doctors: env.doctors ?? [],
          }
        : undefined,
  };
}

export async function hospitalHealRpc(): Promise<{
  readonly ok: boolean;
  readonly error?: string;
  readonly liquidCoinsFc?: number;
  readonly snapshot?: SurvivalSnapshotPayload;
}> {
  const env = await dispatchAuthenticatedSurvivalRpc((reqId) =>
    JSON.stringify({ type: 'HOSPITAL_HEAL', reqId })
  );

  return {
    ok: env.ok === true,
    error: env.error,
    liquidCoinsFc: env.liquidCoinsFc,
    snapshot:
      env.survival && env.dayCycle
        ? {
            survival: env.survival,
            dayCycle: env.dayCycle,
            tombstones: env.tombstones ?? [],
            hospitalHealFeeFc: env.hospitalHealFeeFc ?? 30,
            reviveEstimateFc: env.reviveEstimateFc ?? 150,
            doctors: env.doctors ?? [],
          }
        : undefined,
  };
}

export async function reviveAtHospitalRpc(): Promise<{
  readonly ok: boolean;
  readonly error?: string;
  readonly liquidCoinsFc?: number;
  readonly snapshot?: SurvivalSnapshotPayload;
}> {
  const env = await dispatchAuthenticatedSurvivalRpc((reqId) =>
    JSON.stringify({ type: 'REVIVE_AT_HOSPITAL', reqId })
  );

  return {
    ok: env.ok === true,
    error: env.error,
    liquidCoinsFc: env.liquidCoinsFc,
    snapshot:
      env.survival && env.dayCycle
        ? {
            survival: env.survival,
            dayCycle: env.dayCycle,
            tombstones: env.tombstones ?? [],
            hospitalHealFeeFc: env.hospitalHealFeeFc ?? 30,
            reviveEstimateFc: env.reviveEstimateFc ?? 150,
            doctors: env.doctors ?? [],
          }
        : undefined,
  };
}

export async function resetTombstonedTownRpc(): Promise<{
  readonly ok: boolean;
  readonly error?: string;
  readonly freshTownId?: string;
  readonly tombstonesCreated?: readonly WorldTombstonePayload[];
}> {
  const env = await dispatchAuthenticatedSurvivalRpc((reqId) =>
    JSON.stringify({ type: 'RESET_TOMBSTONED_TOWN', reqId })
  );

  return {
    ok: env.ok === true,
    error: env.error,
    freshTownId: env.freshTownId,
    tombstonesCreated: env.tombstonesCreated,
  };
}
