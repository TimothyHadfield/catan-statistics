# Seafarers + Cities & Knights together: a Hard with a net of its own (branch `pair-ai`)

## WHERE THIS STANDS (2027-01-01, 17:23 local): RELEASED. Main = 6ef8b13, five files seen live equal to the commit (B = net p2, embedded). Nothing left to do here

- **Auditor: GO, no conditions** (01-01, about 17:10). Re-added all part files: main bar 37.2% by their count (35.7-38.7), no map proven under its share. Four of the five trick bots come out at 24-25%: "not proven better", not "beaten". Say "stronger than the last Hard", not "proven against people".
- Before release, on exactly 6ef8b13: units 678 of 678, page tests of Seafarers, C&K and the pair passed (`aside-run/pair3`, 53218845642).
- **Replay after the merge:** first gave 13ed8aeb33df3d85 (8,201 moves) on a laptop at 100% load. With `Date.now` frozen: 20b1bef43efa8ec5, 8,486 moves, 0 refused, as before. So the 0.9 s clock per move (`H.MS`) had cut searches short; rules and computer are unchanged. The tool now freezes the clock itself.
- **Not tested:** a real iPhone, people, strength under house rules (the auditor's 5 games with them: 3,699 moves, 0 refused), strength when the clock cuts on a slow phone (optional: 1,000 games with `MS=150`, about 0.7 job-hours). The hidden-card test skips an answered offer and the Guild and Spy cards.
- Everything below is the history up to the release.

- Worktree `C:/Users/timha/AppData/Local/Temp/claude/wt/catan-pair`, branch `pair-ai`, merged with main 8dcbefe. Main is never pushed from here; the lead reviews and publishes. The builder that wrote this has stopped, and so has its sender (`pair-gate.cjs`): **don't start that again, r3 to r5 go through keep-busy.**
- **Read and passed:** picking, main bar, speed, nothing hidden read, unchanged games, units 678 of 678, page tests, and the release bars for 3, 4, 5 and 6 players and all five trick bots.

| Run | Bars | State at 15:05 |
|---|---|---|
| `ck-run/pair-r1`, 53183027664 | n4 (seed 851), n5 (855) | read, both passed |
| `ck-run/pair-r2`, 53193882512 | n6 (856), spam (861) | read, both passed |
| `ck-run/pair-r3`, 53211457503 | hater (862), hoard (863) | read, both passed |
| `ck-run/pair-r4`, 53205160156 | pirate (864), gold (865) | read, both passed |
| `ck-run/pair-r5`, 53205172073 | n3 (853) | read, passed |

- **`docs/expansions/pair-queue.json`**: r3 to r5 as entries for `keep-busy/queue.json` (the lead puts them in). Base = pushed branch `ep-base/pair-r`, 2c470db2 (6715cf1 + ck-run.yml + net p2); keep that branch until all three have started. Checked without starting anything: the same files as the sender would push, only `ck-run.json` is indented instead of on one line, with equal settings. r4 and r5 have no "after", because the run before them has no id yet: as they are, they start as soon as there is room, so up to 9 of these jobs could run at once. Add `"after": [id of r3]` to r4, and r4's id to r5, to keep them at 4.
- **To read a bar** (each once, when its run is finished; prints the share, the interval, the maps and the refused moves), in the worktree: `node tools/x/ck-run.cjs get pair-r1`, then `pair-r2`, `pair-r3`, `pair-r4`, `pair-r5`. The results stay on GitHub for 30 days.
  - Pass: n4 lower bound above 25% and no map proven under 25%; n3 above 33.3%, n5 above 20%, n6 above 16.7% (lower bounds), no map proven under that share; spam, hater, hoard, pirate, gold: lower bound not above 25%; refused 0 everywhere.
- **Steps left:** 1. read the five runs and fill in the table of bars below. 2. The auditor sees all bars and the slow turns (under "Runs": turns over 5 s on a slowed processor are 1.5% and 1.3% with the new Hard, 0.2% and 0.3% with today's). 3. If all passed: merge the newest main, with ck's `v` and list.js's `?v=` above main's (now 12 and 24; also `js/x/ck.js` and `ck-ui.js` in tracker.html), then `node tools/x/pair-replay.cjs . <p2.json>` must give 20b1bef43efa8ec5 as long as no rule or computer changed, and the units (`tests/*.test.*`). 4. Ship. A miss of any bar = not released.

## Why, and what is tried
Today's Hard for the pair plays the turn with the net of Cities & Knights (trained without water) and leaves ships, start towns and gold to Seafarers' net (trained without commodities) and hand-written rules (`mix-log.md`). Neither ever saw a game of the pair.

**What the C&K net sees in the pair (read in the code, 01-01):** points for islands already reached, and ships as if they were roads on the way to a corner. **It does not see** gold tiles (own or blocked), corners that only touch gold, the points for a town on a *new* island, hidden tiles, the pirate, ships in play or left, what a ship costs, whether a step is over land or water, or which map it is. Its search can't move a ship, never chooses the pirate and doesn't know that a hidden tile may come up. So counting ships as routes is not enough, and inputs are added.

**What is built, all in `js/x/ck-ai.js`, and only used when `TRAINED_PAIR` holds a net:**
- 47 more inputs behind the 237 of C&K (`featsP`): the things listed above, for this seat and the three others nearest to winning. They stand at the end, so the live net continues from where it is: `tools/x/pair-pad.cjs` gives it 0 for the new ones. Measured: the padded net judges 420 of 420 positions exactly as today.
- The search gets ship moves, the pirate (after a 7 and by a knight), free roads or ships, gold picks, hidden tiles (the mean over what they may be) and the start towns, all judged by the pair's net. A clock of 0.9 s per move for a very slow phone.
- `js/x/sea-ai.js` and the C&K net are not touched. Without a pair net the answers are today's: 3,820 of 3,820 (laptop, seed 898).

**Today's Hard** in every bar = `tests/pair-ai-old.js` (ck-ai.js at 0165fca, frozen) with `js/x/sea-ai.js` behind it. Kit: `--x pair` in `tools/x/kits.cjs`: shores, desert, four, world, fog in turn, mixed tiles in half of the games.

## The plan and its cost (about 15 job-hours)
One game with 4 players takes about 7 s on the laptop, so 1,000 are about half a job-hour.
1. **Games:** 12,000 of today's Hard in every seat, 3 to 6 players, all five maps; now and then another move (5%) or a stroke of luck (5%). Seed 841, 3 jobs. About 6 job-hours.
2. **Training, from the padded C&K net:** `p1` = 6 rounds, step 0.0007, td 0.7. `p2` = 8 rounds, step 0.0015, td 0.3.
3. **Three candidates, never more:** A = p1, B = p2, C = p1 that leaves the end of its turn to Seafarers' computer as today (`REST=1`).
4. **Picking:** each against three of today's, seed 842, 1,440 games each. The highest share is picked, nothing else picks.
5. **The main bar**, then (only if passed) the release bars.

## Bars (fixed 01-01 07:02 local, before any of these games)
One new Hard, the other seats today's Hard; 95% intervals (Wilson); each read once, when complete.
| Bar | Seed, games | Result |
|---|---|---|
| Picking: A, B, C at 4 players | 842, 1,440 each | run 53148687063: A 37.4% (35.0–40.0), **B 37.9% (35.4–40.5)**, C 36.1% (33.7–38.6); 0 refused. **B is picked** (the three are not proven apart; the rule was the highest share) |
| **MAIN: the picked one, 4 players, all five maps: lower bound above 25%, and no map proven under 25%** | 843, 4,000 | **PASSED**, run 53172718047, read once 01-01 11:47: **37.1% (35.7–38.7)**, 1,486 of 4,000; shores 38.9 (35.6–42.3), desert 43.9 (40.5–47.3), four 36.3 (33.0–39.6), world 34.4 (31.2–37.7), fog 32.4 (29.2–35.7); 0 refused |

If it misses: stop. No second try, no more games, no other bar.

Release bars, only if the main bar is passed; a miss of any = not released:
| Bar | Seed, games | Result |
|---|---|---|
| 4 players once more: lower bound above 25%, no map proven under 25% | 851, 4,000 | **PASSED**, pair-r1, read 01-01 15:03: **35.4% (33.9–36.9)**, 1,416 of 4,000; shores 42.8 (39.4–46.2), desert 39.4 (36.0–42.8), four 33.1 (30.0–36.5), world 32.1 (29.0–35.4), fog 29.6 (26.6–32.9); 0 refused |
| 3 players (share 33.3%), 5 (20%), 6 (16.7%): lower bound above the share, no map proven under it | 853, 855, 856, 3,000 each | **5 players PASSED** (r1, 15:03): 30.1% (28.5–31.7), 902 of 3,000; lowest map fog 25.2 (21.9–28.8). **6 players PASSED** (r2, 15:03): 27.8% (26.2–29.4), 841 of 3,024; lowest map world 21.0 (17.9–24.4). **3 players PASSED** (r5, 16:03): 42.5% (40.7–44.3), 1,275 of 3,000; lowest maps desert and world 40.0 (36.2–44.0). 0 refused |
| trick bots, one against three new: no lower bound above 25% | spam 861, hater 862, hoard 863, pirate 864, gold 865, 3,000 each | **spam PASSED** (r2, 15:03): 24.4% (22.9–26.0), 734 of 3,008, 0 refused. **pirate PASSED** (r4, 16:08): 24.8% (23.3–26.4), 747 of 3,008. **gold PASSED** (r4): 24.6% (23.1–26.2), 740 of 3,008. **hater PASSED** (r3, 16:43): 23.6% (22.2–25.2), 711 of 3,008. **hoard PASSED** (r3): 3.4% (2.8–4.1), 103 of 3,008. 0 refused |
| refused moves | all of the above: 0 | **PASSED**: 0 in all nine |
| WebKit at 393 px, 4 and 6 players, all maps: p95 of a move under 1.5 s | laptop, 01-01, `tools/x/pair-speed.mjs` | **passed**: 132 ms (longest 916) and 92 ms (longest 622), 0 refused, 0 page errors |
| headless Chromium slowed 6 times, 4 and 6 players: p95 under 1.5 s | the same | **passed**: 587 ms (longest 1,265) and 639 ms (longest 1,970, a start town); a seat's whole turn p95 2.5 s, longest 12.7 s; 0 refused |
| nothing hidden read: the same answers when other hands, cards, decks and hidden tiles are changed | test | **passed** (01-01, `tests/x-pair-ai.test.js`, a net that uses every new input): 2,848 answers the same, 8,605 moves, 0 refused |
| Easy and Medium on the pair move for move as before; plain Seafarers, plain Cities & Knights and all other games move for move as before | tests | **passed** (01-01): the pair's Easy and Medium, and plain C&K, in `x-pair-ai.test.js` (7,915 moves with the pair's Hard without its net); plain Seafarers, the other expansions and the base game: no line of their computers is changed, and all 665 unit tests pass with the net embedded (88185a7) |

Seeds: 841 to 865 were in no config, log or `ck-run` branch before (searched 01-01). Rehearsals: 890 to 899, never counted.

## Runs
- `ck-run/pair-g0`, 53148687063 (commit 4078f0c): 12,000 games, 1,260,946 positions, 0 broken, 0 refused; nets p1, p2; the picking arena. About 8.5 job-hours. Nets and games are kept there until 01-31.

- `ck-run/pair-main`, 53172718047 (commit adc00ca): the main bar, about 2.7 job-hours.
- The release bars are `tools/x/pair-gate.json`, sent in five runs of at most 4 jobs by `tools/x/pair-gate.cjs`. They need about 20 job-hours, more than the 15 planned for everything: the plan had not counted them properly. The bars stay as fixed. "gold" has no meaning of its own here (no gold cards in this game): that bot makes card offers like "spam", so it is a second sample of spam.

- **Speed next to today's Hard** (not a bar; asked for by the lead on 01-01): `slow.mjs`, Chromium slowed 6 times on the laptop, one game per map, board seed 4711 on both sides (the games differ, as the computers do).

  | | p95 of a move | longest move | longest turn | turns over 5 s |
  |---|---|---|---|---|
  | new, 4 players | 674 ms | 1.6 s | 10.2 s (world, 16 moves) | 18 of 1,226 (1.5%) |
  | today's, 4 | 290 ms | 4.7 s | 11.9 s (shores, 9 moves) | 2 of 1,181 (0.2%) |
  | new, 6 | 527 ms | 2.1 s | 11.9 s (world, 16 moves) | 27 of 2,068 (1.3%) |
  | today's, 6 | 368 ms | 1.3 s | 7.2 s (four, 11 moves) | 7 of 2,202 (0.3%) |

  The 12.7 s of the first measurement was 6 players on world.
- Merge with main 8dcbefe (d920b15, 0270576): ck 12, list.js 24, also in index.html and tracker.html. The embedded net equals p2.json (0 of 40,641 weights differ). `tools/x/pair-replay.cjs`: 10 games, 8,486 moves, fingerprint 20b1bef43efa8ec5 before and after. Units 678 of 678 (run 53190959771); page tests of Seafarers, C&K and the pair at 393 and 1280 px passed (run 53188610536, before the tracker.html line). Runs pair-r2 to pair-r5 start from the merged commit; no file of the computers in this game differs from 88185a7.

## Rehearsals (small, never counted as strength)
- Laptop, seed 899, 20 games each, no training yet: today's against itself 5 of 20, the padded net with the new search 10 of 20, 0 refused, 19 ms a move, longest 0.4 s. The code runs; 20 games say nothing about strength.
