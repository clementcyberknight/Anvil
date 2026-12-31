#[test_only]
#[allow(deprecated_usage)]
module anvil::anvil_challenger_edge_tests;

use anvil::anvil_achievements::{Self, RewardPool, RewardSignerCap, RewardVoucher};
use anvil::anvil_buyback::{Self, BuybackAdminCap, BuybackConfig};
use anvil::anvil_catalog::{Self, CatalogAdminCap, StoreCatalog};
use anvil::anvil_collectible::{Self, AnvilCollectible};
use anvil::anvil_commodity::{Self, BridgeCap, CommodityBridgeState, LAKE_TROUT};
use anvil::anvil_fees::{Self, FeeAdminCap, FeeSchedule, FeeVault};
use anvil::anvil_pass;
use anvil::anvil_store::{Self, StoreState};
use anvil::anvil_treasury::{Self, InventoryVault, PauseCap, TreasuryAdminCap, TreasuryLiquidityPool};
use sui::clock;
use sui::coin;
use sui::coin_registry::{Self, CoinRegistry};
use sui::sui::SUI;
use sui::test_scenario::{Self as ts, Scenario};

const SYSTEM: address = @0x0;
const ADMIN: address = @0xAD;
const BUYER: address = @0xB1;
const OTHER: address = @0xC2;
const MAX_U64: u64 = 18_446_744_073_709_551_615;

fun setup_core(scenario: &mut Scenario) {
    ts::next_tx(scenario, ADMIN);
    {
        let ctx = ts::ctx(scenario);
        anvil_fees::init_for_testing(ctx);
        anvil_treasury::init_for_testing(ctx);
        anvil_catalog::init_for_testing(ctx);
        anvil_collectible::init_for_testing(ctx);
        anvil_pass::init_for_testing(ctx);
        anvil_achievements::init_for_testing(ctx);
        anvil_store::init_for_testing(ctx);
        anvil_buyback::init_for_testing(ctx);
    };
}

