# Islands (`sea`): rules spec

For the builder of `js/x/sea.js`, `js/x/sea-ai.js`, `js/x/sea-ui.js`, `tests/x-sea.test.js`. Written against the hook layer in `docs/expansions/API.md`; read that first. Everything needed to code the rules is here.

**How to read it.** "[S25 p3]" = source and page, links below. *Reasoned* = the rulebook doesn't say; our choice, with the reason. **NOT CONFIRMED** = looked for and not found in any official text. All maps in section 3 were read off the printed rulebook pictures, checked against the printed tile and number tables, drawn back over the pictures, and built with `E.mapBoard` (12-26): every harbour sits on a land/sea edge, no two harbours share a corner, no 6 or 8 touches another. No map here is "original"; only the random-map guard in 3.9 is ours.

| Tag | Source |
|---|---|
| S25 | Current rulebook, 2025 (6th edition), 3-4 players: https://www.catan.com/sites/default/files/2025-03/CN3083%20CATAN%E2%80%93Seafarers%20Rulebook%202025%20secured%20reduced.pdf |
| S25-56 | Current 5-6 player rulebook, 2025: https://www.catan.com/sites/default/files/2025-03/CN3084%20CATAN%20%E2%80%93%20Seafarers_%205-6%20Player_%20Rulebook.pdf |
| S21 | Older rulebook (5th edition, 2020/21): https://www.catan.com/sites/default/files/2021-06/catan-seafarers_2021_rule_book_201201.pdf |
| S20-56 | Older 5-6 rules (special build phase): https://www.catan.com/sites/default/files/2021-08/catan_seafarers_5-6_2020_rules.pdf |
| FAQ n | Official Seafarers FAQ, question n: https://www.catan.com/faq/seafarers |
| BFAQ | Official base game FAQ: https://www.catan.com/faq/basegame |
| B25-56 | Base 5-6 rulebook 2025: https://www.catan.com/sites/default/files/2025-03/CN3082%20CATAN%20%E2%80%93%205-6%20Rulebook%202025%20reduced.pdf |
| CK25 | Cities & Knights rulebook 2025, p.12: https://www.catan.com/sites/default/files/2025-03/CN3087%20CATAN%E2%80%93Cities%26Knights_%20Rulebook.pdf |
| CKFAQ | https://www.catan.com/faq/cities-knights |

**Directions used everywhere** (pointy-top tiles, same numbers as `E.edgeOf` and `g.hexVerts`): corners 0 N, 1 NE, 2 SE, 3 S, 4 SW, 5 NW. Sides 0 NE, 1 E, 2 SE, 3 SW, 4 W, 5 NW (side i runs from corner i to i+1). A tile is `[row, column]`, both from 0.

---

## 1. Components, costs, limits

| Thing | Value | Source |
|---|---|---|
| Ship cost | 1 wood + 1 sheep = `[1,0,1,0,0]` | S25 p2 |
| Ships per player | 15 (also with 5-6) | S25 p1, S25-56 p1 |
| Roads / towns / cities | 15 / 5 / 4, unchanged | base game |
| Pirate | 1 | S25 p1 |
| Bank | 19 of each; 24 with 5-6, unchanged | base game |
| Gold | not a card; it lets you pick normal cards | S25 p3 |
| Point tokens | never run out: just count | *reasoned* |

**By player count.** 3 and 4 players have their own map in the first four scenarios. Scenarios 5-8 and the random map share one map for 3 and 4 (S25 p12-20). 5-6 players use bigger maps; the first four are in 3.10. Turn order with 5-6: section 7.1.

**2 players:** not supported (the box says 3-4). `players()` returns `[3,4,5,6]` for the first four scenarios and `[3,4]` for the rest until their 5-6 maps are typed in.

---

## 2. Rules in the order of play

### 2.1 The board
1. Tiles are land (the five resources, desert, gold), sea, or hidden.
2. **Everything outside the board is sea** (the printed frame). So a land tile on the rim has a coast there, and a ship may use the outer edge of any rim tile (FAQ 15: the inner edge of the frame may be used). `E.seaEdge` already treats the rim as sea.
3. The two end tiles of the middle row are printed on the frame, not loose tiles. **We treat them as normal sea tiles**: ships go round them, the pirate can stand there (it starts there in New Shores). *Reasoned* from the pictures.

### 2.2 Setup
1. The normal snake of the base game. The second town pays its start cards, one for each resource tile it touches (S25 p2 refers to the base rules).
2. **A start town on the coast may take a ship instead of its road**, on an empty sea edge touching that town. It's free (S25 p2). The choice is made per town, so 0, 1 or 2 ships.
3. Not on an edge of the pirate's tile (FAQ 5).
4. Where you may start depends on the scenario (section 3).
5. A second town on a gold tile: **NOT CONFIRMED**. Choice: it pays 1 card of choice, like any other tile that pays 1. It can only happen on the random map with gold.

### 2.3 Building a ship
A ship may go on edge `e` when **all** are true (S25 p2, S21 p3):
1. `e` has no ship and no road. One piece per edge, ever (FAQ 17).
2. `e` touches a sea tile or the rim. Coast and open sea are both fine; an edge between two land tiles is not.
3. `e` is not an edge of the pirate's tile (FAQ 6).
4. One end of `e` is your own building, **or** touches another ship of yours and has no other player's building on it.
5. You have a ship left and can pay.

Your own **road** at the corner does not count: a road and a ship join only at your own town or city (S25 p2, FAQ 16). Branching is allowed. No limit per turn.

**Roads next to the sea:** a road may lie on a coast edge, and between two deserts (FAQ 8), but never on an edge with no land on it. A road can't continue from a ship without your building there.

**Towns:** ships count like roads. The corner must touch land, and no building may be one edge away, also across water between two islands (FAQ 11).

### 2.4 Moving a ship
Once per turn, in your own action phase, free (S25 p3). All must be true:
1. It wasn't built this turn. A ship from an earlier turn may move in a turn in which you build others.
2. It is **open** (2.5).
3. It isn't on an edge of the pirate's tile, and the new edge isn't either (S25 p3, FAQ 6).
4. The new edge is a legal spot for a ship (2.3, 1-4) **with the ship lifted off first**, and is a different edge. It may be anywhere on the board where you could build (FAQ 13).

It costs nothing and stays the same piece, so having 0 ships left doesn't matter. The Road Building card can't pay for a move.

### 2.5 Open and closed
Look at one end of the ship. The end is **free** when there is no building of yours and no other ship of yours. An opponent's building there leaves it free. Your road there without a building also leaves it free (*reasoned*: roads and ships don't join).

- **A ship with a free end is open** (S25 p3).
- A ship in a line that joins two of your buildings is closed, and stays closed when an opponent builds on a corner of that line (FAQ 14). Such a ship has no free end, so the line above already says so. A side branch off a closed line is open at its tip.
- **Rings** (FAQ 18), for ships with no free end:
  - A ring of your ships with **no** building of yours on it: every ship in the ring is open. A stem that joins the ring to your town is not.
  - A ring with **exactly one** building of yours on it: only the two ships touching that building are open.
  - A ring with two or more buildings of yours: closed.
  - A ship that is also on a line between two different buildings of yours is closed, ring or not.

```js
// own ships of p as a graph; own = corners with p's building
function open(st, p, e) {
  if (ends(e).some(v => !own(v) && !otherShips(p, v, e).length)) return true;       // a free end
  if (onLine(st, p, e)) return false;                                               // between two different own buildings
  return ringsThrough(st, p, e).some(R => R.own === 0 || (R.own === 1 && ends(e).some(own)));
}
// onLine: walk from every own building over own ships, never visiting a corner twice, stop at the first own building;
//   true if such a walk ends at a DIFFERENT building and used e.
// ringsThrough: walks from one end of e back to the other end without e, no corner twice; own = own buildings on the ring.
```
With at most 15 ships a plain depth-first search is fast enough. The walks go through opponents' buildings.

