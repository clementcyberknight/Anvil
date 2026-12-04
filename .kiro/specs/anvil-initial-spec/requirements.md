# Requirements Document

## Anvil Initial Spec (v1 Shippable Client)

## Introduction

This specification defines the gap-fill work required to take the existing, substantially implemented Anvil client to a shippable v1 in which all five core gameplay loops — Explore, Gather, Produce, Trade, Expand — are minimally complete and end-to-end playable. The existing codebase (4 routes in `src/app/`, ~19 components in `src/components/town/`, ~23 domain modules in `src/game/`, the multiplexed sync client `src/lib/anvil-live-sync.ts`, MMKV storage, and the Sui wallet) is the baseline; this document specifies what must hold true of the shipped client, not a rewrite.

The scope is client-only. The Bun server is an external contract: every server interaction is specified as an interface contract through `src/lib/anvil-live-sync.ts` (single multiplexed WebSocket, server-authoritative economy, no REST). All engineering constraints from `.kiro/steering/engineering-brief.md` apply: Expo SDK 58 stack, 60fps budgets on mid-tier Android, integer Frost Coin arithmetic, MMKV/SQLite/SecureStore storage split, one Skia canvas map, FlashList for long lists, Reanimated 4 worklets, React Compiler ON.

## Glossary

- **Anvil Client**: The Expo SDK 58 React Native application in this repository, running as the shipping mobile product.
- **Hero**: The player-controlled Yeti character roaming the single evolving valley map.
- **Sync Client**: The single multiplexed WebSocket client in `src/lib/anvil-live-sync.ts` (`AnvilMultiplexedSyncClient`), the sole transport for gameplay commands and server state.
- **Wire Envelope**: The validated frame format decoded by the Sync Client's envelope decoder; all untrusted server data enters the client through this boundary.
- **Outbox**: The idempotent, persisted queue of player commands (`OutboxCommandEntry`), committed optimistically to MMKV and retired by server acknowledgement (`cmdId`).
- **Town Map Renderer**: The single Skia canvas (`town-map-canvas.tsx`) that draws the valley, hero, NPCs, buildings, and terrain.
- **Walkability Grid**: The `Uint8Array` tile grid rebuilt only on building placement/move or path/farm edits, governing hero and NPC movement.
- **Economy Mirror**: The client-side representation of server-authoritative economy state (pouch, prices, treasury), always a mirror of the last server snapshot.
- **Pouch**: The player's inventory counts (`InventoryCounts` in `src/game/types.ts`), including Frost Coins.
- **Frost Coin (FC)**: The in-game integer currency. The server is the ledger.
- **Inter-Town Order Book**: The server-hosted, escrowed marketplace of buy/sell orders across towns, accessed only through Sync Client methods.
- **AI Mayor**: The remote server-side agent that sets taxation, Town Treasury policy, and Winter subsidy decisions. The client only presents its decisions.
- **Season**: The Summer/Winter cycle; Winter applies up to 2x price modifiers decided server-side.
- **Five Core Loops**: Explore → Gather → Produce → Trade → Expand, the minimal complete gameplay spine of v1.
- **Economy Simulation**: The pure domain simulation in `src/game/economy-sim.ts` and `config/economy-model.ts` used for balance validation.

## Requirements

### Requirement 1: Explore Loop Complete

**User Story:** As a player, I want to roam the whole valley as the Hero, so that I can discover zones, citizens, and seasonal changes without hitting invisible walls or losing frame rate.

#### Acceptance Criteria

