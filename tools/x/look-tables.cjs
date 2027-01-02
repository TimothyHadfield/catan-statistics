// A TEST, not on the site: the page's own clock (js/own/look-clock.js) for the expansions' look-aheads, and a ranking that stops at a hard
// deadline. Knows no board: what an expansion's looks and turns cost is handed in. How to use it: docs/expansions/tb-look-log.md, step 8.
//   const T = timer(COST);   T.go(st, now)  T.stop(st, now)  T.pause(usual, now)   as the page uses the clock
//   const ctx = T.look(st, seat, pause, now);   await ai.chooseWith(crew, next, st, seat, rng, ctx);   T.seen = [[kind, answers, tables, ms, late], ...]
// A look gets 8 tables, else 4, else none (the caller then plays Hard's own move): ctx.plan says which and until when.
'use strict';
const K = require('../../js/own/look-clock.js'), TABLES = 8, SPARE = 40, real = () => performance.now();

// what is still to come after this question until a person is on turn: look-clock.js ahead() with the numbers of the game in X
//   turn, rest = looks and ms of pauses of a later turn and of what is left of this one; step, town = the same for a later setup step and for the road after this town
const MASTER = { turn: [2.5, 1350], rest: [1.5, 500], step: [3.7, 540], town: [0.7, 270] }; // the base game's: gives exactly look-clock.js ahead()
function ahead(st, me, X) {
  const human = p => st.players[p].kind === 'human', n = st.players.length, r = { looks: 0, pause: 0 }, add = a => { r.looks += a[0]; r.pause += a[1]; }, turns = from => { for (let k = 0; k < n; k++) { if (human((from + k) % n)) return; add(X.turn); } };
  if (st.phase === 'setup') { if (st.sub === 'settle') add(X.town); for (let k = st.step + 1; k < st.order.length; k++) { if (human(st.order[k])) return r; add(X.step); } turns(st.order[0]); return r; }
  if (human(st.turn)) return K.ahead(st, me); add(X.rest); turns((st.turn + 1) % n); return r;
}
const keep = C => Math.max(2, Math.ceil(C / 2)) + (C > 2 ? 0.75 : 0), games = (C, n) => (n === 8 ? K.games(C, 8) : 2 * (C + Math.min(C, keep(C)))); // made-up games of a look: 2 tables with every answer, then to 4 and to 8 with the better half

// COST = { round: ms of the whole crew for one made-up game, looks, pause: of one computer's turn (the usual pauses), weight: { kind: share of the time, 1 = usual }, times: { kind: how much longer such a game is } }
function timer(COST) {
  const ck = K.make(), per = {}, c = { looks: COST.looks, pause: COST.pause }, weight = k => (COST.weight && COST.weight[k]) || 1, seen = []; let at = null, sum = [0, 0];
  const usual = k => per[k] || (per[k] = COST.round * ((COST.times && COST.times[k]) || 1));
  const costs = () => ({ turn: [c.looks, c.pause], rest: [c.looks * 0.6, c.pause * 0.37], step: [weight('setup'), 540], town: [0, 270] }); // 0.6 and 0.37: the base game's share of a turn
  const mine = st => st.players[st.phase === 'setup' ? st.order[st.step] : st.turn].kind === 'human';
  return {
    seen, per, clock: ck, costs,
    go(st, now) { // a computer's turn is over: turns get longer during a game, so what one costs is followed
      const k = st.phase === 'setup' || mine(st) ? null : st.turns + '/' + st.turn; if (k !== at) { if (at && sum[1]) { c.looks = c.looks * 0.7 + sum[0] * 0.3; c.pause = c.pause * 0.7 + sum[1] * 0.3; } at = k; sum = [0, 0]; } ck.go(st, now);
    },
    stop: (st, now) => ck.stop(st, now),
    pause(ms, now) { sum[1] += ms; return ck.pause(ms, now); },
    budget(st, me, pause, now) { if (mine(st)) return ck.budget(st, me, pause, now); const a = ahead(st, me, costs()); return { free: pause, left: Math.max(0, K.LIMIT - ck.spent(now) - pause - a.pause), ahead: a.looks }; },
    plan(B, kind, C, gone) { // look-clock.js plan() with 8 or 4 tables
      const w = weight(kind), ms = Math.min(3500, Math.max(0, B.free - gone) + Math.max(0, B.left - Math.max(0, gone - B.free)) * w / (w + B.ahead));
      for (const n of [TABLES, TABLES / 2]) { const need = games(C, n) * usual(kind); if (need <= ms) return { worlds: n, ms: Math.min(ms, need * 1.5) + SPARE }; } return null;
    },
    /** for one move: pause = the pause that runs while it thinks (0 for the others of a batch), now = the page's time as the question is asked */
    look(st, me, pause, now) {
      const B = this.budget(st, me, pause, now), t0 = real(), self = this;
      return { plan(kind, C) { sum[0]++; const y = self.plan(B, kind, C, real() - t0); if (!y) { per[kind] = usual(kind) * 0.98; seen.push([kind, C, 0, 0, 0]); return null; } return { worlds: y.worlds, until: real() + y.ms }; }, // skipped: next time it may be tried again
        done(kind, C, r) { per[kind] = r.late ? usual(kind) * 1.15 : usual(kind) * 0.7 + 0.3 * r.ms / r.games; seen.push([kind, C, r.tables, Math.round(r.ms), r.late ? 1 : 0]); } };
    },
  };
}

