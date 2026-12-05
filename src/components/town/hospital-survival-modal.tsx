import { memo, useState } from 'react';
import {
  Modal,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  View,
} from 'react-native';

import {
  SurvivalAtlasSprite,
  VillagerSpritePortrait,
} from '@/components/town/atlas-sprite';
import { WOOD_THEME } from '@/components/town/wood-theme';
import { VILLAGER_ROLE_ROW } from '@/game/villager-atlas';
import type {
  HospitalDoctorSummary,
  PlayerSurvivalPayload,
  WorldTombstonePayload,
} from '@/lib/sync/survival-sync';

interface HospitalSurvivalModalProps {
  readonly visible: boolean;
  readonly survival: PlayerSurvivalPayload;
  readonly hospitalHealFeeFc: number;
  readonly reviveEstimateFc: number;
  readonly doctors: readonly HospitalDoctorSummary[];
  readonly tombstones: readonly WorldTombstonePayload[];
  readonly coins: number;
  readonly isBusy: boolean;
  readonly onTreatWounds: () => void;
  readonly onReviveAtHospital: () => void;
  readonly onBuryTownAndReset: () => void;
  readonly onClose: () => void;
}

export const HospitalSurvivalModal = memo(function HospitalSurvivalModal({
  visible,
  survival,
  hospitalHealFeeFc,
  reviveEstimateFc,
  doctors,
  tombstones,
  coins,
  isBusy,
  onTreatWounds,
  onReviveAtHospital,
  onBuryTownAndReset,
  onClose,
}: HospitalSurvivalModalProps) {
  const [confirmResetStep, setConfirmResetStep] = useState(false);

  const isDead = survival.isDead || survival.hp <= 0;
  const injured = survival.hp < 100;

  if (!visible && !isDead) {
    return null;
  }

  return (
    <Modal
      visible={visible || isDead}
      transparent
      animationType="fade"
      onRequestClose={() => {
        if (!isDead) {
          onClose();
        }
      }}
    >
      <View style={styles.backdrop}>
        <View style={styles.card}>
          <View style={styles.header}>
            <View style={styles.titleWrap}>
              <SurvivalAtlasSprite
                iconKey={isDead ? 'starvingAlert' : 'medkitCross'}
                size={34}
              />
              <View style={styles.flexOne}>
                <Text style={styles.title}>
                  {isDead
                    ? 'Starvation Death — 0 Hearts'
                    : 'Snowy Yeti Town Hospital'}
                </Text>
                <Text style={styles.subtitle}>
                  {isDead
                    ? 'Online starvation dropped you to 0/5 Hearts.'
                    : `${survival.hp}/100 HP · Hunger ${survival.hunger}% · ${doctors.length} Doctor${doctors.length === 1 ? '' : 's'} on duty`}
                </Text>
              </View>
            </View>

            {!isDead && (
              <Pressable
                accessibilityRole="button"
                accessibilityLabel="Close Town Hospital"
                onPress={onClose}
                style={styles.closeBtn}
                hitSlop={10}
              >
                <Text style={styles.closeBtnText}>✕</Text>
              </Pressable>
            )}
          </View>

          {isDead ? (
            <View style={styles.deathBody}>
              <View style={styles.warningBox}>
                <Text style={styles.warningTitle}>Choose Your Fate</Text>
                <Text style={styles.warningBody}>
                  Everybody across Anvil Valley received your obituary alert.
                  Hospital Revival deducts 50% of all Frost Coins (minimum 150
                  FC; unpaid shortfall becomes Hospital Debt garnished at 35% of
                  sales). Starting fresh permanently tombstones this town and
                  wipes all progress.
                </Text>
              </View>

              <Pressable
                disabled={isBusy}
                onPress={() => {
                  setConfirmResetStep(false);
                  onReviveAtHospital();
                }}
                style={({ pressed }) => [
                  styles.reviveBtn,
                  pressed && styles.pressed,
                  isBusy && styles.disabled,
                ]}
              >
                <SurvivalAtlasSprite iconKey="reviveHeart" size={28} />
                <View style={styles.flexOne}>
                  <Text style={styles.reviveTitle}>
                    Hospital Emergency Revival (-{reviveEstimateFc} FC)
                  </Text>
                  <Text style={styles.reviveSub}>
                    Wake at Town Hospital with 3/5 Hearts & 50% Hunger
                  </Text>
                </View>
              </Pressable>

              {!confirmResetStep ? (
                <Pressable
                  disabled={isBusy}
                  onPress={() => {
                    setConfirmResetStep(true);
                  }}
                  style={({ pressed }) => [
                    styles.resetBtn,
                    pressed && styles.pressed,
                  ]}
                >
                  <SurvivalAtlasSprite iconKey="tombstone" size={26} />
                  <View style={styles.flexOne}>
                    <Text style={styles.resetTitle}>
                      Bury Town & Start Fresh from Scratch
                    </Text>
                    <Text style={styles.resetSub}>
                      Erase progress, place Tombstones & spawn new town (180 FC)
                    </Text>
                  </View>
                </Pressable>
              ) : (
                <View style={styles.confirmBox}>
                  <Text style={styles.confirmText}>
                    Confirm permanent Tombstone reset? All buildings, items &
                    coins in this town will be lost forever.
                  </Text>
                  <View style={styles.confirmActions}>
                    <Pressable
                      onPress={() => {
                        setConfirmResetStep(false);
                      }}
                      style={styles.cancelBtn}
                    >
                      <Text style={styles.cancelText}>Cancel</Text>
                    </Pressable>
                    <Pressable
                      disabled={isBusy}
                      onPress={() => {
                        setConfirmResetStep(false);
                        onBuryTownAndReset();
                      }}
                      style={styles.confirmResetBtn}
                    >
                      <Text style={styles.confirmResetText}>
                        Yes, Bury & Reset
                      </Text>
                    </Pressable>
                  </View>
                </View>
              )}
            </View>
          ) : (
            <ScrollView
              showsVerticalScrollIndicator={false}
              style={styles.scrollFrame}
              contentContainerStyle={styles.scrollBody}
            >
              <View style={styles.sectionCard}>
                <Text style={styles.sectionTitle}>DOCTORS ON DUTY</Text>
                {doctors.length === 0 ? (
                  <Text style={styles.emptyText}>
                    Emergency Hospital Clinic is staffed continuously.
                  </Text>
                ) : (
                  doctors.map((doc) => (
                    <View key={doc.id} style={styles.doctorRow}>
                      <VillagerSpritePortrait
                        roleRow={VILLAGER_ROLE_ROW.doctor}
                        size={38}
                      />
                      <View style={styles.flexOne}>
                        <Text style={styles.doctorName}>Dr. {doc.name}</Text>
                        <Text style={styles.doctorMeta}>
                          Town Hospital Physician · {doc.isIndoors ? 'In Ward' : 'On Patrol'}
                        </Text>
                      </View>
                    </View>
                  ))
                )}

                <Pressable
                  disabled={!injured || coins < hospitalHealFeeFc || isBusy}
                  onPress={onTreatWounds}
                  style={({ pressed }) => [
                    styles.healBtn,
                    (!injured || coins < hospitalHealFeeFc || isBusy) &&
                      styles.disabled,
                    pressed && styles.pressed,
                  ]}
                >
                  <SurvivalAtlasSprite iconKey="medkitCross" size={22} />
                  <Text style={styles.healBtnText}>
                    {injured
                      ? `Heal Wounds to 5/5 Hearts (-${hospitalHealFeeFc} FC)`
                      : 'At Full 5/5 Hearts — No Treatment Needed'}
                  </Text>
                </Pressable>
              </View>

              <View style={styles.sectionCard}>
                <Text style={styles.sectionTitle}>
                  VALLEY TOMBSTONES ({tombstones.length})
                </Text>
                {tombstones.length === 0 ? (
                  <Text style={styles.emptyText}>
                    No citizens or towns have fallen to starvation yet. Keep food
                    stocked before Hunger hits 0!
                  </Text>
                ) : (
                  tombstones.slice(0, 20).map((t) => (
                    <View key={t.tombstoneId} style={styles.tombRow}>
                      <SurvivalAtlasSprite iconKey="tombstone" size={30} />
                      <View style={styles.flexOne}>
                        <Text style={styles.tombName}>{t.victimName}</Text>
                        <Text style={styles.tombEpitaph}>{t.epitaph}</Text>
                      </View>
                    </View>
                  ))
                )}
              </View>
            </ScrollView>
          )}
        </View>
      </View>
    </Modal>
  );
});

