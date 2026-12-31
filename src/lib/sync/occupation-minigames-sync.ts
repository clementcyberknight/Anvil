import {
  type BackendPricingItemId,
  dispatchAuthenticatedSurvivalRpc,
  type TownMunicipalFinancePayload,
} from '@/lib/anvil-live-sync';
import type { ClientShopSupplyState } from '@/lib/sync/shop-supply-sync';
import type { WorkPouchDestination } from '@/lib/sync/work-pouch-sync';

export type MinigameQuality = 'GOOD' | 'PERFECT';

export type CraftStationMode = 'BAKER_OVEN' | 'BLACKSMITH_FORGE';

export type HospitalRemedyItemId =
  | 'healing_salve'
  | 'warmth_tea'
  | 'fish_stew';

export type BankUnderwriteDecision = 'APPROVE' | 'COUNTER' | 'DENY';

export type GuardSector = 'MARKET' | 'BANK' | 'STOREHOUSE' | 'GATE';

export type GuardPatrolActionKind = 'CHECKPOINT' | 'INTERCEPT_OUTLAW';

export interface BuilderActiveConstruction {
  readonly id: string;
  readonly label: string;
  readonly buildingKind: string;
  readonly builderName: string;
  readonly startedAtMs: number;
  readonly completeAtMs: number;
  readonly remainingMs: number;
}

export interface HospitalPatient {
  readonly npcId: string;
  readonly name: string;
  readonly role: string;
  readonly hp: number;
  readonly warmth: number;
  readonly hunger: number;
  readonly symptom: 'INJURY' | 'FROSTBITE' | 'EXHAUSTION';
  readonly neededRemedy: HospitalRemedyItemId;
  readonly clinicFeeFc: number;
}

export interface HospitalRemedyStock {
  readonly healing_salve: number;
  readonly warmth_tea: number;
  readonly fish_stew: number;
}

export interface BankLoanApplicant {
  readonly npcId: string;
  readonly name: string;
  readonly role: string;
  readonly coins: number;
  readonly loanDebtFc: number;
  readonly creditScore: number;
  readonly tier: string;
  readonly ownedAssetsCount: number;
  readonly maxLoanLimitFc: number;
  readonly requestedFc: number;
  readonly aprPct: number;
  readonly riskLevel: 'LOW' | 'MEDIUM' | 'HIGH';
}

export interface GuardCheckpoint {
  readonly sector: GuardSector;
  readonly label: string;
  readonly readyAtMs: number;
}

export interface GuardWantedOutlaw {
  readonly npcId: string;
  readonly name: string;
  readonly coins: number;
  readonly tileX: number;
  readonly tileY: number;
  readonly bountyFc: number;
}

export interface TimberSwingResult {
  readonly ok: boolean;
  readonly error?: string;
  readonly quality: MinigameQuality;
  readonly logsYielded: number;
  readonly seedYielded: number;
  readonly destination: WorkPouchDestination;
  readonly employerLabel?: string | null;
  readonly workPouch: Readonly<Partial<Record<BackendPricingItemId, number>>>;
  readonly backpack: Readonly<Partial<Record<BackendPricingItemId, number>>>;
  readonly earnedFc: number;
  readonly liquidCoinsFc: number;
}

export interface CraftTimingResult {
  readonly ok: boolean;
  readonly error?: string;
  readonly outputItemId: BackendPricingItemId;
  readonly outputQty: number;
  readonly quality: MinigameQuality;
  readonly earnedFc: number;
  readonly liquidCoinsFc: number;
  readonly treasuryFc?: number;
  readonly municipalFinance?: TownMunicipalFinancePayload | null;
  readonly shopSupply?: ClientShopSupplyState | null;
  readonly backpack: Readonly<Partial<Record<BackendPricingItemId, number>>>;
}

export interface BuilderFrameState {
  readonly ok: boolean;
  readonly error?: string;
  readonly activeConstructions: readonly BuilderActiveConstruction[];
  readonly planksAvailable: number;
  readonly nailsAvailable: number;
  readonly speedBoostSec?: number;
  readonly earnedFc?: number;
  readonly liquidCoinsFc?: number;
  readonly treasuryFc?: number;
  readonly municipalFinance?: TownMunicipalFinancePayload | null;
  readonly backpack?: Readonly<Partial<Record<BackendPricingItemId, number>>>;
}

