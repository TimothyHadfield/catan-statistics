# Teach the fast network what its own look-ahead chooses

Written 2026-12-30, 13:00; changed the same day after the audit. *M* = measured, *C* = calculated from measurements, *G* = reasoned or a guess.

**ROUND 1 RESULT (12-31): one against three v5.1, 40,000 games each: A 27.61% (27.20 to 28.02), A-half 27.30%, B 24.66%; A minus B +2.95 (2.43 to 3.48); A minus A-half +0.32 (-0.21 to 0.85). Both bars cleared; the auditor is next.** Details: top of `own-deep-plan.md`.

## AUDIT, 2026-12-30: START WITH CHANGES. This block rules over everything below it
**Approved by Tim** ("the look ahead training seems smart and really nice, so let's do it if you recommend"; "do whatever you think actually needs to be done in the order you would recommend").
**The first round starts by itself when all hold:** (1) look-ahead gains, lower bound above 0, against both GS and v4.2; (2) v5.1 is on main, and it is the player in labels, games and exams; (3) the mix keeps at least
18.4 of the 20.1 points in our own calculation. If only one opponent passes or the mix can't get there: stop, report.

1. **The mix was the biggest flaw.** The old rows and the "stay" rows taught the old move on the very questions look-ahead comments on. *C* on the leak map (`node tools/own/soft.js --mix`), points a seat and game a
   perfect student keeps: labels only **20.1**; the first mix **12.0 (10.4 to 14.2)** (the auditor: 12.1); **the final mix 20.1 (17.4 to 23.5)**, bar 18.4. Final mix, of each step: 30% questions with a look, 10% stay, 60% old GS.
   Stay and old rows teach the MOVE only where look-ahead wouldn't look (one move has 90% or more, or only one has 2%). For old rows the starting net decides that during training; elsewhere they teach the win output only.
   What this can't tell: how much a real net this small smears across the edge.
2. **First round 75,000 decisions**, about 17 job-hours in all. Nets A (75,000), A-half (37,500), B (own shares), 3M draws each, same win targets. 40,000 games each against 3 v5.1, same boards.
   **Stop if A's upper bound is under 25.5%, or A minus B isn't above 0 (lower bound).** Otherwise the auditor looks, then 300,000, with these 75,000 used again. A against A-half is judged in games too.
3. **No Hard tables** until look-ahead against 3 Hard beats plain on the same boards (2,000 games each, about 13 job-hours, run `deep-run/vhard`, seed 5085): lower bound not above 0 = they stay out. In the 75,000 they are out
   anyway: four own 62.5%, with v4.2 25%, with GS 12.5%.
4. **Hard bar for a trained net:** lower bound above -2 at 16,000 games (above -1 fails half the time for a net that lost nothing). **The exam without games informs, it doesn't stop the run.**
5. **The win output learns real results only** in this round. Reported: agreement with look-ahead's changed picks on boards learned from and on boards held out. T stays 0.01.
6. **Openings have boards of their own** (half of the boards, about 30% of the labels). If the openings tests pass (`open1`, `open2`): 30% of the boards, about 15% of the labels.
7. Correction: the "2.6 points lower" in section 2 came from a mix of 40% standard and 60% other tables, so it says little here.

**Shares of the labels, corrected by the leak map** (points lost a seat and game; what a look is worth, beside how often one is possible): first town 13%, second town 10%, first and second road 4% and 3%; build 17%,
offer cards 16%, bank 8%, offer 8%, end 5%, tile 4%, dev 4%, victim 2%, before the roll 2%, free road 1%, discard and answer under 1% each (they showed no leak). About 3 looks a seat and game, never above 10. Exact numbers: `tools/own/label.js`.

