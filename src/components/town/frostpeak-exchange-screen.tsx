import { FlashList } from '@shopify/flash-list';
import * as Haptics from 'expo-haptics';
import { Image } from 'expo-image';
import { useIsFocused } from 'expo-router/react-navigation';
import { SymbolView } from 'expo-symbols';
import * as WebBrowser from 'expo-web-browser';
import { useEffect, useState } from 'react';
import {
  ActivityIndicator,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { WOOD_THEME } from '@/components/town/wood-theme';
import {
  ANVIL_COLLECTIBLE_CATALOG,
  ANVIL_COMMODITY_DISPLAY,
  TREASURY_EMBLEM_URLS,
  type CollectibleCatalogSeed,
  type CommodityDisplayMeta,
} from '@/constants/phase4-catalog';
import {
  ANVIL_COMMODITY_BRIDGES,
  ANVIL_CONTRACT_OBJECTS,
  ANVIL_DEEPBOOK_TESTNET,
  ANVIL_FEE_DEFAULTS,
  type AnvilDeepBookPoolDefinition,
} from '@/constants/sui-contracts';
import { sessionStorage } from '@/lib/storage';
import {
  ensureLocalSuiWallet,
  formatShortSuiAddress,
  type LocalSuiWalletSummary,
  signAndExecuteSuiTransaction,
} from '@/lib/sui-wallet';
import {
  buildCommodityWithdrawBurnTransaction,
  buildDeepBookLimitOrderWithWrapperTransaction,
  buildDeepBookSwapWithRouterFeeTransaction,
  buildKioskBuyTransaction,
  buildKioskListTransaction,
  computeKioskFeeSplitMist,
  computeOrderWrapperFeeMist,
  fetchCommodityBalances,
  fetchCommodityCoins,
  fetchOwnedAnvilAssets,
  formatMistToSui,
  getSuiScanObjectUrl,
  getSuiScanTxUrl,
  MIST_PER_SUI,
  parseDecimalToRawUnits,
  scaleDeepBookLimitPriceRaw,
  type CommodityBalanceSnapshot,
  type OwnedAnvilAsset,
} from '@/lib/sui/sui-client';
import {
  executeCommodityBridgeInRpc,
  executeCommodityBridgeOutRpc,
  fetchDeepBookOrderBook,
  fetchDeepBookPools,
  fetchDeepBookSwapQuote,
  fetchExchangeOverview,
  fetchKioskListings,
  fetchTreasuryTransparency,
  requestCommodityBridgeQuote,
  type CommodityBridgeDirection,
  type CommodityBridgeQuotePayload,
  type DeepBookOrderBookPayload,
  type DeepBookPoolSummary,
  type DeepBookSwapQuotePayload,
  type DeepBookSwapSide,
  type ExchangeCommodityOverview,
  type ExchangeOverviewPayload,
  type KioskListingRecord,
  type TreasuryTransparencyPayload,
} from '@/lib/sync/phase4-sync';

type ExchangeTab = 'COMMODITIES' | 'DEEPBOOK' | 'KIOSK' | 'TREASURY';

type DeepBookTradeMode = 'SWAP' | 'LIMIT';

type TxPhase = 'idle' | 'signing' | 'pending_chain' | 'confirmed' | 'failed';

function resolveDeepBookPoolDefinition(
  poolKey: string
): AnvilDeepBookPoolDefinition | null {
  switch (poolKey.trim().toUpperCase()) {
    case 'SUI_DBUSDC':
      return ANVIL_DEEPBOOK_TESTNET.pools.SUI_DBUSDC;
    case 'DEEP_SUI':
      return ANVIL_DEEPBOOK_TESTNET.pools.DEEP_SUI;
    case 'DEEP_DBUSDC':
      return ANVIL_DEEPBOOK_TESTNET.pools.DEEP_DBUSDC;
    default:
      return null;
  }
}

function isSuiAssetType(coinType: string): boolean {
  const lower = coinType.trim().toLowerCase();

  return (
    lower === '0x2::sui::sui' ||
    lower === ANVIL_DEEPBOOK_TESTNET.suiCoinType.toLowerCase() ||
    lower.endsWith('::sui::sui')
  );
}

type BridgeExecPhase =
  | 'idle'
  | 'signing'
  | 'pending_chain'
  | 'verifying'
  | 'confirmed'
  | 'failed';

type ExchangeListRow =
  | {
      readonly rowKind: 'COMMODITY';
      readonly key: string;
      readonly meta: CommodityDisplayMeta;
      readonly balance: CommodityBalanceSnapshot | null;
      readonly overview: ExchangeCommodityOverview | null;
    }
  | {
      readonly rowKind: 'DEEPBOOK_NOTICE';
      readonly key: string;
      readonly message: string;
    }
  | {
      readonly rowKind: 'DEEPBOOK_POOL';
      readonly key: string;
      readonly pool: DeepBookPoolSummary;
      readonly selected: boolean;
    }
  | {
      readonly rowKind: 'DEEPBOOK_ORDERBOOK';
      readonly key: string;
      readonly poolKey: string;
      readonly orderBook: DeepBookOrderBookPayload | null;
      readonly loading: boolean;
      readonly error: string | null;
    }
  | {
      readonly rowKind: 'LIST_OWNED_BTN';
      readonly key: string;
    }
  | {
      readonly rowKind: 'KIOSK_ITEM';
      readonly key: string;
      readonly seed: CollectibleCatalogSeed;
      readonly floorMist: bigint | null;
      readonly activeListing: KioskListingRecord | null;
    }
  | {
      readonly rowKind: 'TREASURY_POOL';
      readonly key: string;
      readonly title: string;
      readonly subtitle: string;
      readonly emblemUrl: string;
      readonly objectId: string;
      readonly balanceMist: bigint;
      readonly inflowsMist: bigint;
      readonly outflowsMist: bigint;
      readonly loaded: boolean;
    }
  | {
      readonly rowKind: 'TREASURY_POLICY';
      readonly key: string;
    };

function parseWholePositiveInt(raw: string): number {
  const cleaned = raw.trim();

  if (cleaned.length === 0 || !/^\d+$/.test(cleaned)) {
    return 0;
  }

  const num = Number(cleaned);

  if (!Number.isSafeInteger(num) || num <= 0) {
    return 0;
  }

  return num;
}

function parseSuiInputToMist(raw: string): bigint {
  const cleaned = raw.trim();

  if (!/^\d+(\.\d{1,9})?$/.test(cleaned)) {
    return 0n;
  }

  const parts = cleaned.split('.');
  const wholePart = BigInt(parts[0] ?? '0');
  const fracRaw = (parts[1] ?? '').padEnd(9, '0');
  const fracPart = BigInt(fracRaw);

  return wholePart * MIST_PER_SUI + fracPart;
}

function triggerHapticSuccess(): void {
  if (process.env.EXPO_OS === 'web') {
    return;
  }

  void Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);
}

