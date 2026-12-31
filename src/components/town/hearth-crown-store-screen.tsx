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
  View,
} from 'react-native';
import type { SFSymbol } from 'sf-symbols-typescript';

import { WOOD_THEME } from '@/components/town/wood-theme';
import { ANVIL_FEE_DEFAULTS, type AnvilSkuKindCode } from '@/constants/sui-contracts';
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
  const [activeTab, setActiveTab] = useState<StoreTab>('CATALOG');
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
    const walletSummary = await ensureLocalSuiWallet();

    setWallet(walletSummary);

    await replayPendingStoreTransactions().catch(() => ({
      attempted: 0,
      retired: 0,
    }));
    setPendingTxCount(loadPendingStoreTxDigests().length);

    const [
      catalogRes,
      balanceRes,
      purchasesRes,
      profileRes,
      assetsRes,
      cosmeticsRes,
    ] = await Promise.allSettled([
      fetchStoreCatalogFromApi(),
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
      loadIssues.push('Could not load store catalog from Sui Testnet or backend.');
    }

    if (balanceRes.status === 'fulfilled') {
      setBalanceMist(balanceRes.value);
    } else {
      loadIssues.push('Could not refresh Testnet SUI balance.');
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

  useEffect(() => {
    let cancelled = false;

    const runInitialLoad = async (): Promise<void> => {
      try {
        const walletSummary = await ensureLocalSuiWallet();

        if (cancelled) {
          return;
        }

        setWallet(walletSummary);

        await replayPendingStoreTransactions().catch(() => ({
          attempted: 0,
          retired: 0,
        }));

        if (cancelled) {
          return;
        }

        setPendingTxCount(loadPendingStoreTxDigests().length);

        const [
          catalogRes,
          balanceRes,
          purchasesRes,
          profileRes,
          assetsRes,
          cosmeticsRes,
        ] = await Promise.allSettled([
          fetchStoreCatalogFromApi(),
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
          loadIssues.push('Could not load store catalog from Sui Testnet or backend.');
        }

        if (balanceRes.status === 'fulfilled') {
          setBalanceMist(balanceRes.value);
        } else {
          loadIssues.push('Could not refresh Testnet SUI balance.');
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

    void runInitialLoad();

    return () => {
      cancelled = true;
    };
  }, []);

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
      wallet === null ||
      buybackQuote === null ||
      !buybackQuote.eligible
    ) {
      return;
    }

    setBuybackError(null);
    setBuybackPhase('signing');

    try {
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
        setBuybackError('Transaction digest was not returned by Sui Testnet.');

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
          : 'Could not complete Sui Testnet buyback transaction.'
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
        'Transaction broadcast to Sui Testnet, but server indexing has not completed yet. Tap Retry Sync.'
    );
  };

  const handleConfirmPurchase = async (): Promise<void> => {
    if (selectedSku === null || wallet === null || catalog === null) {
      return;
    }

    if (!selectedSku.active) {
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
      const accountId =
        sessionStorage.getString('mp.v1.accountId') ?? wallet.suiAddress;

      setPurchasePhase('pending_chain');

      const execRes = await signAndExecuteSuiTransaction({
        buildTx: (tx, senderAddress) => {
          buildStorePurchaseTransaction(tx, {
            skuId: selectedSku.skuId,
            kind: selectedSku.kind,
            expectedCatalogVersion: catalog.catalogVersion,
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
          recipientAddress: wallet.suiAddress,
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
        setPurchaseError('Transaction digest was not returned by Sui Testnet.');

        return;
      }

      await handleSyncConfirmedDigest(execRes.txDigest);
    } catch (err) {
      setPurchasePhase('failed');
      setPurchaseError(
        err instanceof Error
          ? err.message
          : 'Could not sign or broadcast Sui Testnet transaction.'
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
            <Text style={styles.eyebrow}>SUI TESTNET WALLET</Text>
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
              {wallet !== null ? wallet.shortAddress : 'Preparing keypair'}
            </Text>
          </View>
          <Pressable
            accessibilityRole="button"
            accessibilityLabel="Refresh store and balance"
            disabled={isRefreshing}
            onPress={() => {
              void loadStoreState(true);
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

        <View style={styles.splitNoticePill}>
          <SymbolView
            name={{
              ios: 'checkmark.shield.fill',
              android: 'verified',
              web: 'verified',
            }}
            tintColor={WOOD_THEME.badgeGoldText}
            size={15}
          />
          <Text style={styles.splitNoticeText}>
            Every purchase splits {feePctLabel}% FeeVault / {netPctLabel}%{' '}
            TreasuryLiquidityPool on-chain
          </Text>
        </View>

        {pendingTxCount > 0 && (
          <View style={styles.pendingBanner}>
            <Text style={styles.pendingBannerText}>
              {pendingTxCount} pending Sui Testnet{' '}
              {pendingTxCount === 1 ? 'transaction' : 'transactions'} syncing
              with Anvil.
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
          <Text style={styles.eyebrow}>ACTIVE ENTITLEMENTS &amp; PASSES</Text>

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
            onPress={() => {
              void loadStoreState(true);
            }}
            style={styles.retryPill}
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
          style={[
            styles.tabBtn,
            activeTab === 'CATALOG' && styles.tabBtnActive,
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
          style={[
            styles.tabBtn,
            activeTab === 'BUYBACK' && styles.tabBtnActive,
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
          style={[
            styles.tabBtn,
            activeTab === 'RECEIPTS' && styles.tabBtnActive,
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
            Perpetual cosmetic NFTs purchased by your wallet appear here for
            treasury buyback at 20% gross (10% FeeVault fee / 90% net SUI).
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
            Completed Sui Testnet purchases will appear here with their 15%
            FeeVault and 85% TreasuryLiquidityPool breakdown and SuiScan link.
          </Text>
        </View>
      );
    }

    return (
      <View style={styles.emptyCard}>
        <Text style={styles.emptyTitle}>Catalog Unavailable</Text>
        <Text style={styles.emptyBody}>
          Pull or tap Retry above to reload Hearth &amp; Crown items from Sui
          Testnet.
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

      <BottomSheet
        isPresented={selectedSku !== null}
        onDismiss={handleDismissSheet}
        snapPoints={['half', 'full']}
        containerColor={WOOD_THEME.sheetBg}
      >
        {selectedSku !== null && selectedSplit !== null && (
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
              <Text style={styles.eyebrow}>ENTITLEMENT &amp; RULES</Text>
              <Text style={styles.sheetBodyCopy}>
                {selectedSku.description}
              </Text>
              <Text style={styles.sheetSubCopy}>
                {selectedSku.stackingRule}
              </Text>
              <Text style={styles.sheetSubCopy}>
                Non-refundable digital item delivered to your linked Anvil
                account after Sui Testnet finality.
              </Text>
            </View>

            <View style={styles.sheetCard}>
              <Text style={styles.eyebrow}>ON-CHAIN SPLIT BREAKDOWN</Text>
              <View style={styles.splitLine}>
                <Text style={styles.splitLabel}>
                  Platform Fee ({feePctLabel}% → FeeVault)
                </Text>
                <Text style={styles.splitValue}>
                  {formatMistToSui(selectedSplit.feeMist, 4)} SUI
                </Text>
              </View>
              <View style={styles.splitLine}>
                <Text style={styles.splitLabel}>
                  Reserve Pool ({netPctLabel}% → TreasuryLiquidityPool)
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
                    ? 'Signing Sui Testnet PTB on device…'
                    : purchasePhase === 'pending_chain'
                      ? 'Broadcasting & awaiting Sui Testnet finality…'
                      : 'Confirmed on Sui! Indexing & applying entitlement…'}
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
                    Purchase Confirmed &amp; Delivered
                  </Text>
                </View>
                <Text selectable style={styles.digestText}>
                  Tx: {purchaseTxDigest}
                </Text>
                <Pressable
                  onPress={() => {
                    void WebBrowser.openBrowserAsync(
                      getSuiScanTxUrl(purchaseTxDigest)
                    );
                  }}
                  style={styles.explorerBtn}
                >
                  <Text style={styles.explorerBtnText}>
                    View on SuiScan Testnet
                  </Text>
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
                    onPress={() => {
                      void WebBrowser.openBrowserAsync(
                        getSuiScanTxUrl(purchaseTxDigest)
                      );
                    }}
                    style={styles.retryPill}
                  >
                    <Text style={styles.retryPillText}>SuiScan</Text>
                  </Pressable>
                )}
              </View>
            )}

            <View style={styles.sheetButtonRow}>
              {purchasePhase === 'confirmed' ? (
                <Pressable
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
                    disabled={
                      purchasePhase === 'signing' ||
                      purchasePhase === 'pending_chain' ||
                      purchasePhase === 'indexing'
                    }
                    onPress={handleDismissSheet}
                    style={({ pressed }) => [
                      styles.cancelBtn,
                      pressed && styles.pressedScale,
                    ]}
                  >
                    <Text style={styles.cancelBtnText}>Close</Text>
                  </Pressable>

                  <Pressable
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
                          ? 'Retry Sync'
                          : purchasePhase === 'failed'
                            ? 'Retry Purchase'
                            : `Pay ${selectedSku.priceSui} SUI`}
                    </Text>
                  </Pressable>
                </>
              )}
            </View>
          </ScrollView>
        )}
      </BottomSheet>

      <BottomSheet
        isPresented={selectedBuybackAsset !== null}
        onDismiss={handleDismissBuybackSheet}
        snapPoints={['half', 'full']}
        containerColor={WOOD_THEME.sheetBg}
      >
        {selectedBuybackAsset !== null && (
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
                  onPress={() => {
                    void WebBrowser.openBrowserAsync(
                      getSuiScanObjectUrl(selectedBuybackAsset.objectId)
                    );
                  }}
                >
                  <Text style={styles.txInlineLink}>
                    Object {formatShortSuiAddress(selectedBuybackAsset.objectId)}
                  </Text>
                </Pressable>
              </View>
            </View>

            <View style={styles.sheetCard}>
              <Text style={styles.eyebrow}>
                TREASURY BUYBACK QUOTE (20% GROSS / 10% FEE)
              </Text>
              {buybackPhase === 'quoting' ? (
                <View style={styles.progressBox}>
                  <ActivityIndicator
                    size="small"
                    color={WOOD_THEME.inkHeading}
                  />
                  <Text style={styles.progressText}>
                    Requesting live buyback quote from server…
                  </Text>
                </View>
              ) : buybackQuote !== null ? (
                <>
                  <View style={styles.splitLine}>
                    <Text style={styles.splitLabel}>Original Cost Basis</Text>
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
                      FeeVault Fee ({Math.round(buybackQuote.feeBps / 100)}%)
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
                  Live quote unavailable. Only the original buyer can sell an
                  eligible perpetual collectible back to the TreasuryLiquidityPool
                  after the cooldown window.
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
                    ? 'Signing Sui buyback transaction…'
                    : 'Broadcasting buyback to Sui Testnet…'}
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
                  Tx: {buybackTxDigest}
                </Text>
                <Pressable
                  onPress={() => {
                    void WebBrowser.openBrowserAsync(
                      getSuiScanTxUrl(buybackTxDigest)
                    );
                  }}
                  style={styles.explorerBtn}
                >
                  <Text style={styles.explorerBtnText}>
                    View on SuiScan Testnet
                  </Text>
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
                    onPress={() => {
                      void WebBrowser.openBrowserAsync(
                        getSuiScanTxUrl(buybackTxDigest)
                      );
                    }}
                    style={styles.retryPill}
                  >
                    <Text style={styles.retryPillText}>SuiScan</Text>
                  </Pressable>
                )}
              </View>
            )}

            <View style={styles.sheetButtonRow}>
              {buybackPhase === 'confirmed' ? (
                <Pressable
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
                    disabled={
                      buybackPhase === 'signing' ||
                      buybackPhase === 'pending_chain'
                    }
                    onPress={handleDismissBuybackSheet}
                    style={({ pressed }) => [
                      styles.cancelBtn,
                      pressed && styles.pressedScale,
                    ]}
                  >
                    <Text style={styles.cancelBtnText}>Close</Text>
                  </Pressable>

                  <Pressable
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
        )}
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
  walletSummaryCard: {
    backgroundColor: WOOD_THEME.cardBg,
    borderRadius: 18,
    borderWidth: 2,
    borderColor: WOOD_THEME.sheetBorder,
    padding: 14,
    gap: 10,
  },
  walletSummaryTop: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 10,
  },
  walletSummaryInfo: {
    flex: 1,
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
  splitNoticePill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 7,
    backgroundColor: WOOD_THEME.badgeGoldBg,
    borderRadius: 10,
    borderWidth: 1,
    borderColor: WOOD_THEME.badgeGoldBorder,
    paddingHorizontal: 10,
    paddingVertical: 7,
  },
  splitNoticeText: {
    flex: 1,
    color: WOOD_THEME.badgeGoldText,
    fontSize: 11,
    fontWeight: '800',
  },
  pendingBanner: {
    backgroundColor: WOOD_THEME.cardHighlightBg,
    borderRadius: 10,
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
    borderRadius: 16,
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
    lineHeight: 16,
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
    fontSize: 12.5,
    fontWeight: '800',
  },
  tabBtnTextActive: {
    color: WOOD_THEME.inkPrimary,
  },
  skuCard: {
    flexDirection: 'row',
    gap: 12,
    backgroundColor: WOOD_THEME.cardBg,
    borderRadius: 22,
    borderWidth: 1.5,
    borderColor: WOOD_THEME.cardBorder,
    padding: 12,
    marginBottom: 10,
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
    overflow: 'hidden',
    backgroundColor: WOOD_THEME.cardMutedBg,
    borderWidth: 1,
    borderColor: WOOD_THEME.imageOutline,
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
    gap: 5,
  },
  skuTopRow: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    justifyContent: 'space-between',
    gap: 6,
  },
  skuTitle: {
    flex: 1,
    color: WOOD_THEME.inkPrimary,
    fontSize: 14,
    fontWeight: '900',
  },
  comingSoonBadge: {
    backgroundColor: WOOD_THEME.tabInactiveBg,
    borderRadius: 999,
    borderWidth: 1,
    borderColor: WOOD_THEME.cardBorder,
    paddingHorizontal: 8,
    paddingVertical: 2,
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
    backgroundColor: WOOD_THEME.ctaGoldBg,
    borderWidth: 1.5,
    borderColor: WOOD_THEME.ctaGoldBorder,
    paddingHorizontal: 12,
    alignItems: 'center',
    justifyContent: 'center',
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
    borderRadius: 16,
    borderWidth: 1.5,
    borderColor: WOOD_THEME.cardBorder,
    padding: 12,
    marginBottom: 10,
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
    borderWidth: 1,
    borderColor: WOOD_THEME.badgeGoldBorder,
    paddingHorizontal: 8,
    paddingVertical: 3,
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
    color: WOOD_THEME.inkHeading,
    fontSize: 11.5,
    fontWeight: '700',
    fontVariant: ['tabular-nums'],
  },
  emptyCard: {
    backgroundColor: WOOD_THEME.cardBg,
    borderRadius: 16,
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
    borderRadius: 22,
    borderWidth: 1.5,
    borderColor: WOOD_THEME.cardBorder,
    padding: 12,
    marginBottom: 10,
    alignItems: 'center',
  },
  skeletonThumb: {
    width: 84,
    height: 84,
    borderRadius: 10,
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
    backgroundColor: WOOD_THEME.sheetDeepBg,
  },
  skeletonLineShort: {
    height: 12,
    width: '55%',
    borderRadius: 6,
    backgroundColor: WOOD_THEME.sheetDeepBg,
  },
  skeletonPill: {
    height: 28,
    width: 96,
    borderRadius: 8,
    backgroundColor: WOOD_THEME.sheetDeepBg,
  },
  sheetScroll: {
    gap: 12,
    paddingBottom: 24,
  },
  sheetHeroRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
  },
  sheetArtFrame: {
    width: 72,
    height: 72,
    borderRadius: 14,
    overflow: 'hidden',
    backgroundColor: WOOD_THEME.cardMutedBg,
    borderWidth: 1.5,
    borderColor: WOOD_THEME.cardBorder,
  },
  sheetArtImage: {
    width: 72,
    height: 72,
  },
  sheetHeroInfo: {
    flex: 1,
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
    borderRadius: 14,
    borderWidth: 1.5,
    borderColor: WOOD_THEME.cardBorder,
    padding: 12,
    gap: 6,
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
  splitDivider: {
    height: 1,
    backgroundColor: WOOD_THEME.cardBorder,
    marginVertical: 2,
  },
  splitTotalLabel: {
    color: WOOD_THEME.inkHeading,
    fontSize: 13,
    fontWeight: '900',
  },
  splitTotalValue: {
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
    borderWidth: 1.5,
    borderColor: WOOD_THEME.tabActiveBorder,
    padding: 12,
  },
  progressText: {
    flex: 1,
    color: WOOD_THEME.inkHeading,
    fontSize: 12.5,
    fontWeight: '800',
  },
  confirmedBox: {
    backgroundColor: WOOD_THEME.cardBg,
    borderRadius: 14,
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
    gap: 10,
  },
  cancelBtn: {
    flex: 1,
    minHeight: 48,
    borderRadius: 12,
    backgroundColor: WOOD_THEME.ctaWoodSoftBg,
    borderWidth: 1.5,
    borderColor: WOOD_THEME.cardBorder,
    alignItems: 'center',
    justifyContent: 'center',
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
  txInlineLink: {
    color: WOOD_THEME.ctaWoodBg,
    fontSize: 11.5,
    fontWeight: '800',
  },
});
