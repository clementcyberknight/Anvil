# Design Document

## Anvil Initial Spec (v1 Shippable Client)

## Introduction

## Overview

This design closes the gap between the existing Anvil client and a shippable v1 in which all five core loops — Explore, Gather, Produce, Trade, Expand — are minimally complete and end-to-end playable. It is a gap-fill design over the real codebase, not a rewrite:

- Routes: `src/app/` (`index.tsx`, `onboarding.tsx`, `start-town.tsx`, `_layout.tsx`).
- Presentation: 19 components in `src/components/town/` (Skia canvas, HUD, modals, panels) plus `wood-theme.ts`.
- Domain: 23 modules in `src/game/` (economy engine, pathfinding, valley zones, town DB, atlases, sim).
- Platform: `src/lib/anvil-live-sync.ts` (~3,900 lines, the transport contract), `storage.ts` (MMKV), `sui-wallet.ts`.

The server is an external contract: one multiplexed WebSocket, server-authoritative economy, no REST. All engineering constraints from `.kiro/steering/engineering-brief.md` apply (Expo SDK 58, React Compiler ON, Reanimated 4 worklets, one Skia canvas with `Atlas`/`RSXform` batching, FlashList, MMKV/SQLite/SecureStore split, integer FC, 60fps budget on mid-tier Android).

## Goals

1. Complete the five loops with the existing client/server contract (`AnvilMultiplexedSyncClient` methods: `sendHarvestNode`, `postInterTownOrder`, `fulfillInterTownOrder`, election streams, economy snapshot frames).
2. Make the hostile-input boundary (wire envelope), the offline path (outbox/replay), and the economy transforms (craft, placement, pathfinding) provably correct via property-based tests with injected seams.
3. Keep `anvil-live-sync.ts` from growing: all new sync logic goes into `src/lib/sync/*` modules with narrow, typed interfaces, and the big client is refactored to delegate to them.

## Non-Goals

- No server-side changes (taxation, escrow, loot rolls, AI Mayor, election outcomes are contracts).
- No balance changes to `config/` (sign-off required, `bun run test:economy` is the gate).
- No new building kinds, biomes, or gameplay systems beyond completing the loops.

---

## Architecture

### Layering

```
+--------------------------------------------------------------+
| src/app/            routes: index, market, (existing flows)  |
+--------------------------------------------------------------+
| src/components/     town-world-screen, order-book-panel,    |
|                     citizen-requests-panel, building cards   |
+--------------------------------------------------------------+
| src/game/           PURE domain: economy-engine,            |
|                     building-placement, route-planner,       |
|                     state-reducer (frame application)        |
+--------------------------------------------------------------+
| src/lib/sync/       wire-decode, outbox-reconcile, replay,   |
|                     economy-mirror  (narrow typed seams)     |
+--------------------------------------------------------------+
| src/lib/anvil-live-sync.ts   transport shell, one socket     |
+--------------------------------------------------------------+
| storage: MMKV (hot) | SQLite (relational) | SecureStore      |
+--------------------------------------------------------------+
```

The rule from the brief holds: if a piece needs a screen, a socket, and a database, it is three files. Pure rules in `src/game/`, transport in `src/lib/sync/`, presentation in `src/components/`, one route per screen in `src/app/`.

### Data Flow (steady state)

```
Player intent (tap/gesture)
  -> optimistic action dispatched to reducer (MMKV-committed pouch state, 0ms)
  -> OutboxCommandEntry { cmdId } enqueued (MMKV, idempotent)
  -> AnvilMultiplexedSyncClient.sendHarvestNode / postInterTownOrder / ...
Server frame
  -> socket.onmessage -> decodeWireFrame (validated or dropped)
  -> reduceClientState({ FRAME }) -> ledger.markApplied(cmdId)
  -> batched projection -> React UI (list rows) / Skia (map, sprites)
Reconnect
  -> openSocket with ?lastSeq=loadLastTownSeq(townId)
  -> framesToApply(lastSeq, ring) -> reducer (no reload)
  -> outbox flush: dispatch pending, retire on ack
```

