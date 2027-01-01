import { FlashList } from '@shopify/flash-list';
import { StyleSheet, Text, View } from 'react-native';

import {
  ValleyBankListCard,
  ValleyBankListEmptyState,
} from '@/components/town/valley-bank-list-card';
import { VALLEY_BANK_STYLES } from '@/components/town/valley-bank-styles';
import { WOOD_THEME } from '@/components/town/wood-theme';
import type { PlayerTransactionRow } from '@/game/town-history-db';

interface ValleyBankTransactionsPanelProps {
  readonly transactions: readonly PlayerTransactionRow[];
}

const EMPTY_TRANSACTIONS_MESSAGE =
  'No transactions recorded yet. Deposits, loans, and trades will ' +
  'appear here.';

function formatTxTime(ms: number): string {
  const date = new Date(ms);
  const hours = String(date.getHours()).padStart(2, '0');
  const minutes = String(date.getMinutes()).padStart(2, '0');

  return `${hours}:${minutes}`;
}

interface TransactionRowProps {
  readonly transaction: PlayerTransactionRow;
}

function TransactionRow({ transaction }: TransactionRowProps) {
  const isPositive = transaction.amountFc >= 0;

  return (
    <View style={styles.row}>
      <View style={styles.info}>
        <Text numberOfLines={1} style={styles.label}>
          {transaction.label}
        </Text>
        <Text numberOfLines={1} style={styles.sub}>
          {formatTxTime(transaction.createdAtMs)} · Balance{' '}
          {transaction.balanceAfterFc} FC
        </Text>
      </View>
      <View
        style={[
          styles.amountBadge,
          isPositive ? styles.amountPositiveBg : styles.amountNegativeBg,
        ]}
      >
        <Text
          style={[
            styles.amountText,
            isPositive ? styles.amountPositiveText : styles.amountNegativeText,
          ]}
        >
          {isPositive ? `+${transaction.amountFc}` : `${transaction.amountFc}`}{' '}
          FC
        </Text>
      </View>
    </View>
  );
}

export function ValleyBankTransactionsPanel({
  transactions,
}: ValleyBankTransactionsPanelProps) {
  const count = transactions.length;
  const countLabel = `${count} ${count === 1 ? 'record' : 'records'}`;

  return (
    <ValleyBankListCard
      headerAccessory={
        <Text style={VALLEY_BANK_STYLES.caption}>{countLabel}</Text>
      }
      title="Transactions"
    >
      {count === 0 ? (
        <ValleyBankListEmptyState message={EMPTY_TRANSACTIONS_MESSAGE} />
      ) : (
        <FlashList
          contentContainerStyle={styles.listContent}
          data={transactions}
          keyExtractor={(transaction) => transaction.id}
          renderItem={({ item }) => <TransactionRow transaction={item} />}
          showsVerticalScrollIndicator={false}
        />
      )}
    </ValleyBankListCard>
  );
}

const styles = StyleSheet.create({
  listContent: {
    paddingBottom: 6,
  },
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingVertical: 6,
    borderTopWidth: 1,
    borderTopColor: WOOD_THEME.cardBorder,
  },
  info: {
    flex: 1,
    gap: 2,
  },
  label: {
    color: WOOD_THEME.inkHeading,
    fontSize: 13,
    fontWeight: '800',
  },
  sub: {
    color: WOOD_THEME.inkSecondary,
    fontSize: 11,
    fontVariant: ['tabular-nums'],
  },
  amountBadge: {
    borderRadius: 10,
    paddingHorizontal: 10,
    paddingVertical: 5,
    borderWidth: 1,
  },
  amountPositiveBg: {
    backgroundColor: WOOD_THEME.cardMutedBg,
    borderColor: WOOD_THEME.cardBorder,
  },
  amountNegativeBg: {
    backgroundColor: WOOD_THEME.ctaDangerSoftBg,
    borderColor: WOOD_THEME.ctaDangerBg,
  },
  amountText: {
    fontSize: 11.5,
    fontWeight: '900',
    fontVariant: ['tabular-nums'],
  },
  amountPositiveText: {
    color: WOOD_THEME.progressGood,
  },
  amountNegativeText: {
    color: WOOD_THEME.ctaDangerText,
  },
});
