module anvil::anvil_buyback;

use anvil::anvil_catalog::{Self, StoreCatalog};
use anvil::anvil_collectible::{Self, AnvilCollectible};
use anvil::anvil_fees::{Self, FeeSchedule, FeeVault};
use anvil::anvil_treasury::{Self, InventoryVault, TreasuryLiquidityPool};
use std::string::String;
use sui::clock::Clock;
use sui::coin;
use sui::event;
use sui::table::{Self, Table};

const BPS_DENOMINATOR: u128 = 10_000;
const DEFAULT_BUYBACK_RATE_BPS: u64 = 2_000;
const DEFAULT_COOLDOWN_MS: u64 = 2_592_000_000;

const EBuybackPaused: u64 = 700;
const ENotOriginalBuyer: u64 = 701;
const ESkuNotBuybackEligible: u64 = 702;
const ECooldownNotElapsed: u64 = 703;
const EInvalidBuybackRate: u64 = 704;

public struct BuybackAdminCap has key, store {
    id: UID,
}

public struct BuybackConfig has key {
    id: UID,
    buyback_rate_bps: u64,
    cooldown_ms: u64,
    paused: bool,
    last_buyback_by_account: Table<address, u64>,
}

public struct BuybackEvent has copy, drop {
    collectible_id: ID,
    seller: address,
    sku_id: String,
    gross_mist: u64,
    fee_mist: u64,
    net_mist: u64,
    pool_balance_after_mist: u64,
}

fun init(ctx: &mut TxContext) {
    let cap = BuybackAdminCap { id: object::new(ctx) };
    let cfg = BuybackConfig {
        id: object::new(ctx),
        buyback_rate_bps: DEFAULT_BUYBACK_RATE_BPS,
        cooldown_ms: DEFAULT_COOLDOWN_MS,
        paused: false,
        last_buyback_by_account: table::new<address, u64>(ctx),
    };
    transfer::transfer(cap, ctx.sender());
    transfer::share_object(cfg);
}

#[test_only]
public fun init_for_testing(ctx: &mut TxContext) {
    init(ctx);
}

public fun update_buyback_config(
    _cap: &BuybackAdminCap,
    config: &mut BuybackConfig,
    buyback_rate_bps: u64,
    cooldown_ms: u64,
    paused: bool,
) {
    assert!((buyback_rate_bps as u128) <= BPS_DENOMINATOR, EInvalidBuybackRate);
    config.buyback_rate_bps = buyback_rate_bps;
    config.cooldown_ms = cooldown_ms;
    config.paused = paused;
}

#[allow(lint(self_transfer))]
public fun sell_back_collectible(
    config: &mut BuybackConfig,
    catalog: &StoreCatalog,
    fee_schedule: &FeeSchedule,
    fee_vault: &mut FeeVault,
    treasury_pool: &mut TreasuryLiquidityPool,
    inventory_vault: &mut InventoryVault,
    collectible: AnvilCollectible,
    clock: &Clock,
    ctx: &mut TxContext,
) {
    assert!(!config.paused, EBuybackPaused);
    let seller = ctx.sender();
    assert!(anvil_collectible::original_buyer(&collectible) == seller, ENotOriginalBuyer);

    let sku_id = anvil_collectible::sku_id(&collectible);
    let sku = anvil_catalog::get_sku(catalog, sku_id);
    assert!(anvil_catalog::sku_buyback_eligible(sku), ESkuNotBuybackEligible);

    let now_ms = clock.timestamp_ms();
    if (config.last_buyback_by_account.contains(seller)) {
        let last_ms = *config.last_buyback_by_account.borrow(seller);
        assert!(now_ms >= last_ms + config.cooldown_ms, ECooldownNotElapsed);
        let entry = config.last_buyback_by_account.borrow_mut(seller);
        *entry = now_ms;
    } else {
        config.last_buyback_by_account.add(seller, now_ms);
    };

    let original_price_mist = anvil_collectible::original_price_mist(&collectible);
    let gross_payout_mist = (
        ((original_price_mist as u128) * (config.buyback_rate_bps as u128)) / BPS_DENOMINATOR
    ) as u64;

    let (fee_mist, seller_net_mist) = anvil_fees::compute_fee_split(
        gross_payout_mist,
        anvil_fees::buyback_fee_bps(fee_schedule),
    );

    let mut payout_bal = anvil_treasury::disburse_buyback(treasury_pool, gross_payout_mist, ctx);
    let fee_bal = payout_bal.split(fee_mist);
    anvil_fees::collect_fee(
        fee_vault,
        fee_schedule,
        anvil_fees::source_buyback(),
        gross_payout_mist,
        seller_net_mist,
        fee_bal,
    );

    let seller_coin = coin::from_balance(payout_bal, ctx);
    transfer::public_transfer(seller_coin, seller);

    let collectible_id = object::id(&collectible);
    anvil_treasury::store_returned_collectible(inventory_vault, collectible);

    event::emit(BuybackEvent {
        collectible_id,
        seller,
        sku_id,
        gross_mist: gross_payout_mist,
        fee_mist,
        net_mist: seller_net_mist,
        pool_balance_after_mist: anvil_treasury::pool_balance_mist(treasury_pool),
    });
}

public fun buyback_rate_bps(config: &BuybackConfig): u64 { config.buyback_rate_bps }
public fun cooldown_ms(config: &BuybackConfig): u64 { config.cooldown_ms }
public fun is_paused(config: &BuybackConfig): bool { config.paused }
