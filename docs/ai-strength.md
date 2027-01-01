# Catan computers: strength

## 1. What "perfect" means here
Catan is a 3-6 player game with dice, a shuffled card deck, hidden hands and free-form trading between
players. It is not solved and is nowhere near exactly computable: there is no single "correct" move against
several opponents (a multi-player game has no unique equilibrium the way chess or two-player poker does), the
chance tree is huge, and trades depend on how the other people play. So "perfect" can only mean "best
measurable win rate against strong opponents", reached step by step. Even large research programs (MCTS
with many thousands of playouts, deep reinforcement learning) have not reached a known ceiling. In a phone
browser the practical tools are a well-tuned evaluation plus shallow search.

## 2. Method chosen (2026-12-01)
Hard is now a **value-function player** in the style of Catanatron's strongest bots: for each decision in
its turn it lists every legal build (each road, town, city, card buy) together with the bank/harbour trades
it would need, plays each one on a copy of the table, and scores the result with one evaluation from its own
seat: points (dominant weight), production per resource with diminishing returns and harbour bonus, variety,
the best open corners its roads can reach (discounted by distance and by opponents being closer), longest
road length, knights played, dev cards held, and the hand (card value, closeness to a town/city, and the
risk of losing half on a 7). It picks the best, and asks the table for a missing card (1-for-1, then
2-for-1) before paying the bank. A bought card is scored by its average value, never by looking at the deck.
Other parts: first town picked with a look-ahead (others pick greedily until its second town, then its best
partner corner), setup road toward the best open corner away from opponents, robber on the tile that hurts
the leaders most (never its own) and steal from the leader, discards that keep the best hand, trade answers
by the same evaluation (and never to a player near winning or far ahead).

Why: the old Hard was a fixed priority list (town > city > road > card) with simple trades. A position
evaluation plus a one-turn look-ahead is what the strongest open-source bot (Catanatron's AlphaBeta /
ValueFunction players) does, it is fast (a few ms per decision), and it is easy to tune in the arena.
Full MCTS was rejected for now: Szita et al. needed thousands of playouts per move and a perfect-information
simplification, and the DeepCatan paper reports plain MCTS with 10,000 simulations did not play well; that
is beyond a phone's budget per move.

Tuning finding: the points weight was the big lever. With points weighted like ~7 cards the computer
hoarded cards and skipped towns (27% vs 25% fair share); at ~20 it builds every point it can (44%).

## 3. Sources
- Catanatron (B. Collazo), open-source Catan simulator and bots; the README calls AlphaBeta search with a hand-made value function its best bot: https://github.com/bcollazo/catanatron and value function weights: https://github.com/bcollazo/catanatron/blob/master/catanatron/catanatron/players/value.py
- Szita, Chaslot, Spronck, "Monte-Carlo Tree Search in Settlers of Catan", ACG 2009: https://link.springer.com/doi/10.1007/978-3-642-12993-3_3
- Gendre & Kaneko / Cazenave group, "Deep Catan" (MCTS weak at 10k sims; neural approach): https://www.lamsade.dauphine.fr/~cazenave/papers/DeepCatan.pdf
- "Agents of Change: Self-Evolving LLM Agents for Strategic Planning" (2025), uses Catanatron AlphaBeta as the strongest hand-made baseline, best agent ~54% vs it: https://arxiv.org/html/2506.04651v2

## 4. Measured results (2026-12-01/02, laptop, `tests/arena.js`, seeded, every board played with the new computer in every seat)
| Table | Games | New Hard wins | 95% interval | Fair share |
|---|---|---|---|---|
| Old Hard vs 3 old Hard (arena fairness check) | 400 | 25.0% | 21.0-29.5% | 25% |
| New Hard vs 3 old Hard (seed 21) | 1200 | **45.9%** | 43.1-48.7% | 25% |
| New Hard vs 2 old Hard, 3 players (seed 21) | 900 | **52.2%** | 49.0-55.5% | 33% |

Average points at the end (4p): new 8.48, old seats 6.89. Settings table (`tools/measure.js 300`, vs Medium):
3p Hard/Medium/Easy 67/32/1 -> 80/19/1; Hard vs 2 Medium 45 -> 71%; Hard vs 3 Medium 41 -> 60%;
5p Hard vs 4 Medium 30 -> 56%; 6p Hard vs 5 Medium 23 -> 50%.

Tuning log (4p, 400-800 games each, vs 3 old Hard): first version 27%; points weight 7 -> 10/13/22/32/50 gave
37/41/44/39/40% (kept 20); new setup look-ahead vs old setup: no clear difference (kept new); leader robber:
no clear difference (kept); eager knights before the roll: +0-1 (kept); one-for-one "improve my hand"
offers when nothing else to do: +3-4 points (kept); a third offer per turn: +1.7 (not kept: the old Hard
made at most 2 offers a turn and more offers would mean more prompts for the person playing).

Speed (`node tests/ai-speed.js`, fastest of 3 runs per decision, busy laptop): 4 players avg 1.5 ms,
99% under 8.6 ms, slowest 34 ms; 6 players avg 2.9 ms, slowest 223 ms (first town look-ahead; candidates
halved for 5-6 players afterwards). Phone (~3x slower) stays well under 1 s.

Fair play: `tests/ai-fair.test.js` replays Hard decisions with other players' card kinds, dev cards, point
cards, the deck order and the seed scrambled: no decision changed (and a deliberately peeking computer is caught).

Arena tools: `node tests/arena.js <games> <players> [--cand f:lvl] [--base f:lvl] [--seed n]`,
`node tests/arena-stats.js` (what each computer does per game), `node tests/ai-speed.js`. Since 2026-12-15 also
`--table "f:lvl,f:lvl*3"` (mixed seats), `--target k`, `--procs` up to 32, `--range a b --json out.json` (one slice,
raw sums), `node tests/arena-merge.js <files or folder> [--out f] [--md f]`, and the Actions workflow
`arena.yml` (Run workflow, or push a branch `arena-run/<name>` holding `.github/arena-run.json`). Tuning knobs can be
overridden in Node only with env `CATAN_X='{"X":{...},"S":{...}}'`.

## 4b. Expert bench, phase 0 (2026-12-15, GitHub Actions, `.github/workflows/arena.yml`, seed 1)
Yardstick: **frozen Hard** `tests/hard-2026-12.js` (= js/ai.js Hard at 2f02772; `tests/hard-frozen.test.js`
checks move-for-move equality). Exploiter bots in `tests/bots/` = frozen Hard + one habit. Every row: 4 players,
same 500 boards x 4 rotations (games 0..1999 of seed 1 are the same boards in every row). Full JSON (commit,
seeds, wins per entry and per seat, intervals, speed): `docs/strength/2026-12-15-*.json`.

| Table (entry 0 vs 3 frozen Hard) | Games | Entry 0 wins | 95% interval | Notes |
|---|---|---|---|---|
| Frozen Hard x 4 (arena check) | 4,000 | 25.0% | 23.7-26.4% | every entry exactly 25.0% (see below) |
| Trade spammer (3 offers a turn) | 2,000 | 23.2% | 21.4-25.0% | Hard accepts few of its offers |
| Robber-hater (always robs entry 1) | 2,000 | 23.4% | 21.5-25.3% | its target falls to **15.1%** (13.6-16.7%); the two others rise to 31.4% / 30.2% |
| 7-hoarder (never builds below 8 cards) | 2,000 | 6.3% | 5.3-7.5% | the others 32.1 / 31.3 / 30.3% |

- **Why exactly 25.0%:** Hard is deterministic and each board is played once per rotation, so four identical
  computers play the same game four times and each entry wins exactly one of the four. It proves the rotation and
  the bookkeeping, nothing more. The real seat check is by **seat position** (seat 0 places first):
  28.3% (26.9-29.7%), 23.3% (22.0-24.6%), 24.9% (23.6-26.3%), 23.5% (22.2-24.8%): a first-seat edge of ~3 points,
  which the rotation cancels for every computer.
