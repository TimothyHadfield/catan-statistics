# Master at 5 and 6 players: plan (UNFINISHED, stopped 2027-01-02 for a chat reset)

## Where it stands
- **Steps 1 and 2 of the brief are done; step 3 (this plan) is only a skeleton.** No GitHub run was started, nothing is on main or the site, no counted game was played.
- **Answer to the cheap question: yes, the 4-player network carries over.** v5.2's weights (net A, run 52916520136, sha256 1a945372...f64c) were widened from 611,952 to 612,976 weights, nothing learned.

Built on branch `big-seats`; the live files in js/own are unchanged:

| File | What |
|---|---|
| `js/own/big-encode.js` | own-encode.js widened: seats 5 and 6 as owners (the old file counts owners modulo 4, so seat 5 looked like "me"), the building phase with its moves, 24-card bank, 34-card deck |
| `tools/own/big-load.js` | loads own-net / own-player / own-deep a second time with that encoder and room for 128 tokens (node only) |
| `tools/own/big-widen.py`, `tools/own/model.py` | net.pt to widened .pt and .bin; model.py takes its sizes from the schema and the number of seats from the row |
| `tools/own/big-net.js` | `--same`, `--make`, `--agree`, `--try` |
| `tools/own/big-clock.js` | tables a look at 4, 5, 6 players under 15 s and 22.5 s. **Written, never run to the end** |
| `tests/own-big.test.js` | 5 tests |

Measured 2027-01-02 on the laptop:
- 4 players, widened against v5.2: 2,000 of 2,000 positions equal to the last bit. With a planted fault (wood read as brick): 1,306 equal, 14 other picks, test fails.
- PyTorch against JavaScript, 600 positions each: largest difference 0.00006 at 5, 0.00005 at 6 (bar 0.0001). With model.py's planted fault: 22.7 and 15.7, fails.
- `own-big.test.js`: 5 of 5 pass. Faults seat, phase, base, peek, moves each failed the test meant for them.

**NOT verified:**
- `tests/own-train.py` and `tests/own.test.js` after the change to model.py. own-train.py was still running after 8 minutes when stopped; not known if it is just slow or if the change broke or slowed it. Run both first, and compare own-train.py's time with the unchanged model.py.
- How strong the widened network is at 5 and 6 without training. Its new switches are only copies of old ones.
- Milliseconds a question at 116-117 tokens, questions a made-up table, tables a look under 22.5 s.
- The widened weights are not in the repo. They lay in a scratchpad; remake them with the commands at the top of big-widen.py from net A's net.pt.

## Decided
- Seats get new codes after the old ones, so old weights keep their meaning. The live 4-player path stays untouched; own-net.js and the others get settings only at ship time.
- Free seeds for counted games: 5240-5299. Training boards: from 40,000,000. (Searched 2027-01-02 in the worktrees' docs and workflows, main's docs and the queue.) 5129 is for rehearsals only, never counted.
- Leaning, not decided: start from the widened weights, learn first from br2b's games (GS can't play 5-6), then from look-ahead labels, then Master on top with the 22.5 s clock. To weigh against it: labels and self-play without br2b; training from nothing on br2b games.

## Exact next step
1. Settle the two old test suites above.
2. Run `node tools/own/big-clock.js WIDE.bin 4 5129 2`, then `node tools/own/big-net.js --try 6 WIDE.bin 180 5129` and the same with 5 (rehearsals; br2b has 64.2% against 5 Hards at 6, 66.4% against 4 at 5; even is 16.7% and 20%). Note battery and load.
3. Finish this plan: 2-3 ways and the chosen one, steps with job-hours, the pilot with its kill rule, bars with seeds and game counts, stop rules, how it could be wrong, the total. No price or bar is set yet.
4. An auditor reads it. Only then any run.

## Limits of the brief
- Tim, 2027-01-02: "you said master won't come to 5-6 player games because of the time limit. Won't it just be like 1.5x longer each round with 6 players? I'm okay with that, I think that's not bad at all. Plus you don't want it going too fast so you know what's going on with the opponent's actions and whatnot."
- A wait is at most 22.5 s (the lead's reading: 1.5 x 15 s). No pause or animation is shortened to win time.
- Pilot first, at most 40 job-hours, able to kill the idea. Bars are written before any counted game.
- **No GitHub training or arena run before an auditor has read the plan.** Nothing goes to main or the site.
- Laptop: one heavy process, none while `wt/_slots/quiet.lock` exists, 4 GB free commit memory, headless only. Kit copies and `catan.bench.*` keys are not touched. Outside AI code or weights never go on the laptop. $0.

## Known facts to use
- Measured (big-look-plan.md, laptop busy and on battery): pauses alone in one wait, middle / 90% / longest: 8.7 / 11 / 11.5 s at 5, 11.6 / 15 / 15.8 s at 6. Looking ahead over br2b gets 0-0.4 tables a look where 8 are needed.
- Measured (catan-master, master-plan.md): **the live Master runs on v5.0's network, not v5.2's**; net A under the look-ahead gave no gain (-0.63, -1.62 to 0.35). So v5.0 (run 52555582770) is a candidate start too; its net.pt widens with the same tool (not done).
- Measured: GS teacher games 0.49M choices a job-hour; look-ahead labels about 6,000 a job-hour; 400,000 br2b round-1 games at 7-10 a second a process; br2b with its search about 9 s a game on the laptop.
- From reading the code: the page's fast kernel (own-fast.js, tools/look/fast.c) holds 80 tokens and only the 4-player board; data.js, train.py (286 moves) and games.js are fixed to 4 players. All need widening before training or shipping. look-clock.js needs a limit by number of seats: about 20.3 s thinking and 21.7 s hard for 22.5 s (reasoned).
