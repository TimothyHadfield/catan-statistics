# Explorers Hard: net + whole-turn search (branch `ep-ai`)

## WHERE THIS STANDS (2026-12-29, 09:20 UTC): being built, nothing shipped

- Worktree `C:/Users/timha/AppData/Local/Temp/claude/wt/catan-ep-ai`, branch `ep-ai`, made from main f012b7e. Not merged.
- Built: the new Hard in `js/x/ep-ai.js` (plays only once a net is embedded in its `TRAINED` line; until then the old Hard plays), the frozen old computer `tests/ep-ai-old.js`, the `ep` kit in `tools/x/kits.cjs`, trick bots, `tools/x/jobs.cjs` (counts the repo's unfinished jobs, cap 18), test `tests/x-ep-ai.test.js` (fails on purpose until a net is in).
- Running: round 0, `ck-run/ep-g0` (pushed as soon as 4 jobs fit).

### Next commands
```
node tools/x/ck-run.cjs wait ep-g0                       # the report (also unpacks the nets to %TEMP%/claude/ck-res/ep-g0)
node tools/x/jobs.cjs room 5                             # waits until 5 more jobs fit
node tools/x/ck-run.cjs push ep-g1 settings.json nets/g0.json=<path>
node tools/x/ck-embed.cjs a.json b.json --x ep           # at the end
```

### Bars (new seeds, 95% intervals, one new Hard against old Hards)
4 players lower bound above 35% (aim 60%+); no scenario proven worse than an even share; above even at 2, 3, 5 and 6 players; trick bots against three new Hards: no lower bound above 25%; p95 of a move under 1.5 s in headless Chromium slowed 6 times; Easy and Medium the same move for move; nothing hidden read. Training stops when a round's lower bound against its parent is under 25%.

## What it is
292 numbers about the table (no tile or corner numbers) -> nets of 128,32 neurons -> beam search over trading and building, and a second one over the whole sailing part of the turn. Turning over a tile counts as the mean over what the box still holds (the box is public, `st.x.ep.secret` is never read). One computer for all five scenarios and 2-6 players.

## Checked while building (measured on the laptop)
- The computer's own quick moves (landing, raiding, loading, walking, turning over) against the rules, in 5 games with a random net: 8,700 moves, 0 different; 1,512 box counts, 0 wrong.
- `ck-data.cjs` asks the computer directly for ep: the same file byte for byte as through the page's adapter, 3 times as fast.

## Everything tried
Share of wins at 4 players. "vs old" = against three old Hards; "vs parent" = against three of the version before, 25% = equal.

| What | Result |
|---|---|