**Stored for later:** every answer's score in every world, in order, so the first 4, 8 or 16 worlds can be judged alone; questions and time a look. The leak map (64 worlds, all answers) says the same without the halving.
**For later, NOT to be built:** look-ahead on laptops only. Tim: "I don't want us to wait more than 15 seconds between our own turns, on fast play mode": all three computers' turns together, with the pauses (260 ms a move, 350 more after
a roll; `js/app.js:945-956`). The auditor wants it tested in that time-limited form.

**Built and tested 12-30** (planted faults seen caught): `tools/own/label.js`, `train.py --new`, `exam.js`, `keep.py`, `copy-part.js`, `.github/workflows/copy.yml`, `tests/own-train.py`. Found on the way: the input written down after the
answer had "no more offers this turn" already noted; fixed for labels and exam (the old GS data has it in a few rows, harmless there).

## Tim's words
"keep working on improveing the catan expert as much as you possibly can". Goal: "nearly impossible to have a winning record against in the long run, no matter the human."

## Why
- *M:* v5.0 with look-ahead (`t32p`: best 4 moves, 32 made-up worlds, 2 of my turns on) wins **39.05% (36.93 to 41.21)** against three v5.0 (even 25%, 2,000 games, `own-deep-plan.md`).
- *C:* it needs 2,700 questions a decision, about 50 s on a slow phone (20 ms a question). A network that picks the same moves by itself needs 1.
- *M:* more GS choices don't help any more (5M: 26.1%, 30M: 26.25% against GS), and the old Expert's gains from more self-play didn't add up (v3.15 vs 3 v3.10: 26.3%, 24.98 to 27.71). Look-ahead is the first teacher we have that beats v5.0 clearly.
- **Weak spot:** those three opponents were exact copies of the player it imagines. **Gate, from the runs now playing:**

| look-ahead minus plain, lower bound above 0 against | then |
|---|---|
| both GS and v4.2 | section 3 as written |
| only one of them | only section 5 (openings) goes on; back to the auditor |
| neither | this plan stops. The gain would only be "knowing itself" |

## 1. The data
**Whose games.** The positions must be the ones the new network will meet, so **v5.0 itself plays, and look-ahead only comments**: at a drawn position it is asked what it would do. In half
of those cases its move is also played, so that the games drift to where a better player gets. Every seat held by v5.0 is asked, not one: a decision costs the same in any seat (*C*), and four
seats give four times the positions a board.

| tables | share | why |
|---|---|---|
| four v5.0 | 50% | the strongest table we have |
| v5.0 with v4.2, 1-3 seats each | 20% | another way of offering and placing |
| v5.0 with Hard | 20% | v5.0 isn't better than v4.2 here (*M:* 64.9 to 65.7%), weaker players are nearest to people (*G*) |
| v5.0 with GS (weights only on the runners) | 10% | the outside check of what is good |
| wild tables | 0% | a v5.0 seat plays only the standard table on the site. Later, own question |

Limit: whoever sits there, the look-ahead still imagines v5.0 in every seat. A Hard's odd answers are not foreseen. Its advice there may be worse (*G*); section 3 has a bar against Hard for that.

**Which decisions.** How often a kind is changed is not how much it is worth. Win points gained a look, from practice1 (*C* from 2,460 decisions, wide intervals), beside the test's table:

| kind | changed (*M*) | looks a game (*M*) | gained a look | share of the new data |
|---|---|---|---|---|
| first town | 48% | 0.8 | **4.4** | 15% |
| second town | 24% | 0.7 | **2.4** | 10% |
| discard | 10% | 2.1 | 1.1 | 10% |
| first road, second road | 28, 19% | 0.7 each | 1.0, 0.7 | 5% each |
| before the roll | 25% | 1.3 | 0.7 | 5% |
| build | 18% | 4.9 | 0.6 | 15% |
| victim | 23% | 1.5 | 0.4 | 3% |
| offer, its cards | 16, 13% | 5.0, 7.9 | 0.3 | 19% |
| bank, dev cards | 18, 14% | 2.9, 3.2 | 0.2 | 6% |
| **robber tile** | 26% | 4.1 | **0.1** | 5% |
| end turn, answer, free road | 8, 19, 23% | 6.7, 2.6, 0.5 | 0.1 or less | 2% |

