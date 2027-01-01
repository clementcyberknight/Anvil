import { Pressable, StyleSheet, Text, View } from 'react-native';

import { AtlasIconSprite } from '@/components/town/atlas-sprite';
import { WOOD_THEME } from '@/components/town/wood-theme';
import {
  getRanchPenProgress,
  type LivestockRanchState,
  RANCH_ANIMAL_DEFINITIONS,
  RANCH_ANIMAL_KINDS,
  RANCH_MAX_ANIMALS_PER_PEN,
  type RanchAnimalKind,
} from '@/game/livestock-ranch';

export interface RanchPenTabsProps {
  readonly ranchState: LivestockRanchState;
  readonly selectedKind: RanchAnimalKind;
  readonly nowMs: number;
  readonly onSelect: (kind: RanchAnimalKind) => void;
}

export function RanchPenTabs({
  ranchState,
  selectedKind,
  nowMs,
  onSelect,
}: RanchPenTabsProps) {
  return (
    <View style={styles.penTabs}>
      {RANCH_ANIMAL_KINDS.map((kind) => {
        const definition = RANCH_ANIMAL_DEFINITIONS[kind];
        const progress = getRanchPenProgress(ranchState.pens[kind], nowMs);

        const count =
          progress.effectiveAdultCount + progress.effectiveBabyCount;

        const active = kind === selectedKind;

        return (
          <Pressable
            key={kind}
            accessibilityRole="button"
            accessibilityLabel={`${definition.name} pen, ${count} of ${RANCH_MAX_ANIMALS_PER_PEN} animals`}
            accessibilityState={{ selected: active }}
            onPress={() => {
              onSelect(kind);
            }}
            style={({ pressed }) => [
              styles.penTab,
              active && styles.penTabActive,
              pressed && !active && styles.penTabPressed,
            ]}
          >
            <AtlasIconSprite iconKey={definition.iconKey} size={20} />
            <Text
              style={[styles.penTabName, active && styles.penTabNameActive]}
              numberOfLines={1}
            >
              {definition.name}
            </Text>
            <Text
              style={[styles.penTabCount, active && styles.penTabCountActive]}
            >
              {count}/{RANCH_MAX_ANIMALS_PER_PEN}
            </Text>
          </Pressable>
        );
      })}
    </View>
  );
}

const styles = StyleSheet.create({
  penTabs: {
    flexDirection: 'row',
    alignItems: 'stretch',
    gap: 6,
  },
  penTab: {
    flex: 1,
    minHeight: 62,
    alignItems: 'center',
    justifyContent: 'center',
    gap: 2,
    paddingHorizontal: 4,
    paddingVertical: 6,
    borderRadius: 10,
    backgroundColor: WOOD_THEME.tabInactiveBg,
    borderWidth: 1,
    borderColor: WOOD_THEME.tabInactiveBg,
  },
  penTabActive: {
    backgroundColor: WOOD_THEME.tabActiveBg,
    borderColor: WOOD_THEME.tabActiveBorder,
  },
  penTabPressed: {
    opacity: 0.76,
  },
  penTabName: {
    color: WOOD_THEME.inkSecondary,
    fontSize: 10.5,
    fontWeight: '800',
  },
  penTabNameActive: {
    color: WOOD_THEME.inkPrimary,
  },
  penTabCount: {
    color: WOOD_THEME.inkMuted,
    fontSize: 10,
    fontWeight: '800',
    fontVariant: ['tabular-nums'],
  },
  penTabCountActive: {
    color: WOOD_THEME.inkHeading,
  },
});
