import type { TownVillagerProfile } from '@/game/town-villagers';

export type CivicDriftTier = 'BALANCED' | 'RISING_DRIFT' | 'HIGH_DRIFT';

export interface TownCivicStatsPayload {
  readonly mayorApprovalPct: number;
  readonly playerApprovalPct: number;
  readonly populationCount: number;
  readonly residentialHouses: number;
  readonly housingCapacity: number;
  readonly housingShortfall: number;
  readonly economyBuildings: number;
  readonly jobCapacity: number;
  readonly employedCitizens: number;
  readonly unemployedDrifters: number;
  readonly societyDriftPct: number;
  readonly approvalPenaltyPct: number;
  readonly driftTier: CivicDriftTier;
}

export interface LiveBusinessSummaryInput {
  readonly buildingId: string;
  readonly buildingKind: string;
  readonly maxWorkers?: number;
  readonly workerNpcIds: readonly string[];
}

export interface ResolveLiveTownCivicMetricsInput {
  readonly serverCivicStats?: TownCivicStatsPayload | null;
  readonly isPlayerMayor: boolean;
  readonly playerApprovalPct: number;
  readonly incumbentApprovalPct?: number;
  readonly residentialCount: number;
  readonly economyBuildingCount: number;
  readonly populationCount: number;
  readonly populationCap: number;
  readonly serverBusinesses?: readonly LiveBusinessSummaryInput[];
  readonly villagers?: readonly TownVillagerProfile[];
}

function isValidDriftTier(raw: string | undefined): raw is CivicDriftTier {
  return (
    raw === 'BALANCED' || raw === 'RISING_DRIFT' || raw === 'HIGH_DRIFT'
  );
}

/**
 * Resolves live Town Hall Policy civic telemetry strictly from server-synced
 * state (`municipalFinance.civicStats`, `serverBusinesses`, synced `villagers`,
 * and real NPC approval tallies) with zero static placeholder generation.
 */
export function resolveLiveTownCivicMetrics(
  input: ResolveLiveTownCivicMetricsInput
): TownCivicStatsPayload {
  const srv = input.serverCivicStats;

  if (
    srv !== undefined &&
    srv !== null &&
    Number.isFinite(srv.populationCount) &&
    Number.isFinite(srv.jobCapacity) &&
    Number.isFinite(srv.employedCitizens)
  ) {
    const safeTier: CivicDriftTier = isValidDriftTier(srv.driftTier)
      ? srv.driftTier
      : srv.societyDriftPct > 30
        ? 'HIGH_DRIFT'
        : srv.societyDriftPct > 10
          ? 'RISING_DRIFT'
          : 'BALANCED';

    return {
      mayorApprovalPct: Math.max(
        0,
        Math.min(100, Math.round(srv.mayorApprovalPct))
      ),
      playerApprovalPct: Math.max(
        0,
        Math.min(100, Math.round(srv.playerApprovalPct))
      ),
      populationCount: Math.max(0, Math.round(srv.populationCount)),
      residentialHouses: Math.max(0, Math.round(srv.residentialHouses)),
      housingCapacity: Math.max(0, Math.round(srv.housingCapacity)),
      housingShortfall: Math.max(0, Math.round(srv.housingShortfall)),
      economyBuildings: Math.max(0, Math.round(srv.economyBuildings)),
      jobCapacity: Math.max(0, Math.round(srv.jobCapacity)),
      employedCitizens: Math.max(0, Math.round(srv.employedCitizens)),
      unemployedDrifters: Math.max(0, Math.round(srv.unemployedDrifters)),
      societyDriftPct: Math.max(
        0,
        Math.min(100, Math.round(srv.societyDriftPct))
      ),
      approvalPenaltyPct: Math.max(
        0,
        Math.min(25, Math.round(srv.approvalPenaltyPct))
      ),
      driftTier: safeTier,
    };
  }

  const livePlayerApproval = Math.max(
    0,
    Math.min(100, Math.round(input.playerApprovalPct))
  );

  const liveMayorApproval = input.isPlayerMayor
    ? livePlayerApproval
    : Math.max(
        0,
        Math.min(
          100,
          Math.round(input.incumbentApprovalPct ?? livePlayerApproval)
        )
      );

  const pop = Math.max(0, Math.round(input.populationCount));
  const houses = Math.max(0, Math.round(input.residentialCount));
  const housingCap = Math.max(pop, Math.round(input.populationCap));
  const rawHouseSlots = houses * 4;
  const housingShortfall = Math.max(0, pop - rawHouseSlots);

  let econBuildings = Math.max(0, Math.round(input.economyBuildingCount));
  let jobCap = 0;
  const employedIds = new Set<string>();

  if (input.serverBusinesses !== undefined && input.serverBusinesses.length > 0) {
    let validBizCount = 0;

    for (let i = 0; i < input.serverBusinesses.length; i += 1) {
      const biz = input.serverBusinesses[i];
      const upper = biz.buildingKind.toUpperCase();

      if (upper === 'COTTAGE' || upper === 'TOWN_HALL') {
        continue;
      }

      validBizCount += 1;
      jobCap += Math.max(0, Math.round(biz.maxWorkers ?? 2));

      for (let w = 0; w < biz.workerNpcIds.length; w += 1) {
        employedIds.add(biz.workerNpcIds[w]);
      }
    }

    econBuildings = Math.max(econBuildings, validBizCount);
  } else {
    jobCap = econBuildings * 2;
  }

  let employedCount = employedIds.size;

  if (
    employedCount === 0 &&
    input.villagers !== undefined &&
    input.villagers.length > 0
  ) {
    for (let i = 0; i < input.villagers.length; i += 1) {
      const v = input.villagers[i];

      if (v.role !== 'citizen' && v.role !== 'criminal') {
        employedCount += 1;
      }
    }
  }

  const safeEmployed = Math.min(pop, Math.min(Math.max(jobCap, employedCount), employedCount));
  const unemployed = Math.max(0, pop - safeEmployed);
  const safePop = Math.max(1, pop);
  const driftPct = Math.min(100, Math.round((unemployed / safePop) * 100));
  const penaltyPct = Math.min(25, Math.round(driftPct * 0.45));

  const driftTier: CivicDriftTier =
    driftPct > 30
      ? 'HIGH_DRIFT'
      : driftPct > 10
        ? 'RISING_DRIFT'
        : 'BALANCED';

  return {
    mayorApprovalPct: liveMayorApproval,
    playerApprovalPct: livePlayerApproval,
    populationCount: pop,
    residentialHouses: houses,
    housingCapacity: housingCap,
    housingShortfall,
    economyBuildings: econBuildings,
    jobCapacity: jobCap,
    employedCitizens: safeEmployed,
    unemployedDrifters: unemployed,
    societyDriftPct: driftPct,
    approvalPenaltyPct: penaltyPct,
    driftTier,
  };
}
