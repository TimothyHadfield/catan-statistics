// Islands (`sea`): ships, the pirate, gold and hidden tiles, on maps with several islands. Rules: docs/expansions/sea-spec.md,
// hooks: docs/expansions/API.md. State: st.x.sea (made in init), options: st.rules.x.sea = { scenario, mixed }.
(function (root) {
  'use strict';
  const node = typeof module !== 'undefined' && module.exports;
  const E = node ? require('../engine.js') : root.CatanEngine;
  const { DESERT, SEA, HIDDEN, GOLD } = E.TILE;
  const D = st => st.x.sea;
  const SIDE = ['NE', 'E', 'SE', 'SW', 'W', 'NW'], KIND = { W: 0, B: 1, S: 2, H: 3, O: 4, D: DESERT, '~': SEA, '?': HIDDEN, G: GOLD, '*': DESERT };
  const red = n => n === 6 || n === 8, extreme = n => n === 2 || n === 3 || n === 11 || n === 12;
  const times = (o, val = k => k) => [].concat(...Object.keys(o).map(k => Array(o[k]).fill(val(k))));

  // ------------------------------------------------------------ scenarios
  // goal = points to win; each = points for a first town in a new region; sizes = the maps there are (3 and 4 players, 6 = 5-6);
  // start: 'main' = start towns only at region 1; home: the regions with your start towns never pay you
  const SC = {
    shores: { name: 'New shores', goal: 14, each: 2, sizes: [3, 4, 6], start: 'main' },
    four: { name: 'Four islands', goal: 13, each: 2, sizes: [3, 4, 6], home: true },
    fog: { name: 'Hidden islands', goal: 12, each: 0, sizes: [3, 4, 6] },
    desert: { name: 'Across the desert', goal: 14, each: 2, sizes: [3, 4, 6], start: 'main' },
    world: { name: 'Random islands', goal: 12, each: 1, sizes: [3, 4, 6], home: true },
  };
  const optsOf = o => { const s = (o && o.scenario) || 'shores'; return SC[s] ? s : null; };
  const seatsFor = id => [3, 4, 5, 6].filter(n => SC[id].sizes.includes(Math.min(n, 5) === 5 ? 6 : n));
  // with Cities and Knights: the maps whose own rules need no development cards or goods of their own (docs/expansions/mix-log.md)
  const ownRules = ['tribe', 'cloth', 'wonders', 'pirates'], withCk = id => !ownRules.includes(id);
  /** The maps to choose from when the expansions in x ({ key: truthy }) are on too, and the points to win there. */
  const scenariosWith = x => Object.keys(SC).filter(id => !(x && x.ck) || withCk(id)), goalOf = (id, x) => SC[id].goal + (x && x.ck ? 2 : 0);
  const mapFor = (id, n) => { const size = n >= 5 ? 6 : n; return MAPS[id] ? id : id === 'four' && size === 6 ? 'six6' : id + size; };

  // ------------------------------------------------------------ maps (docs/expansions/sea-spec.md, 3.2)
  // A row is a list of tiles: W wood, B brick, S sheep, H wheat, O ore, G gold, D desert + number; ~ sea, ? hidden,
  // * drawn at random. ports: [row, column, side, type] of the land tile, '?' = shuffled from the pool.
  const MAPS = {
    shores3: {
      rows: [
        'B12 G5 ~ ~',
        '~ ~ ~ S4 O9',
        '~ H4 S6 ~ H3 ~',
        '~ S2 O5 W10 ~ G4 ~',
        'B8 S10 S9 W8 ~ ~',
        'H11 O3 B11 ~ O8',
        'H6 W5 ~ B10',
      ],
      robber: [0,0], pirate: [3,6],
      ports: [[2,1,'W','wheat'], [2,2,'E','any'], [4,0,'NW','ore'], [4,3,'NE','sheep'], [4,0,'SW','any'], [6,0,'W','brick'], [6,1,'E','any'], [6,1,'SW','wood']],
    },
    shores4: {
      rows: [
        'O8 S11 ~ G4 ~',
        '~ ~ ~ ~ B5 O2',
        '~ S5 W6 O4 ~ W9 ~',
        '~ H12 B11 H3 S9 ~ G10 ~',
        'B6 W10 D H11 W5 ~ ~',
        'O3 S4 B9 S8 ~ B3',
        'H8 W2 O10 ~ H6',
      ],
      robber: [4,2], pirate: [3,7],
      ports: [[2,1,'W','any'], [2,3,'NW','ore'], [3,4,'NE','any'], [4,0,'NW','sheep'], [4,0,'SW','brick'], [4,4,'SE','wheat'], [6,0,'W','any'], [6,2,'E','any'], [6,1,'SW','wood']],
    },
    four3: {
      rows: [
        '~ ~ H4 S3',
        'O4 W9 ~ H9 B5',
        'S6 O10 ~ W8 B11 ~',
        '~ ~ ~ ~ ~ ~ ~',
        'H11 O8 W3 ~ B10 B6',
        'W5 S9 ~ O2 H5',
        'S12 ~ ~ ~',
      ],
      robber: [6,0], pirate: null,
      ports: [[2,0,'NW','any'], [1,1,'SE','ore'], [1,4,'NE','any'], [2,4,'SW','brick'], [4,0,'NE','wood'], [4,0,'SW','any'], [5,3,'NW','any'], [4,5,'SE','wheat'], [5,1,'SE','sheep']],
    },
    four4: {
      rows: [
        'S8 ~ W9 W11',
        'B10 ~ O3 H12 S5',
        'H5 W3 ~ B5 O10 ~',
        '~ ~ ~ W6 ~ ~ ~',
        'B4 S9 ~ ~ W9 S11',
        'H6 O4 B2 ~ O8',
        'S10 H11 ~ H4',
      ],
      robber: [1,3], pirate: null,
      ports: [[1,0,'W','wheat'], [2,0,'SE','any'], [3,3,'NW','any'], [1,4,'SE','wood'], [4,5,'NW','ore'], [4,5,'SE','any'], [5,1,'NE','any'], [4,0,'SW','brick'], [6,0,'W','sheep']],
    },
    fog3: {
      rows: [
        '? ? ~ B6 W11',
        '? ? ? ~ W5 H3',
        '~ ~ ~ ? ~ S8 S9',
        '~ W6 S5 ~ ? ~ O4 ~',
        '~ B11 W9 ~ ? ~ ~',
        '~ O8 H10 ~ ? ?',
        '~ S12 ~ ? ?',
      ],
      robber: [6,1], pirate: null,
      ports: [[0,3,'NE','any'], [0,4,'E','sheep'], [2,6,'NE','wheat'], [3,6,'E','any'], [3,1,'SW','ore'], [4,1,'SW','wood'], [5,2,'SE','brick'], [6,1,'W','any']],
    },
    fog4: {
      rows: [
        '? ~ B4 H10 O3',
        '? ? ~ S9 W6 B12',
        '~ ~ ? ~ ~ S10 O8',
        '~ O3 ~ ? ? ~ H11 ~',
        'H6 W4 ~ ? ? ~ W5',
        'B9 S8 ~ ? ? ~',
        'S2 W5 ~ ? ?',
      ],
      robber: [1,5], pirate: null,
      ports: [[0,2,'NE','sheep'], [0,4,'NW','wheat'], [0,4,'E','any'], [2,6,'NE','brick'], [4,6,'NE','any'], [3,1,'W','wood'], [4,0,'SW','ore'], [6,0,'W','any'], [6,0,'SE','any']],
    },
    desert3: {
      rows: [
        'G4 D ~ O8',
        'W3 D W4 ~ S12',
        'H6 D B5 S6 ~ ~',
        '~ ~ O3 W10 ~ G5 ~',
        'W11 B6 H2 B9 ~ ~',
        'O10 H9 W8 ~ H9',
        'S8 S4 ~ O5',
      ],
      robber: [1,1], pirate: null,
      ports: [[1,2,'NE','wood'], [4,1,'NW','wheat'], [4,3,'NE','any'], [4,3,'SE','any'], [4,0,'SW','sheep'], [6,0,'W','ore'], [6,1,'E','any'], [6,0,'SE','brick']],
    },
    desert4: {
      rows: [
        'G10 D W5 ~ O9',
        'O11 D B3 S6 ~ H4',
        'H8 D O8 H10 W4 ~ B2',
        '~ ~ W10 B11 S9 ~ ~ ~',
        'B12 B6 H5 W8 ~ G5 S3',
        'S3 S11 O4 ~ ~ ~',
        '~ W9 ~ O6 H12',
      ],
      robber: [1,1], pirate: null,
      ports: [[0,2,'E','brick'], [2,4,'NE','any'], [2,4,'SE','any'], [3,2,'W','sheep'], [4,3,'SE','any'], [5,0,'W','wheat'], [5,0,'SE','ore'], [6,1,'E','wood'], [6,1,'SW','any']],
    },
    tribe: {
      rows: [
        'G O ~ D O H',
        '~ ~ ~ ~ ~ ~ ~',
        'H6 W9 O11 B5 W6 O4 ~ S',
        '~ S10 B8 S4 H12 W5 S2 ~ ~',
        'W11 H9 O3 S8 B10 H3 ~ W',
        '~ ~ ~ ~ ~ ~ ~',
        'D B ~ B D G',
      ],
      robber: [6,4], pirate: [0,2],
      ports: [[0,0,'NW','?'], [0,3,'NW','?'], [2,7,'NE','?'], [4,7,'SE','?'], [6,0,'SW','?'], [6,3,'SE','?']],
    },
    cloth: {
      rows: [
        'W4 S6 B5 S11 H8',
        'H3 W12 ~ ~ W3 O9',
        'H12 ~ ~ G ~ ~ ~',
        '~ ~ D ~ ~ D ~ ~',
        '~ ~ ~ G ~ ~ O2',
        'B9 H2 ~ ~ S11 O4',
        'S10 W6 O5 H10 B8',
      ],
      robber: [2,0], pirate: [3,7],
      ports: [[0,0,'NE','?'], [0,3,'NW','?'], [1,0,'W','?'], [5,0,'W','?'], [6,1,'SW','?'], [1,5,'E','?'], [4,6,'E','?'], [5,5,'SE','?'], [6,3,'SE','?']],
    },
    pirates: {
      rows: [
        'G11 O6 ~ ~ H4 B5',
        'B ~ ~ D ~ O9 W10',
        'H4 ~ ~ D ~ W3 S8 W5',
        '~ ~ O8 ~ ~ H6 B9 S12 ~',
        'H10 ~ ~ D ~ S11 W8 S9',
        'B ~ ~ S ~ O5 W2',
        'G3 O6 ~ ~ H10 B4',
      ],
      robber: null, pirate: [6,3],
      ports: [[0,4,'NW','?'], [0,5,'NW','?'], [0,5,'E','?'], [1,6,'E','?'], [3,7,'E','?'], [4,7,'SE','?'], [5,6,'SE','?'], [6,4,'SE','?']],
    },
    wonders: {
      rows: [
        'G8 B2 ~ O10 ~ ~',
        '~ ~ ~ W11 ~ D ~',
        'O12 H6 B11 H10 S3 W9 D ~',
        '~ O3 H4 O6 S5 B4 D ~ ~',
        'B8 S9 ~ ~ B10 ~ ~ G6',
        '~ W3 ~ W8 H9 ~ W4',
        'O5 ~ S11 S2 ~ H5',
      ],
      robber: [2,6], pirate: null,
      ports: [[2,1,'NW','?'], [2,3,'NW','?'], [2,4,'NE','?'], [3,1,'W','?'], [3,2,'SE','?'], [5,1,'W','?'], [5,4,'NE','?'], [5,4,'SE','?'], [6,2,'SE','?']],
    },
    shores6: {
      rows: [
        'G9 ~ * * * ~ O6',
        'O11 ~ * * * * ~ ~',
        'S8 ~ * * * * * ~ B12',
        '~ ~ * * * * * * ~ ~',
        'B4 ~ * * * * * ~ H3',
        'W2 ~ * * * * ~ ~',
        'G5 ~ * * * ~ G10',
      ],
      robber: null, pirate: [3,9],
      ports: [[0,3,'NE','?'], [1,2,'NW','?'], [1,5,'NE','?'], [2,2,'W','?'], [2,6,'E','?'], [3,2,'SW','?'], [3,7,'SE','?'], [5,5,'E','?'], [5,2,'SW','?'], [6,3,'SW','?'], [6,4,'SE','?']],
    },
    six6: {
      rows: [
        'S12 O4 ~ W6 ~ O9 S6',
        'W8 O10 ~ O11 B10 ~ H3 B10',
        'B11 H9 ~ S3 W4 ~ ~ W4 ~',
        '~ ~ ~ ~ ~ ~ ~ ~ ~ ~',
        '~ B4 ~ ~ S8 W10 ~ W5 H6',
        'W9 H12 ~ H5 O3 ~ B8 S9',
        'S5 O6 ~ S2 ~ B5 H2',
      ],
      robber: [0,0], pirate: [3,0],
      ports: [[0,1,'NW','?'], [0,3,'NE','?'], [0,6,'NE','?'], [1,1,'SE','?'], [2,1,'SW','?'], [1,6,'SW','?'], [5,0,'W','?'], [5,7,'E','?'], [6,1,'NE','?'], [5,3,'SW','?'], [6,5,'SW','?']],
    },
    fog6: {
      rows: [
        'W10 ~ ? ? ~ W9 H2',
        'S6 ~ ? ? ? ~ H5 O12',
        'H12 B4 ~ ? ? ? ~ S4 B8',
        '~ O11 S5 ~ ? ? ~ W6 S3 ~',
        'H6 W3 ~ ? ? ? ~ O9 H4',
        'B9 S8 ~ ? ? ? ~ B10',
        'B11 O10 ~ ? ? ~ W8',
      ],
      robber: [2,0], pirate: null,
      ports: [[1,0,'NW','any'], [2,1,'E','sheep'], [3,1,'W','ore'], [5,0,'W','any'], [6,1,'NE','any'], [0,5,'NE','wood'], [1,6,'SW','sheep'], [2,8,'NE','any'], [4,8,'NE','brick'], [4,8,'SE','wheat'], [5,7,'W','any']],
    },
    desert6: {
      rows: [
        'G4 O6 B11 ~ W12 H5 O3 B6',
        'W5 S2 D D D D D ~ ~',
        '~ ~ ~ H2 W8 S9 W10 ~ ~ G10',
        '~ O4 W5 H10 B5 S10 W4 B8 ~ ~ ~',
        'S12 H3 B12 O6 B11 O3 H9 ~ ~ O8',
        'B9 O11 ~ ~ ~ ~ ~ S11 W3',
        'S6 ~ S8 H2 ~ G4 ~ H9',
      ],
      robber: [1,2], pirate: [6,6],
      ports: [[3,1,'NW','?'], [3,3,'NW','?'], [2,6,'E','?'], [4,0,'NW','?'], [3,7,'SE','?'], [5,0,'W','?'], [4,2,'SE','?'], [4,4,'SW','?'], [4,6,'SW','?'], [5,1,'SE','?'], [6,0,'SW','?']],
    },
  };
  // regions given by hand (the others are the groups of touching land tiles, the biggest one = 1)
  const REGIONS = {
    desert3: [[[0, 0], [1, 0], [2, 0]], [[0, 3], [1, 4]], [[3, 5]], [[5, 4], [6, 3]]],
    desert4: [[[0, 0], [1, 0], [2, 0]], [[0, 4], [1, 5], [2, 6]], [[4, 5], [4, 6]], [[6, 3], [6, 4]]],
    desert6: [[[0, 0], [0, 1], [0, 2], [1, 0], [1, 1]], [[0, 4], [0, 5], [0, 6], [0, 7]], [[2, 9]], [[4, 9], [5, 7], [5, 8], [6, 7]], [[6, 5]], [[6, 2], [6, 3]]],
    shores6: [[[0, 0], [1, 0], [2, 0]], [[0, 6], [2, 8]], [[4, 0], [5, 0], [6, 0]], [[4, 8], [6, 6]]],
  };
  const FOG = {
    fog3: [{ '-2': 2, '-4': 2, 1: 2, 0: 1, 2: 1, 3: 2, 4: 2 }, [3, 3, 4, 5, 6, 8, 9, 10, 11, 12]],
    fog4: [{ '-2': 2, '-4': 2, 1: 2, 0: 1, 2: 1, 3: 2, 4: 2 }, [3, 4, 5, 6, 8, 9, 10, 11, 11, 12]],
    fog6: [{ '-2': 3, '-4': 3, 1: 2, 0: 2, 2: 2, 3: 2, 4: 3, '-1': 1 }, [2, 2, 3, 3, 4, 5, 5, 6, 8, 9, 10, 11, 11, 12]],
  };
  const POOL6 = [{ 0: 6, 1: 5, 2: 6, 3: 6, 4: 5, '-1': 2 }, [2, 2, 3, 3, 3, 4, 4, 4, 5, 5, 5, 6, 6, 6, 8, 8, 8, 9, 9, 9, 10, 10, 10, 11, 11, 11, 12, 12]];
  const PORTS = { 6: 1, 8: 3, 9: 4, 10: 5, 11: 5 }; // how many of the harbours are 3:1
  const portPool = k => E.RES.concat(k === 11 ? ['sheep'] : [], Array(PORTS[k]).fill('any'));

  function read(rows, ports) {
    const R = rows.map(r => r.split(' ')), wide = Math.max(...R.map(r => r.length));
    const b = E.mapBoard(R.map(r => ' '.repeat(wide - r.length) + r.map(t => t[0]).join(' '))), g = E.geoOf(b.desc);
    const first = []; R.reduce((a, r, i) => ((first[i] = a), a + r.length), 0);
    const at = ([r, c]) => first[r] + c, T = [].concat(...R);
    return { desc: b.desc, g, at, T, res: T.map(t => KIND[t[0]]), nums: T.map(t => +t.slice(1) || 0),
      ports: ports.map(([r, c, s, type]) => ({ e: E.edgeOf(g, at([r, c]), SIDE.indexOf(s)), type })) };
  }
  const landTile = r => r !== SEA && r !== HIDDEN;
  // groups of touching land tiles, the biggest first
  function groups(g, res) {
    const seen = {}, out = [];
    res.forEach((r, h) => {
      if (seen[h] || !landTile(r)) return;
      const G = [h]; seen[h] = 1; for (const x of G) for (const y of g.hexAdj[x]) if (!seen[y] && landTile(res[y])) { seen[y] = 1; G.push(y); }
      out.push(G.sort((a, b) => a - b));
    });
    return out.map((G, i) => [G, i]).sort((a, b) => b[0].length - a[0].length || a[1] - b[1]).map(x => x[0]);
  }
  // Put numbers on `places`, the hard ones first (6 and 8, then the ends of the scale), so that the wishes hold:
  // apart = no 6/8 next to a 6/8; never(res, num) = this number doesn't go on this kind of tile.
  function putNumbers(st, m, places, numbers, apart, never) {
    const spots = places.filter(h => m.res[h] >= 0 || m.res[h] === GOLD), hard = n => (red(n) ? 0 : extreme(n) ? 1 : 2);
    for (let tries = 0; tries < 3000; tries++) {
      const left = E.shuffle(st, spots.slice()), out = {}, bag = E.shuffle(st, numbers.slice()).sort((a, b) => hard(a) - hard(b));
      const num = h => (h in out ? out[h] : places.includes(h) ? 0 : m.nums[h]);
      const ok = bag.every(n => {
        const i = left.findIndex(h => !(never && never(m.res[h], n, h)) && !(apart && red(n) && m.g.hexAdj[h].some(j => red(num(j)))));
        if (i < 0) return false; out[left.splice(i, 1)[0]] = n; return true;
      });
      if (ok) { places.forEach(h => { m.nums[h] = out[h] || 0; }); return true; }
    }
    return false;
  }
  // the mixed version of a map: the tiles of these places change places, the numbers too
  function mix(st, m, places, apart, never) {
    const tiles = places.map(h => m.res[h]), numbers = places.map(h => m.nums[h]).filter(n => n);
    for (let k = 0; k < 50; k++) { E.shuffle(st, tiles); places.forEach((h, i) => { m.res[h] = tiles[i]; }); if (putNumbers(st, m, places, numbers, apart, never)) return; }
    throw new Error('This map can\'t be mixed');
  }

  // random islands: 3-4 players 44 tiles, 5-6 players 65; the two ends of the middle row are always sea
  function randomIslands(st, big) {
    const rows = (big ? [8, 9, 10, 11, 10, 9, 8] : [5, 6, 7, 8, 7, 6, 5]).map(k => Array(k).fill('~').join(' ')), m = read(rows, []);
    const ends = [m.at([3, 0]), m.at([3, big ? 10 : 7])], places = m.res.map((_, h) => h).filter(h => !ends.includes(h));
    const tiles = times(big ? { '-2': 21, '-4': 4, 0: 7, 1: 7, 2: 7, 3: 7, 4: 7, '-1': 3 } : { '-2': 19, 1: 4, 0: 5, 2: 5, 3: 5, 4: 4 }, Number);
    let best = null, size = 99;
    for (let k = 0; k < (big ? 200 : 300); k++) { // deal again until the land falls apart into islands
      E.shuffle(st, tiles); const res = m.res.slice(); places.forEach((h, i) => { res[h] = tiles[i]; });
      const G = groups(m.g, res), s = G[0].length + (G.length < 3 ? 30 : 0);
      if (s < size) { size = s; best = res; }
      if (!big && G.length >= 3 && G[0].length <= 15) break;
    }
    m.res = best;
    const land = places.filter(h => landTile(best[h]));
    const numbers = times(big ? { 2: 2, 3: 3, 4: 4, 5: 5, 6: 5, 8: 5, 9: 5, 10: 4, 11: 4, 12: 2 } : { 2: 1, 3: 3, 4: 3, 5: 3, 6: 2, 8: 2, 9: 3, 10: 3, 11: 2, 12: 1 }, Number);
    putNumbers(st, m, land, numbers, true, (r, n) => r === GOLD && red(n));
    const pool = portPool(big ? 11 : 10), coast = m.g.E.map((_, e) => e).filter(e => m.g.E[e].hexes.filter(h => landTile(best[h])).length === 1);
    for (let k = 0; k < 200 && m.ports.length < pool.length; k++) {
      const used = new Set(); m.ports = [];
      for (const e of E.shuffle(st, coast)) { const v = m.g.E[e].v; if (m.ports.length < pool.length && !v.some(x => used.has(x))) { v.forEach(x => used.add(x)); m.ports.push({ e, type: '?' }); } }
    }
    return m;
  }

  function dealBoard(st, n, R) {
    const o = R.x.sea, id = o.scenario, name = mapFor(id, n), S = SC[id], src = MAPS[name], big = n >= 5;
    const m = id === 'world' ? randomIslands(st, big) : read(src.rows, src.ports), keep = { map: name };
    const tile = x => (x ? m.at(x) : -1);
    let robber = src ? tile(src.robber) : -1; const pirate = src ? tile(src.pirate) : -1;
    const G = REGIONS[name] ? null : groups(m.g, m.res), region = m.res.map(() => 0);
    if (S.regions) S.regions(m, region);
    else if (G) { if (id !== 'fog') G.forEach((T, i) => T.forEach(h => { region[h] = i + 1; })); } else {
      m.res.forEach((r, h) => { if (landTile(r) && (r !== DESERT || m.T[h] === '*')) region[h] = 1; });
      REGIONS[name].forEach((T, i) => T.forEach(t => { region[m.at(t)] = i + 2; }));
    }
    const all = f => m.res.map((_, h) => h).filter(f), stars = all(h => m.T[h] === '*');
    if (stars.length) { const [tiles, numbers] = POOL6, bag = E.shuffle(st, times(tiles, Number)); stars.forEach((h, i) => { m.res[h] = bag[i]; }); putNumbers(st, m, stars, numbers, true); }
    if (o.mixed && S.mix) S.mix(st, m, region);
    else if (o.mixed && id !== 'world') {
      const never = id === 'desert' ? (r, x) => r === GOLD && red(x) : id === 'four' ? (r, x) => (r === 0 || r === 2) && extreme(x) : null;
      if (id === 'four' || id === 'fog') mix(st, m, all(h => landTile(m.res[h])), id === 'four', never);
      else { // the main island and the rest, each on its own (the deserts of 'desert' stay where they are)
        const main = all(h => region[h] === 1 && m.T[h] !== '*'), rest = all(h => region[h] > 1);
        if (main.length) mix(st, m, main, true, never);
        mix(st, m, rest, true, never);
      }
    }
    if (id === 'fog') { // what lies under the hidden tiles
      const [tiles, numbers] = FOG[name], T = E.shuffle(st, times(tiles, Number)), N = E.shuffle(st, numbers.slice());
      keep.hid = {}; all(h => m.res[h] === HIDDEN).forEach((h, i) => { keep.hid[h] = [T[i], T[i] === SEA || T[i] === DESERT ? 0 : N.pop()]; });
    }
    if (src && src.robber === null && stars.length) robber = m.res.indexOf(DESERT);
    else if (robber >= 0 && o.mixed && m.res[robber] !== DESERT) { const d = all(h => m.res[h] === DESERT && region[h] === 1); robber = d.length && !S.stay ? d[0] : m.nums.indexOf(12); }
    if (o.mixed || id === 'world') { const T = E.shuffle(st, m.ports.some(p => p.type === '?') ? portPool(m.ports.length) : m.ports.map(p => p.type)); m.ports.forEach((p, i) => { p.type = T[i]; }); }
    else if (m.ports.some(p => p.type === '?')) { const T = E.shuffle(st, portPool(m.ports.length)); m.ports.forEach((p, i) => { p.type = T[i]; }); }
    m.ports.forEach(p => { const h = m.g.E[p.e].hexes.find(x => m.res[x] === SEA); if (h !== undefined) p.h = h; });
    Object.assign(keep, { region, pirate });
    const b = { desc: m.desc, res: m.res, nums: m.nums, ports: m.ports, robber, keep: { sea: keep } };
    if (S.board) S.board(st, m, b, keep, n);
    return b;
  }

  // ------------------------------------------------------------ ships
  const beside = (st, h, e) => h >= 0 && E.geo(st).E[e].hexes.includes(h); // is edge e one of tile h's six
  const mine = (st, p, v, not) => E.geo(st).V[v].edges.filter(f => f !== not && D(st).ship[f] === p); // p's ships at corner v
  const shipsOf = (st, p) => { const S = D(st).ship, a = []; for (let e = 0; e < S.length; e++) if (S[e] === p) a.push(e); return a; };
  const scen = st => st.rules.x.sea.scenario;
  const regionAt = (st, v) => E.geo(st).V[v].hexes.reduce((a, h) => Math.max(a, D(st).region[h]), 0);

  const M = {
    left: 'No ships left', pay: 'Need wood + sheep', place: 'Ships must join your ships or towns, on water', pirate: 'The pirate blocks that water',
    once: 'One ship move a turn', fresh: 'That ship was built this turn', closed: 'That ship is part of a closed line', held: 'The pirate holds that ship', same: 'Move it to another edge',
    sail: 'The pirate sails to another sea tile', who: 'Pick who to rob',
  };
  /** null = p's ship may go on edge e, else why not. lifted = the ship being moved (it doesn't count). */
  function shipWhy(st, p, e, lifted) {
    const S = D(st).ship, g = E.geo(st);
    if (!(Number.isInteger(e) && e >= 0 && e < g.E.length)) return M.place;
    if (e === lifted) return M.same;
    if (S[e] >= 0 || st.eOwner[e] >= 0 || !E.seaEdge(st, e)) return M.place;
    if (!g.E[e].v.some(v => st.vOwner[v] === p || (E.pass(st, p, v) && g.V[v].edges.some(f => f !== e && f !== lifted && S[f] === p)))) return M.place;
    if (beside(st, D(st).pirate, e)) return M.pirate;
    return SC[scen(st)].ship ? SC[scen(st)].ship(st, p, e, lifted) : null;
  }
  const shipEdges = (st, p, lifted) => { const out = [], n = E.geo(st).E.length; for (let e = 0; e < n; e++) if (!shipWhy(st, p, e, lifted)) out.push(e); return out; };

  // where a line of ships ends: the player's own building (or a village they trade with)
  // (with Cities and Knights also at their own knight: a line from a building to it is closed)
  const anchor = (st, p, v) => st.vOwner[v] === p || !!(D(st).cloth && D(st).cloth.v.some(x => x.at === v)) || !!(st.x.ck && st.x.ck.kn.some(k => k.v === v && k.p === p));
  const other = (st, e, v) => { const [a, b] = E.geo(st).E[e].v; return a === v ? b : a; };
  /** May this ship be picked up? A free end, or part of a ring that holds nothing together (spec 2.5). */
  function isOpen(st, p, e) {
    const ends = E.geo(st).E[e].v;
    if (ends.some(v => !anchor(st, p, v) && !mine(st, p, v, e).length)) return true;
    // on a line between two different buildings of p?
    const reach = (v, seen, hit) => { if (anchor(st, p, v)) return hit(v, seen); return mine(st, p, v, e).some(f => { const u = other(st, f, v); return !seen.includes(u) && reach(u, seen.concat(u), hit); }); };
    if (reach(ends[0], ends.slice(), (a, seen) => reach(ends[1], seen, b => a !== b))) return false;
    // rings through this ship: walks from one end round to the other
    const round = (v, seen, own) => mine(st, p, v, e).some(f => {
      const u = other(st, f, v); if (u !== ends[1] && seen.includes(u)) return false;
      const k = own + (u !== ends[1] && anchor(st, p, u) ? 1 : 0); if (k > 1) return false;
      return u === ends[1] ? k === 0 || ends.some(x => anchor(st, p, x)) : round(u, seen.concat(u), k);
    });
    return round(ends[0], ends.slice(), ends.filter(v => anchor(st, p, v)).length);
  }
  /** null = p may pick this ship up now, else why not. */
  function liftWhy(st, p, e) {
    const X = D(st);
    if (X.moved) return M.once; if (X.ship[e] !== p) return M.place; if (X.built.includes(e)) return M.fresh;
    if (beside(st, X.pirate, e)) return M.held; if (!isOpen(st, p, e)) return M.closed;
    return SC[scen(st)].lift ? SC[scen(st)].lift(st, p, e) : null;
  }
  const movable = (st, p) => (D(st).moved ? [] : shipsOf(st, p).filter(e => !liftWhy(st, p, e)));

  // a ship lies on edge e: everything that follows from it
  function placeShip(st, p, e) { D(st).ship[e] = p; E.built(st, p, 'sea.ship', e); E.updateLongest(st); }

  // ---- for the cards of Cities and Knights
  /** A ship p gets for free outside the free roads of the base game: e out of shipEdges(). */
  function freeShip(st, p, e) { D(st).built.push(e); E.log(st, { k: 'sea.ship', p, e, free: 1 }); placeShip(st, p, e); }
  /** Has a line of ships a loose end here? Whoever owns it, and also beside the pirate. */
  const loose = (st, e) => { const p = D(st).ship[e]; return p >= 0 && E.geo(st).E[e].v.some(v => !anchor(st, p, v) && !mine(st, p, v, e).length); };
  function takeShip(st, e) { const X = D(st); X.ship[e] = -1; X.built = X.built.filter(x => x !== e); }

  // ------------------------------------------------------------ hidden tiles, gold, islands
  function explore(st, p, e) {
    const H = D(st).hid; if (!H) return;
    const g = E.geo(st), near = [...new Set([].concat(...g.E[e].v.map(v => g.V[v].hexes)))].filter(h => H[h]).sort((a, b) => a - b); let gold = 0;
    for (const h of near) {
      const [res, num] = H[h]; delete H[h]; E.setTile(st, h, res, num);
      const got = res >= 0 ? E.give(st, p, res, 1) : 0; if (res === GOLD) gold++;
      E.log(st, { k: 'sea.found', p, h, res, num, got });
    }
    if (gold) E.ask(st, 'sea.gold', { left: { [p]: gold }, why: 'found' });
  }
  function goldPays(st, t) {
    const g = E.geo(st), left = {}, c = st.players.map(() => 0);
    st.hexRes.forEach((r, h) => { if (r === GOLD && E.hits(st, h, t) && !E.blocked(st, h)) for (const v of g.hexVerts[h]) { const o = st.vOwner[v]; if (o >= 0 && st.players[o].kind !== 'none' && st.vLevel[v] <= 2) c[o] += st.vLevel[v]; } });
    c.forEach((k, p) => { if (k) left[p] = k; });
    D(st).goldN = c; // how many each seat picks from this roll (the 'got nothing' rule of ck asks)
    if (Object.keys(left).length) E.ask(st, 'sea.gold', { left, why: 'roll' });
  }
  function reachIsland(st, p, v) {
    const X = D(st), r = regionAt(st, v); if (!X.each || r < 1 || X.home[p].includes(r) || X.got[p].includes(r)) return;
    X.got[p].push(r); E.log(st, { k: 'sea.island', p, id: r, c: X.each });
  }

  // ------------------------------------------------------------ the pirate
  const hasPirate = st => !SC[scen(st)].noPirate;
  const spoils = (st, i) => E.sum(st.players[i].res) + (D(st).cloth ? D(st).cloth.have[i] : 0);
  /** Players p may rob with the pirate on tile h. */
  function pirateVictims(st, p, h) {
    if (h < 0) return []; const X = D(st), s = new Set();
    E.geo(st).hexVerts[h].forEach((_, i) => { const o = X.ship[E.edgeOf(E.geo(st), h, i)]; if (o >= 0 && o !== p && st.players[o].kind !== 'none' && spoils(st, o) > 0) s.add(o); });
    return [...s].sort((a, b) => a - b);
  }
  /** Where p may send the pirate (-1 = off the board). */
  function pirateHexes(st, p) {
    const X = D(st); if (!hasPirate(st) || (X.cloth && !X.cloth.link[p].length)) return [];
    const all = st.hexRes.map((_, h) => h).filter(h => E.isSea(st, h) && h !== X.pirate), off = X.pirate >= 0 ? [-1] : [];
    if (!st.rules.friendly) return off.concat(all);
    const g = E.geo(st), ok = all.filter(h => !g.hexVerts[h].some((_, i) => { const o = X.ship[E.edgeOf(g, h, i)]; return o >= 0 && o !== p && E.publicVP(st, o) <= 2; }));
    return off.concat(ok.length ? ok : all);
  }

  /** Every way p may move the pirate now: { h, from } (cloth: 1 = take cloth). */
  const pirateMoves = (st, p) => [].concat(...pirateHexes(st, p).map(h => { const V = pirateVictims(st, p, h); return V.length ? [].concat(...V.map(from => [].concat(E.sum(st.players[from].res) ? { h, from } : [], D(st).cloth && D(st).cloth.have[from] ? { h, from, cloth: 1 } : []))) : [{ h, from: -1 }]; }));
  function movePirate(st, p, a) {
    const X = D(st); if (!pirateHexes(st, p).includes(a.h)) E.fail(M.sail);
    const V = pirateVictims(st, p, a.h); let from = -1, r = -1;
    if (V.length) { if (!V.includes(a.from)) E.fail(M.who); from = a.from; }
    if (from >= 0 && (a.cloth ? !(X.cloth && X.cloth.have[from]) : !E.sum(st.players[from].res))) E.fail('Pick what to take');
    X.pirate = a.h;
    if (from >= 0 && a.cloth) { X.cloth.have[from]--; X.cloth.have[p]++; E.log(st, { k: 'sea.robcloth', p, h: a.h, from }); return -1; }
    if (from >= 0) r = E.steal(st, from, p);
    E.log(st, { k: 'robber', pirate: 1, p, h: a.h, from, r }); return r;
  }

  // ------------------------------------------------------------ scenarios with rules of their own (spec 3.8), 3-4 players
  const cornerOf = (m, [r, c, k]) => m.g.hexVerts[m.at([r, c])][k], sideOf = (m, [r, c, s]) => E.edgeOf(m.g, m.at([r, c]), SIDE.indexOf(s));
  const onMain = (st, v) => E.geo(st).V[v].hexes.some(h => D(st).region[h] === 1);

  // Lost tribe: things lie on the edges of the small islands; a ship laid there takes them
  const TRIBE = {
    pts: [[0, 0, 'NE'], [0, 3, 'NE'], [0, 5, 'NE'], [2, 7, 'E'], [4, 7, 'E'], [6, 0, 'SE'], [6, 3, 'SW'], [6, 5, 'SE']],
    cards: [[0, 0, 'W'], [0, 5, 'E'], [6, 0, 'W'], [6, 5, 'E']], calm: [[2, 5], [3, 6], [4, 5]],
  };
  /** Coast edges at p's own towns where a harbour may go: no corner shared with another harbour. */
  function portSpots(st, p) {
    const g = E.geo(st), used = new Set(); st.ports.forEach(q => g.E[q.e].v.forEach(v => used.add(v)));
    return g.E.map((_, e) => e).filter(e => g.E[e].v.some(v => st.vOwner[v] === p) && !g.E[e].v.some(v => used.has(v)) && E.landEdge(st, e) && E.seaEdge(st, e));
  }
  const askPort = (st, p) => { if (D(st).tribe.held[p].length) E.ask(st, 'sea.port', { p }); }; // skipped by itself when there is no place
  SC.tribe = {
    name: 'Lost tribe', goal: 13, each: 0, sizes: [3, 4], start: 'main', sail: true,
    mix(st, m, region) { const calm = TRIBE.calm.map(m.at); mix(st, m, m.res.map((_, h) => h).filter(h => region[h] === 1), true, (r, n, h) => calm.includes(h) && [5, 6, 8, 9].includes(n)); },
    board(st, m, b, keep) { keep.tribe = { pts: TRIBE.pts.map(x => sideOf(m, x)), cards: TRIBE.cards.map(x => sideOf(m, x)), ports: b.ports }; b.ports = []; },
    init(st, X, keep) {
      const k = keep.tribe, all = (L, f) => { const o = {}; L.forEach(x => { const [e, y] = f(x); o[e] = y; }); return o; };
      X.tribe = { pts: all(k.pts, e => [e, 1]), cards: all(k.cards, e => [e, st.deck.pop()]), ports: all(k.ports, q => [q.e, q.type]), held: st.players.map(() => []), vp: st.players.map(() => 0) };
    },
    hide(X) { X.tribe.cards = Object.keys(X.tribe.cards).map(Number); },
    town: (st, p, v) => E.geo(st).V[v].hexes.some(h => st.hexNum[h] > 0),
    robberAt: (st, h) => st.hexNum[h] > 0,
    built(st, p, what, at) {
      const T = D(st).tribe; if (what === 'settle') return askPort(st, p); if (what !== 'sea.ship') return;
      if (T.pts[at]) { delete T.pts[at]; T.vp[p]++; E.log(st, { k: 'sea.token', p, e: at }); }
      if (T.cards[at]) { const c = T.cards[at], P = st.players[p]; delete T.cards[at]; P.dev.push(c); P.fresh.push(c); if (c === 'V') P.vpCards++; E.log(st, { k: 'sea.card', p, e: at }); }
      if (T.ports[at]) { T.held[p].push(T.ports[at]); E.log(st, { k: 'sea.harbour', p, e: at, type: T.ports[at] }); delete T.ports[at]; askPort(st, p); }
    },
    points: (st, p) => (D(st).tribe.vp[p] ? [['Tribe', D(st).tribe.vp[p]]] : []),
  };

  // Cloth trade: a line from a building of yours to a village brings cloth, 2 cloth = 1 point
  const VILLAGES = [[2, 3, 0, 11], [2, 3, 3, 8], [3, 2, 0, 10], [3, 2, 3, 9], [3, 5, 0, 4], [3, 5, 3, 5], [4, 3, 0, 6], [4, 3, 3, 3]];
  /** The villages (numbers in the list) p's lines reach now. */
  function villagesOf(st, p) {
    const g = E.geo(st), hit = new Set(), at = {}; D(st).cloth.v.forEach((x, i) => { at[x.at] = i; });
    for (const L of [D(st).ship, st.eOwner]) {
      const q = st.vOwner.map((o, v) => (o === p ? v : -1)).filter(v => v >= 0), seen = new Set(q);
      for (const v of q) { if (v in at) hit.add(at[v]); if (!E.pass(st, p, v)) continue; for (const e of g.V[v].edges) { const u = other(st, e, v); if (L[e] === p && !seen.has(u)) { seen.add(u); q.push(u); } } }
    }
    return [...hit].sort((a, b) => a - b);
  }
  SC.cloth = {
    name: 'Cloth trade', goal: 14, each: 0, sizes: [3, 4], start: 'main', noRoute: true, sail: true,
    regions(m, region) { const small = [[2, 3], [3, 2], [3, 5], [4, 3]].map(m.at); m.res.forEach((r, h) => { region[h] = landTile(r) && !small.includes(h) ? 1 : 0; }); },
    board(st, m, b, keep) { keep.cloth = VILLAGES.map(x => ({ at: cornerOf(m, x), n: x[3], left: 5 })); },
    init(st, X, keep) { X.cloth = { v: keep.cloth, have: st.players.map(() => 0), link: st.players.map(() => []), pool: 10 }; },
    order: (base, st, n, first) => base.concat(Array.from({ length: n }, (_, i) => (first + i) % n)), // three start towns
    town: (st, p, v) => onMain(st, v),
    robberAt: (st, h) => D(st).region[h] === 1,
    built(st, p, what) {
      if (what === 'city') return; const C = D(st).cloth;
      for (const i of villagesOf(st, p)) if (!C.link[p].includes(i)) { const c = C.v[i].left > 0 ? 1 : 0; C.link[p].push(i); C.v[i].left -= c; C.have[p] += c; E.log(st, { k: 'sea.link', p, v: i, c }); }
    },
    produced(st, t) {
      const C = D(st).cloth, n = st.players.length;
      C.v.forEach((V, i) => {
        if (V.n !== t || V.left < 1) return;
        for (let k = 0; k < n; k++) { const p = (st.turn + k) % n; if (!C.link[p].includes(i)) continue; if (V.left > 0) V.left--; else if (C.pool > 0) C.pool--; else break; C.have[p]++; E.log(st, { k: 'sea.cloth', p, v: i }); }
      });
    },
    turnEnd(st) { // five empty villages end the game: most points, then most cloth, then the nearest clockwise
      const C = D(st).cloth, n = st.players.length; if (C.v.filter(V => V.left < 1).length < 5) return;
      let w = st.turn; for (let k = 1; k < n; k++) { const p = (st.turn + k) % n, d = E.vp(st, p) - E.vp(st, w) || C.have[p] - C.have[w]; if (d > 0) w = p; } E.win(st, w);
    },
    points: (st, p) => { const c = Math.floor(D(st).cloth.have[p] / 2); return c ? [['Cloth', c]] : []; },
  };

  // Great works: claim one of five, build its four levels
  const WONDERS = {
    castle: { name: 'Castle', cost: [0, 1, 0, 1, 3], ok: (st, p) => cities(st, p).length > 0 && E.vp(st, p) >= 6 },
    monument: { name: 'Monument', cost: [0, 0, 0, 3, 2], ok: (st, p) => (st.roadLen[p] || 0) >= 5 && cities(st, p).some(v => st.ports.some(q => E.geo(st).E[q.e].v.includes(v))) },
    bridge: { name: 'Bridge', cost: [3, 0, 1, 1, 0], ok: (st, p) => D(st).wonder.bridge.some(v => st.vOwner[v] === p) },
    theater: { name: 'Theater', cost: [1, 1, 3, 0, 0], ok: (st, p) => cities(st, p).length > 1 },
    wall: { name: 'Wall', cost: [1, 3, 0, 1, 0], ok: (st, p) => D(st).wonder.wall.some(v => st.vOwner[v] === p) },
  };
  const cities = (st, p) => st.vOwner.map((o, v) => (o === p && st.vLevel[v] === 2 ? v : -1)).filter(v => v >= 0);
  const claims = (st, p) => { const W = D(st).wonder; return W && !W.of[p] ? Object.keys(WONDERS).filter(w => !W.of.includes(w) && WONDERS[w].ok(st, p)) : []; };
  SC.wonders = {
    name: 'Great works', goal: 10, each: 1, sizes: [3, 4], start: 'main', noPirate: true,
    mix(st, m, region) { const calm = [[2, 5], [3, 5]].map(m.at), all = m.res.map((_, h) => h); mix(st, m, all.filter(h => region[h] === 1 && m.res[h] !== DESERT), true, (r, n, h) => red(n) && calm.includes(h)); mix(st, m, all.filter(h => region[h] > 1), true); },
    stay: true,
    board(st, m, b, keep) {
      const L = a => a.map(x => cornerOf(m, x)), wall = L([[1, 5, 4], [1, 5, 3], [2, 5, 2], [2, 5, 3], [3, 6, 4]]), bridge = L([[5, 1, 2], [6, 2, 5]]);
      b.robber = m.at([2, 6]); keep.wonder = { wall, bridge, bad: wall.concat(bridge, L([[5, 1, 1], [5, 1, 3], [5, 3, 4], [6, 2, 4]])) };
    },
    init(st, X, keep) { X.wonder = Object.assign({ of: st.players.map(() => null), lvl: st.players.map(() => 0) }, keep.wonder); },
    town: (st, p, v, isSetup) => !isSetup || !D(st).wonder.bad.includes(v),
    wins(base, st, p) { const L = D(st).wonder.lvl; return L[p] >= 4 || (base && L.every((l, i) => i === p || l < L[p])); },
  };

  // Pirate islands: a line of ships from your fixed town over your landing spot to your fortress in the west
  const RING = [[6, 3], [6, 2], [5, 2], [4, 2], [3, 3], [2, 2], [1, 2], [0, 2], [0, 3], [1, 4], [2, 4], [3, 4], [4, 4], [5, 4]];
  const PLACES = [
    { fort: [0, 0, 0], land: [0, 1, 1], town: [1, 5, 5], ship: [0, 4, 'SW'] }, { fort: [1, 0, 3], land: [3, 2, 0], town: [3, 5, 0], ship: [3, 5, 'NW'] },
    { fort: [5, 0, 0], land: [3, 2, 3], town: [3, 5, 3], ship: [3, 5, 'SW'] }, { fort: [6, 0, 3], land: [6, 1, 2], town: [5, 5, 4], ship: [6, 4, 'NW'] },
  ];
  // the corners of p's line west, from the start town to the tip
  function lineOf(st, p) { const F = D(st).fleet, out = [F.town[p]]; for (const e of F.line[p]) out.push(other(st, e, out[out.length - 1])); return out; }
  /** The edges that take p's line one step nearer (to the landing spot first, then to the fortress), always by a shortest way.
   *  left = how many ships it still takes to the fortress. `just` = an edge to look at as if it were still empty.
   *  A line that is cut off (somebody built a town at its tip) goes on from the last corner where it still can: keep = its ships up to there. */
  function ahead(st, p, just) {
    const L = lineOf(st, p); let a = null; for (let k = L.length; k > 0 && (!a || a.left === 99); k--) a = aheadOf(st, p, just, L.slice(0, k)); return a;
  }
  function aheadOf(st, p, just, L) {
    const F = D(st).fleet, S = D(st).ship, g = E.geo(st), tip = L[L.length - 1];
    const dist = to => { const d = new Int16Array(g.V.length).fill(-1), q = [to]; d[to] = 0; for (const v of q) { if (v !== to && !E.pass(st, p, v)) continue; for (const e of g.V[v].edges) { const u = other(st, e, v); if (d[u] < 0 && (e === just || (S[e] < 0 && st.eOwner[e] < 0)) && E.seaEdge(st, e)) { d[u] = d[v] + 1; q.push(u); } } } return d; };
    if (tip === F.fort[p]) return { edges: [], left: 0, tip, land: true, keep: L.length - 1 };
    const fort = dist(F.fort[p]), land = L.includes(F.land[p]), d = land ? fort : dist(F.land[p]), far = d[tip] < 0 || !E.pass(st, p, tip) || (!land && fort[F.land[p]] < 0);
    return { edges: far ? [] : g.V[tip].edges.filter(e => (e === just || (S[e] < 0 && st.eOwner[e] < 0)) && E.seaEdge(st, e) && d[other(st, e, tip)] === d[tip] - 1), left: far ? 99 : land ? d[tip] : d[tip] + fort[F.land[p]], tip, land, keep: L.length - 1 };
  }
  function sink(st, p, k) { const F = D(st).fleet; let c = 0; while (c < k && F.line[p].length) { D(st).ship[F.line[p].pop()] = -1; c++; } F.war[p] = Math.min(F.war[p], F.line[p].length); return c; }
  SC.pirates = {
    name: 'Pirate islands', goal: 10, each: 0, sizes: [3, 4], start: 'main', noRobber: true, noRoute: true, noMix: true, noPirate: true,
    board(st, m, b, keep, n) {
      const P = n === 3 ? [PLACES[0], PLACES[2], PLACES[3]] : PLACES, L = k => P.map(x => cornerOf(m, x[k])); keep.pirate = -1;
      keep.fleet = { ring: RING.map(m.at), at: 0, fort: L('fort'), land: L('land'), town: L('town'), line: P.map(x => [sideOf(m, x.ship)]), war: P.map(() => 0), lairs: P.map(() => 3) };
    },
    init(st, X, keep) { X.fleet = keep.fleet; X.fleet.town.forEach((v, p) => { st.vOwner[v] = p; st.vLevel[v] = 1; X.ship[X.fleet.line[p][0]] = p; }); },
    deck: (base, st) => base.filter(c => c !== 'V' || st.players.length === 4).map(c => (c === 'V' || c === 'K' ? 'sea.war' : c)),
    coast: (st, e) => E.geo(st).E[e].hexes.some(h => D(st).region[h] === 1),
    ship: (st, p, e) => (SC.pirates.coast(st, e) || ahead(st, p).edges.includes(e) ? null : 'Out west only your line to the fortress goes on, by the shortest way'),
    lift: (st, p, e) => (D(st).fleet.line[p].includes(e) ? 'The line to the fortress stays' : null),
    town: (st, p, v, isSetup) => onMain(st, v) || (!isSetup && v === D(st).fleet.land[p] && lineOf(st, p).includes(v)),
    limit(base, st, p, what) { const F = D(st).fleet; return base + (what === 'settle' && F && F.lairs[p] === 0 && st.vLevel[F.fort[p]] === 1 ? 1 : 0); }, // the fortress isn't one of the five towns
    built(st, p, what, e) { if (what !== 'sea.ship') return; const F = D(st).fleet, a = ahead(st, p, e); if (!a.edges.includes(e)) return; F.line[p] = F.line[p].slice(0, a.keep).concat(e); F.war[p] = Math.min(F.war[p], a.keep + 1); },
    rolled(st, t, d) {
      const F = D(st).fleet; if (F.at < 0) return; const s = Math.min(d[0], d[1]); F.at = (F.at + s) % F.ring.length;
      const h = F.ring[F.at], left = {}; E.log(st, { k: 'sea.fleet', p: st.turn, h, s });
      for (const p of [...new Set(E.geo(st).hexVerts[h].map(v => st.vOwner[v]).filter(o => o >= 0))].sort((a, b) => a - b)) {
        const w = F.war[p]; if (w === s) { E.log(st, { k: 'sea.raid', p, s, w, c: 0 }); continue; } if (w > s) { left[p] = 1; E.log(st, { k: 'sea.raid', p, s, w, c: 1 }); continue; }
        let c = 0; for (let k = cities(st, p).length; k >= 0; k--) { const R = st.players[p].res, all = E.sum(R); if (!all) break; let x = Math.floor(E.rnd(st) * all), r = 0; while (x >= R[r]) x -= R[r++]; E.take(st, p, r, 1); c--; }
        E.log(st, { k: 'sea.raid', p, s, w, c });
      }
      if (Object.keys(left).length) E.ask(st, 'sea.gold', { left, why: 'fleet' });
    },
    robber(st) { E.ask(st, 'sea.take', {}); }, // a 7: one card from any player
    turnEnd(st, p) { // the attack, when the line has reached the fortress
      const F = D(st).fleet; if (!F.lairs[p] || lineOf(st, p).pop() !== F.fort[p]) return;
      const d = E.die(st), w = F.war[p]; let lost = 0; if (w > d) F.lairs[p]--; else lost = sink(st, p, w < d ? 2 : 1);
      E.log(st, { k: 'sea.attack', p, d, w, lost, left: F.lairs[p] });
      if (!F.lairs[p]) { const v = F.fort[p]; st.vOwner[v] = p; st.vLevel[v] = 1; E.log(st, { k: 'sea.fort', p, v }); if (F.lairs.every(k => k === 0)) F.at = -1; }
    },
    wins: (base, st, p) => base && D(st).fleet.lairs[p] === 0,
  };

  // ------------------------------------------------------------ the expansion
  const setupShip = st => st.phase !== 'setup' || st.sub === 'road';
  const moves = {
    ship: {
      in: ['main', 'build', 'roads', 'setup'], undo: true, free: true,
      list(st, p) {
        if (!setupShip(st) || E.left(st, p, 'sea.ship') < 1 || ((st.phase === 'main' || st.phase === 'build') && !E.affords(st, p, 'sea.ship'))) return [];
        const from = st.phase === 'setup' ? E.geo(st).V[st.lastV].edges : null;
        return (from ? from.filter(e => !shipWhy(st, p, e)) : shipEdges(st, p)).map(e => ({ e }));
      },
      apply(st, p, a) {
        if (!setupShip(st)) E.fail('Pick an open corner (not next to a town)');
        if (E.left(st, p, 'sea.ship') < 1) E.fail(M.left);
        const pays = st.phase === 'main' || st.phase === 'build', setup = st.phase === 'setup';
        if (pays && !E.affords(st, p, 'sea.ship')) E.fail(M.pay);
        const why = shipWhy(st, p, a.e) || (setup && !E.geo(st).V[st.lastV].edges.includes(a.e) ? 'Put the ship next to your new town' : null); if (why) E.fail(why);
        if (pays) E.payFor(st, p, 'sea.ship');
        if (!setup) D(st).built.push(a.e);
        E.log(st, Object.assign({ k: 'sea.ship', p, e: a.e }, setup ? { setup: 1 } : pays ? null : { free: 1 }));
        placeShip(st, p, a.e);
        if (setup) E.setupNext(st); else if (st.phase === 'roads') E.freeRoadUsed(st, p);
      },
    },
    move: {
      undo: true, free: true,
      list(st, p) { return [].concat(...movable(st, p).map(from => shipEdges(st, p, from).map(to => ({ from, to })))); },
      apply(st, p, a) {
        const why = liftWhy(st, p, a.from) || shipWhy(st, p, a.to, a.from); if (why) E.fail(why);
        D(st).ship[a.from] = -1; D(st).moved = true;
        E.log(st, { k: 'sea.move', p, from: a.from, to: a.to });
        placeShip(st, p, a.to);
      },
    },
    pirate: {
      in: ['robber'], free: true,
      list: pirateMoves,
      apply(st, p, a) { movePirate(st, p, a); E.robberDone(st); },
    },
    claim: { // Great works: this one is mine
      list: (st, p) => claims(st, p).map(w => ({ w })), undo: true,
      apply(st, p, a) { D(st).wonder.of[p] = a.w; E.log(st, { k: 'sea.claim', p, w: a.w }); },
    },
    wonder: { // Great works: one level more
      list(st, p) { const W = D(st).wonder; return W && W.of[p] && W.lvl[p] < 4 && E.affords(st, p, 'sea.wonder') ? [{}] : []; }, undo: true,
      apply(st, p) { const W = D(st).wonder; E.payFor(st, p, 'sea.wonder'); W.lvl[p]++; E.log(st, { k: 'sea.wonder', p, w: W.of[p], l: W.lvl[p] }); },
    },
  };
  const phases = {
    gold: { // data: { left: { seat: how many picks }, why: 'roll' | 'found' | 'start' }
      who: (st, d) => (st.bank.slice(0, 5).some(c => c > 0) ? Object.keys(d.left).map(Number) : []),
      list: st => [0, 1, 2, 3, 4].filter(r => st.bank[r] > 0).map(r => ({ r })), free: true,
      apply(st, p, a, d) {
        if (!Number.isInteger(a.r) || a.r < 0 || a.r > 4) E.fail('Pick a card'); if (st.bank[a.r] < 1) E.fail('The bank is out of that');
        E.give(st, p, a.r, 1); E.log(st, { k: 'sea.gold', p, r: a.r });
        if (!--d.left[p]) delete d.left[p];
        if (!Object.keys(d.left).length) E.done(st);
      },
    },
    port: { // Lost tribe: a harbour won at sea goes to the coast at a town of yours. data: { p }
      who: (st, d) => (D(st).tribe.held[d.p].length && portSpots(st, d.p).length ? [d.p] : []),
      list: (st, p) => [].concat(...[...new Set(D(st).tribe.held[p])].map(type => portSpots(st, p).map(e => ({ e, type })))),
      apply(st, p, a) {
        const H = D(st).tribe.held[p], h = E.geo(st).E[a.e].hexes.find(x => E.isSea(st, x)); H.splice(H.indexOf(a.type), 1);
        st.ports.push(h === undefined ? { e: a.e, type: a.type } : { e: a.e, type: a.type, h }); E.log(st, { k: 'sea.port', p, e: a.e, type: a.type }); // asked again by itself while more can be placed
        if (!H.length) E.done(st);
      },
    },
    take: { // Pirate islands: a 7 lets the roller take a card from any player
      who: st => (st.players.some((P, i) => i !== st.turn && E.sum(P.res)) ? [st.turn] : []),
      list: (st, p) => st.players.map((P, i) => (i !== p && E.sum(P.res) ? { from: i } : null)).filter(Boolean).concat({ from: -1 }),
      apply(st, p, a) { const r = a.from >= 0 ? E.steal(st, a.from, p) : -1; E.log(st, { k: 'robber', pirate: 1, p, h: -1, from: a.from, r }); E.done(st); },
    },
  };
  // a scenario's own part of a hook: S.<name>(st, ...) if it has one
  const own = (st, name) => SC[scen(st)][name];

  const on = {
    rules(R, n) {
      const o = R.x.sea, id = optsOf(o); if (!id) E.fail('No such map');
      if (R.x.ep) E.fail('Seafarers and Explorers & Pirates each bring their own board: pick one');
      if (!scenariosWith(R.x).includes(id)) E.fail(SC[id].name + ' doesn\'t go with Cities & Knights: pick another map');
      if (!seatsFor(id).includes(n)) E.fail(seatsFor(id).length === 2 ? 'That map is for 3 or 4 players' : 'Seafarers is for 3 to 6 players');
      R.x.sea = Object.assign({}, o, { scenario: id, mixed: !!o.mixed && !SC[id].noMix }); R.vp = goalOf(id, R.x);
    },
    setup(st) { if (own(st, 'setup')) own(st, 'setup')(st); },
    placed(st, p, v, step) {
      const X = D(st), r = regionAt(st, v); if (SC[scen(st)].home && r && !X.home[p].includes(r)) X.home[p].push(r);
      const pays = st.order.slice(step + 1).indexOf(p) < 0, c = E.geo(st).V[v].hexes.filter(h => st.hexRes[h] === GOLD).length;
      if (pays && c) E.ask(st, 'sea.gold', { left: { [p]: c }, why: 'start' });
    },
    turnStart(st, p) { const X = D(st); X.built = []; X.moved = false; if (own(st, 'turnStart')) own(st, 'turnStart')(st, p); },
    rolled(st, t, d) { D(st).goldN = st.players.map(() => 0); if (own(st, 'rolled')) own(st, 'rolled')(st, t, d); },
    produced(st, t) { goldPays(st, t); if (own(st, 'produced')) own(st, 'produced')(st, t); },
    built(st, p, what, at) {
      if (what === 'road' || what === 'sea.ship') explore(st, p, at);
      if (what === 'settle' && st.phase !== 'setup') reachIsland(st, p, at);
      if (own(st, 'built')) own(st, 'built')(st, p, what, at);
    },
    turnEnd(st, p) { if (own(st, 'turnEnd')) own(st, 'turnEnd')(st, p); },
  };
  const wrap = {
    board: (next, st, n, R) => dealBoard(st, n, R),
    order(next, st, n, first) { return own(st, 'order') ? own(st, 'order')(next(), st, n, first) : next(); },
    setupSpots(next, st, p) {
      const S = SC[scen(st)]; let L = next();
      if (S.start === 'main') L = L.filter(v => E.geo(st).V[v].hexes.some(h => D(st).region[h] === 1));
      return S.town ? L.filter(v => S.town(st, p, v, true)) : L;
    },
    setupPays: (next, st, p, step) => st.order.slice(step + 1).indexOf(p) < 0, // the last start town pays
    deck: (next, st, big) => (own(st, 'deck') ? own(st, 'deck')(next(), st) : next()),
    cost(next, st, p, what) { const W = what === 'sea.wonder' && D(st).wonder; return W && W.of[p] ? WONDERS[W.of[p]].cost.slice() : next(); },
    limit: (next, st, p, what) => (own(st, 'limit') ? own(st, 'limit')(next(), st, p, what) : next()),
    road: (next, st, p, e) => D(st).ship[e] < 0 && next() && (!own(st, 'road') || own(st, 'road')(st, p, e)),
    town(next, st, p, v) { return (next() || (E.farEnough(st, v) && mine(st, p, v).length > 0)) && (!own(st, 'town') || own(st, 'town')(st, p, v, false)); },
    routes(next, st, p) { return own(st, 'noRoute') ? [] : next().concat(shipsOf(st, p).map(e => ({ e, k: 'ship', w: 1 }))); },
    robberOn: (next, st) => !own(st, 'noRobber') && next(),
    robber(next, st) { return own(st, 'robber') ? own(st, 'robber')(st) : next(); },
    robberTo(next, st, p) {
      const f = own(st, 'robberAt'); if (!f) return next();
      const L = next().filter(h => f(st, h)); return L.length ? L : st.hexRes.map((_, h) => h).filter(h => h !== st.robber && E.isLand(st, h) && f(st, h));
    },
    wins: (next, st, p) => (own(st, 'wins') ? own(st, 'wins')(next(), st, p) : next()),
  };

  E.X.add('sea', {
    costs: { ship: [1, 0, 1, 0, 0], wonder: [0, 0, 0, 0, 0] },
    cards: { 'sea.war': { // Pirate islands: the ship nearest to the start of the line becomes a warship
      ok: (st, p) => { const F = D(st).fleet; return !!F && F.war[p] < F.line[p].length; },
      play(st, p) { const F = D(st).fleet; E.log(st, { k: 'sea.war', p, e: F.line[p][F.war[p]++] }); },
    } },
    pieces: { ship: { limit: 15, used: (st, p) => { let c = 0; for (const o of D(st).ship) if (o === p) c++; return c; } } },
    init(st, opts, keep) {
      const S = SC[opts.scenario], X = { map: keep.map, ship: st.eOwner.map(() => -1), pirate: keep.pirate, built: [], moved: false, region: keep.region,
        home: st.players.map(() => (S.home ? [] : [1])), got: st.players.map(() => []), each: S.each, goldN: st.players.map(() => 0) };
      if (keep.hid) X.hid = keep.hid;
      if (S.init) S.init(st, X, keep);
      return X;
    },
    points(st, p) { const X = D(st), out = X.each && X.got[p].length ? [['Islands', X.each * X.got[p].length]] : []; return own(st, 'points') ? out.concat(own(st, 'points')(st, p)) : out; },
    hide(g, st) { if (st.phase === 'over') return; const X = g.x.sea; if (X.hid) X.hid = Object.keys(X.hid).map(Number); if (own(st, 'hide')) own(st, 'hide')(X); },
    players: opts => (optsOf(opts) ? seatsFor(optsOf(opts)) : [3, 4, 5, 6]),
    moves, phases, on, wrap,
    // for the computer player and the page
    tools: { SC, MAPS, seatsFor, mapFor, shipWhy, shipEdges, liftWhy, isOpen, movable, shipsOf, regionAt, pirateHexes, pirateVictims, hasPirate, portSpots, villagesOf, WONDERS, claims, ahead, lineOf, scenariosWith, goalOf, loose, freeShip, takeShip, pirateMoves, movePirate },
  });
  if (node) module.exports = E.X.mods.sea;
})(typeof window !== 'undefined' ? window : globalThis);
