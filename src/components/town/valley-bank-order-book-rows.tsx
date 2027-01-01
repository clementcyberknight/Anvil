import { Pressable, StyleSheet, Text, View } from 'react-native';

import { AtlasIconSprite } from '@/components/town/atlas-sprite';
import { VALLEY_BANK_STYLES } from '@/components/town/valley-bank-styles';
import { WOOD_THEME } from '@/components/town/wood-theme';
import type { GameIconKey } from '@/game/icon-atlas';
import {
  computeOrderDepthRatio,
  formatLiveTxRelativeAge,
  type TownEscrowOrderRow,
  type TownLiveTransactionEntry,
  type TownTxSide,
} from '@/game/town-order-book';
import { formatMarketOrderRemainingTtl } from '@/lib/sync/market-ticker-bus';

export type OrderBookListItem =
  | {
      readonly rowKind: 'SECTION_HEADER';
      readonly key: string;
      readonly sideKind: 'BID' | 'ASK';
      readonly title: string;
      readonly count: number;
      readonly totalFc: number;
    }
  | {
      readonly rowKind: 'ORDER_ROW';
      readonly key: string;
      readonly order: TownEscrowOrderRow;
      readonly depthRatio: number;
    };

interface SideBadgeMeta {
  readonly label: string;
  readonly tone: 'GOOD' | 'GOLD' | 'ICE' | 'DANGER';
}

const SKELETON_KEYS: readonly string[] = ['sk_1', 'sk_2', 'sk_3', 'sk_4'];

function resolveSideBadgeMeta(
  side: TownTxSide,
  status: TownLiveTransactionEntry['status']
): SideBadgeMeta {
  if (status === 'CANCELLED') {
    return { label: 'CANCEL', tone: 'DANGER' };
  }

  switch (side) {
    case 'BUY':
      return { label: status === 'OPEN' ? 'BID' : 'BUY', tone: 'GOOD' };
    case 'SELL':
      return { label: status === 'OPEN' ? 'ASK' : 'SELL', tone: 'GOLD' };
    case 'BORROW':
      return { label: 'LOAN', tone: 'GOLD' };
    case 'REPAY':
      return { label: 'REPAY', tone: 'GOOD' };
    case 'DEPOSIT':
      return { label: 'SAVE', tone: 'ICE' };
    case 'WITHDRAW':
      return { label: 'DRAW', tone: 'GOLD' };
    case 'SWAP':
      return { label: 'SWAP', tone: 'ICE' };
    case 'PAYOUT':
    default:
      return { label: 'PAID', tone: 'GOOD' };
  }
}

function appendOrderBookSide(
  out: OrderBookListItem[],
  orders: readonly TownEscrowOrderRow[],
  sideKind: 'BID' | 'ASK'
): void {
  if (orders.length === 0) {
    return;
  }

  let maxTotal = 0;
  let sumTotal = 0;

  for (let i = 0; i < orders.length; i += 1) {
    const total = orders[i].totalPriceFc;

    sumTotal += total;

    if (total > maxTotal) {
      maxTotal = total;
    }
  }

  out.push({
    rowKind: 'SECTION_HEADER',
    key: sideKind === 'BID' ? 'hdr_bids' : 'hdr_asks',
    sideKind,
    title:
      sideKind === 'BID'
        ? 'BUY BIDS (ESCROWED FC)'
        : 'SELL ASKS (ESCROWED GOODS)',
    count: orders.length,
    totalFc: sumTotal,
  });

  const prefix = sideKind === 'BID' ? 'bid_' : 'ask_';

  for (let i = 0; i < orders.length; i += 1) {
    const order = orders[i];

    out.push({
      rowKind: 'ORDER_ROW',
      key: `${prefix}${order.orderId}`,
      order,
      depthRatio: computeOrderDepthRatio(order.totalPriceFc, maxTotal),
    });
  }
}

export function buildOrderBookListItems(
  bids: readonly TownEscrowOrderRow[],
  asks: readonly TownEscrowOrderRow[]
): readonly OrderBookListItem[] {
  const out: OrderBookListItem[] = [];

  appendOrderBookSide(out, bids, 'BID');
  appendOrderBookSide(out, asks, 'ASK');

  return out;
}

export function OrderBookSkeletonRows() {
  return (
    <View
      accessibilityLabel="Loading town live order book"
      style={styles.skeletonStack}
    >
      {SKELETON_KEYS.map((key) => (
        <View key={key} style={styles.skeletonRow}>
          <View style={styles.skeletonMedallion} />
          <View style={styles.skeletonTextCol}>
            <View style={styles.skeletonTitleBar} />
            <View style={styles.skeletonSubBar} />
          </View>
          <View style={styles.skeletonBadge} />
        </View>
      ))}
    </View>
  );
}

