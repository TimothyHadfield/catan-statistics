# Cities & Knights (`ck`): exact rules spec

For the builder of `js/x/ck.js`, `js/x/ck-ai.js`, `js/x/ck-ui.js`, `tests/x-ck.test.js`. Written 2026-12-26 against `docs/expansions/API.md` (first version, commit d992b38). You should not need to look anything up.

**Which rules:** the current edition, the 6th (2025). Where it is silent, the official FAQ, then the 5th edition (2015/2020). Anything not settled by those is marked **NOT CONFIRMED** with the choice to build. All rule wording here is ours; the page text must be in our own words too.

| Mark | Source |
|---|---|
| [R6 p.N] | 6th edition rulebook (2025), page N: https://catancollector.com/images/rules-archive/6e-2025/05-CN3087-CATAN-CitiesKnights-Rulebook.pdf |
| [R6-56] | 6th edition 5-6 player rulebook (2025): https://catancollector.com/images/rules-archive/6e-2025/06-CN3088-CATAN-CitiesKnights-56-Rulebook.pdf |
| [R5] | 5th edition rules + almanac (2020 print): https://cdn.shopify.com/s/files/1/0024/8617/3749/files/catan_c_k_2020_rule_book_200708.pdf |
| [R5-56] | 5th edition 5-6 rules with the special build phase (2020): https://catancollector.com/images/rules-archive/5e-2020-cs/06-catan_c_k_5-6_2020_rules.pdf |
| [FAQ n] | official catan.com FAQ, question number n: https://www.catan.com/faq/cities-knights |
| [FAQ-S n] | official Seafarers FAQ: https://www.catan.com/faq/seafarers |
| [PAGE] | official product page, tab "Combinations": https://www.catan.com/cities-knights |
| [PAIR] | official paired-players sheet: https://www.catan.com/sites/default/files/2021-09/CATAN_New5-6Player_ruleEN.pdf |

