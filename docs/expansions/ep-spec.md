# Explorers (`ep`): rules spec for the builder

**What this is.** An original explore-the-sea mode for our game. How it plays follows the Explorers & Pirates expansion, checked against its official rules on 2026-12-26 and written here in our own words. **The boards, scenario names, mission names, page text and art are ours.** Do not trace the printed maps, copy rulebook sentences, or use its names, logos or pictures on the page.

**Which edition.** The current one: 6th edition, 2025. Older-edition differences are marked "5th:".

Sources, used as tags below:
- **[R6]** [6th ed. rulebook](https://www.catan.com/sites/default/files/2025-04/CN3085%20CATAN%20%E2%80%93%20E%26P%20Rulebook.pdf)
- **[M6]** [6th ed. mission guide](https://www.catan.com/sites/default/files/2025-04/CN3085%20CATAN%20%E2%80%93%20E%26P%20Missions.pdf)
- **[B6]** [6th ed. 5-6 players](https://www.catan.com/sites/default/files/2025-04/CN3086%20CATAN%20%E2%80%93%20E%26P%205-6%20Expansion%20Rules.pdf)
- **[R5]** [5th ed. rules, 2020](https://cdn.shopify.com/s/files/1/0635/0569/4940/files/catan_e_p_2020_merged_200707.pdf), **[B5]** [5th ed. 5-6 players](https://cdn.shopify.com/s/files/1/0635/0569/4940/files/catan_e_p_5-6_2020_rules.pdf)
- **[FAQ]** [official FAQ](https://www.catan.com/faq/explorer-pirates)
- **[CK]** [with Cities & Knights](https://www.catan.com/sites/default/files/2025-08/ExplorersPirates%20w%20CnK_0.pdf), **[TB]** [with Traders & Barbarians](https://www.catan.com/sites/default/files/2025-08/ExplorersPirates%20w%20TnB.pdf), **[SF]** [with Seafarers](https://www.catan.com/sites/default/files/2025-08/CATAN%20-%20E%20%26%20P%20combination%20with%20Seafareres%20_old.pdf)

**NOT CONFIRMED** = the sources don't settle it; the choice given is ours. **original** = designed here.

Words used: *port town* (harbour settlement, 2 points), *hold* (a ship's cargo space), *dock space* (a port town's cargo space), *settler*, *crew*, *pirate*, *hideout* (pirate lair on a gold field), *shoal* and *catch* (fish), *spice village* and *sack*, *guild island* (the delivery island). Working names; Tim can change them.

---

## 1. Pieces, costs, limits, points

### Costs, in engine order `[wood, brick, sheep, wheat, ore]`
| Build | Cost | Notes |
|---|---|---|
| Road | `[1,1,0,0,0]` | as base |
| Settlement | `[1,1,1,1,0]` | as base |
| Settler | `[1,1,1,1,0]` | same price as a settlement [R5 p5] |
| Port town | `[0,0,0,2,2]` | replaces your own coastal settlement [R5 p5] |
| Ship | `[1,0,1,0,0]` | [R5 p3] |
| Crew | `[0,0,1,0,1]` | not in scenario 1 [R5 p6] |
| Ship boost | `[0,0,1,0,0]` | +2 moves, movement phase only [R6 p10] |

### Pieces per player
15 roads, 5 settlements, 4 port towns, 3 ships, 2 settlers. From scenario 2 also 9 crews, 1 pirate and one marker per mission. Start with 2 gold. [R6 p2-3]

- No cities, development cards, longest road, largest army, robber or base harbours. [R5 p3]
- Shared supply: 19 of each resource, 6 catches, 24 sacks (sacks matter only as "one per player per village").
- Gold is public. The box has a fixed number of coins; what happens when they run out is NOT CONFIRMED. **Choice: unlimited.**
- Gold is not a resource. It never counts toward the 7-card discard. [FAQ]

### Points
Settlement 1, port town 2, mission track points (section 3), and +1 for leading each mission. Settlers, ships, crews and gold are worth nothing. [FAQ]
Everyone starts on 3 (one port town, one settlement).

| Scenario key | Working name (original) | Missions | Points to win | Players |
|---|---|---|---|---|
| `s1` | First Crossing | none | 8 | 2-4 |
| `s2` | Hideouts | hideouts | 12 | 2-6 |
| `s3` | Full Nets | hideouts, fish | 15 | 2-6 |
| `s4` | Spice Run | fish, spice | 15 | 2-6 |
| `s5` | The Whole Voyage | all three | 17 | 2-6 |

Goals: [M6], [R6 p15]. No different goal for 5-6 players is given; keep these.

### 5-6 players
- 24 of each resource, 8 catches, 36 sacks, 8 hideout tokens, larger board. [B6]
- Six players use the engine's six colours; per-player pieces don't change.
- Turn order differs by edition. **6th:** "paired players": after player 1's turn, the player three seats to the left also takes an action phase and a movement phase, with no player trades, and may win in it. [B6] **5th:** a special build round after each turn: build only; no trading, no buying with gold, no ship moves. [B5 p5]
- **Choice: use the 5th-edition special build round**, because the engine already has it (`phase: 'build'`) and our base 5-6 game works that way. Paired turns can come later as an option. Flag for Tim.
- Scenario 1 is not offered to 5-6 players. [B5 p1]

---

## 2. Rules in order of play

### 2.1 Tile types and geometry
Tile codes in `st.hexRes`: `0-4` as base, `-2` sea, `5` gold field, `6` shoal, `7` spice village, `8` guild island, `9` unexplored. `-1` (desert) is never used. Shoals and the guild island count as **sea**. [M6 p15]

- **Sea route** = an edge with a known sea tile on at least one side, or an edge on the outside of the map. [R5 p3] An edge between two land tiles, or between two unexplored tiles, is not a sea route.
- A ship sits on an edge. It **touches** the edge's two corners, and every tile that has one of those corners.
- Roads, ships and coasts are independent: one coastal edge can hold a road and two ships. [FAQ]
- **Coastal corner** = a corner with a known sea tile, or with fewer than 3 tiles.

### 2.2 Setup
**Scenario 1:** fixed start (section 4), no choices. Each player takes one card per tile next to their *settlement*.

**Scenarios 2-5** [R6 p7]:
1. Snake order, forward pass: each player places a **port town** on a marked harbour corner of the home island. (Ours, 2026-12-30: with six players, a corner that would leave a later player no harbour corner at all is not offered; five port towns on every third corner used to freeze the game.)
2. Snake order, backward pass: each player places a **settlement** on any home-island corner. Distance rule applies to both.
3. From the first player, clockwise: each places a road next to their settlement, then a ship **with a settler aboard** on a sea route next to their port town. (5th: starts with the last player to place.)
4. Each player takes one card per tile next to the *settlement*, none for the port town.

**Two players** [R6 p7]: add neutral pieces that only block. After both port towns: first then second player each place a neutral port town on a harbour corner. After both settlements: second then first player each place a neutral settlement. Neutral pieces never produce, score or trade. In scenario 1 the unused seats' port town, settlement and road stay on the board; their ships do not. [M6 p5]

### 2.3 Production
- Roll two dice. Each settlement **and each port town** gives 1 card per matching tile. A port town never gives 2. [R5 p5]
- A cleared gold field gives 2 gold per building on it. [R6 p8]
- **Consolation gold:** on any roll but 7, each player who received **no resource card** gets 1 gold. This applies to every player, not just the roller, and still applies if they received gold from a gold field. [FAQ]
- Bank short of a resource: base rule. If that leaves someone with no card, they get the 1 gold: NOT CONFIRMED, our choice.

### 2.4 Rolling a 7
1. Everyone with more than 7 resource cards discards half, rounded down.
2. Scenario 1: nothing else happens.
3. Scenarios 2-5: the roller places their pirate (2.9). No consolation gold on a 7.

### 2.5 Action phase
Trade and build in any order.
- **Bank 3:1:** three of one resource for one different resource, or for 1 gold. No limit. [R5 p3]
- **Buy with gold:** 2 gold for any 1 resource, **at most twice a turn**. [R5 p3]
- **Quick sale** (with spice villages): 1 resource for 1 gold, once per village of that kind you befriended. This is on top of the two gold purchases. [FAQ]
- **Players:** gold may be on either side of a trade, mixed with cards. [R6 p9]

Building:
- **Road:** base connection rule. At least one side must be explored land, and no side may be unexplored, a live hideout, or a spice village where you have no crew. A road may *end* at a corner of an unexplored tile; it never explores. [R5 p5]
- **Settlement:** base rule (your road, distance rule). None of the corner's tiles may be unexplored, a live hideout, or an unbefriended village.
- **Port town:** upgrade your settlement on a coastal corner. The settlement returns to your supply. [R5 p5]
- **Ship:** on a sea route next to your port town, with fewer than 2 ships on it, touching no unexplored tile. If all 3 ships are out, first remove one of them; its cargo is lost. [R5 p3] The pirate doesn't stop building. [R5 p7]
- **Settler / crew:** into space in your port town, or in your ship on a sea route next to your port town. If there is no room anywhere, you may throw away cargo to make room. [R6 p10]

Guild island: no roads on its sea-only edges and no buildings on its sea-only corners. Its shared edge and corners with the home island are normal. [R5 p13]

### 2.6 Movement phase
Starts when the player says so. After that: no trading and no building, except landing a settler. The only card that can be spent is sheep for a boost. [FAQ]

- Each ship has **4 moves**; one move = one edge to an adjoining sea route. Turning back is allowed.
- **Boost:** 1 sheep gives one ship +2 moves, once per ship per turn. It can be bought part-way through that ship's trip.
- Finish one ship before moving the next.
- At most 2 ships on an edge. Passing a full edge is fine; stopping there is not. [R5 p4]
- A ship built this turn may move this turn. [R5 p7]
- Loading, unloading and missions cost no moves and may happen mid-trip.

### 2.7 Cargo
A hold or dock space is one of: empty; 1 settler; 1 catch; or up to 2 small pieces (crews and sacks in any mix). [R6 p9]
- A ship touching your own port town may load, unload or swap. Ship-to-ship goes through a port town. [R5 p6]
- Catches and sacks may be left in a port town. [FAQ]
- You may throw cargo back to the supply. [R5 p4]
- **Choice:** cargo actions stay available for all your ships for the whole movement phase, including ships that finished moving. Supported for fish by [FAQ]; NOT CONFIRMED for the rest.

### 2.8 Exploring
After **each** move, if the ship touches an unexplored tile it must explore. [R6 p12]
1. Reveal the tile.
2. Ordinary land: draw a number from that region's stack. Take 1 card of its type.
3. Gold field: put a face-down hideout token on it. Village: put one sack per player on it.
4. Anything that isn't ordinary land: take 2 gold.
5. The ship's movement ends. It can still do cargo and mission actions.

NOT CONFIRMED, our choices:
- Touching several unexplored tiles at once: the player picks **one**. (On a hex map one step from clear water touches one new tile at most, so this never comes up; a test proves it. The code handles it anyway.)
- A ship that starts next to an unexplored tile explores nothing until it moves; it must still touch one after moving.
- The bank has none of the reward card: take 2 gold instead.

### 2.9 Landing a settler
If a ship with a settler touches a legal corner of explored land, you may settle there: ship and settler return to your supply, and one of your settlements goes on the corner, free. Distance rule and the blocked-tile rules in 2.5 apply; no road is needed. You must have a settlement piece left. You may do this right after exploring that tile. [FAQ]
Your first settlement in each unexplored region can only come this way; that follows by itself from the road rule.

### 2.10 The pirate (scenarios 2-5)
Each player has one pirate; at most one is on the board.
- **Placing:** on a known sea tile (shoals included) that does **not** touch the home island, isn't the guild island, and isn't the tile the pirate stood on before. (5th: when replacing someone else's pirate you could reuse its tile. 6th says a different tile. Use 6th.) [R6 p8] The printed game also bans its outer frame; our boards have no frame tiles.
- **Stealing:** choose one opponent with a ship on that tile's edges. Take 1 random card; if they have no cards, 1 gold. Buildings don't matter. [R5 p7]
- **Shoal:** if the pirate lands on a catch, the catch goes back to the supply. Catches in holds are safe. [R5 p13]
- **Toll:** moving a ship onto, along or off an edge of an opponent's pirate tile costs 1 gold to the supply, once per ship per turn. No gold = illegal move. Your own pirate never charges you. [R5 p7]
- **Chasing:** in your movement phase, each of your ships that has not moved this turn and touches a corner of the opponent's pirate tile may roll one die, once. A 6 succeeds (plus 5 and/or 4 with village powers). On success, return that pirate, place your own and steal. Ships that tried may move afterwards. [R5 p8]

### 2.11 End of turn
Resolve captured hideouts (3.1), check for a win, then the next player. You win only on your own turn, at the moment you reach the goal. [R6 p15] Points gained on someone else's turn count at the start of your next turn; `roll()` already checks.

---

## 3. Missions

**Tracks.** Everyone starts at step 0. Points are the total for the step reached, not a sum. [read from the printed track pictures in R5, overview p3 and rules p8]

| Step | 0 | 1 | 2 | 3 | 4 | 5 | 6 | 7 |
|---|---|---|---|---|---|---|---|---|
| Hideouts | 0 | 1 | 1 | 2 | 2 | 2 | 3 | 3 |
| Fish | 0 | 1 | 1 | 2 | 2 | 2 | 3 | 3 |
| Spice | 0 | 1 | 1 | 2 | 2 | 3 | 3 | - |

**Leader bonus:** +1 to the player furthest along. On a tie, whoever reached that step first keeps it. Nobody at step 0 has it. [R6 p13]
Past the last step: NOT CONFIRMED. **Choice: the marker stops there.**

### 3.1 Hideouts
- A ship touching a live hideout may drop 1 or 2 crews on it. At most 3 crews on a hideout, from any mix of players. [R5 p10]
- The third crew captures it. It resolves **after that player's movement phase**, in this order [R6 p13]:
  1. From the active player clockwise, everyone with crew there gets 2 gold and moves 1 step.
  2. Each of them rolls a die and adds their number of crews there. Highest is the hero; tie: more crews; still tied: those players re-roll.
  3. The hero moves 1 more step and loses 1 crew to their supply. A lone captor is the hero automatically.
  4. Reveal the token's number. The tile now produces and can be built on.
- (5th: the 2 gold is paid as soon as the third crew lands. Use 6th.)
- Leftover crews stay beside the tile. Their owner's ships may pick them up on a later turn.
- Before capture, crews placed there can't be taken back: NOT CONFIRMED, our choice.
- **Token numbers:** the extra two for 5-6 players are 9 and 10. [B5 p1] The first six are **NOT CONFIRMED** (only a 5 is visible in the rulebook pictures). **Choice:** `[3, 4, 5, 9, 10, 11]`.

### 3.2 Fish
- Shoals carry numbers 1-6: the west region has 1, 2, 3 and the east has 4, 5, 6. [R6 p3]
- Once per movement phase, before or after a ship's trip but never during one, roll one die. If an explored shoal has that number, no catch and no pirate, put a catch on it. No roll if the supply is empty. [R5 p13]
- An empty ship touching a shoal with a catch may load it; no moves needed. [FAQ]
- A ship with a catch touching a **dock corner** of the guild island may deliver: the catch returns to the supply, 1 step.
- **Dock corners (original):** corners `NW` and `NE` of the guild island. The printed tile has two docks as well; its exact corners don't matter for our board.

### 3.3 Spice
- A ship with a crew touching a village may place **one** crew there and take **one** sack in the freed space. One crew per player per village, for good. [R6 p14]
- You can't build on a village tile until **you** have a crew there. [R6 p9]
- Deliver sacks at a dock corner: 1 step each. Delivered sacks leave the game.
- Each region has one village of each kind. The power starts at once:

| Kind | One village | Both villages |
|---|---|---|
| `wind` | all your ships have 5 moves | 6 moves (8 with a boost) |
| `guard` | chase on 6 and that village's number | 6, 5 or 4 |
| `sale` | 1 quick sale per turn | 2 per turn |

- `guard` numbers are 5 and 4. Which region has which is NOT CONFIRMED. **Choice:** west 5, east 4.
- `wind` helps the ship that just delivered the crew, unless that ship explored this turn. [R5 p15]

---

## 4. Scenarios and boards

### 4.1 How the boards are written
**Every map here is original.** They are taller than wide so tiles stay large on a phone: home island at the bottom, two unexplored regions at the top (west `M`, east `U`).
Rows use the engine's pointy-top `layout()` and `build(hexes, -90, [])`. Each string is a row; character `k` of row `r` is tile `(r,k)`. Tile ids run row by row.
`M` west unexplored, `U` east unexplored, `~` sea, `C` guild island, `H` home land.
Corner names follow `hexVerts` order: `N, NE, SE, S, SW, NW`.

Measured 2026-12-26 with `build()` from `js/engine.js`: on every board all sea routes connect, every unexplored tile can be reached even if all the others turn out to be land, and west and east never touch.

```js
const A = 'MMM~~UUU', B = 'MMMM~UUUU', E = 'M~~~~~~U';
const BOARDS = {
  s1:    [A, B, E, '~~~~~~~~~', '~~~~~~~~', '~HHHHHHH~', 'HHHHHHHH'],
  s2:    [A, B, E, 'MMM~~~UUU', '~~~~~~~~', '~~~~~~~~~', 'HHHHHHHH', '~HHHHHHH~'],
  s3:    [A, B, E, 'MMM~~~UUU', '~~~~~~~~', '~~~~C~~~~', 'HHHHHHHH', '~HHHHHHH~'],
  s4:    [A, B, E, B, E, '~~~~~~~~~', '~~~C~~~~', '~HHHHHHH~', 'HHHHHHHH'],
  s5:    [A, B, E, B, A, 'M~~~~~~~U', '~~~C~~~~', '~HHHHHHH~', 'HHHHHHHH'],
  s2big: [A, B, E, B, 'MM~~~~UU', '~~~~~~~~~', '~~~~~~~~', '~HHHHHHH~', 'HHHHHHHH', '~HHHHHHH~'],
  s3big: [A, B, E, B, A, 'M~~~~~~~U', '~~~C~~~~', '~HHHHHHH~', 'HHHHHHHH', '~HHHHHHH~'],
  s4big: /* same rows as s3big */ null,
  s5big: [A, B, E, B, A, 'M~~~~~~~U', A, 'M~~~~~~~U', '~~~C~~~~', '~HHHHHHH~', 'HHHHHHHH', '~HHHHHHH~'],
};
```

| Board | Tiles | Each region | Home | Harbour corners | Moves to first exploration | Corners / edges |
|---|---|---|---|---|---|---|
| s1 | 59 | 8 | 15 | fixed | 2-5 | 148 / 206 |
| s2, s3 | 68 | 11 | 15 | 17 | 2-4 | 169 / 236 |
| s4 | 76 | 13 | 15 | 15 | 2-5 | 186 / 261 |
| s5 | 76 | 16 | 15 | 15 | 1-3 | 186 / 261 |
| s2big | 85 | 14 | 22 | 15 | 2-4 | 207 / 291 |
| s3big, s4big | 85 | 16 | 22 | 15 | 1-3 | 207 / 291 |
| s5big | 102 | 20 | 22 | 15 | 1-3 | 245 / 346 |

**Harbour corners** (scenarios 2-5): every corner shared by a tile in the first home row and a tile in the row above it. Compute them; don't type them.

### 4.2 Home island
Terrain, 2-4 players, 15 tiles: 4 wood, 2 brick, 4 sheep, 2 wheat, 3 ore. (The box shuffles 14 and keeps one sheep tile fixed; we shuffle all 15.) 5-6 players, 22 tiles: 5 wood, 3 brick, 6 sheep, 3 wheat, 5 ore. [R6 p5], [B6]
Shuffle the terrain; **numbers stay fixed in place** (original placement, official set of numbers). No equal numbers touch, no 6 or 8 touches another, no corner exceeds 12 dots. Listed in tile-id order:

```js
const HOME_NUM = {
  small: [11,8,3,4,5,3,9,6, 4,10,8,12,6,10,11],      // s1-s5, 15 tiles, either row order
  big:   [8,4,10,12,6,4,9, 4,10,11,6,3,2,10,8, 6,5,3,11,8,5,9], // 22 tiles
};
```

### 4.3 What is hidden
Terrain written `[wood, brick, sheep, wheat, ore]`. Shuffle each region's tiles separately, and each region's numbers separately. Counts from [M6], [R6 p3] and [B6].

| | West | East |
|---|---|---|
| Land, 2-4 players (6) | `[1,1,1,1,2]` | `[1,1,1,2,1]` |
| Numbers, 2-4 players | 3, 4, 5, 6, 9, 10 | 4, 5, 8, 9, 10, 11 |
| Land, 5-6 players (9) | `[2,1,1,2,3]` | `[1,2,2,2,2]` |
| Numbers, 5-6 players | 2, 3, 4, 5, 5, 6, 9, 9, 10 | 3, 4, 4, 5, 8, 9, 10, 10, 11 |

Added to the land, per region:

| Board | Sea | Gold field | Shoals | Villages | Total |
|---|---|---|---|---|---|
| s1 | 2 | - | - | - | 8 |
| s2 | 2 | 3 | - | - | 11 |
| s3 | - | west 3, east 2 | west 2 random of {1,2,3}; east 4,5,6 | - | 11 |
| s4 | 1 | - | 3 | 3 | 13 |
| s5 | 1 | 3 | 3 | 3 | 16 |
| s2big | 1 | 4 | - | - | 14 |
| s3big | - | 4 | 3 | - | 16 |
| s4big | 1 | - | 3 | 3 | 16 |
| s5big | 1 | 4 | 3 | 3 | 20 |

In s3, nobody knows which west shoal was left out or that a given number can't score until all tiles are explored. s3 uses 5 of the 6 hideout tokens, at random.

### 4.4 Scenario 1 fixed start (original)
Home terrain in tile-id order, with `HOME_NUM.small`:
`[2,3,0,2,0,2,3, 2,0,4,1,4,1,4,0]`

| Seat | Port town | Settlement | Road ends at | Ship (with settler) edge | Start cards | Gold |
|---|---|---|---|---|---|---|
| 0 | `(4,5) S` v108 | `(5,2) S` v124 | `(6,1) SE` e183 | to `(4,5) SE` e147 | wheat, wood, ore | 2 |
| 1 | `(4,1) S` v104 | `(5,4) S` v126 | `(6,3) SE` e185 | to `(4,0) SE` e138 | sheep, brick, ore | 2 |
| 2 | `(4,3) S` v106 | `(5,7) S` v129 | `(5,6) SE` e177 | to `(4,2) SE` e142 | wheat, ore, wood | 3 |
| 3 | `(4,4) S` v107 | `(5,3) S` v125 | `(6,2) SE` e184 | to `(4,3) SE` e144 | wood, ore, brick | 3 |

Seats 2 and 3 are 5 moves from the first exploration (seats 0 and 1: 4 and 3), so they start with extra gold. That is our balance choice: adjust the gold, not the map.

**As built (2026-12-27):** the harder places in the turn order start with more gold, on every map: `START_GOLD` (s1, by turn order, not by seat) and `LATE_GOLD` (s2-s5, on top of the usual 2) in `js/x/ep.js`. Measured with Hard in every seat by `node tests/x-ep-balance.cjs <map> <players> <games>`, 400-600 games each. Run it again after a change to the computer player or a map.
Resolve positions by tile and corner name; use the v/e ids as a test.

---

## 5. State, moves, phases

### 5.1 Options: `st.rules.x.ep`
```js
{ scenario: 's1'|'s2'|'s3'|'s4'|'s5' }   // vp comes from the scenario table
```

### 5.2 State: `st.x.ep`
```js
{
  board: 's5big',                 // key into BOARDS; geometry is rebuilt from it, never stored
  region: [0|1|-1, ...],          // per tile: west, east, neither
  homeTiles: [ids], spots: [corner ids],
  gold: [2,2,...],                // per player, public
  ships: [{ id, p, e, hold: [] , used: 0, boost: false, toll: false, tried: false, done: false }],
  nextShip: 1,
  dock: { '<corner>': ['crew','spice'] },   // only port towns; missing = empty
  settlers: [n,...], crews: [n,...],        // left in each player's supply
  buys: 0, sales: 0,              // this turn
  cur: null,                      // id of the ship part-way through its trip
  fishRolled: false, fishLeft: 6, fishDie: null,
  shoal: { '<tile>': { num: 4, fish: false } },          // explored only
  lairs: { '<tile>': { crew: [0,..], taken: false } },   // explored only
  toResolve: [tile ids],
  village: { '<tile>': { kind: 'wind', num: 0, crew: [false,..], sacks: 4 } },
  pirate: { p: -1, h: -1 }, pirateBack: 'main'|'ep.move',
  track: { lair: { pos: [0,..], at: [0,..] }, fish: {...}, spice: {...} }, // only missions in play
  trackSeq: 0,                    // rises on every step; at[p] = when p reached the current step
  choice: null,                   // { s, tiles } while picking which tile to explore
  left: { tiles: [n,n] },         // unexplored counts, public
  secret: { tiles: { '<tile>': { c: 6, num: 2 } }, nums: [[..],[..]], lairs: [..] }
}
```
- Hold items: `'settler' | 'crew' | 'fish' | 'spice'`.
- Port town = `vLevel` 2, so base counting gives 2 points and the limit of 4. Production must ignore the level.
- Neutral pieces: `vOwner = st.n`. They block roads and distance like an opponent. Neutral road in scenario 1: `eOwner = st.n`.
- `st.robber = -1`, `st.deck = []`, `st.ports = []`.

### 5.3 Hidden information
`view()` must delete `x.ep.secret`. Unexplored tiles show `hexRes 9`, `hexNum 0`. Also hidden: hideout numbers until capture, and which resource the pirate stole (as the robber today). Public: gold, cargo, supplies, tracks, tile counts left per region.
Test: `JSON.stringify(view(st))` is identical for two states that differ only in `secret`.

### 5.4 Phases
| Phase | Who acts | Ends with |
|---|---|---|
| `setup` | `order[step]`; `sub` = `harbour`, `town`, `nharbour`, `ntown`, `road`, `ship` | first `roll` |
| `roll` | `turn` | `main`, `discard`, `ep.pirate` |
| `discard` | as base | `ep.pirate` (s1: `main`) |
| `ep.pirate` | `turn` | `pirateBack` |
| `main` | `turn` | `ep.move` |
| `ep.move` | `turn` | next turn, or `build` for 5-6 |
| `ep.pick` | `turn` | `ep.move` |

### 5.5 Moves
Errors are shown to the player, so keep them short.

| Move | Phase | Must be true | Error if not |
|---|---|---|---|
| `{t:'harbour', v}` | setup | v in `spots`, distance rule | Pick a marked harbour corner |
| `{t:'settle', v}` | setup | home corner, distance rule | Pick an open corner on the home island |
| `{t:'road', e}` | setup | e at your settlement | Put the road next to your settlement |
| `{t:'ship', e}` | setup | sea route at your port town, under 2 ships | Put the ship next to your port town |
| `{t:'road', e}` | main, build | 2.5 | Explore that tile first / Clear the hideout first / Send a crew to the village first |
| `{t:'settle', v}` | main, build | 2.5 | same three, plus the base text |
| `{t:'port', v}` | main, build | your level-1 settlement, coastal, cost, one left | Needs one of your coast settlements / Need 2 wheat + 2 ore |
| `{t:'ship', e, scrap?}` | main, build | cost, place legal; `scrap` = ship id, required only when 3 are out | Need wood + sheep / Pick a ship to replace / Two ships are already there / Too close to unexplored water |
| `{t:'settler', at, drop?}` | main, build | cost, supply, room at `at` = `{v}` or `{s}` | No settlers left / No room there |
| `{t:'crew', at, drop?}` | main, build | not s1; as above | No crews left / No room there |
| `{t:'bank', give, get}` | main | 3 of `give`; `get` = 0-4 or `'gold'` | Need 3 of the same |
| `{t:'gbuy', get}` | main | `buys < 2`, 2 gold, bank has it | Only two gold buys a turn / Need 2 gold |
| `{t:'gsell', give}` | main | `sales <` your `sale` villages | Needs a trading village |
| `{t:'offer', give, get, gg, wg}` | main | base rules; `gg`/`wg` = gold given/wanted, not both above 0; each side non-empty | Pick something to give and get |
| `{t:'sail'}` | main | - | - |
| `{t:'move', s, e}` | ep.move | see below | see below |
| `{t:'boost', s}` | ep.move | not boosted, not `done`, 1 sheep | Need 1 sheep / Already boosted |
| `{t:'explore', h}` | ep.pick | h in `choice.tiles` | Pick a tile next to your ship |
| `{t:'cargo', s, v, hold, dock}` | ep.move | ship touches your port town; `hold` + `dock` = exactly the pieces there now; each side fits | Your ship isn't at that port town / That doesn't fit |
| `{t:'dump', s?, v?, i}` | ep.move | your cargo | Nothing there |
| `{t:'land', s, v}` | ep.move | 2.9 | Too close to another town / Explore the tiles around it first |
| `{t:'raid', s, h, c}` | ep.move | c = 1-2, crews aboard, total at most 3, live hideout | Only 3 crews fit there |
| `{t:'pickup', s, h, c}` | ep.move | captured on an earlier turn, room | No room aboard |
| `{t:'fishroll'}` | ep.move | s3-s5, not rolled, `cur` null or closable, supply above 0 | Finish moving this ship first / Already rolled |
| `{t:'net', s, h}` | ep.move | empty hold, catch there | The hold must be empty |
| `{t:'trade', s, h}` | ep.move | crew aboard, no crew of yours there, sack left | You already have a crew there |
| `{t:'deliver', s}` | ep.move | touches a dock corner, has a catch or sacks (delivers all) | Sail to a dock first |
| `{t:'chase', s}` | ep.move | opponent's pirate, `used` 0, not `tried`, touches its tile | This ship has already moved |
| `{t:'pirate', h, from}` | ep.pirate | legal tile; `from` required if anyone there has cards or gold | Pick open sea away from the home island / Pick who to rob |
| `{t:'end'}` | main, ep.move | `cur` ship not on a full edge | Two ships are already there |

**`move` in detail.** One edge per move:
1. If `cur` is another ship: that ship becomes `done`, unless it sits on an edge with 3 ships, which is an error.
2. Check: not `done`, `used < 4 + wind + (boost ? 2 : 0)`, `e` is a sea route sharing a corner with the ship's edge.
3. Toll: if either edge borders an opponent's pirate tile and `toll` is false, pay 1 gold and set it. Error: "Need 1 gold for the pirate's toll".
4. If the last allowed move lands on a full edge, refuse: "Two ships are already there". Count a possible boost only once it is bought.
5. Update `e`, `used`, `cur`. Then explore: one tile = automatic, several = `ep.pick`. After exploring: `done = true`, `cur = null`.
6. A move that must explore while the edge is already full is also refused.

`fishroll` when `cur` has moved: closes that ship (`done`), then rolls. The page warns first.
`end` from `main` skips movement. Per-turn fields reset in `nextTurn`.

---

## 6. Hooks needed

1. **New game:** 2 seats; points to win from the scenario (up to 17); own tiles, numbers, bank, empty deck, no harbours.
2. **Geometry:** `geo(st)` returns a cached board for `st.x.ep.board`. Never put it in the state.
3. **Setup:** replace `setupMove` and `order`.
4. **Who acts:** `actors(st)` for the new phases.
5. **Production:** replace `produce`, including neutral owners and gold.
6. **After a 7:** where to go after discards, instead of `robber`.
7. **Moves:** claim or refuse a move before the base switch (`city`, `buy`, `play` refused: "Not in this mode").
8. **Costs and limits:** `canBuildAny` must know ships, settlers, crews and port towns.
9. **Legal places:** extra checks on `roadOk`, `settleOk`, and setup spots.
10. **Bank rate:** fixed 3, plus gold as something to get.
11. **Player trades:** gold on either side, in the offer, the affordability check, the repeat-offer key and the swap.
12. **Points:** add mission points in `publicVP`; turn off longest road and largest army.
13. **Turn end:** resolve hideouts, check the win, then `endTurn`; reset per-turn fields in `nextTurn`.
14. **View:** strip `secret`; blank the stolen card in the pirate's log entry.
15. **Stats:** extra counters are optional; `snap()` must not break with neutral owners.
16. **Safety limit:** `maxTurns` still ends the game. Use 900 for all `ep` games.

---

## 7. Edge cases (each one a test)

1. A roll gives you only gold from a gold field: you also get the 1 consolation gold.
2. A 7 gives nobody consolation gold.
3. A port town next to a rolled tile gives 1 card, not 2.
4. Two buildings on a cleared gold field: 4 gold.
5. 7 cards and 10 gold, a 7 is rolled: no discard. 9 cards: discard 4.
6. A third gold purchase in a turn is refused; a quick sale is still allowed.
7. Ship ends its first move touching one unexplored tile: it is revealed and the ship stops with 3 moves unused.
8. Touching two unexplored tiles: `ep.pick`; only the chosen one is revealed.
9. Next turn that ship stays put: the other tile stays hidden.
10. Revealed sea: 2 gold, no number drawn, and the number stack is unchanged.
11. Boosting after exploring does not let the ship move again.
12. A settler ship explores wheat and lands there in the same turn: legal; it still got the wheat.
13. The landing corner also touches an unexplored tile: refused.
14. Landing with all 5 settlements on the board: refused, ship and settler stay.
15. Landing frees the ship and settler: both can be built again next action phase.
16. Upgrading a just-landed settlement in the movement phase: refused.
17. Upgrading an inland settlement: refused.
18. A road that only *ends* at a corner of an unexplored tile: legal, reveals nothing.
19. A road along an unexplored tile's edge: refused.
20. A coastal edge holds a road and two ships at once.
21. A ship passes an edge with two ships: legal. Stopping there: refused.
22. The first ship moves 2, the second moves 1: the first can no longer move.
23. A fourth ship: must scrap one; a settler aboard goes back to the supply.
24. Building a ship on a sea route that touches an unexplored tile: refused.
25. Building a ship on the pirate's tile: no toll. Moving it: 1 gold.
26. One ship crosses the pirate's tile twice in a turn: 1 gold total. Two ships: 2 gold.
27. No gold: that ship can't use those edges, but may move elsewhere if it isn't on one.
28. Your own pirate: no toll for you.
29. A ship that moved can't chase. A ship that failed a chase can still move, paying the toll.
30. Two ready ships: the first succeeds, so the second has nothing to chase.
31. The pirate next to the home island, on the guild island, on an unexplored tile, or on its old tile: refused.
32. Pirate victim has 0 cards and 2 gold: lose 1 gold. 1 card and 5 gold: lose the card.
33. Pirate placed on a shoal with a catch: the catch returns to the supply; that shoal can't refill while the pirate is there.
34. Crew plus sack share a hold; settler plus crew do not.
35. A full ship and a full port town can swap in one `cargo` move.
36. Red has 1 crew on a hideout and Blue adds 2: both get 2 gold and 1 step; the hero gets 1 more and loses 1 crew.
37. Adding 2 crews where 2 already stand: refused; 1 is allowed.
38. A captured hideout can't be settled until the turn's end resolves it.
39. A capture takes the active player to the goal: they win before the next turn. Another player reaching the goal then wins only at the start of their own turn.
40. A lone captor moves 2 steps, gets 2 gold and loses 1 crew.
41. Fish die shows an unexplored shoal's number: nothing appears and the roll is used up.
42. No catches in the supply: rolling is refused.
43. A catch appears next to an empty ship with no moves left: it can load it.
44. A ship with one crew can't load a catch.
45. Delivering two sacks moves 2 steps.
46. You befriend `wind` with a ship that used 4 moves without exploring: it can move 1 more.
47. Another player's crew in a village doesn't let you build there.
48. A second crew of yours in the same village: refused.
49. Two players on the same leading step: the first to arrive keeps the +1. Moving ahead takes it at once.
50. A step gained past the end of a track changes nothing, including who leads.
51. Two players: neutral buildings block the distance rule and roads, and get nothing on a roll.
52. 5-6 players, special build: a ship can be built; gold can't be spent, ships can't move, nobody can trade.
53. Saving and loading in `ep.pick`, `ep.pirate` and mid-trip gives the same continuation.

---

## 8. Combining

| With | Answer |
|---|---|
| `sea` | **No.** Its ships work in a completely different way, and the publisher rules it out. [SF] |
| `ck` | **Not now.** The publisher suggests a way (spice scenario, goal +5 = 22, cities or port towns) but warns it is complex. [CK] Possible later. |
| `tb` | **No**, with two exceptions the publisher allows: event cards used only as a fairer dice deck, and the fishing variant with changed prices. [TB] Leave both for the mixing wave. |
| Friendly robber | Off: there is no robber. [TB] |
| Beginner board, dice stream | Beginner board doesn't apply. `diceSeed` still works. |
| Balanced / spread boards | Home island only, by re-dealing terrain. Never the unexplored tiles, which would leak information. |
| Points to win | Allow -2 to +3 around the scenario's goal. |

Expert, the win-odds model and benchmarks don't apply to `ep` games.

---

## 9. Computer player (`js/x/ep-ai.js`)

It must use only `view()`. Rules in order; the first that applies wins.

**Setup:** port town on the harbour corner with the shortest trip to unexplored tiles, then most dots. Settlement: most dots, with extra value for sheep, wood and ore.

**Action phase**
1. Port town if affordable and it wins, or if fewer than 2.
2. Settler if a legal landing corner is known or tiles are unexplored, and a settlement piece is left.
3. Crew when a live hideout or an unused village is known and fewer than 2 crews are free.
4. Ship when fewer than 2 are out (3 in s4 and s5).
5. Settlement by road when a legal corner is one or two roads away.
6. Missing one card for any of these: quick sale, gold purchase, then 3:1. Keep 1 gold if a pirate is near your ships.

**Movement phase**, for each ship:
1. Chase when ready.
2. Deliver, land, net, trade or raid if possible right now.
3. Otherwise score targets by value divided by moves (breadth-first search over sea routes): deliver 10, land 9, finish a hideout 9, village 8, catch 7, explore 5 (8 with a settler aboard), collect cargo at a port town 4.
4. Boost only if +2 moves reaches the target this turn.
5. Never stop on a full edge; avoid tolls unless the target is worth it.
6. Fish roll: before moving if a ship is near an empty explored shoal, else at the end.

**Pirate:** the tile that robs the player with the most points, or taxes the most enemy ships. Prefer a shoal with a catch you can't reach. Avoid none of your own ships: your pirate doesn't charge you.
**Trades:** accept if it completes something this turn and the other player isn't within 2 points of winning.
**No stuck games:** limit cargo moves to 12 per turn, then end.

---

## 10. On the page (393 px)

Load `design-taste` before building this; the layout below is only the plainest version.

**Always visible**
- The board, with original art: unexplored west and east tiles in two clearly different patterns, ships in player colours with cargo pips, port towns distinct from settlements.
- Gold next to the hand; each player's gold and points in the player strip.
- One line saying the phase: "Trade and build" or "Move your ships".
- A small mission strip (s2-s5): your step and points per mission, and who leads.

At 9 tiles across, a tile is about 43 px wide on a 393 px screen. Corners are about 25 px apart, so highlight only legal targets, give them 40 px touch areas, and let the nearest one win. Pinch zoom stays as it is today.

**Taps**
| Job | Taps |
|---|---|
| Build a ship, road or port town | button, then a lit spot |
| Settler or crew | button, then a lit ship or port town; automatic if only one fits |
| Buy with gold | Trade, gold tab, resource |
| Start moving | "Set sail" |
| Move a ship | the ship, then any lit edge in range; the page sends the single steps |
| Boost | "+2 moves" button with a sheep icon while a ship is selected |
| Explore, one of several | tap one of the lit tiles |
| Land, load, net, raid, trade, deliver, chase | one button per possible action for the selected ship |
| Swap cargo | small sheet with two boxes; tap a piece to switch sides |
| Fish roll | "Cast nets" button; warns if it ends a ship's trip |
| Pirate | a lit sea tile, then a player if there is a choice |
| Finish | "End turn" |

- When moving several edges, the page must stop at the first exploration and must choose a path that avoids tolls when one of equal length exists. If a toll is unavoidable, show "1 gold toll" before sending.
- Ending with unused actions (cargo that can be delivered, a ship that can land): ask once.
- Show reveals clearly: tile flips, number appears, reward flies to the hand.
- Hideout fights: show each player's die plus crews and the hero.
- Laptop: same controls, mission strip beside the board.
- Rules sheet: written fresh in our own words from this file.

---

## Open list
**NOT CONFIRMED:** six of the hideout numbers (only one 5 seen); several unexplored tiles touched at once; bank empty on a discovery reward; consolation gold when the bank is short; track past its last step; gold running out; taking crews back before a capture; which region has which `guard` number; cargo actions after a ship has finished moving.

**Original, not official:** all maps, number positions, scenario 1 starts and the extra starting gold for some seats, dock corners, names.

**For Tim:** the names, and whether 5-6 players should later get the newer paired turns.