export interface HospitalTriageState {
  readonly ok: boolean;
  readonly error?: string;
  readonly patients: readonly HospitalPatient[];
  readonly remedyStock: HospitalRemedyStock;
  readonly treatedNpcName?: string;
  readonly earnedFc?: number;
  readonly liquidCoinsFc?: number;
  readonly treasuryFc?: number;
  readonly municipalFinance?: TownMunicipalFinancePayload | null;
  readonly backpack?: Readonly<Partial<Record<BackendPricingItemId, number>>>;
  readonly summary?: string;
}

export interface BankUnderwriteState {
  readonly ok: boolean;
  readonly error?: string;
  readonly applicants: readonly BankLoanApplicant[];
  readonly bankReserveFc: number;
  readonly earnedFc?: number;
  readonly liquidCoinsFc?: number;
  readonly treasuryFc?: number;
  readonly municipalFinance?: TownMunicipalFinancePayload | null;
  readonly summary?: string;
}

export interface GuardPatrolState {
  readonly ok: boolean;
  readonly error?: string;
  readonly deterrencePct: number;
  readonly checkpoints: readonly GuardCheckpoint[];
  readonly wantedOutlaws: readonly GuardWantedOutlaw[];
  readonly earnedFc?: number;
  readonly recoveredFc?: number;
  readonly liquidCoinsFc?: number;
  readonly treasuryFc?: number;
  readonly municipalFinance?: TownMunicipalFinancePayload | null;
  readonly summary?: string;
}

const EMPTY_REMEDY_STOCK: HospitalRemedyStock = {
  healing_salve: 0,
  warmth_tea: 0,
  fish_stew: 0,
};

export type MinigameTimingKind =
  | 'TIMBER_SWING'
  | 'CRAFT_OVEN'
  | 'CRAFT_FORGE'
  | 'BUILDER_FRAME'
  | 'FISHING_CATCH';

export interface MinigameTimingChallengePayload {
  readonly ok: boolean;
  readonly challengeId?: string;
  readonly durationsMs?: readonly number[];
  readonly biteDelayMs?: number;
  readonly goldMin?: number;
  readonly goldMax?: number;
}

export interface MinigameTimingProof {
  readonly challengeId: string;
  readonly strikeTimingsMs: readonly number[];
}

export async function startMinigameChallengeRpc(
  minigameKind: MinigameTimingKind,
  reducedMotion = false,
): Promise<MinigameTimingChallengePayload> {
  try {
    const env = await dispatchAuthenticatedSurvivalRpc((reqId) =>
      JSON.stringify({
        type: 'MINIGAME_CHALLENGE_START',
        reqId,
        minigameKind,
        reducedMotion,
      }),
    );

    return {
      ok:
        env.ok === true &&
        env.challengeId !== undefined &&
        env.challengeId.length > 0,
      challengeId: env.challengeId,
      durationsMs: env.durationsMs,
      biteDelayMs: env.biteDelayMs,
      goldMin: env.goldMin,
      goldMax: env.goldMax,
    };
  } catch {
    return { ok: false };
  }
}

interface TimberSwingRequestPayload {
  readonly type: 'TIMBER_SWING_SUBMIT';
  readonly reqId: string;
  readonly quality: MinigameQuality;
  challengeId?: string;
  strikeTimingsMs?: readonly number[];
  x?: number;
  y?: number;
}

interface BuilderFrameSubmitRequestPayload {
  readonly type: 'BUILDER_FRAME_SUBMIT';
  readonly reqId: string;
  readonly quality: MinigameQuality;
  challengeId?: string;
  strikeTimingsMs?: readonly number[];
  constructionId?: string;
}

interface BankUnderwriteRequestPayload {
  readonly type: 'BANK_UNDERWRITE_DECIDE';
  readonly reqId: string;
  readonly npcId: string;
  readonly decision: BankUnderwriteDecision;
  amountFc?: number;
}

