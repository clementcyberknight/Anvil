# Dependency Reasons

Per the engineering brief (§4 bundle budget, §7 "adding a dependency because it is convenient"), every dependency needs a written reason. This file is the durable record.

| Package | Type | Reason | Impact |
| :--- | :--- | :--- | :--- |
| `fast-check` (4.x) | dev | Property-based test harness for the ten correctness properties P1–P10 in `.kiro/specs/anvil-initial-spec/` (wire-envelope robustness, outbox idempotency, route reachability, placement safety, economy invariants). Pure JS, dev-only. | Zero bundle impact. No native code. Not shipped. Pulled in via `bun add -d` (not an Expo/RN package, so `bunx expo install` is not applicable). Transitively adds `pure-rand` (pure JS, dev-only). |
