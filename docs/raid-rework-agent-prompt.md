# Anvil — Raid Rework Prompt (for the AI developer agent)

You are working in two repositories:

- App: `C:\Users\NCC\3D Objects\anvil`
- Backend: `C:\Users\NCC\3D Objects\anvil-backend`

Read `C:\Users\NCC\3D Objects\anvil\AGENTS.md` first. Follow its rules: Bun only, strict TypeScript, no `any`, no `as` escape hatches, no suppressions, no client authority over the economy, Oxlint anti-slop rules, and run the required gates before you finish. Backend conventions are the same: strict TypeScript, Zod at boundaries, no module mocking in tests.

This task spans the live raid system in **both** repositories. Do not touch unrelated systems.

---

## 1. Decisions already made by the owner

Do not re-ask these. Implement them exactly.

1. **Keep the current star rules.**
   - 3 stars: 100% of buildings destroyed.
   - 2 stars: Town Hall destroyed and at least 50% of buildings destroyed.
   - 1 star: at least 50% of buildings destroyed, **or** Town Hall destroyed.
   - 0 stars: failed attack.
   - A raid is successful only with 1–3 stars. A retreat after crossing a star threshold still counts.

2. **Coin loot changes completely.**
   - On a **successful** raid against a real player town, take **80% of that town's treasury at settlement time**.
   - The amount is `Math.floor(targetTown.treasuryFc * 0.80)`.
   - Debit the target town treasury by exactly that amount.
   - Credit that exact amount to the **raider's home town treasury** (attacker's `homeTownId`), not to the player's personal wallet.
   - No personal player share. No 15% attrition sink on this amount. No per-building coin loot for settlement.
   - Integer FC. Floor rounding. Never go negative.
   - If the target treasury is 0, the raised amount is 0.
   - A failed raid takes no coins.
   - Remove the old split between `playerCoinsEarned` and `treasuryTributeCoins`, or replace both with one clear field. Do not leave two meanings in the contract.

3. **Fish and firewood are conserved.**
   - Compute fish and firewood loot from destroyed buildings' loot fields as the simulation does today (`seizedFish`, `seizedFirewood`).
   - At settlement, take `min(lootAmount, targetTown.stockByItem.<item>)` from the target town's storehouse.
   - Debit the target storehouse by the amount actually taken. Credit the same amount to the attacker's backpack (current destination: `lake_trout` for fish, `firewood` for wood).
   - If the target has less stock than the loot table says, transfer only what exists. Never create items from nothing. Never go negative.
   - Update the outcome's fish/firewood fields to the amount **actually transferred**, not the blueprint amount.

4. **Authority.**
   - On a successful raid: `+4` plus `+3` per star (`+7`, `+10`, `+13`).
   - On a failed raid: apply `-2`. The current outcome code already carries `-2`, but the handler returns before applying it. Fix that inconsistency.
   - Clamp at 0. Persist the account.

5. **Peace shield.**
   - After a successful raid, the target town receives the existing **12-hour peace shield**.
   - Keep the existing `RAID_START` checks: no raid on a shielded target, no raid on a target that already has an active raid.
   - No shield for a failed raid. No shield for non-town rival blueprints.

6. **NPC rival towns (`SERVER_RIVAL_TOWNS`).**
   - They have no `TownState`, so there is no persisted treasury or storehouse.
   - Do not invent coins or goods for them. They stay as practice targets with no treasury/stock loot.
   - Their raid result still shows stars and applies the normal authority result.

7. **Defender's trained army must defend.** This is the main gap to fix. See Part 4.

8. **Scrap the legacy instant raid.** See Part 2. It must be gone from code, tests, and docs.

9. **Army and defense upgrades are a permanent town system.** The town can upgrade every army unit type and every defense structure kind, paid with FC from the town treasury plus food from the town storehouse. Levels 1–5. The server is the only authority for levels, costs, and effects. See Part 4A.

10. **Visiting another player's town must show that player's exact layout, 1:1.** The host's server-owned buildings (including every defense structure at the position the owner placed it), pavement, wells and props must render the same for the owner, visitors and raiders. The raid arena must use that same placement instead of the current hard-coded defense positions. See Part 4B.

11. **During a raid, all civilians hide.** Every non-combat NPC of the raided town disappears indoors; only the defending army (guards/soldiers and trained defenders), the defense structures and the raiders are visible. This applies to the town map for the owner and visitors, and to the raid battle screen. See Part 4B.

12. **Town layout editing is a real feature.** The owner can erase pavement, paint new pavement paths, drag and reorganize buildings, and move the town well(s). New construction is placed by a new Clash-of-Clans-style planner built around the town (Town Hall core, defenses ring, homes/workshops outward, connected paths) rather than the old fixed well-centered coordinates. The server is authoritative, changes persist durably, and visitors see the same layout. See Part 4C.

---

## 2. Remove the legacy `EXECUTE_RAID` system

The live, session-based raid (`RAID_START` / `RAID_DEPLOY` / `RAID_ORDER` / `RAID_RETREAT`) is the only raid system. A legacy instant raid still exists and must be removed.

