# Plan: a near-unbeatable Catan computer, "Expert" (2026-12-15)

## Tim's words
- 2026-12-14: "I don't necessarily mean perfect, I mean virtually as good as you can reasonably get them, and being nearly impossible to have a winning record against in the long run, no matter the human."
- 2026-12-15: "which board game is the most interesting and would make a cool AI, and also doesn't have very much well done AI with it in real life?" → Catan.
- 2026-12-15: "Let's start with Catan and then do Ticket to Ride ans Skull king. Make a even more in-depth plan for each of them. Maybe look much more into if anyone has done any work with them and if we can use any of it. Really start to thing about how we can build the AI and what we should do with each step."
- 2026-12-15: "I'm curious ... if using derived data or information about the game is very useful when training an AI ... in our catan game I used Odds to better get an idea of what position is good and then I also used wheighted odds for an even better idea?"
- Earlier: "using other github code is a useful process for going very far without much more."

**Status:** NOTHING IS BUILT · reviewed by plan-reviewer 2026-12-15 (verdict "ready after fixes"); fixes folded in below under **Review fixes**, which overrule older lines where they conflict. Game #8 of `manager-data/board-games-ai-plan.md`; its shared rule applies. Reading taken: in a 4-player game a "winning record" means winning more than the fair share (25%).

