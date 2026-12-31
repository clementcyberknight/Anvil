module anvil::anvil_market_router;

use anvil::anvil_fees::{Self, FeeSchedule, FeeVault};
use std::string::String;
use sui::coin::{Self, Coin};
use sui::event;
use sui::sui::SUI;

const EZeroSwapInput: u64 = 900;

public struct SwapFeeReceipt has drop {
    gross_mist: u64,
    fee_mist: u64,
    net_mist: u64,
}

public struct MarketRouterFeeEvent has copy, drop {
    trader: address,
    pair: String,
    gross_mist: u64,
    fee_mist: u64,
    net_mist: u64,
    schedule_version: u64,
}

/// Deducts Anvil's swap fee into FeeVault and returns the net SUI Coin for DeepBook swap execution in the same PTB.
public fun route_sui_swap_fee(
    fee_schedule: &FeeSchedule,
    fee_vault: &mut FeeVault,
    mut input_sui: Coin<SUI>,
    pair: String,
    ctx: &mut TxContext,
): (Coin<SUI>, SwapFeeReceipt) {
    let gross_mist = coin::value(&input_sui);
    assert!(gross_mist > 0, EZeroSwapInput);

    let (fee_mist, net_mist) = anvil_fees::compute_fee_split(
        gross_mist,
        anvil_fees::market_swap_fee_bps(fee_schedule),
    );
    let fee_coin = coin::split(&mut input_sui, fee_mist, ctx);
    anvil_fees::collect_fee(
        fee_vault,
        fee_schedule,
        anvil_fees::source_market_swap(),
        gross_mist,
        net_mist,
        coin::into_balance(fee_coin),
    );

    event::emit(MarketRouterFeeEvent {
        trader: ctx.sender(),
        pair,
        gross_mist,
        fee_mist,
        net_mist,
        schedule_version: anvil_fees::version(fee_schedule),
    });

    (
        input_sui,
        SwapFeeReceipt {
            gross_mist,
            fee_mist,
            net_mist,
        },
    )
}

public fun receipt_gross_mist(receipt: &SwapFeeReceipt): u64 { receipt.gross_mist }
public fun receipt_fee_mist(receipt: &SwapFeeReceipt): u64 { receipt.fee_mist }
public fun receipt_net_mist(receipt: &SwapFeeReceipt): u64 { receipt.net_mist }
