import * as Haptics from 'expo-haptics';
import { Image } from 'expo-image';
import { useEffect, useRef, useState } from 'react';
import {
  ActivityIndicator,
  Modal,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
} from 'react-native';

import { WOOD_THEME } from '@/components/town/wood-theme';
import type { Season } from '@/game/types';
import type { OfficeHolder } from '@/game/town-governance';
import type { VillagerRoleKey } from '@/game/villager-atlas';
import {
  becomeReligionPriestRpc,
  getReligionStateRpc,
  giveAltarOfferingRpc,
  postPriestTownAnnouncementRpc,
  respondFaithInviteRpc,
  setReligionBeliefRpc,
  type ReligionId,
  type TownReligionSnapshot,
} from '@/lib/sync/religion-sync';

const ALTAR_ART_BY_RELIGION = {
  WINTER: {
    ETERNAL_RIME: require('@/assets/altars/compiled/altar-frost.webp'),
    HEARTHFIRE_COVENANT: require('@/assets/altars/compiled/altar-hearth.webp'),
    PINE_SPIRIT_CIRCLE: require('@/assets/altars/compiled/altar-pine.webp'),
  },
  SUMMER: {
    ETERNAL_RIME: require('@/assets/altars/compiled/altar-frost-summer.webp'),
    HEARTHFIRE_COVENANT: require('@/assets/altars/compiled/altar-hearth-summer.webp'),
    PINE_SPIRIT_CIRCLE: require('@/assets/altars/compiled/altar-pine-summer.webp'),
  },
} as const;

const OFFERING_AMOUNTS: readonly number[] = [5, 15, 30, 50];

export interface AltarOfferingModalProps {
  readonly visible: boolean;
  readonly buildingId: string;
  readonly religionId: ReligionId;
  readonly season: Season;
  readonly playerCoins: number;
  readonly playerOccupation?: VillagerRoleKey;
  readonly initialSnapshot?: TownReligionSnapshot | null;
  readonly onBecamePriest?: (stepDown?: {
    readonly officeHolder?: OfficeHolder;
    readonly officeHolderNpcId?: string | null;
    readonly officeHolderName?: string;
    readonly steppedDownFromMayor?: boolean;
  }) => void;
  readonly onCoinsSynced: (liquidCoinsFc: number) => void;
  readonly onReligionSnapshotSynced?: (snap: TownReligionSnapshot) => void;
  readonly onToast: (msg: string) => void;
  readonly onClose: () => void;
}

