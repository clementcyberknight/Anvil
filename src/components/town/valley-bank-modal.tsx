import { memo, useEffect, useMemo, useState } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';

import {
  ValleyBankAccountPanel,
  type BankAccountActions,
} from '@/components/town/valley-bank-account-panel';
import { ValleyBankBorrowersPanel } from '@/components/town/valley-bank-borrowers-panel';
import {
  ValleyBankOrderBookPanel,
  type OrderBookCancelledPayload,
  type OrderBookFulfilledPayload,
} from '@/components/town/valley-bank-order-book-panel';
import {
  BankTabBar,
  type BankTab,
  type BankTabOption,
} from '@/components/town/valley-bank-tab-bar';
import { ValleyBankTownPanel } from '@/components/town/valley-bank-town-panel';
import { ValleyBankTransactionsPanel } from '@/components/town/valley-bank-transactions-panel';
import { WOOD_THEME } from '@/components/town/wood-theme';
import {
  selectOpenLoanAccounts,
  type VillagerLoanAccount,
} from '@/game/bank-borrower-selection';
import {
  borrowPlayerBankLoan,
  depositPlayerSavings,
  getActiveDynamicBankRates,
  loadPlayerCreditReport,
  loadVillagerCreditReport,
  repayPlayerBankLoan,
  withdrawPlayerSavings,
  type BankOperationResult,
} from '@/game/credit-bank';
import type { PouchEntry } from '@/game/economy-engine';
import { loadPlayerTransactions } from '@/game/town-history-db';
import type { TownVillagerProfile } from '@/game/town-villagers';
import type {
  MunicipalLoanPurpose,
  TownMunicipalFinancePayload,
} from '@/lib/anvil-live-sync';

type BankActionKind = 'DEPOSIT' | 'WITHDRAW' | 'BORROW' | 'REPAY';

interface ValleyBankModalProps {
  readonly visible: boolean;
  readonly townId?: string;
  readonly townName?: string;
  readonly villagers: readonly TownVillagerProfile[];
  readonly playerCoins: number;
  readonly playerPouch?: readonly PouchEntry[];
  readonly liveConnected: boolean;
  readonly creditSyncVersion: number;
  readonly remoteBankError: string | null;
  readonly isPlayerMayor?: boolean;
  readonly municipalFinance?: TownMunicipalFinancePayload | null;
  readonly onBorrowTownLoan?: (
    amountFc: number,
    purpose: MunicipalLoanPurpose
  ) => boolean;
  readonly onRepayTownLoan?: (amountFc: number) => boolean;
  readonly onOrderFulfilled?: (payload: OrderBookFulfilledPayload) => void;
  readonly onOrderCancelled?: (payload: OrderBookCancelledPayload) => void;
  readonly onRequestCreditSync: () => void;
  readonly onStreamBankAction: (
    action: BankActionKind,
    amountFc: number,
    prevLiquidCoinsFc: number
  ) => boolean;
  readonly onStreamNpcBankCycle: () => boolean;
  readonly onCommitPlayerCoins: (nextCoinsFc: number, toastMsg: string) => void;
  readonly onClose: () => void;
}

/**
 * State and action orchestrator for the Valley Bank modal.
 * The You, Town, Citizens, and History views live in dedicated bank modules.
 */
