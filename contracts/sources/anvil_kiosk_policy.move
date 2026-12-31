module anvil::anvil_kiosk_policy;

use anvil::anvil_collectible::AnvilCollectible;
use anvil::anvil_fees::{Self, FeeSchedule, FeeVault};
use sui::coin::{Self, Coin};
use sui::package::Publisher;
use sui::sui::SUI;
use sui::transfer_policy::{
    Self,
    TransferPolicy,
    TransferPolicyCap,
    TransferRequest,
};

const BPS_DENOMINATOR: u128 = 10_000;

const EInsufficientFeePayment: u64 = 800;

public struct AnvilRoyaltyRule has drop {}

public struct AnvilRoyaltyConfig has drop, store {
    platform_fee_bps: u64,
    royalty_bps: u64,
}

#[allow(lint(share_owned))]
public fun setup_policy(
    publisher: &Publisher,
    fee_schedule: &FeeSchedule,
    ctx: &mut TxContext,
): TransferPolicyCap<AnvilCollectible> {
    let (mut policy, cap) = transfer_policy::new<AnvilCollectible>(publisher, ctx);
    let cfg = AnvilRoyaltyConfig {
        platform_fee_bps: anvil_fees::kiosk_platform_fee_bps(fee_schedule),
        royalty_bps: anvil_fees::kiosk_royalty_bps(fee_schedule),
    };
    transfer_policy::add_rule(AnvilRoyaltyRule {}, &mut policy, &cap, cfg);
    transfer::public_share_object(policy);
    cap
}

entry fun setup_policy_and_keep(
    publisher: &Publisher,
    fee_schedule: &FeeSchedule,
    ctx: &mut TxContext,
) {
    let cap = setup_policy(publisher, fee_schedule, ctx);
    transfer::public_transfer(cap, ctx.sender());
}

public fun compute_kiosk_total_fee_mist(paid_price_mist: u64, fee_schedule: &FeeSchedule): u64 {
    let total_bps =
        anvil_fees::kiosk_platform_fee_bps(fee_schedule)
            + anvil_fees::kiosk_royalty_bps(fee_schedule);
    (((paid_price_mist as u128) * (total_bps as u128)) / BPS_DENOMINATOR) as u64
}

#[allow(lint(self_transfer))]
public fun pay_royalty_and_confirm(
    policy: &TransferPolicy<AnvilCollectible>,
    request: &mut TransferRequest<AnvilCollectible>,
    fee_schedule: &FeeSchedule,
    fee_vault: &mut FeeVault,
    mut fee_payment: Coin<SUI>,
    ctx: &mut TxContext,
): u64 {
    let _cfg: &AnvilRoyaltyConfig = transfer_policy::get_rule(AnvilRoyaltyRule {}, policy);
    let paid_price = transfer_policy::paid(request);
    let required_fee_mist = compute_kiosk_total_fee_mist(paid_price, fee_schedule);
    assert!(coin::value(&fee_payment) >= required_fee_mist, EInsufficientFeePayment);

    if (required_fee_mist > 0) {
        let fee_coin = coin::split(&mut fee_payment, required_fee_mist, ctx);
        anvil_fees::collect_fee(
            fee_vault,
            fee_schedule,
            anvil_fees::source_kiosk_market(),
            paid_price + required_fee_mist,
            paid_price,
            coin::into_balance(fee_coin),
        );
    };

    if (coin::value(&fee_payment) > 0) {
        transfer::public_transfer(fee_payment, ctx.sender());
    } else {
        coin::destroy_zero(fee_payment);
    };

    transfer_policy::add_receipt(AnvilRoyaltyRule {}, request);
    required_fee_mist
}
