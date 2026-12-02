import { ActivityIndicator, Pressable, StyleSheet, Text, View } from 'react-native';

import { WOOD_THEME } from '@/components/town/wood-theme';

interface ServerConnectionGateProps {
  readonly reconnectExhausted: boolean;
  readonly diagnosticMessage?: string | null;
  readonly onReconnect: () => void;
}

/**
 * Online-only blocking overlay shown whenever the live WebSocket stream
 * to the Anvil server is offline or reconnecting.
 */
export function ServerConnectionGate({
  reconnectExhausted,
  diagnosticMessage,
  onReconnect,
}: ServerConnectionGateProps) {
  return (
    <View style={styles.backdrop} pointerEvents="auto">
      <View style={styles.card}>
        <View style={styles.badge}>
          <Text style={styles.badgeText}>ONLINE SERVER REQUIRED</Text>
        </View>

        <Text style={styles.title}>
          {reconnectExhausted
            ? 'Disconnected from Anvil Server'
            : 'Connecting to Anvil Server…'}
        </Text>

        <Text style={styles.subtitle}>
          Anvil runs a live multiplayer economy and AI Mayor in the cloud. Connect
          to the server to enter your valley.
        </Text>

        {!reconnectExhausted && (
          <View style={styles.spinnerRow}>
            <ActivityIndicator size="small" color="#40A7FC" />
            <Text style={styles.spinnerText}>Syncing live town state…</Text>
          </View>
        )}

        {diagnosticMessage !== null &&
          diagnosticMessage !== undefined &&
          diagnosticMessage.length > 0 && (
            <View style={styles.diagBox}>
              <Text style={styles.diagText} numberOfLines={3}>
                {diagnosticMessage}
              </Text>
            </View>
          )}

        <Pressable
          accessibilityRole="button"
          accessibilityLabel="Reconnect to Anvil Server"
          onPress={onReconnect}
          style={({ pressed }) => [
            styles.retryBtn,
            pressed && styles.retryBtnPressed,
          ]}
        >
          <Text style={styles.retryBtnText}>
            {reconnectExhausted ? 'Reconnect to Server' : 'Retry Now'}
          </Text>
        </Pressable>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  backdrop: {
    position: 'absolute',
    top: 0,
    right: 0,
    bottom: 0,
    left: 0,
    backgroundColor: 'rgba(10, 18, 30, 0.86)',
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: 24,
    zIndex: 100,
  },
  card: {
    width: '100%',
    maxWidth: 360,
    backgroundColor: WOOD_THEME.sheetBg,
    borderWidth: 2.5,
    borderColor: WOOD_THEME.sheetBorder,
    borderRadius: 22,
    paddingHorizontal: 20,
    paddingVertical: 22,
    alignItems: 'center',
    gap: 12,
    shadowColor: '#000000',
    shadowOpacity: 0.35,
    shadowRadius: 16,
    shadowOffset: { width: 0, height: 8 },
    elevation: 12,
  },
  badge: {
    backgroundColor: '#1E3A5F',
    borderRadius: 999,
    paddingHorizontal: 12,
    paddingVertical: 5,
  },
  badgeText: {
    color: '#C0CEF5',
    fontSize: 10.5,
    fontWeight: '900',
    letterSpacing: 0.8,
  },
  title: {
    color: WOOD_THEME.inkHeading,
    fontSize: 18,
    fontWeight: '900',
    textAlign: 'center',
  },
  subtitle: {
    color: WOOD_THEME.inkSecondary,
    fontSize: 13,
    lineHeight: 19,
    textAlign: 'center',
  },
  spinnerRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    paddingVertical: 4,
  },
  spinnerText: {
    color: WOOD_THEME.inkPrimary,
    fontSize: 12.5,
    fontWeight: '700',
  },
  diagBox: {
    width: '100%',
    backgroundColor: WOOD_THEME.cardBg,
    borderWidth: 1,
    borderColor: WOOD_THEME.cardBorder,
    borderRadius: 12,
    paddingHorizontal: 12,
    paddingVertical: 8,
  },
  diagText: {
    color: WOOD_THEME.inkMuted,
    fontSize: 11.5,
    textAlign: 'center',
  },
  retryBtn: {
    width: '100%',
    backgroundColor: '#40A7FC',
    borderRadius: 14,
    paddingVertical: 13,
    alignItems: 'center',
    marginTop: 4,
  },
  retryBtnPressed: {
    opacity: 0.88,
  },
  retryBtnText: {
    color: '#FFFFFF',
    fontSize: 14.5,
    fontWeight: '900',
  },
});