#[test]
fun test_fee_split_edge_values_1_mist_odd_mist_and_max_u64() {
    // 1 MIST @ 1500 bps -> (0, 1)
    let (f1, n1) = anvil_fees::compute_fee_split(1, 1_500);
    assert!(f1 == 0 && n1 == 1 && f1 + n1 == 1);

    // 7 MIST @ 1500 bps -> (1, 6)
    let (f7, n7) = anvil_fees::compute_fee_split(7, 1_500);
    assert!(f7 == 1 && n7 == 6 && f7 + n7 == 7);

    // Odd MIST 123_456_789 @ 1500 bps
    let (f_odd, n_odd) = anvil_fees::compute_fee_split(123_456_789, 1_500);
    assert!(f_odd == 18_518_518 && n_odd == 104_938_271 && f_odd + n_odd == 123_456_789);

    // Max u64 @ 1500 bps and @ 10000 bps (no overflow)
    let (f_max, n_max) = anvil_fees::compute_fee_split(MAX_U64, 1_500);
    assert!(f_max == 2_767_011_611_056_432_742);
    assert!(n_max == 15_679_732_462_653_118_873);
    assert!(f_max + n_max == MAX_U64);

    let (f_full, n_full) = anvil_fees::compute_fee_split(MAX_U64, 10_000);
    assert!(f_full == MAX_U64 && n_full == 0);

    // End-to-end store purchases with 1 MIST and 7 MIST
    let mut scenario = ts::begin(ADMIN);
    setup_core(&mut scenario);

    ts::next_tx(&mut scenario, ADMIN);
    {
        let cap = ts::take_from_sender<CatalogAdminCap>(&scenario);
        let mut catalog = ts::take_shared<StoreCatalog>(&scenario);
        anvil_catalog::upsert_sku(
            &cap,
            &mut catalog,
            b"dust_1_mist".to_string(),
            1,
            anvil_catalog::kind_consumable(),
            true,
            false,
            0,
            b"dust_1_mist".to_string(),
            0,
        );
        anvil_catalog::upsert_sku(
            &cap,
            &mut catalog,
            b"odd_7_mist".to_string(),
            7,
            anvil_catalog::kind_consumable(),
            true,
            false,
            0,
            b"odd_7_mist".to_string(),
            0,
        );
        ts::return_shared(catalog);
        ts::return_to_sender(&scenario, cap);
    };

    ts::next_tx(&mut scenario, BUYER);
    {
        let mut store = ts::take_shared<StoreState>(&scenario);
        let mut catalog = ts::take_shared<StoreCatalog>(&scenario);
        let fee_schedule = ts::take_shared<FeeSchedule>(&scenario);
        let mut fee_vault = ts::take_shared<FeeVault>(&scenario);
        let mut pool = ts::take_shared<TreasuryLiquidityPool>(&scenario);
        let clk = clock::create_for_testing(ts::ctx(&mut scenario));
        let ver = anvil_catalog::version(&catalog);

        anvil_store::purchase_consumable(
            &mut store,
            &mut catalog,
            &fee_schedule,
            &mut fee_vault,
            &mut pool,
            b"dust_1_mist".to_string(),
            ver,
            1,
            coin::mint_for_testing<SUI>(1, ts::ctx(&mut scenario)),
            b"acct_buyer".to_string(),
            &clk,
            ts::ctx(&mut scenario),
        );
        assert!(anvil_fees::vault_balance_mist(&fee_vault) == 0);
        assert!(anvil_treasury::pool_balance_mist(&pool) == 1);

        anvil_store::purchase_consumable(
            &mut store,
            &mut catalog,
            &fee_schedule,
            &mut fee_vault,
            &mut pool,
            b"odd_7_mist".to_string(),
            ver,
            7,
            coin::mint_for_testing<SUI>(7, ts::ctx(&mut scenario)),
            b"acct_buyer".to_string(),
            &clk,
            ts::ctx(&mut scenario),
        );
        assert!(anvil_fees::vault_balance_mist(&fee_vault) == 1);
        assert!(anvil_treasury::pool_balance_mist(&pool) == 7);

        clock::destroy_for_testing(clk);
        ts::return_shared(store);
        ts::return_shared(catalog);
        ts::return_shared(fee_schedule);
        ts::return_shared(fee_vault);
        ts::return_shared(pool);
    };

    ts::end(scenario);
}

