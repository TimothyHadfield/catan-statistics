# Master at 5 and 6 players: plan (2027-01-02, audited: GO WITH CHANGES, changes written in)

## Where it stands
- **The untrained 4-player network alone is already at least level with today's 5-6 player computer (20.0% at 6, 24.7% at 5). P4 tests the look-ahead on top of it while net R trains; then stop and report.** What has run: "Runs" at the end of step 1. Nothing is on main or the site.
- **Tim was right about the clock:** with a network of our own there and 22.5 s, a look-ahead fits (*measured*, small sample): 8 or more made-up tables a look in 89% of the waits at 5 players and 85% at 6.
- **The 4-player network carries over, but not strong enough by itself:** widened and untrained it wins 48.9% against 5 Hards at 6 and 56.1% against 4 at 5 (180 rehearsal games each); today's computer there, v4.2 with its net br2b, 64.2% and 66.4%. So it has to learn first.
- **The way chosen:** the untrained network with Master's look-ahead on top; a net trained on win results only is the reserve. Pilot about 38 job-hours, 40 at most.
- Old doubts settled: `tests/own-train.py` and `tests/own.test.js` pass with the changed model.py, which isn't slower (numbers below).

## Tim's words and the limits
- Tim, 2027-01-02: "you said master won't come to 5-6 player games because of the time limit. Won't it just be like 1.5x longer each round with 6 players? I'm okay with that, I think that's not bad at all. Plus you don't want it going too fast so you know what's going on with the opponent's actions and whatnot."
- So a wait between two of a person's turns is at most **22.5 s** with 5-6 players (the lead's reading: 1.5 x 15 s). No pause or animation is shortened to win time.
- Pilot at most **40 job-hours**, $0. Bars stand here before any counted game; each result is read once, when complete; no repeat because a number was unlucky.
- Nothing goes to main or the site, and where Master can play doesn't change: that is Tim's. Kit copies, `catan.bench.*` and Hard's benchmark format stay untouched. No outside AI code or weights on the laptop.

## What is measured
### The clock (`node tools/own/big-clock.js WIDE.bin 6 5129 2 N`, 2027-01-02, laptop on battery at 100% load, seed 5129, 6 games a size)
Whole games of the widened network in every seat; the time left in each wait, divided by what a look costs. The speed is the site's own, 2 questions a ms at 4 players with 6 workers, divided by the measured price of a question.

| | 4 players | 5 players | 6 players |
|---|---|---|---|
| waits seen | 88 | 72 | 53 |
| pauses in one wait, middle / 90% under / longest | 4.4 / 6.2 / 7.0 s | 6.1 / 8.2 / 10.2 s | 8.5 / 10.6 / 12.4 s |
| looks due in one wait, middle / 90% / most | 8 / 14 / 20 | 8 / 17 / 24 | 14 / 21 / 34 |
| questions for one made-up table, 1 round / 2 rounds | 19.6 / 38.1 | 28.3 / 55.9 | 38.8 / 77.1 |
| price of a question against 4 players | 1 | 1.83 | 1.99 |

