/**
 * Pure domain helper for building the player's Friends & Recent Chats directory.
 *
 * Joins:
 *  - Server-authoritative player friendships (`TownSocialSnapshotPayload.friendships`)
 *  - Server-authoritative romantic relationships (`TownSocialSnapshotPayload.relationships`)
 *  - Local SQLite persisted villager chat threads (`RecentChatThreadRow[]`)
 *  - Active town villagers (`TownVillagerProfile[]`) for sprite portraits (`roleRow`),
 *    occupations, and live alive/deceased status.
 */

import type { RecentChatThreadRow } from '@/game/town-history-db';
import {
  resolveVillagerPortraitRoleRow,
  type TownVillagerProfile,
} from '@/game/town-villagers';
import {
  VILLAGER_ROLE_LABEL,
  type VillagerRoleKey,
} from '@/game/villager-atlas';
import type { TownSocialSnapshotPayload } from '@/lib/anvil-live-sync';

export interface FriendOrChatAgentEntry {
  readonly npcId: string;
  readonly villagerIndex: number | null;
  readonly name: string;
  readonly roleKey: VillagerRoleKey | null;
  readonly roleLabel: string;
  readonly roleRow: number;
  readonly isAlive: boolean;
  readonly isFriend: boolean;
  readonly relationshipStatus: 'MARRIED' | 'DATING' | null;
  readonly friendSinceMs: number | null;
  readonly lastMessageText: string | null;
  readonly lastMessageSender: 'player' | 'npc' | 'system' | 'action' | null;
  readonly lastMessageAtMs: number | null;
  readonly messageCount: number;
}

export interface FriendsAndRecentChatsDirectory {
  readonly recentChats: readonly FriendOrChatAgentEntry[];
  readonly friends: readonly FriendOrChatAgentEntry[];
}

export interface BuildFriendsAndRecentChatsInput {
  readonly activeTownId: string;
  readonly villagers: readonly TownVillagerProfile[];
  readonly socialSnapshot: TownSocialSnapshotPayload | null;
  readonly recentThreads: readonly RecentChatThreadRow[];
  readonly backendNpcIdByIndex?: ReadonlyMap<number, string>;
}

function parseTrailingNpcNumber(npcId: string): number | null {
  const match = /_npc_(\d+)$/i.exec(npcId.trim());

  if (match === null) {
    return null;
  }

  const parsed = Number.parseInt(match[1], 10);

  return Number.isFinite(parsed) && parsed >= 1 ? parsed : null;
}

/**
 * Resolves a villager array index from a backend NPC id, local villager id, or name.
 */
export function resolveVillagerIndexForAgent(
  npcId: string,
  villagers: readonly TownVillagerProfile[],
  activeTownId: string,
  fallbackName?: string,
  backendNpcIdByIndex?: ReadonlyMap<number, string>,
): number | null {
  const normalizedId = npcId.trim().toLowerCase();

  if (backendNpcIdByIndex !== undefined) {
    for (const [idx, mappedId] of backendNpcIdByIndex.entries()) {
      if (
        mappedId.trim().toLowerCase() === normalizedId &&
        idx >= 0 &&
        idx < villagers.length
      ) {
        return idx;
      }
    }
  }

  for (let i = 0; i < villagers.length; i += 1) {
    const v = villagers[i];

    if (
      v.id.toLowerCase() === normalizedId ||
      `${activeTownId}_npc_${i + 1}`.toLowerCase() === normalizedId
    ) {
      return i;
    }
  }

  const trailingNum = parseTrailingNpcNumber(npcId);

  if (trailingNum !== null) {
    const idx = trailingNum - 1;

    if (idx >= 0 && idx < villagers.length) {
      return idx;
    }
  }

  if (fallbackName !== undefined && fallbackName.trim().length > 0) {
    const lowerName = fallbackName.trim().toLowerCase();

    for (let i = 0; i < villagers.length; i += 1) {
      if (villagers[i].name.trim().toLowerCase() === lowerName) {
        return i;
      }
    }
  }

  return null;
}

export function formatCompactRelativeTime(
  timestampMs: number,
  nowMs: number = Date.now(),
): string {
  const diffSec = Math.max(0, Math.floor((nowMs - timestampMs) / 1000));

  if (diffSec < 45) {
    return 'Now';
  }

  const mins = Math.floor(diffSec / 60);

  if (mins < 60) {
    return `${mins}m`;
  }

  const hrs = Math.floor(mins / 60);

  if (hrs < 24) {
    return `${hrs}h`;
  }

  const days = Math.floor(hrs / 24);

  if (days < 7) {
    return `${days}d`;
  }

  return `${Math.floor(days / 7)}w`;
}

export function formatChatPreviewLine(
  sender: 'player' | 'npc' | 'system' | 'action' | null,
  text: string | null,
): string {
  if (text === null || text.trim().length === 0) {
    return 'Tap to start a conversation';
  }

  const cleaned = text.replace(/\s+/g, ' ').trim();

  if (sender === 'player') {
    return `You: ${cleaned}`;
  }

  return cleaned;
}