### 2.6 Longest route
1. Longest Road becomes longest **route**: roads and ships together, 5 or more, 2 points (S25 p3).
2. Going from a road to a ship counts only at your own building. An opponent's building cuts the route (base rule). The engine's `xLongest` does both once `routes` returns ships with `k: 'ship'`.
3. After a ship moves, compare **only the final position**: lifting the ship off for a moment never loses the card (FAQ 12). So call `E.updateLongest(st)` once, at the end of the move.
4. A move can lose the card: if the route is shorter afterwards, the normal rules for a broken route decide.

### 2.7 A 7, and the knight
1. A 7: hands over the limit give back half, unchanged. Then the roller moves **the robber or the pirate**, one of them, and must move it (S25 p3).
2. A knight card: the same choice (S25 p3).

**Robber:** only on land tiles, gold and desert included. Never on sea or on a hidden tile. Stops production there, takes a card from a player with a building there. A robber that starts off the board (`-1`) can be moved to any land tile.

**Pirate** (S25 p3):
1. To any other **sea** tile, or to the frame. The frame is `-1`: it blocks nothing and nobody is robbed. The older text knows only sea tiles; the current one and FAQ 4 allow the frame. From the frame it must go to a sea tile.
2. If it lands on a sea tile, pick **one** other player with a ship on one of its six edges and at least one card, and take one random card. One card, however many ships are there.
3. A town on that tile's coast doesn't count; only ships do (FAQ 7).
4. It blocks ships being built on, moved to, or moved away from its six edges, for everybody, the mover included. Roads, towns, cities, harbours and production are not affected (FAQ 6).
5. Can't go on a hidden tile.

### 2.8 Gold
When a gold tile's number falls, each town there gives 1 card of the owner's choice, each city 2, equal or different (S25 p3, FAQ 2). The robber on it blocks it. Never commodities from Cities & Knights.

- Normal production is paid first, then the picks. **NOT CONFIRMED**; *reasoned*: the picker then knows what the bank still has.
- Several pickers: all at once, first come first served. **Order NOT CONFIRMED**; at a table it goes clockwise, and it only matters when the bank is nearly empty.
- A card the bank doesn't have can't be picked. If the bank is empty, the rest of the pick is lost.
- Several gold tiles with the same number, or several towns: the counts add up to one pick of N cards.

### 2.9 Exploring hidden tiles (fog scenario only)
1. When you place a ship **or a road** with an end on a corner of a hidden tile, that tile is turned over at once (S25 p8).
2. Land: it gets a random number, and you take 1 card of its type from the bank (nothing if the bank has none). Gold: 1 card of your choice. Desert (5-6 only): no number, no card.
3. Sea: no number, no card.
4. A corner can touch more than one hidden tile: all are turned over, in tile order, and each one pays. (*Reasoned*; the text speaks of one tile.)
5. **Moving** a ship there also explores: a moved ship is placed there. *Reasoned* (S25 p8 says "place").
6. **A free setup ship explores too.** The text makes no exception. *Reasoned*; it can really happen: 11 edges on each 3-4 player map reach a hidden tile's corner directly from a start corner.
7. Because every tile at the end of a new piece is turned over at once, no road, ship or town is ever judged against a hidden tile.
8. New land may put a 6 next to an 8. That's allowed.
9. The new tile can turn an open-sea edge into a coast, or a sea corner into a town spot. Ships already there stay. If a ship then lies between two land tiles it stays too (*reasoned*: pieces are never removed).
10. No special points for new land in this scenario.

### 2.10 Special points for islands
1. Your **first** town in an unexplored region gives bonus points: 2 in scenarios 1, 2, 4; 1 in Wonders and the random map (S25 p4-20).
2. Once per region per player. It doesn't matter who was there before you.
3. The points are public, stay when the town becomes a city, and can't be lost.
4. "Unexplored" depends on the scenario: every small island (1, 8), every region where you have no start town (2, 9), or the strip and the islands (4).
5. The points count at once, so they can win the game on the spot.
6. All-gold islands count too (FAQ 3).

### 2.11 Harbours
As in the base game: a town or city on either end of the harbour's edge. Robber and pirate don't block harbours (BFAQ).

### 2.12 Road Building card
Two free pieces, each a road **or** a ship, placed one after the other; the second may build on the first (S25 p3). Nothing else may happen between them, so you can't pay for a town in the middle (FAQ 1). A free ship may explore; the gold pick, if any, comes before the second piece.

### 2.13 Winning
Reach the scenario's points on your own turn, hidden point cards included, exactly as in the base game. Points gained in someone else's turn count when your turn begins.

### 2.14 What older editions do differently
| Topic | 2025 (we use this) | 2020/21 |
|---|---|---|
| Harbours in the first scenarios | printed types | shuffled tokens |
| Pirate | sea tile or frame | sea tile only |
| 5-6 players | "paired players" | special build phase (what our engine has, 7.1) |
| Cloth: third start town | clockwise from the first player | from the last player |
| Cloth: end | 5 or more villages empty | 3 or fewer still have cloth (the same thing) |
| Lost tribe: robber | numbered tiles only, so never back to a desert | the same idea, said differently |
| Pirate islands | other routes round the main island are allowed | only one ship route at all |

---

## 3. Scenarios and maps

### 3.0 What to build first
| Order | id | Working name (Tim can change) | Goal | Why |
|---|---|---|---|---|
| **1** | `shores` | New shores | 14 | Only the core rules + 2.10. Teaches ships. |
| **2** | `four` | Four islands | 13 | Same rules, only another map; home islands differ per player. |
| **3** | `fog` | Hidden islands | 12 | One new rule (2.9); the most fun per line of code. |
| **4** | `desert` | Across the desert | 14 | Same rules as 1; one extra region over land. |
| 5 | `world` | Random islands | 12 | Cheap extra: a generator, no new rules. |
| 6 | `tribe` | Lost tribe | 13 | Tokens on edges, movable harbours. |
| 7 | `cloth` | Cloth trade | 14 | Third start town, villages, second way to end. |
| 8 | `wonders` | Great works | 10 or finish | New building sheet. |
| 9 | `pirates` | Pirate islands | 10 + fortress | Replaces robber, knights and roads-to-win. Most work, least shared. |

**First release = 1 to 4** for 3-6 players. They share one rule set, so they are one job.

### 3.1 Map format
Tokens: `W` wood `B` brick `S` sheep `H` wheat `O` ore `G` gold `D` desert, then the number; `~` sea, `?` hidden, `*` drawn at random from the pool (3.10). `ports`: `[row, col, side, type]`, side of that **land** tile, type `'?'` = shuffled from the pool. `robber`, `pirate`: a tile or `null` = off the board (`-1`).

```js
const SIDE = ['NE', 'E', 'SE', 'SW', 'W', 'NW'], KIND = { W: 0, B: 1, S: 2, H: 3, O: 4, D: -1, '~': -2, '?': -3, G: -4 };
function read(m) {
  const R = m.rows.map(r => r.split(' ')), wide = Math.max(...R.map(r => r.length));
  const b = E.mapBoard(R.map(r => ' '.repeat(wide - r.length) + r.map(t => t[0]).join(' '))), g = E.geoOf(b.desc);
  const start = []; R.reduce((a, r, i) => (start[i] = a, a + r.length), 0);
  const at = ([r, c]) => start[r] + c, T = R.flat();             // tile number of [row, col]
  return { desc: b.desc, g, at, T, res: T.map(t => KIND[t[0]]), nums: T.map(t => +t.slice(1) || 0),
    ports: m.ports.map(([r, c, s, type]) => ({ e: E.edgeOf(g, at([r, c]), SIDE.indexOf(s)), type })) };
}
```
A test should check these sizes: 37 tiles = 96 corners, 132 edges · 44 = 112, 155 · 51 = 128, 178 · 58 = 144, 201 · 65 = 160, 224.

