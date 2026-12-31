#[test_only]
#[allow(deprecated_usage)]
module anvil::anvil_economy_tests;

use anvil::anvil_achievements::{
    Self,
    AchievementBadge,
    RewardPool,
    RewardSignerCap,
    RewardVoucher,
};
use anvil::anvil_buyback::{Self, BuybackConfig};
use anvil::anvil_catalog::{Self, CatalogAdminCap, StoreCatalog};
use anvil::anvil_collectible::{Self, AnvilCollectible};
use anvil::anvil_fees::{Self, FeeSchedule, FeeVault};
use anvil::anvil_kiosk_market;
use anvil::anvil_kiosk_policy;
use anvil::anvil_market_router;
use anvil::anvil_order_wrapper;
use anvil::anvil_pass::{Self, AnvilPass};
use anvil::anvil_store::{Self, StoreState};
use anvil::anvil_treasury::{Self, InventoryVault, PauseCap, TreasuryLiquidityPool};
use sui::clock;
use sui::coin;
use sui::kiosk::{Self, Kiosk, KioskOwnerCap};
use sui::package::Publisher;
use sui::sui::SUI;
use sui::test_scenario::{Self as ts, Scenario};
use sui::transfer_policy::TransferPolicy;

const ADMIN: address = @0xAD;
const BUYER: address = @0xB1;
const OTHER: address = @0xC2;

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

fun seed_default_skus(scenario: &mut Scenario) {
    ts::next_tx(scenario, ADMIN);
    {
        let cap = ts::take_from_sender<CatalogAdminCap>(scenario);
        let mut catalog = ts::take_shared<StoreCatalog>(scenario);

        anvil_catalog::upsert_sku(
            &cap,
            &mut catalog,
            b"hearth_stew_pack".to_string(),
            100_000_000, // 0.10 SUI
            anvil_catalog::kind_consumable(),
            true,
            false,
            0,
            b"emergency_hearth_stew_pack".to_string(),
            0,
        );
        anvil_catalog::upsert_sku(
            &cap,
            &mut catalog,
            b"peace_shield_24h".to_string(),
            500_000_000, // 0.50 SUI
            anvil_catalog::kind_timed_entitlement(),
            true,
            false,
            86_400_000,
            b"sovereign_peace_shield_24h".to_string(),
            0,
        );
        anvil_catalog::upsert_sku(
            &cap,
            &mut catalog,
            b"royal_yeti_pass_30d".to_string(),
            3_000_000_000, // 3.00 SUI
            anvil_catalog::kind_pass(),
            true,
            false,
            2_592_000_000,
            b"royal_yeti_pass_30d_store".to_string(),
            0,
        );
        anvil_catalog::upsert_sku(
            &cap,
            &mut catalog,
            b"golden_watchtower_solo".to_string(),
            10_000_000_000, // 10.00 SUI
            anvil_catalog::kind_collectible(),
            true,
            true,
            0,
            b"golden_watchtower".to_string(),
            2,
        );
        anvil_catalog::upsert_sku(
            &cap,
            &mut catalog,
            b"founders_golden_citadel".to_string(),
            10_000_000_000, // 10.00 SUI
            anvil_catalog::kind_bundle(),
            true,
            true,
            2_592_000_000,
            b"founders_golden_citadel".to_string(),
            10,
        );

        ts::return_shared(catalog);
        ts::return_to_sender(scenario, cap);
    };
}