#[test]
fun test_max_u64_buyback_math_no_overflow() {
    let mut scenario = ts::begin(ADMIN);
    setup_core(&mut scenario);

    ts::next_tx(&mut scenario, ADMIN);
    {
        let cat_cap = ts::take_from_sender<CatalogAdminCap>(&scenario);
        let mut catalog = ts::take_shared<StoreCatalog>(&scenario);
        anvil_catalog::upsert_sku(
            &cat_cap,
            &mut catalog,
            b"whale_citadel".to_string(),
            MAX_U64,
            anvil_catalog::kind_collectible(),
            true,
            true,
            0,
            b"whale_citadel".to_string(),
            0,
        );
        ts::return_shared(catalog);
        ts::return_to_sender(&scenario, cat_cap);

        let tr_cap = ts::take_from_sender<TreasuryAdminCap>(&scenario);
        let mut pool = ts::take_shared<TreasuryLiquidityPool>(&scenario);
        anvil_treasury::update_policy(&tr_cap, &mut pool, 0, MAX_U64);
        ts::return_shared(pool);
        ts::return_to_sender(&scenario, tr_cap);
    };

    // Fund pool directly with exact 20% gross payout (3_689_348_814_741_910_323 MIST)
    // and mint collectible directly via package purchase of MAX_U64? Wait: minting MAX_U64 SUI + 20% > u64 in Sui total supply isn't a constraint in test_scenario coin::mint_for_testing!
    ts::next_tx(&mut scenario, BUYER);
    {
        let mut store = ts::take_shared<StoreState>(&scenario);
        let mut catalog = ts::take_shared<StoreCatalog>(&scenario);
        let fee_schedule = ts::take_shared<FeeSchedule>(&scenario);
        let mut fee_vault = ts::take_shared<FeeVault>(&scenario);
        let mut pool = ts::take_shared<TreasuryLiquidityPool>(&scenario);
        let clk = clock::create_for_testing(ts::ctx(&mut scenario));
        let ver = anvil_catalog::version(&catalog);

        let pay = coin::mint_for_testing<SUI>(MAX_U64, ts::ctx(&mut scenario));
        anvil_store::purchase_collectible(
            &mut store,
            &mut catalog,
            &fee_schedule,
            &mut fee_vault,
            &mut pool,
            b"whale_citadel".to_string(),
            ver,
            MAX_U64,
            pay,
            BUYER,
            b"acct_buyer".to_string(),
            b"Whale Citadel".to_string(),
            b"Founders".to_string(),
            b"https://example.com/whale.webp".to_string(),
            &clk,
            ts::ctx(&mut scenario),
        );
        clock::destroy_for_testing(clk);
        ts::return_shared(store);
        ts::return_shared(catalog);
        ts::return_shared(fee_schedule);
        ts::return_shared(fee_vault);
        ts::return_shared(pool);
    };

    ts::next_tx(&mut scenario, BUYER);
    {
        let mut cfg = ts::take_shared<BuybackConfig>(&scenario);
        let catalog = ts::take_shared<StoreCatalog>(&scenario);
        let fee_schedule = ts::take_shared<FeeSchedule>(&scenario);
        let mut fee_vault = ts::take_shared<FeeVault>(&scenario);
        let mut pool = ts::take_shared<TreasuryLiquidityPool>(&scenario);
        let mut inv = ts::take_shared<InventoryVault>(&scenario);
        let item = ts::take_from_sender<AnvilCollectible>(&scenario);
        let mut clk = clock::create_for_testing(ts::ctx(&mut scenario));
        clock::set_for_testing(&mut clk, 10_000);

        let vault_before = anvil_fees::vault_balance_mist(&fee_vault);
        let pool_before = anvil_treasury::pool_balance_mist(&pool);

        anvil_buyback::sell_back_collectible(
            &mut cfg,
            &catalog,
            &fee_schedule,
            &mut fee_vault,
            &mut pool,
            &mut inv,
            item,
            &clk,
            ts::ctx(&mut scenario),
        );

        let expected_gross: u64 = 3_689_348_814_741_910_323;
        let expected_fee: u64 = 368_934_881_474_191_032;
        assert!(anvil_treasury::pool_balance_mist(&pool) == pool_before - expected_gross);
        assert!(anvil_fees::vault_balance_mist(&fee_vault) == vault_before + expected_fee);

        clock::destroy_for_testing(clk);
        ts::return_shared(cfg);
        ts::return_shared(catalog);
        ts::return_shared(fee_schedule);
        ts::return_shared(fee_vault);
        ts::return_shared(pool);
        ts::return_shared(inv);
    };

    ts::next_tx(&mut scenario, BUYER);
    {
        let payout = ts::take_from_sender<coin::Coin<SUI>>(&scenario);
        assert!(coin::value(&payout) == 3_320_413_933_267_719_291);
        ts::return_to_sender(&scenario, payout);
    };

    ts::end(scenario);
}