### 3.2 The maps
```js
const MAPS = {
  shores3: {
    rows: [
      'B12 G5 ~ ~',
      '~ ~ ~ S4 O9',
      '~ H4 S6 ~ H3 ~',
      '~ S2 O5 W10 ~ G4 ~',
      'B8 S10 S9 W8 ~ ~',
      'H11 O3 B11 ~ O8',
      'H6 W5 ~ B10',
    ],
    robber: [0,0], pirate: [3,6],
    ports: [[2,1,'W','wheat'], [2,2,'E','any'], [4,0,'NW','ore'], [4,3,'NE','sheep'], [4,0,'SW','any'], [6,0,'W','brick'], [6,1,'E','any'], [6,1,'SW','wood']],
  },
  shores4: {
    rows: [
      'O8 S11 ~ G4 ~',
      '~ ~ ~ ~ B5 O2',
      '~ S5 W6 O4 ~ W9 ~',
      '~ H12 B11 H3 S9 ~ G10 ~',
      'B6 W10 D H11 W5 ~ ~',
      'O3 S4 B9 S8 ~ B3',
      'H8 W2 O10 ~ H6',
    ],
    robber: [4,2], pirate: [3,7],
    ports: [[2,1,'W','any'], [2,3,'NW','ore'], [3,4,'NE','any'], [4,0,'NW','sheep'], [4,0,'SW','brick'], [4,4,'SE','wheat'], [6,0,'W','any'], [6,2,'E','any'], [6,1,'SW','wood']],
  },
  four3: {
    rows: [
      '~ ~ H4 S3',
      'O4 W9 ~ H9 B5',
      'S6 O10 ~ W8 B11 ~',
      '~ ~ ~ ~ ~ ~ ~',
      'H11 O8 W3 ~ B10 B6',
      'W5 S9 ~ O2 H5',
      'S12 ~ ~ ~',
    ],
    robber: [6,0], pirate: null,
    ports: [[2,0,'NW','any'], [1,1,'SE','ore'], [1,4,'NE','any'], [2,4,'SW','brick'], [4,0,'NE','wood'], [4,0,'SW','any'], [5,3,'NW','any'], [4,5,'SE','wheat'], [5,1,'SE','sheep']],
  },
  four4: {
    rows: [
      'S8 ~ W9 W11',
      'B10 ~ O3 H12 S5',
      'H5 W3 ~ B5 O10 ~',
      '~ ~ ~ W6 ~ ~ ~',
      'B4 S9 ~ ~ W9 S11',
      'H6 O4 B2 ~ O8',
      'S10 H11 ~ H4',
    ],
    robber: [1,3], pirate: null,
    ports: [[1,0,'W','wheat'], [2,0,'SE','any'], [3,3,'NW','any'], [1,4,'SE','wood'], [4,5,'NW','ore'], [4,5,'SE','any'], [5,1,'NE','any'], [4,0,'SW','brick'], [6,0,'W','sheep']],
  },
  fog3: {
    rows: [
      '? ? ~ B6 W11',
      '? ? ? ~ W5 H3',
      '~ ~ ~ ? ~ S8 S9',
      '~ W6 S5 ~ ? ~ O4 ~',
      '~ B11 W9 ~ ? ~ ~',
      '~ O8 H10 ~ ? ?',
      '~ S12 ~ ? ?',
    ],
    robber: [6,1], pirate: null,
    ports: [[0,3,'NE','any'], [0,4,'E','sheep'], [2,6,'NE','wheat'], [3,6,'E','any'], [3,1,'SW','ore'], [4,1,'SW','wood'], [5,2,'SE','brick'], [6,1,'W','any']],
  },
  fog4: {
    rows: [
      '? ~ B4 H10 O3',
      '? ? ~ S9 W6 B12',
      '~ ~ ? ~ ~ S10 O8',
      '~ O3 ~ ? ? ~ H11 ~',
      'H6 W4 ~ ? ? ~ W5',
      'B9 S8 ~ ? ? ~',
      'S2 W5 ~ ? ?',
    ],
    robber: [1,5], pirate: null,
    ports: [[0,2,'NE','sheep'], [0,4,'NW','wheat'], [0,4,'E','any'], [2,6,'NE','brick'], [4,6,'NE','any'], [3,1,'W','wood'], [4,0,'SW','ore'], [6,0,'W','any'], [6,0,'SE','any']],
  },
  desert3: {
    rows: [
      'G4 D ~ O8',
      'W3 D W4 ~ S12',
      'H6 D B5 S6 ~ ~',
      '~ ~ O3 W10 ~ G5 ~',
      'W11 B6 H2 B9 ~ ~',
      'O10 H9 W8 ~ H9',
      'S8 S4 ~ O5',
    ],
    robber: [1,1], pirate: null,
    ports: [[1,2,'NE','wood'], [4,1,'NW','wheat'], [4,3,'NE','any'], [4,3,'SE','any'], [4,0,'SW','sheep'], [6,0,'W','ore'], [6,1,'E','any'], [6,0,'SE','brick']],
  },
  desert4: {
    rows: [
      'G10 D W5 ~ O9',
      'O11 D B3 S6 ~ H4',
      'H8 D O8 H10 W4 ~ B2',
      '~ ~ W10 B11 S9 ~ ~ ~',
      'B12 B6 H5 W8 ~ G5 S3',
      'S3 S11 O4 ~ ~ ~',
      '~ W9 ~ O6 H12',
    ],
    robber: [1,1], pirate: null,
    ports: [[0,2,'E','brick'], [2,4,'NE','any'], [2,4,'SE','any'], [3,2,'W','sheep'], [4,3,'SE','any'], [5,0,'W','wheat'], [5,0,'SE','ore'], [6,1,'E','wood'], [6,1,'SW','any']],
  },
  tribe: {
    rows: [
      'G O ~ D O H',
      '~ ~ ~ ~ ~ ~ ~',
      'H6 W9 O11 B5 W6 O4 ~ S',
      '~ S10 B8 S4 H12 W5 S2 ~ ~',
      'W11 H9 O3 S8 B10 H3 ~ W',
      '~ ~ ~ ~ ~ ~ ~',
      'D B ~ B D G',
    ],
    robber: [6,4], pirate: [0,2],
    ports: [[0,0,'NW','?'], [0,3,'NW','?'], [2,7,'NE','?'], [4,7,'SE','?'], [6,0,'SW','?'], [6,3,'SE','?']],
  },
  cloth: {
    rows: [
      'W4 S6 B5 S11 H8',
      'H3 W12 ~ ~ W3 O9',
      'H12 ~ ~ G ~ ~ ~',
      '~ ~ D ~ ~ D ~ ~',
      '~ ~ ~ G ~ ~ O2',
      'B9 H2 ~ ~ S11 O4',
      'S10 W6 O5 H10 B8',
    ],
    robber: [2,0], pirate: [3,7],
    ports: [[0,0,'NE','?'], [0,3,'NW','?'], [1,0,'W','?'], [5,0,'W','?'], [6,1,'SW','?'], [1,5,'E','?'], [4,6,'E','?'], [5,5,'SE','?'], [6,3,'SE','?']],
  },
  pirates: {
    rows: [
      'G11 O6 ~ ~ H4 B5',
      'B ~ ~ D ~ O9 W10',
      'H4 ~ ~ D ~ W3 S8 W5',
      '~ ~ O8 ~ ~ H6 B9 S12 ~',
      'H10 ~ ~ D ~ S11 W8 S9',
      'B ~ ~ S ~ O5 W2',
      'G3 O6 ~ ~ H10 B4',
    ],
    robber: null, pirate: [6,3],
    ports: [[0,4,'NW','?'], [0,5,'NW','?'], [0,5,'E','?'], [1,6,'E','?'], [3,7,'E','?'], [4,7,'SE','?'], [5,6,'SE','?'], [6,4,'SE','?']],
  },
  wonders: {
    rows: [
      'G8 B2 ~ O10 ~ ~',
      '~ ~ ~ W11 ~ D ~',
      'O12 H6 B11 H10 S3 W9 D ~',
      '~ O3 H4 O6 S5 B4 D ~ ~',
      'B8 S9 ~ ~ B10 ~ ~ G6',
      '~ W3 ~ W8 H9 ~ W4',
      'O5 ~ S11 S2 ~ H5',
    ],
    robber: [2,6], pirate: null,
    ports: [[2,1,'NW','?'], [2,3,'NW','?'], [2,4,'NE','?'], [3,1,'W','?'], [3,2,'SE','?'], [5,1,'W','?'], [5,4,'NE','?'], [5,4,'SE','?'], [6,2,'SE','?']],
  },
  shores6: {
    rows: [
      'G9 ~ * * * ~ O6',
      'O11 ~ * * * * ~ ~',
      'S8 ~ * * * * * ~ B12',
      '~ ~ * * * * * * ~ ~',
      'B4 ~ * * * * * ~ H3',
      'W2 ~ * * * * ~ ~',
      'G5 ~ * * * ~ G10',
    ],
    robber: null, pirate: [3,9],
    ports: [[0,3,'NE','?'], [1,2,'NW','?'], [1,5,'NE','?'], [2,2,'W','?'], [2,6,'E','?'], [3,2,'SW','?'], [3,7,'SE','?'], [5,5,'E','?'], [5,2,'SW','?'], [6,3,'SW','?'], [6,4,'SE','?']],
  },
  six6: {
    rows: [
      'S12 O4 ~ W6 ~ O9 S6',
      'W8 O10 ~ O11 B10 ~ H3 B10',
      'B11 H9 ~ S3 W4 ~ ~ W4 ~',
      '~ ~ ~ ~ ~ ~ ~ ~ ~ ~',
      '~ B4 ~ ~ S8 W10 ~ W5 H6',
      'W9 H12 ~ H5 O3 ~ B8 S9',
      'S5 O6 ~ S2 ~ B5 H2',
    ],
    robber: [0,0], pirate: [3,0],
    ports: [[0,1,'NW','?'], [0,3,'NE','?'], [0,6,'NE','?'], [1,1,'SE','?'], [2,1,'SW','?'], [1,6,'SW','?'], [5,0,'W','?'], [5,7,'E','?'], [6,1,'NE','?'], [5,3,'SW','?'], [6,5,'SW','?']],
  },
  fog6: {
    rows: [
      'W10 ~ ? ? ~ W9 H2',
      'S6 ~ ? ? ? ~ H5 O12',
      'H12 B4 ~ ? ? ? ~ S4 B8',
      '~ O11 S5 ~ ? ? ~ W6 S3 ~',
      'H6 W3 ~ ? ? ? ~ O9 H4',
      'B9 S8 ~ ? ? ? ~ B10',
      'B11 O10 ~ ? ? ~ W8',
    ],
    robber: [2,0], pirate: null,
    ports: [[1,0,'NW','any'], [2,1,'E','sheep'], [3,1,'W','ore'], [5,0,'W','any'], [6,1,'NE','any'], [0,5,'NE','wood'], [1,6,'SW','sheep'], [2,8,'NE','any'], [4,8,'NE','brick'], [4,8,'SE','wheat'], [5,7,'W','any']],
  },
  desert6: {
    rows: [
      'G4 O6 B11 ~ W12 H5 O3 B6',
      'W5 S2 D D D D D ~ ~',
      '~ ~ ~ H2 W8 S9 W10 ~ ~ G10',
      '~ O4 W5 H10 B5 S10 W4 B8 ~ ~ ~',
      'S12 H3 B12 O6 B11 O3 H9 ~ ~ O8',
      'B9 O11 ~ ~ ~ ~ ~ S11 W3',
      'S6 ~ S8 H2 ~ G4 ~ H9',
    ],
    robber: [1,2], pirate: [6,6],
    ports: [[3,1,'NW','?'], [3,3,'NW','?'], [2,6,'E','?'], [4,0,'NW','?'], [3,7,'SE','?'], [5,0,'W','?'], [4,2,'SE','?'], [4,4,'SW','?'], [4,6,'SW','?'], [5,1,'SE','?'], [6,0,'SW','?']],
  },
};
```

