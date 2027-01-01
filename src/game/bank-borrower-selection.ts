import type { CreditScoreReport } from '@/game/credit-bank';

/** The fields needed to decide whether an account belongs in the borrower list. */
export interface OpenLoanAccount {
  readonly id: string;
  readonly name: string;
  readonly loanDebtFc: number;
}

/** A villager account with the credit report needed by the bank UI. */
export interface VillagerLoanAccount extends OpenLoanAccount {
  readonly report: CreditScoreReport;
}

/**
 * Returns only accounts with an outstanding loan, highest balance first.
 * Ties are ordered by account name. The input array is never modified.
 */
export function selectOpenLoanAccounts<T extends OpenLoanAccount>(
  accounts: readonly T[]
): readonly T[] {
  const openLoans: T[] = [];

  for (const account of accounts) {
    if (account.loanDebtFc > 0) {
      openLoans.push(account);
    }
  }

  openLoans.sort((left, right) => {
    const debtDifference = right.loanDebtFc - left.loanDebtFc;

    if (debtDifference !== 0) {
      return debtDifference;
    }

    return left.name.localeCompare(right.name);
  });

  return openLoans;
}
