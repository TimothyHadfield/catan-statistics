// Played-out look-ahead on top of our own network (docs/own-deep-plan.md): its best few answers to a question are played on by the
// network itself, in every seat, on many made-up copies of the table (same cards and dice for every answer), and judged by how those
// games go: won or lost, or its win output at the start of my n-th next turn.
//   const ai = CatanOwnDeep.make(net, { plans: { town1: { top: 8, worlds: 64, rounds: 2 }, ... } });    choose / observe as own-player.js
//   everyone: [2, 99] = the limits on offers all four seats keep in the imagined games (left out: the others keep the usual ones)
//   looks: 12 = at most 12 looks in one move and none after an offer was dropped in it (0 or left out = no limit, as in the 39% test)
// A copy holds only what the seat can know: other hands, cards and deck are dealt from the seat's view and the Expert's card counting,
// the dice are new. ctx.memory keeps: 'own:<seat>' the seat's notes, 'own-cards:<seat>' the counting, 'own-pub:<seat>' what the seat
// knows of the others' notes (offers made, cards seen).
(function (root) {
  'use strict';
  const node = typeof module !== 'undefined' && module.exports;
  const E = node ? require('../engine.js') : root.CatanEngine;
  const AD = node ? require('../adapter.js') : root.CatanGame;
  const X = node ? require('../expert.js') : root.CatanExpert;
  const N = node ? require('./own-encode.js') : root.CatanOwnEncode;
  const P = node ? require('./own-player.js') : root.CatanOwnPlayer;
  const EMPTY = { give: [0, 0, 0, 0, 0], want: [0, 0, 0, 0, 0], n: 0 };
  // one plan a kind of question: top = answers tried, min = least share of the network's choice, sure = no look if its share is higher,
  // worlds, rounds = my turns ahead (0 = to the end), c = win chance per e-fold of being less likely, z = how many standard errors an
  // answer must be ahead of the network's own, halve = drop the worse half twice on the way
  const PLAN = { top: 4, min: 0.02, sure: 0.9, worlds: 16, rounds: 2, c: 0, z: 0, halve: false };

  // ------------------------------------------------------------ kinds of question
  function classOf(a, A) {
    if (a < A.city) return 'town'; if (a < A.road) return 'city'; if (a < A.tile) return 'road'; if (a < A.steal) return 'tile'; if (a < A.deal) return 'victim'; if (a < A.misc) return 'deal';
    if (a === A.roll) return 'roll'; if (a === A.end) return 'end'; if (a >= A.discard && a < A.bank) return 'discard'; if (a >= A.bank && a < A.buy) return 'bank'; if (a === A.buy) return 'buy';
    if (a >= A.knight && a < A.give) return 'card'; if (a >= A.give && a <= A.open) return 'offer'; if (a === A.cancel) return 'cancel'; return a === A.yes ? 'yes' : 'no';
  }
  // t = a question as own-player.js shows it to ctx.trace
  function kindOf(t) {
    const vw = t.vw, s = t.sit; if (s.answering) return 'answer'; if (s.offer) return 'partner'; if (s.steal) return 'victim';
    if (vw.phase === 'setup') return (vw.sub === 'settle' ? 'town' : 'openroad') + (vw.step < vw.n ? 1 : 2);
    if (vw.phase === 'discard') return 'discard'; if (vw.phase === 'robber') return 'tile'; if (vw.phase === 'roads') return 'freeroad'; if (vw.phase === 'roll') return 'before roll';
    if (N.none().some((_, r) => s.draft.give[r] || s.draft.want[r])) return 'offer cards';
    const c = classOf(t.pick, N.idsOf(vw)); return c === 'town' || c === 'city' || c === 'road' ? 'build' : c === 'buy' || c === 'card' ? 'dev' : c;
  }
  function shares(t) { let m = -Infinity, s = 0; for (const a of t.ok) m = Math.max(m, t.logits[a]); const p = t.ok.map(a => Math.exp(t.logits[a] - m)); for (const x of p) s += x; return p.map(x => x / s); }
  // the answers worth trying, the network's pick first
  function candidates(t, top, min, more) {
    const p = shares(t), l = t.ok.map((a, i) => ({ a, p: p[i] })).sort((x, y) => (y.a === t.pick) - (x.a === t.pick) || y.p - x.p), out = l.filter((x, i) => i < top && (i === 0 || x.p >= min));
    if (more && t.vw.phase === 'main' && !t.sit.offer) { const A = N.idsOf(t.vw); for (const c of ['offer', 'end']) if (!out.some(x => classOf(x.a, A) === c)) { const y = l.find(x => classOf(x.a, A) === c); if (y) out.push(y); } }
    return out;
  }

  // ------------------------------------------------------------ what a seat can know about the others' notes
  // m = seat q's notes as seen by seat me: the card of a steal counts only if I was part of it too
  function followAs(st, me, q, m) {
    for (const e of st.log) {
      if (!(e.n > m.seen)) continue;
      const mine = e.k === 'robber' && (e.p === me || e.from === me), his = e.k === 'robber' && (e.p === q || e.from === q);
      N.follow({ n: st.n, log: [e] }, e.k !== 'robber' || (mine && his) ? q : -1, m);
      if (e.k === 'offer' && e.p === q) {
        if (m.turn !== st.turns) { m.turn = st.turns; m.made = 0; m.draft = { give: N.none(), want: N.none(), n: 0 }; }
        m.made++; m.sig[N.sigOf({ give: e.give, want: e.get })] = st.turns; m.draft.n += E.sum(e.give) + E.sum(e.get) + 1;
      }
    }
  }
  const kept = (ctx, key, make) => { const m = ctx.memory || (ctx.memory = new Map()); if (!m.has(key)) m.set(key, make()); return m.get(key); };
  const pubOf = (ctx, me, n) => kept(ctx, 'own-pub:' + me, () => Array.from({ length: n }, () => N.freshNotes(n)));
  const cards = ctx => ({ memory: ctx.memory, key: 'own-cards' });
  const cut = (st, me) => (Array.isArray(st.deck) ? AD.seatView({ ...st, hist: undefined, histVp: undefined }, me) : st);

  function follow(st, me, ctx) { // after every move of anyone; also at the start of a choice
    N.follow(st, me, P.notesOf(ctx, me, st.n)); const pub = pubOf(ctx, me, st.n); for (let q = 0; q < st.n; q++) if (q !== me) followAs(st, me, q, pub[q]);
    return X.observe(st, me, cards(ctx));
  }
  // the start of a choice, as plain data: what the look-ahead starts from
  function start(st, me, ctx, everyone) { // everyone: the limits on offers all four seats are imagined to keep
    const vw = cut(st, me), T = follow(vw, me, ctx), pub = pubOf(ctx, me, st.n); if (everyone) for (const m of pub) m.limits = everyone;
    return { me, vw, T: T && JSON.parse(JSON.stringify(T)), notes: JSON.stringify(pub.map((m, q) => (q === me ? P.notesOf(ctx, me, st.n) : m))) };
  }

  // ------------------------------------------------------------ made-up copies of the table
  function world(S, rng) {
    const { vw, me } = S, B = S.B || (S.B = X._t.beliefs(vw, me, S.T)); let s;
    for (let k = 0; k < 12; k++) { // somebody who had the points would have won already
      s = X._t.sampleWorld(vw, me, B, rng); s.stats = vw.stats; if (!s.players.some((_, q) => q !== me && E.vp(s, q) >= vw.rules.vp)) break;
    }
    if (s.phase === 'trade') { // who offers has what it gives, who said yes has what was asked (the counting can be wrong after a discard): cards change hands
      const f = s.offer, need = s.players.map((_, q) => (q === me ? null : q === f.from ? f.give : f.resp[q] === true ? f.get : N.none()));
      for (let q = 0; q < s.n; q++) if (need[q]) for (let r = 0; r < 5; r++) while (s.players[q].res[r] < need[q][r]) {
        const d = need.findIndex((x, i) => x && i !== q && s.players[i].res[r] > x[r]), y = s.players[q].res.findIndex((c, i) => c > need[q][i]); if (d < 0 || y < 0) break;
        s.players[d].res[r]--; s.players[q].res[r]++; s.players[q].res[y]--; s.players[d].res[y]++;
      }
    }
    s.dseed = Math.floor(rng() * 2147483647) || 7; s.hist = undefined; s.histVp = undefined; s.log = [];
    if (s.phase === 'trade' && s.offer.stage === 'ask') { // the seats still to answer: who can pay is decided by the made-up hands, not by the real ones
      const o = s.offer = JSON.parse(JSON.stringify(s.offer)), d = q => (q - o.from + s.n) % s.n;
      o.resp = o.resp.map((r, q) => (d(q) > d(me) ? (E.canPay(s.players[q].res, o.get) ? null : false) : r));
    }
    return JSON.stringify(s);
  }
  // seats answer and discard clockwise
  function actor(st) {
    const l = E.actors(st); if (l.length < 2) return l[0];
    const from = st.phase === 'trade' ? st.offer.from : st.turn; for (let i = 0; i < st.n; i++) if (l.includes((from + i) % st.n)) return (from + i) % st.n;
    return l[0];
  }

  // the choice itself: p = the network's shares of the answers (its own pick first), get(i, k) = how answer i did in world k.
  // tools/own/leak.js scores settings with this same function.
  function rank(p, plan, get) { const it = ranking(p, plan); let s = it.next(); while (!s.done) s = it.next(s.value.map(([i, k]) => get(i, k))); return s.value; }
  // the same in steps, so that own-look.js can play the worlds at the same time: yields [answer, world] pairs, takes their results
  // in that order. undefined = no time left for it: the choice is then made from the worlds every answer was played in (none: the network's own).
  function* ranking(p, plan) {
    let n = plan.worlds; const q = p.map(() => []), stages = plan.halve ? [n >> 2, n >> 1, n] : [n]; let alive = p.map((_, i) => i);
    const mean = (i, m) => { let s = 0; for (let k = 0; k < m; k++) s += q[i][k]; return s / m + plan.c * Math.log(p[i]); };
    for (let m of stages) {
      const ask = []; for (let k = q[0].length; k < m; k++) for (const i of alive) ask.push([i, k]);
      const got = yield ask; let late = false;
      for (let at = 0; at < got.length; at += alive.length) { if (alive.some((_, j) => got[at + j] === undefined)) { late = true; continue; } alive.forEach((i, j) => q[i].push(got[at + j])); }
      if (late) { m = n = q[0].length; if (!n) return { best: 0, q, late }; }
      alive.sort((i, j) => mean(j, m) - mean(i, m)); if (m === n) break;
      const keep = new Set(alive.slice(0, Math.max(2, Math.ceil(alive.length / 2)))); keep.add(0); alive = alive.filter(i => keep.has(i)); // the network's own answer always stays for the comparison
    }
    let b = alive[0];
    if (b !== 0 && plan.z) { let m = 0, s = 0; for (let k = 0; k < n; k++) m += q[b][k] - q[0][k]; m /= n; for (let k = 0; k < n; k++) s += (q[b][k] - q[0][k] - m) ** 2; if (mean(b, n) - mean(0, n) < plan.z * Math.sqrt(s / Math.max(1, n - 1) / n)) b = 0; }
    return { best: b, q };
  }

  function make(net, options) {
    const o = Object.assign({ plans: {}, limits: null, world }, options), counter = { calls: 0 };
    const counted = { run(x, g, n) { counter.calls++; return net.run(x, g, n); } }, mind = P.brain(counted), base = P.make(mind, { quick: true, limits: o.limits }), inner = P.make(mind, { quick: true, whole: true });
    const stats = { choices: 0, questions: 0, looked: 0, changed: 0, calls: 0, most: 0, broken: 0, capped: 0, kinds: {} }; // capped = questions left to the network by options.looks

    // One copy played on. forced = my answers to the questions with a choice, from the start of the choice on; then the network
    // answers everything. marks = [1, 2, 4]: my win output at the start of my 1st, 2nd, 4th next turn; end = go on to the end of the
    // game. Returns { v: a number per mark, win: 1, 0 or -1 (not played to the end) }; after the end of the game a mark holds the result.
    function playout(w, S, forced, marks, end) {
      const s = JSON.parse(w), me = S.me, notes = JSON.parse(S.notes), ctx = notes.map((m, q) => ({ memory: new Map([['own:' + q, m]]) })), v = [], at_ = [], c0 = counter.calls, turn0 = s.turns, last = marks.length ? marks[marks.length - 1] : 0; let at = 0, mine = 0, seen = -1;
      ctx[me].trace = t => { if (at >= forced.length) return undefined; const a = forced[at++]; if (!t.ok.includes(a)) throw new Error('forced answer not allowed: ' + a); return a; };
      for (let i = 0; s.phase !== 'over'; i++) {
        if (i > 20000) throw new Error('stuck');
        if (s.phase === 'roll' && s.turn === me && s.turns > turn0 && s.turns !== seen || s.phase === 'roll' && S.vw.phase === 'setup' && s.turn === me && s.turns !== seen) {
          seen = s.turns; mine++; if (marks.includes(mine)) { v.push(mind.ask(s, me, { draft: EMPTY }, notes[me]).value); at_.push(counter.calls - c0); } if (!end && mine >= last) return { v, win: -1, at: at_ };
        }
        const p = actor(s), a = inner.choose(s, p, null, ctx[p]); if (p === me) ctx[me].trace = null;
        try { E.apply(s, p, a); } catch (e) { if (a.t !== 'deal') throw e; stats.broken++; E.apply(s, p, { t: 'cancel' }); } // a made-up hand that can't keep a promise: no deal
        for (let q = 0; q < s.n; q++) N.follow(s, q, notes[q]); s.log = [];
      }
      const win = s.winner === me ? 1 : 0; while (v.length < marks.length) { v.push(win); at_.push(counter.calls - c0); } return { v, win, at: at_ }; // at = questions used up to each mark
    }

    // the best of the candidates C; picks = my answers given so far in this choice
    function look(S, picks, C, plan, rng) {
      const W = [], r = rank(C.map(c => c.p), plan, (i, k) => { if (!W[k]) W[k] = o.world(S, rng); const r = playout(W[k], S, picks.concat([C[i].a]), plan.rounds ? [plan.rounds] : [], !plan.rounds); return plan.rounds ? r.v[0] : r.win; });
      r.W = W; return r;
    }

    function choose(st, me, rng, ctx) {
      ctx = ctx || {}; if (o.limits) P.notesOf(ctx, me, st.n).limits = o.limits; const S = start(st, me, ctx, o.everyone), picks = [], before = counter.calls; stats.choices++; let left = o.looks || Infinity; // looks still allowed in this move
      const trace = t => {
        stats.questions++; const kind = kindOf(t), plan = o.plans[kind] || o.plans.all; // all = every kind not named
        let pick = t.pick;
        if (plan) {
          const f = Object.assign({}, PLAN, plan), C = candidates(t, f.top, f.min);
          if (C.length > 1 && C[0].p < f.sure && left <= 0) stats.capped++;
          else if (C.length > 1 && C[0].p < f.sure && !(ctx.want && !ctx.want(kind))) { // ctx.want(kind): should it look here? (tools/own/label.js draws)
            left--; const c0 = counter.calls, r = look(S, picks, C, f, rng), k = stats.kinds[kind] || (stats.kinds[kind] = [0, 0, 0]);
            pick = C[r.best].a; stats.looked++; k[0]++; k[2] += counter.calls - c0; if (r.best) { stats.changed++; k[1]++; }
            if (ctx.look) ctx.look({ kind, C, q: r.q, W: r.W, best: pick, turn: t.vw.turns, calls: counter.calls - c0 });
          }
        }
        if (ctx.trace) { const u = ctx.trace(Object.assign({}, t, { pick })); if (u !== undefined) pick = u; }
        if (o.looks && pick === N.idsOf(t.vw).cancel) left = 0; // an offer dropped: the network finishes the move alone
        picks.push(pick); return pick;
      };
      const a = base.choose(S.vw, me, rng, { memory: ctx.memory, trace }), used = counter.calls - before; stats.calls += used; stats.most = Math.max(stats.most, used); return a;
    }
    const observe = (st, me, ctx) => { follow(st, me, ctx); };
    return { choose, observe, playout, look, stats, counter, options: o };
  }
  const api = { make, kindOf, classOf, candidates, shares, start, world, actor, follow, rank, ranking, PLAN };
  if (node) module.exports = api; else root.CatanOwnDeep = api;
})(typeof window !== 'undefined' ? window : globalThis);