// The answers ranked on 2, 4 and 8 tables, the worse half dropped in between; answer 0 (Hard's own) always stays. A step that isn't complete at
// the deadline counts for nothing: the result is that of 8 or 4 whole tables, or none. yields lists of games with .until, gets the values in order.
//   deal(k) makes table k, game(k, i) = the game of answer i on it, mean(i, values) = its worth   -> { best, tables, q, late, games, ms }
function* rank(n, y, deal, game, mean) {
  const q = Array.from({ length: n }, () => []), t0 = real(), r = { best: 0, tables: 0, q, late: false, games: 0, ms: 0 }; let alive = q.map((_, i) => i), have = 0;
  for (const m of [2, 4, 8]) {
    if (m > y.worlds) break; const L = [], who = []; for (let k = have; k < m; k++) { deal(k); for (const i of alive) { L.push(game(k, i)); who.push(i); } }
    L.until = y.until; const got = yield L; r.games += L.length; if (got.length < L.length || got.some(v => v === undefined)) { r.late = true; break; }
    got.forEach((v, j) => q[who[j]].push(v)); have = m; alive.sort((i, j) => mean(j, q[j]) - mean(i, q[i])); if (m >= 4) { r.tables = m; r.best = alive[0]; }
    const stay = new Set(alive.slice(0, Math.max(2, Math.ceil(alive.length / 2)))); stay.add(0); alive = alive.filter(i => stay.has(i)).sort((i, j) => i - j);
  }
  r.ms = real() - t0; return r;
}
// For an arena, where no clock runs: every look draws 8, 4 or 0 tables from the shares the clock gave in the timed games.
//   sharesOf('traders:221/62/78,fish:497/24/0') = counts of looks with 8/4/0 tables by board; '8/1/1' alone = every board ('*')
//   drawn(shares, seed) = the ctx of one game: its own generator, nothing of the game's or the other seats' is drawn from; counts = what it drew
function sharesOf(text) {
  const out = {}; for (const x of String(text).split(',')) { const [a, b] = x.includes(':') ? x.split(':') : ['*', x], L = b.split('/').map(Number); if (!a || L.length !== 3 || L.some(v => !(v >= 0)) || !(L[0] + L[1] + L[2] > 0) || out[a]) throw new Error('shares: ' + x); out[a] = L; } return out;
}
function drawn(shares, seed) {
  let a = (seed >>> 0) ^ 0x9e3779b9; const next = () => { a = (a + 0x6d2b79f5) | 0; let t = Math.imul(a ^ (a >>> 15), 1 | a); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
  const sum = shares[0] + shares[1] + shares[2], counts = { t8: 0, t4: 0, t0: 0 };
  return { counts, plan() { const u = next() * sum, n = u < shares[0] ? TABLES : u < shares[0] + shares[1] ? TABLES / 2 : 0; counts['t' + n]++; return n ? { worlds: n, until: undefined } : null; }, done() {} };
}
module.exports = { timer, sharesOf, drawn, rank, ahead, games, MASTER, LIMIT: K.LIMIT };
