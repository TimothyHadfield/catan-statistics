// What the tools ck-arena, ck-data, ck-train, ck-embed and ck-trick need to know about each expansion (--x ck, the default, or --x sea).
//   ai / old   today's computer and its frozen first version
//   game(o)    the rules and the first seat of an arena game: o = { g: board number, n, mixed, scen: wanted map or null, seed }; name = what the wins are split by
//   deal(rng, i, n) the same for a game to learn from: { n, rules, first }
//   note(e, up)  counts one log line, final(st, p, c) the things to count at the end, luck(st, rng) = see ck-data.cjs --gift
'use strict';
const path = require('path'), ROOT = path.join(__dirname, '../..'), E = require(path.join(ROOT, 'js/engine.js')), AI = require(path.join(ROOT, 'js/ai.js')), { mulberry } = require(path.join(ROOT, 'tests/x-base-kit.cjs'));
const cards = (st, res, rng) => { const any = L => L[Math.floor(rng() * L.length)], lose = rng() < 0.5; for (let c = 1 + Math.floor(rng() * 3); c > 0; c--) { const L = res.map((_, r) => r).filter(r => (lose ? res[r] : st.bank[r]) > 0); if (!L.length) break; const r = any(L); res[r] += lose ? -1 : 1; st.bank[r] -= lose ? -1 : 1; } };

const ck = {
  key: 'ck', ai: 'js/x/ck-ai.js', old: 'tests/ck-ai-old.js',
  game: o => ({ rules: { vp: 13, x: { ck: {} } }, first: o.g % o.n }),
  deal(rng, i, n) { return { n, rules: { vp: 13, x: { ck: {} } } }; },
  tables: [4, 4, 4, 3, 3, 4, 3, 5, 4, 3, 4, 6],
  note(e, up) {
    if (e.k === 'ck.improve') { up(e.p, 'improve'); if (e.lvl === 3 || e.lvl === 4 || e.lvl === 5) { up(e.p, 'lvl' + e.lvl); } }
    else if (e.k === 'ck.play') up(e.p, 'play.' + e.card);
    else if (e.k === 'ck.attack') { e.by.forEach((x, q) => up(q, 'atkStr', x)); e.by.forEach((x, q) => up(q, e.win ? 'atkHeld' : 'atkLost')); if (e.win) up(e.hero, 'hero'); }
    else if (e.k === 'ck.metro') { up(e.p, 'metro'); up(e.from, 'metroLost'); }
    else if (e.k === 'ck.displace') { up(e.p, 'displace'); up(e.q, 'pushed'); }
    else if (e.k === 'roll' || e.k === 'gain') { if (e.gain) e.gain.forEach((x, q) => { up(q, 'got', E.sum(x)); up(q, 'gotComm', x[5] + x[6] + x[7]); }); }
    else if (['settle', 'city', 'road', 'ck.recruit', 'ck.promote', 'ck.activate', 'ck.chase', 'ck.move', 'ck.fall', 'ck.toss', 'ck.wall', 'ck.draw', 'bank', 'offer'].includes(e.k)) up(e.p, e.k);
  },
  final(st, p, c) { const T = E.X.mods.ck.tools, D = st.x.ck; c.points = E.vp(st, p); c.pMetro = 2 * D.metro.filter(m => m && m.p === p).length; c.pDef = D.def[p]; c.pRoad = st.longest.p === p ? 2 : 0; c.pMerch = D.merch.p === p ? 1 : 0; c.pCards = D.pts[p].length; c.pTown = T.corners(st, p, 1).length; c.pCity = 2 * T.corners(st, p, 2).length; c.leftHand = E.sum(st.players[p].res); c.leftCards = D.hand[p].length; },
  luck(st, rng) {
    const T = E.X.mods.ck.tools, p = Math.floor(rng() * st.n), D = st.x.ck, res = st.players[p].res, any = L => L[Math.floor(rng() * L.length)], mine = D.kn.filter(k => k.p === p);
    switch (Math.floor(rng() * 8)) {
      case 0: case 1: cards(st, res, rng); break;
      case 2: case 3: { const k = any(mine); if (k) k.on = k.on ? 0 : 1; break; }
      case 4: if (mine.length && rng() < 0.5) { const k = any(mine); D.kn = D.kn.filter(j => j !== k); } else if (mine.filter(k => k.s === 1).length < 2) { const L = []; st.eOwner.forEach((o, e) => { if (o === p) for (const v of E.geo(st).E[e].v) if (st.vOwner[v] < 0 && !D.kn.some(k => k.v === v)) L.push(v); }); if (L.length) D.kn.push({ p, v: any(L), s: 1, on: rng() < 0.5 ? 1 : 0, rest: 0, up: 0 }); } break;
      case 5: if (E.roadsLeft(st, p) > 0) { const L = E.legalRoads(st, p); if (L.length) st.eOwner[any(L)] = p; } break;
      case 6: { const k = Math.floor(rng() * 3); if (D.lvl[p][k] < 3) D.lvl[p][k]++; break; }
      case 7: if (rng() < 0.5) { if (E.vp(st, p) < 11) D.def[p]++; } else { const L = T.corners(st, p, 2).filter(v => !D.walls.includes(v)); if (L.length && T.wallsOf(st, p) < 3) D.walls.push(any(L)); } break;
    }
    E.updateLongest(st);
  },
};

