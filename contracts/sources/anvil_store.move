module anvil::anvil_store;

use anvil::anvil_catalog::{Self, StoreCatalog};
use anvil::anvil_collectible;
use anvil::anvil_fees::{Self, FeeSchedule, FeeVault};
use anvil::anvil_pass;
use anvil::anvil_treasury::{Self, PauseCap, TreasuryLiquidityPool};
use std::string::String;
use sui::clock::Clock;
use sui::coin::{Self, Coin};
use sui::event;
use sui::sui::SUI;

const ROYAL_PASS_DURATION_MS: u64 = 2_592_000_000;

const EStorePaused: u64 = 600;
const ESkuInactive: u64 = 601;
const ECatalogVersionMismatch: u64 = 602;
const EPriceMismatch: u64 = 603;
const EIncorrectPayment: u64 = 604;
const EEditionCapReached: u64 = 605;
const EWrongSkuKind: u64 = 606;

public struct StoreState has key {
    id: UID,
    paused: bool,
    purchase_seq: u64,
}

public struct PurchaseEvent has copy, drop {
    purchase_seq: u64,
    catalog_version: u64,
    buyer: address,
    recipient: address,
    recipient_account: String,
    sku_id: String,
    sku_kind: u8,
    gross_mist: u64,
    fee_mist: u64,
    net_mist: u64,
    fee_schedule_version: u64,
    artifact_id: Option<ID>,
    timestamp_ms: u64,
}

public struct BundleCollectibleMintedEvent has copy, drop {
    purchase_seq: u64,
    sku_id: String,
    asset_key: String,
    collectible_id: ID,
    recipient: address,
    original_price_mist: u64,
}

fun init(ctx: &mut TxContext) {
    let state = StoreState {
        id: object::new(ctx),
        paused: false,
        purchase_seq: 0,
    };
    transfer::share_object(state);
}

#[test_only]
public fun init_for_testing(ctx: &mut TxContext) {
    init(ctx);
}

public fun set_store_paused(
    _cap: &PauseCap,
    store: &mut StoreState,
    paused: bool,
) {
    store.paused = paused;
}

fun validate_and_split_payment(
    store: &mut StoreState,
    catalog: &mut StoreCatalog,
    fee_schedule: &FeeSchedule,
    fee_vault: &mut FeeVault,
    treasury_pool: &mut TreasuryLiquidityPool,
    sku_id: String,
    expected_catalog_version: u64,
    expected_price_mist: u64,
    mut payment: Coin<SUI>,
    ctx: &mut TxContext,
): (u64, u8, u64, String, u64, u64, u64, u64) {
    assert!(!store.paused, EStorePaused);
    let catalog_version = anvil_catalog::version(catalog);
    assert!(catalog_version == expected_catalog_version, ECatalogVersionMismatch);

    let sku = anvil_catalog::borrow_sku_mut(catalog, sku_id);
    assert!(anvil_catalog::sku_active(sku), ESkuInactive);
    let price_mist = anvil_catalog::sku_price_mist(sku);
    assert!(price_mist == expected_price_mist, EPriceMismatch);
    assert!(coin::value(&payment) == price_mist, EIncorrectPayment);

    let edition_cap = anvil_catalog::sku_edition_cap(sku);
    let current_minted = anvil_catalog::sku_minted_count(sku);
    assert!(edition_cap == 0 || current_minted < edition_cap, EEditionCapReached);

    let serial = anvil_catalog::increment_minted_count(sku);
    let sku_kind = anvil_catalog::sku_kind(sku);
    let duration_ms = anvil_catalog::sku_duration_ms(sku);
    let asset_key = anvil_catalog::sku_asset_key(sku);

    store.purchase_seq = store.purchase_seq + 1;
    let purchase_seq = store.purchase_seq;

    let (fee_mist, net_mist) = anvil_fees::compute_fee_split(
        price_mist,
        anvil_fees::store_fee_bps(fee_schedule),
    );
    let fee_coin = coin::split(&mut payment, fee_mist, ctx);
    anvil_fees::collect_fee(
        fee_vault,
        fee_schedule,
        anvil_fees::source_store(),
        price_mist,
        net_mist,
        coin::into_balance(fee_coin),
    );
    anvil_treasury::deposit_net_principal(
        treasury_pool,
        coin::into_balance(payment),
        ctx.sender(),
    );

    (
        purchase_seq,
        sku_kind,
        duration_ms,
        asset_key,
        serial,
        price_mist,
        fee_mist,
        net_mist,
    )
}