### 3.3 New shores (`shores`, 14 points)
- **Start:** both towns on the main island. Main island = the biggest group of touching land tiles (3 players: 14 tiles, 4: 19, 5-6: the 30 `*` tiles). A start town may touch no small island (they are never close enough anyway); its ship may go anywhere legal.
- **Bonus:** 2 points for your first town on each small island. 3 and 4 players: 3 small islands, each a group of touching tiles.
- **Robber** starts on the brick 12 (3 players), desert (4), either desert (5-6).
- **Mixed version** (S25 p5): shuffle the main island's tiles among themselves and its numbers among themselves; the small islands' tiles and numbers likewise among all small islands together. No 6/8 next to a 6/8. Shuffle the harbour types over the harbour places. Robber on the 12 (3 players) or the desert (4).

### 3.4 Four islands (`four`, 13 points)
- **Start:** anywhere, both towns on one island or on two. The islands with your start towns are your **home**; the others are unexplored **for you** (S25 p6).
- **Bonus:** 2 points for your first town on each island that isn't your home. So at most 6 with one home, 4 with two (3-4 players).
- **Robber** on the 12. **Pirate** off the board.
- **Mixed:** shuffle all land tiles over the land places and all numbers over them. Wood and sheep never get 2, 3, 11 or 12 (S25 p6). Shuffle the harbour types. Robber on the 12. 6/8 apart isn't in the text; we do it anyway (*reasoned*, same as elsewhere).

### 3.5 Hidden islands (`fog`, 12 points)
- **Start:** either or both face-up islands. No bonus points.
- **Hidden pool**, dealt at the start (tile and number per hidden place, truth in `keep`, 4.2):

| Map | Tiles | Numbers |
|---|---|---|
| `fog3` (12 places) | sea 2, gold 2, brick 2, wood 1, sheep 1, wheat 2, ore 2 | 3 3 4 5 6 8 9 10 11 12 |
| `fog4` (12) | the same | 3 4 5 6 8 9 10 11 11 12 |
| `fog6` (18) | sea 3, gold 3, brick 2, wood 2, sheep 2, wheat 2, ore 3, desert 1 | 2 2 3 3 4 5 5 6 8 9 10 11 11 12 |

- Shuffle tiles, shuffle numbers, give the numbers to the land tiles (not desert) in place order. That is the same as drawing them one by one.
- **Mixed** (S25 p9): shuffle the face-up tiles and numbers over the face-up places; 6 and 8 may touch here. Harbour types shuffled. Robber on the 12.

### 3.6 Across the desert (`desert`, 14 points)
- **Start:** both towns on the main island, which means the corner touches a main tile. Main = the big island without its deserts and without the strip.
- **Regions** with 2 bonus points each, once per player:

| Map | Strip (reached over the desert) | Islands |
|---|---|---|
| `desert3` | [0,0] [1,0] [2,0] | {[0,3] [1,4]} · {[3,5]} · {[5,4] [6,3]} |
| `desert4` | [0,0] [1,0] [2,0] | {[0,4] [1,5] [2,6]} · {[4,5] [4,6]} · {[6,3] [6,4]} |
| `desert6` | {[0,0] [0,1] [0,2] [1,0] [1,1]} · {[0,4] [0,5] [0,6] [0,7]} | {[2,9]} · {[4,9] [5,7] [5,8] [6,7]} · {[6,5]} · {[6,2] [6,3]} |

