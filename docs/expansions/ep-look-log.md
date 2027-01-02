# Explorers & Pirates: Hard with a look-ahead on top (a TEST, branch `ep-look`)

## WHERE THIS STANDS
- 2027-01-02: the tool, its worker and clock wiring and its tests are written; two candidate forms (A, B below). Nothing counted yet, no GitHub run started.
- **STOPPED by the rule in "Pauses first" (2027-01-02): on s5 the middle look gets 4 tables, not 8; on s4 31.7% of looks get none.** Nothing more is run until the lead decides. The arena seat that draws tables is being made by T&B's builder on `tb-look`.
- Only if the lead goes on: run `tests/x-ep-look.test.js` (its clock test has never run), `tests/x-ep-look-crew.test.js` (never finished), `tests/x-ep-look-leak.test.js` with `EP_LOOKS=40`, and T&B's `x-tb-look`, `x-tb-look-crew` and `x-look-tables` after the merge. Then the timing, when the lead says the laptop is quiet.
- Still to build before a ranking: the arena has no `ctx` yet that draws 8, 4 or 0 tables from the timed shares (`tb-look-log.md`, step 8, how-to 5).
- **Nothing here goes on the site.** No change to `index.html`, `js/x/list.js`, `js/x/ep.js`, `js/x/ep-ai.js` or any page.
- Worktree `C:/Users/timha/AppData/Local/Temp/claude/wt/catan-ep-look`, branch `ep-look`, made from `tb-look`. `js/x/ep.js`, `js/x/ep-ai.js`, `tests/ep-ai-old.js` and the `ep` part of `tools/x/kits.cjs` are the same as origin/main's (checked 2027-01-01 with `git diff`).

## Question
Tim, 2027-01-01: "okay so training a master AI for the expansions is basically starting from scratch, right? Or does our master in our base game help train the masters for the expansions?" ... "do whatever you recommend." And: "I'm just trying to make plans that take a long time so I can always have this running in the background. If there's things to do, make sure that It keeps working."

So: is Explorers' Hard as it is live now (net g2a, whole-turn search over building and over sailing) with a look-ahead on top clearly stronger than that Hard? The same method passed on Traders & Barbarians (`tb-look-log.md`): 33.4% of 960 games against three Hards, even share 25%.

## Method
As `tools/x/tb-look.cjs`. At a decision, Hard's best few different answers are played on by a mover in every seat, on the same made-up tables with the same dice, until my next turn begins. There g2a says how likely I am to win (1 or 0 if the game is over). The worst half is dropped on the way; Hard's own judgement of an answer counts like k more tables; Hard's own answer is always among them.

| Decision | Answers compared |
|---|---|
| trade and build | the best different first moves of Hard's own turn search; "go sailing" always among them |
| sailing | the best different sailing plans, each starting with another leg (a ship to a place, or something a ship does where it is), up to the first tile turned over; "stop sailing" always among them. Plans with the same moves in another order count once. The chosen plan is then followed up to its first turned tile without another look (`whole=1`, set 2027-01-01 before any counted game: with a new look at every leg, s5 took about 39 looks an own turn, *measured* on one unfinished game) |
| where the pirate goes, and whom he robs | Hard's own list and judgement |
| the two starting towns (not s1, whose start is fixed) | Hard's own list and judgement; played on to my second turn |
| everything else (catch roll, chasing the pirate, which of two tiles, discards, answers to offers, starting road and ship) | stays Hard's |

**How far off is the next turn.** The net was trained on "1 roll until I act" at the start of a player's own turn (`ck-data.cjs`). `judgeH` by itself would say a whole round there (T&B's has a case for it, this one doesn't), so the look-ahead tells it 1.

## What is hidden, and how a made-up table is dealt
Only from Hard's own view (`lookH`: the public table and the seat's own hand), never from the real state.

