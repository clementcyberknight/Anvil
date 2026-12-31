import type { GameIconKey } from '@/game/icon-atlas';

export type GreenhouseCropKind =
  | 'turnip'
  | 'maize'
  | 'wheat'
  | 'potato'
  | 'pumpkin'
  | 'barley'
  | 'cabbage'
  | 'berry'
  | 'tea'
  | 'mushroom'
  | 'mint';

export interface GreenhouseCropDefinition {
  readonly kind: GreenhouseCropKind;
  readonly name: string;
  readonly seedItemId: GameIconKey;
  readonly harvestItemId: GameIconKey;
  readonly harvestQty: number;
  readonly growDurationMs: number;
}

export const GREENHOUSE_CROP_DEFINITIONS: Record<
  GreenhouseCropKind,
  GreenhouseCropDefinition
> = {
  turnip: {
    kind: 'turnip',
    name: 'Snow Turnip',
    seedItemId: 'seedTurnip',
    harvestItemId: 'snowTurnip',
    harvestQty: 2,
    growDurationMs: 10_000,
  },
  maize: {
    kind: 'maize',
    name: 'Maize',
    seedItemId: 'seedMaize',
    harvestItemId: 'maizeCob',
    harvestQty: 2,
    growDurationMs: 12_000,
  },
  wheat: {
    kind: 'wheat',
    name: 'Wheat',
    seedItemId: 'seedWheat',
    harvestItemId: 'wheatSheaf',
    harvestQty: 2,
    growDurationMs: 11_000,
  },
  potato: {
    kind: 'potato',
    name: 'Frost Potato',
    seedItemId: 'seedPotato',
    harvestItemId: 'frostPotato',
    harvestQty: 2,
    growDurationMs: 11_000,
  },
  pumpkin: {
    kind: 'pumpkin',
    name: 'Alpine Pumpkin',
    seedItemId: 'seedPumpkin',
    harvestItemId: 'alpinePumpkin',
    harvestQty: 2,
    growDurationMs: 15_000,
  },
  barley: {
    kind: 'barley',
    name: 'Barley',
    seedItemId: 'seedBarley',
    harvestItemId: 'barleySheaf',
    harvestQty: 2,
    growDurationMs: 11_000,
  },
  cabbage: {
    kind: 'cabbage',
    name: 'Winter Cabbage',
    seedItemId: 'seedCabbage',
    harvestItemId: 'winterCabbage',
    harvestQty: 2,
    growDurationMs: 10_000,
  },
  berry: {
    kind: 'berry',
    name: 'Mountain Berries',
    seedItemId: 'seedBerryCutting',
    harvestItemId: 'mountainBerries',
    harvestQty: 2,
    growDurationMs: 13_000,
  },
  tea: {
    kind: 'tea',
    name: 'Warmth Tea',
    seedItemId: 'seedBerryCutting',
    harvestItemId: 'warmthTea',
    harvestQty: 2,
    growDurationMs: 13_000,
  },
  mushroom: {
    kind: 'mushroom',
    name: 'Forest Mushroom',
    seedItemId: 'seedTurnip',
    harvestItemId: 'forestMushroom',
    harvestQty: 2,
    growDurationMs: 9_000,
  },
  mint: {
    kind: 'mint',
    name: 'Frost Mint Tea',
    seedItemId: 'seedCabbage',
    harvestItemId: 'frostMint',
    harvestQty: 2,
    growDurationMs: 8_000,
  },
};

export const GREENHOUSE_CROP_KINDS: readonly GreenhouseCropKind[] = [
  'turnip',
  'maize',
  'wheat',
  'potato',
  'pumpkin',
  'barley',
  'cabbage',
  'berry',
  'tea',
  'mushroom',
  'mint',
];

export type GreenhousePlotStatus = 'empty' | 'planted' | 'ready';

export type GreenhouseOwnershipMode = 'COMMUNITY' | 'PLAYER';

export interface GreenhousePlot {
  readonly id: string;
  readonly index: number;
  readonly status: GreenhousePlotStatus;
  readonly cropKind: GreenhouseCropKind | null;
  readonly plantedAtMs: number | null;
  readonly readyAtMs: number | null;
}

export interface GreenhouseFarmState {
  readonly unlockedCount: number;
  readonly plots: readonly GreenhousePlot[];
  readonly greenhouseType?: GreenhouseOwnershipMode;
  readonly claimablePassiveFc?: number;
  readonly lastPassiveSettledAtMs?: number;
  readonly nextPassiveCycleAtMs?: number | null;
  readonly idlePlotCount?: number;
  readonly passiveNetPerCycleFc?: number;
}

export const GREENHOUSE_STARTER_PLOTS = 8;
export const GREENHOUSE_MAX_PLOTS = 16;
export const GREENHOUSE_PLOT_UNLOCK_COST_FC = 35;
export const GREENHOUSE_PASSIVE_CYCLE_MS = 5 * 60_000;

