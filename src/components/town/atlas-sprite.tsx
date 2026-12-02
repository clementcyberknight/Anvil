import { Image } from 'expo-image';
import { memo } from 'react';
import { StyleSheet, View } from 'react-native';

import {
  type GameIconKey,
  ICON_ATLAS_FRAMES,
  ICON_ATLAS_HEIGHT,
  ICON_ATLAS_WIDTH,
  ICON_CELL_SIZE,
} from '@/game/icon-atlas';
import {
  VILLAGER_ATLAS_HEIGHT,
  VILLAGER_ATLAS_WIDTH,
  VILLAGER_CELL_SIZE,
} from '@/game/villager-atlas';

const ICONS_ATLAS_SOURCE = require('@/assets/resource-asset/compiled/icons-atlas.webp');
const VILLAGERS_ATLAS_SOURCE = require('@/assets/villager-asset/compiled/villagers-atlas.webp');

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
}: {
  readonly roleRow: number;
  readonly size: number;
}) {
  const scale = size / VILLAGER_CELL_SIZE;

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
          left: 0,
          top: -roleRow * VILLAGER_CELL_SIZE * scale,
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
