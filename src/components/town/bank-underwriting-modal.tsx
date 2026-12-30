import { Image } from 'expo-image';
import * as Haptics from 'expo-haptics';
import { useEffect, useState } from 'react';
import {
  ActivityIndicator,
  Modal,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  View,
} from 'react-native';

import {
  AtlasIconSprite,
  VillagerSpritePortrait,
} from '@/components/town/atlas-sprite';
import { WOOD_THEME } from '@/components/town/wood-theme';
import { VILLAGER_ROLE_ROW } from '@/game/villager-atlas';
import type { TownMunicipalFinancePayload } from '@/lib/anvil-live-sync';
import {
  type BankLoanApplicant,
  fetchBankUnderwriteRpc,
  submitBankUnderwriteRpc,
} from '@/lib/sync/occupation-minigames-sync';

const BANK_STATION_ART = require('@/assets/work-counter/compiled/station-bank.webp');

export type UnderwriteRiskLevel = BankLoanApplicant['riskLevel'];

export type UnderwriteDecision = 'APPROVE' | 'COUNTER_50' | 'DENY';

export type BankLoanApplicantView = BankLoanApplicant;

interface BadgeColorSet {
  readonly bg: string;
  readonly border: string;
  readonly text: string;
}

export interface BankUnderwritingModalProps {
  readonly visible: boolean;
  readonly buildingTitle?: string;
  readonly onCoinsUpdated?: (liquidCoinsFc: number) => void;
  readonly onFinanceUpdated?: (
    treasuryFc?: number,
    municipalFinance?: TownMunicipalFinancePayload | null,
  ) => void;
  readonly onToast?: (msg: string) => void;
  readonly onClose: () => void;
}

function resolveRiskBadgeColors(risk: UnderwriteRiskLevel): BadgeColorSet {
  switch (risk) {
    case 'LOW': {
      return { bg: '#DCFCE7', border: '#16A34A', text: '#166534' };
    }

    case 'MEDIUM': {
      return { bg: '#FEF3C7', border: '#D97706', text: '#92400E' };
    }

    case 'HIGH': {
      return { bg: '#FEE2E2', border: '#DC2626', text: '#991B1B' };
    }
  }
}

function resolveRoleRow(role: string): number {
  const normalized = role.trim().toLowerCase();

  switch (normalized) {
    case 'hero': {
      return VILLAGER_ROLE_ROW.hero;
    }

    case 'mayor': {
      return VILLAGER_ROLE_ROW.mayor;
    }

    case 'builder': {
      return VILLAGER_ROLE_ROW.builder;
    }

    case 'baker': {
      return VILLAGER_ROLE_ROW.baker;
    }

    case 'blacksmith': {
      return VILLAGER_ROLE_ROW.blacksmith;
    }

    case 'lumberjack': {
      return VILLAGER_ROLE_ROW.lumberjack;
    }

    case 'farmer': {
      return VILLAGER_ROLE_ROW.farmer;
    }

    case 'rancher': {
      return VILLAGER_ROLE_ROW.rancher;
    }

    case 'miller': {
      return VILLAGER_ROLE_ROW.miller;
    }

    case 'angler': {
      return VILLAGER_ROLE_ROW.angler;
    }

    case 'banker': {
      return VILLAGER_ROLE_ROW.banker;
    }

    case 'landlord': {
      return VILLAGER_ROLE_ROW.landlord;
    }

    case 'police':
    case 'guard': {
      return VILLAGER_ROLE_ROW.police;
    }

    case 'criminal':
    case 'outlaw': {
      return VILLAGER_ROLE_ROW.criminal;
    }

    case 'priest': {
      return VILLAGER_ROLE_ROW.priest;
    }

    case 'unemployed': {
      return VILLAGER_ROLE_ROW.unemployed;
    }

    case 'miner': {
      return VILLAGER_ROLE_ROW.miner;
    }

    case 'shieldguard': {
      return VILLAGER_ROLE_ROW.shieldguard;
    }

    case 'archer': {
      return VILLAGER_ROLE_ROW.archer;
    }

    case 'ram': {
      return VILLAGER_ROLE_ROW.ram;
    }

    case 'apothecary': {
      return VILLAGER_ROLE_ROW.apothecary;
    }

    case 'doctor': {
      return VILLAGER_ROLE_ROW.doctor;
    }

    default: {
      return VILLAGER_ROLE_ROW.citizen;
    }
  }
}

