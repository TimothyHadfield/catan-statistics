# Win odds, player names and Past games (in-person game)

Built 2026-11-29 (planned and built in one pass, as the brief allowed).

## Tim's words
- "for the manual game, could you have the user select which colors are playing, and then once initial settlements and roads are placed the game estimates each user's chance of winning by the starting positions and whatnot?"
- "could you also save the finished games to the user's account so that they can go to past history and whatnot? Also let the user name each color by the specific user."

## What it does
- **Start screen:** tap 2 to 6 colours in turn order (the number on each chip is the turn order) and type an optional name for each one. Recent names are suggested. Only the chosen colours appear after that.
- **Chance to win:** once every colour has its 2 starting towns and 2 roads, the dots table gets a "win" column. The percentages always add to 100. They are frozen at the start, so later towns don't change them. The "?" button explains them in plain words, including how accurate they are.
- **Finish → Who won?** The game is saved to Past games, and a new game starts with the same players. A game that is never finished (no winner entered) is **not saved**.
- **Past games:** a list (winner, players, date) and a detail view (start chance, start dots, towns, winner, dice chart). It is kept on the device. After signing in (Google or email), games are saved to the account (one write per finished game), and the games already on the device can be moved to the account with one button.

## Ground truth
The app's Hard computer playing itself. `tools/winodds-sim.js` makes starting positions (towns and roads placed by a mix of Hard, Medium and Easy computers plus random "wild" picks, so there are good, bad and odd starts), then plays each start to the end many times with new dice and a new deck each time. The win share from those playouts is the "true" chance for that start.

- Training: 5,100 starts × 16 playouts ≈ 81,600 games (3 to 6 players).
- Test (not used for fitting): starts played 100 times each. That is 15,000 / 25,000 / 12,000 / 12,000 games for 3 / 4 / 5 / 6 players.

## Method
A fast scoring formula (multinomial logit). Each player gets a score = Σ weight × feature + a small turn-order term. Chance = e^score ÷ the sum over all players. Whole percentages are rounded by largest remainder, so they add to 100. Fitted with `tools/winodds-fit.js`, which writes `js/winodds-model.js`. The pure code is in `js/winodds.js` (used by the page, the tests and the tools).

Features, in plain words (per player, from the 2 starting towns):
- dots (pips) on wood, brick, sheep, wheat and ore separately
- dots on whichever resource is scarce on this board
- how many kinds of resource the towns touch, and how many different numbers
- 3:1 and 2:1 harbours reached
- room to build: the dots of the best 2 open corners 1–2 roads away, and how many there are
- city power = min(wheat, ore), road power = min(wood, brick), total dots squared

Biggest weights: wheat, ore, wood, brick, sheep, then road power, kinds, and city power. Turn order barely matters (each seat within ±0.08).

## Measured accuracy (test starts)
| Players | Better than an even split (Brier skill) | Off by, on average | Favourite won | Even share |
|---|---|---|---|---|
| 3 | 23% | 8.8 points | 60% | 33% |
| 4 | 19% | 8.0 points | 50% | 25% |
| 5 | 15% | 7.4 points | 43% | 20% |
| 6 | 15% | 6.6 points | 41% | 17% |

- For comparison, "total dots only" scores 14 / 12 / 8 / 9% skill, and "turn order only" scores about 0.
- Calibration is good. At 4 players, predicted chances of 4 / 15 / 25 / 35 / 45 / 55 / 64 / 75% won 4 / 16 / 26 / 36 / 44 / 50 / 63 / 70% of the time.
- "Off by" is measured against a 100-playout estimate, which carries some noise of its own (noise-corrected RMSE: 11.5 / 10.2 / 9.7 / 8.7 points).
- **In plain words (shown under "?"):** the favourite wins about twice as often as an even share, and a given chance is usually within about 8 points. Real players are not the Hard computer, so treat it as a guide.

## How others built it
Found by a web search on 2026-11-29; the pages themselves were not opened.
- [The fair Catan board quest](https://boardgameanalysis.com/the-fair-catan-board-quest/): expected return by turn order and spot.
- [Catan Monte Carlo (Columbia)](http://www.columbia.edu/~jsl2239/catan.html): simulates how fast each start collects resources.
- [ML + search for initial placement (OSF)](https://osf.io/mb4q5): learns placement value from games.
- [Best and worst Catan setups (Medium)](https://medium.com/codex/the-best-and-worst-catan-board-setups-989df4ba550a)
- [Deep Catan (Cazenave)](https://www.lamsade.dauphine.fr/~cazenave/papers/DeepCatanEvo.pdf)
- [Catanatron](https://github.com/bcollazo/catanatron): a Catan bot simulator with a value function over similar features.
- [JSettlers2](https://github.com/jdmonin/JSettlers2): classic bot; scores starts by resource "ETA".
- Szita, Chaslot and Spronck, "Monte-Carlo Tree Search in Settlers of Catan" (2010).

Our approach follows the common one: simulate games with bots, then fit a cheap formula on pip and resource features.

## Accounts and storage
- Firebase project th-board-games, using the same app instance as online rooms (one uid per player; signing up upgrades an anonymous login).
- Path `games/catan/users/{uid}/history/{gameId}` = `{at, data}` (data is a JSON string under 200 KB).
- Rules: owner only, no anonymous writes, only those two fields. These are in `_online/firestore.rules` (part 8), tested fail-first in the emulator (16 checks), and deployed.
- Device copy: localStorage `catan.history` (up to 300 games) and `catan.names` (12 recent names).

## Tests
- `tests/winodds.test.js`:
  - odds only after setup
  - only the chosen colours, summing to 100 for 3–6 players
  - a dominant start gets the highest chance
  - later towns ignored
  - picker order, names, history merge, save/load
- `tests/ui.tracker-winodds.mjs`: WebKit at 393×659 and 1280×800.
- `tests/ui.account-roundtrip.mjs`: real th-board-games with the claude-test account. Finish signed out, sign in, move, then a new device signs in and sees the game.

## NOT verified
- How well the bot ground truth matches real human games (no human game data).
- Google sign-in (the popup can't run headless, and 127.0.0.1 isn't an authorised domain). Email sign-in was tested for real.
- With 6 players on a phone, the last rows of the dots table scroll inside their box.
