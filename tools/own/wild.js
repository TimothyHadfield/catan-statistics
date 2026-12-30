// Wild tables (docs/own-wide-plan.md): the same game on boards no box ever had, for training and tests only. Everything here is data put
// into a new game; js/engine.js is not touched, so the site can never deal one.
//   wild(seed, { n, gs, held, skip }) -> { n, vp, trade, limit, friendly, bank, mix, res, nums, ports, robber, tags }
//   gs:   only what Good Settler can be shown: 3 or 4 players, at most 9 harbours, the usual cards in deck and bank
//   held: only tables with a combination kept out of training (HELD); otherwise those never come (skip: false lets them)
//   put(st, w) -> a new game (E.newGame) changed into that table
//   node tools/own/wild.js [--n 4] [--count 2000]          what comes out, and how often
'use strict';
const E = require('../../js/engine.js'), { mulberry } = require('../../tests/arena.js');
const RES = E.RES, sum = a => a.reduce((x, y) => x + y, 0), red = n => n === 6 || n === 8, pips = n => (n ? 6 - Math.abs(7 - n) : 0);
// kept out of training on purpose, to see what the net makes of a mix it never met
const HELD = [t => t.ports === 'none' && t.land === 'clumps', t => t.ports === 'one kind' && t.numbers === 'reds together', t => t.goal < 8 && t.friendly];

function draw(seed, o) {
  const r = mulberry(seed >>> 0), int = (a, b) => a + Math.floor(r() * (b - a + 1)), pick = l => l[Math.floor(r() * l.length)], odds = l => { let x = r() * sum(l.map(y => y[1])); for (const [v, p] of l) { x -= p; if (x < 0) return v; } return l[l.length - 1][0]; };
  const shuffle = l => { for (let i = l.length - 1; i > 0; i--) { const j = Math.floor(r() * (i + 1)); [l[i], l[j]] = [l[j], l[i]]; } return l; };
  const n = o.n || odds(o.gs ? [[3, 1], [4, 2]] : [[2, 2], [3, 3], [4, 4], [5, 2], [6, 2]]), big = n > 4, g = big ? E.BIG : E.G, nH = g.HEXES.length, tags = {};
  // land: how many tiles of each kind, then where
  const deserts = odds([[big ? 2 : 1, 5], [0, 2], [big ? 3 : 2, 1], [big ? 5 : 3, 1], [big ? 6 : 4, 1]]), left = nH - deserts; let many;
  tags.land = odds([['mixed', 3], ['clumps', 4], ['lopsided', 4]]);
  if (tags.land === 'lopsided') { const w = RES.map(() => 0.15 + r() ** 3), s = sum(w); many = w.map(() => 1); for (let i = 5; i < left; i++) { let x = r() * s, k = 0; while (k < 4 && (x -= w[k]) >= 0) k++; many[k]++; } }
  else { many = [0, 0, 0, 0, 0]; const base = shuffle([0, 2, 3]).concat(shuffle([1, 4])); for (let i = 0; i < left; i++) many[base[i % 5]]++; }
  const res = Array(nH).fill(null), bag = shuffle([-1, 0, 1, 2, 3, 4].flatMap(k => Array(k < 0 ? deserts : many[k]).fill(k)));
  if (tags.land === 'clumps' || (tags.land === 'lopsided' && r() < 0.5)) { // one kind after the other, each tile next to its own kind if there is room
    for (const k of shuffle([-1, 0, 1, 2, 3, 4])) for (let i = 0, c = k < 0 ? deserts : many[k]; i < c; i++) { const free = [...res.keys()].filter(h => res[h] === null), near = free.filter(h => g.hexAdj[h].some(j => res[j] === k)); res[pick(near.length ? near : free)] = k; }
  } else bag.forEach((k, h) => { res[h] = k; });
  // numbers
  tags.numbers = odds([['usual', 3], ['anywhere', 3], ['reds together', 2], ['odd', 2]]);
  const usual = big ? [2, 2, 3, 3, 3, 4, 4, 4, 5, 5, 5, 6, 6, 6, 8, 8, 8, 9, 9, 9, 10, 10, 10, 11, 11, 11, 12, 12] : [2, 3, 3, 4, 4, 5, 5, 6, 6, 8, 8, 9, 9, 10, 10, 11, 11, 12], need = left, land = [...res.keys()].filter(h => res[h] >= 0);
  let list = shuffle(usual.slice()); while (list.length < need) list.push(pick(usual)); list = list.slice(0, need);
  if (tags.numbers === 'odd') { do list = land.map(() => pick([2, 3, 4, 5, 6, 8, 9, 10, 11, 12])); while (sum(list.map(pips)) < 2.4 * need || new Set(list).size < 5); } // enough dots to get going
  const nums = Array(nH).fill(0), touch = () => land.some(h => red(nums[h]) && g.hexAdj[h].some(j => red(nums[j])));
  for (let t = 0; t < 300; t++) { shuffle(list); land.forEach((h, i) => { nums[h] = list[i]; }); if (tags.numbers !== 'usual' || !touch()) break; }
  if (tags.numbers === 'reds together') { const reds = list.filter(red), rest = list.filter(x => !red(x)); land.forEach(h => { nums[h] = 0; }); for (const x of reds) { const free = land.filter(h => !nums[h]), near = free.filter(h => g.hexAdj[h].some(j => red(nums[j]))); nums[pick(near.length ? near : free)] = x; } for (const h of land) if (!nums[h]) nums[h] = rest.pop(); }
  // harbours
  const spots = g.portEdges, kinds = ['any', ...RES], most = o.gs ? 9 : big ? 16 : 14; let ports;
  tags.ports = odds([['usual', 3], ['none', 2], ['one kind', 3], ['anywhere', 3]]);
  if (tags.ports === 'none') ports = []; else if (tags.ports === 'one kind') { const k = pick(kinds); ports = spots.map(e => ({ e, type: k })); }
  else if (tags.ports === 'usual') { const l = shuffle(big ? ['any', 'any', 'any', 'any', 'any', 'wood', 'brick', 'sheep', 'sheep', 'wheat', 'ore'] : ['any', 'any', 'any', 'any', 'wood', 'brick', 'sheep', 'wheat', 'ore']); ports = spots.map((e, i) => ({ e, type: l[i] })); }
  else { const inland = r() < 0.25, where = shuffle(inland ? g.E.map((_, i) => i) : g.coast.slice()); ports = where.slice(0, int(1, most)).map(e => ({ e, type: pick(kinds) })); }
  // rules; 14 and 15 points only for 2 or 3 players: with more, 4 of 180 games of Hard never ended, all of them to 15 (12-30)
  const vp = odds([[10, 3], [int(5, 7), 3], [int(8, 9), 2], [int(11, 13), 3], [n < 4 ? int(14, 15) : 13, 1]]), trade = odds([['standard', 6], ['none', 2], ['open', 2]]), limit = trade === 'standard' ? odds([[3, 3], [2, 1], [1, 1]]) : 3, friendly = r() < 0.3;
  tags.goal = vp; tags.friendly = friendly;
  // cards
  let mix = big ? [20, 5, 3, 3, 3] : [14, 5, 2, 2, 2], bank = big ? 24 : 19;
  if (!o.gs && r() < 0.35) { mix = mix.map(c => Math.max(0, Math.min(20, Math.round(c * (0.3 + 1.4 * r()) + r() - 0.5)))); if (!sum(mix)) mix[0] = 5; tags.deck = 'odd'; } else tags.deck = 'usual';
  if (!o.gs && r() < 0.25) bank = int(big ? 16 : 11, 24);
  const dry = [...res.keys()].filter(h => res[h] < 0), low = land.slice().sort((a, b) => pips(nums[a]) - pips(nums[b])), robber = dry.length ? pick(dry) : low[0];
  return { n, vp, trade, limit, friendly, bank, mix, res, nums, ports, robber, tags, seed: seed >>> 0 };
}
function wild(seed, o = {}) { // drawn again until it is, or is not, one of those kept out
  for (let k = 0; k < 5000; k++) { const w = draw((seed + Math.imul(k, 0x9e3779b1)) >>> 0, o), out = HELD.some(f => f(w.tags)); if (o.held ? out : o.skip === false || !out) return w; }
  throw new Error('no such table');
}

