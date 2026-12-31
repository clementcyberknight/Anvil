import type { VillagerRoleKey } from '@/game/villager-atlas';

export type WheelOfFateKey =
  | 'mayor'
  | 'blacksmith'
  | 'doctor'
  | 'banker'
  | 'police'
  | 'builder'
  | 'miner'
  | 'baker';

export interface WheelOfFateSlice {
  readonly id: WheelOfFateKey;
  readonly title: string;
  readonly shortLabel: string;
  readonly occupation: VillagerRoleKey;
  readonly startsAsMayor: boolean;
  readonly salaryFc: number;
  readonly color: string;
  readonly summary: string;
}

export const STARTING_FATE_STORAGE_KEY = 'town.v1.startingFate';

export const WHEEL_OF_FATE_SLICES: readonly WheelOfFateSlice[] = [
  {
    id: 'mayor',
    title: 'Town Mayor',
    shortLabel: 'Mayor',
    occupation: 'citizen',
    startsAsMayor: true,
    salaryFc: 56,
    color: '#D97706',
    summary:
      'Rule Town Hall from Day 1 · Set taxes, command defenses, and earn 56 FC / 20m automatically from Treasury.',
  },
  {
    id: 'blacksmith',
    title: 'Blacksmith',
    shortLabel: 'Smith',
    occupation: 'blacksmith',
    startsAsMayor: false,
    salaryFc: 24,
    color: '#DC2626',
    summary:
      'Master the valley forge · Earn 24 FC / 20m automatically and run for Mayor in Summer elections.',
  },
  {
    id: 'doctor',
    title: 'Town Doctor',
    shortLabel: 'Doctor',
    occupation: 'doctor',
    startsAsMayor: false,
    salaryFc: 22,
    color: '#0D9488',
    summary:
      'Tend to alpine citizens · Earn 22 FC / 20m automatically and build grassroots support for Summer polls.',
  },
  {
    id: 'banker',
    title: 'Town Banker',
    shortLabel: 'Banker',
    occupation: 'banker',
    startsAsMayor: false,
    salaryFc: 22,
    color: '#059669',
    summary:
      'Manage valley credit · Earn 22 FC / 20m automatically and grow private businesses toward Town Hall.',
  },
  {
    id: 'police',
    title: 'Town Guard',
    shortLabel: 'Guard',
    occupation: 'police',
    startsAsMayor: false,
    salaryFc: 20,
    color: '#2563EB',
    summary:
      'Keep the valley safe · Earn 20 FC / 20m automatically while building citizen trust.',
  },
  {
    id: 'builder',
    title: 'Master Builder',
    shortLabel: 'Builder',
    occupation: 'builder',
    startsAsMayor: false,
    salaryFc: 20,
    color: '#B45309',
    summary:
      'Shape the frontier skyline · Earn 20 FC / 20m automatically and invest in your own shops & homes.',
  },
  {
    id: 'miner',
    title: 'Cave Miner',
    shortLabel: 'Miner',
    occupation: 'miner',
    startsAsMayor: false,
    salaryFc: 20,
    color: '#4F46E5',
    summary:
      'Delve into Echo Caves · Earn 20 FC / 20m automatically plus rich ore & glacier crystal hauls.',
  },
  {
    id: 'baker',
    title: 'Cozy Baker',
    shortLabel: 'Baker',
    occupation: 'baker',
    startsAsMayor: false,
    salaryFc: 18,
    color: '#EA580C',
    summary:
      'Feed the town hearth · Earn 18 FC / 20m automatically and win hearts before Summer elections.',
  },
];

export function isWheelOfFateKey(value: string): value is WheelOfFateKey {
  for (let i = 0; i < WHEEL_OF_FATE_SLICES.length; i += 1) {
    if (WHEEL_OF_FATE_SLICES[i].id === value) {
      return true;
    }
  }

  return false;
}

export function getWheelOfFateSlice(
  key: string | null | undefined
): WheelOfFateSlice {
  if (key !== undefined && key !== null) {
    const clean = key.trim().toLowerCase();

    for (let i = 0; i < WHEEL_OF_FATE_SLICES.length; i += 1) {
      if (WHEEL_OF_FATE_SLICES[i].id === clean) {
        return WHEEL_OF_FATE_SLICES[i];
      }
    }
  }

  return WHEEL_OF_FATE_SLICES[0];
}

export function pickRandomFateSliceIndex(
  randomUnit = Math.random()
): number {
  const safe = Number.isFinite(randomUnit)
    ? Math.max(0, Math.min(0.999999, randomUnit))
    : 0;

  return Math.floor(safe * WHEEL_OF_FATE_SLICES.length);
}

/**
 * Computes the exact clockwise rotation angle (degrees) so the center of `sliceIndex`
 * lands directly beneath the fixed 12-o'clock pointer after `fullSpins` revolutions.
 */
export function computeWheelLandingRotationDeg(
  sliceIndex: number,
  fullSpins = 5
): number {
  const count = WHEEL_OF_FATE_SLICES.length;
  const safeIndex = ((Math.floor(sliceIndex) % count) + count) % count;
  const sliceSweepDeg = 360 / count;
  const sliceCenterFromTopDeg = safeIndex * sliceSweepDeg + sliceSweepDeg / 2;
  const alignmentDeg = (360 - sliceCenterFromTopDeg) % 360;

  return Math.max(0, Math.floor(fullSpins)) * 360 + alignmentDeg;
}
