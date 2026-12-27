import type { GameIconKey } from '@/game/icon-atlas';

export type RanchAnimalKind = 'chicken' | 'cow' | 'sheep' | 'bees';

export interface RanchAnimalDefinition {
  readonly kind: RanchAnimalKind;
  readonly name: string;
  readonly penLabel: string;
  readonly babyStageLabel: string;
  readonly adultStageLabel: string;
  readonly livestockItemId: GameIconKey;
  readonly feedItemId: GameIconKey;
  readonly iconKey: GameIconKey;
  readonly produceIconKey: GameIconKey;
  readonly produceLabel: string;
  readonly produceQtyPerAdult: number;
  readonly cycleDurationMs: number;
  readonly matureDurationMs: number;
  readonly breedCooldownMs: number;
  readonly adultSellFc: number;
  readonly butcherMeatQty: number;
  readonly butcherLeatherQty: number;
}

export const RANCH_ANIMAL_KINDS: readonly RanchAnimalKind[] = [
  'chicken',
  'cow',
  'sheep',
  'bees',
];

export const RANCH_ANIMAL_DEFINITIONS: Record<
  RanchAnimalKind,
  RanchAnimalDefinition
> = {
  chicken: {
    kind: 'chicken',
    name: 'Chickens',
    penLabel: 'Chicken Coop',
    babyStageLabel: 'Egg / Chick',
    adultStageLabel: 'Laying Hen',
    livestockItemId: 'forageBasket',
    feedItemId: 'fertilizerBag',
    iconKey: 'forageBasket',
    produceIconKey: 'snowHenEggs',
    produceLabel: 'Snow Hen Eggs',
    produceQtyPerAdult: 2,
    cycleDurationMs: 45 * 60_000,
    matureDurationMs: 30 * 60_000,
    breedCooldownMs: 30 * 60_000,
    adultSellFc: 21,
    butcherMeatQty: 1,
    butcherLeatherQty: 0,
  },
  cow: {
    kind: 'cow',
    name: 'Dairy Cows',
    penLabel: 'Dairy Cow Stall',
    babyStageLabel: 'Dairy Calf',
    adultStageLabel: 'Dairy Cow',
    livestockItemId: 'milkPail',
    feedItemId: 'fertilizerBag',
    iconKey: 'milkPail',
    produceIconKey: 'yakMilk',
    produceLabel: 'Fresh Milk',
    produceQtyPerAdult: 1,
    cycleDurationMs: 50 * 60_000,
    matureDurationMs: 60 * 60_000,
    breedCooldownMs: 60 * 60_000,
    adultSellFc: 38,
    butcherMeatQty: 2,
    butcherLeatherQty: 1,
  },
  sheep: {
    kind: 'sheep',
    name: 'Wool Sheep',
    penLabel: 'Wool Sheep Pen',
    babyStageLabel: 'Wool Lamb',
    adultStageLabel: 'Wool Sheep',
    livestockItemId: 'woolShears',
    feedItemId: 'fertilizerBag',
    iconKey: 'woolShears',
    produceIconKey: 'yakWool',
    produceLabel: 'Warm Wool',
    produceQtyPerAdult: 1,
    cycleDurationMs: 55 * 60_000,
    matureDurationMs: 45 * 60_000,
    breedCooldownMs: 45 * 60_000,
    adultSellFc: 32,
    butcherMeatQty: 1,
    butcherLeatherQty: 1,
  },
  bees: {
    kind: 'bees',
    name: 'Honey Bees',
    penLabel: 'Alpine Apiary',
    babyStageLabel: 'Bee Brood',
    adultStageLabel: 'Active Colony',
    livestockItemId: 'beeSmoker',
    feedItemId: 'fertilizerBag',
    iconKey: 'beeSmoker',
    produceIconKey: 'honeyJar',
    produceLabel: 'Wild Honey',
    produceQtyPerAdult: 1,
    cycleDurationMs: 60 * 60_000,
    matureDurationMs: 35 * 60_000,
    breedCooldownMs: 40 * 60_000,
    adultSellFc: 27,
    butcherMeatQty: 0,
    butcherLeatherQty: 0,
  },
};

export const RANCH_MAX_FEED_QUEUE = 5;
export const RANCH_MAX_ANIMALS_PER_PEN = 6;

