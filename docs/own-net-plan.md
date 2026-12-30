# Our own network, taught by Good Settler, then trained past it

Written 2026-12-28, before any run; second version, after `plan-reviewer` ("go with changes", all changes taken). Branch `own-net`.
**Being built: steps F, 0, 1 and 2.** Step 3 waits for the results of F and 2 and an audit.

## Tim's words (12-28)
Asked whether Good Settler (GS) should become the Expert on the site: "I want to make an AI even better than that Ai that we
can change and run our own experiments on. Can we analyze it and use it to train our own model?"

So GS does **not** go on the site. It is the teacher and the opponent. What ships is ours: our design, weights and training code.
Standing goal: "nearly impossible to have a winning record against in the long run, no matter the human."

## What we know (measured 12-28; `outside-match-plan.md`, `gs-web-plan.md`)
- 1 GS vs 3 v4.2: 39.0% on its harbours, about 36% on ours. 1 v4.2 vs 3 GS: 10.6% and 15.0%. Even = 25%.
- The gap: building, buying, bank and cards 8-9 points; player trades 3-4; opening about 3; robber none.
- GS isn't better at 8 points, stalls at 13, can't play 5-6.
- 405 questions a game (run 52304642822), about 74% with a real choice. Its win estimate is overconfident and hardly separates moves.
- GS with its memory wiped still picks the same move 90.7% of the time, so agreement says little about strength.
- Apache-2.0 code and weights; no limit on training from its play found. Credit in NOTICE.

## Computing power (calculated by the reviewer, may be off by 2x; step 1 measures it)
| | 0.5M weights | 1.5M weights |
|---|---|---|
| Training decisions/s, one 4-core job | 550-1,400 | 185-470 |
| 30M decisions x 2 passes | 12-30 h | 35-90 h |

Teacher data is cheap: about 1.1M useful decisions a job-hour. Step 3 is the hard part: a 12 x 5 h pilot learns from 40-70M decisions if
every job learns, 5-13M if only one does. Published Catan work used hundreds of millions. **Whether we pass GS is a guess.**

## The network
- Corners, tiles and seats described by what they are, never by a fixed place number; board size read from the data.
  Players and points to win are inputs, but only 4 players at 10 points is trained in this plan.
- **Answers the same small questions as GS:** one card at a time for offers and discards, tile then victim. Labels: GS's
  scores over the moves its online rules allow. The trade partner is chosen by rule, as in `js/gs`.
- **Sized by cost:** S = width 64, 3 layers, about 12M multiplications. M = width 96, 3 layers, about 27M. (GS about 150M.)
- Win output trained on real results, not on GS's estimate.
- No carried memory at first; what was seen goes in as numbers. Seat-fair, checked by swapping hidden cards.
- Plays in JS, learns in PyTorch in the same job. **Check: both agree within 0.0001 on 5,000 positions, and a planted fault fails.**

## Steps
**F. Does playing-to-learn gain anything here?** Fine-tune GS itself: 12 jobs x 5 h (in batches under the job cap), one pass, our
harbours, one try. 1 tuned vs 3 GS, 8,000 games. Lower bound above 25% = it becomes the teacher. Upper bound under 26% = step 3 is redesigned before
anything is spent on it. In between: keep GS as teacher, audit. It stays on the runners, never on the site. First show that 4 averaged jobs beat 1 at equal time.

**0. What does GS do differently?** (a) GS in the skill chart's setting, 2,000 games vs 3 Hard, next to our levels in every number incl.
card efficiency. (b) GS asked at v4.2's positions: how often they differ by kind of choice, and the share GS gives v4.2's move. No bar.

**1. Teacher games,** made with `js/gs` on our engine.
- First, 20 minutes each: training speed of S and M. Under 1,500/s for both = smaller net or less data, decided then.
- Memory test: GS wiped before each question vs 3 GS, 2,000 games. 23% or more = memory isn't needed. Lower proves little.
- Half on our harbours, half on GS's. One seating per board (equal GS repeat the same game in each). In 15% of moves play a
  sampled GS move, labels stay GS's scores. A part of the tables mixes GS and v4.2.