export function BankUnderwritingModal({
  visible,
  buildingTitle = 'Valley Bank Loan Desk',
  onCoinsUpdated,
  onFinanceUpdated,
  onToast,
  onClose,
}: BankUnderwritingModalProps) {
  const [applicants, setApplicants] = useState<
    readonly BankLoanApplicantView[]
  >([]);

  const [bankReserveFc, setBankReserveFc] = useState<number>(0);
  const [loading, setLoading] = useState(true);
  const [busyNpcId, setBusyNpcId] = useState<string | null>(null);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [statusBanner, setStatusBanner] = useState<string | null>(null);
  const [reloadNonce, setReloadNonce] = useState(0);

  useEffect(() => {
    if (!visible) {
      return;
    }

    let cancelled = false;

    void (async () => {
      await Promise.resolve();

      if (cancelled) {
        return;
      }

      setLoading(true);
      setErrorMsg(null);
      setStatusBanner(null);

      const res = await fetchBankUnderwriteRpc();

      if (cancelled) {
        return;
      }

      setLoading(false);

      if (!res.ok) {
        setErrorMsg(res.error ?? 'Could not load loan underwriting queue.');

        return;
      }

      setApplicants(res.applicants ?? []);

      if (res.bankReserveFc !== undefined) {
        setBankReserveFc(Math.max(0, Math.round(res.bankReserveFc)));
      }
    })();

    return () => {
      cancelled = true;
    };
  }, [visible, reloadNonce]);

  const handleDecision = async (
    applicant: BankLoanApplicantView,
    decision: UnderwriteDecision,
  ) => {
    if (busyNpcId !== null) {
      return;
    }

    setBusyNpcId(applicant.npcId);
    setErrorMsg(null);
    setStatusBanner(null);
    void Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);

    const halfFc = Math.max(1, Math.round(applicant.requestedFc / 2));

    const res =
      decision === 'DENY'
        ? await submitBankUnderwriteRpc(applicant.npcId, 'DENY')
        : decision === 'COUNTER_50'
          ? await submitBankUnderwriteRpc(applicant.npcId, 'COUNTER', halfFc)
          : await submitBankUnderwriteRpc(
              applicant.npcId,
              'APPROVE',
              applicant.requestedFc,
            );

    setBusyNpcId(null);

    if (!res.ok) {
      setErrorMsg(res.error ?? 'Underwriting decision failed.');

      return;
    }

    setApplicants(res.applicants);
    setBankReserveFc(Math.max(0, Math.round(res.bankReserveFc)));

    if (res.liquidCoinsFc !== undefined && onCoinsUpdated !== undefined) {
      onCoinsUpdated(Math.max(0, Math.round(res.liquidCoinsFc)));
    }

    if (res.treasuryFc !== undefined || res.municipalFinance !== undefined) {
      onFinanceUpdated?.(res.treasuryFc, res.municipalFinance);
    }

    const earned = Math.round(res.earnedFc ?? 0);

    const actionWord =
      decision === 'APPROVE'
        ? 'Approved'
        : decision === 'COUNTER_50'
          ? 'Countered (50%)'
          : 'Denied';

    const message =
      res.summary ??
      `${actionWord} ${applicant.name}'s loan (+${earned} FC fee).`;

    setStatusBanner(message);
    onToast?.(message);
    void Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);
  };

  return (
    <Modal
      visible={visible}
      transparent
      animationType="slide"
      onRequestClose={onClose}
    >
      <View style={styles.backdrop}>
        <View style={styles.sheet}>
          <View style={styles.header}>
            <View style={styles.headerLeft}>
              <AtlasIconSprite iconKey="frostCoin" size={30} />
              <View style={styles.flexOne}>
                <Text style={styles.title}>{buildingTitle}</Text>
                <Text style={styles.subtitle}>
                  Review NPC creditworthiness and balance reserve risk
                </Text>
              </View>
            </View>

            <Pressable
              accessibilityRole="button"
              accessibilityLabel="Close Loan Underwriting"
              onPress={onClose}
              style={styles.closeBtn}
              hitSlop={8}
            >
              <Text style={styles.closeBtnText}>X</Text>
            </Pressable>
          </View>

          <Image
            source={BANK_STATION_ART}
            cachePolicy="memory-disk"
            contentFit="cover"
            style={styles.stationBanner}
          />

          <View style={styles.reserveCard}>
            <View style={styles.reserveLeft}>
              <AtlasIconSprite iconKey="goldIngot" size={24} />
              <View>
                <Text style={styles.reserveLabel}>LIVE BANK RESERVE</Text>
                <Text style={styles.reserveValue}>
                  {bankReserveFc.toLocaleString()} FC
                </Text>
              </View>
            </View>

            <Pressable
              accessibilityRole="button"
              accessibilityLabel="Refresh applicants"
              onPress={() => {
                setReloadNonce((n) => n + 1);
              }}
              style={styles.miniRefreshBtn}
            >
              <Text style={styles.miniRefreshText}>Refresh</Text>
            </Pressable>
          </View>

          {statusBanner !== null && (
            <View style={styles.statusBanner}>
              <Text style={styles.statusBannerText}>{statusBanner}</Text>
            </View>
          )}

          {errorMsg !== null && (
            <View style={styles.errorBanner}>
              <Text style={styles.errorBannerText}>{errorMsg}</Text>
              <Pressable
                accessibilityRole="button"
                accessibilityLabel="Retry loading loan applicants"
                onPress={() => {
                  setReloadNonce((n) => n + 1);
                }}
                style={styles.retryBtn}
              >
                <Text style={styles.retryBtnText}>Retry</Text>
              </Pressable>
            </View>
          )}

          <ScrollView
            style={styles.scrollFrame}
            contentContainerStyle={styles.scrollBody}
            showsVerticalScrollIndicator={false}
          >
            {loading ? (
              <View style={styles.centeredState}>
                <ActivityIndicator size="small" color={WOOD_THEME.inkHeading} />
                <Text style={styles.stateText}>
                  Pulling credit reports from the ledger...
                </Text>
              </View>
            ) : applicants.length === 0 ? (
              <View style={styles.centeredState}>
                <AtlasIconSprite iconKey="goldIngot" size={38} />
                <Text style={styles.emptyTitle}>No Pending Applications</Text>
                <Text style={styles.stateText}>
                  All queued villager loan requests have been underwritten.
                </Text>
              </View>
            ) : (
              applicants.map((applicant) => {
                const riskColors = resolveRiskBadgeColors(applicant.riskLevel);
                const isBusy = busyNpcId === applicant.npcId;
                const halfFc = Math.round(applicant.requestedFc / 2);

                const canApprove =
                  bankReserveFc >= applicant.requestedFc && busyNpcId === null;

                const canCounter =
                  bankReserveFc >= halfFc && busyNpcId === null;

                return (
                  <View key={applicant.npcId} style={styles.applicantCard}>
                    <View style={styles.topRow}>
                      <View style={styles.portraitWrap}>
                        <VillagerSpritePortrait
                          roleRow={resolveRoleRow(applicant.role)}
                          size={44}
                        />
                      </View>

                      <View style={styles.flexOne}>
                        <View style={styles.nameRow}>
                          <Text style={styles.applicantName} numberOfLines={1}>
                            {applicant.name}
                          </Text>
                          <View
                            style={[
                              styles.riskBadge,
                              {
                                backgroundColor: riskColors.bg,
                                borderColor: riskColors.border,
                              },
                            ]}
                          >
                            <Text
                              style={[
                                styles.riskText,
                                { color: riskColors.text },
                              ]}
                            >
                              {applicant.riskLevel} RISK
                            </Text>
                          </View>
                        </View>

                        <Text style={styles.roleText}>
                          {applicant.role} · Score {applicant.creditScore} (
                          {applicant.tier})
                        </Text>
                      </View>
                    </View>

                    <View style={styles.metricsGrid}>
                      <View style={styles.metricCell}>
                        <Text style={styles.metricLabel}>Coins</Text>
                        <Text style={styles.metricVal}>
                          {Math.round(applicant.coins)} FC
                        </Text>
                      </View>

                      <View style={styles.metricCell}>
                        <Text style={styles.metricLabel}>Debt</Text>
                        <Text style={styles.metricVal}>
                          {Math.round(applicant.loanDebtFc)} FC
                        </Text>
                      </View>

                      <View style={styles.metricCell}>
                        <Text style={styles.metricLabel}>Assets</Text>
                        <Text style={styles.metricVal}>
                          {applicant.ownedAssetsCount}
                        </Text>
                      </View>

                      <View style={styles.metricCell}>
                        <Text style={styles.metricLabel}>Requested</Text>
                        <Text style={styles.metricValHighlight}>
                          {Math.round(applicant.requestedFc)} FC
                        </Text>
                      </View>

                      <View style={styles.metricCell}>
                        <Text style={styles.metricLabel}>APR</Text>
                        <Text style={styles.metricVal}>
                          {applicant.aprPct}%
                        </Text>
                      </View>

                      <View style={styles.metricCell}>
                        <Text style={styles.metricLabel}>Limit</Text>
                        <Text style={styles.metricVal}>
                          {Math.round(applicant.maxLoanLimitFc)} FC
                        </Text>
                      </View>
                    </View>

                    <View style={styles.actionRow}>
                      <Pressable
                        accessibilityRole="button"
                        accessibilityLabel={`Approve ${applicant.name}`}
                        disabled={!canApprove}
                        onPress={() => {
                          void handleDecision(applicant, 'APPROVE');
                        }}
                        style={({ pressed }) => [
                          styles.decisionBtn,
                          styles.approveBtn,
                          !canApprove && styles.btnDisabled,
                          pressed && styles.pressed,
                        ]}
                      >
                        <Text style={styles.decisionTextLight}>
                          {isBusy ? 'Saving...' : 'Approve'}
                        </Text>
                      </Pressable>

                      <Pressable
                        accessibilityRole="button"
                        accessibilityLabel={`Counter ${applicant.name} at 50 percent`}
                        disabled={!canCounter}
                        onPress={() => {
                          void handleDecision(applicant, 'COUNTER_50');
                        }}
                        style={({ pressed }) => [
                          styles.decisionBtn,
                          styles.counterBtn,
                          !canCounter && styles.btnDisabled,
                          pressed && styles.pressed,
                        ]}
                      >
                        <Text style={styles.decisionTextDark}>
                          Counter (50%)
                        </Text>
                      </Pressable>

                      <Pressable
                        accessibilityRole="button"
                        accessibilityLabel={`Deny ${applicant.name}`}
                        disabled={busyNpcId !== null}
                        onPress={() => {
                          void handleDecision(applicant, 'DENY');
                        }}
                        style={({ pressed }) => [
                          styles.decisionBtn,
                          styles.denyBtn,
                          busyNpcId !== null && styles.btnDisabled,
                          pressed && styles.pressed,
                        ]}
                      >
                        <Text style={styles.decisionTextDanger}>Deny</Text>
                      </Pressable>
                    </View>
                  </View>
                );
              })
            )}
          </ScrollView>
        </View>
      </View>
    </Modal>
  );
}

