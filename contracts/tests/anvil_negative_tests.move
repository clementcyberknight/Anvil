#[test_only]
#[allow(deprecated_usage)]
module anvil::anvil_negative_tests;

use anvil::anvil_achievements::{Self, RewardPool, RewardSignerCap, RewardVoucher};
use anvil::anvil_buyback::{Self, BuybackConfig};
use anvil::anvil_catalog::{Self, CatalogAdminCap, StoreCatalog};
use anvil::anvil_collectible::{Self, AnvilCollectible};
use anvil::anvil_fees::{Self, FeeAdminCap, FeeSchedule, FeeVault};
use anvil::anvil_kiosk_market;
use anvil::anvil_kiosk_policy;
use anvil::anvil_pass;
use anvil::anvil_store::{Self, StoreState};
use anvil::anvil_treasury::{Self, InventoryVault, TreasuryAdminCap, TreasuryLiquidityPool};
use sui::clock;
use sui::coin;
use sui::kiosk::{Self, Kiosk};
use sui::package::Publisher;
use sui::sui::SUI;
use sui::test_scenario::{Self as ts, Scenario};
use sui::transfer_policy::TransferPolicy;

const ADMIN: address = @0xAD;
const BUYER: address = @0xB1;
const OTHER: address = @0xC2;

fun setup_all(scenario: &mut Scenario) {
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

    ts::next_tx(scenario, ADMIN);
    {
        let cap = ts::take_from_sender<CatalogAdminCap>(scenario);
        let mut catalog = ts::take_shared<StoreCatalog>(scenario);
        anvil_catalog::upsert_sku(
            &cap,
            &mut catalog,
            b"hearth_stew_pack".to_string(),
            100_000_000,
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
            b"golden_watchtower_solo".to_string(),
            10_000_000_000,
            anvil_catalog::kind_collectible(),
            true,
            true,
            0,
            b"golden_watchtower".to_string(),
            0,
        );
        anvil_catalog::upsert_sku(
            &cap,
            &mut catalog,
            b"non_buyback_trophy".to_string(),
            1_000_000_000,
            anvil_catalog::kind_collectible(),
            true,
            false,
            0,
            b"non_buyback_trophy".to_string(),
            0,
        );
        ts::return_shared(catalog);
        ts::return_to_sender(scenario, cap);
    };
}

#[test]
#[expected_failure(abort_code = anvil::anvil_fees::EInvalidFeeBps)]
fun test_fee_schedule_rejects_above_max_bps() {
    let mut scenario = ts::begin(ADMIN);
    setup_all(&mut scenario);

    ts::next_tx(&mut scenario, ADMIN);
    {
        let cap = ts::take_from_sender<FeeAdminCap>(&scenario);
        let mut schedule = ts::take_shared<FeeSchedule>(&scenario);
        anvil_fees::update_fee_schedule(
            &cap,
            &mut schedule,
            3_500, // > max_fee_bps (3_000)
            1_000,
            100,
            50,
            500,
            500,
            25,
            50,
        );
        ts::return_shared(schedule);
        ts::return_to_sender(&scenario, cap);
    };
    ts::end(scenario);
}

