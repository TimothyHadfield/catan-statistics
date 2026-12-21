# Plan: a near-unbeatable Catan computer, "Expert" (2026-12-15)

## Tim's words
- 2026-12-14: "I don't necessarily mean perfect, I mean virtually as good as you can reasonably get them, and being nearly impossible to have a winning record against in the long run, no matter the human."
- 12-15: "which board game is the most interesting and would make a cool AI, and also doesn't have very much well done AI with it in real life?" → Catan.
- 12-15: "Let's start with Catan and then do Ticket to Ride ans Skull king. Make a even more in-depth plan for each of them. Maybe look much more into if anyone has done any work with them and if we can use any of it. Really start to thing about how we can build the AI and what we should do with each step."
- 12-15: "I'm curious ... if using derived data or information about the game is very useful when training an AI ... in our catan game I used Odds to better get an idea of what position is good and then I also used wheighted odds for an even better idea?"
- 12-15: "if we wanted to create a variety of AI's like a easy, medium, or hard (max difficulty) AI, or even different personality types (agressive, emotional, passive, etc. to maybe be on their own or even go along with the difficulty ... Also, I think maybe saving the AI periodically (don't save like 50, just a few) so we can see our progress in development and also use them later"
- 12-15: "how do you think building these Ai and whatnot affects tracking the game data ... This is also valuable so that we can measure the change in difficulty between the AI over time."
- 12-15: "I really don't want any data being deleted ... I don't want to manually export/backup data"
- 12-15: "after we train AI's we can benchmark them again and see how it changes" · "don't make optional games ... If they want to continue, they can do another full benchmark themselves."
- Earlier: "using other github code is a useful process for going very far without much more."

**Status (2026-12-15):** phases 0, 1 and 2 built; Expert v2.0 (value net) passes every gate (see Phase 2 results). Earlier: NOTHING IS BUILT (for Expert) · reviewed twice by plan-reviewer 12-15 (both "ready after fixes"; all fixes folded in) · consolidated 12-15 · go given for phases 0–1 (12-15). First game of `manager-data/board-games-ai-plan.md`; its shared rule applies. Reading: in 4p a "winning record" means beating the fair share (25%).

