module anvil::anvil_catalog;

use std::string::String;
use sui::event;
use sui::table::{Self, Table};

const SKU_KIND_CONSUMABLE: u8 = 0;
const SKU_KIND_TIMED_ENTITLEMENT: u8 = 1;
const SKU_KIND_PASS: u8 = 2;
const SKU_KIND_COLLECTIBLE: u8 = 3;
const SKU_KIND_BUNDLE: u8 = 4;

const EInvalidSkuKind: u64 = 300;
const EInvalidSkuPrice: u64 = 301;
const ESkuNotFound: u64 = 302;

public fun kind_consumable(): u8 { SKU_KIND_CONSUMABLE }
public fun kind_timed_entitlement(): u8 { SKU_KIND_TIMED_ENTITLEMENT }
public fun kind_pass(): u8 { SKU_KIND_PASS }
public fun kind_collectible(): u8 { SKU_KIND_COLLECTIBLE }
public fun kind_bundle(): u8 { SKU_KIND_BUNDLE }

public struct CatalogAdminCap has key, store {
    id: UID,
}

public struct SkuConfig has copy, drop, store {
    sku_id: String,
    price_mist: u64,
    kind: u8,
    active: bool,
    buyback_eligible: bool,
    duration_ms: u64,
    asset_key: String,
    edition_cap: u64,
    minted_count: u64,
}

public struct StoreCatalog has key {
    id: UID,
    version: u64,
    skus: Table<String, SkuConfig>,
}

public struct SkuUpsertedEvent has copy, drop {
    catalog_version: u64,
    sku_id: String,
    price_mist: u64,
    kind: u8,
    active: bool,
    buyback_eligible: bool,
    edition_cap: u64,
}

fun init(ctx: &mut TxContext) {
    let cap = CatalogAdminCap { id: object::new(ctx) };
    let catalog = StoreCatalog {
        id: object::new(ctx),
        version: 1,
        skus: table::new<String, SkuConfig>(ctx),
    };
    transfer::transfer(cap, ctx.sender());
    transfer::share_object(catalog);
}

#[test_only]
public fun init_for_testing(ctx: &mut TxContext) {
    init(ctx);
}

public fun upsert_sku(
    _cap: &CatalogAdminCap,
    catalog: &mut StoreCatalog,
    sku_id: String,
    price_mist: u64,
    kind: u8,
    active: bool,
    buyback_eligible: bool,
    duration_ms: u64,
    asset_key: String,
    edition_cap: u64,
) {
    assert!(kind <= SKU_KIND_BUNDLE, EInvalidSkuKind);
    assert!(price_mist > 0, EInvalidSkuPrice);

    let minted_count = if (catalog.skus.contains(sku_id)) {
        let prev = catalog.skus.remove(sku_id);
        prev.minted_count
    } else {
        0
    };

    let cfg = SkuConfig {
        sku_id,
        price_mist,
        kind,
        active,
        buyback_eligible,
        duration_ms,
        asset_key,
        edition_cap,
        minted_count,
    };

    catalog.skus.add(sku_id, cfg);
    catalog.version = catalog.version + 1;

    event::emit(SkuUpsertedEvent {
        catalog_version: catalog.version,
        sku_id,
        price_mist,
        kind,
        active,
        buyback_eligible,
        edition_cap,
    });
}

public fun set_sku_active(
    _cap: &CatalogAdminCap,
    catalog: &mut StoreCatalog,
    sku_id: String,
    active: bool,
) {
    assert!(catalog.skus.contains(sku_id), ESkuNotFound);
    let sku = catalog.skus.borrow_mut(sku_id);
    sku.active = active;
    catalog.version = catalog.version + 1;
    event::emit(SkuUpsertedEvent {
        catalog_version: catalog.version,
        sku_id: sku.sku_id,
        price_mist: sku.price_mist,
        kind: sku.kind,
        active: sku.active,
        buyback_eligible: sku.buyback_eligible,
        edition_cap: sku.edition_cap,
    });
}

public(package) fun borrow_sku_mut(catalog: &mut StoreCatalog, sku_id: String): &mut SkuConfig {
    assert!(catalog.skus.contains(sku_id), ESkuNotFound);
    catalog.skus.borrow_mut(sku_id)
}

public(package) fun increment_minted_count(sku: &mut SkuConfig): u64 {
    sku.minted_count = sku.minted_count + 1;
    sku.minted_count
}

public fun get_sku(catalog: &StoreCatalog, sku_id: String): &SkuConfig {
    assert!(catalog.skus.contains(sku_id), ESkuNotFound);
    catalog.skus.borrow(sku_id)
}

public fun has_sku(catalog: &StoreCatalog, sku_id: String): bool {
    catalog.skus.contains(sku_id)
}

public fun version(catalog: &StoreCatalog): u64 { catalog.version }
public fun sku_price_mist(sku: &SkuConfig): u64 { sku.price_mist }
public fun sku_kind(sku: &SkuConfig): u8 { sku.kind }
public fun sku_active(sku: &SkuConfig): bool { sku.active }
public fun sku_buyback_eligible(sku: &SkuConfig): bool { sku.buyback_eligible }
public fun sku_duration_ms(sku: &SkuConfig): u64 { sku.duration_ms }
public fun sku_asset_key(sku: &SkuConfig): String { sku.asset_key }
public fun sku_edition_cap(sku: &SkuConfig): u64 { sku.edition_cap }
public fun sku_minted_count(sku: &SkuConfig): u64 { sku.minted_count }
