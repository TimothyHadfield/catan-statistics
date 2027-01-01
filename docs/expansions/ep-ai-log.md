# Explorers & Pirates Hard: net + whole-turn search (branch `ep-ai`)

## WHERE THIS STANDS (2026-12-31, 22:40 local): g2a passed every strength and speed bar, release branch `ep-ship`

- **All runs read 12-31 22:10, 0 refused moves, 0 timeouts.** Release = branch `ep-ship` (main 7a33c44 + this branch, `ep` v 8, `list.js?v=15`; 7 and 14 are taken by `catan-next`): unit tests and Explorers page tests on GitHub, auditor, then main. Auditor 12-31: GO (all 14 results recomputed from the raw files, net identical). Explorers training pauses here as a choice of priority: the gain over the parent fell from 18 points to 5, and Traders & Barbarians needs the computers more. It can go on later, round 0's games are kept.

- **Round 2 done (run 52867916739, `ck-run/ep-g2`, 13,500 games, 0 broken, 0 refused): all three nets beat g1c.** g2a 29.4% (27.1-31.8) against three g1c, g2b 28.2% (25.9-30.6), g2c 27.9% (25.7-30.3); 25% = equal. Picked: **g2a**, the best against the parent. A small step (round 1 was +18 points over its parent), so the training is nearly used up.
- **g2a's gates: the table "g2a's gates" below, seeds written before the first game.** Because g2a was the best of three, it must also beat g1c once more on a new seed.
- Runs `ck-run/ep2-gate-1` to `-4` (settings `tools/x/ep2-gate.json`, base branch `ep-base/gate-g2a`) through `../keep-busy/queue.json`. Read: `node tools/x/ck-run.cjs get ep2-gate-1`.
- All pass = prepare the merge and report to the lead, who ships. One missed = g1c stays.
- Round 0's games (246 MB) are safe until 2027-03-01: "Kept games" below.

### g2a's gates (bars and seeds fixed 12-31 10:00 UTC, before the first game)
One g2a against old Hards (`tests/ep-ai-old.js`), as for g1c, and against g1c (`nets/g1c.json`). 95% intervals.
| Bar | Seed, games | Result |
|---|---|---|
| **4 players against three g1c: lower bound above 25%** | 616, 4,000 | **passed: 30.3% (28.9-31.7)**, lowest scenario s4 28.4% (run 53069708458) |
| 4 players against three old: lower bound above 35%, no scenario proven under an even share | 611, 4,000 | **passed**: 77.1% (75.8-78.4), lowest s1 64.1% (same run) |
| 2 players (share 50%): lower bound above it | 612, 3,000 | **passed**: 80.4% (79.0-81.8) (same run) |
| 3 players (33.3%) | 613, 3,000 | **passed**: 86.7% (85.4-87.9) (same run) |
| 5 players (20%) | 614, 3,000 | **passed**: 66.9% (65.2-68.5) (run 53074286640) |
| 6 players (16.7%) | 615, 3,000 | **passed**: 59.0% (57.3-60.8) (same run) |
| trick bots one against three g2a: no lower bound above 25% | spam 621, hater 622, hoard 623, gold 624, 3,000 each | spam **passed**: 23.9% (22.4-25.5), hater **passed**: 24.9% (23.4-26.5) (run 53074286640); hoard **passed**: 0.4% (0.2-0.7); gold **passed**: 25.6% (24.1-27.2) (run 52950936726) |
| 2, 3, 5 and 6 players against g1c: not proven worse (upper bound not under the even share) | 632, 633, 635, 636, 3,000 each | **passed**, all four better: 58.1% (56.3-59.9), 39.9% (38.2-41.7), 23.7% (22.2-25.2), 19.5% (18.1-20.9) (run 53077484244) |
| WebKit 393 px, 4 and 6 players: p95 of a move under 1 s aimed for, 1.5 s at most | laptop | **passed**: p95 53 ms with 4 (4,294 moves, longest 134) and 53 ms with 6 (5,274, longest 256); refused 0, page errors 0 |
| headless Chromium slowed 6 times, 4 and 6 players: p95 under 1.5 s | laptop | **passed**: p95 582 ms with 4 (4,129 moves, longest 1,173) and 411 ms with 6 (5,282, longest 1,049); a seat's whole turn p95 3.7 s and 2.3 s, longest 6.4 s |
| Easy and Medium the same move for move; refused moves 0; base game and the other expansions unchanged; nothing hidden read | tests | tests on `ui-run/ep2-1`; "nothing hidden read" is by code reading only (same code as g1c, Hard gets a filtered view), no test changes the secrets and compares the moves yet |

### Kept games
Round 0's games (artifact `data-0`, 246,261,121 bytes) were copied on 12-31 to run **52943849771** (`ep-keep/g0`), same name and same size, kept until **2027-03-01**. A new training round puts that id in `reuse` in place of 52503290796, whose own copy goes on 01-05.