- Whole seat-games in order, forced questions included. Packed, 300-400 bytes a decision. Chunks of 5M, kept 1-3 days; one test chunk first.
- 5M first, then 30M. Held-out games by board.

**2. Copy the teacher.** Agreement is reported by kind of choice against always picking the commonest move.
- **First check: 1 student vs 3 GS, our harbours, 2,000 games: 18% or more = go on; under 15% = stop and look; between = one retry** (memory or M).
- One correction round: the student plays, GS says what it would have done, train on both.
- **Bar A: 1 student vs 3 v4.2, our harbours, 4,000 games, lower bound above 30%** = may ship after full gates.
- **Bar B: 1 student vs 3 GS, our harbours, 4,000 games, lower bound above 20%.**

**3. Go past it** (only after F, 2 and an audit). Every job plays and learns, weights averaged every 15-20 minutes. Win = 1, else 0. Teacher
guidance fades out. Opponents: itself, older copies, v4.2, the offer miner, GS (at most 20% of decisions). Cap: 600 job-hours to Bar C.
- Pilot bar: new and student, each alone vs 3 GS on the same boards, 8,000 games: paired gain's lower bound above 0. Two misses = stop, audit.
- **Bar C, the goal: 1 ours vs 3 GS, our harbours, 8,000 games, lower bound above 25%, and 1 GS vs 3 ours, upper bound under 25%.** Played once per
  candidate, after a separate 2,000-game screen at 26% or more, on unused seeds.
- Wording: "better than GS" without limits only if it also has a lower bound above 23.5% vs 3 GS on GS's harbours. Otherwise "better on our site's boards".

**Later, own plans:** 3 and 5-6 players, 8 and 13 points, shuffled harbours, search on top, styles, offers tuned to people, "everyone against you", expansions.

## Where it runs
GitHub Actions, $0, at most 16 jobs over all our runs, 6 h each. GS's code and weights stay on the runners, never in the repo. Teacher
data doesn't go in the repo either. Phone limit: p95 under 1 s at 4x slowdown (GS: 120 ms, so not the bottleneck).

## Seeds
Bars use seeds 2100-2199; practice 2000-2099; training from 5,000,000. Each used seed is written here.

## Not planned
GS on the site · paid computers · other people's games · touching Easy, Medium or Hard.

## PROGRESS
- 12-28: reviewed; steps F, 0, 1, 2 given to builders.

### RESULTS 12-30: THE FIRST CHECK PASSED (bar 18%), so `go-on.json` was started as `own-run/full30m`
1 own vs 3 GS, our harbours, 2,000 games each, all four taught by the same first 5M choices (measured on GitHub):
| net | run | seed | wins |
|---|---|---|---|
| S (`first5m`) | 52465675176 | 2001 | **26.1%** (24.2 to 28.1) |
| M (`retry-m`) | 52480335651 | 2002 | 24.9% (23.1 to 26.8) |
| S, other start (`s-seed2`) | 52480360059 | 2004 | 23.9% (22.1 to 25.8) |
| S, slower (`s-slow`) | 52480384458 | 2004 | 26.1% (24.2 to 28.1) |

- So about level with the teacher already; size M is no better. None is shown to be better than GS (all intervals hold 25%).
- **Checked that it isn't GS under our name:** `js/own/` has no GS code; GS against itself would give exactly one win in each board's four games, these vary
  (margin by board 1.79 points, as for unlike players); held-out agreement 85.7% overall (commonest move 33.3%), weakest: robber tile 75%, offers 75%, roads 78%.
- Runs: `full30m` 52701388044, `look` 52701419583, `look-m` 52701434664. Read each as below (the bold lines of job `merge`).
- Started 12-30 to use idle computers: `look` (first5m's net) and `look-m` (retry-m's net) vs 3 v4.2, seed 2003, 2,000 games, and the skill chart's setting.
- `go-on.json` was edited as the Update below says. Teacher games expire 12-31 / 01-01: `again` must have fetched them before that.
- `s-all` (52555582770) and `m-all` (52555685310): all 30M from nothing, still training 12-30 07:00 UTC.

