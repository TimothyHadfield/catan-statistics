# Own network, deeper: where it loses win chance, and played-out look-ahead on top

## NOW (12-31 evening; rules over everything below)
**Net A is live as Expert v5.2 (main ae73e86).** B4 ended without a gain. The auditor's verdict on track B: GO WITH CHANGES. It replaces every condition for B5 further down.

**1. The table a person faces (written before any game of it; a measurement, NOT a ship bar).** One GS against three v5.2 (net A) and one GS against three v5.1, same boards and seats, **seed 5140, 8,000 games each** (`round2/gs-faces.json`,
`copy-run/gs-faces`, 4 jobs). GS is the strongest player we have that isn't ours, so it stands in for a strong person: 25% is an even share, the further below, the nearer to Tim's goal. Read once, when all 16,000 games are there:
`node tools/own/ship.js --faces gs A old --games 8000 DIR`. GS plays on GitHub runners only.
**RESULT (run 53058776528, read once 12-31 after all 16,000 games were in, 2.7 job-hours): one GS wins 21.36% (20.51 to 22.21) against three v5.2 and 23.35% (22.49 to 24.21) against three v5.1; difference -1.99 (-3.19 to -0.79).**
So GS is under its even share of 25% at both tables, and v5.2 took 2 points more from it. Still more than one game in five: a player as good as GS loses in the long run, but not "nearly impossible to beat". People were not measured.
Yardstick and skill-level numbers of v5.2: branch `v5.2-numbers`, 7a33c44, handed to the coordinator to merge.

**2. Track B from here**
- **No more recipes, and no more labels from the v5.0 network.** The offline judge (points a look, points a game) is no longer a gate: it errs both ways (A-half minus B: +0.86 promised, +2.63 played; R2 cleared its bar offline and missed in games).
  **Nets are chosen by games only: 160,000 each, about 6 job-hours for a pair, about +-0.24.**
- **One second-generation round, ONLY if A2 (net A under Master) passes its own bar** (`master-plan.md`, branch `master-look`; its builder reads it, the coordinator says so here). **Nothing of it is launched before that word.**
  | Step | What, fixed now | Config in `tools/own/round3/` | Job-hours |
  |---|---|---|---|
  | Hidden cards | the look-ahead with net A, seed 5142, 24 games: 0 different answers, both planted faults caught. Otherwise no training | `labels1.json` (`peek-A`) | about 1 |
  | Labels | net A plays and answers, the look-ahead on net A comments: about 75,000 new looks from 6,672 games, boards 22,000,000 to 22,006,671. Search as for R2's labels (32 worlds, 4 moves, 2 rounds, halving; Master's fixed form has 16) | `labels1.json`, `labels2.json` | about 13 |
  | Training | starts from net A, R2's recipe unchanged: 2M draws, rate 0.0003, shares 0.3/0.1/0.6, unsure changes teach the old move. Only the new labels | `train.json` (fill in the two label runs) | 1 |
  | Games | the new net and A, one against 3 v5.1, **seed 5141, 160,000 games each** | `games.json` (fill in the training run) | about 6 |
- **Bar: new net minus A, paired by board, lower bound above 0. Read once.** If it wins, it still runs all of step 1's bars before it could ship (seeds 5106 to 5109 for the arena tests).
- **If A2 misses, or this round misses, track B closes.**
- Known limits, said beforehand: the look-ahead changes fewer picks if A already took some over; the labeler stops itself under 8% or over 35%. The old GS rows (60%) are the same ones A learned with.

