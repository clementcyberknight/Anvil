/**
 * Pure presentation rules for one livestock pen.
 *
 * UI components consume this instead of embedding action-availability rules
 * and status text in JSX.
 */

import { formatGreenhouseCountdown } from '@/game/greenhouse-farm';
import {
  type RanchAnimalDefinition,
  type RanchAnimalKind,
  RANCH_ANIMAL_DEFINITIONS,
  RANCH_MAX_ANIMALS_PER_PEN,
  RANCH_MAX_FEED_QUEUE,
  type RanchPenProgress,
  type RanchPenState,
} from '@/game/livestock-ranch';

export interface RanchPenViewInput {
  readonly kind: RanchAnimalKind;
  readonly pen: RanchPenState;
  readonly progress: RanchPenProgress;
  readonly animalFeedQty: number;
  readonly pouchLivestockQty: number;
  readonly showSellAction: boolean;
}

export interface RanchPenView {
  readonly definition: RanchAnimalDefinition;
  readonly progress: RanchPenProgress;
  readonly adultCount: number;
  readonly babyCount: number;
  readonly totalInPen: number;
  readonly capacity: number;
  readonly feedQueued: number;
  readonly feedQueueCapacity: number;
  readonly pouchLivestockQty: number;
  readonly isPenFull: boolean;
  readonly hasAdults: boolean;
  readonly canPlace: boolean;
  readonly placeHint: string;
  readonly canFeed: boolean;
  readonly feedHint: string;
  readonly canBreed: boolean;
  readonly breedHint: string;
  readonly showSellAction: boolean;
  readonly canButcher: boolean;
  readonly butcherHint: string;
  readonly showTradeSection: boolean;
  readonly readyQty: number;
  readonly harvestStatus: string;
  readonly progressPct: number;
}

export function buildRanchPenView(input: RanchPenViewInput): RanchPenView {
  const definition = RANCH_ANIMAL_DEFINITIONS[input.kind];
  const progress = input.progress;
  const adultCount = progress.effectiveAdultCount;
  const babyCount = progress.effectiveBabyCount;
  const totalInPen = adultCount + babyCount;
  const capacity = RANCH_MAX_ANIMALS_PER_PEN;
  const feedQueueCapacity = RANCH_MAX_FEED_QUEUE;
  const isPenFull = totalInPen >= capacity;
  const hasAdults = adultCount >= 1;
  const canPlace = input.pouchLivestockQty > 0 && !isPenFull;

  const canFeed =
    hasAdults &&
    input.animalFeedQty > 0 &&
    input.pen.feedQueued < feedQueueCapacity;

  const canBreed =
    adultCount >= 2 &&
    !isPenFull &&
    input.animalFeedQty > 0 &&
    progress.breedCooldownSec <= 0;

  const canButcher =
    definition.butcherMeatQty > 0 || definition.butcherLeatherQty > 0;

  const readyQty = progress.effectiveReadyCount * definition.produceQtyPerAdult;

  let placeHint = `${input.pouchLivestockQty} in pouch`;

  if (isPenFull) {
    placeHint = 'Pen full';
  } else if (input.pouchLivestockQty <= 0) {
    placeHint = 'None in pouch';
  }

  let feedHint = 'Queue +1';

  if (input.pen.feedQueued >= feedQueueCapacity) {
    feedHint = 'Queue full';
  } else if (input.animalFeedQty <= 0) {
    feedHint = 'No feed';
  }

  let breedHint = 'Uses 1 feed';

  if (progress.breedCooldownSec > 0) {
    breedHint = formatGreenhouseCountdown(progress.breedCooldownSec);
  } else if (adultCount < 2) {
    breedHint = 'Need 2 adults';
  } else if (isPenFull) {
    breedHint = 'Pen full';
  } else if (input.animalFeedQty <= 0) {
    breedHint = 'No feed';
  }

  let butcherHint = `${definition.butcherMeatQty} meat`;

  if (definition.butcherLeatherQty > 0) {
    butcherHint = `${definition.butcherMeatQty} meat · ${definition.butcherLeatherQty} leather`;
  }

  let harvestStatus = 'Feed to begin';

  if (readyQty > 0) {
    harvestStatus = `${readyQty} ${definition.produceLabel} ready`;
  } else if (progress.isProducing) {
    harvestStatus = `Next in ${formatGreenhouseCountdown(progress.remainingSec)}`;
  }

  return {
    definition,
    progress,
    adultCount,
    babyCount,
    totalInPen,
    capacity,
    feedQueued: input.pen.feedQueued,
    feedQueueCapacity,
    pouchLivestockQty: input.pouchLivestockQty,
    isPenFull,
    hasAdults,
    canPlace,
    placeHint,
    canFeed,
    feedHint,
    canBreed,
    breedHint,
    showSellAction: input.showSellAction,
    canButcher,
    butcherHint,
    showTradeSection: hasAdults && (input.showSellAction || canButcher),
    readyQty,
    harvestStatus,
    progressPct: Math.round(progress.progress * 100),
  };
}
