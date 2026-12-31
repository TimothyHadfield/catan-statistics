# Islands + Cities and Knights together: log

## WHERE THIS STANDS (2026-12-30)
- Branch `mix`, main merged in (first screen with a card per game; the pair is the sixth card). Rules, page, computers and tests are written. Versions: list.js 9, app.js 73, editions.css 2, sea 7, ck 6.
- Done after the merge: `x-mix-ui` cases `home` and `settings` pass on phone and laptop; all ten table cases pass on the phone. A card's ? shows the rules of that card, not of the picked game (`xOwn`, `xOptsOf`, `xValues` take the list of expansions). On a laptop the base game's card reaches down beside the pair.
- Left: the ten table cases on the laptop (first one passed, the rest was running), whole games on the five maps on both sizes, unit tests after the merge, a look at the table screenshots. Then main can take it.
- Next commands, from the worktree with a server for it on port 8481, one at a time: `node tests/x-mix-ui.mjs http://127.0.0.1:8481/ <outDir> laptop six,recruit,sail,chase,pirate,free,closed,gold,questions none`; `node tests/x-mix-ui.mjs http://127.0.0.1:8481/ <outDir> phone none all` (then `laptop`); `node --test tests/x-mix.test.js` (then `x-mix-alone`, `x-sea`, `x-ck`).
- Rules live in `js/x/sea.js` and `js/x/ck.js`; everything that only holds for the pair is behind a check that the other one is on (`st.x.ck`, `SEA(st)`, `R.x.ck`), so each alone plays as before.
- Who asks first: `ck` before `sea`; `next()` in `js/x/ck-ai.js` is the computer of Islands.

## Maps
Both on offers five maps, each for 3 to 6 players. Points to win: New shores 16, Across the desert 16, Four islands 15, Random islands 14, Hidden islands 14 (the map's own number + 2, sea-spec 7.2).
Left out: the four maps with goods, cards or a winner of their own (tribe, cloth, wonders, pirates). They hand out development cards, which Cities and Knights doesn't have, or replace the robber and the way to win.
The official booklet (Cities and Knights 2025, p. 12) likes New shores and Across the desert best and advises against Hidden islands and Four islands. Those two stay on the list with "Not the best map for Cities and Knights."

## Rules
The table with sources is sea-spec 7.2 and ck-spec 7. NOT CONFIRMED by a source, plainest choice taken:
- Invention may swap the number of a gold tile (not 2, 12, 6 or 8, as always).
- A knight on a corner where an own road and an own ship meet without a town may leave either way.
- An own knight at the end of a line of ships closes it (none of it moves), also when that knight has a road to stand on too.
- A ship laid free (Road crew, Road closed) can't be moved in the same turn, like a bought one.
- Road closed can't take a ship out of a closed line or a ring.
- A knight that chases the pirate may send it off the board, like the robber rule of Islands allows.

## Page
- The game picker (`xPicker` in js/app.js) shows "Islands + Cities and Knights" by itself, because neither lists the other in `clash`.
- `values`, `show`, `vp`, `rules` of the options get the list of expansions that are on as a last argument (API.md).
- Phone: eight build buttons in one row when both are on, so the board keeps its size.
- Laptop: these boards leave the hand 330 px, so the Improve and Progress buttons are a little narrower when both are on.
- `node tests/x-mix-ui.mjs <url> [outDir] [phone|laptop|all] [cases|none|all] [maps|none|all]`

## Tests
- `tests/x-mix.test.js`: rules; `RULES_ONLY=1` skips the long games. `node tests/x-mix.test.js games <n> <from> <count> <map|all> <levels>` plays and prints.
- `tests/x-mix-alone.test.js`: each expansion alone against the games recorded in `x-mix-alone.json` before the change.

## Computers
- Order in a turn: `ck` is asked first, `next()` is the computer of Islands. Easy and Medium are hand-written for both; how much Medium listens to Islands is `seaVal` × 0.7 (won 20 of 60 against three with × 1.0; even is 15).
- Hard uses **both nets**: the one of Cities and Knights for the turn (it now counts ships as routes and island points), then the one of Islands for what is left; the start towns come from the net of Islands. Measured: Hard with nets against three Hard without won 24 of 40 (60%, range 45 to 75; even is 25%).
- The net with and without knowing ships and islands: 10 of 40, no difference; kept.
- **Hard against three Medium, 4 players, all five maps: 69 of 100 won** (range 59 to 78). Nothing refused, every game ended, middle length about 83 turns, longest 142.
- Computers may chase the pirate instead of the robber but almost never do.
- `node tests/x-mix-ab.cjs <n> <from> <count> <level> <version> <other>` plays two versions against each other (versions at the top of the file).