public fun purchase_consumable(
    store: &mut StoreState,
    catalog: &mut StoreCatalog,
    fee_schedule: &FeeSchedule,
    fee_vault: &mut FeeVault,
    treasury_pool: &mut TreasuryLiquidityPool,
    sku_id: String,
    expected_catalog_version: u64,
    expected_price_mist: u64,
    payment: Coin<SUI>,
    recipient_account: String,
    clock: &Clock,
    ctx: &mut TxContext,
) {
    let (
        purchase_seq,
        sku_kind,
        _duration_ms,
        _asset_key,
        _serial,
        gross_mist,
        fee_mist,
        net_mist,
    ) = validate_and_split_payment(
        store,
        catalog,
        fee_schedule,
        fee_vault,
        treasury_pool,
        sku_id,
        expected_catalog_version,
        expected_price_mist,
        payment,
        ctx,
    );
    assert!(
        sku_kind == anvil_catalog::kind_consumable()
            || sku_kind == anvil_catalog::kind_timed_entitlement(),
        EWrongSkuKind,
    );

    event::emit(PurchaseEvent {
        purchase_seq,
        catalog_version: expected_catalog_version,
        buyer: ctx.sender(),
        recipient: ctx.sender(),
        recipient_account,
        sku_id,
        sku_kind,
        gross_mist,
        fee_mist,
        net_mist,
        fee_schedule_version: anvil_fees::version(fee_schedule),
        artifact_id: option::none<ID>(),
        timestamp_ms: clock.timestamp_ms(),
    });
}

public fun purchase_pass(
    store: &mut StoreState,
    catalog: &mut StoreCatalog,
    fee_schedule: &FeeSchedule,
    fee_vault: &mut FeeVault,
    treasury_pool: &mut TreasuryLiquidityPool,
    sku_id: String,
    expected_catalog_version: u64,
    expected_price_mist: u64,
    payment: Coin<SUI>,
    recipient: address,
    recipient_account: String,
    image_url: String,
    clock: &Clock,
    ctx: &mut TxContext,
) {
    let (
        purchase_seq,
        sku_kind,
        duration_ms,
        asset_key,
        _serial,
        gross_mist,
        fee_mist,
        net_mist,
    ) = validate_and_split_payment(
        store,
        catalog,
        fee_schedule,
        fee_vault,
        treasury_pool,
        sku_id,
        expected_catalog_version,
        expected_price_mist,
        payment,
        ctx,
    );
    assert!(sku_kind == anvil_catalog::kind_pass(), EWrongSkuKind);

    let pass_id = anvil_pass::mint_soulbound_pass(
        sku_id,
        recipient,
        duration_ms,
        asset_key,
        image_url,
        clock,
        ctx,
    );

    event::emit(PurchaseEvent {
        purchase_seq,
        catalog_version: expected_catalog_version,
        buyer: ctx.sender(),
        recipient,
        recipient_account,
        sku_id,
        sku_kind,
        gross_mist,
        fee_mist,
        net_mist,
        fee_schedule_version: anvil_fees::version(fee_schedule),
        artifact_id: option::some(pass_id),
        timestamp_ms: clock.timestamp_ms(),
    });
}

