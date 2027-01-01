// FROZEN 2026-12-31 (commit ea8eb62): the first Traders & Barbarians computer, the opponent of tools/x/ck-arena.cjs --x tb
// and the yardstick for Easy and Medium (tests/x-tb-ai.test.js). Never change it. It registers nothing: call choose() yourself.
// Computer player for the variants and scenarios (js/x/tb.js). It answers every phase of tb, uses its special moves, and
// leaves ordinary building, trading and robbing to the base computer (js/ai.js), checking that its answer is allowed here.
// It reads the board, public counts, its own hand and its own hidden things only.
(function (root) {
  'use strict';
  const node = typeof module !== 'undefined' && module.exports;
  const E = node ? require('../js/engine.js') : root.CatanEngine;
  const AI = node ? require('../js/ai.js') : root.CatanAI;
  if (node) require('../js/x/tb.js');
  const { fn: F, data: D } = E.X.mods.tb;
  const pips = E.pips, S = st => st.x.tb, O = st => st.rules.x.tb;
  const copy = x => JSON.parse(JSON.stringify(x));
  const cards = (st, p) => E.sum(st.players[p].res);
  const best = (list, f) => { let b = null, bs = -Infinity; for (const x of list) { const s = f(x); if (s > bs) { bs = s; b = x; } } return b; };
  const worst = (list, f) => best(list, x => -f(x));
  const others = (st, p) => F.real(st).filter(q => q !== p);
  const works = (st, p, m) => { if (!m) return false; try { E.apply(copy(st), p, m); return true; } catch (e) { return false; } };
  const COST = { settle: [1, 1, 1, 1, 0], city: [0, 0, 0, 2, 3], dev: [0, 0, 1, 1, 1], road: [1, 1, 0, 0, 0] };

  // ------------------------------------------------------------ what a corner is worth here beyond its cards (in pips)
  function extra(st, p, v) {
    const s = S(st), o = O(st), g = E.geo(st), H = g.V[v].hexes; let x = 0;
    if (s.harbour && st.ports.some(t => g.E[t.e].v.includes(v))) { const n = F.harbourPoints(st, p); x += n + 1 >= 3 && s.harbour.p !== p && n + 1 > s.harbour.n ? 2.4 : 1; }
    if (s.fish) {
      F.grounds(st).forEach((q, i) => { if (q.c.includes(v)) x += pips(s.fish.spots[i].n) * 0.5; });
      s.fish.lakes.forEach(l => { if (H.includes(l.h)) x += l.nums.reduce((a, n) => a + pips(n), 0) * 0.5; });
    } else if (s.two) x += (H.some(h => [-1, D.SWAMP, D.OASIS].includes(st.hexRes[h])) ? 1.4 : 0) + (H.length < 3 ? 0.7 : 0);
    if (s.rivers && H.some(h => F.riverTiles(st).includes(h))) x += s.gold[p] ? 1 : 4;
    if (s.caravans) { const at = F.places(st).map(w => w.to); if (at.includes(v)) x += 2.5; else if (g.V[v].adj.some(u => at.includes(u))) x += 1.5; }
    if (s.attack) { const coast = H.filter(h => D.ATTACK[st.rules.big ? 1 : 0].coast.includes(h)).length; x += coast === H.length ? -2.5 : coast ? 0 : 1; }
    if (s.traders && H.some(h => st.hexRes[h] <= D.CASTLE && st.hexRes[h] >= D.GLASS)) x += 2;
    return x;
  }
  const spotWorth = (st, p, v, lvl, have, w) => AI.spotValue(st, v, w, have, lvl) + (lvl === 'easy' ? 0 : extra(st, p, v));

  function setup(st, p, lvl, rng) {
    const L = E.legal(st, p), w = AI.weights(st, lvl), g = E.geo(st);
    if (st.sub === 'settle') {
      const have = AI.prodOf(st, p), first = have.every(x => !x);
      const a = L.map(m => ({ m, s: spotWorth(st, p, m.v, lvl, first ? null : have, w) })).sort((x, y) => y.s - x.s), n = lvl === 'easy' ? 10 : lvl === 'medium' ? 2 : 1;
      return a[Math.floor(rng() * Math.min(n, a.length))].m;
    }
    if (lvl === 'easy') return L[Math.floor(rng() * L.length)];
    return best(L, m => {
      const far = g.E[m.e].v.find(v => v !== st.lastV); let s = 0;
      for (const u of g.V[far].adj) if (u !== st.lastV && E.farEnough(st, u)) s = Math.max(s, spotWorth(st, p, u, lvl, null, w));
      if (S(st).rivers && g.E[m.e].hexes.some(h => F.riverTiles(st).includes(h))) s += S(st).gold[p] ? 1 : 5;
      return s;
    });
  }

  // ------------------------------------------------------------ what to build next: the first goal that is open
  const canCity = (st, p) => E.citiesLeft(st, p) > 0 && st.vOwner.some((o, v) => o === p && E.cityOk(st, p, v));
  const canTown = (st, p) => E.settlesLeft(st, p) > 0 && E.legalSettles(st, p).length > 0;
  const missing = (st, p, cost) => cost.map((c, r) => Math.max(0, c - st.players[p].res[r]));
  function goals(st, p) {
    const out = []; if (canTown(st, p)) out.push(COST.settle); if (canCity(st, p)) out.push(COST.city);
    if (!out.length) out.push(COST.road);
    return out.sort((a, b) => E.sum(missing(st, p, a)) - E.sum(missing(st, p, b)));
  }
  const lacks = (st, p) => goals(st, p).map(c => missing(st, p, c)).find(m => E.sum(m) > 0) || null;
  // the card kind most wanted now, of those the bank still has
  function wanted(st, p) { const L = [0, 1, 2, 3, 4].filter(r => st.bank[r] > 0), m = goals(st, p).map(c => missing(st, p, c)), h = st.players[p].res; return best(L, r => m.reduce((a, x, i) => a + (x[r] ? 3 - i : 0), 0) - 0.1 * h[r]); }
  // the card kind that is missed least
  function spare(st, p, kinds) { const h = st.players[p].res, c = goals(st, p)[0]; return best(kinds, r => h[r] - 2.5 * c[r] + 0.01 * r); }
  const leader = (st, p, list) => best(list, q => E.publicVP(st, q) * 2 + Math.min(4, cards(st, q)) * 0.5);
  // points p would show with gold g
  const marks = (st, p, g) => { const s = copy({ gold: S(st).gold }); s.gold[p] = g; return F.wealth({ x: { tb: s }, rules: st.rules, players: st.players }, p).reduce((a, r) => a + r[1], 0); };

  // ------------------------------------------------------------ roads: how useful is edge e for p
  function roadWorth(st, p, e) {
    const g = E.geo(st), w = AI.weights(st, 'hard'); let s = 0;
    for (const v of g.E[e].v) if (E.farEnough(st, v) && !g.V[v].edges.some(f => f !== e && st.eOwner[f] === p)) s = Math.max(s, spotWorth(st, p, v, 'hard', null, w));
    if (!s) for (const v of g.E[e].v) if (st.vOwner[v] < 0) for (const u of g.V[v].adj) if (E.farEnough(st, u)) s = Math.max(s, 0.5 * spotWorth(st, p, u, 'hard', null, w));
    if (S(st).rivers && g.E[e].hexes.some(h => F.riverTiles(st).includes(h))) s += 2;
    if (S(st).caravans && S(st).caravans.wagons.some(x => x.e === e)) s += 2;
    return s;
  }
  function endOfBranch(st, p, e) { // a road nobody needs: few own roads next to it
    const g = E.geo(st); return g.E[e].v.reduce((a, v) => a + g.V[v].edges.filter(f => f !== e && st.eOwner[f] === p).length + (st.vOwner[v] === p ? 2 : E.farEnough(st, v) ? 2 : 0), 0);
  }

  // ------------------------------------------------------------ caravans
  function wagonWorth(st, p, w) {
    const g = E.geo(st), lead = Math.max(...F.real(st).map(q => E.publicVP(st, q))); let s = 0;
    for (const v of [w.from, w.to]) { const o = st.vOwner[v]; if (o >= 0 && F.wagonsAt(st, v) === 1) s += o === p ? 10 : -10 - (E.publicVP(st, o) === lead ? 3 : 0); }
    if (st.eOwner[w.e] === p) s += 2; else if (st.eOwner[w.e] >= 0) s -= 1;
    if (w.to >= 0) { const o = st.vOwner[w.to]; if (o === p && F.wagonsAt(st, w.to) === 0) s += 4; else if (o >= 0 && o !== p) s -= 3; else if (g.V[w.to].adj.some(u => st.vOwner[u] === p)) s += 3; }
    return s;
  }
  function bid(st, p, d, lvl, rng) {
    const L = F.places(st), a = L.map(w => wagonWorth(st, p, w)), avg = a.reduce((x, y) => x + y, 0) / a.length;
    let n = lvl === 'easy' ? Math.floor(rng() * 2) : Math.min(3, Math.floor((Math.max(...a) - avg) / 4));
    const R = st.players[p].res, c = goals(st, p)[0], out = { t: 'tb.bid', s: 0, w: 0 }, free = r => Math.max(0, R[r] - (r === 2 ? out.s : out.w) - (n >= 2 ? 0 : c[r]));
    while (n-- > 0) { const s = free(2), w = free(3); if (s <= 0 && w <= 0) break; if (s >= w) out.s++; else out.w++; }
    out.s = Math.min(out.s, R[2]); out.w = Math.min(out.w, R[3]); return out;
  }
  function vote(st, p, d) {
    const L = F.places(st).slice().sort((a, b) => wagonWorth(st, p, b) - wagonWorth(st, p, a)), by = {}; d.on.forEach(o => { const k = o.e + ':' + o.from; by[k] = (by[k] || 0) + d.votes[o.p]; });
    const top = Math.max(0, ...Object.values(by)), wins = w => (by[w.e + ':' + w.from] || 0) + d.votes[p] > top;
    const w = L.slice(0, 2).find(x => wagonWorth(st, p, x) > 0 && wins(x)) || L[0]; return { t: 'tb.vote', e: w.e, from: w.from };
  }

  // ------------------------------------------------------------ barbarian attack
  const coastOf = st => D.ATTACK[st.rules.big ? 1 : 0].coast;
  const edgesOf = (st, h) => [0, 1, 2, 3, 4, 5].map(i => E.edgeOf(E.geo(st), h, i));
  const onTile = (st, h) => { const e = edgesOf(st, h); return S(st).attack.knights.filter(k => e.includes(k.e)); };
  const ownAt = (st, p, h) => E.geo(st).hexVerts[h].reduce((a, v) => a + (st.vOwner[v] === p ? st.vLevel[v] : 0), 0);
  // how much barbarians on tile h hurt p (its own buildings there, minus those of the others)
  const pain = (st, p, h) => { let s = 0; for (const v of E.geo(st).hexVerts[h]) { const o = st.vOwner[v]; if (o === p) s += st.vLevel[v]; else if (o >= 0) s -= st.vLevel[v] * 0.35; } return s * (1 + pips(st.hexNum[h]) * 0.3); };
  const prize = (st, p, h) => { const b = S(st).attack.barb[h]; return b ? b * 2 + ownAt(st, p, h) * (b >= 3 ? 3 : 1) : 0; };
  function march(st, p, d, lvl) {
    const L = E.legal(st, p).filter(m => m.t === 'tb.march'), go = L.filter(m => !m.done), done = L.find(m => m.done), A = S(st).attack;
    const mine = go.length ? [...new Set(go.map(m => m.k))] : [];
    const settled = k => coastOf(st).some(h => A.barb[h] > 0 && edgesOf(st, h).includes(k) && onTile(st, h).length <= A.barb[h] + 1 && prize(st, p, h) > 0); // stands where it is needed
    const free = mine.filter(k => F.castleEdge(st, k) || !settled(k));
    // the tile that is worth most for the knights it still needs
    const plans = [];
    for (const h of coastOf(st)) {
      const need = A.barb[h] + 1 - onTile(st, h).length; if (!A.barb[h] || need < 1) continue;
      const E6 = edgesOf(st, h), can = free.filter(k => !E6.includes(k) && go.some(m => m.k === k && E6.includes(m.e)));
      if (!can.length) continue;
      plans.push({ h, need, s: prize(st, p, h) / need * (can.length >= need ? 2 : 1), E6, can });
    }
    const t = best(plans, x => x.s);
    if (t) {
      const o = go.filter(m => t.can.includes(m.k) && t.E6.includes(m.e)), cheap = o.filter(m => !m.w), wheat = lvl !== 'easy' && t.can.length >= t.need;
      const m = best(cheap.length ? cheap : wheat ? o : [], x => coastOf(st).filter(h => A.barb[h] > 0 && edgesOf(st, h).includes(x.e)).length); if (m) return m;
    }
    if (done) return done;
    // a castle knight has to leave: to the edge between two coast tiles, the more barbarians the better
    const must = go.filter(m => F.castleEdge(st, m.k)), cheap = must.filter(m => !m.w);
    return best(cheap.length ? cheap : must, m => E.geo(st).E[m.e].hexes.reduce((a, h) => a + (coastOf(st).includes(h) ? 1 + A.barb[h] + ownAt(st, p, h) * 0.5 : 0), 0));
  }
  function knightSpot(st, p, L) {
    const A = S(st).attack;
    return best(L, m => coastOf(st).reduce((a, h) => { if (!edgesOf(st, h).includes(m.e)) return a; const need = A.barb[h] + 1 - onTile(st, h).length; return a + 1 + ownAt(st, p, h) * 0.5 + (A.barb[h] && need > 0 ? prize(st, p, h) / need : 0); }, 0));
  }

  // ------------------------------------------------------------ traders: the cheapest way for p's wagon to a trade tile it has business at
  function route(st, p, barbs) {
    const T = S(st).traders, N = F.net(st), dist = new Array(N.nV + N.T.tiles.length).fill(Infinity), via = dist.map(() => -1), seen = dist.map(() => false), from = T.wagon[p];
    dist[from] = 0;
    for (;;) {
      let u = -1; for (let i = 0; i < dist.length; i++) if (!seen[i] && dist[i] < Infinity && (u < 0 || dist[i] < dist[u])) u = i;
      if (u < 0) break; seen[u] = true; if (u >= N.nV && u !== from) continue; // a middle ends the journey
      for (const id of N.at[u]) { const c = F.stepCost(st, p, id), v = N.ends[id][0] === u ? N.ends[id][1] : N.ends[id][0]; if (c.gold > S(st).gold[p]) continue; const d = dist[u] + (barbs === false && T.barb.includes(id) ? c.mp - 2 : c.mp) + 0.5 * c.gold; if (d < dist[v]) { dist[v] = d; via[v] = id; } }
    }
    const load = T.load[p]; let t = -1, ts = Infinity;
    N.T.tiles.forEach((q, c) => {
      if (N.nV + c === from) return;
      const good = load ? D.WANTS[q.k].includes(load) : T.piles[q.k] === undefined || (T.piles[q.k].length === undefined ? T.piles[q.k] : T.piles[q.k].length) > 0;
      const s = dist[N.nV + c]; if (good && s < ts) { ts = s; t = N.nV + c; }
    });
    if (t < 0) return null;
    const ids = []; for (let v = t; v !== from;) { const id = via[v]; ids.unshift(id); v = N.ends[id][0] === v ? N.ends[id][1] : N.ends[id][0]; }
    return { t, ids, cost: ids.reduce((a, id) => a + F.stepCost(st, p, id).mp, 0) };
  }
  function drive(st, p, d, lvl) {
    const L = F.wagonMoves(st, p, d), T = S(st).traders, N = F.net(st), swift = L.find(m => m.swift), end = swift && lvl !== 'easy' ? { t: 'tb.wagon2', swift: 1 } : { t: 'tb.wagon2', stay: 1 };
    if (d.over) return end;
    const r = route(st, p); if (!r || !r.ids.length) return end;
    const id = r.ids[0], b = T.barb.indexOf(id);
    if (b >= 0) { const off = L.find(m => m.off === b); if (off) return Object.assign({ t: 'tb.wagon2' }, off); }
    if (r.cost > d.mp && r.cost <= d.mp + 2 && L.some(m => m.wheat)) return { t: 'tb.wagon2', wheat: 1 };
    const at = T.wagon[p], to = N.ends[id][0] === at ? N.ends[id][1] : N.ends[id][0];
    return L.some(m => m.to === to) ? { t: 'tb.wagon2', to } : end;
  }
  function barbSpot(st, p, L) { // onto the leader's road, and never on my own way
    const own = route(st, p), way = new Set(own ? own.ids : []), T = S(st).traders, rob = st.phase === 'tb.barb';
    const lead = {}; F.real(st).forEach(q => { lead[q] = E.publicVP(st, q); });
    const theirs = {}; for (const q of others(st, p)) { const r = T.wagon[q] >= 0 ? route(st, q) : null; if (r) for (const id of r.ids) theirs[id] = (theirs[id] || 0) + 1 + lead[q] * 0.1; }
    const pay = {}, score = e => { if (pay[e] !== undefined) return pay[e]; const o = F.roadOwner(st, e); let s = way.has(e) ? -8 : 0; if (o === p) s -= 4; else if (o >= 0 && F.real(st).includes(o)) s += lead[o] * 0.3 + (rob && cards(st, o) > 0 ? 3 : 0); return (pay[e] = s + (theirs[e] || 0)); };
    return best(L, m => score(m.e) + (m.b === undefined ? 0 : way.has(T.barb[m.b]) ? 3 : F.roadOwner(st, T.barb[m.b]) === p ? 1.5 : 0));
  }

  // ------------------------------------------------------------ answers in the phases of tb
  function answer(st, p, lvl, rng) {
    const L = E.legal(st, p).filter(m => m.t === st.phase), d = E.phaseData(st), any = () => L[Math.floor(rng() * L.length)];
    if (L.length === 1) return L[0];
    switch (st.phase.slice(3)) {
      case 'quake': return worst(L, m => endOfBranch(st, p, m.e));
      case 'give': { const r = spare(st, p, L.map(m => m.r)); return L.find(m => m.r === r); }
      case 'pick': { const r = wanted(st, p); return L.find(m => m.r === r) || L[0]; }
      case 'steal': return lvl === 'easy' ? any() : best(L, m => E.publicVP(st, m.from) * 2 + Math.min(4, cards(st, m.from)) * 0.5);
      case 'help': { const r = spare(st, p, [...new Set(L.map(m => m.r))]); return worst(L.filter(m => m.r === r), m => E.publicVP(st, m.to)); }
      case 'roads': return L.find(m => m.fix !== undefined) || best(L, m => (m.stop ? 0.1 : m.c !== undefined ? pathWorth(st, p, m) : roadWorth(st, p, m.e)));
      case 'neutral': {
        const q = F.other(st, p), dq = AI._x.distFrom(st, o => o === q), dp = AI._x.distFrom(st, o => o === p), w = AI.weights(st, 'hard'), g = E.geo(st);
        const v1 = v => (E.farEnough(st, v) ? AI.spotValue(st, v, w, null, 'hard') * ((dq[v] <= 1 ? 1 : dq[v] === 2 ? 0.5 : 0) - (dp[v] <= 2 ? 1.2 : 0)) : 0);
        return best(L, m => (m.v !== undefined ? v1(m.v) : g.E[m.e].v.reduce((a, v) => a + 0.3 * v1(v) + (st.vOwner[v] < 0 ? g.V[v].edges.reduce((x, f) => x + (st.eOwner[f] === q ? 1 : st.eOwner[f] === p ? -2 : 0), 0) : 0), 0)));
      }
      case 'back': { const c = goals(st, p)[0], h = st.players[p].res; return best(L, m => m.cards.reduce((a, n, r) => a + (n ? Math.min(n, h[r] - c[r]) * 2 - (h[r] - n < c[r] ? 2 : 0) : 0), 0)); }
      case 'swapFish': { const h = F.fishOf(st, p); return h[0] ? L.find(m => m.n === 1) : h[1] && h[2] < 7 && lvl !== 'easy' ? L.find(m => m.n === 2) : L.find(m => m.skip); }
      case 'bid': return bid(st, p, d, lvl, rng);
      case 'vote': return vote(st, p, d);
      case 'wagon': return lvl === 'easy' ? any() : best(L, m => { const w = F.places(st).find(x => x.e === m.e && x.from === m.from); return wagonWorth(st, p, w); });
      case 'knight': return lvl === 'easy' ? any() : knightSpot(st, p, L);
      case 'capture': return best(L, m => pain(st, p, m.h) + (S(st).attack.barb[m.h] >= 3 ? ownAt(st, p, m.h) * 3 : 0));
      case 'treason': return d.step < 2 ? best(L, m => (m.h < 0 ? 0 : pain(st, p, m.h) * S(st).attack.barb[m.h])) : worst(L, m => (m.skip ? 0 : pain(st, p, m.h) * (1 + S(st).attack.barb[m.h])));
      case 'march': return march(st, p, d, lvl);
      case 'barb': case 'push': return lvl === 'easy' ? any() : barbSpot(st, p, L);
      case 'wagon2': return drive(st, p, d, lvl);
    }
    return any();
  }
  function pathWorth(st, p, m) { // an inner path that joins a trade tile to my roads
    const N = F.net(st), id = N.nE + 6 * m.c + m.i, r = route(st, p); return (r && r.ids.includes(id) ? 6 : 2) - 2 * N.at[N.nV + m.c].filter(x => F.roadOwner(st, x) === p).length;
  }

  // ------------------------------------------------------------ special moves on the own turn (or in the extra build step)
  function special(st, p, lvl, rng) {
    const s = S(st), o = O(st), P = st.players[p], main = st.phase === 'main', goal = st.rules.vp, me = E.vp(st, p), has = k => main && !st.devUsed && E.playable(st, p, k) > 0;
    const lack = lacks(st, p), miss = lack ? E.sum(lack) : 0, ready = goals(st, p).some(c => c !== COST.road && E.sum(missing(st, p, c)) === 0), list = t => E.X.mods.tb.moves[t].list(st, p);
    const act = (t, m) => (m ? Object.assign({}, m, { t: 'tb.' + t }) : null);
    if (lvl === 'easy' && rng() < 0.35) return null;
    if (s.fish && main && s.fish.boot === p) { const b = best(list('boot'), m => E.publicVP(st, m.to)); if (b) return act('boot', b); }
    if (s.ev) { const b = list('repair'); if (b.length) return act('repair', b[0]); }
    if (has('tb.road') && E.X.mods.tb.cards['tb.road'].ok(st, p)) return { t: 'play', card: 'tb.road' };
    if (has('tb.knight')) return { t: 'play', card: 'tb.knight' };
    if (s.two && !s.fish && main) {
      if (list('sellKnight').length) { const q = F.other(st, p), k = P.knights, theirs = st.players[q].knights; if (st.army.p === p ? k - 1 >= 3 && k - 1 > theirs : theirs >= k + 2) return { t: 'tb.sellKnight' }; }
      const m = twoMoves(st, p); if (m) return m;
    }
    if (s.fish) { // fish: a card near the end, a road, the last missing card, a steal, the robber off
      const sum = F.fishSum(F.fishOf(st, p)), full = F.tokens(F.fishOf(st, p)) >= 6, dev = list('fishDev'), last = goal - me <= 3;
      if (dev.length && (last || sum >= 11 || full)) return { t: 'tb.fishDev' };
      if (miss === 1) { const r = lack.findIndex(x => x), c = list('fishCard').find(m => m.r === r); if (c) return act('fishCard', c); }
      const road = list('fishRoad'); if (road.length && !canTown(st, p) && E.settlesLeft(st, p) > 0) { const r = best(road, m => roadWorth(st, p, m.e)); if (roadWorth(st, p, r.e) > 3) return act('fishRoad', r); }
      if (list('fishRobber').length && E.geo(st).hexVerts[st.robber].reduce((a, v) => a + (st.vOwner[v] === p ? st.vLevel[v] * tilePips(st, st.robber) : 0), 0) >= 4) return { t: 'tb.fishRobber' };
      if (sum >= 6 || full) { const L = list('fishSteal').filter(m => cards(st, m.from) >= (full ? 1 : 4)); if (L.length) return act('fishSteal', { from: leader(st, p, L.map(m => m.from)) }); }
      if (full) { const c = list('fishCard').find(m => m.r === wanted(st, p)); if (c) return act('fishCard', c); }
    }
    if (s.gold) { // gold: finish a building; keep out of last place; turn heaps of one card into gold
      const left = 2 - s.goldBuys[p], g = s.gold[p], keep = s.traders ? 1 : 0;
      if (left > 0 && miss > 0) for (const c of goals(st, p)) {
        const m = missing(st, p, c), n = E.sum(m); if (!n || n > left || g - 2 * n < keep || (c === COST.road && lvl === 'easy')) continue;
        if (s.rivers && marks(st, p, g - 2 * n) < marks(st, p, g) && me + 1 + marks(st, p, g - 2 * n) - marks(st, p, g) < goal) continue;
        const r = m.findIndex((x, i) => x && st.bank[i] > 0); if (r >= 0) return { t: 'tb.goldBuy', r };
      }
      const c = goals(st, p)[0];
      for (const m of list('goldSell')) { const k = E.rate(st, p, m.r), gain = s.rivers ? marks(st, p, g + 1) - marks(st, p, g) : 0; if (P.res[m.r] - k >= c[m.r] && ((gain > 0 && !ready) || (E.sum(P.res) > 8 && !ready && P.res[m.r] >= k + 2))) return act('goldSell', m); }
    }
    if (s.rivers) { const L = list('bridge'); if (L.length && !ready) return act('bridge', best(L, m => roadWorth(st, p, m.e))); }
    if (s.attack) {
      const out = s.attack.knights.filter(k => k.p === p).length, danger = coastOf(st).some(h => s.attack.barb[h] >= 2 && ownAt(st, p, h) > 0);
      if (list('card').length && !ready && (out < 4 || danger || E.sum(P.res) > 6)) return { t: 'tb.card' };
    }
    if (s.traders) {
      if (list('upgrade').length && (s.traders.col[p] <= 3 ? !(ready && canTown(st, p)) : !ready || goal - me <= 1)) return { t: 'tb.upgrade' };
      if (E.affords(st, p, 'road') && E.roadsLeft(st, p) > 2 && !canTown(st, p) && lvl !== 'easy') { // a road under my wagon's way
        const r = route(st, p), N = F.net(st); if (r) for (const id of r.ids) if (F.roadOwner(st, id) < 0) {
          if (id < N.nE) { if (E.roadOk(st, p, id)) return { t: 'road', e: id }; } else { const x = F.innerPaths(st, p).find(m => N.nE + 6 * m.c + m.i === id); if (x) return act('path', x); }
        }
      }
    }
    return null;
  }
  const tilePips = (st, h) => (st.hexRes[h] === D.LAKE ? 6 : pips(st.hexNum[h]));
  function twoMoves(st, p) { // tokens: take two cards when it is cheap, or free my tile
    const T = S(st).two, q = F.other(st, p), n = F.price(st, p), M = E.X.mods.tb.moves; if (T.spent || T.tokens[p] < n) return null;
    if (st.robber >= 0 && M.chase.list(st, p).length === 1) { const lost = E.geo(st).hexVerts[st.robber].reduce((a, v) => a + (st.vOwner[v] === p ? st.vLevel[v] * pips(st.hexNum[st.robber]) : 0), 0); if (lost >= 3) return { t: 'tb.chase' }; }
    if (S(st).attack) { const L = M.chase.list(st, p), m = best(L.filter(x => S(st).attack.barb[x.from] >= 2), x => pain(st, p, x.from) - pain(st, p, x.to)); if (m && pain(st, p, m.from) > 3) return Object.assign({ t: 'tb.chase' }, m); }
    if (n === 1 && cards(st, q) >= 4 && cards(st, p) <= 7 && st.phase === 'main') return { t: 'tb.force' };
    return null;
  }

  // robber with two players: the neutral colours don't count
  function robTwo(st, p, lvl, rng) {
    const L = E.legal(st, p).filter(m => m.t === 'robber'); if (lvl === 'easy') return L[Math.floor(rng() * L.length)];
    return best(L, m => E.geo(st).hexVerts[m.h].reduce((a, v) => { const o = st.vOwner[v]; return a + (o < 0 || st.players[o].kind === 'none' ? 0 : (o === p ? -2.5 : 1) * st.vLevel[v] * tilePips(st, m.h)); }, 0) + (m.from >= 0 ? 4 : 0));
  }

  // the base computer's answer, made to fit: towns where they are worth most here, nothing that isn't allowed
  function base(next, st, p, lvl, rng) {
    let m = next();
    if (m && m.t === 'settle' && st.phase !== 'setup' && lvl !== 'easy') { const w = AI.weights(st, lvl), have = AI.prodOf(st, p); m = { t: 'settle', v: best(E.legalSettles(st, p), v => spotWorth(st, p, v, lvl, have, w)) }; }
    if (m && ['offer', 'answer', 'roll', 'end'].includes(m.t)) return m; // these the base computer gets right by itself
    if (works(st, p, m)) return m;
    if (lvl !== 'hard') { // it looks only for free corners and edges: ask the one that tries every legal building
      const s = Object.assign({}, st, { players: st.players.map((Q, i) => (i === p ? Object.assign({}, Q, { level: 'hard' }) : Q)) }); m = AI.choose(s, p, rng); if (works(st, p, m)) return m;
    }
    const L = E.legal(st, p); return L.find(x => x.t === 'end') || L.find(x => x.t === 'stop') || L.find(x => x.t === 'roll') || L[0];
  }

  module.exports = {
    choose(next, st, p, rng) {
      const lvl = st.players[p].level || 'medium', s = S(st);
      if (st.phase.startsWith('tb.')) return answer(st, p, lvl, rng);
      if (st.phase === 'setup' && O(st).scenario !== 'none') return setup(st, p, lvl, rng);
      if (st.phase === 'robber' && s.two) return robTwo(st, p, lvl, rng);
      if (st.phase === 'roll') {
        if (s.two && !s.fish) { const m = twoMoves(st, p); if (m && m.t === 'tb.chase') return m; }
        if (s.traders && !st.devUsed && E.playable(st, p, 'tb.knight') > 0 && lvl === 'hard' && st.players[p].knights >= 2 && st.army.p !== p) return { t: 'play', card: 'tb.knight' };
      }
      if (st.phase === 'main' || st.phase === 'build') { const m = special(st, p, lvl, rng); if (m) return m; }
      return base(next, st, p, lvl, rng);
    },
  };
})(typeof window !== 'undefined' ? window : globalThis);
