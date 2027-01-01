# Traders & Barbarians: Hard with Master's look-ahead on top (a TEST, branch `tb-look`)

## WHERE THIS STANDS (2027-01-01, evening; the first builder stopped here because the lead chat was reset)
- **Done:** step 1 (plan, seeds, bars). Step 2 measured (below). Step 3 is built; its tests are NOT all green yet.
- **No counted game has been played. No GitHub run was started** (0 job-hours used). Seeds 900 and 901 are untouched.
- **Nothing here goes on the site.** No change to `index.html`, `list.js`, `tb-ai.js` or any page.
- Worktree `C:/Users/timha/AppData/Local/Temp/claude/wt/catan-tb-look`, branch `tb-look`, from main 8dcbefe (g1c inside).

### Built
| File | What | State |
|---|---|---|
| `tools/x/tb-look.cjs` | `make({worlds, top, rounds, mover, k, gap, wide, halve, setup, robber, turn, peek})`: made-up tables, candidates, played-out rounds, choice | works in 2 rehearsal games and in the tests |
| `tools/x/ck-arena.cjs --look "mover=old,worlds=32"` | side A = Hard + look-ahead; the results file is written after every game; the report shows looks, changed moves, seconds per own turn | used in one rehearsal of 2 games. The slices, `--merge` and the saving with `--look` are untested |
| `tools/x/ck-run.yml` | arena jobs: limit 290 minutes (was 200), and the artifact is uploaded also when a job is cut | untested, shared file: on this branch only |
| `tools/x/tb-look-time.cjs` | the timing below | used |
| `tests/x-tb-look.test.js` | 4 tests | see next table |

| Test | State |
|---|---|
| a made-up table is possible and looks the same to the seat | **never passed.** First version failed because the view has `x.tb.me.last` (a note for the page about my last card), which `lookH` leaves out; the test now skips that field. That version was stopped after more than 5 minutes without finishing this first test: a busy laptop, or too much work (18 games, 2/4/6 players), or something stuck. Find out which before anything else |
| nothing hidden is used | passed in the first version, and a planted peek (`peek: 1`, plays on the real table) was caught. Since then the test got a quicker walker and fewer positions: that version has not been run to the end |
| whole games: no refused moves, same seed same game, no refused moves in the made-up games | passed in the first version; now only 2 of the 6 games are played twice, not run since |
| plain Hard unchanged beside it, no page knows it | passed in the first version, not run since |

Not checked: that the arena without `--look` gives the same games as on main (compare one small run on both), and the full unit suite (675 on main plus 4).

### Measured cost (laptop ON BATTERY, one core, other agents working)
One made-up round = from a seat's turn to the start of its next turn. Milliseconds a round, load 18% at the start, 32% between the tables' halves, 81% at the end (so the 6-player numbers are the worst). Script: `node tools/x/tb-look-time.cjs`, seed 910. Broken moves in all of them: 0. All *measured*.

Movers (who plays the made-up games; g1c always judges the end): `full` = Hard as it is; `mid`, `light` = g1c with a much smaller turn search; `old` = the first version's Hard, no net, in every seat; `light+old` = light for me, old for the others. No offers between players in the made-up rounds, except in the busy table.

| Board | 2 players light / old | 3 players light / old | 4 players light / light+old / old | 6 players light / old |
|---|---|---|---|---|
| none | 36 / 13 | 31 / 9 | 86 / 27 / 21 | 89 / 21 |
| fish | 38 / 8 | 44 / 6 | 106 / 27 / 15 | 230 / 47 |
| rivers | 62 / 12 | 32 / 7 | 84 / 23 / 14 | 183 / 52 |
| caravans | 44 / 9 | 67 / 17 | 66 / 24 / 15 | 131 / 35 |
| attack | 143 / 20 | 123 / 19 | 121 / 42 / 21 | 270 / 59 |
| traders | 109 / 19 | 113 / 14 | 214 / 71 / 24 | 720 / 135 |

