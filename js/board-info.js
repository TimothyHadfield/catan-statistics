// Tap anything on the board to learn what it is (Tim 2026-12-31: "when you click on anything on the catan board there should be
// a message at the top as to what it is and any detail about it ... The market was played and I wasn't able to see what it was
// or who it belonged to"). Looking only: app.js asks here after a tap that was not a legal spot, and shows the answer at the top.
// at(c, T, xy, o) -> { t: title, d: detail } or null. T = the tools an expansion gets (pt, hexAt, edgeAt, U, name);
// o = { res: names of the cards, ports: [{ at, type, e }], uis: the expansions' ui, cityName, noRoute }.
// An expansion adds or changes things with its ui's info(c, T) -> [{ where, t, d, pts }]:
//   where: v (corner), e (edge) or h (tile): if a building, road or tile is told there, `t` replaces its title, `d` is added
//   (`only` = replaces the rest too), `pts` replaces its points. Or a piece of its own: xy: [x, y] or line: [[x, y], [x, y]],
//   with r = how far a finger may be off, in tile radii.
(function (root) {
  'use strict';
  const node = typeof module !== 'undefined' && module.exports, E = node ? require('./engine.js') : root.CatanEngine;
  const cap = s => s[0].toUpperCase() + s.slice(1), some = (n, what) => `${n} ${what}${n === 1 ? '' : 's'}`;
  const and = L => (L.length > 1 ? L.slice(0, -1).join(', ') + ' and ' + L[L.length - 1] : L[0] || '');
  const whose = (c, p) => (p === c.seat ? 'Your' : `${(c.g.players[p] || {}).name}'s`);
  const toLine = ([x, y], [[ax, ay], [bx, by]]) => { const dx = bx - ax, dy = by - ay, k = Math.max(0, Math.min(1, ((x - ax) * dx + (y - ay) * dy) / (dx * dx + dy * dy || 1))); return Math.hypot(x - ax - k * dx, y - ay - k * dy); };
  const odds = n => `Rolled ${E.pips(n)} times in 36`;
  const portName = (type, res) => (res.includes(type) ? `${cap(type)} harbour` : '3:1 harbour');

  // the cards a building gets from one tile, by the rules of this game
  const cardsAt = (g, h, v) => (g.hexRes[h] >= 0 && g.hexNum[h] ? E.yields(g, h, v) : []);
  function building(c, o, v) {
    const g = c.g, p = g.vOwner[v], big = g.vLevel[v] >= 2, by = {}, get = [];
    E.geo(g).V[v].hexes.forEach(h => { const Y = cardsAt(g, h, v), s = Y.map((n, r) => (n ? `${n} ${o.res[r]}` : '')).filter(Boolean).join(' + '); if (s) (by[s] = by[s] || []).push(g.hexNum[h]); });
    Object.keys(by).forEach(s => get.push(`${s} on ${and(by[s].sort((a, b) => a - b))}`));
    const port = (o.ports || []).find(q => E.geo(g).E[q.e].v.includes(v));
    return { t: `${whose(c, p)} ${big ? o.cityName || 'city' : 'town'}`, pts: big ? 2 : 1, d: [get.length ? `Gets ${get.join(', ')}.` : '', port ? `On the ${portName(port.type, o.res).toLowerCase()}.` : ''].filter(Boolean) };
  }
  function road(c, o, e) {
    const g = c.g, p = g.eOwner[e], n = (g.roadLen || [])[p] || 0, d = [];
    if (!o.noRoute && g.longest) { if (n) d.push(`${p === c.seat ? 'Your' : 'Their'} longest row: ${n}.`); if (g.longest.p >= 0) d.push(`Longest Road: ${g.longest.p === p ? (p === c.seat ? 'you' : 'them') : g.longest.p === c.seat ? 'you' : g.players[g.longest.p].name}, ${g.longest.len}.`); }
    return { t: `${whose(c, p)} road`, d };
  }
  function tile(c, o, h) {
    const g = c.g, r = g.hexRes[h], n = g.hexNum[h], T = E.TILE;
    if (E.isSea(g, h)) return { t: 'Sea', d: [] };
    if (E.tileIs(g, h) === 'hidden') return { t: 'Unexplored tile', d: ['Build next to it to turn it over.'] };
    if (r === T.DESERT) return { t: 'Desert', d: ['Gives no cards.'] };
    const shut = E.blocked(g, h), name = r === T.GOLD ? 'Gold tile' : r >= 0 ? `${cap(o.res[r])} tile` : 'Tile', out = { t: n ? `${name}, ${n}` : name, d: [] };
    if (n) out.d.push(odds(n) + '.');
    if (r === T.GOLD) out.d.push('A town gets 1 card you pick, a city 2.');
    if (shut) out.d.push('Blocked by the robber: no cards.');
    if (r >= 0 && n && !shut) {
      const got = {}; E.geo(g).hexVerts[h].forEach(v => { const p = g.vOwner[v]; if (p >= 0) got[p] = (got[p] || 0) + E.sum(cardsAt(g, h, v)); });
      const L = Object.keys(got).filter(p => got[p]).map(Number).sort((a, b) => (b === c.seat) - (a === c.seat) || got[b] - got[a]);
      out.d.push(L.length ? `Pays ${L.map(p => `${p === c.seat ? 'you' : g.players[p].name} ${got[p]}`).join(', ')}.` : 'Pays nobody yet.');
    }
    return out;
  }
  function port(c, o, q) {
    const g = c.g, two = o.res.includes(q.type), who = [...new Set(E.geo(g).E[q.e].v.map(v => g.vOwner[v]).filter(p => p >= 0))];
    return { t: portName(q.type, o.res), d: [two ? `2 ${q.type} buy any 1 card.` : '3 of the same buy any 1 card.', who.length ? `Used by ${and(who.map(p => (p === c.seat ? 'you' : g.players[p].name)))}.` : 'Nobody has it yet.'] };
  }

  // everything that can be tapped, pieces before tiles
  function list(c, T, o) {
    const g = c.g, L = [], more = [], put = (where, q) => L.push(Object.assign(where, q));
    (o.uis || []).forEach(u => { try { more.push(...((u.info && u.info(c, u.T)) || [])); } catch (err) { console.error('Board info', err); } });
    if (g.x && g.x.sea && !(o.uis || []).some(u => u.k === 'sea' && u.info)) more.push(...sea(c, T));
    g.vOwner.forEach((p, v) => { if (p >= 0) put({ v, xy: T.pt(v), r: .42 }, building(c, o, v)); });
    g.eOwner.forEach((p, e) => { if (p >= 0) put({ e, line: T.edgeAt(e), r: .24 }, road(c, o, e)); });
    if (g.robber >= 0 && (!g.x || E.robberOn(g))) { const [x, y] = T.hexAt(g.robber); put({ xy: [x - (.52 + ((o.tok || 1) - 1) * .4) * T.U, y + .05 * T.U], r: .36 }, { t: 'Robber', d: ['His tile gives no cards. A 7 or a knight moves him.'] }); }
    (o.ports || []).forEach(q => put({ xy: q.at, r: .44 }, port(c, o, q)));
    g.hexRes.forEach((_, h) => put({ h, xy: T.hexAt(h), r: 0 }, tile(c, o, h)));
    more.forEach(m => {
      const k = ['v', 'e', 'h'].find(q => m[q] !== undefined), was = k && L.find(q => q[k] === m[k]);
      if (was) { if (m.t) was.t = m.t; if (m.pts !== undefined) was.pts = m.pts; was.d = (m.only ? [] : was.d).concat(m.d || []); } else {
        if (k === 'v') { m.xy = m.xy || T.pt(m.v); m.r = m.r || .42; } if (k === 'e') { m.line = m.line || T.edgeAt(m.e); m.r = m.r || .24; }
        L.push(Object.assign({ d: [] }, m));
      }
    });
    return L;
  }
  function at(c, T, xy, o) {
    const U = T.U; let best = null, near = 1;
    const L = list(c, T, o);
    L.forEach(q => { // a finger on a piece means the piece, not the road that starts under it
      if (!q.r) return; let d = (q.line ? toLine(xy, q.line) : Math.hypot(xy[0] - q.xy[0], xy[1] - q.xy[1])) / (q.r * U); if (!q.line && d < .7) d -= 1;
      if (d < near) { near = d; best = q; }
    });
    if (!best) { // the tile under the finger: a hexagon with a corner at the top
      best = L.find(q => { if (q.h === undefined || q.r) return false; const x = Math.abs(xy[0] - q.xy[0]) / U, y = Math.abs(xy[1] - q.xy[1]) / U; return x <= .867 && y <= 1 - x / Math.sqrt(3); });
    }
    if (!best) return null;
    return { t: best.t, d: (best.pts !== undefined ? [some(best.pts, 'point') + '.'] : []).concat(best.d).join(' ') };
  }

  // Seafarers (sea): its page file has no info() of its own
  function sea(c, T) {
    const g = c.g, Q = g.x.sea, U = T.U, G = E.geo(g), out = [], S = (((E.X.mods.sea || {}).tools || {}).SC || {})[g.rules.x.sea.scenario] || {}, own = p => whose(c, p), res = E.RES;
    const mid = e => { const [a, b] = T.edgeAt(e); return [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2]; };
    Q.ship.forEach((p, e) => { if (p < 0) return; const F = Q.fleet, i = F ? F.line[p].indexOf(e) : -1, war = i >= 0 && i < F.war[p]; out.push({ line: T.edgeAt(e), r: .32, t: `${own(p)} ${war ? 'warship' : 'ship'}`, d: [war ? 'Fights the pirates and the fortress.' : 'Works like a road on water.'] }); });
    const ph = !S.noPirate ? Q.pirate : Q.fleet && Q.fleet.at >= 0 ? Q.fleet.ring[Q.fleet.at] : -1;
    if (ph >= 0) { let xy = T.hexAt(ph); const q = g.ports.find(z => z.h === ph); if (q) { const [mx, my] = mid(q.e), d = Math.hypot(xy[0] - mx, xy[1] - my); xy = [xy[0] + (xy[0] - mx) / d * .42 * U, xy[1] + (xy[1] - my) / d * .42 * U]; } out.push({ xy, r: .55, t: Q.fleet ? 'Pirates' : 'Pirate', d: [Q.fleet ? 'They attack the towns beside them.' : 'No ship can be built or moved beside him. A 7 or a knight moves him.'] }); }
    if (Q.cloth) Q.cloth.v.forEach(V => out.push({ v: V.at, r: .45, t: `Village, ${V.n}`, d: [`${some(V.left, 'cloth').replace('cloths', 'cloth')} left. Reach it by ship for 1 cloth, and 1 more on every ${V.n}.`] }));
    if (Q.fleet) Q.fleet.fort.forEach((v, p) => { if (Q.fleet.lairs[p] > 0) out.push({ v, r: .45, t: `${own(p)} fortress`, d: [`${some(Q.fleet.lairs[p], 'win')} to go. Reach it with your line of ships.`] }); else out.push({ v, d: ['Taken back from the pirates.'] }); });
    if (Q.tribe) {
      Object.keys(Q.tribe.pts).forEach(e => out.push({ line: T.edgeAt(+e), r: .34, t: '1 point', d: ['For the first ship here.'] }));
      (Array.isArray(Q.tribe.cards) ? Q.tribe.cards : Object.keys(Q.tribe.cards)).forEach(e => out.push({ line: T.edgeAt(+e), r: .34, t: 'Development card', d: ['For the first ship here.'] }));
      Object.keys(Q.tribe.ports).forEach(e => out.push({ line: T.edgeAt(+e), r: .34, t: portName(Q.tribe.ports[e], res), d: ['For the first ship here. Put it at a town of yours.'] }));
    }
    if (Q.wonder) ['wall', 'bridge'].forEach(w => Q.wonder[w].forEach(v => { if (g.vOwner[v] < 0) out.push({ v, r: .3, t: w === 'wall' ? 'Wall corner' : 'Bridge corner', d: [`A town here lets you claim the ${w === 'wall' ? 'Wall' : 'Bridge'}.`] }); }));
    if (Q.each && c.seat >= 0) { const done = Q.home[c.seat].concat(Q.got[c.seat]); Q.region.forEach((r, h) => { if (r > 0 && !done.includes(r) && g.phase !== 'setup' && !(S.home && !Q.home[c.seat].length)) out.push({ h, d: [`Your first town on this island: +${some(Q.each, 'point')}.`] }); }); }
    return out;
  }

  const api = { at, list, whose, odds };
  if (node) module.exports = api; else root.CatanInfo = api;
})(typeof window !== 'undefined' ? window : globalThis);
