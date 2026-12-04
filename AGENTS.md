# AGENTS.md — Anvil

Engineering brief for anyone (human or AI agent) writing code in this repo.
It is a **filter, not a suggestion list**. If a task seems to require breaking a rule below, stop and raise it before writing code.

---

## 0. The first rule: do not trust your memory of Expo

Expo ships breaking changes every SDK release. APIs you remember are renamed, moved, or removed. This project is on **SDK 58**.

Before writing code that touches any Expo, EAS, or React Native API:

1. Read the `expo` major version in `package.json` (currently **58**).
2. Read the matching docs: `https://docs.expo.dev/versions/v58.0.0/` — append `.md` to any page for agent-readable Markdown, e.g. `.../sdk/filesystem.md`.
3. For anything else, start at `https://docs.expo.dev/llms.txt` (index + corrections to common LLM misconceptions) and follow the link to the specific page.

Never use `latest` docs — they describe an SDK we don't have yet. A stale API is not a small bug: it's a red build or a crash in the store.

---

## 1. What we are building

**Anvil** is a multiplayer Yeti town-building and resource-management game on **one evolving map**, played directly as the main Yeti character. Five loops: **Explore → Gather → Produce → Trade → Expand**.

The differentiator is power. **The mayor** — the player from day one, or an NPC who wins an election — sets business taxation into the **Town Treasury**, decides whether to cushion **2x Winter price spikes** or let citizens absorb them, and issues decrees. Ambitious villagers, each with an AI persona and their own ideas about taxes, can declare candidacy, campaign across town, and take the office from the player. Players trade across towns through an escrowed order book. Winter changes the map, the prices, and the politics.

This is a shipping mobile product, not a demo. Two facts follow from that and they override almost every other consideration:

- **It runs on a mid-tier Android phone at 60fps**, not on your workstation.
- **It runs on a bad network.** In a subway, an elevator, a cold-start tunnel. The game must keep playing.

What makes this genuinely hard:

| Hard part | Consequence for your code |
| :--- | :--- |
| A living map with hundreds of animated NPCs | Rendering must be batched on the GPU, never one React view per villager |
| Real-time-ish multiplayer intent streaming | No polling, no per-frame network reads, no re-render per packet |
| An economy that must not be exploitable | The client is never the authority; the server validates every coin |
| The AI is remote and slow (~hundreds of ms, sometimes seconds) | Never block input or navigation on an AI response |
| Rich UI on top of a canvas | Native controls and sheets, not a hand-rolled web app in a box |

---

## 2. The split: what the client owns

| Owns | Never owns |
| :--- | :--- |
| Rendering, camera, gesture handling | Coin balances and prices (server-authoritative) |
| Local cache, optimistic application, offline queue | Loot rolls, election results, tax rates |
| Input intent, animation, haptics, audio | Mayor policy decisions or NPC reasoning |
| Presentation of server state | Anything an attacker could profit from editing |

**The sync model.** One WebSocket, multiplexed across `town:<activeTownId>` and `user:<accountId>`. Every frame is sequenced; reconnects pass `?lastSeq=<n>` and replay only missed frames from the server's 256-frame ring. Player actions are **optimistic**: commit to MMKV in 0ms, enqueue `{ cmdId }` in an idempotent outbox, and let the acknowledgement retire it. A reconnect must never force a full-screen reload.

**There is no REST API.** The server exposes `/ws`, `/health`, and `/metrics` only. Gameplay commands go over the socket. Do not add `fetch` calls to gameplay endpoints, and do not trust the REST shapes you may find described in `docs/architecture.md` — that section is stale. `src/lib/anvil-live-sync.ts` is the contract.

---

## 3. The stack (verified — do not substitute)