- **A town belongs to a region when its corner touches one of the region's tiles.** On all three maps no corner touches both the strip and the main island (checked), so there is never a doubt. The 1-2 corners that touch only desert and sea belong to nothing: no start town, no bonus. *Reasoned*; the text only says "in the region".
- Roads may cross and follow the desert. The strip can also be reached by ship.
- **Mixed** (S25 p11): deserts stay. Shuffle the main tiles, numbers and harbour types; shuffle the regions' tiles and numbers together. No 6/8 next to a 6/8, no 6/8 on gold.

### 3.7 Robber and pirate in one line per scenario
`shores`, `four`, `fog`, `desert`, `world`: both, normal rules. `tribe`: robber only to numbered tiles. `cloth`: robber not to the four small islands; pirate only after you reach a village. `wonders`: no pirate. `pirates`: no robber.

### 3.8 Later scenarios
Rules are complete for 3-4 players; maps are in 3.2.

**Lost tribe (`tribe`, 13 points)** [S25 p12-13]
- Start on the big island. Towns only on corners that touch a tile **with a number**; the small islands have none, so nobody ever builds there. The robber goes only to numbered tiles.
- Face-down on edges: 8 point tokens at `[0,0,'NE'] [0,3,'NE'] [0,5,'NE'] [2,7,'E'] [4,7,'E'] [6,0,'SE'] [6,3,'SW'] [6,5,'SE']`; the top 4 development cards at `[0,0,'W'] [0,5,'E'] [6,0,'W'] [6,5,'E']`; 6 harbours at the map's `ports` (one of each 2:1, one 3:1, shuffled, face up).
- Building **or moving** your ship onto such an edge takes the thing. Point token: 1 public point. Card: goes to your hand as if bought this turn (so a point card counts at once, and the others only see that a card was taken). Harbour: you must put it on a coast edge next to one of your towns, with at least one edge between it and any other harbour; it works at once. No legal place: keep it and place it as soon as there is one. The owner of the town uses it, and later anyone else building on its other corner too.
- Mixed: shuffle the big island. `[2,5] [3,6] [4,5]` never get 5, 6, 8 or 9.
- Robber starts on a desert (we use [6,4]) and can't go back there.

**Cloth trade (`cloth`, 14 points)** [S25 p14-15]
- Three start towns with a road or ship each, on either or both big islands: the snake, without cards, then once more **clockwise from the first player**; the third town pays the start cards.
- No towns on the four small islands. No longest route.
- 8 villages, each on a corner of a small tile, with a number and 5 cloth: `[2,3]` corner 0 = 11, corner 3 = 8 · `[3,2]` 0 = 10, 3 = 9 · `[3,5]` 0 = 4, 3 = 5 · `[4,3]` 0 = 6, 3 = 3. General supply: 10.
- When your route (roads and ships, joined by the usual rule) links one of your buildings to a village corner, you trade with it: take 1 of its cloth at once. When its number falls every trading player gets 1 from it; if it runs short, the missing ones come from the general supply. A village at 0 gives nothing, not even from the supply. If village and supply together are short: **NOT CONFIRMED**; clockwise from the roller.
- 2 cloth = 1 point, public.
- Ships on a building-to-village line are closed. You may extend and branch them.
- The pirate may be moved only by a player who trades with a village; it steals a card **or** a cloth, the thief's choice.
- The gold and desert on the small tiles never matter: no buildings there.
- End: 14 points on your turn, or 5 or more empty villages at the end of a turn: most points wins, tie = most cloth, still a tie: **NOT CONFIRMED**, the player closest clockwise from the turn player.
- Two robber places to choose from (a 12): we use [2,0]. The harbours: five 2:1, four 3:1.

**Great works (`wonders`)** [S25 p18-19]
- Start on the big island, not on these corners `[row, col, corner]`: wall `[1,5,4] [1,5,3] [2,5,2] [2,5,3] [3,6,4]`, bridge `[5,1,2] [6,2,5]`, crossed `[5,1,1] [5,1,3] [5,3,4] [6,2,4]`. Later you may build there.
- 1 point for your first town on each small island. No pirate; knights and 7s move the robber only. Harbours: five 2:1, four 3:1.
- In your action phase claim **one** wonder nobody has, if you meet its condition. 4 levels, each costs its 5 cards; any number of levels per turn.

| Working name | Cost of a level | Condition to claim |
|---|---|---|
| Castle | brick, wheat, 3 ore | 1 city and 6 points |
| Monument | 3 wheat, 2 ore | a city at a harbour and a route of 5 |
| Bridge | 3 wood, sheep, wheat | a building on a bridge corner |
| Theater | brick, wood, 3 sheep | 2 cities |
| Wall | 3 brick, wood, wheat | a building on a wall corner |

- The condition is only checked when claiming. Win: finish level 4, **or** have 10 points and a strictly higher level than everyone else.
- Mixed: shuffle the big island without the deserts; `[2,5]` and `[3,5]` (next to the desert) get no 6 or 8.

**Pirate islands (`pirates`)** [S25 p16-17]
- No robber, no longest route, no largest army, no mixed version. 3 players: take the 5 point cards out of the deck and leave out seat 2's places below. 4 players: point cards are knights.
- Fixed pieces per colour place, `[row, col, corner]` / ship `[row, col, side]`:

| Place | Fortress | Landing spot | Start town | Start ship |
|---|---|---|---|---|
| A | [0,0,0] | [0,1,1] | [1,5,5] | [0,4,'SW'] |
| B (not with 3) | [1,0,3] | [3,2,0] | [3,5,0] | [3,5,'NW'] |
| C | [5,0,0] | [3,2,3] | [3,5,3] | [3,5,'SW'] |
| D | [6,0,3] | [6,1,2] | [5,5,4] | [6,4,'NW'] |

- Then two more towns each, by the snake, on the main (eastern) island.
- **Fleet:** after every roll, before cards or the 7, it moves as many steps as the **lower** die along this ring: `[6,3] [6,2] [5,2] [4,2] [3,3] [2,2] [1,2] [0,2] [0,3] [1,4] [2,4] [3,4] [4,4] [5,4]` and round again. If it stops next to your building it attacks you: strength = that die, against your warships. It wins: you lose 1 random card + 1 per city. You win: 1 card of your choice. Equal: nothing. Two players there: each is attacked.
- **7:** hands over the limit give back half, then the roller may take 1 random card from any player.
- **Ships west:** one line without branches, from a building on the main island, over your landing spot, to your own fortress, always by a shortest way. Other ship routes round the main island are free.
- When the line reaches the landing spot you may build a town there; nowhere else in the west.
- **Knight card:** turns your ship nearest to the start of the line into a warship. The card leaves the game.
- **Attack:** at the end of your action phase, if your line touches your fortress: roll a die. More warships than the die: remove one of its 3 defences. Fewer: lose the 2 ships nearest the fortress. Equal: lose 1. Then your turn ends. After the third defence it is your town: 1 point, it produces and can become a city.
- Win: own fortress taken **and** 10 points. When every fortress is taken the fleet leaves.
- Harbours: five 2:1, three 3:1.
- Does the attack have to be made? The current text reads as automatic; the older one lets you choose. We make it automatic. Whether the fleet's tile also blocks ships: **NOT CONFIRMED**; no (it moves every turn and the text gives it only the attack).

