import {
  createInitialGreenhouseFarmState,
  GREENHOUSE_MAX_PLOTS,
  GREENHOUSE_STARTER_PLOTS,
  type GreenhouseFarmState,
  type GreenhouseOwnershipMode,
  type GreenhousePlot,
  type GreenhousePlotStatus,
  isGreenhouseCropKind,
} from '@/game/greenhouse-farm';
import { sessionStorage } from '@/lib/storage';

const GREENHOUSE_STORAGE_KEY = 'town.v6.greenhouseFarm';

function storageKeyForGreenhouse(buildingId: string): string {
  if (buildingId === 'bld_greenhouse' || buildingId.length === 0) {
    return GREENHOUSE_STORAGE_KEY;
  }

  return `${GREENHOUSE_STORAGE_KEY}.${buildingId}`;
}

export function loadGreenhouseFarmState(
  buildingId = 'bld_greenhouse',
  nowMs = Date.now()
): GreenhouseFarmState {
  const raw = sessionStorage.getString(storageKeyForGreenhouse(buildingId));

  if (raw === undefined || raw.length === 0) {
    return createInitialGreenhouseFarmState();
  }

  try {
    const parsed: {
      unlockedCount?: number;
      greenhouseType?: string;
      claimablePassiveFc?: number;
      lastPassiveSettledAtMs?: number;
      nextPassiveCycleAtMs?: number | null;
      idlePlotCount?: number;
      passiveNetPerCycleFc?: number;
      plots?: readonly {
        id?: string;
        index?: number;
        status?: string;
        cropKind?: string | null;
        plantedAtMs?: number | null;
        readyAtMs?: number | null;
      }[];
    } = JSON.parse(raw);

    const unlockedCount = Math.max(
      GREENHOUSE_STARTER_PLOTS,
      Math.min(
        GREENHOUSE_MAX_PLOTS,
        Math.round(parsed.unlockedCount ?? GREENHOUSE_STARTER_PLOTS)
      )
    );

    const plots: GreenhousePlot[] = [];
    const savedPlots = Array.isArray(parsed.plots) ? parsed.plots : [];

    for (let i = 0; i < unlockedCount; i += 1) {
      const saved = savedPlots[i];

      const cropKind =
        saved !== undefined &&
        saved.cropKind !== null &&
        saved.cropKind !== undefined &&
        isGreenhouseCropKind(saved.cropKind)
          ? saved.cropKind
          : null;

      const plantedAtMs =
        saved !== undefined &&
        saved.plantedAtMs !== null &&
        saved.plantedAtMs !== undefined &&
        Number.isFinite(saved.plantedAtMs)
          ? saved.plantedAtMs
          : null;

      const readyAtMs =
        saved !== undefined &&
        saved.readyAtMs !== null &&
        saved.readyAtMs !== undefined &&
        Number.isFinite(saved.readyAtMs)
          ? saved.readyAtMs
          : null;

      let status: GreenhousePlotStatus = 'empty';

      if (cropKind !== null && plantedAtMs !== null && readyAtMs !== null) {
        status = nowMs >= readyAtMs ? 'ready' : 'planted';
      }

      plots.push({
        id: `gh_plot_${i}`,
        index: i,
        status,
        cropKind: status === 'empty' ? null : cropKind,
        plantedAtMs: status === 'empty' ? null : plantedAtMs,
        readyAtMs: status === 'empty' ? null : readyAtMs,
      });
    }

    const greenhouseType: GreenhouseOwnershipMode =
      parsed.greenhouseType === 'PLAYER'
        ? 'PLAYER'
        : buildingId === 'bld_greenhouse'
          ? 'COMMUNITY'
          : 'PLAYER';

    const claimablePassiveFc =
      parsed.claimablePassiveFc !== undefined &&
      Number.isFinite(parsed.claimablePassiveFc)
        ? Math.max(0, Math.floor(parsed.claimablePassiveFc))
        : 0;

    const nextPassiveCycleAtMs =
      parsed.nextPassiveCycleAtMs !== undefined &&
      parsed.nextPassiveCycleAtMs !== null &&
      Number.isFinite(parsed.nextPassiveCycleAtMs)
        ? parsed.nextPassiveCycleAtMs
        : null;

    return {
      unlockedCount,
      plots,
      greenhouseType,
      claimablePassiveFc,
      nextPassiveCycleAtMs,
    };
  } catch {
    return createInitialGreenhouseFarmState();
  }
}

export function saveGreenhouseFarmState(
  state: GreenhouseFarmState,
  buildingId = 'bld_greenhouse'
): void {
  sessionStorage.set(
    storageKeyForGreenhouse(buildingId),
    JSON.stringify(state)
  );
}
