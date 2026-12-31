# Look-ahead on the site, on a laptop

## TIMING, 12-30 20:53 to 21:04 (Tim's laptop, plugged in, headless Chrome 159, `tools/look/bench.mjs`, whole rounds, pauses included)
| form | rounds | average | longest |
|---|---|---|---|
| 32 worlds, fast net, 4 workers, seed 7001 | 20 | 14.0 s | 37.1 s (35.3 s of it thinking) |
| 32 worlds, today's JS on 1 core | 4 | 27.0 s | 60.2 s (59.6 s thinking) |
| 16 worlds, 6 workers, seed 7001 | 14 | 5.9 s | 8.6 s |
| 8 worlds, 4 workers, seed 7001 | 12 | 4.2 s | 5.8 s |
| 8 worlds, 6 workers, seed 7001 | 12 | 4.3 s | 6.2 s |
| 8 worlds, 6 workers, seed 7002 | 15 | 5.9 s | 13.3 s (22 looks, 32 moves; 9.4 s of it pauses) |

**Three whole games exactly as the site plays them (clock, real pauses, up to 32 worlds, 6 workers), 12-30 21:32 to 21:44, quiet (21 to 24% load), ON BATTERY at 89%:**

| seed | rounds | average | 90% under | longest | over 15 s | looks | worlds: average / middle / 25% under / none at all |
|---|---|---|---|---|---|---|---|
| 7001 | 14 | 8.1 s | 11.4 s | 13.1 s | 0 | 78 | 24.9 / 31 / 16 / 2 looks |
| 7002 | 21 | 9.4 s | 12.7 s | 13.4 s | 0 | 205 | 22.3 / 27 / 16 / 17 |
| 7003 | 15 | 8.6 s | 11.5 s | 12.2 s | 0 | 113 | 23.1 / 28 / 16 / 9 |

One answer of 396 looks came late, no move fell back, the page stood still 83 ms at most, start-up 1.5 to 1.7 s. **So the strength games use 16 worlds** (rule under "Bars"). Not timed: plugged in, and a page with a lot else going on.

A question: 2.0 to 2.4 a ms with 6 workers, 1.9 with 4. One game per setting, so the longest round is not well known. **The stop rule (about 8 worlds within 15 s) is met: go on.**

## THE CLOCK (built 12-30 night; `js/own/look-clock.js`)
- **One budget for a whole round** (all computers' turns between two of the human's): thinking may use up to 12.8 s, pauses of the usual length included; from there on the network's own move, and the pauses get shorter towards 14.2 s.
  Answers to the human's own offer: 2.5 s in all. The time a human takes doesn't count. At Normal the longer pauses don't count: same thinking as at Fast.
- Every look gets the pause of its move, during which thinking costs nothing, plus a share of what is left: its weight against the looks still expected (3 seats x 2.5; a town counts 3, answers and roads 0.7). Out of that time and the speed
  measured so far comes the **number of worlds, 8 to 32**; under 8 there is no look. A look that runs late is decided from the worlds that are complete (4 at least).
- **Where it runs:** the page only keeps the clock (`look-client.js`); one worker leads (`look-lead.js`), up to 6 play the made-up tables (`look-worker.js`). No answer in time, a crash, a refused move: Expert v5.1 plays that move. Three
  in a row: no look-ahead any more in this visit.
- `node tools/look/bench.mjs --runs "site/0:SEED/all"` plays exactly this, with real pauses.

## HANDOVER 12-31
- **LIVE:** merged to main by the lead (f9704b1, app.js v91); `ui.look.mjs` passes on the live site. All bars met (RESULTS). The name on the page stays "Look-ahead" until Tim picks one (his candidates: Expert+, Master, Grandmaster,
  Expert Deep).
- **8 worlds, measured and finished:** +12.4 (10.3 to 14.5) against 3 v5.1, +4.35 (1.5 to 7.2) against 3 v4.2; the openings are the looks most worth it. See "MEASUREMENT, 8 worlds". It ships nothing. **Nothing is running or left to do
  here; the `look` builder has everything after this test.** The tool change (each look written down) is on branch `look-light`, worktree
  `C:/Users/timha/AppData/Local/Temp/claude/wt/catan-light`, made from `own-deep`.
- **NOT verified:** rounds timed only on battery, and with the harness's browser instead of Tim's own Chrome; a slower laptop than Tim's; the strength of the timed form itself (16 fixed worlds stood in for it).

