// The look-ahead of own-deep.js with its made-up tables played by several workers at once (js/own/look-worker.js).
//   const ai = CatanOwnLook.make(net, pool, { plans, limits, everyone, looks });   ai.choose(st, seat, rng, ctx) -> Promise of the move
//   pool = CatanOwnLook.pool([worker, ...])    ctx.until(kind) = a time (performance.now()) at which the best so far counts
//   ctx.plan(kind, answers) = { worlds, ms } for this look, or null = no look, the network's own answer (js/own/look-clock.js plan)
//   const lead = CatanOwnLook.lead(net, pool, { limits });   lead.move(question) -> Promise of { a, notes, looks }: what js/own/look-lead.js runs
// Without a time limit it gives exactly the moves of CatanOwnDeep.make(net, the same options): the tables, their order and the
// choice are own-deep.js's, only who plays them differs (tests/own-look.test.js).
(function (root) {
  'use strict';
  const node = typeof module !== 'undefined' && module.exports;
  const N = node ? require('./own-encode.js') : root.CatanOwnEncode, P = node ? require('./own-player.js') : root.CatanOwnPlayer, D = node ? require('./own-deep.js') : root.CatanOwnDeep;
  const K = node ? require('./look-clock.js') : root.CatanLookClock;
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
        const end = () => { clearTimeout(timer); open = null; out.calls = o.calls; done(out); }; o.end = end;
        o.take = d => { out[d.at] = d.v; o.calls += d.calls; if (!--o.left) end(); }; o.fail = e => { clearTimeout(timer); open = null; fail(e); };
        if (until !== undefined && now() >= until) { out.calls = 0; done(out); return; } if (until !== undefined) timer = setTimeout(end, until - now());
        open = o; feed();
      });
    }
    const drop = () => { if (open) open.end(); }; // whoever waits gets what is in
    return { run, drop, size: workers.length };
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
          if (plan) { const f = Object.assign({}, D.PLAN, plan), C = D.candidates(t, f.top, f.min); if (C.length > 1 && C[0].p < f.sure && left > 0) { const y = ctx.plan ? ctx.plan(kind, C.length) : {}; if (y) { if (y.worlds) f.worlds = y.worlds; left--; due = { f, C, kind, cancel: N.idsOf(t.vw).cancel, until: y.ms && now() + y.ms }; throw WAIT; } } }
          if (o.looks && pick === N.idsOf(t.vw).cancel) left = 0; picks.push(pick); return pick;
        };
        let a; try { a = base.choose(S.vw, me, rng, { memory, trace }); } catch (e) { if (e !== WAIT) throw e; }
        if (a) { ctx.memory.set(key, memory.get(key)); return a; }
        const { f, C, kind, cancel } = due, W = [], until = due.until || (ctx.until && ctx.until(kind)), it = D.ranking(C.map(c => c.p), f), c0 = stats.calls, t0 = now(); let s = it.next(), games = 0;
        while (!s.done) {
          for (const [, k] of s.value) if (!W[k]) W[k] = o.world(S, rng);
          games += s.value.length; const got = await crew.run(S, s.value.map(([i, k]) => ({ w: W[k], forced: picks.concat([C[i].a]), rounds: f.rounds })), until); stats.calls += got.calls; s = it.next(Array.from(got));
        }
        const r = s.value, pick = C[r.best].a; stats.looked++; stats.worlds += r.q[r.best].length; if (r.best) stats.changed++; if (r.late) stats.late++;
        if (ctx.look) ctx.look({ kind, C, q: r.q, W, best: pick, turn: st.turns, calls: stats.calls - c0, games, late: !!r.late, ms: now() - t0 });
        if (o.looks && pick === cancel) left = 0; picks.push(pick);
      }
    }
    return { choose, observe: (st, me, ctx) => { D.follow(st, me, ctx); }, stats };
  }
  // The look-ahead as the site plays it, with a number of worlds that fits the time. It is told only what the seat can see:
  //   q = { view, seat, notes (own-expert.js observe with pub), tracker (expert.js card counting), budget (look-clock.js; or { worlds } = always so many), seed }
  // own = { limits, form: 'today' or 'more' (FORMS, and look-clock.js FORMS for its time), worlds(kind, answers): a fixed number in place of the time (tests, tools/look/peek.js) }
  const SET = { top: 4, min: 0.02, sure: 0.9, worlds: 32, rounds: 2, c: 0.01, z: 0, halve: true, least: 4 };
  const DEEP = Object.assign({}, SET, { top: 10, min: 0.01, sure: 0.95, c: 0.003 }), WIDE = Object.assign({}, DEEP, { worlds: 16, rounds: 1 }); // lookD of docs/master-plan.md, A4
  const FORMS = { today: { all: SET }, more: { all: WIDE, town1: DEEP, town2: DEEP, openroad1: DEEP, openroad2: DEEP, build: DEEP } };
  const mulberry = a => () => { a |= 0; a = (a + 0x6d2b79f5) | 0; let t = Math.imul(a ^ (a >>> 15), 1 | a); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
  function lead(net, crew, own) {
    const form = own.form || 'today', F = K.FORMS[form], ai = make(net, crew, { plans: FORMS[form], limits: own.limits, everyone: own.limits, looks: 12, world: own.world || D.world }), per = {}, me = { rate: own.rate || 1, ai }; let last = Promise.resolve(), no = 0;
    /** Questions a ms: a few games on a new table, played like a look. The first run only warms the code up. */
    me.time = async () => {
      const st = root_E().newGame([0, 1, 2, 3].map(i => ({ name: 'P' + i, kind: 'cpu' })), {}, 7), S = D.start(st, st.order[0], { memory: new Map() }, own.limits), rng = mulberry(1), W = Array.from({ length: 48 }, () => o_world(S, rng)); let r = 0;
      for (let k = 0; k < 3; k++) { const t = now(), got = await crew.run(S, W.map(w => ({ w, forced: [], rounds: 1 }))); r = Math.max(r, got.calls / (now() - t)); } return (me.rate = r);
    };
    const o_world = own.world || D.world;
    me.move = q => {
      const mine = ++no, t0 = now(); crew.drop(); // a newer question: the one before isn't wanted any more
      return (last = last.catch(() => {}).then(async () => {
        if (mine !== no) return { gone: true };
        const seat = q.seat, notes = q.notes, pub = notes.pub, memory = new Map([['own:' + seat, notes]]), looks = []; delete notes.pub; if (pub) memory.set('own-pub:' + seat, pub); if (q.tracker) memory.set('own-cards:' + seat, q.tracker);
        const a = await ai.choose(q.view, seat, mulberry(q.seed), { memory, plan: (kind, C) => {
          if (own.worlds) return { worlds: own.worlds(kind, C) }; if (mine !== no) return null; if (q.budget.worlds) return { worlds: form === 'today' ? q.budget.worlds : F.most(kind) * q.budget.worlds / 16 }; // a fixed number, no clock: the Benchmark (16 = as the form was tested)
          const y = K.plan(q.budget, kind, C, me.rate, per[kind] || F.per(kind), now() - t0, F); if (!y) { me.rate *= 1.02; looks.push([kind, 0, C]); } return y; // skipped: next time it may be tried again
        }, look: x => {
          const ms = x.ms, w = x.q[x.best === x.C[0].a ? 0 : x.C.findIndex(c => c.a === x.best)].length; looks.push([x.kind, w, x.C.length, Math.round(ms), x.calls, x.late ? 1 : 0]);
          if (x.calls > 200) { me.rate = me.rate * 0.8 + 0.2 * x.calls / ms; if (!x.late) per[x.kind] = (per[x.kind] || F.per(x.kind)) * 0.7 + 0.3 * x.calls / x.games; } if (own.look) own.look(x);
        } });
        const back = memory.get('own:' + seat); back.pub = memory.get('own-pub:' + seat); return mine === no ? { a, notes: back, looks, rate: me.rate, ms: now() - t0 } : { gone: true };
      }));
    };
    return me;
  }
  const root_E = () => (node ? require('../engine.js') : root.CatanEngine);
  const api = { make, pool, lead, SET, FORMS };
  if (node) module.exports = api; else root.CatanOwnLook = api;
})(typeof window !== 'undefined' ? window : globalThis);
