import { describe, expect, test } from 'bun:test';

import {
  selectOpenLoanAccounts,
  type OpenLoanAccount,
} from '@/game/bank-borrower-selection';

interface TestAccount extends OpenLoanAccount {
  readonly marker: string;
}

function makeAccount(
  id: string,
  name: string,
  loanDebtFc: number,
  marker: string
): TestAccount {
  return { id, name, loanDebtFc, marker };
}

describe('selectOpenLoanAccounts', () => {
  test('returns only accounts with an outstanding loan', () => {
    const accounts: readonly TestAccount[] = [
      makeAccount('npc_1', 'No Loan', 0, 'no-loan'),
      makeAccount('npc_2', 'Small Loan', 45, 'small-loan'),
      makeAccount('npc_3', 'Large Loan', 220, 'large-loan'),
    ];

    const selected = selectOpenLoanAccounts(accounts);

    expect(selected.map((account) => account.id)).toEqual(['npc_3', 'npc_2']);
    expect(selected.every((account) => account.marker !== 'no-loan')).toBe(
      true
    );
  });

  test('sorts by the largest amount owed, then by name', () => {
    const accounts: readonly TestAccount[] = [
      makeAccount('npc_1', 'Zara', 90, 'zara'),
      makeAccount('npc_2', 'Amara', 90, 'amara'),
      makeAccount('npc_3', 'Milo', 240, 'milo'),
    ];

    const selected = selectOpenLoanAccounts(accounts);

    expect(selected.map((account) => account.id)).toEqual([
      'npc_3',
      'npc_2',
      'npc_1',
    ]);
  });

  test('returns an empty list and leaves the input untouched', () => {
    const accounts: readonly TestAccount[] = [
      makeAccount('npc_1', 'No Loan', 0, 'no-loan'),
    ];

    const selected = selectOpenLoanAccounts(accounts);

    expect(selected).toEqual([]);
    expect(accounts.map((account) => account.id)).toEqual(['npc_1']);
  });
});