// rules.wild = what everyone at the table is told about its cards and offers (read by js/own/own-encode.js, unknown to the engine)
function put(st, w) {
  const R = st.rules, r = mulberry((w.seed ^ 0x7f4a7c15) >>> 0), deck = w.mix.flatMap((c, i) => Array(c).fill('KVRPM'[i])); for (let i = deck.length - 1; i > 0; i--) { const j = Math.floor(r() * (i + 1)); [deck[i], deck[j]] = [deck[j], deck[i]]; }
  if (st.n !== w.n) throw new Error('players'); R.vp = w.vp; if (w.trade === 'standard') delete R.trade; else R.trade = w.trade; if (w.friendly) R.friendly = true; else delete R.friendly;
  R.wild = { limit: w.limit, bank: w.bank, mix: w.mix.slice() };
  return Object.assign(st, { hexRes: w.res.slice(), hexNum: w.nums.slice(), ports: w.ports.map(p => ({ ...p })), robber: w.robber, deck, bank: Array(5).fill(w.bank) });
}
module.exports = { wild, put, HELD };
if (require.main === module) {
  const v = process.argv.slice(2), arg = k => { const i = v.indexOf('--' + k); return i < 0 ? 0 : +v[i + 1]; }, C = {}; const N = arg('count') || 2000;
  for (let i = 0; i < N; i++) { const w = wild(i, { n: arg('n') }); for (const [k, x] of Object.entries({ ...w.tags, players: w.n, trade: w.trade, limit: w.limit, harbours: w.ports.length, bank: w.bank === (w.n > 4 ? 24 : 19) ? 'usual' : 'odd' })) { C[k] = C[k] || {}; C[k][x] = (C[k][x] || 0) + 1; } }
  for (const k in C) console.log(k.padEnd(10), Object.entries(C[k]).map(([x, c]) => `${x} ${(100 * c / N).toFixed(0)}%`).join('  '));
}
