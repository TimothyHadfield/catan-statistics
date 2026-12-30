// Players for the runs of docs/own-net-plan.md, and the table they sit at. Good Settler's weights are read from $GSWEB_DIR (made on
// the runner by tools/gs-web/convert.py, never in the repo).
//   player('gs')           Good Settler through js/own/own-player.js, so it is asked the same questions as our net (its js/gs port, 8-bit)
//   player('gs-wiped')     the same with an empty memory at every question
//   player('gs/shift'), 'gs/cap'   at a table to another number of points: everyone's points shown moved by 10 - goal, or never above 9
//   player('gs/free')      at an "open" table: no limit on offers of its own; the others hold themselves to 2 a turn
//   Three players: Good Settler sees a fourth seat that stays empty and says no to every offer (as in tools/match/bridge.js).
//   player('own-raw:FILE') our network with an old file taken as it is (js/own/own-net.js grow)
//   player('own-sure:FILE') our network that never misses a sure win      player('cheat-...') test only: tools/own/cheat.js
//   player('own:FILE')     our network from a weights file          player('v42'), player('hard'), player('js/x.js:level:knobs')
'use strict';
const fs = require('fs'), path = require('path');
const E = require('../../js/engine.js'), GN = require('../../js/gs/gs-encode.js'), GB = require('../../js/gs/gs-board.js'), GNet = require('../../js/gs/gs-net.js');
const N = require('../../js/own/own-encode.js'), Net = require('../../js/own/own-net.js'), Player = require('../../js/own/own-player.js'), M = require('../match/map.js');
const W = require('./wild.js'), { mulberry, spec } = require('../../tests/arena.js');

const bytes = f => { const b = fs.readFileSync(f); return b.buffer.slice(b.byteOffset, b.byteOffset + b.length); };
// our move number -> Good Settler's, for the seat that is asked
const maps = {};
function moveMap(A, me) {
  const id = A.n + '/' + me; if (maps[id]) return maps[id]; const n = A.n;
  const G = GN.A, RT = GN.RT, m = new Int16Array(A.count).fill(-1);
  for (let v = 0; v < 54; v++) { m[A.settle + v] = G.settle + GB.vT[v]; m[A.city + v] = G.city + GB.vT[v]; }
  for (let e = 0; e < 72; e++) m[A.road + e] = G.road + GB.eT[e];
  for (let h = 0; h < 19; h++) m[A.tile + h] = G.robber + GB.hT[h];
  for (let k = 0; k < n; k++) { const q = (me + k) % n; if (k) m[A.steal + k] = G.steal + (q - me + 4) % 4 - 1; m[A.deal + k] = G.deal + q; }
  for (const k of ['roll', 'end', 'buy', 'knight', 'roads', 'open', 'yes', 'no', 'cancel']) m[A[k]] = G[k];
  for (let r = 0; r < 5; r++) { m[A.discard + r] = G.discard + RT[r]; m[A.mono + r] = G.mono + RT[r]; m[A.give + r] = G.give + RT[r]; m[A.want + r] = G.want + RT[r]; for (let q = 0; q < 5; q++) { m[A.bank + r * 5 + q] = G.bank + RT[r] * 5 + RT[q]; m[A.yop + r * 5 + q] = G.yop + RT[r] * 5 + RT[q]; } }
  return (maps[id] = m);
}
const theirSit = s => (s.discard ? { discard: { res: GN.theirs(s.discard.res), back: GN.theirs(s.discard.back), owed: s.discard.owed } }
  : { ...s, draft: { give: GN.theirs(s.draft.give), want: GN.theirs(s.draft.want), n: s.draft.n } });
