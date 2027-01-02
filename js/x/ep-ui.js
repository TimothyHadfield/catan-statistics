// Explorers (key ep): the page (docs/expansions/API.md, section 8). Rules: ep.js, computer player: ep-ai.js.
// Everything is drawn from st.x.ep. Page memory (T.S): ship = the chosen ship, goal = where it should go, walk = the
// steps still to send, aim = an action waiting for a tap on the board, at = the chosen spot in setup / for the pirate.
(function (root) {
  'use strict';
  const E = root.CatanEngine, A = E.X.mods.ep.api, RES = ['wood', 'brick', 'sheep', 'wheat', 'ore'];
  const X = g => g.x.ep, actions = {}, plural = (n, w) => `${n} ${w}${n === 1 ? '' : 's'}`, r1 = x => Math.round(x * 10) / 10;

  // ============================================================ tools
  let memo = {};
  const legal = c => { if (memo.g !== c.g || memo.p !== c.seat) memo = { g: c.g, p: c.seat, L: c.seat >= 0 ? E.legal(c.g, c.seat) : [] }; return memo.L; };
  const all = (c, t) => legal(c).filter(m => m.t === 'ep.' + t), one = (c, t) => legal(c).find(m => m.t === 'ep.' + t);
  const myTurn = c => c.seat >= 0 && !c.review && c.toAct.includes(c.seat);
  const data = c => E.phaseData(c.g) || {}, nm = (g, p, me) => (p === me ? 'you' : (g.players[p] || {}).name || '');
  const dot = (T, p) => `<i class="pc" style="background:${T.colorOf(p)}"></i>`;
  const mv = (T, m) => `data-xdo="epDo:${T.esc(JSON.stringify(m))}"`; // a move as a button (closes the sheet it was in)
  actions.epDo = (c, T, a) => { const m = JSON.parse(a), sh = document.querySelector('#sheet'); T.S.aim = null; if (sh && !sh.hidden) T.closeSheet(() => T.act(m)); else T.act(m); };
  const sheetHead = t => `<div class="sheet-h"><span class="h">${t}</span><button class="btn sm ghost" data-close>Close</button></div>`;

  // pictures, 20 x 20. The drawn themes (js/themes-ep.js): th(what, ...) = that theme's own piece, or '' and the caller draws Classic. I = the pictures of the look that is on, I0 = Classic's
  const look = (...a) => (root.CatanLooks ? root.CatanLooks.art(...a) : ''), th = (...a) => (look('plateInk') ? look(...a) : '');
  const P = (d, fill, line, w) => `<path d="${d}" fill="${fill || 'none'}" stroke="${line || '#22170f'}" stroke-width="${w || 1.3}" stroke-linejoin="round" stroke-linecap="round"/>`;
  const I0 = {
    gold: '<circle cx="10" cy="10" r="7.4" fill="#e9bd48" stroke="#7a5512" stroke-width="1.5"/><circle cx="10" cy="10" r="4.2" fill="none" stroke="#a87a1f" stroke-width="1.3"/>',
    settler: P('M4 18V9.5L10 3l6 6.5V18z', '#fff6df') + P('M2 10.5L10 2l8 8.5', '', '#b3402c', 2.6) + P('M8 18v-5h4v5z', '#7a4a26'),
    crew: P('M3.5 18q0-7.5 6.5-7.5t6.5 7.5z', '#3f7fc4') + '<circle cx="10" cy="6.8" r="3.8" fill="#f2cfa6" stroke="#22170f" stroke-width="1.2"/>' + P('M5.8 6q0-4.2 4.2-4.2T14.200 6z', '#c8432f'),
    fish: P('M1.500 10q5-7 11-2.200l5.500-3.600v11.600l-5.500-3.600q-6 4.800-11-2.200z', '#a9dcee', '#14465e') + '<circle cx="6" cy="9" r="1.2" fill="#14465e"/>',
    spice: P('M5 8q-3.500 10 1 10h8q4.500 0 1-10z', '#e07b28') + P('M6 3.500l2 4h4l2-4-4 1.500z', '#f0a04c') + P('M5.500 8h9', '', '#6b3208', 2) + '<circle cx="8" cy="13" r="1.100" fill="#ffe0a8"/><circle cx="12" cy="14.500" r="1.100" fill="#ffe0a8"/>',
    lair: P('M2 18q0-12 8-12t8 12z', '#6b5a50') + P('M7 18q0-6 3-6t3 6z', '#15100d') + P('M10 6V1.500l5 1.700-5 1.800', '#b3281e'),
    pirate: P('M2 13h16q-1.500 5-5 5H7q-3.500 0-5-5z', '#1c1a20', '#efe6d0', 1.2) + P('M10 13V2', '', '#efe6d0', 1.6) + P('M10.500 2.500q5 3 0 8.500z', '#33303a', '#efe6d0', 1.1),
    anchor: '<circle cx="10" cy="4" r="2" fill="none" stroke="#22170f" stroke-width="2"/>' + P('M10 6v11M6 9h8M3 11q1 6 7 6t7-6', '', '#22170f', 2),
    wind: P('M2 8h9q3 0 3-2.500T11.500 3M2 12h13q3 0 3 2.500T15.500 17M2 4.500h4', '', '#1d5f86', 2),
    guard: P('M10 2l7 2.500v5q0 6-7 8.500q-7-2.500-7-8.500v-5z', '#c9d3df'),
    sale: P('M10 3v14M5 17h10M3 6h14', '', '#5a3a12', 1.7) + P('M1 12l2.500-6L6 12q-2.500 2.500-5 0zM14 12l2.500-6 2.500 6q-2.500 2.500-5 0z', '#e9bd48', '#5a3a12', 1.2),
    net: P('M3 5q7 5 14 0-1 12-7 12T3 5zM5 9.500q5 3 10 0M6.500 13.500q3.500 2 7 0M7.500 7l1.500 9.500M12.500 7L11 16.500', '', '#d9e4f2', 1.3),
    ship: P('M1.500 13h17q-1.500 5-5 5H6.500q-3.500 0-5-5z', '#a8733f') + P('M10 13V2') + P('M10.500 3q6 3 0 8.500z', '#fffaf0'),
    bin: P('M5 6l1 12h8l1-12zM3 6h14M8 6V3h4v3', '#8b93a3', '#1a1e2b', 1.3),
  };
  const I = new Proxy(I0, { get: (o, k) => th('ico', k === 'gold' ? 'coin' : k) || o[k] });
  let hue = ''; // the player at this screen: in a drawn theme the crews on the buttons wear that colour
  const ico = (k, s) => `<svg viewBox="0 0 20 20" width="${s || 15}" height="${s || 15}" class="ep-i" aria-hidden="true">${(hue && k === 'crew' && th('crew', 10, 10, 20, hue)) || I[k]}</svg>`;
  const at = (k, x, y, s) => `<g transform="translate(${r1(x - s / 2)} ${r1(y - s / 2)}) scale(${r1(s / 20 * 100) / 100})" pointer-events="none">${I[k] || k}</g>`;
  const NAME = { settler: 'settler', crew: 'crew', fish: 'fish', spice: 'spice' }, MARK = { lair: 'lair', fish: 'fish', spice: 'spice' };
  const names = L => L.map(k => NAME[k]).join(' + ') || 'empty';

  const css = document.createElement('style'); css.textContent = `
    .ep-i { flex: none; vertical-align: -3px; }
    .ep-line { display: flex; align-items: center; gap: 0 8px; font-size: 12.5px; line-height: 16px; white-space: nowrap; font-variant-numeric: tabular-nums; }
    .ep-chip { display: inline-flex; align-items: center; gap: 2px; } .ep-chip.on b { color: #f5d76e; }
    .seats.many .opp .ep-line { gap: 0 4px; } .seats.many .opp .ep-chip { font-size: 11px; gap: 1px; letter-spacing: -.3px; } .seats.many .opp .ep-i { width: 11px; }
    .seats.many .opp .ep-line:has(> :nth-child(4)) { line-height: 11px; padding: 0 2px; } .seats.many .opp .ep-line:has(> :nth-child(4)) .ep-chip { flex-direction: column; gap: 0; } .seats.many .opp .ep-line:has(> :nth-child(4)) .ep-i { height: 11px; }
    .mine .ep-line { margin-top: 3px; padding: 0 2px; gap: 0 12px; justify-content: space-between; line-height: 15px; }
    .ep-track { display: inline-flex; align-items: center; gap: 2px; } .ep-track i { width: 5px; height: 5px; border-radius: 50%; background: #4a5268; } .ep-track i.pt { width: 8px; height: 8px; } .ep-track i.got { background: #f0b354; }
    .opp .ep-line { gap: 0 5px; justify-content: flex-start; } .opp .ep-i { width: 13px; } .opp:not(:only-child) .ep-chip { font-size: 12px; } .seats:not(.many) .opp .ep-line:has(> :nth-child(4)) { gap: 0 1px; } .seats:not(.many) .opp .ep-line:has(> :nth-child(4)) .ep-chip { gap: 1px; }.ep-line:has(> :nth-child(4)) { justify-content: space-between; }
    .ep-rows { display: grid; gap: 4px; } .ep-r { display: flex; gap: 5px; height: 40px; align-items: stretch; } .ep-r .btn { flex: 1 1 0; min-width: 40px; min-height: 40px; padding: 1px 3px; line-height: 1.1; }
    .ep-r .btn.act { flex-direction: column; gap: 1px; font-size: 12px; } .ep-r .btn.act .ic { display: inline-flex; align-items: center; gap: 2px; height: 17px; } .ep-r .btn.act .ri { width: 16px; height: 16px; } .ep-r .btn small { display: block; font-size: 10.500px; font-weight: 600; opacity: .85; } .ep-r .btn.two { flex-direction: column; gap: 0; }
    .ep-r .btn.wide { flex: 2 1 0; } .ep-hint { flex: 1; display: flex; align-items: center; justify-content: center; font-size: 13px; color: var(--muted); }
    .ep-ship { gap: 4px !important; } .ep-ship[aria-pressed="true"] { outline: 2px solid #f5d76e; outline-offset: -2px; } .ep-ship .st { display: flex; flex-direction: column; line-height: 1; align-items: center; } .ep-ship b { font-size: 16px; font-variant-numeric: tabular-nums; } .ep-ship .ep-hull { width: 17px; height: 9px; border-radius: 1px 1px 8px 8px; border: 1.5px solid #15110d; flex: none; }
    .phase:has(.ep-sail) { padding-top: 5px; padding-bottom: 5px; } .phase:has(.ep-sail) .head { display: none; }
    .ep-box { min-height: 62px; border: 1px solid var(--line); border-radius: 10px; padding: 6px; display: flex; gap: 6px; align-items: center; } .ep-box > span:first-child { width: 74px; font-size: 13px; font-weight: 700; } .ep-got { display: inline-flex; flex-direction: column; align-items: center; min-width: 64px; font-size: 12px; } .ep-box .btn { min-height: 48px; min-width: 64px; flex-direction: column; gap: 1px; font-size: 12px; }
    .ep-arrow { text-align: center; color: var(--muted); font-size: 12px; margin: 3px 0; }
    .ep-cards { display: flex; gap: 6px; } .ep-cards .btn { flex: 1 1 0; min-width: 42px; min-height: 46px; padding: 2px 4px; gap: 4px; } .ep-cards .ri { width: 22px; height: 22px; }
    #sheet .ep-go { min-height: 44px; }
    /* the zoom buttons stand in the two cut corners of the frame: anywhere else they cover tiles or ships */
    .board-wrap:has(.ep-map) .zoom-bar { left: -6px; right: -6px; top: 0; grid-template-columns: 34px 1fr 34px; grid-template-areas: "in . out" ". . fit"; } .board-wrap:has(.ep-map) .zoom.fit:not(.lit) { visibility: hidden; }
    .phase:has(.ep-on) .builds:has(> :nth-child(7):last-child) { grid-template-columns: repeat(4, minmax(0, 1fr)) !important; }
    .phase:has(.ep-ready) .bld-btn.end { background: var(--card); color: var(--text); border-color: var(--line); } .phase:has(.ep-ready) .bld-btn.end .cost { color: var(--muted); } .phase:has(.ep-ready) .bld-btn:nth-last-child(2) { background: var(--accent); color: #0b1020; border-color: var(--accent); } .phase:has(.ep-ready) .bld-btn:nth-last-child(2) .cost { color: inherit; }
    @media (max-width: 899px) and (orientation: portrait) {
      .panel-col:has(~ .mine .ep-line) { padding: 1px 10px; } .mine:has(.ep-line) { padding-top: 3px; padding-bottom: 3px; }
      .play:has(.mine .ep-line) .board-col { padding-top: 1px; padding-bottom: 0; } .phase:has(.ep-sail) { padding-top: 3px; padding-bottom: 3px; }
      .panel-col:has(~ .mine .ep-line) .phase:has(.builds) { padding-top: 3px; padding-bottom: 3px; } .panel-col:has(~ .mine .ep-line) .builds { margin-top: 2px; gap: 3px 5px; } .panel-col:has(~ .mine .ep-line) .bld-btn { min-height: 41px; padding: 2px 1px 1px; gap: 1px; }
      .seats.many .opp .ep-line:has(> :nth-child(3)) { gap: 0 1px; } .seats.many .opp .ep-line:has(> :nth-child(3)) .ep-chip { gap: 0; }
    }
    /* a short phone: the board leaves the action box its three rows of buttons (the same height in every phase, so nothing jumps); + 54 with the card count under the names, as in style.css */
    @media (max-width: 899px) and (min-height: 501px) and (orientation: portrait) {
      body.at-table:not(.game-over):not([data-tab="review"]) .play:has(.mine .ep-line) .board-wrap { max-height: calc(100dvh - var(--head) - var(--tabh) - 285px); }
      body.at-table.cc-on:not(.game-over):not([data-tab="review"]) .play:has(.mine .ep-line) .board-wrap { max-height: calc(100dvh - var(--head) - var(--tabh) - 339px); }
    }
  `; document.head.append(css);

  // ============================================================ the board
  const hexPath = (x, y, U, k) => { let d = ''; for (let i = 0; i < 6; i++) { const a = Math.PI / 3 * i - Math.PI / 2; d += (i ? 'L' : 'M') + r1(x + Math.cos(a) * U * k) + ',' + r1(y + Math.sin(a) * U * k); } return d + 'Z'; };
  // unexplored: the west is blue mist, the east plum mist
  const fog = (x, y, U) => { const w = x < 0, n = w ? 'W' : 'E', C = th('epFog', w ? 0 : 1); if (C) return `<path d="${hexPath(x, y, U, 1)}" fill="${th('epTile', n)}" stroke="${C[1]}" stroke-width="2"/><text x="${x}" y="${r1(y + .2 * U)}" text-anchor="middle" style="font:800 ${r1(.6 * U)}px Georgia,serif;fill:${C[2]}">?</text>`; return `<path d="${hexPath(x, y, U, 1)}" fill="url(#epFog${n})" stroke="${w ? '#93aeda' : '#d2a0c8'}" stroke-width="1.6"/><path d="${hexPath(x, y, U, .86)}" fill="none" stroke="#fff" stroke-opacity=".16" stroke-width="1.2" stroke-dasharray="4 4"/><text x="${x}" y="${r1(y + .2 * U)}" text-anchor="middle" style="font:800 ${r1(.6 * U)}px Georgia,serif;fill:${w ? '#dbe7ff' : '#ffe1f5'};opacity:.85">?</text>`; };
  const DEFS = ['W:#2c4270:#3d5890', 'E:#5a2f57:#784678'].map(s => { const [n, a, b] = s.split(':'); return `<pattern id="epFog${n}" width="26" height="18" patternUnits="userSpaceOnUse"><rect width="26" height="18" fill="${a}"/><path d="${n === 'W' ? 'M0 6q6.500-6 13 0t13 0M-6 15q6.500-6 13 0t13 0 13 0' : 'M0 18L13 0l13 18M-6 9l6-9M26 0l6 9'}" fill="none" stroke="${b}" stroke-width="3"/></pattern>`; }).join('')
    + '<pattern id="epVil" width="22" height="18" patternUnits="userSpaceOnUse"><rect width="22" height="18" fill="#b9683a"/><path d="M2 5h5M12 9h6M5 14h5" stroke="#d98b57" stroke-width="2" stroke-linecap="round"/></pattern><pattern id="epRock" width="24" height="20" patternUnits="userSpaceOnUse"><rect width="24" height="20" fill="#d6a531"/><path d="M0 14l6-7 5 5 6-8 7 9" fill="none" stroke="#a87817" stroke-width="1.6"/><circle cx="6" cy="16" r="1.700" fill="#fff0ad"/><circle cx="18" cy="15" r="1.500" fill="#fff0ad"/></pattern>';
  const badge = (x, y, t, r, red) => `${th('plate', x, y, r) || `<circle cx="${r1(x)}" cy="${r1(y)}" r="${r1(r)}" fill="#f3e7c9" stroke="#6b4a2b" stroke-width="1.4"/>`}<text x="${r1(x)}" y="${r1(y + r * .37)}" text-anchor="middle" style="font:800 ${r1(r * 1.2)}px Georgia,serif;fill:${red ? '#b8321f' : th('plateInk') || '#22190f'}">${t}</text>`;
  const die = (x, y, n, s) => `<rect x="${r1(x - s / 2)}" y="${r1(y - s / 2)}" width="${r1(s)}" height="${r1(s)}" rx="${r1(s * .2)}" fill="${th('plateCol', 0) || '#fff'}" stroke="${th('plateCol', 1) || '#1d3c50'}" stroke-width="1.5"/><text x="${r1(x)}" y="${r1(y + s * .31)}" text-anchor="middle" style="font:800 ${r1(s * .88)}px system-ui,sans-serif;fill:${th('plateInk') || '#16303f'}">${n}</text>`;
  const tiles = {
    '-3': { svg: fog }, [A.FIELD]: { fill: 'url(#epRock)' }, [A.VILLAGE]: { fill: 'url(#epVil)' },
    [A.SHOAL]: { svg: (x, y, U) => `<path d="${hexPath(x, y, U, .94)}" fill="${th('fishery', 0) || '#8fe0ec'}" fill-opacity="${th('fishery', 0) ? '.7' : '.5'}" stroke="${th('fishery', 1) || '#dffaff'}" stroke-width="1.5" stroke-dasharray="5 4"/>` },
    [A.GUILD]: { svg: (x, y, U) => `<path d="${hexPath(x, y, U, .98)}" fill="#e3c98d" stroke="#8a6a35" stroke-width="2"/><path d="${hexPath(x, y, U, .74)}" fill="#7fa052"/><path d="M${r1(x - .42 * U)},${r1(y + .38 * U)}v${r1(-.42 * U)}l${r1(.42 * U)},${r1(-.34 * U)}l${r1(.42 * U)},${r1(.34 * U)}v${r1(.42 * U)}z" fill="#f6ead0" stroke="#3a2614" stroke-width="1.8" stroke-linejoin="round"/><path d="M${r1(x - .13 * U)},${r1(y + .38 * U)}v${r1(-.3 * U)}h${r1(.26 * U)}v${r1(.3 * U)}z" fill="#8a5a30" stroke="#3a2614" stroke-width="1.2"/><path d="M${x},${r1(y - .38 * U)}v${r1(-.24 * U)}h${r1(.24 * U)}v${r1(.13 * U)}h${r1(-.24 * U)}" fill="#e9bd48" stroke="#3a2614" stroke-width="1.3"/>` },
  };
  [A.FIELD, A.VILLAGE, A.GUILD].forEach(k => { const q = tiles[k], own = () => th('epTile', -k); tiles[k] = { get fill() { return own() || q.fill; }, get svg() { return own() ? undefined : q.svg; } }; });
  const spread = (n, gap) => Array.from({ length: n }, (_, i) => (i - (n - 1) / 2) * gap);
  const person = (x, y, s, col) => th('crew', x, y, s * 1.25, col) || `<path d="M${r1(x - s * .42)},${r1(y + s * .5)}q0,${r1(-s * .55)} ${r1(s * .42)},${r1(-s * .55)}t${r1(s * .42)},${r1(s * .55)}z" fill="${col}" stroke="#15110d" stroke-width="1.3"/><circle cx="${r1(x)}" cy="${r1(y - s * .24)}" r="${r1(s * .26)}" fill="${col}" stroke="#15110d" stroke-width="1.3"/>`;
  const mid = (T, e) => { const [[ax, ay], [bx, by]] = T.edgeAt(e); return [(ax + bx) / 2, (ay + by) / 2, bx - ax, by - ay]; };

  // a ship: the hull in its player's colour; what it carries stands on deck, an empty one shows its sail
  function shipArt(x, y, w, col, hold, on, dim) {
    const h = w * .3, top = y + w * .12, n = hold.length, big = n === 1 && !['crew', 'spice'].includes(hold[0]), s = w * (big ? .74 : n === 1 ? .66 : .56), own = n ? th('hull', col, w * 1.08, hold) : th('ship', col, w * 1.08);
    return `<g pointer-events="none"${dim ? ' opacity=".6"' : ''}>${on ? `<ellipse cx="${r1(x)}" cy="${r1(y + w * .02)}" rx="${r1(w * .72)}" ry="${r1(w * .62)}" fill="#fff3b8" fill-opacity=".35" stroke="#ffe27a" stroke-width="2.600"/>` : ''}
      ${own ? `<g transform="translate(${r1(x)} ${r1(y + (n ? w * .14 : w * .04))})">${own}</g></g>` : `${n ? hold.map((k, i) => at(k, x + spread(n, w * .47)[i], top - s * .4, s)).join('') : `<path d="M${r1(x)},${r1(top)}V${r1(y - w * .52)}" stroke="#15110d" stroke-width="2"/><path d="M${r1(x + 1)},${r1(y - w * .5)}q${r1(w * .5)},${r1(w * .3)} 0,${r1(w * .54)}zM${r1(x - 1.500)},${r1(y - w * .38)}q${r1(-w * .3)},${r1(w * .26)} 0,${r1(w * .42)}z" fill="#fffaf0" stroke="#15110d" stroke-width="1.300" stroke-linejoin="round"/>`}
      <path d="M${r1(x - w * .55)},${r1(top)}h${r1(w * 1.1)}q${r1(-w * .08)},${r1(h)} ${r1(-w * .32)},${r1(h)}h${r1(-w * .46)}q${r1(-w * .24)},0 ${r1(-w * .32)},${r1(-h)}z" fill="${col}" stroke="#15110d" stroke-width="1.800" stroke-linejoin="round"/></g>`}`;
  }
  function under(c, T) {
    const g = c.g, D = X(g), U = T.U; let h = '';
    for (const v of D.docks) { const [x, y] = T.pt(v), [gx, gy] = T.hexAt(D.guild), dx = (x - gx) / U, dy = (y - gy) / U; h += `<path d="M${r1(x - dx * .3 * U)},${r1(y - dy * .3 * U)}L${r1(x + dx * .3 * U)},${r1(y + dy * .3 * U)}" stroke="${th('plateInk') || '#3a2614'}" stroke-width="13"/><path d="M${r1(x - dx * .28 * U)},${r1(y - dy * .28 * U)}L${r1(x + dx * .28 * U)},${r1(y + dy * .28 * U)}" stroke="${th('plateCol', 1) || '#d9b57e'}" stroke-width="9" stroke-dasharray="4 1.500"/>`; }
    for (const k of Object.keys(D.shoal)) { const [x, y] = T.hexAt(+k), S = D.shoal[k]; h += die(x, y - .42 * U, S.num, .42 * U) + (S.fish ? at('fish', x, y + .22 * U, .95 * U) : `<g opacity=".38">${at('fish', x - .3 * U, y + .12 * U, .45 * U)}${at('fish', x + .25 * U, y + .36 * U, .45 * U)}</g>`); }
    for (const k of Object.keys(D.lairs)) {
      const [x, y] = T.hexAt(+k), L = D.lairs[k], who = [].concat(...L.crew.map((n, p) => Array(n).fill(p)));
      if (!L.taken) h += at('lair', x, y - .22 * U, 1.02 * U) + spread(3, .42 * U).map((dx, i) => (who[i] !== undefined ? person(x + dx, y + .5 * U, .42 * U, T.colorOf(who[i])) : `<circle cx="${r1(x + dx)}" cy="${r1(y + .5 * U)}" r="${r1(.14 * U)}" fill="#2a1d12" fill-opacity=".45" stroke="#fff3d0" stroke-width="1.4" stroke-dasharray="2.500 2"/>`)).join('');
      else h += at('gold', x + .02 * U, y - .66 * U, .36 * U) + who.map((p, i) => person(x + spread(who.length, .36 * U)[i], y + .7 * U, .34 * U, T.colorOf(p))).join('');
    }
    for (const k of Object.keys(D.village)) {
      const [x, y] = T.hexAt(+k), V = D.village[k], who = V.crew.map((q, p) => (q ? p : -1)).filter(p => p >= 0);
      h += `${th('plate', x, y - .16 * U, .42 * U) ? `${[-.63, .63].map(d => th('town', x + d * U, y - .1 * U, th('way', 1), .62 * U)).join('')}${th('plate', x, y - .16 * U, .42 * U)}` : `<circle cx="${r1(x)}" cy="${r1(y - .16 * U)}" r="${r1(.42 * U)}" fill="#f3e7c9" stroke="#6b4a2b" stroke-width="1.500"/>`}${at(V.kind, x, y - .16 * U, .6 * U)}${V.kind === 'guard' ? `<text x="${r1(x)}" y="${r1(y - .02 * U)}" text-anchor="middle" style="font:800 ${r1(.36 * U)}px Georgia,serif;fill:${th('plateInk') || '#22190f'}">${V.num}</text>` : ''}${who.map((p, i) => person(x + spread(who.length, Math.min(.34, 1.3 / who.length) * U)[i], y + .56 * U, .36 * U, T.colorOf(p))).join('')}`;
    }
    return h;
  }
  function over(c, T) {
    const g = c.g, D = X(g), U = T.U, me = myTurn(c), sel = me && g.phase === 'ep.move' ? selOf(c, T) : null; let h = '<g class="ep-map"/>';
    if (D.pirate.p >= 0) { const [x, y] = T.hexAt(D.pirate.h); const own = th('pirate', .9 * U), ring = `fill="#10131c" fill-opacity=".6" stroke="${T.colorOf(D.pirate.p)}" stroke-width="3.500"`; h += own ? `${th('disc', x, y, .62 * U, ring)}<g transform="translate(${r1(x)} ${r1(y)})" pointer-events="none">${own}</g>` : `<circle cx="${r1(x)}" cy="${r1(y)}" r="${r1(.62 * U)}" ${ring}/>${at('pirate', x, y - .02 * U, .92 * U)}`; }
    g.vOwner.forEach((o, v) => { // a port town: an anchor plate on the building, its waiting cargo beside it
      if (o < 0 || g.vLevel[v] !== 2) return; const [x, y] = T.pt(v), L = A.dockAt(g, v);
      h += `<g pointer-events="none">${th('plate', x, y + .17 * U, .19 * U) || `<circle cx="${r1(x)}" cy="${r1(y + .17 * U)}" r="${r1(.19 * U)}" fill="#f3e7c9" stroke="#15110d" stroke-width="1.200"/>`}${at('anchor', x, y + .17 * U, .27 * U)}</g>`;
      if (L.length) { const w = (L.length * .38 + .08) * U; h += `<g pointer-events="none"><rect x="${r1(x - w / 2)}" y="${r1(y + .34 * U)}" width="${r1(w)}" height="${r1(.4 * U)}" rx="4" fill="${th('plateInk') || '#8a5a30'}" stroke="${th('plateCol', 1) || '#15110d'}" stroke-width="1.300"/>${L.map((k, i) => { const q = [x + spread(L.length, .38 * U)[i], y + .54 * U, .36 * U]; return (k === 'crew' && th('crew', ...q, T.colorOf(o))) || at(k, ...q); }).join('')}</g>`; }
    });
    const goal = sel && T.S.goal !== undefined && wayTo(c, T, T.S.goal);
    if (goal) { // the way it would take
      const pts = [sel.e].concat(goal.path).map(e => mid(T, e).slice(0, 2)), d = pts.map((q, i) => (i ? 'L' : 'M') + q.map(r1).join(',')).join(''), [x, y] = pts[pts.length - 1];
      h += `<g pointer-events="none"><path d="${d}" fill="none" stroke="#14202c" stroke-width="9" stroke-linecap="round" stroke-linejoin="round" opacity=".75"/><path d="${d}" fill="none" stroke="#ffe27a" stroke-width="5" stroke-linecap="round" stroke-linejoin="round" class="ep-way"/>${badge(x, y, goal.path.length, .32 * U)}</g>`;
    }
    const byEdge = {}; D.ships.forEach(s => { (byEdge[s.e] = byEdge[s.e] || []).push(s); });
    Object.keys(byEdge).forEach(e => { const L = byEdge[e], [x, y, dx, dy] = mid(T, +e), flat = Math.abs(dy) > Math.abs(dx) * 1.2; // side by side: on an upright edge left and right, otherwise along it
      L.forEach((s, i) => { const k = L.length > 1 ? (i ? 1 : -1) * .36 : 0, o = flat ? [k * 1.25 * U, 0] : [k * dx, k * dy]; h += shipArt(x + o[0], y + o[1], (L.length > 1 ? .72 : .9) * U, T.colorOf(s.p), s.hold, sel === s, me && s.p === c.seat && g.phase === 'ep.move' && s.done && sel !== s); }); });
    if (me && T.S.at !== undefined && spotNow(c, T)) { const m = spotNow(c, T), [x, y] = m.v !== undefined ? T.pt(m.v) : m.e !== undefined ? mid(T, m.e) : T.hexAt(m.h); h += `<circle cx="${r1(x)}" cy="${r1(y)}" r="${r1((m.h !== undefined ? .7 : .46) * U)}" fill="#ffe27a" fill-opacity=".45" stroke="#ffe27a" stroke-width="4" pointer-events="none"/>`; }
    return h;
  }

  // ============================================================ where a ship can go
  // { edge: { path, toll } }: the shortest way that costs no toll, else one that does
  let wmemo = {};
  function ways(c, s) {
    if (wmemo.g === c.g && wmemo.s === s.id) return wmemo.W;
    const g = c.g, D = X(g), t = A.tab(g), W = {}, left = A.range(g, s) - s.used, pir = D.pirate, geo = E.geo(g);
    const hot = e => pir.p >= 0 && pir.p !== s.p && !s.toll && geo.E[e].hexes.includes(pir.h), full = e => A.shipsAt(g, e) >= 2;
    const go = pay => {
      const from = { [s.e]: null }, q = [[s.e, 0]];
      for (const [f, d] of q) for (const n of t.next[f]) {
        if (n in from || !E.seaEdge(g, n) || (!pay && (hot(f) || hot(n)))) continue;
        const dark = A.unknown(g, n).length > 0; if (dark && full(n)) continue;
        from[n] = f;
        if (!full(n) && !W[n]) { const path = []; for (let e = n; e !== s.e; e = from[e]) path.unshift(e); W[n] = { path, toll: path.some((e, i) => hot(e) || hot(i ? path[i - 1] : s.e)) }; }
        if (!dark && d + 1 < left) q.push([n, d + 1]);
      }
    };
    const first = all(c, 'step').filter(m => m.s === s.id);
    if (!s.done && left > 0 && first.length) { go(false); if (D.gold[s.p] > 0) go(true); }
    Object.keys(W).forEach(e => { if (!first.some(m => m.e === W[e].path[0])) delete W[e]; });
    wmemo = { g, s: s.id, W }; return W;
  }
  const mineShips = c => X(c.g).ships.filter(s => s.p === c.seat);
  const busy = (c, s) => legal(c).some(m => m.s === s.id && m.t !== 'ep.dump' && m.t !== 'ep.boost');
  function selOf(c, T) { // the ship the buttons are about
    const L = mineShips(c), s = L.find(q => q.id === T.S.ship); if (s && (busy(c, s) || T.S.hold === s.id)) return s;
    return L.find(q => q.id === X(c.g).cur && busy(c, q)) || L.find(q => busy(c, q)) || s || L[0] || null;
  }
  const wayTo = (c, T, e) => { const s = selOf(c, T); return s ? ways(c, s)[e] : null; };
  const free = T => { T.S.goal = undefined; T.S.aim = null; T.S.sure = 0; };
  actions.epShip = (c, T, a) => { if (T.S.walk) return; free(T); T.S.ship = T.S.hold = +a; T.render(); };
  function sailTo(c, T) {
    const s = selOf(c, T), w = s && wayTo(c, T, T.S.goal); if (!w || T.S.walk) return;
    free(T); T.S.ship = s.id; T.S.walk = { s: s.id, path: w.path.slice(1), turn: c.g.turns }; T.act({ t: 'ep.step', s: s.id, e: w.path[0] });
  }
  actions.epSail = sailTo;
  function walkOn(c, T) { // sends the next step of the way chosen, once per state
    const K = T.S.walk; if (!K) return; const stop = () => { T.S.walk = null; };
    if (!K.path.length || K.turn !== c.g.turns) { stop(); return; }
    if (K.n === c.g.logN) return; const e = K.path[0], n = K.n = c.g.logN;
    if (!all(c, 'step').some(m => m.s === K.s && m.e === e)) { stop(); return; }
    setTimeout(() => { if (T.S.walk !== K || K.n !== n) return; K.path.shift(); T.act({ t: 'ep.step', s: K.s, e }); }, 240);
    setTimeout(() => { if (T.S.walk === K && K.n === n) { stop(); T.render(); } }, 6000); // the step never came through: choose again
  }

  // ============================================================ taps
  const spotNow = (c, T) => { // the marked spot of setup and pirate, as its move
    const q = T.S.at, L = c.g.phase === 'ep.setup' ? all(c, 'setup') : c.g.phase === 'ep.pirate' ? all(c, 'pirate') : [];
    return q === undefined ? null : L.find(m => (m.v !== undefined ? m.v : m.e !== undefined ? m.e : m.h) === q);
  };
  const marker = (T, m, ring) => { const w = m.v !== undefined ? 'v' : m.e !== undefined ? 'e' : 'h'; return { at: w, id: m[w], ring, do: (c, T2) => { T2.S.at = m[w]; T2.render(); } }; };
  function taps(c, T) {
    const g = c.g, ph = g.phase, once = L => L.filter((m, i) => L.findIndex(q => q.h === m.h) === i);
    if (ph === 'ep.setup') return all(c, 'setup').map(m => marker(T, m, m.v !== undefined));
    if (ph === 'ep.pirate') return once(all(c, 'pirate')).map(m => marker(T, m));
    if (ph === 'ep.pick') return all(c, 'pick').map(m => ({ at: 'h', id: m.h, do: m }));
    if (ph === 'ep.move') {
      if (T.S.walk) return []; const s = selOf(c, T); if (!s) return [];
      if (T.S.aim) return aimed(c, T).map(m => (m.v !== undefined ? { at: 'v', id: m.v, ring: true, do: m } : { at: 'h', id: m.h, do: m }));
      return Object.keys(ways(c, s)).map(e => ({ at: 'e', id: +e, ring: T.S.goal === +e, do: (c2, T2) => { if (T2.S.goal === +e) sailTo(c2, T2); else { T2.S.goal = +e; T2.S.ship = s.id; T2.S.sure = 0; T2.render(); } } }))
        .concat(mineShips(c).filter(q => q !== s && q.e !== s.e).map(q => ({ at: 'e', id: q.e, ring: true, do: (c2, T2) => actions.epShip(c2, T2, q.id) })));
    }
    if (T.mode === 'ep.port') return all(c, 'port').map(m => ({ at: 'v', id: m.v, ring: true, do: m }));
    if (T.mode === 'ep.ship') { const L = all(c, 'ship'); return [...new Set(L.map(m => m.e))].map(e => { const W = L.filter(m => m.e === e); return { at: 'e', id: e, do: W[0].scrap === undefined ? W[0] : (c2, T2) => scrapSheet(c2, T2, W) }; }); }
    return [];
  }
  const aimed = (c, T) => { const q = T.S.aim; return q ? all(c, q.t).filter(m => m.s === q.s && (q.c === undefined || m.c === q.c)) : []; };

  // ============================================================ my turn: build buttons, gold, loading
  const holdPics = L => (L.length ? L.map(k => ico(k, 18)).join('') : '<span class="muted">empty</span>');
  const by = (c, H) => { const n = H.map(h => c.g.hexNum[h]).filter(Boolean); return n.length ? 'by ' + n.join(', ') : ''; };
  const portName = (c, v) => 'Port town ' + by(c, E.geo(c.g).V[v].hexes);
  const row = (name, sub, btn) => `<div class="set-row"><span class="grow">${name}${sub ? `<span class="sub">${sub}</span>` : ''}</span>${btn}</div>`;
  function scrapSheet(c, T, L) {
    T.sheet(`${sheetHead('Which ship goes?')}<p class="small muted">You have 3 ships. The new one takes the place of one, and its cargo goes back.</p>${L.map(m => { const s = X(c.g).ships.find(q => q.id === m.scrap); return row('Ship: ' + names(s.hold), by(c, A.tab(c.g).touch[s.e]), `<span class="row">${holdPics(s.hold)}<button class="btn primary ep-go" ${mv(T, m)}>Replace</button></span>`); }).join('')}`);
  }
  function load(what) { // settler or crew: straight in if there is one place, else choose
    return (c, T) => {
      const L = all(c, what); if (!L.length) return; if (L.length === 1 && !L[0].drop) { T.act(L[0]); return; }
      T.sheet(`${sheetHead(`Where does the ${what} go?`)}${L.map(m => { const s = m.s !== undefined && X(c.g).ships.find(q => q.id === m.s), has = s ? s.hold : A.dockAt(c.g, m.v);
        return row(s ? 'Ship at port' : portName(c, m.v), m.drop ? `Throws ${names(m.drop)} away` : has.length ? 'Beside ' + names(has) : 'Empty', `<button class="btn${m.drop ? '' : ' primary'} ep-go" ${mv(T, m)}>${m.drop ? 'Swap' : 'Here'}</button>`); }).join('')}`);
    };
  }
  const cardRow = (c, T, t, key, label) => { const L = all(c, t); return `<div class="ep-cards">${RES.map((n, r) => { const m = L.find(q => q[key] === r); return `<button class="btn" ${m ? mv(T, m) : 'disabled'} aria-label="${n}">${T.resIcon(r)}<b>${label}</b></button>`; }).join('')}</div>`; };
  actions.epGold = (c, T) => {
    const g = c.g, D = X(g), sales = Object.values(D.village).filter(v => v.kind === 'sale' && v.crew[c.seat]).length;
    T.sheet(`${sheetHead(`${ico('gold', 20)} ${D.gold[c.seat]} gold`)}
      <div class="cap">Buy a card for 2 gold (${2 - D.buys} left this turn)</div>${cardRow(c, T, 'buy', 'get', '+1')}
      <div class="cap" style="margin-top:10px">Sell 3 of a kind for 1 gold</div>${cardRow(c, T, 'sell', 'give', '−3')}
      ${sales ? `<div class="cap" style="margin-top:10px">Village: sell 1 card for 1 gold (${sales - D.sales} left)</div>${cardRow(c, T, 'sale', 'give', '−1')}` : ''}`);
  };
  function buttons(c, T, L) {
    const g = c.g, D = X(g), extra = g.phase === 'build', q = (id, label, more) => Object.assign({ id: 'ep.' + id, label, cost: E.costOf(g, c.seat, 'ep.' + id), left: E.left(g, c.seat, 'ep.' + id), ok: !!one(c, id) }, more);
    const keep = id => L.find(b => b.id === id), ships = mineShips(c).length;
    return [keep('road'), keep('settle'), q('port', 'Port'), q('ship', 'Ship', { left: undefined }), q('settler', 'Settler', { do: load('settler') }), D.missions ? q('crew', 'Crew', { do: load('crew') }) : null,
      extra ? null : { id: 'ep.gold', label: 'Gold', sub: D.gold[c.seat] + ' gold', ok: true, do: actions.epGold }, extra ? null : keep('trade'),
      extra ? null : { id: 'ep.sail', label: 'Sail', sub: plural(ships, 'ship'), ok: ships > 0, do: { t: 'ep.sail' } }, keep('end')];
  }

  // ============================================================ sailing: the box with the ships, what they can do, and going
  const actBtn = (T, attr, icon, label) => `<button class="btn act" ${attr}><span class="ic">${icon}</span><span>${label}</span></button>`;
  actions.epAim = (c, T, a) => { const m = a ? JSON.parse(a) : null; T.S.goal = undefined; T.S.aim = m; if (m) T.S.ship = m.s; T.render(); };
  function deeds(c, T, s) { // one button per thing the chosen ship can do here
    const out = [], of = (t, k) => all(c, t).filter(m => m.s === s.id && (k === undefined || m.c === k));
    const put = (t, k, icon, label) => { const L = of(t, k); if (L.length) out.push(actBtn(T, L.length === 1 ? mv(T, L[0]) : `data-xdo="epAim:${T.esc(JSON.stringify({ t, s: s.id, c: k }))}"`, icon, label)); };
    put('land', undefined, ico('settler', 17), 'Settle'); put('raid', 1, ico('crew', 17), 'Attack'); put('raid', 2, ico('crew', 17) + ico('crew', 17), 'Attack');
    put('net', undefined, ico('fish', 17), 'Take fish'); put('trade', undefined, ico('crew', 15) + '→' + ico('spice', 15), 'Trade'); put('deliver', undefined, s.hold.filter(k => k === 'fish' || k === 'spice').map(k => ico(k, 17)).join(''), 'Deliver');
    put('pickup', 1, ico('crew', 17), 'Pick up'); put('pickup', 2, ico('crew', 17) + ico('crew', 17), 'Pick up'); put('chase', undefined, ico('pirate', 17), 'Chase');
    if (of('cargo').length || all(c, 'dump').some(m => m.s === s.id)) out.push(actBtn(T, `data-xdo="epCargo:${s.id}"`, ico(s.hold[0] || 'ship', 17), 'Cargo'));
    if (of('boost').length) out.push(actBtn(T, mv(T, of('boost')[0]), T.resIcon(2), '+2 steps'));
    return out;
  }
  const USEFUL = { land: 'settle', raid: 'attack a hideout', net: 'take fish', trade: 'trade for spice', deliver: 'deliver' };
  actions.epEnd = (c, T) => { // asks once when something worth doing is still open
    const k = Object.keys(USEFUL).find(t => one(c, t)); if (k && T.S.sure !== c.g.logN) { T.S.sure = c.g.logN; T.toast(`You can still ${USEFUL[k]}`); T.render(); return; }
    free(T); T.S.ship = T.S.hold = undefined; T.act({ t: 'ep.done' });
  };
  function movePanel(c, T) {
    const g = c.g, D = X(g), s = selOf(c, T), L = mineShips(c); walkOn(c, T);
    if (T.S.turn !== g.turns) { T.S.turn = g.turns; free(T); }
    const walking = !!T.S.walk, w = s && !walking && T.S.goal !== undefined ? ways(c, s)[T.S.goal] : null; if (T.S.aim && !aimed(c, T).length) T.S.aim = null;
    const ships = L.map(q => { const left = q.done ? 0 : Math.max(0, A.range(g, q) - q.used); return `<button class="btn ep-ship" data-xdo="epShip:${q.id}" aria-pressed="${q === s}" aria-label="Ship: ${names(q.hold)}, ${plural(left, 'step')} left">${th('hull', T.colorOf(c.seat), 40, []) ? `<svg viewBox="-23 -13 46 28" width="25" height="15" aria-hidden="true">${th('hull', T.colorOf(c.seat), 40, [])}</svg>` : `<i class="ep-hull" style="background:${T.colorOf(c.seat)}"></i>`}${q.hold.map(k => ico(k, 18)).join('')}<span class="st"><b>${left}</b><small>${left === 1 ? 'step' : 'steps'}</small></span></button>`; }).join('');
    const acts = !s || walking ? [] : deeds(c, T, s), can = s && !walking && Object.keys(ways(c, s)).length;
    const hint = walking ? 'Sailing…' : !s ? 'You have no ship.' : can ? 'Tap where to sail.' : L.some(q => q !== s && busy(c, q)) ? 'This ship is done. Pick another.' : 'Your ships are done.';
    const mid_ = T.S.aim ? `<span class="ep-hint">Tap a ${T.S.aim.t === 'land' ? 'corner' : 'tile'}</span><button class="btn" data-xdo="epAim:">Cancel</button>` : acts.length ? acts.join('') : `<span class="ep-hint">${hint}</span>`;
    const nets = 'fish' in D.track ? `<button class="btn act" ${one(c, 'nets') && !walking ? mv(T, one(c, 'nets')) : 'disabled'}>${D.cur !== null && one(c, 'nets') ? '<span>Cast nets</span> <small>ends trip</small>' : ico('net', 17) + '<span>Cast nets</span>'}</button>` : '';
    const go = `<button class="btn wide two${w ? ' primary' : ''}" data-xdo="epSail" ${w ? '' : 'disabled'}><span>${w ? 'Sail ' + plural(w.path.length, 'step') : 'Sail'}</span>${w && w.toll ? '<small>1 gold toll</small>' : !w && can && acts.length && !T.S.aim ? '<small>tap where to</small>' : ''}</button>`;
    return { title: 'Sail', html: `<div class="ep-rows ep-sail"><div class="ep-r">${ships || '<span class="ep-hint">No ships</span>'}</div><div class="ep-r">${mid_}</div><div class="ep-r">${nets}${go}<button class="btn two${!can && !acts.length && !walking ? ' primary' : ''}" data-xdo="epEnd" ${one(c, 'done') && !walking ? '' : 'disabled'}>${T.S.sure && T.S.sure === g.logN ? '<span>End</span> <small>anyway</small>' : '<span>End turn</span>'}</button></div></div>` };
  }
  // the cargo sheet: tap a piece to send it to the other side
  function cargoSheet(c, T) {
    const K = T.S.cargo, s = X(c.g).ships.find(q => q.id === K.s); if (!s) return;
    const box = (name, L, side) => `<div class="ep-box"><span>${name}</span>${L.length ? L.map((k, i) => (K.v === undefined ? `<span class="ep-got">${ico(k, 24)}${NAME[k]}</span>` : `<button class="btn" data-xdo="epShift:${side}:${i}">${ico(k, 24)}${NAME[k]}</button>`)).join('') : '<em class="small muted">empty</em>'}</div>`;
    const m = K.v === undefined ? null : all(c, 'cargo').find(q => q.s === K.s && q.v === K.v && String(q.hold) === String(K.hold.slice().sort()) && String(q.dock) === String(K.dock.slice().sort()));
    const fits = A.fits(K.hold) && A.fits(K.dock), dumps = all(c, 'dump').filter(q => q.s === K.s || (K.v !== undefined && q.v === K.v)), one_ = dumps.filter((q, i) => dumps.findIndex(z => z.what === q.what && z.s === q.s) === i);
    T.sheet(`${sheetHead('Cargo')}${box('Ship', K.hold, 0)}${K.v === undefined ? '' : `<div class="ep-arrow">${fits ? 'Tap to move across' : 'Too much: one settler or fish, or two small ones'}</div>${box('Port town', K.dock, 1)}
      <button class="btn primary block ep-go" style="margin-top:10px" ${m ? mv(T, m) : 'disabled'}>Done</button>`}
      ${one_.length ? `<div class="cap" style="margin-top:10px">Throw away</div><div class="ep-cards">${one_.map(q => `<button class="btn" ${mv(T, q)} aria-label="Throw away ${NAME[q.what]}">${ico('bin', 18)}${ico(q.what, 20)}<span>${NAME[q.what]}${q.v !== undefined ? ' (port)' : ''}</span></button>`).join('')}</div>` : ''}`);
  }
  actions.epCargo = (c, T, a) => { const s = X(c.g).ships.find(q => q.id === +a), v = A.docked(c.g, c.seat, s)[0]; T.S.ship = s.id; T.S.cargo = { s: s.id, v, hold: s.hold.slice(), dock: v === undefined ? [] : A.dockAt(c.g, v).slice() }; cargoSheet(c, T); };
  actions.epShift = (c, T, a) => { const [side, i] = a.split(':').map(Number), K = T.S.cargo, from = side ? K.dock : K.hold, to = side ? K.hold : K.dock; to.push(...from.splice(i, 1)); cargoSheet(c, T); };

  // ============================================================ the other questions
  const SET = { port: ['Place your port town', 'Tap a ringed corner. It is worth 2 points.'], nport: ['Place a neutral port town', 'It only takes up the spot.'], town: ['Place your town', 'Tap a ringed corner. Its tiles pay you now.'], ntown: ['Place a neutral town', 'It only takes up the spot.'], road: ['Place your road', 'Tap an edge next to your town.'], ship: ['Place your ship', 'Tap an edge. It starts with a settler aboard.'] };
  const placeRow = (T, m, label) => `<div class="ep-r"><button class="btn primary" ${m ? mv(T, m) : 'disabled'}>${label}</button></div>`;
  function panel(c, T) { if (c.seat >= 0) hue = T.colorOf(c.seat);
    const g = c.g, ph = g.phase.slice(3), d = data(c);
    if (ph === 'move') return movePanel(c, T);
    T.S.walk = null;
    if (ph === 'pick') return { title: 'Which tile do you explore?', text: 'Tap one. The ship stops there.' };
    const m = spotNow(c, T); if (!m) T.S.at = undefined;
    if (ph === 'setup') { const [title, text] = SET[d.steps[d.i][1]]; return { title, text, html: `<div style="margin-top:6px">${placeRow(T, m, 'Place here')}</div>` }; }
    if (ph === 'pirate') { // where, then whom
      const L = m ? all(c, 'pirate').filter(q => q.h === m.h) : [], who = q => { const P = g.players[q.from], n = Array.isArray(P.res) ? E.sum(P.res) : P.res; return `<button class="btn two" ${mv(T, q)} style="border-color:${T.colorOf(q.from)}"><span>${dot(T, q.from)} ${T.esc(T.name(q.from))}</span><small>${n ? plural(n, 'card') : '1 gold'}</small></button>`; };
      return { title: L.length && L[0].from >= 0 ? 'Rob who?' : 'Place your pirate', text: L.length && L[0].from >= 0 ? '' : 'Tap a sea tile. Others pay 1 gold to pass it.', html: `<div style="margin-top:6px">${L.length && L[0].from >= 0 ? `<div class="ep-r">${L.map(who).join('')}</div>` : placeRow(T, L[0], 'Place here')}</div>` };
    }
    return {};
  }
  function waiting(c, T) {
    const g = c.g, who = T.name(c.toAct[0]), d = data(c), k = g.phase.slice(3);
    if (k === 'setup') return `${who} places a ${{ port: 'port town', nport: 'neutral port town', town: 'town', ntown: 'neutral town', road: 'road', ship: 'ship' }[d.steps[d.i][1]]}`;
    return `${who} ${{ move: 'is sailing', pick: 'picks a tile to explore', pirate: 'moves the pirate' }[k] || 'decides'}`;
  }

  // ============================================================ everybody's gold and missions
  const chip = (k, t, title, on) => `<span class="ep-chip${on ? ' on' : ''}" title="${title}" aria-label="${title}">${ico(k)}<b>${t}</b></span>`;
  const KEYS = g => ['lair', 'fish', 'spice'].filter(k => X(g).track[k]), mission = (g, k, p) => { const pos = X(g).track[k].pos[p], lead = A.leader(g, k) === p; return { pos, lead, pts: A.TRACK[k][pos] + (lead ? 1 : 0) }; };
  const seat = (c, T, p) => `<div class="ep-line">${chip('gold', X(c.g).gold[p], 'Gold')}${KEYS(c.g).map(k => { const M = mission(c.g, k, p); return chip(MARK[k], M.pts, `${A.LABEL[k]}: ${plural(M.pts, 'point')}, step ${M.pos}${M.lead ? ', in the lead' : ''}`, M.lead); }).join('')}</div>`;
  const mine = c => `<div class="ep-line">${chip('gold', X(c.g).gold[c.seat], 'Gold')}${KEYS(c.g).map(k => { const M = mission(c.g, k, c.seat), R = A.TRACK[k]; return `<span class="ep-chip${M.lead ? ' on' : ''}" title="${A.LABEL[k]}: ${plural(M.pts, 'point')}${M.lead ? ', in the lead (+1)' : ''}">${ico(MARK[k])}<span class="ep-track">${R.slice(1).map((n, i) => `<i class="${n > R[i] ? 'pt' : ''}${i < M.pos ? ' got' : ''}"></i>`).join('')}</span><b>${M.pts}</b></span>`; }).join('')}</div>`;

  // ============================================================ the log and what pops up
  const KIND = { wind: 'wind village (+1 step)', guard: 'lookout village (helps chase the pirate)', sale: 'trading village (sell 1 card for 1 gold)' };
  const found = e => (e.res >= 0 ? `${RES[e.res]} ${e.num}` : e.res === E.TILE.SEA ? 'open sea' : e.res === A.FIELD ? 'a gold field with a hideout' : e.res === A.SHOAL ? `a fishing ground (${e.num})` : e.res === A.VILLAGE ? 'a ' + KIND[e.kind].split(' (')[0] : 'land');
  const gain = e => (e.got >= 0 ? `1 ${RES[e.got]}` : e.gold ? `${e.gold} gold` : '');
  const fight = (g, e, me) => (e.rolls.length ? `${e.rolls.map(R => R.map(x => `${nm(g, x.p, me)} ${x.d}+${x.c}`).join(', ')).join(', again ')}: ${nm(g, e.hero, me)} won` : `${nm(g, e.hero, me)} took it`);
  const LOG = {
    'ep.port': (g, e, me, who) => (e.setup ? `${who} placed a port town` : `${who} built a port town`),
    'ep.ship': (g, e, me, who) => (e.setup ? '' : `${who} built a ship${e.scrap ? ' in place of an old one' : ''}`),
    'ep.settler': (g, e, me, who) => `${who} got a settler ready`, 'ep.crew': (g, e, me, who) => `${who} hired a crew`,
    'ep.sell': (g, e, me, who) => `${who} sold ${e.c} ${RES[e.give]} for 1 gold${e.c === 1 ? ' (village)' : ''}`, 'ep.buy': (g, e, me, who) => `${who} bought 1 ${RES[e.get]} for 2 gold`,
    'ep.step': (g, e, me, who) => (e.toll ? `${who} paid the pirate 1 gold` : `${who} sailed`), 'ep.boost': (g, e, me, who) => `${who} paid 1 sheep for 2 more steps`,
    'ep.cargo': (g, e, me, who) => `${who} moved cargo`, 'ep.dump': (g, e, me, who) => `${who} threw away ${e.what === 'settler' ? 'a settler' : e.what === 'crew' ? 'a crew' : e.what}`,
    'ep.land': (g, e, me, who) => `${who} settled a new coast`, 'ep.raid': (g, e, me, who) => `${who} sent ${plural(e.c, 'crew')} to a hideout${e.full ? ': it falls at the end of the turn' : ''}`,
    'ep.pickup': (g, e, me, who) => `${who} picked up ${plural(e.c, 'crew')}`, 'ep.nets': (g, e, me, who) => `${who} cast nets: ${e.d}${e.h < 0 ? ', nothing' : ', fish!'}`,
    'ep.net': (g, e, me, who) => `${who} took a catch aboard`, 'ep.trade': (g, e, me, who) => `${who} got spice from a ${KIND[e.kind]}`,
    'ep.deliver': (g, e, me, who) => `${who} delivered ${[e.fish && plural(e.fish, 'catch').replace('catchs', 'catches'), e.spice && plural(e.spice, 'sack') + ' of spice'].filter(Boolean).join(' and ')}`,
    'ep.chase': (g, e, me, who) => `${who} rolled ${e.d}: ${e.ok ? 'the pirate is chased off' : 'the pirate stays'}`,
    'ep.pirate': (g, e, me, who) => `${who} moved the pirate${e.gold ? ` and took 1 gold from ${nm(g, e.from, me)}` : ''}`,
    'ep.found': (g, e, me, who) => `${who} found ${found(e)}: +${gain(e)}`,
    'ep.lair': (g, e, me) => { const s = fight(g, e, me); return `Hideout taken. ${s[0].toUpperCase()}${s.slice(1)}`; },
    'ep.gold': (g, e, me) => (e.gain[me] ? `You got ${e.gain[me]} gold (${[e.gain[me] > 1 && 'gold field', e.gain[me] % 2 && 'no card from the roll'].filter(Boolean).join(', ')})` : ''),
  };
  function describe(g, e, me, who) {
    if (e.k === 'robber' && e.pirate) return `${who} robbed ${nm(g, e.from, me)}${e.r >= 0 ? ` (1 ${RES[e.r]})` : ''} with the pirate`;
    if (LOG[e.k]) return LOG[e.k](g, e, me, who); return e.k.startsWith('ep.') ? '' : undefined;
  }
  const SOUND = { 'ep.step': 'slide', 'ep.port': 'place', 'ep.ship': 'place', 'ep.settler': 'place', 'ep.crew': 'place', 'ep.land': 'place', 'ep.raid': 'place', 'ep.pirate': 'place', 'ep.found': 'stamp', 'ep.nets': 'diceRoll', 'ep.chase': 'diceRoll', 'ep.lair': 'diceRoll', 'ep.deliver': 'ding', 'ep.trade': 'ding', 'ep.net': 'slide' };
  function fx(c, T, e) {
    if (!SOUND[e.k]) return e.k.startsWith('ep.'); T.FX.play(SOUND[e.k]);
    if (e.k === 'ep.found' && c.seat >= 0) T.mark('h', e.h);
    if ((e.p === c.seat && ['ep.found', 'ep.nets', 'ep.chase', 'ep.trade'].includes(e.k)) || e.k === 'ep.lair' || (e.k === 'ep.pirate' && e.gold && e.from === c.seat)) T.toast(describe(c.g, e, c.seat, T.name(e.p)));
    return true;
  }
  // tap anything on the board (js/board-info.js)
  function info(c, T) {
    const g = c.g, D = X(g), U = T.U, out = [], own = p => (p === c.seat ? 'Your' : `${g.players[p].name}'s`), crew = n => `${n} crew${n === 1 ? '' : 's'}`;
    g.hexRes.forEach((r, h) => { if (E.tileIs(g, h) === 'hidden') out.push({ h, only: 1, d: ['A ship that reaches it turns it over.'] }); if (r === A.GUILD) out.push({ h, t: 'Trade island', only: 1, d: ['Deliver fish and spice at its docks.'] }); });
    Object.keys(D.shoal).forEach(k => { const q = D.shoal[k]; out.push({ h: +k, t: `Fishing ground, ${q.num}`, only: 1, d: [q.fish ? 'Fish is here: fetch it with an empty ship.' : `No fish now. A ${q.num} from the nets brings some.`] }); });
    Object.keys(D.lairs).forEach(k => {
      const L = D.lairs[k], n = E.sum(L.crew), who = L.crew.map((q, p) => (q ? `${p === c.seat ? 'you' : g.players[p].name} ${q}` : '')).filter(Boolean).join(', ');
      out.push(L.taken ? { h: +k, t: `Gold field, ${g.hexNum[k]}`, only: 1, d: [`Pays 2 gold for each town on a ${g.hexNum[k]}.`] } : { h: +k, t: 'Pirate hideout', only: 1, d: [`Falls with 3 crews beside it. Now ${crew(n)}${who ? `: ${who}` : ''}.`] });
    });
    Object.keys(D.village).forEach(k => {
      const V = D.village[k], who = V.crew.map((q, p) => (q ? (p === c.seat ? 'you' : g.players[p].name) : '')).filter(Boolean), what = { wind: ['Wind village', 'A crew here gives your ships 1 step more.'], guard: ['Lookout village', `With a crew here a ${V.num} also chases the pirate off.`], sale: ['Trading village', 'A crew here sells 1 card for 1 gold each turn.'] }[V.kind];
      out.push({ h: +k, t: what[0], only: 1, d: [what[1], who.length ? `Crews: ${who.join(', ')}.` : 'Nobody is here yet.'] });
    });
    g.vOwner.forEach((o, v) => { const L = o >= 0 && g.vLevel[v] === 2 ? A.dockAt(g, v) : []; if (L.length) out.push({ v, d: [`Waiting here: ${names(L)}.`] }); });
    if (D.pirate.p >= 0) out.push({ xy: T.hexAt(D.pirate.h), r: .6, t: `${own(D.pirate.p)} pirate`, d: [D.pirate.p === c.seat ? 'Others pay 1 gold to sail past it.' : 'Sailing past it costs you 1 gold.'] });
    const by = {}; D.ships.forEach(s => { (by[s.e] = by[s.e] || []).push(s); });
    Object.keys(by).forEach(e => { const L = by[e], [x, y, dx, dy] = mid(T, +e), flat = Math.abs(dy) > Math.abs(dx) * 1.2; L.forEach((s, i) => { const k = L.length > 1 ? (i ? 1 : -1) * .36 : 0; out.push({ xy: flat ? [x + k * 1.25 * U, y] : [x + k * dx, y + k * dy], r: L.length > 1 ? .42 : .5, t: `${own(s.p)} ship`, d: [s.hold.length ? `Carries ${names(s.hold)}.` : 'Empty.'] }); }); });
    return out;
  }
  // the notice in the middle (js/notice.js): gold taken from you (cards: the page's own robbery notice), and a hideout you fought for
  function notice(c, T, e) {
    const me = c.seat, g = c.g; if (me < 0) return null;
    if (e.k === 'ep.pirate' && e.gold && e.from === me && e.p !== me) return { t: `${g.players[e.p].name} robbed you with the pirate`, d: ['You had no cards, so you lost 1 gold.'] };
    if (e.k === 'ep.lair' && e.who.includes(me)) { const s = fight(g, e, me); return { t: 'Hideout taken', good: true, d: [`${s[0].toUpperCase()}${s.slice(1)}.`, 'You got 2 gold and moved up 1 step.', e.hero === me ? 'You won the fight: 1 step more.' : ''].filter(Boolean) }; }
    return null;
  }

  // ============================================================ Settings and How to play
  const SC = {
    s1: ['First crossing', 'Sail east and west, settle new coasts. 2 to 4 players.'], s2: ['Pirate hideouts', 'Clear hideouts off the gold fields.'], s3: ['Hideouts and fish', 'Hideouts, and fish to deliver.'],
    s4: ['Fish and spice', 'Deliver fish and spice to the island in the middle.'], s5: ['Everything', 'Hideouts, fish and spice together. The longest game.'],
  };
  const li = L => `<ul class="why">${L.map(s => `<li>${s}</li>`).join('')}</ul>`, cap = t => `<div class="cap">${t}</div>`;
  function rules(o) {
    const sc = A.SCEN[o.scenario] ? o.scenario : 's1', M = A.SCEN[sc].missions, on = k => M.includes(k);
    return `<p class="why"><b>${SC[sc][0]}</b>: first to ${A.SCEN[sc].goal} points. You start on a known island. The sea to the west and east is unexplored.</p>
      ${cap('Your turn')}${li(['Roll, then trade and build as usual. 3 equal cards trade for 1 at the bank.', 'Then sail with every ship. End skips sailing.', 'If a roll gives you no card, you get 1 gold.'])}
      ${cap('Build')}${li(['A <b>port town</b> grows out of a coast town: 2 points. It gives 1 card, like a town.', '<b>Ships</b> start at a port town. You have 3.', '<b>Settlers</b> wait in a port town or go straight onto a ship there.', 'There are no cities, no cards, and no longest road.'])}
      ${cap('Sail')}${li(['Pick a ship, tap where it goes, then Sail. It has 4 steps. 1 sheep gives 2 more.', 'A ship that reaches an unexplored tile turns it over and stops. Land gives you its card, anything else 2 gold.', 'A ship with a settler can found a town on any free coast corner. That uses up the ship.', 'A ship holds one settler, one catch, or two small things (crew, spice).'])}
      ${cap('Gold')}${li(['2 gold buy any card, twice a turn. 3 equal cards sell for 1 gold.', 'You may also use gold in trades with players.', 'Some seats start with more gold, to even out who goes first.'])}
      ${M.length ? cap('The pirate') + li(['On a 7, put the pirate on a sea tile and rob a ship next to it. Hands over 7 give half back.', 'Others pay 1 gold to sail past it. A ship next to it may roll to chase it off: a 6 does it.']) : ''}
      ${on('lair') ? cap('Hideouts') + li(['Gold fields are guarded. Bring crews next to them and attack.', 'With 3 crews there, the hideout falls at the end of the turn. Everybody who helped gets 2 gold and moves up.', 'Most crews plus a die wins the fight and moves up once more.', 'A cleared field pays 2 gold on its number for each town.']) : ''}
      ${on('fish') ? cap('Fish') + li(['Once a turn, cast nets: a die shows which fishing ground gets fish.', 'Take a catch with an empty ship and deliver it at the island in the middle.']) : ''}
      ${on('spice') ? cap('Spice') + li(['Leave a crew at a village to get a sack of spice, then deliver it.', 'Each village also helps for the rest of the game: more steps, quick sales, or chasing the pirate.']) : ''}
      ${M.length ? cap('Mission points') + li(['Each delivery or fight moves you up a row of dots. Big dots give a point.', 'Whoever is furthest ahead gets 1 point more.']) : ''}`;
  }

  E.X.ui('ep', {
    goods: { gold: { name: 'gold', get icon() { return I.gold; } } }, tiles, get defs() { return th('epDefs') || DEFS; }, under, over, taps, buttons, panel, waiting, seat, mine, describe, fx, notice, info, rateWhy: () => 'for everybody', rules, actions,
    extra: c => (c.g.phase === 'main' || c.g.phase === 'build' ? `<i class="ep-on${c.g.phase === 'main' && mineShips(c).length ? ' ep-ready' : ''}" hidden></i>` : ''), // ready: Sail is the next step, not End
    cityName: ['port town', 'port towns'], seatOff: ['dev', 'knights', 'road'], off: ['board', 'friendly'], pace: { 'ep.step': 330, 'ep.found': 1000, 'ep.lair': 1600, 'ep.nets': 900, 'ep.chase': 900, 'ep.raid': 700, 'ep.deliver': 800, 'ep.trade': 800, 'ep.land': 800 },
    vp: o => (A.SCEN[o.scenario] || A.SCEN.s1).goal,
    options: [{ id: 'scenario', label: 'Map', sub: SC.s1[1], def: 's1', values: Object.keys(SC).map(k => [k, SC[k][0]]), show(n, o) { this.sub = (SC[o.scenario] || SC.s1)[1]; return true; } }], // the line under it follows the choice
  });
})(window);
