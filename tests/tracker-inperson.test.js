// In-person play, 2026-11-30: harbours placed by coast edge, cities, old saves, and the Advisor rings coming
// from the SAME module as Online play (js/advice.js) through js/tracker-advice.js.
const test = require('node:test');
const assert = require('node:assert');
const E = require('../js/engine.js');
const AI = require('../js/ai.js');
const CG = require('../js/adapter.js');
const AD = require('../js/advice.js');
const TB = require('../js/tracker-board.js');
const FX = require('./tracker-fixture.cjs');
const { mulberry } = require('../tools/sim.js');
let TA = null;
try { TA = require('../js/tracker-advice.js'); } catch (e) { TA = null; }

const count = arr => arr.reduce((m, k) => ((m[k] = (m[k] || 0) + 1), m), {});
const COL = E.COLORS.map(c => c.id);
const fakeStore = () => { const m = new Map(); return { getItem: k => (m.has(k) ? m.get(k) : null), setItem: (k, v) => m.set(k, String(v)) }; };
const harbours = ports => ports.filter(p => p.mate && p.vertex < p.mate).map(p => ({ e: [p.vertex, p.mate].sort().join('|'), type: p.type }));

test('engine: a board of any shape can be handed to the rules (st.geom); the two game boards are unchanged', () => {
  assert.strictEqual(typeof E.build, 'function', 'E.build is exported');
  assert.strictEqual(E.geo({ rules: {} }), E.G);
  assert.strictEqual(E.geo({ rules: { big: true } }), E.BIG);
  const mine = E.build(E.HEXES.slice(0, 7), -90, []);
  assert.strictEqual(E.geo({ rules: { big: true }, geom: mine }), mine);
  assert.strictEqual(mine.HEXES.length, 7);
  // the same tiles give the same numbering as the game's own board
  const again = E.build(E.HEXES, -90, E.G.gaps);
  assert.deepStrictEqual(again.portEdges, E.G.portEdges);
  assert.deepStrictEqual(again.E.map(e => e.v), E.G.E.map(e => e.v));
});

test('harbour = one tap on a coast edge: both corners at once; same type again removes, another type changes it', () => {
  assert.strictEqual(typeof TB.tapPort, 'function', 'TB.tapPort exists');
  const hexes = FX.fullGame(4).hexes, coast = TB.coastEdges(hexes);
  assert.strictEqual(coast.length, 30, 'the 19-tile board has 30 coast edges');
  const [a, b] = coast[0].split('|');
  let ports = TB.tapPort([], a, b, 'ore');
  assert.deepStrictEqual(ports, [{ vertex: a, type: 'ore', mate: b }, { vertex: b, type: 'ore', mate: a }]);
  ports = TB.tapPort(ports, b, a, 'wheat'); // other type: changed in place, either end first
  assert.deepStrictEqual(ports.map(p => p.type), ['wheat', 'wheat']);
  assert.deepStrictEqual(TB.tapPort(ports, a, b, 'wheat'), [], 'same type again takes it away');
  // a corner serves one harbour only: a new harbour on a neighbouring coast edge replaces the old one
  const next = coast.find(e => e !== coast[0] && e.split('|').includes(b));
  const [c, d] = next.split('|');
  const moved = TB.tapPort(ports, c, d, '3:1');
  assert.strictEqual(moved.length, 2);
  assert.deepStrictEqual(moved.map(p => p.vertex).sort(), [c, d].sort());
});

test('nine harbours take ten taps: the picked type moves on after each 2:1 harbour', () => {
  assert.strictEqual(typeof TB.nextPortType, 'function');
  const hexes = FX.fullGame(4).hexes, std = harbours(TB.standardPorts(hexes));
  let ports = [], type = '3:1', taps = 0;
  const want = std.slice().sort((x, y) => TB.PORT_TYPES.indexOf(x.type) - TB.PORT_TYPES.indexOf(y.type));
  want.forEach(h => {
    if (type !== h.type) { type = h.type; taps++; } // pick the type
    const [a, b] = h.e.split('|');
    const before = ports.length;
    ports = TB.tapPort(ports, a, b, type); taps++; // tap the coast edge
    if (ports.length > before) type = TB.nextPortType(ports, type);
  });
  assert.strictEqual(taps, 10, `9 harbours in ${taps} taps`);
  assert.deepStrictEqual(harbours(ports).map(h => h.e + h.type).sort(), std.map(h => h.e + h.type).sort());
  assert.strictEqual(TB.nextPortType(ports, 'ore'), '3:1', 'all five 2:1 harbours placed: back to 3:1');
});

