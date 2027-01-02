// Islands (`sea`): the page part. Ships, pirate and island flags on the board, what may be tapped, the choices in the action
// box, log lines, settings and rules text. Rules: js/x/sea.js, page interface: docs/expansions/API.md section 8.
(function (root) {
  'use strict';
  const E = root.CatanEngine, ART = root.CatanArt, K = () => E.X.mods.sea.tools;
  const X = g => g.x.sea, scen = g => g.rules.x.sea.scenario;
  const NAME = ['wood', 'brick', 'sheep', 'wheat', 'ore'], CAP = ['Wood', 'Brick', 'Sheep', 'Wheat', 'Ore'], INK = '#15110d', GOLD = '#ffe08a', CLOTH = '#8a55b8';
  const cards = n => (n === 1 ? 'a card' : n + ' cards'), pl = (n, one, more) => `${n} ${n === 1 ? one : more || one + 's'}`;
  const list = a => (a.length < 2 ? a.join('') : a.slice(0, -1).join(', ') + ' and ' + a[a.length - 1]);
  const portName = t => (NAME.includes(t) ? `2:1 ${t}` : '3:1');

  // ------------------------------------------------------------ the maps: one line for Settings, a few for How to play
  const MAPS = {
    shores: { line: 'Start on the big island, then sail out. First town on a small island: +2.',
      how: '<p>Everybody starts on the big island. Your first town on each small island gives 2 extra points, also when somebody else got there first.</p>' },
    four: { line: 'Start wherever you like. First town on another island: +2.',
      how: '<p>Start on any island, or on two. Your first town on every other island gives 2 extra points.</p>' },
    fog: { line: 'Part of the map is hidden. Reach a ? tile to turn it over.',
      how: '<p>Tiles with a ? are hidden. Put a road or a ship at a corner of one and it turns over. Land gives you 1 of its cards at once, gold a card you pick, open sea nothing.</p>' },
    desert: { line: 'Cross the desert or the sea. First town in a new area: +2.',
      how: '<p>Everybody starts on the green side of the big island. Your first town in the strip behind the desert, and on each small island, gives 2 extra points. Roads may run along the desert.</p>' },
    world: { line: 'New random islands every game. First town on another island: +1.',
      how: '<p>The islands are different every time. Start anywhere. Your first town on every other island gives 1 extra point.</p>' },
    tribe: { line: 'Sail past the small islands and pick up points, cards and harbours.',
      how: '<p>Nobody can build on the small islands. Lay a ship on the edge where something lies and it is yours: <b>+1</b> is a point, a <b>purple card</b> goes to your hand, a <b>harbour</b> goes to the coast at one of your towns.</p><p>The robber goes only to tiles with a number.</p>' },
    cloth: { line: 'Link your towns to villages for cloth. 2 cloth: 1 point.',
      how: '<p>Everybody starts with 3 towns. The round tokens between the small islands are villages, each with a number and 5 cloth (the purple dots).</p><p>Run ships from a town of yours to a village: you get 1 cloth, and 1 more every time its number is rolled. <b>2 cloth are 1 point.</b> When 5 villages are empty the game ends and the most points win.</p><p>The pirate may rob cloth. You can move him once you reach a village.</p>' },
    wonders: { line: 'Claim one great work and finish its 4 levels to win.',
      how: '<p>There are 5 great works. Meet what one asks for and claim it, then pay for its 4 levels, one or more a turn. <b>Finishing all 4 wins.</b> So does having 10 points and more levels than everybody else.</p><p>Marked corners on the board count for the Wall and the Bridge.</p>' },
    pirates: { line: 'Sail to your fortress, take it back and reach 10 points.',
      how: `<p>Your fortress lies in the west, with a tower in your colour. Build a line of ships from your first town over your landing spot (the ring in your colour) to it.</p>
        <p><b>Attack:</b> when your line gets there, each end of your turn rolls a die. Lower than your number of warships: 1 of its 3 dots goes. A tie costs you 1 ship, higher 2. After the third dot the fortress is your town.</p>
        <p><b>Warship</b> cards turn a ship of your line into a warship.</p>
        <p><b>The pirates</b> sail round the middle, as far as the lower die says. That is also their strength against every town beside them. More warships than that: pick a card. Fewer: you lose 1 card, and 1 more for each city.</p>
        <p><b>To win</b> you need 10 points and your fortress. There is no robber: a 7 takes a card from any player.</p>` },
  };
  const x0 = on => ({ ck: (on || []).includes('ck') }); // on = the expansions of that game: Cities and Knights leaves some maps out and plays to 2 more
  const ids = on => { const L = K().scenariosWith(x0(on)); return Object.keys(MAPS).filter(id => L.includes(id)); };
  const fits = (id, n) => K().seatsFor(id).includes(n), small = id => !K().seatsFor(id).includes(5);
  const goal = (id, on) => K().goalOf(id, x0(on)), T0 = id => K().SC[id].name;
  // what is special about a map, on its card in the map menu (players and points stand beside it)
  const NOTE = { shores: e => `+${e} on each new island`, four: () => 'Start on any island', fog: () => 'Hidden tiles to discover', desert: e => `+${e} past the desert`, world: () => 'New islands every game',
    tribe: () => 'Points and cards lie at sea', cloth: () => '2 cloth = 1 point', wonders: () => 'Or finish a great work', pirates: () => 'Take your fortress back' };
  const noteOf = id => NOTE[id](K().SC[id].each);
  let now = { n: 4, o: { scenario: 'shores' } }; // what Settings is drawing (`show` is asked right before `sub`)
  const mapSub = () => (small(now.o.scenario) ? 'For 3 or 4 players. ' : '') + MAPS[now.o.scenario].line + ` To ${goal(now.o.scenario, now.on)} points.` + (x0(now.on).ck && ['four', 'fog'].includes(now.o.scenario) ? ' Not the best map for Cities & Knights.' : '');

  // ------------------------------------------------------------ drawing
  const f1 = x => +x.toFixed(1), mid = ([[ax, ay], [bx, by]]) => [(ax + bx) / 2, (ay + by) / 2];
  const at = (x, y, inner, more) => `<g ${more || ''} transform="translate(${f1(x)},${f1(y)})">${inner}</g>`;
  const word = (s, px, y, col) => `<text y="${f1(y)}" text-anchor="middle" style="font:800 ${f1(px)}px system-ui,sans-serif;fill:${col}">${s}</text>`;
  // a path in tile units: numbers are times s
  const path = (s, a) => a.map(k => (typeof k === 'number' ? f1(k * s) : k)).join(' ');
  const look = (...a) => (root.CatanLooks ? root.CatanLooks.art(...a) : ''); // the picture of a Realistic or drawn theme (js/looks.js), else ''
  const disc = (r, more) => look('disc', 0, 0, r, more) || `<circle r="${f1(r)}" ${more}/>`; // the plate under a token: in a drawn theme that theme's own shape
  // a small sailing boat round (0, 0), s = svg units per tile radius
  const boat = (s, col, sail) => `<path d="${path(s, ['M', -.06, .1, 'V', -.3, 'L', -.26, .04, 'H', -.06, 'Z'])}" fill="${sail || '#fff8e6'}" stroke="${INK}" stroke-width="1.4" stroke-linejoin="round"/>
      <path d="${path(s, ['M', 0, .08, 'V', -.42, 'Q', .3, -.2, .3, .04, 'H', 0, 'Z'])}" fill="${col}" stroke="${INK}" stroke-width="1.6" stroke-linejoin="round"/>
      <path d="${path(s, ['M', -.38, .1, 'H', .38, 'Q', .32, .34, .18, .34, 'H', -.18, 'Q', -.32, .34, -.38, .1, 'Z'])}" fill="${col}" stroke="${INK}" stroke-width="1.8" stroke-linejoin="round"/>`;
  // two crossed swords in a gold ring: this ship is a warship
  const swords = s => `<circle r="${f1(s * .19)}" fill="${INK}" stroke="${GOLD}" stroke-width="1.6"/><path d="${path(s, ['M', -.09, -.09, 'L', .09, .09, 'M', .09, -.09, 'L', -.09, .09])}" stroke="${GOLD}" stroke-width="2" stroke-linecap="round"/>`;
  // where a ship on edge e floats: the middle of the edge, a little out from the shore
  function berth(g, T, e) {
    const [x, y] = mid(T.edgeAt(e)), H = E.geo(g).E[e].hexes, land = H.filter(h => E.isLand(g, h));
    if (land.length !== 1) return [x, y];
    const [hx, hy] = T.hexAt(land[0]), d = Math.hypot(x - hx, y - hy);
    return [x + (x - hx) / d * .13 * T.U, y + (y - hy) / d * .13 * T.U];
  }
  const wake = (T, e) => { const [[ax, ay], [bx, by]] = T.edgeAt(e), t = .1; return `<line x1="${f1(ax + (bx - ax) * t)}" y1="${f1(ay + (by - ay) * t)}" x2="${f1(bx - (bx - ax) * t)}" y2="${f1(by - (by - ay) * t)}" stroke="${look('wake', 0) || '#fff'}" stroke-opacity=".85" stroke-width="${look('wake', 2) || 3}" stroke-dasharray="${look('wake', 1) || '5 5'}" stroke-linecap="${look('wake', 3) || 'round'}"/>`; };
  function ship(g, T, e, p) {
    const [x, y] = berth(g, T, e), F = X(g).fleet, k = F ? F.line[p].indexOf(e) : -1;
    return wake(T, e) + at(x, y, (look('ship', T.colorOf(p), T.U) || boat(T.U, T.colorOf(p))) + (k >= 0 && k < F.war[p] ? at(-.24 * T.U, -.2 * T.U, swords(T.U)) : ''), `class="sea-ship" data-ship="${e}"`);
  }
  // the pirate: a bigger, black ship with a crossed sail. It lies beside the harbour token when its tile has one
  const pirateArt = s => `${boat(s * 1.45, '#2a2730', '#2a2730')}<path d="M${f1(s * .1)} ${f1(-s * .3)}l${f1(s * .2)} ${f1(s * .2)}m0 ${f1(-s * .2)}l${f1(-s * .2)} ${f1(s * .2)}" stroke="#fff" stroke-width="2.6" stroke-linecap="round"/>`;
  function pirateAt(g, T, h) {
    if (h < 0) { const xy = E.geo(g).V.map(v => [v.x * T.U, v.y * T.U]); return [Math.min(...xy.map(q => q[0])) + .55 * T.U, Math.max(...xy.map(q => q[1])) - .45 * T.U]; }
    const [x, y] = T.hexAt(h), port = g.ports.find(q => q.h === h); if (!port) return [x, y];
    const [mx, my] = mid(T.edgeAt(port.e)), d = Math.hypot(x - mx, y - my);
    return [x + (x - mx) / d * .42 * T.U, y + (y - my) / d * .42 * T.U];
  }
  const pirate = (g, T, h) => at(...pirateAt(g, T, h), look('pirate', T.U) || pirateArt(T.U), 'class="sea-pirate" style="pointer-events:none"');
  // the points a new area still gives this seat, on the highest tile of it
  function flags(c, T) {
    const g = c.g, Q = X(g), S = K().SC[scen(g)], U = T.U; if (!Q.each || (S.home && (c.seat < 0 || g.phase === 'setup'))) return '';
    const done = c.seat < 0 ? [1] : Q.home[c.seat].concat(Q.got[c.seat]), top = {};
    Q.region.forEach((r, h) => { if (r > 0 && !done.includes(r) && (!(r in top) || T.hexAt(h)[1] < T.hexAt(top[r])[1])) top[r] = h; });
    return Object.values(top).map(h => { const [x, y] = T.hexAt(h); return at(x, y - .6 * U, `<rect x="${-.36 * U}" y="${-.19 * U}" width="${.72 * U}" height="${.38 * U}" rx="${.19 * U}" fill="#1d1405" stroke="${GOLD}" stroke-width="1.6"/>${word('+' + Q.each, .34 * U, .12 * U, GOLD)}`, 'class="sea-flag"'); }).join('');
  }
  const portToken = (T, type) => { const r = NAME.indexOf(type), U = T.U; return `${disc(.29 * U, `fill="#f6ecd2" stroke="${r >= 0 ? ART.RES_COL[r] : '#6b4a2b'}" stroke-width="2.6"`)}${r >= 0 ? `<svg x="${f1(-.19 * U)}" y="${f1(-.19 * U)}" width="${f1(.38 * U)}" height="${f1(.38 * U)}" viewBox="0 0 20 20">${T.resIcon(r).replace(/^[^]*?<svg[^>]*>|<\/svg>[^]*$/g, '')}</svg>` : word('3:1', .27 * U, .1 * U, INK)}`; };
  // Lost tribe: what still lies on the edges of the small islands
  function tribeThings(g, T) {
    const Q = X(g).tribe, U = T.U, put = (e, html) => at(...berth(g, T, +e), html, 'class="sea-thing"');
    const cardEdges = Array.isArray(Q.cards) ? Q.cards : Object.keys(Q.cards);
    return Object.keys(Q.pts).map(e => put(e, `${disc(.27 * U, `fill="${GOLD}" stroke="${INK}" stroke-width="1.8"`)}${word('+1', .3 * U, .11 * U, INK)}`)).join('')
      + cardEdges.map(e => put(e, look('card', U) || `<rect x="${f1(-.19 * U)}" y="${f1(-.26 * U)}" width="${f1(.38 * U)}" height="${f1(.52 * U)}" rx="${f1(.06 * U)}" fill="#c9b6e8" stroke="${INK}" stroke-width="1.8"/><path d="${path(U, ['M', 0, -.12, 'L', .09, 0, 'L', 0, .12, 'L', -.09, 0, 'Z'])}" fill="#6d4aa0"/>`)).join('')
      + Object.keys(Q.ports).map(e => put(e, portToken(T, Q.ports[e]))).join('');
  }
  // Cloth trade: a village with its number and a dot for each cloth it still has
  const villages = (g, T) => X(g).cloth.v.map(V => { const [x, y] = [E.geo(g).V[V.at].x * T.U, E.geo(g).V[V.at].y * T.U], U = T.U;
    return at(x, y, `${look('roof', U)}${disc(.4 * U, `fill="#f6ecd2" stroke="${CLOTH}" stroke-width="3.2"`)}${word(V.n, .4 * U, .08 * U, V.n === 6 || V.n === 8 ? '#b3261e' : INK)}${[0, 1, 2, 3, 4].map(i => `<circle cx="${f1((i - 2) * .125 * U)}" cy="${f1(.21 * U)}" r="${f1(.05 * U)}" fill="${i < V.left ? CLOTH : '#d8ccb0'}"/>`).join('')}`, `class="sea-village" style="pointer-events:none${V.left ? '' : ';opacity:.6'}"`); }).join('');
  // Great works: a drawing of each (24 x 24), and the corners the Wall and the Bridge ask for
  const WORK = {
    castle: '<path d="M4 21V8h3v2h2V8h2V4h2v4h2v2h2V8h3v13h-6v-5a2 2 0 0 0-4 0v5z"/>',
    monument: '<path d="M6 21v-2h2l2-13 2-4 2 4 2 13h2v2z"/>',
    bridge: '<path d="M2 9h20v12h-4a6 6 0 0 0-12 0H2z"/>',
    theater: '<path d="M2 8 12 3l10 5v2H2zM4 11h3v8H4zM10.500 11h3v8h-3zM17 11h3v8h-3zM2 20h20v2H2z"/>',
    wall: '<path d="M2 21V7h4v3h4V7h4v3h4V7h4v14z"/>',
  };
  const workIcon = (w, px, col) => `<svg viewBox="0 0 24 24" width="${px}" height="${px}" fill="${col || 'currentColor'}" aria-hidden="true" style="flex:none;vertical-align:-3px">${WORK[w]}</svg>`;
  const corners = (g, T) => ['wall', 'bridge'].map(w => X(g).wonder[w].filter(v => g.vOwner[v] < 0).map(v => at(E.geo(g).V[v].x * T.U, E.geo(g).V[v].y * T.U, `${disc(.24 * T.U, `fill="#efe6d2" stroke="${INK}" stroke-width="1.6"`)}<svg x="${f1(-.16 * T.U)}" y="${f1(-.17 * T.U)}" width="${f1(.32 * T.U)}" height="${f1(.32 * T.U)}" viewBox="0 0 24 24" fill="#5b4327">${WORK[w]}</svg>`, 'class="sea-corner"')).join('')).join('');
  // Pirate islands: the way the pirates sail, the landing spots and the fortresses
  function westUnder(g, T) {
    const F = X(g).fleet, U = T.U, V = v => [E.geo(g).V[v].x * U, E.geo(g).V[v].y * U];
    const way = F.at < 0 ? '' : `<polygon points="${F.ring.map(h => T.hexAt(h).map(f1).join(',')).join(' ')}" fill="none" stroke="#10151f" stroke-opacity=".5" stroke-width="3" stroke-dasharray="1 9" stroke-linecap="round"/>`;
    return way + F.land.map((v, p) => (g.vOwner[v] >= 0 ? '' : at(...V(v), `<circle r="${f1(.2 * U)}" fill="#f6ecd2" stroke="${INK}" stroke-width="7"/><circle r="${f1(.2 * U)}" fill="#f6ecd2" stroke="${T.colorOf(p)}" stroke-width="4.400"/>`, 'class="sea-land"'))).join('');
  }
  const forts = (g, T) => { const F = X(g).fleet, U = T.U; return F.fort.map((v, p) => (F.lairs[p] < 1 ? '' : at(E.geo(g).V[v].x * U, E.geo(g).V[v].y * U,
    `${look('fort', T.colorOf(p), U) || `<path d="${path(U, ['M', -.34, .36, 'V', -.36, 'H', -.18, 'V', -.22, 'H', -.08, 'V', -.36, 'H', .08, 'V', -.22, 'H', .18, 'V', -.36, 'H', .34, 'V', .36, 'Z'])}" fill="${T.colorOf(p)}" stroke="${INK}" stroke-width="2.6" stroke-linejoin="round"/>`}<rect x="${f1(-.27 * U)}" y="${f1(-.06 * U)}" width="${f1(.54 * U)}" height="${f1(.28 * U)}" rx="${f1(.1 * U)}" fill="${INK}"/>${[0, 1, 2].map(i => `<circle cx="${f1((i - 1) * .16 * U)}" cy="${f1(.08 * U)}" r="${f1(.062 * U)}" fill="${i < F.lairs[p] ? '#fff' : '#5a5560'}"/>`).join('')}`, 'class="sea-fort" style="pointer-events:none"'))).join(''); };

  // corners where the map never allows a town: no odds there
  function noTown(g, v) {
    const Q = X(g), H = E.geo(g).V[v].hexes, main = H.some(h => Q.region[h] === 1);
    if (Q.tribe) return !H.some(h => g.hexNum[h] > 0); if (Q.cloth) return !main; if (Q.fleet) return !main && !Q.fleet.land.includes(v);
    return !!Q.wonder && g.phase === 'setup' && Q.wonder.bad.includes(v);
  }

  // ------------------------------------------------------------ what this seat is choosing (T.S; good for one state of the game)
  const keep = (c, T, k, v) => { T.S[k] = Object.assign({ n: c.g.logN }, v); T.render(); };
  const kept = (c, T, k) => (T.S[k] && T.S[k].n === c.g.logN ? T.S[k] : null);
  const placing = g => (g.phase === 'setup' && g.sub === 'road') || g.phase === 'roads';
  const moves = (c, t) => E.legal(c.g, c.seat).filter(m => m.t === t);
  const lifted = (c, T) => { const k = kept(c, T, 'lift'); return k && T.mode === 'sea.ship' && !K().liftWhy(c.g, c.seat, k.e) ? k.e : -1; };
  const isMine = c => c.toAct.includes(c.seat);
  const canBuild = c => E.left(c.g, c.seat, 'sea.ship') > 0 && E.affords(c.g, c.seat, 'sea.ship') && K().shipEdges(c.g, c.seat).length > 0;
  const canMove = c => (c.g.phase === 'main' ? K().movable(c.g, c.seat).filter(e => K().shipEdges(c.g, c.seat, e).length) : []);
  const portTypes = c => [...new Set(X(c.g).tribe.held[c.seat])];
  const portType = (c, T) => { const L = portTypes(c), k = kept(c, T, 'port'); return k && L.includes(k.type) ? k.type : L[0]; };
  function tapsOf(c, T) {
    const g = c.g, p = c.seat;
    if (placing(g)) {
      const road = moves(c, 'road').map(m => m.e);
      return moves(c, 'sea.ship').map(m => ({ at: 'e', id: m.e, do: road.includes(m.e) ? (cc, t) => keep(cc, t, 'both', { e: m.e }) : m }));
    }
    if (g.phase === 'robber') {
      const by = {}; moves(c, 'sea.pirate').forEach(m => { (by[m.h] = by[m.h] || []).push(m); });
      return Object.keys(by).filter(h => h >= 0).map(h => ({ at: 'h', id: +h, do: by[h].length < 2 ? by[h][0] : (cc, t) => keep(cc, t, 'rob', { h: +h }) }));
    }
    if (g.phase === 'sea.port') { const type = portType(c, T); return K().portSpots(g, p).map(e => ({ at: 'e', id: e, do: { t: 'sea.port', e, type } })); }
    if (T.mode === 'sea.ship') { // Ship: a glowing edge = build one there, a ringed ship of yours = pick it up, then a glowing edge
      const from = lifted(c, T);
      if (from < 0) return (canBuild(c) ? K().shipEdges(g, p) : []).map(e => ({ at: 'e', id: e, do: { t: 'sea.ship', e } })).concat(canMove(c).map(e => ({ at: 'e', id: e, ring: true, do: (cc, t) => keep(cc, t, 'lift', { e }) })));
      return K().shipEdges(g, p, from).map(to => ({ at: 'e', id: to, do: { t: 'sea.move', from, to } })).concat({ at: 'e', id: from, ring: true, do: (cc, t) => { t.S.lift = null; t.render(); } });
    }
    return [];
  }

  // ------------------------------------------------------------ pieces of html
  const btn = (label, go, more) => `<button class="btn ${more || ''}" data-xdo="${go}">${label}</button>`;
  const strip = inner => `<div class="row sea-x" style="margin-top:5px">${inner}</div>`;
  const tip = text => `<div class="small muted" style="margin-top:3px;line-height:16px">${text}</div>`;
  const note = text => `<span class="small muted grow">${text}</span>`;
  const dot = (T, p) => `<i class="pc" style="background:${T.colorOf(p)}"></i>`;
  const icon = (T, p) => `<svg viewBox="-20 -20 40 40" width="20" height="20" aria-hidden="true">${look('ship', T.colorOf(p), 40) || boat(44, T.colorOf(p))}</svg>`;
  const clothIcon = () => `<svg viewBox="0 0 20 20" width="12" height="12" aria-hidden="true">${look('ico', 'cloth') || '<path d="M2 3h16v13q-2.700 3-5.300 0t-5.400 0-5.300 0z" fill="#b98be0"/><path d="M2 7h16M2 11h16" stroke="#5d3585" stroke-width="1.800"/>'}</svg>`;
  const tiles = L => `<div class="bank-row sea-x" style="margin:6px 0 0;grid-template-columns:repeat(${L.length},minmax(0,1fr))">${L.join('')}</div>`;
  const goldGrid = (g, T) => tiles(CAP.map((n, r) => `<button class="bank-g" data-xdo="seaGold:${r}" style="--rc:${ART.RES_COL[r]}" ${g.bank[r] > 0 ? '' : 'disabled'} aria-label="${n}, ${g.bank[r]} left">${T.resIcon(r)}<span>${n}</span></button>`));
  // a player to take something from: name over what is there
  const pick = (T, name, col, what, go) => `<button class="bank-g" data-xdo="${go}" style="--rc:${col};padding:2px 3px"><span style="max-width:100%;overflow:hidden;text-overflow:ellipsis;white-space:nowrap">${T.esc(name)}</span><span class="bk-n">${what}</span></button>`;

  function extraOf(c, T) {
    const g = c.g, Q = X(g);
    if (placing(g)) {
      const both = kept(c, T, 'both'), any = moves(c, 'sea.ship').length; if (!any && g.phase === 'setup') return '';
      if (both) return strip(btn('Road', 'seaRoad:' + both.e, 'grow') + btn(icon(T, c.seat) + 'Ship', 'seaShip:' + both.e, 'grow'));
      return tip(any ? `${icon(T, c.seat).replace('<svg', '<svg style="vertical-align:-5px"')} On water it's a ship. On the coast you choose.` : 'No place for a ship now.');
    }
    if (g.phase === 'robber') {
      const L = moves(c, 'sea.pirate'), rob = kept(c, T, 'rob'), who = rob ? L.filter(m => m.h === rob.h) : [];
      if (!L.length) return Q.cloth ? tip('The pirate moves for you once you reach a village.') : '';
      const go = m => `seaRob:${m.h}:${m.from}:${m.cloth || 0}`, P = m => g.players[m.from];
      if (who.length > 2 || who.some(m => m.cloth)) return tiles(who.map(m => pick(T, P(m).name, T.colorOf(m.from), m.cloth ? `${Q.cloth.have[m.from]} cloth` : pl(P(m).res, 'card'), go(m))));
      if (who.length > 1) return strip(who.map(m => btn(`${dot(T, m.from)}${T.esc(P(m).name)} · ${P(m).res}`, go(m), 'grow')).join(''));
      const say = 'Or tap water to move the pirate and rob a ship there.'; return L.some(m => m.h < 0) ? strip(note(say) + btn('Pirate away', 'seaRob:-1:-1:0')) : tip(say);
    }
    let more = '';
    if (T.mode === 'sea.ship') {
      if (lifted(c, T) >= 0) more = tip('Now tap where it sails to.');
      else if (canMove(c).length) more = tip(canBuild(c) ? 'Glowing edge: build. Ringed ship: move it for free.' : 'Tap a ringed ship to move it for free.');
    }
    if (Q.wonder && g.phase === 'main') return more ? `<div style="min-height:49px">${more}</div>` : works(c, T);
    if (more) return more;
    if (Q.fleet && g.phase === 'main' && Q.fleet.lairs[c.seat] > 0 && K().lineOf(g, c.seat).pop() === Q.fleet.fort[c.seat]) { const w = Q.fleet.war[c.seat]; return tip(w ? `End turn attacks your fortress: below ${w} wins.` : 'End turn attacks your fortress, without warships.'); }
    if (Q.tribe && g.phase === 'main' && Q.tribe.held[c.seat].length) return tip(`You hold a ${portName(Q.tribe.held[c.seat][0])} harbour. It needs a town on a free coast.`);
    return '';
  }

  // Great works: the strip under the build buttons and the sheet with all five
  const NEED = { castle: 'A city and 6 points', monument: 'Road of 5, and a city at a harbour', bridge: 'A town at a bridge corner', theater: '2 cities', wall: 'A town at a wall corner' };
  const levels = n => `<span style="letter-spacing:2px;color:${GOLD}">${'●'.repeat(n)}<span style="opacity:.35">${'●'.repeat(4 - n)}</span></span>`;
  function works(c, T) {
    const W = X(c.g).wonder, w = W.of[c.seat], all = btn('Great works', 'seaWorks:0', w ? '' : 'grow');
    if (!w) return strip(all + (K().claims(c.g, c.seat).length ? `<span class="small" style="color:${GOLD}">You can claim one</span>` : ''));
    const l = W.lvl[c.seat], ok = l < 4 && E.affords(c.g, c.seat, 'sea.wonder');
    return strip(`${all}<button class="btn grow" data-xdo="seaBuild:0" ${ok ? '' : 'disabled'} style="gap:6px;padding:6px 8px">${workIcon(w, 18)}<span>Level ${l + 1}</span><span class="cost" style="display:inline-flex;gap:3px">${T.costHTML(K().WONDERS[w].cost)}</span></button>`);
  }
  function worksSheet(c, T) {
    const g = c.g, W = X(g).wonder, can = K().claims(g, c.seat), my = isMine(c) && g.phase === 'main';
    const row = w => { const o = W.of.indexOf(w), D = K().WONDERS[w];
      return `<div class="row" style="gap:10px;min-height:52px;border-top:1px solid var(--line);padding:5px 0">${workIcon(w, 30, o >= 0 ? T.colorOf(o) : '#d8ccb0')}
        <span class="grow" style="min-width:0"><b>${D.name}</b> <span class="cost" style="display:inline-flex;gap:3px;margin-left:4px">${T.costHTML(D.cost)}</span><br><span class="small muted">${o >= 0 ? `${T.esc(T.name(o))} ${levels(W.lvl[o])}` : NEED[w]}</span></span>
        ${o < 0 && !W.of[c.seat] ? `<button class="btn" data-xdo="seaClaim:${w}" ${my && can.includes(w) ? '' : 'disabled'}>Claim</button>` : ''}</div>`; };
    T.sheet(`<div class="sheet-h"><span class="h">Great works</span><button class="btn sm ghost" data-close>Close</button></div>
      <p class="small muted" style="margin:0 0 6px">One each. The cards are the price of 1 level. 4 levels win.</p>${Object.keys(K().WONDERS).map(row).join('')}`);
  }

  const WHY = { roll: 'The gold tile pays', found: 'You found gold', start: 'Your town is on gold', fleet: 'You beat the pirates' };
  function panelOf(c, T) {
    const g = c.g, d = E.phaseData(g);
    if (g.phase === 'sea.gold') return { title: `${WHY[d.why]}: pick ${cards(d.left[c.seat])}`, html: goldGrid(g, T) };
    if (g.phase === 'sea.port') { const L = portTypes(c), on = portType(c, T);
      return { title: `Place your ${portName(on)} harbour`, text: 'Tap a glowing coast at a town of yours.', html: L.length < 2 ? '' : strip(L.map((t, i) => btn(portName(t), 'seaPort:' + i, `grow${t === on ? ' primary' : ''}`)).join('')) }; }
    if (g.phase === 'sea.take') return { title: 'You rolled a 7: take a card', html: tiles(g.players.map((P, i) => (i !== c.seat && P.res > 0 ? pick(T, P.name, T.colorOf(i), pl(P.res, 'card'), 'seaTake:' + i) : '')).filter(Boolean).concat(pick(T, 'Nobody', '#666', 'skip', 'seaTake:-1'))) };
    return {};
  }

  function buttonsOf(c, T, L) {
    const g = c.g, p = c.seat, left = E.left(g, p, 'sea.ship');
    L.splice(1, 0, { id: 'sea.ship', label: 'Ship', cost: E.costOf(g, p, 'sea.ship'), left, ok: canBuild(c) || canMove(c).length > 0 });
    return L;
  }

  // what a player has won on this map, as a small tag on the edge of the player's card (no line of its own: on a phone every line
  // pushes the buttons down)
  function wonOf(g, p) {
    const Q = X(g), out = [];
    if (Q.each && Q.got[p].length) out.push(['Points for new islands', `⚑ ${Q.each * Q.got[p].length}`]);
    if (Q.tribe && Q.tribe.vp[p]) out.push(['Points from the tribe', `★ ${Q.tribe.vp[p]}`]);
    if (Q.cloth && Q.cloth.have[p]) out.push(['Cloth: 2 are 1 point', `${clothIcon()} ${Q.cloth.have[p]}`]);
    if (Q.wonder && Q.wonder.of[p]) out.push([K().WONDERS[Q.wonder.of[p]].name, `${workIcon(Q.wonder.of[p], 12)} ${Q.wonder.lvl[p]}/4`]);
    if (Q.fleet && Q.fleet.lairs[p] > 0 && Q.fleet.war[p]) out.push(['Warships', `⚔ ${Q.fleet.war[p]}`]);
    return out;
  }
  const tag = (L, where) => (L.length ? `<div class="sea-seat" style="position:absolute;right:6px;${where};z-index:1;display:flex;gap:6px;align-items:center;height:16px;padding:0 6px;border-radius:8px;background:#1d1405;box-shadow:0 0 0 1px ${GOLD};color:${GOLD};font-size:11px;font-weight:700;white-space:nowrap">${L.map(([title, html]) => `<span title="${title}" style="display:inline-flex;align-items:center;gap:2px">${html}</span>`).join('')}</div>` : '');
  // under my own hand: my tag, on the upper edge. On a phone the board gives way to the action box: Great works has a line more there,
  // and development cards (all five kinds, one bought this turn) make the hand higher. That room is kept all game, so the board never
  // changes size; + 54 with the card count, as in style.css; with Cities and Knights ck-ui.js sets the size. On a laptop the players' cards lie under each other: their tag goes to the left, away
  // from the next card's Longest road / Largest army (both together take the whole width, so that card moves down)
  // with Cities and Knights there are 8 build buttons: still one row on a phone, so the board keeps its size
  const WITH_CK_CSS = '@media(max-width:899px){.builds:has(>:nth-child(8):last-child){grid-template-columns:repeat(8,minmax(0,1fr))!important;gap:4px}.builds:has(>:nth-child(8):last-child) .bld-btn{font-size:11.5px}.builds:has(>:nth-child(7):last-child) .bld-btn{font-size:12.5px}}@media(min-width:900px) and (min-height:501px){.builds:has(>:nth-child(5):last-child) .bld-btn{font-size:12.5px}.builds:has(>:nth-child(7):last-child){grid-template-columns:repeat(4,minmax(0,1fr))!important}.ck-bar .ck-tr{width:84px}.ck-bar .ck-cards{width:58px}.ck-bar .ck-ship .t{gap:3px}}'; // laptop: these maps leave the hand 330 px
  const mineOf = c => { const W = X(c.g).wonder, low = (sel, px) => `${sel} .board-wrap.board-wrap{max-height:max(200px,calc(100dvh - ${px}px))}`;
    return `<style>#mine{position:relative}${c.g.x.ck ? WITH_CK_CSS : ''}
      @media(max-width:899px) and (min-height:501px){${c.g.x.ck ? '' : low('body.at-table:not(.game-over)', W ? 393 : 368) + low('body.at-table.cc-on:not(.game-over)', W ? 447 : 422)}}
      @media(min-width:900px) and (min-height:501px){body.at-table .seats .sea-seat{right:auto!important;bottom:-14px!important;left:6px}body.at-table .seats .opp:has(.sea-seat)+.opp:has(.aw+.aw){margin-top:14px}}</style>${tag(wonOf(c.g, c.seat), 'top:-10px')}`; };

  // ------------------------------------------------------------ log lines, sounds
  const tileName = e => (e.res >= 0 ? NAME[e.res] : e.res === E.TILE.GOLD ? 'gold' : e.res === E.TILE.SEA ? 'open sea' : 'a desert');
  const work = e => K().WONDERS[e.w].name;
  // a ship that cost no cards names the card, as a free road does (js/app.js, freeBy)
  function freeBy(g, e) {
    const q = g.log.filter(x => x.n < e.n && x.p === e.p && ['play', 'ck.play', 'roll', 'end'].includes(x.k)).pop(), ck = E.X.uis && E.X.uis.ck;
    const name = !q || !q.card ? '' : q.k === 'play' ? (q.card === 'R' ? 'Road Building' : '') : ((ck && ck.cards[q.card]) || {}).name;
    return name ? ` (free: ${name})` : ' (free)';
  }
  function line(g, e, me, who) {
    const whom = p => (p === me ? 'you' : (g.players[p] || {}).name), your = e.p === me ? 'your' : 'the';
    switch (e.k) {
      case 'sea.ship': return e.setup ? '' : `${who} built a ship${e.free ? freeBy(g, e) : ''}`;
      case 'sea.move': return `${who} moved a ship`;
      case 'sea.found': return `${who} found ${tileName(e)}${e.num ? ` (${e.num})` : ''}${e.got ? ': +1 card' : ''}`;
      case 'sea.gold': return `${who} took ${NAME[e.r]} for gold`;
      case 'sea.island': return `${who} reached a new island: +${e.c}`;
      case 'sea.token': return `${who} got a point from the tribe`;
      case 'sea.card': return `${who} got a card from the tribe`;
      case 'sea.harbour': return `${who} got a ${portName(e.type)} harbour from the tribe`;
      case 'sea.port': return `${who} placed a ${portName(e.type)} harbour`;
      case 'sea.link': return `${who} reached the ${X(g).cloth.v[e.v].n} village${e.c ? ': +1 cloth' : ''}`;
      case 'sea.cloth': return `${who} got 1 cloth from the ${X(g).cloth.v[e.v].n} village`;
      case 'sea.robcloth': return `${who} moved the pirate and took 1 cloth from ${whom(e.from)}`;
      case 'sea.claim': return `${who} claimed the ${work(e)}`;
      case 'sea.wonder': return `${who} built level ${e.l} of the ${work(e)}`;
      case 'sea.fleet': return '';
      case 'sea.raid': return e.c > 0 ? `${who} beat the pirates (${e.w} against ${e.s})` : e.c < 0 ? `${who} lost ${pl(-e.c, 'card')} to the pirates (${e.w} against ${e.s})` : e.w < e.s ? `${who} lost to the pirates, but had no cards (${e.w} against ${e.s})` : `${who} held off the pirates (${e.w} against ${e.s})`;
      case 'sea.attack': return e.lost ? `${who} attacked ${your} fortress, rolled ${e.d} and lost ${pl(e.lost, 'ship')}` : e.w > e.d ? `${who} attacked ${your} fortress, rolled ${e.d} and won${e.left ? `: ${e.left} to go` : ''}` : `${who} attacked ${your} fortress, rolled ${e.d}: nothing`;
      case 'sea.fort': return `${who} took ${your} fortress back`;
      case 'sea.war': return `${who} got a warship`;
      case 'robber': if (!e.pirate) return undefined;
        if (X(g).fleet) return e.from >= 0 ? `${who} took ${e.r >= 0 ? '1 ' + NAME[e.r] : 'a card'} from ${whom(e.from)}` : `${who} took nothing`;
        return `${who} ${e.h < 0 ? 'sent the pirate away' : 'moved the pirate'}${e.from >= 0 ? ` and robbed ${whom(e.from)}${e.r >= 0 ? ` (1 ${NAME[e.r] || E.kinds(g)[e.r]})` : ''}` : ''}`;
      default: return undefined;
    }
  }
  // ---- the notice in the middle (js/notice.js): cloth or cards taken from this seat, the pirates at its towns, its own fight at the
  // fortress (a die decides), and every fortress taken back (it is needed to win). Fights of the others are in the log line
  const RED = '#ff9d8a', GREEN = '#6ee7a8';
  function notice(c, T, e, newer, o) {
    const g = c.g, me = c.seat, mine = e.p === me, N = (g.players[e.p] || {}).name, NT = root.CatanNotice, how = () => (NT ? NT.robbedHow(g, e, o) : ''); if (me < 0) return null;
    switch (e.k) {
      case 'sea.robcloth': return e.from === me && !mine ? { t: `${N} robbed you with the pirate`, d: ['You lost 1 cloth.', how()].filter(Boolean) } : null;
      case 'robber': return X(g).fleet && e.pirate && e.from === me && !mine ? { t: `${N} took a card from you`, d: [`You lost ${e.r >= 0 ? `1 ${o.res[e.r]}` : 'a card'}.`, how()].filter(Boolean) } : null; // that map has no pirate to move
      case 'sea.raid': return !mine ? null : { t: 'The pirates attacked you', nums: [['Pirates', e.s, RED], ['Your warships', e.w, GREEN]], good: e.c >= 0,
        d: e.w > e.s ? ['You won.', 'Pick a card.'] : e.w === e.s ? ['Nobody won, nothing is lost.'] : ['The pirates won.', e.c < 0 ? `You lost ${pl(-e.c, 'card')}.` : 'You had no cards to lose.'] };
      case 'sea.attack': return !mine ? null : { t: 'You attacked your fortress', nums: [['Fortress', e.d, RED], ['Your warships', e.w, GREEN]], good: e.w > e.d,
        d: e.w > e.d ? ['You won.'].concat(e.left ? `${pl(e.left, 'win')} to go.` : []) : [e.w === e.d ? 'Nobody won.' : 'The fortress won.', e.lost ? `You lost ${pl(e.lost, 'ship')}.` : 'You had no ship to lose.'] };
      case 'sea.fort': return { t: mine ? 'Your fortress is yours again' : `${N} took their fortress back`, d: [mine ? 'It is a town of yours now.' : 'It is a town of theirs now.', `${mine ? 'You win' : 'They win'} with ${goal('pirates', g.x.on)} points.`], good: true };
      default: return null;
    }
  }
  const still = () => !root.FX || !root.FX.settings.animations || root.matchMedia('(prefers-reduced-motion: reduce)').matches;
  function turnOver(h) { // the tile turns over like a card
    document.querySelectorAll(`#static .hex[data-h="${h}"], #static .tok[data-num="${h}"]`).forEach(el => {
      if (!el.animate) return; el.style.transformBox = 'fill-box'; el.style.transformOrigin = 'center';
      el.animate(still() ? [{ opacity: 0 }, { opacity: 1 }] : [{ transform: 'scaleX(0)' }, { transform: 'scaleX(1)' }], { duration: 420, easing: 'ease-out' });
    });
  }
  // sound, and what else: a ring on the board (what, id) and a line on top (always = also when it's mine, others = when it isn't)
  const SHOW = {
    'sea.ship': ['slide', e => ['e', e.e]], 'sea.move': ['slide', e => ['e', e.to]], 'sea.gold': ['cardDeal'], 'sea.island': ['ding', null, 'always'],
    'sea.token': ['ding', null, 'always'], 'sea.card': ['cardDeal', null, 'always'], 'sea.harbour': ['ding', null, 'always'], 'sea.port': ['slide', e => ['e', e.e]],
    'sea.link': ['ding', (e, g) => ['v', X(g).cloth.v[e.v].at], 'always'], 'sea.cloth': ['cardDeal'], 'sea.robcloth': ['stamp', e => ['h', e.h], 'always'],
    'sea.claim': ['ding', null, 'always'], 'sea.wonder': ['stamp', null, 'always'], 'sea.fleet': ['slide', e => ['h', e.h]], 'sea.raid': ['stamp', null, 'mine'],
    'sea.attack': ['stamp', (e, g) => ['v', X(g).fleet.fort[e.p]], 'always'], 'sea.fort': ['ding', (e, g) => ['v', X(g).fleet.fort[e.p]], 'always'], 'sea.war': ['ding', e => ['e', e.e]],
  };
  function fxOf(c, T, e) {
    const other = e.p !== c.seat, who = e.p === c.seat ? 'You' : (c.g.players[e.p] || {}).name, S = SHOW[e.k];
    if (e.k === 'sea.found') { T.FX.play('cardFlip'); turnOver(e.h); T.mark('h', e.h); if (!other) T.toast(line(c.g, e, c.seat, who)); return true; }
    if (e.k === 'robber' && e.pirate && e.h < 0) { T.FX.play('stamp'); if (e.from === c.seat) T.toast(`${who} robbed you`); return true; }
    if (!S) return false;
    T.FX.play(S[0]); if (S[1] && (other || e.k === 'sea.fleet' || S[1](e, c.g)[0] !== 'e')) T.mark(...S[1](e, c.g));
    if (S[2] === 'always' || (S[2] === 'mine' && !other)) T.toast(line(c.g, e, c.seat, who)); return true;
  }

  function robbingOf(c, T) { // the pirate's tile is tapped and there is somebody to choose from
    const rob = kept(c, T, 'rob'), who = rob ? moves(c, 'sea.pirate').filter(m => m.h === rob.h) : [];
    return who.length > 1 || who.some(m => m.cloth) ? ['Rob who?', 'Or tap another tile.'] : undefined;
  }
  function waitingOf(c, T) {
    const g = c.g, who = list(c.toAct.map(T.name)), many = c.toAct.length > 1;
    if (g.phase === 'sea.gold') return `${who} pick${many ? '' : 's'} a card for ${E.phaseData(g).why === 'fleet' ? 'beating the pirates' : 'gold'}`;
    if (g.phase === 'sea.port') return `${who} places a harbour`;
    if (g.phase === 'sea.take') return `${who} rolled a 7 and takes a card`;
    return undefined;
  }

  // ------------------------------------------------------------ How to play
  const WITH_CK = `<p><b>With Cities &amp; Knights:</b></p><ul><li>Barbarians count the cities on all islands, and every awake knight helps.</li>
    <li>A knight may stand on the coast at your ship and walk along your ships, also out to sea. A knight of somebody else on your line cuts it.</li>
    <li>The pirate sleeps until the barbarians have landed once, like the robber. A knight beside him can chase him away.</li>
    <li>Road Building and Diplomacy work on ships too.</li></ul>`;
  const rulesOf = (o, on) => { const id = o && MAPS[o.scenario] ? o.scenario : 'shores', S = K().SC[id], ck = x0(on).ck; return `<p><b>${T0(id)}</b>, first to ${goal(id, on)} points.</p>${MAPS[id].how}
    <p><b>Ships</b> cost 1 wood and 1 sheep. They are roads on water: each one joins your town or another ship of yours. A road and a ship join only at your own town. You have 15. At the start a town on the coast may get a ship in place of its road.</p>
    <p><b>Moving:</b> once a turn you may move one ship for free, if one end of it is loose and it wasn't built this turn.</p>
    <p>${S.noRoute ? 'There is no <b>longest road</b> on this map.' : '<b>Longest road</b> counts roads and ships together.'}</p>
    ${['tribe', 'cloth', 'pirates'].includes(id) ? '' : `<p><b>Gold tiles</b> pay any ${ck ? 'resource you like, no commodities' : 'card you like'}: 1 for a town, 2 for a city.</p>`}
    ${S.noPirate ? '' : `<p><b>Pirate:</b> on a 7${ck ? '' : ' or with a knight'}, move the robber or the pirate. The pirate sits on water. No ship can be built or moved beside it, and you rob one player with a ship there.</p>`}${ck ? WITH_CK : ''}`; };

  E.X.ui('sea', {
    under(c, T) {
      const g = c.g, Q = X(g);
      return (Q.fleet ? westUnder(g, T) : '') + (Q.wonder ? corners(g, T) : '') + (Q.tribe ? tribeThings(g, T) : '') + Q.ship.map((p, e) => (p < 0 ? '' : ship(g, T, e, p))).join('');
    },
    over(c, T) {
      const g = c.g, S = K().SC[scen(g)], Q = X(g); let h = flags(c, T);
      if (Q.cloth) h += villages(g, T); if (Q.fleet) h += forts(g, T);
      if (!S.noPirate) h += pirate(g, T, Q.pirate); else if (Q.fleet && Q.fleet.at >= 0) h += pirate(g, T, Q.fleet.ring[Q.fleet.at]);
      const both = placing(g) && isMine(c) && kept(c, T, 'both'), rob = g.phase === 'robber' && isMine(c) && kept(c, T, 'rob');
      if (both) { const [[ax, ay], [bx, by]] = T.edgeAt(both.e), q = (a, b) => f1(a + (b - a) * .28); h += `<line x1="${q(ax, bx)}" y1="${q(ay, by)}" x2="${q(bx, ax)}" y2="${q(by, ay)}" stroke="${GOLD}" stroke-width="13" stroke-linecap="round"/>`; }
      if (rob) h += `<polygon points="${T.hexPts(rob.h).map(q => q.join(',')).join(' ')}" fill="rgba(255,240,180,.35)"/>`;
      return h;
    },
    taps: tapsOf, buttons: buttonsOf, panel: panelOf, extra: extraOf, robbing: robbingOf, waiting: waitingOf, seat: (c, T, p) => tag(wonOf(c.g, p), 'bottom:-11px'), mine: mineOf, noTown,
    describe: line, fx: fxOf, notice,
    pace: { 'sea.ship': 1000, 'sea.move': 1000, 'sea.found': 1500, 'sea.gold': 900, 'sea.island': 1500, 'sea.token': 1300, 'sea.card': 1300, 'sea.harbour': 1300, 'sea.port': 900, 'sea.link': 1300, 'sea.cloth': 350, 'sea.robcloth': 1300,
      'sea.claim': 1500, 'sea.wonder': 1500, 'sea.fleet': 900, 'sea.raid': 900, 'sea.attack': 1700, 'sea.fort': 1700, 'sea.war': 900 },
    cards: { 'sea.war': { name: 'Warship' } },
    options: [
      { id: 'scenario', label: 'Map', def: 'shores', get sub() { return mapSub(); },
        show: (n, o, on) => { now = { n, o, on }; return true; },
        values: (n, o, on) => ids(on).map(id => [id, T0(id) + (fits(id, n) ? '' : ' (3-4 players)'), fits(id, n)]),
        card: id => ({ name: T0(id), note: noteOf(id) }) },
      { id: 'mixed', label: 'Mixed board', at: 'board', def: true /* only for who never chose (Tim 2026-12-31) */, off: false, show: (n, o) => o.scenario !== 'world' && !(K().SC[o.scenario] || {}).noMix },
    ],
    off: ['board', 'balanced', 'spread'],
    ports: g => X(g).tribe && X(g).tribe.ports, // the harbours lying at sea: a shuffle changes them too
    get seatOff() { const c = root.__catan && root.__catan.current(), S = c && c.g.x && c.g.x.sea && K().SC[scen(c.g)]; return !S || !S.noRoute ? [] : S.noRobber ? ['knights', 'road'] : ['road']; }, // no longest road, no knights on that map
    vp: (o, on) => goal(K().SC[o.scenario] ? o.scenario : 'shores', on),
    rules: rulesOf,
    actions: {
      seaRoad(c, T, e) { T.act({ t: 'road', e: +e }); },
      seaShip(c, T, e) { T.act({ t: 'sea.ship', e: +e }); },
      seaGold(c, T, r) { T.act({ t: 'sea.gold', r: +r }); },
      seaRob(c, T, a) { const [h, from, cloth] = a.split(':').map(Number); T.act(cloth ? { t: 'sea.pirate', h, from, cloth: 1 } : { t: 'sea.pirate', h, from }); },
      seaPort(c, T, i) { keep(c, T, 'port', { type: portTypes(c)[+i] }); },
      seaTake(c, T, p) { T.act({ t: 'sea.take', from: +p }); },
      seaWorks(c, T) { worksSheet(c, T); },
      seaClaim(c, T, w) { T.closeSheet(() => T.act({ t: 'sea.claim', w })); },
      seaBuild(c, T) { T.act({ t: 'sea.wonder' }); },
    },
  });
})(window);
