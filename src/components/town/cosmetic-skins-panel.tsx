import { Image } from 'expo-image';
import { SymbolView } from 'expo-symbols';
import { useState } from 'react';
import { Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';

import { WOOD_THEME } from '@/components/town/wood-theme';
import {
  getNameplateCatalogItem,
  isCosmeticOwned,
  NAMEPLATE_CATALOG,
  TOWN_HALL_SKIN_CATALOG,
  WATCHTOWER_SKIN_CATALOG,
  type BuildingSkinCatalogItem,
  type CosmeticSlot,
  type EquippedCosmetics,
  type NameplateCatalogItem,
  type NameplateKey,
} from '@/game/cosmetic-skins';

interface PlayerNameplateBannerProps {
  readonly nameplateKey: NameplateKey;
  readonly playerName: string;
  readonly subtitle?: string;
  readonly height?: number;
}

/**
 * Renders a v3 transparent nameplate ribbon behind the player's name with a
 * subtle center scrim and crisp text shadow so the blank center 60% stays
 * legible against both light parchment and dark chrome backgrounds.
 */
export function PlayerNameplateBanner({
  nameplateKey,
  playerName,
  subtitle,
  height = 46,
}: PlayerNameplateBannerProps) {
  const item = getNameplateCatalogItem(nameplateKey);

  if (item === null) {
    return null;
  }

  return (
    <View style={[styles.bannerWrap, { height }]}>
      <Image
        source={{ uri: item.bannerUrl }}
        cachePolicy="memory-disk"
        contentFit="fill"
        recyclingKey={`nameplate-banner-${item.id}`}
        style={StyleSheet.absoluteFill}
      />
      <View style={styles.bannerTextArea}>
        <Text
          numberOfLines={1}
          ellipsizeMode="tail"
          style={[
            styles.bannerNameText,
            {
              color: item.textColor,
              textShadowColor: item.textShadowColor,
            },
          ]}
        >
          {playerName}
        </Text>
        {subtitle !== undefined && subtitle.length > 0 && (
          <Text
            numberOfLines={1}
            ellipsizeMode="tail"
            style={[
              styles.bannerSubText,
              {
                color: item.textColor,
                textShadowColor: item.textShadowColor,
              },
            ]}
          >
            {subtitle}
          </Text>
        )}
      </View>
    </View>
  );
}

interface CosmeticSkinsPanelProps {
  readonly playerName: string;
  readonly equippedCosmetics: EquippedCosmetics;
  readonly ownedCosmeticIds?: ReadonlySet<string> | readonly string[];
  readonly onSelectCosmetic: (slot: CosmeticSlot, value: string | null) => void;
}

function SkinTierBadge({ tier }: { readonly tier: 'founder' | 'heirloom' }) {
  const isFounder = tier === 'founder';

  return (
    <View
      style={[
        styles.tierBadge,
        isFounder ? styles.tierFounderBg : styles.tierHeirloomBg,
      ]}
    >
      <Text
        style={[
          styles.tierBadgeText,
          isFounder ? styles.tierFounderText : styles.tierHeirloomText,
        ]}
        numberOfLines={1}
      >
        {isFounder ? 'FOUNDER' : 'HEIRLOOM'}
      </Text>
    </View>
  );
}

function BuildingSkinRow({
  title,
  items,
  activeId,
  slot,
  ownedCosmeticIds,
  onSelect,
  onLockedTap,
}: {
  readonly title: string;
  readonly items: readonly BuildingSkinCatalogItem[];
  readonly activeId: string | null;
  readonly slot: 'townHallSkin' | 'watchtowerSkin';
  readonly ownedCosmeticIds?: ReadonlySet<string> | readonly string[];
  readonly onSelect: (slot: CosmeticSlot, value: string | null) => void;
  readonly onLockedTap: (label: string) => void;
}) {
  return (
    <View style={styles.groupBlock}>
      <Text style={styles.groupLabel}>{title}</Text>
      <ScrollView
        horizontal
        showsHorizontalScrollIndicator={false}
        contentContainerStyle={styles.chipRow}
      >
        <Pressable
          accessibilityRole="button"
          accessibilityState={{ selected: activeId === null }}
          onPress={() => {
            onSelect(slot, null);
          }}
          style={({ pressed }) => [
            styles.skinChip,
            activeId === null && styles.skinChipActive,
            pressed && styles.pressedScale,
          ]}
        >
          <View style={styles.defaultThumbBox}>
            <SymbolView
              name={{
                ios: 'building.2.fill',
                android: 'apartment',
                web: 'apartment',
              }}
              size={22}
              tintColor={WOOD_THEME.inkHeading}
            />
          </View>
          <Text
            style={[
              styles.chipLabel,
              activeId === null && styles.chipLabelActive,
            ]}
            numberOfLines={1}
          >
            Default
          </Text>
          <Text style={styles.statusTag} numberOfLines={1}>
            {activeId === null ? 'Equipped' : 'Owned'}
          </Text>
        </Pressable>

        {items.map((item) => {
          const owned = isCosmeticOwned(item.id, ownedCosmeticIds);
          const active = activeId === item.id;

          return (
            <Pressable
              key={item.id}
              accessibilityRole="button"
              accessibilityLabel={`${item.label}, ${owned ? (active ? 'equipped' : 'owned') : 'locked'}`}
              accessibilityState={{ selected: active, disabled: !owned }}
              onPress={() => {
                if (!owned) {
                  onLockedTap(item.label);

                  return;
                }

                onSelect(slot, item.id);
              }}
              style={({ pressed }) => [
                styles.skinChip,
                active && styles.skinChipActive,
                !owned && styles.skinChipLocked,
                pressed && styles.pressedScale,
              ]}
            >
              <View style={styles.thumbWrap}>
                <Image
                  source={{ uri: item.previewUrl }}
                  cachePolicy="memory-disk"
                  contentFit="cover"
                  recyclingKey={`skin-thumb-${item.id}`}
                  style={styles.skinThumb}
                />
                {!owned && (
                  <View style={styles.lockOverlay}>
                    <SymbolView
                      name={{
                        ios: 'lock.fill',
                        android: 'lock',
                        web: 'lock',
                      }}
                      size={16}
                      tintColor={WOOD_THEME.inkOnDark}
                    />
                  </View>
                )}
              </View>
              <Text
                style={[styles.chipLabel, active && styles.chipLabelActive]}
                numberOfLines={1}
              >
                {item.shortLabel}
              </Text>
              <SkinTierBadge tier={item.tier} />
              <Text
                style={[
                  styles.statusTag,
                  active && styles.statusTagActive,
                  !owned && styles.statusTagLocked,
                ]}
                numberOfLines={1}
              >
                {active ? 'Equipped' : owned ? 'Equip' : 'Locked'}
              </Text>
            </Pressable>
          );
        })}
      </ScrollView>
    </View>
  );
}

function NameplateRow({
  items,
  activeId,
  ownedCosmeticIds,
  onSelect,
  onLockedTap,
}: {
  readonly items: readonly NameplateCatalogItem[];
  readonly activeId: NameplateKey | null;
  readonly ownedCosmeticIds?: ReadonlySet<string> | readonly string[];
  readonly onSelect: (slot: CosmeticSlot, value: string | null) => void;
  readonly onLockedTap: (label: string) => void;
}) {
  return (
    <ScrollView
      horizontal
      showsHorizontalScrollIndicator={false}
      contentContainerStyle={styles.chipRow}
    >
      <Pressable
        accessibilityRole="button"
        accessibilityState={{ selected: activeId === null }}
        onPress={() => {
          onSelect('nameplate', null);
        }}
        style={({ pressed }) => [
          styles.nameplateChip,
          activeId === null && styles.skinChipActive,
          pressed && styles.pressedScale,
        ]}
      >
        <View style={styles.defaultNameplateBox}>
          <Text style={styles.defaultNameplateText}>Standard Tag</Text>
        </View>
        <Text
          style={[
            styles.chipLabel,
            activeId === null && styles.chipLabelActive,
          ]}
          numberOfLines={1}
        >
          Default
        </Text>
        <Text style={styles.statusTag} numberOfLines={1}>
          {activeId === null ? 'Equipped' : 'Owned'}
        </Text>
      </Pressable>

      {items.map((item) => {
        const owned = isCosmeticOwned(item.id, ownedCosmeticIds);
        const active = activeId === item.id;

        return (
          <Pressable
            key={item.id}
            accessibilityRole="button"
            accessibilityLabel={`${item.label}, ${owned ? (active ? 'equipped' : 'owned') : 'locked'}`}
            accessibilityState={{ selected: active, disabled: !owned }}
            onPress={() => {
              if (!owned) {
                onLockedTap(item.label);

                return;
              }

              onSelect('nameplate', item.id);
            }}
            style={({ pressed }) => [
              styles.nameplateChip,
              active && styles.skinChipActive,
              !owned && styles.skinChipLocked,
              pressed && styles.pressedScale,
            ]}
          >
            <View style={styles.nameplateThumbWrap}>
              <Image
                source={{ uri: item.bannerUrl }}
                cachePolicy="memory-disk"
                contentFit="contain"
                recyclingKey={`np-thumb-${item.id}`}
                style={styles.nameplateThumb}
              />
              {!owned && (
                <View style={styles.lockOverlay}>
                  <SymbolView
                    name={{
                      ios: 'lock.fill',
                      android: 'lock',
                      web: 'lock',
                    }}
                    size={14}
                    tintColor={WOOD_THEME.inkOnDark}
                  />
                </View>
              )}
            </View>
            <Text
              style={[styles.chipLabel, active && styles.chipLabelActive]}
              numberOfLines={1}
            >
              {item.shortLabel}
            </Text>
            <SkinTierBadge tier={item.tier} />
            <Text
              style={[
                styles.statusTag,
                active && styles.statusTagActive,
                !owned && styles.statusTagLocked,
              ]}
              numberOfLines={1}
            >
              {active ? 'Equipped' : owned ? 'Equip' : 'Locked'}
            </Text>
          </Pressable>
        );
      })}
    </ScrollView>
  );
}

export function CosmeticSkinsPanel({
  playerName,
  equippedCosmetics,
  ownedCosmeticIds,
  onSelectCosmetic,
}: CosmeticSkinsPanelProps) {
  const [lockedNotice, setLockedNotice] = useState<string | null>(null);

  const handleLockedTap = (label: string) => {
    setLockedNotice(`${label} is locked. Unlock it in the Store or Collection.`);
  };

  const handleSelect = (slot: CosmeticSlot, value: string | null) => {
    setLockedNotice(null);
    onSelectCosmetic(slot, value);
  };

  return (
    <View style={styles.card}>
      <View style={styles.headerCol}>
        <Text style={styles.title} numberOfLines={1}>
          SKINS &amp; NAMEPLATES
        </Text>
        <Text style={styles.hint} numberOfLines={2}>
          Applies immediately in your valley and profile.
        </Text>
      </View>

      {lockedNotice !== null && (
        <View style={styles.noticeBox}>
          <SymbolView
            name={{
              ios: 'lock.fill',
              android: 'lock',
              web: 'lock',
            }}
            size={13}
            tintColor={WOOD_THEME.badgeGoldText}
          />
          <Text style={styles.noticeText}>{lockedNotice}</Text>
        </View>
      )}

      <BuildingSkinRow
        title="TOWN HALL SKIN"
        items={TOWN_HALL_SKIN_CATALOG}
        activeId={equippedCosmetics.townHallSkin}
        slot="townHallSkin"
        ownedCosmeticIds={ownedCosmeticIds}
        onSelect={handleSelect}
        onLockedTap={handleLockedTap}
      />

      <BuildingSkinRow
        title="WATCHTOWER SKIN"
        items={WATCHTOWER_SKIN_CATALOG}
        activeId={equippedCosmetics.watchtowerSkin}
        slot="watchtowerSkin"
        ownedCosmeticIds={ownedCosmeticIds}
        onSelect={handleSelect}
        onLockedTap={handleLockedTap}
      />

      <View style={styles.groupBlock}>
        <Text style={styles.groupLabel}>NAMEPLATE BANNER</Text>
        {equippedCosmetics.nameplate !== null && (
          <View style={styles.livePreviewBox}>
            <PlayerNameplateBanner
              nameplateKey={equippedCosmetics.nameplate}
              playerName={playerName}
              height={44}
            />
          </View>
        )}
        <NameplateRow
          items={NAMEPLATE_CATALOG}
          activeId={equippedCosmetics.nameplate}
          ownedCosmeticIds={ownedCosmeticIds}
          onSelect={handleSelect}
          onLockedTap={handleLockedTap}
        />
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  card: {
    backgroundColor: WOOD_THEME.cardBg,
    borderWidth: 1.5,
    borderColor: WOOD_THEME.cardBorder,
    borderRadius: 16,
    padding: 12,
    gap: 10,
  },
  headerCol: {
    gap: 2,
  },
  title: {
    color: WOOD_THEME.inkHeading,
    fontSize: 12,
    fontWeight: '900',
    letterSpacing: 0.6,
  },
  hint: {
    color: WOOD_THEME.inkMuted,
    fontSize: 11,
    fontWeight: '600',
  },
  noticeBox: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    backgroundColor: WOOD_THEME.badgeGoldBg,
    borderWidth: 1,
    borderColor: WOOD_THEME.badgeGoldBorder,
    borderRadius: 10,
    paddingHorizontal: 10,
    paddingVertical: 7,
  },
  noticeText: {
    flex: 1,
    color: WOOD_THEME.badgeGoldText,
    fontSize: 11,
    fontWeight: '700',
  },
  groupBlock: {
    gap: 6,
  },
  groupLabel: {
    color: WOOD_THEME.inkSecondary,
    fontSize: 10.5,
    fontWeight: '800',
    letterSpacing: 0.5,
  },
  chipRow: {
    flexDirection: 'row',
    gap: 8,
    paddingVertical: 2,
  },
  skinChip: {
    width: 92,
    minHeight: 44,
    alignItems: 'center',
    gap: 4,
    paddingVertical: 7,
    paddingHorizontal: 6,
    borderRadius: 16,
    backgroundColor: WOOD_THEME.sheetBg,
    borderWidth: 1.5,
    borderColor: WOOD_THEME.cardBorder,
  },
  nameplateChip: {
    width: 118,
    minHeight: 44,
    alignItems: 'center',
    gap: 4,
    paddingVertical: 7,
    paddingHorizontal: 6,
    borderRadius: 16,
    backgroundColor: WOOD_THEME.sheetBg,
    borderWidth: 1.5,
    borderColor: WOOD_THEME.cardBorder,
  },
  skinChipActive: {
    backgroundColor: WOOD_THEME.tabActiveBg,
    borderColor: WOOD_THEME.tabActiveBorder,
  },
  skinChipLocked: {
    opacity: 0.78,
  },
  defaultThumbBox: {
    width: 56,
    height: 56,
    borderRadius: 10,
    backgroundColor: WOOD_THEME.tabInactiveBg,
    alignItems: 'center',
    justifyContent: 'center',
  },
  thumbWrap: {
    width: 56,
    height: 56,
    borderRadius: 10,
    overflow: 'hidden',
    backgroundColor: WOOD_THEME.tabInactiveBg,
    borderWidth: 1,
    borderColor: WOOD_THEME.imageOutline,
  },
  skinThumb: {
    width: 56,
    height: 56,
  },
  defaultNameplateBox: {
    width: 102,
    height: 30,
    borderRadius: 10,
    backgroundColor: WOOD_THEME.tabInactiveBg,
    borderWidth: 1,
    borderColor: WOOD_THEME.cardBorder,
    alignItems: 'center',
    justifyContent: 'center',
  },
  defaultNameplateText: {
    color: WOOD_THEME.inkHeading,
    fontSize: 10,
    fontWeight: '700',
  },
  nameplateThumbWrap: {
    width: 102,
    height: 30,
    borderRadius: 10,
    overflow: 'hidden',
    backgroundColor: WOOD_THEME.dockBg,
    alignItems: 'center',
    justifyContent: 'center',
  },
  nameplateThumb: {
    width: 102,
    height: 30,
  },
  lockOverlay: {
    position: 'absolute',
    inset: 0,
    backgroundColor: 'rgba(24, 16, 12, 0.52)',
    alignItems: 'center',
    justifyContent: 'center',
  },
  chipLabel: {
    color: WOOD_THEME.inkSecondary,
    fontSize: 10.5,
    fontWeight: '700',
  },
  chipLabelActive: {
    color: WOOD_THEME.inkPrimary,
    fontWeight: '900',
  },
  tierBadge: {
    borderRadius: 999,
    paddingHorizontal: 6,
    paddingVertical: 1,
  },
  tierFounderBg: {
    backgroundColor: WOOD_THEME.badgeGoldBg,
    borderWidth: 1,
    borderColor: WOOD_THEME.badgeGoldBorder,
  },
  tierHeirloomBg: {
    backgroundColor: WOOD_THEME.badgeIceBg,
    borderWidth: 1,
    borderColor: WOOD_THEME.badgeIceBorder,
  },
  tierBadgeText: {
    fontSize: 8.5,
    fontWeight: '900',
    letterSpacing: 0.4,
  },
  tierFounderText: {
    color: WOOD_THEME.badgeGoldText,
  },
  tierHeirloomText: {
    color: WOOD_THEME.badgeIceText,
  },
  statusTag: {
    color: WOOD_THEME.inkMuted,
    fontSize: 9.5,
    fontWeight: '700',
  },
  statusTagActive: {
    color: WOOD_THEME.ctaGreenBg,
    fontWeight: '900',
  },
  statusTagLocked: {
    color: WOOD_THEME.inkMuted,
  },
  pressedScale: {
    transform: [{ scale: 0.96 }],
  },
  livePreviewBox: {
    borderRadius: 10,
    overflow: 'hidden',
    backgroundColor: WOOD_THEME.sheetDeepBg,
    padding: 4,
  },
  bannerWrap: {
    width: '100%',
    justifyContent: 'center',
    alignItems: 'center',
    overflow: 'hidden',
  },
  bannerTextArea: {
    width: '60%',
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: 4,
  },
  bannerNameText: {
    fontSize: 13.5,
    fontWeight: '900',
    textShadowOffset: { width: 0, height: 1 },
    textShadowRadius: 3,
  },
  bannerSubText: {
    fontSize: 9.5,
    fontWeight: '800',
    textShadowOffset: { width: 0, height: 1 },
    textShadowRadius: 2,
  },
});