#[test]
#[expected_failure(abort_code = anvil::anvil_store::ECatalogVersionMismatch)]
fun test_catalog_version_bumps_on_set_sku_active_and_rejects_old_version() {
    let mut scenario = ts::begin(ADMIN);
    setup_core(&mut scenario);

    let old_ver: u64;
    ts::next_tx(&mut scenario, ADMIN);
    {
        let cap = ts::take_from_sender<CatalogAdminCap>(&scenario);
        let mut catalog = ts::take_shared<StoreCatalog>(&scenario);
        anvil_catalog::upsert_sku(
            &cap,
            &mut catalog,
            b"hearth_stew_pack".to_string(),
            100_000_000,
            anvil_catalog::kind_consumable(),
            false,
            false,
            0,
            b"emergency_hearth_stew_pack".to_string(),
            0,
        );
        old_ver = anvil_catalog::version(&catalog);
        anvil_catalog::set_sku_active(&cap, &mut catalog, b"hearth_stew_pack".to_string(), true);
        assert!(anvil_catalog::version(&catalog) == old_ver + 1);
        ts::return_shared(catalog);
        ts::return_to_sender(&scenario, cap);
    };

    ts::next_tx(&mut scenario, BUYER);
    {
        let mut store = ts::take_shared<StoreState>(&scenario);
        let mut catalog = ts::take_shared<StoreCatalog>(&scenario);
        let fee_schedule = ts::take_shared<FeeSchedule>(&scenario);
        let mut fee_vault = ts::take_shared<FeeVault>(&scenario);
        let mut pool = ts::take_shared<TreasuryLiquidityPool>(&scenario);
        let clk = clock::create_for_testing(ts::ctx(&mut scenario));

        anvil_store::purchase_consumable(
            &mut store,
            &mut catalog,
            &fee_schedule,
            &mut fee_vault,
            &mut pool,
            b"hearth_stew_pack".to_string(),
            old_ver,
            100_000_000,
            coin::mint_for_testing<SUI>(100_000_000, ts::ctx(&mut scenario)),
            b"acct_buyer".to_string(),
            &clk,
            ts::ctx(&mut scenario),
        );

        clock::destroy_for_testing(clk);
        ts::return_shared(store);
        ts::return_shared(catalog);
        ts::return_shared(fee_schedule);
        ts::return_shared(fee_vault);
        ts::return_shared(pool);
    };
    ts::end(scenario);
}

#[test]
#[expected_failure(abort_code = anvil::anvil_store::ESkuInactive)]
fun test_purchase_rejects_inactive_sku() {
    let mut scenario = ts::begin(ADMIN);
    setup_core(&mut scenario);

    ts::next_tx(&mut scenario, ADMIN);
    {
        let cap = ts::take_from_sender<CatalogAdminCap>(&scenario);
        let mut catalog = ts::take_shared<StoreCatalog>(&scenario);
        anvil_catalog::upsert_sku(
            &cap,
            &mut catalog,
            b"war_marshal_crate".to_string(),
            1_000_000_000,
            anvil_catalog::kind_consumable(),
            false,
            false,
            0,
            b"war_marshal_ration_crate".to_string(),
            0,
        );
        ts::return_shared(catalog);
        ts::return_to_sender(&scenario, cap);
    };

    ts::next_tx(&mut scenario, BUYER);
    {
        let mut store = ts::take_shared<StoreState>(&scenario);
        let mut catalog = ts::take_shared<StoreCatalog>(&scenario);
        let fee_schedule = ts::take_shared<FeeSchedule>(&scenario);
        let mut fee_vault = ts::take_shared<FeeVault>(&scenario);
        let mut pool = ts::take_shared<TreasuryLiquidityPool>(&scenario);
        let clk = clock::create_for_testing(ts::ctx(&mut scenario));
        let ver = anvil_catalog::version(&catalog);

        anvil_store::purchase_consumable(
            &mut store,
            &mut catalog,
            &fee_schedule,
            &mut fee_vault,
            &mut pool,
            b"war_marshal_crate".to_string(),
            ver,
            1_000_000_000,
            coin::mint_for_testing<SUI>(1_000_000_000, ts::ctx(&mut scenario)),
            b"acct_buyer".to_string(),
            &clk,
            ts::ctx(&mut scenario),
        );

        clock::destroy_for_testing(clk);
        ts::return_shared(store);
        ts::return_shared(catalog);
        ts::return_shared(fee_schedule);
        ts::return_shared(fee_vault);
        ts::return_shared(pool);
    };
    ts::end(scenario);
}