Search both repositories for every reference:

- `EXECUTE_RAID`
- `handleExecuteRaid`
- `ExecuteRaidBodySchema`
- `executeInterTownRaid`
- `RaidSettlementResult`
- `RAID_UNVAULTED_LOOT_PCT`
- `RAID_WAR_ATTRITION_SINK`
- `warbandPower`
- `isMayorMarshal`

Known backend locations:

- `src/server/dispatch.ts`: remove the `handleExecuteRaid` import and the `EXECUTE_RAID` route.
- `src/server/handlers/raids.ts`: delete `handleExecuteRaid` and code/consts used only by it.
- `src/server/validation.ts`: delete `ExecuteRaidBodySchema`.
- `src/schemas/ws-messages.ts`: remove `warbandPower` and `isMayorMarshal` if nothing else uses them. Verify with search before deleting.
- `src/multiplayer/hub/raid-settlement.ts`: delete `executeInterTownRaid` and its constants/imports. **Keep** the live peace-shield methods (`activatePeaceShield`, `hasActivePeaceShield`) and `RAID_PEACE_SHIELD_MS`.
- `src/multiplayer/intertown-hub.ts`: remove the wrapper method and unused type imports.
- `src/multiplayer/hub/types.ts`: remove `RaidSettlementResult` if unused.
- `src/multiplayer/hub/constants.ts`: remove `RAID_UNVAULTED_LOOT_PCT` and `RAID_WAR_ATTRITION_SINK` if unused.
- `README.md` (backend): remove `EXECUTE_RAID` from the raid command list.

Tests that reference the legacy system must be updated, not left broken:

- `tests/backend-50k-e2e.test.ts`
- `tests/money-and-resource-conservation-e2e.test.ts`
- `tests/money-exploit-audit-regressions.test.ts`
- `tests/town-civic-stats-ai.test.ts`
- `tests/ten-finding-security-audit-regressions.test.ts`

Replace legacy-specific assertions with live-raid / engine-level equivalents. In the security test that uses `EXECUTE_RAID` to prove unauthenticated sockets cannot impersonate an account, switch that check to another actor-resolved command so the auth coverage is not lost.

Acceptance: a search for `EXECUTE_RAID` and `executeInterTownRaid` in both repos returns no code references, and all tests pass.

---

## 3. New live-raid settlement (coin and goods)

Everything below is in the settlement callback of `handleRaidStart` (backend `src/server/handlers/raids.ts`) and the raid outcome/blueprint code (`src/engine/raid/`).

### Coins

- Only for a real target town (`targetRealTown` exists) and only when `outcome.won` is true.
- Take 80% of the target treasury **at settlement time**, not at raid start.
- Debit target, credit attacker's home town treasury. Use the existing treasury helpers and persistence pattern.
- No 80% taken on a failed raid.
- Do not use the per-building `lootCoins` for settlement anymore. Remove the old coin-loot path so coins cannot be granted twice. Clean up unused coin-loot fields or stop using them consistently; do not leave dead calculations in the settlement path.
- Remove the 15% attrition sink from the live coin path. The owner's rule is exactly 80% taken and moved.
- Queue persistence for both towns. Make sure the settlement is immediately persisted using the same approach as other coin-critical settlements.

### Fish and firewood

- Read the building loot from destroyed buildings as today.
- For a real target town: debit the target town's storehouse (`stockByItem`) for `lake_trout` and `firewood` up to what it actually holds. Credit the attacker's backpack with the actual amount taken.
- If the target storehouse lacks goods, take only what is there. No minting.
- Update the outcome fields (`fishEarned`, `firewoodEarned`) to the actual transferred amounts.
- Queue persistence for the target town and the attacker's account.

### Outcome contract

`RaidOutcomeSummary` and the client `ServerRaidOutcomePayload` must agree. Replace the old coin fields (`playerCoinsEarned`, `treasuryTributeCoins`) with a single clear field for the amount moved from the target town treasury to the raider town treasury (for example `raiderTownTreasuryGainFc`), plus the existing stars, destruction, fish, firewood and authority fields.

Update every reader and writer in one change:

- Backend `src/engine/raid/types.ts`, `src/engine/raid/outcome.ts`, handlers, tests.
- App `src/lib/anvil-live-sync.ts`, `src/game/raid-engine.ts`, `src/components/town/rival-raid-screen.tsx`, `src/components/town/town-world-screen.tsx`, and any tests.

Do not leave mismatched fields between repos.

### Authority

- On win: `+4 + 3 * stars` applied to the attacker account, clamped at 0, persisted.
- On loss: apply `-2` so the existing `authorityDelta` in the outcome is no longer dead code.
- Remove any duplicate/conflicting authority calculation.

### Shield

- Keep the existing successful-raid-only 12-hour shield on the target.
- Keep the shield checks at `RAID_START`.

### Settlement for NPC rival towns

- No treasury debit/credit and no stock transfer.
- Keep stars and the authority result. No loot. No shield.

---

## 4. Fix the defense gap: defender's trained army must fight

Currently only generic town guards defend (`defenderGuardCount`), and the town's `trainedArmyUnits` are used only when attacking. Fix this.