export function OrderBookEmptyState({
  iconKey,
  title,
  body,
}: {
  readonly iconKey: GameIconKey;
  readonly title: string;
  readonly body: string;
}) {
  return (
    <View style={styles.emptyWrap}>
      <View style={styles.emptyMedallion}>
        <AtlasIconSprite iconKey={iconKey} size={28} />
      </View>
      <Text style={styles.emptyTitle}>{title}</Text>
      <Text style={styles.emptyBody}>{body}</Text>
    </View>
  );
}

export function LiveTransactionRow({
  entry,
  nowMs,
}: {
  readonly entry: TownLiveTransactionEntry;
  readonly nowMs: number;
}) {
  const sideMeta = resolveSideBadgeMeta(entry.side, entry.status);
  const ageLabel = formatLiveTxRelativeAge(entry.createdAtMs, nowMs);

  const actorTag =
    entry.actorKind === 'PLAYER'
      ? (entry.actorRole ?? 'Player')
      : entry.actorKind === 'NPC'
        ? `NPC${entry.actorRole !== null ? ` · ${entry.actorRole}` : ''}`
        : 'Civic';

  return (
    <View style={styles.txRow}>
      <View style={styles.medallionFrame}>
        <AtlasIconSprite iconKey={entry.iconKey} size={28} />
      </View>

      <View style={styles.txInfoCol}>
        <View style={styles.txTopLine}>
          <Text numberOfLines={1} style={styles.actorNameText}>
            {entry.actorDisplayName}
          </Text>
          <View
            style={[
              styles.actorKindPill,
              entry.actorKind === 'PLAYER'
                ? styles.actorPillPlayer
                : entry.actorKind === 'NPC'
                  ? styles.actorPillNpc
                  : styles.actorPillTown,
            ]}
          >
            <Text
              numberOfLines={1}
              style={[
                styles.actorKindText,
                entry.actorKind === 'PLAYER'
                  ? styles.actorTextPlayer
                  : entry.actorKind === 'NPC'
                    ? styles.actorTextNpc
                    : styles.actorTextTown,
              ]}
            >
              {actorTag}
            </Text>
          </View>
          <Text style={styles.ageText}>{ageLabel}</Text>
        </View>

        <View style={styles.txBottomLine}>
          <View
            style={[
              styles.sidePill,
              sideMeta.tone === 'GOOD'
                ? styles.sidePillGood
                : sideMeta.tone === 'ICE'
                  ? styles.sidePillIce
                  : sideMeta.tone === 'DANGER'
                    ? styles.sidePillDanger
                    : styles.sidePillGold,
            ]}
          >
            <Text
              style={[
                styles.sidePillText,
                sideMeta.tone === 'GOOD'
                  ? styles.sideTextGood
                  : sideMeta.tone === 'ICE'
                    ? styles.sideTextIce
                    : sideMeta.tone === 'DANGER'
                      ? styles.sideTextDanger
                      : styles.sideTextGold,
              ]}
            >
              {sideMeta.label}
            </Text>
          </View>
          <Text numberOfLines={1} style={styles.txSummaryText}>
            {entry.summary}
          </Text>
        </View>
      </View>

      <View style={styles.txAmountCol}>
        <Text style={styles.txAmountText}>
          {entry.amountFc > 0 ? `${entry.amountFc} FC` : `${entry.qty ?? 1}×`}
        </Text>
        {entry.unitPriceFc !== null ? (
          <Text style={styles.txSubMetaText}>@ {entry.unitPriceFc} FC</Text>
        ) : entry.feeOrTaxFc > 0 ? (
          <Text style={styles.txSubMetaText}>Tax {entry.feeOrTaxFc}</Text>
        ) : entry.counterpartyDisplayName !== null ? (
          <Text numberOfLines={1} style={styles.txSubMetaText}>
            {entry.counterpartyDisplayName}
          </Text>
        ) : null}
      </View>
    </View>
  );
}

export function OrderBookSectionHeader({
  sideKind,
  title,
  count,
  totalFc,
}: {
  readonly sideKind: 'BID' | 'ASK';
  readonly title: string;
  readonly count: number;
  readonly totalFc: number;
}) {
  const isBid = sideKind === 'BID';

  return (
    <View
      style={[
        styles.bookSectionHeader,
        isBid ? styles.bookSectionHeaderBid : styles.bookSectionHeaderAsk,
      ]}
    >
      <Text
        style={[
          styles.bookSectionTitle,
          isBid ? styles.bookSectionTitleBid : styles.bookSectionTitleAsk,
        ]}
      >
        {title} ({count})
      </Text>
      <Text style={styles.bookSectionTotal}>{totalFc} FC</Text>
    </View>
  );
}

