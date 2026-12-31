import { describe, expect, test } from 'bun:test';

import type { IncomingNpcApproachPayload } from '@/lib/anvil-live-sync';
import {
  attachInitialNpcOfferToMessages,
  buildNpcBarterCard,
  formatIncomingBarterSummary,
  resolveIncomingApproachOffer,
  sanitizeIncomingBarterOffer,
} from '@/lib/sync/npc-approach-offer';

describe('Incoming NPC Barter Card Wiring & Wire Sanitization', () => {
  test('1. sanitizeIncomingBarterOffer validates two-sided swaps, clamps floats/negatives, and rejects one-sided or malformed wire payloads', () => {
    const valid = sanitizeIncomingBarterOffer(
      {
        kind: 'BARTER_PROPOSAL',
        npcGivesItem: '  Hot Fish Stew  ',
        npcGivesQty: 1.9,
        npcGivesCoinsFc: 0,
        playerGivesItem: null,
        playerGivesQty: 0,
        playerGivesCoinsFc: 10.7,
      },
      'offer_danette_1'
    );

    expect(valid).toEqual({
      kind: 'BARTER_PROPOSAL',
      offerId: 'offer_danette_1',
      npcGivesItem: 'Hot Fish Stew',
      npcGivesQty: 1,
      npcGivesCoinsFc: 0,
      playerGivesItem: null,
      playerGivesQty: 0,
      playerGivesCoinsFc: 10,
    });

    expect(formatIncomingBarterSummary(valid!)).toBe(
      'Offers 1× Hot Fish Stew for 10 FC'
    );

    // Rejects one-sided (0 player leg) or NaN payloads
    expect(
      sanitizeIncomingBarterOffer({
        npcGivesItem: 'Hot Fish Stew',
        npcGivesQty: 1,
        playerGivesCoinsFc: 0,
      })
    ).toBeUndefined();

    expect(
      sanitizeIncomingBarterOffer({
        npcGivesItem: 'Hot Fish Stew',
        npcGivesQty: Number.NaN,
        playerGivesCoinsFc: -20,
      })
    ).toBeUndefined();
  });

  test('2. resolveIncomingApproachOffer & attachInitialNpcOfferToMessages populate BarterOfferCard with AWAITING_PLAYER status', () => {
    const incoming: IncomingNpcApproachPayload = {
      id: 'app_town_1_npc_4_100',
      npcId: 'town_1_npc_4',
      villagerIndex: 3,
      npcName: 'Danette',
      npcRole: 'TOWN_GUARD',
      message: 'Hey neighbor! Want to barter 1x Hot Fish Stew for 10 FC?',
      topic: 'TRADE_DEAL',
      requestKind: 'BARTER_PROPOSAL',
      offerId: 'offer_danette_100',
      barterOffer: {
        kind: 'BARTER_PROPOSAL',
        offerId: 'offer_danette_100',
        npcGivesItem: 'Hot Fish Stew',
        npcGivesQty: 1,
        npcGivesCoinsFc: 0,
        playerGivesItem: null,
        playerGivesQty: 0,
        playerGivesCoinsFc: 10,
      },
      requestCoinsFc: 0,
      requestItemId: null,
      requestQty: 0,
      rewardFc: 0,
      urgency: 'MEDIUM',
      createdAtMs: 100,
    };

    const resolved = resolveIncomingApproachOffer(incoming);

    expect(resolved?.kind).toBe('BARTER_PROPOSAL');
    expect(buildNpcBarterCard(resolved!)).toEqual({
      offer: incoming.barterOffer!,
      initiator: 'npc',
      status: 'AWAITING_PLAYER',
    });

    // Case A: Fresh welcome message appended to history -> gets barterCard immediately
    const freshHydrated = attachInitialNpcOfferToMessages(
      [],
      incoming.message,
      resolved,
      500
    );

    expect(freshHydrated.entries).toHaveLength(1);
    expect(freshHydrated.appendedWelcome).not.toBeNull();
    expect(freshHydrated.entries[0]?.offerSettled).toBe(false);
    expect(freshHydrated.entries[0]?.barterCard).toEqual({
      offer: incoming.barterOffer!,
      initiator: 'npc',
      status: 'AWAITING_PLAYER',
    });

    // Case B: Duplicate message already persisted at tail -> still attaches barterCard without duplicating bubble
    const reHydrated = attachInitialNpcOfferToMessages(
      [
        {
          id: 'welcome_500',
          sender: 'npc',
          text: incoming.message,
          actionTag: null,
          createdAtMs: 500,
        },
      ],
      incoming.message,
      resolved,
      600
    );

    expect(reHydrated.entries).toHaveLength(1);
    expect(reHydrated.appendedWelcome).toBeNull();
    expect(reHydrated.entries[0]?.offerSettled).toBe(false);
    expect(reHydrated.entries[0]?.barterCard?.status).toBe('AWAITING_PLAYER');
    expect(reHydrated.entries[0]?.barterCard?.initiator).toBe('npc');
  });
});
