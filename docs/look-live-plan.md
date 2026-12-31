# Look-ahead on the site, on a laptop

Started 2026-12-30. Branch `look-live` (from `late-offers`). NOT merged, nothing on the site.

## Tim's words
- "it's okay if we make it just fast enough for a laptop and not necessarily an phone"
- "I don't want us to wait more than 15 seconds between our own turns, on fast play mode"
- "I thought we were doing the look ahead"

## What it is
v5.1 with the played-out look-ahead `t32p` of `own-deep-plan.md` on branch `own-deep` (best 4 moves, 32 made-up tables, 2 of my turns on, worse half dropped at 8 and 16,
at most 12 looks a move). There it won 39.05% (36.93 to 41.21) against three v5.0, without a time limit, at about 2,700 questions a look.

**Reading of the 15 s:** all computers' turns between two of the human's turns together, at Fast, pauses included, the longest round and not only most of them.

## Files
| file | what |
|---|---|
| `js/own/own-deep.js` | the reference, from `own-deep`; its ranking now goes in steps (`ranking`) |
| `js/own/own-look.js`, `look-worker.js` | the same with the made-up tables shared out over workers; `ctx.until` = time limit |
| `js/own/own-fast.js`, `own-fast-code.js` | the whole net in WebAssembly, from `tools/look/fast.c`, built on GitHub (push to `fast-run/<name>`) |
| `tools/look/bench.mjs`, `netspeed.js`, `profile.js` | whole rounds in headless Chrome; one question; where the time goes |

## Order
1. Time of whole rounds on Tim's laptop. **Under about 8 worlds a look on average within the 15 s: stop.**
2. The clock: one limit for all computers of a round, thinking during the pauses, most of it on offers, building and towns.
3. Hidden-information check with planted leaks on this player.
4. Then the picker, device check and page tests; then strength.

**File versions (lead, 12-30):** main b563c7c has `app.js?v=85` and `net.js?v=7`; v5.1 takes 86 or higher. This branch goes above whatever v5.1 lands on. No merge before the lead's review.

## Bars, fixed before any game
The time-limited form plays with a fixed number of worlds and questions, set to what the laptop manages when quiet. No arena game before the results of `t32p` against GS and v4.2 are in.

| test | games | passes if |
|---|---|---|
| one against 3 v5.1 | 2,000 | lower end of the 95% interval above 30% (even = 25%) |
| minus v5.1, same boards, against 3 v4.2 | to fit in 15 job-hours | lower end above 0 |
| the same against 3 GS | the same | lower end above 0 |
| the same against 3 Hard | the same | lower end above 0 |
| longest round, laptop quiet, Fast, with pauses | 5 whole games | at most 15 s |
| hidden information | as `peek.js` | nothing different; both planted leaks caught |

Each is read once, when complete.

## PROGRESS
- 12-30: **where a question's time goes (measured, node profile):** the matrix product, the only part with 4-wide arithmetic so far, was 27 to 32%; softmax, norms and copying in plain JS nearly all the rest.
- 12-30: **whole net in WebAssembly** (`fast-run/b2` = run 52843484822): on the runner 2.85 -> 0.94 ms a question (plain JS 12.9), largest difference 0.00003, no other top choice in 200 positions. It uses
  multiply-and-add in one step where the browser has it, else the plain form (1.11 ms), else `own-net.js`.
- 12-30: workers: same moves, scores, notes and tables as the reference (`tests/own-look.test.js`; planted faults `order` and `nolimit` are caught).
- 12-30: **`t32p` without a time limit against 3 GS (from the lead): 36.6% (34.5-38.7) with, 25.7% without, +10.9 points (8.2-13.6) on the same boards.** So it isn't only
  "knowing itself". Against 3 v4.2: still open, so no arena game yet.
- 12-30: main with v5.1 (7760f6b) merged into this branch.
- 12-30: **rounds on the laptop: NOT measured yet.** A first try ran at 78 to 100% load by other work, so it doesn't count.
