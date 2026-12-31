#[test_only]
module anvil::anvil_commodity_tests;

use anvil::anvil_commodity::{
    Self,
    BridgeCap,
    CommodityBridgeState,
    FIREWOOD,
    IRON_ORE,
    LAKE_TROUT,
    STONE,
    WHEAT,
};
use anvil::anvil_fees::{Self, FeeSchedule, FeeVault};
use sui::coin::{Self, Coin};
use sui::coin_registry::{Self, CoinRegistry};
use sui::sui::SUI;
use sui::test_scenario::{Self as ts, Scenario};

const SYSTEM: address = @0x0;
const ADMIN: address = @0xAD;
const PLAYER: address = @0xB1;

fun setup_commodities(scenario: &mut Scenario) {
    ts::next_tx(scenario, SYSTEM);
    {
        let registry = coin_registry::create_coin_data_registry_for_testing(ts::ctx(scenario));
        coin_registry::share_for_testing(registry);
    };

    ts::next_tx(scenario, ADMIN);
    {
        let ctx = ts::ctx(scenario);
        anvil_fees::init_for_testing(ctx);
        anvil_commodity::init_for_testing(ctx);
    };

    ts::next_tx(scenario, ADMIN);
    {
        let cap = ts::take_from_sender<BridgeCap>(scenario);
        let mut registry = ts::take_shared<CoinRegistry>(scenario);
        let m1 = anvil_commodity::init_lake_trout(
            &cap,
            &mut registry,
            b"https://example.com/trout.svg".to_string(),
            1_000,
            10_000_000, // 0.01 SUI ref value per unit
            ts::ctx(scenario),
        );
        let m2 = anvil_commodity::init_firewood(
            &cap,
            &mut registry,
            b"https://example.com/wood.svg".to_string(),
            1_000,
            5_000_000,
            ts::ctx(scenario),
        );
        let m3 = anvil_commodity::init_stone(
            &cap,
            &mut registry,
            b"https://example.com/stone.svg".to_string(),
            1_000,
            5_000_000,
            ts::ctx(scenario),
        );
        let m4 = anvil_commodity::init_iron_ore(
            &cap,
            &mut registry,
            b"https://example.com/iron.svg".to_string(),
            1_000,
            20_000_000,
            ts::ctx(scenario),
        );
        let m5 = anvil_commodity::init_wheat(
            &cap,
            &mut registry,
            b"https://example.com/wheat.svg".to_string(),
            1_000,
            5_000_000,
            ts::ctx(scenario),
        );
        transfer::public_transfer(m1, ADMIN);
        transfer::public_transfer(m2, ADMIN);
        transfer::public_transfer(m3, ADMIN);
        transfer::public_transfer(m4, ADMIN);
        transfer::public_transfer(m5, ADMIN);
        ts::return_shared(registry);
        ts::return_to_sender(scenario, cap);
    };
}

