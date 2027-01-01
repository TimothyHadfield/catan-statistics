// Catan rules engine: pure functions, JSON-safe state, all randomness from state.seed.
// Base game for 3-4 players: setup snake, production, 7 = discard + robber, building, dev cards,
// bank/port trades, player trades (offer -> answers -> pick), longest road, largest army, 10 VP.
// Expansions (js/x/<key>.js) plug in through the hook layer: docs/expansions/API.md. It only runs when the game has
// st.x; without it every function is the plain base rule (tests/x-base.test.js: byte for byte the same).
(function (root) {
  'use strict';
  const RES = ['wood', 'brick', 'sheep', 'wheat', 'ore'];
  const COST = { road: [1, 1, 0, 0, 0], settle: [1, 1, 1, 1, 0], city: [0, 0, 0, 2, 3], dev: [0, 0, 1, 1, 1] };
  const PIECES = { road: 15, settle: 5, city: 4 };
  const DEV = { K: 14, V: 5, R: 2, P: 2, M: 2 }; // knight, victory point, road building, year of plenty, monopoly
  const DEV_BIG = { K: 6, V: 0, R: 1, P: 1, M: 1 }; // added for 5-6 players (34 cards)
  const COLORS = [
    { id: 'red', name: 'Red', hex: '#d2463c' }, { id: 'blue', name: 'Blue', hex: '#3d74d6' },
    { id: 'white', name: 'White', hex: '#ece6d8' }, { id: 'orange', name: 'Orange', hex: '#e8892f' },
    { id: 'green', name: 'Green', hex: '#4fae5c' }, { id: 'brown', name: 'Brown', hex: '#9a6a3e' },
  ];
  const pips = n => (n ? 6 - Math.abs(7 - n) : 0);

  // ------------------------------------------------------------ board geometry (unit size hexes)
  // Base board: pointy-top hexes in rows of 3-4-5-4-3. The 5-6 player board: flat-top hexes in
  // columns of 3-4-5-6-5-4-3 (30 tiles), so it lies wide like the base board on a phone screen.
  const S3 = Math.sqrt(3);
  function layout(lines, flat) {
    const out = [];
    lines.forEach((L, i) => {
      const r = i - (lines.length - 1) / 2;
      for (let k = 0; k < L; k++) {
        const along = S3 * (k - (L - 1) / 2);
        out.push(flat ? { x: 1.5 * r, y: along } : { x: along, y: 1.5 * r });
      }
    });
    return out;
  }
  function build(HEXES, rot, gaps) {
    const vmap = new Map(), verts = [];
    const key = (x, y) => Math.round(x * 1000) + ',' + Math.round(y * 1000);
    const hexV = HEXES.map(h => {
      const ids = [];
      for (let i = 0; i < 6; i++) {
        const a = Math.PI / 180 * (60 * i + rot), x = h.x + Math.cos(a), y = h.y + Math.sin(a), k = key(x, y);
        if (!vmap.has(k)) { vmap.set(k, verts.length); verts.push({ x, y }); }
        ids.push(vmap.get(k));
      }
      return ids;
    });
    // renumber vertices top-to-bottom, left-to-right so ids are stable and readable
    const order = verts.map((v, i) => i).sort((a, b) => (Math.round(verts[a].y * 100) - Math.round(verts[b].y * 100)) || (verts[a].x - verts[b].x));
    const re = []; order.forEach((old, nw) => { re[old] = nw; });
    const V = order.map(o => ({ x: verts[o].x, y: verts[o].y, hexes: [], edges: [], adj: [] }));
    const hexVerts = hexV.map(ids => ids.map(i => re[i]));
    hexVerts.forEach((ids, h) => ids.forEach(v => V[v].hexes.push(h)));
    const emap = new Map(), E0 = [];
    hexVerts.forEach((ids, h) => {
      for (let i = 0; i < 6; i++) {
        const a = ids[i], b = ids[(i + 1) % 6], k = Math.min(a, b) + '-' + Math.max(a, b);
        if (!emap.has(k)) { emap.set(k, E0.length); E0.push({ v: [Math.min(a, b), Math.max(a, b)], hexes: [] }); }
        E0[emap.get(k)].hexes.push(h);
      }
    });
    const eo = E0.map((e, i) => i).sort((a, b) => {
      const ma = (V[E0[a].v[0]].y + V[E0[a].v[1]].y), mb = (V[E0[b].v[0]].y + V[E0[b].v[1]].y);
      return (Math.round(ma * 100) - Math.round(mb * 100)) || ((V[E0[a].v[0]].x + V[E0[a].v[1]].x) - (V[E0[b].v[0]].x + V[E0[b].v[1]].x));
    });
    const E = eo.map(o => E0[o]);
    E.forEach((e, i) => { const [a, b] = e.v; V[a].edges.push(i); V[b].edges.push(i); V[a].adj.push(b); V[b].adj.push(a); });
    // coast: edges with one hex, walked round the island by angle; harbours spaced by `gaps`
    const coast = E.map((e, i) => i).filter(i => E[i].hexes.length === 1);
    const ang = i => { const [a, b] = E[i].v; return Math.atan2((V[a].y + V[b].y) / 2, (V[a].x + V[b].x) / 2); };
    coast.sort((a, b) => ang(a) - ang(b));
    const portEdges = []; let at = 1;
    for (const g of gaps) { portEdges.push(coast[at % coast.length]); at += g; }
    const hexAdj = HEXES.map((h, i) => HEXES.map((o, j) => j).filter(j => j !== i && Math.abs(Math.hypot(HEXES[j].x - h.x, HEXES[j].y - h.y) - S3) < 0.01));
    return { V, E, hexVerts, coast, portEdges, HEXES, hexAdj, rot, gaps };
  }
  const HEXES = layout([3, 4, 5, 4, 3], false);
  const G = build(HEXES, -90, [3, 3, 4, 3, 3, 4, 3, 3, 4]);
  // 38 coast edges, 11 harbours: gaps add up to 38 and never put two harbours on one corner
  const BIG = build(layout([3, 4, 5, 6, 5, 4, 3], true), 0, [4, 3, 4, 3, 4, 3, 4, 3, 4, 3, 3]);
  // st.geom = a board of another shape, built with build() (In-person play's hand-built boards, js/tracker-advice.js).
  // Games never carry it: newGame does not set it, so Online play always gets G or BIG.
  // st.board = the description of an expansion's own board (geometry is built from it once and kept, never saved)
  const geo = st => (st && st.geom) || (st && st.board ? geoOf(st.board) : st && st.rules && st.rules.big ? BIG : G);

  // description { id, flat, at: [[i, j], ...] }: tile k is i half tiles along row j (flat-top tiles: rows run downwards)
  const BOARDS = new Map(); let lastB = null, lastBG = null;
  function geoOf(desc) {
    if (desc === lastB) return lastBG;
    let g = BOARDS.get(desc.id);
    if (!g) {
      const I = desc.at.map(t => t[0]), J = desc.at.map(t => t[1]);
      const ci = (Math.min(...I) + Math.max(...I)) / 2, cj = (Math.min(...J) + Math.max(...J)) / 2;
      const hexes = desc.at.map(([i, j]) => { const a = S3 / 2 * (i - ci), b = 1.5 * (j - cj); return desc.flat ? { x: b, y: a } : { x: a, y: b }; });
      g = build(hexes, desc.flat ? 0 : -90, []);
      if (BOARDS.size > 60) BOARDS.clear();
      BOARDS.set(desc.id, g);
    }
    lastB = desc; lastBG = g; return g;
  }
  function boardDesc(at, flat) {
    if (new Set(at.map(([i, j]) => (((i + j) % 2) + 2) % 2)).size > 1 || new Set(at.join('|').split('|')).size !== at.length) throw new Error('Board tiles overlap: leave a space between letters and shift every other row by one');
    const t = (flat ? 'f' : 'p') + at.join('|'); let a = 0x811c9dc5, b = 0x1000193;
    for (let k = 0; k < t.length; k++) { a = Math.imul(a ^ t.charCodeAt(k), 0x01000193); b = Math.imul(b + t.charCodeAt(k), 2654435761); b ^= b >>> 13; }
    return { id: (a >>> 0).toString(36) + (b >>> 0).toString(36) + at.length, flat: !!flat, at };
  }
  // a board drawn with letters, one per tile, tiles in a row two characters apart -> { desc, chars, at: { letter: [tiles] } }
  function mapBoard(rows, flat) {
    const at = [], chars = [], by = {};
    rows.forEach((row, j) => [...row].forEach((c, i) => { if (c === ' ') return; (by[c] || (by[c] = [])).push(at.length); chars.push(c); at.push([i, j]); }));
    return { desc: boardDesc(at, flat), chars, at: by };
  }
  // the edge between corners `side` and `side` + 1 of tile h
  function edgeOf(g, h, side) { const a = g.hexVerts[h][side], b = g.hexVerts[h][(side + 1) % 6]; return g.V[a].edges.find(e => g.E[e].v.includes(b)); }

  // the same geometry as flat number tables for the loops that run thousands of times a second: corner v's edges,
  // neighbours and tiles sit at v * W .. v * W + W - 1 (-1 = none), edge e's two corners at 2e and 2e + 1.
  // Kept per geometry object (a built geometry never changes).
  const TABLES = new WeakMap(); let lastG = null, lastT = null;
  function tables(g) {
    if (g === lastG) return lastT;
    let T = TABLES.get(g);
    if (!T) {
      const nV = g.V.length, nE = g.E.length, W = g.V.reduce((a, v) => Math.max(a, v.edges.length, v.adj.length, v.hexes.length), 3);
      const flat = k => { const a = new Int16Array(nV * W).fill(-1); g.V.forEach((v, i) => v[k].forEach((x, j) => { a[i * W + j] = x; })); return a; };
      T = { nV, nE, W, edges: flat('edges'), adj: flat('adj'), hexes: flat('hexes'), ends: Int16Array.from(g.E.flatMap(e => e.v)), used: new Uint8Array(nE), seen: new Uint8Array(nV), queue: new Int16Array(nV) };
      TABLES.set(g, T);
    }
    lastG = g; lastT = T; return T;
  }

  // ------------------------------------------------------------ rng
  function rnd(st) { let a = (st.seed = (st.seed + 0x6d2b79f5) | 0); let t = Math.imul(a ^ (a >>> 15), 1 | a); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }
  function diceRnd(st) { const o = { seed: st.dseed }, r = rnd(o); st.dseed = o.seed; return r; } // same generator, own stream
  function shuffle(st, arr) { for (let i = arr.length - 1; i > 0; i--) { const j = Math.floor(rnd(st) * (i + 1)); [arr[i], arr[j]] = [arr[j], arr[i]]; } return arr; }

  // ------------------------------------------------------------ boards
  // Beginner board (the well-known fixed layout), rows of 3-4-5-4-3, -1 = desert.
  const BEGIN_RES = [4, 2, 0, 3, 1, 2, 1, 3, 0, -1, 0, 4, 0, 4, 3, 2, 1, 3, 2];
  const BEGIN_NUM = [10, 2, 9, 12, 6, 4, 10, 9, 11, 0, 3, 8, 8, 3, 4, 5, 5, 6, 11];
  const BEGIN_PORTS = ['any', 'sheep', 'any', 'any', 'brick', 'wood', 'any', 'wheat', 'ore'];
  const hexAdj = G.hexAdj;
  const red = n => n === 6 || n === 8;

  // size of the biggest group of touching same-resource tiles (deserts never count)
  function maxCluster(Gm, res) {
    const seen = new Array(res.length).fill(false); let best = 0;
    for (let i = 0; i < res.length; i++) {
      if (seen[i] || res[i] < 0) continue;
      let size = 0; const stack = [i]; seen[i] = true;
      while (stack.length) { const h = stack.pop(); size++; Gm.hexAdj[h].forEach(j => { if (!seen[j] && res[j] === res[h]) { seen[j] = true; stack.push(j); } }); }
      best = Math.max(best, size);
    }
    return best;
  }
  // shuffle the tiles; with "spread" (house rule) re-shuffle until no 3+ same-resource tiles touch
  function dealRes(st, Gm, tiles, spread) {
    let res = shuffle(st, tiles.slice());
    for (let tries = 0; spread && tries < 20000 && maxCluster(Gm, res) > 2; tries++) res = shuffle(st, tiles.slice());
    return res;
  }

  function randomBoard(st, spread) {
    const res = dealRes(st, G, [0, 0, 0, 0, 1, 1, 1, 2, 2, 2, 2, 3, 3, 3, 3, 4, 4, 4, -1], spread);
    let nums;
    for (let tries = 0; tries < 500; tries++) { // official advice: the red numbers (6 and 8) never touch
      nums = shuffle(st, [2, 3, 3, 4, 4, 5, 5, 6, 6, 8, 8, 9, 9, 10, 10, 11, 11, 12]);
      const full = []; let k = 0; res.forEach(r => full.push(r < 0 ? 0 : nums[k++]));
      if (!full.some((n, i) => red(n) && hexAdj[i].some(j => red(full[j])))) { nums = full; break; }
      nums = full;
    }
    const ports = shuffle(st, ['any', 'any', 'any', 'any', 'wood', 'brick', 'sheep', 'wheat', 'ore']);
    return { res, nums, ports };
  }

  // Fill tiles one at a time in random order, each taking a random item that clashes with no filled
  // neighbour (and keeps every corner at or under maxDots); start again on a dead end.
  function placeAll(st, Gm, items, holes, clash, maxDots) {
    const n = Gm.HEXES.length;
    for (let tries = 0; tries < 4000; tries++) {
      const out = new Array(n).fill(null), bag = shuffle(st, items.slice());
      holes.forEach(h => { out[h] = 0; });
      const order = shuffle(st, [...Array(n).keys()].filter(h => out[h] === null));
      let ok = true;
      for (const h of order) {
        const pickAt = bag.findIndex(x => !Gm.hexAdj[h].some(j => out[j] !== null && clash(x, out[j])) &&
          (!maxDots || Gm.hexVerts[h].every(v => Gm.V[v].hexes.reduce((a, k) => a + (k === h ? pips(x) : out[k] === null ? 0 : pips(out[k])), 0) <= maxDots)));
        if (pickAt < 0) { ok = false; break; }
        out[h] = bag.splice(pickAt, 1)[0];
      }
      if (ok) return out;
    }
    return null;
  }
  // 5-6 players: 30 tiles (6 wood, 5 brick, 6 sheep, 6 wheat, 5 ore, 2 deserts), 28 numbers, 11 harbours.
  // balanced: same resources never touch, same numbers never touch, 6/8 apart, no corner over 12 dots.
  // spread (balanced already keeps every group at 1): no group of 3+ touching same-resource tiles.
  function bigOrBalancedBoard(st, big, balanced, spread) {
    const Gm = big ? BIG : G;
    const tiles = big ? [6, 5, 6, 6, 5] : [4, 3, 4, 4, 3], deserts = big ? 2 : 1;
    const numbers = big ? [2, 2, 3, 3, 3, 4, 4, 4, 5, 5, 5, 6, 6, 6, 8, 8, 8, 9, 9, 9, 10, 10, 10, 11, 11, 11, 12, 12]
      : [2, 3, 3, 4, 4, 5, 5, 6, 6, 8, 8, 9, 9, 10, 10, 11, 11, 12];
    const all = []; tiles.forEach((c, r) => { for (let i = 0; i < c; i++) all.push(r); });
    let res = null, nums = null;
    for (let round = 0; round < 50 && !nums; round++) {
      if (balanced) {
        const placed = placeAll(st, Gm, all.concat(Array(deserts).fill(-1)), [], (a, b) => a >= 0 && a === b);
        if (!placed) continue;
        res = placed;
      } else res = dealRes(st, Gm, all.concat(Array(deserts).fill(-1)), spread);
      const holes = res.map((r, h) => (r < 0 ? h : -1)).filter(h => h >= 0);
      nums = placeAll(st, Gm, numbers, holes, balanced ? (a, b) => a === b || (red(a) && red(b)) : (a, b) => red(a) && red(b), balanced ? 12 : 0);
    }
    const ports = shuffle(st, big ? ['any', 'any', 'any', 'any', 'any', 'wood', 'brick', 'sheep', 'sheep', 'wheat', 'ore']
      : ['any', 'any', 'any', 'any', 'wood', 'brick', 'sheep', 'wheat', 'ore']);
    return { res, nums, ports };
  }

  // ------------------------------------------------------------ new game
  // seats: [{ name, kind: 'human'|'cpu', level }] (3-6 of them)
  // rules: { board: 'random'|'beginner', vp: 10, friendly: false, balanced: false }; big (5-6 players) is set here
  function dealBase(st, R) {
    return R.big || (R.balanced && R.board !== 'beginner') ? bigOrBalancedBoard(st, !!R.big, !!R.balanced, !!R.spread)
      : R.board === 'beginner' ? { res: BEGIN_RES.slice(), nums: BEGIN_NUM.slice(), ports: BEGIN_PORTS.slice() } : randomBoard(st, !!R.spread);
  }
  function newGame(seats, rules, seed) {
    const st = { v: 1, seed: (seed >>> 0) || 1 };
    const R = Object.assign({ board: 'random', vp: 10, maxTurns: 600 }, rules || {});
    if (!TRADE.includes(R.trade)) delete R.trade; // Standard trading is never written down, so old saves, logs and replays stay as they were
    if (R.x !== undefined) { const on = X.keysOf(R.x); if (on.length) return xNewGame(st, seats, R, on); delete R.x; }
    const n = seats.length;
    if (!(Number.isInteger(R.vp) && R.vp >= 8 && R.vp <= 13)) throw new Error('Play to 8-13 points');
    if (n >= 5) R.big = true; else delete R.big;
    if (R.big) R.maxTurns = Math.max(R.maxTurns, 900);
    // balanced applies to random boards (the beginner board is a fixed layout); 5-6 players are always random
    const Gm = R.big ? BIG : G;
    // rules.layout = a board already dealt (the one shown before Start): used as-is, not kept in rules
    const L = R.layout; delete R.layout;
    // rules.diceSeed = dice from their own stream (st.dseed): the k-th roll is the same whatever anyone does
    // (benchmark deals, js/bench.js). Not kept in rules, hidden from views like the seed.
    const DS = R.diceSeed; delete R.diceSeed;
    const okL = L && Array.isArray(L.res) && Array.isArray(L.nums) && Array.isArray(L.ports) && L.res.length === Gm.HEXES.length && L.nums.length === Gm.HEXES.length && L.ports.length === Gm.portEdges.length;
    const b = okL ? { res: L.res.slice(), nums: L.nums.slice(), ports: L.ports.slice() }
      : dealBase(st, R);
    const deck = baseDeck(R.big);
    shuffle(st, deck);
    // rules.first = the seat that starts (the app picks it at random); snake order from it
    const f = Number.isInteger(R.first) && R.first >= 0 && R.first < n ? R.first : 0;
    const order = []; for (let i = 0; i < n; i++) order.push((f + i) % n); for (let i = n - 1; i >= 0; i--) order.push((f + i) % n);
    fillGame(st, seats, R, n, b, Gm, deck, order);
    if (DS != null) st.dseed = (DS >>> 0) || 1;
    newRec(st);
    return { ...st }; // a fresh copy: JavaScript keeps an object built field by field in a form that is ~10x slower to copy
  }
  function baseDeck(big) { const deck = []; for (const k in DEV) for (let i = 0; i < DEV[k] + (big ? DEV_BIG[k] : 0); i++) deck.push(k); return deck; }
  function fillGame(st, seats, R, n, b, Gm, deck, order) {
    Object.assign(st, {
      rules: R, n,
      players: seats.map((s, i) => ({ name: s.name || COLORS[i].name, kind: s.kind || 'human', level: s.level || 'medium', color: COLORS[i].id,
        res: [0, 0, 0, 0, 0], dev: [], fresh: [], knights: 0, vpCards: 0 })),
      hexRes: b.res, hexNum: b.nums, ports: b.ports.map((type, i) => ({ e: Gm.portEdges[i], type })),
      robber: b.res.indexOf(-1),
      vOwner: new Array(Gm.V.length).fill(-1), vLevel: new Array(Gm.V.length).fill(0), eOwner: new Array(Gm.E.length).fill(-1),
      bank: new Array(5).fill(R.big ? 24 : 19), deck, build: null,
      phase: 'setup', order, step: 0, sub: 'settle', lastV: -1,
      turn: 0, turns: 0, dice: null, devUsed: false, freeRoads: 0, discard: null, robberBack: 'main', offer: null, offers: 0, offered: [],
      longest: { p: -1, len: 0 }, army: { p: -1, size: 0 }, roadLen: new Array(n).fill(0),
      winner: -1, log: [], rolls: [0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0],
    });
  }

  // ------------------------------------------------------------ helpers
  function addUp(a) { let s = 0; for (let i = 0; i < a.length; i++) s += a[i]; return s; }
  const sum = a => (typeof a === 'number' ? a : addUp(a)); // views hold other hands as counts
  function canPay(res, cost) { for (let i = 0; i < cost.length; i++) if (!(res[i] >= cost[i])) return false; return true; }
  function pay(st, p, cost) { const P = st.players[p]; for (let i = 0; i < cost.length; i++) { P.res[i] -= cost[i]; st.bank[i] += cost[i]; } }
  function count(st, p, lvl) { const O = st.vOwner, L = st.vLevel; let a = 0; for (let v = 0; v < O.length; v++) if (O[v] === p && L[v] === lvl) a++; return a; }
  function roadsOf(st, p) { const O = st.eOwner; let a = 0; for (let e = 0; e < O.length; e++) if (O[e] === p) a++; return a; }
  const costOf = (st, p, what) => (st.x ? xs(st).q.cost(st, p, what) : COST[what]);
  const limitOf = (st, p, what) => (st.x ? xs(st).q.limit(st, p, what) : PIECES[what]);
  const roadsLeft = (st, p) => limitOf(st, p, 'road') - roadsOf(st, p);
  const settlesLeft = (st, p) => limitOf(st, p, 'settle') - count(st, p, 1);
  const citiesLeft = (st, p) => limitOf(st, p, 'city') - count(st, p, 2);
  function publicVP(st, p) { return count(st, p, 1) + 2 * count(st, p, 2) + (st.longest.p === p ? 2 : 0) + (st.army.p === p ? 2 : 0) + (st.x ? xPoints(st, p) : 0); }
  function vp(st, p) { return publicVP(st, p) + st.players[p].vpCards; }
  function log(st, e) { e.n = st.logN = (st.logN || 0) + 1; st.log.push(e); if (st.log.length > 40) st.log.splice(0, st.log.length - 40); }

  // ------------------------------------------------------------ game stats (Tim 2026-12-03)
  // st.stats[p] = public counters (nothing a table couldn't see: never which card a steal took).
  // st.hist = one row per finished turn for the time charts: [turn player (-1 = after setup), roll sum (0 = none),
  // then HIST.length numbers per player]. st.histVp = hidden point cards per row (view drops it until game over).
  // All created on first use, so old saves load; null = don't record (computer look-ahead copies set that).
  const HIST = ['vp', 'got', 'hand', 'blk', 'stolen', 'disc', 'road', 'town', 'city', 'kn', 'buy', 'len'];
  const zeros = k => { const a = [0, 0, 0, 0, 0]; while (a.length < k) a.push(0); return a; }; // one count per kind of card in hand
  function newStats(k) {
    return { got: zeros(k), blk: zeros(k), robbed: 0, stole: 0, monoLost: 0, monoGot: 0, yop: 0, disc: 0, discN: 0,
      bank: 0, port: 0, deal: 0, offer: 0, buy: 0, play: { K: 0, R: 0, P: 0, M: 0 }, sev: 0 };
  }
  function stats(st) {
    if (st.stats === null) return null;
    if (!st.stats) {
      st.stats = st.players.map(() => newStats(st.bank.length));
      // spent = cards paid for roads, towns, cities and dev cards (card efficiency). Base game, counted from the start of a
      // game only: a save from before the counter has none and shows no number
      if (!st.x && st.phase === 'setup') st.stats.forEach(s => { s.spent = 0; });
    }
    return st.stats;
  }
  function stat(st, p) { const S = stats(st); return S && S[p]; }
  function payBuild(st, p, what) {
    const cost = costOf(st, p, what); pay(st, p, cost);
    const s = stat(st, p); if (s && s.spent !== undefined) s.spent += addUp(cost);
    spend(st, p, addUp(cost));
  }
  /** Card efficiency (Tim 2026-12-28): cards paid for roads, towns, cities and dev cards / cards from production (dice + the
   *  second town's starting cards = got). Steals, trades, discards and cards left in hand move it; it can pass 1. null = not known.
   *  In an expansion: cards paid for anything built, bought or used, from the record below. */
  function efficiency(g, p) {
    const s = g.stats && g.stats[p], got = s ? addUp(s.got) : 0, spent = s && s.spent !== undefined ? s.spent : s && g.rec ? g.rec.c[p].spent : undefined;
    return got && spent !== undefined ? spent / got : null;
  }

  // ---- the record for the Stats sheet (docs/statistics-plan.md). Everything newer than st.hist is in this one field, made with
  // the game and never later: a game from before it has none, so nothing half counted is ever shown.
  //   k = names of the columns; c = each player's counters; d = one entry per row of st.hist with only what changed since the row
  //   before, [place, value, place, value, ...], place = player x k.length + column; rob = who last moved the robber (-1: nobody);
  //   set = the dice of this roll were chosen, not rolled.
  //   c: spent = cards paid for what was built, bought or used; exp = cards the dice give on average, in 36ths; dice = cards the
  //   dice gave; gave, took = cards in bank and player trades; acc = own offers taken; hurt = cards the others lost to the robber
  //   this player moved (blocked + stolen).
  // Public numbers only, never the kind of a stolen card. Computers never see it (adapter.js seatView), a look-ahead never writes it.
  const COUNTED = ['spent', 'exp', 'dice', 'gave', 'took', 'acc', 'hurt'], KEPT = ['bank', 'port', 'deal', 'offer'], WAYS = [0, 0, 1, 2, 3, 4, 5, 6, 5, 4, 3, 2, 1];
  function newRec(st) {
    const kind = zeros(st.bank.length), k = COUNTED.concat(KEPT, kind.map((_, r) => 'got' + r), kind.map((_, r) => 'dot' + r));
    st.rec = { k, c: st.players.map(() => { const o = {}; COUNTED.forEach(n => { o[n] = 0; }); return o; }), rob: -1, set: 0, d: [] };
  }
  const recOf = st => (st.stats === null ? null : st.rec || null);
  /** Player p paid n cards for something built, bought or used (payFor does this by itself). */
  function spend(st, p, n) { const R = recOf(st); if (R) R.c[p].spent += n; }
  /** Probability dots of every player per kind of card: a city counts twice, the robber's tile counts too. */
  function dots(st) { return (st.x ? xs(st).q : BASE).dots(st, WAYS, true); }
  function dots0(st, W, all) {
    const out = st.players.map(() => zeros(st.bank.length)), q = st.x ? xs(st).q : BASE, HV = geo(st).hexVerts;
    for (let h = 0; h < st.hexNum.length; h++) {
      let w = 0; for (let t = 2; t <= 12; t++) if (W[t] && q.hits(st, h, t)) w += W[t];
      if (!w || (!all && q.blocked(st, h))) continue;
      for (const v of HV[h]) { const o = st.vOwner[v]; if (o >= 0 && st.players[o].kind !== 'none') q.yields(st, h, v).forEach((c, r) => { out[o][r] += c * w; }); }
    }
    return out;
  }
  // the dice were rolled and are about to pay: what each player gets on average from a roll like this
  function expectRoll(st) {
    const R = recOf(st); if (!R || R.set) return;
    const q = st.x ? xs(st).q : BASE, W = q.ways(st), all = addUp(W);
    q.dots(st, W, false).forEach((a, p) => { const c = R.c[p]; c.exp = Math.round((c.exp + addUp(a) * 36 / all) * 100) / 100; }); // whole numbers, unless some totals can't come up
  }
  function snapRec(st, S) {
    const R = recOf(st); if (!R) return;
    const was = [], out = [], D = dots(st), n = R.k.length;
    for (const e of R.d) for (let i = 0; i < e.length; i += 2) was[e[i]] = e[i + 1];
    R.c.forEach((c, p) => COUNTED.map(k => c[k]).concat(KEPT.map(k => S[p][k]), S[p].got, D[p]).forEach((v, j) => { if (v !== (was[p * n + j] || 0)) out.push(p * n + j, v); }));
    R.d.push(out);
  }
  function snap(st, p) {
    const S = stats(st); if (!S) return;
    if (!st.hist) { st.hist = []; st.histVp = []; }
    const row = [p, st.dice ? st.dice[0] + st.dice[1] : 0];
    st.players.forEach((P, i) => {
      const s = S[i];
      row.push(publicVP(st, i), sum(s.got), sum(P.res), sum(s.blk), s.robbed + s.monoLost, s.disc,
        st.eOwner.filter(o => o === i).length, count(st, i, 1), count(st, i, 2), P.knights, s.buy, (st.roadLen || [])[i] || 0);
    });
    st.hist.push(row); st.histVp.push(st.players.map(P => P.vpCards)); snapRec(st, S);
  }
  function farEnough(st, v) { return st.x ? xs(st).q.free(st, v) : farEnough0(st, v); }
  function farEnough0(st, v) {
    const O = st.vOwner; if (!(O[v] < 0)) return false;
    const adj = geo(st).V[v].adj; for (let i = 0; i < adj.length; i++) if (!(O[adj[i]] < 0)) return false;
    return true;
  }
  function portsOf(st, p) {
    const out = new Set();
    const E = geo(st).E, O = st.vOwner;
    for (const pt of st.ports) { const ends = E[pt.e].v; if (O[ends[0]] === p || O[ends[1]] === p) out.add(pt.type); }
    return out;
  }
  function rate(st, p, r) { return st.x ? xs(st).q.rate(st, p, r) : rate0(st, p, r); }
  function rate0(st, p, r) {
    const E = geo(st).E, O = st.vOwner; let k = 4;
    for (const pt of st.ports) { const ends = E[pt.e].v; if (O[ends[0]] === p || O[ends[1]] === p) { if (pt.type === RES[r]) return 2; if (pt.type === 'any') k = 3; } }
    return k;
  }
  // a road may go on edge e if it's empty and touches p's building, or p's road through a vertex nobody else holds
  function roadOk(st, p, e) { return st.x ? xs(st).q.road(st, p, e) : roadOk0(st, p, e); }
  function roadOk0(st, p, e) {
    if (st.eOwner[e] >= 0) return false;
    const T = tables(geo(st)), W = T.W, O = st.vOwner, R = st.eOwner;
    for (let i = 2 * e; i < 2 * e + 2; i++) {
      const v = T.ends[i], o = O[v];
      if (o === p) return true;
      if (o < 0) for (let j = v * W; j < v * W + W; j++) { const f = T.edges[j]; if (f >= 0 && f !== e && R[f] === p) return true; }
    }
    return false;
  }
  function settleOk(st, p, v) { return st.x ? xs(st).q.town(st, p, v) : settleOk0(st, p, v); }
  function settleOk0(st, p, v) {
    if (!farEnough(st, v)) return false;
    const edges = geo(st).V[v].edges; for (let i = 0; i < edges.length; i++) if (st.eOwner[edges[i]] === p) return true;
    return false;
  }
  function legalRoads(st, p) { const out = []; const n = geo(st).E.length; for (let e = 0; e < n; e++) if (roadOk(st, p, e)) out.push(e); return out; }
  function legalSettles(st, p) { const out = []; const n = geo(st).V.length; for (let v = 0; v < n; v++) if (settleOk(st, p, v)) out.push(v); return out; }
  const cityOk0 = (st, p, v) => st.vOwner[v] === p && st.vLevel[v] === 1;
  const cityOk = (st, p, v) => (st.x ? xs(st).q.city(st, p, v) : cityOk0(st, p, v));
  function setupSpots(st) { return st.x ? xs(st).q.setupSpots(st, st.order[st.step]) : setupSpots0(st); }
  function setupSpots0(st) { const out = []; const n = geo(st).V.length; for (let v = 0; v < n; v++) if (farEnough(st, v)) out.push(v); return out; }
  function playable(st, p, k) { const P = st.players[p]; return P.dev.filter(c => c === k).length - P.fresh.filter(c => c === k).length; }

  // longest continuous road for p (roads are cut by other players' buildings)
  function longestRoad(st, p) {
    if (st.x) return xLongest(st, p);
    const T = tables(geo(st)), R = st.eOwner, ends = T.ends, seen = T.seen;
    let mine = 0; for (let e = 0; e < R.length; e++) if (R[e] === p) mine++;
    if (!mine) return 0;
    let best = 0; T.used.fill(0); seen.fill(0);
    for (let e = 0; e < R.length && best < mine; e++) {
      if (R[e] !== p) continue;
      for (let i = 2 * e; i < 2 * e + 2; i++) { const v = ends[i]; if (!seen[v]) { seen[v] = 1; best = walk(T, st.vOwner, R, p, v, 0, best); } }
    }
    return best;
  }
  // every way on from corner v over p's roads not used yet (T.used); returns the longest length seen
  function walk(T, O, R, p, v, len, best) {
    if (len > best) best = len;
    if (len > 0 && O[v] >= 0 && O[v] !== p) return best;
    const { edges, ends, used, W } = T;
    for (let j = v * W; j < v * W + W; j++) {
      const e = edges[j];
      if (e < 0 || used[e] || R[e] !== p) continue;
      used[e] = 1; best = walk(T, O, R, p, ends[2 * e] === v ? ends[2 * e + 1] : ends[2 * e], len + 1, best); used[e] = 0;
    }
    return best;
  }
  function updateLongest(st) {
    const L = st.players.map((_, p) => longestRoad(st, p)); st.roadLen = L;
    const h = st.longest.p;
    const max = Math.max(...L);
    if (h >= 0 && L[h] >= 5 && L[h] === max) { st.longest.len = L[h]; return; } // holder keeps it on a tie
    const top = L.map((l, i) => i).filter(i => L[i] === max);
    const prev = h;
    if (max >= 5 && top.length === 1) st.longest = { p: top[0], len: max };
    else st.longest = { p: -1, len: 0 }; // holder broken and a tie (or nobody at 5): set aside
    if (st.longest.p !== prev) log(st, { k: 'longest', p: st.longest.p, from: prev, len: st.longest.len });
  }
  function checkWin(st) {
    if (st.phase === 'over') return;
    const p = st.turn;
    if (st.x ? xs(st).q.wins(st, p) : vp(st, p) >= st.rules.vp) { st.winner = p; st.phase = 'over'; log(st, { k: 'win', p }); snap(st, p); if (st.x) emit(st, 'won', p); }
  }

  function produce(st, roll) {
    if (st.x) return payOut(st, xWant(st, roll));
    const want = st.players.map(() => [0, 0, 0, 0, 0]);
    st.hexNum.forEach((num, h) => {
      if (num !== roll) return;
      const r = st.hexRes[h], S = h === st.robber ? stats(st) : null;
      if (h === st.robber) { // the robber's tile pays nothing: count what each player lost to it
        if (S) for (const v of geo(st).hexVerts[h]) if (st.vOwner[v] >= 0) { S[st.vOwner[v]].blk[r] += st.vLevel[v]; hurt(st, st.vOwner[v], st.vLevel[v]); }
        return;
      }
      for (const v of geo(st).hexVerts[h]) if (st.vOwner[v] >= 0) want[st.vOwner[v]][r] += st.vLevel[v];
    });
    return payOut(st, want);
  }
  function payOut(st, want) {
    const K = st.bank.length, got = st.players.map(() => zeros(K));
    for (let r = 0; r < K; r++) {
      const total = want.reduce((a, w) => a + w[r], 0), who = want.filter(w => w[r] > 0).length;
      if (!total) continue;
      if (total <= st.bank[r]) want.forEach((w, p) => { got[p][r] = w[r]; });
      else if (who === 1) want.forEach((w, p) => { if (w[r]) got[p][r] = st.bank[r]; }); // short bank, one taker: gets what's left
      // short bank, several takers: nobody gets that resource
    }
    got.forEach((g, p) => g.forEach((c, r) => { st.players[p].res[r] += c; st.bank[r] -= c; }));
    const S = stats(st); if (S) got.forEach((g, p) => g.forEach((c, r) => { S[p].got[r] += c; }));
    const R = recOf(st); if (R && !R.set) got.forEach((g, p) => { R.c[p].dice += addUp(g); });
    return got;
  }
  // the robber cost player o n cards: counted for whoever put it there, not for a player blocking their own towns
  function hurt(st, o, n) { const R = recOf(st); if (R && R.rob >= 0 && R.rob !== o) R.c[R.rob].hurt += n; }
  function robbedBy(st, p, got) { const R = recOf(st); if (R) { R.rob = p; if (got >= 0) R.c[p].hurt++; } }

  // ------------------------------------------------------------ who acts
  function actors(st) { return st.x ? xs(st).q.actors(st) : actors0(st); }
  function actors0(st) {
    if (st.phase === 'over') return [];
    if (st.phase === 'setup') return [st.order[st.step]];
    if (st.phase === 'discard') return Object.keys(st.discard).map(Number).sort((a, b) => a - b);
    if (st.phase === 'trade' && st.offer && st.offer.stage === 'ask') return st.offer.resp.map((r, i) => (r === null ? i : -1)).filter(i => i >= 0);
    if (st.phase === 'build') return [st.build.queue[0]];
    return [st.turn];
  }

  // ------------------------------------------------------------ 5-6 players: special build phase
  // After each turn, every other player in order may build (roads, towns, cities, cards) but not
  // trade or play cards. Players who can't afford anything they could place are skipped.
  function canBuildAny(st, q) {
    if (st.x) { const keep = st.phase; st.phase = 'build'; const ok = legal(st, q).some(m => m.t !== 'end'); st.phase = keep; return ok; }
    const R = st.players[q].res;
    if (canPay(R, costOf(st, q, 'dev')) && st.deck.length) return true;
    if (canPay(R, costOf(st, q, 'city')) && citiesLeft(st, q) && st.vOwner.some((o, v) => o === q && st.vLevel[v] === 1)) return true;
    if (canPay(R, costOf(st, q, 'settle')) && settlesLeft(st, q) && legalSettles(st, q).length) return true;
    return canPay(R, costOf(st, q, 'road')) && roadsLeft(st, q) > 0 && legalRoads(st, q).length > 0;
  }
  function advanceBuild(st) {
    const Q = st.build.queue;
    while (Q.length && !canBuildAny(st, Q[0])) Q.shift();
    if (Q.length) { st.phase = 'build'; return; }
    st.build = null; nextTurn(st);
  }
  function endTurn(st, p) {
    log(st, { k: 'end', p });
    if (st.x) { emit(st, 'turnEnd', p); if (st.phase !== 'over') st.phase = 'x.turn'; return; } // goes on in xSettle, once every question is answered
    if (st.rules.big) startBuild(st); else nextTurn(st);
  }
  function startBuild(st) {
    const queue = []; for (let i = 1; i < st.n; i++) queue.push((st.turn + i) % st.n);
    st.build = { queue: st.x ? queue.filter(q => st.players[q].kind !== 'none') : queue }; advanceBuild(st);
  }
  function nextTurn(st) {
    snap(st, st.turn);
    st.turn = st.x ? xNextSeat(st) : (st.turn + 1) % st.n; st.turns++; st.phase = 'roll'; st.devUsed = false; st.offers = 0; st.offered = [];
    st.players.forEach(Q => { Q.fresh = []; }); st.dice = null;
    if (st.turns >= st.rules.maxTurns) { // safety valve for endless games: most points wins
      let best = 0; for (let i = 1; i < st.n; i++) if (vp(st, i) > vp(st, best) && st.players[i].kind !== 'none') best = i;
      st.winner = best; st.phase = 'over'; log(st, { k: 'win', p: best, timeout: 1 });
      if (st.x) emit(st, 'won', best);
    } else if (st.x) emit(st, 'turnStart', st.turn);
  }

  // ------------------------------------------------------------ apply
  function fail(msg) { throw new Error(msg); }
  const offerKey = (give, get, gx, wx) => give.join(',') + '>' + get.join(',') + (gx || wx ? JSON.stringify([gx, wx]) : ''); // same cards both ways = same offer
  const isHand = (a, st) => Array.isArray(a) && a.length === st.bank.length && a.every(x => Number.isInteger(x) && x >= 0);

  function apply(st, seat, a) {
    if (!a || typeof a !== 'object') fail('No move');
    return st.x ? xApply(st, seat, a) : apply0(st, seat, a);
  }
  function apply0(st, seat, a) {
    if (!actors(st).includes(seat)) fail('Not your turn');
    const P = st.players[seat];
    switch (st.phase) {
      case 'setup': return setupMove(st, seat, a);
      case 'discard': {
        if (a.t !== 'discard' || !isHand(a.cards, st)) fail('Discard cards');
        if (sum(a.cards) !== st.discard[seat]) fail('Discard exactly ' + st.discard[seat]);
        if (!canPay(P.res, a.cards)) fail('You don\'t have those');
        pay(st, seat, a.cards); delete st.discard[seat];
        log(st, { k: 'discard', p: seat, c: sum(a.cards) });
        { const s = stat(st, seat); if (s) { s.disc += sum(a.cards); s.discN++; } }
        if (!Object.keys(st.discard).length) { st.discard = null; toRobber(st); }
        return st;
      }
      case 'robber': return robberMove(st, seat, a);
      case 'roads': {
        if (a.t === 'road') {
          if (!roadOk(st, seat, a.e)) fail('Can\'t build there');
          st.eOwner[a.e] = seat; st.freeRoads--; log(st, { k: 'road', p: seat, e: a.e, free: 1 });
          updateLongest(st); if (st.x) emit(st, 'built', seat, 'road', a.e);
        } else if (a.t !== 'stop') fail('Place your free roads');
        if (a.t === 'stop' || st.freeRoads <= 0 || !roadsOpen(st, seat)) { st.freeRoads = 0; st.phase = st.roadsBack || 'main'; }
        checkWin(st); return st;
      }
      case 'trade': return tradeMove(st, seat, a);
      case 'roll':
        if (a.t === 'play') return playDev(st, seat, a); // any card may be played before the roll
        if (a.t !== 'roll') fail('Roll the dice first');
        return roll(st);
      case 'main': return mainMove(st, seat, a);
      case 'build':
        if (!['road', 'settle', 'city', 'buy', 'end'].includes(a.t)) fail('Extra build: build or pass only');
        return mainMove(st, seat, a);
    }
    fail('Game over');
  }

  function setupMove(st, p, a) {
    if (st.sub === 'settle') {
      if (a.t !== 'settle' || !(a.v >= 0 && a.v < geo(st).V.length) || !farEnough(st, a.v) || (st.x && !setupSpots(st).includes(a.v))) fail('Pick an open corner (not next to a town)');
      st.vOwner[a.v] = p; st.vLevel[a.v] = 1; st.lastV = a.v; st.sub = 'road';
      const second = st.x ? xs(st).q.setupPays(st, p, st.step) : st.step >= st.n, gain = zeros(st.bank.length);
      if (second) geo(st).V[a.v].hexes.forEach(h => { const r = st.hexRes[h]; if (r >= 0 && st.bank[r] > 0) { st.players[p].res[r]++; st.bank[r]--; gain[r]++; } });
      log(st, { k: 'settle', p, v: a.v, setup: 1, gain: second ? gain : null });
      { const s = stat(st, p); if (s) gain.forEach((c, r) => { s.got[r] += c; }); }
      if (st.x) { emit(st, 'placed', p, a.v, st.step); emit(st, 'built', p, 'settle', a.v); }
      return st;
    }
    if (a.t !== 'road' || !(a.e >= 0 && a.e < geo(st).E.length) || st.eOwner[a.e] >= 0 || !geo(st).E[a.e].v.includes(st.lastV) || (st.x && !roadOk(st, p, a.e))) fail('Put the road next to your new town');
    st.eOwner[a.e] = p; st.sub = 'settle'; st.lastV = -1; st.step++;
    log(st, { k: 'road', p, e: a.e, setup: 1 });
    if (st.x) emit(st, 'built', p, 'road', a.e);
    if (st.x) { if (st.step >= st.order.length) st.phase = 'x.start'; return st; }
    if (st.step >= st.order.length) { st.phase = 'roll'; st.turn = st.order[0]; updateLongest(st); snap(st, -1); }
    return st;
  }

  function roll(st) {
    checkWin(st); if (st.phase === 'over') return st; // points gained on another's turn win now
    if (st.x) return xRoll(st);
    const die = st.dseed != null ? diceRnd : rnd;
    const d =[1 + Math.floor(die(st) * 6), 1 + Math.floor(die(st) * 6)], t = d[0] + d[1];
    st.dice = d; st.rolls[t]++; expectRoll(st);
    if (t === 7) {
      { const s = stat(st, st.turn); if (s) s.sev++; }
      log(st, { k: 'roll', p: st.turn, d, gain: null });
      seven(st);
      return st;
    }
    const gain = produce(st, t);
    log(st, { k: 'roll', p: st.turn, d, gain });
    st.phase = 'main';
    return st;
  }

  // a 7: hands over the limit give back half, then the robber
  function seven(st) {
    const dis = {};
    st.players.forEach((P, i) => { const c = sum(P.res); if (c > (st.x ? xs(st).q.handLimit(st, i) : 7)) dis[i] = Math.floor(c / 2); });
    st.robberBack = 'main';
    if (Object.keys(dis).length) { st.discard = dis; st.phase = 'discard'; } else toRobber(st);
  }
  function toRobber(st) { if (!st.x) { st.phase = 'robber'; return; } st.phase = st.robberBack; xs(st).q.robber(st); }

  // victims you may rob at hex h: other players with a building there and at least one card
  function victims(st, p, h) { return st.x ? xs(st).q.victims(st, p, h) : victims0(st, p, h); }
  function victims0(st, p, h) {
    const s = new Set();
    for (const v of geo(st).hexVerts[h]) { const o = st.vOwner[v]; if (o >= 0 && o !== p && sum(st.players[o].res) > 0 && st.players[o].kind !== 'none') s.add(o); }
    return [...s].sort((a, b) => a - b);
  }
  // tiles the robber may move to. Friendly robber: not a tile touching another player on 2 points
  // or fewer (shown points), unless that rules out every tile.
  function robberHexes(st, p) { return st.x ? xs(st).q.robberTo(st, p) : robberHexes0(st, p); }
  function robberHexes0(st, p) {
    const n = geo(st).HEXES.length, all = [];
    for (let h = 0; h < n; h++) if (h !== st.robber && (!st.x || isLand(st, h))) all.push(h);
    if (!st.rules.friendly) return all;
    const ok = all.filter(h => !geo(st).hexVerts[h].some(v => { const o = st.vOwner[v]; return o >= 0 && o !== p && publicVP(st, o) <= 2; }));
    return ok.length ? ok : all;
  }
  function robberMove(st, p, a) {
    if (a.t !== 'robber' || !(a.h >= 0 && a.h < geo(st).HEXES.length) || a.h === st.robber) fail('Move the robber to another tile');
    if (!robberHexes(st, p).includes(a.h)) fail('Friendly robber: not next to a player on 2 points');
    const vs = victims(st, p, a.h);
    let from = -1;
    if (vs.length) { if (!vs.includes(a.from)) fail('Pick who to rob'); from = a.from; }
    st.robber = a.h;
    const got = from >= 0 ? steal(st, from, p) : -1; robbedBy(st, p, got);
    log(st, { k: 'robber', p, h: a.h, from, r: got });
    st.phase = st.robberBack;
    if (st.x) emit(st, 'robbed', p, a.h, from);
    checkWin(st);
    return st;
  }

  // a random card from one hand to another; returns its kind
  function steal(st, from, to) {
    const R = st.players[from].res, tot = sum(R); let got = -1, k = Math.floor(rnd(st) * tot);
    for (let r = 0; r < R.length; r++) { if (k < R[r]) { got = r; break; } k -= R[r]; }
    if (got < 0) return -1;
    R[got]--; st.players[to].res[got]++;
    const S = stats(st); if (S) { S[from].robbed++; S[to].stole++; }
    return got;
  }

  // is there a place for a free road (or for an expansion's piece that may take its place)?
  function roadsOpen(st, p) {
    if (roadsLeft(st, p) && legalRoads(st, p).length) return true;
    if (!st.x) return false;
    const keep = st.phase; st.phase = 'roads'; const ok = xMoves(st, p).length > 0; st.phase = keep; return ok;
  }
  /** After an expansion's own piece was placed in phase 'roads' in place of a free road. */
  function freeRoadUsed(st, p) { if (--st.freeRoads <= 0 || !roadsOpen(st, p)) { st.freeRoads = 0; st.phase = st.roadsBack || 'main'; } }

  function playDev(st, p, a) {
    const P = st.players[p];
    if (st.devUsed) fail('One development card per turn');
    const own = st.x ? xCard(st, a.card) : null;
    if ((!own && !['K', 'R', 'P', 'M'].includes(a.card)) || playable(st, p, a.card) < 1 || (own && own.ok && !own.ok(st, p))) fail('You can\'t play that card now');
    P.dev.splice(P.dev.indexOf(a.card), 1); st.devUsed = true;
    if (own) { log(st, { k: 'play', p, card: a.card }); own.play(st, p, a); return st; }
    const S = stats(st); if (S) S[p].play[a.card]++;
    if (a.card === 'K') {
      P.knights++;
      if (P.knights >= 3 && P.knights > st.army.size && st.army.p !== p) { const from = st.army.p; st.army = { p, size: P.knights }; log(st, { k: 'army', p, from }); }
      else if (st.army.p === p) st.army.size = P.knights;
      st.robberBack = st.phase === 'roll' ? 'roll' : 'main'; toRobber(st);
      log(st, { k: 'play', p, card: 'K' });
    } else if (a.card === 'R') {
      st.freeRoads = st.x ? 2 : Math.min(2, roadsLeft(st, p));
      log(st, { k: 'play', p, card: 'R' });
      st.roadsBack = st.phase === 'roll' ? 'roll' : 'main';
      if (st.freeRoads > 0 && roadsOpen(st, p)) st.phase = 'roads'; else st.freeRoads = 0;
    } else if (a.card === 'P') {
      const want = [a.r1, a.r2];
      if (!want.every(r => r >= 0 && r < 5)) fail('Pick two resources');
      const need = [0, 0, 0, 0, 0]; want.forEach(r => need[r]++);
      if (!need.every((c, r) => st.bank[r] >= c)) fail('The bank is out of that');
      want.forEach(r => { P.res[r]++; st.bank[r]--; });
      if (S) S[p].yop += 2;
      log(st, { k: 'play', p, card: 'P', got: want });
    } else {
      const r = a.r1; if (!(r >= 0 && r < 5)) fail('Pick a resource');
      let n = 0; st.players.forEach((Q, i) => { if (i !== p) { n += Q.res[r]; if (S) S[i].monoLost += Q.res[r]; Q.res[r] = 0; } });
      if (S) S[p].monoGot += n;
      P.res[r] += n;
      log(st, { k: 'play', p, card: 'M', r, c: n }); // c = cards taken (log() owns e.n)
    }
    checkWin(st);
    return st;
  }

  // House rule "Trading" (rules.trade). Not there = Standard: three exact offers a turn, answered yes or no.
  //   'none' = no trades between players (the bank and harbours as always)
  //   'ask'  = Ask or offer: three trade actions a turn, each an exact offer or an ask. An ask names only the cards wanted
  //            ({ t: 'ask', get }); whoever can give them answers once with the cards they want back ({ t: 'answer', want }) or
  //            passes, and the asker picks one of the answers or none. The same ask can't be made twice in a turn.
  //   'open' = Open table: the same without a limit, but no offer or ask twice in a turn.
  // Log: { k: 'ask', p, get }, { k: 'answer', p, with: asker, give, get } per price named (cards as the one answering sees them),
  // then the same { k: 'deal', p, with, give, get } as any trade, or { k: 'nodeal', p, ask: 1 }.
  // An ask is st.offer with ask: 1, nothing in give, and each seat's price in want. A seat that can't give the cards is a plain
  // "no" like a pass. Whether the asker can pay an answer is checked at the pick, so nobody else learns that it can't.
  const TRADE = ['none', 'ask', 'open'];
  const asking = st => st.rules.trade === 'ask' || st.rules.trade === 'open';
  /** Offers and asks the player on turn has left (Infinity at an open table). */
  const offersLeft = st => (st.rules.trade === 'none' ? 0 : st.rules.trade === 'open' ? Infinity : Math.max(0, 3 - (st.offers || 0)));
  function tradeCheck(st, key, isAsk) {
    if (st.rules.trade === 'none') fail('No trades between players in this game');
    if (isAsk && !asking(st)) fail('No asking in this game');
    if ((isAsk || st.rules.trade === 'open') && (st.offered || []).includes(key)) fail('You already tried that this turn');
    if (st.offers >= 3 && st.rules.trade !== 'open') fail(asking(st) ? 'Three offers or asks a turn' : 'Three offers a turn');
  }
  function askMove(st, p, a) {
    if (!asking(st)) tradeCheck(st, '', true);
    if (!isHand(a.get, st) || !sum(a.get)) fail('Pick the cards you want');
    const give = zeros(st.bank.length), key = offerKey(give, a.get);
    tradeCheck(st, key, true);
    { const s = stat(st, p); if (s) s.offer++; }
    st.offers++; (st.offered || (st.offered = [])).push(key);
    st.offer = { from: p, give, get: a.get.slice(), resp: st.players.map((Q, i) => (i !== p && Q.kind !== 'none' && canPay(Q.res, a.get) ? null : false)), stage: 'ask', ask: 1, want: st.players.map(() => null) };
    st.phase = 'trade';
    log(st, { k: 'ask', p, get: a.get.slice() });
    if (st.offer.resp.every(r => r !== null)) settleAsk(st);
    return st;
  }

  // expansions: goods that are not cards (gold, coins) in an offer: gx = given, wx = wanted, { '<key>.<name>': count }
  const goodsOf = (st, x) => { const o = {}; if (st.x && x && typeof x === 'object') for (const k of Object.keys(x)) { if (!x[k]) continue; const q = part(st, 'goods', k); if (!q || (q.on && !q.on(st)) || !Number.isInteger(x[k]) || x[k] < 0) fail('Pick what to give and get'); o[k] = x[k]; } return Object.keys(o).length ? o : null; };
  const hasGoods = (st, p, x) => !x || Object.keys(x).every(k => part(st, 'goods', k).have(st, p) >= x[k]);
  const canGive = (st, p, cards, x) => canPay(st.players[p].res, cards) && hasGoods(st, p, x);
  function xOffer(st, p, a) {
    const P = st.players[p], gx = goodsOf(st, a.gx), wx = goodsOf(st, a.wx);
    if (!isHand(a.give, st) || !isHand(a.get, st) || !(sum(a.give) || gx) || !(sum(a.get) || wx)) fail('Pick cards to give and get');
    if (a.give.some((c, r) => c && a.get[r]) || (gx && wx && Object.keys(gx).some(k => wx[k]))) fail('Don\'t ask for what you give');
    if (!canGive(st, p, a.give, gx)) fail('You don\'t have those');
    tradeCheck(st, offerKey(a.give, a.get, gx, wx));
    { const s = stat(st, p); if (s) s.offer++; }
    st.offers++; (st.offered || (st.offered = [])).push(offerKey(a.give, a.get, gx, wx));
    const resp = st.players.map((Q, i) => (i !== p && Q.kind !== 'none' && canGive(st, i, a.get, wx) ? null : false)), more = Object.assign({}, gx ? { gx } : null, wx ? { wx } : null);
    st.offer = Object.assign({ from: p, give: a.give.slice(), get: a.get.slice(), resp, stage: 'ask' }, copy(more));
    st.phase = 'trade';
    log(st, Object.assign({ k: 'offer', p, give: a.give.slice(), get: a.get.slice() }, copy(more)));
    if (resp.every(r => r !== null)) settleAsk(st);
    return st;
  }

  function mainMove(st, p, a) {
    const P = st.players[p];
    switch (a.t) {
      case 'road':
        if (!roadsLeft(st, p)) fail('No roads left');
        if (!canPay(P.res, costOf(st, p, 'road'))) fail('Need wood + brick');
        if (!(a.e >= 0 && a.e < geo(st).E.length) || !roadOk(st, p, a.e)) fail('Roads must join your roads or towns');
        payBuild(st, p, 'road'); st.eOwner[a.e] = p; log(st, { k: 'road', p, e: a.e });
        updateLongest(st); if (st.x) emit(st, 'built', p, 'road', a.e); break;
      case 'settle':
        if (!settlesLeft(st, p)) fail('No settlements left');
        if (!canPay(P.res, costOf(st, p, 'settle'))) fail('Need wood, brick, sheep, wheat');
        if (!(a.v >= 0 && a.v < geo(st).V.length) || !settleOk(st, p, a.v)) fail('Needs your road and no town next door');
        payBuild(st, p, 'settle'); st.vOwner[a.v] = p; st.vLevel[a.v] = 1; log(st, { k: 'settle', p, v: a.v });
        updateLongest(st); if (st.x) emit(st, 'built', p, 'settle', a.v); break;
      case 'city':
        if (!citiesLeft(st, p)) fail('No cities left');
        if (!canPay(P.res, costOf(st, p, 'city'))) fail('Need 2 wheat + 3 ore');
        if (!(a.v >= 0) || !cityOk(st, p, a.v)) fail('Upgrade one of your settlements');
        payBuild(st, p, 'city'); st.vLevel[a.v] = 2; log(st, { k: 'city', p, v: a.v }); if (st.x) emit(st, 'built', p, 'city', a.v); break;
      case 'buy': {
        if (!st.deck.length) fail('No development cards left');
        if (!canPay(P.res, costOf(st, p, 'dev'))) fail('Need sheep, wheat, ore');
        payBuild(st, p, 'dev'); const c = st.deck.pop(); P.dev.push(c); P.fresh.push(c);
        if (c === 'V') P.vpCards++;
        { const s = stat(st, p); if (s) s.buy++; }
        log(st, { k: 'buy', p }); break;
      }
      case 'play': return playDev(st, p, a);
      case 'bank': {
        const g = a.give, w = a.get, K = st.bank.length;
        if (!(g >= 0 && g < K && w >= 0 && w < K) || g === w) fail('Pick what to give and get');
        const k = rate(st, p, g);
        if (P.res[g] < k) fail('Need ' + k + ' ' + kinds(st)[g]);
        if (st.bank[w] < 1) fail('The bank is out of ' + kinds(st)[w]);
        P.res[g] -= k; st.bank[g] += k; P.res[w]++; st.bank[w]--;
        { const s = stat(st, p); if (s) { if (k < 4) s.port++; else s.bank++; } traded(st, p, k, 1); }
        log(st, { k: 'bank', p, give: g, c: k, get: w }); break;
      }
      case 'offer': {
        if (st.x) return xOffer(st, p, a);
        if (!isHand(a.give, st) || !isHand(a.get, st) || !sum(a.give) || !sum(a.get)) fail('Pick cards to give and get');
        if (a.give.some((c, r) => c && a.get[r])) fail('Don\'t ask for what you give');
        if (!canPay(P.res, a.give)) fail('You don\'t have those');
        tradeCheck(st, offerKey(a.give, a.get));
        { const s = stat(st, p); if (s) s.offer++; }
        st.offers++; (st.offered || (st.offered = [])).push(offerKey(a.give, a.get)); // this turn's offers, so computers don't repeat one
        const resp = st.players.map((Q, i) => (i === p ? false : canPay(Q.res, a.get) ? null : false));
        st.offer = { from: p, give: a.give.slice(), get: a.get.slice(), resp, stage: 'ask' };
        st.phase = 'trade';
        log(st, { k: 'offer', p, give: a.give.slice(), get: a.get.slice() });
        if (resp.every(r => r !== null)) settleAsk(st);
        return st;
      }
      case 'ask': return askMove(st, p, a);
      case 'end':
        if (st.phase === 'build') { log(st, { k: 'pass', p }); st.build.queue.shift(); advanceBuild(st); return st; }
        endTurn(st, p);
        return st;
      default: fail('Not a move');
    }
    if (st.phase === 'build') { // points built here count when your own turn comes
      if (!canBuildAny(st, p)) { st.build.queue.shift(); advanceBuild(st); }
      return st;
    }
    checkWin(st);
    return st;
  }

  function traded(st, p, gave, took) { const R = recOf(st); if (R) { R.c[p].gave += gave; R.c[p].took += took; } }
  function settleAsk(st) {
    const o = st.offer;
    if (o.ask) o.want.forEach((w, q) => { if (w) log(st, { k: 'answer', p: q, with: o.from, give: o.get.slice(), get: w.slice() }); }); // the prices named, once everyone has answered (a pass is not written: it could be a "can't")
    if (o.resp.some(r => r === true)) o.stage = 'pick';
    else { log(st, Object.assign({ k: 'nodeal', p: o.from }, o.ask ? { ask: 1 } : null)); st.offer = null; st.phase = 'main'; }
  }
  function tradeMove(st, seat, a) {
    const o = st.offer;
    if (o.stage === 'ask') {
      if (a.t !== 'answer') fail('Accept or decline');
      if (o.ask) { // the price: cards the asker is to give back, or a pass
        if (a.want) {
          if (!isHand(a.want, st) || !sum(a.want)) fail('Pick what you want for it');
          if (a.want.some((c, r) => c && o.get[r])) fail('Don\'t ask for what you give');
          if (!canPay(st.players[seat].res, o.get)) fail('You don\'t have those');
          o.want[seat] = a.want.slice();
        } else if (a.yes) fail('Pick what you want for it');
        o.resp[seat] = !!a.want;
      } else o.resp[seat] = !!a.yes && canPay(st.players[seat].res, o.get) && (!o.wx || hasGoods(st, seat, o.wx));
      if (o.resp.every(r => r !== null)) settleAsk(st);
      return st;
    }
    if (a.t === 'cancel') { log(st, Object.assign({ k: 'nodeal', p: o.from }, o.ask ? { ask: 1 } : null)); st.offer = null; st.phase = 'main'; return st; }
    if (a.t !== 'deal' || o.resp[a.with] !== true) fail('Pick who to trade with');
    const A = st.players[o.from], B = st.players[a.with];
    if (o.ask) { if (!canPay(A.res, o.want[a.with])) fail('You don\'t have those'); if (canPay(B.res, o.get)) o.give = o.want[a.with]; } // the answer's terms
    if (!canPay(A.res, o.give) || !canPay(B.res, o.get) || !hasGoods(st, o.from, o.gx) || !hasGoods(st, a.with, o.wx)) fail('Someone no longer has the cards');
    for (let r = 0; r < st.bank.length; r++) { A.res[r] += o.get[r] - o.give[r]; B.res[r] += o.give[r] - o.get[r]; }
    for (const [x, from, to] of [[o.gx, o.from, a.with], [o.wx, a.with, o.from]]) if (x) for (const k of Object.keys(x)) part(st, 'goods', k).move(st, from, to, x[k]);
    log(st, Object.assign({ k: 'deal', p: o.from, with: a.with, give: o.give, get: o.get }, o.gx ? { gx: o.gx } : null, o.wx ? { wx: o.wx } : null));
    { const S = stats(st); if (S) { S[o.from].deal++; S[a.with].deal++; } const R = recOf(st), g = addUp(o.give), w = addUp(o.get); if (R) R.c[o.from].acc++; traded(st, o.from, g, w); traded(st, a.with, w, g); }
    st.offer = null; st.phase = 'main';
    checkWin(st);
    return st;
  }

  // ------------------------------------------------------------ views
  // same result as JSON.parse(JSON.stringify(x)) for a game state (plain objects, arrays, numbers, strings), without the text
  function copy(x) {
    if (typeof x === 'number') return Number.isFinite(x) ? x + 0 : null;
    if (x === null || typeof x !== 'object') return x;
    if (Array.isArray(x)) { const a = []; for (let i = 0; i < x.length; i++) { const y = copy(x[i]); a.push(y === undefined ? null : y); } return a; }
    const o = {}; for (const k of Object.keys(x)) { const y = copy(x[k]); if (y !== undefined) o[k] = y; } return o;
  }
  // what everyone at the table can see: hands and dev cards as counts, no deck order, no seed,
  // no hidden victory-point cards, and a steal shows who robbed whom but not the card
  function view(st) {
    let g = {}; const cut = 'hist' in st && st.hist === undefined; // a computer thinking ahead leaves the turn lists out: the record goes with them
    for (const k of Object.keys(st)) if (k !== 'seed' && k !== 'dseed' && !(k === 'histVp' && st.phase !== 'over') && !(cut && k === 'rec') && st[k] !== undefined) g[k] = copy(st[k]);
    g = { ...g }; // see newGame: this is what the Expert computer copies for every line it tries
    g.deck = st.deck.length;
    g.players.forEach((P, i) => { P.res = sum(st.players[i].res); P.dev = st.players[i].dev.length; P.fresh = st.players[i].fresh.length; P.vpCards = 0; });
    g.log.forEach(e => { if (e.k === 'robber') e.r = e.from >= 0 ? -2 : -1; });
    if (g.phase !== 'over') g.winner = -1;
    else {
      // game over: everything is shown, so the end screen can say how close it was (Tim 2026-11-25)
      g.players.forEach((P, i) => { P.vpCards = st.players[i].vpCards; });
      g.hands = st.players.map(P => ({ res: P.res.slice(), dev: P.dev.slice().sort() }));
    }
    if (st.x) for (const m of xs(st).mods) if (m.hide) m.hide(g, st);
    return g;
  }

  // ============================================================ expansions (docs/expansions/API.md)
  // Everything below runs only in a game with st.x = { on: [keys], first, ask: [], at: [], <key>: that expansion's state }.
  const TILE = { DESERT: -1, SEA: -2, HIDDEN: -3, GOLD: -4 };
  const X = {
    ORDER: ['sea', 'ck', 'tb', 'ep'], mods: {}, ais: {}, uis: {},
    add(key, mod) { if (!/^[a-z][a-z0-9]*$/.test(key) || ['on', 'ask', 'at', 'first', 'pay', 'x'].includes(key)) throw new Error('Bad expansion key ' + key); X.mods[key] = Object.assign({}, mod, { key }); SETS.clear(); lastOn = null; },
    ai(key, def) { X.ais[key] = def; },
    ui(key, def) { X.uis[key] = def; },
    /** The keys switched on in a rules.x object, in the fixed order. */
    keysOf(x) { const k = Object.keys(x || {}).filter(q => x[q]), at = q => { const i = X.ORDER.indexOf(q); return i < 0 ? 99 : i; }; return k.sort((a, b) => at(a) - at(b) || (a < b ? -1 : 1)); },
    has: key => !!X.mods[key],
  };

  // the active expansions of a game with their questions chained once: base rule <- sea <- ck <- tb <- ep
  const SETS = new Map(); let lastOn = null, lastSet = null;
  function xs(st) {
    const on = st.x.on; if (on === lastOn) return lastSet;
    const key = on.join(); let L = SETS.get(key);
    if (!L) {
      const mods = on.map(k => { if (!X.mods[k]) throw new Error('Expansion "' + k + '" is not loaded'); return X.mods[k]; }), q = {};
      for (const m of mods) for (const k of Object.keys(m.wrap || {})) if (!BASE[k]) throw new Error(m.key + ': no question called ' + k);
      for (const m of mods) for (const k of Object.keys(m.on || {})) if (!EVENTS.includes(k)) throw new Error(m.key + ': no event called ' + k);
      for (const name of Object.keys(BASE)) {
        let f = BASE[name];
        for (const m of mods) if (m.wrap && m.wrap[name]) { const own = m.wrap[name], inner = f; f = (st2, ...a) => own((...b) => (b.length ? inner(st2, ...b) : inner(st2, ...a)), st2, ...a); }
        q[name] = f;
      }
      const ev = {}; for (const e of EVENTS) ev[e] = mods.filter(m => m.on && m.on[e]).map(m => m.on[e]);
      L = { mods, q, ev, tiles: Object.assign({}, ...mods.map(m => m.tiles || {})), kinds: RES.concat(...mods.map(m => (m.kinds || []).map(k => k.id))) };
      SETS.set(key, L);
    }
    lastOn = on; lastSet = L; return L;
  }
  const EVENTS = ['rules', 'setup', 'placed', 'ready', 'turnStart', 'rolled', 'produced', 'built', 'robbed', 'turnEnd', 'won'];
  // st.x.trial: the base computer tries a move on a copy (js/ai.js cloneLite) that still shares st.x with the real game
  function emit(st, name, ...a) { if (st.x.trial) return; for (const f of xs(st).ev[name]) f(st, ...a); }
  const split = t => { const i = typeof t === 'string' ? t.indexOf('.') : -1; return i > 0 ? [t.slice(0, i), t.slice(i + 1)] : null; };
  // '<key>.<name>' -> what that active expansion registered under it, or null
  function part(st, what, t) { const s = split(t); if (!s || !st.x.on.includes(s[0])) return null; const T = xs(st).mods.find(m => m.key === s[0])[what]; return (T && Object.prototype.hasOwnProperty.call(T, s[1]) && T[s[1]]) || null; }

  const kinds = st => (st && st.x ? xs(st).kinds : RES);
  const kindAt = (st, id) => kinds(st).indexOf(id);
  // what a tile counts as; an expansion's own tiles are land unless its `tiles` says otherwise
  const tileIs = (st, h) => { const r = st.hexRes[h]; return r === TILE.SEA ? 'sea' : r === TILE.HIDDEN ? 'hidden' : r <= -10 && st.x ? xs(st).tiles[r] || 'land' : 'land'; };
  const isSea = (st, h) => tileIs(st, h) === 'sea';
  const isLand = (st, h) => tileIs(st, h) === 'land';
  const landCorner = (st, v) => geo(st).V[v].hexes.some(h => isLand(st, h));
  const landEdge = (st, e) => geo(st).E[e].hexes.some(h => isLand(st, h));
  const seaEdge = (st, e) => { const H = geo(st).E[e].hexes; return H.length === 1 || H.some(h => isSea(st, h)); };
  const phaseDef = st => part(st, 'phases', st.phase);
  const frame = st => st.x.at[st.x.at.length - 1];
  const phaseData = st => (st.x && st.x.at.length ? frame(st).data : null);

  // the base answers (the bottom of every chain)
  const BASE = {
    board: (st, n, R) => dealBase(st, R),
    order: (st, n, first) => { const o = []; for (let i = 0; i < n; i++) o.push((first + i) % n); return o.concat(o.slice().reverse()).filter(p => st.players[p].kind !== 'none'); },
    setupSpots: st => setupSpots0(st),
    setupPays: (st, p, step) => step >= st.order.length / 2,
    deck: (st, big) => baseDeck(big),
    actors(st) { const f = phaseDef(st); return f ? (f.who ? f.who(st, frame(st).data) : [st.turn]) : actors0(st); },
    can: () => true,
    cost(st, p, what) { const s = split(what); return s ? (xs(st).mods.find(m => m.key === s[0]).costs || {})[s[1]] || [] : COST[what]; },
    limit(st, p, what) { const d = part(st, 'pieces', what); return d ? d.limit : what in PIECES ? PIECES[what] : 99; },
    road(st, p, e) {
      if (!(st.eOwner[e] < 0) || !landEdge(st, e) || (st.phase === 'roads' && roadsLeft(st, p) < 1)) return false; // free roads: the core doesn't check that one is left, another piece may take its place
      const g = geo(st);
      return g.E[e].v.some(v => st.vOwner[v] === p || (xs(st).q.pass(st, p, v) && g.V[v].edges.some(f => f !== e && st.eOwner[f] === p)));
    },
    town: (st, p, v) => farEnough(st, v) && geo(st).V[v].edges.some(e => st.eOwner[e] === p),
    city: cityOk0,
    free: (st, v) => farEnough0(st, v) && landCorner(st, v),
    pass: (st, p, v) => st.vOwner[v] < 0 || st.vOwner[v] === p,
    routes: (st, p) => { const out = []; st.eOwner.forEach((o, e) => { if (o === p) out.push({ e, k: 'road', w: 1 }); }); return out; },
    dice: st => [die(st), die(st)],
    nextSeat: (st, p) => (p + 1) % st.n,
    yields(st, h, v) { const a = zeros(st.bank.length), r = st.hexRes[h], l = st.vLevel[v]; if (r >= 0 && (l === 1 || l === 2)) a[r] = l; return a; },
    hits: (st, h, t) => st.hexNum[h] === t,
    blocked: (st, h) => h === st.robber,
    rollAgain: () => false,
    seven,
    handLimit: () => 7,
    robberOn: () => true,
    robber(st) { if (xs(st).q.robberOn(st) && robberHexes(st, st.turn).length) st.phase = 'robber'; },
    robberTo: robberHexes0,
    victims: victims0,
    rate: rate0,
    wins: (st, p) => vp(st, p) >= st.rules.vp,
    extraBuild: st => !!st.rules.big,
    // for the statistics only: nothing in the rules asks these
    ways: () => WAYS,        // out of how many ways each total 2-12 comes up on this roll
    fair: () => true,        // false = the player chose these dice
    dots: dots0,             // (st, ways, all): each player's cards per kind x the ways to roll them; all = blocked tiles too
  };

  function xNewGame(st, seats, R, on) {
    const own = {}; for (const k of on) own[k] = Object.assign({}, typeof R.x[k] === 'object' ? R.x[k] : {}); R.x = own;
    st.rules = R; st.x = { on, first: 0, ask: [], at: [] };
    const L = xs(st); seats = seats.slice();
    for (const f of L.ev.rules) f(R, seats.length, seats); // may add seats of kind 'none' (nobody plays them)
    const n = seats.length; if (n > COLORS.length) throw new Error('At most ' + COLORS.length + ' seats');
    if (!(Number.isInteger(R.vp) && R.vp >= 3 && R.vp <= 30)) throw new Error('Play to 3-30 points');
    if (n >= 5) R.big = true; else delete R.big;
    if (R.big) R.maxTurns = Math.max(R.maxTurns, 900);
    const DS = R.diceSeed; delete R.diceSeed; const lay = R.layout; delete R.layout;
    const f = Number.isInteger(R.first) && R.first >= 0 && R.first < n ? R.first : 0;
    st.x.first = f;
    // the board has its own seed, so the one shown before Start (rules.layout = { seed }) is the one dealt
    const bs = lay && lay.seed ? lay.seed >>> 0 : Math.floor(rnd(st) * 4294967296), keepSeed = st.seed;
    st.seed = bs || 1; const b = L.q.board(st, n, R); st.seed = keepSeed;
    if (b.desc) st.board = { id: b.desc.id, flat: b.desc.flat, at: b.desc.at };
    const Gm = geo(st);
    if (b.res.length !== Gm.HEXES.length || b.nums.length !== Gm.HEXES.length) throw new Error('Board: ' + Gm.HEXES.length + ' tiles, but ' + b.res.length + ' kinds and ' + b.nums.length + ' numbers');
    st.players = seats; // for the questions asked before the players exist
    fillGame(st, seats, R, n, Object.assign({}, b, { ports: [] }), Gm, [], L.q.order(st, n, f));
    st.ports = b.ports.map((p, i) => (typeof p === 'string' ? { e: Gm.portEdges[i], type: p } : Object.assign({}, p)));
    if (b.robber != null) st.robber = b.robber;
    const extra = [].concat(...L.mods.map(m => m.kinds || []));
    extra.forEach(k => st.bank.push((R.big && k.bankBig) || k.bank || 0)); st.players.forEach(P => { P.res = zeros(st.bank.length); });
    if (DS != null) st.dseed = (DS >>> 0) || 1;
    newRec(st);
    for (const m of L.mods) st.x[m.key] = {};
    st.deck = shuffle(st, L.q.deck(st, !!R.big).slice());
    for (const m of L.mods) st.x[m.key] = (m.init && m.init(st, R.x[m.key], (b.keep || {})[m.key])) || {};
    emit(st, 'setup');
    st.turn = f;
    if (!st.order.length) st.phase = 'x.start'; // no setup: whatever 'setup' asked comes first
    xSettle(st);
    return { ...st };
  }
  function xStart(st) { st.phase = 'roll'; st.turn = st.x.first; updateLongest(st); snap(st, -1); emit(st, 'ready'); emit(st, 'turnStart', st.turn); }
  // after an expansion's own piece went where the setup road goes
  function setupNext(st) {
    st.sub = 'settle'; st.lastV = -1; st.step++;
    if (st.step >= st.order.length) st.phase = 'x.start';
  }

  function xRoll(st) {
    { const R = recOf(st); if (R) R.set = xs(st).q.fair(st) ? 0 : 1; }
    const d = xs(st).q.dice(st), t = d[0] + d[1];
    st.dice = d; if (t >= 2 && t <= 12) st.rolls[t]++;
    if (t === 7) { const s = stat(st, st.turn); if (s) s.sev++; }
    log(st, { k: 'roll', p: st.turn, d, gain: null });
    st.x.pay = { t, n: st.logN }; st.phase = 'x.pay'; // paid in xSettle, once every question about the roll is answered
    emit(st, 'rolled', t, d);
    return st;
  }
  function xPay(st) {
    const { t, n } = st.x.pay; delete st.x.pay; st.x.rolled = t; expectRoll(st);
    if (t === 7) { xs(st).q.seven(st); if (st.phase === 'x.pay') st.phase = 'main'; return; }
    st.phase = 'main';
    const got = produce(st, t), last = st.log[st.log.length - 1];
    // the roll's own log line carries the cards, unless something was said in between
    if (last && last.n === n) last.gain = got; else log(st, { k: 'gain', p: st.turn, t, gain: got });
    emit(st, 'produced', t, got);
  }
  function xWant(st, roll) {
    const want = st.players.map(() => zeros(st.bank.length)), q = xs(st).q, S = stats(st);
    st.hexNum.forEach((_, h) => {
      if (!q.hits(st, h, roll)) return;
      const stop = q.blocked(st, h);
      for (const v of geo(st).hexVerts[h]) {
        const o = st.vOwner[v]; if (o < 0 || st.players[o].kind === 'none') continue;
        const y = q.yields(st, h, v), to = stop ? S && S[o].blk : want[o];
        if (to) y.forEach((c, r) => { to[r] += c; });
        if (stop && h === st.robber) hurt(st, o, addUp(y));
      }
    });
    return want;
  }
  function xNextSeat(st) { let p = st.turn; do p = xs(st).q.nextSeat(st, p); while (st.players[p].kind === 'none'); return p; }

  // Somebody has to decide something: the phase starts when the current step is finished; everything else waits.
  function ask(st, phase, data, opts) {
    if (!part(st, 'phases', phase)) fail('No phase called ' + phase);
    st.x.ask.push(Object.assign({ phase, data: data === undefined ? {} : data }, opts && opts.now ? { now: 1 } : {}));
  }
  function done(st) { const f = st.x.at.pop(); if (!f) fail('No question is open'); st.phase = f.back; }
  function xSettle(st) {
    const A = st.x.ask, at = st.x.at;
    for (let guard = 0; guard < 1000; guard++) {
      if (st.phase === 'over') { A.length = 0; at.length = 0; delete st.x.pay; delete st.x.rolled; return; }
      const i = at.length ? A.findIndex(f => f.now) : A.length ? 0 : -1;
      if (i >= 0) { const f = A.splice(i, 1)[0]; at.push({ phase: f.phase, data: f.data, back: st.phase }); st.phase = f.phase; }
      if (at.length) { if (!actors(st).length) { done(st); continue; } return; }
      if (st.phase === 'x.pay') xPay(st);
      else if (st.phase === 'main' && st.x.rolled) { const t = st.x.rolled; delete st.x.rolled; if (xs(st).q.rollAgain(st, t)) st.phase = 'roll'; return; } // the roll is quite finished, a 7 too
      else if (st.phase === 'x.start') xStart(st);
      else if (st.phase === 'x.turn') { checkWin(st); if (st.phase === 'over') continue; if (xs(st).q.extraBuild(st)) startBuild(st); else nextTurn(st); }
      else return;
    }
    throw new Error('Expansion questions never end (' + st.phase + ')');
  }

  // the answers of the questions, for expansions and the page (section 6). Base game: the base answer.
  const asks = {}; for (const k of ['pass', 'blocked', 'hits', 'yields', 'handLimit', 'robberOn']) asks[k] = (st, ...a) => (st.x ? xs(st).q : BASE)[k](st, ...a);
  /** Seat p has won, also when it is not p's turn. */
  function win(st, p) { if (st.phase === 'over') return; st.winner = p; st.phase = 'over'; log(st, { k: 'win', p }); snap(st, p); emit(st, 'won', p); }
  function can(st, p, t) { // an ask follows whatever an expansion says about offers
    if (t === 'offer' || t === 'ask') { if (st.rules.trade === 'none') return 'No trades between players in this game'; if (t === 'ask') { if (!asking(st)) return 'No asking in this game'; t = 'offer'; } }
    return st.x ? xs(st).q.can(st, p, t) : true;
  }
  const veto = (st, p, t) => { const r = can(st, p, t); if (r !== true) fail(typeof r === 'string' ? r : 'Not now'); };
  const sameMove = (l, a) => Object.keys(l).every(k => k === 't' || JSON.stringify(l[k]) === JSON.stringify(a[k]));
  // a move must be one of the listed ones; the listed object itself is what gets applied
  function listed(def, args, a) {
    if (def.free) return a;
    if (!def.list) fail('Not now');
    const l = def.list(...args).find(m => sameMove(m, a)); if (!l) fail('You can\'t do that now');
    return Object.assign({}, l, { t: a.t });
  }
  function xApply(st, seat, a) {
    if (!actors(st).includes(seat)) fail('Not your turn');
    if (split(a.t)) {
      const ph = a.t === st.phase ? phaseDef(st) : null;
      if (ph && ph.apply) { const d = frame(st).data; ph.apply(st, seat, listed(ph, [st, seat, d], a), d); }
      else {
        const mv = part(st, 'moves', a.t); if (!mv || !(mv.in || ['main']).includes(st.phase)) fail('Not now');
        veto(st, seat, a.t);
        const inBuild = st.phase === 'build';
        mv.apply(st, seat, listed(mv, [st, seat], a));
        if (inBuild && st.phase === 'build' && !canBuildAny(st, seat)) { st.build.queue.shift(); advanceBuild(st); }
      }
      xSettle(st);
      if (st.phase !== 'setup' && st.phase !== 'build') { checkWin(st); xSettle(st); }
      return st;
    }
    veto(st, seat, a.t);
    apply0(st, seat, a);
    xSettle(st);
    return st;
  }
  // every move of the expansions' own that a seat may make in this phase
  function xMoves(st, p) {
    const out = [];
    for (const m of xs(st).mods) for (const k of Object.keys(m.moves || {})) if ((m.moves[k].in || ['main']).includes(st.phase) && can(st, p, m.key + '.' + k) === true) m.moves[k].list(st, p).forEach(a => out.push(Object.assign({}, a, { t: m.key + '.' + k })));
    return out;
  }
  function xCard(st, id) { for (const m of xs(st).mods) if (m.cards && Object.prototype.hasOwnProperty.call(m.cards, id)) return m.cards[id]; return null; }

  // longest route over every kind of piece: pieces of different kinds join only at the player's own building
  const ROUTES = new WeakMap();
  function xLongest(st, p) {
    const g = geo(st), q = xs(st).q, P = q.routes(st, p); if (!P.length) return 0;
    const at = new Map(), total = P.reduce((a, x) => a + (x.w == null ? 1 : x.w), 0); let best = 0, key = '';
    P.forEach((x, i) => { key += x.e + x.k + x.w + ','; g.E[x.e].v.forEach(v => { if (!at.has(v)) { const on = q.pass(st, p, v), own = st.vOwner[v] === p; at.set(v, { on, own, i: [] }); key += (on ? 1 : 0) + (own ? 2 : 0); } at.get(v).i.push(i); }); });
    // the same pieces in the same place are asked for again and again while a computer thinks: the last answers are kept
    let M = ROUTES.get(g); if (!M) ROUTES.set(g, M = new Map()); const was = M.get(key); if (was !== undefined) return was; if (M.size > 2000) M.clear();
    const used = P.map(() => false);
    const go = (v, kind, len) => {
      if (len > best) best = len;
      const A = at.get(v); if (kind !== null && !A.on) return;
      for (const i of A.i) {
        if (best >= total) return;
        const x = P[i]; if (used[i] || (kind !== null && x.k !== kind && !A.own)) continue;
        const [a, b] = g.E[x.e].v; used[i] = true; go(a === v ? b : a, x.k, len + (x.w == null ? 1 : x.w)); used[i] = false;
      }
    };
    for (const v of at.keys()) go(v, null, 0);
    M.set(key, best); return best;
  }
  const pointRows = (st, p) => (st.x ? [].concat(...xs(st).mods.map(m => (m.points ? m.points(st, p) : []))) : []);
  function xPoints(st, p) { let s = 0; for (const m of xs(st).mods) if (m.points) for (const r of m.points(st, p)) s += r[1]; return s; }

  // ---- tools for the expansions
  function die(st) { return 1 + Math.floor((st.dseed != null ? diceRnd : rnd)(st) * 6); }
  function give(st, p, k, c) { const n = Math.max(0, Math.min(c, st.bank[k])); st.players[p].res[k] += n; st.bank[k] -= n; const s = stat(st, p); if (s) s.got[k] += n; return n; }
  function take(st, p, k, c) { if (st.players[p].res[k] < c) fail('You don\'t have those'); st.players[p].res[k] -= c; st.bank[k] += c; }
  const affords = (st, p, what) => canPay(st.players[p].res, costOf(st, p, what));
  function payFor(st, p, what) { if (!affords(st, p, what)) fail('You can\'t pay for that'); const c = costOf(st, p, what); pay(st, p, c); spend(st, p, addUp(c)); }
  function left(st, p, what) {
    if (what === 'road') return roadsLeft(st, p); if (what === 'settle') return settlesLeft(st, p); if (what === 'city') return citiesLeft(st, p);
    if (what === 'dev' || what === 'buy') return typeof st.deck === 'number' ? st.deck : st.deck.length;
    const d = part(st, 'pieces', what); return limitOf(st, p, what) - (d ? d.used(st, p) : 0);
  }
  function moveRobber(st, h) { st.robber = h; robbedBy(st, -1, -1); } // sent away by the rules: nobody's robber
  /** The whole robber move outside its phase (a knight chases it, a card): h from robberHexes, from out of victims (-1 = nobody). */
  function robberTake(st, p, h, from) { st.robber = h; const r = from >= 0 ? steal(st, from, p) : -1; robbedBy(st, p, r); log(st, { k: 'robber', p, h, from, r }); emit(st, 'robbed', p, h, from); return r; }
  function robberDone(st) { st.phase = st.robberBack; }
  function built(st, p, what, at) { emit(st, 'built', p, what, at); }
  function setTile(st, h, res, num) { st.hexRes[h] = res; st.hexNum[h] = num || 0; }
  /** What one seat alone may know, per expansion ({ sea: ... } or null), and putting it into a view (g.x.<key>.me). */
  function xMine(st, seat) { if (!st.x) return null; const o = {}; let any = false; for (const m of xs(st).mods) if (m.mine) { const v = m.mine(st, seat); if (v !== undefined) { o[m.key] = v; any = true; } } return any ? copy(o) : null; }
  function xShow(g, mine) { if (g.x && mine) for (const k of Object.keys(mine)) if (g.x[k]) g.x[k].me = copy(mine[k]); return g; }

  /** Every legal move of a seat, base and expansions. Giving back cards: one example. Offers and asks to players: not listed (an answer to an ask: one card of each kind). */
  function legal(st, p) {
    if (!actors(st).includes(p)) return [];
    const P = st.players[p], out = [], g = geo(st), ok = t => can(st, p, t) === true, add = (t, L) => { if (L.length && ok(t)) L.forEach(m => out.push(Object.assign({ t }, m))); };
    const plays = () => {
      if (st.devUsed || !ok('play')) return;
      for (const c of new Set(P.dev)) {
        if (playable(st, p, c) < 1) continue;
        if (c === 'K' || c === 'R') out.push({ t: 'play', card: c });
        else if (c === 'M') for (let r = 0; r < 5; r++) out.push({ t: 'play', card: c, r1: r });
        else if (c === 'P') { for (let a = 0; a < 5; a++) for (let b = a; b < 5; b++) if (st.bank[a] >= (a === b ? 2 : 1) && st.bank[b] > 0) out.push({ t: 'play', card: c, r1: a, r2: b }); }
        else if (st.x && xCard(st, c) && (!xCard(st, c).ok || xCard(st, c).ok(st, p))) out.push({ t: 'play', card: c });
      }
    };
    switch (st.phase) {
      case 'setup':
        if (st.sub === 'settle') add('settle', setupSpots(st).map(v => ({ v })));
        else add('road', g.V[st.lastV].edges.filter(e => st.eOwner[e] < 0 && (!st.x || roadOk(st, p, e))).map(e => ({ e })));
        break;
      case 'discard': { const h = P.res.slice(), cards = h.map(() => 0); for (let k = st.discard[p]; k > 0; k--) { const r = h.indexOf(Math.max(...h)); h[r]--; cards[r]++; } out.push({ t: 'discard', cards }); break; }
      case 'robber': for (const h of robberHexes(st, p)) { const v = victims(st, p, h); add('robber', (v.length ? v : [-1]).map(from => ({ h, from }))); } break;
      case 'roads': add('road', legalRoads(st, p).map(e => ({ e }))); out.push({ t: 'stop' }); break;
      case 'trade':
        if (st.offer.stage === 'ask') { const o = st.offer; out.push({ t: 'answer', yes: false }); if (canGive(st, p, o.get, o.wx)) { if (o.ask) o.get.forEach((c, r) => { if (!c) out.push({ t: 'answer', want: o.get.map((_, i) => (i === r ? 1 : 0)) }); }); else out.push({ t: 'answer', yes: true }); } }
        else { out.push({ t: 'cancel' }); st.offer.resp.forEach((r, i) => { if (r === true && (!st.offer.ask || canPay(P.res, st.offer.want[i]))) out.push({ t: 'deal', with: i }); }); }
        break;
      case 'roll': add('roll', [{}]); plays(); break;
      case 'main': case 'build':
        if (roadsLeft(st, p) > 0 && affords(st, p, 'road')) add('road', legalRoads(st, p).map(e => ({ e })));
        if (settlesLeft(st, p) > 0 && affords(st, p, 'settle')) add('settle', legalSettles(st, p).map(v => ({ v })));
        if (citiesLeft(st, p) > 0 && affords(st, p, 'city')) add('city', st.vOwner.map((o, v) => (o === p && cityOk(st, p, v) ? v : -1)).filter(v => v >= 0).map(v => ({ v })));
        if (st.deck.length && affords(st, p, 'dev')) add('buy', [{}]);
        if (st.phase === 'main') { for (let a = 0; a < st.bank.length; a++) if (P.res[a] >= rate(st, p, a)) for (let b = 0; b < st.bank.length; b++) if (b !== a && st.bank[b] > 0) add('bank', [{ give: a, get: b }]); plays(); }
        add('end', [{}]);
    }
    if (st.x) {
      const ph = phaseDef(st); if (ph && ph.list) ph.list(st, p, frame(st).data).forEach(m => out.push(Object.assign({}, m, { t: st.phase })));
      return out.concat(xMoves(st, p));
    }
    return out;
  }


  const api = { RES, COST, PIECES, DEV, DEV_BIG, COLORS, G, BIG, geo, build, BEGIN_PORTS, HEXES, pips, hexAdj, tables, newGame, apply, actors, vp, publicVP, rate, portsOf,
    robberHexes, canBuildAny, HIST, stats, efficiency, dots, spend,
    roadOk, settleOk, legalRoads, legalSettles, setupSpots, farEnough, playable, longestRoad, victims, view, sum, canPay, offerKey, offersLeft, asking,
    roadsLeft, settlesLeft, citiesLeft, rnd, BEGIN_RES, BEGIN_NUM, maxCluster,
    // the hook layer (docs/expansions/API.md)
    X, TILE, fail, log, shuffle, die, ask, done, phaseData, give, take, costOf, payFor, affords, left, steal, moveRobber, robberDone, built, updateLongest,
    setupNext, legal, can, stat, kinds, kindAt, mapBoard, boardDesc, geoOf, edgeOf, setTile, tileIs, isSea, isLand, cityOk, robberTake, robberHexes, freeRoadUsed, canGive, checkWin, endTurn: st => endTurn(st, st.turn), landCorner, landEdge, seaEdge, pointRows, xMine, xShow, win, ...asks };
  if (typeof module !== 'undefined' && module.exports) module.exports = api; else root.CatanEngine = api;
})(typeof window !== 'undefined' ? window : globalThis);
