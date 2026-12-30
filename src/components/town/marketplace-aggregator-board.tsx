import { useEffect, useState } from 'react';
import {
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  View,
} from 'react-native';

import { AtlasIconSprite } from '@/components/town/atlas-sprite';
import { WOOD_THEME } from '@/components/town/wood-theme';
import type { GameIconKey } from '@/game/icon-atlas';
import type { WinterPolicy } from '@/game/town-governance';
import type { Season } from '@/game/types';
import {
  buildOfflineAggregatedFallbackListings,
  buyMarketplaceAggregatorItemRpc,
  type ClientAggregatedShopItem,
  fetchMarketplaceAggregatorRpc,
  type MarketplaceAggregatorCategory,
} from '@/lib/sync/marketplace-aggregator-sync';
import type { TownMunicipalFinancePayload } from '@/lib/anvil-live-sync';

export interface MarketplaceAggregatorBoardProps {
  readonly playerCoins: number;
  readonly isPlayerMayor?: boolean;
  readonly liveConnected: boolean;
  readonly season: Season;
  readonly winterPolicy: WinterPolicy;
  readonly treasuryFc: number;
  readonly onPurchaseCompleted: (input: {
    readonly iconKey: GameIconKey;
    readonly displayName: string;
    readonly qty: number;
    readonly totalCostFc: number;
    readonly nextLiquidCoinsFc?: number;
    readonly nextTreasuryFc?: number;
    readonly paidFromTreasury?: boolean;
    readonly municipalFinance?: TownMunicipalFinancePayload | null;
  }) => void;
}

const CATEGORY_TABS: readonly {
  readonly key: MarketplaceAggregatorCategory;
  readonly label: string;
}[] = [
  { key: 'ALL', label: 'All' },
  { key: 'LIVESTOCK_FEED', label: 'Livestock & Feed' },
  { key: 'TIMBER_ORE', label: 'Timber & Ore' },
  { key: 'FOOD', label: 'Food' },
  { key: 'CROPS_FISH', label: 'Crops & Fish' },
  { key: 'SEEDS', label: 'Seeds' },
  { key: 'TOOLS_CRAFT', label: 'Tools' },
];