### Blueprint

- Extend `RaidTownBlueprint` with the defending town's trained army, for example `defenderArmyUnits: Partial<Record<RaidArmyUnitKey, number>>`.
- In `buildPlayerTownRaidBlueprint(town)`, copy `town.trainedArmyUnits` into that field with sanitized non-negative integers. Handle an undefined/empty ledger.
- Keep the existing generic guards (`defenderGuardCount`). Do not merge trained units into the guard count.

### Session creation

- In `createRaidSession`, spawn the trained defender units as `side: "DEFENDER"` units using the existing `UNIT_SPECS` (HP, DPS, move speed, attack range, target priority, role row).
- Place them near the Town Hall in a readable spread (similar to the existing guard placement).
- Keep the total defender count bounded. The garrison is capped at `MAX_TOWN_GARRISON_UNITS` (30) and guards at 10; keep the simulation safe and fast.
- Verify the existing simulation's defender logic handles any defender `unitKey` (it currently applies to all `DEFENDER` units). Fix any place that assumes defenders are only `guard`.

### Casualties

- At settlement, for a real target town: remove only the trained defender units that died (`side === "DEFENDER"`, `unitKey !== "guard"`, `hp <= 0`) from `targetRealTown.trainedArmyUnits`. Clamp to 0 and delete keys at 0.
- Surviving defenders stay in the garrison.
- Do not deduct trained defenders at raid start.
- Generic guards are not part of `trainedArmyUnits` and need no refund.
- Queue persistence for the target town.
- Attacker behavior stays as it is: attackers are deducted at raid start and survivors return; dead attackers stay dead. Do not double-return or double-deduct defender units.

### Client

- Defender units already arrive in `RAID_SNAPSHOT` units. Confirm they render with a valid role row/sprite.
- If the local fallback simulation runs before the first snapshot, it must not invent or kill actual defenders. Server snapshots are authoritative.

### Tests

Add regression tests proving:

- Defenders appear in the session with the correct unit keys and side.
- Killed defenders are removed from the target's `trainedArmyUnits`; survivors remain.
- Generic guards are still present and unaffected.
- Attacker troops are still deducted at start and returned/died exactly once.
- No raid on a town with a shield; no concurrent raid on the same target.

---

## 4A. Army and defense upgrade system (new)

Add a permanent, town-level upgrade system for the army and for defense structures. It is paid with **FC from the town treasury** and **food from the town storehouse**. Do not take food from the player's backpack. The food item is `fish_stew` (the same military ration already used for recruitment). Keep the item id in one constant so it can change later.

### Levels and effects

- Levels are 1–5. Level 1 is the base and means "not upgraded".
- A missing entry means level 1. Clamp any stored value to 1–5 on read.
- **Army upgrades** are keyed by `RaidArmyUnitKey` (the 7 unit types). Each level above 1 gives `+12% maxHp` and `+12% dps` for that unit type:
  - `multiplier = 1 + 0.12 * (level - 1)` (level 5 = ×1.48).
  - Apply it when the unit is created on the server for raids: attacker units from the attacker town's upgrades, defender trained units from the defending town's upgrades.
  - Do not upgrade the generic `guard` defenders. Only trained army units.
- **Defense upgrades** are keyed by four canonical kinds: `watchtower`, `catapult`, `trap`, `barracks`. Map them to the same building kinds the raid blueprint already recognizes (`guardwatchtower`/`watchtower`, `snowballcatapult`/`snowball_catapult`, `icetrap`/`ice_trap`, `barracks`/`garrison`).
  - Each level above 1 gives `+12% maxHp` and `+12% attackDps` for every defensive structure of that kind in the raid blueprint.
  - Do not change attack range, guard count, building count, or the blueprint tier.
  - A defense upgrade is allowed only if the town has at least one building of that kind.

### Costs

Use one central cost definition in the backend (and the server returns the numbers to the client; the client must not compute or trust its own numbers).

- **Army unit upgrade**, from current level `L` (1–4) to `L + 1`:
  - `fc = baseCoinCost * 6 * L` from the town treasury.
  - `food = 2 * L` units of `fish_stew` from `town.stockByItem.fish_stew`.
  - `baseCoinCost` is the existing `ARMY_UNIT_BASE_COIN_COST` value for that unit (`shieldguard` 24, `axeman` 20, `archer` 22, `rogue` 18, `ram` 34, `mystic` 30, `apothecary` 28).
  - Example: shieldguard to level 2 costs 144 FC + 2 stew; level 3 costs 288 FC + 4 stew; level 4 costs 432 FC + 6 stew; level 5 costs 576 FC + 8 stew.
- **Defense upgrade**, from current level `L` (1–4) to `L + 1`:
  - Base FC per kind: `watchtower` 180, `catapult` 220, `trap` 120, `barracks` 200.
  - `fc = baseFc * L` from the town treasury.
  - `food = 2 * L` units of `fish_stew` from the town storehouse.
