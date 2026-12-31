import { getActiveDynamicBankRates } from '@/game/credit-bank';
import { getEconomyItem, getLiveItemSellPrice } from '@/game/economy-engine';
import type { GameIconKey } from '@/game/icon-atlas';
import {
  computeArmyTreasuryBudget,
  type TownGovernanceState,
} from '@/game/town-governance';
import type { TownVillagerProfile } from '@/game/town-villagers';
import type { Season } from '@/game/types';
import {
  type StoredValleyBuilding,
  type TownBuildingSpriteKey,
  VALLEY_BUILDING_LABELS,
} from '@/game/valley-zones';
import {
  VILLAGER_ROLE_LABEL,
  type VillagerRoleKey,
} from '@/game/villager-atlas';
import {
  PAYDAY_CYCLE_HOURS,
  PAYDAY_CYCLE_LABEL,
  PAYDAY_CYCLE_MINUTES,
  PAYDAY_CYCLE_MS,
} from '@/game/payday-constants';
import { sessionStorage } from '@/lib/storage';

export {
  PAYDAY_CYCLE_HOURS,
  PAYDAY_CYCLE_LABEL,
  PAYDAY_CYCLE_MINUTES,
  PAYDAY_CYCLE_MS,
};

const BIZ_LEDGER_PREFIX = 'town.bizPayroll.v1.';
const TREASURY_CREDIT_KEY = 'town.treasuryCredit.v1';
const LAST_PAYDAY_MS_KEY = 'town.lastPaydayAtMs.v1';

export interface RawMaterialRequirement {
  readonly itemId: GameIconKey;
  readonly label: string;
  readonly qtyPerCycle: number;
}

export interface BusinessProductionSpec {
  readonly primaryRole: VillagerRoleKey;
  /** Optional in-house Tier-1 supplier role (e.g. Blacksmith employs Miner; Windmill employs Farmer). */
  readonly supplierRole: VillagerRoleKey | null;
  readonly outputItemId: GameIconKey;
  readonly outputLabel: string;
  readonly baseWageFc: number;
  readonly baseGrossRevenueFc: number;
  readonly inputs: readonly RawMaterialRequirement[];
  readonly activeTaskLabel: string;
  readonly supplierTaskLabel: string | null;
}

export const BUSINESS_PRODUCTION_SPECS: Readonly<
  Partial<Record<TownBuildingSpriteKey, BusinessProductionSpec>>
