import { FlashList } from '@shopify/flash-list';
import { memo, useEffect, useMemo, useState } from 'react';
import {
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  View,
} from 'react-native';

import { WOOD_THEME } from '@/components/town/wood-theme';
import {
  borrowPlayerBankLoan,
  depositPlayerSavings,
  getActiveDynamicBankRates,
  loadPlayerCreditReport,
  loadVillagerCreditReport,
  repayPlayerBankLoan,
  withdrawPlayerSavings,
} from '@/game/credit-bank';
import {
  loadPlayerTransactions,
} from '@/game/town-history-db';
import type { TownVillagerProfile } from '@/game/town-villagers';
import type {
  MunicipalLoanPurpose,
  TownMunicipalFinancePayload,
} from '@/lib/anvil-live-sync';

interface ValleyBankModalProps {
  readonly visible: boolean;
  readonly villagers: readonly TownVillagerProfile[];
  readonly playerCoins: number;
  readonly liveConnected: boolean;
  readonly creditSyncVersion: number;
  readonly remoteBankError: string | null;
  readonly isPlayerMayor?: boolean;
  readonly municipalFinance?: TownMunicipalFinancePayload | null;
  readonly onBorrowTownLoan?: (
    amountFc: number,
    purpose: MunicipalLoanPurpose
  ) => void;
  readonly onRepayTownLoan?: (amountFc: number) => void;
  readonly onRequestCreditSync: () => void;
  readonly onStreamBankAction: (
    action: 'DEPOSIT' | 'WITHDRAW' | 'BORROW' | 'REPAY',
    amountFc: number,
    prevLiquidCoinsFc: number
  ) => void;
  readonly onStreamNpcBankCycle: () => boolean;
  readonly onCommitPlayerCoins: (nextCoinsFc: number, toastMsg: string) => void;
  readonly onClose: () => void;
}

type BankTab = 'YOUR_CREDIT' | 'CITIZEN_SCORES' | 'TRANSACTIONS';

function formatTxTime(ms: number): string {
  const d = new Date(ms);
  const hh = String(d.getHours()).padStart(2, '0');
  const mm = String(d.getMinutes()).padStart(2, '0');

  return `${hh}:${mm}`;
}