export const ValleyBankModal = memo(function ValleyBankModal({
  visible,
  townId = 'town_1',
  townName = 'Frosthaven',
  villagers,
  playerCoins,
  playerPouch,
  liveConnected,
  creditSyncVersion,
  remoteBankError,
  isPlayerMayor = false,
  municipalFinance = null,
  onBorrowTownLoan,
  onRepayTownLoan,
  onOrderFulfilled,
  onOrderCancelled,
  onRequestCreditSync,
  onStreamBankAction,
  onStreamNpcBankCycle,
  onCommitPlayerCoins,
  onClose,
}: ValleyBankModalProps) {
  const [tab, setTab] = useState<BankTab>('YOU');
  const [bankError, setBankError] = useState<string | null>(null);
  const [txRefreshTick, setTxRefreshTick] = useState<number>(0);

  useEffect(() => {
    if (visible) {
      onRequestCreditSync();
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [visible]);

  const displayedError =
    bankError ??
    remoteBankError ??
    (!liveConnected
      ? 'Server connection required for Valley Bank transactions.'
      : null);

  const report = useMemo(() => {
    void creditSyncVersion;

    return loadPlayerCreditReport(playerCoins);
  }, [playerCoins, creditSyncVersion]);

  const villagerCreditRows = useMemo<readonly VillagerLoanAccount[]>(() => {
    void creditSyncVersion;

    return villagers.map((villager) => {
      const villagerReport = loadVillagerCreditReport(villager);

      return {
        id: villager.id,
        name: villager.name,
        loanDebtFc: villagerReport.ledger.loanDebtFc,
        report: villagerReport,
      };
    });
  }, [villagers, creditSyncVersion]);

  const borrowerRows = useMemo(() => {
    return selectOpenLoanAccounts(villagerCreditRows);
  }, [villagerCreditRows]);

  const dynamicRates = useMemo(() => {
    void creditSyncVersion;

    return getActiveDynamicBankRates();
  }, [creditSyncVersion]);

  const transactionRows = useMemo(() => {
    if (tab !== 'HISTORY') {
      return [];
    }

    void creditSyncVersion;
    void txRefreshTick;
    void visible;

    return loadPlayerTransactions(80);
  }, [tab, creditSyncVersion, txRefreshTick, visible]);

  const tabOptions: readonly BankTabOption[] = [
    { id: 'YOU', label: 'You' },
    { id: 'ORDER_BOOK', label: 'Book' },
    { id: 'TOWN', label: 'Town' },
    { id: 'CITIZENS', label: 'Citizens' },
    { id: 'HISTORY', label: 'History' },
  ];

  const selectTab = (nextTab: BankTab): void => {
    setTab(nextTab);

    if (nextTab === 'HISTORY') {
      setTxRefreshTick((tick) => tick + 1);
    }
  };

  const runBankMutation = (
    execute: () => BankOperationResult,
    successMsg: string,
    syncAction?: {
      readonly action: BankActionKind;
      readonly amountFc: number;
    }
  ): void => {
    if (!liveConnected) {
      setBankError('Server connection required for Valley Bank transactions.');

      return;
    }

    const res = execute();

    if (!res.ok) {
      setBankError(res.error ?? 'Bank action declined.');

      return;
    }

    setBankError(null);

    if (syncAction !== undefined) {
      const sent = onStreamBankAction(
        syncAction.action,
        syncAction.amountFc,
        playerCoins
      );

      if (!sent) {
        setBankError(
          'Could not send the bank action. Reconnect and try again.'
        );

        return;
      }

      // Wait for authoritative BANK_ACTION_ACK before mutating displayed coins.
      setTxRefreshTick((tick) => tick + 1);

      return;
    }

    onCommitPlayerCoins(res.nextLiquidCoinsFc, successMsg);
  };

  const sendBorrowTown =
    onBorrowTownLoan === undefined
      ? undefined
      : (amountFc: number, purpose: MunicipalLoanPurpose): void => {
          const sent = onBorrowTownLoan(amountFc, purpose);

          if (sent) {
            setBankError(null);

            return;
          }

          setBankError(
            'Could not send the town loan request. Reconnect and try again.'
          );
        };

  const sendRepayTown =
    onRepayTownLoan === undefined
      ? undefined
      : (amountFc: number): void => {
          const sent = onRepayTownLoan(amountFc);

          if (sent) {
            setBankError(null);

            return;
          }

          setBankError(
            'Could not send the town loan repayment. Reconnect and try again.'
          );
        };

  const accountActions: BankAccountActions = {
    deposit: (amountFc) => {
      runBankMutation(
        () => depositPlayerSavings(playerCoins, amountFc),
        `Deposited ${amountFc} FC into Bank Savings`,
        { action: 'DEPOSIT', amountFc }
      );
    },
    withdraw: (amountFc) => {
      runBankMutation(
        () => withdrawPlayerSavings(playerCoins, amountFc),
        `Withdrew ${amountFc} FC from Savings`,
        { action: 'WITHDRAW', amountFc }
      );
    },
    borrow: (amountFc) => {
      runBankMutation(
        () => borrowPlayerBankLoan(playerCoins, amountFc),
        `Borrowed ${amountFc} FC from Valley Bank`,
        { action: 'BORROW', amountFc }
      );
    },
    repay: (amountFc) => {
      const successMessage =
        amountFc === report.ledger.loanDebtFc
          ? 'Paid off Bank Loan in full!'
          : `Repaid ${amountFc} FC toward Bank Loan`;

      runBankMutation(
        () => repayPlayerBankLoan(playerCoins, amountFc),
        successMessage,
        { action: 'REPAY', amountFc }
      );
    },
  };

  const runBankCycle = (): void => {
    if (!liveConnected) {
      setBankError('Server connection required to run a bank cycle.');

      return;
    }

    if (onStreamNpcBankCycle()) {
      setBankError(null);

      return;
    }

    setBankError('Could not start a bank cycle. Reconnect and try again.');
  };

  if (!visible) {
    return null;
  }

  return (
    <View style={styles.backdrop}>
      <View accessibilityViewIsModal style={styles.sheet}>
        <View style={styles.header}>
          <View style={styles.headerTitleCol}>
            <Text style={styles.eyebrow}>VALLEY BANK & LOANS</Text>
            <Text accessibilityRole="header" style={styles.title}>
              Credit & Savings
            </Text>
          </View>
          <Pressable
            accessibilityLabel="Close Valley Bank"
            accessibilityRole="button"
            onPress={onClose}
            style={({ pressed }) => [
              styles.closeBtn,
              pressed && styles.closePressed,
            ]}
          >
            <Text style={styles.closeBtnText}>✕</Text>
          </Pressable>
        </View>

        <BankTabBar
          onSelect={selectTab}
          options={tabOptions}
          selectedTab={tab}
        />

        {displayedError !== null && (
          <View
            accessibilityLiveRegion="polite"
            accessibilityRole="alert"
            style={styles.errorBox}
          >
            <Text style={styles.errorText}>{displayedError}</Text>
          </View>
        )}

        {tab === 'YOU' ? (
          <ValleyBankAccountPanel
            actions={accountActions}
            liveConnected={liveConnected}
            playerCoins={playerCoins}
            rates={dynamicRates}
            report={report}
          />
        ) : tab === 'ORDER_BOOK' ? (
          <ValleyBankOrderBookPanel
            key={townId}
            liveConnected={liveConnected}
            onOrderCancelled={onOrderCancelled}
            onOrderFulfilled={onOrderFulfilled}
            playerCoins={playerCoins}
            playerPouch={playerPouch}
            townId={townId}
            townName={townName}
          />
        ) : tab === 'TOWN' ? (
          <ValleyBankTownPanel
            isPlayerMayor={isPlayerMayor}
            liveConnected={liveConnected}
            municipalFinance={municipalFinance}
            onBorrowTown={sendBorrowTown}
            onRepayTown={sendRepayTown}
          />
        ) : tab === 'CITIZENS' ? (
          <ValleyBankBorrowersPanel
            borrowers={borrowerRows}
            liveConnected={liveConnected}
            onRunBankCycle={runBankCycle}
          />
        ) : (
          <ValleyBankTransactionsPanel transactions={transactionRows} />
        )}
      </View>
    </View>
  );
});

const styles = StyleSheet.create({
  backdrop: {
    position: 'absolute',
    top: 0,
    right: 0,
    bottom: 0,
    left: 0,
    zIndex: 42,
    backgroundColor: WOOD_THEME.backdrop,
    justifyContent: 'center',
    alignItems: 'center',
    paddingHorizontal: 14,
    paddingVertical: 18,
  },
  sheet: {
    width: '100%',
    maxWidth: 440,
    height: '86%',
    maxHeight: '90%',
    backgroundColor: WOOD_THEME.sheetBg,
    borderRadius: 28,
    borderCurve: 'continuous',
    borderWidth: 3,
    borderColor: WOOD_THEME.sheetBorder,
    padding: 12,
    gap: 10,
    boxShadow:
      '0 4px 10px rgba(28, 16, 8, 0.18), 0 16px 36px rgba(28, 16, 8, 0.34)',
  },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  headerTitleCol: {
    gap: 2,
  },
  eyebrow: {
    color: WOOD_THEME.inkMuted,
    fontSize: 10,
    fontWeight: '800',
    letterSpacing: 0.7,
  },
  title: {
    color: WOOD_THEME.inkHeading,
    fontSize: 18,
    fontWeight: '900',
  },
  closeBtn: {
    width: 44,
    height: 44,
    borderRadius: 16,
    borderCurve: 'continuous',
    backgroundColor: WOOD_THEME.closeBg,
    alignItems: 'center',
    justifyContent: 'center',
  },
  closeBtnText: {
    color: WOOD_THEME.inkOnDark,
    fontSize: 14,
    fontWeight: '900',
  },
  closePressed: {
    transform: [{ scale: 0.96 }],
  },
  errorBox: {
    backgroundColor: WOOD_THEME.ctaDangerSoftBg,
    borderRadius: 12,
    padding: 9,
  },
  errorText: {
    color: WOOD_THEME.ctaDangerText,
    fontSize: 12,
    fontWeight: '700',
    lineHeight: 17,
  },
});
