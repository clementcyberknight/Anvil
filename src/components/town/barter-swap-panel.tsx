import { useState } from 'react';
import {
  Modal,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
} from 'react-native';

import { AtlasIconSprite } from '@/components/town/atlas-sprite';
import { WOOD_THEME } from '@/components/town/wood-theme';
import {
  pickInitialSwapIds,
  type SwapAsset,
} from '@/game/barter-swap-assets';

export type { SwapAsset };

export interface SwapProposal {
  readonly give: SwapAsset;
  readonly giveQty: number;
  readonly receive: SwapAsset;
  readonly receiveQty: number;
  readonly giveValueFc: number;
  readonly receiveValueFc: number;
}

interface BarterSwapPanelProps {
  readonly villagerName: string;
  readonly playerAssets: readonly SwapAsset[];
  readonly villagerAssets: readonly SwapAsset[];
  readonly isSubmitting: boolean;
  readonly onPropose: (proposal: SwapProposal) => void;
}

type PickerSide = 'NONE' | 'GIVE' | 'RECEIVE';

function clampQty(raw: number, available: number): number {
  if (!Number.isFinite(raw)) {
    return 0;
  }

  return Math.max(0, Math.min(available, Math.floor(raw)));
}

function findAsset(
  list: readonly SwapAsset[],
  id: string | null
): SwapAsset | null {
  if (id === null) {
    return null;
  }

  for (let i = 0; i < list.length; i += 1) {
    if (list[i].id === id) {
      return list[i];
    }
  }

  return null;
}

function SwapLeg({
  title,
  balanceLabel,
  asset,
  qty,
  pickerOpen,
  onTogglePicker,
  onChangeQty,
}: {
  readonly title: string;
  readonly balanceLabel: string;
  readonly asset: SwapAsset | null;
  readonly qty: number;
  readonly pickerOpen: boolean;
  readonly onTogglePicker: () => void;
  readonly onChangeQty: (next: number) => void;
}) {
  const available = asset?.available ?? 0;
  const valueFc = asset !== null ? Math.round(asset.unitValueFc * qty) : 0;

  return (
    <View style={styles.legCard}>
      <View style={styles.legHeaderRow}>
        <Text style={styles.legTitle}>{title}</Text>
        <Text style={styles.legBalance} numberOfLines={1}>
          {asset !== null ? `${balanceLabel}: ${available}` : balanceLabel}
        </Text>
      </View>

      <View style={styles.legMainRow}>
        <Pressable
          accessibilityRole="button"
          accessibilityLabel={`Choose what ${title.toLowerCase()}`}
          onPress={onTogglePicker}
          style={({ pressed }) => [
            styles.tokenPill,
            pickerOpen && styles.tokenPillOpen,
            pressed && styles.pressed,
          ]}
        >
          {asset !== null ? (
            <AtlasIconSprite iconKey={asset.iconKey} size={26} />
          ) : null}
          <Text style={styles.tokenPillText} numberOfLines={1}>
            {asset !== null ? asset.label : 'Select'}
          </Text>
          <Text style={styles.tokenChevron}>▾</Text>
        </Pressable>

        <View style={styles.qtyCluster}>
          <Pressable
            accessibilityRole="button"
            accessibilityLabel="Decrease amount"
            disabled={asset === null || qty <= 0}
            onPress={() => {
              onChangeQty(qty - 1);
            }}
            style={[styles.stepBtn, (asset === null || qty <= 0) && styles.disabled]}
            hitSlop={6}
          >
            <Text style={styles.stepBtnText}>−</Text>
          </Pressable>
          <TextInput
            value={String(qty)}
            editable={asset !== null}
            keyboardType="number-pad"
            selectTextOnFocus
            onChangeText={(text) => {
              const digits = text.replace(/[^0-9]/g, '');

              onChangeQty(digits.length === 0 ? 0 : Number(digits));
            }}
            style={styles.qtyInput}
            maxLength={6}
          />
          <Pressable
            accessibilityRole="button"
            accessibilityLabel="Increase amount"
            disabled={asset === null || qty >= available}
            onPress={() => {
              onChangeQty(qty + 1);
            }}
            style={[
              styles.stepBtn,
              (asset === null || qty >= available) && styles.disabled,
            ]}
            hitSlop={6}
          >
            <Text style={styles.stepBtnText}>+</Text>
          </Pressable>
        </View>
      </View>

      <View style={styles.legFooterRow}>
        <Text style={styles.valueText}>≈ {valueFc} FC</Text>
        {asset !== null && available > 0 && (
          <Pressable
            onPress={() => {
              onChangeQty(available);
            }}
            hitSlop={6}
          >
            <Text style={styles.maxText}>MAX</Text>
          </Pressable>
        )}
      </View>
    </View>
  );
}

