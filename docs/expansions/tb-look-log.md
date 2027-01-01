# Traders & Barbarians: Hard with Master's look-ahead on top (a TEST, branch `tb-look`)

## WHERE THIS STANDS (2027-01-01)
- Step 1 done: plan, seeds and bars below were written before the first counted game.
- Next: step 2, the cost of a played-out round on the laptop.
- **Nothing here goes on the site.** No change to `index.html`, `list.js`, `tb-ai.js` or any page.
- Worktree `C:/Users/timha/AppData/Local/Temp/claude/wt/catan-tb-look`, branch `tb-look`, from main 8dcbefe (g1c inside).

## Question
Tim, 2027-01-01: "okay so training a master AI for the expansions is basically starting from scratch, right? Or does our master in our base game help train the masters for the expansions?" The lead's answer: the way of thinking ahead carries over, the network doesn't. Tim: "do whatever you recommend."
So: is T&B's Hard (net g1c, whole-turn search) with a look-ahead on top clearly stronger than that Hard, at a thinking time a laptop can give (at most 15 s between a person's own turns in fast play, three such computers, pauses included)?

## Plan
Same method as `js/own/own-deep.js` / `own-look.js`, with what T&B has instead:
| Master (base game) | here |
|---|---|
| a made-up table: other hands, cards and deck dealt from the seat's view and the card counting | the same from `lookH`'s view: other hands dealt from the cards nobody can see (the bank is public, so their number per kind is known), development cards, event cards, fish, goods piles and barbarian cards from what is left; new dice. No card counting: Hard has none either |
| candidates = the network's best answers | the best different first moves of Hard's own turn search; Hard's own move always among them |
| played on by the network in every seat | by a mover with g1c, full search or a cheaper one (measured in step 2) |
| judged by the network at the start of my n-th next turn | by g1c's chance to win at that moment; 1 or 0 if the game is over |
| worst half dropped on the way | the same |
| c = 0.01 per e-fold less likely | Hard's own judgement of a candidate counts like a number of extra worlds |

Code: `tools/x/tb-look.cjs`, loaded only by the arena (`ck-arena.cjs --look`). Tests: `tests/x-tb-look.test.js`.

## Seeds
900 to 919 are this test's (checked 01-01: no T&B or pair setting or log uses them; 900 and 901 occur in old base-game notes only, other games). 900 = ranking, 901 = the confirming run, 910 to 919 = laptop timing and rehearsals, never counted.

## Bars (fixed 2027-01-01, before the first counted game)
One look-ahead seat against three g1c exactly as on main, 4 players, the six boards in turn, small variants as in every T&B arena; even share 25%; 95% Wilson intervals.
| Step | Seed, games | Rule |
|---|---|---|
| Ranking, at most 3 settings | 900, about 300 each | picks the setting with the highest share, nothing else. Not evidence of strength |
| Confirming run, the one setting | 901, about 900 (interval about +-3) | read once, when complete. **Pass: lower bound above 25% and no board proven under 25%** (every board's upper bound at or above 25%) |
| What a pass means | | share at least 30%: "worth going on". Under 30%: "a small gain" |
| Always | | 0 refused moves; a run that stops with an error is explained before it is repeated |
| A miss | | written down, stop: no second confirming run, no looser bar |

Budget: at most 40 job-hours on GitHub, at most 15 before the confirming run; at most 4 open jobs of this test, one run after the other.

## Results
(none yet)