### WHERE THIS STANDS (12-29, before the results above)
**Running on GitHub by itself:** `own-run/first5m`, run **52465675176** (github.com/TimothyHadfield/catan-statistics/actions/runs/52465675176):
5M teacher choices -> `train1`, `train2` -> `first-check-0..3` -> `merge`. Calculated 7-12 h from 12-28 23:36 UTC (laptop clock).

**Update 12-29, 08:20 UTC: spare computers are used ahead of the decision.** The table below still decides; these runs only save waiting:
- `own-run/more25m` (52478940671): 25M more choices, boards from 6,000,000, 9 jobs; its games expire about 01-01. **So `go-on.json` must first get
  `"dataFrom": [52465675176, 52478940671]` and lose its `work` block.**
- `own-run/retry-m` (52480335651, seed 2002), `s-seed2` (52480360059: S, other random start) and `s-slow` (52480384458: S, `--lr 0.001`), both seed 2004:
  all on the first 5M. s-seed2 vs first5m = how much a net varies by luck; two S nets averaged is an idea for later.
- Waiting in `Board and Card Games/keep-busy/queue.json` until more25m is done: `s-all` and `m-all` (S 60M draws, M 45M, from nothing on all 30M, seed 2005).
  They are also the first try of 30M choices on one runner (disk, memory).
- Measured: `first5m`'s last teacher job was slow, so training started 08:10 UTC, not 07:40.

**Read the result**
- **The number:** the bold line "first-check: one own against three gs, ours harbours, seed 2001: X%" in the summary of job `merge`, or
  `gh run view 52465675176 -R TimothyHadfield/catan-statistics --log | Select-String "first-check: one"`. X must rest on 2,000 games. X alone decides; the
  interval is for information. Raw games: artifacts `part-first-check-0..3` (90 days).
- **Did it learn:** summary of `train1` / `train2`, or `net.json` in artifact `net-52465675176-1` / `-2` (90 days; also `net.bin` for JS, `net.pt` to go on):
  "same as Good Settler" next to "commonest allowed move", by kind; `done: true` = all 30M draws made. Loss must fall and not be nan (first use of bf16).
- Free disk of a training job: the `df` line in step "Teacher games and the net so far". The 30M run needs about 17 GB unpacked, plus zips (calculated).
- A job failed for an outside reason: `gh run rerun 52465675176 --failed`; the rest is kept.

**Then, one of three.** The exact file lies ready; count unfinished jobs first (these use at most 10 at once, all our runs together 16). From the worktree:
`Copy-Item tools/own/next/<file> .github/own-run.json`, commit that path, `git push origin own-net`, `git push origin HEAD:refs/heads/own-run/<name>`.

| X | file, name | what it does |
|---|---|---|
| **18% or more** | `go-on.json`, `full30m` | 25M more choices (boards from 6,000,000, 10 jobs, about 5.2 h) + the first 5M -> S goes on from the first net, 60M draws, up to 3 jobs -> correction round: 3M choices with our net playing (from 8,000,000, 10 jobs), then 20M draws on everything -> **bar A** (seed 2100, 5 jobs) and **bar B** (seed 2101, 5 jobs), 4,000 games each. Read "low" in the `merge` summary: A above 30, B above 20 |
| **15% up to 18%** | `retry-m.json`, `retry-m` | the one retry: size M on the same 5M, 30M draws, up to 3 jobs -> 2,000 games vs 3 GS, seed 2002, 4 jobs. 18% or more = `go-on.json` with `--size M` in both places and `netFrom` = the retry's run id; less = stop |
| **under 15%** | `look.json`, `look` | **stop: no more data or training.** Only finds out why: our net vs 3 v4.2 (seed 2003, 3 jobs) and in the skill chart's setting. Look at agreement by kind first, then decide with the manager |

- `dataFrom` / `netFrom` = 52465675176 in all three. **Its teacher games expire 3 days after they were made (about 12-31).** Later: take `dataFrom` out and
  add to `work`, for the retry, `{ "id": "teach", "kind": "data", "from": 5000000, "choices": 5000000, "minutes": 320, "jobs": 10 }` (the same boards); for
  go-on, set `"choices": 30000000`: each job stops at 320 min, so expect about 26M (calculated).

**Not verified**
- Jobs `work2`, `train4`, `train5` and `start`, `dataFrom`, `netFrom` have never run on GitHub (the correction round's data step ran on the laptop with made-up GS weights;
  the three files pass `run-part.js --plan`).