## OLDER HANDOVER, 12-30 night (done: live since f9704b1)
Built, on this branch only: the clock, the leading worker, the fall back to v5.1, the check for hidden information, and the choice on the page. Worktree and branch as in the older block below.
- **On the page:** `farFit()` in js/app.js times the device once (mouse, 4 cores or more, 4 seats, a game v5.1 plays), 0.8 s after the new-game box shows; 1 question a ms or more = one more choice, **"Computer · Look-ahead"** (working name, Tim's to
  choose), kept in `catan.ahead`. The seat is `level: 'expert'` with `ahead: 1`; its chip says `E ahead` (`E v5.1` when v5.1 played that move). Online rooms, 3/5/6 players, house rules v5.1 doesn't play, expansions, phones: never.
- **Tests:** `tests/look-clock.test.js` (faults `nolimit`, `nofallback` caught), `tests/own-look.test.js`, `tests/ui.look.mjs <url>` (laptop + phone, reload, dead worker).
- **ALL BARS MET (see RESULTS). Next: the lead's review, Tim's choice of a name, then the merge.** Timing done (table above). app.js is v91, main e7b5ca9 is in: check main's number again before a merge.
- **NOT verified:** rounds timed only on battery, and with the harness's browser instead of Tim's own Chrome; a slower laptop than Tim's; the strength of the timed form itself (16 fixed worlds stood in for it); the live site.
- **Hidden information, first run NOT clean:** `look-run/peek1` = 52901697632, 20 games, 930 looks: all three planted leaks caught, 0 of 2,329 moves or scores different, dice and next card at chance (z 1.7 and 2.1), but 56 questions
  differed. Cause: `offer.resp` in the seat's view says beforehand which later players can't pay an offer. The player never used it (it deals that anew, `own-deep.js` line 78), so moves and strength are the same; `farView` in
  js/expert-client.js now blanks it. The same field still goes to v5.1's own worker, as on main; it ignores it too (`heard` in own-player.js). **Second run on the fixed code, same games: `look-run/peek2` = 52909679966 CLEAN,
  0 of 2,329 questions or moves different, all three planted leaks caught.**
- **On GitHub:** strength, 16 worlds, bars below: `deep-run/live-v51` = 52903682285,
  `deep-run/live-gs` = 52903694523, `deep-run/live-v42` = 52905552528, `deep-run/live-hard` = 52911587895.
- **Read each once, when all its jobs are done:** `gh run download RUN -R TimothyHadfield/catan-statistics -p "part-*" -D DIR`, then in a worktree of `own-deep`: `node tools/own/deep-part.js --merge DIR`. Each must show 2,000 games a side; the
  last line is the paired difference (`live-v51` has only the win rate: even is 25%).
- **Then:** the lead reviews; Tim chooses the name; merge to main and page check on the live site.

## OLDER HANDOVER, 12-30 evening (its steps are done or listed above)
**Where it stood then:** the player with workers and the fast net are built and tested; no valid timing existed yet, and the clock, the hidden-information check, the picker and the arena weren't started.
Worktree `C:/Users/timha/AppData/Local/Temp/claude/wt/catan-look`, branch `look-live`. Never merge it before the lead's review.

**Next step, before anything else: time whole rounds on Tim's laptop.** From the worktree, in the background:
`powershell -NoProfile -File tools/look/quiet.ps1`
- It waits (5 h at most, `-hours`) and then runs `node tools/look/bench.mjs --runs "slow/1/4,slow/4/6,fast/1/6,fast/4/all"`: today's JS on 1 core, with 4 workers, the fast net on 1 core, the fast net with 4 workers
  over a whole game. One headless Chrome; the numbers of every round go to `%TEMP%\catan-look-rounds.json`.
- **Quiet** = no test browser of anybody open (WebKitWebProcess, chrome, chrome-headless-shell) and the processor under 25% in five samples of 12 s in a row. At 17:56 it was 37 to 75% (save-kit's browser tests and
  its Firebase test server). OneDrive and Explorer alone took about 9%. If Tim's own Chrome is open the script waits forever: count only headless ones then.
- **The laptop was on battery, 37%.** The script prints the battery state (1 = on battery). A timing on battery is only a hint: repeat it plugged in before it decides anything.
- Not in the bench yet: how many worlds fit in 15 s. Work it out from the measured time a question, the questions a round and the pauses, then check with `--worlds 8`, `16`.

