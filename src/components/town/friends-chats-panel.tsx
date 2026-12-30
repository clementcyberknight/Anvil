import { FlashList } from '@shopify/flash-list';
import { SymbolView } from 'expo-symbols';
import { useState } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';

import { VillagerSpritePortrait } from '@/components/town/atlas-sprite';
import { WOOD_THEME } from '@/components/town/wood-theme';
import {
  formatChatPreviewLine,
  formatCompactRelativeTime,
  type FriendOrChatAgentEntry,
} from '@/game/friends-chat-directory';

interface FriendsChatsPanelProps {
  readonly recentChats: readonly FriendOrChatAgentEntry[];
  readonly friends: readonly FriendOrChatAgentEntry[];
  readonly onSelectAgent: (entry: FriendOrChatAgentEntry) => void;
}

type InboxFilter = 'RECENT' | 'FRIENDS';

function AgentInboxRow({
  item,
  onPress,
}: {
  readonly item: FriendOrChatAgentEntry;
  readonly onPress: () => void;
}) {
  const timestampMs = item.lastMessageAtMs ?? item.friendSinceMs;

  const statusSuffix = !item.isAlive
    ? ' · Deceased'
    : item.relationshipStatus === 'MARRIED'
      ? ' · Spouse'
      : item.relationshipStatus === 'DATING'
        ? ' · Dating'
        : '';

  const previewText = item.isAlive
    ? formatChatPreviewLine(item.lastMessageSender, item.lastMessageText)
    : 'Passed away — chat unavailable';

  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={`Open chat with ${item.name}`}
      onPress={onPress}
      style={({ pressed }) => [
        styles.rowCard,
        !item.isAlive && styles.rowCardDeceased,
        pressed && styles.rowPressed,
      ]}
    >
      <View style={styles.avatarFrame}>
        <VillagerSpritePortrait roleRow={item.roleRow} size={44} />
      </View>

      <View style={styles.rowBody}>
        <View style={styles.rowTopLine}>
          <View style={styles.nameGroup}>
            <Text style={styles.nameText} numberOfLines={1} ellipsizeMode="tail">
              {item.name}
            </Text>
            {item.isFriend && (
              <View style={styles.friendBadge}>
                <SymbolView
                  name={{
                    ios: 'person.fill.checkmark',
                    android: 'person_check',
                    web: 'person_check',
                  }}
                  size={12}
                  tintColor={WOOD_THEME.ctaGreenBg}
                />
              </View>
            )}
          </View>

          {timestampMs !== null && (
            <Text style={styles.timeText} numberOfLines={1}>
              {formatCompactRelativeTime(timestampMs)}
            </Text>
          )}
        </View>

        <Text style={styles.roleText} numberOfLines={1} ellipsizeMode="tail">
          {item.roleLabel}
          {statusSuffix}
        </Text>

        <Text style={styles.previewText} numberOfLines={1} ellipsizeMode="tail">
          {previewText}
        </Text>
      </View>

      <View style={styles.chevronWrap}>
        <SymbolView
          name={{
            ios: 'chevron.right',
            android: 'chevron_right',
            web: 'chevron_right',
          }}
          size={14}
          tintColor={WOOD_THEME.inkMuted}
        />
      </View>
    </Pressable>
  );
}

