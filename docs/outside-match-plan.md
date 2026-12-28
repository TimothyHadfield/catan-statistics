# Outside match: our Expert against Good Settler

Tim: "is it theoretically possible for us to play our AI against the online Ais and see which is better?"

Written 2026-12-27, **before any match game was played**. The bars and tables below don't change after the first match
run starts; anything learned later goes under "Results" or "Changes after the start".

## Who plays
- **Ours:** Expert v4.2 as shipped, `js/expert.js:expert:b180` on this branch.
- **Good Settler (GS):** public 4-player computer by Good Start Labs. Code `github.com/GoodStartLabs/good-settler`,
  commit `4242928e2deba104fbcba6a7f01c069d6bb9ec54` (Apache-2.0). Weights `huggingface.co/GoodStartLabs/good-settler`,
  revision `377c04e0f166986bc3b829cd9e43ed7e2e983b99`, `model.safetensors` sha256
  `3750c35be178cdac7cd15d375d4a4477984f6f597a85174d85b68bffc8e85c07`. Raw policy (picks its top move, no search), one
  memory state per seat. Its authors claim a 1670 peak rating in ranked 4-player play (their claim, not checked).
- Their code and weights are downloaded, built and run **only on GitHub Actions runners**; none of it is in this repo.
  Nothing here connects to an online game service.