export function OrderBookRow({
  order,
  depthRatio,
  viewerAccountId,
  nowMs,
  liveConnected,
  busyOrderId,
  onFulfill,
  onCancel,
}: {
  readonly order: TownEscrowOrderRow;
  readonly depthRatio: number;
  readonly viewerAccountId: string;
  readonly nowMs: number;
  readonly liveConnected: boolean;
  readonly busyOrderId: string | null;
  readonly onFulfill: (order: TownEscrowOrderRow) => void;
  readonly onCancel: (order: TownEscrowOrderRow) => void;
}) {
  const isBid = order.side === 'BUY_REQUEST';
  const isNpcSeller = order.sellerAccountId.startsWith('npc:');

  const isOwnOrder =
    !isNpcSeller &&
    viewerAccountId.length > 0 &&
    order.sellerAccountId.toLowerCase() === viewerAccountId;

  const isBusy = busyOrderId === order.orderId;
  const isDisabled = !liveConnected || busyOrderId !== null;
  const ttlLabel = formatMarketOrderRemainingTtl(order, nowMs);

  return (
    <View style={styles.orderRow}>
      <View
        pointerEvents="none"
        style={[
          styles.depthFill,
          isBid ? styles.depthFillBid : styles.depthFillAsk,
          { width: `${Math.round(depthRatio * 100)}%` },
        ]}
      />

      <View style={styles.medallionFrame}>
        <AtlasIconSprite iconKey={order.iconKey} size={28} />
      </View>

      <View style={styles.orderInfoCol}>
        <View style={styles.txTopLine}>
          <Text numberOfLines={1} style={styles.orderItemTitle}>
            {order.qty}× {order.itemName}
          </Text>
          <Text
            style={[
              styles.orderUnitPrice,
              isBid ? styles.priceGood : styles.priceGold,
            ]}
          >
            @ {order.unitPriceFc} FC
          </Text>
        </View>

        <View style={styles.txBottomLine}>
          <View
            style={[
              styles.actorKindPill,
              isNpcSeller ? styles.actorPillNpc : styles.actorPillPlayer,
            ]}
          >
            <Text
              style={[
                styles.actorKindText,
                isNpcSeller ? styles.actorTextNpc : styles.actorTextPlayer,
              ]}
            >
              {isNpcSeller ? 'NPC' : isOwnOrder ? 'You' : 'Player'}
            </Text>
          </View>
          <Text numberOfLines={1} style={styles.orderPosterText}>
            {order.sellerDisplayName} · {ttlLabel}
          </Text>
        </View>
      </View>

      <Pressable
        accessibilityLabel={
          isOwnOrder
            ? `Cancel ${order.itemName} order`
            : isBid
              ? `Sell ${order.qty} ${order.itemName} for ${order.totalPriceFc} Frost Coins`
              : `Buy ${order.qty} ${order.itemName} for ${order.totalPriceFc} Frost Coins`
        }
        accessibilityRole="button"
        accessibilityState={{ disabled: isDisabled, busy: isBusy }}
        disabled={isDisabled}
        onPress={() => {
          if (isOwnOrder) {
            onCancel(order);
          } else {
            onFulfill(order);
          }
        }}
        style={({ pressed }) => [
          styles.orderActionBtn,
          isOwnOrder
            ? styles.orderActionCancel
            : isBid
              ? styles.orderActionBid
              : styles.orderActionAsk,
          isDisabled && VALLEY_BANK_STYLES.disabled,
          pressed && !isDisabled && styles.pressedScale,
        ]}
      >
        <Text
          style={[
            styles.orderActionTitle,
            isOwnOrder && styles.orderActionTitleCancel,
            isBid && !isOwnOrder && styles.orderActionTitleOnDark,
          ]}
        >
          {isBusy ? '...' : isOwnOrder ? 'Cancel' : isBid ? 'Sell' : 'Buy'}
        </Text>
        <Text
          style={[
            styles.orderActionSub,
            isOwnOrder && styles.orderActionTitleCancel,
            isBid && !isOwnOrder && styles.orderActionTitleOnDark,
          ]}
        >
          {order.totalPriceFc} FC
        </Text>
      </Pressable>
    </View>
  );
}