export function buildFriendsAndRecentChatsDirectory(
  input: BuildFriendsAndRecentChatsInput,
): FriendsAndRecentChatsDirectory {
  const {
    activeTownId,
    villagers,
    socialSnapshot,
    recentThreads,
    backendNpcIdByIndex,
  } = input;

  const friendByCanonicalKey = new Map<
    string,
    {
      readonly npcId: string;
      readonly name: string;
      readonly createdAtMs: number;
      readonly villagerIndex: number | null;
    }
  >();

  const friendships = socialSnapshot?.friendships ?? [];

  for (let i = 0; i < friendships.length; i += 1) {
    const f = friendships[i];

    const isPlayerA = f.entityAId === 'PLAYER';
    const isPlayerB = f.entityBId === 'PLAYER';

    if (!isPlayerA && !isPlayerB) {
      continue;
    }

    const otherId = isPlayerA ? f.entityBId : f.entityAId;
    const otherName = isPlayerA ? f.entityBName : f.entityAName;

    const villagerIndex = resolveVillagerIndexForAgent(
      otherId,
      villagers,
      activeTownId,
      otherName,
      backendNpcIdByIndex,
    );

    const canonicalKey =
      villagerIndex !== null
        ? `vidx_${villagerIndex}`
        : `id_${otherId.trim().toLowerCase()}`;

    const existing = friendByCanonicalKey.get(canonicalKey);

    if (existing === undefined || f.createdAtMs > existing.createdAtMs) {
      friendByCanonicalKey.set(canonicalKey, {
        npcId: otherId,
        name: otherName,
        createdAtMs: f.createdAtMs,
        villagerIndex,
      });
    }
  }

  const relationshipByCanonicalKey = new Map<string, 'MARRIED' | 'DATING'>();
  const relationships = socialSnapshot?.relationships ?? [];

  for (let i = 0; i < relationships.length; i += 1) {
    const r = relationships[i];
    const isPlayerA = r.partnerAId === 'PLAYER';
    const isPlayerB = r.partnerBId === 'PLAYER';

    if (!isPlayerA && !isPlayerB) {
      continue;
    }

    const otherId = isPlayerA ? r.partnerBId : r.partnerAId;
    const otherName = isPlayerA ? r.partnerBName : r.partnerAName;

    const villagerIndex = resolveVillagerIndexForAgent(
      otherId,
      villagers,
      activeTownId,
      otherName,
      backendNpcIdByIndex,
    );

    const canonicalKey =
      villagerIndex !== null
        ? `vidx_${villagerIndex}`
        : `id_${otherId.trim().toLowerCase()}`;

    const status = r.status === 'MARRIED' ? 'MARRIED' : 'DATING';
    const existing = relationshipByCanonicalKey.get(canonicalKey);

    if (existing !== 'MARRIED') {
      relationshipByCanonicalKey.set(canonicalKey, status);
    }
  }

  const threadByCanonicalKey = new Map<
    string,
    {
      readonly thread: RecentChatThreadRow;
      readonly villagerIndex: number | null;
    }
  >();

  for (let i = 0; i < recentThreads.length; i += 1) {
    const t = recentThreads[i];

    const villagerIndex = resolveVillagerIndexForAgent(
      t.npcId,
      villagers,
      activeTownId,
      undefined,
      backendNpcIdByIndex,
    );

    const canonicalKey =
      villagerIndex !== null
        ? `vidx_${villagerIndex}`
        : `id_${t.npcId.trim().toLowerCase()}`;

    const existing = threadByCanonicalKey.get(canonicalKey);

    if (
      existing === undefined ||
      t.lastCreatedAtMs > existing.thread.lastCreatedAtMs
    ) {
      threadByCanonicalKey.set(canonicalKey, {
        thread: t,
        villagerIndex,
      });
    }
  }

  const buildEntry = (canonicalKey: string): FriendOrChatAgentEntry => {
    const friendInfo = friendByCanonicalKey.get(canonicalKey);
    const threadInfo = threadByCanonicalKey.get(canonicalKey);

    const villagerIndex =
      friendInfo?.villagerIndex ?? threadInfo?.villagerIndex ?? null;

    const villager =
      villagerIndex !== null ? villagers[villagerIndex] : undefined;

    const npcId =
      threadInfo?.thread.npcId ??
      friendInfo?.npcId ??
      (villagerIndex !== null
        ? `${activeTownId}_npc_${villagerIndex + 1}`
        : canonicalKey);

    const name = villager?.name ?? friendInfo?.name ?? npcId;
    const roleKey = villager?.role ?? null;

    const roleLabel =
      roleKey !== null ? VILLAGER_ROLE_LABEL[roleKey] : 'Town Citizen';

    const roleRow =
      villager?.roleRow ??
      resolveVillagerPortraitRoleRow(roleKey ?? 'citizen', villagers, name, npcId);

    return {
      npcId,
      villagerIndex,
      name,
      roleKey,
      roleLabel,
      roleRow,
      isAlive: villager?.isAlive !== false,
      isFriend: friendInfo !== undefined,
      relationshipStatus: relationshipByCanonicalKey.get(canonicalKey) ?? null,
      friendSinceMs: friendInfo?.createdAtMs ?? null,
      lastMessageText: threadInfo?.thread.lastText ?? null,
      lastMessageSender: threadInfo?.thread.lastSender ?? null,
      lastMessageAtMs: threadInfo?.thread.lastCreatedAtMs ?? null,
      messageCount: threadInfo?.thread.messageCount ?? 0,
    };
  };

  const recentChats: FriendOrChatAgentEntry[] = [];

  for (const key of threadByCanonicalKey.keys()) {
    recentChats.push(buildEntry(key));
  }

  recentChats.sort(
    (a, b) =>
      (b.lastMessageAtMs ?? 0) - (a.lastMessageAtMs ?? 0) ||
      a.name.localeCompare(b.name),
  );

  const friends: FriendOrChatAgentEntry[] = [];

  for (const key of friendByCanonicalKey.keys()) {
    friends.push(buildEntry(key));
  }

  friends.sort((a, b) => {
    const aActivity = Math.max(a.lastMessageAtMs ?? 0, a.friendSinceMs ?? 0);
    const bActivity = Math.max(b.lastMessageAtMs ?? 0, b.friendSinceMs ?? 0);

    return bActivity - aActivity || a.name.localeCompare(b.name);
  });

  return {
    recentChats,
    friends,
  };
}
