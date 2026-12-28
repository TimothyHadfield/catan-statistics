# Good Settler in the browser: test build

Tim: "I really want you to keep working on improveing the catan expert as much as you possibly can ... keep working until you
really feel there's nothing to improve anymore." Goal of the computer: "nearly impossible to have a winning record against in
the long run, no matter the human."

Written 2026-12-28, **before the first run**. Branch `gs-web`. Nothing here is on main or the live site. Question: can Good
Settler (GS, `docs/outside-match-plan.md`; 39.0% as 1 against 3 Experts, even = 25%) run in a phone browser and play the same
moves as the original?

## What it is
Commit and weights are the ones pinned in `outside-match-plan.md`. It picks its top move, no search.

- **Input:** 1,084 numbers seen from the seat (players 80, corners 432, roads 288, tiles 133, harbours 54, robber / phase / dice /
  bank / deck / titles / open offer 97) + 63 worked out from those (missing cards, dots, risk on a 7, harbour rates) = 1,147.
- **Net:** 4,558,735 weights. 78 tokens of width 192 (54 corners with their roads and harbours, 19 tiles, 4 seats, 1 for the
  rest), 4 transformer layers (6 heads, inner width 768, a learned bonus for token pairs that touch on the board), one summary
  of width 768.
- **Memory:** a GRU cell with 256 numbers a seat, carried through the whole game. It moves on once per question the net is
  asked, forced answers included.
- **Output:** a score for each of 286 moves (54 towns, 54 cities, 72 roads, roll, end, 5 discards one card at a time, 19 robber
  tiles, 3 victims, 25 bank trades, buy, knight, road card, 25 year of plenty, 5 monopoly, 10 offer-building steps, open,
  accept, decline, 4 partners, cancel) and a win estimate the player does not use.
- **One move of ours can be several questions:** an offer is built a card at a time, a discard is a question a card, the robber
  is tile then victim. The time that counts is the whole decision.

## What the browser version needs
| Part | File |
|---|---|
| Weights to one flat file, 32-bit and 8-bit (runner only, passed on as an artifact, never in the repo) | `tools/gs-web/convert.py` |
| The net: plain JS, plus a small WebAssembly kernel the file builds itself (speed pass, below) | `js/gs/gs-net.js` |
| Input from our engine's seat view, the 63 worked-out numbers, legal moves in their numbering | `js/gs/gs-encode.js` |
| The player: memory, offer building, its online rules; `choose` / `observe` as our computers have | `js/gs/gs-player.js` |
| Worker and timing page | `js/gs/gs-worker.js`, `gs-speed.html` |
| Runner jobs | `.github/workflows/gs-web.yml`, `tools/gs-web/`, `tools/match/` (trace for the side-by-side check; the browser version is the table entry `tools/gs-web/player.js:expert:int8`) |

- **8-bit:** weight tables are stored as whole numbers -127..127 with one scale for every 16 numbers of a row (first tried: one a
  row, see Results); bias, norm, small and input tables stay 32-bit. They are turned back into 32-bit numbers when loaded, so 8-bit saves download, not thinking time.
- **Seat-fair:** the input is built from the seat view (own cards, public counts). Deck numbers are the seat's unseen cards, as
  in the match. Our engine marks seats that can't pay for an offer at once; the player ignores that for seats that answer later.
- **Questions it can't say yes to:** the original is also asked about offers it can't pay, and its memory moves on. Our engine
  skips such seats, so the player follows the table with `observe` and asks its net then.
- **Harbours:** the net sees harbours only through "which corners touch harbour i". That table is taken from the game, so our
  spots only need another table. What it costs in strength is measured, not a bar.

## Bars (fixed, from the brief)
1. **Same moves:** the original's top move on at least **99.5%** of 5,000 recorded positions from whole games, 32-bit and 8-bit
   separately; largest score difference reported. Before that, two planted faults (input shifted by one, memory not carried on)
   must fail the same check.
2. **Speed:** p95 of a whole decision **under 1 s**, WebKit at 393 px, 4x slowdown, headless, on a runner. Also mean, max,
   download size, load time, memory. A simulated phone, not a real one.
3. **Strength:** 1 browser player vs 3 originals, 4,000 games, seed 1210: lower end of the 95% interval **above 23%**.

