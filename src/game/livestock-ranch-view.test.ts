import { describe, expect, test } from 'bun:test';

import { formatGreenhouseCountdown } from '@/game/greenhouse-farm';
import {
  createInitialLivestockRanchState,
  getRanchPenProgress,
  RANCH_ANIMAL_DEFINITIONS,
} from '@/game/livestock-ranch';
import { buildRanchPenView } from '@/game/livestock-ranch-view';

const COW = RANCH_ANIMAL_DEFINITIONS.cow;

describe('Livestock ranch pen view', () => {
  test('empty pen with no livestock in the pouch exposes no actions', () => {
    const state = createInitialLivestockRanchState();
    const pen = state.pens.cow;
    const progress = getRanchPenProgress(pen, 1_000);

    const view = buildRanchPenView({
      kind: 'cow',
      pen,
      progress,
      animalFeedQty: 0,
      pouchLivestockQty: 0,
      showSellAction: true,
    });

    expect(view.totalInPen).toBe(0);
    expect(view.canPlace).toBe(false);
    expect(view.placeHint).toBe('None in pouch');
    expect(view.canFeed).toBe(false);
    expect(view.canBreed).toBe(false);
    expect(view.readyQty).toBe(0);
    expect(view.harvestStatus).toBe('Feed to begin');
    expect(view.showTradeSection).toBe(false);
  });

  test('two adults with feed, a calf in the pouch, and ready milk', () => {
    const state = createInitialLivestockRanchState();

    const pen = {
      ...state.pens.cow,
      adultCount: 2,
      feedQueued: 1,
      readyCount: 2,
    };

    const progress = getRanchPenProgress(pen, 1_000);

    const view = buildRanchPenView({
      kind: 'cow',
      pen,
      progress,
      animalFeedQty: 2,
      pouchLivestockQty: 3,
      showSellAction: false,
    });

    expect(view.canPlace).toBe(true);
    expect(view.placeHint).toBe('3 in pouch');
    expect(view.canFeed).toBe(true);
    expect(view.feedHint).toBe('Queue +1');
    expect(view.canBreed).toBe(true);
    expect(view.breedHint).toBe('Uses 1 feed');
    expect(view.readyQty).toBe(2);
    expect(view.harvestStatus).toBe(`2 ${COW.produceLabel} ready`);
    expect(view.showSellAction).toBe(false);
    expect(view.canButcher).toBe(true);
    expect(view.showTradeSection).toBe(true);
  });

  test('a full pen cannot place and reports capacity instead of an empty pouch', () => {
    const state = createInitialLivestockRanchState();

    const pen = {
      ...state.pens.cow,
      adultCount: 6,
      feedQueued: 5,
      lastBreedAtMs: 1_000,
    };

    const progress = getRanchPenProgress(pen, 1_001);

    const view = buildRanchPenView({
      kind: 'cow',
      pen,
      progress,
      animalFeedQty: 0,
      pouchLivestockQty: 4,
      showSellAction: false,
    });

    expect(view.isPenFull).toBe(true);
    expect(view.canPlace).toBe(false);
    expect(view.placeHint).toBe('Pen full');
    expect(view.canFeed).toBe(false);
    expect(view.feedHint).toBe('Queue full');
    expect(view.canBreed).toBe(false);
    expect(view.breedHint).toBe(
      formatGreenhouseCountdown(progress.breedCooldownSec),
    );
  });

  test('a producing pen with a single adult exposes its next production timer', () => {
    const state = createInitialLivestockRanchState();

    const pen = {
      ...state.pens.chicken,
      adultCount: 1,
      producingSinceMs: 1_000,
    };

    const progress = getRanchPenProgress(pen, 2_000);

    const view = buildRanchPenView({
      kind: 'chicken',
      pen,
      progress,
      animalFeedQty: 1,
      pouchLivestockQty: 0,
      showSellAction: true,
    });

    expect(view.progress.isProducing).toBe(true);
    expect(view.harvestStatus.startsWith('Next in ')).toBe(true);
    expect(view.canBreed).toBe(false);
    expect(view.breedHint).toBe('Need 2 adults');
    expect(view.canPlace).toBe(false);
    expect(view.placeHint).toBe('None in pouch');
  });
});
