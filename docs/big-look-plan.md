# The look-ahead at 5 and 6 players, on odd boards and at 8 points (written 01-01, before any counted game)

**WHERE THIS STANDS (2027-01-02, branch `big-look`):** all four odd tables are read and passed: 8 points +4.8, no ports +12.9, all sheep ports +13.3, four rocks +13.5 (table under "Results"). 26.3 job-hours in all, a little over the 16 to 23 reckoned. **This line is finished, nothing is running.** Nothing here changes the site. 5 and 6 players go on in `docs/big-seats-plan.md`, branch `big-seats`.

A measurement, not a site change. Where Master can play on the site stays as it is. Tim: "It can only play in specific situations, correct? Why is that? Didn't we train it to be versitile? It should be able to play in any situation. talk before changing." And on testing (12-30): "extreamly versitile, using extreams that maybe no game will ever have... no ports, or all sheep ports, or 4 rock next to each other, or 2 players or 6 players". The auditor (01-01 22:00): price the clock for 5 and 6 first and apart, no counted game before that; then odd boards and 8 points, about 10 job-hours a table.

## Part 1: 5 and 6 players, the price by the page's clock

**What plays there today (measured in the code, 01-01):** Expert v4.2 with its own network for the big board (`js/expert-net-big-w.js`). `covers()` of v5.x wants 3 or 4 players and no big board.

**Master's network can't take 5 or 6 seats (measured, `big-price.js net`, the site's v5.0 weights):** it has room for 100 tokens; 4 players need 78, 5 need 116, 6 need 117. Asked at 5 or 6 it stops with "input does not fit this board". It also doesn't know the extra build step between turns. So a candidate would be the same look-ahead method over v4.2's big-board player and network.

**How it was priced:** `node tools/own/big-price.js clock 5129 2 6`. Two whole uncounted games a size, every wait of one seat between two of its turns: pauses at Fast (260 ms a move, 350 ms more after a roll), today's thinking (one core), and the build and end decisions that are close (second plan within 2 points of today's own score). Then made-up tables of those positions are played on by 6 workers. The clock's limit is 12.8 s (`look-clock.js`), 8 tables is the least a look may have. No win rate was looked at.

**Measured 01-01 22:16 to 22:34, seed 5129.** Laptop on battery, other chats' tests running beside it, so the speeds are on the slow side. Small sample: 23 waits at 5 players, 22 at 6.

| | 5 players | 6 players |
|---|---|---|
| pauses in one wait, middle / 90% under / longest | 8.7 / 11 / 11.5 s | 11.6 / 15 / 15.8 s |
| today's thinking in one wait, middle / 90% under | 2.5 / 4.2 s | 4.8 / 9.4 s |
| close build and end decisions in one wait, middle / 90% under / most | 4 / 7 / 9 | 7 / 11 / 12 |
| waits over 12.8 s before any looking ahead | 7 of 23 | 19 of 22 |
| time left for one look, middle wait | 0.36 s | 0 |

