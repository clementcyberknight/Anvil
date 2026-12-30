# Anvil — Yeti Town & Player-Driven Economy Game

**Status:** in development. A Google Play release is planned.
**Live backend:** https://anvil-backend-production-1ce0df33.up.railway.app (`/health`)
**Licence:** MIT

---

## What Anvil is

Anvil is a town-building game for Android. You play as a Yeti who founds a town in a cold valley. You are the mayor from the first day.

You build and govern. You set the tax rate. You decide how much of the town money pays for winter food, and which public works start first. Every decision spends from a treasury that can run low.

You also live in the town you run. You chop pine in the forest, fish the frozen lake, mine ore in the caves, and plant crops. You turn raw goods into planks, steel, bread, and medicine. You trade with players in other towns through a shared market.

### The villagers are run by AI

Every villager is controlled by an AI agent. A villager is not a fixed script and does not repeat the same line. Each one has a job, a home, a family, a memory, and a view of you. You talk to them in your own words, and they answer in their own words.

You can change what a villager does. In a conversation you can persuade a villager to take a new job, join a movement, send you coins, start a relationship, propose marriage, or commission a builder. The movements are the Frost cult, a mayor campaign, a merchant guild, and the civic watch. They remember the talk, and they treat you differently afterwards.

### The election

The villagers are also your opposition. Some of them are ambitious and believe the town needs a different mayor. They declare candidacy, campaign, and ask for votes. If a rival wins, you lose the office and the town is governed without you until the next election. Then you can run again.

### Winter

Winter is the pressure. Production drops, food and firewood run low, and the town needs a healthy treasury. A mayor who spends everything in summer has nothing left when the cold arrives.

The game takes place on one shared map with five zones and two seasons. Players can visit each other's towns, trade, and raid. More than 60 goods can be gathered, made, and sold.

---

## At a glance

|          |                                                               |
| :------- | :------------------------------------------------------------ |
| Genre    | Town building, resource management, light politics            |
| Platform | Android (Expo / React Native; iOS build possible)             |
| Players  | Single-player town, multiplayer trade and raids between towns |
| Release  | In development, Google Play planned                           |
| Licence  | MIT                                                           |

---

## The five loops

1. **Explore** — one map with five zones: Village, Forest, Frozen Lake, Mountains, and Echo Cave. Each zone has resource nodes, named villagers, and seasonal secrets.
2. **Gather** — fish the ice hole, chop pine deadfall, forage mushrooms, mint, and berries. Mine ore on timed cave expeditions. Every reward is rolled and validated on the server.
3. **Produce** — plant seeds, harvest crops, raise yaks and hens, cook food, and turn raw goods into planks, steel, cloth, and gear.
4. **Trade** — post goods on the cross-town market, or fill another player's order. Items are locked at listing, and an export fee funds the seller's town treasury.
5. **Govern** — set taxes, manage the treasury, choose the winter policy, fund public works, and defend your office at the next election.

---

# For engineers

Everything below is implementation detail. The game description above is the product summary.

## System overview

```
Expo app  ──▶  WebSocket /ws  ──▶  Bun backend  ──▶  PostgreSQL 18 (durable)
   │                                  │
   ├─ Skia canvas, MMKV, SQLite       ├─ Redis 8.2 hot tier (sub-ms cache)
   └─ Sui keypair in the OS keystore  └─ 50k NPC world engine
```

## The client

- **One canvas.** The whole valley is drawn on a single Skia canvas with atlas batching. Villagers are not React views, and there is no React state per frame.
- **Camera and motion.** Pan, zoom, and villager movement run on the UI thread with Reanimated 4 worklets and Gesture Handler.
- **Local state.** MMKV holds hot counters and session data (synchronous JSI reads). SQLite holds the town, buildings, crops, and market cache. SecureStore holds the wallet key.
- **Sync.** A single WebSocket multiplexes `town:<activeTownId>` and `user:<accountId>`. Every frame is sequenced. On reconnect the client sends `?lastSeq=<n>` and the server replays the missed frames.
- **Optimistic actions.** A player action commits locally in 0 ms and queues a `cmdId` in an idempotent MMKV outbox. The server acknowledgement retires it.
- **No REST.** Gameplay moves over the socket. The only HTTP routes are `/health` and `/metrics`.

## The backend

