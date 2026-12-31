module anvil::anvil_commodity;

use anvil::anvil_fees::{Self, FeeSchedule, FeeVault};
use std::string::String;
use sui::coin::{Self, Coin, TreasuryCap};
use sui::coin_registry::{Self, CoinRegistry, CurrencyInitializer, MetadataCap};
use sui::event;
use sui::sui::SUI;

const BPS_DENOMINATOR: u128 = 10_000;

const EBridgePaused: u64 = 500;
const EZeroAmount: u64 = 501;
const EEpochMintCapExceeded: u64 = 502;
const EInsufficientFeePayment: u64 = 503;
const ESupplyUnderflow: u64 = 504;

// Launch commodity types (0 decimals, 1:1 integer in-game item backing)
public struct LAKE_TROUT has key { id: UID }
public struct FIREWOOD has key { id: UID }
public struct STONE has key { id: UID }
public struct IRON_ORE has key { id: UID }
public struct WHEAT has key { id: UID }

public struct BridgeCap has key, store {
    id: UID,
}

public struct CommodityBridgeState<phantom T> has key {
    id: UID,
    treasury_cap: TreasuryCap<T>,
    epoch_mint_cap: u64,
    epoch_minted: u64,
    last_epoch: u64,
    total_backed_supply: u64,
    reference_unit_mist: u64,
    paused: bool,
}

public struct CommodityDepositMintEvent has copy, drop {
    amount: u64,
    recipient: address,
    fee_mist: u64,
    total_backed_supply_after: u64,
}

public struct CommodityWithdrawBurnEvent has copy, drop {
    amount: u64,
    sender: address,
    account_id_hint: String,
    fee_mist: u64,
    total_backed_supply_after: u64,
}

fun init(ctx: &mut TxContext) {
    let cap = BridgeCap { id: object::new(ctx) };
    transfer::transfer(cap, ctx.sender());
}

#[test_only]
public fun init_for_testing(ctx: &mut TxContext) {
    init(ctx);
}

fun finalize_bridge<T: key>(
    initializer: CurrencyInitializer<T>,
    treasury_cap: TreasuryCap<T>,
    epoch_mint_cap: u64,
    reference_unit_mist: u64,
    ctx: &mut TxContext,
): MetadataCap<T> {
    let meta_cap = coin_registry::finalize(initializer, ctx);
    let state = CommodityBridgeState<T> {
        id: object::new(ctx),
        treasury_cap,
        epoch_mint_cap,
        epoch_minted: 0,
        last_epoch: ctx.epoch(),
        total_backed_supply: 0,
        reference_unit_mist,
        paused: false,
    };
    transfer::share_object(state);
    meta_cap
}

public fun init_lake_trout(
    _cap: &BridgeCap,
    registry: &mut CoinRegistry,
    icon_url: String,
    epoch_mint_cap: u64,
    reference_unit_mist: u64,
    ctx: &mut TxContext,
): MetadataCap<LAKE_TROUT> {
    let (initializer, treasury_cap) = coin_registry::new_currency<LAKE_TROUT>(
        registry,
        0,
        b"TROUT".to_string(),
        b"Frostpeak Lake Trout".to_string(),
        b"1:1 backed Frostpeak Valley lake trout commodity token".to_string(),
        icon_url,
        ctx,
    );
    finalize_bridge(initializer, treasury_cap, epoch_mint_cap, reference_unit_mist, ctx)
}

public fun init_firewood(
    _cap: &BridgeCap,
    registry: &mut CoinRegistry,
    icon_url: String,
    epoch_mint_cap: u64,
    reference_unit_mist: u64,
    ctx: &mut TxContext,
): MetadataCap<FIREWOOD> {
    let (initializer, treasury_cap) = coin_registry::new_currency<FIREWOOD>(
        registry,
        0,
        b"WOOD".to_string(),
        b"Frostpeak Firewood".to_string(),
        b"1:1 backed Frostpeak Valley firewood commodity token".to_string(),
        icon_url,
        ctx,
    );
    finalize_bridge(initializer, treasury_cap, epoch_mint_cap, reference_unit_mist, ctx)
}