#[test]
fun test_commodity_deposit_and_withdraw_conservation_and_fees() {
    let mut scenario = ts::begin(SYSTEM);
    setup_commodities(&mut scenario);

    // Deposit 100 LAKE_TROUT: notional = 100 * 10_000_000 = 1_000_000_000 (1 SUI).
    // Deposit fee = 25 bps (0.25%) = 2_500_000 MIST.
    ts::next_tx(&mut scenario, ADMIN);
    {
        let cap = ts::take_from_sender<BridgeCap>(&scenario);
        let mut bridge = ts::take_shared<CommodityBridgeState<LAKE_TROUT>>(&scenario);
        let fee_schedule = ts::take_shared<FeeSchedule>(&scenario);
        let mut fee_vault = ts::take_shared<FeeVault>(&scenario);

        let fee_pay = coin::mint_for_testing<SUI>(5_000_000, ts::ctx(&mut scenario));
        anvil_commodity::deposit_mint(
            &cap,
            &mut bridge,
            &fee_schedule,
            &mut fee_vault,
            fee_pay,
            100,
            PLAYER,
            ts::ctx(&mut scenario),
        );

        assert!(anvil_commodity::total_backed_supply(&bridge) == 100);
        assert!(anvil_commodity::epoch_minted(&bridge) == 100);
        assert!(anvil_fees::vault_balance_mist(&fee_vault) == 2_500_000);

        ts::return_shared(bridge);
        ts::return_shared(fee_schedule);
        ts::return_shared(fee_vault);
        ts::return_to_sender(&scenario, cap);
    };

    // Player withdraws/burns 40 LAKE_TROUT: notional = 40 * 10_000_000 = 400_000_000.
    // Withdraw fee = 50 bps (0.50%) = 2_000_000 MIST.
    ts::next_tx(&mut scenario, PLAYER);
    {
        let mut bridge = ts::take_shared<CommodityBridgeState<LAKE_TROUT>>(&scenario);
        let fee_schedule = ts::take_shared<FeeSchedule>(&scenario);
        let mut fee_vault = ts::take_shared<FeeVault>(&scenario);
        let mut tokens = ts::take_from_sender<Coin<LAKE_TROUT>>(&scenario);
        assert!(coin::value(&tokens) == 100);
        let burn_tokens = coin::split(&mut tokens, 40, ts::ctx(&mut scenario));
        let fee_pay = coin::mint_for_testing<SUI>(2_000_000, ts::ctx(&mut scenario));

        anvil_commodity::withdraw_burn(
            &mut bridge,
            &fee_schedule,
            &mut fee_vault,
            fee_pay,
            burn_tokens,
            b"acct_player".to_string(),
            ts::ctx(&mut scenario),
        );

        assert!(anvil_commodity::total_backed_supply(&bridge) == 60);
        assert!(coin::value(&tokens) == 60);
        assert!(anvil_fees::vault_balance_mist(&fee_vault) == 4_500_000);

        transfer::public_transfer(tokens, PLAYER);
        ts::return_shared(bridge);
        ts::return_shared(fee_schedule);
        ts::return_shared(fee_vault);
    };

    // Sanity check other 4 commodity bridge states exist and start at 0 supply
    ts::next_tx(&mut scenario, ADMIN);
    {
        let b2 = ts::take_shared<CommodityBridgeState<FIREWOOD>>(&scenario);
        let b3 = ts::take_shared<CommodityBridgeState<STONE>>(&scenario);
        let b4 = ts::take_shared<CommodityBridgeState<IRON_ORE>>(&scenario);
        let b5 = ts::take_shared<CommodityBridgeState<WHEAT>>(&scenario);
        assert!(anvil_commodity::total_backed_supply(&b2) == 0);
        assert!(anvil_commodity::total_backed_supply(&b3) == 0);
        assert!(anvil_commodity::total_backed_supply(&b4) == 0);
        assert!(anvil_commodity::total_backed_supply(&b5) == 0);
        ts::return_shared(b2);
        ts::return_shared(b3);
        ts::return_shared(b4);
        ts::return_shared(b5);
    };

    ts::end(scenario);
}

#[test]
#[expected_failure(abort_code = anvil::anvil_commodity::EEpochMintCapExceeded)]
fun test_commodity_rejects_over_epoch_cap_mint() {
    let mut scenario = ts::begin(SYSTEM);
    setup_commodities(&mut scenario);

    ts::next_tx(&mut scenario, ADMIN);
    {
        let cap = ts::take_from_sender<BridgeCap>(&scenario);
        let mut bridge = ts::take_shared<CommodityBridgeState<STONE>>(&scenario);
        let fee_schedule = ts::take_shared<FeeSchedule>(&scenario);
        let mut fee_vault = ts::take_shared<FeeVault>(&scenario);
        let fee_pay = coin::mint_for_testing<SUI>(100_000_000, ts::ctx(&mut scenario));

        anvil_commodity::deposit_mint(
            &cap,
            &mut bridge,
            &fee_schedule,
            &mut fee_vault,
            fee_pay,
            1_001, // exceeds 1_000 cap
            PLAYER,
            ts::ctx(&mut scenario),
        );

        ts::return_shared(bridge);
        ts::return_shared(fee_schedule);
        ts::return_shared(fee_vault);
        ts::return_to_sender(&scenario, cap);
    };
    ts::end(scenario);
}

#[test]
#[expected_failure(abort_code = anvil::anvil_commodity::EBridgePaused)]
fun test_commodity_rejects_deposit_when_paused() {
    let mut scenario = ts::begin(SYSTEM);
    setup_commodities(&mut scenario);

    ts::next_tx(&mut scenario, ADMIN);
    {
        let cap = ts::take_from_sender<BridgeCap>(&scenario);
        let mut bridge = ts::take_shared<CommodityBridgeState<WHEAT>>(&scenario);
        let fee_schedule = ts::take_shared<FeeSchedule>(&scenario);
        let mut fee_vault = ts::take_shared<FeeVault>(&scenario);
        anvil_commodity::set_bridge_paused(&cap, &mut bridge, true);

        let fee_pay = coin::mint_for_testing<SUI>(1_000_000, ts::ctx(&mut scenario));
        anvil_commodity::deposit_mint(
            &cap,
            &mut bridge,
            &fee_schedule,
            &mut fee_vault,
            fee_pay,
            10,
            PLAYER,
            ts::ctx(&mut scenario),
        );

        ts::return_shared(bridge);
        ts::return_shared(fee_schedule);
        ts::return_shared(fee_vault);
        ts::return_to_sender(&scenario, cap);
    };
    ts::end(scenario);
}