If the 8-bit version is too slow after one speed pass: stop and report. No smaller net.

## How each is measured
- **Positions:** GS seats play whole games through the match bridge (their harbours, online rules, seat-fair input). For every
  question the original gets, the server also returns its input, its 286 scores and its pick. The JS player gets our engine's
  state only, keeps **its own memory** the whole game, and is told the original's pick after each question so both stay in the same game.
  Compared: number and order of questions, input, scores, top legal move, the finished move. Only positions with **two or more
  legal moves** count towards the 5,000 (a forced move agrees by itself). Half from tables of 4 GS, half from 1 GS vs 3 Expert,
  all on different boards. Seed 1209.
- **Slowdown:** WebKit has no built-in one. The browser runs under a processor quota of 25% of one core (`systemd-run`, 10 ms
  periods, so all its threads share it). Checked against the same page without quota times 4; the worse of the two counts.
  The page plays whole games with GS in every seat, in a worker, and times question to answer.
- The first run (boards 1000 on, a dozen games) only shows the planted faults and tries the tools; the 5,000 come from boards 0 on.
  If whole games bring more than 5,000 positions, all of them count.
- **Games:** the match bridge with the 8-bit browser version in the first seat entry. More than 1% error games voids the run.
- At most 4 jobs at a time, unfinished jobs over all runs counted before each launch (cap 16).

## Results
**Planted faults** (run 52274668802, boards 1000 on, 12 games, 2,559 choices): input shifted by one 29.7%, memory not carried on
90.1%: both caught. The 32-bit version: 100%, scores within 0.00005. The 8-bit version as first written (one scale per table
row): 99.10%, **below the bar**. So other 8-bit formats are compared, on boards 1000 on only: a scale for every 32, 16 or 8
numbers, and the 0.2 MB of input tables left 32-bit. The best one within about 6 MB is then measured **once**, on boards 0 on.

**8-bit formats** (run 52275814809, boards 1000 on, 76 games, 16,170 choices; practice, not the bar):

| scale for every | input tables | MB | same top move | largest score difference (legal moves) |
|---|---|---|---|---|
| row | 8-bit | 4.67 | 99.08% | 0.83 |
| 32 | 8-bit | 5.19 | 99.23% | 0.59 |
| 32 | 32-bit | 5.34 | 99.70% | 0.23 |
| **16** | **32-bit** | **5.90** | **99.73%** | **0.16** |
| 8 | 32-bit | 7.02 | 99.80% | 0.16 |

Taken: 16 numbers a scale, input tables 32-bit. The 32-bit version: 100% of the same 16,170.

**Bar 1, same moves: passed by both** (run 52277507736, seed 1209, boards 0 on: 20 games of 4 GS, 60 of 1 GS vs 3 Expert, 0
errors, 19,915 questions, 14,735 with a choice):

| version | same top move | largest score difference, legal moves / all | legal moves or input different |
|---|---|---|---|
| 32-bit | **100%** (14,735) | 0.00004 / 0.00005 | 0 |
| 8-bit | **99.830%** | 0.142 / 0.170 (average 0.030) | 0 |
| 8-bit, plain JS kernel | 99.830% | 0.142 / 0.170 | 0 |
| fault: input shifted by one | 29.6% | 43 / 54 | |
| fault: memory not carried on | 90.7% | 8.5 / 9.2 | |

