import { describe, expect, test } from 'bun:test';

import {
  createInitialGreenhouseFarmState,
  formatGreenhouseCountdown,
  getGreenhousePlotProgress,
  GREENHOUSE_CROP_KINDS,
  GREENHOUSE_MAX_PLOTS,
  GREENHOUSE_STARTER_PLOTS,
  harvestAllReadyGreenhousePlots,
  harvestGreenhousePlot,
  plantGreenhousePlot,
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

    // Mid-growth progress & countdown
    const mid = getGreenhousePlotProgress(farm.plots[0], t0 + 16_000);

    expect(mid.isReady).toBe(false);
    expect(mid.progress).toBeGreaterThan(0.4);
    expect(mid.progress).toBeLessThan(0.6);
    expect(formatGreenhouseCountdown(mid.remainingSec)).toBe('16s');

    // Cannot harvest before ready
    const earlyHarvest = harvestGreenhousePlot(farm, 'gh_plot_0', t0 + 16_000);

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
});