**Limit:** all computers' turns between two of Tim's turns take at most **15 s at Fast, pauses included** (260 ms a move, 350 more after a roll, `scheduleBots` in js/app.js), the longest round, not only p95.
**Stop rule (lead):** if it can't reach about **8 worlds a look** on average within that limit, stop and report. Report the timing in any case before going on.

**Then, in this order:** (1) one shared clock for a round, thinking during the pauses, best move so far when time is up (`ctx.until` in own-look.js is only a limit for one look). (2) Hidden-information check on this
player with planted leaks, after `tools/own/peek.js` of branch `own-deep`. (3) Picker: one more plain choice beside Expert, only at standard 4-player games to 10 where v5.x plays, only where a quick timing says fast
enough; name and wording are Tim's; load the design-taste and phone-check skills. (4) app.js above main's number, page tests. (5) Strength on GitHub with the bars below. **No arena game before `t32p`'s result
against 3 v4.2 is in** (lead passes it on). Before a merge of main: rerun `node --test tests/own-look.test.js` (2 tests; not rerun since main 7760f6b was merged in).

*Hint only, busy laptop:* fast net with 4 workers, all 32 worlds, 4 rounds: average 8.4 s, longest 21.6 s; a question 8.15 -> 2.36 ms.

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
| `tools/look/quiet.ps1` | waits for a quiet laptop, then runs the rounds |

## Order
1. Time of whole rounds on Tim's laptop. **Under about 8 worlds a look on average within the 15 s: stop.**
2. The clock: one limit for all computers of a round, thinking during the pauses, most of it on offers, building and towns.
3. Hidden-information check with planted leaks on this player.
4. Then the picker, device check and page tests; then strength.

**File versions (lead, 12-30):** main b563c7c has `app.js?v=85` and `net.js?v=7`; v5.1 takes 86 or higher. This branch goes above whatever v5.1 lands on. No merge before the lead's review.

## Bars, fixed before any game
The strength games play the form a laptop really gets: v5.1's settings with the look-ahead at a FIXED number of worlds a look. **Rule, written before the timing was read (12-30 21:30): the number is the
25th percentile of the worlds of all looks in the three whole quiet games (`site/0:7001..7003/all`; a look that got no time counts as 0), rounded down to a multiple of 4.** So three looks out of four on the laptop get more.
Lead's bars of 12-30 night (they replace the older ones: 30% against v5.1, above 0 against Hard, 15 job-hours). 95% intervals, on the same boards and seats as plain v5.1:

| test | seed | games | passes if |
|---|---|---|---|
| one against 3 plain v5.1 (plain = 25% exactly, the same player four times) | 5091 | 2,000 | lower end above 25%, that is the gain above 0 |
| minus plain v5.1, against 3 GS | 5092 | 2,000 each | lower end above 0 |
| minus plain v5.1, against 3 v4.2 | 5093 | 2,000 each | lower end above 0 |
| minus plain v5.1, against 3 Hard | 5094 | 2,000 each | lower end above -1 |
| longest round, laptop quiet, Fast, with pauses | 7001-7003 | 3 whole games | at most 15 s |
| hidden information, `tools/look/peek.js` | 5090 | 20 | nothing different; all three planted leaks caught |

Each is read once, when complete. They run from branch `own-deep` (`deep.yml`, whose player makes the same moves: `tests/own-look.test.js`). Expected job-hours: about 15 at 8 to 12 worlds, 30 at 16, 42 at 24, 55 at 32, all four
together (12 to 15 for 2,000 games at 32, measured on `own-deep`); above 40 the lead is told first.

## RESULTS, 16 worlds a look, 12-31, each read once when complete, 2,000 games a side
| test | run | look-ahead | plain v5.1 | difference (95%) | bar |
|---|---|---|---|---|---|
| against 3 v5.1 | 52903682285 | 37.2% (35.1 to 39.3) | 25% by symmetry | +12.2 (10.1 to 14.3) | above 0: PASS |
| against 3 GS | 52903694523 | 37.05% | 24.95% | +12.1 (9.4 to 14.8) | above 0: PASS |
| against 3 v4.2 | 52905552528 | 45.0% | 38.1% | +6.9 (4.2 to 9.6) | above 0: PASS |
| against 3 Hard | 52911587895 | 71.3% | 67.1% | +4.2 (1.7 to 6.7) | above -1: PASS |

