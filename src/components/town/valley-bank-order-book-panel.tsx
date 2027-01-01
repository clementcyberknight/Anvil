import { FlashList } from '@shopify/flash-list';
import * as Haptics from 'expo-haptics';
import { useEffect, useState } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';

import {
  buildOrderBookListItems,
  LiveTransactionRow,
  OrderBookEmptyState,
  OrderBookRow,
  OrderBookSectionHeader,
  OrderBookSkeletonRows,
} from '@/components/town/valley-bank-order-book-rows';
import { VALLEY_BANK_STYLES } from '@/components/town/valley-bank-styles';
import { WOOD_THEME } from '@/components/town/wood-theme';
import type { PouchEntry } from '@/game/economy-engine';
import type { GameIconKey } from '@/game/icon-atlas';
import {
  filterTownOrders,
  filterTownTransactions,
  type TownEscrowOrderRow,
  type TownOrderBookActorFilter,
  type TownOrderBookSnapshot,
  type TownOrderBookViewMode,
} from '@/game/town-order-book';
import { loadStoredAccountMeta } from '@/lib/anvil-live-sync';
import {
  cancelTownOrderRpc,
  fetchTownOrderBookRpc,
  fulfillTownOrderRpc,
  getCachedTownOrderBook,
  subscribeTownOrderBook,
} from '@/lib/sync/town-order-book-sync';

export interface OrderBookFulfilledPayload {
  readonly side: 'SELL' | 'BUY_REQUEST';
  readonly iconKey: GameIconKey;
  readonly qty: number;
  readonly nextLiquidCoinsFc: number;
  readonly summary: string;
}

export interface OrderBookCancelledPayload {
  readonly iconKey: GameIconKey;
  readonly qty: number;
  readonly refundedCoinsFc: number;
  readonly summary: string;
}

interface ValleyBankOrderBookPanelProps {
  readonly townId: string;
  readonly townName: string;
  readonly liveConnected: boolean;
  readonly playerCoins: number;
  readonly playerPouch?: readonly PouchEntry[];
  readonly onOrderFulfilled?: (payload: OrderBookFulfilledPayload) => void;
  readonly onOrderCancelled?: (payload: OrderBookCancelledPayload) => void;
}

const PANEL_LAYERED_SHADOW =
  '0 1px 3px rgba(28, 16, 8, 0.08), 0 4px 12px rgba(28, 16, 8, 0.12)';

const ACTOR_FILTER_OPTIONS = [
  { id: 'ALL', label: 'All' },
  { id: 'NPC', label: 'NPCs' },
  { id: 'PLAYER', label: 'Players' },
] as const;

function getPouchQty(
  pouch: readonly PouchEntry[] | undefined,
  iconKey: GameIconKey
): number {
  if (pouch === undefined) {
    return 0;
  }

  for (let i = 0; i < pouch.length; i += 1) {
    if (pouch[i].itemId === iconKey) {
      return Math.max(0, Math.floor(pouch[i].qty));
    }
  }

  return 0;
}