Full search in every seat (4 players, laptop at 100%, with offers, so about 1.5 times too high; traders not read): none 374, fish 430, rivers 520, caravans 224, attack 908; in the same run light 151, 143, 137, 81, 145 and mid 183, 192, 191, 97, 378. About 37% of a light round is the network (`net1`), 10% `feats` (profile). Making up a table: about 0.5 ms.

Hard itself: 49 to 365 ms a turn with 4 players. A rehearsal with `mover=old, worlds=8` (top 4, 1 round), 2 games on the plain board, seed 912: 3.35 looks an own turn, 18 made-up rounds a look, 0.19 s a turn look, 0.22 s a robber look, 0.39 s a town look, **0.72 s an own turn**, another move than Hard's in 14 of 87 looks, 0 refused, 1 of 2 won (says nothing).

### What fits in 15 seconds (*reasoned* from the numbers above, 4 players)
- Three computers make about 12 to 22 moves between a person's turns; the page waits 260 ms a move and 350 ms more a roll at Fast: about 4 to 6 s. Leaves about 3 to 3.6 s of thinking for each computer's turn, so about 1 s a look.
- With halving a look of W worlds and 4 candidates plays about 2.25 to 2.75 x W rounds. On **one** core: old fits 16 to 32 worlds, light+old about 12 (traders 6), light about 4 (traders 2). Full never fits on one core.
- The base game's Master uses up to 6 workers. With about 4 times the speed: old 32 worlds and 2 rounds, light+old 32, light 16 (traders 8).
- So step 2's answer: yes, 8 worlds x 4 candidates x 1 round fits with a cheap mover, already on one core with `old`.

### Forms to try on seed 900 (at most 3; write the final ones here, with a commit, BEFORE the first counted game)
| | Settings | Why | Seconds of one core a game, *reasoned* |
|---|---|---|---|
| A | `mover=old,worlds=32,top=4,rounds=1` | cheapest, most worlds: is a rough but wide look enough? | about 45 |
| B | `mover=light,worlds=16,top=4,rounds=1` | everyone plays close to Hard: better made-up games, fewer of them | about 180 |
| C | `mover=light+old,worlds=24,top=4,rounds=2` | further ahead, as the base game's Master does | about 200 |

