// In-person play with Cities and Knights: what the page knows about the table, and what a roll of the real dice does.
// No rules live here: the page's board is put into the engine's shape (js/tracker-advice.js boardOf) and js/x/ck.js is
// asked, the same rules Online play uses. Pure, no DOM. Nobody's hidden cards are ever asked for or stored.
//
// state = {hexes, settlements [{vertex, player, city?}], roads [{edge, player}], ports, colors [{c}], history [totals], ck}
// ck (null = base game) = {
//   on: true, ship: steps sailed 0-6, attacks: landings so far,
//   lvl: {colour: [science, trade, politics]}, metro: per track null | {c, v: corner or null, at: level it came with, from: who had it},
//   walls: [corner], kn: [{c, v, s: 1-3, on: 1 awake | 0 asleep}], def / cards: {colour: points}, stall: colour | null,
//   robber: tile id | null (= the first desert), long: colour with the longest road | null,
//   rolls: [{i: its place in history, d: [yellow, red], f: 'ship' | 0 | 1 | 2, got: {colour: {kind: n}}, draw: [colour], pick: [colour],
//     limit?: {colour: hand limit} (on a 7),
//     land?: {ship, awake: [corner], barb, def, by: {colour: n}, win, hero, tied, lost: [{c, v, wall}], left: [colour that still has to choose]}}]}
// Every change returns the parts that change ({ck, settlements?, history?}), or {why} / null when it can't be.
(function (root) {
  'use strict';
  const node = typeof module !== 'undefined' && module.exports;
  const E = node ? require('./engine.js') : root.CatanEngine;
  const T = node ? require('./x/ck.js') : E.X.mods.ck.tools;
  const TA = node ? require('./tracker-advice.js') : root.TrackerAdvice;
  const ALL = ['red', 'blue', 'white', 'orange', 'green', 'brown'];
  const KINDS = ['wood', 'brick', 'sheep', 'wheat', 'ore', 'cloth', 'coin', 'paper']; // the order the cards are shown in
  const FROM = { cloth: 'sheep', coin: 'ore', paper: 'wood' };                       // the tile a commodity comes from

  const fresh = () => ({ on: true, ship: 0, attacks: 0, lvl: {}, metro: [null, null, null], walls: [], kn: [], def: {}, cards: {}, stall: null, robber: null, long: null, rolls: [] });
  const lvlOf = (ck, c) => ck.lvl[c] || [0, 0, 0];
  const last = ck => ck.rolls[ck.rolls.length - 1] || null;
  const put = (s, o) => Object.assign({}, s.ck, o);
  const cityAt = (s, v, c) => s.settlements.some(x => x.vertex === v && x.city && (c === undefined || x.player === c));
  const knightAt = (s, v) => s.ck.kn.find(k => k.v === v) || null;
  function robberAt(s) { const d = s.hexes.find(h => h.resource === 'desert'), own = s.ck.robber; return own != null && s.hexes.some(h => h.id === own) ? own : d ? d.id : null; }

  // ------------------------------------------------------------ the table as the engine holds it (a throwaway copy)
  function engine(s) {
    const { g, geo, order } = TA.boardOf(s), ck = s.ck, seat = c => order.indexOf(c), each = f => order.map(f), at = v => (v != null && geo.vOf[v] !== undefined ? geo.vOf[v] : -1);
    g.x = { on: ['ck'], first: 0, ask: [], at: [] };
    g.bank = KINDS.map(() => 999); g.log = []; g.stats = null; g.army = { p: -1, size: 0 };
    g.players = each(c => ({ name: c, color: c, kind: 'human', res: KINDS.map(() => 99), dev: [], fresh: [], vpCards: 0, knights: 0 }));
    g.robber = s.hexes.findIndex(h => h.id === robberAt(s));
    g.longest = { p: ck.long ? seat(ck.long) : -1, len: 5 };
    g.x.ck = {
      ship: ck.ship, attacks: ck.attacks, ev: null, last: null, lvl: each(c => lvlOf(ck, c).slice()),
      metro: ck.metro.map(m => (m && seat(m.c) >= 0 ? { p: seat(m.c), v: at(m.v) } : null)),
      walls: ck.walls.map(at).filter(v => v >= 0), side: [],
      kn: ck.kn.filter(k => seat(k.c) >= 0 && at(k.v) >= 0).map(k => ({ p: seat(k.c), v: at(k.v), s: k.s, on: k.on, rest: 0, up: 0 })),
      def: each(c => ck.def[c] || 0), pts: each(c => Array(ck.cards[c] || 0).fill('printing')),
      decks: [0, 1, 2].map(() => Array(50).fill('spy')), hand: each(() => []), notes: each(() => []), // the real cards are the table's business
      merch: { p: ck.stall ? seat(ck.stall) : -1, h: -1 }, fleet: [], harbor: each(() => 0), force: null, esc: null,
    };
    return { g, geo, order };
  }
  const asked = (g, phase) => { const f = g.x.ask.find(q => q.phase === phase); return f ? Object.keys(f.data.left).map(Number) : []; };

  // ------------------------------------------------------------ a roll
  // who collects what (after the barbarians: a city that just fell pays as a town), or the hand limits on a 7
  function gains(s, r) {
    const { g, order } = engine(s), t = r.d[0] + r.d[1], out = { got: {}, pick: [] };
    if (t === 7) { out.limit = {}; order.forEach((c, p) => { out.limit[c] = E.handLimit(g, p); }); return out; }
    const got = order.map(() => KINDS.map(() => 0)), V = E.geo(g).hexVerts;
    g.hexNum.forEach((_, h) => { if (E.hits(g, h, t) && !E.blocked(g, h)) V[h].forEach(v => { const p = g.vOwner[v]; if (p >= 0) E.yields(g, h, v).forEach((n, k) => { got[p][k] += n; }); }); });
    order.forEach((c, p) => { got[p].forEach((n, k) => { if (n) (out.got[c] = out.got[c] || {})[KINDS[k]] = n; }); });
    E.X.mods.ck.on.produced(g, t, got); out.pick = asked(g, 'ck.aqua').map(p => order[p]);
    return out;
  }
  function roll(s, { y, r, f }) {
    const { g, geo, order } = engine(s), D = g.x.ck, awake = s.ck.kn.filter(k => k.on).map(k => k.v);
    const e = { i: s.history.length, d: [y, r], f };
    T.event(g, r, f === 'ship' ? -1 : f);
    const o = { ship: D.ship, attacks: D.attacks }; let settlements = s.settlements;
    e.draw = g.log.filter(x => x.k === 'ck.draw').map(x => order[x.p]);
    if (D.last) {
      const L = D.last, by = {}; order.forEach((c, p) => { by[c] = L.by[p]; });
      e.land = { ship: s.ck.ship, awake, barb: L.barb, def: L.def, by, win: L.win, hero: L.hero >= 0 ? order[L.hero] : null, tied: L.tied.map(p => order[p]),
        lost: L.lost.map(q => ({ c: order[q.p], v: geo.keyOf[q.v], wall: s.ck.walls.includes(geo.keyOf[q.v]) })), left: asked(g, 'ck.pillage').map(p => order[p]) };
      o.kn = s.ck.kn.map(k => Object.assign({}, k, { on: 0 }));
      if (e.land.hero) o.def = Object.assign({}, s.ck.def, { [e.land.hero]: (s.ck.def[e.land.hero] || 0) + 1 });
      const gone = e.land.lost.map(q => q.v); settlements = towned(settlements, gone); o.walls = s.ck.walls.filter(v => !gone.includes(v));
    }
    const ck = put(s, o); Object.assign(e, gains(Object.assign({}, s, { ck, settlements }), e));
    ck.rolls = s.ck.rolls.concat([e]);
    return { history: s.history.concat([y + r]), settlements, ck };
  }
  const towned = (list, vs) => list.map(x => (vs.includes(x.vertex) ? { vertex: x.vertex, player: x.player } : x));
  // the owner says which city became a town
  function pillage(s, v) {
    const e = last(s.ck), x = s.settlements.find(q => q.vertex === v); if (!e || !e.land || !x || !e.land.left.includes(x.player)) return null;
    const { g, geo, order } = engine(s); if (!T.plainCities(g, order.indexOf(x.player)).includes(geo.vOf[v])) return null;
    const land = Object.assign({}, e.land, { lost: e.land.lost.concat([{ c: x.player, v, wall: s.ck.walls.includes(v) }]), left: e.land.left.filter(c => c !== x.player) });
    const settlements = towned(s.settlements, [v]), ck = put(s, { walls: s.ck.walls.filter(w => w !== v) }), r = Object.assign({}, e, { land });
    Object.assign(r, gains(Object.assign({}, s, { settlements, ck }), r));
    ck.rolls = s.ck.rolls.slice(0, -1).concat([r]);
    return { settlements, ck };
  }
  // the last roll comes off again, with what the barbarians did; everything done on the board since stays
  function undo(s) {
    const history = s.history.slice(0, -1), e = last(s.ck); if (!s.history.length || !e || e.i !== history.length) return { history };
    const o = { rolls: s.ck.rolls.slice(0, -1) }, L = e.land; let settlements = s.settlements;
    if (!L) { if (e.f === 'ship') o.ship = Math.max(0, s.ck.ship - 1); return { history, settlements, ck: put(s, o) }; }
    o.ship = L.ship; o.attacks = Math.max(0, s.ck.attacks - 1);
    o.kn = s.ck.kn.map(k => (L.awake.includes(k.v) ? Object.assign({}, k, { on: 1 }) : k));
    if (L.hero) { o.def = Object.assign({}, s.ck.def); o.def[L.hero] = Math.max(0, (o.def[L.hero] || 0) - 1); if (!o.def[L.hero]) delete o.def[L.hero]; }
    const back = L.lost.filter(q => settlements.some(x => x.vertex === q.v && x.player === q.c && !x.city));
    settlements = settlements.map(x => (back.some(q => q.v === x.vertex) ? Object.assign({}, x, { city: true }) : x));
    o.walls = s.ck.walls.concat(back.filter(q => q.wall && !s.ck.walls.includes(q.v)).map(q => q.v));
    return { history, settlements, ck: put(s, o) };
  }

  // ------------------------------------------------------------ improvements and metropolises
  // the corners a colour's metropolis can stand on now, the best tiles first
  function plain(s, c) { const { g, geo, order } = engine(s), p = order.indexOf(c), dots = v => geo.Gm.V[v].hexes.reduce((a, h) => a + E.pips(g.hexNum[h]), 0); return p < 0 ? [] : T.plainCities(g, p).sort((a, b) => dots(b) - dots(a) || a - b).map(v => geo.keyOf[v]); }
  const withLvl = (ck, c, k, l) => { const L = lvlOf(ck, c).slice(); L[k] = l; const lvl = Object.assign({}, ck.lvl, { [c]: L }); if (!L.some(Boolean)) delete lvl[c]; return lvl; };
  function up(s, c, k) {
    const { g, order } = engine(s), p = order.indexOf(c), why = T.improveWhy(g, p, k, 0); if (why) return { why };
    const next = lvlOf(s.ck, c)[k] + 1, ck = put(s, { lvl: withLvl(s.ck, c, k, next) }); if (!T.winsMetro(g, p, k, next)) return { ck };
    const L = plain(s, c), old = s.ck.metro[k];
    ck.metro = s.ck.metro.slice(); ck.metro[k] = { c, v: L[0], at: next, from: old ? { c: old.c, v: old.v, at: old.at } : null };
    return L.length > 1 ? { ck, pick: true } : { ck };
  }
  function down(s, c, k) { // a tap too many: the level goes, and the metropolis that came with it
    const l = lvlOf(s.ck, c)[k]; if (!l) return { why: 'Nothing built yet' };
    const ck = put(s, { lvl: withLvl(s.ck, c, k, l - 1) }), m = s.ck.metro[k];
    if (m && m.c === c && l - 1 < m.at) {
      const s2 = Object.assign({}, s, { ck: Object.assign({}, ck, { metro: s.ck.metro.map((x, i) => (i === k ? null : x)) }) });
      const other = [m.from && m.from.c].concat(s.colors.map(x => x.c)).find(q => q && q !== c && lvlOf(ck, q)[k] >= 4 && plain(s2, q).length), L = other ? plain(s2, other) : [];
      ck.metro = s2.ck.metro.slice(); if (other) ck.metro[k] = { c: other, v: m.from && m.from.c === other && L.includes(m.from.v) ? m.from.v : L[0], at: 4, from: null };
    }
    return { ck };
  }
  function moveMetro(s, k, v) { const m = s.ck.metro[k]; if (!m || !plain(s, m.c).includes(v)) return null; const metro = s.ck.metro.slice(); metro[k] = Object.assign({}, m, { v }); return { ck: put(s, { metro }) }; }

  // ------------------------------------------------------------ knights and walls
  const pieces = (s, c, n) => { const { g, order } = engine(s); return E.left(g, order.indexOf(c), 'ck.knight' + n); };
  const settle = (s, o) => tidy(Object.assign({}, s, { ck: put(s, o) })); // a knight cuts or frees a road
  function addKnight(s, v, c) {
    if (s.settlements.some(x => x.vertex === v) || knightAt(s, v)) return { why: 'Knights stand on an empty corner' };
    if (pieces(s, c, 1) < 1) return { why: 'No basic knights left: make one stronger' };
    return settle(s, { kn: s.ck.kn.concat([{ c, v, s: 1, on: 0 }]) });
  }
  function setKnight(s, v, o) { // o = {s?, on?}
    const k = knightAt(s, v); if (!k) return { why: 'No knight there' };
    if (o.s && o.s !== k.s && pieces(s, k.c, o.s) < 1) return { why: 'Both knights of strength ' + o.s + ' are on the board' };
    return { ck: put(s, { kn: s.ck.kn.map(x => (x === k ? Object.assign({}, k, o) : x)) }) };
  }
  // moving puts a knight to sleep; one that was pushed away (fled) stays as it was. On a weaker knight's corner: that one
  // is pushed away along its own roads: pushed = where it stands now (null = nowhere to go, off the board)
  function moveKnight(s, v, to, fled) {
    const k = knightAt(s, v), foe = knightAt(s, to); if (!k || to === v) return { why: 'Tap another corner' };
    if (s.settlements.some(x => x.vertex === to)) return { why: 'Knights stand on an empty corner' };
    if (foe && (fled || foe.c === k.c || foe.s >= k.s)) return { why: 'Only a weaker knight can be pushed away' };
    const mine = Object.assign({}, k, { v: to }, fled ? {} : { on: 0 }); let kn = s.ck.kn.filter(x => x !== foe).map(x => (x === k ? mine : x)), pushed;
    if (foe) { const { g, geo, order } = engine(Object.assign({}, s, { ck: put(s, { kn }) })), L = T.reach(g, order.indexOf(foe.c), geo.vOf[to]).to; pushed = L.length ? geo.keyOf[L[0]] : null; if (pushed) kn = kn.concat([Object.assign({}, foe, { v: pushed })]); }
    return Object.assign(settle(s, { kn }), foe ? { pushed, foe: foe.c } : null);
  }
  const removeKnight = (s, v) => settle(s, { kn: s.ck.kn.filter(k => k.v !== v) });
  function wall(s, v) {
    const x = s.settlements.find(q => q.vertex === v); if (!x || !x.city) return { why: 'Walls go under cities' };
    if (s.ck.walls.includes(v)) return { ck: put(s, { walls: s.ck.walls.filter(w => w !== v) }) };
    const { g, order } = engine(s); if (E.left(g, order.indexOf(x.player), 'ck.wall') < 1) return { why: 'No walls left: 3 is the most' };
    return { ck: put(s, { walls: s.ck.walls.concat([v]) }) };
  }
  // corners where this colour can place a knight by the rules (its roads); the page also takes any other empty corner
  function recruitSpots(s, c) { const { g, geo, order } = engine(s); return T.recruitSpots(g, order.indexOf(c)).map(v => geo.keyOf[v]); }

  // after a town, city or road changed: walls need their city, a metropolis moves to another city (or waits for one),
  // the longest road is counted again (its owner keeps it on a tie)
  function tidy(s) {
    const { g, order } = engine(s); E.updateLongest(g);
    const ck = put(s, { walls: s.ck.walls.filter(v => cityAt(s, v)), long: g.longest.p >= 0 ? order[g.longest.p] : null });
    ck.metro.forEach((m, k) => { if (m && !(m.v && cityAt(s, m.v, m.c))) { const L = plain(Object.assign({}, s, { ck }), m.c); ck.metro = ck.metro.slice(); ck.metro[k] = Object.assign({}, m, { v: L[0] || null }); } });
    return { ck };
  }
  function dropColor(ck, c) { // a colour that is not playing after all
    const no = o => { const x = Object.assign({}, o); delete x[c]; return x; };
    return Object.assign({}, ck, { lvl: no(ck.lvl), def: no(ck.def), cards: no(ck.cards), kn: ck.kn.filter(k => k.c !== c), metro: ck.metro.map(m => (m && m.c === c ? null : m)), stall: ck.stall === c ? null : ck.stall, long: ck.long === c ? null : ck.long });
  }
  // points only the table sees: which = 'def' | 'cards'
  function count(s, which, c, by) { const n = Math.max(0, Math.min(9, (s.ck[which][c] || 0) + by)), o = Object.assign({}, s.ck[which], { [c]: n }); if (!n) delete o[c]; return { ck: put(s, { [which]: o }) }; }
  const stall = (s, c) => ({ ck: put(s, { stall: s.ck.stall === c ? null : c }) });
  function moveRobber(s, id) { return s.ck.attacks > 0 && id !== robberAt(s) && s.hexes.some(h => h.id === id) ? { ck: put(s, { robber: id }) } : null; }

  // ------------------------------------------------------------ what the page shows
  function outlook(s) { const { g, order } = engine(s), o = T.outlook(g), by = {}; order.forEach((c, p) => { by[c] = o.by[p]; }); return Object.assign({}, o, { by, hit: o.hit.map(p => order[p]), best: o.best.map(p => order[p]) }); }
  function points(s) {
    const { g, order } = engine(s), out = {};
    order.forEach((c, p) => { const t = T.corners(g, p, 1).length, n = T.corners(g, p, 2).length; out[c] = { all: E.publicVP(g, p), rows: [['Towns', t], ['Cities', 2 * n], ['Longest road', g.longest.p === p ? 2 : 0]].filter(r => r[1]).concat(E.pointRows(g, p)) }; });
    return out;
  }
  // dots per kind of card (a city on wood, sheep or ore: one card of each kind)
  function odds(s) {
    const { g, order } = engine(s), out = {}; order.forEach(c => { out[c] = { all: 0 }; KINDS.forEach(k => { out[c][k] = 0; }); });
    g.hexNum.forEach((n, h) => { if (n) E.geo(g).hexVerts[h].forEach(v => { const p = g.vOwner[v]; if (p >= 0) E.yields(g, h, v).forEach((c, k) => { out[order[p]][KINDS[k]] += c * E.pips(n); out[order[p]].all += c * E.pips(n); }); }); });
    return out;
  }
  const summary = s => { const P = points(s), pts = {}, lvl = {}; s.colors.forEach(({ c }) => { pts[c] = P[c].all; lvl[c] = lvlOf(s.ck, c).slice(); }); return { points: pts, lvl, landed: s.ck.attacks }; };

  // ------------------------------------------------------------ from a save: anything odd is left out
  function clean(d) {
    const o = fresh(), int = (x, a, b) => Number.isInteger(x) && x >= a && x <= b, col = c => ALL.includes(c), key = v => typeof v === 'string' && /^-?[\d.]+_-?[\d.]+$/.test(v), arr = a => (Array.isArray(a) ? a : []), obj = x => (x && typeof x === 'object' ? x : {});
    if (!d || typeof d !== 'object') return o;
    if (int(d.ship, 0, T.STEPS - 1)) o.ship = d.ship; if (int(d.attacks, 0, 999)) o.attacks = d.attacks;
    ALL.forEach(c => { const L = obj(d.lvl)[c]; if (Array.isArray(L) && L.length === 3 && L.every(x => int(x, 0, 5))) o.lvl[c] = L.slice(); ['def', 'cards'].forEach(k => { const n = obj(d[k])[c]; if (int(n, 1, 9)) o[k][c] = n; }); });
    const met = m => m && col(m.c) && (m.v === null || key(m.v)) && int(m.at, 4, 5);
    [0, 1, 2].forEach(k => { const m = arr(d.metro)[k]; if (met(m)) o.metro[k] = { c: m.c, v: m.v, at: m.at, from: met(m.from) ? { c: m.from.c, v: m.from.v, at: m.from.at } : null }; });
    o.walls = arr(d.walls).filter(key);
    o.kn = arr(d.kn).filter(k => k && col(k.c) && key(k.v) && int(k.s, 1, 3)).map(k => ({ c: k.c, v: k.v, s: k.s, on: k.on ? 1 : 0 }));
    if (col(d.stall)) o.stall = d.stall; if (col(d.long)) o.long = d.long; if (Number.isFinite(d.robber)) o.robber = d.robber;
    const L = a => Array.isArray(a) && a.every(col), landing = l => l === undefined || (l && int(l.ship, 0, 6) && arr(l.awake).every(key) && Array.isArray(l.awake) && L(l.tied) && L(l.left) && Array.isArray(l.lost) && l.lost.every(q => q && col(q.c) && key(q.v)) && l.by && typeof l.by === 'object');
    o.rolls = arr(d.rolls).filter(r => r && int(r.i, 0, 9999) && Array.isArray(r.d) && r.d.length === 2 && r.d.every(x => int(x, 1, 6)) && (r.f === 'ship' || int(r.f, 0, 2)) && r.got && typeof r.got === 'object' && L(r.draw) && L(r.pick) && landing(r.land));
    return o;
  }

  const api = { KINDS, FROM, STEPS: T.STEPS, WIN: 13, fresh, clean, engine, lvlOf, last, roll, pillage, undo, up, down, moveMetro, plain, knightAt, addKnight, setKnight, moveKnight, removeKnight, wall, recruitSpots, tidy, dropColor, count, stall, robberAt, moveRobber, outlook, points, odds, summary };
  if (node) module.exports = api; else root.TrackerCK = api;
})(typeof window !== 'undefined' ? window : globalThis);