**Bar 2, speed: passed** (same run; WebKit 27.2, 393 px, 8-bit, whole games on our site's harbours, a simulated phone):

| | moves | mean | p95 | max | without the quota: mean / p95 / max |
|---|---|---|---|---|---|
| WebAssembly kernel | 1,773 | 53 ms | **120 ms** | 410 ms | 10.7 / 25 / 47 ms |
| plain JS | 788 | 208 ms | **478 ms** | 821 ms | 47 / 109 / 185 ms |

Quota checked in the run (2.5 ms in every 10 ms, 10,751 of 10,776 periods cut). Unthrottled times four is lower than or equal to
the quota figures, so those count. Download 5.90 MB (5.59 gzipped; 32-bit 18.2 MB), 0.55 s to unpack at quarter speed, 25 MB for
the net, about 120-160 MB more in the whole browser. The WebAssembly kernel (built by `gs-net.js` itself, no extra file) was the
one speed pass; plain JS is the fallback and passes too.

**Bar 3, strength: passed** (run 52280601098, seed 1210, 1 browser player (8-bit) vs 3 originals, 4,000 games, 0 errors):
**24.9%, 95% interval 23.6 to 26.2%**. The four seat turns of a board share board and dice, and a player equal to the original
wins exactly one of the four, so taken by board the interval is 24.3 to 25.4%; 880 of 1,000 boards gave exactly one win. This
shows that it plays the same, not how strong GS is (that is the match in `outside-match-plan.md`).

## Step 3a: search on top of GS, no training
Written 2026-12-28, **before the first game of any variant** (ninth audit, `expert-v4-plan.md` on `v4`). Question: does GS win
more if its likeliest moves are judged with its own value output?

**What the value output predicts** (run 52304642822, seed 1890, 1,200 games of the 8-bit browser version against itself, 486,090
questions and 234,897 "off turn" views, asked while another seat is about to roll; stated chance = (value + 1) / 2):

| | stated | won | correlation with winning | AUC | Brier (always saying the average) |
|---|---|---|---|---|---|
| own question | 29.4% | 26.6% | 0.305 | 0.677 | 0.180 (0.195) |
| opening | 27.1% | 25.8% | 0.067 | 0.540 | 0.198 (0.192) |
| turn 40-59 | 30.6% | 27.1% | 0.393 | 0.731 | 0.169 (0.198) |
| off turn | 25.4% | 24.8% | 0.265 | 0.665 | 0.180 (0.187) |

- It is the **own chance of winning**, of the seat whose view it is given, as their docs say: right scale (stated 25% wins 22%, 64%
  wins 56%, 97% wins 96%), the four seats add up to 1.05, and a seat's own step from question to question changes it by 0.0-0.3
  points on average, whatever it did. Not points: it tells winning about as well as final points (0.31 and 0.36).
- **Too sure of itself:** a 10-point difference is worth 7.5 (off turn 5.8). In the opening it knows almost nothing.
- Off turn it reads 2.4 points lower than the own view a moment before. So moves that end the turn and moves that don't
  may not be compared straight away: all candidates must be judged at the same kind of moment.
- **It hardly tells GS's own candidates apart** (run 52313551600, seed 1891, the net's own move always played, 160 and 320 games):
  a move GS finds 7-20 times less likely is judged only 0.6 points worse on average, with a spread of 4.8, and better 43% of the
  time. Most of a difference is noise, so a less likely move must win by a clear margin. Judging right after the move also
  called buying better than ending the turn 91% of the time (played on to the next roll: 22%), so that way is dropped.

It predicts winning, so on with it, with low hopes.

**The player `gs+s`** (`js/gs/gs-search.js`, table entry `tools/gs-web/player.js:expert:int8/s40far/c15`):
1. Only when the top move's share is under 90%. Candidates: at most 4 with a share of at least 2%. Offers, forced moves, opening
   roads and the choice of partner stay with the net.
