# Learning to win: the pilot

## AUDIT 2026-12-30: NOT STARTED
`process-auditor` said don't start, and the coordinator agrees. **Nothing of this pilot gets built.** The plan below is kept as it was written; where it differs, this block counts.
- **HexN started from a copied net like ours:** PPO self-play over about 1.4M games gained 0.04 points (-0.74 to +0.82); search at play time gained 6.3 (5.2-7.5). This pilot would be about 0.2M games (calculated).
- **real1's averaged jobs learned from 3.08M choices (measured),** not 3.5M to 4.9M.
- **The "10 to 20 times" for (a) holds only against games played to the end.** Stopped at my 2nd next turn, the noise per pair is 0.09 instead of 0.41 (measured on smoke1) and it is about 4 times cheaper: (b) is then level with or ahead of (a).
- **The spread between moves,** weighted by the policy, is about 0.67 points (0.47-0.86) by the win output; tiny sample. `leak1` as designed couldn't have settled mark B.
- **The bars were too weak:** the look wrongly stops a net that is 0.5 points up at that point 15% of the time. The exam fails a true +0.5 69% of the time and then shelves the method. A net that lost nothing fails at least one no-loss check 44% of the time. 8 points gets too few choices to blame the method.
- **If the pilot comes back:** 32,000 games at the look, 64,000 at the exam, no verdict on the method from 8 points, and a reason why it should beat HexN's result.
- **Next instead:** look-ahead with the teacher setting (`own-deep`), 1 with against 3 without. A pass leads to a plan that copies the look-ahead's choices.
- **Mark C is answered** (`aids-cheat`, run 52743853996, checked; 1 against 3 plain v4.2, 4,000 games each): v4.2 seeing true hands 25.3% (24.0-26.7), development cards 26.5% (25.2-27.9), both 27.4% (26.1-28.8).

Written 2026-12-30 on branch `own-aids`. **PLAN ONLY. NOTHING IS BUILT OR STARTED.** The coordinator reviews it and `process-auditor` checks it first.
This is step 3 of `own-net-plan.md`. [M] = measured, [R] = reasoned or calculated from measured numbers, not seen.
Tim's goal: "nearly impossible to have a winning record against in the long run, no matter the human."

**In short:** our network plays itself on 4 computers for 2 x 2.5 hours and learns only from who won. It learns from about 31M choices, 6 to 9 times what the
Good Settler (GS) try had. One exam at the end can see a gain of 1 point. My own guess of a pass is about one in three [R].
## 1. Start, opponents, reward
- **Start:** v5.0 (net S, 611,952 weights, run 52555582770). 26.25% vs 3 GS (24.9-27.6), 36.6% vs 3 v4.2, even = 25% [M]. **[MARK A: another start net]**
- **Tables:** 80% standard, 20% to 8 points (section 5). Two seats learn, two don't. The seats are drawn at random.

| the two other seats | share of tables | why |
|---|---|---|
| both v5.0 | 60% | as strong as GS and far faster (Tim's point) |
| older copies of the learner (one saved every 30 min) | 30% | so it doesn't learn a trick that works only on v5.0 |
| one v4.2, one v5.0 | 5% | another style. 0.7 s a seat-game, the slowest of all [R from M] |
| one GS, one v5.0 | 5% | another style. 0.57 s a seat-game [R from M] |

- **GS is the exam:** its exam boards use seeds that no training game and no choice of settings ever touches.
- **Reward:** 1 for a win, 0 for anything else (also at the turn limit). Nothing for points, cards or trades.
- **The copying loss fades out:** a pull towards v5.0's own odds (not GS's: no stored teacher games needed). Full at the start, a straight line to 0 after 60% of the learning, then off. It stops the net from forgetting good play while the win signal is still mostly noise.
- **Learners draw their moves** (some chance for the second-best), all others play their best move. Exams: always the best move.

## 2. The method

