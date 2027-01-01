import { ScrollView } from 'react-native';

import { ValleyBankCreditSummary } from '@/components/town/valley-bank-credit-summary';
import { ValleyBankLoanCard } from '@/components/town/valley-bank-loan-card';
import { ValleyBankSavingsCard } from '@/components/town/valley-bank-savings-card';
import { VALLEY_BANK_STYLES } from '@/components/town/valley-bank-styles';
import type {
  CreditScoreReport,
  DynamicBankRates,
} from '@/game/credit-bank';

/** Action boundary between the account views and the modal controller. */
export interface BankAccountActions {
  readonly deposit: (amountFc: number) => void;
  readonly withdraw: (amountFc: number) => void;
  readonly borrow: (amountFc: number) => void;
  readonly repay: (amountFc: number) => void;
}

interface ValleyBankAccountPanelProps {
  readonly report: CreditScoreReport;
  readonly rates: DynamicBankRates;
  readonly playerCoins: number;
  readonly liveConnected: boolean;
  readonly actions: BankAccountActions;
}

export function ValleyBankAccountPanel({
  report,
  rates,
  playerCoins,
  liveConnected,
  actions,
}: ValleyBankAccountPanelProps) {
  return (
    <ScrollView
      contentContainerStyle={VALLEY_BANK_STYLES.scrollBody}
      showsVerticalScrollIndicator={false}
    >
      <ValleyBankCreditSummary report={report} rates={rates} />
      <ValleyBankSavingsCard
        liveConnected={liveConnected}
        onDeposit={actions.deposit}
        onWithdraw={actions.withdraw}
        playerCoins={playerCoins}
        savingsFc={report.ledger.savingsFc}
      />
      <ValleyBankLoanCard
        liveConnected={liveConnected}
        onBorrow={actions.borrow}
        onRepay={actions.repay}
        playerCoins={playerCoins}
        report={report}
      />
    </ScrollView>
  );
}
