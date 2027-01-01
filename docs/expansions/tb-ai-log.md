# Traders & Barbarians Hard: net + whole-turn search (branch `tb-ai`)

## WHERE THIS STANDS (2027-01-01, afternoon): g1c is SHIPPED (main 8dcbefe, live 01-01 11:45 local). Round 2 is CLOSED, no gain: training of this expansion stops for good

- **Round 2's pick, read once 01-01 (`tb-g2p-b`, 53215052686, seed 742, 2,880 games each against three g1c, 0 refused): g2a 25.5% (23.9–27.1), g2b 25.8% (24.3–27.5).** g2b would be the pick. The confirming 4,000 games on seed 757 were NOT played, the lead's call: going on needs a share of at least 28%, above g2b's whole interval (*reasoned*: about a 2% chance, less after picking the better of two), so they could not change the decision. Seed 757 stays unused. g1c stays live. The bullets below are history.

- **Round 2 now (16:15):** `ck-run/tb-g2` (run 53188162325) is complete and checked: 20,000 games, 0 refused, 0 broken, both training logs 8,572,459 positions. The first pick run `ck-run/tb-g2p` (53214215989) **failed before any game**: both net artifacts hold the same g1a and g1c (equal sha1), and `cp` refuses to write a file twice. Fixed in `ep-base/tb-g2p` = b24bc5e (c5a6fb7 with a copy loop; nothing else changed). The same settings and seed play as **`ck-run/tb-g2p-b`**, sent by keep-busy.
- **Read the pick, once, when it is complete:** `node tools/x/ck-run.cjs wait tb-g2p-b` (from any checkout of `tb-ai`).
- **Rules:** the higher share is picked; if neither is above 25%, training stops. The pick then plays 4,000 games against three g1c on seed 757 (`ck-run/tb-g2q`: the same base (b24bc5e) and settings with one arena entry, the picked net). **On to release bars only with a lower bound above 25% AND a share of at least 28%; otherwise training of this expansion stops for good. No round 3 under 30%.** Release bars need new seeds, written here first.
- The worktree `C:/Users/timha/AppData/Local/Temp/claude/wt/catan-tb-g1` (4913620) can go once round 2 is closed.

Older, for the record:
- g1c's release commit 8dcbefe = main 5e82e22 + g1c, tb 9, `list.js` 23. Before it g0b: 0165fca = main 5ea7fdf + g0b, tb 7, `list.js` 20.
- **Fixed since (green on 8dcbefe): the phone page test at 393 px was red, on main too**: "action box cut by 5 to 17 px" (the action box runs under the hand when a card row stands below it). GitHub, same test: this branch 5 scenarios (run 53141768622), main before the guides (4803e3f) 5 and main with them (5ea7fdf) 6 (run 53142586598). So not from g0b. Not checked: whether a real iPhone shows it. Another builder fixes it.
- Round 1: `tb-g1d` done (20,000 games, 1,390,466 positions, 0 refused); `tb-g1` (run 53138515141) done: 1,374,722 more positions, each net learned from all 7,239,567. `tb-g1p` and `tb-g1o` read. All runs of this round start from the tree at 4913620.
- Older notes, still true where they don't speak of g0b's bars as open:

