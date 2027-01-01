import { Text, View } from 'react-native';

import { BankActionButton } from '@/components/town/valley-bank-action-button';
import { VALLEY_BANK_STYLES } from '@/components/town/valley-bank-styles';

interface ValleyBankSavingsCardProps {
  readonly savingsFc: number;
  readonly playerCoins: number;
  readonly liveConnected: boolean;
  readonly onDeposit: (amountFc: number) => void;
  readonly onWithdraw: (amountFc: number) => void;
}

export function ValleyBankSavingsCard({
  savingsFc,
  playerCoins,
  liveConnected,
  onDeposit,
  onWithdraw,
}: ValleyBankSavingsCardProps) {
  const withdrawFc = Math.min(50, savingsFc);

  return (
    <View style={VALLEY_BANK_STYLES.card}>
      <View style={VALLEY_BANK_STYLES.cardHeaderRow}>
        <Text accessibilityRole="header" style={VALLEY_BANK_STYLES.cardTitle}>
          Savings
        </Text>
        <Text style={VALLEY_BANK_STYLES.cardBalance}>{savingsFc} FC</Text>
      </View>
      <View style={VALLEY_BANK_STYLES.buttonRow}>
        <BankActionButton
          disabled={!liveConnected || playerCoins < 25}
          label="Deposit 25 FC"
          onPress={() => {
            onDeposit(25);
          }}
        />
        <BankActionButton
          disabled={!liveConnected || playerCoins < 100}
          label="Deposit 100 FC"
          onPress={() => {
            onDeposit(100);
          }}
        />
        <BankActionButton
          disabled={!liveConnected || savingsFc <= 0}
          label={withdrawFc > 0 ? `Withdraw ${withdrawFc} FC` : 'Withdraw'}
          onPress={() => {
            onWithdraw(withdrawFc);
          }}
          tone="secondary"
        />
      </View>
    </View>
  );
}
