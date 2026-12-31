# One network for more kinds of table

## SHIPPED 12-31: v5.1 plays the Open table with 4 players (main 84749ae, app.js 88, own files 3)
- **`wopen-late`, read once, complete: 4,172 of 16,000 = 26.07% (25.40-26.76)**, one v5.1 vs 3 v5.0, seed 3131, run 52864174597 (job 3 from its second attempt, see below). Lower end above 25% = v5.1.
- On the merged code (main c475c6f in): unit suite 450 of 450. Page, three whole games: Open phone 310 moves (p95 39 ms), Open laptop 217, Standard phone 371; all v5.1, 0 errors, nothing too wide.
- Standard the same as main's: not played again, since main hadn't changed `js/own/` or `js/ai.js` since the check at d17f86d, and neither had this branch.
- Still v4.2: 13 points, No trades, Ask or offer, Open with 3 players. Not measured: v5.1 itself against v4.2 or Hard at the Open table, real iPhone, people.

## HANDOVER 12-30 evening (done; kept for the record)
**Job: ship our network at the Open table.** Its gate is passed (table under "Results so far"). Code: branch `open-ship`, da55851, worktree `C:/Users/timha/AppData/Local/Temp/claude/wt/catan-open-ship`,
`app.js?v=88`, own files v=3. Paths below: this branch (`own-wide`) is `.../wt/catan-own-wide`.

1. **Read `wopen-late`** (run **52864174597**, seed 3131, 16,000 games, 3 play jobs; still playing at 18:00 local, started 16:42). Read it once, only when complete:
   `node tools/own/open-late.js` (from this branch). It prints the result and the rule's answer. Never cancel or re-run it to get another number.
   **12-30, 20:43 local: play job 3 of 3 (games 10,672 to 16,000) timed out at the workflow's 240 minutes and saved nothing** (the other two took 157). It was re-run
   on the lead's word, same games, seed and code, **before any win count was read**. If it times out again: don't judge on 10,672 games, find the stuck or slow game
   (smaller jobs over that range with progress lines); a game that never ends would be a bug on the site too.
2. **The rule, fixed before the first game:** lower end of the 95% interval above 25% = Open ships as **v5.1**, as `open-ship` stands. Otherwise Open ships with the limits [2, 8] and the
   label **v5.0** at that table only: NOT built; build it, redo the page checks and send the lead the screenshots before any merge.

**The lead's four conditions. All hold = merge `open-ship` to main and ship without asking again:**

| condition | 12-30 evening |
|---|---|
| 1. `wopen-late`'s lower end above 25% | **open** |
| 2. newest main merged in, app.js above main's, then the FULL unit suite passes | met for main d17f86d (446 of 446). **Main has moved, so do it again:** Explorers is in (92227cc: list.js v10, ep v5, app.js still 86), save-kit is coming (app.js 87, online.js, standin.js v2, net.js v8) |
| 3. Standard move for move the same as main's v5.1 | met for d17f86d: 1,979 moves in 6 games (3 and 4 players), 0 different; v5.0 by name 1,060, 0 different. Repeat if main changed `js/own/` or `js/ai.js` |
| 4. one Open game on the final merged code, phone width, no errors or fallbacks | to do on the final code. Before the last merges: 309 moves, all v5.1, p95 59 ms, 0 errors; the lead approved those screenshots |

**Merge main only once, right before shipping, when 1 is in** (lead). Commands, in this order:
- `git fetch`, `git merge origin/main` in `catan-open-ship`; settle conflicts by hand; every `?v=` and `js/x/list.js` entry as in main, app.js one above main's (and at least 88), own files v=3, `own=3` in `js/app.js` and `speed.html`.
- `node --test --test-concurrency=3 (Get-ChildItem tests/*.test.js | % { "tests/$($_.Name)" })`, in the background: about 10 minutes.
- `node tools/own/open-same.js <folder under wt that holds main's code>` (it was `catan-late-offers`, at d17f86d; check that its HEAD is main first, or make a new worktree of origin/main).
- `node tools/own/open-page.mjs C:/Users/timha/AppData/Local/Temp/claude/wt/catan-open-ship <screenshot folder> v5.1`. It plays an Open phone, an Open laptop and a Standard phone game. Good = `notWanted` 0, `errors` 0, `tooWide` 0; look at the pictures.
- Fetch again; if main moved, start over. `git push origin open-ship:main` (never forced), then `python ~/.claude/hooks/live-check.py <repo>`. Report the commit and the file numbers.
- After: `wopen-late`'s result into this file and `docs/ai-strength.md` (its Open section speaks of v5.0's limits), Catan `progress.md`, and the ship list in `docs/late-offers.md`.

