/**
 * Typed result contract for livestock ranch RPCs.
 *
 * A successful ranch response must include the authoritative ranch state, the
 * player's backpack, and the player's coin balance. Missing fields become
 * explicit failures instead of triggering local guesses.
 */

import type { LivestockRanchState } from '@/game/livestock-ranch';
import type { BackendPricingItemId } from '@/lib/anvil-live-sync';

export type RanchBackpack = Readonly<
  Partial<Record<BackendPricingItemId, number>>
>;

export interface RanchRpcEnvelope {
  readonly ok?: boolean;
  readonly error?: string;
  readonly ranchState?: LivestockRanchState;
  readonly backpack?: RanchBackpack;
  readonly liquidCoinsFc?: number;
}

export interface RanchRpcSuccessBase {
  readonly ok: true;
  readonly ranchState: LivestockRanchState;
  readonly backpack: RanchBackpack;
  readonly liquidCoinsFc: number;
}

export interface RanchRpcFailure {
  readonly ok: false;
  readonly error: string;
}

export type RanchRpcResult = RanchRpcSuccessBase | RanchRpcFailure;

export type RanchCollectRpcResult =
  | (RanchRpcSuccessBase & {
      readonly produceItemId: BackendPricingItemId;
      readonly qtyCollected: number;
    })
  | RanchRpcFailure;

export type RanchSellRpcResult =
  | (RanchRpcSuccessBase & {
      readonly earnedFc: number;
    })
  | RanchRpcFailure;

export type RanchButcherRpcResult =
  | (RanchRpcSuccessBase & {
      readonly meatQty: number;
      readonly leatherQty: number;
    })
  | RanchRpcFailure;

export function parseRanchEnvelope(
  env: RanchRpcEnvelope,
  fallbackError: string,
): RanchRpcResult {
  if (env.ok !== true) {
    if (env.error !== undefined && env.error.length > 0) {
      return { ok: false, error: env.error };
    }

    return { ok: false, error: fallbackError };
  }

  if (env.ranchState === undefined) {
    return {
      ok: false,
      error: `${fallbackError} (server returned no ranch state)`,
    };
  }

  if (env.backpack === undefined) {
    return {
      ok: false,
      error: `${fallbackError} (server returned no backpack)`,
    };
  }

  if (env.liquidCoinsFc === undefined) {
    return {
      ok: false,
      error: `${fallbackError} (server returned no coin balance)`,
    };
  }

  return {
    ok: true,
    ranchState: env.ranchState,
    backpack: env.backpack,
    liquidCoinsFc: env.liquidCoinsFc,
  };
}