function SwapAssetPickerSheet({
  visible,
  title,
  subtitle,
  assets,
  selectedId,
  onSelect,
  onClose,
}: {
  readonly visible: boolean;
  readonly title: string;
  readonly subtitle: string;
  readonly assets: readonly SwapAsset[];
  readonly selectedId: string | null;
  readonly onSelect: (id: string) => void;
  readonly onClose: () => void;
}) {
  const [query, setQuery] = useState<string>('');
  const cleanQuery = query.trim().toLowerCase();

  const filteredAssets: SwapAsset[] = [];

  for (let i = 0; i < assets.length; i += 1) {
    const a = assets[i];

    if (cleanQuery.length === 0 || a.label.toLowerCase().includes(cleanQuery)) {
      filteredAssets.push(a);
    }
  }

  return (
    <Modal
      visible={visible}
      transparent
      animationType="slide"
      onRequestClose={() => {
        setQuery('');
        onClose();
      }}
    >
      <View style={styles.sheetBackdrop}>
        <Pressable
          accessibilityRole="button"
          accessibilityLabel="Close item picker"
          onPress={() => {
            setQuery('');
            onClose();
          }}
          style={StyleSheet.absoluteFill}
        />

        <View style={styles.sheetCard}>
          <View style={styles.sheetHandle} />

          <View style={styles.sheetHeader}>
            <View style={styles.sheetHeaderText}>
              <Text style={styles.sheetTitle} numberOfLines={1}>
                {title}
              </Text>
              <Text style={styles.sheetSubtitle} numberOfLines={1}>
                {subtitle}
              </Text>
            </View>

            <Pressable
              accessibilityRole="button"
              accessibilityLabel="Close picker"
              onPress={() => {
                setQuery('');
                onClose();
              }}
              style={styles.sheetCloseBtn}
            >
              <Text style={styles.sheetCloseText}>✕</Text>
            </Pressable>
          </View>

          {assets.length > 4 && (
            <TextInput
              value={query}
              onChangeText={setQuery}
              placeholder="Search items…"
              placeholderTextColor={WOOD_THEME.inkMuted}
              style={styles.sheetSearchInput}
              returnKeyType="search"
            />
          )}

          <ScrollView
            style={styles.sheetList}
            contentContainerStyle={styles.sheetListContent}
            keyboardShouldPersistTaps="handled"
            showsVerticalScrollIndicator={false}
          >
            {filteredAssets.length === 0 ? (
              <View style={styles.sheetEmptyWrap}>
                <Text style={styles.emptyPickerText}>
                  {assets.length === 0
                    ? 'Nothing available to trade'
                    : 'No matching items'}
                </Text>
              </View>
            ) : (
              filteredAssets.map((a) => {
                const active = selectedId !== null && selectedId === a.id;
                const unavailable = a.available <= 0;

                return (
                  <Pressable
                    key={a.id}
                    accessibilityRole="button"
                    onPress={() => {
                      setQuery('');
                      onSelect(a.id);
                    }}
                    style={({ pressed }) => [
                      styles.sheetRow,
                      active && styles.sheetRowActive,
                      unavailable && styles.sheetRowMuted,
                      pressed && styles.pressed,
                    ]}
                  >
                    <View style={styles.sheetRowIconWrap}>
                      <AtlasIconSprite iconKey={a.iconKey} size={30} />
                    </View>

                    <View style={styles.sheetRowMid}>
                      <Text style={styles.sheetRowName} numberOfLines={1}>
                        {a.label}
                      </Text>
                      <Text style={styles.sheetRowPrice} numberOfLines={1}>
                        {a.kind === 'COINS'
                          ? unavailable
                            ? 'No Frost Coins available'
                            : 'Town currency'
                          : `≈ ${Math.round(a.unitValueFc)} FC each`}
                      </Text>
                    </View>

                    <View style={styles.sheetRowRight}>
                      <View
                        style={[
                          styles.sheetQtyBadge,
                          active && styles.sheetQtyBadgeActive,
                        ]}
                      >
                        <Text style={styles.sheetQtyText}>
                          {a.kind === 'COINS'
                            ? `${a.available} FC`
                            : `×${a.available}`}
                        </Text>
                      </View>
                    </View>
                  </Pressable>
                );
              })
            )}
          </ScrollView>
        </View>
      </View>
    </Modal>
  );
}