13 points and No trades missed their gate and keep v4.2. The big training run below is on hold. Other work of this builder: `docs/look-live-plan.md` on branch `look-live`.

Written 2026-12-30, before any run. Branch `own-wide`, made from `own-net` (152dc9c). Main line: `own-net-plan.md`.
**Authorized: everything up to and including the small end-to-end run. The big training run waits for the lead's review.**

## Tim's words (12-30)
"okay to set up versitility, let's also create some different trade versions on the cite aswell."
Goal: our own network, better than any public AI, that we can change; "nearly impossible to have a winning record against in the
long run, no matter the human." (12-23: rule changes matter, for rules we have and rules we add later.)

## Order
1. **3 players.** 2. **8 and 13 points** (the site offers 8, 9, 10, 11, 12, 13). 3. **Trade versions:** no trades, then open trading; asks last.

Later, not here: 5-6 players (30 tiles), expansions, play styles.

**The trade rule** `st.rules.trade` (shared with branch `trade-versions`, which puts it on the site):
| value | rule |
|---|---|
| `'none'` | no trades between players; bank and harbours as always |
| absent | Standard: 3 offers a turn, exact cards, yes or no |
| `'ask'` | 3 trade actions a turn, each an exact offer or an **ask**: name only the wanted cards, each player who can give them says once what it wants back or passes, the asker takes one answer or none |
| `'open'` | the same without a limit (nothing twice in a turn) |

## What is known (measured 12-28 to 12-30; `outside-match-plan.md`, `own-net-plan.md`)
- Our net S (611,952 weights) was trained only at 4 players, 10 points, Standard. 26.1% (first 5M) and 26.25% (30M) vs 3 Good Settlers (GS), even = 25%.
  36.6% vs 3 v4.2. Six times the same kind of games added almost nothing.
- GS was never trained on anything but 4 players to 10 points either. Through the bridge to its original code, on our harbours, 1 GS vs v4.2:
  3 players **41.1%** (even 33.3); 8 points **26.3%** (24.4-28.2, so not shown better than v4.2); 13 points: 5 of 200 games hit the turn
  limit, strength never measured (35.5% and 29.0% in small samples). Without trades 35.5% on its own harbours.
- In those games its points were shown moved by 10 minus the target. Not tried before: the real points, or never more than 9.

## What changed in the net
- **Input version 2.** New fields only at the end, so old weights still fit, with zeros for the new part.
  Table: `goal` (points to win, a switch each), `need` (points still missing), `trade` (the rule), `made` (own offers this turn at an open
  table), `asking`. Seat: `need`, `back` (5). S grew from 611,952 weights (637,552 with the wild inputs below).
- **An old net at a new table:** the `seats` row for 3 and the `target` numbers other than 10 were never trained and hold leftovers of the
  random start. When the input grows they are set to what 4 players and 10 points give (`grow` in own-net.js, `adapt` in model.py).
  At the standard table every bit of the output stays the same (test). `own-raw` leaves the leftovers in = "our net unmodified".
- The limits on offers count from the target: no offers when somebody is 2 points from winning (was: at 8). Same thing at 10.
- **Room for asks, no weights trained, no outputs added:**
  (a) *making one:* the card-by-card composing is reused: "want" moves, then "open" with nothing given.
  (b) *answering:* composing reused again: the asker's cards stand as "give", the seat adds "want" cards, "open" sends it, "no" passes. `asking` = 2.
  (c) *choosing:* the "deal with seat k" output exists per seat; each seat's price goes into its `back` fields. `asking` = 3.
  Not built: the questions themselves in own-player.js (they need the new engine from `trade-versions`).
