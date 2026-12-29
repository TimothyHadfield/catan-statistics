# Step F: does learning by playing gain anything with our free computers?

Written 2026-12-28, before any run. Branch `gs-tune`. Step F of `own-net-plan.md` (branch `own-net`), whose bars are fixed there.
Good Settler (GS) is only the test object: code and weights, tuned ones too, stay on the runners and in artifacts kept a few days.
Tim's words: "I want to make an AI even better than that Ai that we can change and run our own experiments on."

## The question
GS plays on by itself and against a frozen copy of itself, wins count +1, losses -1. Is it better afterwards? If 60 job-hours do nothing for
a network that is already strong and fits the game, step 3 (the same for our own network) must be redesigned before we spend hours on it.

## How it learns (`tools/gs-tune/tune.py`, our own code around their package)
| Part | Choice |
|---|---|
| Games | Their C++ engine built with **our harbours**, their online move rules, no resource on both sides of an offer |
| What a seat sees | The fair deck of `tools/match` (the engine's own view leaks what is left in the deck) |
| Opponents | One table in three is all learner; on the others two seats are the original, playing its best move |
| The learner's moves | Drawn from its odds at temperature 1, or 0.5 if drawing costs it too much (smoke run decides, rule below) |
| Learning | Clipped PPO (0.1), one pass over each decision with a real choice, rate 1e-5, groups of 512, 16,384 a round. Forced moves only feed the memory |
| Memory | The stored state is an input; no learning back through time (as in their `finetune.py`) |
| Win estimate first | The first minutes only play. Then the last two layers of the win estimate are fitted on those results, judged on held-out games; the policy can't move. Then everything learns |
| Guard | A batch is left early when the policy has moved 3x too far (KL 0.02) |
| Averaging | Every 15 minutes a job shares its weights; when the mean is back it adds (mean minus what it sent) and never stands still. The end waits for the last mean. Each job keeps its own optimizer notes, saved for the next batch |

Differences from the test: their engine's rare rule differences (`outside-match-plan.md`) are left in while training. The test itself is
played by `tools/match`: our engine is the referee, everything compared after every move.

## Order, sizes and bars (fixed now)
Seeds: practice 2050-2059, bars 2150-2159, training boards from 5,000,000 up.

1. **Smoke run.** Checks, each with a planted fault: same moves as their own `Agent` in whole games; our harbours in; the fair deck; the
   stored odds match; fitting the win estimate leaves the policy alone; a rewarded move gets likelier; averaging counts a difference once. Then
   2 averaged jobs of 40 minutes, a GS under another name in `tools/match` gives the same winners, and speeds.
   - *Temperature:* original drawing at 1 against the original's best move, two seats each, 1,000 games, and the same at 0.5. 1 if
     its share is 45% or more (even 50%), else 0.5.
   - *Stop and report* if fewer than 20 choices a second are learned per job, or the checks can't be made to pass.
   - *Rate:* if the policy moves less than 0.0005 (KL) a round it is doubled or tripled, over 0.01 halved; once, before step 2.
2. **4 averaged jobs against 1, both 2.5 hours**, same settings, 20 minutes of win estimate first. Then the two results on two seats each, 10,000 games
   (about ±1 point). *Shown* = lower end above 50%. Each also against the original, 4,000 games.
   - Not shown but at 50% or more: said so plainly, and the one try still goes on with averaging, because its own bar answers the
     question. Under 50%: averaging is looked at first.
3. **The one try: 12 jobs x 5 h.** Two batches of 6 averaged jobs x 5 h, the second goes on from the first (weights and optimizer). New start from the
   original, not from step 2.
4. **The test:** 1 tuned vs 3 originals, `tools/match`, our harbours, online rules, 8,000 games, seed 2150. Lower end above 25% = tuned GS becomes
   the teacher. Upper end under 26% = step 3 is redesigned. In between = GS stays the teacher, audit. More than 1% error games voids it.

Reported too: decisions a second for playing and learning, and what a week of 8 jobs could learn from.

At most 8 of our jobs at once, 16 over all runs, counted before each launch.

## Results
**Smoke run 1** (measured 2026-12-28, Actions run 52393389371, all jobs green)
- Checks: 6 of 6 passed. Whole games (400 to 547 moves) identical to their own `Agent`; 40 of 40 card swaps invisible to the seat, all 40 visible in the
  engine's own view. A second-named copy in `tools/match` gave the same winner in 40 of 40. Two holes: our rule about offers never came into play in
  those games, so it is only checked by reading, and no fault was planted for the online rules (added for run 2).
- **Temperature 0.5.** Drawing at 1 won 43.5% (40.4 to 46.6) against its own best move, under the 45% of the rule; at 0.5 it won 48.2% (45.1 to 51.3).
- Averaging: 4 of 4 rounds used by both jobs, nothing lost.
- Speed a job, by which machine it got: playing 510 to 780 decisions a second, learning 180 to 245, together 110 to 150 choices learned a second.
- Rate stays 1e-5: the policy moved 0.0009 (KL) a round.
- **Fault found: fitting the win estimate made it worse.** On new games GS's own estimate explained about 13 to 16% of the results; after a few rounds of my
  fitting it was around 0, because each round learned its 50 games by heart. Changed before anything else is run: all games of the first
  minutes are kept, the fit runs once on them, every fifth game is held out, and the best state on those is kept (GS's own
  included). After that the estimate learns at the same rate as the rest (1e-5, not 1e-4).