### 3.9 Random islands (`world`, 12 points) [S25 p20]
- 3-4 players: rows 5-6-7-8-7-6-5; the middle row's two ends are always sea. Shuffle over the other 42: 19 sea, 4 brick, 5 wood, 5 sheep, 5 wheat, 4 ore. Numbers: 2 3 3 3 4 4 4 5 5 5 6 6 8 8 9 9 9 10 10 10 11 11 12. No 6/8 next to a 6/8.
- 5-6 players: rows 8-9-10-11-10-9-8, ends sea. Over the other 63: 21 sea, 4 gold, 7 of each resource, 3 desert. Numbers: 2×2, 3×3, 4×4, 5×5, 6×5, 8×5, 9×5, 10×4, 11×4, 12×2 (39). No 6/8 on gold.
- Harbours: five 2:1 + five 3:1 (5-6: six 2:1 with a second sheep + five 3:1). At a table players place them in turn; we place them at random on coast edges with at least one edge between any two.
- Robber and pirate both start off the board.
- Start on one or two islands (= home). 1 point for your first town on each other island.
- **Our own guard (original, measured on 4,000 deals):** plain shuffling gives one or two islands in 47% of the 3-4 player deals. Deal again until there are at least 3 islands and none has more than 15 tiles (22% pass; cap 300 tries). For 5-6 land is too crowded for that (under 1%): deal 200 and keep the one whose biggest island is smallest.

### 3.10 5-6 players [S25-56]
- `shores6`: `*` = the base 5-6 pool: 6 wood, 5 brick, 6 sheep, 6 wheat, 5 ore, 2 desert, numbers 2 2 3 3 3 4 4 4 5 5 5 6 6 6 8 8 8 9 9 9 10 10 10 11 11 11 12 12, 6/8 apart. Small regions, 2 points each: {[0,0] [1,0] [2,0]} · {[0,6] [2,8]} · {[4,0] [5,0] [6,0]} · {[4,8] [6,6]}. The two eastern pairs are each drawn inside one outline with the sea between them, and 48 point tokens fit 6 players × 4 regions × 2, so we count each pair as **one** region. Not said in words: **NOT CONFIRMED**.
- `six6` = `four` for 5-6: six islands, 13 points, same rules.
- `fog6`, `desert6`: as above. Robber in `desert6` on any desert: we use [1,2].
- Every `'?'` harbour set on these maps: six 2:1 (two sheep) + five 3:1.
- The 5-6 maps for `tribe`, `cloth`, `wonders` and `pirates` exist (S25-56 p8-11) but were **not transcribed**; those four stay 3-4 players for now.

---

## 4. State, moves, phases

### 4.1 Options: `st.rules.x.sea`
```js
{ scenario: 'shores' | 'four' | 'fog' | 'desert' | 'world' | ..., mixed: false | true }
```
`on.rules(R, n)`: fill in defaults, refuse a scenario that has no map for `n` (`E.fail('That map is for 3 or 4 players')`), set `R.vp` to the scenario's goal. (`ck` adds its points after you.) Map = scenario + `3`, `4` or `6`.

### 4.2 `st.x.sea`
```js
{
  map: 'shores4',          // which map
  ship: [-1, ...],         // owner per edge, like eOwner
  pirate: -1,              // tile, -1 = off the board
  built: [12, 15],         // edges of ships built in the current turn
  moved: false,            // the one ship move of this turn is used
  region: [0, 1, ...],     // per tile: 0 = none (sea, desert between regions, hidden), 1.. = region number
  home: [[1], [1, 3]],     // per seat: regions that never give points
  got: [[2], []],          // per seat: regions whose bonus was taken
  each: 2,                 // points per region
  hid: { 14: [4, 9] },     // hidden tiles: tile -> [kind, number]. SECRET
}
```
- `region`, `hid` and `map` come from `board` through `keep`; `init` adds the rest. `home` is `[[1], [1], ...]` (1 = main) in `shores` and `desert`, empty in `fog`, and filled in `on.placed` in `four` and `world`.
- `hide(g)`: `g.x.sea.hid` becomes the list of hidden tile numbers (it stays complete when the game is over). Everything else is public.
- **Reset `built` and `moved` in `on.turnStart`**, for every player's turn. Ships built in someone else's build step are then movable in your own turn.
- Later scenarios add one object: `tribe: { pts: {edge: 1}, cards: {edge: id}, ports: {edge: type}, held: [[type]], vp: [0] }` (card ids SECRET), `cloth: { v: [{ at, n, left }], have: [], link: [[village]], pool: 10 }`, `wonder: { of: [id|null], lvl: [0] }`, `fleet: { at, lairs: [3], war: [[edge]] }`.

### 4.3 Moves
| Move | In | Legal when | Apply |
|---|---|---|---|
| `sea.ship {e}` | `main`, `build`, `roads`, `setup` | 2.3. In `main`/`build` also `affords`; in `setup` only with `st.sub === 'road'` and `e` touching `st.lastV`; free in `roads` and `setup` | pay (main/build) · `ship[e] = p` · `built.push(e)` (main/build/roads) · log · `E.built(st, p, 'sea.ship', e)` · `E.updateLongest(st)` · then `E.setupNext(st)` or `E.freeRoadUsed(st, p)` |
| `sea.move {from, to}` | `main` | 2.4 | clear `from`, set `to` · `moved = true` · log · `E.built(st, p, 'sea.ship', to)` (so it explores) · `E.updateLongest(st)` once |
| `sea.pirate {h, from}` | `robber` | `h` = sea tile that isn't its own, or `-1` when it is on the board; `from` = one of the players of 2.7, `-1` if there is none | set `pirate` · steal · log · `E.robberDone(st)` |

`moves.ship.undo` and `moves.move.undo`: only when nothing was turned over (hook 5.2). The pirate: never.

### 4.4 Phase `sea.gold`
`data = { left: { seat: count }, why: 'roll' | 'found' | 'start' }`. `who` = the seats in `left`, or `[]` when the bank holds none of the five resources (the phase then ends by itself). `list` = `{ r }` for r 0-4 with `st.bank[r] > 0`. `apply`: `E.give(st, p, r, 1)`, count down, log, delete at 0, `E.done` when `left` is empty. One card per move, so a city's owner answers twice.

Asked from `on.produced` (add up all gold tiles with the number, skipping `st.robber`; towns 1, cities 2 by `vLevel`) and from exploring.

### 4.5 Events and questions used
| Hook | What |
|---|---|
| `on.rules` | 4.1 |
| `wrap.board` | reads the map, deals mixed/hidden/random, returns `robber` and `keep: { sea: {...} }`. All randomness here. |
| `on.placed(st, p, v)` | `four`, `world`: add the region of `v` to `home[p]`. Second town on gold: ask 1 card |
| `on.turnStart` | reset `built`, `moved` |
| `on.produced` | gold |
| `on.built(st, p, what, at)` | `road` and `sea.ship`: explore (2.9). `settle` after setup: if the region of the corner isn't in `home[p]` or `got[p]`, add it to `got[p]` and log |
| `wrap.road` | `ship[e] < 0 && !(st.phase === 'roads' && E.roadsLeft(st, p) < 1) && next()` |
| `wrap.town` | `next() \|\| (E.farEnough(st, v) && own ship on an edge of v)` |
| `wrap.setupSpots` | `next()` filtered: `shores`, `desert`: the corner touches a region-1 tile |
| `wrap.routes` | `next().concat(own ships as { e, k: 'ship', w: 1 })` |
| `pieces.ship` | `{ limit: 15, used }`; `costs.ship = [1,0,1,0,0]` |
| `points` | `[['Islands', each * got[p].length]]` when above 0 |

Region of a corner = the highest region number among its tiles. A corner never touches two regions on any map (checked).

`wrap.road` needs the `roadsLeft` part: in phase `roads` the core doesn't check that a road is left, because a ship may take its place. Without it a player with 15 roads and ships left could lay a 16th road.

### 4.6 Log kinds
`sea.ship {p, e, setup?, free?}` · `sea.move {p, from, to}` · `sea.found {p, h, res, num, got}` · `sea.gold {p, r}` · `sea.island {p, id, c}` · pirate: `{ k: 'robber', pirate: 1, p, h, from, r }`. **The pirate's entry must have kind `robber`**, because only that kind has its stolen card hidden from the others and shown to the two players involved. See hook 5.1.