1. WHEN the app launches with a started town, THE Anvil Client SHALL render the Town Map Renderer and place the Hero on a walkable spawn tile within the village zone.
2. THE Walkability Grid SHALL define reachable tiles such that the Hero can reach every zone in `src/game/valley-zones.ts` (village, forest, lake, mountain) without leaving the map.
3. WHILE the player pans or zooms the camera, THE Anvil Client SHALL perform no React re-render per frame, using gesture-handler events with UI-runtime worklets only.
4. WHEN the Season changes Summer→Winter or Winter→Summer, THE Town Map Renderer SHALL reflect the server-provided seasonal state (frozen lake, terrain palette) without a full-screen reload.
5. IF a camera gesture drives the view outside the map bounds, THEN THE Anvil Client SHALL clamp the camera to map edges.

### Requirement 2: Gather Loop Complete

**User Story:** As a player, I want to harvest resource nodes (trees, ore, fish, crops) with my equipped tool, so that I can stock my Pouch and supply production.

#### Acceptance Criteria

1. WHEN the Hero interacts with a resource node using the matching tool mode, THE Anvil Client SHALL optimistically record the swing locally, enqueue a `sendHarvestNode` command in the Outbox with a unique `cmdId`, and apply the authoritative reward from the server acknowledgement.
2. WHILE the socket is disconnected, THE Outbox SHALL retain the harvest command and dispatch it after reconnection, and THE Anvil Client SHALL reconcile the local Pouch with the server acknowledgement rather than duplicating the reward.
3. THE Anvil Client SHALL represent every Pouch quantity, including coins, as non-negative integers.
4. WHEN the server sends a harvest result payload, THE Anvil Client SHALL validate the payload at the Wire Envelope boundary before applying it to the Pouch.
5. IF a harvest acknowledgement is lost and the command is retried, THEN THE Anvil Client SHALL apply the reward exactly once, keyed by `cmdId` idempotency.

### Requirement 3: Produce Loop Complete

**User Story:** As a player, I want to craft goods from gathered resources in my buildings, so that I can fulfill citizen requests and trade finished goods.

#### Acceptance Criteria

1. WHEN the player initiates a craft, THE Economy Mirror SHALL verify ingredient availability via `canCraftRecipe` using integer quantities and, on success, consume ingredients and add the output via `applyCraftRecipe`.
2. THE craft functions in `src/game/economy-engine.ts` SHALL preserve the invariant that, for every craft, the sum of all Pouch quantities valued at cost never exceeds the pre-craft total (no free goods).
3. WHEN a building of kind `WINDMILL`, `BAKERY`, `SAWMILL`, `BLACKSMITH`, or `STORAGE_CHEST` is placed, THE Anvil Client SHALL rebuild the Walkability Grid to mark the building footprint blocked and keep all previously walkable tiles outside the footprint unchanged.
4. WHEN the player fulfills a `CitizenRequest`, THE Anvil Client SHALL deduct the requested items from the Pouch, submit the fulfillment through the Sync Client, and display the server-confirmed reward.

### Requirement 4: Trade Loop Complete

**User Story:** As a player, I want to post and fulfill buy/sell orders on the Inter-Town Order Book, so that I can acquire scarce resources and sell surpluses.

#### Acceptance Criteria

1. WHEN the player posts an order, THE Anvil Client SHALL submit it via `postInterTownOrder` with integer FC amounts and escrow terms decided by the server.
2. WHEN the Inter-Town Order Book list renders, THE Anvil Client SHALL display it in a `FlashList` and present loading, error, empty, and content states, keeping stale content visible with a non-blocking retry during a failed refresh.
3. WHEN the player fulfills another town's order via `fulfillInterTownOrder`, THE Anvil Client SHALL await the server confirmation before showing proceeds, treating escrow release as server-authoritative.
4. WHILE the socket is disconnected, THE Anvil Client SHALL keep previously loaded order book content visible and reject new order submissions with a queued/retry affordance rather than an error screen.
5. WHEN a season-driven price change arrives from the server, THE Economy Mirror SHALL display the server price for each item, including up to 2x Winter modifiers, without computing prices client-side.

### Requirement 5: Expand Loop Complete

**User Story:** As a player, I want to place, move, and upgrade buildings and run town governance, so that my town grows and citizen efficiency improves.

