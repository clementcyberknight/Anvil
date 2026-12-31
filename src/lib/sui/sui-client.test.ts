import { describe, expect, test } from 'bun:test';
import { Transaction } from '@mysten/sui/transactions';

import {
  ANVIL_CONTRACT_OBJECTS,
  ANVIL_FEE_DEFAULTS,
  ANVIL_INITIAL_SKUS,
} from '@/constants/sui-contracts';
import { V3_ASSET_BASE_URL } from '@/constants/v3-asset-manifest';
import {
  buildBuybackTransaction,
  buildCommodityWithdrawBurnTransaction,
  buildKioskBuyTransaction,
  buildKioskListTransaction,
  buildPurchaseBundleTransaction,
  buildRedeemVoucherTransaction,
  buildStorePurchaseTransaction,
  computeKioskFeeSplitMist,
  computeStoreFeeSplitMist,
  formatMistToSui,
  formatMistToUsdEstimate,
  getSuiScanObjectUrl,
  getSuiScanTxUrl,
  parseCommodityBalanceValue,
} from '@/lib/sui/sui-client';
import {
  parseStoreCatalogPayload,
  resolveStoreSkuArtUrl,
} from '@/lib/sync/store-catalog';

describe('Sui Store Fee Split & Formatting (Pure Integer MIST)', () => {
  test('1. Enforces exact 15% FeeVault / 85% TreasuryLiquidityPool split with fee + net === gross', () => {
    const cases: readonly {
      readonly grossMist: bigint;
      readonly expectedFee: bigint;
      readonly expectedNet: bigint;
    }[] = [
      { grossMist: 100_000_000n, expectedFee: 15_000_000n, expectedNet: 85_000_000n },
      { grossMist: 250_000_000n, expectedFee: 37_500_000n, expectedNet: 212_500_000n },
      { grossMist: 500_000_000n, expectedFee: 75_000_000n, expectedNet: 425_000_000n },
      { grossMist: 3_000_000_000n, expectedFee: 450_000_000n, expectedNet: 2_550_000_000n },
      { grossMist: 10_000_000_000n, expectedFee: 1_500_000_000n, expectedNet: 8_500_000_000n },
      { grossMist: 1_000_000_001n, expectedFee: 150_000_000n, expectedNet: 850_000_001n },
    ];

    for (const c of cases) {
      const split = computeStoreFeeSplitMist(c.grossMist, ANVIL_FEE_DEFAULTS.storeFeeBps);

      expect(split.feeMist).toBe(c.expectedFee);
      expect(split.netMist).toBe(c.expectedNet);
      expect(split.feeMist + split.netMist).toBe(c.grossMist);
    }
  });

  test('2. Formats MIST to SUI and USD estimate without float drift', () => {
    expect(formatMistToSui(100_000_000n, 2)).toBe('0.10');
    expect(formatMistToSui(250_000_000n, 4)).toBe('0.2500');
    expect(formatMistToSui(3_000_000_000n, 2)).toBe('3.00');
    expect(formatMistToSui(-50_000_000n, 2)).toBe('-0.05');

    expect(formatMistToUsdEstimate(100_000_000n, 0.6)).toBe('~$0.06 est.');
    expect(formatMistToUsdEstimate(3_000_000_000n, 0.6)).toBe('~$1.80 est.');
    expect(formatMistToUsdEstimate(1_000_000n, 0.6)).toBe('<$0.01 est.');
  });

  test('3. Builds valid SuiScan Testnet explorer links', () => {
    expect(getSuiScanTxUrl('ABC123')).toBe('https://suiscan.xyz/testnet/tx/ABC123');
    expect(getSuiScanObjectUrl('0xdeadbeef')).toBe('https://suiscan.xyz/testnet/object/0xdeadbeef');
  });
});