interface GuardPatrolActionRequestPayload {
  readonly type: 'GUARD_PATROL_ACTION';
  readonly reqId: string;
  readonly actionKind: GuardPatrolActionKind;
  sector?: GuardSector;
  npcId?: string;
}

export async function submitTimberSwingRpc(
  quality: MinigameQuality,
  x?: number,
  y?: number,
  proof?: MinigameTimingProof | null,
): Promise<TimberSwingResult> {
  try {
    const env = await dispatchAuthenticatedSurvivalRpc((reqId) => {
      const payload: TimberSwingRequestPayload = {
        type: 'TIMBER_SWING_SUBMIT',
        reqId,
        quality,
      };

      if (proof !== undefined && proof !== null) {
        payload.challengeId = proof.challengeId;
        payload.strikeTimingsMs = proof.strikeTimingsMs;
      }

      if (x !== undefined) {
        payload.x = x;
      }

      if (y !== undefined) {
        payload.y = y;
      }

      return JSON.stringify(payload);
    });

    return {
      ok: env.ok === true,
      error: env.error,
      quality: env.quality ?? quality,
      logsYielded: env.logsYielded ?? 0,
      seedYielded: env.seedYielded ?? 0,
      destination: env.destination ?? 'PERSONAL_POUCH',
      employerLabel: env.employerLabel ?? null,
      workPouch: env.workPouch ?? {},
      backpack: env.backpack ?? {},
      earnedFc: env.earnedFc ?? 0,
      liquidCoinsFc: env.liquidCoinsFc ?? 0,
    };
  } catch {
    return {
      ok: false,
      error: 'Offline — reconnect to chop timber.',
      quality,
      logsYielded: 0,
      seedYielded: 0,
      destination: 'PERSONAL_POUCH',
      employerLabel: null,
      workPouch: {},
      backpack: {},
      earnedFc: 0,
      liquidCoinsFc: 0,
    };
  }
}

interface CraftTimingSubmitRequestPayload {
  readonly type: 'CRAFT_TIMING_SUBMIT';
  readonly reqId: string;
  readonly buildingId: string;
  readonly stationMode: CraftStationMode;
  readonly outputItemId: BackendPricingItemId;
  readonly quality: MinigameQuality;
  challengeId?: string;
  strikeTimingsMs?: readonly number[];
}

export async function submitCraftTimingRpc(
  buildingId: string,
  stationMode: CraftStationMode,
  outputItemId: BackendPricingItemId,
  quality: MinigameQuality,
  proof?: MinigameTimingProof | null,
): Promise<CraftTimingResult> {
  try {
    const env = await dispatchAuthenticatedSurvivalRpc((reqId) => {
      const payload: CraftTimingSubmitRequestPayload = {
        type: 'CRAFT_TIMING_SUBMIT',
        reqId,
        buildingId,
        stationMode,
        outputItemId,
        quality,
      };

      if (proof !== undefined && proof !== null) {
        payload.challengeId = proof.challengeId;
        payload.strikeTimingsMs = proof.strikeTimingsMs;
      }

      return JSON.stringify(payload);
    });

    return {
      ok: env.ok === true,
      error: env.error,
      outputItemId: env.outputItemId ?? outputItemId,
      outputQty: env.outputQty ?? 0,
      quality: env.quality ?? quality,
      earnedFc: env.earnedFc ?? 0,
      liquidCoinsFc: env.liquidCoinsFc ?? 0,
      treasuryFc: env.treasuryFc,
      municipalFinance: env.municipalFinance,
      shopSupply: env.shopSupply,
      backpack: env.backpack ?? {},
    };
  } catch {
    return {
      ok: false,
      error: 'Offline — reconnect to craft at this station.',
      outputItemId,
      outputQty: 0,
      quality,
      earnedFc: 0,
      liquidCoinsFc: 0,
      backpack: {},
    };
  }
}

