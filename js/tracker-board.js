// Random standard board for the in-person tracker (tracker.html), built from the game's own
// engine (CatanEngine.newGame), so it follows the same rules: 19 tiles, base counts, 18 numbers,
// desert without a number, 6/8 never touching, 9 harbours (4 x 3:1 + one 2:1 of each resource).
// Output is in the tracker's own shape: hexes [{id, resource, number, x, y}] and ports [{vertex, type, mate}].
// Also here: the harbour rules of the page (one tap per coast edge, "Standard" harbours) and save / restore.
(function (root) {
  'use strict';
  const node = typeof module !== 'undefined' && module.exports, E = node ? require('./engine.js') : root.CatanEngine;
  const SIZE = 40, OX = 200, OY = 80, S3 = Math.sqrt(3);
  const RES = ['wood', 'brick', 'sheep', 'wheat', 'ore'];
  const red = n => n === 6 || n === 8;

  // same corner maths and key format as tracker.html calculateVerticesAndEdges
  function cornerKey(hex, i) {
    const a = (Math.PI / 3) * i - Math.PI / 2;
    const vx = Math.round((hex.x + SIZE * Math.cos(a)) * 10) / 10;
    const vy = Math.round((hex.y + SIZE * Math.sin(a)) * 10) / 10;
    return `${vx.toFixed(1)}_${vy.toFixed(1)}`;
  }

  // engine hex h (unit coords, rows 3-4-5-4-3) -> tracker pixel coords (hex 0 at 200,80)
  const toPx = h => ({ x: OX + SIZE * (h.x + S3), y: OY + SIZE * (h.y + 3) });

  function legal(hexes) {
    const byId = hexes.map(h => Number(h.number) || 0);
    return !hexes.some((h, i) => red(byId[i]) && E.hexAdj[i].some(j => red(byId[j])));
  }

  function randomBoard(seed) {
    let s = (seed >>> 0) || 1;
    for (let tries = 0; tries < 50; tries++) {
      const st = E.newGame([{}, {}, {}], { board: 'random' }, s);
      const hexes = E.HEXES.map((h, i) => {
        const r = st.hexRes[i], p = toPx(h);
        return { id: i, resource: r < 0 ? 'desert' : RES[r], number: r < 0 ? '' : String(st.hexNum[i]), x: p.x, y: p.y };
      });
      if (!legal(hexes)) { s = (s * 1103515245 + 12345) >>> 0 || 1; continue; }
      const ports = [];
      st.ports.forEach(pt => {
        const type = pt.type === 'any' ? '3:1' : pt.type;
        const h = E.G.E[pt.e].hexes[0];
        const [a, b] = E.G.E[pt.e].v.map(v => cornerKey(hexes[h], E.G.hexVerts[h].indexOf(v)));
        ports.push({ vertex: a, type, mate: b }, { vertex: b, type, mate: a });
      });
      return { hexes, ports };
    }
    throw new Error('no legal board');
  }

  // ------------------------------------------------------------ harbours (Tim 2026-11-30: "producing the ports
  // takes a long time, especially with the two different arms it connects to the verticies")
  // A harbour sits on one coast edge and serves both its corners. Stored as two entries, one per corner,
  // each naming the other: {vertex, type, mate}. (Saves made before this have no mate: see pairPorts.)
  const PORT_TYPES = ['3:1', 'wood', 'brick', 'sheep', 'wheat', 'ore'];
  const ekey = (a, b) => (a < b ? a + '|' + b : b + '|' + a);
  function edgeHexes(hexes) {
    const m = new Map();
    hexes.forEach(h => {
      const ks = [0, 1, 2, 3, 4, 5].map(i => cornerKey(h, i));
      for (let i = 0; i < 6; i++) { const e = ekey(ks[i], ks[(i + 1) % 6]); m.set(e, (m.get(e) || 0) + 1); }
    });
    return m;
  }
  // edges with the sea on one side: 'k1|k2' (same keys as the roads)
  function coastEdges(hexes) { const m = edgeHexes(hexes); return [...m.keys()].filter(e => m.get(e) === 1); }

  // one tap on the coast edge a-b with `type` picked: no harbour there -> one appears (any harbour already
  // using either corner goes, a corner serves one harbour); the same type again -> gone; another type -> changed
  function tapPort(ports, a, b, type) {
    const on = p => (p.vertex === a && p.mate === b) || (p.vertex === b && p.mate === a);
    const here = ports.filter(on);
    if (here.length === 2) return here[0].type === type ? ports.filter(p => !on(p)) : ports.map(p => (on(p) ? { vertex: p.vertex, type, mate: p.mate } : p));
    const hit = p => p.vertex === a || p.vertex === b || p.mate === a || p.mate === b;
    return ports.filter(p => !hit(p)).concat([{ vertex: a, type, mate: b }, { vertex: b, type, mate: a }]);
  }
  // after a 2:1 harbour goes down the picked type moves on to the next 2:1 kind not on the board yet
  // (a board has one of each), then back to 3:1: nine harbours = ten taps
  function nextPortType(ports, type) {
    const i = PORT_TYPES.indexOf(type);
    if (i <= 0) return '3:1';
    const have = new Set(ports.map(p => p.type));
    for (let k = 1; k <= 5; k++) { const t = PORT_TYPES[1 + (i - 1 + k) % 5]; if (!have.has(t)) return t; }
    return '3:1';
  }

  // "Standard": every harbour in one tap. The 19-tile board gets the 9 harbours where the game's own board has
  // them (js/engine.js: same coast walk and gaps), with the beginner board's kinds; 30 tiles get 11 (5-6
  // players: one more 3:1 and a second sheep); any other shape gets one harbour for about every 3.3 coast edges.
  const BIG_PORTS = ['any', 'sheep', 'any', 'wood', 'any', 'brick', 'any', 'wheat', 'sheep', 'any', 'ore'];
  const SPARE = ['sheep', 'brick', 'wood', 'wheat', 'ore'];
  function standardPorts(hexes) {
    if (!hexes.length) return [];
    const cx = hexes.reduce((a, h) => a + h.x, 0) / hexes.length, cy = hexes.reduce((a, h) => a + h.y, 0) / hexes.length;
    const snap = n => Math.round(n * 1e6) / 1e6 || 0;
    const unit = hexes.map(h => ({ x: snap((h.x - cx) / SIZE), y: snap((h.y - cy) / SIZE) }));
    const C = coastEdges(hexes).length;
    let gaps, types;
    if (hexes.length === 19 && C === 30) { gaps = E.G.gaps; types = E.BEGIN_PORTS; }
    else if (hexes.length === 30 && C === 38) { gaps = E.BIG.gaps; types = BIG_PORTS; }
    else {
      const n = Math.max(1, Math.round(C * 0.3)), at = k => Math.floor(k * C / n), spare = SPARE.slice();
      gaps = Array.from({ length: n }, (_, k) => at(k + 1) - at(k));
      types = gaps.map((_, k) => (k % 2 && spare.length ? spare.shift() : 'any'));
    }
    const Gm = E.build(unit, -90, gaps), used = new Set(), out = [];
    Gm.portEdges.forEach((e, i) => {
      const h = Gm.E[e].hexes[0], [a, b] = Gm.E[e].v.map(v => cornerKey(hexes[h], Gm.hexVerts[h].indexOf(v)));
      if (used.has(a) || used.has(b)) return; // an odd shape can fold the coast walk back on itself
      used.add(a); used.add(b);
      const type = types[i] === 'any' ? '3:1' : types[i];
      out.push({ vertex: a, type, mate: b }, { vertex: b, type, mate: a });
    });
    return out;
  }

  // a save from before harbours were one piece: two neighbouring corners of the same kind are one harbour
  // (what the page drew then); a lone corner stays as it was
  function pairPorts(hexes, ports) {
    if (!ports.some(p => !p.mate)) return ports;
    const edges = edgeHexes(hexes), coast = (a, b) => edges.get(ekey(a, b)) === 1, out = ports.map(p => Object.assign({}, p));
    for (const sea of [true, false]) out.forEach(p => {
      if (p.mate) return;
      const q = out.find(x => x !== p && !x.mate && x.type === p.type && edges.has(ekey(p.vertex, x.vertex)) && (!sea || coast(p.vertex, x.vertex)));
      if (q) { p.mate = q.vertex; q.mate = p.vertex; }
    });
    return out;
  }

  // ------------------------------------------------------------ save / restore (localStorage)
  // Everything is wrapped: private mode, blocked storage or bad JSON just means "nothing saved".
  const SAVE_KEY = 'catan.tracker';
  const STAGES = ['start', 'manual', 'locked'];
  const ROLLS = [2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12];
  const isStr = s => typeof s === 'string';
  const okHex = h => h && Number.isFinite(h.id) && Number.isFinite(h.x) && Number.isFinite(h.y) && isStr(h.resource) && isStr(h.number);

  function getStore() { try { return typeof localStorage !== 'undefined' ? localStorage : null; } catch (e) { return null; } }

  function save(data, store) {
    try {
      const s = store || getStore(); if (!s) return false;
      s.setItem(SAVE_KEY, JSON.stringify({ v: 1, stage: data.stage, hexes: data.hexes, settlements: data.settlements,
        roads: data.roads, ports: data.ports, history: data.history, player: data.player, weighted: !!data.weighted, mine: !!data.mine,
        colors: data.colors, gameId: data.gameId, ...(data.ck ? { ck: data.ck } : {}) }));
      return true;
    } catch (e) { return false; }
  }

  function load(store) {
    try {
      const s = store || getStore(); if (!s) return null;
      const raw = s.getItem(SAVE_KEY); if (!raw) return null;
      const d = JSON.parse(raw);
      if (!d || d.v !== 1 || !STAGES.includes(d.stage) || !Array.isArray(d.hexes) || !d.hexes.every(okHex)) return null;
      const arr = (a, ok) => (Array.isArray(a) ? a.filter(ok) : []);
      // harbours: {vertex, type, mate}; a mate only counts when the other corner names this one back
      const rawPorts = arr(d.ports, x => x && isStr(x.vertex) && isStr(x.type));
      const mated = x => isStr(x.mate) && rawPorts.some(y => y.vertex === x.mate && y.mate === x.vertex && y.type === x.type);
      return {
        stage: d.stage === 'locked' && !d.hexes.length ? 'start' : d.stage,
        hexes: d.hexes,
        // city: true = that town was made a city (added 2026-11-30; older saves have towns only)
        settlements: arr(d.settlements, x => x && isStr(x.vertex) && isStr(x.player)).map(x => (x.city === true ? { vertex: x.vertex, player: x.player, city: true } : { vertex: x.vertex, player: x.player })),
        roads: arr(d.roads, x => x && isStr(x.edge) && isStr(x.player)),
        ports: pairPorts(d.hexes, rawPorts.map(x => (mated(x) ? { vertex: x.vertex, type: x.type, mate: x.mate } : { vertex: x.vertex, type: x.type }))),
        history: arr(d.history, n => ROLLS.includes(n)),
        player: isStr(d.player) ? d.player : 'red',
        weighted: d.weighted === true,
        mine: d.mine === true,
        // playing colours [{c, name}] in turn order (added 2026-11-29; older saves: null = the first four)
        ...(Array.isArray(d.colors) ? { colors: d.colors.filter(x => x && isStr(x.c)).map(x => ({ c: x.c, name: isStr(x.name) ? x.name.slice(0, 16) : '' })) } : {}),
        ...(isStr(d.gameId) && /^[A-Za-z0-9_-]{1,40}$/.test(d.gameId) ? { gameId: d.gameId } : {}),
        // Cities and Knights (added 2026-12-29, js/tracker-ck.js); base games have no such field
        ...(d.ck && d.ck.on === true ? { ck: (node ? require('./tracker-ck.js') : root.TrackerCK).clean(d.ck) } : {}),
      };
    } catch (e) { return null; }
  }

  const api = { randomBoard, cornerKey, legal, save, load, SAVE_KEY, PORT_TYPES, coastEdges, tapPort, nextPortType, standardPorts, pairPorts };
  if (typeof module !== 'undefined' && module.exports) module.exports = api; else root.TrackerBoard = api;
})(typeof window !== 'undefined' ? window : globalThis);
