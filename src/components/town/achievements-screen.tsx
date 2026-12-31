import { FlashList } from '@shopify/flash-list';
import * as Haptics from 'expo-haptics';
import { Image } from 'expo-image';
import { useIsFocused } from 'expo-router/react-navigation';
import { SymbolView } from 'expo-symbols';
import * as WebBrowser from 'expo-web-browser';
import { useEffect, useState } from 'react';
import {
  ActivityIndicator,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  View,
} from 'react-native';

import { WOOD_THEME } from '@/components/town/wood-theme';
import {
  ACHIEVEMENT_CATEGORIES,
  ANVIL_ACHIEVEMENT_CATALOG,
  TREASURY_EMBLEM_URLS,
  type AchievementCategory,
} from '@/constants/phase4-catalog';
import {
  ensureLocalSuiWallet,
  signAndExecuteSuiTransaction,
} from '@/lib/sui-wallet';
import {
  buildRedeemVoucherTransaction,
  fetchOwnedRewardVouchers,
  formatMistToSui,
  getSuiScanTxUrl,
  type OwnedRewardVoucher,
} from '@/lib/sui/sui-client';
import {
  claimAchievementReward,
  fetchAchievements,
  type AchievementProgressRecord,
} from '@/lib/sync/phase4-sync';

type AchievementFilter = 'All' | AchievementCategory;

type AchievementRow =
  | { readonly rowKind: 'SKELETON'; readonly key: string }
  | {
      readonly rowKind: 'BADGE';
      readonly key: string;
      readonly badge: AchievementProgressRecord;
    };

const SKELETON_ROWS: readonly AchievementRow[] = [
  { rowKind: 'SKELETON', key: 'ach_skel_1' },
  { rowKind: 'SKELETON', key: 'ach_skel_2' },
  { rowKind: 'SKELETON', key: 'ach_skel_3' },
  { rowKind: 'SKELETON', key: 'ach_skel_4' },
];

function buildSeededAchievements(): readonly AchievementProgressRecord[] {
  const list: AchievementProgressRecord[] = [];

  for (const seed of ANVIL_ACHIEVEMENT_CATALOG) {
    list.push({
      achievementId: seed.achievementId,
      title: seed.title,
      description: seed.description,
      category: seed.category,
      progress: 0,
      target: seed.targetProgress,
      status: 'LOCKED',
      voucherRewardMist: seed.voucherRewardMist,
      imageUrl: seed.imageUrl,
      unlockedAtMs: null,
      claimedAtMs: null,
      txDigest: null,
    });
  }

  return list;
}

function triggerHapticSuccess(): void {
  if (process.env.EXPO_OS === 'web') {
    return;
  }

  void Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);
}

