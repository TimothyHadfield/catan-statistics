# Statistics, step 2: what has to be recorded (NOTHING HERE IS BUILT)

Written 2026-12-31 with step 1 (branch `stats-view`), which shows everything that can be worked out from data already saved.
Tim's words: "a graph on total probability or probability of specific resources, trades with bank/users/total, efficiency, and many more. also creative derived data should be added". Step 2 = the rows that need the game to write down more. They can only show games played after it ships: the log keeps 40 entries, so old turns can't be rebuilt.

## What to record

Per player, public counts only. "Row" = where it goes in the Stats sheet.

| Statistic | What is written down | Row |
|---|---|---|
| Collected per resource over time | `got` per kind of card, each turn | Income: the resource rows become lines |
| Probability over time, total and per resource | dots per kind of card (city counts twice, robber's tile counts, like the dots table) | Income: Probability + one per resource |
| Trades over time | `bank`, `port`, `deal`, `offer`, each turn | Trades: the same rows become lines |
| Cards given and received, trade gain | new counters `gave`, `took` (bank and players), added where a trade is carried out | Trades: Cards given, Cards received, Trade gain (received − given) |
| Offers accepted | new counter `acc` for the player who made the offer | Trades: Offers accepted (of Offers made) |
| Damage your robber did | new counter `hurt` for whoever last moved the robber: cards blocked on that tile + cards stolen | Losses: Damage your robber did |
| Dice luck over time and online | new counter `exp` (expected cards per roll; `gamelog.js` works it out today on this device only) | Overview: Dice luck becomes a line, online too |
| Card efficiency in the expansions | `spent` in every expansion: cards paid for anything built, bought or upgraded (each expansion pays through its own costs) | Overview: Card efficiency |

## Where it goes

1. **New counters live in `st.stats[p]`** next to the old ones (`gave`, `took`, `acc`, `hurt`, `exp`; `spent` in the expansions too). They must start at setup; a game already under way never gets them, exactly as `spent` works today, so half-counted numbers are never shown.
2. **New turn-by-turn list `st.hist2`, never a longer `st.hist` row.** Old rows are read by position (`2 + player × 12 + place`), so a longer row would misread every saved game, `tests/stats.test.js` and the graphs.
3. `hist2` = `{ k: [names of the columns], from: turn it starts at, d: [one entry per hist row] }`. An entry holds only what **changed** since the row before: `[place, value, place, value, …]`. The first entry holds everything. The names travel with the game, so a later column can be added without breaking older games.
4. Written in the same function that writes `st.hist` (`js/engine.js`, the history function right after `efficiency`), once per finished turn, never by a computer player thinking ahead (`st.stats === null` stops it, as now).
5. `js/stats.js` reads it: a row whose name is in `hist2.k` turns from bars into a line. A game without `hist2` keeps today's bars.

## Size (measured 2026-12-31, whole games played by the computers)

| Game | Turns | Saved game today | of that `hist` | `hist2`, every number every turn | `hist2`, only changes |
|---|---|---|---|---|---|
| Base, 4 players | 101 | 16.8 KB | 11.1 KB | 20.0 KB | **1.8 KB** |
| Base, 6 players | 44 | 13.4 KB | 7.1 KB | 13.2 KB | **2.0 KB** |
| Cities and Knights, 4 | 95 | 19.7 KB | 10.5 KB | 24.1 KB | **3.1 KB** |
| Cities and Knights, 6 | 89 | 26.0 KB | 14.4 KB | 33.6 KB | **4.7 KB** |

The new counters were counted as 0 here (they aren't recorded yet), so expect roughly half as much again: about **3 to 7 KB a game**. An online move sends the whole table view, so each update grows by the same amount by the end of a game, about 15 to 25%. Measure again on the first build.

## Nothing secret

- Allowed: numbers everyone at a real table can see or count: what the dice paid, trades, cards given and received in open trades, dots on the board.
- **Never:** which kind of card a robber took (only the count), unplayed development cards, hidden point cards before the end (they stay in `histVp`, which the shared view leaves out until the game is over), or anything per kind that would reveal a hand.
- Trap: `spent` per kind, or `got` − `spent` per kind, would show a player's hand after steals. Record `spent` as one total only.
- The view test (`tests/stats.test.js`, "views: ...") must cover `hist2` too: search the shared view of a game with steals for anything that differs between two games that differ only in the stolen kind.

## Order and checks

1. Counters + `hist2` in the engine; the computers' speed and choices must not change (`js/engine.js` belongs to the computer-player chat: agree on the moment first, their look-ahead copies the state).
2. Tests: a hand-worked game per counter; the last `hist2` value = the counter for base and all four expansions with 2 to 6 players; a save from before opens and shows today's bars; a save made halfway through the update shows no half-counts.
3. Rows in `js/stats.js`: only names and explanations, the graph and table already handle lines, bars and percentages.
4. Finished online games: check that the room's document stays far under the 1 MB limit with 6 players and 150 turns.