export function MarketplaceAggregatorBoard({
  playerCoins,
  isPlayerMayor = false,
  liveConnected,
  season,
  winterPolicy,
  treasuryFc,
  onPurchaseCompleted,
}: MarketplaceAggregatorBoardProps) {
  const [selectedCategory, setSelectedCategory] =
    useState<MarketplaceAggregatorCategory>('ALL');

  const [listings, setListings] = useState<readonly ClientAggregatedShopItem[]>(
    () => buildOfflineAggregatedFallbackListings(season, winterPolicy, treasuryFc)
  );

  const [marketFeePct, setMarketFeePct] = useState<number>(5);
  const [foodTaxPct, setFoodTaxPct] = useState<number>(5);
  const [hasLoadedLive, setHasLoadedLive] = useState<boolean>(false);
  const [buyingId, setBuyingId] = useState<string | null>(null);
  const [statusError, setStatusError] = useState<string | null>(null);

  useEffect(() => {
    let cancelled = false;

    if (!liveConnected) {
      return () => {
        cancelled = true;
      };
    }

    void fetchMarketplaceAggregatorRpc().then((res) => {
      if (cancelled) {
        return;
      }

      setHasLoadedLive(true);

      if (res.ok && res.listings.length > 0) {
        setListings(res.listings);
        setMarketFeePct(res.marketFeePct);
        setFoodTaxPct(res.foodTaxPct);
        setStatusError(null);
      } else if (res.error !== undefined) {
        setStatusError(res.error);
      }
    });

    return () => {
      cancelled = true;
    };
  }, [liveConnected]);

  const loading = liveConnected && !hasLoadedLive;
  const visibleRows: ClientAggregatedShopItem[] = [];

  for (let i = 0; i < listings.length; i += 1) {
    const row = listings[i];

    if (selectedCategory === 'ALL' || row.category === selectedCategory) {
      visibleRows.push(row);
    }
  }

  const handleBuy = async (item: ClientAggregatedShopItem): Promise<void> => {
    if (!liveConnected || buyingId !== null) {
      return;
    }

    if (playerCoins < item.unitPriceFc) {
      setStatusError(`Need ${item.unitPriceFc} FC to buy ${item.displayName}.`);

      return;
    }

    setBuyingId(item.backendItemId);
    setStatusError(null);

    const res = await buyMarketplaceAggregatorItemRpc(item.backendItemId, 1);

    setBuyingId(null);

    if (!res.ok) {
      setStatusError(res.error ?? 'Could not complete purchase.');

      return;
    }

    if (res.listings.length > 0) {
      setListings(res.listings);
    }

    setMarketFeePct(res.marketFeePct);
    setFoodTaxPct(res.foodTaxPct);
    onPurchaseCompleted({
      iconKey: item.iconKey,
      displayName: item.displayName,
      qty: 1,
      totalCostFc: res.totalCostFc ?? item.unitPriceFc,
      nextLiquidCoinsFc: res.liquidCoinsFc,
      nextTreasuryFc: res.treasuryFc,
      paidFromTreasury: res.paidFromTreasury,
      municipalFinance: res.municipalFinance,
    });
  };

  return (
    <View style={styles.container}>
      <View style={styles.headerRow}>
        <View style={styles.headerTitleCol}>
          <Text style={styles.sectionLabel}>
            TOWN MARKETPLACE · {marketFeePct}% FEE · {foodTaxPct}% FOOD TAX
          </Text>
          <Text style={styles.headerHint} numberOfLines={1}>
            Best price &amp; stock across all town shops
          </Text>
        </View>

        <View style={styles.walletBadge}>
          <Text style={styles.walletBadgeText}>
            {isPlayerMayor
              ? `Treasury: ${playerCoins} FC`
              : `Pouch: ${playerCoins} FC`}
          </Text>
        </View>
      </View>

      <ScrollView
        horizontal
        showsHorizontalScrollIndicator={false}
        contentContainerStyle={styles.filterRow}
        style={styles.filterViewport}
      >
        {CATEGORY_TABS.map((tab) => {
          const isActive = selectedCategory === tab.key;

          return (
            <Pressable
              key={tab.key}
              accessibilityRole="tab"
              accessibilityState={{ selected: isActive }}
              onPress={() => {
                setSelectedCategory(tab.key);
              }}
              style={({ pressed }) => [
                styles.filterPill,
                isActive && styles.filterPillActive,
                pressed && styles.pressedScale,
              ]}
            >
              <Text
                style={[
                  styles.filterPillText,
                  isActive && styles.filterPillTextActive,
                ]}
              >
                {tab.label}
              </Text>
            </Pressable>
          );
        })}
      </ScrollView>

      {statusError !== null && (
        <View style={styles.errorBanner}>
          <Text style={styles.errorText}>{statusError}</Text>
        </View>
      )}

      {visibleRows.length === 0 ? (
        <View style={styles.emptyCard}>
          <Text style={styles.emptyTitle}>
            {loading ? 'Loading Town Shops…' : 'No Goods In This Category'}
          </Text>
          <Text style={styles.emptySub}>
            {loading
              ? 'Syncing live shelves across town workshops and ranches.'
              : 'Town shops will restock this category as citizens produce more goods.'}
          </Text>
        </View>
      ) : (
        <ScrollView
          style={styles.listScroll}
          contentContainerStyle={styles.listContent}
          nestedScrollEnabled
          keyboardShouldPersistTaps="handled"
          showsVerticalScrollIndicator
        >
          {visibleRows.map((item) => {
            const isSoldOut = item.availableQty <= 0;
            const isBusy = buyingId === item.backendItemId;

            const isInteractive =
              liveConnected &&
              !isSoldOut &&
              !isBusy &&
              buyingId === null;

            const canBuy =
              isInteractive && playerCoins >= item.unitPriceFc;

            const stockLabel =
              item.dailyCap !== null
                ? `×${item.availableQty}/${item.dailyCap} today`
                : `×${item.availableQty} in stock`;

            return (
              <View key={item.backendItemId} style={styles.rowCard}>
                <View style={styles.rowLeft}>
                  <View style={styles.iconFrame}>
                    <AtlasIconSprite iconKey={item.iconKey} size={28} />
                  </View>

                  <View style={styles.textCol}>
                    <Text style={styles.itemName} numberOfLines={1}>
                      {item.displayName}
                    </Text>
                    <Text style={styles.itemSub} numberOfLines={1}>
                      {item.unitPriceFc} FC · {stockLabel}
                      {item.foodTaxPerUnitFc > 0
                        ? ` · incl. ${item.foodTaxPerUnitFc} FC food tax`
                        : ''}
                      {item.isCaravanImport ? ' · +15% Import' : ''}
                    </Text>
                  </View>
                </View>

                <Pressable
                  accessibilityRole="button"
                  accessibilityLabel={`Buy ${item.displayName} for ${item.unitPriceFc} Frost Coins`}
                  accessibilityState={{ disabled: !canBuy }}
                  disabled={!isInteractive}
                  onPress={() => {
                    void handleBuy(item);
                  }}
                  style={({ pressed }) => [
                    styles.buyBtn,
                    !canBuy && styles.buyBtnDisabled,
                    pressed && isInteractive && styles.pressedScale,
                  ]}
                >
                  <Text style={styles.buyBtnText}>
                    {isSoldOut ? 'Out' : isBusy ? '…' : 'Buy'}
                  </Text>
                </Pressable>
              </View>
            );
          })}
        </ScrollView>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    gap: 8,
  },
  headerRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 8,
  },
  headerTitleCol: {
    flex: 1,
    gap: 1,
  },
  sectionLabel: {
    color: WOOD_THEME.inkMuted,
    fontSize: 10.5,
    fontWeight: '900',
    letterSpacing: 0.6,
  },
  headerHint: {
    color: WOOD_THEME.inkSecondary,
    fontSize: 11,
    fontWeight: '700',
  },
  walletBadge: {
    backgroundColor: WOOD_THEME.badgeGoldBg,
    borderWidth: 1,
    borderColor: WOOD_THEME.badgeGoldBorder,
    borderRadius: 999,
    paddingHorizontal: 10,
    paddingVertical: 4,
  },
  walletBadgeText: {
    color: WOOD_THEME.badgeGoldText,
    fontSize: 11.5,
    fontWeight: '900',
    fontVariant: ['tabular-nums'],
  },
  filterViewport: {
    flexGrow: 0,
  },
  filterRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    paddingVertical: 2,
  },
  filterPill: {
    minHeight: 44,
    paddingHorizontal: 13,
    paddingVertical: 8,
    borderRadius: 999,
    backgroundColor: WOOD_THEME.tabInactiveBg,
    borderWidth: 1.5,
    borderColor: 'transparent',
    alignItems: 'center',
    justifyContent: 'center',
  },
  filterPillActive: {
    backgroundColor: WOOD_THEME.tabActiveBg,
    borderColor: WOOD_THEME.tabActiveBorder,
  },
  filterPillText: {
    color: WOOD_THEME.inkSecondary,
    fontSize: 11.5,
    fontWeight: '800',
  },
  filterPillTextActive: {
    color: WOOD_THEME.inkHeading,
    fontWeight: '900',
  },
  errorBanner: {
    backgroundColor: WOOD_THEME.ctaDangerSoftBg,
    borderWidth: 1,
    borderColor: WOOD_THEME.cardBorder,
    borderRadius: 12,
    paddingHorizontal: 10,
    paddingVertical: 7,
  },
  errorText: {
    color: WOOD_THEME.ctaDangerText,
    fontSize: 11.5,
    fontWeight: '700',
  },
  emptyCard: {
    backgroundColor: WOOD_THEME.cardBg,
    borderWidth: 1.5,
    borderColor: WOOD_THEME.cardBorder,
    borderRadius: 14,
    padding: 16,
    alignItems: 'center',
    gap: 4,
  },
  emptyTitle: {
    color: WOOD_THEME.inkHeading,
    fontSize: 13.5,
    fontWeight: '900',
  },
  emptySub: {
    color: WOOD_THEME.inkMuted,
    fontSize: 11.5,
    fontWeight: '700',
    textAlign: 'center',
  },
  listScroll: {
    maxHeight: 360,
  },
  listContent: {
    gap: 8,
    paddingBottom: 6,
  },
  // Concentric radius: outer sheet 24px -> rowCard 14px -> inner iconFrame/buyBtn 10px
  rowCard: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    backgroundColor: WOOD_THEME.cardBg,
    borderWidth: 1.5,
    borderColor: WOOD_THEME.cardBorder,
    borderRadius: 14,
    borderCurve: 'continuous',
    paddingHorizontal: 10,
    paddingVertical: 8,
    gap: 10,
  },
  rowLeft: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
  },
  iconFrame: {
    width: 38,
    height: 38,
    borderRadius: 10,
    borderCurve: 'continuous',
    backgroundColor: WOOD_THEME.cardMutedBg,
    borderWidth: 1,
    borderColor: 'rgba(0, 0, 0, 0.1)',
    alignItems: 'center',
    justifyContent: 'center',
  },
  textCol: {
    flex: 1,
    gap: 2,
  },
  itemName: {
    color: WOOD_THEME.inkHeading,
    fontSize: 13.5,
    fontWeight: '900',
  },
  itemSub: {
    color: WOOD_THEME.inkMuted,
    fontSize: 11.5,
    fontWeight: '700',
    fontVariant: ['tabular-nums'],
  },
  buyBtn: {
    minWidth: 64,
    minHeight: 44,
    paddingHorizontal: 14,
    borderRadius: 10,
    borderCurve: 'continuous',
    backgroundColor: WOOD_THEME.ctaGoldBg,
    alignItems: 'center',
    justifyContent: 'center',
  },
  buyBtnDisabled: {
    backgroundColor: WOOD_THEME.tabInactiveBg,
    opacity: 0.65,
  },
  buyBtnText: {
    color: WOOD_THEME.inkPrimary,
    fontSize: 12.5,
    fontWeight: '900',
  },
  pressedScale: {
    transform: [{ scale: 0.96 }],
  },
});
