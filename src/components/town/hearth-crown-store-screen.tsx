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
  View,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import type { SFSymbol } from 'sf-symbols-typescript';

import { WalletSettingsModal } from '@/components/town/wallet-settings-modal';
import { WOOD_THEME } from '@/components/town/wood-theme';
import {
  ANVIL_CONTRACT_OBJECTS,
  ANVIL_FEE_DEFAULTS,
  type AnvilSkuKindCode,
} from '@/constants/sui-contracts';
import { sessionStorage } from '@/lib/storage';
import {
  ensureLocalSuiWallet,
  formatShortSuiAddress,
  loadPendingStoreTxDigests,
  type LocalSuiWalletSummary,
  signAndExecuteSuiTransaction,
} from '@/lib/sui-wallet';
import {
  buildBuybackTransaction,
  buildStorePurchaseTransaction,
  computeStoreFeeSplitMist,
  DEFAULT_STORE_GAS_BUFFER_MIST,
  DEFAULT_SUI_USD_ESTIMATE,
  fetchOwnedAnvilAssets,
  fetchSuiBalanceMist,
  formatMistToSui,
  formatMistToUsdEstimate,
  getSuiScanObjectUrl,
  getSuiScanTxUrl,
  type OwnedAnvilAsset,
} from '@/lib/sui/sui-client';
import {
  fetchBuybackQuote,
  fetchCosmeticsProfile,
  type BuybackQuotePayload,
  type EquippedCosmeticsPayload,
} from '@/lib/sync/phase4-sync';
import {
  activatePlazaFeastRpc,
  activateRushTokenRpc,
  activateWarMarshalRpc,
  claimPassDailyRpc,
  claimPassWeeklyShieldRpc,
  claimQueuedEntitlementRpc,
  fetchStoreCatalogFromApi,
  fetchStorePurchasesFromApi,
  fetchWalletProfileFromApi,
  notifyStoreTxDigest,
  replayPendingStoreTransactions,
  runStewardDailySweepRpc,
  type PlayerEntitlementRecord,
  type StoreCatalogItem,
  type StoreCatalogResponse,
  type StorePurchaseRecord,
  type WalletProfilePayload,
} from '@/lib/sync/store-sync';
import { resolveStoreSkuArtUrl } from '@/lib/sync/store-catalog';

type StoreTab = 'CATALOG' | 'RECEIPTS' | 'BUYBACK';

type PurchaseLifecyclePhase =
  | 'idle'
  | 'signing'
  | 'pending_chain'
  | 'indexing'
  | 'confirmed'
  | 'failed';

type BuybackLifecyclePhase =
  | 'idle'
  | 'quoting'
  | 'signing'
  | 'pending_chain'
  | 'confirmed'
  | 'failed';

type StoreListRow =
  | { readonly rowKind: 'SKELETON'; readonly key: string }
  | { readonly rowKind: 'CATALOG_ITEM'; readonly key: string; readonly item: StoreCatalogItem }
  | { readonly rowKind: 'PURCHASE_RECEIPT'; readonly key: string; readonly purchase: StorePurchaseRecord }
  | {
      readonly rowKind: 'BUYBACK_ASSET';
      readonly key: string;
      readonly asset: OwnedAnvilAsset;
      readonly buybackEligible: boolean;
    };

interface SkuIconSpec {
  readonly ios: SFSymbol;
  readonly android:
    | 'local_fire_department'
    | 'bolt'
    | 'shield'
    | 'workspace_premium'
    | 'inventory_2'
    | 'storefront'
    | 'military_tech'
    | 'celebration'
    | 'construction'
    | 'auto_awesome';
}

const SKELETON_ROWS: readonly StoreListRow[] = [
  { rowKind: 'SKELETON', key: 'skel_1' },
  { rowKind: 'SKELETON', key: 'skel_2' },
  { rowKind: 'SKELETON', key: 'skel_3' },
  { rowKind: 'SKELETON', key: 'skel_4' },
];

function resolveSkuIconSpec(skuId: string, kind: AnvilSkuKindCode): SkuIconSpec {
  switch (skuId) {
    case 'hearth_stew_pack':
      return { ios: 'flame.fill', android: 'local_fire_department' };
    case 'instant_rush_pickaxe':
      return { ios: 'bolt.fill', android: 'bolt' };
    case 'peace_shield_24h':
      return { ios: 'shield.fill', android: 'shield' };
    case 'royal_yeti_pass_30d':
      return { ios: 'crown.fill', android: 'workspace_premium' };
    case 'war_marshal_crate':
      return { ios: 'flag.fill', android: 'military_tech' };
    case 'plaza_campaign_feast':
      return { ios: 'fork.knife', android: 'celebration' };
    case 'town_steward_7d':
      return { ios: 'hammer.fill', android: 'construction' };
    case 'founders_golden_citadel':
      return { ios: 'sparkles', android: 'auto_awesome' };
    default:
      if (kind === 4) {
        return { ios: 'sparkles', android: 'auto_awesome' };
      }

      if (kind === 2) {
        return { ios: 'crown.fill', android: 'workspace_premium' };
      }

      if (kind === 1) {
        return { ios: 'shield.fill', android: 'shield' };
      }

      return { ios: 'shippingbox.fill', android: 'inventory_2' };
  }
}

function formatExpiryCountdown(expiresAtMs: number, nowMs: number): string {
  const remainingMs = Math.max(0, expiresAtMs - nowMs);
  const totalHours = Math.floor(remainingMs / 3_600_000);
  const days = Math.floor(totalHours / 24);
  const hours = totalHours % 24;

  if (days > 0) {
    return `${days}d ${hours}h left`;
  }

  return `${hours}h left`;
}

function formatPurchaseDate(createdAtMs: number): string {
  if (createdAtMs <= 0) {
    return 'Recent';
  }

  return new Date(createdAtMs).toLocaleDateString(undefined, {
    month: 'short',
    day: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  });
}

function triggerHapticSelection(): void {
  if (process.env.EXPO_OS === 'web') {
    return;
  }

  void Haptics.selectionAsync();
}

function triggerHapticSuccess(): void {
  if (process.env.EXPO_OS === 'web') {
    return;
  }

  void Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);
}