export function FriendsChatsPanel({
  recentChats,
  friends,
  onSelectAgent,
}: FriendsChatsPanelProps) {
  const [filter, setFilter] = useState<InboxFilter>(() =>
    recentChats.length > 0 ? 'RECENT' : 'FRIENDS',
  );

  const items = filter === 'RECENT' ? recentChats : friends;

  return (
    <View style={styles.panelRoot}>
      <View style={styles.segmentBar}>
        <Pressable
          accessibilityRole="tab"
          accessibilityState={{ selected: filter === 'RECENT' }}
          onPress={() => {
            setFilter('RECENT');
          }}
          style={[
            styles.segmentPill,
            filter === 'RECENT' && styles.segmentPillActive,
          ]}
        >
          <Text
            style={[
              styles.segmentText,
              filter === 'RECENT' && styles.segmentTextActive,
            ]}
            numberOfLines={1}
          >
            Recent ({recentChats.length})
          </Text>
        </Pressable>

        <Pressable
          accessibilityRole="tab"
          accessibilityState={{ selected: filter === 'FRIENDS' }}
          onPress={() => {
            setFilter('FRIENDS');
          }}
          style={[
            styles.segmentPill,
            filter === 'FRIENDS' && styles.segmentPillActive,
          ]}
        >
          <Text
            style={[
              styles.segmentText,
              filter === 'FRIENDS' && styles.segmentTextActive,
            ]}
            numberOfLines={1}
          >
            Friends ({friends.length})
          </Text>
        </Pressable>
      </View>

      {items.length === 0 ? (
        <View style={styles.emptyBox}>
          <View style={styles.emptyIconCircle}>
            <SymbolView
              name={{
                ios: 'person.2.fill',
                android: 'group',
                web: 'group',
              }}
              size={22}
              tintColor={WOOD_THEME.inkSecondary}
            />
          </View>
          <Text style={styles.emptyTitle}>
            {filter === 'RECENT' ? 'No recent chats yet' : 'No friends yet'}
          </Text>
          <Text style={styles.emptyHint}>
            {filter === 'RECENT'
              ? 'Tap any villager in town and open Chat to start a conversation. Your recent chats will appear here.'
              : 'Tap any villager and press the Add Friend icon in the top-right corner of their card to add them.'}
          </Text>
        </View>
      ) : (
        <View style={styles.listWrap}>
          <FlashList
            data={items}
            keyExtractor={(item) => item.npcId}
            showsVerticalScrollIndicator={false}
            renderItem={({ item }) => (
              <AgentInboxRow
                item={item}
                onPress={() => {
                  onSelectAgent(item);
                }}
              />
            )}
          />
        </View>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  panelRoot: {
    flex: 1,
    minHeight: 340,
    backgroundColor: WOOD_THEME.cardBg,
    borderRadius: 16,
    borderWidth: 1,
    borderColor: WOOD_THEME.cardBorder,
    padding: 12,
    gap: 10,
  },
  segmentBar: {
    flexDirection: 'row',
    gap: 6,
    backgroundColor: WOOD_THEME.tabInactiveBg,
    borderRadius: 12,
    padding: 4,
  },
  segmentPill: {
    flex: 1,
    minHeight: 36,
    borderRadius: 9,
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: 8,
  },
  segmentPillActive: {
    backgroundColor: WOOD_THEME.tabActiveBg,
    borderWidth: 1.5,
    borderColor: WOOD_THEME.tabActiveBorder,
  },
  segmentText: {
    color: WOOD_THEME.inkSecondary,
    fontSize: 12,
    fontWeight: '700',
  },
  segmentTextActive: {
    color: WOOD_THEME.inkPrimary,
    fontWeight: '900',
  },
  listWrap: {
    flex: 1,
    minHeight: 250,
  },
  rowCard: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    backgroundColor: WOOD_THEME.sheetBg,
    borderRadius: 14,
    borderWidth: 1,
    borderColor: WOOD_THEME.cardBorder,
    paddingHorizontal: 10,
    paddingVertical: 9,
    marginBottom: 8,
  },
  rowCardDeceased: {
    opacity: 0.65,
  },
  rowPressed: {
    transform: [{ scale: 0.985 }],
  },
  avatarFrame: {
    width: 48,
    height: 48,
    borderRadius: 13,
    backgroundColor: WOOD_THEME.cardBg,
    borderWidth: 1.5,
    borderColor: WOOD_THEME.cardBorder,
    alignItems: 'center',
    justifyContent: 'center',
    overflow: 'hidden',
    flexShrink: 0,
  },
  rowBody: {
    flex: 1,
    minWidth: 0,
    gap: 2,
  },
  rowTopLine: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 8,
  },
  nameGroup: {
    flex: 1,
    minWidth: 0,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
  },
  nameText: {
    color: WOOD_THEME.inkHeading,
    fontSize: 14,
    fontWeight: '900',
    flexShrink: 1,
  },
  friendBadge: {
    width: 20,
    height: 20,
    borderRadius: 6,
    backgroundColor: '#E1F3E4',
    borderWidth: 1,
    borderColor: WOOD_THEME.ctaGreenBg,
    alignItems: 'center',
    justifyContent: 'center',
    flexShrink: 0,
  },
  timeText: {
    color: WOOD_THEME.inkMuted,
    fontSize: 11,
    fontWeight: '700',
    fontVariant: ['tabular-nums'],
    flexShrink: 0,
  },
  roleText: {
    color: WOOD_THEME.inkSecondary,
    fontSize: 11.5,
    fontWeight: '700',
  },
  previewText: {
    color: WOOD_THEME.inkPrimary,
    fontSize: 12,
    fontWeight: '500',
  },
  chevronWrap: {
    flexShrink: 0,
    paddingLeft: 2,
  },
  emptyBox: {
    flex: 1,
    minHeight: 220,
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: 18,
    gap: 8,
  },
  emptyIconCircle: {
    width: 48,
    height: 48,
    borderRadius: 24,
    backgroundColor: WOOD_THEME.sheetBg,
    borderWidth: 1.5,
    borderColor: WOOD_THEME.cardBorder,
    alignItems: 'center',
    justifyContent: 'center',
  },
  emptyTitle: {
    color: WOOD_THEME.inkHeading,
    fontSize: 14.5,
    fontWeight: '800',
    textAlign: 'center',
  },
  emptyHint: {
    color: WOOD_THEME.inkSecondary,
    fontSize: 12,
    lineHeight: 17,
    textAlign: 'center',
  },
});
