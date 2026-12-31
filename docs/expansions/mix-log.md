# Seafarers + Cities & Knights together: log

(Older lines below say "Islands" for Seafarers and "Cities and Knights" for Cities & Knights: the first names, until 12-30.)

## WHERE THIS STANDS (2026-12-31)
- Branch `mix` with main 9011df3 (the name Master) merged in, no conflicts; the pair is called "Seafarers + Cities & Knights" everywhere. Versions: list.js 12, app.js 93, editions.css 2, sea 8, ck 7 (also in tracker.html).
- Passed on 9169349 (before that last merge): page cases (first screen, settings, ten table cases) on phone and laptop; all 487 unit tests on GitHub (run 52948977611).
- After the last merge: 489 unit tests on GitHub (98c5863, run 52953467376). New page case `seats`: seats that remember Master and Expert play as Hard with the pair; the base game has them back.
- Whole games on the five maps: phone all passed; laptop all played to the end, and found one flaw: with 5 or 6 players the extra build has seven buttons and "Knight" touched the edge of its button. Now two rows (98c5863), page case `extra`.
- `ui.names.mjs` found another: at 320 x 568 the sixth card left the names of two cards under the ? and the turn. The narrow cards get more height on small phones (`editions.css`).
- Letters: GitHub's Linux font is about 15% wider than Segoe UI, so labels fail there that fit on Windows (`mix-test/pages-1`). Page tests on GitHub need a font with the right widths, installed on that computer only: Selawik (= Segoe UI, `mix-test/pages-2`) or Inter (about the iPhone's San Francisco, `mix-test/inter-1`: every phone case and the names pass). A real iPhone is not checked.
- Last run on 39aa9d4: `mix-test/pages-2` (every page case, names, Master, whole games at laptop size, all unit tests). Then the lead merges.
- `x-mix.test.js` failed once: six players had 0.20 new islands a seat and the bar was "over 0.2", on five games. Not the merge and not chance in timing (the same five games give the same again); 80 games of six players on GitHub (run 52510816511) had 0.30 to 0.40. The bar is now over all 20 games together: over 0.25.
- Seen, not changed (Cities & Knights alone has it on the live site too): with 6 players on a phone the wall count sticks out of the seat cards.
- Commands, from the worktree with a server for it on port 8481, one at a time: `node tests/x-mix-ui.mjs http://127.0.0.1:8481/ <outDir> all all none` (cases); `... all none all` (whole games, about 10 minutes a map on a busy laptop); `node --test tests/x-mix.test.js`.
- A card's ? shows the rules of that card, not of the picked game (`xOwn`, `xOptsOf`, `xValues` take the list of expansions). On a laptop the base game's card reaches down beside the pair.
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