- Integer values only. Round/floor consistently as the rest of the code does. Check both balances before deducting either; deduct both in the same operation or deduct neither. Never go negative.
- Reject at level 5, unknown unit or kind, missing structure, insufficient FC, or insufficient food. Leave all state unchanged on rejection.
- Do not change recruitment (`TRAIN_ARMY_UNIT`) costs, garrison cap (`MAX_TOWN_GARRISON_UNITS` = 30), or raid rules.

### Authorization

- Only the sitting Player Mayor can buy upgrades (same rule as `TRAIN_ARMY_UNIT`: `town.officeHolder === "PLAYER"`), with the existing town authorization. Reject visitors, non-mayors, and guest accounts when guest accounts are disabled.
- Block upgrades during bank receivership with the same policy the training handler uses (admins with the admin key may bypass, as training does).
- The client never sends levels, costs, or effects. Ignore any such fields if they arrive.

### Data and persistence

- Add to `TownState`:
  - `armyUpgrades?: Partial<Record<RaidArmyUnitKey, number>>`
  - `defenseUpgrades?: Partial<Record<"watchtower" | "catapult" | "trap" | "barracks", number>>`
- Update backend types, Supabase store codecs/loads/flush and migrations if the town row needs a new column. Include both fields in `queueTownDirty` persistence and hydration. They must survive a restart.
- `TOWN_SNAPSHOT` sends the town header, so add the two fields to it (verify they arrive). Add the fields to the matching client types in `src/lib/anvil-live-sync.ts` / `src/game/town-governance.ts`.
- After an upgrade, send the updated town values to the client (levels, next-level costs, treasury, stock, and error/success) and broadcast to the town using the existing town broadcast pattern. Do not leave the client showing stale levels or stock.

### WebSocket commands

Add two server-authoritative commands with strict Zod validation:

- `UPGRADE_ARMY_UNIT` — payload: `unitKey` (one of the 7 `ArmyUnitKey` values).
- `UPGRADE_DEFENSE` — payload: `defenseKind` (`watchtower` | `catapult` | `trap` | `barracks`).

