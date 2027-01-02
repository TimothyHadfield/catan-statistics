// A TEST, not on the site: the clocked form of tb-look.cjs in a real browser, its made-up tables in real Web Workers, the pauses really
// waited for (docs/expansions/tb-look-log.md, step 10). Runs inside an empty page (tb-look-page-kit.cjs); the twin of tb-look-wait.cjs.
'use strict';
const E = require('../../js/engine.js'), CG = require('../../js/adapter.js'); require('../../js/x/tb.js');
const KITS = require('./kits.cjs'), KIT = KITS.kits.tb, { mulberry } = require('../../tests/x-base-kit.cjs'), { pool } = require('../../js/own/own-look.js'), { make } = require('./tb-look.cjs'), { timer } = require('./look-tables.cjs');
const FORM = { mover: 'light', worlds: 8, top: 4, rounds: 1 }, real = () => performance.now(), nap = ms => new Promise(k => setTimeout(k, ms));
const COST = { none: [11, 3.4, 2000], fish: [13, 3.8, 1800], rivers: [14, 4.1, 2100], caravans: [10, 3.3, 2100], attack: [13, 3.7, 2600], traders: [22, 4.1, 3300] }; // tb-look-wait.cjs

/** Inside a worker: as tb-look-worker.cjs. */
function worker(self) {
  const ai = make(FORM);
  self.onmessage = ev => { const d = ev.data; try { const b = ai.stats.broken, v = ai.playout(d.g.w, d.S.me, d.g.forced, d.g.rounds, d.g.seed); self.postMessage({ job: d.job, at: d.at, v, calls: ai.stats.broken - b }); } catch (e) { self.postMessage({ job: d.job, at: d.at, error: String((e && e.stack) || e) }); } };
  self.postMessage({ ready: true });
}
/** url = the bundle as a worker's script; fault 'order' (for the test) = the first two answers of a halving change places */
async function crew(n, url, fault) {
  const W = [], faces = await Promise.all(Array.from({ length: n }, () => new Promise((ok, no) => {
    const w = new Worker(url), face = { postMessage: d => w.postMessage(d), onmessage: null }; W.push(w); w.onerror = e => no(new Error(e.message));
    w.onmessage = ev => { const d = ev.data; if (d.ready) { ok(face); return; } if (fault === 'order' && d.at < 2) d.at ^= 1; face.onmessage({ data: d }); };
  })));
  const ai = make(FORM), p = pool(faces);
  return { ai, choose: (next, st, seat, rng, ctx) => ai.chooseWith({ run: (S, games, until) => p.run(S, games, until) }, next, st, seat, rng, ctx), close: () => W.forEach(w => w.terminate()) };
}
const fresh = (seed, n, scen) => { const G = KIT.game({ g: seed, n, seed, scen }); const st = E.newGame(Array.from({ length: n }, (_, k) => ({ name: 'P' + k, kind: 'cpu', level: 'hard' })), Object.assign({ first: G.first }, G.rules), seed * 1000003 >>> 0); st.stats = null; return st; };