Nothing per-frame crosses into React: camera and hero motion live in shared values and the Skia frame callback; frames arrive as discrete events.

---

## Components and Interfaces

### Component: Wire Envelope Decoder — `src/lib/sync/wire-decode.ts` (new)

The current `handleRawFrame` does `JSON.parse(rawText) as WireEnvelope` and then defensively reads fields (`env.qty ?? 1`, `env.bonusCoins ?? 0`). That cast is exactly the pattern §5.2 forbids, and the defaults silently accept malformed frames.

Extract a pure, total validator:

```ts
// src/lib/sync/wire-decode.ts
export type DecodedFrame =
  | { kind: 'HARVEST_RESULT'; nodeId: string; itemId: GameIconKey; qty: number;
      bonusCoins: number; readyAtMs: number; cmdId: string }
  | { kind: 'ECONOMY_SNAPSHOT'; prices: ReadonlyMap<GameIconKey, number>;
      season: Season; priceMultiplier: 1 | 2 }
  | { kind: 'SEASON_STATE'; season: Season }
  | { kind: 'ORDERBOOK_PAGE'; orders: readonly InterTownMarketOrder[] }
  // ... one variant per envelope kind the client actually consumes

export function decodeWireFrame(raw: string): DecodedFrame | null;
```

Contract: for any input string, returns either a fully populated concrete variant or `null`. Never throws, never partially applies. All numeric guards (`Number.isInteger`, `qty >= 0`, `bonusCoins >= 0`), enum narrowing, and field presence checks live here, once. `handleRawFrame` in `anvil-live-sync.ts` becomes a thin dispatcher over `DecodedFrame` variants; the ~60 interface payload shapes it currently reads inline migrate into discriminated-union variants incrementally (harvest, economy, season, orderbook first — the frames the five loops need).

### Component: Outbox Reconciler — `src/lib/sync/outbox-reconcile.ts` (new)

The current outbox (`enqueueOutboxCommand`, `acknowledgeOutboxCommand`, `saveOutboxQueue` over MMKV) queues and retires, but "applied at most once" is not enforced anywhere: a duplicate `HARVEST_RESULT` frame with the same `cmdId` would re-apply the reward.

```ts
// src/lib/sync/outbox-reconcile.ts
export interface AppliedLedger {
  /** cmdIds whose server effect has been applied to the mirror, capped (LRU, 512). */
  isApplied(cmdId: string): boolean;
  markApplied(cmdId: string): void;
}

export interface ReconcileResult {
  readonly nextPouch: InventoryCounts;
  readonly applied: boolean; // false when cmdId already retired
}

export function applyAcknowledgement(
  pouch: InventoryCounts,
  frame: DecodedFrame & { kind: 'HARVEST_RESULT' },
  ledger: AppliedLedger
): ReconcileResult;
```

The ledger is persisted in MMKV under a versioned key (`anvil.outbox.applied.v1`) so idempotency survives restarts. `dispatchOptimisticCommand` and the ack path in `anvil-live-sync.ts` delegate to these functions; the file shrinks or stays flat.

### Component: Delta Replay — `src/lib/sync/replay.ts` (new)

Sequenced-frame replay is currently interleaved with socket bookkeeping. Extract the pure decision:

```ts
// src/lib/sync/replay.ts
export function framesToApply(
  lastSeq: number,
  pendingFrames: readonly SequencedFrame[]
): readonly SequencedFrame[];
// returns frames with seq > lastSeq, strictly ascending, deduped by seq
```

The reconnect path (`?lastSeq=<n>`) uses this against the server's ring replay, and the client-side stream queue (`loadStreamQueue`/`appendToStreamQueue`) uses it before flushing.

### Component: Economy Mirror Reducer — `src/game/state-reducer.ts` (new)

One pure function that folds validated frames and local optimistic actions into the next client state. This is the piece every property test drives:

