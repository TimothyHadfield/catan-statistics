# Own network, deeper: where it loses win chance, and played-out look-ahead on top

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

## PROGRESS
- 12-30: plan written.
- 12-30: code built (`js/own/own-deep.js`, `tools/own/leak.js`, `deep-part.js`, `native/`, workflow `deep.yml` on branches `deep-run/**`). `tests/own-deep.test.js` 5 of 5 on the laptop, and each of the six planted faults (`FAULT=peek|touch|leak|whole|worse|report`) fails a test.
- 12-30: `deep-run/smoke1` = run 52741161000, everything worked. C++ within 0.00005 of JS on 2,000 positions, planted fault 7.5 off. A question: C++ 0.27 ms (EPYC 9V45) and 0.75 ms (Xeon 8370C), but 9.3 ms on an EPYC 7763 against 2.6 ms in JS: no 512-bit registers there. Changed to two halves of 8 for such machines (checked in the setup job of every run from now on). Leak finder about 1,000 games played on a minute a job (Xeon); 400 plain games took 0.3 min on the fast machine. Its win numbers are far too few to mean anything (12 self-play games).
- 12-30: `o3` (3 offers a turn) played exactly the same 400 games in effect (25.00 on every board). Not a bug: after two offers the network nearly always wants to repeat an offer of this turn, which the repeat rule stops. 1 new third offer in 10 boards of self-play (laptop, scratch script). So this limit hardly costs anything; `n10` does change games.
- 12-30: commit 8429ddf broke `deep.yml` (line 39, `run:node` without the space: run 52745859431 failed with zero jobs, nothing was lost). Fixed by the coordinator in ea194f1; `offers1` and `leak1` start from `origin/own-deep`, so they get the fix. RULE from now on: read every workflow file with a YAML reader before a push: `python -c "import yaml,sys; yaml.safe_load(open(sys.argv[1],encoding='utf-8'))" .github/workflows/deep.yml`.
- 12-30, sizes changed before any game of these seeds: `offers1` (seed 5001, 3 jobs, 20,000/40,000/40,000 games) and `leak1` (seed 5000, 8 jobs, 170 min, half the worlds, so about twice the decisions) go in the queue. Then practice games (seeds 5023-5049) for the kinds of decision that leak, then the bars (5050-5099).