| How a made-up table is played on (ranked, at most three) | 5 players: tables a look, middle wait (a quarter of waits: 0) | wait with 8 tables a look: middle / longest | 6 players: tables a look, middle wait | wait with 8: middle |
|---|---|---|---|---|
| 1. v4.2 itself with few lines, 2 rounds (Master's method) | 0.4 | 40 / 73 s | 0 | 72 s |
| 2. the same, 1 round | 0.6 | 32 / 55 s | 0 | 52 s |
| 3. one line a plan, no offers, 1 round | 4.0 | 14.3 / 21.2 s | 0 | 23.2 s |

One 6-player wait was 546 s because the laptop slept from 22:23 to 22:32; the longest waits at 6 players are left out for that reason. It touches no middle value.

**Decision: both sizes are dropped, no counted game.**
- **6 players can't fit.** 19 of 22 waits are over the limit without any look, and the pauses alone are 11.6 s in the middle wait. Faster thinking doesn't help there.
- **5 players doesn't fit as measured.** Master's method would need about 20 times the speed in the middle wait (0.4 tables instead of 8). Only the cheapest form comes near: 4 tables. A look may also run during its own 0.26 s pause, which the table leaves out; that takes about 1 s off the middle wait and 2 s off the longest, so about 13.3 and 19 s (reasoned), still over 12.8 and 15.
- That cheapest form is also much weaker thinking than Master's. At 4 players a two-round look with a simple player was worse than v4.2's own (`docs/expert-v4-plan.md`: 26.3%).
- **What would change it (not proposed here):** a network for 5-6 players that can also name moves, as Master's does, so a table is played on by asking it once a move. That is a training job, not a look-ahead setting.
- **Open:** a second 5-player timing on the charger with the laptop quiet, with the pause overlap and a "twice as fast" line built in: `node tools/own/big-price.js clock 5129 2 6 5`, about 4 minutes. Another test held the laptop (`quiet.lock`) when this was written.

## Part 2: odd boards and 8 points, 4 players, Master as it is

**Question:** does today's Master (`look16`, as in `docs/master-plan.md` A6) win more there than what the site seats there today?

| Table | Seed | Base | What is odd |
|---|---|---|---|
| `noports` | 5160 | v5.1 | no harbour at all, every bank trade 4 for 1 |
| `sheepports` | 5161 | v5.1 | all nine harbours are 2 for 1 sheep |
| `rocks` | 5162 | v5.1 | four ore tiles in one clump. The game has three, so one other tile becomes ore; numbers stay |
| `points8` | 5163 | v4.2 | first to 8 points. v5.1 only covers 10, so v4.2 plays there |
| rehearsals, hidden-card check | 5129 | | never counted |

- **Games:** 2,000 a side on each table: one Master against three of the base, and one base in the same seats on the same boards. Read once, when complete.
- **Bar, per table: Master minus base, lower 95% bound above 0,** a board's four games counting as one draw. Even share is 25%. No extension, no second try. Each table is read by itself; four tables means about one false pass in ten such sets if nothing helps anywhere.
- **The seeds are unused (measured 01-01):** 5160 to 5163 don't occur as a seed in any of the repo's 768 branches (`.github`, `docs`, `tools`), the lead's notes, the queue or the local worktrees.
- **Cost (reasoned from GitHub's own times for the same shape):** `spread` (base v5.1) took 3.9 job-hours, `notrades` and `friendly` (base v4.2) 4.0 and 10.5. So about 4 each for the three boards and 4 to 11 for 8 points: **16 to 23 job-hours in all**, 4 jobs a table.
- **Order:** rehearsal (`a6-odd-try`, 4 games a side a table) and the hidden-card check (`a6-odd-peek`, 8 games a table, two planted peeks that must be caught), then `noports`, `sheepports`, `rocks`, `points8`. A table whose hidden-card check is not clean is not played.
- **What a pass means:** Master holds up there. It opens nothing on the site by itself: 8 points would still need the longest wait under 15 s and Tim's answer; the odd boards can't be chosen on the site at all.
- **Tools:** `tools/own/odd-boards.js` (the boards), `master.js` A6 (tables), `entries.js BASE a6-noports|a6-sheepports|a6-rocks|a6-points8|a6-odd-try|a6-odd-peek`, `peek.js` (now also at a table with rules), `tests/tables.test.js`. Reader: `node tools/own/master.js --a6 TABLE DIRS`.

## Results
Each table is read once, when its run is complete. 95% ranges in brackets.

| Table | Run | Master | Base, same seats | Master minus base | Verdict | Job-hours |
|---|---|---|---|---|---|---|
| `points8` | 53263685222 | 29.8% (27.8 to 31.8) | v4.2: 25.0% (23.2 to 26.9) | **+4.8 (+2.8 to +6.8)** | **PASS** (bar: lower bound above 0) | 5.8 |
| `noports` | 53263632198 | 37.9% (35.8 to 40.1) | v5.1: 25.0% (23.2 to 26.9) | **+12.9 (+10.8 to +15.0)** | **PASS** | 7.3 |
| `sheepports` | 53263647651 | 38.3% (36.1 to 40.4) | v5.1: 25.0% (23.2 to 26.9) | **+13.3 (+11.2 to +15.3)** | **PASS** | 7.1 |
| `rocks` | 53263668603 | 38.5% (36.3 to 40.6) | v5.1: 25.0% (23.2 to 26.9) | **+13.5 (+11.4 to +15.5)** | **PASS** | 6.1 |

- **points8 (measured, read once 2027-01-02, 2,000 games a side):** Master holds up in a game to 8 points. By seat 31.8 / 31.4 / 32.4 / 23.6%; seat 4 alone is not above 25%, which is 500 games and was no bar. This opens nothing on the site: the longest wait at 8 points is not timed and it is Tim's answer.