2. For each candidate in the same sampled worlds (other hands, dev cards and deck dealt from the Expert's card counting, same dice):
   play it, let the net finish the turn without offers, roll for the next player, read the own win chance. If somebody else must
   act first (a discard, an answer) it is read there. An accepted offer counts as closed with this seat.
3. Average over worlds + c x ln(share); highest wins. Worlds are added while the budget (all net calls of the decision, the real
   ones included) lasts.

**Variants, 1 `gs+s` vs 3 GS, 1,000 games each on the same boards, seed 1800** (three, no more):

| | net calls at most | c: win chance to gain per e-fold less likely |
|---|---|---|
| `s40far/c15` | 40 | 1.5 points (changes 19% of the judged moves) |
| `s40far/c30` | 40 | 3 points (11%) |
| `s10far/c15` | 10, for the phone | 1.5 points |

Each is also timed as in bar 2. **The bar, once,** with the variant that won most: 4,000 games, seed 1220, lower end of the 95%
interval by board above **25.5%**. A miss closes step 3a. If a 40-call variant is the one, the report says which budget is playable.

**Practice** (run 52319786635, seed 1800, 1,000 games each, 0 errors, intervals by board; time a decision at quarter speed, WebKit,
393 px, whole games with search in every seat, 611-838 moves):

| | wins | moves changed | mean | p95 | max |
|---|---|---|---|---|---|
| `s40far/c15` | 23.4% (21.0 to 25.8) | 4.2% | 209 ms | **1,248 ms** | 1,570 ms |
| `s40far/c30` | **25.9%** (23.5 to 28.3) | 2.5% | not timed, same budget | | |
| `s10far/c15` | 24.1% (21.6 to 26.6) | 3.5% | 102 ms | **350 ms** | 609 ms |

Plain GS gets 25%. None is above it for sure; the one that changes least did best. As planned, `s40far/c30` plays the bar.

**The bar: missed** (run 52381896576, seed 1220, 4,000 games, 0 errors): **26.05%, 95% interval by board 24.8 to 27.3%**; needed a lower
end above 25.5%. **Step 3a is closed.** No retuning, and by the plan no 2,000 games against the Expert. A small gain of up to about
2 points is not ruled out; it isn't shown either.

**Why it doesn't help more.** The value output tells who is winning, not which of two good moves is better:
- `s40far/c30` changed 2.0 moves a game (7,901 in 4,000 games). By its own judgement each was worth 5.6 points (measured on seed
  1891), about 3.3 after correcting for how sure of itself it is off turn: some 6 points of wins a game. The games gave +1.05
  (-0.2 to +2.3). So most of the judged gain wasn't there. Picking the best of several noisy numbers picks the luckiest error.
- The variant that trusted the value more (`c15`, 3.2 changes a game) was not better: 23.4% on the practice boards.
- 10 or 40 calls: no difference shown (24.1 and 23.4%, difference -0.7, -3.4 to 2.0). More sampled dice and cards average out luck in
  the game, not the net's own error, which is the same in every sample. That last part is reasoned, not measured.

**Playable budget:** 10 calls (p95 350 ms at quarter speed). 40 calls is over the 1 s limit (1,248 ms), so it couldn't have shipped as is.

**As a teacher for training (3b):**
- The changed moves of this search: no. They aren't shown to win more, so a net trained on them would mostly learn the noise.
- The value output as a judge of positions (a starting point for the critic in 3b): usable, once its overconfidence is corrected and
  it is trained further on real results. GS's own moves as examples: unaffected by this result.
- A search that could teach would have to compare moves by whole games played to the end from the same position, on runners, at far
  more than 40 calls a move. Not tried; what it would gain is unknown.

**Not verified:** `s40far/c30` wasn't timed on its own (same budget as `c15`); play against people or the Expert; our harbour spots with
search; judging with the views of the other three seats, or at the seat's own next turn, was not tried.

## What shipping would still need
- Tim's yes: the Expert would then be somebody else's network (Good Start Labs, Apache-2.0), with credit and licence texts for it
  and for fastCatan (MIT) on the site, and the 5.9 MB weights in our repo.
- Only tables of 4 at 10 points. 3 players, 5-6 players, other targets and variants keep today's Expert.
- The page has to keep each seat's notes (256 numbers, the offer being built, offers made) with the saved game, tell every GS seat
  about each offer (`observe`), and ask seats clockwise. A game joined halfway starts with an empty memory.
- Our harbour spots, measured below. Offline use: the weights in the page's cache.
- No randomness: the same board and dice give the same game. A real iPhone has not been tried.

## Harbours
Our spots need nothing but the other table, which the player already takes from the game. Cost, measured with 1 browser player vs 3
Expert (b180), the same 1,000 boards and dice both ways, seed 1211, 4,000 games each, 0 errors (run 52285802356; intervals by board):

| harbour spots | wins |
|---|---|
| theirs | 40.3% (38.8 to 41.9); the original had 39.0% on other boards |
| **ours (the site's)** | **36.5% (35.0 to 38.0)** |
| difference | -3.9 points (-5.9 to -1.8) |

So it still beats the Expert clearly (even = 25%). How much of the loss is GS not knowing our spots and how much is the Expert, made
for our spots, playing better on them was not separated. Whether GS and its original agree on our spots can't be checked:
the original only knows its own.
