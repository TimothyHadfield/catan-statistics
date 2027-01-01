# Master: the look-ahead computer (tracks A2 to A7 and C of the 48-hour plan)

For the next Claude. Owner: builder `look`. Governing file: `Board and Card Games/docs/48h-plan.md` (the lead edits it). How the look-ahead came to be: `docs/look-live-plan.md`; how it works: `docs/own-deep-plan.md`.

## Current state (keep this block true)
- **12-31 17:05: A5 passed (all three trick bots). A5b passed: against three Masters GS wins 14.9%, v5.1 16.3%. ** **12-31 22:14: A2 read, MISSED (section A2): Master stays on v5.0's network.** The state column of the "Runs" table is older than this line: all A2 runs are complete and read (new-old1 = 53065094621).
- **12-31 22:25, the lead, after the auditor: A4 first** (stage 1, section A4), then C2 (Master in the Benchmark), the site's clock with settings by kind, A6 (three players). Track B is closed. C1: v5.2's half plays; **Master's half waits until A4 has decided which Master stays.** A7 waits.
- **12-31, late: all four jobs are built.** A4 stage 1 is playing. C2 (section C2) and the clock by kind (end of section A4, switched off) are on `master-look`, ready for review. A6's tools, bar and seeds are ready (section A6). Open: the two laptop measurements (Benchmark waits, three games with `more`).
- Expert v5.2 (net A) is live since 12-31. Master stays on v5.0's network until A2 says otherwise: `MASTER.weights` and `.tag` in `js/own/look-client.js`.
- **Name (job 1):** merged and live (main 9011df3). Tim, 12-31: "Let's name this new model Master for now. Grandmaster is saved for our final version that is as perfect as we can get it." Only what a person sees: the chip, the seat choice, the setup line, the My stats row. Stored values stay (`level:'expert', ahead:1`, `catan.ahead`, tag `expert@v5.1-ahead/s30m`), so old games open.
- **Run tooling:** branch `master-run` (worktree catan-mrun, from `d27d85b`). It fetches GS on GitHub, so it is never merged into main. Its head `3918707` is the base of every queued A2 and A5b run: don't move it. New tools go on `master-next` (same worktree, built on it). Reader: `tools/own/master.js`, tests: `tests/master.test.js`.
- Runs: table "Runs" below. Queue: `keep-busy/queue.json`, started every 10 minutes by itself.

## Players
- **look16** = today's Master at a fixed amount of thinking: v5.1's network (run 52555582770, artifact net-52555582770-3, sha256 1a8ef284...2704), 16 worlds, 4 moves, 2 rounds, halving, all decisions. The site thinks by the clock (8 to 32 worlds).
- **plain** = Expert v5.1. **gs** = the strongest public computer (its code and weights only on GitHub). **v42** = Expert v4.2.
- **lookA / lookR2** = look16 with net A (run 52916520136, artifact net-A, sha256 1a945372...f64c) or net R2 under it. Everything else the same. The look-ahead asks this network for its own moves, for everybody's moves in the played-out worlds and for the value.

## A2: a better network under Master
- **Question:** is look-ahead with the new network stronger than look-ahead with today's?
- **Which network, fixed now:** one candidate only. R2 if R2 beats A in the instant test (run 52940000241, seed 5061, 40,000 games each: lower bound of the paired difference above 0), otherwise A. That number is read by `own-deep`, not chosen here. **Read 12-31: R2 minus A = +0.34 (-0.13 to 0.81), so the candidate is net A (`lookA`).**
- **Games:** each side one seat against three, on the same boards and seats.