### 4.7 Error messages
| Case | Message |
|---|---|
| no ship left | `No ships left` |
| can't pay | `Need wood + sheep` |
| bad place | `Ships must join your ships or towns, on water` |
| pirate there | `The pirate blocks that water` |
| second move | `One ship move a turn` |
| built this turn | `That ship was built this turn` |
| closed | `That ship is part of a closed line` |
| ship beside pirate | `The pirate holds that ship` |
| same place | `Move it to another edge` |
| pirate target | `The pirate sails to another sea tile` |
| no victim named | `Pick who to rob` |
| gold card gone | `The bank is out of that` |
| start place | the core's own message |

The core refuses unlisted moves with its own general sentence before `apply` runs. Use `free: true` on these three moves and check inside `apply` (with the same function `list` uses) so that players see these messages.

---

## 5. Hooks needed

The existing hooks cover the first four scenarios almost completely. **Missing or worth asking for:**

1. **The log line and sound for a pirate move.** The page writes `robber` entries itself ("moved the robber"). Needed: for an entry with `e.pirate`, ask `sea`'s `describe` and `fx` first.
2. **Back arrow and turned-over tiles.** The page lets you take back a base `road`, and any move with `undo: true`. In `fog` that would show a hidden tile and then hide it again. Needed: no undo when the move changed `st.hexRes`, or opened a question.
3. **`pass` on `E`.** A ship goes on through a corner by the same rule as a road, and `ck` will wrap that question (knights). Needed: export `E.pass(st, p, v)`. Until then use `st.vOwner[v] < 0 || st.vOwner[v] === p`.
4. **`E.blocked(st, h)`** for gold, for the same reason. Until then `h === st.robber`.
5. **Settings:** options that depend on each other (a scenario limited to 3-4 players), and hiding the base switches that do nothing here: board type, balanced, spread, points to win.
6. **Game chart:** the row for pieces counts roads only. Fine for now; ships would be a new number.

Only for later scenarios: replacing the end of the turn by an attack (`pirates`; `can` on `end` plus an ask from `turnEnd` should do), and a win for a seat that isn't on turn (`cloth`: the most points at the end of a turn; `wins` asks only the turn player).

**Already there, confirmed by reading the code (12-26):** own ship in setup (`E.setupNext`), free pieces (`E.freeRoadUsed`), roads never on pure sea, towns only at land, route joins, robber only on land, `robberDone`, waiting for gold before the turn goes on, boards of any size, secret tiles.

**Beware:** the base computer tries moves on copies that share `st.x` with the real game. Your `wrap` functions must only read.

---

## 6. Edge cases (each one a test)

Ships
1. Coast edge with your town on it, no pieces: ship and road both legal. After the ship, the road on the same edge is refused, and the other way round.
2. Edge between two land tiles: ship refused. Edge between two sea tiles: road refused.
3. Outer edge of a rim land tile: ship legal, road legal. Outer edge of a rim sea tile next to your ship: ship legal.
4. Your road ends at an empty coast corner: a ship from that corner is refused. Build a town there: now it's legal.
5. Your ship arrives at an empty coast corner: a road from it is refused; a town there is legal.
6. An opponent's town stands at the end of your ship: you can't continue from that corner.
7. A town one edge across a narrow channel from another town: refused.
8. 15 ships on the board: building refused, moving still allowed.
9. Road Building with 15 roads and 10 ships: two ships are offered, no road. With 14 roads: one road at most, then only a ship.
10. Road Building with no legal place for either: the card is played and nothing happens; the phase doesn't hang.

Moving
11. Ship built this turn: refused. Next turn: allowed. Ship built in another player's build step (5-6): allowed in your next turn.
12. Second move in a turn: refused, also after a knight.
13. A line town-A - s1 - s2 - s3: only s3 may move. Build a town at its end: none may.
14. That closed line, then an opponent builds on a corner in the middle: still none may.
15. A closed line with a one-ship branch in the middle: only the branch may.
16. Ring of six with no own building, joined by one stem ship to your town: the six may move, the stem not. After one leaves, only the two ships at the gap.
17. Ring with one own town on it: only the two ships touching the town. With two towns: none.
18. The only spot that would be legal touches just the ship being moved: refused (it is lifted first).
19. The ship is on the pirate's tile, or the new place is: refused.
20. Holder of the longest route (6) moves an end ship so that the route is 6 again: keeps the card and there is no "lost" line in the log. If it becomes 5 and another player has 6: the other gets it. If it becomes 4 and nobody has 5: the card is set aside.

Route
21. 3 roads and 3 ships meeting at your own town: 6. Meeting at an empty corner: 3.
22. 2 roads + town + 2 ships + town + 1 road: 5, takes the card.
23. An opponent's town in the middle of 6 ships cuts them.

Pirate and robber
24. A 7 with a hand of 9: give back 4, then choose robber or pirate. Moving the pirate leaves the robber where it is.
25. Pirate to a tile with ships of two opponents: must name one; exactly one card moves.
26. Pirate next to an opponent's coast town without ships: nobody to rob, move legal.
27. An opponent whose ship is there has no cards: `from: -1` is the legal move.
28. Pirate to its own tile, to land, or to a hidden tile: refused. Off the board from off the board: refused.
29. Knight before the roll: pirate moved, then the phase is `roll` again.
30. Pirate on a harbour's sea tile: the harbour still trades; the tile next door still pays; towns and roads there are still legal.
31. Robber on a gold tile: its number asks nobody.
32. In a view of a third player the pirate's stolen card isn't visible; the thief and the victim see it.

Gold
33. Town and city of one player on the same gold tile: 3 picks. Two players: both must answer, then the turn goes on.
34. Bank has only 1 ore left in all five kinds: two picks are owed, one is taken, the phase ends by itself.
35. Gold and normal tiles with the same number: normal cards are in hand before the first pick.
36. Save and reload in the middle of a pick: the pick goes on.

Hidden tiles
37. A ship to a corner with two hidden tiles turns both over and pays for both.
38. Found sea: no number, no card; a ship can go on from there. Found gold: a pick, before anything else happens.
39. The bank has no card of the found kind: the tile still comes, no card, no error.
40. A road that reaches a hidden tile's corner turns it over too.
41. A free setup ship to such a corner: the player gets a card before the first roll.
42. No view, log line or save sent to a player contains the content of a tile still hidden, or how many of each are left.
43. A road or ship that turned something over can't be taken back.
44. Robber and pirate can't be sent to a hidden tile; after it is turned over they can (land / sea).

Islands and points
45. First town on a small island: score +3 in one move (1 + 2). Second town there: +1. As a city: +1 and the 2 stay.
46. The second player to settle that island gets the 2 points too.
47. `four`: start towns on islands 1 and 2: a new town there gives no bonus; on 3 and 4 it does. Another player who started on 3 gets it on 1.
48. `desert`: a town on a corner with strip tile and desert: +2. A town on a corner with main tile and desert: nothing. Second strip town: nothing.
49. `shores6`: towns on [0,6] and [2,8]: only the first gives 2 points.
50. At 11 of 14 points on your turn, a new town on a new island wins at once.

Setup
51. `shores`: a start town on a small island isn't offered. `four`: every island is.
52. Second town next to a desert and two sea tiles: no cards. Next to wood and sea: one wood.
53. Start town inland: only roads are offered.

Mixed
54. 1,000 mixed deals of each map: the printed counts of tiles and numbers, sea places unchanged, no 6/8 touching (not `fog`), wood/sheep in `four` never 2, 3, 11, 12, no 6/8 on gold in `desert`.
55. The same seed gives the same board before Start and in the game.

---

## 7. Combining