> = {
  bakery: {
    primaryRole: 'baker',
    supplierRole: 'farmer',
    outputItemId: 'artisanBread',
    outputLabel: 'Artisan Bread',
    baseWageFc: 14,
    baseGrossRevenueFc: 52,
    inputs: [
      { itemId: 'flourSack', label: 'Flour Sack', qtyPerCycle: 2 },
      { itemId: 'firewood', label: 'Firewood', qtyPerCycle: 1 },
    ],
    activeTaskLabel: 'Baking Artisan Bread from Flour & Firewood',
    supplierTaskLabel: 'Supplying grain & hearth fuel to Bakery',
  },
  windmill: {
    primaryRole: 'miller',
    supplierRole: 'farmer',
    outputItemId: 'flourSack',
    outputLabel: 'Flour Sack',
    baseWageFc: 13,
    baseGrossRevenueFc: 46,
    inputs: [
      { itemId: 'wheatSheaf', label: 'Wheat Sheaf', qtyPerCycle: 2 },
      { itemId: 'maizeCob', label: 'Maize Cob', qtyPerCycle: 1 },
    ],
    activeTaskLabel: 'Milling Wheat & Maize into fine Flour',
    supplierTaskLabel: 'Harvesting Wheat & Maize for Windmill',
  },
  blacksmith: {
    primaryRole: 'blacksmith',
    supplierRole: 'miner',
    outputItemId: 'ironIngot',
    outputLabel: 'Iron Ingot',
    baseWageFc: 16,
    baseGrossRevenueFc: 58,
    inputs: [
      { itemId: 'ironOre', label: 'Iron Ore', qtyPerCycle: 2 },
      { itemId: 'coalChunk', label: 'Coal Chunk', qtyPerCycle: 2 },
    ],
    activeTaskLabel: 'Smelting Iron Ore & Coal into Ingots',
    supplierTaskLabel: 'Mining Iron Ore & Coal for Blacksmith',
  },
  sawmill: {
    primaryRole: 'lumberjack',
    supplierRole: null,
    outputItemId: 'pinePlanks',
    outputLabel: 'Pine Planks',
    baseWageFc: 12,
    baseGrossRevenueFc: 44,
    inputs: [{ itemId: 'pineLog', label: 'Pine Log', qtyPerCycle: 2 }],
    activeTaskLabel: 'Chopping & milling Pine Logs into Planks',
    supplierTaskLabel: null,
  },
  builderShop: {
    primaryRole: 'builder',
    supplierRole: 'lumberjack',
    outputItemId: 'pinePlanks',
    outputLabel: 'Timber Framing',
    baseWageFc: 15,
    baseGrossRevenueFc: 50,
    inputs: [
      { itemId: 'pinePlanks', label: 'Pine Planks', qtyPerCycle: 2 },
      { itemId: 'rawStone', label: 'Raw Stone', qtyPerCycle: 1 },
    ],
    activeTaskLabel: 'Crafting framing & fixtures from Planks & Stone',
    supplierTaskLabel: 'Hauling timber & quarried stone to Guild',
  },
  smokehouse: {
    primaryRole: 'angler',
    supplierRole: null,
    outputItemId: 'smokedFish',
    outputLabel: 'Smoked Fish',
    baseWageFc: 12,
    baseGrossRevenueFc: 45,
    inputs: [
      { itemId: 'lakeTrout', label: 'Lake Trout', qtyPerCycle: 2 },
      { itemId: 'firewood', label: 'Firewood', qtyPerCycle: 1 },
    ],
    activeTaskLabel: 'Smoking Lake Trout over Pine Firewood',
    supplierTaskLabel: null,
  },
  minehead: {
    primaryRole: 'miner',
    supplierRole: null,
    outputItemId: 'ironOre',
    outputLabel: 'Iron Ore & Coal',
    baseWageFc: 13,
    baseGrossRevenueFc: 46,
    inputs: [{ itemId: 'firewood', label: 'Support Timber', qtyPerCycle: 1 }],
    activeTaskLabel: 'Extracting Iron Ore, Coal & Stone in Echo Cave',
    supplierTaskLabel: null,
  },
  yakBarn: {
    primaryRole: 'rancher',
    supplierRole: 'farmer',
    outputItemId: 'snowTurnip',
    outputLabel: 'Alpine Produce',
    baseWageFc: 12,
    baseGrossRevenueFc: 42,
    inputs: [{ itemId: 'wheatSheaf', label: 'Winter Feed', qtyPerCycle: 1 }],
    activeTaskLabel: 'Tending cold-hardy crops & alpine livestock',
    supplierTaskLabel: 'Growing winter fodder for Yak Barn',
  },
  cheeseCellar: {
    primaryRole: 'rancher',
    supplierRole: null,
    outputItemId: 'mushroomSoup',
    outputLabel: 'Cellar Provisions',
    baseWageFc: 13,
    baseGrossRevenueFc: 44,
    inputs: [{ itemId: 'snowTurnip', label: 'Root Stock', qtyPerCycle: 2 }],
    activeTaskLabel: 'Aging cellar provisions & alpine broths',
    supplierTaskLabel: null,
  },
  fishingPier: {
    primaryRole: 'angler',
    supplierRole: null,
    outputItemId: 'lakeTrout',
    outputLabel: 'Fresh Lake Trout',
    baseWageFc: 11,
    baseGrossRevenueFc: 40,
    inputs: [],
    activeTaskLabel: 'Ice-fishing Lake Trout & Frost Carp year-round',
    supplierTaskLabel: null,
  },
  tradePost: {
    primaryRole: 'citizen',
    supplierRole: null,
    outputItemId: 'fishStew',
    outputLabel: 'Market Exchange',
    baseWageFc: 13,
    baseGrossRevenueFc: 48,
    inputs: [{ itemId: 'firewood', label: 'Stall Fuel', qtyPerCycle: 1 }],
    activeTaskLabel: 'Buying Tier-1 raw goods & stocking town market',
    supplierTaskLabel: null,
  },
};

