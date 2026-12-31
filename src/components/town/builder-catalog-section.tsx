import { Image } from 'expo-image';
import { useState } from 'react';
import { Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';

import { WOOD_THEME } from '@/components/town/wood-theme';
import {
  TOWN_ATLAS_FRAMES,
  TOWN_ATLAS_HEIGHT,
  TOWN_ATLAS_WIDTH,
  TOWN_SUMMER_ATLAS_FRAMES,
  TOWN_SUMMER_ATLAS_HEIGHT,
  TOWN_SUMMER_ATLAS_WIDTH,
} from '@/game/town-atlas';
import type { Season } from '@/game/types';
import type { TownBuildingSpriteKey } from '@/game/valley-zones';

const WINTER_TOWN_ATLAS_SOURCE = require('@/assets/game_asset/compiled/town-atlas.webp');
const SUMMER_TOWN_ATLAS_SOURCE = require('@/assets/game_asset/compiled/town-atlas-summer.webp');

const ALTAR_PREVIEW_SOURCES = {
  WINTER: {
    altarFrost: require('@/assets/altars/compiled/altar-frost.webp'),
    altarHearth: require('@/assets/altars/compiled/altar-hearth.webp'),
    altarPine: require('@/assets/altars/compiled/altar-pine.webp'),
  },
  SUMMER: {
    altarFrost: require('@/assets/altars/compiled/altar-frost-summer.webp'),
    altarHearth: require('@/assets/altars/compiled/altar-hearth-summer.webp'),
    altarPine: require('@/assets/altars/compiled/altar-pine-summer.webp'),
  },
} as const;

export type BuilderBuildingKind =
  | 'COTTAGE'
  | 'GREENHOUSE'
  | 'LIVESTOCK_RANCH'
  | 'BAKERY'
  | 'WINDMILL'
  | 'SAWMILL'
  | 'MARKET_STALL'
  | 'FISHING_PIER'
  | 'SMOKEHOUSE'
  | 'CHEESE_CELLAR'
  | 'BLACKSMITH'
  | 'MINEHEAD'
  | 'HOSPITAL'
  | 'HOTEL'
  | 'BANK'
  | 'ICE_TRAP'
  | 'WATCHTOWER'
  | 'SNOWBALL_CATAPULT'
  | 'BARRACKS';

export type BuilderCategoryFilter =
  | 'ALL'
  | 'HOUSING'
  | 'FARM'
  | 'BUSINESS'
  | 'DEFENSE';

export interface BuilderCatalogEntry {
  readonly kind: BuilderBuildingKind;
  readonly spriteKey: TownBuildingSpriteKey;
  readonly category: Exclude<BuilderCategoryFilter, 'ALL'>;
  readonly label: string;
  readonly costFc: number;
  readonly durationLabel: string;
  readonly description: string;
  readonly mayorOnly?: boolean;
}

export const BUILDER_CATALOG: readonly BuilderCatalogEntry[] = [
  // Housing
  {
    kind: 'COTTAGE',
    spriteKey: 'cottage',
    category: 'HOUSING',
    label: 'Personal Cottage',
    costFc: 75,
    durationLabel: '13s',
    description: 'Timber home for 4 citizens · Required for marriage & rent income',
  },
  // Farms & Livestock
  {
    kind: 'GREENHOUSE',
    spriteKey: 'greenhouse',
    category: 'FARM',
    label: 'Player Greenhouse',
    costFc: 115,
    durationLabel: '19s',
    description:
      '0% planting fee + earns passive FC from idle plots & hired staff even when not actively farming',
  },
  {
    kind: 'LIVESTOCK_RANCH',
    spriteKey: 'livestockRanch',
    category: 'FARM',
    label: 'Alpine Livestock Homestead',
    costFc: 130,
    durationLabel: '21s',
    description: 'Rear Chickens, Cows, Sheep & Bees for Milk, Eggs, Honey, Meat & Leather',
  },
  // Shops & Workshops (every non-civic, non-defense, non-builder building)
  {
    kind: 'BAKERY',
    spriteKey: 'bakery',
    category: 'BUSINESS',
    label: 'Cozy Bakery',
    costFc: 85,
    durationLabel: '16s',
    description: 'Bake artisan bread & pies · Hire up to 3 staff & earn profits',
  },
  {
    kind: 'FISHING_PIER',
    spriteKey: 'fishingPier',
    category: 'BUSINESS',
    label: 'Lakeside Fishing Pier',
    costFc: 85,
    durationLabel: '15s',
    description: 'Supply Lake Trout, Frost Carp & Glacier Salmon to the valley',
  },
  {
    kind: 'WINDMILL',
    spriteKey: 'windmill',
    category: 'BUSINESS',
    label: 'Alpine Windmill',
    costFc: 90,
    durationLabel: '16s',
    description: 'Mill Wheat into Fine Flour & Maize into Milled Animal Feed',
  },
  {
    kind: 'SAWMILL',
    spriteKey: 'sawmill',
    category: 'BUSINESS',
    label: 'Timber Sawmill',
    costFc: 90,
    durationLabel: '18s',
    description: 'Mill logs into Pine Planks & Split Firewood for Winter hearths',
  },
  {
    kind: 'MARKET_STALL',
    spriteKey: 'tradePost',
    category: 'BUSINESS',
    label: 'Market Trade Post',
    costFc: 95,
    durationLabel: '19s',
    description:
      'Town-owned central marketplace aggregator · Routes sales to shops & collects trade fees into Treasury',
    mayorOnly: true,
  },
  {
    kind: 'SMOKEHOUSE',
    spriteKey: 'smokehouse',
    category: 'BUSINESS',
    label: 'Glacier Smokehouse',
    costFc: 95,
    durationLabel: '16s',
    description: 'Smoke fish & cure meats that keep citizens fed through Winter',
  },
  {
    kind: 'CHEESE_CELLAR',
    spriteKey: 'cheeseCellar',
    category: 'BUSINESS',
    label: 'Alpine Cheese Cellar',
    costFc: 100,
    durationLabel: '18s',
    description: 'Age Alpine Cheese, churn butter & store valley provisions',
  },
  {
    kind: 'BLACKSMITH',
    spriteKey: 'blacksmith',
    category: 'BUSINESS',
    label: 'Forge & Smithy',
    costFc: 110,
    durationLabel: '22s',
    description: 'Smelt Iron & Gold ingots, forge axes, shields & tool repair kits',
  },
  {
    kind: 'MINEHEAD',
    spriteKey: 'minehead',
    category: 'BUSINESS',
    label: 'Alpine Minehead',
    costFc: 125,
    durationLabel: '22s',
    description: 'Mining shaft supplying coal, iron ore, gold & glacier crystals',
  },
  {
    kind: 'HOSPITAL',
    spriteKey: 'hospital',
    category: 'BUSINESS',
    label: 'Alpine Hospital',
    costFc: 140,
    durationLabel: '24s',
    description: 'Valley clinic staffed by Doctors brewing Healing Salve & Tea',
  },
  {
    kind: 'BANK',
    spriteKey: 'bank',
    category: 'BUSINESS',
    label: 'Town Bank Branch',
    costFc: 160,
    durationLabel: '25s',
    description: 'Private banking house employing Town Bankers & earning fees',
  },
  {
    kind: 'HOTEL',
    spriteKey: 'hotel',
    category: 'BUSINESS',
    label: "Alpine Travelers' Inn",
    costFc: 200,
    durationLabel: '25s',
    description:
      'Welcomes passing Travelling NPCs for overnight stays, boosting town visitors & earning lodging FC',
  },
  // Attack & Defense (Mayor-Only)
  {
    kind: 'ICE_TRAP',
    spriteKey: 'iceTrap',
    category: 'DEFENSE',
    label: 'Frost Ice Trap',
    costFc: 75,
    durationLabel: '10s',
    description: 'Perimeter snare that slows & damages attacking enemy raiders',
    mayorOnly: true,
  },
  {
    kind: 'WATCHTOWER',
    spriteKey: 'guardWatchtower',
    category: 'DEFENSE',
    label: 'Garrison Watchtower',
    costFc: 120,
    durationLabel: '16s',
    description: 'Long-range archer tower that fires at enemy raiders during attacks',
    mayorOnly: true,
  },
  {
    kind: 'SNOWBALL_CATAPULT',
    spriteKey: 'snowballCatapult',
    category: 'DEFENSE',
    label: 'Snowball Catapult',
    costFc: 165,
    durationLabel: '19s',
    description: 'Heavy siege launcher that batters enemy warbands from afar',
    mayorOnly: true,
  },
  {
    kind: 'BARRACKS',
    spriteKey: 'barracks',
    category: 'DEFENSE',
    label: 'Watch Barracks',
    costFc: 180,
    durationLabel: '22s',
    description: 'Fortified garrison adding +2 Defender Guards during town raids',
    mayorOnly: true,
  },
];

const FILTER_TABS: readonly {
  readonly key: BuilderCategoryFilter;
  readonly label: string;
}[] = [
  { key: 'ALL', label: 'All' },
  { key: 'HOUSING', label: 'Housing' },
  { key: 'FARM', label: 'Farms' },
  { key: 'BUSINESS', label: 'Shops' },
  { key: 'DEFENSE', label: 'Defense' },
];

function BlueprintSpritePreview({
  spriteKey,
  season,
}: {
  readonly spriteKey: TownBuildingSpriteKey;
  readonly season: Season;
}) {
  const isSummer = season === 'SUMMER';
  const boxSize = 52;

  if (
    spriteKey === 'altarFrost' ||
    spriteKey === 'altarHearth' ||
    spriteKey === 'altarPine'
  ) {
    const altarSource = isSummer
      ? ALTAR_PREVIEW_SOURCES.SUMMER[spriteKey]
      : ALTAR_PREVIEW_SOURCES.WINTER[spriteKey];

    return (
      <View style={styles.previewFrame}>
        <Image
          source={altarSource}
          cachePolicy="memory-disk"
          contentFit="contain"
          style={{ width: boxSize, height: boxSize }}
        />
      </View>
    );
  }

  const frame = isSummer
    ? TOWN_SUMMER_ATLAS_FRAMES[spriteKey]
    : TOWN_ATLAS_FRAMES[spriteKey];

  const atlasW = isSummer ? TOWN_SUMMER_ATLAS_WIDTH : TOWN_ATLAS_WIDTH;
  const atlasH = isSummer ? TOWN_SUMMER_ATLAS_HEIGHT : TOWN_ATLAS_HEIGHT;
  const scale = Math.min(boxSize / frame.width, boxSize / frame.height);
  const drawW = frame.width * scale;
  const drawH = frame.height * scale;
  const offsetX = (boxSize - drawW) / 2;
  const offsetY = (boxSize - drawH) / 2;

  return (
    <View style={styles.previewFrame}>
      <View
        style={{
          width: drawW,
          height: drawH,
          marginLeft: offsetX,
          marginTop: offsetY,
          overflow: 'hidden',
        }}
      >
        <Image
          source={
            isSummer ? SUMMER_TOWN_ATLAS_SOURCE : WINTER_TOWN_ATLAS_SOURCE
          }
          cachePolicy="memory"
          contentFit="fill"
          style={{
            position: 'absolute',
            width: atlasW * scale,
            height: atlasH * scale,
            left: -frame.x * scale,
            top: -frame.y * scale,
          }}
        />
      </View>
    </View>
  );
}

export interface BuilderCatalogSectionProps {
  readonly season: Season;
  readonly playerCoins: number;
  readonly treasuryCoins?: number;
  readonly isPlayerMayor: boolean;
  readonly onBuild: (kind: BuilderBuildingKind) => void;
  readonly onClose: () => void;
}

export function BuilderCatalogSection({
  season,
  playerCoins,
  treasuryCoins,
  isPlayerMayor,
  onBuild,
  onClose,
}: BuilderCatalogSectionProps) {
  const [filter, setFilter] = useState<BuilderCategoryFilter>('ALL');

  const activeBudgetFc = isPlayerMayor
    ? (treasuryCoins ?? playerCoins)
    : playerCoins;

  const visibleItems: BuilderCatalogEntry[] = [];

  for (let i = 0; i < BUILDER_CATALOG.length; i += 1) {
    const entry = BUILDER_CATALOG[i];

    if (filter === 'ALL' || entry.category === filter) {
      visibleItems.push(entry);
    }
  }

  return (
    <View style={styles.section}>
      <View style={styles.headerRow}>
        <View style={styles.headerTextCol}>
          <Text style={styles.sectionTitle}>
            {isPlayerMayor
              ? 'COMMISSION TOWN BUILDING'
              : 'COMMISSION BUILDING'}
          </Text>
          <Text style={styles.sectionHint}>
            {isPlayerMayor
              ? 'Mayor Mode: Paid directly from Town Treasury · Every structure built is Town-Owned.'
              : 'Paid from your personal pouch · Attack & Defense are Mayor-only.'}
          </Text>
        </View>
        <View style={styles.balancePill}>
          <Text style={styles.balanceText}>
            {isPlayerMayor
              ? `Treasury: ${activeBudgetFc} FC`
              : `${activeBudgetFc} FC`}
          </Text>
        </View>
      </View>

      <ScrollView
        horizontal
        showsHorizontalScrollIndicator={false}
        contentContainerStyle={styles.filterRow}
      >
        {FILTER_TABS.map((tab) => {
          const active = filter === tab.key;

          return (
            <Pressable
              key={tab.key}
              accessibilityRole="tab"
              accessibilityState={{ selected: active }}
              onPress={() => {
                setFilter(tab.key);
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
                {tab.label}
              </Text>
            </Pressable>
          );
        })}
      </ScrollView>

      <View style={styles.list}>
        {visibleItems.map((item) => {
          const lockedByMayor = item.mayorOnly === true && !isPlayerMayor;
          const canAfford = activeBudgetFc >= item.costFc;
          const disabled = lockedByMayor || !canAfford;

          const displayLabel = isPlayerMayor
            ? item.kind === 'COTTAGE'
              ? 'Town Cottage'
              : item.kind === 'GREENHOUSE'
                ? 'Community Greenhouse'
                : item.label
            : item.label;

          const displayDescription = isPlayerMayor
            ? item.kind === 'COTTAGE'
              ? 'Town-Owned public home for +4 citizens · Auto-collects 20m rent into Town Treasury'
              : item.kind === 'GREENHOUSE'
                ? 'Town-Owned public dome · Citizens pay Mayor Tax % planting fee into Town Treasury'
                : `Town-Owned · ${item.description}`
            : item.description;

          return (
            <View
              key={item.kind}
              style={[styles.card, lockedByMayor && styles.cardLocked]}
            >
              <BlueprintSpritePreview
                spriteKey={item.spriteKey}
                season={season}
              />

              <View style={styles.cardBody}>
                <View style={styles.titleRow}>
                  <Text style={styles.cardTitle} numberOfLines={1}>
                    {displayLabel}
                  </Text>
                  {item.mayorOnly === true && (
                    <View
                      style={[
                        styles.mayorBadge,
                        lockedByMayor && styles.mayorBadgeLocked,
                      ]}
                    >
                      <Text
                        style={[
                          styles.mayorBadgeText,
                          lockedByMayor && styles.mayorBadgeTextLocked,
                        ]}
                      >
                        MAYOR ONLY
                      </Text>
                    </View>
                  )}
                </View>

                <Text style={styles.cardDesc} numberOfLines={2}>
                  {displayDescription}
                </Text>

                <View style={styles.cardFooter}>
                  <Text style={styles.metaText}>
                    Build {item.durationLabel}
                  </Text>

                  <Pressable
                    accessibilityRole="button"
                    accessibilityLabel={`Build ${displayLabel} for ${item.costFc} Frost Coins`}
                    disabled={disabled}
                    onPress={() => {
                      onBuild(item.kind);
                      onClose();
                    }}
                    style={({ pressed }) => [
                      styles.buildCta,
                      disabled && styles.buildCtaDisabled,
                      pressed && !disabled && styles.pressedScale,
                    ]}
                  >
                    <Text
                      style={[
                        styles.buildCtaText,
                        disabled && styles.buildCtaTextDisabled,
                      ]}
                    >
                      {lockedByMayor
                        ? 'Mayor Only'
                        : canAfford
                          ? isPlayerMayor
                            ? `Treasury · ${item.costFc} FC`
                            : `Build · ${item.costFc} FC`
                          : `${item.costFc} FC`}
                    </Text>
                  </Pressable>
                </View>
              </View>
            </View>
          );
        })}
      </View>
    </View>
  );
}

// Concentric radii (better-ui §1): card radius 14 = inner preview radius 8 + 6px inset.
// Subtle 1px pure-black low-opacity image outline (better-ui §8) on preview frames.
// All interactive buttons & filter tabs meet >= 44px touch target height (better-ui §13)
// with tactile 0.96 press scale (better-ui §9).
const styles = StyleSheet.create({
  section: {
    gap: 10,
  },
  headerRow: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    justifyContent: 'space-between',
    gap: 10,
  },
  headerTextCol: {
    flex: 1,
    gap: 2,
  },
  sectionTitle: {
    color: WOOD_THEME.inkHeading,
    fontSize: 12,
    fontWeight: '900',
    letterSpacing: 0.6,
  },
  sectionHint: {
    color: WOOD_THEME.inkSecondary,
    fontSize: 11.5,
    lineHeight: 16,
  },
  balancePill: {
    backgroundColor: WOOD_THEME.badgeGoldBg,
    borderWidth: 1,
    borderColor: WOOD_THEME.badgeGoldBorder,
    borderRadius: 10,
    paddingHorizontal: 10,
    paddingVertical: 5,
  },
  balanceText: {
    color: WOOD_THEME.badgeGoldText,
    fontSize: 12,
    fontWeight: '900',
    fontVariant: ['tabular-nums'],
  },
  filterRow: {
    flexDirection: 'row',
    gap: 8,
    paddingVertical: 2,
  },
  filterPill: {
    minHeight: 44,
    paddingHorizontal: 14,
    borderRadius: 12,
    backgroundColor: WOOD_THEME.tabInactiveBg,
    alignItems: 'center',
    justifyContent: 'center',
  },
  filterPillActive: {
    backgroundColor: WOOD_THEME.ctaWoodBg,
  },
  filterPillText: {
    color: WOOD_THEME.inkHeading,
    fontSize: 12,
    fontWeight: '800',
  },
  filterPillTextActive: {
    color: WOOD_THEME.inkOnDark,
  },
  list: {
    gap: 8,
  },
  card: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    padding: 8,
    borderRadius: 16,
    backgroundColor: WOOD_THEME.cardBg,
    shadowColor: '#000000',
    shadowOpacity: 0.08,
    shadowRadius: 6,
    shadowOffset: { width: 0, height: 2 },
    elevation: 2,
  },
  cardLocked: {
    opacity: 0.78,
  },
  previewFrame: {
    width: 60,
    height: 60,
    borderRadius: 8,
    padding: 4,
    backgroundColor: WOOD_THEME.cardMutedBg,
    borderWidth: 1,
    borderColor: 'rgba(0, 0, 0, 0.1)',
    overflow: 'hidden',
    alignItems: 'flex-start',
    justifyContent: 'flex-start',
  },
  cardBody: {
    flex: 1,
    gap: 4,
  },
  titleRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
  },
  cardTitle: {
    flexShrink: 1,
    color: WOOD_THEME.inkPrimary,
    fontSize: 13.5,
    fontWeight: '900',
  },
  mayorBadge: {
    backgroundColor: WOOD_THEME.badgeGoldBg,
    borderRadius: 6,
    paddingHorizontal: 6,
    paddingVertical: 2,
  },
  mayorBadgeLocked: {
    backgroundColor: WOOD_THEME.ctaDangerSoftBg,
  },
  mayorBadgeText: {
    color: WOOD_THEME.badgeGoldText,
    fontSize: 9.5,
    fontWeight: '900',
    letterSpacing: 0.4,
  },
  mayorBadgeTextLocked: {
    color: WOOD_THEME.ctaDangerText,
  },
  cardDesc: {
    color: WOOD_THEME.inkSecondary,
    fontSize: 11.5,
    lineHeight: 15.5,
  },
  cardFooter: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginTop: 2,
    gap: 8,
  },
  metaText: {
    color: WOOD_THEME.inkMuted,
    fontSize: 11,
    fontWeight: '700',
    fontVariant: ['tabular-nums'],
  },
  buildCta: {
    minHeight: 44,
    minWidth: 108,
    paddingHorizontal: 14,
    borderRadius: 10,
    backgroundColor: WOOD_THEME.ctaGoldBg,
    alignItems: 'center',
    justifyContent: 'center',
    shadowColor: '#000000',
    shadowOpacity: 0.1,
    shadowRadius: 3,
    shadowOffset: { width: 0, height: 1 },
    elevation: 1,
  },
  buildCtaDisabled: {
    backgroundColor: WOOD_THEME.tabInactiveBg,
    shadowOpacity: 0,
    elevation: 0,
  },
  buildCtaText: {
    color: WOOD_THEME.inkPrimary,
    fontSize: 12,
    fontWeight: '900',
    fontVariant: ['tabular-nums'],
  },
  buildCtaTextDisabled: {
    color: WOOD_THEME.inkMuted,
  },
  pressedScale: {
    transform: [{ scale: 0.96 }],
  },
});
