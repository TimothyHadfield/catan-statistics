# Catan Expert v4 — plan (what to do instead of more self-play rounds)

> **Tim asked (2026-12-23):** "alright do a really big thinking about this whole process and what we are looking for and whatnot until you get a really good idea of what we should do next with the AI instead of what we're doing now. Also, flexability to some rule changes should be important to the model and future rule changes aswell, so say if I want to change trading so you say what you want and other's offer something in exchange, which might be more effecient. Or maybe if we switch to another variation of catan, like an expansion, it will still be good. Is making the AI flexible making it weaker overall, so we have to train it for every rule variation and whatnot, or is that something we can do just fine?"
> **Also (same chat):** "if we required it to think for a second or something like that, do you think it's results would increase dramatically?" · "What can prevent it from happening in the future so we actually make the optimal route to producing the best AI?"
> **Instruction:** think and plan. Nothing to be built until he says go.

**Status:** PHASE 1 DONE (v4.0, 2026-12-24); phases 2-4 next, authorized · reviewed once by plan-reviewer 12-23 ("build after fixes"; its fixes are folded in) · Builds on `docs/expert-computer-plan.md` (its ship rule, compute rules and "Not doing" list still apply unless changed here).

## UPDATED PLAN (2026-12-24, after the first independent audit; overrules the order in "Phases" below)
Tim: "alright well let's maybe make an updated plan with the things you'd recommend and then when there's a good pausing point do a full chat reset really quick". Work stays authorized by his 12-23 go.

**Audit verdict: `adjust`.** v4.0's gain is real and the opening is the right target, but nothing measured the goal itself: one strong player alone against three v4.0s. Accepted in full.

**Headline number from now on: the best lone challenger's share against 3 v4.0** (fair 25%). So far only Hard (10.9%) and three Hard-based trick bots have been tried. "vs 3 v3.15" stays only as a quick comparison between candidates.

| # | Step | Done when |
|---|---|---|
| 1 | **Lone v3.15 vs 3 v4.0**, 4,000 games (`arena-run/v7-lone315`) | v3.15's upper bound is under 25% |
| 2 | **Opening net** (`net-run/op1`: nets `op1`, `op1h`). First offline: `node tools/v4/opencheck.js C:/Users/timha/AppData/Local/Temp/claude/p3work/v4/lossmap-m1 b180/oop1` (nets go in `nets/`, never committed on this branch) | Picks beat v4.0's by several win points (6.2 to recover). If not: skip the arena, retrain with `open` about 0.2 |
| 3 | `b180/oop1` vs 3 v3.15 beside v4.0 (same seed), **vs 3 v4.0** and vs 3 Hard | Lower bound above 25% vs 3 v4.0, and ahead of v4.0 on the same seed vs v3.15 |
| 4 | Read `v6a-*`. Expect little: new games are about 3% of that data | A flat result is not evidence against v4.0 as a teacher |
| 5 | **Audit** (`process-auditor`), then ship the opening as **v4.1** if steps 2-3 and all gates pass (recipe in `Board and Card Games/progress.md`; v4.0 must stay replayable in `KEPT`; the page needs the opening net as a second weights file) | Live check |
| 6 | **Value net on mostly new games:** 100-150k games with v4.0/v4.1 teachers, `--fresh 9001 --oldfrac` small, `--minfresh 0.5`, 8-13 points included; `then` starts its arena runs. About 45 job-hours (estimate) | Lower bound above 25% vs 3 of the version before |
| 7 | **Exploiter** (Tim asked about job agents 12-24; recommended, he has not objected): one agent whose only job is beating Expert with written bots; then a trained attacker | No lone challenger's lower bound is above 25% |
| 8 | **Wider loss map for builds:** add 5 random legal plans outside the shortlist | Loss near 0, else widen the move list |
| 9 | **5-6 players:** net with shared weights per tile and corner; also 8 and 13 points vs 3 Hard | Beats today's fallback |

**Trust less:** the size of `suj`'s gain (its playouts and opponents are both v3-type); wins at 8 and 13 points (the opponent there is v1's old formula); trade-offer loss (barely clear of zero, build nothing on it).
**Only people can settle the goal:** a 10-game series by Tim against v4.0, whenever he feels like it. 6+ wins would be strong evidence that we're not there.
**Stop doing:** tuning line counts; small league rounds added to the old data; fixes before the loss is proven.

## PROGRESS (branch `expert-v4`, started 2026-12-23 on Tim's "alright you're free to go. continue working until the catan is at 100%")
Also Tim, same night: "alright try to speed it up as much as you can without compromising anything." → up to 20 Actions jobs at once (the "6 jobs" cap below is ~~superseded~~), at most 2 agents.

**Speedup (branch `expert-fast`, merged into `expert-v4`):** same moves bit for bit, all-Expert games ~10x faster (4.5 → ~48 games/min, one laptop process, *measured* by the builder; I replayed 2 games against the 4628dc1 code: identical). Check after any search edit: `tools/speed-check.js`. When it goes to main, bump `?v=` of engine, ai, weights, expert-net and expert together.

**Phase 0 results** (*measured*; arena vs 3 v3.15, seed 401; `docs/strength` reports not copied yet)
| Switch | Win rate (95%) | Games |
|---|---|---|
| `income` (n-1 rolls) | 23.9% (22.6-25.3) | 4,000 |
| `nb75` | 24.9% (23.5-26.2) | 4,000 |
| `netrob` | 26.3% (24.9-27.6) | 4,000 |
| real dice, half Hard's formula (`b72/roll`) | 25.6% (23.7-27.6) | 2,000 |
| real dice, net alone (`b72/rollpure`) | 27.3% (25.3-29.2) | 2,000 |
| **real dice, net alone, my turn finishes in the line** (`b72/rollpure/rollgo` = `rg`) | **29.3% (27.3-31.3)** | 2,000 |

Paired spread per line: median 2.4 points (the plan guessed 5), 0.7 ms a line after the speedup (`tools/v4/probe.js`). So the feasibility check passed and phase 1 is on: Hard's formula was holding the search back once the dice were real. Dropped: `income`, `nb75`.

**Phase 1, round 2 (seed 402, 4,000 games each, runs `arena-run/v4b-*`):** `rg` again, 288 lines, 8 plans (`t8`), two rounds (`r2`), robber (`rob`), cards (`dev`), knight before the roll (`kn`). Tools: `tools/v4/arun.ps1`, `wait.ps1`, `ares.ps1`.
| Switch (on top of `rg`) | Win rate vs 3 v3.15 (95%) | Verdict |
|---|---|---|
| none | 29.3% (27.9-30.7) | confirms phase 0 |
| 288 lines | 29.5% (28.1-30.9) | flat |
| `t8` | 30.2% (28.8-31.6) | keep |
| `rob` | 30.2% (28.8-31.6) | keep |
| **`dev`** | **31.3% (29.8-32.7)** | keep |
| `kn` | 28.1% (26.8-29.6) | dropped |
| `r2` (two rounds) | 26.3% (24.9-27.7) | dropped, worse |

**Phase 1, round 3 (seed 403, 4,000 games each, runs `v4c-*`):** `all` = `rg` + `t8` + `rob` + `dev`.
| Version | Win rate vs 3 v3.15 (95%) |
|---|---|
| `b120/all` | 35.1% (33.6-36.6) |
| `b240/all` | 35.3% (33.8-36.8) |
| `b120/all/disc` (discards searched) | 35.7% (34.2-37.2) |
| `b120/all/r0` (no dice) | 33.1% (31.7-34.6) |
| `b180/all/t12` | 36.1% (34.6-37.6) |

All pass the go-on rule (27%). `disc`, `t12` and 240 lines are within noise of `all`.