- **What a robber-hater does to its target** is the number the Expert must survive in phase 1 (target at 15.1%
  is 10 points under fair share with 3 frozen Hard around it).
- **Speed:** Actions runner (4 cores, mixed AMD EPYC / Intel Xeon) **3.4-4.4 games/s per process** (frozen Hard,
  4p; 4,000 games = 10 jobs x 4 processes, slowest job 37 s, 1,190 CPU-s in all). Same 400 games (0..399) on the laptop
  (Ryzen 5 PRO 5675U, 2 processes, another builder's job also running): 2.57 games/s per process vs 3.96 on that
  runner job, identical results: **a runner process is ~1.5x a laptop process** (the plan had assumed ~1x).
- **Expert cost probe** (`node tests/expert-cost-probe.js`, ROUGH PROTOTYPE, laptop, 6 games, 973 mid-game
  decisions): 4 sampled worlds x top 4 Hard moves, expected dice, opponents "build what you can afford", score =
  my evalX minus the best opponent's: **3.6 ms a decision on average** (median 2.5, 95th pct 8.2, max 15);
  9.2 lines a decision (many turns have fewer than 4 options). Hard self-play: 68 main-phase decisions per seat
  per game (142 of all kinds). The plan's 150 ms assumption is ~40x too high for this shape.

## 4c. Expert v1, phase 1 (2026-12-15, GitHub Actions, seed 1)
`js/expert.js` (plan option B): seat view only (`CatanGame.seatView`: public table + own hand + the card of every
steal it was in), card counting (tracker in the caller's Map, exact totals from the bank), a fixed budget of lines a
decision (Hard's top 5 turn plans incl. ending x sampled worlds; others take one cheap turn; score = my evalX minus
the best opponent's), robber by the same search + Hard's steal value, Monopoly / Year of Plenty by exact counts, trade
answers = Hard's + "partner gains less than me". **Shipped: `expert@v1.1/b16/s0/neutral`** (16 lines = 2-3 worlds x
up to 6 plans). Frozen milestone: `tests/expert-v1.js` (v1.1 b16 on frozen Hard). JSON: `docs/strength/2026-12-15-*expert*`.

**Gates** (entry 0 vs the rest; exploiter rows: exploiter vs 3 Expert). Shipped b16, and b48 run first:
| Table | Games | v1.1 b16 (shipped) | v1.1 b48 | Gate |
|---|---|---|---|---|
| Expert vs 3 frozen Hard (4p) | 4,000 | **28.0%** (26.6-29.4) | 27.8% (26.4-29.2) | lower > 25%: pass |
| Expert vs 2 frozen Hard (3p) | 3,000 | **35.9%** (34.2-37.7) | 35.7% (34.0-37.5) | lower > 33.3%: pass |
| Frozen Hard vs 3 Expert (real table) | 2,000 | **21.6%** (19.8-23.4) | 21.3% (19.6-23.1) | upper < 25%: pass |
| Trade spammer vs 3 Expert | 2,000 | 20.9% (19.2-22.8) | 20.9% (19.2-22.7) | baseline 23.2%: pass |
| Robber-hater vs 3 Expert | 2,000 | 19.6% (17.9-21.4); target 16.9% | 19.6%; target 17.0% | baseline 23.4%: pass (vs Hard its target fell to 15.1%) |
| 7-hoarder vs 3 Expert | 2,000 | 5.6% (4.7-6.7) | 6.2% (5.2-7.3) | baseline 6.3%: pass |
| Expert vs 5 Hard (6p) | 600 | 19.5% (16.5-22.9) | 19.2% (16.2-22.5) | fair 16.7%: not worse |
| Friendly robber (4p) | 800 | 27.9% (24.9-31.1) | 27.9% | not worse than 25% |
| 8 points (4p) | 800 | 25.9% (23.0-29.0) | 26.8% | not worse than 25% |
| 13 points (4p) | 800 | 30.8% (27.7-34.0) | 29.8% | not worse than 25% |

- **Budget:** b8 also passed 4p 27.8% (26.4-29.2) and 3p 35.3% (33.6-37.1); strength is flat from 8 to 48 lines,
  so the world count is not what makes Expert stronger (the opponent-aware score, counting and robber are).
  b16 is the smallest budget run through every gate; below ~6 lines it is one world a decision.
- **Styles** (b48, 4p vs 3 Hard, 2,000 each, not on the menu): aggressive 27.5% (25.5-29.4), builder 26.8%
  (24.9-28.8), trader 28.6% (26.7-30.6), cautious 26.7% (24.8-28.7), grudge 28.1% (26.2-30.2): all above fair share;
  builder and cautious not clear of it at 2,000 games. Styles are small nudges (aggressive changed 0 of ~200 sampled
  decisions in a test; trader 9, cautious 4).

**v1.0 and the 7-hoarder fix.** v1.0 (robber purely by the search) passed every gate (4p 28.8% 27.4-30.2, 3p 35.2%
33.5-36.9, real table Hard 21.7%, spammer 20.6%, hater 20.5%, 6p 17.3%, friendly 27.6, 8 pts 28.2, 13 pts 30.0) except
the 7-hoarder: **9.3% (8.1-10.6) vs its 6.3% baseline**. Measured cause (200 local games each): Experts made the
hoarder their steal victim in 23% of robber moves (Hard: 35%) and robbed it 4.0 times a game (Hard 5.4); a one-turn
look values a card from a big hand at almost nothing (Hard's evaluation already charges a big hand for the 7-risk,
so one card less barely lowers it) and only the leader's loss counts. Tried (4p 4,000 + hoarder 2,000 each):
Hard's whole robber 27.0% / hoarder 5.9%; + average-opponent term 26.9% / 5.9%; steal victim by Hard's rule 28.8% /
7.4% (6.4-8.7, a hair over baseline); **search + Hard's steal value added to each line (v1.1) 27.8% / 6.2%**: kept.
v1.0 stays reachable as the arena switch `stealw0`.

**Speed** (one fixed budget for tests, Actions and the page; the page's 2.5 s cap is only a safety net):
b16 on an Actions runner 1.5 ms a decision on average (slowest 78 ms); b48 2.4 ms (slowest 261 ms); b48 laptop Node
6.4 ms in the main phase (p95 16 ms). **WebKit at 393 px in the Worker** (`tests/ui.expert.mjs`, laptop CPU, full game
vs 3 Experts): b16 (shipped) phone round trip p50 11 ms, p95 16 ms, max 64 ms (346 moves), laptop width p95 20 ms (548 moves), speed page p95 17 ms (226 moves), measured 2026-12-15 with tests/ui.expert.mjs; b48 gave round trip p50 13 ms, p95 28 ms, max 113 ms. Real
iPhone: NOT measured yet (Tim opens `speed.html`).

**Card counting** (Node, Expert vs 3 Hard, 4 games): 92% of opponents' cards known exactly, 2.5% of "known" cards
wrong (after unseen discards/steals), 0 log gaps (also 0 without per-move observe calls).

## 4d. Expert v2, phase 2: value net (2026-12-15, GitHub Actions, seed 1)
`js/expert-net.js` + weights `js/expert-net-w.js` (163k weights, float16, 436 KB): from ONE seat's view (seat view +
its card counting) it gives every player's chance to win. Inputs: tiles, numbers, robber, harbours, who owns each corner
and edge (from each player's side), per-player raw numbers (points, hand and dev-card counts, knights, road, titles,
pieces left, own hand) and the site's derived numbers (AI.prodOf odds, TrackerWeights weighted odds, "Mine" odds
(W.personal + W.openDots), harbour rates, road reach to open corners, title gaps, Hard's evalX and its parts, card-counted
hands). Same small MLP per player, each player's score from [its own summary, mean of the others'], softmax.
Data: `tools/net-data.js` on Actions (`.github/workflows/net.yml`), 600k games (90% Hard only, 10% one Expert v1 seat;
70% 4p, 30% 3p; ~10% house-rule boards), a few turn-start positions per game from a random seat, label = winner only:
2,521,988 positions (two runs: 16 jobs x ~10 min + 20 jobs x ~16 min, 4 processes each). Training `tools/net-train.py` (PyTorch CPU, 4-core runner, 10 epochs,
451 s), every position turned/mirrored by a random one of the board's 12 symmetries (the first run without it
memorised boards: validation loss rose after epoch 1). Held out: every game with id % 10 = 0 (251,897 positions).
`tests/expert-net.test.js`: JS forward = PyTorch on 20 held-out records (largest difference 2.5e-7).

