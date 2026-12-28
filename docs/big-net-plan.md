# Expert at 5-6 players: its own net

Branch `big-net` (from `expert-v4`, v4.2). Spec: `docs/expert-v4-plan.md`, sixth audit, item 1. For Claude only.

## Goal and bars
Today (measured before this work): one Expert at a 6-player table against 5 Hard wins 18.0% (15.1-21.3); an even share is 16.7%. No net covered the 30-tile board, so it played v3's formula search.

| Bar | Needed | Measured |
|---|---|---|
| 6 players, 1 Expert vs 5 Hard, 4,002 games | lower 95% bound above 25% | **64.2% (62.7-65.7)**, passed |
| 5 players, 1 Expert vs 4 Hard, 4,000 games | lower bound above 30% | **66.4% (64.9-67.9)**, passed |
| 1 OLD Expert (`nobig`) vs 5 new, 1,200 games | upper bound under 16.7% | **6.7% (5.4-8.2)**, passed |
| 1 Hard / trade-spammer / robber-hater / seven-hoarder vs 5 new, 2,004 games each (seventh audit) | none above 16.7% | **6.0 / 4.8 / 5.7 / 2.5%** (highest upper bound 7.1), passed |
| Thinking time, phone-like slowdown | p95 under 1.5 s | passed at 4x slower (1.24-1.29 s at 6 players), **not at 6x** (2.4-3.1 s); see "Not verified" |
| Pilot stop | no better than Hard's formula on held-out whole games, or under 22% vs 5 Hard after both rounds | far from it |

**Shipped net: `br2b`** (run 52126935797) = `js/expert-net-big-w.js`, 94 KB. `VERSION` is still v4.2: 3-4 player play and the benchmark did not change.

## The real rules of the big game (checked in js/engine.js)
A special building phase, not paired turns: after every `end`, each other seat in turn order gets phase `build` (road, town, city, card or pass; no trades, no card plays), and seats that can't afford anything are skipped. Points made there win only at that seat's own next roll. Bank 24 of each, 34 development cards, 11 harbours, always a random board.

## What is built
- `js/expert-net.js`: all sizes come from a layout (tiles, corners, edges, seats, numbers per player). A weights file says its layout in `meta.board` and its players in `meta.n`; without them it is the base board, 3-4 players. A record of another board is an error.
- 63 more numbers per player on every other board (`MORE`): seats 5-6 of the turn and start order, production spots by kind x number (50), what the robber blocks, best open corner nobody else is as near to.
- Weight sharing: `--flat 0` trains a net with NO one-hots of tiles, corners and edges, so everything it learns holds for every tile and corner. `--flat 1` keeps them. The data decides.
- `js/expert.js`: 5-6 player tables take their net from `js/expert-net-big-w.js` (7th argument of `make`); without that file they play as in v4.2. Switches `nobig` (old Expert there), `oldbuild` (build phase by the old formula). The look-ahead plays every seat's build phase; Expert's own build phase is judged by the look-ahead too. A missing `w<name>` / `o<name>` net is an error now.
- `tools/net-data.js --big 1 --p5 0.5`, `tools/net-train.py` and `net.yml` (`big`, `p5` in net-run.json); `tools/v4/bigrun.ps1` starts a training run.

