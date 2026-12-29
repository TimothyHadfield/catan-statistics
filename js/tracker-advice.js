// In-person play's Advisor rings (Tim 2026-11-30: "the advisor doesn't show where to place things or anything").
// No advice logic lives here: this file only turns the In-person board (tracker.html: tiles with pixel
// positions, pieces keyed by corner) into the engine's game shape and asks js/advice.js, the module Online
// play uses, so both pages give the same suggestions by the same rules. Pure, no DOM.
//
// advise(state, me, {roadMode}) -> {gold, silver, opp: [{p: colour, v}], goldEdges, silverEdges, goldCity, silverCity}
//   corners and edges are the page's own keys ('x_y' and 'k1|k2').
//   state = {hexes, settlements [{vertex, player, city?}], roads [{edge, player}], ports [{vertex, type, mate}],
//            colors [{c}] in turn order}; me = the picked colour.
//
// In-person has no turns, so "where is this colour in the game" is read off its own pieces:
//   fewer than 2 towns or 2 roads = still placing its start -> advice.setup (town pair / road, and where the
//     colours placing before its next town will likely go);
//   otherwise -> advice.upgrades (next town or city: gold #1, silver #2) and, in Road mode, advice.roads.
// Start phase order: the colours play in the order picked on the start screen, there and back (the snake). The
// picked colour is placing its first town if it has none, else its second; colours due before its next town are
// predicted only for the towns they have not put down yet.
// Not shown here (they need the cards in a hand, which In-person does not know): the build-button outlines
// (advice.buttons) and the Road Building card's two free roads.
(function (root) {
  'use strict';
  const node = typeof module !== 'undefined' && module.exports;
  const E = node ? require('./engine.js') : root.CatanEngine;
  const AD = node ? require('./advice.js') : root.CatanAdvice;
  const TB = node ? require('./tracker-board.js') : root.TrackerBoard;
  const SIZE = 40, S3 = Math.sqrt(3);
  const RIDX = { wood: 0, brick: 1, sheep: 2, wheat: 3, ore: 4 };
  const ekey = (a, b) => (a < b ? a + '|' + b : b + '|' + a);
  const blank = () => ({ gold: [], silver: [], opp: [], goldEdges: [], silverEdges: [], goldCity: [], silverCity: [] });
  const NONE = Object.freeze(blank());

  // the tiles as an engine board (same corner and edge numbering rules as the game's own boards), with the
  // page's keys for every corner and edge. Kept for the last board asked about.
  let memo = { sig: '', val: null };
  function geometry(hexes) {
    const sig = hexes.map(h => h.x.toFixed(1) + ',' + h.y.toFixed(1)).join(';');
    if (memo.sig === sig) return memo.val;
    const snap = n => Math.round(n * 1e9) / 1e9 || 0;
    // tile 0 of the standard board sits at (200, 80): the inverse of tracker-board.js toPx
    const Gm = E.build(hexes.map(h => ({ x: snap((h.x - 200) / SIZE - S3), y: snap((h.y - 80) / SIZE - 3) })), -90, []);
    const keyOf = new Array(Gm.V.length), vOf = {}, eOf = {};
    Gm.hexVerts.forEach((ids, h) => ids.forEach((v, i) => { const k = TB.cornerKey(hexes[h], i); keyOf[v] = k; vOf[k] = v; }));
    const edgeKey = Gm.E.map((e, i) => { const k = ekey(keyOf[e.v[0]], keyOf[e.v[1]]); eOf[k] = i; return k; });
    memo = { sig, val: { Gm, keyOf, vOf, eOf, edgeKey } };
    return memo.val;
  }

  // the table as the engine would hold it, seen by colour `me` (a throwaway view: nothing is played on it)
  function view(state, me) {
    const hexes = state.hexes || [], seat = (state.colors || []).findIndex(x => x.c === me), n = (state.colors || []).length;
    if (seat < 0 || n < 2 || !hexes.length) return null;
    const { g, geo, order, towns, roadsOf } = boardOf(state), { Gm } = geo, { eOwner } = g;
    if (!g.hexNum.some(Boolean)) return null;
    g.turn = seat;
    // my start: towns first or town-road-town-road, either way
    const myT = towns[seat].length, myR = roadsOf[seat].length;
    const bare = towns[seat].find(v => !Gm.V[v].edges.some(e => eOwner[e] === seat)); // a town of mine with no road yet
    const placingRoad = myR < Math.min(myT, 2) && bare !== undefined;
    if (myT < 2 || placingRoad) {
      const snake = order.map((_, i) => i).concat(order.map((_, i) => n - 1 - i));
      const at = (placingRoad ? myT - 1 : myT) === 0 ? seat : 2 * n - 1 - seat; // my first town (and its road), or my second
      const rest = snake.slice(at + 1), keep = rest.map(() => true);
      order.forEach((_, p) => {
        if (p === seat) return;
        const slots = rest.map((q, i) => (q === p ? i : -1)).filter(i => i >= 0);
        const need = Math.max(0, 2 - towns[p].length);
        slots.slice(0, Math.max(0, slots.length - need)).forEach(i => { keep[i] = false; }); // already down: not due again
      });
      g.phase = 'setup'; g.order = [seat].concat(rest.filter((_, i) => keep[i])); g.step = 0;
      g.sub = placingRoad ? 'road' : 'settle'; g.lastV = placingRoad ? bare : -1;
    } else {
      // Longest Road as the table would see it: 5 or more and nobody level with it
      const L = order.map((_, p) => E.longestRoad(g, p)), top = Math.max(...L);
      g.roadLen = L;
      if (top >= 5 && L.filter(x => x === top).length === 1) g.longest = { p: L.indexOf(top), len: top };
    }
    return { g, seat, geo, order };
  }

  // the board and its pieces in the engine's shape (also for js/tracker-ck.js); seats = colours in turn order
  function boardOf(state) {
    const hexes = state.hexes || [], order = (state.colors || []).map(x => x.c), n = order.length;
    const geo = geometry(hexes), Gm = geo.Gm;
    // a tile counts when it has a resource and a number (as on the page); anything else is desert
    const num = h => (RIDX[h.resource] !== undefined && E.pips(Number(h.number)) > 0 ? Number(h.number) : 0);
    const hexNum = hexes.map(num), hexRes = hexes.map((h, i) => (hexNum[i] ? RIDX[h.resource] : -1));
    const vOwner = new Array(Gm.V.length).fill(-1), vLevel = new Array(Gm.V.length).fill(0), eOwner = new Array(Gm.E.length).fill(-1);
    const towns = order.map(() => []), roadsOf = order.map(() => []);
    (state.settlements || []).forEach(s => {
      const v = geo.vOf[s.vertex], p = order.indexOf(s.player);
      if (v === undefined || p < 0) return;
      vOwner[v] = p; vLevel[v] = s.city === true ? 2 : 1; towns[p].push(v);
    });
    (state.roads || []).forEach(r => {
      const e = geo.eOf[r.edge], p = order.indexOf(r.player);
      if (e === undefined || p < 0) return;
      eOwner[e] = p; roadsOf[p].push(e);
    });
    const ports = [], seen = new Set();
    (state.ports || []).forEach(p => {
      if (!p.mate) return; // a lone harbour corner from an old save has no edge to sit on
      const e = geo.eOf[ekey(p.vertex, p.mate)];
      if (e === undefined || seen.has(e)) return;
      seen.add(e); ports.push({ e, type: p.type === '3:1' ? 'any' : p.type });
    });
    const g = { geom: Gm, rules: {}, n, players: order.map(c => ({ color: c })), hexRes, hexNum, ports, vOwner, vLevel, eOwner,
      phase: 'main', order: [], step: 0, sub: 'settle', lastV: -1, turn: 0, longest: { p: -1, len: 0 }, roadLen: order.map(() => 0) };
    return { g, geo, order, towns, roadsOf };
  }

  function advise(state, me, opts) {
    const o = opts || {};
    let vw = null;
    try { vw = view(state, me); } catch (e) { vw = null; }
    if (!vw) return NONE;
    const { g, seat, geo, order } = vw, raw = blank();
    if (g.phase === 'setup') Object.assign(raw, AD.setup(g, seat));
    else {
      AD.upgrades(g, seat).slice(0, 2).forEach((u, i) => { raw[(i ? 'silver' : 'gold') + (u.kind === 'city' ? 'City' : '')].push(u.v); });
      if (o.roadMode) {
        const r = AD.roads(g, seat, E.legalRoads(g, seat));
        if (r[0]) raw.goldEdges.push(r[0].e);
        if (r[1]) raw.silverEdges.push(r[1].e);
      }
    }
    const V = a => a.map(v => geo.keyOf[v]), Ed = a => a.map(e => geo.edgeKey[e]);
    return { gold: V(raw.gold), silver: V(raw.silver), opp: raw.opp.map(x => ({ p: order[x.p], v: geo.keyOf[x.v] })),
      goldEdges: Ed(raw.goldEdges), silverEdges: Ed(raw.silverEdges), goldCity: V(raw.goldCity), silverCity: V(raw.silverCity) };
  }

  const api = { advise, view, boardOf, geometry, NONE };
  if (node) module.exports = api; else root.TrackerAdvice = api;
})(typeof window !== 'undefined' ? window : globalThis);