- **Can GS label asks?** It has no such move. It does score exact offers, so its yes-odds for "these cards at that price" could rank prices
  for (b) and (c). Run `terms` measures whether those odds rise with the price and tell kinds apart. (a) has no label either way: when
  to ask instead of offering must come from played games.

## Wild tables (Tim, 12-30)
"I think versitility should be extreamly versitile, using extreams that maybe no game will ever have. Things like having no ports, or all sheep
ports, or 4 rock next to each other, or 2 players or 6 players or random stuff like that that still make the game the same but changes it
enough where it's unique in some way."

`tools/own/wild.js` deals them; `node tools/own/wild.js` prints how often each thing comes. It only puts other data into a new game: engine.js
isn't touched and the site can't deal one.
- **Varied:** 2-6 players (big board and extra building step for 5-6) · harbours usual / none / all one kind / any number, spot (some inland) and
  kind · land mixed / clumped / lopsided, 0-6 deserts · numbers usual / anywhere / 6s and 8s together / drawn freely · 5-15 points · trade
  standard with 1-3 offers a turn, none, open · friendly robber · deck make-up · 11-24 cards of a kind in the bank.
- **Always:** every kind of land at least once; robber on a desert, or on the poorest tile if there is none. Never varied: costs, pieces, dice,
  titles, 7-card limit.
- **Stuck tables (measured, Hard against itself):** 4 of 300 hit the turn limit, all to 15 points with 4+ players. So 14-15 only for 2-3 players
  (then 0 of 200). A wild game that still hits the limit isn't written down.
- **Kept out of training on purpose** (`HELD`): no harbours + clumped land; one kind of harbour + reds together; under 8 points + friendly robber.

**What the net could not see before, now inputs (zero effect until trained):** friendly robber (a site rule!), extra building step (it had no
moves there at all), offers a turn, bank size, deck make-up, deck past 25 cards, knights past 14, points past 14, whose town or road for the 5th
and 6th seat (they looked like seats 1 and 2; now they start as "an opponent" and can be told apart). S has 637,552 weights now.
**Still not seen:** more than 19 cards left of a kind in the bank look like 19; under a 1-3 offer rule, that others are held to the same limit
is only implied; who starts is seen, the turn limit isn't.
**Zero inputs for later, nothing trained:** a personality code (`style0-3`, 0-16 each) and memory per opponent: robbed me, I robbed it, refused
my offers, took them, closed a deal with me. The memory is already counted in the notes, but shown as 0 unless `notes.tell` is set.

**Teacher:** GS can be shown wild tables only with 3-4 players, at most 9 harbours and the usual cards (`gs` mode). 2, 5 and 6 players and odd
decks have no GS labels: they belong to the learning-to-win stage. Whether the others do too depends on the wild arms below.
**Split to test, not assumed:** 40% standard, 40% site tables, 20% wild (`--shares 40,40,20`).

## The teacher is measured first
1 against the others, our harbours, 2,000 games an arm (2,001 with 3 players). All on GitHub.
| arm | 3 players | 8 points | 13 points | no trades | open |
|---|---|---|---|---|---|
| GS vs v4.2 | x | real, `shift` | real, `shift`, `cap` | x | 2 offers a turn; `free` = no limit |
| v4.2 vs GS | x | | | x | |
| ours unmodified (`own-raw`, s-all) vs v4.2 | x | x | x | x | x |
| ours grown vs v4.2 | x | x | x | (the same net) | (the same net) |

- v4.2 stops at 2 offers a turn at open tables too, so "open" tests only the extra offers of the other player.
- **A setup is copied from GS only if GS beats v4.2 there with a lower bound above the even share.** Otherwise GS isn't the teacher there:
  own games and results instead (below).
