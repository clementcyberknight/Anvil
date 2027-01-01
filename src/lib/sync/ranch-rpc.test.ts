import { describe, expect, test } from 'bun:test';

import { createInitialLivestockRanchState } from '@/game/livestock-ranch';
import { parseRanchEnvelope } from '@/lib/sync/ranch-rpc';

const EMPTY_RANCH = createInitialLivestockRanchState();

describe('Ranch RPC envelope parser', () => {
  test('accepts a complete successful envelope', () => {
    const backpack = { livestock_cow: 2 };

    const result = parseRanchEnvelope(
      {
        ok: true,
        ranchState: EMPTY_RANCH,
        backpack,
        liquidCoinsFc: 125,
      },
      'Could not load the ranch.',
    );

    expect(result.ok).toBe(true);

    if (result.ok) {
      expect(result.ranchState).toBe(EMPTY_RANCH);
      expect(result.backpack).toBe(backpack);
      expect(result.liquidCoinsFc).toBe(125);
    }
  });

  test('uses the server error when one is supplied', () => {
    const result = parseRanchEnvelope(
      {
        ok: false,
        error: 'Anti-Corruption Law: the sitting Mayor cannot sell livestock.',
      },
      'Could not sell livestock.',
    );

    expect(result).toEqual({
      ok: false,
      error: 'Anti-Corruption Law: the sitting Mayor cannot sell livestock.',
    });
  });

  test('uses the fallback error when the server supplies no message', () => {
    const result = parseRanchEnvelope(
      { ok: false },
      'Could not sell livestock.',
    );

    expect(result).toEqual({
      ok: false,
      error: 'Could not sell livestock.',
    });
  });

  test('rejects a successful envelope without an authoritative backpack', () => {
    const result = parseRanchEnvelope(
      {
        ok: true,
        ranchState: EMPTY_RANCH,
        liquidCoinsFc: 125,
      },
      'Could not load the ranch.',
    );

    expect(result).toEqual({
      ok: false,
      error: 'Could not load the ranch. (server returned no backpack)',
    });
  });

  test('rejects a successful envelope without a ranch state', () => {
    const result = parseRanchEnvelope(
      {
        ok: true,
        backpack: {},
        liquidCoinsFc: 125,
      },
      'Could not load the ranch.',
    );

    expect(result).toEqual({
      ok: false,
      error: 'Could not load the ranch. (server returned no ranch state)',
    });
  });

  test('rejects a successful envelope without a coin balance', () => {
    const result = parseRanchEnvelope(
      {
        ok: true,
        ranchState: EMPTY_RANCH,
        backpack: {},
      },
      'Could not load the ranch.',
    );

    expect(result).toEqual({
      ok: false,
      error: 'Could not load the ranch. (server returned no coin balance)',
    });
  });
});