```ts
// src/game/state-reducer.ts
export interface ClientGameState {
  readonly pouch: InventoryCounts;        // optimistic + acked (integer only)
  readonly buildings: readonly BuildingEntity[];
  readonly occupancy: Uint8Array;          // walkability grid
  readonly season: Season;
  readonly displayedPrices: ReadonlyMap<GameIconKey, number>;
  readonly pendingRequests: readonly CitizenRequest[];
}

export type ClientAction =
  | { type: 'HARVEST_INTENT'; nodeId: string; cmdId: string }
  | { type: 'FRAME'; frame: DecodedFrame }
  | { type: 'PLACE_BUILDING'; building: BuildingEntity }
  | { type: 'MOVE_BUILDING'; buildingId: string; to: TileCoord }
  | { type: 'UPGRADE_BUILDING'; buildingId: string }
  | { type: 'FULFILL_REQUEST'; requestId: string };

export function reduceClientState(
  state: ClientGameState,
  action: ClientAction
): ClientGameState;
```

The reducer is the only writer of `ClientGameState`. The React layer subscribes to a batched projection of it (one store instance created in a provider, flushed on microtask, never per frame); the Skia canvas reads the flat `occupancy` buffer and NPC position buffers directly.

### Component: Route Planner — `src/game/route-planner.ts` (new, wraps existing A*)

The existing `findWalkPath` is zero-allocation A* with `MAX_SEARCH_STEPS = 750` and best-effort semantics: when the goal is unreachable it returns the *closest reachable* tile, never a failure. That is good hero UX but cannot satisfy "report failure when no route exists" (Requirement 5.3 / P1). Also, 750 steps is below `MAP_TOTAL_TILES`, so completeness is not guaranteed for far goals even when a route exists.

```ts
// src/game/route-planner.ts
export type RoutePlan =
  | { status: 'ROUTE'; destination: TileCoord; steps: number }
  | { status: 'UNREACHABLE' };

export function planRoute(
  start: TileCoord,
  goal: TileCoord,
  season: Season,
  occupancy: Uint8Array
): RoutePlan;
```

Implementation reuses the pre-allocated buffers from `pathfinding.ts` but exhausts the open set (no artificial step cap — the buffers are already sized to `MAP_TOTAL_TILES`, so exhaustion is memory-safe) and detects no-route by open-set exhaustion with zero visited-goal closure. `findWalkPath` remains as the clamped fallback for hero taps; `planRoute` is what NPC re-pathing (5.2) and reachability checks (1.2) call.

### Component: Building Placement — `src/game/building-placement.ts` (new)

Consolidates the scattered predicates (`canPlaceBuildingOnBlock`, `isBlockOverlappingLake`, `isBlockOccupiedByBuilding`, `isTileBlockedForLandEdit` in `valley-zones.ts`) into one pure module:

```ts
// src/game/building-placement.ts
export interface PlacementCheck {
  readonly ok: boolean;
  readonly reason: 'CLEAR' | 'OVERLAPS_BUILDING' | 'WATER' | 'BLOCKED_TERRAIN' | 'OUT_OF_BOUNDS';
}

export function checkPlacement(
  candidate: BuildingFootprint,
  buildings: readonly BuildingEntity[],
  occupancy: Uint8Array
): PlacementCheck;

export function applyPlacementToGrid(
  occupancy: Uint8Array,
  footprint: BuildingFootprint
): Uint8Array; // returns a NEW grid; diff confined to footprint
```

The UI calls `checkPlacement` before the optimistic commit; `reduceClientState` uses `applyPlacementToGrid` for the grid rebuild. Move = remove old footprint + apply new (diff confined to the union); upgrade leaves the grid untouched.

### Component: Presentation Additions — `src/components/town/` + `src/app/` (new screens/panels)