**Held-out log-loss (lower is better):**
| Positions | Net (with derived inputs) | Net without derived | js/winodds.js | Hard's evalX, softmax | Even guess |
|---|---|---|---|---|---|
| All (251,897) | **1.040** | 1.068 | 1.280 | 1.189 | 1.304 |
| After setup (60,000) | **1.221** | 1.258 | 1.272 | 1.283 | 1.300 |
| Mid-game (191,897) | **0.983** | 1.009 | 1.283 | 1.160 | 1.305 |
| 3 players / 4 players | **0.884** / **1.103** | 0.909 / 1.133 | 1.090 / 1.357 | 1.000 / 1.266 | 1.099 / 1.386 |

**How Expert uses it (v2.0):** v1.1's search unchanged, but each turn line's score = 0.5 x v1's score (my evalX minus the
best opponent's) + 0.5 x 40 x log(my win chance from the net) (40 = the evalX scale that best fits who wins). Only on
3-4 player base-board 10-point tables; 5-6 players, 8/13 points and the robber keep v1's score. Budget 8 lines.

**Screens** (4p vs 3 frozen Hard, 4,000 games unless noted; first net = run 1, 200k games, no symmetry; second = shipped):
| Variant | Win rate (95%) |
|---|---|
| v1.1 b16 (phase 1) | 28.0% (26.6-29.4) |
| First net, net only, b16 (2,000) | 26.8% (24.9-28.7); vs 3 v1: 25.3% (2,000) |
| First net without derived inputs, net only (2,000) | 19.9% (18.2-21.7) |
| First net, net only, judged at end of my turn | 28.6% (27.3-30.1) |
| First net, blend 50% / 75% / 50% + robber | 30.8% / 30.2% / 31.3%; blend 50% b8 30.9%; blend 50% vs 3 v1: 27.5% (26.2-28.9) |
| **Second net, blend 50%, b16 / b8 / b4** | **33.1% (31.6-34.5) / 32.4% (31.0-33.9)** / 31.3% (29.9-32.8); blend 75% b8 32.7% |
| Second net WITHOUT derived inputs, blend 50%, b16 (ablation) | 29.6% (28.2-31.0) |

Derived inputs: better log-loss (1.040 vs 1.068) and **+3.5 points in play** (33.1% vs 29.6%, intervals apart): kept.

**Gates, shipped `expert@v2.0/b8/s0/neutral`** (JSON `docs/strength/2026-12-15-*v2.0*`):
| Table | Games | v2.0 b8 | v1.1 b16 | Gate |
|---|---|---|---|---|
| Expert vs 3 frozen Hard (4p) | 4,000 | **32.4%** (31.0-33.9) | 28.0% | lower > 25%: pass |
| **Expert v2 vs 3 Expert v1.1 (head-to-head)** | 4,000 | **28.7%** (27.4-30.2) | — | lower > 25%: pass |
| Expert vs 2 frozen Hard (3p) | 3,000 | **41.0%** (39.3-42.8) | 35.9% | lower > 33.3%: pass |
| Frozen Hard vs 3 Expert (real table) | 2,000 | **19.6%** (17.9-21.3) | 21.6% | upper < 25%: pass |
| Trade spammer vs 3 Expert | 2,000 | 17.7% (16.1-19.4) | 20.9% | baseline 23.2%: pass |
| Robber-hater vs 3 Expert | 2,000 | 19.3% (17.6-21.0); target 17.9% | 19.6%; target 16.9% | baseline 23.4%: pass |
| 7-hoarder vs 3 Expert | 2,000 | 5.4% (4.5-6.5) | 5.6% | baseline 6.3%: pass |
| Expert vs 5 Hard (6p, no net) | 600 | 18.0% (15.1-21.3) | 19.5% | fair 16.7%: not worse |
| Friendly robber (4p, net on) | 800 | 30.6% (27.5-33.9) | 27.9% | not worse than 25% |
| 8 points / 13 points (4p, no net) | 800 each | 25.9% (23.0-29.0) / 31.0% (27.9-34.3) | 25.9% / 30.8% | not worse than 25% |

**Speed:** Actions runner 2.0 ms a decision on average (slowest 139 ms). WebKit 393 px in the Worker (`tests/ui.expert.mjs`,
laptop CPU, game vs 3 Experts, 2026-12-15): round trip p50 14 ms, **p95 31 ms**, max 396 ms (the first move loads the
weights); laptop width p95 28 ms; speed page p95 31 ms. Real iPhone: NOT measured (Tim opens `speed.html`).
Frozen milestone: `tests/expert-v2.js` (+ `expert-v2-net.js`, `expert-v2-w.js`), checked move for move by
`tests/expert-frozen.test.js`; v1.1 stays reachable as switch `nonet` with b16.

