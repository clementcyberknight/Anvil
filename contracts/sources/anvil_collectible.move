module anvil::anvil_collectible;

use std::string::String;
use sui::display_registry::{Self, DisplayRegistry, DisplayCap};
use sui::package::{Self, Publisher};

public struct ANVIL_COLLECTIBLE has drop {}

public struct AnvilCollectible has key, store {
    id: UID,
    sku_id: String,
    asset_key: String,
    name: String,
    series: String,
    serial: u64,
    original_buyer: address,
    original_price_mist: u64,
    image_url: String,
    minted_at_ms: u64,
}

fun init(otw: ANVIL_COLLECTIBLE, ctx: &mut TxContext) {
    package::claim_and_keep(otw, ctx);
}

#[test_only]
public fun init_for_testing(ctx: &mut TxContext) {
    init(ANVIL_COLLECTIBLE {}, ctx);
}

public fun setup_display(
    registry: &mut DisplayRegistry,
    publisher: &mut Publisher,
    project_url: String,
    ctx: &mut TxContext,
): DisplayCap<AnvilCollectible> {
    let (mut display, cap) = display_registry::new_with_publisher<AnvilCollectible>(
        registry,
        publisher,
        ctx,
    );
    display_registry::set(&mut display, &cap, b"name".to_string(), b"{name}".to_string());
    display_registry::set(
        &mut display,
        &cap,
        b"description".to_string(),
        b"Anvil Collectible ({series} #{serial})".to_string(),
    );
    display_registry::set(&mut display, &cap, b"image_url".to_string(), b"{image_url}".to_string());
    display_registry::set(&mut display, &cap, b"thumbnail_url".to_string(), b"{image_url}".to_string());
    display_registry::set(&mut display, &cap, b"project_url".to_string(), project_url);
    display_registry::set(&mut display, &cap, b"creator".to_string(), b"Anvil".to_string());
    display_registry::share(display);
    cap
}

entry fun setup_display_and_keep(
    registry: &mut DisplayRegistry,
    publisher: &mut Publisher,
    project_url: String,
    ctx: &mut TxContext,
) {
    let cap = setup_display(registry, publisher, project_url, ctx);
    transfer::public_transfer(cap, ctx.sender());
}

public(package) fun mint(
    sku_id: String,
    asset_key: String,
    name: String,
    series: String,
    serial: u64,
    original_buyer: address,
    original_price_mist: u64,
    image_url: String,
    minted_at_ms: u64,
    ctx: &mut TxContext,
): AnvilCollectible {
    AnvilCollectible {
        id: object::new(ctx),
        sku_id,
        asset_key,
        name,
        series,
        serial,
        original_buyer,
        original_price_mist,
        image_url,
        minted_at_ms,
    }
}

public fun sku_id(item: &AnvilCollectible): String { item.sku_id }
public fun asset_key(item: &AnvilCollectible): String { item.asset_key }
public fun name(item: &AnvilCollectible): String { item.name }
public fun series(item: &AnvilCollectible): String { item.series }
public fun serial(item: &AnvilCollectible): u64 { item.serial }
public fun original_buyer(item: &AnvilCollectible): address { item.original_buyer }
public fun original_price_mist(item: &AnvilCollectible): u64 { item.original_price_mist }
public fun image_url(item: &AnvilCollectible): String { item.image_url }
public fun minted_at_ms(item: &AnvilCollectible): u64 { item.minted_at_ms }