35.2 job-hours for the four. They are games with a fixed 16 worlds, not with the clock itself; the clock gave 16 or more in three looks out of four, but fewer or none in the rest.

## MEASUREMENT, 8 worlds a look (written 12-31, before any of its games)
**Why:** Tim wants a light, choosy form that could run on a phone. This only measures; no pass mark, nothing ships. Each result is read once, when all its jobs are done.
- **Player:** exactly the 16-world player (best 4 answers, at least 2% share, no look when the network is over 90% sure, 2 of my turns on, at most 12 looks a move), only 8 worlds instead of 16.
- **Games:** 2,000 a side. Against 3 v5.1, **seed 5095** (plain = 25% by symmetry, so no plain games). Against 3 v4.2, **seed 5096**, with plain v5.1 played anew on the same boards and seats. New seeds, so **the boards differ from
  the 16-world test**: 8 against 16 is a comparison of two separate tests, and its interval is wider than either.
- **Cost expected:** about 10 job-hours in 8 jobs (4 + 3 look-ahead, 1 plain), each about 2 h or less. From branch `look-light` (d27d85b): `deep-run/light-v51` = 52943875656, started 12-31 03:00; `deep-run/light-v42` waits in
  keep-busy/queue.json for 4 free places. Checked first: writing the looks down changes no move (2 games, 108 looks, same rows and counts as the old tool).
- **Written down for each look:** kind of decision, turn, answers tried, the network's share for its own answer and for the chosen one, whether the answer changed, the gain the look saw, and the **fair gain**: answer chosen by the first
  half of the worlds, gain measured on the other half. The gain it saw is always flattered by luck (the best of several noisy numbers); only the fair gain says which decisions are worth a look. With 8 worlds that is 4 against 4, so it
  understates what a full look finds. Gains are in the network's own estimate after the played-out turns, not in games won.
- `deep-run/light-v42` = 52946056264, started 12-31 03:13.

**RESULT, 12-31, each read once when complete, 2,000 games a side, 8.8 job-hours for both:**

| test | 8 worlds | plain v5.1 | gain at 8 (95%) | gain at 16, other boards | 8 minus 16 |
|---|---|---|---|---|---|
| against 3 v5.1 | 37.4% (35.3 to 39.5) | 25% by symmetry | **+12.4 (10.3 to 14.5)** | +12.2 (10.1 to 14.3) | +0.2 (-2.8 to 3.2) |
| against 3 v4.2 | 40.95% (38.8 to 43.1) | 36.6% | **+4.35 (1.5 to 7.2)** | +6.9 (4.2 to 9.6) | -2.6 (-6.5 to 1.4) |

At 8 worlds it is still clearly stronger than plain v5.1. Whether it loses anything against 16 is not settled: the two tests point different ways and both intervals include 0. Not tested at 8: GS, Hard, a phone.

