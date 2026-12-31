module anvil::anvil_pass;

use std::string::String;
use sui::clock::Clock;
use sui::display_registry::{Self, DisplayRegistry, DisplayCap};
use sui::package::{Self, Publisher};

const PASS_STATUS_ACTIVE: u8 = 1;

public struct ANVIL_PASS has drop {}

/// Soulbound pass receipt (key-only: no `store` ability, cannot be transferred or placed in Kiosk).
public struct AnvilPass has key {
    id: UID,
    sku_id: String,
    owner: address,
    starts_at_ms: u64,
    expires_at_ms: u64,
    status: u8,
    asset_key: String,
    image_url: String,
}

fun init(otw: ANVIL_PASS, ctx: &mut TxContext) {
    package::claim_and_keep(otw, ctx);
}

#[test_only]
public fun init_for_testing(ctx: &mut TxContext) {
    init(ANVIL_PASS {}, ctx);
}

public fun setup_display(
    registry: &mut DisplayRegistry,
    publisher: &mut Publisher,
    project_url: String,
    ctx: &mut TxContext,
): DisplayCap<AnvilPass> {
    let (mut display, cap) = display_registry::new_with_publisher<AnvilPass>(
        registry,
        publisher,
        ctx,
    );
    display_registry::set(&mut display, &cap, b"name".to_string(), b"Anvil Pass ({sku_id})".to_string());
    display_registry::set(
        &mut display,
        &cap,
        b"description".to_string(),
        b"Soulbound Frostpeak Valley pass receipt".to_string(),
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

public(package) fun mint_soulbound_pass(
    sku_id: String,
    recipient: address,
    duration_ms: u64,
    asset_key: String,
    image_url: String,
    clock: &Clock,
    ctx: &mut TxContext,
): ID {
    let starts_at_ms = clock.timestamp_ms();
    let expires_at_ms = starts_at_ms + duration_ms;
    let pass = AnvilPass {
        id: object::new(ctx),
        sku_id,
        owner: recipient,
        starts_at_ms,
        expires_at_ms,
        status: PASS_STATUS_ACTIVE,
        asset_key,
        image_url,
    };
    let pass_id = object::id(&pass);
    transfer::transfer(pass, recipient);
    pass_id
}

public fun sku_id(pass: &AnvilPass): String { pass.sku_id }
public fun owner(pass: &AnvilPass): address { pass.owner }
public fun starts_at_ms(pass: &AnvilPass): u64 { pass.starts_at_ms }
public fun expires_at_ms(pass: &AnvilPass): u64 { pass.expires_at_ms }
public fun status(pass: &AnvilPass): u8 { pass.status }
public fun asset_key(pass: &AnvilPass): String { pass.asset_key }
public fun image_url(pass: &AnvilPass): String { pass.image_url }