describe('Sui Store PTB Builder', () => {
  const testRecipient = '0x00f2fa01e6eae1c815cf3f190bdfe74bbbdc05f2630704c2feee1c33f56c8f31';

  test('4. Builds purchase_consumable PTB with splitCoins(tx.gas) and 11 args matching anvil_store.move', () => {
    const tx = new Transaction();
    const stewSku = ANVIL_INITIAL_SKUS[0];

    buildStorePurchaseTransaction(tx, {
      skuId: stewSku.skuId,
      kind: stewSku.kind,
      expectedCatalogVersion: ANVIL_CONTRACT_OBJECTS.catalogVersion,
      expectedPriceMist: stewSku.priceMist,
      recipientAddress: testRecipient,
      recipientAccountId: testRecipient,
    });

    const data = tx.getData();

    expect(data.commands.length).toBe(2);
    expect(data.commands[0]?.$kind).toBe('SplitCoins');
    expect(data.commands[0]?.SplitCoins?.coin.$kind).toBe('GasCoin');

    const moveCmd = data.commands[1];

    expect(moveCmd?.$kind).toBe('MoveCall');
    expect(moveCmd?.MoveCall?.package).toBe(ANVIL_CONTRACT_OBJECTS.packageId);
    expect(moveCmd?.MoveCall?.module).toBe('anvil_store');
    expect(moveCmd?.MoveCall?.function).toBe('purchase_consumable');
    expect(moveCmd?.MoveCall?.arguments.length).toBe(11);
  });

  test('5. Builds purchase_pass PTB with 13 args including recipient, account, image_url, clock', () => {
    const tx = new Transaction();
    const passSku = ANVIL_INITIAL_SKUS[3];

    buildStorePurchaseTransaction(tx, {
      skuId: passSku.skuId,
      kind: passSku.kind,
      expectedCatalogVersion: ANVIL_CONTRACT_OBJECTS.catalogVersion,
      expectedPriceMist: passSku.priceMist,
      recipientAddress: testRecipient,
      recipientAccountId: testRecipient,
      imageUrl: 'https://assets.example.com/pass.png',
    });

    const data = tx.getData();
    const moveCmd = data.commands[1];

    expect(moveCmd?.MoveCall?.function).toBe('purchase_pass');
    expect(moveCmd?.MoveCall?.arguments.length).toBe(13);
  });

  test('6. Rejects zero price, empty skuId, and non-positive catalog version', () => {
    expect(() =>
      buildStorePurchaseTransaction(new Transaction(), {
        skuId: '',
        kind: 0,
        expectedCatalogVersion: 9,
        expectedPriceMist: 100_000_000n,
        recipientAddress: testRecipient,
        recipientAccountId: testRecipient,
      })
    ).toThrow('SKU identifier is required');

    expect(() =>
      buildStorePurchaseTransaction(new Transaction(), {
        skuId: 'hearth_stew_pack',
        kind: 0,
        expectedCatalogVersion: 9,
        expectedPriceMist: 0n,
        recipientAddress: testRecipient,
        recipientAccountId: testRecipient,
      })
    ).toThrow('Store purchase price must be positive');

    expect(() =>
      buildStorePurchaseTransaction(new Transaction(), {
        skuId: 'hearth_stew_pack',
        kind: 0,
        expectedCatalogVersion: 0,
        expectedPriceMist: 100_000_000n,
        recipientAddress: testRecipient,
        recipientAccountId: testRecipient,
      })
    ).toThrow('Catalog version must be positive');
  });
});

describe('Store Catalog Boundary Parser', () => {
  test('7. Parses catalog response, preserves Coming Soon gating, blocks non-HTTPS assetUrl, and falls back to R2 manifest art', () => {
    const raw = JSON.stringify({
      catalogVersion: 9,
      storeFeeBps: 1500,
      storePaused: false,
      suiUsdEstimate: 0.65,
      items: [
        {
          skuId: 'hearth_stew_pack',
          title: 'Emergency Hearth & Stew Pack',
          priceMist: '100000000',
          priceSui: '0.10',
          kind: 0,
          active: true,
          assetUrl: 'https://assets.example.com/stew.png',
        },
        {
          skuId: 'war_marshal_crate',
          title: 'War Marshal Ration Crate',
          priceMist: '1000000000',
          priceSui: '1.00',
          kind: 0,
          active: false,
          assetUrl: 'http://insecure.example.com/crate.png',
        },
      ],
    });

    const parsed = parseStoreCatalogPayload(raw);

    expect(parsed.catalogVersion).toBe(9);
    expect(parsed.storeFeeBps).toBe(1500);
    expect(parsed.suiUsdEstimate).toBe(0.65);
    expect(parsed.items.length).toBe(2);

    expect(parsed.items[0]?.active).toBe(true);
    expect(parsed.items[0]?.priceMist).toBe(100_000_000n);
    expect(parsed.items[0]?.assetUrl).toBe('https://assets.example.com/stew.png');

    expect(parsed.items[1]?.active).toBe(false);
    expect(parsed.items[1]?.assetUrl?.startsWith(`${V3_ASSET_BASE_URL}/`)).toBe(true);

    for (const seed of ANVIL_INITIAL_SKUS) {
      const manifestUrl = resolveStoreSkuArtUrl(seed.skuId, seed.assetKey);

      expect(manifestUrl).not.toBeNull();
      expect(manifestUrl?.startsWith(`${V3_ASSET_BASE_URL}/`)).toBe(true);
    }
  });
});

