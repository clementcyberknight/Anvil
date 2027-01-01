import { Image } from 'expo-image';
import { memo } from 'react';
import { StyleSheet, View } from 'react-native';

import {
  ARMY_ACTION_ATLAS_HEIGHT,
  ARMY_ACTION_ATLAS_WIDTH,
  ARMY_ATTACK_FRAMES,
  getArmyActionAtlasAsset,
} from '@/game/army-action-atlas';
import {
  ARMY_TIER_ATLAS_HEIGHT,
  ARMY_TIER_ATLAS_WIDTH,
  ARMY_TIER_FRAMES,
  getArmyTierAtlasAsset,
  resolveArmyUnitVisualTier,
} from '@/game/army-tier-atlas';
import {
  HERO_OUTFIT_ATLAS_HEIGHT,
  HERO_OUTFIT_ATLAS_WIDTH,
  HERO_OUTFIT_CELL_SIZE,
  HERO_OUTFIT_ROW,
  type HeroOutfitKey,
} from '@/game/hero-outfit-atlas';
import {
  type GameIconKey,
  ICON_ATLAS_FRAMES,
  ICON_ATLAS_HEIGHT,
  ICON_ATLAS_WIDTH,
  ICON_CELL_SIZE,
} from '@/game/icon-atlas';
import {
  SURVIVAL_ATLAS_FRAMES,
  SURVIVAL_ATLAS_HEIGHT,
  SURVIVAL_ATLAS_WIDTH,
  SURVIVAL_CELL_SIZE,
  type SurvivalIconKey,
} from '@/game/survival-atlas';
import type { RaidUnitKey } from '@/game/town-governance';
import {
  VILLAGER_ATLAS_HEIGHT,
  VILLAGER_ATLAS_WIDTH,
  VILLAGER_CELL_SIZE,
} from '@/game/villager-atlas';

const ICONS_ATLAS_SOURCE = require('@/assets/resource-asset/compiled/icons-atlas.webp');
const ICON_LIVESTOCK_CHICKEN_SOURCE = require('@/assets/resource-asset/compiled/icon-livestock-chicken.webp');
const ICON_LIVESTOCK_COW_SOURCE = require('@/assets/resource-asset/compiled/icon-livestock-cow.webp');
const ICON_LIVESTOCK_SHEEP_SOURCE = require('@/assets/resource-asset/compiled/icon-livestock-sheep.webp');
const ICON_LIVESTOCK_BEES_SOURCE = require('@/assets/resource-asset/compiled/icon-livestock-bees.webp');
const ICON_ANIMAL_FEED_SOURCE = require('@/assets/resource-asset/compiled/icon-animal-feed.webp');
const SURVIVAL_ATLAS_SOURCE = require('@/assets/survival-asset/compiled/survival-atlas.webp');
const VILLAGERS_ATLAS_SOURCE = require('@/assets/villager-asset/compiled/villagers-atlas.webp');
const HERO_OUTFITS_ATLAS_SOURCE = require('@/assets/villager-asset/compiled/hero-outfits-atlas.webp');

const CUSTOM_GAME_ICON_SOURCES: Partial<Record<GameIconKey, number>> = {
  forageBasket: ICON_LIVESTOCK_CHICKEN_SOURCE,
  milkPail: ICON_LIVESTOCK_COW_SOURCE,
  woolShears: ICON_LIVESTOCK_SHEEP_SOURCE,
  beeSmoker: ICON_LIVESTOCK_BEES_SOURCE,
  fertilizerBag: ICON_ANIMAL_FEED_SOURCE,
};

/**
 * Ultra-lightweight UI sprite components backed by a single memory-cached
 * `expo-image` bitmap + `overflow: 'hidden'` viewport crop.
 *
 * Unlike `@shopify/react-native-skia`'s `<Canvas>`, these allocate ZERO WebGL /
 * Metal / Vulkan surfaces, so rendering 20–40 icons or portraits inside a
 * scrolling modal or HUD costs ~0ms and 0 extra GPU surfaces.
 */
export const AtlasIconSprite = memo(function AtlasIconSprite({
  iconKey,
  size,
}: {
  readonly iconKey: GameIconKey;
  readonly size: number;
}) {
  const customSource = CUSTOM_GAME_ICON_SOURCES[iconKey];

  if (customSource !== undefined) {
    return (
      <View style={[styles.clipBox, { width: size, height: size }]}>
        <Image
          source={customSource}
          cachePolicy="memory-disk"
          contentFit="contain"
          style={{ width: size, height: size }}
        />
      </View>
    );
  }

  const frame = ICON_ATLAS_FRAMES[iconKey];
  const scale = size / ICON_CELL_SIZE;

  return (
    <View style={[styles.clipBox, { width: size, height: size }]}>
      <Image
        source={ICONS_ATLAS_SOURCE}
        cachePolicy="memory"
        contentFit="fill"
        style={{
          position: 'absolute',
          width: ICON_ATLAS_WIDTH * scale,
          height: ICON_ATLAS_HEIGHT * scale,
          left: -frame.x * scale,
          top: -frame.y * scale,
        }}
      />
    </View>
  );
});

