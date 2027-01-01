// Seafarers and Cities & Knights together: the computer with a net of its own. tests/pair-ai-old.js is the one before it, frozen:
// Easy and Medium (and Hard, while there is no net for the pair) must still play exactly like it. The new Hard may use nothing hidden
// and must never be refused a move.
'use strict';
const test = require('node:test'), assert = require('node:assert'), fs = require('fs'), os = require('os'), path = require('path');
const { E, CG, mulberry } = require('./x-base-kit.cjs'); for (const f of ['sea', 'sea-ai', 'ck']) require(`../js/x/${f}.js`);
const OLD = require('./pair-ai-old.js'), NEW = require('../js/x/ck-ai.js'), { PAIR } = require('../tools/x/kits.cjs'), { pad } = require('../tools/x/pair-pad.cjs');
let who = NEW; E.X.ai('ck', { choose: (...a) => who.choose(...a) });
const ask = (V, st, p, seed) => { who = V; return CG.game.bot({ state: st }, p, mulberry(seed)); };
const table = (levels, seed, x) => E.newGame(levels.map((level, i) => ({ name: 'P' + i, kind: 'cpu', level })), { x }, seed);
const pair = (i, mixed) => ({ sea: { scenario: PAIR[i % 5], mixed: !!mixed }, ck: {} });
const any = (() => { const r = mulberry(9), f = path.join(os.tmpdir(), 'pair-any-' + process.pid + '.json'); fs.writeFileSync(f, JSON.stringify(pad(() => Math.round(r() * 300 - 150)))); process.on('exit', () => fs.rmSync(f, { force: true })); return f; })(); // a net that uses every new input

function stir(st, p) { // the same table as seat p sees it: other cards in the other hands and decks, other hidden tiles, another seed
  const x = JSON.parse(JSON.stringify(st)), r = mulberry(st.turns * 31 + p), mix = L => { for (let i = L.length - 1; i > 0; i--) { const j = Math.floor(r() * (i + 1)); [L[i], L[j]] = [L[j], L[i]]; } return L; }, D = x.x.ck; x.seed = 12345;
  const Q = x.players.map((_, q) => q).filter(q => q !== p), all = mix([].concat(...Q.map(q => [].concat(...x.players[q].res.map((n, k) => Array(n).fill(k)))))); for (const q of Q) { const n = x.players[q].res.reduce((a, b) => a + b, 0); x.players[q].res = x.players[q].res.map(() => 0); for (let i = 0; i < n; i++) x.players[q].res[all.pop()]++; }
  if (!['ck.guild', 'ck.spy'].includes(st.phase)) for (let k = 0; k < 3; k++) { const of = id => D.hand.length && Object.keys(E.X.mods.ck.tools.COUNT[k]).includes(id), L = mix(D.decks[k].concat(...Q.map(q => D.hand[q].filter(of)))); for (const q of Q) D.hand[q] = D.hand[q].map(id => (of(id) ? L.pop() : id)); D.decks[k] = L; }
  if (x.x.sea.hid) { const K = Object.keys(x.x.sea.hid), L = mix(K.map(k => x.x.sea.hid[k])); K.forEach((k, i) => { x.x.sea.hid[k] = L[i]; }); }
  return x;
}
// (somebody who said yes to an offer has those cards, and a look into a hand shows it: other cards would make an impossible table)
const open = st => (st.phase === 'trade' && st.offer.stage !== 'ask') || ['ck.guild', 'ck.spy'].includes(st.phase);

test('without a net for the pair every level plays it as before; Easy and Medium also with one', () => {
  let moves = 0; for (let i = 0; i < 10; i++) {
    const net = i >= 5; NEW.tune({ pair: net ? any : null }); const lv = net ? ['easy', 'medium', 'medium', 'easy'] : ['hard', 'medium', 'hard', 'easy', 'hard', 'hard'].slice(0, 3 + (i % 4)); let st = table(lv, 300 + i, pair(i, i % 2)), k = 0;
    while (st.phase !== 'over') { const L = E.actors(st), p = L[k++ % L.length], a = ask(OLD, st, p, i * 1e5 + k), b = ask(NEW, st, p, i * 1e5 + k); assert.deepStrictEqual(b, a, `move ${k} on ${PAIR[i % 5]}`); st = E.apply(st, p, a); } moves += k;
  }
  console.log(moves, 'moves compared'); assert.ok(moves > 5000);
});

test('a net for the pair changes nothing in Cities & Knights without Islands', () => {
  NEW.tune({ pair: any }); let moves = 0; for (let i = 0; i < 3; i++) { let st = table(Array(4).fill('hard'), 320 + i, { ck: {} }), k = 0; while (st.phase !== 'over') { const L = E.actors(st), p = L[k++ % L.length], a = ask(OLD, st, p, i * 1e5 + k), b = ask(NEW, st, p, i * 1e5 + k); assert.deepStrictEqual(b, a, `move ${k}`); st = E.apply(st, p, a); } moves += k; }
  console.log(moves, 'moves compared'); assert.ok(moves > 1000);
});

test('Hard with a net for the pair: whole games on every map, 3 to 6 players, no refused move, nothing hidden used, quick', () => {
  NEW.tune({ pair: any }); let asked = 0, slow = 0, other = 0, moves = 0; const before = CG.refused.n, types = {};
  for (let i = 0; i < 10; i++) {
    let st = table(Array(3 + (i % 4)).fill('hard'), 340 + i, pair(i, i % 2)), k = 0;
    while (st.phase !== 'over') {
      const L = E.actors(st), p = L[k++ % L.length], t = process.hrtime.bigint(), a = ask(NEW, st, p, k), ms = Number(process.hrtime.bigint() - t) / 1e6; slow = Math.max(slow, ms); types[a.t] = (types[a.t] || 0) + 1;
      assert.strictEqual(CG.refused.n, before, JSON.stringify(CG.refused.last));
      if (k % 3 === 0 && !open(st)) { asked++; assert.deepStrictEqual(ask(NEW, stir(st, p), p, k), a, `seat ${p} uses something hidden in ${st.phase} on ${PAIR[i % 5]}, move ${k}`); }
      if (k % 20 === 0 && JSON.stringify(ask(OLD, st, p, k)) !== JSON.stringify(a)) other++; st = E.apply(st, p, a);
    } moves += k;
  }
  console.log(moves, 'moves,', asked, 'asked again with other hidden things,', other, 'not what the old one plays, slowest', slow.toFixed(0), 'ms', JSON.stringify(types));
  assert.ok(asked > 1500); assert.ok(other > 20, 'the net must be in use'); assert.ok(slow < 1500); for (const t of ['sea.ship', 'sea.move', 'sea.pirate', 'sea.gold']) assert.ok(types[t], t + ' never played');
});