public fun init_stone(
    _cap: &BridgeCap,
    registry: &mut CoinRegistry,
    icon_url: String,
    epoch_mint_cap: u64,
    reference_unit_mist: u64,
    ctx: &mut TxContext,
): MetadataCap<STONE> {
    let (initializer, treasury_cap) = coin_registry::new_currency<STONE>(
        registry,
        0,
        b"STONE".to_string(),
        b"Frostpeak Stone".to_string(),
        b"1:1 backed Frostpeak Valley stone commodity token".to_string(),
        icon_url,
        ctx,
    );
    finalize_bridge(initializer, treasury_cap, epoch_mint_cap, reference_unit_mist, ctx)
}

public fun init_iron_ore(
    _cap: &BridgeCap,
    registry: &mut CoinRegistry,
    icon_url: String,
    epoch_mint_cap: u64,
    reference_unit_mist: u64,
    ctx: &mut TxContext,
): MetadataCap<IRON_ORE> {
    let (initializer, treasury_cap) = coin_registry::new_currency<IRON_ORE>(
        registry,
        0,
        b"IRON".to_string(),
        b"Frostpeak Iron Ore".to_string(),
        b"1:1 backed Frostpeak Valley iron ore commodity token".to_string(),
        icon_url,
        ctx,
    );
    finalize_bridge(initializer, treasury_cap, epoch_mint_cap, reference_unit_mist, ctx)
}

public fun init_wheat(
    _cap: &BridgeCap,
    registry: &mut CoinRegistry,
    icon_url: String,
    epoch_mint_cap: u64,
    reference_unit_mist: u64,
    ctx: &mut TxContext,
): MetadataCap<WHEAT> {
    let (initializer, treasury_cap) = coin_registry::new_currency<WHEAT>(
        registry,
        0,
        b"WHEAT".to_string(),
        b"Frostpeak Wheat".to_string(),
        b"1:1 backed Frostpeak Valley wheat commodity token".to_string(),
        icon_url,
        ctx,
    );
    finalize_bridge(initializer, treasury_cap, epoch_mint_cap, reference_unit_mist, ctx)
}

entry fun init_all_commodities(
    cap: &BridgeCap,
    registry: &mut CoinRegistry,
    trout_icon: String,
    wood_icon: String,
    stone_icon: String,
    iron_icon: String,
    wheat_icon: String,
    epoch_mint_cap: u64,
    reference_unit_mist: u64,
    ctx: &mut TxContext,
) {
    let m1 = init_lake_trout(cap, registry, trout_icon, epoch_mint_cap, reference_unit_mist, ctx);
    let m2 = init_firewood(cap, registry, wood_icon, epoch_mint_cap, reference_unit_mist, ctx);
    let m3 = init_stone(cap, registry, stone_icon, epoch_mint_cap, reference_unit_mist, ctx);
    let m4 = init_iron_ore(cap, registry, iron_icon, epoch_mint_cap, reference_unit_mist, ctx);
    let m5 = init_wheat(cap, registry, wheat_icon, epoch_mint_cap, reference_unit_mist, ctx);
    transfer::public_transfer(m1, ctx.sender());
    transfer::public_transfer(m2, ctx.sender());
    transfer::public_transfer(m3, ctx.sender());
    transfer::public_transfer(m4, ctx.sender());
    transfer::public_transfer(m5, ctx.sender());
}

fun compute_bridge_fee_mist(amount: u64, reference_unit_mist: u64, fee_bps: u64): u64 {
    if (fee_bps == 0 || amount == 0 || reference_unit_mist == 0) {
        return 0
    };
    let notional_mist = (amount as u128) * (reference_unit_mist as u128);
    let raw_fee = (notional_mist * (fee_bps as u128)) / BPS_DENOMINATOR;
    let fee = raw_fee as u64;
    if (fee == 0) { 1 } else { fee }
}