| Package | Version | Role | Rule |
| :--- | :--- | :--- | :--- |
| `expo` | ~58.1.0 | SDK | New Architecture only. React Compiler is ON. |
| `react-native` | 0.88.1 | Runtime | Don't patch native code casually. |
| `react` / `react-dom` | 19.3.0 | UI | Obey the Rules of React — the compiler depends on them. |
| `typescript` | ~6.0.3 | Types | `strict`. See §5.2. |
| `expo-router` | ~58.0.33 | Navigation | The only navigator. Typed routes are on. |
| `react-native-reanimated` | 4.7.1 | Animation | The only animation library. |
| `react-native-worklets` | 0.13.0 | UI thread | Required by Reanimated 4. |
| `react-native-gesture-handler` | ~3.3.0 | Gestures | The only gesture input. |
| `react-native-mmkv` (+ `react-native-nitro-modules`) | 4.3.2 / 0.37.2 | Hot KV storage | Synchronous. Use `createMMKV`, not `new MMKV()`. |
| `expo-sqlite` | ~58.0.18 | Relational state | Town, map nodes, buildings, market cache. |
| `expo-file-system` | (add explicitly) | Files | v58 `File` / `Directory` / `Paths` API. See §11. |
| `expo-image` | ~58.0.19 | Image rendering | Use for every image. Native cache. |
| `expo-audio` | ~58.0.12 | Sound | `expo-av` is gone; don't reintroduce it. |
| `expo-haptics`, `expo-symbols`, `expo-glass-effect` | 58.x | Native feel | Sparingly, per §8. |
| `@expo/ui` | ~58.0.30 | Native controls | Real SwiftUI / Jetpack Compose. Check here first. |
| `@shopify/flash-list` | ~2.3.2 | Lists | The only virtualization. |
| `@shopify/react-native-skia` | 2.14.0 | Map canvas | One canvas for the valley. |
| `@mysten/sui` | ^3.0.1 | Wallet/auth | Device-held keypair, sign-in challenge only. |

**Runtime is Bun, always.** `npm`, `yarn`, `pnpm`, and `node` are not used in this repo, not even for a one-off script.

---

## 4. The goal, and the budgets you are held to

| Budget | Target | How it is judged |
| :--- | :--- | :--- |
| Frame time | 16.7ms (60fps), 8.3ms on ProMotion | Release build, slowest supported Android |
| JS thread | No per-frame work during gestures, scroll, or camera | Profiler with 300+ NPCs on screen |
| Cold start → interactive | < 2s on a mid-tier Android | Release build, cleared cache |
| Screen transition | Platform default; nothing over ~300ms | On device |
| Memory | Flat. No unbounded caches, no growing arrays per tick | Long play session |
| WS reconnect | Delta replay; no reload, no lost action | Airplane mode on/off |
| Bundle | No dependency without a written reason | PR description |

**Verification floor:** feel and performance are judged on a **release build on a real device**. Expo Go and the simulator hide exactly the problems you are looking for.

---

## 5. Non-negotiable engineering rules

### 5.1 Runtime & commands

```bash
bunx expo install <pkg>   # ALWAYS for Expo/RN packages — resolves SDK-compatible versions
bunx expo start           # dev server
bunx expo run:android     # build + install on the local emulator
bunx oxlint               # primary linter (Oxlint + anti-slop)
bunx tsc --noEmit         # strict typecheck
bunx expo lint            # Expo lint
bunx expo-doctor          # dependency/config diagnosis
```

Never `bun add` an Expo or React Native package — it bypasses SDK version resolution.

### 5.2 TypeScript — never cheat it

- No `any`. No `unknown` in parameters, returns, or type aliases. No `object` parameters. No `Record<string, unknown>` catch-all dictionaries.
- Untrusted data is **validated into a concrete type at the boundary**. The WebSocket envelope decode is the model to follow; the wire is hostile until proven otherwise.
- No `@ts-ignore`, no `@ts-expect-error`, no chained assertions (`as X as Y`), no widen-then-assert.
- Any unavoidable `as` needs `// SAFETY: <the concrete invariant>` on the line above.
- Preserve literal and key inference with `satisfies` / `as const`; never widen to `Record<string, T>` just to make it compile.
- No `vi.mock` / `jest.mock`. Inject a real dependency seam instead.
- Readable spacing is enforced: blank line around top-level declarations, multiline bindings, and control-flow boundaries.

### 5.3 Threading — the mobile craft

Two runtimes: the **React Native runtime** (where React renders and app logic runs) and the **UI runtime** (where worklets run every frame). Motion that touches the RN runtime stutters the moment anything else happens. Keep motion on the UI runtime.

- Never `setState` from a gesture or scroll handler. Shared value → `useAnimatedStyle`; React does not re-render at all.
- Use `.get()` / `.set()`, never `.value` — `.value` is the form React Compiler cannot see through.
- Never read or write a shared value during render. Touch them in worklets, handlers, and effects only.
- `scheduleOnRN` (from `react-native-worklets`) only in `onEnd` or when an animated value crosses a threshold — never per frame.
- Any function called from a worklet starts with `'worklet'`.
- Animate `transform` and `opacity`. `width`, `height`, `margin`, `padding`, `top`, `left`, `flex`, `gap` re-run Yoga every frame — the only exception is an absolutely positioned element with no children (a progress fill).
- Never animate `BlurView` intensity or Android `elevation`. Crossfade a static layer.

### 5.4 State, storage, and where truth lives