export interface BusinessLedgerState {
  readonly buildingId: string;
  readonly playerOwned: boolean;
  readonly vaultCoinsFc: number;
  readonly loanDebtFc: number;
  readonly missedPaydays: number;
  readonly wageMarkupPct: number; // -20 .. +60
  readonly claimableProfitFc: number;
  readonly lastNetProfitFc: number;
  readonly stockpile: Readonly<Partial<Record<GameIconKey, number>>>;
  readonly firedNpcIds: readonly string[];
}

export interface MunicipalCreditReport {
  readonly score: number; // 300..900
  readonly rating: 'AAA Prime' | 'AA Solid' | 'B Strained' | 'C Junk';
  readonly maxLoanLimitFc: number;
  readonly loanDebtFc: number;
  readonly availableCreditFc: number;
  readonly interestRatePct: number;
  readonly alertHeadline: string | null;
  readonly policyRecommendations: readonly string[];
}

interface StoredTreasuryCredit {
  readonly loanDebtFc: number;
  readonly missedPayments: number;
  readonly onTimePayments: number;
}

function defaultStockpileForBuilding(
  spriteKey: TownBuildingSpriteKey
): Partial<Record<GameIconKey, number>> {
  const spec = BUSINESS_PRODUCTION_SPECS[spriteKey];

  if (spec === undefined) {
    return {};
  }

  const out: Partial<Record<GameIconKey, number>> = {};

  for (let i = 0; i < spec.inputs.length; i += 1) {
    const req = spec.inputs[i];

    out[req.itemId] = req.qtyPerCycle * 3;
  }

  return out;
}

export interface RestockBusinessResult {
  readonly nextLedger: BusinessLedgerState;
  readonly payoutFc: number;
}

export interface ClaimProfitResult {
  readonly claimedFc: number;
  readonly nextLedger: BusinessLedgerState;
}

function finiteOr(value: number | undefined, fallback: number): number {
  return value !== undefined && Number.isFinite(value) ? value : fallback;
}

export function loadBusinessLedger(
  building: StoredValleyBuilding
): BusinessLedgerState {
  const raw = sessionStorage.getString(`${BIZ_LEDGER_PREFIX}${building.id}`);

  if (raw !== undefined) {
    try {
      // SAFETY: Data at BIZ_LEDGER_PREFIX is exclusively serialized by saveBusinessLedger in this module.
      const parsed = JSON.parse(raw) as Partial<BusinessLedgerState>;

      return {
        buildingId: building.id,
        playerOwned: parsed.playerOwned === true,
        vaultCoinsFc: finiteOr(parsed.vaultCoinsFc, 85),
        loanDebtFc: finiteOr(parsed.loanDebtFc, 0),
        missedPaydays: finiteOr(parsed.missedPaydays, 0),
        wageMarkupPct: finiteOr(parsed.wageMarkupPct, 0),
        claimableProfitFc: finiteOr(parsed.claimableProfitFc, 0),
        lastNetProfitFc: finiteOr(parsed.lastNetProfitFc, 0),
        stockpile:
          parsed.stockpile !== undefined
            ? parsed.stockpile
            : defaultStockpileForBuilding(building.spriteKey),
        firedNpcIds: Array.isArray(parsed.firedNpcIds)
          ? [...parsed.firedNpcIds]
          : [],
      };
    } catch {
      // Fall through to fresh ledger
    }
  }

  return {
    buildingId: building.id,
    playerOwned: false,
    vaultCoinsFc: 85,
    loanDebtFc: 0,
    missedPaydays: 0,
    wageMarkupPct: 0,
    claimableProfitFc: 0,
    lastNetProfitFc: 0,
    stockpile: defaultStockpileForBuilding(building.spriteKey),
    firedNpcIds: [],
  };
}

export function saveBusinessLedger(state: BusinessLedgerState): void {
  sessionStorage.set(
    `${BIZ_LEDGER_PREFIX}${state.buildingId}`,
    JSON.stringify(state)
  );
}

export function markBusinessPlayerOwned(
  building: StoredValleyBuilding
): BusinessLedgerState {
  const prev = loadBusinessLedger(building);

  const next: BusinessLedgerState = {
    ...prev,
    playerOwned: true,
    vaultCoinsFc: Math.max(prev.vaultCoinsFc, 100),
  };

  saveBusinessLedger(next);

  return next;
}

