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
import type { GameIconKey } from '@/game/icon-atlas';
import { VILLAGER_ROLE_ROW } from '@/game/villager-atlas';
import type { TownMunicipalFinancePayload } from '@/lib/anvil-live-sync';
import {
  fetchHospitalTriageRpc,
  type HospitalPatient,
  type HospitalRemedyItemId,
  type HospitalRemedyStock,
  submitHospitalTriageRpc,
} from '@/lib/sync/occupation-minigames-sync';

const APOTHECARY_STATION_ART = require('@/assets/work-counter/compiled/station-apothecary.webp');

export type TriageSymptom = HospitalPatient['symptom'];

export type TriageRemedyId = HospitalRemedyItemId;

export type TriagePatientView = HospitalPatient;

export type RemedyStockView = HospitalRemedyStock;

interface BadgeColorSet {
  readonly bg: string;
  readonly border: string;
  readonly text: string;
}

export interface DoctorTriageModalProps {
  readonly visible: boolean;
  readonly buildingTitle?: string;
  readonly onCoinsUpdated?: (liquidCoinsFc: number) => void;
  readonly onFinanceUpdated?: (
    treasuryFc?: number,
    municipalFinance?: TownMunicipalFinancePayload | null,
  ) => void;
  readonly onBackpackUpdated?: (
    backpack: Readonly<Record<string, number>>,
  ) => void;
  readonly onToast?: (msg: string) => void;
  readonly onClose: () => void;
}

interface RemedyMeta {
  readonly id: TriageRemedyId;
  readonly label: string;
  readonly iconKey: GameIconKey;
  readonly accentBg: string;
  readonly accentText: string;
}

const REMEDY_META_LIST: readonly RemedyMeta[] = [
  {
    id: 'warmth_tea',
    label: 'Warmth Tea',
    iconKey: 'warmthTea',
    accentBg: '#FEF3C7',
    accentText: '#92400E',
  },
  {
    id: 'healing_salve',
    label: 'Healing Salve',
    iconKey: 'healingSalve',
    accentBg: '#DCFCE7',
    accentText: '#166534',
  },
  {
    id: 'fish_stew',
    label: 'Hot Stew',
    iconKey: 'fishStew',
    accentBg: '#FFEDD5',
    accentText: '#9A3412',
  },
];

function resolveRemedyMeta(remedyId: TriageRemedyId): RemedyMeta {
  for (const item of REMEDY_META_LIST) {
    if (item.id === remedyId) {
      return item;
    }
  }

  return REMEDY_META_LIST[1];
}

function resolveSymptomLabel(symptom: TriageSymptom): string {
  switch (symptom) {
    case 'FROSTBITE': {
      return 'FROSTBITE';
    }

    case 'EXHAUSTION': {
      return 'EXHAUSTION';
    }

    case 'INJURY': {
      return 'INJURY';
    }
  }
}