| Form (answers tried at most, looks only under that sureness, rounds played on) | size, limit | tables a look: worst / a quarter under / middle wait | waits with 8 or more |
|---|---|---|---|
| a: 4 answers, 90%, 2 rounds (**the live Master's**) | 4, 15 s | 12 / 20 / 28 | 100% |
| a | **5, 22.5 s** | 5 / 9.7 / 15 | **89%** |
| a | 6, 22.5 s | 2.5 / 4.4 / 6 | 32%: too few |
| b: as a, 1 round | **6, 22.5 s** | 5 / 8.7 / 12 | **85%** |
| c: 3 answers, 80%, 1 round | 6, 22.5 s | 6.1 / 11.8 / 15.8 | 93% |
| b | 6, 15 s | 2.8 / 4.5 / 6.3 | 30%: Tim's extra time is what makes it fit |

Check on the method: at 4 players it says 26 tables a look on average; the live Master has 22 to 25. An earlier run of 4 games a size gave 1.70 and 2.45 as the price of a question, because the sizes weren't timed in turns; now they are.

**Form for the strength games, by the rule the live Master's followed (the quarter point, rounded down to a multiple of 4): 8 tables, form a at 5 players, form b at 6.** Fixed now, not tuned later.

### The network
| What | Result |
|---|---|
| v5.0 (run 52555582770, what the live Master runs on) and v5.2 (net A, run 52916520136) widened, 611,952 to 612,976 weights | 2,000 of 2,000 positions at 4 players equal to the last bit, both |
| planted fault in the widening | 1,306 equal, 14 other picks: caught |
| PyTorch against JavaScript, 600 positions each | largest difference 0.00006 at 5, 0.00005 at 6 (bar 0.0001); planted fault caught |
| untrained v5.0, one against Hards, 180 games, seed 5129, a rehearsal | 6 players 48.9% (41.7-56.1), 5 players 56.1% (48.8-63.2) |
| the same for v5.2 | 5 players 60.0% (52.7-66.9), not told apart from v5.0; 6 players stopped unread to free the laptop. Decides nothing |
| `tests/own-big.test.js` | 6 tests; faults seat, phase, base, peek, moves, lead each fail the test meant for them |
| `tests/own.test.js` | 6 of 6, 83 s |
| `tests/own-train.py` | passes with the changed model.py (664 s) and with the old one (421 s). The laptop's load was the difference: old and new in turns on the same rows, 64 a step: forward 0.45 and 0.39 s, back 0.56 and 0.52 s, same answers |

### Prices
| What | Number | From |
|---|---|---|
| br2b's moves as questions (`tools/own/big-data.js`) | 765 and 967 questions with a choice a 6-player game; every move led to is checked to be v4.2's own; 20 to 34 moves a game left out of roughly 400, nearly all of them v4.2 taking back an offer somebody had said yes to, which our player's rules don't allow (it always deals then) | *measured*, 3 and 2 games |
| games with five or six br2b seats at its usual budget | 2,000 games = 2.9 to 3.6 job-hours, so about 500 games a job-hour with six | *measured* on GitHub (52160413128, 52160422717), six seats *reasoned* |
| so choices a job-hour | about 0.4 million | *reasoned* |
| learning, size S | 609 to 1,650 choices a second at 4 players; with 117 places instead of 78 about half: 300 to 800 | *measured* / *reasoned* |
| a look, runner's C++ | 0.72 ms a question at 4 players on a busy core, about 1.4 at 5-6 | *measured* / *reasoned* |
| one look-ahead seat a game | about 30 looks x 1,000 questions x 1.4 ms = 43 s of one core | *reasoned* |
| one game against five br2b | 43 + 24 s, so 1,200 games = 5.6 job-hours; against four at 5 players 4.4 for 1,000 | *reasoned* |

## Ways
| Way | For | Against |
|---|---|---|
| **A. Start from widened v5.0, copy br2b's moves, then look-ahead on top (chosen)** | br2b is the strongest known there; Good Settler's 5 million choices took our network from nothing to its teacher's level (26.1%, even 25%); cheap | the copy may stop under br2b; the look-ahead has to win the rest |
| B. Look-ahead on the untrained network now | no training, about 10 job-hours | it starts about 15 points behind br2b against Hards, and at 4 players looking ahead with 8 tables was worth 4.35 points (1.5 to 7.2) against v4.2. Very likely a loss (*reasoned*) |
| C. Train on the look-ahead's own choices, without br2b | not bound to br2b's faults | the first teacher is the weak network; 75,000 labels gave 2.95 points at 4 players, too little to close the gap |
| D. From nothing, on br2b's games | no old habits | throws away what 30 million choices taught; openings, robber and trading are the same game |

Start = v5.0, because the live Master runs on it and v5.2 under the look-ahead gave nothing (-0.63, -1.62 to 0.35).

## Step 0: building, before the pilot (no job-hours)
1. `native.js`: the C++ version for the 30-tile board (net.cc already takes its sizes from outside). Bar: within 0.0001 of JavaScript at 5 and at 6 in every job that uses it, planted fault caught.
2. `big-train.py` (training with rows of both sizes, moves and results), `big-games.js` (fast and own games), `big-player.js`, `games.js` and `peek.js` with 5 and 6 seats, `big-part.js` with `big.yml`. Weights and games stay on GitHub.
3. Checks that must pass first: one player among five of its own kind gives exactly 1 win in 6 on each board's six games (the seats replay the same game; that is why even share needs no games of its own); hidden-card check at 5 and 6, clean, with both planted peeks caught; the trained network gives the same numbers in PyTorch and JavaScript.
4. Every new test is seen to fail once.

## Step 1, changed after the baseline (auditor's second reading, 2027-01-02, accepted by the lead; written before P4's first game)
This part rules over the older step 1 below wherever they differ.
- **Net C is stopped:** its teacher br2b is no better than the untrained network. **R (results only) trains alone**, 1 job.
- **P4 starts now, beside R, with the untrained v5.0 network, twice on the same new boards:** with the look-ahead (form b at 6, a at 5; 8 tables in 85% and 89% of the looks, else none) and plain. Seeds 5248 (6 players, 1,200 games each) and 5249 (5 players, 1,000 games each), one against br2b in all other seats, 7 jobs at once, about 12 job-hours.
- **The bar:** the look-ahead **pays** if look minus plain in win points, the mean of the two sizes (each counts half), has its lower 95% bound above 0 (a board = one draw). **A size goes on to step 2 if the look-ahead pays, it has more wins than plain at that size, and at least 225 wins of 1,200 (6) or 223 of 1,000 (5).** The old go line alone lay below the plain network.
- **Pass:** the candidate is the untrained network with the look-ahead, no training needed. **Miss:** only R with the look-ahead is left, on the same boards. If R doesn't beat the untrained network, the untrained one stays the candidate.
- Read once, when complete: `big-read.js --p4` (test: "the reader, P4"). The cap stays 40 job-hours, about 38 expected.

## Step 1: the pilot, at most 40 job-hours (as changed by the auditor, 2027-01-02)
**Auditor: GO WITH CHANGES, accepted by the lead.** His main point: copying br2b alone would likely end near br2b. So the network also learns from win results in bulk, and a second net learns from results only. Seeds and sizes stand here before the first game. Every job stops by itself, so the sum can't pass the cap.

| | What | Seeds, boards | Jobs at once | Job-hours, expected | Cut at |
|---|---|---|---|---|---|
| P0 | Rehearsal of all parts, tiny; read for "does it run", speed, hidden cards. Nothing of it is kept | 5129, boards from 40,900,000 | 10 | 1 | 1.5 |
| B | **First: untrained v5.0 (widened), no looking ahead, one against br2b in all other seats, 600 games a size** | 5240 (6), 5241 (5) | 2 | 2 | 2.5 |
| P1a | br2b's own moves, about 2 million choices, 8 jobs x 37 min | 40,000,000 + 20,000 a job | 8 | 5.2 | 6 |
| P1b | Results in bulk: 400,000 fast games aimed at (Hard in every seat; the v4.2 seat in 30% of them, as first written, costs 6 times all the rest and was dropped before the first run), about 5 turn starts a game, 10 jobs x 17 min (at the speed P0 measured that is about 640,000 games; the time stays as planned) | 41,000,000 + 80,000 a job | 10 | 3.1 | 4 |
| P1c | The network's own games, 8 jobs x 12 min: results, and a sample of its questions with its own shares | 42,000,000 + 20,000 a job | 8 | 2 | 2.5 |
| P2 | Two trainings from widened v5.0, 6 million rows each, half moves, half results, rate 0.0005. **Net C**: br2b's moves. **Net R**: results only, its moves held to v5.0's own shares | | 2 | 7.5 | 9 |
| P3 | C and R without looking ahead, **the same boards and seats as B**, 600 games a size each | 5240, 5241 | 4 | 4 | 4.5 |
| | **Stop. Report. The auditor reads it before P4.** | | | | |
| P4 | For each size the better net with the look-ahead: 1,200 games at 6 (form b), 1,000 at 5 (form a) | 5248 (6), 5249 (5), new boards | 8 | 9 | 10 |
| | **Sum** (games to learn from and training: 17.8 of 33.8, 53%) | | | **33.8** | **40** |

**How P4 looks:** a look gets 8 tables in 85% of the cases at 6 players and 89% at 5, else none, drawn by a generator of its own. Those are the shares of waits with room for 8 in the clock's first measurement. A second one gave 81% and 89% of the waits, and 95% and 96% of the looks if the clock divides its time perfectly; 85 and 89 stay.

**Both nets** learn the win output from the same results, P1b and P1c, and from the results of the rows their moves come from. Two steps of 6 players, one of 5. 1 block of 40 boards in 25 is held out of everything. If the time is up before 6 million rows, the rate has come down by then and the net as it is counts.

**Stop rules, each size by itself (even share 16.7% at 6, 20% at 5):**
- **After P0:** if the measured prices put the sum over 40: stop and report.
- **After P1:** fewer than 1.3 million of br2b's choices, more than 15% of its moves left out, or fewer than 200,000 fast games: stop and look.
- **After P2, each net:** on boards held out, its win estimate must beat **untrained v5.0's** (log-loss, mean over the three sets of games: fast, own, br2b's) at that size. Net C must also pick br2b's move at least 5 points more often than untrained v5.0. A net that misses at a size doesn't play P3 there.
- **After P3, kill:** a net under **14% at 6** (84 wins of 600) or **17% at 5** (102 of 600), or not above the untrained network on the same boards, is out at that size. Of two that stay the one with more wins goes to P4, level: C. None left: that size stops. None at either size: the idea is dropped, no second training.
- **After P4, kill:** the share is under even (16.7% / 20%): that size is dropped.
- **P4, go:** at least **18.7% at 6** (225 wins of 1,200), at least **22.3% at 5** (223 of 1,000). Then step 2 for that size.
- **P4 in between:** no more games, back to the auditor.

