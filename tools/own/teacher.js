// Players for the runs of docs/own-net-plan.md, and the table they sit at. Good Settler's weights are read from $GSWEB_DIR (made on
// the runner by tools/gs-web/convert.py, never in the repo).
//   player('gs')           Good Settler through js/own/own-player.js, so it is asked the same questions as our net (its js/gs port, 8-bit)
//   player('gs-wiped')     the same with an empty memory at every question
//   player('own@NAME:FILE') our network with the settings NAME of the JSON file $OWN_PLAYERS: { NAME: { limits, plans } } (js/own/own-deep.js)
//   player('own:FILE')     our network from a weights file          player('v42'), player('hard'), player('js/x.js:level:knobs')
'use strict';
const fs = require('fs'), path = require('path');
const E = require('../../js/engine.js'), GN = require('../../js/gs/gs-encode.js'), GB = require('../../js/gs/gs-board.js'), GNet = require('../../js/gs/gs-net.js');
const N = require('../../js/own/own-encode.js'), Net = require('../../js/own/own-net.js'), Player = require('../../js/own/own-player.js'), M = require('../match/map.js'), Odd = require('./odd-boards.js');
const { mulberry, spec } = require('../../tests/arena.js');

const bytes = f => { const b = fs.readFileSync(f); return b.buffer.slice(b.byteOffset, b.byteOffset + b.length); };
// our move number -> Good Settler's, for the seat that is asked
const maps = [null, null, null, null];
function moveMap(A, me) {
  if (maps[me]) return maps[me];
  const G = GN.A, RT = GN.RT, m = new Int16Array(A.count).fill(-1);
  for (let v = 0; v < 54; v++) { m[A.settle + v] = G.settle + GB.vT[v]; m[A.city + v] = G.city + GB.vT[v]; }
  for (let e = 0; e < 72; e++) m[A.road + e] = G.road + GB.eT[e];
  for (let h = 0; h < 19; h++) m[A.tile + h] = G.robber + GB.hT[h];
  for (let k = 0; k < 4; k++) { if (k) m[A.steal + k] = G.steal + k - 1; m[A.deal + k] = G.deal + (me + k) % 4; }
  for (const k of ['roll', 'end', 'buy', 'knight', 'roads', 'open', 'yes', 'no', 'cancel']) m[A[k]] = G[k];
  for (let r = 0; r < 5; r++) { m[A.discard + r] = G.discard + RT[r]; m[A.mono + r] = G.mono + RT[r]; m[A.give + r] = G.give + RT[r]; m[A.want + r] = G.want + RT[r]; for (let q = 0; q < 5; q++) { m[A.bank + r * 5 + q] = G.bank + RT[r] * 5 + RT[q]; m[A.yop + r * 5 + q] = G.yop + RT[r] * 5 + RT[q]; } }
  return (maps[me] = m);
}
const theirSit = s => (s.discard ? { discard: { res: GN.theirs(s.discard.res), back: GN.theirs(s.discard.back), owed: s.discard.owed } }
  : { ...s, draft: { give: GN.theirs(s.draft.give), want: GN.theirs(s.draft.want), n: s.draft.n } });
// Good Settler as a brain for js/own/own-player.js; its memory lies in ctx.memory under 'gsh:<seat>'
function teacher(net, wiped) {
  return { everyOffer: true, net, ask(vw, me, sit, notes, ctx) {
    const ports = GN.portNodes(vw), k = 'gsh:' + me, h = (!wiped && ctx.memory.get(k)) || new Array(net.MEMORY).fill(0), r = net.run(GN.input(vw, me, theirSit(sit), ports), h, ports);
    ctx.memory.set(k, Array.from(r.h));
    const A = N.idsOf(vw), map = moveMap(A, me), logits = new Float32Array(A.count); for (let i = 0; i < A.count; i++) logits[i] = map[i] < 0 ? -1e9 : r.logits[map[i]];
    return { logits, value: (r.value + 1) / 2 };
  } };
}
let gsNet = null; const gs = () => gsNet || (gsNet = GNet.load(bytes(path.join(process.env.GSWEB_DIR || '', 'gs-int8.bin'))));
// $OWN_NATIVE = 1: the C++ version, if it was built (tools/own/native, runners only)
const nets = {}, own = f => nets[f] || (nets[f] = process.env.OWN_NATIVE ? require('./native/native.js').load(bytes(f)) : Net.load(bytes(f)));
function deep(name) { // own@NAME:FILE
  const [, k, f] = name.match(/^own@([\w-]+):(.*)$/), o = JSON.parse(fs.readFileSync(process.env.OWN_PLAYERS, 'utf8'))[k]; if (!o) throw new Error('no settings ' + k);
  return { ...(o.plans ? require('../../js/own/own-deep.js').make(own(f), o) : Player.make(Player.brain(own(f)), { quick: true, limits: o.limits })), level: 'expert' };
}