export function computeClientCommunityPlantFeeFc(
  cropKind: GreenhouseCropKind,
  harvestUnitSellFc: number,
  taxRatePctInt: number
): number {
  const def = GREENHOUSE_CROP_DEFINITIONS[cropKind];

  const expectedHarvestFc = Math.max(
    0,
    Math.round(def.harvestQty * harvestUnitSellFc)
  );

  const clampedTax = Math.max(0, Math.min(2, taxRatePctInt / 100));

  return Math.max(1, Math.round(expectedHarvestFc * clampedTax));
}

export interface GreenhouseBuildingIdentity {
  readonly mode: GreenhouseOwnershipMode | 'NPC';
  readonly title: string;
  readonly ownerDisplay: string;
  readonly tenureSummary: string;
}

export function resolveGreenhouseBuildingIdentity(
  buildingId: string,
  mayorName: string
): GreenhouseBuildingIdentity {
  if (buildingId === 'bld_greenhouse' || buildingId.startsWith('town_bld_')) {
    return {
      mode: 'COMMUNITY',
      title: 'Community Greenhouse',
      ownerDisplay: `Town Hall · Mayor ${mayorName}`,
      tenureSummary:
        'Public Community Dome · Mayor Tax % fee per planted crop → Town Treasury',
    };
  }

  if (buildingId.startsWith('player_biz_')) {
    return {
      mode: 'PLAYER',
      title: 'Player Greenhouse',
      ownerDisplay: 'You (Owner)',
      tenureSummary:
        'Player Owned · 0% planting fee + 5m passive idle yield & 20m staff profit',
    };
  }

  return {
    mode: 'NPC',
    title: 'Citizen Greenhouse',
    ownerDisplay: 'Citizen Proprietor',
    tenureSummary: 'Private Citizen Dome · Sells fresh produce at Marketplace',
  };
}

export function isGreenhouseCropKind(
  value: string
): value is GreenhouseCropKind {
  return value in GREENHOUSE_CROP_DEFINITIONS;
}

export function createInitialGreenhouseFarmState(
  unlockedCount = GREENHOUSE_STARTER_PLOTS
): GreenhouseFarmState {
  const safeCount = Math.max(
    GREENHOUSE_STARTER_PLOTS,
    Math.min(GREENHOUSE_MAX_PLOTS, Math.round(unlockedCount))
  );

  const plots: GreenhousePlot[] = [];

  for (let i = 0; i < safeCount; i += 1) {
    plots.push({
      id: `gh_plot_${i}`,
      index: i,
      status: 'empty',
      cropKind: null,
      plantedAtMs: null,
      readyAtMs: null,
    });
  }

  return {
    unlockedCount: safeCount,
    plots,
  };
}

export interface PlantGreenhousePlotResult {
  readonly ok: boolean;
  readonly state: GreenhouseFarmState;
  readonly seedItemId: GameIconKey;
}

export interface HarvestGreenhousePlotResult {
  readonly ok: boolean;
  readonly state: GreenhouseFarmState;
  readonly cropKind: GreenhouseCropKind | null;
  readonly harvestItemId: GameIconKey | null;
  readonly harvestQty: number;
}

export interface HarvestedGreenhouseCrop {
  readonly cropKind: GreenhouseCropKind;
  readonly harvestItemId: GameIconKey;
  readonly harvestQty: number;
}

export interface HarvestAllGreenhouseResult {
  readonly state: GreenhouseFarmState;
  readonly harvested: readonly HarvestedGreenhouseCrop[];
}

export interface UnlockGreenhousePlotResult {
  readonly ok: boolean;
  readonly state: GreenhouseFarmState;
}

export interface GreenhousePlotProgress {
  readonly remainingSec: number;
  readonly progress: number;
  readonly isReady: boolean;
}

export function plantGreenhousePlot(
  state: GreenhouseFarmState,
  plotId: string,
  cropKind: GreenhouseCropKind,
  nowMs: number
): PlantGreenhousePlotResult {
  const def = GREENHOUSE_CROP_DEFINITIONS[cropKind];
  let found = false;
  const nextPlots: GreenhousePlot[] = [];

  for (let i = 0; i < state.plots.length; i += 1) {
    const plot = state.plots[i];

    if (plot.id === plotId && plot.status === 'empty') {
      found = true;
      nextPlots.push({
        ...plot,
        status: 'planted',
        cropKind,
        plantedAtMs: nowMs,
        readyAtMs: nowMs + def.growDurationMs,
      });
    } else {
      nextPlots.push(plot);
    }
  }

  if (!found) {
    return { ok: false, state, seedItemId: def.seedItemId };
  }

  return {
    ok: true,
    state: {
      ...state,
      plots: nextPlots,
    },
    seedItemId: def.seedItemId,
  };
}