const styles = StyleSheet.create({
  backdrop: {
    flex: 1,
    backgroundColor: WOOD_THEME.backdrop,
    justifyContent: 'flex-end',
  },
  sheet: {
    backgroundColor: WOOD_THEME.sheetBg,
    borderTopLeftRadius: 24,
    borderTopRightRadius: 24,
    borderTopWidth: 3,
    borderLeftWidth: 2,
    borderRightWidth: 2,
    borderColor: WOOD_THEME.sheetBorder,
    paddingHorizontal: 16,
    paddingTop: 14,
    paddingBottom: 24,
    maxHeight: '86%',
  },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 10,
    marginBottom: 12,
  },
  headerLeft: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
  },
  flexOne: {
    flex: 1,
  },
  title: {
    fontSize: 18,
    fontWeight: '800',
    color: WOOD_THEME.inkPrimary,
  },
  subtitle: {
    fontSize: 12,
    color: WOOD_THEME.inkSecondary,
    marginTop: 2,
  },
  closeBtn: {
    width: 44,
    height: 44,
    borderRadius: 22,
    backgroundColor: WOOD_THEME.closeBg,
    alignItems: 'center',
    justifyContent: 'center',
  },
  closeBtnText: {
    color: WOOD_THEME.inkOnDark,
    fontSize: 15,
    fontWeight: '800',
  },
  reserveCard: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    backgroundColor: WOOD_THEME.cardHighlightBg,
    borderWidth: 1.5,
    borderColor: WOOD_THEME.sheetInnerBorder,
    borderRadius: 14,
    paddingHorizontal: 12,
    paddingVertical: 10,
    marginBottom: 12,
  },
  reserveLeft: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
  },
  reserveLabel: {
    fontSize: 10,
    fontWeight: '800',
    color: WOOD_THEME.inkSecondary,
    letterSpacing: 0.6,
  },
  reserveValue: {
    fontSize: 20,
    fontWeight: '900',
    color: WOOD_THEME.inkPrimary,
  },
  miniRefreshBtn: {
    minHeight: 40,
    paddingHorizontal: 12,
    borderRadius: 10,
    backgroundColor: WOOD_THEME.ctaWoodSoftBg,
    borderWidth: 1,
    borderColor: WOOD_THEME.cardBorder,
    alignItems: 'center',
    justifyContent: 'center',
  },
  miniRefreshText: {
    fontSize: 12,
    fontWeight: '800',
    color: WOOD_THEME.inkHeading,
  },
  statusBanner: {
    backgroundColor: '#DCFCE7',
    borderWidth: 1,
    borderColor: '#16A34A',
    borderRadius: 12,
    paddingHorizontal: 12,
    paddingVertical: 8,
    marginBottom: 10,
  },
  statusBannerText: {
    color: '#166534',
    fontSize: 12,
    fontWeight: '700',
  },
  errorBanner: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 10,
    backgroundColor: WOOD_THEME.ctaDangerSoftBg,
    borderWidth: 1,
    borderColor: WOOD_THEME.ctaDangerBg,
    borderRadius: 12,
    paddingHorizontal: 12,
    paddingVertical: 8,
    marginBottom: 10,
  },
  errorBannerText: {
    flex: 1,
    color: WOOD_THEME.ctaDangerText,
    fontSize: 12,
    fontWeight: '700',
  },
  retryBtn: {
    minHeight: 36,
    paddingHorizontal: 12,
    borderRadius: 8,
    backgroundColor: WOOD_THEME.ctaDangerBg,
    alignItems: 'center',
    justifyContent: 'center',
  },
  retryBtnText: {
    color: WOOD_THEME.inkOnDark,
    fontSize: 12,
    fontWeight: '700',
  },
  scrollFrame: {
    maxHeight: 440,
  },
  scrollBody: {
    gap: 12,
    paddingBottom: 12,
  },
  centeredState: {
    alignItems: 'center',
    justifyContent: 'center',
    paddingVertical: 28,
    paddingHorizontal: 16,
    backgroundColor: WOOD_THEME.cardBg,
    borderRadius: 16,
    borderWidth: 1,
    borderColor: WOOD_THEME.cardBorder,
    gap: 8,
  },
  emptyTitle: {
    fontSize: 15,
    fontWeight: '800',
    color: WOOD_THEME.inkHeading,
  },
  stateText: {
    fontSize: 13,
    color: WOOD_THEME.inkSecondary,
    textAlign: 'center',
  },
  applicantCard: {
    backgroundColor: WOOD_THEME.cardBg,
    borderRadius: 16,
    borderWidth: 1.5,
    borderColor: WOOD_THEME.cardBorder,
    padding: 12,
    gap: 10,
  },
  topRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
  },
  portraitWrap: {
    width: 50,
    height: 50,
    borderRadius: 14,
    backgroundColor: WOOD_THEME.cardMutedBg,
    borderWidth: 1,
    borderColor: WOOD_THEME.cardBorder,
    alignItems: 'center',
    justifyContent: 'center',
  },
  nameRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 8,
  },
  applicantName: {
    flex: 1,
    fontSize: 15,
    fontWeight: '800',
    color: WOOD_THEME.inkPrimary,
  },
  riskBadge: {
    borderWidth: 1,
    borderRadius: 999,
    paddingHorizontal: 8,
    paddingVertical: 3,
  },
  riskText: {
    fontSize: 10,
    fontWeight: '800',
    letterSpacing: 0.4,
  },
  roleText: {
    fontSize: 12,
    color: WOOD_THEME.inkSecondary,
    marginTop: 3,
    textTransform: 'capitalize',
  },
  metricsGrid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 6,
  },
  metricCell: {
    width: '31.5%',
    backgroundColor: WOOD_THEME.cardMutedBg,
    borderRadius: 10,
    paddingVertical: 6,
    paddingHorizontal: 8,
  },
  metricLabel: {
    fontSize: 10,
    fontWeight: '700',
    color: WOOD_THEME.inkMuted,
  },
  metricVal: {
    fontSize: 12,
    fontWeight: '800',
    color: WOOD_THEME.inkPrimary,
    marginTop: 1,
  },
  metricValHighlight: {
    fontSize: 12,
    fontWeight: '900',
    color: WOOD_THEME.ctaGoldBorder,
    marginTop: 1,
  },
  actionRow: {
    flexDirection: 'row',
    gap: 8,
  },
  decisionBtn: {
    flex: 1,
    minHeight: 44,
    borderRadius: 12,
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: 8,
    borderWidth: 1.5,
  },
  approveBtn: {
    backgroundColor: WOOD_THEME.ctaGreenBg,
    borderColor: '#166534',
  },
  counterBtn: {
    backgroundColor: WOOD_THEME.ctaGoldBg,
    borderColor: WOOD_THEME.ctaGoldBorder,
  },
  denyBtn: {
    backgroundColor: WOOD_THEME.ctaDangerSoftBg,
    borderColor: WOOD_THEME.ctaDangerBg,
  },
  decisionTextLight: {
    fontSize: 12,
    fontWeight: '800',
    color: WOOD_THEME.inkOnDark,
  },
  decisionTextDark: {
    fontSize: 12,
    fontWeight: '800',
    color: WOOD_THEME.inkPrimary,
  },
  decisionTextDanger: {
    fontSize: 12,
    fontWeight: '800',
    color: WOOD_THEME.ctaDangerText,
  },
  btnDisabled: {
    opacity: 0.45,
  },
  pressed: {
    opacity: 0.85,
  },
  stationBanner: {
    width: '100%',
    height: 108,
    borderRadius: 12,
    borderWidth: 1.5,
    borderColor: WOOD_THEME.sheetBorder,
    backgroundColor: WOOD_THEME.cardMutedBg,
    marginBottom: 8,
  },
});
