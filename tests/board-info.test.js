// Tap anything on the board (js/board-info.js): computer games of the real rules, and in many states a tap on every building, road,
// harbour, tile and special piece. The answer must name the thing and its owner, and never play anything.
// node --test tests/board-info.test.js
'use strict';
const test = require('node:test'), assert = require('node:assert');
const { E, CG, mulberry } = require('./x-base-kit.cjs'), I = require('../js/board-info.js');
const el = () => ({ append() {}, appendChild() {}, style: {}, set textContent(v) {} });
global.window = globalThis; global.document = { createElement: el, head: el(), documentElement: el(), body: el(), getElementById: () => null, querySelector: () => null, addEventListener() {} };
global.CatanEngine = E;
for (const k of ['ck', 'tb', 'ep']) { require(`../js/x/${k}.js`); require(`../js/x/${k}-ai.js`); } require('../js/x/sea.js'); require('../js/x/sea-ai.js');
const UI = {}; const was = E.X.ui; E.X.ui = (k, u) => { UI[k] = u; return was && was(k, u); };
for (const f of ['ck', 'tb', 'ep']) require(`../js/x/${f}-ui.js`);
const U = 40, cap = s => s[0].toUpperCase() + s.slice(1);

function look(st, seat) { // what the page hands over (js/app.js whatIs)
  const g = seat < 0 ? E.view(st) : CG.seatView(st, seat), G = E.geo(g), c = { g, seat, toAct: E.actors(st), online: false };
  const T = { U, pt: v => [G.V[v].x * U, G.V[v].y * U], hexAt: h => [G.HEXES[h].x * U, G.HEXES[h].y * U], edgeAt: e => G.E[e].v.map(v => [G.V[v].x * U, G.V[v].y * U]), S: {} };
  const uis = (g.x ? g.x.on : []).map(k => Object.assign(Object.create(UI[k] || {}), { k, T })), res = E.kinds(g).map((id, i) => E.RES[i] || id);
  const mid = e => { const [a, b] = T.edgeAt(e); return [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2]; };
  const ports = g.ports.map(p => { const [x, y] = mid(p.e), h = G.E[p.e].hexes.find(q => E.isLand(g, q)), [hx, hy] = T.hexAt(h), d = Math.hypot(x - hx, y - hy); return { type: p.type, e: p.e, at: [x + (x - hx) / d * .76 * U, y + (y - hy) / d * .76 * U] }; });
  const o = { res, ports, uis, tok: 1, cityName: uis.map(u => u.cityName).filter(Boolean).map(q => q[0])[0] };
  return { g, G, c, T, mid, o, ports, tap: xy => I.at(c, T, xy, o) };
}
function check(st, seat, seen) {
  const same = JSON.stringify(st), L = look(st, seat), { g, G, T, tap } = L, own = p => (p === seat ? 'Your' : `${g.players[p].name}'s`);
  const all = I.list(L.c, T, L.o); all.forEach(q => { const s = `${q.t} / ${(q.d || []).join(' ')}`; assert.ok(q.t && !/undefined|NaN|null|\[object|^ |  /.test(s), s); assert.ok(s.length < 175, `too long: ${s}`); seen.add(q.t.replace(/P\d's|Your/, 'X').replace(/[\d ]+$/, '')); });
  g.vOwner.forEach((p, v) => { if (p >= 0) assert.ok(tap(T.pt(v)).t.startsWith(own(p)), `corner ${v}: ${tap(T.pt(v)).t}`); });
  G.E.forEach((ed, e) => ed.v.forEach((v, i) => { if (g.vOwner[v] < 0) return; const a = T.pt(v), b = T.pt(ed.v[1 - i]), q = tap([a[0] + (b[0] - a[0]) * .2, a[1] + (b[1] - a[1]) * .2]); assert.ok(!(g.x && g.x.ep ? / road$/ : / (road|ship|warship)$/).test(q.t), `on the building at ${v}, a little along edge ${e}: ${q.t}`); }));
  g.eOwner.forEach((p, e) => { const q = p >= 0 && tap(L.mid(e)); if (q && !/knight|wagon|Barbarian|ship/.test(q.t)) assert.ok(q.t.startsWith(own(p)), `edge ${e}: ${q.t}`); });
  L.ports.forEach(p => { const q = tap(p.at); assert.ok(/harbour|irate|ship|Unexplored|cloth/i.test(q.t), `harbour: ${q.t}`); });
  g.hexRes.forEach((r, h) => { const [x, y] = T.hexAt(h), q = tap([x, y - .25 * U]); assert.ok(q, `tile ${h}`); if (r >= 0 && g.hexNum[h] && /tile/.test(q.t) && !/Conquered/.test(q.t)) assert.ok(q.t.startsWith(cap(L.o.res[r])) && q.t.endsWith(String(g.hexNum[h])), q.t); });
  assert.equal(JSON.stringify(st), same, 'looking changed the game');
  return L;
}
function play(x, seed, n, extra, seen) {
  const r = mulberry(seed); let st = E.newGame(Array.from({ length: n }, (_, i) => ({ name: 'P' + i, kind: 'cpu', level: i % 2 ? 'medium' : 'easy' })), Object.assign(x ? { x } : {}), seed);
  for (let i = 0; i < 1500 && st.phase !== 'over'; i++) { if (i % 23 === 0) { const s = Math.floor(i / 23) % (n + 1) - 1, L = check(st, s, seen); if (extra) extra(L, st, s); } st = E.apply(st, E.actors(st)[0], CG.game.bot({ state: st }, E.actors(st)[0], r)); }
  return st;
}

test('base game: buildings, roads, harbours, tiles, robber; what a tile pays is what the rules pay', () => {
  const seen = new Set(); let paid = 0;
  for (let seed = 1; seed <= 4; seed++) play(null, seed, 2 + seed % 3, ({ g, tap, T }, st, s) => {
    const [x, y] = T.hexAt(g.robber); assert.equal(tap([x - .52 * U, y + .05 * U]).t, 'Robber'); assert.match(tap([x, y - .5 * U]).d, g.hexRes[g.robber] < 0 ? /Gives no cards/ : /Blocked by the robber/);
    g.hexRes.forEach((r, h) => { if (r < 0 || h === g.robber) return; const q = tap(T.hexAt(h)), n = E.geo(g).hexVerts[h].reduce((a, v) => a + (g.vOwner[v] === s ? g.vLevel[v] : 0), 0); if (n && s >= 0) { paid++; assert.ok(q.d.includes(`Pays you ${n}`), `${n}: ${q.d}`); } });
  }, seen);
  console.log([...seen].sort().join(' | ')); assert.ok(paid > 50); for (const t of ['X town', 'X city', 'X road', 'Robber', 'Desert', 'Wheat harbour']) assert.ok(seen.has(t), t);
});

test('Cities & Knights: the merchant says whose he is and what he does, metropolises, walls', () => {
  const seen = new Set(), n = { merch: 0, metro: 0, wall: 0 };
  for (let seed = 1; seed <= 6; seed++) play({ ck: {} }, seed, 2 + seed % 3, ({ g, tap, T }, st, s) => {
    const D = g.x.ck, own = p => (p === s ? 'Your' : `${g.players[p].name}'s`);
    if (D.merch.p >= 0) { const [x, y] = T.hexAt(D.merch.h), q = tap([x + .57 * U, y + .06 * U]); n.merch++; assert.equal(q.t, `${own(D.merch.p)} merchant`); const r = g.hexRes[D.merch.h]; assert.ok(q.d.includes(r < 0 ? 'No cards to trade' : `trade ${E.RES[r]} 2:1`), q.d); assert.match(q.d, /1 point/); }
    D.metro.forEach((m, k) => { if (!m) return; n.metro++; const q = tap(T.pt(m.v)); assert.equal(q.t, `${own(m.p)} ${['science', 'trade', 'politics'][k]} metropolis`); assert.match(q.d, /^4 points\./); });
    D.walls.forEach(v => { n.wall++; assert.match(tap(T.pt(v)).d, /City wall/); });
  }, seen);
  console.log([...seen].sort().join(' | '), JSON.stringify(n)); assert.ok(n.merch > 3 && n.metro > 3 && n.wall > 3, JSON.stringify(n));
});

for (const [name, x, need] of [['fish', { tb: { scenario: 'fish' } }, ['Fishing ground,', 'Lake,']], ['rivers', { tb: { scenario: 'rivers' } }, ['X bridge', 'Bridge spot', 'Swamp']], ['caravans', { tb: { scenario: 'caravans' } }, ['Caravan wagon', 'Oasis']],
  ['attack', { tb: { scenario: 'attack' } }, ['X knight', 'Castle', 'Conquered tile']], ['traders', { tb: { scenario: 'traders' } }, ['X wagon', 'Barbarian', 'Quarry', 'Glassworks']], ['events', { tb: { events: true } }, ['X damaged road']],
  ['s2', { ep: { scenario: 's2' } }, ['X ship', 'X port town', 'Unexplored tile', 'Pirate hideout']], ['s5', { ep: { scenario: 's5' } }, ['X ship', 'Trade island', 'Fishing ground,']],
  ['shores', { sea: { scenario: 'shores' } }, ['X ship', 'Pirate', 'Gold tile,']], ['cloth', { sea: { scenario: 'cloth' } }, ['Village,']], ['pirates', { sea: { scenario: 'pirates' } }, ['X fortress', 'Pirates']], ['tribe', { sea: { scenario: 'tribe' } }, ['1 point', 'Development card']], ['wonders', { sea: { scenario: 'wonders' } }, ['Wall corner']], ['fog', { sea: { scenario: 'fog' } }, ['Unexplored tile']]])
  test(`${Object.keys(x)[0]} ${name}: its own pieces are told`, () => {
    const seen = new Set(); for (let seed = 1; seed <= 4; seed++) play(x, seed, 3 + seed % 2, null, seen);
    console.log([...seen].sort().join(' | ')); need.forEach(t => assert.ok([...seen].some(q => q.startsWith(t)), t));
  });