### How noisy is it?
- A seat's result at even strength has a spread of 0.43. With a win estimate that explains 19% of it (GS's after fitting [M]; ours not measured) 0.39 is left [R].
- One choice matters little. Drawing at full temperature won GS 43.5% where 50 is even, at half temperature 48.2% [M]: that is all of a seat's 75 or so choices together. My estimate for a typical choice between plausible moves: **0.5 win points** [R, the weakest number here; `leak1` measures it. **MARK B**].
- So about (0.39 / 0.005)² = **6,000 choices for one thing learned** as clearly as its noise, and a network must learn thousands of things. That is 10M to 100M choices [R]. It fits what is published for Catan: hundreds of millions (`own-net-plan.md`).

### Why the GS try (real1) gained nothing, and what is different
50.0% against one job, 50.9% (49.3-52.4) and 50.3% (48.8-51.9) against untuned GS after 2.5 h [M]. It stopped at its first gate; its notes leave open whether it was too short.

| | GS try | here |
|---|---|---|
| choices learned from | 3.5M to 4.9M (110-150 a second, 4 jobs) [R from M] | about 31M |
| size of a step | policy moved 0.0009-0.0015 a round, guard at 0.02 [M]: very timid | rate set in step 0 to move 0.005-0.01 a round |
| win estimate at the start | GS's own, overconfident; explained 7-13%, then 19% [M] | trained on 30M choices with real results; AUC 0.77 [M] |
| what is left to find | GS probably came out of such training already (not checked) | ours is a copy: 14% of its moves differ from GS's [M], never corrected by results |
| the exam | could see 2 points or more | sees 1 point |

- With 4M choices the noise above allows some 700 things to be learned; with 31M about 5,000 [R]. **If that estimate holds, real1 would have looked flat whether the method works or not.**
- **What isn't different:** it is the same family of method, and nobody has shown a gain with it on our tables. A flat pilot is quite possible.

### The two ways compared, per job-hour
| | (a) policy gradient, win estimate as baseline | (b) play look-ahead moves to the end, copy the better one |
|---|---|---|
| what an hour gives | 1.7M choices, each judged by one result (noise 0.39) | 65,000 played-on half games [M] = 32,000 pairs (noise about 0.5) |
| to tell moves 2 points apart | happens in the net, over many like positions | 2,500 games a move = **13 decisions an hour** |
| to tell 0.5 points apart | the same | 40,000 games a move = less than 1 an hour |
| information, same scale | **about 10 to 20 times more** (a drawn move tells 4 to 11 times less than a planned pair; counted) | 1 |
| weak spot | noise; can drift into tricks | cost; "better" moves are mostly luck when few games are played |
| what we saw | real1 flat, but too short to tell | looking one step ahead with GS's estimate: 26.05%, missed [M] |

- Cutting (b) off after a few turns and trusting the win estimate makes it about 10 times cheaper with less noise, so about level with (a) [R]. But then it rests on the win estimate, and (a) can trust that same estimate for its own noise reduction.
- **Choice: (a).** (b) is better only where one *rare* kind of decision loses a lot (2 points or more each time). **[MARK B]** If `leak1` finds such a kind, its played-out answers are added as extra lessons for that kind, in the next plan, not here.
- (b) isn't lost: look-ahead *while playing* is own-deep's own test, and it works on top of whatever net comes out of this.

### Settings (fixed; step 0 may set only the three in bold)
Clipped policy gradient (0.1), one pass, 16,384 choices a round, groups of 512, half temperature (**or 1**, if v5.0 loses under 1 point by it), noise reduction over later choices
(**lambda 0.95 or 0.99**, whichever leaves less error on held-out games), **rate** as above, a round is thrown away when the policy moves over 0.02. Win estimate: fitted on first
games with every fifth game held out, before the policy moves (in the GS try it learned 50 games by heart [M]). 4 jobs share the mean of their weights every 15 minutes.

