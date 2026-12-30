# Our network against Apex (Longroad)

Measurement only: nothing here goes on the site. Branch `apex-match` (runs: push `apex-run/<name>`). Written 2026-12-30.

Tim, 12-30: "are we sure there's not a better public model on earth than than good settler?" and "do you want to measure our bot against the apex one?"

**Apex** is the strongest agent of Longroad (github.com/Spix737/longroad, 2026-12-30): a 4-player Catan program. It answers one JSON question with one move (`longroad bot apex`). It runs only on GitHub runners, from a release file with a pinned SHA-256; it is never on the laptop and never committed. We read its docs and examples, not its source.

## What was built
- `tools/apex/bridge.js`: Apex as a player at a table of OUR engine. Places are matched by position; the question comes only from `seatView` and notes kept from that same view; the answer is matched to our own legal moves.
- `tools/apex/ask.js`: one Longroad process per seat (Apex remembers earlier questions; see below).
- `tools/apex/games.js`: one a against three b, the boards and seat turns of `tools/own/games.js` (board = seed*100003 + floor(g/4), seat = g % 4), counters, `trades: off`, recorded games.
- `tools/apex/twin.py`: replays recorded games in Longroad's own engine and compares our questions with its own, field by field, and Apex's answers to both.
- `tools/apex/run-part.js`, `.github/workflows/apex.yml`, `.github/apex-run.json`: the runs. At most 8 jobs.
- `tests/apex.test.js`: 9 tests with a stand-in for the program. Each was seen failing on a planted fault (a stray wake-up taken for an answer, swapped hexes, moved harbour, other random stream, untracked bank trades, no fitting, trades flag ignored, wrong offers left, overlapping offers allowed, uncounted bad moves, one program for all seats, a hidden theft leaked, and three planted leaks inside the seat-fair test itself).

## Forced change: the harbours
Longroad refuses any question whose harbours aren't at its nine fixed corners (measured, run 52709238038). Our site's harbour places don't fit any turn or mirror of them (at best 3 of 9). So **every match uses the usual harbour places** (`ports: theirs`, those of tools/match/map.js). Our network trained half its games on them and Good Settler is at home there; v4.2's networks were trained on our site's harbours. The 36.6% of our network against 3 v4.2 was measured on OUR harbours, so a new reference on these ones is run too.

## Facts about the program (measured, run 52709238038)
- longroad-linux-x64.tar.gz SHA-256 `888511e09cef6d646126005c2b02fc2abaab4d0791f61b4bbb13d86f4c388859`; the Python wheel `b7adce6e6b77cbf523c73930b2bf8c4a463f4ba591208ba2c6cd5ec60a49d7fc`.
- It remembers earlier questions: the same questions shuffled gave 354 of 400 the same answers, in order 400 of 400.
- `offers_left` matters: told 0 or nothing it never offers. We tell it the truth: 3 minus the offers made this turn. By its own setting it uses at most two, always one card for one.

## Rule differences
| | our engine (used here) | Longroad's own | who it favours |
|---|---|---|---|
| harbours | set to the usual places | fixed | v4.2 loses its home places |
| offers a turn | 3 | 3 | same; Apex stops itself at 2, our network and Good Settler at 2 |
| same kind on both sides of an offer | refused | refused | same |
| the same offer again in a turn | engine allows | not tested apart from an open offer | Apex never did it (0 of 190) |
| who can't pay | not asked | "no" is a forced step | same |
| numbers on the board | random, 6 and 8 apart | half the usual spiral, half random | Apex slightly off home; not measured |
| turn limit 600 | most points wins | draw | hardly ever reached |
| year of plenty with one card in the bank | not playable | gives one | very rare |
| free roads | may stop early | may not | Apex isn't told of it |
| short bank, longest road, robber, winning on your own turn, order of discards | same | same | - |

## Results (all measured, 2026-12-30; 25% = equal; interval 95% by board)
Our network = first5m, run 52465675176. 4 players, 10 points, usual harbours, trades on unless said.

| match | games | seed | the one wins | run |
|---|---|---|---|---|
| **a. one ours against 3 Apex** | 2,000 | 2020 | **29.65%** (27.6 to 31.7) | 52714900909 |
| **b. one Apex against 3 ours** | 2,000 | 2021 | **14.15%** (12.6 to 15.7) | 52714900909 |
| c. one Apex against 3 v4.2 | 2,000 | 2022 | 38.25% (36.1 to 40.4) | 52718659477 |
| extra: one ours against 3 v4.2, same boards as c | 2,000 | 2022 | 41.5% (39.2 to 43.8) | 52718659477 |
| d. one Good Settler against 3 Apex | 2,000 | 2023 | 32.85% (30.7 to 35.0) | 52718659477 |
| a without player trades | 1,000 | 2020 | 26.8% (24.0 to 29.6) | 52718659477 |
| b without player trades | 1,000 | 2021 | 20.5% (18.1 to 22.9) | 52718659477 |

