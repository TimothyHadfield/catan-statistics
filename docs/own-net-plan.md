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

**Seeds used:** 2000 (memory test), 2010 (step 0b), 2001 (first check), 20261227 (skill chart's own), boards 4,900,000-4,915,643 (test chunk, not trained on),
5,000,000-5,200,000 (first 5M).

**12-29, running: `own-run/first5m`:** 5M choices (10 jobs) -> S learns from 30M draws = 6 passes (up to 2 jobs) -> first check, 1 student vs 3 GS, seed 2001.
Next, by the check: 18% or more = 25M more choices and the correction round (`"student": true` on a data part), then bars A and B; 15-18% = one
retry with M (memory is ruled out by the memory test); under 15% = stop and look.