## The bridge
**Our engine is the referee; theirs is the mirror.** Why ours: it follows the printed rules where the two differ (a
win only on your own turn, a short bank pays a lone taker what is left, a road that ends in someone's town counts), it
has the larger test suite, and Expert plays on it as shipped. GS still sees its *own* engine: its native input, list of
legal moves and turn structure all come from the mirror, never from a rebuilt copy.

- `tools/match/match.js` (node: referee, Expert, comparison) starts one `tools/match/gs_server.py` per process and
  talks to it in JSON lines over stdin/stdout.
- **Chance:** the referee rolls, deals and picks the stolen card. The mirror is made to repeat it: its random state is
  redrawn on a copy until that one step gives the referee's outcome, then the step is kept. No code of theirs changes.
- **Check after every move** (every single-card discard step ends in one check when that player is done): buildings,
  roads, robber, all four hands, bank, dev cards held and just bought, deck, knights, points shown and total, harbours,
  road lengths, both titles, dice, whose turn, phase, pieces left and the full list of legal moves. A difference that is
  exactly one of the rule differences below is set to the referee's value and **counted by kind**. Anything else ends
  the game as an **error**: counted, reported, never scored.
- **Seats see only their own cards.** Expert cuts the state to its seat view itself. GS's input hides other hands, but
  slots 1037-1041 carry the *true* remaining dev deck by type, which gives away the unplayed cards others hold
  (victory point cards too). In the match those five numbers are replaced with what the seat can know: the unseen
  cards by type, scaled to the public deck size. A side run with the native numbers shows what that costs GS.

### Rule differences and what the bridge does
| Topic | Ours (referee) | Theirs | Bridge |
|---|---|---|---|
| Bank short, one player due | gets what's left | nobody gets any | hands and bank patched, counted `shortBank` |
| 10 points on someone else's turn | wins when own turn comes | ends the game at once | mirror set back to playing, counted `endOther` |
| Turn limit | 600, most points wins | 2000, nobody wins | referee's; games that hit it are counted |
| Road through a corner an opponent settled later | not allowed | allowed | GS never gets the extra spots; counted `roadExtra` (moves where they existed) and `bite` (GS wanted one) |
| Road ending in an opponent's town | counts for longest road | counts only if built first | length, title and points patched, `roadLen` |
| Longest road tie after a cut | nobody holds it | first tied seat takes it | patched, `roadTitle` |
| Free roads (Road Building) | may stop early; ends when our rule has no spot | must place both | patched, `freeRoads`; GS may not play the card when it would be wasted |
| Discards | whole hand half at once | one card a step, clockwise | asked clockwise; GS's single cards collected into one discard |
| Robber | tile and victim together | tile, then victim | split into their steps |
| Player offers | 3 a turn; same card kind on both sides refused | about 50 build-up steps a turn; overlap allowed | our cap is lifted for GS (`capLifted`); overlap is not offered to GS (`bite`) |
| Who answers an offer | only seats that can pay | all, in turn | GS seats are asked even if they can only decline, as at home |
| Offer nobody has enough cards for | allowed, everyone declines | can't be opened | not shown to GS, `unopenable` |
| Harbours | 9 fixed spots | 9 other fixed spots | *measured*: no turn or mirror image lays one set on the other (at best 3 of 9 meet). GS's network knows only its own spots, so **matches use theirs**. Expert reads harbours by corner, but its nets were trained with ours: check 3 measures the cost |
| First player | set by the caller | random | seat 0 in both; seats rotate instead |
| Same in both | tile, number and harbour counts, 6 and 8 never touch, second town pays, 7 = more than 7 cards discard half, robber must move, all dev cards may be played before the roll, one a turn, points cards count at once, monopoly, year of plenty, largest army | | |

Boards come from our generator (same rules as theirs).

## Checks that must pass first
1. **The bridge changes nothing for our side.** v4.2 vs 3 frozen Hard, seed 800, games 0-999, everything mirrored: the
   winner of **every game** equals the published 4,000-game run (67.5%, 66.0-68.9; Actions run 52042424572), 0 errors.
2. **A broken mirror is caught.** Runs with a planted fault (a card added, robber moved, a road owner changed, a point
   added, a dev card swapped, a legal move removed) must each end in an error in every game.
3. **Harbour spots.** The same 1,000 games as check 1 with their harbours. Not a bar; it says how much v4.2 loses on
   boards laid out their way.
4. **GS plays like GS.** (a) Their own tests pass on the runner, and their own self-play tool gives 50 of 50 against
   random players and the published offers / deals a game over 300 games (29.8 / 11.5 raw, 15.8 / 8.9 with the online
   rules). (b) Through the bridge: at least 49 of 50 against random players, and self-play offers and deals within 15%
   of those numbers, both settings, 300 games each, 1% errors or fewer. (Four identical GS replay the same game in every
   seat turn, seen in the smoke run, so 1,200 games = 300 different ones. Native input, to compare like with like.)
   (c) `tools/match/test_fair.py`: with hidden cards swapped, the fair input stays the same and the native one doesn't.
5. **Raw or online rules.** 1 GS vs 3 frozen Hard, 1,000 games each on the same boards. The higher win share plays the
   match. If they are within 2 points: 600 games of 1 raw vs 3 online and 600 of 1 online vs 3 raw; the better lone
   share plays; if that ties too, online (their rated setup).

### What the checks gave (2026-12-28, Actions runs 52242451432 and 52248287712, before the match)
All passed, 0 error games in every run without a planted fault.
1. 1,000 of 1,000 games have the published winner (68.9% for v4.2 on these games in both).
2. All six planted faults caught in 8 of 8 games each; the same games without a fault: 0 errors.
3. v4.2 vs 3 Hard on their harbour spots 70.7% (67.8-73.4), on ours 68.9%: no sign of a loss for Expert.
4. Their 20 tests pass. Their tool: 50 of 50 vs random; 29.8 / 11.5 offers and deals raw, 16.0 / 9.2 online. Bridge: 52 of
   52 vs random; 31.3 / 11.2 raw, 16.3 / 9.3 online. Hidden-card test: 472 dev card and 1,642 hand swaps, fair input never
   changed, native input changed at every dev card swap. (Its first run stopped on a bug in the test itself.)
5. 1 GS vs 3 Hard: raw 67.9% (64.9-70.7), online 68.9% (66.0-71.7). 1 raw vs 3 online 25.8% (22.5-29.5), 1 online vs 3 raw
   24.7% (21.4-28.3). Tied both times (within 2 points).

## The match (fixed now)
Seed 1200 for all, whole seat rotations, their harbours, seat-fair input for GS, win share of the lone seat with a 95%
Wilson interval, even = 25%.

| Run | Table | Games |
|---|---|---|
| A | 1 Expert vs 3 GS | 2,000 |
| B | 1 GS vs 3 Expert | 2,000 |
| C | as A, no player trades | 1,000 |
| D | as B, no player trades | 1,000 |
| E (side run) | as B, GS with its native dev-deck numbers | 1,000 |

**GS plays with its online rules** (check 5 below: tied twice within 2 points, so the fallback). Added after the checks and
before any match game, as side runs that can't change the verdict: **F** = as A and **G** = as B with raw GS, 1,000 each.

Reported with each: points, thinking time a move, offers and deals a game, errors, every count above.

**Verdict:** *Expert is stronger* if A's interval lies wholly above 25% and B's wholly below. *GS is stronger* if the
reverse. Anything else is *not settled*, reported as such. C and D use the same rule and only say where a difference
comes from: they don't change the verdict.
**Error bar:** more than 1% error games in a run voids it (fix, rerun with the same seed). Below that, errors are left
out, and the verdict must also hold with every error counted against the winner.

"No player trades" = Expert's offers are switched off through the engine's own offer counter and GS's trade moves are
taken off its list. Expert's look-ahead may still imagine trades on later turns (small, not measured).

### Results (Actions run 52254498202, 2026-12-28, code `bdcd4ef`)
**Verdict by the rule above: Good Settler is stronger.** 0 error games in A and B.

| Run | Games | Lone seat wins | 95% | Points, lone / others | Offers / deals a game |
|---|---|---|---|---|---|
| A: 1 Expert vs 3 GS | 2,000 | 10.6% | 9.3-12.0 | 6.34 / 7.59 | 41.3 / 8.4 |
| B: 1 GS vs 3 Expert | 2,000 | 39.0% | 36.9-41.2 | 7.96 / 6.93 | 99.2 / 6.4 |
| C: as A, no player trades | 1,000 | 16.5% | 14.3-18.9 | 6.61 / 7.27 | none |
| D: as B, no player trades | 1,000 | 35.5% | 32.6-38.5 | 7.67 / 6.89 | none |
| E: as B, GS with native deck numbers | 1,000 | 41.9% | 38.9-45.0 | 8.13 / 6.91 | 98.7 / 6.4 |
| F: 1 Expert vs 3 raw GS | 1,000 | 9.4% | 7.7-11.4 | 6.31 / 7.65 | 55.4 / 10.0 |
| G: 1 raw GS vs 3 Expert | 1,000 | 44.1% | 41.1-47.2 | 8.20 / 6.86 | 109.5 / 6.8 |

0 error games in all seven. C and D point the same way as A and B, so most of the gap is there without player trades; trading
adds to it (Expert's share as the lone seat falls from 16.5% to 10.6%). F and G: raw GS isn't weaker here, so choosing
its online rules did not make GS look better. E: seeing the true dev deck adds 2.9 points to B's number, within noise.
Cards from the dice a game (A): Expert 49.9, GS 57.5 a seat; (C) 56.0 and 61.4.

Thinking time a move: Expert about 15 ms, GS 9-10 ms. Counts, A / B: `roadExtra` 2,571 / 2,427, `roadLen` 3,090 / 8,367,
`roadTitle` 471 / 1,178, `endOther` 34 / 68, `endOurs` 14 / 26, `shortBank` 5 / 12, `lastRoad` 1 / 2. GS wanted a move the
bridge withheld 0.06-0.07 times a game per seat (in C and D about 13 times, because its trade moves are the ones withheld).

## Diagnosis: where the gap comes from (ninth audit, step 1)
**Written 2026-12-28 before any of these games.** One round, no hand-made fixes; it goes before the Catanatron match.

All arms: one lone seat against 3 GS with online rules and seat-fair input, seed 1200, 2,000 games each, same boards and dice seeds
as A. Differences are paired by board (its four games = one observation, `tools/match/paired.js`), 95% intervals.

**Part swaps.** Every decision of the seat belongs to one of four parts, and one part is handed to the other player:

| Part | Decisions |
|---|---|
| `open` | the setup towns and roads |
| `trade` | making an offer, answering one, picking the partner or cancelling |
| `rob` | the robber's tile and victim (after a 7 or a knight) and the seat's own discards |
| `main` | everything else: playing cards (knights too), rolling, builds, dev cards, bank and harbour trades, free roads, ending |

- Expert with GS's part (`mix:expert:<part>`), compared with A. GS with Expert's part (`mix:gs:<part>`), compared with GS itself in
  that seat, which is 25% on every board by symmetry (four equal GS replay the same game in every seat turn).
- When building and offering are split, the offerer is asked first each time. If its own next move is not an offer, the other one
  moves, without offers. So Expert's offerer still speaks only when its own plan is to end or needs a bank trade.
- **Notes:** GS's memory takes in every position its seat moves from, exactly once, also when Expert picks the move (each card
  of an offer or a discard is one position). Expert follows the public log after every move, whoever made it.

**Proof of the swap code first** (400 games on seed 1200, every winner must be equal, 0 errors): Expert with no part swapped = A's
first 400; GS with all four parts from Expert = the same 400; GS with no part swapped = four GS; Expert with all four parts from
GS = four GS. And `tools/match/test_swap.py`: after a whole game of overridden moves GS's memory is bit for bit what it is when it
picks those moves itself; without the extra look the test must see a difference.

*Passed* (Actions run 52272072766, code `07124de`): all four pairs have the same winner in 400 of 400 games, 0 errors. The memory
test passes; without the look 0 of 458 memories are the same. Every other arm type below ran 16 games with 0 errors, too few to
say anything about strength.

**Lone players against 3 GS:** v3.15 (`b32/v3` with its net), v4.0 (`b180/noopen` with its net), `ofr` and `mine` (code of commit
`1807fea`, which holds the miner too), and the three trick bots (robber-hater aims at one GS). The first two knob sets make 26 of
26 recorded moves of those versions.

**B on our harbours:** as B, with GS's engine built on the runner with our nine harbour spots in its two harbour tables
(`tools/match/our-ports.js`). Its network has no fixed harbour table of its own: it reads them through that list. It has still only
ever trained on its own spots, as Expert has on ours.

**Bars.** *A part matters* if both directions are clear of zero (Expert gains, GS loses) and the two sizes average at least 3
points. *A hole in GS* = a lone share with its lower bound above 25%. What meets a bar is played again on seed 1201 (2,000 games, with
A again for the pairs) and counts only if it meets it there too. Error bar as in the match (more than 1% voids an arm). About 5% of
the many single intervals will miss the truth by chance; that's what the second seed is for.

### Diagnosis results, seed 1200 (measured 2026-12-28, Actions run 52278094521; 2,000 games an arm, 0 errors)

| Arm | Win share | Difference |
|---|---|---|
| Expert with GS's `main` | 16.3% (14.7-18.0) | +5.7 (3.8 to 7.6) against A |
| Expert with GS's `open` | 14.0% (12.5-15.6) | +3.4 (1.5 to 5.3) |
| Expert with GS's `trade` | 12.7% (11.3-14.2) | +2.1 (0.3 to 3.9) |
| Expert with GS's `rob` | 10.8% (9.5-12.2) | +0.2 (-1.6 to 2.0) |
| GS with Expert's `main` | 14.3% (12.9-16.0) | -10.7 (-12.2 to -9.2) against 25% |
| GS with Expert's `open` | 21.7% (19.9-23.6) | -3.3 (-5.1 to -1.5) |
| GS with Expert's `trade` | 20.4% (18.7-22.3) | -4.6 (-6.2 to -2.9) |
| GS with Expert's `rob` | 25.5% (23.6-27.5) | +0.5 (-1.3 to 2.3) |
| v3.15 | 6.5% (5.5-7.7) | -4.1 (-5.8 to -2.4) against A |
| Robber-hater | 3.3% (2.6-4.2) | -7.3 (-8.8 to -5.8) |
| Seven-hoarder | 0.9% (0.5-1.4) | -9.8 (-11.1 to -8.4) |
| Trade-spammer (run 52289428860, as the next three) | 2.9% (2.3-3.8) | -7.7 (-9.2 to -6.1) |
| v4.0 | 9.0% (7.9-10.4) | -1.6 (-3.3 to 0.2) |
| `ofr` | 12.7% (11.3-14.2) | +2.1 (0.3 to 3.9) |
| B on our harbours: 1 GS vs 3 Expert | 35.0% (33.0-37.2) | -4.0 (-7.0 to -0.9) against B |
| `mine` (run 52296242764) | 10.3% (9.0-11.7) | -0.4 (-2.1 to 1.4) against A |

Average of the two directions: `main` 8.2, `open` 3.35, `trade` 3.3 (all three meet the bar here and go to seed 1201; the last two
only just), `rob` none (fails).

**Seed 1201** (runs 52289583488 and 52296242764; 2,000 games an arm, 0 errors; A again: 11.3%, 10.0-12.8):

| Part | Expert with GS's part, against A | GS with Expert's part, against 25% | Average | Verdict over both seeds |
|---|---|---|---|---|
| `main` | 17.9%, +6.6 (4.6 to 8.6) | 13.8%, -11.2 (-12.7 to -9.7) | 8.9 | **matters** |
| `trade` | 14.2%, +3.0 (1.1 to 4.9) | 19.2%, -5.8 (-7.4 to -4.3) | 4.4 | **matters** |
| `open` | 12.8%, +1.5 (-0.6 to 3.5) | 21.1%, -3.9 (-5.7 to -2.1) | 2.7 | bar not met |

- `open` misses the bar on the second seed. Both seeds point the same way, so a small effect of 2 to 3 points stays likely; it isn't
  shown to be zero.
- `rob`: no difference seen in either direction (one seed, intervals about 2 points each way).
- No hole in GS: no lone player's interval comes near 25% (`ofr` is the highest, up to 14.2%).
- `ofr` +2.1 is on one seed and just clear of zero. The plan sets no bar for it, so it wasn't repeated.
- On our harbours GS wins 4.0 less against three Experts, one seed; it still wins clearly more than 25%.
- `main` is wide: builds, dev cards, knights and other cards, bank trades, and when to stop. This batch doesn't say which of
  them it is. The parts also needn't add up: a swapped part plays on positions the other player made.

## Safety run on our harbours (tenth audit, A)
**Written 2026-12-28 before any of these games.** Holes in GS were only looked for on its own harbours. So: v4.2 (`b180`), `mine`,
`ofr`, robber-hater (aims at one GS), trade-spammer and seven-hoarder, each alone against 3 GS (online rules, fair input), GS's
engine built with our harbours (`"ports": "built"`), seed 1212, 2,000 games each. **Bar: the upper end of every arm's 95% interval
(the usual one per game) is under 25%.** More than 1% error games voids an arm.

*Result* (measured 2026-12-28, Actions run 52307855296, 2,000 games an arm, 0 errors, no game at the turn limit): **passed, no hole.**

| Alone against 3 GS, our harbours | Wins | 95% |
|---|---|---|
| `ofr` | 15.4% | 13.9 to 17.1 |
| v4.2 | 15.0% | 13.5 to 16.6 |
| `mine` | 14.8% | 13.4 to 16.5 |
| robber-hater | 4.2% | 3.4 to 5.1 |
| trade-spammer | 3.1% | 2.5 to 4.0 |
| seven-hoarder | 1.6% | 1.1 to 2.2 |

**The same with three players** (written 2026-12-28 before any of these games, after C3 below passed): each of the six alone against 2 GS and
an empty fourth seat, our harbours, seed 1217, 1,500 games each. **Bar: every upper end under 33.3%.** Same error rule.

*Result* (measured 2026-12-28, Actions run 52382041436, 0 errors, no game at the turn limit): **passed, no hole.** `mine` 24.9% (22.8 to 27.2), v4.2
23.5% (21.5 to 25.7), `ofr` 22.4% (20.4 to 24.6), trade-spammer 6.9% (5.8 to 8.3), robber-hater 6.6% (5.5 to 8.0), seven-hoarder 3.7% (2.8 to 4.7).

## What GS doesn't know (tenth audit, C)
**Written 2026-12-28 before any of these games.** All on our harbours (`"ports": "built"`), online rules, fair input. Intervals and
error bar as before. A miss keeps v4.2 there.

**C1, board turns.** GS sees the board through one of 12 ways to lay its numbering on ours (6 turns, 2 mirror images; `MATCH_TURN` in
`map.js`). The one in use (0) puts none of our nine harbours on a spot it knows; six of the others share three. Those six are only
two kinds: our harbours repeat every third of a turn, so 1, 3, 5 share its spots number 2, 5, 8 and 6, 8, 10 share 1, 4, 7. One of
each is played: **turn 1** (60 degrees) and **turn 6** (mirror image). 1 GS vs 3 Expert, seed 1211, 4,000 games each, and turn 0 again
in this bridge.
- Paired by board with the browser run on our harbours (52285802356, 36.5%). That run was the 8-bit copy, so the same pairing is also done
  against our own turn 0. *Clear gain* = the lower end above 0 in **both** pairings.
- A clear gain is repeated on seed 1216 (4,000 games, with turn 0 again) and counts only if clear there too.

**C2, 8 and 13 points.** The network knows only 10. From the first roll on, everyone's points are shown to it moved by 10 minus the
target (+2 or -3, never under 0 or under the points of the titles a player holds), so "10" is the real target; setup is shown as it is. Its own rules (no offers when somebody is
two from winning) then follow by themselves. 1 GS vs 3 v4.2, turn 0, 2,000 games each: 8 points seed 1213, 13 points seed 1214.
**Bar: lower end above 25%.**

**C3, three players.** Seat 4 of its engine stays empty: no pieces, no cards, passed over in setup and play, declines every offer. 1 GS vs 2
v4.2, turn 0, 2,001 games (three seat turns a board), seed 1215. **Bar: lower end above 33.3%.**

**Checks before C2 and C3** (seed 78, about 100 games each): 0 errors with everything compared after every move, and GS plays
sensibly: no games that hit the turn limit, and it still builds, buys, trades with the bank and closes deals at rates near its
4-player ones. The same job replays the first 100 games of B on our harbours: every winner must be the same as before the change.

*First check run* (52305176780): 100 of 100 old winners the same. 8 points (100 games) and three players (99): 0 errors, no turn limit,
builds and trades as usual: **passed**. 13 points: **failed**, 8 of 100 games stopped with an error (a player shown 1 point lost a
2-point title, which the mirror can't hold; now fixed by the rule about titles above), and 1 of 92 games hit the turn limit. It is
run again on seed 79, 200 games, beside 200 games of four Experts at 13 points on the same boards: passed if there are 0 errors and GS's
table hits the limit no more often than theirs, give or take 2 games.

*Second check run* (52308140448): **13 points failed again, so its 2,000 games are not played and v4.2 stays there.** 0 errors (also in the
100 old games of seed 78), but 5 of 200 games with GS hit the turn limit against 0 of 200 with four Experts. Games are longer too
(120 turns against 104) with twice the bank trades. In those small runs GS won 35.5% (29.2 to 42.3) and 29.0% (21.0 to 38.5); a game
at the limit goes to whoever leads. That's a hint only, not a result. Why those games stall was not looked into.

### What GS doesn't know, results (measured 2026-12-28, Actions runs 52316260473 and 52320744306, 0 errors, no game at the turn limit)

| 1 GS against v4.2 | Games | Wins | 95% | Verdict |
|---|---|---|---|---|
| turn 0 | 4,000 | 36.3% | 34.8 to 37.8 | reference |
| turn 1 | 4,000 | 37.1% | 35.6 to 38.6 | no clear gain |
| turn 6 | 4,000 | 38.0% | 36.5 to 39.5 | no clear gain |
| 8 points | 2,000 | 26.3% | 24.4 to 28.2 | **bar missed**: v4.2 stays |
| three players | 2,001 | 41.1% | 38.9 to 43.3 | **bar met** (33.3%) |

| Paired by board | against the browser run (36.5%) | against our turn 0 |
|---|---|---|
| turn 1 | +0.6 (-1.4 to +2.6) | +0.8 (-1.2 to +2.7) |
| turn 6 | +1.5 (-0.4 to +3.4) | +1.7 (-0.2 to +3.5) |

- Neither turn is clear in either pairing, so no repeat on seed 1216 and turn 0 stays. A gain of 1 to 2 points isn't ruled out for turn 6.
- The 8-bit browser copy plays like the full network: turn 0 minus the browser run is -0.2 (-0.8 to +0.5), same winner in 3,727 of 4,000 games.
- The report file of 52316260473 says "turn 0" for every arm. That's a label mistake of the merge step (now fixed): the job logs show
  turns 1 and 6 were played, and their winners differ from turn 0's.

## Second, only if this works
Catanatron's AlphaBeta (GPL-3, runner only, none of its code here). **Written 2026-12-28 before any game against it.**

- `github.com/bcollazo/catanatron`, commit `ecf931181b9a65bb4116a2153fb78c16f1438e00`. Its own list names AlphaBeta with a
  2-move look-ahead (`ab2`) as its best computer. Setting "contender" is the same player at this commit (it falls back to the
  same weights), so the only other candidate is `ab3p`: 3 moves with its own pruning.
- Same bridge idea: our engine referees, `tools/match/ctn_server.py` mirrors, `tools/match/ctn-bridge.js` compares after every
  move (the same list as above, the whole move list included, robber victims too). Their engine takes the referee's dice, stolen card and dev deck
  directly, and any harbour spots, so these games are on **our own boards and harbours**.
- **It can't trade with players:** it never offers, and its search crashes on an offer. So the match has no player trades. A
  side run lets three Experts trade among themselves while AlphaBeta declines.
- **It looks at hidden cards** (its search reads opponents' real hands, dev cards and deck order). In the match it gets a
  seat-fair game: opponents' dev cards and the deck are mixed anew each move, and their hands come from a card count kept
  from public events, where a card stolen between two others is a random guess until something contradicts it. A side run
  gives it the real cards.

| Topic | Theirs | Bridge |
|---|---|---|
| Bank short, one player due | nobody gets any | patched, `shortBank` |
| 10 points on another's turn | search thinks the game is over | the winning mark is lifted for that decision, `endOther` |
| Road past a corner an opponent settled | sometimes allowed | not offered to it, `roadExtra` |
| Road into an opponent's town, ties, title under 5 roads after a cut | counted differently | patched, `roadLen`, `roadTitle` |
| Free roads, wasted road card | must place both / not playable | patched, `freeRoads`, `lastRoad`, `roadsWasted` |
| Year of plenty with a nearly empty bank | one card allowed | not offered to it, `yopOne` |
| Discards | one card a step, by seat number | collected into one discard |

**Checks first** (each must pass; seeds and sizes fixed now):
1. v4.2 vs 3 Hard, seed 800, games 0-999: every winner equals the published run, 0 errors.
2. The six planted faults: an error in 8 of 8 games each.
3. Their own tests pass (the ones that need no extra packages). `ab2` through the bridge wins at least 49 of 52 games against 3
   random players. `ab2` vs 3 of their ValueFunction players, 400 games in their own tool and 400 through the bridge with
   native cards: the two win shares don't differ at the 1% level.
4. `tools/match/test_ctn_fair.py`: with hidden cards swapped, what the seat gets stays the same; the native game doesn't.
5. `ab2` or `ab3p`: 1 vs 3 Hard, no player trades, seed 900, 400 games each. The higher share plays; within 3 points, `ab2`.
   `ab3p` is dropped if it needs more than 2 minutes a game.

*What they gave* (measured 2026-12-28, Actions run 52303526749): **all passed, `ab2` plays the match.**
1. 1,000 of 1,000 winners the same, 0 errors.
2. All six faults: an error in 8 of 8 games each; without a fault 0 errors in 8.
3. Their tests: 277 passed. Against random players 52 of 52. Against 3 ValueFunction players 143 of 400 through the bridge
   (35.8%, 31.2 to 40.6) and 31% of 400 in their tool. The tool prints only the rounded share, so 122 to 126 wins; even at 122
   the difference has p = 0.12.
4. Passed (1,508 swapped hands, 256 swapped dev cards).
5. `ab2` 10.5% (7.9 to 13.9), `ab3p` 10.3% (7.6 to 13.6), 0 errors: within 3 points.

`ab2` hardly ever buys dev cards (0.12 a game). It does the same in its own tool, so the bridge isn't the cause.

**Match** (seed 1300, no player trades, even = 25%): **CA** 1 Expert vs 3 AlphaBeta, 1,000. **CB** 1 AlphaBeta vs 3 Expert,
1,000. Verdict and error bar as above. (The side runs CC, trades among the Experts, and CD, AlphaBeta seeing the real cards, were
dropped by the ninth audit before any Catanatron match game.) It waits until the diagnosis above is in.

**Result** (measured 2026-12-28, Actions run 52382041436): **Expert is stronger, by a lot.**

| | Games | Errors | Wins | 95% | All errors against the winner |
|---|---|---|---|---|---|
| CA: 1 Expert vs 3 AlphaBeta | 998 | 2 | 76.9% | 74.1 to 79.4 | 74.0 to 79.2 |
| CB: 1 AlphaBeta vs 3 Expert | 996 | 4 | 4.0% | 3.0 to 5.4 | 3.3 to 5.9 |

- All six error games are the same fault of ours: the card count we keep for AlphaBeta found a contradiction it couldn't repair. Under the
  1% bar, so left as it is.
- Time a move: AlphaBeta 130 to 166 ms, Expert 17 to 22 ms. No player trades, since AlphaBeta can't trade.
- What the bridge may have cost AlphaBeta: it plays without its look at hidden cards, with a card count of ours. How much that costs was not measured.

## Running it
Push a branch `match-run/<name>` whose `.github/match-run.json` lists the runs; `.github/workflows/match.yml` splits
them over at most 12 jobs, no secrets, read-only token that is not left on disk, and merges them into the run summary.

**Cap since 2026-12-28:** at most 16 jobs running *or waiting* over all our runs in all repos (more blocks the sites' deploys).
Before each launch count the unfinished jobs with `gh`, allow for runs whose plan job hasn't made its jobs yet, and launch
only as many parts as fit. The Catanatron checks and match therefore go in batches: one branch and one short
`match-run.json` each, same seeds and sizes as fixed above.