export function ValleyBankOrderBookPanel({
  townId,
  townName,
  liveConnected,
  playerCoins,
  playerPouch,
  onOrderFulfilled,
  onOrderCancelled,
}: ValleyBankOrderBookPanelProps) {
  const [snapshot, setSnapshot] = useState<TownOrderBookSnapshot | null>(() =>
    getCachedTownOrderBook(townId)
  );

  const [viewMode, setViewMode] = useState<TownOrderBookViewMode>('LIVE_TAPE');

  const [actorFilter, setActorFilter] =
    useState<TownOrderBookActorFilter>('ALL');

  const [isLoading, setIsLoading] = useState<boolean>(
    () => getCachedTownOrderBook(townId) === null && liveConnected
  );

  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [busyOrderId, setBusyOrderId] = useState<string | null>(null);

  const viewerAccountId = loadStoredAccountMeta().accountId.toLowerCase();

  const refreshOrderBook = async (
    showSpinnerIfEmpty: boolean
  ): Promise<void> => {
    if (!liveConnected) {
      setIsLoading(false);

      if (getCachedTownOrderBook(townId) === null) {
        setErrorMsg('Offline — connect to stream this town’s live order book.');
      }

      return;
    }

    if (showSpinnerIfEmpty && snapshot === null) {
      setIsLoading(true);
    }

    const res = await fetchTownOrderBookRpc(townId);

    setIsLoading(false);

    if (res.ok) {
      setSnapshot(res.snapshot);
      setErrorMsg(null);
    } else {
      setErrorMsg(res.error);
    }
  };

  useEffect(() => {
    let cancelled = false;

    const unsubscribe = subscribeTownOrderBook(townId, (nextSnap) => {
      if (!cancelled) {
        setSnapshot(nextSnap);
        setIsLoading(false);
      }
    });

    if (liveConnected) {
      void fetchTownOrderBookRpc(townId).then((res) => {
        if (cancelled) {
          return;
        }

        setIsLoading(false);

        if (res.ok) {
          setSnapshot(res.snapshot);
          setErrorMsg(null);
        } else {
          setErrorMsg(res.error);
        }
      });
    }

    return () => {
      cancelled = true;
      unsubscribe();
    };
  }, [townId, liveConnected]);

  const handleFulfillOrder = async (
    order: TownEscrowOrderRow
  ): Promise<void> => {
    if (!liveConnected || busyOrderId !== null) {
      return;
    }

    const isBid = order.side === 'BUY_REQUEST';

    if (!isBid && playerCoins < order.totalPriceFc) {
      setErrorMsg(
        `Need ${order.totalPriceFc} FC to fill this order (have ${playerCoins} FC).`
      );

      return;
    }

    if (isBid && playerPouch !== undefined) {
      const haveQty = getPouchQty(playerPouch, order.iconKey);

      if (haveQty < order.qty) {
        setErrorMsg(
          `Need ${order.qty}× ${order.itemName} in Pouch to supply this bid (have ${haveQty}×).`
        );

        return;
      }
    }

    setBusyOrderId(order.orderId);
    setErrorMsg(null);
    void Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Medium);

    try {
      const res = await fulfillTownOrderRpc(order.orderId);

      onOrderFulfilled?.({
        side: order.side,
        iconKey: order.iconKey,
        qty: order.qty,
        nextLiquidCoinsFc: res.buyerCoinsAfter,
        summary: isBid
          ? `Supplied ${order.qty}× ${order.itemName} (+${res.sellerNetFc ?? order.totalPriceFc} FC)`
          : `Bought ${order.qty}× ${order.itemName} for ${order.totalPriceFc} FC`,
      });
      void refreshOrderBook(false);
    } catch (err) {
      setErrorMsg(
        err instanceof Error ? err.message : 'Could not fill town order.'
      );
    } finally {
      setBusyOrderId(null);
    }
  };

  const handleCancelOrder = async (
    order: TownEscrowOrderRow
  ): Promise<void> => {
    if (!liveConnected || busyOrderId !== null) {
      return;
    }

    setBusyOrderId(order.orderId);
    setErrorMsg(null);
    void Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);

    try {
      const res = await cancelTownOrderRpc(order.orderId);

      const refundedCoinsFc =
        order.side === 'BUY_REQUEST'
          ? (res.refundedCoinsFc ?? order.totalPriceFc)
          : 0;

      onOrderCancelled?.({
        iconKey: order.iconKey,
        qty: order.side === 'SELL' ? order.qty : 0,
        refundedCoinsFc,
        summary:
          refundedCoinsFc > 0
            ? `Cancelled bid — refunded +${refundedCoinsFc} FC`
            : `Cancelled ask — reclaimed ${order.qty}× ${order.itemName}`,
      });
      void refreshOrderBook(false);
    } catch (err) {
      setErrorMsg(
        err instanceof Error ? err.message : 'Could not cancel town order.'
      );
    } finally {
      setBusyOrderId(null);
    }
  };

  const nowMs = snapshot?.generatedAtMs ?? 0;
  const effectiveTownName = snapshot?.townName ?? townName;
  const stats = snapshot?.stats;

  const filteredTransactions =
    snapshot !== null
      ? filterTownTransactions(snapshot.transactions, actorFilter)
      : [];

  const orderBookRows =
    viewMode === 'BIDS_ASKS' && snapshot !== null
      ? buildOrderBookListItems(
          filterTownOrders(snapshot.bids, actorFilter),
          filterTownOrders(snapshot.asks, actorFilter)
        )
      : [];

  const totalOpenCount =
    (stats?.openBidCount ?? 0) + (stats?.openAskCount ?? 0);

  return (
    <View style={[VALLEY_BANK_STYLES.card, styles.panelCard]}>
      <View style={styles.headerRow}>
        <View style={styles.headerTitleCol}>
          <View style={styles.titleBadgeRow}>
            <Text
              accessibilityRole="header"
              numberOfLines={1}
              style={VALLEY_BANK_STYLES.cardTitle}
            >
              {effectiveTownName} Book
            </Text>
            <View
              style={[
                styles.liveBadge,
                liveConnected ? styles.liveBadgeOnline : styles.liveBadgeOffline,
              ]}
            >
              <View
                style={[
                  styles.liveDot,
                  liveConnected ? styles.liveDotOnline : styles.liveDotOffline,
                ]}
              />
              <Text
                style={[
                  styles.liveBadgeText,
                  liveConnected
                    ? styles.liveBadgeTextOnline
                    : styles.liveBadgeTextOffline,
                ]}
              >
                {liveConnected ? 'LIVE' : 'CACHED'}
              </Text>
            </View>
          </View>
          <Text numberOfLines={1} style={styles.scopeSubText}>
            Town-only live NPC & Player activity
          </Text>
        </View>

        <Pressable
          accessibilityLabel="Refresh town live order book"
          accessibilityRole="button"
          disabled={!liveConnected}
          onPress={() => {
            void Haptics.selectionAsync();
            void refreshOrderBook(true);
          }}
          style={({ pressed }) => [
            styles.refreshBtn,
            !liveConnected && VALLEY_BANK_STYLES.disabled,
            pressed && liveConnected && styles.pressedScale,
          ]}
        >
          <Text style={styles.refreshBtnText}>Sync</Text>
        </Pressable>
      </View>

      <View style={styles.metricsStrip}>
        <View style={styles.metricCell}>
          <Text style={styles.metricLabel}>BEST BID</Text>
          <Text style={styles.metricValueGood}>
            {stats?.bestBidFc !== null && stats?.bestBidFc !== undefined
              ? `${stats.bestBidFc} FC`
              : '—'}
          </Text>
        </View>
        <View style={styles.metricDivider} />
        <View style={styles.metricCell}>
          <Text style={styles.metricLabel}>BEST ASK</Text>
          <Text style={styles.metricValueGold}>
            {stats?.bestAskFc !== null && stats?.bestAskFc !== undefined
              ? `${stats.bestAskFc} FC`
              : '—'}
          </Text>
        </View>
        <View style={styles.metricDivider} />
        <View style={styles.metricCell}>
          <Text style={styles.metricLabel}>OPEN</Text>
          <Text style={styles.metricValuePrimary}>{totalOpenCount}</Text>
        </View>
        <View style={styles.metricDivider} />
        <View style={styles.metricCell}>
          <Text style={styles.metricLabel}>TAPE VOL</Text>
          <Text style={styles.metricValuePrimary}>
            {stats?.recentVolumeFc ?? 0} FC
          </Text>
        </View>
      </View>

      <View style={styles.controlsRow}>
        <View style={styles.modeSegmented}>
          <Pressable
            accessibilityRole="tab"
            accessibilityState={{ selected: viewMode === 'LIVE_TAPE' }}
            onPress={() => {
              setViewMode('LIVE_TAPE');
              void Haptics.selectionAsync();
            }}
            style={({ pressed }) => [
              styles.modePill,
              viewMode === 'LIVE_TAPE' && styles.modePillActive,
              pressed && styles.pressedScale,
            ]}
          >
            <Text
              numberOfLines={1}
              style={[
                styles.modePillText,
                viewMode === 'LIVE_TAPE' && styles.modePillTextActive,
              ]}
            >
              Live Tape ({snapshot?.transactions.length ?? 0})
            </Text>
          </Pressable>

          <Pressable
            accessibilityRole="tab"
            accessibilityState={{ selected: viewMode === 'BIDS_ASKS' }}
            onPress={() => {
              setViewMode('BIDS_ASKS');
              void Haptics.selectionAsync();
            }}
            style={({ pressed }) => [
              styles.modePill,
              viewMode === 'BIDS_ASKS' && styles.modePillActive,
              pressed && styles.pressedScale,
            ]}
          >
            <Text
              numberOfLines={1}
              style={[
                styles.modePillText,
                viewMode === 'BIDS_ASKS' && styles.modePillTextActive,
              ]}
            >
              Bids & Asks ({totalOpenCount})
            </Text>
          </Pressable>
        </View>

        <View style={styles.actorFilterRow}>
          {ACTOR_FILTER_OPTIONS.map((opt) => {
            const active = actorFilter === opt.id;

            return (
              <Pressable
                key={opt.id}
                accessibilityRole="button"
                accessibilityState={{ selected: active }}
                hitSlop={4}
                onPress={() => {
                  setActorFilter(opt.id);
                  void Haptics.selectionAsync();
                }}
                style={({ pressed }) => [
                  styles.filterChip,
                  active && styles.filterChipActive,
                  pressed && styles.pressedScale,
                ]}
              >
                <Text
                  style={[
                    styles.filterChipText,
                    active && styles.filterChipTextActive,
                  ]}
                >
                  {opt.label}
                </Text>
              </Pressable>
            );
          })}
        </View>
      </View>

      {errorMsg !== null && (
        <View accessibilityRole="alert" style={styles.inlineErrorBox}>
          <Text numberOfLines={2} style={styles.inlineErrorText}>
            {errorMsg}
          </Text>
          {liveConnected && (
            <Pressable
              accessibilityLabel="Retry loading town order book"
              accessibilityRole="button"
              hitSlop={6}
              onPress={() => {
                void refreshOrderBook(true);
              }}
              style={({ pressed }) => [
                styles.inlineRetryBtn,
                pressed && styles.pressedScale,
              ]}
            >
              <Text style={styles.inlineRetryText}>Retry</Text>
            </Pressable>
          )}
        </View>
      )}

      <View style={styles.listViewport}>
        {isLoading && snapshot === null ? (
          <OrderBookSkeletonRows />
        ) : viewMode === 'LIVE_TAPE' ? (
          filteredTransactions.length === 0 ? (
            <OrderBookEmptyState
              body={`Every NPC and Player trade, order fill, wage, and bank transfer inside ${effectiveTownName} streams here live.`}
              iconKey="frostCoin"
              title="No Live Tape Rows Yet"
            />
          ) : (
            <FlashList
              contentContainerStyle={styles.listContent}
              data={filteredTransactions}
              keyExtractor={(item) => item.txId}
              renderItem={({ item }) => (
                <LiveTransactionRow entry={item} nowMs={nowMs} />
              )}
              showsVerticalScrollIndicator={false}
            />
          )
        ) : orderBookRows.length === 0 ? (
          <OrderBookEmptyState
            body={`Open Buy Requests and Sell Listings posted in ${effectiveTownName} appear here in price-priority order.`}
            iconKey="founderPouch"
            title="No Open Bids or Asks"
          />
        ) : (
          <FlashList
            contentContainerStyle={styles.listContent}
            data={orderBookRows}
            getItemType={(item) => item.rowKind}
            keyExtractor={(item) => item.key}
            renderItem={({ item }) =>
              item.rowKind === 'SECTION_HEADER' ? (
                <OrderBookSectionHeader
                  count={item.count}
                  sideKind={item.sideKind}
                  title={item.title}
                  totalFc={item.totalFc}
                />
              ) : (
                <OrderBookRow
                  busyOrderId={busyOrderId}
                  depthRatio={item.depthRatio}
                  liveConnected={liveConnected}
                  nowMs={nowMs}
                  onCancel={(order) => {
                    void handleCancelOrder(order);
                  }}
                  onFulfill={(order) => {
                    void handleFulfillOrder(order);
                  }}
                  order={item.order}
                  viewerAccountId={viewerAccountId}
                />
              )
            }
            showsVerticalScrollIndicator={false}
          />
        )}
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  panelCard: {
    flex: 1,
    minHeight: 0,
    borderCurve: 'continuous',
    padding: 12,
    gap: 8,
    boxShadow: PANEL_LAYERED_SHADOW,
  },
  pressedScale: {
    transform: [{ scale: 0.96 }],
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
    gap: 2,
  },
  titleBadgeRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 7,
  },
  liveBadge: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    borderRadius: 999,
    borderWidth: 1,
    paddingHorizontal: 7,
    paddingVertical: 2,
  },
  liveBadgeOnline: {
    backgroundColor: WOOD_THEME.cardMutedBg,
    borderColor: WOOD_THEME.progressGood,
  },
  liveBadgeOffline: {
    backgroundColor: WOOD_THEME.badgeGoldBg,
    borderColor: WOOD_THEME.badgeGoldBorder,
  },
  liveDot: {
    width: 6,
    height: 6,
    borderRadius: 3,
  },
  liveDotOnline: {
    backgroundColor: WOOD_THEME.progressGood,
  },
  liveDotOffline: {
    backgroundColor: WOOD_THEME.ctaGoldBg,
  },
  liveBadgeText: {
    fontSize: 9,
    fontWeight: '900',
    letterSpacing: 0.5,
  },
  liveBadgeTextOnline: {
    color: WOOD_THEME.progressGood,
  },
  liveBadgeTextOffline: {
    color: WOOD_THEME.badgeGoldText,
  },
  scopeSubText: {
    color: WOOD_THEME.inkSecondary,
    fontSize: 11,
    fontWeight: '600',
  },
  refreshBtn: {
    minWidth: 52,
    minHeight: 44,
    borderRadius: 10,
    borderCurve: 'continuous',
    backgroundColor: WOOD_THEME.ctaWoodSoftBg,
    borderWidth: 1,
    borderColor: WOOD_THEME.cardBorder,
    paddingHorizontal: 11,
    alignItems: 'center',
    justifyContent: 'center',
  },
  refreshBtnText: {
    color: WOOD_THEME.inkPrimary,
    fontSize: 11.5,
    fontWeight: '900',
  },
  metricsStrip: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: WOOD_THEME.cardMutedBg,
    borderRadius: 11,
    borderCurve: 'continuous',
    borderWidth: 1,
    borderColor: WOOD_THEME.cardBorder,
    paddingVertical: 6,
    paddingHorizontal: 4,
  },
  metricCell: {
    flex: 1,
    alignItems: 'center',
    gap: 1,
  },
  metricDivider: {
    width: 1,
    height: 22,
    backgroundColor: WOOD_THEME.cardBorder,
  },
  metricLabel: {
    color: WOOD_THEME.inkMuted,
    fontSize: 8.5,
    fontWeight: '800',
    letterSpacing: 0.4,
  },
  metricValuePrimary: {
    color: WOOD_THEME.inkHeading,
    fontSize: 12,
    fontWeight: '900',
    fontVariant: ['tabular-nums'],
  },
  metricValueGood: {
    color: WOOD_THEME.progressGood,
    fontSize: 12,
    fontWeight: '900',
    fontVariant: ['tabular-nums'],
  },
  metricValueGold: {
    color: WOOD_THEME.badgeGoldText,
    fontSize: 12,
    fontWeight: '900',
    fontVariant: ['tabular-nums'],
  },
  controlsRow: {
    gap: 6,
  },
  modeSegmented: {
    flexDirection: 'row',
    backgroundColor: WOOD_THEME.sheetDeepBg,
    borderRadius: 11,
    borderCurve: 'continuous',
    padding: 3,
    gap: 3,
  },
  modePill: {
    flex: 1,
    minHeight: 44,
    borderRadius: 8,
    borderCurve: 'continuous',
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: 6,
  },
  modePillActive: {
    backgroundColor: WOOD_THEME.tabActiveBg,
    borderWidth: 1,
    borderColor: WOOD_THEME.tabActiveBorder,
  },
  modePillText: {
    color: WOOD_THEME.inkSecondary,
    fontSize: 11.5,
    fontWeight: '800',
    fontVariant: ['tabular-nums'],
  },
  modePillTextActive: {
    color: WOOD_THEME.inkPrimary,
    fontWeight: '900',
  },
  actorFilterRow: {
    flexDirection: 'row',
    gap: 6,
  },
  filterChip: {
    flex: 1,
    minHeight: 40,
    borderRadius: 9,
    borderCurve: 'continuous',
    backgroundColor: WOOD_THEME.cardMutedBg,
    borderWidth: 1,
    borderColor: WOOD_THEME.cardBorder,
    alignItems: 'center',
    justifyContent: 'center',
  },
  filterChipActive: {
    backgroundColor: WOOD_THEME.badgeGoldBg,
    borderColor: WOOD_THEME.badgeGoldBorder,
  },
  filterChipText: {
    color: WOOD_THEME.inkSecondary,
    fontSize: 11,
    fontWeight: '800',
  },
  filterChipTextActive: {
    color: WOOD_THEME.badgeGoldText,
    fontWeight: '900',
  },
  inlineErrorBox: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 8,
    backgroundColor: WOOD_THEME.ctaDangerSoftBg,
    borderWidth: 1,
    borderColor: WOOD_THEME.ctaDangerBg,
    borderRadius: 10,
    borderCurve: 'continuous',
    paddingHorizontal: 10,
    paddingVertical: 6,
  },
  inlineErrorText: {
    flex: 1,
    color: WOOD_THEME.ctaDangerText,
    fontSize: 11,
    fontWeight: '700',
  },
  inlineRetryBtn: {
    minHeight: 36,
    borderRadius: 7,
    borderCurve: 'continuous',
    backgroundColor: WOOD_THEME.cardBg,
    borderWidth: 1,
    borderColor: WOOD_THEME.ctaDangerBg,
    paddingHorizontal: 10,
    alignItems: 'center',
    justifyContent: 'center',
  },
  inlineRetryText: {
    color: WOOD_THEME.ctaDangerText,
    fontSize: 11,
    fontWeight: '900',
  },
  listViewport: {
    flex: 1,
  },
  listContent: {
    paddingBottom: 6,
  },
});