| Hidden | What the seat may know | Dealt |
|---|---|---|
| the cards in the other hands | how many each has; the bank is public, so how many of each kind are out | those cards, shuffled, as many to each as they hold. Which card a pirate took is not remembered: Hard doesn't either |
| what lies under each unexplored tile | the box of each region (west, east) is printed, and what was turned over is public | what is left of that region's box, shuffled over its unexplored tiles |
| the order of the number tokens | the tokens of each region, and those already on tiles | the rest of them, shuffled |
| the numbers of the fishing grounds | 1-3 in the west, 4-6 in the east; in s3 one of the west's stayed in the box, nobody knows which | the unseen ones, shuffled; the one too many is left out at random |
| the numbers under the hideouts | the tokens, and those of hideouts already taken | the rest, shuffled |
| both random seeds (dice, catches, chases, heroes, stolen cards) | nothing | new ones |

Explorers has no development cards. Gold, cargo, supplies, tracks and the villages that were found are public.

## Seeds
**920 to 939 are this test's** (checked 2027-01-01: no setting in `tools/`, no log in `docs/expansions/`, no `ck-run/*` branch and no waiting run uses them for Explorers).
920 = ranking. 921 = the confirming run. 930 to 939 = laptop timing and rehearsals, never counted.

## Bars (fixed 2027-01-01, before the first counted game)
One look-ahead seat against three live Hards (`--b js/x/ep-ai.js`), 4 players, the scenarios s1 to s5 in turn; even share 25%; 95% Wilson intervals.