export function BarterSwapPanel({
  villagerName,
  playerAssets,
  villagerAssets,
  isSubmitting,
  onPropose,
}: BarterSwapPanelProps) {
  const initialPair = pickInitialSwapIds(playerAssets, villagerAssets);

  const [giveId, setGiveId] = useState<string | null>(initialPair.giveId);

  const [receiveId, setReceiveId] = useState<string | null>(
    initialPair.receiveId
  );

  const [giveQty, setGiveQty] = useState<number>(() => {
    const asset = findAsset(playerAssets, initialPair.giveId);

    return asset !== null && asset.available > 0 ? 1 : 0;
  });

  const [receiveQty, setReceiveQty] = useState<number>(() => {
    const asset = findAsset(villagerAssets, initialPair.receiveId);

    return asset !== null && asset.available > 0 ? 1 : 0;
  });

  const [pickerSide, setPickerSide] = useState<PickerSide>('NONE');

  const giveAsset = findAsset(playerAssets, giveId);
  const receiveAsset = findAsset(villagerAssets, receiveId);
  const safeGiveQty = giveAsset !== null ? clampQty(giveQty, giveAsset.available) : 0;

  const safeReceiveQty =
    receiveAsset !== null ? clampQty(receiveQty, receiveAsset.available) : 0;

  const giveValueFc =
    giveAsset !== null ? Math.round(giveAsset.unitValueFc * safeGiveQty) : 0;

  const receiveValueFc =
    receiveAsset !== null
      ? Math.round(receiveAsset.unitValueFc * safeReceiveQty)
      : 0;

  const bothCoins =
    giveAsset !== null &&
    receiveAsset !== null &&
    giveAsset.kind === 'COINS' &&
    receiveAsset.kind === 'COINS';

  const canPropose =
    !isSubmitting &&
    giveAsset !== null &&
    receiveAsset !== null &&
    safeGiveQty > 0 &&
    safeReceiveQty > 0 &&
    !bothCoins;

  const fairnessPct =
    receiveValueFc > 0 ? Math.round((giveValueFc / receiveValueFc) * 100) : 0;

  const fairnessLabel =
    receiveValueFc <= 0
      ? ''
      : fairnessPct >= 100
        ? 'Generous offer'
        : fairnessPct >= 85
          ? 'Fair offer'
          : 'Lowball — may be declined';

  const swapSides = (): void => {
    // Flip coins <-> item cleanly even when the other party lacks the exact same item label.
    const nextGive =
      receiveAsset !== null
        ? (playerAssets.find(
            (a) =>
              a.kind === receiveAsset.kind && a.label === receiveAsset.label
          ) ??
          (receiveAsset.kind === 'COINS'
            ? (playerAssets.find((a) => a.kind === 'COINS') ?? null)
            : (playerAssets.find((a) => a.kind === 'ITEM' && a.available > 0) ??
              playerAssets.find((a) => a.kind === 'ITEM') ??
              null)))
        : null;

    const nextReceive =
      giveAsset !== null
        ? (villagerAssets.find(
            (a) => a.kind === giveAsset.kind && a.label === giveAsset.label
          ) ??
          (giveAsset.kind === 'COINS'
            ? (villagerAssets.find((a) => a.kind === 'COINS') ?? null)
            : (villagerAssets.find(
                (a) => a.kind === 'ITEM' && a.available > 0
              ) ??
              villagerAssets.find((a) => a.kind === 'ITEM') ??
              null)))
        : null;

    if (nextGive !== null) {
      setGiveId(nextGive.id);
      setGiveQty(
        nextGive.available > 0
          ? Math.min(nextGive.available, Math.max(1, safeReceiveQty))
          : 0
      );
    }

    if (nextReceive !== null) {
      setReceiveId(nextReceive.id);
      setReceiveQty(
        nextReceive.available > 0
          ? Math.min(nextReceive.available, Math.max(1, safeGiveQty))
          : 0
      );
    }

    setPickerSide('NONE');
  };

  return (
    <View style={styles.panel}>
      <Text style={styles.panelLabel}>SWAP WITH {villagerName.toUpperCase()}</Text>

      <SwapLeg
        title="You give"
        balanceLabel="You have"
        asset={giveAsset}
        qty={safeGiveQty}
        pickerOpen={pickerSide === 'GIVE'}
        onTogglePicker={() => {
          setPickerSide('GIVE');
        }}
        onChangeQty={(next) => {
          setGiveQty(clampQty(next, giveAsset?.available ?? 0));
        }}
      />

      <View style={styles.flipRow}>
        <Pressable
          accessibilityRole="button"
          accessibilityLabel="Flip swap direction"
          onPress={swapSides}
          style={({ pressed }) => [styles.flipBtn, pressed && styles.pressed]}
          hitSlop={8}
        >
          <Text style={styles.flipBtnText}>⇅</Text>
        </Pressable>
      </View>

      <SwapLeg
        title="You receive"
        balanceLabel={`${villagerName} has`}
        asset={receiveAsset}
        qty={safeReceiveQty}
        pickerOpen={pickerSide === 'RECEIVE'}
        onTogglePicker={() => {
          setPickerSide('RECEIVE');
        }}
        onChangeQty={(next) => {
          setReceiveQty(clampQty(next, receiveAsset?.available ?? 0));
        }}
      />

      <SwapAssetPickerSheet
        visible={pickerSide !== 'NONE'}
        title={
          pickerSide === 'GIVE'
            ? 'Select Item to Give'
            : `Select Item from ${villagerName}`
        }
        subtitle={
          pickerSide === 'GIVE'
            ? 'Choose Frost Coins or any item from your pouch'
            : `Choose Frost Coins or items from ${villagerName}'s inventory`
        }
        assets={pickerSide === 'GIVE' ? playerAssets : villagerAssets}
        selectedId={pickerSide === 'GIVE' ? giveId : receiveId}
        onSelect={(id) => {
          if (pickerSide === 'GIVE') {
            const picked = findAsset(playerAssets, id);

            setGiveId(id);
            setGiveQty(picked !== null && picked.available > 0 ? 1 : 0);
          } else if (pickerSide === 'RECEIVE') {
            const picked = findAsset(villagerAssets, id);

            setReceiveId(id);
            setReceiveQty(picked !== null && picked.available > 0 ? 1 : 0);
          }

          setPickerSide('NONE');
        }}
        onClose={() => {
          setPickerSide('NONE');
        }}
      />

      {receiveValueFc > 0 && giveValueFc > 0 && (
        <View style={styles.rateRow}>
          <Text style={styles.rateText} numberOfLines={1}>
            {giveValueFc} FC ⇄ {receiveValueFc} FC
          </Text>
          <Text
            style={[
              styles.fairnessText,
              fairnessPct < 85 && styles.fairnessLow,
            ]}
          >
            {fairnessLabel}
          </Text>
        </View>
      )}

      {bothCoins ? (
        <Text style={styles.warnText}>
          Pick an item on one side — you can&apos;t swap Frost Coins for Frost
          Coins.
        </Text>
      ) : giveAsset !== null && giveAsset.available <= 0 ? (
        <Text style={styles.warnText}>
          You have 0 {giveAsset.label} available.
        </Text>
      ) : receiveAsset !== null && receiveAsset.available <= 0 ? (
        <Text style={styles.warnText}>
          {villagerName} has 0 {receiveAsset.label} right now.
        </Text>
      ) : null}

      <Pressable
        accessibilityRole="button"
        disabled={!canPropose}
        onPress={() => {
          if (giveAsset === null || receiveAsset === null) {
            return;
          }

          onPropose({
            give: giveAsset,
            giveQty: safeGiveQty,
            receive: receiveAsset,
            receiveQty: safeReceiveQty,
            giveValueFc,
            receiveValueFc,
          });
        }}
        style={({ pressed }) => [
          styles.proposeBtn,
          !canPropose && styles.disabled,
          pressed && canPropose && styles.pressed,
        ]}
      >
        <Text style={styles.proposeBtnText}>
          {isSubmitting ? `${villagerName} is reviewing…` : 'Propose Swap'}
        </Text>
      </Pressable>
    </View>
  );
}

