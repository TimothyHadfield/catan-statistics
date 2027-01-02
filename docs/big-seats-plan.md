# Master at 5 and 6 players: plan (2027-01-02, complete, NOT audited, NO RUN STARTED)

## Where it stands
- **The plan is whole. Next: an independent auditor reads it. Until his GO: no run on GitHub, no training, no counted game.** Nothing is on main or the site.
- **Tim was right about the clock:** with a network of our own there and 22.5 s, a look-ahead fits (*measured*, small sample): 8 or more made-up tables a look in 89% of the waits at 5 players and 85% at 6.
- **The 4-player network carries over, but not strong enough by itself:** widened and untrained it wins 48.9% against 5 Hards at 6 and 56.1% against 4 at 5 (180 rehearsal games each); today's computer there, v4.2 with its net br2b, 64.2% and 66.4%. So it has to learn first.
- **The way chosen:** it learns from br2b's moves, then Master's look-ahead goes on top. Pilot about 27 job-hours, 40 at most, and it can kill the idea at two points.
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

## Step 0: building, before the pilot (no job-hours, after the auditor's GO)
1. `native.js`: the C++ version for the 30-tile board (net.cc already takes its sizes from outside). Bar: within 0.0001 of JavaScript on 2,000 positions at 5 and at 6, planted fault caught.
2. `train.py`: rows of 5 and of 6 players in one training (a step holds one size; two steps of 6, one of 5), started with `--init`. `games.js`, `deep-part.js`, `peek.js`: 5 and 6 seats through `big-load.js`; the copy's weights from a run's artifact, which stays on GitHub.
3. Checks that must pass first: one br2b among five br2b gives exactly 1 win in 6 on each board's six games (the seats replay the same game; that is why even share needs no games of its own); hidden-card check at 5 and 6, clean, with both planted peeks caught; the trained network still plays (legal moves, a building phase used).
4. Every new test is seen to fail once.

## Step 1: the pilot, at most 40 job-hours
Every run has its job limit set so that the sum can't pass the cap. Each step starts only if the one before it holds.

| | What | Seeds | Job-hours, expected | Cut at |
|---|---|---|---|---|
| P0 | Rehearsal of all parts on GitHub, tiny, nothing read but "does it run", speed and hidden cards | 5129 | 1 | 2 |
| P1 | 3 million of br2b's choices, two thirds at 6 players, one third at 5; 1 board in 25 held out | boards from 40,000,000 | 7.5 | 12 |
| P2 | Training from widened v5.0: 6 million draws, rate 0.0005, 1 job | | 4 | 5.5 |
| P3 | The copy without looking ahead, one against br2b in all other seats: 1,200 games at 6, 1,000 at 5 | 5240 (6), 5241 (5) | 4 | 6 |
| P4 | The copy with the look-ahead (8 tables; form b at 6, a at 5), same boards and seats as P3 | 5240 (6), 5241 (5) | 10 | 14.5 |
| | **Sum** | | **26.5** | **40** |

**Stop rules, each size by itself (even share 16.7% at 6, 20% at 5):**
- **After P0:** if the measured prices put the sum over 40: stop and report, no smaller version is made up on the way.
- **After P1:** fewer than 2 million choices when the time is up, or more than 15% of moves left out: stop and look.
- **After P2, kill or go, on boards held out:** it must pick br2b's move more often than widened v5.0 does (at least 5 points), and its win estimate must beat a constant (log-loss). If not, nothing was learned: stop.
- **After P3, kill:** under **12.0% at 6**, under **15.5% at 5**: that size stops. The look-ahead was worth about 4.4 points against v4.2 at 4 players, so from there it can't reach even. Both under: the idea is dropped, no second training.
- **After P4, kill:** the share is under even (16.7% / 20%): that size is dropped.
- **P4, go:** at least **18.7% at 6** (225 wins of 1,200), at least **22.3% at 5** (223 of 1,000). Then step 2 for that size.
- **P4 in between:** no more games. Back to the auditor with the one question whether a round of look-ahead labels (step 3) is worth it.

With these sizes the 95% margin is about 2.1 points at 6 and 2.5 at 5. So "go" is not proof, it is a reason to pay for step 2. *Calculated:* a player that is really just even gets "go" in 3% (6) or 4% (5) of such pilots and is dropped in half of them; one that is really 4 points better gets "go" in 95% or 90% and is practically never dropped; 2 points better is a coin toss between "go" and "in between". P3 stops a copy that is really 1 point over its line in about one of six cases.