The 6th edition PDFs are a fan archive's copies of the publisher's files (the publisher's product page offers rulebook downloads too; the two copies were not compared). The FAQ was written for older editions and uses the old card names; section 3 maps them.

---

## 1. Components, costs, limits

### Hand cards
Five resources as in the base game plus three commodities. In code: `kinds: [{ id:'cloth', bank:12, bankBig:18 }, { id:'coin', bank:12, bankBig:18 }, { id:'paper', bank:12, bankBig:18 }]` = places 5, 6, 7. Always use `E.kindAt(st, id)`, never the bare number. Resources keep 19 each (24 with 5-6 players). [R6 p.3], [R6-56]

### Costs (order wood, brick, sheep, wheat, ore)
| What | Cost | Source |
|---|---|---|
| Road, settlement, city | unchanged | [R5 "Trading and Building"] |
| City wall | 2 brick | [R6 p.8] |
| Recruit a knight (level 1) | 1 sheep + 1 ore | [R6 p.9] |
| Promote a knight one level | 1 sheep + 1 ore | [R6 p.9] |
| Activate a knight, any level | 1 wheat | [R6 p.9] |
| Improvement to level L (1-5) | L of that track's commodity | [R6 p.3, p.8] |
| Development card | gone; no such deck | [R6 p.3] |

### Pieces per player
15 roads, 5 settlements, 4 cities, 3 walls, 6 knights = **2 of each level**. [R6 p.3, p.9], [FAQ 41]

### Shared pieces
3 metropolises (one per track), 1 merchant, 1 barbarian ship, 1 event die, 54 progress cards in 3 decks of 18. Defender points: the box has 6 tokens (8 with 5-6 players), but they never run out: use a counter. [FAQ 6]

### Points
Settlement 1 · city 2 · metropolis +2 on top of its city · longest road 2 · merchant 1 · each defender point 1 · the cards Printing and Constitution 1 each. **No largest army.** [R6 p.2], [FAQ 40]. Nothing about points is hidden in this expansion: both point cards lie face up.

### Points to win
**13**, reached or already held on your own turn. [R6 p.10]. Page default 13 (`ui.vp` returns 13).

### 5-6 players
Big board, resources 24, commodities 18 each, same three decks of 18, still 3 metropolises, still 13 points. Nothing else is added except pieces for the two seats. [R6-56]. Turn order: section 7.

---

## 2. Rules in order of play

### 2.1 Setup
1. Round 1 as in the base game: a settlement and a road.
2. Round 2 (reverse order): a **city** and a road. The distance rule applies to it as usual. [R6 p.5]
3. Each player then gets **1 resource per tile** next to that city: one card a tile, resources only, no commodities. [R6 p.5]
4. Everyone starts with 3 points and all tracks at 0. The first player takes the first turn.

### 2.2 The turn
**A. Before the dice.** The only thing allowed besides rolling is the card Alchemy. No other card, no knight action, no trade. [R6 p.6], [FAQ 57, 99]

**B. Roll** the yellow die, the red die and the event die. Event die: **3 faces ship, 1 science, 1 trade, 1 politics**. [R5 "Game Components"]. In code `d[0]` = yellow, `d[1]` = **red**.

**C. The event die is resolved completely before anything is produced.** [R6 p.6]
- Ship: the ship moves one step; at the last step the attack is resolved (2.9).
- Track symbol: progress cards are drawn (2.5).

**D. Production, or the 7.** With the total of yellow and red. Because the attack comes first, a city that was just pillaged produces as a settlement. [FAQ 13]

**E. Actions,** any number, any order: trade, build, improve, knights, cards. [R6 p.7], [FAQ 122]

**F. End.** The turn player must be at 4 or fewer progress cards (2.5). Then the next player.

### 2.3 Production
| Tile | Settlement | City or metropolis |
|---|---|---|
| Hills | 1 brick | 2 brick |
| Fields | 1 wheat | 2 wheat |
| Forest | 1 wood | 1 wood + 1 **paper** |
| Pasture | 1 sheep | 1 sheep + 1 **cloth** |
| Mountains | 1 ore | 1 ore + 1 **coin** |

[R6 p.7]. There is no choice: a city can't take two resources instead of the pair. [FAQ 32, 35]

Bank shortage: the base rule per card kind, each kind on its own (paper can run out while wood is paid). **NOT CONFIRMED** for commodities by name; the rulebook says base rules apply wherever nothing else is said.

**Science level 3:** a player whose production gave them **no card at all** on a roll other than 7 may take 1 **resource** of their choice from the bank. It works on every player's roll, and also when the robber or an empty bank was the reason. [R6 p.8], [R5 "City Improvements"]. It may be declined ("may"). Several players at once: ask them together, first answer takes first (order **NOT CONFIRMED**).

### 2.4 The 7
1. Limit = **7 + 2 per own wall** (max 13). A player holding *more* than the limit gives back half, rounded down. Resources and commodities both count and the player chooses freely among them. [R6 p.7-8], [FAQ 31, 33]
2. **Before the first attack** the robber is asleep: the discards happen, but nobody moves the robber and nobody steals. [R6 p.7]
3. After the first attack: base rule. The stolen card is random among resources and commodities. Progress cards can't be stolen by the robber.

If the first attack happens on the very roll that is a 7, the robber wakes first and is moved for that 7. [R6 p.6 order], [FAQ 119]

### 2.5 Progress cards
**Drawing.** With symbol T on the event die, each player with level L >= 1 on track T draws one card from deck T if **red die <= L + 1**:

| Level | 0 | 1 | 2 | 3 | 4 | 5 |
|---|---|---|---|---|---|---|
| Red die | none | 1-2 | 1-3 | 1-4 | 1-5 | 1-6 |

[R6 p.3, p.6]. Order: from the turn player on. An empty deck: the players still waiting get nothing. [FAQ 101]

**Point cards** (Printing, Constitution) are laid face up at once, also in another player's turn. They don't count for the limit and can't be stolen. [R6 p.10]

**Limit 4.** [R6 p.10], [FAQ 102]
- Not your turn: discard down to 4 at once, before production. You see the new card first and choose freely. [FAQ 96]
- Your turn: you may hold more until you end the turn; then discard down to 4.
- Build: deal all draws first, then ask every player over the limit (together). The exact interleaving is **NOT CONFIRMED** and only matters with a nearly empty deck.

**Playing.** Any number a turn, also cards drawn this turn, in your own action phase only. A played or discarded card goes face down to the **bottom** of its deck; there is no discard pile and no reshuffling. [R6 p.10], [FAQ 103, 104]. Cards can't be traded [FAQ 100] or thrown away without need [FAQ 97].

**Useless plays.** If public information already shows a card would do nothing, it may not be played (Mining without a mountain). If the player could not know (monopolies), it is played and spent. [FAQ 98], [R6 p.10]

### 2.6 Trade
- With players: any mix of resources and commodities. No progress cards. [R6 p.7]
- With the bank, any of the 8 kinds for any other: 4:1; 3:1 with a general harbour, also for commodities [FAQ 36]; a special 2:1 harbour only for its own **resource** (never for the matching commodity), but it may buy a commodity.
- 2:1 also: the merchant's resource (owner only) [FAQ 59, 61]; the kind named with Merchant Fleet this turn; **every commodity with trade level 3** [R6 p.8].
- The best rate counts; rates never add up.

### 2.7 City improvements and metropolises
| Track (index) | Pays with | Card deck | Level names 1-5 (official; ours may differ) | From level 3 on |
|---|---|---|---|---|
| Science (0) | paper | science | School, Library, Aqueduct, Theater, University | resource when you got nothing (2.3) |
| Trade (1) | cloth | trade | Market, Trading House, Merchant Guild, Bank, Great Exchange | commodities 2:1 |
| Politics (2) | coin | politics | Town Hall, Embassy, Fortress, Courthouse, High Assembly | may promote level 2 knights to 3 |

- One level at a time, any number of levels a turn, any track, whatever the dice said. [FAQ 18, 19]
- You need at least one city on the board. After losing your last city you keep levels, abilities and cards, but can't improve until you have a city again. [R6 p.8], [FAQ 10, 17]
- Abilities stay at levels 4 and 5. [FAQ 20]

**Metropolis.**
- First player to reach level 4 on a track takes its metropolis and puts it on one of their cities that has none.
- If another player reaches **level 5 first**, they take it from the holder and put it on their own city. The old holder keeps the city (now a plain city that can be pillaged), any wall and all levels, and loses 2 points. [R6 p.8], [R5 "The Metropolis"], [FAQ 24]
- Once its holder is at level 5, or once anybody reached 5 first, it never moves again. [FAQ 22]
- A second player reaching level 4 gets no metropolis, only the level.
- **Free city needed:** you may not buy level 4 or 5 unless you have an available city. [R6 p.8], [R5], [FAQ 26]. Build it as: level 4 or 5 needs one own city without a metropolis, **or** (level 5) you already hold that track's metropolis.
  - **NOT CONFIRMED:** whether the city is also needed when the purchase would *not* bring you a metropolis. All three texts are unconditional, so we require it always.
- A metropolis doesn't move between your own cities when you go from 4 to 5 (no rule allows it).
- It protects its city from being pillaged, not from the robber. [FAQ 23]

### 2.8 Walls and knights
**Wall:** only under a city, one per city, 3 at most at a time. A metropolis may have one. Pillaged city: its wall goes back to the player. Walls don't stop barbarians. [R6 p.8], [FAQ 27, 29, 30]

**A knight on the board**
- stands on a corner with no building and no other knight; one per corner. Distance rule does not apply. [R6 p.9]
- For **other** players it acts like a building, active or not: no road past it, their longest road is cut there, no settlement on that corner. Roads that already exist stay. [R6 p.9], [FAQ 38, 56, 116, 117]
- The owner can't settle on that corner either; the knight has to move first. [R5 "Moving a Knight"]
- It does not stop anyone from settling on a *neighbouring* corner.
- It does not protect a tile from the robber. [FAQ 120]

**Recruit** (sheep + ore): a level 1 knight, inactive, on an empty corner touching one of your roads. Never directly onto another knight. No level 1 piece left (both on the board): not possible. [R6 p.9], [FAQ 49]

**Promote** (sheep + ore): the piece is replaced by the next level; active/inactive stays. Needs a free piece of the higher level. Level 2 to 3 needs politics level 3. **Each knight at most once a turn**, also through Smithing; different knights are fine. Allowed right after recruiting. [R6 p.9], [R5 "Promoting a Knight"], [FAQ 39, 42, 53]

**Activate** (wheat): inactive to active. Allowed right after recruiting and right after an action.

**Actions.** Only in your own action phase, only with an active knight that was **not activated this turn**. Each action makes it inactive. After an action you may activate it again, but it can't act again this turn. Promoting an active knight and then acting is fine. [R6 p.9], [FAQ 45, 48]. A knight can't be put to sleep or removed at will. [FAQ 46, 54]
1. **Move:** along your own connected roads to an empty corner. It may pass your own buildings and knights, not another player's piece. Roads built this turn count. [R6 p.9], [FAQ 50, 51]
2. **Displace:** same path rule, but the end corner holds another player's knight that is **weaker** (lower level; active or not doesn't matter). Your knight takes the corner. The owner must then move the displaced knight along *their own* roads, starting from that corner, to an empty corner under the same path rule; if there is none it goes back to their supply. Its active state doesn't change. It can't displace anyone in turn. The corner your knight came from is allowed if it is reachable. [R6 p.10], [FAQ 37, 43, 44]
3. **Chase the robber:** the knight stands on a corner of the robber's tile. Move the robber to another tile and steal one card, exactly like the base robber move. Not while the robber is asleep. Level doesn't matter. [R6 p.10]

