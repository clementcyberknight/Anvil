import { BottomSheet } from '@expo/ui';
import { FlashList } from '@shopify/flash-list';
import * as Haptics from 'expo-haptics';
import { Image } from 'expo-image';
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

import { WOOD_THEME } from '@/components/town/wood-theme';
import {
  ANVIL_COLLECTIBLE_CATALOG,
  ANVIL_COMMODITY_DISPLAY,
  TREASURY_EMBLEM_URLS,
  type CollectibleCatalogSeed,
  type CommodityDisplayMeta,
} from '@/constants/phase4-catalog';
import {
  ANVIL_CONTRACT_OBJECTS,
  ANVIL_FEE_DEFAULTS,
} from '@/constants/sui-contracts';
import {
  ensureLocalSuiWallet,
  formatShortSuiAddress,
  type LocalSuiWalletSummary,
  signAndExecuteSuiTransaction,
} from '@/lib/sui-wallet';
import {
  buildKioskBuyTransaction,
  buildKioskListTransaction,
  computeKioskFeeSplitMist,
  fetchCommodityBalances,
  fetchOwnedAnvilAssets,
  formatMistToSui,
  getSuiScanObjectUrl,
  getSuiScanTxUrl,
  MIST_PER_SUI,
  type CommodityBalanceSnapshot,
  type OwnedAnvilAsset,
} from '@/lib/sui/sui-client';
import {
  fetchExchangeOverview,
  fetchKioskListings,
  fetchTreasuryTransparency,
  requestCommodityBridgeQuote,
  type CommodityBridgeDirection,
  type CommodityBridgeQuotePayload,
  type ExchangeCommodityOverview,
  type ExchangeOverviewPayload,
  type KioskListingRecord,
  type TreasuryTransparencyPayload,
} from '@/lib/sync/phase4-sync';

type ExchangeTab = 'COMMODITIES' | 'KIOSK' | 'TREASURY';

type TxPhase = 'idle' | 'signing' | 'pending_chain' | 'confirmed' | 'failed';