P4 minus P3 on the same boards is written down as well (what looking ahead is worth there); it decides nothing.

## Step 2: the counted bars (only after a go, each size by itself, own review first: over 40 job-hours)
0. **Time, on the laptop, no job-hours:** whole games by the page's clock with its limits for 5-6 players (about 20.3 s thinking, 21.7 s hard end), three games a size, every other seat a Master, plugged in, quiet. Longest wait under 22.5 s, the middle look has 8 tables, at most 25% of looks have none. The strength games then draw 8, 4 or 0 tables from the shares seen there (as the Traders & Barbarians test did), not always 8. Seeds 5250 to 5255.

| Bar | Games | Seeds | Needed | Job-hours |
|---|---|---|---|---|
| 1. One Master against br2b in all other seats | 4,002 at 6, 4,000 at 5 | 5242, 5243 | lower 95% bound above even (16.7% / 20%) | 19 / 17 |
| 2. One Master against Hards, minus br2b in the same seats on the same boards | 4,002 / 4,000 a side | 5244, 5245 | lower bound of the difference above -2 points | 15 / 13 |
| 3. Hidden cards, final weights, both sizes | 20 games | 5129 | 0 differences, planted peeks caught | 0.5 |
| 4. One br2b against Masters in all other seats | 600 / 600 | 5246, 5247 | upper bound under even | 13 / 11 |

About 48 job-hours at 6 and 41 at 5 (*reasoned*; to be worked out again from the pilot's measured prices). All four must pass. No extension, no second try, no other form.

What a pass means: Master is stronger there than today's computer and fits Tim's 22.5 s on a laptop like his. Seating it is page work after that and **Tim's decision**: the fast WebAssembly version for the big board (today it holds 80 places and the 4-player board only), the clock's limit by number of seats, about 0.9 MB more to load only at such a table.

## Step 3: not planned, only priced
One round of look-ahead labels at 5-6 from the copy (75,000 looks at 8 tables about 8 job-hours, training 3, exam games 8): about 20 job-hours. Only on the auditor's word after an "in between".

## How this could be wrong
- **The copy stops well under br2b.** br2b searches, the network answers at once; v4.2's offers are many and may be hard to copy. P3 is there for that.
- **The win estimate is the weak part.** The look-ahead judges by it, and it has never learned a table of 5 or 6. P1's real results teach it, but 3 million choices are only about 3,500 games. That may be too few; the log-loss after P2 shows it.
- **One round at 6 may be too short.** At 4 players only two rounds were tested. Traders & Barbarians' form plays one round and passed, with another network.
- **8 tables in every look is kinder than the clock:** 11 to 15% of the waits get fewer. Step 2 draws them as the clock gives them; the pilot doesn't, so the pilot is a little too friendly.
- **The clock numbers are from 6 games a size on a busy laptop on battery,** and the speed of 2 questions a ms was measured at 4 players. Step 2.0 measures it for real.
- Two sizes, two chances: the chance that at least one passes bar 1 by luck is about 5%.
- All opponents are computers. Nothing says how it does against people.

## Seeds and boards
5240 to 5255 as above, 5256 to 5299 free; training boards 40,000,000 to 40,099,999 (40,900,000 and up: rehearsals of big-data.js, thrown away). No use of any of them as a seed on any of the repo's 560 branch heads in docs, tools and workflows (searched 2027-01-02). 5129 is for rehearsals only.

## Files (branch `big-seats`; the live files in js/own are unchanged)
| File | What |
|---|---|
| `js/own/big-encode.js` | own-encode.js widened: seats 5 and 6 as owners, the building phase with its moves, 24-card bank, 34-card deck |
| `tools/own/big-load.js` | own-net / own-player / own-deep a second time with that encoder and room for 128 places (node only) |
| `tools/own/big-widen.py`, `tools/own/model.py` | net.pt to widened .pt and .bin; model.py takes its sizes from the schema, the number of seats from the row |
| `tools/own/big-net.js` | `--same`, `--make`, `--agree`, `--try` (rehearsals) |
| `tools/own/big-clock.js` | tables a look by size, limit and form |
| `tools/own/big-data.js` | br2b's games as questions, for train.py |
| `tests/own-big.test.js` | 6 tests |

Widened weights are not in the repo (they are remade in a minute with the commands on top of big-widen.py). Widened v5.0: .bin sha256 9aceef948dd8a741..., v5.2: 4db9a6f4cdfacc9f...

Laptop rules: one heavy process, none while `wt/_slots/quiet.lock` exists, 4 GB free commit memory, headless only.
