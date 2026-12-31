module anvil::anvil_fees;

use sui::balance::{Self, Balance};
use sui::coin;
use sui::event;
use sui::sui::SUI;

const BPS_DENOMINATOR: u128 = 10_000;

const DEFAULT_STORE_FEE_BPS: u64 = 1_500;
const DEFAULT_BUYBACK_FEE_BPS: u64 = 1_000;
const DEFAULT_MARKET_SWAP_FEE_BPS: u64 = 100;
const DEFAULT_ORDER_WRAPPER_FEE_BPS: u64 = 50;
const DEFAULT_KIOSK_PLATFORM_FEE_BPS: u64 = 500;
const DEFAULT_KIOSK_ROYALTY_BPS: u64 = 500;
const DEFAULT_BRIDGE_DEPOSIT_FEE_BPS: u64 = 25;
const DEFAULT_BRIDGE_WITHDRAW_FEE_BPS: u64 = 50;
const DEFAULT_MAX_FEE_BPS: u64 = 3_000;

public struct SOURCE_KIND has copy, drop {}

public fun source_store(): u8 { 0 }
public fun source_buyback(): u8 { 1 }
public fun source_market_swap(): u8 { 2 }
public fun source_order_wrapper(): u8 { 3 }
public fun source_kiosk_market(): u8 { 4 }
public fun source_bridge_deposit(): u8 { 5 }
public fun source_bridge_withdraw(): u8 { 6 }

const EInvalidFeeBps: u64 = 100;
const EZeroWithdrawal: u64 = 101;
const EInsufficientVaultBalance: u64 = 102;
const EInvalidFeeBalance: u64 = 103;

public struct FeeAdminCap has key, store {
    id: UID,
}

public struct FeeSchedule has key {
    id: UID,
    version: u64,
    store_fee_bps: u64,
    buyback_fee_bps: u64,
    market_swap_fee_bps: u64,
    order_wrapper_fee_bps: u64,
    kiosk_platform_fee_bps: u64,
    kiosk_royalty_bps: u64,
    bridge_deposit_fee_bps: u64,
    bridge_withdraw_fee_bps: u64,
    max_fee_bps: u64,
}

public struct FeeVault has key {
    id: UID,
    balance: Balance<SUI>,
    total_collected_mist: u64,
}

public struct FeeScheduleUpdatedEvent has copy, drop {
    version: u64,
    store_fee_bps: u64,
    buyback_fee_bps: u64,
    market_swap_fee_bps: u64,
    order_wrapper_fee_bps: u64,
    kiosk_platform_fee_bps: u64,
    kiosk_royalty_bps: u64,
    bridge_deposit_fee_bps: u64,
    bridge_withdraw_fee_bps: u64,
}

public struct FeeCollectedEvent has copy, drop {
    source_kind: u8,
    gross_mist: u64,
    fee_mist: u64,
    net_mist: u64,
    schedule_version: u64,
}

public struct FeeWithdrawnEvent has copy, drop {
    amount_mist: u64,
    recipient: address,
    vault_balance_after_mist: u64,
}

fun init(ctx: &mut TxContext) {
    let cap = FeeAdminCap { id: object::new(ctx) };
    let schedule = FeeSchedule {
        id: object::new(ctx),
        version: 1,
        store_fee_bps: DEFAULT_STORE_FEE_BPS,
        buyback_fee_bps: DEFAULT_BUYBACK_FEE_BPS,
        market_swap_fee_bps: DEFAULT_MARKET_SWAP_FEE_BPS,
        order_wrapper_fee_bps: DEFAULT_ORDER_WRAPPER_FEE_BPS,
        kiosk_platform_fee_bps: DEFAULT_KIOSK_PLATFORM_FEE_BPS,
        kiosk_royalty_bps: DEFAULT_KIOSK_ROYALTY_BPS,
        bridge_deposit_fee_bps: DEFAULT_BRIDGE_DEPOSIT_FEE_BPS,
        bridge_withdraw_fee_bps: DEFAULT_BRIDGE_WITHDRAW_FEE_BPS,
        max_fee_bps: DEFAULT_MAX_FEE_BPS,
    };
    let vault = FeeVault {
        id: object::new(ctx),
        balance: balance::zero<SUI>(),
        total_collected_mist: 0,
    };
    transfer::transfer(cap, ctx.sender());
    transfer::share_object(schedule);
    transfer::share_object(vault);
}

#[test_only]
public fun init_for_testing(ctx: &mut TxContext) {
    init(ctx);
}

/// Computes `(fee_mist, net_mist)` using u128 intermediate math so `fee + net == gross` always holds.
public fun compute_fee_split(gross_mist: u64, fee_bps: u64): (u64, u64) {
    assert!((fee_bps as u128) <= BPS_DENOMINATOR, EInvalidFeeBps);
    let fee_u128 = ((gross_mist as u128) * (fee_bps as u128)) / BPS_DENOMINATOR;
    let fee_mist = fee_u128 as u64;
    let net_mist = gross_mist - fee_mist;
    (fee_mist, net_mist)
}

