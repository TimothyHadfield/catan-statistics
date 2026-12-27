# `tb` spec: Variants (Traders & Barbarians)

For the builder of `js/x/tb.js`, `tb-ai.js`, `tb-ui.js`, `tests/x-tb.test.js`. Read `API.md` first; this spec uses its words (`wrap`, `on`, `ask`, `points`...). All rules below are in our own words. All ids were computed from `js/engine.js` on 2026-12-26 (`E.G` = 19 tiles, `E.BIG` = 30 tiles).

**Marks.** `NOT CONFIRMED` = the official text doesn't settle it; the choice given is ours. `ORIGINAL` = our own design. `HOOK n` = see "Hooks still missing".

## 0. Sources and overview

| Tag | Document |
|---|---|
| RB | [Current rulebook, 2025](https://www.catan.com/sites/default/files/2025-04/CN3089%20CATAN%20%E2%80%93%20T%26B%20Rulebook.pdf) (add `#page=N`) |
| RB56 | [Current 5-6 player rulebook, 2025](https://www.catan.com/sites/default/files/2025-04/CN3090%20CATAN%20%E2%80%93%20T%26B%205-6%20Expansion%20Rulebook.pdf) |
| R20 | [2020 rulebook](https://www.catan.com/sites/default/files/2021-06/catan-t_b_2020_rule_book_200820.pdf) |
| R2056 | [2023 5-6 player rules](https://www.catan.com/sites/default/files/2024-03/Catan%20T%26B%205-6%202020%20Rules%20240313.pdf) |
| FAQ | [Official FAQ](https://www.catan.com/faq/traders-barbarians) |

The 2025 text wins where they differ. Names changed in 2025: caravans = "Merchant Trains", camels = wagons, oasis = watering hole, Harbormaster = "Strongest Ports", Poor Settler = "Poor Catanian", Intrigue = "Capture".

### Options: `st.rules.x.tb`
```js
{ friendly: true,   // part 1
  harbour: true,    // part 2
  events: true,     // part 3
  two: true,        // part 4 (exactly 2 real players)
  scenario: 'none' | 'fish' | 'rivers' | 'caravans' | 'attack' | 'traders' }  // parts 5-9, one at a time
```
Points to win: none 10, fish 10, rivers 10, caravans 12, attack 12, traders 13; **+1 with `harbour`**. `ui.vp(opts)` returns this; tests pass `vp` themselves. Player counts: `two` -> `[2]`, otherwise `[3,4,5,6]`.

### Build order (easiest first)
1 Friendly robber, 2 Harbour master, 3 Event cards, 4 Two players, 5 Fishermen, 6 Rivers, 7 Caravans, 8 Barbarian attack, 9 Traders. Parts 6, 8 and 9 share gold (section 0.3); build it with 6.

### 0.1 Tile codes, all below 0 (pay nothing by themselves)
`LAKE -30`, `SWAMP -31`, `OASIS -32`, `CASTLE -33`, `QUARRY -34`, `GLASS -35`. Desert stays -1. River tiles keep their normal kind (0-4); the river is an overlay.

### 0.2 Shared state: `st.x.tb`
Only the keys of the parts that are on exist.
```js
{ harbour: { p: -1, n: 0 }, ev: {...}, two: {...}, fish: {...}, rivers: {...}, caravans: {...}, attack: {...}, traders: {...},
  gold: [0,0,0], goldBuys: 0 }   // gold only in rivers, attack, traders
```

### 0.3 Gold (rivers, attack, traders)
- `gold[p]`, public. Start: rivers 0, attack 0, traders 5. It is **not a hand card**: not counted on a 7, never stolen, not taken by Monopoly ([RB p.12](https://www.catan.com/sites/default/files/2025-04/CN3089%20CATAN%20%E2%80%93%20T%26B%20Rulebook.pdf#page=12)). So do not use `kinds`.
- **Buy a card:** 2 gold -> 1 resource of your choice, **at most twice in your turn**. Move `tb.goldBuy { r }`, `in: ['main','build']`. Errors: `Need 2 gold`, `Only two a turn`, `The bank is out of that`. `goldBuys` resets on `turnStart` and for each seat of the extra build step.
- **Sell cards:** N equal cards -> 1 gold, N = the player's normal rate for that kind. Move `tb.goldSell { r }`, `in: ['main','build']`, error `Need N <kind>`. 2025: a 2:1 harbour counts for its kind (RB p.12, 16, 21). 2020: a 2:1 harbour did not help ([R20 p.23](https://www.catan.com/sites/default/files/2021-06/catan-t_b_2020_rule_book_200820.pdf#page=23)). Use 2025.
- **Player trades** may contain gold (RB p.12). Needs HOOK 6. Until then leave it out and say so in the rules sheet.
- Coins in the box: 25x1 + 15x5 = 40 coins, 100 gold; 5-6 players add 12x1 + 8x5 = 20 coins, 52 gold. Running out is not covered: NOT CONFIRMED, treat gold as unlimited.

### 0.4 Harbours in scenario games
The engine's usual harbour places leave only 3 free bays, but the fishing grounds need 6 (8). **In every scenario game return the printed harbour places** (types shuffled as usual):
```js
PORTS_G   = [0, 3, 17, 38, 61, 69, 66, 49, 18];               // 9 edges of E.G
PORTS_BIG = [45, 79, 97, 105, 90, 63, 29, 11, 0, 5, 18];      // 11 edges of E.BIG
ports: PORTS_G.map((e, i) => ({ e, type: types[i] }))
```
Read off [RB p.9](https://www.catan.com/sites/default/files/2025-04/CN3089%20CATAN%20%E2%80%93%20T%26B%20Rulebook.pdf#page=9) and [RB56 p.5](https://www.catan.com/sites/default/files/2025-04/CN3090%20CATAN%20%E2%80%93%20T%26B%205-6%20Expansion%20Rulebook.pdf#page=5). Checked: all are coast edges and no two share a corner. Types: 3-4 players `any`x4 + one of each; 5-6 `any`x5, wood, brick, sheep x2, wheat, ore.

**5-6 board:** the printed board lies in rows, `E.BIG` in columns. Printed row i, place k = engine column i, place k, **so tile ids are identical**; the picture is mirrored along its diagonal. No rule depends on that.

### 0.5 Turns with 5-6 players
Official now: "paired players" (after player 1's turn, the player three seats to the left also gets an action phase and end-of-turn phase and may win then). The engine has the older extra build step. **Choice: keep the engine's step** for all of `tb`, so 5-6 player games feel the same everywhere. Consequences:
- In the extra build step (`phase 'build'`) a player may also use fish, gold, bridges, wagon upgrades (moves with `in: ['main','build']`). No player trades, no cards played.
- Moving knights and the wagon happens only at the end of the player's own turn.
- Caravans: a town or city built in the extra step also gives a voting round, with that builder as active player (this follows RB56 p.7).
- Points gained there count when the player's own turn comes (engine behaviour).

### 0.6 Hooks still missing (ask the hook builder; don't edit the core)
Everything else in this spec fits the existing API.

| # | Needed | Why | If it can't be had |
|---|---|---|---|
| 1 | question `hits(st, h, t)`, base `st.hexNum[h] === t`, used in `xWant` | rivers: one tile produces on 2 **and** 12 | in `on.produced` for t = 2, pay that tile with `E.give` |
| 2 | question `rollAgain(st, t)`, base `false`: when a roll is completely finished (also after a 7), go back to phase `roll` | two players: two production rolls | wrap `seven` and set `robberBack`, set phase in `produced`; fragile |
| 3 | **`checkWin` for the ending player before `nextTurn`** (in `xSettle`, at `'x.turn'`) | points won in the end-of-turn phases (delivery, prisoners, wagon beside a town). Today `xSettle` moves the turn on before the win check runs. Also export `E.checkWin(st)` | none, needed |
| 4 | optional `cards[id].ok(st, p)`, asked by `playDev` and `legal` | a card that can't be played now is listed as legal | the pre-declared Swift journey in part 9 |
| 5 | after a Knight, use the same "is there a tile" test as `toRobber` | friendly robber with nowhere to go: phase `robber` with no legal move = stuck game | the base fallback (all tiles) |
| 6 | `offer` may carry `more: { gold: n }` (positive = I give), checked and moved by an expansion question | gold in player trades | leave gold out of trades |
| 7 | question `city(st, p, v)`: may this town become a city | attack: no city on a conquered tile | own move `tb.city { v }` and forbid the base one with `can` |

---

## 1. Friendly robber (`friendly`)

**1. Components.** None. Same goal, any player count.

**2. Rules** ([RB p.4-5](https://www.catan.com/sites/default/files/2025-04/CN3089%20CATAN%20%E2%80%93%20T%26B%20Rulebook.pdf#page=4), [FAQ](https://www.catan.com/faq/traders-barbarians))
- The robber may not go to a tile touching another player's building if that player shows 2 points or fewer. Hidden point cards don't count.
- A tile that only touches your own buildings is always allowed. If every other tile is protected you must take one beside yourself.
- **If no tile is allowed at all: the robber goes to the desert** (it stays if it is there). You may then take a card from a neighbour of the desert with more than 2 points.
- Giving back half on a 7 is unchanged.

**The house rule that exists (`st.rules.friendly`) differs:** when nothing is allowed it opens every tile. Leave that switch exactly as it is. `tb.friendly` is the official version; if both are on, `tb` wins. On the page show one switch only, so Tim never sees two: with `tb` on, `tb`'s.

**3. Set-up.** None.

**4. State and moves.** None. `wrap.robberTo`: land tiles except where it stands, minus protected; empty -> the desert, if the robber isn't there already; otherwise `[]` (nothing moves, HOOK 5). `wrap.victims(next, st, p, h)`: when h is only allowed by the fallback, drop players on 2 points or fewer. Error: `Friendly robber: not next to a player on 2 points`.
Two deserts: any free one. No desert (some scenarios): NOT CONFIRMED -> fish and caravans: beside the board (`E.moveRobber(st, -1)`); rivers: a swamp.

**5. Hooks.** `robberTo`, `victims`, HOOK 5.

**6. Tests**
1. A shows 2 points: a tile touching A is refused.
2. A shows 2 and holds a hidden point card: still protected.
3. A shows 3: allowed.
4. Tile touching A (2 points) and B (5): refused.
5. Tile touching only my town, I have 2 points: allowed.
6. All tiles protected, robber elsewhere: only the desert is legal.
7. Same, desert touched by A (2) and B (4): only B can be robbed.
8. Same, robber already on the desert after a 7: no robber phase, the turn goes on, no stuck game. Also after a Knight.
9. Knight before the roll: same limits, then the roll follows.
10. Harbour master's 2 points count as shown points (town 2 + 2 = 4: not protected).

**7. Combine.** With everything in this expansion except where no robber exists (attack, traders: switch has no effect, hide it). 5-6 yes. Seafarers yes, and the pirate is friendly too (FAQ). Cities & Knights: not on the official list; NOT CONFIRMED, allow it.

**8. Computer.** Nothing new: the base robber choice over `robberTo`.

**9. Page.** Protected tiles are simply not tappable. One line in the robber hint: "Players on 2 points are safe".

---

## 2. Harbour master (`harbour`)

**1. Components.** One bonus of 2 points. **Goal +1** (table in part 0). Any player count.

**2. Rules** ([RB p.6](https://www.catan.com/sites/default/files/2025-04/CN3089%20CATAN%20%E2%80%93%20T%26B%20Rulebook.pdf#page=6))
- Harbour points: a town on a harbour 1, a city on a harbour 2. Starting buildings count.
- First to 3 harbour points gets the bonus (2 points). Somebody else takes it by having **strictly more**.

**3. Set-up.** None.

**4. State.** `harbour: { p, n }`, public. Function `harbourPoints(st, p)`: per building once, over corners in `st.ports` edges, skipping conquered buildings (part 8). Recount on `built` ('settle','city') and after conquest changes. `points`: `[['Harbour master', 2]]`. Log `tb.harbour { p, from, n }`.
Holder loses points (only by conquest): highest player with 3+ takes it; if several tie at the top and the holder is one of them, the holder keeps it; otherwise nobody has it. NOT CONFIRMED (copied from the longest road rule).

**5. Hooks.** `points`, `built`.

**6. Tests**
1. Two harbour towns: no bonus. 2. One becomes a city: 3 points, bonus.
3. Another reaches 3: no change. 4. Another reaches 4: bonus moves.
5. A building touches one harbour through either corner: counts once.
6. The bonus wins the game at once on your own turn.
7. Got on somebody else's turn (extra build step): counts on your next turn.
8. Goal is 11 / 13 / 14 when switched on.
9. A conquered harbour town stops counting; when freed it counts again.
10. A Cities & Knights city with a metropolis counts 2, not more (FAQ).

**7. Combine.** Everything. **8. Computer.** Add a small bonus (0.3 point) to harbour corners, 0.8 when it reaches or takes the bonus. **9. Page.** `seat()`: a small anchor and the count; bonus shown like longest road.

---

## 3. Event cards (`events`)

**1. Components.** 36 number cards + 1 New Year card. Replace the dice. Same goal.

**2. Rules** ([RB p.5-6](https://www.catan.com/sites/default/files/2025-04/CN3089%20CATAN%20%E2%80%93%20T%26B%20Rulebook.pdf#page=5), card list [R20 p.24](https://www.catan.com/sites/default/files/2021-06/catan-t_b_2020_rule_book_200820.pdf#page=24))
- **Deck:** shuffle the 36. Put 5 aside face down, New Year on top of them, the other 31 on top of that. When New Year comes up: shuffle all 36 again, rebuild the same way, draw again. So 5 cards of every round stay unknown.
- **Order:** draw, do the event, then the number pays out (or the 7 is handled) (FAQ).

| Card | Numbers | Cards |
|---|---|---|
| Robber attacks | 7 x6 | 6 |
| Epidemic | 6, 8 | 2 |
| Earthquake | 6 | 1 |
| Good neighbours | 6 | 1 |
| Tournament | 5 | 1 |
| Trade advantage | 5 | 1 |
| Calm seas | 9, 12 | 2 |
| Robber flees | 4, 4 | 2 |
| Helping hand | 10, 11 | 2 |
| Conflict | 3 | 1 |
| Plentiful year | 2 | 1 |
| no event | 3, 4, 5, 5, 6, 6, 8, 8, 8, 8, 9, 9, 9, 10, 10, 11 | 16 |

Check: 20 + 16 = 36, and per number 2:1 3:2 4:3 5:4 6:5 7:6 8:5 9:4 10:3 11:2 12:1 = exactly two dice. Numbers come from the 2020 text; the 2025 book doesn't print them (NOT CONFIRMED for 2025).

**Effects**
- **Robber attacks:** a normal 7.
- **Epidemic:** cities pay 1 instead of 2 for this number.
- **Earthquake:** every player turns one of their own roads sideways (own choice). While you have a damaged road you can't build roads. Repair: 1 wood + 1 brick. You can't build a town on a corner of a damaged road unless another sound road of yours touches that corner. It still counts for the longest road. The Road building card may repair (FAQ).
- **Good neighbours:** each player gives the player on their left 1 resource of their own choice, if they have one. All at once.
- **Tournament:** the player(s) with most played Knights each take 1 resource of choice from the bank.
- **Trade advantage:** the longest road holder steals 1 random card from any player. Nobody holds it -> 2020: the player who alone has most road pieces does ([R20 p.4-5](https://www.catan.com/sites/default/files/2021-06/catan-t_b_2020_rule_book_200820.pdf#page=4)); a tie -> nothing.
- **Calm seas:** the player(s) with most buildings on harbours each take 1 of choice (2020: most harbours; use 2025).
- **Robber flees:** the robber goes to the desert, nobody is robbed. No desert -> beside the board.
- **Helping hand:** the player(s) with most shown points each give 1 resource of choice to a player with fewer points, if they have a card.
- **Conflict:** the largest army holder steals 1 random card from any player. Nobody holds it -> a player who alone has most played Knights; a tie -> nothing.
- **Plentiful year:** every player takes 1 of choice from the bank.
"Most" with 0 (no Knights, no harbours): NOT CONFIRMED -> nothing happens.

**3. Set-up.** Build the deck in `init`.

**4. State, moves, phases**
```js
ev: { deck: [{ n, k }...],     // top = last; k = '' | 'seven' 'sick' 'quake' 'give' 'joust' 'trade' 'calm' 'flee' 'help' 'war' 'plenty' 'year'. HIDDEN: hide() leaves the count
      card: { n, k } | null,   // the card on the table
      out: [n x13],            // public count of numbers drawn this round
      broken: [edge...] }      // damaged roads
```
- `wrap.dice`: draw; New Year -> rebuild (log `tb.year`) and draw again; return any two dice with total n: `[max(1, n-6), n - max(1, n-6)]`. Set `ev.card`. Use `E.rnd`/`E.shuffle`, never the clock.
- `on.rolled`: start the event with `E.ask`. Paying out waits by itself.
- `wrap.yields`: epidemic and `vLevel === 2` -> half.
- Phases: `tb.quake` (who: all with a sound road; `{ e }`), `tb.give` (all with a card; `{ r }`; data collects choices **hidden**: keep them in `ev.give`, removed by `hide`, apply together), `tb.pick` (bank card, seats in turn order, `{ r }`), `tb.steal` (one seat; `{ from }`), `tb.help` (one seat at a time; `{ r, to }`).
- Move `tb.repair { e }`, cost `[1,1,0,0,0]`, `in: ['main','build']`.
- `wrap.road`: false while p has a damaged road. `wrap.town`: false on a corner of an own damaged road without a second sound own road.
- Road building card: with `events` on, replace `R` in the deck by own card `TR` and an own phase `tb.roads` (two steps, each `{ e }` = build, or `{ fix }`, or `{ stop }`), so that repairs count as one of the two.
Errors: `Repair your damaged road first`, `That road isn't damaged`, `The bank is out of that`, `They have no cards`.

**5. Hooks.** `dice`, `rolled`, `yields`, `road`, `town`, `deck`, `cards`.

**6. Tests**
1. Deck has 36 numbers with the exact counts above; 31 drawn before New Year.
2. After New Year all 36 are back and the same player draws again; no turn is lost.
3. Epidemic 8: a city gives 1, a town 1, the bank loses exactly that.
4. Robber attacks with 9 cards in hand: gives back 4, then the robber.
5. Earthquake: a player with no roads is not asked. Longest road unchanged.
6. Damaged road: road refused, city allowed; after the repair road allowed.
7. Good neighbours: a player with 0 cards gives nothing but still receives; nobody can pass on the card just received.
8. Tournament, two players tied on 2 Knights: both get a card. All on 0: nothing.
9. Conflict, two tied on 2 Knights, no holder: nothing.
10. Robber flees with the robber on the desert: nothing, the number still pays. A tile the robber left pays for this same number.
11. Helping hand: the leader has no cards: skipped. All players equal: nobody has fewer: skipped.
12. Plentiful year with an empty kind: that kind isn't offered; bank all empty: skipped.
13. A save during `tb.quake` loads and goes on.
14. `view()`: deck is a number, no card order anywhere, stolen kinds hidden.

**7. Combine.** Everything; changes:
- Fish, caravans: Robber flees -> beside the board.
- Attack: Conflict = whoever alone has most knights on the board steals; Robber attacks = give back half, then steal 1 from a player of choice; Robber flees = nothing.
- Traders: a damaged road costs the wagon 2 points; Robber attacks = that scenario's 7; Robber flees = nothing. No longest road there, so Trade advantage always uses the "alone has most" rule (NOT CONFIRMED).
- Two players: always draw two cards and use both, even with the same number (RB p.8).
- Seafarers: the pirate doesn't flee, a ship can't be damaged. Cities & Knights: also roll the red and the event die; the Alchemist replaces the card (RB p.6).

**8. Computer.** Quake: a road at the end of a branch that touches no planned corner. Give/help: the card it has most of; help the weakest player. Pick: the missing card for the cheapest wanted building. Steal: the shown leader with cards. Repair as soon as it can pay and wants to build.

**9. Page.** Instead of the dice a card: number, event name, one line of text. Panel phases as button rows (5 resources in one row at 393 px). Quake: tap one of your roads; damaged roads are drawn turned 90 degrees across the edge. `extra()`: "31 cards to New Year".

---

## 4. Two players (`two`)

**1. Components.** 20 trade tokens (5 each, 10 in stock). Two neutral colours. Goal 10. Not with 5-6.

**2. Rules** ([RB p.7-8](https://www.catan.com/sites/default/files/2025-04/CN3089%20CATAN%20%E2%80%93%20T%26B%20Rulebook.pdf#page=7))
- **Set-up:** each neutral colour has one town, no road. Then normal set-up of both players.
- **Turn:** two complete production rolls, one after the other. The second total must differ from the first (roll again until it does). A 7 is handled completely, each time. You may play a Knight between the two (FAQ).
- **Neutral pieces:** build a road -> also place a free road for either neutral colour. Build a town -> also a free town for either; if none fits, a road instead; if that doesn't fit either, nothing. Normal placement rules. Cities and cards: nothing. Also for free roads from cards (FAQ). A neutral colour gets no cards and can hold the longest road.
- **Earn tokens:** a town beside the desert 2, a town on the coast 1, both 3. Set-up too. Once a turn: discard one of your **played** Knights for 2.
- **Spend:** once a turn, before a roll or while building, one of:
  - *Forced trade:* take 2 random cards from the other player, then give 2 of your choice (they may be the same ones). The other has 1 card: take 1, still give 2. None: not possible.
  - *Chase the robber:* to the desert, nobody is robbed.
  - Price: 1 token if your shown points are not higher than the other's, otherwise 2.
- **Largest army after a discard:** you keep it only with 3+ Knights **and more than the other**; equal or fewer: set aside ([R20 p.7](https://www.catan.com/sites/default/files/2021-06/catan-t_b_2020_rule_book_200820.pdf#page=7)). Then whoever alone has most, at least 3, takes it; tie or under 3: nobody.

**3. Set-up data.** Neutral towns on corners **13** (tiles 1, 4, 5) and **40** (tiles 13, 14, 17) of `E.G` (picture on RB p.7). Seats: `on.rules(R, n, seats)` pushes two seats `{ name, kind: 'none' }` -> players 2 and 3. Put the towns in `on.setup`.

**4. State.**
```js
two: { tokens: [5,5], stock: 10, spent: false, knight: false, rolls: [first total | null], ready: false }  // all public
```
Moves (`in: ['roll','main']`): `tb.force {}`, `tb.chase {}`, `tb.knight {}`.
Phases: `tb.neutral` (`{ p: 2|3, e }` or `{ p, v }`; data `{ what }`; not in set-up), `tb.back` (`{ cards: [5] }`, exactly 2, or all if fewer; `free: true`).
`wrap.yields`: zeros for a neutral owner (the core would pay them). `wrap.dice`: second roll differs. Reset `spent`, `knight`, `rolls` on `turnStart`.
Errors: `You already used tokens this turn`, `Need N tokens`, `They have no cards`, `The robber is already there`, `No played knight`, `Give exactly 2`.
Stock empty: you get what is left (NOT CONFIRMED). Log a forced trade without the card kinds.

**5. Hooks.** HOOK 2 (two rolls), `rules` with seats, `yields`, `built`.

**6. Tests**
1. First roll 6: the second is never 6. 2. Rolls 7 and 4: robber handled, then 4 pays.
3. A road by me adds exactly one neutral road, touching a neutral piece.
4. A town with no neutral corner free: neutral road. No legal road either: play goes on.
5. Neutral town beside an 8: no cards for it, bank unchanged.
6. A neutral road can break or take the longest road: 2 points gone from me, nobody else's score changes.
7. Town on the coast beside the desert: 3 tokens. Upgrading to a city: 0.
8. Discard a Knight at 3 v 2: army lost, nobody has it (under 3). At 4 v 3: 3 v 3, set aside, nobody has it. At 3 v 3 (I hold): 2 v 3, the other gets it.
9. Forced trade against 1 card; against 0 it isn't legal.
10. Points equal: 1 token. One ahead: 2 tokens. Hidden points don't count.
11. Spending before the roll blocks spending later that turn.
12. Neutral seats are never the turn player, never asked, never winners.
13. 5+5+10 = 20 tokens at every moment.

**7. Combine** (RB pages of each part)
- Friendly robber, harbour, events: yes.
- Fish: **no trade tokens**; each starts with 5 fish tokens (2x1, 2x2, 1x3); only production gives fish; the player with fewer shown points pays 1 fish less per action.
- Rivers: a town on a swamp gives 2 tokens (+1 gold as usual); chase the robber = to a swamp; your bridge -> a free neutral bridge, else a road (FAQ).
- Caravans: 2 wagons per voting round: more votes places both, on different caravans; tie: one each, active player first. Chase = beside the board.
- Attack: the first knight in the game also brings 1 neutral knight; on your turn move your own first, then the neutral one; your town + neutral town = two attacks; chase = move a barbarian from one coast tile to another; the neutral die is always 3; no prisoner or a removed knight -> 2 gold + 1 token; the neutral knight is never removed.
- Traders: a town beside a trade tile gives 1 token (set-up too); chase = move a barbarian to a free edge without a road (2025 says pay a "commodity token", 2020 a trade token; use the trade token at the normal price, NOT CONFIRMED); a neutral road costs 1 gold: half rounded up to the bank, the rest to the other player.
- Cities & Knights: [separate official sheet](https://www.catan.com/sites/default/files/2025-07/Catan%20for%202%20-%20Cities%20and%20Knights.pdf); later. Seafarers: later.

**8. Computer.** Neutral pieces: put them where they block the other's best free corner or road, never your own plan. Forced trade when behind or level, the other has 4+ cards, and it holds 2 cards it doesn't need. Chase when the robber costs it 3+ pips. Discard a Knight only if it doesn't lose the army.

**9. Page.** Token count in each player card. One button "Tokens" -> sheet with three rows (what, price, Do it). After building: targets for the neutral piece in both neutral colours, title "Place a neutral road". `Roll` button says "Roll 1 of 2".

---

## 5. Fishermen (`scenario: 'fish'`)

**1. Components.** 6 fishing grounds (numbers 4, 5, 6, 8, 9, 10), 1 lake (2, 3, 11, 12). 29 fish tokens: 11x1, 10x2, 8x3, + 1 old boot = 30. Goal 10 (11 for the boot's owner).
5-6 players: +2 grounds (5, 9), +1 lake (4, 10), +14 tokens (4x1, 5x2, 5x3) = 43 + boot = 44 ([RB56 p.5](https://www.catan.com/sites/default/files/2025-04/CN3090%20CATAN%20%E2%80%93%20T%26B%205-6%20Expansion%20Rulebook.pdf#page=5)).

**2. Rules** ([RB p.9-10](https://www.catan.com/sites/default/files/2025-04/CN3089%20CATAN%20%E2%80%93%20T%26B%20Rulebook.pdf#page=9))
- The lake replaces the desert, never on the coast. The robber starts beside the board and comes in with the first 7 or Knight.
- Your **second** starting town at a ground or the lake: 1 token extra (one, even at both: NOT CONFIRMED).
- When a ground's or the lake's number falls, each town there draws 1 token and each city 2, starting with the active player, clockwise. Tokens are secret; the boot is shown at once and not replaced.
- Stock empty: shuffle the spent tokens in. (2020: if not enough for everyone, nobody gets any. Use 2025.) Both empty: no more tokens.
- **At most 7 tokens**, boot not counted. With 7 and more to come: once per turn you may discard 1 token and draw 1, then stop.
- The robber may stand on a lake (blocks all its numbers), not on a ground.
- Fish are not cards: no 7, no stealing, no trading.
- **On your turn, as often as you can pay** (each paid on its own, no change given): 2 = robber off the board; 3 = steal a random card; 4 = 1 resource of choice; 5 = a free road; 7 = a free development card.
- **Boot:** its owner needs 1 point more to win. On your turn, after rolling, give it to any player with at least as many shown points as you.
- Grounds and harbours never share an edge; a corner may have both.

**3. Set-up data**
```js
// numbers shuffled over the places; c = the three corners, ce = the two coast edges
GROUNDS_G = [ {c:[0,4,1],ce:[1,2]}, {c:[15,20,26],ce:[22,32]}, {c:[32,37,42],ce:[48,53]},
              {c:[48,51,52],ce:[67,68]}, {c:[38,43,47],ce:[54,62]}, {c:[3,7,11],ce:[6,10]} ]
GROUNDS_BIG = [ {c:[36,44,52],ce:[56,68]}, {c:[60,61,68],ce:[87,91]}, {c:[74,75,78],ce:[104,106]}, {c:[72,73,77],ce:[99,103]},
                {c:[27,35,43],ce:[40,52]}, {c:[11,18,19],ce:[17,21]}, {c:[1,4,5],ce:[2,4]}, {c:[0,3,2],ce:[1,3]} ]
INNER_G   = [4,5,8,9,10,13,14]                                   // lake + 6 random tiles
INNER_BIG = [4,5,8,9,10,13,14,15,16,19,20,21,24,25]              // 2 lakes + 12 random tiles
```
Checked: no corner is in two grounds, no ground edge is a harbour edge (with the harbours of 0.4). Terrain: normal set, desert(s) -> lake(s). Deal: put the lake(s) at random inner places, shuffle the rest over all other places. Numbers: normal set on the other tiles, no 6/8 touching (tiles only). Two lakes may touch (NOT CONFIRMED). Lake tile `hexNum` 0. `robber: -1`.

**4. State, moves, phases**
```js
fish: { spots: [{ n }...],          // index = place in GROUNDS
        lakes: [{ h, nums: [2,3,11,12] }],
        have: [[a,b,c]...],         // tokens of 1, 2, 3 per player. HIDDEN: hide() leaves the token count, mine() gives it back
        pile: [1,3,2,'boot'...],    // HIDDEN, count only
        used: [a,b,c],              // spent tokens, public
        boot: -1, swapped: [false...] }
```
- `on.produced(t)` (not on a 7): collect who draws; players in turn order; draw into the limit; a player at 7 with more to come and `!swapped` -> `E.ask 'tb.swapFish'` (`{ n: 1|2|3 }` or `{ skip: 1 }`). Lake blocked when `st.robber === h`. `swapped` resets on `turnStart` for all.
- Moves, `in: ['main','build']`: `tb.fishRobber {}`, `tb.fishSteal { from }`, `tb.fishCard { r }`, `tb.fishRoad { e }`, `tb.fishDev {}`; `tb.boot { to }` `in: ['main']`.
- **Which tokens pay:** the engine picks: smallest waste first, then as many small tokens as possible. One tap for the player; nothing worth choosing is lost.
- `wrap.wins`: `next() && (boot !== p || E.vp(st, p) >= st.rules.vp + 1)`.
Errors: `Need N fish`, `The robber isn't on the board`, `They have no cards`, `The bank is out of that`, `No road fits`, `No development cards left`, `Only to a player with as many points as you`.
A free card from 7 fish is like a bought one (not playable this turn; a point card counts).

**5. Hooks.** All there: `board`, `placed`, `produced`, `wins`, `hide`, `mine`.

**6. Tests**
1. Token sum (hands + pile + used + boot) is always 30 (44).
2. Ground 6 with a town and a city of two players: 1 and 2 tokens.
3. Lake: town gets 1 on each of 2, 3, 11, 12, nothing on 4 (one lake).
4. Robber on the lake: no fish on 2, 3, 11, 12; with 2 fish it leaves and the lake pays again.
5. Robber never may go to a ground; before the first 7 `robber === -1` and every tile pays.
6. 6 tokens, city draws 2: takes 1, is asked once, swap -> still 7. Second time in the same turn: not asked.
7. At 7 tokens a swap draws the boot: the player now has 6 tokens + the boot.
8. Pay 4 with tokens 3+3: 6 fish gone, no change. With 1+3+3: pays 1+3.
9. Boot owner on 10 points: no win; gives it away to a player on 10: wins at once. To a player on 9: refused.
10. Hidden point cards don't make the boot legal to give.
11. Steal with 3 fish from a player with 0 cards: not legal.
12. 5 fish with no roads left or no place: not legal; no fish lost.
13. Pile empty in the middle of a payout: used tokens shuffled in, the draw goes on.
14. A 7 with 8 cards and 7 tokens: 4 cards given back, fish untouched.
15. The other seats' `view()` shows only counts; the owner gets values in `me`.
16. Corner with harbour and ground: both work.

**7. Combine.** Variants: all (goal 11, boot 12 with harbour). 5-6: yes. Seafarers ([sheet](https://www.catan.com/sites/default/files/2025-07/The%20Fishermen%20of%20Catan%20-%20Seafarers.pdf)): lake must be surrounded by land, 5 fish also build a ship, 2 fish may remove the pirate; later. Cities & Knights ([sheet](https://www.catan.com/sites/default/files/2025-07/The%20Fishermen%20of%20Catan%20-%20Cities%20and%20Knights.pdf)): 7 fish = a progress card of choice; later. Other scenarios: part 10.

**8. Computer.** Value a corner's fish as about 0.5 card per expected token. Spend, in order: 7 fish (card) if within 3 points of winning or for largest army; 5 for a road it wants; 4 for the last missing card of a building; 3 when the leader has 4+ cards; 2 when the robber blocks it for 4+ pips. Never sit at 7 tokens: spend. Always give the boot to the highest player allowed.

**9. Page.** Fishing ground: a small V-shaped water piece with the number, drawn under the harbour layer in the bay. Lake: blue tile with four small numbers. Own hand: a fish chip "9 fish (5 tokens)". Button "Fish" -> sheet with five rows (cost, what, Do it; grey if not possible), then a tap on the board for road, player or resource. Boot icon in its owner's card; "Give boot" when legal.

---

## 6. Rivers (`scenario: 'rivers'`)

**1. Components.** A river of 4 tiles and one of 3; 12 bridges (3 each); gold (0.3); 1 "Richest" bonus (+1); "Poorest" marks (-2). Bridge = 2 brick + 1 wood. Goal 10. 5-6: third river (3 tiles), 6 bridges, 20 coins, 2 more Poorest marks ([RB56 p.6](https://www.catan.com/sites/default/files/2025-04/CN3090%20CATAN%20%E2%80%93%20T%26B%205-6%20Expansion%20Rulebook.pdf#page=6)).

**2. Rules** ([RB p.11-12](https://www.catan.com/sites/default/files/2025-04/CN3089%20CATAN%20%E2%80%93%20T%26B%20Rulebook.pdf#page=11))
- River tiles produce like their terrain. Swamps produce nothing and have no number.
- **Bridge sites** are the edges the river crosses, and where it meets the sea. No road may ever go there, also not in the set-up; only a bridge.
- A bridge must join your road, bridge or building and not run past somebody's building. It counts as a road for the longest road and for reaching corners. 0 points. At most 3. The Road building card can't build one.
- **Gold:** +1 for each road built on an edge of a river tile, +1 for each town on a corner of one (1, not more, if it touches several), both also in the set-up; +3 per bridge. City upgrades: 0.
- **Richest:** the player who alone has most gold: +1 point. Tie: nobody.
- **Poorest:** every player with the least gold: -2 points, all tied players. Checked at once after every change. At the start everybody has 0, so everybody is at -2 (2020 gives each player the mark at the start: [R20 p.10-11](https://www.catan.com/sites/default/files/2021-06/catan-t_b_2020_rule_book_200820.pdf#page=10)).

**3. Set-up data.** Remove 2 brick, 2 sheep, 2 ore, desert (5-6: 2 brick, 3 sheep, 3 ore, 2 deserts).
```js
RIVERS_G = [ { tiles: [[3,4],[8,1],[13,2],[17,SWAMP]], sites: [25,42,57,68] },     // [tile, kind]; last site = the mouth
             { tiles: [[5,4],[10,1],[15,SWAMP]],       sites: [29,46,53] } ]        // 7 sites
REST_G   = wood 4, brick 1, sheep 2, wheat 4, ore 1            // 12 tiles, shuffled over the other places
NUMS_G   = the normal 18 without 2 -> 17 numbers on the 17 tiles that aren't swamps; the tile with 12 also pays on 2
RIVERS_BIG = [ { tiles: [[13,4],[19,1],[24,2],[28,SWAMP]], sites: [26,38,51,52] },
               { tiles: [[8,4],[4,1],[1,SWAMP]],           sites: [35,46,45] },
               { tiles: [[15,4],[16,2],[17,2]],            sites: [77,98,106] } ]    // 10 sites
REST_BIG = wood 6, brick 3, sheep 3, wheat 6, ore 2            // 20 tiles
NUMS_BIG = the normal 28 on the 28 tiles that aren't swamps; no double number
```
Checked: 7 + 12 = 19, 10 + 20 = 30; kinds add up to the box minus the removed ones. 6/8 never touch. The robber starts on a swamp: use tile 17 (big: 28); the book lets you choose, the pictures differ.

**4. State and moves.** `rivers: { twelve: tileId|-1, bridges: [edge...] }` + `gold`. All public.
- `eOwner[e] = p` for bridges too, so roads, reach and route just work; `wrap.limit('road')` = `next() + own bridges`.
- Move `tb.bridge { e }`, `in: ['main','build']`, `costs.bridge = [1,2,0,0,0]`, `pieces.bridge.limit = 3`. `wrap.road`: false on every site. `legal` uses the base road rule without that wrap: write one function `joins(st, p, e)`.
- `on.built`: gold for `road` (tile of the edge is a river tile) and `settle`. Emit `E.built(st, p, 'tb.bridge', e)`.
- `points`: `Richest` +1, `Poorest` -2, computed from `gold` each time (no stored holder).
Errors: `Only a bridge can go there`, `No bridges left`, `Need 2 brick + 1 wood`, `That isn't a bridge site`, `Must join your roads or towns`.
UI note: a score can be 0 or below.

**5. Hooks.** HOOK 1 (2 on the 12), HOOK 6 (gold in trades), `board`, `built`, `road`, `limit`, `points`.

**6. Tests**
1. Start: all players show base points -2. First to get gold loses the mark at once.
2. Gold 3, 3, 1: nobody richest, third is poorest. 3, 1, 1: first +1, both others -2.
3. All equal at 5: all -2, nobody richest.
4. Set-up town at two river tiles: 1 gold. Set-up road between a river tile and another: 1 gold.
5. Road on a site: refused, also in the set-up and with the Road building card.
6. Bridge as the 5th piece in a row: longest road.
7. Bridge past an opponent's town: refused.
8. 15 roads and a bridge: the bridge is still allowed; 4th bridge refused.
9. Roll 2: the tile with the 12 pays (3-4 players). With the robber there: nothing. 5-6: 2 is an ordinary number.
10. Third gold purchase in a turn refused; next turn allowed.
11. Buying a card can make you poorest: points drop at once, no win afterwards with fewer than 10.
12. City upgrade on a river: no gold. Bridge at the mouth: 3 gold.
13. Friendly robber: a player at 3 buildings with the Poorest mark shows 1: protected.
14. 4 wood with a 2:1 wood harbour: 1 gold for 2 wood (2025).
15. Bridge edge damaged by the earthquake? A bridge may be chosen like a road; repair 1 wood + 1 brick (NOT CONFIRMED). FAQ only says a new bridge may join an undamaged road or a town.

**7. Combine.** Variants: all (robber to the desert = to a swamp). 5-6 yes. Seafarers ([sheet](https://www.catan.com/sites/default/files/2025-07/The%20Rivers%20of%20Catan%20-%20Seafarers.pdf)): a ship at a river tile +1 gold, none on the mouth; later. Cities & Knights ([sheet](https://www.catan.com/sites/default/files/2025-07/The%20Rivers%20of%20Catan%20-%20Cities%20and%20Knights.pdf)): gold buys resources only, 5 gold save a city; later.

**8. Computer.** Value: first road or town at the river early (leaving -2 is worth more than a town). Keep more gold than the poorest player; spend only what's above that + 1. Bridge when it opens a corner, or for gold when it holds 2 spare brick. In the last turns count: is +1 / -2 better than the 2 cards?

**9. Page.** River: a blue band through the middle points of its sites; swamp tile; empty sites as two small posts. Button "Bridge" beside Road (same tap targets, only sites). Gold chip in each player card, small "Richest" / "Poorest" tags. Gold sheet: Buy (5 kinds, "1 of 2 left") and Sell.

---

## 7. Caravans (`scenario: 'caravans'`)

**1. Components.** 22 wagons, 1 oasis tile. Goal 12. 5-6: +11 wagons (33), 2 oases, six starts ([RB56 p.7](https://www.catan.com/sites/default/files/2025-04/CN3090%20CATAN%20%E2%80%93%20T%26B%205-6%20Expansion%20Rulebook.pdf#page=7)).

**2. Rules** ([RB p.13-14](https://www.catan.com/sites/default/files/2025-04/CN3089%20CATAN%20%E2%80%93%20T%26B%20Rulebook.pdf#page=13))
- The oasis replaces the desert in the middle; it pays nothing. The robber starts beside the board. NOT CONFIRMED whether it may stand on the oasis: allow it (it blocks nothing).
- **If you built at least one town or city in your turn**, a voting round follows at its end: exactly 1 wagon, however many you built.
- **Voting:** the active player first, then clockwise, each bids once: any number of sheep and wheat, or nothing. 1 card = 1 vote. All bids go to the bank.
  1. Somebody has more votes than all others together: that player places the wagon.
  2. Otherwise each bidder puts all their votes on one place. The place with most votes gets the wagon.
  3. Tie between places: the player with most votes places it (any place). Tie there too, or no bids: the active player.
- **Where:** a wagon goes on an edge without a wagon (a road may be there). It starts a caravan at one of the oasis's three starts, pointing away, or continues a caravan at its front. No branches. Two caravans whose fronts meet become one: only one wagon continues. Nothing can go on: that caravan is finished. Coast edges are fine; an oasis edge only when a caravan comes back to it (FAQ).
- **Points:** a town or city between 2 wagons (at least 2 wagons on edges of its corner): +1.
- A road with a wagon on the same edge counts **2** for the longest road.

**3. Set-up data.** Oasis on tile **9**, `E.BIG`: **8** and **21**. Rest of the terrain and numbers as usual.
```js
STARTS_G   = [ {e:26, from:23, to:17}, {e:29, from:24, to:19}, {e:51, from:35, to:40} ]
STARTS_BIG = [ {e:13, from:14, to:7}, {e:47, from:30, to:38}, {e:31, from:23, to:24},      // oasis 8
               {e:60, from:48, to:40}, {e:94, from:64, to:71}, {e:78, from:57, to:58} ]    // oasis 21
```

**4. State, move, phases.** `caravans: { wagons: [{ e, from, to }...], left: 22, built: false, bids: null }`. Public.
```
places(st): every start whose edge has no wagon -> {e, from, to}
          + for every corner c that is the `to` of a wagon and the `from` of none: each edge at c without a wagon -> {e, from: c, to: other end}
          (list by edge + direction; drop doubles)
```
- `on.built('settle'|'city')` after the set-up: `built = true` (extra build step: keep the builder's seat, vote right after that seat's step).
- `on.turnEnd`: if `built`, `left > 0` and `places` not empty: `E.ask 'tb.bid'`.
- Phase `tb.bid`: one seat at a time in turn order, `{ s, w }` (0..own sheep, 0..own wheat). Bids are open and paid to the bank at once.
- Phase `tb.vote` (only case 2): bidders in turn order `{ e, from }`. The book lets players talk; we vote in order, openly.
- Phase `tb.wagon`: the placing seat, `{ e, from }`.
- `points`: `Beside caravans` = number of own buildings with 2+ wagon edges. `wrap.routes`: `w: 2` on a wagon edge. After placing: `E.updateLongest(st)`.
Errors: `You don't have those`, `A wagon must continue a caravan`, `There is already a wagon`.

**5. Hooks.** HOOK 3 (points after End), `routes`, `points`.

**6. Tests**
1. Two towns and a city in one turn: one voting round, one wagon.
2. Only a road or a card: no voting.
3. Bids 3, 1, 1: 3 > 2, first player places. Bids 2, 1, 1: no majority (2 = 2), voting.
4. Votes 2 on X, 1+1 on Y: tie between places -> the player with 2. Bids 2, 2 on two places: active player.
5. No bids: active player places, nobody pays.
6. A wagon on one of the three wrong oasis corners: refused.
7. Second wagon at a front: allowed; behind the front (a branch): refused.
8. Two fronts on one corner: one wagon goes on; after it, that corner is closed.
9. A front whose other two edges have wagons: finished. All finished: no voting rounds any more, no stuck game.
10. Town with 2 wagons +1, with 3 still +1, city 2 + 1 = 3 points.
11. 3 roads, two with wagons: length 5 -> longest road.
12. A wagon placed by another player gives me my 12th point: I win only on my own turn (at its start). The active player who gets it at the end of their own turn wins at once (HOOK 3).
13. 22 wagons used: no more voting.
14. Bank gets the bids; card total constant.
15. Set-up towns don't start a vote.

**7. Combine.** Variants: all (goal 13 with harbour; Robber flees = beside the board). 5-6 yes. Seafarers ([sheet](https://www.catan.com/sites/default/files/2025-07/The%20Caravans%20-%20Seafarers.pdf)): goal +2, ships count double too; later. Cities & Knights ([sheet](https://www.catan.com/sites/default/files/2025-07/The%20Caravans%20-%20Cities%20and%20Knights.pdf)): goal 15, bids in wood and brick; later.

**8. Computer.** Score each place: +10 per own building it brings to 2 wagons, -10 per building of others (more for the leader), +2 on own road, +3 when its front reaches a corner beside an own building. Bid: (best - average) / 4 cards, only spare sheep and wheat, at most 3; 0 if all places are about equal. Vote for the best place, or for the second best if that wins.

**9. Page.** Wagons as small carts beside the road on the edge, nose showing the direction. Bid panel: two steppers (sheep, wheat), "Bid" and "Pass", list of bids so far. Then tap one of the marked edges. Buildings with the bonus get a small +1 flag.

---

## 8. Barbarian attack (`scenario: 'attack'`)

**1. Components.** 36 barbarians (the 2020 list says 36, its picture 30: use 36), 24 knights (6 each), castle, gold, 26 cards: Knighthood 14, Swift knight 4, Capture 4, Treason 4. **Not used:** base cards, largest army, robber. Goal 12. 5-6: second castle, +12 barbarians, +12 knights, +20 coins; same 26 cards ([RB56 p.8-9](https://www.catan.com/sites/default/files/2025-04/CN3090%20CATAN%20%E2%80%93%20T%26B%205-6%20Expansion%20Rulebook.pdf#page=8)).

**2. Rules** ([RB p.15-19](https://www.catan.com/sites/default/files/2025-04/CN3089%20CATAN%20%E2%80%93%20T%26B%20Rulebook.pdf#page=15))
- **Set-up:** the second starting building is a **city**; 1 card per tile beside it.
- **7:** give back half as usual; then steal 1 random card from a player of your choice. No robber.
- **Cards** cost the usual, are played **at once**, as many per turn as you can pay. Pile empty: shuffle the used ones.
  - *Knighthood:* your knight on an empty castle edge. *Swift knight:* on any edge without a knight.
  - *Capture:* take 1 barbarian from a coast tile as a prisoner. None on the board: discard and draw another.
  - *Treason:* +2 gold; move 2 barbarians from two different coast tiles to two **other**, unconquered coast tiles. Missing ones come from the stock.
- **Attack:** right after every town or city built (not in the set-up): roll until you have three different totals that aren't 7. Each puts 1 barbarian on the coast tile with that number, if it has fewer than 3 and there is stock. A conquered tile's number counts as one of the three.
- **3 barbarians: conquered.** The tile pays nothing, gets no more barbarians, and nothing may be built on its edges and corners. Castle and desert can't be conquered.
- A building that touches **only** conquered tiles and the sea is conquered: no points, no harbour. (Beside the castle or desert it stays free.) Freed at once when a tile is freed.
- **End of your turn, 1: move knights** (optional). Each up to 3 edges, or up to 5 for 1 wheat. They pass over everything; the last edge must have no knight and must not be a castle edge. **A knight on a castle edge must move.**
- **2: check** every coast tile in fixed order: more knights on its 6 edges than barbarians (at least 1): victory.
  - One player involved: gets all barbarians as prisoners. Several: 1 each; if one is left over, to the player with most knights there, tie: highest die, and the loser of that die gets 3 gold. Too few: highest dice get them, the others 3 gold each.
  - **2 prisoners = 1 point**, an odd one 0.
  - The tile is freed.
  - **Losses, before the next tile:** roll a die: 1 or 6, 2 or 5, 3 or 4 pick one of the three pairs of opposite edges; involved knights there go back to their owners, 3 gold for each. The others may fight again at the next tile. (2020 paired the die as 1-4, 2-5, 3-6.)

**3. Set-up data**
```js
// 3-4 players (E.G). 0 = no number
NUMS_G = [3,8,0, 9,4,5,10, 12,6,10,8,11, 4,9,3,5, 0,6,2]
DESERT_G = 2; CASTLE_G = [16]
COAST_G = [12,7,3,0,1,6,11,15,18,17]                 // check order (clockwise from the 4 beside the castle)
COAST_KINDS_G = brick 2, wood 2, sheep 3, wheat 2, ore 1     // 10, shuffled over COAST_G
INNER_KINDS_G = brick 1, wood 1, sheep 1, wheat 2, ore 2     // 7, shuffled over [4,5,8,9,10,13,14]
// 5-6 players (E.BIG)
NUMS_BIG = [12,9,3, 4,5,10,8, 5,11,6,3,0, 0,8,10,4,6,0, 0,3,8,11,9, 6,4,9,10, 2,5,11]
DESERT_BIG = [11,18]; CASTLE_BIG = [12,17]
COAST_BIG = [7,3,0,1,2,6,22,26,29,28,27,23]          // starts at the 5 beside castle 12
COAST_KINDS_BIG = brick 3, wood 3, sheep 2, wheat 2, ore 2   // 12
INNER_KINDS_BIG = brick 2, wood 2, sheep 3, wheat 4, ore 3   // 14, over [4,5,8,9,10,13,14,15,16,19,20,21,24,25]
SIDES = { 1: 5, 2: 0, 3: 1, 4: 4, 5: 3, 6: 2 }       // die -> side for E.edgeOf(g, h, side); 1&6, 2&5, 3&4 are opposite
```
Checked: 17 numbers (normal set minus one 11) and 26 (minus one 2 and one 12). Coast numbers are all different with 3-4 players; with 5-6 there are two 5s (tiles 7, 28) and two 9s (1, 22): **one roll of 5 or 9 puts a barbarian on both**, so 3 to 5 per attack.
**Start:** 1 barbarian on the coast tile with 2 and on the one with 12 (tiles 18, 7; big 27, 0). For 5-6 the book doesn't repeat this: NOT CONFIRMED, do the same.

**4. State, moves, phases**
```js
attack: { barb: [count per tile], stock: 34,           // 36 - 2 (big 48 - 2)
          knights: [{ p, e }...],                      // max 6 per player; one per edge
          pris: [0,0,0], deck: ['K','S','C','T'...] /* HIDDEN, count only */, used: [...] }
```
- `wrap.deck`: `[]` (no base cards). Own move `tb.card {}`, `in: ['main','build']`, cost = dev: pay, draw, show, `E.ask` its phase.
- Phases: `tb.knight { e }` (Knighthood: free castle edges; Swift: all free edges), `tb.capture { h }`, `tb.treason` (steps in `d`: from, from, to, to, each `{ h }`; `{ h: -1 }` = from the stock, only when fewer than two other tiles have barbarians), `tb.rob { from }` (after a 7), `tb.march` (end of turn).
- `tb.march`: `{ k: edge now, e: edge to, w: 0|1 }` or `{ done: 1 }`. Data: which knights moved. Distance = steps between edges sharing a corner. List `w: 0` for distance 1-3, `w: 1` for 4-5 with wheat in hand. `done` isn't legal while an own knight on a castle edge can still move.
- On `done`: `check(st)` runs all tiles by itself with `E.die`; log one line per victory.
- `on.placed`: `if (step >= st.n) st.vLevel[v] = 2`. `wrap.robberOn: false`; after the discards `E.ask 'tb.rob'` (wrap `seven`: `next()`, then ask; the ask waits until the discards are done).
- `wrap.blocked`: tile with 3 barbarians. `wrap.road` / `wrap.town`: false on edges / corners of a conquered tile. A **city** on such a corner is forbidden too: no question gives the corner (HOOK 7). `points`: `Prisoners` floor(n/2); `Conquered` = minus the points of conquered buildings. `wrap.rate`: recount harbours without conquered buildings.
- `robber: -1`.
Errors: `That tile is conquered`, `No knight there`, `Too far`, `A knight already stands there`, `Knights can't stop at the castle`, `Move your knights away from the castle first`, `Need 1 wheat`, `No knights left`.
NOT CONFIRMED: Knighthood/Swift knight with all 6 knights out, or all castle edges full: the card is spent without effect. A tie on the leftover prisoner with three players: 3 gold to each loser.

**5. Hooks.** HOOK 3, 6, 7; `deck`, `placed`, `built`, `seven`, `robberOn`, `blocked`, `road`, `town`, `rate`, `points`.

**6. Tests**
1. City on the second placement, 1 card per tile (not 2).
2. Town built: exactly 3 different totals, never a 7. In the set-up: no attack.
3. Total of a conquered tile: counts, nobody lands, no re-roll.
4. Stock 1: only one lands. Stock 0: no attack.
5. Third barbarian: tile stops paying at once; its corner refuses town, city, road.
6. Coast town with one free tile beside it: not conquered. Corner with only that tile and the sea: conquered, points gone, 3:1 harbour gone.
7. Town beside the castle and a conquered tile: not conquered.
8. The builder's own new town can be conquered by its own attack. If the building gave the 12th point the game is over **before** the attack ("at any point during your turn", RB p.19; the exact moment is NOT CONFIRMED). Needs `E.checkWin` first in `on.built` (HOOK 3).
9. A conquered town still stands there: opponents' roads still can't pass it (NOT CONFIRMED).
10. 2 barbarians, 2 knights: nothing. 3 knights: victory.
11. Me 2 knights, B 1, against 2 barbarians: 1 prisoner each. Me 1, B 1 against 1 barbarian: highest die gets it, the other 3 gold.
12. Me 3 knights, B 1 v 3 barbarians: 1 each, leftover to me.
13. One knight between two coast tiles counts for both; if lost at the first, it's missing at the second.
14. Losses: die 4 removes only knights on sides 1 and 4 of that tile.
15. 3 prisoners = 1 point, 4 = 2.
16. Castle knight: `done` refused until it moved; it may pass other knights and castle edges.
17. 5 edges cost 1 wheat for each knight; 3 edges nothing.
18. Capture with an empty coast: next card, no cost. Capture from a conquered tile frees it.
19. Treason with barbarians on one tile only: one from there, one from the stock. Never onto a source tile, a tile with 3, castle or desert.
20. A 7 with nobody else holding cards: no question.
21. Barbarians: board + stock + prisoners = 36 (48). Big: a 5 lands on tiles 7 and 28.
22. Everything on the coast conquered: attacks end after 3 rolls, no endless loop.

**7. Combine.** Variants: harbour (13), events (changes in part 3), two (part 4); friendly has no effect. 5-6 yes. Seafarers ([sheet](https://www.catan.com/sites/default/files/2025-07/Barbarian%20Attack%20-%20Seafarers.pdf)) and Cities & Knights ([sheet](https://www.catan.com/sites/default/files/2025-07/Barbarian%20Attack%20-%20Cities%20and%20Knights.pdf), goal 13, 3 prisoners = 1 point): later.

**8. Computer.** Cards: buy whenever it has the cards and fewer than 4 knights, or a tile beside it has 2+ barbarians. March: for each coast tile, need = barbarians + 1 - knights there; fill the cheapest tile first, own tiles double; join a fight that will be won. Castle knights go to the nearest coast edge between two coast tiles. Swift knight / Capture: the tile that hurts it most. Treason: away from its own tiles, onto the leader's.

**9. Page.** Barbarians: up to 3 small grey figures on the tile; conquered tile dimmed, number crossed out, its buildings lying down. Knights in player colour on the edges. After a card: big card for a second, then targets. End of turn: panel "Move knights" with Done; tap a knight, reachable edges light up, those for 1 wheat in another colour. Fights are told in the log and one effect per tile. Player card: knights left, prisoners, gold.

---

## 9. Traders (`scenario: 'traders'`)

**1. Components.** 3 trade tiles (castle, quarry, glassworks), 36 goods tokens (12 per tile), 3 barbarians, a wagon and a wagon track per player, gold (start 5). 25 cards: Knight 16, Road building 3, Swift journey 3, points 3 (2025; the 2020 list has 15 knights and one point card is called Quarry). **Not used:** longest road, robber, base cards. Largest army **is** used (only longest road is removed). Goal 13. 5-6: 7 trade tiles, +18 tokens, +12 cards (6 Knight, 3 Road building, 3 Swift journey: [R2056](https://www.catan.com/sites/default/files/2024-03/Catan%20T%26B%205-6%202020%20Rules%20240313.pdf)), +20 coins, still 3 barbarians, 37 tiles ([RB56 p.10-11](https://www.catan.com/sites/default/files/2025-04/CN3090%20CATAN%20%E2%80%93%20T%26B%205-6%20Expansion%20Rulebook.pdf#page=10)).

| Trade tile | Wants | Gives (tokens 3-4 players / 5-6) |
|---|---|---|
| Castle | glass, marble | tools 6 / 9, sand 6 / 9 |
| Quarry | tools | marble 6 / 9, sand 6 / 9 |
| Glassworks | sand | glass 6 / 9, tools 6 / 9 |

| Track column | 1 | 2 | 3 | 4 | 5 |
|---|---|---|---|---|---|
| Movement points | 4 | 5 | 6 | 7 | 7 |
| Drives off a barbarian with | - | 6 | 5-6 | 4-6 | 3-6 |
| Gold per delivery | 1 | 2 | 3 | 4 | 5 |
| Price to get here | - | wood, sheep, ore | wood, sheep, ore | 2 wood, sheep, ore | 2 wood, sheep, ore |

Column 5: +1 point. Read from the picture on [RB p.22](https://www.catan.com/sites/default/files/2025-04/CN3089%20CATAN%20%E2%80%93%20T%26B%20Rulebook.pdf#page=22).

**2. Rules** ([RB p.20-24](https://www.catan.com/sites/default/files/2025-04/CN3089%20CATAN%20%E2%80%93%20T%26B%20Rulebook.pdf#page=20))
- **Set-up:** second building is a city, 1 card per tile beside it; the wagon starts there.
- **2 or 12:** roll again (3-4 players). With 5-6, 2 and 12 are normal numbers.
- **7:** give back half; then move 1 barbarian to an edge without one. A road there: steal 1 random card from its owner.
- **Roads** may go on a trade tile's inner paths (from its land corners to the middle), not on its three sea edges, and yes where a barbarian stands. No town in the middle; towns on its land corners are fine.
- **Cards** follow the base rules (one a turn, not the turn you buy). *Knight:* like the 7 without giving back; counts for the largest army. *Swift journey:* after moving your wagon, move it again (with fresh movement points and again up to 1 wheat).
- **Upgrade** while building, any number of times: pay, go one column right.
- **End of turn: move the wagon** (optional), corner to corner:
  - no road 2 points; own road 1; somebody else's road 1 + 1 gold to the owner; barbarian there: +2.
  - Once per move 1 wheat = +2 points; also after you already moved. Points aren't saved.
  - Entering a middle ends the move. If the tile wants your token: deliver it: +1 point, gold from your column. Then, if you carry nothing, take the top token there. One token at a time.
  - Delivering is a choice in 2025, a duty in 2020. Do it automatically: there's no reason not to.
- **Drive off:** from column 2, standing next to a barbarian's edge: roll a die; in range: put it on any edge without a barbarian, no stealing. One try per barbarian per turn. Go on moving either way. Not once the move has ended (FAQ).

**3. Set-up data, 3-4 players (`E.G`).** Remove 1 sheep, 1 wheat, desert; numbers without 2 and 12.
```js
TRADE_G = [ { h: 7,  k: 'castle', closed: [39,33,23], in: [16,22,28,33] },    // closed = sea edges, no roads; in = corners with an inner path
            { h: 2,  k: 'quarry', closed: [5,9,4],    in: [5,9,10,14] },
            { h: 18, k: 'glass',  closed: [65,71,70], in: [41,45,46,49] } ]
BARB_G  = [14, 41, 52]                                 // edges
KINDS_G = wood 4, brick 3, sheep 3, wheat 3, ore 3     // 16 tiles, 16 numbers: 3,3,4,4,5,5,6,6,8,8,9,9,10,10,11,11
```
**5-6 players: own board of 37 tiles**
```js
const m = E.mapBoard(['   q a a g', '  a d a a a', ' a a a a a a', 'g a a c a a q', ' a a a a a a', '  a a a d a', '   q a a g']);  // rows 4-5-6-7-6-5-4; ids 0-36
NUMS_37 = [0,6,10,0, 4,0,3,12,8, 3,5,10,5,9,11, 0,8,12,0,2,6,0, 11,9,4,9,5,3, 6,2,11,0,4, 0,10,8,0]
TRADE_37 = castle 18; quarry 0, 21, 33; glass 3, 15, 36; deserts 5, 31
closed   = tile 0: [8,0,1], tile 36: [123,131,130]      // the other five have all six inner paths and no closed edges
BARB_37  = [19, 72, 107]                                 // between tiles 2|7, 16|22, 31|32
PORTS_37 = [2, 7, 28, 90, 123, 129, 124, 103, 62, 29, 8] // 11 harbours
KINDS_37 = all 28 land tiles of the 5-6 set: wood 6, brick 5, sheep 6, wheat 6, ore 5
```
Checked: 28 numbers = the full 5-6 set, 37 = 28 + 7 + 2, harbours share no corner. Tiles of one kind share one token pile.

**4. State, moves, phases**
```js
traders: { barb: [e,e,e],                   // edge ids, inner paths too
           inner: [owner...],               // 6 per trade tile (tile index c, corner i 0-5 of hexVerts); -1 free, -2 no path
           wagon: [node...], col: [1,...], load: [null|'tools'|'sand'|'glass'|'marble'...], done: [0,...],   // done = delivered
           piles: { castle: [...], quarry: [...], glass: [...] } }   // HIDDEN: counts only; `load` is public
```
Numbering: **edge id** = board edge, or `E.length + 6*c + i` for inner path i of trade tile c. **Node** = corner, or `V.length + c` for the middle of tile c. One function `ends(id) -> [node, node]` and `at(node) -> [ids]` for all code.
- Base `road` covers board edges; inner ones by own move `tb.path { c, i }`, `in: ['main','build']`, normal road cost. `wrap.road`: `next()`, never on `closed`, and also yes when an own inner path ends at one of its corners (and `pass`). `wrap.town`: also yes with an own inner path there. `wrap.limit('road')`: `next() - own inner paths`. Road building must allow inner paths: use own card `TR` with a phase like in part 3.
- `wrap.routes`: `[]` (no longest road).
- `wrap.deck`: `TK` x16, `TR` x3, `TJ` x3, `V` x3. `TK.play`: knights + 1, largest army as in the base, `E.ask 'tb.barb'`. `TJ.play`: sets `swift = true` (pre-declared; the second move comes right after the first this turn). With HOOK 4 it can be offered after the first move instead, which is the real rule.
- `on.rolled`/`wrap.dice`: 2 and 12 rolled again (3-4 players) inside `dice`. `wrap.robberOn: false`; after a 7 ask `tb.barb`.
- Move `tb.upgrade {}`, `in: ['main','build']`.
- Phases: `tb.barb { b, e }` (b = index; not onto an edge with a barbarian, so not where it stands) with the steal done inside; `tb.wagon` with data `{ mp, wheat, tried: [], again }` and moves `{ to: node }` (one step), `{ wheat: 1 }`, `{ off: b }`, `{ stay: 1 }`; `tb.push { e }` after a successful die.
- `points`: `Deliveries` done[p], `Full wagon` 1 at column 5.
Errors: `No road on the sea side of a trade tile`, `No town in the middle`, `Not enough movement`, `Need 1 gold for that road`, `Once a turn`, `You already tried this one`, `Upgrade your wagon first`, `A barbarian is already there`, `The wagon can't get better`.
NOT CONFIRMED: barbarians on inner paths (the 2020 text calls them paths: allowed) and on closed edges (allowed); wagons along closed edges (only roads are forbidden: allowed, 2 points); an empty pile (nothing is taken; the 5-6 text only shares piles).

**5. Hooks.** HOOK 3, 4, 6; `dice`, `deck`, `cards`, `road`, `town`, `limit`, `routes`.

**6. Tests**
1. Start: city, wagon on it, 5 gold, 1 card per tile.
2. 3-4 players: 2 or 12 never reaches paying out; 5-6: it pays.
3. Column 1: four own roads = 4 points. No road + two other roads = 4 points and 2 gold.
4. Other's road with 0 gold: not listed. Own road with a barbarian: 3 points.
5. No road with a barbarian: 4 points; with 3 left: refused, the wagon can't stop half way.
6. Wheat after using all points: 2 more; second wheat refused.
7. Entering a middle ends the move also with points left; no driving off afterwards.
8. First visit without a load: no gold, takes a token. Wrong tile with a load: nothing, keeps it, no new token.
9. Deliver tools at the quarry in column 3: +1 point, +3 gold, new token at once.
10. The new token may be wanted by the same tile? Impossible by the table: test that no tile gives what it wants.
11. Starting next turn from the middle: leaving costs like any inner path.
12. Drive off in column 1: refused. In column 2 with a 5: fails, the wagon goes on; second try at the same barbarian refused, at another allowed.
13. Barbarian moved by a 7 onto a road: its owner loses 1 random card; onto my own road: nothing; owner without cards: nothing.
14. Road on a closed edge refused; town on a corner between a trade tile and land allowed; on the two pure sea corners impossible (no road can reach them) except in the set-up: forbid them there too (`setupSpots`), NOT CONFIRMED.
15. Two own inner paths join in the middle: from there a third is allowed.
16. No longest road points with 8 roads. Largest army with 3 Knights: 2 points.
17. Fourth upgrade: +1 point; a fifth refused.
18. Swift journey: 2 moves, wheat once in each.
19. 13th point by delivery at the end of the turn: wins before the next player's turn.
20. Tokens: piles + loads + delivered = 36 (54). `view()` never shows a pile's order.
21. Board of 37 tiles: 28 numbers, every harbour can be reached.

**7. Combine.** Variants: harbour (14), events (part 3), two (part 4); friendly no effect. 5-6 yes. Seafarers ([sheet](https://www.catan.com/sites/default/files/2025-07/Traders%20and%20Barbarians%20-%20Seafarers.pdf): goal +3, wagons cross water) and Cities & Knights ([sheet](https://www.catan.com/sites/default/files/2025-07/Traders%20and%20Barbarians%20-%20Cities%20and%20Knights.pdf): goal 15): later.

**8. Computer.** Target = the nearest tile that wants its load (no load: the nearest that gives something wanted close by). Dijkstra over nodes with cost = movement points (+0.5 per gold). Go as far as it can along it, stop on a corner. Wheat only if it reaches the middle this turn. Drive off when the barbarian is on its path. Roads: build where the path between two trade tiles has none. Upgrade at columns 1-3 before the third city. Barbarian: onto the leader's most used road, never on its own path. Keep 2 gold.

**9. Page.** Trade tiles with a small house and their inner paths; closed edges with a small red x while placing roads. Wagons = carts on corners; several share a corner in a fan. End of turn: panel "Wagon: 5 points left", buttons `+2 for 1 wheat`, `Stop here`; reachable next corners light up, **or tap any reachable corner and the shortest way is taken step by step** (one tap for a whole trip matters on a phone; show the price "3 points, 1 gold" first). Own box: load icon and where it's wanted (that tile glows), column, price of the next upgrade.

---

## 10. Mixing

**First release: any variants (1-4) together + at most one scenario.** The switchboard:

| | friendly | harbour | events | two | 5-6 | Seafarers | C&K |
|---|---|---|---|---|---|---|---|
| base | yes | yes | yes | yes | yes, not `two` | friendly, harbour, events | friendly*, harbour, events |
| fish, rivers, caravans | yes | yes | yes | yes | yes | later | later |
| attack, traders | no effect | yes | yes | yes | yes | later | later |

\* not on the official list. `two` is never possible with 5-6.

**Two scenarios at once** is official for all ten pairs, each with its own sheet at `https://www.catan.com/sites/default/files/2025-07/<A>%20-%20<B>.pdf` (names: `The%20Fishermen%20of%20Catan`, `The%20Rivers%20of%20Catan`, `The%20Caravans`, `Barbarian%20Attack`, `Traders%20and%20Barbarians`). Main changes, for later:
- Fish + rivers: no lake; 6 fish = a bridge. Fish + caravans: the lake takes a forest's place beside the oasis, goal 12.
- Fish + attack: no lake; 2 fish move a knight up to 5. Fish + traders: no lake; 2 fish instead of the wagon's wheat.
- Rivers + caravans: wagons may stand on bridge sites. Rivers + attack: no Poorest mark. Rivers + traders: crossing without a bridge 3 points; somebody's bridge 1 point + 2 gold.
- Caravans + attack: only two starts. Caravans + traders: goal 15, no double roads. Attack + traders: goal 14, own board.

Refuse a mix in `on.rules` with `These can't be played together`, and grey it out in Settings.

## 11. Whole-game tests
`playRandom` and `playComputers` from `tests/x-base-kit.cjs`, 200 computer games in all, spread over: each of 1-3 alone, `two` alone and with each scenario, each scenario with 3, 4, 5 and 6 players, each scenario with harbour + events. In every state check: cards in hands + bank = 19 per kind (24 with 5-6), the piece limits, the token / barbarian / wagon sums above, `view()` without hidden fields, JSON copy equal.
