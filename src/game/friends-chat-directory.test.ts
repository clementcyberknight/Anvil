import { describe, expect, test } from 'bun:test';

import {
  buildFriendsAndRecentChatsDirectory,
  formatChatPreviewLine,
  formatCompactRelativeTime,
  resolveVillagerIndexForAgent,
} from '@/game/friends-chat-directory';
import type { RecentChatThreadRow } from '@/game/town-history-db';
import type { TownVillagerProfile } from '@/game/town-villagers';
import { VILLAGER_ROLE_ROW } from '@/game/villager-atlas';
import type { TownSocialSnapshotPayload } from '@/lib/anvil-live-sync';

function makeVillager(
  idx: number,
  name: string,
  role: TownVillagerProfile['role'],
  isAlive = true,
): TownVillagerProfile {
  return {
    id: `villager_${idx}`,
    name,
    role,
    roleRow: VILLAGER_ROLE_ROW[role],
    isHero: false,
    hp: isAlive ? 100 : 0,
    hunger: isAlive ? 85 : 0,
    isAlive,
    archetype: 'Community Artisan',
    ambitionDrive: 'NONE',
    ambitionLevel: 50,
    campaignSupportPct: 10,
    housingStatus: 'Homeowner',
    homeLabel: 'Cottage',
    workplaceLabel: 'Town Square',
    coins: 120,
    rentSummary: 'Owner',
    activity: 'Working',
    thought: 'Hello!',
    inventory: [],
    preferredNodes: ['civic_plaza'],
    speedPxPerSec: 42,
    startNode: 'civic_plaza',
    laneOffsetX: 0,
    laneOffsetY: 0,
    phaseSeed: idx,
  };
}