- Learning in bf16: only its speed was measured. Learning itself was seen once, on the laptop without bf16: 14,336 draws gave 53.7% the same as GS, commonest move 34.5%.
- Disk and memory of a runner with 30M choices. Training speed on other runner types (one machine per size measured).
- Speed of the net in JS on a phone; on the laptop 5.6 ms (S) and 8.4 ms (M) a question.
- The whole test suite (391 passed) was not run again after the later changes to `tools/own` and `own.yml`.
- Step 0b: 17,449 v4.2 offers beyond GS's offer limits aren't in the table.

**How it runs.** `js/own/` = the net's inputs, player and JS engine; `tools/own/` = teacher games, training, test games; `.github/workflows/own.yml`:
push `own-net` to a branch `own-run/<name>` with `.github/own-run.json` naming the work, the training jobs and the check games
(format at the top of `tools/own/run-part.js`). Everything in one file chains by itself; `dataFrom` / `netFrom` = ids of earlier runs.
Tests: `node --test tests/own.test.js`; each has been seen failing on a planted fault except "3 and 6 players".

**12-28, net built (measured, laptop).** S = 611,952 weights, M = 1,283,456. PyTorch and JS on 5,000 positions with all 12 kinds of question:
largest difference 0.0000008 (S and M, both JS kernels; bar 0.0001); the planted fault gives 0.32 and fails. Hidden cards swapped: same input.
Whole test suite 391 of 391.

**12-28, run `own-run/try1` (52393469012, measured).**
- Training speed, 4-core job: S 1,652 decisions/s (Intel, bf16; 1,271 without), M 910 (AMD, bf16; 560 without). One machine each,
  machines differ. S is over 1,500, so size S goes on as planned.
- Teacher games: 135 choices/s a job = 0.49M a job-hour (the reviewer guessed 1.1M). So 5M = 10 job-hours, 30M = 62 (calculated).
  391 questions a game, 77% with a choice. Packed 47 bytes a question; raw 382.
- **Memory test: GS wiped vs 3 GS 24.6% (22.8 to 26.5), 2,000 games. Over 23%: memory isn't needed.**
- **Step 0a, one GS vs three Hard, same boards as the skill chart:** wins 64.3% ±2.1, v4.2 65.7% ±2.1, v4.1 71.2%. So against Hard it is no better than ours;
  its lead only shows against strong players. Card efficiency 71.9% (v4.2 76.3%). It offers 4.5 trades a game (v4.2 29.8) but closes nearly
  as many (6.0 against 6.5), and gets 1.03 cards for each it gives (v4.2 1.13). Longest road 41.5% (35.6), largest army 52.4% (62.1), first
  card bought in round 5.5 (3.8), first city in round 7.9 (8.4), 3.96 kinds of resource at the start (4.23), 2.38 towns at the end (2.07).
- **Step 0b, GS asked at v4.2's positions (400 games, 185,301 choices):** it would do something else in 43.2%, and gives v4.2's move a 55.4% share. Differs most:
  offering a trade 97%, tile for the robber 59%, roads 62%, discards 61%, second opening town 66%, first 52%, saying yes to a trade 52%.
  Least: saying no 11%, ending the turn 20%, buying a card 33%, cities 34%. Not counted: 17,449 v4.2 offers beyond GS's own offer limits.
  Differing isn't proof that GS is right; nothing here was played out.

**Seeds used:** 2000 (memory test), 2010 (step 0b), 2001 (first check), 2002 (retry-m), 2004 (s-seed2, s-slow), 2005 (s-all, m-all), 20261227 (skill chart's own), boards 4,900,000-4,915,643 (test chunk, not trained on),
5,000,000-5,200,000 (first 5M).

**12-29, running: `own-run/first5m`:** 5M choices (10 jobs) -> S learns from 30M draws = 6 passes (up to 2 jobs) -> first check, 1 student vs 3 GS, seed 2001.
Next, by the check: 18% or more = 25M more choices and the correction round (`"student": true` on a data part), then bars A and B; 15-18% = one
retry with M (memory is ruled out by the memory test); under 15% = stop and look.
