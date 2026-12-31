import { describe, expect, test } from 'bun:test';

import {
  ANVIL_ACHIEVEMENT_CATALOG,
  ANVIL_COLLECTIBLE_CATALOG,
  ANVIL_COMMODITY_DISPLAY,
} from '@/constants/phase4-catalog';
import { V3_ASSET_BASE_URL } from '@/constants/v3-asset-manifest';
import {
  parseAchievementsPayload,
  parseBuybackQuotePayload,
  parseCommodityBridgeQuotePayload,
  parseCosmeticsProfilePayload,
  parseDeepBookOrderBookPayload,
  parseDeepBookPoolsPayload,
  parseDeepBookSwapQuotePayload,
  parseExchangeOverviewPayload,
  parseKioskListingsPayload,
  parseTreasuryTransparencyPayload,
  toBackendBridgeDirection,
} from '@/lib/sync/phase4-parsers';

describe('Phase 4 Catalog Integrity', () => {
  test('1. Includes all 18 achievements, 16 collectibles, and 5 commodities backed by R2 CDN URLs', () => {
    expect(ANVIL_ACHIEVEMENT_CATALOG.length).toBe(18);
    expect(ANVIL_COLLECTIBLE_CATALOG.length).toBe(16);
    expect(ANVIL_COMMODITY_DISPLAY.length).toBe(5);

    for (const ach of ANVIL_ACHIEVEMENT_CATALOG) {
      expect(ach.imageUrl.startsWith(`${V3_ASSET_BASE_URL}/`)).toBe(true);
    }

    let foundersCount = 0;
    let heirloomsCount = 0;

    for (const item of ANVIL_COLLECTIBLE_CATALOG) {
      expect(item.cardImageUrl.startsWith(`${V3_ASSET_BASE_URL}/`)).toBe(true);

      if (item.series === 'Founders') {
        foundersCount += 1;
      } else {
        heirloomsCount += 1;
      }
    }

    expect(foundersCount).toBe(4);
    expect(heirloomsCount).toBe(12);

    for (const c of ANVIL_COMMODITY_DISPLAY) {
      expect(c.iconUrl.startsWith(`${V3_ASSET_BASE_URL}/`)).toBe(true);
    }
  });
});