test('standard harbours: 9 on the 19-tile board (where Online play and Random put them), 11 on the 30-tile board', () => {
  const base = FX.fullGame(4).hexes, std = TB.standardPorts(base);
  assert.strictEqual(std.length, 18);
  assert.deepStrictEqual(count(std.map(p => p.type)), { '3:1': 8, wood: 2, brick: 2, sheep: 2, wheat: 2, ore: 2 });
  assert.strictEqual(new Set(std.map(p => p.vertex)).size, 18, 'no corner serves two harbours');
  const coast = new Set(TB.coastEdges(base));
  harbours(std).forEach(h => assert.ok(coast.has(h.e), `${h.e} is a coast edge`));
  assert.deepStrictEqual(std.map(p => p.vertex).sort(), TB.randomBoard(5).ports.map(p => p.vertex).sort(), 'same places as a Random board');
  // the beginner board's order of types, as in Online play
  const beg = E.newGame([{}, {}, {}], { board: 'beginner' }, 1);
  const key = (h, v) => TB.cornerKey(base[h], E.G.hexVerts[h].indexOf(v));
  const online = beg.ports.map(pt => { const h = E.G.E[pt.e].hexes[0]; return E.G.E[pt.e].v.map(v => key(h, v)).sort().join('|') + (pt.type === 'any' ? '3:1' : pt.type); });
  assert.deepStrictEqual(harbours(std).map(h => h.e + h.type).sort(), online.sort());
  // a board moved or built in another tile order gives the same harbours
  const shifted = base.slice().reverse().map((h, i) => ({ ...h, id: i, x: h.x + 3 * 40 * Math.sqrt(3), y: h.y + 120 }));
  assert.strictEqual(harbours(TB.standardPorts(shifted)).length, 9);
  const big = FX.bigHexes(3), stdBig = TB.standardPorts(big), coastBig = new Set(TB.coastEdges(big));
  assert.strictEqual(coastBig.size, 38);
  assert.strictEqual(stdBig.length, 22);
  assert.deepStrictEqual(count(stdBig.map(p => p.type)), { '3:1': 10, wood: 2, brick: 2, sheep: 4, wheat: 2, ore: 2 });
  assert.strictEqual(new Set(stdBig.map(p => p.vertex)).size, 22);
  harbours(stdBig).forEach(h => assert.ok(coastBig.has(h.e)));
});

test('a game saved before cities and edge harbours still loads; cities and harbour pairs are kept', () => {
  const old = FX.fullGame(4); // ports as the old page saved them: one entry per corner, no pairing
  const legacy = { ...old, ports: TB.randomBoard(77).ports.map(p => ({ vertex: p.vertex, type: p.type })) };
  const store = fakeStore();
  store.setItem(TB.SAVE_KEY, JSON.stringify(legacy));
  const back = TB.load(store);
  assert.ok(back, 'loads');
  assert.strictEqual(back.settlements.length, old.settlements.length);
  assert.ok(back.settlements.every(s => s.city === undefined), 'no cities in an old save');
  assert.strictEqual(back.ports.length, 18);
  assert.ok(back.ports.every(p => typeof p.mate === 'string'), 'old corner pairs are joined into harbours');
  assert.strictEqual(harbours(back.ports).length, 9);
  // a lone old harbour corner (one arm only) is kept as it was
  store.setItem(TB.SAVE_KEY, JSON.stringify({ ...legacy, ports: [legacy.ports[0]] }));
  assert.deepStrictEqual(TB.load(store).ports, [legacy.ports[0]]);
  // new save: cities come back, junk in the flag does not
  const game = FX.fullGame(4, { cities: 1 });
  game.settlements[1].city = 'yes';
  TB.save(game, store);
  const now = TB.load(store);
  assert.strictEqual(now.settlements.filter(s => s.city === true).length, 3, 'four cities saved, one with a junk flag');
  assert.ok(now.settlements.every(s => s.city === undefined || s.city === true));
});

