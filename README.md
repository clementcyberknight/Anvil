# Anvil — Yeti Town & Player-Driven Economy Game

**Live backend:** https://anvil-backend-production-cbdb6275.up.railway.app (health check: `/health`)

Anvil is an Expo / React Native mobile game where every player plays directly as the main Yeti character in their own town on **one evolving map** — exploring biomes, gathering resources, crafting goods, fulfilling NPC citizen requests, and trading with other players across towns. You start as Mayor of your town, running taxes and treasury policy through the seasons. Each Summer, ambitious NPC citizens — each with a unique AI-generated personality and political agenda — can challenge you in a democratic election. Lose, and an NPC runs your town until you win it back.

- **Client (this repo):** Expo SDK 58, React Native New Architecture, one Skia canvas for the whole valley, MMKV + SQLite local state, multiplexed WebSocket sync with a 256-frame delta ring and an idempotent offline outbox.
- **Backend ([anvil-backend](https://github.com/clementcyberknight/anvil-backend)):** Pure Bun server. Server-authoritative economy, atomic escrow order book, 256-slot hierarchical timing wheel simulating **50,000+ NPCs**, three-tier OpenRouter AI (NPC personas, strategist, decider), NPC election system with taxation and winter-subsidy policy, Supabase PostgreSQL persistence, optional Redis hot tier.

---

## Core Gameplay Loops

1. **Explore:** Visit the Village, Forest, Frozen Lake, Mountains, and Echo Cave on a single living map to discover resource nodes, named occupation NPCs, quests, and seasonal secrets.
2. **Gather:** Fish the Ice-Fishing Hole, chop pine deadfall, forage mushrooms/frost mint/berries, mine ore via time-based Echo Cave expeditions — every reward is rolled and validated **server-side**.
3. **Produce:** Till soil with the Hoe, plant seeds, harvest crops, raise yaks and hens, cook food, and process materials across your town's workshops.
4. **Trade:** Post and fulfill escrowed orders with players from other towns on the **Inter-Town Marketplace** — items are locked at listing, prices sit inside a zero-arbitrage corridor, and export tariffs fund the seller's home-town Treasury.
5. **Expand:** Upgrade buildings across 10 visual tiers, level citizen occupations, and govern your town as Mayor — set taxes, manage the Town Treasury, and decide whether to cushion **2x Winter price spikes** or let citizens absorb them. Every Summer, ambitious NPCs with AI-generated personalities and political platforms can declare candidacy and challenge you in an election. Win and keep governing; lose and fight to reclaim your seat next cycle.

---

## Tech Stack (the Frankenstein chimera)

| Layer | Technology |
| :--- | :--- |
| Mobile client | Expo SDK 58 (New Architecture), React Native 0.88, Expo Router, React 19 + React Compiler |
| Rendering | `@shopify/react-native-skia` (one canvas for the valley, atlas batched), `react-native-reanimated` 4 worklets, `react-native-gesture-handler` |
| Local state | `react-native-mmkv` (hot KV), `expo-sqlite` (town/buildings/market cache), `expo-secure-store` (wallet key) |
| Backend | Bun + Bun.serve WebSockets (single multiplexed socket, `?lastSeq` delta replay) |
| AI | OpenRouter multi-model: NPC personas, strategist planner, decider alignment, election candidates |
| Persistence | Supabase PostgreSQL (write-behind UNNEST batch upserts), optional Redis hot tier |
| Auth | Sui wallet Ed25519 challenge–verify (non-custodial) or guest session with HMAC tokens |

---

## Running the Full Stack

### Prerequisites

- [Bun](https://bun.sh) (runtime for both server and tooling)
- Android Studio + emulator (or a physical Android device) — **Expo Go cannot run this app** (native modules: Skia, MMKV/Nitro)
- A free [Supabase](https://supabase.com) project (persistence)
- An [OpenRouter](https://openrouter.ai) API key (NPC personas, strategist, decider — powers elections and citizen AI)

### 1. Backend

```bash
git clone https://github.com/clementcyberknight/anvil-backend.git
cd anvil-backend
bun install
cp .env.example .env   # fill in the values below
bun run dev            # listens on ws://localhost:3001/ws
```

**Database:** in the Supabase dashboard open *SQL Editor* and run every file in `supabase/migrations/` in filename order. That creates all tables (towns, NPCs, personas, escrow orders, player accounts, credit ledgers, elections, mining, survival).

**Environment variables** (`.env`):

| Variable | Required | Purpose |
| :--- | :--- | :--- |
| `PORT` | no | HTTP/WS port (default 3001) |
| `INITIAL_TOWNS` / `INITIAL_NPCS_PER_TOWN` | no | Seed world on first boot (e.g. `4` / `10`) |
| `OPENROUTER_API_KEY` | for AI | Mayor, personas, NPC decisions. Without it the server still runs; NPCs fall back to utility-driven actions. |
| `OPENROUTER_NPC_MODEL` etc. | no | Per-role model routing (default `nvidia/nemotron-3.5-lightning`) |
| `SUPABASE_URL` + `SUPABASE_SECRET_KEY` | for persistence | Supabase project URL and `sb_secret_…` data-API key |
| `DATABASE_URL` | optional | Direct Supavisor pooler connection for batch `Bun.SQL` upserts |
| `REDIS_URL` | optional | Redis hot-memory tier; falls back to an in-process L1 ring when unset |
| `ADMIN_SECRET_KEY` | recommended | Constant-time `x-admin-key` guard on admin endpoints |

Verify: `bun test` (62 tests: 50k-NPC scale, escrow e2e, Sui auth, economy invariants).

### 2. Client

```bash
git clone https://github.com/clementcyberknight/Anvil.git
cd Anvil
bun install
```

Create `.env` in the repo root:

```
# Point at your local backend (use your machine's LAN IP for a device)
EXPO_PUBLIC_BACKEND_URL=ws://192.168.x.x:3001
# ...or the deployed server
# EXPO_PUBLIC_BACKEND_URL=wss://anvil-backend-production-cbdb6275.up.railway.app
```

Build and run (first build compiles native modules; Skia + MMKV require a development build):

```bash
bunx expo run:android
```

For JS/TS-only changes afterwards: `bunx expo start`.

### 3. Verification gates

```bash
bunx oxlint
bunx tsc --noEmit
bunx expo lint
```

---

## Key Documentation

- [Product Specification](./docs/product.md)
- [System Architecture](./docs/architecture.md)
- [Game Design](./docs/game-design.md)
- [Economy Model & Villager Simulation](./docs/economy-villager.md)
- [Quantitative Economy Report](./docs/quantitative-economy-report.md)
- [Dependency Reasons](./docs/dependency-reasons.md)
- [Agent & Engineering Rules](./AGENTS.md)
- [Backend README](https://github.com/clementcyberknight/anvil-backend)

---

## License

[MIT](./LICENSE) © 2026 clementcyberknight