// At a table with the house rule Trading the layer of js/ai.js stands round every network player, as on the page (js/own/own-expert.js player):
// it makes the asks and answers them by putting a few exact offers to this same player. v42 and the other computers have it in their own choose.
const traded = p => ({ ...p, choose: (st, me, rng, ctx) => (st.rules.trade ? require('../../js/ai.js').trading(st, me, null, 'expert', v => p.choose(v, me, rng, ctx)) : p.choose(st, me, rng, ctx)) });
const made = {};
function player(name) {
  if (made[name]) return made[name];
  let p;
  if (name === 'gs' || name === 'gs-wiped') p = { ...Player.make(teacher(gs(), name === 'gs-wiped')), level: 'expert' };
  else if (/^big[@:]/.test(name)) p = require('./big-player.js').player(name); // tables of 5 and 6
  else if (name.startsWith('own@')) p = deep(name);
  else if (name.startsWith('own:')) p = { ...Player.make(Player.brain(own(name.slice(4)))), level: 'expert' };
  else { const s = spec(name === 'v42' ? 'js/expert.js:expert:b180' : name === 'hard' ? 'js/ai.js:hard' : name); p = { choose: s.ai.choose, observe: s.ai.observe, level: s.level }; }
  return (made[name] = /^(gs|own)/.test(name) ? traded(p) : p);
}

// seats answer and discard clockwise, as at a table with the original Good Settler
function actor(st) {
  const l = E.actors(st); if (l.length < 2) return l[0];
  const from = st.phase === 'trade' ? st.offer.from : st.turn; for (let i = 0; i < st.n; i++) if (l.includes((from + i) % st.n)) return (from + i) % st.n;
  return l[0];
}
const searchSeed = (seed, i) => (seed ^ 0x5bd1e995) * 31 + i * 7919 + 5; // the players' own random numbers
// one game: seats = three or four players; each has its own store, so nobody reads another seat's notes.  ctx(q) = more for seat q's ctx;
// rules = house rules, as the site hands them to the engine
function table(seats, seed, ports, extra, each, rules) {
  const d = Odd.deal(rules, seed); let st = d.after(E.newGame(seats.map((p, i) => ({ name: 'P' + i, kind: 'cpu', level: p.level })), d.rules, seed)); // rules.odd = one of odd-boards.js, never seen by the engine
  if (ports === 'theirs') st.ports = st.ports.map((x, i) => ({ e: M.ports[i], type: x.type }));
  const rng = seats.map((_, i) => mulberry(searchSeed(seed, i))), ctx = seats.map((_, q) => ({ memory: new Map(), key: 'g', ...(extra ? extra(q) : {}) }));
  for (let i = 0; st.phase !== 'over'; i++) {
    if (i > 30000) throw new Error('stuck: board ' + seed);
    const p = actor(st), a = seats[p].choose(st, p, rng[p], ctx[p]);
    if (each) each(st, p, a, ctx);
    st = E.apply(st, p, a);
    for (let q = 0; q < seats.length; q++) if (seats[q].observe) seats[q].observe(st, q, ctx[q]);
  }
  return st;
}
module.exports = { player, traded,teacher, table, searchSeed, actor, moveMap, theirSit, bytes, gs, own };