export async function fetchBuilderFrameStateRpc(): Promise<BuilderFrameState> {
  try {
    const env = await dispatchAuthenticatedSurvivalRpc((reqId) =>
      JSON.stringify({
        type: 'BUILDER_FRAME_GET',
        reqId,
      }),
    );

    return {
      ok: env.ok === true,
      error: env.error,
      activeConstructions: env.activeConstructions ?? [],
      planksAvailable: env.planksAvailable ?? 0,
      nailsAvailable: env.nailsAvailable ?? 0,
      speedBoostSec: env.speedBoostSec,
      earnedFc: env.earnedFc,
      liquidCoinsFc: env.liquidCoinsFc,
    };
  } catch {
    return {
      ok: false,
      error: 'Offline — reconnect to inspect active builds.',
      activeConstructions: [],
      planksAvailable: 0,
      nailsAvailable: 0,
    };
  }
}

export async function submitBuilderFrameRpc(
  quality: MinigameQuality,
  constructionId?: string,
  proof?: MinigameTimingProof | null,
): Promise<BuilderFrameState> {
  try {
    const env = await dispatchAuthenticatedSurvivalRpc((reqId) => {
      const payload: BuilderFrameSubmitRequestPayload = {
        type: 'BUILDER_FRAME_SUBMIT',
        reqId,
        quality,
      };

      if (proof !== undefined && proof !== null) {
        payload.challengeId = proof.challengeId;
        payload.strikeTimingsMs = proof.strikeTimingsMs;
      }

      if (constructionId !== undefined) {
        payload.constructionId = constructionId;
      }

      return JSON.stringify(payload);
    });

    return {
      ok: env.ok === true,
      error: env.error,
      activeConstructions: env.activeConstructions ?? [],
      planksAvailable: env.planksAvailable ?? 0,
      nailsAvailable: env.nailsAvailable ?? 0,
      speedBoostSec: env.speedBoostSec,
      earnedFc: env.earnedFc,
      liquidCoinsFc: env.liquidCoinsFc,
      treasuryFc: env.treasuryFc,
      municipalFinance: env.municipalFinance,
      backpack: env.backpack,
    };
  } catch {
    return {
      ok: false,
      error: 'Offline — reconnect to submit timber framing.',
      activeConstructions: [],
      planksAvailable: 0,
      nailsAvailable: 0,
    };
  }
}

export async function fetchHospitalTriageRpc(): Promise<HospitalTriageState> {
  try {
    const env = await dispatchAuthenticatedSurvivalRpc((reqId) =>
      JSON.stringify({
        type: 'HOSPITAL_TRIAGE_GET',
        reqId,
      }),
    );

    return {
      ok: env.ok === true,
      error: env.error,
      patients: env.patients ?? [],
      remedyStock: env.remedyStock ?? EMPTY_REMEDY_STOCK,
      treatedNpcName: env.treatedNpcName,
      earnedFc: env.earnedFc,
      liquidCoinsFc: env.liquidCoinsFc,
      summary: env.summary,
    };
  } catch {
    return {
      ok: false,
      error: 'Offline — reconnect to open clinic triage.',
      patients: [],
      remedyStock: EMPTY_REMEDY_STOCK,
    };
  }
}

export async function submitHospitalTriageRpc(
  npcId: string,
  remedyItemId: HospitalRemedyItemId,
): Promise<HospitalTriageState> {
  try {
    const env = await dispatchAuthenticatedSurvivalRpc((reqId) =>
      JSON.stringify({
        type: 'HOSPITAL_TRIAGE_TREAT',
        reqId,
        npcId,
        remedyItemId,
      }),
    );

    return {
      ok: env.ok === true,
      error: env.error,
      patients: env.patients ?? [],
      remedyStock: env.remedyStock ?? EMPTY_REMEDY_STOCK,
      treatedNpcName: env.treatedNpcName,
      earnedFc: env.earnedFc,
      liquidCoinsFc: env.liquidCoinsFc,
      treasuryFc: env.treasuryFc,
      municipalFinance: env.municipalFinance,
      backpack: env.backpack,
      summary: env.summary,
    };
  } catch {
    return {
      ok: false,
      error: 'Offline — reconnect to treat this patient.',
      patients: [],
      remedyStock: EMPTY_REMEDY_STOCK,
    };
  }
}