const styles = StyleSheet.create({
  panel: {
    backgroundColor: WOOD_THEME.cardBg,
    borderWidth: 1,
    borderColor: WOOD_THEME.cardBorder,
    borderRadius: 14,
    padding: 10,
    gap: 6,
  },
  panelLabel: {
    color: WOOD_THEME.inkMuted,
    fontSize: 10,
    fontWeight: '800',
    letterSpacing: 0.6,
  },
  legCard: {
    backgroundColor: WOOD_THEME.sheetBg,
    borderWidth: 1,
    borderColor: WOOD_THEME.cardBorder,
    borderRadius: 12,
    paddingHorizontal: 10,
    paddingVertical: 8,
    gap: 6,
  },
  legHeaderRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    gap: 8,
  },
  legTitle: {
    color: WOOD_THEME.inkSecondary,
    fontSize: 11,
    fontWeight: '800',
  },
  legBalance: {
    color: WOOD_THEME.inkMuted,
    fontSize: 11,
    fontWeight: '700',
    flexShrink: 1,
    fontVariant: ['tabular-nums'],
  },
  legMainRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  tokenPill: {
    flex: 1,
    minHeight: 40,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    backgroundColor: WOOD_THEME.cardBg,
    borderWidth: 1.5,
    borderColor: WOOD_THEME.cardBorder,
    borderRadius: 999,
    paddingLeft: 6,
    paddingRight: 10,
  },
  tokenPillOpen: {
    borderColor: WOOD_THEME.tabActiveBorder,
  },
  tokenPillText: {
    flex: 1,
    color: WOOD_THEME.inkPrimary,
    fontSize: 13,
    fontWeight: '800',
  },
  tokenChevron: {
    color: WOOD_THEME.inkSecondary,
    fontSize: 12,
    fontWeight: '900',
  },
  qtyCluster: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
  },
  stepBtn: {
    width: 32,
    height: 32,
    borderRadius: 10,
    backgroundColor: WOOD_THEME.ctaWoodSoftBg,
    borderWidth: 1,
    borderColor: WOOD_THEME.cardBorder,
    alignItems: 'center',
    justifyContent: 'center',
  },
  stepBtnText: {
    color: WOOD_THEME.inkPrimary,
    fontSize: 16,
    fontWeight: '900',
  },
  qtyInput: {
    minWidth: 46,
    height: 36,
    textAlign: 'center',
    color: WOOD_THEME.inkHeading,
    fontSize: 17,
    fontWeight: '900',
    fontVariant: ['tabular-nums'],
    paddingVertical: 0,
  },
  legFooterRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
  },
  valueText: {
    color: WOOD_THEME.inkMuted,
    fontSize: 11,
    fontWeight: '700',
    fontVariant: ['tabular-nums'],
  },
  maxText: {
    color: WOOD_THEME.badgeGoldText,
    fontSize: 11,
    fontWeight: '900',
    letterSpacing: 0.5,
  },
  emptyPickerText: {
    color: WOOD_THEME.inkMuted,
    fontSize: 13,
    fontWeight: '600',
    paddingVertical: 16,
  },
  sheetBackdrop: {
    flex: 1,
    backgroundColor: WOOD_THEME.backdrop,
    justifyContent: 'flex-end',
  },
  sheetCard: {
    backgroundColor: WOOD_THEME.sheetBg,
    borderTopLeftRadius: 22,
    borderTopRightRadius: 22,
    borderTopWidth: 2,
    borderLeftWidth: 2,
    borderRightWidth: 2,
    borderColor: WOOD_THEME.sheetBorder,
    paddingHorizontal: 14,
    paddingTop: 10,
    paddingBottom: 22,
    maxHeight: '70%',
    gap: 10,
  },
  sheetHandle: {
    alignSelf: 'center',
    width: 40,
    height: 4,
    borderRadius: 999,
    backgroundColor: WOOD_THEME.cardBorder,
  },
  sheetHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 10,
  },
  sheetHeaderText: {
    flex: 1,
    gap: 2,
  },
  sheetTitle: {
    color: WOOD_THEME.inkHeading,
    fontSize: 16,
    fontWeight: '900',
  },
  sheetSubtitle: {
    color: WOOD_THEME.inkSecondary,
    fontSize: 11.5,
    fontWeight: '600',
  },
  sheetCloseBtn: {
    width: 34,
    height: 34,
    borderRadius: 17,
    backgroundColor: WOOD_THEME.closeBg,
    alignItems: 'center',
    justifyContent: 'center',
  },
  sheetCloseText: {
    color: WOOD_THEME.inkOnDark,
    fontSize: 14,
    fontWeight: '900',
  },
  sheetSearchInput: {
    minHeight: 40,
    backgroundColor: WOOD_THEME.cardBg,
    borderWidth: 1.5,
    borderColor: WOOD_THEME.cardBorder,
    borderRadius: 12,
    paddingHorizontal: 12,
    color: WOOD_THEME.inkPrimary,
    fontSize: 13,
    fontWeight: '600',
  },
  sheetList: {
    maxHeight: 340,
  },
  sheetListContent: {
    gap: 8,
    paddingBottom: 6,
  },
  sheetEmptyWrap: {
    alignItems: 'center',
    justifyContent: 'center',
    paddingVertical: 20,
  },
  sheetRow: {
    flexDirection: 'row',
    alignItems: 'center',
    minHeight: 54,
    gap: 10,
    backgroundColor: WOOD_THEME.cardBg,
    borderWidth: 1.5,
    borderColor: WOOD_THEME.cardBorder,
    borderRadius: 14,
    paddingHorizontal: 10,
    paddingVertical: 8,
  },
  sheetRowActive: {
    backgroundColor: WOOD_THEME.tabActiveBg,
    borderColor: WOOD_THEME.tabActiveBorder,
  },
  sheetRowMuted: {
    opacity: 0.65,
  },
  sheetRowIconWrap: {
    width: 38,
    height: 38,
    borderRadius: 10,
    backgroundColor: WOOD_THEME.sheetBg,
    alignItems: 'center',
    justifyContent: 'center',
  },
  sheetRowMid: {
    flex: 1,
    gap: 2,
  },
  sheetRowName: {
    color: WOOD_THEME.inkPrimary,
    fontSize: 13.5,
    fontWeight: '800',
  },
  sheetRowPrice: {
    color: WOOD_THEME.inkMuted,
    fontSize: 11,
    fontWeight: '600',
    fontVariant: ['tabular-nums'],
  },
  sheetRowRight: {
    alignItems: 'flex-end',
  },
  sheetQtyBadge: {
    backgroundColor: WOOD_THEME.ctaWoodSoftBg,
    borderRadius: 999,
    paddingHorizontal: 10,
    paddingVertical: 4,
  },
  sheetQtyBadgeActive: {
    backgroundColor: WOOD_THEME.badgeGoldBg,
  },
  sheetQtyText: {
    color: WOOD_THEME.inkHeading,
    fontSize: 12,
    fontWeight: '800',
    fontVariant: ['tabular-nums'],
  },
  flipRow: {
    alignItems: 'center',
    marginVertical: -12,
    zIndex: 2,
  },
  flipBtn: {
    width: 34,
    height: 34,
    borderRadius: 17,
    backgroundColor: WOOD_THEME.ctaWoodBg,
    borderWidth: 3,
    borderColor: WOOD_THEME.cardBg,
    alignItems: 'center',
    justifyContent: 'center',
  },
  flipBtnText: {
    color: WOOD_THEME.inkOnDark,
    fontSize: 15,
    fontWeight: '900',
  },
  rateRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    paddingHorizontal: 2,
    gap: 8,
  },
  rateText: {
    color: WOOD_THEME.inkSecondary,
    fontSize: 11.5,
    fontWeight: '700',
    fontVariant: ['tabular-nums'],
    flexShrink: 1,
  },
  fairnessText: {
    color: WOOD_THEME.ctaGreenBg,
    fontSize: 11,
    fontWeight: '800',
  },
  fairnessLow: {
    color: WOOD_THEME.ctaDangerBg,
  },
  warnText: {
    color: WOOD_THEME.ctaDangerBg,
    fontSize: 11.5,
    fontWeight: '700',
  },
  proposeBtn: {
    minHeight: 44,
    borderRadius: 12,
    backgroundColor: WOOD_THEME.ctaGoldBg,
    borderWidth: 1,
    borderColor: WOOD_THEME.ctaGoldBorder,
    alignItems: 'center',
    justifyContent: 'center',
  },
  proposeBtnText: {
    color: WOOD_THEME.inkPrimary,
    fontSize: 13,
    fontWeight: '900',
  },
  pressed: {
    transform: [{ scale: 0.97 }],
  },
  disabled: {
    opacity: 0.45,
  },
});