export function harvestGreenhousePlot(
  state: GreenhouseFarmState,
  plotId: string,
  nowMs: number
): HarvestGreenhousePlotResult {
  let harvestedKind: GreenhouseCropKind | null = null;
  const nextPlots: GreenhousePlot[] = [];

  for (let i = 0; i < state.plots.length; i += 1) {
    const plot = state.plots[i];

    const isReadyNow =
      plot.cropKind !== null &&
      (plot.status === 'ready' ||
        (plot.status === 'planted' &&
          plot.readyAtMs !== null &&
          nowMs >= plot.readyAtMs));

    if (plot.id === plotId && isReadyNow && plot.cropKind !== null) {
      harvestedKind = plot.cropKind;
      nextPlots.push({
        ...plot,
        status: 'empty',
        cropKind: null,
        plantedAtMs: null,
        readyAtMs: null,
      });
    } else {
      nextPlots.push(plot);
    }
  }

  if (harvestedKind === null) {
    return {
      ok: false,
      state,
      cropKind: null,
      harvestItemId: null,
      harvestQty: 0,
    };
  }

  const def = GREENHOUSE_CROP_DEFINITIONS[harvestedKind];

  return {
    ok: true,
    state: {
      ...state,
      plots: nextPlots,
    },
    cropKind: harvestedKind,
    harvestItemId: def.harvestItemId,
    harvestQty: def.harvestQty,
  };
}

export function harvestAllReadyGreenhousePlots(
  state: GreenhouseFarmState,
  nowMs: number
): HarvestAllGreenhouseResult {
  const harvested: HarvestedGreenhouseCrop[] = [];
  const nextPlots: GreenhousePlot[] = [];

  for (let i = 0; i < state.plots.length; i += 1) {
    const plot = state.plots[i];

    const isReadyNow =
      plot.cropKind !== null &&
      (plot.status === 'ready' ||
        (plot.status === 'planted' &&
          plot.readyAtMs !== null &&
          nowMs >= plot.readyAtMs));

    if (isReadyNow && plot.cropKind !== null) {
      const def = GREENHOUSE_CROP_DEFINITIONS[plot.cropKind];

      harvested.push({
        cropKind: plot.cropKind,
        harvestItemId: def.harvestItemId,
        harvestQty: def.harvestQty,
      });
      nextPlots.push({
        ...plot,
        status: 'empty',
        cropKind: null,
        plantedAtMs: null,
        readyAtMs: null,
      });
    } else {
      nextPlots.push(plot);
    }
  }

  if (harvested.length === 0) {
    return { state, harvested };
  }

  return {
    state: {
      ...state,
      plots: nextPlots,
    },
    harvested,
  };
}

export function unlockNextGreenhousePlot(
  state: GreenhouseFarmState
): UnlockGreenhousePlotResult {
  if (state.unlockedCount >= GREENHOUSE_MAX_PLOTS) {
    return { ok: false, state };
  }

  const nextIndex = state.plots.length;

  const nextPlots: GreenhousePlot[] = [
    ...state.plots,
    {
      id: `gh_plot_${nextIndex}`,
      index: nextIndex,
      status: 'empty',
      cropKind: null,
      plantedAtMs: null,
      readyAtMs: null,
    },
  ];

  return {
    ok: true,
    state: {
      unlockedCount: state.unlockedCount + 1,
      plots: nextPlots,
    },
  };
}

export function getGreenhousePlotProgress(
  plot: GreenhousePlot,
  nowMs: number
): GreenhousePlotProgress {
  if (plot.status === 'ready') {
    return { remainingSec: 0, progress: 1, isReady: true };
  }

  if (
    plot.status !== 'planted' ||
    plot.plantedAtMs === null ||
    plot.readyAtMs === null
  ) {
    return { remainingSec: 0, progress: 0, isReady: false };
  }

  const totalMs = Math.max(1_000, plot.readyAtMs - plot.plantedAtMs);
  const diffMs = Math.max(0, plot.readyAtMs - nowMs);
  const remainingSec = Math.ceil(diffMs / 1_000);

  const progress = Math.max(
    0,
    Math.min(1, (nowMs - plot.plantedAtMs) / totalMs)
  );

  return {
    remainingSec,
    progress,
    isReady: diffMs <= 0,
  };
}

export function formatGreenhouseCountdown(seconds: number): string {
  if (seconds <= 0) {
    return 'Ready!';
  }

  const h = Math.floor(seconds / 3600);
  const m = Math.floor((seconds % 3600) / 60);
  const s = Math.floor(seconds % 60);

  if (h > 0) {
    return `${h}h ${m}m`;
  }

  if (m > 0) {
    return `${m}m ${s}s`;
  }

  return `${s}s`;
}