## Before that (12-31, 00:55 UTC): g1c went live, round 2 was training

- **Released: net g1c is the live Hard**, merge c0779ec on main (`ep` v 5, `list.js?v=10`; `app.js?v=86` not touched). All bars below passed. Before the merge: 453/453 unit tests on the merged code; Explorers page tests 236 passed, 0 failed (run before main's v5.1 came in, not again after). After it: the live files are the same as the repo's, and 1,509 moves on the live site in WebKit at 393 px had p95 124 ms, 0 refused, 0 page errors. Not checked: a real iPhone.
- **Next: round 2 (run 52867916739, started 12-31 00:09 UTC).** Its nets have to beat g1c, the live one: lower bound against three g1c above 25%, then all the bars again on new seeds. `tests/ep-ai-old.js` is still the first Hard, not g1c.
- The lines below are older; where they say "waiting" or "being gated", the lines above count.
- Worktree `C:/Users/timha/AppData/Local/Temp/claude/wt/catan-ep-ai`, branch `ep-ai`, made from main f012b7e.
- Built: the new Hard in `js/x/ep-ai.js` (plays only once a net is embedded in its `TRAINED` line; until then the old Hard plays), the frozen old computer `tests/ep-ai-old.js`, the `ep` kit in `tools/x/kits.cjs`, trick bots, `tools/x/jobs.cjs` (counts the repo's unfinished jobs, cap 18), test `tests/x-ep-ai.test.js` (fails on purpose until a net is in).
- **Round 0 done: 58.6% (56.0-61.1) against three old Hards**, 1,440 games (an even share is 25%), no scenario under 50%. Run 52503290796 (`ck-run/ep-g0`), net `g0b.json` in its report (kept until 01-28).
- **That net is embedded in `js/x/ep-ai.js`** (finished change, not a half one): `tests/x-ep-ai.test.js` passes with it, 3 of 3 (26 wins of 40 against 9 for the old one in the same seat; Easy and Medium the same in 9,772 moves; six players 19 ms a move, slowest 450 ms on a busy laptop). Not done with it yet: the other bars below on new seeds (2, 3, 5, 6 players, trick bots), the slowed Chromium time, the other `x-ep*` tests, the page test.
- **Round 1, first try (run 52702749465, `ck-run/ep-g1`): failed, no result.** With six players, five port towns can take up all 15 harbour corners (every third one), so the sixth player had no legal move. A hole in the live rules (`js/x/ep.js`), not in the tools: fixed on main in ed80ea5 (such a corner is no longer offered) with a test, merged into this branch. Games 11291 and 12527 of that run got stuck; they now finish. The arenas failed only because there were no nets.
- **Round 1 done (run 52766781122, `ck-run/ep-g1-2`, 13,500 games, 0 broken): the best net is g1c, 75.9% (73.6-78.0) against three old Hards and 42.8% (40.2-45.3) against three g0b.** Its nets are in the run's report (kept until 01-29). **g1c is now embedded in `js/x/ep-ai.js` and is being gated for release on its own** (Tim wants each finished piece live as it lands; round 2 trains beside it and has to beat g1c). Gate runs `ck-run/ep-gate-1`, `-2`, `-3` (settings `tools/x/ep-gate.json`, seeds 511-515 and 521-524, base branch `ep-base/gate`) wait in the queue above round 2. Speed: `tools/x/webkit.mjs` (393 px, p95 under 1 s aimed for, 1.5 s at most) and `tools/x/slow.mjs` (the bar below). All pass = merge main in, all tests, page tests, `ep` v and list.js v up, merge to main. One missed = not shipped.
- **Round 2: `ck-run/ep-g2`, settings `tools/x/ep-g2.json`**, parent g1c, waiting in `../keep-busy/queue.json` (base branch `ep-base/g2` = this branch + the workflow + g1c). g2a = from g1c, all games; g2b = from g1c, new games only; g2c = wider 256,64, from nothing, all games. About 3 h once started, no laptop needed. Read it with `node tools/x/ck-run.cjs wait ep-g2`. It reuses games of rounds 0 and 1: round 0's are deleted 01-05.
- A single broken game is left out, counted and shown in the report; over 2% (and over 3) fails the job.
- Left: round 2 and so on until two in a row gain nothing; two nets averaged against one; then for a better net the same release steps as for g1c.
- Round 1, `ck-run/ep-g1`, settings in `tools/x/ep-g1.json`: 24,000 games of g0b against itself, three nets: g1a (from g0b, all games), g1b (from g0b, new games only), g1c (wider 192,48, from nothing, all games), each against three old Hards and three g0b. Next: the best one is the parent of round 2, the same way.

### g1c's gates (all passed)
| Bar | Result | |
|---|---|---|
| WebKit 393 px on the laptop (load 35-100%), p95 of a move under 1 s aimed for, 1.5 s at most | 4 players 96 ms, longest 422; 6 players 146 ms, longest 579 | passed |
| headless Chromium slowed 6 times, p95 of a move under 1.5 s | 4 players 1.03 s, 6 players 0.99 s, longest 2.1 s (load 73-100%) | passed |
| 4 players, lower bound above 35%, no scenario under an even share (seed 511, run 52847023269) | **75.1% (73.8-76.4)**, 4,000 games, refused 0; s1 67, s2 76, s3 82, s4 74, s5 77 | passed |
| 2 players (share 50%), seed 512, run 52856791331 | 75.9% (74.3-77.4), 3,000 games; lowest scenario s5 66% | passed |
| 3 players (share 33%), seed 513, same run | 82.4% (81.0-83.7), 3,000 games; lowest s1 77% | passed |
| 5 players (share 20%), seed 514, run 52852188896 | 64.7% (63.0-66.4), 3,000 games; lowest s4 53% | passed |
| 6 players (share 17%), seed 515, same run | 54.5% (52.7-56.3), 3,000 games; lowest s4 47% | passed |
| trick bots against three g1c, no lower bound above 25% (seeds 521-524, runs 52852188896 and 52853546191, 3,008 games each) | spam 23.6% (22.1-25.2), hater 24.9% (23.4-26.5), hoard 0.1%, gold 24.7% (23.2-26.2) | passed |
| base game, Islands, Cities and Knights, Variants unchanged | 10,340 moves of seeded games (three levels mixed) identical to main b563c7c | passed |

Refused moves: 0 in all of these games. (Run 52847023269 gave no numbers for 2 and 3 players: the arena's counting tripped over the neutral seat; the tool was fixed and the same seeds played again.)

At 6 times slower many moves reach the time limit `MS: 900`, so a very slow phone plays somewhat weaker than the arenas say (not measured), and a seat's whole turn takes about 6 s there (p95), 9.4 s at most.

### Next commands
```
node tools/x/ck-run.cjs get ep-g0                        # unpacks g0b.json to %TEMP%/claude/ck-res/ep-g0
node tools/x/start.cjs ep-g1 tools/x/ep-g1.json 5 6 nets/g0b.json=<that path>/g0b.json   # waits until 5 jobs fit, starts it, waits for the report
node tools/x/ck-run.cjs get ep-g1-2                      # state, or the report (also unpacks the nets to %TEMP%/claude/ck-res/ep-g1-2)
node tools/x/ck-embed.cjs a.json b.json --x ep           # at the end
```
A run's settings are the file `ck-run.json` on its branch: `git show origin/ck-run/ep-g1:ck-run.json`.

### Bars (new seeds, 95% intervals, one new Hard against old Hards)
4 players lower bound above 35% (aim 60%+); no scenario proven worse than an even share; above even at 2, 3, 5 and 6 players; trick bots against three new Hards: no lower bound above 25%; p95 of a move under 1.5 s in headless Chromium slowed 6 times; Easy and Medium the same move for move; nothing hidden read. Training stops when a round's lower bound against its parent is under 25%.

## What it is
292 numbers about the table (no tile or corner numbers) -> nets of 128,32 neurons -> beam search over trading and building, and a second one over the whole sailing part of the turn. Turning over a tile counts as the mean over what the box still holds (the box is public, `st.x.ep.secret` is never read). One computer for all five scenarios and 2-6 players.

## Checked while building (measured on the laptop)
- The computer's own quick moves (landing, raiding, loading, walking, turning over) against the rules, in 5 games with a random net: 8,700 moves, 0 different; 1,512 box counts, 0 wrong.
- `ck-data.cjs` asks the computer directly for ep: the same file byte for byte as through the page's adapter, 3 times as fast.

## Everything tried
Share of wins at 4 players. "vs old" = against three old Hards; "vs parent" = against three of the version before, 25% = equal.

| What | Result |
|---|---|
| round 0: 48,000 games of the old Hard with random gifts, learning from later positions | **58.6% (56.0-61.1)** vs old, 1,440 games; s1 50, s2 60, s3 72, s4 55, s5 55; refused 0 |
| round 1 g1a: from g0b, all games | 72.5% (70.1-74.7) vs old; 37.6% (35.1-40.1) vs parent g0b |
| round 1 g1b: from g0b, new games only | 69.8% (67.4-72.1) vs old; 40.3% (37.8-42.8) vs parent |
| round 1 g1c: wider 192,48, from nothing, all games | **75.9% (73.6-78.0)** vs old; s1 66, s2 75, s3 83, s4 75, s5 80; **42.8% (40.2-45.3)** vs parent; 8 ms a move |
