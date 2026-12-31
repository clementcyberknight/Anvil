import { describe, expect, test } from 'bun:test';

import {
  computeWheelLandingRotationDeg,
  getWheelOfFateSlice,
  isWheelOfFateKey,
  pickRandomFateSliceIndex,
  WHEEL_OF_FATE_SLICES,
} from '@/game/wheel-of-fate';

describe('Wheel of Fate starting role selection', () => {
  test('1. Contains 8 distinct fates with Town Mayor as highest-paid role (56 FC / 20m)', () => {
    expect(WHEEL_OF_FATE_SLICES.length).toBe(8);

    const ids = new Set(WHEEL_OF_FATE_SLICES.map((s) => s.id));

    expect(ids.size).toBe(8);

    const mayor = getWheelOfFateSlice('mayor');

    expect(mayor.startsAsMayor).toBe(true);
    expect(mayor.salaryFc).toBe(56);

    for (let i = 0; i < WHEEL_OF_FATE_SLICES.length; i += 1) {
      const s = WHEEL_OF_FATE_SLICES[i];

      expect(isWheelOfFateKey(s.id)).toBe(true);

      if (!s.startsAsMayor) {
        expect(mayor.salaryFc).toBeGreaterThan(s.salaryFc * 2);
      }
    }
  });

  test('2. Random slice picker covers every index cleanly and clamps out-of-range inputs', () => {
    expect(pickRandomFateSliceIndex(0)).toBe(0);
    expect(pickRandomFateSliceIndex(0.9999)).toBe(7);
    expect(pickRandomFateSliceIndex(-5)).toBe(0);
    expect(pickRandomFateSliceIndex(10)).toBe(7);
  });

  test('3. Landing angle aligns every slice center directly under the 12-o-clock pointer', () => {
    const sweep = 360 / WHEEL_OF_FATE_SLICES.length;

    for (let i = 0; i < WHEEL_OF_FATE_SLICES.length; i += 1) {
      const deg = computeWheelLandingRotationDeg(i, 5);
      const sliceCenter = i * sweep + sweep / 2;

      expect(deg).toBeGreaterThanOrEqual(5 * 360);
      expect((sliceCenter + deg) % 360).toBeCloseTo(0, 6);
    }
  });
});
