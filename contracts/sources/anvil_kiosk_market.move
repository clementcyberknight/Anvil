module anvil::anvil_kiosk_market;

use anvil::anvil_collectible::AnvilCollectible;
use anvil::anvil_fees::{Self, FeeSchedule, FeeVault};
use anvil::anvil_kiosk_policy;
use sui::coin::{Self, Coin};
use sui::event;
use sui::kiosk::{Self, Kiosk};
use sui::sui::SUI;
use sui::transfer_policy::{Self, TransferPolicy};

public struct KioskMarketSaleEvent has copy, drop {
    kiosk_id: ID,
    item_id: ID,
    buyer: address,
    listed_price_mist: u64,
    fee_mist: u64,
    schedule_version: u64,
}

#[allow(lint(self_transfer))]
public fun purchase_collectible(
    kiosk: &mut Kiosk,
    policy: &TransferPolicy<AnvilCollectible>,
    fee_schedule: &FeeSchedule,
    fee_vault: &mut FeeVault,
    item_id: ID,
    price_payment: Coin<SUI>,
    fee_payment: Coin<SUI>,
    ctx: &mut TxContext,
) {
    let listed_price_mist = coin::value(&price_payment);
    let (item, mut request) = kiosk::purchase<AnvilCollectible>(kiosk, item_id, price_payment);
    let fee_mist = anvil_kiosk_policy::pay_royalty_and_confirm(
        policy,
        &mut request,
        fee_schedule,
        fee_vault,
        fee_payment,
        ctx,
    );
    let (_confirmed_item_id, _paid, kiosk_id) = transfer_policy::confirm_request(policy, request);
    transfer::public_transfer(item, ctx.sender());

    event::emit(KioskMarketSaleEvent {
        kiosk_id,
        item_id,
        buyer: ctx.sender(),
        listed_price_mist,
        fee_mist,
        schedule_version: anvil_fees::version(fee_schedule),
    });
}
