# Catan: progress

## START HERE
- 2026-12-31 (branch `new-game`, the manager merges it): **new-game screens**, Tim's asks. **Shuffle button** names what another deal really changes on this map with this many players, or "This map can't be shuffled" (disabled): `js/map-menu.js` deals 5 boards and compares them, nothing is listed by hand (`shuffleHTML()` in `js/app.js`; harbours an expansion draws itself come through its `ports(g)`). **Mixed board** stands beside that button (`at: 'board'`), on for whoever never chose; `off: false` keeps it out of maps where it means nothing. **Map menu:** Seafarers (also with Cities & Knights) → `#maps` = a picture card per map → its menu. Turned on by `maps: true` in `js/x/list.js` + `card` on the option (`docs/expansions/API.md`); players and points on a card come from the rules, the short notes are `NOTE` in `js/x/sea-ui.js`. Pictures are drawn once and kept (`mapPics`, `mapGrid`). `app.mapPick` = a map was just picked, so the menu offers Play even if a game is unfinished (that one is under it). Not used for Explorers & Pirates (maps nearly all face down, they look alike) or Traders & Barbarians (extras you combine, not maps). **On/off buttons** = `tog()` / `togRow()`: lit or crossed off, in the new-game box and Settings; the shared kits' own controls there are dressed the same by the page, kits unchanged (`chalHTML()` with the kit's `data-pf-chal`; `fxButtons()` after `FX.renderSettings`); still switches: at the table, the dots table, the Stats sheet, In-person. A test with `speed: 'test'` saved shows neither Normal nor Fast lit in Settings: that is the test, not the page. Checks: `tests/map-menu.test.js`, `node tests/ui.maps.mjs <url> [out] [393|small|1440|all] [shuffle,mixed,menu,onoff]`.
- 2026-12-31 (branch `in-person`, the manager merges it): **In-person like Online**, Tim's asks. **Back** (header arrow) only closes a box or the Edit screen, then goes to the menu; a separate **Undo** takes back every step it did before (whole-page snapshots, switches included: it is a record of a real game). **Options** are lit or crossed off (`Tog` in `tracker.html`, the look of `.tog` in editions.css), no switches. Laptop: the barbarian track with the locked robber is Online's own piece (`uis.ck.over()`), so Edit / ? / Finish moved to the board's upper left. The merchant has no tile in an In-person save, so he isn't drawn on the board. `tests/shared-versions.test.js`: every page asks for the same `?v=` of a shared file. Checks: `tests/ui.tracker-inperson.mjs` (`back`, `narrow` are new), `tests/ui.tracker-ck.mjs`.
- 2026-12-31 (branch `explain`, the manager merges it): **"What's new if you know Catan"** behind each expansion's "?" on the home cards. `js/explain.js` + `css/explain.css`: one sentence, 4 to 6 pictures with a short line, "Also different", and the old text unchanged under **Full rules**. Tabs for Traders & Barbarians (small rules, 5 scenarios), Explorers & Pirates (basics, missions) and the Seafarers + Cities & Knights mix. Costs and points come from the engine where it has them; **a rule change needs its line there too**, and `tests/explain.test.js` compares them. Pieces come from `uis.ck.draw`, `uis.tb.tiles`, `uis.ep.tiles`, so a redrawn knight changes here by itself. The base game's "?" and the settings sheet's "?" keep the plain text. Page check: `node tests/ui.explain.mjs <url> [out]`.
- 2026-12-31 (branch `ck-look`, the manager merges it): **Cities & Knights look and sounds**, Tim's asks; all drawings are our own, all in `js/x/ck-ui.js` and shared with In-person through `CatanEngine.X.uis.ck.draw`. **Knights** smaller, upright with a sword = awake, lying flat = asleep, crest shows strength 2 and 3; no odds number on a corner with a knight (`noTown`). **Barbarian track:** laptop = a piece in the sea's top right corner (`T.frame` = the board's outer box; it must stay inside that triangle), phone = the same track in the bar; the robber sits locked in its cell until the first attack and is not drawn on the board before it. **Merchant** = a man in a hat, coin and sack, his tile rimmed in the owner's colour. **Improve** = each player's own board: three columns, level 5 on top, building, price and what every level brings (`impRows`, `impRoof`, also in `tracker.html`). **Sounds:** `js/sound-queue.js` wraps `FX.play` for all of Online play: one at a time, the dice first, then by importance, late or unimportant ones dropped. `fx.js` is untouched. "Raiders" is now "Barbarians" everywhere a player reads it. Give new CSS classes of this file a `ck-` start: `.rd` once coloured the player cards. Checks: `tests/sound-queue.test.js`, `node tests/x-ck-look.mjs <url> [out] [sizes] [parts]` (header has the lists; `old` opens two saves of the first published version, `tests/data/ck-saves.json`).
- 2026-12-31 (branch `stats-view`, built on `table-layout`; the manager merges it): **Stats sheet in groups**, Tim's ask ("clean it up quite a lot ... easier to see and use"). Overview, Income, Trades, Losses, Building, Dice, Creative; one graph, one table; a tapped row is drawn and explained in one line. A number kept per turn = lines, a counter so far = bars. All rows live in `groupsOf()` in `js/stats.js`; new worked-out lines (cards per turn, share, lead, turns in the lead, ...) in `derive()`, and they are choices for the small graph too. Only a tapped row moves the small graph, opening a group doesn't. A game saved before turns were kept shows its counts, no graph, and leaves out rows that add up over turns. The sheet keeps one height and only the table scrolls; the open sheet stays current (`refresh()`). Commodities, gold, ships, knights on the board show in the expansions that have them. **Step 2 (what the game must still write down) is planned only: `docs/statistics-plan.md`.** Checks: `tests/stats-groups.test.js`, `node tests/ui.stats.mjs <url> [out] [game]`.
- 2026-12-31 (branch `table-layout`, the manager merges it): **table layout**, Tim's asks. **Small graph:** last 20 turns, Y range fits them, players' values under each other, greatest first, re-ordered only when a turn ends (`miniData()` in `js/stats.js`; the Stats sheet keeps the whole game). **Buttons:** Stats upper left (`#statsSlot`), Quit game / Leave upper right (`#quitSlot`), both in the top bar and only at a game's table; no Dice button anywhere: dice chart, dots table, hands and Card counting are in the Stats sheet (`#diceLive`; on the laptop only hands + Card counting, the rest is at the right). `.netbar` is now only a line of text (room code, benchmark count, expansion). **Back only leaves** (closes the box on top first); **Undo** (`#undoBtn`, `undoStep()`) takes the last step back, grey with nothing to undo, not shown online or in challenge / benchmark games; switches are no longer undone by anything. In-person's own Back is unchanged. **Laptop:** opponents' boxes at the bottom of the left column, graph above them, never over the board's own box (`livePlace()`). Phone top bar is 64 px at the table (48 elsewhere), the board keeps its size. Checks: `tests/livechart-steals.test.js`, `node tests/ui.livechart.mjs <url> [out]`, `node tests/ui.undo.mjs <url> [out]`.
- 2026-12-30 (app.js ?v=90, list.js ?v=11): **official expansion names** everywhere a player reads them; ids (`sea`, `ck`, `tb`, `ep`) unchanged; older notes and code comments still say Islands, Cities and Knights, Variants, Explorers. Names live in `js/x/list.js` (plain `&`, escape in HTML); In-person has its own copy in `tracker.html`. **Game records keep the first names** (`STORED` in `js/gamelog.js`), so nothing saved is rewritten and old and new games stay one group; app.js swaps in today's names when My stats is drawn (`shownRules`), because the shared kit prints the saved text. Checks: `tests/x-names.test.js`, `node tests/ui.names.mjs <url> [shotDir]`.
- 2026-12-30 (app.js ?v=87, net.js ?v=8): **online.js b68202f2** (`_online` 5aecb94) copied in unchanged. A seat change inside a refused save is kept (the computer has the seat within about 5 s of saves working again; it took about 2 minutes), and a save that gets no answer for 15-20 s is said to the host. The kit now also sends the failed-save words once as an "error": `N.on('error')` in `hookNet()` skips it while `sayUnsaved()` is saying the same, or it shows twice and fades. `js/standin.js` ?v=2 (same file in Ticket to Ride and Skull King): "X left" lines waiting behind another message are all said, except about a player who came back. Checks: `node tests/unsaved.ui.mjs`, `tests/standin.test.js`.
- 2026-12-30 (app.js ?v=85, net.js ?v=7): **somebody leaves an online game → "Ben left. A Hard computer is playing now."** (Tim's words; computer as strong as the player who left, Medium by default). `js/standin.js` is the same file in Catan, Ticket to Ride and Skull King (its header has the 4 steps; change it in all three). Level = the strongest computer they win their even share against over 10+ games, the rule of the "Vs each level" table, games with help included. It travels as `lv` on a player's first move and lives in the host's `state.lv`; nothing else is sent, no kit or rules change. Leaving before a first move or an old page = Medium. Computers run on the host's page at once, so Expert plays, and is called, Hard. Test: `tests/standin.test.js`.
- 2026-12-30: **Find players** beside Join in the Online section (the kit's `findPlayers()`, in `js/net.js`; "Make a room and wait" makes seat 2 an Online friend if no seat is, then presses Make room). A **failed online save is said again** in the toast until a save gets through (`sayUnsaved()` in `js/app.js` reads `snap.problem`; this went missing 11-29 with the online.js re-copy; being offline, a lost room and a friend's own trouble are left out). Check: `node tests/unsaved.ui.mjs [shotDir]`.
- 2026-12-30: **profile kit 2.4.3** copied in unchanged (the phone's Back closes My stats; on the kit's leave box it means Keep playing) and **blue/orange buttons stay readable when pointed at or just tapped** (contrast was 1.2; a new filled button class needs its own hover rule). Checks: `node tests/ui.back.mjs [shotDir]`, `node tests/ui.hover.mjs` (both serve themselves, `SITE_ROOT=` tests another copy). style.css is also loaded by tracker.html and speed.html: bump `?v=` there too.
Last updated 2026-12-04. Read: (1) this file, (2) `CLAUDE.md` (file map, tests, traps), (3) the last entry of `chat.md`.
- Full pre-2026-12-04 notes (every old decision with details, old status rows, version history): `docs/archive/progress-2026-12-04.md`. Look there before touching In-person play, weights/Mine/Advisor maths, the finale, or the fit pass.
- Hard computer: `docs/ai-strength.md`. Win odds: `docs/win-odds-plan.md`.
- **Expert computer plan (2026-12-15, NOTHING BUILT, waiting for Tim's go on phases 0–1):** `docs/expert-computer-plan.md` (card counting + sampled-world search, then value net + self-play league on GitHub Actions, trading last).
- **Expert v5.1 also plays the Open table with 4 players (2026-12-31, live, 84749ae, app.js ?v=88, own files ?v=3):** 26.07% (25.40-26.76) vs 3 v5.0 there; v5.0 won 38.0% vs 3 v4.2. It never learned asks: `js/ai.js` `trading` turns them into plain offers for it. 13 points and No trades missed their gate against Hard and stay v4.2's, like Ask or offer and Open with 3 players (not measured). Rule: `covers` in `js/own/own-expert.js`. Table: `docs/ai-strength.md`; plan and page check (`tools/own/open-page.mjs`): branch `own-wide`, `docs/own-wide-plan.md`.
- **Expert v5.1 (2026-12-30, live, merge 7760f6b, app.js ?v=86):** v5.0's network, now also offering when somebody else has 8 points; 26.5% vs 3 v5.0. v5.0 stays playable for a benchmark series started against it. Its yardstick and skill-level numbers are on the site. Gates and runs: `docs/late-offers.md`; table: `docs/ai-strength.md` v5.1.
- **Expert v5.0 (2026-12-30, name chosen by Tim):** our own network (`js/own/`, weights `js/nets/expert-net-w-v5.0.js`), in the same worker. Plays 3-4 players / 10 points / Standard trading / base game; v4.2 plays all the rest and any move v5.0 can't give (counted, 0 in every test). 36.4% vs 3 v4.2, 64.9% vs 3 Hard (v4.2: 65.7%). Table: `docs/ai-strength.md` v5.0. Tests: `tests/own-expert.test.js`, `tests/ui.own-expert.mjs`, arena through the page's worker = `tests/site-expert.js`. `expert.js`'s `VERSION` stays v4.2. The page's worker URL is in `js/app.js` AND `speed.html`. v5.0's notes live in `catan.own` (last 4 games; safe to lose). New own weights: `tools/own-weights.js`, a new version name, add it next to v5.0 so the Benchmark series stay apart. The Benchmark lists v4.2 and v5.0 (same 20 deals); older series still show.
- **Expert v4.2 (2026-12-27):** v4.1 + an opening net; 28.0% vs 3 v4.1 (`docs/ai-strength.md` v4.2).
- **Expert v4.1 (2026-12-26):** v4.0's search with a net trained on; 26.1% vs 3 v4.0 at 10 points, 57-61% at 8 and 13 points (`docs/ai-strength.md` v4.1).
- **Expert v4.0 (2026-12-24):** real look-ahead; 40.3% vs 3 v3.15, 70.0% vs 3 Hard (`docs/ai-strength.md` v4.0, `docs/expert-v4-plan.md` for what's next: phases 2-4, authorized by Tim 12-23). Kept v3.x versions play through the `v3` switch in `KEPT`. **Keep `ai.js?v=5.x`** (5.2 now): Hard's benchmark tag is the whole number (`hard@5`). After any search edit: `tools/speed-check.js` + full suite (`tests/*.test.*`, 169).
- Older version list (stale, read index.html instead): style v37, stats.css v1, profile.css/js v1, gamelog v1, engine v10, ai v5, board-art v6, stats.js v1, app v47; tracker iframe `tracker.html?v=15`. Bump the `?v=` of any file you change.
- Live at c71be44 (live-check confirmed 2026-12-03). Tree clean.

## Phase 3 handoff (for a fresh builder)
Written 2026-12-21 by the phase-3 builder before a chat reset. Branch `expert-phase3`, worktree
`C:/Users/timha/AppData/Local/Temp/claude/wt/catan-phase3`; spare run worktree `C:/Users/timha/AppData/Local/Temp/claude/wt/catan-p3run`
(detached; `tools/phase3/arun.ps1` checks branches out there, nothing else should). Results so far: `docs/ai-strength.md` §4e
(one section per version) and "Phase 3 results" in `docs/expert-computer-plan.md`; reports in `docs/strength/`.
- **PHASE 3 IS CLOSED (2026-12-22): nothing is running.** Shipped v3.4 to v3.15; v3.15 (net run i17, commit 1432b85) and its yardstick
  (7623c60, run 50926025067) are merged to main. Next step = the lead picks one of the next-lever options below.
- **Temp branches cleaned up (2026-12-22):** 182 of phase 3's own deleted on GitHub (+ their local copies) after checking the results are
  saved: all 164 arena reports are in `docs/strength/`, every net config in `docs/strength/net-run-configs.json`. Kept: `net-run/i17`
  (config for a next round) and the local-only `bench-run/expert-v3.3` (no v3.3 yardstick file is committed). The Actions runs stay, so
  `ares.ps1` and `jobhours.ps1` should still find them by branch name. **Expiry:** the league data a new net round trains on (`netdata-*` artifacts) expires
  from 2027-03-15; unshipped nets are only in p3work (a Temp folder) and those artifacts.
- **Work folder (outside git, survives resets):** `C:/Users/timha/AppData/Local/Temp/claude/p3work` (`$env:P3WORK` overrides):
  `nets/<name>-w.js` (every candidate net; knob `w<name>`), `ar/<run>/arena-report.json` (downloaded results), `i14`..`i17/net-<variant>/`
  (each net run's download: `-w.js`, `-check.json`, `.json` training report). Never commit a `nets/` folder.
  The v3.15 candidate is also committed at `tools/phase3/candidates/i17e32q2-*`.
- **v3.15 details (2026-12-21):** net = **i17e32q2** (round 17, standard size). Head-to-head vs 3 v3.14: 26.0% + 26.0% =
  **2,079/8,000 = 26.0% (25.03-26.95)**, a bare pass. Twin i17e32h256 (2x wider): 2,080/8,000, a tie, not taken.
  **All 7 strength gates passed (measured 12-21, runs p4-g315-*):** 4p 54.0%, 3p 56.0%, real table 12.8%, spammer 9.8%, hater 11.3%,
  hoarder 2.1%, friendly 55.9%. Main's menu redesign (a90242c) is merged into this branch; `ship.js` now also bumps `app.js?v=`.
  `tests/ui.expert.mjs`: ALL PASS on a quieter laptop, WebKit 393 px p95 75 ms. (First run at 100% laptop load: p95 242 ms but one move hit
  the 6 s worker timeout and Hard played it; a very slow phone could see the same. Rerun this script only when the laptop is quiet.)
- **NET LOOP STOPPED (2026-12-21).** v3.15 vs 3 v3.10 (run `p4-v315-vs-v310`, 50918588473): **1,053/4,000 = 26.3% (24.98-27.71)**, below
  the 27% rule. *Reasoned:* if the five measured steps v3.11-v3.15 (+1.0 to +1.7 points each) stacked, this would be ~31.7%, far
  outside the interval; so five rounds bought at most ~2.7 points together, maybe none. Job-hours 195.4 over 198 runs (measured).
  Start no round (i18 steps below are kept for reference only) without a new go from the lead.
- **Next-lever options (nothing started; the order is the builder's suggestion):**
  1. **Deeper search shape: two-turn look-ahead** with branched dice, in the same worker. The search now stops after one cheap turn each,
     and more of the same (budget 64) gained nothing, but p95 is far under the 1.5 s bar, so there is time for a deeper line. No training
     cost; gates only. Test first as a knob vs 3 v3.15 AND vs 3 v3.10.
  2. **Opponent modelling for trades:** learn from this game's offers and refusals who needs what; the trading brain (v3.3) was the last
     big jump vs Hard (46.5% -> 51.9%). Bots may not trade like people, so the gain vs humans stays unknown.
  3. **Different training signal:** more weight on search values, or targets from a stronger (deeper) search. Costs net rounds and
     looks weak alone (mix 0.1 / 0.3 were no better); makes most sense after 1.
  - For any new round, gate against an older fixed version too (e.g. 3 v3.10), not only the previous one: that is what hid the plateau.
- **v3.10 check, how it was launched (for Tim's question "is +1 point per version real?"):**
  `tools/phase3/arun.ps1 -Name p4-v315-vs-v310 -Games 4000 -Jobs 3 -Seed 11 -Table 'js/expert.js:expert:b32/wi17e32q2,js/expert.js:expert:b32/wi11e32*3' -Nets 'i17e32q2,i11e32'`
  (i11e32 = v3.10's net, byte-identical to `js/nets/expert-net-w-v3.10.js`). **Rule (lead, final):** >= 27% = the gains stack, keep
  looping within the extended budget; below 27% = self-play gains are not stacking, stop the net loop (see Counters). Report the number with its interval to the lead either way.
- **Collect a result:** `tools/phase3/ares.ps1 <run names>` (prints win% (95% interval), games, wins, per-seat; downloads to p3work/ar).
  Wait on runs: `tools/phase3/wwait.ps1 <names>` with run_in_background (retries network errors). Net/bench runs:
  `gh run view <id> -R TimothyHadfield/catan-statistics --json status,conclusion` in a retry loop.
- **Pass bars (all must hold):** head-to-head vs 3 previous version, 4,000 games, lower bound > 25% (if near 25%, a seed-2 wave
  of 4,000 and judge the 8,000; Wilson 95%); vs 3 frozen Hard 4p and 3p "not worse" than the previous version (intervals overlap
  or better; ~53-55% / ~55-57%); real table (Hard vs 3 Expert) upper bound < 25% (~12-13%); exploiters below their baselines
  (spammer 23.2, hater 23.4, hoarder 6.3; ~8-10 / 11-14 / 2-3%); friendly robber ~50-55%; WebKit 393 px p95 <= 1.5 s; all tests.
- **Ship steps (weights-only version), in the worktree:** `git fetch; git merge origin/main`; copy
  `p3work/i17/net-e32q2/net-e32q2-w.js` -> `js/expert-net-w.js` and `net-e32q2-check.json` -> `tests/expert-net-check.json`, the
  `.json` -> `docs/strength/net-v3.15-train.json`; `node tools/phase3/ship.js 3.14 3.15 i17` (VERSION + comment, cache bumps in
  app.js / expert-worker.js / speed.html / index.html, bench.js?v, frozen-test tag, `'v3.15': []` in KEPT);
  `node tools/expert-versions.js` (weights file + recorded moves); full suite `node --test (Get-ChildItem tests/*.test.js).FullName`;
  serve + `node tests/ui.expert.mjs http://127.0.0.1:<port>/ <out>` and `node tests/ui.bench-versions.mjs <url> <out>` (both ALL PASS);
  docs: a `### v3.15` section in `docs/ai-strength.md` (copy v3.14's table) + one sentence in "Phase 3 results"; copy each report
  `p3work/ar/<run>/arena-report.json` to `docs/strength/2026-12-<dd>-<name>.json` (names as v3.14's); commit with explicit paths
  (message file, no BOM, ending `Co-Authored-By: Claude Opus 5.6 <noreply@anthropic.com>`), push expert-phase3, report the id.
- **Yardstick (own commit):** in catan-p3run: `git checkout -q -B bench-run/expert-v3.15 <ship commit>`, write
  `.github/bench-run.json` `{"level":"expert-v3.15","games":300,"deals":"1-20","jobs":3}`, commit, push; when done
  `gh run download <id> -R TimothyHadfield/catan-statistics -n bench-data -D <dir>`, copy `out/bench-data-expert-v3.15.js` to `js/`,
  add `<script src="js/bench-data-expert-v3.15.js?v=1"></script>` after v3.14's in index.html, run `tests/bench-levels.test.js` +
  phone-view (`--do "click:text=Stats" --do "click:text=Benchmark" --do "click:text=Expert v3.15"`), commit, push, `git push origin --delete bench-run/expert-v3.15`.
- **Next round (i18):** in catan-p3run, `git checkout -q -B net-run/i18 <latest ship commit>`; `.github/net-run.json` = i17's
  (`git show origin/net-run/i17:.github/net-run.json`) with seed 8801, the older-net league entry `wi16e32q2@6` (previous version's net;
  copy `p3work/nets/i16e32q2-w.js` + `i2q3-w.js` into the branch's `nets/`), and `,50828386909` (i17's run id) appended to `dataRun`.
  Variants e32q2 (`--rep 2 --qmix 0.2 --lr 1e-3`) and, optional, e32h256 (`... --h1 256`, ~3.8 h train). Push; when done download
  `net-<variant>` artifacts into p3work/i18, copy each `-w.js` to `p3work/nets/i18<variant>-w.js`, screen vs 3 current version
  (`arun.ps1 -Name p4-i18e32q2-h2h -Games 4000 -Jobs 3 -Table 'js/expert.js:expert:b32/wi18e32q2,js/expert.js:expert:b32*3' -Nets i18e32q2`).
- **Counters:** no-gain counter **0 of 3** (i12 was the last no-gain round; i13-i17 all passed). Stop rule: 3 no-gain rounds in a row
  or ~150 job-hours. **Job-hours: 195.4 over 198 runs (measured 2026-12-21, `tools/phase3/jobhours.ps1`; counts arena-run/p3-*,
  p4-*, net-run/i*, bench-run/expert-v3.*), i.e. past the ~150 budget.** **Lead decision (2026-12-21):** finish the v3.15 gates and
  the v3.10 check; ship v3.15 (+ yardstick) if its gates pass. Then: **v3.10 check >= 27%** -> budget extended by 50 job-hours (cap
  ~245, recount with jobhours.ps1 before each round) and the rounds continue (i18 ...); **below 27%** -> stop the net loop, write the
  next-lever options (below) with the v3.10 number into this section and into "Phase 3 results", report to the lead, start nothing new.
- **Levers already tried:** search budget 64 vs 32 = 25.3% (no gain); 2x wider net = ties (i16, i17); qmix 0.1 / 0.3, lr 7e-4,
  40 epochs, 30k-game rounds: no better than the standard round. Next levers if gains stop stacking: a different training signal
  (more weight on search values / longer games), opponent modelling for trades, or a deeper search shape (two-turn look-ahead).
- **Traps:** PowerShell variable names ignore case (`$w`/`$W`, `$r`/`$R` are one variable: it broke a copy and a count here);
  gh watchers die on network drops (use wwait.ps1 / retry loops; "no run" from ares can be a network error); keep
  <= 6 Actions jobs at once (TtR shares the account); robber-hater tables need `-Target 1`; give net-run train jobs the 300-min
  timeout (`.github/workflows/net.yml`); start/stop a local `python -m http.server` inside the same command; don't edit bench.js
  except the KEPT line; Easy/Medium/Hard and the kit files are off limits; delete temp branches (arena-run/*, net-run/*, bench-run/*)
  at the end of the phase.

## Goal right now
Catan is a playable base game vs computer, 3–6 players, with online rooms and an In-person tracker tab. Nothing open from Tim; 2026-12-03 he asked for a long list of play-screen additions (hand count, stats, pieces left, trade picture, bank, easy trade, wants/auto/block, laptop hand size, fold side boxes): all built and live.

## Status
| Area | State |
|---|---|
| Play vs computer 3–4p (random + beginner board), 5–6p (30-tile board, extra build step) | Live since 2026-10-27 / 10-28 |
| House rules (Settings, all off): friendly robber, balanced board, points 8–13, **Spread resources** (no 3+ same-resource group, `rules.spread`, 2026-12-03) | Live |
| **Card counting** (2026-12-30) | Tim: "tracking where everything is that's confirmed (stealing complicates it) so that you have an advantage". `js/card-count.js` (pure, `window.CatanCount`): reads one seat's view only, keeps every hand the table could hold ("worlds"), confirmed = the same in all of them; falls back to bounds (more mystery, never a false confirmed) when there are too many, the log has a gap or it meets an unknown log kind. Uses offers, answers to an ask and a yes as proof, never a "no" (it can be automatic). **A new engine log kind that moves cards must be added to `bankMoves` + `play` there**; one that moves none to `QUIET`. Page: `S.count` (off by default), `cc*` functions in app.js, notes saved in `catan.count` (last 8 games). Treated like Advisor: "Allowed" chip, off in challenge/benchmark games and in every expansion, `help` in the game log. On a small phone the board gives up the row's height (`body.cc-on`). Tests: `card-count.test.js`, `ui.cardcount.mjs`, bigger runs `node tests/card-count-kit.cjs 150 4 "easy,medium,hard" 2000`. Measured: about 500 games, 0 violations; 90-94% of opponents' cards confirmed. |
| **Trading house rule** (2026-12-30) | Tim: "you can offer a specific trade, or you can just ask for a specific combination ... and the other players can offer what they'd want in return". `st.rules.trade`: absent = Standard (never written, so old games and benchmarks stay byte-identical), `'none'`, `'ask'` (3 a turn, each an offer or an ask), `'open'` (the same, no limit). An ask is `{t:'ask', get}` → `st.offer` with `stage:'ask'`, `ask:1`, `want[]`; answer `{t:'answer', want}` or `{yes:false}`; a seat that can't give is passed at once and looks like any other pass. Log kinds `ask`, `answer`; a trade made is the usual `deal`. Computers: `AI.trading` in `js/ai.js` (Medium 1 trade action a turn, Hard and Expert 2, Easy only answers). Tests: `tests/trade-rule.test.js` (`SIM=30` for a quick run), `tests/ui.trade-rule.mjs`, `TRADE=ask node tests/ui.online.mjs`. How strong the computers are at asks has not been measured |
| Hard computer rebuilt 2026-12-01 (value function) | vs old Hard: 4p 45.9 % (fair 25), 3p 52.2 % (fair 33). `docs/ai-strength.md` |
| Online rooms (`_online` v2), `ONLINE=true` | ~507 writes / 1,120 reads per 4p game; 5–6p cost not measured |
| In-person play (`tracker.html`) | Live; harbours one-tap, cities, roll take-back, Odds switch, Advisor rings, colours/names, win odds, Past games |
| In-person **Cities and Knights** (switch on the start screen, off by default) | Built 2026-12-29 on branch `table-ck`: 3 taps a roll (yellow, red, event), who takes and draws, raiders, knights, walls, tracks, points of 13; no Mine, Advisor or win chance (trained on the base game) |
| Odds / Weighted / Mine / Advisor, dots table, dice chart (tap to enlarge), Allowed helpers per game | Live |
| **Stats sheet + time charts** (Stats button in the top bar and in the end heading; the dice part is in it too) | Live 2026-12-03 (`js/stats.js`, engine `st.stats`/`st.hist`) |
| **2026-12-03 play-screen additions** | Hand count box (red at 8+); 5–6p re-deal; road length (laptop opponent cards, your points box, Dice-sheet hands list); pieces left on build buttons (✕ none at 0); trade offer as a picture + swap animation on Accept; Bank row (cards + dev cards left); laptop side boxes fold (– / ▸, `catan.sideMin`) and the other box takes the room; opponent cards condensed (column scrolls, never under the board) |
| **Easy trade** (Settings, off) | ⇄ (badge = offers left) and 4:1 buttons beside your cards: tap give → for → tap get → offer/trade |
| **Trade wants / auto / block** | ★ pick wanted kinds; **auto** button (= Settings Auto-preference) wants what you lack for a still-buildable cost; ⊘ on each opponent blocks their offers. Non-matching offers auto-declined, retried every 1.3 s so the game never waits. Memory only, per game |
| End view (2026-12-09) | Tim: "Once a game finishes, the user wants to be able to see how everything went ... if any mistakes were made or just have a picture of the board". Board was already uncovered at the end (panel below it); added the table-log line (`[data-feed]`, last 30 plays) to the end panel, as during play. `node tests/ui.endview.mjs <url> [out]` (serve first; WebKit 393 + 1280) failed on the old live build (no log button), passes now |
| **Challenge games + game log** (2026-12-14, v2.2) | My stats button (header, shared kit `_profile` 2.0, `elo: false`), switch on top of the New game panel (off by default). A challenge game has no undo, Weighted, Mine or Advisor; quitting = loss. `js/gamelog.js` (pure) writes players, turn order, levels, rules, points, turns + dice luck (cards from dice / expected, kept in `st.lk` after every move), cards collected, blocked, robbed, towns, cities, road, dev cards, knights, trades. Online rooms are logged too (slot `online`, no luck number); **not run on real Firestore**. Tests: `tests/gamelog.test.js`, `node tests/ui.challenge.mjs <url> [shots]`. In-person games are not in this log (they have Past games). |
| **Main menu redesign** (2026-12-21) | Tim 12-20: "I really don't like the catan main menu right now"; go 12-21. The board about to be dealt (or the game left open) lies on the table (`boardPic()`, a still copy with its own `mn-` ids), a gold **Play / Continue** starts at once with the last setup, **Change** opens the setup box (with a benchmark to go on with it reads "vs computer"), then Online · In-person · Stats. Settings = header gear (menu only); Benchmark = button on the Stats page. Model for the shared menu of the other games. Picks Tim hasn't confirmed: gold button, "Change", "Stats", dice icon for In-person. `node tests/ui.menu.mjs <url> [out]` |
| Laptop hand | `#mine` spans board + panel columns bottom-right, cards 62×82 (64 tall ≤700 px height), `fitHand()` keeps it 14 px clear of the hex frame |
| **By skill level + Card efficiency** (2026-12-28) | Tim: "a graph that has x axis as skill level and y axis as all these data points"; "a new metric that basically is just card efficiency". 27 small charts on the Stats page (`js/skill.js`), data from Actions (`skill.yml`, 2,000 games per level vs three Hard); Card efficiency in the stats sheet and end panel (engine `spent`). How to add an Expert: CLAUDE.md |
| **Live chart spot** (2026-12-18) | Tim: "just the empty space above the opponents boards that is a nice square-like space". Laptop: `livePlace()` in app.js puts `#liveChart` (absolute in `#playView`, `.lc-side`) in the room above the first opponent box (since 2026-12-31 the boxes stand at the bottom, so it is bigger: see START HERE); under 80 px it falls back to the top bar. Phone keeps it in the top bar (no square room there). `node tests/ui.livechart.mjs <url> [out]`: 4 laptop sizes × 3/4/6p + phone, On/Off nothing moves |

## Authorized next steps
- None open. (2026-10-27 online on; 2026-10-28 wave 3: both done.)

## Standing instructions
- Tim (2026-10-27): "I want to make our boardgames the best in every single metric we can." Online: "talk to me before you're going to set something up that requires anything more than the firebase system we already have set up or takes up a large portion of our free plan."
- Tim (2026-10-28): "Just make the games better." Base rules stay the default; variants only behind options. Original art. **Expansion names are the official ones** (Tim 2026-12-30: "we should make the expansion names their official names"): Seafarers, Cities & Knights, Traders & Barbarians, Explorers & Pirates. This replaces the old "generic names (no Seafarers/extension trademarks)" rule.
- Keep the tracker as its own tab (Tim uses it at real tables).
- Tim (2026-11-24): "The two sections should be online play and in-person play"; odds numbers "should be a lever ... and they should never cover the little port simbles"; "a universal back button in the top left"; "Make it very similar to in-person play. The two designs should be virtually the same, but the in-person you touch the specific things manually."
- Tim (2026-11-24): "for online play, don't remove the probability tiles when you're supposed to build a road, always make them available if the user wants them".
- Tim (2026-12-03): laptop hand "You can bleed over into the "board area" without getting too close to the actual board".

## Traps
- **online.js cache stamp:** every import of `js/online.js` uses `?v=f6b7aa0c` (`_online` c9fdee1, 2026-12-30: 2-digit room codes; `leave()` sends no "left" event, so `leaveRoom()` resets the screen itself). After a re-copy: new stamp from `node ../_online/tools/stamp.mjs`, bump the importer's `?v=` (and pwa.js `data-version`), then `node ../_online/tools/stamp.mjs --check .` must say OK.
- **Wide letters:** GitHub's runner draws `system-ui` as DejaVu Sans, wider than Segoe or the iPhone's, so a page test can fail only there. To see it on the laptop, serve the folder with `system-ui` replaced by `Verdana` in the css (same widths to the pixel, 12-31).
- **Geometry is per board:** engine/ai use `E.geo(st)`, app calls `useGeo()` before drawing. A stray `G.` breaks 5–6p silently.
- **Views have hand counts (numbers), not arrays:** `sum()` accepts both.
- **Dark selects:** seat / Points-to-win `<select>`s draw their own look (iPhone shows a white native box otherwise).
- PowerShell drops empty-string args: ui-check takes `all` instead of an empty "only".
- **Test account:** `claude-test-catan@example.com`, password in gitignored `test-account.local.txt`. `node tests/ui.account-roundtrip.mjs http://127.0.0.1:<port>/tracker.html` writes one real game doc per run.
- `_online` `npm test` sometimes fails `online.test.mjs old` with emulator RESOURCE_EXHAUSTED (flaky).
- **Corner odds in tests:** low corners show `[data-low]` dots, not `[data-sum]`; blocked corners `[data-blocked]`.
- Win-odds model is generated (`tools/winodds-sim.js` → `tools/winodds-fit.js`); never hand-edit `js/winodds-model.js`.
- **In-person saves:** harbour = two `ports` entries `{vertex,type,mate}` (old saves paired by `TrackerBoard.pairPorts`); city = `{vertex,player,city:true}`.
- **tracker.html loads css/style.css:** prefix new In-person classes `ip-`.
- Headless taps on coast edges / harbour circles: tap by position (`page.mouse.click`).
- **Header ◀ on In-person** talks to the iframe by postMessage (`catanTracker`): `canBack` on = something is open that Back closes (a box, the Edit screen); off = it goes to the menu. Undo is the page's own button.
- **Builders left stray edits in the MAIN checkout** (3 times by 2026-12-03): check `git status` before merging.
- **Auto-decline:** `autoDecline(c)` must run first in `renderMain`, before any tab check, and keep retrying (key + time) while `st.offer` still waits on you; a one-shot send gets dropped (online send in flight, other tab open).
- **WebKit flex sizing:** a max-content container sizes from content, not flex-basis: hand cards need an explicit `width` (`.rc { width:62px; flex:0 1 auto }`).
- **CSS transitions on re-rendered nodes don't animate:** the trade swap uses `element.animate`.
- Don't put a `//` comment mid-expression in app.js templates (it once commented out a button and broke the module). Check syntax with `node --check` on a `.mjs` copy.
- Port 8793 may be Tim's dashboard: serve Catan on another high port.
- See `CLAUDE.md` Traps (online cost, log `n` field, kit copies byte-identical, `git commit -F` in PowerShell).

## Decisions
(Older ones, 2026-10-27 → 2026-11-30, with full detail: `docs/archive/progress-2026-12-04.md` §Decisions.)
- 2026-12-03 · Auto-decline retries every 1.3 s and runs before tab checks: live build stalled 72 s (`tests/ui.autodecline-flow.mjs`); now never stuck in 90–120 s runs.
- 2026-12-03 · Laptop hand: `#mine` `grid-column: 2 / 4`, z-index 4, cards 62×82; trade tools in `.row2` under the cards with the dev cards; `fitHand()` caps width by the hex slant (`edge = cx + W/4 + (W/4)*min(1, d/(H/2))`). Cards went 21 px → 59–62 px. Phone unchanged (~47 px).
- 2026-12-03 · Folded side box gives its room: chart folded → table fills the column (18 px text); table folded → chart fills it. `#dotsBox.side-grow`.
- 2026-12-03 · Auto-preference button "auto" under ★ (same `S.autoWant` as Settings). Coloured dots on the want button dropped.
- 2026-12-03 · Block ⊘ per opponent (laptop: name row; phone: card's top-left edge, inline cut names to 1–3 letters). Memory only (`app.blocked`).
- 2026-12-03 · Wants: union of ★ picks + auto; with auto on and nothing needed, every offer is declined. Wanted = hold fewer than a still-buildable cost needs, or 0. Not saved across reloads.
- 2026-12-03 · Easy trade: Trade button removed from the build row when on; 4:1 uses your best rate (harbours 3:1/2:1); ✕ cancels (no single-tap undo).
- 2026-12-03 · Trade picture (`offerText` `.tv` grid: You | →← | them (public VP) or "Anyone"); phones one row so Accept stays visible.
- 2026-12-03 · Bank row in dots table (red ≤3); bank count on trade sheet; deck left on Card button.
- 2026-12-03 · Pieces left: corner number on Road/Town/City/Card; 0 = struck label + "✕ none" + disabled ("none left" didn't fit 393 px).
- 2026-12-03 · Road length uses `st.roadLen`; hidden on phone opponent cards (fit-ui failed), shown in the Dice-sheet hands list instead.
- 2026-12-03 · Laptop opponent cards: one row of 5 numbers, LR/LA tags on the top edge, column scrolls (`justify-content: safe center`).
- 2026-12-03 · fixes4: hand count box "N cards" red at 8+; 5–6p re-deal button; Spread resources is Online-only (In-person random board ignores it); `ART.chartPop` enlarged chart (phone Dice sheet chart already full width, no tap).
- 2026-12-03 · Stats: only public facts (never which card a steal took); blocked = what the robber tile would have paid; mid-game Points = shown points; `st.histVp` hidden until over. 4p view 11.4 KB.
- **Tim's call (built plainest, flagged):** all looks/labels of the 12-03 additions (⇄, 4:1, ★/☆, "auto", ⊘, "✕ none", Bank row, fold – / ▸, hand count box, Stats sheet layout).

## NOT verified
- 2026-12-03 additions: real iPhone and real online room (headless WebKit 393 + 6 laptop sizes, local games only). Wants/blocks per game in memory: a reload forgets them.
- 12-31 Cities & Knights look: real iPhone, and how the new sounds sound to an ear (only their order, length and gaps are tested).
- 12-31 table layout: real iPhone. 6-player Cities & Knights on a laptop ~620 px tall has no room beside the board, so the small graph stays in the top bar there.
- Stats: lines with equal values overlap; old saves start charts at the next turn. Groups (12-31): real iPhone, a real online room and a phone on its side not looked at.
- Hard computer: no human games; iPhone speed estimated; win-odds model fitted on old Hard.
- In-person: real iPhone, thumb size of harbour chips, 30-tile Standard harbour order vs a real frame, 320 px.
- Win odds vs real human games; Google sign-in (popup can't run headless).
- Two real iPhones online; 5–6 seat room on real Firestore; 5–6p Firestore cost.
- Whether Tim finds the dark online dots table "virtually the same" as the light In-person one.

## Rejected / parked
- ~~Online rooms off by default~~ · 2026-10-27 · Tim switched them on; `ONLINE=false` turns off.
- ~~5–6 player extension parked~~ · 2026-10-28 · built (wave-3 brief).
- ~~Photo upload button~~ · 2026-10-27 · needed a paid Anthropic key; removed.
- ~~Full-screen confetti finale~~ · 2026-11-25 · Tim: shouldn't cover the screen; small star burst instead.

## Map
- Project: `Code Projects/Board and Card Games/Catan`. Repo `TimothyHadfield/catan-statistics` (public), Pages from main root; a push redeploys. Live: https://timothyhadfield.github.io/catan-statistics/
- Code: `index.html`, `tracker.html`, `js/app.js` (page), `js/engine.js`, `js/ai.js`, `js/stats.js`, `js/board-art.js`, `css/style.css`, `css/stats.css`. Full map in `CLAUDE.md`.
- Unit tests: `node --test "tests/*.test.*"` → **101/101 pass (2026-12-04, ~2 min)**.
- Page checks (serve first, `python -m http.server <port> --bind 127.0.0.1`), all passed 2026-12-03 on c71be44's tree: `tests/fit-ui.mjs <url> <out> [4|6]`, `tests/ui.side.mjs <url> <out>` (12/12), `tests/ui.easy-trade.mjs`, `tests/ui.trade-wants.mjs`, `tests/ui.autodecline-flow.mjs` (~90 s), `tools/ui-check.mjs`, `tools/ui-soak.mjs`, `tests/ui.tracker-inperson.mjs` (~6 min).