// ---------------------------------------------------------------- Advisor rings = js/advice.js
const need = () => assert.ok(TA, 'js/tracker-advice.js exists and loads');
const seen = (st, seat) => CG.merge(CG.game.publicView(st), CG.game.privateView(st, seat), seat);
// an engine game and the same table in In-person's shape. flip = the 30-tile board lies the other way round
// in In-person (rows instead of columns), so its corners are matched by mirroring.
function table(seed, n) {
  const big = n >= 5, Gm = big ? E.BIG : E.G;
  let st = E.newGame(Array.from({ length: n }, () => ({ kind: 'cpu', level: 'medium' })), { board: 'random', first: 0 }, seed);
  const hexes = Gm.HEXES.map((h, i) => {
    const r = st.hexRes[i], x = big ? h.y : h.x, y = big ? h.x : h.y;
    return { id: i, resource: r < 0 ? 'desert' : E.RES[r], number: r < 0 ? '' : String(st.hexNum[i]), x: 200 + 40 * (x + Math.sqrt(3)), y: 80 + 40 * (y + 3) };
  });
  const key = v => { const h = Gm.V[v].hexes[0], j = Gm.hexVerts[h].indexOf(v); return TB.cornerKey(hexes[h], big ? (9 - j) % 6 : j); };
  const ekey = e => Gm.E[e].v.map(key).sort().join('|');
  const ports = [];
  st.ports.forEach(pt => { const [a, b] = Gm.E[pt.e].v.map(key), type = pt.type === 'any' ? '3:1' : pt.type; ports.push({ vertex: a, type, mate: b }, { vertex: b, type, mate: a }); });
  const sett = [], roads = [];
  const rng = mulberry(seed * 13 + 5);
  const step = () => {
    const p = E.actors(st)[0], a = AI.choose(st, p, rng);
    st = E.apply(st, p, a);
    if (a.t === 'settle') sett.push({ vertex: key(a.v), player: COL[p] });
    if (a.t === 'road') roads.push({ edge: ekey(a.e), player: COL[p] });
    if (a.t === 'city') sett.find(s => s.vertex === key(a.v)).city = true;
  };
  return {
    get st() { return st; }, key, ekey, step,
    until(stop, max = 6000) { for (let i = 0; i < max && !stop(st); i++) step(); return st; },
    tracker: () => ({ hexes, ports, settlements: sett.map(s => ({ ...s })), roads: roads.slice(), colors: COL.slice(0, n).map(c => ({ c, name: '' })) }),
  };
}
const keysOf = (t, a) => ({ gold: a.gold.map(t.key), silver: a.silver.map(t.key), opp: a.opp.map(x => ({ p: COL[x.p], v: t.key(x.v) })),
  goldEdges: a.goldEdges.map(t.ekey), silverEdges: a.silverEdges.map(t.ekey) });
const pick = (r, ks) => Object.fromEntries(ks.map(k => [k, r[k]]));

test('rings in the start phase are exactly what Online play shows (same module), 19-tile and 30-tile boards', () => {
  need();
  let checked = 0;
  for (const n of [3, 4, 6]) for (let seed = 1; seed <= 3; seed++) {
    const t = table(seed, n);
    // every step of the snake: the colour whose turn it is, town then road
    for (let s = 0; s < 2 * n; s++) for (const sub of ['settle', 'road']) {
      t.until(x => x.phase !== 'setup' || (x.step === s && x.sub === sub));
      if (t.st.phase !== 'setup') break;
      const seat = t.st.order[s], want = keysOf(t, AD.setup(seen(t.st, seat), seat));
      const got = TA.advise(t.tracker(), COL[seat], {});
      assert.deepStrictEqual(pick(got, Object.keys(want)), want, `${n} players, seed ${seed}, step ${s} ${sub}`);
      if (sub === 'settle') assert.ok(got.gold.length >= 1 && got.silver.length >= 1, 'a gold and a silver corner');
      else assert.ok(got.goldEdges.length === 1 && got.silverEdges.length === 1, 'a gold and a silver road');
      checked++;
    }
  }
  assert.ok(checked >= 9 * 2 * 3, `checked ${checked} positions`);
});