function resolveSymptomColors(symptom: TriageSymptom): BadgeColorSet {
  switch (symptom) {
    case 'FROSTBITE': {
      return { bg: '#E0F2FE', border: '#0284C7', text: '#075985' };
    }

    case 'EXHAUSTION': {
      return { bg: '#FEF3C7', border: '#D97706', text: '#92400E' };
    }

    case 'INJURY': {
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

function clampPct(value: number): number {
  if (value < 0) {
    return 0;
  }

  if (value > 100) {
    return 100;
  }

  return Math.round(value);
}

function readRemedyCount(stock: RemedyStockView, id: TriageRemedyId): number {
  switch (id) {
    case 'healing_salve': {
      return stock.healing_salve;
    }

    case 'warmth_tea': {
      return stock.warmth_tea;
    }

    case 'fish_stew': {
      return stock.fish_stew;
    }
  }
}

export function DoctorTriageModal({
  visible,
  buildingTitle = 'Town Hospital Triage Ward',
  onCoinsUpdated,
  onFinanceUpdated,
  onBackpackUpdated,
  onToast,
  onClose,
}: DoctorTriageModalProps) {
  const [patients, setPatients] = useState<readonly TriagePatientView[]>([]);

  const [remedyStock, setRemedyStock] = useState<RemedyStockView>({
    healing_salve: 0,
    warmth_tea: 0,
    fish_stew: 0,
  });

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

      const res = await fetchHospitalTriageRpc();

      if (cancelled) {
        return;
      }

      setLoading(false);

      if (!res.ok) {
        setErrorMsg(res.error ?? 'Could not load hospital triage queue.');

        return;
      }

      setPatients(res.patients);
      setRemedyStock(res.remedyStock);
    })();

    return () => {
      cancelled = true;
    };
  }, [visible, reloadNonce]);

  const handleAdministerRemedy = async (
    patient: TriagePatientView,
    remedyId: TriageRemedyId,
  ) => {
    if (busyNpcId !== null) {
      return;
    }

    setBusyNpcId(patient.npcId);
    setErrorMsg(null);
    setStatusBanner(null);
    void Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);

    const res = await submitHospitalTriageRpc(patient.npcId, remedyId);

    setBusyNpcId(null);

    if (!res.ok) {
      setErrorMsg(res.error ?? 'Treatment could not be completed.');

      return;
    }

    setPatients(res.patients);
    setRemedyStock(res.remedyStock);

    if (res.liquidCoinsFc !== undefined && onCoinsUpdated !== undefined) {
      onCoinsUpdated(Math.max(0, Math.round(res.liquidCoinsFc)));
    }

    if (res.treasuryFc !== undefined || res.municipalFinance !== undefined) {
      onFinanceUpdated?.(res.treasuryFc, res.municipalFinance);
    }

    if (res.backpack !== undefined) {
      onBackpackUpdated?.(res.backpack);
    }

    const remedyMeta = resolveRemedyMeta(remedyId);
    const feeEarned = Math.round(res.earnedFc ?? patient.clinicFeeFc);
    const treatedName = res.treatedNpcName ?? patient.name;

    const message = `Treated ${treatedName} with ${remedyMeta.label} (+${feeEarned} FC). Vitality restored!`;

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
              <AtlasIconSprite iconKey="healingSalve" size={30} />
              <View style={styles.flexOne}>
                <Text style={styles.title}>{buildingTitle}</Text>
                <Text style={styles.subtitle}>
                  Match each patient symptom to the right clinic remedy
                </Text>
              </View>
            </View>

            <Pressable
              accessibilityRole="button"
              accessibilityLabel="Close Doctor Triage"
              onPress={onClose}
              style={styles.closeBtn}
              hitSlop={8}
            >
              <Text style={styles.closeBtnText}>X</Text>
            </Pressable>
          </View>

          <Image
            source={APOTHECARY_STATION_ART}
            cachePolicy="memory-disk"
            contentFit="cover"
            style={styles.stationBanner}
          />

          <View style={styles.stockStrip}>
            {REMEDY_META_LIST.map((remedy) => {
              const count = readRemedyCount(remedyStock, remedy.id);

              return (
                <View key={remedy.id} style={styles.stockChip}>
                  <AtlasIconSprite iconKey={remedy.iconKey} size={22} />
                  <View>
                    <Text style={styles.stockLabel}>{remedy.label}</Text>
                    <Text
                      style={[
                        styles.stockQty,
                        count <= 0 && styles.stockQtyEmpty,
                      ]}
                    >
                      {count} in stock
                    </Text>
                  </View>
                </View>
              );
            })}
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
                accessibilityLabel="Retry loading triage queue"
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
                  Checking incoming ward patients...
                </Text>
              </View>
            ) : patients.length === 0 ? (
              <View style={styles.centeredState}>
                <AtlasIconSprite iconKey="warmthTea" size={38} />
                <Text style={styles.emptyTitle}>All Villagers Are Healthy</Text>
                <Text style={styles.stateText}>
                  No injured, frostbitten, or exhausted citizens are waiting in
                  the clinic right now.
                </Text>
                <Pressable
                  accessibilityRole="button"
                  accessibilityLabel="Refresh triage queue"
                  onPress={() => {
                    setReloadNonce((n) => n + 1);
                  }}
                  style={styles.refreshBtn}
                >
                  <Text style={styles.refreshBtnText}>Refresh Ward</Text>
                </Pressable>
              </View>
            ) : (
              patients.map((patient) => {
                const symptomColors = resolveSymptomColors(patient.symptom);
                const hpPct = clampPct(patient.hp);
                const warmthPct = clampPct(patient.warmth);
                const isBusy = busyNpcId === patient.npcId;

                return (
                  <View key={patient.npcId} style={styles.patientCard}>
                    <View style={styles.patientTopRow}>
                      <View style={styles.portraitWrap}>
                        <VillagerSpritePortrait
                          roleRow={resolveRoleRow(patient.role)}
                          size={44}
                        />
                      </View>

                      <View style={styles.flexOne}>
                        <View style={styles.nameRow}>
                          <Text style={styles.patientName} numberOfLines={1}>
                            {patient.name}
                          </Text>
                          <View
                            style={[
                              styles.symptomPill,
                              {
                                backgroundColor: symptomColors.bg,
                                borderColor: symptomColors.border,
                              },
                            ]}
                          >
                            <Text
                              style={[
                                styles.symptomText,
                                { color: symptomColors.text },
                              ]}
                            >
                              {resolveSymptomLabel(patient.symptom)}
                            </Text>
                          </View>
                        </View>

                        <View style={styles.metaRow}>
                          <Text style={styles.patientRole}>{patient.role}</Text>
                          <View style={styles.feeBadge}>
                            <AtlasIconSprite iconKey="frostCoin" size={14} />
                            <Text style={styles.feeText}>
                              +{Math.round(patient.clinicFeeFc)} FC
                            </Text>
                          </View>
                        </View>
                      </View>
                    </View>

                    <View style={styles.barsWrap}>
                      <View style={styles.barRow}>
                        <Text style={styles.barLabel}>HP</Text>
                        <View style={styles.barTrack}>
                          <View
                            style={[
                              styles.barFill,
                              {
                                width: `${hpPct}%`,
                                backgroundColor:
                                  hpPct >= 60
                                    ? WOOD_THEME.progressGood
                                    : hpPct >= 35
                                      ? WOOD_THEME.progressWarn
                                      : WOOD_THEME.ctaDangerBg,
                              },
                            ]}
                          />
                        </View>
                        <Text style={styles.barValue}>{hpPct}%</Text>
                      </View>

                      <View style={styles.barRow}>
                        <Text style={styles.barLabel}>Warm</Text>
                        <View style={styles.barTrack}>
                          <View
                            style={[
                              styles.barFill,
                              {
                                width: `${warmthPct}%`,
                                backgroundColor:
                                  warmthPct >= 60
                                    ? '#0284C7'
                                    : warmthPct >= 35
                                      ? WOOD_THEME.progressWarn
                                      : '#1D4ED8',
                              },
                            ]}
                          />
                        </View>
                        <Text style={styles.barValue}>{warmthPct}%</Text>
                      </View>
                    </View>

                    <View style={styles.ctaRow}>
                      {REMEDY_META_LIST.map((remedy) => {
                        const isMatch = patient.neededRemedy === remedy.id;

                        const stockCount = readRemedyCount(
                          remedyStock,
                          remedy.id,
                        );

                        const disabled = busyNpcId !== null || stockCount <= 0;

                        return (
                          <Pressable
                            key={remedy.id}
                            accessibilityRole="button"
                            accessibilityLabel={`Give ${remedy.label} to ${patient.name}`}
                            disabled={disabled}
                            onPress={() => {
                              void handleAdministerRemedy(patient, remedy.id);
                            }}
                            style={({ pressed }) => [
                              styles.remedyBtn,
                              isMatch
                                ? styles.remedyBtnPrimary
                                : styles.remedyBtnSecondary,
                              disabled && styles.btnDisabled,
                              pressed && styles.pressed,
                            ]}
                          >
                            <AtlasIconSprite
                              iconKey={remedy.iconKey}
                              size={18}
                            />
                            <Text
                              style={[
                                styles.remedyBtnText,
                                isMatch && styles.remedyBtnTextPrimary,
                              ]}
                              numberOfLines={1}
                            >
                              {isBusy && isMatch ? 'Treating...' : remedy.label}
                            </Text>
                          </Pressable>
                        );
                      })}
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
  stockStrip: {
    flexDirection: 'row',
    gap: 8,
    marginBottom: 12,
  },
  stockChip: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    backgroundColor: WOOD_THEME.cardBg,
    borderWidth: 1,
    borderColor: WOOD_THEME.cardBorder,
    borderRadius: 12,
    paddingHorizontal: 8,
    paddingVertical: 8,
  },
  stockLabel: {
    fontSize: 11,
    fontWeight: '700',
    color: WOOD_THEME.inkHeading,
  },
  stockQty: {
    fontSize: 11,
    fontWeight: '700',
    color: WOOD_THEME.progressGood,
  },
  stockQtyEmpty: {
    color: WOOD_THEME.ctaDangerText,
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
  refreshBtn: {
    marginTop: 6,
    minHeight: 44,
    paddingHorizontal: 18,
    borderRadius: 12,
    backgroundColor: WOOD_THEME.ctaWoodBg,
    alignItems: 'center',
    justifyContent: 'center',
  },
  refreshBtnText: {
    color: WOOD_THEME.inkOnDark,
    fontSize: 13,
    fontWeight: '800',
  },
  patientCard: {
    backgroundColor: WOOD_THEME.cardBg,
    borderRadius: 16,
    borderWidth: 1.5,
    borderColor: WOOD_THEME.cardBorder,
    padding: 12,
    gap: 10,
  },
  patientTopRow: {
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
  patientName: {
    flex: 1,
    fontSize: 15,
    fontWeight: '800',
    color: WOOD_THEME.inkPrimary,
  },
  symptomPill: {
    borderWidth: 1,
    borderRadius: 999,
    paddingHorizontal: 8,
    paddingVertical: 3,
  },
  symptomText: {
    fontSize: 10,
    fontWeight: '800',
    letterSpacing: 0.4,
  },
  metaRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginTop: 4,
  },
  patientRole: {
    fontSize: 12,
    color: WOOD_THEME.inkSecondary,
    textTransform: 'capitalize',
  },
  feeBadge: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    backgroundColor: WOOD_THEME.badgeGoldBg,
    borderWidth: 1,
    borderColor: WOOD_THEME.badgeGoldBorder,
    borderRadius: 999,
    paddingHorizontal: 8,
    paddingVertical: 2,
  },
  feeText: {
    fontSize: 11,
    fontWeight: '800',
    color: WOOD_THEME.badgeGoldText,
  },
  barsWrap: {
    gap: 6,
  },
  barRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  barLabel: {
    width: 38,
    fontSize: 11,
    fontWeight: '700',
    color: WOOD_THEME.inkHeading,
  },
  barTrack: {
    flex: 1,
    height: 8,
    borderRadius: 4,
    backgroundColor: WOOD_THEME.progressTrack,
    overflow: 'hidden',
  },
  barFill: {
    height: 8,
    borderRadius: 4,
  },
  barValue: {
    width: 36,
    fontSize: 11,
    fontWeight: '700',
    color: WOOD_THEME.inkSecondary,
    textAlign: 'right',
  },
  ctaRow: {
    flexDirection: 'row',
    gap: 6,
  },
  remedyBtn: {
    flex: 1,
    minHeight: 44,
    borderRadius: 12,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 4,
    paddingHorizontal: 6,
    borderWidth: 1.5,
  },
  remedyBtnPrimary: {
    backgroundColor: WOOD_THEME.ctaGoldBg,
    borderColor: WOOD_THEME.ctaGoldBorder,
  },
  remedyBtnSecondary: {
    backgroundColor: WOOD_THEME.ctaWoodSoftBg,
    borderColor: WOOD_THEME.cardBorder,
  },
  remedyBtnText: {
    fontSize: 11,
    fontWeight: '800',
    color: WOOD_THEME.inkHeading,
  },
  remedyBtnTextPrimary: {
    color: WOOD_THEME.inkPrimary,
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
