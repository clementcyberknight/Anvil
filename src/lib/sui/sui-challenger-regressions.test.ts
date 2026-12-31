import { describe, expect, test } from 'bun:test';
import { Transaction } from '@mysten/sui/transactions';

import {
  ANVIL_CONTRACT_OBJECTS,
  ANVIL_INITIAL_SKUS,
} from '@/constants/sui-contracts';
import {
  buildStorePurchaseTransaction,
  computeStoreFeeSplitMist,
  formatMistToSui,
  formatMistToUsdEstimate,
} from '@/lib/sui/sui-client';
import {
  parseMistBigInt,
  parseNonNegativeNum,
  parseStoreCatalogPayload,
} from '@/lib/sync/store-catalog';

const TEST_RECIPIENT =
  '0x00f2fa01e6eae1c815cf3f190bdfe74bbbdc05f2630704c2feee1c33f56c8f31';

describe('Sui Client & Store Catalog Boundary Regressions (Gate 2)', () => {
  test('1. Builds purchase_collectible (kind=3, 15 args) and purchase_bundle (kind=4, 13 args) PTBs matching anvil_store.move', () => {
    const collectibleTx = new Transaction();

    buildStorePurchaseTransaction(collectibleTx, {
      skuId: 'golden_bear_town_hall',
      kind: 3,
      expectedCatalogVersion: ANVIL_CONTRACT_OBJECTS.catalogVersion,
      expectedPriceMist: 1_000_000_000n,
      recipientAddress: TEST_RECIPIENT,
      recipientAccountId: TEST_RECIPIENT,
      title: 'Golden Bear Town Hall',
      series: 'Founders',
      imageUrl: 'https://anvil-cdn.clement.win/01_founder/golden_bear_town_hall/golden_bear_town_hall_card_1024.webp',
    });

    const collectibleData = collectibleTx.getData();

    expect(collectibleData.commands.length).toBe(2);
    expect(collectibleData.commands[1]?.MoveCall?.module).toBe('anvil_store');
    expect(collectibleData.commands[1]?.MoveCall?.function).toBe('purchase_collectible');
    expect(collectibleData.commands[1]?.MoveCall?.arguments.length).toBe(15);

    const bundleTx = new Transaction();
    const bundleSku = ANVIL_INITIAL_SKUS[7];

    buildStorePurchaseTransaction(bundleTx, {
      skuId: bundleSku.skuId,
      kind: bundleSku.kind,
      expectedCatalogVersion: ANVIL_CONTRACT_OBJECTS.catalogVersion,
      expectedPriceMist: bundleSku.priceMist,
      recipientAddress: TEST_RECIPIENT,
      recipientAccountId: TEST_RECIPIENT,
      imageUrl: 'https://anvil-cdn.clement.win/04_store/founders_golden_citadel/founders_golden_citadel_1024x1280.png',
    });

    const bundleData = bundleTx.getData();

    expect(bundleData.commands.length).toBe(2);
    expect(bundleData.commands[1]?.MoveCall?.module).toBe('anvil_store');
    expect(bundleData.commands[1]?.MoveCall?.function).toBe('purchase_bundle');
    expect(bundleData.commands[1]?.MoveCall?.arguments.length).toBe(13);
  });

  test('2. computeStoreFeeSplitMist and formatMistToSui handle NaN/Infinity without throwing RangeError', () => {
    const nanSplit = computeStoreFeeSplitMist(100_000_000n, Number.NaN);

    expect(nanSplit.feeMist + nanSplit.netMist).toBe(100_000_000n);
    expect(nanSplit.feeBps).toBeGreaterThanOrEqual(0);
    expect(nanSplit.feeBps).toBeLessThanOrEqual(10_000);

    const infSplit = computeStoreFeeSplitMist(100_000_000n, Number.POSITIVE_INFINITY);

    expect(infSplit.feeMist + infSplit.netMist).toBe(100_000_000n);
    expect(infSplit.feeBps).toBe(10_000);

    expect(formatMistToSui(100_000_000n, Number.NaN)).toBe('0.10');
    expect(formatMistToUsdEstimate(100_000_000n, Number.NaN)).toBe('~$0.00 est.');
  });

  test('3. parseMistBigInt and parseNonNegativeNum fall back cleanly on empty or whitespace strings', () => {
    expect(parseMistBigInt('', 100_000_000n)).toBe(100_000_000n);
    expect(parseMistBigInt('   ', 250_000_000n)).toBe(250_000_000n);
    expect(parseMistBigInt('-1', 100_000_000n)).toBe(100_000_000n);

    expect(parseNonNegativeNum('', 9)).toBe(9);
    expect(parseNonNegativeNum('   ', 1500)).toBe(1500);
    expect(parseNonNegativeNum(Number.NaN, 1500)).toBe(1500);
  });

  test('4. parseStoreCatalogPayload rejects empty string numbers and tolerates null JSON root or null array entries', () => {
    const withEmptyStrings = parseStoreCatalogPayload(
      JSON.stringify({
        catalogVersion: '',
        storeFeeBps: '   ',
        items: [
          {
            skuId: 'hearth_stew_pack',
            priceMist: '',
            active: true,
          },
        ],
      })
    );

    expect(withEmptyStrings.catalogVersion).toBe(ANVIL_CONTRACT_OBJECTS.catalogVersion);
    expect(withEmptyStrings.storeFeeBps).toBe(1500);
    expect(withEmptyStrings.items[0]?.priceMist).toBe(100_000_000n);
    expect(withEmptyStrings.items[0]?.feeBps).toBe(1500);

    const withNullItem = parseStoreCatalogPayload(
      JSON.stringify({
        catalogVersion: 9,
        items: [
          null,
          {
            skuId: 'hearth_stew_pack',
            priceMist: '100000000',
            active: true,
          },
        ],
      })
    );

    expect(withNullItem.items.length).toBe(1);
    expect(withNullItem.items[0]?.skuId).toBe('hearth_stew_pack');

    const withNullRoot = parseStoreCatalogPayload('null');

    expect(withNullRoot.items).toEqual([]);
  });
});
