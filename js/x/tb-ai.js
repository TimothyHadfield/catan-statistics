// Computer player for the variants and scenarios (js/x/tb.js). It answers every phase of tb, uses its special moves, and
// leaves ordinary building, trading and robbing to the base computer (js/ai.js), checking that its answer is allowed here.
// It reads the board, public counts, its own hand and its own hidden things only.
(function (root) {
  'use strict';
  const node = typeof module !== 'undefined' && module.exports;
  const E = node ? require('../engine.js') : root.CatanEngine;
  const AI = node ? require('../ai.js') : root.CatanAI;
  if (node) require('./tb.js');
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

  // ============================================================ Hard: small nets that judge a position, and a search over the turn
  // lookH() is what the seat may know, as a state moves can be tried on; feats() describes it in numbers that mean the same in
  // every scenario and on both boards (dots, distances, points; never a tile or corner number). The nets are trained on the results
  // of the computer's own games (tools/x/ck-data.cjs --x tb, ck-train.cjs): their answer rises with the chance that p wins. turnH()
  // tries whole turns on copies, move after move, and plays the first move of the best one; the questions of tb (bids, knights,
  // wagons, barbarians ...) are answered the same way. Without a net the first version above plays (docs/expansions/tb-ai-log.md).
  const H = { W: 4, D: 6, MAX: 30, K: 3, EPS: 0.004, OFF: 0.03, ACC: 0.07, LEAD: 0.2, MAXOFF: 2, SETUP: 1, S1: 7, MS: 900, PT: 0.05, EARLY: 0.04, MW: 3, FMAX: 30 }; // K: turns whose end (wagon, knights) is looked at too; PT: a point in hand counts this much more than the net says; MS: only for a very slow phone; EARLY: a card before the roll must be this much better; MW, FMAX: the search over the knights' march
  const PIP = [0, 0, 1, 2, 3, 4, 5, 0, 5, 4, 3, 2, 1], KINDS = { K: 'K', 'tb.knight': 'K', R: 'R', 'tb.road': 'R', P: 'P', M: 'M', 'tb.swift': 'W', V: 'V' }, PRICE = { upgrade: D.TRACK.cost, bridge: [1, 2, 0, 0, 0], repair: [1, 1, 0, 0, 0] };
  const five = () => [0, 0, 0, 0, 0], clip = (x, a) => Math.max(-a, Math.min(a, x)), sig = z => 1 / (1 + Math.exp(-z)), logit = q => (q > 1 - 1e-9 ? 50 : q < 1e-9 ? -50 : Math.log(q / (1 - q)));
  const mean = L => { let s = 0, w = 0; for (const [k, v] of L) { s += k * sig(v); w += k; } return logit(s / w); }; // of chances to win, not of the net's own numbers
  const total = x => (typeof x === 'number' ? x : x[0] + x[1] + x[2] + (x.length > 3 ? x[3] + x[4] : 0)), size = x => (typeof x === 'number' ? x : x.length);
  function lookH(st, p) {
    const g = E.view(Object.assign({}, st, { hist: undefined, histVp: undefined, stats: undefined, log: [] })), P = g.players[p], M = st.players[p], s = S(g);
    P.res = M.res.slice(); P.dev = M.dev.slice(); P.fresh = M.fresh.slice(); P.vpCards = M.vpCards; g.stats = g.hist = g.histVp = null; g.seed = 1; g.log = [];
    if (s.fish) s.fish.have[p] = F.fishOf(st, p).slice(); return g;
  }
  // copies: fork() shares everything but the lists of its own, clone() is for moves the rules make (no events: effects() does those)
  function fork(g) { return { ...g, players: g.players.slice(), longest: { ...g.longest }, log: [], x: { ...g.x, tb: { ...S(g) } } }; }
  function clone(g) {
    const c = fork(g), s = S(c); c.players = g.players.map(Q => ({ ...Q, res: Array.isArray(Q.res) ? Q.res.slice() : Q.res, dev: Array.isArray(Q.dev) ? Q.dev.slice() : Q.dev, fresh: Array.isArray(Q.fresh) ? Q.fresh.slice() : Q.fresh }));
    for (const k of ['vOwner', 'vLevel', 'eOwner', 'bank']) c[k] = g[k].slice(); c.offered = (g.offered || []).slice(); c.army = { ...g.army }; c.build = null; c.discard = null; c.x.ask = []; c.x.at = []; c.x.trial = 1; delete c.x.rolled; delete c.x.pay;
    if (s.gold) { s.gold = s.gold.slice(); s.goldBuys = s.goldBuys.slice(); } if (s.harbour) s.harbour = { ...s.harbour }; if (s.ev) s.ev = { ...s.ev, broken: s.ev.broken.slice() };
    if (s.two) s.two = { ...s.two, tokens: s.two.tokens.slice() }; if (s.fish) s.fish = { ...s.fish, have: s.fish.have.map(a => (Array.isArray(a) ? a.slice() : a)), used: s.fish.used.slice() };
    if (s.rivers) s.rivers = { ...s.rivers, bridges: s.rivers.bridges.slice() }; if (s.caravans) s.caravans = { ...s.caravans, wagons: s.caravans.wagons.slice() };
    if (s.attack) s.attack = { ...s.attack, barb: s.attack.barb.slice(), pris: s.attack.pris.slice(), knights: s.attack.knights.map(k => ({ ...k })) };
    if (s.traders) { const T = s.traders; s.traders = { ...T, barb: T.barb.slice(), inner: T.inner.slice(), wagon: T.wagon.slice(), col: T.col.slice(), load: T.load.slice(), done: T.done.slice(), piles: { ...T.piles } }; }
    return c;
  }
  function paidTokens(c, p, n) { const T = S(c).two; if (!T || S(c).fish || p > 1) return; const k = Math.min(n, T.stock); T.stock -= k; T.tokens[p] += k; }
  function effects(c, p, m) { // what the rules do by themselves after a building move
    const s = S(c), g = E.geo(c), river = L => s.rivers && L.some(h => boardOf(c).river[h]); const t = m.t;
    if (t === 'road' || t === 'tb.fishRoad') { if (river(g.E[m.e].hexes)) s.gold[p]++; return; }
    if (t !== 'settle' && t !== 'city') return; F.countHarbours(c); if (s.caravans) s.caravans.built = true; if (s.attack) s.pend = (s.pend || 0) + 1; // the attack itself is rolled in judgeH
    if (t === 'settle') { const B = boardOf(c); if (river(g.V[m.v].hexes)) s.gold[p]++; if (s.two && !s.fish) paidTokens(c, p, B.coin[m.v]); }
  }
  function after(g, p, ...moves) { // a copy after p's moves, as if it were p's own turn; null if one isn't legal
    const c = clone(g); c.real = turnOf(g); c.phase = 'main'; c.turn = p; try { for (const m of moves) { if (c.phase !== 'main') return c.phase === 'over' ? c : null; E.apply(c, p, m); effects(c, p, m); } } catch (e) { return null; } return c;
  }

  // ------------------------------------------------------------ the table in numbers
  const BOARDS = new WeakMap(), DY = new Int8Array(200), DQ = new Int16Array(400);
  function boardOf(g) { // what never changes in a game, kept by its list of tiles
    let B = BOARDS.get(g.hexRes); if (B) return B; const geo = E.geo(g), T = E.tables(geo), s = S(g), nV = geo.V.length, nE = geo.E.length, nH = g.hexRes.length, big = g.rules.big ? 1 : 0;
    B = { geo, T, nV, nE, nH, pip: g.hexNum.map((n, h) => (g.hexRes[h] >= 0 ? PIP[n] + (s.rivers && s.rivers.twelve === h ? 1 : 0) : 0)), spot: new Float64Array(nV), plus: new Float64Array(nV), fish: new Float64Array(nV), coin: new Int8Array(nV), port: new Int8Array(nV).fill(-1), shut: new Uint8Array(nE), river: new Uint8Array(nH), coast: null, sides: null, net: null, site: [] };
    for (const t of g.ports) for (const v of geo.E[t.e].v) { B.port[v] = t.type === 'any' ? 5 : E.RES.indexOf(t.type); B.plus[v] += 1; }
    if (s.rivers) { F.riverTiles(g).forEach(h => { B.river[h] = 1; }); B.site = F.sites(g); B.site.forEach(e => { B.shut[e] = 1; }); }
    if (s.traders) { B.net = F.net(g); B.net.closed.forEach(e => { B.shut[e] = 1; }); }
    if (s.attack) { B.coast = D.ATTACK[big].coast; B.sides = geo.HEXES.map((_, h) => [0, 1, 2, 3, 4, 5].map(i => E.edgeOf(geo, h, i))); B.keep = D.ATTACK[big].castle; }
    if (s.fish) { F.grounds(g).forEach((q, i) => { for (const v of q.c) B.fish[v] += PIP[s.fish.spots[i].n]; }); for (const l of s.fish.lakes) for (const v of geo.hexVerts[l.h]) for (const n of l.nums) B.fish[v] += PIP[n]; }
    for (let v = 0; v < nV; v++) { const L = geo.V[v].hexes, R = L.map(h => g.hexRes[h]), trade = R.some(r => r <= D.CASTLE && r >= D.GLASS); for (const h of L) B.spot[v] += B.pip[h]; B.plus[v] += 0.5 * B.fish[v] + (s.rivers && L.some(h => B.river[h]) ? 1.5 : 0) + (s.traders && trade ? 1.5 : 0); B.coin[v] = (L.length < 3 ? 1 : 0) + (R.some(r => r === -1 || r === D.SWAMP || r === D.OASIS) ? 2 : 0) + (s.traders && trade ? 1 : 0); }
    BOARDS.set(g.hexRes, B); return B;
  }
  const Z = { town: new Int8Array(8), city: new Int8Array(8), prod: new Float64Array(40), rob: new Float64Array(8), gone: new Float64Array(8), fish: new Float64Array(8), cover: new Int32Array(8), port: new Int32Array(8), harb: new Int8Array(8), vp: new Int16Array(8), road: new Int8Array(8), loss: new Int8Array(8), two: new Int8Array(8), one: new Int8Array(8), rich: 0, poor: 0, n: 0 }, ZA = ['town', 'city', 'prod', 'rob', 'gone', 'fish', 'cover', 'port', 'harb', 'vp', 'road', 'loss', 'two', 'one'], WAG = new Int8Array(200), SHUTH = new Uint8Array(64);
  function scan(g, B) {
    const n = g.players.length, s = S(g), { hexes, W } = B.T, O = g.vOwner; for (const k of ZA) Z[k].fill(0); Z.n = 0; for (let q = 0; q < n; q++) if (g.players[q].kind !== 'none') Z.n++;
    if (s.attack) for (let h = 0; h < B.nH; h++) SHUTH[h] = s.attack.barb[h] >= 3 ? 1 : 0; if (s.caravans) { WAG.fill(0); for (const w of s.caravans.wagons) { WAG[w.from]++; WAG[w.to]++; } }
    for (let v = 0; v < B.nV; v++) {
      const o = O[v]; if (o < 0) continue; const l = g.vLevel[v]; if (l === 2) Z.city[o]++; else Z.town[o]++; let alive = 0;
      for (let j = v * W; j < v * W + W; j++) { const h = hexes[j]; if (h < 0) break; const x = B.pip[h] * l; if (s.attack && SHUTH[h]) { Z.gone[o] += x; continue; } alive = 1; if (!x) continue; if (h === g.robber) { Z.rob[o] += x; continue; } Z.prod[o * 5 + g.hexRes[h]] += x; Z.cover[o] |= 1 << g.hexNum[h]; }
      Z.fish[o] += B.fish[v] * l; if (!alive) { Z.loss[o] += l; Z.vp[o] -= l; } else if (B.port[v] >= 0) { Z.port[o] |= 1 << B.port[v]; Z.harb[o] += l; }
      if (s.caravans) { if (WAG[v] >= 2) { Z.two[o]++; Z.vp[o]++; } else if (WAG[v]) Z.one[o]++; }
    }
    for (let e = 0; e < B.nE; e++) if (g.eOwner[e] >= 0) Z.road[g.eOwner[e]]++; if (s.traders) for (const o of s.traders.inner) if (o >= 0) Z.road[o]++;
    let hi = -1, lo = 999, c = 0; if (s.gold) for (let q = 0; q < n; q++) if (g.players[q].kind !== 'none') { const x = s.gold[q]; if (x > hi) { hi = x; c = 1; } else if (x === hi) c++; if (x < lo) lo = x; } Z.rich = c === 1 ? hi : 999; Z.poor = lo;
    for (let q = 0; q < n; q++) {
      if (g.players[q].kind === 'none') continue; Z.vp[q] += Z.town[q] + 2 * Z.city[q] + (g.longest.p === q ? 2 : 0) + (g.army.p === q ? 2 : 0) + (s.harbour && s.harbour.p === q ? 2 : 0);
      if (s.rivers) Z.vp[q] += (s.gold[q] === Z.rich ? 1 : 0) - (s.gold[q] === lo ? 2 : 0); if (s.attack) Z.vp[q] += s.attack.pris[q] >> 1; if (s.traders) Z.vp[q] += s.traders.done[q] + (s.traders.col[q] >= 5 ? 1 : 0);
    }
  }
  function openAt(g, B, v) { // may a town stand here
    const O = g.vOwner, { adj, hexes, W } = B.T; if (O[v] >= 0) return false; for (let j = v * W; j < v * W + W; j++) if (adj[j] >= 0 && O[adj[j]] >= 0) return false;
    if (B.coast) for (let j = v * W; j < v * W + W; j++) if (hexes[j] >= 0 && SHUTH[hexes[j]]) return false; return true;
  }
  function spotVal(g, B, p, v) { let s = B.spot[v] + 0.5 + B.plus[v]; const { hexes, W } = B.T; for (let j = v * W; j < v * W + W; j++) { const h = hexes[j]; if (h < 0) break; if (B.pip[h] && Z.prod[p * 5 + g.hexRes[h]] === 0) s += 0.5 * B.pip[h] + 0.5; } return s; }
  function roadsOut(g, B, p, max) { // roads from p's pieces to every corner, up to max; 9 = further
    const { edges, ends, W } = B.T, O = g.vOwner, R = g.eOwner, s = S(g), broken = s.ev ? s.ev.broken : null; let k = 0, stuck = false; DY.fill(9); const src = v => { if (DY[v]) { DY[v] = 0; DQ[k++] = v; } };
    for (let v = 0; v < B.nV; v++) if (O[v] === p) src(v);
    for (let e = 0; e < B.nE; e++) if (R[e] === p) { if (broken && broken.length && broken.includes(e)) { stuck = true; continue; } for (let i = 2 * e; i < 2 * e + 2; i++) if (O[ends[i]] < 0) src(ends[i]); }
    if (s.traders) { const N = B.net, I = s.traders.inner; for (let i = 0; i < I.length; i++) if (I[i] === p) { const v = N.ends[N.nE + i][0]; if (O[v] < 0) src(v); } }
    if (stuck) return true;
    for (let i = 0; i < k; i++) { const v = DQ[i], dv = DY[v]; if (dv >= max) break; if (O[v] >= 0 && O[v] !== p) continue; for (let j = v * W; j < v * W + W; j++) { const e = edges[j]; if (e < 0 || B.shut[e] || R[e] >= 0) continue; if (B.coast) { const L = B.geo.E[e].hexes; if (SHUTH[L[0]] || (L.length > 1 && SHUTH[L[1]])) continue; } const u = ends[2 * e] === v ? ends[2 * e + 1] : ends[2 * e]; if (DY[u] > dv + 1) { DY[u] = dv + 1; DQ[k++] = u; } } }
    return false;
  }
  // the cheapest way for q's wagon to a trade tile it has business at: movement, tolls and barbarians on it
  const RC = new Int16Array(200), RM = new Int16Array(200), RG = new Int8Array(200), RB = new Int8Array(200), RV = new Int16Array(200), RQ = new Int16Array(4000), RT = { t: -1, mp: 0, gold: 0, barb: 0 };
  function wayH(g, B, q) {
    const T = S(g).traders, N = B.net, from = T.wagon[q], rich = S(g).gold[q] > 0; RT.t = -1; if (from < 0) return RT; const m = N.nV + N.T.tiles.length; for (let i = 0; i < m; i++) RC[i] = 999; RC[from] = RM[from] = RG[from] = RB[from] = 0; let a = 0, b = 1; RQ[0] = from;
    while (a < b && b < 3900) {
      const u = RQ[a++], cu = RC[u]; if (u >= N.nV && u !== from) continue; const L = N.at[u];
      for (let i = 0; i < L.length; i++) { const id = L[i], o = id < N.nE ? g.eOwner[id] : T.inner[id - N.nE], road = o >= 0 && !(id < N.nE && S(g).ev && S(g).ev.broken.includes(id)), toll = road && o !== q ? 1 : 0; if (toll && !rich) continue; const bb = T.barb.includes(id) ? 1 : 0, mp = (road ? 1 : 2) + 2 * bb, c = cu + 2 * mp + toll, v = N.ends[id][0] === u ? N.ends[id][1] : N.ends[id][0]; if (c < RC[v]) { RC[v] = c; RM[v] = RM[u] + mp; RG[v] = RG[u] + toll; RB[v] = RB[u] + bb; RV[v] = u; RQ[b++] = v; } }
    }
    const load = T.load[q]; let bc = 999; N.T.tiles.forEach((x, c) => { const v = N.nV + c; if (v === from || RC[v] >= bc) return; if (load ? D.WANTS[x.k].includes(load) : size(T.piles[x.k]) > 0) { bc = RC[v]; RT.t = v; } });
    if (RT.t >= 0) { RT.mp = RM[RT.t]; RT.gold = RG[RT.t]; RT.barb = RB[RT.t]; } return RT;
  }
  const COSTS = { settle: [1, 1, 1, 1, 0], city: [0, 0, 0, 2, 3], dev: [0, 0, 1, 1, 1], road: [1, 1, 0, 0, 0] }, RATE = [4, 4, 4, 4, 4], setRates = m => { for (let r = 0; r < 5; r++) RATE[r] = m >> r & 1 ? 2 : m >> 5 & 1 ? 3 : 4; };
  let X = new Float64Array(500), fi = 0; const put = x => { X[fi++] = x; }, zeros = n => { for (let i = 0; i < n; i++) X[fi++] = 0; }, flag = b => { X[fi++] = b ? 1 : 0; };
  function reachFor(cost, res, gold, ok) { // how far the hand is from it: cards missing, and what is still missing after swaps and two gold buys
    if (!ok) { zeros(4); return; } let all = 0, miss = 0, tr = 0; for (let r = 0; r < 5; r++) { const c = cost[r]; all += c; if (res[r] < c) miss += c - res[r]; else tr += Math.floor((res[r] - c) / RATE[r]); }
    const rest = Math.max(0, miss - tr - Math.min(2, gold >> 1)); put(1); put(1 - miss / all); put(1 - rest / all); flag(!rest);
  }
  const NF = 276;
  // what seat p may know, as numbers. R1 = rolls until p can act again (its own next roll included)
  function feats(g, p, R1, out) {
    const s = S(g), o = O(g), P = g.players[p], res = P.res, goal = g.rules.vp, B = boardOf(g), at = p * 5, n = g.players.length, gold = s.gold ? s.gold[p] : 0; if (out) X = out; fi = 0;
    scan(g, B); const boot = s.fish && s.fish.boot === p ? 1 : 0, need = goal + boot - Z.vp[p] - P.vpCards, tot = res[0] + res[1] + res[2] + res[3] + res[4]; setRates(Z.port[p]);
    put(need / 10); flag(need <= 1); flag(need <= 2); flag(need <= 3); flag(need <= 5);
    const towns = 5 - Z.town[p], lim = 15 + (s.rivers ? s.rivers.bridges.filter(e => g.eOwner[e] === p).length : 0) - Z.road[p], canC = Z.town[p] > 0 && Z.city[p] < 4; put(Z.town[p] / 5); put(Z.city[p] / 4); flag(towns > 0); flag(canC); put(Z.road[p] / 15); flag(lim > 0);
    let sumR = 0, kinds = 0, best = 0; for (let r = 0; r < 5; r++) { const x = Z.prod[at + r]; put(x / 10); sumR += x; if (x > 0) kinds++; if (RATE[r] === 2 && x > best) best = x; }
    put(sumR / 30); put(kinds / 5); flag(kinds === 5); let cov = 0; for (let i = 2; i <= 12; i++) if (Z.cover[p] >> i & 1) cov += PIP[i]; put(cov / 30); put(Z.rob[p] / 10); put(Z.gone[p] / 10); flag(Z.port[p] >> 5 & 1); put(best / 10); put(Z.port[p] & 31 ? 1 : 0);
    for (let r = 0; r < 5; r++) put(res[r] / 4); for (let r = 0; r < 5; r++) flag(res[r] > 0); flag(res[3] >= 2); flag(res[4] >= 2); flag(res[4] >= 3);
    put(tot / 10); put(Math.max(0, tot - 7) / 5); flag(tot > 7); put(tot > 7 ? (1 - Math.pow(5 / 6, R1)) * (tot >> 1) / 5 : 0); put(Math.max(0, tot + sumR * R1 / 36 - 7) / 5);
    // cards, knights, longest road
    let k = 0, rb = 0, yp = 0, mo = 0, sw = 0; for (const c of P.dev) { const t = KINDS[c]; if (t === 'K') k++; else if (t === 'R') rb++; else if (t === 'P') yp++; else if (t === 'M') mo++; else if (t === 'W') sw++; } put(k / 3); put(rb); put(yp); put(mo); put(sw); put(P.vpCards / 3); put(size(g.deck) / 25);
    let kt = 0, lt = 0; const RL = g.roadLen || []; for (let q = 0; q < n; q++) if (q !== p) { if (g.players[q].knights > kt) kt = g.players[q].knights; if ((RL[q] || 0) > lt) lt = RL[q]; }
    const army = g.army.p === p, lng = g.longest.p === p, ml = RL[p] || 0; put(P.knights / 5); flag(army); put(army ? 0 : clip(Math.max(3, g.army.size + 1) - P.knights, 4) / 4); put(clip(P.knights - kt, 4) / 4); put(ml / 10); flag(lng); put(lng || s.traders ? 0 : clip(Math.max(5, g.longest.len + 1) - ml, 5) / 5); put(s.traders ? 0 : clip(ml - lt, 5) / 5);
    // where a town could go
    const stuck = roadsOut(g, B, p, 3); let c0 = 0, c2 = 0, near = 0; const DOT = [0, 0, 0, 0]; for (let v = 0; v < B.nV; v++) { const d = DY[v]; if (d > 3 || !openAt(g, B, v)) continue; if (!d) c0++; if (d < 3) c2++; const x = spotVal(g, B, p, v); if (x > DOT[d]) DOT[d] = x; } for (let d = 1; d < 4; d++) if (DOT[d - 1] > DOT[d]) DOT[d] = DOT[d - 1];
    for (let d = 0; d < 4; d++) put(towns > 0 ? DOT[d] / 15 : 0); flag(towns > 0 && c0); put(Math.min(3, c0) / 3); put(Math.min(8, c2) / 8); for (let v = 0; v < B.nV; v++) if (g.vOwner[v] === p && g.vLevel[v] === 1 && B.spot[v] + 0.5 * B.fish[v] > near) near = B.spot[v] + 0.5 * B.fish[v]; put(canC ? near / 12 : 0);
    // the hand against the prices
    const col = s.traders ? s.traders.col[p] : 0; reachFor(COSTS.city, res, gold, canC); reachFor(COSTS.settle, res, gold, towns > 0 && c0 > 0); reachFor(COSTS.settle, res, gold, towns > 0 && !c0); reachFor(COSTS.road, res, gold, lim > 0); reachFor(COSTS.dev, res, gold, s.attack || size(g.deck) > 0);
    // the small variants
    flag(o.friendly); flag(s.harbour); if (s.harbour) { let top = 0; for (let q = 0; q < n; q++) if (q !== p && Z.harb[q] > top) top = Z.harb[q]; put(Z.harb[p] / 5); flag(s.harbour.p === p); flag(s.harbour.p >= 0 && s.harbour.p !== p); put(clip(Z.harb[p] - Math.max(top, 2), 3) / 3); } else zeros(4);
    flag(s.ev); flag(stuck); put(s.ev ? s.ev.broken.length / 4 : 0);
    if (s.two && !s.fish) { const q = 1 - p, pr = Z.vp[p] > Z.vp[q] ? 2 : 1; put(s.two.tokens[p] / 8); put(s.two.tokens[q] / 8); put(Math.min(3, Math.floor(s.two.tokens[p] / pr)) / 3); flag(pr === 2); } else zeros(4);
    // fish
    if (s.fish) { const h = s.fish.have[p], a = Array.isArray(h) ? h : (s.me && s.me.fish) || [0, 0, 0], sm = a[0] + 2 * a[1] + 3 * a[2], less = s.two && Z.vp[p] < Z.vp[1 - p] ? 1 : 0, t = a[0] + a[1] + a[2]; put(a[0] / 4); put(a[1] / 4); put(a[2] / 3); put(sm / 10); for (const c of [3, 4, 5, 7]) flag(sm >= c - less); put(Math.min(7, t) / 7); flag(t >= 7); put(Z.fish[p] / 15); flag(boot); flag(s.fish.boot >= 0 && !boot); put(Math.min(20, size(s.fish.pile)) / 20); } else zeros(14);
    // gold
    if (s.gold) { let hi = 0, lo = 99; for (let q = 0; q < n; q++) if (q !== p && g.players[q].kind !== 'none') { if (s.gold[q] > hi) hi = s.gold[q]; if (s.gold[q] < lo) lo = s.gold[q]; } put(Math.min(15, gold) / 10); flag(gold >= 1); flag(gold >= 2); flag(gold >= 4); flag(gold > hi); flag(gold <= lo); put(clip(gold - hi, 5) / 5); put(clip(gold - lo, 5) / 5); } else zeros(8);
    if (s.rivers) { const br = lim - 15 + Z.road[p]; let free = 0, can = 0; for (const e of B.site) if (g.eOwner[e] < 0) { free++; if (DY[B.T.ends[2 * e]] === 0 || DY[B.T.ends[2 * e + 1]] === 0) can++; } put(br / 3); put(free / 8); put(Math.min(3, can) / 3); reachFor(PRICE.bridge, res, gold, br < 3 && can > 0); } else zeros(7);
    // caravans
    if (s.caravans) { const C = s.caravans; let fr = 0, by = 0, rd = 0; const left = new Set(); for (const w of C.wagons) left.add(w.from); const front = v => { if (v < 0 || left.has(v)) return; if (g.vOwner[v] === p) fr++; else if (B.geo.V[v].adj.some(u => g.vOwner[u] === p)) by++; }; for (const w of C.wagons) { front(w.to); if (g.eOwner[w.e] === p) rd++; } for (const w of D.STARTS[g.rules.big ? 1 : 0]) if (!C.wagons.some(x => x.e === w.e)) front(w.from); put(1); put(Z.two[p] / 4); put(Z.one[p] / 4); put(fr / 2); put(by / 3); put(rd / 4); put(C.left / 25); } else zeros(7);
    // barbarian attack
    if (s.attack) {
      const A = s.attack, all = A.knights.filter(x => x.p === p); let home = 0, a1 = 0, a2 = 0, a3 = 0, full = 0, sumB = 0, r0 = 0, r1 = 0, r2 = 0, w = 0; for (const x of all) if (B.geo.E[x.e].hexes.some(h => B.keep.includes(h))) home++;
      for (const h of B.coast) { const b = A.barb[h]; sumB += b; if (b >= 3) full++; let l = 0; for (const v of B.geo.hexVerts[h]) if (g.vOwner[v] === p) l += g.vLevel[v]; if (b === 1) a1 += l; else if (b === 2) a2 += l; else if (b >= 3) a3 += l; if (!b) continue; let m = 0, t = 0; for (const x of A.knights) if (B.sides[h].includes(x.e)) { t++; if (x.p === p) m++; } const d = b + 1 - t; if (m) { if (d <= 0) r0 += b * m / t; else if (d === 1) r1 += b * m / t; else r2 += b * m / t; } else if (l) w += b; }
      put(1); put(A.pris[p] / 6); put(A.pris[p] % 2); put(all.length / 4); put(home / 3); put(a1 / 4); put(a2 / 4); put(a3 / 4); put(Z.loss[p] / 3); put(full / 6); put(sumB / 20); put(A.stock / 40); put(r0 / 3); put(r1 / 3); put(r2 / 3); put(w / 5);
    } else zeros(16);
    // traders
    if (s.traders) {
      const T = s.traders, l = T.load[p], mp = D.TRACK.mp[col], w = wayH(g, B, p); put(1); put(col / 5); flag(col >= 5); flag(!l); for (const x of ['sand', 'glass', 'marble', 'tools']) flag(l === x); put(T.done[p] / 6); flag(w.t >= 0); if (w.t >= 0) { put(w.mp / 20); put(Math.ceil(w.mp / mp) / 4); flag(w.mp <= mp); flag(w.mp <= mp + 2); put(Math.max(0, Math.ceil(w.mp / mp) - w.mp / mp)); put(w.gold / 3); put(w.barb / 2); } else zeros(7); let in1 = 0; for (const x of T.inner) if (x === p) in1++; put(in1 / 3); put((size(T.piles.castle) + size(T.piles.quarry) + size(T.piles.glass)) / 40); reachFor(PRICE.upgrade[Math.min(5, col + 1)], res, gold, col < 5);
    } else zeros(23);
    // the game
    put(R1 / 6); flag(R1 === Z.n); flag(Z.n === 2); flag(Z.n === 3); flag(Z.n >= 5); put(Math.min(1, g.turns / (25 * Z.n))); for (const x of ['none', 'fish', 'rivers', 'caravans', 'attack', 'traders']) flag(o.scenario === x);
    // the others, the one nearest to winning first
    let used = 0; for (let i3 = 0; i3 < 3; i3++) {
      let q = -1; for (let i = 1; i < n; i++) { const c = (p + i) % n; if (g.players[c].kind !== 'none' && !(used >> c & 1) && (q < 0 || Z.vp[c] > Z.vp[q])) q = c; } if (q < 0) { zeros(30); continue; } used |= 1 << q;
      const Q = g.players[q], nd = goal + (s.fish && s.fish.boot === q ? 1 : 0) - Z.vp[q]; let r5 = 0; for (let r = 0; r < 5; r++) r5 += Z.prod[q * 5 + r];
      put(1); put(nd / 10); flag(nd <= 1); flag(nd <= 2); flag(nd <= 4); put(r5 / 25); put(Z.rob[q] / 10); put(total(Q.res) / 10); put(size(Q.dev) / 4); put(Z.town[q] / 5); put(Z.city[q] / 4); put(Q.knights / 5); flag(g.army.p === q); put((RL[q] || 0) / 10); flag(g.longest.p === q); put(((q - turnOf(g) + n) % n) / n); put(Z.harb[q] / 5);
      if (s.fish) { const h = s.fish.have[q]; put(Math.min(7, typeof h === 'number' ? h : h[0] + h[1] + h[2]) / 7); put(Z.fish[q] / 15); } else zeros(2); if (s.gold) { put(Math.min(15, s.gold[q]) / 10); flag(s.gold[q] === Z.rich); flag(s.gold[q] === Z.poor); } else zeros(3); put(Z.one[q] / 4); put(Z.gone[q] / 10);
      if (s.attack) { let c = 0; for (const x of s.attack.knights) if (x.p === q) c++; put(s.attack.pris[q] / 6); put(c / 4); } else zeros(2);
      if (s.traders) { const T = s.traders, w = wayH(g, B, q), mp = D.TRACK.mp[T.col[q]]; put(T.col[q] / 5); put(T.load[q] ? 1 : 0); put(w.t >= 0 ? w.mp / 20 : 1); flag(w.t >= 0 && w.mp <= mp); } else zeros(4);
    }
    if (fi !== NF) throw new Error('feats: ' + fi + ' numbers, not ' + NF); return X;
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
  // the net in use, 16-bit numbers in base64 (tools/x/ck-embed.cjs --x tb writes this line)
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
  const turnOf = g => (g.real === undefined ? g.turn : g.real); // after() makes it p's turn for a moment, also in the build step
  const seatsOf = g => { let n = 0; for (const P of g.players) if (P.kind !== 'none') n++; return n; }, rollsTo = (g, p) => { const m = seatsOf(g), d = g.phase === 'roll' ? 0 : 1; return ((p - turnOf(g) - d + 2 * m) % m) + 1; }; // (the seats nobody plays are the last ones)
  function attacked(g, p, seed) { // a copy after the attacks that p's new towns set off, rolled from this seed
    const s = S(g), A = s.attack, c = fork(g), t = S(c), k = s.pend; t.pend = 0; t.attack = { ...A, barb: A.barb.slice() }; if (t.harbour) t.harbour = { ...s.harbour }; c.seed = seed; for (let i = 0; i < k; i++) F.attack(c, p); return c;
  }
  // how good the position is for p once it has done what it wants to do now
  function judgeH(g, p, R1) {
    const s = S(g), P = g.players[p], goal = g.rules.vp + (s.fish && s.fish.boot === p ? 1 : 0);
    if (s.pend) { if (turnOf(g) === p) { scan(g, boardOf(g)); if (Z.vp[p] + P.vpCards >= goal) return 50; } return mean([11, 222, 3333].map(x => [1, judgeH(attacked(g, p, x), p, R1)])); }
    const f = feats(g, p, R1 || rollsTo(g, p)), v = Z.vp[p] + P.vpCards; if (v < goal) return run(f) + H.PT * v; return turnOf(g) === p ? 50 : 4 + run(f);
  }

  // ------------------------------------------------------------ results that are left to chance
  const likely = (g, q) => { scan(g, boardOf(g)); const a = [0, 1, 2, 3, 4].map(r => Z.prod[q * 5 + r] + 0.5), t = E.sum(a); return a.map(x => x / t); };
  const gets = (g, p, r, k) => { const res = g.players[p].res.slice(); res[r] += k === undefined ? 1 : k; const c = fork(g); c.players[p] = { ...g.players[p], res }; return c; };
  function stealGain(g, p, q, v0) { // what an unknown card of q is worth to p
    const k = total(g.players[q].res); if (k < 1) return 0; const A = likely(g, q), c = fork(g); c.players[q] = { ...g.players[q], res: k - 1 }; return mean(A.map((a, r) => [a, judgeH(gets(c, p, r), p)])) - v0;
  }
  function poolOf(g, p) { // the kinds of cards that can still come, as far as p can tell
    const s = S(g), b = g.rules.big, o = s.traders ? (b ? { 'tb.knight': 22, 'tb.road': 6, 'tb.swift': 6, V: 3 } : { 'tb.knight': 16, 'tb.road': 3, 'tb.swift': 3, V: 3 }) : { K: b ? 20 : 14, V: 5, [s.ev ? 'tb.road' : 'R']: b ? 3 : 2, P: b ? 3 : 2, M: b ? 3 : 2 };
    for (const c of g.players[p].dev) if (o[c] > 0) o[c]--; const k = s.traders ? 'tb.knight' : 'K'; for (const Q of g.players) o[k] = Math.max(1, o[k] - Q.knights); return Object.keys(o).filter(c => o[c] > 0).map(c => [o[c], c]);
  }
  function drawn(c, p) { // c has paid for a card: { s, more }: the position with the likeliest one, and how much better or worse the draw is than that
    const kinds = poolOf(c, p), put1 = k => { const x = fork(c), Q = c.players[p]; x.deck = Math.max(0, size(c.deck) - 1); x.players[p] = { ...Q, dev: Q.dev.concat(k), fresh: Q.fresh.concat(k), vpCards: Q.vpCards + (k === 'V' ? 1 : 0) }; return x; };
    const top = kinds.slice().sort((a, b) => b[0] - a[0])[0][1], s = put1(top), v = judgeH(s, p), m = mean(kinds.map(([w, k]) => [w, k === top ? v : judgeH(put1(k), p)])); return { s, more: m - v };
  }
  function cardOf(c, p) { // the same for a card of the barbarian attack
    const s = S(c), A = s.attack, left = { K: 14, S: 4, C: 4, T: 4 }; for (const k of A.used) left[k]--; if (!(left.K + left.S + left.C + left.T)) Object.assign(left, { K: 14, S: 4, C: 4, T: 4 }); const B = boardOf(c), on = new Set(A.knights.map(k => k.e)), home = F.castleEdges(c).find(e => !on.has(e)), n = A.knights.filter(k => k.p === p).length;
    const x = f => { const y = fork(c), t = S(y); t.attack = { ...A, barb: A.barb.slice(), pris: A.pris.slice(), knights: A.knights.slice() }; t.gold = s.gold.slice(); f(t); return y; }, full = B.coast.filter(h => A.barb[h] > 0).sort((a, b) => pain(c, p, b) - pain(c, p, a));
    const K = x(t => { if (home !== undefined && n < 6) t.attack.knights.push({ p, e: home }); }), C = x(t => { if (full.length) { t.attack.barb[full[0]]--; t.attack.pris[p]++; } }), T = x(t => { t.gold[p] += 2; if (full.length) { t.attack.barb[full[0]]--; t.attack.stock++; } }), v = judgeH(K, p); return { s: K, more: mean([[left.K + left.S, v], [left.C, judgeH(C, p)], [left.T, judgeH(T, p)]].filter(y => y[0] > 0)) - v };
  }

  // ------------------------------------------------------------ robber, barbarians, free roads
  const topOf = (L, f) => { let b = L[0], bv = -1e9; for (const x of L) { const v = f(x); if (v > bv) { bv = v; b = x; } } return b; };
  const pick = (L, f) => { let b = null; for (const x of L) { const v = f(x); if (!b || v > b.v) b = { v, x }; } return b; };
  const movesOf = (g, p, w) => E.X.mods.tb.moves[w].list(g, p).map(m => Object.assign({ t: 'tb.' + w }, m));
  function robberH(g, p) { // { m, s: the robber there, more: the stolen card, v }
    const v0 = judgeH(g, p), gain = {}, G = boardOf(g).geo, L = []; let b = null; for (const h of E.robberHexes(g, p)) { const V = E.victims(g, p, h); for (const from of V.length ? V : [-1]) L.push({ h, from }); }
    for (const { h, from } of L) { if (from >= 0 && gain[from] === undefined) gain[from] = stealGain(g, p, from, v0); const s = fork(g); s.robber = h; let w = 0; for (const v of G.hexVerts[h]) if (g.vOwner[v] >= 0 && g.vOwner[v] !== p) w++; const more = (from >= 0 ? gain[from] : 0) + 0.001 * w, v = judgeH(s, p) + more; if (!b || v > b.v) b = { m: { t: 'robber', h, from }, s, more, v }; }
    return b;
  }
  function barbsH(g, p, rob, only) { // the same for a barbarian on the roads; rob: the owner of the road loses a card
    const T = S(g).traders, N = boardOf(g).net, free = N.ids.filter(id => !T.barb.includes(id)), sc = {}, add = (id, x) => { sc[id] = (sc[id] || 0) + x; }, mine = route(g, p), my = new Set(mine ? mine.ids : []), v0 = judgeH(g, p), gain = {}; let b = null;
    for (const q of others(g, p)) { const r = T.wagon[q] >= 0 ? route(g, q) : null; if (r) r.ids.forEach((id, i) => add(id, (2 + 0.2 * E.publicVP(g, q)) / (1 + 0.15 * i))); } for (const id of free) { const o = F.roadOwner(g, id); if (o >= 0 && o !== p && g.players[o].kind !== 'none' && rob && total(g.players[o].res) > 0) add(id, 1.5 + 0.1 * E.publicVP(g, o)); if (my.has(id)) add(id, -5); }
    const L = free.sort((x, y) => (sc[y] || 0) - (sc[x] || 0) || x - y).slice(0, 10);
    for (const k of only === undefined ? [0, 1, 2] : [only]) for (const e of L) { const o = F.roadOwner(g, e); let more = 0; if (rob && o >= 0 && o !== p && g.players[o].kind !== 'none') { if (gain[o] === undefined) gain[o] = stealGain(g, p, o, v0); more = gain[o]; } const s = fork(g), barb = T.barb.slice(); barb[k] = e; S(s).traders = { ...T, barb }; more += 0.002 * (sc[e] || 0); const v = judgeH(s, p) + more; if (!b || v > b.v) b = { k, e, s, more, v }; }
    return b;
  }
  function freeH(g, p, left) { // the best free road, path or repair: { m, s, v }; m null = none
    const own = !!(S(g).ev || S(g).traders), v0 = judgeH(g, p), fix = F.brokenOf(g, p), L = own ? fix.map(e => ({ fix: e })) : []; if (E.roadsLeft(g, p) > 0) { E.legalRoads(g, p).forEach(e => L.push({ e })); if (own) F.innerPaths(g, p).forEach(x => L.push(x)); }
    const K = L.map(m => { const c = clone(g); if (m.fix !== undefined) { const b = S(c).ev.broken; b.splice(b.indexOf(m.fix), 1); } else if (m.c !== undefined) S(c).traders.inner[6 * m.c + m.i] = p; else { c.eOwner[m.e] = p; E.updateLongest(c); effects(c, p, { t: 'road', e: m.e }); } return { m, s: c, v: judgeH(c, p) }; }).sort((a, b) => b.v - a.v); if (!K.length) return { m: null, s: g, v: v0 };
    if (left > 1) { for (const x of K.slice(0, 5)) { const y = freeH(x.s, p, left - 1); x.v = y.v; x.s = y.s; } return pick(K.slice(0, 5), x => x.v).x; } return K[0].v > v0 ? K[0] : { m: null, s: g, v: v0 };
  }

  // ------------------------------------------------------------ the end of the turn: a wagon's journey, the knights' march
  function arrived(g, p, c) { // the wagon has come to trade tile c: the mean over what lies on its pile
    const s = S(g), T = s.traders, k = boardOf(g).net.T.tiles[c].k, t = { ...T, load: T.load.slice(), done: T.done.slice(), piles: { ...T.piles } }, x = fork(g); let sold = false; S(x).traders = t;
    if (T.load[p] && D.WANTS[k].includes(T.load[p])) { sold = true; t.load[p] = null; t.done[p]++; S(x).gold = s.gold.slice(); S(x).gold[p] += D.TRACK.gold[T.col[p]]; } if (t.load[p] || size(T.piles[k]) < 1) return judgeH(x, p); t.piles[k] = size(T.piles[k]) - 1;
    const v = mean(D.GIVES[k].map(w => { const y = fork(x); S(y).traders = { ...t, load: t.load.slice() }; S(y).traders.load[p] = w; return [1, judgeH(y, p)]; })); return sold ? v + 0.002 : v;
  }
  function journey(g, p, d, deep) { // { v, m: the first move }
    const T = S(g).traders, N = boardOf(g).net, at = T.wagon[p], gold = S(g).gold[p], res = g.players[p].res, end = (v, toll, wheat) => { const c = fork(g), t = S(c); t.traders = { ...T, wagon: T.wagon.slice() }; t.traders.wagon[p] = v; if (toll) { t.gold = t.gold.slice(); t.gold[p] -= toll; } if (wheat) c.players[p] = { ...c.players[p], res: res.map((x, r) => (r === 3 ? x - 1 : x)) }; return v >= N.nV && v !== at ? arrived(c, p, v - N.nV) : judgeH(c, p); };
    let b = { v: end(at, 0, false), m: { stay: 1 } };
    if (!d.over) for (const wheat of !d.wheat && res[3] > 0 ? [false, true] : [false]) {
      const max = d.mp + (wheat ? 2 : 0), C = new Map([[at, { c: 0, mp: 0, t: 0, first: -1 }]]), Q = [at]; // label correcting: few corners are in reach
      for (let i = 0; i < Q.length && i < 2000; i++) { const u = Q[i], a = C.get(u); if (u >= N.nV && u !== at) continue; for (const id of N.at[u]) { const x = F.stepCost(g, p, id), mp = a.mp + x.mp, t = a.t + x.gold; if (mp > max || t > gold) continue; const v = N.ends[id][0] === u ? N.ends[id][1] : N.ends[id][0], c = 2 * mp + t, was = C.get(v); if (was && was.c <= c) continue; C.set(v, { c, mp, t, first: a.first < 0 ? v : a.first }); Q.push(v); } }
      for (const [v, a] of C) { if (v === at || (wheat && a.mp <= d.mp)) continue; const x = end(v, a.t, wheat) - (wheat ? H.EPS : 0) + 0.0005 * (max - a.mp); if (x > b.v) b = { v: x, m: wheat ? { wheat: 1 } : { to: a.first } }; }
    }
    if (deep && b.m.stay && d.steps > 0 && !g.devUsed && g.players[p].dev.filter(c => c === 'tb.swift').length > g.players[p].fresh.filter(c => c === 'tb.swift').length) { // the card for a second journey
      const c = fork(g), P = g.players[p], dev = P.dev.slice(); dev.splice(dev.indexOf('tb.swift'), 1); c.players[p] = { ...P, dev }; c.devUsed = true; const x = journey(c, p, { mp: D.TRACK.mp[T.col[p]], wheat: false, over: false, steps: 0, tried: [] }, false); if (x.v > b.v + H.EPS) b = { v: x.v, m: { swift: 1 } };
    }
    return b;
  }
  function driveH(g, p, d) {
    if (!d.over) { const off = F.wagonMoves(g, p, d).filter(m => m.off !== undefined); if (off.length) return Object.assign({ t: 'tb.wagon2' }, off[0]); } // trying costs nothing, and a barbarian that goes can go where it hurts
    return Object.assign({ t: 'tb.wagon2' }, journey(g, p, d, true).m);
  }
  function fought(g, p) { // the value once the fights of this turn are over (the die for the lost knights: three seeds)
    const s = S(g), A = s.attack, B = boardOf(g); if (!B.coast.some(h => A.barb[h] > 0 && A.knights.reduce((a, k) => a + (B.sides[h].includes(k.e) ? 1 : 0), 0) > A.barb[h])) return judgeH(g, p);
    return mean([5, 77, 901].map(seed => { const c = fork(g), t = S(c); c.seed = seed; t.attack = { ...A, barb: A.barb.slice(), pris: A.pris.slice(), knights: A.knights.slice() }; t.gold = s.gold.slice(); if (t.harbour) t.harbour = { ...s.harbour }; if (t.two) t.two = { ...s.two, tokens: s.two.tokens.slice() }; F.fights(c); return [1, judgeH(c, p)]; }));
  }
  function marchH(g, p, d, W, t0) { // { v, L: moves }; knights that may not stay at the castle go first
    const B = boardOf(g), side = new Map(); B.coast.forEach(h => B.sides[h].forEach(e => side.set(e, (side.get(e) || '') + h + ','))); const list = E.X.mods.tb.phases.march.list, start = { s: g, moved: d.moved, L: [] }; let b = null, beam = [start], left = H.FMAX;
    for (let k = 0; k < 12 && beam.length && left > 0; k++) {
      const kids = [], seen = new Set(); for (const x of beam) {
        if (left-- <= 0 || (b && Date.now() - t0 > H.MS)) { left = 0; break; } const M = list(x.s, p, { moved: x.moved }), A = S(x.s).attack; if (M.some(m => m.done)) { const v = x.v === undefined ? fought(x.s, p) : x.v; if (!b || v > b.v + (x.L.length ? H.EPS : 0)) b = { v, L: x.L }; }
        const G = new Map(); for (const m of M) { if (m.done) continue; const key = m.k + '/' + (side.get(m.e) || '') + '/' + m.w, free = m.k + '/' + (side.get(m.e) || '') + '/0'; if (!side.has(m.e) && !F.castleEdge(x.s, m.k)) continue; if ((side.get(m.k) || '') === (side.get(m.e) || '') && !F.castleEdge(x.s, m.k)) continue; if (!G.has(free) && !G.has(key)) G.set(key, m); else if (!m.w && G.has(m.k + '/' + (side.get(m.e) || '') + '/1')) { G.delete(m.k + '/' + (side.get(m.e) || '') + '/1'); G.set(key, m); } }
        for (const m of G.values()) { const c = fork(x.s), t = S(c); t.attack = { ...A, knights: A.knights.map(q => (q.e === m.k ? { ...q, e: m.e } : q)) }; if (m.w) c.players[p] = { ...c.players[p], res: c.players[p].res.map((y, r) => (r === 3 ? y - 1 : y)) }; const key = t.attack.knights.map(q => q.p + ':' + (side.get(q.e) || (F.castleEdge(c, q.e) ? 'c' : 'x'))).sort().join() + c.players[p].res[3]; if (seen.has(key)) continue; seen.add(key); kids.push({ s: c, moved: x.moved.concat(m.e), L: x.L.concat(Object.assign({ t: 'tb.march' }, m)), v: fought(c, p) }); }
      }
      kids.sort((a, c) => c.v - a.v); beam = kids.slice(0, W);
    }
    return b || { v: judgeH(g, p), L: beam.length && beam[0].L.length ? beam[0].L : [] };
  }
  function finished(g, p) { // the value of ending the turn here, with what comes after it
    const s = S(g); if (s.traders && s.traders.wagon[p] >= 0) return journey(g, p, { mp: D.TRACK.mp[s.traders.col[p]], wheat: false, over: false, steps: 1, tried: [] }, false).v;
    if (s.attack && s.attack.knights.some(k => k.p === p)) return marchH(s.pend ? attacked(g, p, 11) : g, p, { moved: [] }, 1, Date.now()).v; return judgeH(g, p);
  }

  // ------------------------------------------------------------ trade and build: move after move on copies, the best few go on
  function tradesFor(g, p, cost, goldFirst, inBuild) { // swaps that turn the hand into `cost`; null if impossible
    const s = S(g), res = g.players[p].res.slice(), bank = g.bank.slice(), out = [], rate = inBuild ? null : [0, 1, 2, 3, 4].map(r => E.rate(g, p, r)); let gold = s.gold ? s.gold[p] : 0, buys = s.gold ? s.goldBuys[p] : 2;
    for (let k = 0; k < 9; k++) {
      const miss = res.findIndex((x, r) => x < cost[r]); if (miss < 0) return out; if (bank[miss] < 1) return null; let give = -1, most = -1; if (rate) for (let r = 0; r < 5; r++) { const x = res[r] - cost[r] - rate[r]; if (r !== miss && x >= 0 && x + (rate[r] === 2 ? 2 : 0) > most) { most = x + (rate[r] === 2 ? 2 : 0); give = r; } }
      const buy = () => { if (gold < 2 || buys >= 2) return false; gold -= 2; buys++; res[miss]++; bank[miss]--; out.push({ t: 'tb.goldBuy', r: miss }); return true; }, swap = () => { if (give < 0) return false; res[give] -= rate[give]; bank[give] += rate[give]; res[miss]++; bank[miss]--; out.push({ t: 'bank', give, get: miss }); return true; };
      if (goldFirst ? buy() || swap() : swap() || buy()) continue; return null;
    }
    return null;
  }
  function buildsH(g, p) { // everything p could build, paid for or not: { m, cost }
    const out = [], s = S(g), put1 = (m, cost) => out.push({ m, cost });
    if (E.citiesLeft(g, p) > 0) g.vOwner.forEach((o, v) => { if (o === p && g.vLevel[v] === 1 && E.cityOk(g, p, v)) put1({ t: 'city', v }, COSTS.city); });
    if (E.settlesLeft(g, p) > 0) E.legalSettles(g, p).forEach(v => put1({ t: 'settle', v }, COSTS.settle)); const road = E.roadsLeft(g, p) > 0; if (road) E.legalRoads(g, p).forEach(e => put1({ t: 'road', e }, COSTS.road)); if (road && s.traders) F.innerPaths(g, p).forEach(x => put1({ t: 'tb.path', c: x.c, i: x.i }, COSTS.road));
    if (s.ev) F.brokenOf(g, p).forEach(e => put1({ t: 'tb.repair', e }, PRICE.repair)); if (s.traders && s.traders.col[p] < 5) put1({ t: 'tb.upgrade' }, PRICE.upgrade[s.traders.col[p] + 1]);
    if (s.rivers && s.rivers.bridges.filter(e => g.eOwner[e] === p).length < 3) { const B = boardOf(g); scan(g, B); roadsOut(g, B, p, 0); for (const e of B.site) if (g.eOwner[e] < 0 && (DY[B.T.ends[2 * e]] === 0 || DY[B.T.ends[2 * e + 1]] === 0)) put1({ t: 'tb.bridge', e }, PRICE.bridge); }
    if (s.attack) put1({ t: 'tb.card' }, COSTS.dev); else if (size(g.deck) > 0) put1({ t: 'buy' }, COSTS.dev); return out;
  }
  const keyOf = (g, p) => { const s = S(g); let k = g.players[p].res + '|' + g.players[p].dev + '|' + g.robber + '|' + (s.gold || '') + '|' + (s.two ? s.two.tokens : '') + '|' + (s.fish ? s.fish.have + '/' + s.fish.boot : '') + '|' + (s.pend || 0); for (let e = 0; e < g.eOwner.length; e++) if (g.eOwner[e] === p) k += e + ','; for (let v = 0; v < g.vOwner.length; v++) if (g.vOwner[v] === p) k += v + ':' + g.vLevel[v]; if (s.ev) k += s.ev.broken; if (s.attack) k += s.attack.barb + '/' + s.attack.pris + '/' + s.attack.knights.length; if (s.traders) k += s.traders.barb + '/' + s.traders.inner + s.traders.col[p]; return k; };
  const withDev = (g, p, card) => { const c = clone(g), P = c.players[p]; c.real = turnOf(g); P.dev.splice(P.dev.indexOf(card), 1); c.devUsed = true; if (KINDS[card] === 'K') { P.knights++; if (P.knights >= 3 && P.knights > c.army.size && c.army.p !== p) c.army = { p, size: P.knights }; else if (c.army.p === p) c.army.size = P.knights; } return c; };
  const pays = (g, p, cost) => { const c = clone(g); c.real = turnOf(g); cost.forEach((k, r) => { c.players[p].res[r] -= k; c.bank[r] += k; }); return c; };
  const spendsFish = (g, p, what) => { const c = clone(g), f = S(c).fish, use = F.fishPay(f.have[p], F.fishCost(g, p, what)); c.real = turnOf(g); use.forEach((k, i) => { f.have[p][i] -= k; f.used[i] += k; }); return c; };
  function knightOf(g, p, card) { const c = withDev(g, p, card), b = card === 'K' ? robberH(c, p) : barbsH(c, p, true); return b ? { m: { t: 'play', card }, tr: [], s: b.s, more: b.more } : null; }
  function chanceH(g, p, inBuild) { // the moves that are not a plain purchase: { m, tr, s, more }
    const s = S(g), P = g.players[p], out = [], add = (m, x, more) => { if (x) out.push({ m, tr: [], s: x, more: more || 0 }); }, real = L => L.forEach(m => add(m, after(g, p, m)));
    if (!inBuild && !g.devUsed) for (const card of new Set(P.dev)) {
      if (card === 'V' || card === 'tb.swift' || E.playable(g, p, card) < 1) continue;
      if (KINDS[card] === 'K') { const x = knightOf(g, p, card); if (x) out.push(x); } else if (KINDS[card] === 'R') { const x = freeH(withDev(g, p, card), p, 2); if (x.m) add({ t: 'play', card }, x.s); }
      else if (card === 'P') { for (let a = 0; a < 5; a++) for (let b = a; b < 5; b++) if (g.bank[a] >= (a === b ? 2 : 1) && g.bank[b] > 0) { const c = withDev(g, p, card); c.players[p].res[a]++; c.players[p].res[b]++; c.bank[a]--; c.bank[b]--; add({ t: 'play', card, r1: a, r2: b }, c); } }
      else if (card === 'M') { const L = others(g, p).map(q => [total(g.players[q].res), likely(g, q)]); for (let r = 0; r < 5; r++) { const c = withDev(g, p, card); c.players[p].res[r] += Math.round(L.reduce((a, [k, w]) => a + k * w[r], 0)); add({ t: 'play', card, r1: r }, c); } }
    }
    if (s.fish) {
      if (!inBuild && s.fish.boot === p) real(movesOf(g, p, 'boot')); real(movesOf(g, p, 'fishRobber')); real(movesOf(g, p, 'fishCard')); real(movesOf(g, p, 'fishRoad')); if (movesOf(g, p, 'fishDev').length) { const x = drawn(spendsFish(g, p, 'fishDev'), p); add({ t: 'tb.fishDev' }, x.s, x.more); }
      for (const m of movesOf(g, p, 'fishSteal')) { const c = spendsFish(g, p, 'fishSteal'); add(m, c, stealGain(c, p, m.from, judgeH(c, p))); }
    }
    if (s.gold) { real(movesOf(g, p, 'goldBuy')); real(movesOf(g, p, 'goldSell')); }
    if (s.two && !inBuild) {
      real(movesOf(g, p, 'sellKnight')); const pr = F.price(g, p), tok = () => { const c = clone(g); c.real = turnOf(g); S(c).two.tokens[p] -= pr; S(c).two.stock += pr; S(c).two.spent = true; return c; };
      if (movesOf(g, p, 'force').length) { const c = tok(), q = F.other(g, p), A = likely(g, q), v1 = judgeH(c, p), k = Math.min(2, total(g.players[q].res)); let x = 0; A.forEach((a, r) => { const d = gets(c, p, r), y = giveH(d, p, 1), e = fork(d); e.players[p] = { ...d.players[p], res: d.players[p].res.map((z, i) => z - y[i]) }; x += a * (judgeH(e, p) - v1); }); add({ t: 'tb.force' }, c, k * x); }
      real(chasesH(g, p));
    }
    return out;
  }
  function chasesH(g, p) { // the chases worth a thought
    const L = movesOf(g, p, 'chase'), s = S(g); if (L.length < 2) return L; if (s.attack) return L.map(m => ({ m, w: pain(g, p, m.from) - pain(g, p, m.to) })).sort((a, b) => b.w - a.w).slice(0, 8).map(x => x.m);
    const b = barbsH(g, p, false), m = b && L.find(x => x.b === b.k && x.e === b.e), me = route(g, p), out = m ? [m] : []; if (me) { const k = s.traders.barb.findIndex(e => me.ids.includes(e)); if (k >= 0) { const c = barbsH(g, p, false, k), y = L.find(x => x.b === k && x.e === c.e); if (y) out.push(y); } } return out;
  }
  function optionsH(g, p, inBuild) { // { m (the move), tr (the swaps before it), s (the position after it), more, v (its worth) }
    const P = g.players[p], out = [];
    for (const x of buildsH(g, p)) { if (E.canPay(P.res, x.cost)) { x.tr = []; out.push(x); continue; } const a = tradesFor(g, p, x.cost, true, inBuild), b = a && tradesFor(g, p, x.cost, false, inBuild); if (!a) continue; out.push({ ...x, tr: a }); if (b && JSON.stringify(a) !== JSON.stringify(b)) out.push({ ...x, tr: b }); }
    for (const x of out) { x.more = 0; if (x.m.t === 'buy' || x.m.t === 'tb.card') { const c = x.tr.length ? after(g, p, ...x.tr) : g; if (!c) continue; const y = x.m.t === 'buy' ? drawn(pays(c, p, COSTS.dev), p) : cardOf(pays(c, p, COSTS.dev), p); x.s = y.s; x.more = y.more; } else x.s = after(g, p, ...x.tr, x.m); }
    if (!inBuild) for (let r = 0; r < 5; r++) if (P.res[r] >= E.rate(g, p, r)) for (let w = 0; w < 5; w++) if (w !== r && g.bank[w] > 0) { const m = { t: 'bank', give: r, get: w }; out.push({ m, tr: [], s: after(g, p, m), more: 0 }); }
    return out.concat(chanceH(g, p, inBuild)).filter(x => { if (!x.s) return false; if (x.s.phase === 'over') { x.v = x.s.winner === p ? 50 : -50; x.end = true; } else x.v = judgeH(x.s, p) + x.more; return true; });
  }
  function planH(g, p, inBuild) {
    const t0 = Date.now(), v0 = judgeH(g, p), seen = new Set([keyOf(g, p)]), root0 = { s: g, v: v0, more: 0, x: null }, all = [root0]; let best = root0, beam = [root0], left = H.MAX;
    for (let d = 0; d < H.D && beam.length && left > 0 && best.v < 40; d++) {
      const kids = []; for (const b of beam) { if (left-- <= 0 || Date.now() - t0 > H.MS) { left = 0; break; } for (const x of optionsH(b.s, p, inBuild)) { const y = { s: x.s, v: x.v + b.more, more: b.more + x.more, x: b.x || x }; if (y.v > best.v) best = y; if (x.end) continue; const k = keyOf(x.s, p); if (seen.has(k)) continue; seen.add(k); kids.push(y); all.push(y); } }
      kids.sort((a, b) => b.v - a.v); beam = kids.slice(0, H.W);
    }
    // the best few once more, with the journey or the march at the end of the turn
    if (!inBuild && best.v < 40 && H.K && (S(g).traders || (S(g).attack && S(g).attack.knights.some(k => k.p === p)))) { let b = null; const T = all.sort((a, c) => c.v - a.v).slice(0, H.K); if (!T.includes(root0)) T.push(root0); for (const y of T) { const v = finished(y.s, p) + y.more - (y.x ? H.EPS : 0); if (!b || v > b.v) b = { v, x: y.x }; } return { v0: b.x ? -99 : b.v, v: b.v, x: b.x, now: v0 }; }
    return { v0, v: best.v, x: best.x, now: v0 };
  }
  const coins = x => (x && x['tb.gold']) || 0;
  function offerH(g, p, now, cost) { // one card for one, or gold for one: what helps me most, now or for something I lack one card for
    const P = g.players[p], s = S(g), made = g.offered || [], rich = s.gold ? s.gold[p] : 0; if (g.phase !== 'main' || g.offers >= H.MAXOFF || E.can(g, p, 'offer') !== true || !g.players.some((Q, q) => q !== p && Q.kind !== 'none' && total(Q.res) > 0)) return null;
    const c = clone(g), L = buildsH(g, p).filter(x => { if (x.m.t === 'buy' || x.m.t === 'tb.card') return false; let m = 0; for (let r = 0; r < 5; r++) m += Math.max(0, x.cost[r] - P.res[r]); return m === 1; }).slice(0, 25); c.real = turnOf(g); let b = null, bg = H.OFF;
    for (let w = 0; w < 5; w++) for (let r = 0; r < 7; r++) {
      const gold = r < 5 ? 0 : r - 4; if (r === w || (r < 5 ? P.res[r] < 1 : rich < gold || (gold > 1 && s.goldBuys[p] < 2)) || (cost && !(P.res[w] < cost[w] && (r > 4 || P.res[r] > cost[r])))) continue; const give = five(), get = five(), gx = gold ? { 'tb.gold': gold } : undefined; if (!gold) give[r] = 1; get[w] = 1; if (made.includes(E.offerKey(give, get, gx))) continue;
      const res = c.players[p].res; if (!gold) res[r]--; else S(c).gold[p] -= gold; res[w]++; let v = judgeH(c, p); for (const x of L) if (x.cost[w] > P.res[w] && E.canPay(res, x.cost)) { const y = after(c, p, x.m); if (y) v = Math.max(v, y.phase === 'over' ? 50 : judgeH(y, p)); } if (!gold) res[r]++; else S(c).gold[p] += gold; res[w]--; if (v - now > bg) { bg = v - now; b = Object.assign({ t: 'offer', give, get }, gx ? { gx } : null); }
    }
    return b;
  }
  const NEXT = new Map(), stamp = (g, p) => { const s = S(g); return [p, g.turns, g.logN, g.phase, g.players[p].res, g.players[p].dev, s.gold, g.x.first].join('/') + (s.attack ? JSON.stringify(s.attack.knights) : ''); }; // the rest of the plan, so it isn't thought about again
  function turnH(g, p) {
    const inBuild = g.phase === 'build', at = stamp(g, p); if (NEXT.has(at)) return NEXT.get(at); NEXT.clear(); const { v0, v, x, now } = planH(g, p, inBuild);
    if (x && v > v0 + H.EPS) {
      if (!x.tr.length) return x.m; const o = !inBuild && v < 40 && offerH(g, p, now, x.cost); if (o) return o;
      const c = clone(g), L = x.tr.concat(x.m); if (inBuild) c.build = JSON.parse(JSON.stringify(g.build)); for (let i = 0; i + 1 < L.length; i++) { E.apply(c, p, L[i]); NEXT.set(stamp(c, p), L[i + 1]); } return L[0]; // swaps first, then what they pay for, without thinking again
    }
    return (inBuild ? null : offerH(g, p, now, null)) || { t: 'end' };
  }

  // ------------------------------------------------------------ Hard's answers
  function giveH(g, p, n) { // the cards it misses least, one by one
    const res = g.players[p].res, out = five(); for (let i = 0; i < n; i++) { const r = topOf([0, 1, 2, 3, 4].filter(k => res[k] > 0), k => { res[k]--; const v = judgeH(g, p); res[k]++; return v; }); res[r]--; out[r]++; } for (let r = 0; r < 5; r++) res[r] += out[r]; return out;
  }
  const wagonAt = (g, w) => { const c = fork(g), C = S(c).caravans; S(c).caravans = { ...C, wagons: C.wagons.concat({ e: w.e, from: w.from, to: w.to }), left: C.left - 1 }; E.updateLongest(c); return c; };
  function bidH(g, p, d) { // how many cards the choice of the next wagon is worth
    const V = F.places(g).map(w => judgeH(wagonAt(g, w), p)), best = Math.max(...V), avg = mean(V.map(v => [1, v])), res = g.players[p].res, rest = d.q.length - 1; let out = 0; for (const q in d.bids) out += d.bids[q][0] + d.bids[q][1];
    const c = fork(g), base0 = judgeH(g, p), b = pick([[0, 0], [1, 0], [0, 1], [1, 1], [2, 0], [0, 2], [2, 1], [1, 2]].filter(([s, w]) => res[2] >= s && res[3] >= w), ([s, w]) => {
      const n = s + w, r = res.slice(); r[2] -= s; r[3] -= w; c.players[p] = { ...g.players[p], res: r }; const cost = n ? base0 - judgeH(c, p) : 0, chance = n ? n * n / (n * n + Math.pow(out + 0.6 * rest, 2) + 0.05) : d.p === p && !out ? Math.pow(0.6, rest) : 0; return chance * best + (1 - chance) * avg - cost - 0.002 * n;
    }).x; return { t: 'tb.bid', s: b[0], w: b[1] };
  }
  function voteH(g, p, d) { const L = F.places(g).map(w => ({ w, v: judgeH(wagonAt(g, w), p) })).sort((a, b) => b.v - a.v), by = {}; d.on.forEach(o => { const k = o.e + ':' + o.from; by[k] = (by[k] || 0) + d.votes[o.p]; }); const top = Math.max(0, ...Object.values(by)), wins = x => (by[x.w.e + ':' + x.w.from] || 0) + d.votes[p] > top, { w } = L.slice(0, 2).find(wins) || L[0]; return { t: 'tb.vote', e: w.e, from: w.from }; }
  // the setup: the others are expected to place as the first version does, then the finished table is judged
  function setupH(g, p) {
    const open = s => { const c = clone(s); delete c.x.trial; c.players = c.players.map(Q => ({ ...Q, res: Array.isArray(Q.res) ? Q.res : five() })); return c; }, half = () => 0, step = (s, mv) => { const c = open(s); E.apply(c, c.order[c.step], mv); return c; };
    const finish = s => { while (s.phase === 'setup') { const q = s.order[s.step]; E.apply(s, q, setup(s, q, 'hard', half)); } return judgeH(s, p); }, L = E.legal(g, p); let T = L;
    if (g.sub === 'settle' && L.length > H.S1) { const w = AI.weights(g, 'hard'), have = AI.prodOf(g, p), first = have.every(x => !x); T = L.map(mv => ({ mv, s: spotWorth(g, p, mv.v, 'hard', first ? null : have, w) })).sort((a, b) => b.s - a.s).slice(0, H.S1).map(x => x.mv); }
    return T.length < 2 ? T[0] : topOf(T, mv => finish(step(g, mv)));
  }
  function phaseH(g, p) { // the questions of tb
    const d = E.phaseData(g), k = g.phase.slice(3), t = g.phase, L = () => E.legal(g, p).filter(m => m.t === t), s = S(g), by = f => topOf(L(), f), A = s.attack, withA = f => { const c = fork(g), a = { ...A, barb: A.barb.slice(), pris: A.pris.slice(), knights: A.knights.slice() }; S(c).attack = a; f(a); return judgeH(c, p); };
    switch (k) {
      case 'give': return { t, r: giveH(g, p, 1).indexOf(1) };
      case 'pick': return by(m => judgeH(gets(g, p, m.r), p));
      case 'steal': { const v0 = judgeH(g, p); return by(m => stealGain(g, p, m.from, v0) + 0.01 * E.publicVP(g, m.from)); }
      case 'help': { const r = giveH(g, p, 1).indexOf(1); return topOf(L().filter(m => m.r === r), m => -E.publicVP(g, m.to)); }
      case 'back': return { t, cards: giveH(g, p, d.c) };
      case 'roads': { const x = freeH(g, p, d.left); return x.m ? Object.assign({ t }, x.m) : { t, stop: 1 }; }
      case 'neutral': return by(m => { const c = clone(g); if (m.v !== undefined) { c.vOwner[m.v] = m.p; c.vLevel[m.v] = 1; } else c.eOwner[m.e] = m.p; E.updateLongest(c); return judgeH(c, p); });
      case 'bid': return bidH(g, p, d);
      case 'vote': return voteH(g, p, d);
      case 'wagon': { const P = F.places(g); return by(m => judgeH(wagonAt(g, P.find(w => w.e === m.e && w.from === m.from)), p)); }
      case 'knight': return by(m => withA(a => { a.knights.push({ p: d.own, e: m.e }); }));
      case 'capture': return by(m => withA(a => { a.barb[m.h]--; a.pris[p]++; }));
      case 'treason': return by(m => (m.skip ? 0 : withA(a => { if (d.step >= 2) a.barb[m.h]++; else if (m.h < 0) a.stock--; else a.barb[m.h]--; })));
      case 'march': { const at = stamp(g, p); if (NEXT.has(at)) return NEXT.get(at); NEXT.clear(); const b = marchH(g, p, d, H.MW, Date.now()), c = lookH(g, p); if (!b.L.length) return L().find(m => m.done) || null; for (let i = 0; i < b.L.length; i++) { const m = b.L[i]; S(c).attack.knights.find(q => q.e === m.k).e = m.e; if (m.w) c.players[p].res[3]--; c.logN++; NEXT.set(stamp(c, p), b.L[i + 1] || { t, done: 1 }); } return b.L[0]; }
      case 'barb': { const b = barbsH(g, p, true); return { t, b: b.k, e: b.e }; }
      case 'push': return { t, e: barbsH(g, p, false, d.b).e };
      case 'wagon2': return driveH(g, p, d);
    }
    return null;
  }
  function rollH(g, p) { // before the roll: a knight (or tokens against the robber) if that is clearly better now
    const s = S(g), v0 = judgeH(g, p), L = []; if (!g.devUsed) for (const c of ['K', 'tb.knight']) if (g.players[p].dev.includes(c) && E.playable(g, p, c) > 0) { const x = knightOf(g, p, c); if (x) L.push(x); }
    if (s.two && !s.fish) for (const m of chasesH(g, p)) { const c = clone(g); try { E.apply(c, p, m); L.push({ m, s: c, more: 0 }); } catch (e) { /* then not */ } } const b = L.length ? pick(L, x => judgeH(x.s, p, 1) + x.more) : null; return b && b.v > v0 + H.EARLY ? b.x.m : { t: 'roll' };
  }
  function hard(st, p) {
    const g = lookH(st, p), P = g.players[p], s = S(g); if (g.phase.startsWith('tb.')) return phaseH(g, p);
    switch (g.phase) {
      case 'setup': return H.SETUP ? setupH(g, p) : null;
      case 'roll': return rollH(g, p);
      case 'discard': return { t: 'discard', cards: giveH(g, p, g.discard[p]) };
      case 'main': case 'build': return turnH(g, p);
      case 'robber': { const b = robberH(g, p); return b && b.m; }
      case 'roads': { const x = freeH(g, p, Math.min(2, g.freeRoads)); return x.m ? { t: 'road', e: x.m.e } : { t: 'stop' }; }
      case 'trade': {
        const o = g.offer, no = { t: 'answer', yes: false }; if (o.stage !== 'ask' || o.ask) return null; if (!E.canPay(P.res, o.get) || (coins(o.wx) && s.gold[p] < coins(o.wx))) return no; const his = E.publicVP(g, o.from); if (his >= g.rules.vp - 2) return no;
        const a = judgeH(g, p), c = fork(g), x = coins(o.gx) - coins(o.wx); c.players[p] = { ...P, res: P.res.map((k, r) => k + o.give[r] - o.get[r]) }; if (x) { S(c).gold = s.gold.slice(); S(c).gold[p] += x; } return { t: 'answer', yes: judgeH(c, p) - a > (his > E.publicVP(g, p) + 1 ? H.LEAD : H.ACC) };
      }
    }
    return null;
  }

  E.X.ai('tb', {
    choose(next, st, p, rng) {
      const lvl = st.players[p].level || 'medium', s = S(st); if (NET && lvl === 'hard') { const m = hard(st, p); if (m) return m; }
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
  });
  if (node) module.exports = { choose: E.X.ais.tb.choose, look: lookH, feats, NF, rollsTo, judgeH, setNet, H, hasNet: () => !!NET, points: () => Z.vp, test: { scan, boardOf, planH, optionsH, clone, fork, after, journey, marchH }, tune(o) { if (o.net) setNet(String(o.net).split('+').map(f => JSON.parse(require('fs').readFileSync(f, 'utf8')))); if (o.net === null) NET = null; Object.keys(o).forEach(k => { if (k in H) H[k] = o[k]; }); } };
})(typeof window !== 'undefined' ? window : globalThis);