#[test]
#[expected_failure(abort_code = anvil::anvil_store::EWrongSkuKind)]
fun test_purchase_rejects_wrong_sku_kind() {
    let mut scenario = ts::begin(ADMIN);
    setup_core(&mut scenario);

    ts::next_tx(&mut scenario, ADMIN);
    {
        let cap = ts::take_from_sender<CatalogAdminCap>(&scenario);
        let mut catalog = ts::take_shared<StoreCatalog>(&scenario);
        anvil_catalog::upsert_sku(
            &cap,
            &mut catalog,
            b"royal_yeti_pass_30d".to_string(),
            3_000_000_000,
            anvil_catalog::kind_pass(),
            true,
            false,
            2_592_000_000,
            b"royal_yeti_pass_30d_store".to_string(),
            0,
        );
        ts::return_shared(catalog);
        ts::return_to_sender(&scenario, cap);
    };

    ts::next_tx(&mut scenario, BUYER);
    {
        let mut store = ts::take_shared<StoreState>(&scenario);
        let mut catalog = ts::take_shared<StoreCatalog>(&scenario);
        let fee_schedule = ts::take_shared<FeeSchedule>(&scenario);
        let mut fee_vault = ts::take_shared<FeeVault>(&scenario);
        let mut pool = ts::take_shared<TreasuryLiquidityPool>(&scenario);
        let clk = clock::create_for_testing(ts::ctx(&mut scenario));
        let ver = anvil_catalog::version(&catalog);

        anvil_store::purchase_consumable(
            &mut store,
            &mut catalog,
            &fee_schedule,
            &mut fee_vault,
            &mut pool,
            b"royal_yeti_pass_30d".to_string(),
            ver,
            3_000_000_000,
            coin::mint_for_testing<SUI>(3_000_000_000, ts::ctx(&mut scenario)),
            b"acct_buyer".to_string(),
            &clk,
            ts::ctx(&mut scenario),
        );

        clock::destroy_for_testing(clk);
        ts::return_shared(store);
        ts::return_shared(catalog);
        ts::return_shared(fee_schedule);
        ts::return_shared(fee_vault);
        ts::return_shared(pool);
    };
    ts::end(scenario);
}

