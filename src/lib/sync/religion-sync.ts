import type { OfficeHolder } from '@/game/town-governance';
import { dispatchAuthenticatedSurvivalRpc } from '@/lib/anvil-live-sync';

export type ReligionId =
  | 'ETERNAL_RIME'
  | 'HEARTHFIRE_COVENANT'
  | 'PINE_SPIRIT_CIRCLE';

export type ReligionBeliefSource = 'PRIEST_AI' | 'PRIEST_PLAYER' | 'DEFAULT';

export interface ReligionSummaryEntry {
  readonly id: ReligionId;
  readonly name: string;
  readonly altarBuildingId: string;
  readonly altarName: string;
  readonly tenet: string;
  readonly belief?: string;
  readonly beliefAuthorName?: string;
  readonly beliefSource?: ReligionBeliefSource;
  readonly accentColor: string;
  readonly followerCount: number;
  readonly altarTreasuryFc: number;
  readonly totalOfferingsFc?: number;
  readonly totalDistributedToPriestsFc?: number;
  readonly priestNames: readonly string[];
}

export interface TownReligionSnapshot {
  readonly townId: string;
  readonly playerReligionId: ReligionId | null;
  readonly isPlayerPriest?: boolean;
  readonly religions: readonly ReligionSummaryEntry[];
  readonly npcReligionById?: Readonly<Record<string, ReligionId>>;
  readonly npcReligionByName?: Readonly<Record<string, ReligionId>>;
}

export function formatReligionDisplayName(
  religionId: ReligionId | null | undefined,
): string {
  switch (religionId) {
    case 'ETERNAL_RIME':
      return 'Order of the Eternal Rime';
    case 'HEARTHFIRE_COVENANT':
      return 'Hearthfire Covenant';
    case 'PINE_SPIRIT_CIRCLE':
      return 'Whispering Pine Circle';
    default:
      return 'Unaffiliated';
  }
}

export interface ReligionRpcResult {
  readonly ok: boolean;
  readonly error?: string;
  readonly summary?: string;
  readonly religionSnapshot?: TownReligionSnapshot | null;
  readonly liquidCoinsFc?: number;
  readonly officeHolder?: OfficeHolder;
  readonly officeHolderNpcId?: string | null;
  readonly officeHolderName?: string;
  readonly steppedDownFromMayor?: boolean;
}

export function resolveReligionIdForSprite(
  spriteKey: string,
): ReligionId | null {
  if (spriteKey === 'altarFrost') {
    return 'ETERNAL_RIME';
  }

  if (spriteKey === 'altarHearth') {
    return 'HEARTHFIRE_COVENANT';
  }

  if (spriteKey === 'altarPine') {
    return 'PINE_SPIRIT_CIRCLE';
  }

  return null;
}

export async function getReligionStateRpc(): Promise<ReligionRpcResult> {
  try {
    const env = await dispatchAuthenticatedSurvivalRpc((reqId) =>
      JSON.stringify({
        type: 'RELIGION_STATE_GET',
        reqId,
      }),
    );

    return {
      ok: env.ok === true,
      error: env.error,
      religionSnapshot: env.religionSnapshot,
      liquidCoinsFc: env.liquidCoinsFc,
    };
  } catch {
    return {
      ok: false,
      error: 'Offline — reconnect to inspect town altars.',
    };
  }
}

export async function respondFaithInviteRpc(
  religionId: string,
  accept: boolean,
): Promise<ReligionRpcResult> {
  try {
    const env = await dispatchAuthenticatedSurvivalRpc((reqId) =>
      JSON.stringify({
        type: 'RESPOND_FAITH_INVITE',
        reqId,
        religionId,
        accept,
      }),
    );

    return {
      ok: env.ok === true,
      error: env.error,
      summary: env.summary,
      religionSnapshot: env.religionSnapshot,
      liquidCoinsFc: env.liquidCoinsFc,
      officeHolder: env.officeHolder,
      officeHolderNpcId: env.officeHolderNpcId,
      officeHolderName: env.officeHolderName,
      steppedDownFromMayor: env.steppedDownFromMayor,
    };
  } catch {
    return {
      ok: false,
      error: 'Offline — could not update your faith.',
    };
  }
}

export async function giveAltarOfferingRpc(
  buildingId: string,
  religionId: ReligionId,
  amountFc: number,
): Promise<ReligionRpcResult> {
  try {
    const env = await dispatchAuthenticatedSurvivalRpc((reqId) =>
      JSON.stringify({
        type: 'GIVE_ALTAR_OFFERING',
        reqId,
        buildingId,
        religionId,
        amountFc,
      }),
    );

    return {
      ok: env.ok === true,
      error: env.error,
      summary: env.summary,
      religionSnapshot: env.religionSnapshot,
      liquidCoinsFc: env.liquidCoinsFc,
      officeHolder: env.officeHolder,
      officeHolderNpcId: env.officeHolderNpcId,
      officeHolderName: env.officeHolderName,
      steppedDownFromMayor: env.steppedDownFromMayor,
    };
  } catch {
    return {
      ok: false,
      error: 'Offline — offering was not sent.',
    };
  }
}

export async function becomeReligionPriestRpc(
  religionId: ReligionId,
): Promise<ReligionRpcResult> {
  try {
    const env = await dispatchAuthenticatedSurvivalRpc((reqId) =>
      JSON.stringify({
        type: 'BECOME_RELIGION_PRIEST',
        reqId,
        religionId,
      }),
    );

    return {
      ok: env.ok === true,
      error: env.error,
      summary: env.summary,
      religionSnapshot: env.religionSnapshot,
      liquidCoinsFc: env.liquidCoinsFc,
      officeHolder: env.officeHolder,
      officeHolderNpcId: env.officeHolderNpcId,
      officeHolderName: env.officeHolderName,
      steppedDownFromMayor: env.steppedDownFromMayor,
    };
  } catch {
    return {
      ok: false,
      error: 'Offline — could not be ordained as Priest.',
    };
  }
}

export async function setReligionBeliefRpc(
  religionId: ReligionId,
  belief?: string,
  generateWithAi?: boolean,
): Promise<ReligionRpcResult> {
  try {
    const env = await dispatchAuthenticatedSurvivalRpc((reqId) =>
      JSON.stringify({
        type: 'SET_RELIGION_BELIEF',
        reqId,
        religionId,
        belief,
        generateWithAi,
      }),
    );

    return {
      ok: env.ok === true,
      error: env.error,
      summary: env.summary,
      religionSnapshot: env.religionSnapshot,
      liquidCoinsFc: env.liquidCoinsFc,
      officeHolder: env.officeHolder,
      officeHolderNpcId: env.officeHolderNpcId,
      officeHolderName: env.officeHolderName,
      steppedDownFromMayor: env.steppedDownFromMayor,
    };
  } catch {
    return {
      ok: false,
      error: 'Offline — could not update shared belief.',
    };
  }
}

export async function postPriestTownAnnouncementRpc(
  body: string,
): Promise<{ readonly ok: boolean; readonly error?: string }> {
  const trimmed = body.trim().slice(0, 260);

  if (trimmed.length === 0) {
    return { ok: false, error: 'Announcement message cannot be empty.' };
  }

  try {
    const env = await dispatchAuthenticatedSurvivalRpc((reqId) =>
      JSON.stringify({
        type: 'POST_TOWN_CHANNEL',
        reqId,
        category: 'CULT_INVITE',
        body: trimmed,
      }),
    );

    return {
      ok: env.ok === true,
      error: env.error,
    };
  } catch {
    return {
      ok: false,
      error: 'Offline — could not post town announcement.',
    };
  }
}