export function updateBusinessWageMarkup(
  building: StoredValleyBuilding,
  nextMarkupPct: number
): BusinessLedgerState {
  const prev = loadBusinessLedger(building);

  if (!prev.playerOwned && !building.id.startsWith('player_biz_')) {
    return prev;
  }

  const clamped = Math.max(
    -20,
    Math.min(60, Math.round(nextMarkupPct / 10) * 10)
  );

  const next: BusinessLedgerState = {
    ...prev,
    wageMarkupPct: clamped,
  };

  saveBusinessLedger(next);

  return next;
}

export function restockBusinessRawMaterial(
  building: StoredValleyBuilding,
  itemId: GameIconKey,
  qty: number
): RestockBusinessResult {
  const prev = loadBusinessLedger(building);
  const spec = getEconomyItem(itemId);

  const unitVal =
    spec !== null ? Math.max(2, getLiveItemSellPrice(itemId)) : 6;

  const cleanQty = Math.max(1, Math.round(qty));
  const payoutFc = unitVal * cleanQty;
  const currentQty = prev.stockpile[itemId] ?? 0;

  const nextLedger: BusinessLedgerState = {
    ...prev,
    stockpile: {
      ...prev.stockpile,
      [itemId]: currentQty + cleanQty,
    },
  };

  saveBusinessLedger(nextLedger);

  return { nextLedger, payoutFc };
}

export function sackBusinessWorker(
  building: StoredValleyBuilding,
  villagerId: string
): BusinessLedgerState {
  const prev = loadBusinessLedger(building);

  if (!prev.playerOwned && !building.id.startsWith('player_biz_')) {
    return prev;
  }

  if (prev.firedNpcIds.includes(villagerId)) {
    return prev;
  }

  const next: BusinessLedgerState = {
    ...prev,
    firedNpcIds: [...prev.firedNpcIds, villagerId],
  };

  saveBusinessLedger(next);

  return next;
}

export function claimBusinessPassiveProfit(
  building: StoredValleyBuilding
): ClaimProfitResult {
  const prev = loadBusinessLedger(building);
  const claimedFc = Math.max(0, Math.floor(prev.claimableProfitFc));

  if (claimedFc <= 0) {
    return { claimedFc: 0, nextLedger: prev };
  }

  const nextLedger: BusinessLedgerState = {
    ...prev,
    claimableProfitFc: 0,
  };

  saveBusinessLedger(nextLedger);

  return { claimedFc, nextLedger };
}

export function hasRequiredRawMaterials(
  building: StoredValleyBuilding,
  ledger: BusinessLedgerState
): boolean {
  const spec = BUSINESS_PRODUCTION_SPECS[building.spriteKey];

  if (spec === undefined || spec.inputs.length === 0) {
    return true;
  }

  for (let i = 0; i < spec.inputs.length; i += 1) {
    const req = spec.inputs[i];

    if ((ledger.stockpile[req.itemId] ?? 0) < req.qtyPerCycle) {
      return false;
    }
  }

  return true;
}

export interface PlayerWageOffer {
  readonly tier: 'COMPETITIVE' | 'DEFAULT' | 'BELOW_MARKET';
  readonly tierLabel: string;
  readonly markupPct: number;
  readonly wagePerCycleFc: number;
  readonly reason: string;
}

/**
 * Computes the wage offered to the Player at a business based on who owns it:
 * - Player-owned: uses the player's custom `wageMarkupPct`.
 * - NPC-owned: driven by the owner's ambition & persona (Competitive, Default, or Less).
 */
