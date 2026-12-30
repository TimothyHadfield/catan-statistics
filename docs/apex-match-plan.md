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
- `tests/apex.test.js`: 8 tests with a stand-in for the program. Each was seen failing on a planted fault (swapped hexes, moved harbour, other random stream, untracked bank trades, no fitting, trades flag ignored, wrong offers left, overlapping offers allowed, uncounted bad moves, one program for all seats, a hidden theft leaked, and three planted leaks inside the seat-fair test itself).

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

## Runs and results
(filled in as they come)

## NOT verified
- Longroad's source was not read; "same rules" rests on its docs and on the replay of recorded games.
