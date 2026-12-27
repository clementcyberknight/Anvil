import { FlashList } from '@shopify/flash-list';
import { useEffect, useState } from 'react';
import {
  Modal,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
} from 'react-native';

import { AtlasIconSprite } from '@/components/town/atlas-sprite';
import { WOOD_THEME } from '@/components/town/wood-theme';
import {
  ECONOMY_ITEMS,
  type EconomyItemCategory,
  type EconomyItemSpec,
  getEconomyItem,
  getLiveItemBuyPrice,
  getLiveItemSellPrice,
  getPouchQty,
  type PouchEntry,
} from '@/game/economy-engine';
import type { GameIconKey } from '@/game/icon-atlas';
import {
  backendItemToClientIcon,
  cancelInterTownOrder,
  clientIconToBackendItem,
  fetchInterTownOrders,
  fulfillInterTownOrder,
  type InterTownMarketOrder,
  loadStoredAccountMeta,
  type MarketOrderScope,
  type MarketOrderSide,
  postInterTownOrder,
} from '@/lib/anvil-live-sync';
import {
  formatMarketOrderRemainingTtl,
  subscribeMarketTicker,
} from '@/lib/sync/market-ticker-bus';
import { sanitizePlayerUsername } from '@/lib/sync/player-username';

export interface MarketOrderBoardProps {
  readonly scope: MarketOrderScope;
  readonly activeTownId: string;
  readonly liveConnected: boolean;
  readonly playerCoins: number;
  readonly pouchEntries: readonly PouchEntry[];
  readonly onItemEscrowed?: (itemId: GameIconKey, qty: number) => void;
  readonly onCoinsEscrowed?: (totalCoinsFc: number) => void;
  readonly onOrderCancelledRefund?: (
    itemId: GameIconKey,
    qty: number,
    refundedCoinsFc: number
  ) => void;
  readonly onOrderFulfilled?: (input: {
    readonly side: MarketOrderSide;
    readonly itemId: GameIconKey;
    readonly qty: number;
    readonly coinsDeltaFc: number;
  }) => void;
  readonly onOpenInterTownSwitch?: () => void;
}

type BoardViewTab = 'BROWSE' | 'POST';

type BrowseFilter = 'ALL' | 'SELL' | 'BUY_REQUEST' | 'MINE';

type ResourceCategoryFilter = 'all' | 'owned' | EconomyItemCategory;

interface CategoryPillOption {
  readonly key: ResourceCategoryFilter;
  readonly label: string;
}

const RESOURCE_CATEGORY_PILLS: readonly CategoryPillOption[] = [
  { key: 'all', label: 'All' },
  { key: 'owned', label: 'In Pouch' },
  { key: 'food', label: 'Food' },
  { key: 'raw', label: 'Raw' },
  { key: 'ore', label: 'Ore' },
  { key: 'intermediate', label: 'Craft' },
  { key: 'seed', label: 'Seeds' },
  { key: 'gear', label: 'Gear' },
  { key: 'luxury', label: 'Luxury' },
];

const TRADEABLE_SPECS: readonly EconomyItemSpec[] = (() => {
  const result: EconomyItemSpec[] = [];

  for (let i = 0; i < ECONOMY_ITEMS.length; i += 1) {
    const spec = ECONOMY_ITEMS[i];

    if (clientIconToBackendItem(spec.id) !== null) {
      result.push(spec);
    }
  }

  return result;
})();

function filterOrdersForScope(
  rawOrders: readonly InterTownMarketOrder[],
  scope: MarketOrderScope
): InterTownMarketOrder[] {
  const out: InterTownMarketOrder[] = [];

  for (let i = 0; i < rawOrders.length; i += 1) {
    const ord = rawOrders[i];

    if (scope === 'INTER_TOWN' && ord.sellerAccountId.startsWith('npc:')) {
      continue;
    }

    out.push(ord);
  }

  return out;
}

function parsePositiveIntInput(raw: string, max: number): number | null {
  const digits = raw.replace(/[^0-9]/g, '');

  if (digits.length === 0) {
    return null;
  }

  const parsed = Number.parseInt(digits, 10);

  if (!Number.isFinite(parsed) || parsed < 1) {
    return null;
  }

  return Math.min(max, parsed);
}