- Ghost seat: at 3 players our browser port of GS sees an empty fourth seat, as the bridge did. Its 41.1% there is the check (39 to 43 expected).

### The teacher table (measured 12-30, 2,000 games an arm, one against v4.2; even 25%, with 3 players 33.3%)
| table | GS, best way to show it | our net s-all, unmodified | GS as teacher |
|---|---|---|---|
| 3 players | 41.8 (39.7-44.0) | **44.3** (42.1-46.5) | yes |
| 13 points | 41.1 (38.9-43.2) shifted; capped 37.3; real points 35.3 | 39.4 (37.2-41.5) | yes, shifted; 1.8% of games hit the turn limit |
| no trades | 30.8 (28.8-32.8) | 30.5 (28.5-32.5) | yes |
| open trading | 34.1 (32.0-36.2); without its own limit 34.0 | **37.4** (35.3-39.5) | yes, but it rarely wants a third offer |
| 8 points | 25.4 (23.5-27.4) shifted; real points 21.0 | 22.7 (20.9-24.5) | **no** |
| wild, 4 players | 28.6 (26.6-30.6) | 30.6 (28.6-32.6), grown | weakly |
| wild, 3 players | 34.4 (32.3-36.5) | not run | **no** |

- Others: v4.2 against GS 23.9% with 3 players, 20.4% without trades. Our net against 2 GS with 3 players: **35.5% (33.4-37.6)**, so level or better already.
- "Grown" (new numbers read as 4 players, 10 points) isn't better than the leftovers: 42.2 against 44.3 with 3 players.
- By setting (`wild-split.js`; a few hundred games each, so rough): our net is weak at 5-9 points (24-25%) and without trades (24.7%), strong at 10-13 (34-35%). GS is weakest on lopsided land (25.7%).
- **Asks (run `terms`):** GS likes two of a kind better than one 91% of the time, separates kinds clearly (says yes to some single-card prices and not to others 63%),
  so its yes-odds can label the answer to an ask and the choice between answers. When to ask still needs played games.

## Bars for the wide net (4,000 games each; 4,002 with 3 players; our harbours; 95% interval)
| setup | ours vs v4.2 | ours vs GS | GS vs ours |
|---|---|---|---|
| 3 players (even 33.3%) | low above 36.3 | low above 30.3 | high under 36.3 |
| 8 points, 13 points, each (even 25%) | low above 25 | low above 23 | high under 27 |
| no trades (even 25%) | low above 30 | low above 23 | high under 27 |
| open trading (even 25%) | low above 30 | low above 23 | high under 27 |
| **standard, nothing lost** | low above 30 | **low above 23.5, and not worse than the start net on the same boards (paired, lower bound above -2)** | - |

"GS" = the strongest way found to show it that table. A setup that misses keeps v4.2 on the site.

## The small end-to-end run: with and without wild tables, at equal cost
Both start from s-all, learn from 3M decisions, and cost the same teacher games (1.8M choices besides the standard ones).
- **with:** 40% standard, 40% site (3 players, 13 points, no trades, open), 20% wild (4 players). **without:** 40% standard, 60% site.
- Both without the aids (own-aids-plan.md), so that only the tables differ. The new games carry the aids' numbers (`.z`) all the same, for later.
- The three kinds of files are spread evenly over the training (`mixed` in train.py). Without that, 3M decisions would have had 20% wild only on average (measured: sd 7 points).
- Exams: (a) standard, against GS's scores on held-out games and 2,000 games against 3 GS; (b) tables neither met: 3 players without trades, and the wild
  mixes kept out. The start net plays the same boards. 2,000 games tell apart about 4 points between two arms: a check of the pipeline and a hint, no verdict.

