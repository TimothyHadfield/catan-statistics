# Expansion hooks (how to plug an expansion into the game)

For the builders of `sea`, `ck`, `tb`, `ep`. The working example is the demo expansion: `tests/x-base-demo.cjs` (rules + computer) and `tests/x-base-demo-ui.js` (page). It uses every hook. Copy from it.

**If something you need isn't here, ask for a hook. Don't edit `js/engine.js`, `js/adapter.js`, `js/app.js` or `js/board-art.js`.**

## 1. Files
| File | What | Registers with |
|---|---|---|
| `js/x/<key>.js` | rules (runs in node and in the page) | `E.X.add(key, {...})` |
| `js/x/<key>-ai.js` | computer player (node and page) | `E.X.ai(key, {...})` |
| `js/x/<key>-ui.js` | page only | `E.X.ui(key, {...})` |
| `js/x/list.js` | the list the page shows: `{ name, sub, v, ready }` per key | edit **your own line** only |

`ready: false` = the page never shows it. While you build, open the page with `?x=all` to see entries that aren't ready. Raise `v` in your line when any of your files changes (it is their `?v=`). Files load in the order rules, ai, ui, when the expansion is switched on, or when a saved or online game that uses it is opened. Never otherwise.

Every file starts like this:
```js
(function (root) {
  'use strict';
  const node = typeof module !== 'undefined' && module.exports;
  const E = node ? require('../engine.js') : root.CatanEngine;
  E.X.add('sea', { /* hooks */ });
})(typeof window !== 'undefined' ? window : globalThis);
```

