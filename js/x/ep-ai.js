// Explorers: the computer player (Easy, Medium, Hard).
// It reads the open table and its own hand only: never st.x.ep.secret, never what is in another hand (only how many cards).
// Every call looks at the table afresh: first what is worth buying ("wants"), then for each ship the best place to go
// ("goals": a value at an edge, less for every turn of sailing). One point is worth about PT.
(function (root) {
  'use strict';
  const node = typeof module !== 'undefined' && module.exports;
  const E = node ? require('../engine.js') : root.CatanEngine;
  const R = node ? require('./ep.js') : E.X.mods.ep.api;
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
  function setup(st, p, rng) { const [score, n] = setupScore(st, p), S = E.legal(st, p).map(m => ({ m, s: score(m) })).sort((a, b) => b.s - a.s); return S[Math.floor(rng() * Math.min(S.length, n))].m; }
  function setupScore(st, p) { // [what a place is worth, out of how many of the best it picks]
    const d = E.phaseData(st), what = d.steps[d.i][1], C = look(st, p), top = (score, n) => [score, n], loose = C.lvl === 'easy' ? 6 : C.lvl === 'medium' ? 2 : 1;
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

  // ============================================================ Hard: small nets that judge a position, and a search over the turn
  // lookH() is what the seat may know, as a state moves can be tried on; feats() describes it in numbers that mean the same in
  // every scenario (dots, distances, points; never a tile or corner number). The nets were trained on the results of the computer's
  // own games (tools/x/ck-data.cjs --x ep, ck-train.cjs): their answer rises with the chance that p wins. turnH() tries whole turns
  // of trading and building, planSail() whole turns of sailing, move after move on copies; the first move of the best one is played.
  const H = { W: 4, D: 6, MAX: 40, SW: 3, SD: 9, SMAX: 24, K: 2, EPS: 0.004, OFF: 0.03, ACC: 0.07, LEAD: 0.2, MAXOFF: 2, SETUP: 1, S1: 7, MS: 900, PT: 0.05 }; // K: builds whose sailing is looked at too; PT: a point in hand counts this much more than the net says; MS: only for a very slow phone: after so long a move looks no further ahead
  const PIP = [0, 0, 1, 2, 3, 4, 5, 0, 5, 4, 3, 2, 1], { SEA, HIDDEN } = E.TILE, { FIELD, SHOAL, VILLAGE, TRACK } = R, KEYS = ['lair', 'fish', 'spice'], FAR = 99;
  const five = () => [0, 0, 0, 0, 0], clip = (x, a) => Math.max(-a, Math.min(a, x)), sig = z => 1 / (1 + Math.exp(-z)), logit = q => (q > 1 - 1e-9 ? 50 : q < 1e-9 ? -50 : Math.log(q / (1 - q)));
  const mean = L => { let s = 0, w = 0; for (const [k, v] of L) { s += k * sig(v); w += k; } return logit(s / w); }; // of chances to win, not of the net's own numbers
  function lookH(st, p) {
    const g = E.view(Object.assign({}, st, { hist: undefined, histVp: undefined, stats: undefined, log: [] })), P = g.players[p], M = st.players[p];
    P.res = M.res.slice(); P.dev = []; P.fresh = []; g.stats = g.hist = g.histVp = null; g.seed = 1; g.deck = []; return g;
  }
  // copies: fork() shares all but the ships and the gold (whoever changes more copies that first), clone() is for moves the rules make
  function fork(g) { const D = X(g); return { ...g, players: g.players.slice(), x: { ...g.x, ep: { ...D, ships: D.ships.map(s => ({ ...s })), gold: D.gold.slice() } } }; }
  const each = (o, f) => { const c = {}; for (const k in o) c[k] = f(o[k]); return c; };
  function clone(g) {
    const D = X(g), c = fork(g), I = X(c); c.players = g.players.map(Q => ({ ...Q, res: Array.isArray(Q.res) ? Q.res.slice() : Q.res }));
    for (const k of ['vOwner', 'vLevel', 'eOwner', 'bank', 'hexRes', 'hexNum']) c[k] = g[k].slice(); c.offered = (g.offered || []).slice(); c.log = []; c.longest = { ...g.longest }; c.build = null; c.discard = null;
    c.x.ask = []; c.x.at = g.x.at.map(f => ({ ...f, data: JSON.parse(JSON.stringify(f.data)) }));
    I.dock = { ...D.dock }; I.settlers = D.settlers.slice(); I.crews = D.crews.slice(); I.left = D.left.slice(); I.toResolve = D.toResolve.slice(); I.pirate = { ...D.pirate };
    I.shoal = each(D.shoal, x => ({ ...x })); const who = x => ({ ...x, crew: x.crew.slice() }); I.lairs = each(D.lairs, who); I.village = each(D.village, who); I.track = each(D.track, T => ({ pos: T.pos.slice(), at: T.at.slice() }));
    return c;
  }
  function after(g, p, ...moves) { // a copy after p's moves, as if it were p's own turn; null if one isn't legal
    // building turns no tile over, so the tiles are shared
    const c = clone(g); c.hexRes = g.hexRes; c.hexNum = g.hexNum; c.phase = 'main'; c.turn = p; c.x.at = []; try { for (const m of moves) { if (c.phase !== 'main') return c.phase === 'over' ? c : null; E.apply(c, p, m); } } catch (e) { return null; } return c;
  }

  // ------------------------------------------------------------ the table in numbers
  // what the tiles alone say, kept as long as they stay the same: water and land, dots at a corner, distances over water
  const BOARDS = new WeakMap(), SAME = new Map(); // by the tile lists themselves, and by what is in them (a few hundred of the last ones)
  function boardOf(g) {
    const RS = g.hexRes, N = g.hexNum; let sign = 0; for (let h = 0; h < RS.length; h++) if (RS[h] === HIDDEN) sign += 100; else if (RS[h] === FIELD && N[h]) sign++;
    let S = null; const was0 = BOARDS.get(RS); if (was0 && was0.sign === sign && was0.num === N) return was0.S;
    let key = RS.join() + '/' + N.join() + '/' + X(g).docks + '/' + g.rules.x.ep.scenario; for (const h in X(g).village) key += h + X(g).village[h].kind;
    S = SAME.get(key); if (!S) { S = makeBoard(g, RS, N); if (SAME.size > 400) SAME.delete(SAME.keys().next().value); SAME.set(key, S); }
    BOARDS.set(RS, { sign, num: N, S }); return S;
  }
  function makeBoard(g, RS, N) {
    const geo = E.geo(g), B = E.tables(geo), t = R.tab(g), { nV, nE, W } = B, nH = RS.length;
    const S = { B, t, nV, nE, nH, sea: new Uint8Array(nE), dark: new Uint8Array(nE), road: new Uint8Array(nE), wet: new Uint8Array(nV), land: new Uint8Array(nV), nh: new Uint8Array(nV), spot: new Float64Array(nV), spec: [], darkE: [], rows: [], maybe: {}, bag: [] };
    const sea = h => RS[h] === SEA || RS[h] === SHOAL || RS[h] === R.GUILD;
    for (let v = 0; v < nV; v++) for (let j = v * W; j < v * W + W; j++) { const h = B.hexes[j]; if (h < 0) break; const r = RS[h]; if (r === HIDDEN) S.nh[v]++; else if (!sea(h)) S.land[v] = 1; if (r >= 0) S.spot[v] += PIP[N[h]]; else if (r === FIELD) S.spot[v] += 1.1 * PIP[N[h]]; if (r === FIELD || r === VILLAGE) (S.spec[v] = S.spec[v] || []).push(h); }
    for (let e = 0; e < nE; e++) { const L = geo.E[e].hexes; let w = L.length === 1, l = false; for (const h of L) if (sea(h)) w = true; else if (RS[h] !== HIDDEN) l = true; if (w) { S.sea[e] = 1; S.wet[B.ends[2 * e]] = S.wet[B.ends[2 * e + 1]] = 1; } S.road[e] = l && !L.some(h => RS[h] === HIDDEN) ? 1 : 0; for (const h of t.touch[e]) if (RS[h] === HIDDEN) S.dark[e]++; if (w && S.dark[e]) S.darkE.push(e); }
    return S;
  }
  const BQ = new Int16Array(600);
  // steps over water from edge e to every edge (d), corner (V), and to an edge touching a tile (T); 99 = no way. Edges next to unexplored tiles are ends
  function rowOf(g, S, e) {
    let r = S.rows[e]; if (r) return r; const { nE, nV, nH, t, sea, dark, B } = S, d = new Int8Array(nE).fill(FAR), V = new Int8Array(nV).fill(FAR), T = new Int8Array(nH).fill(FAR), reg = X(g).region; let k = 1, d0 = FAR, d1 = FAR; BQ[0] = e; d[e] = 0;
    for (let i = 0; i < k; i++) {
      const f = BQ[i], x = d[f]; for (let j = 2 * f; j < 2 * f + 2; j++) if (V[B.ends[j]] > x) V[B.ends[j]] = x; const H1 = t.touch[f]; for (let j = 0; j < H1.length; j++) if (T[H1[j]] > x) T[H1[j]] = x;
      if (dark[f]) { for (const h of H1) if (g.hexRes[h] === HIDDEN) { if (reg[h] === 0) { if (x < d0) d0 = x; } else if (x < d1) d1 = x; } if (i) continue; }
      const L = t.next[f]; for (let j = 0; j < L.length; j++) { const n = L[j]; if (d[n] === FAR && sea[n]) { d[n] = x + 1; BQ[k++] = n; } }
    }
    let dock = FAR; for (const v of X(g).docks) if (V[v] < dock) dock = V[v];
    return (S.rows[e] = { d, V, T, dk: [d0, d1], dark: Math.min(d0, d1), dock });
  }
  const Z = { town: new Int8Array(8), port: new Int8Array(8), prod: new Float64Array(40), field: new Float64Array(8), cover: new Int32Array(8), vp: new Int16Array(8), road: new Int8Array(8), lead: [-1, -1, -1], n: 0 };
  function scan(g, S) {
    const n = g.players.length, D = X(g), { hexes, W } = S.B, O = g.vOwner; for (const k of ['town', 'port', 'prod', 'field', 'cover', 'road']) Z[k].fill(0); Z.n = 0; for (let q = 0; q < n; q++) if (g.players[q].kind !== 'none') Z.n++;
    for (let v = 0; v < S.nV; v++) { const o = O[v]; if (o < 0) continue; if (g.vLevel[v] === 2) Z.port[o]++; else Z.town[o]++; for (let j = v * W; j < v * W + W; j++) { const h = hexes[j]; if (h < 0) break; const r = g.hexRes[h], x = PIP[g.hexNum[h]]; if (!x) continue; if (r >= 0) { Z.prod[o * 5 + r] += x; Z.cover[o] |= 1 << g.hexNum[h]; } else if (r === FIELD) Z.field[o] += x; } }
    for (let e = 0; e < S.nE; e++) if (g.eOwner[e] >= 0) Z.road[g.eOwner[e]]++;
    for (let q = 0; q < n; q++) Z.vp[q] = Z.town[q] + 2 * Z.port[q];
    for (let k = 0; k < 3; k++) { const T = D.track[KEYS[k]]; Z.lead[k] = -1; if (!T) continue; let b = -1; for (let q = 0; q < n; q++) { const c = T.pos[q]; Z.vp[q] += TRACK[KEYS[k]][c]; if (c > 0 && (b < 0 || c > T.pos[b] || (c === T.pos[b] && T.at[q] < T.at[b]))) b = q; } Z.lead[k] = b; if (b >= 0) Z.vp[b]++; }
  }
  const shutH = (g, p, h) => { const r = g.hexRes[h]; return r === HIDDEN || (r === FIELD && !X(g).lairs[h].taken) || (r === VILLAGE && !X(g).village[h].crew[p]); };
  function openAt(g, S, p, v) { // may p's town stand here
    const O = g.vOwner, { adj, W } = S.B; if (O[v] >= 0 || !S.land[v] || S.nh[v]) return false; for (let j = v * W; j < v * W + W; j++) if (adj[j] >= 0 && O[adj[j]] >= 0) return false;
    const L = S.spec[v]; if (L) for (const h of L) if (shutH(g, p, h)) return false; return true;
  }
  const LV = new Int16Array(400), LQ = new Float64Array(400); let LN = 0;
  function spotVal(g, S, p, v) { let s = S.spot[v] + 0.5; const { hexes, W } = S.B; for (let j = v * W; j < v * W + W; j++) { const h = hexes[j]; if (h < 0) break; const r = g.hexRes[h]; if (r >= 0 && Z.prod[p * 5 + r] === 0) s += 0.5 * PIP[g.hexNum[h]] + 0.5; } return s; }
  function landingsH(g, S, p) { LN = 0; for (let v = 0; v < S.nV; v++) if (S.wet[v] && openAt(g, S, p, v)) { LV[LN] = v; LQ[LN++] = spotVal(g, S, p, v); } }
  const RD = new Int8Array(400), RQ = new Int16Array(400);
  function roadsOut(g, S, p, max) { // roads from p's pieces to every corner, up to max; 9 = further
    const { edges, ends, W } = S.B, O = g.vOwner, W1 = g.eOwner, geo = E.geo(g); let k = 0; RD.fill(9);
    for (let v = 0; v < S.nV; v++) if (O[v] === p) { RD[v] = 0; RQ[k++] = v; }
    for (let e = 0; e < S.nE; e++) if (W1[e] === p) for (let i = 2 * e; i < 2 * e + 2; i++) { const v = ends[i]; if (RD[v] === 9 && O[v] < 0) { RD[v] = 0; RQ[k++] = v; } }
    for (let i = 0; i < k; i++) { const v = RQ[i], dv = RD[v]; if (dv >= max) break; if (O[v] >= 0 && O[v] !== p) continue; for (let j = v * W; j < v * W + W; j++) { const e = edges[j]; if (e < 0 || !S.road[e] || W1[e] >= 0 || geo.E[e].hexes.some(h => shutH(g, p, h))) continue; const u = ends[2 * e] === v ? ends[2 * e + 1] : ends[2 * e]; if (RD[u] > dv + 1) { RD[u] = dv + 1; RQ[k++] = u; } } }
  }
  const COST = { port: [0, 0, 0, 2, 2], ship: [1, 0, 1, 0, 0], settler: [1, 1, 1, 1, 0], crew: [0, 0, 1, 0, 1], road: [1, 1, 0, 0, 0] };
  let F = new Float64Array(400), fi = 0; const put = x => { F[fi++] = x; }, close = d => (d >= 14 ? 0 : 1 - d / 14);
  function reachFor(cost, res, gold, ok) { // how far the hand is from it: cards missing, and what is still missing after 3 for 1 and two gold buys
    if (!ok) { put(0); put(0); put(0); put(0); return; } let all = 0, miss = 0, tr = 0; for (let r = 0; r < 5; r++) { const c = cost[r]; all += c; if (res[r] < c) miss += c - res[r]; else tr += Math.floor((res[r] - c) / 3); }
    const rest = Math.max(0, miss - tr - Math.min(2, gold >> 1)); put(1); put(1 - miss / all); put(1 - rest / all); put(rest ? 0 : 1);
  }
  function gain(D, k, p, n) { const T = D.track[KEYS[k]], row = TRACK[KEYS[k]], a = T.pos[p], b = Math.min(row.length - 1, a + n), l = Z.lead[k]; return b === a ? 0 : row[b] - row[a] + (l !== p && (l < 0 || b > T.pos[l]) ? 1 : 0); }
  const count = (L, c) => { let n = 0; for (let i = 0; i < L.length; i++) if (L[i] === c) n++; return n; }, rank = L => (L[0] === 'settler' ? 0 : L.includes('fish') || L.includes('spice') ? 1 : L.length ? 2 : 3);
  const NF = 292;
  // what seat p may know, as numbers. R1 = rolls until p can act again (its own next roll included)
  function feats(g, p, R1, out) {
    const D = X(g), P = g.players[p], res = P.res, goal = g.rules.vp, S = boardOf(g), gold = D.gold[p], at = p * 5; if (out) F = out; fi = 0;
    scan(g, S); const n = g.players.length, need = goal - Z.vp[p], tot = res[0] + res[1] + res[2] + res[3] + res[4], my = D.ships.filter(s => s.p === p), M = [], docks = []; let coast = 0, coastFar = 0;
    for (let v = 0; v < S.nV; v++) if (g.vOwner[v] === p) { if (g.vLevel[v] === 2) M.push(v); else if (S.wet[v]) coast++; }
    put(need / 10); put(need <= 1 ? 1 : 0); put(need <= 2 ? 1 : 0); put(need <= 3 ? 1 : 0); put(need <= 5 ? 1 : 0);
    let aS = 0, aC = 0, aG = 0, wS = 0, wC = 0, wG = 0; for (const s of my) { aS += count(s.hold, 'settler'); aC += count(s.hold, 'crew'); aG += count(s.hold, 'fish') + count(s.hold, 'spice'); } for (const v of M) { const L = D.dock[v]; if (!L) continue; docks.push(v); wS += count(L, 'settler'); wC += count(L, 'crew'); wG += count(L, 'fish') + count(L, 'spice'); }
    const towns = 5 - Z.town[p], canP = coast > 0 && Z.port[p] < 4, canS = my.length < 3, canT = towns - aS - wS > 0 && D.settlers[p] > 0;
    put(Z.town[p] / 5); put(Z.port[p] / 4); put(towns > 0 ? 1 : 0); put(canP ? 1 : 0); put(Math.min(3, coast) / 3); put(Z.road[p] / 10); put(my.length / 3);
    let sumR = 0, kinds = 0; for (let r = 0; r < 5; r++) { const x = Z.prod[at + r]; put(x / 10); sumR += x; if (x > 0) kinds++; }
    put(Z.field[p] / 10); put(sumR / 30); put(kinds / 5); put(kinds === 5 ? 1 : 0); let cov = 0; for (let i = 2; i <= 12; i++) if (Z.cover[p] >> i & 1) cov += PIP[i]; put(cov / 30);
    for (let r = 0; r < 5; r++) put(res[r] / 4); for (let r = 0; r < 5; r++) put(res[r] > 0 ? 1 : 0); put(res[3] >= 2 ? 1 : 0); put(res[4] >= 2 ? 1 : 0);
    put(tot / 10); put(Math.max(0, tot - 7) / 5); put(tot > 7 ? 1 : 0); put(tot > 7 ? (1 - Math.pow(5 / 6, R1)) * (tot >> 1) / 5 : 0); put(Math.max(0, tot + sumR * R1 / 36 - 7) / 5);
    put(Math.min(16, gold) / 10); for (const k of [1, 2, 4, 6]) put(gold >= k ? 1 : 0);
    // where a town could go, by road or from a ship
    landingsH(g, S, p); let lt = 0; for (let i = 0; i < LN; i++) if (LQ[i] > lt) lt = LQ[i]; roadsOut(g, S, p, 3); let c0 = 0; const DOT = [0, 0, 0, 0]; for (let v = 0; v < S.nV; v++) { const d = RD[v]; if (d > 3 || !openAt(g, S, p, v)) continue; if (!d) c0++; const x = spotVal(g, S, p, v); if (x > DOT[d]) DOT[d] = x; } for (let d = 1; d < 4; d++) if (DOT[d - 1] > DOT[d]) DOT[d] = DOT[d - 1];
    for (let d = 0; d < 4; d++) put(towns > 0 ? DOT[d] / 12 : 0); put(towns > 0 && c0 ? 1 : 0); put(Math.min(20, LN) / 20); put(lt / 12);
    // what is left to do
    const left = D.left[0] + D.left[1], V = Object.keys(D.village), Lr = Object.keys(D.lairs), Fi = Object.keys(D.shoal), rng = 4 + R.friends(g, p, 'wind').length, VO = [], LO = [], LT = [], FO = [], FA = []; let vis = 0, lc = 0, lm = 0, l1 = 0, l2 = 0;
    for (const k of V) if (D.village[k].crew[p]) vis++; else VO.push(+k); for (const k of Lr) { const L = D.lairs[k]; if (L.taken) { if (L.crew[p]) LT.push(+k); continue; } LO.push(+k); const c = sum(L.crew); lc += c; lm += L.crew[p]; if (c === 1) l1++; if (c === 2) l2++; } for (const k of Fi) (D.shoal[k].fish ? FO : FA).push(+k);
    put(D.left[0] / 15); put(D.left[1] / 15); put(left / 30); put(left ? 1 : 0); put(vis / 3); put(VO.length / 3); put(R.friends(g, p, 'wind').length / 2); put(R.friends(g, p, 'guard').length / 2); put(R.friends(g, p, 'sale').length / 2);
    put(LO.length / 3); put(lc / 3); put(lm / 3); put(l1 / 2); put(l2 / 2); put(LT.length / 2); put(FO.length / 3); put(Fi.length / 6); put(D.fishLeft / 6); put(D.crews[p] / 9); put(D.settlers[p] / 2); put(aS / 2); put(aC / 3); put(aG / 2); put(wS); put(wC / 2); put(wG / 2);
    // the ways from home
    let hd = FAR, hk = FAR, hv = FAR, hl = FAR, hf = FAR, hb = 0, hn = FAR; for (const v of M) for (let j = v * S.B.W; j < v * S.B.W + S.B.W; j++) { const e = S.B.edges[j]; if (e < 0 || !S.sea[e]) continue; const r = rowOf(g, S, e); hd = Math.min(hd, r.dark); hk = Math.min(hk, r.dock); for (const h of VO) hv = Math.min(hv, r.T[h]); for (const h of LO) hl = Math.min(hl, r.T[h]); for (const h of FO) hf = Math.min(hf, r.T[h]); for (let i = 0; i < LN; i++) { const d = r.V[LV[i]]; if (d < hn) hn = d; const x = LQ[i] / (1 + 0.1 * d); if (d < FAR && x > hb) hb = x; } }
    put(close(hd)); put(close(hk)); put(close(hv)); put(close(hl)); put(close(hf)); put(close(hn)); put(hb / 12);
    // my ships, the loaded ones first
    const hot = D.pirate.p >= 0 && D.pirate.p !== p ? S.t.round[D.pirate.h] : null, rk = s => rank(s.hold) * 100 + Math.min(FAR, rowOf(g, S, s.e).dark); if (my.length > 1) my.sort((a, b) => rk(a) - rk(b) || a.e - b.e);
    for (let i = 0; i < 3; i++) {
      const s = my[i]; if (!s) { for (let k = 0; k < 24; k++) put(0); continue; } const r = rowOf(g, S, s.e), L = s.hold, st = L[0] === 'settler', cr = count(L, 'crew'), fs = count(L, 'fish'), sp = count(L, 'spice'), room = L.length === 0 || (L.length === 1 && (cr || sp)); let hp = FAR, hc = FAR, a = FAR, b = FAR;
      put(1); put(st ? 1 : 0); put(cr / 2); put(fs); put(sp / 2); put(L.length ? 0 : 1); put(st ? close(r.dark) : 0); put(st ? 0 : close(r.dark)); put(r.dark <= rng ? 1 : 0);
      let q1 = 0, q2 = 0, q3 = 0; if (st) for (let j = 0; j < LN; j++) { const d = r.V[LV[j]], x = LQ[j]; if (d < a) a = d; if (d <= rng && x > q1) q1 = x; if (d <= 2 * rng && x > q2) q2 = x; if (d < FAR && x / (1 + 0.1 * d) > q3) q3 = x / (1 + 0.1 * d); } put(st ? close(a) : 0); put(q1 / 12); put(q2 / 12); put(q3 / 12);
      for (const v of M) { if (r.V[v] < hp) hp = r.V[v]; if (D.dock[v] && r.V[v] < hc) hc = r.V[v]; }
      a = b = FAR; if (cr) { for (const h of VO) if (r.T[h] < a) a = r.T[h]; for (const h of LO) if (r.T[h] < b) b = r.T[h]; } put(cr ? close(a) : 0); put(cr ? close(b) : 0); a = b = FAR; if (!L.length) { for (const h of FO) if (r.T[h] < a) a = r.T[h]; for (const h of FA) if (r.T[h] < b) b = r.T[h]; } put(L.length ? 0 : close(a)); put(L.length ? 0 : close(b));
      put(fs || sp ? close(r.dock) : 0); put((fs || sp) && r.dock <= rng ? 1 : 0); put(room ? close(hp) : 0); put(room && hp <= rng ? 1 : 0); put(room ? close(hc) : 0); a = FAR; if (room) for (const h of LT) if (r.T[h] < a) a = r.T[h]; put(room ? close(a) : 0); put(hot && hot.includes(s.e) ? 1 : 0);
    }
    // the hand against the prices
    reachFor(COST.port, res, gold, canP); reachFor(COST.settler, res, gold, towns > 0 && c0 > 0); reachFor(COST.settler, res, gold, canT && M.length > 0); reachFor(COST.ship, res, gold, canS); reachFor(COST.crew, res, gold, D.missions > 0 && D.crews[p] > 0); reachFor(COST.road, res, gold, true);
    // missions
    for (let k = 0; k < 3; k++) { const T = D.track[KEYS[k]]; if (!T) { for (let i = 0; i < 9; i++) put(0); continue; } let top = 0; for (let q = 0; q < n; q++) if (q !== p && T.pos[q] > top) top = T.pos[q]; const a = T.pos[p], row = TRACK[KEYS[k]]; put(1); put(a / 7); put(row[a] / 3); put(Z.lead[k] === p ? 1 : 0); put(gain(D, k, p, 1) / 2); put(gain(D, k, p, 2) / 3); put(clip(a - top, 4) / 4); put(top / 7); put(a === row.length - 1 ? 1 : 0); }
    put(D.pirate.p === p ? 1 : 0); put(hot ? 1 : 0);
    put(R1 / 6); put(R1 === Z.n ? 1 : 0); put(Z.n === 2 ? 1 : 0); put(Z.n === 3 ? 1 : 0); put(Z.n >= 5 ? 1 : 0); put(Math.min(1, g.turns / (25 * Z.n))); const id = g.rules.x.ep.scenario; for (let i = 1; i < 6; i++) put(id === 's' + i ? 1 : 0);
    // the others, the one nearest to winning first
    let used = 0; for (let s = 0; s < 3; s++) {
      let q = -1; for (let i = 1; i < n; i++) { const o = (p + i) % n; if (g.players[o].kind !== 'none' && !(used >> o & 1) && (q < 0 || Z.vp[o] > Z.vp[q])) q = o; } if (q < 0) { for (let i = 0; i < 24; i++) put(0); continue; } used |= 1 << q;
      const nd = goal - Z.vp[q]; let r5 = 0, ns = 0, sS = 0, sG = 0, sC = 0, dl = FAR, dd = FAR, dg = FAR, nh = 0; for (let r = 0; r < 5; r++) r5 += Z.prod[q * 5 + r];
      for (const x of D.ships) if (x.p === q) { ns++; const r = rowOf(g, S, x.e), c = count(x.hold, 'crew'), l = x.hold.length - c; if (x.hold[0] === 'settler') { sS++; if (r.dark < dd) dd = r.dark; for (let j = 0; j < LN; j++) if (r.V[LV[j]] < dl) dl = r.V[LV[j]]; } else if (l) { sG += l; if (r.dock < dg) dg = r.dock; } sC += c; if (D.pirate.p >= 0 && D.pirate.p !== q && S.t.round[D.pirate.h].includes(x.e)) nh++; }
      put(1); put(nd / 10); put(nd <= 1 ? 1 : 0); put(nd <= 2 ? 1 : 0); put(nd <= 4 ? 1 : 0); put(r5 / 25); put(Z.field[q] / 10); put(Math.min(16, D.gold[q]) / 10); put(sum(g.players[q].res) / 10); put(Z.town[q] / 5); put(Z.port[q] / 4); put(((q - g.turn + n) % n) / n); put(ns / 3); put(sS / 2); put(sS ? close(dl) : 0); put(sS ? close(dd) : 0); put(sG / 2); put(sG ? close(dg) : 0); put(sC / 3);
      let nl = 0; for (let k = 0; k < 3; k++) { const T = D.track[KEYS[k]]; put(T ? T.pos[q] / 7 : 0); if (Z.lead[k] === q) nl++; } put(nl / 3); put(nh / 2);
    }
    if (fi !== NF) throw new Error('feats: ' + fi + ' numbers, not ' + NF); return F;
  }

  // ------------------------------------------------------------ the net
  let NET = null;
  function setNet(o) { // { nf, h: [sizes], w: [numbers x 1000 as whole numbers: per layer, per neuron: bias, weights] }, or a list of them: then their mean counts
    NET = null; NET = (Array.isArray(o) ? o : [o]).map(layers);
  }
  function layers(o) {
    if (o.nf !== NF) throw new Error('net for ' + o.nf + ' numbers, not ' + NF); const L = []; let i = 0, a = o.nf; for (const b of o.h.concat([1])) { const w = new Float32Array(b * (a + 1)); for (let k = 0; k < w.length; k++) w[k] = o.w[i++] / 1000;
      const t = new Float32Array(w.length); for (let j = 0; j < b; j++) for (let k = 0; k <= a; k++) t[k * b + j] = w[j * (a + 1) + k]; // per input: its weights to all neurons (row 0: the biases)
      L.push({ a, b, t, y: new Float64Array(b) }); a = b; } return L;
  }
  // the net in use, 16-bit numbers in base64 (tools/x/ck-embed.cjs --x ep writes this line)
  const TRAINED = null;
  if (TRAINED) setNet(TRAINED.map(({ nf, h, b }) => { const s = root.atob(b), w = []; for (let i = 0; i < s.length; i += 2) w.push((s.charCodeAt(i) | s.charCodeAt(i + 1) << 8) << 16 >> 16); return { nf, h, w }; }));
  const NZ = new Int32Array(1024); // the inputs of a layer that are not 0: only those count
  function run(x) { let s = 0; for (const L of NET) s += net1(L, x); return s / NET.length; }
  function net1(L, x) {
    let y = x; const last = L.length - 1;
    for (let l = 0; l <= last; l++) {
      const { a, b, t, y: z } = L[l]; let n = 0, q = 0; for (let k = 0; k < a; k++) if (y[k]) NZ[n++] = k; for (let j = 0; j < b; j++) z[j] = t[j];
      for (; q + 3 < n; q += 4) { // four inputs at a time
        const k0 = NZ[q], k1 = NZ[q + 1], k2 = NZ[q + 2], k3 = NZ[q + 3], v0 = y[k0], v1 = y[k1], v2 = y[k2], v3 = y[k3], i0 = (k0 + 1) * b, i1 = (k1 + 1) * b, i2 = (k2 + 1) * b, i3 = (k3 + 1) * b;
        for (let j = 0; j < b; j++) z[j] = z[j] + t[i0 + j] * v0 + t[i1 + j] * v1 + t[i2 + j] * v2 + t[i3 + j] * v3;
      }
      for (; q < n; q++) { const k = NZ[q], v = y[k], i = (k + 1) * b; for (let j = 0; j < b; j++) z[j] += t[i + j] * v; }
      if (l < last) for (let j = 0; j < b; j++) if (z[j] < 0) z[j] *= 0.05; y = z;
    }
    return y[0];
  }
  // how good the position is for p once it has done what it wants to do now
  const turnOf = g => (g.real === undefined ? g.turn : g.real); // after() makes it p's turn for a moment, also in the build step
  const seatsOf = g => { let n = 0; for (const P of g.players) if (P.kind !== 'none') n++; return n; }, rollsTo = (g, p) => { const m = seatsOf(g); return ((p - turnOf(g) - 1 + 2 * m) % m) + 1; }; // (the seat nobody plays is the last one)
  function judgeH(g, p, R1) {
    if (X(g).toResolve.length) return raided(g, p, R1); const f = feats(g, p, R1 || rollsTo(g, p));
    if (Z.vp[p] < g.rules.vp) return run(f) + H.PT * Z.vp[p]; return turnOf(g) === p ? 50 : 4 + run(f);
  }
  function ahead(D, p, key, n) { const T = D.track[key], pos = T.pos.slice(), at = T.at.slice(), max = TRACK[key].length - 1; for (let i = 0; i < n && pos[p] < max; i++) { pos[p]++; at[p] = ++D.trackSeq; } D.track = { ...D.track, [key]: { pos, at } }; }
  const HERO = { 1: () => [1], 2: ([a, b]) => { const q = a === b ? 0.5 : 26 / 36; return a >= b ? [q, 1 - q] : [1 - q, q]; }, 3: () => [1 / 3, 1 / 3, 1 / 3] };
  function raided(g, p, R1) { // hideouts that fall at the end of this turn: the mean over who becomes the hero
    const D = X(g), h = D.toResolve[0], L = D.lairs[h], who = []; for (let i = 0; i < g.n; i++) { const q = (turnOf(g) + i) % g.n; if (L.crew[q] > 0) who.push(q); }
    const w = HERO[who.length](who.map(q => L.crew[q])), num = g.hexNum.slice(); num[h] = 9; const hexRes = g.hexRes.slice();
    return mean(who.map((hero, i) => { const c = fork(g), I = X(c); c.hexRes = hexRes; c.hexNum = num; I.toResolve = D.toResolve.slice(1); for (const q of who) { I.gold[q] += 2; ahead(I, q, 'lair', 1); } ahead(I, hero, 'lair', 1); const crew = L.crew.slice(); crew[hero]--; I.crews = D.crews.slice(); I.crews[hero]++; I.lairs = { ...D.lairs, [h]: { crew, taken: true } }; return [w[i], judgeH(c, p, R1)]; }));
  }

  // ------------------------------------------------------------ what an unexplored tile would bring
  function bagOf(g, S, w) { // what can still lie in region w (0 west, 1 east): the box is known, and so is what was turned over
    if (S.bag[w]) return S.bag[w]; const D = X(g), size = g.rules.big ? 'big' : 'small', more = R.MORE[D.board], o = {}, N = R.NUMS[size][w].slice(); R.LAND[size][w].forEach((c, r) => { o[r] = c; }); o[SEA] = more.sea; o[FIELD] = more.field[w]; if (more.shoal) o[SHOAL] = more.shoal[w]; const kinds = more.village ? ['wind', 'guard', 'sale'] : [];
    for (let h = 0; h < S.nH; h++) { if (D.region[h] !== w || g.hexRes[h] === HIDDEN) continue; const r = g.hexRes[h]; if (r === VILLAGE) kinds.splice(kinds.indexOf(D.village[h].kind), 1); else o[r]--; if (r >= 0) N.splice(N.indexOf(g.hexNum[h]), 1); }
    const m = N.reduce((a, x) => a + PIP[x], 0) / (N.length || 1), num = N.slice().sort((a, b) => Math.abs(PIP[a] - m) - Math.abs(PIP[b] - m) || a - b)[0] || 9;
    return (S.bag[w] = { L: Object.keys(o).filter(k => o[k] > 0).map(k => ({ r: +k, c: o[k] })).concat(kinds.map(kind => ({ r: VILLAGE, c: 1, kind }))), num });
  }
  function revealed(g, p, id, h) { // ship id has just come to hidden tile h: the mean over what it may be, with a landing, a trade or a raid at once
    const S = boardOf(g), D = X(g), w = D.region[h], bag = bagOf(g, S, w);
    return mean(bag.L.map(({ r, c, kind }) => {
      const key = h + '/' + r, M = S.maybe[key] = S.maybe[key] || (() => { const res = g.hexRes.slice(), num = g.hexNum.slice(); res[h] = r; num[h] = r >= 0 ? bag.num : 0; return { res, num }; })(), x = fork(g), I = X(x); x.hexRes = M.res; x.hexNum = M.num; I.left = D.left.slice(); I.left[w]--;
      const card = r >= 0 && g.bank[r] > 0; if (card) { const res = g.players[p].res.slice(); res[r]++; x.players[p] = { ...g.players[p], res }; } else I.gold[p] += 2;
      if (r === FIELD) I.lairs = { ...D.lairs, [h]: { crew: g.players.map(() => 0), taken: false } }; else if (r === SHOAL) I.shoal = { ...D.shoal, [h]: { num: 0, fish: false } }; else if (r === VILLAGE) I.village = { ...D.village, [h]: { kind, num: 0, crew: g.players.map(() => false) } };
      const s = I.ships.find(q => q.id === id); s.done = true; if (I.cur === id) I.cur = null;
      let v = judgeH(x, p); if (s.hold.length) for (const a of actsH(x, p, s)) if (a.m.t !== 'ep.dump' && a.m.t !== 'ep.cargo') v = Math.max(v, judgeH(a.s, p)); return [c, v];
    }));
  }

  // ------------------------------------------------------------ sailing: what a ship can do where it is, and where it can go
  const shipOf = (g, id) => X(g).ships.find(s => s.id === id), without = (L, c) => { const o = L.slice(); o.splice(o.indexOf(c), 1); return o; };
  function onShip(g, s, hold) { const c = fork(g); shipOf(c, s.id).hold = hold.sort(); return c; }
  function actsH(g, p, s) { // { m, s: the position after it }
    const D = X(g), S = boardOf(g), out = [], L = s.hold, T = S.t.touch[s.e], ends = [S.B.ends[2 * s.e], S.B.ends[2 * s.e + 1]], crews = count(L, 'crew');
    if (L[0] === 'settler' && towns(g, p) > 0) for (const v of ends) if (openAt(g, S, p, v)) { const c = fork(g), I = X(c); I.ships = I.ships.filter(q => q.id !== s.id); if (I.cur === s.id) I.cur = null; I.settlers = D.settlers.slice(); I.settlers[p]++; c.vOwner = g.vOwner.slice(); c.vLevel = g.vLevel.slice(); c.vOwner[v] = p; c.vLevel[v] = 1; out.push({ m: { t: 'ep.land', s: s.id, v }, s: c }); }
    if (!L.length) { for (const h of T) if (D.shoal[h] && D.shoal[h].fish) { const c = onShip(g, s, ['fish']); X(c).shoal = { ...D.shoal, [h]: { ...D.shoal[h], fish: false } }; out.push({ m: { t: 'ep.net', s: s.id, h }, s: c }); } }
    else if ((L.includes('fish') || L.includes('spice')) && ends.some(v => D.docks.includes(v))) { const c = onShip(g, s, L.filter(x => x === 'crew')), I = X(c), f = count(L, 'fish'), z = count(L, 'spice'); I.fishLeft += f; if (f) ahead(I, p, 'fish', f); if (z) ahead(I, p, 'spice', z); out.push({ m: { t: 'ep.deliver', s: s.id }, s: c }); }
    if (crews) for (const h of T) {
      const V = D.village[h], Q = D.lairs[h];
      if (V && !V.crew[p]) { const c = onShip(g, s, without(L, 'crew').concat('spice')), crew = V.crew.slice(); crew[p] = true; X(c).village = { ...D.village, [h]: { ...V, crew } }; out.push({ m: { t: 'ep.trade', s: s.id, h }, s: c }); }
      if (Q && !Q.taken) for (let k = 1; k <= crews; k++) { const t = sum(Q.crew) + k; if (t > 3) break; const c = onShip(g, s, k === 2 ? [] : without(L, 'crew')), crew = Q.crew.slice(); crew[p] += k; X(c).lairs = { ...D.lairs, [h]: { ...Q, crew } }; if (t === 3) X(c).toResolve = D.toResolve.concat(h); out.push({ m: { t: 'ep.raid', s: s.id, h, c: k }, s: c }); }
    }
    for (const h of T) { const Q = D.lairs[h]; if (Q && Q.taken && Q.crew[p]) for (let k = 1; k <= Math.min(2, Q.crew[p]); k++) { const hold = L.concat(Array(k).fill('crew')); if (!R.fits(hold)) break; const c = onShip(g, s, hold), crew = Q.crew.slice(); crew[p] -= k; X(c).lairs = { ...D.lairs, [h]: { ...Q, crew } }; out.push({ m: { t: 'ep.pickup', s: s.id, h, c: k }, s: c }); } }
    for (const v of ends) if (g.vOwner[v] === p && g.vLevel[v] === 2) {
      const all = L.concat(D.dock[v] || []), seen = new Set([L.slice().sort().join()]); if (all.length) for (let b = 0; b < 1 << all.length; b++) { const hold = all.filter((_, i) => b >> i & 1).sort(), dock = all.filter((_, i) => !(b >> i & 1)).sort(), k = hold.join(); if (seen.has(k) || !R.fits(hold) || !R.fits(dock)) continue; seen.add(k); const c = onShip(g, s, hold), I = X(c); I.dock = { ...D.dock }; if (dock.length) I.dock[v] = dock; else delete I.dock[v]; out.push({ m: { t: 'ep.cargo', s: s.id, v, hold, dock }, s: c }); }
    }
    if (crews && !D.left[0] && !D.left[1] && !Object.keys(D.village).some(h => !D.village[h].crew[p]) && !Object.keys(D.lairs).some(h => !D.lairs[h].taken)) { const c = onShip(g, s, without(L, 'crew')); X(c).crews = D.crews.slice(); X(c).crews[p]++; out.push({ m: { t: 'ep.dump', s: s.id, what: 'crew' }, s: c }); }
    if (L[0] === 'settler' && !D.left[0] && !D.left[1]) { scan(g, S); landingsH(g, S, p); if (!LN) { const c = onShip(g, s, []); X(c).settlers = D.settlers.slice(); X(c).settlers[p]++; out.push({ m: { t: 'ep.dump', s: s.id, what: 'settler' }, s: c }); } }
    return out;
  }
  const towns = (g, p) => { let n = 5; for (let v = 0; v < g.vOwner.length; v++) if (g.vOwner[v] === p && g.vLevel[v] === 1) n--; return n; };
  const DA = new Int8Array(600), VA = new Int16Array(600), QA = new Int16Array(600), DB = new Int8Array(600), VB = new Int16Array(600), QB = new Int16Array(600), CR = new Uint8Array(600);
  function flood(S, e0, max, hot, dist, via, q) { // edges in reach; hot = edges that are closed (or null)
    dist.fill(-1); dist[e0] = 0; q[0] = e0; let k = 1; if (hot && hot.includes(e0)) return 0; for (let i = 0; i < k; i++) { const e = q[i], d = dist[e]; if (d >= max) break; if (i && S.dark[e]) continue; const L = S.t.next[e]; for (let j = 0; j < L.length; j++) { const f = L[j]; if (dist[f] < 0 && S.sea[f] && !(hot && hot.includes(f))) { dist[f] = d + 1; via[f] = e; q[k++] = f; } } } return k;
  }
  const wayTo = (via, a, b) => { const o = [b]; while (via[o[0]] !== a) o.unshift(via[o[0]]); return o; };
  function walksH(g, p, s) { // the places worth going to: { L: moves, s: the position there, h: [hidden tiles turned over there] }
    const D = X(g), S = boardOf(g), out = [], range = R.range(g, s), left = range - s.used, gone = D.gone || []; if (s.done || left < 0) return out;
    const hot = !s.toll && D.pirate.p >= 0 && D.pirate.p !== p ? S.t.round[D.pirate.h] : null, more = !s.boost && g.players[p].res[2] > 0 ? 2 : 0, max = left + more; if (max < 1) return out; CR.fill(0); for (const q of D.ships) CR[q.e]++;
    const ka = flood(S, s.e, max, hot, DA, VA, QA), kb = hot && D.gold[p] > 0 ? flood(S, s.e, max, null, DB, VB, QB) : 0, at = new Map(), dark = new Map(), row0 = rowOf(g, S, s.e);
    const add = (e, d, toll) => { if (!d || CR[e] >= 2) return; const was = at.get(e); if (was && was.d <= d + 1) return; at.set(e, { e, d, toll }); }; for (let i = 1; i < ka; i++) add(QA[i], DA[QA[i]], false); for (let i = 1; i < kb; i++) add(QB[i], DB[QB[i]], true);
    const go = ({ e, d, toll }, hid) => {
      const c = fork(g), I = X(c), q = shipOf(c, s.id), way = toll ? wayTo(VB, s.e, e) : wayTo(VA, s.e, e), L = way.map(f => ({ t: 'ep.step', s: s.id, e: f })); if (I.cur !== null && I.cur !== s.id) { const o = shipOf(c, I.cur); if (o) o.done = true; } I.cur = s.id; q.e = e; q.used += d; if (toll && way.concat(s.e).some(f => hot.includes(f))) { q.toll = true; I.gold[p]--; }
      if (d > left) { q.boost = true; const res = g.players[p].res.slice(); res[2]--; c.players[p] = { ...g.players[p], res }; L.unshift({ t: 'ep.boost', s: s.id }); } if (hid) { q.done = true; I.cur = null; I.gone = gone.concat(hid.length === 1 ? hid : []); } out.push({ L, s: c, h: hid });
    };
    const plain = []; for (const o of at.values()) { if (!S.dark[o.e]) { plain.push(o); continue; } const hid = S.t.touch[o.e].filter(h => g.hexRes[h] === HIDDEN && !gone.includes(h)), k = hid.join(); if (!hid.length) continue; const was = dark.get(k); if (!was || o.d < was.d) dark.set(k, { ...o, hid }); }
    [...dark.values()].sort((a, b) => a.d - b.d).slice(0, 8).forEach(o => go(o, o.hid));
    // of the open water only the places that come nearest to something
    const rows = plain.map(o => rowOf(g, S, o.e)), pick = new Set(), aim = (f, only) => { let b = -1, bs = f(row0) * 100; for (let i = 0; i < plain.length; i++) { const x = f(rows[i]) * 100 + plain[i].d; if (x < bs) { bs = x; b = i; } } if (b >= 0 && (!only || bs < 100)) pick.add(b); }, L = s.hold, room = !L.length || (L.length === 1 && L[0] !== 'settler' && L[0] !== 'fish');
    if (D.left[0]) aim(r => r.dk[0]); if (D.left[1]) aim(r => r.dk[1]);
    if (L[0] === 'settler') { scan(g, S); landingsH(g, S, p); const T = []; for (let i = 0; i < LN; i++) if (row0.V[LV[i]] < FAR) T.push([LQ[i] - 1.2 * row0.V[LV[i]], LV[i]]); T.sort((a, b) => b[0] - a[0]).slice(0, 8).forEach(([, v]) => aim(r => r.V[v])); }
    if (L.includes('fish') || L.includes('spice')) aim(r => r.dock);
    if (L.includes('crew')) { for (const h in D.village) if (!D.village[h].crew[p]) aim(r => r.T[h]); for (const h in D.lairs) if (!D.lairs[h].taken) aim(r => r.T[h]); }
    if (!L.length) for (const h in D.shoal) aim(r => r.T[h]);
    if (room) { for (let v = 0; v < S.nV; v++) if (g.vOwner[v] === p && g.vLevel[v] === 2) aim(r => r.V[v]); for (const h in D.lairs) if (D.lairs[h].taken && D.lairs[h].crew[p]) aim(r => r.T[h]); }
    if (D.pirate.p >= 0 && D.pirate.p !== p) aim(r => r.T[D.pirate.h]);
    for (const i of pick) go(plain[i], null); return out;
  }
  const shipKey = (g, p) => { const D = X(g); let k = ''; for (const s of D.ships) if (s.p === p) k += s.e + s.hold.join() + (s.used > 0 || s.done ? 1 : 0) + (s.boost ? 'b' : '') + '|'; return k + JSON.stringify(D.dock) + D.gold[p] + (D.gone || '') + JSON.stringify(D.lairs) + D.toResolve; };
  function planSail(g, p, W, MAX, t0) { // the best way to sail this turn: { v, L: moves, cut: how many of them until a tile is turned over }
    const v0 = judgeH(g, p), seen = new Set([shipKey(g, p)]), D0 = X(g), cur = D0.cur === null ? null : shipOf(g, D0.cur), crowded = cur && R.shipsAt(g, cur.e) > 2; let best = { v: crowded ? -99 : v0, L: [], cut: 0 }, beam = [{ s: g, v: v0, more: 0, L: [], cut: -1 }], left = MAX; const memo = new Map();
    for (let d = 0; d < H.SD && beam.length && left > 0 && best.v < 40; d++) {
      const kids = []; for (const b of beam) {
        if (left-- <= 0 || Date.now() - t0 > H.MS) { left = 0; break; }
        for (const s of X(b.s).ships) {
          if (s.p !== p || (crowded && !b.L.length && s.id !== cur.id)) continue;
          const O = crowded && !b.L.length ? [] : actsH(b.s, p, s).map(x => ({ L: [x.m], s: x.s, h: null })); for (const x of O.concat(walksH(b.s, p, s))) {
            const base = judgeH(x.s, p); let more = b.more, cut = b.cut; const L = b.L.concat(x.L);
            if (x.h) { const k = s.id + '/' + shipOf(x.s, s.id).e + '/' + s.hold + '/' + x.h; let plus = memo.get(k); if (plus === undefined) { plus = Math.max(...x.h.map(h => revealed(x.s, p, s.id, h))) - base; memo.set(k, plus); } more += plus; if (cut < 0) cut = L.length; }
            const v = base + more; if (v > best.v) best = { v, L, cut: cut < 0 ? L.length : cut }; const k = shipKey(x.s, p); if (seen.has(k)) continue; seen.add(k); kids.push({ s: x.s, v, more, L, cut });
          }
        }
      }
      kids.sort((a, b) => b.v - a.v); beam = kids.slice(0, W);
    }
    best.v0 = v0; return best;
  }
  const NEXT = new Map(), stamp = (g, p) => { const D = X(g); return [p, g.turns, g.logN, g.phase, g.players[p].res, D.gold, D.cur, g.x.first].join('/') + JSON.stringify(D.ships); }; // the rest of the plan, so a ship on its way isn't thought about again
  function sailH(g, p) {
    const key = stamp(g, p), D = X(g), M = E.X.mods.ep.moves; if (NEXT.has(key)) return NEXT.get(key); NEXT.clear();
    const cur = D.cur === null ? null : shipOf(g, D.cur), crowded = cur && R.shipsAt(g, cur.e) > 2;
    if (!cur && D.track.fish && !D.fishRolled && D.fishLeft > 0 && Object.keys(D.shoal).some(h => !D.shoal[h].fish)) return { t: 'ep.nets' };
    if (!crowded) { const hunt = M.chase.list(g, p); if (hunt.length) return Object.assign({ t: 'ep.chase' }, hunt[0]); }
    const b = planSail(g, p, H.SW, H.SMAX, Date.now()); if (!b.L.length || (!crowded && b.v < b.v0 + H.EPS)) return crowded ? null : { t: 'ep.done' };
    let c = clone(g); NEXT.set(key, b.L[0]); try { for (let i = 0; i + 1 < b.cut; i++) { E.apply(c, p, b.L[i]); if (c.phase !== 'ep.move') break; NEXT.set(stamp(c, p), b.L[i + 1]); } } catch (e) { /* then it is thought about again */ }
    return b.L[0];
  }

  // ------------------------------------------------------------ trade and build: move after move on copies, the best few go on
  const likely = (g, q) => { scan(g, boardOf(g)); const a = [0, 1, 2, 3, 4].map(r => Z.prod[q * 5 + r] + 0.5), t = sum(a); return a.map(x => x / t); };
  function tradesFor(g, p, cost, goldFirst) { // swaps that turn the hand into `cost`; null if impossible
    const D = X(g), res = g.players[p].res.slice(), bank = g.bank.slice(), out = []; let gold = D.gold[p], buys = D.buys, sales = R.friends(g, p, 'sale').length - D.sales;
    for (let k = 0; k < 9; k++) {
      const miss = res.findIndex((x, r) => x < cost[r]); if (miss < 0) return out; if (bank[miss] < 1) return null; let give = -1, most = 0; for (let r = 0; r < 5; r++) { const s = res[r] - cost[r]; if (r !== miss && s > most) { most = s; give = r; } }
      const buy = () => { if (gold < 2 || buys >= 2) return false; gold -= 2; buys++; res[miss]++; bank[miss]--; out.push({ t: 'ep.buy', get: miss }); return true; }, swap = () => { if (most < 3) return false; res[give] -= 3; bank[give] += 3; res[miss]++; bank[miss]--; out.push({ t: 'bank', give, get: miss }); return true; };
      if (goldFirst ? buy() || swap() : swap() || buy()) continue; if (sales > 0 && most > 0 && buys < 2) { sales--; gold++; res[give]--; out.push({ t: 'ep.sale', give }); continue; } return null;
    }
    return null;
  }
  function buildsH(g, p) { // everything p could build, paid for or not: { m, cost }
    const out = [], D = X(g), S = boardOf(g), c = w => E.costOf(g, p, w), put1 = (m, cost) => out.push({ m, cost }), my = D.ships.filter(s => s.p === p), ports = R.portsOf(g, p), left = E.settlesLeft(g, p), afloat = 2 - D.settlers[p];
    if (ports.length < 4) g.vOwner.forEach((o, v) => { if (o === p && g.vLevel[v] === 1 && S.wet[v]) put1({ t: 'ep.port', v }, c('ep.port')); });
    if (left > 0) E.legalSettles(g, p).forEach(v => put1({ t: 'settle', v }, c('settle'))); if (E.roadsLeft(g, p) > 0) E.legalRoads(g, p).forEach(e => put1({ t: 'road', e }, c('road')));
    if (my.length < 3) for (const e of new Set([].concat(...ports.map(v => E.geo(g).V[v].edges)))) if (S.sea[e] && !S.dark[e] && R.shipsAt(g, e) < 2) put1({ t: 'ep.ship', e }, c('ep.ship'));
    const P = R.places(g, p); for (const w of ['settler', 'crew']) { if (w === 'settler' ? D.settlers[p] < 1 || left <= afloat : !D.missions || D.crews[p] < 1) continue; const seen = new Set(); for (const q of P) { const k = (q.at.s === undefined ? 'v' : 's') + q.has; if (seen.has(k + q.at.v) || !R.fits(q.has.concat(w))) continue; seen.add(k + q.at.v); put1(Object.assign({ t: 'ep.' + w }, q.at), c('ep.' + w)); } }
    return out;
  }
  const keyOf = (g, p) => { let k = g.players[p].res + '|' + X(g).settlers[p] + '|' + X(g).crews[p] + '|'; for (let e = 0; e < g.eOwner.length; e++) if (g.eOwner[e] === p) k += e + ','; for (let v = 0; v < g.vOwner.length; v++) if (g.vOwner[v] === p) k += v + ':' + g.vLevel[v]; return k + shipKey(g, p); };
  function optionsH(g, p, inBuild) { // { m (the move), tr (the swaps before it), s (the position after it), v (its worth) }
    const P = g.players[p], D = X(g), out = [];
    for (const x of buildsH(g, p)) { if (E.canPay(P.res, x.cost)) { x.tr = []; out.push(x); continue; } if (inBuild) continue; const a = tradesFor(g, p, x.cost, true), b = a && tradesFor(g, p, x.cost, false); if (!a) continue; out.push({ ...x, tr: a }); if (b && JSON.stringify(a) !== JSON.stringify(b)) out.push({ ...x, tr: b }); }
    if (!inBuild) for (let r = 0; r < 5; r++) {
      if (P.res[r] >= 3) { for (let w = 0; w < 5; w++) if (w !== r && g.bank[w] > 0) out.push({ m: { t: 'bank', give: r, get: w }, tr: [] }); out.push({ m: { t: 'ep.sell', give: r }, tr: [] }); }
      if (P.res[r] > 0 && R.friends(g, p, 'sale').length > D.sales) out.push({ m: { t: 'ep.sale', give: r }, tr: [] }); if (D.gold[p] > 1 && D.buys < 2 && g.bank[r] > 0) out.push({ m: { t: 'ep.buy', get: r }, tr: [] });
    }
    return out.filter(x => { x.s = after(g, p, ...x.tr, x.m); if (!x.s) return false; if (x.s.phase === 'over') { x.v = x.s.winner === p ? 50 : -50; x.end = true; } else x.v = judgeH(x.s, p); return true; });
  }
  function planH(g, p, inBuild) {
    const t0 = Date.now(), v0 = judgeH(g, p), seen = new Set([keyOf(g, p)]); let best = { v: v0 }, beam = [{ s: g, v: v0, x: null }], left = H.MAX; const all = [beam[0]];
    for (let d = 0; d < H.D && beam.length && left > 0 && best.v < 40; d++) {
      const kids = []; for (const b of beam) { if (left-- <= 0 || Date.now() - t0 > H.MS) { left = 0; break; } for (const x of optionsH(b.s, p, inBuild)) { if (x.v > best.v) best = { v: x.v, x: b.x || x }; if (x.end) continue; const k = keyOf(x.s, p); if (seen.has(k)) continue; seen.add(k); const y = { s: x.s, v: x.v, x: b.x || x }; kids.push(y); all.push(y); } }
      kids.sort((a, b) => b.v - a.v); beam = kids.slice(0, H.W);
    }
    // the best few once more, with what the ships could do afterwards
    if (!inBuild && best.v < 40 && H.K && X(g).ships.some(s => s.p === p)) { best = null; const T = all.sort((a, b) => b.v - a.v).slice(0, H.K), root0 = all.find(y => !y.x); if (!T.includes(root0)) T.push(root0); for (const y of T) { const v = planSail(y.s, p, 2, H.SMAX >> 1, t0).v - (y.x ? H.EPS : 0); if (!best || v > best.v) best = { v, x: y.x, v0: y.x ? undefined : v }; } return { v0: best.x ? -99 : best.v, v: best.v, x: best.x || null, now: v0 }; }
    return { v0, v: best.v, x: best.x || null, now: v0 };
  }
  const tokens = x => (x && x['ep.gold']) || 0;
  function offerH(g, p, now, cost) { // one card for one, or gold for one: what helps me most, now or for something I lack one card for
    const P = g.players[p], D = X(g), made = g.offered || []; if (g.phase !== 'main' || g.offers >= H.MAXOFF || E.can(g, p, 'offer') !== true || !g.players.some((Q, q) => q !== p && Q.kind !== 'none' && sum(Q.res) > 0)) return null;
    const c = clone(g), I = X(c); c.phase = 'main'; c.turn = p; const L = buildsH(g, p).filter(x => { let m = 0; for (let r = 0; r < 5; r++) m += Math.max(0, x.cost[r] - P.res[r]); return m === 1; }).slice(0, 25); let b = null, bg = H.OFF;
    for (let w = 0; w < 5; w++) for (let r = 0; r < 7; r++) {
      const gold = r < 5 ? 0 : r - 4; if (r === w || (r < 5 ? P.res[r] < 1 : D.gold[p] < gold || (gold > 1 && D.buys < 2)) || (cost && !(P.res[w] < cost[w] && (r > 4 || P.res[r] > cost[r])))) continue; const give = five(), get = five(), gx = gold ? { 'ep.gold': gold } : undefined; if (!gold) give[r] = 1; get[w] = 1; if (made.includes(E.offerKey(give, get, gx))) continue;
      const res = c.players[p].res; if (!gold) res[r]--; res[w]++; I.gold[p] -= gold; let v = judgeH(c, p); for (const x of L) if (x.cost[w] > P.res[w] && E.canPay(res, x.cost)) { const s = after(c, p, x.m); if (s) v = Math.max(v, s.phase === 'over' ? 50 : judgeH(s, p)); } if (!gold) res[r]++; res[w]--; I.gold[p] += gold; if (v - now > bg) { bg = v - now; b = Object.assign({ t: 'offer', give, get }, gx ? { gx } : null); }
    }
    return b;
  }
  function turnH(g, p) {
    const inBuild = g.phase === 'build', at = stamp(g, p); if (NEXT.has(at)) return NEXT.get(at); NEXT.clear(); if (inBuild) g.real = g.turn; const { v0, v, x, now } = planH(g, p, inBuild);
    if (x && v > v0 + H.EPS) {
      if (!x.tr.length) return x.m; const o = v < 40 && offerH(g, p, now, x.cost); if (o) return o;
      const c = clone(g), L = x.tr.concat(x.m); for (let i = 0; i + 1 < L.length; i++) { E.apply(c, p, L[i]); NEXT.set(stamp(c, p), L[i + 1]); } return L[0]; // swaps first, then what they pay for, without thinking again
    }
    return (inBuild ? null : offerH(g, p, now, null)) || (inBuild || !X(g).ships.some(s => s.p === p) ? { t: 'end' } : { t: 'ep.sail' });
  }

  // ------------------------------------------------------------ Hard's answers
  const topOf = (L, f) => { let b = L[0], bv = -1e9; for (const x of L) { const v = f(x); if (v > bv) { bv = v; b = x; } } return b; };
  function giveH(g, p, n) { // the cards it misses least, one by one
    const res = g.players[p].res, out = five(); for (let i = 0; i < n; i++) { const r = topOf([0, 1, 2, 3, 4].filter(k => res[k] > 0), k => { res[k]--; const v = judgeH(g, p); res[k]++; return v; }); res[r]--; out[r]++; } for (let r = 0; r < 5; r++) res[r] += out[r]; return out;
  }
  function pirateH(g, p) {
    const S = boardOf(g), D = X(g), hurt = m => { let s = m.from >= 0 ? 2 : 0; const r = S.t.round[m.h]; for (const q of D.ships) if (r.includes(q.e)) s += q.p === p ? -1 : 1 + 0.1 * E.publicVP(g, q.p); if (D.shoal[m.h]) s += 1; if (rowOf(g, S, r.find(e => S.sea[e])).dock <= 1) s += 0.6; return s; };
    const L = E.legal(g, p).map(m => ({ m, w: hurt(m) })).sort((a, b) => b.w - a.w).slice(0, 14);
    return topOf(L, ({ m, w }) => {
      const c = fork(g), I = X(c); I.pirate = { p, h: m.h }; if (D.shoal[m.h] && D.shoal[m.h].fish) { I.shoal = { ...D.shoal, [m.h]: { ...D.shoal[m.h], fish: false } }; I.fishLeft++; } let v; const k = m.from >= 0 ? sum(g.players[m.from].res) : 0;
      if (k) { c.players[m.from] = { ...g.players[m.from], res: k - 1 }; const A = likely(c, m.from), res = g.players[p].res.slice(); c.players[p] = { ...g.players[p], res }; v = mean(A.map((a, r) => { res[r]++; const x = judgeH(c, p); res[r]--; return [a, x]; })); } else { if (m.from >= 0) { I.gold[m.from]--; I.gold[p]++; } v = judgeH(c, p); }
      return v + 0.003 * w;
    }).m;
  }
  // the setup: the others are expected to place as the old Hard does, then the finished table is judged
  function setupH(g, p) {
    const open = s => { const c = clone(s); c.players = c.players.map(Q => ({ ...Q, res: Array.isArray(Q.res) ? Q.res : five() })); return c; }, half = () => 0, what = d => d.steps[d.i][1], first = (g.x.first || 0), m = seatsOf(g);
    const step = (s, mv) => { const c = open(s); E.apply(c, E.phaseData(c).steps[E.phaseData(c).i][0], mv); return c; };
    const finish = s => { while (s.phase === 'ep.setup') { const d = E.phaseData(s), q = d.steps[d.i][0]; E.apply(s, q, E.legal(s, q).length === 1 ? E.legal(s, q)[0] : setup(s, q, half)); } return judgeH(s, p, ((p - first + m) % m) + 1); };
    const L = E.legal(g, p), d = E.phaseData(g), w = what(d), K = w === 'port' || w === 'nport' ? H.S1 : 10; let T = L; if (L.length > K) { const [f] = setupScore(open(g), p); T = L.map(mv => ({ mv, s: f(mv) })).sort((a, b) => b.s - a.s).slice(0, K).map(x => x.mv); }
    return T.length < 2 ? T[0] : topOf(T, mv => finish(step(g, mv)));
  }
  function hard(st, p) {
    const g = lookH(st, p), P = g.players[p], D = X(g);
    switch (g.phase) {
      case 'ep.setup': return H.SETUP ? setupH(g, p) : null;
      case 'discard': return { t: 'discard', cards: giveH(g, p, g.discard[p]) };
      case 'main': case 'build': return turnH(g, p);
      case 'ep.move': return sailH(g, p);
      case 'ep.pick': { const d = E.phaseData(g); return { t: 'ep.pick', h: topOf(d.tiles, h => revealed(g, p, d.s, h)) }; }
      case 'ep.pirate': return pirateH(g, p);
      case 'trade': {
        const o = g.offer, no = { t: 'answer', yes: false }; if (o.stage !== 'ask') return null; if (!E.canPay(P.res, o.get) || D.gold[p] < tokens(o.wx)) return no; const his = E.publicVP(g, o.from); if (his >= g.rules.vp - 2) return no;
        const a = judgeH(g, p), c = fork(g), x = tokens(o.gx) - tokens(o.wx); c.players[p] = { ...P, res: P.res.map((k, r) => k + o.give[r] - o.get[r]) }; X(c).gold[p] += x; return { t: 'answer', yes: judgeH(c, p) - a > (his > E.publicVP(g, p) + 1 ? H.LEAD : H.ACC) };
      }
    }
    return null;
  }

  E.X.ai('ep', {
    choose(next, st, p, rng) {
      if (NET && st.players[p].level === 'hard') { const m = hard(st, p); if (m) return m; }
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
  });
  if (node) module.exports = { choose: E.X.ais.ep.choose, look: lookH, feats, NF, rollsTo, judgeH, setNet, H, planH, planSail, bagOf, boardOf, test: { actsH, walksH, revealed, clone, fork }, tune(o) { if (o.net) setNet(String(o.net).split('+').map(f => JSON.parse(require('fs').readFileSync(f, 'utf8')))); if (o.net === null) NET = null; Object.keys(o).forEach(k => { if (k in H) H[k] = o[k]; }); } };
})(typeof window !== 'undefined' ? window : globalThis);
