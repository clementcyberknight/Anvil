import { Pressable, StyleSheet, Text, type ViewStyle } from 'react-native';

import { WOOD_THEME } from '@/components/town/wood-theme';

export type RanchActionTone = 'neutral' | 'primary' | 'danger';

export interface RanchActionButtonProps {
  readonly label: string;
  readonly hint: string;
  readonly accessibilityLabel: string;
  readonly tone: RanchActionTone;
  readonly disabled: boolean;
  readonly onPress: () => void;
}

export function RanchActionButton({
  label,
  hint,
  accessibilityLabel,
  tone,
  disabled,
  onPress,
}: RanchActionButtonProps) {
  let toneStyle: ViewStyle = styles.actionNeutral;

  if (tone === 'primary') {
    toneStyle = styles.actionPrimary;
  } else if (tone === 'danger') {
    toneStyle = styles.actionDanger;
  }

  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={`${accessibilityLabel}. ${hint}`}
      accessibilityState={{ disabled }}
      disabled={disabled}
      onPress={onPress}
      style={({ pressed }) => [
        styles.actionBtn,
        toneStyle,
        disabled && styles.actionBtnDisabled,
        pressed && !disabled && styles.pressed,
      ]}
    >
      <Text
        style={[
          styles.actionLabel,
          tone === 'danger' && styles.actionLabelDanger,
          disabled && styles.actionLabelDisabled,
        ]}
        numberOfLines={1}
      >
        {label}
      </Text>
      <Text
        style={[
          styles.actionHint,
          disabled && styles.actionHintDisabled,
        ]}
        numberOfLines={2}
      >
        {hint}
      </Text>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  actionBtn: {
    flex: 1,
    minHeight: 56,
    alignItems: 'center',
    justifyContent: 'center',
    gap: 2,
    paddingHorizontal: 6,
    paddingVertical: 6,
    borderRadius: 9,
    borderWidth: 1,
  },
  actionNeutral: {
    backgroundColor: WOOD_THEME.cardMutedBg,
    borderColor: WOOD_THEME.cardBorder,
  },
  actionPrimary: {
    backgroundColor: WOOD_THEME.ctaGoldBg,
    borderColor: WOOD_THEME.ctaGoldBorder,
  },
  actionDanger: {
    backgroundColor: WOOD_THEME.ctaDangerSoftBg,
    borderColor: WOOD_THEME.ctaDangerBg,
  },
  actionBtnDisabled: {
    backgroundColor: WOOD_THEME.tabInactiveBg,
    borderColor: WOOD_THEME.cardBorder,
  },
  actionLabel: {
    color: WOOD_THEME.inkPrimary,
    fontSize: 11.5,
    fontWeight: '900',
  },
  actionLabelDanger: {
    color: WOOD_THEME.ctaDangerText,
  },
  actionLabelDisabled: {
    color: WOOD_THEME.inkMuted,
  },
  actionHint: {
    color: WOOD_THEME.inkSecondary,
    fontSize: 9,
    fontWeight: '700',
    textAlign: 'center',
  },
  actionHintDisabled: {
    color: WOOD_THEME.inkMuted,
  },
  pressed: {
    opacity: 0.82,
    transform: [{ scale: 0.96 }],
  },
});
