// The clock of the look-ahead (docs/look-live-plan.md): all computers' turns between two of the human's turns share one time limit, 15 s at
// Fast with the pauses between moves in it. The page keeps the clock and gives every move a budget; js/own/own-look.js (in its worker)
// makes a number of made-up tables out of it for each look. No time left = the network's own move, which is Expert v5.1's.
//   const c = CatanLookClock.make();  c.go(st, now) computers have to move; c.stop(st, now) a human has to; c.pause(ms, now); c.budget(st, seat, pause, now)
(function (root) {
  'use strict';
  const node = typeof module !== 'undefined' && module.exports;
  // ms: LIMIT = what thinking may use up to; HARD = pauses get shorter towards it; REPLY = answers to an offer of the human's, or discards in his turn
  const LIMIT = 12800, HARD = 14200, REPLY = 2500, TURN = 1350, REST = 500, STEP = 270; // TURN, REST, STEP = pauses still to come: a later turn, this one, a setup step
  const MOST = 32, LEAST = 8, LONGEST = 3500; // worlds of a look; the longest a look may take
  // how much of the time a kind of question gets, against looks still to come: towns decide most (leak map in docs/own-deep-plan.md on branch own-deep)
  const WEIGHT = { town1: 3, town2: 3, build: 1, offer: 1, 'offer cards': 1, end: 1 }, weight = k => WEIGHT[k] || 0.7;
  const human = (st, p) => st.players[p].kind === 'human', onTurn = st => (st.phase === 'setup' ? st.order[st.step] : st.turn);

  // what is still to come after this question until a human is on turn: looks = their weights added up, pause = ms
  function ahead(st, me) {
    const n = st.players.length, r = { looks: 0, pause: 0 }, turns = from => { for (let k = 0; k < n; k++) { const p = (from + k) % n; if (human(st, p)) return; r.looks += 2.5; r.pause += TURN; } };
    if (st.phase === 'setup') {
      if (st.sub === 'settle') { r.looks += 0.7; r.pause += STEP; }
      for (let k = st.step + 1; k < st.order.length; k++) { if (human(st, st.order[k])) return r; r.looks += 3.7; r.pause += 2 * STEP; }
      turns(st.order[0]); return r;
    }
    if (human(st, st.turn)) { for (let k = 1; k < n; k++) { const p = (me + k) % n; if (p === st.turn) break; if (!human(st, p)) r.looks += 0.7; } return r; }
    r.looks += 1.5; r.pause += REST; turns((st.turn + 1) % n); return r;
  }

  function make(options) {
    const o = Object.assign({ limit: LIMIT, hard: HARD, reply: REPLY }, options); let used = 0, from = null, mine = null, extra = 0; // mine = the turn is a human's
    const spent = now => used - extra + (from === null ? 0 : now - from);
    return {
      spent,
      go(st, now) { const m = human(st, onTurn(st)); if (m !== mine || (m && from === null)) { used = extra = 0; from = null; } mine = m; if (from === null) from = now; },
      stop(st, now) { if (from !== null) used += now - from; from = null; if (st.phase === 'over' || human(st, onTurn(st))) mine = true; },
      /** the pause before a move: the usual one, shorter when the round is getting long */
      pause(usual, now) { return mine ? usual : Math.min(usual, Math.max(15, (o.hard - spent(now)) / 10)); },
      /** at Normal the pauses are longer than at Fast: what is over doesn't count, nor does a wait for OK. Nothing to take off while the clock stands still */
      longer(ms) { if (from !== null) extra += Math.max(0, ms); },
      /** free = the pause, during which thinking costs nothing; left = time after it, for this look and all still to come */
      budget(st, me, pause, now) { const a = ahead(st, me); return { free: pause, left: Math.max(0, (mine ? o.reply : o.limit) - spent(now) - pause - a.pause), ahead: a.looks }; },
    };
  }

  // the games a look of n worlds plays with C answers, the worse half dropped at n/4 and n/2 (own-deep.js ranking)
  const games = (C, n) => n / 4 * (C + (C < 3 ? C : C / 2 + 0.75) + 2 * (C < 3 ? C : 2.5));
  // gone = ms since the move began; rate = questions a ms, per = questions a game. -> { worlds, ms } or null: not enough for LEAST
  function plan(B, kind, C, rate, per, gone) {
    const w = weight(kind), ms = Math.min(LONGEST, Math.max(0, B.free - gone) + Math.max(0, B.left - Math.max(0, gone - B.free)) * w / (w + B.ahead)); let n = MOST;
    while (n >= LEAST && games(C, n) * per / rate > ms) n -= 4;
    return n < LEAST ? null : { worlds: n, ms: Math.min(ms, games(C, n) * per / rate * 1.5) + 40 };
  }
  const api = { make, ahead, plan, games, weight, LIMIT, HARD, REPLY, MOST, LEAST };
  if (node) module.exports = api; else root.CatanLookClock = api;
})(typeof window !== 'undefined' ? window : globalThis);
