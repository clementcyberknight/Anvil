import { describe, expect, test } from 'bun:test';

import { resolveLiveTownCivicMetrics } from '@/lib/sync/civic-stats-sync';

describe('Live Town Civic Telemetry Sync (Zero Static Generation)', () => {
  test('1. Uses authoritative serverCivicStats directly when synced from WebSocket', () => {
    const res = resolveLiveTownCivicMetrics({
      serverCivicStats: {
        mayorApprovalPct: 42,
        playerApprovalPct: 58,
        populationCount: 24,
        residentialHouses: 7,
        housingCapacity: 28,
        housingShortfall: 0,
        economyBuildings: 6,
        jobCapacity: 19,
        employedCitizens: 15,
        unemployedDrifters: 9,
        societyDriftPct: 38,
        approvalPenaltyPct: 17,
        driftTier: 'HIGH_DRIFT',
      },
      isPlayerMayor: false,
      playerApprovalPct: 10,
      incumbentApprovalPct: 10,
      residentialCount: 2,
      economyBuildingCount: 2,
      populationCount: 8,
      populationCap: 8,
    });

    expect(res.mayorApprovalPct).toBe(42);
    expect(res.playerApprovalPct).toBe(58);
    expect(res.populationCount).toBe(24);
    expect(res.residentialHouses).toBe(7);
    expect(res.housingCapacity).toBe(28);
    expect(res.economyBuildings).toBe(6);
    expect(res.jobCapacity).toBe(19);
    expect(res.employedCitizens).toBe(15);
    expect(res.unemployedDrifters).toBe(9);
    expect(res.driftTier).toBe('HIGH_DRIFT');
  });

  test('2. Derives real job slots and employed workers from synced serverBusinesses before first finance frame', () => {
    const res = resolveLiveTownCivicMetrics({
      serverCivicStats: null,
      isPlayerMayor: true,
      playerApprovalPct: 0,
      residentialCount: 3,
      economyBuildingCount: 2,
      populationCount: 10,
      populationCap: 12,
      serverBusinesses: [
        {
          buildingId: 'bld_bakery',
          buildingKind: 'BAKERY',
          maxWorkers: 3,
          workerNpcIds: ['npc_1', 'npc_2'],
        },
        {
          buildingId: 'bld_builder',
          buildingKind: 'BUILDER_CAMP',
          maxWorkers: 8,
          workerNpcIds: ['npc_3', 'npc_4', 'npc_5'],
        },
      ],
    });

    // Zero static fake approval — 0% stays 0% when 0 citizens endorse
    expect(res.mayorApprovalPct).toBe(0);
    // Job capacity = 3 + 8 = 11 real slots (not 2 * 2 = 4!)
    expect(res.jobCapacity).toBe(11);
    // Employed = 5 unique workerNpcIds
    expect(res.employedCitizens).toBe(5);
    expect(res.unemployedDrifters).toBe(5);
    expect(res.societyDriftPct).toBe(50);
    expect(res.driftTier).toBe('HIGH_DRIFT');
  });
});
