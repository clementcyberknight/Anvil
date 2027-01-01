import { StyleSheet } from 'react-native';

import { WOOD_THEME } from '@/components/town/wood-theme';

/**
 * Shared visual primitives for the Valley Bank modal.
 * Product-specific layout stays in the component that owns it.
 */
export const VALLEY_BANK_STYLES = StyleSheet.create({
  card: {
    backgroundColor: WOOD_THEME.cardBg,
    borderRadius: 16,
    borderWidth: 1.5,
    borderColor: WOOD_THEME.cardBorder,
    padding: 13,
    gap: 9,
  },
  cardHeaderRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 8,
  },
  cardTitle: {
    color: WOOD_THEME.inkHeading,
    fontSize: 15,
    fontWeight: '900',
  },
  cardBalance: {
    flexShrink: 1,
    color: WOOD_THEME.inkPrimary,
    fontSize: 12.5,
    fontWeight: '800',
    textAlign: 'right',
    fontVariant: ['tabular-nums'],
  },
  cardMeta: {
    color: WOOD_THEME.inkSecondary,
    fontSize: 12,
    lineHeight: 17,
    fontVariant: ['tabular-nums'],
  },
  caption: {
    color: WOOD_THEME.inkSecondary,
    fontSize: 12,
    lineHeight: 17,
  },
  buttonRow: {
    flexDirection: 'row',
    gap: 7,
  },
  badge: {
    backgroundColor: WOOD_THEME.badgeGoldBg,
    borderWidth: 1,
    borderColor: WOOD_THEME.badgeGoldBorder,
    borderRadius: 999,
    paddingHorizontal: 11,
    paddingVertical: 5,
  },
  badgeText: {
    color: WOOD_THEME.badgeGoldText,
    fontSize: 11.5,
    fontWeight: '800',
    fontVariant: ['tabular-nums'],
  },
  disabled: {
    opacity: 0.45,
  },
  pressed: {
    opacity: 0.85,
  },
  scrollBody: {
    gap: 11,
    paddingBottom: 6,
  },
});