## Answer
Expert in three layers on our own JS engine: (1) card counting + a short look-ahead over sampled hidden hands (Catanatron's best idea, made fair), (2) a small value net predicting who wins, fed the raw board **and** the site's own odds numbers, (3) self-play training on free GitHub Actions against a mixed league, with trading judged by the same net. Take designs from others, not code.

## What others have done (and what we take)
| Work | Method · measured result | License | What we take |
|---|---|---|---|
| [Catanatron](https://github.com/bcollazo/catanatron) | Hand value function; AlphaBeta depth 2 beat it 53–47 (1v1). RL, DQN, nets, MCTS all lost to it ([blog](https://medium.com/@bcollazo2010/5-ways-not-to-build-a-catan-ai-e01bc491af17)). No player trades | GPL-3, Python | Design only (base of Hard); test-only JS "CatBot"; optional stdio bridge |
| [JSettlers2](https://github.com/jdmonin/JSettlers2) | Hand-coded robot with negotiator; research baseline | GPL-3, Java | Ideas from `SOCRobotNegotiator` / `SOCPlayerTracker` |
| Szita et al. 2009 | MCTS, perfect info: 27% (1k sims) / 49% (10k) vs 3 JSettlers | paper | Search needs big budgets; use a value net, not random playouts |
| [Gendre & Kaneko 2020](https://arxiv.org/abs/2008.07079) | Self-play PG, 2p: 56.5% vs JSettlers after ~5 weeks, 2 GPUs. One fixed opponent **overfit** | paper; [rust-catan](https://github.com/Swynfel/rust-catan) MIT | Mixed league; board + scalar inputs |
| [Deep Catan](https://www.lamsade.dauphine.fr/~cazenave/papers/DeepCatan.pdf) | 4p. Win chance per seat; ExIt 58% vs previous net; net+MCTS 60% vs MCTS (400 games) | paper | Output shape, ExIt loop |
| [settlers-rl](https://settlers-rl.github.io) | PPO, past-self pool, ~1 month 32 cores + GPU; not human level; learned trading a mess | none | Don't learn trading end-to-end; past selves in the league |
| [Eli6th/catan-rl](https://github.com/Eli6th/catan-rl) | 4p, perfect info. PPO stuck at 65% vs 3 heuristics; pruned search 82% | MIT, Rust | Policies plateau, search breaks through; top-K pruning |
| [jvstokes/catan](https://github.com/jvstokes/catan) | 2p PPO → AlphaZero-style, 487k graph net, 74/100 vs VINCO | MIT | Board-as-graph net, calibration check |
| [fastcatan](https://huggingface.co/s1nbo/fastcatan-agents) (TU Berlin 2026) | 4p with trades, league: vs Alpha-Beta DQN 31%, PPO 14.5%, AlphaZero 1.1% | MIT | 40–145 GPU-hours of RL still lost to alpha-beta |
| [alpha-zero-general](https://github.com/cestpasphoto/alpha-zero-general) | CPU AlphaZero 2–4p, hidden info; "90+% vs a simple greedy player" | Noncommercial | Trade-offer menu (1–3 for 1–3) |
| [HexMachina](https://arxiv.org/abs/2506.04651) | LLM-evolved code, 54% vs AlphaBeta | paper | Nothing (paid API) |
| Guhe & Lascarides 2014, Keizer 2017 | Persuasion offers raised win rate vs humans | papers | Keep offers simple and fair-looking |
| [Teuber 2009](https://www.catan.com/sites/default/files/2021-08/How%20Good%20Should%20an%20Artificial%20Intelligence%20in%20an%20Electronic%20Catan%20Game%20Be%3F.pdf) | Strong no-cheat AI made players say dice were rigged | essay | Show fairness, never target the human |
| Colonist.io bots | Unpublished; trading reported exploitable | — | The trade-spammer test |

No outside weights fit our rules. No Kaggle Catan bot.

## Evidence
| Fact | Grade |
|---|---|
| Hard self-play **1.34 games/s** (4p), 1.73 (3p) per Node process; Medium 7.1/s; 562 moves, 72 turns per 4p game | measured 12-15, laptop, 1 process |
| Hard decision 1.27 ms; `apply` ~0.06 ms; Hard eval 18–32 µs; JSON state copy 0.3–0.7 ms (8 KB) | measured 12-15 |
| Repo `catan-statistics` public, Actions enabled, only the Pages workflow | measured 12-15 (`gh`) |
| Laptop: Node v24.18.0, PyTorch 2.14.1+cpu, no GPU | measured 12-15 |
| Actions (public repo): free, 4 CPU / 16 GB, 6 h a job, 20 jobs at once | documented ([runners](https://docs.github.com/en/actions/reference/runners/github-hosted-runners), [limits](https://docs.github.com/en/actions/reference/limits)) |
| Runner core ≈ laptop core | reasoned; **not measured yet** (phase 0) |

## What exists today
Easy / Medium / Hard (value function + one-turn look-ahead; 45.9% vs 3 old Hard). `tests/arena.js` (seats rotated, Wilson interval, `--procs` capped at 2, line 25), `tests/ai-fair.test.js`, `tests/ai-speed.js`. `E.view` hides hands; discards logged as counts only. `st.log` keeps 40 entries (engine.js 217); undo/reload rewind it. **Benchmark Hard** is being built on branch `benchmark`.

## How Expert decides
- **Sees only its seat view:** `merge(E.view(st), privateView(st, seat), seat)` (adapter.js 31–47), not bare `E.view` (that turns Expert's own hand into a count and blanks every `r`). Fix needed: `privateView` keeps only the last steal this seat was in (adapter 35); the seat view must keep `r` on **every** log entry where Expert is `p` or `from`. `ai-fair.test.js`'s `hide()` blanks or shuffles `r` only on steals Expert wasn't in (engine.js 473); the test must fail against a peeking Expert and pass an honest one.
- **Card counting:** known cards + an unknown pool per opponent (production public, builds show costs, trades; steals and discards feed the pool). **Monopoly count:** the engine logs it as `n` (engine.js 509), which `log()` overwrites with the sequence number (line 217, the CLAUDE.md trap): rename the field to `c` in the engine (additive test), else read `st.stats[i].monoLost`. Dev cards sampled from what is left. Tracker is a **Map owned by the caller** (the page's game, the arena's table), keyed per game and seat, not a module variable; reads entries by `e.n`, detects gaps/rewinds, falls back to hand counts only until resynced. Phase 1 compares counting vs counts-only.
- **Sampled worlds, built not copied:** the seat view has no real deck (`deck` is a count) and no `seed`. Each world builds opponents' `res`, `dev`, `vpCards` arrays from beliefs, a sampled deck from unseen dev cards, and a fresh `seed` (`rnd` needs one for steals); Hard's code only runs on array `res` (ai.js 558). Never touch the live state (`cloneLite`, ai.js 286, shares `deck`, `rolls`, `offer`).
- **Search v1:** **4 worlds** sampled from beliefs × **top 4** turn plans (as Hard lists them), dice **expected** (not branched), opponents answered by a cheap "build what you can afford" rule (Hard's policy there ≈ 30 ms a line: too slow). Score = my `evalX` minus the best opponent's, until the net replaces it. Phase 0 measures cost per move and sets final depth.
- **Fixed budget, same strength everywhere:** tests, Actions and the page use one fixed node budget: **the smallest that passes the gates**, with ≤ 1.5 s on an iPhone as the ceiling (not the target; every compute line scales with it). The page's time cap is only a safety net (best move so far). Arena numbers = what Tim faces on his phone.
- **Web Worker:** async move in `scheduleBots`, stale-state check, falls back to Hard on timeout/error, worker versioned `?v=N` with the engine.
- **Other moves:** setup (search over snake order), robber + steal (search; all seats alike, never "the human"), discard, free roads, monopoly / year of plenty, knight before the roll.
- **Trading v1:** Hard's offers and answers (`MAXOFF` 2) + "accept only if the partner gains less than me", wired explicitly (a new level falls to Medium's `answer` today, ai.js 579).
- **Trading brain (phase 4):** accept only if my win chance rises by at least as much as the partner's (stricter if they lead). Propose 1:1, 2:1, 1:2 offers scored by gain × chance of acceptance (humans: learned from this game's declines). Max 2 a turn, today's look.
- **Network:** per corner / edge / tile + per-player inputs, player count as input (3p and 4p one net; 5–6p keep v1 search); output one win chance per seat. ~100k–300k weights (0.1–0.3 MB int8), plain JS.
- **Online:** Expert hidden from online rooms in v1 (app.js 1059 / adapter.js).

## Derived inputs
Decision: the net gets the raw state **and** the site's own numbers, from the exact same code. Exact facts can't mislead; Tim's weighted odds go in as an *opinion* the net may override.
- Production odds per player × resource, `AI.prodOf`: 5.7 µs for 4 (measured).
- Weighted odds, `TrackerWeights.weights` (weights.js): 1.6 µs (measured). Hard uses its own scarcity formula; the net gets Tim's.
- "Mine" odds, `W.personal` + `W.openDots`: 33 µs for 4 uncached (measured); cache until a build.
- Port rates `E.rate`/`E.portsOf` < 1 µs; road distance `distFrom` ~5 µs a player (reasoned); longest road, army, distance to titles, hand counts, counted hands ~0.
- Hard's score of each seat, `AI._x.evalX`: 18–32 µs a seat (measured).

Total ~60–150 µs a position on laptop, ~3x on phone (reasoned). **Ablation (phase 2):** with vs without, same data and compute; keep the arena winner (≥ 2,000 games).

## Knobs, styles, milestones (built in from phase 1)
Cheap now, costly later. **What reaches the menu is Tim's call; nothing on the site changes from this.**
- **Knobs:** `budget` (search size), `slip` (chance of the 2nd/3rd best move, scaled by how little it loses), `style`. Max difficulty = full budget, slip 0, neutral.
- **Styles:** *aggressive* (robber, army, blocks the leader), *builder*, *trader* (offers more, accepts closer deals), *cautious/passive* (spends early, avoids conflict), *grudge* ("emotional": robs back whoever robbed it, same for every seat). Phase 1: weight nudges; phase 2+: a net input or small search bonus, never a change to the win-only reward. Styles join the league and the exploiter tests.
- **Milestones, not every checkpoint:** ~5–8 in the repo, < 1 MB each: frozen Hard, v1, first net, gate-passing nets at big steps (~every 5 iterations), final. Others only as expiring Actions artifacts. `tests/ladder.js` plays milestones against each other. Milestones double as difficulty levels.

## Benchmark (Tim's real-world score)
**Benchmark Hard** (branch `benchmark`): a fixed 10-game series on fixed deals, separate dice stream, turn position rotating, locked challenge settings, replays saved. Yardstick = Hard in his seat on the same deal (~300 games a deal). No optional games: to continue, play another full series. After each Expert milestone Tim plays the same series vs it: **those scores plus the challenge log are the human measure**, beside the ship rule, **not a blocking gate** (it needs his games).
**Levels (12-16, Tim: "allow me to choose which AI difficulty to benchmark ... differentiate which Expert version"):** the Benchmark section picks Easy / Medium / Hard / Expert v<x>; each level has its own series, saves and yardstick on the same 10-deal series. Expert is stored per version (`catan.bench.expert-v3.2`); a new version starts its own series, an older version's unfinished one is "incomplete" (its code is no longer on the site). Each shipped Expert version needs its yardstick run (CLAUDE.md, `bench-run/<name>` on Actions). My stats → vs each level splits Expert by the version in the game's build tag.

## Tracking
**Today (code, 12-15):** `_profile` kit 2.0 keeps one localStorage record per game (levels, players, seat, variant, seed, challenge flag, result, time) plus a ~170-byte summary (gamelog.js `details`). Elo off (app.js 1478). Board, dice and moves are lost; Catan doesn't pass the seed (`sd`). Every Expert version lands under "expert".
1. **Build tag per computer seat**, e.g. `expert@v1.0/b400/s0/neutral` (milestone/budget/slip/style), `hard@2026-12`. Optional field `b`, added in the **`_profile` kit** (shared, additive), copied per kit rules. Level ids unchanged.
2. **Two scoreboards:** *computer vs computer* (measured): each arena/ladder run writes `docs/strength/<date>-<build>.json` (build, opponents, games, wins per seat, 95% interval, seeds, commit) + a line in `docs/ai-strength.md`; Elo-style rating per build and per shipped knob setting, frozen Hard = 1500. *Tim vs computer*: his log by build tag vs fair share; challenge and benchmark games separate.
3. **Replays** of every game with an Expert seat and every benchmark game: rules + seed + build tags + actions (engine rebuilds the game). In **IndexedDB** (all game sites share one ~5 MB localStorage on `timothyhadfield.github.io`), ~1–3 KB a game packed (reasoned), `navigator.storage.persist()`, keep all challenge/benchmark games + latest ~2,000 others. In export/import. Uses: find what beat it, per-build record, maybe training data later (no human data until Tim decides).
4. **No loss, no manual export:** Safari wipes data after 7 days unvisited unless opened from the Home Screen, so logs and replays get an automatic cloud copy: `_profile/docs/cloud-backup-plan.md`.
5. **How it shows on the site:** Tim's call; default nothing new on screen.
6. **Which phase:** build tags (1) and the computer scoreboard (2) are inside phases 0–1 (arena JSON in phase 0, tags when Expert ships in phase 1). Replays (3) exist for benchmark games already; replays of Expert games and the IndexedDB move ride with phase 1 if the cloud backup (4) has Tim's go, else after it. (4) waits for his go.

## Phases (each ships on its own, or ships nothing)
**Ship rule (max difficulty, neutral):** 95% interval clear of fair share vs 3 frozen Hard, **and** real-table gate: one Hard (and each exploiter) vs 3 Experts, upper bound **< 25%**. Each style must still beat Hard. Human measure beside it: benchmark + challenge log.

**0. Bench.** Freeze Hard as one file (`tests/hard-2026-12.js`, like `tests/baseline-ai.js`). Test bots (CatBot waits until phase 2 needs it): *trade spammer* (3 offers a turn, the engine max, takes any accepted offer that helps), *robber-hater* (always robs Expert), *7-hoarder* (never builds below 8 cards), each vs its own rate vs 3 Hard. Raise the `--procs` cap for Actions; add a JSON-output mode for `--range` runs (today a standalone `--range` calls `process.send` with no parent and crashes, arena.js 94); the merger sums wins and recomputes Wilson; mixed tables; `.github/workflows/arena.yml` (seed-range matrix, ≤ 10 jobs, merged report). *Done when:* frozen Hard vs 3 frozen Hard, 4,000 games on Actions, interval covers 25%; runner speed and Expert cost per move measured.

**1. Expert v1 (option B).** *Done when:* 4p ≥ 4,000 games vs 3 frozen Hard, lower bound > 25% (expected 26–29%; games run in waves of 4,000 until the interval clears or reaches 12,000, then stop and report); 3p same wave rule (3,000 a wave, to 9,000), lower bound > 33.3%; real-table gate in waves of 2,000 to 8,000 (if Hard sits near 24%, ~7,000 are needed); each exploiter table 2,000 games, no exploiter beats its baseline by a clear interval; `ai-fair` passes; 6p and `--rules` (friendly robber, 8 and 13 VP) small arenas meet speed and are not worse than Hard; ≤ 1.5 s a move (95th pct) in WebKit at 393 px in a Worker, plus one real iPhone timing from a speed-test page Tim opens. CatBot is not a phase 0–1 gate (Hard already uses Catanatron's value function). **Site work to ship:** "Expert" in the level menu (app.js ~1003) and `CatanLog.LEVELS` (gamelog.js 56); async path in `scheduleBots` (app.js 536 moves several computers in one tick). The iPhone timing waits on Tim opening the speed-test page.

**2. Value net.** ~200k mixed-table games (Hard, v1, CatBot) on Actions, label = winner only. PyTorch CPU (runner or laptop), weights to JS, a test checks JS = PyTorch. Derived-inputs ablation. *Done when:* lower log-loss than `js/winodds.js` on held-out games; v2 beats v1 (≥ 4,000 games, interval clear) and clears phase 1's bars.

**3. Self-play league (Expert Iteration).** Net learns the search's values and the winner. Opponents: 50% latest, 20% older snapshots, 15% frozen Hard, 10% CatBot, 5% exploiters (styles mixed in). Win-only reward. ~5,000 games an iteration. *Gate per net:* beats the previous best (≥ 2,000 games) and not worse vs frozen Hard, CatBot, exploiters. *Done when:* no gate passes 3 iterations running; ship the best.

**4. Trading brain.** *Done when:* with trades beats without (≥ 4,000 games, Hard seats trading); the spammer gains nothing (within interval of a non-spamming copy); ≤ 2 offers a turn.

**Optional:** Catanatron stdio bridge, Expert (trades off) vs real AlphaBeta, as an outside check.

## Phase 0 results (measured 2026-12-15, merged 23b13cd)
- Frozen Hard vs 3 frozen Hard, 4,000 games on Actions: 25.0% (23.7–26.4). Hard is deterministic, so identical bots split exactly; the real signal is seat order: first placer 28.3% (26.9–29.7). Rotation cancels it.
- Exploiters vs 3 Hard (2,000 each): trade spammer 23.2%, robber-hater 23.4% (its target drops to 15.1%), 7-hoarder 6.3%. These are the baselines Expert's exploiter gates compare against.
- Runner: ~1.5x a laptop process (3.96 vs 2.57 games/s on the same 400 games; 3.4–4.4 across jobs).
- **Expert v1 search shape cost (prototype probe, laptop): 3.6 ms a decision** (median 2.5, p95 8.2, max 15), ~40x under the 150 ms assumed below. So the fixed budget has lots of room (more worlds/plans, branched dice) within the 1.5 s phone ceiling, and every compute line below shrinks accordingly until the real budget is set in phase 1.
- Manual runs: `gh workflow run arena.yml` (on main now); also a push to `arena-run/<name>` with `.github/arena-run.json`.

## Phase 2 results (measured 2026-12-15, branch expert-phase2; details `docs/ai-strength.md` §4d)
- **Data:** 600k games on Actions (`.github/workflows/net.yml` → `tools/net-data.js`): 90% Hard-only, 10% one Expert v1.1 seat; 70% 4p / 30% 3p. A few turn-start positions per game, each from a random seat's view (seat view + its card counting), label = winner: **2,521,988 positions**. Two runs: 16 jobs x ~10 min, 20 jobs x ~16 min.
- **Net:** per-player MLP over board one-hots (from that player's side) + raw numbers + derived numbers, score from [self, mean of others], softmax; **163k weights, 436 KB** float16 (`js/expert-net-w.js`). Trained 10 epochs in **451 s** on a 4-core runner (PyTorch CPU). The first run (200k games, no augmentation) memorised boards (validation worse after epoch 1); turning/mirroring each position by one of the board's 12 symmetries fixed it.
- **Held-out log-loss** (251,897 positions of 10% held-out games): **net 1.040**, net without derived inputs 1.068, **js/winodds.js 1.280**, Hard's evalX softmax 1.189, even guess 1.304. Right after setup (where winodds is meant to work): net 1.221 vs winodds 1.272. JS = PyTorch within 2.5e-7.
- **Ablation (same data, same compute):** derived inputs win in log-loss (1.040 vs 1.068) and in play: **33.1% (31.6-34.5) vs 29.6% (28.2-31.0)** vs 3 frozen Hard (4,000 games each, blend 50%, b16). Kept.
- **Use in search:** net alone as the score was not better than v1 (26.8%, first net); a **50/50 blend of v1's score and 40 x log(win chance)** was (30.8% first net, 32.4-33.1% second net). Robber, 5-6p and 8/13-point tables keep v1's score. **Budget 8** (b16 33.1%, b8 32.4%, b4 31.3%: b8 is the smallest run through every gate; b4 not gated).
- **Gates (v2.0 b8):** 4p **32.4%** (31.0-33.9, 4,000); head-to-head vs 3 v1.1 **28.7%** (27.4-30.2, 4,000); 3p **41.0%** (39.3-42.8, 3,000); real table Hard vs 3 v2 **19.6%** (upper 21.3); exploiters spammer 17.7%, robber-hater 19.3% (target 17.9%), 7-hoarder 5.4% (all under baselines 23.2 / 23.4 / 6.3); 6p 18.0%, friendly 30.6%, 8 pts 25.9%, 13 pts 31.0%. Speed WebKit 393 px Worker p95 31 ms (max 396 ms, weight load). **All pass: shipped as `expert@v2.0/b8/s0/neutral`.** Milestone `tests/expert-v2.js`.
- **Not verified:** real iPhone timing; vs humans; 5-6p and 8/13-point tables have no net (v1 score).

## Phase 3 results (measured 2026-12-15/16, branch expert-phase3; details `docs/ai-strength.md` §4e)
- **Loop:** `net.yml` plays league games on Actions (50% latest, 20% older milestones, 15% frozen Hard, 10% styles, 5% exploiters), each record = seat view + winner + the search's own value of the chosen line (mean over worlds); `net-train.py` trains on all data so far with target 0.7 winner + 0.3 search value, league records repeated, board symmetries kept. Gate = new vs 3 previous best, 4,000 games, interval clear of 25%, then every phase-1 bar.
- **Research checkpoint:** Expert Iteration in Catan works with a search-value target (Deep Catan's ExIt: the new net beat the previous one ~58% head-to-head; jvstokes/catan README: "The model is trained to predict what the search concluded"); both report gains that shrink after a few rounds, as here.
- **Shipped:** **v3.0** = i1 net (80k league games) + setup towns and roads judged by the net: **36.4% vs 3 v2**, 43.6% vs 3 Hard, real table 14.4%. **v3.1** = i2 net: 26.7% vs 3 v3.0 (8,000), 45.1% vs Hard. **v3.2** = budget 32: 26.9% vs 3 v3.1, 46.5% vs Hard, real table 13.3%.
- **No gain (levers tried):** i3 (25.4%, repeated league data 25.7%), i4 (25.3%), search-value share 0.5 (25.9%), wider net (25.2%), blend 75% (23.8%), net in the robber (24.2%), 10 setup candidates (24.9%), budget 16 (26.1% over 2,400, not clear). i5 (16 epochs, lr 1e-3, held-out 1.029) did not pay alone but **passes with trading on: 27.4% (26.1-28.8) vs 3 v3.3**, and clears every bar (3p 55.3%, real table 14.6%, spammer 8.3%): **shipped as v3.4**. i6 (15k league games with trading on, v3.4 as latest): **26.4% (25.5-27.4) vs 3 v3.4 over 8,000**, 52.3% vs Hard, all bars met: **shipped as v3.5**. i7 (15k more, v3.5 as latest, 24 epochs): **27.3% (25.9-28.7) vs 3 v3.5**, 3p 56.3%, real table 12.9%: **shipped as v3.6**. i8 (15k more, v3.6 as latest, 32 epochs): **26.7% (25.7-27.6) vs 3 v3.6 over 8,000**, 53.6% vs Hard: **shipped as v3.7**. i9 (v3.7 as latest, 32 epochs): **26.2% (25.2-27.1) vs 3 v3.7 over 8,000**, level vs Hard: **shipped as v3.8**. i10 (v3.7 as latest, 32 epochs): **26.4% (25.4-27.4) vs 3 v3.8 over 8,000**, 53.6% vs Hard: **shipped as v3.9**. Head-to-head gains per round: +2.3, +1.7, +1.2, +1.4 points over a fair share; vs Hard flat at ~53% since v3.7. i11 (v3.9 as latest): **26.6% (25.6-27.5) vs 3 v3.9 over 8,000**, 54.4% vs Hard, 3p 56.2%: **shipped as v3.10**. i12 (15k, lr 7e-4 variant): no gain (25.8%, 25.3%). i13 (30k games): **26.0% (25.05-26.98) vs 3 v3.10 over 8,000**, level vs Hard: **shipped as v3.11**, the thinnest margin so far. i14 (15k more, search-value mix 0.2): **26.1% (25.15-27.07) vs 3 v3.11 over 8,000**, best vs Hard yet (54.9%, 3p 56.8%): **shipped as v3.12**. Search budget 64 vs 32 (v3.12 net): 25.3% (24.0-26.7), no gain, so the search lever is spent at this net. i15 (15k more, v3.12 as latest): **26.6% (25.6-27.5) vs 3 v3.12 over 8,000**, vs Hard 53.3% (within noise): **shipped as v3.13**. i16 (v3.13 as latest): **26.7% (25.7-27.6) vs 3 v3.13 over 8,000**, real table 12.1% (lowest yet): **shipped as v3.14**; its 2x-wider twin tied (26.8%), so net size is not the limit yet at this data size. i17 (v3.14 as latest): **26.0% (25.03-26.95) vs 3 v3.14 over 8,000**, a bare pass, 54.0% vs Hard, 3p 56.0%: **shipped as v3.15**; its 2x-wider twin tied again (26.0%). The net-only loop looks close to its ceiling at this net size and search budget; next levers are the search (budget 64 fits the phone: p95 31-66 ms today) or a bigger net.
- **Net loop stopped (2026-12-21): the gains do not stack.** v3.15 vs 3 v3.10 (five shipped versions apart, 4,000 games, run `p4-v315-vs-v310`): **26.3% (24.98-27.71)**, under the 27% rule. *Reasoned:* the five measured steps would add up to ~31.7% if they stacked. **Next levers, none started:** (1) a deeper search shape (two-turn look-ahead with branched dice; no training cost, p95 75 ms leaves time under the 1.5 s bar), (2) opponent modelling for trades (trading was the last big jump vs Hard; unknown vs humans), (3) a different training signal, best after (1) gives a stronger search to learn from. Gate any new version against a fixed older one (v3.10) as well as the previous one.
- **Compute:** 195.4 job-hours over 198 runs (2026-12-21, `tools/phase3/jobhours.ps1`), past the ~150 job-hour stop.
- **Phase 4 (trading brain) shipped as v3.3** (b4f1489): with trades 40.9% vs v3.2's 30.4% in one table (4,000 games, Hard seats trading), 27.0% vs 3 v3.2, 51.9% vs 3 Hard, real table 13.8%, **trade spammer 10.1%** (baseline 23.2%, v3.2 13.0%), at most 2 offers a turn (test). All phase-4 done-when bars met.
- **Not verified:** real iPhone timing; vs humans.

## Compute (reasoned from measured laptop speeds)
All figures assume ~150 ms per Expert decision and ~140 decisions per seat per game (to be replaced by phase 0's measured cost).
- **Phase 1 arenas:** one Expert seat ≈ 21 s a game → 4,000 games ≈ 23 CPU-hours; a 3-Expert table ≈ 3x (4,000 ≈ 70). Total for phase 1 (4p to 12,000, 3p, real table ~7,000, 3 exploiter tables, small 6p/rules) ≈ **~330 CPU-hours ≈ 80 job-hours**, about one wave.
- **Phase 2 data:** mostly Hard-only tables (180k ÷ (1.34/s × 4) ≈ 10 job-hours) + 20k tables with one v1 seat (≈ 120 CPU-hours). Not 200k with v1 seats (that would be ~1,500 CPU-hours).
- **Phase 3:** 20 iterations of ~5,000 games plus each iteration's gate games (≥ 2,000 vs previous best + frozen Hard, CatBot, exploiters) ≈ 2x → **~2,400 CPU-hours ≈ 600 job-hours**, ~5 full waves of 20 jobs × 6 h, spread over several weeks to keep usage reasonable.
- Only weights and reports leave the job.

## Options (ranked)
**B** search + card counting, hand evaluator (2 sessions; a few points, 53–47 in Catanatron): first, ships alone, frame for C. **C** = B + self-play net (+~4 sessions + Actions; net may not beat the hand evaluator): phases 2–3, then trading. **A** auto-tune Hard (Catanatron: "too slow and ineffective"): side quest only. **D** pure PPO (plateaus: Eli6th 65%, fastcatan 14.5%) and **E** outside engine/net (GPL / no license, rules differ): no.

## Expected strength (reasoned)
v1 **~26–29%** vs 3 frozen Hard (B gave "a few points" in Catanatron); 4,000 games show it clear of 25% only at ~26.4%+. v3 **~30–38%** (Deep Catan gained 8–10 points head-to-head; the older 30–35% / 38–50% had no support). Vs humans: unknown until the benchmark and challenge log.

## How this could be wrong
- **Luck caps it:** only Tim's games can show no human beats fair share long run.
- **Nets may not beat the hand evaluator** (Catanatron, fastcatan). Phase 1 still ships.
- **Card-counting errors** after unseen discards and steals may mislead the search.
- **Bots ≠ humans:** trading tuned only on bots.
- **Runner and phone speed** unmeasured.

## Deliberately NOT planned
Copying GPL, noncommercial or unlicensed code. Learning trades end-to-end. PPO-only. LLM agents or paid APIs. Human game data. Kaggle (Tim declined). ONNX in the page. A net for 5–6p. Expert online (later). Changing Easy/Medium/Hard. Chat-style negotiation.

## Questions for Tim
a. Name it "Expert"? · **answered: yes.**
b. Trade offers look like today's (same picture, ≤ 2 a turn)? · **answered: yes.**
c. Credits in the repo only (NOTICE naming Catanatron, Deep Catan, Eli6th etc.)? · **answered: yes.**
d. Experts ever gang up on the human? · **answered: no**, every seat alike.
e. Go on phases 0–1? · **answered: go given 12-15.**
f. Which knobs/styles reach the menu, and how tracking shows on the site? · open; default nothing new on screen.
