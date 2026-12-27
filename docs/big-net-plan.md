# Expert at 5-6 players: its own net

Branch `big-net` (from `expert-v4`, v4.2). Spec: `docs/expert-v4-plan.md`, sixth audit, item 1. For Claude only.

## Goal and bars
Today (measured before this work): one Expert at a 6-player table against 5 Hard wins 18.0% (15.1-21.3); an even share is 16.7%. No net covered the 30-tile board, so it played v3's formula search.

| Bar | Needed | Measured |
|---|---|---|
| 6 players, 1 Expert vs 5 Hard, 4,000 games | lower 95% bound above 25% | not run |
| 5 players, 1 Expert vs 4 Hard | lower bound above 30% | not run |
| 1 OLD Expert vs 5 new | upper bound under 16.7% | not run |
| Thinking time, phone-like slowdown | p95 under 1.5 s | not run |
| Pilot stop | no better than Hard's formula on held-out whole games, or under 22% vs 5 Hard after both rounds | not run |

## The real rules of the big game (checked in js/engine.js)
A special building phase, not paired turns: after every `end`, each other seat in turn order gets phase `build` (road, town, city, card or pass; no trades, no card plays), and seats that can't afford anything are skipped. Points made there win only at that seat's own next roll. Bank 24 of each, 34 development cards, 11 harbours, always a random board.

## What is built
- `js/expert-net.js`: all sizes come from a layout (tiles, corners, edges, seats, numbers per player). A weights file says its layout in `meta.board` and its players in `meta.n`; without them it is the base board, 3-4 players. A record of another board is an error.
- 63 more numbers per player on every other board (`MORE`): seats 5-6 of the turn and start order, production spots by kind x number (50), what the robber blocks, best open corner nobody else is as near to.
- Weight sharing: `--flat 0` trains a net with NO one-hots of tiles, corners and edges, so everything it learns holds for every tile and corner. `--flat 1` keeps them. The data decides.
- `js/expert.js`: 5-6 player tables take their net from `js/expert-net-big-w.js` (7th argument of `make`); without that file they play as in v4.2. Switches `nobig` (old Expert there), `oldbuild` (build phase by the old formula). The look-ahead plays every seat's build phase; Expert's own build phase is judged by the look-ahead too. A missing `w<name>` / `o<name>` net is an error now.
- `tools/net-data.js --big 1 --p5 0.5`, `tools/net-train.py` and `net.yml` (`big`, `p5` in net-run.json); `tools/v4/bigrun.ps1` starts a training run.

## 3-4 players unchanged (measured 12-27)
- `tools/speed-check.js check --ref` after the net change: 41 of 41 games identical to frozen v4.2, 1,297,838 net calls hashed, 32,446 compared number by number.
- `tests/expert-same.test.js`: 4 whole games against a recording made by the frozen code; seen to fail with one input divided by 10.001 instead of 10.
- Base training data and trained weights are byte-identical between the old and new tools (40 games, 2 epochs).
- `tests/expert-big.test.js`: forward = the plain formula at 5 and 6 seats, forms, hidden cards, records, look-ahead through the build phase (seen to fail with the phase left out and with "pass" not passing).

## Runs
(none yet)

## Not verified
- Anything about strength.
