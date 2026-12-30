// The look-ahead of own-deep.js with its made-up tables played by several workers at once (js/own/look-worker.js).
//   const ai = CatanOwnLook.make(net, pool, { plans, limits, everyone, looks });   ai.choose(st, seat, rng, ctx) -> Promise of the move
//   pool = CatanOwnLook.pool([worker, ...])    ctx.until = a time (performance.now()) at which the best so far counts
// Without a time limit it gives exactly the moves of CatanOwnDeep.make(net, the same options): the tables, their order and the
// choice are own-deep.js's, only who plays them differs (tests/own-look.test.js).
(function (root) {
  'use strict';
  const node = typeof module !== 'undefined' && module.exports;
  const N = node ? require('./own-encode.js') : root.CatanOwnEncode, P = node ? require('./own-player.js') : root.CatanOwnPlayer, D = node ? require('./own-deep.js') : root.CatanOwnDeep;
  const WAIT = {}, AHEAD = 2; // AHEAD = games a worker has waiting, so that it never idles between two
  const now = () => performance.now(), copy = m => JSON.parse(JSON.stringify([...m]));

  // workers: each { postMessage, onmessage }. run(S, games, until) -> the results in order, undefined where the time was up.
  // game = { w: the table, forced: my answers, rounds }. Answers that come after the time are thrown away.
  function pool(workers) {
    let job = 0, open = null; const load = workers.map(() => 0);
    workers.forEach((w, i) => { w.onmessage = ev => { const d = (ev && ev.data) || ev; load[i]--; if (open && d.job === open.id) { if (d.error) open.fail(new Error(d.error)); else open.take(d); } feed(); }; });
    function feed() { // the worker with the least to do gets the next game
      while (open && open.at < open.games.length) {
        let i = 0; for (let k = 1; k < load.length; k++) if (load[k] < load[i]) i = k;
        if (load[i] >= AHEAD) return; load[i]++; const g = open.games[open.at]; workers[i].postMessage({ job: open.id, at: open.at++, S: open.S, g });
      }
    }
    function run(S, games, until) {
      return new Promise((done, fail) => {
        const out = Array(games.length), o = { id: ++job, S: { me: S.me, notes: S.notes, setup: S.vw.phase === 'setup' }, games, at: 0, left: games.length }; let timer = null; o.calls = 0;
        const end = () => { clearTimeout(timer); open = null; out.calls = o.calls; done(out); };
        o.take = d => { out[d.at] = d.v; o.calls += d.calls; if (!--o.left) end(); }; o.fail = e => { clearTimeout(timer); open = null; fail(e); };
        if (until !== undefined && now() >= until) { out.calls = 0; done(out); return; } if (until !== undefined) timer = setTimeout(end, until - now());
        open = o; feed();
      });
    }
    return { run, size: workers.length };
  }

  function make(net, crew, options) {
    const o = Object.assign({ plans: {}, limits: null, world: D.world }, options), stats = { looked: 0, changed: 0, late: 0, calls: 0, worlds: 0 };
    async function choose(st, me, rng, ctx) {
      if (o.limits) P.notesOf(ctx, me, st.n).limits = o.limits;
      const S = D.start(st, me, ctx, o.everyone), key = 'own:' + me, was = copy(new Map([[key, ctx.memory.get(key)]])), asked = [], picks = []; let left = o.looks || Infinity, turn;
      // own-player.js asks its questions in one go. Where a look is due it is stopped, and started again with the answers so far.
      const mind = { everyOffer: false, ask: (vw, p, sit, m) => { const i = turn.q++; if (!asked[i]) { stats.calls++; asked[i] = net.run(N.encode(vw, p, sit, m), root_E().geo(vw), vw.n); } return asked[i]; } }, base = P.make(mind, { quick: true, limits: o.limits });
      for (;;) {
        const memory = new Map(copy(was)); let due = null; turn = { q: 0, n: 0 };
        const trace = t => {
          const i = turn.n++; if (i < picks.length) return picks[i];
          const kind = D.kindOf(t), plan = o.plans[kind] || o.plans.all; let pick = t.pick;
          if (plan) { const f = Object.assign({}, D.PLAN, plan), C = D.candidates(t, f.top, f.min); if (C.length > 1 && C[0].p < f.sure && left > 0) { left--; due = { f, C, kind, cancel: N.idsOf(t.vw).cancel }; throw WAIT; } }
          if (o.looks && pick === N.idsOf(t.vw).cancel) left = 0; picks.push(pick); return pick;
        };
        let a; try { a = base.choose(S.vw, me, rng, { memory, trace }); } catch (e) { if (e !== WAIT) throw e; }
        if (a) { ctx.memory.set(key, memory.get(key)); return a; }
        const { f, C, kind, cancel } = due, W = [], until = ctx.until && ctx.until(kind), it = D.ranking(C.map(c => c.p), f), c0 = stats.calls; let s = it.next();
        while (!s.done) {
          for (const [, k] of s.value) if (!W[k]) W[k] = o.world(S, rng);
          const got = await crew.run(S, s.value.map(([i, k]) => ({ w: W[k], forced: picks.concat([C[i].a]), rounds: f.rounds })), until); stats.calls += got.calls; s = it.next(Array.from(got));
        }
        const r = s.value, pick = C[r.best].a; stats.looked++; stats.worlds += r.q[r.best].length; if (r.best) stats.changed++; if (r.late) stats.late++;
        if (ctx.look) ctx.look({ kind, C, q: r.q, W, best: pick, turn: st.turns, calls: stats.calls - c0 });
        if (o.looks && pick === cancel) left = 0; picks.push(pick);
      }
    }
    return { choose, observe: (st, me, ctx) => { D.follow(st, me, ctx); }, stats };
  }
  const root_E = () => (node ? require('../engine.js') : root.CatanEngine);
  const api = { make, pool };
  if (node) module.exports = api; else root.CatanOwnLook = api;
})(typeof window !== 'undefined' ? window : globalThis);