#[test]
fun test_purchase_splits_across_all_sku_kinds() {
    let mut scenario = ts::begin(ADMIN);
    setup_core(&mut scenario);
    seed_default_skus(&mut scenario);

    ts::next_tx(&mut scenario, BUYER);
    {
        let mut store = ts::take_shared<StoreState>(&scenario);
        let mut catalog = ts::take_shared<StoreCatalog>(&scenario);
        let fee_schedule = ts::take_shared<FeeSchedule>(&scenario);
        let mut fee_vault = ts::take_shared<FeeVault>(&scenario);
        let mut pool = ts::take_shared<TreasuryLiquidityPool>(&scenario);
        let clk = clock::create_for_testing(ts::ctx(&mut scenario));
        let cat_ver = anvil_catalog::version(&catalog);

        // 1. Consumable: 0.10 SUI -> 15_000_000 fee + 85_000_000 net
        let pay1 = coin::mint_for_testing<SUI>(100_000_000, ts::ctx(&mut scenario));
        anvil_store::purchase_consumable(
            &mut store,
            &mut catalog,
            &fee_schedule,
            &mut fee_vault,
            &mut pool,
            b"hearth_stew_pack".to_string(),
            cat_ver,
            100_000_000,
            pay1,
            b"acct_buyer".to_string(),
            &clk,
            ts::ctx(&mut scenario),
        );
        assert!(anvil_fees::vault_balance_mist(&fee_vault) == 15_000_000);
        assert!(anvil_treasury::pool_balance_mist(&pool) == 85_000_000);

        // 2. Timed entitlement: 0.50 SUI -> 75_000_000 fee + 425_000_000 net
        let pay2 = coin::mint_for_testing<SUI>(500_000_000, ts::ctx(&mut scenario));
        anvil_store::purchase_consumable(
            &mut store,
            &mut catalog,
            &fee_schedule,
            &mut fee_vault,
            &mut pool,
            b"peace_shield_24h".to_string(),
            cat_ver,
            500_000_000,
            pay2,
            b"acct_buyer".to_string(),
            &clk,
            ts::ctx(&mut scenario),
        );
        assert!(anvil_fees::vault_balance_mist(&fee_vault) == 90_000_000);
        assert!(anvil_treasury::pool_balance_mist(&pool) == 510_000_000);

        // 3. Pass: 3.00 SUI -> 450_000_000 fee + 2_550_000_000 net
        let pay3 = coin::mint_for_testing<SUI>(3_000_000_000, ts::ctx(&mut scenario));
        anvil_store::purchase_pass(
            &mut store,
            &mut catalog,
            &fee_schedule,
            &mut fee_vault,
            &mut pool,
            b"royal_yeti_pass_30d".to_string(),
            cat_ver,
            3_000_000_000,
            pay3,
            BUYER,
            b"acct_buyer".to_string(),
            b"https://example.com/pass.png".to_string(),
            &clk,
            ts::ctx(&mut scenario),
        );
        assert!(anvil_fees::vault_balance_mist(&fee_vault) == 540_000_000);
        assert!(anvil_treasury::pool_balance_mist(&pool) == 3_060_000_000);

        // 4. Collectible: 10.00 SUI -> 1_500_000_000 fee + 8_500_000_000 net
        let pay4 = coin::mint_for_testing<SUI>(10_000_000_000, ts::ctx(&mut scenario));
        anvil_store::purchase_collectible(
            &mut store,
            &mut catalog,
            &fee_schedule,
            &mut fee_vault,
            &mut pool,
            b"golden_watchtower_solo".to_string(),
            cat_ver,
            10_000_000_000,
            pay4,
            BUYER,
            b"acct_buyer".to_string(),
            b"Golden Watchtower".to_string(),
            b"Founders".to_string(),
            b"https://example.com/wt.webp".to_string(),
            &clk,
            ts::ctx(&mut scenario),
        );
        assert!(anvil_fees::vault_balance_mist(&fee_vault) == 2_040_000_000);
        assert!(anvil_treasury::pool_balance_mist(&pool) == 11_560_000_000);

        // 5. Bundle: 10.00 SUI -> 1_500_000_000 fee + 8_500_000_000 net
        let pay5 = coin::mint_for_testing<SUI>(10_000_000_000, ts::ctx(&mut scenario));
        anvil_store::purchase_bundle(
            &mut store,
            &mut catalog,
            &fee_schedule,
            &mut fee_vault,
            &mut pool,
            b"founders_golden_citadel".to_string(),
            cat_ver,
            10_000_000_000,
            pay5,
            BUYER,
            b"acct_buyer".to_string(),
            b"https://example.com/citadel.webp".to_string(),
            &clk,
            ts::ctx(&mut scenario),
        );
        assert!(anvil_fees::vault_balance_mist(&fee_vault) == 3_540_000_000);
        assert!(anvil_treasury::pool_balance_mist(&pool) == 20_060_000_000);
        assert!(anvil_fees::vault_balance_mist(&fee_vault) + anvil_treasury::pool_balance_mist(&pool) == 23_600_000_000);

        clock::destroy_for_testing(clk);
        ts::return_shared(store);
        ts::return_shared(catalog);
        ts::return_shared(fee_schedule);
        ts::return_shared(fee_vault);
        ts::return_shared(pool);
    };

    // Verify buyer received soulbound pass and collectibles
    ts::next_tx(&mut scenario, BUYER);
    {
        let pass = ts::take_from_sender<AnvilPass>(&scenario);
        assert!(anvil_pass::owner(&pass) == BUYER);
        ts::return_to_sender(&scenario, pass);
    };

    ts::end(scenario);
}