export function AchievementsScreen() {
  const [selectedCategory, setSelectedCategory] =
    useState<AchievementFilter>('All');

  const [badges, setBadges] = useState<readonly AchievementProgressRecord[]>(
    () => buildSeededAchievements()
  );

  const [voucherBalanceMist, setVoucherBalanceMist] = useState<bigint>(0n);

  const [ownedVouchers, setOwnedVouchers] = useState<
    readonly OwnedRewardVoucher[]
  >([]);

  const [redeemingVoucherId, setRedeemingVoucherId] = useState<string | null>(
    null
  );

  const [redeemTxDigest, setRedeemTxDigest] = useState<string | null>(null);
  const [unlockedCount, setUnlockedCount] = useState<number>(0);
  const [isInitialLoading, setIsInitialLoading] = useState<boolean>(true);
  const [isRefreshing, setIsRefreshing] = useState<boolean>(false);
  const [claimingId, setClaimingId] = useState<string | null>(null);
  const [bannerError, setBannerError] = useState<string | null>(null);
  const [actionFeedback, setActionFeedback] = useState<string | null>(null);

  const loadAchievements = async (showSpinner: boolean): Promise<void> => {
    if (showSpinner) {
      setIsRefreshing(true);
    }

    setBannerError(null);

    const [achRes, walletRes] = await Promise.allSettled([
      fetchAchievements(),
      ensureLocalSuiWallet().then((w) => fetchOwnedRewardVouchers(w.suiAddress)),
    ]);

    if (achRes.status === 'fulfilled' && achRes.value.ok) {
      setBadges(achRes.value.data.items);
      setVoucherBalanceMist(achRes.value.data.rewardVoucherBalanceMist);
      setUnlockedCount(achRes.value.data.unlockedCount);
    } else if (achRes.status === 'fulfilled' && !achRes.value.ok) {
      setBannerError(achRes.value.error);
    } else {
      setBannerError('Could not load achievements.');
    }

    if (walletRes.status === 'fulfilled') {
      setOwnedVouchers(walletRes.value);
    }

    setIsInitialLoading(false);
    setIsRefreshing(false);
  };

  const isFocused = useIsFocused();

  useEffect(() => {
    if (!isFocused) {
      return;
    }

    let cancelled = false;

    const runLoad = async (): Promise<void> => {
      const [achRes, walletRes] = await Promise.allSettled([
        fetchAchievements(),
        ensureLocalSuiWallet().then((w) => fetchOwnedRewardVouchers(w.suiAddress)),
      ]);

      if (cancelled) {
        return;
      }

      if (achRes.status === 'fulfilled' && achRes.value.ok) {
        setBadges(achRes.value.data.items);
        setVoucherBalanceMist(achRes.value.data.rewardVoucherBalanceMist);
        setUnlockedCount(achRes.value.data.unlockedCount);
        setBannerError(null);
      } else if (achRes.status === 'fulfilled' && !achRes.value.ok) {
        setBannerError(achRes.value.error);
      }

      if (walletRes.status === 'fulfilled') {
        setOwnedVouchers(walletRes.value);
      }

      setIsInitialLoading(false);
    };

    void runLoad();

    return () => {
      cancelled = true;
    };
  }, [isFocused]);

  const handleRedeemVoucher = async (
    voucher: OwnedRewardVoucher
  ): Promise<void> => {
    if (voucher.redeemed || voucher.suiAmountMist <= 0n) {
      return;
    }

    setRedeemingVoucherId(voucher.objectId);
    setRedeemTxDigest(null);
    setActionFeedback(null);
    setBannerError(null);

    try {
      const execRes = await signAndExecuteSuiTransaction({
        buildTx: (tx) => {
          buildRedeemVoucherTransaction(tx, {
            voucherObjectId: voucher.objectId,
          });
        },
        waitForFinality: true,
      });

      if (execRes.txDigest.length > 0) {
        setRedeemTxDigest(execRes.txDigest);
      }

      if (execRes.error !== null) {
        setBannerError(execRes.error);

        return;
      }

      triggerHapticSuccess();
      setActionFeedback(
        `Redeemed ${formatMistToSui(voucher.suiAmountMist, 4)} SUI reward!`
      );
      void loadAchievements(false);
    } catch (err) {
      setBannerError(
        err instanceof Error
          ? err.message
          : 'Could not redeem reward right now.'
      );
    } finally {
      setRedeemingVoucherId(null);
    }
  };

  const handleClaim = async (badge: AchievementProgressRecord): Promise<void> => {
    setClaimingId(badge.achievementId);
    setActionFeedback(null);
    setBannerError(null);

    const res = await claimAchievementReward(badge.achievementId);

    setClaimingId(null);

    if (res.ok) {
      triggerHapticSuccess();
      setActionFeedback(
        res.data.message ??
          `Claimed ${badge.title} (+${formatMistToSui(
            res.data.voucherRewardMist > 0n
              ? res.data.voucherRewardMist
              : badge.voucherRewardMist,
            2
          )} SUI reward).`
      );
      void loadAchievements(false);

      return;
    }

    setBannerError(res.error);
  };

  const rows: AchievementRow[] = [];

  if (isInitialLoading && bannerError === null && unlockedCount === 0) {
    for (const skel of SKELETON_ROWS) {
      rows.push(skel);
    }
  } else {
    for (const badge of badges) {
      if (selectedCategory === 'All' || badge.category === selectedCategory) {
        rows.push({
          rowKind: 'BADGE',
          key: badge.achievementId,
          badge,
        });
      }
    }
  }

  const redeemableVouchers: OwnedRewardVoucher[] = [];
  const redeemableByAchievementId = new Map<string, OwnedRewardVoucher>();

  for (const v of ownedVouchers) {
    if (!v.redeemed && v.suiAmountMist > 0n) {
      redeemableVouchers.push(v);
      redeemableByAchievementId.set(v.achievementId, v);
    }
  }

  const listHeader = (
    <View style={styles.headerContainer}>
      <View style={styles.voucherCard}>
        <View style={styles.voucherTopRow}>
          <View style={styles.voucherIconWrap}>
            <Image
              source={{ uri: TREASURY_EMBLEM_URLS.rewardVoucher }}
              recyclingKey="voucher-emblem"
              contentFit="cover"
              cachePolicy="memory-disk"
              style={styles.voucherImage}
            />
          </View>
          <View style={styles.voucherInfo}>
            <Text style={styles.eyebrow}>REWARD BALANCE</Text>
            <Text selectable style={styles.voucherBalance}>
              {formatMistToSui(voucherBalanceMist, 2)} SUI
            </Text>
            <Text style={styles.voucherSub}>
              {unlockedCount} / {ANVIL_ACHIEVEMENT_CATALOG.length} badges unlocked
            </Text>
          </View>
        </View>
        <Text style={styles.policyNote}>
          Badges and rewards are tracked automatically and funded from the
          Reward Pool, separate from the Town Reserve.
        </Text>
      </View>

      {actionFeedback !== null && (
        <View style={styles.successBanner}>
          <Text style={styles.successBannerText}>{actionFeedback}</Text>
          {redeemTxDigest !== null && (
            <Pressable
              onPress={() => {
                void WebBrowser.openBrowserAsync(
                  getSuiScanTxUrl(redeemTxDigest)
                );
              }}
              style={({ pressed }) => [
                styles.receiptLinkBtn,
                pressed && styles.pressedScale,
              ]}
            >
              <Text style={styles.receiptLinkText}>View Receipt</Text>
            </Pressable>
          )}
        </View>
      )}

      {redeemableVouchers.length > 0 && (
        <View style={styles.voucherCard}>
          <Text style={styles.eyebrow}>
            READY TO REDEEM ({redeemableVouchers.length})
          </Text>
          {redeemableVouchers.map((voucher) => {
            const busy = redeemingVoucherId === voucher.objectId;

            return (
              <View key={voucher.objectId} style={styles.redeemRow}>
                <View style={styles.voucherInfo}>
                  <Text style={styles.badgeTitle} numberOfLines={1}>
                    {voucher.achievementId || 'Achievement Reward'}
                  </Text>
                  <Text style={styles.voucherSub}>
                    {formatMistToSui(voucher.suiAmountMist, 4)} SUI ready to
                    redeem
                  </Text>
                </View>
                <Pressable
                  disabled={busy}
                  onPress={() => {
                    void handleRedeemVoucher(voucher);
                  }}
                  style={({ pressed }) => [
                    styles.claimBtn,
                    busy && styles.btnDisabled,
                    pressed && styles.pressedScale,
                  ]}
                >
                  {busy ? (
                    <ActivityIndicator
                      size="small"
                      color={WOOD_THEME.inkPrimary}
                    />
                  ) : (
                    <Text style={styles.claimBtnText}>Redeem Reward</Text>
                  )}
                </Pressable>
              </View>
            );
          })}
        </View>
      )}

      {bannerError !== null && (
        <View style={styles.errorBanner}>
          <Text selectable style={styles.errorBannerText}>
            {bannerError}
          </Text>
          <Pressable
            onPress={() => {
              void loadAchievements(true);
            }}
            style={({ pressed }) => [
              styles.retryPill,
              pressed && styles.pressedScale,
            ]}
          >
            <Text style={styles.retryPillText}>Retry</Text>
          </Pressable>
        </View>
      )}

      <ScrollView
        horizontal
        showsHorizontalScrollIndicator={false}
        contentContainerStyle={styles.filterRow}
      >
        {ACHIEVEMENT_CATEGORIES.map((category) => {
          const active = selectedCategory === category;

          return (
            <Pressable
              key={category}
              accessibilityRole="tab"
              accessibilityState={{ selected: active }}
              onPress={() => {
                setSelectedCategory(category);
              }}
              style={({ pressed }) => [
                styles.filterPill,
                active && styles.filterPillActive,
                pressed && styles.pressedScale,
              ]}
            >
              <Text
                style={[
                  styles.filterPillText,
                  active && styles.filterPillTextActive,
                ]}
              >
                {category}
              </Text>
            </Pressable>
          );
        })}
      </ScrollView>
    </View>
  );

  return (
    <View style={styles.screenRoot}>
      <FlashList
        data={rows}
        keyExtractor={(row) => row.key}
        getItemType={(row) => row.rowKind}
        contentInsetAdjustmentBehavior="automatic"
        contentContainerStyle={styles.listContent}
        ListHeaderComponent={listHeader}
        refreshing={isRefreshing}
        onRefresh={() => {
          void loadAchievements(true);
        }}
        ListEmptyComponent={() => (
          <View style={styles.emptyCard}>
            <SymbolView
              name={{
                ios: 'rosette',
                android: 'military_tech',
                web: 'military_tech',
              }}
              tintColor={WOOD_THEME.inkMuted}
              size={30}
            />
            <Text style={styles.emptyTitle}>No Badges in This Category</Text>
            <Text style={styles.emptyBody}>
              Choose another filter above to inspect all 18 Frostpeak Valley
              achievements.
            </Text>
          </View>
        )}
        renderItem={({ item: row }) => {
          if (row.rowKind === 'SKELETON') {
            return (
              <View style={styles.skeletonCard}>
                <View style={styles.skeletonThumb} />
                <View style={styles.skeletonBody}>
                  <View style={styles.skeletonLineWide} />
                  <View style={styles.skeletonLineShort} />
                  <View style={styles.skeletonBar} />
                </View>
              </View>
            );
          }

          const badge = row.badge;

          const pct = Math.min(
            100,
            Math.max(0, Math.round((badge.progress / Math.max(1, badge.target)) * 100))
          );

          const isLocked = badge.status === 'LOCKED';
          const isClaimed = badge.status === 'CLAIMED';
          const isUnlocked = badge.status === 'UNLOCKED';
          const isBusy = claimingId === badge.achievementId;

          const matchingVoucher = redeemableByAchievementId.get(
            badge.achievementId
          );

          const isRedeemingThis =
            matchingVoucher !== undefined &&
            redeemingVoucherId === matchingVoucher.objectId;

          return (
            <View
              style={[
                styles.badgeCard,
                isLocked && styles.badgeCardLocked,
              ]}
            >
              <View style={styles.badgeArtFrame}>
                {badge.imageUrl !== null ? (
                  <Image
                    source={{ uri: badge.imageUrl }}
                    recyclingKey={badge.achievementId}
                    contentFit="cover"
                    cachePolicy="memory-disk"
                    style={[
                      styles.badgeImage,
                      isLocked && styles.badgeImageLocked,
                    ]}
                  />
                ) : (
                  <SymbolView
                    name={{
                      ios: 'rosette',
                      android: 'military_tech',
                      web: 'military_tech',
                    }}
                    tintColor={WOOD_THEME.ctaGoldBorder}
                    size={30}
                  />
                )}
              </View>

              <View style={styles.badgeBody}>
                <View style={styles.badgeTopRow}>
                  <Text style={styles.badgeTitle} numberOfLines={1}>
                    {badge.title}
                  </Text>
                  <View
                    style={[
                      styles.statusBadge,
                      isClaimed && styles.statusBadgeClaimed,
                      isUnlocked && styles.statusBadgeUnlocked,
                    ]}
                  >
                    <Text
                      style={[
                        styles.statusBadgeText,
                        isClaimed && styles.statusBadgeTextClaimed,
                        isUnlocked && styles.statusBadgeTextUnlocked,
                      ]}
                    >
                      {isClaimed
                        ? 'Claimed'
                        : isUnlocked
                          ? 'Unlocked'
                          : 'Locked'}
                    </Text>
                  </View>
                </View>

                <Text style={styles.badgeDesc} numberOfLines={2}>
                  {badge.description}
                </Text>

                <View style={styles.progressRow}>
                  <View style={styles.progressTrack}>
                    <View
                      style={[
                        styles.progressFill,
                        { width: `${pct}%` },
                        isClaimed && styles.progressFillDone,
                      ]}
                    />
                  </View>
                  <Text style={styles.progressLabel}>
                    {badge.progress}/{badge.target}
                  </Text>
                </View>

                <View style={styles.badgeBottomRow}>
                  <Text style={styles.rewardLabel} numberOfLines={1}>
                    {badge.category} · +{formatMistToSui(badge.voucherRewardMist, 2)}{' '}
                    SUI
                  </Text>

                  {isUnlocked ? (
                    <Pressable
                      disabled={isBusy}
                      onPress={() => {
                        void handleClaim(badge);
                      }}
                      style={({ pressed }) => [
                        styles.claimBtn,
                        isBusy && styles.btnDisabled,
                        pressed && styles.pressedScale,
                      ]}
                    >
                      {isBusy ? (
                        <ActivityIndicator
                          size="small"
                          color={WOOD_THEME.inkPrimary}
                        />
                      ) : (
                        <Text style={styles.claimBtnText}>Claim Reward</Text>
                      )}
                    </Pressable>
                  ) : (
                    <View style={styles.badgeActionsRow}>
                      {matchingVoucher !== undefined && (
                        <Pressable
                          disabled={isRedeemingThis}
                          onPress={() => {
                            void handleRedeemVoucher(matchingVoucher);
                          }}
                          style={({ pressed }) => [
                            styles.claimBtn,
                            isRedeemingThis && styles.btnDisabled,
                            pressed && styles.pressedScale,
                          ]}
                        >
                          {isRedeemingThis ? (
                            <ActivityIndicator
                              size="small"
                              color={WOOD_THEME.inkPrimary}
                            />
                          ) : (
                            <Text style={styles.claimBtnText}>
                              Redeem Reward
                            </Text>
                          )}
                        </Pressable>
                      )}
                      {isClaimed && badge.txDigest !== null && (
                        <Pressable
                          onPress={() => {
                            if (badge.txDigest !== null) {
                              void WebBrowser.openBrowserAsync(
                                getSuiScanTxUrl(badge.txDigest)
                              );
                            }
                          }}
                          style={({ pressed }) => [
                            styles.receiptLinkBtn,
                            pressed && styles.pressedScale,
                          ]}
                        >
                          <Text style={styles.receiptLinkText}>
                            View Receipt
                          </Text>
                        </Pressable>
                      )}
                    </View>
                  )}
                </View>
              </View>
            </View>
          );
        }}
      />
    </View>
  );
}

