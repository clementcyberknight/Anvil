module anvil::anvil_treasury;

use anvil::anvil_collectible::AnvilCollectible;
use sui::balance::{Self, Balance};
use sui::coin::{Self, Coin};
use sui::dynamic_object_field as dof;
use sui::event;
use sui::sui::SUI;

const DEFAULT_EPOCH_BUYBACK_CAP_MIST: u64 = 100_000_000_000;

const ETreasuryPaused: u64 = 200;
const EEpochBuybackCapExceeded: u64 = 201;
const EInsufficientPoolBalance: u64 = 202;
const EReserveFloorBreached: u64 = 203;
const EZeroAmount: u64 = 204;

public struct TreasuryAdminCap has key, store {
    id: UID,
}

public struct PauseCap has key, store {
    id: UID,
}

public struct TreasuryLiquidityPool has key {
    id: UID,
    balance: Balance<SUI>,
    reserve_floor_mist: u64,
    epoch_buyback_cap_mist: u64,
    epoch_buyback_spent_mist: u64,
    last_buyback_epoch: u64,
    paused: bool,
    total_inflows_mist: u64,
    total_buybacks_mist: u64,
}

public struct InventoryVault has key {
    id: UID,
    returned_count: u64,
}

public struct TreasuryDepositEvent has copy, drop {
    amount_mist: u64,
    sender: address,
    pool_balance_after_mist: u64,
}

public struct TreasuryPauseEvent has copy, drop {
    paused: bool,
}

public struct TreasuryWithdrawEvent has copy, drop {
    amount_mist: u64,
    recipient: address,
    pool_balance_after_mist: u64,
}

fun init(ctx: &mut TxContext) {
    let admin_cap = TreasuryAdminCap { id: object::new(ctx) };
    let pause_cap = PauseCap { id: object::new(ctx) };
    let pool = TreasuryLiquidityPool {
        id: object::new(ctx),
        balance: balance::zero<SUI>(),
        reserve_floor_mist: 0,
        epoch_buyback_cap_mist: DEFAULT_EPOCH_BUYBACK_CAP_MIST,
        epoch_buyback_spent_mist: 0,
        last_buyback_epoch: ctx.epoch(),
        paused: false,
        total_inflows_mist: 0,
        total_buybacks_mist: 0,
    };
    let vault = InventoryVault {
        id: object::new(ctx),
        returned_count: 0,
    };
    transfer::transfer(admin_cap, ctx.sender());
    transfer::transfer(pause_cap, ctx.sender());
    transfer::share_object(pool);
    transfer::share_object(vault);
}

#[test_only]
public fun init_for_testing(ctx: &mut TxContext) {
    init(ctx);
}

public(package) fun deposit_net_principal(
    pool: &mut TreasuryLiquidityPool,
    principal: Balance<SUI>,
    sender: address,
) {
    let amount_mist = principal.value();
    pool.balance.join(principal);
    pool.total_inflows_mist = pool.total_inflows_mist + amount_mist;
    event::emit(TreasuryDepositEvent {
        amount_mist,
        sender,
        pool_balance_after_mist: pool.balance.value(),
    });
}

public fun deposit_liquidity(
    pool: &mut TreasuryLiquidityPool,
    payment: Coin<SUI>,
    ctx: &TxContext,
) {
    let amount_mist = coin::value(&payment);
    assert!(amount_mist > 0, EZeroAmount);
    deposit_net_principal(pool, coin::into_balance(payment), ctx.sender());
}

public(package) fun disburse_buyback(
    pool: &mut TreasuryLiquidityPool,
    gross_mist: u64,
    ctx: &TxContext,
): Balance<SUI> {
    assert!(!pool.paused, ETreasuryPaused);
    assert!(gross_mist > 0, EZeroAmount);
    let current_epoch = ctx.epoch();
    if (current_epoch > pool.last_buyback_epoch) {
        pool.epoch_buyback_spent_mist = 0;
        pool.last_buyback_epoch = current_epoch;
    };
    assert!(
        pool.epoch_buyback_spent_mist + gross_mist <= pool.epoch_buyback_cap_mist,
        EEpochBuybackCapExceeded,
    );
    let current_bal = pool.balance.value();
    assert!(current_bal >= gross_mist, EInsufficientPoolBalance);
    assert!(current_bal - gross_mist >= pool.reserve_floor_mist, EReserveFloorBreached);

    pool.epoch_buyback_spent_mist = pool.epoch_buyback_spent_mist + gross_mist;
    pool.total_buybacks_mist = pool.total_buybacks_mist + gross_mist;
    pool.balance.split(gross_mist)
}

public(package) fun store_returned_collectible(
    vault: &mut InventoryVault,
    collectible: AnvilCollectible,
) {
    let id = object::id(&collectible);
    dof::add(&mut vault.id, id, collectible);
    vault.returned_count = vault.returned_count + 1;
}

public fun withdraw_returned_collectible(
    _cap: &TreasuryAdminCap,
    vault: &mut InventoryVault,
    collectible_id: ID,
    recipient: address,
) {
    let collectible: AnvilCollectible = dof::remove(&mut vault.id, collectible_id);
    transfer::public_transfer(collectible, recipient);
}

public fun update_policy(
    _cap: &TreasuryAdminCap,
    pool: &mut TreasuryLiquidityPool,
    reserve_floor_mist: u64,
    epoch_buyback_cap_mist: u64,
) {
    pool.reserve_floor_mist = reserve_floor_mist;
    pool.epoch_buyback_cap_mist = epoch_buyback_cap_mist;
}

public fun set_paused(
    _cap: &PauseCap,
    pool: &mut TreasuryLiquidityPool,
    paused: bool,
) {
    pool.paused = paused;
    event::emit(TreasuryPauseEvent { paused });
}

public fun withdraw_treasury(
    _cap: &TreasuryAdminCap,
    pool: &mut TreasuryLiquidityPool,
    amount_mist: u64,
    recipient: address,
    ctx: &mut TxContext,
) {
    assert!(amount_mist > 0, EZeroAmount);
    let current_bal = pool.balance.value();
    assert!(current_bal >= amount_mist, EInsufficientPoolBalance);
    assert!(current_bal - amount_mist >= pool.reserve_floor_mist, EReserveFloorBreached);
    let withdrawn = coin::from_balance(pool.balance.split(amount_mist), ctx);
    let pool_balance_after_mist = pool.balance.value();
    transfer::public_transfer(withdrawn, recipient);
    event::emit(TreasuryWithdrawEvent {
        amount_mist,
        recipient,
        pool_balance_after_mist,
    });
}

public fun pool_balance_mist(pool: &TreasuryLiquidityPool): u64 { pool.balance.value() }
public fun reserve_floor_mist(pool: &TreasuryLiquidityPool): u64 { pool.reserve_floor_mist }
public fun epoch_buyback_cap_mist(pool: &TreasuryLiquidityPool): u64 { pool.epoch_buyback_cap_mist }
public fun epoch_buyback_spent_mist(pool: &TreasuryLiquidityPool): u64 { pool.epoch_buyback_spent_mist }
public fun is_paused(pool: &TreasuryLiquidityPool): bool { pool.paused }
public fun total_inflows_mist(pool: &TreasuryLiquidityPool): u64 { pool.total_inflows_mist }
public fun total_buybacks_mist(pool: &TreasuryLiquidityPool): u64 { pool.total_buybacks_mist }
public fun returned_count(vault: &InventoryVault): u64 { vault.returned_count }
public fun has_returned_collectible(vault: &InventoryVault, collectible_id: ID): bool {
    dof::exists(&vault.id, collectible_id)
}