export function computeOfferedPlayerWage(
  building: StoredValleyBuilding,
  ownerVillager: TownVillagerProfile | null,
  ledger: BusinessLedgerState
): PlayerWageOffer | null {
  const spec = BUSINESS_PRODUCTION_SPECS[building.spriteKey];

  if (spec === undefined) {
    return null;
  }

  let markupPct = ledger.wageMarkupPct;
  let reason = 'Owner-set custom wage';

  if (!ledger.playerOwned && ownerVillager !== null) {
    if (
      ownerVillager.ambitionDrive === 'MAYOR_ASPIRANT' ||
      ownerVillager.archetype === 'Mayor Contender' ||
      ownerVillager.archetype === 'Community Artisan'
    ) {
      markupPct = 20;
      reason = `${ownerVillager.name} pays competitive wages to win citizen loyalty`;
    } else if (
      ownerVillager.ambitionDrive === 'RUTHLESS_WEALTH' ||
      ownerVillager.archetype === 'Ruthless Profiteer' ||
      ownerVillager.archetype === 'Frugal Saver'
    ) {
      markupPct = -15;
      reason = `${ownerVillager.name} cuts labor costs to maximize profit margins`;
    } else if (ownerVillager.archetype === 'Ambitious Entrepreneur') {
      markupPct = 10;
      reason = `${ownerVillager.name} offers above-market pay to attract talent`;
    } else {
      markupPct = 0;
      reason = `${ownerVillager.name} pays the standard valley rate`;
    }
  }

  const wagePerCycleFc = Math.max(
    6,
    Math.round(spec.baseWageFc * (1 + markupPct / 100))
  );

  const tier: PlayerWageOffer['tier'] =
    markupPct >= 10
      ? 'COMPETITIVE'
      : markupPct <= -10
        ? 'BELOW_MARKET'
        : 'DEFAULT';

  const tierLabel =
    tier === 'COMPETITIVE'
      ? `Competitive (+${markupPct}%)`
      : tier === 'BELOW_MARKET'
        ? `Below Market (${markupPct}%)`
        : 'Default Market';

  return {
    tier,
    tierLabel,
    markupPct,
    wagePerCycleFc,
    reason,
  };
}

export function describeWorkerLiveTask(
  building: StoredValleyBuilding,
  workerRole: VillagerRoleKey,
  ledger: BusinessLedgerState
): string {
  const spec = BUSINESS_PRODUCTION_SPECS[building.spriteKey];

  if (spec === undefined) {
    return `${VILLAGER_ROLE_LABEL[workerRole]} on duty`;
  }

  if (spec.supplierRole !== null && workerRole === spec.supplierRole) {
    return (
      spec.supplierTaskLabel ??
      `Gathering raw materials for ${VALLEY_BUILDING_LABELS[building.spriteKey]}`
    );
  }

  if (!hasRequiredRawMaterials(building, ledger)) {
    const missing = spec.inputs.find(
      (req) => (ledger.stockpile[req.itemId] ?? 0) < req.qtyPerCycle
    );

    return missing !== undefined
      ? `Paused — waiting for ${missing.label} restock`
      : 'Paused — waiting for raw materials';
  }

  return spec.activeTaskLabel;
}

function loadStoredTreasuryCredit(): StoredTreasuryCredit {
  const raw = sessionStorage.getString(TREASURY_CREDIT_KEY);

  if (raw !== undefined) {
    try {
      // SAFETY: Data at TREASURY_CREDIT_KEY is exclusively serialized by saveStoredTreasuryCredit in this module.
      const parsed = JSON.parse(raw) as Partial<StoredTreasuryCredit>;

      return {
        loanDebtFc: finiteOr(parsed.loanDebtFc, 0),
        missedPayments: finiteOr(parsed.missedPayments, 0),
        onTimePayments: finiteOr(parsed.onTimePayments, 2),
      };
    } catch {
      // Fallback below
    }
  }

  return { loanDebtFc: 0, missedPayments: 0, onTimePayments: 2 };
}

function saveStoredTreasuryCredit(data: StoredTreasuryCredit): void {
  sessionStorage.set(TREASURY_CREDIT_KEY, JSON.stringify(data));
}

/**
 * Specialized Municipal Credit Score (300..900) for the Town Treasury.
 * Valley Bank holds unlimited lending liquidity, strictly gated by this score.
 */
