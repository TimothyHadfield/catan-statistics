// Islands (`sea`): the page part. Ships, pirate and island flags on the board, what may be tapped, the choices in the action
// box, log lines, settings and rules text. Rules: js/x/sea.js, page interface: docs/expansions/API.md section 8.
(function (root) {
  'use strict';
  const E = root.CatanEngine, ART = root.CatanArt, K = () => E.X.mods.sea.tools;
  const X = g => g.x.sea, scen = g => g.rules.x.sea.scenario;
  const NAME = ['wood', 'brick', 'sheep', 'wheat', 'ore'], CAP = ['Wood', 'Brick', 'Sheep', 'Wheat', 'Ore'], INK = '#15110d';
  const cards = n => (n === 1 ? 'a card' : n + ' cards'), an = r => (r === 4 ? 'an ' : 'a ') + NAME[r];
  const list = a => (a.length < 2 ? a.join('') : a.slice(0, -1).join(', ') + ' and ' + a[a.length - 1]);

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
  };
  const ids = () => Object.keys(MAPS).filter(id => K().SC[id]);
  const fits = (id, n) => K().seatsFor(id).includes(n), small = id => !K().seatsFor(id).includes(5);
  const goal = id => K().SC[id].goal;
  let now = { n: 4, o: { scenario: 'shores' } }; // what Settings is drawing (`show` is asked right before `sub`)
  const mapSub = () => MAPS[now.o.scenario].line + ` To ${goal(now.o.scenario)} points.` + (small(now.o.scenario) ? ' For 3 or 4 players.' : '');

  // ------------------------------------------------------------ drawing
  const f1 = x => +x.toFixed(1), mid = ([[ax, ay], [bx, by]]) => [(ax + bx) / 2, (ay + by) / 2];
  // a small sailing boat round (0, 0), s = svg units per tile radius
  const boat = (s, col, sail) => {
    const p = a => a.map(k => (typeof k === 'number' ? f1(k * s) : k)).join(' ');
    return `<path d="${p(['M', -.06, .1, 'V', -.3, 'L', -.26, .04, 'H', -.06, 'Z'])}" fill="${sail || '#fff8e6'}" stroke="${INK}" stroke-width="1.4" stroke-linejoin="round"/>
      <path d="${p(['M', 0, .08, 'V', -.42, 'Q', .3, -.2, .3, .04, 'H', 0, 'Z'])}" fill="${col}" stroke="${INK}" stroke-width="1.6" stroke-linejoin="round"/>
      <path d="${p(['M', -.38, .1, 'H', .38, 'Q', .32, .34, .18, .34, 'H', -.18, 'Q', -.32, .34, -.38, .1, 'Z'])}" fill="${col}" stroke="${INK}" stroke-width="1.8" stroke-linejoin="round"/>`;
  };
  // where a ship on edge e floats: the middle of the edge, a little out from the shore
  function berth(g, T, e) {
    const [x, y] = mid(T.edgeAt(e)), H = E.geo(g).E[e].hexes, land = H.filter(h => E.isLand(g, h));
    if (land.length !== 1) return [x, y];
    const [hx, hy] = T.hexAt(land[0]), d = Math.hypot(x - hx, y - hy);
    return [x + (x - hx) / d * .13 * T.U, y + (y - hy) / d * .13 * T.U];
  }
  const wake = (T, e) => { const [[ax, ay], [bx, by]] = T.edgeAt(e), t = .1; return `<line x1="${f1(ax + (bx - ax) * t)}" y1="${f1(ay + (by - ay) * t)}" x2="${f1(bx - (bx - ax) * t)}" y2="${f1(by - (by - ay) * t)}" stroke="#fff" stroke-opacity=".85" stroke-width="3" stroke-dasharray="5 5" stroke-linecap="round"/>`; };
  function ship(g, T, e, p, cls) {
    const [x, y] = berth(g, T, e);
    return `${wake(T, e)}<g class="sea-ship ${cls || ''}" data-ship="${e}" transform="translate(${f1(x)},${f1(y)})">${boat(T.U, T.colorOf(p))}</g>`;
  }
  // the pirate: a bigger, black ship with a crossed sail. It lies beside the harbour token when its tile has one
  const pirateArt = s => `${boat(s * 1.45, '#2a2730', '#2a2730')}<path d="M${f1(s * .1)} ${f1(-s * .3)}l${f1(s * .2)} ${f1(s * .2)}m0 ${f1(-s * .2)}l${f1(-s * .2)} ${f1(s * .2)}" stroke="#fff" stroke-width="2.6" stroke-linecap="round"/>`;
  function pirateAt(g, T) {
    const h = X(g).pirate;
    if (h < 0) { const xy = E.geo(g).V.map(v => [v.x * T.U, v.y * T.U]); return [Math.min(...xy.map(q => q[0])) + .55 * T.U, Math.max(...xy.map(q => q[1])) - .45 * T.U]; }
    const [x, y] = T.hexAt(h), port = g.ports.find(q => q.h === h); if (!port) return [x, y];
    const [mx, my] = mid(T.edgeAt(port.e)), d = Math.hypot(x - mx, y - my);
    return [x + (x - mx) / d * .42 * T.U, y + (y - my) / d * .42 * T.U];
  }
  // the points a new area still gives this seat, on the highest tile of it
  function flags(c, T) {
    const g = c.g, Q = X(g), S = K().SC[scen(g)]; if (!Q.each || (S.home && (c.seat < 0 || g.phase === 'setup'))) return '';
    const done = c.seat < 0 ? [1] : Q.home[c.seat].concat(Q.got[c.seat]), top = {};
    Q.region.forEach((r, h) => { if (r > 0 && !done.includes(r) && (!(r in top) || T.hexAt(h)[1] < T.hexAt(top[r])[1])) top[r] = h; });
    return Object.values(top).map(h => { const [x, y] = T.hexAt(h), U = T.U; return `<g class="sea-flag" transform="translate(${f1(x)},${f1(y - .69 * U)})"><rect x="${-.36 * U}" y="${-.19 * U}" width="${.72 * U}" height="${.38 * U}" rx="${.19 * U}" fill="#1d1405" stroke="#ffe08a" stroke-width="1.6"/><text y="${.12 * U}" text-anchor="middle" style="font:800 ${.34 * U}px system-ui,sans-serif;fill:#ffe08a">+${Q.each}</text></g>`; }).join('');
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
  const icon = (T, p) => `<svg viewBox="-20 -20 40 40" width="20" height="20" aria-hidden="true">${boat(44, T.colorOf(p))}</svg>`;
  const goldGrid = (g, T) => `<div class="bank-row" style="margin:6px 0 0">${CAP.map((n, r) => `<button class="bank-g" data-xdo="seaGold:${r}" style="--rc:${ART.RES_COL[r]}" ${g.bank[r] > 0 ? '' : 'disabled'} aria-label="${n}, ${g.bank[r]} left">${T.resIcon(r)}<span>${n}</span></button>`).join('')}</div>`;

  function extraOf(c, T) {
    const g = c.g;
    if (placing(g)) {
      const both = kept(c, T, 'both'), any = moves(c, 'sea.ship').length; if (!any && g.phase === 'setup') return '';
      if (both) return strip(btn('Road', 'seaRoad:' + both.e, 'grow') + btn(icon(T, c.seat) + 'Ship', 'seaShip:' + both.e, 'grow'));
      return tip(any ? `${icon(T, c.seat).replace('<svg', '<svg style="vertical-align:-5px"')} On water it's a ship. On the coast you choose.` : 'No place for a ship now.');
    }
    if (g.phase === 'robber') {
      const L = moves(c, 'sea.pirate'), rob = kept(c, T, 'rob'), who = rob ? L.filter(m => m.h === rob.h) : []; if (!L.length) return '';
      if (who.length > 1) return strip(who.map(m => btn(`${dot(T, m.from)}${T.esc(g.players[m.from].name)} · ${m.cloth ? 'cloth' : g.players[m.from].res}`, `seaRob:${m.h}:${m.from}:${m.cloth || 0}`, 'grow')).join(''));
      const say = 'Or tap water to move the pirate and rob a ship there.'; return L.some(m => m.h < 0) ? strip(note(say) + btn('Pirate away', 'seaRob:-1:-1:0')) : tip(say);
    }
    if (T.mode === 'sea.ship') {
      if (lifted(c, T) >= 0) return tip('Now tap where it sails to.');
      if (canMove(c).length) return tip(canBuild(c) ? 'Glowing edge: build. Ringed ship: move it for free.' : 'Tap a ringed ship to move it for free.');
    }
    return '';
  }

  const WHY = { roll: 'The gold tile pays', found: 'You found gold', start: 'Your town is on gold' };
  function panelOf(c, T) {
    const g = c.g, d = E.phaseData(g);
    if (g.phase === 'sea.gold') { const k = d.left[c.seat]; return { title: `${WHY[d.why]}: pick ${cards(k)}`, html: goldGrid(g, T) }; }
    return {};
  }

  function buttonsOf(c, T, L) {
    const g = c.g, p = c.seat, left = E.left(g, p, 'sea.ship');
    L.splice(1, 0, { id: 'sea.ship', label: 'Ship', cost: E.costOf(g, p, 'sea.ship'), left, ok: canBuild(c) || canMove(c).length > 0 });
    return L;
  }

  // a small tag on the lower edge of a player's card (no line of its own: on a phone every line pushes the buttons down)
  const tag = L => (L.length ? `<div class="sea-seat" style="position:absolute;right:6px;bottom:-11px;z-index:1;display:flex;gap:6px;align-items:center;height:16px;padding:0 6px;border-radius:8px;background:#1d1405;box-shadow:0 0 0 1px #ffe08a;color:#ffe08a;font-size:11px;font-weight:700;white-space:nowrap">${L.map(([title, html]) => `<span title="${title}" style="display:inline-flex;align-items:center;gap:2px">${html}</span>`).join('')}</div>` : '');
  function seatOf(c, T, p) {
    const Q = X(c.g), out = [];
    if (Q.each && Q.got[p].length) out.push(['Points for new islands', `⚑ ${Q.each * Q.got[p].length}`]);
    return tag(out);
  }

  // ------------------------------------------------------------ log lines, sounds
  const tileName = e => (e.res >= 0 ? NAME[e.res] : e.res === E.TILE.GOLD ? 'gold' : e.res === E.TILE.SEA ? 'open sea' : 'a desert');
  function line(g, e, me, who) {
    const whom = p => (p === me ? 'you' : (g.players[p] || {}).name);
    switch (e.k) {
      case 'sea.ship': return e.setup ? '' : `${who} built a ship`;
      case 'sea.move': return `${who} moved a ship`;
      case 'sea.found': return `${who} found ${tileName(e)}${e.num ? ` (${e.num})` : ''}${e.got ? ': +1 card' : ''}`;
      case 'sea.gold': return `${who} took ${NAME[e.r]} for gold`;
      case 'sea.island': return `${who} reached a new island: +${e.c}`;
      case 'robber': if (!e.pirate) return undefined;
        return `${who} ${e.h < 0 ? 'sent the pirate away' : 'moved the pirate'}${e.from >= 0 ? ` and robbed ${whom(e.from)}${e.r >= 0 ? ` (1 ${NAME[e.r]})` : ''}` : ''}`;
      default: return undefined;
    }
  }
  const still = () => !root.FX || !root.FX.settings.animations || root.matchMedia('(prefers-reduced-motion: reduce)').matches;
  function turnOver(h) { // the tile turns over like a card
    document.querySelectorAll(`#static .hex[data-h="${h}"], #static .tok[data-num="${h}"]`).forEach(el => {
      if (!el.animate) return; el.style.transformBox = 'fill-box'; el.style.transformOrigin = 'center';
      el.animate(still() ? [{ opacity: 0 }, { opacity: 1 }] : [{ transform: 'scaleX(0)' }, { transform: 'scaleX(1)' }], { duration: 420, easing: 'ease-out' });
    });
  }
  function fxOf(c, T, e) {
    const other = e.p !== c.seat, who = e.p === c.seat ? 'You' : (c.g.players[e.p] || {}).name;
    if (e.k === 'sea.ship' || e.k === 'sea.move') { T.FX.play('slide'); if (other) T.mark('e', e.k === 'sea.ship' ? e.e : e.to); return true; }
    if (e.k === 'sea.found') { T.FX.play('cardFlip'); turnOver(e.h); T.mark('h', e.h); if (!other) T.toast(line(c.g, e, c.seat, who)); return true; }
    if (e.k === 'sea.gold') { T.FX.play('cardDeal'); return true; }
    if (e.k === 'sea.island') { T.FX.play('ding'); T.toast(line(c.g, e, c.seat, who)); return true; }
    if (e.k === 'robber' && e.pirate && e.h < 0) { T.FX.play('stamp'); if (e.from === c.seat) T.toast(`${who} robbed you`); return true; }
    return false;
  }

  function waitingOf(c, T) {
    const g = c.g, who = list(c.toAct.map(T.name)), many = c.toAct.length > 1;
    if (g.phase === 'sea.gold') return `${who} pick${many ? '' : 's'} a card for gold`;
    return undefined;
  }

  // ------------------------------------------------------------ How to play
  const rulesOf = o => { const id = o && MAPS[o.scenario] ? o.scenario : 'shores'; return `<p><b>${T0(id)}</b>, first to ${goal(id)} points.</p>${MAPS[id].how}
    <p><b>Ships</b> cost 1 wood and 1 sheep. They are roads on water: each one joins your town or another ship of yours. A road and a ship join only at your own town. You have 15. At the start a town on the coast may get a ship in place of its road.</p>
    <p><b>Moving:</b> once a turn you may move one ship for free, if one end of it is loose and it wasn't built this turn.</p>
    <p><b>Longest road</b> counts roads and ships together.</p>
    <p><b>Gold tiles</b> pay any card you like: 1 for a town, 2 for a city.</p>
    ${K().SC[id].noPirate ? '' : '<p><b>Pirate:</b> on a 7 or with a knight, move the robber or the pirate. The pirate sits on water. No ship can be built or moved beside it, and you rob one player with a ship there.</p>'}`; };
  const T0 = id => K().SC[id].name;

  E.X.ui('sea', {
    under: (c, T) => { const g = c.g; return X(g).ship.map((p, e) => (p < 0 ? '' : ship(g, T, e, p, isMine(c) && lifted(c, T) === e ? 'up' : ''))).join(''); },
    over(c, T) {
      const g = c.g, S = K().SC[scen(g)]; let h = flags(c, T);
      if (!S.noPirate) { const [x, y] = pirateAt(g, T); h += `<g class="sea-pirate" style="pointer-events:none" transform="translate(${f1(x)},${f1(y)})">${pirateArt(T.U)}</g>`; }
      const both = placing(g) && isMine(c) && kept(c, T, 'both'), rob = g.phase === 'robber' && isMine(c) && kept(c, T, 'rob');
      if (both) { const [[ax, ay], [bx, by]] = T.edgeAt(both.e); const q = (a, b) => f1(a + (b - a) * .28); h += `<line x1="${q(ax, bx)}" y1="${q(ay, by)}" x2="${q(bx, ax)}" y2="${q(by, ay)}" stroke="#ffe08a" stroke-width="13" stroke-linecap="round"/>`; }
      if (rob) h += `<polygon points="${T.hexPts(rob.h).map(q => q.join(',')).join(' ')}" fill="rgba(255,240,180,.35)"/>`;
      return h;
    },
    taps: tapsOf, buttons: buttonsOf, panel: panelOf, extra: extraOf, waiting: waitingOf, seat: seatOf,
    describe: line, fx: fxOf,
    pace: { 'sea.ship': 1000, 'sea.move': 1000, 'sea.found': 1500, 'sea.gold': 900, 'sea.island': 1500 },
    options: [
      { id: 'scenario', label: 'Map', def: 'shores', get sub() { return mapSub(); },
        show: (n, o) => { now = { n, o }; return true; },
        values: n => ids().map(id => [id, T0(id) + (fits(id, n) ? '' : ' (3-4 players)'), fits(id, n)]) },
      { id: 'mixed', label: 'Mixed board', sub: 'Shuffles the tiles and numbers of this map', def: false, show: (n, o) => o.scenario !== 'world' && !(K().SC[o.scenario] || {}).noMix },
    ],
    off: ['board', 'balanced', 'spread'],
    vp: o => (K().SC[o.scenario] || K().SC.shores).goal,
    rules: rulesOf,
    actions: {
      seaRoad(c, T, e) { T.act({ t: 'road', e: +e }); },
      seaShip(c, T, e) { T.act({ t: 'sea.ship', e: +e }); },
      seaGold(c, T, r) { T.act({ t: 'sea.gold', r: +r }); },
      seaRob(c, T, a) { const [h, from, cloth] = a.split(':').map(Number); T.act(cloth ? { t: 'sea.pirate', h, from, cloth: 1 } : { t: 'sea.pirate', h, from }); },
    },
  });
})(window);
