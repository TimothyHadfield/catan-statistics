# Which math aids make our own network stronger?

Written 2026-12-30, before any run. Branch `own-aids`, made from `own-wide` (090039d). Main line: `own-net-plan.md`.
**Authorized: the three tests below. No long training; the result is a list of aids to keep.**

**Added 12-30, Tim: "okay go ahead and add them".** Three aids are built as finished parts, not test scaffolding:
1. **Sure-win check**: `js/own/own-wins.js`, code around the net's choice (`CatanOwnPlayer.make(brain, { wins: true })`).
2. **Next-turn chances of every player** (town, city, road, card, and winning): groups `next` and `win` of `js/own/own-aids.js`.
3. **Reading unplayed cards from how long they were held**, with measured rates: group `dev`.

2 and 3 are new inputs whose weights start at zero (old weights load bit-identical), from the seat's legal view only, for 3 and 4 players, 8 to 13 points
and any trade rule. A net's file names its groups (`schema.aids`), so a net without them costs nothing. Still tested by probe and twins: if a twin is
clearly worse with them, that group stays switched off. The maybes (`long`, `turns`, `race`) are only tested. **The chance of a 7 is skipped.**

## Tim's words (12-30)
"So I think we should branch from the good settler now and start adding advantages or trying new things now, right?" Earlier: "if you're keeping
track of which cards the opponent is recieving and paying, you can track with a certain level of confidence which cards are in which player's
hands... would hint at which player to steal from, whether or not they'll be able to beat you to a specific location or build something next
turn... calculating probability of certain development cards and if they've kept them or not". Goal: nearly impossible for any human to have a
winning record against.

## Start
Net under test: S after 30M teacher choices (run 52555582770, 611,952 weights), 26.25% vs 3 GS (even 25%). Not on the site.

## 1. Sure wins
- **Question:** how often could the net win this turn for certain and doesn't?
- **Method:** `js/own/own-wins.js`, an exact search from the seat's own view: builds, bank and harbour trades, held cards (one a turn; a monopoly's
  yield is known: 19 - bank - own hand), Longest Road and Largest Army changing hands, a trade already accepted. Cards drawn or stolen never count.
  Before the roll only a win on the spot counts (knight, free roads): anything else is looked at again after the roll.
- **Proof:** the same answer as trying every move in the engine on small cases; every line played out in the engine must win; planted faults must fail.
- **Count:** 4 of the net at one table, 4,000 games: turns with a sure win, turns that ended without taking it, and games the seat then lost.
  The last number is the most this fix can gain. Then 1 with the check vs 3 without on the same boards.
- **Bar:** none. It can't lose games by itself, so any gain is kept if a decision stays fast.

## 2. Cheat tests (test only, `tools/own/cheat.js`, never in `js/`)
- **Question:** what would better knowledge of hidden cards be worth at most?
- (a) Our net with the other hands' true cards written over its estimates, 1 vs 3 normal, 8,000 games. It learned from estimates, so this can understate.
- (b) v4.2 seeing true hands / true dev cards / both, 1 vs 3 normal v4.2, 4,000 games each. Its search uses such knowledge fully. The order of the deck stays hidden.
- **Reading:** upper bound under 26% = counting cards better isn't worth work for that player.

## 3a. Probe first: what does the net already know? (added by the coordinator, 12-30)
- The finished net is frozen. On held-out boards a small readout (ridge regression, scored on other boards than it was fitted on) goes from its
  inner features to each number of the groups below; the dev-card reading is also scored against the true cards.
- Baseline: the same readout from the raw inputs alone. Reported: share of the spread explained (R2) for both.
- A number read back nearly perfectly (R2 0.95 or more) leaves the twin test.
- If jobs are short: build and win chances, rolls to a build, dev-card reading, Longest Road cuts first; the 7 last.

## 3b. Twin networks
- **Question:** which new inputs tell the net something it doesn't already work out itself?
- **Data:** the 30M teacher choices already made (artifact `data-keep-standard`, run 52716285262). Each board is **replayed** from the recorded picks through our
  engine, without any network, so nothing is generated again; the replayed inputs must equal the recorded ones byte for byte. Boards with v4.2 seats
  (15%) are left out for both twins, since its moves weren't recorded.
- **Twins:** same start (the net above), data, steps, batches and random seeds; one gets the new inputs. New weights start at zero, so the start is
  bit-identical. 12M choices each. Two seeds, so luck is visible.
- **Judged on** held-out boards (about 3,400, never learned from): log-loss of the real winner, paired difference with a 95% interval by board; agreement with GS.
- **Bar:** the log-loss gain's interval is above 0 in both seeds. Only then: seven more nets, each without one group. A group is kept if leaving it out
  costs log-loss (interval above 0), or if it is within noise but costs no time; said so either way.