#[test]
fun test_buyback_math_and_vault_storage() {
    let mut scenario = ts::begin(ADMIN);
    setup_core(&mut scenario);
    seed_default_skus(&mut scenario);

    ts::next_tx(&mut scenario, BUYER);
    {
        let mut store = ts::take_shared<StoreState>(&scenario);
        let mut catalog = ts::take_shared<StoreCatalog>(&scenario);
        let fee_schedule = ts::take_shared<FeeSchedule>(&scenario);
        let mut fee_vault = ts::take_shared<FeeVault>(&scenario);
        let mut pool = ts::take_shared<TreasuryLiquidityPool>(&scenario);
        let clk = clock::create_for_testing(ts::ctx(&mut scenario));

        let cat_ver = anvil_catalog::version(&catalog);
        let pay = coin::mint_for_testing<SUI>(10_000_000_000, ts::ctx(&mut scenario));
        anvil_store::purchase_collectible(
            &mut store,
            &mut catalog,
            &fee_schedule,
            &mut fee_vault,
            &mut pool,
            b"golden_watchtower_solo".to_string(),
            cat_ver,
            10_000_000_000,
            pay,
            BUYER,
            b"acct_buyer".to_string(),
            b"Golden Watchtower".to_string(),
            b"Founders".to_string(),
            b"https://example.com/wt.webp".to_string(),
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

    // Execute buyback: 10 SUI -> 2.00 SUI gross from pool, 0.20 SUI fee to FeeVault, 1.80 SUI net to seller
    ts::next_tx(&mut scenario, BUYER);
    {
        let mut cfg = ts::take_shared<BuybackConfig>(&scenario);
        let catalog = ts::take_shared<StoreCatalog>(&scenario);
        let fee_schedule = ts::take_shared<FeeSchedule>(&scenario);
        let mut fee_vault = ts::take_shared<FeeVault>(&scenario);
        let mut pool = ts::take_shared<TreasuryLiquidityPool>(&scenario);
        let mut inv = ts::take_shared<InventoryVault>(&scenario);
        let item = ts::take_from_sender<AnvilCollectible>(&scenario);
        let item_id = object::id(&item);
        let mut clk = clock::create_for_testing(ts::ctx(&mut scenario));
        clock::set_for_testing(&mut clk, 10_000);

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

        assert!(anvil_treasury::pool_balance_mist(&pool) == 6_500_000_000);
        assert!(anvil_fees::vault_balance_mist(&fee_vault) == 1_700_000_000);
        assert!(anvil_treasury::returned_count(&inv) == 1);
        assert!(anvil_treasury::has_returned_collectible(&inv, item_id));

        clock::destroy_for_testing(clk);
        ts::return_shared(cfg);
        ts::return_shared(catalog);
        ts::return_shared(fee_schedule);
        ts::return_shared(fee_vault);
        ts::return_shared(pool);
        ts::return_shared(inv);
    };

    // Seller received 1.80 SUI net payout
    ts::next_tx(&mut scenario, BUYER);
    {
        let payout = ts::take_from_sender<coin::Coin<SUI>>(&scenario);
        assert!(coin::value(&payout) == 1_800_000_000);
        ts::return_to_sender(&scenario, payout);
    };

    ts::end(scenario);
}

#[test]
#[expected_failure(abort_code = anvil::anvil_buyback::ENotOriginalBuyer)]
fun test_buyback_rejects_non_original_buyer() {
    let mut scenario = ts::begin(ADMIN);
    setup_core(&mut scenario);
    seed_default_skus(&mut scenario);

    ts::next_tx(&mut scenario, BUYER);
    {
        let mut store = ts::take_shared<StoreState>(&scenario);
        let mut catalog = ts::take_shared<StoreCatalog>(&scenario);
        let fee_schedule = ts::take_shared<FeeSchedule>(&scenario);
        let mut fee_vault = ts::take_shared<FeeVault>(&scenario);
        let mut pool = ts::take_shared<TreasuryLiquidityPool>(&scenario);
        let clk = clock::create_for_testing(ts::ctx(&mut scenario));

        let cat_ver = anvil_catalog::version(&catalog);
        let pay = coin::mint_for_testing<SUI>(10_000_000_000, ts::ctx(&mut scenario));
        anvil_store::purchase_collectible(
            &mut store,
            &mut catalog,
            &fee_schedule,
            &mut fee_vault,
            &mut pool,
            b"golden_watchtower_solo".to_string(),
            cat_ver,
            10_000_000_000,
            pay,
            OTHER, // gifted to OTHER, but original_buyer == BUYER
            b"acct_other".to_string(),
            b"Golden Watchtower".to_string(),
            b"Founders".to_string(),
            b"https://example.com/wt.webp".to_string(),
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

    ts::next_tx(&mut scenario, OTHER);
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
#[expected_failure(abort_code = anvil::anvil_store::EStorePaused)]
fun test_purchase_aborts_when_paused() {
    let mut scenario = ts::begin(ADMIN);
    setup_core(&mut scenario);
    seed_default_skus(&mut scenario);

    ts::next_tx(&mut scenario, ADMIN);
    {
        let cap = ts::take_from_sender<PauseCap>(&scenario);
        let mut store = ts::take_shared<StoreState>(&scenario);
        anvil_store::set_store_paused(&cap, &mut store, true);
        ts::return_shared(store);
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
        let cat_ver = anvil_catalog::version(&catalog);
        let pay = coin::mint_for_testing<SUI>(100_000_000, ts::ctx(&mut scenario));
        anvil_store::purchase_consumable(
            &mut store,
            &mut catalog,
            &fee_schedule,
            &mut fee_vault,
            &mut pool,
            b"hearth_stew_pack".to_string(),
            cat_ver,
            100_000_000,
            pay,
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
#[expected_failure(abort_code = anvil::anvil_store::EEditionCapReached)]
fun test_edition_cap_enforced() {
    let mut scenario = ts::begin(ADMIN);
    setup_core(&mut scenario);

    ts::next_tx(&mut scenario, ADMIN);
    {
        let cap = ts::take_from_sender<CatalogAdminCap>(&scenario);
        let mut catalog = ts::take_shared<StoreCatalog>(&scenario);
        anvil_catalog::upsert_sku(
            &cap,
            &mut catalog,
            b"limited_crown".to_string(),
            100_000_000,
            anvil_catalog::kind_consumable(),
            true,
            false,
            0,
            b"limited_crown".to_string(),
            1, // cap = 1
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
        let cat_ver = anvil_catalog::version(&catalog);

        let p1 = coin::mint_for_testing<SUI>(100_000_000, ts::ctx(&mut scenario));
        anvil_store::purchase_consumable(
            &mut store,
            &mut catalog,
            &fee_schedule,
            &mut fee_vault,
            &mut pool,
            b"limited_crown".to_string(),
            cat_ver,
            100_000_000,
            p1,
            b"acct_buyer".to_string(),
            &clk,
            ts::ctx(&mut scenario),
        );

        let p2 = coin::mint_for_testing<SUI>(100_000_000, ts::ctx(&mut scenario));
        anvil_store::purchase_consumable(
            &mut store,
            &mut catalog,
            &fee_schedule,
            &mut fee_vault,
            &mut pool,
            b"limited_crown".to_string(),
            cat_ver,
            100_000_000,
            p2,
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
fun test_achievements_voucher_redemption_and_kiosk_market_and_routers() {
    let mut scenario = ts::begin(ADMIN);
    setup_core(&mut scenario);
    seed_default_skus(&mut scenario);

    // Achievements: fund RewardPool, mint badge & voucher, redeem with 0% fee
    ts::next_tx(&mut scenario, ADMIN);
    {
        let signer_cap = ts::take_from_sender<RewardSignerCap>(&scenario);
        let mut rpool = ts::take_shared<RewardPool>(&scenario);
        let clk = clock::create_for_testing(ts::ctx(&mut scenario));
        let fund = coin::mint_for_testing<SUI>(2_000_000_000, ts::ctx(&mut scenario));
        anvil_achievements::fund_reward_pool(&mut rpool, fund);
        anvil_achievements::mint_badge_and_voucher(
            &signer_cap,
            &mut rpool,
            b"claim_1".to_string(),
            b"first_town".to_string(),
            b"milestone".to_string(),
            BUYER,
            500_000_000,
            b"https://example.com/badge.png".to_string(),
            &clk,
            ts::ctx(&mut scenario),
        );
        clock::destroy_for_testing(clk);
        ts::return_shared(rpool);
        ts::return_to_sender(&scenario, signer_cap);
    };

    ts::next_tx(&mut scenario, BUYER);
    {
        let mut rpool = ts::take_shared<RewardPool>(&scenario);
        let mut voucher = ts::take_from_sender<RewardVoucher>(&scenario);
        let badge = ts::take_from_sender<AchievementBadge>(&scenario);
        assert!(anvil_achievements::badge_owner(&badge) == BUYER);
        anvil_achievements::redeem_voucher_for_sui(&mut rpool, &mut voucher, ts::ctx(&mut scenario));
        assert!(anvil_achievements::voucher_redeemed(&voucher));
        assert!(anvil_achievements::pool_balance_mist(&rpool) == 1_500_000_000);
        ts::return_to_sender(&scenario, badge);
        ts::return_to_sender(&scenario, voucher);
        ts::return_shared(rpool);
    };

    // Kiosk TransferPolicy setup + Kiosk Market sale + Market Router + Order Wrapper
    ts::next_tx(&mut scenario, ADMIN);
    {
        let pub = ts::take_from_sender<Publisher>(&scenario);
        let fee_schedule = ts::take_shared<FeeSchedule>(&scenario);
        anvil_kiosk_policy::setup_policy_and_keep(&pub, &fee_schedule, ts::ctx(&mut scenario));
        ts::return_shared(fee_schedule);
        ts::return_to_sender(&scenario, pub);
    };

    // Buyer buys a collectible and lists it in their Kiosk for 1 SUI
    ts::next_tx(&mut scenario, BUYER);
    {
        let mut store = ts::take_shared<StoreState>(&scenario);
        let mut catalog = ts::take_shared<StoreCatalog>(&scenario);
        let fee_schedule = ts::take_shared<FeeSchedule>(&scenario);
        let mut fee_vault = ts::take_shared<FeeVault>(&scenario);
        let mut pool = ts::take_shared<TreasuryLiquidityPool>(&scenario);
        let clk = clock::create_for_testing(ts::ctx(&mut scenario));

        let cat_ver = anvil_catalog::version(&catalog);
        let pay = coin::mint_for_testing<SUI>(10_000_000_000, ts::ctx(&mut scenario));
        anvil_store::purchase_collectible(
            &mut store,
            &mut catalog,
            &fee_schedule,
            &mut fee_vault,
            &mut pool,
            b"golden_watchtower_solo".to_string(),
            cat_ver,
            10_000_000_000,
            pay,
            BUYER,
            b"acct_buyer".to_string(),
            b"Golden Watchtower".to_string(),
            b"Founders".to_string(),
            b"https://example.com/wt.webp".to_string(),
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

    let item_id: ID;
    ts::next_tx(&mut scenario, BUYER);
    {
        let item = ts::take_from_sender<AnvilCollectible>(&scenario);
        item_id = object::id(&item);
        let (mut kiosk, kiosk_cap) = kiosk::new(ts::ctx(&mut scenario));
        kiosk::place_and_list(&mut kiosk, &kiosk_cap, item, 1_000_000_000);
        transfer::public_share_object(kiosk);
        transfer::public_transfer(kiosk_cap, BUYER);
    };

    // OTHER buys from BUYER's Kiosk via anvil_kiosk_market (1 SUI price + 0.10 SUI fee)
    ts::next_tx(&mut scenario, OTHER);
    {
        let mut kiosk = ts::take_shared<Kiosk>(&scenario);
        let policy = ts::take_shared<TransferPolicy<AnvilCollectible>>(&scenario);
        let fee_schedule = ts::take_shared<FeeSchedule>(&scenario);
        let mut fee_vault = ts::take_shared<FeeVault>(&scenario);

        let before_vault = anvil_fees::vault_balance_mist(&fee_vault);
        let price_pay = coin::mint_for_testing<SUI>(1_000_000_000, ts::ctx(&mut scenario));
        let fee_pay = coin::mint_for_testing<SUI>(100_000_000, ts::ctx(&mut scenario));
        anvil_kiosk_market::purchase_collectible(
            &mut kiosk,
            &policy,
            &fee_schedule,
            &mut fee_vault,
            item_id,
            price_pay,
            fee_pay,
            ts::ctx(&mut scenario),
        );
        assert!(anvil_fees::vault_balance_mist(&fee_vault) == before_vault + 100_000_000);

        // Also test anvil_market_router (1% of 10 SUI = 0.10 SUI) & anvil_order_wrapper (0.5% of 10 SUI = 0.05 SUI)
        let swap_in = coin::mint_for_testing<SUI>(10_000_000_000, ts::ctx(&mut scenario));
        let (swap_rem, receipt) = anvil_market_router::route_sui_swap_fee(
            &fee_schedule,
            &mut fee_vault,
            swap_in,
            b"LAKE_TROUT/SUI".to_string(),
            ts::ctx(&mut scenario),
        );
        assert!(anvil_market_router::receipt_fee_mist(&receipt) == 100_000_000);
        assert!(coin::value(&swap_rem) == 9_900_000_000);
        transfer::public_transfer(swap_rem, OTHER);

        let order_fee_pay = coin::mint_for_testing<SUI>(50_000_000, ts::ctx(&mut scenario));
        let charged = anvil_order_wrapper::charge_limit_order_fee(
            &fee_schedule,
            &mut fee_vault,
            order_fee_pay,
            10_000_000_000,
            b"LAKE_TROUT/SUI".to_string(),
            b"order_1".to_string(),
            ts::ctx(&mut scenario),
        );
        assert!(charged == 50_000_000);
        assert!(anvil_fees::vault_balance_mist(&fee_vault) == before_vault + 250_000_000);

        ts::return_shared(kiosk);
        ts::return_shared(policy);
        ts::return_shared(fee_schedule);
        ts::return_shared(fee_vault);
    };

    // Verify seller can withdraw full 1.00 SUI from Kiosk profits
    ts::next_tx(&mut scenario, BUYER);
    {
        let mut kiosk = ts::take_shared<Kiosk>(&scenario);
        let kiosk_cap = ts::take_from_sender<KioskOwnerCap>(&scenario);
        let profits = kiosk::withdraw(&mut kiosk, &kiosk_cap, option::none(), ts::ctx(&mut scenario));
        assert!(coin::value(&profits) == 1_000_000_000);
        transfer::public_transfer(profits, BUYER);
        ts::return_to_sender(&scenario, kiosk_cap);
        ts::return_shared(kiosk);
    };

    ts::end(scenario);
}