#[test]
fun test_fee_vault_withdrawal_does_not_touch_liquidity_pool() {
    let mut scenario = ts::begin(ADMIN);
    setup_all(&mut scenario);

    ts::next_tx(&mut scenario, BUYER);
    {
        let mut store = ts::take_shared<StoreState>(&scenario);
        let mut catalog = ts::take_shared<StoreCatalog>(&scenario);
        let fee_schedule = ts::take_shared<FeeSchedule>(&scenario);
        let mut fee_vault = ts::take_shared<FeeVault>(&scenario);
        let mut pool = ts::take_shared<TreasuryLiquidityPool>(&scenario);
        let clk = clock::create_for_testing(ts::ctx(&mut scenario));
        let cat_ver = anvil_catalog::version(&catalog);
        let pay = coin::mint_for_testing<SUI>(1_000_000_000, ts::ctx(&mut scenario));
        anvil_store::purchase_collectible(
            &mut store,
            &mut catalog,
            &fee_schedule,
            &mut fee_vault,
            &mut pool,
            b"non_buyback_trophy".to_string(),
            cat_ver,
            1_000_000_000,
            pay,
            BUYER,
            b"acct_buyer".to_string(),
            b"Trophy".to_string(),
            b"S1".to_string(),
            b"https://example.com/t.png".to_string(),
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

    ts::next_tx(&mut scenario, ADMIN);
    {
        let cap = ts::take_from_sender<FeeAdminCap>(&scenario);
        let mut fee_vault = ts::take_shared<FeeVault>(&scenario);
        let pool = ts::take_shared<TreasuryLiquidityPool>(&scenario);
        anvil_fees::withdraw_fees(&cap, &mut fee_vault, 150_000_000, ADMIN, ts::ctx(&mut scenario));
        assert!(anvil_fees::vault_balance_mist(&fee_vault) == 0);
        assert!(anvil_treasury::pool_balance_mist(&pool) == 850_000_000);
        ts::return_shared(pool);
        ts::return_shared(fee_vault);
        ts::return_to_sender(&scenario, cap);
    };
    ts::end(scenario);
}

#[test]
#[expected_failure(abort_code = anvil::anvil_store::ECatalogVersionMismatch)]
fun test_purchase_rejects_stale_catalog_version() {
    let mut scenario = ts::begin(ADMIN);
    setup_all(&mut scenario);

    ts::next_tx(&mut scenario, BUYER);
    {
        let mut store = ts::take_shared<StoreState>(&scenario);
        let mut catalog = ts::take_shared<StoreCatalog>(&scenario);
        let fee_schedule = ts::take_shared<FeeSchedule>(&scenario);
        let mut fee_vault = ts::take_shared<FeeVault>(&scenario);
        let mut pool = ts::take_shared<TreasuryLiquidityPool>(&scenario);
        let clk = clock::create_for_testing(ts::ctx(&mut scenario));
        let stale_ver = anvil_catalog::version(&catalog) - 1;
        let pay = coin::mint_for_testing<SUI>(100_000_000, ts::ctx(&mut scenario));
        anvil_store::purchase_consumable(
            &mut store,
            &mut catalog,
            &fee_schedule,
            &mut fee_vault,
            &mut pool,
            b"hearth_stew_pack".to_string(),
            stale_ver, // stale version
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
#[expected_failure(abort_code = anvil::anvil_store::EIncorrectPayment)]
fun test_purchase_rejects_underpayment() {
    let mut scenario = ts::begin(ADMIN);
    setup_all(&mut scenario);

    ts::next_tx(&mut scenario, BUYER);
    {
        let mut store = ts::take_shared<StoreState>(&scenario);
        let mut catalog = ts::take_shared<StoreCatalog>(&scenario);
        let fee_schedule = ts::take_shared<FeeSchedule>(&scenario);
        let mut fee_vault = ts::take_shared<FeeVault>(&scenario);
        let mut pool = ts::take_shared<TreasuryLiquidityPool>(&scenario);
        let clk = clock::create_for_testing(ts::ctx(&mut scenario));
        let cat_ver = anvil_catalog::version(&catalog);
        let pay = coin::mint_for_testing<SUI>(99_999_999, ts::ctx(&mut scenario));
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
#[expected_failure(abort_code = anvil::anvil_treasury::EReserveFloorBreached)]
fun test_buyback_enforces_reserve_floor() {
    let mut scenario = ts::begin(ADMIN);
    setup_all(&mut scenario);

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

    // Set reserve floor to 7.0 SUI (pool has 8.5 SUI, buyback needs 2.0 SUI -> leaves 6.5 < 7.0)
    ts::next_tx(&mut scenario, ADMIN);
    {
        let cap = ts::take_from_sender<TreasuryAdminCap>(&scenario);
        let mut pool = ts::take_shared<TreasuryLiquidityPool>(&scenario);
        anvil_treasury::update_policy(&cap, &mut pool, 7_000_000_000, 100_000_000_000);
        ts::return_shared(pool);
        ts::return_to_sender(&scenario, cap);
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
#[expected_failure(abort_code = anvil::anvil_buyback::ECooldownNotElapsed)]
fun test_buyback_enforces_cooldown() {
    let mut scenario = ts::begin(ADMIN);
    setup_all(&mut scenario);

    ts::next_tx(&mut scenario, BUYER);
    {
        let mut store = ts::take_shared<StoreState>(&scenario);
        let mut catalog = ts::take_shared<StoreCatalog>(&scenario);
        let fee_schedule = ts::take_shared<FeeSchedule>(&scenario);
        let mut fee_vault = ts::take_shared<FeeVault>(&scenario);
        let mut pool = ts::take_shared<TreasuryLiquidityPool>(&scenario);
        let clk = clock::create_for_testing(ts::ctx(&mut scenario));
        let ver = anvil_catalog::version(&catalog);
        let p1 = coin::mint_for_testing<SUI>(10_000_000_000, ts::ctx(&mut scenario));
        anvil_store::purchase_collectible(
            &mut store,
            &mut catalog,
            &fee_schedule,
            &mut fee_vault,
            &mut pool,
            b"golden_watchtower_solo".to_string(),
            ver,
            10_000_000_000,
            p1,
            BUYER,
            b"acct_buyer".to_string(),
            b"GW1".to_string(),
            b"Founders".to_string(),
            b"https://example.com/wt.webp".to_string(),
            &clk,
            ts::ctx(&mut scenario),
        );
        let p2 = coin::mint_for_testing<SUI>(10_000_000_000, ts::ctx(&mut scenario));
        anvil_store::purchase_collectible(
            &mut store,
            &mut catalog,
            &fee_schedule,
            &mut fee_vault,
            &mut pool,
            b"golden_watchtower_solo".to_string(),
            ver,
            10_000_000_000,
            p2,
            BUYER,
            b"acct_buyer".to_string(),
            b"GW2".to_string(),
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

    ts::next_tx(&mut scenario, BUYER);
    {
        let mut cfg = ts::take_shared<BuybackConfig>(&scenario);
        let catalog = ts::take_shared<StoreCatalog>(&scenario);
        let fee_schedule = ts::take_shared<FeeSchedule>(&scenario);
        let mut fee_vault = ts::take_shared<FeeVault>(&scenario);
        let mut pool = ts::take_shared<TreasuryLiquidityPool>(&scenario);
        let mut inv = ts::take_shared<InventoryVault>(&scenario);
        let item1 = ts::take_from_sender<AnvilCollectible>(&scenario);
        let item2 = ts::take_from_sender<AnvilCollectible>(&scenario);
        let mut clk = clock::create_for_testing(ts::ctx(&mut scenario));
        clock::set_for_testing(&mut clk, 10_000);
        anvil_buyback::sell_back_collectible(
            &mut cfg,
            &catalog,
            &fee_schedule,
            &mut fee_vault,
            &mut pool,
            &mut inv,
            item1,
            &clk,
            ts::ctx(&mut scenario),
        );
        // Immediate second buyback aborts on cooldown
        clock::set_for_testing(&mut clk, 20_000);
        anvil_buyback::sell_back_collectible(
            &mut cfg,
            &catalog,
            &fee_schedule,
            &mut fee_vault,
            &mut pool,
            &mut inv,
            item2,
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
#[expected_failure(abort_code = anvil::anvil_achievements::EClaimAlreadyProcessed)]
fun test_achievement_rejects_duplicate_claim() {
    let mut scenario = ts::begin(ADMIN);
    setup_all(&mut scenario);

    ts::next_tx(&mut scenario, ADMIN);
    {
        let cap = ts::take_from_sender<RewardSignerCap>(&scenario);
        let mut rpool = ts::take_shared<RewardPool>(&scenario);
        let clk = clock::create_for_testing(ts::ctx(&mut scenario));
        anvil_achievements::mint_badge_and_voucher(
            &cap,
            &mut rpool,
            b"dup_claim".to_string(),
            b"first_town".to_string(),
            b"milestone".to_string(),
            BUYER,
            100_000_000,
            b"https://example.com/b.png".to_string(),
            &clk,
            ts::ctx(&mut scenario),
        );
        anvil_achievements::mint_badge_and_voucher(
            &cap,
            &mut rpool,
            b"dup_claim".to_string(),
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
        ts::return_to_sender(&scenario, cap);
    };
    ts::end(scenario);
}

#[test]
#[expected_failure(abort_code = anvil::anvil_achievements::EVoucherAlreadyRedeemed)]
fun test_voucher_rejects_double_redeem() {
    let mut scenario = ts::begin(ADMIN);
    setup_all(&mut scenario);

    ts::next_tx(&mut scenario, ADMIN);
    {
        let cap = ts::take_from_sender<RewardSignerCap>(&scenario);
        let mut rpool = ts::take_shared<RewardPool>(&scenario);
        let clk = clock::create_for_testing(ts::ctx(&mut scenario));
        anvil_achievements::fund_reward_pool(
            &mut rpool,
            coin::mint_for_testing<SUI>(1_000_000_000, ts::ctx(&mut scenario)),
        );
        anvil_achievements::mint_badge_and_voucher(
            &cap,
            &mut rpool,
            b"claim_x".to_string(),
            b"first_town".to_string(),
            b"milestone".to_string(),
            BUYER,
            200_000_000,
            b"https://example.com/b.png".to_string(),
            &clk,
            ts::ctx(&mut scenario),
        );
        clock::destroy_for_testing(clk);
        ts::return_shared(rpool);
        ts::return_to_sender(&scenario, cap);
    };

    ts::next_tx(&mut scenario, BUYER);
    {
        let mut rpool = ts::take_shared<RewardPool>(&scenario);
        let mut voucher = ts::take_from_sender<RewardVoucher>(&scenario);
        anvil_achievements::redeem_voucher_for_sui(&mut rpool, &mut voucher, ts::ctx(&mut scenario));
        anvil_achievements::redeem_voucher_for_sui(&mut rpool, &mut voucher, ts::ctx(&mut scenario));
        ts::return_to_sender(&scenario, voucher);
        ts::return_shared(rpool);
    };
    ts::end(scenario);
}

#[test]
#[expected_failure(abort_code = anvil::anvil_kiosk_policy::EInsufficientFeePayment)]
fun test_kiosk_market_rejects_insufficient_royalty_fee() {
    let mut scenario = ts::begin(ADMIN);
    setup_all(&mut scenario);

    ts::next_tx(&mut scenario, ADMIN);
    {
        let pub = ts::take_from_sender<Publisher>(&scenario);
        let fee_schedule = ts::take_shared<FeeSchedule>(&scenario);
        anvil_kiosk_policy::setup_policy_and_keep(&pub, &fee_schedule, ts::ctx(&mut scenario));
        ts::return_shared(fee_schedule);
        ts::return_to_sender(&scenario, pub);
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
            b"GW".to_string(),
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

    ts::next_tx(&mut scenario, OTHER);
    {
        let mut kiosk = ts::take_shared<Kiosk>(&scenario);
        let policy = ts::take_shared<TransferPolicy<AnvilCollectible>>(&scenario);
        let fee_schedule = ts::take_shared<FeeSchedule>(&scenario);
        let mut fee_vault = ts::take_shared<FeeVault>(&scenario);
        let price_pay = coin::mint_for_testing<SUI>(1_000_000_000, ts::ctx(&mut scenario));
        let low_fee_pay = coin::mint_for_testing<SUI>(50_000_000, ts::ctx(&mut scenario)); // needs 100_000_000
        anvil_kiosk_market::purchase_collectible(
            &mut kiosk,
            &policy,
            &fee_schedule,
            &mut fee_vault,
            item_id,
            price_pay,
            low_fee_pay,
            ts::ctx(&mut scenario),
        );
        ts::return_shared(kiosk);
        ts::return_shared(policy);
        ts::return_shared(fee_schedule);
        ts::return_shared(fee_vault);
    };
    ts::end(scenario);
}