#[allow(lint(self_transfer))]
public fun deposit_mint<T: key>(
    _cap: &BridgeCap,
    bridge: &mut CommodityBridgeState<T>,
    fee_schedule: &FeeSchedule,
    fee_vault: &mut FeeVault,
    mut fee_payment: Coin<SUI>,
    amount: u64,
    recipient: address,
    ctx: &mut TxContext,
) {
    assert!(!bridge.paused, EBridgePaused);
    assert!(amount > 0, EZeroAmount);

    let current_epoch = ctx.epoch();
    if (current_epoch > bridge.last_epoch) {
        bridge.epoch_minted = 0;
        bridge.last_epoch = current_epoch;
    };
    assert!(bridge.epoch_minted + amount <= bridge.epoch_mint_cap, EEpochMintCapExceeded);

    let fee_bps = anvil_fees::bridge_deposit_fee_bps(fee_schedule);
    let required_fee_mist = compute_bridge_fee_mist(amount, bridge.reference_unit_mist, fee_bps);
    assert!(coin::value(&fee_payment) >= required_fee_mist, EInsufficientFeePayment);

    if (required_fee_mist > 0) {
        let fee_coin = coin::split(&mut fee_payment, required_fee_mist, ctx);
        anvil_fees::collect_fee(
            fee_vault,
            fee_schedule,
            anvil_fees::source_bridge_deposit(),
            required_fee_mist,
            0,
            coin::into_balance(fee_coin),
        );
    };
    if (coin::value(&fee_payment) > 0) {
        transfer::public_transfer(fee_payment, ctx.sender());
    } else {
        coin::destroy_zero(fee_payment);
    };

    bridge.epoch_minted = bridge.epoch_minted + amount;
    bridge.total_backed_supply = bridge.total_backed_supply + amount;
    let minted = coin::mint(&mut bridge.treasury_cap, amount, ctx);
    transfer::public_transfer(minted, recipient);

    event::emit(CommodityDepositMintEvent {
        amount,
        recipient,
        fee_mist: required_fee_mist,
        total_backed_supply_after: bridge.total_backed_supply,
    });
}

#[allow(lint(self_transfer))]
public fun withdraw_burn<T: key>(
    bridge: &mut CommodityBridgeState<T>,
    fee_schedule: &FeeSchedule,
    fee_vault: &mut FeeVault,
    mut fee_payment: Coin<SUI>,
    tokens: Coin<T>,
    account_id_hint: String,
    ctx: &mut TxContext,
) {
    assert!(!bridge.paused, EBridgePaused);
    let amount = coin::value(&tokens);
    assert!(amount > 0, EZeroAmount);
    assert!(bridge.total_backed_supply >= amount, ESupplyUnderflow);

    let fee_bps = anvil_fees::bridge_withdraw_fee_bps(fee_schedule);
    let required_fee_mist = compute_bridge_fee_mist(amount, bridge.reference_unit_mist, fee_bps);
    assert!(coin::value(&fee_payment) >= required_fee_mist, EInsufficientFeePayment);

    if (required_fee_mist > 0) {
        let fee_coin = coin::split(&mut fee_payment, required_fee_mist, ctx);
        anvil_fees::collect_fee(
            fee_vault,
            fee_schedule,
            anvil_fees::source_bridge_withdraw(),
            required_fee_mist,
            0,
            coin::into_balance(fee_coin),
        );
    };
    if (coin::value(&fee_payment) > 0) {
        transfer::public_transfer(fee_payment, ctx.sender());
    } else {
        coin::destroy_zero(fee_payment);
    };

    coin::burn(&mut bridge.treasury_cap, tokens);
    bridge.total_backed_supply = bridge.total_backed_supply - amount;

    event::emit(CommodityWithdrawBurnEvent {
        amount,
        sender: ctx.sender(),
        account_id_hint,
        fee_mist: required_fee_mist,
        total_backed_supply_after: bridge.total_backed_supply,
    });
}

public fun set_bridge_paused<T: key>(
    _cap: &BridgeCap,
    bridge: &mut CommodityBridgeState<T>,
    paused: bool,
) {
    bridge.paused = paused;
}

public fun update_bridge_limits<T: key>(
    _cap: &BridgeCap,
    bridge: &mut CommodityBridgeState<T>,
    epoch_mint_cap: u64,
    reference_unit_mist: u64,
) {
    bridge.epoch_mint_cap = epoch_mint_cap;
    bridge.reference_unit_mist = reference_unit_mist;
}

public fun total_backed_supply<T: key>(bridge: &CommodityBridgeState<T>): u64 {
    bridge.total_backed_supply
}

public fun epoch_mint_cap<T: key>(bridge: &CommodityBridgeState<T>): u64 {
    bridge.epoch_mint_cap
}

public fun epoch_minted<T: key>(bridge: &CommodityBridgeState<T>): u64 {
    bridge.epoch_minted
}

public fun is_paused<T: key>(bridge: &CommodityBridgeState<T>): bool {
    bridge.paused
}

public fun reference_unit_mist<T: key>(bridge: &CommodityBridgeState<T>): u64 {
    bridge.reference_unit_mist
}