public(package) fun collect_fee(
    vault: &mut FeeVault,
    schedule: &FeeSchedule,
    source_kind: u8,
    gross_mist: u64,
    net_mist: u64,
    fee_balance: Balance<SUI>,
) {
    let fee_mist = fee_balance.value();
    assert!(fee_mist + net_mist == gross_mist, EInvalidFeeBalance);
    vault.balance.join(fee_balance);
    vault.total_collected_mist = vault.total_collected_mist + fee_mist;
    event::emit(FeeCollectedEvent {
        source_kind,
        gross_mist,
        fee_mist,
        net_mist,
        schedule_version: schedule.version,
    });
}

public fun update_fee_schedule(
    _cap: &FeeAdminCap,
    schedule: &mut FeeSchedule,
    store_fee_bps: u64,
    buyback_fee_bps: u64,
    market_swap_fee_bps: u64,
    order_wrapper_fee_bps: u64,
    kiosk_platform_fee_bps: u64,
    kiosk_royalty_bps: u64,
    bridge_deposit_fee_bps: u64,
    bridge_withdraw_fee_bps: u64,
) {
    let max_bps = schedule.max_fee_bps;
    assert!(store_fee_bps <= max_bps, EInvalidFeeBps);
    assert!(buyback_fee_bps <= max_bps, EInvalidFeeBps);
    assert!(market_swap_fee_bps <= max_bps, EInvalidFeeBps);
    assert!(order_wrapper_fee_bps <= max_bps, EInvalidFeeBps);
    assert!(kiosk_platform_fee_bps + kiosk_royalty_bps <= max_bps, EInvalidFeeBps);
    assert!(bridge_deposit_fee_bps <= max_bps, EInvalidFeeBps);
    assert!(bridge_withdraw_fee_bps <= max_bps, EInvalidFeeBps);

    schedule.version = schedule.version + 1;
    schedule.store_fee_bps = store_fee_bps;
    schedule.buyback_fee_bps = buyback_fee_bps;
    schedule.market_swap_fee_bps = market_swap_fee_bps;
    schedule.order_wrapper_fee_bps = order_wrapper_fee_bps;
    schedule.kiosk_platform_fee_bps = kiosk_platform_fee_bps;
    schedule.kiosk_royalty_bps = kiosk_royalty_bps;
    schedule.bridge_deposit_fee_bps = bridge_deposit_fee_bps;
    schedule.bridge_withdraw_fee_bps = bridge_withdraw_fee_bps;

    event::emit(FeeScheduleUpdatedEvent {
        version: schedule.version,
        store_fee_bps,
        buyback_fee_bps,
        market_swap_fee_bps,
        order_wrapper_fee_bps,
        kiosk_platform_fee_bps,
        kiosk_royalty_bps,
        bridge_deposit_fee_bps,
        bridge_withdraw_fee_bps,
    });
}

public fun withdraw_fees(
    _cap: &FeeAdminCap,
    vault: &mut FeeVault,
    amount_mist: u64,
    recipient: address,
    ctx: &mut TxContext,
) {
    assert!(amount_mist > 0, EZeroWithdrawal);
    assert!(vault.balance.value() >= amount_mist, EInsufficientVaultBalance);
    let withdrawn = coin::from_balance(vault.balance.split(amount_mist), ctx);
    let vault_balance_after_mist = vault.balance.value();
    transfer::public_transfer(withdrawn, recipient);
    event::emit(FeeWithdrawnEvent {
        amount_mist,
        recipient,
        vault_balance_after_mist,
    });
}

public fun version(schedule: &FeeSchedule): u64 { schedule.version }
public fun store_fee_bps(schedule: &FeeSchedule): u64 { schedule.store_fee_bps }
public fun buyback_fee_bps(schedule: &FeeSchedule): u64 { schedule.buyback_fee_bps }
public fun market_swap_fee_bps(schedule: &FeeSchedule): u64 { schedule.market_swap_fee_bps }
public fun order_wrapper_fee_bps(schedule: &FeeSchedule): u64 { schedule.order_wrapper_fee_bps }
public fun kiosk_platform_fee_bps(schedule: &FeeSchedule): u64 { schedule.kiosk_platform_fee_bps }
public fun kiosk_royalty_bps(schedule: &FeeSchedule): u64 { schedule.kiosk_royalty_bps }
public fun bridge_deposit_fee_bps(schedule: &FeeSchedule): u64 { schedule.bridge_deposit_fee_bps }
public fun bridge_withdraw_fee_bps(schedule: &FeeSchedule): u64 { schedule.bridge_withdraw_fee_bps }
public fun max_fee_bps(schedule: &FeeSchedule): u64 { schedule.max_fee_bps }
public fun vault_balance_mist(vault: &FeeVault): u64 { vault.balance.value() }
public fun total_collected_mist(vault: &FeeVault): u64 { vault.total_collected_mist }
