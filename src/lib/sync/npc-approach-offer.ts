import type { BarterCardStatus } from '@/components/town/barter-offer-card';
import type {
  IncomingNpcApproachPayload,
  VillagerChatOffer,
} from '@/lib/anvil-live-sync';

export interface IncomingBarterOfferWire {
  readonly kind?: string;
  readonly offerId?: string;
  readonly npcGivesItem?: string | null;
  readonly npcGivesQty?: number;
  readonly npcGivesCoinsFc?: number;
  readonly playerGivesItem?: string | null;
  readonly playerGivesQty?: number;
  readonly playerGivesCoinsFc?: number;
}

export type IncomingBarterProposalOffer = Extract<
  VillagerChatOffer,
  { readonly kind: 'BARTER_PROPOSAL' }
>;

export interface NpcBarterCardAttachment {
  readonly offer: IncomingBarterProposalOffer;
  readonly initiator: 'player' | 'npc';
  readonly status: BarterCardStatus;
}

export interface HydratedChatBubbleEntry {
  readonly id: string;
  readonly sender: 'player' | 'npc' | 'system' | 'action';
  readonly text: string;
  readonly actionTag?: string | null;
  readonly createdAtMs: number;
  readonly offer: VillagerChatOffer;
  readonly offerSettled: boolean;
  readonly barterCard?: NpcBarterCardAttachment | null;
}

export interface HydratedInitialChatResult {
  readonly entries: HydratedChatBubbleEntry[];
  readonly appendedWelcome: HydratedChatBubbleEntry | null;
}

function clampNonNegativeInt(raw: number | undefined, cap: number): number {
  if (raw === undefined || !Number.isFinite(raw)) {
    return 0;
  }

  return Math.max(0, Math.min(cap, Math.floor(raw)));
}

function sanitizeOptionalLabel(raw: string | null | undefined): string | null {
  if (raw === null || raw === undefined) {
    return null;
  }

  const trimmed = raw.trim().slice(0, 64);

  return trimmed.length > 0 ? trimmed : null;
}

function sanitizeOptionalOfferId(
  primary: string | undefined,
  fallback: string | undefined,
): string | undefined {
  if (primary !== undefined && primary.trim().length > 0) {
    return primary.trim();
  }

  if (fallback !== undefined && fallback.trim().length > 0) {
    return fallback.trim();
  }

  return undefined;
}

export function sanitizeIncomingBarterOffer(
  raw: IncomingBarterOfferWire | undefined,
  fallbackOfferId?: string,
): IncomingBarterProposalOffer | undefined {
  if (raw === undefined) {
    return undefined;
  }

  const npcGivesItem = sanitizeOptionalLabel(raw.npcGivesItem);

  const npcGivesQty =
    npcGivesItem !== null ? clampNonNegativeInt(raw.npcGivesQty, 99) : 0;

  const npcGivesCoinsFc = clampNonNegativeInt(raw.npcGivesCoinsFc, 10_000);
  const playerGivesItem = sanitizeOptionalLabel(raw.playerGivesItem);

  const playerGivesQty =
    playerGivesItem !== null ? clampNonNegativeInt(raw.playerGivesQty, 99) : 0;

  const playerGivesCoinsFc = clampNonNegativeInt(
    raw.playerGivesCoinsFc,
    10_000,
  );

  const npcHasLeg =
    (npcGivesItem !== null && npcGivesQty > 0) || npcGivesCoinsFc > 0;

  const playerHasLeg =
    (playerGivesItem !== null && playerGivesQty > 0) || playerGivesCoinsFc > 0;

  if (!npcHasLeg || !playerHasLeg) {
    return undefined;
  }

  const cleanOfferId = sanitizeOptionalOfferId(raw.offerId, fallbackOfferId);
  const cleanNpcItem = npcGivesQty > 0 ? npcGivesItem : null;
  const cleanPlayerItem = playerGivesQty > 0 ? playerGivesItem : null;

  if (cleanOfferId !== undefined) {
    return {
      kind: 'BARTER_PROPOSAL',
      offerId: cleanOfferId,
      npcGivesItem: cleanNpcItem,
      npcGivesQty,
      npcGivesCoinsFc,
      playerGivesItem: cleanPlayerItem,
      playerGivesQty,
      playerGivesCoinsFc,
    };
  }

  return {
    kind: 'BARTER_PROPOSAL',
    npcGivesItem: cleanNpcItem,
    npcGivesQty,
    npcGivesCoinsFc,
    playerGivesItem: cleanPlayerItem,
    playerGivesQty,
    playerGivesCoinsFc,
  };
}

function formatOfferLeg(
  itemName: string | null,
  itemQty: number,
  coinsFc: number,
): string {
  const parts: string[] = [];

  if (itemName !== null && itemQty > 0) {
    parts.push(`${itemQty}× ${itemName}`);
  }

  if (coinsFc > 0) {
    parts.push(`${coinsFc} FC`);
  }

  return parts.length > 0 ? parts.join(' + ') : 'Nothing';
}

