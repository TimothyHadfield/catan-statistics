# Islands Hard: net + whole-turn search (branch `sea-ai`)

## WHERE THIS STANDS (2026-12-29, 07:10 UTC)

**The computer is finished; two checks are not: the 6-player and trick-bot games.** Training has stopped by the rule (round 3 vs its parent: 24.2% and 25.6%, lower bounds under 25%). All numbers below are from GitHub Actions, one new Hard against old Hards (`tests/sea-ai-old.js`), 95% intervals, on seeds not used for any choice, with the final version.

| Bar | Result | |
|---|---|---|
| 4 players, lower bound above 35% | **67.3% (65.8-68.8)**, 3,600 games | passed |
| no map proven worse (4 players, share 25%) | shores 59, four 66, fog 63, desert 54, world 68, tribe 71, cloth 74, wonders 75, pirates 77; lowest lower bound 49% (desert) | passed |
| 3 players (share 33%) | 69.6% (67.3-71.8), 1,620 games | above share on every map |
| 5 players (share 20%) | 52.4% (49.9-54.9), 1,500 games | above share on all 5 maps |
| 6 players (share 17%) | run `sea-v3q`, 52469367309 | **running** |
| trick bots against three new Hards (nobody above 25%) | spam and hater: same run 52469367309; hoard and pirate: **not started** (no room under the 16-job cap) | **open** |
| time, headless Chromium slowed 6 times, p95 of a move under 1.5 s | 4 players 0.72 s, 6 players 0.73 s, one game per map. Not slowed: p95 42 ms, max 391 ms | passed |
| Easy and Medium identical | 5,528 moves, all nine maps, net embedded | passed |
| nothing hidden is read | test in `x-sea.test.js`, net embedded | passed |

Rare long tail on the 6-times-slowed processor: a move up to 7.2 s and a seat's whole turn up to 18 s (4 players), measured before the time limit `MS: 900` went in; with it (6 players) up to 4.7 s and 12 s. The limit only stops the look-ahead, so it caps no other work.

### Left before merging and shipping
1. Read the running games: `node tools/x/ck-run.cjs wait sea-v3q`
2. Count unfinished jobs over all runs (cap 16); with room for 2: `node tools/x/ck-run.cjs push sea-v3r tools/x/sea-last.json`, then `node tools/x/ck-run.cjs wait sea-v3r`
3. Good if 6 players is above 17% and no trick bot's lower bound is above 25%.
4. Merge. **One conflict, in `index.html`**: keep main's lines, but `js/engine.js?v=16` and `js/x/list.js?v=7`. `js/engine.js` merges by itself. After it: `node --test tests/x-sea.test.js`, `tests/x-sea-ai.test.js`, `tests/x-ck.test.js`, `tests/engine.test.js`.
5. `git push origin --delete ck-run/sea-v3q ck-run/sea-v3r`

### Not verified
- The merge result itself (only that `index.html` is the one conflict).
- A real iPhone. Time on it is reasoned from the slowed laptop.
- 3 refused moves in 3,600 four-player games: which seat made them was not looked up. Two earlier ones came from the old computer in the cloth map. The page then plays a legal move, so no game gets stuck.
- The page test ran complete at laptop size (179 pass, 0 fail). At phone size every check passed, in an earlier run that later died on a page-load timeout in the laptop part, and before `PT` went from 0 to 0.05.
- The unit tests outside `x-*` ran before that same `PT` change (all passed; they don't load this file).

## What it is
230 numbers about the table (no tile or corner numbers) -> two nets of 128,32 neurons, averaged (rounds 2 and 3) -> beam search over the whole turn. One computer for all nine maps and 3-6 players.

Other files touched: `js/engine.js` (`xLongest` remembers its last answers, same results), `tools/x/*` (now for ck and sea; ck's data, training, arena and embedding give the same output as before), `tests/x-sea.test.js` (one check of Hard moved from a board where nobody has towns, which can't happen, to a real start; the new Hard failed it on the old board).

## Everything tried
Share of wins at 4 players. "vs old" = against three old Hards, 1,440 games; "vs parent" = against three of the version before, 25% = equal.

| What | Result |
|---|---|
| first nets trained on the laptop (few games) | 10% and 22% vs old: worse |
| 40,000 games with random gifts, without / with learning from later positions | 31.9 / 40.7 vs old |
| round 1: 64,24 (two ways) / wider 128,32 | 53.9, 54.4 / 57.2 vs old |
| round 2: pooled games / fresh games only | 62.5 / 61.4 vs old; 29.8 / 26.7 vs parent |
| round 3: from the parent / from nothing | 64.2 / 63.9 vs old; 24.2 / 25.6 vs parent: no gain, stop |
| Monopoly played (it never was) | about +3.6 points vs old |
| takes trades sooner (ACC .07, LEAD .2) | 63.0 against 59.7 vs old: kept. ACC .3/LEAD .5 54.3, ACC 0/LEAD .1 57.1 |
| more first towns tried (S1 14) | 59.8 against 59.8: no gain |
| no setup by the net / no offers (round 0 net) | 36.9 / 38.3 against 40.7 |
| **two nets averaged** (rounds 2 and 3) | **29.4 (27.9-30.9) vs the best single one, 3,616 games: kept** |
| three nets averaged | 25.9 (24.5-27.4) vs two: no proven gain |
| wider search (W 8, MAX 60, D 8), one net / two nets | 26.1 (24.3-28.0) / 25.6 (24.2-27.1): no proven gain, slower |
| a point in hand counts extra: 0.05 / 0.12 / 0.25 | 25.4 (24.0-26.8) / 25.4 / 23.8. 0.05 kept: no stronger, but it no longer puts off a +3 island town (5 of 26 times before, 0 of 23 after) |

**The 7.4 s move** seen in Cities and Knights: laptop load plus code not warmed up yet, not the position. The same 12 games gave a longest move of 1,629 ms on a busy laptop and 227 ms on an idle one, and slow Islands positions replayed took 60-150 ms against 300-600 ms the first time. The 7.4 s move itself was not caught again, so this is the likely cause, not proof.
