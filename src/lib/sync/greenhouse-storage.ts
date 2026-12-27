import {
  createInitialGreenhouseFarmState,
  GREENHOUSE_MAX_PLOTS,
  GREENHOUSE_STARTER_PLOTS,
  type GreenhouseFarmState,
  type GreenhousePlot,
  type GreenhousePlotStatus,
  isGreenhouseCropKind,
} from '@/game/greenhouse-farm';
import { sessionStorage } from '@/lib/storage';

const GREENHOUSE_STORAGE_KEY = 'town.v6.greenhouseFarm';

export function loadGreenhouseFarmState(
  nowMs = Date.now()
): GreenhouseFarmState {
  const raw = sessionStorage.getString(GREENHOUSE_STORAGE_KEY);

  if (raw === undefined || raw.length === 0) {
    return createInitialGreenhouseFarmState();
  }

  try {
    const parsed: {
      unlockedCount?: number;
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

    return {
      unlockedCount,
      plots,
    };
  } catch {
    return createInitialGreenhouseFarmState();
  }
}

export function saveGreenhouseFarmState(state: GreenhouseFarmState): void {
  sessionStorage.set(GREENHOUSE_STORAGE_KEY, JSON.stringify(state));
}
