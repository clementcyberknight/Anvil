import { useState } from 'react';
import { ScrollView } from 'react-native';

import { ValleyBankSovereignLoanCard } from '@/components/town/valley-bank-sovereign-loan-card';
import { VALLEY_BANK_STYLES } from '@/components/town/valley-bank-styles';
import type {
  MunicipalLoanPurpose,
  TownMunicipalFinancePayload,
} from '@/lib/anvil-live-sync';

interface ValleyBankTownPanelProps {
  readonly municipalFinance: TownMunicipalFinancePayload | null;
  readonly liveConnected: boolean;
  readonly isPlayerMayor: boolean;
  readonly onBorrowTown?: (
    amountFc: number,
    purpose: MunicipalLoanPurpose
  ) => void;
  readonly onRepayTown?: (amountFc: number) => void;
}

export function ValleyBankTownPanel({
  municipalFinance,
  liveConnected,
  isPlayerMayor,
  onBorrowTown,
  onRepayTown,
}: ValleyBankTownPanelProps) {
  const [loanPurpose, setLoanPurpose] =
    useState<MunicipalLoanPurpose>('SUBSIDY_CUSHION');

  return (
    <ScrollView
      contentContainerStyle={VALLEY_BANK_STYLES.scrollBody}
      showsVerticalScrollIndicator={false}
    >
      <ValleyBankSovereignLoanCard
        isPlayerMayor={isPlayerMayor}
        liveConnected={liveConnected}
        loanPurpose={loanPurpose}
        municipalFinance={municipalFinance}
        onBorrowTown={onBorrowTown}
        onLoanPurposeChange={setLoanPurpose}
        onRepayTown={onRepayTown}
      />
    </ScrollView>
  );
}
