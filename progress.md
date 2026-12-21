# Catan: progress

## START HERE
Last updated 2026-12-04. Read: (1) this file, (2) `CLAUDE.md` (file map, tests, traps), (3) the last entry of `chat.md`.
- Full pre-2026-12-04 notes (every old decision with details, old status rows, version history): `docs/archive/progress-2026-12-04.md`. Look there before touching In-person play, weights/Mine/Advisor maths, the finale, or the fit pass.
- Hard computer: `docs/ai-strength.md`. Win odds: `docs/win-odds-plan.md`.
- **Expert computer plan (2026-12-15, NOTHING BUILT, waiting for Tim's go on phases 0–1):** `docs/expert-computer-plan.md` (card counting + sampled-world search, then value net + self-play league on GitHub Actions, trading last).
- Current versions (index.html): style v37, stats.css v1, profile.css/js v1, gamelog v1, engine v10, ai v5, board-art v6, stats.js v1, app v47; tracker iframe `tracker.html?v=15`. Bump the `?v=` of any file you change.
- Live at c71be44 (live-check confirmed 2026-12-03). Tree clean.

## Goal right now
Catan is a playable base game vs computer, 3–6 players, with online rooms and an In-person tracker tab. Nothing open from Tim; 2026-12-03 he asked for a long list of play-screen additions (hand count, stats, pieces left, trade picture, bank, easy trade, wants/auto/block, laptop hand size, fold side boxes): all built and live.

## Status
| Area | State |
|---|---|
| Play vs computer 3–4p (random + beginner board), 5–6p (30-tile board, extra build step) | Live since 2026-10-27 / 10-28 |
| House rules (Settings, all off): friendly robber, balanced board, points 8–13, **Spread resources** (no 3+ same-resource group, `rules.spread`, 2026-12-03) | Live |
| Hard computer rebuilt 2026-12-01 (value function) | vs old Hard: 4p 45.9 % (fair 25), 3p 52.2 % (fair 33). `docs/ai-strength.md` |
| Online rooms (`_online` v2), `ONLINE=true` | ~507 writes / 1,120 reads per 4p game; 5–6p cost not measured |
| In-person play (`tracker.html`) | Live; harbours one-tap, cities, roll take-back, Odds switch, Advisor rings, colours/names, win odds, Past games |
| Odds / Weighted / Mine / Advisor, dots table, dice chart (tap to enlarge), Allowed helpers per game | Live |
| **Stats sheet + time charts** (Stats button beside Dice and in the end heading) | Live 2026-12-03 (`js/stats.js`, engine `st.stats`/`st.hist`) |
| **2026-12-03 play-screen additions** | Hand count box (red at 8+); 5–6p re-deal; road length (laptop opponent cards, your points box, Dice-sheet hands list); pieces left on build buttons (✕ none at 0); trade offer as a picture + swap animation on Accept; Bank row (cards + dev cards left); laptop side boxes fold (– / ▸, `catan.sideMin`) and the other box takes the room; opponent cards condensed (column scrolls, never under the board) |
| **Easy trade** (Settings, off) | ⇄ (badge = offers left) and 4:1 buttons beside your cards: tap give → for → tap get → offer/trade |
| **Trade wants / auto / block** | ★ pick wanted kinds; **auto** button (= Settings Auto-preference) wants what you lack for a still-buildable cost; ⊘ on each opponent blocks their offers. Non-matching offers auto-declined, retried every 1.3 s so the game never waits. Memory only, per game |
| End view (2026-12-09) | Tim: "Once a game finishes, the user wants to be able to see how everything went ... if any mistakes were made or just have a picture of the board". Board was already uncovered at the end (panel below it); added the table-log line (`[data-feed]`, last 30 plays) to the end panel, as during play. `node tests/ui.endview.mjs <url> [out]` (serve first; WebKit 393 + 1280) failed on the old live build (no log button), passes now |
| **Challenge games + game log** (2026-12-14, v2.2) | My stats button (header, shared kit `_profile` 2.0, `elo: false`), switch on top of the New game panel (off by default). A challenge game has no undo, Weighted, Mine or Advisor; quitting = loss. `js/gamelog.js` (pure) writes players, turn order, levels, rules, points, turns + dice luck (cards from dice / expected, kept in `st.lk` after every move), cards collected, blocked, robbed, towns, cities, road, dev cards, knights, trades. Online rooms are logged too (slot `online`, no luck number); **not run on real Firestore**. Tests: `tests/gamelog.test.js`, `node tests/ui.challenge.mjs <url> [shots]`. In-person games are not in this log (they have Past games). |
| **Main menu redesign** (2026-12-21) | Tim 12-20: "I really don't like the catan main menu right now"; go 12-21. The board about to be dealt (or the game left open) lies on the table (`boardPic()`, a still copy with its own `mn-` ids), a gold **Play / Continue** starts at once with the last setup, **Change** opens the setup box (with a benchmark to go on with it reads "vs computer"), then Online · In-person · Stats. Settings = header gear (menu only); Benchmark = button on the Stats page. Model for the shared menu of the other games. Picks Tim hasn't confirmed: gold button, "Change", "Stats", dice icon for In-person. `node tests/ui.menu.mjs <url> [out]` |
| Laptop hand | `#mine` spans board + panel columns bottom-right, cards 62×82 (64 tall ≤700 px height), `fitHand()` keeps it 14 px clear of the hex frame |
| **Live chart spot** (2026-12-18) | Tim: "just the empty space above the opponents boards that is a nice square-like space". Laptop: `livePlace()` in app.js puts `#liveChart` (absolute in `#playView`, `.lc-side`) in the room above the first opponent box, ≤184×230, w/h ≤1.6; under 120 px tall the values go beside the lines (`.lc-tight`); under 80 px (6p at 1024×640) it falls back to the top bar. Phone keeps it in the top bar (no square room there). `node tests/ui.livechart.mjs <url> [out]`: 4 laptop sizes × 3/4/6p + phone, On/Off nothing moves |

## Authorized next steps
- None open. (2026-10-27 online on; 2026-10-28 wave 3: both done.)

## Standing instructions
- Tim (2026-10-27): "I want to make our boardgames the best in every single metric we can." Online: "talk to me before you're going to set something up that requires anything more than the firebase system we already have set up or takes up a large portion of our free plan."
- Tim (2026-10-28): "Just make the games better." Base rules stay the default; variants only behind options. Original art and generic names (no "Seafarers"/extension trademarks).
- Keep the tracker as its own tab (Tim uses it at real tables).
- Tim (2026-11-24): "The two sections should be online play and in-person play"; odds numbers "should be a lever ... and they should never cover the little port simbles"; "a universal back button in the top left"; "Make it very similar to in-person play. The two designs should be virtually the same, but the in-person you touch the specific things manually."
- Tim (2026-11-24): "for online play, don't remove the probability tiles when you're supposed to build a road, always make them available if the user wants them".
- Tim (2026-12-03): laptop hand "You can bleed over into the "board area" without getting too close to the actual board".

## Traps
- **online.js cache stamp:** every import of `js/online.js` uses `?v=e6cebf84` (`_online` 160b244). After a re-copy: new stamp from `node ../_online/tools/stamp.mjs`, bump the importer's `?v=` (and pwa.js `data-version`), then `node ../_online/tools/stamp.mjs --check .` must say OK.
- **Geometry is per board:** engine/ai use `E.geo(st)`, app calls `useGeo()` before drawing. A stray `G.` breaks 5–6p silently.
- **Views have hand counts (numbers), not arrays:** `sum()` accepts both.
- **Dark selects:** seat / Points-to-win `<select>`s draw their own look (iPhone shows a white native box otherwise).
- PowerShell drops empty-string args: ui-check takes `all` instead of an empty "only".
- **Test account:** `claude-test-catan@example.com`, password in gitignored `test-account.local.txt`. `node tests/ui.account-roundtrip.mjs http://127.0.0.1:<port>/tracker.html` writes one real game doc per run.
- `_online` `npm test` sometimes fails `online.test.mjs old` with emulator RESOURCE_EXHAUSTED (flaky).
- **Corner odds in tests:** low corners show `[data-low]` dots, not `[data-sum]`; blocked corners `[data-blocked]`.
- Win-odds model is generated (`tools/winodds-sim.js` → `tools/winodds-fit.js`); never hand-edit `js/winodds-model.js`.
- **In-person saves:** harbour = two `ports` entries `{vertex,type,mate}` (old saves paired by `TrackerBoard.pairPorts`); city = `{vertex,player,city:true}`.
- **tracker.html loads css/style.css:** prefix new In-person classes `ip-`.
- Headless taps on coast edges / harbour circles: tap by position (`page.mouse.click`).
- **Header ◀ on In-person** talks to the iframe by postMessage (`catanTracker`); keep the `canBack` message in step.
- **Builders left stray edits in the MAIN checkout** (3 times by 2026-12-03): check `git status` before merging.
- **Auto-decline:** `autoDecline(c)` must run first in `renderMain`, before any tab check, and keep retrying (key + time) while `st.offer` still waits on you; a one-shot send gets dropped (online send in flight, other tab open).
- **WebKit flex sizing:** a max-content container sizes from content, not flex-basis: hand cards need an explicit `width` (`.rc { width:62px; flex:0 1 auto }`).
- **CSS transitions on re-rendered nodes don't animate:** the trade swap uses `element.animate`.
- Don't put a `//` comment mid-expression in app.js templates (it once commented out a button and broke the module). Check syntax with `node --check` on a `.mjs` copy.
- Port 8793 may be Tim's dashboard: serve Catan on another high port.
- See `CLAUDE.md` Traps (online cost, log `n` field, kit copies byte-identical, `git commit -F` in PowerShell).

## Decisions
(Older ones, 2026-10-27 → 2026-11-30, with full detail: `docs/archive/progress-2026-12-04.md` §Decisions.)
- 2026-12-03 · Auto-decline retries every 1.3 s and runs before tab checks: live build stalled 72 s (`tests/ui.autodecline-flow.mjs`); now never stuck in 90–120 s runs.
- 2026-12-03 · Laptop hand: `#mine` `grid-column: 2 / 4`, z-index 4, cards 62×82; trade tools in `.row2` under the cards with the dev cards; `fitHand()` caps width by the hex slant (`edge = cx + W/4 + (W/4)*min(1, d/(H/2))`). Cards went 21 px → 59–62 px. Phone unchanged (~47 px).
- 2026-12-03 · Folded side box gives its room: chart folded → table fills the column (18 px text); table folded → chart fills it. `#dotsBox.side-grow`.
- 2026-12-03 · Auto-preference button "auto" under ★ (same `S.autoWant` as Settings). Coloured dots on the want button dropped.
- 2026-12-03 · Block ⊘ per opponent (laptop: name row; phone: card's top-left edge, inline cut names to 1–3 letters). Memory only (`app.blocked`).
- 2026-12-03 · Wants: union of ★ picks + auto; with auto on and nothing needed, every offer is declined. Wanted = hold fewer than a still-buildable cost needs, or 0. Not saved across reloads.
- 2026-12-03 · Easy trade: Trade button removed from the build row when on; 4:1 uses your best rate (harbours 3:1/2:1); ✕ cancels (no single-tap undo).
- 2026-12-03 · Trade picture (`offerText` `.tv` grid: You | →← | them (public VP) or "Anyone"); phones one row so Accept stays visible.
- 2026-12-03 · Bank row in dots table (red ≤3); bank count on trade sheet; deck left on Card button.
- 2026-12-03 · Pieces left: corner number on Road/Town/City/Card; 0 = struck label + "✕ none" + disabled ("none left" didn't fit 393 px).
- 2026-12-03 · Road length uses `st.roadLen`; hidden on phone opponent cards (fit-ui failed), shown in the Dice-sheet hands list instead.
- 2026-12-03 · Laptop opponent cards: one row of 5 numbers, LR/LA tags on the top edge, column scrolls (`justify-content: safe center`).
- 2026-12-03 · fixes4: hand count box "N cards" red at 8+; 5–6p re-deal button; Spread resources is Online-only (In-person random board ignores it); `ART.chartPop` enlarged chart (phone Dice sheet chart already full width, no tap).
- 2026-12-03 · Stats: only public facts (never which card a steal took); blocked = what the robber tile would have paid; mid-game Points = shown points; `st.histVp` hidden until over. 4p view 11.4 KB.
- **Tim's call (built plainest, flagged):** all looks/labels of the 12-03 additions (⇄, 4:1, ★/☆, "auto", ⊘, "✕ none", Bank row, fold – / ▸, hand count box, Stats sheet layout).

## NOT verified
- 2026-12-03 additions: real iPhone and real online room (headless WebKit 393 + 6 laptop sizes, local games only). Wants/blocks per game in memory: a reload forgets them.
- Phones with no dev cards: top of the Dice/Stats/Quit bar peeks out above the hand (pre-existing, seen 12-03).
- 6 players on laptops ≤720 px tall: dice chart only ~50 px unless the table is folded.
- Stats: lines with equal values overlap; old saves start charts at the next turn.
- Hard computer: no human games; iPhone speed estimated; win-odds model fitted on old Hard.
- In-person: real iPhone, thumb size of harbour chips, 30-tile Standard harbour order vs a real frame, 320 px.
- Win odds vs real human games; Google sign-in (popup can't run headless).
- Two real iPhones online; 5–6 seat room on real Firestore; 5–6p Firestore cost.
- Whether Tim finds the dark online dots table "virtually the same" as the light In-person one.

## Rejected / parked
- ~~Online rooms off by default~~ · 2026-10-27 · Tim switched them on; `ONLINE=false` turns off.
- ~~5–6 player extension parked~~ · 2026-10-28 · built (wave-3 brief).
- ~~Photo upload button~~ · 2026-10-27 · needed a paid Anthropic key; removed.
- ~~Full-screen confetti finale~~ · 2026-11-25 · Tim: shouldn't cover the screen; small star burst instead.

## Map
- Project: `Code Projects/Board and Card Games/Catan`. Repo `TimothyHadfield/catan-statistics` (public), Pages from main root; a push redeploys. Live: https://timothyhadfield.github.io/catan-statistics/
- Code: `index.html`, `tracker.html`, `js/app.js` (page), `js/engine.js`, `js/ai.js`, `js/stats.js`, `js/board-art.js`, `css/style.css`, `css/stats.css`. Full map in `CLAUDE.md`.
- Unit tests: `node --test "tests/*.test.*"` → **101/101 pass (2026-12-04, ~2 min)**.
- Page checks (serve first, `python -m http.server <port> --bind 127.0.0.1`), all passed 2026-12-03 on c71be44's tree: `tests/fit-ui.mjs <url> <out> [4|6]`, `tests/ui.side.mjs <url> <out>` (12/12), `tests/ui.easy-trade.mjs`, `tests/ui.trade-wants.mjs`, `tests/ui.autodecline-flow.mjs` (~90 s), `tools/ui-check.mjs`, `tools/ui-soak.mjs`, `tests/ui.tracker-inperson.mjs` (~6 min).