**Phase 1, round 4 (seed 404, 4,000 games each, runs `v4d-*`):** base = `b180/all/disc/t12`; plus `sh` (plans halved in stages, more lines on the good ones), `ph` (every seat builds by Hard's evaluation in the lines, b120 with `sh`), `tr` (trades judged by the look-ahead). Picking the best of several is biased upwards, so the winner is confirmed on a new seed in the gates.
| Version | Win rate vs 3 v3.15 (95%) | Verdict |
|---|---|---|
| base `b180/all/disc/t12` | 36.4% (34.9-37.9) | |
| `sh` | 37.5% (36.0-39.0) | within noise of base; tried again with `tr` |
| `sh/ph` (b120) | 36.4% (35.0-38.0) | dropped: slower, no gain |
| **`tr`** | **40.0% (38.4-41.5)** | keep |

**Phase 1, round 5 (seed 405, 4,000 games each, runs `v4e-*`):** base + `tr`; base + `sh/tr`; the same with 360 lines.
| Version | Win rate vs 3 v3.15 (95%) |
|---|---|
| `tr` | 40.7% (39.2-42.2) |
| **`sh/tr`** | **41.3% (39.7-42.8)** |
| `sh/tr`, 360 lines | 40.8% (39.3-42.3) |

**Candidate = `b180/all/disc/t12/sh/tr`.** More lines don't help; `sh` is within noise but never behind. **Full gates (seed 500, runs `v4-g1-*`, `tools/v4/gates.ps1 -Knobs b180/all/disc/t12/sh/tr -Tag g1`), 12-24:**
| Gate | Result (95%) | Games |
|---|---|---|
| vs 3 v3.15 | **40.3% (39.3-41.4)** | 8,000 |
| vs 3 Hard | **70.0% (68.6-71.4)** | 4,000 |
| real table: 1 Hard vs 3 candidates (Hard's share, lower is better) | **10.9% (9.7-12.4)** | 2,000 |
| vs 3 v3.10 | 41.7% (40.2-43.2) | 4,000 |
| 3 players, vs 2 Hard | 71.0% (69.4-72.6) | 3,000 |
| friendly robber, vs 3 Hard | 68.0% (65.9-70.0) | 2,000 |
| exploiters' own share vs 3 candidates: spammer / robber-hater (its target) / hoarder | 7.8% / 9.3% (19.4%) / 2.8% | 2,000 each |

**All nine pass → v4.0 ships. PHASE 1 DONE.** Next: phase 2 (loss map), then phase 3 (retrain with v4.0 as the teacher, rules as inputs).

Phone size (WebKit 393 px on the laptop, not a real iPhone): p95 232 and 373 ms in two games, slowest 865 ms. Release prepared on branch `expert-v4-ship` as **v4.0**.

**Phase 2, loss map (12-24):** `tools/v4/lossmap.js`, run `lossmap-run/m1` (80 v4.0 self-play games, seed 900, ~1,000 decisions, every option played on to the end of the game 120 times with the same cards and dice; best option picked on half the playouts, scored on the other half). *Changed from the plan:* the judge is whole games, not Expert at 5 s, because more lines of the same search share its blind spots (180 → 360 lines was flat). All decisions are sampled, not only lost games, so luck doesn't pick the sample. *Limits:* the playouts are played by the old fast search (`b8/v3`), so it can miss moves that only pay off with v4 play; summing per decision over a game overstates the total. *Suspect before looking (reasoned):* the opening, which still uses one quick look with no dice.

**Loss map result (19 of 20 parts, 76 games, 1,032 decisions):** opening towns 6.15 win points per decision (4.47-7.83); trade offers 0.82 (0.20-1.43); no clear loss in robber, knight, setup roads, discards, builds or answers. **Fix being tested:** `su3/su6/su12/su25` = opening towns and roads judged by playing that many rounds on with real dice (runs `v5a-*`, seed 406, vs 3 v3.15, with v4.0 itself as the base).

**Result (4,000 games each, vs 3 v3.15, seed 406): no gain.** v4.0 41.6% (40.1-43.1), `su3` 40.9%, `su6` 41.8%, `su12` 40.9%, `su25` 36.9% (35.4-38.4, worse). *Reasoned:* the fast rule in the lines is too crude to judge an opening; dropped.
**Final loss map (80 games, 1,087 decisions):** towns 6.17 (4.54-7.80), split into **first town 8.9 +-2.6 (n=83)** and second town 3.3 +-1.7 (n=77); offers 0.69 (0.09-1.28); the rest no clear loss. On the first town v4.0's pick is no better on average than the simple ranking's top other spot (0.0 +-3.3).
**Is the opening loss real in the arena?** `suj` = towns picked by 480 whole games of the old fast search (~3 min a move, never for the site), runs `v5b-suj` and `v5b-base` (1,200 games each, seed 407). If it wins by 4+ points: teach the net openings (training positions from many different openings, not only its own picks). If not: the loss map's opening number is an artefact of its playouts, go to phase 3 as planned.

**Phase 3 started 12-24 (while v5b runs):**
- Built: points to win as net input `goal` (`G[10]`, header byte 11 in the records, so old data still loads); `meta.vp` in a weights file = the range `covers()` allows; `net-data.js --vps` (8-13 point games) and `--open` (a random top-10 opening town); the look-ahead now reports its win chances (`qOut`), which v4.0 never did, so before f7c176c no v4 position had a search value.
- Checked 12-24: 2 whole games move for move as v4.0 with 1,550 net positions equal element by element; JS = PyTorch (3.6e-8) on a small net with the new input; Expert tests 29/29, the other `.test.*` files 142/142.
- Running: `net-run/v4b` (run 51559672509): 16,000 games, seed 9001, mostly v4.0 seats at 180 lines, 25% to 8-13 points, 20% varied opening towns, plus all i1-i17 data; two nets, `v4aq2` (search value share 0.2) and `v4aq5` (0.5). `net-run/v4a` was cancelled (no search values).
- **Then:** nets into `p3work/nets`, each as `b180/w<net>` vs 3 v3.15 on a fresh seed next to v4.0 (~4,000 games), and at 8 and 13 points vs v4.0's fallback. Winner → full gates → v4.1, with v4.0 kept replayable in KEPT.
- **v5b RESULT: the opening loss is real.** Towns by whole games 50.7% (47.9-53.6) vs v4.0 43.2% (40.4-46.0), 1,200 games each, seed 407, vs 3 v3.15.
- **Fix being trained: an opening net** (`net-run/op1`): 800,000 fast games (`b8/v3/nocount` in every seat, half of the towns and a quarter of the roads random), setup towns and roads kept with chance 0.35 right after they are placed, labelled by who won. Nets `op1` (128 wide) and `op1h` (256). Knob `o<name>` = it judges every legal setup town and road directly, about 0.1 s at most on the laptop; nothing else changes. Test `b180/o<net>` vs 3 v3.15 next to v4.0; the bar to reach is suj's 50.7%.
- `net-run/v4b` done 12-24: `v4aq2`, `v4aq5` (held-out log-loss on league positions 1.0183 / 1.0180). The new v4 games are only a few percent of the 7.0M records. Tests running: `arena-run/v6a-*` (base, q2, q5 at seed 408; q5 vs 3 v4.0 at 8 and 13 points, seed 409).
- **Process review 12-24 (Tim asked); do these next:**
  1. `v5b-suj` is biased in its own favour: its playouts use the fast v3 search and its opponents were v3.15, the same family. `op1` learns from the same games. So also test `op1` vs 3 v4.0 and vs 3 Hard before believing the size of the gain.
  2. `v4aq2/q5` trained on ~7.0M records of which only a few percent are new v4 games, so expect little. If flat: more v4.0 games and a far bigger share of them, not another round of the same mix.
  3. Steps waited ~10 h for the chat. Make Actions chain them: training done → head-to-heads start by themselves.
  4. Check the contents of training data before launching (share of search values, goals, new games); the missing search values were found by luck.
  5. Prove a loss is real before building fixes (su3-su25 came before v5b; wrong order).
- **12-24, 18:00:** `v6a-base` (v4.0 vs 3 v3.15, seed 408): 40.4% (38.9-42.0), 4,000 games, same as the gates.
- **Page support for the opening net is built (not live, changes nothing until a net is added):** *changed from step 5's "second weights file"*: the opening net goes inside `js/expert-net-w.js` as `W.open`, put there by `node tools/v4/add-open.js <net -w.js>`. So page and worker load nothing new, `tools/expert-versions.js` keeps each version's opening net with it, and v4.0's kept file has none, so `KEPT` v4.0 stays `[]`. Switches `v3` and `noopen` turn it off. `op1h` (256 wide) would go over the 1 MB limit in `tests/expert-net.test.js`; decide then. Checked 12-24: `tests/expert-open.test.js` 2/2 (fails on the code before), Expert tests 29/29, others 142/142.
- **12-25, step 1 PASSED:** a lone v3.15 against 3 v4.0 wins 17.3% (16.2-18.5), 4,000 games, seed 410.
- **Step 4 read:** retrained nets vs 3 v3.15, seed 408: `v4aq2` 41.2% (39.7-42.7), `v4aq5` 40.6% (39.1-42.2), v4.0 40.4%. Flat, as expected from ~3% new games. `v4aq5` vs 3 v4.0 (which plays v1's formula there): 55.0% at 8 points, 51.6% at 13 (2,000 each, seed 409). Low bar, but the points input works.
- **Chained runs work:** `net-run/chaintest` started its arena run itself (40 games, only a wiring test).
- **Step 2 PASSED** (`opencheck.js` on lossmap-m1, win points against v4.0's town): `op1` all towns +3.3 +-1.6, first town +5.5 +-2.6, second +1.1 +-1.6; `op1h` +3.0 / +5.1 / +0.7. The bigger net is no better, so `op1` (436 KB) goes on.
- **Step 3 running:** `arena-run/v8-op1-v40` (seed 411), `v8-op1-v315` (seed 408, compare `v6a-base` 40.4%), `v8-op1-hard` (seed 500, compare the v4.0 gate 70.0%), 4,000 games each. Gates for v4.1 need a new seed (600), not 500.
- **Step 3 RESULT (12-25): FAILED, `op1` does not ship.** 4,000 games each:
  | `b180/oop1` | Result (95%) | v4.0, same seed |
  |---|---|---|
  | vs 3 v3.15 | 45.0% (43.4-46.5) | 40.4% (38.9-42.0) |
  | vs 3 v4.0 | 25.8% (24.4-27.1), no proven gain | 25% by definition |
  | vs 3 Hard | **65.3% (63.8-66.7), worse** | 70.0% (68.6-71.4) |

  *Reasoned, not proven:* every seat of op1's 800,000 games was `b8/v3/nocount`, so it learned which openings beat that player. The loss map's playouts use the same player, so `opencheck.js` shares the bias and passed it. The check also never scored roads.
- **Towns or roads? (`v9-*`, 4,000 each):** towns only 65.3% vs 3 Hard, 45.2% vs 3 v3.15 = all of op1's gain and loss. Roads only 69.6% / 40.3% = v4.0. Opening roads are not worth more work.
- **SECOND AUDIT (12-25): `adjust`.** It overrules the order of steps 5-7 above.
  - *Main point:* the opening loss was only ever proven under v3-type play (loss map, `suj` and op1's games all use it). "The opening loss is real" was overclaimed. Its numbers: opening roads offline 0.0 +-0.9; op1 takes less wood and brick; half of its training towns were random, so first towns were judged beside random ones.
  - *Accepted, launched 12-25 ~2:20 am:*
    1. **Re-judge first towns with v4 play:** `rejudge-run/r1` (`tools/v4/rejudge.js`, 83 stored first towns, 120 playouts each at `b60`; v4.0's town, the v3 playouts' two best, op1's pick). **If the best town's upper bound is under +3 win points, drop the opening.**
    2. **Value-net pilot on mostly new games:** `net-run/v5p` (50,000 games, seed 9301; with v4b's 16,000 more than half of the data, `--minfresh 0.5`). Nets `v5f2`, `v5f5` = v4aq2 trained on (`--init`), search value share 0.2 / 0.5; `v5s2` = from scratch. 60% of the games have exactly one odd setup pick with normal play after it, and that position is kept (`--one`). It starts `v10-<net>-v40` (seed 413) and `v10-<net>-hard` (seed 500) itself. **Pass: lower bound above 25% vs 3 v4.0 and no proven loss vs Hard; confirm the best of three on a new seed.** Then more games.
    3. **Lone challengers vs 3 v4.0:** `arena-run/x1-*` (aggressive, trader, builder, cautious, grudge, notrade, hardsetup, b360; 2,000 each, seed 412). Confirm the best on a new seed. The trained attacker comes after this.
       **Result (12-25, 2,000 games each, 95% about +-1.9):** grudge 26.9 (25.0-28.9), cautious 26.2, notrade 25.8, aggressive 24.3, b360 24.1, trader 24.0, hardsetup 23.5, builder 23.2. None is clearly above 25%; the top of eight tries is expected near 26.4 by luck alone. Confirming grudge: `arena-run/x2-grudge` (8,000 games, seed 414). All eight are variants of Expert itself, so this says little about a truly different player.
  - **RE-JUDGE RESULT (12-25, `rejudge-run/r1`, 83 first towns, 120 playouts at `b60`): the opening loss is real under v4 play.** Win points against v4.0's town:
    | Town | v4 play (95%) | v3 play (loss map) |
    |---|---|---|
    | The v3 playouts' best | **+4.9 (2.0-7.9)** | +9.2 (biased: picked on these numbers) |
    | Their second best | -0.3 (-3.0-2.4) | +2.0 |
    | op1's pick | **+3.7 (1.5-6.0)** | +5.5 |
    | Best of these, split halves | **+7.7 (5.4-9.9)** | |

    Above the +3 bar, so the opening stays on the list. *Limits:* self-play tables only, all seats at 60 lines, first towns only.
  - **Mismatch to explain:** op1's first town is worth +3.7 when v4.0 picks the second one, yet all of op1 gained only +0.8 vs 3 v4.0. *Guess:* its second town costs that back. Test: `openfirst` (op1 picks the first town only), `arena-run/x3-openfirst-v40` (8,000 games, seed 415) and `-hard` (4,000, seed 500). Pass: lower bound above 25% vs 3 v4.0 and no proven loss against 70.0% vs Hard.
  - **RESULTS read 12-26 (all runs had finished by 12-25 ~6 am; the laptop side only woke at noon on 12-26):**
    | Candidate | vs 3 v4.0 (fair 25%) | vs 3 Hard, seed 500 (v4.0: 70.0%, 68.6-71.4) | Verdict |
    |---|---|---|---|
    | `v5f5` (v4aq2 trained on, search share 0.5) | **26.5% (25.2-27.9)** | **71.1% (69.7-72.5)** | passes; confirming on seed 416 (`x4-v5f5-v40`, 8,000) |
    | `v5f2` (the same, 0.2) | 26.6% (25.3-28.0) | 69.5% (68.0-70.9) | passes |
    | `v5s2` (from scratch) | 22.4% (21.1-23.7) | 63.9% (62.4-65.4) | much worse: 1.5M records are too few to start from nothing |
    | `op1/openfirst` (first town only) | 26.6% (25.6-27.5), 8,000 games | **66.1% (64.6-67.6), worse** | fails the Hard veto |

    The v5 nets: 4,000 games each vs v4.0, seed 413. `openfirst` beats v4.0 but a little less than its +3.7 re-judge score suggested, and the loss vs Hard comes from the first town too.
  - **Grudge did not hold up:** 25.5% (24.5-26.4), 8,000 games, seed 414. No lone variant of Expert beats three v4.0s.
  - *Also done:* reports name the opening net in the tag and keep the winner of every game (`raw.who`), so runs on one seed can be compared game by game. Finished training runs chain to their arenas.
  - *How to weigh opponents:* vs 3 v4.0 is the headline, Hard is a veto (a different style), v3.15 is only a quick screen for play changes, never for openings. `opencheck.js` is a smoke test, not a pass.
  - *Next audit:* when 1 and 2 have results, before any larger training run.
- **THIRD AUDIT (12-26): adjust. This is now the order of work.** The results reproduce. Only seed 416 counts as proof for `v5f5` (it was picked on 413). About 92% of its validation gain sits on setup positions the net is never asked about; the core mid-game gain is 0.001 +-0.006. `op1`'s towns have 45% fewer wood pips and 31% fewer brick than v4.0's: the *reasoned* cause of its loss vs Hard. Keep `op1` blocked and don't use `v5f5` as an opening net.
  1. **LAUNCHED 12-26: `net-run/v6`**, 100,000 games, seed 9401, half the seats `v5f5`; trained on from `v5f5` as `v6n` (no old data) and `v6o` (8% of it). Chains by itself to `y1-<net>-v5f5` (4,000, seed 417) and `y1-<net>-hard` (4,000, seed 500).
  2. Scoreboard fixed (commit 01419c1): early stopping on normal mid-game positions of new games; the report has `byStage` and `coreGain`.
  3. **LAUNCHED 12-26: `rejudge-run/r2-hard`**: the same 83 first towns with Hard in the other three seats. If op1's town loses there, retrain it on mixed opponents; if not, the cause comes later in the game.
  4. Then a **trained attacker**, before any third value round: from `v5f5`, train only the attacker's seat against three frozen Experts (25,000 games, then 4,000 arena games).
  - *Bars for a new net:* lower bound above 25% vs 3 of its parent on a fresh seed, 8,000 games; no proven loss vs 3 Hard; no proven rise in lone Hard's share vs 3 of it (v4.0: 10.95%). *Flat rule:* under 1.5 points over the parent, or under 28% vs 3 v4.0, ends the value-net rounds.
  - *`v5f5` ships as v4.1* if `x4` (seed 416) clears 25% and the full gates pass on seed 600, plus 8 and 13 points vs v4.0. If it misses, no extra games: it stays a teacher only.
  - **RESULT `x4` (12-26): `v5f5` 26.1% (25.1-27.0)** vs 3 v4.0, 8,000 games, seed 416: passes, narrowly. Full gates launched: `v4-v41-*`, seed 600. A gain of about 1.1 points is under the flat rule's 1.5: if `v6` gains as little over `v5f5`, value-net rounds stop.
  - **RESULT `rejudge-run/r2-hard` (12-26): the best town depends on who you play.** Same 83 first towns, 120 playouts, Hard in the other seats, win points against v4.0's town: v3best -5.0 (-8.7 to -1.4), v3second -9.0 (-12.8 to -5.2), op1's town -2.1 (-5.0 to 0.8); against Experts the first and last were +4.9 and +3.7. `rejudge-mix.js` (pick on one half, score on the other):
    | Town picked by | gain vs Expert | gain vs Hard |
    |---|---|---|
    | games vs Expert | 7.7 (5.4-9.9) | -1.2 (-4.3 to 1.9) |
    | games vs Hard | 4.0 (2.0-6.0) | 4.9 (2.8-6.9) |
    | both, equally | **6.4 (4.1-8.6)** | **3.8 (1.6-6.0)** |

    So a town that is better against both usually exists, and self-play alone can't find it. **LAUNCHED: `net-run/op2`** (800,000 games, seed 9501): one fast Expert against Hard (80%), Expert v1 and the trade spammer, keeping only the Expert's four setup picks (`--rival`), together with op1's 4.1M self-play positions. `op2` from scratch, `op2i` from op1. Chains to `y2-<net>-v40` (seed 418) and `y2-<net>-hard` (seed 500), 4,000 each. Pass: lower bound above 25% and no proven loss vs Hard (70.0%, 68.6-71.4).
  - **FULL GATES for v4.1 (`v4-v41-*`, seed 600, 12-26): all pass.** v4.0's gate numbers are from seed 500.
    | Gate | v4.1 (95%) | v4.0 |
    |---|---|---|
    | vs 3 v4.0, 10 points (seed 416, 8,000) | **26.1% (25.1-27.0)** | 25 |
    | vs 3 v4.0, **8 points** (4,000) | **57.3% (55.8-58.9)** | 25 |
    | vs 3 v4.0, **13 points** (4,000) | **60.9% (59.4-62.4)** | 25 |
    | vs 3 v3.15 (8,000) | 40.3% (39.2-41.4) | 40.3% |
    | vs 3 v3.10 (4,000) | 42.4% (40.9-43.9) | 41.7% |
    | vs 3 Hard (4,000) | 70.0% (68.6-71.4) | 70.0% |
    | 3 players, vs 2 Hard (3,000) | 70.9% (69.2-72.5) | 71.0% |
    | friendly robber, vs 3 Hard (2,000) | 69.5% (67.4-71.4) | 68.0% |
    | 1 Hard vs 3 (Hard's share, 2,000) | 10.8% (9.5-12.2) | 10.9% |
    | spammer / robber-hater / hoarder vs 3 (their share) | 6.8 / 8.9 / 2.8% | 7.8 / 9.3 / 2.8% |

    The big gain is at other points to win: v4.0's net didn't cover those tables, so it fell back to an old search there. At 10 points v4.1 is about 1 point better than v4.0 and the same against everyone else. Speed, WebKit 393 px on the laptop: p95 147 ms in a game, 186 ms on the speed page.
  - **From now on `b180` in the arena is v4.1; v4.0 = `b180/wv40`** (net saved as `p3work/nets/v40-w.js`). Runs launched before the ship (`v6`, `op2`) use their own branch, where `b180` is still v4.0.
  - **`v6` trained (12-26):** `v6n` and `v6o` gain 0.0036 +-0.0013 and 0.0035 +-0.0011 log loss over v4.1's net on normal mid-game positions (7,935 held-out games), the first proven gain there. Arenas `y1-*` queued.
  - **RESULT `y1` (12-26, 4,000 games each): flat. Value-net rounds stop here** (flat rule: neither reaches +1.5 over v4.1). vs 3 v4.1 (seed 417): `v6n` 24.2% (22.9-25.6), `v6o` 24.4% (23.1-25.8). vs 3 Hard: 70.1% and 71.2% (v4.1: 70.0%). A proven but tiny gain in judging mid-game positions gave no wins. No fresh-seed run for either. Next: read `y2-*`, audit both results together, then the trained attacker.
  - **RESULT `y2` (12-26, 4,000 games each): both opening nets fail the Hard veto.** vs 3 v4.0 (seed 418): `op2` **29.6% (28.2-31.0)**, `op2i` 28.4% (27.1-29.9). vs 3 Hard (seed 500, v4.0: 70.0%, 68.6-71.4): `op2` 66.7% (65.2-68.2), `op2i` 66.3% (64.8-67.7). So mixing opponents into the training data did not fix the loss against Hard, although 80% of the new games were against Hard. Cause not known. Neither goes on the site. Fourth audit asked for on `y1` + `y2`.
- **FOURTH AUDIT (12-26): adjust. This is now the order of work.** Results are sound; paired game by game on seed 500 the Hard loss is real (`op2` -3.8 +-1.7, `op2i` -4.2 +-1.7). *Measured:* 56% of the training positions were op1's old self-play and only about 23% came from tables with three Hards (computed from the config); about half of the rivals' towns were random; the net can't see who it plays. On the 83 judged towns `op2` is +5.5 +-2.5 vs Expert, -1.2 +-2.8 vs Hard. The +6.4/+3.8 above is a ceiling, not a forecast.
  - **Rule change, made after a failure, so the bars are fixed here BEFORE the runs:** "one candidate vs 3 Hards" is not the goal. The goal is one challenger against three Experts. The veto becomes: no proven rise in any lone challenger's share. Still needed vs 3 Hard: a clear win. Known price: about 3-4 points fewer wins against three Hards; say so to Tim before any ship.
  1. **`op2` on v4.1 at the real table** (`z1-*`; seeds 701 and 702, never used). `z1-op2-v41`: `b180/oop2` vs 3 v4.1, 8,000 games. Then 4,000 each, all on seed 702: lone Hard, v3.15 and v4.1 vs 3 `op2` (`z1-hard-op2`, `z1-v315-op2`, `z1-v41-op2`), and lone Hard and v3.15 vs 3 v4.1 (`z1-hard-v41`, `z1-v315-v41`).
     *Pass:* lower bound above 26.5% vs v4.1, no proven rise in Hard's or v3.15's share, lone v4.1's upper bound under 25%. Then full gates and ship. *Stop:* any miss drops `op2`; at most one retrain (no op1 data, all-Hard and all-Expert tables half each, rivals' towns not random), screened on the 83 towns before any arena.
     **RESULT `z1` (12-26): every bar passed.** `op2` on v4.1 vs 3 v4.1: **28.0% (27.0-29.0)**, 8,000 games. Lone challengers, 4,000 games each, seed 702:
     | Challenger | vs 3 v4.1 | vs 3 with `op2` |
     |---|---|---|
     | Hard | 11.1% (10.2-12.1) | 10.2% (9.3-11.2) |
     | v3.15 | 18.3% (17.1-19.5) | 16.9% (15.7-18.0) |
     | v4.1 | 25 (equal) | 23.3% (22.0-24.6) |

     Full gates launched: `gates.ps1 -Knobs b180/oop2 -Nets op2 -Parent b180 -Tag v42 -Seed 800`. If they pass: ships as v4.2 (`add-open.js`).
     **RESULT (12-27): all 11 gates passed, ships as v4.2.** 3 Hard 67.5% (66.0-68.9); 3 players 66.6% (64.9-68.2); friendly 66.7% (64.6-68.7); v3.15 46.0% (44.9-47.1); v3.10 48.1% (46.6-49.7); 8 points 27.9% (26.5-29.3); 13 points 28.6% (27.2-30.0); lone Hard 9.8%; bots 7.0, 8.8, 2.1%. Table: `docs/ai-strength.md`. Next: audit, then step 2.
     *Bars, fixed now:* vs 3 Hard, 3 players and friendly robber = lower bound above 50% (about 66% expected); vs 3 v3.15 lower bound above 38%; vs 3 v3.10 above 38%; lone Hard and the three trick bots each under 15%; 8 and 13 points: lower bound vs 3 v4.1 not under 23.5%.
  2. **Trained attacker** against whichever version wins step 1. Control first: the same recipe must beat 3 v4.0, where `op2` shows a hole exists; it learns setup picks too. Hole = lower bound above 25% on a fresh seed, 8,000 games: fix once, retest. Done = the control works and the attacker's upper bound is under 27%. Control fails twice = drop it and report "not tested".
  3. Tim's own games alongside, blocking nothing (10 can't settle it; about 4 wins or fewer in 40 would). After 1 and 2: done.
  - *Stopped:* value-net rounds, opening nets on blended data, arenas before the 83-town check, seed 500, trusting `opencheck.js`. *Idea parked:* removing dice luck from results (AIVAT); keep only if it at least halves the variance on replayed games.
  - *Next audit:* after step 1, before the attacker trains.
  - *Next audit:* after `v6`'s fresh-seed result or the attacker's first result.
- **FIFTH AUDIT (12-27, after v4.2): adjust. Shipping v4.2 was right; the attacker as planned was not.** All 17 reports recomputed and equal to the notes. *Corrections:* "lone Hard does worse against v4.2" is not proven (-0.9 +-1.4); the price was understated: at 3 players vs Hard it fell from 70.9% to 66.6% (-4.3 +-2.3), and v4.2 was never played against v4.1 there. *Why not the attacker as planned:* started from `v5f5` it passes its control having learned nothing (that net already scores 26.1% vs 3 v4.0); its games would repeat `v6`; it shares Hard's move list, so it has the same blind spots. **This replaces the fourth audit's step 2. Order of work, bars fixed before the runs:**
  1. **3 players** (`arena-run/v42-3p-noopen`, launched 12-27): `b180` vs 2 `b180/noopen`, 8,000 games, seed 901. Upper bound under 33.3% = the opening net goes off at 3 players; otherwise it stays. **RESULT (12-27): 35.6% (34.6-36.7), 8,001 games, even = 33.3%. It stays, and it is a clear gain at 3 players too.**
  2. **Wide loss map** (`tools/v4/widemap.js`, seed 1000, 120 games x 5 = 600 build decisions): 5 random legal plans outside the shortlist, the best picked by 120 fast playouts, then rejudged against Expert's move by 120 new `b60` playouts, only where it looked better (else it counts as 0; this is a small change from the audit's wording: it measures what a wider list could really win). *Bars:* lower bound above 0 = widen the list, then 8,000 games vs 3 v4.2 (seed 1001, lower bound above 25%). Upper bound under +0.5 win points = builds closed. Else "unclear". Control: `--own end` (an Expert that always passes) must show a clear gain.
     **RESULT `w1` (12-27, 120 games, 600 decisions): builds closed.** The best outsider scored **-1.02 (-1.39 to -0.64)** win points against Expert's move, upper bound under +0.5. Where the fast playouts liked an outsider better (198 decisions) it was -3.08 (-4.16 to -2.00). **The control only just missed its own bar:** `--own end` 1.88 (-0.14 to 3.89), 24 games, 120 decisions; the right direction, but not a proven gain, so the tool's power is only partly shown. No list widening.
  3. **Attacker, only after 2, redesigned:** starts identical to its victim (control: v4.0's net, no opening net), plays random odd moves in the mid-game, 100,000+ games a round, two rounds, same bars as before. Control fails = report "not tested".
  4. Chain gates on GitHub (v4.2's took 7.3 h, about 5.6 h of it with nothing running).
  - *"v4 is done" will mean:* no computer we built beats three v4.2s and no single better build move was found. Not covered: people, plans over several turns, odd trade offers, Road Building placement, 5-6 players, a real iPhone.
  - *Next audit:* when the wide loss map reports.
- **SIXTH AUDIT (12-27, after `w1`): adjust. This is now the order of work.** Tim the same day: "I really want you to keep working on improveing the catan expert as much as you possibly can ... keep working until you really feel there's nothing to improve anymore." So "v4 is done" no longer ends it.
  - *On `w1`:* sound, but say it narrowly: "widening the list with this picker doesn't pay" (clustered by game -1.02 +-0.38). The control missed on size, not direction. No rerun.
  - *Correction:* **7.7 was v4.0's opening loss, not v4.2's.** Rescored on the 83 towns, `op2` leaves 2.2 +-1.8 against the best judged town (75 towns). A perfect next opening net is worth about 1-2 points.
  - *Trap found:* `b60/oop2` with a missing net file silently plays v4.1's opening; plain `b60` already is v4.2. Without `--vps` an opening net is marked "10 points only" and switches off at 8 and 13. GitHub plays 4.5 s a game at `b60` (laptop timings mislead).
  1. **5-6 player net, the next big build.** Expert there is not proven better than Hard: 18.0% (15.1-21.3), even is 16.7%. Sizes read from the board (30 tiles, 80 corners, 109 edges) so expansions can reuse it. Pilot on about 400,000 fast games, then one round with the v4 search. *Pilot stop:* no better than Hard's formula on held-out games, or under 22% vs 5 Hard. *Ship:* 6 players vs 5 Hard, 4,000 games, lower bound above 25%; 5 players vs 4 Hard, lower bound above 30%; lone old Expert vs 5 new, upper bound under 16.7%; phone p95 under 1.5 s.
  2. **Opening check** (`tools/v4/towncheck.js`): 120 new first towns from v4.2 self-play, `op2`'s top 4, 120 `b60` playouts each, split halves. *Train `op3` only if* the loss is at least 3 with a lower bound above 1.5; else the opening is closed. Config if it passes: games 100000, jobs 20, seed 9601, p3 0.2, vps 0.1, setup 1, one 1, open 0, epochs 8; league `js/expert.js:expert:b60@9,tests/hard-2026-12.js:hard@1`; `op3` = `--init nets/op2-w.js --lr 3e-4 --fresh 9601`, `op3q` = the same + `--qmix 0.5`. Needs: keep only Expert seats' picks; the odd pick always a town; for `op3q` the seat's own search value from about its 6th turn; held-out gain on towns with an interval. *Bars:* held-out town gain above 0; better than `op2` on the 120 towns; best variant vs 3 v4.2 at least 26.5% with lower bound above 25% (8,000 games, seed 1101); no proven rise for lone Hard or v3.15; full gates. One try, no `op4`.
  3. **Offer-mining attacker:** v4.2 that picks its 3 offers a turn by simulating Expert's answer, 8,000 games vs 3 v4.2. *Hole:* lower bound above 25%; then more lines or a margin on accepting (it accepts at a 0.2-point gain judged on 36 lines).
  4. **Expert for expansions**, one at a time, reusing 1. *Bar:* lower bound above 35% vs 3 of its Hard.
  5. Redesigned attacker, fifth audit's bars. 6. Playouts on the device: rejected (`su3`-`su25` flat or worse).
  - **Item 2's result (12-27, run 52105487417, `lossmap-run/t1`): passed, 3.99 win points lost (2.57-5.42)** on 120 towns, 57,600 games; seats 3.3 / 4.2 / 5.5 / 3.0. The net's own ranking is right on average (its 2nd, 3rd and 4th choice are 2.3, 4.2 and 4.3 worse; it said 2.4, 4.3, 5.7), so the loss sits in single boards. `net-run/op3` launched (run 52114271953, branch `op3`: options `--oddtown`, `--xonly`, `--qturn`, and `townGain` in the net's .json).
  - **`op3` result (12-27): misses its bars, not shipped.** 99,948 games, 1,366,012 records. Held-out town gain passed: +0.0141 +-0.0019 (`op3`), +0.0139 +-0.0016 (`op3q`). On the 120 `t1` towns no better than `op2`: +0.14 (-0.91 to 1.19) and -0.10 (-1.06 to 0.87); same town on 90 and 93 boards. Against 3 v4.2, 8,000 games each, seed 1101: `op3` **26.3% (25.3-27.3)**, `op3q` 26.1% (25.2-27.1); the bar was at least 26.5%. Two variants were tried on the same boards, so the better one flatters itself a little. Both lower bounds are above 25%, so a real gain of about 1 point is likely, just under what was asked for beforehand.
- **SEVENTH AUDIT (12-27, after `op3`): adjust. This is now the order of work.** `op3` stays dropped. Cause of the first-town loss: the pick is judged with nobody's later picks guessed. On the 120 `t1` towns, guessing the replies as `op2` and asking the value net correlates 0.60 with the truth (`op2` alone 0.28; Hard's replies 0.27). Part of that is predicting clones; on the older 83 towns it was +0.3 +-1.3 at Expert tables, +3.5 +-2.3 at Hard tables.
  1. **Finished-setup opening = knob `fin`** (`openMove` in `js/expert.js`: `op2`'s top 4, `op2` finishes the setup for every seat, the value net judges; first town only). Built 12-27; `t1` towns **+2.36 (1.10-3.63)**, other town on 66 of 120. *Bars:* `fin1-v42` (vs 3 v4.2, 8,000, seed 1201) lower bound above 25.5%; `fin1-lone` (lone v4.2 vs 3 of it) upper bound under 25%; `fin1-hard` no proven loss to `fin1-hard0`; no proven rise for lone Hard or v3.15; phone p95 under 1.5 s; then full gates. *Any miss closes it*; then the last opening run is `op3` alone, 16,000 games, seed 1103, lower bound above 25%.
  2. **Offer-mining attacker**, using only what a seat can see: 8,000 games vs 3 v4.2. Lower bound above 25% = hole; upper bound under 26.5% = closed; both = small hole, fix only if cheap; neither = one fresh 8,000. Fix once: attacker's upper bound under 26.5% and the fixed Expert vs 3 v4.2 not proven worse.
  3. **Ship 5-6 players** when its runs pass (also lone Hard and the trick bots against 5 new ones). Round 2 is no proven gain (16.5 and 17.9, even 16.7); `br2b` only if the queued runs hold, else `br1s`. No round 3.
  4. **Islands computer** with shared weights (`--flat 0`): lower bound above 35% vs 3 of its Hard.
  5. **Cities and Knights:** stop when a round's lower bound isn't above 25% against its parent; then the trick bots.
  6. Redesigned attacker last. *Judge opening ideas by the correlation within a board on `t1`, not by held-out gain.* Ship runs go before training in the 20-job queue. *Next audit:* after `fin1`.
  - *Side test:* AIVAT-style luck removal on stored games, keep if the variance halves. *Next audit:* the 5-6 pilot's first arena result, or before `op3` ships.
- **EIGHTH AUDIT (12-27, after `fin1` and `mine1`): adjust. This is now the order of work.** 5-6 players shipped (main 2e6ccc6).
  - *Results:* `fin1-v42` 27.1% (26.1-28.1), `fin1-lone` 24.8% (23.8-25.7) missed its bar, `fin1-hard` 67.6 against 67.9. `mine1-v42` 28.1% (27.2-29.1). `tradecheck` (branch `miner`, 32 games, real cards): the miner closes 3.78 deals a game, offerer +0.86, accepter +1.28, the other two -2.15; v4.2 about 1 per seat. So it offers better; 10% of yeses flip with more lines. About 1.9 of its 3.3 points come from better offers and 1.4 from dropping `netPick`'s cancel (optimistic, same judge as both players).
  - **`fin` is closed**, no rerun (the bar had 99% power for a mirrored effect). Last opening runs: `op3` vs 3 v4.2, 16,000 games, seed 1103, lower bound above 25%; and lone v4.2 vs 3 `op3`, 8,000, seed 1104, upper bound under 25%. A miss on either closes openings.
  - **Knobs:** `pick` = drop only the "partner gains more" cancel. `ofr` = `pick` + the miner's offer search, at most 2 a turn, no repeats, only 1:1, 2:1, 1:2. `ans` = a yes is checked on 108 fresh lines and needs at least 0.5 points gained.
  - **Screens, seed 1601, 8,000 each:** `ofr` vs 3 v4.2 lower bound above 25.5; `pick` vs 3 v4.2 lower above 25; `mine` vs 3 `ans` upper under 26.5; `ans` vs 3 v4.2 upper not under 25. Candidate `ofr`, or `pick` if `ofr` isn't provably better (paired by game); both miss = dropped. `ans` joins only if both its bars pass.
  - **Winner:** lone v4.2 vs 3 new (8,000, seed 1602) upper under 25; `mine` vs 3 new (16,000, seed 1602) upper under 26.5; new and v4.2 vs 3 Hard (4,000 each, 1603) paired difference lower above -2.5; new and v4.2 vs 3 `notrade` (4,000 each, 1604) paired lower above -2; lone `notrade` vs 3 new (8,000, 1604) upper under 25; full gates seed 1700. Only the miner table misses = may ship, hole stays open, `ans` gets one try on top. `notrade` misses = one retry with the yes-chance averaged between Expert's rule and Hard's formula. Time offer turns separately on the slowed phone page (p95 under 1.5 s) before the gates.
  - Cities and Knights: stop training, keep `w128`, trick bots, ship. Then Islands, then the redesigned attacker. No more trade checks scored by the same net. *Next audit:* when the four screens are in.
- **NINTH AUDIT (12-28, after the outside match and the four screens): STOP AND RETHINK. This is now the order of work.** Good Settler (GS) beats v4.2: lone Expert vs 3 GS 10.6% (9.3-12.0), lone GS vs 3 Expert 39.0% (36.9-41.2); no player trades 16.5% and 35.5%. Setup and all tables: `docs/outside-match-plan.md` on `outside-match`. The audit rechecked it from the raw files: intervals per board hold, no seat effect, no sign of a harbour effect.
  - *Screens (seed 1601, 8,000 each vs 3 v4.2):* `ofr` 27.3% (26.3-28.3) passed; `pick` 25.6% (24.7-26.6) and `mine` vs 3 `ans` 27.4% (26.4-28.3) missed; `ans` 25.0%. `ofr` minus `pick` paired +1.68 (0.52-2.83). `ofr` offer turns: p95 1,266 ms processor time (v4.2 172), laptop at 100%.
  - *Lesson:* games against our own family measured the family. "vs 3 v4.2" and "vs 3 Hard" are regression checks from now on; the bar for strength is a table with GS. "Closed" verdicts judged only by our own family count for less.
  - *GS facts:* code and weights Apache-2.0 (README and NOTICE say so for both; engine parts MIT from fastCatan), no limit on play data or distillation found; 4,558,735 parameters, 18 MB, about 4.6 MB at 8 bits (calculated); training method private.
  - **Step 1, diagnosis (one round, no hand-made fix per part).** Seed 1200, 2,000 games an arm, paired with A and B, all against 3 GS. Part swaps both ways (opening; trades; robber and discards; build, buy and bank), lone v3.15, v4.0 and `ofr`, three trick bots and `mine`, and table B on our harbours. A part matters if both directions are clear of zero and average at least 3 points. A hole = lower bound above 25%. Confirm on seed 1201.
  - **Step 2, GS in the browser (branch `gs-web`, in parallel).** Same top move as the original on at least 99.5% of 5,000 positions; one browser copy vs 3 originals, 4,000 games, seed 1210, lower bound above 23%; p95 under 1 s in WebKit at 393 px, 4x slowed. Still too slow after 8-bit weights and one speed pass = distill a smaller net. Only for 4 players at 10 points; v4.2 stays everywhere else.
  - **Step 3a, search on top of GS (no training):** its top 4 moves judged by its own value over sampled dice and hidden cards, at most 40 net calls (reshuffle hidden cards first: `Game.copy()` carries the real ones). One vs 3 GS, 4,000 games, seed 1220, lower bound above 25.5; a miss closes it. **3b, training pilot** with their `finetune.py` against a pool of GS, v4.2, `mine` and Hard: measure games an hour first, at most two rounds of 16 jobs x 5 h; one vs 3 GS, 8,000 games: go on at 27% or more with the lower bound above 25, otherwise stop.
  - **Stopped:** `ofr` speed work and its gates (knob kept), `ans`, the `op3` checks, Catanatron side runs CC and CD (CA and CB stay, after step 1).
  - **Rule until Tim has heard it plainly:** GS code and weights run on GitHub runners only and don't go into our repo or on the site. Shipping it means the new Expert is built on somebody else's model, with their license and credit. *Next audit:* step 1 and the browser speed test are in, before any training.
- **TENTH AUDIT (12-28, after steps 1 and 2): adjust. This is now the order of work.** Results recomputed and sound: diagnosis on both seeds (building, buying, bank and cards 8.2 / 8.9 points; player trades 3.3 / 4.4; opening 3.35 / 2.7, real when pooled but under the bar; robber nothing), browser GS equal to the original and fast (`docs/gs-web-plan.md` on `gs-web`), 36.5% (35.0-38.0) vs 3 v4.2 on OUR harbours. GS should replace v4.2 at 4 players and 10 points after the safety run and **Tim's yes**; v4.2 stays everywhere else.
  - **A. Safety run on our harbours** (holes were only looked for on theirs): v4.2, `mine`, `ofr` and the three trick bots, each alone vs 3 GS, 2,000 games each, every upper bound under 25%.
  - **B. Step 3a, search on GS (running).** Report it at 10 and at 40 net calls: 40 calls is probably 1.5-2 s on a slow phone (reasoned). If only 40 works, it is a teacher and not a product.
  - **C. What GS doesn't know:** board turns that share 3 of 9 harbours (the one in use shares 0), at most two, 4,000 games each, seed 1211, paired with the 36.5%, a clear gain repeated on a fresh seed. 8 and 13 points: shift the points it sees, 2,000 games vs 3 v4.2, lower bound above 25%. 3 players: empty fourth seat, 2,000 vs 2 v4.2, lower bound above 33.3%. A miss keeps v4.2 there. 5-6 players keep `br2b`; later a net for any board with GS as teacher.
  - **D. Training.** If 3a passes: teach GS the search's choices, about 2 million labelled decisions on our harbours, hidden cards reshuffled; student without search vs 3 GS, 8,000 games, seed 1240, lower bound above 25% and at least half of 3a's gain; one round. Otherwise or alongside, after 3a: PPO pilot on our harbours (fair deck, online rules, value head first, 12 jobs x 5 h); stop under 800 games an hour per job or with an upper bound under 26% at 4,000 games; bar 27% with the lower bound above 25% vs 3 untuned, 8,000 games, seed 1230. The auditor puts clearing it below even odds. No exploiter pool.
  - **E. Page work while Tim decides:** each GS seat's memory in the saved game, every offer shown to every GS seat, v4.2 replayable, license and credit.
  - *Next audit:* 3a and the safety run are in.
- Not built yet: 5-6 players (needs shared weights per tile and corner), trade style and hand limit (no such rules in the engine yet, nothing to feed in).

## Decided by Tim
- 2026-12-14 · Goal: "virtually as good as you can reasonably get them, and being nearly impossible to have a winning record against in the long run, no matter the human." In 4 players that means a human stays under a 25% share.
- 2026-12-15 · Experts never gang up on the human. $0. Free Actions.
- 2026-12-23 · Rule flexibility matters, for rules we have and rules we add later.

## The answer (one sentence)
Replace the simplified future Expert imagines with a real look-ahead that plays the actual rules forward (real dice, sevens, robber), check cheaply that it can beat the dice noise, prove that it wins, and only then retrain, with the rules given to the network as inputs.

**Would a second of thinking help?** With today's search, no sign of it: 32 to 64 lines was flat. With a real look-ahead, unknown; step 1 below measures whether it can.

## Deciding constraint: noise per second
Dice swing a position far more than one good move does. *Reasoned (reviewer):* telling two moves 1 point apart needs ~100 paired lines each, if the paired spread is about 5 points. For 5 candidates in 1 s that is ~2 ms a line. Playing a round with Hard as the move-picker costs ~41 ms (from 1.34 games/s), about 5 lines per candidate: far too few. Today's simplified line costs ~1.3 ms. So a **fast move-picker** is essential, and the idea stands or falls on two numbers nobody has measured: the paired spread and the lines per second.

## What the evidence says
**What v3.15 does today** (read in the code 12-23; counts *measured* over 18 four-Expert games, laptop, small sample)
1. **The look-ahead is one simplified round** (`cheapTurn` / `playLineNet`, `js/expert.js`). No dice are rolled and no sevens happen (the formula only charges for holding over 7 cards). Opponents build a city, town or card they can afford; they never build roads, play cards, trade or move the robber.
2. **It counts too little income.** Each seat gets the average of *one* roll. The network judges the moment before my next roll, so in 4 players the right count is *three* rolls. Effect on strength: never tested.
3. **More of this search has stopped helping.** Budget 8 to 32 gained (26.9%, shipped as v3.2); 32 to 64 was flat (25.3%, 24.0-26.7). Extra lines only re-deal hidden hands into the same simplified round. This says nothing about a deeper look-ahead.
4. **Half of each build decision is still Hard's hand-written formula** (`NET: 0.5`). A 75% network share (23.8%, 21.5-26.3) and the network in the robber (24.2%, 21.8-26.7) were tried once, 1,200 games each, with the v3.0 network. Both inconclusive, never retried with the 13 newer networks.
5. **It looks at the top 5 plans by Hard's formula, plus ending the turn.** One build per plan. A good move Hard ranks 6th is never examined.
6. **Several decisions use fixed rules.** It always plays a knight before rolling if it can. Discards and Road Building placement are Hard's rules.
7. **It uses little of its time.** 0.23% of decisions took over 100 ms; searched ones averaged 42 ms. Ship limit 1.5 s; page cut-off 2.5 s.
8. **Self-play gains did not stack:** v3.15 vs 3 v3.10 = 26.3% (24.98-27.71).

*Reasoned from these:* self-play opponents share the same formula, move list and simplified future, so a mistake they all make is rarely punished.

**Outside evidence**
- KataGo (Go) trains one network on randomized rules, with the settings as inputs. *Documented.* We found no figure for what that costs in strength.
- Jones 2021 (Hex): search time and training compute can substitute for each other. *Documented*, for a two-player game without dice.
- Deep Catan: plain tree search with 10,000 simulations was still easy to beat; doubling its rollouts won 28-35% (200 games each, so rough). *Documented.*
- The "27% to 49% with 10x the simulations" figure in the older plan could not be confirmed on 12-23. Don't lean on it.
- We found no published Catan computer that beats expert humans.

## Is flexible weaker?
Not much, *reasoned*. **The network judges positions, it doesn't memorize moves, and the search plays whatever the engine allows.** What is inflexible is the hand-written part: move lists, the move-picker, a few hard-coded numbers (the 7-card limit sits in the engine, `ai.js` and `expert.js`) and a network tied to 19 tiles.

**Our own evidence:** friendly robber is already an input and in the training mix, and v3.15 wins 55.9% vs 3 Hard with it on, against 54.0% without.

| Kind of change | Example | What it needs | Cost to base strength |
|---|---|---|---|
| **Rule switch, same board** | Ask-and-offer trading, 8 or 13 points, hand limit | Engine change, any new move added to the search, the rule as an input, one training mix with rules varied | Expected small, **untested** |
| **More players, bigger board** | 5-6 players | A network that reads each tile and corner the same way wherever it is | One redesign, **untested** |
| **Expansion** | Ships and islands; cities with knights and commodities | New engine rules, inputs, moves, and its own training. Pipeline, tests and search frame carry over | None: it gets its own copy. Starting from the base network should help, **untested** |

Today `covers()` allows only 3-4 players, base board, 10 points. Everything else falls back to v1's formula: 6 players 17.5% (fair 16.7%), 8 points 26.8%, 13 points 30.6% (fair 25%). Those tables have the most room to improve.

**Ask-and-offer trading** ("I want wheat", others name a price, you pick one or none): the engine only has fixed offers (`offer` / `answer` / `deal`), so it needs an ask, bids and a pick. The network already scores a swap from both sides, so Expert could play it before retraining. Whether it speeds games up is something to measure.

## Options
| Option | What it is | How it fails |
|---|---|---|
| A | **Real look-ahead** with real dice, judged by the network at the end | Too noisy or too slow |
| B | **Loss map**: how much win chance each kind of decision throws away, checked by A at 5 s | Needs A first; shares some blind spots |
| C | **Switch tests** that already exist: more network (`nb75`), network robber (`netrob`), plus corrected income | No gain |
| D | **Rules as inputs + position-independent network** | Costs base strength or speed |
| E | **Teach the network from A's answers** | Only works if A is clearly stronger |
| F | More self-play as before | Already flat |

## Recommendation (ranked)
1. If only one thing is built, build **A**, after its cheap feasibility check.
2. **C runs alongside**: the switches exist, so it is nearly free.
3. **B after A**, then **D + E in one retrain**.
4. **F stays off** unless the search gets clearly stronger.

## Phases (each has a stop)
**0. Cheap checks (cap 15 job-hours).**
- *Feasibility:* a throwaway prototype on ~300 real positions. Measure the paired spread between candidates and lines per second. **Build phase 1 only if the lines needed fit in about 1 s.** If not, try a faster picker once, then stop.
- *Switches:* `nb75`, `netrob` and corrected income (n-1 rolls per seat, each opponent's share before its build), each vs 3 v3.15, 4,000 games.
- *iPhone speed:* Tim opens `speed.html` once.

**1. Real look-ahead.**
- First version is deliberately small: one round, today's candidates, builds only. Then add one at a time, each tested: wider candidates, knights, robber, discards, a second round.
- Same dice for every candidate (set `dseed` in each sampled world; steals and dice share one stream otherwise). Drop clearly worse candidates early.
- **Average the win chance itself**, not its log: a win now counts +800 and a loss about -276, which distorts risky moves once dice are real. Test with and without the Hard-formula half.
- **Budget is a number of lines, not seconds**, chosen from the iPhone timing, so strength is the same everywhere and kept versions replay exactly.
- *Ship:* the standing rule (lower bound above 25% vs 3 v3.15, all gates), and not worse than v3.15 was against v3.10.
- *Go on to phase 2:* at least 27% vs 3 v3.15 over 8,000 games.
- *Stop:* the 5 s version's upper bound is under 28%. Then deeper thinking is not the limit.
- *Ship steps change:* `expert.js` changes, so v3.2-v3.15 need a frozen copy of today's code for Tim's old benchmark series.

**2. Loss map.** ~1,000 positions from lost games plus a random control, checked at 5 s. Pick the best move on half the samples and score it on the other half, or noise looks like mistakes. Report loss per game by kind (opening, build, robber, knight, trade, discard). It ranks the next fixes.

**3. Flexible network, taught by the stronger search.**
- Inputs: points to win, players, friendly robber, trade style, hand limit. Shared weights per tile and corner so 5-6 players fit. (**This reverses the older plan's "no net for 5-6p"**, because flexibility is now a goal.)
- Full thinking on a sample of positions, fast play for the rest (KataGo's trick).
- *Gates:* beats today's fallback at 6 players, 8 and 13 points; base Catan not worse than the version before. A strict within-1-point check needs ~15,000 games and a twin training run, so it is optional.

**4. Blind spots.** Train attackers whose only goal is beating v4. Review Tim's benchmark games.

**Later, each on Tim's go:** ask-and-offer trading (any time after phase 1), then an expansion.

## Working rules (so we don't loop again)
1. **Two references:** every version is measured against the previous one *and* one about five versions back.
2. **Two small gains in a row (under 1.5 points) = stop and rethink**, even if the gate passed.
3. **Cheap test before big spend.** No method gets more than a quarter of the budget before the other top ideas have had a small test.
4. **One ranked idea list**, in this file, reread after every version. An old "no gain" is retried when what it depended on has changed.
5. **Write what a test did and did not show.** "More search doesn't help" was really "more of this search doesn't help".
6. **Loss map after every big step.**
7. **Independent audit** (Tim's idea, 12-24): run the `process-auditor` agent after each round of results and before the next big training run, after two flat gains, and before a ship. Write its verdict and what was done about it under PROGRESS. The lead decides, but has to give a reason for skipping a change.

## How this could be wrong
- The dice noise can't be beaten at 1 s → phase 0 shows it for a few job-hours.
- v3.15 is already near Catan's luck ceiling → 5 s doesn't win and the loss map is tiny. Then spend on flexibility.
- Stronger against computers, no better against people → Tim's benchmark series; still the only human evidence.

## Compute
*Reasoned:* one 1 s seat has ~37 searched decisions a game, so 4,000 games ≈ 12 job-hours, and three-seat tables cost three times that. Full-size gates at 1 s would be ~170 job-hours, so: three-seat gates at 500 games (results sit far from their bars), 5 s tests at 1,000, a smaller yardstick. Recompute the phase 1 cap from phase 0's real line cost before starting. At most 6 jobs at once.

## Reuse
| Piece | Candidate | Decision |
|---|---|---|
| Catan engine + search | Catanatron, JSettlers2 (GPL-3) | Ideas only; our engine stays |
| Training tricks | KataGo paper | Method only, no code |

## Deliberately NOT planned
- ~~More rounds of the same self-play~~ · flat.
- ~~Bigger network~~ · tied twice; revisit after phase 3.
- ~~One network for base and expansions~~ · risks base strength for no benefit.
- ~~Loss map first~~ · it needs a stronger checker than v3.15, which doesn't exist until phase 1.
- ~~Training on other people's games~~ · Tim's open privacy call.

## Defaults taken (Tim can overrule)
- Up to about 1 s of thinking per Expert move, his own number.
- Ask-and-offer trading would be a Settings switch, off by default, like the other house rules.

## Sources
- KataGo paper: https://arxiv.org/abs/1902.10565 · methods: https://github.com/lightvector/KataGo/blob/master/docs/KataGoMethods.md
- Jones 2021: https://arxiv.org/abs/2104.03113
- Deep Catan: https://www.lamsade.dauphine.fr/~cazenave/papers/DeepCatan.pdf
- Own results: `docs/ai-strength.md` §4e, `docs/expert-computer-plan.md` "Phase 3 results"
