# Traders & Barbarians: Hard with Master's look-ahead on top (a TEST, branch `tb-look`)

## WHERE THIS STANDS (2027-01-02): step 9, the strength run of the clocked form, PASSED all four bars: 33.9% (30.9-36.9), 325 of 960
- **Read once, run 53275036001, 2.4 job-hours.** Details under "STEP 9, result". Nothing is running.
- **Next: step 10, the timing in a headless browser, is PREPARED, not played.** Bars and command under "STEP 10". It needs a quiet laptop on mains: the lead sets `quiet.lock` and says go. After it an auditor; no page work before that.
- Whether this form goes on the site is not decided here.
- Step 8 (the page's clock) passed its timing on all six boards.
- **Step 7: the bar is MISSED on both boards.** Longest wait with 6 workers 52.2 s on traders and 23.6 s on attack (limit 15). Numbers and doubts under "STEP 7, result".
- **Result: the look-ahead (form B) passed.** 33.4% (30.5-36.5) = 321 of 960 against three g1c, even share 25%, no board proven under 25%, 0 refused moves. By the bars: "worth going on". See Results.
- **Speed is the open problem** (Results): on one core of the laptop three such computers need about 14 s plus 4 to 6 s of pauses, a bit over the 15 s. Nothing was built for that here; the next step is the lead's to decide.
- Steps 1 and 2 of "Next steps" below: All 4 tests pass (*measured*, 194 s together: 10, 70, 100, 13 s; the planted peek caught); the first test was only slow before because Hard with its net led the walks. 24 games without `--look`, seed 913, are the same here and at main 8dcbefe: wins, turns, and every count of `--stats` equal (*measured*).
- Steps 3 and 4 done (forms and cost below).
- Step 5 done: A 27.2%, B 32.5%, C 32.2% (Results).
- Full unit suite: 678 of 679 passed; the one miss was the speed limit in `x-tb-ai.test.js` (plain Hard, a file this test doesn't touch) with other suites running; that file alone passes, 2 of 2 (*measured*).
- Step 6 done: `ck-run/tb-look-confirm`, read once.
- Job-hours used: 7.8 of 40 (3.33 before the confirming run, 4.44 for it).
- **Nothing here goes on the site.** No change to `index.html`, `list.js`, `tb-ai.js` or any page.
- Worktree `C:/Users/timha/AppData/Local/Temp/claude/wt/catan-tb-look`, branch `tb-look`, from main 8dcbefe (g1c inside).

## STEP 10 (ordered by the lead, 2027-01-02): the clocked form timed in a headless browser. Prepared; NOT played. 0 job-hours
**Written and pushed before the first counted game.** The question step 8 left open: it was timed in Node. Does the same form keep Tim's 15 s in a real browser?

**What is played.** Headless Chromium, an empty page of its own (no page of the site is loaded or changed), the same files as in Node (`tb-look.cjs`, `look-tables.cjs`, g1c), 6 Web Workers, form and clock as in step 8. The pauses are really waited for, and the first computer of a batch thinks during them, as the page's Master does. A wait is the browser's own clock from the end of the person's turn to the start of his next: pauses, thinking, timers, all of it. The person's seat is plain Hard; its thinking isn't counted.

**Games, 12, the boards as in step 8, new seeds** (920 to 926 are not used as seeds on any branch, searched 2027-01-02):
| Board | Seeds (the person's seat) |
|---|---|
| traders / fish | 920 (0), 921 (1), 922 (2) |
| attack | 923 (0), 924 (1), 925 (2) |
| none / rivers / caravans | 923 (0) / 924 (1) / 925 (2) |

**Bars, all four, step 8's and one more:**
1. The longest wait is under 15 s in every game.
2. The middle look has 8 tables on every board.
3. At most 25% of the looks have no tables, on any board.
4. No refused move and no page error.

**Repeat rule:** step 8's, word for word, decided by the same script (load of others over 30%, mains off: thrown out; a miss under 80% processor speed: replayed once, the second stands). A miss = the line stops; no tuning.

**What decides beyond the bars:** nothing. Also written down: how long the page ever stood still (on the site the leader would sit in a worker, here it thinks on the page), and the shares of 8 / 4 / 0 tables. If on any board the share of looks without tables is more than 5 points above the share step 9 played with (traders 21.6%, attack 4.7%, the others 0 to 0.8%), step 9's strength stands for a kinder form than the browser gives: then the auditor is told so first.

**To play it** (quiet laptop, mains, about 20 to 35 minutes, *reasoned* from step 8):
`node tools/x/tb-look-clock-run.cjs --page --out C:/Users/timha/AppData/Local/Temp/claude/wt/a6-res/tb-page --until HH:MM`
It can be stopped and started again with the same folder; `--page --judge` only reads.

**Checks (*measured* 2027-01-02, laptop at 100% load):**
- `tests/x-tb-look-page.test.mjs`: browser against Node, 8 tables and no clock, 24 decisions on all six boards, 22 with a look: same moves, same answers compared, numbers equal to a billionth (the last digit differs, the browser rounds `exp` otherwise). Two answers swapped on purpose: 20 of 24 differ, fails.
- Rehearsal, **uncounted**, seed 926, caravans, others' load 84%: longest wait 12.7 s, looks 52 / 31 / 16% with 8 / 4 / 0 tables, 0 refused, 0 page errors, the page stood still 0.75 s at most.
- `--judge` notices a planted page error.

**What it can't show:** the site's own drawing and sounds beside it, Tim's Chrome with his tabs, Safari, a phone, a slower laptop.

## STEP 9 (ordered by the lead, 2027-01-02): the strength run of the clocked form. PLAYED and PASSED (result below)
**Written and pushed before anything counted. Read once, when complete. No second form, whatever it says.**

**The seat.** `mover=light,worlds=8,top=4,rounds=1`, one of it against three g1c (`js/x/tb-ai.js`). No clock runs: each of its looks draws 8, 4 or 0 tables from its board's shares in step 8, by a generator of its own, seeded from the run's seed and the game's number. 0 = Hard's own move. Counts of looks with 8/4/0 tables, as timed:
`traders:221/62/78, attack:385/38/21, fish:497/24/0, none:144/2/0, rivers:234/3/2, caravans:196/9/1`

**The run.** Seed 902 (unused: docs, tools and tests of main, tb-look, ep-look, ep-ai, ep-fit searched 2027-01-02). 960 games, 160 a board, 4 players, every seat equally often on every dealt board (240 deals x 4 seats). 4 jobs, each cut after 74 minutes, so at most 4.9 job-hours (cap 5). Results `part-*`, saved game by game. Settings: `tools/x/tb-look-strength.json`.

Start: `node tools/x/ck-run.cjs push tb-look-strength tools/x/tb-look-strength.json`
Read: `node tools/x/ck-run.cjs wait tb-look-strength`

**Pass, all of:**
1. At least 267 wins of 960 (lower bound of the 95% interval above 25%).
2. Share at least 30%, that is at least **288** wins. So this one decides; bar 1 is inside it.
3. No board proven under 25%: every board's upper bound at or above 25%, that is at least 30 wins of its 160.
4. 0 refused moves in the real games.

Counted only with all 960 games in and none broken. A job that is cut or fails: the numbers are not read, the lead decides.

**Auditor (2027-01-02): GO. Added on its word before the start:** 288 to 303 wins = pass, but within the doubt about the skips. 267 to 287 = stronger than Hard, bar missed, stop. A cut job's missing games are played once more, same commit and seed, before anything is read. Rehearsal on GitHub clean: 64 games, 0 refused, 0 broken, 24 of 24 checksums equal (auditor's reading).

**What this run can't show.**
- **The random skips are kinder than the real ones.** On the real clock a skip comes when the time of a wait runs out, so skips bunch late in long waits (*reasoned*) and come in rows: on traders a look after a skipped one was skipped too in 57 of 77 cases, on attack in 14 of 21, against 21.6% and 4.7% of all looks (*measured*, step 8's games). Here every look draws for itself. So a whole late turn without any look, usual on the clock, is rare here, and the real form may be weaker than this run says, mostly on traders.
- The shares are from a quiet laptop with 6 workers, 1 to 3 games a board. A slower or busy computer gets fewer tables. Traders' three games had 40, 7 and 21% of looks without tables.
- In the timed games three seats of the form sat at the table, here one.

### STEP 9, result: PASSED (*measured*, run 53275036001, seed 902, read once 2027-01-02, all 960 games in)
| Bar | Needed | Got |
|---|---|---|
| 1. Wins | 267 | **325** |
| 2. Share | 288 wins (30%) | **33.9% (30.9-36.9)**; above 303, so outside the auditor's zone of doubt about the skips |
| 3. No board proven under 25% | 30 wins of 160 on each | lowest 47 (the plain board) |
| 4. Refused moves | 0 | 0, and 0 timeouts |

| Board | Share | Wins of 160 | Looks with 8 / 4 / 0 tables as drawn, % |
|---|---|---|---|
| none | 29.4% (22.9-36.8) | 47 | 98.8 / 1.2 / 0 |
| fish | 30.0% (23.4-37.5) | 48 | 95.8 / 4.2 / 0 |
| rivers | 38.1% (31.0-45.8) | 61 | 97.9 / 1.4 / 0.7 |
| caravans | 41.3% (33.9-49.0) | 66 | 95.0 / 4.5 / 0.5 |
| attack | 31.3% (24.6-38.8) | 50 | 86.2 / 9.1 / 4.7 |
| traders | 33.1% (26.3-40.7) | 53 | 60.8 / 17.5 / 21.7 |

- By themselves only rivers, caravans and traders are proven above 25%; a board was only asked not to be proven under it.
- One broken move in 924,750 made-up rounds, none in a real game. 52 looks a game. 2.4 job-hours.
- The limits written before the run still hold: skips were drawn one by one, on the real clock they come in rows, so traders may be weaker than shown.

### Checks (*measured* 2027-01-02, laptop busy)
- `tests/x-look-shares.test.js`, 3 of 3, each seen to fail (`FAULT=share`, `seed`, `hard`): the drawn shares match the setting on every board (80,000 draws a board); the same seed gives the same games move by move; shares 0/0/1 play 24 games on all six boards move by move like plain Hard. The first plant for the last one (a skipped look takes a number from the generator all seats share) was not noticed, because Hard never uses that generator, only Easy and Medium do: harmless, replaced.
- `tests/x-tb-look-leak.test.js` now also runs with 8, 4 or 0 tables: nothing hidden is used, both planted peeks caught on every board. It failed before the fix: the clocked way ignored the planted peeks, so nothing would have been noticed there. `FAULT=peek` fails too.
- The older tests pass: `x-tb-look` 4 of 4, `x-look-tables` 5 of 5, the leak test of form B.
- Rehearsal on the laptop, seed 909 (unused before), **uncounted**: 24 games in two slices, added up with `--merge`: 0 refused, 0 broken, the drawn shares near the setting, 905 made-up rounds a game.
- **Cost, *reasoned*:** form B made 2,043 rounds a game and took 4.44 job-hours for 960 games, so this takes about 2 job-hours, 30 minutes a job.
- **Open: the rehearsal on GitHub** (seed 909, 64 games, 4 jobs of a few minutes). Not pushed, GitHub's places were full. `node tools/x/ck-run.cjs push tb-look-strength-try tools/x/tb-look-strength-try.json`. Expect four artifacts `part-0-0` to `part-0-3`, 64 games, 0 refused; its first 24 games must have the laptop's checksums: (the artifact `report`, files `try~0.json` to `try~5.json`, `trail`) g0 to g23 = 1269190960, 1004916949, 780044624, 2894810063, 2532210489, 3803740838, 1107240008, 4172884261, 2462967741, 1201875091, 1889999804, 1620906213, 4044742459, 4111718618, 1535351523, 550926368, 1015170955, 4233471434, 2405133259, 647823515, 2713412808, 2975340949, 3824653816, 2362090272.

### Shares as a setting (Explorers can use it as it is)
`ck-arena.cjs --look ... --shares <board>:<8>/<4>/<0>,...`, or `--shares 8/1/1` for every board; a board without shares stops the run. In `look-tables.cjs`: `sharesOf(text)`, `drawn(shares, seed)` = the `ctx` of one game. The look-ahead only has to take `ctx` (step 8, how to use). The report prints what was drawn by board. `--trail` keeps a checksum of every game's moves, to compare two runs. `ck-run.cjs` settings: `as` = name of the artifacts, `minutes` = when an arena job is cut; without them as before.

## STEP 8 (ordered by the lead, 2027-01-02, after the auditor): the one last form, B's mover with the page's own clock. 0 job-hours
**Form (final):** `mover=light,worlds=8,top=4,rounds=1`. A look gets 8 made-up tables, else 4, else none = Hard's own move. Every look has a hard deadline and decides only from 8 or 4 whole tables.

**Counted games, written and pushed before the first one.** 4 players, one seat = the person (plain g1c), three of the form, 6 workers. Seeds 903 to 908 (no other use found in docs, tools and tests of main, tb-look, ep-look, ep-ai, ep-fit):
| Board | Seeds (the person's seat) |
|---|---|
| traders | 903 (0), 904 (1), 905 (2) |
| attack | 906 (0), 907 (1), 908 (2) |
| fish | 903 (0), 904 (1), 905 (2) |
| none / rivers / caravans | 906 (0) / 907 (1) / 908 (2) |

**Bars, all three needed:**
1. The longest wait is under 15 s in every game. Counted as in step 7 (the first computer of a batch thinks during the pause, the others after it), now with the pauses the page's clock really gives. The plain sum is reported too.
2. The middle look has 8 tables on every board (all looks of the board's games in a row by tables, the lower one of two middle ones).
3. At most 25% of the looks have no tables, on any board.

A look = a question with at least two answers worth comparing (town, robber, turn), also those the clock refuses. A miss = T&B stops (the lead's rule).

**Repeat rule.** Decided by the script, never by a person:
- Thrown out and played again, as often as needed: CPU load over 30% in the 4 s before, others' load over 30% over the game, mains off before or after it. Each is kept and listed.
- The processor's speed is logged every 5 s through every game (share of the base clock). A pass counts at any speed.
- A miss at an average speed under 80% is replayed once, and the second result stands. Which games that means: for bar 1 the game that missed; for bars 2 and 3, which belong to a board, all of that board's games that ran under 80%. No game is replayed twice.

**To play them** (only on a quiet laptop, on mains; about 20 to 30 minutes, *reasoned*): `node tools/x/tb-look-clock-run.cjs --out <folder> --until HH:MM`. It can be stopped and started again with the same folder; `--judge` only reads the results.

### STEP 8, RESULT: PASSED (*measured* 2027-01-02, 00:46 to 00:59, code 85aee3b, mains on, `quiet.lock` set)
12 games, each played once: none thrown out, none replayed, 0 refused moves. Others' load 4 to 17% over each game.

| Board | Longest wait, s (bar: under 15) | Mean / 95%, s | Middle look (bar: 8) | Looks | 8 tables | 4 | 0 (bar: at most 25%) |
|---|---|---|---|---|---|---|---|
| traders | 13.3 | 9.6 / 13.0 | 8 | 361 | 221 (61.2%) | 62 (17.2%) | 78 (**21.6%**) |
| attack | 12.8 | 8.1 / 12.2 | 8 | 444 | 385 (86.7%) | 38 (8.6%) | 21 (4.7%) |
| fish | 9.9 | 6.0 / 8.8 | 8 | 521 | 497 (95.4%) | 24 (4.6%) | 0 |
| none | 7.3 | 5.0 / 7.3 | 8 | 146 | 144 (98.6%) | 2 (1.4%) | 0 |
| rivers | 8.5 | 6.4 / 8.5 | 8 | 239 | 234 (97.9%) | 3 (1.3%) | 2 (0.8%) |
| caravans | 9.4 | 6.5 / 8.8 | 8 | 206 | 196 (95.1%) | 9 (4.4%) | 1 (0.5%) |

Longest wait and average processor speed (share of base) per game: traders 903 13.0 at 88%, 904 13.3 at 93%, 905 12.6 at 87%; attack 906 12.2 at 88%, 907 12.8 at 75%, 908 12.0 at 81%; fish 903 9.3 at 85%, 904 8.5 at 94%, 905 9.9 at 90%; none 906 7.3 at 83%; rivers 907 8.5 at 96%; caravans 908 9.4 at 84%.

What to know about it:
- **Traders is close to the third bar, and its games differ:** looks without tables 40% in 903, 7% in 904, 21% in 905. On a busy laptop it was 92% (rehearsal). So on a slower or busier computer the traders player is mostly plain Hard; the clock keeps the wait short, not the strength.
- The plain sum (no thinking during the pause) was up to 17.8 s (attack), 17.0 (traders). The pass counts the first computer's thinking inside the pause, as the page's Master does; expansion computers on the page don't do that today, so it would have to be built.
- Timed in Node with 6 workers on this laptop. Not measured: a browser, a phone.

### How to use the clock with another expansion (`tools/x/look-tables.cjs`, knows no board)
1. In the look-ahead's `think`: take `ctx` as a last argument; once the answers C are there, `const y = ctx && ctx.plan(kind, C.length)`; no y = return Hard's own move. Then `const r = yield* rank(C.length, y, deal, game, mean); ctx.done(kind, C.length, r);` and answer `r.best` is the choice (0 = Hard's own, which must be first in C). `chooseWith` hands `s.value.until` to `crew.run` as third argument. See `tb-look.cjs`, 6 changed lines, and `tb-look-crew.cjs`, 2.
2. In the timing tool: `const T = timer(COST)`. Before each batch of computer moves `T.go(st, now); d = T.pause(usual, now)`; each move gets `ctx = T.look(st, seat, d or 0, now)`; when only the person can move, `T.stop(st, now)`. `st.players[i].kind` must be `human` for the person. See `tb-look-wait.cjs --clock`.
3. COST: `round` = ms the whole crew needs for one made-up game, `looks` and `pause` = looks and ms of usual pauses in one computer's turn, `weight` and `times` = by kind of question, its share of the time and how much longer its games are. Only a start: the clock follows what it sees.
4. `T.seen` = `[kind, answers, tables, ms, cut short]` of every look: the shares of 8, 4 and 0.
5. For an arena: a `ctx` whose `plan` draws 8, 4 or 0 from the shares (`{ worlds, until: undefined }` or null) and an empty `done`. Works with the one-core `choose` too.

What is used from the page's clock: `go`, `stop`, `pause`, `spent`, its 12.8 s, and `budget` while the person is on turn. What is still to come (`ahead`) is the same count with this game's looks and pauses in place of the base game's fixed 2.5 looks and 1,350 ms a turn; a test shows it gives exactly `look-clock.js`'s numbers when fed those.

### Checks (*measured* 2027-01-02, laptop busy)
- `tests/x-look-tables.test.js`, 5 of 5, and the plants seen to fail (`FAULT=late`, `half`, `hard`, `limit`): the deadline holds with a game of 1.5 s in the way; a look cut short gives 4 whole tables or none; no look = plain Hard's own move, and 8 tables on the clock = the form with 8 tables; rounds on a clock of numbers stay under 15 s, also at a sixth of the speed it believes in.
- The older tests pass on the changed code: `x-tb-look` 4 of 4 (among them "changes nothing in plain Hard"), 4 workers = one core, the leak test of form B, and the page's own `look-clock` tests. The leak test runs without the clock; the clock uses the same made-up tables, so nothing new can leak (*reasoned*).
- The script for the counted games was rehearsed on seed 916 with rules that force a miss: speed logged, replayed once, second result kept, stopped.
- Rehearsals, **uncounted**, others' load 28 to 60%, seeds 910 to 916, one game a board (caravans also on 916):

| | none | fish | rivers | caravans | attack | traders |
|---|---|---|---|---|---|---|
| Longest wait, s | 9.2 | 11.0 | 12.1 | 9.7 | 12.3 | 13.9 |
| Looks with 8 / 4 / 0 tables, % | 95 / 5 / 0 | 87 / 13 / 1 | 94 / 5 / 2 | 95 / 5 / 0 | 65 / 24 / 11 | **3 / 5 / 92** |

- **Traders is the one in danger.** Its whole pauses alone were 7.6 to 12.7 s in the waits between turns (26 to 50 moves), out of the 12.8 s, and with this load a made-up game took 30 ms and more. Step 7 measured 19 to 32 ms with 6 workers. Whether a quiet laptop is enough is what the counted games say; nothing was tuned for it.
- COST after that: from these rehearsals (looks, pauses) and step 7 (attack, traders). Final.

## STEP 7 (ordered by the lead, 2027-01-01 19:20; 0 job-hours, laptop only, done by 00:30): does form B fit Tim's limit with workers?
Tim's limit: at most 15 s between his own turns in fast play. Written and pushed before any timing.

**Bar.** Whole games, 4 players, one seat standing for the person (plain g1c, its own thinking not counted), three form B seats. The LONGEST wait between two of that seat's turns, the page's pauses included, is under 15 s. Three games each on traders and attack, seeds 917, 918, 919 (the person in seat 0, 1, 2). Mean and 95% point per board are given too.

How a wait is counted, fixed now:
- From the move that ends the person's turn until he is to roll again. The waits before each of his starting towns count too. If a game ends while he waits, that piece counts for the longest, not for mean and 95%.
- Pauses as in `js/app.js` `scheduleBots` at Fast (line 1048): 260 ms before every computer move, 350 ms more when the last thing in the log is a roll. Computers who move at the same moment (discards) share one pause.
- **The bar's number (settled by the lead 2027-01-01 about 19:45, AFTER the rehearsal on seed 916, 16.3 s as a plain sum, which doesn't count, and BEFORE the first counted game): the wait a person would have with the page's Master way of thinking during the pause.** First written here as the plain sum of pause + thinking; that sum is still reported, to compare. What `js/app.js` does:
  - line 1056 asks for the first computer's move (`bots[0]`) at once, and line 1058 starts the pause's timer right after; line 1066 then only waits for what is missing (`await job.p`). So for the first computer of a batch: the longer of pause and thinking.
  - any other computer of the same batch (discards) is asked inside the timer (line 1066, second half), after the first: its thinking is added in full.
  - So a batch = max(pause, first one's thinking) + the others' thinking.
  - This is the base game's Master. The expansions' computers today think inside the timer (line 1064), so form B would have to be put on the page Master's way for this number to be true.
  - NOT credited: the page also shortens Master's pauses once a round is long (line 1055, `look-clock.js` `pause`) and gives Master a time budget. Here pauses stay whole and form B has no budget. The page's drawing time is not in any number.
- Workers: the page's rule is half the logical cores, 2 to 6 (`js/own/look-client.js` line 25), which is **6 on this laptop: that is the number the bar is read from**. 4 workers is given beside it.
- A game counts only if the load from others is at most about 30% before and during it, plugged in, at least 4 GB commit memory free. Otherwise it is repeated.
- Made exact 2027-01-01 22:35, before the first counted game: a game is thrown out and repeated if, and only if, the CPU load in the 4 s before it is over 30%, others' load over the whole game is over 30%, or mains power is off before or after it. A script decides this without looking at the waits, and every thrown-out game is listed.
- A miss: no tuning, no other form; how far off and which part costs the time.

**Checks of the code (measured 2027-01-01, before the timing):**
- Same moves: 494 decisions on all six boards (4 and 2 players), 427 with a look, 4 workers against one core, 4 worlds: every move and every number behind it the same. Two answers swapped on purpose: noticed. `tests/x-tb-look-crew.test.js` (about 5 minutes; `FULL=1` = form B's own 16 worlds).
- Hidden information, form B exactly, other hands, piles and both random seeds changed: 20 looks a board, 120 in all, every number the same. Planted peeks caught on all six boards, 3 of 3 each: the real table, and a made-up table with only the real seeds. `tests/x-tb-look-leak.test.js` (8 looks a board in 78 s; `FULL=1` = the 20, 3 minutes).
- The four older tests still pass.
- Rehearsal of the timing tool (caravans, seed 916, 6 workers, others' load 6%, **on battery, so it does not count**): longest wait 16.3 s = 8.5 thinking + 7.8 pauses over 26 moves.

How the work is divided: as Master does (`js/own/own-look.js` `pool`, that very code): the leader makes the tables and candidates, each worker gets one table + first moves at a time, two waiting, the least busy one next; the leader adds up after each halving. New in `tools/x`: `tb-look-worker.cjs`, `tb-look-crew.cjs`, `tb-look-wait.cjs`.

### STEP 7, result: MISSED (measured 2027-01-01 23:14 to 23:58, on mains)
Seconds. "Bar" = thinking during the pause as the page's Master; "sum" = pause + thinking. Mean and 95% leave out waits cut off by the end of the game (none of those was the longest).

| Board, workers | Bar: longest / mean / 95% | Sum: longest / mean / 95% | Longest per game 917, 918, 919 (bar) | Waits of 15 s or more (bar) |
|---|---|---|---|---|
| traders, **6** | **52.2** / 18.0 / 39.4 | 57.6 / 21.4 / 44.6 | 22.9, 39.4, 52.2 | 19 of 38 |
| attack, **6** | **23.6** / 10.8 / 20.5 | 29.1 / 13.8 / 24.3 | 23.6, 22.7, 18.9 | 9 of 43 |
| traders, 4 | 36.9 / 18.3 / 36.8 | 42.1 / 21.7 / 41.4 | 36.8, 36.9, 36.1 | 21 of 38 |
| attack, 4 | 23.9 / 9.8 / 16.9 | 29.4 / 12.8 / 20.5 | 23.9, 18.0, 15.2 | 5 of 43 |

- All 12 counted games miss 15 s, the best one (attack 919, 4 workers) by 0.2 s. 0 refused moves. The same seed gave the same number of turns, moves, looks and pauses in every wait at 4 and 6 workers.
- **Where the time goes:** the made-up rounds in the workers are 85 to 93% of the thinking per game, the leader's own work the rest. **The pauses alone reach 14.1 s in one wait on traders and 12.5 s on attack** (34 to 52 computer moves in the longest waits), so with WHOLE pauses, as counted here, even thinking that took no time would leave about 1 s there. Corrected 2027-01-02: that is not the page's own way. Its clock (`js/own/look-clock.js`) gives no more thinking time from 12.8 s on and shortens the pauses towards 14.2 s, so a long round doesn't have to break the limit; what it costs is looks (step 8).
- **The processor ran slow, so the thinking is probably shown too long.** Found during the third try of traders 919: 36 to 51% of its base clock under load. Recorded from 23:36 on, mean per game: attack with 6 workers 78, 66, 69% of base; 4 workers 81 to 94%. For the three traders games with 6 workers it was not recorded through the game. Not part of the repeat rule, so nothing was thrown out for it. The 6-worker games also had more load from others (14 to 28%) than the 4-worker ones (8 to 11%): **do not read from this table that 6 workers are no faster than 4.**
- Would a full-speed laptop pass? *Reasoned*, not measured: traders 919 with 4 workers ran at 94% of base and had 28.6 s of thinking in its longest wait; 1.6 times the speed leaves about 18 s, still over.
- **Thrown out, all for load from others over 30% (never mains), with their longest wait on the bar's count:** traders 917 tries 1 to 4 (others 47, 62, 38, 42%; 34.4, 77.2, 31.3, 37.9 s), traders 919 tries 1 and 2 (50, 31%; 69.4, 59.7 s), attack 917 tries 1 and 2 (45, 31%; 54.4, 28.4 s). All eight missed 15 s too. Traders 917 try 3 (53%) and 919 try 2 (34%) were also over the limit just before the game. No 4-worker game was repeated.
- The start gate of the script was first 20%, changed to the logged 30% at 22:52, before any game had been played.
- **NOT verified:** the 16-world same-moves run against one core (`FULL=1`); anything in a browser; the wait with the page's shortened pauses and time budget.

### Built
| File | What | State |
|---|---|---|
| `tools/x/tb-look.cjs` | `make({worlds, top, rounds, mover, k, gap, wide, halve, setup, robber, turn, peek})`: made-up tables, candidates, played-out rounds, choice | works in 2 rehearsal games and in the tests |
| `tools/x/ck-arena.cjs --look "mover=old,worlds=32"` | side A = Hard + look-ahead; the results file is written after every game; the report shows looks, changed moves, seconds per own turn | used in one rehearsal of 2 games. The slices, `--merge` and the saving with `--look` are untested |
| `tools/x/ck-run.yml` | arena jobs: limit 290 minutes (was 200), and the artifact is uploaded also when a job is cut | untested, shared file: on this branch only |
| `tools/x/tb-look-time.cjs` | the timing below | used |
| `tests/x-tb-look.test.js` | 4 tests: a made-up table is possible and looks the same to the seat; nothing hidden is used (a planted `peek: 1` is caught); whole games, no refused moves, same seed same game; plain Hard unchanged, no page knows it | all pass |

The first test skips `x.tb.me.last` (a note for the page about my last card), which `lookH` leaves out.
Not checked yet: the full unit suite (675 on main plus 4).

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

k = 8 (Hard's own judgement counts like 8 worlds) and gap = 0.08 in all three. **These three are final (2027-01-01 16:05, before the first counted game).**

Measured on the laptop, one core, 2 games a cell, seed 914, other agents working (processor at 2 to 100%, so up to about 2 times too slow); 0 refused moves, 0 broken moves in the made-up games. Seconds an own turn / seconds a turn look / the longest single move:
| | none | attack | traders | Wall seconds a game: none, attack, traders |
|---|---|---|---|---|
| A | 2.8 / 0.8 / 1.7 | 6.7 / 1.6 / 4.1 | 3.9 / 1.0 / 2.6 | 45, 84, 45 |
| B | 3.0 / 0.9 / 2.8 | 10.0 / 2.2 / 4.8 | 29 / 6.3 / 23 | 43, 89, 331 |
| C | 7.1 / 2.3 / 8.2 | 28 / 6.7 / 22 | 28 / 7.5 / 18 | 100, 302, about 300 |

Expected job-hours for 320 games each, *reasoned* (4 games at once a job, 1.5 times slower than here): A 2, B 5, C 6, together 13 (limit 15 before the confirming run). Jobs: A 1, B 2 (one run), then C 4; longest job about 2.5 hours.

Merging slices: two slices of 4 games add up right; the looks of each kind were added wrongly (`add` keeps the last `n`), now called `looks`.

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
900 to 919 are this test's (checked 01-01: no T&B or pair setting or log uses them; 900 and 901 occur in old base-game notes only, other games). 900 = ranking, 901 = the confirming run, 902 = the strength run of step 9, 903 to 908 = step 8's counted timing, 909 = step 9's rehearsals, 910 to 919 = laptop timing and rehearsals, never counted.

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
### Confirming run: PASS (*measured*, 2027-01-01)
Form B (`mover=light,worlds=16,top=4,rounds=1`), seed 901, one look-ahead seat against three g1c, 4 players, run 53225221681, all 4 jobs complete, 4.44 job-hours.

**33.4% (30.5-36.5) = 321/960.** The three others, by seat after it: 201, 209, 229. Refused 0, broken games 0, timeouts 0; moves refused in the 1,976,348 made-up rounds: 0.
| Board | Won | Share (95%) |
|---|---|---|
| none | 53/160 | 33.1% (26.3-40.7) |
| fish | 48/160 | 30.0% (23.4-37.5) |
| rivers | 56/160 | 35.0% (28.0-42.7) |
| caravans | 63/160 | 39.4% (32.1-47.1) |
| attack | 45/160 | 28.1% (21.7-35.5) |
| traders | 56/160 | 35.0% (28.0-42.7) |

Bars: lower bound 30.5% is above 25%; every board's upper bound is above 25%; share at least 30%, so "worth going on". On fish and attack alone the gain isn't proven (lower bounds under 25%).

Another move than Hard's in 9,870 of 51,862 looks (19%): towns 682 of 1,920, robber 1,735 of 3,384, turn 7,453 of 46,558.

### Speed of B (*measured*)
GitHub, 4 games at once: 4.37 s an own turn, 1.15 s a turn look, 1.22 s a town look, 1.03 s a robber look, longest move 8.3 s.
Laptop, one core, plugged in, load 0 to 31%, seed 916, 2 games a board:
| | none | fish | rivers | caravans | attack | traders |
|---|---|---|---|---|---|---|
| Seconds an own turn | 3.5 | 6.8 | 4.3 | 2.0 | 3.9 | 7.4 |
| Seconds a turn look | 1.0 | 1.7 | 1.0 | 0.6 | 1.0 | 1.7 |
| Longest move, seconds | 3.5 | 5.3 | 2.7 | 1.4 | 2.7 | 6.5 |

The mean of the six is 4.7 s, so three computers think about 14 s between a person's turns (6 s on caravans, 22 s on traders), plus 4 to 6 s of pauses: over 15 s on one core on average (*reasoned*). Spread over several workers as the base game's Master does (about 4 times as fast), it would be about 4 s, 6 s on traders, plus the pauses (*reasoned*, not tried).

NOT verified: 2, 3, 5 and 6 players; a phone; any run with workers; trick bots; whether B is really better than C (one game apart on 320); the laptop speeds rest on 2 games a board.

### Ranking
Ranking, seed 900, 320 games each, one look-ahead seat against three g1c (*measured*; picks a form, not evidence of strength). Speed on GitHub's machines, 4 games at once.
| | Share won | Won by others, seat after A first | none | fish | rivers | caravans | attack | traders | Seconds an own turn | Longest move | Refused |
|---|---|---|---|---|---|---|---|---|---|---|---|
| A | 27.2% (22.6-32.3) = 87/320 | 72, 76, 85 | 12/56 | 16/56 | 16/52 | 21/52 | 12/52 | 10/52 | 1.43 | 1.9 s | 0 |
| B | 32.5% (27.6-37.8) = 104/320 | 71, 79, 66 | 16/56 | 19/56 | 22/52 | 14/52 | 15/52 | 18/52 | 4.57 | 8.2 s | 0 |
| C | 32.2% (27.3-37.5) = 103/320 | 71, 82, 64 | 17/56 | 17/56 | 16/52 | 24/52 | 14/52 | 15/52 | 3.79 | 7.2 s | 0 |

**B goes to the confirming run: the highest share, by one game** (B and C can't be told apart on 320 games). `ck-run/tb-look-confirm`: B, seed 901, 960 games (160 a board, so that the boards are equal), 4 jobs, read once when complete. Written before it was started.

C: `ck-run/tb-look-rank2`, run 53221772963, 1.28 job-hours. A and B: `ck-run/tb-look-rank1`, run 53213506530, 2.05 job-hours. In B's 653,836 made-up rounds 3 moves were refused (another move was played there); in A's none. In the real games none.