export function formatIncomingBarterSummary(
  offer: IncomingBarterProposalOffer,
): string {
  const npcGives = formatOfferLeg(
    offer.npcGivesItem,
    offer.npcGivesQty,
    offer.npcGivesCoinsFc,
  );

  const playerGives = formatOfferLeg(
    offer.playerGivesItem,
    offer.playerGivesQty,
    offer.playerGivesCoinsFc,
  );

  return `Offers ${npcGives} for ${playerGives}`;
}

export function buildNpcBarterCard(
  offer: VillagerChatOffer,
): NpcBarterCardAttachment | null {
  if (offer.kind !== 'BARTER_PROPOSAL') {
    return null;
  }

  return {
    offer,
    initiator: 'npc',
    status: 'AWAITING_PLAYER',
  };
}

export function attachInitialNpcOfferToMessages(
  rows: readonly {
    readonly id: string;
    readonly sender: 'player' | 'npc' | 'system' | 'action';
    readonly text: string;
    readonly actionTag: string | null;
    readonly createdAtMs: number;
  }[],
  initialNpcMessage?: string,
  initialNpcOffer?: VillagerChatOffer,
  nowMs = Date.now(),
): HydratedInitialChatResult {
  const hydrated: HydratedChatBubbleEntry[] = [];

  for (let i = 0; i < rows.length; i += 1) {
    const r = rows[i];

    hydrated.push({
      id: r.id,
      sender: r.sender,
      text: r.text,
      actionTag: r.actionTag,
      createdAtMs: r.createdAtMs,
      offer: { kind: 'NONE' },
      offerSettled: true,
    });
  }

  const trimmedWelcome =
    initialNpcMessage !== undefined ? initialNpcMessage.trim() : '';

  if (
    trimmedWelcome.length > 0 &&
    hydrated[hydrated.length - 1]?.text !== trimmedWelcome
  ) {
    const startOffer: VillagerChatOffer = initialNpcOffer ?? { kind: 'NONE' };

    const welcomeEntry: HydratedChatBubbleEntry = {
      id: `welcome_${nowMs}`,
      sender: 'npc',
      text: trimmedWelcome,
      createdAtMs: nowMs,
      offer: startOffer,
      offerSettled: startOffer.kind === 'NONE',
      barterCard: buildNpcBarterCard(startOffer),
    };

    hydrated.push(welcomeEntry);

    return { entries: hydrated, appendedWelcome: welcomeEntry };
  }

  if (
    initialNpcOffer !== undefined &&
    initialNpcOffer.kind !== 'NONE' &&
    hydrated.length > 0
  ) {
    const last = hydrated[hydrated.length - 1];

    hydrated[hydrated.length - 1] = {
      ...last,
      offer: initialNpcOffer,
      offerSettled: false,
      barterCard: buildNpcBarterCard(initialNpcOffer),
    };
  }

  return { entries: hydrated, appendedWelcome: null };
}

export function resolveIncomingApproachOffer(
  incoming: IncomingNpcApproachPayload,
): VillagerChatOffer | undefined {
  if (
    incoming.requestKind === 'BARTER_PROPOSAL' &&
    incoming.barterOffer !== undefined
  ) {
    return incoming.barterOffer;
  }

  if (incoming.barterOffer !== undefined) {
    return incoming.barterOffer;
  }

  if (
    incoming.requestKind === 'COIN_REQUEST' &&
    incoming.requestCoinsFc > 0
  ) {
    const coinsFc = Math.max(1, Math.floor(incoming.requestCoinsFc));
    const reason = incoming.message.slice(0, 120);

    if (incoming.offerId !== undefined) {
      return {
        kind: 'REQUEST_FROM_PLAYER',
        offerId: incoming.offerId,
        coinsFc,
        reason,
      };
    }

    return {
      kind: 'REQUEST_FROM_PLAYER',
      coinsFc,
      reason,
    };
  }

  if (incoming.requestKind === 'LOAN_REQUEST') {
    const principalFc =
      incoming.loanPrincipalFc ?? Math.max(10, incoming.requestCoinsFc);

    const interestPct = incoming.loanInterestPct ?? 10;
    const paybackHours = incoming.loanPaybackHours ?? 24;

    const repayTotalFc =
      incoming.loanRepayTotalFc ??
      Math.ceil(principalFc * (1 + interestPct / 100));

    const reason = incoming.message.slice(0, 90);

    if (incoming.offerId !== undefined) {
      return {
        kind: 'LOAN_REQUEST_FROM_PLAYER',
        offerId: incoming.offerId,
        principalFc,
        interestPct,
        paybackHours,
        repayTotalFc,
        reason,
      };
    }

    return {
      kind: 'LOAN_REQUEST_FROM_PLAYER',
      principalFc,
      interestPct,
      paybackHours,
      repayTotalFc,
      reason,
    };
  }

  if (incoming.requestKind === 'DATE_INVITE') {
    return {
      kind: 'DATE_INVITE',
      message: incoming.message,
    };
  }

  if (incoming.requestKind === 'FAITH_INVITE') {
    return {
      kind: 'FAITH_INVITE',
      religionId: incoming.religionId ?? 'ETERNAL_RIME',
      religionName: incoming.religionName ?? 'Order of the Eternal Rime',
      message: incoming.message,
    };
  }

  if (incoming.requestKind === 'FRIEND_REQUEST') {
    return {
      kind: 'FRIEND_REQUEST',
      message: incoming.message,
    };
  }

  return undefined;
}