| Against three | Boards that exist (today's side, seeds 5091 to 5093) | New boards | Each side |
|---|---|---|---|
| v5.1 | 5091: 2,000 | 5110: 6,000 | 8,000 |
| GS | 5092: 2,000 | 5111: 2,000 | 4,000 |
| v4.2 | 5093: 2,000 | 5112: 2,000 | 4,000 |

- Today's side of 5091, 5092 and 5093 was played in runs 52903682285, 52903694523 and 52905552528 and was read then (37.2, 37.05 and 45.0%). It is used again only if a replay of 48 games of each, with the tooling of this branch, gives **every recorded number the same**. If one number differs, today's side is played again there. Knowing today's side says nothing about the difference; the candidate has played none of these boards.
- **Bar:** pooled difference D = 0.5 x (vs v5.1) + 0.25 x (vs GS) + 0.25 x (vs v4.2), which is the plain average over the 16,000 games. Its variance is the same weights squared times each difference's variance, a board's four games counting as one draw. **Pass = lower 95% bound of D above 0 AND no opponent whose upper bound is below 0.** Read once, when all 32,000 games are there (`master.js --pooled` refuses a set with a hole).
- If it passes: ship rule of the 48-hour plan (hidden cards, longest round under 15 s, unit and page tests, lead). If not: today's network stays, and it is not run again.
- **Read 12-31 22:14, once, all 32,000 games: MISSED.** `lookA` minus `look16` pooled **-0.63 (-1.62 to 0.35)**. Against three v5.1 -0.76 (-2.18 to 0.66; 38.0 against 38.8%), GS +0.73 (-1.16 to 2.61; 38.3 against 37.6%), v4.2 -1.73 (-3.70 to 0.25; 42.4 against 44.1%). Net A is stronger than v5.1 without thinking (+2 to +3) and gives nothing under the look-ahead.

## A5: trick bots against three Masters
- One of `tests/bots/trade-spammer.js` (seed 5113), `robber-hater.js` (5114, it goes for the seat after its own), `seven-hoarder.js` (5115) against three look16. 500 games each, on Hard's moves otherwise.
- **Bar: upper 95% bound under 10%, each bot.** Both intervals (Wilson, by board) are worked out and the wider one counts. Above it: find the hole and fix it before anything else ships.
- **Hoarder, read 12-31 06:20 (run 52953538472): PASS.** 2 wins of 500, 0.4% (0 to 1.45), 4.8 points on average.
- **Spammer and hater, read 12-31 07:05 (run 52953504846): PASS both.** Spammer 13 of 500, 2.6% (1.3 to 4.4), 5.4 points; hater 8 of 500, 1.6% (0.5 to 3.1), 5.6 points. **A5 is done and passed.** It shows that the trick on top of Hard's moves opens no hole; a strong player using it was not tested, and the hater only goes for the seat after its own.

## A5b: the table a person faces
- One GS (seed 5116) and one v5.1 (seed 5117) against three look16, 2,000 each. The same GS on the same boards against three v5.1 (5116, 2,000). One v5.1 against three v5.1 needs no games: it is 25% by symmetry (in 2,000 games it would come out between 23 and 27).
- **Bar: upper bound under 25%, each challenger.** Reported as the distance to Tim's goal: how often a strong challenger still wins against three Masters, and how much that is below what it wins against three v5.1.
- **Read 12-31 17:03, all four runs together, once: PASS, both.** 2,000 games each, the wider of the two 95% intervals.

| One of these against three | wins | (95%) | below an equal seat's 25% |
|---|---|---|---|
| GS against three Masters | 14.85% | 13.3 to 16.5 | 10.2 points |
| v5.1 against three Masters | 16.25% | 14.7 to 17.9 | 8.8 points |
| GS against three v5.1 (same boards as the first row) | 22.1% | 20.3 to 24.0 | 2.9 points |

- **GS wins 7.25 points less (4.95 to 9.55) against three Masters than against three v5.1.** A third of its wins are gone. v5.1 loses about 8.8 points against the 25% it has among its own kind (by symmetry, not played).
- **Distance to Tim's goal:** a strong computer still wins about one game in six or seven against three Masters. That is a computer's number; people are not measured. Master here is `look16` (v5.0's network, a fixed 16 worlds), not the site's clock.

## A3 and A4: fewer questions, better settings
- **A3 (no new games):** from the stored looks and the leak maps. Start = 8 worlds at all looks. A choosy rule or picked worlds must beat it at equal questions.
- **A4:** screened offline with `settings()` in `tools/own/leak.js` on leak maps 52773404450 and 52773439149, today's exact form first: 6 moves, the choosy rule, picked worlds, combinations. **One** candidate is fixed here, then tested at A2's sizes and with A2's bar on seeds 5120 (v5.1), 5121 (GS), 5122 (v4.2). "3 turns on" is dropped.
- **EXPLORATORY: about 55 settings were tried on the same maps, so the best numbers below are flattered. Say so wherever they are quoted. Nothing is shown until the one candidate meets fresh boards.**
- **First screen, 12-31 03:15 to 03:25 (laptop, `tools/own/screen.js` and `share.js` on `master-run`, 938 self-play games, 9,389 decisions).** Points a seat and game, all kinds added up; by the win output, then by real wins. A sum over kinds in self-play, **not a win rate**.
  - Today 17.6, 60,000 questions. 8 worlds: -2.3 for 50%. 6 moves: +0.95 (0.4 to 1.6) for 107%, so little. 1 turn on: the same by the win output for half the questions, but less by real wins (-1.6).
  - **Openings and building give half of the points (9.2 of 17.6) for 16% of the questions;** end of turn, discard and tile give almost none for theirs.
  - **Trusting the network less (c 0.003 to 0.005 in place of 0.01) costs nothing:** +0.8 to +1.3, by real wins +1.4 to +2.6. With 32 worlds it helps more.
  - **Together (openings and building: 10 moves, up to 95% sure, 32 worlds; everything else 16 worlds, 1 turn; c 0.005): +3.8 (2.1 to 5.3) for 85% of today's questions,** by real wins +2.5 (-0.5 to 5.5).
  - Light form (the same idea with 16 and 8 worlds, c 0.01): +2.9 (1.4 to 4.3) over 8 worlds everywhere with 90% of its questions, by real wins +2.5 (0.3 to 4.6). **A3's bar is met on stored looks**, a little flattered since the split was thought of on the same games; shares chosen on four fifths of the games and scored on the rest give 17.8 against 15.3 at 50%.
  - The choosy rule (drop an answer that is clearly behind) is worth little by itself: +0.25 for 87%.
  - Picked worlds can't be judged from these maps (they hold results, not the worlds). Left out.
- **Rules, fixed 03:35 before reading `aside-run/master-screen1` (sets `mixed.json`, `light.json`):** A4's candidate = the setting with at most 105% of today's questions and the highest average of the two gains (win output, real wins); if a simpler one (no choosy rule) is within 0.3, the simpler one. The light form (A7) = the same with at most the questions of 8 worlds, and its lower bound against 8 worlds above 0.
- **Read 12-31 03:58 (run 52950791723). By now about 85 different settings were tried on these maps: exploratory, the winner of many is flattered.**
  - **A4's candidate = `lookD`** (set "D ..., c 0.003"): openings and building 32 worlds, 2 turns; everything else 16 worlds, 1 turn; everywhere up to 10 moves, share at least 1%, no look above 95%, c 0.003, halving. +5.4 (3.2 to 7.5) over today by the win output, +4.0 (0.4 to 7.8) by real wins, for 99% of the questions. Second within the limit: A, c 0.003 (+4.1, +3.5, 85%). The choosy rule needs 134% and more: out.
  - **Light form (A7) = `lookL`** (set "openings 32, building 16, rest 8 at 1 turn, c 0.003"): over 8 worlds everywhere +4.6 (3.1 to 6.1), real wins +4.5 (2.2 to 6.8), 97% of its questions. **A3's bar is met on stored looks**, nothing played yet.
  - Exact numbers: `tools/own/sets/mixed.json` and `light.json` on `master-run`; both are plain `plans` for own-deep.js, no new code.
- **A4's rules, from the auditor, 12-31 22:20, before the screen below and before any game (they replace the older order and entries):**
  - **Today's side is `look24`**, today's form at 24 worlds, because the live Master really looks at 22 to 25 on average. Both sides on v5.0's network (A2 missed). Both sides new.
  - **First a screen on the stored looks:** if `lookD`'s lower bound over today's form at 24 worlds isn't above 0, A4 isn't played.
  - **Two stages,** games a side (the first games of each seed are stage 1):

| Against three | Seed | Stage 1 | Stage 2 | Together |
|---|---|---|---|---|
| v5.1 | 5120 | 3,000 | 5,000 | 8,000 |
| GS | 5121 | 2,000 | 2,000 | 4,000 |
| v4.2 | 5122 | 2,000 | 2,000 | 4,000 |

  - **After stage 1: STOP if the pooled difference (weights 0.5, 0.25, 0.25, as in the bar) is below 0, otherwise GO ON.** It never passes early. The reader (`master.js --a4-stage1 DIRS`) says only those words; no number of stage 1 is looked at. The runs themselves are `sealed`: their logs and summaries say which games were played, not how they went.
  - **After stage 2: A2's bar on the whole set,** read once (`master.js --a4 DIRS`): lower bound of `lookD` minus `look24` above 0, and no opponent whose upper bound is below 0. Stopping early only for a bad result can't make a false pass more likely.
  - **During stage 1** the site's clock learns moves, turns and c by kind, and 3 whole games are timed on the laptop: openings and building must reach a middle (median) of 24 worlds within 15 s, or stage 2 is cancelled.
- **The screen, read 12-31 22:22 (run 53093489153, sets `clock24.json` and `clock32.json` on `master-next` 192756b): A4 may be played.** `lookD` minus today's form at 24 worlds **+3.12 (0.74 to 5.45)** by the win output for 66% of the questions; **by real wins +0.94 (-3.06 to 4.97), so not shown there.** 24 minus 16 worlds +2.30, 32 minus 24 +0.24. Same maps as the screens above: exploratory, flattered.
- **Entries:** `node tools/own/entries.js BASE a4-1` and `... a4-2` on `master-next` (BASE e6cf4eb or later). 6 and 8 runs, at most 4 jobs each. Reckoned from the walls under "Runs" and the questions asked: stage 1 about 68 job-hours, stage 2 about 84. `look24` against v5.1 is the longest, about 3.7 hours a job. Rehearsed with 8 games a side on spare seed 5198 (`deep-run/a4-try`; only whether it runs was looked at).
- **Tested** (`tests/master.test.js`, 7 tests, each seen failing against a planted fault): both stages together are exactly the bar's games, the settings are the screen's, STOP at -0.0125 points, a hole stops the reader, a sealed run shows no result.

- **The site's clock by kind: built, switched off** (`5a86877`). `MASTER.form` in `js/own/look-client.js`: `today` (unchanged, checked by a fixed sum over its numbers) or `more` (= `lookD`). To switch on: `form` to `more` **and** a new `tag`. One whole game each on a GitHub computer (run 53095537977), `more`: openings and building median 32 worlds, longest round 11.3 s, none over 15; `today`: 32 and 28, longest 13.0 s. **That is not the laptop.** The three games that decide stage 2, on the lead's word, with slot1.lock and 4 GB free: `node tools/look/bench.mjs --runs "site/0:7001/all,site/0:7002/all,site/0:7003/all" --form more` (prints `openings`, `build`, `both`, `longest`, `over15`).

- **Laptop, `more`, 12-31 late, merged version (`ec1a160`):** every game with the battery's state (Win32_Battery BatteryStatus: 1 = on battery, 2 = plugged in). Bar: middle of 24 worlds for openings and building, no round over 15 s. A pass on battery counts; a fail on battery decides nothing and is repeated plugged in (the lead).

  | Game | Power | Laptop busy before the game | Openings | Building | Longest round | |
  |---|---|---|---|---|---|---|
  | 7001 | battery, 54% | **98%** (other builders' work) | 8 | 23 | 12.7 s | misses on worlds; decides nothing |
  | 7002 | battery, 43% | 14% | 32 | **20** | 13.0 s | misses on building; decides nothing |
  | 7001 | plugged in, 48% | 5% | 32 | 32 | 11.8 s | **passes** |
  | 7002 | plugged in, 53% | 19% | 32 | 24 | 12.5 s | **passes**, exactly at the bar |
  | 7003 | plugged in, 59% | 20% | 24 | 32 | 12.6 s | **passes**, exactly at the bar |

  **Bar met, all three games plugged in (1-1, 00:02 to 00:11; clock of `829213d`).** No move left to the plain Expert, no round over 15 s. On battery it is too slow for 24 worlds.

- **The notice that waits for OK and the 15 s clock** (`tests/ui.look-notice.mjs`, run 53101148311, notice open for 20 s at its default setting, the live site `f9a7092` and master-look): **no time is lost**, same tables a look, no move left to the plain Expert. The opposite did happen: answer a 7 at once, leave the notice open, and its 20 s were added to Master's time (28 s left instead of 8), because `longer()` also counted while the clock stood still. Fixed in look-clock.js `?v=3` (`829213d`); ships with C2. The 1.2 to 1.7 s gained in the robbery case came from the test: loading the table opened a notice of its own, whose wait was given back too. **Before and after the fix, run 53103745914:** the old clock let that round go on for 19.2 s after the OK, over the 15 s; with the fix 9.6 s, all checks pass. The live site keeps the old clock until C2 ships. Last check of master-look with main `3450dcf` (`0d373fa`, run 53105470716, with the font step): 675 unit tests and ten page tests pass; `ui.stats` fails 6 of 7978 on a phone (six players, 4 px), the same 6 on main alone.

## A6: Master at other tables (bar written 12-31, before any of its games)
- **Question:** does today's Master (`look16`) win more there than what the site seats there today (the base)? One table at a time, `three` first.
- **Games:** one Master against a table of the base, and one base in the same seats on the same boards. 2,000 a side (2,001 with three players: 667 boards, each played from all three seats). Read once, when complete.
- **Bar: Master minus base, lower 95% bound above 0,** a board's games counting as one draw. Before a table is opened on the site, also: longest round under 15 s there and the hidden-card check at that table. No extension, no second try.

| Table | Seed | Base | Note |
|---|---|---|---|
| `three`: 3 players | 5123 | v5.1 | ready |
| `balanced`: balanced board | 5124 | v5.1 | ready; the site offers Master here already, untested |
| `spread`: spread resources | 5125 | v5.1 | ready; offered already, untested |
| `beginner`: beginner board | 5126 | v5.1 | ready; offered already, untested |
| `friendly`: friendly robber | 5127 | v4.2 | ready; v4.2 is what plays there, v5.1 doesn't cover this rule and its input can't show it |
| `open`: Open table | 5128 | v5.1 | **only on branch `master-open`** (from master-next `366ee63`, with main's engine.js, ai.js, adapter.js, expert.js, own-encode.js, own-player.js and own-deep.js, unchanged). Entry `docs/entries/a6-open.txt` there, not queued. The network never learned asks, so both sides play through the page's trading layer (`traded` in teacher.js). master-next still refuses this table |
| `points13`: 13 points to win | 5133 | v4.2 | added 01-01, same bar, before any of its games; branch `master-open`. The network's input can't show the target, the look-ahead's played-on games do end at 13 |
| `notrades`: No trades | 5134 | v4.2 | added 01-01, same bar, before any of its games; branch `master-open`. The look-ahead used to imagine offers there and stopped with an error; fixed in own-encode.js on that branch only (`noTrades`). **The live site can't hit it (`aheads` wants Standard trading), but this fix must go along if the table ever opens** |
| `threehard`: 3 players, the other two are Hard | 5135 | v5.1 | added 01-01 before any of its games, because `three` passed: Master and v5.1 each against two Hards, 2,001 a side, **same bar** (Master minus v5.1, lower bound above 0). Needed before 3 players opens; Tim's answer too |
| `openhard`: Open table, the other three are Hard | 5136 | v5.1 | added 01-01 08:30 before any of its games, because `open` passed: same bar; branch `master-open` 6ebccf3 |
| `friendlyhard`, `notradeshard`: the other three are Hard | 5137, 5138 | v4.2 | added 01-01 10:30 before any of their games, because `friendly` and `notrades` passed: same bar; branch `master-open` |
| rehearsals | 5129 | | |

**Results.** `friendly` (run 53137802853, read once 01-01 10:28, complete, 2,000 a side): **PASS, +16.85 (14.76 to 18.94)**; Master 41.85% (39.71-44.03) against three v4.2, v4.2 25.0%. `notrades` (run 53159279215, read once 01-01 10:28, complete, 2,000 a side): **PASS, +12.05 (9.75 to 14.35)**; Master 37.05% (34.75-39.35). `open` (run 53128426946, read once 01-01 08:28, complete, 2,000 a side): **PASS, +12.45 (10.49 to 14.41)**; Master 37.45% (35.35-39.59), v5.1 25.0%. `threehard` (run 53141136390, read once 01-01 08:28, complete, 2,001 a side): **PASS, +7.15 (4.69 to 9.6)**; Master 74.2% against two Hards, v5.1 67.1%. So 3 players has passed both of its tests; before it opens: longest round under 15 s, the hidden-card check, and Tim's answer. `three` (run 53120590318, read once 01-01, complete): **PASS, +15.4 (13.4 to 17.4)**; Master 48.7% (46.5-50.9), v5.1 33.3%; a third is even. `spread` (run 53126163830, read once 01-01 05:58, complete, 2,000 a side): **PASS, +12.85 (10.88 to 14.82)**; Master 37.85% (35.75-40.0), v5.1 25.0%; the site offers Master there already. `balanced` (53126150405, read once 01-01 06:30, complete): **PASS, +13.4 (11.31 to 15.49)**; Master 38.4%. `beginner` (53127150940, read once 01-01 06:30, complete): **PASS, +14.0 (11.85 to 16.15)**; Master 39.0%. Both are offered already too.

- **Tools** (master-next `5e1a0bb`): `table: { players, rules }` in a games part, the C++ network also for three, `node tools/own/master.js --a6 TABLE DIRS`, `node tools/own/entries.js BASE a6-TABLE`. Runs are `sealed`. `tests/tables.test.js`, 7 tests, 5 planted faults each fail.
- **First entry:** `docs/entries/a6-three.txt` on master-next (1 run, 4 jobs). Reckoned from 6 rehearsal games in 1.9 minutes: about 8 to 11 job-hours, a rough number.
- On the site Master is still offered at 4 players only (`farHere` in app.js, `aheads` in expert-client, `time()` in own-look.js); opening 3 players is page work for after a pass.

## C1: which decisions still lose games (written 12-31, before any of its games)
- **Question:** where does Master still give away win chance, and does it show again on new boards? And which of v5.1's known leaks does **v5.2** still have (the lead, 12-31, before any game: v5.2 is what people face now)? Answer: at most five leaks each. No strength number comes out of this.
- **Which games:** four of the same player at the table, exactly as in the strength tests, so every game has one winner and three losers and both kinds are always there. Nothing is chosen by result.
- **Which decisions:** drawn by chance (from the game's number) per kind out of all four seats' decisions, about 24 a game; how many of each kind is fixed in `WANT_C1` (leak.js). The draw does not look at who won; that is only written beside each one.
- **What a decision costs:** every answer worth a thought (up to 6, openings 10, and always the one given) is played on from the same 64 made-up tables (openings 96) to the end. Best answer picked on one half of the tables, its lead over the answer given scored on the other half: the network's win chance at the player's 4th next turn, real wins beside it. Times how often the kind comes up = **win points a seat and game**.
- **v5.2 (net A, no look-ahead): tested on the list from v5.1's older maps.** The same rule on the 938 games of 52773404450 and 52773439149 (read long ago; run 53027708277, a folder = a half) gives these five, win points a seat and game (95%): **which cards to offer 4.98 (3.19 to 6.77), what to build 4.95 (3.66 to 6.24), first town 3.31 (2.52 to 4.10), bank trade 2.16 (0.98 to 3.34), second town 2.10 (1.72 to 2.49)**. The new games draw only these five kinds (17.5 a game). **v5.2 still has a leak = above 0 with 2.33 standard errors (one side, five looks) and real wins the same way.** A leak that doesn't repeat may be gone because of the new network or may never have been real; these games can't tell which (nor can they rule out one that is only smaller than they can show).
- **Master: what counts as a leak that repeats (fixed; 6 groups and 16 kinds = 22 looks):** (1) above 0 on all games with the interval widened for 22 looks (3.05 standard errors in place of 1.96), (2) above 0 in each of the two halves, which are different seeds, and (3) real wins point the same way. Listed by size, at most five; a kind that passes stands in for its group. Everything else is "not shown", never "no leak".
- **Won and lost games** are shown side by side, and why it went wrong (did not look / the better answer was not among those tried / tried it and chose another). Both are descriptions, tested nowhere.

| Player | Seeds and games | Runs, jobs | Job-hours |
|---|---|---|---|
| Master, on the network A2 leaves | 5150: 128, 5151: 128 (the two halves) | 2 runs of 4 | about 25 |
| v5.2 | 5152: 80 | 1 run of 2 | about 6.5 |

- **Sizes cut 12-31 17:05, before any of these games:** the trial on seed 5199 (53027346352, 53028233547; 8 games each, only the time was looked at) took 21 and 19 process-minutes a game, more than reckoned. The first sizes (344 and 120 games) would have cost 43 job-hours, over the 20 to 30 of the 48-hour plan. Intervals get about a sixth to a fifth wider.

- **Read once a player, when its games are complete:** `node tools/own/c1.js --read own@look16 5150:128 5151:128 DIRS` (or `own@lookA`) and `--confirm "offer cards,build,town1,bank,town2" own@v52 5152:80 DIRS`; both refuse a hole. `--count` shows only which games are there; the run's own summary prints no result either.
- **What it can't see:** the tables are played on by the same network, so an error it makes everywhere looks like no error. Reckoned from the older maps' errors, Master's games show a leak from about 1 point a seat and game (openings), 2 (bank, tile, end, dev) or 3.5 (building, offers) up; smaller ones stay "not shown".
- **Tool:** `tests/c1.test.js` (4 tests; 5 planted faults each fail it): the map plays the very same game as the strength tests' table, a planted leak is found, one in a single half is not, none where there is none.
- **Entries, ready and not queued:** `node tools/own/entries.js 450ec80 c1 old|new` on `master-next`.

## C2: Master as a level in the Benchmark (built 12-31, `e711ddf`, test fix `d24713e`; not merged)
- **Checked on GitHub, phone 393 px and laptop width** (runs 53094601394 and 53095537977): all unit tests, `tests/ui.bench-master.mjs` with screenshots, and three planted faults (shown on a phone, other worlds, lost moves) each make it fail. Waits between turns at 16 worlds on the runner: 1.9 to 6.6 s. **Not measured on Tim's laptop** (the browser lock was taken); above 15 s there it becomes 8 worlds (`WORLDS` in js/bench.js) and the yardstick below is the wrong one.
- **Laptop, 16 worlds, one whole game, 12-31 23:01, `ec1a160`** (`node tools/look/bench-page.mjs`): on battery (BatteryStatus 1, 58 to 55%), how busy the laptop was is not known (98% a minute later). 15 rounds, **longest 28.2 s, three over 15 s**, middle 9.7 s; Master made every move itself, 133 looks of 16 worlds, none cut short. **A fail on battery decides nothing** (the lead): repeat plugged in, on a quiet laptop. If it fails again: `WORLDS` = 8 and a new yard entry. `yard.txt` waits. The same game on a GitHub computer: 18 rounds, longest 13.2 s, middle 6.3 s (run 53097756190).
- **The same, plugged in (BatteryStatus 2, 43 to 47%), 12-31 23:59, 18% busy before: passes.** 14 rounds, longest 13.5 s, none over 15, middle 8.4 s; 117 looks, all of 16 worlds, none cut short, every move Master's own. So `WORLDS` stays 16 and `yard.txt` stands. On battery a round can still go over 15 s (28.2 s seen).
- **New on the page:** opening the Benchmark on a laptop now also times it for Master once (about 1.5 s, loads v5.0's weights), as the New game page does.
- **The level list, 1-1 (app.js 108, style.css 57): Master always stands there**, greyed out on a row of its own with the seat list's words: "computer only", "checking speed", "computer too slow or busy" (`maWhy`; only the device counts, a Benchmark game has its own fixed rules). It changes in place when the check ends; a failed check is asked again after 30 s while the page is open and the window is shown (also in the New game box). Picked last time: it stays shown as picked and Start waits; never Hard in its place, and Start takes the level shown. A Master game set aside keeps its place: Resume waits, the menu lists it greyed with the reason and keeps Play free; its entry in the game log stays open (it was settled as given up on a device that couldn't play it). Once the worker fell silent three times in a visit, the reason stays until a reload, as before. Test `tests/ui.bench-list.mjs` (a stand-in worker; fails 17 checks on `3111b3f`).
- **Yardstick:** tool `tools/own/yard.js`, entry `docs/entries/yard.txt` (master-next): 1 run, 4 jobs, about 13 to 14 job-hours. Rehearsed (run 53095002173): 10 games in 8 minutes on 4 cores, and their stored moves rebuild all 10 games on the site's engine. When read: `node tools/own/yard.js --file js/bench-data-master-v5.1.js master-v5.1 expert@v5.1-ahead/s30m/w16 10 100 DIRS`, then the script line in index.html. Until then the level says "Yardstick pending".
- Below is the plan as it was written.
- **What Tim gets:** "Master" beside the other levels: the same 20 deals, his points against three Masters, its own score line. Laptop only, like the look-ahead itself.
- **Its own series for each version:** level id `master-<version>` (the version from `MASTER.tag`, today v5.1), so keys `catan.bench.master-v5.1`, `.game` and `.r<deal>`. A new Master starts a new series beside the old one, as Expert's versions do. Existing keys, Hard's format and Expert's series are not touched.
- **Replays:** `.r<deal>` keeps every move already (deal, level, build, moves) and the engine rebuilds the game from them. So a Master replay needs no computer at all and opens on the phone too.
- **To change:** `js/bench.js` (`version`, `label`, `cpuLevel` and the list of levels learn the new id; seats get `ahead:1`) and `js/app.js` (the look-ahead is switched off in Benchmark games today, `far = !app.bench && ...`; let it through for this level only). On a phone or a slow laptop the level is not offered.
- **Fairness:** the site thinks by the clock, so a slower laptop plays a slightly weaker Master. For a series that compares games of different days, **a fixed amount (16 worlds, as measured) is better than the clock**; the longest round must stay under 15 s on Tim's laptop, or it is 8 worlds.
- **The yardstick** (what four Masters score on the same deals, `bench.yml`): v5.1's was 300 games on each of 20 deals. With Master in all four seats that is about 79 job-hours; 100 games a deal is 26. **First yardstick (agreed by the lead, 12-31): 100 games on deals 1 to 10 (13 job-hours), shown with its real number of games; deals 11 to 20 when he gets there.** It is wider by 1.7 times than v5.1's 300. Over 40 job-hours needs a review first.
- **Tests:** a finished game replays to the same end; Hard's and Expert's stored games read the same before and after; a phone never shows the level; the yardstick's file has the version in it.
- **Order:** not before A2 has decided which network Master has.

## A7: the phone form (written 12-31, before any of its games)
- **Built and measured only. Not switched on for phones** before Tim's speed.html number from the iPhone.
- **Player:** `lookL` as fixed under A4 (openings 32 worlds, building 16, everything else 8 worlds and 1 turn, c 0.003). Its network and its plain twin's are the same one, the network A2 leaves under Master, so the difference is the look-ahead alone. Played after A2 is read.
- **Bar: lookL minus its plain twin above 0 (lower 95% bound) against each of the three**, on the same boards and seats, read once when complete. No Hard here, as in the 48-hour plan.

| Against three | Seed | Games a side |
|---|---|---|
| v5.1 | 5130 | 2,000 (if the network stays v5.1's, the twin is 25% by symmetry and isn't played) |
| GS | 5131 | 2,000 |
| v4.2 | 5132 | 4,000 (at 8 worlds the gain was only +4.35, 1.5 to 7.2) |

- **Cost:** about 20 job-hours, from A1's 8.8 for two tests of 2,000.
- **Also written down, no bar:** questions to the network a look, a move and a round (average and longest). With Tim's number (questions a second on the iPhone) they give the seconds a round. `games.js` counts a look, a move and a game today, **not yet a round: add that before the first A7 game** (counting only, moves unchanged, shown by a replay).
- **Check against A1** (`docs/look-live-plan.md`: 91,580 and 117,660 looks of real games, other data than the screen's): 8 worlds everywhere won +12.4 (10.3 to 14.5) against v5.1 and +4.35 (1.5 to 7.2) against v4.2; 8 minus 16 worlds is +0.2 (-2.8 to 3.2) and -2.6 (-6.5 to 1.4), not settled.
  - Agrees: openings are 5 to 6% of the looks and 32 to 41% of the gain, and lookL spends its extra worlds there.
  - Doesn't use: discard, victim, robber's tile, before the roll and end of turn are 30 to 34% of the looks for 5 to 9% of the gain. lookL still looks there, at 8 worlds and 1 turn. If it passes but is too slow on the phone, dropping those is the first cut, as a new form with its own games. The form is not changed now.

## Runs
Costs are from walls measured on 12-30: 2,000 games of one look16 seat = 6.6 (v5.1), 7.4 (GS), 9.8 (v4.2) job-hours. All parts save every minute and stop by themselves at 300 minutes; a piece that is missing is played again by its game numbers, nothing else.

| Run (branch) | What | Jobs | Run id | State |
|---|---|---|---|---|
| aside-run/master-tests1 | unit tests of `9533dc5` in 2 parts, page tests `ui.master.mjs` and `ui.look.mjs` with screenshots | 3 | 52949693611 | 467 unit tests pass; pages pass but one phone check, whose test gave the phone a laptop's timing note |
| aside-run/master-tests2 | page tests of `0664086` (only that test changed) | 1 | 52950728737 | all pass, both widths |
| aside-run/master-screen1 | offline screens mixed and light | 2 | 52950791723 | read, see A4 |
| deep-run/master-replay | 48 stored games each of 5091 to 5093 | 3 | 52950850918 | read: 144 of 144 games the same in every recorded number, so today's old side counts |
| deep-run/master-tricks | A5: spammer, hater | 4 | 52953504846 | read |
| deep-run/master-hoard | A5: hoarder; A5b: GS against three v5.1 | 3 | 52953538472 | read |
| deep-run/master-face-gs1, -gs2 | A5b: GS against three look16 | 4 + 4 | 52960777360, 53004644682 | read |
| deep-run/master-face-v51a, -v51b | A5b: v5.1 against three look16 | 4 + 4 | 52965424355, 53011909189 | read |
| deep-run/master-today-v51a, -v51b | A2, today's side, seed 5110 | 4 + 4 | 53020441112, 53058788744 | v51a complete, v51b playing |
| deep-run/master-today-gs, -v42 | A2, today's side, seeds 5111 and 5112 | 3 + 3 | 52970934371, 52972460639 | complete, not read |
| deep-run/master-new-v51a, -v51b | A2, the candidate (net A), seed 5110 | 4 + 4 | 53058798740, 53058807654 | playing |
| deep-run/master-new-gs, -v42 | A2, the candidate, seeds 5111 and 5112 | 3 + 3 | 52980934942, 52995766724 | complete, not read |
| deep-run/master-new-old1, -old2 | A2, the candidate, seeds 5091 + 5092, and 5093 | 4 + 3 | -, 52998779583 | old1 queued, old2 complete, not read |
| aside-run/bench-master1 | C2: unit tests, `ui.bench-master`, 5 older page tests | 4 | 53094601394 | pass, but `ui.bench-versions` at laptop width: the test counted Master's timing worker as Expert's; fixed in `d24713e` |
| aside-run/look-clock1 | the clock by kind: unit and page tests, planted page faults, one game a form | 4 | 53095537977 | pass; the run is red because the planted-fault script counts a fault caught by a timeout as not caught |
| deep-run/yard-try-v5.1 | C2's yardstick, 10 games | 1 | 53095002173 | read, all 10 rebuilt |
| aside-run/bench-versions1 | the fixed test, and the old one on main | 2 | 53096720982 | both pass, both widths |
| deep-run/a6-try | A6's rehearsal, seed 5129, three players and friendly robber | 4 | 53096749621 | runs, no game missing, results not looked at; C++ and JS networks agree with three players (0.00003), the planted fault fails |
| aside-run/look-merge1, menu1 | master-look with main c429e65: unit tests, nine page tests | 4 + 2 | 53097756190, 53099432811 | pass; `ui.menu`'s list of levels was out of date (fails on main too), corrected in `167b59b` |
| aside-run/ep-fit1 | branch `ep-fit`: Explorers' action box on a phone, before and after | 4 | 53097967906 | before 13 failures, after none |
| deep-run/a6-open-try | the open table's rehearsal, seed 5129 | 2 | 53098702575 | runs, no game missing, results not looked at |

## Not verified, and things to know
- The list of games in My stats says Master from the build tag (`shownFoe` in gamelog.js; the page rewords the kit's list, saved records untouched). It can't tell: a game left early (no tag saved), and which seat was Master at a mixed table with two or more Expert seats. A table of Expert seats of which only some were Master counts as Master. The kit's "Level" filter and its Levels tab still put Master under Expert.
- **Download results only with `gh run download ID -p 'part-*'`.** A plain download of a deep-run also brings `gs-flat`, GS's weights, which may never be on the laptop. It happened once (12-31 04:05, run 52950850918, scratch folder); deleted within minutes, never used or committed. **Cause fixed in `master-run` `3918707`:** each job that plays GS converts the weights itself (`tools/gs-web/weights.sh`, 5 seconds) and must get the sums in `weights.sha256`; artifacts hold results only. Same bytes as before (run 52954358530). Every run from A5b on uses it; `master-hoard` still made the old artifact, which lapses after a day.
- 8 worlds against three v5.1, played: 37.4% (35.3 to 39.5), 2,000 games, run 52943875656 (builder `look-live`); 16 worlds had 37.2% on other boards. For A7; A4's candidate stays as fixed.
- **Nothing heavy on the laptop** (it ran out of commit memory at 03:27): unit tests and screens go to GitHub, `aside-run/**` with `.github/aside-run.json` on `master-run`. A local job over 200 MB or a minute needs 4 GB free; browser tests one at a time with the lock `wt/_slots/slot1.lock`.
- Master's network, offer limits and tag are named in `js/own/look-client.js` (`MASTER`).- Nothing is measured against people.
- When a second look-ahead ships, My stats would show two rows called "Master" (its name is made from "ends with -ahead"): give the row a version then.
- A Master seat whose worker dies plays today's Expert; the chip then says "E v5.1".