### Result (12-30; `wide-start` 52759638704, `wide-with` 52769049099, `wide-without` 52769084223)
| exam, 2,000 games each | start (s-all) | with wild | without wild | with - without, same boards | with - start | without - start |
|---|---|---|---|---|---|---|
| standard vs 3 GS (even 25) | 24.95 | 24.45 | 22.4 | +2.1 (-0.2 to 4.3) | -0.5 (-2.7 to 1.7) | **-2.6 (-4.7 to -0.4)** |
| wild tables kept out, vs v4.2 (even 25) | 31.35 | 32.4 | 32.45 | -0.1 (-2.4 to 2.3) | +1.1 (-1.4 to 3.5) | +1.1 (-1.1 to 3.3) |
| 3 players without trades, never seen, vs v4.2 (even 33.3) | 38.2 | 38.3 | 37.4 | +0.9 (-1.4 to 3.1) | +0.1 (-2.3 to 2.4) | -0.8 (-3.3 to 1.7) |

- Same choice as GS on held-out games, with / without wild: wild never seen **83.2 / 81.0%** (150,833 choices), 3 players without trades 83.6 / 83.7%, standard 86.1 / 85.8%.
- **Read:** 3M more decisions copied from GS gave no measurable gain at the unseen tables over the start net, and the side without wild tables may have lost a little at the standard one.
  Wild tables make the net copy GS better on wild boards but not win more. If this kind of training comes back, put wild tables in: nothing lost by it. No verdict: one training a side,
  and nine comparisons. It supports the hold on the big run.

## v5.0 AS IT IS on more tables (gate, ordered 12-30; no training)
v5.0 (run 52555582770) already holds up at tables it never learned. So it is measured there through the site's own worker; a table that passes can go
live without a new net. Code: branch `v5-tables` (af592c3, from main 5951369), not for main before the verdict. 4 players only.
- **Tables:** 13 points with Standard trading; Open table; No trades. Not in it: 8 points (22.7%, stays v4.2), "Ask or offer", mixes such as 13 + Open.
- **Bars, fixed before the first game** (4,000 games each, 95% interval; vs Hard 2,000 each):
  1. one v5.0 vs 3 v4.2: lower end above 25%. 2. one v4.2 vs 3 v5.0: upper end below 25%.
  3. one v5.0 vs 3 Hard: not more than 3 points below one v4.2 vs 3 Hard on the same boards (point estimate; interval reported).
  4. no fallbacks and no refused moves (`tests/site-expert.js` stops the run at the first). 5. At 13 points: at most 2% of games to the turn limit, in every
  arm with v5.0; move time p95 at most 1.5 s on WebKit at 393 px.
  **A table that misses one keeps v4.2.** The 2,000-game results above are the hint, not part of the gate.
