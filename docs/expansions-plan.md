# Catan expansions: plan

**Tim, 2026-12-26:** "can we have a second project unrelated to the AI's but similar to the Catan build all the expansion packs to our catan game so that we can have all sorts of variations and whatnot of the game that can be playeD?" Then: "send many agents out to help build these expansions".

**Status: wave 1 launched 12-26. Nothing is live.** Branch `expansions`, worktree `C:/Users/timha/AppData/Local/Temp/claude/wt/catan-expansions`.

## What gets built
| Key in the code | Name on the page (official, Tim 2026-12-30) | Old working name (still in older notes) |
|---|---|---|
| `sea` | Seafarers | Islands |
| `ck` | Cities & Knights | Cities and Knights |
| `tb` | Traders & Barbarians (each variant and scenario is its own option) | Variants |
| `ep` | Explorers & Pirates | Explorers |

Earlier decision (Tim, 10-28; `docs/archive/progress-2026-12-04.md`): base rules stay the default, variants only behind options, original art, generic names (the names part replaced by Tim on 2026-12-30: "we should make the expansion names their official names"). Rule text on the page is written in our own words.

## Rules that never bend
1. **With every expansion off, the game is byte for byte today's game:** same states, logs, random stream and moves. All `tests/*.test.*` pass and the kept Expert versions make the same moves.
2. Never touch `catan.bench.*` keys, Hard's benchmark format or the kit copies (js/table.js, css/table.css, js/fx.js, js/online.js, js/profile.js, js/coach.js, js/pwa.js, sw.js). Keep `ai.js?v=5.x`.
3. Benchmarks are always the plain base game.
4. State stays JSON-safe, randomness only from `st.seed`, hidden information removed in `view()`.
5. The base game must not get slower: Expert copies and plays states thousands of times a move. `tools/speed-check.js` before and after.
6. Expert's net only knows the base game. Expansion games use a simpler computer player that always makes legal, sensible moves. No AI training and no GitHub Actions runs in this project.
7. $0, no new services.

## How the code is split
- `js/engine.js` stays the core and gets a thin hook layer. Each expansion is one rules file, `js/x/<key>.js`, that registers itself; its state lives under `st.x.<key>`, its options under `st.rules.x.<key>`.
- Each expansion's page parts (drawing, buttons, sheets, rules text) are in `js/x/<key>-ui.js`, its computer player in `js/x/<key>-ai.js`, its tests in `tests/x-<key>.test.js`.
- So builders of different expansions touch different files. Anything they need from the shared files goes through the hooks.
- Expansion files load only when an expansion is picked, so the base game's page doesn't get heavier.

## Waves
1. **Now, in parallel:** the hook layer (one builder), and an exact written spec per expansion from the official rules (four researchers, `docs/expansions/<key>-spec.md`).
2. **Rules:** one builder per expansion: rules file, simple computer player, rule tests, whole games played without a page.
3. **Page:** one builder per expansion, with screenshots at 393 px and laptop width.
4. **Mixing:** Islands with Cities and Knights, variants with either, 5-6 players, online rooms.
Each expansion goes live as soon as it is finished, Islands first.

## Done gate per expansion
Rule tests that were seen failing first, 200 whole computer games with no illegal move or stuck game, saves and reloads mid-game, screenshots at both sizes, a full game through the page, all base tests green, live.
