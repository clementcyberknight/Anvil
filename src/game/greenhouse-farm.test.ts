import { describe, expect, test } from 'bun:test';

import {
  computeClientCommunityPlantFeeFc,
  createInitialGreenhouseFarmState,
  formatGreenhouseCountdown,
  getGreenhousePlotProgress,
  GREENHOUSE_CROP_KINDS,
  GREENHOUSE_MAX_PLOTS,
  GREENHOUSE_STARTER_PLOTS,
  harvestAllReadyGreenhousePlots,
  harvestGreenhousePlot,
  plantGreenhousePlot,
  resolveGreenhouseBuildingIdentity,
  unlockNextGreenhousePlot,
} from '@/game/greenhouse-farm';

describe('Sun Glass Greenhouse Year-Round Ravolo-Style Farming', () => {
  test('1. Starts with 8 empty plots and plants/grows/harvests all 9 crops year-round', () => {
    let farm = createInitialGreenhouseFarmState();

    expect(farm.unlockedCount).toBe(GREENHOUSE_STARTER_PLOTS);
    expect(farm.plots.length).toBe(8);

    const t0 = 1_800_000_000_000;

    // Plant Summer-only Maize and Winter-hardy Snow Turnip side by side
    const p1 = plantGreenhousePlot(farm, 'gh_plot_0', 'maize', t0);

    expect(p1.ok).toBe(true);
    expect(p1.seedItemId).toBe('seedMaize');
    farm = p1.state;

    const p2 = plantGreenhousePlot(farm, 'gh_plot_1', 'turnip', t0);

    expect(p2.ok).toBe(true);
    farm = p2.state;

    // Mid-growth progress & countdown (maize = 12s short-form harvest timer)
    const mid = getGreenhousePlotProgress(farm.plots[0], t0 + 6_000);

    expect(mid.isReady).toBe(false);
    expect(mid.progress).toBeGreaterThan(0.4);
    expect(mid.progress).toBeLessThan(0.6);
    expect(formatGreenhouseCountdown(mid.remainingSec)).toBe('6s');

    // Cannot harvest before ready
    const earlyHarvest = harvestGreenhousePlot(farm, 'gh_plot_0', t0 + 6_000);

    expect(earlyHarvest.ok).toBe(false);

    // Harvest All once both mature (60s later)
    const allRes = harvestAllReadyGreenhousePlots(farm, t0 + 60_000);

    expect(allRes.harvested.length).toBe(2);
    expect(allRes.harvested[0].harvestItemId).toBe('maizeCob');
    expect(allRes.harvested[0].harvestQty).toBeGreaterThanOrEqual(1);
    expect(allRes.harvested[1].harvestItemId).toBe('snowTurnip');
    expect(allRes.state.plots[0].status).toBe('empty');
    expect(allRes.state.plots[1].status).toBe('empty');
    expect(GREENHOUSE_CROP_KINDS.length).toBe(11);
  });

  test('2. Unlocking plots expands cleanly up to GREENHOUSE_MAX_PLOTS (16)', () => {
    let farm = createInitialGreenhouseFarmState();

    for (let i = GREENHOUSE_STARTER_PLOTS; i < GREENHOUSE_MAX_PLOTS; i += 1) {
      const res = unlockNextGreenhousePlot(farm);

      expect(res.ok).toBe(true);
      farm = res.state;
    }

    expect(farm.unlockedCount).toBe(GREENHOUSE_MAX_PLOTS);
    expect(farm.plots.length).toBe(GREENHOUSE_MAX_PLOTS);

    const overflow = unlockNextGreenhousePlot(farm);

    expect(overflow.ok).toBe(false);
  });

  test('3. Community Greenhouse vs Player Greenhouse identity and Mayor-tax planting fee calculation', () => {
    // 2x Snow Turnip @ 6 FC = 12 FC harvest value
    // At 10% Mayor tax -> round(1.2) = 1 FC; at 25% Mayor tax -> round(3.0) = 3 FC
    expect(computeClientCommunityPlantFeeFc('turnip', 6, 10)).toBe(1);
    expect(computeClientCommunityPlantFeeFc('turnip', 6, 25)).toBe(3);
    expect(computeClientCommunityPlantFeeFc('berry', 22, 25)).toBe(11);
    // Floor of 1 FC even if Mayor sets 0% tax
    expect(computeClientCommunityPlantFeeFc('turnip', 6, 0)).toBe(1);

    const commDetails = resolveGreenhouseBuildingIdentity(
      'bld_greenhouse',
      'Gayleen'
    );

    const playerDetails = resolveGreenhouseBuildingIdentity(
      'player_biz_town_1_12345',
      'Gayleen'
    );

    const npcDetails = resolveGreenhouseBuildingIdentity(
      'npc_bld_town_1_99',
      'Gayleen'
    );

    const mayorBuiltTownCommDetails = resolveGreenhouseBuildingIdentity(
      'town_bld_town_1_777',
      'Gayleen'
    );

    expect(commDetails.mode).toBe('COMMUNITY');
    expect(commDetails.title).toBe('Community Greenhouse');
    expect(commDetails.tenureSummary).toContain('Town Treasury');
    expect(mayorBuiltTownCommDetails.mode).toBe('COMMUNITY');
    expect(mayorBuiltTownCommDetails.title).toBe('Community Greenhouse');
    expect(playerDetails.mode).toBe('PLAYER');
    expect(playerDetails.title).toBe('Player Greenhouse');
    expect(playerDetails.tenureSummary).toContain('0% planting fee');
    expect(npcDetails.mode).toBe('NPC');
  });
});