describe('Phase 4 Boundary Parsers', () => {
  test('2. Parses buyback quote payload with integer MIST split', () => {
    const raw = JSON.stringify({
      object_id: '0xabc123',
      sku_id: 'founders_golden_citadel',
      eligible: true,
      original_price_mist: '2500000000',
      buyback_rate_bps: 2000,
      gross_mist: '500000000',
      fee_bps: 1000,
      fee_mist: '50000000',
      net_mist: '450000000',
      cooldown_remaining_ms: 0,
      expires_at_ms: 1_900_000_000_000,
    });

    const parsed = parseBuybackQuotePayload(raw, '0xfallback');

    expect(parsed).not.toBeNull();
    expect(parsed?.objectId).toBe('0xabc123');
    expect(parsed?.eligible).toBe(true);
    expect(parsed?.grossMist).toBe(500_000_000n);
    expect(parsed?.feeMist).toBe(50_000_000n);
    expect(parsed?.netMist).toBe(450_000_000n);
    expect((parsed?.feeMist ?? 0n) + (parsed?.netMist ?? 0n)).toBe(
      parsed?.grossMist ?? 0n
    );
  });

  test('3. Parses achievements payload, merges all 18 badges, blocks non-HTTPS image URLs', () => {
    const raw = JSON.stringify({
      account_id: 'acct_1',
      reward_voucher_balance_mist: '125000000',
      items: [
        {
          achievement_id: '01_apprentice_mason',
          progress: 3,
          target: 3,
          status: 'UNLOCKED',
          image_url: 'http://insecure.example.com/bad.png',
        },
        {
          achievement_id: '04_first_raid_victory',
          progress: 1,
          target: 1,
          status: 'CLAIMED',
          tx_digest: 'DIGEST_1',
        },
      ],
    });

    const parsed = parseAchievementsPayload(raw, 'acct_fallback');

    expect(parsed).not.toBeNull();
    expect(parsed?.accountId).toBe('acct_1');
    expect(parsed?.rewardVoucherBalanceMist).toBe(125_000_000n);
    expect(parsed?.totalCount).toBe(18);
    expect(parsed?.unlockedCount).toBe(2);

    const mason = parsed?.items.find(
      (i) => i.achievementId === '01_apprentice_mason'
    );

    expect(mason?.status).toBe('UNLOCKED');
    expect(mason?.imageUrl?.startsWith(`${V3_ASSET_BASE_URL}/`)).toBe(true);

    const raid = parsed?.items.find(
      (i) => i.achievementId === '04_first_raid_victory'
    );

    expect(raid?.status).toBe('CLAIMED');
    expect(raid?.txDigest).toBe('DIGEST_1');
  });

  test('4. Parses exchange overview and kiosk listings safely (dropping incomplete rows)', () => {
    const overviewRaw = JSON.stringify({
      commodities: [
        {
          symbol: 'trout',
          name: 'Frostpeak Lake Trout',
          reference_price_mist: '1000000',
          backed_supply: '500',
          deposit_fee_bps: 25,
          withdraw_fee_bps: 50,
          paused: false,
        },
      ],
      total_kiosk_listings: 4,
      kiosk_platform_fee_bps: 500,
      kiosk_royalty_bps: 500,
    });

    const overview = parseExchangeOverviewPayload(overviewRaw);

    expect(overview?.commodities[0]?.symbol).toBe('TROUT');
    expect(overview?.commodities[0]?.backedSupply).toBe(500n);
    expect(overview?.totalKioskListings).toBe(4);

    const kioskRaw = JSON.stringify({
      listings: [
        {
          kiosk_id: '0xkiosk1',
          item_id: '0xitem1',
          asset_key: 'froststone_town_hall',
          name: 'Froststone Town Hall',
          listed_price_mist: '3000000000',
          buyback_eligible: true,
          image_url: 'https://anvil-cdn.clement.win/test.webp',
        },
        {
          kiosk_id: '',
          item_id: '0xmissing_kiosk',
        },
      ],
      floors: [
        {
          asset_key: 'froststone_town_hall',
          floor_mist: '2900000000',
        },
      ],
    });

    const kiosk = parseKioskListingsPayload(kioskRaw);

    expect(kiosk?.listings.length).toBe(1);
    expect(kiosk?.listings[0]?.listedPriceMist).toBe(3_000_000_000n);
    expect(kiosk?.floorByAssetKey[0]?.floorMist).toBe(2_900_000_000n);
  });

  test('5. Parses treasury transparency, commodity bridge quote, and cosmetics profile', () => {
    const tr = parseTreasuryTransparencyPayload(
      JSON.stringify({
        fee_vault: {
          object_id: '0xfee',
          balance_mist: '150000000',
          total_inflows_mist: '200000000',
          total_outflows_mist: '50000000',
        },
        treasury_liquidity_pool: {
          object_id: '0xpool',
          balance_mist: '850000000',
          total_inflows_mist: '900000000',
          total_outflows_mist: '50000000',
        },
        reward_pool: {
          object_id: '0xrew',
          balance_mist: '300000000',
        },
      })
    );

    expect(tr?.feeVault.balanceMist).toBe(150_000_000n);
    expect(tr?.treasuryLiquidityPool.balanceMist).toBe(850_000_000n);
    expect(tr?.rewardPool.balanceMist).toBe(300_000_000n);

    const quote = parseCommodityBridgeQuotePayload(
      JSON.stringify({
        symbol: 'iron',
        direction: 'WITHDRAW',
        amount: 25,
        fee_bps: 50,
        fee_mist: '1250000',
        net_amount: 25,
        quote_id: 'q_1',
      }),
      'IRON',
      'DEPOSIT',
      10
    );

    expect(quote?.symbol).toBe('IRON');
    expect(quote?.direction).toBe('WITHDRAW');
    expect(quote?.feeMist).toBe(1_250_000n);
    expect(quote?.quoteId).toBe('q_1');

    const cosmetics = parseCosmeticsProfilePayload(
      JSON.stringify({
        account_id: 'acct_9',
        town_hall_skin: 'golden_bear_town_hall',
        owned_asset_keys: ['golden_bear_town_hall', 'vip_gold_nameplate'],
        has_founders_bundle: true,
      }),
      'fallback'
    );

    expect(cosmetics?.hasFoundersBundle).toBe(true);
    expect(cosmetics?.ownedAssetKeys.length).toBe(2);
    expect(cosmetics?.townHallSkin).toBe('golden_bear_town_hall');
  });

  test('6. Rejects malformed JSON primitives cleanly returning null', () => {
    expect(parseBuybackQuotePayload('null', '0x1')).toBeNull();
    expect(parseAchievementsPayload('[]', 'a')).toBeNull();
    expect(parseExchangeOverviewPayload('"str"')).toBeNull();
    expect(parseKioskListingsPayload('42')).toBeNull();
    expect(parseTreasuryTransparencyPayload('false')).toBeNull();
    expect(
      parseCommodityBridgeQuotePayload('null', 'TROUT', 'DEPOSIT', 1)
    ).toBeNull();
    expect(parseCosmeticsProfilePayload('[]', 'a')).toBeNull();
    expect(parseDeepBookPoolsPayload('[]')).toBeNull();
    expect(parseDeepBookOrderBookPayload('null', 'SUI_DBUSDC')).toBeNull();
    expect(
      parseDeepBookSwapQuotePayload('42', 'SUI_DBUSDC', 'BUY')
    ).toBeNull();
  });

  test('7. Parses nested backend cosmetics profile and OUT/IN bridge quote fields', () => {
    expect(toBackendBridgeDirection('OUT')).toBe('OUT');
    expect(toBackendBridgeDirection('IN')).toBe('IN');
    expect(toBackendBridgeDirection('DEPOSIT')).toBe('OUT');
    expect(toBackendBridgeDirection('WITHDRAW')).toBe('IN');

    const cosmetics = parseCosmeticsProfilePayload(
      JSON.stringify({
        ok: true,
        accountId: 'acct_live',
        equipped: {
          townHallSkin: 'froststone_town_hall',
          watchtowerSkin: 'aurora_spire',
          heroOutfit: 'frost_ranger_outfit',
          nameplate: 'aurora_nameplate',
        },
        ownedIds: ['froststone_town_hall', 'aurora_spire'],
      }),
      'fallback'
    );

    expect(cosmetics?.accountId).toBe('acct_live');
    expect(cosmetics?.townHallSkin).toBe('froststone_town_hall');
    expect(cosmetics?.watchtowerSkin).toBe('aurora_spire');
    expect(cosmetics?.heroOutfit).toBe('frost_ranger_outfit');
    expect(cosmetics?.nameplate).toBe('aurora_nameplate');
    expect(cosmetics?.ownedAssetKeys).toEqual([
      'froststone_town_hall',
      'aurora_spire',
    ]);
    expect(cosmetics?.hasFoundersBundle).toBe(false);

    const outQuote = parseCommodityBridgeQuotePayload(
      JSON.stringify({
        symbol: 'WOOD',
        direction: 'OUT',
        amount: 10,
        feeBps: 0,
        feeMist: '0',
        netAmount: 10,
        pouchBalance: 4,
        sufficientBalance: false,
        royalPassDiscountApplied: true,
      }),
      'WOOD',
      'OUT',
      10
    );

    expect(outQuote?.direction).toBe('OUT');
    expect(outQuote?.pouchBalance).toBe(4);
    expect(outQuote?.sufficientBalance).toBe(false);
    expect(outQuote?.royalPassDiscountApplied).toBe(true);
  });

  test('8. Parses DeepBook v3 pools, L2 order book, and swap quotes accurately', () => {
    const pools = parseDeepBookPoolsPayload(
      JSON.stringify({
        network: 'testnet',
        routerFeeBps: 100,
        pools: [
          {
            poolKey: 'SUI_DBUSDC',
            poolId: '0xpool1',
            baseSymbol: 'SUI',
            quoteSymbol: 'DBUSDC',
            midPrice: '1.25',
            bestBid: 1.24,
            bestAsk: 1.26,
            spreadBps: 160,
            hasLiquidity: true,
            takerFeeBps: 25,
            makerFeeBps: 10,
          },
          {
            poolKey: 'DEEP_SUI',
            poolId: '0xpool2',
            hasLiquidity: false,
          },
        ],
      })
    );

    expect(pools?.network).toBe('testnet');
    expect(pools?.routerFeeBps).toBe(100);
    expect(pools?.pools.length).toBe(2);
    expect(pools?.pools[0]?.midPrice).toBe(1.25);
    expect(pools?.pools[0]?.hasLiquidity).toBe(true);
    expect(pools?.pools[1]?.baseSymbol).toBe('DEEP');
    expect(pools?.pools[1]?.quoteSymbol).toBe('SUI');
    expect(pools?.pools[1]?.hasLiquidity).toBe(false);

    const ob = parseDeepBookOrderBookPayload(
      JSON.stringify({
        poolKey: 'SUI_DBUSDC',
        bids: [
          [1.24, 50],
          { price: '1.23', quantity: '100' },
          [0, 10],
        ],
        asks: [{ price: 1.26, size: 40 }],
        midPrice: 1.25,
        spreadBps: 160,
      }),
      'SUI_DBUSDC'
    );

    expect(ob?.hasLiquidity).toBe(true);
    expect(ob?.bids.length).toBe(2);
    expect(ob?.bids[0]).toEqual({ price: 1.24, quantity: 50 });
    expect(ob?.bids[1]).toEqual({ price: 1.23, quantity: 100 });
    expect(ob?.asks).toEqual([{ price: 1.26, quantity: 40 }]);

    const quote = parseDeepBookSwapQuotePayload(
      JSON.stringify({
        poolKey: 'SUI_DBUSDC',
        side: 'BUY',
        amountIn: 10,
        estimatedOut: 7.85,
        minOut: 7.81,
        routerFeeBps: 100,
        routerFeeAmount: 0.1,
        priceImpactBps: 12,
        slippageBps: 50,
        hasLiquidity: true,
      }),
      'SUI_DBUSDC',
      'BUY'
    );

    expect(quote?.hasLiquidity).toBe(true);
    expect(quote?.routerFeeBps).toBe(100);
    expect(quote?.routerFeeAmount).toBe(0.1);
    expect(quote?.minOut).toBe(7.81);
    expect(quote?.priceImpactBps).toBe(12);
  });
});
