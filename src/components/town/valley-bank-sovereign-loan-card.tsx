import { Pressable, StyleSheet, Text, View } from 'react-native';

import { BankActionButton } from '@/components/town/valley-bank-action-button';
import { VALLEY_BANK_STYLES } from '@/components/town/valley-bank-styles';
import { WOOD_THEME } from '@/components/town/wood-theme';
import type {
  MunicipalLoanPurpose,
  TownMunicipalFinancePayload,
} from '@/lib/anvil-live-sync';

interface ValleyBankSovereignLoanCardProps {
  readonly municipalFinance: TownMunicipalFinancePayload | null;
  readonly liveConnected: boolean;
  readonly isPlayerMayor: boolean;
  readonly loanPurpose: MunicipalLoanPurpose;
  readonly onLoanPurposeChange: (purpose: MunicipalLoanPurpose) => void;
  readonly onBorrowTown?: (amountFc: number, purpose: MunicipalLoanPurpose) => void;
  readonly onRepayTown?: (amountFc: number) => void;
}

export function ValleyBankSovereignLoanCard({
  municipalFinance,
  liveConnected,
  isPlayerMayor,
  loanPurpose,
  onLoanPurposeChange,
  onBorrowTown,
  onRepayTown,
}: ValleyBankSovereignLoanCardProps) {
  const debtFc = municipalFinance?.debtFc ?? 0;
  const availableCreditFc = municipalFinance?.availableCreditFc ?? 0;
  const maxLoanLimitFc = municipalFinance?.maxLoanLimitFc ?? 3600;
  const loansCleared = municipalFinance?.loansCleared ?? 0;

  const canBorrowTown = (amountFc: number): boolean => {
    if (
      !liveConnected ||
      municipalFinance === null ||
      municipalFinance.inBankReceivership
    ) {
      return false;
    }

    return municipalFinance.availableCreditFc >= amountFc;
  };

  const creditSummary =
    municipalFinance === null
      ? 'Sovereign credit is syncing…'
      : [
          `Score ${municipalFinance.score}/850`,
          `Debt ${debtFc} FC`,
          `Available ${availableCreditFc} / ${maxLoanLimitFc} FC`,
          `Cleared ${loansCleared}`,
        ].join(' · ');

  const receivershipNote =
    municipalFinance?.inBankReceivership === true
      ? municipalFinance.receivershipNote ??
        'VALLEY BANK RECEIVERSHIP: Bank controls town revenue, taxes, and ' +
          `subsidies until ${municipalFinance.debtFc} FC defaulted debt is repaid.`
      : null;

  return (
    <View style={VALLEY_BANK_STYLES.card}>
      <View style={VALLEY_BANK_STYLES.cardHeaderRow}>
        <Text accessibilityRole="header" style={VALLEY_BANK_STYLES.cardTitle}>
          Sovereign Loan
        </Text>
        <View style={VALLEY_BANK_STYLES.badge}>
          <Text style={VALLEY_BANK_STYLES.badgeText}>
            {municipalFinance !== null
              ? `${municipalFinance.rating} · ${municipalFinance.aprPct}% APR`
              : 'Syncing…'}
          </Text>
        </View>
      </View>
      <Text style={VALLEY_BANK_STYLES.cardMeta}>{creditSummary}</Text>

      {receivershipNote !== null && (
        <View style={styles.inlineAlert}>
          <Text style={styles.inlineAlertText}>{receivershipNote}</Text>
        </View>
      )}

      {isPlayerMayor ? (
        <>
          <View style={styles.purposeBlock}>
            <Text style={styles.fieldLabel}>Loan Purpose</Text>
            <View style={VALLEY_BANK_STYLES.buttonRow}>
              <Pressable
                accessibilityRole="button"
                accessibilityState={{
                  selected: loanPurpose === 'PUBLIC_PROJECT',
                }}
                onPress={() => {
                  onLoanPurposeChange('PUBLIC_PROJECT');
                }}
                style={({ pressed }) => [
                  styles.purposeButton,
                  loanPurpose === 'PUBLIC_PROJECT' &&
                    styles.purposeButtonActive,
                  pressed && VALLEY_BANK_STYLES.pressed,
                ]}
              >
                <Text style={styles.purposeButtonText}>Public Project</Text>
              </Pressable>
              <Pressable
                accessibilityRole="button"
                accessibilityState={{
                  selected: loanPurpose === 'SUBSIDY_CUSHION',
                }}
                onPress={() => {
                  onLoanPurposeChange('SUBSIDY_CUSHION');
                }}
                style={({ pressed }) => [
                  styles.purposeButton,
                  loanPurpose === 'SUBSIDY_CUSHION' &&
                    styles.purposeButtonActive,
                  pressed && VALLEY_BANK_STYLES.pressed,
                ]}
              >
                <Text style={styles.purposeButtonText}>Subsidy Cushion</Text>
              </Pressable>
            </View>
          </View>

          {onBorrowTown !== undefined && (
            <View style={VALLEY_BANK_STYLES.buttonRow}>
              <BankActionButton
                disabled={!canBorrowTown(300)}
                label="Borrow 300 FC"
                onPress={() => {
                  onBorrowTown(300, loanPurpose);
                }}
                tone="gold"
              />
              <BankActionButton
                disabled={!canBorrowTown(900)}
                label="Borrow 900 FC"
                onPress={() => {
                  onBorrowTown(900, loanPurpose);
                }}
                tone="gold"
              />
              <BankActionButton
                disabled={!canBorrowTown(1800)}
                label="Borrow 1800 FC"
                onPress={() => {
                  onBorrowTown(1800, loanPurpose);
                }}
                tone="gold"
              />
            </View>
          )}

          {onRepayTown !== undefined && debtFc > 0 && (
            <View style={VALLEY_BANK_STYLES.buttonRow}>
              <BankActionButton
                disabled={!liveConnected || debtFc < 300}
                label="Repay 300 FC"
                onPress={() => {
                  onRepayTown(300);
                }}
                tone="green"
              />
              <BankActionButton
                disabled={!liveConnected || debtFc < 900}
                label="Repay 900 FC"
                onPress={() => {
                  onRepayTown(900);
                }}
                tone="green"
              />
              <BankActionButton
                disabled={!liveConnected}
                label="Repay All"
                onPress={() => {
                  onRepayTown(debtFc);
                }}
                tone="green"
              />
            </View>
          )}
        </>
      ) : (
        <Text style={VALLEY_BANK_STYLES.caption}>
          Only the sitting Town Mayor can manage Town loans.
        </Text>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  inlineAlert: {
    backgroundColor: WOOD_THEME.ctaDangerSoftBg,
    borderRadius: 10,
    padding: 8,
  },
  inlineAlertText: {
    color: WOOD_THEME.ctaDangerText,
    fontSize: 12,
    fontWeight: '700',
    lineHeight: 17,
  },
  purposeBlock: {
    gap: 5,
  },
  fieldLabel: {
    color: WOOD_THEME.inkMuted,
    fontSize: 10,
    fontWeight: '800',
    letterSpacing: 0.6,
    textTransform: 'uppercase',
  },
  purposeButton: {
    flex: 1,
    minHeight: 44,
    backgroundColor: WOOD_THEME.ctaWoodSoftBg,
    borderWidth: 1,
    borderColor: WOOD_THEME.cardBorder,
    borderRadius: 11,
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: 8,
    paddingVertical: 6,
  },
  purposeButtonActive: {
    backgroundColor: WOOD_THEME.tabActiveBg,
    borderWidth: 1.5,
    borderColor: WOOD_THEME.tabActiveBorder,
  },
  purposeButtonText: {
    color: WOOD_THEME.inkPrimary,
    fontSize: 12,
    fontWeight: '800',
    textAlign: 'center',
  },
});