- **Runtime.** Bun with `Bun.serve`. One process, native WebSocket, no framework.
- **World.** `WorldEngine50k` simulates towns and NPCs on a hierarchical timing wheel. The engine is tested at 50,000 NPCs.
- **Cluster.** An optional sharded runner cluster (`RUNNER_WORKERS`) distributes towns across workers with heartbeats and stale-runner takeover.
- **Economy.** The server is the only authority. It validates NPC actions, clamps client commands, and rejects any command that would produce a negative balance.
- **Market.** An atomic escrow order book between towns. Goods are locked at listing. The town storehouse is finite per item, and the buyer's stock is checked before a sale.
- **Politics.** Elections with candidate declarations, campaigning, ballots, and approval. An NPC can win the office and govern.
- **Survival.** Server-authoritative hunger and hearts for players, hospital treatment, debt, revival, and town tombstoning. Offline players do not lose hunger or health.
- **Persistence.** Standalone PostgreSQL 18 via native `Bun.SQL` through coalesced, write-behind batch upserts (1M-user B-tree/composite/partial/BRIN schema). Redis 8.2 (`Bun.RedisClient`) serves the sub-millisecond hot cache and memory tier, with an in-process L1 fallback when Redis is absent.

## The AI agents

The AI runs only on the server. The client never holds a model key.

| Agent          | Job                                                                                                                                                                      |
| :------------- | :----------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Persona engine | Generates a stable persona per villager: backstory, voice, motivations, economic philosophy, political stance. The compiled system instruction is prompt-cache friendly. |
| Strategist     | Plans a villager's medium-term goal and steps (produce, save, campaign, protest).                                                                                        |
| Decider        | Chooses the next action from the 30-action schema, aligned with the persona.                                                                                             |
| Mayor policy   | Sets tax, market fee, winter policy, bounty, and a public decree.                                                                                                        |
| Conversation   | Answers the player in character, and can call tools that change the world.                                                                                               |

**Conversation tools.** The chat agent can act, not only talk:

- change the villager's occupation
- join a movement (Frost cult, mayor campaign, merchant guild, civic watch)
- send coins to an NPC
- start a relationship, propose marriage, have a child
- commission a builder
- message another agent
- inspect its own or another villager's details

**Autonomous tools.** Villagers act without the player: declare candidacy, campaign, organise protests, invite people to the cult, change occupation, commission builders, and post to the town channel.

**Cost and safety.** Per-role model routing, a token-bucket rate limiter, a daily AI budget cap, request timeouts, and a strict Zod schema on every model output. When no API key is configured, the server runs in utility-fallback mode: villagers act deterministically instead of through a model.

## The Sui integration

**What it does.** A non-custodial sign-in. The player's device holds an Ed25519 keypair (BIP-39 12-word phrase, derived at `m/44'/784'/0'/0'/0'`) in the OS keychain. The backend issues a one-time challenge, the device signs it as a Sui personal message, and the backend verifies the signature.

```
device keypair ── sign(challenge) ──▶ backend
                                      │ verify Ed25519, offline
                                      │ no RPC, no gas, ~0.2ms
                                      ▼
                              HMAC session token