So the robber is changed often and gains little: many tiles are about as good. The running leak map (`leak1a`, `leak1b`, more decisions) corrects this table before any data is made. No more
than about 6 looks a seat and game: 45 looks at one game are 45 views of the same board, and playing more games costs next to nothing (*M:* a plain game takes 0.2 processor-seconds).

**What is stored.** For every answer tried: number, the network's share, its mean score, in how many worlds, the spread; the position; v5.0's shares of all moves; who won. So any target below can be
made later without looking again.

**The target: scores, not the chosen move.**

| | chosen move | **soft target (recommended)** |
|---|---|---|
| two moves 0.3 points apart | one is "right", the other "wrong": learns noise | nearly equal shares |
| noise a pair at 32 worlds | 1.6 points (*C* from 9 a world), so the choice between near-equals is often luck | the same noise, softened; many positions average it out |
| elsewhere | same number of right guesses in Hex | **50 (+-13) Elo stronger at the same number of right guesses** (Hex, 100,000 moves, section 6) |

- Target share of a tried move = v5.0's share x e^(score / T), then made to add up to what the tried moves had together. Untried moves keep v5.0's share, for look-ahead said nothing about them.
- **At T = 0.01 the biggest share is exactly the move `t32p` plays**, since `t32p` ranks by score + 0.01 x log(share). Larger T trusts it less. Moves dropped early (8 or 16 worlds) are pulled towards the
  average according to their fewer worlds.
- T is picked from 0.01, 0.02, 0.04 **without new games**: on the leak map's decisions (64 worlds each), target from one half of the worlds, scored on the other half.
- **Rule for T, written before the leak map was opened (`tools/own/soft.js`, commit 5856315):** at 32 worlds, the largest T whose biggest share,
  played, is worth at least 90% of the best T's win points a seat and game. 16 worlds are enough if they cost less than 2 points at that T (lower
  bound, paired). The value of a move drawn from the target is printed too, but decides nothing.

**The win output** learns from half the real result, half the look-ahead's estimate (the scores averaged with the target's shares). Real results are honest but nearly all noise for one decision. The estimate
is calm, but it is the network's own opinion two turns later, and picking the best of 4 makes it a bit too high. So never the estimate alone.

**Setting for the labels:** `t32p`, the one that was tested. `t16` would give half as many decisions more again (*C*: 1,862 against 2,754 questions) and looked as good in practice (18.8 against 20.0, not told apart), but
was never tested. If step 0 shows the soft targets from 16 worlds are as good on the other half of the worlds, use it and write that down before the data is made.

**Numbers.** Checked: 2,000 games x 45.4 looks = 90,800 decisions in 12.2 job-hours = **7,400 a job-hour** (*M*), so your 7,500 is right. Range by machine: 6,500 to 12,300.

| run | job-hours | decisions with look-ahead | of them changed (*C*, 17%) | clock time with 10 jobs |
|---|---|---|---|---|
| **small (the first)** | 40 | **300,000** | 50,000 | 4-5 h |
| middle | 135 | 1,000,000 | 170,000 | 14 h |
| big | 400 | 3,000,000 | 500,000 | 40 h, several days beside other work |

**First: the offer loop.** *M:* one move used 979,136 questions. *G* (from the code): an offer can be built and dropped up to 50 cards long, with a look at each. Fix: at most 12 looks in one move, and
none after an offer was dropped in that move; then the network decides alone. Test seen failing without the limit; in 500 recorded games count how often the limit bites and that all other moves are identical; hidden-information
check again. **The running test games are not touched.**

**Late offers:** if "offers also when someone has 8 points" ships first, v5.0 here means that version, in games, look-ahead and all exams. Decide before the first data job.

