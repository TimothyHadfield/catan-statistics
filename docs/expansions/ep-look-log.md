# Explorers & Pirates: Hard with a look-ahead on top (a TEST, branch `ep-look`)

## WHERE THIS STANDS
- Written 2027-01-01, before any game: method, bars, seeds. Nothing counted yet, no GitHub run started.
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

**Speed is reported with every form**: seconds an own turn and the longest single move. T&B's winner was too slow for one core (about 4.7 s an own turn), so cheap forms are ranked too.

**Order of the two runs (the lead, from the auditor, 2027-01-01, before any counted game).**
- The ranking run may go out on its own: at most 15 job-hours, after the report to the lead.
- **The confirming run is held until the chosen form has been timed with 6 workers on the laptop** (as `tools/x/tb-look-crew.cjs` and `tb-look-wait.cjs` do for T&B). Limit: the longest wait between a person's own turns under 15 s, pauses included.
- So `tools/x/ep-look.cjs` is built so that those worker tools can use it.

## Forms to rank
Not chosen yet: after the timing, here, with a commit, before the first counted game.

## Results
None.
