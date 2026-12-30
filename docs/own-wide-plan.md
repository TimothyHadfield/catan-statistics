# One network for more kinds of table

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
  table), `asking`. Seat: `need`, `back` (5). S grows from 611,952 to 625,072 weights.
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

## Bars for the wide net (4,000 games each; 4,002 with 3 players; our harbours; 95% interval)
| setup | ours vs v4.2 | ours vs GS | GS vs ours |
|---|---|---|---|
| 3 players (even 33.3%) | low above 36.3 | low above 30.3 | high under 36.3 |
| 8 points, 13 points, each (even 25%) | low above 25 | low above 23 | high under 27 |
| no trades (even 25%) | low above 30 | low above 23 | high under 27 |
| open trading (even 25%) | low above 30 | low above 23 | high under 27 |
| **standard, nothing lost** | low above 30 | **low above 23.5, and not worse than the start net on the same boards (paired, lower bound above -2)** | - |

"GS" = the strongest way found to show it that table. A setup that misses keeps v4.2 on the site.

## Seeds (none overlap those of own-net-plan.md: 2000-2199, boards 4.9M to 8.2M)
Practice 3000-3099 · bars 3100-3199 · teacher boards from 10,000,000 (engine seed 3,000,000,000 + board) · small test boards 9,900,000-9,999,999.

## Running it
As in own-net-plan.md: push `own-wide` with `.github/own-run.json` to `own-run/<name>`. New in a part: `"n": 3`, `"vp": 8`, `"trade": "none"` (games),
`"tables": "3-10-standard*3,4-8-standard-shift"` (data; players-points-trade-how GS is shown it * how often), kind `keep` (teacher games of
older runs kept longer), kind `terms`. Training: `--init` takes old weights, `--wide 0.6` = share learned from the other tables.
Tests: `node --test tests/own.test.js tests/own-wide.test.js`.

## PROGRESS
- 12-30: input, player, teacher, data, training and games extended. Laptop, measured: old net bit-identical at the standard table, both
  kernels; PyTorch = JS within 0.0000008 on 1,500 positions each for 4 players (a quarter at other rules) and 3 players, old weights grown and new.
  On the old code 5 of the 6 new tests fail; the bit-identity one passes there by design (its answers were recorded there) and fails when
  the new fields are given 0.0001 instead of 0.
- Runs: `wide-teacher1` **52716285262** (3 players, 8 and 13 points; seeds 3001-3003). Its artifact `data-keep-standard` = all 30M standard teacher
  choices, kept until 2027-01-29 (the originals, 52465675176 and 52478940671, go on 2027-01-01). `wide-teacher2` (no trades, open; seeds 3004, 3005).
  `wide-teacher3`: our net at 8 and 13 points (seeds 3002, 3003), our net against GS, and `terms` (seed 3015).