## 3. Speed: what one computer does
| | slow (EPYC 7763) | middle (Xeon) | fast (EPYC 9V45) |
|---|---|---|---|
| questions a second, 4 processes | 1,540 (JS; C++ fix not timed) [R] | 3,540 [M, smoke1: 1.13 ms all included] | 8,700 [M: 400 games in 0.3 min] |
| choices to learn from a second (77% have a choice, 2 of 4 seats plus the copies' tables count as 0.6) [R] | 710 | 1,640 | 4,000 |
| the same with 5% v4.2 and 5% GS [R] | 450 | 1,040 | 2,500 |
| learning a second: 1,009-1,241 when copying [M], less the pull to v5.0 [R] | 770 | 850 | 920 |
| **both, one after the other** [R] | 284 = 1.0M an hour | **470 = 1.7M an hour** | 670 = 2.4M an hour |

- 4 jobs x 2 rounds x 2.25 useful hours = 18 hours = **31M choices (18M to 43M)** [R]. GS try: 110-150 a second [M]. Playing with JS nets instead: about half [R].
- Exams: ours against ours 8,000 games in 63 min with JS [M], about 15 min in C++ [R]. Against 3 GS 1,000 games = 0.48 job-hours, against 3 v4.2 0.61 [M].

## 4. The pilot: at most 40 job-hours, at most 6 jobs at once
Inside the 18 unfinished jobs over all our runs; own-wide goes first; count before every push. 5 h is under GitHub's 6 h; every job saves every 15 minutes.

| step | what | job-hours |
|---|---|---|
| 0 | build checks, speed, three settings | 4 |
| 1 | 4 jobs x 2.5 h | 10 |
| look | 1 new vs 3 v5.0, 8,000 games | 0.5 |
| 2 | goes on, 4 jobs x 2.5 h | 10 |
| exam | all of the table below | 13.1 |
| spare | one failed job | 2.4 |

**Step 0 must show, or nothing starts:**
1. PyTorch, JS and C++ give the same odds within 0.0001 on 2,000 positions; the stored odds match; a planted fault fails.
2. **A planted task is learned:** with the reward changed to "bought a card in this game" the share must rise clearly in 20 minutes; with rewards shuffled between games it must not.
3. Fitting the win estimate leaves the moves untouched. Hidden cards swapped: same input.
4. Learned from at least 250 choices a second on the machine it got. Under that: stop, report the budget again.
5. Reported: how much of the result our win estimate explains, what drawing costs, which three settings were taken.

**A job stops itself and saves** when: a number isn't finite; three rounds in a row are thrown away; the win estimate explains under half of what it did at the start for
30 minutes; games get 25% longer or shorter; over 1% of games hit the turn limit.

**Look after step 1:** 25.0% or more = go on. Under 25.0% = stop, spend nothing more. (No gain goes on half of the time; a true 26% goes on 98% of the time; a true 24% 2% [R].)

**The exam, once, on the final mean net only (never the best of several):**
| table | games | interval | bar |
|---|---|---|---|
| **1 new vs 3 v5.0** | 16,000 | ±0.67 | **lower bound above 25%**. A true 26.0% passes 83% of the time, 25.5% 31%, no gain 2.5% |
| 1 v5.0 vs 3 new | 16,000 | ±0.67 | reported only |
| 1 new vs 3 GS; v5.0 on the same boards | 4,000 each | ±1.9 on the difference | lower bound of the difference above -3. No change passes 87% of the time (80% in the next two rows), a true loss of 3 passes 2.5% |
| 1 new vs 3 v4.2; v5.0 on the same boards | 4,000 each | ±2.1 | the same, -3 |
| 1 new vs 3 Hard; v5.0 on the same boards | 4,000 each | ±2.1 | the same, -3 |
| 8 points: 1 new vs 3 v5.0 | 16,000 | ±0.67 | own bar: lower bound above 25% |
| 8 points: 1 new vs 3 v4.2 | 4,000 | ±1.3 | reported next to 22.7% (20.9-24.5) |

Intervals: ±0.95 at 8,000 games counted by board [M]; the rest scaled from it [R], and playing the same boards may make the differences tighter. The three "no loss" bars together
fail a net that lost nothing about four times in ten [R]; so **one** miss by less than 1 point is played again once with 8,000 new games, outside this budget, after the review.

**What each outcome leads to (fixed now)**
| outcome | next |
|---|---|
| passes at 10 points, nothing lost | write the big run's plan, its size taken from the gain per million choices seen here; auditor first. Not started by itself |
| 8 points passes, 10 points doesn't | the method works, but v5.0 has little left to find at 10 points: use it for the tables GS can't teach (8 points, 2/5/6 players, wild); at 10 points look-ahead |
| beats v5.0 but loses to GS, v4.2 or Hard | it learned to beat itself: nothing ships; more kinds of opponents before any longer run |
| neither passes | the gain at 10 points, if any, is under 1.4 points (upper bound) for 31M choices. **No "a bit longer".** Learning to win waits; job-hours go to look-ahead and the leaks. Only a changed method, with a reason, comes back |
| stopped at the look, or worse | look for a fault first (planted task again on the trained net); no second try without the lead |

Bar C (better than GS, 8,000 games both ways) isn't tested here: a gain of 1 point is too small for it.

## 5. Other tables
- **8 points: in, 20% of the tables.** Our net wins 22.7% there against v4.2 and GS is no teacher (25.4%, not shown better than v4.2) [M]. So this is where most is left to find, and shorter games are cheaper and less noisy. It is also the test of the method itself: if even this doesn't rise, the method is at fault, not the room left. Cost: a fifth of the lessons.
- **3 players: later.** Ours is already level or better than GS there (35.5% vs 2 GS, 33.4-37.6; even 33.3) [M], and the wide net trains on it.
- **Wild tables, 2, 5 and 6 players: later.** They need the wide net's inputs and each has few games. They come after a pass, as shares in the big run.
- 13 points, no trades, open trading: the wide net copies those from GS first.
## 6. What the running tests would change
| mark | waiting for | if so | if not |
|---|---|---|---|
| **A1** | `aids-twins` (run 52743906923) | with the aids clearly better in both twins: start from a v5.0 grown with them (zero effect at first), the aids learn here too, about 5% slower [R] | clearly worse or no difference: start without them. The sure-win check isn't used while learning, but in every exam on neither side |
| **A2** | wide comparison and big run (`own-wide`) | the wide net passes its bars and isn't worse at 10 points: it is the start **and** the v5.0 in the tables above; 3-player tables could then come in at 10% | v5.0 stays. The pilot doesn't wait for the wide run: a pass can be repeated from another start |
| **B** | `leak1` (seed 5000) | plausible moves lie 1 point apart: 4 times fewer choices needed, better odds. One rare kind loses 2 or more points each time: see section 2 | plausible moves lie under 0.3 points apart: at least 3 times more choices are needed (17,000 for one thing). **Then this pilot is too small and doesn't start** |
| **C** | `aids-cheat` (run 52743853996) | seeing all hands wins a lot against v4.2: reading hands is worth lessons, so show the hands to the win estimate while learning (never to the player) | as the first two tests say (true hands 25.46% against three without, 24.52-26.43 [M]): leave it out |

**So `leak1` is the one result to wait for.** The others change the start, not the plan.
## 7. Rules and seeds
- GS's code and weights and all games stay on the runners. Only our own nets and totals come back. $0. Nothing goes on the site from this pilot.
- Practice seeds 6000-6049 (step 0 and the look), exam seeds 6050-6099, training boards from 20,000,000. The exam seeds are used once.
- Every workflow file is read with a YAML reader before a push. A new net's games are run through the existing tests of `js/own/` first.

## Not verified
- 0.5 win points a choice, the pair noise of 0.5, and so "6,000 choices for one thing" and "10 to 20 times": estimates that may be off by several times. `leak1` and step 0 replace them.
- Speed with playing and learning in one job, the C++ net on the EPYC 7763 after its fix, and the C++ net with new weights every round.
- That averaging 4 jobs helps: the GS try measured 50.0% (49.0-50.9) against one job. Here it only serves to learn from more choices in the same time.
- Whether a gain against v5.0 means a gain against people. No test here says anything about that.