const styles = StyleSheet.create({
  pressedScale: {
    transform: [{ scale: 0.96 }],
  },
  medallionFrame: {
    width: 40,
    height: 40,
    borderRadius: 11,
    borderCurve: 'continuous',
    backgroundColor: WOOD_THEME.sheetBg,
    borderWidth: 1,
    borderColor: WOOD_THEME.imageOutline,
    alignItems: 'center',
    justifyContent: 'center',
    flexShrink: 0,
  },
  txRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 9,
    paddingVertical: 7,
    borderTopWidth: StyleSheet.hairlineWidth,
    borderTopColor: WOOD_THEME.cardBorder,
  },
  txInfoCol: {
    flex: 1,
    minWidth: 0,
    gap: 3,
  },
  txTopLine: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
  },
  txBottomLine: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
  },
  actorNameText: {
    flexShrink: 1,
    color: WOOD_THEME.inkHeading,
    fontSize: 12.5,
    fontWeight: '900',
  },
  actorKindPill: {
    borderRadius: 6,
    borderCurve: 'continuous',
    borderWidth: 1,
    paddingHorizontal: 5,
    paddingVertical: 1,
  },
  actorPillPlayer: {
    backgroundColor: WOOD_THEME.badgeGoldBg,
    borderColor: WOOD_THEME.badgeGoldBorder,
  },
  actorPillNpc: {
    backgroundColor: WOOD_THEME.badgeIceBg,
    borderColor: WOOD_THEME.badgeIceBorder,
  },
  actorPillTown: {
    backgroundColor: WOOD_THEME.cardMutedBg,
    borderColor: WOOD_THEME.cardBorder,
  },
  actorKindText: {
    fontSize: 9,
    fontWeight: '800',
  },
  actorTextPlayer: {
    color: WOOD_THEME.badgeGoldText,
  },
  actorTextNpc: {
    color: WOOD_THEME.badgeIceText,
  },
  actorTextTown: {
    color: WOOD_THEME.inkSecondary,
  },
  ageText: {
    marginLeft: 'auto',
    color: WOOD_THEME.inkMuted,
    fontSize: 10,
    fontWeight: '700',
    fontVariant: ['tabular-nums'],
  },
  sidePill: {
    borderRadius: 5,
    borderCurve: 'continuous',
    paddingHorizontal: 5,
    paddingVertical: 1,
  },
  sidePillGood: {
    backgroundColor: WOOD_THEME.cardMutedBg,
  },
  sidePillGold: {
    backgroundColor: WOOD_THEME.badgeGoldBg,
  },
  sidePillIce: {
    backgroundColor: WOOD_THEME.badgeIceBg,
  },
  sidePillDanger: {
    backgroundColor: WOOD_THEME.ctaDangerSoftBg,
  },
  sidePillText: {
    fontSize: 8.5,
    fontWeight: '900',
    letterSpacing: 0.3,
  },
  sideTextGood: {
    color: WOOD_THEME.progressGood,
  },
  sideTextGold: {
    color: WOOD_THEME.badgeGoldText,
  },
  sideTextIce: {
    color: WOOD_THEME.badgeIceText,
  },
  sideTextDanger: {
    color: WOOD_THEME.ctaDangerText,
  },
  txSummaryText: {
    flex: 1,
    color: WOOD_THEME.inkSecondary,
    fontSize: 11,
    fontWeight: '600',
  },
  txAmountCol: {
    alignItems: 'flex-end',
    justifyContent: 'center',
    gap: 1,
    flexShrink: 0,
  },
  txAmountText: {
    color: WOOD_THEME.inkPrimary,
    fontSize: 12.5,
    fontWeight: '900',
    fontVariant: ['tabular-nums'],
  },
  txSubMetaText: {
    maxWidth: 74,
    color: WOOD_THEME.inkMuted,
    fontSize: 9.5,
    fontWeight: '700',
    fontVariant: ['tabular-nums'],
  },
  bookSectionHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    borderRadius: 8,
    borderCurve: 'continuous',
    paddingHorizontal: 8,
    paddingVertical: 4,
    marginTop: 4,
    marginBottom: 2,
  },
  bookSectionHeaderBid: {
    backgroundColor: WOOD_THEME.cardMutedBg,
  },
  bookSectionHeaderAsk: {
    backgroundColor: WOOD_THEME.badgeGoldBg,
  },
  bookSectionTitle: {
    fontSize: 9.5,
    fontWeight: '900',
    letterSpacing: 0.5,
  },
  bookSectionTitleBid: {
    color: WOOD_THEME.progressGood,
  },
  bookSectionTitleAsk: {
    color: WOOD_THEME.badgeGoldText,
  },
  bookSectionTotal: {
    color: WOOD_THEME.inkHeading,
    fontSize: 10.5,
    fontWeight: '900',
    fontVariant: ['tabular-nums'],
  },
  orderRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 9,
    paddingVertical: 6,
    paddingHorizontal: 6,
    borderRadius: 11,
    borderCurve: 'continuous',
    overflow: 'hidden',
    marginBottom: 4,
    borderWidth: StyleSheet.hairlineWidth,
    borderColor: WOOD_THEME.cardBorder,
  },
  depthFill: {
    position: 'absolute',
    right: 0,
    top: 0,
    bottom: 0,
    opacity: 0.28,
  },
  depthFillBid: {
    backgroundColor: WOOD_THEME.progressTrack,
  },
  depthFillAsk: {
    backgroundColor: WOOD_THEME.badgeGoldBg,
  },
  orderInfoCol: {
    flex: 1,
    minWidth: 0,
    gap: 3,
  },
  orderItemTitle: {
    flexShrink: 1,
    color: WOOD_THEME.inkHeading,
    fontSize: 12.5,
    fontWeight: '900',
  },
  orderUnitPrice: {
    fontSize: 11.5,
    fontWeight: '900',
    fontVariant: ['tabular-nums'],
  },
  priceGood: {
    color: WOOD_THEME.progressGood,
  },
  priceGold: {
    color: WOOD_THEME.badgeGoldText,
  },
  orderPosterText: {
    flex: 1,
    color: WOOD_THEME.inkSecondary,
    fontSize: 10.5,
    fontWeight: '600',
    fontVariant: ['tabular-nums'],
  },
  orderActionBtn: {
    minWidth: 62,
    minHeight: 44,
    borderRadius: 10,
    borderCurve: 'continuous',
    borderWidth: 1.5,
    paddingHorizontal: 9,
    paddingVertical: 4,
    alignItems: 'center',
    justifyContent: 'center',
    flexShrink: 0,
  },
  orderActionAsk: {
    backgroundColor: WOOD_THEME.ctaGoldBg,
    borderColor: WOOD_THEME.ctaGoldBorder,
  },
  orderActionBid: {
    backgroundColor: WOOD_THEME.ctaGreenBg,
    borderColor: WOOD_THEME.progressGood,
  },
  orderActionCancel: {
    backgroundColor: WOOD_THEME.ctaDangerSoftBg,
    borderColor: WOOD_THEME.ctaDangerBg,
  },
  orderActionTitle: {
    color: WOOD_THEME.inkPrimary,
    fontSize: 11,
    fontWeight: '900',
  },
  orderActionTitleOnDark: {
    color: WOOD_THEME.inkOnDark,
  },
  orderActionTitleCancel: {
    color: WOOD_THEME.ctaDangerText,
  },
  orderActionSub: {
    color: WOOD_THEME.inkHeading,
    fontSize: 9.5,
    fontWeight: '800',
    fontVariant: ['tabular-nums'],
  },
  emptyWrap: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: 18,
    gap: 6,
  },
  emptyMedallion: {
    width: 48,
    height: 48,
    borderRadius: 14,
    borderCurve: 'continuous',
    backgroundColor: WOOD_THEME.sheetBg,
    borderWidth: 1,
    borderColor: WOOD_THEME.imageOutline,
    alignItems: 'center',
    justifyContent: 'center',
  },
  emptyTitle: {
    color: WOOD_THEME.inkHeading,
    fontSize: 13.5,
    fontWeight: '900',
  },
  emptyBody: {
    color: WOOD_THEME.inkMuted,
    fontSize: 11.5,
    fontWeight: '600',
    textAlign: 'center',
    lineHeight: 16,
  },
  skeletonStack: {
    gap: 8,
    paddingTop: 4,
  },
  skeletonRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    paddingVertical: 6,
  },
  skeletonMedallion: {
    width: 40,
    height: 40,
    borderRadius: 11,
    borderCurve: 'continuous',
    backgroundColor: WOOD_THEME.sheetDeepBg,
  },
  skeletonTextCol: {
    flex: 1,
    gap: 6,
  },
  skeletonTitleBar: {
    width: '62%',
    height: 11,
    borderRadius: 5,
    backgroundColor: WOOD_THEME.sheetDeepBg,
  },
  skeletonSubBar: {
    width: '84%',
    height: 9,
    borderRadius: 4,
    backgroundColor: WOOD_THEME.cardMutedBg,
  },
  skeletonBadge: {
    width: 52,
    height: 24,
    borderRadius: 8,
    backgroundColor: WOOD_THEME.sheetDeepBg,
  },
});