export function AltarOfferingModal({
  visible,
  buildingId,
  religionId,
  season,
  playerCoins,
  playerOccupation = 'citizen',
  initialSnapshot = null,
  onBecamePriest,
  onCoinsSynced,
  onReligionSnapshotSynced,
  onToast,
  onClose,
}: AltarOfferingModalProps) {
  const [snapshot, setSnapshot] = useState<TownReligionSnapshot | null>(
    initialSnapshot,
  );

  const [loading, setLoading] = useState(initialSnapshot === null);
  const [busy, setBusy] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [successMsg, setSuccessMsg] = useState<string | null>(null);
  const [selectedAmountFc, setSelectedAmountFc] = useState<number>(15);
  const [customAmountText, setCustomAmountText] = useState<string>('15');
  const [beliefInput, setBeliefInput] = useState<string>('');
  const [announcementText, setAnnouncementText] = useState('');

  const onCoinsSyncedRef = useRef(onCoinsSynced);
  const onReligionSnapshotSyncedRef = useRef(onReligionSnapshotSynced);
  const hasSnapshotRef = useRef(initialSnapshot !== null);

  useEffect(() => {
    onCoinsSyncedRef.current = onCoinsSynced;
    onReligionSnapshotSyncedRef.current = onReligionSnapshotSynced;
  }, [onCoinsSynced, onReligionSnapshotSynced]);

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

      // Only show the blocking spinner when no cached snapshot exists yet;
      // otherwise render cached altar state in 0ms and refresh silently.
      if (!hasSnapshotRef.current) {
        setLoading(true);
      }

      setErrorMsg(null);
      setSuccessMsg(null);

      const res = await getReligionStateRpc();

      if (cancelled) {
        return;
      }

      setLoading(false);

      if (
        res.ok &&
        res.religionSnapshot !== undefined &&
        res.religionSnapshot !== null
      ) {
        hasSnapshotRef.current = true;
        setSnapshot(res.religionSnapshot);
        onReligionSnapshotSyncedRef.current?.(res.religionSnapshot);

        if (res.liquidCoinsFc !== undefined) {
          onCoinsSyncedRef.current(res.liquidCoinsFc);
        }
      } else if (!hasSnapshotRef.current) {
        setErrorMsg(res.error ?? 'Could not load altar status.');
      }
    })();

    return () => {
      cancelled = true;
    };
  }, [visible, religionId, buildingId]);

  const entry = snapshot?.religions.find((r) => r.id === religionId) ?? null;
  const isMember = snapshot?.playerReligionId === religionId;

  const isPriestOfThisFaith =
    isMember &&
    (snapshot?.isPlayerPriest === true || playerOccupation === 'priest');

  const priestCount = entry?.priestNames.length ?? 0;
  const maxOfferingFc = Math.max(0, Math.min(500, Math.floor(playerCoins)));

  const isValidAmount =
    Number.isInteger(selectedAmountFc) &&
    selectedAmountFc >= 1 &&
    selectedAmountFc <= 500;

  const canAffordSelected = isValidAmount && playerCoins >= selectedAmountFc;

  const shortfallFc = isValidAmount
    ? Math.max(0, selectedAmountFc - playerCoins)
    : 0;

  const sharedBeliefText =
    entry?.belief ?? entry?.tenet ?? 'Honor the valley and share fellowship.';

  const beliefAttributionText =
    entry?.beliefSource === 'DEFAULT' || !entry?.beliefAuthorName
      ? 'Default tenet — awaiting a Priest'
      : `Shared belief proclaimed by Priest ${entry.beliefAuthorName}`;

  const splitPreviewText = !isValidAmount
    ? 'Enter any whole amount from 1 to 500 FC'
    : priestCount > 0
      ? `Split equally among ${priestCount} Priest${priestCount === 1 ? '' : 's'} (~${Math.floor(selectedAmountFc / priestCount)} FC each)`
      : 'Held safely in the Altar Fund until a Priest is ordained';

  const handleCustomAmountChange = (raw: string): void => {
    const digitsOnly = raw.replace(/[^0-9]/g, '').slice(0, 3);
    setCustomAmountText(digitsOnly);

    if (digitsOnly.length === 0) {
      setSelectedAmountFc(0);

      return;
    }

    const parsed = Number.parseInt(digitsOnly, 10);

    if (Number.isFinite(parsed)) {
      const clamped = Math.min(500, parsed);
      setSelectedAmountFc(clamped);

      if (clamped !== parsed) {
        setCustomAmountText(String(clamped));
      }
    }
  };

  const handleUpdateBelief = async (generateWithAi: boolean): Promise<void> => {
    const trimmed = beliefInput.trim();

    if (busy || (!generateWithAi && trimmed.length < 8)) {
      if (!generateWithAi && trimmed.length < 8) {
        setErrorMsg('Shared belief must be at least 8 characters long.');
      }

      return;
    }

    setBusy(true);
    setErrorMsg(null);
    setSuccessMsg(null);
    void Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);

    const res = await setReligionBeliefRpc(
      religionId,
      generateWithAi ? undefined : trimmed,
      generateWithAi,
    );

    setBusy(false);

    if (res.ok) {
      if (!generateWithAi) {
        setBeliefInput('');
      }

      if (res.religionSnapshot !== undefined && res.religionSnapshot !== null) {
        setSnapshot(res.religionSnapshot);
        onReligionSnapshotSynced?.(res.religionSnapshot);
      }

      const msg = res.summary ?? 'Shared belief updated for all followers!';
      setSuccessMsg(msg);
      void Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Medium);
      onToast(msg);
    } else {
      setErrorMsg(res.error ?? 'Could not update shared belief.');
    }
  };

  const handleToggleFaith = async (): Promise<void> => {
    if (busy) {
      return;
    }

    setBusy(true);
    setErrorMsg(null);
    setSuccessMsg(null);
    void Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);

    const res = await respondFaithInviteRpc(religionId, !isMember);

    setBusy(false);

    if (res.ok) {
      if (res.religionSnapshot !== undefined && res.religionSnapshot !== null) {
        setSnapshot(res.religionSnapshot);
        onReligionSnapshotSynced?.(res.religionSnapshot);
      }

      const msg =
        res.summary ??
        (!isMember ? 'Joined the faith!' : 'Left your current faith.');

      setSuccessMsg(msg);
      void Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Medium);
      onToast(msg);
    } else {
      setErrorMsg(res.error ?? 'Could not update faith.');
    }
  };

  const handleBecomePriest = async (): Promise<void> => {
    if (busy) {
      return;
    }

    setBusy(true);
    setErrorMsg(null);
    setSuccessMsg(null);
    void Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);

    const res = await becomeReligionPriestRpc(religionId);

    setBusy(false);

    if (res.ok) {
      if (res.religionSnapshot !== undefined && res.religionSnapshot !== null) {
        setSnapshot(res.religionSnapshot);
        onReligionSnapshotSynced?.(res.religionSnapshot);
      }

      onBecamePriest?.({
        officeHolder: res.officeHolder,
        officeHolderNpcId: res.officeHolderNpcId,
        officeHolderName: res.officeHolderName,
        steppedDownFromMayor: res.steppedDownFromMayor,
      });
      const msg = res.summary ?? 'You are now a Priest of this faith!';
      setSuccessMsg(msg);
      void Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Medium);
      onToast(msg);
    } else {
      setErrorMsg(res.error ?? 'Could not be ordained as Priest.');
    }
  };

  const handlePriestAnnouncement = async (): Promise<void> => {
    const body = announcementText.trim();

    if (busy || body.length === 0) {
      return;
    }

    setBusy(true);
    setErrorMsg(null);
    setSuccessMsg(null);
    void Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);

    const res = await postPriestTownAnnouncementRpc(body);

    setBusy(false);

    if (res.ok) {
      setAnnouncementText('');
      const msg = 'Announcement posted to the Town Channel!';
      setSuccessMsg(msg);
      void Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Medium);
      onToast(msg);
    } else {
      setErrorMsg(res.error ?? 'Could not post announcement.');
    }
  };

  const handleDonate = async (): Promise<void> => {
    if (busy || !canAffordSelected) {
      return;
    }

    setBusy(true);
    setErrorMsg(null);
    setSuccessMsg(null);
    void Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);

    const res = await giveAltarOfferingRpc(
      buildingId,
      religionId,
      selectedAmountFc,
    );

    setBusy(false);

    if (res.ok) {
      if (res.religionSnapshot !== undefined && res.religionSnapshot !== null) {
        setSnapshot(res.religionSnapshot);
        onReligionSnapshotSynced?.(res.religionSnapshot);
      }

      if (res.liquidCoinsFc !== undefined) {
        onCoinsSynced(res.liquidCoinsFc);
      }

      const msg = res.summary ?? `Donated ${selectedAmountFc} FC at the altar!`;
      setSuccessMsg(msg);
      void Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Medium);
      onToast(msg);
    } else {
      setErrorMsg(res.error ?? 'Donation failed.');
    }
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
            <View style={styles.headerTextCol}>
              <Text style={styles.kicker}>VALLEY ALTAR</Text>
              <Text style={styles.title} numberOfLines={1}>
                {entry?.altarName ?? 'Valley Altar'}
              </Text>
            </View>
            <Pressable
              accessibilityRole="button"
              accessibilityLabel="Close altar modal"
              onPress={onClose}
              style={({ pressed }) => [
                styles.closeBtn,
                pressed && styles.pressedScale,
              ]}
            >
              <Text style={styles.closeBtnText}>✕</Text>
            </Pressable>
          </View>

          <ScrollView
            showsVerticalScrollIndicator={false}
            contentContainerStyle={styles.content}
            keyboardShouldPersistTaps="handled"
          >
            <View style={styles.artFrame}>
              <Image
                source={ALTAR_ART_BY_RELIGION[season][religionId]}
                cachePolicy="none"
                style={styles.artImage}
                contentFit="contain"
              />
            </View>

            {loading ? (
              <View style={styles.loadingWrap}>
                <ActivityIndicator color={WOOD_THEME.inkSecondary} />
                <Text style={styles.loadingText}>Syncing altar…</Text>
              </View>
            ) : (
              <>
                <View style={styles.faithSection}>
                  <Text style={styles.faithTitle}>
                    {entry?.name ?? religionId}
                  </Text>
                  <View style={styles.beliefBox}>
                    <Text style={styles.beliefLabel}>SHARED BELIEF</Text>
                    <Text style={styles.beliefQuote}>
                      &ldquo;{sharedBeliefText}&rdquo;
                    </Text>
                    <Text style={styles.beliefAuthor}>
                      {beliefAttributionText}
                    </Text>
                  </View>

                  <View style={styles.statsStrip}>
                    <View style={styles.statCell}>
                      <Text style={styles.statValue}>
                        {entry?.followerCount ?? 0}
                      </Text>
                      <Text style={styles.statLabel}>Followers</Text>
                    </View>
                    <View style={styles.statDivider} />
                    <View style={styles.statCell}>
                      <Text style={styles.statValue}>{priestCount}</Text>
                      <Text style={styles.statLabel}>
                        {priestCount === 1 ? 'Priest' : 'Priests'}
                      </Text>
                    </View>
                    <View style={styles.statDivider} />
                    <View style={styles.statCell}>
                      <Text style={styles.statValue}>
                        {priestCount > 0
                          ? (entry?.totalOfferingsFc ??
                            entry?.altarTreasuryFc ??
                            0)
                          : (entry?.altarTreasuryFc ?? 0)}{' '}
                        FC
                      </Text>
                      <Text style={styles.statLabel}>
                        {priestCount > 0 ? 'Total Offered' : 'Altar Fund'}
                      </Text>
                    </View>
                  </View>

                  <Text style={styles.priestLine} numberOfLines={2}>
                    {priestCount > 0 && entry !== null
                      ? `Priests: ${entry.priestNames.join(', ')}`
                      : 'No Priests ordained yet — anyone can answer the call.'}
                  </Text>
                  {priestCount > 0 && entry !== null && (
                    <Text style={styles.ledgerLine} numberOfLines={1}>
                      Paid to Priests: {entry.totalDistributedToPriestsFc ?? 0}{' '}
                      FC · Held: {entry.altarTreasuryFc ?? 0} FC
                    </Text>
                  )}
                </View>

                {successMsg !== null && (
                  <View style={styles.successBanner}>
                    <Text style={styles.successText}>{successMsg}</Text>
                  </View>
                )}

                {errorMsg !== null && (
                  <View style={styles.errorBanner}>
                    <Text style={styles.errorText}>{errorMsg}</Text>
                  </View>
                )}

                <View style={styles.donateCard}>
                  <View style={styles.donateHeaderRow}>
                    <Text style={styles.sectionLabel}>DONATE OFFERING</Text>
                    <Text style={styles.walletLabel}>
                      Pouch: {playerCoins} FC
                    </Text>
                  </View>

                  <View style={styles.amountChipRow}>
                    {OFFERING_AMOUNTS.map((amt) => {
                      const isSelected = selectedAmountFc === amt;

                      return (
                        <Pressable
                          key={amt}
                          accessibilityRole="button"
                          accessibilityState={{ selected: isSelected }}
                          accessibilityLabel={`Select ${amt} Frost Coins`}
                          onPress={() => {
                            void Haptics.selectionAsync();
                            setSelectedAmountFc(amt);
                            setCustomAmountText(String(amt));
                          }}
                          style={({ pressed }) => [
                            styles.amountChip,
                            isSelected && styles.amountChipActive,
                            pressed && styles.pressedScale,
                          ]}
                        >
                          <Text
                            style={[
                              styles.amountChipText,
                              isSelected && styles.amountChipTextActive,
                            ]}
                          >
                            {amt} FC
                          </Text>
                        </Pressable>
                      );
                    })}
                  </View>

                  <View style={styles.customAmountRow}>
                    <TextInput
                      value={customAmountText}
                      onChangeText={handleCustomAmountChange}
                      placeholder="Custom (1–500 FC)"
                      placeholderTextColor={WOOD_THEME.inkMuted}
                      keyboardType="number-pad"
                      maxLength={3}
                      accessibilityLabel="Custom offering amount in Frost Coins"
                      style={styles.customAmountInput}
                    />
                    <Pressable
                      accessibilityRole="button"
                      disabled={maxOfferingFc < 1}
                      onPress={() => {
                        void Haptics.selectionAsync();
                        setSelectedAmountFc(maxOfferingFc);
                        setCustomAmountText(
                          maxOfferingFc > 0 ? String(maxOfferingFc) : '',
                        );
                      }}
                      style={({ pressed }) => [
                        styles.maxChipBtn,
                        maxOfferingFc < 1 && styles.btnDisabled,
                        pressed && maxOfferingFc >= 1 && styles.pressedScale,
                      ]}
                    >
                      <Text style={styles.maxChipText}>Max</Text>
                    </Pressable>
                  </View>

                  <Text style={styles.splitPreviewText}>
                    {splitPreviewText}
                  </Text>
                  <Text style={styles.ledgerLine}>
                    Mayor donations of 10+ FC earn approval from every follower
                    of this faith.
                  </Text>

                  <Pressable
                    accessibilityRole="button"
                    disabled={busy || !canAffordSelected}
                    onPress={() => {
                      void handleDonate();
                    }}
                    style={({ pressed }) => [
                      styles.donateCtaBtn,
                      (busy || !canAffordSelected) && styles.btnDisabled,
                      pressed &&
                        canAffordSelected &&
                        !busy &&
                        styles.pressedScale,
                    ]}
                  >
                    <Text style={styles.donateCtaText}>
                      {busy
                        ? 'Donating…'
                        : !isValidAmount
                          ? 'Enter 1–500 FC'
                          : canAffordSelected
                            ? `Donate ${selectedAmountFc} FC`
                            : `Need ${shortfallFc} more FC`}
                    </Text>
                  </Pressable>
                </View>

                <View style={styles.roleSection}>
                  <Text style={styles.sectionLabel}>
                    MEMBERSHIP &amp; CALLING
                  </Text>
                  <View style={styles.roleBtnRow}>
                    <Pressable
                      accessibilityRole="button"
                      disabled={busy}
                      onPress={() => {
                        void handleToggleFaith();
                      }}
                      style={({ pressed }) => [
                        isMember ? styles.leaveBtn : styles.joinBtn,
                        busy && styles.btnDisabled,
                        pressed && !busy && styles.pressedScale,
                      ]}
                    >
                      <Text
                        style={
                          isMember ? styles.leaveBtnText : styles.joinBtnText
                        }
                      >
                        {isMember ? 'Leave Faith' : 'Join Faith'}
                      </Text>
                    </Pressable>

                    {!isPriestOfThisFaith && (
                      <Pressable
                        accessibilityRole="button"
                        disabled={busy}
                        onPress={() => {
                          void handleBecomePriest();
                        }}
                        style={({ pressed }) => [
                          styles.priestBtn,
                          busy && styles.btnDisabled,
                          pressed && !busy && styles.pressedScale,
                        ]}
                      >
                        <Text style={styles.priestBtnText}>Become Priest</Text>
                      </Pressable>
                    )}
                  </View>
                  <Text style={styles.ledgerLine}>
                    Priest perks: automatic payday follower tithes, equal
                    offering shares, rent-free quarters &amp; congregation
                    election support.
                  </Text>
                </View>

                {isPriestOfThisFaith && (
                  <>
                    <View style={styles.announceCard}>
                      <Text style={styles.sectionLabel}>
                        PROCLAIM SHARED BELIEF
                      </Text>
                      <TextInput
                        value={beliefInput}
                        onChangeText={setBeliefInput}
                        placeholder="Write the creed every follower shares..."
                        placeholderTextColor={WOOD_THEME.inkMuted}
                        maxLength={220}
                        multiline
                        style={styles.beliefInput}
                      />
                      <View style={styles.roleBtnRow}>
                        <Pressable
                          accessibilityRole="button"
                          disabled={busy || beliefInput.trim().length < 8}
                          onPress={() => {
                            void handleUpdateBelief(false);
                          }}
                          style={({ pressed }) => [
                            styles.joinBtn,
                            (busy || beliefInput.trim().length < 8) &&
                              styles.btnDisabled,
                            pressed &&
                              !busy &&
                              beliefInput.trim().length >= 8 &&
                              styles.pressedScale,
                          ]}
                        >
                          <Text style={styles.joinBtnText}>Save Belief</Text>
                        </Pressable>
                        <Pressable
                          accessibilityRole="button"
                          disabled={busy}
                          onPress={() => {
                            void handleUpdateBelief(true);
                          }}
                          style={({ pressed }) => [
                            styles.priestBtn,
                            busy && styles.btnDisabled,
                            pressed && !busy && styles.pressedScale,
                          ]}
                        >
                          <Text style={styles.priestBtnText}>
                            Generate Belief
                          </Text>
                        </Pressable>
                      </View>
                    </View>

                    <View style={styles.announceCard}>
                      <Text style={styles.sectionLabel}>
                        PRIEST TOWN ANNOUNCEMENT
                      </Text>
                      <TextInput
                        value={announcementText}
                        onChangeText={setAnnouncementText}
                        placeholder="Write a message to the whole town..."
                        placeholderTextColor={WOOD_THEME.inkMuted}
                        maxLength={220}
                        style={styles.announceInput}
                      />
                      <Pressable
                        accessibilityRole="button"
                        disabled={busy || announcementText.trim().length === 0}
                        onPress={() => {
                          void handlePriestAnnouncement();
                        }}
                        style={({ pressed }) => [
                          styles.announceCtaBtn,
                          (busy || announcementText.trim().length === 0) &&
                            styles.btnDisabled,
                          pressed &&
                            !busy &&
                            announcementText.trim().length > 0 &&
                            styles.pressedScale,
                        ]}
                      >
                        <Text style={styles.joinBtnText}>Announce to Town</Text>
                      </Pressable>
                    </View>
                  </>
                )}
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
    borderTopWidth: 2,
    borderColor: WOOD_THEME.sheetBorder,
    maxHeight: '90%',
    paddingBottom: 24,
  },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 16,
    paddingTop: 16,
    paddingBottom: 12,
    borderBottomWidth: 1,
    borderBottomColor: WOOD_THEME.cardBorder,
  },
  headerTextCol: {
    flex: 1,
    paddingRight: 12,
  },
  kicker: {
    fontSize: 11,
    fontWeight: '800',
    letterSpacing: 0.9,
    color: WOOD_THEME.inkSecondary,
  },
  title: {
    fontSize: 20,
    fontWeight: '800',
    color: WOOD_THEME.inkPrimary,
    marginTop: 2,
  },
  closeBtn: {
    width: 44,
    height: 44,
    borderRadius: 12,
    backgroundColor: WOOD_THEME.closeBg,
    alignItems: 'center',
    justifyContent: 'center',
  },
  closeBtnText: {
    color: WOOD_THEME.inkOnDark,
    fontSize: 16,
    fontWeight: '800',
  },
  content: {
    paddingHorizontal: 16,
    paddingTop: 16,
    paddingBottom: 16,
    gap: 16,
  },
  artFrame: {
    height: 152,
    borderRadius: 16,
    backgroundColor: WOOD_THEME.cardBg,
    borderWidth: 1,
    borderColor: 'rgba(0, 0, 0, 0.10)',
    alignItems: 'center',
    justifyContent: 'center',
    overflow: 'hidden',
  },
  artImage: {
    width: '100%',
    height: '100%',
  },
  loadingWrap: {
    paddingVertical: 24,
    alignItems: 'center',
    gap: 8,
  },
  loadingText: {
    fontSize: 13,
    color: WOOD_THEME.inkSecondary,
  },
  faithSection: {
    gap: 8,
  },
  faithTitle: {
    fontSize: 18,
    fontWeight: '800',
    color: WOOD_THEME.inkPrimary,
  },
  beliefBox: {
    borderRadius: 12,
    paddingHorizontal: 12,
    paddingVertical: 10,
    backgroundColor: WOOD_THEME.cardHighlightBg,
    borderWidth: 1,
    borderColor: WOOD_THEME.ctaGoldBorder,
    gap: 4,
  },
  beliefLabel: {
    fontSize: 10,
    fontWeight: '800',
    letterSpacing: 0.8,
    color: WOOD_THEME.inkHeading,
  },
  beliefQuote: {
    fontSize: 13.5,
    fontStyle: 'italic',
    color: WOOD_THEME.inkPrimary,
    lineHeight: 19,
  },
  beliefAuthor: {
    fontSize: 11.5,
    fontWeight: '600',
    color: WOOD_THEME.inkSecondary,
  },
  customAmountRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  customAmountInput: {
    flex: 1,
    minHeight: 44,
    borderRadius: 10,
    borderWidth: 1,
    borderColor: WOOD_THEME.cardBorder,
    backgroundColor: WOOD_THEME.sheetBg,
    paddingHorizontal: 12,
    fontSize: 14,
    fontWeight: '700',
    color: WOOD_THEME.inkPrimary,
    fontVariant: ['tabular-nums'],
  },
  maxChipBtn: {
    minHeight: 44,
    minWidth: 64,
    paddingHorizontal: 12,
    borderRadius: 10,
    backgroundColor: WOOD_THEME.tabInactiveBg,
    borderWidth: 1,
    borderColor: WOOD_THEME.cardBorder,
    alignItems: 'center',
    justifyContent: 'center',
  },
  maxChipText: {
    fontSize: 13,
    fontWeight: '800',
    color: WOOD_THEME.inkHeading,
  },
  beliefInput: {
    minHeight: 68,
    borderRadius: 10,
    borderWidth: 1,
    borderColor: WOOD_THEME.cardBorder,
    backgroundColor: WOOD_THEME.sheetBg,
    paddingHorizontal: 12,
    paddingVertical: 10,
    fontSize: 13.5,
    color: WOOD_THEME.inkPrimary,
    textAlignVertical: 'top',
  },
  statsStrip: {
    flexDirection: 'row',
    alignItems: 'center',
    marginTop: 4,
    paddingVertical: 12,
    borderTopWidth: 1,
    borderBottomWidth: 1,
    borderColor: WOOD_THEME.cardBorder,
  },
  statCell: {
    flex: 1,
    alignItems: 'center',
    gap: 2,
  },
  statDivider: {
    width: 1,
    height: 28,
    backgroundColor: WOOD_THEME.cardBorder,
  },
  statValue: {
    fontSize: 16,
    fontWeight: '800',
    color: WOOD_THEME.inkPrimary,
    fontVariant: ['tabular-nums'],
  },
  statLabel: {
    fontSize: 11,
    fontWeight: '600',
    color: WOOD_THEME.inkMuted,
  },
  priestLine: {
    fontSize: 12.5,
    color: WOOD_THEME.inkSecondary,
    fontWeight: '600',
    marginTop: 2,
  },
  ledgerLine: {
    fontSize: 11.5,
    color: WOOD_THEME.inkMuted,
    fontWeight: '600',
    fontVariant: ['tabular-nums'],
  },
  successBanner: {
    borderRadius: 12,
    paddingHorizontal: 12,
    paddingVertical: 10,
    backgroundColor: WOOD_THEME.badgeGoldBg,
    borderWidth: 1,
    borderColor: WOOD_THEME.ctaGreenBg,
  },
  successText: {
    fontSize: 12.5,
    fontWeight: '700',
    color: WOOD_THEME.ctaGreenBg,
  },
  errorBanner: {
    borderRadius: 12,
    paddingHorizontal: 12,
    paddingVertical: 10,
    backgroundColor: WOOD_THEME.ctaDangerSoftBg,
    borderWidth: 1,
    borderColor: WOOD_THEME.ctaDangerBg,
  },
  errorText: {
    fontSize: 12.5,
    fontWeight: '700',
    color: WOOD_THEME.ctaDangerText,
  },
  donateCard: {
    borderRadius: 16,
    padding: 12,
    backgroundColor: WOOD_THEME.cardBg,
    borderWidth: 1,
    borderColor: WOOD_THEME.cardBorder,
    gap: 12,
  },
  donateHeaderRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  sectionLabel: {
    fontSize: 11,
    fontWeight: '800',
    letterSpacing: 0.8,
    color: WOOD_THEME.inkSecondary,
  },
  walletLabel: {
    fontSize: 12,
    fontWeight: '700',
    color: WOOD_THEME.inkHeading,
    fontVariant: ['tabular-nums'],
  },
  amountChipRow: {
    flexDirection: 'row',
    gap: 8,
  },
  amountChip: {
    flex: 1,
    minHeight: 44,
    borderRadius: 10,
    backgroundColor: WOOD_THEME.tabInactiveBg,
    borderWidth: 1.5,
    borderColor: WOOD_THEME.cardBorder,
    alignItems: 'center',
    justifyContent: 'center',
  },
  amountChipActive: {
    backgroundColor: WOOD_THEME.cardHighlightBg,
    borderColor: WOOD_THEME.ctaGoldBorder,
  },
  amountChipText: {
    fontSize: 13.5,
    fontWeight: '700',
    color: WOOD_THEME.inkSecondary,
    fontVariant: ['tabular-nums'],
  },
  amountChipTextActive: {
    color: WOOD_THEME.inkPrimary,
    fontWeight: '800',
  },
  splitPreviewText: {
    fontSize: 12,
    color: WOOD_THEME.inkMuted,
    lineHeight: 16,
  },
  donateCtaBtn: {
    minHeight: 48,
    borderRadius: 12,
    backgroundColor: WOOD_THEME.ctaGoldBg,
    borderWidth: 1,
    borderColor: WOOD_THEME.ctaGoldBorder,
    alignItems: 'center',
    justifyContent: 'center',
  },
  donateCtaText: {
    fontSize: 15,
    fontWeight: '900',
    color: WOOD_THEME.inkPrimary,
    fontVariant: ['tabular-nums'],
  },
  roleSection: {
    gap: 8,
  },
  roleBtnRow: {
    flexDirection: 'row',
    gap: 10,
  },
  joinBtn: {
    flex: 1,
    minHeight: 46,
    borderRadius: 12,
    backgroundColor: WOOD_THEME.ctaWoodBg,
    alignItems: 'center',
    justifyContent: 'center',
  },
  joinBtnText: {
    color: WOOD_THEME.inkOnDark,
    fontSize: 14,
    fontWeight: '800',
  },
  leaveBtn: {
    flex: 1,
    minHeight: 46,
    borderRadius: 12,
    backgroundColor: WOOD_THEME.tabInactiveBg,
    borderWidth: 1,
    borderColor: WOOD_THEME.cardBorder,
    alignItems: 'center',
    justifyContent: 'center',
  },
  leaveBtnText: {
    color: WOOD_THEME.inkPrimary,
    fontSize: 14,
    fontWeight: '700',
  },
  priestBtn: {
    flex: 1,
    minHeight: 46,
    borderRadius: 12,
    backgroundColor: WOOD_THEME.cardHighlightBg,
    borderWidth: 1.5,
    borderColor: WOOD_THEME.ctaGoldBorder,
    alignItems: 'center',
    justifyContent: 'center',
  },
  priestBtnText: {
    color: WOOD_THEME.inkHeading,
    fontSize: 14,
    fontWeight: '800',
  },
  announceCard: {
    borderRadius: 16,
    padding: 12,
    backgroundColor: WOOD_THEME.cardBg,
    borderWidth: 1,
    borderColor: WOOD_THEME.cardBorder,
    gap: 10,
  },
  announceInput: {
    minHeight: 44,
    borderRadius: 10,
    borderWidth: 1,
    borderColor: WOOD_THEME.cardBorder,
    backgroundColor: WOOD_THEME.sheetBg,
    paddingHorizontal: 12,
    fontSize: 13.5,
    color: WOOD_THEME.inkPrimary,
  },
  announceCtaBtn: {
    minHeight: 46,
    borderRadius: 12,
    backgroundColor: WOOD_THEME.ctaWoodBg,
    alignItems: 'center',
    justifyContent: 'center',
  },
  pressedScale: {
    transform: [{ scale: 0.96 }],
  },
  btnDisabled: {
    opacity: 0.45,
  },
});