#### Acceptance Criteria

1. WHEN the player places a building, THE Anvil Client SHALL reject placements that overlap existing buildings, water, or blocked terrain, checking the candidate footprint against the Walkability Grid before the optimistic commit.
2. WHEN the player moves or repositions a building, THE Anvil Client SHALL rebuild the Walkability Grid and NPC paths from the new footprint, and villagers shall re-path without crossing blocked tiles.
3. THE pathfinding module in `src/game/pathfinding.ts` SHALL return a walkable route whenever a walkable route exists between two reachable tiles, and report failure within the map bounds otherwise.
4. WHEN a town election session payload arrives, THE Anvil Client SHALL render election tallies and voting via the Sync Client's election methods, presenting results as server-decided.
5. WHEN a building is upgraded to a higher tier, THE Anvil Client SHALL preserve the building's identity and footprint while updating tier-dependent presentation.

### Requirement 6: Sync Client Contract and Resilience

**User Story:** As a player on a bad network, I want the game to keep playing through disconnects, so that no action is lost and no progress is corrupted.

#### Acceptance Criteria

1. THE Anvil Client SHALL operate exactly one WebSocket connection via the Sync Client for all gameplay traffic, with no second socket and no REST gameplay calls.
2. WHEN the socket reconnects, THE Sync Client SHALL pass `?lastSeq=<n>` and apply only missed frames from the server's ring, without a full-screen reload.
3. WHILE disconnected, every player action SHALL be enqueued in the persisted Outbox (MMKV) and dispatched on reconnect, and each `cmdId` SHALL be applied at most once.
4. WHEN a malformed wire frame is received, THE Sync Client SHALL drop the frame without crashing the Town Map Renderer and continue processing subsequent valid frames.
5. WHEN the app cold-starts offline, THE Anvil Client SHALL hydrate the last persisted town state from MMKV/SQLite and render the playable local view with a visible connection status, blocking only server-dependent affordances.

### Requirement 7: Money and Ledger Integrity

**User Story:** As the game operator, I want the client never to be an economic authority, so that the economy cannot be exploited by editing the client.

#### Acceptance Criteria

1. THE Anvil Client SHALL perform all Frost Coin arithmetic in integer FC, rounding only at display boundaries.
2. THE Anvil Client SHALL derive the displayed coin balance from server acknowledgements and Economy Mirror snapshots, and SHALL treat locally computed balances as provisional until reconciled.
3. WHEN a reconciliation delta arrives, THE Anvil Client SHALL converge the displayed Pouch to the server value, and the displayed balance SHALL equal the server-acknowledged balance once the Outbox is fully retired.
4. IF a client-side computation would produce a fractional FC value, THEN THE Anvil Client SHALL defer the rounding to the display layer rather than store a fractional amount.

### Requirement 8: Performance and Platform Budgets

**User Story:** As a player on a mid-tier Android phone, I want smooth 60fps interaction and a fast cold start, so that the game feels native.

#### Acceptance Criteria

1. WHILE 300+ NPCs are on screen in a release build on the slowest supported Android device, THE Anvil Client SHALL sustain 60fps during camera gestures and list scrolling, with no per-frame React state updates.
2. THE Anvil Client SHALL render the valley on a single Skia canvas with batched sprite draws (`Atlas`/`RSXform`), with no React view per NPC.
3. WHEN the app cold-starts with a cleared cache on a mid-tier Android release build, THE Anvil Client SHALL reach interactive gameplay in under 2 seconds, gating UI on hydration so no wrong screen flashes.
4. THE Anvil Client SHALL render every list above ~20 rows (market orders, citizens, chat, history) in a `FlashList` with stable keys.
5. WHEN a component unmounts, THE Anvil Client SHALL remove all timers and subscriptions it created.

### Requirement 9: Storage and Security Split