## Answer
Build Expert in three layers on our own JS engine: (1) card counting + a short look-ahead over sampled hidden hands (Catanatron's best idea, made fair), (2) a small value network that predicts who wins, fed the raw board **and** the site's own odds numbers, (3) self-play training on free GitHub Actions against a mixed league, with trading judged by the same network. Take designs from others, not code.

## What others have done (and what we take)
| Work | Method · measured result | License, language | What we take |
|---|---|---|---|
| [Catanatron](https://github.com/bcollazo/catanatron) (Collazo) | Hand value function; AlphaBeta depth 2 with dice expectation beat it 53–47 (1v1). RL, DQN, supervised nets and MCTS all lost to the value function ([blog](https://medium.com/@bcollazo2010/5-ways-not-to-build-a-catan-ai-e01bc491af17)). Bots never trade with players (code: only maritime trades generated) | **GPL-3**, Python; gym env; stdio bot protocol | Design only (already the base of Hard). A test-only JS sparring bot written from its published feature list. Optional bridge: our bot plays inside Catanatron over its stdio protocol |
| [JSettlers2](https://github.com/jdmonin/JSettlers2) | Hand-coded robot with a negotiator; the standard research baseline | **GPL-3**, Java | Ideas from `SOCRobotNegotiator` / `SOCPlayerTracker` (hand tracking, trade sense) |
| Szita, Chaslot, Spronck 2009 | MCTS, perfect information, no trading: 27% (1,000 sims) / 49% (10,000) vs 3 JSettlers | paper | Search works only with large budgets; we need a value net instead of random playouts |
| [Gendre & Kaneko 2020](https://arxiv.org/abs/2008.07079) | Policy gradient self-play, 2 players, no trading: 56.5% vs JSettlers after ~5 weeks on 2 GPUs. Training vs one fixed opponent **overfit** | paper; [rust-catan](https://github.com/Swynfel/rust-catan) MIT | Mixed-league rule; mixing board and scalar inputs |
| [Deep Catan](https://www.lamsade.dauphine.fr/~cazenave/papers/DeepCatan.pdf) (Driss & Cazenave) | 4p, no player trades. Value net = win chance per seat (softmax); Expert Iteration 58% vs previous net; net+MCTS 60% vs MCTS (400 games, 1v1 comparisons) | paper | Output shape (one win chance per seat), ExIt loop |
| [settlers-rl](https://settlers-rl.github.io) (Charlesworth) | PPO, past-self pool, ~1 month 32 cores + GPU; not human level. Learned trading was a mess (bad offers, bad accepts) | no license | Lesson: don't learn trading end-to-end; save every checkpoint |
| [Eli6th/catan-rl](https://github.com/Eli6th/catan-rl) (Dec 2026) | 4p, first-to-7, **perfect information**. PPO stuck at 65% vs 3 heuristics despite 8x training; policy-pruned search with rollouts 82% | MIT, Rust | Lesson: plain policies plateau, search breaks through; top-K pruning |
| [jvstokes/catan](https://github.com/jvstokes/catan) (Dec 2026) | 2p: PPO then AlphaZero-style refinement, 487k-param board-graph net, 74/100 vs VINCO | MIT, Python/MLX | Board-as-graph net idea, calibration check |
| [fastcatan thesis](https://huggingface.co/s1nbo/fastcatan-agents) (TU Berlin 2026) | 4p with trades, win-only reward, league: vs Alpha-Beta DQN 31%, PPO 14.5%, AlphaZero 1.1% (1,000 games) | MIT | Warning: 40–145 GPU-hours of RL still lost to alpha-beta |
| [alpha-zero-general](https://github.com/cestpasphoto/alpha-zero-general) | CPU AlphaZero, Catan 2–4p, hidden info respected, 1 offer/turn; "90+% vs a simple greedy player" | PolyForm **Noncommercial** | Trade-offer menu design (1–3 for 1–3) |
| [HexMachina](https://arxiv.org/abs/2506.04651) 2025 | LLM-evolved code, 54% vs AlphaBeta, 2p | paper | Nothing (paid API) |
| Guhe & Lascarides 2014, Keizer et al. 2017 | JSettlers trade/persuasion studies; persuasion offers raised win rate vs humans | papers | Humans accept offers that look fair; keep offers simple |
| [Teuber, catan.com 2009](https://www.catan.com/sites/default/files/2021-08/How%20Good%20Should%20an%20Artificial%20Intelligence%20in%20an%20Electronic%20Catan%20Game%20Be%3F.pdf) | Strong no-cheat AI made players say the dice were rigged | essay | Show fairness (open dice seed, fair test), never target the human |
| Colonist.io bots | No published method; players report exploitable trading | — | The trade-spammer test |

No trained weights fit our rules and inputs, so none are reused. No Kaggle Catan bot found.

## Evidence
| Fact | Grade |
|---|---|
| Hard self-play: **1.34 games/s** (4p), 1.73 (3p) per Node process; Medium 7.1/s; 562 moves, 72 turns per 4p game | measured 12-15, laptop, 1 process, 40 s, throwaway script |
| Hard decision 1.27 ms avg; engine `apply` ~0.06 ms per move; Hard evaluation 18–32 µs; full JSON copy of a state 0.3–0.7 ms (8 KB) | measured 12-15 |
| Repo `catan-statistics` is **public** | measured (`gh repo view`) |
| Actions, public repo: free standard runners, 4 CPU / 16 GB, 6 h per job, 20 jobs at once | documented ([runners](https://docs.github.com/en/actions/reference/runners/github-hosted-runners), [limits](https://docs.github.com/en/actions/reference/limits)) |
| A runner core is about as fast as a laptop core | reasoned (measure in phase 0) |

## What exists today
Easy / Medium / Hard (value function + one-turn look-ahead; 45.9% vs 3 old Hard). `tests/arena.js` (seats rotated, Wilson interval), `tests/ai-fair.test.js` (no peeking), `tests/ai-speed.js`. Engine is pure JSON; `E.view` hides hands. Note: discards are logged as counts only, so card counting must keep uncertainty.

## How Expert decides (the build)
- **What it knows:** board, public log, own hand. **Card counting:** per opponent, a set of up to ~128 weighted possible hands, updated from every log line (production is public, builds show costs, trades, monopoly counts; steals and discards add uncertainty). Dev cards: unknown, sampled from what is left.
- **Search:** sample ~8 worlds (opponent hands, deck order) from the beliefs; in each, list my turn plans (builds + bank trades + dev cards, as Hard does), keep the top ~6, look through the next dice roll and opponents' replies (Hard's fast policy), then score with the evaluator (hand-made in phase 1, network from phase 2). Average over worlds. Runs in a Web Worker with a time cap.
- **Other decisions:** setup (search over the snake order), robber + steal (search; treats every seat alike, never "the human"), discard, free roads, monopoly / year of plenty, knight before the roll.
- **Trading (phase 4):** *Answering:* accept only if my win chance rises **and** by at least as much as the partner's (stricter if the partner leads). *Proposing:* score each 1:1, 2:1, 1:2 offer by my gain × chance of acceptance (computers: known; humans: learned from what they declined this game). Max 2 offers a turn, as today. Spamming offers at Expert can't help: every offer is judged the same way.
- **Network:** inputs per corner / edge / tile + per-player numbers; output one win chance per seat; player count as an input (3p and 4p in one net; 5–6p keep phase 1). Small MLP or board-graph net, ~100k–300k weights (0.1–0.3 MB int8), plain JS.

## Derived inputs (hand-made features)
Decision: give the network the raw state **and** the site's own numbers, reusing the exact code so the inputs match what the page shows. Exact facts can't mislead; Tim's weighted odds go in as an *opinion* the network may override.
| Input | Code reused | Cost per position (laptop) |
|---|---|---|
| Production odds per player × resource (dice odds, robber) | `AI.prodOf` (js/ai.js) | 5.7 µs for 4 players (measured) |
| Weighted odds (board scarcity) | `TrackerWeights.weights` (js/weights.js) | 1.6 µs (measured) |
| "Mine" odds per player | `W.personal` + `W.openDots` (as app.js / advice.js) | 33 µs for 4 (measured, uncached); cache until a build changes it |
| Port rates per resource | `E.rate` / `E.portsOf` | < 1 µs (reasoned) |
| Longest-road lengths, army sizes, distance to each title | `st.roadLen`, `st.army` | ~0 (kept by engine) |
| Road distance to best open corners | `distFrom` (js/ai.js) | ~5 µs per player (reasoned, part of the 18–32 µs evaluation) |
| Hand counts, card-counted hand estimate, dev cards held | belief tracker | ~0 (updated per log line) |
| Hard's own score of each seat (opinion) | `AI._x.evalX` | 18–32 µs per seat (measured) |
Total ~60–150 µs per position on the laptop, ~3x on a phone (reasoned): fine for ~2,000 evaluations a move. Hard itself uses a different scarcity formula (`weights` in ai.js); the net gets Tim's weights.js numbers. **Ablation (phase 2):** same data and compute, net with vs without derived inputs; keep whichever wins the arena (≥ 2,000 games) and note training speed.

## Options
| | Option | Cost | How it fails |
|---|---|---|---|
| A | Auto-tune Hard's weights | 1 session | Small gain; a ceiling (Catanatron tried Bayesian tuning: "too slow and ineffective") |
| B | Search + card counting, hand evaluator (Catanatron AlphaBeta, fair) | 2 sessions | +a few points only (53–47 in Catanatron) |
| **C** | **B + value net trained by self-play league** | B + ~4 sessions + Actions hours | Net may not beat the hand evaluator; inputs must match exactly |
| D | Pure RL policy (PPO), no search | Weeks of compute | Plateaus (Eli6th 65% wall; fastcatan PPO 14.5% vs alpha-beta; Catanatron's failures) |
| E | Adopt an outside engine/net | License + rule mismatch | GPL / no license; our rules (discard counts, 5–6p, house rules) differ |

## Recommendation (ranked)
1. **If only one thing is built, build B (phase 1)**: card counting + sampled-world look-ahead. It ships on its own and is the frame C needs.
2. Then C (phases 2–3), then trading (phase 4).
3. A only as a side quest; D and E not at all.

## Review fixes (plan-reviewer, 2026-12-15; code claims spot-checked)
**Blockers, settled before phase 0:**
1. **Search cost.** Opponent replies by Hard's policy cost ~1.27 ms a decision × ~8 per turn × 3 opponents ≈ 30 ms per line; 8 worlds × 6 plans ≈ 1.5 s on the laptop before dice branching (~4.5 s on a phone). So v1 starts at **4 worlds × top 4 plans, dice expected (not branched), opponents replied to by a cheap "build what you can afford" rule**, and phase 0 measures cost per move and sets the final depth from that. Arena timing uses the measured per-move cost, not 50 ms.
2. **Own state copy.** `cloneLite` (ai.js 286) shares `deck`, `rolls` and `offer` with the live game; an applied roll (`st.rolls[t]++`, engine.js 428) or a buy would corrupt the live dice chart and deck. Expert gets its own `cloneSearch` that copies those too.
3. **Card counting from a 40-entry log.** `st.log` keeps 40 entries (engine.js 217), and undo/reload rewind it. The tracker is **per game and per seat** (keyed on the game, not a module variable), reads new entries by `e.n`, detects gaps/rewinds, and then falls back to "hand counts only" until it resyncs. Belief = known cards + an unknown pool per opponent (not 128 weighted hands); phase 1 compares counting vs counts-only.
4. **Fairness hole.** Computers get the full state, and the full log shows the stolen card (`r`, engine.js 473). Expert is given **`E.view(st)` for its seat** only, and `ai-fair.test.js`'s `hide()` must also blank robber `r` in the log (test fails against a peeking Expert before it counts).
5. **Repeatable tests.** Tests and Actions use a **fixed search budget** (node count); the time cap applies only in the page. **Same strength on every device:** the page uses the same fixed budget, sized so an iPhone finishes in ≤ 1.5 s; a laptop just finishes sooner. The time cap is only a safety net (it returns the best move found so far), so the arena numbers are the numbers Tim plays against on his phone.

**Should-fix, now part of the plan:**
6. **Tim's real table gate:** one Hard (and each exploiter) vs 3 Experts, upper bound **below 25%**, in addition to Expert vs 3 Hard.
7. **v1 trading:** uses Hard's offers and answers (`MAXOFF` 2) plus "accept only if the partner gains less than me". Wired explicitly (today a new level falls to Medium's `answer`, ai.js 579).
8. **Exploiters defined:** trade spammer = 3 offers a turn (the engine maximum), takes any accepted offer that helps it; robber-hater = always robs the Expert seat; 7-hoarder = never builds below 8 cards, to bait Expert's robber/discard logic. Each is compared against the same bot's rate vs 3 Hard.
9. **5–6 players and house rules:** small arena at 6p and with `--rules` (friendly robber, 8 and 13 VP): speed cap met and not worse than Hard.
10. **Online:** Expert hidden from online rooms in v1 (app.js 1059 / adapter.js would turn it into an empty or Medium seat).
11. **Phone speed:** WebKit at 393 px still runs on the laptop CPU; one real iPhone timing via a benchmark link Tim opens.
12. **Web Worker:** async move in `scheduleBots` with a stale-state check, fall back to Hard on timeout/error, worker script versioned with `?v=N` alongside the engine.
13. **CI maths:** `arena.js` caps `--procs` at 2 (line 25); raise the cap for Actions (4 cores) and redo job-hours from measured speed.
14. **Search score:** my `evalX` minus the best opponent's `evalX`, until the network (one win chance per seat) replaces it.

**Cut:** CatBot from the phase 0–1 gates (Hard is already built on Catanatron's value function); keep the optional Catanatron bridge. Frozen Hard = one copied file, as in `tests/baseline-ai.js`.

**Strength, revised (reasoned):** v1 **~26–29%** vs 3 frozen Hard (option B gave "a few points" in Catanatron); 4,000 games only show it clear of 25% at ~26.4%+, so the arena may need ~8,000. v3: **~30–38%** (Deep Catan gained 8–10 points head-to-head); the older 38–50% had no support. Phase 3 compute likely ~3x the estimate below (~1,200 CPU-hours).

## Built for later: knobs, personalities, saved versions (Tim 2026-12-15)
> Tim: "if we wanted to create a variety of AI's like a easy, medium, or hard (max difficulty) AI, or even different personality types (agressive, emotional, passive, etc. to maybe be on their own or even go along with the difficulty ... Also, I think maybe saving the AI periodically (don't save like 50, just a few) so we can see our progress in development and also use them later"

Built in from phase 1 (cheap now, costly to retrofit); **what reaches the menu is Tim's call later, nothing changes on the site from this:**
- **One Expert, three knobs:** `budget` (how far it searches), `slip` (chance of picking the 2nd/3rd best move, scaled by how little it loses), `style` (a small set of weight nudges). Max difficulty = full budget, slip 0, neutral style. Lower settings give an easier ladder from the same brain.
- **Styles (first set):** *aggressive* (robber and army first, blocks the leader hard), *builder* (expansion and roads), *trader* (offers more, accepts closer deals), *cautious/passive* (spends early to avoid 7s, avoids conflict), *grudge* ("emotional": robs back whoever robbed it last; applies to every seat alike, so it never targets the human). Phase 1 = weight nudges on the hand evaluator; phase 2+ = a style input to the network or a small bonus on the search score, never a change to the win-only training reward.
- **Styles also help training:** they join the phase-3 league as varied opponents and as extra exploiter tests.
- **Saved versions (milestones, not every checkpoint):** keep ~5–8 in the repo, < 1 MB each: frozen Hard, v1, the first net, and each net that passes a phase-3 gate at a big step (kept every ~5 iterations, plus the final). Other checkpoints live only as Actions artifacts (they expire). A `tests/ladder.js` run plays the milestones against each other for a strength-over-time table in `docs/ai-strength.md`. The same milestones are ready-made difficulty levels.
- **Gate impact:** ship gates are measured at max difficulty, neutral style. Each style must still beat Hard (no gate beyond that).

## Tracking: game data and difficulty over time (Tim 2026-12-15)
> Tim: "how do you think building these Ai and whatnot affects tracking the game data ... This is also valuable so that we can measure the change in difficulty between the AI over time."

**Today (read from code 12-15):** the `_profile` kit 2.0 (js/profile.js) keeps one record per game in localStorage only: level (`l`), opponents' levels (`o`), players, seat, variant, seed, challenge flag, result, time played. Catan has Elo off (`elo: false`, app.js 1478). **Gap:** a level is just a name, so when Expert improves (v1 → net → later nets) its games all land under "expert" and the change in difficulty is invisible.

**Plan:**
1. **Version tag on every game.** Each computer seat records a build tag, e.g. `expert@v1.0/b400/s0/neutral` (milestone, budget, slip, style); Easy/Medium/Hard get `hard@2026-12`. New optional field in the game record (`b`, per seat). This is a change in the **`_profile` kit** (shared by every game, additive: old records stay valid), bumped and copied to games as the kit rules say. Level ids stay stable, so My stats keeps working.
2. **Two scoreboards, kept apart:**
   - **Computer vs computer (measured, exact):** every arena and the milestone ladder (`tests/ladder.js`) write a JSON file per run (`docs/strength/<date>-<build>.json`: build, opponents, games, wins per seat, 95% interval, seed range, commit) and one line to the table in `docs/ai-strength.md`. From these, one **rating per build** (Elo-style, fixed anchor: frozen Hard = 1500), so "v2 is +80 over v1" is a measured number.
   - **Tim vs computer (real world):** his game log split by build tag: win rate and fair-share comparison per build, challenge games counted separately. This is the only measure of "can a human keep a winning record".
3. **Difficulty knobs measured too:** each shipped knob setting (easier levels, styles) gets its own ladder rating, so "Medium" means a measured strength, not a guess.
4. **Data safety:** Tim 12-15: "I really don't want any data being deleted ... I don't want to manually export/backup data". Automatic cloud copy under his Google account for every game: `_profile/docs/cloud-backup-plan.md`.
5. **Full replays of games vs Expert (added 12-15, Tim asked whether everything about a game is saved).** Today only a ~170-byte summary is kept per game (gamelog.js `details`: players, seat, levels, rules, scores, turns, towns/cities/roads, knights, cards collected, dice luck, robber hits, trades); the board, dice and moves are gone when the game ends, and Catan doesn't even pass the seed (`sd`) it has a slot for. Plan: for every finished game with an Expert seat, keep a **replay** = rules + seed + build tags + the list of actions (engine is deterministic from seed + actions, so the whole game can be rebuilt). Est. ~3–8 KB a game (reasoned: ~560 moves, compact codes); **Storage (12-15):** not localStorage. Every game site is on the one origin `timothyhadfield.github.io`, so they all share one ~5 MB localStorage, and the summary logs already live there (Catan's cap alone is 3,000 × ~170 B ≈ 0.5 MB). Replays go in **IndexedDB** (Safari allows far more per site, a share of the phone's free disk), packed small (~1–3 KB a game), with `navigator.storage.persist()` requested; keep all challenge games and the latest ~2,000 others. 1,000 games ≈ 3 MB (reasoned). Safari wipes a site's stored data after 7 days without a visit unless the site is opened from the Home Screen. Tim 12-15: no data may ever be lost and no manual export: replays and logs get an automatic cloud copy, plan in `_profile/docs/cloud-backup-plan.md`. Uses: (a) replay the games Tim won to find what beat it (feeds the exploiter tests), (b) per-build record with exact positions, (c) later, optional training data from human games (the plan currently says no human data; that stays until Tim decides). Included in export/import.
6. **Not decided (Tim's call, plainest default until then):** how any of this shows on the site. Default: nothing new on screen; the data is recorded so a "strength over time" view can be built later.

## Phases (each ships on its own, or ships nothing)
**0. Bench.** Freeze today's Hard (`tests/hard-2026-12.js`). Test-only bots: Catanatron-style ("CatBot", our own JS from its feature list), exploiters (trade spammer that sends every offer and takes the best; robber-hater that always hits Expert; 7-hoarder). Arena gets mixed tables + `.github/workflows/arena.yml` (matrix over seed ranges, ≤ 10 jobs, merged report). *Done when:* frozen Hard vs 3 frozen Hard on Actions, 4,000 games, interval covers 25%; runner speed measured.

**1. Expert v1 (option B).** *Done when:* 4p ≥ 4,000 games vs 3 frozen Hard, lower bound > 25% (target ≥ 33%); 3p ≥ 3,000 games, lower bound > 33.3%; vs 3 CatBot lower bound > 25%; no exploiter beats its own baseline rate by a clear interval; `ai-fair` test passes for Expert; ≤ 1.5 s per move (95th percentile) in WebKit at 393 px in a Worker.

**2. Value net.** Data: ~200k mixed-table games (Hard, Expert v1, CatBot) on Actions, label = who won only. Trainer: PyTorch CPU on the runner or laptop; weights exported to JS; a test checks JS and PyTorch outputs match. Ablation of derived inputs. *Done when:* net predicts winners better (log-loss, held-out games) than `js/winodds.js`; Expert v2 beats v1 head-to-head (≥ 4,000 games, interval clear) and still clears phase 1's bars.

**3. Self-play league (Expert Iteration).** Search + net play; net learns the search's values and the final winner. Opponents: 50% latest, 20% older snapshots, 15% frozen Hard, 10% CatBot, 5% exploiters. Reward = win only. Milestones saved (see "Built for later"), other checkpoints as expiring Actions artifacts. Each iteration ~5,000 games. *Gate per net:* beats the previous best (≥ 2,000 games) **and** not worse vs frozen Hard, CatBot and exploiters. *Done when:* no gate passes for 3 iterations in a row; ship the best.

**4. Trading brain.** *Done when:* Expert with trades beats Expert without (≥ 4,000 games, Hard seats trading); the trade spammer gains nothing from spamming (its win rate within interval of a non-spamming copy); offers stay ≤ 2 a turn.

**Optional:** Catanatron stdio bridge: Expert (trades off) vs real Catanatron AlphaBeta in its own engine, as an outside check.

## Training time on GitHub Actions (reasoned from measured speeds)
- Phase 2 data: 200k Hard-speed games ÷ (1.34/s × 4 processes) ≈ 10 job-hours → one wave of 10 jobs × ~1 h.
- Search games (Expert at ~50 ms a decision for all seats): ~28 s a game → ~3,000 games per 6-h job. One phase-3 iteration (5,000) ≈ 10 jobs × 1 h; 20 iterations ≈ 400 CPU-hours ≈ 2–3 weeks at a few waves a week.
- An Expert arena (4,000 games at the real time cap) ≈ 20 CPU-hours → 10 jobs × 2 h.
- Data stays in the job; only weights (< 1 MB) and reports are kept.

## Expected strength (reasoned)
v1: ~26–29% vs 3 frozen Hard. v3: ~30–38% (revised after review; was 30–35% / 38–50%). Against humans: unknown until Tim's challenge log; dice luck means even a much better player loses many single games.

## How this could be wrong
- **Luck caps it:** the hard part is "no human beats fair share long run", which only the challenge log can show.
- **Nets may not beat the hand evaluator** (Catanatron, fastcatan both saw this). Phase 1 still ships.
- **Card-counting errors** after unseen discards and steals may mislead the search.
- **Arena vs bots ≠ vs humans:** humans trade differently; trading rules are tuned only on bots and exploiters.
- **Runner and phone speed** are estimates until measured.

## Deliberately NOT planned
Copying GPL, noncommercial or unlicensed code into the site. Learning trades end-to-end. PPO-only. LLM agents or paid APIs. Human game data. Kaggle GPU. ONNX runtime in the page (size). A net for 5–6 players. Expert in online rooms (later). Changing Easy/Medium/Hard. Chat-style negotiation.

## Questions for Tim (recommended answers)
a. Name the new level "Expert"? · recommended: yes.
b. Expert's trade offers look exactly like today's computer offers (same picture, at most 2 a turn)? · recommended: yes.
c. Credits in the repo only (a NOTICE naming Catanatron, Deep Catan, Eli6th etc. as design sources), nothing on the site? · recommended: yes.
d. Should several Expert computers ever gang up on the human? · recommended: **no**: every seat is treated alike (Teuber's rule; keeps it trustworthy).
e. Go on phases 0–1? · waiting for your "go".