## 2. State
- `st.x` exists only in an expansion game. `st.x.on` = the active keys in order. **Your state: `st.x.<key>`. Your options: `st.rules.x.<key>`** (always an object, `{}` when nothing is chosen).
- Start one: `E.newGame(seats, { x: { sea: { scenario: 'a' }, ck: {} }, vp: 14 }, seed)`. Points to win may be 3-30. A key set to `false`/`null` is off; no key on = the plain base game.
- JSON only (no Map, no undefined in arrays). Randomness only from `E.rnd(st)` (0..1), `E.shuffle(st, arr)`, `E.die(st)` (1..6, the dice's own stream).
- Everything in `st.x.<key>` is **public** unless your `hide` removes it.

### Names you must use
- Moves: `{ t: '<key>.<name>', ... }`, e.g. `{ t: 'sea.ship', e: 12 }`. Phases: `'<key>.<name>'`. Log kinds: `'<key>.<name>'`.
- `vLevel`: 1 town, 2 city, 3 and up = your own buildings (they occupy the corner and belong to `vOwner`; they give no points and no cards unless your hooks say so).
- `hexRes`: 0-4 wood brick sheep wheat ore, `E.TILE.DESERT` -1, `SEA` -2, `HIDDEN` -3, `GOLD` -4. Your own tiles: `ck` -20..-29, `tb` -30..-39, `ep` -40..-49, `sea` -10..-19. A tile below 0 pays nothing by itself, also with a number on it.

## 3. How several expansions combine
Order is always `sea, ck, tb, ep` (`E.X.ORDER`). Two kinds of hook:
- **`on` = events.** Every active expansion's function runs, in order. Return value ignored.
- **`wrap` = questions.** Each gets `next` first. `next()` = the answer of the expansions before you, and at the bottom the base rule. Change it and return it. `next(a, b)` asks with other arguments (all of them, without `st`). `ep` is asked first and sees everybody's answer; `sea` sits right on the base rule. **Always start from `next()` unless your rule truly replaces the others.**
```js
wrap: { rate(next, st, p, r) { return st.x.ck.merchantOf === p ? Math.min(2, next()) : next(); } }
```

## 4. Rules file: `E.X.add(key, {...})`
### Plain fields
| Field | Meaning |
|---|---|
| `kinds: [{ id, bank, bankBig }]` | extra **hand cards** (ck: cloth, coin, paper). They join `P.res` and `st.bank` as places 5, 6, 7... so hand size, stealing, giving back, offers and bank trades work by themselves. `E.kindAt(st, 'coin')` = the place, `E.kinds(st)` = all ids. Things that are not cards in hand (fish, gold coins, points) go in `st.x.<key>`. |
| `init(st, opts)` | returns your `st.x.<key>` (default `{}`). Called when players, board and bank exist, before setup. |
| `moves: { name: {...} }` | your moves, see below |
| `phases: { name: {...} }` | your phases, see below |
| `costs: { ship: [1,0,1,0,0] }` | base answer of `cost` for your pieces, asked as `'<key>.ship'` |
| `pieces: { ship: { limit: 15, used(st, p) } }` | your pieces: how many there are, and how many p has out. `E.left(st, p, 'sea.ship')` = `limit` question minus `used`. |
| `tiles: { '-41': 'sea' }` | what your own tile codes count as: `'sea'`, `'hidden'` or land (default). Used by `isSea`, `landEdge`, the robber... |
| `goods: { gold: { have(st, p), move(st, from, to, n), on(st) } }` | things that are not hand cards but may be part of an offer: `{ t: 'offer', give, get, gx: { 'ep.gold': 2 }, wx: { ... } }` (`gx` = given, `wx` = wanted). The core checks and swaps them, also in `st.offer` and the log. The trade sheet shows them. Optional `on(st)`: `false` = not part of this game (say, your option is off): the page hides it and an offer with it is refused. No `on` = always there. It is also asked with a seat's view, so read only what everybody may see. |
| `cards: { id: { play(st, p, a), ok(st, p) } }` | your cards in the base development deck. `{ t: 'play', card: id }` does the base checks (one a turn, not bought this turn), removes the card, calls `play`. `ok` (optional) = may it be played now. |
| `points(st, p)` | `[['Islands', 2], ...]`: extra **shown** points. Added to the score and listed on the end screen. |
| `hide(g, st)` | `g` = the public copy of the state: delete or replace what others may not see in `g.x.<key>`. When `st.phase === 'over'` leave it all in. |
| `mine(st, seat)` | what this seat alone may see. It arrives as `g.x.<key>.me` on that seat's screen (local and online). |
| `players(opts)` | allowed player counts (real players), default `[3, 4, 5, 6]`. For 2: return `[2]`. |

**Neutral pieces** belong to a seat nobody plays: in the `rules` event push `{ name: 'Neutral', kind: 'none' }` to `seats` (6 seats at most, `st.n` counts them). Such a seat gets no turn, no setup, no cards, is never robbed and never wins; it can hold the longest road. Never use an owner number that isn't a seat.

### Moves
```js
moves: {
  ship: {
    in: ['main', 'build'],            // phases where it may be made (default ['main']); 'setup', 'robber', 'roll' work too
    list(st, p) { return edges.map(e => ({ e })); },   // every legal one (t is filled in). Needed.
    apply(st, p, a) { E.payFor(st, p, 'sea.ship'); st.x.sea.ship[a.e] = p; E.log(st, { k: 'sea.ship', p, e: a.e }); E.updateLongest(st); },
    undo: true,                       // the page's Back arrow may take it back (only if nothing hidden was revealed)
    free: true,                       // skip the check that the move is in list() (only for moves with too many forms); check it in apply
  },
}
```
The core checks that it is the seat's turn to act, the phase, `can`, and that the move is in `list` (compared field by field) before `apply`. Refuse with `E.fail('Why')`. Winning is checked after every move.

### Phases: when somebody has to decide something
Call `E.ask(st, 'sea.gold', data)` from anywhere (an event, a move). When the current step is finished the game goes to that phase; several asks wait in line. The rest of the turn (paying out a roll, the robber, the next player's turn) **waits until all asks are answered**.
```js
phases: {
  gold: {
    who(st, d) { return Object.keys(d.left).map(Number); },  // seats that must act now (several at once is fine)
    list(st, p, d) { return [0, 1, 2, 3, 4].map(r => ({ r })); },   // t = '<key>.<phase>' is filled in
    apply(st, p, a, d) { E.give(st, p, a.r, 1); if (!--d.left[p]) delete d.left[p]; if (!Object.keys(d.left).length) E.done(st); },
  },
}
```
`d` = the data you gave to `ask` (lives in the state, public). `E.done(st)` ends it. `E.ask(st, phase, data, { now: true })` interrupts the phase that is on. If `who` is empty when it starts, the phase is skipped. Moves in the phase are `{ t: 'sea.gold', r: 2 }`; your `moves` with `in: ['sea.gold']` also work there. `free: true` works as for moves. **Inside your phase never set `st.phase`.** `E.phaseData(st)` = the data of the phase that is on.
- An ask made inside a phase's `apply` waits for `E.done`, then runs before the paused roll goes on. First in, first out.
- All of `who`, `list`, `apply` are optional: no `who` = the turn player; no `list` / `apply` = only moves with that phase in `in`. So a **last step of the turn** (ep's sailing, tb's wagon) is a move in `main` that asks for such a phase; its "done" move calls `E.done(st); E.endTurn(st);`. An ask from the `turnEnd` event works too.
- **Your own setup:** let `order` return `[]` and ask your phase in the `setup` event: `ready` and the first turn wait until it is answered.

### Events: `on: { ... }`
| Event | When |
|---|---|
| `rules(R, n, seats)` | the rules object of a new game, before anything is dealt. Change `R.vp`, `R.maxTurns`... or add neutral seats here. (No `st` yet; your options: `R.x.<key>`.) `E.fail('These can\'t be played together')` refuses the game. |
| `setup(st)` | the new game is complete, before the first move |
| `placed(st, p, v, step)` | a setup town was placed (and its cards paid). `step` counts from 0. ck: `if (step >= st.n) st.vLevel[v] = 2`. |
| `ready(st)` | the setup is over, before the first roll |
| `turnStart(st, p)` | a turn begins (phase is `roll`) |
| `rolled(st, t, d)` | dice fell, before anything is paid (ck: barbarians). `t` = total. |
| `produced(st, t, got)` | cards were paid. `got[p][kind]`. (sea: gold choice; ck: aqueduct; tb: fish.) Not called on a 7. |
| `built(st, p, what, at)` | `what` = `'road'`, `'settle'`, `'city'` (after setup and in it). Your own moves call `E.built(st, p, 'sea.ship', e)` to tell the others. |
| `robbed(st, p, h, from)` | the robber was moved and the card taken |
| `turnEnd(st, p)` | End was tapped, before the extra build step and the next turn. After it (and what it asked) the ending player's win is checked. |
| `won(st, p)` | the game is over |

**Trial moves.** The base computer tries roads, towns and cities on a copy of the game that shares `st.x` with the real one (`st.x.trial` is set). No event runs there, so nothing hidden is turned over. Hence: `wrap` functions must never change the state.

### Questions: `wrap: { ... }` (after `next`)
| Question | Base answer | For example |
|---|---|---|
| `board(st, n, R)` | the base board `{ res, nums, ports: [type] }` | another board, section 5 |
| `order(st, n, first)` | setup snake, a list of seats | three rounds; `[]` = no setup |
| `setupSpots(st, p)` | open land corners | only on the main island |
| `setupPays(st, p, step)` | second half of `st.order` | does this setup town get its cards |
| `deck(st, big)` | the development cards | ck: `[]` = no Card button |
| `actors(st)` | who must act | rarely needed; use a phase |
| `can(st, p, t)` | `true` | return a sentence to forbid a move type for now: `t` = `'end'`, `'roll'`, `'buy'`, `'offer'`, `'bank'`, `'play'`, `'road'`, `'settle'`, `'city'` or an expansion move |
| `cost(st, p, what)` | `E.COST[what]` | `what` = `road settle city dev` or `'<key>.<name>'` |
| `limit(st, p, what)` | 15 / 5 / 4 | total pieces of a kind |
| `road(st, p, e)` | may p build a road on edge e | next to sea only ships... |
| `town(st, p, v)` | may p build a town on corner v | a knight stands there |
| `city(st, p, v)` | p's own town (level 1) | may it become a city |
| `free(st, v)` | is corner v empty and no town next door | used by `town` and `setupSpots` |
| `pass(st, p, v)` | corner v is empty or p's own | may p's roads and route go on through v (enemy knight: no) |
| `routes(st, p)` | `[{ e, k: 'road', w: 1 }]` | p's pieces for the longest route. Two pieces of a different `k` join only at p's own building; `w` = how much it counts. `[]` = no longest route. |
| `dice(st)` | `[a, b]` | event cards (return two numbers with the right total) |
| `nextSeat(st, p)` | `(p + 1) % n` | seats with `kind: 'none'` are skipped anyway |
| `yields(st, h, v)` | cards per kind for the building on v from tile h, `[0,2,0,0,0]` | ck cities: `const y = next(); y[0]--; y[coin]++; return y;` |
| `hits(st, h, t)` | `st.hexNum[h] === t` | does tile h pay on a roll of t (rivers: 2 and 12) |
| `blocked(st, h)` | `h === st.robber` | tile pays nothing |
| `rollAgain(st, t)` | `false` | asked when a roll is quite finished, a 7 too: `true` = back to `roll`, same player |
| `seven(st)` | give back half, then the robber | `() => {}` = nothing happens |
| `robber(st)` | phase `robber`, if `robberOn` and a tile is left | what happens when a robber is to be moved (a 7 after giving back, a Knight). ep: `(next, st) => E.ask(st, 'ep.pirate')` |
| `handLimit(st, p)` | 7 | city walls: `next() + 2 * walls` |
| `robberOn(st)` | `true` | `false` = a 7 moves no robber (cards are still given back) |
| `robberTo(st, p)` | land tiles except where it stands (friendly robber applied) | |
| `victims(st, p, h)` | seats to rob at h | |
| `rate(st, p, r)` | 4, 3 or 2 | harbours, merchant |
| `wins(st, p)` | points >= `st.rules.vp` | scenario goals. Only the turn player is asked. |
| `extraBuild(st)` | `!!st.rules.big` | the build step of 5-6 players |
| `ways(st)` | out of 36, for each total 0-12 | statistics only: totals that can't come up on this roll (rolled again) get 0 |
| `fair(st)` | `true` | statistics only: `false` = the player chose these dice, so they count for no luck |
| `dots(st, ways, all)` | each player's cards per kind × the ways to roll them | statistics only: leave something out for the moment, like an event card already used |

## 5. Boards
`wrap.board` returns a new board. **All board randomness must be used here** (`E.shuffle(st, ...)`): the board shown before Start is dealt from the same seed.
```js
board(next, st, n, R) {
  const m = E.mapBoard([' s s s s', 's w h d s', ' s s s s']);  // one letter per tile; a letter is half a tile wide, so rows sit in between
  // m = { desc, chars: ['s','s',...], at: {...} }; tiles are numbered row by row. mapBoard(rows, true) = flat-top tiles
  const g = E.geoOf(m.desc);                                   // { V, E, hexVerts, hexAdj, HEXES }
  return { desc: m.desc, res: [...], nums: [...], ports: [{ e: E.edgeOf(g, h, side), type: 'any', h: seaTile }], robber: 5 /* or -1 */ };
}
```
- Letters mean what you want; tiles need a space between them. `side` 0-5 = the edge between corners i and i+1 of `g.hexVerts[h]`. A port's `h` = the sea tile it is drawn in (optional).
- The game stores only the description (`st.board`); `E.geo(st)` builds the geometry from it and keeps it. Never store geometry in the state, never use `E.G`.
- Not returning a `desc` keeps the base board shape (3-4 or 5-6 players): `const b = next(); b.res[0] = E.TILE.GOLD; return b;`. `ports` may then stay a list of types.
- Hidden tiles: `res` = `E.TILE.HIDDEN`, `nums` 0, the truth in `st.x.<key>` (removed by `hide`). The board is dealt before `init`, so return it as `keep: {...}`; `init(st, opts, keep)` receives it. To turn one over: `E.setTile(st, h, res, num)`.
- Helpers: `E.isSea(st, h)`, `E.landCorner(st, v)`, `E.landEdge(st, e)` (touches a tile that isn't sea or hidden), `E.seaEdge(st, e)` (touches a sea tile or the rim). Base roads and towns only go on land by themselves.

## 6. Helpers on `E`
`fail(msg)` · `log(st, entry)` (never use the field `n`) · `rnd` `shuffle` `die` · `ask` `done` `phaseData` · `give(st, p, kind, count)` (from the bank, returns how many there were) · `take(st, p, kind, count)` (back to the bank) · `costOf(st, p, what)` · `payFor(st, p, what)` (refuses if they can't) · `spend(st, p, count)` (**call it beside every `take` that is a price**: cards paid count for Card efficiency; `payFor` does it by itself) · `affords(st, p, what)` · `left(st, p, what)` (pieces left; for your own pieces wrap `limit` and give `used`: see demo) · `steal(st, from, to)` (random card, returns the kind; log it as `{ k: 'robber', p, h, from, r }` and `r` is hidden from the others) · `moveRobber(st, h)` · `robberDone(st)` (after your own move in phase `robber`, e.g. the pirate) · `robberHexes(st, p)` and `victims(st, p, h)` (all wraps and the friendly robber applied, in any phase) · `robberTake(st, p, h, from)` (the whole robber move outside its phase: moves, steals, logs, `robbed` event) · `freeRoadUsed(st, p)` (after your own move with `in: ['roads']`, a piece in place of a free road) · `endTurn(st)` · `checkWin(st)` · `cityOk(st, p, v)` · `tileIs(st, h)` (`'land' 'sea' 'hidden'`) · `built` · `updateLongest(st)` · `legalRoads` `legalSettles` `setupSpots` `farEnough` `publicVP` `vp` · `setupNext(st)` (after your own move in phase `setup` that replaces the road) · `legal(st, p)` = **every legal move of a seat** (giving back cards: one example; offers to players: not listed) · `stat(st, p)` · the answers of the questions with every wrap applied: `pass(st, p, v)` `blocked(st, h)` `hits(st, h, t)` `yields(st, h, v)` `handLimit(st, p)` `robberOn(st)` · `win(st, p)` (seat p has won, also when it isn't p's turn; call it from an event or a move).

In phase `roads` (free roads) the core already refuses a road when no road piece is left; your own piece may still take its place.

## 7. Computer player: `E.X.ai(key, { choose(next, st, seat, rng) })`
Return a move, or `next()` to let the expansion before you, and at the bottom the base computer (Easy, Medium, Hard), decide. The base computer knows nothing about your pieces: in your phases you must choose. If a move is refused, or nobody has one, the core plays a plain sensible move from `E.legal`, so a game never gets stuck. `st` is the full state: **don't read what the seat couldn't see.** Expert is not offered in expansion games. `CG.refused` (js/adapter.js) counts the refused moves and keeps the last one: look there first when a computer plays oddly. The base computer declines offers with `goods`, and gives back what it has most of when there are extra hand cards. Try a move ahead only on `JSON.parse(JSON.stringify(st))`.

## 8. Page file: `E.X.ui(key, {...})`
All fields are optional. `c` = `{ g, seat, toAct, online }` (`g` = the state this seat may see: other hands are numbers, the deck is a number). For the still picture on the menu `seat` is -1. `T` = tools:
- drawing: `U` (svg units per tile radius) · `pt(v)` `hexAt(h)` = `[x, y]` · `edgeAt(e)` = `[[x, y], [x, y]]` · `hexPts(h)` · `frame` (the board picture's own box and measures, for pieces in the open sea) · `colorOf(p)` · `resIcon(r)` · `costHTML(cost)` · `esc(text)` · `name(p)` ("You" or the player's name)
- doing: `act(move)` · `render()` · `toast(text)` · `sheet(html, onMount)` (starts with `<div class="sheet-h"><span class="h">Title</span><button class="btn sm ghost" data-close>Close</button></div>`; called again while one is open it replaces what is in it) · `closeSheet(then)` (`then()` runs once it is gone: open the next one there) · `mode` / `setMode(id)` (the build button that is on; `null` = none) · `mark(what, id)` (a ring for a moment: `what` = `'v'`, `'e'`, `'h'`) · `FX`
- `pickCards({ title, count, from, onDone })` = a sheet to pick exactly `count` cards out of `from` (list per kind, default the seat's own hand); `onDone(cards)` gets a list per kind. `any: true` = any number up to `count`.
- `S` = your own page memory for this game (an object, empty at first; not saved)

| Field | Returns |
|---|---|
| `kinds: { coin: { name, col, icon } }` | look of your hand cards (`icon` = inner svg of a 20x20 box) |
| `goods: { gold: { name, icon } }` | look of your `goods` in the trade sheet and in offers |
| `cards: { 'ck.x': { name, play(c, T) } }` | your cards in the base deck. No `play` = tapping sends `{ t: 'play', card }`. |
| `tiles: { '-20': { fill, svg(x, y, U) } }`, `defs` | look of your own tiles (`fill` = colour or `url(#id)`; `defs` = svg patterns, ids starting with your key). Sea, hidden and gold are drawn by the core. |
| `buildings: { 3: (x, y, U, colour) => svg }` | look of `vLevel` 3 and up (default: a city) |
| `under(c, T)` / `over(c, T)` | svg under the roads / above the buildings |
| `taps(c, T)` | what may be tapped now, only asked when this seat must act: `[{ at: 'v' or 'e' or 'h', id, do: move or function, ring }]`. Drawn like the base game's targets, on top of them; `ring: true` = a ring round a building instead of a dot. |
| `buttons(c, T, list)` | return the changed list of build buttons `{ id, label, cost, left, ok, sub, do }` (phases `main` and `build`). `id` = `road settle city buy trade end` or yours. `sub` = small text in place of the cost. `do` = move or function; without it the button switches the mode `T.mode === id` on and off (then answer in `taps`). More than 7 buttons go on two rows. |
| `panel(c, T)` | the action box while one of **your** phases waits for this seat: `{ title, text, html, buttons: [{ label, do, primary, ok }] }` |
| `extra(c, T)` | short html at the bottom of the action box in every phase where this seat must act (look at `c.g.phase`: before the roll too) |
| `robbing(c, T)` | `[title, text]` in place of "Move the robber" while this seat moves the robber, or nothing |
| `waiting(c, T)` | the line others read while your phase is on, e.g. `'Red picks a city'` (plain text) |
| `seat(c, T, p)` / `mine(c, T)` | small extra html in a player's card / under your own hand |
| `noTown(g, v)` | `true` = your rules never allow a town on land corner `v`: no odds number there, and it doesn't count as an open corner |
| `seatOff: ['dev', 'knights', 'road']` | numbers of the player cards that mean nothing in your rules (`dev` also hides "0 hidden" on the end screen) |
| `cityName: ['port town', 'port towns']` | what a city is called on the end screen in your rules |
| `dice(g, d)` | `{ cls: ['', 'red'], html }`: a class per die (`red`, `black`) and html after the dice (a third die). Shown in the action box and in the roll; `d` = `[a, b]`. |
| `describe(g, e, me, who)` | the log line. Asked first for **every** entry, also base ones (a `robber` entry of yours with `pirate: 1`): return nothing to leave it alone, `''` to show no line. `me` = the seat reading, `who` = "You" or the name of `e.p` |
| `fx(c, T, e)`, `pace: { 'sea.ship': 1000 }` | sound or effect for a new log entry, also asked first for every entry: return `true` = handled; how long (ms) the table pauses after it |
| `options: [{ id, label, sub, values, def, show }]` | rows under your switch in Settings. No `values` = a switch. `values` = `[[v, label]]` or `(n, opts) => [[v, label, ok]]` (`ok` `false` = greyed; `n` = players); `show(n, opts)` `false` = row hidden. If the choice doesn't fit any more, the first one that does is taken. It arrives as `st.rules.x.<key>[id]`. Both functions get a third value, `on` = the keys that are switched on (`sea` offers fewer maps with `ck`). `off` = the value while the row is hidden (default: `def`). `at: 'board'` = a switch shown beside the shuffle button instead. |
| `notice(c, T, e, newer, o)` | what a new log entry says **in the middle of the screen** (js/notice.js), or null: attacks, and anything somebody else did to `c.seat`. `{ t: title, d: [lines], nums: [[label, number, colour]], good }`, plain text. `newer` = everything new since the last look, `o` = `{ res: names of the cards, card(id), lost: cards just lost to a Monopoly, acts }`. While it returns something, your `fx` toasts for that entry stay quiet. Robberies, a 7, Monopoly and lost titles are told by the page itself |
| `info(c, T)` | tap anything on the board to learn what it is (js/board-info.js). A list of `{ v \| e \| h, t, d: [sentences], pts, only }` that adds to what the page says of a building, road or tile (`t` = other title, `pts` = other points, `only` = drop the page's own sentences), or of pieces of your own: `{ xy: [x, y] \| line: [[x, y], [x, y]], r, t, d }`, `r` in tile radii. Only for looking: a legal spot always plays, and `data-xdo` things answer their own tap (`T.tell(title, detail)` = the message at the top) |
| `rateWhy(c, r, rate)` | why card `r` trades at this rate when no harbour explains it ("your merchant"), or null: the line under the bank row |
| `atEnd(c, T)` | asked when End turn is tapped in the main phase, again after every move until it returns null: `{ do: an ordinary legal move, title, say }` (auto improve), or `{ title, say, then() }` = the turn doesn't end yet, you must choose something. `T.pref(id)` / `T.pref(id, value)` = a choice kept with the settings of this device |
| `off: ['board', 'balanced', 'spread', 'friendly', 'trade']` | base rules that do nothing with you on: their switches are hidden and they are off in the game (list or `opts => list`) |
| `options[].card(value, on)` | a menu of its maps: with `maps: true` in `js/x/list.js`, the game's card on the first screen leads to a picture card per value of this option: `{ name, note }` (note = what is special, a few words). The picture, the players (`players(opts)`) and the points (`vp(opts, on)`) come from the map itself. One option per expansion. Only `sea` has it: the maps of `ep` look alike (nearly all face down), and the choices of `tb` are extras you combine, not maps. |
| `ports(g)` | harbours you draw yourself (not in `g.ports`), `{ edge: type }`: the shuffle button of the new-game box says what another deal changes, and counts them too |
| `vp(opts, on)` | the points to win your options ask for, or null (then the player's own setting, whose row is hidden when you answer). With several on, the highest answer counts |
| `rules` | html for "How to play", in our own words (string or `(opts, on) => string`) |

Any element in your html with `data-xdo="name:arg"` calls `actions[name](c, T, arg)` on tap: `actions: { swap(c, T, arg) { T.act({ t: 'ck.swap', to: +arg }); } }`. Several expansions can be on: start action names with your key.

**The page does by itself:** sea, gold and hidden tiles, a frame that fits any board, extra hand cards everywhere (in the hand only while you hold some; trade, giving back), your `points` on the end screen, the robber drawn faint while `robberOn` is false, no Back after a move that turned a tile over, used randomness or opened a question, no Expert seat, no Advisor, no benchmark. All three files of a key must exist (an empty one is fine) or the expansion does not load. `clash: ['ep']` in your line of `list.js` = switching you on switches those off.

## 9. Checks your expansion must pass
`tests/x-base-kit.cjs` has `playRandom(opts)` (whole game by random legal moves, with JSON save and reload in the middle and view checks) and `playComputers(opts)`; options in its header. Your `tests/x-<key>.test.js` should run both, then check that every move type and phase of yours came up (as `tests/x-base-hooks.test.js` does). `tests/x-base.test.js` = the base game is unchanged.

The page: `tests/x-base-ui.mjs <baseUrl> [outDir]` plays whole games by tapping what the demo's page offers (phone and laptop width, a reload in the middle, a room without network). To try yours by hand before it is `ready`, serve the folder and open it with `?x=all`; `window.__catan` has `app`, `current()` and `act(move)`.
