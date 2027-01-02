// Nothing hidden is used by the look-ahead TEST in the exact form that plays (B: light, 16 worlds, top 4, 1 round): the other hands,
// cards, piles AND the random seeds are changed, and not only the move but every number behind it must stay the same. All six boards, each in
// its own thread. Then the same for the form of the clock (8 worlds, each look with 8, 4 or 0 tables). Two planted peeks must be caught on every board: 1 = plays on the real table, 2 = only the real random seeds.
'use strict';
const { Worker, isMainThread, parentPort, workerData } = require('worker_threads'), FORM = { mover: 'light', worlds: 16, top: 4, rounds: 1 }, CLOCK = { mover: 'light', worlds: 8, top: 4, rounds: 1 }; // FAULT=peek: the fair run peeks, the test must fail
if (!isMainThread) {
  const { E, mulberry, stir } = require('./x-tb-kit.cjs'), { make } = require('../tools/x/tb-look.cjs'), KIT = require('../tools/x/kits.cjs').kits.tb, { scen, fair, peeks, clock } = workerData, { drawn } = require('../tools/x/look-tables.cjs');
  const quick = make({ mover: 'old' }).mover, out = {}; quick.tune({ net: null });
  const hide = (st, p) => { const x = stir(st, p); x.seed = (x.seed ^ 0x5bd1e995) | 0 || 5; if (x.dseed != null) x.dseed = (x.dseed ^ 0x2545f491) | 0 || 5; return x; };
  for (const [peek, most, step] of [[0, fair, 11], [1, peeks, 23], [2, peeks, 23]]) {
    let last = null; const L = make({ ...(clock ? CLOCK : FORM), peek: peek || (process.env.FAULT === 'peek' ? 1 : 0), onLook: x => { last = [x.kind, x.C.map(c => [c.key, c.q]), x.q, x.b]; } }), R = out[peek] = { looks: 0, off: 0, moves: 0, kinds: {} };
    for (let seed = 60; R.looks < most; seed++) {
      const G = KIT.game({ g: seed, n: 4, seed, scen }), rng = mulberry(seed); let st = E.newGame([0, 1, 2, 3].map(k => ({ name: 'P' + k, kind: 'cpu', level: 'hard' })), Object.assign({ first: G.first }, G.rules), seed * 977 + 4), k = 0; st.stats = null;
      while (st.phase !== 'over' && R.looks < most) {
        const p = E.actors(st)[0];
        if ((['main', 'build', 'robber'].includes(st.phase) || (st.phase === 'setup' && st.sub === 'settle')) && k++ % step === 0) {
          const ask = s => { last = null; const r = mulberry(k), m = L.choose(() => KIT.next(s, p, r), s, p, r, clock ? drawn([2, 1, 1], k) : undefined); return [m, last]; }, a = ask(st), b = ask(hide(st, p));
          if (a[1]) { R.looks++; R.kinds[a[1][0]] = (R.kinds[a[1][0]] || 0) + 1; } if (JSON.stringify(a) !== JSON.stringify(b)) { R.off++; if (!peek) R.first = `${st.phase} turn ${st.turns}`; } if (JSON.stringify(a[0]) !== JSON.stringify(b[0])) R.moves++;
        }
        st = E.apply(st, p, quick.choose(() => KIT.next(st, p, rng), st, p, rng));
      }
    }
  }
  parentPort.postMessage(out);
} else {
  const test = require('node:test'), assert = require('node:assert'), { TB } = require('../tools/x/kits.cjs'), FAIR = process.env.FULL ? 20 : 8; // looks a board; FULL=1 takes 3 minutes
  for (const clock of [false, true]) test((clock ? 'with 8, 4 or 0 tables a look: ' : '') + 'the form that plays uses nothing hidden: other hands, piles and seeds changed, every number the same; planted peeks are caught on every board', async () => {
    const all = await Promise.all(TB.map(scen => new Promise((ok, no) => { const w = new Worker(__filename, { workerData: { scen, fair: FAIR, peeks: FAIR > 8 ? 3 : 2, clock } }); w.on('message', ok); w.on('error', no); })));
    all.forEach((R, i) => { console.log(TB[i], JSON.stringify(R)); assert.strictEqual(R[0].off, 0, `${TB[i]}: ${R[0].off} of ${R[0].looks} looks differ, ${R[0].first}`); assert.ok(R[0].looks >= FAIR); assert.ok(R[1].off > 0, TB[i] + ': the real table was not noticed'); assert.ok(R[2].off > 0, TB[i] + ': the real seeds were not noticed'); });
  });
}
