# Catan: chat log

## 2026-10-27 — tracker becomes a playable game (builder, manager brief)
- **Asked:** full base Catan vs measured computers, online via `_online` (with the free-tier guard), `_table`/`_fx` look, trading, robber, dev cards, awards, keep the tracker tab, fix or remove the photo button, phone + laptop layouts.
- **Built:** engine/ai/adapter/app (see CLAUDE.md); tracker moved to `tracker.html`; photo button removed; online built but switched off.
- **Measured:** 21 tests; 400 self-play games per table (js/strength.js); `tools/guard.cjs` writes per online game 952 (2 people) / 1,219 (3) / 1,710 (4); ui-check at 393/320/landscape/1280/1440 no scroll, no errors; ui-soak whole games through the page, 0 illegal moves.
- **Reviewer (one read-only pass vs Colonist) fixed:** discard steppers hidden on phone → tap hand cards; any dev card before rolling; win on own turn after points gained on another's turn; stolen card shown to thief/victim; phone feed sheet; end screen breakdown; 2:1 harbour icons; "next turn" on new cards; "said no" on trades.
- **Open (Tim):** turn online on despite cost? 5–6 players? Offer cap of 3 per turn.

## 2026-10-28 — wave 3: 5–6 players, house rules, Learn videos (builder, manager brief)
- **Asked (Tim):** "Just make the games better" — variants, house rules, YouTube how-to links, iPhone layout. Brief: 5–6 players with extension rules, friendly robber / balanced board / points 8–13 as options, 2–5 verified videos.
- **Built:** per-board geometry (`geo(st)`), 30-tile big board + extra build step, house rules section in Settings, 4 Learn videos in the rules sheet, Green/Brown seats, 6-seat online rooms. Fixed: robbing from a view (tapping a robber tile next to an opponent did nothing).
- **Measured:** 31 tests (10 new, each failed on the old code first); measure.js 300 games/table incl. 5–6p (progress.md); ui-check 4p and 6p at 393/320/landscape/1280/1440 no scroll, no errors; ui-soak 3 six-player + 2 four-player games through the page, 0 illegal moves, 0 errors.
- **Open (Tim):** special build phase vs paired players; balanced/friendly definitions; 5–6p online cost unmeasured.
- **Kit sweep (same day, builder A1):** seat + "Points to win" selects get the dark own-drawn look (appearance none, SVG arrow; WebKit computed `appearance:none`, text #e8eaf0 on #161923); Settings 320 px already had no sideways scroll; 31/31 tests; no coach/pwa kit added (none here).

## 2026-11-24 — Online play / In-person play (manager + 2 builders)
- **Asked (Tim):** tabs "online play and in-person play"; odds numbers on a lever, never covering ports; in-person = one page (board top, Random/Manual, lock hides builder, side resource totals, small exp/actual dice graph, 2–12 boxes); live per-player resource totals online; "weighted" numbers (scarce = worth more); no sums where a settlement can't go; universal back button top-left.
- **Decided:** weight formula clamp(mean/pips, 0.5, 2); Table row shows weights when Weighted is on; weighted corner sums whole numbers; online back only undoes UI + own local moves (online.js has no take-back); in-person game saved in localStorage.
- **Built:** tracker.html rewrite + js/tracker-board.js, js/weights.js, js/undo.js; app.js levers, port token turn, cards box, blocked-corner filter, back button. Merges 8502fbd, then online-tweaks + c3d2289.
- **Verified:** 42/42 `node --test "tests/*.test.*"`; builders' phone-view WebKit 393 px + 1440 px no page/sideways scroll; ui.tracker-save.mjs (save/reload/undo); real online room laptop + headless phone, 12 rolls; my smoke phone-view of merged main: no errors. Live c3d2289.
- **Open:** real iPhone; 320 px for in-person.
- **Later same day (75d0fc4):** Tim: "don't remove the probability tiles when you're supposed to build a road"; "show the totals probability points of each resource in online play, just like for each user"; "Make it very similar to in-person play". Built: odds badges on every open corner whenever Odds is on (look-only during road placement); `dotsHTML` dots table = In-person layout (Weighted switch, icon header, bold Table row, colour dot + towns per player, grey zeros, bold all) + cards column on laptop side (replaced hands box); phone has it in the Dice sheet. 6p feed shows 2 lines so it fits 1280×800. Verified: 42/42 tests; ui-check 4p + 6p all 5 sizes, no page scroll, no errors.

## 2026-11-27 — fit pass (builder, manager brief)
- **Asked (Tim, all games):** "make sure that the user can actually see the full screen and everything" — spacing/sizing only, no restyle.
- **Found (new tests/fit-ui.mjs, crowded 4p + 6p: long names, 20 cards, 5 dev kinds, LR/LA held):** phone/320/sideways dev row scrolled off the side (Monopoly cut, Victory point hidden); LR/LA badges clipped away on phones; with 3 opponents the knights number was cut; 320 px 6p names showed 2 letters. Laptop already fine.
- **Built (style.css v22, CSS only):** dev cards share one row with two-line names (<900 px); "next turn" = tag on the card edge; LR/LA = tag on the opponent's colour bar (<900 px); 320 px tighter seats, colour dot hidden in 5-opponent row.
- **Verified:** fit-ui 4p + 6p all 5 sizes green (failed on old code); 68/68 unit tests; ui-check 4p 5 sizes no scroll/errors.
- **Open:** real iPhone; 320 px board numbers still 8.5–9.5 px (zoom button, unchanged).

## 2026-11-29 — in-person colours, names, win odds, Past games (builder, manager brief)
- **Asked (Tim):** pick which colours play, chance to win from the starting towns and roads; save finished games to the account with history; name each colour.
- **Built (e4865d6):** colour picker + names (tracker.html), `js/winodds.js` + fitted `js/winodds-model.js` (tools/winodds-sim.js, winodds-fit.js), `js/history.js` (device), `js/account.js` (th-board-games), Past games sheet with detail; `_online` rules part 8 (903cc4a, deployed). Plan with accuracy + "how others built it": docs/win-odds-plan.md.
- **Measured:** Brier skill 23/19/15/15% at 3/4/5/6p (total dots only: 14/12/8/9); favourite won 60/50/43/41%; well calibrated.
- **Verified:** 76/76 unit tests (new ones failed on old code first); 16 emulator rules checks fail-first; ui.tracker-winodds.mjs WebKit 393×659 + 1280×800, local and live; real-Firestore round trip with the test account (finish signed out → sign in → move → new device sees it); live-check e4865d6.
- **Open:** Google sign-in untested headless; pre-existing tracker-save corner-sums failure and online.js stamp mismatch (see Traps).

## 2026-11-29 late — two pre-existing breaks fixed (builder, manager brief)
- **Found:** tracker-save "all corner sums shown" was a stale test: 9ab5924 (Tim's summarized odds) draws a soft dot (`data-low`) on low corners instead of a number; the app is right. online.js copy predated `_online` 160b244 (connection-failure messages).
- **Built:** test accepts number or dot, and also checks neighbours of a town are `data-blocked`; online.js re-copied byte for byte (SHA-256 equal), stamp a3d0418b → e6cebf84 in net.js + account.js; net.js v4, app.js v27, account.js v2, tracker.html?v=11.
- **Verified:** stamp --check OK; 76/76 unit tests; ui.tracker-save, ui.tracker-winodds, ui.account-roundtrip, fit-ui (4p, 5 sizes) all ok; ui.online two headless phones on real Firestore (see commit/report).

## 2026-11-30 — In-person: harbours, cities, roll take-back, Odds switch, Advisor rings, side column (builder, manager brief)
- **Asked (Tim):** "producing the ports takes a long time, especially with the two different arms it connects to the verticies. you can't turn settlements into cities. you can't go "back" on rolls if you missclick. there's no setting to remove the odds numbers. the advisor doesn't show where to place things or anything. you have to scroll on the side menu, showing space ineffeciency."
- **Found (measured on 7db694a, headless WebKit):** 9 standard harbours = 49 taps (each arm placed and typed by itself); the site header's ◀ was disabled on the In-person tab and the bar's ◀ is ~540 px from the pad and empty after a reload; in the site the side column overflowed 55 px (6 colours, 1280×720) and 7 px (1024×768), and on the phone the table box cut 1 row (4 colours) or 3 rows (6) with the switches on 2 lines.
- **Built (branch `inperson`):** Port mode with kind chips + one tap per coast edge + Standard button (`TrackerBoard.tapPort / nextPortType / standardPorts / pairPorts`); town → city on a second tap (`city: true`, ×2 in table, Mine and end dots); take-back button in the roll pad showing the last roll + header ◀ bridge (postMessage); Odds switch (`catan.settings.spotOdds`); rings via new `js/tracker-advice.js` → `js/advice.js`, drawn by shared `ART.adviceRings` (Online's `ringsSVG` now calls it; Online board output byte-identical before/after for 4 saved games); side column: switches on one line, phone = one box with table and chart side by side, laptop chart shrinks. Engine: `geo(st)` honours `st.geom`, exports `build` + `BEGIN_PORTS`. Versions: tracker.html?v=13, engine v7, tracker-board v6, advisor v2, board-art v5, app v29, tracker-advice v1 (af86be1, then a follow-up that widens the phone label column so "Table" is not cut by 2 px).
- **Verified:** 84/84 unit tests (8 new in tests/tracker-inperson.test.js, all 8 failed on the old code first); `tests/ui.tracker-inperson.mjs` (WebKit: page alone + in the site, 4 and 6 colours, 1280×720 / 1440×900 / 1024×768 / 393×659) failed on the old code in all six areas, passes now; ui.tracker-save, ui.tracker-winodds, fit-ui re-run; screenshots looked at.
- **Open:** real iPhone; Tim's calls listed in progress.md Decisions (2026-11-30 line); not built: build-button outlines and Road Building advice (need cards).

## 2026-12-01/02 — stronger Hard computer (builder, manager brief "computers a lot better")
- **Asked (Tim):** "could you also deploy a bunch of agents to work on making the computers a lot better at the board and card games? I eventually want to make them all basically perfect, but let's just start with very very good for now, unless you think there's a better path to perfect."
- **Decided:** Catan is not solvable; method = Catanatron-style value function (score every build + needed bank trades from own seat, pick best), plus setup look-ahead, leader robber, 1-for-1 offers (max 2 a turn as before). Brain goes into **Hard** (generic name); Easy/Medium untouched. No engine/save/room changes.
- **Built:** `js/ai.js` Hard section (v4); `tests/arena.js` (seeded, seat-rotated, Wilson 95%), frozen `tests/baseline-ai.js`, `tests/arena-stats.js`, `tests/ai-speed.js`, `tests/ai-fair.test.js`; `js/strength.js` regenerated (v3); `docs/ai-strength.md`.
- **Verified:** old vs old 25.0 % (400 g); new vs 3 old Hard 45.9 % (43.1–48.7, 1200 g); 3p 52.2 % (49.0–55.5, 900 g); 86/86 unit tests (fair-play test also catches a deliberately peeking computer); page headless WebKit 393 + 1440: 12–16 turns vs three Hard, no console errors, no overflow; `tools/ui-soak.mjs` 2 whole 4p games, 0 illegal moves.
- **Open:** see progress.md NOT verified (no human games, real iPhone speed, online room, win-odds model fitted on old Hard).

## 2026-12-03 — game stats + time charts (builder, branch `stats`, manager brief)
- **Asked (Tim):** "Add data on more things like total resources blocked by rober, times stollen, etc. As well as time charts where you can see how a variety of things and quantity changed/grew for each player throughout the game (and if you hover over a specific point it maybe shows details on it."
- **Built:** engine `st.stats` (public counters per player) + `st.hist` (one row per finished turn) + `st.histVp` (hidden points, view drops it until game over), all created on first use (old saves load); ai.js look-ahead copies set them to null. New `js/stats.js` + `css/stats.css`: "Stats" sheet = measure picker + one line per player + hover/tap tooltip + counts table. Buttons: "Stats" next to "Dice" in the table bar, and in the end screen heading next to "New game".
- **Verified:** `tests/stats.test.js` (8; 7 failed on the old engine, the 8th passes vacuously there), 94/94 tests; headless WebKit whole games 4p + 6p at 393×659 and 1440×900, end screen + mid-game, tooltip by hover (laptop) and tap (phone), no console errors, no page or sheet overflow.
- **Open (Tim's call):** placement, measure list, wording, table rows; see progress.md Decisions.