- `order-book-panel.tsx` — FlashList of `InterTownMarketOrder`, four-state handling, offline queue affordance. Backed by a new route `src/app/market.tsx` (stack screen, native header; order composition uses a native form sheet via `presentation: 'formSheet'`).
- `citizen-requests-panel.tsx` — FlashList of `CitizenRequest`s with fulfill action (deduct via reducer, submit through sync client, show server reward on ack).
- `building-focus-card.tsx` gains a craft tab (`canCraftRecipe`/`applyCraftRecipe` wired to the reducer, ingredient rows, integer FC costs).
- Election tallies render inside the existing `town-hall-modal.tsx` from `ElectionSessionPayload` frames.
- All new lists use FlashList with stable `keyExtractor` and `getItemType`; all new screens are designed light/dark, both platforms, wood-theme for in-world chrome.

---

## Data Models

All models already exist and are kept; the design adds no parallel state.

- `InventoryCounts` (`src/game/types.ts`) — the Pouch. Reducer invariant: every field is a non-negative integer; `coins`/`treasury` integer FC.
- `BuildingEntity` — identity (`id`, `gx`, `gy`, `width`, `height`) is immutable across upgrade; only `tier` and presentation change.
- `ClientGameState` (new, above) — the single derived-state container; contents mirrored to SQLite (`town-db.ts`) for buildings/citizens/market cache, MMKV for hot counters and the applied-ledger.
- `DecodedFrame` (new) — the only shape untrusted data takes inside the client.
- `OutboxCommandEntry` — unchanged wire format, plus the applied-ledger key `anvil.outbox.applied.v1`.

Storage split per Requirement 9: MMKV (`createMMKV`) for counters/season flags/UI cache/session metadata and the applied ledger; `expo-sqlite` (WAL, batched transactions, off the first-render critical path) for town, map nodes, buildings, citizens, market cache, craft queues; `expo-secure-store` for wallet key, mnemonic, session token — nothing else.

---

## Error Handling

- **Malformed frames** (6.4): `decodeWireFrame` returns `null`; the frame is dropped and counted in a diagnostic; processing continues. No `try/catch` around downstream logic is needed because the union is fully validated at the boundary.
- **Offline** (6.3, 6.5, 4.4): every action enqueues; the order book keeps stale content; submissions show a queued affordance, never an error screen; cold-start offline hydrates from MMKV/SQLite and shows connection status, gating only server-dependent affordances (existing `server-connection-gate.tsx` pattern).
- **Placement** (5.1): rejection reasons from `PlacementCheck` surface as non-blocking toast-style floaters (wood-theme), not modals.
- **Unreachable route** (5.3): `planRoute` returns `UNREACHABLE`; NPC idles, hero gets the clamped best-effort walk so taps never feel dead.
- **Refresh failure** (10.2): stale content retained, non-blocking error with retry; loading state never renders as empty.
- **Integer money** (7.x): rounding exists only in the display formatter (`formatFc`); any fractional intermediate is resolved to integer before it reaches `InventoryCounts`.

---

## Performance Design

- One Skia canvas (`town-map-canvas.tsx`), `Atlas`/`RSXform` batched sprite draws; NPC positions in flat buffers updated by the frame callback, never per-NPC React views.
- `occupancy` (walkability `Uint8Array`) rebuilt only on place/move/land-edit via `applyPlacementToGrid`.
- Camera: shared values + `useAnimatedStyle`; clamp implemented as a worklet (`'worklet'` pure clamp) so bounds enforcement costs no RN-runtime work (Property 9).
- FlashList with stable keys for market, citizens, history; `recyclingKey` on row images.
- New components clean up every timer/subscription in `useEffect` returns (8.5).
- React Compiler ON: plain components, no hand memoization; no mutation of props/state in the reducer's consumers.

Verification floor for 8.1/8.3 is a release build on the slowest supported Android, profiled during camera gestures and list scroll with 300+ NPCs.

---

## Testing Strategy

Property-based testing with injected seams: Bun's test runner (already used by `economy-sim.test.ts`), a PBT library (e.g. `fast-check`) wired as a dev dependency with the reason "property-based test harness for P1–P10" — no runtime impact on the bundle. No `vi.mock`/`jest.mock`: every external dependency is an injected seam.

Seams:

- `FakeSocket` — implements the minimal `WebSocket` surface the sync client touches (`readyState`, `send`, `onmessage`, `onopen`, `onclose`); the test script drives it with generated frame sequences, duplicate acks, and disconnect/reconnect interleavings.
- `FrameGen` — generators for `DecodedFrame` variants plus a malformed-frame fuzz generator (truncated JSON, wrong-typed fields, negative quantities, unknown kinds, adversarial Unicode).
- `GridGen` — random occupancy grids (valid terrain, water, blocked clusters) and random tile pairs; a reference BFS computes true reachability.
- `PouchGen` — random valid `InventoryCounts` (non-negative integers); recipe set drawn from the real catalog in `economy-engine.ts`/`config/`.
- `LayoutGen` — random building layouts and candidate footprints (overlapping, on water, on terrain, clear).
- `CmdSeqGen` — random command sequences with injected duplicates, lost acks, and reconnect points; a `SimServer` applies each `cmdId` exactly once and emits authoritative acks.
- `SeededRng` (already in `economy-sim.ts`) — deterministic seeds for reproducibility; failing seeds reported with the counterexample.

All property tests run ≥100 iterations; each references its design property via the tag format `Feature: anvil-initial-spec, Property <n>: <text>`.

Non-property verification (integration/smoke, per the prework): device profiling for 60fps/cold start, airplane-mode reconnect drills, four-state UI walkthroughs, storage/security audits, screenshot matrix light/dark × iOS/Android, reduced-motion check.

---

## Correctness Properties

A property is a characteristic that must hold across all valid executions. Each below is implemented as a PBT test against the seams above; requirements references use the acceptance-criteria numbering in `requirements.md`.

### Property 1: Route reachability and validity
*For any* occupancy grid, season, and start/goal tile pair: if a walkable route exists (per reference BFS), `planRoute` returns `status: 'ROUTE'` whose path steps are all walkable tiles and terminates at the goal; if none exists, it returns `status: 'UNREACHABLE'` without throwing. Applied to the shipped map, for each season, every zone in `valley-zones.ts` contains at least one tile reachable from spawn.
**Validates: Requirements 1.2, 5.3, 5.2** (route-validity half)

### Property 2: Placement and building-transform safety
*For any* existing building layout and candidate footprint, `checkPlacement` accepts only footprints that overlap no building, no water, and no blocked terrain; `applyPlacementToGrid` produces a grid whose diff from the prior grid is confined to the footprint. *For any* move, the diff is confined to the union of old and new footprints and all re-planned NPC routes cross only walkable tiles. *For any* upgrade, `id`, `gx`, `gy`, `width`, `height` are unchanged and `tier` increases by exactly 1.
**Validates: Requirements 3.3, 5.1, 5.2, 5.5** (grid-diff half)

### Property 3: Craft conservation
*For any* recipe and any Pouch, `applyCraftRecipe` succeeds only when `canCraftRecipe` is true; every successful craft strictly decreases each ingredient count and increases the output count by the recipe amount; no quantity goes negative; the Pouch valued at per-item cost never exceeds the pre-craft valued total.
**Validates: Requirements 3.1, 3.2**

### Property 4: Integer money discipline
*For any* sequence of economy operations (harvest acks, crafts, order postings, fulfillments, request rewards), every field of `InventoryCounts` remains a non-negative integer; no operation stores a fractional FC value; rounding occurs only in the display formatter.
**Validates: Requirements 2.3, 4.1, 7.1, 7.4**

### Property 5: Outbox idempotency and convergence
*For any* command sequence including retries, duplicate acknowledgements, and disconnect/reconnect cycles: each `cmdId` is dispatched at least once and its server effect applied at most once (ledger-guarded, surviving restart); after the outbox fully retires, the client Pouch equals the `SimServer`'s authoritative state; replay after `?lastSeq` applies exactly the frames with `seq > lastSeq`, each once, with no reload.
**Validates: Requirements 2.1, 2.2, 2.5, 6.2, 6.3, 7.2, 7.3**

