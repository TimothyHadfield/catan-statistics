// Cities and Knights: the rules (docs/expansions/ck-spec.md; how it plugs in: docs/expansions/API.md).
// Commodities, city improvements, metropolises, knights, walls, the barbarian ship and three decks of progress cards.
// T (also E.X.mods.ck.tools) = the helpers the computer player and the page use.
(function (root) {
  'use strict';
  const node = typeof module !== 'undefined' && module.exports;
  const E = node ? require('../engine.js') : root.CatanEngine;

  const SCI = 0, TRADE = 1, POL = 2, KEEP = 4, STEPS = 7;
  const PAYS = ['paper', 'cloth', 'coin'];                // what each track is paid with
  const OUT = { 0: 'paper', 2: 'cloth', 4: 'coin' };      // what a city gets as its second card on wood, sheep, ore
  const COUNT = [
    { alchemy: 2, crane: 2, engineering: 1, invention: 2, irrigation: 2, medicine: 2, mining: 2, roads: 2, smithing: 2, printing: 1 },
    { harbor: 2, guild: 2, merchant: 6, fleet: 2, monoRes: 4, monoCom: 2 },
    { diplomacy: 2, encourage: 2, spy: 3, intrigue: 2, sabotage: 2, tax: 2, treason: 2, constitution: 1, wedding: 2 },
  ];
  const DECK = {}; COUNT.forEach((D, k) => Object.keys(D).forEach(id => { DECK[id] = k; }));
  const POINT = ['printing', 'constitution'];             // laid face up at once
  const MEDICINE = [0, 0, 0, 1, 2], FIXED = [0, 2, 6, 8, 12]; // discs Invention can't touch (0 = no disc)

  const X = st => st.x.ck, SEA = st => st.x.sea, sea = () => E.X.mods.sea.tools; // SEA(st): in a game together with Islands
  const seats = st => st.players.map((_, i) => i).filter(i => st.players[i].kind !== 'none');
  const others = (st, p) => seats(st).filter(q => q !== p);
  const hand = (st, p) => E.sum(st.players[p].res);       // also when only the number is known
  const kind = (st, id) => E.kindAt(st, id);
  const comms = st => PAYS.map(id => kind(st, id)).sort((a, b) => a - b);
  const len = d => (typeof d === 'number' ? d : d.length);
  const zeros = st => st.bank.map(() => 0);
  const corners = (st, p, lvl) => { const out = []; st.vOwner.forEach((o, v) => { if (o === p && st.vLevel[v] === lvl) out.push(v); }); return out; };
  const buildings = (st, p) => { const out = []; st.vOwner.forEach((o, v) => { if (o === p) out.push(v); }); return out; };

  // ------------------------------------------------------------ progress cards
  // a seat's cards: from the state, or on a screen from what that seat alone may know
  function cardsOf(st, p) { const D = X(st), h = D.hand[p]; return Array.isArray(h) ? h : D.me && D.me.seat === p ? D.me.hand : []; }
  const nCards = (st, p) => len(X(st).hand[p]);
  // a fact only this seat may know, tied to the log line it belongs to
  function note(st, p, o) { const N = X(st).notes[p]; N.push(Object.assign({ n: st.logN }, o)); if (N.length > 12) N.splice(0, N.length - 12); }
  function draw(st, p, k) {
    const D = X(st), c = D.decks[k].pop(); if (!c) return;
    if (POINT.includes(c)) { D.pts[p].push(c); E.log(st, { k: 'ck.point', p, card: c, deck: k }); return; }
    D.hand[p].push(c); E.log(st, { k: 'ck.draw', p, deck: k }); note(st, p, { k: 'draw', card: c });
  }
  function putBack(st, p, id) { const H = X(st).hand[p]; H.splice(H.indexOf(id), 1); X(st).decks[DECK[id]].unshift(id); } // under its deck
  function askToss(st, who) { const left = {}; who.forEach(q => { const c = nCards(st, q) - KEEP; if (c > 0) left[q] = c; }); if (Object.keys(left).length) E.ask(st, 'ck.toss', { left }); }

  // ------------------------------------------------------------ cities, improvements, metropolises
  const metroAt = (st, v) => X(st).metro.findIndex(m => m && m.v === v);
  const plainCities = (st, p) => corners(st, p, 2).filter(v => metroAt(st, v) < 0);
  const wallsOf = (st, p) => X(st).walls.filter(v => st.vOwner[v] === p).length;
  const levelCost = (st, k, l) => { const c = zeros(st); c[kind(st, PAYS[k])] = Math.max(0, l); return c; };
  // would reaching `next` on track k bring p the metropolis?
  function winsMetro(st, p, k, next) { const m = X(st).metro[k]; return next >= 4 && (!m || (m.p !== p && next === 5 && X(st).lvl[m.p][k] < 5)); }
  function improveWhy(st, p, k, off) { // null = allowed
    const D = X(st); if (!(k >= 0 && k < 3)) return 'Pick a track';
    const next = D.lvl[p][k] + 1, m = D.metro[k];
    if (!corners(st, p, 2).length) return 'You need a city first';
    if (next > 5) return 'Already at the top';
    if (next >= 4 && !plainCities(st, p).length && !(next === 5 && m && m.p === p)) return 'You need a city without a metropolis';
    if (!E.canPay(st.players[p].res, levelCost(st, k, next - (off || 0)))) return 'Need ' + (next - (off || 0)) + ' ' + PAYS[k];
    return null;
  }
  function improveList(st, p, off) {
    const out = [];
    for (let k = 0; k < 3; k++) if (!improveWhy(st, p, k, off)) (winsMetro(st, p, k, X(st).lvl[p][k] + 1) ? plainCities(st, p) : [-1]).forEach(v => out.push({ k, v }));
    return out;
  }
  function improve(st, p, k, v, off) {
    const D = X(st), next = D.lvl[p][k] + 1, gets = winsMetro(st, p, k, next), old = D.metro[k];
    if (next - off > 0) { E.take(st, p, kind(st, PAYS[k]), next - off); E.spend(st, p, next - off); }
    D.lvl[p][k] = next; E.log(st, { k: 'ck.improve', p, track: k, lvl: next });
    if (gets) { D.metro[k] = { p, v }; E.log(st, { k: 'ck.metro', p, v, track: k, from: old ? old.p : -1 }); }
  }
  const wallSpots = (st, p) => (E.left(st, p, 'ck.wall') > 0 ? corners(st, p, 2).filter(v => !X(st).walls.includes(v)) : []);
  function putWall(st, p, v, free) { X(st).walls.push(v); E.log(st, Object.assign({ k: 'ck.wall', p, v }, free ? { free: 1 } : null)); }

  // ------------------------------------------------------------ knights
  const knightAt = (st, v) => X(st).kn.find(k => k.v === v);
  const knightsOf = (st, p) => X(st).kn.filter(k => k.p === p);
  const strength = (st, p) => knightsOf(st, p).reduce((a, k) => a + (k.on ? k.s : 0), 0);
  const cityCount = st => st.vLevel.filter((l, v) => l === 2 && st.vOwner[v] >= 0).length;
  function recruitSpots(st, p) { // empty corners at p's roads (with Islands also at p's ships, but not in open water)
    const g = E.geo(st), out = new Set(), add = (o, e) => { if (o === p) g.E[e].v.forEach(v => { if (st.vOwner[v] < 0 && !knightAt(st, v)) out.add(v); }); };
    st.eOwner.forEach(add); if (SEA(st)) { SEA(st).ship.forEach(add); for (const v of out) if (!E.landCorner(st, v)) out.delete(v); }
    return [...out].sort((a, b) => a - b);
  }
  // where p's roads lead from corner v: empty corners, and the knights of others at the end of a way
  function reach(st, p, v) {
    if (SEA(st)) return reachSea(st, p, v);
    const g = E.geo(st), seen = new Set([v]), q = [v], to = [], foes = [];
    for (let i = 0; i < q.length; i++) for (const e of g.V[q[i]].edges) {
      if (st.eOwner[e] !== p) continue;
      const u = g.E[e].v[0] === q[i] ? g.E[e].v[1] : g.E[e].v[0]; if (seen.has(u)) continue; seen.add(u);
      const o = st.vOwner[u], k = knightAt(st, u);
      if (o >= 0 ? o !== p : k && k.p !== p) { if (o < 0) foes.push(k); continue; }
      if (o < 0 && !k) to.push(u);
      q.push(u);
    }
    return { to: to.sort((a, b) => a - b), foes };
  }
  // the same over roads and ships: a road and a ship join only at p's own building (from the first corner either way is open)
  function reachSea(st, p, v) {
    const g = E.geo(st), L = [st.eOwner, SEA(st).ship], seen = new Set([v * 2, v * 2 + 1]), q = [[v, 0], [v, 1]], to = new Set(), foes = new Map();
    for (const [c, k] of q) for (const e of g.V[c].edges) {
      if (L[k][e] !== p) continue; const u = g.E[e].v[0] === c ? g.E[e].v[1] : g.E[e].v[0]; if (seen.has(u * 2 + k)) continue; seen.add(u * 2 + k);
      const o = st.vOwner[u], n = knightAt(st, u);
      if (o >= 0 ? o !== p : n && n.p !== p) { if (o < 0) foes.set(u, n); continue; }
      if (o < 0 && !n && u !== v) to.add(u);
      q.push([u, k]); if (o === p && !seen.has(u * 2 + 1 - k)) { seen.add(u * 2 + 1 - k); q.push([u, 1 - k]); }
    }
    return { to: [...to].sort((a, b) => a - b), foes: [...foes.values()] };
  }
  function promoteWhy(st, p, k) {
    if (!k || k.p !== p) return 'Pick one of your knights';
    if (k.s >= 3) return 'No stronger knight left';
    if (k.up) return 'Already promoted this turn';
    if (k.s === 2 && X(st).lvl[p][POL] < 3) return 'Level 3 needs politics level 3';
    return E.left(st, p, 'ck.knight' + (k.s + 1)) > 0 ? null : 'No stronger knight left';
  }
  const ready = k => k.on === 1 && !k.rest;
  // a knight has to leave corner `from`: its owner picks where to, if there is a choice. The caller has taken it off the board.
  function flee(st, k, from) {
    const kn = { s: k.s, on: k.on, rest: k.rest, up: k.up }, to = reach(st, k.p, from).to;
    if (to.length > 1) { E.ask(st, 'ck.flee', { p: k.p, from, kn }); return; }
    settleIn(st, k.p, kn, from, to.length ? to[0] : -1);
  }
  function settleIn(st, p, kn, from, to) {
    if (to >= 0) X(st).kn.push(Object.assign({ p, v: to }, kn));
    E.log(st, { k: 'ck.flee', p, v: from, to, s: kn.s }); E.updateLongest(st);
  }
  const lift = (st, k) => { const K = X(st).kn; K.splice(K.indexOf(k), 1); };

  // ------------------------------------------------------------ barbarians
  function fall(st, p, v) { // a city is lost
    const D = X(st), real = corners(st, p, 1).length - D.side.filter(u => st.vOwner[u] === p).length;
    if (real >= 5) D.side.push(v); // no settlement piece left: the city piece lies on its side
    st.vLevel[v] = 1; D.walls = D.walls.filter(u => u !== v);
    if (D.last) D.last.lost.push({ p, v });
    E.log(st, { k: 'ck.fall', p, v });
  }
  function attack(st) {
    const D = X(st), S = seats(st), barb = cityCount(st), by = st.players.map((_, p) => strength(st, p)), def = E.sum(by), win = def >= barb;
    const last = D.last = { barb, def, by, win, hero: -1, tied: [], lost: [] };
    D.ship = 0; D.attacks++; D.kn.forEach(k => { k.on = 0; });
    if (win) {
      const top = Math.max(...S.map(p => by[p])), best = top > 0 ? S.filter(p => by[p] === top) : [];
      if (best.length === 1) { last.hero = best[0]; D.def[best[0]]++; } else last.tied = turnOrder(st).filter(p => best.includes(p));
    }
    E.log(st, { k: 'ck.attack', barb, def, by: by.slice(), win, hero: last.hero, tied: last.tied.slice() });
    if (win) { if (last.tied.length) E.ask(st, 'ck.reward', { queue: last.tied.slice() }); return; }
    const can = S.filter(p => plainCities(st, p).length), low = Math.min(...can.map(p => by[p])), left = {};
    for (const p of can) if (by[p] === low) { const c = plainCities(st, p); if (c.length === 1) fall(st, p, c[0]); else left[p] = 1; }
    if (Object.keys(left).length) E.ask(st, 'ck.pillage', { left });
  }
  function outlook(st) { // what an attack would do now
    const S = seats(st), by = st.players.map((_, p) => strength(st, p)), barb = cityCount(st), def = E.sum(by), lose = def < barb;
    const can = S.filter(p => plainCities(st, p).length), low = Math.min(...can.map(p => by[p])), top = Math.max(...S.map(p => by[p]));
    return { by, barb, def, lose, hit: lose ? can.filter(p => by[p] === low) : [], best: !lose && top > 0 ? S.filter(p => by[p] === top) : [] };
  }
  // the event die has fallen: k < 0 = the ship, else the track that may draw. Also used by In-person play (js/tracker-ck.js)
  function event(st, red, k) {
    const D = X(st); D.ev = { f: k < 0 ? 'ship' : k, red };
    E.log(st, { k: 'ck.event', p: st.turn, f: D.ev.f, red, ship: k < 0 ? D.ship + 1 : D.ship });
    if (k < 0) { if (++D.ship >= STEPS) attack(st); } else for (const p of turnOrder(st)) { const l = D.lvl[p][k]; if (l > 0 && red <= l + 1) draw(st, p, k); }
  }
  const turnOrder = st => { const S = seats(st), i = S.indexOf(st.turn); return i < 0 ? S : S.slice(i).concat(S.slice(0, i)); };

  // ------------------------------------------------------------ giving cards
  const shift = (st, from, to, cards) => cards.forEach((c, r) => { st.players[from].res[r] -= c; st.players[to].res[r] += c; });
  const isHand = (st, a) => Array.isArray(a) && a.length === st.bank.length && a.every(x => Number.isInteger(x) && x >= 0);
  // examples of giving c cards out of a hand (all of them when c is 1 or 2)
  function giveLists(st, res, c) {
    const out = [];
    if (c <= 2) { for (let a = 0; a < res.length; a++) for (let b = c === 2 ? a : 0; b < (c === 2 ? res.length : 1); b++) { const x = zeros(st); x[a]++; if (c === 2) x[b]++; if (E.canPay(res, x)) out.push(x); } return out; }
    const h = res.slice(), x = zeros(st); for (let k = c; k > 0; k--) { const r = h.indexOf(Math.max(...h)); h[r]--; x[r]++; } out.push(x);
    const y = zeros(st); let left = c; for (let r = 0; r < res.length; r++) { y[r] = Math.min(left, res[r]); left -= y[r]; }
    if (String(y) !== String(x)) out.push(y);
    return out;
  }
  function passOn(st, p, why, to, cards) { // p's cards go to the bank or to a player
    if (to < 0) { cards.forEach((c, r) => { if (c) E.take(st, p, r, c); }); } else shift(st, p, to, cards);
    E.log(st, { k: 'ck.give', p, to, c: E.sum(cards), why });
    note(st, p, { k: 'gave', to, cards: cards.slice() }); if (to >= 0) note(st, to, { k: 'got', from: p, cards: cards.slice() });
  }
  function askPay(st, why, to, due) { // due = { seat: count }; whoever must give everything is not asked
    const left = {};
    for (const q of Object.keys(due).map(Number)) { if (due[q] >= hand(st, q)) passOn(st, q, why, to, st.players[q].res.slice()); else left[q] = due[q]; }
    if (Object.keys(left).length) E.ask(st, 'ck.pay', { why, left, to });
  }
  function finishOffer(st, p, q, r) { // Commercial Harbor: q takes commodity r out of its hand for p's face-down card
    const D = X(st), x = D.esc.r, a = zeros(st), b = zeros(st); a[x] = 1; b[r] = 1; D.esc = null;
    shift(st, p, q, a); shift(st, q, p, b);
    E.log(st, { k: 'ck.swap', p, to: q, ok: 1 }); note(st, p, { k: 'swap', gave: x, got: r }); note(st, q, { k: 'swap', gave: r, got: x });
  }

  // an open road: at one of its corners its owner has nothing else
  function openRoad(st, e) {
    const q = st.eOwner[e], g = E.geo(st); if (q < 0) return false;
    return g.E[e].v.some(v => st.vOwner[v] !== q && !((knightAt(st, v) || {}).p === q) && !g.V[v].edges.some(f => f !== e && st.eOwner[f] === q));
  }
  const tilesBeside = (st, p) => [...new Set([].concat(...buildings(st, p).map(v => E.geo(st).V[v].hexes)))].sort((a, b) => a - b);
  const canRoad = (st, p) => E.left(st, p, 'road') > 0 && E.legalRoads(st, p).length > 0;
  const freeShips = (st, p) => (SEA(st) && E.left(st, p, 'sea.ship') > 0 ? sea().shipEdges(st, p) : []);
  const canLay = (st, p, only) => (only !== 'ship' && canRoad(st, p)) || (only !== 'road' && freeShips(st, p).length > 0); // a road or, with Islands, a ship
  const postSpots = (st, p, s) => { const L = []; for (let l = s; l >= 1; l--) if (E.left(st, p, 'ck.knight' + l) > 0) recruitSpots(st, p).forEach(v => L.push({ v, s: l })); return L; };
  function afterTreason(st, p, k) { // the knight is gone; may p put one in its place?
    lift(st, k); E.log(st, { k: 'ck.desert', p: k.p, v: k.v, s: k.s });
    if (postSpots(st, p, k.s).length) E.ask(st, 'ck.post', { s: k.s, on: k.on }); else E.updateLongest(st);
  }

  // ------------------------------------------------------------ the cards: list = every way to play it now, no = why not, play = what it does
  const one = ok => (ok ? [{}] : []);
  function harvest(res, name) {
    const n = (st, p) => tilesBeside(st, p).filter(h => st.hexRes[h] === res).length;
    return { list: (st, p) => one(n(st, p) > 0 && st.bank[res] > 0), no: 'You have no building at ' + name + ', or the bank is out', play(st, p) { const got = E.give(st, p, res, 2 * n(st, p)); E.log(st, { k: 'ck.gain', p, r: res, c: got }); } };
  }
  const CARDS = {
    crane: { list: (st, p) => improveList(st, p, 1), no: 'No improvement you can pay for', play: (st, p, a) => improve(st, p, a.k, a.v, 1) },
    engineering: { list: (st, p) => wallSpots(st, p).map(v => ({ v })), no: 'No city for a wall', play: (st, p, a) => putWall(st, p, a.v, true) },
    invention: {
      list(st) { const H = st.hexNum.map((_, h) => h).filter(h => !FIXED.includes(st.hexNum[h])), out = []; H.forEach((h, i) => H.slice(i + 1).forEach(h2 => { if (st.hexNum[h] !== st.hexNum[h2]) out.push({ h, h2 }); })); return out; },
      no: 'Pick two different numbers, not 2, 6, 8 or 12', play(st, p, a) { const x = st.hexNum[a.h]; st.hexNum[a.h] = st.hexNum[a.h2]; st.hexNum[a.h2] = x; },
    },
    irrigation: harvest(3, 'a wheat field'),
    mining: harvest(4, 'a mountain'),
    medicine: {
      list: (st, p) => (E.left(st, p, 'city') > 0 && E.canPay(st.players[p].res, MEDICINE) ? corners(st, p, 1).filter(v => E.cityOk(st, p, v)).map(v => ({ v })) : []), no: 'Needs a settlement, 2 ore and 1 wheat',
      play(st, p, a) { E.take(st, p, 3, 1); E.take(st, p, 4, 2); E.spend(st, p, 3); st.vLevel[a.v] = 2; E.log(st, { k: 'city', p, v: a.v }); E.built(st, p, 'city', a.v); },
    },
    roads: { list: (st, p) => one(canLay(st, p)), no: 'No place for a road', play(st, p) { E.ask(st, 'ck.roads', { left: Math.min(2, E.left(st, p, 'road') + (SEA(st) ? E.left(st, p, 'sea.ship') : 0)), why: 'roads' }); } },
    smithing: {
      list(st, p) {
        const out = [];
        for (const k of knightsOf(st, p)) if (!promoteWhy(st, p, k)) {
          out.push({ v: k.v, v2: -1 }); k.s++; k.up = 1; // the second one with the first already done
          for (const j of knightsOf(st, p)) if (j !== k && !promoteWhy(st, p, j)) out.push({ v: k.v, v2: j.v });
          k.s--; k.up = 0;
        }
        return out;
      },
      no: 'No knight can be promoted', play(st, p, a) { [a.v, a.v2].forEach(v => { if (v >= 0) { const k = knightAt(st, v); k.s++; k.up = 1; E.log(st, { k: 'ck.promote', p, v, s: k.s, free: 1 }); } }); },
    },

    harbor: { list: (st, p) => one(st.players[p].res.slice(0, 5).some(c => c > 0) && others(st, p).some(q => hand(st, q) > 0)), no: 'You need a resource, and somebody with cards', play(st, p) { others(st, p).forEach(q => { X(st).harbor[q]++; }); } },
    guild: {
      list: (st, p) => others(st, p).filter(q => E.publicVP(st, q) > E.publicVP(st, p) && hand(st, q) > 0).map(to => ({ to })), no: 'Nobody with more points has cards',
      play(st, p, a) { const c = Math.min(2, hand(st, a.to)); if (c === hand(st, a.to)) passOn(st, a.to, 'guild', p, st.players[a.to].res.slice()); else E.ask(st, 'ck.guild', { to: a.to, count: c }); },
    },
    merchant: { list: (st, p) => tilesBeside(st, p).filter(h => E.isLand(st, h) && st.hexRes[h] !== E.TILE.GOLD && !(X(st).merch.p === p && X(st).merch.h === h)).map(h => ({ h })), no: 'Pick a tile next to one of your buildings', play(st, p, a) { X(st).merch = { p, h: a.h }; } },
    fleet: { list: st => st.bank.map((_, r) => r).filter(r => !X(st).fleet.includes(r)).map(r => ({ r })), no: 'That already trades 2:1', play(st, p, a) { X(st).fleet.push(a.r); } },
    monoRes: { list: () => [0, 1, 2, 3, 4].map(r => ({ r })), no: 'Pick a resource', play: (st, p, a) => mono(st, p, a.r, 2) },
    monoCom: { list: st => comms(st).map(r => ({ r })), no: 'Pick a commodity', play: (st, p, a) => mono(st, p, a.r, 1) },

    diplomacy: {
      list: st => st.eOwner.map((_, e) => e).filter(e => openRoad(st, e)).map(e => ({ e })).concat(SEA(st) ? SEA(st).ship.map((_, s) => s).filter(s => sea().loose(st, s)).map(s => ({ s })) : []), no: 'Only a road with an open end',
      play(st, p, a) { // with Islands an open ship too: your own one comes back as a ship, your own road as a road
        if (a.s !== undefined) { const q = SEA(st).ship[a.s]; sea().takeShip(st, a.s); E.log(st, { k: 'ck.unroad', p, q, e: a.s, ship: 1 }); if (q === p && canLay(st, p, 'ship')) E.ask(st, 'ck.roads', { left: 1, why: 'diplomacy', only: 'ship' }); else E.updateLongest(st); return; }
        const q = st.eOwner[a.e]; st.eOwner[a.e] = -1; E.log(st, { k: 'ck.unroad', p, q, e: a.e }); if (q === p && canRoad(st, p)) E.ask(st, 'ck.roads', Object.assign({ left: 1, why: 'diplomacy' }, SEA(st) ? { only: 'road' } : null)); else E.updateLongest(st);
      },
    },
    encourage: { list: (st, p) => one(knightsOf(st, p).some(k => !k.on)), no: 'All your knights are active', play(st, p) { knightsOf(st, p).forEach(k => { if (!k.on) { k.on = 1; k.rest = 1; } }); } },
    spy: { list: (st, p) => others(st, p).filter(q => nCards(st, q) > 0).map(to => ({ to })), no: 'They have no progress cards', play(st, p, a) { E.ask(st, 'ck.spy', { to: a.to }); } },
    intrigue: {
      list(st, p) { const g = E.geo(st); return X(st).kn.filter(k => k.p !== p && g.V[k.v].edges.some(e => st.eOwner[e] === p || (SEA(st) && SEA(st).ship[e] === p))).map(k => ({ v: k.v })); }, no: 'No knight of another player stands at your roads',
      play(st, p, a) { const k = knightAt(st, a.v); lift(st, k); flee(st, k, a.v); },
    },
    sabotage: { list: (st, p) => one(Object.keys(sabotaged(st, p)).length > 0), no: 'Nobody with as many points has 2 cards', play: (st, p) => askPay(st, 'sabotage', -1, sabotaged(st, p)) },
    tax: {
      list: (st, p) => (X(st).attacks ? E.robberHexes(st, p).map(h => ({ h })) : []), no: 'The robber is still asleep',
      play(st, p, a) { const V = E.victims(st, p, a.h); (V.length ? V : [-1]).forEach(q => { const r = E.robberTake(st, p, a.h, q); if (q >= 0) { note(st, p, { k: 'stole', from: q, r }); note(st, q, { k: 'lost', to: p, r }); } }); },
    },
    treason: {
      list: (st, p) => others(st, p).filter(q => knightsOf(st, q).length).map(to => ({ to })), no: 'They have no knight',
      play(st, p, a) { const K = knightsOf(st, a.to); if (K.length === 1) afterTreason(st, p, K[0]); else E.ask(st, 'ck.desert', { p: a.to }); },
    },
    wedding: { list: (st, p) => one(Object.keys(guests(st, p)).length > 0), no: 'Nobody with more points has cards', play: (st, p) => askPay(st, 'wedding', p, guests(st, p)) },
  };
  function mono(st, p, r, max) {
    let c = 0; const S = E.stat(st, p);
    others(st, p).forEach(q => { const k = Math.min(max, st.players[q].res[r]); if (!k) return; const a = zeros(st); a[r] = k; shift(st, q, p, a); c += k; if (S) E.stat(st, q).monoLost += k; });
    if (S) S.monoGot += c;
    E.log(st, { k: 'ck.mono', p, r, c });
  }
  function sabotaged(st, p) { const o = {}, me = E.publicVP(st, p); others(st, p).forEach(q => { const c = Math.floor(hand(st, q) / 2); if (E.publicVP(st, q) >= me && c) o[q] = c; }); return o; }
  function guests(st, p) { const o = {}, me = E.publicVP(st, p); others(st, p).forEach(q => { const c = Math.min(2, hand(st, q)); if (E.publicVP(st, q) > me && c) o[q] = c; }); return o; }

  // ------------------------------------------------------------ moves
  // every move is one of its list; a refused one says why
  const same = (l, a) => Object.keys(l).every(k => l[k] === a[k]);
  const move = o => ({ in: o.in, undo: o.undo, free: true, list: o.list, apply(st, p, a) { const l = o.list(st, p, a).find(m => same(m, a)); if (!l) E.fail(o.why(st, p, a) || 'You can\'t do that now'); o.apply(st, p, l); } });
  const BUILD = ['main', 'build'];
  const mine = (st, p, v) => { const k = knightAt(st, v); return k && k.p === p ? k : null; };
  const poor = (st, p, what, text) => (E.affords(st, p, what) ? null : text);
  const tired = (st, p, v) => { const k = mine(st, p, v); return !k ? 'Pick one of your knights' : ready(k) ? null : 'Wake the knight on an earlier turn'; };
  function robberChase(st, p) {
    if (!X(st).attacks || st.robber < 0) return []; const K = knightsOf(st, p).filter(k => ready(k) && E.geo(st).V[k.v].hexes.includes(st.robber)); if (!K.length) return [];
    const T = [].concat(...E.robberHexes(st, p).map(h => { const V = E.victims(st, p, h); return (V.length ? V : [-1]).map(from => ({ h, from })); }));
    return [].concat(...K.map(k => T.map(t => ({ v: k.v, h: t.h, from: t.from }))));
  }
  function pirateChase(st, p) { // Islands: a knight at the pirate's tile
    const at = SEA(st).pirate; if (!X(st).attacks || !(at >= 0)) return []; const K = knightsOf(st, p).filter(k => ready(k) && E.geo(st).V[k.v].hexes.includes(at)); if (!K.length) return [];
    const T = sea().pirateMoves(st, p); return [].concat(...K.map(k => T.map(t => ({ v: k.v, h: t.h, from: t.from, pirate: 1 }))));
  }
  const moves = {
    alchemy: move({
      in: ['roll'], list(st, p) { const out = []; if (!X(st).force && cardsOf(st, p).includes('alchemy')) for (let y = 1; y <= 6; y++) for (let r = 1; r <= 6; r++) out.push({ y, r }); return out; },
      why: (st, p) => (X(st).force ? 'The dice are already set' : cardsOf(st, p).includes('alchemy') ? 'Pick 1 to 6 for both dice' : 'You don\'t have that card'),
      apply(st, p, a) { putBack(st, p, 'alchemy'); X(st).force = [a.y, a.r]; E.log(st, { k: 'ck.play', p, card: 'alchemy', y: a.y, r: a.r }); },
    }),
    improve: move({ in: BUILD, undo: true, list: (st, p) => improveList(st, p, 0), why: (st, p, a) => improveWhy(st, p, a.k, 0) || 'Pick a city for the metropolis', apply: (st, p, a) => improve(st, p, a.k, a.v, 0) }),
    wall: move({
      in: BUILD, undo: true, list: (st, p) => (E.affords(st, p, 'ck.wall') ? wallSpots(st, p).map(v => ({ v })) : []),
      why: (st, p, a) => (st.vOwner[a.v] !== p || st.vLevel[a.v] !== 2 ? 'Walls go under your cities' : X(st).walls.includes(a.v) ? 'This city has a wall' : E.left(st, p, 'ck.wall') < 1 ? 'No walls left' : 'Need 2 brick'),
      apply(st, p, a) { E.payFor(st, p, 'ck.wall'); putWall(st, p, a.v); },
    }),
    recruit: move({
      in: BUILD, undo: true, list: (st, p) => (E.left(st, p, 'ck.knight1') > 0 && E.affords(st, p, 'ck.recruit') ? recruitSpots(st, p).map(v => ({ v })) : []),
      why: (st, p, a) => (E.left(st, p, 'ck.knight1') < 1 ? 'No basic knights left: promote one' : poor(st, p, 'ck.recruit', 'Need sheep + ore') || 'Knights stand on an empty corner at your road'),
      apply(st, p, a) { E.payFor(st, p, 'ck.recruit'); X(st).kn.push({ p, v: a.v, s: 1, on: 0, rest: 0, up: 0 }); E.log(st, { k: 'ck.recruit', p, v: a.v }); E.updateLongest(st); },
    }),
    activate: move({
      in: BUILD, undo: true, list: (st, p) => (E.affords(st, p, 'ck.activate') ? knightsOf(st, p).filter(k => !k.on).map(k => ({ v: k.v })) : []),
      why: (st, p, a) => (!mine(st, p, a.v) ? 'Pick one of your knights' : mine(st, p, a.v).on ? 'This knight is already active' : 'Need wheat'),
      apply(st, p, a) { E.payFor(st, p, 'ck.activate'); const k = knightAt(st, a.v); k.on = 1; k.rest = 1; E.log(st, { k: 'ck.activate', p, v: a.v }); },
    }),
    promote: move({
      in: BUILD, undo: true, list: (st, p) => (E.affords(st, p, 'ck.promote') ? knightsOf(st, p).filter(k => !promoteWhy(st, p, k)).map(k => ({ v: k.v })) : []),
      why: (st, p, a) => promoteWhy(st, p, knightAt(st, a.v)) || 'Need sheep + ore',
      apply(st, p, a) { E.payFor(st, p, 'ck.promote'); const k = knightAt(st, a.v); k.s++; k.up = 1; E.log(st, { k: 'ck.promote', p, v: a.v, s: k.s }); },
    }),
    move: move({
      undo: true, list: (st, p) => [].concat(...knightsOf(st, p).filter(ready).map(k => reach(st, p, k.v).to.map(to => ({ v: k.v, to })))),
      why: (st, p, a) => tired(st, p, a.v) || 'No road of yours leads there',
      apply(st, p, a) { const k = knightAt(st, a.v); k.v = a.to; k.on = 0; E.log(st, { k: 'ck.move', p, v: a.v, to: a.to, s: k.s }); E.updateLongest(st); },
    }),
    displace: move({
      list: (st, p) => [].concat(...knightsOf(st, p).filter(ready).map(k => reach(st, p, k.v).foes.filter(f => f.s < k.s).map(f => ({ v: k.v, to: f.v })))),
      why: (st, p, a) => tired(st, p, a.v) || (reach(st, p, a.v).foes.some(f => f.v === a.to) ? 'Only a weaker knight can be pushed away' : 'No road of yours leads there'),
      apply(st, p, a) { const k = knightAt(st, a.v), f = knightAt(st, a.to); lift(st, f); k.v = a.to; k.on = 0; E.log(st, { k: 'ck.displace', p, v: a.v, to: a.to, q: f.p, s: k.s }); flee(st, f, a.to); },
    }),
    chase: move({
      list: (st, p) => { const L = robberChase(st, p); return SEA(st) ? L.concat(pirateChase(st, p)) : L; },
      why(st, p, a) {
        const P = a.pirate && SEA(st); if (!X(st).attacks) return `The ${P ? 'pirate' : 'robber'} is still asleep`; const t = tired(st, p, a.v); if (t) return t;
        if (P) return !(P.pirate >= 0 && E.geo(st).V[a.v].hexes.includes(P.pirate)) ? 'This knight is not next to the pirate' : sea().pirateHexes(st, p).includes(a.h) ? 'Pick who to rob' : 'Move the pirate to another sea tile';
        return !E.geo(st).V[a.v].hexes.includes(st.robber) ? 'This knight is not next to the robber' : E.robberHexes(st, p).includes(a.h) ? 'Pick who to rob' : 'Move the robber to another tile';
      },
      apply(st, p, a) { knightAt(st, a.v).on = 0; E.log(st, Object.assign({ k: 'ck.chase', p, v: a.v }, a.pirate ? { pirate: 1 } : null)); if (a.pirate) sea().movePirate(st, p, a); else E.robberTake(st, p, a.h, a.from); },
    }),
    play: move({
      list(st, p, a) { const ids = a ? [a.card] : [...new Set(cardsOf(st, p))]; return [].concat(...ids.filter(id => CARDS[id] && cardsOf(st, p).includes(id)).map(card => CARDS[card].list(st, p).map(x => Object.assign({ card }, x)))); },
      why: (st, p, a) => (!cardsOf(st, p).includes(a.card) ? 'You don\'t have that card' : a.card === 'alchemy' ? 'Play it before you roll' : CARDS[a.card].no),
      apply(st, p, a) { putBack(st, p, a.card); E.log(st, Object.assign({}, a, { k: 'ck.play', p }, a.k === undefined ? null : { track: a.k })); CARDS[a.card].play(st, p, a); },
    }),
    offer: move({ // Commercial Harbor
      list: (st, p) => [].concat(...others(st, p).filter(q => X(st).harbor[q] > 0 && hand(st, q) > 0).map(to => [0, 1, 2, 3, 4].filter(r => st.players[p].res[r] > 0).map(r => ({ to, r })))),
      why: (st, p, a) => (!(X(st).harbor[a.to] > 0) ? 'You already made that offer' : hand(st, a.to) ? 'You don\'t have those' : 'They have no cards'),
      apply(st, p, a) {
        const D = X(st), C = comms(st).filter(r => st.players[a.to].res[r] > 0); D.harbor[a.to]--;
        if (!C.length) { E.log(st, { k: 'ck.swap', p, to: a.to, ok: 0 }); return; }
        D.esc = { r: a.r }; // it stays in p's hand until the answer; nobody but `to` can act before that
        if (C.length === 1) finishOffer(st, p, a.to, C[0]); else E.ask(st, 'ck.pay', { why: 'harbor', left: { [a.to]: 1 }, to: p });
      },
    }),
  };

  // ------------------------------------------------------------ phases
  const leftWho = (st, d) => Object.keys(d.left).map(Number).sort((a, b) => a - b);
  function tick(st, p, d) { if (--d.left[p] <= 0) delete d.left[p]; if (!Object.keys(d.left).length) E.done(st); }
  const ids = L => [...new Set(L)].sort().map(i => ({ i }));
  const phases = {
    pillage: { who: leftWho, list: (st, p) => plainCities(st, p).map(v => ({ v })), apply(st, p, a, d) { fall(st, p, a.v); tick(st, p, d); } },
    reward: {
      who: (st, d) => d.queue.slice(0, 1), list: st => [0, 1, 2].filter(k => len(X(st).decks[k]) > 0).map(k => ({ k })),
      apply(st, p, a, d) { draw(st, p, a.k); d.queue.shift(); if (!d.queue.length) { E.done(st); askToss(st, others(st, st.turn)); } },
    },
    toss: { who: leftWho, list: (st, p) => ids(cardsOf(st, p)), apply(st, p, a, d) { putBack(st, p, a.i); E.log(st, { k: 'ck.toss', p, deck: DECK[a.i] }); note(st, p, { k: 'toss', card: a.i }); tick(st, p, d); } },
    aqua: {
      who: leftWho, list: st => [0, 1, 2, 3, 4].filter(r => st.bank[r] > 0).concat([-1]).map(r => ({ r })),
      apply(st, p, a, d) { if (a.r >= 0) { E.give(st, p, a.r, 1); E.log(st, { k: 'ck.gain', p, r: a.r, c: 1, why: 'aqua' }); } tick(st, p, d); },
    },
    flee: { who: (st, d) => [d.p], list: (st, p, d) => reach(st, d.p, d.from).to.map(to => ({ to })), apply(st, p, a, d) { E.done(st); settleIn(st, p, d.kn, d.from, a.to); } },
    pay: {
      free: true, who: leftWho,
      list(st, p, d) { const R = st.players[p].res; return (d.why === 'harbor' ? giveLists(st, R.map((c, r) => (r < 5 ? 0 : c)), 1) : giveLists(st, R, d.left[p])).map(cards => ({ cards })); },
      apply(st, p, a, d) {
        if (!isHand(st, a.cards) || E.sum(a.cards) !== d.left[p]) E.fail('Give exactly ' + d.left[p]);
        if (!E.canPay(st.players[p].res, a.cards)) E.fail('You don\'t have those');
        if (d.why === 'harbor') { const r = a.cards.indexOf(1); if (!comms(st).includes(r)) E.fail('Give a commodity'); finishOffer(st, d.to, p, r); } else passOn(st, p, d.why, d.to, a.cards);
        d.left[p] = 1; tick(st, p, d);
      },
    },
    guild: {
      free: true, list(st, p, d) { const R = st.players[d.to].res, me = X(st).me; return giveLists(st, Array.isArray(R) ? R : (me && me.peek && me.peek.res) || zeros(st), d.count).map(cards => ({ cards })); },
      apply(st, p, a, d) {
        if (!isHand(st, a.cards) || E.sum(a.cards) !== d.count) E.fail('Take exactly ' + d.count);
        if (!E.canPay(st.players[d.to].res, a.cards)) E.fail('They don\'t have those');
        E.done(st); passOn(st, d.to, 'guild', p, a.cards);
      },
    },
    spy: {
      list(st, p, d) { const h = X(st).hand[d.to], me = X(st).me; return ids(Array.isArray(h) ? h : (me && me.peek && me.peek.cards) || []).concat([{ i: '' }]); },
      apply(st, p, a, d) {
        const D = X(st); E.done(st); E.log(st, { k: 'ck.spy', p, to: d.to, c: a.i ? 1 : 0 }); if (!a.i) return;
        D.hand[d.to].splice(D.hand[d.to].indexOf(a.i), 1); D.hand[p].push(a.i); note(st, p, { k: 'took', from: d.to, card: a.i }); note(st, d.to, { k: 'taken', to: p, card: a.i });
      },
    },
    desert: { who: (st, d) => [d.p], list: (st, p) => knightsOf(st, p).map(k => ({ v: k.v })), apply(st, p, a) { E.done(st); afterTreason(st, st.turn, knightAt(st, a.v)); } },
    post: {
      list: (st, p, d) => postSpots(st, p, d.s).concat([{ v: -1, s: 0 }]),
      apply(st, p, a, d) { if (a.v >= 0) { X(st).kn.push({ p, v: a.v, s: a.s, on: d.on, rest: 0, up: 0 }); E.log(st, { k: 'ck.post', p, v: a.v, s: a.s }); } E.updateLongest(st); E.done(st); },
    },
    roads: { // data: { left, why, only: 'road' | 'ship' when it can't be the other }. { e } = a road there, { s } = a ship there
      list: (st, p, d) => (E.left(st, p, 'road') > 0 && d.only !== 'ship' ? E.legalRoads(st, p) : []).concat([-1]).map(e => ({ e })).concat(d.only === 'road' ? [] : freeShips(st, p).map(s => ({ s }))),
      apply(st, p, a, d) {
        if (a.s !== undefined) { d.left--; sea().freeShip(st, p, a.s); if (d.left < 1 || !canLay(st, p, d.only)) E.done(st); return; }
        if (a.e >= 0) { st.eOwner[a.e] = p; d.left--; E.log(st, { k: 'road', p, e: a.e, free: 1 }); E.built(st, p, 'road', a.e); }
        E.updateLongest(st); if (a.e < 0 || d.left < 1 || !canLay(st, p, d.only)) E.done(st);
      },
    },
  };

  // ------------------------------------------------------------ events and questions
  const on = {
    placed(st, p, v) { if (buildings(st, p).length === 2) st.vLevel[v] = 2; }, // the second one is a city; its cards were paid as for a town
    turnStart(st) { X(st).kn.forEach(k => { k.rest = 0; k.up = 0; }); },
    rolled(st, t, d) {
      const f = E.die(st); X(st).force = null; event(st, d[1], f - 4);
      askToss(st, others(st, st.turn));
      E.checkWin(st); // a defender point or a point card may be the last one
    },
    produced(st, t, got) { const left = {}; if (st.bank.slice(0, 5).some(c => c > 0)) seats(st).forEach(p => { if (X(st).lvl[p][SCI] >= 3 && !E.sum(got[p]) && !(SEA(st) && SEA(st).goldN[p])) left[p] = 1; }); if (Object.keys(left).length) E.ask(st, 'ck.aqua', { left }); },
    built(st, p, what, at) { if (what === 'city') X(st).side = X(st).side.filter(v => v !== at); },
    turnEnd(st, p) { const D = X(st); D.fleet = []; D.harbor = D.harbor.map(() => 0); askToss(st, [p]); },
  };
  const wrap = {
    deck: () => [],
    dice: (next, st) => (X(st).force ? X(st).force.slice() : next()),
    fair: (next, st) => !X(st).force && next(),
    yields(next, st, h, v) { const y = next(), r = st.hexRes[h]; if (st.vLevel[v] === 2 && OUT[r]) { y[r]--; y[kind(st, OUT[r])]++; } return y; },
    handLimit: (next, st, p) => next() + 2 * wallsOf(st, p),
    robberOn: (next, st) => X(st).attacks > 0 && next(),
    free: (next, st, v) => !knightAt(st, v) && next(),
    pass(next, st, p, v) { const k = knightAt(st, v); return !(k && k.p !== p) && next(); },
    limit: (next, st, p, what) => next() + (what === 'settle' ? X(st).side.filter(v => st.vOwner[v] === p).length : 0),
    city(next, st, p, v) { const S = X(st).side.filter(u => st.vOwner[u] === p); return next() && (!S.length || S.includes(v)); }, // a fallen city is rebuilt first
    rate(next, st, p, r) {
      const D = X(st), two = (D.merch.p === p && st.hexRes[D.merch.h] === r) || (st.turn === p && D.fleet.includes(r)) || (r >= 5 && D.lvl[p][TRADE] >= 3 && comms(st).includes(r));
      return two ? Math.min(2, next()) : next();
    },
  };
  const knightPiece = s => ({ limit: 2, used: (st, p) => knightsOf(st, p).filter(k => k.s === s).length });

  const T = { SCI, TRADE, POL, KEEP, STEPS, PAYS, COUNT, DECK, POINT, MEDICINE, CARDS, cardsOf, nCards, metroAt, plainCities, wallsOf, winsMetro, improveWhy, levelCost, wallSpots, knightAt, knightsOf, strength, cityCount,
    recruitSpots, reach, promoteWhy, ready, openRoad, tilesBeside, turnOrder, comms, seats, others, hand, corners, buildings, sabotaged, guests, postSpots, event, outlook };
  E.X.add('ck', {
    tools: T,
    kinds: [{ id: 'cloth', bank: 12, bankBig: 18 }, { id: 'coin', bank: 12, bankBig: 18 }, { id: 'paper', bank: 12, bankBig: 18 }],
    costs: { wall: [0, 2, 0, 0, 0], recruit: [0, 0, 1, 0, 1], promote: [0, 0, 1, 0, 1], activate: [0, 0, 0, 1, 0] },
    pieces: { wall: { limit: 3, used: wallsOf }, knight1: knightPiece(1), knight2: knightPiece(2), knight3: knightPiece(3) },
    init(st) {
      const each = f => st.players.map(f);
      return {
        ship: 0, attacks: 0, ev: null, last: null, lvl: each(() => [0, 0, 0]), metro: [null, null, null], walls: [], side: [], kn: [], def: each(() => 0), pts: each(() => []),
        decks: COUNT.map(D => E.shuffle(st, [].concat(...Object.keys(D).map(id => Array(D[id]).fill(id))))), hand: each(() => []), merch: { p: -1, h: -1 }, fleet: [], harbor: each(() => 0), force: null, esc: null, notes: each(() => []),
      };
    },
    points(st, p) {
      const D = X(st);
      return [['Metropolises', 2 * D.metro.filter(m => m && m.p === p).length], ['Defender of the island', D.def[p]], ['Market stall', D.merch.p === p ? 1 : 0], ['Point cards', D.pts[p].length]].filter(r => r[1]);
    },
    hide(g, st) { if (st.phase === 'over') return; const D = g.x.ck; D.hand = D.hand.map(len); D.decks = D.decks.map(len); delete D.notes; delete D.esc; },
    mine(st, seat) {
      const D = X(st), me = { seat, hand: D.hand[seat].slice().sort(), notes: D.notes[seat] }, d = E.phaseData(st);
      if (seat === st.turn && st.phase === 'ck.guild') me.peek = { p: d.to, res: st.players[d.to].res.slice() };
      if (seat === st.turn && st.phase === 'ck.spy') me.peek = { p: d.to, cards: D.hand[d.to].slice().sort() };
      if (seat === st.turn && D.esc) me.esc = D.esc;
      return me;
    },
    moves, phases, on, wrap,
  });
  if (node) module.exports = T;
})(typeof window !== 'undefined' ? window : globalThis);
