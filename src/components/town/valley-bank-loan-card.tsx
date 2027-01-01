import { Text, View } from 'react-native';

import { BankActionButton } from '@/components/town/valley-bank-action-button';
import { VALLEY_BANK_STYLES } from '@/components/town/valley-bank-styles';
import type { CreditScoreReport } from '@/game/credit-bank';

interface ValleyBankLoanCardProps {
  readonly report: CreditScoreReport;
  readonly playerCoins: number;
  readonly liveConnected: boolean;
  readonly onBorrow: (amountFc: number) => void;
  readonly onRepay: (amountFc: number) => void;
}

export function ValleyBankLoanCard({
  report,
  playerCoins,
  liveConnected,
  onBorrow,
  onRepay,
}: ValleyBankLoanCardProps) {
  const loanDebtFc = report.ledger.loanDebtFc;
  const repayFc = Math.min(25, loanDebtFc);

  return (
    <View style={VALLEY_BANK_STYLES.card}>
      <View style={VALLEY_BANK_STYLES.cardHeaderRow}>
        <Text accessibilityRole="header" style={VALLEY_BANK_STYLES.cardTitle}>
          Bank Loan
        </Text>
        <Text style={VALLEY_BANK_STYLES.cardBalance}>
          {report.availableCreditFc} FC available
        </Text>
      </View>
      <Text style={VALLEY_BANK_STYLES.cardMeta}>
        Owed {loanDebtFc} FC · Limit {report.maxLoanLimitFc} FC ·{' '}
        {report.interestRatePct}% APR
      </Text>
      <View style={VALLEY_BANK_STYLES.buttonRow}>
        <BankActionButton
          disabled={!liveConnected || report.availableCreditFc < 50}
          label="Borrow 50 FC"
          onPress={() => {
            onBorrow(50);
          }}
          tone="gold"
        />
        <BankActionButton
          disabled={!liveConnected || report.availableCreditFc < 150}
          label="Borrow 150 FC"
          onPress={() => {
            onBorrow(150);
          }}
          tone="gold"
        />
      </View>

      {loanDebtFc > 0 && (
        <View style={VALLEY_BANK_STYLES.buttonRow}>
          <BankActionButton
            disabled={!liveConnected || playerCoins < repayFc}
            label={`Repay ${repayFc} FC`}
            onPress={() => {
              onRepay(repayFc);
            }}
            tone="green"
          />
          <BankActionButton
            disabled={!liveConnected || playerCoins < loanDebtFc}
            label={`Pay Off (${loanDebtFc} FC)`}
            onPress={() => {
              onRepay(loanDebtFc);
            }}
            tone="green"
          />
        </View>
      )}
    </View>
  );
}