public fun purchase_collectible(
    store: &mut StoreState,
    catalog: &mut StoreCatalog,
    fee_schedule: &FeeSchedule,
    fee_vault: &mut FeeVault,
    treasury_pool: &mut TreasuryLiquidityPool,
    sku_id: String,
    expected_catalog_version: u64,
    expected_price_mist: u64,
    payment: Coin<SUI>,
    recipient: address,
    recipient_account: String,
    name: String,
    series: String,
    image_url: String,
    clock: &Clock,
    ctx: &mut TxContext,
) {
    let (
        purchase_seq,
        sku_kind,
        _duration_ms,
        asset_key,
        serial,
        gross_mist,
        fee_mist,
        net_mist,
    ) = validate_and_split_payment(
        store,
        catalog,
        fee_schedule,
        fee_vault,
        treasury_pool,
        sku_id,
        expected_catalog_version,
        expected_price_mist,
        payment,
        ctx,
    );
    assert!(sku_kind == anvil_catalog::kind_collectible(), EWrongSkuKind);

    let timestamp_ms = clock.timestamp_ms();
    let item = anvil_collectible::mint(
        sku_id,
        asset_key,
        name,
        series,
        serial,
        ctx.sender(),
        gross_mist,
        image_url,
        timestamp_ms,
        ctx,
    );
    let item_id = object::id(&item);
    transfer::public_transfer(item, recipient);

    event::emit(PurchaseEvent {
        purchase_seq,
        catalog_version: expected_catalog_version,
        buyer: ctx.sender(),
        recipient,
        recipient_account,
        sku_id,
        sku_kind,
        gross_mist,
        fee_mist,
        net_mist,
        fee_schedule_version: anvil_fees::version(fee_schedule),
        artifact_id: option::some(item_id),
        timestamp_ms,
    });
}

public fun purchase_bundle(
    store: &mut StoreState,
    catalog: &mut StoreCatalog,
    fee_schedule: &FeeSchedule,
    fee_vault: &mut FeeVault,
    treasury_pool: &mut TreasuryLiquidityPool,
    sku_id: String,
    expected_catalog_version: u64,
    expected_price_mist: u64,
    payment: Coin<SUI>,
    recipient: address,
    recipient_account: String,
    image_url: String,
    clock: &Clock,
    ctx: &mut TxContext,
) {
    let (
        purchase_seq,
        sku_kind,
        duration_ms,
        asset_key,
        serial,
        gross_mist,
        fee_mist,
        net_mist,
    ) = validate_and_split_payment(
        store,
        catalog,
        fee_schedule,
        fee_vault,
        treasury_pool,
        sku_id,
        expected_catalog_version,
        expected_price_mist,
        payment,
        ctx,
    );
    assert!(sku_kind == anvil_catalog::kind_bundle(), EWrongSkuKind);

    let timestamp_ms = clock.timestamp_ms();
    let pass_duration = if (duration_ms > 0) { duration_ms } else { ROYAL_PASS_DURATION_MS };
    let pass_id = anvil_pass::mint_soulbound_pass(
        sku_id,
        recipient,
        pass_duration,
        asset_key,
        image_url,
        clock,
        ctx,
    );

    // Each Founder bundle includes 4 perpetual cosmetic NFTs sharing the bundle cost basis equally
    let per_cosmetic_basis = gross_mist / 4;
    let keys = vector[
        b"golden_bear_town_hall".to_string(),
        b"golden_watchtower".to_string(),
        b"golden_sovereign_outfit".to_string(),
        b"vip_gold_nameplate".to_string(),
    ];
    let names = vector[
        b"Golden Bear Town Hall".to_string(),
        b"Golden Watchtower".to_string(),
        b"Golden Sovereign Yeti Outfit".to_string(),
        b"VIP Gold Nameplate".to_string(),
    ];

    let mut i = 0;
    while (i < 4) {
        let c_key = *keys.borrow(i);
        let c_name = *names.borrow(i);
        let item = anvil_collectible::mint(
            sku_id,
            c_key,
            c_name,
            b"Founders".to_string(),
            serial,
            ctx.sender(),
            per_cosmetic_basis,
            image_url,
            timestamp_ms,
            ctx,
        );
        let item_id = object::id(&item);
        transfer::public_transfer(item, recipient);
        event::emit(BundleCollectibleMintedEvent {
            purchase_seq,
            sku_id,
            asset_key: c_key,
            collectible_id: item_id,
            recipient,
            original_price_mist: per_cosmetic_basis,
        });
        i = i + 1;
    };
    let _ = keys;
    let _ = names;

    event::emit(PurchaseEvent {
        purchase_seq,
        catalog_version: expected_catalog_version,
        buyer: ctx.sender(),
        recipient,
        recipient_account,
        sku_id,
        sku_kind,
        gross_mist,
        fee_mist,
        net_mist,
        fee_schedule_version: anvil_fees::version(fee_schedule),
        artifact_id: option::some(pass_id),
        timestamp_ms,
    });
}

public fun is_paused(store: &StoreState): bool { store.paused }
public fun purchase_seq(store: &StoreState): u64 { store.purchase_seq }