| Step | Seed, games | Rule |
|---|---|---|
| Ranking, at most 3 forms | 920, about 300 each | picks the form with the highest share, nothing else. Not evidence of strength |
| Confirming run, the one form | 921, about 900 | read once, when complete. **Pass: lower bound above 25% and no scenario proven under 25%** (every scenario's upper bound at or above 25%) |
| What a pass means | | share at least 30%: "worth going on". Under 30%: "a small gain" |
| Always | | 0 refused moves; a run that stops with an error is explained before it is repeated |
| A miss | | written down, and that ends it: no second confirming run, no looser bar |

Budget: at most 40 job-hours on GitHub, at most 15 before the confirming run; at most 4 open jobs of this test, one run after the other.

**Speed is reported with every form**: seconds an own turn and the longest single move. T&B's winner was too slow for one core (about 4.7 s an own turn), so cheap forms are among the candidates.

**Order: time first, then rank (the lead, from the auditor, 2027-01-02, before any counted game; replaces the order of 01-01, where the ranking could go first).** T&B's form missed the speed bar with 6 workers (`tb-look-log.md`, step 7), so here:
1. The clock and the wait tool are built once, by T&B's builder on `tb-look`; its commit comes here through the lead. `tools/x/ep-look.cjs` already works with the worker tools (`x: 'ep'`).
2. Each form is timed for 1 to 2 games on the slowest scenario and on s5, 6 workers, on a quiet laptop, when the lead says so. Limit: the longest wait between a person's own turns under 15 s, pauses included.
3. **Only forms whose middle look keeps at least 8 tables under the clock are ranked**, at the tables the clock gives. No ranking goes to GitHub before that.

## Candidate forms (2027-01-02, before any counted game)
All: `top=4,rounds=1`, 8 tables a look or more. Rough cost, *measured* 2027-01-02 on one laptop core with other builders' work running, no clock, one game each on s5 and s4, seed 932 (not counted). Load inflates the numbers and it changed between rows: C plays 2632 and 3116 made-up rounds a game where A plays 1694 and 1312, yet took no longer, so A's true cost is below its row.

| Form | `--look` | s an own turn, s5 / s4 | longest move | looks an own turn |
|---|---|---|---|---|
| A | `mover=old,worlds=8,top=4,rounds=1` | 4.9 / 5.6 | 1.9 / 2.4 s | 6.1 / 5.9 |
| B | `mover=light+old,worlds=8,top=4,rounds=1` | 6.0 / 6.1 | 2.6 / 2.6 s | 7.5 / 7.2 |
| C, dropped | `mover=old,worlds=16,top=4,rounds=1` | 4.3 / 5.1 | 1.9 / 1.8 s | 5.5 / 6.1 |
| dropped | `mover=light,worlds=8,top=4,rounds=1` | 20.9 / 22.0 | 7.6 / 11.6 s | 6.3 / 6.5 |

`old` = the first version's Hard, without a net, plays the made-up games on; g2a still judges. `light+old` = a short g2a search for me, `old` for the others.
- **`light` in every seat is dropped before timing** (*reasoned* from the measured cost): about 4 times what T&B's form cost on one core (4.7 s an own turn), and that one missed.
- **C is dropped too:** the clock gives a look at most 8 tables, so on it C is A.
- **The longest wait of A and B is not known, and the pauses are the danger, not the thinking** (*reasoned* from the same games). A computer made about 21 to 29 moves per own turn there (seconds an own turn divided by ms a move; answers to offers and the start are in it), because every step of a ship is a move. At Fast that is about 6 to 8 s of whole pauses a computer, 18 to 24 s for three, more than the whole 15 s before any thinking. T&B's traders had 7.6 to 12.7 s of pauses in its rehearsals and then 92% of its looks got no tables. The clock shortens the pauses but counts them whole when it looks ahead, so on s4 and s5 many looks may get only what fits in their own 260 ms pause: 18 to 20 made-up games, at about 12 ms each with 6 workers about 230 ms (A), at about 18 ms about 350 ms (B).
- So plain Hard itself may already pass 15 s at Fast on s4 and s5. Not timed. Shorter pauses for the steps of one ship would change that, but it is the page's look and not this test's to decide.
- Slowest scenarios: s5, then s4 (*measured* 2027-01-01, a made-up round with `old`: 23, 25, 28, 35, 48 ms in s1 to s5).

## Pauses first (ordered by the lead 2027-01-02, written and committed before the first game of it)
**Question:** how much of a person's wait is only the page's pauses, with plain Hard in every seat? 10 games each on s4 and s5, 4 players, seed 934, the person in seats 0 to 3 in turn. Counting, not timing.

**The pauses, read from `js/app.js` on origin/main 0e9a7fd (`scheduleBots`, lines 1040 to 1082):** at Fast every batch of computer moves waits 260 ms, 350 ms more when the last entry of the log is a roll. A ship's step gets the same 260 ms: the 330 ms for `ep.step` in `ep-ui.js` is used at Normal only. Waiting for an OK on a notice is not counted. The clock shortens a pause as `look-clock.js` `pause` does, which the page does today only for the base game's Master.

**Rule: this line stops if, on s4 or on s5,**
1. the middle look (all looks of the scenario's games in a row by tables, the lower of two middle ones) gets fewer than 8 tables from the clock, or
2. more than 25% of the looks get no tables.

How the tables are counted: the real clock (`look-tables.cjs`) runs on a made-up time. A made-up round of form A costs a quarter of its one-core time (35.3 ms on s4, 47.6 on s5, so 8.8 and 11.9 ms), twice that in the start. Hard's own thinking is taken as nothing, which favours the form. The same count with Hard's own thinking (508 and 721 ms a turn on one core, over 6 looks) is reported beside it and decides nothing; if only that one fails, the lead decides.

Script: `node tools/x/ep-look-pauses.cjs --scen s4,s5 --games 10 --seed 934 --out <file>`, and with `--own 1`.

### Result (2027-01-02): STOP on both scenarios
Moves and pauses are *counted* from whole games of plain Hard, 0 refused. The tables are *reasoned*: the real clock fed with the costs above. Middle and 95% are of the waits between two turns (116 on s4, 125 on s5); the longest includes the start.

| | s4 middle / 95% / longest | s5 middle / 95% / longest |
|---|---|---|
| Pauses whole, s | 17.2 / 22.1 / 23.9 | 17.4 / 22.1 / 24.9 |
| Pauses shortened, s | 13.9 / 14.2 / 14.4 | 14.0 / 14.2 / 14.4 |
| Left of the clock's 12.8 s, s | -1.1 / -1.4 / - | -1.2 / -1.4 / - |
| Thinking, all but a little of it during the pauses, s | 3.5 / 4.8 / 5.3 | 3.3 / 4.7 / 5.4 |
| Moves | 66 / 86 / 95 | 68 / 87 / 95 |
| of them ship steps | 30 / 44 / 52 | 29 / 43 / 50 |
| Looks | 26 / 39 / 45 | 28 / 38 / 44 |

| Looks with | s4, 3,209 looks | s5, 3,577 looks |
|---|---|---|
| 8 tables | 62.5% | 22.4% |
| 4 tables | 5.7% | 40.8% |
| none | **31.7%** (limit 25) | **36.8%** (limit 25) |
| middle look | 8 | **4** (needs 8) |

- **Plain Hard as it is live, with no look-ahead, is over 15 s in pauses alone in 74% (s4) and 76% (s5) of the waits at Fast.** The page shortens pauses only for the base game's Master.
- **s4's stop hangs on how looks are counted, s5's doesn't** (looked at after the result, decides nothing). A refused sailing look is asked again at the next step of the ship. With every such run counted once, no tables is 12.0% on s4 and 17.5% on s5, and the middle look stays at 8 on s4 and at 4 on s5. So s4 would pass and s5 would still stop the line.
- Nearly all tables come from thinking during a look's own pause of 260 ms or less. A look with four answers needs 23.5 made-up games: 207 ms on s4 fits, 280 ms on s5 doesn't.
- The count with Hard's own thinking (`--own 1`) was stopped unfinished: it can only leave less time, and the favourable count had already failed.
- Corrected: "Candidate forms" above says many looks get little because the pauses eat the limit; right, but it put the pauses at 18 to 24 s in general. Counted, 17 s is the middle and 22 s the 95% wait.
- NOT checked: s1 to s3 (one uncounted game on s2: pauses 12.0 s in the middle wait, 99.5% of looks with 8 tables); other player counts; the real speed with 6 workers; a pass for a cheaper form (fewer answers).

## The clock here (2027-01-02, written, not run yet)
`look-tables.cjs` came from `tb-look` 85aee3b by a merge. `ep-look.cjs` takes `ctx` as `tb-look.cjs` does; no time = Hard's own move. Two things the clock can't know are handed in by `ep-look.cjs`:
- `clockView`: Explorers' starting steps in the form the clock reads. Ports and towns are looks; the roads and ships at the end of the start (a pause each) are not counted.
- `COST`: 6 looks and 6 s of whole pauses a computer's turn (from the games above); ms of 6 workers for a made-up game 6, 6.5, 7, 9, 12 in s1 to s5 for A (*reasoned*: one core's time divided by 4), half more for B. Only a start, the clock follows what it sees.

One game: `node tools/x/tb-look-wait.cjs --x ep --clock --look "mover=old,worlds=8,top=4,rounds=1" --scen s5 --seed 933 --me 0 --workers 6 --out <file>`; B with `mover=light+old`.

## Checks (*measured* 2027-01-02, laptop, other builders' work running)
- `x-ep-look.test.js`, 4 of 4, before the clock came in: 1,814 made-up tables possible and equal to the seat's view; 8 whole games in s1 to s5 with 2, 3, 4 and 6 players, 0 refused, 0 broken, 0 left out; same seed, same game; the copy inside = the live Hard.
- Faults it noticed: number tokens not taken out of the box, a seat that sees one gold more, a plan's last move first, a copy that searches less, judging a round away, tables dealt by chance. **One was not noticed:** the mover's own seed by chance. At Hard level the mover hardly ever draws from it (the dice come from the made-up table's seed), so it changes next to nothing.
- `x-ep-look-leak.test.js` for A, B and C: 0 of 120 looks differ when the other hands, tiles, tokens and both seeds are changed (every number compared); each of the three planted peeks caught in every scenario. No pirate look was among them.
- Arena, seeds 931 and 932, 13 games with this version: 0 refused, 0 broken, 0 left out.

## Results
None.
