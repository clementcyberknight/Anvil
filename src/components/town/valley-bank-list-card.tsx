import type { ReactNode } from 'react';
import { StyleSheet, Text, View } from 'react-native';

import { VALLEY_BANK_STYLES } from '@/components/town/valley-bank-styles';
import { WOOD_THEME } from '@/components/town/wood-theme';

interface ValleyBankListCardProps {
  readonly title: string;
  readonly caption?: string;
  readonly headerAccessory?: ReactNode;
  readonly children: ReactNode;
}

export function ValleyBankListCard({
  title,
  caption,
  headerAccessory,
  children,
}: ValleyBankListCardProps) {
  return (
    <View style={[VALLEY_BANK_STYLES.card, styles.listCard]}>
      <View style={VALLEY_BANK_STYLES.cardHeaderRow}>
        <Text accessibilityRole="header" style={VALLEY_BANK_STYLES.cardTitle}>
          {title}
        </Text>
        {headerAccessory}
      </View>
      {caption !== undefined && (
        <Text style={VALLEY_BANK_STYLES.caption}>{caption}</Text>
      )}
      <View style={styles.content}>{children}</View>
    </View>
  );
}

interface ValleyBankListEmptyStateProps {
  readonly message: string;
}

export function ValleyBankListEmptyState({
  message,
}: ValleyBankListEmptyStateProps) {
  return (
    <View style={styles.emptyState}>
      <Text style={styles.emptyText}>{message}</Text>
    </View>
  );
}

const styles = StyleSheet.create({
  listCard: {
    flex: 1,
    minHeight: 0,
  },
  content: {
    flex: 1,
  },
  emptyState: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: 16,
  },
  emptyText: {
    color: WOOD_THEME.inkMuted,
    fontSize: 12.5,
    fontWeight: '600',
    textAlign: 'center',
    lineHeight: 18,
  },
});
