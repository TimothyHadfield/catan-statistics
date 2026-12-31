# Offers near the end: Expert v5.1 (branch `late-offers`, from main 79075a9, 2026-12-30)

**All gates passed; merged to main 2026-12-30. The first condition was: `deep-run/offers3` (run 52782626296, against three v4.2, paired) ends with its lower bound above 0. Met: +0.57 points (0.14 to 1.01).**

**What changes:** v5.0 made no more offers once somebody else had 8 points. v5.1 is the same network without that one limit. Still two offers a turn, and not the
same offer again within 4 turns. A person with 8 or more points can refuse as always.

**Measured** (`docs/own-deep-plan.md` on `own-deep`): against three v5.0 26.55% (26.11 to 26.98) and 26.45% (26.02 to 26.89), even is 25; against three Good Settler +1.34 points (0.87 to 1.80).
Trades with the player who has 8 or more (401 in 6,000 games): own win chance +2.7 points (1.5 to 3.8), the leader's -0.2 (-1.4 to +0.9), so no exception for the leader. Not measured: against people, and at 3 players.

## The change
- `js/own/own-encode.js` `openOk`: the limit comes from the seat's notes (`m.limits`), else the old [2 offers, 8 points]. It also feeds the input "may offer now", as in the tests.
- `js/own/own-player.js` `make(brain, limits)` puts it there. `js/own/own-expert.js`: `LIMITS` = v5.0 [2, 8], v5.1 [2, 99]; `VERSION` v5.1; both share the weights file `expert-net-w-v5.0.js` (no new download).
- Worker and client pass the version's name along; `own=2` and the other `?v=` numbers bumped in index.html, app.js and speed.html.
- **v5.0 stays playable** for a benchmark series started against it, like the older Experts: its button shows until its 10 games are done. Its moves from the shipped code are recorded
  (`tests/own-versions-fixture.json`, 4 games, 1,223 moves, `tools/own-versions.js`) and played again by the tests, straight and through the page's worker. Game logs and My stats tell the two apart (`expert@v5.1/s30m`).
- `speed.html`: a line "Expert v5.1, one question" (middle of 30 measurements of 20 questions each).

## Gates before it ships (coordinator, 12-30, bars fixed before any game; each read once, when complete)
All through the page's own worker (`tests/site-expert.js`, which stops the run on a refused move, an error or a fallback), arena runs from the queue.
| Gate | Runs | Bar | Result |
|---|---|---|---|
| a) 4 players against 3 Hard, v5.1 and v5.0 on the same boards, 16,000 games each, seed 5080 | `v51-hard`, `v50-hard` | v5.1 minus v5.0 (`tests/arena-pair.js`, by board): lower bound above -1.0 | **PASS: 66.01% against 65.59%, +0.42 (0.20 to 0.65)** (runs 52834533462, 52840260500) |
| b) 3 players, v5.1 against 2 v5.0, 16,002 games, seed 5081 | `v51-3p` | lower bound above 32.8% (even 33.3); if it misses, 3 players keep [2, 8] and the rest ships | **PASS: 34.3% (33.5 to 35.0)** (run 52842630903) |
| c) offer spammer, robber-hater (after a v5.1), seven-hoarder: one against 3 v5.1, 4,000 games each, seeds 5082, 5083, 5084 | `v51-spammer`, `v51-hater`, `v51-hoarder` | upper bound under 10% each | **PASS: spammer 2.95% (2.5 to 3.5), hater 3.6% (3.0 to 4.2), hoarder 0.8% (0.6 to 1.1)** (runs 52844914314, 52846997690, 52853514542) |
| d) no refused moves, no fallbacks; WebKit 393 px, 95% of moves under 1 s | every run above; run 52833143586 | none; under 1 s | page: no fallbacks, 95% under 11 ms (phone), 14 ms (laptop), slowest 199 ms; again on the code merged with main (a05b66f, run 52855374579): all pass, 95% under 9 ms, slowest 161 ms |

If a, c and d pass, it is merged; if one of them misses, not.

## To do when it ships
0. **`app.js?v=86` in index.html** (main b563c7c, with 85, is merged into this branch: a05b66f). If main moves again before the ship: merge it again, higher number, tests again, compare every other `?v=`.
1. The name is v5.1 (coordinator: just the next number; Tim can change it).
2. Yardstick: `bench-run/<name>` with `{"level":"expert-v5.1","games":300,"deals":"1-20","jobs":4}` (about 195 job-minutes for v5.0), its file into `js/` and index.html. **Done 12-30: run 52869785206** (156 job-minutes).
3. "By skill level": `skill-run/<name>` with `{"levels":"expert-v5.1","games":2000,"jobs":4}`, then `SKILL_V` and `skill.js?v=`. **Done 12-30: run 52874004206**, both 3 now.
4. `node tools/own-versions.js v5.1`, so its moves are recorded too. Rows in `docs/ai-strength.md` and `progress.md`.
- The Open table with 4 players: **Done 12-31 (84749ae, app.js 88, own files 3).** One v5.1 vs 3 v5.0 there: 26.07% (25.40 to 26.76) of 16,000 games (run 52864174597), so v5.1 plays it under the same name.
5. After the merge: Tim opens speed.html on his iPhone once; that number decides whether look-ahead at the openings can run on it.
