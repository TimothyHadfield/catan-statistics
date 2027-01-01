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
  // the games a look of n worlds plays with C answers, the worse half dropped at n/4 and n/2 (own-deep.js ranking)
  const games = (C, n) => n / 4 * (C + (C < 3 ? C : C / 2 + 0.75) + 2 * (C < 3 ? C : 2.5)), half = C => (C < 3 ? C : Math.max(2, C / 2 + 0.25) + 0.5);
  // The time shared out for each form of the look-ahead (own-look.js FORMS, MASTER.form in look-client.js). today = one setting for every kind.
  // more = openings and building get 32 worlds and 2 turns, the rest 16 and 1 (docs/master-plan.md, A4): per kind the most worlds, its part
  // of the time and the questions a game to start from; road, step, rest, turn, answer = looks still to come, in the same weights (ahead).
  const BIG = { town1: 4.9, town2: 4.9, openroad1: 2.2, openroad2: 2.2, build: 2.8 };
  const FORMS = {
    today: { most: () => MOST, weight, per: () => 28, games, longest: LONGEST, road: 0.7, step: 3.7, rest: 1.5, turn: 2.5, answer: 0.7 },
    more: { most: k => (BIG[k] ? 32 : 16), weight: k => BIG[k] || 0.7, per: k => (BIG[k] ? 28 : 14), games: (C, n) => n / 4 * (C + half(C) + 2 * half(half(C))), longest: 5000, road: 2.2, step: 7.1, rest: 2, turn: 3.4, answer: 0.7 },
  };
  const human = (st, p) => st.players[p].kind === 'human', onTurn = st => (st.phase === 'setup' ? st.order[st.step] : st.turn);

  // what is still to come after this question until a human is on turn: looks = their weights added up, pause = ms
  function ahead(st, me, form) {
    const F = form || FORMS.today, n = st.players.length, r = { looks: 0, pause: 0 }, turns = from => { for (let k = 0; k < n; k++) { const p = (from + k) % n; if (human(st, p)) return; r.looks += F.turn; r.pause += TURN; } };
    if (st.phase === 'setup') {
      if (st.sub === 'settle') { r.looks += F.road; r.pause += STEP; }
      for (let k = st.step + 1; k < st.order.length; k++) { if (human(st, st.order[k])) return r; r.looks += F.step; r.pause += 2 * STEP; }
      turns(st.order[0]); return r;
    }
    if (human(st, st.turn)) { for (let k = 1; k < n; k++) { const p = (me + k) % n; if (p === st.turn) break; if (!human(st, p)) r.looks += F.answer; } return r; }
    r.looks += F.rest; r.pause += REST; turns((st.turn + 1) % n); return r;
  }

  function make(options) {
    const o = Object.assign({ limit: LIMIT, hard: HARD, reply: REPLY, form: 'today' }, options), F = FORMS[o.form]; let used = 0, from = null, mine = null, extra = 0; // mine = the turn is a human's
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
      budget(st, me, pause, now) { const a = ahead(st, me, F); return { free: pause, left: Math.max(0, (mine ? o.reply : o.limit) - spent(now) - pause - a.pause), ahead: a.looks }; },
    };
  }

  // gone = ms since the move began; rate = questions a ms, per = questions a game. -> { worlds, ms } or null: not enough for LEAST
  function plan(B, kind, C, rate, per, gone, form) {
    const F = form || FORMS.today, w = F.weight(kind), ms = Math.min(F.longest, Math.max(0, B.free - gone) + Math.max(0, B.left - Math.max(0, gone - B.free)) * w / (w + B.ahead)); let n = F.most(kind);
    while (n >= LEAST && F.games(C, n) * per / rate > ms) n -= 4;
    return n < LEAST ? null : { worlds: n, ms: Math.min(ms, F.games(C, n) * per / rate * 1.5) + 40 };
  }
  const api = { make, ahead, plan, games, FORMS, weight, LIMIT, HARD, REPLY, MOST, LEAST };
  if (node) module.exports = api; else root.CatanLookClock = api;
})(typeof window !== 'undefined' ? window : globalThis);
