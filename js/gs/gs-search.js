// Search on top of Good Settler, no training (docs/gs-web-plan.md, "Step 3a"): when its top move isn't near certain, its few best
// moves are played out a little on copies of the table and judged by its own value output.
//   const ai = CatanGsSearch.make(net, { calls: 40, far: true, prior: 0.015 });   choose / observe like gs-player.js
// Hidden cards are dealt from what the seat can know (the Expert's card counting), the same deal, deck and dice for every
// candidate of a question. The seat's real notes (ctx.memory) only move on by the real questions.
(function (root) {
  'use strict';
  const node = typeof module !== 'undefined' && module.exports;
  const E = node ? require('../engine.js') : root.CatanEngine;
  const AD = node ? require('../adapter.js') : root.CatanGame;
  const X = node ? require('../expert.js') : root.CatanExpert;
  const N = node ? require('./gs-encode.js') : root.CatanGsEncode;
  const P = node ? require('./gs-player.js') : root.CatanGsPlayer;
  const { A } = N;
  // calls: most net calls a decision, the real questions included; far: play the turn to its end and roll for the next player
  // before judging (else judged right after the move); prior: win chance a move must gain per e-fold of being less likely
  const DEFAULT = { calls: 40, far: true, prior: 0.015, top: 4, least: 0.02, sure: 0.9, worlds: 12 };
  class Out extends Error {}   // the call budget is used up
  class Got extends Error {}   // the value asked for has come
  const copy = x => JSON.parse(JSON.stringify(x));
  const trade = a => (a >= A.give && a <= A.open) || a === A.cancel;

  function make(net, options) {
    const o = Object.assign({}, DEFAULT, options), base = P.make(net), stats = { decisions: 0, questions: 0, searched: 0, changed: 0, calls: 0, most: 0, rounds: 0 };
    const cut = (st, me) => (Array.isArray(st.deck) ? AD.seatView({ ...st, hist: undefined, histVp: undefined }, me) : st);
    const cardNotes = ctx => ({ memory: ctx.memory, key: 'gs-cards' });

    function choose(st, me, rng, ctx) {
      ctx = ctx || {}; if (!ctx.memory) ctx.memory = new Map();
      const vw = cut(st, me), key = 'gs:' + me, T = X.observe(vw, me, cardNotes(ctx)), start = ctx.memory.has(key) ? copy(ctx.memory.get(key)) : null;
      const picks = [], seen = new Map(), rounds = stats.rounds; let used = 0, limit = Infinity;
      stats.decisions++;

      // the net with a count and a memory of its own: the same question twice costs one call
      const hash = (x, h) => { let a = 2166136261, b = 5381; const f = new Float64Array(1), u = new Uint32Array(f.buffer); for (const l of [x, h]) for (let i = 0; i < l.length; i++) { const v = l[i]; if (!v) { a = Math.imul(a ^ i, 16777619); continue; } f[0] = v; a = Math.imul(a ^ u[0], 16777619); a = Math.imul(a ^ u[1], 16777619); b = (Math.imul(b, 33) ^ u[1] ^ (u[0] >>> 7)) | 0; } return a + ':' + b; };
      const counted = { MEMORY: net.MEMORY, bits: net.bits, run(x, h, ports) { const k = hash(x, h); let r = seen.get(k); if (!r) { if (used >= limit) throw new Out(); used++; r = net.run(x, h, ports); r = { logits: r.logits.slice(), value: r.value, h: Array.from(r.h) }; seen.set(k, r); } return r; } };
      const inner = P.make(counted);

      // ---- one candidate in one world: my win chance after it
      const chance = v => (v + 1) / 2;
      function ask(s, notes, trace) { return inner.choose(s, me, null, { memory: notes, trace }); }
      function judge(s, cand) {
        const notes = new Map(start ? [[key, copy(start)]] : []), turn = s.turns; let at = 0;
        const forced = picks.concat([cand]);
        let a = ask(s, notes, () => (at < forced.length ? forced[at++] : undefined)), moves = 0;
        for (;;) {
          if (a.t === 'answer') { // the others' answers: only those already heard; a yes of mine is taken up
            const f = s.offer, old = [1, 2, 3].map(i => (f.from + i) % 4).filter(q => (q - f.from + 4) % 4 < (me - f.from + 4) % 4 && f.resp[q] === true), who = a.yes ? me : old.length ? old[0] : -1;
            f.resp = f.resp.map((_, q) => q === who); f.stage = 'pick'; s = E.apply(s, f.from, who < 0 || !E.canPay(s.players[f.from].res, f.give) || !E.canPay(s.players[who].res, f.get) ? { t: 'cancel' } : { t: 'deal', with: who }); break;
          }
          s = E.apply(s, me, a);
          if (s.phase === 'over' || s.phase === 'setup' || !o.far || ++moves > 12) break;
          const l = E.actors(s); if (l.length !== 1 || l[0] !== me || s.turns !== turn) break;
          a = ask(s, notes, t => { if (!trade(t.pick)) return undefined; const k = t.ok.filter(m => !trade(m)); return k.length ? k.reduce((x, y) => (t.logits[y] > t.logits[x] ? y : x)) : undefined; }); // no new offers in a line
        }
        if (o.far && s.phase === 'roll' && s.turns !== turn) s = E.apply(s, s.turn, { t: 'roll' });
        if (s.phase === 'over') return s.winner === me ? 1 : 0;
        if (E.actors(s).includes(me)) { let v = 0; try { ask(s, notes, t => { v = t.value; throw new Got(); }); } catch (e) { if (!(e instanceof Got)) throw e; } return chance(v); }
        const w = AD.seatView(s, me), ports = N.portNodes(w), m = notes.get(key);
        return chance(counted.run(N.input(w, me, { draft: { give: [0, 0, 0, 0, 0], want: [0, 0, 0, 0, 0], n: 0 } }, ports), m.h, ports).value);
      }

      let B = null; const deals = []; // the worlds of this decision
      function world(i) {
        while (deals.length <= i) {
          if (!B) B = X._t.beliefs(vw, me, T);
          const s = X._t.sampleWorld(vw, me, B, rng); s.dseed = Math.floor(rng() * 2147483647) || 7; s.stats = vw.stats; s.hist = undefined; s.histVp = undefined;
          s.players.forEach((Q, q) => { if (q !== me) Q.vpCards = Q.dev.filter(c => c === 'V').length; });
          deals.push(JSON.stringify(s));
        }
        return JSON.parse(deals[i]);
      }

      function pick(t) {
        stats.questions++;
        if (t.ok.length < 2 || trade(t.pick) || vw.phase === 'setup' && vw.sub !== 'settle') return t.pick;
        const top = t.logits[t.pick], l = t.ok.map(a => ({ a, e: Math.exp(t.logits[a] - top) })), sum = l.reduce((x, y) => x + y.e, 0);
        const C = l.map(c => ({ a: c.a, p: c.e / sum, q: 0 })).filter(c => c.p >= o.least && (c.a === t.pick || !trade(c.a))).sort((x, y) => y.p - x.p).slice(0, o.top);
        if (C.length < 2 || C[0].p >= o.sure) return t.pick;
        // leave room for the real questions still to come: the other discards, the victim
        limit = o.calls - (vw.phase === 'discard' ? vw.discard[me] - picks.length - 1 : vw.phase === 'robber' && !picks.length ? 1 : 0);
        let n = 0, idle = 0, cost = 0;
        for (let w = 0; w < o.worlds && idle < 2 && used + cost <= limit; w++) {
          const before = used, q = [];
          try { for (const c of C) q.push(judge(world(w), c.a)); } catch (e) { if (!(e instanceof Out)) throw e; if (w || q.length < 2) break; C.length = q.length; } // a small budget: only the likeliest get judged, once
          C.forEach((c, i) => { c.q += q[i]; }); n++; cost = Math.max(w ? 0 : 1, used - before); idle = used === before ? idle + 1 : 0;
        }
        limit = Infinity; if (!n) return t.pick;
        stats.searched++; stats.rounds += n;
        let best = C[0]; for (const c of C) { c.s = c.q / n + o.prior * Math.log(c.p); if (c.s > best.s) best = c; }
        if (ctx.look) ctx.look({ phase: vw.phase, turn: vw.turns, value: t.value, C, n, used, best: best.a });
        if (best.a !== t.pick) stats.changed++;
        return best.a;
      }

      const real = P.make(counted), a = real.choose(st, me, rng, { memory: ctx.memory, trace: t => { let p = pick(t); if (ctx.trace) { const u = ctx.trace(Object.assign({}, t, { pick: p })); if (u !== undefined) p = u; } picks.push(p); return p; } });
      stats.calls += used; if (stats.rounds > rounds) stats.most = Math.max(stats.most, used); // without a search the net alone may ask more (long offers)
      return a;
    }
    function observe(st, me, ctx) { X.observe(st, me, cardNotes(ctx)); base.observe(st, me, ctx); }
    return { choose, observe, tag: () => `good-settler-web/${net.bits}/s${o.calls}${o.far ? 'far' : 'near'}/c${o.prior}`, net, stats, options: o };
  }
  const api = { make, DEFAULT };
  if (node) module.exports = api; else root.CatanGsSearch = api;
})(typeof window !== 'undefined' ? window : globalThis);
