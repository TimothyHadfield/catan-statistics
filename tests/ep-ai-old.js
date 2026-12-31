// FROZEN 2026-12-29 (commit f012b7e): the first Explorers computer, the opponent of tools/x/ck-arena.cjs --x ep and the
// yardstick for Easy and Medium (tests/x-ep-ai.test.js). Never change it. It registers nothing: call choose() yourself.
// Explorers: the computer player (Easy, Medium, Hard).
// It reads the open table and its own hand only: never st.x.ep.secret, never what is in another hand (only how many cards).
// Every call looks at the table afresh: first what is worth buying ("wants"), then for each ship the best place to go
// ("goals": a value at an edge, less for every turn of sailing). One point is worth about PT.
(function (root) {
  'use strict';
  const node = typeof module !== 'undefined' && module.exports;
  const E = node ? require('../js/engine.js') : root.CatanEngine;
  const R = node ? require('../js/x/ep.js') : E.X.mods.ep.api;
  const { pips, sum } = E, PT = 8;
  // what things are worth: Easy and Medium use BASE, Hard its tuned values
  const BASE = { EXPL: 4.2, LOADED: 6.6, SHIP1: 5.6, SHIP2: 3.8, SETL: 7.6, PORT: 1, FAR: 1.5, SOON: 0.42, SAVE: 2, WORTH: 0.22, CREW: 1, OFFERS: 2, HOME: 3.4, ROAD: 0.72, YES: 0.2, RAID: 0.85, FISH: 0.8, SPICE: 0.75, LEAD: 1 };
  const HARD = Object.assign({}, BASE, { SHIP1: 7, SHIP2: 6, ROAD: 0.6 });  const X = st => st.x.ep;
  const legalOf = (st, p, name) => E.X.mods.ep.moves[name].list(st, p).map(a => Object.assign({}, a, { t: 'ep.' + name }));

  // ------------------------------------------------------------ what the table looks like from seat p
  function look(st, p) {
    const D = X(st), t = R.tab(st), g = t.g, nE = g.E.length;
    const C = { K: st.players[p].level === 'hard' ? HARD : BASE, D, t, g, p, lvl: st.players[p].level || 'medium', hand: st.players[p].res, gold: D.gold[p], ports: R.portsOf(st, p), ships: D.ships.filter(s => s.p === p), towns: [], left: D.left[0] + D.left[1] };
    C.sea = new Uint8Array(nE); C.dark = new Uint8Array(nE); C.hot = new Uint8Array(nE); C.crowd = new Uint8Array(nE);
    for (let e = 0; e < nE; e++) { C.sea[e] = E.seaEdge(st, e) ? 1 : 0; for (const h of t.touch[e]) if (st.hexRes[h] === E.TILE.HIDDEN) C.dark[e] = 1; }
    if (D.pirate.p >= 0 && D.pirate.p !== p) for (const e of t.round[D.pirate.h]) C.hot[e] = 1;
    for (const s of D.ships) C.crowd[s.e]++;
    st.vOwner.forEach((o, v) => { if (o === p && st.vLevel[v] === 1) C.towns.push(v); });
    const have = [0, 0, 0, 0, 0]; st.vOwner.forEach((o, v) => { if (o === p) for (const h of g.V[v].hexes) if (st.hexRes[h] >= 0) have[st.hexRes[h]] += pips(st.hexNum[h]); });
    C.have = have; C.weight = [1.05, 1, 1.15, 1, 1.1].map((x, r) => x * (have[r] === 0 ? 1.6 : have[r] < 4 ? 1.25 : 1));
    C.afloat = C.ships.filter(s => s.hold[0] === 'settler').length + C.ports.filter(v => R.dockAt(st, v)[0] === 'settler').length;
    C.spots = E.settlesLeft(st, p) > 0 ? landings(st, C) : [];
    C.crewsOut = sum(C.ships.map(s => s.hold.filter(c => c === 'crew').length)) + sum(C.ports.map(v => R.dockAt(st, v).filter(c => c === 'crew').length));
    C.villages = Object.keys(D.village).map(Number).filter(h => !D.village[h].crew[p]);
    C.lairs = Object.keys(D.lairs).map(Number).filter(h => !D.lairs[h].taken && sum(D.lairs[h].crew) < 3);
    C.jobs = C.villages.length + sum(C.lairs.map(h => 3 - sum(D.lairs[h].crew)));
    return C;
  }
  function worth(st, C, v) { // what a town on v brings in, in "points of value"
    let s = 0; for (const h of C.g.V[v].hexes) { const r = st.hexRes[h]; s += r >= 0 ? pips(st.hexNum[h]) * C.weight[r] : r === R.FIELD ? pips(st.hexNum[h]) * 1.1 : 0; }
    return s * C.K.WORTH;
  }
  function landings(st, C) { // corners a settler could go ashore on right now
    const out = [];
    C.g.V.forEach((V, v) => { if (V.edges.some(e => C.sea[e]) && E.farEnough(st, v) && !R.shutAt(st, C.p, V.hexes)) out.push({ v, q: worth(st, C, v) + (V.hexes.some(h => C.D.region[h] >= 0) ? 0.6 : 0) }); });
    return out;
  }
  // points that n more steps on a track bring, with the lead and a little for getting closer to the next one
  function steps(C, st, key, n) {
    const T = C.D.track[key]; if (!T) return 0;
    const row = R.TRACK[key], a = T.pos[C.p], b = Math.min(row.length - 1, a + n); if (b === a) return 0;
    const lead = R.leader(st, key); let s = row[b] - row[a] + 0.3 * (b - a);
    if (lead !== C.p) { const top = lead < 0 ? 0 : T.pos[lead]; if (b > top) s += (lead < 0 ? 1 : 1.35) * C.K.LEAD; else if (b === top) s += 0.25; }
    return s;
  }

  // ------------------------------------------------------------ sailing: distances over water from a ship
  // Edges next to unexplored tiles are ends (the ship stops there). Without gold the pirate's edges are closed.
  function sail(st, C, s, free) {
    const n = C.g.E.length, dist = new Int16Array(n).fill(-1), via = new Int16Array(n).fill(-1), q = [s.e]; dist[s.e] = 0;
    const closed = e => C.hot[e] && !free;
    if (closed(s.e)) return { dist, via };
    for (let i = 0; i < q.length; i++) {
      const e = q[i]; if (i && C.dark[e]) continue;
      for (const f of C.t.next[e]) { if (dist[f] >= 0 || !C.sea[f] || closed(f)) continue; dist[f] = dist[e] + 1; via[f] = e; q.push(f); }
    }
    return { dist, via };
  }

  // the best thing this ship can do: { val, dist, act, step }
  function best(st, C, s) {
    const { D, g, t, p } = C, hold = s.hold, range = R.range(st, s), left = s.done ? 0 : Math.max(0, range - s.used);
    const free = s.toll || C.gold > 0, near = sail(st, C, s, s.toll), far = !s.toll && free && D.pirate.p >= 0 && D.pirate.p !== p ? sail(st, C, s, true) : near;
    let top = null;
    const at = (e, val, act) => {
      let from = near, d = near.dist[e], pay = 0;
      if (far !== near && far.dist[e] >= 0 && (d < 0 || far.dist[e] < d - 1)) { from = far; d = far.dist[e]; pay = 0.7; }
      if (d < 0 || (d > 0 && C.crowd[e] >= 2)) return;
      const turns = d <= left ? 0 : Math.ceil((d - left) / Math.max(4, range - (s.boost ? 2 : 0)));
      const score = val / (1 + C.K.SOON * turns) - 0.07 * d - pay;
      if (!top || score > top.score) top = { score, val, e, d, act, from, left };
    };
    const tile = (h, val, act) => { for (const e of t.edges[h]) if (C.sea[e]) at(e, val, act); };
    const corner = (v, val, act) => { for (const e of g.V[v].edges) if (C.sea[e]) at(e, val, act); };
    const has = c => hold.includes(c), crews = hold.filter(c => c === 'crew').length, room = hold.length === 0 || (hold.length === 1 && (has('crew') || has('spice')));
    if (C.left) { const val = has('settler') ? C.K.LOADED : has('fish') || has('spice') ? 0.8 : crews ? (C.jobs ? 1.5 : 4) : C.K.EXPL; for (let e = 0; e < C.sea.length; e++) if (C.dark[e] && C.sea[e] && e !== s.e) at(e, val, null); }
    if (has('settler')) for (const L of C.spots) corner(L.v, PT + L.q, { t: 'ep.land', s: s.id, v: L.v });
    if (has('fish') || has('spice')) { const z = hold.filter(c => c === 'spice').length, val = PT * (has('fish') ? steps(C, st, 'fish', 1) : steps(C, st, 'spice', z)); for (const v of D.docks) corner(v, Math.max(1, val), { t: 'ep.deliver', s: s.id }); }
    if (crews) {
      for (const h of C.villages) tile(h, PT * steps(C, st, 'spice', 1) * C.K.SPICE + 1.5, { t: 'ep.trade', s: s.id, h });
      for (const h of C.lairs) { const L = D.lairs[h].crew, k = Math.min(crews, 3 - sum(L)), ends = k + sum(L) === 3, lead = L[p] + k >= Math.max(...L.map((c, q) => (q === p ? 0 : c))); tile(h, ends ? PT * steps(C, st, 'lair', lead ? 2 : 1) * C.K.RAID + 1.5 : PT * steps(C, st, 'lair', lead ? 2 : 1) * 0.4 * k / 2 + 1.2, { t: 'ep.raid', s: s.id, h, c: k }); }
    }
    if (!hold.length && D.track.fish) for (const h of Object.keys(D.shoal)) { const v = PT * steps(C, st, 'fish', 1); if (D.shoal[h].fish) tile(+h, v * C.K.FISH, { t: 'ep.net', s: s.id, h: +h }); else if (D.pirate.h !== +h && v) tile(+h, 1.2, null); }
    if (room) {
      for (const h of Object.keys(D.lairs)) if (D.lairs[h].taken && D.lairs[h].crew[p] && C.jobs > crews) tile(+h, 3, { t: 'ep.pickup', s: s.id, h: +h, c: 1 });
      const buys = C.D.settlers[p] > 0 && E.settlesLeft(st, p) > C.afloat && !hold.length, crewing = C.jobs > C.crewsOut && D.crews[p] > 0;
      for (const v of C.ports) {
        const L = R.dockAt(st, v), had = hold.length; let take = null, val = 0;
        if (L[0] === 'settler' && !had) { take = ['settler']; val = 7; }
        else if (L[0] === 'fish' && !had) { take = ['fish']; val = PT * steps(C, st, 'fish', 1) * 0.8; }
        else if (L.length && L.every(c => c === 'crew' || c === 'spice') && had < 2) { const w = L.filter(c => c === 'spice' || C.jobs > crews); take = w.slice(0, 2 - had); val = take.includes('spice') ? 6 : 5; }
        if (take && take.length) { const h2 = hold.concat(take).sort(), dock = L.slice(); take.forEach(c => dock.splice(dock.indexOf(c), 1)); corner(v, val, { t: 'ep.cargo', s: s.id, v, hold: h2, dock }); }
        else if (!L.length || !buys) corner(v, crewing && had < 2 ? C.K.HOME + 0.2 : buys ? C.K.HOME : 1, null); // home, ready for the next load
      }
    }
    return top;
  }
  function firstStep(st, C, s, T) {
    let e = T.e; while (T.from.via[e] !== s.e) e = T.from.via[e];
    const L = legalOf(st, C.p, 'step').filter(a => a.s === s.id), m = L.find(a => a.e === e); if (m) return m;
    // the edge is full and this ship couldn't get off it: any other way that comes no further from the goal
    const o = L.filter(a => !C.dark[a.e] && T.from.dist[a.e] > 0 && T.from.dist[a.e] <= 1 && near(C, a.e, T.e, T.d - 1)); return o[0] || null;
  }
  function near(C, from, to, max) { // can `to` be reached from `from` in max steps?
    let at = [from]; const seen = new Set(at); for (let k = 0; k <= max; k++) { if (at.includes(to)) return true; const nx = []; for (const e of at) if (!C.dark[e]) for (const f of C.t.next[e]) if (C.sea[f] && !seen.has(f)) { seen.add(f); nx.push(f); } at = nx; } return false;
  }

  function moveShips(st, p, rng) {
    const C = look(st, p), D = C.D, easy = C.lvl === 'easy', cur = C.ships.find(s => s.id === D.cur);
    if (!cur && D.track.fish && !D.fishRolled && D.fishLeft > 0 && Object.keys(D.shoal).length) return { t: 'ep.nets' };
    const hunt = legalOf(st, p, 'chase'); if (hunt.length) return hunt[0];
    const order = C.ships.slice().sort((a, b) => (b === cur) - (a === cur) || a.done - b.done || b.hold.length - a.hold.length || a.id - b.id);
    const crowded = cur && C.crowd[cur.e] > 2;
    for (const s of order) {
      // cargo nobody has a use for any more
      if (s.hold.includes('crew') && !C.jobs && !C.left) return { t: 'ep.dump', s: s.id, what: 'crew' };
      if (s.hold[0] === 'settler' && !C.left && !C.spots.length && E.settlesLeft(st, p) > 0) return { t: 'ep.dump', s: s.id, what: 'settler' };
      const T = best(st, C, s); if (!T) continue;
      if (T.d === 0) { if (T.act) return T.act; continue; }
      if (s.done || (crowded && s !== cur)) continue;
      if (s.used < R.range(st, s)) { const m = firstStep(st, C, s, T); if (m) return m; }
      if (!easy && !s.boost && C.hand[2] > 0 && T.d > T.left && T.d <= T.left + 2 && T.val >= 5 && (s === cur || !cur || s.used === 0) && (C.hand[2] > 1 || T.val >= 7)) return { t: 'ep.boost', s: s.id };
    }
    if (crowded) { const L = legalOf(st, p, 'step').filter(a => a.s === cur.id); return L.find(a => C.crowd[a.e] < 2) || L[0]; }
    return { t: 'ep.done' };
  }

  // ------------------------------------------------------------ trade and build
  function roadGoals(st, C) { // the best corner my roads can reach: { v, d, e (first road), q }
    const { g, p } = C, ok = e => st.eOwner[e] < 0 && E.landEdge(st, e) && !R.shutAt(st, p, g.E[e].hexes), dist = new Map(), first = new Map(), q = [];
    st.vOwner.forEach((o, v) => { if (o === p) { dist.set(v, 0); q.push(v); } });
    st.eOwner.forEach((o, e) => { if (o === p) for (const v of g.E[e].v) if (!dist.has(v) && st.vOwner[v] < 0) { dist.set(v, 0); q.push(v); } });
    let top = null;
    for (let i = 0; i < q.length; i++) {
      const v = q[i], d = dist.get(v); if (st.vOwner[v] >= 0 && st.vOwner[v] !== p) continue;
      if (d > 0 && E.farEnough(st, v) && !R.shutAt(st, p, g.V[v].hexes)) { const w = worth(st, C, v), val = (PT + w) * Math.pow(C.K.ROAD, d); if (!top || val > top.val) top = { v, d, e: first.get(v), val }; }
      if (d < 3) for (const e of g.V[v].edges) { if (!ok(e)) continue; const u = g.E[e].v[0] === v ? g.E[e].v[1] : g.E[e].v[0]; if (!dist.has(u)) { dist.set(u, d + 1); first.set(u, d ? first.get(v) : e); q.push(u); } }
    }
    return top;
  }
  function wants(st, C) {
    const { p, D } = C, W = [], add = (act, cost, val) => W.push({ act, cost, val }), cost = k => E.costOf(st, p, k), towns = E.settlesLeft(st, p);
    if (E.citiesLeft(st, p) > 0) for (const v of C.towns) if (R.coastal(st, v)) add({ t: 'ep.port', v }, cost('ep.port'), PT + C.K.PORT + (C.g.V[v].hexes.some(h => D.region[h] >= 0) ? C.K.FAR : 0) + (towns < 2 ? 2 : 0));
    if (towns > 0) {
      for (const v of E.legalSettles(st, p)) add({ t: 'settle', v }, cost('settle'), PT + 1 + worth(st, C, v));
      const r = E.roadsLeft(st, p) > 0 && towns > C.afloat ? roadGoals(st, C) : null; if (r) add({ t: 'road', e: r.e }, cost('road'), r.val);
    }
    const S = R.places(st, p), roomFor = what => S.filter(q => R.fits(q.has.concat(what)));
    const load = (what, val) => { const L = roomFor(what), a = L.find(q => q.at.s !== undefined && (what === 'settler' || q.has.includes(what))) || L.find(q => q.at.s !== undefined) || L[0]; if (a) add(Object.assign({ t: 'ep.' + what }, a.at), cost('ep.' + what), a.at.s !== undefined ? val : val - 2.2); };
    if (D.settlers[p] > 0 && towns > C.afloat && (C.spots.length || C.left)) load('settler', C.spots.length ? C.K.SETL : C.K.SETL - 1.2);
    if (D.crews[p] > 0 && C.jobs > C.crewsOut && C.crewsOut < 4) load('crew', C.K.CREW * Math.max(C.villages.length ? PT * steps(C, st, 'spice', 1) * 0.6 + 1 : 0, C.lairs.length ? PT * steps(C, st, 'lair', 2) * 0.45 + 1 : 0));
    const waiting = C.ports.some(v => R.dockAt(st, v).length), n = C.ships.length, use = C.left > 0 || C.spots.length || C.jobs || D.track.fish;
    if (n < 3 && use) { const a = shipSpot(st, C); if (a) add(a, cost('ep.ship'), n === 0 ? 8 : waiting && !C.ships.some(s => !s.hold.length) ? 7 : n === 1 ? C.K.SHIP1 : D.missions ? C.K.SHIP2 : 2); }
    return W.sort((a, b) => b.val - a.val);
  }
  function shipSpot(st, C) { // where to launch: the shortest way to unexplored water, or to a dock when all is known
    let top = null;
    for (const e of new Set([].concat(...C.ports.map(v => C.g.V[v].edges)))) {
      if (!C.sea[e] || C.dark[e] || C.crowd[e] >= 2) continue;
      const w = sail(st, C, { e }, true), d = w.dist.reduce((a, x, f) => (x > 0 && x < a && (C.left ? C.dark[f] : C.D.docks.some(v => C.g.E[f].v.includes(v))) ? x : a), 40);
      if (!top || d < top.d) top = { d, e };
    }
    return top && { t: 'ep.ship', e: top.e };
  }
  // the first of the swaps (gold, quick sale, 3 for 1) that together pay for `cost`; null = can't, [] = nothing needed
  function swaps(st, C, cost, inBuild) {
    const h = C.hand.slice(), bank = st.bank.slice(), out = []; let gold = C.gold, buys = C.D.buys, sales = R.friends(st, C.p, 'sale').length - C.D.sales;
    for (let k = 0; k < 14; k++) {
      const m = cost.findIndex((c, r) => h[r] < c); if (m < 0) return out;
      if (inBuild || bank[m] < 1) return null;
      const spare = h.map((c, r) => (r === m ? 0 : c - cost[r])), most = spare.indexOf(Math.max(...spare));
      if (gold >= 2 && buys < 2) { gold -= 2; buys++; h[m]++; bank[m]--; out.push({ t: 'ep.buy', get: m }); }
      else if (sales > 0 && buys < 2 && spare[most] > 0) { sales--; gold++; h[most]--; out.push({ t: 'ep.sale', give: most }); }
      else if (spare[most] >= 3) { h[most] -= 3; h[m]++; bank[m]--; out.push({ t: 'bank', give: most, get: m }); }
      else return null;
    }
    return null;
  }
  const lacks = (hand, cost) => cost.reduce((a, c, r) => a + Math.max(0, c - hand[r]), 0);

  function main(st, p, rng, inBuild) {
    const C = look(st, p), lvl = C.lvl, over = lvl === 'easy' ? 0 : 1, total = sum(C.hand), W = wants(st, C), mustSpend = total > 7;
    const stop = inBuild || !C.ships.length ? { t: 'end' } : { t: 'ep.sail' };
    if (rng() < (lvl === 'easy' ? 0.22 : lvl === 'medium' ? 0.12 : 0)) return stop; // overlooks something
    let wish = null; // the best thing that can't be paid yet
    for (const w of W) {
      const S = swaps(st, C, w.cost, inBuild);
      if (S) {
        if (over && wish && !mustSpend && wish.val - w.val > C.K.SAVE && lacks(C.hand, wish.w.cost) <= 2) { const rest = C.hand.map((c, r) => c - w.cost[r]); if (lacks(rest, wish.w.cost) > lacks(C.hand, wish.w.cost)) continue; }
        if (over && S.filter(a => a.t === 'bank').length > 1 && w.val < 6 && !mustSpend) { if (!wish) wish = { val: w.val, w }; continue; }
        if (!S.length) return w.act;
        const o = lvl === 'hard' && S.some(a => a.t === 'bank') ? offer(st, C, w) : null; return o || S[0];
      }
      if (!wish || w.val - lacks(C.hand, w.cost) > wish.val - lacks(C.hand, wish.w.cost)) wish = { val: w.val, w };
    }
    if (inBuild) return stop;
    if (wish) {
      const c = wish.w.cost, m = c.findIndex((x, r) => x > C.hand[r]);
      if (over) { const o = offer(st, C, wish.w); if (o) return o; }
      if (C.gold >= 2 && C.D.buys < 2 && total < 7 && st.bank[m] > 0) return { t: 'ep.buy', get: m }; // only two a turn: don't let gold pile up
      if (mustSpend) { const s = C.hand.map((x, r) => x - c[r]), g = s.indexOf(Math.max(...s)); if (s[g] >= 3 && st.bank[m] > 0) return { t: 'bank', give: g, get: m }; }
    }
    if (total > 8) { const g = C.hand.indexOf(Math.max(...C.hand)); if (C.hand[g] >= 4) return { t: 'ep.sell', give: g }; }
    return stop;
  }
  function offer(st, C, w) { // ask for the one card that is missing, against a spare card
    if (st.offers >= (C.lvl === 'hard' ? C.K.OFFERS : 1) || !st.players.some((P, i) => i !== C.p && P.kind !== 'none' && sum(P.res) > 0)) return null;
    if (lacks(C.hand, w.cost) !== 1) return null;
    const m = w.cost.findIndex((c, r) => c > C.hand[r]), get = [0, 0, 0, 0, 0]; get[m] = 1;
    const spare = C.hand.map((c, r) => c - w.cost[r]), order = [0, 1, 2, 3, 4].filter(r => spare[r] > 0).sort((a, b) => spare[b] - spare[a] || a - b), made = st.offered || [];
    for (const r of order) { const give = [0, 0, 0, 0, 0]; give[r] = 1; if (!made.includes(E.offerKey(give, get))) return { t: 'offer', give, get }; }
    const zero = [0, 0, 0, 0, 0], gx = { 'ep.gold': 2 }; // the two gold buys of the turn are used up: gold for a card from somebody else
    if (C.lvl === 'hard' && C.gold >= 2 && C.D.buys >= 2 && !made.includes(E.offerKey(zero, get, gx))) return { t: 'offer', give: zero, get, gx };
    return null;
  }
  function answer(st, p, rng) {
    const o = st.offer, C = look(st, p), sure = { t: 'answer', yes: false };
    if (C.lvl === 'easy') return { t: 'answer', yes: sum(o.give) >= sum(o.get) && rng() < 0.5 };
    if (E.publicVP(st, o.from) >= st.rules.vp - 2) return sure;
    const W = wants(st, C), top = W.find(w => lacks(C.hand, w.cost) <= 2) || W[0], c = top ? top.cost : [1, 1, 1, 1, 1];
    const val = h => h.reduce((a, x, r) => a + Math.min(x, c[r]) * 1.5 + Math.max(0, x - c[r]) * 0.75 * C.weight[r], 0), goods = x => ((x && x['ep.gold']) || 0) * 0.55;
    const after = C.hand.map((x, r) => x + o.give[r] - o.get[r]);
    return { t: 'answer', yes: val(after) + goods(o.gx) - goods(o.wx) > val(C.hand) + (C.lvl === 'hard' ? C.K.YES : 0) };
  }
  function discard(st, p) {
    const C = look(st, p), keep = C.hand.slice(), cards = keep.map(() => 0), W = C.lvl === 'easy' ? [] : wants(st, C), c = W.length ? W.slice().sort((a, b) => lacks(keep, a.cost) - a.val / 4 - lacks(keep, b.cost) + b.val / 4)[0].cost : [0, 0, 0, 0, 0];
    for (let k = st.discard[p]; k > 0; k--) { let r = 0, b = -99; keep.forEach((x, i) => { const v = x ? (x > c[i] ? 10 : 0) + x : -99; if (v > b) { b = v; r = i; } }); keep[r]--; cards[r]++; }
    return { t: 'discard', cards };
  }

  // ------------------------------------------------------------ setup, pirate, exploring
  function setup(st, p, rng) {
    const d = E.phaseData(st), what = d.steps[d.i][1], L = E.legal(st, p), C = look(st, p);
    const top = (score, n) => { const S = L.map(m => ({ m, s: score(m) })).sort((a, b) => b.s - a.s); return S[Math.floor(rng() * Math.min(S.length, n))].m; }, loose = C.lvl === 'easy' ? 6 : C.lvl === 'medium' ? 2 : 1;
    const out = e => sail(st, C, { e }, true).dist;
    const reach = v => { let a = 40, b = 40; for (const e of C.g.V[v].edges) if (C.sea[e]) out(e).forEach((x, f) => { if (x >= 0) { if (C.dark[f] && x < a) a = x; if (x < b && C.D.docks.some(u => C.g.E[f].v.includes(u))) b = x; } }); return -1.6 * a - (C.D.docks.length ? 0.5 * b : 0); };
    if (what === 'port' || what === 'nport') return top(m => reach(m.v) + worth(st, C, m.v) * 1.3, loose);
    if (what === 'town' || what === 'ntown') return top(m => worth(st, C, m.v) + new Set(C.g.V[m.v].hexes.map(h => st.hexRes[h]).filter(r => r >= 0)).size * 0.35 + (R.coastal(st, m.v) ? 0.8 : 0), loose);
    if (what === 'road') return top(m => { const u = C.g.E[m.e].v.find(v => v !== d.town[p]); return Math.max(0, ...C.g.V[u].adj.map(v => (E.farEnough(st, v) && !R.shutAt(st, p, C.g.V[v].hexes) ? worth(st, C, v) : 0))); }, loose);
    return top(m => -out(m.e).reduce((a, x, f) => (x >= 0 && C.dark[f] && x < a ? x : a), 40), 1);
  }
  function pirate(st, p, rng) {
    const C = look(st, p), L = E.legal(st, p), lead = i => E.publicVP(st, i); let top = null, bs = -1e9;
    if (C.lvl === 'easy') { const V = L.filter(m => m.from >= 0), A = V.length ? V : L; return A[Math.floor(rng() * A.length)]; }
    for (const m of L) {
      let s = m.from >= 0 ? 4 + 0.5 * lead(m.from) + Math.min(3, sum(st.players[m.from].res) * 0.4) : 0;
      const round = new Set(C.t.round[m.h]); for (const q of C.D.ships) if (q.p !== p && round.has(q.e)) s += 1 + 0.15 * lead(q.p) + (q.hold.length ? 0.6 : 0);
      if (C.D.shoal[m.h]) s += C.D.shoal[m.h].fish ? (C.ships.some(q => !q.hold.length && C.t.touch[q.e].includes(m.h)) ? -4 : 2) : 0.4;
      if (C.t.edges[m.h].some(e => C.D.docks.some(v => C.g.E[e].v.includes(v)))) s += 0.8;
      if (s > bs) { bs = s; top = m; }
    }
    return top;
  }

  const API = {
    choose(next, st, p, rng) {
      switch (st.phase) {
        case 'ep.setup': return setup(st, p, rng);
        case 'roll': return { t: 'roll' };
        case 'discard': return discard(st, p);
        case 'main': return main(st, p, rng, false);
        case 'build': return main(st, p, rng, true);
        case 'trade': if (st.offer.stage === 'ask') return answer(st, p, rng); return { t: 'deal', with: st.offer.resp.map((r, i) => (r === true ? i : -1)).filter(i => i >= 0).sort((a, b) => E.publicVP(st, a) - E.publicVP(st, b))[0] };
        case 'ep.move': return moveShips(st, p, rng);
        case 'ep.pick': return { t: 'ep.pick', h: E.phaseData(st).tiles[Math.floor(rng() * E.phaseData(st).tiles.length)] };
        case 'ep.pirate': return pirate(st, p, rng);
      }
      return next();
    },
  };
  if (node) module.exports = API;
})(typeof window !== 'undefined' ? window : globalThis);