export async function fetchBankUnderwriteRpc(): Promise<BankUnderwriteState> {
  try {
    const env = await dispatchAuthenticatedSurvivalRpc((reqId) =>
      JSON.stringify({
        type: 'BANK_UNDERWRITE_GET',
        reqId,
      }),
    );

    return {
      ok: env.ok === true,
      error: env.error,
      applicants: env.applicants ?? [],
      bankReserveFc: env.bankReserveFc ?? 0,
      earnedFc: env.earnedFc,
      liquidCoinsFc: env.liquidCoinsFc,
      summary: env.summary,
    };
  } catch {
    return {
      ok: false,
      error: 'Offline — reconnect to review loan applications.',
      applicants: [],
      bankReserveFc: 0,
    };
  }
}

export async function submitBankUnderwriteRpc(
  npcId: string,
  decision: BankUnderwriteDecision,
  amountFc?: number,
): Promise<BankUnderwriteState> {
  try {
    const env = await dispatchAuthenticatedSurvivalRpc((reqId) => {
      const payload: BankUnderwriteRequestPayload = {
        type: 'BANK_UNDERWRITE_DECIDE',
        reqId,
        npcId,
        decision,
      };

      if (amountFc !== undefined) {
        payload.amountFc = amountFc;
      }

      return JSON.stringify(payload);
    });

    return {
      ok: env.ok === true,
      error: env.error,
      applicants: env.applicants ?? [],
      bankReserveFc: env.bankReserveFc ?? 0,
      earnedFc: env.earnedFc,
      liquidCoinsFc: env.liquidCoinsFc,
      treasuryFc: env.treasuryFc,
      municipalFinance: env.municipalFinance,
      summary: env.summary,
    };
  } catch {
    return {
      ok: false,
      error: 'Offline — reconnect to submit underwriting decision.',
      applicants: [],
      bankReserveFc: 0,
    };
  }
}

export async function fetchGuardPatrolRpc(): Promise<GuardPatrolState> {
  try {
    const env = await dispatchAuthenticatedSurvivalRpc((reqId) =>
      JSON.stringify({
        type: 'GUARD_PATROL_GET',
        reqId,
      }),
    );

    return {
      ok: env.ok === true,
      error: env.error,
      deterrencePct: env.deterrencePct ?? 0,
      checkpoints: env.checkpoints ?? [],
      wantedOutlaws: env.wantedOutlaws ?? [],
      earnedFc: env.earnedFc,
      recoveredFc: env.recoveredFc,
      liquidCoinsFc: env.liquidCoinsFc,
      summary: env.summary,
    };
  } catch {
    return {
      ok: false,
      error: 'Offline — reconnect to inspect town patrol.',
      deterrencePct: 0,
      checkpoints: [],
      wantedOutlaws: [],
    };
  }
}

export async function submitGuardPatrolActionRpc(
  actionKind: GuardPatrolActionKind,
  sector?: GuardSector,
  npcId?: string,
): Promise<GuardPatrolState> {
  try {
    const env = await dispatchAuthenticatedSurvivalRpc((reqId) => {
      const payload: GuardPatrolActionRequestPayload = {
        type: 'GUARD_PATROL_ACTION',
        reqId,
        actionKind,
      };

      if (sector !== undefined) {
        payload.sector = sector;
      }

      if (npcId !== undefined) {
        payload.npcId = npcId;
      }

      return JSON.stringify(payload);
    });

    return {
      ok: env.ok === true,
      error: env.error,
      deterrencePct: env.deterrencePct ?? 0,
      checkpoints: env.checkpoints ?? [],
      wantedOutlaws: env.wantedOutlaws ?? [],
      earnedFc: env.earnedFc,
      recoveredFc: env.recoveredFc,
      liquidCoinsFc: env.liquidCoinsFc,
      treasuryFc: env.treasuryFc,
      municipalFinance: env.municipalFinance,
      summary: env.summary,
    };
  } catch {
    return {
      ok: false,
      error: 'Offline — reconnect to execute patrol action.',
      deterrencePct: 0,
      checkpoints: [],
      wantedOutlaws: [],
    };
  }
}