| Data | Store | Rules |
| :--- | :--- | :--- |
| Live counters, season/tax flags, UI cache, session metadata | `react-native-mmkv` | Synchronous reads are fine on the hot path. Small values only. Version your keys. |
| Town, map nodes, buildings, citizens, market cache, craft queues | `expo-sqlite` | WAL is on. Batch writes in transactions. Never query inside render. Index hot lookups. |
| Wallet key, mnemonic, session token | `expo-secure-store` | Nothing sensitive anywhere else. Never log it. |
| Sprites, seasonal assets, downloaded bundles | `expo-file-system` + `expo-image` cache | WebP. Explicit downloads only when you need the file. |
| Server state | Server | The client mirrors it. It does not invent it. |

Rules: no `AsyncStorage`, no `localStorage`, no global mutable singletons for game state. Server state flows through the sync client; derived UI state is computed, not duplicated.

### 5.5 Navigation

- Expo Router only. Files in `src/app/` are routes; `_layout.tsx` defines navigators. **Every file in `src/app/` is a screen** — keep components, hooks, and utilities out of it.
- Typed routes are enabled: let the router type your paths.
- Gate flows with `Stack.Protected` in the root layout (that is how onboarding and town-setup gating already work). Do not hand-roll redirect effects.
- Use native stack options for headers, titles, and transitions. Never rebuild the header or the back button in JS.
- Screens are peers: tab switches get `animation: 'none'`, not a slide.

### 5.6 Networking

- One socket. A second `WebSocket` is a bug.
- No polling. Anything live rides the existing subscription.
- Reconnect with exponential backoff plus jitter; replay via `?lastSeq`.
- Never block input, navigation, or a screen on a network response. Optimistic UI plus reconciliation.
- Handle all four states — **loading, error, empty, content** — and never flash "empty" while the first fetch is unresolved. Loading ≠ empty.
- Keep stale content visible during a failed refresh, with a non-blocking error and retry.
- Never trust the wire. Validate before use; a malformed frame must not crash the map.

### 5.7 Rendering

- The valley is **one Skia canvas**. Draw in a frame callback. No React view per villager, no React state per frame.
- Batch with `Atlas` / `RSXform` buffers. The walkability grid is a `Uint8Array` rebuilt **only** on building placement/move or path/farm edits.
- Use `FlashList` for every long list (market orders, citizens, chat, history). Never `ScrollView` + `.map()` above ~20 rows. Never nest virtualized lists in the same axis.
- Fixed dimensions for images and sprites so layout never thrashes. `recyclingKey` on list images.
- Stable `keyExtractor`; `getItemType` for heterogeneous rows.

### 5.8 Money

Frost Coins (FC) are **integers in gameplay**. Do arithmetic in integer FC and round at the boundary (`Math.floor` / `Math.round` at the edge, never in the middle of a calculation). Never compare floats for equality, never accumulate fractional FC in a loop, and never let the client compute a balance the server also computes. The server is the ledger.

### 5.9 Security & privacy

- No secret ever ships in the client. `EXPO_PUBLIC_*` is **inlined into the bundle** — treat it as public. No LLM keys, no database credentials, no admin keys.
- The wallet private key and 12-word phrase live only in `expo-secure-store`. Never log, never send, never copy to the clipboard implicitly.
- The client never grants itself coins, items, loot, or office. It requests; the server decides.

---

## 6. Performance playbook

**Startup.** Defer non-critical work off the first frame. Gate the UI on hydration (onboarding/session) so you never flash the wrong screen. Warm the sprite cache in the background. Do not run heavy JSON parsing or DB migrations on the main path.

**Interaction.** Feedback on press-in, commit on press-out. 44×44pt minimum targets (48dp on Android) — grow the hit area, not the visual. Keep press feedback to 100–150ms.

**Lists.** Virtualize, paginate at the server, and never re-render the whole list for one row. Memoization boundaries come from React Compiler — do not hand-write `useMemo`/`useCallback`/`React.memo` (§11).

**Images.** `expo-image` everywhere, WebP, fixed sizes, correct `contentFit`, no base64 in state.

**JS thread.** Anything that runs every frame or every packet belongs in a worklet or is batched. Parse network frames once into a flat buffer, not into objects the renderer walks every frame.

**Memory.** Cap every cache. Remove timers and subscriptions on unmount. `useEffect` cleanup is not optional.

**Perceived speed.** Render the shell instantly, fill data progressively. A skeleton beats a spinner when the layout is known. Never blank the screen to refresh.

---

## 7. Do not do this

