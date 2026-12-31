// Explorers: the rules (docs/expansions/ep-spec.md, plugged in as docs/expansions/API.md says).
// A turn: roll, trade and build ('main'), then sail ('ep.move'). Ships sit on edges and carry settlers, crews, catches
// and sacks; whatever they touch while sailing is turned over. Five scenarios, s1 (no missions) to s5 (all three).
// Everything in st.x.ep is public except st.x.ep.secret (what lies under the unexplored tiles).
(function (root) {
  'use strict';
  const node = typeof module !== 'undefined' && module.exports;
  const E = node ? require('../engine.js') : root.CatanEngine;
  const { SEA, HIDDEN } = E.TILE;
  const FIELD = -40, SHOAL = -41, VILLAGE = -42, GUILD = -43; // gold field, fish, spice village, the delivery island

  // ------------------------------------------------------------ scenarios and boards (all original)
  const SCEN = {
    s1: { goal: 8, missions: [] }, s2: { goal: 12, missions: ['lair'] }, s3: { goal: 15, missions: ['lair', 'fish'] },
    s4: { goal: 15, missions: ['fish', 'spice'] }, s5: { goal: 17, missions: ['lair', 'fish', 'spice'] },
  };
  const LABEL = { lair: 'Hideouts', fish: 'Fish', spice: 'Spice' };
  const TRACK = { lair: [0, 1, 1, 2, 2, 2, 3, 3], fish: [0, 1, 1, 2, 2, 2, 3, 3], spice: [0, 1, 1, 2, 2, 3, 3] };
  const A = 'MMM~~UUU', B = 'MMMM~UUUU', N = 'M~~~~~~U';
  // M / U = unexplored west / east, ~ = sea, C = guild island, H = home island
  const BOARDS = {
    s1: [A, B, N, '~~~~~~~~~', '~~~~~~~~', '~HHHHHHH~', 'HHHHHHHH'],
    s2: [A, B, N, 'MMM~~~UUU', '~~~~~~~~', '~~~~~~~~~', 'HHHHHHHH', '~HHHHHHH~'],
    s3: [A, B, N, 'MMM~~~UUU', '~~~~~~~~', '~~~~C~~~~', 'HHHHHHHH', '~HHHHHHH~'],
    s4: [A, B, N, B, N, '~~~~~~~~~', '~~~C~~~~', '~HHHHHHH~', 'HHHHHHHH'],
    s5: [A, B, N, B, A, 'M~~~~~~~U', '~~~C~~~~', '~HHHHHHH~', 'HHHHHHHH'],
    s2big: [A, B, N, B, 'MM~~~~UU', '~~~~~~~~~', '~~~~~~~~', '~HHHHHHH~', 'HHHHHHHH', '~HHHHHHH~'],
    s3big: [A, B, N, B, A, 'M~~~~~~~U', '~~~C~~~~', '~HHHHHHH~', 'HHHHHHHH', '~HHHHHHH~'],
    s4big: [A, B, N, B, A, 'M~~~~~~~U', '~~~C~~~~', '~HHHHHHH~', 'HHHHHHHH', '~HHHHHHH~'],
    s5big: [A, B, N, B, A, 'M~~~~~~~U', A, 'M~~~~~~~U', '~~~C~~~~', '~HHHHHHH~', 'HHHHHHHH', '~HHHHHHH~'],
  };
  const HOME_NUM = { small: [11, 8, 3, 4, 5, 3, 9, 6, 4, 10, 8, 12, 6, 10, 11], big: [8, 4, 10, 12, 6, 4, 9, 4, 10, 11, 6, 3, 2, 10, 8, 6, 5, 3, 11, 8, 5, 9] };
  const HOME = { small: [4, 2, 4, 2, 3], big: [5, 3, 6, 3, 5] };
  const LAND = { small: [[1, 1, 1, 1, 2], [1, 1, 1, 2, 1]], big: [[2, 1, 1, 2, 3], [1, 2, 2, 2, 2]] };
  const NUMS = { small: [[3, 4, 5, 6, 9, 10], [4, 5, 8, 9, 10, 11]], big: [[2, 3, 4, 5, 5, 6, 9, 9, 10], [3, 4, 4, 5, 8, 9, 10, 10, 11]] };
  // what else is hidden, [west, east]: sea tiles, gold fields; shoals and villages are 3 per region where they occur
  const MORE = {
    s1: { sea: 2, field: [0, 0] }, s2: { sea: 2, field: [3, 3] }, s3: { sea: 0, field: [3, 2], shoal: [2, 3] },
    s4: { sea: 1, field: [0, 0], shoal: [3, 3], village: 1 }, s5: { sea: 1, field: [3, 3], shoal: [3, 3], village: 1 },
    s2big: { sea: 1, field: [4, 4] }, s3big: { sea: 0, field: [4, 4], shoal: [3, 3] },
    s4big: { sea: 1, field: [0, 0], shoal: [3, 3], village: 1 }, s5big: { sea: 1, field: [4, 4], shoal: [3, 3], village: 1 },
  };
  const LAIR_NUM = { small: [3, 4, 5, 9, 10, 11], big: [3, 4, 5, 9, 10, 11, 9, 10] };
  // First Crossing's fixed start: port town, settlement, where the road ends, where the ship's edge ends (row, place, corner)
  const HOME_S1 = [2, 4, 4, 2, 0, 0, 3, 1, 4, 0, 2, 1, 2, 3, 0];
  const START = [ // the first and third in the west, the others in the east; port towns mirror each other
    { port: [4, 1, 3], town: [5, 5, 3], road: [6, 4, 2], ship: [4, 1, 4] },
    { port: [4, 6, 3], town: [5, 3, 3], road: [6, 2, 2], ship: [4, 6, 2] },
    { port: [4, 2, 3], town: [5, 6, 3], road: [6, 5, 2], ship: [4, 2, 4] },
    { port: [4, 5, 3], town: [5, 1, 3], road: [6, 0, 2], ship: [4, 5, 2] },
  ];
  const START_GOLD = { 2: [5, 2], 3: [0, 6, 7], 4: [1, 2, 5, 7] }; // by players, in turn order: evens out who wins (measured over computer games: tests/x-ep-balance.cjs)
  const LATE_GOLD = { // by map and players, on top of the usual 2, in turn order: for the seats that won too rarely (measured the same way)
    s2: { 2: [0, 2], 3: [0, 2, 1], 4: [0, 1, 2, 4] }, s3: { 2: [0, 2], 4: [2, 2, 0, 0], 5: [1, 4, 3, 0, 0], 6: [2, 3, 1, 0, 0, 0] },
    s4: { 2: [0, 6], 3: [0, 4, 2], 4: [0, 2, 0, 1], 5: [1, 5, 4, 0, 0], 6: [0, 3, 0, 0, 0, 2] }, s5: { 2: [0, 2], 3: [0, 1, 1], 4: [0, 1, 1, 2], 5: [1, 4, 3, 0, 0], 6: [1, 3, 0, 0, 0, 0] },
  };
  const START_SEAT = { 2: [0, 1, 2, 3], 3: [1, 0, 2, 3], 4: [0, 1, 2, 3] }; // which start goes to the first, second... player of the round (the rest: the seat nobody plays)
  const scenOf = o => (SCEN[o && o.scenario] ? o.scenario : 's1');
  const MAPS = {}; // the rows as the core's map, letters half a tile wide
  function mapOf(id) {
    if (!MAPS[id]) { const rows = BOARDS[id], w = Math.max(...rows.map(r => r.length)); MAPS[id] = E.mapBoard(rows.map(r => ' '.repeat(w - r.length) + [...r].join(' '))); }
    return MAPS[id];
  }
  const tileAt = (id, r, k) => { let h = k; for (let i = 0; i < r; i++) h += BOARDS[id][i].length; return h; };
  const many = c => [].concat(...c.map((n, r) => Array(n).fill(r)));

  function deal(st, n, R) {
    const sc = scenOf(R.x.ep), size = R.big ? 'big' : 'small', id = R.big ? sc + 'big' : sc, m = mapOf(id), g = E.geoOf(m.desc), more = MORE[id];
    const res = m.chars.map(c => (c === '~' ? SEA : c === 'C' ? GUILD : HIDDEN)), nums = m.chars.map(() => 0);
    // the home island: terrain shuffled, numbers fixed; "balanced" and "spread" only re-deal this terrain
    let best = null, bb = 100;
    const want = R.balanced ? 1 : R.spread ? 2 : 99;
    for (let k = 0; k < 400 && bb > want; k++) {
      const t = sc === 's1' ? HOME_S1 : E.shuffle(st, many(HOME[size])), full = m.chars.map(() => -1); m.at.H.forEach((h, i) => { full[h] = t[i]; });
      const c = E.maxCluster(g, full); if (c < bb) { bb = c; best = t; } if (sc === 's1' || want === 99) break;
    }
    m.at.H.forEach((h, i) => { res[h] = best[i]; nums[h] = HOME_NUM[size][i]; });
    // the unexplored regions
    const tiles = {}, stacks = [];
    ['M', 'U'].forEach((c, w) => {
      const bag = many(LAND[size][w]).map(r => ({ c: r }));
      for (let i = 0; i < more.sea; i++) bag.push({ c: SEA });
      for (let i = 0; i < more.field[w]; i++) bag.push({ c: FIELD });
      if (more.shoal) E.shuffle(st, w ? [4, 5, 6] : [1, 2, 3]).slice(0, more.shoal[w]).forEach(num => bag.push({ c: SHOAL, num }));
      if (more.village) bag.push({ c: VILLAGE, kind: 'wind' }, { c: VILLAGE, kind: 'guard', num: w ? 4 : 5 }, { c: VILLAGE, kind: 'sale' });
      if (bag.length !== m.at[c].length) throw new Error(id + ': ' + bag.length + ' hidden tiles for ' + m.at[c].length + ' places');
      E.shuffle(st, bag).forEach((t, i) => { tiles[m.at[c][i]] = t; });
      stacks.push(E.shuffle(st, NUMS[size][w].slice()));
    });
    const secret = { tiles, nums: stacks, lairs: E.shuffle(st, LAIR_NUM[size].slice()) };
    return { desc: m.desc, res, nums, ports: [], robber: -1, keep: { ep: secret } };
  }

  // ------------------------------------------------------------ geometry, worked out once per board
  const TAB = new WeakMap();
  function tab(st) {
    const g = E.geo(st); let t = TAB.get(g);
    if (!t) {
      const uniq = a => [...new Set(a)];
      t = { g, next: g.E.map((e, i) => uniq([].concat(...e.v.map(v => g.V[v].edges))).filter(f => f !== i)), touch: g.E.map(e => uniq([].concat(...e.v.map(v => g.V[v].hexes)))), edges: g.HEXES.map(() => []), round: g.HEXES.map(() => []) };
      t.touch.forEach((H, e) => H.forEach(h => t.edges[h].push(e))); // edges touching tile h
      g.E.forEach((e, i) => e.hexes.forEach(h => t.round[h].push(i))); // tile h's own six edges
      TAB.set(g, t);
    }
    return t;
  }

  // ------------------------------------------------------------ helpers
  const X = st => st.x.ep;
  const has = (st, mission) => !!X(st).track[mission];
  const real = (st, p) => st.players[p].kind !== 'none';
  const shipOf = (st, id) => X(st).ships.find(s => s.id === id);
  const mine = (st, p) => X(st).ships.filter(s => s.p === p);
  const shipsAt = (st, e) => { let n = 0; for (const s of X(st).ships) if (s.e === e) n++; return n; };
  const route = (st, e) => E.seaEdge(st, e);
  const unknown = (st, e) => tab(st).touch[e].filter(h => st.hexRes[h] === HIDDEN);
  const isPort = (st, p, v) => st.vOwner[v] === p && st.vLevel[v] === 2;
  const portsOf = (st, p) => { const o = []; st.vOwner.forEach((q, v) => { if (q === p && st.vLevel[v] === 2) o.push(v); }); return o; };
  const coastal = (st, v) => { const H = E.geo(st).V[v].hexes; return H.length < 3 || H.some(h => E.isSea(st, h)); };
  // why p can't build at tile h yet ('' = nothing in the way)
  function shut(st, p, h) {
    const r = st.hexRes[h];
    return r === HIDDEN ? 'Explore that tile first' : r === FIELD && !X(st).lairs[h].taken ? 'Clear the hideout first' : r === VILLAGE && !X(st).village[h].crew[p] ? 'Send a crew to the village first' : '';
  }
  const shutAt = (st, p, H) => { for (const h of H) { const w = shut(st, p, h); if (w) return w; } return ''; };
  const friends = (st, p, kind) => Object.values(X(st).village).filter(t => t.kind === kind && t.crew[p]);
  const range = (st, s) => 4 + friends(st, s.p, 'wind').length + (s.boost ? 2 : 0);
  // cargo: nothing, one settler, one catch, or up to two crews and sacks
  const small = c => c === 'crew' || c === 'spice';
  const fits = L => L.length < 2 ? L.every(c => small(c) || c === 'settler' || c === 'fish') : L.length === 2 && L.every(small);
  const dockAt = (st, v) => X(st).dock[v] || [];
  function setDock(st, v, L) { if (L.length) X(st).dock[v] = L.slice().sort(); else delete X(st).dock[v]; }
  function lose(st, p, L) { const D = X(st); for (const c of L) { if (c === 'settler') D.settlers[p]++; else if (c === 'crew') D.crews[p]++; else if (c === 'fish') D.fishLeft++; } } // sacks leave the game
  function without(L, c) { const o = L.slice(); o.splice(o.indexOf(c), 1); return o; }
  function sink(st, s) { const D = X(st); D.ships.splice(D.ships.indexOf(s), 1); if (D.cur === s.id) D.cur = null; }
  const gold = (st, p, n) => { X(st).gold[p] += n; };
  const dieOf = st => 1 + Math.floor(E.rnd(st) * 6); // not the dice's own stream: that one is only for the turn's roll

  // ---- missions
  function advance(st, p, key, n) {
    const D = X(st), T = D.track[key], max = TRACK[key].length - 1;
    for (let i = 0; i < n && T.pos[p] < max; i++) { T.pos[p]++; T.at[p] = ++D.trackSeq; }
  }
  function leader(st, key) { // furthest along; on a tie whoever got there first
    const T = X(st).track[key]; let b = -1;
    T.pos.forEach((c, p) => { if (c > 0 && (b < 0 || c > T.pos[b] || (c === T.pos[b] && T.at[p] < T.at[b]))) b = p; });
    return b;
  }
  function settleLairs(st) { // hideouts taken this turn
    const D = X(st), who = []; for (let i = 0; i < st.n; i++) who.push((st.turn + i) % st.n);
    for (const h of D.toResolve.splice(0)) {
      const L = D.lairs[h], in_ = who.filter(p => L.crew[p] > 0);
      in_.forEach(p => { gold(st, p, 2); advance(st, p, 'lair', 1); });
      const rolls = []; let left = in_;
      while (left.length > 1) {
        const r = left.map(p => ({ p, d: dieOf(st), c: L.crew[p] })); rolls.push(r);
        const top = Math.max(...r.map(x => x.d + x.c)); let best = r.filter(x => x.d + x.c === top);
        const most = Math.max(...best.map(x => x.c)); best = best.filter(x => x.c === most); left = best.map(x => x.p);
      }
      const hero = left[0]; advance(st, hero, 'lair', 1); L.crew[hero]--; D.crews[hero]++;
      L.taken = true; const num = D.secret.lairs.pop(); E.setTile(st, h, FIELD, num);
      E.log(st, { k: 'ep.lair', p: st.turn, h, who: in_, rolls, hero, num });
    }
  }

  // ---- exploring
  function reveal(st, p, s, h) {
    const D = X(st), t = D.secret.tiles[h], w = D.region[h]; delete D.secret.tiles[h]; D.left[w]--;
    let num = 0, got = -1, paid = 2;
    if (t.c >= 0) { num = D.secret.nums[w].pop(); if (E.give(st, p, t.c, 1)) { got = t.c; paid = 0; } }
    E.setTile(st, h, t.c, num);
    if (t.c === FIELD) D.lairs[h] = { crew: st.players.map(() => 0), taken: false };
    if (t.c === SHOAL) D.shoal[h] = { num: t.num, fish: false };
    if (t.c === VILLAGE) D.village[h] = { kind: t.kind, num: t.num || 0, crew: st.players.map(() => false) };
    gold(st, p, paid); s.done = true; if (D.cur === s.id) D.cur = null;
    E.log(st, { k: 'ep.found', p, h, res: t.c, num: num || t.num || 0, got, gold: paid, kind: t.kind || '' });
  }

  // ---- the pirate
  const tolled = (st, p, s, e) => { const P = X(st).pirate; return P.p >= 0 && P.p !== p && !s.toll && [s.e, e].some(f => E.geo(st).E[f].hexes.includes(P.h)); };
  const pirateTiles = (st, old) => { const D = X(st), g = E.geo(st); return st.hexRes.map((r, h) => h).filter(h => (st.hexRes[h] === SEA || st.hexRes[h] === SHOAL) && h !== old && !g.hexAdj[h].some(j => D.home.includes(j))); };
  function prey(st, p, h) {
    const near = new Set(tab(st).round[h]), out = new Set();
    for (const s of X(st).ships) if (s.p !== p && near.has(s.e) && (E.sum(st.players[s.p].res) > 0 || X(st).gold[s.p] > 0)) out.add(s.p);
    return [...out].sort((a, b) => a - b);
  }

  // ---- sailing: an edge holds two ships; a ship may pass a full one if it can still get off it
  function canRest(st, p, s, e, moves, paid) {
    let at = [e]; const seen = new Set(at), P = X(st).pirate, hot = f => P.p >= 0 && P.p !== p && E.geo(st).E[f].hexes.includes(P.h);
    for (let k = 0; k < moves && at.length; k++) {
      const nx = [];
      for (const f of at) for (const n of tab(st).next[f]) {
        if (seen.has(n) || !route(st, n) || (!paid && (hot(f) || hot(n)))) continue;
        const room = shipsAt(st, n) - (s.e === n ? 1 : 0) < 2; if (room) return true;
        if (unknown(st, n).length) continue; seen.add(n); nx.push(n);
      }
      at = nx;
    }
    return false;
  }
  const crowded = st => { const c = shipOf(st, X(st).cur); return !!c && shipsAt(st, c.e) > 2; };
  const FULL = 'Two ships are already there';

  // A move = who may try what (cands), why not (bad) and what it does. The reasons are the errors the player reads.
  function move(in_, cands, bad, run, more) {
    return Object.assign({ in: in_, free: true, list: (st, p) => cands(st, p).filter(a => !bad(st, p, a)), apply(st, p, a) { const w = bad(st, p, a); if (w) E.fail(w); run(st, p, a); } }, more);
  }
  const BUILD = ['main', 'build'], GO = ['ep.move'], UNDO = { undo: true };
  const own = (st, p, a) => { const s = shipOf(st, a.s); return s && s.p === p ? s : null; };
  const pick = 'Pick one of your ships';
  const each = f => (st, p) => [].concat(...mine(st, p).map(s => f(st, p, s).map(a => Object.assign({ s: s.id }, a))));

  const docked = (st, p, s) => E.geo(st).E[s.e].v.filter(v => isPort(st, p, v));
  const places = (st, p) => portsOf(st, p).map(v => ({ at: { v }, has: dockAt(st, v) })).concat(mine(st, p).filter(s => docked(st, p, s).length).map(s => ({ at: { s: s.id }, has: s.hold })));
  // what has to go overboard for one more `what`: [] = there is room; each entry = one way
  const drops = (L, what) => fits(L.concat(what)) ? [] : what === 'settler' ? [L] : L.length === 2 ? [...new Set(L)].filter(c => c !== what).map(c => [c]) : [L];
  function loader(what) {
    const supply = what === 'settler' ? 'settlers' : 'crews', id = 'ep.' + what;
    const room = st => (st, p) => places(st, p).some(q => fits(q.has.concat(what)));
    return move(BUILD, (st, p) => {
      if (X(st)[supply][p] < 1 || !E.affords(st, p, id)) return [];
      const L = places(st, p), free = L.filter(q => fits(q.has.concat(what)));
      return free.length ? free.map(q => q.at) : [].concat(...L.map(q => drops(q.has, what).map(drop => Object.assign({ drop }, q.at))));
    }, (st, p, a) => {
      if (what === 'crew' && !X(st).missions) return 'Not in this scenario';
      if (X(st)[supply][p] < 1) return 'No ' + supply + ' left';
      if (!E.affords(st, p, id)) return what === 'crew' ? 'Need sheep + ore' : 'Need wood, brick, sheep, wheat';
      const q = places(st, p).find(x => (a.s === undefined ? x.at.v === a.v && a.v !== undefined : x.at.s === a.s)); if (!q) return 'Pick your port town or a ship next to it';
      if (fits(q.has.concat(what))) return a.drop ? 'There is room already' : '';
      if (room()(st, p)) return 'No room there';
      return Array.isArray(a.drop) && drops(q.has, what).some(d => String(d) === String(a.drop)) ? '' : 'No room there';
    }, (st, p, a) => {
      E.payFor(st, p, id); const s = own(st, p, a); let L = s ? s.hold : dockAt(st, a.v);
      if (a.drop) { a.drop.forEach(c => { L = without(L, c); }); lose(st, p, a.drop); }
      L = L.concat(what).sort(); if (s) s.hold = L; else setDock(st, a.v, L);
      X(st)[supply][p]--;
      E.log(st, Object.assign({ k: id, p }, s ? { s: s.id } : { v: a.v }));
    }, UNDO);
  }

  const card = (st, r) => Number.isInteger(r) && r >= 0 && r < 5;
  const FIVE = [0, 1, 2, 3, 4];
  const moves = {
    // ---- trade and build
    port: move(BUILD, (st, p) => (E.affords(st, p, 'ep.port') ? st.vOwner.map((o, v) => ({ v })).filter(a => st.vOwner[a.v] === p && st.vLevel[a.v] === 1) : []), (st, p, a) => {
      if (st.vOwner[a.v] !== p || st.vLevel[a.v] !== 1 || !coastal(st, a.v)) return 'Needs one of your coast settlements';
      if (E.citiesLeft(st, p) < 1) return 'No port towns left';
      return E.affords(st, p, 'ep.port') ? '' : 'Need 2 wheat + 2 ore';
    }, (st, p, a) => { E.payFor(st, p, 'ep.port'); st.vLevel[a.v] = 2; E.log(st, { k: 'ep.port', p, v: a.v }); E.built(st, p, 'ep.port', a.v); }, UNDO),

    ship: move(BUILD, (st, p) => {
      if (!E.affords(st, p, 'ep.ship')) return [];
      const S = mine(st, p), out = [...new Set([].concat(...portsOf(st, p).map(v => E.geo(st).V[v].edges)))].map(e => ({ e }));
      return S.length < 3 ? out : [].concat(...out.map(a => S.map(s => ({ e: a.e, scrap: s.id }))));
    }, (st, p, a) => {
      if (!E.affords(st, p, 'ep.ship')) return 'Need wood + sheep';
      const old = a.scrap === undefined ? null : shipOf(st, a.scrap), full = mine(st, p).length >= 3;
      if (full && (!old || old.p !== p)) return 'Pick a ship to replace';
      if (!full && a.scrap !== undefined) return 'You still have a ship left';
      const e = E.geo(st).E[a.e]; if (!e || !route(st, a.e) || !e.v.some(v => isPort(st, p, v))) return 'Put the ship next to your port town';
      if (unknown(st, a.e).length) return 'Too close to unexplored water';
      return shipsAt(st, a.e) - (old && old.e === a.e ? 1 : 0) >= 2 ? FULL : '';
    }, (st, p, a) => {
      E.payFor(st, p, 'ep.ship'); if (a.scrap !== undefined) { const old = shipOf(st, a.scrap); lose(st, p, old.hold); sink(st, old); }
      launch(st, p, a.e); E.log(st, { k: 'ep.ship', p, e: a.e, scrap: a.scrap === undefined ? 0 : 1 }); E.built(st, p, 'ep.ship', a.e);
    }, UNDO),
    settler: loader('settler'),
    crew: loader('crew'),

    sell: move(['main'], () => FIVE.map(give => ({ give })), (st, p, a) => (card(st, a.give) && st.players[p].res[a.give] >= 3 ? '' : 'Need 3 of the same'),
      (st, p, a) => { E.take(st, p, a.give, 3); gold(st, p, 1); E.log(st, { k: 'ep.sell', p, give: a.give, c: 3 }); }, UNDO),
    buy: move(['main'], () => FIVE.map(get => ({ get })), (st, p, a) => (!card(st, a.get) ? 'Pick a card' : X(st).buys >= 2 ? 'Only two gold buys a turn' : X(st).gold[p] < 2 ? 'Need 2 gold' : st.bank[a.get] < 1 ? 'The bank is out of ' + E.RES[a.get] : ''),
      (st, p, a) => { gold(st, p, -2); X(st).buys++; E.give(st, p, a.get, 1); E.log(st, { k: 'ep.buy', p, get: a.get }); }, UNDO),
    sale: move(['main'], () => FIVE.map(give => ({ give })), (st, p, a) => { const n = friends(st, p, 'sale').length; return !n ? 'Needs a trading village' : X(st).sales >= n ? 'No quick sales left this turn' : card(st, a.give) && st.players[p].res[a.give] > 0 ? '' : 'You don\'t have that'; },
      (st, p, a) => { E.take(st, p, a.give, 1); gold(st, p, 1); X(st).sales++; E.log(st, { k: 'ep.sell', p, give: a.give, c: 1 }); }, UNDO),
    sail: move(['main'], () => [{}], () => '', st => { E.ask(st, 'ep.move'); }),

    // ---- sailing
    step: move(GO, each((st, p, s) => (s.done ? [] : tab(st).next[s.e].map(e => ({ e })))), (st, p, a) => {
      const s = own(st, p, a), D = X(st); if (!s) return pick;
      if (s.done) return 'This ship is finished for this turn';
      if (D.cur !== s.id && crowded(st)) return FULL;
      if (s.used >= range(st, s)) return 'No moves left';
      if (!tab(st).next[s.e].includes(a.e) || !route(st, a.e)) return 'Ships sail along the water';
      const pay = tolled(st, p, s, a.e); if (pay && D.gold[p] < 1) return 'Need 1 gold for the pirate\'s toll';
      if (shipsAt(st, a.e) < 2) return '';
      return unknown(st, a.e).length || !canRest(st, p, s, a.e, range(st, s) - s.used - 1, pay || s.toll || D.gold[p] > 0) ? FULL : '';
    }, (st, p, a) => {
      const s = own(st, p, a), D = X(st), from = s.e, pay = tolled(st, p, s, a.e);
      if (D.cur !== null && D.cur !== s.id) shipOf(st, D.cur).done = true;
      if (pay) { gold(st, p, -1); s.toll = true; }
      s.e = a.e; s.used++; D.cur = s.id;
      E.log(st, { k: 'ep.step', p, s: s.id, from, e: a.e, toll: pay ? 1 : 0 });
      const near = unknown(st, a.e);
      if (near.length === 1) reveal(st, p, s, near[0]); else if (near.length) E.ask(st, 'ep.pick', { s: s.id, tiles: near }, { now: true });
    }),
    boost: move(GO, each(() => [{}]), (st, p, a) => { const s = own(st, p, a); return !s ? pick : s.done ? 'This ship is finished for this turn' : s.boost ? 'Already boosted' : st.players[p].res[2] < 1 ? 'Need 1 sheep' : ''; },
      (st, p, a) => { E.payFor(st, p, 'ep.boost'); own(st, p, a).boost = true; E.log(st, { k: 'ep.boost', p, s: a.s }); }, UNDO),

    cargo: move(GO, each((st, p, s) => [].concat(...docked(st, p, s).map(v => {
      const all = s.hold.concat(dockAt(st, v)), seen = new Set(), out = [];
      for (let b = 0; b < 1 << all.length; b++) { const hold = all.filter((_, i) => b >> i & 1).sort(), dock = all.filter((_, i) => !(b >> i & 1)).sort(), k = hold.join(); if (!seen.has(k)) { seen.add(k); out.push({ v, hold, dock }); } }
      return out;
    }))), (st, p, a) => {
      const s = own(st, p, a); if (!s) return pick;
      if (!docked(st, p, s).includes(a.v)) return 'Your ship isn\'t at that port town';
      if (!Array.isArray(a.hold) || !Array.isArray(a.dock) || String(a.hold.concat(a.dock).sort()) !== String(s.hold.concat(dockAt(st, a.v)).sort()) || !fits(a.hold) || !fits(a.dock)) return 'That doesn\'t fit';
      return String(a.hold.slice().sort()) === String(s.hold) ? 'That changes nothing' : '';
    }, (st, p, a) => { const s = own(st, p, a); s.hold = a.hold.slice().sort(); setDock(st, a.v, a.dock); E.log(st, { k: 'ep.cargo', p, s: s.id, v: a.v }); }, UNDO),
    dump: move(GO, (st, p) => [].concat(...mine(st, p).map(s => [...new Set(s.hold)].map(what => ({ s: s.id, what }))), ...portsOf(st, p).map(v => [...new Set(dockAt(st, v))].map(what => ({ v, what })))),
      (st, p, a) => { const s = own(st, p, a), L = s ? s.hold : a.s === undefined && isPort(st, p, a.v) ? dockAt(st, a.v) : []; return L.includes(a.what) ? '' : 'Nothing there'; },
      (st, p, a) => { const s = own(st, p, a); if (s) s.hold = without(s.hold, a.what); else setDock(st, a.v, without(dockAt(st, a.v), a.what)); lose(st, p, [a.what]); E.log(st, { k: 'ep.dump', p, what: a.what }); }, UNDO),
    land: move(GO, each((st, p, s) => (s.hold[0] === 'settler' ? E.geo(st).E[s.e].v.map(v => ({ v })) : [])), (st, p, a) => {
      const s = own(st, p, a); if (!s) return pick;
      if (s.hold[0] !== 'settler') return 'No settler aboard';
      if (E.settlesLeft(st, p) < 1) return 'No settlements left';
      if (!E.geo(st).E[s.e].v.includes(a.v)) return 'Your ship isn\'t there';
      if (!E.landCorner(st, a.v) && !unknown(st, s.e).length) return 'No land there';
      return shutAt(st, p, E.geo(st).V[a.v].hexes) || (E.farEnough(st, a.v) ? '' : 'Too close to another town');
    }, (st, p, a) => {
      const s = own(st, p, a); X(st).settlers[p]++; sink(st, s); st.vOwner[a.v] = p; st.vLevel[a.v] = 1;
      E.log(st, { k: 'ep.land', p, v: a.v }); E.built(st, p, 'settle', a.v);
    }),

    // ---- missions
    raid: move(GO, each((st, p, s) => (s.hold.includes('crew') ? [].concat(...tab(st).touch[s.e].filter(h => X(st).lairs[h]).map(h => [{ h, c: 1 }, { h, c: 2 }])) : [])), (st, p, a) => {
      const s = own(st, p, a), L = X(st).lairs[a.h]; if (!s) return pick;
      if (!L || L.taken || !tab(st).touch[s.e].includes(a.h)) return 'No hideout next to that ship';
      if (!(a.c === 1 || a.c === 2) || s.hold.filter(c => c === 'crew').length < a.c) return 'Not enough crews aboard';
      return E.sum(L.crew) + a.c > 3 ? 'Only 3 crews fit there' : '';
    }, (st, p, a) => {
      const s = own(st, p, a), L = X(st).lairs[a.h]; for (let i = 0; i < a.c; i++) s.hold = without(s.hold, 'crew');
      L.crew[p] += a.c; const full = E.sum(L.crew) === 3; if (full) X(st).toResolve.push(a.h);
      E.log(st, { k: 'ep.raid', p, h: a.h, c: a.c, full: full ? 1 : 0 });
    }),
    pickup: move(GO, each((st, p, s) => [].concat(...tab(st).touch[s.e].filter(h => X(st).lairs[h]).map(h => [{ h, c: 1 }, { h, c: 2 }]))), (st, p, a) => {
      const s = own(st, p, a), L = X(st).lairs[a.h]; if (!s) return pick;
      if (!L || !L.taken || !tab(st).touch[s.e].includes(a.h) || !(a.c === 1 || a.c === 2) || L.crew[p] < a.c) return 'No crews to pick up';
      return fits(s.hold.concat(Array(a.c).fill('crew'))) ? '' : 'No room aboard';
    }, (st, p, a) => { const s = own(st, p, a); X(st).lairs[a.h].crew[p] -= a.c; s.hold = s.hold.concat(Array(a.c).fill('crew')).sort(); E.log(st, { k: 'ep.pickup', p, h: a.h, c: a.c }); }, UNDO),
    nets: move(GO, () => [{}], st => (!has(st, 'fish') ? 'Not in this scenario' : X(st).fishRolled ? 'Already rolled' : X(st).fishLeft < 1 ? 'No catches left' : crowded(st) ? 'Finish moving this ship first' : ''), (st, p) => {
      const D = X(st), c = shipOf(st, D.cur); if (c) { c.done = true; D.cur = null; }
      const d = dieOf(st); D.fishRolled = true; D.fishDie = d; let at = -1;
      for (const h of Object.keys(D.shoal)) if (D.shoal[h].num === d && !D.shoal[h].fish && D.pirate.h !== +h) { D.shoal[h].fish = true; D.fishLeft--; at = +h; }
      E.log(st, { k: 'ep.nets', p, d, h: at });
    }),
    net: move(GO, each((st, p, s) => tab(st).touch[s.e].filter(h => X(st).shoal[h]).map(h => ({ h }))), (st, p, a) => {
      const s = own(st, p, a), F = X(st).shoal[a.h]; return !s ? pick : !F || !F.fish || !tab(st).touch[s.e].includes(a.h) ? 'No catch there' : s.hold.length ? 'The hold must be empty' : '';
    }, (st, p, a) => { X(st).shoal[a.h].fish = false; own(st, p, a).hold = ['fish']; E.log(st, { k: 'ep.net', p, h: a.h }); }, UNDO),
    trade: move(GO, each((st, p, s) => tab(st).touch[s.e].filter(h => X(st).village[h]).map(h => ({ h }))), (st, p, a) => {
      const s = own(st, p, a), T = X(st).village[a.h]; if (!s) return pick;
      return !T || !tab(st).touch[s.e].includes(a.h) ? 'No village next to that ship' : T.crew[p] ? 'You already have a crew there' : s.hold.includes('crew') ? '' : 'No crew aboard';
    }, (st, p, a) => { const s = own(st, p, a), T = X(st).village[a.h]; T.crew[p] = true; s.hold = without(s.hold, 'crew').concat('spice').sort(); E.log(st, { k: 'ep.trade', p, h: a.h, kind: T.kind }); }, UNDO),
    deliver: move(GO, each(() => [{}]), (st, p, a) => {
      const s = own(st, p, a); return !s ? pick : !s.hold.some(c => c === 'fish' || c === 'spice') ? 'Nothing to deliver' : E.geo(st).E[s.e].v.some(v => X(st).docks.includes(v)) ? '' : 'Sail to a dock first';
    }, (st, p, a) => {
      const s = own(st, p, a), f = s.hold.filter(c => c === 'fish').length, z = s.hold.filter(c => c === 'spice').length;
      s.hold = s.hold.filter(c => c !== 'fish' && c !== 'spice'); X(st).fishLeft += f;
      if (f) advance(st, p, 'fish', f); if (z) advance(st, p, 'spice', z);
      E.log(st, { k: 'ep.deliver', p, fish: f, spice: z });
    }),
    chase: move(GO, each(() => [{}]), (st, p, a) => {
      const s = own(st, p, a), P = X(st).pirate; if (!s) return pick;
      if (P.p < 0 || P.p === p || !tab(st).touch[s.e].includes(P.h)) return 'No pirate next to that ship';
      return s.used > 0 || s.done ? 'This ship has already moved' : s.tried ? 'This ship has already tried' : '';
    }, (st, p, a) => {
      const s = own(st, p, a), P = X(st).pirate, d = dieOf(st), ok = d === 6 || friends(st, p, 'guard').some(t => t.num === d); s.tried = true;
      E.log(st, { k: 'ep.chase', p, s: s.id, d, ok: ok ? 1 : 0, from: P.p });
      if (ok) { X(st).pirate = { p: -1, h: -1 }; E.ask(st, 'ep.pirate', { old: P.h }, { now: true }); }
    }),
    done: move(GO, () => [{}], st => (crowded(st) ? FULL : ''), st => { E.done(st); E.endTurn(st); }),
  };

  function launch(st, p, e, hold) { const D = X(st), s = { id: D.nextShip++, p, e, hold: hold || [], used: 0, boost: false, toll: false, tried: false, done: false }; D.ships.push(s); return s; }

  // ------------------------------------------------------------ setup (scenarios 2-5)
  function setupSteps(st) {
    const f = st.x.first, seats = []; for (let i = 0; i < st.n; i++) if (real(st, (f + i) % st.n)) seats.push((f + i) % st.n);
    const back = seats.slice().reverse(), two = seats.length === 2, S = (list, what) => list.map(p => [p, what]);
    return [].concat(S(seats, 'port'), two ? S(seats, 'nport') : [], S(back, 'town'), two ? S(back, 'ntown') : [], ...seats.map(p => [[p, 'road'], [p, 'ship']]));
  }
  // Can k more port towns still go on the open corners L? With six players, five of them can take up all 15 harbour corners,
  // so the one corner that would leave the last player without any is not offered. (One port town takes 3 corners at most.)
  const allFit = (g, L, k) => k < 1 || L.length > 3 * (k - 1) || L.some(v => allFit(g, openAfter(g, L, v), k - 1));
  const openAfter = (g, L, v) => L.filter(w => w !== v && !g.V[v].adj.includes(w));
  const setup = {
    who: (st, d) => [d.steps[d.i][0]],
    list(st, p, d) {
      const what = d.steps[d.i][1], g = E.geo(st), D = X(st);
      if (what === 'port' || what === 'nport') { const L = D.spots.filter(v => E.farEnough(st, v)), k = d.steps.slice(d.i + 1).filter(s => s[1].endsWith('port')).length; return L.filter(v => allFit(g, openAfter(g, L, v), k)).map(v => ({ v })); }
      if (what === 'town' || what === 'ntown') return g.V.map((_, v) => v).filter(v => g.V[v].hexes.some(h => D.home.includes(h)) && E.farEnough(st, v)).map(v => ({ v }));
      if (what === 'road') return g.V[d.town[p]].edges.filter(e => st.eOwner[e] < 0 && E.landEdge(st, e)).map(e => ({ e }));
      return g.V[portsOf(st, p)[0]].edges.filter(e => route(st, e) && shipsAt(st, e) < 2 && !unknown(st, e).length).map(e => ({ e }));
    },
    apply(st, p, a, d) {
      const what = d.steps[d.i][1], neutral = what[0] === 'n', o = neutral ? st.n - 1 : p;
      if (what === 'road') { st.eOwner[a.e] = p; E.log(st, { k: 'road', p, e: a.e, setup: 1 }); E.built(st, p, 'road', a.e); }
      else if (what === 'ship') { launch(st, p, a.e, ['settler']); X(st).settlers[p]--; E.log(st, { k: 'ep.ship', p, e: a.e, setup: 1 }); }
      else {
        const port = what === 'port' || what === 'nport'; st.vOwner[a.v] = o; st.vLevel[a.v] = port ? 2 : 1; if (what === 'town') d.town[p] = a.v;
        E.log(st, { k: port ? 'ep.port' : 'settle', p: o, v: a.v, setup: 1 });
      }
      if (++d.i >= d.steps.length) { Object.keys(d.town).forEach(q => pay(st, +q, d.town[q])); E.done(st); }
    },
  };
  function pay(st, p, v) { E.geo(st).V[v].hexes.forEach(h => { if (st.hexRes[h] >= 0) E.give(st, p, st.hexRes[h], 1); }); }
  function fixedStart(st) {
    const g = E.geo(st), at = ([r, k, c]) => g.hexVerts[tileAt('s1', r, k)][c], edge = (a, b) => g.V[a].edges.find(e => g.E[e].v.includes(b));
    const seats = st.players.filter(P => P.kind !== 'none').length;
    START_SEAT[seats].map(k => START[k]).forEach((s, i) => {
      const used = i < seats, o = used ? ((st.x.first || 0) + i) % seats : st.n - 1, port = at(s.port), town = at(s.town);
      st.vOwner[port] = st.vOwner[town] = o; st.vLevel[port] = 2; st.vLevel[town] = 1; st.eOwner[edge(town, at(s.road))] = o;
      if (used) { X(st).gold[o] = START_GOLD[seats][i]; launch(st, o, edge(port, at(s.ship)), ['settler']); X(st).settlers[o]--; pay(st, o, town); }
    });
  }

  function lateGold(st) { // a little more gold for the harder seats (see LATE_GOLD)
    const T = LATE_GOLD[st.rules.x.ep.scenario], seats = st.players.filter(P => P.kind !== 'none').length, L = T && T[seats];
    if (L) L.forEach((n, i) => gold(st, ((st.x.first || 0) + i) % seats, n));
  }

  // ------------------------------------------------------------ the plug
  const NO = 'Not in this mode', solo = { city: NO, buy: NO, play: NO };
  E.X.add('ep', {
    tiles: { [SHOAL]: 'sea', [GUILD]: 'sea' },
    costs: { port: [0, 0, 0, 2, 2], ship: [1, 0, 1, 0, 0], settler: [1, 1, 1, 1, 0], crew: [0, 0, 1, 0, 1], boost: [0, 0, 1, 0, 0] },
    pieces: {
      port: { limit: 4, used: (st, p) => portsOf(st, p).length }, ship: { limit: 3, used: (st, p) => mine(st, p).length },
      settler: { limit: 2, used: (st, p) => 2 - X(st).settlers[p] }, crew: { limit: 9, used: (st, p) => 9 - X(st).crews[p] },
    },
    goods: { gold: { have: (st, p) => X(st).gold[p], move(st, from, to, n) { gold(st, from, -n); gold(st, to, n); } } },
    players: o => (scenOf(o) === 's1' ? [2, 3, 4] : [2, 3, 4, 5, 6]),
    init(st, opts, secret) {
      const id = st.rules.big ? opts.scenario + 'big' : opts.scenario, m = mapOf(id), g = E.geo(st), zero = () => st.players.map(() => 0), H = m.at.H, guild = m.at.C ? m.at.C[0] : -1;
      // harbour corners: where the first home row meets the row above it
      const row = m.desc.at[H[0]][1], first = H.filter(h => m.desc.at[h][1] === row), above = new Set([].concat(...m.desc.at.map((t, h) => (t[1] === row - 1 ? g.hexVerts[h] : []))));
      const track = {}; SCEN[opts.scenario].missions.forEach(k => { track[k] = { pos: zero(), at: zero() }; });
      return {
        board: id, missions: SCEN[opts.scenario].missions.length, region: m.chars.map(c => (c === 'M' ? 0 : c === 'U' ? 1 : -1)), home: H.slice(),
        spots: [...new Set([].concat(...first.map(h => g.hexVerts[h])))].filter(v => above.has(v)).sort((a, b) => a - b),
        guild, docks: guild < 0 ? [] : [g.hexVerts[guild][5], g.hexVerts[guild][1]],
        gold: st.players.map(P => (P.kind === 'none' ? 0 : 2)), ships: [], nextShip: 1, dock: {}, settlers: st.players.map(P => (P.kind === 'none' ? 0 : 2)), crews: st.players.map(P => (P.kind === 'none' || !SCEN[opts.scenario].missions.length ? 0 : 9)),
        buys: 0, sales: 0, cur: null, fishRolled: false, fishLeft: track.fish ? (st.rules.big ? 8 : 6) : 0, fishDie: 0, shoal: {}, lairs: {}, toResolve: [], village: {},
        pirate: { p: -1, h: -1 }, track, trackSeq: 0, left: [m.at.M.length, m.at.U.length], secret,
      };
    },
    points(st, p) {
      const out = [], T = X(st).track;
      for (const k of Object.keys(T)) { const n = TRACK[k][T[k].pos[p]]; if (n) out.push([LABEL[k], n]); if (leader(st, k) === p) out.push([LABEL[k] + ': in the lead', 1]); }
      return out;
    },
    hide(g, st) { if (st.phase !== 'over') delete g.x.ep.secret; },
    moves,
    phases: {
      setup, move: {},
      pick: { list: (st, p, d) => d.tiles.map(h => ({ h })), apply(st, p, a, d) { E.done(st); reveal(st, p, shipOf(st, d.s), a.h); } },
      pirate: {
        who: (st, d) => (pirateTiles(st, d.old).length ? [st.turn] : []),
        list: (st, p, d) => [].concat(...pirateTiles(st, d.old).map(h => { const v = prey(st, p, h); return (v.length ? v : [-1]).map(from => ({ h, from })); })),
        apply(st, p, a) {
          const D = X(st), F = D.shoal[a.h]; E.done(st); D.pirate = { p, h: a.h };
          if (F && F.fish) { F.fish = false; D.fishLeft++; }
          const cards = a.from >= 0 && E.sum(st.players[a.from].res) > 0;
          if (a.from >= 0 && !cards) { gold(st, a.from, -1); gold(st, p, 1); }
          E.log(st, { k: 'ep.pirate', p, h: a.h, from: a.from, gold: a.from >= 0 && !cards ? 1 : 0 });
          if (cards) { const r = E.steal(st, a.from, p); E.log(st, { k: 'robber', p, h: a.h, from: a.from, r, pirate: 1 }); } // the core hides r from the others
        },
      },
    },
    on: {
      rules(R, n, seats) {
        const o = R.x.ep; o.scenario = scenOf(o); const goal = SCEN[o.scenario].goal;
        if (Object.keys(R.x).length > 1) E.fail('Explorers & Pirates can\'t be combined with the other expansions');
        if (n < 2 || n > (o.scenario === 's1' ? 4 : 6)) E.fail(o.scenario === 's1' ? 'First Crossing is for 2-4 players' : 'Explorers & Pirates is for 2-6 players');
        R.vp = Number.isInteger(o.vp) ? Math.max(goal - 2, Math.min(goal + 3, o.vp)) : goal; R.maxTurns = 900; delete R.friendly;
        if (n === 2 || (o.scenario === 's1' && n === 3)) seats.push({ name: 'Neutral', kind: 'none' }); // its towns only stand in the way
      },
      setup(st) { if (st.rules.x.ep.scenario === 's1') return fixedStart(st); lateGold(st); E.ask(st, 'ep.setup', { steps: setupSteps(st), i: 0, town: {} }); },
      turnStart(st) { const D = X(st); D.buys = D.sales = 0; D.cur = null; D.fishRolled = false; D.fishDie = 0; for (const s of D.ships) { s.used = 0; s.boost = s.toll = s.tried = s.done = false; } },
      produced(st, t, got) { // cleared gold fields pay 2 gold a building; whoever got no card gets 1 gold
        const pays = st.players.map(() => 0), O = st.vOwner;
        for (const h of Object.keys(X(st).lairs)) if (X(st).lairs[h].taken && st.hexNum[h] === t) for (const v of E.geo(st).hexVerts[h]) if (O[v] >= 0 && real(st, O[v])) pays[O[v]] += 2;
        st.players.forEach((P, p) => { if (real(st, p) && !E.sum(got[p])) pays[p]++; });
        pays.forEach((n, p) => gold(st, p, n));
        if (E.sum(pays)) E.log(st, { k: 'ep.gold', p: st.turn, gain: pays });
      },
      turnEnd(st) { settleLairs(st); },
    },
    wrap: {
      board: (next, st, n, R) => deal(st, n, R),
      order: () => [],
      deck: () => [],
      can: (next, st, p, t) => solo[t] || next(),
      cost: (next, st, p, what) => next(),
      road: (next, st, p, e) => next() && !shutAt(st, p, E.geo(st).E[e].hexes),
      town: (next, st, p, v) => next() && !shutAt(st, p, E.geo(st).V[v].hexes),
      routes: () => [],
      yields(next, st, h) { const y = st.bank.map(() => 0), r = st.hexRes[h]; if (r >= 0) y[r] = 1; return y; }, // a port town also gives one
      rate: () => 3,
      robber(next, st) { if (X(st).missions) E.ask(st, 'ep.pirate', { old: X(st).pirate.h }); },
    },
  });

  // for the computer player, the page and the tests
  const api = { SCEN, LAND, MORE, NUMS, LAIR_NUM, BOARDS, TRACK, LABEL, START, START_GOLD, LATE_GOLD, START_SEAT, FIELD, SHOAL, VILLAGE, GUILD, tab, mapOf, tileAt, coastal, shutAt, fits, range, leader, friends, unknown, shipsAt, portsOf, dockAt, prey, pirateTiles, tolled, docked, places };
  E.X.mods.ep.api = api;
  if (node) module.exports = api;
})(typeof window !== 'undefined' ? window : globalThis);
