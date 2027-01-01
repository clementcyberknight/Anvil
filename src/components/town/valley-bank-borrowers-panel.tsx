import { FlashList } from '@shopify/flash-list';
import { Pressable, StyleSheet, Text, View } from 'react-native';

import {
  ValleyBankListCard,
  ValleyBankListEmptyState,
} from '@/components/town/valley-bank-list-card';
import { VALLEY_BANK_STYLES } from '@/components/town/valley-bank-styles';
import type { VillagerLoanAccount } from '@/game/bank-borrower-selection';
import { WOOD_THEME } from '@/components/town/wood-theme';

interface ValleyBankBorrowersPanelProps {
  readonly borrowers: readonly VillagerLoanAccount[];
  readonly liveConnected: boolean;
  readonly onRunBankCycle: () => void;
}

interface BorrowerRowProps {
  readonly account: VillagerLoanAccount;
}

function BorrowerRow({ account }: BorrowerRowProps) {
  const report = account.report;

  return (
    <View style={styles.borrowerRow}>
      <View style={styles.borrowerHeaderRow}>
        <Text numberOfLines={1} style={styles.borrowerName}>
          {account.name}
        </Text>
        <View style={styles.loanBadge}>
          <Text style={styles.loanBadgeLabel}>Owed</Text>
          <Text style={styles.loanBadgeValue}>{account.loanDebtFc} FC</Text>
        </View>
      </View>
      <Text style={styles.borrowerMeta}>
        {report.tier} · {report.score}/850 · {report.interestRatePct}% APR
      </Text>
      <Text style={styles.borrowerMeta}>
        Savings {report.ledger.savingsFc} FC · Wallet{' '}
        {report.ledger.liquidCoinsFc} FC · Available{' '}
        {report.availableCreditFc} FC
      </Text>
    </View>
  );
}

export function ValleyBankBorrowersPanel({
  borrowers,
  liveConnected,
  onRunBankCycle,
}: ValleyBankBorrowersPanelProps) {
  const headerAction = (
    <Pressable
      accessibilityLabel="Run NPC Bank Cycle"
      accessibilityRole="button"
      accessibilityState={{ disabled: !liveConnected }}
      disabled={!liveConnected}
      onPress={onRunBankCycle}
      style={({ pressed }) => [
        styles.runCycleButton,
        !liveConnected && VALLEY_BANK_STYLES.disabled,
        pressed && liveConnected && VALLEY_BANK_STYLES.pressed,
      ]}
    >
      <Text style={styles.runCycleButtonText}>
        {liveConnected ? 'Run Bank Cycle' : 'Server Required'}
      </Text>
    </Pressable>
  );

  return (
    <ValleyBankListCard
      caption="Only citizens with an open loan are shown."
      headerAccessory={headerAction}
      title={`Citizen Loans (${borrowers.length})`}
    >
      {borrowers.length === 0 ? (
        <ValleyBankListEmptyState message="No citizens have an open loan right now." />
      ) : (
        <FlashList
          contentContainerStyle={styles.listContent}
          data={borrowers}
          keyExtractor={(account) => account.id}
          renderItem={({ item }) => <BorrowerRow account={item} />}
          showsVerticalScrollIndicator={false}
        />
      )}
    </ValleyBankListCard>
  );
}

const styles = StyleSheet.create({
  runCycleButton: {
    minHeight: 44,
    backgroundColor: WOOD_THEME.ctaWoodSoftBg,
    borderRadius: 10,
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: 12,
  },
  runCycleButtonText: {
    color: WOOD_THEME.inkPrimary,
    fontSize: 11,
    fontWeight: '800',
    textAlign: 'center',
  },
  listContent: {
    paddingBottom: 6,
  },
  borrowerRow: {
    gap: 3,
    paddingVertical: 8,
    borderTopWidth: 1,
    borderTopColor: WOOD_THEME.cardBorder,
  },
  borrowerHeaderRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 8,
  },
  borrowerName: {
    flex: 1,
    color: WOOD_THEME.inkHeading,
    fontSize: 13.5,
    fontWeight: '800',
  },
  borrowerMeta: {
    color: WOOD_THEME.inkSecondary,
    fontSize: 11,
    lineHeight: 16,
    fontVariant: ['tabular-nums'],
  },
  loanBadge: {
    alignItems: 'flex-end',
    backgroundColor: WOOD_THEME.badgeGoldBg,
    borderWidth: 1,
    borderColor: WOOD_THEME.badgeGoldBorder,
    borderRadius: 10,
    paddingHorizontal: 9,
    paddingVertical: 4,
  },
  loanBadgeLabel: {
    color: WOOD_THEME.inkSecondary,
    fontSize: 8.5,
    fontWeight: '800',
    letterSpacing: 0.4,
    textTransform: 'uppercase',
  },
  loanBadgeValue: {
    color: WOOD_THEME.badgeGoldText,
    fontSize: 13,
    fontWeight: '900',
    fontVariant: ['tabular-nums'],
  },
});