- **Groups** (`js/own/own-aids.js`, one byte a number, all from the seat's own view):
  (i) each player's chance to pay for a town, city, road, card on its next turn over the 36 rolls, bank trades included; (ii) rolls until each can pay for each;
  (iii) for each open corner: rolls until I can build there against the fastest other; (iv) roads still missing for Longest Road, knights for Largest Army,
  roads a new town could cut off; (v) dropped: the chance of a 7; (vi) chances that a player's dev cards are points or
  knights, from how long they were held, with the rates measured in the recorded games; (vii) each other player's chance to win on its next turn.
- **Predicting the winner better is only a filter.** What a kept group must pass before it counts as an improvement (proposed, next stage): the net with it and
  its twin without it, each alone vs 3 of the same opponent on the same boards, 8,000 games, paired: lower bound of the gain above 0.
- **Checks:** hidden cards swapped = same numbers; every number checked by hand on a small table; tests seen failing on planted faults; PyTorch = JS.
- **Time:** p95 of a decision on a phone well under 1 s (laptop at 4x slowdown, measured).

## Seeds and cost
Seeds 4000-4099 (own-net 2000-2199, own-wide 3000-3199). No new teacher boards. Calculated: sure wins 2 job-hours, cheats 14, replay 4, twins 4 x 4 h,
groups 7 x 4 h. GitHub only, $0; at most 18 unfinished jobs over all our runs, own-wide first.

## Not planned
Long training, the site, asking for exact joint hands (decided by test 2), aids for 3 players or other targets (the code takes them, nothing is measured).

## PROGRESS
- 12-30: plan written. Built and tested on the laptop: the sure-win search, the cheating players, `own-aids.js` (all groups), `tools/own/replay.js` (teacher
  games played again from their picks), `probe.py`, `twins.py`, `train.py --aids`. Queued: `own-run/aids-wins` (test 1, and our net with true hands),
  `own-run/aids-cheat` (v4.2 knowing hands, cards, both), `own-run/aids-rates` (how long cards are held).
- 12-30, **how long cards are held** (run 52724649025, 22,800 teacher boards played again, all equal byte for byte). Still in hand after 1, 2, 3, 5 own turns:
  knight 35, 19, 11, 5%; Road Building 27, 12, 6, 2%; Year of Plenty 45, 23, 12, 3%; Monopoly 70, 50, 37, 21%. Scored on held-out boards against the true cards,
  **still with first-guess rates**: "holds a point" log-loss 0.478 (0.617 without how long it was held, 0.671 always the average), AUC 0.86 (0.80); a knight 0.573
  (0.657, 0.687). Next-turn chances against what really happened: AUC town 0.91, city 0.89, road 0.84, card 0.83, win 0.94 (1.6% of the times); a bit too
  sure at the top (said 100%: true 78 to 88%), since hands are estimates and cards get lost.
- What the numbers leave out, on purpose: cards lost to a 7 or a robber, trades with other players, a second town in one turn, Road Building, Year of Plenty and
  Monopoly in `win` (a knight for Largest Army is in), a bank running out.
- 12-30, **all games replayed with the measured rates** (`aids-replay`, run 52737625148: 73,911 boards, 23.7M choices, 0 broken; artifacts `data-replay-0..3`).
  Held-out boards, log-loss with / without how long cards were held / always the average: a point 0.461 / 0.629 / 0.670; a knight 0.550 / 0.663 / 0.687; two
  points 0.186 / 0.293 / 0.462. The point reading is honest at every level (said 74%: true 71%; said 92%: 90%).
- 12-30, **probe** (run 52742591493, 106,268 held-out questions): **no number is known inside the net at 0.95 or more, so none leaves the twins.** Share explained
  inside the net, others' seats: next turn 0.40 to 0.62, win 0.44, points held 0.77, knights held 0.72, rolls to a build 0.34 to 0.69, Longest Road roads 0.71,
  road cut 0.01. The true points held: 0.59 from inside the net, 0.65 from its raw input, **0.74 from our numbers**; true knights 0.38, 0.39, **0.49**.
- 12-30, **twins running** (`aids-twins`, run 52743906923, commit 7eb8f49): base, next+win+dev, all groups; seeds 1 and 2; 12M choices each (not 20M: a job must
  finish or the twins aren't equal). `aids-wins` running (run 52741031870). `aids-cheat` (run 52743853996) was cancelled once for room and starts again by itself.
- 12-30, **own-wide merged** (1b646d7): the aids now also work for 2 to 6 players and wild tables (deck and bank from `rules.wild`); with 5-6 players `next`
  counts the building step between turns, without trades. PyTorch = JS at 2, 3 and 4 players (largest difference 7e-7).
- 12-30, **sure wins** (`aids-wins`, run 52741031870). Four of our net, 4,000 games: 3,881 turns with a sure win, 3,647 taken; 1.46 missed per 100 seat-games; the seat
  then lost in 84 of 16,000: **the check can gain 0.53 points at most (0.42 to 0.65)**. Against 3 GS, 3,000 games: 1.9 missed per 100, at most 0.43 (0.25 to 0.74).
  With the check, 1 vs 3 without, 8,000 games: 25.5% (24.6 to 26.5; even 25): fits, too few games to prove so small a gain. Kept: it can only take certain wins.
- 12-30, **our net shown the true hands**, 1 vs 3, 8,000 games: 25.5% (24.5 to 26.4): no gain seen. It learned on estimates, so this can understate.
- 12-30, **v4.2 shown hidden cards** (`aids-cheat`, run 52743853996), 1 vs 3 plain v4.2, 4,000 games each: true hands 25.3% (24.0 to 26.7), true development cards **26.5%
  (25.2 to 27.9)**, both **27.4% (26.1 to 28.8)**. So perfect card counting is worth little (no gain shown; the bar "under 26%" is just missed) and knowing the development
  cards gained v4.2 about 1.5 points (0.2 to 2.9), both together 2.4. Our reading of them is far from perfect, so it can get only a part of that.
- 12-30, **twins done** (run 52743906923; all six learned from 12M choices; 2,981 held-out boards). Gain in log-loss of the real winner (from 0.483; higher = better):
  | with | pair 1 | pair 2 | both |
  |---|---|---|---|
  | next, win, dev | +0.0017 (0.0012 to 0.0021) | +0.0013 (0.0008 to 0.0018) | +0.0015 (0.0012 to 0.0018) |
  | all groups | +0.0020 (0.0017 to 0.0024) | +0.0017 (0.0013 to 0.0022) | +0.0019 (0.0016 to 0.0022) |

  **The bar is passed in both seeds, but the gain is small: 0.3% of the loss.** Same move as GS: next+win+dev +0.18 and -0.22 points, all -0.03 and -0.23, so no gain in copying.
  The intervals count luck of the boards only, not of the training; with two seeds that is only roughly seen. **Whether it wins more games is not measured.**
  turns+long+race add only about 0.0004 more (no interval computed): left out. Leaving out one group at a time (7 nets, about 24 job-hours) is **not started**: such parts of
  0.0015 can hardly be told from the luck of one training. First the arena check: twin with next+win+dev against twin without, 1 vs 3 and 3 vs 1 or against the same third player.
- 12-30, whole test suite on the merged branch: 422 of 422.

### Arena check of next+win+dev: the rule, fixed before any game (coordinator, 12-30)
- 1 twin WITH the inputs vs 3 of its own twin WITHOUT (nwd-1 vs base-1, nwd-2 vs base-2), sure-win check off on both sides, 16,000 games a pair, seeds 4010 and 4011
  (never used), our harbours, standard table. Run `own-run/aids-arena`, 4 jobs. Even = 25%. This replaces "each against 3 v5.0" above.
- **Pooled over both pairs (32,000 games, 95% interval as for all bars, about ±0.47): lower bound above 25% = the inputs stay in for good. Upper bound under 25.5% = they are
  left out of the next training. In between = they stay in the code, no more tests, and the next training decides nothing on them.** If both hold, the first counts.
- Both pairs are also reported apart: two trainings are the real weak spot. No leave-one-out nets.
- 12-30: first start (`aids-arena`, run 52782137409) stopped before any game: the twins were made with the code before own-wide's wild tables, and today's code refuses that
  in-between input. Started again as `aids-arena2` from the very code they were trained with (7eb8f49 plus the lines that fetch and add up). Same seeds, unused; rule unchanged.
- 12-30, **RESULT** (`aids-arena2`, run 52823488463): **pooled 25.19% (24.72 to 25.67), 32,000 games** (by board ±0.41). Pair 1 25.35% (24.68 to 26.03), pair 2 25.04%
  (24.37 to 25.71), 16,000 each. **In between, by either interval: the inputs stay in the code, no more tests, and the next training decides nothing on them.**
  If they help at all in play, it is by under 0.7 points. No game hit the turn limit.
- 12-30, **time of the sure-win search** (busy laptop, 4,746 positions, half with hands made big): half under 0.1 ms, 95% under 7 ms, but 9 s once. The player now stops
  after 2,000 steps (at most 0.6 s there), which finds 86 of 88 wins of played positions. The games above ran without that stop.
- **For own-wide:** new games made with `data.js` from this branch carry the numbers (`.z`: next, win, dev), and `train.py --aids next,win,dev` learns from standard, other
  and wild tables together (tried on the laptop with 50,000 questions). Games made before the merge have no `.z`: `replay.js` adds it for the standard table
  only, so own-wide should merge this branch **before** it makes its big batch of games. Every file of one training needs a `.z`.