## 2. Training without losing what it knows
- **Start:** the finished net S (`s-all`, 611,952 weights), same size, so the same speed on a phone.
- **A warning only (audit, 7):** `wide-without`, trained on 40% standard and 60% other tables, went on from this net with 3M more GS decisions and came out **2.6 points lower (-4.7 to -0.4)** against GS (one training, one of nine comparisons, so a warning, no proof). Going on training alone may cost more than we hope to win.
- **Mix, each step:** 50% old GS choices, 50% new. Old = artifact `data-keep-standard` of run 52716285262 (30M choices; *checked: GitHub deletes it 2027-01-29*). In the new half, questions of the
  same games without a look-ahead are used too, one for each with it, with v5.0's own shares as target: "here, stay as you are".
- **Learning rate:** 0.0003 at the top, warm-up, then falling (*G*; from nothing it was 0.002, and `own-wide`'s plan for going on proposes 0.0005). 6M draws = 1.5M on look-ahead decisions = 5 times each. *C:* 1.0-1.3 h a net on one computer. One setting, no search over settings.
- **Three nets:** **A** all 300,000; **A-half** 150,000, same number of draws; **B** the control: the same training, but the look-ahead questions carry v5.0's own shares. A - B is the look-ahead alone; A - A-half shows if more data would help.
- **Held out, by whole boards:** 1 of 25 boards of old and new data. Reported by kind: agreement with GS (now 86%), with look-ahead's move, log-loss of the winner.
- **Exam without games (cheap, decisive):** the leak map's decisions were never trained on and hold 64 worlds for each of up to 6 answers. For each: score of the new net's pick minus v5.0's pick, added up as "points a seat and game".
  Practice says 20 points lie there in all. *C:* with about 6,000 decisions the interval is about +-3.5. An answer that wasn't tried counts as unknown and is reported.

## 3. The first run: size, bars, stops (fixed before anything is made)
**Games needed for +2 points** (90% sure to see it, 95% interval; *C* from the measured spreads):

| opponent | how | games | half interval | chance to see +2 |
|---|---|---|---|---|
| 3 v5.0 | one new, even = 25% | 5,000 would do; **40,000**, because they cost 0.6 job-hours (*M*) | 0.42 | sure |
| 3 GS | new minus v5.0, same boards | **8,000 each** | 1.1 | 95% |
| 3 v4.2 | the same | **8,000 each** | about 1.1 (*G*, as for GS) | 95% |
| 3 Hard | the same | **16,000 each** (spread is larger: +-2.9 at 2,000) | 1.0 | 97% |

| step | what | job-hours |
|---|---|---|
| 0 | offer limit, choice of T, hidden-information check, 5,000 trial decisions, speed | 3 |
| 1 | data, 300,000 decisions, jobs of at most 5 h, runs of 2-3 jobs | 40 |
| 2 | nets A, A-half, B (and their held-out tables) | 4 |
| 3 | exam without games | under 1 |
| 4 | A and B, each one vs 3 v5.0, 40,000 games | 1.2 |
| 5 | A and v5.0 vs 3 GS 7.7, vs 3 v4.2 about 8 (*M* from `offers3`, `offers4`), vs 3 Hard about 8 (*G*) | 24 |
| | **all** | **about 73; hard limit 90** |

**Self-stops**
1. Step 0: a planted leak isn't caught, or a clean check fails: stop. Under 5,000 decisions a job-hour: stop and look.
2. After 60,000 decisions: if look-ahead changes less than 8% or more than 35% of the picks, the drawing is wrong: stop and look.
3. Step 3: A isn't better than v5.0 on the leak map's decisions (lower bound not above 0): **no arena games. Stop.**
4. Step 4: A against 3 v5.0 not above 25% (lower bound): stop, step 5 isn't played.
5. Any job stops itself before 6 h and keeps what it has. Every exam is read once, complete.

**What the result means**

| result | then |
|---|---|
| A vs 3 v5.0 at 27% or more with the lower bound above 26%, **and** lower bound above 0 against GS and v4.2, **and** against Hard not worse (lower bound above -1) | success: ship gates of the site, and section 4 |
| gain, but under +2, or only against v5.0 | copying works weakly. Middle run only if A beats A-half on the exam without games; otherwise the auditor |
| upper bound vs 3 v5.0 under 26% | **stop: this size of net doesn't take it over.** Section 5 stays |
| against Hard worse (upper bound below 0) | nothing ships, whatever the rest says: people play more like Hard than like v5.0 (*G*) |
| B as good as A | the gain was more training, not look-ahead |

*G:* I'd expect +2 to +5 of look-ahead's 14 points: it knows things by calculating them that one glance can't show, and net S may be full (6 times the GS data moved it by nothing; the bigger M was no better).

**Seeds** (none used so far): boards from 20,000,000; practice 5030-5039; vs v5.0 5060 (A), 5061 (B); GS 5062, v4.2 5063, Hard 5064; section 5: 5070-5075.

## 4. Again, with look-ahead on the new network?
Only if all three hold:
1. The first round was a success by the table above.
2. **There is something left to learn:** one new-net-with-look-ahead vs 3 new nets, 2,000 games (12 job-hours, *M*): lower bound above 30%.
3. **The teacher got better:** new net with look-ahead against v5.0 with look-ahead, each vs the same 3 v4.2 on the same boards, 2,000 games each (about 26 job-hours): lower bound of the difference above 0.
   Without this a second round only copies the same knowledge again.

At most one more round without the auditor. Outside evidence is thin: a small Catan study's second round beat its first in 58% of 400 games (two against two, 53 to 63 by my own count, no player trades).

## 5. The cheap way beside it: look-ahead on the phone, only where few decisions carry much
| | openings only (2 towns, 2 roads) | robber only (tile, victim) | copying (section 3) |
|---|---|---|---|
| looks a game (*M*) | 2.9 | 5.6 | none on the phone |
| share of practice's 20 points (*C*) | **6.2** | 1.0 | ? |
| guess at the table (*G*: x 14/20) | about +4 | under +1 | +2 to +5 |
| questions a game (*M*) | 5,500 | 15,100 | 0 extra |
| test, 8,000 games vs 3 v5.0 (*C*) | **2.3 job-hours** | 6 job-hours | 73 job-hours |

**So test openings now, and leave the robber alone** (three times the cost, a sixth of the value).
- **Test 1** (seed 5070, 8,000 games): one v5.0 with `t32p` on the four opening questions only, vs 3 v5.0. **Lower bound above 26% = go on. Upper bound under 26% = drop it.** Between: same again once, seed 5071, read together; lower bound above 25.5% = go on, otherwise drop.
- **Test 2** (seed 5072, 8,000 games): the phone form, 16 worlds, no halving (*M:* 1,050 to 1,720 questions a look, 1,350 on average).
- **RESULTS, 12-31 UTC, each read once, code version 8bf7c48 (v5.0's limits on both sides): test 1 PASS, 30.5% (29.6 to 31.4 by board), run 52861265163; test 2, the phone form, 30.8% (29.9 to 31.8), run
  52862717331.** The two are the same within error, so the phone form (3,653 questions a game, on average 1,250 a look) goes on. 4.2 job-hours. So openings are cut to about 15% of the labels (`openings: 0.3`).
- **Test 3 as it runs** (`open3a` GS, `open3b` v4.2, `open3c` Hard): the phone form in v5.1 (limits [2, 99], all four seats imagined with them) minus v5.1. Seeds, games and bars as written on the next line, before any game. About 18 job-hours.
- **RESULTS OF TEST 3 (12-31, each read once): GS +4.13 (3.02 to 5.23) pass; Hard +2.00 (1.23 to 2.77) pass; v4.2 +0.57 (-0.59 to 1.74) MISSED. All three were needed, so it is not worth shipping by the bar fixed before.**
- **Test 3**, the better affordable one minus v5.0, same boards: 8,000 each vs 3 GS (5073), vs 3 v4.2 (5074), 16,000 each vs 3 Hard (5075). Lower bound above 0 against GS and v4.2, above -1 against Hard.
  All three tests: about 35 job-hours, but tests 1 and 2 (4 job-hours) already tell if it's worth going on.
- **Time on the phone, phone form:**

| a question takes | one look, 1 worker | 3 workers |
|---|---|---|
| 1.6 ms (runner, *M*, JS) | 2 s | under 1 s |
| 5 ms | 7 s | 2-3 s |
| 20 ms (the slow phone we plan for) | 27 s | 9 s |

  **How long a question takes on Tim's iPhone has never been measured; it decides this.** A line on the site's own speed page would tell. Whatever it is: worlds are played until a time limit (say 3 s), then the best so far
  counts, so a slow phone plays like today and never hangs. Placing towns is where people think longest too, so 3 s is not odd (*G*; wording and look of any waiting sign are Tim's).
- **They add up:** the copied net can use opening look-ahead as well. If test 1 is a success, it ships first and section 3's nets are measured with it on both sides.

**Order I recommend:** results of the running games -> auditor -> tests 1 and 2 (4 job-hours) and step 0 -> data (40) -> the rest. Tests 1 and 2 also show whether look-ahead in single spots holds at the table, which the whole of section 1 rests on.

## 6. What others found (ideas only; HexN, Catanatron and JSettlers2 are GPL: no code read into ours)
- [Expert iteration](https://arxiv.org/abs/1705.08439) (Anthony, Tian, Barber 2017, Hex; read in full text): search teaches a net, the net makes search better. Soft targets from the search beat the chosen move by 50 +-13 Elo at equal
  right guesses (47.0 and 47.7% errors). Three more lots of 100,000 moves **from the student's own games** gave another 120 Elo, and the student then drew level with the search it copied (87 of 162). That search was plain, without a net: ours is a harder teacher to reach.
- [Gumbel AlphaZero](https://iclr.cc/virtual/2022/poster/6418) (2022; abstract and summary only): with few tries, visit counts are a bad target; use old share x e^(score), untried moves filled in. The form of target used above.
- [HexN](https://hexn.brsm.dev/papers/superhuman-two-player-catan/) (2 players, no player trades): search at play time **+6.3 points (5.2 to 7.5)**, 6 moves, 64 worlds, 8 turns; self-play from a copied net +0.04 (-0.74 to +0.82) without search. Its *opening* labels came from search: "the
  probability that each candidate is best"; it doesn't say what that alone was worth. It leaves the net's move only when the lead is over 1.5 standard errors.
- [Rollouts in backgammon](https://arxiv.org/abs/2501.05407) (Tesauro, Galperin 1996): playing on a few steps and asking the net cut the errors of a good net by 4.8 to 6.6 times. Learning from those choices was only proposed.
- [Deep Catan](https://www.lamsade.dauphine.fr/~cazenave/papers/DeepCatanEvo.pdf) (Driss, Cazenave; read in full text): the second round quoted in section 4; no player trades, about 50,000 positions a round.
- **Not found:** anyone who copied a look-ahead into a network for 4-player Catan with trading. Nobody has shown it works there.

## Not verified, and what could make this wrong
- Gains by kind come from 2,460 decisions, and they are the win output's opinion at my 4th turn; real wins agreed in sum (23.1 against 20.0) but not kind by kind.
- That a net this small can hold it. The three nets answer that for 73 job-hours at most.
- Speed on a real iPhone. Strength against people.
- Disk and memory of a runner with the old 30M choices plus the new ones: old ones alone worked.

## Not planned
Bigger nets, other tables than the standard one, playing-to-learn without look-ahead, anything on the site.
