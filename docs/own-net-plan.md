# Our own network, taught by Good Settler, then trained past it

Written 2026-12-28, before any run. Branch `own-net`. **NOTHING IS BUILT.**

## Tim's words (12-28)
Asked whether Good Settler (GS) should become the Expert on the site: "I want to make an AI even better than that Ai that we
can change and run our own experiments on. Can we analyze it and use it to train our own model?"

So: GS itself does **not** go on the site. It is the teacher and the opponent. The network that ships is ours: our design, our
weights, our training code. Standing goal: "nearly impossible to have a winning record against in the long run, no matter the human."

## What we know (measured, 12-28; `outside-match-plan.md`, `gs-web-plan.md`)
- 1 GS vs 3 v4.2: 39.0% on its harbours, about 36% on ours. 1 v4.2 vs 3 GS: 10.6% and 15.0%. Even = 25%.
- Where the gap is: building, buying, bank trades and cards 8-9 points; player trades 3-4; opening about 3; robber none.
- GS stops being better at 8 points, stalls at 13, and can't play 5-6 players: its inputs and board are fixed.
- GS plays about 3,600 games an hour on one 4-core job, about 480 decisions a game: roughly 1.7 million labelled decisions an hour.
- License Apache-2.0 for code and weights; no limit on training from its play found.
- Our old way (value net + look-ahead, self-play from our own games) went flat at v4.1-v4.2.

## The network
- **Any board, any table:** corners, tiles and seats are described by what they are (dots, resource, harbour kind, who's there,
  what touches what), never by a fixed place number. Player count (3-6) and points to win are inputs. One design for every table.
- **Output:** a score for every legal move of our engine (town and city on corners, road on edges, robber on tiles, victims and
  trade partners on seats, the rest from the summary), plus a win chance for each seat.
- **No carried memory at first:** what has been seen goes in as numbers (our card counting, offers made and refused this turn).
  GS carries 256 numbers of memory; if copying it stalls because of that, adding memory is the first change.
- **Size:** two sizes tried, about 0.5 and 1.5 million weights (GS 4.6). Phone limit as before: p95 under 1 s at 4x slowdown.
- Seat-fair input only, checked by swapping the hidden cards.

## Steps, each with a bar and a stop
**0. Analysis: what does GS do differently?** One run: 2,000 games for GS in the skill chart's setting (1 vs 3 Hard), so it sits next to
our levels in every number we track, card efficiency included. Second: v4.2 plays, GS is asked at the same positions; list by
kind of choice how often they differ and how much win chance GS thinks each costs. For understanding and for Tim; no bar.

**1. Teacher games.** GS plays all seats: a third on its harbours, two thirds on ours and on shuffled harbours. Plus games where GS and
v4.2 share the table, so odd positions are covered. Each decision: seat-fair state, legal moves, GS's score for each, its win
estimate, the real result. First 5 million decisions, then 30 million. Held-out games by board.

**2. Copy the teacher** (both sizes on the first 5 million; the better on 30 million).
- Pilot bar, on held-out games: same top move on at least 80% of real choices for one size. Measure training speed first: under
  1,500 decisions a second on a 4-core job = smaller net or fewer decisions, decided before the long run.
- One correction round: the student plays, GS says what it would have done there, train on both.
- **Bar A: 1 student vs 3 v4.2 on our harbours, 4,000 games: lower bound above 30%.** Then our own network beats today's Expert and can ship
  as the next version after full gates, without waiting for step 3.
- **Bar B: 1 student vs 3 GS, 4,000 games: lower bound above 20%.** A miss after one retry with memory added: stop and audit.

**3. Go past the teacher.** Start from the student. Training by playing (win = 1, otherwise 0), kept near the teacher at first and let go
bit by bit. Opponents: itself, older copies, GS, v4.2, the offer miner. Our harbours, 10 points.
- Pilot: 12 jobs x 5 h. **Bar: 1 new vs 3 of the student, 8,000 games, lower bound above 25%.** Go on while rounds pass; two
  misses in a row = stop and audit.
- **Bar C, the goal of this plan: 1 ours vs 3 GS, 8,000 games, lower bound above 25%, and 1 GS vs 3 ours, upper bound under 25%,** on our
  harbours; reported on GS's harbours too.
- Second route if playing alone goes flat: search with our own network as judge, learn the search's choices. (Search on GS itself
  didn't look promising in practice games, step 3a; final number in `gs-web-plan.md`.)

**4. The other tables:** 3 players, 5-6 players, 8 and 13 points, by the same training from the step 3 network. Each table keeps today's
Expert until the new one beats it there.

**Experiments Tim can ask for later** because it's ours: styles, offers tuned to people, "everyone against you", expansions.

## Tests that decide strength
Always tables with GS and with v4.2, both ways, plus the trick bots alone against three. Fresh seeds for every bar. "Beats its own older
copy" never counts alone: that was the mistake of v4.

## Where it runs
GitHub Actions, $0, at most 16 jobs for all our runs, 6 h each, training on processors only. GS's code and weights stay on the runners,
never in the repo. Our network's weights and all training code are in the repo. NOTICE says it was trained with GS as teacher.

## Biggest risks
- **Too little computing power for step 3.** The honest unknown: free runners have no graphics card. A smaller, faster network helps.
- Copying loses more than expected without memory.
- Teacher habits that only work against its own kind: covered by mixed tables.
- Our engine's play speed in JS: measured in step 1 before step 3 is designed in detail.

## Not planned
GS on the site · paid computers · other people's games · touching Easy, Medium or Hard.