#[test]
#[expected_failure(abort_code = anvil::anvil_buyback::EBuybackPaused)]
fun test_buyback_aborts_when_buyback_paused() {
    let mut scenario = ts::begin(ADMIN);
    setup_core(&mut scenario);

    ts::next_tx(&mut scenario, ADMIN);
    {
        let cat_cap = ts::take_from_sender<CatalogAdminCap>(&scenario);
        let mut catalog = ts::take_shared<StoreCatalog>(&scenario);
        anvil_catalog::upsert_sku(
            &cat_cap,
            &mut catalog,
            b"gw".to_string(),
            1_000_000_000,
            anvil_catalog::kind_collectible(),
            true,
            true,
            0,
            b"gw".to_string(),
            0,
        );
        ts::return_shared(catalog);
        ts::return_to_sender(&scenario, cat_cap);

        let bb_cap = ts::take_from_sender<BuybackAdminCap>(&scenario);
        let mut cfg = ts::take_shared<BuybackConfig>(&scenario);
        anvil_buyback::update_buyback_config(&bb_cap, &mut cfg, 2_000, 2_592_000_000, true);
        ts::return_shared(cfg);
        ts::return_to_sender(&scenario, bb_cap);
    };

    ts::next_tx(&mut scenario, BUYER);
    {
        let mut store = ts::take_shared<StoreState>(&scenario);
        let mut catalog = ts::take_shared<StoreCatalog>(&scenario);
        let fee_schedule = ts::take_shared<FeeSchedule>(&scenario);
        let mut fee_vault = ts::take_shared<FeeVault>(&scenario);
        let mut pool = ts::take_shared<TreasuryLiquidityPool>(&scenario);
        let clk = clock::create_for_testing(ts::ctx(&mut scenario));
        let ver = anvil_catalog::version(&catalog);
        anvil_store::purchase_collectible(
            &mut store,
            &mut catalog,
            &fee_schedule,
            &mut fee_vault,
            &mut pool,
            b"gw".to_string(),
            ver,
            1_000_000_000,
            coin::mint_for_testing<SUI>(1_000_000_000, ts::ctx(&mut scenario)),
            BUYER,
            b"acct_buyer".to_string(),
            b"GW".to_string(),
            b"Founders".to_string(),
            b"https://example.com/gw.png".to_string(),
            &clk,
            ts::ctx(&mut scenario),
        );
        clock::destroy_for_testing(clk);
        ts::return_shared(store);
        ts::return_shared(catalog);
        ts::return_shared(fee_schedule);
        ts::return_shared(fee_vault);
        ts::return_shared(pool);
    };

    ts::next_tx(&mut scenario, BUYER);
    {
        let mut cfg = ts::take_shared<BuybackConfig>(&scenario);
        let catalog = ts::take_shared<StoreCatalog>(&scenario);
        let fee_schedule = ts::take_shared<FeeSchedule>(&scenario);
        let mut fee_vault = ts::take_shared<FeeVault>(&scenario);
        let mut pool = ts::take_shared<TreasuryLiquidityPool>(&scenario);
        let mut inv = ts::take_shared<InventoryVault>(&scenario);
        let item = ts::take_from_sender<AnvilCollectible>(&scenario);
        let clk = clock::create_for_testing(ts::ctx(&mut scenario));
        anvil_buyback::sell_back_collectible(
            &mut cfg,
            &catalog,
            &fee_schedule,
            &mut fee_vault,
            &mut pool,
            &mut inv,
            item,
            &clk,
            ts::ctx(&mut scenario),
        );
        clock::destroy_for_testing(clk);
        ts::return_shared(cfg);
        ts::return_shared(catalog);
        ts::return_shared(fee_schedule);
        ts::return_shared(fee_vault);
        ts::return_shared(pool);
        ts::return_shared(inv);
    };
    ts::end(scenario);
}