- **Round 0 done (run 53120614094): g0b 64.3% (62.5-66.0), g0a 62.6% (60.8-64.3) against three old Hards**, 0 refused, 0 timeouts. Picked by that arena: **g0b**. It is embedded in `js/x/tb-ai.js` on this branch only; main has it only once every bar below has passed.
- g0b's release bars: `ck-run/tb-gate` (settings `tools/x/tb-gate.json`), read once, when it is complete: `node tools/x/ck-run.cjs wait tb-gate`. Then the laptop bars and the tests.
- Round 1: "Round 1" below. Its games: `ck-run/tb-g1d` (first half), then `ck-run/tb-g1` (second half, training).
- Round 0's games (run 53120614094, 450 MB) would be deleted 01-08; `ck-run/tb-keep` copies them for 60 days ("Kept games").
- **At most 4 open jobs of this branch at once, waiting ones included** (20 open jobs block every site's publishing). `par` only limits the running ones: the rest of a run still stand in GitHub's line. So no run with more than 4 jobs in a step, one run at a time, and the next one only when the last is finished. (`tb-gate` and `tb-g1d` broke this: 25 open jobs together.)
- Order: `tb-gate` and `tb-g1d` finish, then `tb-keep`, `tb-g1` (games and training), `tb-g1p` (round 1's bar), `tb-g1o` (a look).
- **One engine for rounds 0 and 1 and g0b's bars: the code of `ep-base/tb-g0` = 28844844 (don't push that base again), the same as this branch's 4913620, with g0b in it.** Main (4803e3f) was merged after that for the release, so **round 1's runs are started from a tree at 4913620**: `git worktree add --detach C:/Users/timha/AppData/Local/Temp/claude/wt/catan-tb-g1 4913620`. Main moves to f9a7092 (engine 18, adapter 8, tb 6, list 17; new games carry `st.rec`). Merge main only when a release is prepared, with tb 7 and `list.js` above 18, and leave `st.rec` out when whole end states are compared.
- Tests 12-31: 57 of 57 (all `x-tb*`, `x-ep-ai`, `x-sea-ai`). Five planted faults (two hidden-card peeks, wrong points, a refused move, a changed Medium) each made `x-tb-ai.test.js` fail.

- Worktree `C:/Users/timha/AppData/Local/Temp/claude/wt/catan-tb-ai`, branch `tb-ai`. Same method as `ep-ai-log.md`.
- Built: the new Hard in `js/x/tb-ai.js` (276 numbers in, plays only once `TRAINED` holds a net), frozen `tests/tb-ai-old.js`, the `tb` kit in `tools/x/kits.cjs`, trick bots in `tools/x/ck-trick.cjs`, settings `tools/x/tb-g0.json`.

## The first Hard, measured 12-31 (laptop, all seats Hard, 6 games per setting)
All five scenarios and the plain board, 2 to 6 players, without and with harbourmaster + events + friendly robber: **every game finished, 0 timeouts, 0 refused moves.** Median 0.4 to 0.9 ms a move, slowest 29 ms. Median turns: 2 players 20 to 41, 3 players 40 to 85, 4 players 47 to 98, 5 and 6 players 49 to 92 (traders shortest, attack and caravans longest).

## Bars (fixed 12-31, before the first game)
One new Hard against old Hards (`tests/tb-ai-old.js`), all six boards in turn (none, fish, rivers, caravans, attack, traders), each small variant in half of the games; 95% intervals.
| Bar | Seed, games | Result |
|---|---|---|
| Round 0, 4 players, each net: which one is better, and is it worth a second round (aim 60%+) | 710, 2,880 | **g0b 64.3% (62.5-66.0)**: none 43.5, fish 69.8, rivers 71.9, caravans 51.5, attack 74.6, traders 74.6; g0a 62.6% (60.8-64.3). Yes, a second round |
| Round 0, net g0a at 2 and 6 players, a first look | 711, 713, 1,440 each | 2 players 76.8% (74.6-78.9), 6 players 50.1% (47.6-52.7) |
| 4 players: lower bound above 35%, no scenario proven under an even share | 721, 4,000 | **passed: 63.0% (61.5-64.5)**, none 44.9, fish 61.8, rivers 74.9, caravans 50.3, attack 73.9, traders 72.4 (run 53131427727, all of these) |
| 2 players (share 50%), 3 (33.3%), 5 (20%), 6 (16.7%): lower bound above the share | 722, 723, 725, 726, 3,000 each | **passed**, all four: 76.2% (74.6-77.7), 67.7% (66.0-69.4), 51.6% (49.8-53.4), 48.6% (46.8-50.4); the lowest board is always none: 62.0, 50.5, 39.4, 34.3 |
| trick bots one against three new: no lower bound above 25% | spam 731, hater 732, hoard 733, gold 734, 3,000 each | **passed**: spam 23.8% (22.3-25.3), hater 22.9% (21.5-24.5), hoard 5.4% (4.6-6.3), gold 23.3% (21.9-24.9) |
| WebKit 393 px, 4 and 6 players: p95 of a move under 1 s aimed for, 1.5 s at most | laptop | **passed** (01-01): p95 62 ms with 4 (4,122 moves, longest 721) and 62 ms with 6 (4,436, longest 379); refused 0, page errors 0 |
| headless Chromium slowed 6 times, 4 and 6 players: p95 under 1.5 s | laptop | **passed** (01-01): p95 401 ms with 4 (4,026 moves, longest 3,145) and 285 ms with 6 (4,436, longest 1,908); a seat's whole turn p95 1.7 s and 0.9 s, longest 12.7 s (attack, 4 players) |
| Easy and Medium the same move for move; refused moves 0; the base game and the other expansions unchanged; nothing hidden read | tests | **passed** (01-01): unit tests 668 of 668 on the merge with main 4803e3f (not run again after 5ea7fdf); `x-tb-ai.test.js` 11,236 moves the same, 3,282 answers unchanged with hidden things changed; 36 Hard games (19,087 moves) the same before and after the merge; 18 games of other modes (8,559 moves) the same as main. Pages: guide and 1280 px all passed, 393 px red as on main (top) |

The four bars from 721 on are for the net that is picked, never for choosing it. Learning games: seed 700 (round 0), 701 and 702 (round 1). Rehearsals: 790 to 799, never counted.

## Round 1 (bars and seeds fixed 2027-01-01 04:22 local, commit da5f612, before its first game)
g0b against itself, 40,000 games (seeds 701 and 702), learned together with round 0's 120,000. `tools/x/tb-g1d.json`, `tools/x/tb-g1.json`. Three nets, all on all games:
- **g1a**: from g0b, 128,32, td 0.7 (g0b's own recipe, carried on).
- **g1b**: wider 192,48, from nothing, td 0.3 (the recipe that won Explorers' round 1).
- **g1c**: wider 256,64, from nothing, td 0.7.

**g0b is live (main 0165fca), so it is the one to beat.** The bar below stays as fixed at 04:22; checked 01-01 while the nets were still training, before any of its games: the opponent in `tb-g1p.json` is g0b exactly as shipped (`js/x/tb-ai.js` at 4913620 is the shipped file, and all 39,617 numbers of `g0b.json` equal the packed ones). Read once, when all three are complete.

| Bar | Seed, games | Result |
|---|---|---|
| **The round counts only if** a net against three g0b at 4 players has its lower bound above 25%. The net with the highest share here is the one picked; no other number picks it | 740, 2,880 each | **passed by all three** (run 53162319000, started 15:58 UTC, 0 refused, 0 timeouts): **g1c 33.6% (31.9-35.4), the pick**; g1b 33.5% (31.8-35.2), g1a 33.4% (31.7-35.2). 969, 964 and 963 wins: level, so the pick is the rule's, not proof that g1c is the best. g1c's boards: none 33.5, fish 37.3, rivers 33.1, caravans 29.4, attack 36.0, traders 32.5 |
| the same nets against three old Hards, a look only | 741, 1,440 each | g1a 71.9% (69.6-74.2), g1b 71.3% (68.9-73.6), g1c 70.8% (68.4-73.1) (run 53164853241) |

Release bars for the picked net, never for choosing it. A net that misses one is not shipped and g0b stays:
| Bar | Seed, games | Result |
|---|---|---|
| 4 players against three g0b, once more (it was the best of three): lower bound above 25%, **and no scenario proven under 25% against three g0b** (the upper 95% bound of every scenario at or above 25%; added 01-01 after the auditor's review, see below) | 756, 4,000 | **passed: 34.6% (33.1-36.1)** = 1384/4000, 0 refused, 0 timeouts (run 53165699394, started 16:25 UTC; the scenario bar was committed 13:37 UTC). none 38.2 (34.6-41.9), fish 36.4 (32.8-40.1), rivers 32.3 (28.9-36.0), caravans 32.9 (29.5-36.6), attack 36.3 (32.7-40.0), traders 31.5 (28.1-35.1): every board's lower bound is above 25% too |
| 4 players against three old: lower bound above 35%, no scenario proven under an even share | 751, 4,000 | **passed: 68.5% (67.1-70.0)**: none 48.8, fish 71.6, rivers 78.7, caravans 58.4, attack 73.3, traders 80.6 (run 53169267906) |
| 2, 3, 5, 6 players against old: lower bound above the even share | 752, 753, 754, 755, 3,000 each | **passed**: 83.2% (81.8-84.5), 77.1% (75.6-78.6), 61.6% (59.8-63.3) (run 53169267906), 57.3% (55.5-59.1) (run 53171562414) |
| trick bots one against three of it: no lower bound above 25% | spam 761, hater 762, hoard 763, gold 764, 3,000 each | **passed**: spam 24.8% (23.3-26.4) (run 53173124413), hater 22.1% (20.7-23.7), hoard 5.4% (4.7-6.3), gold 24.3% (22.8-25.8) (run 53176918489) |
| 2, 3, 5, 6 players against g0b: not proven worse (upper bound not under the even share) | 772, 773, 775, 776, 3,000 each | **passed, and proven better at all four**: 58.3% (56.6-60.1), 42.9% (41.1-44.6) (run 53171562414), 27.8% (26.2-29.4), 24.4% (22.9-26.0) (run 53173124413). Refused 0; one 2-player fish game reached the turn limit |
| WebKit 393 px, slowed Chromium (p95 as for g0b), tests | laptop | **passed** (01-01, 17:15 UTC, on the merge 8dcbefe): WebKit p95 19 ms with 4 (longest 73) and 15 ms with 6 (longest 147), page errors 0; slowed Chromium p95 133 ms with 4 and 100 ms with 6; refused 0. Unit tests 669 of 669 on the merge, the hidden-card test with g1c in the file (3,330 answers). Page tests of T&B at 393 and 1280 px all passed, 227 (run 53172115936) |
| **longest single move at most 5 s on the slowed Chromium**, 4 and 6 players (auditor's bar, written 01-01 before any speed run of g1c); the longest whole turn is reported, no bar | laptop | **passed**: 0.6 s with 4, 1.0 s with 6; longest whole turn 2.2 s and 3.6 s. See "the laptop's load" below |
| it is g1c that is tested: all 87,425 packed numbers equal `g1c.json`; some Hard games move for move the same by the arena's code (4913620 + the json) and the merged code | laptop | **yes**: 0 different; 36 games, 17,042 moves, 0 different (with g0b all 36 differ) |

**The laptop's load:** g0b measured p95 401 ms and a longest move of 3.1 s on the slowed Chromium in the morning, on a busy laptop. At 17:20 UTC, calm, g0b and g1c in turn: with 4 players g0b p95 78, longest 790, turn 2.5 s, g1c 124, 491, 2.1 s; with 6 g0b 136, 1,021, 3.2 s, g1c 164, 1,957, 6.1 s. So g1c costs 1.2 to 1.6 times g0b's p95, and on a laptop as busy as in the morning g1c would be near 640 ms (reasoned, not measured). The search stops a plan after 900 ms (`H.MS`), so on a slow device the play can differ a little from the arena's.

**Auditor's verdict on g1c, 01-01: go, with conditions** (740, 741 and 756 added up again from the raw files, they match). The release merge comes first, with g1c inside `js/x/tb-ai.js`; only then `slow.mjs`, `webkit.mjs` and `x-tb-ai.test.js`, which test whatever net is in that file. Blocking: every row above, 0 refused moves, the full unit tests. Expected (reasoned): p95 about 600 ms, longest move 4.7 s, longest turn 19 s. **A miss on speed alone: the bar is not loosened; stop and report.** g1a would then need a confirming run of its own on a new seed and all bars.

If no net passes the first row, training stops here and g0b is the last one.

Auditor's review, 01-01 (g0b stays live, the picking of round 1 is sound, one gap): the scenario bar in the seed 756 row, no extra games. Also:
- **A round 2 (about 10 job-hours) only if round 1's pick passes seed 756 too**, its bars written here first.
- **Nothing ships before the auditor has looked at the seed 756 result**: report to the lead then.
- The full unit tests run again on the next release merge (they were not rerun after 5ea7fdf).

## Round 2 (rules written 01-01 before its first game; the auditor's)
Once, and only as filler: it never delays the g1c release or other queued runs.
- g1c plays the new games. At most two nets, one of them the small 128,32 carried on from g1a.
- The pick is made on a new seed and confirmed with 4,000 games against three g1c on another new seed.
- Release bars only if the confirming run's lower bound is above 25% **and** the share is at least 28%. Otherwise training of this expansion stops for good.
- No round 3 unless round 2 reaches 30%.
- Games: 20,000 of g1c against itself, seed 703 (`tools/x/tb-g2.json`), learned together with the 7,239,567 positions of rounds 0 and 1. Same engine as before (the tree at 4913620). Only 20,000, because all positions together must fit into the 16 GB of one GitHub computer.
- Nets: **g2a** = 128,32 carried on from g1a, td 0.7; **g2b** = 256,64 carried on from g1c, td 0.7.
- Pick: seed 742, 2,880 games each against three g1c (`tools/x/tb-g2p.json`); the higher share is picked. If neither share is above 25%, training stops there.
- Confirming: seed 757, 4,000 games of the pick against three g1c, read by the rule above.

### Kept games
Round 0's games (data-0 to data-3 of run 53120614094, deleted 01-08) are copied by `ck-run/tb-keep` (run 53138319793, 450 MB, kept until 2027-03-02). New games of this branch stay 30 days.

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
