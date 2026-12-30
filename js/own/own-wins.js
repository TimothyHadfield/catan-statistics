// Can this seat win on this very turn for certain? (docs/own-aids-plan.md, test 1). Exact, from the seat's own view (CatanGame.seatView):
//   solve(vw, me) -> { win, line: [engine moves], nodes, capped }        line = the moves that win, in order; capped = gave up looking
// Certain = builds, bank and harbour trades, cards held since before this turn (one a turn), Longest Road and Largest Army changing hands and a
// trade somebody already said yes to. A drawn or stolen card never counts. A monopoly's yield is certain: every card of a kind that is
// neither in the bank nor in this hand is in another hand.
// Left out because they can't help: trades not needed for the next build (they can wait until they are), a knight before the last move,
// giving a kind away and getting it back. Before the roll only a win on the spot counts.
(function (root) {
  'use strict';
  const node = typeof module !== 'undefined' && module.exports;
  const E = node ? require('../engine.js') : root.CatanEngine;
  const C = E.COST, CAP = 30000, PT = { wood: 0, brick: 1, sheep: 2, wheat: 3, ore: 4 };
  const size = x => (Array.isArray(x) ? x.length : x);

  // fewest new roads that give player p a road of `need` pieces in a row (99 = more than `most`). Roads end at others' towns.
  function roadsNeeded(st, p, need, most) {
    const g = E.geo(st), W = st.eOwner, O = st.vOwner, nV = g.V.length, own = [], home = new Uint8Array(nV);
    for (let e = 0; e < W.length; e++) if (W[e] === p) { own.push(e); for (const v of g.E[e].v) if (O[v] < 0 || O[v] === p) home[v] = 1; }
    for (let v = 0; v < nV; v++) if (O[v] === p) home[v] = 1;
    if (E.longestRoad(st, p) >= need) return 0;
    const used = new Uint8Array(W.length); let left = 0;
    // touch = the row holds an own road or passes a corner new roads can start from
    const walk = (v, len, budget, touch) => {
      if (home[v]) touch = true;
      if (len >= need) return touch;
      if (len + left + budget < need || (len > 0 && O[v] >= 0 && O[v] !== p)) return false;
      for (const e of g.V[v].edges) {
        if (used[e]) continue; const mine = W[e] === p; if (!mine && (W[e] >= 0 || !budget)) continue;
        const [a, b] = g.E[e].v; used[e] = 1; if (mine) left--;
        const ok = walk(a === v ? b : a, len + 1, budget - (mine ? 0 : 1), touch || mine);
        used[e] = 0; if (mine) left++; if (ok) return true;
      }
      return false;
    };
    const near = new Uint8Array(nV).fill(99), q = []; for (let v = 0; v < nV; v++) if (home[v]) { near[v] = 0; q.push(v); } for (const e of own) for (const v of g.E[e].v) if (near[v]) { near[v] = 0; q.push(v); }
    for (let i = 0; i < q.length; i++) for (const u of g.V[q[i]].adj) if (near[u] > near[q[i]] + 1) { near[u] = near[q[i]] + 1; q.push(u); }
    for (let j = 1; j <= Math.min(most, E.roadsLeft(st, p)); j++) {
      if (own.length + j < need) continue; left = own.length;
      for (let v = 0; v < nV; v++) if (near[v] <= j && walk(v, 0, j, false)) return j;
    }
    return 99;
  }
  // length p's road must reach to take Longest Road
  const roadGoal = (st, p) => { let m = 4; for (let q = 0; q < st.n; q++) if (q !== p && st.roadLen[q] > m) m = st.roadLen[q]; return m + 1; };
  const knightsNeeded = (st, p) => (st.army.p === p ? 0 : Math.max(3, (st.army.p >= 0 ? st.army.size : 0) + 1) - st.players[p].knights);

  function solve(vw, me, opts) {
    const none = { win: false, line: [], nodes: 0, capped: false }; if (vw.x || vw.turn !== me || (vw.phase === 'trade' && (vw.offer.stage !== 'pick' || vw.offer.from !== me))) return none;
    if (!['roll', 'main', 'roads', 'trade'].includes(vw.phase)) return none;
    const cap = (opts && opts.cap) || CAP, goal = vw.rules.vp, g = E.geo(vw), n = vw.n, total = vw.rules.wild ? vw.rules.wild.bank : vw.rules.big ? 24 : 19, P = vw.players[me], hidden = P.vpCards;
    if (vw.phase === 'roll' && E.vp(vw, me) >= goal) return { win: true, line: [{ t: 'roll' }], nodes: 0, capped: false };
    if (vw.phase === 'trade') { // somebody said yes: with each of them, or without
      let nodes = 0, capped = false; const o = vw.offer;
      for (let q = 0; q <= n; q++) {
        if (q < n && o.resp[q] !== true) continue;
        const d = q < n ? r => o.get[r] - o.give[r] : () => 0, st = { ...vw, phase: 'main', offer: null, players: vw.players.map((Q, i) => (i === me ? { ...Q, res: Q.res.map((c, r) => c + d(r)) } : i === q ? { ...Q, res: E.sum(Q.res) - o.get.reduce((a, c, r) => a + d(r), 0) } : Q)) };
        const r = E.vp(st, me) >= goal ? { win: true, line: [], nodes: 0 } : solve(st, me, opts); nodes += r.nodes; capped = capped || r.capped;
        if (r.win) return { win: true, line: [q < n ? { t: 'deal', with: q } : { t: 'cancel' }].concat(r.line), nodes, capped };
      }
      return { ...none, nodes, capped };
    }
    // the table as this turn can change it; everything else is read from the view
    const s = { rules: vw.rules, n, geom: vw.geom, board: vw.board, ports: vw.ports, players: vw.players, vOwner: vw.vOwner.slice(), vLevel: vw.vLevel.slice(), eOwner: vw.eOwner.slice(), roadLen: vw.roadLen.slice(), longest: { ...vw.longest }, army: { ...vw.army } };
    const res = P.res.slice(), bank = vw.bank.slice(), pre = vw.phase === 'roll' || (vw.phase === 'roads' && vw.roadsBack === 'roll');
    const has = k => !vw.devUsed && E.playable(vw, me, k) > 0, cards = { K: has('K') && s.army.p !== me && knightsNeeded(vw, me) <= 1, R: has('R'), P: !pre && has('P'), M: !pre && has('M') };
    let played = false, free = vw.phase === 'roads' ? vw.freeRoads : 0, nodes = 0, capped = false; const line = [], built = [], seen = new Set();
    const points = () => E.publicVP(s, me) + hidden;
    const canK = () => cards.K && !played;

    // Could it still be enough, counting generously? Never says no when a way exists (tests/own-aids.test.js).
    function hope(need) {
      let t = 0, ci = 0, rd = 0; for (let v = 0; v < s.vOwner.length; v++) if (s.vOwner[v] === me) { if (s.vLevel[v] === 2) ci++; else t++; } for (const o of s.eOwner) if (o === me) rd++;
      const sL = E.PIECES.settle - t, cL = E.PIECES.city - ci, rL = E.PIECES.road - rd, rich = E.sum(res) + (played || !cards.M ? 0 : Math.max(...bank.map((c, r) => total - c - res[r]))) + (played || !cards.P ? 0 : 2);
      const most = Math.min(rL, Math.floor(rich / 2) + free + (played || !cards.R ? 0 : 2)); // roads this turn can bring at the very most
      let dist = -1, cut = false;
      const open = () => { // roads to the nearest corner a town may go on (99 = none); cut = a town could break somebody's long road
        if (dist >= 0) return dist; dist = 99; const d = new Uint8Array(s.vOwner.length).fill(99), q = [], at = (v, k) => { if (d[v] > k) { d[v] = k; q.push(v); } };
        for (let e = 0; e < s.eOwner.length; e++) if (s.eOwner[e] === me) for (const v of g.E[e].v) at(v, 0);
        for (let v = 0; v < d.length; v++) if (s.vOwner[v] === me) at(v, 0);
        for (let i = 0; i < q.length; i++) {
          const v = q[i], o = s.vOwner[v]; if (o >= 0 && o !== me) continue;
          if (o < 0 && !g.V[v].adj.some(u => s.vOwner[u] >= 0)) { dist = Math.min(dist, d[v]); const by = {}; for (const e of g.V[v].edges) { const w = s.eOwner[e]; if (w >= 0 && w !== me && s.roadLen[w] >= 5 && (by[w] = (by[w] || 0) + 1) > 1) cut = true; } }
          for (const e of g.V[v].edges) if (s.eOwner[e] < 0) { const [x, y] = g.E[e].v; at(x === v ? y : x, d[v] + 1); }
        }
        return dist;
      };
      const far = {}, long = town => { const l = town && (open(), cut) ? 5 : roadGoal(s, me); return l in far ? far[l] : (far[l] = roadsNeeded(s, me, l, most)); };
      const rate = [0, 1, 2, 3, 4].map(r => E.rate(s, me, r)); let rateT = null; // rateT: as if the new town got the best harbour still free
      const better = () => { if (!rateT) { rateT = rate.slice(); for (const p of s.ports) if (g.E[p.e].v.some(v => s.vOwner[v] < 0)) { if (p.type === 'any') rateT = rateT.map(k => Math.min(k, 3)); else rateT[PT[p.type]] = 2; } } return rateT; };
      const pays = (h, cost, rt, extra) => { let k = extra; for (let r = 0; r < 5; r++) { const x = h[r] - cost[r]; k += x < 0 ? x : Math.floor(x / rt[r]); } return k >= 0; };
      const ways = [['', 0, 0, 0]]; // the card played: name, points, free roads, cards
      if (!played) { if (cards.R) ways.push(['R', 0, 2, 0]); if (cards.P) ways.push(['P', 0, 0, 2]); if (cards.K) ways.push(['K', 2, 0, 0]); if (cards.M) for (let r = 0; r < 5; r++) ways.push(['M' + r, 0, 0, 0]); }
      for (const [w, pts, roadsFree, extra] of ways) {
        const h = res.slice(); if (w[0] === 'M') h[+w[1]] = total - bank[+w[1]];
        for (let L = 0; L < (s.longest.p === me ? 1 : 2); L++) for (let c = 0; c <= (pre ? 0 : cL); c++) {
          const tn = Math.max(0, need - pts - 2 * L - c); if (tn > sL + c || c > t + tn || (pre && tn)) continue;
          const roads = Math.max(tn ? open() : 0, L ? long(tn > 0) : 0); if (roads > most) continue;
          const m = Math.max(0, roads - free - roadsFree); if (pre ? !m : pays(h, [tn + m, tn + m, tn, tn + 2 * c, 3 * c], tn ? better() : rate, extra)) return true;
        }
      }
      return false;
    }
    // every way to trade with the bank for what a build still lacks: lists of [give, get]
    function swaps(cost) {
      const lack = [], spare = []; for (let r = 0; r < 5; r++) { const x = res[r] - cost[r]; if (x < 0) { if (bank[r] < -x) return []; for (let i = 0; i < -x; i++) lack.push(r); } else { const k = Math.floor(x / E.rate(s, me, r)); if (k) spare.push([r, k]); } }
      const out = [], go = (i, l) => { if (l.length === lack.length) { out.push(l.map((r, j) => [r, lack[j]])); return; } if (i >= spare.length) return; for (let k = Math.min(spare[i][1], lack.length - l.length); k >= 0; k--) go(i + 1, l.concat(Array(k).fill(spare[i][0]))); };
      go(0, []); return out;
    }
    const ROADLEN = () => { // Longest Road after a build (engine: updateLongest)
      const L = s.roadLen, h = s.longest.p; for (let q = 0; q < n; q++) L[q] = E.longestRoad(s, q);
      const m = Math.max(...L); if (h >= 0 && L[h] >= 5 && L[h] === m) { s.longest = { p: h, len: m }; return; } const top = L.map((l, q) => q).filter(q => L[q] === m); s.longest = m >= 5 && top.length === 1 ? { p: top[0], len: m } : { p: -1, len: 0 }; };
    function build(kind, at, cost) { // tries it with every way to pay; true = won
      for (const sw of cost ? swaps(cost) : [[]]) {
        const r0 = res.slice(), b0 = bank.slice(), keep = [s.roadLen.slice(), s.longest], k0 = line.length;
        for (const [a, b] of sw) { const k = E.rate(s, me, a); res[a] -= k; bank[a] += k; res[b]++; bank[b]--; line.push({ t: 'bank', give: a, get: b }); }
        if (cost) for (let r = 0; r < 5; r++) { res[r] -= cost[r]; bank[r] += cost[r]; } else free--;
        line.push(kind === 'road' ? { t: 'road', e: at } : { t: kind, v: at }); built.push(kind[0] + at);
        if (kind === 'road') { s.eOwner[at] = me; ROADLEN(); } else if (kind === 'settle') { s.vOwner[at] = me; s.vLevel[at] = 1; ROADLEN(); } else s.vLevel[at] = 2;
        if (go()) return true;
        built.pop(); if (kind === 'road') s.eOwner[at] = -1; else if (kind === 'settle') { s.vOwner[at] = -1; s.vLevel[at] = 0; } else s.vLevel[at] = 1;
        if (!cost) free++; line.length = k0; for (let r = 0; r < 5; r++) { res[r] = r0[r]; bank[r] = b0[r]; } s.roadLen = keep[0]; s.longest = keep[1];
      }
      return false;
    }
    function go() {
      const need = goal - points(); if (need <= 0) return true;
      if (free > 0 && !E.legalRoads(s, me).length) free = 0; // the engine drops free roads that have no place
      if (canK() && need <= 2 && !free) { line.push({ t: 'play', card: 'K' }); return true; }
      const key = res.join() + '|' + free + (played ? 'x' : '') + '|' + built.slice().sort().join(); if (seen.has(key)) return false; seen.add(key);
      if (capped || ++nodes > cap) { capped = true; return false; }
      if (!hope(need)) return false;
      if (free > 0) {
        const f = free; for (const e of E.legalRoads(s, me)) { if (build('road', e, null)) return true; free = f; }
        if (!pre) { free = 0; line.push({ t: 'stop' }); if (go()) return true; line.pop(); free = f; } // roads left over
        return false;
      }
      if (!pre) {
        const t = E.settlesLeft(s, me), c = E.citiesLeft(s, me);
        if (t > 0) for (const v of E.legalSettles(s, me)) if (build('settle', v, C.settle)) return true;
        if (c > 0) for (let v = 0; v < s.vOwner.length; v++) if (s.vOwner[v] === me && s.vLevel[v] === 1 && build('city', v, C.city)) return true;
        if (E.roadsLeft(s, me) > 0) for (const e of E.legalRoads(s, me)) if (build('road', e, C.road)) return true;
      }
      if (played) return false;
      const k0 = line.length; played = true; let ok = false;
      if (cards.R && E.roadsLeft(s, me) > 0 && E.legalRoads(s, me).length) { free = Math.min(2, E.roadsLeft(s, me)); line.push({ t: 'play', card: 'R' }); ok = go(); if (!ok) { free = 0; line.length = k0; } }
      if (!ok && cards.P) for (let a = 0; a < 5 && !ok; a++) for (let b = a; b < 5 && !ok; b++) {
        if (a === b ? bank[a] < 2 : !bank[a] || !bank[b]) continue; res[a]++; res[b]++; bank[a]--; bank[b]--; line.push({ t: 'play', card: 'P', r1: a, r2: b }); built.push('P' + a + b);
        ok = go(); if (!ok) { built.pop(); res[a]--; res[b]--; bank[a]++; bank[b]++; line.length = k0; }
      }
      if (!ok && cards.M) for (let r = 0; r < 5 && !ok; r++) {
        const c = total - bank[r] - res[r]; if (c <= 0) continue; res[r] += c; line.push({ t: 'play', card: 'M', r1: r }); built.push('M' + r); ok = go(); if (!ok) { built.pop(); res[r] -= c; line.length = k0; }
      }
      if (!ok) played = false; return ok;
    }
    const win = go(); return { win, line: win ? line : [], nodes, capped };
  }
  const api = { solve, roadsNeeded, roadGoal, knightsNeeded, size };
  if (node) module.exports = api; else root.CatanOwnWins = api;
})(typeof window !== 'undefined' ? window : globalThis);