const styles = StyleSheet.create({
  screenRoot: {
    flex: 1,
    backgroundColor: WOOD_THEME.sheetBg,
  },
  listContent: {
    padding: 14,
    paddingBottom: 32,
  },
  headerContainer: {
    gap: 10,
    marginBottom: 10,
  },
  voucherCard: {
    backgroundColor: WOOD_THEME.cardBg,
    borderRadius: 24,
    borderCurve: 'continuous',
    borderWidth: 2,
    borderColor: WOOD_THEME.sheetBorder,
    padding: 14,
    gap: 10,
  },
  voucherTopRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
  },
  voucherIconWrap: {
    width: 52,
    height: 52,
    borderRadius: 10,
    borderCurve: 'continuous',
    overflow: 'hidden',
    backgroundColor: WOOD_THEME.badgeGoldBg,
    borderWidth: 1,
    borderColor: WOOD_THEME.imageOutline,
    flexShrink: 0,
  },
  voucherImage: {
    width: 52,
    height: 52,
  },
  voucherInfo: {
    flex: 1,
    minWidth: 0,
    gap: 2,
  },
  eyebrow: {
    color: WOOD_THEME.inkMuted,
    fontSize: 10,
    fontWeight: '800',
    letterSpacing: 0.7,
    fontVariant: ['tabular-nums'],
  },
  voucherBalance: {
    color: WOOD_THEME.inkPrimary,
    fontSize: 21,
    fontWeight: '900',
    fontVariant: ['tabular-nums'],
  },
  voucherSub: {
    color: WOOD_THEME.inkSecondary,
    fontSize: 12,
    fontWeight: '700',
    fontVariant: ['tabular-nums'],
  },
  policyNote: {
    color: WOOD_THEME.inkSecondary,
    fontSize: 11.5,
    lineHeight: 16,
  },
  successBanner: {
    backgroundColor: WOOD_THEME.cardBg,
    borderRadius: 18,
    borderCurve: 'continuous',
    borderWidth: 1.5,
    borderColor: WOOD_THEME.ctaGreenBg,
    padding: 12,
    gap: 4,
  },
  successBannerText: {
    color: WOOD_THEME.ctaGreenBg,
    fontSize: 12,
    fontWeight: '800',
  },
  errorBanner: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    backgroundColor: WOOD_THEME.ctaDangerSoftBg,
    borderRadius: 18,
    borderCurve: 'continuous',
    borderWidth: 1.5,
    borderColor: WOOD_THEME.ctaDangerBg,
    padding: 10,
  },
  errorBannerText: {
    flex: 1,
    flexShrink: 1,
    color: WOOD_THEME.ctaDangerText,
    fontSize: 11.5,
    fontWeight: '700',
  },
  retryPill: {
    minHeight: 44,
    minWidth: 44,
    borderRadius: 8,
    borderCurve: 'continuous',
    backgroundColor: WOOD_THEME.ctaDangerBg,
    paddingHorizontal: 12,
    alignItems: 'center',
    justifyContent: 'center',
    flexShrink: 0,
  },
  retryPillText: {
    color: WOOD_THEME.inkOnDark,
    fontSize: 11,
    fontWeight: '800',
  },
  filterRow: {
    flexDirection: 'row',
    gap: 8,
    paddingVertical: 2,
  },
  filterPill: {
    minHeight: 44,
    minWidth: 44,
    borderRadius: 999,
    borderCurve: 'continuous',
    backgroundColor: WOOD_THEME.tabInactiveBg,
    borderWidth: 1.5,
    borderColor: WOOD_THEME.cardBorder,
    paddingHorizontal: 14,
    alignItems: 'center',
    justifyContent: 'center',
  },
  filterPillActive: {
    backgroundColor: WOOD_THEME.tabActiveBg,
    borderColor: WOOD_THEME.tabActiveBorder,
  },
  filterPillText: {
    color: WOOD_THEME.inkSecondary,
    fontSize: 12,
    fontWeight: '800',
  },
  filterPillTextActive: {
    color: WOOD_THEME.inkPrimary,
  },
  badgeCard: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    backgroundColor: WOOD_THEME.cardBg,
    borderRadius: 22,
    borderCurve: 'continuous',
    borderWidth: 1.5,
    borderColor: WOOD_THEME.cardBorder,
    padding: 12,
    marginBottom: 10,
  },
  badgeCardLocked: {
    backgroundColor: WOOD_THEME.cardMutedBg,
  },
  badgeArtFrame: {
    width: 68,
    height: 68,
    borderRadius: 10,
    borderCurve: 'continuous',
    overflow: 'hidden',
    backgroundColor: WOOD_THEME.badgeGoldBg,
    borderWidth: 1,
    borderColor: WOOD_THEME.imageOutline,
    alignItems: 'center',
    justifyContent: 'center',
    flexShrink: 0,
  },
  badgeImage: {
    width: 68,
    height: 68,
  },
  badgeImageLocked: {
    opacity: 0.45,
  },
  badgeBody: {
    flex: 1,
    minWidth: 0,
    gap: 5,
  },
  badgeTopRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 8,
  },
  badgeTitle: {
    flex: 1,
    flexShrink: 1,
    color: WOOD_THEME.inkPrimary,
    fontSize: 14,
    fontWeight: '900',
  },
  statusBadge: {
    backgroundColor: WOOD_THEME.tabInactiveBg,
    borderRadius: 999,
    borderCurve: 'continuous',
    borderWidth: 1,
    borderColor: WOOD_THEME.cardBorder,
    paddingHorizontal: 8,
    paddingVertical: 2,
    flexShrink: 0,
  },
  statusBadgeUnlocked: {
    backgroundColor: WOOD_THEME.badgeGoldBg,
    borderColor: WOOD_THEME.badgeGoldBorder,
  },
  statusBadgeClaimed: {
    backgroundColor: WOOD_THEME.ctaGreenBg,
    borderColor: WOOD_THEME.ctaGreenBg,
  },
  statusBadgeText: {
    color: WOOD_THEME.inkSecondary,
    fontSize: 10,
    fontWeight: '800',
  },
  statusBadgeTextUnlocked: {
    color: WOOD_THEME.badgeGoldText,
  },
  statusBadgeTextClaimed: {
    color: WOOD_THEME.inkOnDark,
  },
  badgeDesc: {
    color: WOOD_THEME.inkSecondary,
    fontSize: 11.5,
    lineHeight: 16,
  },
  progressRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  progressTrack: {
    flex: 1,
    height: 8,
    borderRadius: 999,
    borderCurve: 'continuous',
    backgroundColor: WOOD_THEME.progressTrack,
    overflow: 'hidden',
  },
  progressFill: {
    height: '100%',
    borderRadius: 999,
    borderCurve: 'continuous',
    backgroundColor: WOOD_THEME.progressWarn,
  },
  progressFillDone: {
    backgroundColor: WOOD_THEME.progressGood,
  },
  progressLabel: {
    color: WOOD_THEME.inkHeading,
    fontSize: 11,
    fontWeight: '800',
    fontVariant: ['tabular-nums'],
    flexShrink: 0,
  },
  badgeBottomRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 8,
  },
  rewardLabel: {
    flex: 1,
    flexShrink: 1,
    color: WOOD_THEME.inkMuted,
    fontSize: 10.5,
    fontWeight: '700',
    fontVariant: ['tabular-nums'],
  },
  claimBtn: {
    minHeight: 44,
    minWidth: 74,
    borderRadius: 10,
    borderCurve: 'continuous',
    backgroundColor: WOOD_THEME.ctaGoldBg,
    borderWidth: 1.5,
    borderColor: WOOD_THEME.ctaGoldBorder,
    paddingHorizontal: 12,
    alignItems: 'center',
    justifyContent: 'center',
    flexShrink: 0,
  },
  claimBtnText: {
    color: WOOD_THEME.inkPrimary,
    fontSize: 11.5,
    fontWeight: '900',
  },
  receiptLinkBtn: {
    minHeight: 44,
    minWidth: 44,
    paddingHorizontal: 8,
    alignItems: 'center',
    justifyContent: 'center',
    flexShrink: 0,
  },
  receiptLinkText: {
    color: WOOD_THEME.ctaWoodBg,
    fontSize: 11.5,
    fontWeight: '800',
  },
  redeemRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 10,
    paddingTop: 4,
  },
  badgeActionsRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    flexShrink: 0,
  },
  emptyCard: {
    backgroundColor: WOOD_THEME.cardBg,
    borderRadius: 22,
    borderCurve: 'continuous',
    borderWidth: 1.5,
    borderColor: WOOD_THEME.cardBorder,
    padding: 24,
    alignItems: 'center',
    gap: 8,
  },
  emptyTitle: {
    color: WOOD_THEME.inkHeading,
    fontSize: 15,
    fontWeight: '900',
  },
  emptyBody: {
    color: WOOD_THEME.inkSecondary,
    fontSize: 12.5,
    textAlign: 'center',
  },
  skeletonCard: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    backgroundColor: WOOD_THEME.cardMutedBg,
    borderRadius: 22,
    borderCurve: 'continuous',
    borderWidth: 1.5,
    borderColor: WOOD_THEME.cardBorder,
    padding: 12,
    marginBottom: 10,
  },
  skeletonThumb: {
    width: 68,
    height: 68,
    borderRadius: 10,
    borderCurve: 'continuous',
    backgroundColor: WOOD_THEME.sheetDeepBg,
  },
  skeletonBody: {
    flex: 1,
    gap: 8,
  },
  skeletonLineWide: {
    height: 15,
    width: '72%',
    borderRadius: 8,
    borderCurve: 'continuous',
    backgroundColor: WOOD_THEME.sheetDeepBg,
  },
  skeletonLineShort: {
    height: 11,
    width: '90%',
    borderRadius: 6,
    borderCurve: 'continuous',
    backgroundColor: WOOD_THEME.sheetDeepBg,
  },
  skeletonBar: {
    height: 8,
    width: '60%',
    borderRadius: 999,
    borderCurve: 'continuous',
    backgroundColor: WOOD_THEME.sheetDeepBg,
  },
  btnDisabled: {
    opacity: 0.45,
  },
  pressedScale: {
    transform: [{ scale: 0.96 }],
  },
});