Add them to `src/server/dispatch.ts`, a handler file (follow the `TRAIN_ARMY_UNIT` handler's auth/validation/response patterns), `src/schemas/ws-messages.ts` fields if needed (`unitKey`, `defenseKind`), and server validation. Return a clear response containing `ok`, `error` (if any), the new level, updated levels for the relevant kind, next-level cost, treasury FC and food stock. Follow existing packet naming conventions; the client must parse the result.

### Raid integration

- Attacker unit upgrades: in `handleRaidStart` / the raid session, pass the attacker home town's `armyUpgrades` into session unit creation so deployed attacker units get the scaled `maxHp` / `dps`. Attacker stats must use the server town state, not the client.
- Defender unit upgrades: `buildPlayerTownRaidBlueprint` must carry the target's `armyUpgrades` together with `trainedArmyUnits` (Part 4); spawn defender trained units with the target's scaled stats.
- Defense upgrades: in `buildPlayerTownRaidBlueprint`, scale `maxHp` and `attackDps` for each generated defensive building using its kind's level from `town.defenseUpgrades`. Generic base values for tier and building kind stay as they are; multiply them by the upgrade multiplier.
- NPC rival blueprints have no upgrades: use level 1.
- Do not change the existing `RaidUnitState`/snapshot contract unless needed for visuals. The persisted upgrade levels are the source of truth; the client's local fallback preview may use known levels for rendering only, and the server snapshot must override it.

### Client UI

- Add an "Army & Defense upgrades" section (for example inside the Town Hall / Barracks military area, next to training). Use the existing wood-theme components.
- Show each of the 7 army unit types and the 4 defense kinds with: current level, next-level FC cost, next-level food cost, and an Upgrade button. Disable at max level or when the cost is unaffordable, with a clear inline reason. Show server errors inline.
- Add typed client RPC helpers next to `trainArmyUnitRpc` in `src/lib/sync/governance-sync.ts` (or the matching module) for both commands. Use `WsClientMessage` style real types; no `any`, no casts.
- Update local UI state only from the server response/broadcast. Do not deduct coins/food locally as authority. Keep upgrade levels/treasury/stock in sync.
- Make the player's own town's upgrade levels visible in the raid preview where feasible (attacker unit stats). The actual battle uses the server snapshot.

### Upgrade tests

Add backend tests covering:

- Each successful upgrade deducts exactly the FC and fish_stew from the town treasury/storehouse, increases the level by 1, caps at 5, and rejects level 6.
- Insufficient FC or food rejects without changing either balance or level. Missing structure rejects. Unknown unit/kind rejects.
- Only the sitting Player Mayor can upgrade; visitors, non-mayors and disabled guest accounts are rejected. Receivership blocks upgrades (admin override matches training).
- Persistence round-trip and hydration preserve both upgrade maps; clamp invalid stored levels to 1–5.
- Raid integration: an upgraded attacker unit has scaled maxHp/dps in the session; upgraded defenders do too; an upgraded watchtower/catapult/trap/barracks has scaled hp/attackDps in the blueprint; level 1 behavior equals the current baseline; NPC rival blueprints stay at level 1.
- Client typecheck/lint and a manual check that the UI reflects server-returned levels/costs and error messages.

---

## 4B. Visited-town layout parity, raid arena parity, and hiding civilians during raids

### Current state you are fixing

- The owner's client syncs `buildings` and `tiles` via `SYNC_WORLD_LAYOUT` / `SYNC_WORLD_LAYOUT_DELTA`. The backend reconciles them in `src/server/handlers/town-world.ts`, then `HousingService.saveTownLayout` stores them under the hotStore key `town_layout:<townId>`. Two problems: the layout is **not hydrated from durable storage on boot**, and the client's `onTownLayoutSync` (in `town-world-screen.tsx`) injects default `policeStation`/`outlawHideout`/`hospital` buildings when they are missing, only replaces tiles when `layout.tiles.length > 0`, and shares the same `buildings` / `valleyTiles` state as the home town.
- `buildPlayerTownRaidBlueprint` (backend `src/engine/raid/blueprints.ts`) hard-codes the raid positions of the Town Hall, watchtower, market, store and all player-built defenses. Raids do not follow the owner's actual layout.
- Wells are static `VALLEY_STREET_PROPS` at fixed coordinates; the cluster-placement code hard-codes the well and lake centers and reserves a fixed well-plaza block.
- Server `triggerTownRaidLockdown` already sends non-combat NPCs indoors and keeps `TOWN_GUARD`/`SOLDIER` outside, but the client handler only shows a banner. Make the hiding guaranteed in the map renderer and the raid screen.

### A. Server-owned durable town layout

- Define one server-authoritative layout per town containing:
  - `buildings`: id, spriteKey/kind, blockX, blockY, drawWidth, facing.
  - `tiles`: x, y, kind — every editable ground tile, including pavement (`PATH`) and `FARM_SOIL`.
  - `props`: movable street props, at minimum the well(s): id, spriteKey, blockX/blockY, drawWidth.
  - `version` / `updatedAtMs`.
- Persist it durably in Supabase/Postgres and hydrate on boot. Redis/hotStore may remain a cache, but `town_layout:<id>` alone is not enough. Add migration/storage codec changes as needed.
- Keep server validation strict: reject unknown building IDs and duplicates, out-of-bounds or overlapping moves, illegal tile kinds or placement (never allow editing water/lake/cliff/immutable terrain), illegal props; only the town owner (or admin) may edit; visitors are read-only. Reject invalid payloads and send the true server layout back so the client can roll back. Keep the existing server-owned building ID reconciliation and canonical-sprite rules.
- Broadcast/send layout updates to everyone subscribed to that town (owner and visitors). A fresh visit or a reconnect must receive the current layout.
- Apply the same validation to both `SYNC_WORLD_LAYOUT` and `SYNC_WORLD_LAYOUT_DELTA`. The edit sync must only run for the home town by an authorized owner; never send the visited town's layout back as an edit.

### B. Visiting shows exactly the host layout

- While rendering a visited town (`activeTownId !== homeTownId`), draw only the host's server layout for buildings, tiles and props. Never reuse the visitor's home-town stored buildings/tiles, never fill gaps with visitor defaults, never inject `policeStation`/`outlawHideout`/`hospital` defaults the host does not have, and if the host's tile list is empty render no tiles instead of leaving the previous town's tiles in place. Draw the host's well at the host's coordinates.
- Keep the home town's local SQLite state separate from the visited view: visiting must not overwrite the player's local buildings/tiles or send the visitor's state to the server. Returning home must restore the home layout.
- The server must always provide a layout for a town. If no saved layout exists, derive a deterministic default from the server town buildings — never let the client fall back to its own defaults.
- Owner and visitor see the same layout; do not filter out buildings, defenses or props per viewer, except for hiding civilians during a raid (section D).
- Verify `SWITCH_TOWN` / `TOWN_SNAPSHOT` / the visit flow sends the host layout and its version, and that stale layout packets are ignored.

### C. Raid arena uses the owner's layout

- Change `buildPlayerTownRaidBlueprint` for real towns so the Town Hall, store, market, every watchtower/catapult/trap/barracks and every other target building is placed from the target town's actual layout. Use one fixed, documented mapping from the town block grid (56×100) to the 900×1100 raid arena (uniform or non-uniform, but deterministic) with clamping and minimum spacing so nothing overlaps and every building fits. The relative defensive arrangement the raider sees must match what the owner and visitors see.
- For a target town with no saved layout, derive a stable default from server town buildings; never randomize.
- Keep every existing raid rule: building flags (isTownHall, isLootBuilding, isDefense), attack range/DPS, max HP, defender guard count, warband caps, 60s/10Hz timing, star thresholds, upgrades and peace shield.
- Where wells/pavement/props matter to readability or pathing, derive them from the layout too. Do not change which buildings count for stars. Clamp into bounds so no layout hides an unreachable Town Hall or defense.
- NPC rival blueprint towns (no `TownState`) keep their existing fixed blueprints.
- Test that the same town layout produces the same relative arena positions on client and server and that no building is dropped.

### D. Hide civilians during a raid

- Server `triggerTownRaidLockdown` / `clearTownRaidLockdown` already handle sheltering. Keep `TOWN_GUARD` and `SOLDIER` outside. Audit the NPC roles: every non-combat NPC of the town — workers, traders, children, the NPC mayor, visitors/travellers staying in town — must hide during the raid. Only combatants stay out.
- Client: while `TOWN_RAID_LOCKDOWN active` applies to the displayed town, do not draw any civilian villager sprite on the map. Hide immediately when the raid starts — no walk-to-house delay, no lingering sprite waiting for `isIndoors` to flip, and no local villager simulation that ignores lockdown. Neighbours: only `TOWN_GUARD`/`SOLDIER` defenders and defense structures remain. This applies to the owner and to visitors.
- Raid battle screen: render only attackers, defender army/guards and defense structures. No civilians, crowd or spectators.
- When the raid ends (server `active: false`, normal end, retreat, or timeout), civilians return to view from server state. The client must not get stuck hiding them; clear on server state and a fallback timeout if needed.
- A local fallback simulation must follow the same hiding rules.
- Tests: active lockdown hides every civilian for both owner and visitor; guard/soldier defenders remain; clearing restores them; the raid screen contains no civilians.

---

## 4C. Layout editing: pavement, building reorganization, movable wells, and the town-centered build planner

### Existing building blocks

- The client already has tile painting (SHOVEL lays `PATH`, BROOM clears `PATH`/`FARM_SOIL`/crops to natural ground) and an edit mode with building move/rotate/confirm (`editingBuilding`, `onMoveEditingBuilding`, `handleConfirmEditingBuilding`) in `town-world-screen.tsx`. Keep and complete this; do not create a second parallel editor.
- Server `SYNC_WORLD_LAYOUT` accepts buildings and tiles. Extend it to validate and persist the full editable layout, including moved positions, paths and wells/props, as required in Part 4B.

### Pavement

- Pavement is the editable `PATH` ground tile (the current Village Path). The owner must be able to erase existing pavement and paint new pavement on the town map in edit mode, see the change immediately, keep it after reload, and have visitors see the same paths.
- Placement rules: only inside town bounds and on legal open ground — never on water, lake, cliff or other immutable terrain; never under building footprints; never on occupied crop/tree/ore/prop tiles. Follow the existing tile-kind rules. Erasing restores the tile's base terrain (snow/grass/soil as appropriate).
- Give clear tap-to-place / tap-to-erase feedback with valid/invalid highlighting; drag-paint is preferred. Bulk edits should have undo or confirm. Layout edits cost no FC or food (building construction costs stay separate).
- Rebuild the walkability/nav grid and connected paths after edits; the client must rebuild its walkability grid only on layout edits, per AGENTS.md. Do not auto-rewrite user-painted/erased paths on every sync.

### Reorganizing buildings

- The owner can enter edit mode and drag/reposition town buildings — including the Town Hall, homes, shops and every defense structure — to any valid free plot, rotate where the building supports it, then confirm or cancel. Moving keeps the building's ID, kind, ownership, level/upgrades, occupants/business links and stats; never duplicate or delete it. Reject overlapping footprints, out-of-bounds placements, water/lake/cliff, or blocked required access. Update the door tile, walkability and connected paths when a building moves.
- All buildings in the town layout are movable by the owner unless the server marks one as fixed; if any are fixed, show why. Visitors cannot edit.
- Sync and persist after confirm. The server rejects impossible placements and returns the server layout for client rollback.
- Provide a clear layout edit mode (enter/exit, valid/invalid placement, confirm/cancel, haptics, wood-theme UI) that does not interfere with normal taps, chat or the raid UI. Use the existing Skia/gesture path; no per-frame React state.
- Optional convenience if it fits the UI: an "Auto-arrange town" action that previews the existing buildings reorganized by the new planner. If added, it must keep every building ID/level/ownership, regenerate paths, preview before commit, and save through the same server validation.

### Movable wells

- Remove the fixed `prop_plaza_well` position from the rendered layout. Make the well(s) movable layout props in server data (id, spriteKey, blockX/blockY, drawWidth), seeded at the current position for existing towns. The owner can drag a well in edit mode like a building; it must collide correctly with buildings, pavement and terrain, update walkability, sync and persist, and appear at the same spot for visitors and in the raid arena.
- Remove the fixed well-reservation logic (`isReservedWellPlazaBlock`, blocks 26–29 × 50) and the hard-coded `WELL_CLUSTER_CENTER_X/Y` / `LAKE_CLUSTER_CENTER_X/Y` anchors that assume the well always sits at (27.5, 50). The well's current position is data, not a constant. Moving it must not move nearby buildings or paths unexpectedly.
- If a town has multiple wells, store them as a list; do not hard-code a single one.

### New town-centered build planner

- Replace the old well/lake-centered placement heuristic in both `src/game/cluster-placement.ts` (client) and `src/engine/cluster-placement.ts` (backend) with one deterministic planner anchored on the town:
  - Core = the Town Hall's current position (and the plaza/well if present). Candidate plots are generated in concentric rings around the core, not around a fixed coordinate.
  - Preferred zoning: defenses (watchtower, catapult, trap, barracks) in the inner ring close to the core; civic/storage/workshops next; homes/cottages in outer rings; lakefront/special buildings near their required terrain. Score candidates by ring distance, adjacency to the same category, access to a path/street, and spacing, with deterministic tie-breaks.
  - Reject overlaps with buildings/tiles/props, water/lake/cliff, out-of-bounds, and blocked doors. Auto-connect each new building's door to the plaza/street using the existing connecting-path logic (server-side when NPC/town builds commit), and make roads read clearly rather than leaving isolated buildings.
  - Use the actual town occupancy from the server layout, not the hard-coded `STARTER_VILLAGE_OCCUPIED_PLOTS` starter coordinates (keep starter data only as the initial town seed). If the owner moves the well, buildings or paths, later placements must follow that new layout.
  - Use the same planner for player construction suggestions/auto-placement and backend NPC/municipal building placement. Client and backend must produce the same result for the same layout inputs; update/add tests in both repos.
  - Keep the planner pure and cheap; run it when a building is placed or a layout edit is confirmed, never per frame.
- Existing starter buildings and homes remain initial data; only "where a new building goes" changes. Existing buildings stay where they are unless the owner moves them (or uses auto-arrange).

### Tests

- Server: layout persists and hydrates across restart; owner edits are accepted and validated; visitor/non-owner edits are rejected; illegal tile/building/well moves are rejected; an empty host layout is sent as empty, with no defaults; server supplies a deterministic default layout; layout versions update; visitors receive the host layout.
- Client: visited town shows the host layout 1:1 (buildings, defenses, pavement, well); returning home restores the home layout; the raid arena follows the target layout; civilians hide for owner and visitor during an active raid, defenders stay, and everything restores after the raid.
- Planner: deterministic placements; defenses end up closer to the core than homes; no overlaps; all doors connect to paths; water is respected; client and backend results match; starter positions still work as the initial seed; relocating the well influences subsequent builds.
- Verify with a real second account: visit the other town and confirm the layout matches; start a raid against it and confirm the defense placement and civilian hiding match.

---

## 5. Client alignment (server-authoritative settlement)

The app currently applies a local raid outcome in `src/components/town/town-world-screen.tsx` (`handleFinishRaid`) and computes a local fallback outcome in `src/game/raid-engine.ts` (`computeRaidOutcomeSummary`). That must not grant value.

Requirements:

- For a server-driven raid, the only source of rewards is the server's `RAID_ENDED` outcome and the server account/town state.
- Stop adding coins, pouch items, or authority to local state from a local raid outcome. Do not show or apply the old per-building coin loot.
- After a raid ends, make sure the client displays the real post-raid state: attacker's pouch (fish/firewood), attacker's town treasury (the 80% received from the target), authority, and target changes shown by existing town broadcasts. Use the existing server sync patterns (account/account refresh, town finance sync, etc.) or add a focused sync if none exists. Do not leave the UI stale.
- Update the raid screens and types for the new outcome fields and the new 80% treasury rule. Remove the old `playerCoinsEarned` / `treasuryTributeCoins` wording and any "seized from destroyed buildings" coin wording.
- The local raid simulation may remain as a visual fallback while snapshots are late. It must not be an economy authority. If no server outcome ever arrives, do not grant anything locally.
- Update any client fallback formula (`computeRaidOutcomeSummary`) so it cannot contradict the server. Prefer making it visual-only.

---

## 6. Combat visuals and generated assets

Goal: make raids read like a Clash of Clans-style attack — soldiers march in, hit buildings, defenses shoot back, buildings burn, collapse, and end as ruins — while keeping the game's existing cozy Yeti art style.

**Do not copy Supercell assets, characters, logos, or distinctive designs.** Use Clash of Clans only as a reference for how clearly the combat states read. All new art must be original and match the existing atlas style.

### Required visual states

1. **Damaged and burning buildings**
   - Intact → light damage → heavy damage → destroyed.
   - Show fire and smoke on damaged buildings. At minimum two burn levels derived from `hp / maxHp` (for example, below 66% light, below 33% heavy). Stop fire when the building is destroyed; show a collapse and ruins instead.
2. **Destroyed buildings**
   - Replace the current fallback (`constructionScaffold` for `hp <= 0` in `recordRaidFramePicture`) with proper ruins/debris. At minimum a good generic ruin; per-kind ruins are preferred.
3. **Defense structures firing**
   - Watchtower, Snowball Catapult, Ice Trap and Barracks must visibly attack. Show muzzle/launch/attack frames and type-appropriate projectiles (arrow/bolt, snowball, ice burst, etc.) driven by server `cooldownSec` and projectile spawns. The current renderer only draws colored circles for projectiles.
4. **Attackers attacking structures**
   - Attacker units show an attack animation (melee swing, ranged shot, heal pulse for the apothecary) when they are attacking, not the walk animation. Use `attackPulse`, `isMoving`, and unit type. The current renderer only uses walk/idle frames from the villager atlas.
5. **Defender units fighting**
   - Defender guards and trained defender units need readable combat animation too.
6. **Death and collapse**
   - Units and buildings should visibly fall/destroy rather than vanish.

Server data is already mostly available in `RAID_SNAPSHOT`:

- Buildings: `hp`, `maxHp` (client has maxHp in its blueprint), `cooldownSec`, `isDefense`, `spriteKey`.
- Units: `unitKey`, `side`, `roleRow`, `x`, `y`, `hp`, `maxHp`, `facingDir`, `walkPhase`, `isMoving`, `attackPulse`.
- Projectiles: `fromX`, `fromY`, `toX`, `toY`, `progress`, `color`.

If the visuals need more state (for example `isAttacking`, `isBurning`, projectile kind/source), add it to the snapshot in both server and client, keeping the payload small. Derive simple states like burn level from HP on the client when possible. Do not create a second source of truth.

### Asset pipeline

- Source art lives in `assets/` and is compiled with the existing Sharp scripts:
  - `scripts/process-game-assets.ts` → `assets/game_asset/` and `src/game/town-atlas.ts`
  - `scripts/process-villagers.ts` → `assets/villager-asset/` and `src/game/villager-atlas.ts`
- Add the new source images, register them in the scripts, regenerate the atlases and frame maps. Keep every referenced sprite key valid. Do not leave dead or missing keys.
- Keep atlases within the existing GPU cap (≤ 2048 px per dimension; check current atlas dimensions). Keep WebP quality in the existing range (about 70–75).
- If you cannot generate final art, deliver placeholder frames with correct sizes/anchors, the atlas wiring, and the rendering code, and clearly list the art that still needs a real asset. Do not block gameplay work on art generation.

### Performance and rendering

- Draw inside the existing Skia picture recorder (`recordRaidFramePicture`) or equivalent; do not create a React view per unit/building or a `setState` per frame.
- Keep snapshot coalescing as it is. No per-frame React re-renders.
- Reuse scratch buffers and avoid per-tick allocations in hot loops.
- Test on the existing device build for 60fps and check memory when many units and effects are active.

### Clash of Clans-like behavior already in the simulation

Keep and use these existing mechanics:

- Attackers choose targets by priority (`DEFENSE`, `LOOT`, `ANY`, `ALLY_HEAL`) and attack buildings or nearby guards.
- Defense buildings fire at the nearest visible attacker on a 0.75 s cooldown.
- Attacker units include shieldguard, axeman, archer, rogue, ram, mystic, apothecary with role rows 6, 1, 0, 4, 5, 8, 7.
- Raid length 60 seconds, tick 10 Hz.
- Keep these mechanics unchanged unless a bug directly blocks the required visuals.

---

## 7. Tests and final checks

Backend:

- Update the legacy tests listed in Part 2.
- Add an end-to-end raid test covering:
  - Win takes exactly `floor(treasury * 0.80)` from the target town and adds the same amount to the attacker's home town treasury; the player's personal coin balance is unchanged.
  - Failed raid moves no treasury and no goods.
  - Fish/firewood are taken from the target's storehouse, partial when low, and added to the attacker's backpack; conservation holds; no negative stock.
  - Authority is `+4 + 3 × stars` on win and `-2` on loss.
  - A successful raid gives the target the 12h shield; the next raid is rejected.
  - Defender trained units spawn, die, and are removed from the target's garrison; survivors remain.
  - NPC rival blueprint raids give no treasury/stock loot.
  - No route handles `EXECUTE_RAID`.
- Army and defense upgrades: test the full cost deduction (FC + fish_stew from the town treasury/storehouse), level progression and cap, rejection paths, authorization, receivership block, persistence, and the raid stat effects (Part 4A).
- Town layout: host-layout parity when visiting, raid arena positions derived from the host layout, civilians hidden during raids, pavement add/erase, building and well moves, server rejection of invalid edits, durable layout persistence, and deterministic planner results (Parts 4B and 4C).
- Run the full backend test suite and report the result. Do not claim success if a test fails.

App:

```bash
bunx tsc --noEmit
bunx oxlint
bunx expo lint
```

- Run any existing raid/economy tests that touch changed code.
- Verify the raid flow with a real server: start raid, attack, see visuals, end, confirm the UI shows the actual server state (pouch, town treasury, authority, shield) and no duplicated local rewards.
- Report the files changed and the tests run in your final message.

---

## 8. Constraints

- Preserve the existing star thresholds, 60s duration, 10 Hz tick, warband caps, mayor-only rule, self-raid prohibition, shield duration, and target-lock rules.
- Server is authoritative for coins, items, authority, stars, raids, army/defense upgrade levels and costs, and the town layout (buildings, tiles, wells/props). The client may render and predict only; it may not send levels, prices, or unvalidated layout edits. Visiting another town is read-only and must never use or overwrite the visitor's own layout.
- No new dependencies unless clearly necessary. Use the existing libraries/patterns.
- No `any`, no type suppressions, no chained assertions without the repo's required `// SAFETY:` comment.
- Do not silently change unrelated systems.
- If something in this prompt conflicts with the code, stop and state the conflict with the exact file and line before proceeding.