### 7.1 With 5-6 players
- **Current official rule:** paired players. After player 1's turn, the third player to the left takes an action phase of their own: build, bank trade, one card, one ship move, but no trade with players, and can win in it (B25-56 p2, S25-56 p2).
- **Our engine has the older rule**, a build step for everybody after each turn. We keep it: it exists, is tested, and matches the base game on our site. In that step ships may be built but **not moved** (S20-56 says so directly), no cards, no trading. So `sea.ship` is `in: [..., 'build']`, `sea.move` only `main`.
- Switching to paired players is a decision for the base game, not for this expansion.

### 7.2 With Cities & Knights (`ck`), in the mixing wave
| Topic | Rule | Source |
|---|---|---|
| Goal | scenario goal + 2 | CK25 p12 |
| Maps | best with `shores` and `desert`; advised against `fog` and `four`. Allow all, mark those two "not recommended" | CK25 p12 |
| Robber and pirate | neither moves before the first barbarian attack | CK25 p12, CKFAQ |
| Barbarians | count all cities and knights on all islands together | CK25 p12 |
| Gold | resources only, never cloth, coin or paper. A city on gold = 2 resources | CK25 p12 |
| Knights | walk along roads and ships, joined at own buildings as for the longest route; may stand on a sea corner, but a new one isn't placed there | CK25 p12, older text |
| Ships and knights | a ship can't move away if that cuts a knight off from your buildings; a line from a building to your knight is closed | CK25 p12 |
| Chasing the pirate | a ready knight on a corner of its tile | CK25 p12 |
| Cards that lay roads | may lay ships | CK25 p12 |
| Diplomat | may take an open ship; own ship out, ship back in; also at the pirate's tile | CKFAQ |
| Cards that move the robber | the robber only, not the pirate | CKFAQ |

For the "got nothing" rule of `ck` (science level 3): a player who picks gold got something. Keep `st.x.sea.goldN = [count per seat]` from the last roll so `ck` can look.

### 7.3 House rules
| Rule | Here |
|---|---|
| `friendly` | Robber: works by itself. Pirate: the same idea, no tile with a ship of another player on 2 shown points or fewer, unless that leaves no sea tile; the frame is always allowed. *Reasoned.* |
| `balanced`, `spread`, `board` | ignored: the maps are the balance. Hide the switches |
| `vp` | replaced by the scenario's goal |
| `first`, dice stream, layout seed | unchanged |

### 7.4 With `tb` and `ep`
`tb` variants that only change dice or trading work as they are. Fishing grounds, rivers, caravans and `ep` use their own boards: refuse both together at Start until the mixing wave.

---

## 8. Computer player (`js/x/sea-ai.js`)

Ask `next()` for everything not listed; the base computer already knows towns, cities, cards and trades. It must never read `st.x.sea.hid`.

1. **Setup.** Take the base answer for the town. Ship instead of road when the town is on the coast and the nearest open target on another region (step 3) is within 4 ships and no better land spot is within 2 roads. In `shores` and `desert` at least one of the two towns should be on the coast.
2. **Order in `main`:** win now if a listed move does it · city · town (a town with a region bonus before a city) · step 3 · base answer.
3. **Expedition.** Keep one goal, recomputed each turn. For every legal-looking town corner (free, no neighbour town) reachable over empty edges without the pirate's tile: `value = pips + 1.5 per new kind + 6 per 2 bonus points + 2 for a useful harbour`, `cost = ships still needed + roads still needed`. Best `value / (cost + 1.5)`. Hidden tiles: a corner next to one is worth 5 as a goal. Start only when at most 5 pieces are needed and you'd still have a town piece left (else a city first).
4. **Ship or trade.** Missing one card for the next ship: bank or harbour trade if it doesn't eat a town's cards. Never buy a development card when 2 pieces or fewer are missing for a bonus town.
5. **Moving a ship.** Only if a loose end points nowhere useful (goal not reachable from it) and the new place shortens the way to the goal, or it gains the longest route without losing it. Never break your own longest route.
6. **7 and knight.** Robber as the base computer. Pirate instead when an opponent within 3 points of the goal, or the leader, has an open line whose next edge is on that tile, and robbing gives a card there; or when the pirate now blocks your own goal: send it to the leader's ships.
7. **Gold.** The kind most missing for the next build (town, then city, then ship); a tie goes to the kind you make least of. Two picks: one at a time by the same rule.
8. **Free roads card.** Two pieces along the goal, ships where the way is water.
9. **Levels.** Easy: step 3 with a random goal among the best five, no pirate, no ship moves. Medium: no ship moves. Hard: all.

Check: in 200 whole games the computers must reach other islands. *Suggested bar:* in `shores` at least 60% of the winners have a bonus. If they don't sail, step 3 is broken, not the rules.

---

## 9. The page (393 px wide)

**Board.** Sea, gold and hidden tiles are drawn by the core. On a 393 px phone a 44-tile map is 8 tiles wide: about 46 px per tile, an edge about 27 px. The 5-6 maps are 10-11 wide, about 36 px per tile and 21 px per edge; that is under a comfortable tap, so take the **nearest legal target within 22 px** of the finger and show the ghost piece first.

**Must be visible**
- Ships in player colour, clearly not roads: a hull and sail lying along the edge, in our own drawing.
- The pirate on its tile, black sail; parked at the board's lower edge when it is off the board.
- Regions that still give **you** points: a small "+2" on the island, gone once you have it.
- Hidden tiles: blank with "?".
- In the player's card: ships left, and a small flag count for island points.
- Points to win in the header ("to 14").

**Build row:** Road, **Ship** (wood + sheep, count left), Town, City, Card, Trade. Six buttons fit in two rows of three or one row of small ones; use what the page does now, no new style. "**Move ship**" is a small text button under the row, shown only when you have a ship that may move and haven't moved one.

| Doing | Taps |
|---|---|
| Build a ship | Ship → glowing edge (stays on while you can pay, like roads) |
| Move a ship | Move ship → one of your glowing ships → glowing edge. Tap the ship again to let go |
| Setup | tap the corner; then legal roads and ships glow together. On a coast edge where both fit: tap it, then a two-button choice "Road / Ship" |
| Road Building card | the same: every legal edge glows, and the choice appears only where both fit |
| 7 or knight | title "Move the robber or the pirate". Land tiles glow = robber, sea tiles glow = pirate, plus a button "Pirate off the board" when it's on it. With 2+ players to rob: pick a name |
| Gold | sheet "Gold: pick 2 cards", five card buttons with what the bank has left; one tap per card; no cancel |
| Finding a tile | nothing to tap: the tile turns over, "+1 ore" floats up, 1 second |

**Others see:** "Red picks a card from gold." Log lines: "Red built a ship" · "Red moved a ship" · "Red found ore (9)" · "Red reached a new island: +2" · "Red moved the pirate and robbed Blue".

**Settings under the Islands switch:** Map (the scenarios), Board: Printed / Mixed. A scenario that doesn't fit the player count is grey with "3-4 players".

**How to play** (own words, short): ships and where they join roads · moving a ship · pirate or robber · gold · this map's own rule and goal.

**Screenshots to check:** 393 px and laptop, each with `shores4`, `fog4` half explored, `desert6`; the gold sheet; the robber/pirate choice; Move ship on; setup with the Road / Ship choice.

---

## 10. Open points in one place
| Point | We do |
|---|---|
| Several players pick gold, bank nearly empty | first come, first served |
| Gold paid before or after normal cards | after |
| Second start town on gold | 1 card of choice |
| One piece touches several hidden tiles | all turn over, all pay |
| Setup ship or moved ship explores | yes |
| Desert-only corners in `desert` | no region |
| `shores6`: eastern pairs one region or two | one |
| Middle row's end tiles | normal sea |
| Cloth: supply short, or full tie at the end | clockwise from the roller |
| Pirate islands: fleet blocks ships | no |
| 5-6 maps for scenarios 5-8 | not transcribed |