type ExchangeListRow =
  | {
      readonly rowKind: 'COMMODITY';
      readonly key: string;
      readonly meta: CommodityDisplayMeta;
      readonly balance: CommodityBalanceSnapshot | null;
      readonly overview: ExchangeCommodityOverview | null;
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
    useState<CommodityBridgeDirection>('DEPOSIT');

  const [bridgeAmountText, setBridgeAmountText] = useState<string>('10');
  const [bridgeQuoteLoading, setBridgeQuoteLoading] = useState<boolean>(false);

  const [bridgeQuote, setBridgeQuote] =
    useState<CommodityBridgeQuotePayload | null>(null);

  const [bridgeError, setBridgeError] = useState<string | null>(null);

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

      const [balRes, ovRes, kioskRes, trRes, assetsRes] =
        await Promise.allSettled([
          fetchCommodityBalances(walletSummary.suiAddress),
          fetchExchangeOverview(),
          fetchKioskListings(),
          fetchTreasuryTransparency(),
          fetchOwnedAnvilAssets(walletSummary.suiAddress),
        ]);

      const issues: string[] = [];

      if (balRes.status === 'fulfilled') {
        setCommodityBalances(balRes.value);
      } else {
        issues.push('Could not load Sui commodity token balances.');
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

  useEffect(() => {
    let cancelled = false;

    const runInitial = async (): Promise<void> => {
      try {
        const walletSummary = await ensureLocalSuiWallet();

        if (cancelled) {
          return;
        }

        setWallet(walletSummary);

        const [balRes, ovRes, kioskRes, trRes, assetsRes] =
          await Promise.allSettled([
            fetchCommodityBalances(walletSummary.suiAddress),
            fetchExchangeOverview(),
            fetchKioskListings(),
            fetchTreasuryTransparency(),
            fetchOwnedAnvilAssets(walletSummary.suiAddress),
          ]);

        if (cancelled) {
          return;
        }

        const issues: string[] = [];

        if (balRes.status === 'fulfilled') {
          setCommodityBalances(balRes.value);
        } else {
          issues.push('Could not load Sui commodity token balances.');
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
  }, []);

  const handleOpenBridgeSheet = (
    symbol: string,
    direction: CommodityBridgeDirection
  ): void => {
    setBridgeSymbol(symbol);
    setBridgeDirection(direction);
    setBridgeQuote(null);
    setBridgeError(null);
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
    setBridgeQuote(null);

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
          : 'Could not complete Kiosk purchase.'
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
        err instanceof Error ? err.message : 'Could not list NFT on Kiosk.'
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
      title: 'Anvil FeeVault',
      subtitle: 'Receives platform fees (15% store, 10% buyback, 10% kiosk)',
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
      title: 'TreasuryLiquidityPool',
      subtitle: 'Holds 85% net store principal backing perpetual buybacks',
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
      title: 'RewardPool',
      subtitle: 'Funds achievement Reward Vouchers separately from buybacks',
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
            <Text style={styles.eyebrow}>FROSTPEAK EXCHANGE · SUI TESTNET</Text>
            <Text style={styles.summaryHeadline}>
              {activeTab === 'COMMODITIES'
                ? '5 Backed Commodities'
                : activeTab === 'KIOSK'
                  ? '16 Perpetual Collectibles'
                  : 'On-Chain Pool Ledgers'}
            </Text>
            <Text style={styles.summarySub}>
              {wallet !== null
                ? `Wallet ${wallet.shortAddress}`
                : 'Preparing Sui wallet…'}
              {kioskListings.length > 0 && activeTab === 'KIOSK'
                ? ` · ${kioskListings.length} live listing${
                    kioskListings.length === 1 ? '' : 's'
                  }`
                : ''}
            </Text>
          </View>
          <Pressable
            accessibilityRole="button"
            accessibilityLabel="Refresh exchange data"
            disabled={isRefreshing}
            onPress={() => {
              void loadExchangeState(true);
            }}
            style={({ pressed }) => [
              styles.iconBtn,
              pressed && styles.pressedScale,
            ]}
          >
            {isRefreshing ? (
              <ActivityIndicator size="small" color={WOOD_THEME.inkPrimary} />
            ) : (
              <SymbolView
                name={{
                  ios: 'arrow.clockwise',
                  android: 'refresh',
                  web: 'refresh',
                }}
                tintColor={WOOD_THEME.inkPrimary}
                size={18}
              />
            )}
          </Pressable>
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
            style={styles.retryPill}
          >
            <Text style={styles.retryPillText}>Retry</Text>
          </Pressable>
        </View>
      )}

      <View style={styles.tabBar}>
        {(
          [
            { key: 'COMMODITIES', label: 'Commodities' },
            { key: 'KIOSK', label: 'Heirlooms' },
            { key: 'TREASURY', label: 'Treasury' },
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
              style={[styles.tabBtn, active && styles.tabBtnActive]}
            >
              <Text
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
                    <Text style={styles.balanceUnit}>on-chain</Text>
                  </View>
                </View>

                <View style={styles.actionBtnRow}>
                  <Pressable
                    onPress={() => {
                      handleOpenBridgeSheet(meta.symbol, 'DEPOSIT');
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
                      handleOpenBridgeSheet(meta.symbol, 'WITHDRAW');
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

          if (row.rowKind === 'LIST_OWNED_BTN') {
            return (
              <View style={styles.listCtaCard}>
                <View style={styles.rowInfo}>
                  <Text style={styles.rowTitle}>
                    List an Owned Collectible ({ownedCollectibles.length})
                  </Text>
                  <Text style={styles.rowSub}>
                    Kiosk trades enforce AnvilRoyaltyRule (5% platform + 5%
                    royalty).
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
                  <Text style={styles.goldBtnSmallText}>List NFT</Text>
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
                    <Text style={styles.eyebrow}>LIVE BALANCE</Text>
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
                  style={styles.explorerLinkRow}
                >
                  <Text style={styles.explorerLinkText}>
                    Inspect {formatShortSuiAddress(row.objectId)} on SuiScan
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
              <Text style={styles.eyebrow}>TRANSPARENT FEE &amp; SPLIT POLICY</Text>
              <View style={styles.splitLine}>
                <Text style={styles.splitLabel}>Store Primary Purchase</Text>
                <Text style={styles.splitValue}>
                  {storeFeePct}% FeeVault / {100 - storeFeePct}% Pool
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
                <Text style={styles.splitLabel}>Official Kiosk Resale</Text>
                <Text style={styles.splitValue}>5% platform + 5% royalty</Text>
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

      <BottomSheet
        isPresented={bridgeSymbol !== null}
        onDismiss={() => {
          setBridgeSymbol(null);
          setBridgeQuote(null);
          setBridgeError(null);
        }}
        snapPoints={['half', 'full']}
        containerColor={WOOD_THEME.sheetBg}
      >
        {bridgeSymbol !== null && (
          <ScrollView contentContainerStyle={styles.sheetScroll}>
            <Text style={styles.sheetTitle}>
              {bridgeDirection === 'DEPOSIT' ? 'Bridge In' : 'Bridge Out'}{' '}
              {bridgeSymbol}
            </Text>
            <Text style={styles.rowSub}>
              1:1 backed integer commodity token on Sui Testnet. Request a live
              server quote before bridging.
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
                <Text style={styles.eyebrow}>LIVE BRIDGE QUOTE</Text>
                <View style={styles.splitLine}>
                  <Text style={styles.splitLabel}>Amount</Text>
                  <Text style={styles.splitValue}>
                    {bridgeQuote.amount} {bridgeQuote.symbol}
                  </Text>
                </View>
                <View style={styles.splitLine}>
                  <Text style={styles.splitLabel}>
                    Fee ({(bridgeQuote.feeBps / 100).toFixed(2)}%)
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
              </View>
            )}

            {bridgeError !== null && (
              <View style={styles.errorBanner}>
                <Text selectable style={styles.errorBannerText}>
                  {bridgeError}
                </Text>
              </View>
            )}

            <Pressable
              disabled={bridgeQuoteLoading}
              onPress={() => {
                void handleRequestBridgeQuote();
              }}
              style={({ pressed }) => [
                styles.confirmBtn,
                bridgeQuoteLoading && styles.btnDisabled,
                pressed && styles.pressedScale,
              ]}
            >
              {bridgeQuoteLoading ? (
                <ActivityIndicator size="small" color={WOOD_THEME.inkPrimary} />
              ) : (
                <Text style={styles.confirmBtnText}>Request Bridge Quote</Text>
              )}
            </Pressable>
          </ScrollView>
        )}
      </BottomSheet>

      <BottomSheet
        isPresented={buyListing !== null}
        onDismiss={() => {
          if (buyPhase !== 'signing' && buyPhase !== 'pending_chain') {
            setBuyListing(null);
          }
        }}
        snapPoints={['half', 'full']}
        containerColor={WOOD_THEME.sheetBg}
      >
        {buyListing !== null && buyFeeSplit !== null && (
          <ScrollView contentContainerStyle={styles.sheetScroll}>
            <Text style={styles.sheetTitle}>Buy {buyListing.name}</Text>
            <View style={styles.sheetCard}>
              <Text style={styles.eyebrow}>KIOSK ORDER BREAKDOWN</Text>
              <View style={styles.splitLine}>
                <Text style={styles.splitLabel}>Listed Price</Text>
                <Text style={styles.splitValue}>
                  {formatMistToSui(buyFeeSplit.listedPriceMist, 4)} SUI
                </Text>
              </View>
              <View style={styles.splitLine}>
                <Text style={styles.splitLabel}>
                  Platform + Royalty ({Math.round(buyFeeSplit.totalFeeBps / 100)}
                  %)
                </Text>
                <Text style={styles.splitValue}>
                  {formatMistToSui(buyFeeSplit.feeMist, 4)} SUI
                </Text>
              </View>
              <View style={styles.splitLine}>
                <Text style={styles.splitLabel}>Total Charge (+ gas)</Text>
                <Text style={styles.splitValue}>
                  {formatMistToSui(buyFeeSplit.totalBuyerMist, 4)} SUI
                </Text>
              </View>
            </View>

            {buyPhase === 'confirmed' && buyTxDigest !== null && (
              <Pressable
                onPress={() => {
                  void WebBrowser.openBrowserAsync(getSuiScanTxUrl(buyTxDigest));
                }}
                style={styles.sheetCard}
              >
                <Text style={styles.confirmedText}>
                  Purchased! Tap to view on SuiScan.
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
                    ? 'Submitting…'
                    : `Buy for ${formatMistToSui(buyFeeSplit.totalBuyerMist, 4)} SUI`}
              </Text>
            </Pressable>
          </ScrollView>
        )}
      </BottomSheet>

      <BottomSheet
        isPresented={listSheetOpen}
        onDismiss={() => {
          if (listPhase !== 'signing' && listPhase !== 'pending_chain') {
            setListSheetOpen(false);
          }
        }}
        snapPoints={['half', 'full']}
        containerColor={WOOD_THEME.sheetBg}
      >
        <ScrollView contentContainerStyle={styles.sheetScroll}>
          <Text style={styles.sheetTitle}>List Collectible on Kiosk</Text>

          <View style={styles.sheetCard}>
            <Text style={styles.eyebrow}>SELECT OWNED NFT</Text>
            {ownedCollectibles.map((asset) => {
              const selected =
                selectedListAsset?.objectId === asset.objectId;

              return (
                <Pressable
                  key={asset.objectId}
                  onPress={() => {
                    setSelectedListAsset(asset);
                  }}
                  style={[
                    styles.assetChoiceRow,
                    selected && styles.assetChoiceRowSelected,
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
                void WebBrowser.openBrowserAsync(getSuiScanTxUrl(listTxDigest));
              }}
              style={styles.sheetCard}
            >
              <Text style={styles.confirmedText}>
                Listed on Kiosk! Tap to view on SuiScan.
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
                  : 'Create Kiosk Listing'}
            </Text>
          </Pressable>
        </ScrollView>
      </BottomSheet>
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
    borderRadius: 18,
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
    gap: 2,
  },
  eyebrow: {
    color: WOOD_THEME.inkMuted,
    fontSize: 10,
    fontWeight: '800',
    letterSpacing: 0.7,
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
  },
  iconBtn: {
    minWidth: 44,
    minHeight: 44,
    borderRadius: 12,
    backgroundColor: WOOD_THEME.ctaWoodSoftBg,
    borderWidth: 1.5,
    borderColor: WOOD_THEME.cardBorder,
    alignItems: 'center',
    justifyContent: 'center',
  },
  errorBanner: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    backgroundColor: WOOD_THEME.ctaDangerSoftBg,
    borderRadius: 18,
    borderWidth: 1.5,
    borderColor: WOOD_THEME.ctaDangerBg,
    padding: 10,
  },
  errorBannerText: {
    flex: 1,
    color: WOOD_THEME.ctaDangerText,
    fontSize: 11.5,
    fontWeight: '700',
  },
  retryPill: {
    minHeight: 44,
    borderRadius: 8,
    backgroundColor: WOOD_THEME.ctaDangerBg,
    paddingHorizontal: 10,
    alignItems: 'center',
    justifyContent: 'center',
  },
  retryPillText: {
    color: WOOD_THEME.inkOnDark,
    fontSize: 11,
    fontWeight: '800',
  },
  tabBar: {
    flexDirection: 'row',
    backgroundColor: WOOD_THEME.sheetDeepBg,
    borderRadius: 14,
    padding: 4,
    gap: 4,
  },
  tabBtn: {
    flex: 1,
    minHeight: 44,
    borderRadius: 10,
    alignItems: 'center',
    justifyContent: 'center',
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
    borderRadius: 16,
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
    backgroundColor: WOOD_THEME.cardMutedBg,
    borderWidth: 1,
    borderColor: WOOD_THEME.imageOutline,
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
    backgroundColor: WOOD_THEME.cardMutedBg,
    borderWidth: 1,
    borderColor: WOOD_THEME.imageOutline,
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
  },
  rowSub: {
    color: WOOD_THEME.inkSecondary,
    fontSize: 11.5,
    fontWeight: '600',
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
  },
  balanceCol: {
    alignItems: 'flex-end',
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
    gap: 8,
  },
  goldBtnSmall: {
    minHeight: 44,
    borderRadius: 10,
    backgroundColor: WOOD_THEME.ctaGoldBg,
    borderWidth: 1.5,
    borderColor: WOOD_THEME.ctaGoldBorder,
    paddingHorizontal: 14,
    alignItems: 'center',
    justifyContent: 'center',
  },
  goldBtnSmallText: {
    color: WOOD_THEME.inkPrimary,
    fontSize: 12,
    fontWeight: '900',
  },
  softBtnSmall: {
    minHeight: 44,
    borderRadius: 10,
    backgroundColor: WOOD_THEME.ctaWoodSoftBg,
    borderWidth: 1.5,
    borderColor: WOOD_THEME.cardBorder,
    paddingHorizontal: 14,
    alignItems: 'center',
    justifyContent: 'center',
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
    backgroundColor: WOOD_THEME.cardMutedBg,
    borderRadius: 10,
    padding: 10,
    gap: 2,
  },
  poolStatVal: {
    color: WOOD_THEME.inkPrimary,
    fontSize: 15,
    fontWeight: '900',
    fontVariant: ['tabular-nums'],
  },
  poolStatSub: {
    color: WOOD_THEME.inkHeading,
    fontSize: 12.5,
    fontWeight: '800',
    fontVariant: ['tabular-nums'],
  },
  explorerLinkRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    minHeight: 44,
    paddingTop: 2,
  },
  explorerLinkText: {
    color: WOOD_THEME.ctaWoodBg,
    fontSize: 12,
    fontWeight: '800',
  },
  splitLine: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 8,
  },
  splitLabel: {
    flex: 1,
    color: WOOD_THEME.inkSecondary,
    fontSize: 12,
    fontWeight: '700',
  },
  splitValue: {
    color: WOOD_THEME.inkPrimary,
    fontSize: 12,
    fontWeight: '800',
    fontVariant: ['tabular-nums'],
  },
  sheetScroll: {
    gap: 12,
    paddingBottom: 24,
  },
  sheetTitle: {
    color: WOOD_THEME.inkHeading,
    fontSize: 17,
    fontWeight: '900',
  },
  sheetCard: {
    backgroundColor: WOOD_THEME.cardBg,
    borderRadius: 14,
    borderWidth: 1.5,
    borderColor: WOOD_THEME.cardBorder,
    padding: 12,
    gap: 8,
  },
  textInput: {
    minHeight: 46,
    borderRadius: 10,
    borderWidth: 1.5,
    borderColor: WOOD_THEME.cardBorder,
    backgroundColor: WOOD_THEME.cardMutedBg,
    paddingHorizontal: 12,
    color: WOOD_THEME.inkPrimary,
    fontSize: 15,
    fontWeight: '800',
  },
  assetChoiceRow: {
    borderRadius: 10,
    borderWidth: 1.5,
    borderColor: WOOD_THEME.cardBorder,
    backgroundColor: WOOD_THEME.cardMutedBg,
    padding: 10,
    gap: 2,
  },
  assetChoiceRowSelected: {
    borderColor: WOOD_THEME.ctaGoldBorder,
    backgroundColor: WOOD_THEME.badgeGoldBg,
  },
  confirmBtn: {
    minHeight: 48,
    borderRadius: 12,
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
  btnDisabled: {
    opacity: 0.45,
  },
  pressedScale: {
    transform: [{ scale: 0.96 }],
  },
});
