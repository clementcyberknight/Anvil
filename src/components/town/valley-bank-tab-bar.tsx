import { Pressable, StyleSheet, Text, View } from 'react-native';

import { WOOD_THEME } from '@/components/town/wood-theme';

export type BankTab = 'YOU' | 'ORDER_BOOK' | 'TOWN' | 'CITIZENS' | 'HISTORY';

export interface BankTabOption {
  readonly id: BankTab;
  readonly label: string;
}

interface BankTabBarProps {
  readonly options: readonly BankTabOption[];
  readonly selectedTab: BankTab;
  readonly onSelect: (tab: BankTab) => void;
}

export function BankTabBar({
  options,
  selectedTab,
  onSelect,
}: BankTabBarProps) {
  return (
    <View accessibilityRole="tablist" style={styles.tabRow}>
      {options.map((option) => {
        const selected = selectedTab === option.id;

        return (
          <Pressable
            key={option.id}
            accessibilityRole="tab"
            accessibilityState={{ selected }}
            onPress={() => {
              onSelect(option.id);
            }}
            style={({ pressed }) => [
              styles.tabPill,
              selected && styles.tabPillActive,
              pressed && styles.tabPressed,
            ]}
          >
            <Text
              numberOfLines={1}
              style={[
                styles.tabPillText,
                selected && styles.tabPillTextActive,
              ]}
            >
              {option.label}
            </Text>
          </Pressable>
        );
      })}
    </View>
  );
}

const styles = StyleSheet.create({
  // Concentric: outerRadius 14 = innerRadius 10 + padding 4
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
    paddingHorizontal: 3,
    alignItems: 'center',
    justifyContent: 'center',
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
    fontVariant: ['tabular-nums'],
  },
  tabPillTextActive: {
    color: WOOD_THEME.inkPrimary,
    fontWeight: '900',
  },
  tabPressed: {
    transform: [{ scale: 0.96 }],
  },
});