describe('Friends & Recent Chats Directory', () => {
  const villagers: readonly TownVillagerProfile[] = [
    makeVillager(0, 'Rosalie', 'baker'),
    makeVillager(1, 'Devan', 'banker'),
    makeVillager(2, 'Helli', 'criminal'),
    makeVillager(3, 'Bram', 'lumberjack', false),
  ];

  test('1. Joins friendships, relationships, and recent SQLite chat threads with exact portraits and sorting', () => {
    const socialSnapshot: TownSocialSnapshotPayload = {
      friendships: [
        {
          id: 'fr_1',
          townId: 'town_1',
          entityAId: 'PLAYER',
          entityAName: 'Clement',
          entityBId: 'town_1_npc_1',
          entityBName: 'Rosalie',
          createdAtMs: 1_000,
        },
        {
          id: 'fr_2',
          townId: 'town_1',
          entityAId: 'town_1_npc_3',
          entityAName: 'Helli',
          entityBId: 'PLAYER',
          entityBName: 'Clement',
          createdAtMs: 5_000,
        },
        // Non-player NPC-to-NPC friendship must be ignored
        {
          id: 'fr_npc_only',
          townId: 'town_1',
          entityAId: 'town_1_npc_1',
          entityAName: 'Rosalie',
          entityBId: 'town_1_npc_2',
          entityBName: 'Devan',
          createdAtMs: 9_000,
        },
      ],
      relationships: [
        {
          id: 'rel_1',
          townId: 'town_1',
          partnerAId: 'PLAYER',
          partnerAName: 'Clement',
          partnerBId: 'town_1_npc_1',
          partnerBName: 'Rosalie',
          status: 'MARRIED',
          homeBuildingId: 'bld_cottage_1',
          jointCreditScore: 760,
          weddingAtMs: 2_000,
          createdAtMs: 2_000,
        },
      ],
      offspring: [],
      constructions: [],
      recentAgentMessages: [],
    };

    const recentThreads: readonly RecentChatThreadRow[] = [
      {
        npcId: 'town_1_npc_2',
        lastSender: 'npc',
        lastText: 'Deal! Here is your Hot Fish Stew.',
        lastActionTag: 'TRADE',
        lastCreatedAtMs: 8_000,
        messageCount: 6,
      },
      {
        npcId: 'town_1_npc_1',
        lastSender: 'player',
        lastText: 'Please send me 10 fc',
        lastActionTag: null,
        lastCreatedAtMs: 12_000,
        messageCount: 14,
      },
    ];

    const directory = buildFriendsAndRecentChatsDirectory({
      activeTownId: 'town_1',
      villagers,
      socialSnapshot,
      recentThreads,
    });

    // Recent chats sorted newest-first: Rosalie (12_000) then Devan (8_000)
    expect(directory.recentChats.length).toBe(2);
    expect(directory.recentChats[0].name).toBe('Rosalie');
    expect(directory.recentChats[0].villagerIndex).toBe(0);
    expect(directory.recentChats[0].roleRow).toBe(VILLAGER_ROLE_ROW.baker);
    expect(directory.recentChats[0].isFriend).toBe(true);
    expect(directory.recentChats[0].relationshipStatus).toBe('MARRIED');
    expect(directory.recentChats[0].messageCount).toBe(14);

    expect(directory.recentChats[1].name).toBe('Devan');
    expect(directory.recentChats[1].villagerIndex).toBe(1);
    expect(directory.recentChats[1].roleRow).toBe(VILLAGER_ROLE_ROW.banker);
    expect(directory.recentChats[1].isFriend).toBe(false);

    // Friends list includes only player friendships (2, excluding NPC-only friendship)
    // Sorted by latest activity: Rosalie (chat at 12_000) then Helli (friended at 5_000)
    expect(directory.friends.length).toBe(2);
    expect(directory.friends[0].name).toBe('Rosalie');
    expect(directory.friends[0].lastMessageText).toBe('Please send me 10 fc');
    expect(directory.friends[1].name).toBe('Helli');
    expect(directory.friends[1].villagerIndex).toBe(2);
    expect(directory.friends[1].roleRow).toBe(VILLAGER_ROLE_ROW.criminal);
    expect(directory.friends[1].lastMessageText).toBeNull();
  });

  test('2. Resolves villager index via backendNpcIdByIndex, town_npc pattern, local id, or fallback name', () => {
    const map = new Map<number, string>([[2, 'custom_backend_helli_id']]);

    expect(
      resolveVillagerIndexForAgent(
        'custom_backend_helli_id',
        villagers,
        'town_1',
        undefined,
        map,
      ),
    ).toBe(2);

    expect(
      resolveVillagerIndexForAgent('town_1_npc_2', villagers, 'town_1'),
    ).toBe(1);

    expect(
      resolveVillagerIndexForAgent('villager_0', villagers, 'town_1'),
    ).toBe(0);

    expect(
      resolveVillagerIndexForAgent('unknown_id', villagers, 'town_1', 'Bram'),
    ).toBe(3);

    expect(
      resolveVillagerIndexForAgent('missing_id', villagers, 'town_1', 'Ghost'),
    ).toBeNull();
  });

  test('3. Formats compact relative times and chat preview lines cleanly', () => {
    const now = 1_700_000_000_000;

    expect(formatCompactRelativeTime(now - 10_000, now)).toBe('Now');
    expect(formatCompactRelativeTime(now - 5 * 60_000, now)).toBe('5m');
    expect(formatCompactRelativeTime(now - 3 * 3_600_000, now)).toBe('3h');
    expect(formatCompactRelativeTime(now - 2 * 86_400_000, now)).toBe('2d');
    expect(formatCompactRelativeTime(now - 14 * 86_400_000, now)).toBe('2w');

    expect(formatChatPreviewLine('player', '  Hey   there!  ')).toBe(
      'You: Hey there!',
    );
    expect(formatChatPreviewLine('npc', 'Fresh bread ready!')).toBe(
      'Fresh bread ready!',
    );
    expect(formatChatPreviewLine(null, null)).toBe(
      'Tap to start a conversation',
    );
  });
});
