# Say why: the checklist (2026-12-31)

Tim: "make sure it's clear that you are using a progress card and not actually spending any resources. basically nothing should be ambiguous or unclear why it's happening".
Rule: a free action, a changed price, or cards that move without a trade name their reason, at the button or placement **and** in the message. A new card or event adds a row here.
Checked by reading every branch of the page's texts and by `tests/why.test.js` (whole computer games; rows marked T). The rest is read, not tested.

## Base game
| What | At the button or placement | In the message |
|---|---|---|
| Road Building | "Place 2 free roads. Road Building card, no resources" | "built a road (free: Road Building)" |
| Year of Plenty, Monopoly, Knight | the card's own picker | the card's name in the line |
| Robber on a 7 / by a Knight | "Move the robber" | who took from whom |
| Trade rate | "Wheat 2:1 (wheat harbour)" under the bank row | the trade line has both amounts |

## Cities & Knights: the 25 progress cards
| Card | Where the reason is |
|---|---|
| Alchemy | the play line carries both dice |
| Crane | sheet title "Crane card: 1 cheaper"; line "Crane: 1 cheaper" (T) |
| Engineering | "built a wall (free: Engineering)" (T) |
| Invention | "Tap the tile to swap with" under the card's name |
| Irrigation, Mining | "got 2 wheat (Irrigation)", "(Mining)" (T) |
| Medicine | city line "Medicine: 2 ore, 1 wheat" (T) |
| Road Building | "free roads, Road Building card, no resources" and in each road's line |
| Smithing | "Tap a second knight, also free"; "(free: Smithing)" (T) |
| Printing, Constitution | "drew Printing: 1 point" |
| Commercial Harbor | "You gave X and got Y"; a notice for the other player |
| Guild Dues | "Guild Dues: take 2 from Ann"; a notice for the other player |
| Merchant | rate line "(your merchant)"; tap him on the board |
| Merchant Fleet | play line "Wheat 2:1"; rate line "(Merchant Fleet card)" |
| Resource / Trade Monopoly | "collected 3 ore (Resource Monopoly)" (T) |
| Diplomacy | "removed a road"; your own is free to build again and says so |
| Encouragement | "knights wake for free" |
| Espionage | "Espionage card: you may take one" |
| Intrigue | the notice says who drove your knight off |
| Sabotage, Taxation, Wedding | the notice says who played it and what you lost |
| Treason | "Treason card, no resources"; "(free: Treason)" |

Other: science level 3 "(Waterworks: empty roll)" (T); barbarian reward "You held the island"; trade level 3 rate "(trade level 3)"; Auto improve says what it built and paid.

## Traders & Barbarians
| What | Where the reason is |
|---|---|
| Event cards: Earthquake, Good neighbours, Helping hand, Tournament, Calm seas, Plentiful year, Seven, Conflict, Trade lead | in brackets behind the cards that moved (T for the ones that move cards) |
| Fish: road, steal, swap | "Paid with 5 fish, no resources"; "(paid with fish)" |
| Two players: neutral building, tokens | "Now a free road for a neutral colour"; "Your swap: give back 2 cards"; "(paid with tokens)" |
| Barbarian on a road | "(barbarian on the road)" (T) |
| Attack: knight, prisoner, treason cards | "From the card, no resources"; "got a knight (free: card)" |
| Traders' road building card | "2 free roads (card): tap an edge" |
| Good neighbours, my own card to give | "Good neighbours: give Blue a card". In the title: a second line pushes the buttons under the hand on a phone |

## Explorers & Pirates
| What | Where the reason is |
|---|---|
| Gold after a roll | "You got 2 gold (gold field)", "(no card from the roll)" (T) |
| Village's better selling price | "sold 1 wheat for 1 gold (village)" |
| 3:1 bank for everybody | rate line "3:1 (for everybody)" |

## Seafarers
| What | Where the reason is |
|---|---|
| Free ship | "Place 2 free roads. Road Building card, no resources"; "built a ship (free: Road Building)", "(free: Diplomacy)" (T) |
| Moving a ship | "move it for free" at the ship |
| Pirate takes cloth | a notice for the one who lost it, with why he moved (T) |
| Pirate islands: the pirates at your towns | a notice with both strengths and the cards lost or won, yours only (T); the others' are in the log line |
| Pirate islands: your fight at the fortress | a notice with the die, your warships and the ships lost (T) |
| A fortress taken back | a notice for everybody: it is needed to win (T) |
| Pirate islands: a 7 | "took a card from you ... They rolled a 7" (T) |