#[test]
#[expected_failure(abort_code = anvil::anvil_treasury::ETreasuryPaused)]
fun test_buyback_aborts_when_treasury_paused() {
    let mut scenario = ts::begin(ADMIN);
    setup_core(&mut scenario);

    ts::next_tx(&mut scenario, ADMIN);
    {
        let cat_cap = ts::take_from_sender<CatalogAdminCap>(&scenario);
        let mut catalog = ts::take_shared<StoreCatalog>(&scenario);
        anvil_catalog::upsert_sku(
            &cat_cap,
            &mut catalog,
            b"gw".to_string(),
            1_000_000_000,
            anvil_catalog::kind_collectible(),
            true,
            true,
            0,
            b"gw".to_string(),
            0,
        );
        ts::return_shared(catalog);
        ts::return_to_sender(&scenario, cat_cap);

        let p_cap = ts::take_from_sender<PauseCap>(&scenario);
        let mut pool = ts::take_shared<TreasuryLiquidityPool>(&scenario);
        anvil_treasury::set_paused(&p_cap, &mut pool, true);
        ts::return_shared(pool);
        ts::return_to_sender(&scenario, p_cap);
    };

    ts::next_tx(&mut scenario, BUYER);
    {
        let mut store = ts::take_shared<StoreState>(&scenario);
        let mut catalog = ts::take_shared<StoreCatalog>(&scenario);
        let fee_schedule = ts::take_shared<FeeSchedule>(&scenario);
        let mut fee_vault = ts::take_shared<FeeVault>(&scenario);
        let mut pool = ts::take_shared<TreasuryLiquidityPool>(&scenario);
        let clk = clock::create_for_testing(ts::ctx(&mut scenario));
        let ver = anvil_catalog::version(&catalog);
        anvil_store::purchase_collectible(
            &mut store,
            &mut catalog,
            &fee_schedule,
            &mut fee_vault,
            &mut pool,
            b"gw".to_string(),
            ver,
            1_000_000_000,
            coin::mint_for_testing<SUI>(1_000_000_000, ts::ctx(&mut scenario)),
            BUYER,
            b"acct_buyer".to_string(),
            b"GW".to_string(),
            b"Founders".to_string(),
            b"https://example.com/gw.png".to_string(),
            &clk,
            ts::ctx(&mut scenario),
        );
        clock::destroy_for_testing(clk);
        ts::return_shared(store);
        ts::return_shared(catalog);
        ts::return_shared(fee_schedule);
        ts::return_shared(fee_vault);
        ts::return_shared(pool);
    };

    ts::next_tx(&mut scenario, BUYER);
    {
        let mut cfg = ts::take_shared<BuybackConfig>(&scenario);
        let catalog = ts::take_shared<StoreCatalog>(&scenario);
        let fee_schedule = ts::take_shared<FeeSchedule>(&scenario);
        let mut fee_vault = ts::take_shared<FeeVault>(&scenario);
        let mut pool = ts::take_shared<TreasuryLiquidityPool>(&scenario);
        let mut inv = ts::take_shared<InventoryVault>(&scenario);
        let item = ts::take_from_sender<AnvilCollectible>(&scenario);
        let clk = clock::create_for_testing(ts::ctx(&mut scenario));
        anvil_buyback::sell_back_collectible(
            &mut cfg,
            &catalog,
            &fee_schedule,
            &mut fee_vault,
            &mut pool,
            &mut inv,
            item,
            &clk,
            ts::ctx(&mut scenario),
        );
        clock::destroy_for_testing(clk);
        ts::return_shared(cfg);
        ts::return_shared(catalog);
        ts::return_shared(fee_schedule);
        ts::return_shared(fee_vault);
        ts::return_shared(pool);
        ts::return_shared(inv);
    };
    ts::end(scenario);
}

#[test]
#[expected_failure(abort_code = anvil::anvil_achievements::ERewardPoolPaused)]
fun test_achievement_rejects_redeem_when_paused() {
    let mut scenario = ts::begin(ADMIN);
    setup_core(&mut scenario);

    ts::next_tx(&mut scenario, ADMIN);
    {
        let fee_cap = ts::take_from_sender<FeeAdminCap>(&scenario);
        let signer_cap = ts::take_from_sender<RewardSignerCap>(&scenario);
        let mut rpool = ts::take_shared<RewardPool>(&scenario);
        let clk = clock::create_for_testing(ts::ctx(&mut scenario));
        anvil_achievements::fund_reward_pool(
            &mut rpool,
            coin::mint_for_testing<SUI>(1_000_000_000, ts::ctx(&mut scenario)),
        );
        anvil_achievements::mint_badge_and_voucher(
            &signer_cap,
            &mut rpool,
            b"claim_p".to_string(),
            b"first_town".to_string(),
            b"milestone".to_string(),
            BUYER,
            100_000_000,
            b"https://example.com/b.png".to_string(),
            &clk,
            ts::ctx(&mut scenario),
        );
        anvil_achievements::update_reward_policy(&fee_cap, &mut rpool, 10_000_000_000, true);
        clock::destroy_for_testing(clk);
        ts::return_shared(rpool);
        ts::return_to_sender(&scenario, fee_cap);
        ts::return_to_sender(&scenario, signer_cap);
    };

    ts::next_tx(&mut scenario, BUYER);
    {
        let mut rpool = ts::take_shared<RewardPool>(&scenario);
        let mut voucher = ts::take_from_sender<RewardVoucher>(&scenario);
        anvil_achievements::redeem_voucher_for_sui(&mut rpool, &mut voucher, ts::ctx(&mut scenario));
        ts::return_to_sender(&scenario, voucher);
        ts::return_shared(rpool);
    };
    ts::end(scenario);
}