| Never | Instead | Why |
| :--- | :--- | :--- |
| `AsyncStorage` / `localStorage` | MMKV (hot) or SQLite (relational) | Synchronous JSI, no bridge hop |
| React Native core `Animated` | Reanimated worklets | Can't be gesture-driven without leaving the UI thread |
| `PanResponder` | `Gesture.Pan()` from gesture-handler | Jank and missing velocity handoff |
| `runOnJS` | `scheduleOnRN` | Deprecated in Reanimated 4 |
| `setState` per frame / per scroll event | Shared value + `useAnimatedStyle` | One render per frame is the #1 cause of RN jank |
| `useMemo` / `useCallback` / `React.memo` by reflex | Write plain code; the compiler memoizes | Manual memo obscures intent and fights the compiler |
| Reading `.value` during render | `.get()` in worklets/effects | Compiler-opaque; silently desyncs |
| A new `WebSocket` per screen | The existing multiplexed client | Duplicate subscriptions, duplicate state |
| Polling with `setInterval` | Server push + delta replay | Battery, data, and jank |
| `axios` | `expo/fetch` or `fetch` | Extra dependency, no benefit |
| `ScrollView` + `.map()` for long lists | `FlashList` | Mounts unbounded views |
| Nested `VirtualizedList`s | One list with sections | Breaks virtualization and scroll |
| `key={index}` | Stable id | Row state corruption on reorder |
| `TouchableOpacity` / `TouchableHighlight` | `Pressable` | Washed-out flash; no per-role feedback |
| A custom centered `<Modal>` for picking/composing | Native sheet (`presentation: 'formSheet'`) or `@expo/ui` | Keyboard, dismissal, and detents done for free |
| `headerShown: false` + hand-rolled header | Stack screen options | You lose large-title collapse, back-swipe, scroll-to-top |
| A custom floating pill tab bar | `NativeTabs` | System materials and behaviors |
| Emoji as icons (🔥 ⚙️ ✨) | `expo-symbols` (iOS) / Material (Android) | Looks generated, breaks theming |
| A spinner on every state change | Four states, skeleton for known layouts, stale content on refetch | The "spinner blink" reads as broken |
| 16px padding on every axis at every level | Spacing scale: row gap < group gap < section gap | Proximity stops carrying meaning |
| Entrance animation on every list/screen | Animate rare, first-time moments only | Replays on every visit; costs the user attention |
| Nested cards, or a card per row | Grouped rows, hairlines, surface contrast | "Everything's a card" is a web habit |
| Heavy drop shadows for hierarchy | 2–3 tokened elevations; type ramp does the work | iOS is a low-shadow platform |
| Hardcoded `#fff` / `#000` / gray hexes | Theme tokens, light/dark pairs | Dark mode breaks on contact |
| `any`, `as` casts, `@ts-ignore` | Parse and narrow | It compiles today and crashes in the store |
| `jest.mock` / `vi.mock` | Injected seams | Mocks test the mock |
| `arr.filter(...).map(...)` | One `for` loop | Two passes, two allocations |
| `{ ...acc }` / `[...acc]` inside `reduce` | Mutate a fresh local accumulator | O(n²) copies in the hot path |
| Float arithmetic on coins | Integer FC, round at the boundary | Drift between client and server ledgers |
| `console.log` in a hot path | Dev-only logging, stripped in prod | Formatting cost per frame |
| Adding a dependency because it's convenient | Ask first; prefer Expo SDK modules | Every dep is a native build, an update, and a liability |
| Judging feel in Expo Go or the simulator | Release build, slowest device | You cannot feel the problem you're fixing |

---

## 8. UI: ship native, not "AI-generated"

The app has two visual systems and both are deliberate:

- **Brand palette** — Yeti Blue `#40A7FC`, Periwinkle Ice `#C0CEF5` (splash/icon/soft CTA), Obsidian `#0A0A0A`, White `#FFFFFF`, Frost Gray `#E2E2E4`.
- **Cozy Wooden Parchment** for in-world UI (modals, floaters, edit bars, docks) — `src/components/town/wood-theme.ts`: cream `#F5ECD8` / `#FFF9EC`, carved oak `#8B5A2B` / `#C67432`, amber-gold CTA `#F59E0B`, espresso ink `#2E1A0B`.

Rules:

- Before reaching for a library or a built-in for a sheet, picker, slider, menu, toggle, or segmented control, **check `@expo/ui` first** — it renders real SwiftUI / Jetpack Compose.
- One icon family per platform. SF Symbols on iOS, Material on Android. Never emoji as a glyph.
- Semantic colors through the theme; brand colors as declared light/dark pairs.
- Every screen is designed for both themes and both platforms, not one costume stretched over the other.
- Reduced motion is part of the feature, not a follow-up: keep opacity/color, drop translation and overshoot.
- Text scales. Never animate to a hardcoded height — measure with `onLayout`, or animate a transform.

