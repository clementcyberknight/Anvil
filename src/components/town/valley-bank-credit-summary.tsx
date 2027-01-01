import { StyleSheet, Text, View } from 'react-native';

import { VALLEY_BANK_STYLES } from '@/components/town/valley-bank-styles';
import { WOOD_THEME } from '@/components/town/wood-theme';
import type {
  CreditScoreReport,
  DynamicBankRates,
} from '@/game/credit-bank';

interface ValleyBankCreditSummaryProps {
  readonly report: CreditScoreReport;
  readonly rates: DynamicBankRates;
}

interface SummaryCellProps {
  readonly label: string;
  readonly valueFc: number;
}

function SummaryCell({ label, valueFc }: SummaryCellProps) {
  return (
    <View style={styles.summaryCell}>
      <Text style={styles.summaryLabel}>{label}</Text>
      <Text style={styles.summaryValue}>{valueFc} FC</Text>
    </View>
  );
}

export function ValleyBankCreditSummary({
  report,
  rates,
}: ValleyBankCreditSummaryProps) {
  return (
    <View style={VALLEY_BANK_STYLES.card}>
      <View style={styles.scoreRow}>
        <View>
          <Text accessibilityRole="header" style={styles.scoreLabel}>
            Credit Score
          </Text>
          <Text style={styles.scoreNumber}>{report.score}</Text>
        </View>
        <View style={VALLEY_BANK_STYLES.badge}>
          <Text style={VALLEY_BANK_STYLES.badgeText}>{report.tier}</Text>
        </View>
      </View>

      <View style={styles.summaryGrid}>
        <SummaryCell
          label="Cash"
          valueFc={report.ledger.liquidCoinsFc}
        />
        <SummaryCell
          label="Savings"
          valueFc={report.ledger.savingsFc}
        />
        <SummaryCell
          label="Bank owed"
          valueFc={report.ledger.loanDebtFc}
        />
      </View>

      <View style={styles.rateStrip}>
        <Text style={styles.rateStripMeta}>
          Base loan {rates.baseLoanAprPct}% APR · Savings{' '}
          {rates.savingsApyPct}% APY
        </Text>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  scoreRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  scoreLabel: {
    color: WOOD_THEME.inkMuted,
    fontSize: 10,
    fontWeight: '800',
    letterSpacing: 0.7,
    textTransform: 'uppercase',
  },
  scoreNumber: {
    color: WOOD_THEME.inkHeading,
    fontSize: 30,
    fontWeight: '900',
    fontVariant: ['tabular-nums'],
  },
  summaryGrid: {
    flexDirection: 'row',
    gap: 8,
  },
  summaryCell: {
    flex: 1,
    minWidth: 0,
    backgroundColor: WOOD_THEME.cardMutedBg,
    borderRadius: 10,
    padding: 8,
    gap: 2,
  },
  summaryLabel: {
    color: WOOD_THEME.inkMuted,
    fontSize: 9.5,
    fontWeight: '800',
    letterSpacing: 0.4,
    textTransform: 'uppercase',
  },
  summaryValue: {
    color: WOOD_THEME.inkPrimary,
    fontSize: 12.5,
    fontWeight: '800',
    fontVariant: ['tabular-nums'],
  },
  rateStrip: {
    marginTop: 10,
    paddingTop: 8,
    borderTopWidth: 1,
    borderTopColor: WOOD_THEME.cardBorder,
    gap: 2,
  },
  rateStripMeta: {
    color: WOOD_THEME.inkSecondary,
    fontSize: 11,
    fontWeight: '700',
    fontVariant: ['tabular-nums'],
  },
});