#[test]
#[expected_failure(abort_code = anvil::anvil_achievements::ENotVoucherOwner)]
fun test_voucher_rejects_unauthorized_redeemer() {
    let mut scenario = ts::begin(ADMIN);
    setup_core(&mut scenario);

    ts::next_tx(&mut scenario, ADMIN);
    {
        let signer_cap = ts::take_from_sender<RewardSignerCap>(&scenario);
        let mut rpool = ts::take_shared<RewardPool>(&scenario);
        let clk = clock::create_for_testing(ts::ctx(&mut scenario));
        anvil_achievements::fund_reward_pool(
            &mut rpool,
            coin::mint_for_testing<SUI>(1_000_000_000, ts::ctx(&mut scenario)),
        );
        anvil_achievements::mint_badge_and_voucher(
            &signer_cap,
            &mut rpool,
            b"claim_own".to_string(),
            b"first_town".to_string(),
            b"milestone".to_string(),
            BUYER,
            100_000_000,
            b"https://example.com/b.png".to_string(),
            &clk,
            ts::ctx(&mut scenario),
        );
        clock::destroy_for_testing(clk);
        ts::return_shared(rpool);
        ts::return_to_sender(&scenario, signer_cap);
    };

    // Pass voucher object by ref under OTHER sender -> ENotVoucherOwner
    ts::next_tx(&mut scenario, OTHER);
    {
        let mut rpool = ts::take_shared<RewardPool>(&scenario);
        let mut voucher = ts::take_from_address<RewardVoucher>(&scenario, BUYER);
        anvil_achievements::redeem_voucher_for_sui(&mut rpool, &mut voucher, ts::ctx(&mut scenario));
        ts::return_to_address(BUYER, voucher);
        ts::return_shared(rpool);
    };
    ts::end(scenario);
}

#[test]
fun test_commodity_1_unit_min_1_mist_fee() {
    let mut scenario = ts::begin(SYSTEM);
    ts::next_tx(&mut scenario, SYSTEM);
    {
        let registry = coin_registry::create_coin_data_registry_for_testing(ts::ctx(&mut scenario));
        coin_registry::share_for_testing(registry);
    };

    ts::next_tx(&mut scenario, ADMIN);
    {
        let ctx = ts::ctx(&mut scenario);
        anvil_fees::init_for_testing(ctx);
        anvil_commodity::init_for_testing(ctx);
    };

    ts::next_tx(&mut scenario, ADMIN);
    {
        let cap = ts::take_from_sender<BridgeCap>(&scenario);
        let mut registry = ts::take_shared<CoinRegistry>(&scenario);
        let m1 = anvil_commodity::init_lake_trout(
            &cap,
            &mut registry,
            b"https://example.com/trout.svg".to_string(),
            1_000,
            100, // tiny ref value: 1 * 100 * 25 / 10000 = 0 -> floors to 1 MIST
            ts::ctx(&mut scenario),
        );
        transfer::public_transfer(m1, ADMIN);
        ts::return_shared(registry);
        ts::return_to_sender(&scenario, cap);
    };

    ts::next_tx(&mut scenario, ADMIN);
    {
        let cap = ts::take_from_sender<BridgeCap>(&scenario);
        let mut bridge = ts::take_shared<CommodityBridgeState<LAKE_TROUT>>(&scenario);
        let fee_schedule = ts::take_shared<FeeSchedule>(&scenario);
        let mut fee_vault = ts::take_shared<FeeVault>(&scenario);

        anvil_commodity::deposit_mint(
            &cap,
            &mut bridge,
            &fee_schedule,
            &mut fee_vault,
            coin::mint_for_testing<SUI>(5, ts::ctx(&mut scenario)),
            1,
            BUYER,
            ts::ctx(&mut scenario),
        );
        assert!(anvil_fees::vault_balance_mist(&fee_vault) == 1);
        ts::return_shared(bridge);
        ts::return_shared(fee_schedule);
        ts::return_shared(fee_vault);
        ts::return_to_sender(&scenario, cap);
    };
    ts::end(scenario);
}
