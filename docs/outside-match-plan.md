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

## Second, only if this works
Catanatron's AlphaBeta (GPL-3, runner only, none of its code here).

## Running it
Push a branch `match-run/<name>` whose `.github/match-run.json` lists the runs; `.github/workflows/match.yml` splits
them over at most 6 jobs, no secrets, read-only token that is not left on disk, and merges them into the run summary.
