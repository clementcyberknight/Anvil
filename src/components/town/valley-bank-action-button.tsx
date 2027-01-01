import { Pressable, StyleSheet, Text } from 'react-native';

import { VALLEY_BANK_STYLES } from '@/components/town/valley-bank-styles';
import { WOOD_THEME } from '@/components/town/wood-theme';

type BankActionTone = 'primary' | 'secondary' | 'gold' | 'green';

interface BankActionButtonProps {
  readonly label: string;
  readonly onPress: () => void;
  readonly disabled?: boolean;
  readonly tone?: BankActionTone;
  readonly accessibilityLabel?: string;
}

const styles = StyleSheet.create({
  primaryButton: {
    flex: 1,
    minHeight: 44,
    backgroundColor: WOOD_THEME.ctaWoodBg,
    borderRadius: 11,
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: 8,
    paddingVertical: 6,
  },
  secondaryButton: {
    flex: 1,
    minHeight: 44,
    backgroundColor: WOOD_THEME.ctaWoodSoftBg,
    borderWidth: 1,
    borderColor: WOOD_THEME.cardBorder,
    borderRadius: 11,
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: 8,
    paddingVertical: 6,
  },
  goldButton: {
    flex: 1,
    minHeight: 44,
    backgroundColor: WOOD_THEME.ctaGoldBg,
    borderRadius: 11,
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: 8,
    paddingVertical: 6,
  },
  greenButton: {
    flex: 1,
    minHeight: 44,
    backgroundColor: WOOD_THEME.ctaGreenBg,
    borderRadius: 11,
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: 8,
    paddingVertical: 6,
  },
  primaryText: {
    color: WOOD_THEME.inkOnDark,
    fontSize: 12,
    fontWeight: '800',
    textAlign: 'center',
  },
  secondaryText: {
    color: WOOD_THEME.inkPrimary,
    fontSize: 12,
    fontWeight: '800',
    textAlign: 'center',
  },
  goldText: {
    color: WOOD_THEME.inkPrimary,
    fontSize: 12,
    fontWeight: '800',
    textAlign: 'center',
  },
});

const BUTTON_STYLES = {
  primary: styles.primaryButton,
  secondary: styles.secondaryButton,
  gold: styles.goldButton,
  green: styles.greenButton,
} as const;

const TEXT_STYLES = {
  primary: styles.primaryText,
  secondary: styles.secondaryText,
  gold: styles.goldText,
  green: styles.primaryText,
} as const;

export function BankActionButton({
  label,
  onPress,
  disabled = false,
  tone = 'primary',
  accessibilityLabel,
}: BankActionButtonProps) {
  return (
    <Pressable
      accessibilityLabel={accessibilityLabel ?? label}
      accessibilityRole="button"
      accessibilityState={{ disabled }}
      disabled={disabled}
      onPress={onPress}
      style={({ pressed }) => [
        BUTTON_STYLES[tone],
        disabled && VALLEY_BANK_STYLES.disabled,
        pressed && !disabled && VALLEY_BANK_STYLES.pressed,
      ]}
    >
      <Text numberOfLines={2} style={TEXT_STYLES[tone]}>
        {label}
      </Text>
    </Pressable>
  );
}