/** One whole game on the page's clock. over = what a person really waited, by the browser's clock: pauses, thinking, timers, everything. */
async function game(o) {
  const C = await crew(o.workers, o.url), me = o.me, rng = mulberry(o.seed * 7919), cost = COST[o.scen], T = timer({ round: cost[0], looks: cost[1], pause: cost[2], weight: { setup: 3, robber: 0.7 }, times: { setup: 2 } });
  E.X.ai('tb', require('../../js/x/tb-ai.js')); let st = fresh(o.seed, 4, o.scen), w = null, mine = false, block = 0;
  const page = s => Object.assign({}, s, { players: s.players.map((_, i) => ({ kind: i === me ? 'human' : 'cpu' })) }), R = { scen: o.scen, seed: o.seed, me, workers: o.workers, refused: 0 }, W = [], none = () => ({ over: 0, sum: 0, think: 0, pause: 0, moves: 0, looks: 0, longest: 0 }), t0 = real(); w = none();
  const onTurn = () => (st.phase === 'setup' ? st.order[st.step] : st.turn) === me, close = kind => { w.kind = kind; w.turns = st.turns; W.push(w); w = none(); };
  let beat = real(); const pulse = setInterval(() => { const n = real(); block = Math.max(block, n - beat - 20); beat = n; }, 20); // how long the page ever stood still
  while (st.phase !== 'over') {
    if (onTurn() && !mine && (st.phase === 'setup' || st.phase === 'roll')) { mine = true; if (w.moves) close(st.phase === 'setup' ? 'setup' : 'turn'); else w = none(); }
    const bots = E.actors(st).filter(p => p !== me);
    if (bots.length) { // js/app.js scheduleBots at Fast: the first computer thinks during the pause, the others of the batch after it
      const from = real(), e = st.log.length ? st.log[st.log.length - 1] : null, usual = 260 + (e && e.k === 'roll' ? 350 : 0); T.go(page(st), from); const d = T.pause(usual, from); let first = true, think = 0;
      const ask = (p, pause) => { const t = real(), ctx = T.look(page(st), p, pause, t); return C.choose(() => KIT.next(st, p, rng), st, p, rng, ctx).then(m => { const z = real() - t; think += z; w.longest = Math.max(w.longest, z); return m; }); }, l0 = C.ai.stats.looks, job = ask(bots[0], d);
      await nap(d);
      for (const p of bots) if (E.actors(st).includes(p)) {
        let m = first ? await job : await ask(p, 0), a = null; first = false; try { a = E.apply(JSON.parse(JSON.stringify(st)), p, m); } catch (x) { R.refused++; m = CG.game.bot({ state: st }, p, rng); a = E.apply(JSON.parse(JSON.stringify(st)), p, m); } st = a; if (!mine) w.moves++; if (st.phase === 'over') break;
      }
      if (!mine) { const z = real() - from; w.over += z; w.sum += d + think; w.pause += d; w.think += think; w.looks += C.ai.stats.looks - l0; }
    } else { T.stop(page(st), real()); st = E.apply(st, me, CG.game.bot({ state: st }, me, rng)); await nap(0); }
    if (mine && !onTurn()) { mine = false; w = none(); }
  }
  clearInterval(pulse); if (!mine && w.moves) close('cut'); R.wall = real() - t0; R.turns = st.turns; R.winner = st.winner; R.waits = W; R.seen = T.seen; R.per = T.per; R.look = C.ai.stats; R.block = block; C.close(); return R;
}

// Hard's first version leads games on all boards; at every step-th moment the form is asked with its 8 tables and no clock. cores: C = null thinks on one core
async function moves(C, o) {
  const out = [], one = C ? null : make(FORM), quick = make({ mover: 'old' }).mover; quick.tune({ net: null }); let now = null; (C ? C.ai : one).options.onLook = x => { now = [x.kind, x.C.map(c => c.key), x.q, x.b]; };
  for (const scen of o.boards || KITS.TB) {
    const rng = mulberry(o.seed + 4); let st = fresh(o.seed, 4, scen), k = 0, n = 0;
    while (st.phase !== 'over' && n < o.each) {
      const p = E.actors(st)[0];
      if ((['main', 'build', 'robber'].includes(st.phase) || (st.phase === 'setup' && st.sub === 'settle')) && k++ % o.step === 0) { const r = mulberry(k), next = () => KIT.next(st, p, r); now = null; const a = C ? await C.choose(next, st, p, r) : one.choose(next, st, p, r); out.push(JSON.stringify([scen, k, a, now])); n++; }
      st = E.apply(st, p, quick.choose(() => KIT.next(st, p, rng), st, p, rng));
    }
  }
  return out;
}
module.exports = { worker, crew, game, moves };