**User Story:** As the game operator, I want persistent state in the right store and secrets sealed, so that sessions survive restarts and accounts cannot be hijacked.

#### Acceptance Criteria

1. THE Anvil Client SHALL store live counters, season/tax flags, UI cache, and session metadata in MMKV (via `createMMKV`), town/map/building/citizen/market data in `expo-sqlite` (WAL, batched transactions), and wallet key, mnemonic, and session token in `expo-secure-store`.
2. THE Anvil Client SHALL keep the Sui wallet keypair in `expo-secure-store` only, using `@mysten/sui` solely for the sign-in challenge via the Sync Client.
3. THE Anvil Client SHALL ship no secret in the client bundle, treating all `EXPO_PUBLIC_*` values as public.
4. WHEN the town database initializes, THE Anvil Client SHALL run migrations off the first-render critical path.

### Requirement 10: UI States and Theming

**User Story:** As a player, I want every screen to handle loading, error, empty, and content states in both themes, so that the app never looks broken.

#### Acceptance Criteria

1. WHEN any data-driven screen first loads, THE Anvil Client SHALL show a loading or skeleton state and SHALL display an empty state only after the fetch resolves with zero items.
2. WHEN a refresh fails, THE Anvil Client SHALL keep stale content visible with a non-blocking error and retry affordance.
3. THE Anvil Client SHALL render in-world UI in the Cozy Wooden Parchment system (`src/components/town/wood-theme.ts`) and chrome UI with theme tokens supporting light and dark modes on both platforms.
4. WHEN the device has reduced-motion enabled, THE Anvil Client SHALL keep opacity/color transitions and drop translation/overshoot animations.

## Correctness Properties (for property-based testing)

These properties apply to the pure domain modules in `src/game/` with injected seams (no mocks), and to the Sync Client's outbox/reconciliation logic with a simulated server:

- **P1 Reachability**: For any pair of reachable tiles, if a walkable route exists, pathfinding returns a valid route whose every step is a walkable tile; if none exists, pathfinding reports failure (no route, no crash).
- **P2 Placement safety**: For any candidate building footprint and any existing town layout, placement is accepted only if the footprint intersects no blocked tile, no existing building, and no water; the resulting Walkability Grid differs from the prior grid only within the footprint.
- **P3 Craft conservation**: For any recipe and any Pouch, `applyCraftRecipe` succeeds only when `canCraftRecipe` is true, and every successful craft strictly decreases each ingredient count and increases the output count by the recipe amount; no quantity goes negative.
- **P4 Integer money**: For any sequence of economy operations, all coin and item quantities remain non-negative integers; no operation produces a fractional FC value, and no float equality is used on balances.
- **P5 Outbox idempotency**: For any sequence of commands including retries, duplicate acknowledgements, and disconnect/reconnect cycles, each `cmdId` is dispatched at least once and applied at most once; after full retirement, the Pouch equals the server-acknowledged state.
- **P6 Envelope robustness**: For arbitrary malformed frames (fuzzed payloads), the envelope decoder either returns a validated concrete type or drops the frame, and never throws or mutates existing state.
- **P7 Pouch non-negativity**: For any interleaving of gather, craft, trade, and citizen-request fulfillment, `InventoryCounts` fields never go below zero.
- **P8 Economy model invariants**: The economy simulation (`src/game/economy-sim.ts` with `config/` inputs) preserves solvency: the sum of citizen purchasing power never exceeds money supply plus treasury across simulated days, at 1x Summer and 2x Winter price regimes.

## Out of Scope

- Server-side implementation: taxation, escrow, loot rolls, AI Mayor logic, and election outcomes remain server-authoritative contracts.
- New gameplay features beyond completing the five loops (raids beyond existing flow, new biomes, new building kinds beyond the catalog in `src/game/building-catalog.ts`).
- Changes to balance data in `config/` (balance-critical; separate sign-off required per the engineering brief).
