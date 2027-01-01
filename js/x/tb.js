// Variants and scenarios (key tb): docs/expansions/tb-spec.md. Rules only; computer player: tb-ai.js, page: tb-ui.js.
// Options (st.rules.x.tb): friendly, harbour, events, two = small variants, any together;
// scenario = 'none' | 'fish' | 'rivers' | 'caravans' | 'attack' | 'traders', one at a time.
// State (st.x.tb): only the parts that are on have a key. Parts: 0 data, 1 friendly robber, 2 harbour master, 3 event
// cards, 4 two players, 5 fishermen, 6 rivers (and gold), 7 caravans, 8 barbarian attack, 9 traders, 10 plugging in.
(function (root) {
  'use strict';
  const node = typeof module !== 'undefined' && module.exports;
  const E = node ? require('../engine.js') : root.CatanEngine;
  const { TILE, fail, log } = E;

  // ============================================================ 0. data
  const LAKE = -30, SWAMP = -31, OASIS = -32, CASTLE = -33, QUARRY = -34, GLASS = -35;
  const SCENARIOS = ['none', 'fish', 'rivers', 'caravans', 'attack', 'traders'];
  const NAME = { fish: 'Fishermen', rivers: 'Rivers', caravans: 'Caravans', attack: 'Barbarian attack', traders: 'Traders' };
  const GOAL = { none: 10, fish: 10, rivers: 10, caravans: 12, attack: 12, traders: 13 };
  // [3-4 players (E.G), 5-6 players (E.BIG)]
  const PORTS = [[0, 3, 17, 38, 61, 69, 66, 49, 18], [45, 79, 97, 105, 90, 63, 29, 11, 0, 5, 18]];
  const PORT_TYPES = [['any', 'any', 'any', 'any', 'wood', 'brick', 'sheep', 'wheat', 'ore'], ['any', 'any', 'any', 'any', 'any', 'wood', 'brick', 'sheep', 'sheep', 'wheat', 'ore']];
  const LAND = [[4, 3, 4, 4, 3], [6, 5, 6, 6, 5]];
  const NUMS = [[2, 3, 3, 4, 4, 5, 5, 6, 6, 8, 8, 9, 9, 10, 10, 11, 11, 12],
    [2, 2, 3, 3, 3, 4, 4, 4, 5, 5, 5, 6, 6, 6, 8, 8, 8, 9, 9, 9, 10, 10, 10, 11, 11, 11, 12, 12]];
  const INNER = [[4, 5, 8, 9, 10, 13, 14], [4, 5, 8, 9, 10, 13, 14, 15, 16, 19, 20, 21, 24, 25]];
  // fishing grounds: c = the three corners, ce = the two coast edges
  const GROUNDS = [[{ c: [0, 4, 1], ce: [1, 2] }, { c: [15, 20, 26], ce: [22, 32] }, { c: [32, 37, 42], ce: [48, 53] },
    { c: [48, 51, 52], ce: [67, 68] }, { c: [38, 43, 47], ce: [54, 62] }, { c: [3, 7, 11], ce: [6, 10] }],
  [{ c: [36, 44, 52], ce: [56, 68] }, { c: [60, 61, 68], ce: [87, 91] }, { c: [74, 75, 78], ce: [104, 106] }, { c: [72, 73, 77], ce: [99, 103] },
    { c: [27, 35, 43], ce: [40, 52] }, { c: [11, 18, 19], ce: [17, 21] }, { c: [1, 4, 5], ce: [2, 4] }, { c: [0, 3, 2], ce: [1, 3] }]];
  const GROUND_NUMS = [[4, 5, 6, 8, 9, 10], [4, 5, 5, 6, 8, 9, 9, 10]];
  const LAKE_NUMS = [[2, 3, 11, 12], [4, 10]];
  const FISH = [[11, 10, 8], [15, 15, 13]]; // tokens of 1, 2 and 3 fish
  const FISH_COST = { fishRobber: 2, fishSteal: 3, fishCard: 4, fishRoad: 5, fishDev: 7 };
  const RIVERS = [[{ tiles: [[3, 4], [8, 1], [13, 2], [17, SWAMP]], sites: [25, 42, 57, 68] }, { tiles: [[5, 4], [10, 1], [15, SWAMP]], sites: [29, 46, 53] }],
    [{ tiles: [[13, 4], [19, 1], [24, 2], [28, SWAMP]], sites: [26, 38, 51, 52] }, { tiles: [[8, 4], [4, 1], [1, SWAMP]], sites: [35, 46, 45] },
      { tiles: [[15, 4], [16, 2], [17, 2]], sites: [77, 98, 106] }]];
  const RIVER_REST = [[4, 1, 2, 4, 1], [6, 3, 3, 6, 2]];
  const OASES = [[9], [8, 21]];
  const STARTS = [[{ e: 26, from: 23, to: 17 }, { e: 29, from: 24, to: 19 }, { e: 51, from: 35, to: 40 }],
    [{ e: 13, from: 14, to: 7 }, { e: 47, from: 30, to: 38 }, { e: 31, from: 23, to: 24 }, { e: 60, from: 48, to: 40 }, { e: 94, from: 64, to: 71 }, { e: 78, from: 57, to: 58 }]];
  const WAGONS = [22, 33];
  const ATTACK = [{ nums: [3, 8, 0, 9, 4, 5, 10, 12, 6, 10, 8, 11, 4, 9, 3, 5, 0, 6, 2], desert: [2], castle: [16], coast: [12, 7, 3, 0, 1, 6, 11, 15, 18, 17],
    coastKinds: [2, 2, 3, 2, 1], innerKinds: [1, 1, 1, 2, 2], barb: 36 },
  { nums: [12, 9, 3, 4, 5, 10, 8, 5, 11, 6, 3, 0, 0, 8, 10, 4, 6, 0, 0, 3, 8, 11, 9, 6, 4, 9, 10, 2, 5, 11], desert: [11, 18], castle: [12, 17],
    coast: [7, 3, 0, 1, 2, 6, 22, 26, 29, 28, 27, 23], coastKinds: [3, 3, 2, 2, 2], innerKinds: [2, 2, 3, 4, 3], barb: 48 }];
  const SIDES = { 1: 5, 2: 0, 3: 1, 4: 4, 5: 3, 6: 2 }; // die -> side of a tile; 1 and 6, 2 and 5, 3 and 4 lie opposite
  const MAX_KNIGHTS = 6;
  const MAP37 = E.mapBoard(['   q a a g', '  a d a a a', ' a a a a a a', 'g a a c a a q', ' a a a a a a', '  a a a d a', '   q a a g']);
  const TRADE = [
    { tiles: [{ h: 7, k: 'castle' }, { h: 2, k: 'quarry' }, { h: 18, k: 'glass' }], closed: [39, 33, 23, 5, 9, 4, 65, 71, 70], barb: [14, 41, 52], land: [4, 3, 3, 3, 3], nums: NUMS[0].filter(n => n !== 2 && n !== 12), each: 6 },
    { tiles: [{ h: 18, k: 'castle' }, { h: 0, k: 'quarry' }, { h: 21, k: 'quarry' }, { h: 33, k: 'quarry' }, { h: 3, k: 'glass' }, { h: 15, k: 'glass' }, { h: 36, k: 'glass' }],
      closed: [8, 0, 1, 123, 131, 130], barb: [19, 72, 107], land: LAND[1], each: 9, ports: [2, 7, 28, 90, 123, 129, 124, 103, 62, 29, 8],
      nums: [0, 6, 10, 0, 4, 0, 3, 12, 8, 3, 5, 10, 5, 9, 11, 0, 8, 12, 0, 2, 6, 0, 11, 9, 4, 9, 5, 3, 6, 2, 11, 0, 4, 0, 10, 8, 0] }];
  const TRADE_CODE = { castle: CASTLE, quarry: QUARRY, glass: GLASS };
  const WANTS = { castle: ['glass', 'marble'], quarry: ['tools'], glass: ['sand'] };
  const GIVES = { castle: ['tools', 'sand'], quarry: ['marble', 'sand'], glass: ['glass', 'tools'] };
  // the wagon track, by column 1-5
  const TRACK = { mp: [0, 4, 5, 6, 7, 7], off: [0, 7, 6, 5, 4, 3], gold: [0, 1, 2, 3, 4, 5], cost: [null, null, [1, 0, 1, 0, 1], [1, 0, 1, 0, 1], [2, 0, 1, 0, 1], [2, 0, 1, 0, 1]] };
  // event cards: number, event ('' = none)
  const EVENTS = [].concat([3, 4, 5, 5, 6, 6, 8, 8, 8, 8, 9, 9, 9, 10, 10, 11].map(n => ({ n, k: '' })),
    Array.from({ length: 6 }, () => ({ n: 7, k: 'seven' })),
    [[6, 'sick'], [8, 'sick'], [6, 'quake'], [6, 'give'], [5, 'joust'], [5, 'trade'], [9, 'calm'], [12, 'calm'], [4, 'flee'], [4, 'flee'], [10, 'help'], [11, 'help'], [3, 'war'], [2, 'plenty']].map(([n, k]) => ({ n, k })));

  // ---- small helpers
  const O = st => st.rules.x.tb, S = st => st.x.tb, sc = st => st.rules.x.tb.scenario;
  const big = st => (st.rules.big ? 1 : 0);
  const isReal = (st, p) => st.players[p].kind !== 'none';
  const real = st => st.players.map((_, i) => i).filter(i => isReal(st, i));
  const inOrder = (st, from, list) => { const L = list || real(st); return L.slice().sort((a, b) => ((a - from + st.n) % st.n) - ((b - from + st.n) % st.n)); };
  const pub = (st, p) => E.publicVP(st, p);
  const cards = (st, p) => E.sum(st.players[p].res);
  const kindsLeft = st => [0, 1, 2, 3, 4].filter(r => st.bank[r] > 0);
  const tilesOf = (st, codes) => st.hexRes.map((r, h) => (codes.includes(r) ? h : -1)).filter(h => h >= 0);
  const deserts = st => tilesOf(st, [TILE.DESERT, SWAMP]);
  const spread = (st, counts) => E.shuffle(st, [].concat(...counts.map((c, r) => Array(c).fill(r))));
  const same = (l, a) => Object.keys(l).every(k => k === 't' || JSON.stringify(l[k]) === JSON.stringify(a[k]));
  // a move with a plain reason when it is refused; what gets applied is always one of the listed moves
  function mv(def) {
    return Object.assign({}, def, { free: true, apply(st, p, a, d) {
      const why = def.why && def.why(st, p, a, d); if (why) fail(why);
      const m = def.list(st, p, d).find(l => same(l, a)); if (!m) fail(def.no || 'You can\'t do that now');
      return def.apply(st, p, m, d);
    } });
  }
  // cards taken from a hand at random. Everybody may know who and how many; which ones only the two of them (mine).
  function snatch(st, p, from, why, count) {
    const got = []; for (let i = 0; i < (count || 1) && cards(st, from) > 0; i++) got.push(E.steal(st, from, p));
    log(st, { k: 'tb.steal', p, from, c: got.length, why });
    S(st).last = { n: st.logN, p, from, cards: got };
  }
  // the numbers, 6 and 8 never on touching tiles
  function dealNums(st, g, tiles, nums) {
    const red = E.shuffle(st, nums.filter(n => n === 6 || n === 8)), rest = E.shuffle(st, nums.filter(n => n !== 6 && n !== 8)), out = g.HEXES.map(() => 0);
    for (let t = 0; t < 1000; t++) {
      const order = E.shuffle(st, tiles.slice()), on = [];
      for (const h of order) if (on.length < red.length && !on.some(o => g.hexAdj[h].includes(o))) on.push(h);
      if (on.length < red.length) continue;
      on.forEach((h, i) => { out[h] = red[i]; }); order.filter(h => !on.includes(h)).forEach((h, i) => { out[h] = rest[i]; });
      return out;
    }
    throw new Error('No place for the numbers');
  }

  function dealBoard(next, st, n, R) {
    const s = R.x.tb.scenario; if (s === 'none') return next();
    const b = R.big ? 1 : 0, own = s === 'traders' && b, g = own ? E.geoOf(MAP37.desc) : b ? E.BIG : E.G, all = g.HEXES.map((_, h) => h);
    const res = all.map(() => null); let nums = null, robber = -1;
    const fill = (tiles, counts) => { const k = spread(st, counts); tiles.forEach((h, i) => { res[h] = k[i]; }); };
    const free = () => all.filter(h => res[h] === null), land = () => all.filter(h => res[h] >= 0);
    if (s === 'fish' || s === 'caravans') {
      const at = s === 'fish' ? E.shuffle(st, INNER[b].slice()).slice(0, b + 1) : OASES[b];
      at.forEach(h => { res[h] = s === 'fish' ? LAKE : OASIS; });
      fill(free(), LAND[b]); nums = dealNums(st, g, land(), NUMS[b]);
    } else if (s === 'rivers') {
      RIVERS[b].forEach(r => r.tiles.forEach(([h, k]) => { res[h] = k; }));
      fill(free(), RIVER_REST[b]); nums = dealNums(st, g, land(), b ? NUMS[1] : NUMS[0].filter(x => x !== 2)); robber = b ? 28 : 17;
    } else if (s === 'attack') {
      const A = ATTACK[b]; A.desert.forEach(h => { res[h] = TILE.DESERT; }); A.castle.forEach(h => { res[h] = CASTLE; });
      fill(A.coast, A.coastKinds); fill(INNER[b], A.innerKinds); nums = A.nums.slice();
    } else {
      const T = TRADE[b]; T.tiles.forEach(t => { res[t.h] = TRADE_CODE[t.k]; });
      if (own) MAP37.at.d.forEach(h => { res[h] = TILE.DESERT; });
      fill(free(), T.land); nums = own ? T.nums.slice() : dealNums(st, g, land(), T.nums);
    }
    const types = E.shuffle(st, PORT_TYPES[b].slice()), at = own ? TRADE[1].ports : PORTS[b];
    const out = { res, nums, ports: at.map((e, i) => ({ e, type: types[i] })), robber };
    if (own) out.desc = MAP37.desc;
    return out;
  }

  // ============================================================ 1. friendly robber
  const guarded = (st, p, h) => E.geo(st).hexVerts[h].some(v => { const o = st.vOwner[v]; return o >= 0 && o !== p && isReal(st, o) && pub(st, o) <= 2; });
  function robberTo(next, st, p) {
    if (!O(st).friendly) return next();
    const all = st.hexRes.map((_, h) => h).filter(h => h !== st.robber && E.isLand(st, h)), ok = all.filter(h => !guarded(st, p, h));
    if (ok.length) return ok;
    return deserts(st).filter(h => h !== st.robber); // everybody near every tile is protected: home, or it stays there
  }

  // ============================================================ 2. harbour master
  function harbourPoints(st, p) {
    if (!isReal(st, p)) return 0;
    const g = E.geo(st), on = new Set(); st.ports.forEach(t => g.E[t.e].v.forEach(v => on.add(v)));
    let n = 0; on.forEach(v => { if (st.vOwner[v] === p && !lost(st, v)) n += Math.min(2, st.vLevel[v]); }); return n;
  }
  const harbourTowns = (st, p) => { const g = E.geo(st), on = new Set(); st.ports.forEach(t => g.E[t.e].v.forEach(v => on.add(v))); return [...on].filter(v => st.vOwner[v] === p && !lost(st, v)).length; };
  function countHarbours(st) {
    const H = S(st).harbour; if (!H) return;
    const pts = st.players.map((_, p) => harbourPoints(st, p)), max = Math.max(...pts), from = H.p;
    const top = pts.map((x, p) => p).filter(p => pts[p] === max);
    if (max < 3) H.p = -1; else if (!(H.p >= 0 && pts[H.p] === max)) H.p = top.length === 1 ? top[0] : -1;
    H.n = H.p >= 0 ? pts[H.p] : 0;
    if (H.p !== from) log(st, { k: 'tb.harbour', p: H.p, from, c: H.n });
  }

  // ============================================================ 3. event cards
  function stack(st) { const a = E.shuffle(st, EVENTS.map(c => ({ n: c.n, k: c.k }))); return a.slice(0, 5).concat([{ n: 0, k: 'year' }], a.slice(5)); }
  function drawEvent(st) {
    const V = S(st).ev;
    for (;;) {
      const c = V.deck.pop();
      if (c.k === 'year') { V.deck = stack(st); V.out = Array(13).fill(0); log(st, { k: 'tb.year', p: st.turn }); continue; }
      V.out[c.n]++; V.card = c; return c.n;
    }
  }
  const brokenOf = (st, p) => (S(st).ev ? S(st).ev.broken.filter(e => st.eOwner[e] === p) : []);
  const isBroken = (st, e) => !!S(st).ev && S(st).ev.broken.includes(e);
  const soundRoads = (st, p) => st.eOwner.map((o, e) => (o === p && !isBroken(st, e) ? e : -1)).filter(e => e >= 0);
  // the seats with the most of something (nobody when that is 0)
  const mostOf = (st, f) => { const L = real(st), a = L.map(p => f(p)), m = Math.max(...a); return m > 0 ? L.filter((p, i) => a[i] === m) : []; };
  const alone = L => (L.length === 1 ? L[0] : -1);
  const knightsOf = (st, p) => (S(st).attack ? S(st).attack.knights.filter(k => k.p === p).length : st.players[p].knights);
  function startEvent(st, k) {
    const s = sc(st), turn = st.turn; if (!k || k === 'seven' || k === 'sick') return;
    log(st, { k: 'tb.event', p: turn, ev: k });
    const all = f => { const left = {}; real(st).filter(f).forEach(p => { left[p] = 1; }); return left; };
    if (k === 'quake') E.ask(st, 'tb.quake', { left: all(p => soundRoads(st, p).length > 0) });
    else if (k === 'give') { S(st).ev.give = {}; E.ask(st, 'tb.give', { left: all(p => cards(st, p) > 0) }); }
    else if (k === 'joust') E.ask(st, 'tb.pick', { q: inOrder(st, turn, mostOf(st, p => knightsOf(st, p))), why: k });
    else if (k === 'calm') E.ask(st, 'tb.pick', { q: inOrder(st, turn, mostOf(st, p => harbourTowns(st, p))), why: k });
    else if (k === 'plenty') E.ask(st, 'tb.pick', { q: inOrder(st, turn), why: k });
    else if (k === 'trade' || k === 'war') {
      const holder = k === 'war' ? (s === 'attack' ? -1 : st.army.p) : (s === 'traders' ? -1 : st.longest.p);
      const p = holder >= 0 ? holder : alone(mostOf(st, q => (k === 'war' ? knightsOf(st, q) : st.eOwner.filter(o => o === q).length + innerOf(st, q))));
      if (p >= 0 && isReal(st, p)) E.ask(st, 'tb.steal', { p, why: k });
    } else if (k === 'help') { const m = Math.max(...real(st).map(p => pub(st, p))); E.ask(st, 'tb.help', { q: inOrder(st, turn, real(st).filter(p => pub(st, p) === m && cards(st, p) > 0)) }); }
    else if (k === 'flee' && s !== 'attack' && s !== 'traders') toDesert(st);
  }
  function toDesert(st) { // the robber goes home, nobody is robbed
    const d = deserts(st), h = d.includes(st.robber) ? st.robber : d.length ? d[0] : -1;
    if (h !== st.robber) { E.moveRobber(st, h); log(st, { k: 'tb.home', p: st.turn, h }); }
  }
  // a number for the dice: from the cards or from two dice
  function rollDice(next, st) {
    const s = S(st), reroll = sc(st) === 'traders' && !st.rules.big;
    if (s.ev) { let n; do n = drawEvent(st); while (reroll && (n === 2 || n === 12)); const a = Math.max(1, n - 6); return [a, n - a]; }
    for (;;) { // two players: the second roll differs from the first; traders: no 2 or 12
      const d = next(), t = d[0] + d[1];
      if (reroll && (t === 2 || t === 12)) continue;
      if (s.two && s.two.rolls.length === 1 && s.two.rolls[0] === t) continue;
      return d;
    }
  }

  // ============================================================ 4. two players
  const other = (st, p) => real(st).find(q => q !== p);
  const price = (st, p) => (pub(st, p) > pub(st, other(st, p)) ? 2 : 1);
  function addTokens(st, p, n) { const T = S(st).two; if (!T || S(st).fish || !isReal(st, p)) return; const k = Math.min(n, T.stock); if (k > 0) { T.stock -= k; T.tokens[p] += k; log(st, { k: 'tb.token', p, c: k }); } }
  const coastal = (st, v) => { const H = E.geo(st).V[v].hexes; return H.length < 3 || H.some(h => E.isSea(st, h)); };
  function townTokens(st, p, v) {
    const H = E.geo(st).V[v].hexes.map(h => st.hexRes[h]); let n = coastal(st, v) ? 1 : 0;
    if (H.some(r => r === TILE.DESERT || r === SWAMP || r === OASIS)) n += 2;
    if (sc(st) === 'traders' && H.some(r => r <= CASTLE && r >= GLASS)) n += 1;
    if (n) addTokens(st, p, n);
  }
  const payTokens = (st, p) => { const T = S(st).two, n = price(st, p); T.tokens[p] -= n; T.stock += n; T.spent = true; return n; };
  const tokenWhy = (st, p) => { const T = S(st).two; return !T || S(st).fish ? 'Not in this game' : T.spent ? 'You already used tokens this turn' : T.tokens[p] < price(st, p) ? 'Need ' + price(st, p) + ' token' + (price(st, p) > 1 ? 's' : '') : null; };
  function armyAfter(st) { // a played knight was given back
    const h = st.army.p, K = st.players.map(P => P.knights), max = Math.max(...K), top = K.map((_, p) => p).filter(p => K[p] === max);
    if (h >= 0 && K[h] >= 3 && K[h] === max && top.length === 1) { st.army.size = K[h]; return; }
    st.army = max >= 3 && top.length === 1 ? { p: top[0], size: max } : { p: -1, size: 0 };
    if (st.army.p !== h) log(st, { k: 'army', p: st.army.p, from: h });
  }
  // where a neutral piece may go after p built `what`
  function neutralSpots(st, what) {
    const g = E.geo(st), N = st.players.map((_, i) => i).filter(i => !isReal(st, i)), out = [];
    if (what === 'settle') for (const q of N) if (E.settlesLeft(st, q) > 0) for (const v of E.legalSettles(st, q)) out.push({ p: q, v });
    if (what === 'bridge') for (const q of N) if (bridgesOf(st, q) < 3) for (const e of sites(st)) if (joins(st, q, e)) out.push({ p: q, e });
    if (!out.length) for (const q of N) if (E.roadsLeft(st, q) > 0) for (let e = 0; e < g.E.length; e++) if (st.eOwner[e] < 0 && E.roadOk(st, q, e)) out.push({ p: q, e });
    return out;
  }

  // ============================================================ 5. fishermen
  const grounds = st => GROUNDS[big(st)];
  const fishOf = (st, p) => { const F = S(st).fish, h = F.have[p]; return Array.isArray(h) ? h : (S(st).me && S(st).me.fish) || [0, 0, 0]; };
  const tokens = a => a[0] + a[1] + a[2], fishSum = a => a[0] + 2 * a[1] + 3 * a[2];
  const fishCost = (st, p, what) => FISH_COST[what] - (S(st).two && pub(st, p) < pub(st, other(st, p)) ? 1 : 0);
  // the tokens that pay `cost`: least wasted, then as many small ones as possible; null = not enough
  function fishPay(have, cost) {
    let best = null;
    for (let a = 0; a <= have[0]; a++) for (let b = 0; b <= have[1]; b++) for (let c = 0; c <= have[2]; c++) {
      const sum = a + 2 * b + 3 * c; if (sum < cost) continue;
      const k = [sum - cost, -(a + b + c)]; if (!best || k[0] < best.k[0] || (k[0] === best.k[0] && k[1] < best.k[1])) best = { k, use: [a, b, c] };
    }
    return best && best.use;
  }
  function spendFish(st, p, what) { const F = S(st).fish, use = fishPay(F.have[p], fishCost(st, p, what)); use.forEach((c, i) => { F.have[p][i] -= c; F.used[i] += c; }); return use; }
  function drawFish(st, p) {
    const F = S(st).fish;
    if (!F.pile.length) { F.pile = E.shuffle(st, [].concat(...F.used.map((c, i) => Array(c).fill(i + 1)))); F.used = [0, 0, 0]; }
    if (!F.pile.length) return false;
    const x = F.pile.pop(); if (x === 'boot') { F.boot = p; log(st, { k: 'tb.boot', p, from: -1 }); } else F.have[p][x - 1]++;
    return true;
  }
  // how many tokens seat p draws on a roll of t
  function catchOf(st, p, t) {
    const F = S(st).fish, g = E.geo(st), at = v => (st.vOwner[v] === p ? Math.min(2, st.vLevel[v]) : 0); let n = 0;
    F.spots.forEach((s, i) => { if (s.n === t) grounds(st)[i].c.forEach(v => { n += at(v); }); });
    F.lakes.forEach(l => { if (l.nums.includes(t) && !E.blocked(st, l.h)) g.hexVerts[l.h].forEach(v => { n += at(v); }); });
    return n;
  }
  function payFish(st, t) {
    const F = S(st).fish;
    for (const p of inOrder(st, st.turn)) {
      let n = catchOf(st, p, t), got = 0; const want = n;
      while (n > 0 && tokens(F.have[p]) < 7 && drawFish(st, p)) { n--; got++; }
      if (want) log(st, { k: 'tb.catch', p, c: got });
      if (n > 0 && tokens(F.have[p]) >= 7 && !F.swapped[p] && F.pile.length + tokens(F.used) > 0) E.ask(st, 'tb.swapFish', { p });
    }
  }
  const fishWhy = (st, p, what) => { if (!S(st).fish) return 'Not in this game'; const c = fishCost(st, p, what); return fishSum(fishOf(st, p)) < c ? 'Need ' + c + ' fish' : null; };
  const fishOk = (st, p, what) => !fishWhy(st, p, what);

  // ============================================================ 6. rivers, and the gold of parts 6, 8 and 9
  const sites = st => [].concat(...RIVERS[big(st)].map(r => r.sites));
  const riverTiles = st => [].concat(...RIVERS[big(st)].map(r => r.tiles.map(t => t[0])));
  const isSite = (st, e) => sc(st) === 'rivers' && sites(st).includes(e);
  const bridgesOf = (st, p) => S(st).rivers.bridges.filter(e => st.eOwner[e] === p).length;
  // may p's bridge go on site e: next to an own building, or an own sound road or bridge not cut off by somebody's building
  function joins(st, p, e) {
    if (st.eOwner[e] >= 0) return false; const g = E.geo(st);
    return g.E[e].v.some(v => st.vOwner[v] === p || (E.pass(st, p, v) && g.V[v].edges.some(f => f !== e && st.eOwner[f] === p && !isBroken(st, f))));
  }
  const onRiver = (st, hexes) => hexes.some(h => riverTiles(st).includes(h));
  function wealth(st, p) { // points for being richest or poorest
    const L = real(st), a = L.map(q => S(st).gold[q]), x = S(st).gold[p], max = Math.max(...a), out = [];
    if (x === max && a.filter(y => y === max).length === 1) out.push(['Richest', 1]);
    if (x === Math.min(...a)) out.push(['Poorest', -2]);
    return out;
  }
  const goldBuyWhy = (st, p) => (!S(st).gold ? 'Not in this game' : S(st).goldBuys[p] >= 2 ? 'Only two a turn' : S(st).gold[p] < 2 ? 'Need 2 gold' : null);

  // ============================================================ 7. caravans
  // every way a wagon may be put down now: { e, from, to } (to = the caravan's new front)
  function places(st) {
    const C = S(st).caravans, g = E.geo(st), on = new Set(C.wagons.map(w => w.e)), left = new Set(C.wagons.map(w => w.from)), out = [], seen = new Set();
    const add = w => { const k = w.e + ':' + w.from; if (!on.has(w.e) && !seen.has(k)) { seen.add(k); out.push({ e: w.e, from: w.from, to: w.to }); } };
    STARTS[big(st)].forEach(add);
    for (const w of C.wagons) if (!left.has(w.to)) for (const e of g.V[w.to].edges) add({ e, from: w.to, to: g.E[e].v[0] === w.to ? g.E[e].v[1] : g.E[e].v[0] });
    return out;
  }
  const wagonsAt = (st, v) => { const on = S(st).caravans.wagons; return on.filter(w => w.from === v || w.to === v).length; };
  function startBids(st, p) { if (S(st).caravans.left > 0 && places(st).length) E.ask(st, 'tb.bid', { p, q: inOrder(st, p), bids: {} }); }
  function countBids(st, d) { // everybody has bid
    const C = S(st).caravans, votes = {}; let total = 0; for (const q of Object.keys(d.bids)) { votes[q] = d.bids[q][0] + d.bids[q][1]; total += votes[q]; }
    const order = inOrder(st, d.p), best = order.slice().sort((a, b) => votes[b] - votes[a])[0], major = votes[best] > total - votes[best];
    if (S(st).two) return E.ask(st, 'tb.wagon', { q: (major ? [best, best] : order).slice(0, C.left), last: null });
    if (major) return E.ask(st, 'tb.wagon', { q: [best], last: null });
    if (!total) return E.ask(st, 'tb.wagon', { q: [d.p], last: null });
    E.ask(st, 'tb.vote', { p: d.p, q: order.filter(q => votes[q] > 0), votes, on: [] });
  }
  function countVotes(st, d) {
    const by = {}; d.on.forEach(o => { const k = o.e + ':' + o.from; by[k] = (by[k] || 0) + d.votes[o.p]; });
    const top = Math.max(...Object.values(by)), L = Object.keys(by).filter(k => by[k] === top);
    if (L.length === 1) { const [e, from] = L[0].split(':').map(Number); return putWagon(st, -1, { e, from }); }
    const most = Math.max(...Object.values(d.votes)), who = Object.keys(d.votes).filter(q => d.votes[q] === most);
    E.ask(st, 'tb.wagon', { q: [who.length === 1 ? +who[0] : d.p], last: null });
  }
  function putWagon(st, p, a) { // p = -1: the vote decided
    const w = places(st).find(x => x.e === a.e && x.from === a.from); S(st).caravans.wagons.push(w); S(st).caravans.left--;
    log(st, { k: 'tb.wagon', p, e: w.e, from: w.from }); E.updateLongest(st); return w;
  }
  // two wagons in one round (two players) go to different caravans when they can
  const wagonPlaces = (st, d) => { const L = places(st); if (!d.last) return L; const M = L.filter(w => w.from !== d.last.to); return M.length ? M : L; };

  // ============================================================ 8. barbarian attack
  const A0 = st => ATTACK[big(st)];
  const conquered = (st, h) => { const A = S(st).attack; return !!A && A.barb[h] >= 3; };
  function lost(st, v) { return !!S(st).attack && E.geo(st).V[v].hexes.every(h => conquered(st, h)); } // the building on v is conquered
  const nearLost = (st, hexes) => !!S(st).attack && hexes.some(h => conquered(st, h));
  const landing = (st, h) => S(st).attack.barb[h] < 3;
  function putBarb(st, h) { S(st).attack.barb[h]++; if (conquered(st, h)) log(st, { k: 'tb.conquered', p: st.turn, h }); }
  function takeBarb(st, h) { const was = conquered(st, h); S(st).attack.barb[h]--; if (was) log(st, { k: 'tb.freed', p: st.turn, h }); }
  function attack(st, p) {
    const A = S(st).attack; if (A.stock < 1) return;
    const rolls = [], hit = [];
    while (rolls.length < 3) { const t = E.die(st) + E.die(st); if (t !== 7 && !rolls.includes(t)) rolls.push(t); }
    const full = [];
    for (const t of rolls) for (const h of A0(st).coast) if (st.hexNum[h] === t && landing(st, h) && A.stock > 0) { A.stock--; A.barb[h]++; hit.push(h); if (conquered(st, h)) full.push(h); }
    log(st, { k: 'tb.attack', p, rolls, hit }); full.forEach(h => log(st, { k: 'tb.conquered', p, h })); countHarbours(st);
  }
  const castleEdge = (st, e) => E.geo(st).E[e].hexes.some(h => A0(st).castle.includes(h));
  const castleEdges = st => E.geo(st).E.map((_, e) => e).filter(e => castleEdge(st, e));
  const knightOn = (st, e) => S(st).attack.knights.find(k => k.e === e);
  function reach(st, from, max) { // edge -> steps between edges that share a corner
    const g = E.geo(st), d = new Map([[from, 0]]), q = [from];
    for (let i = 0; i < q.length; i++) { const n = d.get(q[i]); if (n < max) for (const v of g.E[q[i]].v) for (const e of g.V[v].edges) if (!d.has(e)) { d.set(e, n + 1); q.push(e); } }
    d.delete(from); return d;
  }
  // seats whose knights may move at the end of p's turn: p, and the neutral colour with two players
  const marchers = (st, p) => (S(st).two ? [p].concat(st.players.map((_, i) => i).filter(i => !isReal(st, i))) : [p]);
  function marches(st, p, d) {
    const A = S(st).attack, out = [], who = marchers(st, p); let must = false;
    for (const k of A.knights) {
      if (!who.includes(k.p) || d.moved.includes(k.e)) continue;
      let any = false;
      for (const [e, n] of reach(st, k.e, st.players[p].res[3] > 0 ? 5 : 3)) if (!knightOn(st, e) && !castleEdge(st, e)) { out.push({ k: k.e, e, w: n > 3 ? 1 : 0 }); any = true; }
      if (any && castleEdge(st, k.e)) must = true;
    }
    if (!must) out.push({ done: 1 });
    return out;
  }
  function comfort(st, p) { if (!isReal(st, p)) return; if (S(st).two) { S(st).gold[p] += 2; addTokens(st, p, 1); } else S(st).gold[p] += 3; } // no prisoner, or a lost knight
  function byDice(st, ps) { // highest die first; ties roll again
    const L = ps.map(p => ({ p, d: [] })), cmp = (a, b) => { for (let i = 0; i < Math.max(a.d.length, b.d.length); i++) { const x = (b.d[i] || 0) - (a.d[i] || 0); if (x) return x; } return 0; };
    for (let t = 0; t < 40; t++) { const open = L.filter(a => L.some(b => b !== a && cmp(a, b) === 0)); if (!open.length) break; open.forEach(a => a.d.push(isReal(st, a.p) ? E.die(st) : 3)); }
    return L.sort(cmp).map(a => a.p);
  }
  function fights(st) {
    const A = S(st).attack, g = E.geo(st);
    for (const h of A0(st).coast) {
      const b = A.barb[h]; if (!b) continue;
      const edges = [0, 1, 2, 3, 4, 5].map(i => E.edgeOf(g, h, i)), K = A.knights.filter(k => edges.includes(k.e)); if (K.length <= b) continue;
      const wasLost = conquered(st, h), num = {}; K.forEach(k => { num[k.p] = (num[k.p] || 0) + 1; });
      const ps = inOrder(st, st.turn, Object.keys(num).map(Number)), got = {}, none = []; ps.forEach(p => { got[p] = 0; });
      if (ps.length === 1) got[ps[0]] = b;
      else if (b < ps.length) byDice(st, ps).forEach((p, i) => { if (i < b) got[p] = 1; else none.push(p); });
      else {
        const each = Math.floor(b / ps.length); ps.forEach(p => { got[p] = each; });
        let rest = b - each * ps.length; const most = Math.max(...ps.map(p => num[p])), top = ps.filter(p => num[p] === most);
        for (const p of top.length > rest ? byDice(st, top) : top) if (rest > 0) { got[p]++; rest--; } else none.push(p);
        while (rest-- > 0) got[top[0]]++;
      }
      ps.forEach(p => { A.pris[p] += got[p]; }); A.barb[h] = 0; none.forEach(p => comfort(st, p));
      const die = E.die(st), out = [SIDES[die], SIDES[7 - die]].map(i => edges[i]), gone = K.filter(k => out.includes(k.e) && isReal(st, k.p));
      gone.forEach(k => { A.knights.splice(A.knights.indexOf(k), 1); comfort(st, k.p); });
      log(st, { k: 'tb.victory', p: st.turn, h, c: b, got, none, die, gone: gone.map(k => ({ p: k.p, e: k.e })), freed: wasLost ? 1 : 0 });
    }
    countHarbours(st);
  }
  function endOfMarch(st, p) { if (S(st).attack.knights.some(k => marchers(st, p).includes(k.p))) E.ask(st, 'tb.march', { p, moved: [] }); else fights(st); }
  function drawCard(st, p) {
    const A = S(st).attack;
    for (let guard = 0; guard < 60; guard++) {
      if (!A.deck.length) { A.deck = E.shuffle(st, A.used); A.used = []; }
      const c = A.deck.pop(); A.used.push(c);
      log(st, { k: 'tb.card', p, card: c });
      if (c === 'C') { if (!A.barb.some(b => b > 0)) continue; E.ask(st, 'tb.capture', { p }); return; } // nobody to take: the next card
      if (c === 'T') { S(st).gold[p] += 2; E.ask(st, 'tb.treason', { p, from: [], held: 0, to: [], step: 0 }); return; }
      E.ask(st, 'tb.knight', { p, own: p, castle: c === 'K' });
      if (S(st).two && !A.first) { A.first = true; const q = st.players.findIndex((_, i) => !isReal(st, i)); E.ask(st, 'tb.knight', { p, own: q, castle: true }); }
      return;
    }
  }
  function knightSpots(st, d) {
    if (S(st).attack.knights.filter(k => k.p === d.own).length >= MAX_KNIGHTS) return [];
    return E.geo(st).E.map((_, e) => e).filter(e => !knightOn(st, e) && (!d.castle || castleEdge(st, e))).map(e => ({ e }));
  }
  function treasonSteps(st, d) {
    const A = S(st).attack, C = A0(st).coast;
    if (d.step < 2) { const L = C.filter(h => A.barb[h] > 0 && !d.from.includes(h)); return L.length ? L.map(h => ({ h })) : A.stock > 0 ? [{ h: -1 }] : []; }
    return d.held > 0 ? C.filter(h => landing(st, h) && !d.from.includes(h) && !d.to.includes(h)).map(h => ({ h })) : [];
  }

  // ============================================================ 9. traders
  // One numbering for the wagon: edge id = board edge, or E.length + 6 * c + i for the inner path from corner i of trade
  // tile c to its middle; node = corner, or V.length + c for that middle.
  const NETS = new Map();
  function net(st) {
    const g = E.geo(st); let N = NETS.get(g); if (N) return N;
    const T = TRADE[big(st)], nE = g.E.length, nV = g.V.length, ends = g.E.map(e => e.v.slice()), at = g.V.map(v => v.edges.slice()), sea = new Set();
    T.tiles.forEach((t, c) => {
      const mid = []; at.push(mid);
      g.hexVerts[t.h].forEach((v, i) => { const id = nE + 6 * c + i; if (g.V[v].edges.every(e => T.closed.includes(e))) { ends.push(null); sea.add(v); return; } ends.push([v, nV + c]); at[v].push(id); mid.push(id); });
    });
    N = { T, nE, nV, ends, at, sea, closed: new Set(T.closed), ids: ends.map((x, id) => (x ? id : -1)).filter(id => id >= 0) };
    NETS.set(g, N); return N;
  }
  const innerOf = (st, p) => (S(st).traders ? S(st).traders.inner.filter(o => o === p).length : 0);
  const roadOwner = (st, id) => { const N = net(st); return id < N.nE ? st.eOwner[id] : S(st).traders.inner[id - N.nE]; };
  const ownInnerAt = (st, p, v) => !!S(st).traders && net(st).at[v].some(id => id >= net(st).nE && roadOwner(st, id) === p);
  const soundAt = (st, p, v) => E.geo(st).V[v].edges.some(e => st.eOwner[e] === p && !isBroken(st, e)) || ownInnerAt(st, p, v);
  function innerPaths(st, p) {
    if (brokenOf(st, p).length || !S(st).traders) return [];
    const N = net(st), I = S(st).traders.inner, out = [];
    N.T.tiles.forEach((t, c) => { for (let i = 0; i < 6; i++) {
      if (I[6 * c + i] !== -1) continue; const v = N.ends[N.nE + 6 * c + i][0];
      if (st.vOwner[v] === p || (E.pass(st, p, v) && soundAt(st, p, v)) || N.at[N.nV + c].some(id => roadOwner(st, id) === p)) out.push({ c, i });
    } });
    return out;
  }
  // what one step of p's wagon over id costs: { mp, gold, to }
  function stepCost(st, p, id) {
    const T = S(st).traders, o = roadOwner(st, id), broken = id < net(st).nE && isBroken(st, id), road = o >= 0 && !broken;
    return { mp: (road ? 1 : 2) + (T.barb.includes(id) ? 2 : 0), gold: road && o !== p ? 1 : 0, to: road && o !== p ? o : -1 };
  }
  const swiftOk = (st, p, d) => d.steps > 0 && !st.devUsed && E.playable(st, p, 'tb.swift') > 0;
  function wagonMoves(st, p, d) {
    const T = S(st).traders, N = net(st), at = T.wagon[p], out = [];
    if (!d.over) {
      for (const id of N.at[at]) { const c = stepCost(st, p, id); if (c.mp <= d.mp && c.gold <= S(st).gold[p]) out.push({ to: N.ends[id][0] === at ? N.ends[id][1] : N.ends[id][0] }); }
      if (!d.wheat && st.players[p].res[3] > 0) out.push({ wheat: 1 });
      if (T.col[p] >= 2) T.barb.forEach((id, b) => { if (N.at[at].includes(id) && !d.tried.includes(b)) out.push({ off: b }); });
    }
    if (swiftOk(st, p, d)) out.push({ swift: 1 });
    out.push({ stay: 1 }); return out;
  }
  function stepWagon(st, p, a, d) {
    const T = S(st).traders, G = S(st).gold, N = net(st);
    if (a.stay) { E.done(st); return; }
    if (a.wheat) { E.take(st, p, 3, 1); E.spend(st, p, 1);d.wheat = true; d.mp += 2; log(st, { k: 'tb.feed', p }); return; }
    if (a.swift) { const P = st.players[p]; P.dev.splice(P.dev.indexOf('tb.swift'), 1); st.devUsed = true; Object.assign(d, { mp: TRACK.mp[T.col[p]], wheat: false, over: false, steps: 0 }); log(st, { k: 'play', p, card: 'tb.swift' }); return; }
    if (a.off !== undefined) {
      const die = E.die(st), ok = die >= TRACK.off[T.col[p]]; d.tried.push(a.off); log(st, { k: 'tb.drive', p, e: T.barb[a.off], die, ok: ok ? 1 : 0 });
      if (ok) E.ask(st, 'tb.push', { p, b: a.off }, { now: true }); return;
    }
    const id = N.at[T.wagon[p]].find(x => N.ends[x].includes(a.to)), c = stepCost(st, p, id), from = T.wagon[p];
    d.mp -= c.mp; d.steps++; T.wagon[p] = a.to;
    if (c.gold) { G[p]--; if (isReal(st, c.to)) G[c.to]++; }
    log(st, { k: 'tb.step', p, from, to: a.to, e: id, pay: c.gold ? c.to : -1 });
    if (a.to >= N.nV) { d.over = true; arrive(st, p, N.T.tiles[a.to - N.nV].k); }
    if (wagonMoves(st, p, d).length === 1) E.done(st); // nothing left but to stop
  }
  function arrive(st, p, k) {
    const T = S(st).traders; let sold = null, took = null;
    if (T.load[p] && WANTS[k].includes(T.load[p])) { sold = T.load[p]; T.load[p] = null; T.done[p]++; S(st).gold[p] += TRACK.gold[T.col[p]]; }
    if (!T.load[p] && T.piles[k].length) { took = T.piles[k].pop(); T.load[p] = took; }
    log(st, { k: 'tb.arrive', p, at: k, sold, took, gold: sold ? TRACK.gold[T.col[p]] : 0 });
  }
  const barbFree = st => { const T = S(st).traders; return net(st).ids.filter(id => !T.barb.includes(id)); };

  // the Road building card of the event and trader games: two steps, each a road, an inner path or a repair
  function freeRoads(st, p) {
    const out = brokenOf(st, p).map(e => ({ fix: e }));
    if (E.roadsLeft(st, p) > 0) { E.legalRoads(st, p).forEach(e => out.push({ e })); innerPaths(st, p).forEach(x => out.push(x)); }
    return out;
  }
  function layPath(st, p, a) { S(st).traders.inner[6 * a.c + a.i] = p; log(st, { k: 'tb.path', p, c: a.c, i: a.i }); E.built(st, p, 'tb.path', net(st).nE + 6 * a.c + a.i); }
  function mend(st, p, e) { const B = S(st).ev.broken; B.splice(B.indexOf(e), 1); log(st, { k: 'tb.repair', p, e }); }

  // ============================================================ 10. plugging in
  const on = {
    rules(R, n, seats) {
      const o = R.x.tb, clash = Object.keys(R.x).filter(k => k !== 'tb');
      for (const k of ['friendly', 'harbour', 'events', 'two']) o[k] = !!o[k];
      if (o.scenario === undefined || o.scenario === null || o.scenario === '') o.scenario = 'none';
      if (!SCENARIOS.includes(o.scenario)) fail(Array.isArray(o.scenario) ? 'Only one scenario at a time' : 'No scenario called ' + o.scenario);
      if (clash.length) fail('Traders & Barbarians can\'t be mixed with another expansion yet');
      if (o.two && n !== 2) fail('The two-player variant needs exactly 2 players');
      if (!o.two && n < 3) fail('Two players need the two-player variant');
      if (o.two) seats.push({ name: 'Neutral 1', kind: 'none' }, { name: 'Neutral 2', kind: 'none' });
    },
    setup(st) { if (O(st).two) for (const [p, v] of [[2, 13], [3, 40]]) { st.vOwner[v] = p; st.vLevel[v] = 1; } },
    placed(st, p, v, step) {
      const s = S(st), second = step >= st.order.length / 2; if (!second) return;
      if (s.attack || s.traders) st.vLevel[v] = 2;
      if (s.traders) s.traders.wagon[p] = v;
      if (s.fish && !s.two && (grounds(st).some(x => x.c.includes(v)) || s.fish.lakes.some(l => E.geo(st).hexVerts[l.h].includes(v)))) { drawFish(st, p); log(st, { k: 'tb.catch', p, c: 1 }); }
    },
    turnStart(st) {
      const s = S(st);
      if (s.gold) s.goldBuys = s.goldBuys.map(() => 0);
      if (s.two) Object.assign(s.two, { spent: false, knight: false, rolls: [] });
      if (s.fish) s.fish.swapped = s.fish.swapped.map(() => false);
      if (s.caravans) { s.caravans.built = false; s.caravans.voted = []; }
      E.checkWin(st); // points that came on somebody else's turn
    },
    rolled(st, t) { const s = S(st); if (s.two) s.two.rolls.push(t); if (s.ev) startEvent(st, s.ev.card.k); },
    produced(st, t) { if (S(st).fish) payFish(st, t); },
    built(st, p, what, at) {
      const s = S(st), setup = st.phase === 'setup', town = what === 'settle' || what === 'city';
      if (s.rivers && isReal(st, p)) {
        if (what === 'road' && onRiver(st, E.geo(st).E[at].hexes)) s.gold[p]++;
        if (what === 'settle' && onRiver(st, E.geo(st).V[at].hexes)) s.gold[p]++;
      }
      if (town) countHarbours(st);
      if (s.two && what === 'settle') townTokens(st, p, at);
      if (setup) return;
      if (s.two && isReal(st, p) && what !== 'city') E.ask(st, 'tb.neutral', { p, what: what === 'settle' ? 'settle' : what === 'tb.bridge' ? 'bridge' : 'road' });
      if (!town) return;
      if (s.caravans) {
        if (st.phase !== 'build') s.caravans.built = true;
        else if (!s.caravans.voted.includes(p)) { s.caravans.voted.push(p); startBids(st, p); } // the extra build step: one round, right away
      }
      if (s.attack) { if (st.phase !== 'build') E.checkWin(st); if (st.phase !== 'over') attack(st, p); } // the building's own point comes first
    },
    turnEnd(st, p) {
      const s = S(st);
      if (s.caravans && s.caravans.built) startBids(st, p);
      if (s.attack) endOfMarch(st, p);
      if (s.traders) E.ask(st, 'tb.wagon2', { p, mp: TRACK.mp[s.traders.col[p]], wheat: false, tried: [], over: false, steps: 0 });
    },
  };

  const wrap = {
    board: dealBoard,
    setupSpots(next, st) { // a town needs an edge for its road; nothing on the sea side of a trade tile
      const L = next(), s = S(st); if (!s.rivers && !s.traders) return L;
      return L.filter(v => (!s.traders || !net(st).sea.has(v)) && E.geo(st).V[v].edges.some(e => st.eOwner[e] < 0 && !isSite(st, e) && !(s.traders && net(st).closed.has(e))));
    },
    deck(next, st, isBig) {
      const s = sc(st); if (s === 'attack') return [];
      const of = o => [].concat(...Object.keys(o).map(k => Array(o[k]).fill(k)));
      if (s === 'traders') return of(isBig ? { 'tb.knight': 22, 'tb.road': 6, 'tb.swift': 6, V: 3 } : { 'tb.knight': 16, 'tb.road': 3, 'tb.swift': 3, V: 3 });
      return O(st).events ? next().map(c => (c === 'R' ? 'tb.road' : c)) : next();
    },
    limit(next, st, p, what) {
      let n = next(); if (what === 'road') { if (S(st).rivers) n += bridgesOf(st, p); if (S(st).traders) n -= innerOf(st, p); } return n;
    },
    road(next, st, p, e) {
      const s = S(st); if (isSite(st, e) || (s.traders && net(st).closed.has(e))) return false;
      if (brokenOf(st, p).length || nearLost(st, E.geo(st).E[e].hexes)) return false;
      return next() || (!!s.traders && st.eOwner[e] < 0 && E.geo(st).E[e].v.some(v => E.pass(st, p, v) && ownInnerAt(st, p, v)));
    },
    town(next, st, p, v) {
      const s = S(st); if (nearLost(st, E.geo(st).V[v].hexes)) return false;
      const ok = next() || (!!s.traders && E.farEnough(st, v) && ownInnerAt(st, p, v));
      return ok && (!s.ev || !E.geo(st).V[v].edges.some(e => st.eOwner[e] === p && isBroken(st, e)) || soundAt(st, p, v));
    },
    city(next, st, p, v) { return next() && !nearLost(st, E.geo(st).V[v].hexes); },
    routes(next, st) {
      if (S(st).traders) return []; const C = S(st).caravans; if (!C) return next();
      const w = new Set(C.wagons.map(x => x.e)); return next().map(r => (w.has(r.e) ? Object.assign({}, r, { w: 2 }) : r));
    },
    dice: rollDice,
    // statistics: totals that can't come up (rolled again, see rollDice), and the event card of the last roll isn't part of the odds
    ways(next, st) {
      const s = S(st), W = next().slice(); if (sc(st) === 'traders' && !st.rules.big) W[2] = W[12] = 0;
      if (s.two && !s.ev && s.two.rolls.length === 2) W[s.two.rolls[0]] = 0; return W;
    },
    dots(next, st) { const V = S(st).ev, c = V && V.card; if (!c) return next(); V.card = null; const a = next(); V.card = c; return a; },
    rollAgain(next, st) { const T = S(st).two; return next() || (!!T && T.rolls.length < 2); },
    yields(next, st, h, v) { const y = next(), V = S(st).ev; return V && V.card && V.card.k === 'sick' && st.vLevel[v] === 2 ? y.map(c => Math.ceil(c / 2)) : y; },
    hits(next, st, h, t) { const r = S(st).rivers; return next() || (!!r && t === 2 && h === r.twelve); },
    blocked(next, st, h) { return next() || conquered(st, h); },
    robberOn(next, st) { return sc(st) === 'attack' || sc(st) === 'traders' ? false : next(); },
    robber(next, st) {
      const s = sc(st), p = st.turn;
      if (s === 'attack') return E.ask(st, 'tb.steal', { p, why: 'seven' });
      if (s === 'traders') return E.ask(st, 'tb.barb', { p });
      if (O(st).friendly && st.robber >= 0 && !deserts(st).length && !E.robberHexes(st, p).length) { E.moveRobber(st, -1); log(st, { k: 'tb.home', p, h: -1 }); return undefined; }
      return next();
    },
    robberTo,
    victims(next, st, p, h) { const L = next(); return O(st).friendly ? L.filter(o => pub(st, o) > 2) : L; },
    rate(next, st, p, r) {
      if (!S(st).attack) return next();
      let k = 4; for (const t of st.ports) if (E.geo(st).E[t.e].v.some(v => st.vOwner[v] === p && !lost(st, v))) { if (t.type === E.RES[r]) return 2; if (t.type === 'any') k = 3; } return k;
    },
    wins(next, st, p) { const F = S(st).fish; return next() && !(F && F.boot === p && E.vp(st, p) < st.rules.vp + 1); },
  };

  function points(st, p) {
    const s = S(st), out = []; if (!isReal(st, p)) return out;
    if (s.harbour && s.harbour.p === p) out.push(['Harbour master', 2]);
    if (s.rivers) out.push(...wealth(st, p));
    if (s.caravans) { let n = 0; st.vOwner.forEach((o, v) => { if (o === p && wagonsAt(st, v) >= 2) n++; }); if (n) out.push(['Beside caravans', n]); }
    if (s.attack) {
      const n = Math.floor(s.attack.pris[p] / 2); if (n) out.push(['Prisoners', n]);
      let c = 0; if (s.attack.barb.some(b => b >= 3)) st.vOwner.forEach((o, v) => { if (o === p && lost(st, v)) c += st.vLevel[v]; }); if (c) out.push(['Conquered', -c]);
    }
    if (s.traders) { if (s.traders.done[p]) out.push(['Deliveries', s.traders.done[p]]); if (s.traders.col[p] >= 5) out.push(['Full wagon', 1]); }
    return out;
  }

  function init(st, opts) {
    const s = {}, b = big(st), n = st.players.length, zero = () => Array(n).fill(0), o = opts;
    if (o.harbour) s.harbour = { p: -1, n: 0 };
    if (o.events) s.ev = { deck: stack(st), card: null, out: Array(13).fill(0), broken: [] };
    if (o.two) s.two = { tokens: o.scenario === 'fish' ? [0, 0] : [5, 5], stock: o.scenario === 'fish' ? 0 : 10, spent: false, knight: false, rolls: [] };
    if (o.scenario === 'fish') {
      const c = FISH[b].slice(), have = Array.from({ length: n }, () => [0, 0, 0]);
      if (o.two) for (const p of [0, 1]) { have[p] = [2, 2, 1]; [2, 2, 1].forEach((x, i) => { c[i] -= x; }); }
      const lakes = tilesOf(st, [LAKE]);
      s.fish = { spots: E.shuffle(st, GROUND_NUMS[b].slice()).map(x => ({ n: x })), lakes: lakes.map((h, i) => ({ h, nums: LAKE_NUMS[i].slice() })), have,
        pile: E.shuffle(st, [].concat(...c.map((k, i) => Array(k).fill(i + 1)), ['boot'])), used: [0, 0, 0], boot: -1, swapped: Array(n).fill(false) };
    }
    if (['rivers', 'attack', 'traders'].includes(o.scenario)) { s.gold = zero(); s.goldBuys = zero(); }
    if (o.scenario === 'rivers') s.rivers = { twelve: b ? -1 : st.hexNum.indexOf(12), bridges: [] };
    if (o.scenario === 'caravans') s.caravans = { wagons: [], left: WAGONS[b], built: false, voted: [] };
    if (o.scenario === 'attack') {
      const A = ATTACK[b], barb = st.hexRes.map(() => 0); A.coast.forEach(h => { if (st.hexNum[h] === 2 || st.hexNum[h] === 12) barb[h] = 1; });
      s.attack = { barb, stock: A.barb - 2, knights: [], pris: zero(), deck: E.shuffle(st, [...'KKKKKKKKKKKKKKSSSSCCCCTTTT']), used: [], first: false };
    }
    if (o.scenario === 'traders') {
      const T = TRADE[b], N = net(st); s.gold = s.gold.map((_, p) => (isReal(st, p) ? 5 : 0));
      s.traders = { barb: T.barb.slice(), inner: T.tiles.flatMap((t, c) => [0, 1, 2, 3, 4, 5].map(i => (N.ends[N.nE + 6 * c + i] ? -1 : -2))), wagon: Array(n).fill(-1), col: Array(n).fill(1), load: Array(n).fill(null), done: zero(), piles: {} };
      for (const k of Object.keys(GIVES)) s.traders.piles[k] = E.shuffle(st, GIVES[k].flatMap(g => Array(T.each).fill(g)));
    }
    return s;
  }

  function hide(g, st) {
    const s = g.x.tb; if (st.phase === 'over') return;
    delete s.last;
    if (s.ev) { s.ev.deck = s.ev.deck.length; delete s.ev.give; }
    if (s.fish) { s.fish.have = s.fish.have.map(tokens); s.fish.pile = s.fish.pile.length; }
    if (s.attack) s.attack.deck = s.attack.deck.length;
    if (s.traders) for (const k of Object.keys(s.traders.piles)) s.traders.piles[k] = s.traders.piles[k].length;
  }
  function mine(st, seat) {
    const s = S(st), o = {};
    if (s.fish) o.fish = s.fish.have[seat].slice();
    if (s.last && (s.last.p === seat || s.last.from === seat)) o.last = s.last;
    if (s.ev && s.ev.give && s.ev.give[seat] !== undefined) o.give = s.ev.give[seat];
    return o;
  }

  const BM = ['main', 'build'], T0 = [1, 1, 0, 0, 0];
  const moves = {
    repair: { in: BM, undo: true, no: 'That road isn\'t damaged', why: (st, p) => (!S(st).ev || !brokenOf(st, p).length ? 'That road isn\'t damaged' : !E.affords(st, p, 'tb.repair') ? 'Need wood + brick' : null),
      list: (st, p) => (S(st).ev && E.affords(st, p, 'tb.repair') ? brokenOf(st, p).map(e => ({ e })) : []),
      apply(st, p, a) { E.payFor(st, p, 'tb.repair'); mend(st, p, a.e); } },
    // two players
    force: { in: ['roll', 'main'], why: (st, p) => tokenWhy(st, p) || (cards(st, other(st, p)) < 1 ? 'They have no cards' : null),
      list: (st, p) => (tokenWhy(st, p) || cards(st, other(st, p)) < 1 ? [] : [{}]),
      apply(st, p) { const c = payTokens(st, p), q = other(st, p); log(st, { k: 'tb.force', p, from: q, c }); snatch(st, p, q, 'force', 2); E.ask(st, 'tb.back', { p, to: q, c: Math.min(2, cards(st, p)) }); } },
    chase: { in: ['roll', 'main'], no: 'Pick where the barbarian goes', why: (st, p) => tokenWhy(st, p) || (!S(st).attack && !S(st).traders && !chaseOk(st) ? 'The robber is already there' : null),
      list(st, p) {
        if (tokenWhy(st, p)) return [];
        if (S(st).attack) { const C = A0(st).coast, B = S(st).attack.barb; return C.filter(h => B[h] > 0).flatMap(from => C.filter(h => h !== from && B[h] < 3).map(to => ({ from, to }))); }
        if (S(st).traders) { const F = barbFree(st).filter(id => roadOwner(st, id) < 0); return [0, 1, 2].flatMap(b => F.map(e => ({ b, e }))); }
        return chaseOk(st) ? [{}] : [];
      },
      apply(st, p, a) {
        const c = payTokens(st, p); log(st, Object.assign({ k: 'tb.chase', p, c }, a.from !== undefined ? { from: a.from, to: a.to } : a.e !== undefined ? { b: a.b, e: a.e } : {}));
        if (S(st).attack) { takeBarb(st, a.from); putBarb(st, a.to); countHarbours(st); } else if (S(st).traders) S(st).traders.barb[a.b] = a.e; else toDesert(st);
      } },
    sellKnight: { in: ['roll', 'main'], why: (st, p) => (!S(st).two || S(st).fish || S(st).attack ? 'Not in this game' : S(st).two.knight ? 'Once a turn' : st.players[p].knights < 1 ? 'No played knight' : null),
      list: (st, p) => (!S(st).two || S(st).fish || S(st).attack || S(st).two.knight || st.players[p].knights < 1 ? [] : [{}]),
      apply(st, p) { S(st).two.knight = true; st.players[p].knights--; log(st, { k: 'tb.sellKnight', p }); addTokens(st, p, 2); armyAfter(st); } },
    // fish
    fishRobber: { in: BM, why: (st, p) => fishWhy(st, p, 'fishRobber') || (st.robber < 0 ? 'The robber isn\'t on the board' : null),
      list: (st, p) => (fishOk(st, p, 'fishRobber') && st.robber >= 0 ? [{}] : []),
      apply(st, p) { spendFish(st, p, 'fishRobber'); E.moveRobber(st, -1); log(st, { k: 'tb.fish', p, what: 'robber' }); } },
    fishSteal: { in: BM, no: 'They have no cards', why: (st, p) => fishWhy(st, p, 'fishSteal'),
      list: (st, p) => (fishOk(st, p, 'fishSteal') ? real(st).filter(q => q !== p && cards(st, q) > 0).map(from => ({ from })) : []),
      apply(st, p, a) { spendFish(st, p, 'fishSteal'); log(st, { k: 'tb.fish', p, what: 'steal', from: a.from }); snatch(st, p, a.from, 'fish'); } },
    fishCard: { in: BM, no: 'The bank is out of that', why: (st, p) => fishWhy(st, p, 'fishCard'),
      list: (st, p) => (fishOk(st, p, 'fishCard') ? kindsLeft(st).map(r => ({ r })) : []),
      apply(st, p, a) { spendFish(st, p, 'fishCard'); E.give(st, p, a.r, 1); log(st, { k: 'tb.fish', p, what: 'card', r: a.r }); } },
    fishRoad: { in: BM, no: 'No road fits', why: (st, p) => fishWhy(st, p, 'fishRoad'),
      list: (st, p) => (fishOk(st, p, 'fishRoad') && E.roadsLeft(st, p) > 0 ? E.legalRoads(st, p).map(e => ({ e })) : []),
      apply(st, p, a) { spendFish(st, p, 'fishRoad'); st.eOwner[a.e] = p; log(st, { k: 'tb.fish', p, what: 'road' }); log(st, { k: 'road', p, e: a.e, free: 1 }); E.updateLongest(st); E.built(st, p, 'road', a.e); } },
    fishDev: { in: BM, no: 'No development cards left', why: (st, p) => fishWhy(st, p, 'fishDev'),
      list: (st, p) => (fishOk(st, p, 'fishDev') && E.left(st, p, 'dev') > 0 ? [{}] : []),
      apply(st, p) { spendFish(st, p, 'fishDev'); const P = st.players[p], c = st.deck.pop(); P.dev.push(c); P.fresh.push(c); if (c === 'V') P.vpCards++; log(st, { k: 'tb.fish', p, what: 'dev' }); } },
    boot: { no: 'Only to a player with as many points as you', why: (st, p) => (!S(st).fish || S(st).fish.boot !== p ? 'You don\'t have the boot' : null),
      list: (st, p) => (S(st).fish && S(st).fish.boot === p ? real(st).filter(q => q !== p && pub(st, q) >= pub(st, p)).map(to => ({ to })) : []),
      apply(st, p, a) { S(st).fish.boot = a.to; log(st, { k: 'tb.boot', p: a.to, from: p }); } },
    // gold
    goldBuy: { in: BM, undo: true, no: 'The bank is out of that', why: goldBuyWhy, list: (st, p) => (goldBuyWhy(st, p) ? [] : kindsLeft(st).map(r => ({ r }))),
      apply(st, p, a) { S(st).gold[p] -= 2; S(st).goldBuys[p]++; E.give(st, p, a.r, 1); log(st, { k: 'tb.goldBuy', p, r: a.r }); } },
    goldSell: { in: BM, undo: true, why: (st, p, a) => (!S(st).gold ? 'Not in this game' : a.r >= 0 && a.r < 5 && st.players[p].res[a.r] < E.rate(st, p, a.r) ? 'Need ' + E.rate(st, p, a.r) + ' ' + E.RES[a.r] : null),
      list: (st, p) => (S(st).gold ? [0, 1, 2, 3, 4].filter(r => st.players[p].res[r] >= E.rate(st, p, r)).map(r => ({ r })) : []),
      apply(st, p, a) { const c = E.rate(st, p, a.r); E.take(st, p, a.r, c); S(st).gold[p]++; log(st, { k: 'tb.goldSell', p, r: a.r, c }); } },
    bridge: { in: BM, undo: true, no: 'Must join your roads or towns', why: (st, p, a) => (!S(st).rivers ? 'Not in this game' : !sites(st).includes(a.e) ? 'That isn\'t a bridge site' : bridgesOf(st, p) >= 3 ? 'No bridges left' : !E.affords(st, p, 'tb.bridge') ? 'Need 2 brick + 1 wood' : null),
      list: (st, p) => (S(st).rivers && bridgesOf(st, p) < 3 && E.affords(st, p, 'tb.bridge') ? sites(st).filter(e => joins(st, p, e)).map(e => ({ e })) : []),
      apply(st, p, a) { E.payFor(st, p, 'tb.bridge'); layBridge(st, p, a.e); S(st).gold[p] += 3; E.built(st, p, 'tb.bridge', a.e); } },
    // attack
    card: { in: BM, why: (st, p) => (!S(st).attack ? 'Not in this game' : !E.affords(st, p, 'dev') ? 'Need sheep, wheat, ore' : null),
      list: (st, p) => (S(st).attack && E.affords(st, p, 'dev') ? [{}] : []),
      apply(st, p) { E.payFor(st, p, 'dev'); const s = E.stat(st, p); if (s) s.buy++; drawCard(st, p); } },
    // traders
    path: { in: BM, undo: true, no: 'Roads must join your roads or towns', why: (st, p) => (!S(st).traders ? 'Not in this game' : E.roadsLeft(st, p) < 1 ? 'No roads left' : !E.affords(st, p, 'road') ? 'Need wood + brick' : brokenOf(st, p).length ? 'Repair your damaged road first' : null),
      list: (st, p) => (S(st).traders && E.roadsLeft(st, p) > 0 && E.affords(st, p, 'road') ? innerPaths(st, p) : []),
      apply(st, p, a) { E.payFor(st, p, 'road'); layPath(st, p, a); } },
    upgrade: { in: BM, undo: true, why: (st, p) => { const T = S(st).traders; return !T ? 'Not in this game' : T.col[p] >= 5 ? 'The wagon can\'t get better' : !E.canPay(st.players[p].res, TRACK.cost[T.col[p] + 1]) ? 'Need ' + (T.col[p] >= 3 ? '2 wood' : 'wood') + ', sheep, ore' : null; },
      list: (st, p) => { const T = S(st).traders; return T && T.col[p] < 5 && E.canPay(st.players[p].res, TRACK.cost[T.col[p] + 1]) ? [{}] : []; },
      apply(st, p) { const T = S(st).traders; TRACK.cost[T.col[p] + 1].forEach((c, r) => { if (c) { E.take(st, p, r, c); E.spend(st, p, c); } }); T.col[p]++; log(st, { k: 'tb.upgrade', p, c: T.col[p] }); } },
  };
  function layBridge(st, p, e) { st.eOwner[e] = p; S(st).rivers.bridges.push(e); log(st, { k: 'tb.bridge', p, e }); E.updateLongest(st); }
  const chaseOk = st => { const d = deserts(st); return d.length ? !d.includes(st.robber) : st.robber >= 0; };

  const only = p => (isFinite(p) ? [p] : []);
  const leftSeats = (st, d) => Object.keys(d.left).map(Number);
  // the seats in d.q take turns; after the last one the phase ends
  const nextQ = (st, d) => { d.q.shift(); if (!d.q.length) { E.done(st); return true; } return false; };
  const phases = {
    quake: { who: leftSeats, no: 'Pick one of your roads', list: (st, p) => soundRoads(st, p).map(e => ({ e })),
      apply(st, p, a, d) { S(st).ev.broken.push(a.e); log(st, { k: 'tb.quake', p, e: a.e }); delete d.left[p]; if (!leftSeats(st, d).length) E.done(st); } },
    give: { who: leftSeats, list: (st, p) => [0, 1, 2, 3, 4].filter(r => st.players[p].res[r] > 0).map(r => ({ r })),
      apply(st, p, a, d) { // chosen secretly, handed over all at once
        const V = S(st).ev; V.give[p] = a.r; delete d.left[p]; if (leftSeats(st, d).length) return;
        const G = V.give, L = real(st); delete V.give;
        for (const q of Object.keys(G).map(Number)) { const to = L[(L.indexOf(q) + 1) % L.length]; st.players[q].res[G[q]]--; st.players[to].res[G[q]]++; log(st, { k: 'tb.give', p: q, to }); }
        E.done(st);
      } },
    pick: { who: (st, d) => (kindsLeft(st).length && d.q.length ? [d.q[0]] : []), no: 'The bank is out of that', list: st => kindsLeft(st).map(r => ({ r })),
      apply(st, p, a, d) { E.give(st, p, a.r, 1); log(st, { k: 'tb.pick', p, r: a.r, why: d.why }); nextQ(st, d); } },
    steal: { who: (st, d) => (phases.steal.list(st, d.p).length ? [d.p] : []), no: 'They have no cards', list: (st, p) => real(st).filter(q => q !== p && cards(st, q) > 0).map(from => ({ from })),
      apply(st, p, a, d) { E.done(st); snatch(st, p, a.from, d.why); } },
    help: { who: (st, d) => { while (d.q.length && !lower(st, d.q[0]).length) d.q.shift(); return d.q.slice(0, 1); },
      list: (st, p) => [0, 1, 2, 3, 4].filter(r => st.players[p].res[r] > 0).flatMap(r => lower(st, p).map(to => ({ r, to }))),
      apply(st, p, a, d) { st.players[p].res[a.r]--; st.players[a.to].res[a.r]++; log(st, { k: 'tb.help', p, to: a.to, r: a.r }); nextQ(st, d); } },
    roads: { who: (st, d) => only(d.p), no: 'Place your free roads', list: (st, p) => freeRoads(st, p).concat([{ stop: 1 }]),
      apply(st, p, a, d) {
        d.left--;
        if (a.stop) d.left = 0; else if (a.fix !== undefined) mend(st, p, a.fix); else if (a.c !== undefined) layPath(st, p, a);
        else { st.eOwner[a.e] = p; log(st, { k: 'road', p, e: a.e, free: 1 }); E.updateLongest(st); E.built(st, p, 'road', a.e); }
        if (d.left <= 0 || !freeRoads(st, p).length) E.done(st);
      } },
    neutral: { who: (st, d) => (neutralSpots(st, d.what).length ? [d.p] : []), list: (st, p, d) => neutralSpots(st, d.what),
      apply(st, p, a) {
        E.done(st);
        if (a.v !== undefined) { st.vOwner[a.v] = a.p; st.vLevel[a.v] = 1; log(st, { k: 'tb.neutral', p, own: a.p, v: a.v }); E.updateLongest(st); if (S(st).attack) attack(st, p); }
        else { log(st, { k: 'tb.neutral', p, own: a.p, e: a.e }); if (isSite(st, a.e)) layBridge(st, a.p, a.e); else { st.eOwner[a.e] = a.p; E.updateLongest(st); } }
      } },
    back: { who: (st, d) => (d.c > 0 ? [d.p] : []), why: (st, p, a, d) => (!Array.isArray(a.cards) || E.sum(a.cards) !== d.c ? 'Give exactly ' + d.c : null), no: 'You don\'t have those',
      list(st, p, d) { const R = st.players[p].res, out = []; for (let a = 0; a < 5; a++) for (let b = a; b < 5; b++) { const c = [0, 0, 0, 0, 0]; c[a]++; if (d.c > 1) c[b]++; else if (b > a) continue; if (c.every((x, r) => R[r] >= x)) out.push({ cards: c }); } return out; },
      apply(st, p, a, d) { E.done(st); a.cards.forEach((c, r) => { st.players[p].res[r] -= c; st.players[d.to].res[r] += c; }); log(st, { k: 'tb.back', p, to: d.to, c: d.c }); } },
    swapFish: { who: (st, d) => only(d.p), list: (st, p) => [1, 2, 3].filter(n => fishOf(st, p)[n - 1] > 0).map(n => ({ n })).concat([{ skip: 1 }]),
      apply(st, p, a) { E.done(st); if (a.skip) return; const F = S(st).fish; F.swapped[p] = true; F.have[p][a.n - 1]--; F.used[a.n - 1]++; drawFish(st, p); log(st, { k: 'tb.swapFish', p }); } },
    bid: { who: (st, d) => d.q.slice(0, 1), no: 'You don\'t have those',
      list(st, p) { const R = st.players[p].res, out = []; for (let s = 0; s <= R[2]; s++) for (let w = 0; w <= R[3]; w++) out.push({ s, w }); return out; },
      apply(st, p, a, d) { E.take(st, p, 2, a.s); E.take(st, p, 3, a.w); E.spend(st, p, a.s + a.w); d.bids[p] = [a.s, a.w]; log(st, { k: 'tb.bid', p, s: a.s, w: a.w }); if (nextQ(st, d)) countBids(st, d); } },
    vote: { who: (st, d) => d.q.slice(0, 1), no: 'A wagon must continue a caravan', list: st => places(st).map(w => ({ e: w.e, from: w.from })),
      apply(st, p, a, d) { d.on.push({ p, e: a.e, from: a.from }); log(st, { k: 'tb.vote', p, e: a.e, from: a.from, c: d.votes[p] }); if (nextQ(st, d)) countVotes(st, d); } },
    wagon: { who: (st, d) => (places(st).length && S(st).caravans.left > 0 ? d.q.slice(0, 1) : []), no: 'A wagon must continue a caravan', why: (st, p, a) => (S(st).caravans.wagons.some(w => w.e === a.e) ? 'There is already a wagon' : null),
      list: (st, p, d) => wagonPlaces(st, d).map(w => ({ e: w.e, from: w.from })),
      apply(st, p, a, d) { d.last = putWagon(st, p, a); nextQ(st, d); } },
    knight: { who: (st, d) => (knightSpots(st, d).length ? [d.p] : []), no: 'A knight can\'t go there', list: (st, p, d) => knightSpots(st, d),
      apply(st, p, a, d) { E.done(st); S(st).attack.knights.push({ p: d.own, e: a.e }); log(st, { k: 'tb.knight', p, own: d.own, e: a.e }); } },
    capture: { who: (st, d) => (phases.capture.list(st).length ? [d.p] : []), no: 'No barbarian there', list: st => A0(st).coast.filter(h => S(st).attack.barb[h] > 0).map(h => ({ h })),
      apply(st, p, a) { E.done(st); S(st).attack.pris[p]++; log(st, { k: 'tb.capture', p, h: a.h }); takeBarb(st, a.h); countHarbours(st); } },
    treason: { who: (st, d) => (d.step < 4 ? [d.p] : []), no: 'Pick another coast tile', list: (st, p, d) => { const L = treasonSteps(st, d); return L.length ? L : [{ skip: 1 }]; },
      apply(st, p, a, d) {
        const A = S(st).attack;
        if (!a.skip) {
          if (d.step < 2) { d.held++; if (a.h < 0) A.stock--; else { d.from.push(a.h); takeBarb(st, a.h); } }
          else { d.held--; d.to.push(a.h); putBarb(st, a.h); }
          log(st, { k: 'tb.treason', p, h: a.h, on: d.step < 2 ? 0 : 1 });
        }
        d.step++; while (d.step < 4 && !treasonSteps(st, d).length) d.step++; // nothing to choose
        if (d.step >= 4) { A.stock += d.held; d.held = 0; E.done(st); countHarbours(st); }
      } },
    march: { who: (st, d) => only(d.p), no: 'Too far', list: marches,
      why(st, p, a, d) {
        if (a.done) return marches(st, p, d).some(m => m.done) ? null : 'Move your knights away from the castle first';
        const k = knightOn(st, a.k); if (!k || !marchers(st, p).includes(k.p) || d.moved.includes(a.k)) return 'No knight there';
        if (knightOn(st, a.e)) return 'A knight already stands there';
        if (!(a.e >= 0 && a.e < E.geo(st).E.length)) return 'Too far';
        if (castleEdge(st, a.e)) return 'Knights can\'t stop at the castle';
        return (reach(st, a.k, 5).get(a.e) || 9) > 3 && reach(st, a.k, 5).has(a.e) && st.players[p].res[3] < 1 ? 'Need 1 wheat' : null;
      },
      apply(st, p, a, d) {
        if (a.done) { E.done(st); fights(st); return; }
        if (a.w) { E.take(st, p, 3, 1); E.spend(st, p, 1); }
        knightOn(st, a.k).e = a.e; d.moved.push(a.e); log(st, { k: 'tb.march', p, from: a.k, e: a.e, w: a.w });
        if (!marches(st, p, d).some(m => !m.done)) { E.done(st); fights(st); }
      } },
    barb: { who: (st, d) => only(d.p), no: 'A barbarian is already there', list: st => barbFree(st).flatMap(e => [0, 1, 2].map(b => ({ b, e }))),
      apply(st, p, a) { E.done(st); moveBarb(st, p, a); const o = roadOwner(st, a.e); if (o >= 0 && o !== p && isReal(st, o) && cards(st, o) > 0) snatch(st, p, o, 'barb'); } },
    push: { who: (st, d) => only(d.p), no: 'A barbarian is already there', list: st => barbFree(st).map(e => ({ e })),
      apply(st, p, a, d) { E.done(st); moveBarb(st, p, { b: d.b, e: a.e }); } },
    // the wagon's journey. (Not 'tb.wagon': that is a caravan's wagon.)
    wagon2: { who: (st, d) => only(d.p), list: wagonMoves, apply: stepWagon, no: 'Not enough movement',
      why(st, p, a, d) {
        const T = S(st).traders, N = net(st), at = T.wagon[p];
        if (a.to !== undefined) { const id = N.at[at].find(x => N.ends[x].includes(a.to)); return id !== undefined && a.to !== at && !d.over && stepCost(st, p, id).gold > S(st).gold[p] ? 'Need 1 gold for that road' : null; }
        if (a.wheat) return d.wheat ? 'Once a turn' : st.players[p].res[3] < 1 ? 'Need 1 wheat' : null;
        if (a.off !== undefined) return T.col[p] < 2 ? 'Upgrade your wagon first' : d.tried.includes(a.off) ? 'You already tried this one' : null;
        return null;
      } },
  };
  const lower = (st, p) => real(st).filter(q => pub(st, q) < pub(st, p));
  function moveBarb(st, p, a) { const T = S(st).traders, from = T.barb[a.b]; T.barb[a.b] = a.e; log(st, { k: 'tb.barb', p, from, e: a.e }); }
  for (const T of [moves, phases]) for (const k of Object.keys(T)) T[k] = mv(T[k]);

  const cards0 = {
    'tb.road': { ok: (st, p) => freeRoads(st, p).length > 0, play(st, p) { E.ask(st, 'tb.roads', { p, left: 2 }); } },
    'tb.knight': { play(st, p) {
      const P = st.players[p]; P.knights++;
      if (P.knights >= 3 && P.knights > st.army.size && st.army.p !== p) { const from = st.army.p; st.army = { p, size: P.knights }; log(st, { k: 'army', p, from }); } else if (st.army.p === p) st.army.size = P.knights;
      E.ask(st, 'tb.barb', { p });
    } },
    'tb.swift': { ok: () => false, play() { fail('Play it after moving your wagon'); } }, // played inside the wagon's journey
  };

  E.X.add('tb', {
    tiles: { '-30': 'land', '-31': 'land', '-32': 'land', '-33': 'land', '-34': 'land', '-35': 'land' },
    costs: { bridge: [1, 2, 0, 0, 0], repair: T0 },
    pieces: { bridge: { limit: 3, used: (st, p) => (S(st).rivers ? bridgesOf(st, p) : 0) }, knight: { limit: MAX_KNIGHTS, used: (st, p) => (S(st).attack ? knightsOf(st, p) : 0) } },
    goods: { gold: { on: st => !!st.x.tb.gold, have: (st, p) => (S(st).gold ? S(st).gold[p] : 0), move(st, from, to, n) { S(st).gold[from] -= n; S(st).gold[to] += n; } } },
    cards: cards0,
    players: o => (o && o.two ? [2] : [3, 4, 5, 6]),
    init, on, wrap, points, hide, mine, moves, phases,
    /** The points to win these options ask for. */
    goal: o => (GOAL[(o && o.scenario) || 'none'] || 10) + (o && o.harbour ? 1 : 0),
    // for the computer player, the page and the tests
    data: { LAKE, SWAMP, OASIS, CASTLE, QUARRY, GLASS, SCENARIOS, NAME, GROUNDS, RIVERS, STARTS, OASES, ATTACK, TRADE, WANTS, GIVES, TRACK, FISH_COST, EVENTS, SIDES },
    fn: { harbourPoints, countHarbours, places, wagonsAt, sites, riverTiles, grounds, fishOf, fishSum, tokens, fishPay, fishCost, catchOf, conquered, lost, castleEdge, castleEdges, reach, fights, attack, net, stepCost, roadOwner, innerPaths,
      wealth, brokenOf, price, other, real, neutralSpots, deserts, wagonMoves, soundRoads, armyAfter, drawFish, inOrder },
  });
})(typeof window !== 'undefined' ? window : globalThis);