### Property 6: Envelope robustness
*For any* malformed or fuzzed frame (truncated JSON, wrong types, negative quantities, unknown kinds), `decodeWireFrame` returns either a fully validated concrete `DecodedFrame` or `null`, never throws, never mutates existing state, and subsequent valid frames are still processed.
**Validates: Requirements 2.4, 6.4**

### Property 7: Pouch non-negativity under interleavings
*For any* interleaving of gather, craft, trade, and citizen-request fulfillment actions, every `InventoryCounts` field stays ≥ 0; a fulfillment with insufficient stock is rejected and leaves the Pouch unchanged.
**Validates: Requirements 3.4, 4.1** (deduction half)

### Property 8: Economy solvency
*For any* seeded simulation run over simulated days, at 1x Summer and 2x Winter price regimes, the sum of citizen purchasing power never exceeds money supply plus treasury.
**Validates: Requirements 4.5** (regime sanity), economy-model invariants

### Property 9: Camera clamp correctness and idempotence
*For any* gesture offset and view extent, the clamped camera origin lies within `[0, mapExtent − viewExtent]`; clamping is idempotent (`clamp(clamp(x)) === clamp(x)`); no RN-runtime work occurs per frame.
**Validates: Requirements 1.5** (with 1.3 verified by device profiling)

### Property 10: Price mirror fidelity
*For any* server economy snapshot (1x or 2x Winter regime), the displayed price for each item equals the server price in the snapshot, and no code path derives a price client-side.
**Validates: Requirements 4.5**

---

## Module Change Summary

| Module | Change |
| :--- | :--- |
| `src/lib/sync/wire-decode.ts` | New. Validated `DecodedFrame` union + `decodeWireFrame`. |
| `src/lib/sync/outbox-reconcile.ts` | New. Applied ledger, `applyAcknowledgement`. |
| `src/lib/sync/replay.ts` | New. `framesToApply` lastSeq delta logic. |
| `src/lib/anvil-live-sync.ts` | Delegate to the three modules; net shrink. No new concerns added. |
| `src/game/state-reducer.ts` | New. Pure `ClientGameState` reducer. |
| `src/game/route-planner.ts` | New. `planRoute` completeness wrapper over A* buffers. |
| `src/game/pathfinding.ts` | Expose buffers/budget for the wrapper; keep `findWalkPath` as clamped UX fallback. |
| `src/game/building-placement.ts` | New. `checkPlacement` / `applyPlacementToGrid`. |
| `src/components/town/order-book-panel.tsx`, `citizen-requests-panel.tsx` | New. FlashList panels, four states. |
| `src/app/market.tsx` (+ compose form-sheet route) | New. Trade loop screen. |
| `src/components/town/building-focus-card.tsx` | Add craft tab. |
| `src/components/town/town-hall-modal.tsx` | Render election tallies from payload. |
| `src/game/economy-sim.test.ts` + new `src/game/__tests__/` | PBT suites for P1–P10. |

## Trade-offs and Risks

- **Completeness vs. step budget in A\***: removing the 750-step cap makes worst-case planning cost O(tiles) on a blocked map. Buffers are pre-allocated, so memory is flat; the cost is bounded CPU on a rare unreachable query. NPC re-pathing calls `planRoute` only on building change, not per tick.
- **Ledger cap (512 cmdIds)**: a duplicate ack older than 512 commands could re-apply. Mitigated because the server ring is 256 frames; the ledger window exceeds the replay window by 2x.
- **Incremental envelope migration**: only the frame kinds the five loops need migrate to `DecodedFrame` in v1; the rest keep the legacy defensive path inside `handleRawFrame` until their loops are touched. Stated explicitly: this is a scoped retreat from full boundary validation, traded for a reviewable diff.
- **New dev dependency (`fast-check`)**: dev-only, zero bundle impact; reason recorded per the brief's dependency rule.

## Definition of Done

`bunx oxlint`, `bunx tsc --noEmit`, `bunx expo lint` all clean; `bun test` green including P1–P10 (≥100 iterations each); release build on slowest supported Android holds 60fps with 300+ NPCs and cold-starts under 2s; airplane-mode drill loses no action; light/dark + both platforms verified for every new screen.
