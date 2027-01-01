# Traders & Barbarians Hard: net + whole-turn search (branch `tb-ai`)

## WHERE THIS STANDS (2026-12-31, 23:50 local): built, rehearsal playing, round 0 waiting in the queue

- `ck-run/tb-reh` started 23:32 (run 53101094058). `ck-run/tb-g0` waits in `../keep-busy/queue.json` behind four `deep-run` entries of 4 jobs each.
- **One engine for all of round 0: both runs play on `ep-base/tb-g0` = 28844844. Don't push that base again and don't merge main into it.** Main moves to f9a7092 (engine 18, adapter 8, tb 6, list 17; new games carry `st.rec`). Merge main only when a release is prepared, with tb 7 and `list.js` above 18, and leave `st.rec` out when whole end states are compared.
- Tests 12-31: 57 of 57 (all `x-tb*`, `x-ep-ai`, `x-sea-ai`). Five planted faults (two hidden-card peeks, wrong points, a refused move, a changed Medium) each made `x-tb-ai.test.js` fail.

- Worktree `C:/Users/timha/AppData/Local/Temp/claude/wt/catan-tb-ai`, branch `tb-ai`. Same method as `ep-ai-log.md`.
- **The live game is unchanged by this branch**: no net is embedded, so Hard still plays as the first version, move for move (`tests/x-tb-ai.test.js`).
- Built: the new Hard in `js/x/tb-ai.js` (276 numbers in, plays only once `TRAINED` holds a net), frozen `tests/tb-ai-old.js`, the `tb` kit in `tools/x/kits.cjs`, trick bots in `tools/x/ck-trick.cjs`, settings `tools/x/tb-g0.json`.
- Next: round 0 (`ck-run/tb-g0`, base branch `ep-base/tb-g0`). Read it with `node tools/x/ck-run.cjs wait tb-g0`. **Nothing after round 0 goes into the queue before the lead has the numbers.**

## The first Hard, measured 12-31 (laptop, all seats Hard, 6 games per setting)
All five scenarios and the plain board, 2 to 6 players, without and with harbourmaster + events + friendly robber: **every game finished, 0 timeouts, 0 refused moves.** Median 0.4 to 0.9 ms a move, slowest 29 ms. Median turns: 2 players 20 to 41, 3 players 40 to 85, 4 players 47 to 98, 5 and 6 players 49 to 92 (traders shortest, attack and caravans longest).

## Bars (fixed 12-31, before the first game)
One new Hard against old Hards (`tests/tb-ai-old.js`), all six boards in turn (none, fish, rivers, caravans, attack, traders), each small variant in half of the games; 95% intervals.
| Bar | Seed, games | Result |
|---|---|---|
| Round 0, 4 players, each net: which one is better, and is it worth a second round (aim 60%+) | 710, 2,880 | |
| Round 0, net g0a at 2 and 6 players, a first look | 711, 713, 1,440 each | |
| 4 players: lower bound above 35%, no scenario proven under an even share | 721, 4,000 | |
| 2 players (share 50%), 3 (33.3%), 5 (20%), 6 (16.7%): lower bound above the share | 722, 723, 725, 726, 3,000 each | |
| trick bots one against three new: no lower bound above 25% | spam 731, hater 732, hoard 733, gold 734, 3,000 each | |
| WebKit 393 px, 4 and 6 players: p95 of a move under 1 s aimed for, 1.5 s at most | laptop | |
| headless Chromium slowed 6 times, 4 and 6 players: p95 under 1.5 s | laptop | |
| Easy and Medium the same move for move; refused moves 0; the base game and the other expansions unchanged; nothing hidden read | tests | |

The four bars from 721 on are for the net that is picked, never for choosing it. Learning games: seed 700 (round 0). Rehearsals: 790 to 799, never counted.

## Rehearsals (small, never counted as strength)
- Laptop, 360 games to learn from, all of data, training and arena: runs through, 0 refused moves. The net is far too weak to play (5 of 72 and 3 of 40 wins against three old Hards), though its prices make sense (town +2.1, city +1.9, a card about +0.05 in log-odds; roads too dear).
- It caught two faults: in the learning games the computer got no base answer and only ended its turns (211 turns a game in place of 58, now `next` in the `tb` kit), and the trainer loaded the computer without the rules.
- `ck-run/tb-reh` (`tools/x/tb-reh.json`): 10,000 games, one job, 480 arena games on seed 795. **If its net does not clearly beat the laptop one, look for a fault in the search or the numbers before believing round 0.**

## Round 0
`tools/x/tb-g0.json`: 120,000 games of the old Hard with random gifts (4 jobs, about 2 h each), nets g0a (learns mostly from later positions, td 0.3) and g0b (more from who won, td 0.7), then the arena games of the first two rows above. About 16 job-hours, 5 to 6 h from its start.

## How it works (where it differs from Explorers)
- `lookH` is the seat's own view plus its own cards and fish. Dice, draws and stolen cards are means over what the seat can tell (`drawn`, `cardOf`, `stealGain`, `attacked`, `fought`), never the real deck.
- After the plan for the turn, the best three positions are judged once more with the wagon's journey or the knights' march behind them (`finished`).
- Bids, votes, wagons, barbarians, gifts and neutral pieces are answered by trying each answer on a copy. Offers that were already answered are still handled by the first version's code.
- Two players always play the game for two (two throws, neutral seats, tokens).