export function computeMunicipalTreasuryCredit(
  gov: TownGovernanceState,
  season: Season,
  economyBuildingCount: number
): MunicipalCreditReport {
  const stored = loadStoredTreasuryCredit();
  const armyBudget = computeArmyTreasuryBudget(gov.warband, gov.townTreasuryFc);
  const dynamicRates = getActiveDynamicBankRates();

  const reservePts = Math.min(240, Math.round(gov.townTreasuryFc * 0.35));
  const taxBasePts = Math.min(180, economyBuildingCount * 15);
  const historyPts = Math.min(140, stored.onTimePayments * 18);
  const debtPenalty = Math.min(220, Math.round(stored.loanDebtFc * 0.22));
  const missPenalty = stored.missedPayments * 55;

  const armyStrainPenalty =
    armyBudget.status === 'DEFICIT'
      ? 65
      : armyBudget.status === 'STRAINED'
        ? 25
        : 0;

  const score = Math.max(
    300,
    Math.min(
      900,
      390 +
        reservePts +
        taxBasePts +
        historyPts -
        debtPenalty -
        missPenalty -
        armyStrainPenalty
    )
  );

  const rating: MunicipalCreditReport['rating'] =
    score >= 760
      ? 'AAA Prime'
      : score >= 640
        ? 'AA Solid'
        : score >= 520
          ? 'B Strained'
          : 'C Junk';

  const maxLoanLimitFc =
    score >= 760
      ? 7200
      : score >= 640
        ? 4200
        : score >= 520
          ? 2100
          : 750;

  const availableCreditFc = Math.max(0, maxLoanLimitFc - stored.loanDebtFc);

  const spread =
    score >= 760 ? -1.5 : score >= 640 ? 0 : score >= 520 ? 2.5 : 5.5;

  const interestRatePct = Math.max(
    3.5,
    Math.min(22, Math.round((dynamicRates.baseLoanAprPct + spread) * 10) / 10)
  );

  const recommendations: string[] = [];

  if (gov.taxRatePct < 10) {
    recommendations.push(
      `Raise Business Tax from ${gov.taxRatePct}% to 10–11% to boost recurring Treasury cashflow.`
    );
  }

  if (season === 'WINTER' && gov.winterPolicy === 'FULL_CUSHION') {
    recommendations.push(
      'Switch Winter Decree from Full Cushion to Essentials Only to reduce Treasury drain.'
    );
  }

  if (economyBuildingCount < 12) {
    recommendations.push(
      'Build revenue-producing Utility businesses (Bakery, Blacksmith, Minehead) to widen tax base.'
    );
  }

  recommendations.push(
    'Launch a Rival Town Raid to collect 20% Treasury War Tribute.'
  );

  const needsAlert =
    stored.loanDebtFc > 0 ||
    armyBudget.status === 'DEFICIT' ||
    gov.townTreasuryFc < 150;

  const alertHeadline = needsAlert
    ? stored.loanDebtFc > 0
      ? `Treasury owes ${stored.loanDebtFc} FC to Valley Bank (${interestRatePct}% APR). Take policy action to restore cashflow!`
      : `Low Treasury (${gov.townTreasuryFc} FC) — Barracks payroll may trigger an automatic Bank loan.`
    : null;

  return {
    score,
    rating,
    maxLoanLimitFc,
    loanDebtFc: stored.loanDebtFc,
    availableCreditFc,
    interestRatePct,
    alertHeadline,
    policyRecommendations: recommendations.slice(0, 3),
  };
}

export interface PaydayCycleExecutionResult {
  readonly ran: boolean;
  readonly totalBusinessesProcessed: number;
  readonly totalPlayerPassiveProfitFc: number;
  readonly autoPaidPlayerFc: number;
  readonly totalTaxCollectedFc: number;
  readonly treasuryBorrowedFc: number;
  readonly layoffBuildingLabels: readonly string[];
  readonly nextGovernance: TownGovernanceState;
  readonly summaryHeadline: string;
}

export const MAYOR_PAYDAY_SALARY_FC = 56;

export function loadLastPaydayAtMs(): number {
  return sessionStorage.getNumber(LAST_PAYDAY_MS_KEY) ?? 0;
}

/**
 * Executes one 6-hour closed-loop Payday Cycle across all town businesses & Barracks:
 * 1. Consumes raw materials (zero thin-air crafting!) — with year-round community supply floor
 *    when in-house Tier-1 suppliers or market caravans deliver baseline stock.
 * 2. Pays Town Tax -> Worker Wages -> Player Passive Profit.
 * 3. On 2 consecutive missed paydays: auto-borrows from Valley Bank (credit-gated); if denied, lays off staff.
 * 4. Auto-deducts Barracks pay from Town Treasury; if Treasury is short, auto-borrows via Municipal Credit Score!
 */