- Ours beats Apex both ways round. On the boards of c ours does 3.3 points (±3.0) better than Apex against 3 v4.2.
- **How much is trading:** on the same first 1,000 games, a is 28.0% with trades and 26.8% without (+1.2, ±3.7: no clear difference); b is 12.9% with and 20.5% without (-7.6, ±2.9). So a good part of what Apex loses at a table of three of ours comes from trading. Without trades, b is still clearly under 25%, but a is no longer clearly above 25%.
- Good Settler's 32.85% and our 29.65% against 3 Apex were played on different boards; that Good Settler does better against Apex is NOT settled.

Trades, per seat and game (main matches):
| match | seat | offers made | deals from own offers | deals as the other side | offers nobody could pay |
|---|---|---|---|---|---|
| a | ours / Apex | 3.7 / 30.6 | 2.8 / 6.0 | 4.6 / 5.4 | 0.1 / 7.3 |
| b | Apex / ours | 30.5 / 3.9 | 4.3 / 2.6 | 2.6 / 3.1 | 5.2 / 0.1 |
| c | Apex / v4.2 | 34.5 / 31.3 | 4.5 / 2.3 | 4.4 / 2.3 | 6.5 / 7.2 |
| extra | ours / v4.2 | 5.0 / 31.5 | 1.7 / 1.5 | 2.0 / 1.4 | 0.1 / 6.3 |
| d | Good Settler / Apex | 3.9 / 31.1 | 2.9 / 6.1 | 4.8 / 5.5 | 0.1 / 7.3 |

All zero in the runs without trades.

## Is the bridge fair? (measured)
- **Faults of Apex: 0** illegal answers, 0 refused questions, 0 late, 0 offers lost, in 2,102,481 questions of the six matches it played.
- **Replay in Longroad's own engine** (run 52713453528, seeds 2028 and 2029, 80 whole games): all 80 end with the same winner. In 19,024 questions every field equals what Longroad itself would have shown, except `expected`, the estimate of the others' hands after an unseen theft: off by about 0.06 of a card a hand. Asked its own question instead of ours, Apex answers the same in 98.1 to 98.3% of cases. Ours looks slightly sharper in the examples read (reasoned, not measured against the true hands).
- **Offers legal at one table and not at the other:** 0 of the 8,554 offers in the first replay of those games (run 52712500024) were refused by Longroad's engine; 0 of Apex's offers were refused by ours in any match.
- **Strength kept:** one Apex against 3 race wins 65.0% ±2.2 at its own table and 65.15% ±2.2 in our engine; one race against 3 Apex 8.6% ±1.2 and 9.8% ±1.3 (2,000 games each, seed 2027; runs 52711995026 and 52724611070). The 65.15% was played before two small corrections to the field `playable`.
- **Offers:** 1.90 a turn at its own table (3 games), 1.85 to 1.90 in our engine; about 16% there and 14 to 21% here become deals.
- **Hidden cards:** swapping them leaves every question unchanged (test with planted leaks).
- **Repeatable:** a and b played again (run 52724611070): 4,000 of 4,000 games identical.

### A fault found and repaired
The first race match (run 52711995026) had 3,110 illegal answers from race: a late wake-up made `ask.js` read the answer before once more, and that seat stayed one answer behind. It happened in one of the matches played with the old line and shows at once as illegal answers; Apex had none. Repaired by numbering the questions, with a test that provokes it; a and b were then repeated and came out identical. c, d and the runs without trades were played on the old line and have 0 illegal answers.

## Seeds used
2020 (a, a without trades), 2021 (b, b without trades), 2022 (c, extra), 2023 (d), 2027 (race), 2028 and 2029 (replays). 2024 to 2026 are unused.

## All runs
52709238038 first look; 52710214133, 52711706010, 52712500024, 52713453528 replays (the first two with a faulty replay script); 52711995026 strength; 52714900909 a and b; 52718659477 c, d, extra, no trades; 52724611070 repeats. Artifacts are kept 90 days. Links: https://github.com/TimothyHadfield/catan-statistics/actions/runs/(number)

## NOT verified
- Our site's own harbours: impossible with Apex. On them the numbers could differ.
- Longroad's source was not read; "same rules" rests on its docs and the replay.
- How our network plays when offers are switched off from the start of the turn: it wasn't trained on whole games like that, so the side runs may understate it (reasoned).
- Whether offering the same trade twice in a turn is allowed at Longroad's table.
- The stronger network s-all (run 52555582770) was not played against Apex.
- How much Apex loses from our random numbers on the board instead of its own mix; the race match suggests nothing visible.
