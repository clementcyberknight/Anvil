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
  fetchGuardPatrolRpc,
  type GuardCheckpoint,
  type GuardSector,
  type GuardWantedOutlaw,
  submitGuardPatrolActionRpc,
} from '@/lib/sync/occupation-minigames-sync';

const GUARD_STATION_ART = require('@/assets/work-counter/compiled/station-guard.webp');

export type PatrolSector = GuardSector;

export type PatrolCheckpointView = GuardCheckpoint;

export type WantedOutlawView = GuardWantedOutlaw;

export interface GuardPatrolModalProps {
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

function formatCooldownSec(remainingMs: number): string {
  const sec = Math.max(1, Math.ceil(remainingMs / 1000));

  if (sec >= 60) {
    const mins = Math.floor(sec / 60);
    const remSec = sec % 60;

    return `${mins}m ${remSec}s`;
  }

  return `${sec}s`;
}

export function GuardPatrolModal({
  visible,
  buildingTitle = 'Town Guard Patrol Desk',
  onCoinsUpdated,
  onFinanceUpdated,
  onToast,
  onClose,
}: GuardPatrolModalProps) {
  const [deterrencePct, setDeterrencePct] = useState(0);

  const [checkpoints, setCheckpoints] = useState<
    readonly PatrolCheckpointView[]
  >([]);

  const [wantedOutlaws, setWantedOutlaws] = useState<
    readonly WantedOutlawView[]
  >([]);

  const [loading, setLoading] = useState(true);
  const [busyKey, setBusyKey] = useState<string | null>(null);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [statusBanner, setStatusBanner] = useState<string | null>(null);
  const [reloadNonce, setReloadNonce] = useState(0);
  const [nowMs, setNowMs] = useState(() => Date.now());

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

      const res = await fetchGuardPatrolRpc();

      if (cancelled) {
        return;
      }

      setLoading(false);

      if (!res.ok) {
        setErrorMsg(res.error ?? 'Could not load guard patrol dispatch.');

        return;
      }

      setDeterrencePct(
        Math.max(0, Math.min(40, Math.round(res.deterrencePct))),
      );

      setCheckpoints(res.checkpoints);
      setWantedOutlaws(res.wantedOutlaws);
      setNowMs(Date.now());
    })();

    return () => {
      cancelled = true;
    };
  }, [visible, reloadNonce]);

  const effectiveNowMs = nowMs;

  const hasActiveCooldown = checkpoints.some(
    (cp) => cp.readyAtMs > effectiveNowMs,
  );

  useEffect(() => {
    if (!visible || !hasActiveCooldown) {
      return;
    }

    const timer = setInterval(() => {
      setNowMs(Date.now());
    }, 1000);

    return () => {
      clearInterval(timer);
    };
  }, [visible, hasActiveCooldown]);

  const applyPatrolResponse = (res: {
    readonly deterrencePct: number;
    readonly checkpoints: readonly PatrolCheckpointView[];
    readonly wantedOutlaws: readonly WantedOutlawView[];
    readonly liquidCoinsFc?: number;
    readonly treasuryFc?: number;
    readonly municipalFinance?: TownMunicipalFinancePayload | null;
  }) => {
    setDeterrencePct(Math.max(0, Math.min(40, Math.round(res.deterrencePct))));
    setCheckpoints(res.checkpoints);
    setWantedOutlaws(res.wantedOutlaws);

    if (res.liquidCoinsFc !== undefined && onCoinsUpdated !== undefined) {
      onCoinsUpdated(Math.max(0, Math.round(res.liquidCoinsFc)));
    }

    if (res.treasuryFc !== undefined || res.municipalFinance !== undefined) {
      onFinanceUpdated?.(res.treasuryFc, res.municipalFinance);
    }
  };

  const handlePatrolSector = async (checkpoint: PatrolCheckpointView) => {
    if (busyKey !== null) {
      return;
    }

    const key = `sector_${checkpoint.sector}`;

    setBusyKey(key);
    setErrorMsg(null);
    setStatusBanner(null);
    void Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);

    const res = await submitGuardPatrolActionRpc(
      'CHECKPOINT',
      checkpoint.sector,
    );

    setBusyKey(null);

    if (!res.ok) {
      setErrorMsg(res.error ?? 'Patrol check failed.');

      return;
    }

    applyPatrolResponse(res);

    const earned = Math.round(res.earnedFc ?? 0);

    const message =
      res.summary ?? `Patrolled ${checkpoint.label} (+${earned} FC stipend).`;

    setStatusBanner(message);
    onToast?.(message);
    void Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);
  };

  const handleArrestOutlaw = async (outlaw: WantedOutlawView) => {
    if (busyKey !== null) {
      return;
    }

    const key = `arrest_${outlaw.npcId}`;

    setBusyKey(key);
    setErrorMsg(null);
    setStatusBanner(null);
    void Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Medium);

    const res = await submitGuardPatrolActionRpc(
      'INTERCEPT_OUTLAW',
      undefined,
      outlaw.npcId,
    );

    setBusyKey(null);

    if (!res.ok) {
      setErrorMsg(res.error ?? 'Intercept attempt failed.');

      return;
    }

    applyPatrolResponse(res);

    const recovered = Math.round(res.recoveredFc ?? 0);
    const earned = Math.round(res.earnedFc ?? outlaw.bountyFc);

    const message =
      res.summary ??
      `Arrested ${outlaw.name}! +${earned} FC bounty (${recovered} FC recovered).`;

    setStatusBanner(message);
    onToast?.(message);
    void Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);
  };

  const meterFillPct = Math.round((deterrencePct / 40) * 100);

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
              <AtlasIconSprite iconKey="raidAxesShield" size={30} />
              <View style={styles.flexOne}>
                <Text style={styles.title}>{buildingTitle}</Text>
                <Text style={styles.subtitle}>
                  Patrol checkpoints to deter raids and arrest wanted outlaws
                </Text>
              </View>
            </View>

            <Pressable
              accessibilityRole="button"
              accessibilityLabel="Close Guard Patrol"
              onPress={onClose}
              style={styles.closeBtn}
              hitSlop={8}
            >
              <Text style={styles.closeBtnText}>X</Text>
            </Pressable>
          </View>

          <Image
            source={GUARD_STATION_ART}
            cachePolicy="memory-disk"
            contentFit="cover"
            style={styles.stationBanner}
          />

          <View style={styles.meterCard}>
            <View style={styles.meterHeaderRow}>
              <View style={styles.meterTitleRow}>
                <AtlasIconSprite iconKey="kiteShield" size={20} />
                <Text style={styles.meterTitle}>TOWN DETERRENCE</Text>
              </View>
              <Text style={styles.meterPct}>{deterrencePct}% / 40%</Text>
            </View>

            <View style={styles.meterTrack}>
              <View
                style={[styles.meterFill, { width: `${meterFillPct}%` }]}
              />
            </View>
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
                accessibilityLabel="Retry loading guard patrol"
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
                  Syncing checkpoints and wanted board...
                </Text>
              </View>
            ) : (
              <>
                <View style={styles.sectionHeaderRow}>
                  <Text style={styles.sectionTitle}>PATROL CHECKPOINTS</Text>
                  <Pressable
                    accessibilityRole="button"
                    accessibilityLabel="Refresh patrol board"
                    onPress={() => {
                      setReloadNonce((n) => n + 1);
                    }}
                    style={styles.miniRefreshBtn}
                  >
                    <Text style={styles.miniRefreshText}>Refresh</Text>
                  </Pressable>
                </View>

                <View style={styles.checkpointGrid}>
                  {checkpoints.map((cp) => {
                    const remainingMs = cp.readyAtMs - effectiveNowMs;
                    const onCooldown = remainingMs > 0;
                    const isBusy = busyKey === `sector_${cp.sector}`;
                    const disabled = onCooldown || busyKey !== null;

                    return (
                      <View key={cp.sector} style={styles.checkpointCard}>
                        <View style={styles.cpTopRow}>
                          <Text style={styles.cpTitle}>{cp.label}</Text>
                          <Text
                            style={[
                              styles.cpStatus,
                              onCooldown
                                ? styles.cpStatusWait
                                : styles.cpStatusReady,
                            ]}
                          >
                            {onCooldown
                              ? formatCooldownSec(remainingMs)
                              : 'Ready'}
                          </Text>
                        </View>

                        <Pressable
                          accessibilityRole="button"
                          accessibilityLabel={`Patrol ${cp.label}`}
                          disabled={disabled}
                          onPress={() => {
                            void handlePatrolSector(cp);
                          }}
                          style={({ pressed }) => [
                            styles.patrolBtn,
                            disabled && styles.btnDisabled,
                            pressed && styles.pressed,
                          ]}
                        >
                          <Text style={styles.patrolBtnText}>
                            {isBusy
                              ? 'Logging...'
                              : onCooldown
                                ? 'Cooldown'
                                : 'Patrol'}
                          </Text>
                        </Pressable>
                      </View>
                    );
                  })}
                </View>

                <View style={styles.wantedSection}>
                  <View style={styles.wantedHeader}>
                    <AtlasIconSprite iconKey="wantedBounty" size={22} />
                    <Text style={styles.wantedTitle}>
                      ACTIVE WANTED OUTLAWS ({wantedOutlaws.length})
                    </Text>
                  </View>

                  {wantedOutlaws.length === 0 ? (
                    <View style={styles.wantedEmptyCard}>
                      <Text style={styles.wantedEmptyText}>
                        No active wanted outlaws reported inside the valley
                        walls.
                      </Text>
                    </View>
                  ) : (
                    wantedOutlaws.map((outlaw) => {
                      const isBusy = busyKey === `arrest_${outlaw.npcId}`;
                      const disabled = busyKey !== null;

                      return (
                        <View key={outlaw.npcId} style={styles.outlawCard}>
                          <View style={styles.outlawTopRow}>
                            <View style={styles.outlawPortraitWrap}>
                              <VillagerSpritePortrait
                                roleRow={VILLAGER_ROLE_ROW.criminal}
                                size={42}
                              />
                            </View>

                            <View style={styles.flexOne}>
                              <Text style={styles.outlawName}>
                                {outlaw.name}
                              </Text>
                              <Text style={styles.outlawMeta}>
                                Last seen ({outlaw.tileX}, {outlaw.tileY}) ·
                                Carrying {Math.round(outlaw.coins)} FC
                              </Text>
                            </View>

                            <View style={styles.bountyPill}>
                              <AtlasIconSprite iconKey="frostCoin" size={14} />
                              <Text style={styles.bountyText}>
                                {Math.round(outlaw.bountyFc)} FC
                              </Text>
                            </View>
                          </View>

                          <Pressable
                            accessibilityRole="button"
                            accessibilityLabel={`Intercept and arrest ${outlaw.name}`}
                            disabled={disabled}
                            onPress={() => {
                              void handleArrestOutlaw(outlaw);
                            }}
                            style={({ pressed }) => [
                              styles.arrestBtn,
                              disabled && styles.btnDisabled,
                              pressed && styles.pressed,
                            ]}
                          >
                            <Text style={styles.arrestBtnText}>
                              {isBusy
                                ? 'Intercepting...'
                                : 'Intercept & Arrest'}
                            </Text>
                          </Pressable>
                        </View>
                      );
                    })
                  )}
                </View>
              </>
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
  meterCard: {
    backgroundColor: WOOD_THEME.cardHighlightBg,
    borderWidth: 1.5,
    borderColor: WOOD_THEME.sheetInnerBorder,
    borderRadius: 14,
    padding: 12,
    gap: 8,
    marginBottom: 12,
  },
  meterHeaderRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  meterTitleRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
  },
  meterTitle: {
    fontSize: 11,
    fontWeight: '800',
    color: WOOD_THEME.inkHeading,
    letterSpacing: 0.6,
  },
  meterPct: {
    fontSize: 14,
    fontWeight: '900',
    color: WOOD_THEME.progressGood,
  },
  meterTrack: {
    height: 10,
    borderRadius: 5,
    backgroundColor: WOOD_THEME.progressTrack,
    overflow: 'hidden',
  },
  meterFill: {
    height: 10,
    borderRadius: 5,
    backgroundColor: WOOD_THEME.progressGood,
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
    maxHeight: 450,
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
  stateText: {
    fontSize: 13,
    color: WOOD_THEME.inkSecondary,
    textAlign: 'center',
  },
  sectionHeaderRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  sectionTitle: {
    fontSize: 11,
    fontWeight: '800',
    color: WOOD_THEME.inkHeading,
    letterSpacing: 0.6,
  },
  miniRefreshBtn: {
    minHeight: 36,
    paddingHorizontal: 12,
    borderRadius: 8,
    backgroundColor: WOOD_THEME.ctaWoodSoftBg,
    borderWidth: 1,
    borderColor: WOOD_THEME.cardBorder,
    alignItems: 'center',
    justifyContent: 'center',
  },
  miniRefreshText: {
    fontSize: 11,
    fontWeight: '800',
    color: WOOD_THEME.inkHeading,
  },
  checkpointGrid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 8,
  },
  checkpointCard: {
    width: '48.6%',
    backgroundColor: WOOD_THEME.cardBg,
    borderRadius: 14,
    borderWidth: 1.5,
    borderColor: WOOD_THEME.cardBorder,
    padding: 10,
    gap: 8,
  },
  cpTopRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 4,
  },
  cpTitle: {
    flex: 1,
    fontSize: 13,
    fontWeight: '800',
    color: WOOD_THEME.inkPrimary,
  },
  cpStatus: {
    fontSize: 11,
    fontWeight: '800',
  },
  cpStatusReady: {
    color: WOOD_THEME.progressGood,
  },
  cpStatusWait: {
    color: WOOD_THEME.progressWarn,
  },
  patrolBtn: {
    minHeight: 44,
    borderRadius: 10,
    backgroundColor: WOOD_THEME.ctaWoodBg,
    alignItems: 'center',
    justifyContent: 'center',
  },
  patrolBtnText: {
    fontSize: 13,
    fontWeight: '800',
    color: WOOD_THEME.inkOnDark,
  },
  wantedSection: {
    backgroundColor: '#FEF2F2',
    borderWidth: 1.5,
    borderColor: WOOD_THEME.ctaDangerBg,
    borderRadius: 16,
    padding: 12,
    gap: 10,
  },
  wantedHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  wantedTitle: {
    fontSize: 12,
    fontWeight: '900',
    color: WOOD_THEME.ctaDangerText,
    letterSpacing: 0.4,
  },
  wantedEmptyCard: {
    backgroundColor: WOOD_THEME.cardBg,
    borderRadius: 12,
    borderWidth: 1,
    borderColor: '#FECACA',
    padding: 12,
  },
  wantedEmptyText: {
    fontSize: 12,
    color: WOOD_THEME.inkSecondary,
    textAlign: 'center',
  },
  outlawCard: {
    backgroundColor: WOOD_THEME.cardBg,
    borderRadius: 14,
    borderWidth: 1,
    borderColor: '#FCA5A5',
    padding: 10,
    gap: 8,
  },
  outlawTopRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
  },
  outlawPortraitWrap: {
    width: 48,
    height: 48,
    borderRadius: 12,
    backgroundColor: WOOD_THEME.ctaDangerSoftBg,
    borderWidth: 1,
    borderColor: '#FCA5A5',
    alignItems: 'center',
    justifyContent: 'center',
  },
  outlawName: {
    fontSize: 14,
    fontWeight: '800',
    color: WOOD_THEME.inkPrimary,
  },
  outlawMeta: {
    fontSize: 11,
    color: WOOD_THEME.inkSecondary,
    marginTop: 2,
  },
  bountyPill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    backgroundColor: WOOD_THEME.badgeGoldBg,
    borderWidth: 1,
    borderColor: WOOD_THEME.badgeGoldBorder,
    borderRadius: 999,
    paddingHorizontal: 8,
    paddingVertical: 4,
  },
  bountyText: {
    fontSize: 11,
    fontWeight: '800',
    color: WOOD_THEME.badgeGoldText,
  },
  arrestBtn: {
    minHeight: 44,
    borderRadius: 10,
    backgroundColor: WOOD_THEME.ctaDangerBg,
    alignItems: 'center',
    justifyContent: 'center',
  },
  arrestBtnText: {
    fontSize: 13,
    fontWeight: '800',
    color: WOOD_THEME.inkOnDark,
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
