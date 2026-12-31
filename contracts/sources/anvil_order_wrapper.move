module anvil::anvil_order_wrapper;

use anvil::anvil_fees::{Self, FeeSchedule, FeeVault};
use std::string::String;
use sui::coin::{Self, Coin};
use sui::event;
use sui::sui::SUI;

const EZeroNotional: u64 = 1000;
const EInsufficientOrderFee: u64 = 1001;

/// Emitted when an Anvil-routed DeepBook limit order pays the order-submission fee.
/// Tagged `audit_pending: true` until external mainnet audit per v3.md §10.2.
public struct OrderWrapperFeeEvent has copy, drop {
    order_id_hint: String,
    pair: String,
    trader: address,
    notional_mist: u64,
    fee_mist: u64,
    schedule_version: u64,
    audit_pending: bool,
}

#[allow(lint(self_transfer))]
public fun charge_limit_order_fee(
    fee_schedule: &FeeSchedule,
    fee_vault: &mut FeeVault,
    mut fee_payment: Coin<SUI>,
    notional_mist: u64,
    pair: String,
    order_id_hint: String,
    ctx: &mut TxContext,
): u64 {
    assert!(notional_mist > 0, EZeroNotional);
    let (fee_mist, net_mist) = anvil_fees::compute_fee_split(
        notional_mist,
        anvil_fees::order_wrapper_fee_bps(fee_schedule),
    );
    assert!(coin::value(&fee_payment) >= fee_mist, EInsufficientOrderFee);

    if (fee_mist > 0) {
        let fee_coin = coin::split(&mut fee_payment, fee_mist, ctx);
        anvil_fees::collect_fee(
            fee_vault,
            fee_schedule,
            anvil_fees::source_order_wrapper(),
            notional_mist,
            net_mist,
            coin::into_balance(fee_coin),
        );
    };

    if (coin::value(&fee_payment) > 0) {
        transfer::public_transfer(fee_payment, ctx.sender());
    } else {
        coin::destroy_zero(fee_payment);
    };

    event::emit(OrderWrapperFeeEvent {
        order_id_hint,
        pair,
        trader: ctx.sender(),
        notional_mist,
        fee_mist,
        schedule_version: anvil_fees::version(fee_schedule),
        audit_pending: true,
    });

    fee_mist
}