test('rings later in the game: next town / city and best roads match Online play; cities count', () => {
  need();
  let checked = 0, cities = 0;
  for (const n of [4, 6]) for (let seed = 1; seed <= 4; seed++) {
    const t = table(seed, n);
    t.until(s => s.phase === 'main' && s.turns >= 14 + seed);
    if (t.st.phase !== 'main') continue;
    for (let seat = 0; seat < n; seat++) {
      const g = seen(t.st, seat), ups = AD.upgrades(g, seat);
      const want = { gold: [], silver: [], goldCity: [], silverCity: [] };
      ups.slice(0, 2).forEach((u, i) => { want[(i ? 'silver' : 'gold') + (u.kind === 'city' ? 'City' : '')].push(t.key(u.v)); });
      const got = TA.advise(t.tracker(), COL[seat], {});
      assert.deepStrictEqual(pick(got, Object.keys(want)), want, `${n} players, seed ${seed}, seat ${seat}`);
      assert.deepStrictEqual(got.goldEdges.concat(got.silverEdges), [], 'no road rings outside Road mode');
      cities += got.goldCity.length + got.silverCity.length;
      // Road mode: the two best legal edges (skipped when Longest Road is tied, which In-person cannot know)
      const L = t.st.roadLen, top = Math.max(...L), tied = L.filter(x => x === top).length > 1 && top >= 5;
      if (!tied) {
        const r = AD.roads(g, seat, E.legalRoads(g, seat));
        const road = TA.advise(t.tracker(), COL[seat], { roadMode: true });
        assert.deepStrictEqual([road.goldEdges, road.silverEdges], [r.slice(0, 1).map(x => t.ekey(x.e)), r.slice(1, 2).map(x => t.ekey(x.e))], `roads ${n}p seed ${seed} seat ${seat}`);
      }
      checked++;
    }
  }
  assert.ok(checked >= 20, `checked ${checked} seats`);
  assert.ok(cities >= 3, `some suggestions are "make this town a city" (${cities})`);
});

test('rings follow the picked colour whatever the order pieces were entered in; nothing to say = no rings', () => {
  need();
  const base = FX.fullGame(4, { more: 0 });
  // nobody has placed: the picked colour gets a gold pair and a silver pair of open corners
  const empty = { ...base, settlements: [], roads: [] };
  for (const c of ['red', 'orange']) {
    const a = TA.advise(empty, c, {});
    assert.strictEqual(a.gold.length, 2, `${c}: gold pair`); assert.strictEqual(a.silver.length, 2);
    assert.ok(a.opp.every(x => x.p !== c));
  }
  // one town and no road yet: road rings touch that town
  const one = { ...empty, settlements: [base.settlements[0]] };
  const r = TA.advise(one, base.settlements[0].player, {});
  assert.ok(r.goldEdges[0].split('|').includes(base.settlements[0].vertex));
  assert.deepStrictEqual(r.gold, []);
  // opponents already done are not predicted again: only colours still short of a town get a dashed ring
  const late = { ...empty, settlements: base.settlements.filter(s => s.player !== 'red'), roads: base.roads.filter(x => x.player !== 'red') };
  assert.deepStrictEqual(TA.advise(late, 'red', {}).opp, [], 'everyone else has both towns: no predictions');
  // a colour that is not playing, or a board with no numbers: nothing
  assert.deepStrictEqual(TA.advise(base, 'pink', {}), TA.NONE);
  assert.deepStrictEqual(TA.advise({ ...empty, hexes: base.hexes.map(h => ({ ...h, resource: '', number: '' })) }, 'red', {}), TA.NONE);
  // a hand-built odd shape (7 tiles) works too
  const few = { ...empty, hexes: base.hexes.slice(0, 7), ports: [] };
  assert.strictEqual(TA.advise(few, 'red', {}).gold.length, 2);
});