export const VillagerSpritePortrait = memo(function VillagerSpritePortrait({
  roleRow,
  size,
  direction = 0,
  frame = 0,
}: {
  readonly roleRow: number;
  readonly size: number;
  readonly direction?: 0 | 1 | 2 | 3;
  readonly frame?: 0 | 1 | 2 | 3;
}) {
  const scale = size / VILLAGER_CELL_SIZE;
  const colIndex = direction * 4 + frame;

  return (
    <View style={[styles.clipBox, { width: size, height: size }]}>
      <Image
        source={VILLAGERS_ATLAS_SOURCE}
        cachePolicy="memory"
        contentFit="fill"
        style={{
          position: 'absolute',
          width: VILLAGER_ATLAS_WIDTH * scale,
          height: VILLAGER_ATLAS_HEIGHT * scale,
          left: -colIndex * VILLAGER_CELL_SIZE * scale,
          top: -roleRow * VILLAGER_CELL_SIZE * scale,
        }}
      />
    </View>
  );
});

export const HeroOutfitPortrait = memo(function HeroOutfitPortrait({
  outfit,
  size,
  direction = 0,
  frame = 0,
}: {
  readonly outfit: HeroOutfitKey;
  readonly size: number;
  readonly direction?: 0 | 1 | 2 | 3;
  readonly frame?: 0 | 1 | 2 | 3;
}) {
  const rowIndex = HERO_OUTFIT_ROW[outfit];
  const scale = size / HERO_OUTFIT_CELL_SIZE;
  const colIndex = direction * 4 + frame;

  return (
    <View style={[styles.clipBox, { width: size, height: size }]}>
      <Image
        source={HERO_OUTFITS_ATLAS_SOURCE}
        cachePolicy="memory"
        contentFit="fill"
        style={{
          position: 'absolute',
          width: HERO_OUTFIT_ATLAS_WIDTH * scale,
          height: HERO_OUTFIT_ATLAS_HEIGHT * scale,
          left: -colIndex * HERO_OUTFIT_CELL_SIZE * scale,
          top: -rowIndex * HERO_OUTFIT_CELL_SIZE * scale,
        }}
      />
    </View>
  );
});

export function ArmyUnitPortrait({
  unitKey,
  roleRow,
  level,
  size = 48,
  pose = 'idle',
}: {
  readonly unitKey: RaidUnitKey;
  readonly roleRow: number;
  readonly level: number;
  readonly size?: number;
  readonly pose?: 'idle' | 'attack';
}) {
  const tier = resolveArmyUnitVisualTier(level);

  if (tier === 1) {
    return <VillagerSpritePortrait roleRow={roleRow} size={size} />;
  }

  const attackFrame =
    pose === 'attack' ? ARMY_ATTACK_FRAMES[unitKey]?.[tier] : undefined;

  if (attackFrame !== undefined) {
    const scale = size / attackFrame.width;

    return (
      <View style={[styles.clipBox, { width: size, height: size }]}>
        <Image
          source={getArmyActionAtlasAsset()}
          cachePolicy="memory"
          contentFit="fill"
          style={{
            position: 'absolute',
            width: ARMY_ACTION_ATLAS_WIDTH * scale,
            height: ARMY_ACTION_ATLAS_HEIGHT * scale,
            left: -attackFrame.x * scale,
            top: -attackFrame.y * scale,
          }}
        />
      </View>
    );
  }

  const frame = ARMY_TIER_FRAMES[unitKey][tier];
  const scale = size / frame.width;

  return (
    <View style={[styles.clipBox, { width: size, height: size }]}>
      <Image
        source={getArmyTierAtlasAsset()}
        cachePolicy="memory"
        contentFit="fill"
        style={{
          position: 'absolute',
          width: ARMY_TIER_ATLAS_WIDTH * scale,
          height: ARMY_TIER_ATLAS_HEIGHT * scale,
          left: -frame.x * scale,
          top: -frame.y * scale,
        }}
      />
    </View>
  );
}

export const SurvivalAtlasSprite = memo(function SurvivalAtlasSprite({
  iconKey,
  size,
}: {
  readonly iconKey: SurvivalIconKey;
  readonly size: number;
}) {
  const frame = SURVIVAL_ATLAS_FRAMES[iconKey];
  const scale = size / SURVIVAL_CELL_SIZE;

  return (
    <View style={[styles.clipBox, { width: size, height: size }]}>
      <Image
        source={SURVIVAL_ATLAS_SOURCE}
        cachePolicy="memory"
        contentFit="fill"
        style={{
          position: 'absolute',
          width: SURVIVAL_ATLAS_WIDTH * scale,
          height: SURVIVAL_ATLAS_HEIGHT * scale,
          left: -frame.x * scale,
          top: -frame.y * scale,
        }}
      />
    </View>
  );
});

const styles = StyleSheet.create({
  clipBox: {
    overflow: 'hidden',
  },
});
