module anvil::anvil_achievements;

use anvil::anvil_fees::FeeAdminCap;
use std::string::String;
use sui::balance::{Self, Balance};
use sui::clock::Clock;
use sui::coin::{Self, Coin};
use sui::event;
use sui::sui::SUI;
use sui::table::{Self, Table};

const DEFAULT_MAX_PAYOUT_PER_CLAIM_MIST: u64 = 10_000_000_000;

const ERewardPoolPaused: u64 = 400;
const EClaimAlreadyProcessed: u64 = 401;
const EExceedsMaxPayout: u64 = 402;
const EVoucherAlreadyRedeemed: u64 = 403;
const ENotVoucherOwner: u64 = 404;
const EZeroPayout: u64 = 405;
const EInsufficientRewardPool: u64 = 406;

public struct RewardSignerCap has key, store {
    id: UID,
}

public struct RewardPool has key {
    id: UID,
    balance: Balance<SUI>,
    max_payout_per_claim_mist: u64,
    paused: bool,
    claimed_ids: Table<String, bool>,
}

/// Soulbound achievement badge (key-only: no `store`).
public struct AchievementBadge has key {
    id: UID,
    badge_id: String,
    category: String,
    owner: address,
    earned_at_ms: u64,
    image_url: String,
}

/// Soulbound reward voucher (key-only: no `store`).
public struct RewardVoucher has key {
    id: UID,
    claim_id: String,
    achievement_id: String,
    owner: address,
    sui_amount_mist: u64,
    redeemed: bool,
}

public struct RewardClaimedEvent has copy, drop {
    claim_id: String,
    achievement_id: String,
    recipient: address,
    sui_amount_mist: u64,
    badge_id: ID,
    voucher_id: ID,
}

public struct VoucherRedeemedEvent has copy, drop {
    claim_id: String,
    achievement_id: String,
    recipient: address,
    sui_amount_mist: u64,
    pool_balance_after_mist: u64,
}

fun init(ctx: &mut TxContext) {
    let signer_cap = RewardSignerCap { id: object::new(ctx) };
    let pool = RewardPool {
        id: object::new(ctx),
        balance: balance::zero<SUI>(),
        max_payout_per_claim_mist: DEFAULT_MAX_PAYOUT_PER_CLAIM_MIST,
        paused: false,
        claimed_ids: table::new<String, bool>(ctx),
    };
    transfer::transfer(signer_cap, ctx.sender());
    transfer::share_object(pool);
}

#[test_only]
public fun init_for_testing(ctx: &mut TxContext) {
    init(ctx);
}

/// Funds RewardPool (intended from FeeVault operator allocation or ops top-up, never TreasuryLiquidityPool).
public fun fund_reward_pool(pool: &mut RewardPool, payment: Coin<SUI>) {
    let val = coin::value(&payment);
    assert!(val > 0, EZeroPayout);
    pool.balance.join(coin::into_balance(payment));
}

public fun update_reward_policy(
    _cap: &FeeAdminCap,
    pool: &mut RewardPool,
    max_payout_per_claim_mist: u64,
    paused: bool,
) {
    pool.max_payout_per_claim_mist = max_payout_per_claim_mist;
    pool.paused = paused;
}

public fun mint_badge_and_voucher(
    _cap: &RewardSignerCap,
    pool: &mut RewardPool,
    claim_id: String,
    achievement_id: String,
    category: String,
    recipient: address,
    sui_amount_mist: u64,
    image_url: String,
    clock: &Clock,
    ctx: &mut TxContext,
) {
    assert!(!pool.paused, ERewardPoolPaused);
    assert!(!pool.claimed_ids.contains(claim_id), EClaimAlreadyProcessed);
    assert!(sui_amount_mist <= pool.max_payout_per_claim_mist, EExceedsMaxPayout);

    pool.claimed_ids.add(claim_id, true);

    let badge = AchievementBadge {
        id: object::new(ctx),
        badge_id: achievement_id,
        category,
        owner: recipient,
        earned_at_ms: clock.timestamp_ms(),
        image_url,
    };
    let badge_id = object::id(&badge);
    transfer::transfer(badge, recipient);

    let voucher = RewardVoucher {
        id: object::new(ctx),
        claim_id,
        achievement_id,
        owner: recipient,
        sui_amount_mist,
        redeemed: false,
    };
    let voucher_id = object::id(&voucher);
    transfer::transfer(voucher, recipient);

    event::emit(RewardClaimedEvent {
        claim_id,
        achievement_id,
        recipient,
        sui_amount_mist,
        badge_id,
        voucher_id,
    });
}

public fun redeem_voucher_for_sui(
    pool: &mut RewardPool,
    voucher: &mut RewardVoucher,
    ctx: &mut TxContext,
) {
    assert!(!pool.paused, ERewardPoolPaused);
    assert!(!voucher.redeemed, EVoucherAlreadyRedeemed);
    assert!(voucher.owner == ctx.sender(), ENotVoucherOwner);
    assert!(voucher.sui_amount_mist > 0, EZeroPayout);
    assert!(voucher.sui_amount_mist <= pool.max_payout_per_claim_mist, EExceedsMaxPayout);
    assert!(pool.balance.value() >= voucher.sui_amount_mist, EInsufficientRewardPool);

    voucher.redeemed = true;
    let payout = coin::from_balance(pool.balance.split(voucher.sui_amount_mist), ctx);
    let pool_balance_after_mist = pool.balance.value();
    transfer::public_transfer(payout, voucher.owner);

    event::emit(VoucherRedeemedEvent {
        claim_id: voucher.claim_id,
        achievement_id: voucher.achievement_id,
        recipient: voucher.owner,
        sui_amount_mist: voucher.sui_amount_mist,
        pool_balance_after_mist,
    });
}

public fun pool_balance_mist(pool: &RewardPool): u64 { pool.balance.value() }
public fun max_payout_per_claim_mist(pool: &RewardPool): u64 { pool.max_payout_per_claim_mist }
public fun is_paused(pool: &RewardPool): bool { pool.paused }
public fun is_claimed(pool: &RewardPool, claim_id: String): bool { pool.claimed_ids.contains(claim_id) }
public fun voucher_redeemed(voucher: &RewardVoucher): bool { voucher.redeemed }
public fun voucher_amount_mist(voucher: &RewardVoucher): u64 { voucher.sui_amount_mist }
public fun badge_owner(badge: &AchievementBadge): address { badge.owner }