const styles = StyleSheet.create({
  backdrop: {
    flex: 1,
    backgroundColor: 'rgba(10, 10, 14, 0.72)',
    justifyContent: 'center',
    alignItems: 'center',
    padding: 16,
  },
  card: {
    width: '100%',
    maxWidth: 420,
    maxHeight: '86%',
    backgroundColor: WOOD_THEME.sheetBg,
    borderRadius: 22,
    borderWidth: 2,
    borderColor: WOOD_THEME.cardBorder,
    padding: 16,
    gap: 12,
  },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 10,
  },
  titleWrap: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    flex: 1,
  },
  flexOne: {
    flex: 1,
    gap: 2,
  },
  title: {
    color: WOOD_THEME.inkHeading,
    fontSize: 16.5,
    fontWeight: '900',
  },
  subtitle: {
    color: WOOD_THEME.inkSecondary,
    fontSize: 12,
    fontWeight: '700',
  },
  closeBtn: {
    width: 32,
    height: 32,
    borderRadius: 16,
    backgroundColor: WOOD_THEME.ctaWoodSoftBg,
    borderWidth: 1,
    borderColor: WOOD_THEME.cardBorder,
    alignItems: 'center',
    justifyContent: 'center',
  },
  closeBtnText: {
    color: WOOD_THEME.inkPrimary,
    fontSize: 15,
    fontWeight: '900',
  },
  deathBody: {
    gap: 12,
  },
  warningBox: {
    backgroundColor: WOOD_THEME.cardBg,
    borderColor: WOOD_THEME.cardBorder,
    borderWidth: 1,
    borderRadius: 14,
    padding: 12,
    gap: 4,
  },
  warningTitle: {
    color: WOOD_THEME.inkHeading,
    fontSize: 13.5,
    fontWeight: '900',
  },
  warningBody: {
    color: WOOD_THEME.inkSecondary,
    fontSize: 12,
    fontWeight: '600',
    lineHeight: 17,
  },
  reviveBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    backgroundColor: WOOD_THEME.ctaGoldBg,
    borderRadius: 14,
    padding: 12,
    borderWidth: 1.5,
    borderColor: '#B45309',
  },
  reviveTitle: {
    color: WOOD_THEME.inkPrimary,
    fontSize: 13.5,
    fontWeight: '900',
  },
  reviveSub: {
    color: WOOD_THEME.inkSecondary,
    fontSize: 11.5,
    fontWeight: '700',
  },
  resetBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    backgroundColor: '#2E1A0B',
    borderRadius: 14,
    padding: 12,
    borderWidth: 1.5,
    borderColor: '#7F1D1D',
  },
  resetTitle: {
    color: '#FEE2E2',
    fontSize: 13.5,
    fontWeight: '900',
  },
  resetSub: {
    color: '#FECACA',
    fontSize: 11.5,
    fontWeight: '600',
  },
  confirmBox: {
    backgroundColor: '#450A0A',
    borderRadius: 14,
    padding: 12,
    gap: 10,
  },
  confirmText: {
    color: '#FEE2E2',
    fontSize: 12,
    fontWeight: '700',
    lineHeight: 17,
  },
  confirmActions: {
    flexDirection: 'row',
    justifyContent: 'flex-end',
    gap: 8,
  },
  cancelBtn: {
    paddingHorizontal: 14,
    paddingVertical: 8,
    borderRadius: 10,
    backgroundColor: '#7F1D1D',
  },
  cancelText: {
    color: '#FFFFFF',
    fontWeight: '800',
    fontSize: 12,
  },
  confirmResetBtn: {
    paddingHorizontal: 14,
    paddingVertical: 8,
    borderRadius: 10,
    backgroundColor: '#DC2626',
  },
  confirmResetText: {
    color: '#FFFFFF',
    fontWeight: '900',
    fontSize: 12,
  },
  scrollFrame: {
    maxHeight: 420,
  },
  scrollBody: {
    gap: 10,
  },
  sectionCard: {
    backgroundColor: WOOD_THEME.cardBg,
    borderRadius: 14,
    borderWidth: 1,
    borderColor: WOOD_THEME.cardBorder,
    padding: 12,
    gap: 8,
  },
  sectionTitle: {
    color: WOOD_THEME.inkHeading,
    fontSize: 11.5,
    fontWeight: '900',
    letterSpacing: 0.6,
  },
  doctorRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    backgroundColor: WOOD_THEME.sheetDeepBg,
    borderRadius: 12,
    padding: 8,
  },
  doctorName: {
    color: WOOD_THEME.inkPrimary,
    fontSize: 13.5,
    fontWeight: '800',
  },
  doctorMeta: {
    color: WOOD_THEME.inkSecondary,
    fontSize: 11.5,
    fontWeight: '600',
  },
  healBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
    backgroundColor: WOOD_THEME.ctaGreenBg,
    borderRadius: 12,
    paddingVertical: 11,
    paddingHorizontal: 12,
    marginTop: 4,
  },
  healBtnText: {
    color: '#FFFFFF',
    fontSize: 12.5,
    fontWeight: '800',
  },
  tombRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    backgroundColor: WOOD_THEME.sheetDeepBg,
    borderRadius: 10,
    padding: 8,
  },
  tombName: {
    color: WOOD_THEME.inkPrimary,
    fontSize: 12.5,
    fontWeight: '800',
  },
  tombEpitaph: {
    color: WOOD_THEME.inkSecondary,
    fontSize: 11,
    fontWeight: '600',
  },
  emptyText: {
    color: WOOD_THEME.inkSecondary,
    fontSize: 12,
    fontWeight: '600',
  },
  pressed: {
    opacity: 0.85,
  },
  disabled: {
    opacity: 0.45,
  },
});