With 600 games the 95% margin is about 3.0 points at 6 and 3.2 at 5, so P3 is a rough sieve (*calculated*: a net that is really 2 points over the line is stopped in 8 to 10% of cases). The better of two is picked on P3's boards, so its P3 number flatters it; P4 has new boards. At P4 the margin is 2.1 and 2.5: a player that is really just even gets "go" in 3 to 4% of such pilots, one that is really 4 points better in 95% (6) or 90% (5).

Read with `tools/own/big-read.js` (`--count` shows no result; it refuses a set that isn't complete). Runs: branches `big-run/<name>`, workflow `big.yml`, `tools/own/big-part.js`.

### Runs
| Run | What | Job-hours | Result |
|---|---|---|---|
| big-run/p0-1, 53289499474 | P0: games, look-ahead, data, hidden cards | 0.8 | Everything runs. Hidden cards clean at 5 and 6, both planted peeks caught. C++ equals JavaScript on the big board (largest difference 0.00004). Speeds of a job: 63 fast games a second, 11.5 own games a second, 150 of br2b's choices a second (3.5% of its moves left out); 600 games without looking about 45 to 50 min, P4 about 10 job-hours in all |
| big-run/p0-2, 53290563868 | P0: the two trainings on p0-1's games | 0.2 | Both run, PyTorch equals JavaScript. 380 and 748 rows a second on two runners, so in 220 minutes 5 to 6 million rows. Nets thrown away. Prices together about 34: go |
| big-run/base-1, 53291550601 | B, read once, complete | 1.1 | **Untrained v5.0, no looking ahead, against br2b: 20.0% at 6 (16.8 to 23.4; 120 of 600; even 16.7%), 24.7% at 5 (21.2 to 28.3; 148 of 600; even 20%).** At least level with br2b, much better than the rehearsal against Hards suggested |
| big-run/data-1, 53291574507 | P1a, P1b, P1c | 9.6 | 2,394,162 of br2b's choices (3.7% of its moves left out), 563,926 fast games, 45,313 own games, no bad board. All three "After P1" rules hold: go |
| big-run/train-1, 53299470911 | P2, nets C and R | 0.2 | cancelled after 4.5 minutes on the auditor's word, nothing kept |
| big-run/train-2 | P2, net R alone | | training |
| big-run/p4-1 | P4, untrained: look and plain, sealed | | playing |

**Next (at most 8 Catan jobs at once):** read p4-1 once with `big-read.js --p4` when all 2,200 pairs are there, read train-2's table against "After P2", stop and report.

## Step 2: the counted bars (only after a go, each size by itself, own review first: over 40 job-hours)
0. **Time, on the laptop, no job-hours:** whole games by the page's clock with its limits for 5-6 players (about 20.3 s thinking, 21.7 s hard end), three games a size, every other seat a Master, plugged in, quiet. Longest wait under 22.5 s, the middle look has 8 tables, at most 25% of looks have none. The strength games then draw 8, 4 or 0 tables from the shares seen there (as the Traders & Barbarians test did), not always 8. Seeds 5250 to 5255.

| Bar | Games | Seeds | Needed | Job-hours |
|---|---|---|---|---|
| 1. One Master against br2b in all other seats | 4,002 at 6, 4,000 at 5 | 5242, 5243 | lower 95% bound above even (16.7% / 20%) | 19 / 17 |
| 2. One Master against Hards, minus br2b in the same seats on the same boards | 4,002 / 4,000 a side | 5244, 5245 | lower bound of the difference above -2 points | 15 / 13 |
| 3. Hidden cards, final weights, both sizes | 20 games | 5129 | 0 differences, planted peeks caught | 0.5 |

(A fourth bar, one br2b against Masters, was dropped by the auditor; seeds 5246 and 5247 stay unused.) About 35 job-hours at 6 and 31 at 5 (*reasoned*; to be worked out again from the pilot's measured prices). All three must pass. No extension, no second try, no other form.

What a pass means: Master is stronger there than today's computer and fits Tim's 22.5 s on a laptop like his. Seating it is page work after that and **Tim's decision**: the fast WebAssembly version for the big board (today it holds 80 places and the 4-player board only), the clock's limit by number of seats, about 0.9 MB more to load only at such a table.

## Step 3: not planned, only priced
One round of look-ahead labels at 5-6 from the copy (75,000 looks at 8 tables about 8 job-hours, training 3, exam games 8): about 20 job-hours. Only on the auditor's word after an "in between".

## How this could be wrong
- **The copy stops well under br2b.** br2b searches, the network answers at once; v4.2's offers are many and may be hard to copy. P3 is there for that.
- **The win estimate is the weak part.** The look-ahead judges by it, and it has never learned a table of 5 or 6. P1b's 400,000 games teach it, but those are Hard's games: what wins there may not be what wins among strong players. That is why the log-loss is also judged on own and br2b's games.
- **One round at 6 may be too short.** At 4 players only two rounds were tested. Traders & Barbarians' form plays one round and passed, with another network.
- **Looks without tables are drawn one by one in P4;** on the real clock they come in rows, late in long waits. So P4 may be a little too friendly.
- **The clock numbers are from 6 games a size on a busy laptop on battery,** and the speed of 2 questions a ms was measured at 4 players. Step 2.0 measures it for real.
- Two sizes, two chances: the chance that at least one passes bar 1 by luck is about 5%.
- All opponents are computers. Nothing says how it does against people.

## Seeds and boards
5240 to 5255 as above, 5256 to 5299 free; training boards 40,000,000 to 42,199,999 as in step 1 (40,900,000 to 40,999,999: rehearsals, thrown away). No use of any of them as a seed on any of the repo's 560 branch heads in docs, tools and workflows (searched 2027-01-02). 5129 is for rehearsals only.

## Files (branch `big-seats`; the live files in js/own are unchanged)
| File | What |
|---|---|
| `js/own/big-encode.js` | own-encode.js widened: seats 5 and 6 as owners, the building phase with its moves, 24-card bank, 34-card deck |
| `tools/own/big-load.js` | own-net / own-player / own-deep a second time with that encoder and room for 128 places (node only) |
| `tools/own/big-widen.py`, `tools/own/model.py` | net.pt to widened .pt and .bin; model.py takes its sizes from the schema, the number of seats from the row |
| `tools/own/big-net.js` | `--same`, `--make`, `--agree`, `--try` (rehearsals) |
| `tools/own/big-clock.js` | tables a look by size, limit and form |
| `tools/own/big-data.js` | br2b's games as questions |
| `tools/own/big-games.js` | fast games and the network's own games: results, and its own shares |
| `tools/own/big-train.py` | the two trainings and the judgement on held-out boards |
| `tools/own/big-player.js` | the network, with or without looking ahead, for games.js and peek.js |
| `tools/own/big-part.js`, `.github/workflows/big.yml`, `tools/own/big-read.js` | the runs on GitHub, and their reader |
| `tests/own-big.test.js`, `tests/own-big-train.py` | the tests |

Widened weights are not in the repo (they are remade in a minute with the commands on top of big-widen.py). Widened v5.0: .bin sha256 9aceef948dd8a741..., v5.2: 4db9a6f4cdfacc9f...

Laptop rules: one heavy process, none while `wt/_slots/quiet.lock` exists, 4 GB free commit memory, headless only.