const MAPS = ['shores', 'four', 'fog', 'desert', 'world', 'tribe', 'cloth', 'wonders', 'pirates'], mapsFor = n => MAPS.filter(id => n < 5 || !['tribe', 'cloth', 'wonders', 'pirates'].includes(id));
const sea = {
  key: 'sea', ai: 'js/x/sea-ai.js', old: 'tests/sea-ai-old.js',
  // every map in turn, each second time with its tiles shuffled
  game(o) { const L = o.scen ? [o.scen] : mapsFor(o.n), scenario = L[o.g % L.length], r = mulberry(o.g * 7717 + o.seed * 31 + 5); return { name: scenario, rules: { x: { sea: { scenario, mixed: r() < 0.5 } } }, first: Math.floor(r() * o.n) }; },
  deal(rng, i, n) { const L = mapsFor(n); return { n, rules: { x: { sea: { scenario: L[Math.floor(rng() * L.length)], mixed: rng() < 0.5 } } } }; },
  tables: [4, 4, 4, 3, 3, 4, 3, 5, 4, 3, 4, 6],
  note(e, up) {
    if (e.k === 'play') up(e.p, 'play.' + e.card);
    else if (e.k === 'roll' || e.k === 'gain') { if (e.gain) e.gain.forEach((x, q) => up(q, 'got', E.sum(x))); }
    else if (e.k === 'sea.raid') { up(e.p, e.c > 0 ? 'raidWon' : e.c < 0 ? 'raidLost' : 'raidTie'); }
    else if (e.k === 'sea.attack') up(e.p, e.w > e.d ? 'fortWon' : 'fortLost');
    else if (e.k === 'robber') { if (e.pirate && e.h >= 0) up(e.p, 'pirateTo'); }
    else if (e.k === 'sea.found') { up(e.p, 'found'); }
    else if (['settle', 'city', 'road', 'sea.ship', 'sea.move', 'sea.gold', 'sea.island', 'sea.token', 'sea.card', 'sea.harbour', 'sea.link', 'sea.cloth', 'sea.claim', 'sea.wonder', 'sea.fort', 'sea.robcloth', 'buy', 'bank', 'offer'].includes(e.k)) up(e.p, e.k);
  },
  final(st, p, c) { const n = l => st.vOwner.filter((o, v) => o === p && st.vLevel[v] === l).length; c.points = E.vp(st, p); c.pRoad = st.longest.p === p ? 2 : 0; c.pArmy = st.army.p === p ? 2 : 0; c.pCards = st.players[p].vpCards; c.pTown = n(1); c.pCity = 2 * n(2); for (const r of E.pointRows(st, p)) c['p' + r[0]] = r[1]; c.leftHand = E.sum(st.players[p].res); c.leftCards = st.players[p].dev.length; },
  luck(st, rng) {
    const T = E.X.mods.sea.tools, p = Math.floor(rng() * st.n), D = st.x.sea, P = st.players[p], any = L => L[Math.floor(rng() * L.length)];
    switch (Math.floor(rng() * 10)) {
      case 8: { const L = E.left(st, p, 'settle') > 0 ? E.legalSettles(st, p) : []; if (L.length && E.vp(st, p) < st.rules.vp - 3) { const v = any(L); st.vOwner[v] = p; st.vLevel[v] = 1; E.built(st, p, 'settle', v); st.x.ask = []; } break; }
      case 9: { const up = rng() < 0.7, L = []; st.vOwner.forEach((o, v) => { if (o === p && st.vLevel[v] === (up ? 1 : 2) && E.cityOk(up ? st : Object.assign({}, st, { vLevel: st.vLevel.map(() => 1) }), p, v)) L.push(v); }); if (L.length && (!up || (E.left(st, p, 'city') > 0 && E.vp(st, p) < st.rules.vp - 2)) && (up || E.left(st, p, 'settle') > 0)) st.vLevel[any(L)] = up ? 2 : 1; break; }
      case 0: case 1: case 2: cards(st, P.res, rng); break;
      case 3: if (E.roadsLeft(st, p) > 0) { const L = E.legalRoads(st, p); if (L.length) st.eOwner[any(L)] = p; } break;
      case 4: if (E.left(st, p, 'sea.ship') > 0 && !D.fleet && !D.hid && !D.tribe && !D.cloth) { const L = T.shipEdges(st, p); if (L.length) D.ship[any(L)] = p; } break;
      case 5: if (st.deck.length) { const c = st.deck.pop(); P.dev.push(c); if (c === 'V') P.vpCards++; } break;
      case 6: if (D.wonder && D.wonder.of[p] && D.wonder.lvl[p] < 3 && rng() < 0.5) D.wonder.lvl[p]++; else if (D.cloth && D.cloth.pool > 0) { D.cloth.pool--; D.cloth.have[p]++; } else if (D.fleet) { D.fleet.war[p] = Math.max(0, Math.min(D.fleet.line[p].length, D.fleet.war[p] + (rng() < 0.5 ? 1 : -1))); } else cards(st, P.res, rng); break;
      case 7: { const L = E.robberHexes(st, p); if (st.robber >= 0 && L.length) st.robber = any(L); break; } // the robber somewhere else
    }
    E.updateLongest(st);
  },
};
const SCEN = ['s1', 's2', 's3', 's4', 's5'], scensFor = n => SCEN.filter(id => n < 5 || id !== 's1');
const ep = {
  key: 'ep', ai: 'js/x/ep-ai.js', old: 'tests/ep-ai-old.js', direct: true, // direct: ck-data.cjs asks the computer itself, not through the page's adapter
  game(o) { const L = o.scen ? [o.scen] : scensFor(o.n), scenario = L[o.g % L.length], r = mulberry(o.g * 7717 + o.seed * 31 + 5); return { name: scenario, rules: { x: { ep: { scenario } } }, first: Math.floor(r() * o.n) }; },
  deal(rng, i, n) { const L = scensFor(n); return { n, rules: { x: { ep: { scenario: L[Math.floor(rng() * L.length)] } } } }; },
  tables: [4, 4, 4, 3, 3, 4, 2, 5, 4, 3, 4, 6],
  note(e, up) {
    if (e.setup || e.p === undefined) return;
    if (e.k === 'roll' || e.k === 'gain') { if (e.gain) e.gain.forEach((x, q) => up(q, 'got', E.sum(x))); }
    else if (e.k === 'ep.lair') { e.who.forEach(q => up(q, 'lairIn')); up(e.hero, 'hero'); }
    else if (e.k === 'ep.deliver') { up(e.p, 'fish', e.fish); up(e.p, 'spice', e.spice); }
    else if (['settle', 'road', 'ep.port', 'ep.ship', 'ep.settler', 'ep.crew', 'ep.sell', 'ep.buy', 'ep.found', 'ep.land', 'ep.boost', 'ep.dump', 'ep.trade', 'ep.pickup', 'ep.step', 'ep.pirate', 'bank', 'offer'].includes(e.k)) up(e.p, e.k);
  },
  final(st, p, c) { const n = l => st.vOwner.filter((o, v) => o === p && st.vLevel[v] === l).length; c.points = E.vp(st, p); c.pTown = n(1); c.pPort = 2 * n(2); for (const r of E.pointRows(st, p)) c['p' + r[0]] = r[1]; c.leftHand = E.sum(st.players[p].res); c.leftGold = st.x.ep.gold[p]; },
  luck(st, rng) {
    const A = E.X.mods.ep.api, any = L => L[Math.floor(rng() * L.length)], real = st.players.map((P, q) => q).filter(q => st.players[q].kind !== 'none'), p = any(real), D = st.x.ep, res = st.players[p].res, my = D.ships.filter(s => s.p === p), low = E.vp(st, p) < st.rules.vp - 3, clear = e => E.seaEdge(st, e) && !A.unknown(st, e).length && A.shipsAt(st, e) < 2;
    switch (Math.floor(rng() * 12)) {
      case 0: case 1: cards(st, res, rng); break;
      case 2: D.gold[p] = Math.max(0, D.gold[p] + any([-3, -2, -1, 1, 2, 3, 4])); break;
      case 3: { const s = any(my.filter(q => !q.hold.length)); if (!s) break; const L = []; if (D.settlers[p] > 0) L.push('settler', 'settler'); if (D.crews[p] > 0) L.push('crew'); if (D.fishLeft > 0) L.push('fish'); if (!L.length) break; const c = any(L); s.hold = [c]; if (c === 'settler') D.settlers[p]--; else if (c === 'crew') D.crews[p]--; else D.fishLeft--; break; }
      case 4: { const s = any(my), L = E.geo(st).E.map((_, e) => e).filter(clear); if (s && L.length) s.e = any(L); break; } // a ship somewhere else
      case 5: { const L = []; for (const v of A.portsOf(st, p)) for (const e of E.geo(st).V[v].edges) if (clear(e)) L.push(e); if (my.length < 3 && L.length) D.ships.push({ id: D.nextShip++, p, e: any(L), hold: [], used: 0, boost: false, toll: false, tried: false, done: false }); else if (my.length > 1 && rng() < 0.5) { const s = any(my); s.hold.forEach(c => { if (c === 'settler') D.settlers[p]++; else if (c === 'crew') D.crews[p]++; else if (c === 'fish') D.fishLeft++; }); D.ships.splice(D.ships.indexOf(s), 1); } break; }
      case 6: { const L = E.geo(st).V.map((_, v) => v).filter(v => E.farEnough(st, v) && A.coastal(st, v) && !A.shutAt(st, p, E.geo(st).V[v].hexes)); if (low && E.settlesLeft(st, p) > 2 - D.settlers[p] && L.length) { const v = any(L); st.vOwner[v] = p; st.vLevel[v] = 1; } break; }
      case 7: { const up = rng() < 0.7, L = []; st.vOwner.forEach((o, v) => { if (o === p && st.vLevel[v] === (up ? 1 : 2) && A.coastal(st, v)) L.push(v); }); if (up ? low && E.citiesLeft(st, p) > 0 && L.length : L.length > 1 && E.settlesLeft(st, p) > 2 - D.settlers[p]) { const v = any(L); if (up || !D.dock[v]) st.vLevel[v] = up ? 2 : 1; } break; }
      case 8: { const T = D.track[any(Object.keys(D.track))]; if (T && low && T.pos[p] < 6) { T.pos[p]++; T.at[p] = ++D.trackSeq; } break; }
      case 9: { const L = Object.values(D.lairs).filter(q => !q.taken && E.sum(q.crew) < 2); if (L.length && D.crews[p] > 0) { any(L).crew[p]++; D.crews[p]--; } else cards(st, res, rng); break; }
      case 10: { const L = Object.values(D.village).filter(q => !q.crew[p]); if (L.length) any(L).crew[p] = true; else { const Q = Object.values(D.shoal).filter(q => !q.fish); if (Q.length && D.fishLeft > 0) { any(Q).fish = true; D.fishLeft--; } } break; }
      case 11: { const L = E.legalRoads(st, p); if (E.roadsLeft(st, p) > 0 && L.length) st.eOwner[any(L)] = p; break; }
    }
  },
};
const TB = ['none', 'fish', 'rivers', 'caravans', 'attack', 'traders'];
const tb = {
  key: 'tb', ai: 'js/x/tb-ai.js', old: 'tests/tb-ai-old.js', direct: true,
  // the base computer's answer, as js/adapter.js gives it: the first version builds on it and without it only ends its turns
  next: (st, p, rng) => (st.phase.includes('.') ? null : st.phase === 'trade' && st.offer.stage === 'ask' && (st.offer.gx || st.offer.wx) ? { t: 'answer', yes: false } : AI.chooseOwn(st, p, rng)),
  // a scenario with each small variant half of the time; 'none' has at least one of them; two players always play the game for two
  rules(scenario, n, r) { const o = { scenario }; for (const k of ['harbour', 'events', 'friendly']) if (r() < 0.5) o[k] = true; if (scenario === 'none' && !o.harbour && !o.events && !o.friendly) o[['harbour', 'events', 'friendly'][Math.floor(r() * 3)]] = true; if (n === 2) o.two = true; return { vp: E.X.mods.tb.goal(o), x: { tb: o } }; },
  game(o) { const scenario = o.scen || TB[o.g % 6], r = mulberry(o.g * 7717 + o.seed * 31 + 5), rules = tb.rules(scenario, o.n, r); return { name: scenario, rules, first: Math.floor(r() * o.n) }; },
  deal(rng, i, n) { return { n, rules: tb.rules(TB[Math.floor(rng() * 6)], n, rng) }; },
  tables: [4, 4, 4, 3, 3, 4, 2, 5, 4, 3, 2, 6],
  note(e, up) {
    if (e.setup || e.p === undefined) return;
    if (e.k === 'roll' || e.k === 'gain') { if (e.gain) e.gain.forEach((x, q) => up(q, 'got', E.sum(x))); }
    else if (e.k === 'play') up(e.p, 'play.' + e.card);
    else if (e.k === 'tb.fish') up(e.p, 'fish.' + e.what);
    else if (e.k === 'tb.arrive') { if (e.sold) up(e.p, 'sold'); if (e.took) up(e.p, 'took'); up(e.p, 'soldGold', e.gold); }
    else if (e.k.startsWith('tb.') || ['settle', 'city', 'road', 'buy', 'bank', 'offer'].includes(e.k)) up(e.p, e.k);
  },
  final(st, p, c) { const n = l => st.vOwner.filter((o, v) => o === p && st.vLevel[v] === l).length, s = st.x.tb; c.points = E.vp(st, p); c.pTown = n(1); c.pCity = 2 * n(2); c.pRoad = st.longest.p === p ? 2 : 0; c.pArmy = st.army.p === p ? 2 : 0; c.pCards = st.players[p].vpCards; for (const r of E.pointRows(st, p)) if (typeof r[1] === 'number') c['p' + r[0]] = r[1]; c.leftHand = E.sum(st.players[p].res); if (s.gold) c.leftGold = s.gold[p]; },
  luck(st, rng) {
    const F = E.X.mods.tb.fn, any = L => L[Math.floor(rng() * L.length)], n = st.players.filter(P => P.kind !== 'none').length, p = Math.floor(rng() * n), s = st.x.tb, P = st.players[p], res = P.res, low = E.vp(st, p) < st.rules.vp - 3, L = [];
    L.push('cards', 'cards', 'road', 'town', 'level'); if (!s.attack) L.push('dev'); if (st.robber >= 0) L.push('robber'); if (s.gold) L.push('gold', 'gold'); if (s.two && !s.fish) L.push('tokens'); if (s.fish) L.push('fish', 'fish'); if (s.rivers) L.push('bridge'); if (s.caravans) L.push('wagon', 'wagon'); if (s.attack) L.push('barb', 'barb', 'knight', 'knight', 'prisoner'); if (s.traders) L.push('place', 'place', 'load', 'col', 'sold', 'path');
    switch (any(L)) {
      case 'cards': cards(st, res, rng); break;
      case 'road': { const Q = E.roadsLeft(st, p) > 0 ? E.legalRoads(st, p) : []; if (Q.length) st.eOwner[any(Q)] = p; break; }
      case 'town': { const Q = low && E.settlesLeft(st, p) > 0 ? E.geo(st).V.map((_, v) => v).filter(v => E.farEnough(st, v) && !(s.attack && E.geo(st).V[v].hexes.some(h => s.attack.barb[h] > 0)) && (rng() < 0.3 || E.legalSettles(st, p).includes(v))) : []; if (Q.length) { const v = any(Q); st.vOwner[v] = p; st.vLevel[v] = 1; } break; }
      case 'level': { const up = rng() < 0.7, Q = []; st.vOwner.forEach((o, v) => { if (o === p && st.vLevel[v] === (up ? 1 : 2)) Q.push(v); }); if (Q.length && (up ? low && E.citiesLeft(st, p) > 0 : E.settlesLeft(st, p) > 0)) st.vLevel[any(Q)] = up ? 2 : 1; break; }
      case 'dev': if (st.deck.length) { const c = st.deck.pop(); P.dev.push(c); if (c === 'V') P.vpCards++; } break;
      case 'robber': { const Q = E.robberHexes(st, p); if (Q.length) st.robber = any(Q); break; }
      case 'gold': s.gold[p] = Math.max(0, s.gold[p] + any([-3, -2, -1, 1, 2, 3, 4])); break;
      case 'tokens': { const k = Math.max(-s.two.tokens[p], Math.min(s.two.stock, any([-3, -2, -1, 1, 2, 3]))); s.two.tokens[p] += k; s.two.stock -= k; break; }
      case 'fish': { const H = s.fish.have[p], t = H[0] + H[1] + H[2]; if (t && rng() < 0.4) { const i = any([0, 1, 2].filter(k => H[k])); H[i]--; s.fish.used[i]++; } else { const i = s.fish.pile.findIndex(x => x !== 'boot'); if (i >= 0 && t < 7) H[s.fish.pile.splice(i, 1)[0] - 1]++; } break; }
      case 'bridge': { const Q = F.sites(st).filter(e => st.eOwner[e] < 0 && E.geo(st).E[e].v.some(v => st.vOwner[v] === p || E.geo(st).V[v].edges.some(f => st.eOwner[f] === p))); if (Q.length && s.rivers.bridges.filter(e => st.eOwner[e] === p).length < 3) { const e = any(Q); st.eOwner[e] = p; s.rivers.bridges.push(e); } break; }
      case 'wagon': { const C = s.caravans, Q = C.left > 0 ? F.places(st) : []; if (Q.length) { const w = any(Q); C.wagons.push({ e: w.e, from: w.from, to: w.to }); C.left--; } break; }
      case 'barb': { const A = s.attack, B = E.X.mods.tb.data.ATTACK[st.rules.big ? 1 : 0].coast, more = rng() < 0.5, Q = B.filter(h => (more ? A.barb[h] < 3 : A.barb[h] > 0)); if (Q.length && (!more || A.stock > 0)) { A.barb[any(Q)] += more ? 1 : -1; A.stock -= more ? 1 : -1; } break; }
      case 'knight': { const A = s.attack, mine = A.knights.filter(k => k.p === p), on = new Set(A.knights.map(k => k.e)), B = E.X.mods.tb.data.ATTACK[st.rules.big ? 1 : 0].coast, Q = [].concat(F.castleEdges(st), ...B.map(h => [0, 1, 2, 3, 4, 5].map(i => E.edgeOf(E.geo(st), h, i)))).filter(e => !on.has(e)); if (!Q.length) break; if (mine.length && rng() < 0.6) any(mine).e = any(Q); else if (mine.length < 6) A.knights.push({ p, e: any(Q) }); break; }
      case 'prisoner': s.attack.pris[p] = Math.max(0, s.attack.pris[p] + (low && rng() < 0.6 && s.attack.stock > 0 ? 1 : -1)); break;
      case 'place': { const N = F.net(st); s.traders.wagon[p] = Math.floor(rng() * (N.nV + N.T.tiles.length)); break; } // the wagon somewhere else
      case 'load': { const Q = [null, 'sand', 'glass', 'marble', 'tools']; s.traders.load[p] = any(Q); break; }
      case 'col': { const T = s.traders; if (low && T.col[p] < 5 && rng() < 0.7) T.col[p]++; else if (T.col[p] > 1) T.col[p]--; break; }
      case 'sold': if (low) s.traders.done[p]++; break;
      case 'path': { const Q = F.innerPaths(st, p); if (Q.length && E.roadsLeft(st, p) > 0) { const x = any(Q); s.traders.inner[6 * x.c + x.i] = p; } break; }
    }
    F.countHarbours(st); E.updateLongest(st);
  },
};
// Seafarers and Cities & Knights together (docs/expansions/pair-ai-log.md): key 'ck', because that computer is asked first; the other one answers through next
const PAIR = ['shores', 'desert', 'four', 'world', 'fog'];
const pair = {
  get key() { for (const f of ['sea', 'sea-ai', 'ck']) require(path.join(ROOT, `js/x/${f}.js`)); return 'ck'; }, // (whoever uses this kit asks for its key first)
  ai: 'tools/x/pair-ai.cjs', old: 'tests/pair-ai-old.js', direct: true,
  next(st, p, rng) { // as js/adapter.js: an offer of the other computer names five kinds of card, here there are eight
    const m = E.X.ais.sea.choose(() => (st.phase.includes('.') ? null : st.phase === 'trade' && st.offer.stage === 'ask' && (st.offer.gx || st.offer.wx) ? { t: 'answer', yes: false } : AI.chooseOwn(st, p, rng)), st, p, rng), fit = a => a.concat(Array(Math.max(0, 8 - a.length)).fill(0));
    return m && m.t === 'offer' ? Object.assign({}, m, { give: fit(m.give), get: fit(m.get) }) : m;
  },
  rules: (scenario, mixed) => ({ x: { sea: { scenario, mixed }, ck: {} } }), // (the points to win come with the map)
  game(o) { const scenario = o.scen || PAIR[o.g % 5], r = mulberry(o.g * 7717 + o.seed * 31 + 5); return { name: scenario, rules: pair.rules(scenario, r() < 0.5), first: Math.floor(r() * o.n) }; },
  deal(rng, i, n) { return { n, rules: pair.rules(PAIR[Math.floor(rng() * 5)], rng() < 0.5) }; },
  tables: [4, 4, 4, 3, 3, 4, 3, 5, 4, 3, 4, 6],
  note(e, up) { ck.note(e, up); if (['sea.ship', 'sea.move', 'sea.gold', 'sea.island', 'sea.found'].includes(e.k)) up(e.p, e.k); else if (e.k === 'robber' && e.pirate && e.h >= 0) up(e.p, 'pirateTo'); },
  final(st, p, c) { ck.final(st, p, c); const D = st.x.sea; c.pIsland = D.each * D.got[p].length; },
  luck(st, rng) {
    if (rng() < 0.6) return ck.luck(st, rng); const S = E.X.mods.sea.tools, p = Math.floor(rng() * st.n), D = st.x.sea, any = L => L[Math.floor(rng() * L.length)];
    switch (Math.floor(rng() * 4)) {
      case 0: case 1: if (E.left(st, p, 'sea.ship') > 0 && !D.hid) { const L = S.shipEdges(st, p); if (L.length) D.ship[any(L)] = p; } break;
      case 2: { const L = E.left(st, p, 'settle') > 0 ? E.legalSettles(st, p) : []; if (L.length && E.vp(st, p) < st.rules.vp - 3) { const v = any(L); st.vOwner[v] = p; st.vLevel[v] = 1; E.built(st, p, 'settle', v); st.x.ask = []; } break; }
      case 3: { if (!st.x.ck.attacks || rng() < 0.5) { const L = S.pirateHexes(st, p); if (L.length) D.pirate = any(L); } else { const L = E.robberHexes(st, p); if (st.robber >= 0 && L.length) st.robber = any(L); } break; }
    }
    E.updateLongest(st);
  },
};
// one game of each scenario for the speed tests (slow.mjs, webkit.mjs); tb: each with its own draw of the small variants, the same every time
const speed = (key, n) => (key === 'pair' ? PAIR.map((id, i) => ({ id, rules: pair.rules(id, i % 2 > 0) })) : (require(path.join(ROOT, `js/x/${key}.js`)), key === 'ep' ? scensFor(n) : key === 'sea' ? mapsFor(n) : key === 'tb' ? TB : ['']).map((id, i) => ({ id, rules: key === 'tb' ? tb.rules(id, n, mulberry(4711 + i)) : { x: { [key]: id ? { scenario: id } : {} } } })));
module.exports = { kits: { ck, sea, ep, tb, pair }, speed, MAPS, mapsFor, SCEN, scensFor, TB, PAIR };
