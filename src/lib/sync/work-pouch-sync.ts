import {
  type BackendPricingItemId,
  dispatchAuthenticatedSurvivalRpc,
} from '@/lib/anvil-live-sync';

export type WorkPouchDestination = 'WORK_POUCH' | 'PERSONAL_POUCH';

export interface WorkPouchSyncPayload {
  readonly packetType: 'WORK_POUCH_SYNC';
  readonly reqId?: string;
  readonly ok: boolean;
  readonly error?: string;
  readonly isWorkHours: boolean;
  readonly destination?: WorkPouchDestination;
  readonly employerBuildingId?: string | null;
  readonly employerLabel?: string | null;
  readonly workPouch: Readonly<Partial<Record<BackendPricingItemId, number>>>;
  readonly backpack: Readonly<Partial<Record<BackendPricingItemId, number>>>;
  readonly depositedQty?: number;
  readonly reclaimedQty?: number;
}

export async function fetchWorkPouchRpc(): Promise<WorkPouchSyncPayload> {
  try {
    const env = await dispatchAuthenticatedSurvivalRpc((reqId) =>
      JSON.stringify({
        type: 'GET_WORK_POUCH',
        reqId,
      })
    );

    return {
      packetType: 'WORK_POUCH_SYNC',
      reqId: env.reqId,
      ok: env.ok === true,
      error: env.error,
      isWorkHours: env.isWorkHours === true,
      destination: env.destination,
      employerBuildingId: env.employerBuildingId ?? null,
      employerLabel: env.employerLabel ?? null,
      workPouch: env.workPouch ?? {},
      backpack: env.backpack ?? {},
      depositedQty: env.depositedQty,
      reclaimedQty: env.reclaimedQty,
    };
  } catch {
    return {
      packetType: 'WORK_POUCH_SYNC',
      ok: false,
      error: 'Offline — reconnect to sync your Business Pouch.',
      isWorkHours: false,
      employerBuildingId: null,
      employerLabel: null,
      workPouch: {},
      backpack: {},
    };
  }
}

export async function depositWorkPouchRpc(): Promise<WorkPouchSyncPayload> {
  try {
    const env = await dispatchAuthenticatedSurvivalRpc((reqId) =>
      JSON.stringify({
        type: 'DEPOSIT_WORK_POUCH',
        reqId,
      })
    );

    return {
      packetType: 'WORK_POUCH_SYNC',
      reqId: env.reqId,
      ok: env.ok === true,
      error: env.error,
      isWorkHours: env.isWorkHours === true,
      destination: env.destination,
      employerBuildingId: env.employerBuildingId ?? null,
      employerLabel: env.employerLabel ?? null,
      workPouch: env.workPouch ?? {},
      backpack: env.backpack ?? {},
      depositedQty: env.depositedQty,
      reclaimedQty: env.reclaimedQty,
    };
  } catch {
    return {
      packetType: 'WORK_POUCH_SYNC',
      ok: false,
      error: 'Offline — reconnect to deposit your Business Pouch.',
      isWorkHours: false,
      employerBuildingId: null,
      employerLabel: null,
      workPouch: {},
      backpack: {},
    };
  }
}
