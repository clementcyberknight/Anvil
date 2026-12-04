# How Anvil Was Built With Kiro

*(Paste-ready write-up for the Kiroween 2026 submission.)*

Anvil was built almost entirely by working with Kiro as the engineering
counterpart — not as an autocomplete, but as the discipline layer that kept a
two-repo, six-technology chimera from collapsing into spaghetti. This
write-up covers what was used, how, and — honestly — what wasn't.

---

## What Anvil actually is

You play as a Yeti who builds a town and starts as its Mayor. You gather
resources, farm crops, craft goods, and trade with other players across
towns through an escrowed marketplace. Every Summer, ambitious NPC citizens
— each with a unique AI-generated personality, economic philosophy, and
political agenda — can declare candidacy and run against you in a town
election. If they win, they become Mayor and start making tax and subsidy
decisions with real consequences: how much to charge merchants, whether to
cushion the 2x Winter price spikes or let citizens absorb them, and what
decrees to issue. You can run to reclaim the office in the next Summer cycle.

The server is authoritative for every coin, every vote, and every loot roll.
The client never grants itself anything.

---

## Spec-driven development (the biggest lever)

The v1 shippable client was defined in
`.kiro/specs/anvil-initial-spec/` before gap-fill work began:
`requirements.md` specifies all five gameplay loops (Explore → Gather →
Produce → Trade → Expand) as testable acceptance criteria in EARS form
("WHEN the socket is disconnected, THE Outbox SHALL retain the command and
dispatch it after reconnection…"), and `design.md` fixes the technical
approach up front (single Skia canvas, walkability grid, idempotent outbox,
envelope-validated wire).

The payoff was concrete. Because idempotency, offline replay, and the
four-state UI rules were *written down as criteria*, implementing the sync
client meant satisfying sentences, not guessing. The WebSocket envelope,
outbox, and seasonal economy mirror each had one defined contract to
implement, and review sessions could check behavior against the numbered
acceptance criteria instead of vibes. Compared to building this same
surface freeform, the spec kept a two-repo chimera from drifting.

---

## Steering: a rulebook that enforced the stack

`.kiro/steering/engineering-brief.md` (mirrored as `AGENTS.md`) is a hard
filter, not a suggestion list. It pins Expo SDK 58 against live v58 docs
(no "latest" drift), bans `AsyncStorage`, bans per-frame `setState`, bans
float arithmetic on Frost Coins, and forces the MMKV/SQLite/SecureStore
storage split. Two rules earned their keep repeatedly:

- **"Do not trust your memory of Expo"** — SDK 58 renamed/removed the
  FileSystem API; steering pointed at the `File`/`Directory`/`Paths` docs
  and avoided a runtime crash class before it happened.
- **Threading rules** (`.get()`/`.set()` on shared values, worklets for
  motion, no React re-renders during gestures) are what the 60fps-on-mid-tier-Android
  budget is designed around; the map keeps camera gestures, scroll, and
  NPC animation off the React render path.

Steering also acted as the code-review standard: every change made with
Kiro was read back against the brief, and "this breaks §5.6" was a
legitimate reason to redo an approach.

---

## Hooks: automated verification on every save

A v2 Kiro hook (`.kiro/hooks/lint-on-save.json`) runs `bunx oxlint` on
every saved `src/**/*.{ts,tsx,js,jsx}` file and feeds issues straight back
to the agent. Small thing, real effect: lint debt never accumulated, and
style violations were fixed at the moment of editing instead of in a
painful pre-submission pass.

---

## What Kiro actually caught (not what it was told)

The most valuable sessions were adversarial reviews of existing code:

- A **security audit of the inter-town escrow market** surfaced six real
  issues; five were fixed during the hackathon: a doc/code mismatch on the
  anti-exploit price corridor, unbounded market-command spam (now
  per-account token-bucket limited), no TTL on open orders (now 24h with
  escrow auto-refund), a flat export fee (now driven by the seller town's
  `marketFeePct` — a real governance lever), and a write-behind persistence
  window that could lose coin settlements on a crash (now a dedicated fast
  flush after every trade).
- The same review found a **client-side crop-harvest exploit** — the client
  was crediting harvest rewards locally with no server message. Left as a
  known documented issue rather than rushed in on deadline day.
- Reading the deployed Railway `/health` telemetry, Kiro traced 181 silent
  Supabase flush failures to a Postgres covering index that stored multi-KB
  compiled NPC prompts inside B-tree rows, busting the 2704-byte row limit.
  Fixed with a migration the same session.

---

## Honesty section

- **Kiro Crew**: not used — solo build.
- **MCP servers**: not used; built-in tools were sufficient.
- **Property-based testing**: not used; the 62-test backend suite
  covers 50k-NPC scale, <100ms SLA, escrow e2e, Sui auth, and economy
  invariants through conventional tests.
- **Custom agents**: only built-in review and validation flows.

The gap between "what Kiro did" and "what an agent could have done" is
exactly the Crew/MCP/PBT surface above — a solo student with a deadline
used spec + steering + hooks deeply rather than every feature shallowly.