export function FrostpeakExchangeScreen() {
  const insets = useSafeAreaInsets();
  const [activeTab, setActiveTab] = useState<ExchangeTab>('COMMODITIES');
  const [wallet, setWallet] = useState<LocalSuiWalletSummary | null>(null);

  const [commodityBalances, setCommodityBalances] = useState<
    readonly CommodityBalanceSnapshot[]
  >([]);

  const [overview, setOverview] = useState<ExchangeOverviewPayload | null>(null);

  const [kioskListings, setKioskListings] = useState<
    readonly KioskListingRecord[]
  >([]);

  const [floorsByKey, setFloorsByKey] = useState<
    readonly { readonly assetKey: string; readonly floorMist: bigint }[]
  >([]);

  const [treasury, setTreasury] =
    useState<TreasuryTransparencyPayload | null>(null);

  const [ownedCollectibles, setOwnedCollectibles] = useState<
    readonly OwnedAnvilAsset[]
  >([]);

  const [isInitialLoading, setIsInitialLoading] = useState<boolean>(true);
  const [isRefreshing, setIsRefreshing] = useState<boolean>(false);
  const [bannerError, setBannerError] = useState<string | null>(null);

  const [bridgeSymbol, setBridgeSymbol] = useState<string | null>(null);

  const [bridgeDirection, setBridgeDirection] =
    useState<CommodityBridgeDirection>('IN');

  const [bridgeAmountText, setBridgeAmountText] = useState<string>('10');
  const [bridgeQuoteLoading, setBridgeQuoteLoading] = useState<boolean>(false);

  const [bridgeQuote, setBridgeQuote] =
    useState<CommodityBridgeQuotePayload | null>(null);

  const [bridgePhase, setBridgePhase] = useState<BridgeExecPhase>('idle');
  const [bridgeTxDigest, setBridgeTxDigest] = useState<string | null>(null);
  const [bridgeError, setBridgeError] = useState<string | null>(null);
  const [bridgeSuccessMsg, setBridgeSuccessMsg] = useState<string | null>(null);

  const [deepBookPools, setDeepBookPools] = useState<
    readonly DeepBookPoolSummary[]
  >([]);

  const [deepBookWarning, setDeepBookWarning] = useState<string | null>(null);
  const [deepBookError, setDeepBookError] = useState<string | null>(null);

  const [selectedPoolKey, setSelectedPoolKey] =
    useState<string>('SUI_DBUSDC');

  const [orderBook, setOrderBook] = useState<DeepBookOrderBookPayload | null>(
    null
  );

  const [orderBookLoading, setOrderBookLoading] = useState<boolean>(false);
  const [orderBookError, setOrderBookError] = useState<string | null>(null);

  const [swapSheetPool, setSwapSheetPool] =
    useState<DeepBookPoolSummary | null>(null);

  const [deepBookTradeMode, setDeepBookTradeMode] =
    useState<DeepBookTradeMode>('SWAP');

  const [swapSide, setSwapSide] = useState<DeepBookSwapSide>('BUY');
  const [swapAmountText, setSwapAmountText] = useState<string>('1');
  const [swapQuoteLoading, setSwapQuoteLoading] = useState<boolean>(false);

  const [swapQuote, setSwapQuote] =
    useState<DeepBookSwapQuotePayload | null>(null);

  const [swapQuoteError, setSwapQuoteError] = useState<string | null>(null);
  const [swapExecPhase, setSwapExecPhase] = useState<TxPhase>('idle');
  const [swapTxDigest, setSwapTxDigest] = useState<string | null>(null);
  const [swapExecError, setSwapExecError] = useState<string | null>(null);

  const [limitIsBid, setLimitIsBid] = useState<boolean>(false);
  const [limitPriceText, setLimitPriceText] = useState<string>('1.0');
  const [limitQtyText, setLimitQtyText] = useState<string>('1');
  const [limitExecPhase, setLimitExecPhase] = useState<TxPhase>('idle');
  const [limitTxDigest, setLimitTxDigest] = useState<string | null>(null);
  const [limitExecError, setLimitExecError] = useState<string | null>(null);

  const [buyListing, setBuyListing] = useState<KioskListingRecord | null>(null);
  const [buyPhase, setBuyPhase] = useState<TxPhase>('idle');
  const [buyTxDigest, setBuyTxDigest] = useState<string | null>(null);
  const [buyError, setBuyError] = useState<string | null>(null);

  const [listSheetOpen, setListSheetOpen] = useState<boolean>(false);

  const [selectedListAsset, setSelectedListAsset] =
    useState<OwnedAnvilAsset | null>(null);

  const [listPriceText, setListPriceText] = useState<string>('2.5');
  const [listPhase, setListPhase] = useState<TxPhase>('idle');
  const [listTxDigest, setListTxDigest] = useState<string | null>(null);
  const [listError, setListError] = useState<string | null>(null);

  const loadExchangeState = async (showSpinner: boolean): Promise<void> => {
    if (showSpinner) {
      setIsRefreshing(true);
    }

    setBannerError(null);

    try {
      const walletSummary = await ensureLocalSuiWallet();

      setWallet(walletSummary);

      const [balRes, ovRes, kioskRes, trRes, assetsRes, dbPoolsRes] =
        await Promise.allSettled([
          fetchCommodityBalances(walletSummary.suiAddress),
          fetchExchangeOverview(),
          fetchKioskListings(),
          fetchTreasuryTransparency(),
          fetchOwnedAnvilAssets(walletSummary.suiAddress),
          fetchDeepBookPools(),
        ]);

      const issues: string[] = [];

      if (balRes.status === 'fulfilled') {
        setCommodityBalances(balRes.value);
      } else {
        issues.push('Could not load commodity balances.');
      }

      if (ovRes.status === 'fulfilled' && ovRes.value.ok) {
        setOverview(ovRes.value.data);
      } else if (ovRes.status === 'fulfilled' && !ovRes.value.ok) {
        issues.push(ovRes.value.error);
      }

      if (kioskRes.status === 'fulfilled' && kioskRes.value.ok) {
        setKioskListings(kioskRes.value.data.listings);
        setFloorsByKey(kioskRes.value.data.floorByAssetKey);
      }

      if (trRes.status === 'fulfilled' && trRes.value.ok) {
        setTreasury(trRes.value.data);
      }

      if (assetsRes.status === 'fulfilled') {
        const collectibles: OwnedAnvilAsset[] = [];

        for (const asset of assetsRes.value) {
          if (asset.assetKind === 'COLLECTIBLE') {
            collectibles.push(asset);
          }
        }

        setOwnedCollectibles(collectibles);
      }

      if (dbPoolsRes.status === 'fulfilled' && dbPoolsRes.value.ok) {
        setDeepBookPools(dbPoolsRes.value.data.pools);
        setDeepBookWarning(dbPoolsRes.value.data.warning);
        setDeepBookError(null);
      } else if (dbPoolsRes.status === 'fulfilled' && !dbPoolsRes.value.ok) {
        setDeepBookError(dbPoolsRes.value.error);
      } else {
        setDeepBookError('Market pools are currently unreachable.');
      }

      setBannerError(issues.length > 0 ? issues[0] : null);
    } catch (err) {
      setBannerError(
        err instanceof Error
          ? err.message
          : 'Could not load Frostpeak Exchange.'
      );
    } finally {
      setIsInitialLoading(false);
      setIsRefreshing(false);
    }
  };

  const isFocused = useIsFocused();

  useEffect(() => {
    if (!isFocused) {
      return;
    }

    let cancelled = false;

    const runInitial = async (): Promise<void> => {
      try {
        const walletSummary = await ensureLocalSuiWallet();

        if (cancelled) {
          return;
        }

        setWallet(walletSummary);

        const [balRes, ovRes, kioskRes, trRes, assetsRes, dbPoolsRes] =
          await Promise.allSettled([
            fetchCommodityBalances(walletSummary.suiAddress),
            fetchExchangeOverview(),
            fetchKioskListings(),
            fetchTreasuryTransparency(),
            fetchOwnedAnvilAssets(walletSummary.suiAddress),
            fetchDeepBookPools(),
          ]);

        if (cancelled) {
          return;
        }

        const issues: string[] = [];

        if (balRes.status === 'fulfilled') {
          setCommodityBalances(balRes.value);
        } else {
          issues.push('Could not load commodity balances.');
        }

        if (ovRes.status === 'fulfilled' && ovRes.value.ok) {
          setOverview(ovRes.value.data);
        } else if (ovRes.status === 'fulfilled' && !ovRes.value.ok) {
          issues.push(ovRes.value.error);
        }

        if (kioskRes.status === 'fulfilled' && kioskRes.value.ok) {
          setKioskListings(kioskRes.value.data.listings);
          setFloorsByKey(kioskRes.value.data.floorByAssetKey);
        }

        if (trRes.status === 'fulfilled' && trRes.value.ok) {
          setTreasury(trRes.value.data);
        }

        if (assetsRes.status === 'fulfilled') {
          const collectibles: OwnedAnvilAsset[] = [];

          for (const asset of assetsRes.value) {
            if (asset.assetKind === 'COLLECTIBLE') {
              collectibles.push(asset);
            }
          }

          setOwnedCollectibles(collectibles);
        }

        if (dbPoolsRes.status === 'fulfilled' && dbPoolsRes.value.ok) {
          setDeepBookPools(dbPoolsRes.value.data.pools);
          setDeepBookWarning(dbPoolsRes.value.data.warning);
          setDeepBookError(null);
        } else if (dbPoolsRes.status === 'fulfilled' && !dbPoolsRes.value.ok) {
          setDeepBookError(dbPoolsRes.value.error);
        } else {
          setDeepBookError('Market pools are currently unreachable.');
        }

        setBannerError(issues.length > 0 ? issues[0] : null);
      } catch (err) {
        if (!cancelled) {
          setBannerError(
            err instanceof Error
              ? err.message
              : 'Could not load Frostpeak Exchange.'
          );
        }
      } finally {
        if (!cancelled) {
          setIsInitialLoading(false);
        }
      }
    };

    void runInitial();

    return () => {
      cancelled = true;
    };
  }, [isFocused]);

  const handleLoadOrderBook = async (poolKey: string): Promise<void> => {
    setSelectedPoolKey(poolKey);
    setOrderBookLoading(true);
    setOrderBookError(null);

    const res = await fetchDeepBookOrderBook(poolKey);

    setOrderBookLoading(false);

    if (res.ok) {
      setOrderBook(res.data);

      return;
    }

    setOrderBook(null);
    setOrderBookError(res.error);
  };

  useEffect(() => {
    if (activeTab !== 'DEEPBOOK') {
      return;
    }

    let cancelled = false;

    const loadBook = async (): Promise<void> => {
      setOrderBookLoading(true);
      setOrderBookError(null);

      const res = await fetchDeepBookOrderBook(selectedPoolKey);

      if (cancelled) {
        return;
      }

      setOrderBookLoading(false);

      if (res.ok) {
        setOrderBook(res.data);

        return;
      }

      setOrderBook(null);
      setOrderBookError(res.error);
    };

    void loadBook();

    return () => {
      cancelled = true;
    };
  }, [activeTab, selectedPoolKey]);

  const handleOpenDeepBookTradeSheet = (
    pool: DeepBookPoolSummary,
    mode: DeepBookTradeMode
  ): void => {
    setSwapSheetPool(pool);
    setDeepBookTradeMode(mode);
    setSwapSide(pool.baseSymbol === 'SUI' ? 'SELL' : 'BUY');
    setSwapQuote(null);
    setSwapQuoteError(null);
    setSwapExecPhase('idle');
    setSwapTxDigest(null);
    setSwapExecError(null);

    const refPrice = pool.midPrice ?? pool.bestBid ?? pool.bestAsk;

    setLimitIsBid(pool.quoteSymbol === 'SUI');
    setLimitPriceText(refPrice !== null && refPrice > 0 ? refPrice.toFixed(4) : '1.0');
    setLimitQtyText('1');
    setLimitExecPhase('idle');
    setLimitTxDigest(null);
    setLimitExecError(null);
  };

  const handleRequestSwapQuote = async (): Promise<void> => {
    if (swapSheetPool === null) {
      return;
    }

    const amount = Number(swapAmountText.trim());

    if (!Number.isFinite(amount) || amount <= 0) {
      setSwapQuoteError('Enter a positive numeric swap amount.');

      return;
    }

    setSwapQuoteLoading(true);
    setSwapQuoteError(null);
    setSwapQuote(null);

    const res = await fetchDeepBookSwapQuote(
      swapSheetPool.poolKey,
      swapSide,
      amount
    );

    setSwapQuoteLoading(false);

    if (res.ok) {
      setSwapQuote(res.data);

      return;
    }

    setSwapQuoteError(res.error);
  };

  const handleExecuteDeepBookSwap = async (): Promise<void> => {
    if (swapSheetPool === null || wallet === null) {
      return;
    }

    const poolDef = resolveDeepBookPoolDefinition(swapSheetPool.poolKey);

    if (poolDef === null) {
      setSwapExecPhase('failed');
      setSwapExecError(`Unsupported DeepBook pool: ${swapSheetPool.poolKey}`);

      return;
    }

    const direction = swapSide === 'SELL' ? 'BASE_TO_QUOTE' : 'QUOTE_TO_BASE';

    const inputDecimals =
      direction === 'BASE_TO_QUOTE'
        ? poolDef.baseDecimals
        : poolDef.quoteDecimals;

    const outputDecimals =
      direction === 'BASE_TO_QUOTE'
        ? poolDef.quoteDecimals
        : poolDef.baseDecimals;

    const inputCoinType =
      direction === 'BASE_TO_QUOTE'
        ? poolDef.baseCoinType
        : poolDef.quoteCoinType;

    const inputSymbol =
      direction === 'BASE_TO_QUOTE'
        ? poolDef.baseSymbol
        : poolDef.quoteSymbol;

    const inputAmountRaw = parseDecimalToRawUnits(
      swapAmountText,
      inputDecimals
    );

    if (inputAmountRaw <= 0n) {
      setSwapExecPhase('failed');
      setSwapExecError(`Enter a positive ${inputSymbol} amount to swap.`);

      return;
    }

    const minOutRaw =
      swapQuote !== null && swapQuote.minOut > 0
        ? parseDecimalToRawUnits(
            swapQuote.minOut.toFixed(outputDecimals),
            outputDecimals
          )
        : 0n;

    setSwapExecError(null);
    setSwapTxDigest(null);
    setSwapExecPhase('signing');

    try {
      let inputCoinObjectIds: readonly string[] | undefined;

      if (!isSuiAssetType(inputCoinType)) {
        const coins = await fetchCommodityCoins(
          wallet.suiAddress,
          inputCoinType
        );

        let totalAvailable = 0n;
        const ids: string[] = [];

        for (const coin of coins) {
          if (coin.balance > 0n) {
            totalAvailable += coin.balance;
            ids.push(coin.objectId);
          }
        }

        if (ids.length === 0 || totalAvailable < inputAmountRaw) {
          setSwapExecPhase('failed');
          setSwapExecError(
            `Insufficient ${inputSymbol} balance for this swap.`
          );

          return;
        }

        inputCoinObjectIds = ids;
      }

      setSwapExecPhase('pending_chain');

      const execRes = await signAndExecuteSuiTransaction({
        buildTx: (tx, senderAddress) => {
          buildDeepBookSwapWithRouterFeeTransaction(tx, {
            poolId: poolDef.poolId,
            pair: poolDef.poolKey,
            baseCoinType: poolDef.baseCoinType,
            quoteCoinType: poolDef.quoteCoinType,
            direction,
            inputAmountRaw,
            minOutRaw,
            senderAddress,
            inputCoinObjectIds,
          });
        },
        waitForFinality: true,
      });

      if (execRes.txDigest.length > 0) {
        setSwapTxDigest(execRes.txDigest);
      }

      if (execRes.error !== null) {
        setSwapExecPhase('failed');
        setSwapExecError(execRes.error);

        return;
      }

      setSwapExecPhase('confirmed');
      triggerHapticSuccess();
      void loadExchangeState(false);
      void handleLoadOrderBook(poolDef.poolKey);
    } catch (err) {
      setSwapExecPhase('failed');
      setSwapExecError(
        err instanceof Error
          ? err.message
          : 'Could not complete Market Swap.'
      );
    }
  };

  const handleExecuteDeepBookLimitOrder = async (): Promise<void> => {
    if (swapSheetPool === null || wallet === null) {
      return;
    }

    const poolDef = resolveDeepBookPoolDefinition(swapSheetPool.poolKey);

    if (poolDef === null) {
      setLimitExecPhase('failed');
      setLimitExecError(`Unsupported DeepBook pool: ${swapSheetPool.poolKey}`);

      return;
    }

    const priceRaw = scaleDeepBookLimitPriceRaw(
      limitPriceText,
      poolDef.baseDecimals,
      poolDef.quoteDecimals
    );

    const quantityRaw = parseDecimalToRawUnits(
      limitQtyText,
      poolDef.baseDecimals
    );

    if (priceRaw <= 0n) {
      setLimitExecPhase('failed');
      setLimitExecError('Enter a positive limit price.');

      return;
    }

    if (quantityRaw <= 0n) {
      setLimitExecPhase('failed');
      setLimitExecError(`Enter a positive ${poolDef.baseSymbol} quantity.`);

      return;
    }

    const quoteProduct = quantityRaw * priceRaw;

    const quoteRequiredRaw =
      quoteProduct / ANVIL_DEEPBOOK_TESTNET.floatScalar +
      (quoteProduct % ANVIL_DEEPBOOK_TESTNET.floatScalar > 0n ? 1n : 0n);

    const depositAmountRaw = limitIsBid ? quoteRequiredRaw : quantityRaw;

    const depositCoinType = limitIsBid
      ? poolDef.quoteCoinType
      : poolDef.baseCoinType;

    const depositSymbol = limitIsBid ? poolDef.quoteSymbol : poolDef.baseSymbol;

    if (depositAmountRaw <= 0n) {
      setLimitExecPhase('failed');
      setLimitExecError('Calculated order collateral must be positive.');

      return;
    }

    let notionalMist = 100_000_000n;

    if (poolDef.baseSymbol === 'SUI') {
      notionalMist = quantityRaw;
    } else if (poolDef.quoteSymbol === 'SUI' && quoteRequiredRaw > 0n) {
      notionalMist = quoteRequiredRaw;
    }

    setLimitExecError(null);
    setLimitTxDigest(null);
    setLimitExecPhase('signing');

    try {
      let depositCoinObjectIds: readonly string[] | undefined;

      if (!isSuiAssetType(depositCoinType)) {
        const coins = await fetchCommodityCoins(
          wallet.suiAddress,
          depositCoinType
        );

        let totalAvailable = 0n;
        const ids: string[] = [];

        for (const coin of coins) {
          if (coin.balance > 0n) {
            totalAvailable += coin.balance;
            ids.push(coin.objectId);
          }
        }

        if (ids.length === 0 || totalAvailable < depositAmountRaw) {
          setLimitExecPhase('failed');
          setLimitExecError(
            `Insufficient ${depositSymbol} balance for this limit order.`
          );

          return;
        }

        depositCoinObjectIds = ids;
      }

      const clientOrderId = BigInt(Date.now());

      setLimitExecPhase('pending_chain');

      const execRes = await signAndExecuteSuiTransaction({
        buildTx: (tx, senderAddress) => {
          buildDeepBookLimitOrderWithWrapperTransaction(tx, {
            poolId: poolDef.poolId,
            pair: poolDef.poolKey,
            baseCoinType: poolDef.baseCoinType,
            quoteCoinType: poolDef.quoteCoinType,
            isBid: limitIsBid,
            priceRaw,
            quantityRaw,
            depositAmountRaw,
            notionalMist,
            clientOrderId,
            senderAddress,
            depositCoinObjectIds,
          });
        },
        waitForFinality: true,
      });

      if (execRes.txDigest.length > 0) {
        setLimitTxDigest(execRes.txDigest);
      }

      if (execRes.error !== null) {
        setLimitExecPhase('failed');
        setLimitExecError(execRes.error);

        return;
      }

      setLimitExecPhase('confirmed');
      triggerHapticSuccess();
      void loadExchangeState(false);
      void handleLoadOrderBook(poolDef.poolKey);
    } catch (err) {
      setLimitExecPhase('failed');
      setLimitExecError(
        err instanceof Error
          ? err.message
          : 'Could not place Limit Order.'
      );
    }
  };

  const handleOpenBridgeSheet = (
    symbol: string,
    direction: CommodityBridgeDirection
  ): void => {
    setBridgeSymbol(symbol);
    setBridgeDirection(direction);
    setBridgeQuote(null);
    setBridgePhase('idle');
    setBridgeTxDigest(null);
    setBridgeError(null);
    setBridgeSuccessMsg(null);
  };

  const handleRequestBridgeQuote = async (): Promise<void> => {
    if (bridgeSymbol === null) {
      return;
    }

    const amount = parseWholePositiveInt(bridgeAmountText);

    if (amount <= 0) {
      setBridgeError('Enter a positive whole number of units.');

      return;
    }

    setBridgeQuoteLoading(true);
    setBridgeError(null);
    setBridgeSuccessMsg(null);
    setBridgeQuote(null);
    setBridgePhase('idle');
    setBridgeTxDigest(null);

    const res = await requestCommodityBridgeQuote(
      bridgeSymbol,
      bridgeDirection,
      amount
    );

    setBridgeQuoteLoading(false);

    if (res.ok) {
      setBridgeQuote(res.data);

      return;
    }

    setBridgeError(res.error);
  };

  const handleConfirmBridge = async (): Promise<void> => {
    if (bridgeSymbol === null || bridgeQuote === null || wallet === null) {
      return;
    }

    const isOut = bridgeDirection === 'OUT' || bridgeDirection === 'DEPOSIT';

    setBridgeError(null);
    setBridgeSuccessMsg(null);

    if (isOut) {
      setBridgePhase('verifying');

      const outRes = await executeCommodityBridgeOutRpc(
        bridgeSymbol,
        bridgeQuote.amount
      );

      if (!outRes.ok) {
        setBridgePhase('failed');
        setBridgeError(outRes.error ?? 'Bridge out failed.');

        return;
      }

      setBridgePhase('confirmed');
      setBridgeSuccessMsg(
        `Moved ${bridgeQuote.amount} ${bridgeSymbol} from your pouch to your balance.`
      );
      triggerHapticSuccess();
      void loadExchangeState(false);

      return;
    }

    // Retry server verification if the on-chain burn already confirmed
    if (bridgeTxDigest !== null && bridgePhase === 'failed') {
      setBridgePhase('verifying');

      const retryRes = await executeCommodityBridgeInRpc(
        bridgeSymbol,
        bridgeQuote.amount,
        bridgeTxDigest
      );

      if (!retryRes.ok) {
        setBridgePhase('failed');
        setBridgeError(retryRes.error ?? 'Server verification failed.');

        return;
      }

      setBridgePhase('confirmed');
      setBridgeSuccessMsg(
        `Credited ${bridgeQuote.amount} ${bridgeSymbol} to your in-game pouch.`
      );
      triggerHapticSuccess();
      void loadExchangeState(false);

      return;
    }

    const bridgeSpec = ANVIL_COMMODITY_BRIDGES.find(
      (b) => b.symbol === bridgeSymbol
    );

    if (bridgeSpec === undefined) {
      setBridgePhase('failed');
      setBridgeError(`Unsupported commodity bridge: ${bridgeSymbol}`);

      return;
    }

    setBridgePhase('signing');

    try {
      const coins = await fetchCommodityCoins(
        wallet.suiAddress,
        bridgeSpec.coinType
      );

      let totalAvailable = 0n;
      const coinIds: string[] = [];

      for (const coin of coins) {
        if (coin.balance > 0n) {
          totalAvailable += coin.balance;
          coinIds.push(coin.objectId);
        }
      }

      const requiredAmount = BigInt(bridgeQuote.amount);

      if (coinIds.length === 0 || totalAvailable < requiredAmount) {
        setBridgePhase('failed');
        setBridgeError(
          `Insufficient ${bridgeSymbol} balance. Available: ${totalAvailable.toString()}, needed: ${requiredAmount.toString()}.`
        );

        return;
      }

      const accountId =
        sessionStorage.getString('mp.v1.accountId') ?? wallet.suiAddress;

      setBridgePhase('pending_chain');

      const execRes = await signAndExecuteSuiTransaction({
        buildTx: (tx) => {
          buildCommodityWithdrawBurnTransaction(tx, {
            symbol: bridgeSymbol,
            amount: requiredAmount,
            accountId,
            feePaymentMist: bridgeQuote.feeMist,
            tokenCoinObjectIds: coinIds,
          });
        },
        waitForFinality: true,
      });

      if (execRes.txDigest.length > 0) {
        setBridgeTxDigest(execRes.txDigest);
      }

      if (execRes.error !== null) {
        setBridgePhase('failed');
        setBridgeError(execRes.error);

        return;
      }

      if (execRes.txDigest.length === 0) {
        setBridgePhase('failed');
        setBridgeError('Transfer receipt was not returned. Please try again.');

        return;
      }

      setBridgePhase('verifying');

      const inRes = await executeCommodityBridgeInRpc(
        bridgeSymbol,
        bridgeQuote.amount,
        execRes.txDigest
      );

      if (!inRes.ok) {
        setBridgePhase('failed');
        setBridgeError(
          inRes.error ??
            'Transfer confirmed, but pouch sync failed. Tap Retry Sync.'
        );

        return;
      }

      setBridgePhase('confirmed');
      setBridgeSuccessMsg(
        `Moved ${bridgeQuote.amount} ${bridgeSymbol} into your in-game pouch!`
      );
      triggerHapticSuccess();
      void loadExchangeState(false);
    } catch (err) {
      setBridgePhase('failed');
      setBridgeError(
        err instanceof Error
          ? err.message
          : 'Could not complete commodity transfer.'
      );
    }
  };

  const handleConfirmKioskBuy = async (): Promise<void> => {
    if (buyListing === null || wallet === null) {
      return;
    }

    setBuyError(null);
    setBuyPhase('signing');

    try {
      setBuyPhase('pending_chain');

      const totalFeeBps =
        (treasury?.kioskPlatformFeeBps ??
          ANVIL_FEE_DEFAULTS.kioskPlatformFeeBps) +
        (treasury?.kioskRoyaltyBps ?? ANVIL_FEE_DEFAULTS.kioskRoyaltyBps);

      const execRes = await signAndExecuteSuiTransaction({
        buildTx: (tx) => {
          buildKioskBuyTransaction(tx, {
            kioskId: buyListing.kioskId,
            itemId: buyListing.itemId,
            listedPriceMist: buyListing.listedPriceMist,
            totalFeeBps,
          });
        },
        waitForFinality: true,
      });

      if (execRes.txDigest.length > 0) {
        setBuyTxDigest(execRes.txDigest);
      }

      if (execRes.error !== null) {
        setBuyPhase('failed');
        setBuyError(execRes.error);

        return;
      }

      setBuyPhase('confirmed');
      triggerHapticSuccess();
      void loadExchangeState(false);
    } catch (err) {
      setBuyPhase('failed');
      setBuyError(
        err instanceof Error
          ? err.message
          : 'Could not complete heirloom purchase.'
      );
    }
  };

  const handleConfirmKioskList = async (): Promise<void> => {
    if (selectedListAsset === null || wallet === null) {
      return;
    }

    const priceMist = parseSuiInputToMist(listPriceText);

    if (priceMist <= 0n) {
      setListError('Enter a positive SUI listing price.');

      return;
    }

    setListError(null);
    setListPhase('signing');

    try {
      setListPhase('pending_chain');

      const execRes = await signAndExecuteSuiTransaction({
        buildTx: (tx, senderAddress) => {
          buildKioskListTransaction(tx, {
            collectibleObjectId: selectedListAsset.objectId,
            priceMist,
            sellerAddress: senderAddress,
          });
        },
        waitForFinality: true,
      });

      if (execRes.txDigest.length > 0) {
        setListTxDigest(execRes.txDigest);
      }

      if (execRes.error !== null) {
        setListPhase('failed');
        setListError(execRes.error);

        return;
      }

      setListPhase('confirmed');
      triggerHapticSuccess();
      void loadExchangeState(false);
    } catch (err) {
      setListPhase('failed');
      setListError(
        err instanceof Error
          ? err.message
          : 'Could not list heirloom for sale.'
      );
    }
  };

  const rows: ExchangeListRow[] = [];

  if (activeTab === 'COMMODITIES') {
    const balMap = new Map<string, CommodityBalanceSnapshot>();

    for (const b of commodityBalances) {
      balMap.set(b.symbol, b);
    }

    const ovMap = new Map<string, ExchangeCommodityOverview>();

    if (overview !== null) {
      for (const c of overview.commodities) {
        ovMap.set(c.symbol, c);
      }
    }

    for (const meta of ANVIL_COMMODITY_DISPLAY) {
      rows.push({
        rowKind: 'COMMODITY',
        key: meta.symbol,
        meta,
        balance: balMap.get(meta.symbol) ?? null,
        overview: ovMap.get(meta.symbol) ?? null,
      });
    }
  } else if (activeTab === 'DEEPBOOK') {
    const displayedPools: DeepBookPoolSummary[] =
      deepBookPools.length > 0
        ? [...deepBookPools]
        : [
            {
              poolKey: 'SUI_DBUSDC',
              poolId: '',
              baseSymbol: 'SUI',
              quoteSymbol: 'DBUSDC',
              midPrice: null,
              bestBid: null,
              bestAsk: null,
              spreadBps: null,
              hasLiquidity: false,
              takerFeeBps: 0,
              makerFeeBps: 0,
              routerFeeBps: ANVIL_FEE_DEFAULTS.marketSwapFeeBps,
            },
            {
              poolKey: 'DEEP_SUI',
              poolId: '',
              baseSymbol: 'DEEP',
              quoteSymbol: 'SUI',
              midPrice: null,
              bestBid: null,
              bestAsk: null,
              spreadBps: null,
              hasLiquidity: false,
              takerFeeBps: 0,
              makerFeeBps: 0,
              routerFeeBps: ANVIL_FEE_DEFAULTS.marketSwapFeeBps,
            },
            {
              poolKey: 'DEEP_DBUSDC',
              poolId: '',
              baseSymbol: 'DEEP',
              quoteSymbol: 'DBUSDC',
              midPrice: null,
              bestBid: null,
              bestAsk: null,
              spreadBps: null,
              hasLiquidity: false,
              takerFeeBps: 0,
              makerFeeBps: 0,
              routerFeeBps: ANVIL_FEE_DEFAULTS.marketSwapFeeBps,
            },
          ];

    if (deepBookError !== null) {
      rows.push({
        rowKind: 'DEEPBOOK_NOTICE',
        key: 'db_error',
        message: `Live market feed offline: ${deepBookError}`,
      });
    } else if (deepBookWarning !== null) {
      rows.push({
        rowKind: 'DEEPBOOK_NOTICE',
        key: 'db_warning',
        message: deepBookWarning,
      });
    }

    for (const pool of displayedPools) {
      rows.push({
        rowKind: 'DEEPBOOK_POOL',
        key: `pool_${pool.poolKey}`,
        pool,
        selected: selectedPoolKey === pool.poolKey,
      });
    }

    rows.push({
      rowKind: 'DEEPBOOK_ORDERBOOK',
      key: `ob_${selectedPoolKey}`,
      poolKey: selectedPoolKey,
      orderBook,
      loading: orderBookLoading,
      error: orderBookError,
    });
  } else if (activeTab === 'KIOSK') {
    rows.push({ rowKind: 'LIST_OWNED_BTN', key: 'kiosk_list_owned_cta' });

    const floorMap = new Map<string, bigint>();

    for (const f of floorsByKey) {
      floorMap.set(f.assetKey, f.floorMist);
    }

    const listingByKey = new Map<string, KioskListingRecord>();

    for (const l of kioskListings) {
      const existing = listingByKey.get(l.assetKey);

      if (existing === undefined || l.listedPriceMist < existing.listedPriceMist) {
        listingByKey.set(l.assetKey, l);
      }
    }

    for (const seed of ANVIL_COLLECTIBLE_CATALOG) {
      rows.push({
        rowKind: 'KIOSK_ITEM',
        key: seed.assetKey,
        seed,
        floorMist: floorMap.get(seed.assetKey) ?? null,
        activeListing: listingByKey.get(seed.assetKey) ?? null,
      });
    }
  } else {
    rows.push({
      rowKind: 'TREASURY_POOL',
      key: 'pool_fee_vault',
      title: 'Trade Fee Reserve',
      subtitle: 'Collects market fees from store, buyback, and heirloom sales',
      emblemUrl: TREASURY_EMBLEM_URLS.feeVault,
      objectId:
        treasury?.feeVault.objectId || ANVIL_CONTRACT_OBJECTS.feeVaultId,
      balanceMist: treasury?.feeVault.balanceMist ?? 0n,
      inflowsMist: treasury?.feeVault.totalInflowsMist ?? 0n,
      outflowsMist: treasury?.feeVault.totalOutflowsMist ?? 0n,
      loaded: treasury !== null,
    });

    rows.push({
      rowKind: 'TREASURY_POOL',
      key: 'pool_liquidity',
      title: 'Town Reserve',
      subtitle: 'Holds 85% of store proceeds to back heirloom buybacks',
      emblemUrl: TREASURY_EMBLEM_URLS.treasuryLiquidityPool,
      objectId:
        treasury?.treasuryLiquidityPool.objectId ||
        ANVIL_CONTRACT_OBJECTS.treasuryPoolId,
      balanceMist: treasury?.treasuryLiquidityPool.balanceMist ?? 0n,
      inflowsMist: treasury?.treasuryLiquidityPool.totalInflowsMist ?? 0n,
      outflowsMist: treasury?.treasuryLiquidityPool.totalOutflowsMist ?? 0n,
      loaded: treasury !== null,
    });

    rows.push({
      rowKind: 'TREASURY_POOL',
      key: 'pool_reward',
      title: 'Reward Pool',
      subtitle: 'Funds achievement rewards separately from town buybacks',
      emblemUrl: TREASURY_EMBLEM_URLS.rewardPool,
      objectId:
        treasury?.rewardPool.objectId || ANVIL_CONTRACT_OBJECTS.rewardPoolId,
      balanceMist: treasury?.rewardPool.balanceMist ?? 0n,
      inflowsMist: treasury?.rewardPool.totalInflowsMist ?? 0n,
      outflowsMist: treasury?.rewardPool.totalOutflowsMist ?? 0n,
      loaded: treasury !== null,
    });

    rows.push({ rowKind: 'TREASURY_POLICY', key: 'treasury_policy_card' });
  }

  const buyFeeSplit =
    buyListing !== null
      ? computeKioskFeeSplitMist(
          buyListing.listedPriceMist,
          (treasury?.kioskPlatformFeeBps ??
            ANVIL_FEE_DEFAULTS.kioskPlatformFeeBps) +
            (treasury?.kioskRoyaltyBps ?? ANVIL_FEE_DEFAULTS.kioskRoyaltyBps)
        )
      : null;

  const listHeader = (
    <View style={styles.headerContainer}>
      <View style={styles.topSummaryCard}>
        <View style={styles.topSummaryRow}>
          <View style={styles.summaryInfo}>
            <Text style={styles.eyebrow}>FROSTPEAK EXCHANGE</Text>
            <Text style={styles.summaryHeadline}>
              {activeTab === 'COMMODITIES'
                ? '5 Valley Commodities'
                : activeTab === 'DEEPBOOK'
                  ? 'Market Pools'
                  : activeTab === 'KIOSK'
                    ? '16 Valley Heirlooms'
                    : 'Town Reserves'}
            </Text>
            <Text style={styles.summarySub}>
              {wallet !== null
                ? `Wallet ${wallet.shortAddress}`
                : 'Connecting wallet…'}
              {kioskListings.length > 0 && activeTab === 'KIOSK'
                ? ` · ${kioskListings.length} live listing${
                    kioskListings.length === 1 ? '' : 's'
                  }`
                : ''}
            </Text>
          </View>
        </View>
      </View>

      {bannerError !== null && (
        <View style={styles.errorBanner}>
          <Text selectable style={styles.errorBannerText}>
            {bannerError}
          </Text>
          <Pressable
            onPress={() => {
              void loadExchangeState(true);
            }}
            style={({ pressed }) => [
              styles.retryPill,
              pressed && styles.pressedScale,
            ]}
          >
            <Text style={styles.retryPillText}>Retry</Text>
          </Pressable>
        </View>
      )}

      <View style={styles.tabBar}>
        {(
          [
            { key: 'COMMODITIES', label: 'Goods' },
            { key: 'DEEPBOOK', label: 'Market' },
            { key: 'KIOSK', label: 'Heirlooms' },
            { key: 'TREASURY', label: 'Reserves' },
          ] as const
        ).map((tab) => {
          const active = activeTab === tab.key;

          return (
            <Pressable
              key={tab.key}
              accessibilityRole="tab"
              accessibilityState={{ selected: active }}
              onPress={() => {
                setActiveTab(tab.key);
              }}
              style={({ pressed }) => [
                styles.tabBtn,
                active && styles.tabBtnActive,
                pressed && styles.pressedScale,
              ]}
            >
              <Text
                numberOfLines={1}
                style={[styles.tabBtnText, active && styles.tabBtnTextActive]}
              >
                {tab.label}
              </Text>
            </Pressable>
          );
        })}
      </View>
    </View>
  );

  return (
    <View style={styles.screenRoot}>
      <FlashList
        data={rows}
        keyExtractor={(row) => row.key}
        getItemType={(row) => row.rowKind}
        contentInsetAdjustmentBehavior="automatic"
        contentContainerStyle={styles.listContent}
        ListHeaderComponent={listHeader}
        refreshing={isRefreshing}
        onRefresh={() => {
          void loadExchangeState(true);
        }}
        renderItem={({ item: row }) => {
          if (row.rowKind === 'COMMODITY') {
            const { meta, balance, overview: ov } = row;

            const depositBps =
              ov?.depositFeeBps ?? ANVIL_FEE_DEFAULTS.bridgeDepositFeeBps;

            const withdrawBps =
              ov?.withdrawFeeBps ?? ANVIL_FEE_DEFAULTS.bridgeWithdrawFeeBps;

            return (
              <View style={styles.rowCard}>
                <View style={styles.tokenTopRow}>
                  <Image
                    source={{ uri: meta.iconUrl }}
                    recyclingKey={`tok-${meta.symbol}`}
                    contentFit="cover"
                    cachePolicy="memory-disk"
                    style={styles.tokenIcon}
                  />
                  <View style={styles.rowInfo}>
                    <Text style={styles.rowTitle}>
                      {meta.symbol} · {meta.name}
                    </Text>
                    <Text style={styles.rowSub}>
                      {meta.unitLabel} · Deposit {(depositBps / 100).toFixed(2)}%
                      / Withdraw {(withdrawBps / 100).toFixed(2)}%
                    </Text>
                  </View>
                  <View style={styles.balanceCol}>
                    <Text style={styles.balanceText}>
                      {balance !== null && balance.loaded
                        ? balance.balance.toString()
                        : isInitialLoading
                          ? '…'
                          : '0'}
                    </Text>
                    <Text style={styles.balanceUnit}>Balance</Text>
                  </View>
                </View>

                <View style={styles.actionBtnRow}>
                  <Pressable
                    onPress={() => {
                      handleOpenBridgeSheet(meta.symbol, 'IN');
                    }}
                    style={({ pressed }) => [
                      styles.goldBtnSmall,
                      pressed && styles.pressedScale,
                    ]}
                  >
                    <Text style={styles.goldBtnSmallText}>Bridge In</Text>
                  </Pressable>
                  <Pressable
                    onPress={() => {
                      handleOpenBridgeSheet(meta.symbol, 'OUT');
                    }}
                    style={({ pressed }) => [
                      styles.softBtnSmall,
                      pressed && styles.pressedScale,
                    ]}
                  >
                    <Text style={styles.softBtnSmallText}>Bridge Out</Text>
                  </Pressable>
                </View>
              </View>
            );
          }

          if (row.rowKind === 'DEEPBOOK_NOTICE') {
            return (
              <View style={styles.errorBanner}>
                <SymbolView
                  name={{
                    ios: 'exclamationmark.triangle.fill',
                    android: 'warning',
                    web: 'warning',
                  }}
                  tintColor={WOOD_THEME.ctaDangerText}
                  size={16}
                />
                <Text selectable style={styles.errorBannerText}>
                  {row.message}
                </Text>
              </View>
            );
          }

          if (row.rowKind === 'DEEPBOOK_POOL') {
            const { pool, selected } = row;

            return (
              <Pressable
                accessibilityRole="button"
                accessibilityState={{ selected }}
                onPress={() => {
                  void handleLoadOrderBook(pool.poolKey);
                }}
                style={({ pressed }) => [
                  styles.rowCard,
                  selected && styles.assetChoiceRowSelected,
                  pressed && styles.pressedScale,
                ]}
              >
                <View style={styles.tokenTopRow}>
                  <View style={styles.rowInfo}>
                    <Text style={styles.rowTitle}>
                      {pool.baseSymbol} / {pool.quoteSymbol}
                    </Text>
                    <Text style={styles.rowSub}>
                      {pool.hasLiquidity
                        ? `Mid ${pool.midPrice !== null ? pool.midPrice.toFixed(4) : '—'} · Spread ${pool.spreadBps !== null ? `${pool.spreadBps.toFixed(1)} bps` : '—'}`
                        : 'No active orders yet'}
                    </Text>
                  </View>
                  <View style={styles.actionBtnRow}>
                    <Pressable
                      onPress={() => {
                        handleOpenDeepBookTradeSheet(pool, 'SWAP');
                      }}
                      style={({ pressed }) => [
                        styles.goldBtnSmall,
                        pressed && styles.pressedScale,
                      ]}
                    >
                      <Text style={styles.goldBtnSmallText}>Swap</Text>
                    </Pressable>
                    <Pressable
                      onPress={() => {
                        handleOpenDeepBookTradeSheet(pool, 'LIMIT');
                      }}
                      style={({ pressed }) => [
                        styles.softBtnSmall,
                        pressed && styles.pressedScale,
                      ]}
                    >
                      <Text style={styles.softBtnSmallText}>Limit</Text>
                    </Pressable>
                  </View>
                </View>
                <View style={styles.splitLine}>
                  <Text style={styles.splitLabel}>
                    Best Bid:{' '}
                    {pool.bestBid !== null ? pool.bestBid.toFixed(4) : '—'}
                  </Text>
                  <Text style={styles.splitValue}>
                    Best Ask:{' '}
                    {pool.bestAsk !== null ? pool.bestAsk.toFixed(4) : '—'}
                  </Text>
                </View>
              </Pressable>
            );
          }

          if (row.rowKind === 'DEEPBOOK_ORDERBOOK') {
            const ob = row.orderBook;

            return (
              <View style={styles.rowCard}>
                <View style={styles.splitLine}>
                  <Text style={styles.eyebrow}>
                    ORDER BOOK · {row.poolKey}
                  </Text>
                  <Text style={styles.splitValue}>
                    Trade Fee:{' '}
                    {(ANVIL_FEE_DEFAULTS.marketSwapFeeBps / 100).toFixed(2)}%
                  </Text>
                </View>

                {row.loading ? (
                  <View style={styles.actionBtnRow}>
                    <ActivityIndicator
                      size="small"
                      color={WOOD_THEME.inkHeading}
                    />
                    <Text style={styles.rowSub}>Loading order book…</Text>
                  </View>
                ) : row.error !== null ? (
                  <Text selectable style={styles.errorBannerText}>
                    {row.error}
                  </Text>
                ) : ob === null || (!ob.hasLiquidity && ob.bids.length === 0 && ob.asks.length === 0) ? (
                  <Text style={styles.rowSub}>
                    {ob?.warning ??
                      `No open bids or asks for ${row.poolKey} right now.`}
                  </Text>
                ) : (
                  <View style={styles.poolStatsRow}>
                    <View style={styles.poolStatBox}>
                      <Text style={styles.eyebrow}>BIDS</Text>
                      {ob.bids.length === 0 ? (
                        <Text style={styles.rowSub}>None</Text>
                      ) : (
                        ob.bids.slice(0, 6).map((lvl, idx) => (
                          <View
                            key={`bid-${lvl.price}-${idx}`}
                            style={styles.splitLine}
                          >
                            <Text style={styles.bidPriceText}>
                              {lvl.price.toFixed(4)}
                            </Text>
                            <Text style={styles.splitLabel}>
                              {lvl.quantity.toFixed(2)}
                            </Text>
                          </View>
                        ))
                      )}
                    </View>
                    <View style={styles.poolStatBox}>
                      <Text style={styles.eyebrow}>ASKS</Text>
                      {ob.asks.length === 0 ? (
                        <Text style={styles.rowSub}>None</Text>
                      ) : (
                        ob.asks.slice(0, 6).map((lvl, idx) => (
                          <View
                            key={`ask-${lvl.price}-${idx}`}
                            style={styles.splitLine}
                          >
                            <Text style={styles.askPriceText}>
                              {lvl.price.toFixed(4)}
                            </Text>
                            <Text style={styles.splitLabel}>
                              {lvl.quantity.toFixed(2)}
                            </Text>
                          </View>
                        ))
                      )}
                    </View>
                  </View>
                )}
              </View>
            );
          }

          if (row.rowKind === 'LIST_OWNED_BTN') {
            return (
              <View style={styles.listCtaCard}>
                <View style={styles.rowInfo}>
                  <Text style={styles.rowTitle}>
                    List an Owned Heirloom ({ownedCollectibles.length})
                  </Text>
                  <Text style={styles.rowSub}>
                    Heirloom sales include a 5% market fee and 5% creator
                    royalty.
                  </Text>
                </View>
                <Pressable
                  disabled={ownedCollectibles.length === 0}
                  onPress={() => {
                    setSelectedListAsset(ownedCollectibles[0] ?? null);
                    setListPhase('idle');
                    setListTxDigest(null);
                    setListError(null);
                    setListSheetOpen(true);
                  }}
                  style={({ pressed }) => [
                    styles.goldBtnSmall,
                    ownedCollectibles.length === 0 && styles.btnDisabled,
                    pressed && styles.pressedScale,
                  ]}
                >
                  <Text style={styles.goldBtnSmallText}>List Item</Text>
                </Pressable>
              </View>
            );
          }

          if (row.rowKind === 'KIOSK_ITEM') {
            const { seed, floorMist, activeListing } = row;
            const displayMist = floorMist ?? seed.referencePriceMist;
            const hasLiveListing = activeListing !== null;

            return (
              <View style={styles.rowCard}>
                <View style={styles.kioskRow}>
                  <Image
                    source={{ uri: seed.cardImageUrl }}
                    recyclingKey={`kiosk-${seed.assetKey}`}
                    contentFit="cover"
                    cachePolicy="memory-disk"
                    style={styles.kioskThumb}
                  />
                  <View style={styles.rowInfo}>
                    <View style={styles.badgeLine}>
                      <Text style={styles.rowTitle} numberOfLines={1}>
                        {seed.name}
                      </Text>
                    </View>
                    <Text style={styles.rowSub} numberOfLines={1}>
                      {seed.series} · {seed.kind}
                    </Text>
                    <View style={styles.tagRow}>
                      {seed.buybackEligible && (
                        <View style={styles.goldTag}>
                          <Text style={styles.goldTagText}>
                            Buyback Eligible
                          </Text>
                        </View>
                      )}
                      <Text style={styles.priceInline}>
                        {floorMist !== null ? 'Floor ' : 'Ref '}
                        {formatMistToSui(displayMist, 2)} SUI
                      </Text>
                    </View>
                  </View>

                  <Pressable
                    disabled={!hasLiveListing}
                    onPress={() => {
                      if (activeListing !== null) {
                        setBuyListing(activeListing);
                        setBuyPhase('idle');
                        setBuyTxDigest(null);
                        setBuyError(null);
                      }
                    }}
                    style={({ pressed }) => [
                      hasLiveListing ? styles.goldBtnSmall : styles.softBtnSmall,
                      !hasLiveListing && styles.btnDisabled,
                      pressed && styles.pressedScale,
                    ]}
                  >
                    <Text
                      style={
                        hasLiveListing
                          ? styles.goldBtnSmallText
                          : styles.softBtnSmallText
                      }
                    >
                      {hasLiveListing ? 'Buy' : 'No Ask'}
                    </Text>
                  </Pressable>
                </View>
              </View>
            );
          }

          if (row.rowKind === 'TREASURY_POOL') {
            return (
              <View style={styles.rowCard}>
                <View style={styles.tokenTopRow}>
                  <Image
                    source={{ uri: row.emblemUrl }}
                    recyclingKey={row.key}
                    contentFit="cover"
                    cachePolicy="memory-disk"
                    style={styles.tokenIcon}
                  />
                  <View style={styles.rowInfo}>
                    <Text style={styles.rowTitle}>{row.title}</Text>
                    <Text style={styles.rowSub}>{row.subtitle}</Text>
                  </View>
                </View>

                <View style={styles.poolStatsRow}>
                  <View style={styles.poolStatBox}>
                    <Text style={styles.eyebrow}>BALANCE</Text>
                    <Text selectable style={styles.poolStatVal}>
                      {row.loaded
                        ? `${formatMistToSui(row.balanceMist, 4)} SUI`
                        : isInitialLoading
                          ? 'Loading…'
                          : 'Offline'}
                    </Text>
                  </View>
                  <View style={styles.poolStatBox}>
                    <Text style={styles.eyebrow}>IN / OUT</Text>
                    <Text style={styles.poolStatSub}>
                      {row.loaded
                        ? `+${formatMistToSui(row.inflowsMist, 2)} / -${formatMistToSui(row.outflowsMist, 2)}`
                        : '—'}
                    </Text>
                  </View>
                </View>

                <Pressable
                  onPress={() => {
                    void WebBrowser.openBrowserAsync(
                      getSuiScanObjectUrl(row.objectId)
                    );
                  }}
                  style={({ pressed }) => [
                    styles.explorerLinkRow,
                    pressed && styles.pressedScale,
                  ]}
                >
                  <Text style={styles.explorerLinkText}>
                    View Receipt ({formatShortSuiAddress(row.objectId)})
                  </Text>
                  <SymbolView
                    name={{
                      ios: 'arrow.up.right.square',
                      android: 'open_in_new',
                      web: 'open_in_new',
                    }}
                    tintColor={WOOD_THEME.ctaWoodBg}
                    size={15}
                  />
                </Pressable>
              </View>
            );
          }

          const storeFeePct = Math.round(
            (treasury?.storeFeeBps ?? ANVIL_FEE_DEFAULTS.storeFeeBps) / 100
          );

          const buybackPct = Math.round(
            (treasury?.buybackRateBps ?? ANVIL_FEE_DEFAULTS.buybackRateBps) /
              100
          );

          const buybackFeePct = Math.round(
            (treasury?.buybackFeeBps ?? ANVIL_FEE_DEFAULTS.buybackFeeBps) / 100
          );

          return (
            <View style={styles.rowCard}>
              <Text style={styles.eyebrow}>FEE &amp; RESERVE POLICY</Text>
              <View style={styles.splitLine}>
                <Text style={styles.splitLabel}>Store Primary Purchase</Text>
                <Text style={styles.splitValue}>
                  {storeFeePct}% Trade Fee / {100 - storeFeePct}% Town Reserve
                </Text>
              </View>
              <View style={styles.splitLine}>
                <Text style={styles.splitLabel}>Eligible Cosmetic Buyback</Text>
                <Text style={styles.splitValue}>
                  {buybackPct}% gross ({buybackFeePct}% fee /{' '}
                  {100 - buybackFeePct}% net)
                </Text>
              </View>
              <View style={styles.splitLine}>
                <Text style={styles.splitLabel}>Heirloom Market Resale</Text>
                <Text style={styles.splitValue}>5% market + 5% royalty</Text>
              </View>
              <View style={styles.splitLine}>
                <Text style={styles.splitLabel}>Commodity Bridge Fee</Text>
                <Text style={styles.splitValue}>
                  0.25% deposit / 0.50% withdraw
                </Text>
              </View>
            </View>
          );
        }}
      />

      {bridgeSymbol !== null && (
        <View style={styles.sheetOverlayRoot}>
          <Pressable
            accessibilityRole="button"
            accessibilityLabel="Dismiss commodity bridge sheet"
            onPress={() => {
              if (
                bridgePhase === 'signing' ||
                bridgePhase === 'pending_chain' ||
                bridgePhase === 'verifying'
              ) {
                return;
              }

              setBridgeSymbol(null);
              setBridgeQuote(null);
              setBridgePhase('idle');
              setBridgeTxDigest(null);
              setBridgeError(null);
              setBridgeSuccessMsg(null);
            }}
            style={styles.sheetBackdrop}
          />
          <View
            style={[
              styles.sheetContainer,
              { paddingBottom: insets.bottom + 16 },
            ]}
          >
            <View style={styles.sheetHandleWrap}>
              <View style={styles.sheetHandlePill} />
            </View>
            <View style={styles.sheetHeaderRow}>
              <Text style={styles.sheetTitle}>
                {bridgeDirection === 'IN' || bridgeDirection === 'WITHDRAW'
                  ? 'Bridge In'
                  : 'Bridge Out'}{' '}
                {bridgeSymbol}
              </Text>
              <Pressable
                accessibilityRole="button"
                accessibilityLabel="Close sheet"
                disabled={
                  bridgePhase === 'signing' ||
                  bridgePhase === 'pending_chain' ||
                  bridgePhase === 'verifying'
                }
                onPress={() => {
                  setBridgeSymbol(null);
                  setBridgeQuote(null);
                  setBridgePhase('idle');
                  setBridgeTxDigest(null);
                  setBridgeError(null);
                  setBridgeSuccessMsg(null);
                }}
                style={({ pressed }) => [
                  styles.sheetCloseBtn,
                  pressed && styles.pressedScale,
                ]}
              >
                <SymbolView
                  name={{
                    ios: 'xmark',
                    android: 'close',
                    web: 'close',
                  }}
                  tintColor={WOOD_THEME.inkPrimary}
                  size={16}
                />
              </Pressable>
            </View>
            <ScrollView
              contentContainerStyle={styles.sheetScroll}
              showsVerticalScrollIndicator={false}
              keyboardShouldPersistTaps="handled"
            >
              <Text style={styles.rowSub}>
                {bridgeDirection === 'IN' || bridgeDirection === 'WITHDRAW'
                  ? 'Move 1:1 commodity units from your balance into your in-game pouch.'
                  : 'Move 1:1 commodity units from your in-game pouch into your exchange balance.'}
              </Text>

              <View style={styles.sheetCard}>
                <Text style={styles.eyebrow}>QUANTITY (WHOLE UNITS)</Text>
                <TextInput
                  value={bridgeAmountText}
                  onChangeText={setBridgeAmountText}
                  keyboardType="number-pad"
                  placeholder="10"
                  placeholderTextColor={WOOD_THEME.inkMuted}
                  style={styles.textInput}
                />
              </View>

              {bridgeQuote !== null && (
                <View style={styles.sheetCard}>
                  <Text style={styles.eyebrow}>BRIDGE QUOTE</Text>
                  <View style={styles.splitLine}>
                    <Text style={styles.splitLabel}>Amount</Text>
                    <Text style={styles.splitValue}>
                      {bridgeQuote.amount} {bridgeQuote.symbol}
                    </Text>
                  </View>
                  <View style={styles.splitLine}>
                    <Text style={styles.splitLabel}>
                      Trade Fee ({(bridgeQuote.feeBps / 100).toFixed(2)}%)
                      {bridgeQuote.royalPassDiscountApplied ? ' · Royal Pass' : ''}
                    </Text>
                    <Text style={styles.splitValue}>
                      {formatMistToSui(bridgeQuote.feeMist, 6)} SUI
                    </Text>
                  </View>
                  <View style={styles.splitLine}>
                    <Text style={styles.splitLabel}>Net Delivered</Text>
                    <Text style={styles.splitValue}>
                      {bridgeQuote.netAmount} {bridgeQuote.symbol}
                    </Text>
                  </View>
                  {bridgeQuote.pouchBalance !== null && (
                    <View style={styles.splitLine}>
                      <Text style={styles.splitLabel}>Pouch Balance</Text>
                      <Text style={styles.splitValue}>
                        {bridgeQuote.pouchBalance}
                      </Text>
                    </View>
                  )}
                </View>
              )}

              {(bridgePhase === 'signing' ||
                bridgePhase === 'pending_chain' ||
                bridgePhase === 'verifying') && (
                <View style={styles.sheetCard}>
                  <View style={styles.actionBtnRow}>
                    <ActivityIndicator
                      size="small"
                      color={WOOD_THEME.inkHeading}
                    />
                    <Text style={styles.splitValue}>
                      {bridgePhase === 'signing'
                        ? 'Confirming transfer…'
                        : bridgePhase === 'pending_chain'
                          ? 'Finalizing transfer…'
                          : 'Updating your pouch…'}
                    </Text>
                  </View>
                </View>
              )}

              {bridgePhase === 'confirmed' && bridgeSuccessMsg !== null && (
                <View style={styles.sheetCard}>
                  <Text style={styles.confirmedText}>{bridgeSuccessMsg}</Text>
                  {bridgeTxDigest !== null && (
                    <Pressable
                      onPress={() => {
                        void WebBrowser.openBrowserAsync(
                          getSuiScanTxUrl(bridgeTxDigest)
                        );
                      }}
                      style={({ pressed }) => [
                        styles.explorerLinkRow,
                        pressed && styles.pressedScale,
                      ]}
                    >
                      <Text style={styles.explorerLinkText}>
                        View Receipt ({formatShortSuiAddress(bridgeTxDigest)})
                      </Text>
                      <SymbolView
                        name={{
                          ios: 'arrow.up.right.square',
                          android: 'open_in_new',
                          web: 'open_in_new',
                        }}
                        tintColor={WOOD_THEME.ctaWoodBg}
                        size={15}
                      />
                    </Pressable>
                  )}
                </View>
              )}

              {bridgeError !== null && (
                <View style={styles.errorBanner}>
                  <Text selectable style={styles.errorBannerText}>
                    {bridgeError}
                  </Text>
                  {bridgeTxDigest !== null && (
                    <Pressable
                      onPress={() => {
                        void WebBrowser.openBrowserAsync(
                          getSuiScanTxUrl(bridgeTxDigest)
                        );
                      }}
                      style={({ pressed }) => [
                        styles.retryPill,
                        pressed && styles.pressedScale,
                      ]}
                    >
                      <Text style={styles.retryPillText}>View Receipt</Text>
                    </Pressable>
                  )}
                </View>
              )}

              <Pressable
                disabled={
                  bridgeQuoteLoading ||
                  bridgePhase === 'signing' ||
                  bridgePhase === 'pending_chain' ||
                  bridgePhase === 'verifying'
                }
                onPress={() => {
                  void handleRequestBridgeQuote();
                }}
                style={({ pressed }) => [
                  styles.softBtnSmall,
                  (bridgeQuoteLoading ||
                    bridgePhase === 'signing' ||
                    bridgePhase === 'pending_chain' ||
                    bridgePhase === 'verifying') &&
                    styles.btnDisabled,
                  pressed && styles.pressedScale,
                ]}
              >
                {bridgeQuoteLoading ? (
                  <ActivityIndicator size="small" color={WOOD_THEME.inkPrimary} />
                ) : (
                  <Text style={styles.softBtnSmallText}>
                    {bridgeQuote === null ? 'Get Quote' : 'Update Quote'}
                  </Text>
                )}
              </Pressable>

              {bridgeQuote !== null && bridgePhase !== 'confirmed' && (
                <Pressable
                  disabled={
                    !bridgeQuote.sufficientBalance ||
                    bridgePhase === 'signing' ||
                    bridgePhase === 'pending_chain' ||
                    bridgePhase === 'verifying'
                  }
                  onPress={() => {
                    void handleConfirmBridge();
                  }}
                  style={({ pressed }) => [
                    styles.confirmBtn,
                    (!bridgeQuote.sufficientBalance ||
                      bridgePhase === 'signing' ||
                      bridgePhase === 'pending_chain' ||
                      bridgePhase === 'verifying') &&
                      styles.btnDisabled,
                    pressed && styles.pressedScale,
                  ]}
                >
                  <Text style={styles.confirmBtnText}>
                    {!bridgeQuote.sufficientBalance
                      ? 'Insufficient Pouch Balance'
                      : bridgeTxDigest !== null && bridgePhase === 'failed'
                        ? 'Retry Sync'
                        : 'Confirm Bridge'}
                  </Text>
                </Pressable>
              )}
            </ScrollView>
          </View>
        </View>
      )}

      {swapSheetPool !== null && (
        <View style={styles.sheetOverlayRoot}>
          <Pressable
            accessibilityRole="button"
            accessibilityLabel="Dismiss trade sheet"
            onPress={() => {
              if (
                swapExecPhase === 'signing' ||
                swapExecPhase === 'pending_chain' ||
                limitExecPhase === 'signing' ||
                limitExecPhase === 'pending_chain'
              ) {
                return;
              }

              setSwapSheetPool(null);
              setSwapQuote(null);
              setSwapQuoteError(null);
              setSwapExecPhase('idle');
              setSwapTxDigest(null);
              setSwapExecError(null);
              setLimitExecPhase('idle');
              setLimitTxDigest(null);
              setLimitExecError(null);
            }}
            style={styles.sheetBackdrop}
          />
          <View
            style={[
              styles.sheetContainer,
              { paddingBottom: insets.bottom + 16 },
            ]}
          >
            <View style={styles.sheetHandleWrap}>
              <View style={styles.sheetHandlePill} />
            </View>
            <View style={styles.sheetHeaderRow}>
              <Text style={styles.sheetTitle}>
                Trade · {swapSheetPool.baseSymbol} / {swapSheetPool.quoteSymbol}
              </Text>
              <Pressable
                accessibilityRole="button"
                accessibilityLabel="Close sheet"
                disabled={
                  swapExecPhase === 'signing' ||
                  swapExecPhase === 'pending_chain' ||
                  limitExecPhase === 'signing' ||
                  limitExecPhase === 'pending_chain'
                }
                onPress={() => {
                  setSwapSheetPool(null);
                  setSwapQuote(null);
                  setSwapQuoteError(null);
                  setSwapExecPhase('idle');
                  setSwapTxDigest(null);
                  setSwapExecError(null);
                  setLimitExecPhase('idle');
                  setLimitTxDigest(null);
                  setLimitExecError(null);
                }}
                style={({ pressed }) => [
                  styles.sheetCloseBtn,
                  pressed && styles.pressedScale,
                ]}
              >
                <SymbolView
                  name={{
                    ios: 'xmark',
                    android: 'close',
                    web: 'close',
                  }}
                  tintColor={WOOD_THEME.inkPrimary}
                  size={16}
                />
              </Pressable>
            </View>
            <ScrollView
              contentContainerStyle={styles.sheetScroll}
              showsVerticalScrollIndicator={false}
              keyboardShouldPersistTaps="handled"
            >
              <Text style={styles.rowSub}>
                Trade directly on Frostpeak Exchange (1.00% Market Swap fee,
                0.50% Limit Order fee).
              </Text>

              <View style={styles.tabBar}>
                {(
                  [
                    { key: 'SWAP', label: 'Market Swap' },
                    { key: 'LIMIT', label: 'Limit Order' },
                  ] as const
                ).map((modeTab) => {
                  const active = deepBookTradeMode === modeTab.key;

                  return (
                    <Pressable
                      key={modeTab.key}
                      accessibilityRole="tab"
                      accessibilityState={{ selected: active }}
                      onPress={() => {
                        setDeepBookTradeMode(modeTab.key);
                      }}
                      style={({ pressed }) => [
                        styles.tabBtn,
                        active && styles.tabBtnActive,
                        pressed && styles.pressedScale,
                      ]}
                    >
                      <Text
                        style={[
                          styles.tabBtnText,
                          active && styles.tabBtnTextActive,
                        ]}
                      >
                        {modeTab.label}
                      </Text>
                    </Pressable>
                  );
                })}
              </View>

              {deepBookTradeMode === 'SWAP' ? (
                <>
                  <View style={styles.tabBar}>
                    {(['BUY', 'SELL'] as const).map((side) => {
                      const active = swapSide === side;

                      return (
                        <Pressable
                          key={side}
                          accessibilityRole="tab"
                          accessibilityState={{ selected: active }}
                          onPress={() => {
                            setSwapSide(side);
                            setSwapQuote(null);
                            setSwapQuoteError(null);
                            setSwapExecPhase('idle');
                            setSwapTxDigest(null);
                            setSwapExecError(null);
                          }}
                          style={({ pressed }) => [
                            styles.tabBtn,
                            active && styles.tabBtnActive,
                            pressed && styles.pressedScale,
                          ]}
                        >
                          <Text
                            style={[
                              styles.tabBtnText,
                              active && styles.tabBtnTextActive,
                            ]}
                          >
                            {side === 'BUY'
                              ? `Buy ${swapSheetPool.baseSymbol}`
                              : `Sell ${swapSheetPool.baseSymbol}`}
                          </Text>
                        </Pressable>
                      );
                    })}
                  </View>

                  <View style={styles.sheetCard}>
                    <Text style={styles.eyebrow}>
                      AMOUNT IN (
                      {swapSide === 'BUY'
                        ? swapSheetPool.quoteSymbol
                        : swapSheetPool.baseSymbol}
                      )
                    </Text>
                    <TextInput
                      value={swapAmountText}
                      onChangeText={setSwapAmountText}
                      keyboardType="decimal-pad"
                      placeholder="1.0"
                      placeholderTextColor={WOOD_THEME.inkMuted}
                      style={styles.textInput}
                    />
                  </View>

                  {swapQuote !== null && (
                    <View style={styles.sheetCard}>
                      <Text style={styles.eyebrow}>SWAP QUOTE</Text>
                      <View style={styles.splitLine}>
                        <Text style={styles.splitLabel}>Estimated Out</Text>
                        <Text style={styles.splitValue}>
                          {swapQuote.hasLiquidity
                            ? `${swapQuote.estimatedOut.toFixed(6)} ${
                                swapQuote.side === 'BUY'
                                  ? swapQuote.baseSymbol
                                  : swapQuote.quoteSymbol
                              }`
                            : 'No liquidity'}
                        </Text>
                      </View>
                      <View style={styles.splitLine}>
                        <Text style={styles.splitLabel}>
                          Trade Fee ({(swapQuote.routerFeeBps / 100).toFixed(2)}
                          %)
                        </Text>
                        <Text style={styles.splitValue}>
                          {swapQuote.routerFeeAmount.toFixed(6)}
                        </Text>
                      </View>
                      <View style={styles.splitLine}>
                        <Text style={styles.splitLabel}>
                          Min Out ({(swapQuote.slippageBps / 100).toFixed(2)}%
                          slippage)
                        </Text>
                        <Text style={styles.splitValue}>
                          {swapQuote.minOut.toFixed(6)}
                        </Text>
                      </View>
                      {swapQuote.priceImpactBps !== null && (
                        <View style={styles.splitLine}>
                          <Text style={styles.splitLabel}>Price Impact</Text>
                          <Text style={styles.splitValue}>
                            {(swapQuote.priceImpactBps / 100).toFixed(2)}%
                          </Text>
                        </View>
                      )}
                      {swapQuote.warning !== null && (
                        <Text style={styles.rowSub}>{swapQuote.warning}</Text>
                      )}
                    </View>
                  )}

                  {(swapExecPhase === 'signing' ||
                    swapExecPhase === 'pending_chain') && (
                    <View style={styles.sheetCard}>
                      <View style={styles.actionBtnRow}>
                        <ActivityIndicator
                          size="small"
                          color={WOOD_THEME.inkHeading}
                        />
                        <Text style={styles.splitValue}>
                          {swapExecPhase === 'signing'
                            ? 'Preparing Market Swap…'
                            : 'Completing Market Swap…'}
                        </Text>
                      </View>
                    </View>
                  )}

                  {swapExecPhase === 'confirmed' && swapTxDigest !== null && (
                    <View style={styles.sheetCard}>
                      <Text style={styles.confirmedText}>
                        Market Swap complete!
                      </Text>
                      <Pressable
                        onPress={() => {
                          void WebBrowser.openBrowserAsync(
                            getSuiScanTxUrl(swapTxDigest)
                          );
                        }}
                        style={({ pressed }) => [
                          styles.explorerLinkRow,
                          pressed && styles.pressedScale,
                        ]}
                      >
                        <Text style={styles.explorerLinkText}>
                          View Receipt ({formatShortSuiAddress(swapTxDigest)})
                        </Text>
                        <SymbolView
                          name={{
                            ios: 'arrow.up.right.square',
                            android: 'open_in_new',
                            web: 'open_in_new',
                          }}
                          tintColor={WOOD_THEME.ctaWoodBg}
                          size={15}
                        />
                      </Pressable>
                    </View>
                  )}

                  {swapQuoteError !== null && (
                    <View style={styles.errorBanner}>
                      <Text selectable style={styles.errorBannerText}>
                        {swapQuoteError}
                      </Text>
                    </View>
                  )}

                  {swapExecError !== null && (
                    <View style={styles.errorBanner}>
                      <Text selectable style={styles.errorBannerText}>
                        {swapExecError}
                      </Text>
                    </View>
                  )}

                  <Pressable
                    disabled={
                      swapQuoteLoading ||
                      swapExecPhase === 'signing' ||
                      swapExecPhase === 'pending_chain'
                    }
                    onPress={() => {
                      void handleRequestSwapQuote();
                    }}
                    style={({ pressed }) => [
                      styles.softBtnSmall,
                      (swapQuoteLoading ||
                        swapExecPhase === 'signing' ||
                        swapExecPhase === 'pending_chain') &&
                        styles.btnDisabled,
                      pressed && styles.pressedScale,
                    ]}
                  >
                    {swapQuoteLoading ? (
                      <ActivityIndicator
                        size="small"
                        color={WOOD_THEME.inkPrimary}
                      />
                    ) : (
                      <Text style={styles.softBtnSmallText}>
                        Get Swap Quote
                      </Text>
                    )}
                  </Pressable>

                  <Pressable
                    disabled={
                      wallet === null ||
                      swapExecPhase === 'signing' ||
                      swapExecPhase === 'pending_chain'
                    }
                    onPress={() => {
                      void handleExecuteDeepBookSwap();
                    }}
                    style={({ pressed }) => [
                      styles.confirmBtn,
                      (wallet === null ||
                        swapExecPhase === 'signing' ||
                        swapExecPhase === 'pending_chain') &&
                        styles.btnDisabled,
                      pressed && styles.pressedScale,
                    ]}
                  >
                    <Text style={styles.confirmBtnText}>
                      {swapExecPhase === 'signing' ||
                      swapExecPhase === 'pending_chain'
                        ? 'Swapping…'
                        : 'Swap Now'}
                    </Text>
                  </Pressable>
                </>
              ) : (
                <>
                  <View style={styles.tabBar}>
                    {(
                      [
                        {
                          isBid: true,
                          label: `Bid (Buy ${swapSheetPool.baseSymbol})`,
                        },
                        {
                          isBid: false,
                          label: `Ask (Sell ${swapSheetPool.baseSymbol})`,
                        },
                      ] as const
                    ).map((opt) => {
                      const active = limitIsBid === opt.isBid;

                      return (
                        <Pressable
                          key={opt.label}
                          accessibilityRole="tab"
                          accessibilityState={{ selected: active }}
                          onPress={() => {
                            setLimitIsBid(opt.isBid);
                            setLimitExecPhase('idle');
                            setLimitTxDigest(null);
                            setLimitExecError(null);
                          }}
                          style={({ pressed }) => [
                            styles.tabBtn,
                            active && styles.tabBtnActive,
                            pressed && styles.pressedScale,
                          ]}
                        >
                          <Text
                            style={[
                              styles.tabBtnText,
                              active && styles.tabBtnTextActive,
                            ]}
                          >
                            {opt.label}
                          </Text>
                        </Pressable>
                      );
                    })}
                  </View>

                  <View style={styles.sheetCard}>
                    <Text style={styles.eyebrow}>
                      LIMIT PRICE ({swapSheetPool.quoteSymbol} PER{' '}
                      {swapSheetPool.baseSymbol})
                    </Text>
                    <TextInput
                      value={limitPriceText}
                      onChangeText={setLimitPriceText}
                      keyboardType="decimal-pad"
                      placeholder="1.0000"
                      placeholderTextColor={WOOD_THEME.inkMuted}
                      style={styles.textInput}
                    />
                    <Text style={styles.eyebrow}>
                      QUANTITY ({swapSheetPool.baseSymbol})
                    </Text>
                    <TextInput
                      value={limitQtyText}
                      onChangeText={setLimitQtyText}
                      keyboardType="decimal-pad"
                      placeholder="1.0"
                      placeholderTextColor={WOOD_THEME.inkMuted}
                      style={styles.textInput}
                    />
                    <View style={styles.splitLine}>
                      <Text style={styles.splitLabel}>
                        Trade Fee (
                        {(ANVIL_FEE_DEFAULTS.orderWrapperFeeBps / 100).toFixed(
                          2
                        )}
                        %)
                      </Text>
                      <Text style={styles.splitValue}>
                        {formatMistToSui(
                          computeOrderWrapperFeeMist(
                            swapSheetPool.baseSymbol === 'SUI'
                              ? parseDecimalToRawUnits(limitQtyText, 9)
                              : 100_000_000n
                          ),
                          6
                        )}{' '}
                        SUI
                      </Text>
                    </View>
                  </View>

                  {(limitExecPhase === 'signing' ||
                    limitExecPhase === 'pending_chain') && (
                    <View style={styles.sheetCard}>
                      <View style={styles.actionBtnRow}>
                        <ActivityIndicator
                          size="small"
                          color={WOOD_THEME.inkHeading}
                        />
                        <Text style={styles.splitValue}>
                          {limitExecPhase === 'signing'
                            ? 'Preparing Limit Order…'
                            : 'Placing Limit Order…'}
                        </Text>
                      </View>
                    </View>
                  )}

                  {limitExecPhase === 'confirmed' && limitTxDigest !== null && (
                    <View style={styles.sheetCard}>
                      <Text style={styles.confirmedText}>
                        Limit Order placed!
                      </Text>
                      <Pressable
                        onPress={() => {
                          void WebBrowser.openBrowserAsync(
                            getSuiScanTxUrl(limitTxDigest)
                          );
                        }}
                        style={({ pressed }) => [
                          styles.explorerLinkRow,
                          pressed && styles.pressedScale,
                        ]}
                      >
                        <Text style={styles.explorerLinkText}>
                          View Receipt ({formatShortSuiAddress(limitTxDigest)})
                        </Text>
                        <SymbolView
                          name={{
                            ios: 'arrow.up.right.square',
                            android: 'open_in_new',
                            web: 'open_in_new',
                          }}
                          tintColor={WOOD_THEME.ctaWoodBg}
                          size={15}
                        />
                      </Pressable>
                    </View>
                  )}

                  {limitExecError !== null && (
                    <View style={styles.errorBanner}>
                      <Text selectable style={styles.errorBannerText}>
                        {limitExecError}
                      </Text>
                    </View>
                  )}

                  <Pressable
                    disabled={
                      wallet === null ||
                      limitExecPhase === 'signing' ||
                      limitExecPhase === 'pending_chain'
                    }
                    onPress={() => {
                      void handleExecuteDeepBookLimitOrder();
                    }}
                    style={({ pressed }) => [
                      styles.confirmBtn,
                      (wallet === null ||
                        limitExecPhase === 'signing' ||
                        limitExecPhase === 'pending_chain') &&
                        styles.btnDisabled,
                      pressed && styles.pressedScale,
                    ]}
                  >
                    <Text style={styles.confirmBtnText}>
                      {limitExecPhase === 'signing' ||
                      limitExecPhase === 'pending_chain'
                        ? 'Placing Order…'
                        : 'Place Order'}
                    </Text>
                  </Pressable>
                </>
              )}
            </ScrollView>
          </View>
        </View>
      )}

      {buyListing !== null && buyFeeSplit !== null && (
        <View style={styles.sheetOverlayRoot}>
          <Pressable
            accessibilityRole="button"
            accessibilityLabel="Dismiss buy sheet"
            onPress={() => {
              if (buyPhase !== 'signing' && buyPhase !== 'pending_chain') {
                setBuyListing(null);
              }
            }}
            style={styles.sheetBackdrop}
          />
          <View
            style={[
              styles.sheetContainer,
              { paddingBottom: insets.bottom + 16 },
            ]}
          >
            <View style={styles.sheetHandleWrap}>
              <View style={styles.sheetHandlePill} />
            </View>
            <View style={styles.sheetHeaderRow}>
              <Text style={styles.sheetTitle}>Buy {buyListing.name}</Text>
              <Pressable
                accessibilityRole="button"
                accessibilityLabel="Close sheet"
                disabled={buyPhase === 'signing' || buyPhase === 'pending_chain'}
                onPress={() => {
                  setBuyListing(null);
                }}
                style={({ pressed }) => [
                  styles.sheetCloseBtn,
                  pressed && styles.pressedScale,
                ]}
              >
                <SymbolView
                  name={{
                    ios: 'xmark',
                    android: 'close',
                    web: 'close',
                  }}
                  tintColor={WOOD_THEME.inkPrimary}
                  size={16}
                />
              </Pressable>
            </View>
            <ScrollView
              contentContainerStyle={styles.sheetScroll}
              showsVerticalScrollIndicator={false}
              keyboardShouldPersistTaps="handled"
            >
              <View style={styles.sheetCard}>
                <Text style={styles.eyebrow}>ORDER SUMMARY</Text>
                <View style={styles.splitLine}>
                  <Text style={styles.splitLabel}>Listed Price</Text>
                  <Text style={styles.splitValue}>
                    {formatMistToSui(buyFeeSplit.listedPriceMist, 4)} SUI
                  </Text>
                </View>
                <View style={styles.splitLine}>
                  <Text style={styles.splitLabel}>
                    Trade Fee + Royalty (
                    {Math.round(buyFeeSplit.totalFeeBps / 100)}%)
                  </Text>
                  <Text style={styles.splitValue}>
                    {formatMistToSui(buyFeeSplit.feeMist, 4)} SUI
                  </Text>
                </View>
                <View style={styles.splitLine}>
                  <Text style={styles.splitLabel}>Total (+ network fee)</Text>
                  <Text style={styles.splitValue}>
                    {formatMistToSui(buyFeeSplit.totalBuyerMist, 4)} SUI
                  </Text>
                </View>
              </View>

              {buyPhase === 'confirmed' && buyTxDigest !== null && (
                <Pressable
                  onPress={() => {
                    void WebBrowser.openBrowserAsync(
                      getSuiScanTxUrl(buyTxDigest)
                    );
                  }}
                  style={({ pressed }) => [
                    styles.sheetCard,
                    pressed && styles.pressedScale,
                  ]}
                >
                  <Text style={styles.confirmedText}>
                    Purchased! Tap to View Receipt.
                  </Text>
                </Pressable>
              )}

              {buyError !== null && (
                <View style={styles.errorBanner}>
                  <Text selectable style={styles.errorBannerText}>
                    {buyError}
                  </Text>
                </View>
              )}

              <Pressable
                disabled={
                  buyPhase === 'signing' ||
                  buyPhase === 'pending_chain' ||
                  buyPhase === 'confirmed'
                }
                onPress={() => {
                  void handleConfirmKioskBuy();
                }}
                style={({ pressed }) => [
                  styles.confirmBtn,
                  (buyPhase === 'signing' ||
                    buyPhase === 'pending_chain' ||
                    buyPhase === 'confirmed') &&
                    styles.btnDisabled,
                  pressed && styles.pressedScale,
                ]}
              >
                <Text style={styles.confirmBtnText}>
                  {buyPhase === 'confirmed'
                    ? 'Purchased'
                    : buyPhase === 'pending_chain' || buyPhase === 'signing'
                      ? 'Completing…'
                      : `Buy for ${formatMistToSui(buyFeeSplit.totalBuyerMist, 4)} SUI`}
                </Text>
              </Pressable>
            </ScrollView>
          </View>
        </View>
      )}

      {listSheetOpen && (
        <View style={styles.sheetOverlayRoot}>
          <Pressable
            accessibilityRole="button"
            accessibilityLabel="Dismiss listing sheet"
            onPress={() => {
              if (listPhase !== 'signing' && listPhase !== 'pending_chain') {
                setListSheetOpen(false);
              }
            }}
            style={styles.sheetBackdrop}
          />
          <View
            style={[
              styles.sheetContainer,
              { paddingBottom: insets.bottom + 16 },
            ]}
          >
            <View style={styles.sheetHandleWrap}>
              <View style={styles.sheetHandlePill} />
            </View>
            <View style={styles.sheetHeaderRow}>
              <Text style={styles.sheetTitle}>List Heirloom for Sale</Text>
              <Pressable
                accessibilityRole="button"
                accessibilityLabel="Close sheet"
                disabled={
                  listPhase === 'signing' || listPhase === 'pending_chain'
                }
                onPress={() => {
                  setListSheetOpen(false);
                }}
                style={({ pressed }) => [
                  styles.sheetCloseBtn,
                  pressed && styles.pressedScale,
                ]}
              >
                <SymbolView
                  name={{
                    ios: 'xmark',
                    android: 'close',
                    web: 'close',
                  }}
                  tintColor={WOOD_THEME.inkPrimary}
                  size={16}
                />
              </Pressable>
            </View>
            <ScrollView
              contentContainerStyle={styles.sheetScroll}
              showsVerticalScrollIndicator={false}
              keyboardShouldPersistTaps="handled"
            >
              <View style={styles.sheetCard}>
                <Text style={styles.eyebrow}>SELECT OWNED HEIRLOOM</Text>
                {ownedCollectibles.map((asset) => {
                  const selected =
                    selectedListAsset?.objectId === asset.objectId;

                  return (
                    <Pressable
                      key={asset.objectId}
                      onPress={() => {
                        setSelectedListAsset(asset);
                      }}
                      style={({ pressed }) => [
                        styles.assetChoiceRow,
                        selected && styles.assetChoiceRowSelected,
                        pressed && styles.pressedScale,
                      ]}
                    >
                      <Text style={styles.rowTitle} numberOfLines={1}>
                        {asset.title}
                      </Text>
                      <Text style={styles.rowSub}>
                        {formatShortSuiAddress(asset.objectId)}
                      </Text>
                    </Pressable>
                  );
                })}
              </View>

              <View style={styles.sheetCard}>
                <Text style={styles.eyebrow}>ASK PRICE (SUI)</Text>
                <TextInput
                  value={listPriceText}
                  onChangeText={setListPriceText}
                  keyboardType="decimal-pad"
                  placeholder="2.5"
                  placeholderTextColor={WOOD_THEME.inkMuted}
                  style={styles.textInput}
                />
              </View>

              {listPhase === 'confirmed' && listTxDigest !== null && (
                <Pressable
                  onPress={() => {
                    void WebBrowser.openBrowserAsync(
                      getSuiScanTxUrl(listTxDigest)
                    );
                  }}
                  style={({ pressed }) => [
                    styles.sheetCard,
                    pressed && styles.pressedScale,
                  ]}
                >
                  <Text style={styles.confirmedText}>
                    Listed for sale! Tap to View Receipt.
                  </Text>
                </Pressable>
              )}

              {listError !== null && (
                <View style={styles.errorBanner}>
                  <Text selectable style={styles.errorBannerText}>
                    {listError}
                  </Text>
                </View>
              )}

              <Pressable
                disabled={
                  selectedListAsset === null ||
                  listPhase === 'signing' ||
                  listPhase === 'pending_chain' ||
                  listPhase === 'confirmed'
                }
                onPress={() => {
                  void handleConfirmKioskList();
                }}
                style={({ pressed }) => [
                  styles.confirmBtn,
                  (selectedListAsset === null ||
                    listPhase === 'signing' ||
                    listPhase === 'pending_chain' ||
                    listPhase === 'confirmed') &&
                    styles.btnDisabled,
                  pressed && styles.pressedScale,
                ]}
              >
                <Text style={styles.confirmBtnText}>
                  {listPhase === 'confirmed'
                    ? 'Listed'
                    : listPhase === 'pending_chain' || listPhase === 'signing'
                      ? 'Listing…'
                      : 'List for Sale'}
                </Text>
              </Pressable>
            </ScrollView>
          </View>
        </View>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  screenRoot: {
    flex: 1,
    backgroundColor: WOOD_THEME.sheetBg,
  },
  listContent: {
    padding: 14,
    paddingBottom: 32,
  },
  headerContainer: {
    gap: 10,
    marginBottom: 10,
  },
  topSummaryCard: {
    backgroundColor: WOOD_THEME.cardBg,
    borderRadius: 20,
    borderCurve: 'continuous',
    borderWidth: 2,
    borderColor: WOOD_THEME.sheetBorder,
    padding: 14,
  },
  topSummaryRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 10,
  },
  summaryInfo: {
    flex: 1,
    minWidth: 0,
    gap: 2,
  },
  eyebrow: {
    color: WOOD_THEME.inkMuted,
    fontSize: 10,
    fontWeight: '800',
    letterSpacing: 0.7,
    flexShrink: 1,
  },
  summaryHeadline: {
    color: WOOD_THEME.inkPrimary,
    fontSize: 19,
    fontWeight: '900',
  },
  summarySub: {
    color: WOOD_THEME.inkSecondary,
    fontSize: 12,
    fontWeight: '700',
    fontVariant: ['tabular-nums'],
  },
  errorBanner: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    backgroundColor: WOOD_THEME.ctaDangerSoftBg,
    borderRadius: 18,
    borderCurve: 'continuous',
    borderWidth: 1.5,
    borderColor: WOOD_THEME.ctaDangerBg,
    padding: 10,
  },
  errorBannerText: {
    flex: 1,
    flexShrink: 1,
    color: WOOD_THEME.ctaDangerText,
    fontSize: 11.5,
    fontWeight: '700',
  },
  retryPill: {
    minHeight: 44,
    minWidth: 44,
    borderRadius: 8,
    borderCurve: 'continuous',
    backgroundColor: WOOD_THEME.ctaDangerBg,
    paddingHorizontal: 12,
    alignItems: 'center',
    justifyContent: 'center',
    flexShrink: 0,
  },
  retryPillText: {
    color: WOOD_THEME.inkOnDark,
    fontSize: 11,
    fontWeight: '800',
  },
  tabBar: {
    flexDirection: 'row',
    backgroundColor: WOOD_THEME.sheetDeepBg,
    borderRadius: 16,
    borderCurve: 'continuous',
    padding: 4,
    gap: 4,
  },
  tabBtn: {
    flex: 1,
    minHeight: 44,
    borderRadius: 12,
    borderCurve: 'continuous',
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: 6,
  },
  tabBtnActive: {
    backgroundColor: WOOD_THEME.tabActiveBg,
    borderWidth: 1.5,
    borderColor: WOOD_THEME.tabActiveBorder,
  },
  tabBtnText: {
    color: WOOD_THEME.inkSecondary,
    fontSize: 12,
    fontWeight: '800',
  },
  tabBtnTextActive: {
    color: WOOD_THEME.inkPrimary,
  },
  rowCard: {
    backgroundColor: WOOD_THEME.cardBg,
    borderRadius: 22,
    borderCurve: 'continuous',
    borderWidth: 1.5,
    borderColor: WOOD_THEME.cardBorder,
    padding: 12,
    marginBottom: 10,
    gap: 10,
  },
  listCtaCard: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    backgroundColor: WOOD_THEME.cardHighlightBg,
    borderRadius: 22,
    borderCurve: 'continuous',
    borderWidth: 1.5,
    borderColor: WOOD_THEME.tabActiveBorder,
    padding: 12,
    marginBottom: 10,
  },
  tokenTopRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
  },
  tokenIcon: {
    width: 48,
    height: 48,
    borderRadius: 10,
    borderCurve: 'continuous',
    backgroundColor: WOOD_THEME.cardMutedBg,
    borderWidth: 1,
    borderColor: WOOD_THEME.imageOutline,
    flexShrink: 0,
  },
  kioskRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
  },
  kioskThumb: {
    width: 64,
    height: 64,
    borderRadius: 10,
    borderCurve: 'continuous',
    backgroundColor: WOOD_THEME.cardMutedBg,
    borderWidth: 1,
    borderColor: WOOD_THEME.imageOutline,
    flexShrink: 0,
  },
  rowInfo: {
    flex: 1,
    minWidth: 0,
    gap: 3,
  },
  rowTitle: {
    color: WOOD_THEME.inkPrimary,
    fontSize: 13.5,
    fontWeight: '900',
    flexShrink: 1,
  },
  rowSub: {
    color: WOOD_THEME.inkSecondary,
    fontSize: 11.5,
    fontWeight: '600',
    flexShrink: 1,
    fontVariant: ['tabular-nums'],
  },
  badgeLine: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
  },
  tagRow: {
    flexDirection: 'row',
    alignItems: 'center',
    flexWrap: 'wrap',
    gap: 6,
    marginTop: 2,
  },
  goldTag: {
    backgroundColor: WOOD_THEME.badgeGoldBg,
    borderRadius: 999,
    borderCurve: 'continuous',
    borderWidth: 1,
    borderColor: WOOD_THEME.badgeGoldBorder,
    paddingHorizontal: 7,
    paddingVertical: 1,
  },
  goldTagText: {
    color: WOOD_THEME.badgeGoldText,
    fontSize: 9.5,
    fontWeight: '800',
  },
  priceInline: {
    color: WOOD_THEME.inkHeading,
    fontSize: 11.5,
    fontWeight: '800',
    fontVariant: ['tabular-nums'],
    flexShrink: 0,
  },
  balanceCol: {
    alignItems: 'flex-end',
    flexShrink: 0,
  },
  balanceText: {
    color: WOOD_THEME.inkHeading,
    fontSize: 17,
    fontWeight: '900',
    fontVariant: ['tabular-nums'],
  },
  balanceUnit: {
    color: WOOD_THEME.inkMuted,
    fontSize: 10,
    fontWeight: '700',
  },
  actionBtnRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  goldBtnSmall: {
    minHeight: 44,
    minWidth: 44,
    borderRadius: 10,
    borderCurve: 'continuous',
    backgroundColor: WOOD_THEME.ctaGoldBg,
    borderWidth: 1.5,
    borderColor: WOOD_THEME.ctaGoldBorder,
    paddingHorizontal: 14,
    alignItems: 'center',
    justifyContent: 'center',
    flexShrink: 0,
  },
  goldBtnSmallText: {
    color: WOOD_THEME.inkPrimary,
    fontSize: 12,
    fontWeight: '900',
  },
  softBtnSmall: {
    minHeight: 44,
    minWidth: 44,
    borderRadius: 10,
    borderCurve: 'continuous',
    backgroundColor: WOOD_THEME.ctaWoodSoftBg,
    borderWidth: 1.5,
    borderColor: WOOD_THEME.cardBorder,
    paddingHorizontal: 14,
    alignItems: 'center',
    justifyContent: 'center',
    flexShrink: 0,
  },
  softBtnSmallText: {
    color: WOOD_THEME.inkPrimary,
    fontSize: 12,
    fontWeight: '800',
  },
  poolStatsRow: {
    flexDirection: 'row',
    gap: 10,
  },
  poolStatBox: {
    flex: 1,
    minWidth: 0,
    backgroundColor: WOOD_THEME.cardMutedBg,
    borderRadius: 10,
    borderCurve: 'continuous',
    padding: 10,
    gap: 2,
  },
  poolStatVal: {
    color: WOOD_THEME.inkPrimary,
    fontSize: 15,
    fontWeight: '900',
    fontVariant: ['tabular-nums'],
    flexShrink: 0,
  },
  poolStatSub: {
    color: WOOD_THEME.inkHeading,
    fontSize: 12.5,
    fontWeight: '800',
    fontVariant: ['tabular-nums'],
    flexShrink: 0,
  },
  explorerLinkRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    minHeight: 44,
    paddingTop: 2,
    gap: 8,
  },
  explorerLinkText: {
    color: WOOD_THEME.ctaWoodBg,
    fontSize: 12,
    fontWeight: '800',
    flexShrink: 1,
  },
  splitLine: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 8,
  },
  splitLabel: {
    flex: 1,
    flexShrink: 1,
    color: WOOD_THEME.inkSecondary,
    fontSize: 12,
    fontWeight: '700',
  },
  splitValue: {
    color: WOOD_THEME.inkPrimary,
    fontSize: 12,
    fontWeight: '800',
    fontVariant: ['tabular-nums'],
    flexShrink: 0,
  },
  sheetOverlayRoot: {
    position: 'absolute',
    top: 0,
    right: 0,
    bottom: 0,
    left: 0,
    zIndex: 50,
    justifyContent: 'flex-end',
  },
  sheetBackdrop: {
    position: 'absolute',
    top: 0,
    right: 0,
    bottom: 0,
    left: 0,
    backgroundColor: WOOD_THEME.backdrop,
  },
  sheetContainer: {
    width: '100%',
    maxHeight: '86%',
    backgroundColor: WOOD_THEME.sheetBg,
    borderTopLeftRadius: 24,
    borderTopRightRadius: 24,
    borderCurve: 'continuous',
    borderTopWidth: 2,
    borderLeftWidth: 1.5,
    borderRightWidth: 1.5,
    borderColor: WOOD_THEME.sheetBorder,
    paddingHorizontal: 16,
    paddingTop: 10,
  },
  sheetHandleWrap: {
    alignItems: 'center',
    paddingBottom: 10,
  },
  sheetHandlePill: {
    width: 36,
    height: 4,
    borderRadius: 2,
    borderCurve: 'continuous',
    backgroundColor: WOOD_THEME.cardBorder,
  },
  sheetHeaderRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 10,
    marginBottom: 8,
  },
  sheetCloseBtn: {
    minWidth: 44,
    minHeight: 44,
    borderRadius: 12,
    borderCurve: 'continuous',
    backgroundColor: WOOD_THEME.ctaWoodSoftBg,
    borderWidth: 1.5,
    borderColor: WOOD_THEME.cardBorder,
    alignItems: 'center',
    justifyContent: 'center',
    flexShrink: 0,
  },
  sheetScroll: {
    gap: 12,
    paddingBottom: 8,
  },
  sheetTitle: {
    flex: 1,
    flexShrink: 1,
    color: WOOD_THEME.inkHeading,
    fontSize: 17,
    fontWeight: '900',
  },
  sheetCard: {
    backgroundColor: WOOD_THEME.cardBg,
    borderRadius: 22,
    borderCurve: 'continuous',
    borderWidth: 1.5,
    borderColor: WOOD_THEME.cardBorder,
    padding: 12,
    gap: 8,
  },
  textInput: {
    minHeight: 46,
    borderRadius: 10,
    borderCurve: 'continuous',
    borderWidth: 1.5,
    borderColor: WOOD_THEME.cardBorder,
    backgroundColor: WOOD_THEME.cardMutedBg,
    paddingHorizontal: 12,
    color: WOOD_THEME.inkPrimary,
    fontSize: 15,
    fontWeight: '800',
    fontVariant: ['tabular-nums'],
  },
  assetChoiceRow: {
    minHeight: 44,
    borderRadius: 10,
    borderCurve: 'continuous',
    borderWidth: 1.5,
    borderColor: WOOD_THEME.cardBorder,
    backgroundColor: WOOD_THEME.cardMutedBg,
    padding: 10,
    gap: 2,
    justifyContent: 'center',
  },
  assetChoiceRowSelected: {
    borderColor: WOOD_THEME.ctaGoldBorder,
    backgroundColor: WOOD_THEME.badgeGoldBg,
  },
  confirmBtn: {
    minHeight: 48,
    borderRadius: 14,
    borderCurve: 'continuous',
    backgroundColor: WOOD_THEME.ctaGoldBg,
    borderWidth: 2,
    borderColor: WOOD_THEME.ctaGoldBorder,
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: 14,
  },
  confirmBtnText: {
    color: WOOD_THEME.inkPrimary,
    fontSize: 14,
    fontWeight: '900',
  },
  confirmedText: {
    color: WOOD_THEME.ctaGreenBg,
    fontSize: 13,
    fontWeight: '900',
  },
  bidPriceText: {
    color: WOOD_THEME.ctaGreenBg,
    fontSize: 12,
    fontWeight: '800',
    fontVariant: ['tabular-nums'],
    flexShrink: 0,
  },
  askPriceText: {
    color: WOOD_THEME.ctaDangerText,
    fontSize: 12,
    fontWeight: '800',
    fontVariant: ['tabular-nums'],
    flexShrink: 0,
  },
  btnDisabled: {
    opacity: 0.45,
  },
  pressedScale: {
    transform: [{ scale: 0.96 }],
  },
});