## 3-4 players unchanged (measured 12-27)
- `tools/speed-check.js check --ref` on the code of commit 3d8b6cf (net, look-ahead and worker changes all in; full test suite there: 186 pass, 0 fail, 1 skipped = the shipped big weights that don't exist yet): 41 of 41 games identical to frozen v4.2, 1,297,838 net calls hashed, 32,446 compared number by number.
- `tests/expert-same.test.js`: 4 whole games against a recording made by the frozen code; seen to fail with one input divided by 10.001 instead of 10.
- Base training data and trained weights are byte-identical between the old and new tools (40 games, 2 epochs).
- `tests/expert-big.test.js`: forward = the plain formula at 5 and 6 seats, forms, hidden cards, records, look-ahead through the build phase (seen to fail with the phase left out and with "pass" not passing).

- `js/expert-worker.js`: with `big=<version>` in the worker's URL, fetches `expert-net-big-w.js` the first time a 5-6 player table comes up. Switched on in `js/app.js` and `speed.html` (`big=1`; raise it with every new weights file). Checked on the real page in WebKit at iPhone size: fetched at a 6-player table, not at a 4-player one, no console errors. Expansion games never reach Expert, so the net only meets the plain big board.
- Merged `expert-v4` and `main` (expansions) on 12-27; the 41-game check on the merged code: identical again, 1,297,838 net calls hashed.

## Runs
| Run | What | Result |
|---|---|---|
| net-run/big-m1, 52107771748 | 9,600 games, 4 jobs, 3 epochs: only to measure the cost and test the pipeline | 7-10 games a second per process (400,000 games = about 15 min on 20 jobs). Held-out mid-game log-loss: `--flat 0` 1.314, `--flat 1` 1.344, Hard's formula 1.508, uniform 1.703 |
| net-run/big-r1, 52111434999 | round 1: 400,000 games (seed 20200), 16 epochs, nets br1f / br1s | 2,143,092 records. Held-out mid-game log-loss: **br1s (`--flat 0`) 1.255**, br1f (`--flat 1`) 1.275 (overfits after epoch 5), Hard's formula 1.510; br1s minus formula -0.255 ± 0.005. After the setup: 1.553 / 1.567, formula 1.675, uniform 1.700. The prediction half of the pilot stop rule is passed |
| arenas big-a1s 52118042331, big-a1f 52118040139 | 1,200 games each, 6 players, `b60/w<net>` against 5 Hard, seed 31 | **br1s 61.4% (58.6-64.1)**, br1f 59.2% (56.4-61.9). br1s plays round 2 (better held-out loss, simpler; the gap in wins is within noise) |
| net-run/big-r2 | round 2: 40,000 games by `b60/wbr1s` (82% of seats), Hard and two bots, seed 30300, ps 0.3; cost measured on the laptop at 9 s a game (12 games). Nets br2a (from scratch on both rounds) and br2b (goes on from br1s, 30% of the old data), both `--qmix 0.3`. Then big-a2a / big-a2b: 1 new against 5 br1s, 2,400 games, seed 32 (even = 16.7%) | run 52126935797: play jobs 57-123 min. Held-out log-loss on the new games, mid-game, 10 points: br1s 1.2682, br2a 1.2686, **br2b 1.2623** (gain over br1s 0.0060 ± 0.0039). Small: the arenas decide |
| arenas big-a2a 52149705713, big-a2b 52149708265 | see the row above | br2a 16.5% (15.0-18.0), **br2b 17.9% (16.4-19.5)**: no proven gain over br1s |
| big-a3b 52156684932 | br2b against 5 br1s again, 4,800 games, fresh boards (seed 33), because br2b was picked as the better of two. Rule set before the result: at least 16.7% in this run alone = br2b ships, else br1s (and the bars below are played again with br1s) | **18.1% (17.1-19.3)**: a small real gain over br1s, br2b ships |
| big-b1 52156674330, big-b2 52156677949, big-b3 52156681437 | the bars with br2b at the default budget: 6 players (seed 41), 5 players (seed 42), one `nobig` Expert against 5 new (1,200 games, seed 43) | see the bars table |
| big-c1hard 52160413128, big-c2spam 52160415979, big-c3hater 52160419100, big-c4hoard 52160422717 | one Hard / trick bot against 5 br2b, 2,000 games each, seeds 44-47, `target=1` (the default 0 makes the robber-hater target itself). Bar: none above an even share (seventh audit) | 6.0% (5.0-7.1), 4.8% (4.0-5.9), 5.7% (4.8-6.8), 2.5% (1.9-3.3). The robber-hater's target won 13.5%, the four others 19-21% |
| laptop arena, seed 77, 300 games | pilot net bm1s (9,600 games of data), `b60/wbm1s` against 5 Hard | **50.3% (44.7-56.0)** |
| laptop arena, seed 77, 300 games | control, same boards: `nobig` against 5 Hard | 17.0% (13.2-21.7), as before this work |

No round 3 (seventh audit).

Round 1 as launched (epochs 16): `tools/v4/bigrun.ps1 -Name big-r1 -Config <json>` with
`{"games":400000,"jobs":20,"seed":20200,"big":1,"p5":0.5,"xfrac":0.3,"ps":0.06,"vps":0.15,"open":0.1,"epochs":10,"variants":[{"name":"br1f","args":"--flat 1"},{"name":"br1s","args":"--flat 0"}],"then":[two arenas big-a1f / big-a1s: js/expert.js:expert:b60/w<net> against tests/hard-2026-12.js:hard*5, 1,200 games, 5 jobs, seed 31]}`.
Shrink the games if the measured time per game puts a play job over 200 minutes. Round 2: the better net plays (`b60/w<net>`), search values in the target (`--qmix`), then all bars.

## Not verified
- Strength against people at 5-6 seats; all arenas are against computers.- A real iPhone. The slowed-down timing is Chrome on the laptop with its processor throttled, default budget, 2 games per size, both nets in turn, twice each (12-27). p95 at 5 / 6 players: no slowdown 0.13-0.15 / 0.18-0.22 s; 4x 0.92-1.02 / 1.24-1.29 s (bar met; slowest move 1.75 s); **6x 1.7-2.1 / 2.4-3.1 s (over the 1.5 s bar)**. One earlier 6x run gave 1.1 / 1.2 s and did not repeat.
- `tools/speed-check.js` does not load the 5-6 player weights: its two 5-6 player games prove the old search is unchanged, nothing about the new net.