export function runTownSixHourPaydayCycle(input: {
  readonly buildings: readonly StoredValleyBuilding[];
  readonly governance: TownGovernanceState;
  readonly season: Season;
  readonly economyBuildingCount: number;
  readonly forceRun?: boolean;
  readonly nowMs?: number;
}): PaydayCycleExecutionResult {
  const nowMs = input.nowMs ?? Date.now();
  const lastAt = loadLastPaydayAtMs();

  if (!input.forceRun && lastAt > 0 && nowMs - lastAt < PAYDAY_CYCLE_MS) {
    return {
      ran: false,
      totalBusinessesProcessed: 0,
      totalPlayerPassiveProfitFc: 0,
      autoPaidPlayerFc: 0,
      totalTaxCollectedFc: 0,
      treasuryBorrowedFc: 0,
      layoffBuildingLabels: [],
      nextGovernance: input.governance,
      summaryHeadline: '',
    };
  }

  sessionStorage.set(LAST_PAYDAY_MS_KEY, nowMs);

  const winterDemandMult = input.season === 'WINTER' ? 1.2 : 1.0;

  let totalBusinessesProcessed = 0;
  let totalPlayerPassiveProfitFc = 0;
  let totalTaxCollectedFc = 0;
  const layoffBuildingLabels: string[] = [];

  for (let i = 0; i < input.buildings.length; i += 1) {
    const b = input.buildings[i];
    const spec = BUSINESS_PRODUCTION_SPECS[b.spriteKey];

    if (spec === undefined) {
      continue;
    }

    totalBusinessesProcessed += 1;
    const prev = loadBusinessLedger(b);

    // Year-round community supply floor: in-house supplier or market caravan restocks baseline raw materials
    const nextStockpile: Partial<Record<GameIconKey, number>> = {
      ...prev.stockpile,
    };

    for (let r = 0; r < spec.inputs.length; r += 1) {
      const req = spec.inputs[r];
      const existing = nextStockpile[req.itemId] ?? 0;

      // In-house Tier-1 supplier (e.g. Blacksmith's Miner, Windmill's Farmer) adds +qtyPerCycle
      if (spec.supplierRole !== null) {
        nextStockpile[req.itemId] = existing + req.qtyPerCycle;
      } else if (existing === 0) {
        // Community resource floor guarantees at least 1 unit via Ice-Fishing/Cave/Caravan even in Winter
        nextStockpile[req.itemId] = 1;
      }
    }

    const canProduce = spec.inputs.every(
      (req) => (nextStockpile[req.itemId] ?? 0) >= req.qtyPerCycle
    );

    let grossRev = 0;
    let rawMaterialCost = 0;

    if (canProduce) {
      for (let r = 0; r < spec.inputs.length; r += 1) {
        const req = spec.inputs[r];

        nextStockpile[req.itemId] = Math.max(
          0,
          (nextStockpile[req.itemId] ?? 0) - req.qtyPerCycle
        );

        const itemSpec = getEconomyItem(req.itemId);

        const unitCost =
          itemSpec !== null
            ? Math.max(2, Math.round(getLiveItemSellPrice(req.itemId) * 0.5))
            : 3;

        rawMaterialCost += unitCost * req.qtyPerCycle;
      }

      grossRev = Math.round(spec.baseGrossRevenueFc * winterDemandMult);
    }

    const desiredTaxFc = Math.round((grossRev * input.governance.taxRatePct) / 100);
    const availableBeforeTax = prev.vaultCoinsFc + grossRev;
    const taxFc = Math.min(availableBeforeTax, Math.max(0, desiredTaxFc));
    totalTaxCollectedFc += taxFc;

    const wageMult = Math.max(0.8, 1 + prev.wageMarkupPct / 100);
    const totalPayrollFc = Math.round(spec.baseWageFc * 2 * wageMult);

    let vault = Math.max(0, availableBeforeTax - taxFc - rawMaterialCost);
    let loanDebt = prev.loanDebtFc;
    let missedPaydays = prev.missedPaydays;
    let firedNpcIds = prev.firedNpcIds;

    if (vault >= totalPayrollFc) {
      vault -= totalPayrollFc;
      missedPaydays = 0;
    } else {
      // Unprofitable businesses NEVER auto-layoff workers; shortfall is settled from owner balance on the server
      vault = Math.max(0, vault - totalPayrollFc);
      missedPaydays += 1;
    }

    // Service business debt when profitable
    if (loanDebt > 0 && vault > totalPayrollFc * 1.5) {
      const repay = Math.min(loanDebt, Math.floor(vault * 0.25));

      vault -= repay;
      loanDebt -= repay;
    }

    const netProfit = grossRev - taxFc - rawMaterialCost - totalPayrollFc;

    // Pay player business profits automatically into personal wallet (zero manual claiming)
    if (prev.playerOwned && netProfit > 0) {
      totalPlayerPassiveProfitFc += netProfit;
      vault = Math.max(40, vault - netProfit);
    }

    saveBusinessLedger({
      ...prev,
      vaultCoinsFc: Math.max(0, Math.round(vault)),
      loanDebtFc: Math.max(0, Math.round(loanDebt)),
      missedPaydays,
      claimableProfitFc: 0,
      lastNetProfitFc: Math.round(netProfit),
      stockpile: nextStockpile,
      firedNpcIds,
    });
  }

  // Town Treasury: collect taxes, deduct 6h Barracks payroll, auto-borrow from Valley Bank if short
  const armyBudget = computeArmyTreasuryBudget(
    input.governance.warband,
    input.governance.townTreasuryFc
  );

  const sixHourBarracksPay = Math.round(armyBudget.allocatedBudgetFc / 4);
  let nextTreasury = input.governance.townTreasuryFc + totalTaxCollectedFc;
  let treasuryBorrowedFc = 0;
  const storedCred = loadStoredTreasuryCredit();
  let nextDebt = storedCred.loanDebtFc;
  let nextMissed = storedCred.missedPayments;
  let nextOnTime = storedCred.onTimePayments;

  if (nextTreasury >= sixHourBarracksPay) {
    nextTreasury -= sixHourBarracksPay;
    nextOnTime += 1;

    if (nextDebt > 0 && nextTreasury > 180) {
      const repay = Math.min(nextDebt, Math.floor(nextTreasury * 0.25));

      nextTreasury -= repay;
      nextDebt -= repay;
    }
  } else {
    const muniReport = computeMunicipalTreasuryCredit(
      input.governance,
      input.season,
      input.economyBuildingCount
    );

    const deficit = sixHourBarracksPay - nextTreasury + 40;

    if (muniReport.availableCreditFc >= deficit) {
      const interest = Math.ceil((deficit * muniReport.interestRatePct) / 100);

      treasuryBorrowedFc = deficit;
      nextDebt += deficit + interest;
      nextTreasury = Math.max(0, nextTreasury + deficit - sixHourBarracksPay);
    } else {
      nextTreasury = 0;
      nextMissed += 1;
    }
  }

  // Offline display mirror: reflect the Treasury outflow only. The real Mayor salary
  // is paid by the server (the ledger); the client never grants itself coins (AGENTS §5.9).
  const mayorSalaryPaidFc = Math.min(
    Math.max(0, Math.round(nextTreasury)),
    MAYOR_PAYDAY_SALARY_FC
  );

  const autoPaidPlayerFc = totalPlayerPassiveProfitFc;

  if (mayorSalaryPaidFc > 0) {
    nextTreasury -= mayorSalaryPaidFc;
  }

  saveStoredTreasuryCredit({
    loanDebtFc: nextDebt,
    missedPayments: nextMissed,
    onTimePayments: nextOnTime,
  });

  const nextGovernance: TownGovernanceState = {
    ...input.governance,
    townTreasuryFc: Math.max(0, Math.round(nextTreasury)),
  };

  const summaryHeadline =
    treasuryBorrowedFc > 0
      ? `20m Payday: Treasury borrowed ${treasuryBorrowedFc} FC from Valley Bank to pay Barracks! Check Town Hall alerts.`
      : layoffBuildingLabels.length > 0
        ? `20m Payday: ${layoffBuildingLabels[0]} missed 2 paydays and laid off staff.`
        : autoPaidPlayerFc > 0
          ? `20m Payday: +${autoPaidPlayerFc} FC paid automatically to your wallet!`
          : `20m Payday complete: ${totalBusinessesProcessed} businesses paid staff (+${totalTaxCollectedFc} FC tax to Treasury).`;

  return {
    ran: true,
    totalBusinessesProcessed,
    totalPlayerPassiveProfitFc,
    autoPaidPlayerFc,
    totalTaxCollectedFc,
    treasuryBorrowedFc,
    layoffBuildingLabels,
    nextGovernance,
    summaryHeadline,
  };
}