**3. Was the learn-from-scores test ever seen to fail?** (auditor's question) Yes, in part: run 52958522105 (`own-tests/b4-3`, 12-31 11:46 UTC, before B4 trained) planted `FAULT=values`, and the test failed at the loss by itself
(0.25/0.02/0.73 instead of 0.18/0.81/0.01); `mirror`, `mask` and `file` were caught too. But that first check stopped the script, so **the short training after it, the part rewritten after it had failed once, had never been seen to fail.** Done now, on the laptop
(12-31 12:41 local time, test at b6e461d): the new `FAULT=scores` turns the sign of the training's scores only. Clean: the better second move is picked 82%, the worse one 3%, "all good". With the fault: 10% and 58%, and the test fails at that check, after the loss's own check passed.

## AFTER THE AUDIT (12-31, 08:50 UTC; written before any game of it)
Tim: "I really want you to keep working on improveing the catan expert as much as you possibly can"; goal: "nearly impossible to have a winning record against in the long run, no matter the human."
**Audit of training round 1: GO WITH CHANGES, accepted by the lead.** Its scripts, run again 12-31 with the same numbers: `node tools/own/audit-judge.js S` (S holds `nets/net-A`, `nets/net-A-half`, `nets/net-B` of run 52916520136 and
`labels/` = the `part-*` of runs 52880653818 and 52900258312), `node tools/own/audit-repeat.js MAP` (the `part-*` of the leak maps 52773404450 and 52773439149).

**Facts**
- With equal draws A saw each look about 12 times, A-half about 24. So A against A-half was not a fair comparison of data.
- Look-ahead's changed move is found, on boards learned from: A 40-41%, A-half 67%; on unseen boards: A 18.4%, A-half 19-20%.
- Points a look on unseen boards: A +0.079 (+-0.058), A-half +0.01 and +0.06 (+-0.07, two sets of boards), look-ahead itself about 1.1 (optimistic: scored on the worlds it chose with). **Memorising is the likeliest limit.**
- Later moves: a second set of 32 worlds repeats a changed pick 52% of the time. Changes under 2 standard errors are 53% of all changes and carry 21% of the points. Openings repeat 88%, yet A finds 23%.

**STEP 1: is net A good enough to ship?** (about 15 job-hours) A minus plain v5.1, same boards and seats, interval 95% by board; bars on its LOWER bound:
| Against three | Boards | Games each | Bar |
|---|---|---|---|
| GS | seed 5073 | 8,000 | above 0 |
| v4.2 | seed 5074 (8,000) + seed 5063 (8,000 new for both) | 16,000 | above 0 |
| Hard | seed 5075 (16,000) + seed 5064 (24,000 new for both) | 40,000 | above -1 |
- Plain v5.1 has played 5073, 5074, 5075 (runs 52875337691, 52880648076, 52870407561). First games 3,800 to 4,199 of each again (they cross the border between two old jobs). An opponent's old games are used only if all 400 are
  identical in every recorded number (winner, points, turns, offers, trades, cards); otherwise plain plays all of that seed again.
- **Only if all three pass:** 3 players against 2 v5.1, 16,002 games, seed 5100, lower bound above 32.8%; trick bots against 3 A, 4,000 each, upper bound under 10%: spammer 5101, robber-hater 5102, seven-hoarder 5103; Open table, one A
  against 3 v5.1, 16,000 games, seed 5104, lower bound above 25% (otherwise Open stays on v5.1); one speed check. Then stop and report: the coordinator decides on the ship. The site is not changed.

**STEP 2, beside it: better training from the same labels** (about 3 job-hours). Learned from A-half's half of the boards, judged on ALL looks of the other half (about 38,000, never seen by A-half or R1-R4): points a look, exactly
as `audit-judge.js` counts them (score of the net's pick minus score of the old pick; an answer that was not tried counts 0), differences paired by board.
| Net | Recipe (otherwise as A-half: 30/10/60, rate 0.0003, T 0.01) |
|---|---|
| R1 | 1M draws instead of 3M |
| R2 | R1, but changes under 2 standard errors teach the old shares (the pair's difference over the worlds both were played in) |
| R3 | R1 with T 0.04 |
| R4 | R1's recipe on a quarter of the boards (half of A-half's), 0.5M draws: as many draws a look as R1, the fair data curve |
- **Bar: the best of R1-R3 minus A-half, lower bound above 0.** It is the best of three, picked on the very looks that judge it: to be said beside the number. The independent test is the games on 5061.
- Then that recipe on all 75,926 looks (2M draws: as many a look as R1; boards held out as for A), and it and A against 3 v5.1, 40,000 games each, seed 5061. It replaces A if the paired lower bound is above 0.
- R1 minus R4, lower bound above 0: only then are more labels worth buying. None are bought now.
- A better net from step 2 while step 1 runs: step 1 ends as planned, both are reported, no swap midway.

**For all of it:** bars are fixed; every result is read once, when complete, and never run again for a better number. A job that only ran out of time may be run again on the same games, unread. Jobs of about 2 hours with saved partial results.

**STATE (08:55 UTC, 12-31):** code 2a55f24, configs in `tools/own/round2/`, all queued in this order: `copy-run/ship-replay` = 52935413555, `r2-train` = 52935429766 (R1-R4, then the judge), `ship-gs` = 52935447359, `ship-v42b`, `ship-hard`, `ship-v42a`.
Read (each once, only when complete; `$s` = an empty folder, the old runs' `part-*` beside it): `gh run download RUN -R TimothyHadfield/catan-statistics -p "part-*" -D $s/RUN`, then
`node tools/own/ship.js --same $s/OLD $s/REPLAY`; `node tools/own/ship.js --minus A old --against gs --games 8000 $s/SHIP-GS $s/OLD` (v42: 16000, hard: 40000; it refuses an incomplete set); R1-R4: `node tools/own/judge.js --read judge-judge.json`.
**Replay (52935413555): all 3 x 400 games identical in every number, so plain v5.1's old games on 5073, 5074 and 5075 are used.**
**STEP 1, 3 HARD: PASS (run 52937621291 with 52870407561, read once 12-31 09:50 UTC): A 68.79% (68.31 to 69.27), v5.1 66.09% (65.60 to 66.58), difference +2.70 (2.16 to 3.25), 40,000 games each; bar above -1.**
**STEP 1, 3 GS: PASS (run 52935447359 with 52875337691, read once 12-31 10:38 UTC): A 30.24% (29.26 to 31.22), v5.1 27.02% (26.11 to 27.93), difference +3.21 (1.96 to 4.46), 8,000 games each; bar above 0.**
**STEP 1, 3 v4.2: PASS (runs 52935466090 + 52938890914 with the old games, read once 12-31 11:02 UTC): A 39.59% (38.81 to 40.37), v5.1 37.45% (36.68 to 38.22), difference +2.14 (1.21 to 3.08), 16,000 games each; bar above 0.**
**So all three bars of step 1 are passed. The remaining ship tests are queued** (base a-gates 1fdd59f; arena runs): `a-3p` (5100, 4 jobs), `a-spammer` (5101, 2), `a-hater` (5102, target 1, 2), `a-hoarder` (5103, 2), `a-open` (5104, 4 jobs). Then one speed check, then stop and report.
**TRICK BOTS: ALL THREE PASS (one bot against 3 A, 4,000 games each, each read once 12-31 after it was complete; bar: upper bound under 10%, even is 25%):** spammer **3.0%** (2.6 to 3.6; run 52953579116), robber-hater **2.8%** (2.3 to 3.3; 52958840278),
seven-hoarder **0.7%** (0.5 to 1.0; 52963923188). No game timed out. The A the hater goes for wins 21.2%, the other two about 38%: he can still pick who loses.
**3 PLAYERS: PASS (run 52985328495, read once 12-31 after it was complete): one A against 2 v5.1 wins 35.4% (34.7 to 36.2) of 16,002 games, even is 33.3%; bar: lower bound above 32.8%.** No game timed out.
**OPEN TABLE: PASS (run 52988390158, read once 12-31 after it was complete): one A against 3 v5.1 wins 27.1% (26.4 to 27.8) of 16,000 games, even is 25%; bar: lower bound above 25%.** No game timed out.
**SO NET A HAS PASSED EVERY SHIP BAR.** Ship branch `v5.2` (worktree `.../wt/catan-v52`), tested at e70b05a on main 59514ef: 528 unit tests, page runs 53009065272 and 53013322307. Next: auditor, then the lead merges, then yardstick (`bench.yml`), skill level (`skill.yml`) and live check.
`r2-full` = 52940000241 (training, then its games against A's on 5061).
The governing plan is now `Board and Card Games/docs/48h-plan.md` (outside this repo); this work is its track B.

**STEP 2, THE GAMES: MISSED, A STAYS (run 52940000241, read once 12-31 10:46 UTC). Against 3 v5.1, seed 5061, 40,000 games each: R2-full 27.66% (27.25 to 28.07), A 27.31% (26.90 to 27.72), difference +0.34 (-0.13 to 0.81);
bar above 0.** Not shown better, not shown worse; no second try. A's own number on new boards again: 27.31% (27.61% on seed 5060).

**STEP 2, FIRST HALF (run 52935429766, read once 12-31; 38,268 looks on 3,333 boards A-half never saw):**
| Net | Points a look | Openings | Later | Changed move found |
|---|---|---|---|---|
| A-half (3M draws) | 0.064 (0.042 to 0.086) | 0.40 | 0.002 | 21.8% |
| R1 (1M) | 0.0918 (0.072 to 0.112) | 0.48 | 0.023 | 19.1% |
| **R2 (unsure changes teach the old move)** | **0.0919 (0.073 to 0.111)** | 0.45 | 0.027 | 17.9% |
| R3 (T 0.04) | 0.044 (0.029 to 0.060) | 0.26 | 0.006 | 10.1% |
| R4 (quarter, 0.5M) | 0.080 (0.062 to 0.098) | 0.43 | 0.017 | 18.7% |
- **Bar cleared: R2 minus A-half +0.028 (0.012 to 0.044).** R2 is the best of three, picked on the very looks that judge it. R1 is the same (R2 minus R1 0.000, -0.013 to 0.013); R2 goes on only because the rule says "the best" (by 0.00007).
- **R1 minus R4 +0.012 (-0.003 to 0.027): not above 0, so more labels are not shown to be worth buying.** 0.09 of look-ahead's own 1.09 (optimistic): all of these nets take over very little, nearly all of it at the openings.
- Next, fixed before it runs: `copy-run/r2-full` (`round2/full.json`): R2 on all 75,926 looks, 2M draws, then it and A against 3 v5.1, 40,000 games each, seed 5061.

If step 1 passes: test branch `a-gates` (from main e7b5ca9, never to be merged) plays net A through the page's own worker as `tests/site-expert.js:expert:A`; arena-run entries on it with the seeds above.
The merge jobs' summaries show win rates too: not to be read before all of an opponent's games are in.

**B4: WHY SO LITTLE GETS THROUGH (written 12-31 11:15 UTC, before any training; code and tests committed with it)**
1. **By kind first (`copy-run/b4-kinds`, `round2/b4-kinds.json`, 1 job, no training):** `judge.js` now writes per kind of decision how often it comes a seat and game (where a look is possible), how often look-ahead changes the pick, its points
   **chosen on half of its worlds and scored on the other half** (not flattered), and what old, B, A-half, R1, R2, R4 and `M0` pick there. M0 = the bigger net (m-all, run 52555685310) untouched: is it a fair start? **Points a game** = sum over kinds of
   how often x points a look. The looks were drawn unevenly (an opening nearly always, `end` 5% of the time), so points a look is not what a game feels. The look builder's screen says openings and building carry half of look-ahead's gain; this table says if our labels agree.
2. **Recipes: at most four, each written here after the table is read and before any of them trains.** What the code can do now (draft, not yet chosen):
   - **values** (`--values 1`, arm `value`): the scores of all looked-at moves instead of the pick. Loss = distance from the old shares - expected score / T. Same best answer as the soft targets, but noise averages out over looks instead of being taught as a choice.
   - **mirrors** (`mirrors: 1`): wood and brick swapped, numbers n to 14 - n, both. For a player the same table exactly, so four times the boards for nothing, against memorising. (Turned boards bring nothing: the net has no place numbers.) `tests/own-mirror.test.js` proves it through the engine.
   - **openings** (`--open 0.5`): half of the look rows are openings instead of a sixth.
   - **bigger net** (`init` + `--size M`): from m-all.
   **THE TABLE (run 52958632940, read once 12-31; no bar, it only chooses recipes; points a seat and game, look-ahead's own number not flattered):**
   | Kind | Look-ahead | R2 | A-half |
   |---|---|---|---|
   | all | 22.2 (20.7 to 23.7) | 1.43 (0.81 to 2.05) | 0.44 (-0.34 to 1.22) |
   | openings | 5.8 (5.5 to 6.1) | 0.95 (0.75 to 1.15) | 0.79 |
   | building | 2.9 (2.6 to 3.3) | 0.46 (0.28 to 0.64) | 0.29 |
   | offers, their cards and answers | 7.4 | -0.09 | -0.24 |
   | everything else | 6.0 | about 0.1 | about -0.4 |
   - **Openings and building: 8.7 of 22.2 (39%); the look builder's screen: 9.2 of 17.6 (52%).** Same size, smaller share: our labels also see about 7 points in trading. For the student they are nearly all it learns: 1.41 of R2's 1.43. R2 takes over 16% of what openings hold and 3% of the later moves; its `offer` picks got worse (-0.23, -0.36 to -0.09).
   - **M0, the bigger net untouched: -1.60 (-2.60 to -0.60).** Not a fair start, and A knows 43% of its changed moves where it learned and 18% elsewhere: that is memorising, which more weights don't cure. So no recipe with the bigger net.
   - **Averaging the four mirror views is worse:** old*4 -1.41 (-2.06 to -0.76), R2*4 minus R2 -0.61 (-1.29 to 0.06). Not shipped or used. Likely cause (reasoned, not measured): the scores come from games the old net plays on, so they favour its own plans. That also holds back every net that merely picks differently, M0 too.
   - **Backwards check of 4: A-half minus B is +0.86 (0.10 to 1.61) here, +2.63 (2.10 to 3.17) in games.** Right sign, but about a third: points a game seem to understate games, but this is ONE pair: thin evidence. Hence the changed condition in 4.

   **THE FOUR RECIPES (fixed 12-31 before any training; `round2/b4-choose.json`; all like R2: half of the boards, 1M draws, lr 0.0003, shares 0.3/0.1/0.6, net S):**
   | Recipe | Values | Mirrors | Openings half of the look rows | What it asks |
   |---|---|---|---|---|
   | V | yes | - | - | does learning scores beat learning the pick (R2)? |
   | VM | yes | yes | - | do four times the boards help on top? |
   | VMO | yes | yes | yes | is there more in the openings, where the student does learn? |
   | RM | R2's soft targets | yes | - | mirrors by themselves |
3. **Judge, two halves that swap places** (the 38,268 looks have already picked R2, so they can't also prove the next one):
   - *Choosing:* the recipes learn from A-half's half and are judged on the other, next to R2. The best in points a look goes on, if it is also above R2 in points a game.
     **READ ONCE 12-31 19:02 UTC (run 53016222584): NONE GOES ON, SO B4 ENDS WITHOUT A PROOF RUN AND WITHOUT GAMES.** V is best in points a look but not above R2 in points a game, and both were asked for.
     | Net | Points a look | Openings a look | Changed moves found | Old pick kept where look-ahead kept it | Points a game minus R2 |
     |---|---|---|---|---|---|
     | R2 | 0.092 (0.073 to 0.111) | 0.452 | 17.9% | 92.7% | |
     | V | 0.096 (0.073 to 0.120) | 0.510 | 22.4% | 88.3% | -0.26 (-1.01 to 0.48) |
     | VM | 0.075 (0.052 to 0.098) | 0.388 | 23.2% | 86.2% | -0.59 (-1.33 to 0.15) |
     | VMO | 0.082 (0.059 to 0.106) | 0.388 | 23.4% | 86.2% | -0.16 (-1.01 to 0.69) |
     | RM | 0.073 (0.053 to 0.093) | 0.415 | 19.1% | 90.3% | -0.39 (-1.05 to 0.27) |
     What it says: scores instead of picks find more of the changed moves but also leave more good old picks, and the two cancel. Mirrors hurt: RM minus R2 -0.019 a look (-0.034 to -0.004), VM minus V -0.022 (-0.039 to -0.004), so more boards for nothing is not the cure. Half openings didn't lift the openings.
     No recipe learned trading (`offer` below 0 for all five, clearly for four). None of the four shows a gain on R2; differences under about 0.7 points a game can't be seen here.
   - *Proof:* that one recipe and R2's recipe learn from the OTHER half (`other: 1`) and are judged on A-half's half (`boards: 'half'`). **Bar: recipe minus R2 there, points a look, paired by board, lower bound above 0.** Read once, no second candidate. R2's interval on such a set was +-0.016.
4. **Do points a look become games?** R2-A-half was +0.028 a look, yet R2-full minus A in games +0.34 (-0.13 to 0.81). Those are not the same pairs: A saw each look 12 times, A-half 24, R1 and R2 8. So A resembles R1, and R1 and R2 judged the same. The measure isn't refuted, but it isn't shown either. Fixed now:
   - *Backwards, no new games:* A-half minus B in points a game (from step 1) beside what was played: +2.63 (2.10 to 3.17), seed 5060. Reported, no bar.
   - *Forwards:* the proven recipe on all 75,926 looks (as many draws a look), against A on the same boards: one against 3 v5.1, **seed 5105, 40,000 games each, bar: paired difference to A, lower bound above 0**, read once, no second try. **Played if the proof in 3 passes, whatever size it promises; if the proof fails, no games and B4 ends.**
     CHANGED 12-31 11:55 UTC by the coordinator, before any B4 training had started and before any proof was read. Dropped: "only if the proof says at least +0.7 points a game over R2 (what 40,000 games find 4 times out of 5)". Reason: the measure understated
     the one pair we can compare (+0.86 promised, +2.63 played), and the games cost only about 5 job-hours. One pair is thin evidence for "understates". What it costs: a true gain under about 0.7 will often miss the games' bar, and a miss then doesn't show there is no gain.
   - If the games' upper bound is under half of what the proof promised, points a game is no longer used to choose nets, and B5 buys no labels on its word.
5. A net that wins here still runs all of step 1's bars on its own before it could ship. New seeds then: 5106 to 5109 (5110 to 5129 belong to the Master plan). Cost: about 12 job-hours without those.

## HANDOVER 12-30 evening (a new builder can go on from this block alone; times UTC, written about 00:50 on 12-31)
**Where:** worktree `C:/Users/timha/AppData/Local/Temp/claude/wt/catan-own-deep`, branch `own-deep`, all pushed. Site work: worktree `.../wt/catan-late-offers`, branch `late-offers` (= main d17f86d then). Repo `TimothyHadfield/catan-statistics`.
**Rules:** never ask permission; no Bash tool; files only with Write/Edit; heavy work only on Actions through `Board and Card Games/keep-busy/queue.json` (Edit tool; read it first, it changes; entries at most 4 jobs, 18 unfinished jobs over all our
runs; start with `python "C:/Users/timha/OneDrive/Desktop/my-website/Code Projects/Board and Card Games/keep-busy/keep_busy.py"`); YAML-read a workflow before pushing it; explicit `git add` paths, no force. Read each result ONCE, when complete.
Every commit ends with `Co-Authored-By: Claude Opus 5.6 <noreply@anthropic.com>`. Network: run 52555582770, artifact `net-52555582770-3`.

**Done today:** v5.1 live (merge 7760f6b, all gates passed). Look-ahead vs 3 GS **+10.9 points (8.2 to 13.6): PASS**. Openings tests 1 and 2 pass. Old GS choices kept until 2027-03-30 (run 52860226196). Mix calculated: keeps 20.1 of 20.1 points (needs 18.4).

**NOW (08:40 UTC, 12-31; rules over everything below in this block): TRAINING ROUND 1 IS DONE, BOTH BARS CLEARED. STOPPED HERE: the auditor looks before 300,000 (coordinator's order). Nothing plays, the queue is empty, nothing shipped.**
| One against three v5.1, seed 5060, same 40,000 boards and seats (runs 52928821264 + 52928837073, read once, together) | win rate (by board) |
|---|---|
| A (75,926 looks) | **27.61% (27.20 to 28.02)** |
| A-half (37,658 looks) | 27.30% (26.89 to 27.71) |
| B (same training without look-ahead's choices) | 24.66% (24.31 to 25.01) |

- Bars: A's upper bound 28.02 (stop if under 25.5): clear. **A minus B +2.95 (2.43 to 3.48)**, needed above 0: clear. A-half minus B +2.63 (2.10 to 3.17).
- **For the auditor: A minus A-half only +0.32 (-0.21 to 0.85).** Twice the labels showed no sure gain, at the same 3M draws. Held out, A picks look-ahead's changed move in 18.5% (43.2% on boards it learned from).
  So 300,000 labels are not shown to help; more draws, a bigger net or other shares are untested. Labels cost 6,033 looks a job-hour (not 11,422): 225,000 more = about 37 job-hours.
- **NOT measured for net A:** against GS, v4.2, Hard, 3 players, trick bots, people. Openings look-ahead gained against copies of itself and nearly nothing against v4.2, so a gain against v5.1 alone proves little.
  Seeds 5061 to 5064 are free. A net that would ship: vs 3 Hard lower bound above -2 at 16,000 games. Nets: artifacts of run 52916520136, until about 2027-03-31.

**How it got here (from 04:30 UTC):**
- `r1-labels` (52880653818) done: only **45,511 looks** (slower machines, 6,049 a job-hour), 23.5% changed, openings 15.5%, no Hard tables. All good except the number (65,000 needed), so as planned a second run:
  **`copy-run/r1-labels2` = run 52900258312**, 2,664 boards from 21,000,000, about 30,000 looks, 100 minutes. **Then: check it the same way, and queue `r1-train` with `labelsFrom: [52880653818, 52900258312]`** (`train.json` has both).
- **06:32 UTC: `r1-labels2` good. Both together: 75,926 looks, 6,705 boards, 23.5% changed, openings 15.8%, no Hard tables, 12.6 job-hours. STEP 2 RUNS: `copy-run/r1-train` = run 52916520136** (about 1.5 to 2 hours).
  **08:06 UTC: trained, all three nets whole (3M draws each; artifacts `net-A`, `net-A-half`, `net-B`).** Same move as look-ahead's changed picks, on boards learned from / held out: before 0.7 / 0.4%, A 43.2 / 18.5%, A-half 44.5 / 19.9%, B 4.5 / 5.7%.
  Exam without games (informs only; 938 games, 9,389 decisions; points a seat and game above v5.0): **A +2.31 (0.12 to 4.34)**, A-half +1.39 (-1.01 to 3.69), B -0.59 (-1.36 to 0.13); **A minus B +2.91 (0.85 to 4.78)**, A minus A-half +0.92 (-0.59 to 2.46).
  **STEP 3 RUNS: `copy-run/r1-games1` and `copy-run/r1-games2`** (started 08:10 UTC). How they were made: `games1.json` and `games2.json` with this run id for `"TRAIN_RUN"` in the queue (base = origin/own-deep); read both together, once, when complete.
- `copy-run/smoke-train` (52896885577, thrown away): train, exam and games all work on Actions. 609 decisions a second = about 82 minutes for 3M draws; disk 74 GB free. Its nets and numbers mean nothing (trial labels, 0.5M draws).
- v5.1's yardstick and skill level are LIVE (main c475c6f; 448 unit tests and the page checks pass).

**UPDATE 01:45 UTC, 12-31: LOOK-AHEAD VS 3 v4.2: PASS. 45.9% with, 39.1% without, difference +6.8 points (4.0 to 9.5), 2,000 games each, seed 5052, read once.** 17.4 job-hours, 44.9 of the 48 for all three parts.
**So ALL conditions of the training round are met, and STEP 1 IS RUNNING: `copy-run/r1-labels` = run 52880653818** (setup job passed 01:44 UTC; 3 label jobs of 150 minutes, so done at about 04:30 UTC).
**EXACT NEXT STEP when it has finished well:** (1) `gh run download 52880653818 -R TimothyHadfield/catan-statistics -p "part-*" -D $s/labels`, `node tools/own/copy-part.js --merge $s/labels`: 65,000 looks or more, changed between 8 and 35%, openings about 15% of
the looks, no Hard tables. (2) Queue step 2, with the content of `tools/own/round1/train.json` as `config` (the labels' run id is already in it), on top of `keep-busy/queue.json`:
`{ "run": "copy-run/r1-train", "base": "SHA of origin/own-deep", "file": ".github/copy-run.json", "jobs": 3, "after": [52880653818], "config": ... }`, then run keep_busy.py. Then step 3 below. A label job that failed: its boards again
(labels-0 = from 20,000,000, labels-1 = 20,020,000, labels-2 = 20,040,000) as a new run, `"games": 20000, "jobs": 1`; both run ids in `labelsFrom` (only finished parts are fetched).
**TEST 3, OPENINGS IN THE PHONE FORM, 12-31 03:55 UTC, each read once: vs 3 GS PASS, 31.15% against 27.02%, +4.13 points (3.02 to 5.23), 8,000 games each (bar: above 0; run 52875337691). vs 3 Hard PASS, 67.89% against
65.89%, +2.00 (1.23 to 2.77), 16,000 each (bar: above -1; run 52870407561).** About 3,500 to 3,700 questions a game. **vs v4.2: MISSED, 38.09% against 37.51%, +0.57 (-0.59 to 1.74), 8,000 each (bar: above 0; run 52880648076, read once 05:35 UTC). So TEST 3 AS A WHOLE IS NOT MET: openings look-ahead does not ship on this evidence.**
No second try on the same bar (that would be choosing the luckier number); what to do with it is the coordinator's or auditor's call. Not explained: against copies of itself +5.8, GS +4.1, Hard +2.0, v4.2 +0.6.
**LOOK-AHEAD (the label maker) vs 3 HARD: PASS, 73.99% against 69.30%, +4.75 (2.13 to 7.37), seed 5085, run 52866959708, read once.** 1,938 of the 2,000 look-ahead games: one job ran out of time, so 62 games were never
handed out (by the clock, not by result); both numbers compared on the 1,938. So Hard tables MAY be used for labels in a later round. This round has none.
All of test 3 ran as: `open3a` = 52875337691, `open3b` = 52880648076, `open3c` = 52870407561. The queue is empty.
`bench-run/expert-v5.1` and `skill-run/expert-v5.1` have finished well too; their numbers are not on the site yet (how: below).

### What each run decided (12-31: ALL of these are done and read, results above; kept for the bars)
| Run | Decides | Bar, fixed before |
|---|---|---|
| `deep-run/v42a` 52828267345 (complete, NOT read) + `deep-run/v42b` 52831155769 (2 jobs playing since 20:13) | look-ahead vs 3 v4.2, seed 5052, 2,000 games each: the LAST condition of the training round | "look minus plain", lower bound above 0. Not above: stop, report, no training |
| `deep-run/vhard` 52866959708 | look-ahead vs 3 Hard, seed 5085, 2,000 each: may Hard tables be used for labels, in a LATER round | lower bound of the difference above 0; else Hard tables stay out. The 75,000 leave them out anyway |
| `deep-run/open3c` 52870407561 (Hard, seed 5075, 16,000 each) | test 3: phone-form look-ahead at the openings in v5.1, minus v5.1 | lower bound above -1 |
| `deep-run/open3a` (GS, 5073) and `deep-run/open3b` (v4.2, 5074), 8,000 each, in the queue | test 3 | lower bound above 0 in both. All three met = worth shipping, after Tim's iPhone speed number (speed.html) |
| `bench-run/expert-v5.1` 52869785206 | nothing: the Benchmark's yardstick for v5.1 | - |
| `skill-run/expert-v5.1` 52874004206 | nothing: the "By skill level" chart | - |

### How to read each one (PowerShell, in the own-deep worktree; `$s` = an empty folder in your scratchpad)
Finished? `gh run view RUN -R TimothyHadfield/catan-statistics --json status,conclusion,jobs --jq '.status,.conclusion,(.jobs[]|[.name,.status,.conclusion]|@tsv)'`. Run id of a branch: `gh run list -R TimothyHadfield/catan-statistics -b deep-run/open3a -L 1`.
- **v4.2:** `gh run download 52828267345 -R TimothyHadfield/catan-statistics -p "part-*" -D $s/a`; `gh run download 52831155769 -R TimothyHadfield/catan-statistics -p "part-*" -D $s/b`; `node tools/own/deep-part.js --merge $s/a $s/b`.
  Both comparisons must show 2,000 games; the last line is the difference. Then report it at once with the job-hours (12.2 for the test + 15.3 for GS so far, budget 48).
- **vhard, open3a, open3b, open3c:** the same with one folder: `gh run download RUN -R TimothyHadfield/catan-statistics -p "part-*" -D $s/x`; `node tools/own/deep-part.js --merge $s/x`.
- **bench-run:** in the late-offers worktree, first `git fetch origin` and `git merge origin/main`. `gh run download 52869785206 -R TimothyHadfield/catan-statistics -n bench-data -D js`; add `<script src="js/bench-data-expert-v5.1.js?v=1"></script>` under v5.0's line in index.html.
- **skill-run:** `gh run download 52874004206 -R TimothyHadfield/catan-statistics -n skill-data -D $s/skill`, copy `skill-data.js` into `js/`, `SKILL_V` + 1 in `js/skill.js`, `skill.js?v=` + 1 in index.html (both 2 now). Check that `expert-v5.0` is still in the file.
  Then `node --test` with every `tests/*.test.js` named (17 minutes on the laptop), push to main, `python C:/Users/timha/.claude/hooks/live-check.py <worktree>`, note it in `docs/late-offers.md` (steps 2 and 3).

### The 75,000-decision training round (approved by Tim; starts by itself, no new go needed)
**Conditions:** GS above 0 (yes), v5.1 on main (yes), mix 18.4 or more (yes, 20.1), v4.2 above 0 (yes, +6.8). Everything about it: AUDIT block of `docs/copy-lookahead-plan.md`.
The four configs lie ready in `tools/own/round1/` and pass `copy-part.js --plan`. Each becomes a queue entry `{ "run": "copy-run/NAME", "base": "SHA", "file": ".github/copy-run.json", "jobs": N, "config": <the file's content> }`, SHA = `git rev-parse --short origin/own-deep`.
1. **`copy-run/r1-labels`** (`labels.json`, 3 jobs of 150 minutes, about 7.5 job-hours): boards from 20,000,000, `openings: 0.3` = about 15% of the labels, no Hard tables, T 0.01. Expect about 75,000 to 85,000 looks (11,422 a job-hour in the trial; 25% or so changed).
   The merge job's summary shows the table (or: download `part-*`, `node tools/own/copy-part.js --merge $s/labels`). Under 65,000 looks: a second run with `from` 21,000,000, and both run ids in `labelsFrom`.
2. **`copy-run/r1-train`** (`train.json`, 3 jobs, then the exam): put the labels' run id (a number, no quotes) for `"LABELS_RUN"` in all three. Nets A, A-half, B; 3M draws, 30/10/60, rate 0.0003, old choices from run 52860226196. Artifacts `net-A`, `net-A-half`, `net-B`.
   In the logs: agreement with look-ahead's changed picks, on boards learned from and held out, before and after. The exam informs, it stops nothing.
3. **`copy-run/r1-games1`** (`games1.json`, 4 jobs: A and B) and **`copy-run/r1-games2`** (`games2.json`, 2 jobs: A-half): put the training run's id for `"TRAIN_RUN"`. 40,000 games each vs 3 v5.1, all on seed 5060.
   Read together when all are complete: download the `part-*` of BOTH runs into one folder, `node tools/own/copy-part.js --merge $s/games` (prints each win rate and A minus B, A minus A-half, on the same boards).
4. **Bars: stop if A's upper bound is under 25.5%, or A minus B isn't above 0 (lower bound). Otherwise the auditor looks**, then 300,000 with these labels used again. A net that would ship: vs 3 Hard lower bound above -2 at 16,000 games.
**Seeds:** 5060 this round's games; 5061 to 5064 free for later nets; 5071 not needed (test 1 was clear); used up: 5050-5056, 5070, 5072-5075, 5080-5085, 5023-5027, 5030; boards 29,000,000+ = the trial, never for training.
**NOT verified:** `train`, `exam` and `games` of copy.yml have never run on Actions (only `keep`, `label`, `peek`); the exam was checked on the laptop on 60 games. Disk and memory of a runner with the old choices plus the new ones. The training time is a guess (1 to 2 hours a net).

**Not to be built without a new order:** look-ahead on laptops only (at most 15 seconds for all three computers' turns together), the three extra math inputs, anything on the site.

Written 2026-12-30, **before any game of it**. Branch `own-deep` (from `own-net`). Nothing here goes to main or the live site.

## Tim's words
"keep working on improveing the catan expert as much as you possibly can"; 12-30 at night: "you have enough work to be able to keep working for
the next 10 hours straight without instruction or pause?" Goal: "nearly impossible to have a winning record against in the long run, no matter the human."

The network: `s-all` (run 52555582770, artifact `net-52555582770-3`, size S), about level with Good Settler (26.25%), 36.6% vs 3 v4.2.

## Questions
**A. Which kinds of decision cost our network the most win chance?** For v4.0: opening towns about 6 points each, offers 0.7, the rest unclear.
**B. Does playing the best few moves out (many sampled worlds, the network in every seat) win more games, and at what cost?** Search over GS
judged by its win estimate one step ahead missed (26.05%). Played-out search is untried here.

## A. Leak finder (`tools/own/leak.js`)
- Self-play games of our network (4 seats). Decisions are drawn at random per kind; a rare "nearly certain" group (top share 95% or more) is its own stratum.
- **Options** = the network's own likely answers to that question (share at least 0.5%, at most 6; opening towns 10), always with its pick, and in a turn
  always the best offer and "end turn" when allowed.
- **Worlds:** other hands, development cards, deck and dice dealt again from what the seat can legally know. Same world, dice and deck for every
  option. All four seats played by the network to the END of the game. 128 worlds an option (opening 192).
- Recorded for each world and option: win or not, and our own win output at the start of my next 1st, 2nd, 3rd, 4th and 6th turn.
- **Loss** = best option chosen on one half of the worlds, scored by real wins on the other half, both ways round, minus the pick's wins. So noise
  can't look like a mistake; a weak chooser gives a loss that is too small, never too big. Two choosers are reported: real wins, and the win output
  after k turns (less noise). Fixed here: **the main number uses the win output at my 2nd next turn**; the others are shown beside it.
- Per game and seat = loss x how often the kind comes up. Intervals by self-play game (bootstrap), decisions weighted by how often they come up.
- **A kind "matters" when the interval of its loss is above 0 and it is worth 0.5 points a game or more.**
- **Offer limits:** 1 with 3 offers a turn (engine's own maximum), 1 without the "nobody at 8 points" limit, 1 with both, each vs 3 of today's, 8,000
  games. Bar: lower bound (by board) above 25%, then once more on a new seed.

## B. Look-ahead (`js/own/own-deep.js`)
1. **Offline, from A's records, no new games:** for every way to choose (worlds 8-64, turns ahead 1-6 or to the end, how much the network's own
   preference counts) the win points gained on worlds it did not use. Settings are picked on self-play games with even numbers, and scored once on
   the odd ones. Cost = network questions a decision.
2. **Arena, 1 with vs 3 without (even 25%):** a phone setting (at most 50 questions a normal decision; 1 s p95 at 20 ms a question) and a teacher
   setting (no phone limit; what fits in the free computers). Only on the kinds A says matter.
   Practice of at most 1,000 games a setting, at most 6 settings. **Bar: 4,000 or more new games, lower bound above 25%.**
3. A miss of both closes B for this network. A hit of the teacher setting only = labels for later training, not a player.

## Fairness
Worlds come only from the seat view, the seat's notes and the public log. Other seats' notes in a world are made from my view too: a steal I was not
part of stays unknown. Answers that the engine already filled in for seats that can't pay are wiped. Tests: hidden cards, deck and seeds
swapped -> the very same picks and scores; the real table is not changed by thinking. Each test is seen failing on a planted fault.

## Speed
The net in JS is about 85% matrix work. On the runners a small C++ version (`tools/own/native/`, built there with the g++ they have) runs the same
weights; it must agree with the JS one within 0.0001 on 2,000 positions and a planted fault must fail, in every job, before any game.

## Seeds
Leak games 5000-5019, practice 5020-5049, bars 5050-5099 (others use 2000-2199, 3000-3199, 4000-4099). Used ones are listed below.

## Where it runs, cost
Own workflow `deep.yml`, branches `deep-run/<name>`, config `.github/deep-run.json`. At most 18 unfinished jobs over all our runs, through
`../keep-busy/queue.json`. A job stops handing out work at its `minutes` (at most 320) and saves as it goes. Calculated before measuring speed: leak map
8-16 jobs x 5 h, offers 3 jobs x 1 h, practice 6 x 5 h, bars 2 x 10 x 5 h.

## Not planned
Training, the site, GS in any part.

## NEW ORDER (12-30, after the process-auditor; written before any game of it; where it differs from A and B above, this counts)
Why: the learning-to-win pilot does not start before look-ahead is tested. HexN, 2 players (outside result): self-play from a copied network +0.04
(-0.74 to +0.82), search at play time +6.3 points (5.2 to 7.5) with 6 moves, 64 worlds, 8 turns.

**1. Look-ahead test, teacher setting (no phone limit), 1 with against 3 without (even 25%).** It doesn't wait for the leak map.
- **Where it looks:** every kind of question with a real choice: openings (towns and roads), a normal turn (build, dev cards, bank, offers and their
  cards, end turn, before the roll), answers to offers, robber tile and victim, discards, free roads. Why all: HexN searched every move, no kind is
  known to be useless, and leaving kinds out after a look at practice results would be more settings than allowed. Never when only one answer is
  worth trying: at most 4 answers with a share of 2% or more, no look when the network gives its own answer 90% or more.
- **Three settings, no others:** `t16` = 4 moves x 16 worlds, stopped at my 2nd next turn, judged by our win output (the auditor's start); `t16p` = the
  same, and a move half as likely must be 0.7 points better (c = 0.01 per e-fold; reason: the noise per pair is 0.09, so 16 worlds leave 2.3 points of
  noise and the best of 4 would often be luck); `t32p` = the same preference, 32 worlds, the worse half dropped at 8 and at 16 worlds.
- **Practice (seed 5023, at most 6 job-hours: 2 jobs x 150 min, and 48 games of at most 20 min to prove the player and the speed).** Practice games of
  1 against 3 would give 200 games a setting (+-6 points), useless for choosing. So: decisions from self-play, each answer played on in 64 worlds,
  each setting chooses from one half, scored on the other half by the win output at my 4th next turn; real wins stand beside it.
  **The setting with the highest total a seat and game goes to the test**, whatever the total is. Kinds are not dropped.
- **Test: 2,000 games, seed 5050, run once** (2 runs of 1,000 games, at most 4 jobs each, read together). Interval = Wilson, 95%, as all bars here;
  the interval by board stands beside it. **Lower bound above 25% = pass. Upper bound under 27% = look-ahead is dropped for this network. Neither =
  exactly 2,000 more on seed 5051, the 4,000 read together: lower bound above 25% = pass, otherwise not. No other extension.** Not read before a
  2,000 is complete. This is a gate for the next plan; a player that would ship still needs the 4,000-game bar.
- Reported too: questions and seconds a decision, by kind, so we know if any form fits a phone (50 questions a decision) or only openings.
- Expected cost: about 45 looks a game x 4 moves x 16 worlds x 45 questions = 130,000 questions a game, at 1.1 ms: 20 job-hours for 2,000 games.

**1b. Does it see hidden information? Checked in the arena's own games before the test counts** (`tools/own/peek.js`, seed 5024, 24 games, about 1,000
decisions with a look, at least 500 needed). At every move of the look-ahead player the REAL table is changed in all it can't know: other hands and
cards, deck order, the seed of dice and deck, who can pay an offer, stolen cards in the log; once dealt from what is publicly possible, once simply
mixed. Its notes come from changed tables too, all game long. Asked again with the same search numbers. **Clean = the same move and the same score
of every answer, every time.** Streams: game and made-up tables use the same generator, so also: no made-up seed within 5,000 numbers of the real
one, and the made-up dice and next card agree with the real ones no more often than chance (z under 4). Planted faults that must be caught in the
same job: the made-up table is the real one; it gets the real seed. **Not clean = the test does not count, nothing else runs.** The test itself
(2,000 games, seed 5050) is not changed by the 48 practice games.

**1c. Other opponents** (approved by the coordinator 12-30; the look-ahead foresees copies of itself exactly, others not). Same setting as the test.
1 look-ahead vs 3 v4.2 (seed 5052) and vs 3 Good Settler (seed 5053), 2,000 games each, and plain (the same network without look-ahead) in the same
seats on the same boards. **The number: look-ahead minus plain, in win points, interval 95% by board (four games = one draw).** Lower bound above 0
against BOTH = the gain is real beyond copies of itself, and the next plan may rest on it. Against one only, or neither = it may not. Run once, no
extension. Known before: plain vs 3 v4.2 about 36.5%, vs 3 GS 26.25%. Good Settler's weights only on the runners, own-net's way (since 12-31 never a run artifact: `tools/gs-web/weights.sh` in each job that plays it, from 3918707; downloads take result files only, `-p`). Runs of at most 3
jobs. Not read before a comparison is complete. Expected, for 4 x 16: 22-28 job-hours with look-ahead, 2 without. Over 40 = ask the coordinator first.

**1d. Where the gain comes from:** questions and seconds a decision by kind, how often each kind changed the network's pick, from the test's games.

**2. Leak report, after the look-ahead test.** The main number changes, before any game of it: chosen by the win output at my 2nd next turn on one half
of the worlds, **scored by the win output at my 4th next turn on the other half**; the same choices scored by real wins stand beside it. Reason: with
real wins the sum over the kinds would be known to +-14 points a seat and game (auditor). Its weakness: if the win output is wrong about a kind of
position, so is this number; the slope table (real wins against the output's difference) shows that.
- **Spread between plausible moves** (`spread` in `tools/own/leak.js`): p_j = the network's shares of the moves tried, made to add up to 1; x_j = win
  chance of move j, in points; m = sum p_j x_j. Per decision sum p_j (x_j - m)(x'_j - m'), with x and x' from two separate halves of the worlds, so
  noise adds nothing on average. The spread is the root of its mean over decisions: how far a move drawn from the network lies from its average.
- A kind can be judged only if half its interval is under 0.5 points a game. If the size can't give that, the plan says so and the map is cut down.
- **Size and expected precision, written before any game of it (12-30):** `leak1a` (seed 5000) and `leak1b` (seed 5002, game numbers from 10,000), 2 jobs
  x 320 min each, 64 worlds an answer (first town 96), played to the end. Calculated: 1,000-1,500 games played on a minute a job, about 270 a
  decision, so 5,000-7,000 decisions. Noise a decision taken from smoke1 (only 4-15 decisions a kind, so these are rough guesses, taken 30%
  smaller for twice the worlds). Expected half interval in points a seat and game: end, bank, answer, victim, discard, both first towns, setup roads, before the
  roll, free road: about 0.5; offer, offer cards, dev cards, tile: 0.5-0.7; **build: about 1**. A half interval of 0.5 for build would take about
  6,500 decisions of that kind alone. **Cut out: the "95% certain" group** (22.5 a game; would take 30,000 or more decisions): nothing is known about it from this map.
  Decisions are shared out by what each kind needs, not by how often it comes up. Sum over all kinds: about +-2.
- Runs of 2 jobs, read together (`deep-part.js --merge A B ...`, `from` = first game).

**Budget (coordinator, 12-30):** the test and both parts of 1c together at most 48 job-hours. Order: clean check, test, vs Good Settler, vs v4.2.

**3. Offers:** only "no limit when someone has 8" (`n10`), 40,000 games; 3 a turn can't change anything (below).
**3b. If `offers2` confirms it (lower bound above 25%)**, written before those games: 1 with the limit lifted vs 3 v4.2 (seed 5055) and vs 3 Good
Settler (seed 5056), 8,000 games each, and plain on the same boards and seats. Number: difference in win points, 95% by board. Lower bound above 0
against both = worth proposing; below 0 against either = not. Run once.
**Who does a late trade help?** (`tools/own/leader.js`, practice seed 5025): each time an offer of that player is taken up while another seat has 8 or
more, the game is played on 100 times with the deal and 100 times without, same new dice. Reported apart for trades WITH the seat at 8+ and with
someone else: my win chance, the leader's, how many trades lift the leader by 5 points or more. Then a write-up of what would change in `js/own` and
in the site's worker. Nothing ships.

## PROGRESS
**Results, newest first (12-30, evening):** (what is still playing and what comes next: HANDOVER at the top of this file)
- **OPENINGS ONLY: both tests pass. One with look-ahead on its two towns and two first roads vs 3 v5.0: 30.5% (29.6 to 31.4; 32 worlds, run 52861265163), phone form with 16 worlds 30.8% (29.9 to 31.8; run 52862717331),**
  8,000 games each, played with code version 8bf7c48. Next: `open3a/b/c` (plan, section 5, test 3).
- **`limit1` = run 52862735230:** with at most 12 looks a move the hidden-information check is clean (0 of 2,186), and 240 practice games gave 43.75% (37.6 to 50.1; practice only). The most questions in one move fell from
  about 940,000 to 31,298; questions a game stay about the same (117,921). In those 240 games the limit left out no question at all ("overTheLookLimit": 0), so it costs nothing in ordinary games.
- **v5.1 IS LIVE: merge 7760f6b on main (12-30), all gates passed** (`docs/late-offers.md` on main). Its yardstick and skill-level runs are queued: `bench-run/expert-v5.1`, `skill-run/expert-v5.1`.
- **LOOK-AHEAD VS 3 GOOD SETTLER: PASS. 36.6% with, 25.7% without, difference +10.9 points (8.2 to 13.6), 2,000 games each, same boards and seats, seed 5053** (runs 52823512239 + 52826169436, read once,
  together). 15.3 job-hours; 119,724 questions a game. So the gain is real against players it can't foresee exactly. vs v4.2 (52828267345 + 52831155769) still running.
- **Gate a of v5.1: pass, +0.42 (0.20 to 0.65)** vs 3 Hard against v5.0. Main b563c7c merged into `late-offers` (a05b66f), unit tests and page check pass on it.
- `copy-run/step0` = 52859813059 failed in setup (numpy not seen by `python3 -I`), fixed in 8f8c46f, again as `copy-run/step0b`.
- **`copy-run/step0b` = run 52860226196: all three good.** (1) Old GS choices: every file whole, a second copy `data-keep-standard` in THIS run until 2027-03-30: use `oldFrom: 52860226196` for training.
  (2) Trial of the labels: 6,701 looks in 35 minutes (more than the 5,000 allowed: the job stops by time, not by number), 11,422 a job-hour, so 75,000 = about 7 job-hours; 26.9% changed; 16 worlds choose the
  same as 32 in about 91%. (3) Hidden information, the player that makes the labels, seed 5027: clean, 0 of 2,628 different, both planted faults caught.
- **Look-ahead training: audited (START WITH CHANGES) and approved by Tim.** `docs/copy-lookahead-plan.md`, its AUDIT block rules. Starts by itself when look-ahead gains against both GS and v4.2, v5.1 is on main and the
  mix keeps 18.4 points or more (calculated: 20.1). One of them missing = stop and report. Code for labels, training, exam and games is in place (`copy.yml`, branches `copy-run/**`).
- In the queue: `copy-run/step0` (old GS choices of run 52716285262 checked and kept 90 more days; a trial of the labels, boards from 29,000,000, never used for training; hidden-information check of the player
  that makes the labels, seed 5027) and `deep-run/vhard` (look-ahead vs 3 Hard, 2,000 games, plain on the same boards, seed 5085).
- Gates of v5.1 running: `v51-hard` 52834533462, `v50-hard` 52840260500, `v51-3p` 52842630903, `v51-spammer` 52844914314; `v51-hater`, `v51-hoarder` queued. Bars: `docs/late-offers.md` on branch `late-offers`.
- Seeds for the copied nets: 5060 (A, A-half, B against 3 v5.1, the same seed for all), 5061 and up for later.

- 12-30: plan written.
- 12-30: code built (`js/own/own-deep.js`, `tools/own/leak.js`, `deep-part.js`, `native/`, workflow `deep.yml` on branches `deep-run/**`). `tests/own-deep.test.js` 5 of 5 on the laptop, and each of the six planted faults (`FAULT=peek|touch|leak|whole|worse|report`) fails a test.
- 12-30: `deep-run/smoke1` = run 52741161000, everything worked. C++ within 0.00005 of JS on 2,000 positions, planted fault 7.5 off. A question: C++ 0.27 ms (EPYC 9V45) and 0.75 ms (Xeon 8370C), but 9.3 ms on an EPYC 7763 against 2.6 ms in JS: no 512-bit registers there. Changed to two halves of 8 for such machines (checked in the setup job of every run from now on). Leak finder about 1,000 games played on a minute a job (Xeon); 400 plain games took 0.3 min on the fast machine. Its win numbers are far too few to mean anything (12 self-play games).
- 12-30: `o3` (3 offers a turn) played exactly the same 400 games in effect (25.00 on every board). Not a bug: after two offers the network nearly always wants to repeat an offer of this turn, which the repeat rule stops. 1 new third offer in 10 boards of self-play (laptop, scratch script). So this limit hardly costs anything; `n10` does change games.
- 12-30: `deep-run/practice1` = run 52766734044 (seed 5023). Setup job: both C++ versions build and agree (0.00003; 0.29 ms with, 0.35 ms without 512-bit registers, JS 1.6), planted fault caught, 11 tests pass. Speed part: `t16` won **26 of 48 (54%, 40 to 67)**: practice only, not the test, and surprisingly much; 89,000 questions and 76 processor seconds a game, about 45 looks of 950-2,200 questions, so 2,000 games = about 11 job-hours. Settings part still running.
- 12-30, CAVEAT for the test, written before it: the three opponents are the very network that the look-ahead plays them with, so it foresees their answers exactly. Against anyone else (Good Settler, v4.2, people) the gain may be smaller; the test as fixed can't tell. Needs its own check against other opponents before anything ships. Checked by reading: the view holds no seed of the real dice or deck, made-up tables get their own.
- 12-30: **`deep-run/offers1` = run 52766807625: one that may offer when someone has 8 points against three that may not: 26.55% (26.11 to 26.98), 40,000 games, seed 5001.** Above 25%, so once more on a new seed as planned: `deep-run/offers2`, seed 5054, the same 40,000. Only measured against copies of itself.
- 12-30: **`deep-run/offers2` = run 52775599702: 26.45% (26.02 to 26.89), 40,000 games, seed 5054: confirmed.** Follow-ups of 3b in the queue: `offers3` (vs v4.2, seed 5055), `leader1` (seed 5025, 600 games or 90 minutes), `offers4` (vs Good Settler, seed 5056); together about 17 job-hours.
- 12-30: **plan for the next step written: `docs/copy-lookahead-plan.md` (nothing built, nothing queued).** Waits for vs GS / vs v4.2, the auditor and the coordinator.
- 12-30: **`leader1` + `leader2` (run 52817363972) together: 6,000 games, 0.66 late offers a game, 2,330 late trades, against three v5.0.** With someone other than a seat at 8+ (1,929): my win chance
  +3.7 points (3.2 to 4.2), the leader's -3.8 (-4.3 to -3.4). **With the seat at 8+ itself (401, 1 game in 15): mine +2.7 (1.5 to 3.8), the leader's -0.2 (-1.4 to +0.9): on average it doesn't help the leader.**
  In 42% of those the leader's gain came out above mine, and in 25% it came out 5 points up or more; both are upper guesses, since one trade is only known to about +-7. Against people not measured.
- 12-30: **LEAK MAP read: `leak1a` (run 52773404450) + `leak1b` (52773439149): 938 games, 9,389 decisions, 3.0 million games played on.** Win points
  lost a seat and game (main number): offer cards 5.0 (3.2 to 6.8), build 5.0 (3.8 to 6.4), first town 3.3 (2.6 to 4.1), bank 2.2 (1.1 to 3.5), second town
  2.1 (1.8 to 2.5), offer 2.0 (0.8 to 3.4), end 1.6 (0.7 to 2.4), tile 1.2, dev 1.2, first road 1.1, second road 0.8, victim 0.7 (0.2 to 1.3), before roll 0.5 (0.0 to 1.2),
  free road 0.4. Not shown to leak: answer, discard. The four opening questions together: 7.4. Biggest single mistakes: which town (first 6.4 points
  each time, second 4.9), a road where a town was better (4.8). **The win output is right about the size of differences between moves** (slope of real
  wins on it at my 2nd turn: 1.01 over all kinds; first town 1.34, so there the real differences are even bigger). Half the build interval came out at 1.3, not
  under 0.5: enough to say that it leaks, not how much exactly.
- 12-30: **T for the soft targets, by the rule written before (commit 5856315): 0.01, with 32 worlds.** Points a seat and game, biggest share played: T 0.01 20.1
  (17.4 to 23.5), 0.02 16.9, 0.04 13.4. 16 worlds at 0.01: 19.0, difference -1.0 (-2.3 to +0.2), just outside the rule's 2 points, so 32 stays. 0.01 is the lowest
  value tried. A sum over kinds is not a win rate. Repeat: `node tools/own/soft.js DIR DIR`.
- 12-30: **look limit (commit 8bf7c48): setting `looks: 12` = at most 12 looks a move, none after an offer it dropped; off by default.** The test failed on the old
  code first (60 looks in one move). Opening moves are the same with and without it. **So `open1` and `open2` play code version 8bf7c48; the test,
  vs GS and vs v4.2 play the version without the limit** (`v42b` pinned to 806c085, same player as the other parts).
- 12-30: in the queue, between ck-run/ep-gate-3 and ck-run/ep-g2: `ui-run/late-offers1` (page check of branch `late-offers`), `open1` (test 1, seed 5070), `open2`
  (test 2, seed 5072), `limit1` (hidden-information check with the limit, seed 5026, and 240 practice games, seed 5030). Running: `v42a` = 52828267345, `v42b` = 52831155769.
- 12-30: **`offers3` = run 52782626296, vs 3 v4.2, seed 5055, 8,000 games each: with late offers 37.48%, without 36.90%, difference +0.57 (0.14 to 1.01).** With
  `offers4` (+1.34, 0.87 to 1.80) that is above 0 against both: **late offers pass their bar.** 8.3 job-hours.
- 12-30: **before v5.1 ships, v5.0's own gates again** (coordinator; bars and results in `docs/late-offers.md` on branch `late-offers`, commit 7ad250c): `arena-run/v51-hard` + `v50-hard`
  (seed 5080), `v51-3p` (5081), at the top of the queue; then `v51-spammer`, `v51-hater` (`target` 1), `v51-hoarder` (5082-5084, 4,000 games, 1 job each), not more than 6 jobs at once.
  Player code on `late-offers` must not change until all have started. All pass = merge --no-ff to main, live check, then steps 2-4 there, and tell the coordinator the merge commit.
- 12-30: late offers on the site: branch `late-offers` (ef196c9, from main), `docs/late-offers.md` there. Not merged. Whole test suite 437 of 437 (run 52832064182; its browser
  part failed only because the runner was Ubuntu 26, which has no WebKit). Page check in WebKit, phone and laptop, on ubuntu-24.04 = run 52833143586: all pass, screenshots looked at.
- 12-30: started: `offers3` = run 52782626296, `offers4` = run 52782681986. **`leader1` = run 52782654680, 600 games: 0.71 late offers a game, 249 late trades (0.42 a game).** 212 with someone other than the seat at 8+: my win chance +3.2 points (2.0 to 4.4), the leader's -4.0 (-5.3 to -2.7). 37 with the seat at 8+: mine +2.5 (0.0 to 4.9), the leader's -1.3 (-4.4 to +1.8): too few to say. Single trades are noisy (100 games each, about +-7 points), so "leader up by 5 or more" (22% and 6%) is an upper guess. `leader2` (same seed, games 600-5,999) is in the queue for the second group; read together with leader1.
- 12-30: **practice1 complete (186 self-play games, 2,460 decisions). Chosen by the fixed rule: `t32p`** (4 moves x 32 worlds, c 0.01, worse half dropped). Win points a seat and game, all kinds added up: t16 18.78 (13.2 to 24.6), t16p 18.64 (13.4 to 24.5), **t32p 20.04 (14.9 to 25.9)**; by real wins 23.2, 20.4, 23.1. The three can't be told apart (t32p minus t16: 1.25, -2.3 to 5.1); the rule decides, not proof. A sum over kinds is not a win rate: gains at one table don't simply add up. Most of it: first town 3.4, build 2.8, offer cards 2.8, discard 2.4, second town 1.6, offer 1.4. t32p changes 8 moves a game (t16: 18), about 121,000 questions a game against 82,000.
- 12-30: in the queue, on top: `peek2` (the hidden-information check again, for `t32p`, seed 5024), then the TEST as `test1a` and `test1b` (seed 5050, games 0-999 and 1000-1999, 3 jobs each). **The test counts only if peek2 is clean, and is read only when all 2,000 games are in** (`deep-part.js --merge` with both runs' parts). Expected 13-20 job-hours.
- 12-30: **`peek2` = run 52798007734: CLEAN for `t32p`**: 988 decisions with a look, asked again 1,976 times, 0 different; both planted faults caught. So the test counts. Before any game of it, the test was cut into four runs of 500 games, 2 jobs each (`test1a` to `test1d`, games 0, 500, 1000, 1500 on), because runs of 3 jobs waited behind single jobs; same seed, same 2,000 games.
- 12-30: **`offers4` = run 52782681986, vs 3 Good Settler, seed 5056, 8,000 games each: with late offers 26.67%, without 25.34%, difference +1.34 (0.87 to 1.80).** Lower bound above 0: first of the two needed. (Plain vs Good Settler: 24.4 to 26.3 here, 26.25% before.)
- 12-30: test runs: `test1a` = 52803846429 and `test1b` = 52803883114 done, `test1c` = 52808605473 and `test1d` = 52808638926 running. Only their times were read, no score: 1.9 and 3.5 job-hours for 500 games (about 120,000 questions a game), so about 11 for the test and 35 for all three parts, inside the 48. Part 1c vs Good Settler queued: `vgs1a` (games 0-999, and plain 0-1999) and `vgs1b` (games 1000-1999), seed 5053.
- 12-30: **THE TEST: PASS. One with look-ahead (`t32p`) against three without: 39.05% (36.93 to 41.21; by board 36.95 to 41.15), 781 of 2,000, seed 5050**, read once, all four runs together. By seat 43.8, 38.0, 39.2, 35.2. Against copies of itself, which it foresees exactly: 1c decides whether the gain is real beyond that.
  - Cost: 12.2 job-hours; 120,838 questions and 87 processor-seconds a game, about 45 looks a game, so 2,700 questions and 1.9 processor-seconds a look on the runner's C++. A phone at 20 ms a question would need about 50 seconds a look: this form doesn't fit a phone.
  - Changed the network's pick, share of looks: first town 48%, first road 28%, tile 26%, before the roll 25%, second town 24%, free road 23%, victim 23%, second road 19%, answer 19%, bank 18%, build 18%, offer 16%, dev 14%, offer cards 13%, discard 10%, end 8%.
  - Most in one move: 979,136 questions. By reading the code, not measured: an offer may be built and cancelled up to 50 card steps, with a look at each step. Costs time only; a player that ships needs a cap on it.
- 12-30: vs Good Settler running (`vgs1a` = 52823512239, `vgs1b` = 52826169436); vs v4.2 in the queue: `v42a` (games 0-999, and plain 0-1999), `v42b` (games 1000-1999), seed 5052.
- 12-30, coordinator: at most 14 unfinished jobs until noon, then 18; everything through the queue; the look-ahead test goes on top, in runs of 2 to 3 jobs.
- 12-30: `deep-run/peek1` (seed 5024, `t16`) started: the hidden-information check. On the laptop with a tiny setting: clean on 17 decisions, both planted faults caught. The arena's search numbers against its boards' numbers, 1,000 boards x 4 seats of seeds 5050-5051: 3 of 4,000 lie within a million numbers, closest 347,899 (chance).
- 12-30: **hidden-information check CLEAN** (run 52775477025, `t16`, 24 games): 1,130 decisions with a look, asked again 2,260 times on changed tables, 0 different moves or scores; the made-up tables' dice and next card agree with the real ones no more than chance (z -1.1 and 1.7). Both planted faults caught (153 of 167 and 162 of 166 moves different). If another setting than `t16` is chosen, it is checked again.
- 12-30: order changed by the coordinator: the leak map (`leak1a`, `leak1b`) starts now because computers are free; the look-ahead test goes above it in the queue once the setting is chosen.
- 12-30: commit 8429ddf broke `deep.yml` (line 39, `run:node` without the space: run 52745859431 failed with zero jobs, nothing was lost). Fixed by the coordinator in ea194f1; `offers1` and `leak1` start from `origin/own-deep`, so they get the fix. RULE from now on: read every workflow file with a YAML reader before a push: `python -c "import yaml,sys; yaml.safe_load(open(sys.argv[1],encoding='utf-8'))" .github/workflows/deep.yml`.
- 12-30, sizes changed before any game of these seeds: `offers1` (seed 5001, 3 jobs, 20,000/40,000/40,000 games) and `leak1` (seed 5000, 8 jobs, 170 min, half the worlds, so about twice the decisions) go in the queue. Then practice games (seeds 5023-5049) for the kinds of decision that leak, then the bars (5050-5099).
