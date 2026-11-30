// Realistic In-person games for the page tests: a saved game (localStorage catan.tracker) with a full
// board, long names, starting towns and roads for every colour, more towns, cities, and 45 rolls.
// 4 colours play on the 19-tile board; 5-6 colours on a hand-built 30-tile board (rows 3-4-5-6-5-4-3),
// the shape someone at a 5-6 player table builds in Manual.
const TB = require('../js/tracker-board.js');
const E = require('../js/engine.js');

const HW = 40 * Math.sqrt(3), ROW = 60;
const NAMES = ['Bartholomew', 'Maximiliana', 'Christopher', 'Evangeline', 'Montgomery', 'Wilhelmina'];
const COLORS = ['red', 'blue', 'white', 'orange', 'green', 'brown'];
const RES = ['wood', 'brick', 'sheep', 'wheat', 'ore'];

// corners, neighbours and edges exactly as tracker.html works them out
function geometry(hexes) {
  const corners = new Map(), edges = new Map();
  hexes.forEach((h, hi) => {
    const ks = [0, 1, 2, 3, 4, 5].map(i => TB.cornerKey(h, i));
    ks.forEach(k => { if (!corners.has(k)) corners.set(k, { hexes: [] }); corners.get(k).hexes.push(hi); });
    for (let i = 0; i < 6; i++) { const e = [ks[i], ks[(i + 1) % 6]].sort().join('|'); edges.set(e, (edges.get(e) || 0) + 1); }
  });
  const nbrs = {};
  [...edges.keys()].forEach(e => { const [a, b] = e.split('|'); (nbrs[a] = nbrs[a] || []).push(b); (nbrs[b] = nbrs[b] || []).push(a); });
  const pips = n => (n ? 6 - Math.abs(7 - n) : 0);
  const dots = k => corners.get(k).hexes.reduce((a, hi) => a + (hexes[hi].resource !== 'desert' ? pips(Number(hexes[hi].number)) : 0), 0);
  return { keys: [...corners.keys()], nbrs, edges: [...edges.keys()], coast: [...edges.keys()].filter(e => edges.get(e) === 1), dots };
}

// 30 tiles in rows of 3-4-5-6-5-4-3 on the tracker's grid, with the 5-6 player tile and number counts
function bigHexes(seed) {
  const st = E.newGame([{}, {}, {}, {}, {}, {}], { board: 'random' }, seed);
  const rows = [3, 4, 5, 6, 5, 4, 3], out = [];
  let id = 0;
  rows.forEach((n, r) => { for (let k = 0; k < n; k++) {
    const res = st.hexRes[id], num = st.hexNum[id];
    out.push({ id, resource: res < 0 ? 'desert' : RES[res], number: res < 0 ? '' : String(num), x: 200 + HW * (k - (n - 3) / 2), y: 80 + ROW * r });
    id++;
  } });
  return out;
}

// a full game: every colour has its 2 starting towns + roads, then `more` extra towns each; `cities` of
// each colour's towns are cities (needs the page to know cities); 45 rolls
function fullGame(n, { seed = 77, more = 1, cities = 0, rolls = 45, names = true, ports = true, stage = 'locked' } = {}) {
  const big = n >= 5;
  const b = big ? { hexes: bigHexes(seed), ports: [] } : TB.randomBoard(seed);
  const g = geometry(b.hexes), taken = new Set(), blocked = new Set(), usedE = new Set();
  const order = g.keys.slice().sort((a, c) => g.dots(c) - g.dots(a));
  const colors = COLORS.slice(0, n).map((c, i) => ({ c, name: names ? NAMES[i] : '' }));
  const settlements = [], roads = [];
  const place = c => {
    const k = order.find(x => !taken.has(x) && !blocked.has(x));
    taken.add(k); blocked.add(k); g.nbrs[k].forEach(u => blocked.add(u));
    settlements.push({ vertex: k, player: c });
    const u = g.nbrs[k].find(x => !usedE.has([k, x].sort().join('|')));
    const e = [k, u].sort().join('|'); usedE.add(e); roads.push({ edge: e, player: c });
  };
  const snake = colors.map(x => x.c).concat(colors.map(x => x.c).reverse());
  snake.forEach(place);
  for (let i = 0; i < more; i++) colors.forEach(x => place(x.c));
  if (cities) colors.forEach(({ c }) => { settlements.filter(s => s.player === c).slice(0, cities).forEach(s => { s.city = true; }); });
  const seq = [6, 8, 7, 5, 9, 4, 10, 6, 8, 3, 11, 7, 5, 9, 8, 6, 2, 12, 7, 4, 10, 6, 8, 5, 9, 7, 3, 11, 6, 8, 7, 4, 10, 5, 9, 6, 8, 7, 2, 12, 6, 5, 9, 8, 7, 10, 4, 3, 11, 6];
  return { v: 1, stage, hexes: b.hexes, ports: ports ? b.ports : [], settlements, roads, history: seq.slice(0, rolls), player: colors[0].c,
    weighted: true, mine: true, colors, gameId: 'fixture' + n };
}

module.exports = { geometry, bigHexes, fullGame, NAMES, COLORS };
