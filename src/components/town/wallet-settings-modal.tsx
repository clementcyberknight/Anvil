import { Image } from 'expo-image';
import { useRouter } from 'expo-router';
import { SymbolView } from 'expo-symbols';
import * as WebBrowser from 'expo-web-browser';
import { useEffect, useRef, useState } from 'react';
import {
  ActivityIndicator,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  View,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { WOOD_THEME } from '@/components/town/wood-theme';
import {
  copyPublicText,
  copySecretWalletText,
  ensureLocalSuiWallet,
  formatShortSuiAddress,
  type LocalSuiWalletSecrets,
  type LocalSuiWalletSummary,
  revealLocalSuiWalletSecrets,
} from '@/lib/sui-wallet';
import {
  fetchOwnedAnvilAssets,
  fetchSuiBalanceMist,
  fetchWalletTransactions,
  formatMistToSui,
  formatMistToUsdEstimate,
  type OwnedAnvilAsset,
  type WalletTransactionSummary,
} from '@/lib/sui/sui-client';

type WalletTab = 'WALLET' | 'SECRET_PHRASE' | 'PRIVATE_KEY';

interface WalletSettingsModalProps {
  readonly visible: boolean;
  readonly onClose: () => void;
  readonly onOpenStore?: () => void;
  readonly hideStoreShortcut?: boolean;
}

const WALLET_TABS: readonly {
  readonly key: WalletTab;
  readonly label: string;
}[] = [
  { key: 'WALLET', label: 'Wallet' },
  { key: 'SECRET_PHRASE', label: 'Phrase' },
  { key: 'PRIVATE_KEY', label: 'Private Key' },
];

function formatTxTimestamp(timestampMs: number | null): string {
  if (timestampMs === null || timestampMs <= 0) {
    return 'Confirming…';
  }

  return new Date(timestampMs).toLocaleDateString(undefined, {
    month: 'short',
    day: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  });
}

function formatSuiDelta(deltaMist: bigint): string {
  if (deltaMist === 0n) {
    return '0.0000 SUI';
  }

  const sign = deltaMist > 0n ? '+' : '';

  return `${sign}${formatMistToSui(deltaMist, 4)} SUI`;
}

const HEARTH_CROWN_SHOP_ICON_SOURCE = require('@/assets/resource-asset/compiled/icon-hearth-crown-shop.webp');

export function WalletSettingsModal({
  visible,
  onClose,
  onOpenStore,
  hideStoreShortcut = false,
}: WalletSettingsModalProps) {
  const router = useRouter();
  const insets = useSafeAreaInsets();
  const [tab, setTab] = useState<WalletTab>('WALLET');
  const [wallet, setWallet] = useState<LocalSuiWalletSummary | null>(null);
  const [secrets, setSecrets] = useState<LocalSuiWalletSecrets | null>(null);
  const [isPhraseRevealed, setIsPhraseRevealed] = useState<boolean>(false);
  const [isKeyRevealed, setIsKeyRevealed] = useState<boolean>(false);
  const [copiedBadge, setCopiedBadge] = useState<string | null>(null);
  const [actionError, setActionError] = useState<string | null>(null);
  const [balanceMist, setBalanceMist] = useState<bigint | null>(null);

  const [ownedAssets, setOwnedAssets] = useState<readonly OwnedAnvilAsset[]>(
    []
  );

  const [recentTxs, setRecentTxs] = useState<
    readonly WalletTransactionSummary[]
  >([]);

  const [chainLoading, setChainLoading] = useState<boolean>(false);
  const [hasLoadedChainOnce, setHasLoadedChainOnce] = useState<boolean>(false);
  const [chainError, setChainError] = useState<string | null>(null);
  const copiedTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  useEffect(() => {
    return () => {
      if (copiedTimerRef.current !== null) {
        clearTimeout(copiedTimerRef.current);
        copiedTimerRef.current = null;
      }
    };
  }, []);

  const refreshOnChainState = async (suiAddress: string): Promise<void> => {
    setChainLoading(true);
    setChainError(null);

    try {
      const [balanceRes, assetsRes, txsRes] = await Promise.allSettled([
        fetchSuiBalanceMist(suiAddress),
        fetchOwnedAnvilAssets(suiAddress),
        fetchWalletTransactions(suiAddress, 10),
      ]);

      const errors: string[] = [];

      if (balanceRes.status === 'fulfilled') {
        setBalanceMist(balanceRes.value);
      } else {
        errors.push('balance');
      }

      if (assetsRes.status === 'fulfilled') {
        setOwnedAssets(assetsRes.value);
      } else {
        errors.push('assets');
      }

      if (txsRes.status === 'fulfilled') {
        setRecentTxs(txsRes.value);
      } else {
        errors.push('history');
      }

      if (errors.length > 0) {
        setChainError('Could not update wallet right now.');
      }
    } finally {
      setChainLoading(false);
      setHasLoadedChainOnce(true);
    }
  };

  useEffect(() => {
    if (!visible) {
      return;
    }

    let cancelled = false;

    const loadWallet = async (): Promise<void> => {
      try {
        const summary = await ensureLocalSuiWallet();

        if (!cancelled) {
          setWallet(summary);
          void refreshOnChainState(summary.suiAddress);
        }
      } catch (err) {
        if (!cancelled) {
          const msg =
            err instanceof Error
              ? err.message
              : 'Could not load wallet from device storage.';

          setActionError(msg);
        }
      }
    };

    void loadWallet();

    return () => {
      cancelled = true;
    };
  }, [visible]);

  const flashCopied = (label: string): void => {
    setActionError(null);
    setCopiedBadge(label);

    if (copiedTimerRef.current !== null) {
      clearTimeout(copiedTimerRef.current);
    }

    copiedTimerRef.current = setTimeout(() => {
      copiedTimerRef.current = null;
      setCopiedBadge((prev) => (prev === label ? null : prev));
    }, 2000);
  };

  const handleCopyPublic = async (
    text: string,
    label: string
  ): Promise<void> => {
    try {
      await copyPublicText(text);
      flashCopied(label);
    } catch (err) {
      const msg =
        err instanceof Error ? err.message : 'Could not copy to clipboard.';

      setActionError(msg);
    }
  };

  const handleCopySecret = async (
    secretText: string,
    label: string
  ): Promise<void> => {
    try {
      await copySecretWalletText(secretText);
      flashCopied(label);
    } catch (err) {
      const msg =
        err instanceof Error ? err.message : 'Could not copy to clipboard.';

      setActionError(msg);
    }
  };

  const handleTogglePhraseReveal = async (): Promise<void> => {
    setActionError(null);

    if (isPhraseRevealed) {
      setIsPhraseRevealed(false);

      return;
    }

    try {
      const loaded = secrets ?? (await revealLocalSuiWalletSecrets());

      setSecrets(loaded);
      setIsPhraseRevealed(true);
    } catch (err) {
      setIsPhraseRevealed(false);

      const msg =
        err instanceof Error ? err.message : 'Unable to unlock secret phrase.';

      setActionError(msg);
    }
  };

  const handleToggleKeyReveal = async (): Promise<void> => {
    setActionError(null);

    if (isKeyRevealed) {
      setIsKeyRevealed(false);

      return;
    }

    try {
      const loaded = secrets ?? (await revealLocalSuiWalletSecrets());

      setSecrets(loaded);
      setIsKeyRevealed(true);
    } catch (err) {
      setIsKeyRevealed(false);

      const msg =
        err instanceof Error ? err.message : 'Unable to unlock private key.';

      setActionError(msg);
    }
  };

  if (!visible) {
    return null;
  }

  return (
    <View
      style={[
        styles.backdrop,
        {
          paddingTop: Math.max(16, insets.top + 8),
          paddingBottom: Math.max(16, insets.bottom + 8),
        },
      ]}
    >
      <View style={styles.sheet}>
        <View style={styles.header}>
          <Text style={styles.headerTitle} numberOfLines={1}>
            Wallet
          </Text>
          <Pressable
            accessibilityRole="button"
            accessibilityLabel="Close wallet"
            onPress={onClose}
            style={({ pressed }) => [
              styles.closeBtn,
              pressed && styles.btnPressed,
            ]}
          >
            <SymbolView
              name={{
                ios: 'xmark',
                android: 'close',
                web: 'close',
              }}
              tintColor={WOOD_THEME.inkOnDark}
              size={16}
            />
          </Pressable>
        </View>

        {copiedBadge !== null && (
          <View style={styles.copiedToast}>
            <SymbolView
              name={{
                ios: 'checkmark',
                android: 'check',
                web: 'check',
              }}
              tintColor={WOOD_THEME.inkOnDark}
              size={13}
            />
            <Text style={styles.copiedToastText}>{copiedBadge}</Text>
          </View>
        )}

        {actionError !== null && (
          <View style={styles.warningCard}>
            <Text style={styles.warningBody}>{actionError}</Text>
          </View>
        )}

        <View style={styles.tabRow}>
          {WALLET_TABS.map((item) => {
            const active = tab === item.key;

            return (
              <Pressable
                key={item.key}
                accessibilityRole="tab"
                accessibilityState={{ selected: active }}
                onPress={() => {
                  setTab(item.key);
                  setIsPhraseRevealed(false);
                  setIsKeyRevealed(false);
                }}
                style={({ pressed }) => [
                  styles.tabPill,
                  active && styles.tabPillActive,
                  pressed && styles.btnPressed,
                ]}
              >
                <Text
                  style={[
                    styles.tabPillText,
                    active && styles.tabPillTextActive,
                  ]}
                  numberOfLines={1}
                >
                  {item.label}
                </Text>
              </Pressable>
            );
          })}
        </View>

        <ScrollView
          showsVerticalScrollIndicator={false}
          contentContainerStyle={[
            styles.scrollBody,
            { paddingBottom: Math.max(8, insets.bottom) },
          ]}
        >
          {tab === 'WALLET' && (
            <>
              <View style={styles.heroCard}>
                <View style={styles.eyebrowRow}>
                  <Text style={styles.fieldLabel}>Balance</Text>
                  {chainLoading && (
                    <ActivityIndicator
                      size="small"
                      color={WOOD_THEME.inkSecondary}
                    />
                  )}
                </View>

                <View style={styles.balanceBlock}>
                  <Text selectable style={styles.balanceValue}>
                    {balanceMist !== null
                      ? `${formatMistToSui(balanceMist, 4)} SUI`
                      : chainLoading
                        ? 'Checking…'
                        : '— SUI'}
                  </Text>
                  <Text style={styles.balanceUsd}>
                    {balanceMist !== null
                      ? formatMistToUsdEstimate(balanceMist)
                      : 'Ready for store & trades'}
                  </Text>
                </View>

                {chainError !== null && (
                  <View style={styles.inlineErrorBox}>
                    <Text selectable style={styles.inlineErrorText}>
                      {chainError}
                    </Text>
                  </View>
                )}

                <Pressable
                  accessibilityRole="button"
                  accessibilityLabel="Copy wallet address"
                  disabled={wallet === null}
                  onPress={() => {
                    if (wallet !== null) {
                      void handleCopyPublic(
                        wallet.suiAddress,
                        'Address Copied'
                      );
                    }
                  }}
                  style={({ pressed }) => [
                    styles.addressPill,
                    pressed && styles.btnPressed,
                  ]}
                >
                  <Text style={styles.addressPillText} numberOfLines={1}>
                    {wallet !== null
                      ? formatShortSuiAddress(wallet.suiAddress)
                      : 'Loading wallet…'}
                  </Text>
                  <SymbolView
                    name={{
                      ios: 'doc.on.doc',
                      android: 'content_copy',
                      web: 'content_copy',
                    }}
                    tintColor={WOOD_THEME.inkSecondary}
                    size={15}
                  />
                </Pressable>
              </View>

              <View style={styles.actionsGroup}>
                {!hideStoreShortcut && (
                  <Pressable
                    accessibilityRole="button"
                    accessibilityLabel="Open Hearth and Crown Store"
                    onPress={() => {
                      onClose();

                      if (onOpenStore !== undefined) {
                        onOpenStore();
                      } else {
                        router.push('/store');
                      }
                    }}
                    style={({ pressed }) => [
                      styles.storeCtaBtn,
                      pressed && styles.btnPressed,
                    ]}
                  >
                    <Image
                      source={HEARTH_CROWN_SHOP_ICON_SOURCE}
                      cachePolicy="memory-disk"
                      contentFit="contain"
                      style={{ width: 22, height: 22 }}
                    />
                    <Text style={styles.storeCtaBtnText} numberOfLines={1}>
                      Hearth &amp; Crown Store
                    </Text>
                  </Pressable>
                )}

                <View style={styles.quickNavRow}>
                  <Pressable
                    accessibilityRole="button"
                    accessibilityLabel="Open Achievements"
                    onPress={() => {
                      onClose();
                      router.push('/achievements');
                    }}
                    style={({ pressed }) => [
                      styles.quickNavBtn,
                      pressed && styles.btnPressed,
                    ]}
                  >
                    <SymbolView
                      name={{
                        ios: 'rosette',
                        android: 'military_tech',
                        web: 'military_tech',
                      }}
                      tintColor={WOOD_THEME.inkPrimary}
                      size={16}
                    />
                    <Text style={styles.quickNavBtnText} numberOfLines={1}>
                      Achievements
                    </Text>
                  </Pressable>

                  <Pressable
                    accessibilityRole="button"
                    accessibilityLabel="Open Frostpeak Exchange"
                    onPress={() => {
                      onClose();
                      router.push('/exchange');
                    }}
                    style={({ pressed }) => [
                      styles.quickNavBtn,
                      pressed && styles.btnPressed,
                    ]}
                  >
                    <SymbolView
                      name={{
                        ios: 'chart.line.uptrend.xyaxis',
                        android: 'currency_exchange',
                        web: 'currency_exchange',
                      }}
                      tintColor={WOOD_THEME.inkPrimary}
                      size={16}
                    />
                    <Text style={styles.quickNavBtnText} numberOfLines={1}>
                      Exchange
                    </Text>
                  </Pressable>
                </View>
              </View>

              <View style={styles.listCard}>
                <View style={styles.listCardHeader}>
                  <Text style={styles.fieldLabel}>Owned Items</Text>
                  <Text style={styles.countLabel}>{ownedAssets.length}</Text>
                </View>

                {!hasLoadedChainOnce && chainLoading ? (
                  <Text style={styles.mutedCopy}>
                    Loading your items…
                  </Text>
                ) : ownedAssets.length === 0 ? (
                  <Text style={styles.mutedCopy}>
                    No passes or collectibles yet.
                  </Text>
                ) : (
                  <View style={styles.groupedRows}>
                    {ownedAssets.map((asset, idx) => (
                      <View key={asset.objectId}>
                        {idx > 0 && <View style={styles.rowDivider} />}
                        <Pressable
                          accessibilityRole="button"
                          onPress={() => {
                            void WebBrowser.openBrowserAsync(asset.explorerUrl);
                          }}
                          style={({ pressed }) => [
                            styles.groupedRow,
                            pressed && styles.btnPressed,
                          ]}
                        >
                          <View style={styles.receiptIconWrap}>
                            <SymbolView
                              name={{
                                ios:
                                  asset.assetKind === 'PASS'
                                    ? 'crown.fill'
                                    : 'seal.fill',
                                android:
                                  asset.assetKind === 'PASS'
                                    ? 'workspace_premium'
                                    : 'verified',
                                web:
                                  asset.assetKind === 'PASS'
                                    ? 'workspace_premium'
                                    : 'verified',
                              }}
                              tintColor={WOOD_THEME.ctaGoldBorder}
                              size={17}
                            />
                          </View>
                          <View style={styles.receiptInfo}>
                            <Text
                              style={styles.receiptTitle}
                              numberOfLines={1}
                            >
                              {asset.title}
                            </Text>
                            <Text style={styles.receiptSub} numberOfLines={1}>
                              {asset.assetKind === 'PASS'
                                ? 'Soulbound Pass'
                                : `Collectible${asset.serial !== null ? ` #${asset.serial}` : ''}`}
                            </Text>
                          </View>
                          <SymbolView
                            name={{
                              ios: 'arrow.up.right.square',
                              android: 'open_in_new',
                              web: 'open_in_new',
                            }}
                            tintColor={WOOD_THEME.inkSecondary}
                            size={15}
                          />
                        </Pressable>
                      </View>
                    ))}
                  </View>
                )}
              </View>

              <View style={styles.listCard}>
                <View style={styles.listCardHeader}>
                  <Text style={styles.fieldLabel}>Recent Activity</Text>
                  <Text style={styles.countLabel}>{recentTxs.length}</Text>
                </View>

                {!hasLoadedChainOnce && chainLoading ? (
                  <Text style={styles.mutedCopy}>
                    Loading activity…
                  </Text>
                ) : recentTxs.length === 0 ? (
                  <Text style={styles.mutedCopy}>
                    No activity yet.
                  </Text>
                ) : (
                  <View style={styles.groupedRows}>
                    {recentTxs.map((tx, idx) => (
                      <View key={tx.digest}>
                        {idx > 0 && <View style={styles.rowDivider} />}
                        <Pressable
                          accessibilityRole="button"
                          onPress={() => {
                            void WebBrowser.openBrowserAsync(tx.explorerUrl);
                          }}
                          style={({ pressed }) => [
                            styles.groupedRow,
                            pressed && styles.btnPressed,
                          ]}
                        >
                          <View style={styles.receiptInfo}>
                            <Text
                              selectable
                              style={styles.receiptTitle}
                              numberOfLines={1}
                            >
                              {formatShortSuiAddress(tx.digest)}
                            </Text>
                            <Text style={styles.receiptSub} numberOfLines={1}>
                              {tx.success ? 'Confirmed' : 'Failed'} ·{' '}
                              {formatTxTimestamp(tx.timestampMs)}
                            </Text>
                          </View>
                          <View style={styles.txRightCol}>
                            <Text style={styles.txDeltaText}>
                              {formatSuiDelta(tx.suiDeltaMist)}
                            </Text>
                            <Text style={styles.txLinkText}>View Receipt</Text>
                          </View>
                        </Pressable>
                      </View>
                    ))}
                  </View>
                )}
              </View>
            </>
          )}

          {tab === 'SECRET_PHRASE' && (
            <>
              <View style={styles.warningCard}>
                <Text style={styles.warningTitle}>Keep Your Phrase Safe</Text>
                <Text style={styles.warningBody}>
                  Never share your 12-word recovery phrase. Anyone with these
                  words has full control of your wallet.
                </Text>
              </View>

              {!isPhraseRevealed ? (
                <Pressable
                  accessibilityRole="button"
                  accessibilityLabel="Reveal Secret Phrase"
                  onPress={() => {
                    void handleTogglePhraseReveal();
                  }}
                  style={({ pressed }) => [
                    styles.revealBtn,
                    pressed && styles.btnPressed,
                  ]}
                >
                  <Text style={styles.revealBtnText}>Reveal Secret Phrase</Text>
                </Pressable>
              ) : (
                secrets !== null && (
                  <View style={styles.card}>
                    <Text style={styles.fieldLabel}>12-WORD PHRASE</Text>
                    {secrets.mnemonicWords.length > 0 &&
                    secrets.mnemonicPhrase !== null ? (
                      <>
                        <View style={styles.wordGrid}>
                          {secrets.mnemonicWords.map((word, idx) => (
                            <View
                              key={`${idx + 1}-${word}`}
                              style={styles.wordCell}
                            >
                              <Text style={styles.wordIndex}>{idx + 1}.</Text>
                              <Text
                                selectable
                                style={styles.wordText}
                                numberOfLines={1}
                              >
                                {word}
                              </Text>
                            </View>
                          ))}
                        </View>
                        <Pressable
                          accessibilityRole="button"
                          accessibilityLabel="Copy Secret Phrase"
                          onPress={() => {
                            if (secrets.mnemonicPhrase !== null) {
                              void handleCopySecret(
                                secrets.mnemonicPhrase,
                                'Secret Phrase Copied'
                              );
                            }
                          }}
                          style={({ pressed }) => [
                            styles.primaryBtn,
                            pressed && styles.btnPressed,
                          ]}
                        >
                          <Text style={styles.primaryBtnText}>
                            Copy Secret Phrase
                          </Text>
                        </Pressable>
                      </>
                    ) : (
                      <Text style={styles.bodyCopy}>
                        No 12-word phrase is stored for this wallet. Use the
                        Private Key tab to back it up.
                      </Text>
                    )}
                    <Pressable
                      accessibilityRole="button"
                      accessibilityLabel="Hide Secret Phrase"
                      onPress={() => {
                        void handleTogglePhraseReveal();
                      }}
                      style={({ pressed }) => [
                        styles.secondaryBtnFull,
                        pressed && styles.btnPressed,
                      ]}
                    >
                      <Text style={styles.secondaryBtnText}>
                        Hide Secret Phrase
                      </Text>
                    </Pressable>
                  </View>
                )
              )}
            </>
          )}

          {tab === 'PRIVATE_KEY' && (
            <>
              <View style={styles.warningCard}>
                <Text style={styles.warningTitle}>Keep Your Key Safe</Text>
                <Text style={styles.warningBody}>
                  Never share your private key. Anyone with this key has full
                  control of your wallet.
                </Text>
              </View>

              {!isKeyRevealed ? (
                <Pressable
                  accessibilityRole="button"
                  accessibilityLabel="Reveal Private Key"
                  onPress={() => {
                    void handleToggleKeyReveal();
                  }}
                  style={({ pressed }) => [
                    styles.revealBtn,
                    pressed && styles.btnPressed,
                  ]}
                >
                  <Text style={styles.revealBtnText}>Reveal Private Key</Text>
                </Pressable>
              ) : (
                secrets !== null && (
                  <View style={styles.card}>
                    <Text style={styles.fieldLabel}>PRIVATE KEY</Text>
                    <View style={styles.monoBox}>
                      <Text selectable style={styles.monoText}>
                        {secrets.privateKeyBech32}
                      </Text>
                    </View>
                    <Pressable
                      accessibilityRole="button"
                      accessibilityLabel="Copy Private Key"
                      onPress={() => {
                        void handleCopySecret(
                          secrets.privateKeyBech32,
                          'Private Key Copied'
                        );
                      }}
                      style={({ pressed }) => [
                        styles.primaryBtn,
                        pressed && styles.btnPressed,
                      ]}
                    >
                      <Text style={styles.primaryBtnText}>
                        Copy Private Key
                      </Text>
                    </Pressable>
                    <Pressable
                      accessibilityRole="button"
                      accessibilityLabel="Hide Private Key"
                      onPress={() => {
                        void handleToggleKeyReveal();
                      }}
                      style={({ pressed }) => [
                        styles.secondaryBtnFull,
                        pressed && styles.btnPressed,
                      ]}
                    >
                      <Text style={styles.secondaryBtnText}>
                        Hide Private Key
                      </Text>
                    </Pressable>
                  </View>
                )
              )}
            </>
          )}
        </ScrollView>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  backdrop: {
    position: 'absolute',
    top: 0,
    right: 0,
    bottom: 0,
    left: 0,
    zIndex: 45,
    backgroundColor: WOOD_THEME.backdrop,
    justifyContent: 'center',
    alignItems: 'center',
    paddingHorizontal: 16,
  },
  sheet: {
    width: '100%',
    maxWidth: 440,
    maxHeight: '90%',
    backgroundColor: WOOD_THEME.sheetBg,
    borderRadius: 24,
    borderCurve: 'continuous',
    borderWidth: 2,
    borderColor: WOOD_THEME.sheetBorder,
    padding: 16,
    gap: 12,
  },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 12,
  },
  headerTitle: {
    flex: 1,
    flexShrink: 1,
    color: WOOD_THEME.inkHeading,
    fontSize: 20,
    fontWeight: '900',
  },
  closeBtn: {
    width: 44,
    height: 44,
    borderRadius: 12,
    borderCurve: 'continuous',
    backgroundColor: WOOD_THEME.closeBg,
    alignItems: 'center',
    justifyContent: 'center',
  },
  copiedToast: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
    backgroundColor: WOOD_THEME.ctaGreenBg,
    borderRadius: 12,
    borderCurve: 'continuous',
    paddingVertical: 8,
    paddingHorizontal: 12,
  },
  copiedToastText: {
    color: WOOD_THEME.inkOnDark,
    fontSize: 12,
    fontWeight: '800',
  },
  tabRow: {
    flexDirection: 'row',
    backgroundColor: WOOD_THEME.sheetDeepBg,
    borderRadius: 14,
    borderCurve: 'continuous',
    padding: 4,
    gap: 4,
  },
  tabPill: {
    flex: 1,
    minHeight: 44,
    borderRadius: 10,
    borderCurve: 'continuous',
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: 8,
  },
  tabPillActive: {
    backgroundColor: WOOD_THEME.tabActiveBg,
    borderWidth: 1,
    borderColor: WOOD_THEME.tabActiveBorder,
  },
  tabPillText: {
    color: WOOD_THEME.inkSecondary,
    fontSize: 12.5,
    fontWeight: '800',
  },
  tabPillTextActive: {
    color: WOOD_THEME.inkPrimary,
  },
  scrollBody: {
    gap: 14,
  },
  heroCard: {
    backgroundColor: WOOD_THEME.cardBg,
    borderRadius: 16,
    borderCurve: 'continuous',
    borderWidth: 1,
    borderColor: WOOD_THEME.cardBorder,
    padding: 16,
    gap: 12,
  },
  eyebrowRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    minHeight: 20,
  },
  balanceBlock: {
    gap: 2,
  },
  balanceValue: {
    color: WOOD_THEME.inkPrimary,
    fontSize: 26,
    fontWeight: '900',
    fontVariant: ['tabular-nums'],
  },
  balanceUsd: {
    color: WOOD_THEME.inkSecondary,
    fontSize: 13,
    fontWeight: '700',
    fontVariant: ['tabular-nums'],
  },
  addressPill: {
    minHeight: 44,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 8,
    backgroundColor: WOOD_THEME.cardMutedBg,
    borderRadius: 10,
    borderCurve: 'continuous',
    borderWidth: 1,
    borderColor: WOOD_THEME.cardBorder,
    paddingHorizontal: 12,
  },
  addressPillText: {
    flex: 1,
    flexShrink: 1,
    color: WOOD_THEME.inkPrimary,
    fontSize: 13,
    fontWeight: '700',
    fontVariant: ['tabular-nums'],
  },
  actionsGroup: {
    gap: 8,
  },
  storeCtaBtn: {
    minHeight: 46,
    borderRadius: 12,
    borderCurve: 'continuous',
    backgroundColor: WOOD_THEME.ctaGoldBg,
    borderWidth: 1.5,
    borderColor: WOOD_THEME.ctaGoldBorder,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
    paddingHorizontal: 14,
  },
  storeCtaBtnText: {
    flexShrink: 1,
    color: WOOD_THEME.inkPrimary,
    fontSize: 13.5,
    fontWeight: '900',
  },
  quickNavRow: {
    flexDirection: 'row',
    gap: 8,
  },
  quickNavBtn: {
    flex: 1,
    minHeight: 44,
    borderRadius: 12,
    borderCurve: 'continuous',
    backgroundColor: WOOD_THEME.ctaWoodSoftBg,
    borderWidth: 1,
    borderColor: WOOD_THEME.cardBorder,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
    paddingHorizontal: 10,
  },
  quickNavBtnText: {
    flexShrink: 1,
    color: WOOD_THEME.inkPrimary,
    fontSize: 12.5,
    fontWeight: '800',
  },
  listCard: {
    backgroundColor: WOOD_THEME.cardBg,
    borderRadius: 16,
    borderCurve: 'continuous',
    borderWidth: 1,
    borderColor: WOOD_THEME.cardBorder,
    paddingHorizontal: 14,
    paddingVertical: 12,
    gap: 8,
  },
  listCardHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 8,
  },
  countLabel: {
    color: WOOD_THEME.inkMuted,
    fontSize: 11,
    fontWeight: '800',
    fontVariant: ['tabular-nums'],
  },
  groupedRows: {
    marginHorizontal: -4,
  },
  rowDivider: {
    height: StyleSheet.hairlineWidth,
    backgroundColor: WOOD_THEME.cardBorder,
    marginHorizontal: 4,
  },
  groupedRow: {
    minHeight: 48,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    borderRadius: 10,
    borderCurve: 'continuous',
    paddingHorizontal: 4,
    paddingVertical: 8,
  },
  receiptIconWrap: {
    width: 34,
    height: 34,
    borderRadius: 10,
    borderCurve: 'continuous',
    backgroundColor: WOOD_THEME.badgeGoldBg,
    borderWidth: 1,
    borderColor: WOOD_THEME.badgeGoldBorder,
    alignItems: 'center',
    justifyContent: 'center',
  },
  receiptInfo: {
    flex: 1,
    minWidth: 0,
    gap: 2,
  },
  receiptTitle: {
    flexShrink: 1,
    color: WOOD_THEME.inkPrimary,
    fontSize: 13,
    fontWeight: '800',
  },
  receiptSub: {
    flexShrink: 1,
    color: WOOD_THEME.inkSecondary,
    fontSize: 11.5,
    fontWeight: '600',
    fontVariant: ['tabular-nums'],
  },
  txRightCol: {
    alignItems: 'flex-end',
    gap: 2,
  },
  txDeltaText: {
    color: WOOD_THEME.inkPrimary,
    fontSize: 12,
    fontWeight: '800',
    fontVariant: ['tabular-nums'],
  },
  txLinkText: {
    color: WOOD_THEME.ctaWoodBg,
    fontSize: 10.5,
    fontWeight: '800',
  },
  card: {
    backgroundColor: WOOD_THEME.cardBg,
    borderRadius: 16,
    borderCurve: 'continuous',
    borderWidth: 1,
    borderColor: WOOD_THEME.cardBorder,
    padding: 14,
    gap: 12,
  },
  fieldLabel: {
    color: WOOD_THEME.inkMuted,
    fontSize: 10.5,
    fontWeight: '800',
    letterSpacing: 0.7,
  },
  monoBox: {
    backgroundColor: WOOD_THEME.cardMutedBg,
    borderRadius: 10,
    borderCurve: 'continuous',
    borderWidth: 1,
    borderColor: WOOD_THEME.cardBorder,
    padding: 12,
  },
  monoText: {
    color: WOOD_THEME.inkPrimary,
    fontSize: 12.5,
    fontWeight: '700',
    lineHeight: 19,
  },
  bodyCopy: {
    color: WOOD_THEME.inkSecondary,
    fontSize: 12.5,
    lineHeight: 18,
  },
  mutedCopy: {
    color: WOOD_THEME.inkSecondary,
    fontSize: 12.5,
    fontWeight: '600',
    paddingVertical: 4,
  },
  warningCard: {
    backgroundColor: WOOD_THEME.ctaDangerSoftBg,
    borderRadius: 16,
    borderCurve: 'continuous',
    borderWidth: 1,
    borderColor: WOOD_THEME.ctaDangerBg,
    padding: 14,
    gap: 4,
  },
  warningTitle: {
    color: WOOD_THEME.ctaDangerText,
    fontSize: 13,
    fontWeight: '900',
  },
  warningBody: {
    color: WOOD_THEME.ctaDangerText,
    fontSize: 12,
    lineHeight: 17,
  },
  inlineErrorBox: {
    backgroundColor: WOOD_THEME.ctaDangerSoftBg,
    borderRadius: 10,
    borderCurve: 'continuous',
    paddingHorizontal: 10,
    paddingVertical: 8,
  },
  inlineErrorText: {
    color: WOOD_THEME.ctaDangerText,
    fontSize: 11.5,
    fontWeight: '700',
  },
  revealBtn: {
    minHeight: 46,
    borderRadius: 12,
    borderCurve: 'continuous',
    backgroundColor: WOOD_THEME.ctaGoldBg,
    borderWidth: 1.5,
    borderColor: WOOD_THEME.ctaGoldBorder,
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: 14,
  },
  revealBtnText: {
    color: WOOD_THEME.inkPrimary,
    fontSize: 13.5,
    fontWeight: '900',
  },
  wordGrid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 6,
  },
  wordCell: {
    width: '31.5%',
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    backgroundColor: WOOD_THEME.cardMutedBg,
    borderWidth: 1,
    borderColor: WOOD_THEME.cardBorder,
    borderRadius: 10,
    borderCurve: 'continuous',
    paddingHorizontal: 8,
    paddingVertical: 8,
  },
  wordIndex: {
    color: WOOD_THEME.inkMuted,
    fontSize: 10.5,
    fontWeight: '800',
    fontVariant: ['tabular-nums'],
  },
  wordText: {
    flexShrink: 1,
    color: WOOD_THEME.inkPrimary,
    fontSize: 12,
    fontWeight: '800',
  },
  primaryBtn: {
    minHeight: 44,
    borderRadius: 12,
    borderCurve: 'continuous',
    backgroundColor: WOOD_THEME.ctaWoodBg,
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: 14,
  },
  primaryBtnText: {
    color: WOOD_THEME.inkOnDark,
    fontSize: 13,
    fontWeight: '800',
  },
  secondaryBtnFull: {
    minHeight: 44,
    borderRadius: 12,
    borderCurve: 'continuous',
    backgroundColor: WOOD_THEME.ctaWoodSoftBg,
    borderWidth: 1,
    borderColor: WOOD_THEME.cardBorder,
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: 12,
  },
  secondaryBtnText: {
    color: WOOD_THEME.inkPrimary,
    fontSize: 12.5,
    fontWeight: '800',
  },
  btnPressed: {
    transform: [{ scale: 0.96 }],
  },
});