export function HearthCrownStoreScreen() {
  const insets = useSafeAreaInsets();
  const [activeTab, setActiveTab] = useState<StoreTab>('CATALOG');
  const [walletModalOpen, setWalletModalOpen] = useState<boolean>(false);
  const [wallet, setWallet] = useState<LocalSuiWalletSummary | null>(null);
  const [balanceMist, setBalanceMist] = useState<bigint | null>(null);
  const [catalog, setCatalog] = useState<StoreCatalogResponse | null>(null);
  const [purchases, setPurchases] = useState<readonly StorePurchaseRecord[]>([]);
  const [profile, setProfile] = useState<WalletProfilePayload | null>(null);

  const [ownedCollectibles, setOwnedCollectibles] = useState<
    readonly OwnedAnvilAsset[]
  >([]);

  const [cosmeticsProfile, setCosmeticsProfile] =
    useState<EquippedCosmeticsPayload | null>(null);

  const [isInitialLoading, setIsInitialLoading] = useState<boolean>(true);
  const [isRefreshing, setIsRefreshing] = useState<boolean>(false);
  const [bannerError, setBannerError] = useState<string | null>(null);
  const [actionBanner, setActionBanner] = useState<string | null>(null);
  const [pendingTxCount, setPendingTxCount] = useState<number>(() => loadPendingStoreTxDigests().length);
  const [snapshotNowMs, setSnapshotNowMs] = useState<number>(() => Date.now());
  const [actionBusy, setActionBusy] = useState<boolean>(false);

  const [selectedSku, setSelectedSku] = useState<StoreCatalogItem | null>(null);
  const [purchasePhase, setPurchasePhase] = useState<PurchaseLifecyclePhase>('idle');
  const [purchaseTxDigest, setPurchaseTxDigest] = useState<string | null>(null);
  const [purchaseError, setPurchaseError] = useState<string | null>(null);

  const [selectedBuybackAsset, setSelectedBuybackAsset] =
    useState<OwnedAnvilAsset | null>(null);

  const [buybackQuote, setBuybackQuote] = useState<BuybackQuotePayload | null>(
    null
  );

  const [buybackPhase, setBuybackPhase] =
    useState<BuybackLifecyclePhase>('idle');

  const [buybackTxDigest, setBuybackTxDigest] = useState<string | null>(null);
  const [buybackError, setBuybackError] = useState<string | null>(null);

  const applyFetchedStoreSnapshot = async (): Promise<void> => {
    const catalogPromise = fetchStoreCatalogFromApi();
    const walletSummary = await ensureLocalSuiWallet();

    setWallet(walletSummary);
    setPendingTxCount(loadPendingStoreTxDigests().length);

    const [
      catalogRes,
      balanceRes,
      purchasesRes,
      profileRes,
      assetsRes,
      cosmeticsRes,
    ] = await Promise.allSettled([
      catalogPromise,
      fetchSuiBalanceMist(walletSummary.suiAddress),
      fetchStorePurchasesFromApi(),
      fetchWalletProfileFromApi(),
      fetchOwnedAnvilAssets(walletSummary.suiAddress),
      fetchCosmeticsProfile(),
    ]);

    const loadIssues: string[] = [];

    if (catalogRes.status === 'fulfilled') {
      setCatalog(catalogRes.value);

      if (catalogRes.value.warning !== null) {
        loadIssues.push(catalogRes.value.warning);
      }
    } else {
      loadIssues.push('Showing saved prices — check your connection.');
    }

    if (balanceRes.status === 'fulfilled') {
      setBalanceMist(balanceRes.value);
    } else {
      loadIssues.push('Could not update your balance right now.');
    }

    if (purchasesRes.status === 'fulfilled') {
      setPurchases(purchasesRes.value);
    }

    if (profileRes.status === 'fulfilled' && profileRes.value !== null) {
      setProfile(profileRes.value);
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

    if (cosmeticsRes.status === 'fulfilled' && cosmeticsRes.value.ok) {
      setCosmeticsProfile(cosmeticsRes.value.data);
    }

    setSnapshotNowMs(Date.now());
    setBannerError(loadIssues.length > 0 ? loadIssues[0] : null);

    // Replay pending txs in the background so stuck digests never block initial store render.
    void replayPendingStoreTransactions()
      .then(async (replayRes) => {
        setPendingTxCount(loadPendingStoreTxDigests().length);

        if (replayRes.retired > 0) {
          const [nextPurchases, nextProfile] = await Promise.allSettled([
            fetchStorePurchasesFromApi(),
            fetchWalletProfileFromApi(),
          ]);

          if (nextPurchases.status === 'fulfilled') {
            setPurchases(nextPurchases.value);
          }

          if (nextProfile.status === 'fulfilled' && nextProfile.value !== null) {
            setProfile(nextProfile.value);
          }
        }
      })
      .catch(() => undefined);
  };

  const loadStoreState = async (showSpinner: boolean): Promise<void> => {
    if (showSpinner) {
      setIsRefreshing(true);
    }

    setBannerError(null);

    try {
      await applyFetchedStoreSnapshot();
    } catch (err) {
      setBannerError(
        err instanceof Error ? err.message : 'Could not load Hearth & Crown Store.'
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

    const runFocusRefresh = async (): Promise<void> => {
      try {
        const catalogPromise = fetchStoreCatalogFromApi();
        const walletSummary = await ensureLocalSuiWallet();

        if (cancelled) {
          return;
        }

        setWallet(walletSummary);
        setPendingTxCount(loadPendingStoreTxDigests().length);

        const [
          catalogRes,
          balanceRes,
          purchasesRes,
          profileRes,
          assetsRes,
          cosmeticsRes,
        ] = await Promise.allSettled([
          catalogPromise,
          fetchSuiBalanceMist(walletSummary.suiAddress),
          fetchStorePurchasesFromApi(),
          fetchWalletProfileFromApi(),
          fetchOwnedAnvilAssets(walletSummary.suiAddress),
          fetchCosmeticsProfile(),
        ]);

        if (cancelled) {
          return;
        }

        const loadIssues: string[] = [];

        if (catalogRes.status === 'fulfilled') {
          setCatalog(catalogRes.value);

          if (catalogRes.value.warning !== null) {
            loadIssues.push(catalogRes.value.warning);
          }
        } else {
          loadIssues.push('Showing saved prices — check your connection.');
        }

        if (balanceRes.status === 'fulfilled') {
          setBalanceMist(balanceRes.value);
        } else {
          loadIssues.push('Could not update your balance right now.');
        }

        if (purchasesRes.status === 'fulfilled') {
          setPurchases(purchasesRes.value);
        }

        if (profileRes.status === 'fulfilled' && profileRes.value !== null) {
          setProfile(profileRes.value);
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

        if (cosmeticsRes.status === 'fulfilled' && cosmeticsRes.value.ok) {
          setCosmeticsProfile(cosmeticsRes.value.data);
        }

        setSnapshotNowMs(Date.now());
        setBannerError(loadIssues.length > 0 ? loadIssues[0] : null);

        // Replay pending transactions in the background so store catalog & balance load immediately.
        void replayPendingStoreTransactions()
          .then(async (replayRes) => {
            if (cancelled) {
              return;
            }

            setPendingTxCount(loadPendingStoreTxDigests().length);

            if (replayRes.retired > 0) {
              const [nextPurchases, nextProfile] = await Promise.allSettled([
                fetchStorePurchasesFromApi(),
                fetchWalletProfileFromApi(),
              ]);

              if (cancelled) {
                return;
              }

              if (nextPurchases.status === 'fulfilled') {
                setPurchases(nextPurchases.value);
              }

              if (nextProfile.status === 'fulfilled' && nextProfile.value !== null) {
                setProfile(nextProfile.value);
              }
            }
          })
          .catch(() => undefined);
      } catch (err) {
        if (!cancelled) {
          setBannerError(
            err instanceof Error ? err.message : 'Could not load Hearth & Crown Store.'
          );
        }
      } finally {
        if (!cancelled) {
          setIsInitialLoading(false);
          setIsRefreshing(false);
        }
      }
    };

    void runFocusRefresh();

    return () => {
      cancelled = true;
    };
  }, [isFocused]);

  const handleOpenSkuSheet = (item: StoreCatalogItem): void => {
    triggerHapticSelection();
    setSelectedSku(item);
    setPurchasePhase('idle');
    setPurchaseTxDigest(null);
    setPurchaseError(null);
  };

  const handleOpenBuybackSheet = async (
    asset: OwnedAnvilAsset
  ): Promise<void> => {
    triggerHapticSelection();
    setSelectedBuybackAsset(asset);
    setBuybackQuote(null);
    setBuybackTxDigest(null);
    setBuybackError(null);
    setBuybackPhase('quoting');

    const res = await fetchBuybackQuote(asset.objectId);

    if (res.ok) {
      setBuybackQuote(res.data);
      setBuybackPhase('idle');

      if (!res.data.eligible && res.data.reason !== null) {
        setBuybackError(res.data.reason);
      }

      return;
    }

    setBuybackPhase('idle');
    setBuybackError(res.error);
  };

  const handleDismissBuybackSheet = (): void => {
    if (buybackPhase === 'signing' || buybackPhase === 'pending_chain') {
      return;
    }

    setSelectedBuybackAsset(null);
    setBuybackQuote(null);
    setBuybackTxDigest(null);
    setBuybackError(null);
    setBuybackPhase('idle');
  };

  const handleConfirmBuyback = async (): Promise<void> => {
    if (
      selectedBuybackAsset === null ||
      buybackQuote === null ||
      !buybackQuote.eligible
    ) {
      return;
    }

    setBuybackError(null);
    setBuybackPhase('signing');

    try {
      if (wallet === null) {
        const ensured = await ensureLocalSuiWallet();

        setWallet(ensured);
      }

      setBuybackPhase('pending_chain');

      const execRes = await signAndExecuteSuiTransaction({
        buildTx: (tx) => {
          buildBuybackTransaction(tx, {
            collectibleObjectId: selectedBuybackAsset.objectId,
          });
        },
        waitForFinality: true,
      });

      if (execRes.txDigest.length > 0) {
        setBuybackTxDigest(execRes.txDigest);
      }

      if (execRes.error !== null) {
        setBuybackPhase('failed');
        setBuybackError(execRes.error);

        return;
      }

      if (execRes.txDigest.length === 0) {
        setBuybackPhase('failed');
        setBuybackError('Payment could not be confirmed. Please try again.');

        return;
      }

      setBuybackPhase('confirmed');
      triggerHapticSuccess();
      void loadStoreState(false);
    } catch (err) {
      setBuybackPhase('failed');
      setBuybackError(
        err instanceof Error
          ? err.message
          : 'Could not complete the buyback right now. Please try again.'
      );
    }
  };

  const handleDismissSheet = (): void => {
    if (
      purchasePhase === 'signing' ||
      purchasePhase === 'pending_chain' ||
      purchasePhase === 'indexing'
    ) {
      return;
    }

    setSelectedSku(null);
    setPurchasePhase('idle');
    setPurchaseTxDigest(null);
    setPurchaseError(null);
  };

  const handleSyncConfirmedDigest = async (digest: string): Promise<void> => {
    setPurchasePhase('indexing');
    setPurchaseError(null);

    const notifyRes = await notifyStoreTxDigest(digest);

    setPendingTxCount(loadPendingStoreTxDigests().length);

    if (notifyRes.indexed) {
      setPurchasePhase('confirmed');
      triggerHapticSuccess();
      void loadStoreState(false);

      return;
    }

    setPurchasePhase('failed');
    setPurchaseError(
      notifyRes.error ??
        'Payment sent! Finishing delivery — tap Retry if it takes a moment.'
    );
  };

  const handleConfirmPurchase = async (): Promise<void> => {
    if (selectedSku === null || !selectedSku.active) {
      return;
    }

    if (purchaseTxDigest !== null && purchasePhase === 'failed') {
      await handleSyncConfirmedDigest(purchaseTxDigest);

      return;
    }

    if (
      balanceMist !== null &&
      balanceMist < selectedSku.priceMist + DEFAULT_STORE_GAS_BUFFER_MIST
    ) {
      setPurchasePhase('failed');
      setPurchaseError(
        `Insufficient SUI balance. Requires ${selectedSku.priceSui} SUI plus ~0.02 SUI gas.`
      );

      return;
    }

    setPurchaseError(null);
    setPurchasePhase('signing');

    try {
      let activeWallet = wallet;

      if (activeWallet === null) {
        activeWallet = await ensureLocalSuiWallet();
        setWallet(activeWallet);
      }

      let expectedCatalogVersion =
        catalog?.catalogVersion ?? ANVIL_CONTRACT_OBJECTS.catalogVersion;

      if (catalog === null || catalog.source === 'CHAIN_FALLBACK') {
        const refreshedCatalog = await fetchStoreCatalogFromApi().catch(
          () => null
        );

        if (refreshedCatalog !== null) {
          setCatalog(refreshedCatalog);
          expectedCatalogVersion = refreshedCatalog.catalogVersion;
        }
      }

      const accountId =
        sessionStorage.getString('mp.v1.accountId') ?? activeWallet.suiAddress;

      setPurchasePhase('pending_chain');

      const execRes = await signAndExecuteSuiTransaction({
        buildTx: (tx, senderAddress) => {
          buildStorePurchaseTransaction(tx, {
            skuId: selectedSku.skuId,
            kind: selectedSku.kind,
            expectedCatalogVersion,
            expectedPriceMist: selectedSku.priceMist,
            recipientAddress: senderAddress,
            recipientAccountId: accountId,
            title: selectedSku.title,
            series: 'Anvil',
            imageUrl:
              selectedSku.assetUrl ??
              resolveStoreSkuArtUrl(selectedSku.skuId, selectedSku.assetKey) ??
              '',
          });
        },
        pendingMeta: {
          skuId: selectedSku.skuId,
          recipientAddress: activeWallet.suiAddress,
        },
        waitForFinality: true,
      });

      setPendingTxCount(loadPendingStoreTxDigests().length);

      if (execRes.txDigest.length > 0) {
        setPurchaseTxDigest(execRes.txDigest);
      }

      if (execRes.error !== null) {
        setPurchasePhase('failed');
        setPurchaseError(execRes.error);

        return;
      }

      if (execRes.txDigest.length === 0) {
        setPurchasePhase('failed');
        setPurchaseError('Payment could not be confirmed. Please try again.');

        return;
      }

      await handleSyncConfirmedDigest(execRes.txDigest);
    } catch (err) {
      setPurchasePhase('failed');
      setPurchaseError(
        err instanceof Error
          ? err.message
          : 'Payment could not be completed. Please try again.'
      );
    }
  };

  const handleUseRushToken = async (): Promise<void> => {
    setActionBusy(true);
    setActionBanner(null);

    const res = await activateRushTokenRpc();

    setActionBusy(false);

    if (res.ok) {
      if (res.profile !== null) {
        setProfile(res.profile);
      }

      setActionBanner(res.summary ?? 'Rush Token activated.');
      triggerHapticSuccess();
    } else {
      setActionBanner(res.error ?? 'No active Mine or Greenhouse timer to rush.');
    }
  };

  const handleClaimPassDaily = async (): Promise<void> => {
    setActionBusy(true);
    setActionBanner(null);

    const res = await claimPassDailyRpc();

    setActionBusy(false);

    if (res.ok) {
      if (res.profile !== null) {
        setProfile(res.profile);
      }

      setActionBanner(res.summary ?? 'Claimed Royal Pass daily Stew & Rush Token.');
      triggerHapticSuccess();
    } else {
      setActionBanner(res.error ?? 'Daily reward already claimed or unavailable.');
    }
  };

  const handleClaimWeeklyShield = async (): Promise<void> => {
    setActionBusy(true);
    setActionBanner(null);

    const res = await claimPassWeeklyShieldRpc();

    setActionBusy(false);

    if (res.ok) {
      if (res.profile !== null) {
        setProfile(res.profile);
      }

      setActionBanner(res.summary ?? 'Claimed weekly 12h Peace Shield.');
      triggerHapticSuccess();
    } else {
      setActionBanner(res.error ?? 'Weekly shield already claimed or unavailable.');
    }
  };

  const handleClaimQueuedEntitlement = async (
    entitlement: PlayerEntitlementRecord
  ): Promise<void> => {
    setActionBusy(true);
    setActionBanner(null);

    const res = await claimQueuedEntitlementRpc(entitlement.entitlementId);

    setActionBusy(false);

    if (res.ok) {
      if (res.profile !== null) {
        setProfile(res.profile);
      }

      setActionBanner(res.summary ?? 'Queued pack delivered to your Yeti.');
      triggerHapticSuccess();
    } else {
      setActionBanner(
        res.error ?? 'Could not claim queued pack right now.'
      );
    }
  };

  const handleActivateWarMarshal = async (): Promise<void> => {
    setActionBusy(true);
    setActionBanner(null);

    const res = await activateWarMarshalRpc();

    setActionBusy(false);

    if (res.ok) {
      if (res.profile !== null) {
        setProfile(res.profile);
      }

      setActionBanner(res.summary ?? 'War Marshal Ration Crate activated.');
      triggerHapticSuccess();
    } else {
      setActionBanner(
        res.error ?? 'Could not activate War Marshal Ration Crate right now.'
      );
    }
  };

  const handleActivatePlazaFeast = async (): Promise<void> => {
    setActionBusy(true);
    setActionBanner(null);

    const res = await activatePlazaFeastRpc();

    setActionBusy(false);

    if (res.ok) {
      if (res.profile !== null) {
        setProfile(res.profile);
      }

      setActionBanner(res.summary ?? 'Plaza Campaign Feast hosted.');
      triggerHapticSuccess();
    } else {
      setActionBanner(
        res.error ?? 'Could not host Plaza Campaign Feast right now.'
      );
    }
  };

  const handleRunStewardDailySweep = async (): Promise<void> => {
    setActionBusy(true);
    setActionBanner(null);

    const res = await runStewardDailySweepRpc();

    setActionBusy(false);

    if (res.ok) {
      if (res.profile !== null) {
        setProfile(res.profile);
      }

      setActionBanner(res.summary ?? 'Town Steward daily sweep completed.');
      triggerHapticSuccess();
    } else {
      setActionBanner(
        res.error ?? 'Could not run Town Steward daily sweep right now.'
      );
    }
  };

  const queuedEntitlements: PlayerEntitlementRecord[] = [];
  let warMarshalEnt: PlayerEntitlementRecord | null = null;
  let plazaFeastEnt: PlayerEntitlementRecord | null = null;
  let townStewardEnt: PlayerEntitlementRecord | null = null;
  let queuedWarMarshalCount = 0;
  let queuedPlazaFeastCount = 0;

  if (profile !== null) {
    for (const ent of profile.entitlements) {
      if (
        ent.status === 'QUEUED' &&
        ent.quantity > 0 &&
        ent.skuId !== 'war_marshal_crate' &&
        ent.skuId !== 'plaza_campaign_feast'
      ) {
        queuedEntitlements.push(ent);
      }

      if (ent.skuId === 'war_marshal_crate') {
        if (ent.status === 'QUEUED' && ent.quantity > 0) {
          queuedWarMarshalCount += ent.quantity;
        }

        if (ent.status === 'ACTIVE' || ent.quantity > 0) {
          warMarshalEnt = ent;
        }
      }

      if (ent.skuId === 'plaza_campaign_feast') {
        if (ent.status === 'QUEUED' && ent.quantity > 0) {
          queuedPlazaFeastCount += ent.quantity;
        }

        plazaFeastEnt = ent;
      }

      if (ent.skuId === 'town_steward_7d' && ent.status === 'ACTIVE') {
        townStewardEnt = ent;
      }
    }
  }

  const warMarshalUntilMs =
    profile?.warMarshalBuffUntilMs ?? warMarshalEnt?.expiresAtMs ?? null;

  const isWarMarshalActive =
    profile?.warMarshalActive === true ||
    (warMarshalUntilMs !== null && warMarshalUntilMs > snapshotNowMs);

  const plazaFeastCooldownUntilMs =
    profile?.plazaFeastCooldownUntilMs ??
    (plazaFeastEnt?.status !== 'QUEUED' ? plazaFeastEnt?.expiresAtMs ?? null : null);

  const isPlazaFeastOnCooldown =
    plazaFeastCooldownUntilMs !== null &&
    plazaFeastCooldownUntilMs > snapshotNowMs;

  const isStewardActive =
    profile?.stewardActive === true || townStewardEnt !== null;

  const stewardExpiresAtMs =
    profile?.stewardExpiresAtMs ?? townStewardEnt?.expiresAtMs ?? null;

  let hasFoundersCosmetics = cosmeticsProfile?.hasFoundersBundle === true;

  if (!hasFoundersCosmetics) {
    for (const asset of ownedCollectibles) {
      if (
        asset.skuId === 'founders_golden_citadel' ||
        asset.series === 'Founders'
      ) {
        hasFoundersCosmetics = true;
        break;
      }
    }
  }

  const buybackEligibleSkuIds = new Set<string>();

  if (catalog !== null) {
    for (const sku of catalog.items) {
      if (sku.buybackEligible) {
        buybackEligibleSkuIds.add(sku.skuId);
      }
    }
  }

  const usdPerSui = catalog?.suiUsdEstimate ?? DEFAULT_SUI_USD_ESTIMATE;
  const storeFeeBps = catalog?.storeFeeBps ?? ANVIL_FEE_DEFAULTS.storeFeeBps;
  const feePctLabel = Math.round(storeFeeBps / 100);
  const netPctLabel = 100 - feePctLabel;

  const listRows: StoreListRow[] = [];

  if (isInitialLoading && catalog === null && activeTab === 'CATALOG') {
    for (const skel of SKELETON_ROWS) {
      listRows.push(skel);
    }
  } else if (activeTab === 'CATALOG' && catalog !== null) {
    for (const item of catalog.items) {
      listRows.push({ rowKind: 'CATALOG_ITEM', key: item.skuId, item });
    }
  } else if (activeTab === 'RECEIPTS') {
    for (const purchase of purchases) {
      listRows.push({
        rowKind: 'PURCHASE_RECEIPT',
        key: purchase.purchaseId,
        purchase,
      });
    }
  } else if (activeTab === 'BUYBACK') {
    for (const asset of ownedCollectibles) {
      listRows.push({
        rowKind: 'BUYBACK_ASSET',
        key: asset.objectId,
        asset,
        buybackEligible:
          buybackEligibleSkuIds.has(asset.skuId) ||
          asset.series === 'Founders' ||
          asset.series === 'Anvil Heirlooms Series 1',
      });
    }
  }

  const selectedSplit =
    selectedSku !== null
      ? computeStoreFeeSplitMist(selectedSku.priceMist, selectedSku.feeBps)
      : null;

  const selectedRequiredMist =
    selectedSku !== null
      ? selectedSku.priceMist + DEFAULT_STORE_GAS_BUFFER_MIST
      : 0n;

  const hasInsufficientBalance =
    selectedSku !== null &&
    balanceMist !== null &&
    balanceMist < selectedRequiredMist;

  const listHeader = (
    <View style={styles.headerContainer}>
      <View style={styles.walletSummaryCard}>
        <View style={styles.walletSummaryTop}>
          <View style={styles.walletSummaryInfo}>
            <Text style={styles.eyebrow}>Balance</Text>
            <Text selectable style={styles.balanceHeadline}>
              {balanceMist !== null
                ? `${formatMistToSui(balanceMist, 4)} SUI`
                : isInitialLoading
                  ? 'Loading balance…'
                  : '— SUI'}
            </Text>
            <Text style={styles.balanceSubtext}>
              {balanceMist !== null
                ? `${formatMistToUsdEstimate(balanceMist, usdPerSui)} · `
                : ''}
              {wallet !== null ? wallet.shortAddress : 'Setting up wallet…'}
            </Text>
          </View>
          <Pressable
            accessibilityRole="button"
            accessibilityLabel="Open Sui Wallet settings"
            onPress={() => {
              triggerHapticSelection();
              setWalletModalOpen(true);
            }}
            style={({ pressed }) => [
              styles.walletBtn,
              pressed && styles.pressedScale,
            ]}
          >
            <SymbolView
              name={{
                ios: 'wallet.bifold.fill',
                android: 'account_balance_wallet',
                web: 'account_balance_wallet',
              }}
              tintColor={WOOD_THEME.inkPrimary}
              size={16}
            />
            <Text style={styles.walletBtnText}>Wallet</Text>
            <SymbolView
              name={{
                ios: 'chevron.right',
                android: 'chevron_right',
                web: 'chevron_right',
              }}
              tintColor={WOOD_THEME.inkSecondary}
              size={14}
            />
          </Pressable>
        </View>

        {pendingTxCount > 0 && (
          <View style={styles.pendingBanner}>
            <Text style={styles.pendingBannerText}>
              {pendingTxCount}{' '}
              {pendingTxCount === 1 ? 'order' : 'orders'} still confirming…
            </Text>
          </View>
        )}
      </View>

      {(hasFoundersCosmetics ||
        (profile !== null &&
          (profile.rushTokenCount > 0 ||
            profile.activeRoyalPass !== null ||
            profile.peaceShieldUntilMs !== null ||
            warMarshalEnt !== null ||
            isWarMarshalActive ||
            plazaFeastEnt !== null ||
            isPlazaFeastOnCooldown ||
            isStewardActive ||
            queuedEntitlements.length > 0))) && (
        <View style={styles.entitlementCard}>
          <Text style={styles.eyebrow}>Active Perks &amp; Passes</Text>

          <View style={styles.entitlementChipRow}>
            {profile !== null && profile.rushTokenCount > 0 && (
              <View style={styles.entitlementChip}>
                <Text style={styles.entitlementChipText}>
                  Rush Tokens: {profile.rushTokenCount}
                </Text>
              </View>
            )}
            {profile !== null && profile.activeRoyalPass !== null && (
              <View style={styles.entitlementChip}>
                <Text style={styles.entitlementChipText}>
                  Royal Pass:{' '}
                  {profile.activeRoyalPass.expiresAtMs !== null
                    ? formatExpiryCountdown(
                        profile.activeRoyalPass.expiresAtMs,
                        snapshotNowMs
                      )
                    : 'Active'}
                </Text>
              </View>
            )}
            {profile !== null &&
              profile.peaceShieldUntilMs !== null &&
              profile.peaceShieldUntilMs > snapshotNowMs && (
                <View style={styles.entitlementChip}>
                  <Text style={styles.entitlementChipText}>
                    Shield:{' '}
                    {formatExpiryCountdown(
                      profile.peaceShieldUntilMs,
                      snapshotNowMs
                    )}
                  </Text>
                </View>
              )}
            {(warMarshalEnt !== null || isWarMarshalActive) && (
              <View style={styles.entitlementChip}>
                <Text style={styles.entitlementChipText}>
                  War Marshal Buff
                  {warMarshalUntilMs !== null &&
                  warMarshalUntilMs > snapshotNowMs
                    ? `: ${formatExpiryCountdown(
                        warMarshalUntilMs,
                        snapshotNowMs
                      )}`
                    : queuedWarMarshalCount > 0
                      ? ` (${queuedWarMarshalCount} queued)`
                      : ''}
                </Text>
              </View>
            )}
            {(plazaFeastEnt !== null || isPlazaFeastOnCooldown) && (
              <View style={styles.entitlementChip}>
                <Text style={styles.entitlementChipText}>
                  Plaza Feast
                  {isPlazaFeastOnCooldown && plazaFeastCooldownUntilMs !== null
                    ? ` Cooldown: ${formatExpiryCountdown(
                        plazaFeastCooldownUntilMs,
                        snapshotNowMs
                      )}`
                    : queuedPlazaFeastCount > 0
                      ? ` (${queuedPlazaFeastCount} ready)`
                      : ': Ready'}
                </Text>
              </View>
            )}
            {isStewardActive && (
              <View style={styles.entitlementChip}>
                <Text style={styles.entitlementChipText}>
                  Town Steward 7d · 2 Build Slots
                  {stewardExpiresAtMs !== null &&
                  stewardExpiresAtMs > snapshotNowMs
                    ? ` (${formatExpiryCountdown(
                        stewardExpiresAtMs,
                        snapshotNowMs
                      )})`
                    : ''}
                </Text>
              </View>
            )}
            {hasFoundersCosmetics && (
              <View style={styles.entitlementChip}>
                <Text style={styles.entitlementChipText}>
                  Founder&apos;s Citadel Cosmetics
                </Text>
              </View>
            )}
          </View>

          <View style={styles.entitlementActionRow}>
            {profile !== null && profile.rushTokenCount > 0 && (
              <Pressable
                disabled={actionBusy}
                onPress={() => {
                  void handleUseRushToken();
                }}
                style={({ pressed }) => [
                  styles.entitlementActionBtn,
                  pressed && styles.pressedScale,
                ]}
              >
                <Text style={styles.entitlementActionText}>
                  Use Rush Token
                </Text>
              </Pressable>
            )}

            {profile !== null && profile.activeRoyalPass !== null && (
              <>
                <Pressable
                  disabled={actionBusy}
                  onPress={() => {
                    void handleClaimPassDaily();
                  }}
                  style={({ pressed }) => [
                    styles.entitlementActionBtn,
                    pressed && styles.pressedScale,
                  ]}
                >
                  <Text style={styles.entitlementActionText}>
                    Claim Daily
                  </Text>
                </Pressable>
                <Pressable
                  disabled={actionBusy}
                  onPress={() => {
                    void handleClaimWeeklyShield();
                  }}
                  style={({ pressed }) => [
                    styles.entitlementActionBtn,
                    pressed && styles.pressedScale,
                  ]}
                >
                  <Text style={styles.entitlementActionText}>
                    12h Shield
                  </Text>
                </Pressable>
              </>
            )}

            {queuedWarMarshalCount > 0 && (
              <Pressable
                disabled={actionBusy}
                onPress={() => {
                  void handleActivateWarMarshal();
                }}
                style={({ pressed }) => [
                  styles.entitlementActionBtn,
                  actionBusy && styles.btnDisabled,
                  pressed && styles.pressedScale,
                ]}
              >
                <Text style={styles.entitlementActionText}>
                  Activate War Marshal ({queuedWarMarshalCount})
                </Text>
              </Pressable>
            )}

            {queuedPlazaFeastCount > 0 && (
              <Pressable
                disabled={actionBusy || isPlazaFeastOnCooldown}
                onPress={() => {
                  void handleActivatePlazaFeast();
                }}
                style={({ pressed }) => [
                  styles.entitlementActionBtn,
                  (actionBusy || isPlazaFeastOnCooldown) && styles.btnDisabled,
                  pressed && styles.pressedScale,
                ]}
              >
                <Text style={styles.entitlementActionText}>
                  {isPlazaFeastOnCooldown && plazaFeastCooldownUntilMs !== null
                    ? `Feast (${formatExpiryCountdown(
                        plazaFeastCooldownUntilMs,
                        snapshotNowMs
                      )})`
                    : `Host Plaza Feast (${queuedPlazaFeastCount})`}
                </Text>
              </Pressable>
            )}

            {isStewardActive && (
              <Pressable
                disabled={actionBusy}
                onPress={() => {
                  void handleRunStewardDailySweep();
                }}
                style={({ pressed }) => [
                  styles.entitlementActionBtn,
                  actionBusy && styles.btnDisabled,
                  pressed && styles.pressedScale,
                ]}
              >
                <Text style={styles.entitlementActionText}>
                  Steward Daily Sweep
                </Text>
              </Pressable>
            )}

            {queuedEntitlements.map((ent) => (
              <Pressable
                key={ent.entitlementId}
                disabled={actionBusy}
                onPress={() => {
                  void handleClaimQueuedEntitlement(ent);
                }}
                style={({ pressed }) => [
                  styles.entitlementActionBtn,
                  pressed && styles.pressedScale,
                ]}
              >
                <Text style={styles.entitlementActionText}>
                  Claim Queued Stew
                </Text>
              </Pressable>
            ))}
          </View>

          {actionBanner !== null && (
            <Text selectable style={styles.actionFeedbackText}>
              {actionBanner}
            </Text>
          )}
        </View>
      )}

      {bannerError !== null && (
        <View style={styles.errorBanner}>
          <Text selectable style={styles.errorBannerText}>
            {bannerError}
          </Text>
          <Pressable
            accessibilityRole="button"
            onPress={() => {
              void loadStoreState(true);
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
        <Pressable
          accessibilityRole="tab"
          accessibilityState={{ selected: activeTab === 'CATALOG' }}
          onPress={() => {
            setActiveTab('CATALOG');
          }}
          style={({ pressed }) => [
            styles.tabBtn,
            activeTab === 'CATALOG' && styles.tabBtnActive,
            pressed && styles.pressedScale,
          ]}
        >
          <Text
            style={[
              styles.tabBtnText,
              activeTab === 'CATALOG' && styles.tabBtnTextActive,
            ]}
          >
            Catalog
          </Text>
        </Pressable>

        <Pressable
          accessibilityRole="tab"
          accessibilityState={{ selected: activeTab === 'BUYBACK' }}
          onPress={() => {
            setActiveTab('BUYBACK');
          }}
          style={({ pressed }) => [
            styles.tabBtn,
            activeTab === 'BUYBACK' && styles.tabBtnActive,
            pressed && styles.pressedScale,
          ]}
        >
          <Text
            style={[
              styles.tabBtnText,
              activeTab === 'BUYBACK' && styles.tabBtnTextActive,
            ]}
          >
            Buyback ({ownedCollectibles.length})
          </Text>
        </Pressable>

        <Pressable
          accessibilityRole="tab"
          accessibilityState={{ selected: activeTab === 'RECEIPTS' }}
          onPress={() => {
            setActiveTab('RECEIPTS');
          }}
          style={({ pressed }) => [
            styles.tabBtn,
            activeTab === 'RECEIPTS' && styles.tabBtnActive,
            pressed && styles.pressedScale,
          ]}
        >
          <Text
            style={[
              styles.tabBtnText,
              activeTab === 'RECEIPTS' && styles.tabBtnTextActive,
            ]}
          >
            Receipts ({purchases.length})
          </Text>
        </Pressable>
      </View>
    </View>
  );

  const renderEmptyComponent = () => {
    if (isInitialLoading) {
      return null;
    }

    if (activeTab === 'BUYBACK') {
      return (
        <View style={styles.emptyCard}>
          <SymbolView
            name={{
              ios: 'arrow.uturn.backward.circle',
              android: 'currency_exchange',
              web: 'currency_exchange',
            }}
            tintColor={WOOD_THEME.inkMuted}
            size={32}
          />
          <Text style={styles.emptyTitle}>No Eligible Collectibles Yet</Text>
          <Text style={styles.emptyBody}>
            Eligible collectibles you own appear here if you ever want to trade
            them back to the Town Reserve.
          </Text>
        </View>
      );
    }

    if (activeTab === 'RECEIPTS') {
      return (
        <View style={styles.emptyCard}>
          <SymbolView
            name={{
              ios: 'doc.text',
              android: 'receipt_long',
              web: 'receipt_long',
            }}
            tintColor={WOOD_THEME.inkMuted}
            size={32}
          />
          <Text style={styles.emptyTitle}>No Store Receipts Yet</Text>
          <Text style={styles.emptyBody}>
            Your completed store purchases and receipts will appear here.
          </Text>
        </View>
      );
    }

    return (
      <View style={styles.emptyCard}>
        <Text style={styles.emptyTitle}>Catalog Unavailable</Text>
        <Text style={styles.emptyBody}>
          Pull down or tap Retry above to reload the store.
        </Text>
      </View>
    );
  };

  return (
    <View style={styles.screenRoot}>
      <FlashList
        data={listRows}
        keyExtractor={(row) => row.key}
        getItemType={(row) => row.rowKind}
        contentInsetAdjustmentBehavior="automatic"
        contentContainerStyle={styles.listContent}
        ListHeaderComponent={listHeader}
        ListEmptyComponent={renderEmptyComponent}
        refreshing={isRefreshing}
        onRefresh={() => {
          void loadStoreState(true);
        }}
        renderItem={({ item: row }) => {
          if (row.rowKind === 'SKELETON') {
            return (
              <View style={styles.skeletonCard}>
                <View style={styles.skeletonThumb} />
                <View style={styles.skeletonBody}>
                  <View style={styles.skeletonLineWide} />
                  <View style={styles.skeletonLineShort} />
                  <View style={styles.skeletonPill} />
                </View>
              </View>
            );
          }

          if (row.rowKind === 'BUYBACK_ASSET') {
            const asset = row.asset;

            const artUrl =
              asset.imageUrl ??
              resolveStoreSkuArtUrl(asset.skuId, asset.assetKey);

            return (
              <Pressable
                accessibilityRole="button"
                onPress={() => {
                  void handleOpenBuybackSheet(asset);
                }}
                style={({ pressed }) => [
                  styles.skuCard,
                  !row.buybackEligible && styles.skuCardInactive,
                  pressed && styles.pressedScale,
                ]}
              >
                <View style={styles.skuArtFrame}>
                  {artUrl !== null ? (
                    <Image
                      source={{ uri: artUrl }}
                      recyclingKey={`bb-${asset.objectId}`}
                      contentFit="cover"
                      cachePolicy="memory-disk"
                      style={styles.skuArtImage}
                    />
                  ) : (
                    <View style={styles.skuArtPlaceholder}>
                      <SymbolView
                        name={{
                          ios: 'sparkles',
                          android: 'auto_awesome',
                          web: 'auto_awesome',
                        }}
                        tintColor={WOOD_THEME.ctaGoldBorder}
                        size={30}
                      />
                    </View>
                  )}
                </View>

                <View style={styles.skuBody}>
                  <View style={styles.skuTopRow}>
                    <Text style={styles.skuTitle} numberOfLines={2}>
                      {asset.title}
                    </Text>
                    <View
                      style={[
                        styles.comingSoonBadge,
                        row.buybackEligible && styles.eligibleBadge,
                      ]}
                    >
                      <Text
                        style={[
                          styles.comingSoonText,
                          row.buybackEligible && styles.eligibleBadgeText,
                        ]}
                      >
                        {row.buybackEligible ? 'Buyback Eligible' : 'Ineligible'}
                      </Text>
                    </View>
                  </View>

                  <Text style={styles.skuDescription} numberOfLines={2}>
                    {asset.series ?? 'Perpetual Collectible'}
                    {asset.serial !== null ? ` · #${asset.serial}` : ''} ·{' '}
                    {formatShortSuiAddress(asset.objectId)}
                  </Text>

                  <View style={styles.skuBottomRow}>
                    <Text style={styles.priceUsdText}>
                      20% gross · 10% fee · 90% net
                    </Text>
                    <View
                      style={[
                        styles.skuActionPill,
                        !row.buybackEligible && styles.skuActionPillDisabled,
                      ]}
                    >
                      <Text
                        style={[
                          styles.skuActionText,
                          !row.buybackEligible && styles.skuActionTextDisabled,
                        ]}
                      >
                        Get Quote
                      </Text>
                    </View>
                  </View>
                </View>
              </Pressable>
            );
          }

          if (row.rowKind === 'PURCHASE_RECEIPT') {
            const p = row.purchase;

            return (
              <Pressable
                accessibilityRole="button"
                onPress={() => {
                  void WebBrowser.openBrowserAsync(getSuiScanTxUrl(p.txDigest));
                }}
                style={({ pressed }) => [
                  styles.receiptCard,
                  pressed && styles.pressedScale,
                ]}
              >
                <View style={styles.receiptCardTop}>
                  <View style={styles.receiptTitleCol}>
                    <Text style={styles.skuTitle} numberOfLines={1}>
                      {p.skuId}
                    </Text>
                    <Text style={styles.receiptMeta}>
                      {formatPurchaseDate(p.createdAtMs)} ·{' '}
                      {formatShortSuiAddress(p.txDigest)}
                    </Text>
                  </View>
                  <View style={styles.statusPill}>
                    <Text style={styles.statusPillText}>{p.status}</Text>
                  </View>
                </View>

                <View style={styles.receiptSplitRow}>
                  <Text style={styles.receiptSplitText}>
                    Total {formatMistToSui(p.grossMist, 2)} SUI · Fee{' '}
                    {formatMistToSui(p.feeMist, 4)} · Pool{' '}
                    {formatMistToSui(p.netMist, 4)}
                  </Text>
                  <SymbolView
                    name={{
                      ios: 'arrow.up.right.square',
                      android: 'open_in_new',
                      web: 'open_in_new',
                    }}
                    tintColor={WOOD_THEME.ctaWoodBg}
                    size={16}
                  />
                </View>
              </Pressable>
            );
          }

          const sku = row.item;
          const iconSpec = resolveSkuIconSpec(sku.skuId, sku.kind);

          const skuArtUrl =
            sku.assetUrl ?? resolveStoreSkuArtUrl(sku.skuId, sku.assetKey);

          const itemInsufficient =
            sku.active &&
            balanceMist !== null &&
            balanceMist < sku.priceMist + DEFAULT_STORE_GAS_BUFFER_MIST;

          return (
            <Pressable
              accessibilityRole="button"
              onPress={() => {
                handleOpenSkuSheet(sku);
              }}
              style={({ pressed }) => [
                styles.skuCard,
                !sku.active && styles.skuCardInactive,
                pressed && styles.pressedScale,
              ]}
            >
              <View style={styles.skuArtFrame}>
                {skuArtUrl !== null ? (
                  <Image
                    source={{ uri: skuArtUrl }}
                    recyclingKey={sku.skuId}
                    contentFit="cover"
                    cachePolicy="memory-disk"
                    style={styles.skuArtImage}
                  />
                ) : (
                  <View style={styles.skuArtPlaceholder}>
                    <SymbolView
                      name={{
                        ios: iconSpec.ios,
                        android: iconSpec.android,
                        web: iconSpec.android,
                      }}
                      tintColor={
                        sku.active
                          ? WOOD_THEME.ctaGoldBorder
                          : WOOD_THEME.inkMuted
                      }
                      size={32}
                    />
                  </View>
                )}
              </View>

              <View style={styles.skuBody}>
                <View style={styles.skuTopRow}>
                  <Text style={styles.skuTitle} numberOfLines={2}>
                    {sku.title}
                  </Text>
                  {!sku.active && (
                    <View style={styles.comingSoonBadge}>
                      <Text style={styles.comingSoonText}>Coming Soon</Text>
                    </View>
                  )}
                </View>

                <Text style={styles.skuDescription} numberOfLines={2}>
                  {sku.entitlementSummary}
                </Text>

                <View style={styles.skuBottomRow}>
                  <View style={styles.priceCol}>
                    <Text style={styles.priceSuiText}>{sku.priceSui} SUI</Text>
                    <Text style={styles.priceUsdText}>
                      {formatMistToUsdEstimate(sku.priceMist, usdPerSui)}
                    </Text>
                  </View>

                  <View
                    style={[
                      styles.skuActionPill,
                      !sku.active && styles.skuActionPillDisabled,
                      itemInsufficient && styles.skuActionPillWarn,
                    ]}
                  >
                    <Text
                      style={[
                        styles.skuActionText,
                        !sku.active && styles.skuActionTextDisabled,
                      ]}
                    >
                      {!sku.active
                        ? 'Coming Soon'
                        : itemInsufficient
                          ? 'Low SUI'
                          : 'View & Buy'}
                    </Text>
                  </View>
                </View>
              </View>
            </Pressable>
          );
        }}
      />

      {selectedSku !== null && selectedSplit !== null && (
        <View style={styles.sheetOverlayRoot}>
          <Pressable
            accessibilityRole="button"
            accessibilityLabel="Dismiss checkout sheet"
            onPress={handleDismissSheet}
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
            <ScrollView
              showsVerticalScrollIndicator={false}
              contentContainerStyle={styles.sheetScroll}
            >
              <View style={styles.sheetHeroRow}>
                <View style={styles.sheetArtFrame}>
                  {(selectedSku.assetUrl ??
                    resolveStoreSkuArtUrl(
                      selectedSku.skuId,
                      selectedSku.assetKey
                    )) !== null ? (
                    <Image
                      source={{
                        uri:
                          selectedSku.assetUrl ??
                          resolveStoreSkuArtUrl(
                            selectedSku.skuId,
                            selectedSku.assetKey
                          ) ??
                          '',
                      }}
                      recyclingKey={`sheet-${selectedSku.skuId}`}
                      contentFit="cover"
                      cachePolicy="memory-disk"
                      style={styles.sheetArtImage}
                    />
                  ) : (
                    <View style={styles.skuArtPlaceholder}>
                      <SymbolView
                        name={{
                          ios: resolveSkuIconSpec(
                            selectedSku.skuId,
                            selectedSku.kind
                          ).ios,
                          android: resolveSkuIconSpec(
                            selectedSku.skuId,
                            selectedSku.kind
                          ).android,
                          web: resolveSkuIconSpec(
                            selectedSku.skuId,
                            selectedSku.kind
                          ).android,
                        }}
                        tintColor={WOOD_THEME.ctaGoldBorder}
                        size={36}
                      />
                    </View>
                  )}
                </View>

                <View style={styles.sheetHeroInfo}>
                  <Text style={styles.sheetTitle}>{selectedSku.title}</Text>
                  <Text style={styles.sheetPrice}>
                    {selectedSku.priceSui} SUI ·{' '}
                    {formatMistToUsdEstimate(selectedSku.priceMist, usdPerSui)}
                  </Text>
                  {!selectedSku.active && (
                    <View style={styles.comingSoonBadge}>
                      <Text style={styles.comingSoonText}>Coming Soon</Text>
                    </View>
                  )}
                </View>
              </View>

              <View style={styles.sheetCard}>
                <Text style={styles.eyebrow}>What You Get</Text>
                <Text style={styles.sheetBodyCopy}>
                  {selectedSku.description}
                </Text>
                <Text style={styles.sheetSubCopy}>
                  {selectedSku.stackingRule}
                </Text>
                <Text style={styles.sheetSubCopy}>
                  Delivered directly to your valley once confirmed.
                </Text>
              </View>

              <View style={styles.sheetCard}>
                <Text style={styles.eyebrow}>Order Summary</Text>
                <View style={styles.splitLine}>
                  <Text style={styles.splitLabel}>
                    Service Fee ({feePctLabel}%)
                  </Text>
                  <Text style={styles.splitValue}>
                    {formatMistToSui(selectedSplit.feeMist, 4)} SUI
                  </Text>
                </View>
                <View style={styles.splitLine}>
                  <Text style={styles.splitLabel}>
                    Town Reserve ({netPctLabel}%)
                  </Text>
                  <Text style={styles.splitValue}>
                    {formatMistToSui(selectedSplit.netMist, 4)} SUI
                  </Text>
                </View>
                <View style={styles.splitDivider} />
                <View style={styles.splitLine}>
                  <Text style={styles.splitTotalLabel}>Total Charge (+ gas)</Text>
                  <Text style={styles.splitTotalValue}>
                    {formatMistToSui(selectedSplit.grossMist, 4)} SUI
                  </Text>
                </View>
              </View>

              {hasInsufficientBalance && purchasePhase === 'idle' && (
                <View style={styles.errorBanner}>
                  <Text selectable style={styles.errorBannerText}>
                    Insufficient balance: you have{' '}
                    {balanceMist !== null
                      ? formatMistToSui(balanceMist, 4)
                      : '0.0000'}{' '}
                    SUI, but need {formatMistToSui(selectedRequiredMist, 4)} SUI
                    (including ~0.02 SUI gas buffer).
                  </Text>
                </View>
              )}

              {(purchasePhase === 'signing' ||
                purchasePhase === 'pending_chain' ||
                purchasePhase === 'indexing') && (
                <View style={styles.progressBox}>
                  <ActivityIndicator
                    size="small"
                    color={WOOD_THEME.inkHeading}
                  />
                  <Text style={styles.progressText}>
                    {purchasePhase === 'signing'
                      ? 'Authorizing payment…'
                      : purchasePhase === 'pending_chain'
                        ? 'Confirming payment…'
                        : 'Payment confirmed! Delivering to your valley…'}
                  </Text>
                </View>
              )}

              {purchasePhase === 'confirmed' && purchaseTxDigest !== null && (
                <View style={styles.confirmedBox}>
                  <View style={styles.confirmedHeader}>
                    <SymbolView
                      name={{
                        ios: 'checkmark.circle.fill',
                        android: 'check_circle',
                        web: 'check_circle',
                      }}
                      tintColor={WOOD_THEME.ctaGreenBg}
                      size={22}
                    />
                    <Text style={styles.confirmedTitle}>
                      Delivered to Your Valley
                    </Text>
                  </View>
                  <Text selectable style={styles.digestText}>
                    Receipt: {purchaseTxDigest}
                  </Text>
                  <Pressable
                    accessibilityRole="button"
                    onPress={() => {
                      void WebBrowser.openBrowserAsync(
                        getSuiScanTxUrl(purchaseTxDigest)
                      );
                    }}
                    style={({ pressed }) => [
                      styles.explorerBtn,
                      pressed && styles.pressedScale,
                    ]}
                  >
                    <Text style={styles.explorerBtnText}>View Receipt</Text>
                  </Pressable>
                </View>
              )}

              {purchasePhase === 'failed' && purchaseError !== null && (
                <View style={styles.errorBanner}>
                  <Text selectable style={styles.errorBannerText}>
                    {purchaseError}
                  </Text>
                  {purchaseTxDigest !== null && (
                    <Pressable
                      accessibilityRole="button"
                      onPress={() => {
                        void WebBrowser.openBrowserAsync(
                          getSuiScanTxUrl(purchaseTxDigest)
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

              <View style={styles.sheetButtonRow}>
                {purchasePhase === 'confirmed' ? (
                  <Pressable
                    accessibilityRole="button"
                    onPress={handleDismissSheet}
                    style={({ pressed }) => [
                      styles.confirmBtn,
                      pressed && styles.pressedScale,
                    ]}
                  >
                    <Text style={styles.confirmBtnText}>Done</Text>
                  </Pressable>
                ) : (
                  <>
                    <Pressable
                      accessibilityRole="button"
                      disabled={
                        purchasePhase === 'signing' ||
                        purchasePhase === 'pending_chain' ||
                        purchasePhase === 'indexing'
                      }
                      onPress={handleDismissSheet}
                      style={({ pressed }) => [
                        styles.cancelBtn,
                        (purchasePhase === 'signing' ||
                          purchasePhase === 'pending_chain' ||
                          purchasePhase === 'indexing') &&
                          styles.btnDisabled,
                        pressed && styles.pressedScale,
                      ]}
                    >
                      <Text style={styles.cancelBtnText}>Close</Text>
                    </Pressable>

                    <Pressable
                      accessibilityRole="button"
                      disabled={
                        !selectedSku.active ||
                        hasInsufficientBalance ||
                        purchasePhase === 'signing' ||
                        purchasePhase === 'pending_chain' ||
                        purchasePhase === 'indexing'
                      }
                      onPress={() => {
                        void handleConfirmPurchase();
                      }}
                      style={({ pressed }) => [
                        styles.confirmBtn,
                        (!selectedSku.active ||
                          hasInsufficientBalance ||
                          purchasePhase === 'signing' ||
                          purchasePhase === 'pending_chain' ||
                          purchasePhase === 'indexing') &&
                          styles.btnDisabled,
                        pressed && styles.pressedScale,
                      ]}
                    >
                      <Text style={styles.confirmBtnText}>
                        {!selectedSku.active
                          ? 'Coming Soon'
                          : purchaseTxDigest !== null && purchasePhase === 'failed'
                            ? 'Retry'
                            : purchasePhase === 'failed'
                              ? 'Try Again'
                              : `Pay ${selectedSku.priceSui} SUI`}
                      </Text>
                    </Pressable>
                  </>
                )}
              </View>
            </ScrollView>
          </View>
        </View>
      )}

      {selectedBuybackAsset !== null && (
        <View style={styles.sheetOverlayRoot}>
          <Pressable
            accessibilityRole="button"
            accessibilityLabel="Dismiss buyback sheet"
            onPress={handleDismissBuybackSheet}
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
            <ScrollView
              showsVerticalScrollIndicator={false}
              contentContainerStyle={styles.sheetScroll}
            >
              <View style={styles.sheetHeroRow}>
                <View style={styles.sheetArtFrame}>
                  {(selectedBuybackAsset.imageUrl ??
                    resolveStoreSkuArtUrl(
                      selectedBuybackAsset.skuId,
                      selectedBuybackAsset.assetKey
                    )) !== null ? (
                    <Image
                      source={{
                        uri:
                          selectedBuybackAsset.imageUrl ??
                          resolveStoreSkuArtUrl(
                            selectedBuybackAsset.skuId,
                            selectedBuybackAsset.assetKey
                          ) ??
                          '',
                      }}
                      recyclingKey={`bb-sheet-${selectedBuybackAsset.objectId}`}
                      contentFit="cover"
                      cachePolicy="memory-disk"
                      style={styles.sheetArtImage}
                    />
                  ) : (
                    <View style={styles.skuArtPlaceholder}>
                      <SymbolView
                        name={{
                          ios: 'sparkles',
                          android: 'auto_awesome',
                          web: 'auto_awesome',
                        }}
                        tintColor={WOOD_THEME.ctaGoldBorder}
                        size={32}
                      />
                    </View>
                  )}
                </View>

                <View style={styles.sheetHeroInfo}>
                  <Text style={styles.sheetTitle}>
                    {selectedBuybackAsset.title}
                  </Text>
                  <Text style={styles.sheetSubCopy}>
                    {selectedBuybackAsset.series ?? 'Perpetual Collectible'}
                    {selectedBuybackAsset.serial !== null
                      ? ` #${selectedBuybackAsset.serial}`
                      : ''}
                  </Text>
                  <Pressable
                    accessibilityRole="button"
                    onPress={() => {
                      void WebBrowser.openBrowserAsync(
                        getSuiScanObjectUrl(selectedBuybackAsset.objectId)
                      );
                    }}
                    style={({ pressed }) => [
                      styles.txInlineLinkBtn,
                      pressed && styles.pressedScale,
                    ]}
                  >
                    <Text style={styles.txInlineLink}>
                      Object {formatShortSuiAddress(selectedBuybackAsset.objectId)}
                    </Text>
                  </Pressable>
                </View>
              </View>

              <View style={styles.sheetCard}>
                <Text style={styles.eyebrow}>Buyback Summary</Text>
                {buybackPhase === 'quoting' ? (
                  <View style={styles.progressBox}>
                    <ActivityIndicator
                      size="small"
                      color={WOOD_THEME.inkHeading}
                    />
                    <Text style={styles.progressText}>
                      Checking buyback offer…
                    </Text>
                  </View>
                ) : buybackQuote !== null ? (
                  <>
                    <View style={styles.splitLine}>
                      <Text style={styles.splitLabel}>Original Price</Text>
                      <Text style={styles.splitValue}>
                        {formatMistToSui(buybackQuote.originalPriceMist, 4)} SUI
                      </Text>
                    </View>
                    <View style={styles.splitLine}>
                      <Text style={styles.splitLabel}>
                        Gross Buyback ({Math.round(buybackQuote.buybackRateBps / 100)}%)
                      </Text>
                      <Text style={styles.splitValue}>
                        {formatMistToSui(buybackQuote.grossMist, 4)} SUI
                      </Text>
                    </View>
                    <View style={styles.splitLine}>
                      <Text style={styles.splitLabel}>
                        Service Fee ({Math.round(buybackQuote.feeBps / 100)}%)
                      </Text>
                      <Text style={styles.splitValue}>
                        -{formatMistToSui(buybackQuote.feeMist, 4)} SUI
                      </Text>
                    </View>
                    <View style={styles.splitDivider} />
                    <View style={styles.splitLine}>
                      <Text style={styles.splitTotalLabel}>
                        You Receive (90% Net)
                      </Text>
                      <Text style={styles.splitTotalValue}>
                        {formatMistToSui(buybackQuote.netMist, 4)} SUI
                      </Text>
                    </View>
                  </>
                ) : (
                  <Text style={styles.sheetSubCopy}>
                    Offer unavailable right now. Only the original buyer can
                    trade back eligible collectibles after the cooldown.
                  </Text>
                )}
              </View>

              {(buybackPhase === 'signing' ||
                buybackPhase === 'pending_chain') && (
                <View style={styles.progressBox}>
                  <ActivityIndicator
                    size="small"
                    color={WOOD_THEME.inkHeading}
                  />
                  <Text style={styles.progressText}>
                    {buybackPhase === 'signing'
                      ? 'Authorizing buyback…'
                      : 'Confirming buyback…'}
                  </Text>
                </View>
              )}

              {buybackPhase === 'confirmed' && buybackTxDigest !== null && (
                <View style={styles.confirmedBox}>
                  <View style={styles.confirmedHeader}>
                    <SymbolView
                      name={{
                        ios: 'checkmark.circle.fill',
                        android: 'check_circle',
                        web: 'check_circle',
                      }}
                      tintColor={WOOD_THEME.ctaGreenBg}
                      size={22}
                    />
                    <Text style={styles.confirmedTitle}>Buyback Complete</Text>
                  </View>
                  <Text selectable style={styles.digestText}>
                    Receipt: {buybackTxDigest}
                  </Text>
                  <Pressable
                    accessibilityRole="button"
                    onPress={() => {
                      void WebBrowser.openBrowserAsync(
                        getSuiScanTxUrl(buybackTxDigest)
                      );
                    }}
                    style={({ pressed }) => [
                      styles.explorerBtn,
                      pressed && styles.pressedScale,
                    ]}
                  >
                    <Text style={styles.explorerBtnText}>View Receipt</Text>
                  </Pressable>
                </View>
              )}

              {buybackError !== null && (
                <View style={styles.errorBanner}>
                  <Text selectable style={styles.errorBannerText}>
                    {buybackError}
                  </Text>
                  {buybackTxDigest !== null && (
                    <Pressable
                      accessibilityRole="button"
                      onPress={() => {
                        void WebBrowser.openBrowserAsync(
                          getSuiScanTxUrl(buybackTxDigest)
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

              <View style={styles.sheetButtonRow}>
                {buybackPhase === 'confirmed' ? (
                  <Pressable
                    accessibilityRole="button"
                    onPress={handleDismissBuybackSheet}
                    style={({ pressed }) => [
                      styles.confirmBtn,
                      pressed && styles.pressedScale,
                    ]}
                  >
                    <Text style={styles.confirmBtnText}>Done</Text>
                  </Pressable>
                ) : (
                  <>
                    <Pressable
                      accessibilityRole="button"
                      disabled={
                        buybackPhase === 'signing' ||
                        buybackPhase === 'pending_chain'
                      }
                      onPress={handleDismissBuybackSheet}
                      style={({ pressed }) => [
                        styles.cancelBtn,
                        (buybackPhase === 'signing' ||
                          buybackPhase === 'pending_chain') &&
                          styles.btnDisabled,
                        pressed && styles.pressedScale,
                      ]}
                    >
                      <Text style={styles.cancelBtnText}>Close</Text>
                    </Pressable>

                    <Pressable
                      accessibilityRole="button"
                      disabled={
                        buybackQuote === null ||
                        !buybackQuote.eligible ||
                        buybackPhase === 'quoting' ||
                        buybackPhase === 'signing' ||
                        buybackPhase === 'pending_chain'
                      }
                      onPress={() => {
                        void handleConfirmBuyback();
                      }}
                      style={({ pressed }) => [
                        styles.confirmBtn,
                        (buybackQuote === null ||
                          !buybackQuote.eligible ||
                          buybackPhase === 'quoting' ||
                          buybackPhase === 'signing' ||
                          buybackPhase === 'pending_chain') &&
                          styles.btnDisabled,
                        pressed && styles.pressedScale,
                      ]}
                    >
                      <Text style={styles.confirmBtnText}>
                        {buybackQuote !== null && buybackQuote.eligible
                          ? `Sell for ${formatMistToSui(buybackQuote.netMist, 4)} SUI`
                          : 'Not Eligible'}
                      </Text>
                    </Pressable>
                  </>
                )}
              </View>
            </ScrollView>
          </View>
        </View>
      )}

      <WalletSettingsModal
        visible={walletModalOpen}
        onClose={() => {
          setWalletModalOpen(false);
          void loadStoreState(false);
        }}
        hideStoreShortcut
      />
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
    gap: 12,
    marginBottom: 12,
  },
  walletSummaryCard: {
    backgroundColor: WOOD_THEME.cardBg,
    borderRadius: 20,
    borderCurve: 'continuous',
    borderWidth: 1.5,
    borderColor: WOOD_THEME.sheetBorder,
    padding: 12,
    gap: 10,
  },
  walletSummaryTop: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 12,
  },
  walletSummaryInfo: {
    flex: 1,
    flexShrink: 1,
    gap: 2,
  },
  eyebrow: {
    color: WOOD_THEME.inkMuted,
    fontSize: 10,
    fontWeight: '800',
    letterSpacing: 0.7,
  },
  balanceHeadline: {
    color: WOOD_THEME.inkPrimary,
    fontSize: 22,
    fontWeight: '900',
    fontVariant: ['tabular-nums'],
  },
  balanceSubtext: {
    color: WOOD_THEME.inkSecondary,
    fontSize: 12,
    fontWeight: '700',
    fontVariant: ['tabular-nums'],
  },
  walletBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
    minHeight: 44,
    paddingHorizontal: 12,
    borderRadius: 12,
    borderCurve: 'continuous',
    backgroundColor: WOOD_THEME.ctaWoodSoftBg,
    borderWidth: 1.5,
    borderColor: WOOD_THEME.cardBorder,
    flexShrink: 0,
  },
  walletBtnText: {
    color: WOOD_THEME.inkPrimary,
    fontSize: 13,
    fontWeight: '800',
  },
  pendingBanner: {
    backgroundColor: WOOD_THEME.cardHighlightBg,
    borderRadius: 10,
    borderCurve: 'continuous',
    borderWidth: 1,
    borderColor: WOOD_THEME.tabActiveBorder,
    paddingHorizontal: 10,
    paddingVertical: 7,
  },
  pendingBannerText: {
    color: WOOD_THEME.inkHeading,
    fontSize: 11.5,
    fontWeight: '700',
  },
  entitlementCard: {
    backgroundColor: WOOD_THEME.cardBg,
    borderRadius: 18,
    borderCurve: 'continuous',
    borderWidth: 1.5,
    borderColor: WOOD_THEME.cardBorder,
    padding: 12,
    gap: 8,
  },
  entitlementChipRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 6,
  },
  entitlementChip: {
    backgroundColor: WOOD_THEME.badgeGoldBg,
    borderRadius: 999,
    borderCurve: 'continuous',
    borderWidth: 1,
    borderColor: WOOD_THEME.badgeGoldBorder,
    paddingHorizontal: 10,
    paddingVertical: 4,
  },
  entitlementChipText: {
    color: WOOD_THEME.badgeGoldText,
    fontSize: 11,
    fontWeight: '800',
    fontVariant: ['tabular-nums'],
  },
  entitlementActionRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 8,
  },
  entitlementActionBtn: {
    minHeight: 44,
    borderRadius: 10,
    borderCurve: 'continuous',
    backgroundColor: WOOD_THEME.ctaWoodBg,
    paddingHorizontal: 12,
    alignItems: 'center',
    justifyContent: 'center',
  },
  entitlementActionText: {
    color: WOOD_THEME.inkOnDark,
    fontSize: 11.5,
    fontWeight: '800',
  },
  actionFeedbackText: {
    color: WOOD_THEME.inkHeading,
    fontSize: 11.5,
    fontWeight: '700',
  },
  errorBanner: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    backgroundColor: WOOD_THEME.ctaDangerSoftBg,
    borderRadius: 16,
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
    lineHeight: 16,
  },
  retryPill: {
    minHeight: 44,
    minWidth: 44,
    borderRadius: 10,
    borderCurve: 'continuous',
    backgroundColor: WOOD_THEME.ctaDangerBg,
    paddingHorizontal: 12,
    alignItems: 'center',
    justifyContent: 'center',
    flexShrink: 0,
  },
  retryPillText: {
    color: WOOD_THEME.inkOnDark,
    fontSize: 11.5,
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
  },
  tabBtnActive: {
    backgroundColor: WOOD_THEME.tabActiveBg,
    borderWidth: 1.5,
    borderColor: WOOD_THEME.tabActiveBorder,
  },
  tabBtnText: {
    color: WOOD_THEME.inkSecondary,
    fontSize: 12.5,
    fontWeight: '800',
    fontVariant: ['tabular-nums'],
  },
  tabBtnTextActive: {
    color: WOOD_THEME.inkPrimary,
  },
  skuCard: {
    flexDirection: 'row',
    gap: 12,
    backgroundColor: WOOD_THEME.cardBg,
    borderRadius: 18,
    borderCurve: 'continuous',
    borderWidth: 1.5,
    borderColor: WOOD_THEME.cardBorder,
    padding: 12,
    marginBottom: 12,
    alignItems: 'center',
  },
  skuCardInactive: {
    opacity: 0.8,
    backgroundColor: WOOD_THEME.cardMutedBg,
  },
  skuArtFrame: {
    width: 84,
    height: 84,
    borderRadius: 10,
    borderCurve: 'continuous',
    overflow: 'hidden',
    backgroundColor: WOOD_THEME.cardMutedBg,
    borderWidth: 1,
    borderColor: WOOD_THEME.imageOutline,
    flexShrink: 0,
  },
  skuArtImage: {
    width: 84,
    height: 84,
  },
  skuArtPlaceholder: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: WOOD_THEME.badgeGoldBg,
  },
  skuBody: {
    flex: 1,
    flexShrink: 1,
    gap: 5,
  },
  skuTopRow: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    justifyContent: 'space-between',
    gap: 8,
  },
  skuTitle: {
    flex: 1,
    flexShrink: 1,
    color: WOOD_THEME.inkPrimary,
    fontSize: 14,
    fontWeight: '900',
  },
  comingSoonBadge: {
    backgroundColor: WOOD_THEME.tabInactiveBg,
    borderRadius: 999,
    borderCurve: 'continuous',
    borderWidth: 1,
    borderColor: WOOD_THEME.cardBorder,
    paddingHorizontal: 8,
    paddingVertical: 2,
    flexShrink: 0,
  },
  comingSoonText: {
    color: WOOD_THEME.inkSecondary,
    fontSize: 10,
    fontWeight: '800',
  },
  skuDescription: {
    color: WOOD_THEME.inkSecondary,
    fontSize: 11.5,
    lineHeight: 16,
    fontWeight: '600',
  },
  skuBottomRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 8,
    marginTop: 2,
  },
  priceCol: {
    flex: 1,
    flexShrink: 1,
    gap: 1,
  },
  priceSuiText: {
    color: WOOD_THEME.inkHeading,
    fontSize: 14,
    fontWeight: '900',
    fontVariant: ['tabular-nums'],
  },
  priceUsdText: {
    color: WOOD_THEME.inkMuted,
    fontSize: 10.5,
    fontWeight: '700',
    fontVariant: ['tabular-nums'],
  },
  skuActionPill: {
    minHeight: 44,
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
  skuActionPillDisabled: {
    backgroundColor: WOOD_THEME.tabInactiveBg,
    borderColor: WOOD_THEME.cardBorder,
  },
  skuActionPillWarn: {
    backgroundColor: WOOD_THEME.badgeGoldBg,
  },
  skuActionText: {
    color: WOOD_THEME.inkPrimary,
    fontSize: 12,
    fontWeight: '900',
  },
  skuActionTextDisabled: {
    color: WOOD_THEME.inkMuted,
  },
  receiptCard: {
    backgroundColor: WOOD_THEME.cardBg,
    borderRadius: 18,
    borderCurve: 'continuous',
    borderWidth: 1.5,
    borderColor: WOOD_THEME.cardBorder,
    padding: 12,
    marginBottom: 12,
    gap: 8,
  },
  receiptCardTop: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 8,
  },
  receiptTitleCol: {
    flex: 1,
    flexShrink: 1,
    gap: 2,
  },
  receiptMeta: {
    color: WOOD_THEME.inkSecondary,
    fontSize: 11,
    fontWeight: '600',
  },
  statusPill: {
    backgroundColor: WOOD_THEME.badgeGoldBg,
    borderRadius: 999,
    borderCurve: 'continuous',
    borderWidth: 1,
    borderColor: WOOD_THEME.badgeGoldBorder,
    paddingHorizontal: 8,
    paddingVertical: 3,
    flexShrink: 0,
  },
  statusPillText: {
    color: WOOD_THEME.badgeGoldText,
    fontSize: 10,
    fontWeight: '800',
  },
  receiptSplitRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 8,
  },
  receiptSplitText: {
    flex: 1,
    flexShrink: 1,
    color: WOOD_THEME.inkHeading,
    fontSize: 11.5,
    fontWeight: '700',
    fontVariant: ['tabular-nums'],
  },
  emptyCard: {
    backgroundColor: WOOD_THEME.cardBg,
    borderRadius: 18,
    borderCurve: 'continuous',
    borderWidth: 1.5,
    borderColor: WOOD_THEME.cardBorder,
    padding: 24,
    alignItems: 'center',
    gap: 8,
  },
  emptyTitle: {
    color: WOOD_THEME.inkHeading,
    fontSize: 15,
    fontWeight: '900',
  },
  emptyBody: {
    color: WOOD_THEME.inkSecondary,
    fontSize: 12.5,
    lineHeight: 18,
    textAlign: 'center',
  },
  skeletonCard: {
    flexDirection: 'row',
    gap: 12,
    backgroundColor: WOOD_THEME.cardMutedBg,
    borderRadius: 18,
    borderCurve: 'continuous',
    borderWidth: 1.5,
    borderColor: WOOD_THEME.cardBorder,
    padding: 12,
    marginBottom: 12,
    alignItems: 'center',
  },
  skeletonThumb: {
    width: 84,
    height: 84,
    borderRadius: 10,
    borderCurve: 'continuous',
    backgroundColor: WOOD_THEME.sheetDeepBg,
  },
  skeletonBody: {
    flex: 1,
    gap: 8,
  },
  skeletonLineWide: {
    height: 16,
    width: '78%',
    borderRadius: 8,
    borderCurve: 'continuous',
    backgroundColor: WOOD_THEME.sheetDeepBg,
  },
  skeletonLineShort: {
    height: 12,
    width: '55%',
    borderRadius: 6,
    borderCurve: 'continuous',
    backgroundColor: WOOD_THEME.sheetDeepBg,
  },
  skeletonPill: {
    height: 28,
    width: 96,
    borderRadius: 8,
    borderCurve: 'continuous',
    backgroundColor: WOOD_THEME.sheetDeepBg,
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
    paddingHorizontal: 20,
    paddingTop: 12,
  },
  sheetHandleWrap: {
    alignItems: 'center',
    paddingBottom: 12,
  },
  sheetHandlePill: {
    width: 36,
    height: 4,
    borderRadius: 2,
    borderCurve: 'continuous',
    backgroundColor: WOOD_THEME.cardBorder,
  },
  sheetScroll: {
    gap: 14,
    paddingBottom: 12,
  },
  sheetHeroRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
  },
  sheetArtFrame: {
    width: 72,
    height: 72,
    borderRadius: 12,
    borderCurve: 'continuous',
    overflow: 'hidden',
    backgroundColor: WOOD_THEME.cardMutedBg,
    borderWidth: 1,
    borderColor: WOOD_THEME.imageOutline,
    flexShrink: 0,
  },
  sheetArtImage: {
    width: 72,
    height: 72,
  },
  sheetHeroInfo: {
    flex: 1,
    flexShrink: 1,
    gap: 4,
    alignItems: 'flex-start',
  },
  sheetTitle: {
    color: WOOD_THEME.inkHeading,
    fontSize: 17,
    fontWeight: '900',
  },
  sheetPrice: {
    color: WOOD_THEME.inkPrimary,
    fontSize: 14,
    fontWeight: '800',
    fontVariant: ['tabular-nums'],
  },
  sheetCard: {
    backgroundColor: WOOD_THEME.cardBg,
    borderRadius: 16,
    borderCurve: 'continuous',
    borderWidth: 1.5,
    borderColor: WOOD_THEME.cardBorder,
    padding: 16,
    gap: 8,
  },
  sheetBodyCopy: {
    color: WOOD_THEME.inkPrimary,
    fontSize: 13,
    lineHeight: 19,
    fontWeight: '600',
  },
  sheetSubCopy: {
    color: WOOD_THEME.inkSecondary,
    fontSize: 11.5,
    lineHeight: 16,
  },
  splitLine: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 12,
  },
  splitLabel: {
    flex: 1,
    flexShrink: 1,
    color: WOOD_THEME.inkSecondary,
    fontSize: 12,
    fontWeight: '700',
  },
  splitValue: {
    flexShrink: 0,
    color: WOOD_THEME.inkPrimary,
    fontSize: 12,
    fontWeight: '800',
    fontVariant: ['tabular-nums'],
  },
  splitDivider: {
    height: 1,
    backgroundColor: WOOD_THEME.cardBorder,
    marginVertical: 2,
  },
  splitTotalLabel: {
    flex: 1,
    flexShrink: 1,
    color: WOOD_THEME.inkHeading,
    fontSize: 13,
    fontWeight: '900',
  },
  splitTotalValue: {
    flexShrink: 0,
    color: WOOD_THEME.inkHeading,
    fontSize: 13,
    fontWeight: '900',
    fontVariant: ['tabular-nums'],
  },
  progressBox: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    backgroundColor: WOOD_THEME.cardHighlightBg,
    borderRadius: 12,
    borderCurve: 'continuous',
    borderWidth: 1.5,
    borderColor: WOOD_THEME.tabActiveBorder,
    padding: 12,
  },
  progressText: {
    flex: 1,
    flexShrink: 1,
    color: WOOD_THEME.inkHeading,
    fontSize: 12.5,
    fontWeight: '800',
  },
  confirmedBox: {
    backgroundColor: WOOD_THEME.cardBg,
    borderRadius: 16,
    borderCurve: 'continuous',
    borderWidth: 2,
    borderColor: WOOD_THEME.ctaGreenBg,
    padding: 12,
    gap: 8,
  },
  confirmedHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  confirmedTitle: {
    flex: 1,
    flexShrink: 1,
    color: WOOD_THEME.ctaGreenBg,
    fontSize: 14,
    fontWeight: '900',
  },
  digestText: {
    color: WOOD_THEME.inkSecondary,
    fontSize: 11.5,
    fontWeight: '700',
  },
  explorerBtn: {
    minHeight: 44,
    borderRadius: 10,
    borderCurve: 'continuous',
    backgroundColor: WOOD_THEME.ctaWoodBg,
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: 12,
  },
  explorerBtnText: {
    color: WOOD_THEME.inkOnDark,
    fontSize: 12.5,
    fontWeight: '800',
  },
  sheetButtonRow: {
    flexDirection: 'row',
    gap: 12,
    paddingTop: 4,
  },
  cancelBtn: {
    flex: 1,
    minHeight: 48,
    borderRadius: 12,
    borderCurve: 'continuous',
    backgroundColor: WOOD_THEME.ctaWoodSoftBg,
    borderWidth: 1.5,
    borderColor: WOOD_THEME.cardBorder,
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: 12,
  },
  cancelBtnText: {
    color: WOOD_THEME.inkPrimary,
    fontSize: 13.5,
    fontWeight: '800',
  },
  confirmBtn: {
    flex: 2,
    minHeight: 48,
    borderRadius: 12,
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
    fontVariant: ['tabular-nums'],
  },
  btnDisabled: {
    opacity: 0.45,
  },
  pressedScale: {
    transform: [{ scale: 0.96 }],
  },
  eligibleBadge: {
    backgroundColor: WOOD_THEME.badgeGoldBg,
    borderColor: WOOD_THEME.badgeGoldBorder,
  },
  eligibleBadgeText: {
    color: WOOD_THEME.badgeGoldText,
  },
  txInlineLinkBtn: {
    minHeight: 44,
    justifyContent: 'center',
  },
  txInlineLink: {
    color: WOOD_THEME.ctaWoodBg,
    fontSize: 11.5,
    fontWeight: '800',
  },
});