- **Hard = `js/ai.js:hard`**, the site's own, for all three: the frozen `tests/hard-2026-12.js` doesn't know the trade rules.
- **Seeds** (arena's own, never used before):

| table | v5.0 vs 3 v4.2 | v4.2 vs 3 v5.0 | v5.0 vs 3 Hard | v4.2 vs 3 Hard |
|---|---|---|---|---|
| 13 points | 3101 | 3102 | 3103 | 3103 |
| Open table | 3111 | 3112 | 3113 | 3113 |
| No trades | 3121 | 3122 | 3123 | 3123 |

- **Cost: about 17 job-hours** (13 points 8, Open 6.5, No trades 2.5-3), so all three tables stay in (limit 45). From the laptop's time a game per arm, scaled with
  v5.0's own gates at the standard table (4,000 games = 1.6 and 1.7 job-hours). Runs `arena-run/w13-*`, `wopen-*`, `wnone-*`, each at most 3 jobs, by the keep-busy queue.
- **What the site's worker does with asks at an Open table** (v5.0 never learned them). Bare v5.0 would say yes or no to an ask; the engine refuses "yes" ("Pick
  what you want for it"), so v4.2 would play that move. So v5.0 now sits behind the same trading layer every computer has (`js/ai.js` `trading`, v4.2 too): it is never shown an ask. It
  is asked "would you take exactly this offer?", one card for one first, then two for one; **the first yes is its price, no yes = a pass**. When it asked itself, it
  takes the cheapest answer it would say yes to. The layer also makes the asks for it: a second offer, or the end of a turn, can become an ask.
  *Measured* (8 games, 2 v5.0 and 2 v4.2, laptop): it answers 65% of asks with a price (131 of 141 of them one card for each card asked for or two for one), v4.2 46%; 0.7 asks a turn of its own;
  of its answered asks it takes 14%, v4.2 19%. All legal, 0 fallbacks. So it can answer sensibly; the Open table stays in the gate.
- **Rule fixes for these tables:** "no offers when somebody is two points from winning" and "don't trade with someone at three" counted from 10; now from the target.
  Without trades it is told it has no offers. *Measured:* at the standard table 683 moves in 3 games are identical to main's code, notes too.
- **Move times on the page** (WebKit 393 px, a whole game vs 3 v5.0 each, laptop busy): 13 points p95 69 ms, Open 63 ms, No trades 73 ms; every move v5.0's, no errors.

### Results so far (12-30)
| table, one vs 3 Hard, same 2,000 boards | v5.0 | v4.2 | v5.0 - v4.2 | turn limit | bar 3 |
|---|---|---|---|---|---|
| 13 points (52790396184, 52798062741) | 56.65% (54.5-58.8) | 63.4% (61.3-65.5) | **-6.75 (-9.6 to -3.9)** | 7 and 11 games | **missed** |
| Open table (52799875520, 52800112793) | 67.35% (65.3-69.4) | 66.7% (64.6-68.7) | +0.65 (-2.1 to 3.4) | 0 | met |
| No trades (52804618004, 52805737579) | 55.7% (53.5-57.9) | 59.6% (57.4-61.7) | **-3.9 (-6.7 to -1.1)** | 0 | **missed** |

**THE OPEN TABLE PASSES ITS GATE: all five bars, each run read once, complete.**

| bar at the Open table | result | |
|---|---|---|
| 1. one v5.0 vs 3 v4.2, 4,000 games, lower end above 25% (52832040004, seed 3111) | **38.02% (36.53-39.54)** | met |
| 2. one v4.2 vs 3 v5.0, 4,000 games, upper end below 25% (52832728828, seed 3112) | **13.40% (12.38-14.49)** | met |
| 3. vs 3 Hard, at most 3 points below v4.2, same boards | +0.65 (-2.1 to 3.4) | met |
| 4. no fallbacks, no refused moves | 0 (the runs stop at the first) | met |
| 5. move time p95 at most 1.5 s, WebKit 393 px | 63 ms, one game | met |

Bar 3 was judged on the middle value; its interval reaches down to -2.1, still inside the 3 points. Tested with [2, 8]. **Not shipped:** waits for v5.1 on main and for `wopen-late`, which
decides between the names v5.1 and v5.0.

- **13 points and No trades keep v4.2.** Their head-to-heads were dropped (`wnone-v5-v42` 52815743739 cancelled just after it started): they can't change that. On `v5-tables` only the
  Open table is left for v5.0 (list `MORE` in `js/own/own-expert.js`). No bar moved, no re-run.
- **Pattern, measured:** against three Hards v5.0 isn't better than v4.2 at any table, though it beats v4.2 itself. Without trades it's still 3.9 behind with no offers on either side,
  so fewer offers can't be the general reason.
- **Why worse than v4.2 against Hard at 13, though it beats v4.2 head to head?** From the finished reports only:
  - *Measured:* v5.0 ends with **more** points on average than v4.2 (11.86 to 11.52) and still wins less. So its lost games end higher: about 10.2 points against 8.8 (worked out,
    a win counted as 13.1). At the Open table both end their lost games at about 7. It trades less at 13: 8.2 deals a game against 10.4, 6.5 offers against 44.4.
  - **Guess 1, the likelier: it doesn't finish.** It learned games to 10 only, so 10 to 13 is new to it, and it stops short there. Fits the points; not proven.
  - **Guess 2: too few offers.** Hard takes many small trades and v5.0 stops at two offers a turn. But at the Open table it also offers half as often (15.6 to 30.0) and is level, so this alone doesn't explain it.
  - Not explained: why it doesn't cost it against v4.2 (39.4% in the lab). Nothing in the reports tells. A replay of lost games from 10 points on would.

### If the Open table passes: how it ships (only after v5.1 is on main, and the lead has seen the report)
- v5.1 (branch `late-offers`, 036d516) = the same net, but it also offers when somebody else has 8 points (`LIMITS` in `js/own/own-expert.js`: v5.0 [2, 8], v5.1 [2, 99]).
  **The Open gate tests [2, 8]**, so the Open table ships with [2, 8], whatever the other tables use, and the page shows there which version really plays.
- **Leave `v5-tables` as it is until both Open runs have started:** the queue starts them from that branch. The ship goes on a new branch `open-ship` from the new main. A trial merge has
  small conflicts in `own-encode.js`, `own-expert.js` and `own-expert.test.js`. "Two points from winning" (`goalOf`) isn't needed with only 10-point tables: leave it out.
- **File versions (lead, 12-30):** main b563c7c has `app.js?v=85` and `net.js?v=7`; v5.1 takes 86 or higher, so `open-ship` and `look-live` go above whatever v5.1 lands on.
- Then: file versions up, `node --test` on the own, trade and version tests, moves at the Open table identical to 2b8d07e's, page checks at 393 px and laptop width.
- **Late offers at the Open table** (ordered by the lead, rule fixed before the first game): `arena-run/wopen-late`, one v5.1 [2, 99] vs 3 v5.0 [2, 8], 16,000 games, seed **3131**,
  about 7 job-hours, from branch `open-ship`. **If the Open gates pass AND its lower end is above 25%, Open ships as v5.1, one name on every v5 table. Otherwise it ships with [2, 8] and the label v5.0.**
- `open-ship` (from `late-offers` 036d516) is ready for both. *Measured:* its v5.0 plays the same 2,303 moves in 5 Open games as the gated code (2b8d07e), notes too; v5.1 differs there in
  7 of those moves, all while somebody else had 8 points or more. So expect a small difference.

## PROPOSED BIG RUN: ON HOLD (12-30)
The auditor calls it the weakest use of the computers, since the untrained net already holds up at these tables. Don't start it without the lead's word.
Correction: with the aids' numbers the teacher makes 0.30-0.35M choices a job-hour, not 0.49M, so the games cost about 36 job-hours and **all of it 81 (one side) to 90 (both)**.

Why small: six times more standard games moved the net from 26.1 to 26.25% (30M against 5M). So the new games go to new tables, not to more of the same.

1. **Teacher games, 12M choices:** `3-10-standard*4,4-13-standard-shift*3,4-10-none*3,4-10-open*2` (10M) and `4-wild-shift` (2M; only if the small run's `with` side is
   not worse). Boards from 10,000,000. 0.49M choices a job-hour = **25 job-hours**, 10 jobs of 2.5 h.
2. **Standard games, nothing new:** 23.7M choices with the aids' numbers in run 52737625148 (`data-replay-0..3`), **which GitHub deletes on 2027-01-13**.
3. **Training from s-all**, size S, 30M decisions, `--lr 0.0005`, shares 40/40/20 (or 40/60/0), about 7 hours a side at ~1,200 decisions a second, 2 jobs in a row:
   - **A, without aids:** `--aids none`. **B, with aids:** `--aids next,win,dev`. Same games, same order, same start, so B - A is the aids alone.
   - `aids-twins` decides: clearly worse with them = only A; clearly better = only B; unclear = both. **7 job-hours for one, 14 for both.**
4. **First look, 2,000 games each:** standard vs 3 GS and 3 players vs v4.2, each side: 2 job-hours a side. The better side goes on, A when they're level.
5. **The bars above, for one net only:** 3 players 5, 13 points 11.5, no trades 5, open 8, standard 6 = **36 job-hours** (from the measured times of the arms above).

**Cost: about 70 job-hours with one side, 79 with both; $0.** With 10 computers about 14 hours from start to finish.

**Not in it, since GS isn't a teacher there or can't sit there:** 8 points, 3-player wild tables, 2/5/6 players, odd card decks. They belong to the learning-to-win stage
(own games and results, not copying), which needs its own plan. 9, 11 and 12 points were never measured; the net gets them only by leaning on 10 and 13.
Asks: answering and choosing can be labelled by GS (`terms`), but only after the engine of `trade-versions` is in; when to ask needs played games.

## Seeds (none overlap those of own-net-plan.md: 2000-2199, boards 4.9M to 8.2M)
Practice 3000-3099 · bars 3100-3199 · teacher boards from 10,000,000 (engine seed 3,000,000,000 + board) · small test boards 9,900,000-9,999,999.

## Running it
As in own-net-plan.md: push `own-wide` with `.github/own-run.json` to `own-run/<name>`. New in a part: `"n": 3`, `"vp": 8`, `"trade": "none"` (games),
`"tables": "3-10-standard*3,4-8-standard-shift"` (data; players-points-trade-how GS is shown it * how often), kind `keep` (teacher games of
older runs kept longer), kind `terms`. Training: `--init` takes old weights, `--shares 40,40,20` = standard, other site tables, wild. Wild: `"wild": "gs"|"held"|"any"` in a games
part, `4-wild`, `3-wild-held` in `tables`; `"exam": 1` in a data part = games only to test on.
Tests: `node --test tests/own.test.js tests/own-wide.test.js tests/own-aids.test.js` and `python tests/own_train_test.py` (reading files with different aids, shares).

## PROGRESS
- 12-30: input, player, teacher, data, training and games extended. Laptop, measured: old net bit-identical at the standard table, both
  kernels; PyTorch = JS within 0.0000008 on 1,500 positions each for 4 players (a quarter at other rules) and 3 players, old weights grown and new.
  On the old code 5 of the 6 new tests fail; the bit-identity one passes there by design (its answers were recorded there) and fails when
  the new fields are given 0.0001 instead of 0.
- Runs: `wide-teacher1` **52716285262** (3 players, 8 and 13 points; seeds 3001-3003). Its artifact `data-keep-standard` = all 30M standard teacher
  choices, kept until 2027-01-29 (the originals, 52465675176 and 52478940671, go on 2027-01-01). `wide-teacher2` **52718472510** (no trades, open; seeds 3004, 3005).
  `wide-teacher3`: our net at 8 and 13 points (seeds 3002, 3003), our net against GS with 3 players, wild tables (seed 3006), and `terms` (seed 3015).
  `wide-teacher3` **52728409960** is the first half of that; the rest (p3-raw-gs, to13-own-v42, wild3-gs-v42, terms) goes into `wide-teacher4`.
- 12-30: `own-aids` (51837a8) merged as 9141173 before any new games were made; 31 of 31 own tests pass. Fake training with old standard files (no `.z`) and new
  ones together works. The small run is in the keep-busy queue (`keep-busy/queue.json` of the Board and Card Games folder, at most 18 jobs over all runs):
  `wide-data` (games of the site and wild), `wide-exam` (tables only to test on), `wide-start` (the start net on the exam boards), then `wide-with` and
  `wide-without` with `dataFrom` = 52465675176, wide-data, wide-exam. They start when the data is there; add them with the run ids if they aren't in the queue.
- 12-30: found while planning the big run: files replayed with all aids and new files with three couldn't be learned from together (train.py read all with the
  first file's layout and crashed). Each file's own header counts now; the new test fails on the old code.
- All teacher arms are done. 13 points, our net grown 39.35% (37.2-41.5), the same as unmodified. `wide-exam` **52750093298** done, `wide-data` **52755523321** started
  13:02 UTC; `wide-start`, `wide-with`, `wide-without` wait in the queue.
- First results (2,000 games each, 1 against v4.2 unless said): 3 players GS 41.8%, our net unmodified **44.3%** (42.1-46.5), grown 42.2% (even
  33.3). No trades GS 30.8%, ours **30.5%** (28.5-32.5), v4.2 vs 3 GS 20.4%. Open, GS without a limit 34.0%. **8 points: GS 21.0% shown the real
  points, 25.4% (23.5-27.4) shifted: not a teacher there.**