export function MarketOrderBoard({
  scope,
  activeTownId,
  liveConnected,
  playerCoins,
  pouchEntries,
  onItemEscrowed,
  onCoinsEscrowed,
  onOrderCancelledRefund,
  onOrderFulfilled,
  onOpenInterTownSwitch,
}: MarketOrderBoardProps) {
  const accountMeta = loadStoredAccountMeta();
  const isIntraTown = scope === 'INTRA_TOWN';

  const [boardTab, setBoardTab] = useState<BoardViewTab>('BROWSE');
  const [browseFilter, setBrowseFilter] = useState<BrowseFilter>('ALL');
  const [composeSide, setComposeSide] = useState<MarketOrderSide>('SELL');

  const [selectedItemId, setSelectedItemId] = useState<GameIconKey>(() => {
    const firstCarried = pouchEntries.find(
      (e) => e.qty > 0 && clientIconToBackendItem(e.itemId) !== null
    );

    return firstCarried?.itemId ?? 'firewood';
  });

  const [pickerOpen, setPickerOpen] = useState<boolean>(false);
  const [searchQuery, setSearchQuery] = useState<string>('');

  const [categoryFilter, setCategoryFilter] =
    useState<ResourceCategoryFilter>('all');

  const [qty, setQty] = useState<number>(1);
  const [qtyDraft, setQtyDraft] = useState<string>('1');

  const [unitPriceFc, setUnitPriceFc] = useState<number>(() =>
    Math.max(1, getLiveItemSellPrice('firewood'))
  );

  const [priceDraft, setPriceDraft] = useState<string>(() =>
    String(Math.max(1, getLiveItemSellPrice('firewood')))
  );

  const [orders, setOrders] = useState<InterTownMarketOrder[]>([]);
  const [isLoading, setIsLoading] = useState<boolean>(() => liveConnected);
  const [isMutating, setIsMutating] = useState<boolean>(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [nowRenderMs, setNowRenderMs] = useState<number>(() => Date.now());

  const loadOrders = async (): Promise<void> => {
    if (!liveConnected) {
      return;
    }

    setIsLoading(true);
    setErrorMsg(null);

    try {
      const next = await fetchInterTownOrders({
        scope,
        townId: activeTownId,
      });

      setOrders(filterOrdersForScope(next, scope));
      setNowRenderMs(Date.now());
    } catch (err) {
      setErrorMsg(
        err instanceof Error ? err.message : 'Unable to load market orders'
      );
    } finally {
      setIsLoading(false);
    }
  };

  useEffect(() => {
    if (!liveConnected) {
      return;
    }

    let cancelled = false;

    void fetchInterTownOrders({ scope, townId: activeTownId })
      .then((next) => {
        if (!cancelled) {
          setOrders(filterOrdersForScope(next, scope));
          setErrorMsg(null);
          setNowRenderMs(Date.now());
        }
      })
      .catch((err) => {
        if (!cancelled) {
          setErrorMsg(
            err instanceof Error ? err.message : 'Unable to load market orders'
          );
        }
      })
      .finally(() => {
        if (!cancelled) {
          setIsLoading(false);
        }
      });

    const unsubscribeTicker = subscribeMarketTicker(() => {
      void fetchInterTownOrders({ scope, townId: activeTownId })
        .then((next) => {
          if (!cancelled) {
            setOrders(filterOrdersForScope(next, scope));
            setNowRenderMs(Date.now());
          }
        })
        .catch(() => {
          // Keep existing stale orders visible on background ticker refresh failure
        });
    });

    return () => {
      cancelled = true;
      unsubscribeTicker();
    };
  }, [activeTownId, liveConnected, scope]);

  const activeSpec = getEconomyItem(selectedItemId);
  const heldQty = getPouchQty(pouchEntries, selectedItemId);

  const marketRefFc = Math.max(
    1,
    composeSide === 'SELL'
      ? getLiveItemSellPrice(selectedItemId)
      : getLiveItemBuyPrice(selectedItemId)
  );

  const maxOrderQty =
    composeSide === 'SELL' ? Math.max(1, Math.min(50, heldQty)) : 50;

  const effectiveQty = Math.max(1, Math.min(maxOrderQty, qty));
  const cleanUnitPrice = Math.max(1, Math.min(50_000, Math.round(unitPriceFc)));
  const totalOrderFc = effectiveQty * cleanUnitPrice;
  const backendSelectedId = clientIconToBackendItem(selectedItemId);

  const canSubmitOrder =
    liveConnected &&
    !isMutating &&
    backendSelectedId !== null &&
    (composeSide === 'SELL'
      ? heldQty >= effectiveQty
      : playerCoins >= totalOrderFc);

  const applyQty = (nextQty: number): void => {
    const clamped = Math.max(1, Math.min(maxOrderQty, nextQty));

    setQty(clamped);
    setQtyDraft(String(clamped));
  };

  const applyUnitPrice = (nextPrice: number): void => {
    const clamped = Math.max(1, Math.min(50_000, Math.round(nextPrice)));

    setUnitPriceFc(clamped);
    setPriceDraft(String(clamped));
  };

  const handleSelectItem = (
    nextKey: GameIconKey,
    sideNow: MarketOrderSide
  ): void => {
    setSelectedItemId(nextKey);

    const suggested = Math.max(
      1,
      sideNow === 'SELL'
        ? getLiveItemSellPrice(nextKey)
        : getLiveItemBuyPrice(nextKey)
    );

    setUnitPriceFc(suggested);
    setPriceDraft(String(suggested));
    setQty(1);
    setQtyDraft('1');
    setPickerOpen(false);
  };

  const handleSwitchSide = (nextSide: MarketOrderSide): void => {
    setComposeSide(nextSide);

    const suggested = Math.max(
      1,
      nextSide === 'SELL'
        ? getLiveItemSellPrice(selectedItemId)
        : getLiveItemBuyPrice(selectedItemId)
    );

    setUnitPriceFc(suggested);
    setPriceDraft(String(suggested));
    setQty(1);
    setQtyDraft('1');
  };

  const handlePostOrder = (): void => {
    if (!canSubmitOrder || backendSelectedId === null) {
      return;
    }

    setIsMutating(true);
    setErrorMsg(null);

    void postInterTownOrder(backendSelectedId, effectiveQty, cleanUnitPrice, {
      scope,
      side: composeSide,
      townId: activeTownId,
    })
      .then((created) => {
        if (composeSide === 'SELL') {
          onItemEscrowed?.(selectedItemId, effectiveQty);
        } else {
          onCoinsEscrowed?.(totalOrderFc);
        }

        setOrders((prev) => [created, ...prev]);
        setNowRenderMs(Date.now());
        setBoardTab('BROWSE');
        setBrowseFilter('ALL');
      })
      .catch((err) => {
        setErrorMsg(
          err instanceof Error ? err.message : 'Could not post order'
        );
      })
      .finally(() => {
        setIsMutating(false);
      });
  };

  const filteredOrders: InterTownMarketOrder[] = [];

  for (let i = 0; i < orders.length; i += 1) {
    const ord = orders[i];
    const ordSide: MarketOrderSide = ord.side ?? 'SELL';
    const isOwn = ord.sellerAccountId === accountMeta.accountId;

    if (browseFilter === 'SELL' && ordSide !== 'SELL') {
      continue;
    }

    if (browseFilter === 'BUY_REQUEST' && ordSide !== 'BUY_REQUEST') {
      continue;
    }

    if (browseFilter === 'MINE' && !isOwn) {
      continue;
    }

    filteredOrders.push(ord);
  }

  const normalizedSearch = searchQuery.trim().toLowerCase();
  const ownedResources: EconomyItemSpec[] = [];
  const otherResources: EconomyItemSpec[] = [];

  for (let i = 0; i < TRADEABLE_SPECS.length; i += 1) {
    const spec = TRADEABLE_SPECS[i];
    const owned = getPouchQty(pouchEntries, spec.id);

    if (categoryFilter === 'owned' && owned <= 0) {
      continue;
    }

    if (
      categoryFilter !== 'all' &&
      categoryFilter !== 'owned' &&
      spec.category !== categoryFilter
    ) {
      continue;
    }

    if (
      normalizedSearch.length > 0 &&
      !spec.name.toLowerCase().includes(normalizedSearch)
    ) {
      continue;
    }

    if (owned > 0) {
      ownedResources.push(spec);
    } else {
      otherResources.push(spec);
    }
  }

  const filteredResources: EconomyItemSpec[] = [
    ...ownedResources,
    ...otherResources,
  ];

  return (
    <View style={styles.root}>
      <View style={styles.card}>
        <View style={styles.headerRow}>
          <View style={styles.headerTitleCol}>
            <Text style={styles.headerTitle} numberOfLines={1}>
              {isIntraTown ? 'TOWN MARKETPLACE' : 'INTER-TOWN TRADE'}
            </Text>
            <Text style={styles.headerSubtitle} numberOfLines={1}>
              {isIntraTown
                ? 'Local town exchange · 1d TTL'
                : 'Player-to-player across valleys · 1d TTL'}
            </Text>
          </View>

          <View style={styles.headerRight}>
            <View style={styles.walletPill}>
              <Text style={styles.walletPillText} numberOfLines={1}>
                {playerCoins} FC
              </Text>
            </View>

            <Pressable
              accessibilityRole="button"
              disabled={!liveConnected || isLoading}
              onPress={() => {
                void loadOrders();
              }}
              style={[
                styles.refreshBtn,
                (!liveConnected || isLoading) && styles.btnMutedDisabled,
              ]}
            >
              <Text style={styles.refreshBtnText} numberOfLines={1}>
                {isLoading ? 'Sync…' : 'Sync'}
              </Text>
            </Pressable>
          </View>
        </View>

        <View style={styles.segmentRow}>
          <Pressable
            accessibilityRole="tab"
            accessibilityState={{ selected: boardTab === 'BROWSE' }}
            onPress={() => {
              setBoardTab('BROWSE');
            }}
            style={[
              styles.segmentPill,
              boardTab === 'BROWSE' && styles.segmentPillActive,
            ]}
          >
            <Text
              style={[
                styles.segmentText,
                boardTab === 'BROWSE' && styles.segmentTextActive,
              ]}
              numberOfLines={1}
            >
              Open Orders ({orders.length})
            </Text>
          </Pressable>

          <Pressable
            accessibilityRole="tab"
            accessibilityState={{ selected: boardTab === 'POST' }}
            onPress={() => {
              setBoardTab('POST');
            }}
            style={[
              styles.segmentPill,
              boardTab === 'POST' && styles.segmentPillActive,
            ]}
          >
            <Text
              style={[
                styles.segmentText,
                boardTab === 'POST' && styles.segmentTextActive,
              ]}
              numberOfLines={1}
            >
              + Post Order
            </Text>
          </Pressable>
        </View>

        {errorMsg !== null && (
          <View style={styles.errorBanner}>
            <Text style={styles.errorText} numberOfLines={2}>
              {errorMsg}
            </Text>
          </View>
        )}

        {boardTab === 'BROWSE' ? (
          <View style={styles.sectionBody}>
            <ScrollView
              horizontal
              showsHorizontalScrollIndicator={false}
              contentContainerStyle={styles.filterChipRow}
            >
              {(
                [
                  { key: 'ALL', label: 'All' },
                  { key: 'SELL', label: 'Listings' },
                  { key: 'BUY_REQUEST', label: 'Requests' },
                  { key: 'MINE', label: 'Mine' },
                ] as const
              ).map((chip) => {
                const active = browseFilter === chip.key;

                return (
                  <Pressable
                    key={chip.key}
                    accessibilityRole="button"
                    onPress={() => {
                      setBrowseFilter(chip.key);
                    }}
                    style={[
                      styles.filterChip,
                      active && styles.filterChipActive,
                    ]}
                  >
                    <Text
                      style={[
                        styles.filterChipText,
                        active && styles.filterChipTextActive,
                      ]}
                      numberOfLines={1}
                    >
                      {chip.label}
                    </Text>
                  </Pressable>
                );
              })}
            </ScrollView>

            {!liveConnected ? (
              <View style={styles.emptyBox}>
                <Text style={styles.emptyTitle}>Offline</Text>
                <Text style={styles.emptyText}>
                  Connect to the live server to browse and fulfill orders.
                </Text>
              </View>
            ) : isLoading && orders.length === 0 ? (
              <View style={styles.emptyBox}>
                <Text style={styles.emptyText}>Loading live order book…</Text>
              </View>
            ) : filteredOrders.length === 0 ? (
              <View style={styles.emptyBox}>
                <Text style={styles.emptyTitle}>
                  {orders.length === 0
                    ? isIntraTown
                      ? 'No open town orders yet'
                      : 'No open player orders yet'
                    : 'No matching orders'}
                </Text>
                <Text style={styles.emptyText}>
                  {orders.length === 0
                    ? 'List any resource from your pouch or post a request at your chosen fixed price.'
                    : 'Try switching the filter above or post a new order.'}
                </Text>
                <Pressable
                  accessibilityRole="button"
                  onPress={() => {
                    setBoardTab('POST');
                  }}
                  style={styles.emptyActionBtn}
                >
                  <Text style={styles.emptyActionBtnText} numberOfLines={1}>
                    Post an Order
                  </Text>
                </Pressable>
              </View>
            ) : (
              <View style={styles.listContainer}>
                <FlashList
                  data={filteredOrders}
                  keyExtractor={(ord) => ord.orderId}
                  nestedScrollEnabled
                  showsVerticalScrollIndicator={false}
                  renderItem={({ item: ord }) => {
                    const isOwn = ord.sellerAccountId === accountMeta.accountId;
                    const ordSide: MarketOrderSide = ord.side ?? 'SELL';
                    const isBuyReq = ordSide === 'BUY_REQUEST';

                    const clientIcon =
                      backendItemToClientIcon(ord.itemId) ?? 'firewood';

                    const pouchHasQty = getPouchQty(pouchEntries, clientIcon);

                    const canFulfill =
                      !isOwn &&
                      !isMutating &&
                      (isBuyReq
                        ? pouchHasQty >= ord.qty
                        : playerCoins >= ord.totalPriceFc);

                    const ttlText = formatMarketOrderRemainingTtl(
                      ord,
                      nowRenderMs
                    );

                    return (
                      <View style={styles.orderRow}>
                        <View style={styles.iconBox}>
                          <AtlasIconSprite iconKey={clientIcon} size={26} />
                        </View>

                        <View style={styles.orderTextCol}>
                          <Text style={styles.orderTitle} numberOfLines={1}>
                            {ord.itemName} ×{ord.qty}
                          </Text>

                          <View style={styles.orderMetaRow}>
                            <View
                              style={[
                                styles.sideBadge,
                                isBuyReq
                                  ? styles.sideBadgeRequest
                                  : styles.sideBadgeSell,
                              ]}
                            >
                              <Text
                                style={[
                                  styles.sideBadgeText,
                                  isBuyReq
                                    ? styles.sideBadgeTextRequest
                                    : styles.sideBadgeTextSell,
                                ]}
                                numberOfLines={1}
                              >
                                {isBuyReq ? 'REQ' : 'LIST'}
                              </Text>
                            </View>

                            <Text style={styles.orderMetaText} numberOfLines={1}>
                              {ord.unitPriceFc} FC/ea · {ttlText}
                            </Text>
                          </View>

                          <Text style={styles.orderSeller} numberOfLines={1}>
                            {isOwn
                              ? 'You'
                              : ord.sellerAccountId.startsWith('npc:')
                                ? ord.sellerDisplayName
                                : sanitizePlayerUsername(
                                    ord.sellerDisplayName,
                                    'Valley Trader'
                                  )}
                          </Text>
                        </View>

                        {isOwn ? (
                          <Pressable
                            accessibilityRole="button"
                            disabled={isMutating}
                            onPress={() => {
                              setIsMutating(true);
                              setErrorMsg(null);
                              void cancelInterTownOrder(ord.orderId)
                                .then((res) => {
                                  onOrderCancelledRefund?.(
                                    clientIcon,
                                    isBuyReq ? 0 : ord.qty,
                                    isBuyReq
                                      ? Math.max(
                                          ord.totalPriceFc,
                                          res.refundedCoinsFc
                                        )
                                      : 0
                                  );
                                  setOrders((prev) =>
                                    prev.filter((x) => x.orderId !== ord.orderId)
                                  );
                                })
                                .catch((err) => {
                                  setErrorMsg(
                                    err instanceof Error
                                      ? err.message
                                      : 'Cancel failed'
                                  );
                                })
                                .finally(() => {
                                  setIsMutating(false);
                                });
                            }}
                            style={styles.cancelBtn}
                          >
                            <Text
                              style={styles.cancelBtnText}
                              numberOfLines={1}
                            >
                              Cancel
                            </Text>
                          </Pressable>
                        ) : (
                          <Pressable
                            accessibilityRole="button"
                            disabled={!canFulfill}
                            onPress={() => {
                              setIsMutating(true);
                              setErrorMsg(null);
                              void fulfillInterTownOrder(ord.orderId)
                                .then((res) => {
                                  const earnedFc =
                                    res.sellerNetFc ?? res.order.totalPriceFc;

                                  onOrderFulfilled?.({
                                    side: ordSide,
                                    itemId: clientIcon,
                                    qty: res.order.qty,
                                    coinsDeltaFc: isBuyReq
                                      ? earnedFc
                                      : -res.order.totalPriceFc,
                                  });
                                  setOrders((prev) =>
                                    prev.filter((x) => x.orderId !== ord.orderId)
                                  );
                                })
                                .catch((err) => {
                                  setErrorMsg(
                                    err instanceof Error
                                      ? err.message
                                      : 'Trade failed'
                                  );
                                })
                                .finally(() => {
                                  setIsMutating(false);
                                });
                            }}
                            style={[
                              canFulfill
                                ? isBuyReq
                                  ? styles.supplyBtn
                                  : styles.buyBtn
                                : styles.actionBtnDisabled,
                            ]}
                          >
                            <Text
                              style={[
                                styles.actionBtnText,
                                canFulfill && isBuyReq && styles.supplyBtnText,
                                !canFulfill && styles.actionBtnTextDisabled,
                              ]}
                              numberOfLines={1}
                            >
                              {isBuyReq
                                ? `Supply +${ord.totalPriceFc}`
                                : `Buy ${ord.totalPriceFc} FC`}
                            </Text>
                          </Pressable>
                        )}
                      </View>
                    );
                  }}
                />
              </View>
            )}
          </View>
        ) : (
          <View style={styles.sectionBody}>
            <View style={styles.sideToggleRow}>
              <Pressable
                accessibilityRole="tab"
                accessibilityState={{ selected: composeSide === 'SELL' }}
                onPress={() => {
                  handleSwitchSide('SELL');
                }}
                style={[
                  styles.sideToggleBtn,
                  composeSide === 'SELL' && styles.sideToggleBtnActive,
                ]}
              >
                <Text
                  style={[
                    styles.sideToggleText,
                    composeSide === 'SELL' && styles.sideToggleTextActive,
                  ]}
                  numberOfLines={1}
                >
                  List Resource
                </Text>
              </Pressable>

              <Pressable
                accessibilityRole="tab"
                accessibilityState={{ selected: composeSide === 'BUY_REQUEST' }}
                onPress={() => {
                  handleSwitchSide('BUY_REQUEST');
                }}
                style={[
                  styles.sideToggleBtn,
                  composeSide === 'BUY_REQUEST' && styles.sideToggleBtnActive,
                ]}
              >
                <Text
                  style={[
                    styles.sideToggleText,
                    composeSide === 'BUY_REQUEST' &&
                      styles.sideToggleTextActive,
                  ]}
                  numberOfLines={1}
                >
                  Request Resource
                </Text>
              </Pressable>
            </View>

            <Pressable
              accessibilityRole="button"
              onPress={() => {
                setPickerOpen(true);
              }}
              style={styles.selectedResourceCard}
            >
              <View style={styles.iconBox}>
                <AtlasIconSprite iconKey={selectedItemId} size={32} />
              </View>

              <View style={styles.selectedResourceTextCol}>
                <Text style={styles.selectedResourceName} numberOfLines={1}>
                  {activeSpec?.name ?? selectedItemId}
                </Text>
                <Text style={styles.selectedResourceMeta} numberOfLines={1}>
                  Pouch ×{heldQty} · ~{marketRefFc} FC
                </Text>
              </View>

              <View style={styles.changePill}>
                <Text style={styles.changePillText} numberOfLines={1}>
                  Select ▾
                </Text>
              </View>
            </Pressable>

            <Modal
              visible={pickerOpen}
              transparent
              animationType="slide"
              onRequestClose={() => {
                setPickerOpen(false);
              }}
            >
              <View style={styles.pickerModalBackdrop}>
                <Pressable
                  accessibilityRole="button"
                  accessibilityLabel="Close resource picker"
                  onPress={() => {
                    setPickerOpen(false);
                  }}
                  style={StyleSheet.absoluteFill}
                />

                <View style={styles.pickerSheetCard}>
                  <View style={styles.pickerSheetHandle} />

                  <View style={styles.pickerSheetHeader}>
                    <Text style={styles.pickerSheetTitle} numberOfLines={1}>
                      {composeSide === 'SELL'
                        ? 'Select Item to Sell'
                        : 'Select Item to Request'}
                    </Text>

                    <Pressable
                      accessibilityRole="button"
                      accessibilityLabel="Close picker"
                      onPress={() => {
                        setPickerOpen(false);
                      }}
                      style={styles.pickerSheetCloseBtn}
                    >
                      <Text style={styles.pickerSheetCloseText}>✕</Text>
                    </Pressable>
                  </View>

                  <View style={styles.searchRow}>
                    <TextInput
                      value={searchQuery}
                      onChangeText={setSearchQuery}
                      placeholder="Search items…"
                      placeholderTextColor={WOOD_THEME.inkMuted}
                      style={styles.searchInput}
                      returnKeyType="search"
                    />
                    {searchQuery.length > 0 && (
                      <Pressable
                        accessibilityRole="button"
                        onPress={() => {
                          setSearchQuery('');
                        }}
                        style={styles.clearSearchBtn}
                      >
                        <Text style={styles.clearSearchText}>Clear</Text>
                      </Pressable>
                    )}
                  </View>

                  <ScrollView
                    horizontal
                    showsHorizontalScrollIndicator={false}
                    contentContainerStyle={styles.filterChipRow}
                  >
                    {RESOURCE_CATEGORY_PILLS.map((cat) => {
                      const active = categoryFilter === cat.key;

                      return (
                        <Pressable
                          key={cat.key}
                          accessibilityRole="button"
                          onPress={() => {
                            setCategoryFilter(cat.key);
                          }}
                          style={[
                            styles.filterChip,
                            active && styles.filterChipActive,
                          ]}
                        >
                          <Text
                            style={[
                              styles.filterChipText,
                              active && styles.filterChipTextActive,
                            ]}
                            numberOfLines={1}
                          >
                            {cat.label}
                          </Text>
                        </Pressable>
                      );
                    })}
                  </ScrollView>

                  <View style={styles.pickerSheetListWrap}>
                    {filteredResources.length === 0 ? (
                      <Text style={styles.pickerEmptyText}>
                        No matching items
                      </Text>
                    ) : (
                      <FlashList
                        data={filteredResources}
                        keyExtractor={(spec) => spec.id}
                        showsVerticalScrollIndicator={false}
                        renderItem={({ item: spec }) => {
                          const isSelected = spec.id === selectedItemId;
                          const owned = getPouchQty(pouchEntries, spec.id);

                          const refFc =
                            composeSide === 'SELL'
                              ? getLiveItemSellPrice(spec.id)
                              : getLiveItemBuyPrice(spec.id);

                          return (
                            <Pressable
                              accessibilityRole="button"
                              onPress={() => {
                                handleSelectItem(spec.id, composeSide);
                              }}
                              style={[
                                styles.pickerRow,
                                isSelected && styles.pickerRowActive,
                              ]}
                            >
                              <AtlasIconSprite iconKey={spec.id} size={28} />

                              <View style={styles.pickerRowTextCol}>
                                <Text
                                  style={styles.pickerRowName}
                                  numberOfLines={1}
                                >
                                  {spec.name}
                                </Text>
                                <Text
                                  style={styles.pickerRowMeta}
                                  numberOfLines={1}
                                >
                                  ~{refFc} FC each
                                </Text>
                              </View>

                              <View
                                style={[
                                  styles.ownedBadge,
                                  owned > 0
                                    ? styles.ownedBadgeHas
                                    : styles.ownedBadgeZero,
                                ]}
                              >
                                <Text
                                  style={[
                                    styles.ownedBadgeText,
                                    owned === 0 && styles.ownedBadgeTextZero,
                                  ]}
                                  numberOfLines={1}
                                >
                                  ×{owned}
                                </Text>
                              </View>
                            </Pressable>
                          );
                        }}
                      />
                    )}
                  </View>
                </View>
              </View>
            </Modal>

            {composeSide === 'SELL' && heldQty === 0 && (
              <View style={styles.noticeRow}>
                <Text style={styles.noticeText}>0 in pouch</Text>
                <Pressable
                  accessibilityRole="button"
                  onPress={() => {
                    handleSwitchSide('BUY_REQUEST');
                  }}
                  style={styles.noticeBtn}
                >
                  <Text style={styles.noticeBtnText} numberOfLines={1}>
                    Switch to Request ➔
                  </Text>
                </Pressable>
              </View>
            )}

            <View style={styles.inputPairRow}>
              <View style={styles.inputColumn}>
                <Text style={styles.fieldLabel} numberOfLines={1}>
                  Quantity
                </Text>
                <View style={styles.stepperBox}>
                  <Pressable
                    accessibilityRole="button"
                    disabled={effectiveQty <= 1}
                    onPress={() => {
                      applyQty(effectiveQty - 1);
                    }}
                    style={[
                      styles.miniStepBtn,
                      effectiveQty <= 1 && styles.btnMutedDisabled,
                    ]}
                  >
                    <Text style={styles.miniStepText}>−</Text>
                  </Pressable>

                  <TextInput
                    value={qtyDraft}
                    onChangeText={(text) => {
                      setQtyDraft(text);
                      const parsed = parsePositiveIntInput(text, maxOrderQty);

                      if (parsed !== null) {
                        setQty(parsed);
                      }
                    }}
                    onBlur={() => {
                      setQtyDraft(String(effectiveQty));
                    }}
                    keyboardType="number-pad"
                    style={styles.numericInput}
                    maxLength={2}
                  />

                  <Pressable
                    accessibilityRole="button"
                    disabled={effectiveQty >= maxOrderQty}
                    onPress={() => {
                      applyQty(effectiveQty + 1);
                    }}
                    style={[
                      styles.miniStepBtn,
                      effectiveQty >= maxOrderQty && styles.btnMutedDisabled,
                    ]}
                  >
                    <Text style={styles.miniStepText}>+</Text>
                  </Pressable>
                </View>
              </View>

              <View style={styles.inputColumn}>
                <Text style={styles.fieldLabel} numberOfLines={1}>
                  Unit Price (FC)
                </Text>
                <View style={styles.stepperBox}>
                  <Pressable
                    accessibilityRole="button"
                    disabled={cleanUnitPrice <= 1}
                    onPress={() => {
                      applyUnitPrice(cleanUnitPrice - 1);
                    }}
                    style={[
                      styles.miniStepBtn,
                      cleanUnitPrice <= 1 && styles.btnMutedDisabled,
                    ]}
                  >
                    <Text style={styles.miniStepText}>−</Text>
                  </Pressable>

                  <TextInput
                    value={priceDraft}
                    onChangeText={(text) => {
                      setPriceDraft(text);
                      const parsed = parsePositiveIntInput(text, 50_000);

                      if (parsed !== null) {
                        setUnitPriceFc(parsed);
                      }
                    }}
                    onBlur={() => {
                      setPriceDraft(String(cleanUnitPrice));
                    }}
                    keyboardType="number-pad"
                    style={styles.numericInput}
                    maxLength={5}
                  />

                  <Pressable
                    accessibilityRole="button"
                    disabled={cleanUnitPrice >= 50_000}
                    onPress={() => {
                      applyUnitPrice(cleanUnitPrice + 1);
                    }}
                    style={[
                      styles.miniStepBtn,
                      cleanUnitPrice >= 50_000 && styles.btnMutedDisabled,
                    ]}
                  >
                    <Text style={styles.miniStepText}>+</Text>
                  </Pressable>
                </View>
              </View>
            </View>

            <View style={styles.presetRow}>
              <Text style={styles.presetLabel} numberOfLines={1}>
                Qty:
              </Text>
              {([1, 5, 10] as const).map((presetQty) => (
                <Pressable
                  key={presetQty}
                  accessibilityRole="button"
                  disabled={presetQty > maxOrderQty}
                  onPress={() => {
                    applyQty(Math.min(maxOrderQty, presetQty));
                  }}
                  style={[
                    styles.presetPill,
                    effectiveQty === presetQty && styles.filterChipActive,
                    presetQty > maxOrderQty && styles.btnMutedDisabled,
                  ]}
                >
                  <Text style={styles.presetPillText}>{presetQty}×</Text>
                </Pressable>
              ))}
              {composeSide === 'SELL' && heldQty > 1 && (
                <Pressable
                  accessibilityRole="button"
                  onPress={() => {
                    applyQty(Math.min(maxOrderQty, heldQty));
                  }}
                  style={styles.presetPill}
                >
                  <Text style={styles.presetPillText}>MAX</Text>
                </Pressable>
              )}
            </View>

            <View style={styles.presetRow}>
              <Text style={styles.presetLabel} numberOfLines={1}>
                Price:
              </Text>
              <Pressable
                accessibilityRole="button"
                onPress={() => {
                  applyUnitPrice(Math.max(1, Math.round(marketRefFc * 0.9)));
                }}
                style={styles.presetPill}
              >
                <Text style={styles.presetPillText}>−10%</Text>
              </Pressable>
              <Pressable
                accessibilityRole="button"
                onPress={() => {
                  applyUnitPrice(marketRefFc);
                }}
                style={styles.presetPill}
              >
                <Text style={styles.presetPillText}>
                  Market ({marketRefFc})
                </Text>
              </Pressable>
              <Pressable
                accessibilityRole="button"
                onPress={() => {
                  applyUnitPrice(Math.max(1, Math.round(marketRefFc * 1.1)));
                }}
                style={styles.presetPill}
              >
                <Text style={styles.presetPillText}>+10%</Text>
              </Pressable>
            </View>

            <View style={styles.summaryBar}>
              <Text style={styles.summaryLabel} numberOfLines={1}>
                {composeSide === 'SELL' ? 'Escrow items · 1d TTL' : 'Escrow coins · 1d TTL'}
              </Text>
              <Text style={styles.summaryTotal} numberOfLines={1}>
                Total: {totalOrderFc} FC
              </Text>
            </View>

            {composeSide === 'BUY_REQUEST' && playerCoins < totalOrderFc && (
              <Text style={styles.insufficientHint} numberOfLines={1}>
                Need {totalOrderFc} FC to escrow this request (you have{' '}
                {playerCoins} FC).
              </Text>
            )}

            <Pressable
              accessibilityRole="button"
              disabled={!canSubmitOrder}
              onPress={handlePostOrder}
              style={[
                styles.submitBtn,
                !canSubmitOrder && styles.submitBtnDisabled,
              ]}
            >
              <Text
                style={[
                  styles.submitBtnText,
                  !canSubmitOrder && styles.submitBtnTextDisabled,
                ]}
                numberOfLines={1}
              >
                {composeSide === 'SELL'
                  ? `List ${effectiveQty}× ${activeSpec?.name ?? selectedItemId} · ${totalOrderFc} FC`
                  : `Request ${effectiveQty}× ${activeSpec?.name ?? selectedItemId} · ${totalOrderFc} FC`}
              </Text>
            </Pressable>
          </View>
        )}
      </View>

      {isIntraTown && onOpenInterTownSwitch !== undefined && (
        <Pressable
          accessibilityRole="button"
          onPress={onOpenInterTownSwitch}
          style={styles.switchScopeBtn}
        >
          <Text style={styles.switchScopeBtnText} numberOfLines={1}>
            Open Inter-Town Player Trade (All Valleys)
          </Text>
        </Pressable>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  root: {
    gap: 10,
  },
  card: {
    backgroundColor: WOOD_THEME.cardBg,
    borderWidth: 1.5,
    borderColor: WOOD_THEME.cardBorder,
    borderRadius: 16,
    paddingHorizontal: 12,
    paddingVertical: 12,
    gap: 10,
  },
  headerRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 8,
  },
  headerTitleCol: {
    flex: 1,
    minWidth: 0,
    gap: 1,
  },
  headerTitle: {
    color: WOOD_THEME.inkHeading,
    fontSize: 12,
    fontWeight: '900',
    letterSpacing: 0.4,
  },
  headerSubtitle: {
    color: WOOD_THEME.inkSecondary,
    fontSize: 11,
    fontWeight: '600',
  },
  headerRight: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
  },
  walletPill: {
    backgroundColor: WOOD_THEME.badgeGoldBg,
    borderWidth: 1,
    borderColor: WOOD_THEME.badgeGoldBorder,
    borderRadius: 999,
    paddingHorizontal: 9,
    paddingVertical: 4,
  },
  walletPillText: {
    color: WOOD_THEME.badgeGoldText,
    fontSize: 11,
    fontWeight: '900',
  },
  refreshBtn: {
    paddingHorizontal: 10,
    paddingVertical: 5,
    borderRadius: 9,
    backgroundColor: WOOD_THEME.ctaWoodBg,
    alignItems: 'center',
    justifyContent: 'center',
  },
  refreshBtnText: {
    color: WOOD_THEME.inkOnDark,
    fontSize: 11,
    fontWeight: '800',
  },
  segmentRow: {
    flexDirection: 'row',
    backgroundColor: WOOD_THEME.sheetDeepBg,
    borderRadius: 11,
    padding: 3,
    gap: 4,
  },
  segmentPill: {
    flex: 1,
    minHeight: 34,
    borderRadius: 8,
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: 8,
  },
  segmentPillActive: {
    backgroundColor: WOOD_THEME.tabActiveBg,
    borderWidth: 1.5,
    borderColor: WOOD_THEME.tabActiveBorder,
  },
  segmentText: {
    color: WOOD_THEME.inkSecondary,
    fontSize: 12,
    fontWeight: '800',
  },
  segmentTextActive: {
    color: WOOD_THEME.inkPrimary,
  },
  sectionBody: {
    gap: 10,
  },
  filterChipRow: {
    gap: 6,
    paddingVertical: 1,
  },
  filterChip: {
    paddingHorizontal: 11,
    paddingVertical: 5,
    borderRadius: 999,
    backgroundColor: WOOD_THEME.cardMutedBg,
    borderWidth: 1,
    borderColor: WOOD_THEME.cardBorder,
  },
  filterChipActive: {
    backgroundColor: WOOD_THEME.tabActiveBg,
    borderColor: WOOD_THEME.ctaGoldBorder,
  },
  filterChipText: {
    color: WOOD_THEME.inkSecondary,
    fontSize: 11.5,
    fontWeight: '700',
  },
  filterChipTextActive: {
    color: WOOD_THEME.inkPrimary,
    fontWeight: '900',
  },
  errorBanner: {
    backgroundColor: WOOD_THEME.ctaDangerSoftBg,
    borderRadius: 10,
    paddingHorizontal: 10,
    paddingVertical: 7,
  },
  errorText: {
    color: WOOD_THEME.ctaDangerText,
    fontSize: 11.5,
    fontWeight: '700',
  },
  emptyBox: {
    alignItems: 'center',
    paddingVertical: 18,
    paddingHorizontal: 12,
    gap: 6,
    backgroundColor: WOOD_THEME.cardMutedBg,
    borderRadius: 12,
  },
  emptyTitle: {
    color: WOOD_THEME.inkHeading,
    fontSize: 13,
    fontWeight: '800',
  },
  emptyText: {
    color: WOOD_THEME.inkSecondary,
    fontSize: 12,
    lineHeight: 17,
    fontWeight: '600',
    textAlign: 'center',
  },
  emptyActionBtn: {
    marginTop: 4,
    paddingHorizontal: 14,
    paddingVertical: 8,
    borderRadius: 10,
    backgroundColor: WOOD_THEME.ctaGoldBg,
    borderWidth: 1,
    borderColor: WOOD_THEME.ctaGoldBorder,
  },
  emptyActionBtnText: {
    color: WOOD_THEME.inkPrimary,
    fontSize: 12,
    fontWeight: '900',
  },
  listContainer: {
    height: 290,
  },
  orderRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 9,
    paddingVertical: 9,
    borderBottomWidth: 1,
    borderBottomColor: WOOD_THEME.cardBorder,
  },
  iconBox: {
    width: 38,
    height: 38,
    borderRadius: 10,
    backgroundColor: WOOD_THEME.cardMutedBg,
    borderWidth: 1,
    borderColor: WOOD_THEME.cardBorder,
    alignItems: 'center',
    justifyContent: 'center',
  },
  orderTextCol: {
    flex: 1,
    minWidth: 0,
    gap: 2,
  },
  orderTitle: {
    color: WOOD_THEME.inkPrimary,
    fontSize: 13,
    fontWeight: '800',
  },
  orderMetaRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
  },
  sideBadge: {
    paddingHorizontal: 5,
    paddingVertical: 1,
    borderRadius: 5,
    borderWidth: 1,
  },
  sideBadgeSell: {
    backgroundColor: WOOD_THEME.badgeGoldBg,
    borderColor: WOOD_THEME.badgeGoldBorder,
  },
  sideBadgeRequest: {
    backgroundColor: WOOD_THEME.cardMutedBg,
    borderColor: WOOD_THEME.ctaWoodBg,
  },
  sideBadgeText: {
    fontSize: 9.5,
    fontWeight: '900',
  },
  sideBadgeTextSell: {
    color: WOOD_THEME.badgeGoldText,
  },
  sideBadgeTextRequest: {
    color: WOOD_THEME.ctaWoodBg,
  },
  orderMetaText: {
    flex: 1,
    color: WOOD_THEME.inkSecondary,
    fontSize: 11,
    fontWeight: '700',
  },
  orderSeller: {
    color: WOOD_THEME.inkMuted,
    fontSize: 10.5,
    fontWeight: '600',
  },
  buyBtn: {
    minHeight: 34,
    paddingHorizontal: 11,
    borderRadius: 9,
    backgroundColor: WOOD_THEME.ctaGoldBg,
    borderWidth: 1,
    borderColor: WOOD_THEME.ctaGoldBorder,
    alignItems: 'center',
    justifyContent: 'center',
  },
  supplyBtn: {
    minHeight: 34,
    paddingHorizontal: 10,
    borderRadius: 9,
    backgroundColor: WOOD_THEME.ctaGreenBg,
    alignItems: 'center',
    justifyContent: 'center',
  },
  actionBtnDisabled: {
    minHeight: 34,
    paddingHorizontal: 10,
    borderRadius: 9,
    backgroundColor: WOOD_THEME.tabInactiveBg,
    borderWidth: 1,
    borderColor: WOOD_THEME.cardBorder,
    alignItems: 'center',
    justifyContent: 'center',
  },
  actionBtnText: {
    color: WOOD_THEME.inkPrimary,
    fontSize: 11.5,
    fontWeight: '900',
  },
  supplyBtnText: {
    color: WOOD_THEME.inkOnDark,
  },
  actionBtnTextDisabled: {
    color: WOOD_THEME.inkMuted,
  },
  cancelBtn: {
    minHeight: 34,
    paddingHorizontal: 11,
    borderRadius: 9,
    backgroundColor: WOOD_THEME.ctaDangerSoftBg,
    borderWidth: 1,
    borderColor: WOOD_THEME.ctaDangerBg,
    alignItems: 'center',
    justifyContent: 'center',
  },
  cancelBtnText: {
    color: WOOD_THEME.ctaDangerText,
    fontSize: 11.5,
    fontWeight: '800',
  },
  sideToggleRow: {
    flexDirection: 'row',
    gap: 6,
  },
  sideToggleBtn: {
    flex: 1,
    minHeight: 34,
    borderRadius: 10,
    backgroundColor: WOOD_THEME.cardMutedBg,
    borderWidth: 1,
    borderColor: WOOD_THEME.cardBorder,
    alignItems: 'center',
    justifyContent: 'center',
  },
  sideToggleBtnActive: {
    backgroundColor: WOOD_THEME.cardHighlightBg,
    borderWidth: 1.5,
    borderColor: WOOD_THEME.ctaGoldBorder,
  },
  sideToggleText: {
    color: WOOD_THEME.inkSecondary,
    fontSize: 12,
    fontWeight: '800',
  },
  sideToggleTextActive: {
    color: WOOD_THEME.inkPrimary,
  },
  selectedResourceCard: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    backgroundColor: WOOD_THEME.cardHighlightBg,
    borderWidth: 1.5,
    borderColor: WOOD_THEME.tabActiveBorder,
    borderRadius: 12,
    paddingHorizontal: 10,
    paddingVertical: 8,
  },
  selectedResourceTextCol: {
    flex: 1,
    minWidth: 0,
    gap: 1,
  },
  selectedResourceName: {
    color: WOOD_THEME.inkPrimary,
    fontSize: 13.5,
    fontWeight: '900',
  },
  selectedResourceMeta: {
    color: WOOD_THEME.inkSecondary,
    fontSize: 11.5,
    fontWeight: '600',
  },
  changePill: {
    paddingHorizontal: 10,
    paddingVertical: 5,
    borderRadius: 8,
    backgroundColor: WOOD_THEME.ctaWoodBg,
  },
  changePillText: {
    color: WOOD_THEME.inkOnDark,
    fontSize: 11,
    fontWeight: '800',
  },
  pickerPanel: {
    backgroundColor: WOOD_THEME.sheetBg,
    borderWidth: 1,
    borderColor: WOOD_THEME.cardBorder,
    borderRadius: 12,
    padding: 9,
    gap: 8,
  },
  searchRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
  },
  searchInput: {
    flex: 1,
    minHeight: 36,
    backgroundColor: WOOD_THEME.cardBg,
    borderWidth: 1,
    borderColor: WOOD_THEME.cardBorder,
    borderRadius: 9,
    paddingHorizontal: 10,
    paddingVertical: 6,
    color: WOOD_THEME.inkPrimary,
    fontSize: 12.5,
    fontWeight: '600',
  },
  clearSearchBtn: {
    paddingHorizontal: 9,
    paddingVertical: 6,
    borderRadius: 8,
    backgroundColor: WOOD_THEME.tabInactiveBg,
  },
  clearSearchText: {
    color: WOOD_THEME.inkPrimary,
    fontSize: 11,
    fontWeight: '800',
  },
  pickerListWrap: {
    height: 196,
  },
  pickerEmptyText: {
    color: WOOD_THEME.inkSecondary,
    fontSize: 12,
    fontWeight: '600',
    textAlign: 'center',
    paddingVertical: 20,
  },
  pickerRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    paddingHorizontal: 8,
    paddingVertical: 7,
    borderRadius: 9,
    marginBottom: 4,
    backgroundColor: WOOD_THEME.cardBg,
    borderWidth: 1,
    borderColor: WOOD_THEME.cardBorder,
  },
  pickerRowActive: {
    backgroundColor: WOOD_THEME.cardHighlightBg,
    borderColor: WOOD_THEME.ctaGoldBorder,
    borderWidth: 1.5,
  },
  pickerRowTextCol: {
    flex: 1,
    minWidth: 0,
  },
  pickerRowName: {
    color: WOOD_THEME.inkPrimary,
    fontSize: 12.5,
    fontWeight: '800',
  },
  pickerRowMeta: {
    color: WOOD_THEME.inkMuted,
    fontSize: 10.5,
    fontWeight: '600',
  },
  ownedBadge: {
    paddingHorizontal: 7,
    paddingVertical: 2,
    borderRadius: 999,
  },
  ownedBadgeHas: {
    backgroundColor: WOOD_THEME.badgeGoldBg,
    borderWidth: 1,
    borderColor: WOOD_THEME.badgeGoldBorder,
  },
  ownedBadgeZero: {
    backgroundColor: WOOD_THEME.cardMutedBg,
  },
  ownedBadgeText: {
    color: WOOD_THEME.badgeGoldText,
    fontSize: 11,
    fontWeight: '900',
  },
  ownedBadgeTextZero: {
    color: WOOD_THEME.inkMuted,
    fontWeight: '700',
  },
  noticeRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    backgroundColor: WOOD_THEME.badgeGoldBg,
    borderWidth: 1,
    borderColor: WOOD_THEME.badgeGoldBorder,
    borderRadius: 10,
    paddingHorizontal: 10,
    paddingVertical: 7,
  },
  noticeText: {
    flex: 1,
    color: WOOD_THEME.badgeGoldText,
    fontSize: 11.5,
    fontWeight: '700',
    lineHeight: 15,
  },
  noticeBtn: {
    paddingHorizontal: 9,
    paddingVertical: 5,
    borderRadius: 8,
    backgroundColor: WOOD_THEME.ctaWoodBg,
  },
  noticeBtnText: {
    color: WOOD_THEME.inkOnDark,
    fontSize: 11,
    fontWeight: '800',
  },
  inputPairRow: {
    flexDirection: 'row',
    gap: 10,
  },
  inputColumn: {
    flex: 1,
    gap: 5,
  },
  fieldLabel: {
    color: WOOD_THEME.inkHeading,
    fontSize: 11.5,
    fontWeight: '800',
  },
  stepperBox: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: WOOD_THEME.cardMutedBg,
    borderWidth: 1,
    borderColor: WOOD_THEME.cardBorder,
    borderRadius: 10,
    padding: 3,
    gap: 4,
  },
  miniStepBtn: {
    width: 30,
    height: 30,
    borderRadius: 7,
    backgroundColor: WOOD_THEME.tabInactiveBg,
    alignItems: 'center',
    justifyContent: 'center',
  },
  miniStepText: {
    color: WOOD_THEME.inkPrimary,
    fontSize: 15,
    fontWeight: '900',
  },
  numericInput: {
    flex: 1,
    minHeight: 30,
    backgroundColor: WOOD_THEME.cardBg,
    borderRadius: 7,
    textAlign: 'center',
    color: WOOD_THEME.inkPrimary,
    fontSize: 13,
    fontWeight: '900',
    paddingVertical: 2,
    paddingHorizontal: 4,
  },
  presetRow: {
    flexDirection: 'row',
    alignItems: 'center',
    flexWrap: 'wrap',
    gap: 6,
  },
  presetLabel: {
    color: WOOD_THEME.inkSecondary,
    fontSize: 11,
    fontWeight: '700',
  },
  presetPill: {
    paddingHorizontal: 9,
    paddingVertical: 4,
    borderRadius: 999,
    backgroundColor: WOOD_THEME.cardMutedBg,
    borderWidth: 1,
    borderColor: WOOD_THEME.cardBorder,
  },
  presetPillText: {
    color: WOOD_THEME.inkPrimary,
    fontSize: 11,
    fontWeight: '800',
  },
  summaryBar: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    backgroundColor: WOOD_THEME.cardMutedBg,
    borderRadius: 10,
    paddingHorizontal: 11,
    paddingVertical: 8,
    gap: 8,
  },
  summaryLabel: {
    color: WOOD_THEME.inkSecondary,
    fontSize: 11.5,
    fontWeight: '700',
  },
  summaryTotal: {
    color: WOOD_THEME.inkPrimary,
    fontSize: 13,
    fontWeight: '900',
  },
  insufficientHint: {
    color: WOOD_THEME.ctaDangerText,
    fontSize: 11.5,
    fontWeight: '700',
  },
  submitBtn: {
    minHeight: 42,
    borderRadius: 12,
    backgroundColor: WOOD_THEME.ctaGoldBg,
    borderWidth: 1.5,
    borderColor: WOOD_THEME.ctaGoldBorder,
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: 12,
  },
  submitBtnDisabled: {
    backgroundColor: WOOD_THEME.tabInactiveBg,
    borderColor: WOOD_THEME.cardBorder,
  },
  submitBtnText: {
    color: WOOD_THEME.inkPrimary,
    fontSize: 13,
    fontWeight: '900',
  },
  submitBtnTextDisabled: {
    color: WOOD_THEME.inkMuted,
  },
  switchScopeBtn: {
    minHeight: 38,
    borderRadius: 11,
    backgroundColor: WOOD_THEME.ctaWoodBg,
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: 12,
  },
  switchScopeBtnText: {
    color: WOOD_THEME.inkOnDark,
    fontSize: 12,
    fontWeight: '800',
  },
  btnMutedDisabled: {
    opacity: 0.45,
  },
  pickerModalBackdrop: {
    flex: 1,
    backgroundColor: WOOD_THEME.backdrop,
    justifyContent: 'flex-end',
  },
  pickerSheetCard: {
    backgroundColor: WOOD_THEME.sheetBg,
    borderTopLeftRadius: 22,
    borderTopRightRadius: 22,
    borderTopWidth: 2,
    borderLeftWidth: 2,
    borderRightWidth: 2,
    borderColor: WOOD_THEME.sheetBorder,
    paddingHorizontal: 14,
    paddingTop: 10,
    paddingBottom: 22,
    maxHeight: '78%',
    gap: 10,
  },
  pickerSheetHandle: {
    alignSelf: 'center',
    width: 42,
    height: 4,
    borderRadius: 999,
    backgroundColor: WOOD_THEME.cardBorder,
  },
  pickerSheetHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 10,
  },
  pickerSheetTitle: {
    flex: 1,
    color: WOOD_THEME.inkHeading,
    fontSize: 16,
    fontWeight: '900',
  },
  pickerSheetCloseBtn: {
    width: 34,
    height: 34,
    borderRadius: 17,
    backgroundColor: WOOD_THEME.closeBg,
    alignItems: 'center',
    justifyContent: 'center',
  },
  pickerSheetCloseText: {
    color: WOOD_THEME.inkOnDark,
    fontSize: 14,
    fontWeight: '900',
  },
  pickerSheetListWrap: {
    height: 340,
  },
});