```

- The private key never leaves the device. It is not logged, not uploaded, and not escrowed.
- Verification is fully offline (`@mysten/sui/verify`, `isValidPersonalMessageSignature`). There is no Sui RPC call and no transaction.
- A guest session is also supported, with the same HMAC token model.

**What it does not do.** There are no on-chain transactions, no tokens, no NFTs, and no marketplace contracts. The wallet is an identity, not a payment rail. Any future on-chain work is described in [planner.md](./planner.md) and is not implemented.

## Tech stack

### Client

| Layer           | Technology                                                                               |
| :-------------- | :--------------------------------------------------------------------------------------- |
| Framework       | Expo SDK 58, React Native 0.88, React 19.3, React Compiler                               |
| Navigation      | Expo Router (typed routes)                                                               |
| Rendering       | `@shopify/react-native-skia` 2.14 (one canvas), Reanimated 4.7 worklets, Gesture Handler |
| Local state     | `react-native-mmkv` 4 (hot KV), `expo-sqlite` 58, `expo-secure-store`                    |
| Lists and media | `@shopify/flash-list` 2.3, `expo-image`, `expo-audio`, `expo-haptics`                    |
| Wallet          | `@mysten/sui` 3, `@scure/bip39`                                                          |
| Language        | TypeScript 6, strict, with Oxlint anti-slop rules                                        |

### Backend

| Layer       | Technology                                                       |
| :---------- | :--------------------------------------------------------------- |
| Runtime     | Bun, `Bun.serve` (WebSocket only)                                |
| Validation  | Zod 4 on every inbound frame and every model output              |
| AI          | OpenRouter through the AI SDK 7 provider, per-role model routing |
| Persistence | Standalone PostgreSQL 18 (`Bun.SQL`), write-behind batched upserts |
| Hot tier    | Redis 8.2 (`Bun.RedisClient`), in-process L1 ring fallback         |
| Auth        | Ed25519 challenge–verify, HMAC session tokens                    |

---

## Running the full stack

### Prerequisites

- [Bun](https://bun.sh) — runtime for the server and all tooling
- Android Studio with an emulator, or a physical device. **Expo Go cannot run this app** (Skia, MMKV/Nitro need a development build)
- A PostgreSQL 18 database (durable persistence) and Redis 8.2 (hot cache; optional in dev)
- An OpenRouter API key (optional; without it the AI runs in fallback mode)

### 1. Backend

```bash
git clone https://github.com/clementcyberknight/anvil-backend.git
cd anvil-backend
bun install
cp .env.example .env      # fill in the values below
bun run dev               # ws://localhost:3001/ws
```

Apply the baseline schema with the checksum-verified migration runner:

```bash
DATABASE_URL=postgres://... bun run db:migrate
```

That runs `db/migrations/0001_anvil_postgres_1m_baseline.sql` idempotently (30 tables, 53 B-tree/composite/partial/GIN/BRIN indexes, and 4 `private.*` PL/pgSQL functions).

| Variable                                                                                        | Required        | Purpose                                          |
| :---------------------------------------------------------------------------------------------- | :-------------- | :----------------------------------------------- |
| `PORT`                                                                                          | no              | HTTP/WS port (default 3001)                      |
| `OPENROUTER_API_KEY`                                                                            | for AI          | Villager personas, decisions, chat, mayor policy |
| `OPENROUTER_NPC_MODEL`, `_MAYOR_MODEL`, `_PERSONA_MODEL`, `_STRATEGIST_MODEL`, `_DECIDER_MODEL` | no              | Per-role model override                          |
| `DAILY_AI_BUDGET_USD`, `AI_TIMEOUT_MS`, `AI_RATE_LIMIT_PER_SEC`, `AI_BURST_CAPACITY`            | no              | Cost and rate controls                           |
| `DATABASE_URL`                                                                                  | for persistence | PostgreSQL 18 connection URL used by `Bun.SQL`   |
| `PG_POOL_MAX`, `PG_IDLE_TIMEOUT_SEC`, `PG_CONNECT_TIMEOUT_SEC`, `PG_PREPARE_STATEMENTS`         | no              | Native `Bun.SQL` pool and prepared-statement tuning |
| `REDIS_URL` (or `VALKEY_URL`)                                                                   | optional        | Hot tier (`Bun.RedisClient`); falls back to L1   |
| `SESSION_HMAC_SECRET`                                                                           | recommended     | Signing key for session tokens                   |
| `ADMIN_SECRET_KEY`                                                                              | recommended     | Guard for admin operations                       |
| `RUNNER_WORKERS`                                                                                | optional        | Enable the sharded worker cluster                |
| `ENABLE_DEMO_SEED`, `INITIAL_TOWNS`, `INITIAL_NPCS_PER_TOWN`                                    | optional        | Seed a demo world                                |

### 2. Client

```bash
git clone https://github.com/clementcyberknight/Anvil.git
cd Anvil
bun install
```

Create `.env` in the repository root:

```
EXPO_PUBLIC_BACKEND_URL=ws://192.168.x.x:3001
# or the deployed server:
# EXPO_PUBLIC_BACKEND_URL=wss://anvil-backend-production-1ce0df33.up.railway.app
```

Build and install. The first build compiles native modules:

```bash
bunx expo run:android
```

After that, JS and TS changes hot-reload with `bunx expo start`.

### 3. Verification gates

```bash
bunx oxlint            # lint, including the anti-slop rules
bunx tsc --noEmit      # strict typecheck
bunx expo lint         # Expo lint
bunx expo-doctor       # dependency and config check
```

## Testing

```bash
cd anvil-backend && bun test
```

The suite covers the 50k-NPC scale path, escrow end-to-end, Sui signature verification, economy invariants, municipal finance, survival and hospital rules, NPC chat tools, elections and the town channel, security and persistence.

Client economy checks: `bun run test:economy`.

---

## Repository map

```
src/
  app/                 routes only: screens and _layout
  components/
    town/              map, HUD, modals, panels (wood-theme UI)
    onboarding/        first-run flow
    ui/                small shared primitives
  game/                pure game domain: economy, buildings, villagers,
                       pathfinding, governance, raids, mining, SQLite access
  lib/                 sync client, storage, Sui wallet, networking
  constants/           static data
config/                economy model, pricing, CSVs (balance source of truth)
plugins/               config plugins (with-short-cmake-paths for Windows)
docs/                  product, architecture, design, and economy documents
```

## Documentation

- [Product specification](./docs/product.md)
- [System architecture](./docs/architecture.md)
- [Game design](./docs/game-design.md)
- [Economy model and villager simulation](./docs/economy-villager.md)
- [Quantitative economy report](./docs/quantitative-economy-report.md)
- [Dependency reasons](./docs/dependency-reasons.md)
- [Economy planner and current status](./planner.md)
- [Engineering rules for contributors](./AGENTS.md)
- [Backend repository](https://github.com/clementcyberknight/anvil-backend)

## Licence

MIT © 2026 clementcyberknight
