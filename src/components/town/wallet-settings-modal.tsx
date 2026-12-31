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
}

function formatTxTimestamp(timestampMs: number | null): string {
  if (timestampMs === null || timestampMs <= 0) {
    return 'Pending checkpoint';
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

export function WalletSettingsModal({
  visible,
  onClose,
  onOpenStore,
}: WalletSettingsModalProps) {
  const router = useRouter();
  const [tab, setTab] = useState<WalletTab>('WALLET');
  const [wallet, setWallet] = useState<LocalSuiWalletSummary | null>(null);
  const [secrets, setSecrets] = useState<LocalSuiWalletSecrets | null>(null);
  const [isPhraseRevealed, setIsPhraseRevealed] = useState<boolean>(false);
  const [isKeyRevealed, setIsKeyRevealed] = useState<boolean>(false);
  const [copiedBadge, setCopiedBadge] = useState<string | null>(null);
  const [actionError, setActionError] = useState<string | null>(null);
  const [balanceMist, setBalanceMist] = useState<bigint | null>(null);
  const [ownedAssets, setOwnedAssets] = useState<readonly OwnedAnvilAsset[]>([]);
  const [recentTxs, setRecentTxs] = useState<readonly WalletTransactionSummary[]>([]);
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
        setChainError(`Could not refresh Sui Testnet ${errors.join(', ')}.`);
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
    <View style={styles.backdrop}>
      <View style={styles.sheet}>
          <View style={styles.header}>
            <View style={styles.headerTitleCol}>
              <Text style={styles.headerEyebrow}>SETTINGS</Text>
              <Text style={styles.headerTitle}>Wallet</Text>
            </View>
            <Pressable
              accessibilityRole="button"
              accessibilityLabel="Close wallet settings"
              onPress={onClose}
              style={styles.closeBtn}
            >
              <Text style={styles.closeBtnText}>✕</Text>
            </Pressable>
          </View>

          {copiedBadge !== null && (
            <View style={styles.copiedToast}>
              <Text style={styles.copiedToastText}>✓ {copiedBadge}</Text>
            </View>
          )}

          {actionError !== null && (
            <View style={styles.warningCard}>
              <Text style={styles.warningBody}>{actionError}</Text>
            </View>
          )}

          <View style={styles.tabRow}>
            {(
              [
                { key: 'WALLET', label: 'Wallet' },
                { key: 'SECRET_PHRASE', label: 'Secret Phrase' },
                { key: 'PRIVATE_KEY', label: 'Private Key' },
              ] as const
            ).map((item) => {
              const active = tab === item.key;

              return (
                <Pressable
                  key={item.key}
                  onPress={() => {
                    setTab(item.key);
                    setIsPhraseRevealed(false);
                    setIsKeyRevealed(false);
                  }}
                  style={[styles.tabPill, active && styles.tabPillActive]}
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
            contentContainerStyle={styles.scrollBody}
          >
            {tab === 'WALLET' && (
              <>
                <View style={styles.card}>
                  <View style={styles.balanceHeaderRow}>
                    <View style={styles.balanceTitleCol}>
                      <Text style={styles.fieldLabel}>SUI TESTNET BALANCE</Text>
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
                          : 'Testnet gas & store currency'}
                      </Text>
                    </View>
                    <Pressable
                      accessibilityRole="button"
                      accessibilityLabel="Refresh wallet balance and history"
                      disabled={wallet === null || chainLoading}
                      onPress={() => {
                        if (wallet !== null) {
                          void refreshOnChainState(wallet.suiAddress);
                        }
                      }}
                      style={({ pressed }) => [
                        styles.refreshBtn,
                        pressed && styles.btnPressed,
                      ]}
                    >
                      {chainLoading ? (
                        <ActivityIndicator
                          size="small"
                          color={WOOD_THEME.inkPrimary}
                        />
                      ) : (
                        <SymbolView
                          name={{
                            ios: 'arrow.clockwise',
                            android: 'refresh',
                            web: 'refresh',
                          }}
                          tintColor={WOOD_THEME.inkPrimary}
                          size={18}
                        />
                      )}
                    </Pressable>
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
                    <SymbolView
                      name={{
                        ios: 'bag.fill',
                        android: 'storefront',
                        web: 'storefront',
                      }}
                      tintColor={WOOD_THEME.inkPrimary}
                      size={18}
                    />
                    <Text style={styles.storeCtaBtnText}>
                      Open Hearth &amp; Crown Store
                    </Text>
                  </Pressable>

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
                      <Text style={styles.quickNavBtnText}>Achievements</Text>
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
                      <Text style={styles.quickNavBtnText}>Exchange</Text>
                    </Pressable>
                  </View>
                </View>

                <View style={styles.card}>
                  <Text style={styles.fieldLabel}>WALLET ADDRESS</Text>
                  <View style={styles.monoBox}>
                    <Text selectable style={styles.monoText}>
                      {wallet?.suiAddress ?? 'Loading wallet…'}
                    </Text>
                  </View>

                  <Pressable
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
                      styles.primaryBtn,
                      pressed && styles.btnPressed,
                    ]}
                  >
                    <Text style={styles.primaryBtnText}>Copy Address</Text>
                  </Pressable>
                </View>

                <View style={styles.card}>
                  <Text style={styles.fieldLabel}>
                    PASSES &amp; COLLECTIBLES ({ownedAssets.length})
                  </Text>
                  {!hasLoadedChainOnce && chainLoading ? (
                    <Text style={styles.mutedCopy}>
                      Loading on-chain receipts…
                    </Text>
                  ) : ownedAssets.length === 0 ? (
                    <Text style={styles.mutedCopy}>
                      No Anvil passes or collectibles in this wallet yet.
                    </Text>
                  ) : (
                    ownedAssets.map((asset) => (
                      <Pressable
                        key={asset.objectId}
                        accessibilityRole="button"
                        onPress={() => {
                          void WebBrowser.openBrowserAsync(asset.explorerUrl);
                        }}
                        style={({ pressed }) => [
                          styles.receiptRow,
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
                            size={18}
                          />
                        </View>
                        <View style={styles.receiptInfo}>
                          <Text style={styles.receiptTitle} numberOfLines={1}>
                            {asset.title}
                          </Text>
                          <Text style={styles.receiptSub} numberOfLines={1}>
                            {asset.assetKind === 'PASS'
                              ? 'Soulbound Pass Receipt'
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
                          size={16}
                        />
                      </Pressable>
                    ))
                  )}
                </View>

                <View style={styles.card}>
                  <Text style={styles.fieldLabel}>
                    RECENT TRANSACTIONS ({recentTxs.length})
                  </Text>
                  {!hasLoadedChainOnce && chainLoading ? (
                    <Text style={styles.mutedCopy}>
                      Loading Testnet transactions…
                    </Text>
                  ) : recentTxs.length === 0 ? (
                    <Text style={styles.mutedCopy}>
                      No recent Sui Testnet transactions for this address.
                    </Text>
                  ) : (
                    recentTxs.map((tx) => (
                      <Pressable
                        key={tx.digest}
                        accessibilityRole="button"
                        onPress={() => {
                          void WebBrowser.openBrowserAsync(tx.explorerUrl);
                        }}
                        style={({ pressed }) => [
                          styles.receiptRow,
                          pressed && styles.btnPressed,
                        ]}
                      >
                        <View style={styles.receiptInfo}>
                          <Text selectable style={styles.receiptTitle}>
                            {formatShortSuiAddress(tx.digest)}
                          </Text>
                          <Text style={styles.receiptSub}>
                            {tx.success ? 'Confirmed' : 'Failed'} ·{' '}
                            {formatTxTimestamp(tx.timestampMs)}
                          </Text>
                        </View>
                        <View style={styles.txRightCol}>
                          <Text style={styles.txDeltaText}>
                            {formatSuiDelta(tx.suiDeltaMist)}
                          </Text>
                          <Text style={styles.txLinkText}>SuiScan</Text>
                        </View>
                      </Pressable>
                    ))
                  )}
                </View>
              </>
            )}

            {tab === 'SECRET_PHRASE' && (
              <>
                <View style={styles.warningCard}>
                  <Text style={styles.warningTitle}>Keep Your Phrase Safe</Text>
                  <Text style={styles.warningBody}>
                    Never share your 12-word secret phrase with anyone. Anyone
                    with these words can access your wallet.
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
                    <Text style={styles.revealBtnText}>
                      Reveal Secret Phrase
                    </Text>
                  </Pressable>
                ) : (
                  secrets !== null && (
                    <View style={styles.card}>
                      <Text style={styles.fieldLabel}>SECRET PHRASE</Text>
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
                                <Text selectable style={styles.wordText}>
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
                    Never share your private key with anyone. Anyone with this
                    key can access your wallet.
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
    padding: 16,
  },
  sheet: {
    width: '100%',
    maxWidth: 440,
    maxHeight: '88%',
    backgroundColor: WOOD_THEME.sheetBg,
    borderRadius: 24,
    borderWidth: 3,
    borderColor: WOOD_THEME.sheetBorder,
    padding: 16,
    gap: 12,
  },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 10,
  },
  headerTitleCol: {
    flex: 1,
    gap: 2,
  },
  headerEyebrow: {
    color: WOOD_THEME.inkMuted,
    fontSize: 10,
    fontWeight: '800',
    letterSpacing: 0.8,
  },
  headerTitle: {
    color: WOOD_THEME.inkHeading,
    fontSize: 18,
    fontWeight: '900',
  },
  closeBtn: {
    minWidth: 44,
    minHeight: 44,
    borderRadius: 12,
    backgroundColor: WOOD_THEME.closeBg,
    alignItems: 'center',
    justifyContent: 'center',
  },
  closeBtnText: {
    color: WOOD_THEME.inkOnDark,
    fontSize: 15,
    fontWeight: '900',
  },
  copiedToast: {
    backgroundColor: WOOD_THEME.ctaGreenBg,
    borderRadius: 12,
    paddingVertical: 7,
    paddingHorizontal: 12,
    alignItems: 'center',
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
    padding: 4,
    gap: 4,
  },
  tabPill: {
    flex: 1,
    minHeight: 40,
    borderRadius: 10,
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: 6,
  },
  tabPillActive: {
    backgroundColor: WOOD_THEME.tabActiveBg,
    borderWidth: 1.5,
    borderColor: WOOD_THEME.tabActiveBorder,
  },
  tabPillText: {
    color: WOOD_THEME.inkSecondary,
    fontSize: 11.5,
    fontWeight: '800',
  },
  tabPillTextActive: {
    color: WOOD_THEME.inkPrimary,
  },
  scrollBody: {
    gap: 12,
    paddingBottom: 6,
  },
  card: {
    backgroundColor: WOOD_THEME.cardBg,
    borderRadius: 16,
    borderWidth: 1.5,
    borderColor: WOOD_THEME.cardBorder,
    padding: 12,
    gap: 10,
  },
  fieldLabel: {
    color: WOOD_THEME.inkMuted,
    fontSize: 10,
    fontWeight: '800',
    letterSpacing: 0.7,
  },
  monoBox: {
    backgroundColor: WOOD_THEME.cardMutedBg,
    borderRadius: 10,
    borderWidth: 1,
    borderColor: WOOD_THEME.cardBorder,
    padding: 10,
  },
  monoText: {
    color: WOOD_THEME.inkPrimary,
    fontSize: 12,
    fontWeight: '700',
    lineHeight: 18,
  },
  bodyCopy: {
    color: WOOD_THEME.inkSecondary,
    fontSize: 12.5,
    lineHeight: 18,
  },
  warningCard: {
    backgroundColor: WOOD_THEME.ctaDangerSoftBg,
    borderRadius: 16,
    borderWidth: 1.5,
    borderColor: WOOD_THEME.ctaDangerBg,
    padding: 12,
    gap: 4,
  },
  warningTitle: {
    color: WOOD_THEME.ctaDangerText,
    fontSize: 12.5,
    fontWeight: '900',
  },
  warningBody: {
    color: WOOD_THEME.ctaDangerText,
    fontSize: 11.5,
    lineHeight: 16.5,
  },
  revealBtn: {
    minHeight: 46,
    borderRadius: 14,
    backgroundColor: WOOD_THEME.ctaGoldBg,
    borderWidth: 2,
    borderColor: WOOD_THEME.ctaGoldBorder,
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: 14,
  },
  revealBtnText: {
    color: WOOD_THEME.inkPrimary,
    fontSize: 13,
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
    borderRadius: 9,
    paddingHorizontal: 8,
    paddingVertical: 7,
  },
  wordIndex: {
    color: WOOD_THEME.inkMuted,
    fontSize: 10.5,
    fontWeight: '800',
  },
  wordText: {
    color: WOOD_THEME.inkPrimary,
    fontSize: 12,
    fontWeight: '800',
  },
  primaryBtn: {
    minHeight: 44,
    borderRadius: 12,
    backgroundColor: WOOD_THEME.ctaWoodBg,
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: 14,
  },
  primaryBtnText: {
    color: WOOD_THEME.inkOnDark,
    fontSize: 12.5,
    fontWeight: '800',
  },
  secondaryBtnFull: {
    minHeight: 44,
    borderRadius: 12,
    backgroundColor: WOOD_THEME.ctaWoodSoftBg,
    borderWidth: 1.5,
    borderColor: WOOD_THEME.cardBorder,
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: 12,
  },
  secondaryBtnText: {
    color: WOOD_THEME.inkPrimary,
    fontSize: 12,
    fontWeight: '800',
  },
  btnPressed: {
    transform: [{ scale: 0.96 }],
  },
  balanceHeaderRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 10,
  },
  balanceTitleCol: {
    flex: 1,
    gap: 2,
  },
  balanceValue: {
    color: WOOD_THEME.inkPrimary,
    fontSize: 21,
    fontWeight: '900',
    fontVariant: ['tabular-nums'],
  },
  balanceUsd: {
    color: WOOD_THEME.inkSecondary,
    fontSize: 12,
    fontWeight: '700',
    fontVariant: ['tabular-nums'],
  },
  refreshBtn: {
    minWidth: 44,
    minHeight: 44,
    borderRadius: 12,
    backgroundColor: WOOD_THEME.ctaWoodSoftBg,
    borderWidth: 1.5,
    borderColor: WOOD_THEME.cardBorder,
    alignItems: 'center',
    justifyContent: 'center',
  },
  inlineErrorBox: {
    backgroundColor: WOOD_THEME.ctaDangerSoftBg,
    borderRadius: 10,
    paddingHorizontal: 10,
    paddingVertical: 7,
  },
  inlineErrorText: {
    color: WOOD_THEME.ctaDangerText,
    fontSize: 11.5,
    fontWeight: '700',
  },
  storeCtaBtn: {
    minHeight: 46,
    borderRadius: 12,
    backgroundColor: WOOD_THEME.ctaGoldBg,
    borderWidth: 2,
    borderColor: WOOD_THEME.ctaGoldBorder,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
    paddingHorizontal: 14,
  },
  storeCtaBtnText: {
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
    backgroundColor: WOOD_THEME.ctaWoodSoftBg,
    borderWidth: 1.5,
    borderColor: WOOD_THEME.cardBorder,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
    paddingHorizontal: 10,
  },
  quickNavBtnText: {
    color: WOOD_THEME.inkPrimary,
    fontSize: 12.5,
    fontWeight: '800',
  },
  mutedCopy: {
    color: WOOD_THEME.inkSecondary,
    fontSize: 12,
    fontWeight: '600',
  },
  receiptRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    backgroundColor: WOOD_THEME.cardMutedBg,
    borderRadius: 12,
    borderWidth: 1,
    borderColor: WOOD_THEME.cardBorder,
    padding: 10,
  },
  receiptIconWrap: {
    width: 34,
    height: 34,
    borderRadius: 10,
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
    color: WOOD_THEME.inkPrimary,
    fontSize: 12.5,
    fontWeight: '800',
  },
  receiptSub: {
    color: WOOD_THEME.inkSecondary,
    fontSize: 11,
    fontWeight: '600',
  },
  txRightCol: {
    alignItems: 'flex-end',
    gap: 2,
  },
  txDeltaText: {
    color: WOOD_THEME.inkPrimary,
    fontSize: 11.5,
    fontWeight: '800',
    fontVariant: ['tabular-nums'],
  },
  txLinkText: {
    color: WOOD_THEME.ctaWoodBg,
    fontSize: 10.5,
    fontWeight: '800',
  },
});
