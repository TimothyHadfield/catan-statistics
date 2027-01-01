# Statistics, step 2: the game writes down more (BUILT 2026-12-31, branch `record`)

Tim's words: "a graph on total probability or probability of specific resources, trades with bank/users/total, efficiency, and many more. also creative derived data should be added". Step 1 (branch `stats-view`) showed what could be worked out from data already saved; this is the part that needed the game to record more. Only games started after it ships have it: the log keeps 40 entries, so old turns can't be rebuilt.

**Changed from the first plan** (the owner of the computers, 2026-12-31): the plan put new counters in `st.stats[p]`, a list in `st.hist2`, and trusted `st.stats === null` to keep look-aheads quiet. Master's look-ahead keeps the stats (`js/own/own-deep.js`, `world`), so it would have recorded inside every line it plays out. Now everything is in one new field, `st.rec`, that no computer ever receives. The list needs no "from turn": a record starts with its game or doesn't exist.

## What is recorded
| Statistic | Column | Row in the Stats sheet |
|---|---|---|
| Collected per resource, each turn | `got0`... | Income: the resource rows are lines |
| Probability, total and per resource (city twice, the robber's tile counts) | `dot0`... | Income: Probability, "Wood dots", ... |
| Trades, each turn | `bank` `port` `deal` `offer` | Trades: the same rows are lines |
| Cards given and received (bank, harbours, players) | `gave` `took` | Trades: Cards given, Cards received, Trade gain |
| Own offers and asks that ended in a trade | `acc` | Trades: Offers accepted |
| Cards the others lost to the robber where this player put it (blocked + stolen) | `hurt` | Losses: Damage your robber did |
| Cards the dice give on average, in 36ths / cards they gave | `exp` / `dice` | Overview: Dice luck, a line, in every edition and online |
| Cards paid for anything built, bought or used, in every edition | `spent` | Overview: Card efficiency, a line, in every edition |

Left out on purpose: gold tiles (Seafarers, Explorers & Pirates) in Probability and Dice luck; swaps by a special card and trades for gold in Cards given / received; a roll set by a card (Alchemist) in Dice luck. Each explanation says so where it applies.

## Where it is
`st.rec = { k: [column names], c: [one object of counters per player], rob: who last moved the robber (-1 nobody), set: 1 = these dice were chosen, d: [one entry per row of st.hist] }`
- An entry of `d` holds only what **changed** since the turn before: `[place, value, place, value, ...]`, place = player × number of columns + column. The names travel with the game, so a column can be added later without breaking older games.
- Made by `newRec` when a game is made, **never later**. The engine writes only if it is there (`recOf`). So a game under way from before never gets half-counted numbers: it keeps the bars.
- `st.stats`, `st.hist`, `st.histVp` keep their fields and places. Old `hist` rows are read by position, so nothing was added to them.
- **No computer gets it:** `seatView` (`js/adapter.js`) takes it out before the copy, and `E.view` leaves it out when the turn lists were cut (`hist: undefined`), which is how the expansions' computers ask. The page's own Stats sheet reads `publicView`; review and replay put it back themselves (`js/review.js`, `view`).
- An expansion that takes cards as a price without `payFor` must call `E.spend` (docs/expansions/API.md). `tests/record.test.js` fails on any card that moves uncounted.
- `js/stats.js`: a row whose columns are in the record is a line; without a record, or with one that doesn't fit the turns, a bar.

## Size (measured 2026-12-31, computers playing on to turn 150, 6 players)
| Game | Record | Whole public view (one online update) |
|---|---|---|
| Base | 15.8 KB | 46 KB (30 KB without it) |
| Cities & Knights | 21.4 KB | 54 KB (33 KB without it) |

An online room may hold 1 MB. A normal game is shorter: 45 to 100 turns.

## Nothing secret
- Allowed: numbers everyone at a real table can see or count.
- **Never:** which kind of card a robber took, unplayed development cards, hidden point cards before the end, or anything per kind that gives a hand away. `spent` is one total for that reason: `got` − `spent` per kind would show a hand.
- Tests: games that differ only in the stolen kind, and games whose hands, bought cards and deck are changed in secret, write the same record turn by turn, in all editions.