k = 8 (Hard's own judgement counts like 8 worlds) and gap = 0.08 in all three. These seconds are guesses for the laptop; GitHub's machines may be slower. A round of 320 games each comes to roughly 1 + 4 + 4.5 job-hours with 4 slices a job if all four run at full speed, maybe 1.5 times that. **Measure first** (next steps, 3): it must stay under 15 job-hours.

### Next steps, exactly
1. Check free commit memory (at least 4 GB). `Set-Location` to the worktree, then `node --test --test-name-pattern="made-up table" tests/x-tb-look.test.js` in the background. If it is only slow, take fewer positions or boards; then run the whole file. All 4 tests must pass, and the peek must be caught.
2. Same games as main without `--look`: `node tools/x/ck-arena.cjs --x tb --b js/x/tb-ai.js --games 12 --seed 913` here and in a worktree at main; wins, turns and moves must be equal.
3. Cost of each form, one at a time: `node tools/x/ck-arena.cjs --x tb --b js/x/tb-ai.js --games 4 --seed 914 --v --out <scratchpad>/x.json --look "mover=light,worlds=16,top=4,rounds=1"`. Games 0-3 are all the plain board (the board changes every 4 games): also time `--scen traders` and `--scen attack`. Then `--merge` the files once, to test that.
4. Write the three forms and the expected job-hours above, commit, push.
5. Ranking, seed 900, 320 games each, one run after the other (at most 4 jobs open): settings file `{"x":"tb","par":4,"arena":[{"name":"A","args":"--b js/x/tb-ai.js --seed 900 --look mover=old,worlds=32,top=4,rounds=1","games":320,"jobs":1}, {"name":"B", ... "jobs":3}]}`, then C alone with 4 jobs. Push with `node tools/x/ck-run.cjs push tb-look-rank1 <settings.json>`, read with `ck-run.cjs wait tb-look-rank1 <folder>` (that fetches only the small `report` artifact). No spaces inside the `--look` value. Before each start count the unfinished jobs of all our runs.
6. Confirm the best one on seed 901 as in the bars, read once. Then the full unit suite once (`tests/*.test.js` and `tests/*.test.mjs`), log, commit, push, report, stop.

State of GitHub when this was written: `ck-run/pair-r2`, `ck-run/tb-g2`, `deep-run/a6-points13-rest1`, `-rest2`, `a6-friendlyhard` were open, 12 unfinished jobs in all, none of this test.

## The brief (its chat is gone; everything that binds)
**Goal.** Find out whether T&B's Hard (net g1c, whole-turn search) with Master's look-ahead on top is clearly stronger than that Hard, at a thinking time a laptop can give: at most 15 s between a person's own turns in fast play, three such computers. A test: nothing on the site, no menus, names or page work.

**Order, with a stop at each step.** 1 plan and bars. 2 cost; if not even 8 worlds x 3-4 candidates x 1 round fits, still measure one form at most about 3 times too slow. 3 build as its own file loaded only by the arena, with tests: no hidden information (planted peek seen to fail), no refused moves, same seed same game, plain Hard move for move as on main. 4 ranking. 5 confirming run. 6 stop and report; other player counts, trick bots, a clock and page work are not part of this. A miss is written down: no second confirming run, no looser bar.

**Limits.**
- At most 40 job-hours on GitHub in all, at most 15 before the confirming run. Each job under 5 hours, results saved in parts. A run that stops with an error is explained before it is repeated.
- At most 4 open jobs of this test, waiting ones included, one run after the other; over all our runs at most 18 unfinished jobs, counted before each start. `ck-run/pair-r*` and `a6-*` go first; `tb-g2*` is filler like this: share.
- Download only with `-p 'part-*'` (or this tool's small `report`), never whole artifacts. Outside AI code or weights never on the laptop. $0.
- Laptop: one heavy process at a time, at least 4 GB free commit memory, headless, no windows or clicks. Speed numbers from a busy laptop are marked.
- Work only in this worktree, never push main, explicit paths, no `git add -A`, no force-push. Commits end with `Co-Authored-By: Claude Opus 5.6 <noreply@anthropic.com>`.
- Never ask permission; PowerShell, not Bash; files only with Write/Edit, no scripts in here-strings; nothing written into a `.claude` folder; no installs. Look at anything you didn't create before deleting it.
- PowerShell 5.1: `ConvertFrom-Json` into a variable before piping; no inner double quotes in `gh --jq`.
- Report to the lead, not to Tim: share won with interval and raw totals, per board, run ids, refused moves, seconds per decision and per round on the laptop, what was not verified, and go on / make it faster first / stop. Every claim marked measured or reasoned.

## Question
Tim, 2027-01-01: "okay so training a master AI for the expansions is basically starting from scratch, right? Or does our master in our base game help train the masters for the expansions?" The lead's answer: the way of thinking ahead carries over, the network doesn't. Tim: "do whatever you recommend."
So: is T&B's Hard (net g1c, whole-turn search) with a look-ahead on top clearly stronger than that Hard, at a thinking time a laptop can give (at most 15 s between a person's own turns in fast play, three such computers, pauses included)?

## Plan
Same method as `js/own/own-deep.js` / `own-look.js`, with what T&B has instead:
| Master (base game) | here |
|---|---|
| a made-up table: other hands, cards and deck dealt from the seat's view and the card counting | the same from `lookH`'s view: other hands dealt from the cards nobody can see (the bank is public, so their number per kind is known), development cards, event cards, fish, goods piles and barbarian cards from what is left; new dice. No card counting: Hard has none either |
| candidates = the network's best answers | the best different first moves of Hard's own turn search; Hard's own move always among them. Also where the robber goes, and the two starting towns. Everything else stays Hard's |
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
(none yet: no counted game played)