// three players as Good Settler can see them: seat 3 has nothing, is passed over, and has said no wherever it would have spoken by now
function fourSeats(vw, me, sit) {
  if (vw.n === 4) return [vw, sit]; if (vw.n !== 3) throw new Error('Good Settler plays at tables of 3 or 4');
  const add = (l, x) => l && l.concat([x]), o = vw.order, spoke = (3 - (sit.offer ? sit.offer.from : 0) + 4) % 4 < (me - (sit.offer ? sit.offer.from : 0) + 4) % 4;
  const st = { ...vw, n: 4, seated: 3, players: add(vw.players, { res: 0, dev: 0, fresh: 0, knights: 0, vpCards: 0 }), roadLen: add(vw.roadLen, 0), stats: add(vw.stats, { play: {} }), order: [...o.slice(0, 3), 3, 3, ...o.slice(3)], step: vw.step < 3 ? vw.step : vw.step + 2 };
  return [st, sit.offer ? { ...sit, offer: { ...sit.offer, resp: add(sit.offer.resp, sit.answering && !spoke ? null : false) } } : sit];
}
// the points it is shown when 10 isn't the target: from the first roll on, never under those of the titles a seat holds
function points(x, vw, me, show) {
  const goal = N.goalOf(vw); if (!show || goal === 10 || vw.phase === 'setup') return x;
  for (let r = 0; r < vw.n; r++) { const p = (me + r) % vw.n; if (p >= (vw.seated || 4)) continue; const v = r ? E.publicVP(vw, p) : E.vp(vw, p), held = (vw.longest.p === p ? 2 : 0) + (vw.army.p === p ? 2 : 0); x[r * 16] = (show === 'cap' ? Math.min(9, v) : Math.max(held, v + 10 - goal)) / 10; }
  return x;
}
// Good Settler as a brain for js/own/own-player.js; its memory lies in ctx.memory under 'gsh:<seat>'
function teacher(net, wiped, more) {
  const { show, offers } = { offers: 2, ...more };
  return { everyOffer: true, net, offers, ask(vw, me, sit, notes, ctx) {
    const [st, s4] = fourSeats(vw, me, sit), ports = GN.portNodes(vw), k = 'gsh:' + me, h = (!wiped && ctx.memory.get(k)) || new Array(net.MEMORY).fill(0), x = GN.features(points(GN.observe(st, me, theirSit(s4)), st, me, show), ports), r = net.run(x, h, ports);
    ctx.memory.set(k, Array.from(r.h));
    const A = N.idsOf(vw), map = moveMap(A, me), logits = new Float32Array(A.count); for (let i = 0; i < A.count; i++) logits[i] = map[i] < 0 ? -1e9 : r.logits[map[i]];
    return { logits, value: (r.value + 1) / 2 };
  } };
}
let gsNet = null; const gs = () => gsNet || (gsNet = GNet.load(bytes(path.join(process.env.GSWEB_DIR || '', 'gs-int8.bin'))));
const own = (f, raw) => Net.load(bytes(f), { raw });
// the best way found to show it a table (docs/own-wide-plan.md, the teacher table)
const gsKinds = { gs: {}, 'gs/shift': { show: 'shift' }, 'gs/cap': { show: 'cap' }, 'gs/free': { offers: 0 }, 'gs-wiped': {} };

const made = {};
function player(name) {
  if (made[name]) return made[name];
  let p;
  if (name.startsWith('cheat-own:')) p = require('./cheat.js').own(own(name.slice(10)));
  else if (name.startsWith('cheat-v42:')) p = require('./cheat.js').v42(name.slice(10));
  else if (name.startsWith('own-sure:')) p = { ...Player.make(Player.brain(own(name.slice(9))), { wins: true }), level: 'expert' };
  else if (gsKinds[name]) p = { ...Player.make(teacher(gs(), name === 'gs-wiped', gsKinds[name])), level: 'expert' };
  else if (name.startsWith('own-raw:')) p = { ...Player.make(Player.brain(own(name.slice(8), true))), level: 'expert' };
  else if (name.startsWith('own:')) p = { ...Player.make(Player.brain(own(name.slice(4)))), level: 'expert' };
  else { const s = spec(name === 'v42' ? 'js/expert.js:expert:b180' : name === 'hard' ? 'js/ai.js:hard' : name); p = { choose: s.ai.choose, observe: s.ai.observe, level: s.level }; }
  return (made[name] = p);
}

// seats answer and discard clockwise, as at a table with the original Good Settler
function actor(st) {
  const l = E.actors(st); if (l.length < 2) return l[0];
  const from = st.phase === 'trade' ? st.offer.from : st.turn; for (let i = 0; i < st.n; i++) if (l.includes((from + i) % st.n)) return (from + i) % st.n;
  return l[0];
}
// the trade rule until the engine knows it itself: the offer counter is used up at a table without trades and never fills up at an
// open one (it stops at 2, so computers that count offers still stop there)
function house(st) { const t = st.rules.trade, w = st.rules.wild; if (w && !t && st.offers < 3 - w.limit) st.offers = 3 - w.limit; if (t === 'none') st.offers = 3; else if (t === 'open' && st.offers > 2) st.offers = 2; return st; }
// one game: seats = three or four players; each has its own store, so nobody reads another seat's notes.  ctx(q) = more for seat q's ctx
// rules = { vp, trade } as in the site's games, or { wild: a table of tools/own/wild.js }
function table(seats, seed, ports, extra, each, rules) {
  const wild = rules && rules.wild; if (wild) rules = null;
  if (rules && rules.trade && !['none', 'open'].includes(rules.trade)) throw new Error('trade rule ' + rules.trade);
  let st = E.newGame(seats.map((p, i) => ({ name: 'P' + i, kind: 'cpu', level: p.level })), { ...rules }, seed); if (wild) W.put(st, wild); st = house(st);
  if (ports === 'theirs' && !wild) st.ports = st.ports.map((x, i) => ({ e: M.ports[i], type: x.type }));
  const rng = seats.map((_, i) => mulberry((seed ^ 0x5bd1e995) * 31 + i * 7919 + 5)), ctx = seats.map((_, q) => ({ memory: new Map(), key: 'g', ...(extra ? extra(q) : {}) }));
  for (let i = 0; st.phase !== 'over'; i++) {
    if (i > 30000) throw new Error('stuck: board ' + seed);
    const p = actor(st), a = seats[p].choose(st, p, rng[p], ctx[p]);
    if (each) each(st, p, a, ctx);
    st = house(E.apply(st, p, a));
    for (let q = 0; q < seats.length; q++) if (seats[q].observe) seats[q].observe(st, q, ctx[q]);
  }
  return st;
}
module.exports = { house, player, fourSeats, points, gsKinds, teacher, table, actor, moveMap, theirSit, bytes, gs, own };