describe('Phase 4 Sui PTB Builders & Commodity Balance Parsing', () => {
  const testAddr =
    '0x00f2fa01e6eae1c815cf3f190bdfe74bbbdc05f2630704c2feee1c33f56c8f31';

  const testObjId =
    '0x1111111111111111111111111111111111111111111111111111111111111111';

  const testKioskId =
    '0x2222222222222222222222222222222222222222222222222222222222222222';

  const testCapId =
    '0x3333333333333333333333333333333333333333333333333333333333333333';

  test('8. Builds purchase_bundle PTB (directly and via kind === 4 dispatch) with 13 args', () => {
    const bundleSku = ANVIL_INITIAL_SKUS[7];
    const txDirect = new Transaction();

    buildPurchaseBundleTransaction(txDirect, {
      skuId: bundleSku.skuId,
      kind: bundleSku.kind,
      expectedCatalogVersion: ANVIL_CONTRACT_OBJECTS.catalogVersion,
      expectedPriceMist: bundleSku.priceMist,
      recipientAddress: testAddr,
      recipientAccountId: testAddr,
      imageUrl: 'https://anvil-cdn.clement.win/founders.png',
    });

    const directMove = txDirect.getData().commands[1];

    expect(directMove?.MoveCall?.module).toBe('anvil_store');
    expect(directMove?.MoveCall?.function).toBe('purchase_bundle');
    expect(directMove?.MoveCall?.arguments.length).toBe(13);

    const txDispatch = new Transaction();

    buildStorePurchaseTransaction(txDispatch, {
      skuId: bundleSku.skuId,
      kind: 4,
      expectedCatalogVersion: ANVIL_CONTRACT_OBJECTS.catalogVersion,
      expectedPriceMist: bundleSku.priceMist,
      recipientAddress: testAddr,
      recipientAccountId: testAddr,
    });

    const dispatchMove = txDispatch.getData().commands[1];

    expect(dispatchMove?.MoveCall?.function).toBe('purchase_bundle');
    expect(dispatchMove?.MoveCall?.arguments.length).toBe(13);
  });

  test('9. Builds anvil_buyback::sell_back_collectible PTB with 8 args matching Move signature', () => {
    const tx = new Transaction();

    buildBuybackTransaction(tx, { collectibleObjectId: testObjId });

    const data = tx.getData();

    expect(data.commands.length).toBe(1);
    expect(data.commands[0]?.MoveCall?.module).toBe('anvil_buyback');
    expect(data.commands[0]?.MoveCall?.function).toBe('sell_back_collectible');
    expect(data.commands[0]?.MoveCall?.arguments.length).toBe(8);

    expect(() =>
      buildBuybackTransaction(new Transaction(), { collectibleObjectId: '  ' })
    ).toThrow('Collectible object ID is required for buyback');
  });

  test('10. Builds Kiosk list PTBs (existing kiosk and first-time kiosk creation)', () => {
    const txExisting = new Transaction();

    buildKioskListTransaction(txExisting, {
      collectibleObjectId: testObjId,
      priceMist: 2_500_000_000n,
      sellerAddress: testAddr,
      kioskId: testKioskId,
      kioskCapId: testCapId,
    });

    expect(txExisting.getData().commands.length).toBe(1);
    expect(txExisting.getData().commands[0]?.MoveCall?.module).toBe('kiosk');
    expect(txExisting.getData().commands[0]?.MoveCall?.function).toBe(
      'place_and_list'
    );
    expect(txExisting.getData().commands[0]?.MoveCall?.arguments.length).toBe(4);

    const txNew = new Transaction();

    buildKioskListTransaction(txNew, {
      collectibleObjectId: testObjId,
      priceMist: 2_500_000_000n,
      sellerAddress: testAddr,
    });

    const cmds = txNew.getData().commands;

    expect(cmds.length).toBe(4);
    expect(cmds[0]?.MoveCall?.function).toBe('new');
    expect(cmds[1]?.MoveCall?.function).toBe('place_and_list');
    expect(cmds[2]?.MoveCall?.function).toBe('public_share_object');
    expect(cmds[3]?.$kind).toBe('TransferObjects');
  });

  test('11. Builds anvil_kiosk_market::purchase_collectible PTB with 7 args and exact 10% fee split', () => {
    const feeSplit = computeKioskFeeSplitMist(2_000_000_000n);

    expect(feeSplit.feeMist).toBe(200_000_000n);
    expect(feeSplit.totalBuyerMist).toBe(2_200_000_000n);

    const tx = new Transaction();

    buildKioskBuyTransaction(tx, {
      kioskId: testKioskId,
      itemId: testObjId,
      listedPriceMist: 2_000_000_000n,
    });

    const cmds = tx.getData().commands;

    expect(cmds.length).toBe(2);
    expect(cmds[0]?.$kind).toBe('SplitCoins');
    expect(cmds[1]?.MoveCall?.module).toBe('anvil_kiosk_market');
    expect(cmds[1]?.MoveCall?.function).toBe('purchase_collectible');
    expect(cmds[1]?.MoveCall?.arguments.length).toBe(7);
  });

  test('12. Parses commodity coin balances safely', () => {
    expect(parseCommodityBalanceValue('42')).toBe(42n);
    expect(parseCommodityBalanceValue(100)).toBe(100n);
    expect(parseCommodityBalanceValue('-5')).toBe(0n);
    expect(parseCommodityBalanceValue('not-a-number')).toBe(0n);
    expect(parseCommodityBalanceValue(undefined)).toBe(0n);
  });

  test('13. Builds anvil_commodity::withdraw_burn<T> PTB with exact typeArguments and 6 args', () => {
    const txSingle = new Transaction();

    buildCommodityWithdrawBurnTransaction(txSingle, {
      symbol: 'trout',
      amount: 10n,
      accountId: testAddr,
      feePaymentMist: 500_000n,
      tokenCoinObjectIds: [testObjId],
    });

    const singleCmds = txSingle.getData().commands;

    expect(singleCmds.length).toBe(3);
    expect(singleCmds[0]?.$kind).toBe('SplitCoins');
    expect(singleCmds[1]?.$kind).toBe('SplitCoins');
    expect(singleCmds[2]?.MoveCall?.module).toBe('anvil_commodity');
    expect(singleCmds[2]?.MoveCall?.function).toBe('withdraw_burn');
    expect(singleCmds[2]?.MoveCall?.typeArguments).toEqual([
      `${ANVIL_CONTRACT_OBJECTS.packageId}::anvil_commodity::LAKE_TROUT`,
    ]);
    expect(singleCmds[2]?.MoveCall?.arguments.length).toBe(6);

    const txMulti = new Transaction();

    buildCommodityWithdrawBurnTransaction(txMulti, {
      symbol: 'IRON',
      amount: 25n,
      accountId: testAddr,
      feePaymentMist: 0n,
      tokenCoinObjectIds: [testObjId, testKioskId],
    });

    const multiCmds = txMulti.getData().commands;

    expect(multiCmds.length).toBe(4);
    expect(multiCmds[0]?.$kind).toBe('MergeCoins');
    expect(multiCmds[3]?.MoveCall?.typeArguments).toEqual([
      `${ANVIL_CONTRACT_OBJECTS.packageId}::anvil_commodity::IRON_ORE`,
    ]);

    expect(() =>
      buildCommodityWithdrawBurnTransaction(new Transaction(), {
        symbol: 'GOLD',
        amount: 1n,
        accountId: testAddr,
        feePaymentMist: 0n,
        tokenCoinObjectIds: [testObjId],
      })
    ).toThrow('Unsupported commodity symbol');

    expect(() =>
      buildCommodityWithdrawBurnTransaction(new Transaction(), {
        symbol: 'WOOD',
        amount: 0n,
        accountId: testAddr,
        feePaymentMist: 0n,
        tokenCoinObjectIds: [testObjId],
      })
    ).toThrow('Commodity burn amount must be a positive integer');

    expect(() =>
      buildCommodityWithdrawBurnTransaction(new Transaction(), {
        symbol: 'WOOD',
        amount: 5n,
        accountId: testAddr,
        feePaymentMist: 0n,
        tokenCoinObjectIds: [],
      })
    ).toThrow('No on-chain WOOD coin objects provided');
  });

  test('14. Builds anvil_achievements::redeem_voucher_for_sui PTB with 2 args', () => {
    const tx = new Transaction();

    buildRedeemVoucherTransaction(tx, { voucherObjectId: testObjId });

    const data = tx.getData();

    expect(data.commands.length).toBe(1);
    expect(data.commands[0]?.MoveCall?.package).toBe(
      ANVIL_CONTRACT_OBJECTS.packageId
    );
    expect(data.commands[0]?.MoveCall?.module).toBe('anvil_achievements');
    expect(data.commands[0]?.MoveCall?.function).toBe('redeem_voucher_for_sui');
    expect(data.commands[0]?.MoveCall?.arguments.length).toBe(2);

    expect(() =>
      buildRedeemVoucherTransaction(new Transaction(), { voucherObjectId: '  ' })
    ).toThrow('Reward voucher object ID is required');
  });
});