export interface RanchBabyState {
  readonly id: string;
  readonly bornAtMs: number;
  readonly maturesAtMs: number;
}

export interface RanchPenState {
  readonly kind: RanchAnimalKind;
  readonly adultCount: number;
  readonly babies: readonly RanchBabyState[];
  readonly feedQueued: number;
  readonly producingSinceMs: number | null;
  readonly readyCount: number;
  readonly lastBreedAtMs: number | null;
}

export interface LivestockRanchState {
  readonly pens: Record<RanchAnimalKind, RanchPenState>;
}

export function createInitialLivestockRanchState(): LivestockRanchState {
  return {
    pens: {
      chicken: {
        kind: 'chicken',
        adultCount: 0,
        babies: [],
        feedQueued: 0,
        producingSinceMs: null,
        readyCount: 0,
        lastBreedAtMs: null,
      },
      cow: {
        kind: 'cow',
        adultCount: 0,
        babies: [],
        feedQueued: 0,
        producingSinceMs: null,
        readyCount: 0,
        lastBreedAtMs: null,
      },
      sheep: {
        kind: 'sheep',
        adultCount: 0,
        babies: [],
        feedQueued: 0,
        producingSinceMs: null,
        readyCount: 0,
        lastBreedAtMs: null,
      },
      bees: {
        kind: 'bees',
        adultCount: 0,
        babies: [],
        feedQueued: 0,
        producingSinceMs: null,
        readyCount: 0,
        lastBreedAtMs: null,
      },
    },
  };
}

export interface RanchPenProgress {
  readonly effectiveAdultCount: number;
  readonly effectiveBabyCount: number;
  readonly nextBabyMatureSec: number;
  readonly remainingSec: number;
  readonly progress: number;
  readonly effectiveReadyCount: number;
  readonly isProducing: boolean;
  readonly breedCooldownSec: number;
}

export function getRanchPenProgress(
  pen: RanchPenState,
  nowMs: number
): RanchPenProgress {
  const def = RANCH_ANIMAL_DEFINITIONS[pen.kind];
  let adults = pen.adultCount;
  let growingBabies = 0;
  let earliestBabyMs = Number.POSITIVE_INFINITY;

  for (let i = 0; i < pen.babies.length; i += 1) {
    const b = pen.babies[i];

    if (nowMs >= b.maturesAtMs) {
      adults += 1;
    } else {
      growingBabies += 1;

      if (b.maturesAtMs < earliestBabyMs) {
        earliestBabyMs = b.maturesAtMs;
      }
    }
  }

  const nextBabyMatureSec =
    growingBabies > 0 && Number.isFinite(earliestBabyMs)
      ? Math.ceil(Math.max(0, earliestBabyMs - nowMs) / 1_000)
      : 0;

  let ready = pen.readyCount;
  let queued = pen.feedQueued;
  let started = pen.producingSinceMs;

  while (started !== null && nowMs - started >= def.cycleDurationMs) {
    ready += Math.max(1, adults);

    if (queued > 0) {
      queued -= 1;
      started += def.cycleDurationMs;
    } else {
      started = null;
    }
  }

  const breedCooldownSec =
    pen.lastBreedAtMs !== null
      ? Math.ceil(
          Math.max(0, pen.lastBreedAtMs + def.breedCooldownMs - nowMs) / 1_000
        )
      : 0;

  if (started === null) {
    return {
      effectiveAdultCount: adults,
      effectiveBabyCount: growingBabies,
      nextBabyMatureSec,
      remainingSec: 0,
      progress: 0,
      effectiveReadyCount: ready,
      isProducing: false,
      breedCooldownSec,
    };
  }

  const elapsed = Math.max(0, nowMs - started);

  const remainingSec = Math.ceil(
    Math.max(0, def.cycleDurationMs - elapsed) / 1_000
  );

  const progress = Math.max(0, Math.min(1, elapsed / def.cycleDurationMs));

  return {
    effectiveAdultCount: adults,
    effectiveBabyCount: growingBabies,
    nextBabyMatureSec,
    remainingSec,
    progress,
    effectiveReadyCount: ready,
    isProducing: true,
    breedCooldownSec,
  };
}