## 4e. Expert v3, phase 3: self-play league (2026-12-15, GitHub Actions + laptop, seed 1 unless noted)
**What changed (v3.0):** (1) the net retrained on self-play **league** games (Expert Iteration): `tools/net-data.js --league`
draws every seat from Expert v2 50%, v1 20%, frozen Hard 15%, the 5 styles 10%, the 3 exploiters 5%; positions at turn
starts, half seen by the seat about to roll (as the search uses the net); target = 0.7 x the winner + 0.3 x the search's
own value (the net's chances at the end of the line the search chose, mean over worlds; "q"). Trained on the phase-2 data
+ 80k league games (league records twice an epoch), 10 epochs, symmetry augmentation kept (net run i1, variant q3).
(2) **Setup judged by the net:** each candidate town (Hard's pick + the 6 best by Hard's spot value) and each setup road
is placed, Hard's setup rule plays the rest of the setup for every seat, and the net's chance at the first roll picks
(3-4 players, base board, 10 points). The search, budget (b8) and the 50/50 blend are v2's.

**Screens** (4p, laptop unless noted; JSON `docs/strength/2026-12-15-screen-*`):
| Variant | vs 3 Expert v2.0 | vs 3 frozen Hard |
|---|---|---|
| v2 net + net setup towns (6 candidates) | 31.6% (28.5-34.9, 800) and 32.5% (29.3-35.8, 800, seed 6) | 41.1% (37.8-44.6, 800) |
| v2 net + net setup towns (10 candidates) | 33.0% (29.8-36.3, 800) | |
| v2 net + net setup towns + roads | 34.3% (31.0-37.6) and 33.5% (30.3-36.8) (1,600 in all: 33.9%) | 39.6% (36.3-43.1, 800) |
| Retrained net (q3) + setup vs v2 net + setup (Actions) | 26.5% (25.1-27.8, 4,000) | |
| Retrained net (winner only, z) + setup vs v2 net + setup (Actions) | 26.0% (24.7-27.4, 4,000) | |

Held-out log-loss (i1, 10% of games held out): q3 1.0377, z 1.0385, league-only-ish (old data cut to 1M) 1.0413; on league
positions 1.036 / 1.036 / 1.040; the search value q alone predicts the winner at 1.011 vs the net's 1.007 on the same positions.

**Gates, `expert@v3.0/b8/s0/neutral`** (Actions unless noted; JSON `docs/strength/2026-12-15-*v3.0*`):
| Table | Games | v3.0 b8 | v2.0 b8 | Gate |
|---|---|---|---|---|
| **Expert v3 vs 3 Expert v2.0 (head-to-head)** | 4,000 | **36.4%** (34.9-37.9) | — | lower > 25%: pass |
| Expert vs 3 frozen Hard (4p) | 4,000 | **43.6%** (42.1-45.2) | 32.4% | lower > 25%: pass |
| Expert vs 2 frozen Hard (3p) | 3,000 | **52.0%** (50.2-53.8) | 41.0% | lower > 33.3%: pass |
| Frozen Hard vs 3 Expert (real table) | 2,000 | **14.4%** (12.9-16.0) | 19.6% | upper < 25%: pass |
| Trade spammer vs 3 Expert | 2,000 | 13.6% (12.2-15.2) | 17.7% | baseline 23.2%: pass |
| Robber-hater vs 3 Expert | 2,000 | 13.0% (11.6-14.5); target 18.6% | 19.3%; target 17.9% | baseline 23.4%: pass |
| 7-hoarder vs 3 Expert | 2,000 | 3.6% (2.9-4.5) | 5.4% | baseline 6.3%: pass |
| Expert vs 5 Hard (6p, no net; laptop) | 600 | 18.0% (15.1-21.3) | 18.0% | fair 16.7%: not worse |
| Friendly robber (4p, net on) | 800 | 42.4% (39.0-45.8) | 30.6% | not worse than 25% |
| 8 points / 13 points (4p, no net) | 800 each | 25.9% / 31.0% | 25.9% / 31.0% | not worse than 25% |

**Speed:** Actions runner 2.0-2.3 ms a decision on average (slowest 280 ms, a setup move). WebKit 393 px in the Worker
(`tests/ui.expert.mjs`, laptop CPU, game vs 3 Experts, 2026-12-15): round trip p50 16 ms, **p95 39 ms**, max 1,148 ms (the
first setup move, which also loads the weights); laptop width p95 31 ms, max 450 ms; speed page p95 46 ms. Setup moves cost
~100-500 ms on the laptop (Node); a real iPhone (~3x) may take ~1-3 s on the first setup move. NOT measured on a real iPhone.
Frozen milestone: `tests/expert-v3.js` (+ `expert-v3-w.js`, net code `expert-v2-net.js` unchanged), checked move for move by
`tests/expert-frozen.test.js`; v2.0 stays reachable as switch `hardsetup` with v2's weights.

### v3.1 (2026-12-16): second league round (net run i2)
League data 50k games with v3.0 as "latest" (v2 10%, v1 10%, Hard 15%, styles 10%, exploiters 5%), trained on all data
so far (phase-2 + i1 + i2; league records twice an epoch; target 0.7 winner + 0.3 search value). Code unchanged; only the
weights. Held-out log-loss 1.033 (league positions 1.023). JSON `docs/strength/2026-12-16-*`.
| Table | Games | v3.1 b8 | v3.0 b8 |
|---|---|---|---|
| **v3.1 vs 3 v3.0 (head-to-head)** | 4,000 + 4,000 (seeds 1, 2) | **26.4% (25.0-27.7) and 27.0% (25.6-28.4); 26.7% over 8,000** | — |
| vs 3 frozen Hard (4p) | 4,000 | **45.1%** (43.5-46.6) | 43.6% |
| vs 2 frozen Hard (3p, laptop) | 1,200 | 51.5% (48.7-54.3) | 52.0% |
| Hard vs 3 Expert (real table) | 2,000 | 14.1% (12.6-15.6) | 14.4% |
| Trade spammer / robber-hater (target) | 2,000 each | 13.5% / 11.7% (20.2%) | 13.6% / 13.0% (18.6%) |
| 7-hoarder (laptop) | 1,200 | 3.6% (2.7-4.8) | 3.6% |
| Friendly robber (laptop) | 800 | 41.8% (38.4-45.2) | 42.4% |
6p and 8/13 points don't use the net (unchanged from v3.0). Rejected variants (vs 3 v3.0): target 0.5 search value 25.9%
(24.6-27.3); wider first layer (192) 25.2% (23.9-26.6); on v3.0's net: blend 75% 23.8%, net in the robber 24.2%, setup with
10 candidates 24.9%, budget 16 27.4% then 24.8% (2,400 in all: 26.1%, not clear), budget 32 27.3% (24.8-29.8, 1,200).
**Budget 32 with the v3.1 net vs 3 v3.1 b8: 26.9% (25.5-28.2), 4,000 games** -> shipped as v3.2.

### v3.2 (2026-12-16): v3.1 with budget 32 (`expert@v3.2/b32/s0/neutral`)
| Table | Games | v3.2 b32 | v3.1 b8 |
|---|---|---|---|
| **v3.2 vs 3 v3.1 (head-to-head)** | 4,000 | **26.9%** (25.5-28.2) | — |
| vs 3 frozen Hard (4p) | 4,000 | **46.5%** (44.9-48.0) | 45.1% |
| vs 2 frozen Hard (3p) | 3,000 | **52.2%** (50.4-54.0) | 51.5% (laptop) |
| Hard vs 3 Expert (real table) | 2,000 | **13.3%** (11.9-14.9) | 14.1% |
| Trade spammer / robber-hater (target) / 7-hoarder | 2,000 each | 13.0% / 11.8% (19.8%) / 3.4% | 13.5% / 11.7% (20.2%) / 3.6% |
| 6p vs 5 Hard (laptop) / friendly / 8 pts (laptop) / 13 pts | 600 / 800 / 800 / 800 | 17.5% / 43.4% / 26.8% / 30.6% | 18.0% / 41.8% / 25.9% / 31.0% |
Speed: runner ~5 ms a decision (b8 ~2 ms); WebKit 393 px in the Worker (`tests/ui.expert.mjs`, laptop CPU, 2026-12-16):
round trip p50 13 ms, **p95 45 ms**, max 623 ms; laptop width p95 37 ms; speed page p95 47 ms. Real iPhone NOT measured.

### v3.3 (2026-12-16): phase 4 trading brain (`expert@v3.3/b32/s0/neutral`)
v3.2 plus trades judged by the net (switch `notrade` = v3.2): answer an offer only if my win chance rises by more than
0.2 points and by at least the offerer's gain (x1.5 if they lead); pick the partner who gains least, cancel if all gain
more than me; offer 1:1, 2:1 or 1:2 trades scored by my gain x an acceptance estimate, **at most 2 offers a turn** (test
in `tests/expert.test.js`). Screen [trading Expert, v3.2, Hard, Hard], 4,000 games: **40.9% (39.4-42.4) vs v3.2's
30.4%**, 7.3 deals a game vs ~4.2.
| Table | Games | v3.3 b32 | v3.2 b32 |
|---|---|---|---|
| **v3.3 vs 3 v3.2 (head-to-head)** | 4,000 | **27.0%** (25.6-28.3) | — |
| vs 3 frozen Hard (4p) | 4,000 | **51.9%** (50.4-53.5) | 46.5% |
| vs 2 frozen Hard (3p) | 3,000 | **53.3%** (51.5-55.0) | 52.2% |
| Hard vs 3 Expert (real table) | 2,000 | **13.8%** (12.3-15.3) | 13.3% |
| Trade spammer / robber-hater (target) / 7-hoarder | 2,000 each | **10.1%** / 12.3% (19.2%) / 2.6% | 13.0% / 11.8% (19.8%) / 3.4% |
| Friendly robber | 800 | **50.7%** (47.3-54.2) | 43.4% |
6p and 8/13 points don't use the net, so trading is off there too (unchanged from v3.2). Speed: WebKit 393 px in the
Worker with trading on (`tests/ui.expert.mjs`, laptop CPU): **p95 52 ms**, max 576 ms. Real iPhone NOT measured.

### v3.4 (2026-12-16): v3.3 with the net trained longer (net run i5, `expert@v3.4/b32/s0/neutral`)
No new games (all data so far), 16 epochs at lr 1e-3 (held-out log-loss 1.029 vs 1.033). Alone (no trading) it did not beat v3.2; with
the trading brain it beats v3.3. Code unchanged; only the weights. JSON `docs/strength/2026-12-16-*v3.4*`.
| Table | Games | v3.4 b32 | v3.3 b32 |
|---|---|---|---|
| **v3.4 vs 3 v3.3 (head-to-head)** | 4,000 | **27.4%** (26.1-28.8) | — |
| vs 3 frozen Hard (4p) | 4,000 | 51.5% (50.0-53.1) | 51.9% |
| vs 2 frozen Hard (3p) | 3,000 | **55.3%** (53.5-57.1) | 53.3% |
| Hard vs 3 Expert (real table) | 2,000 | 14.6% (13.2-16.3) | 13.8% |
| Trade spammer / robber-hater (target) / 7-hoarder | 2,000 each | **8.3%** / 12.2% (19.9%) / 2.9% | 10.1% / 12.3% (19.2%) / 2.6% |
| Friendly robber (laptop) | 800 | 51.6% (48.2-55.1) | 50.7% |
Speed: WebKit 393 px in the Worker (`tests/ui.expert.mjs`, laptop CPU, 2026-12-16): round trip p50 16 ms, **p95 60 ms**,
max 444 ms; laptop width p95 47 ms; speed page p95 63 ms. Real iPhone NOT measured.

### v3.5 (2026-12-17): league round with trading on (net run i6, `expert@v3.5/b32/s0/neutral`)
15,000 new league games with v3.4 (trading on) as "latest", trained on all data so far for 16 epochs (held-out league
log-loss 1.020). Code unchanged; only the weights. Rejected: league records 3x an epoch, 25.2% vs 3 v3.4.
| Table | Games | v3.5 b32 | v3.4 b32 |
|---|---|---|---|
| **v3.5 vs 3 v3.4 (head-to-head)** | 4,000 + 4,000 (seeds 1, 2) | **26.3% and 26.6%; 26.4% (25.5-27.4) over 8,000** | — |
| vs 3 frozen Hard (4p) | 4,000 | **52.3%** (50.7-53.8) | 51.5% |
| vs 2 frozen Hard (3p) | 3,000 | 54.3% (52.5-56.0) | 55.3% |
| Hard vs 3 Expert (real table) | 2,000 | 14.3% (12.8-15.9) | 14.6% |
| Trade spammer / robber-hater (target) / 7-hoarder | 2,000 each | 9.3% / 13.9% (19.4%) / 2.6% | 8.3% / 12.2% (19.9%) / 2.9% |
| Friendly robber | 800 | 46.6% (43.2-50.1) | 51.6% (laptop; intervals overlap) |
Speed: WebKit 393 px in the Worker (`tests/ui.expert.mjs`, laptop CPU busy with an arena run, 2026-12-17): p50 29 ms,
**p95 154 ms**, max 1,645 ms; laptop width p95 163 ms; speed page p95 212 ms (v3.4's code; only weights changed, so the
rise is the busy CPU). Real iPhone NOT measured.

### v3.6 (2026-12-17): another league round (net run i7, `expert@v3.6/b32/s0/neutral`)
15,000 new league games with v3.5 as "latest", trained on all data so far for 24 epochs (held-out league log-loss
1.019). Code unchanged; only the weights. The 16-epoch twin scored the same (27.3%) and was not shipped.
| Table | Games | v3.6 b32 | v3.5 b32 |
|---|---|---|---|
| **v3.6 vs 3 v3.5 (head-to-head)** | 4,000 | **27.3%** (25.9-28.7) | — |
| vs 3 frozen Hard (4p) | 4,000 | 52.3% (50.7-53.8) | 52.3% |
| vs 2 frozen Hard (3p) | 3,000 | **56.3%** (54.5-58.1) | 54.3% |
| Hard vs 3 Expert (real table) | 2,000 | **12.9%** (11.5-14.4) | 14.3% |
| Trade spammer / robber-hater (target) / 7-hoarder | 2,000 each | 8.3% / 11.6% (20.1%) / 2.9% | 9.3% / 13.9% (19.4%) / 2.6% |
| Friendly robber | 800 | **52.4%** (48.9-55.8) | 46.6% |
Speed: WebKit 393 px in the Worker on the tree merged with main 4f87e54 (live chart in the top bar), laptop CPU ~94% busy,
v3.5 and v3.6 nets back to back: **v3.6 p95 62 ms** (max 950 ms), laptop width p95 61 ms, speed page p95 62 ms; v3.5's
net in the same run p95 336 ms (noise from the busy CPU, not the net). Real iPhone NOT measured.

### v3.7 (2026-12-18): another league round (net run i8, `expert@v3.7/b32/s0/neutral`)
15,000 new league games with v3.6 as "latest", trained on all data so far for 32 epochs (held-out league log-loss
1.021, no better than v3.6's on paper; it wins in play). Code unchanged; only the weights. The 24-epoch twin scored 26.3%
(24.9-27.6, not clear) and was not shipped.
| Table | Games | v3.7 b32 | v3.6 b32 |
|---|---|---|---|
| **v3.7 vs 3 v3.6 (head-to-head)** | 4,000 + 4,000 (seeds 1, 2) | **26.7% and 26.7%; 26.7% (25.7-27.6) over 8,000** | — |
| vs 3 frozen Hard (4p) | 4,000 | **53.6%** (52.1-55.1) | 52.3% |
| vs 2 frozen Hard (3p) | 3,000 | 55.5% (53.7-57.3) | 56.3% |
| Hard vs 3 Expert (real table) | 2,000 | 12.8% (11.5-14.4) | 12.9% |
| Trade spammer / robber-hater (target) / 7-hoarder | 2,000 each | 9.3% / 11.8% (17.3%) / 3.0% | 8.3% / 11.6% (20.1%) / 2.9% |
| Friendly robber | 800 | **53.4%** (49.9-56.8) | 52.4% |
Speed: WebKit 393 px in the Worker, idle laptop (load 9%), 2026-12-18: p50 13 ms, **p95 29 ms**, max 215 ms; laptop width
p95 35 ms; speed page p95 31 ms. Real iPhone NOT measured.

### v3.8 (2026-12-18): another league round (net run i9, `expert@v3.8/b32/s0/neutral`)
15,000 new league games with v3.7 as "latest", trained on all data so far for 32 epochs (held-out league log-loss
1.020). Code unchanged; only the weights. The twin with search-value share 0.4 scored 26.2% (24.8-27.5) and was dropped.
| Table | Games | v3.8 b32 | v3.7 b32 |
|---|---|---|---|
| **v3.8 vs 3 v3.7 (head-to-head)** | 4,000 + 4,000 (seeds 1, 2) | **26.3% and 26.1%; 26.2% (25.2-27.1) over 8,000** | — |
| vs 3 frozen Hard (4p) | 4,000 | 53.3% (51.7-54.8) | 53.6% |
| vs 2 frozen Hard (3p) | 3,000 | 54.9% (53.1-56.7) | 55.5% |
| Hard vs 3 Expert (real table) | 2,000 | 13.5% (12.0-15.0) | 12.8% |
| Trade spammer / robber-hater (target) / 7-hoarder | 2,000 each | 9.5% / 13.3% (18.8%) / **2.1%** | 9.3% / 11.8% (17.3%) / 3.0% |
| Friendly robber | 800 | 51.5% (48.0-54.9) | 53.4% |
Speed: WebKit 393 px in the Worker (laptop, 2026-12-18): p50 16 ms, **p95 49 ms**, max 476 ms; laptop width p95 46 ms;
speed page p95 64 ms. Real iPhone NOT measured. Note: gains vs the previous version are shrinking (v3.6 +2.3, v3.7 +1.7,
v3.8 +1.2 points over a fair share), and v3.8 is level with v3.7 vs Hard.

### v3.9 (2026-12-18): another league round (net run i10, `expert@v3.9/b32/s0/neutral`)
15,000 new league games with v3.7 as "latest" (i10 started before v3.8 shipped), trained on all data so far for 32 epochs
(held-out league log-loss 1.020; training timeout raised to 300 min since 32 epochs now take ~150). Code unchanged.
| Table | Games | v3.9 b32 | v3.8 b32 |
|---|---|---|---|
| **v3.9 vs 3 v3.8 (head-to-head)** | 4,000 + 4,000 (seeds 1, 2) | **26.4% and 26.4%; 26.4% (25.4-27.4) over 8,000** | — |
| vs 3 frozen Hard (4p) | 4,000 | 53.6% (52.1-55.2) | 53.3% |
| vs 2 frozen Hard (3p) | 3,000 | 54.6% (52.8-56.4) | 54.9% |
| Hard vs 3 Expert (real table) | 2,000 | 14.6% (13.2-16.3) | 13.5% |
| Trade spammer / robber-hater (target) / 7-hoarder | 2,000 each | 10.2% / 12.2% (20.1%) / 2.8% | 9.5% / 13.3% (18.8%) / 2.1% |
| Friendly robber | 800 | 53.5% (50.0-56.9) | 51.5% |
Speed: WebKit 393 px in the Worker (laptop, 2026-12-18): p50 12 ms, **p95 31 ms**, max 351 ms; laptop width p95 44 ms;
speed page p95 32 ms. Real iPhone NOT measured.

### v3.10 (2026-12-19): another league round (net run i11, `expert@v3.10/b32/s0/neutral`)
15,000 new league games with v3.9 as "latest", trained on all data so far for 32 epochs (held-out league log-loss
1.020). Code unchanged. Rejected twin: league records 3x an epoch, 25.8% (24.4-27.1). i10's 40-epoch twin vs 3 v3.9: 26.0%
(24.7-27.4), not clear.
| Table | Games | v3.10 b32 | v3.9 b32 |
|---|---|---|---|
| **v3.10 vs 3 v3.9 (head-to-head)** | 4,000 + 4,000 (seeds 1, 2) | **26.5% and 26.6%; 26.6% (25.6-27.5) over 8,000** | — |
| vs 3 frozen Hard (4p) | 4,000 | **54.4%** (52.9-56.0) | 53.6% |
| vs 2 frozen Hard (3p) | 3,000 | **56.2%** (54.4-58.0) | 54.6% |
| Hard vs 3 Expert (real table) | 2,000 | 14.3% (12.8-15.9) | 14.6% |
| Trade spammer / robber-hater (target) / 7-hoarder | 2,000 each | 9.7% / 12.4% (20.4%) / 3.1% | 10.2% / 12.2% (20.1%) / 2.8% |
| Friendly robber | 800 | 51.6% (48.2-55.1) | 53.5% |
Speed: WebKit 393 px in the Worker (laptop, 2026-12-19): p50 18 ms, **p95 66 ms**, max 526 ms; laptop width p95 50 ms;
speed page p95 91 ms. Real iPhone NOT measured.

### v3.11 (2026-12-20): a 30,000-game league round (net run i13, `expert@v3.11/b32/s0/neutral`)
Iteration 12 (15k games, v3.10 as latest) gave no gain: 25.8% (24.4-27.1) and, at learning rate 7e-4, 25.3% vs 3 v3.10.
i13 doubled the new games (30,000, v3.10 as latest), 32 epochs (held-out league log-loss 1.021). Rejected twin: only 500k of
the phase-2 records kept, 25.6% (24.3-27.0). Code unchanged. **Thinnest margin so far** (lower bound 25.05%).
| Table | Games | v3.11 b32 | v3.10 b32 |
|---|---|---|---|
| **v3.11 vs 3 v3.10 (head-to-head)** | 4,000 + 4,000 (seeds 1, 2) | **26.1% and 25.9%; 26.0% (25.05-26.98) over 8,000** | — |
| vs 3 frozen Hard (4p) | 4,000 | 53.9% (52.4-55.5) | 54.4% |
| vs 2 frozen Hard (3p) | 3,000 | 55.3% (53.5-57.1) | 56.2% |
| Hard vs 3 Expert (real table) | 2,000 | **13.0%** (11.6-14.5) | 14.3% |
| Trade spammer / robber-hater (target) / 7-hoarder | 2,000 each | 9.3% / 11.8% (20.6%) / **2.5%** | 9.7% / 12.4% (20.4%) / 3.1% |
| Friendly robber | 800 | **54.4%** (50.9-57.8) | 51.6% |
Speed: WebKit 393 px in the Worker with the laptop CPU at 100% load (other work), 2026-12-20: p50 31 ms, **p95 207 ms**,
max 989 ms; laptop width p95 192 ms; speed page p95 188 ms. Same code and net size as v3.10 (66 ms on a quieter laptop), so
the rise is load. Real iPhone NOT measured.

### v3.12 (2026-12-20): another league round (net run i14, variant q2, `expert@v3.12/b32/s0/neutral`)
i14: 15,000 new league games on top of all earlier rounds, 32 epochs, search-value mix 0.2 (held-out league log-loss
1.021). Rejected twin (mix 0.3): 25.7% (24.4-27.1) vs 3 v3.11. Code unchanged. Best vs-Hard numbers so far.
| Table | Games | v3.12 b32 | v3.11 b32 |
|---|---|---|---|
| **v3.12 vs 3 v3.11 (head-to-head)** | 4,000 + 4,000 (seeds 1, 2) | **26.3% and 25.9%; 26.1% (25.15-27.07) over 8,000** | — |
| vs 3 frozen Hard (4p) | 4,000 | **54.9%** (53.3-56.4) | 53.9% |
| vs 2 frozen Hard (3p) | 3,000 | **56.8%** (55.0-58.6) | 55.3% |
| Hard vs 3 Expert (real table) | 2,000 | **12.8%** (11.4-14.3) | 13.0% |
| Trade spammer / robber-hater (target) / 7-hoarder | 2,000 each | 9.1% / 13.5% (20.1%) / 3.3% | 9.3% / 11.8% (20.6%) / 2.5% |
| Friendly robber | 800 | 54.4% (50.9-57.8) | 54.4% |
Speed: WebKit 393 px speed page (laptop, 2026-12-20): p50 16 ms, **p95 31 ms**, max 123 ms; laptop width p95 31 ms.
Real iPhone NOT measured.
Search budget 64 (v3.12's net, one b64 vs 3 b32): **25.3% (24.0-26.7)** over 4,000: no gain from more search at this net.

### v3.13 (2026-12-21): league round i15 (variant q2, `expert@v3.13/b32/s0/neutral`)
i15: 15,000 new league games (v3.12 as latest, v3.11 as the older net), 32 epochs, search-value mix 0.2 (held-out league
log-loss 1.022). Twin (mix 0.1): 26.1% over 8,000, weaker. Code unchanged. Clearest head-to-head margin since v3.10.
| Table | Games | v3.13 b32 | v3.12 b32 |
|---|---|---|---|
| **v3.13 vs 3 v3.12 (head-to-head)** | 4,000 + 4,000 (seeds 1, 2) | **26.2% and 26.9%; 26.6% (25.6-27.5) over 8,000** | — |
| vs 3 frozen Hard (4p) | 4,000 | 53.3% (51.8-54.9) | 54.9% |
| vs 2 frozen Hard (3p) | 3,000 | 55.2% (53.4-56.9) | 56.8% |
| Hard vs 3 Expert (real table) | 2,000 | **13.1%** (11.7-14.6) | 12.8% |
| Trade spammer / robber-hater (target) / 7-hoarder | 2,000 each | **8.1%** / 12.8% (19.8%) / **2.4%** | 9.1% / 13.5% (20.1%) / 3.3% |
| Friendly robber | 800 | 51.5% (48.0-54.9) | 54.4% |
vs Hard is within noise of v3.12 (intervals overlap; the gate is "not worse"); head-to-head is the stronger signal.
Speed: WebKit 393 px in the Worker (laptop, 2026-12-21): p50 18 ms, **p95 92 ms**, max 966 ms; laptop width p95 48 ms;
speed page p95 62 ms. Real iPhone NOT measured. The card-counting test now pools 3 games (one game's wrong share swings
0-6.3% with the net's play; 8 seeds measured, v3.13 mean 3.7%); the 6% bar is unchanged.

### v3.14 (2026-12-21): league round i16 (variant q2, `expert@v3.14/b32/s0/neutral`)
i16: 15,000 new league games (v3.13 as latest, v3.12 as the older net), 32 epochs, search-value mix 0.2 (held-out league
log-loss 1.021). **Twin with a 2x wider hidden layer (h1 256, 318k weights): 26.8% (25.9-27.8) over 8,000, a tie** with
the chosen net; worse held-out loss (1.023) and twice the download, so the standard size was kept. Its phone speed was
fine (WebKit 393 px p95 33 ms). Code unchanged.
| Table | Games | v3.14 b32 | v3.13 b32 |
|---|---|---|---|
| **v3.14 vs 3 v3.13 (head-to-head)** | 4,000 + 4,000 (seeds 1, 2) | **26.5% and 26.9%; 26.7% (25.7-27.6) over 8,000** | — |
| vs 3 frozen Hard (4p) | 4,000 | 53.4% (51.9-55.0) | 53.3% |
| vs 2 frozen Hard (3p) | 3,000 | 55.2% (53.4-57.0) | 55.2% |
| Hard vs 3 Expert (real table) | 2,000 | **12.1%** (10.7-13.6), lowest yet | 13.1% |
| Trade spammer / robber-hater (target) / 7-hoarder | 2,000 each | 9.3% / **10.8%** (20.8%) / 2.4% | 8.1% / 12.8% (19.8%) / 2.4% |
| Friendly robber | 800 | 53.6% (50.2-57.1) | 51.5% |
Speed: WebKit 393 px in the Worker (laptop, 2026-12-21): p50 13 ms, **p95 29 ms**, max 516 ms; laptop width p95 28 ms;
speed page p95 31 ms. Real iPhone NOT measured.

### v3.15 (2026-12-21): league round i17 (variant q2, `expert@v3.15/b32/s0/neutral`)
i17: 15,000 new league games (v3.14 as latest, v3.13 as the older net), 32 epochs, search-value mix 0.2 (held-out league
log-loss 1.020). Head-to-head is a **bare pass** (lower bound 25.03%). Twin with a 2x wider hidden layer (h1 256): 26.0%
over 8,000, a tie with worse held-out loss (1.023), not taken. Code unchanged.
| Table | Games | v3.15 b32 | v3.14 b32 |
|---|---|---|---|
| **v3.15 vs 3 v3.14 (head-to-head)** | 4,000 + 4,000 (seeds 1, 2) | **26.0% and 26.0%; 26.0% (25.03-26.95) over 8,000** | — |
| vs 3 frozen Hard (4p) | 4,000 | 54.0% (52.5-55.6) | 53.4% |
| vs 2 frozen Hard (3p) | 3,000 | 56.0% (54.3-57.8) | 55.2% |
| Hard vs 3 Expert (real table) | 2,000 | 12.8% (11.4-14.3) | 12.1% |
| Trade spammer / robber-hater (target) / 7-hoarder | 2,000 each | 9.8% / 11.3% (20.0%) / 2.1% | 9.3% / 10.8% (20.8%) / 2.4% |
| Friendly robber | 800 | 55.9% (52.4-59.3) | 53.6% |
Speed: WebKit 393 px in the Worker (laptop, load ~40% before the run, 2026-12-21): p50 17 ms, **p95 75 ms**, max 705 ms;
laptop width p95 47 ms; speed page p95 78 ms. An earlier run with the laptop at 100% load (a game and renders) gave p95 242 ms
and one move that hit the 6 s worker timeout and was played by Hard. Real iPhone NOT measured.

### v4.0 (2026-12-24): the real look-ahead (`expert@v4.0/b180/s0/neutral`)
Same net as v3.15; the search changed. Each candidate move is played out to my next roll with the real rules and real dice
(same dice for every candidate, stratified), every seat building by a fast rule, then judged by the net alone. It covers
builds, cards, robber, discards and trades. Tables the net doesn't cover (5-6 players, other point goals) keep v3's search and budget.
How each part was measured: `docs/expert-v4-plan.md` PROGRESS. All gates on seed 500, which no tuning round used.
| Table | Games | v4.0 b180 | v3.15 b32 |
|---|---|---|---|
| **vs 3 v3.15 (head-to-head)** | 8,000 | **40.3% (39.3-41.4)** | 25% = even |
| vs 3 v3.10 | 4,000 | **41.7% (40.2-43.2)** | 26.3% |
| vs 3 frozen Hard (4p) | 4,000 | **70.0% (68.6-71.4)** | 54.0% |
| vs 2 frozen Hard (3p) | 3,000 | **71.0% (69.4-72.6)** | 56.0% |
| Hard vs 3 Expert (real table) | 2,000 | 10.9% (9.7-12.4) | 12.8% |
| Trade spammer / robber-hater (target) / 7-hoarder | 2,000 each | 7.8% / 9.3% (19.4%) / 2.8% | 9.8% / 11.3% (20.0%) / 2.1% |
| Friendly robber | 2,000 | **68.0% (65.9-70.0)** | 55.9% |
Speed: WebKit 393 px in the Worker (laptop, 2026-12-24): p95 232 and 373 ms in two games, max 865 ms; laptop width p95 287 ms;
speed page p95 352 ms. Real iPhone NOT measured. Strength against people NOT measured.

### v4.1 (2026-12-26): the net trained on, 8 to 13 points covered (`expert@v4.1/b180/s0/neutral`)
Same search as v4.0. The net was trained on from the earlier one with 50,000 games by v4.0-level players, and points to win is now
an input. All gates on seed 600 (the 10-point row on seed 416). Full table: `docs/expert-v4-plan.md`.
| Table | Games | v4.1 |
|---|---|---|
| vs 3 v4.0, 10 points | 8,000 | 26.1% (25.1-27.0) |
| **vs 3 v4.0, 8 points** | 4,000 | **57.3% (55.8-58.9)** |
| **vs 3 v4.0, 13 points** | 4,000 | **60.9% (59.4-62.4)** |
| vs 3 frozen Hard | 4,000 | 70.0% (68.6-71.4) |

Speed: WebKit 393 px (laptop): p95 147 ms, max 455 ms. Real iPhone NOT measured. Strength against people NOT measured.

### v4.2 (2026-12-27): an opening net picks the first towns and roads (`expert@v4.2/b180/s0/neutral`)
v4.1 unchanged after the setup. The opening net (net run `op2`) sits in `js/expert-net-w.js` as `W.open`. Gates on seed 800, the
first two rows on seeds 701 and 702. Fair share 25% (33% at 3 players).
| Table | Games | Result |
|---|---|---|
| **v4.2 vs 3 v4.1, 10 points** | 8,000 | **28.0% (27.0-29.0)** |
| One v4.1 vs 3 v4.2 | 4,000 | 23.3% (22.0-24.6) |
| vs 3 v4.1, 8 points | 4,000 | 27.9% (26.5-29.3) |
| vs 3 v4.1, 13 points | 4,000 | 28.6% (27.2-30.0) |
| vs 3 v3.15 | 8,000 | 46.0% (44.9-47.1) |
| vs 3 v3.10 | 4,000 | 48.1% (46.6-49.7) |
| vs 3 frozen Hard | 4,000 | 67.5% (66.0-68.9) |
| vs 2 frozen Hard (3 players) | 3,000 | 66.6% (64.9-68.2) |
| vs 3 frozen Hard, friendly robber | 2,000 | 66.7% (64.6-68.7) |
| One Hard vs 3 v4.2 | | 9.8% |
| Trick bots (offer spammer, hater, hoarder) vs 3 v4.2 | | 7.0%, 8.8%, 2.1% |

Price: about 3 fewer wins per 100 games against three Hards than v4.1 (70.0%): the best first towns depend on the opponents.
Speed: WebKit 393 px (laptop, two other jobs running): p95 391 ms, max 608 ms. Real iPhone NOT measured. Strength against people NOT measured.

### v5.0 (2026-12-30): our own network (`expert@v5.0/s30m`)
Another player, not a step on v4.2: one network that picks every move itself (no search), trained on 30M positions. Net = size S,
all positions (own-net run 52555582770, artifact `net-52555582770-3`; plan and training on branch `own-net`, `docs/own-net-plan.md`).
Chosen because the four candidates were within error and S is the smallest: S first5m 36.6%, M retry-m 37.0% vs 3 v4.2; S all 26.3%,
M all 25.4% vs 3 Good Settler. Nothing of Good Settler is on the site; ideas taken from it and fastCatan are credited in
`js/own/*.js` (Apache-2.0 / MIT). Every gate below goes through the page's own worker (`tests/site-expert.js`), which throws on an
illegal move, an error or a fallback, so a finished run had none. Actions, commit cbb7594, seeds 5001-5009.
| Table | Games | Result |
|---|---|---|
| **v5.0 vs 3 v4.2** | 4,000 | **36.4% (34.9-37.9)**, fair 25% |
| One v4.2 vs 3 v5.0 | 4,000 | 14.1% (13.1-15.2) |
| vs 3 frozen Hard (the skill charts' boards) | 2,000 | 64.9% (62.8-67.0); v4.2 on the same boards 65.7% |
| One Hard vs 3 v5.0 | 2,000 | 4.0% (3.2-5.0); vs 3 v4.2 9.8% |
| Trick bots vs 3 v5.0: offer spammer, hater, hoarder | 2,000 each | 2.8%, 3.1%, 0.7%; vs 3 v4.2 7.0%, 8.8%, 2.1% |
| **v5.0 vs 2 v4.2 (3 players)** | 3,000 | **41.9% (40.1-43.7)**, fair 33.3% |
| One v4.2 vs 2 v5.0 (3 players) | 3,000 | 21.1% (19.7-22.6), fair 33.3% |

**Not stronger against three Hards**, clearly stronger at a table with v4.2 or other v5.0.
Reports: `docs/strength/2026-12-30-v5.0-*.json`. Trick bots and Hard were measured at 4 players only.
Where it plays: 3 or 4 players, 10 points, Standard trading, base game, any base board; everything else (friendly robber, other points,
5-6 players, expansions, other trade rules) = v4.2. `covers()` in `js/own/own-expert.js` decides.
The weights ship as 16-bit numbers (`tools/own-weights.js`), 1.73 MB zipped, loaded in the worker only when v5.0 plays. JS vs PyTorch
with the same 16-bit weights, 5,121 positions: largest difference 0.00004, same pick 100%; against the full weights 0.043, same pick 100%.
Speed: WebKit (laptop) at 393 px p95 84 ms, 1280 px 126 ms; first move waits for the weights (2.4 s at most here). Chromium, the
worker's code slowed (asked 4x, 6-7x measured): p95 221 ms, loading 1.4 s. Real iPhone NOT measured. Strength against people NOT measured.

### v5.1 (2026-12-30): offers near the end too (`expert@v5.1/s30m`)
v5.0's network without one hand-made limit: v5.0 made no more offers once somebody else had 8 points. All about it, runs included: `docs/late-offers.md`.
| Table | Games | Result |
|---|---|---|
| One v5.1 vs 3 v5.0 | 40,000 twice | **26.6% (26.1-27.0)** and **26.5% (26.0-26.9)**, fair 25% |
| vs 3 v4.2, same boards as v5.0 | 8,000 each | 37.5% against 36.9%: +0.6 (0.1-1.0) |
| vs 3 Good Settler, same boards | 8,000 each | 26.7% against 25.3%: +1.3 (0.9-1.8) |
| vs 3 Hard, same boards (page's worker) | 16,000 each | 66.0% against 65.6%: +0.4 (0.2-0.7) |
| One v5.1 vs 2 v5.0 (3 players, page's worker) | 16,002 | 34.3% (33.5-35.0), fair 33.3% |
| Trick bots vs 3 v5.1: offer spammer, hater, hoarder | 4,000 each | 3.0%, 3.6%, 0.8% |

On the site since 12-30: its yardstick (run 52869785206, 300 games a deal) and "By skill level" numbers (run 52874004206: 65.1% +-2.1 vs 3 Hard, 2,000 games; v5.0 64.9%). Real iPhone and strength against people NOT measured.

### v5.2 (2026-12-31): a network that also learned what the look-ahead chooses (`expert@v5.2/s30m`)
v5.1's rules with a newly trained network of the same size (net A, run 52916520136, artifact `net-A`; weights `js/nets/expert-net-w-v5.2.js`). Bars fixed before, all runs and what was tried beside it: `docs/own-deep-plan.md` on branch `own-deep`. "Same boards" = both played the same deals, difference in points of games won per 100.
| Table | Games | Result |
|---|---|---|
| **vs 3 v4.2, same boards as v5.1** | 16,000 each | **39.6% against 37.4%: +2.1 (1.2-3.1)** |
| **vs 3 Good Settler, same boards** | 8,000 each | **30.2% against 27.0%: +3.2 (2.0-4.5)** |
| **vs 3 Hard, same boards** | 40,000 each | **68.8% against 66.1%: +2.7 (2.2-3.3)** |
| Trick bots vs 3 v5.2: offer spammer, hater, hoarder | 4,000 each | 3.0%, 2.8%, 0.7% |
| One v5.2 vs 2 v5.1 (3 players) | 16,002 | **35.4% (34.7-36.2)**, fair 33.3% (run 52985328495) |
| Open table: one v5.2 vs 3 v5.1 | 16,000 | **27.1% (26.4-27.8)**, fair 25% (run 52988390158) |

On the site since 12-31: its yardstick (run 53029935777, 300 games a deal) and "By skill level" numbers (run 53032618345: 67.4% +-2.1 vs 3 Hard, 2,000 games; v5.1 65.1%).
Speed: a move takes 20.0 ms against 18.8 ms for v5.1 (median, laptop). Real iPhone and strength against people NOT measured.

### Our network at the Open table, and at 13 points and without trades (2026-12-30; the table below is v5.0, with its limits on offers)
**The Open table with 4 players is v5.1's since 2026-12-31** (84749ae): one v5.1 vs 3 v5.0 there won **26.07% (25.40-26.76)** of 16,000 games, fair 25% (run 52864174597, seed 3131).
v5.1 itself was not played against v4.2 or Hard at the Open table; those numbers are v5.0's.

It never learned these tables, so each had its own gate (bars fixed before: `docs/own-wide-plan.md` on branch `own-wide`). 4 players, through the page's worker.
| Table | Games | v5.0 | v4.2 on the same boards |
|---|---|---|---|
| **Open: one vs 3 v4.2** | 4,000 | **38.0% (36.5-39.5)**, fair 25% | |
| Open: one v4.2 vs 3 v5.0 | 4,000 | | 13.4% (12.4-14.5) |
| Open: vs 3 Hard | 2,000 | 67.4% (65.3-69.4) | 66.7%; difference +0.65 (-2.1 to 3.4) |
| 13 points: vs 3 Hard | 2,000 | 56.7% (54.5-58.8) | 63.4%; **-6.75 (-9.6 to -3.9), gate missed** |
| No trades: vs 3 Hard | 2,000 | 55.7% (53.5-57.9) | 59.6%; **-3.9 (-6.7 to -1.1), gate missed** |

So it also plays the Open table with 4 players; 13 points, No trades and everything else stay v4.2's. Runs 52832040004, 52832728828, 52799875520,
52800112793 (seeds 3111-3113). It never learned to answer an ask: `js/ai.js` `trading` asks it "would you take this offer?" for a few prices.

## 5. Next step toward perfect
1. **Opponent-aware trading and card tracking**: track every opponent's likely hand from the public log
   (production, buys, trades, steals) so Monopoly and trade offers use real estimates, and refuse trades
   that help the leader more than us.
2. **Two-turn look-ahead** (Catanatron's AlphaBeta depth 2 idea): expectimax over the next dice roll for
   the top few candidate moves, in a Web Worker with a fixed node budget.
3. **Tune the evaluation weights automatically** (CMA-ES or simple coordinate search in the arena,
   thousands of games per step) and against a pool (old Hard, Medium, itself) so it does not overfit to
   the old Hard's habits (e.g. its readiness to accept 1-for-1 offers).
4. Longer term: determinized MCTS with the value function as the playout cut-off, if a phone budget allows.
