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
`node tests/arena-stats.js` (what each computer does per game), `node tests/ai-speed.js`. Tuning knobs can be
overridden in Node only with env `CATAN_X='{"X":{...},"S":{...}}'`.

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