---

## 9. Where code goes

```
src/
  app/                 routes only (screens + _layout). Nothing else.
  components/
    town/              map, HUD, modals, panels (wood-theme UI)
    onboarding/        first-run flow
    ui/                small shared primitives
  game/                pure game domain: economy, buildings, villagers, pathfinding,
                       governance, raids, mining, town-db (SQLite access)
  lib/                 platform/services: sync client, storage, wallet, networking
  constants/           static data
config/                economy model, pricing, CSVs (source of truth for balance)
plugins/               config plugins (do not remove with-short-cmake-paths)
docs/                  product + architecture notes (keep honest)
```

When adding a feature: pure rules go in `src/game/`, I/O and transport in `src/lib/`, presentation in `src/components/`, and one route in `src/app/`. If a file needs a screen, a socket, and a database, it is three files.

`src/lib/anvil-live-sync.ts` is already ~3,900 lines. **Do not make it longer.** New sync concerns go in `src/lib/sync/*` modules with a narrow, typed interface.

---

## 10. Workflow and definition of done

Before you say a task is finished, all three must pass with your changes applied:

```bash
bunx oxlint
bunx tsc --noEmit
bunx expo lint
```

Then check:

- [ ] Runs on a real device / emulator release build, not just in dev
- [ ] 60fps during the interaction you touched (gesture, scroll, camera, list)
- [ ] Offline / airplane-mode behaviour is sane: no crash, no lost action, no false empty state
- [ ] Light **and** dark theme
- [ ] Loading, error, empty, and content states handled
- [ ] No new dependency without a reason in the PR
- [ ] No secrets, no debug logs, no commented-out code
- [ ] Docs updated if behaviour or architecture changed

PR rules: one concern per PR; keep diffs reviewable; no drive-by refactors of unrelated files; if you must change an architecture decision, say so explicitly and explain the trade-off.

---

## 11. Known traps in this repo

1. **`expo-file-system` is not a direct dependency.** It exists transitively (58.0.15) and the SDK recommends ~58.0.16. Run `bunx expo install expo-file-system` before importing it.
2. **The legacy FileSystem API throws.** In v58, `readAsStringAsync`, `writeAsStringAsync`, `downloadAsync`, `getInfoAsync` and friends throw at runtime if imported from `expo-file-system`. Use `File`, `Directory`, `Paths` — or import the old functions from `expo-file-system/legacy` deliberately.
3. **Expo Go cannot run this app.** `react-native-mmkv` (Nitro), Skia, and the splash/icon configuration need a development build: `bunx expo run:android`.
4. **React Compiler is ON** (`app.json` → `experiments.reactCompiler`). Don't hand-memoize. Do obey the Rules of React: no mutation of props/state, no side effects in render, no conditional hooks, no reading refs during render. If it can't prove safety it silently skips the component.
5. **Reanimated 4 requires the New Architecture** and `react-native-worklets`. `runOnJS` is deprecated; `.value` is compiler-opaque. `babel-preset-expo` wires the worklet plugin automatically — do not add a `babel.config.js` for it.
6. **`Stack.Protected`** gates onboarding and town setup in `src/app/_layout.tsx`. Extend that pattern; don't add competing redirect logic.
7. **`./plugins/with-short-cmake-paths`** exists because Windows hits the 260-character CMake limit. Do not remove it, and keep `android/` builds working there.
8. **`docs/architecture.md` has drifted.** It still documents `POST /api/market/orders` REST endpoints that no longer exist (the server is WebSocket-only) and package versions older than `package.json`. Treat code as truth; fix the doc when you touch the area.
9. **`bunx tsc --noEmit` prints a `MODULE_TYPELESS_PACKAGE_JSON` warning** while loading `oxlint.config.ts`. It is benign — don't chase it, and don't add `"type": "module"` to `package.json` just to silence it.
10. **The economy model in `config/` is balance-critical.** Changing prices, recipes, spreads, or subsides changes the whole game. Get sign-off; run `bun run test:economy`.

---

## 12. When you are unsure

- **An Expo API** → read the v58 docs. Not memory, not a blog, not a Stack Overflow answer from an older SDK.
- **A product or economy rule** → ask. Guessing is how exploits ship.
- **A performance trade-off** → measure on device, then decide with numbers.
- **A rule in this document** → if it genuinely blocks the task, say which rule and why. Never silently route around it.

Bias: fewer moving parts, less state, fewer dependencies, and the simplest thing that holds 60fps.