### 2.9 The barbarians
**Track:** the ship starts on the first space and lands on the eighth: **the 7th ship roll is the attack.** [Counted on the printed track in R6 p.3 and R5 p.4; no text gives the number.]

**Attack,** resolved at once; nobody can activate knights first. [FAQ 4]
- Barbarians = number of cities on the board, a metropolis counting **1**. [R6 p.11], [FAQ 2]
- Defenders = sum of the levels of **all active** knights of all players. Nobody can hold knights back. [FAQ 1, 3]

**Barbarians > defenders: they win.**
1. Look only at players who own a city without a metropolis (the others can't lose one).
2. Among those, the lowest active strength loses. Everybody tied for lowest loses **one** city each. [R6 p.11], [R5], [FAQ 14]
3. The owner chooses which city. [FAQ 16]. It becomes a settlement and loses its wall.
4. No settlement piece left: the city piece is turned on its side and counts as a settlement. It must be upgraded back before any other settlement is upgraded. [R6 p.11]. (Older: only in [FAQ 15], without the "first".)
5. If nobody can lose a city, nothing happens.

**Defenders >= barbarians: the island wins.**
1. One player alone with the highest active strength: +1 defender point. Owning no city doesn't matter. [FAQ 8]
2. Several tied for highest: no point; each of them, from the turn player on, draws the top card of a deck of their choice, also from a track where they have no level. [R6 p.11], [FAQ 5]. A point card drawn this way counts. [FAQ 9]. The hand limit applies as in 2.5.
3. Highest strength is 0 (only possible with no plain city or metropolis left): **NOT CONFIRMED**; nobody gets anything.

**After either result:** all knights become inactive, the ship goes back to the start, and the first time this happens the robber wakes up on the desert. [R6 p.6, p.11]. Then the roll goes on with production or the 7.

### 2.10 Longest road
Base rules (5 or more, ties keep the holder). A knight of another player cuts the road, active or not. Recompute after a knight is placed, moved or removed, and after Diplomacy. When one action makes two changes (a displaced knight fleeing, Treason, Diplomacy with your own road) recompute **once, at the end**. Confirmed for Diplomacy [FAQ 88]; **NOT CONFIRMED** for the other two, same logic.

### 2.11 Winning
The turn player wins the moment they have 13. Points gained in somebody else's turn count when your own turn starts, if you still have them. A pillaged city, a lost merchant or a lost metropolis takes points away at once.

### 2.12 Where older editions differ
| Topic | 6th (we build this) | 5th / older |
|---|---|---|
| Card names | see section 3 | Alchemist, Bishop, Warlord... |
| Robber before the first attack | beside the track, not on the board | already on the desert, can't move. Same effect |
| Treason: your knight | same level **or lower**, your choice | same level; a basic one if you have no such piece |
| Pillaged with no settlement piece | upgrade that one first | not in the rulebook; the FAQ has it, without "first" |
| 5-6 players | paired players | special build phase (see section 7 for what we build) |
| Seafarers | target + 2 points | same |

---

## 3. Progress cards
`id` = use this in code. "Asks" = somebody other than the player has to answer. All are played in your action phase unless noted. Texts: [R6 p.13-15].

### Science (deck 0): 2+2+1+2+2+2+2+2+2+1 = **18**
| Card (older name) | id | Copies | Exact effect | Refuse when | Asks |
|---|---|---|---|---|---|
| Alchemy (Alchemist) | `alchemy` | 2 | **Only before the roll.** You choose yellow and red (1-6 each, a total of 7 is fine). Then the event die is rolled normally and resolved first. The chosen red die counts for drawing cards. [FAQ 67-71] | after the roll | no |
| Crane | `crane` | 2 | Buy one improvement for 1 commodity less (level 1 is free). One Crane per improvement. All other improvement rules hold. [FAQ 79-81] | no affordable legal improvement | no |
| Engineering (Engineer) | `engineering` | 1 | Build one wall for free. | no city without a wall, or 3 walls built | no |
| Invention (Inventor) | `invention` | 2 | Swap two number discs anywhere, except 2, 6, 8 and 12. No building needed. The robber stays on its tile and blocks the new number. [FAQ 105-107] | same tile, a tile without a disc, two equal numbers | no |
| Irrigation | `irrigation` | 2 | 2 wheat for each **different** fields tile next to at least one of your buildings. City or settlement makes no difference. Take what the bank has. | no such tile, or bank out of wheat | no |
| Medicine | `medicine` | 2 | Upgrade a settlement to a city for 2 ore + 1 wheat. One card per city. [FAQ 108] | normal city rules, can't pay | no |
| Mining | `mining` | 2 | Like Irrigation: 2 ore per mountain tile. | as above | no |
| Road Building | `roads` | 2 | Place 2 free roads under normal road rules; you may stop after one. | no road piece or no legal edge | no |
| Smithing (Smith) | `smithing` | 2 | Promote 1 or 2 different knights for free, all promotion rules hold (once a turn each, free piece, politics 3 for level 3). [FAQ 111-113] | nothing can be promoted | no |
| Printing (Printer) | `printing` | 1 | 1 point, face up at once. | never in hand | no |

Robber and Irrigation/Mining: the card is not production, so a robber on the tile doesn't matter. **NOT CONFIRMED** in words; the text counts tiles only.

### Trade (deck 1): 2+2+6+2+4+2 = **18**
| Card (older name) | id | Copies | Exact effect | Refuse when | Asks |
|---|---|---|---|---|---|
| Commercial Harbor | `harbor` | 2 | For the rest of this turn you may, **once per opponent**, offer one resource card of your choice, face down. If they hold any commodity they must give you one of *their* choice and get your card. If they hold none you keep your card and that offer is used up. [FAQ 76-78], [R5 almanac] | you hold no resource, or no opponent holds a card | **the opponent** picks the commodity |
| Guild Dues (Master Merchant) | `guild` | 2 | Choose a player with **more points than you**, look at their resources and commodities, take any 2 (1 if they have only 1). | nobody qualifies, or their hand is empty | no |
| Merchant | `merchant` | 6 | Put the merchant on a land tile next to one of your buildings. While it is yours: +1 point and that tile's **resource** 2:1. The robber doesn't disturb it. It stays until somebody plays another Merchant. [R6 p.7], [FAQ 58-62] | tile not next to you; already yours on that tile | no |
| Merchant Fleet | `fleet` | 2 | Name one of the 8 kinds: any number of 2:1 bank trades with it this turn. Two Fleets = two kinds. | already 2:1 through a Fleet | no |
| Resource Monopoly | `monoRes` | 4 | Name a resource: every opponent gives you 2 of it, or 1 if they have only 1. | never | no |
| Trade Monopoly | `monoCom` | 2 | Name a commodity: every opponent who has it gives you 1. | never | no |

- Merchant on a **desert**: the text says any land tile next to your building. Allowed: 1 point, no rate. **NOT CONFIRMED.** Never on a gold tile.
- Two Commercial Harbors in one turn: one offer per opponent *per card*. **NOT CONFIRMED** (the texts speak of the turn you play the card).

### Politics (deck 2): 2+2+3+2+2+2+2+1+2 = **18**
| Card (older name) | id | Copies | Exact effect | Refuse when | Asks |
|---|---|---|---|---|---|
| Diplomacy (Diplomat) | `diplomacy` | 2 | Remove one **open** road (below) of any player. Another player's goes to their supply. Your own: you may at once build 1 road for free anywhere legal, or not at all. [FAQ 88-93] | no open road | no |
| Encouragement (Warlord) | `encourage` | 2 | All your knights become active for free. Those just woken can't act this turn. | you have no inactive knight | no |
| Espionage (Spy) | `spy` | 3 | Look at one opponent's progress cards, take 1 or none. | their hand is empty | no |
| Intrigue | `intrigue` | 2 | Displace an opponent's knight standing on a corner that touches one of your roads. You need no knight; level doesn't matter. It flees like in 2.8. | no such knight | **its owner** picks the corner |
| Sabotage (Saboteur) | `sabotage` | 2 | Every opponent with **as many or more** points than you gives back half their resources and commodities, rounded down, own choice. No threshold: 2 cards means 1 goes. Walls don't help. [FAQ 110] | nobody affected holds 2+ cards | **each of them** |
| Taxation (Bishop) | `tax` | 2 | Move the robber to another tile and steal 1 random card from **each** opponent with a building there, one per player. An empty tile is allowed. [R6 p.15], [FAQ 73-75] | before the first attack | no |
| Treason (Deserter) | `treason` | 2 | Choose an opponent. They choose one of their knights and remove it. You may then place a knight of that level **or lower** from your supply, on a legal recruiting corner, active exactly if the removed one was. Level 3 is fine without politics 3. If you can't place, the knight is still gone. [R6 p.15], [FAQ 82-87] | that player has no knight | **they** pick the knight |
| Constitution | `constitution` | 1 | 1 point, face up at once. | never in hand | no |
| Wedding | `wedding` | 2 | Every opponent with **more** points than you gives you 2 resources/commodities of their choice, or all if they have fewer. | nobody qualifies with a card | **each of them** |

**Open road.** Road `e` of player q is open if one of its two corners has **none** of these: another road of q, a building of q, a knight of q. [R6 p.15]
- Another player's building or knight on that corner does *not* close it, and a road cut in the middle by an opponent is *not* open, because your own next road is still there. [FAQ 89, 94]
- A settlement may be left without a road. [FAQ 91]
- A knight can never be cut off, because a road ending at a knight isn't open. [FAQ 90]
- Loops: the FAQ's ship answer [FAQ-S 18] calls roads in a closed ring open; the 6th edition's wording doesn't. **NOT CONFIRMED**; we follow the 6th edition (a ring has no open road).

**Treason knight acting at once:** a knight placed active may act this turn. [FAQ 83] says yes; [R6 p.9] says only knights active at the start of the action phase act. We follow the FAQ, since it answers exactly this.

---

## 4. State, moves, phases

### 4.1 Options: `st.rules.x.ck`
`{}`. No options in the first version. (Official optional rules, only if Tim asks: Easy Start, Knight-Errant, the "nasty" barbarian vote; all in [R5 "Variants"].)

### 4.2 `st.x.ck`
```js
{
  ship: 0,                 // 0..6 = steps made; the 7th step attacks and sets it back to 0
  attacks: 0,              // attacks so far; robber awake = attacks > 0
  ev: null,                // last event die: { f: 'ship' | 0 | 1 | 2, red: 1..6 }
  last: null,              // last attack for the page: { barb, def, by: [strength per seat], win: bool, hero: seat|-1, tied: [seats], lost: [{ p, v }] }
  lvl: [[0,0,0], ...],     // per seat: science, trade, politics
  metro: [null,null,null], // per track { p, v }
  walls: [],               // corners with a wall (owner = st.vOwner)
  side: [],                // corners whose settlement is a city piece on its side
  kn: [],                  // { p, v, s: 1|2|3, on: 0|1, rest: 0|1, up: 0|1 }
  def: [0, ...],           // defender points per seat
  pts: [[], ...],          // point cards face up: 'printing' / 'constitution'
  decks: [[ids],[ids],[ids]], // last element = top. HIDDEN: others see the three lengths
  hand: [[ids], ...],      // HIDDEN: others see lengths
  merch: { p: -1, h: -1 },
  fleet: [],               // kinds at 2:1 this turn
  harbor: [0, ...],        // Commercial Harbor offers left per opponent this turn
  force: null,             // [yellow, red] set by Alchemy until the roll
  esc: null,               // { r } resource offered face down through Commercial Harbor. HIDDEN
  notes: [[], ...],        // per seat, last 12 private facts { n: log number, ... }. HIDDEN from other seats
}
```
- `rest` = woken this turn, can't act. `up` = promoted this turn. Both go back to 0 for all knights in `turnStart`, so a knight woken in the 5-6 player build step can act on its owner's next turn. [R5-56 "Activation of Knights"]
- A city is `vLevel` 2; a metropolis is only an entry in `metro` (don't invent a level 3). A pillaged city is `vLevel` 1.
- Pieces left = 2 minus own `kn` entries of that level; walls left = 3 minus own `walls`.
- `turnEnd`: `fleet = []`, `harbor` all 0.

### 4.3 What must be hidden
| Secret | Others see | How |
|---|---|---|
| `hand[q]` | number of cards | `hide` replaces by length; `mine` gives `me.hand` |
| `decks` | three lengths | `hide` (nobody sees the order, also not the owner) |
| `notes`, `esc` | nothing (`esc`: that an offer is on) | `hide`; `mine` gives `me.notes` |
| hand shown by Guild Dues / Espionage | only the player who played it | never in the phase data (public): `mine` returns `me.peek = { p, res }` or `{ p, cards }` while that phase is on and `seat` is the one acting |
| Which card was drawn | "Red drew a science card" | log without the id; the id in that seat's note. Printing/Constitution are public |
| Which card was discarded for the limit | "Red put back a card" | log without the id |
| Cards moved by Guild Dues, Taxation, Wedding, Harbor, Espionage | who and how many | log without kinds; notes for the two players involved |
| Monopolies, Sabotage discards | monopoly: kind and count, public. Sabotage: count only, like the 7 | |

Points are all public. `E.view` during a game must never contain a card id outside `pts` and `me`; make that a test.

### 4.4 Moves (`ck.<name>`)
`in` = phases. All are listed by `list`; "message" = what `E.fail` says if applied anyway.

| Move | in | Legal when | Effect | Message |
|---|---|---|---|---|
| `ck.alchemy {y, r}` | roll | card in hand, `force` null, both 1-6 | card under its deck, `force = [y, r]`. `wrap.dice` returns `force` and clears it. The page sends `roll` right after | `Play it before you roll` |
| `ck.improve {k, v}` | main, build | owns a city; level < 5; can pay; for level 4-5 the free city rule. `v` = city for the metropolis if this purchase brings one, else -1 | pay, level + 1, maybe metropolis | `You need a city first` · `Already at the top` · `Need N cloth` · `You need a city without a metropolis` |
| `ck.wall {v}` | main, build | own city, no wall there, fewer than 3 | pay 2 brick | `Walls go under your cities` · `This city has a wall` · `No walls left` · `Need 2 brick` |
| `ck.recruit {v}` | main, build | level 1 piece left, corner without building or knight, touches an own road | pay, push `{ s:1, on:0, rest:0, up:0 }`, `updateLongest` | `No basic knights left: promote one` · `Knights stand on an empty corner at your road` · `Need sheep + ore` |
| `ck.activate {v}` | main, build | own, `on` 0 | pay, `on = 1, rest = 1` | `This knight is already active` · `Need wheat` |
| `ck.promote {v}` | main, build | own, `s < 3`, `up` 0, piece left, politics >= 3 for level 3 | pay, `s++, up = 1` | `Already promoted this turn` · `No stronger knight left` · `Level 3 needs politics level 3` · `Need sheep + ore` |
| `ck.move {v, to}` | main | own, `on` 1, `rest` 0, `to` reachable and empty | move, `on = 0`, `updateLongest` | `Wake the knight on an earlier turn` · `No road of yours leads there` |
| `ck.displace {v, to}` | main | as move, but `to` holds a weaker opponent knight | attacker moves there, `on = 0`; ask `ck.flee` | `Only a weaker knight can be pushed away` |
| `ck.chase {v, h, from}` | main | `attacks > 0`, knight ready, touches `st.robber`, `h` in `robberTo`, `from` in `victims` (-1 only if none) | `on = 0`, move the robber, steal | `The robber is still asleep` · `This knight is not next to the robber` · `Pick who to rob` |
| `ck.play {card, ...}` | main | card in hand, conditions of section 3 | card to the bottom of its deck, then the effect | `You don't have that card` and the reasons in section 3 |
| `ck.offer {to, r}` | main | `harbor[to] > 0`, `r` 0-4 in hand | see `ck.pay` | `You already made that offer` |

Arguments of `ck.play` (use exactly these fields so the list comparison works): crane `{k, v}` · engineering `{v}` · invention `{h, h2}` with `h < h2` · medicine `{v}` · smithing `{v, v2}` (`v2` = -1 for one knight; done in this order) · guild, spy, treason `{to}` · merchant `{h}` · fleet, monoRes, monoCom `{r}` (place in the hand) · diplomacy `{e}` · intrigue `{v}` · tax `{h}` · harbor, irrigation, mining, roads, encourage, sabotage, wedding: no arguments.

**Undo** (`undo: true`): improve, wall, recruit, activate, promote, move. Not: play, displace, chase, offer, alchemy (they reveal something or involve others).

**Reach** (for move, displace and flee): walk p's own roads from the start corner. Arriving at a corner: empty = may stop and go on; own building or own knight = go on, may not stop; another player's building or knight = end (a displace target if it's a weaker knight). The start corner is never a destination.

### 4.5 Phases (`E.ask`) and who acts
| Phase | Data | Who acts | Moves | Then |
|---|---|---|---|---|
| `ck.pillage` | `{ left: {seat: 1} }` | every player who must lose a city and has 2+ to choose from | `{v}` own city without metropolis | that city falls |
| `ck.reward` | `{ queue: [seats] }` | `queue[0]` | `{k}` a deck that isn't empty | draw, next in the queue |
| `ck.toss` | `{ left: {seat: count} }` | everyone over 4 cards | `{i: id}` one card at a time (id, not position) | count - 1 |
| `ck.aqua` | `{ left: {seat: 1} }` | every player with science 3 who got nothing | `{r}` 0-4 with bank > 0, or `{r: -1}` = no thanks | give 1 |
| `ck.flee` | `{ p, from, kn }` | the displaced knight's owner | `{to}` | place it, `updateLongest` |
| `ck.pay` | `{ why, left: {seat: count}, to }` | each named player | `{cards: [8 numbers]}`, `free: true` | sabotage: to the bank; wedding, harbor: to `to` |
| `ck.guild` | `{ to, count }` | turn player | `{cards: [8]}`, exactly `count = min(2, hand)`, `free: true` | cards move |
| `ck.spy` | `{ to }` | turn player | `{i: id}` or `{i: ''}` for none | card moves; may make 5+, fine until the end of the turn |
| `ck.desert` | `{ p }` | the chosen opponent | `{v}` one of their knights | remove, then `ck.post` if the turn player can place |
| `ck.post` | `{ s, on }` | turn player | `{v, s}` any legal corner and level <= s with a piece left, or `{v: -1, s: 0}` | place, `updateLongest` |
| `ck.roads` | `{ left: 1 or 2, why }` | turn player | `{e}` legal road or `{e: -1}` to stop | `E.built(st, p, 'road', e)`; ends at 0, no piece or no edge |

- **Skip the question when there is only one answer:** one city to lose, one flee corner, no flee corner (knight removed), one knight for Treason, all cards must go, one commodity kind for the Harbor. Taking part must not cost taps or online waiting time.
- `ck.pay` messages: `Give exactly N` · `You don't have those` · harbor: `Give a commodity`.
- Harbor: move the offered resource from the hand into `esc` before asking, so it can't be used twice; give it to the opponent when they answer. If they have no commodity, no phase, card back, `harbor[to]--`, log it.

### 4.6 Order inside the hooks
`on.rolled(st, t, d)`:
1. Roll the event die: `E.die(st)`: 1-3 ship, 4 science, 5 trade, 6 politics. Store `ev`.
2. Ship: `ship++`. At 7: compute both strengths, **write `last`**, pillage or reward (asks if needed), all `on = 0`, `ship = 0`, `attacks++`.
3. Symbol: deal the cards in turn order.
4. Ask `ck.toss` for everyone but the turn player with more than 4. (After a `ck.reward` the toss must be asked when the reward queue is finished.)

The core then pays out or handles the 7 when all asks are answered. `on.produced`: collect the science 3 players with all-zero `got`, ask `ck.aqua`. `on.turnEnd`: ask `ck.toss` for the turn player if over 4.

---

## 5. Hooks needed

### Already in API.md, use these
| Rule | Hook |
|---|---|
| Commodities | `kinds` |
| Second placement is a city | `on.placed`: `if (step >= st.n) st.vLevel[v] = 2` |
| No development cards | `wrap.deck` returns `[]` |
| City output | `wrap.yields` for `vLevel` 2 on tiles 0, 2, 4 |
| Attack, card draws | `on.rolled` |
| Science 3 | `on.produced` |
| Alchemy | `wrap.dice` |
| Walls | `wrap.handLimit` |
| Robber asleep | `wrap.robberOn` = `attacks > 0` |
| Knights and roads | `wrap.pass` false at an opponent's knight; `wrap.free` false where any knight stands |
| Trade rates | `wrap.rate` |
| Points | `points` (Metropolises, Defender, Merchant, Point cards) |
| City on its side | `wrap.limit('settle')` = `next() + side of p`. Don't lower the city limit: the side city must be upgraded first, and it reuses its own piece |
| Costs | `wrap.cost` / `E.payFor` for wall, recruit, promote, activate |

### Missing: ask the hook builder
1. **`wrap.city(st, p, v)`**: may settlement v be upgraded? Needed because `can` doesn't get the corner, and with a side city only that corner may be upgraded (`Rebuild the fallen city first`). Must also be used by the list of legal moves, the page's targets, the build step check and Medicine.
2. **The 5-6 player build step must not skip** a player who can only make an expansion move (improve, activate...). `canBuildAny` has to look at the expansion moves with `'build'` in `in`.
3. **`E.robberTo(st, p)` and `E.victims(st, p, h)` with all wraps applied**, callable from `ck.chase` and `tax`, and `E.moveRobber` / `E.steal` usable outside phase `robber` (friendly robber and the event `robbed` included).
4. **Order of asks:** first in, first out, and an ask made inside a phase's `apply` runs before the paused roll goes on.
5. **Page: `T.pickCards({ from, count, title, onDone })`**, the base game's "give back" picker, for `ck.pay` and `ck.guild`.
6. **Page: colour of the dice** (red one = `d[1]`) and a place for the third die, also in the roll animation.
7. **Page: draw the robber asleep** (a class on it) while `robberOn` is false.
8. For the mixing wave with `sea`: section 7.

---

## 6. Edge cases (each one a test)

**Setup and production**
1. After setup every player has 1 settlement, 1 city, 3 points, at most 3 cards, none of them a commodity.
2. A city on forest, number rolled: 1 wood + 1 paper. On hills: 2 brick, no commodity.
3. Two cities on one forest tile, bank has 5 wood and 1 paper: both get 1 wood, nobody gets paper.
4. Robber on the tile (after the first attack): no commodity either.
5. Science 3, not a 7, the only matching tile is blocked by the robber: may take 1 resource. On a 7: nothing.
6. Science 3 and 1 card received: no choice offered. Science 3 can't take a commodity.

**7, walls, robber**
7. 2 walls, 11 cards on a 7: nothing lost. 12 cards: 6 go back.
8. 8 cards of which 5 commodities, no walls: 4 go back, any mix.
9. A 7 before the first attack: discards happen, the phase after is `main`, robber tile unchanged, no steal.
10. `ck.chase` and `tax` before the first attack are refused.
11. 7th ship and a total of 7 on the same roll, first attack: attack first, then discards, then the robber is moved.
12. The wall of a pillaged city stops counting on that same roll's 7.

**Barbarians**
13. The first 6 ships do nothing; the 7th attacks; the ship is at 0 afterwards and the next attack needs 7 more.
14. 4 plain cities + 1 metropolis = strength 5.
15. Strength equal (5 against 5): defenders win.
16. Inactive knights count 0. A single active level 3 counts 3.
17. Cities: A 1 metropolis, B 2, C 2, D 1 (strength 6). Active: A 0, B 1, C 1, D 2 (strength 4): barbarians win, B and C each lose a city, A and D nothing.
18. Lowest player has only settlements: skipped, the next lowest pays.
19. All cities are metropolises and the barbarians win: nobody loses, knights still go inactive, the ship returns, the robber wakes.
20. The loser has 3 plain cities: they choose. With 1: no question.
21. Loser with 5 settlements on the board: city goes on its side, counts 1 point, produces like a settlement, and any other upgrade is refused until it is a city again.
22. Side city upgraded back with 3 other cities on the board: allowed, normal cost.
23. Two tied for highest: no point, both pick a deck, turn player's side first. Third player gets nothing.
24. Reward card for a player who isn't on turn and holds 4: discards one before production.
25. A player without a city but with the strongest knights gets the defender point.
26. A player who loses their last city keeps levels and cards; `ck.improve` is refused; science 3 still works.
27. City pillaged on a roll of its own number: pays as a settlement.
28. Turn player reaches 13 through the defender point: wins at once. Another player reaching 13: only when their turn comes.

**Improvements and metropolis**
29. Level 1 draws on red 1 and 2, not 3. Level 5 draws on every red number. Level 0 never.
30. A at 4 holds the metropolis, B goes to 4: nothing. B goes to 5: it moves to B's city, A drops 2 points, B gains 2. A then going to 5 doesn't get it back.
31. One city, already a metropolis (trade): politics 4 refused, trade 5 allowed.
32. Level 5 while another player holds the metropolis at level 5: allowed with a free city, no metropolis.
33. The city that lost its metropolis can be pillaged in the next attack.
34. Crane for level 1 costs nothing and still needs a city.

**Knights**
35. Recruit, activate, then move in the same turn: refused. Next turn: allowed.
36. Move an active knight, activate it again, move again in the same turn: refused; it defends though.
37. Promote an active knight and move it: allowed. Promote the same knight twice, once by Smithing: refused.
38. Two level 1 knights on the board: third recruit refused; after promoting one: allowed.
39. Politics level 3. Smithing on a level 2 and a level 1 knight with both level 2 pieces in use: works if the level 2 goes first (it frees a piece), refused the other way round.
40. A knight can't pass an opponent's inactive knight; it can pass its own settlement.
41. Level 2 displaces level 1; the owner may flee to the corner the attacker came from if their own roads lead there. Level 2 against 2: refused.
42. A displaced active knight stays active. Without any free reachable corner it returns to the supply.
43. A knight placed in the middle of an opponent's 6-road line cuts it to 3 + 3: the longest road card is lost. When the knight leaves, it is recomputed.
44. A settlement next to a knight's corner is allowed; on it, not, also not by the knight's owner.
45. A road can't be continued from a corner where an opponent's knight stands, unless the builder has another way in.
46. A knight in the 5-6 player build step can be activated and then acts on its owner's own next turn.

**Cards**
47. Decks add up: 18 + 18 + 18, copies as in section 3. Hands + decks + face-up point cards = 54 after every move of a random game.
48. Fifth card in another player's turn: discard before production. In your own turn: allowed until End, then asked.
49. Alchemy 3 + 4: event die still rolled and resolved first, then the 7.
50. Mining with no mountain is refused and the card stays. Resource Monopoly for wool nobody has: card is spent.
51. Irrigation: two cities on one field and a settlement on another: 4 wheat, not 6. Bank has 3: 3.
52. Invention refuses 2, 6, 8, 12 and the desert; works under the robber, which stays.
53. Diplomacy on your own road, rebuilt so that your road is as long as before: you never lose the longest road.
54. Diplomacy on a road ending at an opponent's settlement: open, allowed. On a road ending at its owner's knight: refused.
55. Treason: the opponent gives up a level 3; you have none left of level 3 but a level 2: you may place level 2 with the same active state. No legal corner: the knight is still gone.
56. Sabotage: an opponent with equal points and 7 cards gives back 3; one with fewer points nothing.
57. Wedding: equal points gives nothing; more points with 1 card gives that 1.
58. Harbor: opponent without commodities: your card comes back, no second offer to them this turn.
59. Taxation on a tile with two opponents, one of them with 2 buildings there: exactly 1 card from each.
60. Merchant: played by B, A loses the point and the 2:1 rate at once.
61. Espionage can take an Alchemy; it can't be played before the next own turn.
62. No view, log or phase data shown to seat X contains another hand's card, a drawn card's id or the deck order.

---

## 7. Combining

### 5-6 players
- **What the site does now:** the older "extra build" step after each turn. The current official rule is **paired players**: after player 1's turn, the third player to the left takes a full action phase, without the dice and without trading with players. [R6-56], [PAIR]
- **Build: keep the site's extra build step**, for the same reason the base game has it, using the publisher's own rules for exactly this pairing: allowed are roads, settlements, cities, walls, **improvements, recruiting, activating and promoting**; not allowed are knight actions, progress cards and any trade. [R5-56]. Paired players would be a change to the base game too: a later option, and Tim's call.
- Points made in that step count when the player's own turn comes (as now).
- Two deserts: the robber sleeps on the one in `st.robber`.

### Islands (`sea`)
Wave 4, not the first version. [R6 p.12], [PAGE], [R5 "Seafarers of Catan Variant"]
- Points to win: scenario + 2.
- "Road" also means ship: Road Building may place ships, Diplomacy may take open ships (own ship out = a ship back in, own road out = a road back in) [FAQ 64, 66], knights travel over connected roads and ships, including to corners in open sea. A new knight can't be placed on an all-sea corner [R5].
- A ship may not be moved away if that cuts a knight off from its owner's network.
- Gold tiles pay only resources, also to cities. No merchant on gold. A player with a gold choice waiting has received something, so science 3 doesn't trigger.
- The pirate, like the robber, enters only after the first attack. A ready knight on a corner of its tile may chase it. Taxation moves only the robber. [FAQ 63]
- The attack counts all cities and all knights on all islands.
- Best with maps without hidden tiles and without many small islands.
- **Extra hooks then:** a common "place one free road or ship" question for `ck.roads`; `sea` asking "may this ship leave?"; a common "move the pirate" helper; the network walk crossing from road to ship only at an own building.

### Variants (`tb`), Explorers (`ep`)
Not in the first version. Official combination sheets exist on [PAGE].

### House rules
| Rule | With ck |
|---|---|
| Friendly robber (2 points or fewer) | applies to the 7, the chase and Taxation through `robberTo`. Everyone starts with 3 points, so it rarely matters |
| Balanced board, Spread | only the deal. Invention may break the balance later; that's fine |
| Beginner board | allowed (base tiles). The rulebooks print their own starting map; not copied |
| Points to win | default 13. Suggest 10-16 in the settings row |
| Three offers a turn, 600-turn stop | unchanged |

---

## 8. A sensible computer player
One set of rules, the levels only differ in care: Easy skips the barbarian sums half of the time and never displaces; Medium follows this list; Hard adds the lookahead noted below. Read only public data plus the own hand.

**How soon is the attack?** Need `k = 7 - ship` ship rolls. Until the seat can act again there are `n` rolls (n players), each a ship with 1/2. Chance of an attack in that time:

| k | 1 | 2 | 3 | 4 |
|---|---|---|---|---|
| 3 players | 88% | 50% | 13% | 0 |
| 4 players | 94% | 69% | 31% | 6% |

(5 and 6 players: same binomial sum.) Call it `risk`.

**Knights and wheat**
1. Recruit the first knight in the first turns when sheep + ore are there and no settlement or city is possible; two by the time the ship is at 4.
2. If `risk >= 30%`, compute: `need = cities - active strength of everybody`, and whether this seat would be among the lowest with a plain city.
   - Would lose a city: activate as many as needed to no longer be lowest, or to save the island. **A lost city costs about 5 cards, a wheat is one card:** this comes before any build except a winning one.
   - Safe, but one more level gives the *sole* highest strength and the island wins: do it, it's a point for 1 wheat (or a promotion).
   - Already sure to be safe and not the hero: keep the wheat.
3. No plain city at all: knights only for the defender point.
4. Keep 1 wheat back when `ship >= 4` and a knight is inactive.
5. Right after an attack all knights sleep: don't pay to wake them until `risk >= 30%`, except to chase the robber next turn.
6. Actions with a ready knight, only if `risk < 30%` or it can be woken again: chase the robber from an own good tile (nearly always right); displace a knight that cuts the own longest road; else stay.
7. Place new knights: a corner next to an own strong tile or the robber, or in an opponent's longest road. Never on the corner of the next planned settlement.

**Order of spending:** win now > save a city > settlement or city by the base plans > improvements > knights > wall (when over the hand limit) > road.
**Improvements:** commodities are only good for this. Pick the track with the most income; go on in one track to 3, then race to 4 if nobody holds that metropolis, or to 5 if the holder is at 4. Trade 3 first if commodities come mixed. Keep a second city before level 4.
**Trades:** value a commodity like 1.3 resources while its track is below 5. Don't offer a leader the last commodity for level 4 or 5.
**Cards:** play free gain at once (Mining, Irrigation, Smithing, Engineering, Medicine, Crane when affordable, Road Building when a road is wanted). Merchant always, on the resource with most income. Monopolies when the tiles rolled since the last turn suggest at least 3 cards. Wedding, Guild Dues when behind. Sabotage when the affected hands sum to 12+. Encouragement when it saves 2+ wheat and `risk >= 30%`. Taxation on the tile with most opponents. Invention only if own expected cards rise. Alchemy: the total that pays most, never a 7 with a big hand; red low if the own levels are low.
**Answers:** pillage: the city with the fewest dots, without wall if equal. Reward and `ck.reward` deck: politics if knights are few, else trade. Toss: the card with the lowest value above. Flee: best corner by rule 7. Treason victim: weakest, inactive first. Giving cards: the base discard logic, commodities of a finished track first.
**Hard only:** try the top 5 plans with `apply` on a copy and score points, income, safety from the next attack; don't peek at decks or hands.

---

## 9. The page

### Always visible at 393 px
Nothing here may push the board or the hand off the first screen.
1. **Barbarian strip** above the board, one line, about 28 px: 7 dots with the ship on them, then `Barbarians 5 · Knights 3`, red when the island would lose now. Tap = sheet with every player's active strength and who would lose a city.
2. **Dice:** yellow, red, event die (ship or track symbol). Red must look red: it decides the cards.
3. **Board:** knights = shield with 1, 2 or 3 bars in the player's colour, grey and dimmed when inactive, a small "zz" when woken this turn; wall = band under the city; metropolis = gate in the track's colour; merchant; the robber asleep.
4. **Own hand:** 8 kinds. Resources and commodities in one row, commodities after a gap; hide kinds with 0. The hand count box turns red above the own limit (7 + 2 per wall), not at 8.
5. **Own cards:** a chip `Cards 3` next to the hand; tap = sheet with the cards.
6. **Own tracks:** three small bars (level 0-5, colour, metropolis mark), also in the opponents' cards, with their knights, walls and number of progress cards.

### Buttons
Road, Settlement, City as now. New: **Knight**, **Wall**, **Improve**, Trade, End. The Card button is gone. With no space for one row, two rows of four; keep each at least 44 px high.

| What | Taps |
|---|---|
| Recruit | Knight, then a glowing corner (2) |
| Act with a knight | tap the knight: small box with Activate, Promote, Move, Chase; only possible ones lit, cost shown (2). Move/Displace: then a corner; displace targets glow red (3) |
| Chase | knight, Chase, tile, and a player if there are several (3-4) |
| Improve | Improve: sheet with three columns, next level, cost, what it brings, red numbers that draw (2). Metropolis: then tap a city, only if there are several |
| Wall | Wall, then a city (2) |
| Play a card | Cards, card, Play (3), then the target if needed: tile, knight, player, kind |
| Alchemy | before the roll a button `Set the dice` next to Roll, only when held; two rows 1-6, then Roll |
| Harbor | after playing: a row with each opponent; tap one, tap a resource |
| Over 4 cards | `Keep 4 cards: put one back`, opens on End by itself |

### Questions out of turn
Each needs a panel with one clear line, and a sound like the trade request: lose a city (tap one on the board), pick a deck (3 buttons), put a card back, take a resource (5 icons + No thanks), move the displaced knight (tap a corner), give cards (picker with counter), give up a knight (tap one). Others see who is being waited for: `Blue picks a city`.

### Attack moment
Show 2-3 seconds: ship lands, `Barbarians 5 - Knights 4`, strengths per player, then the result (`Red and Blue lose a city` / `Orange is the defender: +1` / `Red and Blue each draw a card`). It stays readable in the log. Reduced motion: only the text.

### Rules sheet (own words), order
Goal 13 · what cities pay · the ship and the attack · knights · improvements · cards (one line each, grouped by deck) · walls and the 7 · what is gone (development cards, largest army).

### Laptop
Strip and tracks move to the side column; the Improve sheet can be always open there.

---

## 10. Open points
Every **NOT CONFIRMED** above, in one place:
1. Bank shortage for commodities: base rule per kind.
2. Order when several science 3 players choose: together.
3. Draw all cards first, then discard to 4.
4. Free city also required for level 4-5 without a metropolis to gain: yes.
5. Defenders win with strength 0: no reward.
6. Longest road after a displaced knight or Treason: once at the end.
7. Irrigation and Mining ignore the robber.
8. Merchant on a desert: allowed.
9. Two Commercial Harbors: one offer per opponent per card.
10. A closed ring of roads has no open road.

**For Tim (plain default built meanwhile):** paired players instead of the extra build step for 5-6 players; names of cards and levels on the page.