export const ValleyBankModal = memo(function ValleyBankModal({
  visible,
  villagers,
  playerCoins,
  liveConnected,
  creditSyncVersion,
  remoteBankError,
  isPlayerMayor = false,
  municipalFinance = null,
  onBorrowTownLoan,
  onRepayTownLoan,
  onRequestCreditSync,
  onStreamBankAction,
  onStreamNpcBankCycle,
  onCommitPlayerCoins,
  onClose,
}: ValleyBankModalProps) {
  const [tab, setTab] = useState<BankTab>('YOUR_CREDIT');
  const [bankError, setBankError] = useState<string | null>(null);

  const [loanPurpose, setLoanPurpose] =
    useState<MunicipalLoanPurpose>('SUBSIDY_CUSHION');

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

  const villagerCreditRows = useMemo(() => {
    if (tab !== 'CITIZEN_SCORES') {
      return [];
    }

    void creditSyncVersion;

    return villagers.map((vil) => ({
      vil,
      report: loadVillagerCreditReport(vil),
    }));
  }, [tab, villagers, creditSyncVersion]);

  const dynamicRates = useMemo(() => {
    void creditSyncVersion;

    return getActiveDynamicBankRates();
  }, [creditSyncVersion]);

  const [txRefreshTick, setTxRefreshTick] = useState<number>(0);

  const transactionRows = useMemo(() => {
    if (tab !== 'TRANSACTIONS') {
      return [];
    }

    void creditSyncVersion;
    void txRefreshTick;
    void visible;

    return loadPlayerTransactions(80);
  }, [tab, creditSyncVersion, txRefreshTick, visible]);

  const { ledger } = report;

  const runBankMutation = (
    execute: () => {
      readonly ok: boolean;
      readonly error: string | null;
      readonly nextLiquidCoinsFc: number;
    },
    successMsg: string,
    syncAction?: {
      readonly action: 'DEPOSIT' | 'WITHDRAW' | 'BORROW' | 'REPAY';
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
      // Wait for authoritative BANK_ACTION_ACK before mutating displayed coins (zero ghost balances on decline)
      onStreamBankAction(
        syncAction.action,
        syncAction.amountFc,
        playerCoins
      );
      setTxRefreshTick((t) => t + 1);

      return;
    }

    onCommitPlayerCoins(res.nextLiquidCoinsFc, successMsg);
  };

  if (!visible) {
    return null;
  }

  return (
    <View style={styles.backdrop}>
      <View style={styles.sheet}>
          <View style={styles.header}>
            <View style={styles.headerTitleCol}>
              <Text style={styles.eyebrow}>VALLEY BANK & LOANS</Text>
              <Text style={styles.title}>Credit & Savings</Text>
            </View>
            <Pressable
              accessibilityRole="button"
              accessibilityLabel="Close Valley Bank"
              onPress={onClose}
              style={styles.closeBtn}
            >
              <Text style={styles.closeBtnText}>✕</Text>
            </Pressable>
          </View>

          <View style={styles.tabRow}>
            <Pressable
              onPress={() => {
                setTab('YOUR_CREDIT');
              }}
              style={[
                styles.tabPill,
                tab === 'YOUR_CREDIT' && styles.tabPillActive,
              ]}
            >
              <Text
                style={[
                  styles.tabPillText,
                  tab === 'YOUR_CREDIT' && styles.tabPillTextActive,
                ]}
              >
                Your Account
              </Text>
            </Pressable>
            <Pressable
              onPress={() => {
                setTab('CITIZEN_SCORES');
              }}
              style={[
                styles.tabPill,
                tab === 'CITIZEN_SCORES' && styles.tabPillActive,
              ]}
            >
              <Text
                style={[
                  styles.tabPillText,
                  tab === 'CITIZEN_SCORES' && styles.tabPillTextActive,
                ]}
              >
                Citizen ({villagers.length})
              </Text>
            </Pressable>
            <Pressable
              onPress={() => {
                setTab('TRANSACTIONS');
                setTxRefreshTick((t) => t + 1);
              }}
              style={[
                styles.tabPill,
                tab === 'TRANSACTIONS' && styles.tabPillActive,
              ]}
            >
              <Text
                style={[
                  styles.tabPillText,
                  tab === 'TRANSACTIONS' && styles.tabPillTextActive,
                ]}
              >
                Transactions
              </Text>
            </Pressable>
          </View>

          {displayedError !== null && (
            <View style={styles.errorBox}>
              <Text style={styles.errorText}>{displayedError}</Text>
            </View>
          )}

          {tab === 'YOUR_CREDIT' ? (
            <ScrollView
              showsVerticalScrollIndicator={false}
              contentContainerStyle={styles.scrollBody}
            >
              <>
                <View style={styles.scoreHeroCard}>
                  <View style={styles.scoreRow}>
                    <View>
                      <Text style={styles.scoreLabel}>CREDIT SCORE</Text>
                      <Text style={styles.scoreNumber}>{report.score}</Text>
                    </View>
                    <View style={styles.tierBadge}>
                      <Text style={styles.tierBadgeText}>
                        {report.tier} · {report.interestRatePct}% APR
                      </Text>
                    </View>
                  </View>

                  <View style={styles.factorGrid}>
                    <View style={styles.factorCell}>
                      <Text style={styles.factorTitle}>SAVING</Text>
                      <Text style={styles.factorVal}>{ledger.savingsFc} FC</Text>
                    </View>
                    <View style={styles.factorCell}>
                      <Text style={styles.factorTitle}>EARNED</Text>
                      <Text style={styles.factorVal}>
                        {ledger.totalEarnedFc} FC
                      </Text>
                    </View>
                    <View style={styles.factorCell}>
                      <Text style={styles.factorTitle}>SPENT</Text>
                      <Text style={styles.factorVal}>
                        {ledger.totalSpentFc} FC
                      </Text>
                    </View>
                  </View>

                  <View style={styles.rateStrip}>
                    <Text style={styles.rateStripTitle}>
                      DYNAMIC MARKET RATES ·{' '}
                      {dynamicRates.regime.replace('_', ' ')}
                    </Text>
                    <Text style={styles.rateStripMeta}>
                      Base Loan {dynamicRates.baseLoanAprPct}% APR · Savings{' '}
                      {dynamicRates.savingsApyPct}% APY
                    </Text>
                  </View>
                </View>

                <View style={styles.card}>
                  <Text style={styles.sectionLabel}>
                    SAVINGS VAULT ({ledger.savingsFc} FC SAVED)
                  </Text>
                  <Text style={styles.hintText}>
                    Saving coins in the Bank raises your credit score and
                    unlocks larger, lower-interest loans.
                  </Text>
                  <View style={styles.btnRow}>
                    <Pressable
                      disabled={!liveConnected || playerCoins < 25}
                      onPress={() => {
                        runBankMutation(
                          () => depositPlayerSavings(playerCoins, 25),
                          'Deposited 25 FC into Bank Savings',
                          { action: 'DEPOSIT', amountFc: 25 }
                        );
                      }}
                      style={[
                        styles.primaryBtn,
                        (!liveConnected || playerCoins < 25) &&
                          styles.btnDisabled,
                      ]}
                    >
                      <Text style={styles.primaryBtnText}>Save +25 FC</Text>
                    </Pressable>
                    <Pressable
                      disabled={!liveConnected || playerCoins < 100}
                      onPress={() => {
                        runBankMutation(
                          () => depositPlayerSavings(playerCoins, 100),
                          'Deposited 100 FC into Bank Savings',
                          { action: 'DEPOSIT', amountFc: 100 }
                        );
                      }}
                      style={[
                        styles.primaryBtn,
                        (!liveConnected || playerCoins < 100) &&
                          styles.btnDisabled,
                      ]}
                    >
                      <Text style={styles.primaryBtnText}>Save +100 FC</Text>
                    </Pressable>
                    <Pressable
                      disabled={!liveConnected || ledger.savingsFc <= 0}
                      onPress={() => {
                        const amt = Math.min(50, ledger.savingsFc);

                        runBankMutation(
                          () => withdrawPlayerSavings(playerCoins, amt),
                          `Withdrew ${amt} FC from Savings`,
                          { action: 'WITHDRAW', amountFc: amt }
                        );
                      }}
                      style={[
                        styles.secondaryBtn,
                        (!liveConnected || ledger.savingsFc <= 0) &&
                          styles.btnDisabled,
                      ]}
                    >
                      <Text style={styles.secondaryBtnText}>Withdraw</Text>
                    </Pressable>
                  </View>
                </View>

                <View style={styles.card}>
                  <Text style={styles.sectionLabel}>
                    BANK LOANS · LIMIT {report.maxLoanLimitFc} FC (OWED{' '}
                    {ledger.loanDebtFc} FC)
                  </Text>
                  <Text style={styles.hintText}>
                    Available to borrow: {report.availableCreditFc} FC. Repaying
                    loans boosts your credit score!
                  </Text>
                  <View style={styles.btnRow}>
                    <Pressable
                      disabled={!liveConnected || report.availableCreditFc < 50}
                      onPress={() => {
                        runBankMutation(
                          () => borrowPlayerBankLoan(playerCoins, 50),
                          'Borrowed 50 FC from Valley Bank',
                          { action: 'BORROW', amountFc: 50 }
                        );
                      }}
                      style={[
                        styles.goldBtn,
                        (!liveConnected || report.availableCreditFc < 50) &&
                          styles.btnDisabled,
                      ]}
                    >
                      <Text style={styles.goldBtnText}>Borrow 50 FC</Text>
                    </Pressable>
                    <Pressable
                      disabled={!liveConnected || report.availableCreditFc < 150}
                      onPress={() => {
                        runBankMutation(
                          () => borrowPlayerBankLoan(playerCoins, 150),
                          'Borrowed 150 FC from Valley Bank',
                          { action: 'BORROW', amountFc: 150 }
                        );
                      }}
                      style={[
                        styles.goldBtn,
                        (!liveConnected || report.availableCreditFc < 150) &&
                          styles.btnDisabled,
                      ]}
                    >
                      <Text style={styles.goldBtnText}>Borrow 150 FC</Text>
                    </Pressable>
                  </View>

                  {ledger.loanDebtFc > 0 && (
                    <View style={styles.btnRow}>
                      <Pressable
                        disabled={
                          !liveConnected ||
                          playerCoins < Math.min(25, ledger.loanDebtFc)
                        }
                        onPress={() => {
                          const pay = Math.min(25, ledger.loanDebtFc);

                          runBankMutation(
                            () => repayPlayerBankLoan(playerCoins, pay),
                            `Repaid ${pay} FC toward Bank Loan`,
                            { action: 'REPAY', amountFc: pay }
                          );
                        }}
                        style={[
                          styles.greenBtn,
                          (!liveConnected ||
                            playerCoins < Math.min(25, ledger.loanDebtFc)) &&
                            styles.btnDisabled,
                        ]}
                      >
                        <Text style={styles.primaryBtnText}>Repay 25 FC</Text>
                      </Pressable>
                      <Pressable
                        disabled={
                          !liveConnected || playerCoins < ledger.loanDebtFc
                        }
                        onPress={() => {
                          runBankMutation(
                            () =>
                              repayPlayerBankLoan(
                                playerCoins,
                                ledger.loanDebtFc
                              ),
                            'Paid off Bank Loan in full!',
                            { action: 'REPAY', amountFc: ledger.loanDebtFc }
                          );
                        }}
                        style={[
                          styles.greenBtn,
                          (!liveConnected ||
                            playerCoins < ledger.loanDebtFc) &&
                            styles.btnDisabled,
                        ]}
                      >
                        <Text style={styles.primaryBtnText}>
                          Pay Off ({ledger.loanDebtFc} FC)
                        </Text>
                      </Pressable>
                    </View>
                  )}
                </View>

                <View style={styles.card}>
                  <Text style={styles.sectionLabel}>
                    SOVEREIGN CREDIT & MUNICIPAL BANK LOANS
                  </Text>
                  <Text style={styles.hintText}>
                    Rating:{' '}
                    {municipalFinance !== null
                      ? `${municipalFinance.rating} (${municipalFinance.score}/850) · ${municipalFinance.aprPct}% APR`
                      : 'Syncing sovereign rating…'}
                  </Text>
                  <Text style={styles.hintText}>
                    Active Debt: {municipalFinance?.debtFc ?? 0} FC · Available
                    Credit: {municipalFinance?.availableCreditFc ?? 0} /{' '}
                    {municipalFinance?.maxLoanLimitFc ?? 3600} FC · Loans
                    Cleared: {municipalFinance?.loansCleared ?? 0}
                  </Text>

                  {municipalFinance?.inBankReceivership === true && (
                    <Text style={styles.errorText}>
                      {municipalFinance.receivershipNote ??
                        `VALLEY BANK RECEIVERSHIP: Bank controls town revenue, taxes, and subsidies until ${municipalFinance.debtFc} FC defaulted debt is repaid.`}
                    </Text>
                  )}

                  {isPlayerMayor ? (
                    <>
                      <View style={styles.btnRow}>
                        <Pressable
                          onPress={() => {
                            setLoanPurpose('PUBLIC_PROJECT');
                          }}
                          style={[
                            styles.secondaryBtn,
                            loanPurpose === 'PUBLIC_PROJECT' &&
                              styles.purposeBtnActive,
                          ]}
                        >
                          <Text style={styles.secondaryBtnText}>Project</Text>
                        </Pressable>
                        <Pressable
                          onPress={() => {
                            setLoanPurpose('SUBSIDY_CUSHION');
                          }}
                          style={[
                            styles.secondaryBtn,
                            loanPurpose === 'SUBSIDY_CUSHION' &&
                              styles.purposeBtnActive,
                          ]}
                        >
                          <Text style={styles.secondaryBtnText}>Subsidies</Text>
                        </Pressable>
                      </View>

                      {onBorrowTownLoan !== undefined && (
                        <View style={styles.btnRow}>
                          <Pressable
                            disabled={
                              !liveConnected ||
                              municipalFinance?.inBankReceivership === true ||
                              (municipalFinance !== null &&
                                municipalFinance.availableCreditFc < 300)
                            }
                            onPress={() => {
                              onBorrowTownLoan(300, loanPurpose);
                            }}
                            style={[
                              styles.goldBtn,
                              (!liveConnected ||
                                municipalFinance?.inBankReceivership === true ||
                                (municipalFinance !== null &&
                                  municipalFinance.availableCreditFc < 300)) &&
                                styles.btnDisabled,
                            ]}
                          >
                            <Text style={styles.goldBtnText}>Borrow 300</Text>
                          </Pressable>
                          <Pressable
                            disabled={
                              !liveConnected ||
                              municipalFinance?.inBankReceivership === true ||
                              (municipalFinance !== null &&
                                municipalFinance.availableCreditFc < 900)
                            }
                            onPress={() => {
                              onBorrowTownLoan(900, loanPurpose);
                            }}
                            style={[
                              styles.goldBtn,
                              (!liveConnected ||
                                municipalFinance?.inBankReceivership === true ||
                                (municipalFinance !== null &&
                                  municipalFinance.availableCreditFc < 900)) &&
                                styles.btnDisabled,
                            ]}
                          >
                            <Text style={styles.goldBtnText}>Borrow 900</Text>
                          </Pressable>
                          <Pressable
                            disabled={
                              !liveConnected ||
                              municipalFinance?.inBankReceivership === true ||
                              (municipalFinance !== null &&
                                municipalFinance.availableCreditFc < 1800)
                            }
                            onPress={() => {
                              onBorrowTownLoan(1800, loanPurpose);
                            }}
                            style={[
                              styles.goldBtn,
                              (!liveConnected ||
                                municipalFinance?.inBankReceivership === true ||
                                (municipalFinance !== null &&
                                  municipalFinance.availableCreditFc < 1800)) &&
                                styles.btnDisabled,
                            ]}
                          >
                            <Text style={styles.goldBtnText}>Borrow 1800</Text>
                          </Pressable>
                        </View>
                      )}

                      {onRepayTownLoan !== undefined &&
                        (municipalFinance?.debtFc ?? 0) > 0 && (
                          <View style={styles.btnRow}>
                            <Pressable
                              disabled={!liveConnected}
                              onPress={() => {
                                onRepayTownLoan(300);
                              }}
                              style={[
                                styles.greenBtn,
                                !liveConnected && styles.btnDisabled,
                              ]}
                            >
                              <Text style={styles.primaryBtnText}>
                                Repay 300
                              </Text>
                            </Pressable>
                            <Pressable
                              disabled={!liveConnected}
                              onPress={() => {
                                onRepayTownLoan(900);
                              }}
                              style={[
                                styles.greenBtn,
                                !liveConnected && styles.btnDisabled,
                              ]}
                            >
                              <Text style={styles.primaryBtnText}>
                                Repay 900
                              </Text>
                            </Pressable>
                            <Pressable
                              disabled={!liveConnected}
                              onPress={() => {
                                onRepayTownLoan(municipalFinance?.debtFc ?? 0);
                              }}
                              style={[
                                styles.greenBtn,
                                !liveConnected && styles.btnDisabled,
                              ]}
                            >
                              <Text style={styles.primaryBtnText}>
                                Repay All
                              </Text>
                            </Pressable>
                          </View>
                        )}
                    </>
                  ) : (
                    <Text style={styles.hintText}>
                      Only the sitting Town Mayor can draw or repay Municipal
                      Treasury loans.
                    </Text>
                  )}
                </View>
              </>
            </ScrollView>
          ) : tab === 'CITIZEN_SCORES' ? (
            <View style={styles.citizenListContainer}>
              <View style={styles.citizenHeaderRow}>
                <Text style={styles.sectionLabel}>
                  VILLAGER CREDIT & BANK LOANS
                </Text>
                <Pressable
                  accessibilityRole="button"
                  accessibilityLabel="Run NPC Bank Cycle"
                  disabled={!liveConnected}
                  onPress={() => {
                    if (!liveConnected) {
                      setBankError(
                        'Server connection required to run a bank cycle.'
                      );

                      return;
                    }

                    onStreamNpcBankCycle();
                  }}
                  style={[
                    styles.miniActionBtn,
                    !liveConnected && styles.btnDisabled,
                  ]}
                >
                  <Text style={styles.miniActionText}>
                    {liveConnected ? 'Run Bank Cycle' : 'Server Required'}
                  </Text>
                </Pressable>
              </View>

              <View style={styles.citizenListWrap}>
                <FlashList
                  data={villagerCreditRows}
                  keyExtractor={(item) => item.vil.id}
                  showsVerticalScrollIndicator={false}
                  contentContainerStyle={styles.citizenListContent}
                  renderItem={({ item: { vil, report: vRep } }) => (
                    <View style={styles.citizenRow}>
                      <View style={styles.citizenInfo}>
                        <Text style={styles.citizenName} numberOfLines={1}>
                          {vil.name}
                        </Text>
                        <Text style={styles.citizenSub} numberOfLines={1}>
                          Saved {vRep.ledger.savingsFc} FC · Wallet{' '}
                          {vRep.ledger.liquidCoinsFc} FC
                          {vRep.ledger.loanDebtFc > 0
                            ? ` · Loan ${vRep.ledger.loanDebtFc} FC`
                            : ''}
                        </Text>
                      </View>
                      <View style={styles.citizenScoreBadge}>
                        <Text style={styles.citizenScoreText}>
                          {vRep.score} · {vRep.tier}
                        </Text>
                      </View>
                    </View>
                  )}
                />
              </View>
            </View>
          ) : (
            <View style={styles.citizenListContainer}>
              <View style={styles.citizenHeaderRow}>
                <Text style={styles.sectionLabel}>
                  FINANCIAL TRANSACTIONS ({transactionRows.length})
                </Text>
              </View>

              {transactionRows.length === 0 ? (
                <View style={styles.txEmptyBox}>
                  <Text style={styles.txEmptyText}>
                    No transactions recorded yet. Deposits, loans, and trades will appear here.
                  </Text>
                </View>
              ) : (
                <View style={styles.citizenListWrap}>
                  <FlashList
                    data={transactionRows}
                    keyExtractor={(item) => item.id}
                    showsVerticalScrollIndicator={false}
                    contentContainerStyle={styles.citizenListContent}
                    renderItem={({ item: tx }) => {
                      const isPositive = tx.amountFc >= 0;

                      return (
                        <View style={styles.citizenRow}>
                          <View style={styles.citizenInfo}>
                            <Text style={styles.citizenName} numberOfLines={1}>
                              {tx.label}
                            </Text>
                            <Text style={styles.citizenSub} numberOfLines={1}>
                              {formatTxTime(tx.createdAtMs)} · Balance{' '}
                              {tx.balanceAfterFc} FC
                            </Text>
                          </View>
                          <View
                            style={[
                              styles.txAmtBadge,
                              isPositive
                                ? styles.txAmtBadgePos
                                : styles.txAmtBadgeNeg,
                            ]}
                          >
                            <Text
                              style={[
                                styles.txAmtText,
                                isPositive
                                  ? styles.txAmtTextPos
                                  : styles.txAmtTextNeg,
                              ]}
                            >
                              {isPositive ? `+${tx.amountFc}` : `${tx.amountFc}`} FC
                            </Text>
                          </View>
                        </View>
                      );
                    }}
                  />
                </View>
              )}
            </View>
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
    padding: 16,
  },
  sheet: {
    width: '100%',
    maxWidth: 440,
    maxHeight: '86%',
    backgroundColor: WOOD_THEME.sheetBg,
    borderRadius: 24,
    borderWidth: 3,
    borderColor: WOOD_THEME.sheetBorder,
    padding: 16,
    gap: 11,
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
    width: 38,
    height: 38,
    borderRadius: 11,
    backgroundColor: WOOD_THEME.closeBg,
    alignItems: 'center',
    justifyContent: 'center',
  },
  closeBtnText: {
    color: '#FFFFFF',
    fontSize: 14,
    fontWeight: '900',
  },
  tabRow: {
    flexDirection: 'row',
    backgroundColor: WOOD_THEME.sheetDeepBg,
    borderRadius: 12,
    padding: 4,
    gap: 4,
  },
  tabPill: {
    flex: 1,
    minHeight: 38,
    borderRadius: 9,
    alignItems: 'center',
    justifyContent: 'center',
  },
  tabPillActive: {
    backgroundColor: WOOD_THEME.tabActiveBg,
    borderWidth: 1.5,
    borderColor: WOOD_THEME.tabActiveBorder,
  },
  tabPillText: {
    color: WOOD_THEME.inkSecondary,
    fontSize: 12,
    fontWeight: '800',
  },
  tabPillTextActive: {
    color: WOOD_THEME.inkPrimary,
  },
  errorBox: {
    backgroundColor: WOOD_THEME.ctaDangerSoftBg,
    borderRadius: 12,
    padding: 10,
  },
  errorText: {
    color: WOOD_THEME.ctaDangerText,
    fontSize: 12,
    fontWeight: '700',
  },
  scrollBody: {
    gap: 11,
    paddingBottom: 6,
  },
  scoreHeroCard: {
    backgroundColor: WOOD_THEME.cardBg,
    borderRadius: 16,
    borderWidth: 1.5,
    borderColor: WOOD_THEME.cardBorder,
    padding: 13,
    gap: 10,
  },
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
  },
  scoreNumber: {
    color: WOOD_THEME.inkHeading,
    fontSize: 30,
    fontWeight: '900',
  },
  tierBadge: {
    backgroundColor: WOOD_THEME.badgeGoldBg,
    borderWidth: 1,
    borderColor: WOOD_THEME.badgeGoldBorder,
    borderRadius: 999,
    paddingHorizontal: 11,
    paddingVertical: 5,
  },
  tierBadgeText: {
    color: WOOD_THEME.badgeGoldText,
    fontSize: 11.5,
    fontWeight: '800',
  },
  factorGrid: {
    flexDirection: 'row',
    gap: 8,
  },
  factorCell: {
    flex: 1,
    backgroundColor: WOOD_THEME.cardMutedBg,
    borderRadius: 10,
    padding: 8,
    gap: 2,
  },
  factorTitle: {
    color: WOOD_THEME.inkMuted,
    fontSize: 9.5,
    fontWeight: '800',
  },
  factorVal: {
    color: WOOD_THEME.inkPrimary,
    fontSize: 12.5,
    fontWeight: '800',
  },
  card: {
    backgroundColor: WOOD_THEME.cardBg,
    borderRadius: 16,
    borderWidth: 1.5,
    borderColor: WOOD_THEME.cardBorder,
    padding: 13,
    gap: 9,
  },
  sectionLabel: {
    color: WOOD_THEME.inkMuted,
    fontSize: 10,
    fontWeight: '800',
    letterSpacing: 0.6,
  },
  hintText: {
    color: WOOD_THEME.inkSecondary,
    fontSize: 12,
    lineHeight: 17,
  },
  btnRow: {
    flexDirection: 'row',
    gap: 7,
  },
  primaryBtn: {
    flex: 1,
    minHeight: 42,
    backgroundColor: WOOD_THEME.ctaWoodBg,
    borderRadius: 11,
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: 8,
  },
  primaryBtnText: {
    color: WOOD_THEME.inkOnDark,
    fontSize: 12,
    fontWeight: '800',
  },
  secondaryBtn: {
    flex: 1,
    minHeight: 42,
    backgroundColor: WOOD_THEME.ctaWoodSoftBg,
    borderWidth: 1,
    borderColor: WOOD_THEME.cardBorder,
    borderRadius: 11,
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: 8,
  },
  purposeBtnActive: {
    backgroundColor: WOOD_THEME.tabActiveBg,
    borderWidth: 1.5,
    borderColor: WOOD_THEME.tabActiveBorder,
  },
  secondaryBtnText: {
    color: WOOD_THEME.inkPrimary,
    fontSize: 12,
    fontWeight: '800',
  },
  goldBtn: {
    flex: 1,
    minHeight: 42,
    backgroundColor: WOOD_THEME.ctaGoldBg,
    borderRadius: 11,
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: 8,
  },
  goldBtnText: {
    color: WOOD_THEME.inkPrimary,
    fontSize: 12,
    fontWeight: '800',
  },
  greenBtn: {
    flex: 1,
    minHeight: 42,
    backgroundColor: WOOD_THEME.ctaGreenBg,
    borderRadius: 11,
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: 8,
  },
  btnDisabled: {
    opacity: 0.45,
  },
  citizenHeaderRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 8,
  },
  citizenListContainer: {
    backgroundColor: WOOD_THEME.cardBg,
    borderRadius: 16,
    borderWidth: 1,
    borderColor: WOOD_THEME.cardBorder,
    padding: 12,
    gap: 10,
    height: 390,
  },
  citizenListWrap: {
    flex: 1,
  },
  citizenListContent: {
    paddingBottom: 6,
  },
  miniActionBtn: {
    backgroundColor: WOOD_THEME.ctaWoodSoftBg,
    borderRadius: 8,
    paddingHorizontal: 9,
    paddingVertical: 5,
  },
  miniActionText: {
    color: WOOD_THEME.inkPrimary,
    fontSize: 11,
    fontWeight: '800',
  },
  citizenRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingVertical: 6,
    borderTopWidth: 1,
    borderTopColor: WOOD_THEME.cardBorder,
  },
  citizenInfo: {
    flex: 1,
    gap: 2,
  },
  citizenName: {
    color: WOOD_THEME.inkHeading,
    fontSize: 13,
    fontWeight: '800',
  },
  citizenSub: {
    color: WOOD_THEME.inkSecondary,
    fontSize: 11,
  },
  citizenScoreBadge: {
    backgroundColor: WOOD_THEME.cardMutedBg,
    borderRadius: 999,
    paddingHorizontal: 10,
    paddingVertical: 4,
  },
  citizenScoreText: {
    color: WOOD_THEME.inkPrimary,
    fontSize: 11,
    fontWeight: '800',
  },
  rateStrip: {
    marginTop: 10,
    paddingTop: 8,
    borderTopWidth: 1,
    borderTopColor: WOOD_THEME.cardBorder,
    gap: 2,
  },
  rateStripTitle: {
    color: WOOD_THEME.inkHeading,
    fontSize: 10,
    fontWeight: '900',
    letterSpacing: 0.6,
  },
  rateStripMeta: {
    color: WOOD_THEME.inkSecondary,
    fontSize: 11,
    fontWeight: '700',
  },
  txEmptyBox: {
    paddingVertical: 28,
    paddingHorizontal: 14,
    alignItems: 'center',
  },
  txEmptyText: {
    color: WOOD_THEME.inkMuted,
    fontSize: 12.5,
    fontWeight: '600',
    textAlign: 'center',
    lineHeight: 18,
  },
  txAmtBadge: {
    borderRadius: 10,
    paddingHorizontal: 10,
    paddingVertical: 5,
    borderWidth: 1,
  },
  txAmtBadgePos: {
    backgroundColor: '#ECFDF5',
    borderColor: '#6EE7B7',
  },
  txAmtBadgeNeg: {
    backgroundColor: '#FEF2F2',
    borderColor: '#FCA5A5',
  },
  txAmtText: {
    fontSize: 11.5,
    fontWeight: '900',
  },
  txAmtTextPos: {
    color: '#047857',
  },
  txAmtTextNeg: {
    color: '#B91C1C',
  },
});