**Which looks are worth it** (fair gain in points of the network's own estimate; 91,580 looks against v5.1, 117,660 against v4.2; all decisions together 0.22 and 0.25 a look):

| decision | looks a game (v5.1 / v4.2) | changed | fair gain a look, v5.1 | fair gain a look, v4.2 |
|---|---|---|---|---|
| 1st town | 0.76 / 0.71 | 48 / 47% | 3.08 (2.82 to 3.34) | 3.12 (2.82 to 3.42) |
| 2nd town | 0.68 / 0.70 | 28 / 36% | 1.21 (1.03 to 1.39) | 1.78 (1.56 to 1.99) |
| 1st opening road | 0.71 / 0.72 | 29 / 30% | 0.94 (0.82 to 1.07) | 1.18 (1.02 to 1.34) |
| 2nd opening road | 0.69 / 0.66 | 19 / 24% | 0.42 (0.35 to 0.49) | 0.62 (0.52 to 0.73) |
| building | 5.22 / 6.24 | 21 / 22% | 0.31 (0.23 to 0.38) | 0.39 (0.32 to 0.47) |
| free road (card) | 0.48 / 0.37 | 23 / 22% | 0.36 (0.11 to 0.61) | 0.26 (0.03 to 0.49) |
| bank trade | 2.80 / 3.49 | 23 / 22% | 0.31 (0.18 to 0.44) | 0.23 (0.12 to 0.34) |
| offer or not | 4.89 / 6.70 | 20 / 21% | 0.21 (0.13 to 0.28) | 0.23 (0.16 to 0.30) |
| answer to an offer | 3.14 / 8.28 | 22 / 25% | 0.17 (0.08 to 0.27) | 0.25 (0.19 to 0.30) |
| cards of an offer | 7.44 / 10.41 | 20 / 19% | 0.10 (0.03 to 0.16) | 0.15 (0.10 to 0.20) |
| development card | 3.28 / 2.81 | 18 / 17% | 0.06 (-0.04 to 0.16) | 0.22 (0.12 to 0.32) |
| robber's tile | 4.11 / 3.95 | 34 / 31% | 0.12 (0.03 to 0.20) | 0.02 (-0.06 to 0.10) |
| end the turn | 6.75 / 7.87 | 11 / 10% | 0.06 (0.03 to 0.10) | 0.06 (0.03 to 0.09) |
| before the roll | 1.25 / 1.11 | 32 / 31% | 0.03 (-0.12 to 0.18) | 0.10 (-0.06 to 0.26) |
| robber's victim | 1.40 / 1.55 | 31 / 30% | 0.02 (-0.13 to 0.18) | 0.10 (-0.04 to 0.23) |
| discard | 2.19 / 3.24 | 13 / 14% | -0.04 (-0.13 to 0.06) | -0.02 (-0.08 to 0.05) |

| how sure the network was | fair gain a look, v5.1 | fair gain a look, v4.2 |
|---|---|---|
| under 40% | 0.46 (0.35 to 0.57) | 0.31 (0.21 to 0.41) |
| 40 to 55% | 0.34 (0.28 to 0.39) | 0.38 (0.33 to 0.43) |
| 55 to 70% | 0.22 (0.18 to 0.26) | 0.28 (0.24 to 0.32) |
| 70 to 80% | 0.16 (0.11 to 0.22) | 0.18 (0.14 to 0.22) |
| 80 to 90% | 0.08 (0.04 to 0.12) | 0.14 (0.11 to 0.17) |

- **The four opening decisions** are 5 to 6% of the looks (about 4% of the network questions) and 32 to 41% of the summed fair gain. Always look there, however sure the network is: the 1st town still gains 2.8 when it was over 55% sure.
- **Discard, victim, before the roll, robber's tile and end of turn** are 30 to 34% of the looks and only 5 to 9% of the fair gain: first to drop in a choosy form.
- **The kind of decision says more than how sure the network is.** Adding up gains over a game is only a guide: they are the network's estimate, not games won. A choosy form needs its own games before anyone trusts it.
- **How to read the runs again:** `gh run download RUN -R TimothyHadfield/catan-statistics -p "part-*" -D DIR`; in the `look-light` worktree `node tools/own/deep-part.js --merge DIR` and `node tools/own/look-kinds.js DIR`.

## PROGRESS
- 12-31: main e7b5ca9 merged (app.js 91, own files 4). v5.1 now also plays the Open table; **the look-ahead stays with Standard trading** (`aheads` in js/expert-client.js, `farRules` in js/app.js), it was never tested elsewhere.
  Full suite 459 of 459, `ui.look.mjs` and `ui.own-expert.mjs` all pass on the merged code.
- 12-30: **where a question's time goes (measured, node profile):** the matrix product, the only part with 4-wide arithmetic so far, was 27 to 32%; softmax, norms and copying in plain JS nearly all the rest.
- 12-30: **whole net in WebAssembly** (`fast-run/b2` = run 52843484822): on the runner 2.85 -> 0.94 ms a question (plain JS 12.9), largest difference 0.00003, no other top choice in 200 positions. It uses
  multiply-and-add in one step where the browser has it, else the plain form (1.11 ms), else `own-net.js`.
- 12-30: workers: same moves, scores, notes and tables as the reference (`tests/own-look.test.js`; planted faults `order` and `nolimit` are caught).
- 12-30: **`t32p` without a time limit against 3 GS (from the lead): 36.6% (34.5-38.7) with, 25.7% without, +10.9 points (8.2-13.6) on the same boards.** So it isn't only
  "knowing itself". Against 3 v4.2: still open, so no arena game yet.
- 12-30: main with v5.1 (7760f6b) merged into this branch.
- 12-30: **rounds on the laptop: NOT measured yet.** A first try ran at 78 to 100% load by other work, so it doesn't count.
