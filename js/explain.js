// "What's new if you know Catan" (Tim 2026-12-31: "a better explanation that's either visual or better organized would be
// good that is designed to explain it to someone who already knows the base game rules"). The "?" of an expansion shows
// this first (rulesSheet in js/app.js), the full rules one tap below it.
//   page(E, keys, optsOf) -> { lead, start, groups: [{ id, name, lead, pics: [{ id, title, text, cost, svg }], more }] }
//   html(E, keys, optsOf) -> the same as a string. optsOf(key) = the picked options of that expansion.
// Costs, goals and other numbers come from the engine, so they can't drift (tests/explain.test.js). Pictures are drawn
// here from the board's own tiles and houses (js/board-art.js) and, once an expansion is loaded, from its own drawings
// (E.X.uis.<k>.draw / tiles). Nothing is copied from a rulebook.
(function (root) {
  'use strict';
  const Art = () => root.CatanArt, INK = '#15110d', RES = ['wood', 'brick', 'sheep', 'wheat', 'ore'];
  const ME = '#d2463c', FOE = '#3d74d6', NEUTRAL = '#cfcabd', GOLD = '#f2c14e', PAPER = '#f3e7c9', W = 132, H = 96;
  const f1 = x => Math.round(x * 10) / 10, plural = (n, w) => `${n} ${w}${n === 1 ? '' : 's'}`, safe = (f, or) => { try { return f() || (or ? or() : ''); } catch (e) { return or ? or() : ''; } };
  const costText = c => c.map((n, r) => (n ? `${n} ${RES[r]}` : '')).filter(Boolean).join(', ');

  // ============================================================ the drawing kit: a small piece of board, 132 x 96
  // hexes stand on their point like the board's; corner 0 = top, then clockwise; edge i = corner i to i + 1
  const put = (x, y, s, art) => `<g transform="translate(${f1(x)} ${f1(y)}) scale(${f1(s * 100) / 100})">${art}</g>`;
  const icon = (x, y, w, art) => put(x - w / 2, y - w / 2, w / 20, art); // art drawn in a 20 x 20 box
  const plate = () => look('plate', 10, 10, 10) || `<circle cx="10" cy="10" r="10" fill="${PAPER}"/>`;
  const word = (x, y, t, size, col, more) => `<text x="${f1(x)}" y="${f1(y)}" class="ex-w" style="font-size:${size || 12}px${col ? `;fill:${col}` : ''}" ${more || ''}>${t}</text>`;
  const dark = (x, y, t, size) => `<text x="${f1(x)}" y="${f1(y)}" class="ex-d" style="font-size:${size || 12}px">${t}</text>`;
  const look = (...a) => { const L = root.CatanLooks; return L && !L.real() ? L.art(...a) : ''; }, at = (x, y, s) => s && `<g transform="translate(${f1(x)} ${f1(y)})">${s}</g>`; // a drawn theme's own piece (js/themes.js), else ''
  const kit = (ox, oy, U) => {
    const c = (q, r) => [ox + Math.sqrt(3) * U * (q + r / 2), oy + 1.5 * U * r], pt = (q, r, i, k) => { const [x, y] = c(q, r), a = Math.PI / 3 * i - Math.PI / 2; return [x + Math.cos(a) * U * (k || 1), y + Math.sin(a) * U * (k || 1)]; };
    const poly = (q, r, k) => [0, 1, 2, 3, 4, 5].map(i => pt(q, r, i, k).map(f1).join()).join(' '), mid = (q, r, i) => { const a = pt(q, r, i), b = pt(q, r, i + 1); return [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2]; };
    const K = {
      U, c, pt, mid,
      hex: (q, r, fill, n) => `<polygon points="${poly(q, r, .985)}" fill="${typeof fill === 'number' ? `url(#pt${fill})` : fill}"/><polygon points="${poly(q, r, .985)}" fill="url(#tileShade)" class="ex-hedge"/>${n ? K.num(q, r, n) : ''}`,
      ring: (q, r, col, dash) => `<polygon points="${poly(q, r, .86)}" fill="none" stroke="${col}" stroke-width="2.6"${dash ? ' stroke-dasharray="4 3"' : ''}/>`,
      num: (q, r, n) => { const [x, y] = c(q, r); return `<circle cx="${f1(x)}" cy="${f1(y)}" r="${f1(U * .4)}" class="ex-tok"/><text x="${f1(x)}" y="${f1(y + U * .19)}" class="ex-num${n === 6 || n === 8 ? ' red' : ''}" style="font-size:${f1(U * .52)}px">${n}</text>`; },
      line: (a, b, col) => { const own = look('road', ...a, ...b, col, U); if (own) return own; const q = (m, n, t) => f1(m + (n - m) * t), L = `x1="${q(a[0], b[0], .17)}" y1="${q(a[1], b[1], .17)}" x2="${q(a[0], b[0], .83)}" y2="${q(a[1], b[1], .83)}" stroke-linecap="round"`, w = U / 40; return `<line ${L} stroke="${INK}" stroke-width="${f1(10 * w)}"/><line ${L} stroke="${col}" stroke-width="${f1(6.5 * w)}"/>`; },
      road: (q, r, i, col) => K.line(pt(q, r, i), pt(q, r, i + 1), col || ME),
      town: (q, r, i, col) => { const [x, y] = pt(q, r, i); return look('town', x, y, col || ME, U) || `<path d="${Art().houseD(x, y, .3 * U)}" fill="${col || ME}" class="ex-b"/>`; },
      city: (q, r, i, col) => { const [x, y] = pt(q, r, i); return look('city', x, y, col || ME, U) || `<path d="${Art().cityD(x, y, .38 * U)}" fill="${col || ME}" class="ex-b"/>`; },
      ship: (q, r, i, col, s) => { const [x, y] = mid(q, r, i); return at(x, y - 1, look('ship', col || ME, U * (s || 1.05) * .95)) || put(x, y - 1, U * (s || 1.05), boat(col || ME)); },
    };
    return K;
  };
  const boat = (col, sail, line) => `<g stroke="${line || INK}" stroke-width=".055" stroke-linejoin="round"><path d="M-.06 .1V-.3L-.26 .04H-.06Z" fill="${sail || '#fff8e6'}"/><path d="M0 .08V-.42Q.3 -.2 .3 .04H0Z" fill="${sail || col}"/><path d="M-.38 .1H.38Q.32 .34 .18 .34H-.18Q-.32 .34 -.38 .1Z" fill="${col}"/></g>`;
  const pirate = (x, y, U) => at(x, y, look('pirate', U * 1.1)) || put(x, y, U * 1.45, boat('#2a2730', '#2a2730') + '<path d="M.07 -.21l.14 .14m0 -.14l-.14 .14" stroke="#fff" stroke-width=".06" stroke-linecap="round"/>');
  const robber = (x, y, U, o) => (o ? '' : at(x, y, look('robber', U))) || `<g transform="translate(${f1(x)} ${f1(y)}) scale(${f1(U)})"${o ? ` opacity="${o}"` : ''}><path d="M-.17 .36Q-.2 .02 -.09 -.1A.12 .12 0 1 1 .09 -.1Q.2 .02 .17 .36Z" fill="#3b3640" stroke="#d5d9e2" stroke-width=".05"/></g>`;
  const card = (x, y, art, w, back) => { const h = (w = w || 19) * 1.36; return `<rect x="${f1(x - w / 2)}" y="${f1(y - h / 2)}" width="${w}" height="${f1(h)}" rx="2.6" fill="${back || PAPER}" stroke="${INK}" stroke-width="1.3"/>${icon(x, y, w * .8, art)}`; };
  const res = (x, y, r, w) => card(x, y, Art().RES_ICON[r], w);
  const any = (x, y, w) => card(x, y, `<text x="10" y="16" text-anchor="middle" style="font:800 17px Georgia,serif;fill:${INK}">?</text>`, w);
  const PIPS = { 1: [[0, 0]], 2: [[-1, -1], [1, 1]], 3: [[-1, -1], [0, 0], [1, 1]], 4: [[-1, -1], [1, 1], [-1, 1], [1, -1]], 5: [[-1, -1], [1, 1], [-1, 1], [1, -1], [0, 0]], 6: [[-1, -1], [1, 1], [-1, 1], [1, -1], [-1, 0], [1, 0]] };
  const die = (x, y, n, s, fill, dot) => `<rect x="${f1(x - s / 2)}" y="${f1(y - s / 2)}" width="${s}" height="${s}" rx="${f1(s * .2)}" fill="${fill || '#fbf7ec'}" stroke="${INK}" stroke-width="1.3"/>${PIPS[n].map(([a, b]) => `<circle cx="${f1(x + a * s * .25)}" cy="${f1(y + b * s * .25)}" r="${f1(s * .09)}" fill="${dot || INK}"/>`).join('')}`;
  const seven = (x, y, s) => die(x, y, 3, s) + die(x + s + 3, y, 4, s);
  const arrow = (a, b, col) => { const l = Math.hypot(b[0] - a[0], b[1] - a[1]), u = [(b[0] - a[0]) / l, (b[1] - a[1]) / l], q = (k, s) => `${f1(b[0] - u[0] * k - u[1] * s)} ${f1(b[1] - u[1] * k + u[0] * s)}`, d = `M${a.map(f1).join(' ')}L${q(5, 0)}`, tip = `M${q(7, 5)}L${b.map(f1).join(' ')}L${q(7, -5)}Z`; return `<path d="${d}" stroke="${INK}" stroke-width="5.4" fill="none"/><path d="${tip}" fill="${INK}" stroke="${INK}" stroke-width="2.6" stroke-linejoin="round"/><path d="${d}" stroke="${col || '#ffe9a8'}" stroke-width="2.8" fill="none"/><path d="${tip}" fill="${col || '#ffe9a8'}"/>`; };
  const plus = (x, y, t, r) => `<circle cx="${f1(x)}" cy="${f1(y)}" r="${r || 11}" fill="${GOLD}" stroke="${INK}" stroke-width="1.6"/>${dark(x, y + (r || 11) * .37, t, f1((r || 11) * 1.05))}`;
  const no = (x, y, r) => `<g fill="none" stroke-linecap="round"><path d="M${f1(x - r)} ${f1(y - r)}L${f1(x + r)} ${f1(y + r)}M${f1(x + r)} ${f1(y - r)}L${f1(x - r)} ${f1(y + r)}" stroke="${INK}" stroke-width="7"/><path d="M${f1(x - r)} ${f1(y - r)}L${f1(x + r)} ${f1(y + r)}M${f1(x + r)} ${f1(y - r)}L${f1(x - r)} ${f1(y + r)}" stroke="#ff6b57" stroke-width="3.6"/></g>`;
  const SEA = `<rect width="${W}" height="${H}" fill="url(#seaG)"/><rect width="${W}" height="${H}" fill="url(#waves)"/>`, FELT = `<rect width="${W}" height="${H}" class="ex-felt"/>`;
  const draw = (label, inner) => `<svg class="ex-p" viewBox="0 0 ${W} ${H}" role="img" aria-label="${label}">${inner}</svg>`;
  // how you win: the points on a victory flag, and where new points come from
  const goalArt = n => `<path d="M14 88V10" stroke="${INK}" stroke-width="6" stroke-linecap="round"/><path d="M14 88V10" stroke="#c9a46a" stroke-width="3" stroke-linecap="round"/><path d="M16 13H70L61 31L70 49H16Z" fill="${GOLD}" stroke="${INK}" stroke-width="1.8" stroke-linejoin="round"/>${dark(38, 40.5, n, 26)}`;
  const winArt = (n, extra) => draw(`First to ${n} points`, FELT + goalArt(n) + (extra || ''));
  // 20 x 20 pieces
  const P = (d, fill, line, w) => `<path d="${d}" fill="${fill || 'none'}" stroke="${line || INK}" stroke-width="${w || 1.3}" stroke-linejoin="round" stroke-linecap="round"/>`;
  const I0 = {
    gold: '<circle cx="10" cy="10" r="7.4" fill="#e9bd48" stroke="#7a5512" stroke-width="1.5"/><circle cx="10" cy="10" r="4.2" fill="none" stroke="#a87a1f" stroke-width="1.3"/>',
    fish: P('M2 10q5-7 11-2l5-3.500v11l-5-3.500q-6 5-11-2z', '#a9d8ea', '#1d4a61') + '<circle cx="6.500" cy="9" r="1.100" fill="#1d4a61"/>',
    boot: P('M6 3h6v8l5 3v3H6z', '#c98a4b'),
    wagon: P('M3 11q0-7 7-7t7 7z', '#f1ead6') + P('M2 11h16v3H2z', '#9a6a3c') + '<g fill="#d8b98a" stroke="#2b190c" stroke-width="1.200"><circle cx="6" cy="15.500" r="2.300"/><circle cx="14" cy="15.500" r="2.300"/></g>',
    barb: P('M3 18q0-8 7-8t7 8z', '#8e2f23') + '<circle cx="10" cy="8" r="3.800" fill="#d2a27c" stroke="#15110d"/>' + P('M5.500 7.500q0-5 4.500-5t4.500 5z', '#6a7078') + P('M6 5L2.500 2M14 5l3.500-3', '', '#efe6d0', 1.8),
    knight: P('M10 2l7 2.500v5q0 6-7 8.500q-7-2.500-7-8.500v-5z', '#c9d3df') + P('M10 5v9M7 8h6', '', INK, 1.5),
    marble: P('M3 7l5-3h9v8l-5 4H3z', '#eceff3', '#59616c') + P('M3 7h9l5-3M12 7v9', '', '#8d96a3', 1.1),
    glass: P('M8 2h4v4q4 2 4 6v6H4v-6q0-4 4-6z', '#8fd6c0', '#1f5c4b') + P('M7 11v4', '', '#e9fff8', 1.6),
    tools: P('M9 7l2 2-7 8-2-2z', '#a9713f') + P('M7 4l5-2 6 6-2 4-3-3z', '#aab4c0'),
    sand: P('M1.500 16q4-3 8.500-11 4.500 8 8.500 11z', '#ecd08a', '#8a6a28'),
    settler: P('M4 18V9.500L10 3l6 6.500V18z', '#fff6df') + P('M2 10.500L10 2l8 8.500', '', '#b3402c', 2.6) + P('M8 18v-5h4v5z', '#7a4a26'),
    crew: P('M3.500 18q0-7.500 6.500-7.500t6.500 7.500z', ME) + '<circle cx="10" cy="6.800" r="3.800" fill="#f2cfa6" stroke="#15110d" stroke-width="1.200"/>' + P('M5.800 6q0-4.200 4.200-4.200T14.200 6z', '#c8432f'),
    spice: P('M5 8q-3.500 10 1 10h8q4.500 0 1-10z', '#e07b28') + P('M6 3.500l2 4h4l2-4-4 1.500z', '#f0a04c') + P('M5.500 8h9', '', '#6b3208', 2),
    lair: P('M2 18q0-12 8-12t8 12z', '#6b5a50') + P('M7 18q0-6 3-6t3 6z', '#15100d') + P('M10 6V1.500l5 1.700-5 1.800', '#b3281e'),
    anchor: '<circle cx="10" cy="4" r="2" fill="none" stroke="#15110d" stroke-width="2"/>' + P('M10 6v11M6 9h8M3 11q1 6 7 6t7-6', '', INK, 2),
    cloth: P('M3 4h12q2 0 2 2v10H5q-2 0-2-2z', '#e8a7b8') + P('M3 8h14M3 12h14', '', '#a5566d', 1.2),
    star: P('M10 2l2.400 5.200 5.600.600-4.200 3.800 1.200 5.600L10 14.400l-5 2.800 1.200-5.600L2 7.800l5.600-.600z', GOLD),
    token: '<circle cx="10" cy="10" r="7.500" fill="#c98a4b" stroke="#6b4a2b" stroke-width="1.500"/>' + P('M6 8.500h7l-2-2M14 11.500H7l2 2', '', '#3a2614', 1.6),
  };
  // a drawn theme's own (js/themes-tb.js, js/themes-ep.js), else the ones above; a crew wears your colour here
  const I = new Proxy(I0, { get: (o, k) => (k === 'knight' ? look('plateInk') && look('knight', 10, 11, ME, 30, true) : look('ico', k === 'gold' ? 'coin' : k).replace('#3f7fc4', ME)) || o[k] });
  const deck = (x, y, w) => card(x, y, P('M4 14V7l3.500 3L10 5l2.500 5L16 7v7z', GOLD), w, '#6d4aa0'); // a development or progress card, face down

  // ============================================================ Seafarers
  function sea(E, opts, on, goalN) {
    const M = E.X.mods.sea, T = M.tools, id = T.SC[opts.scenario] ? opts.scenario : 'shores', S = T.SC[id], ck = on.includes('ck'), pics = [], ship = M.costs.ship;
    const goals = T.scenariosWith(ck ? { ck: 1 } : {}).map(k => T.goalOf(k, ck ? { ck: 1 } : {})), lo = Math.min(...goals), hi = Math.max(...goals), n = goalN || T.goalOf(id, ck ? { ck: 1 } : {});
    let k = kit(18, 34, 25);
    pics.push({ id: 'ship', title: 'Ships', cost: [ship], text: 'A ship is a road on water. It joins your town, or another of your ships.',
      svg: draw('A line of ships from a town over the water to another tile', SEA + k.hex(0, 0, 0, 5) + k.hex(0, 1, 1, 9) + k.hex(2, 0, 3, 8) + k.hex(2, 1, 4) + k.road(0, 0, 1) + k.ship(1, 0, 5) + k.ship(1, 0, 0) + k.town(1, 0, 5)) });
    k = kit(24, 62, 25);
    pics.push({ id: 'move', title: 'Moving a ship', text: 'Once a turn, the ship at the loose end of a line may move for free. Not one you built this turn.',
      svg: draw('The last ship of a line moves to another place', SEA + k.hex(0, 0, 2, 4) + k.hex(2, 0, 0, 10) + k.ship(1, 0, 5) + `<g opacity=".4">${k.ship(1, 0, 0)}</g>` + k.ship(1, -1, 1) + k.town(1, 0, 5) + arrow([92, 32], [80, 24])) });
    // what the picked map is about
    k = kit(100, 50, 28); const isle = extra => SEA + k.hex(0, 0, 3, 9) + k.hex(0, 1, 0) + k.hex(1, 0, 4) + k.ship(-1, 0, 0) + k.ship(-1, 0, 5) + k.town(0, 0, 5) + (extra || '');
    const map = {
      shores: ['New land pays points', `Your first town on each small island gives ${plural(S.each, 'extra point')}, also when somebody else got there first.`],
      four: ['New land pays points', `Your first town on every island you didn't start on gives ${plural(S.each, 'extra point')}.`],
      world: ['New land pays points', `Your first town on every island you didn't start on gives ${plural(S.each, 'extra point')}. The islands are new every game.`],
      desert: ['New land pays points', `Your first town behind the desert, and on each small island, gives ${plural(S.each, 'extra point')}.`],
      fog: ['Hidden tiles', 'A road or ship that reaches a ? tile turns it over. Land gives you 1 of its cards at once.'],
      tribe: ['Gifts of the islands', 'Nobody can build on the small islands. A ship beside a gift wins it: a point, a card or a harbour.'],
      cloth: ['Villages pay cloth', 'Sail to a village: 1 cloth at once, and 1 more each time its number is rolled. 2 cloth are 1 point.'],
      wonders: ['Great works', 'Meet what one of the 5 works asks for, claim it, and pay for its 4 levels. Finishing it wins the game.'],
      pirates: ['Your fortress', 'Pirates hold your fortress. Sail a line of ships to it and win 3 attacks to take it back.'],
    }[id];
    const V = (x, y) => `<circle cx="${x}" cy="${y}" r="13" fill="#f6ecd2" stroke="#8b5bb0" stroke-width="2.600"/>${dark(x, y + 3, '8', 12)}${[0, 1, 2, 3, 4].map(i => `<circle cx="${x - 7 + i * 3.5}" cy="${y + 7.500}" r="1.300" fill="#8b5bb0"/>`).join('')}`;
    const fort = (x, y) => put(x, y, 34, `<path d="M-.34 .36V-.36H-.18V-.22H-.08V-.36H.08V-.22H.18V-.36H.34V.36Z" fill="${ME}" stroke="${INK}" stroke-width=".06" stroke-linejoin="round"/><rect x="-.27" y="-.06" width=".54" height=".28" rx=".1" fill="${INK}"/>${[-1, 0, 1].map(i => `<circle cx="${i * .16}" cy=".08" r=".062" fill="#fff"/>`).join('')}`);
    const m = kit(34, 50, 25), mapSvg = {
      fog: () => { const [x, y] = m.c(2, 0), [a, b] = m.c(1, 1); return SEA + m.hex(0, 0, 2, 4) + m.hex(2, 0, 'url(#xpHidden)') + m.hex(1, 1, 'url(#xpHidden)') + m.hex(1, -1, 4, 6) + word(x, y + 7, '?', 20) + word(a - 4, b - 1, '?', 20) + m.ship(1, 0, 5) + m.ship(1, 0, 0) + m.town(1, 0, 5) + res(118, 18, 4, 17); },
      tribe: () => { const [x, y] = m.mid(2, 0, 4), [a, b] = m.mid(2, 0, 3); return SEA + m.hex(0, 0, 0, 5) + m.hex(2, 0, 3) + m.ship(1, 0, 5) + m.ship(1, 0, 0) + m.town(1, 0, 5) + plus(x, y, '+1', 8.5) + deck(a - 3, b + 8, 12); },
      cloth: () => { const [x, y] = m.pt(1, 0, 1); return SEA + m.hex(0, 0, 2, 4) + m.ship(1, 0, 5) + m.ship(1, 0, 0) + m.town(1, 0, 5) + V(x + 8, y - 2) + icon(98, 74, 20, I.cloth) + icon(118, 74, 20, I.cloth) + word(81, 79, '+', 15); },
      wonders: () => FELT + [0, 1, 2, 3].map(i => `<rect x="${66 - 13 * (4 - i)}" y="${72 - i * 17}" width="${26 * (4 - i)}" height="15" rx="2" fill="${i < 2 ? '#d9cdb2' : 'none'}" stroke="${i < 2 ? INK : '#d9cdb2'}" stroke-width="1.600"${i < 2 ? '' : ' stroke-dasharray="3 3"'}/>${i < 2 ? dark(66, 83.500 - i * 17, i + 1, 11) : word(66, 83.500 - i * 17, i + 1, 11)}`).join(''),
      pirates: () => SEA + m.hex(2, 0, 0, 5) + m.ship(1, 0, 0) + m.ship(1, 0, 5) + m.town(1, 0, 1) + fort(26, 44) + die(24, 78, 5, 16, '#8b2e23', '#fff') + word(66, 84, '3 wins', 12),
    }[id];
    pics.push({ id: 'map', title: map[0], text: map[1], svg: draw(map[0], mapSvg ? mapSvg() : isle(plus(56, 74, '+' + S.each, 13))) });
    if (!['tribe', 'cloth', 'pirates'].includes(id)) {
      k = kit(44, 48, 32);
      pics.push({ id: 'gold', title: 'Gold tiles', text: ck ? 'When its number is rolled you pick: any 1 resource for a town, 2 for a city. No commodities.' : 'When its number is rolled you pick: any 1 card for a town, 2 for a city.',
        svg: draw('A gold tile with a town: pick a card', SEA + k.hex(0, 0, 'url(#xpGold)', 8) + k.town(0, 0, 1) + arrow([78, 48], [92, 48]) + any(108, 48, 25)) });
    }
    if (!S.noPirate) {
      k = kit(66, 48, 27); const [x, y] = k.c(0, 0);
      pics.push({ id: 'pirate', title: 'The pirate', text: `On a 7${ck ? '' : ' or with a knight'}, move the robber or the pirate. The pirate robs one player with a ship beside him. No ship can be built or moved there.`,
        svg: draw('The pirate ship lies beside a ship', SEA + k.hex(-1, 0, 1, 10) + k.hex(1, -1, 2) + k.ship(0, 0, 1, FOE) + k.ship(0, 0, 2, FOE) + pirate(x, y, 27) + seven(105, 82, 14)) });
    }
    const own = { cloth: ' When 5 villages are empty the game ends and the most points win.', wonders: ' or finish a work', pirates: ' and take your fortress back' }[id];
    const route = S.noRoute ? ' There is no longest road on this map.' : ' The longest road counts roads and ships together.';
    const said = id === 'cloth' ? `First to ${n} points.${own} There is no longest road.` : `First to ${n} points${id === 'wonders' ? ', or finish a great work.' : own ? own + '.' : ` on this map (${lo} to ${hi}, depending on the map).`}${route}`;
    k = kit(0, 0, 34);
    pics.push({ id: 'win', title: 'How you win', text: said, svg: winArt(n, S.noRoute ? fort(102, 50) : k.line([80, 36], [101, 24], ME) + k.line([101, 24], [122, 36], ME) + word(101, 57, '+', 17) + [90, 113].map(x => at(x, 76, look('ship', ME, 22)) || put(x, 76, 25, boat(ME))).join('')) });
    return { id: 'sea', name: NAMES().sea, lead: `The map ${S.name} is picked.`, pics, more: ['At the start, a town on the coast may get a ship in place of its road.', `You have ${E.X.mods.sea.pieces && E.X.mods.sea.pieces.ship ? E.X.mods.sea.pieces.ship.limit : 15} ships. A road and a ship join only at a town of yours.`] };
  }
  const NAMES = () => { const L = root.CatanXList || LIST0 || {}, o = {}; for (const k in L) o[k] = L[k].name; return o; };
  let LIST0 = null; if (typeof module !== 'undefined' && module.exports && typeof require === 'function') { LIST0 = require('./x/list.js'); if (!root.CatanArt) require('./board-art.js'); }

  // ============================================================ Cities & Knights
  const TRACK = (E, k) => safe(() => E.X.uis.ck.draw.TRACK[k].col, () => ['#3fb6a8', '#e0a13a', '#a48bea'][k]);
  const COMM = (E, k) => safe(() => E.X.uis.ck.kinds[['paper', 'cloth', 'coin'][k]].icon, () => [P('M5 3h10v14H5z', '#fff'), I.cloth, I.gold][k]); // paper, cloth, coin
  const inner = s => s.replace(/data-xdo="[^"]*"/g, '');
  const knight = (E, x, y, U, s, on, col) => safe(() => inner(E.X.uis.ck.draw.knightSVG({ pt: () => [x, y], U, colorOf: () => col || ME }, { p: 0, v: 0, s, on: on ? 1 : 0 })), () => icon(x, y, U * .9, I.knight));
  const track = (E, step, y) => { // the way of the barbarian ship: drawn by the game when it can, else a simple line
    const n = E.X.mods.ck.tools.STEPS, s = safe(() => E.X.uis.ck.draw.waySVG(step), () => '').replace(/^<svg/, `<svg x="4" y="${y}" width="124" height="19" style="color:#ff9d8a"`);
    return s || `<rect x="4" y="${y}" width="124" height="18" rx="4" fill="#1f4f73"/>${Array.from({ length: n + 1 }, (_, i) => `<circle cx="${f1(13 + i * 15)}" cy="${y + 9}" r="3" fill="${i === n ? '#ff8d78' : PAPER}"/>`).join('')}${put(13 + step * 15, y + 9, 20, boat('#7d3423'))}`;
  };
  const metro = (E, x, y, U, k) => safe(() => E.X.uis.ck.draw.metroSVG({ pt: () => [x, y], U }, 0, k));
  function ck(E, opts, on, goalN) {
    const M = E.X.mods.ck, T = M.tools, C = M.costs, withSea = on.includes('sea'), n = goalN || safe(() => E.X.uis.ck.vp(), () => 13), pics = []; // 13 is set by the page (ck-ui.js)
    let k = kit(36, 50, 32);
    pics.push({ id: 'commodity', title: 'Commodities', text: 'A city on sheep, ore or wood gives 1 resource and 1 commodity: cloth, coin or paper. On brick and wheat it gives 2 as before.',
      svg: draw('A city on a sheep tile pays a sheep and a cloth', FELT + k.hex(0, 0, 2, 5) + k.city(0, 0, 1) + arrow([72, 56], [85, 56]) + res(99, 38, 2, 20) + card(116, 62, COMM(E, 1), 20)) });
    pics.push({ id: 'improve', title: 'Improve your cities', text: 'Paper buys science, cloth buys trade, coin buys politics. Level 1 costs 1 card, level 5 costs 5. Level 3 gives a lasting power.',
      svg: draw('Three tracks with five levels', FELT + [0, 1, 2].map(t => icon(15, 20 + t * 28, 19, COMM(E, t)) + [0, 1, 2, 3, 4].map(i => `<rect x="${30 + i * 20}" y="${11 + t * 28}" width="17" height="18" rx="3" fill="${i < [3, 1, 2][t] ? TRACK(E, t) : '#3b4358'}" stroke="${INK}"/>${(i < [3, 1, 2][t] ? dark : word)(38.5 + i * 20, 24 + t * 28, i + 1, 11)}`).join('')).join('')) });
    pics.push({ id: 'event', title: 'A third die', text: `Its ship sides move the barbarians 1 step. Its coloured sides give progress cards: you draw one if the red die is at most your level on that track + 1. Hold at most ${T.KEEP} of them.`,
      svg: draw('Two dice and the event die', FELT + die(24, 30, 4, 26) + die(56, 30, 2, 26, '#a8352a', '#fff') + `<rect x="84" y="15" width="30" height="30" rx="6" fill="${TRACK(E, 1)}" stroke="${INK}" stroke-width="1.500"/>${icon(99, 30, 22, safe(() => `<g style="color:${INK}">${E.X.uis.ck.draw.ICON[1]}</g>`, () => I.star))}` + `<rect x="13" y="58" width="28" height="28" rx="6" fill="#274f70" stroke="${INK}" stroke-width="1.500"/>${at(14.5, 60.5, look('barb')) || put(27, 73, 27, boat('#7d3423'))}` + arrow([92, 49], [92, 60]) + deck(92, 76, 19) + word(56, 78, 'or', 12)) });
    pics.push({ id: 'barbarians', title: 'The barbarians attack', text: `After ${T.STEPS} steps they land, with strength 1 for each city on the board. The awake knights of all players fight them together. Too weak: whoever defended least loses a city.`,
      svg: (() => { const q = kit(66, 88, 24), [x, y] = q.pt(0, 0, 0); return draw('The barbarian ship on its way; knights and a city', `<rect width="${W}" height="${H}" class="ex-felt"/>${track(E, 5, 6)}` + q.hex(0, 0, 0) + q.hex(-1, 0, 3) + q.hex(1, 0, 4) + q.hex(-2, 0, 2) + q.hex(2, 0, 1) + q.city(-1, 0, 0, FOE) + knight(E, x, y - 2, 27, 1, 1) + knight(E, ...q.pt(1, 0, 0), 27, 2, 1, FOE)); })() });
    pics.push({ id: 'knight', title: 'Knights', cost: [C.recruit, C.activate, C.promote], costNames: ['place', 'wake', 'stronger'], text: 'They stand on an empty corner at your road. Only awake ones fight. Moving, or chasing the robber, puts one back to sleep.',
      svg: (() => { const q = kit(22, 62, 26), [a, b] = q.pt(0, 0, 1), z = q.pt(1, 0, 1); return draw('A sleeping knight and one awake', SEA + q.hex(0, 0, 3, 9) + q.hex(1, 0, 0, 4) + q.hex(2, 0, 4, 8) + q.road(1, 0, 5) + q.road(1, 0, 0) + knight(E, a, b, 33, 1, 0) + knight(E, z[0], z[1] - 3, 33, 2, 1) + word(a - 6, 15, 'asleep', 11) + word(z[0] + 6, 15, 'awake', 11)); })() });
    pics.push({ id: 'win', title: 'How you win', text: `First to ${n} points. New: 2 points for a metropolis, for the first at level 4 of a track (level 5 takes it over). 1 point for the best defender against the barbarians.`,
      svg: winArt(n, (() => { const c = `<path d="${Art().cityD(100, 38, 13)}" fill="${ME}" class="ex-b"/>`; return c + metro(E, 100, 33, 34, 1) + plus(121, 17, '+2', 9) + knight(E, 94, 76, 34, 1, 1) + plus(121, 72, '+1', 9); })()) });
    const wall = M.costs.wall, lim = M.pieces && M.pieces.wall ? M.pieces.wall.limit : 3;
    return { id: 'ck', name: NAMES().ck, lead: withSea ? '' : null, pics, more: ['Your second start building is a city.', `A city wall costs ${costText(wall)}: 2 more cards are safe from a 7. ${lim} walls at most.`, 'The robber stays locked up until the first attack.', 'There are no development cards and no Largest Army.'] };
  }

  // ============================================================ Seafarers + Cities & Knights: only what the mix changes
  function mix(E, optsOf) {
    const T = E.X.mods.sea.tools, o = optsOf('sea') || {}, id = T.SC[o.scenario] && T.scenariosWith({ ck: 1 }).includes(o.scenario) ? o.scenario : 'shores', n = T.goalOf(id, { ck: 1 }), pics = [];
    let k = kit(20, 60, 22);
    pics.push({ id: 'all', title: 'All islands together', text: 'The barbarians count the cities on every island. Every awake knight helps, wherever he stands.', svg: draw('Cities on two islands and the barbarian ship', SEA + track(E, 4, 5) + k.hex(0, 0, 0) + k.hex(1, 0, 3) + k.hex(2.9, 0, 4) + k.city(0, 0, 1) + k.city(2.9, 0, 5, FOE) + knight(E, k.pt(1, 0, 1)[0], k.pt(1, 0, 1)[1] - 2, 26, 1, 1)) });
    k = kit(18, 40, 25);
    pics.push({ id: 'sail', title: 'Knights at sea', text: 'A knight may stand on a coast corner at your ship, and walk along your ships as along roads, also out to sea.', svg: draw('A knight walks along a line of ships', SEA + k.hex(0, 0, 2, 5) + k.hex(2, 0, 3, 9) + k.ship(1, 0, 4) + k.ship(1, 0, 3) + k.ship(1, 0, 2) + k.town(1, 0, 4) + knight(E, k.pt(1, 0, 2)[0], k.pt(1, 0, 2)[1] - 3, 30, 1, 1) + arrow([48, 18], [72, 18])) });
    pics.push({ id: 'cut', title: 'Lines are cut and closed', text: 'Another player\'s knight on your line of ships cuts it. A line that ends at your own knight is closed: its last ship can\'t move away.', svg: draw('A foreign knight stands between two ships', SEA + k.hex(0, 0, 0, 4) + k.hex(2, 0, 4, 10) + k.ship(1, 0, 5) + k.ship(1, 0, 0) + k.town(1, 0, 5) + knight(E, k.pt(1, 0, 0)[0], k.pt(1, 0, 0)[1] + 2, 28, 1, 1, FOE) + no(k.pt(1, 0, 0)[0], 50, 7)) });
    const q = kit(66, 56, 25), [x, y] = q.c(0, 0);
    pics.push({ id: 'pirate', title: 'The pirate sleeps too', text: 'Pirate and robber stay asleep until the barbarians have landed once. After that a 7 moves one of them, and a knight beside the pirate can chase him.', svg: draw('The pirate asleep', SEA + q.hex(-1, 0, 1, 9) + q.hex(1, 0, 2, 3) + `<g opacity=".75">${pirate(x, y, 25)}</g>` + word(x + 17, y - 17, 'z', 13) + word(x + 26, y - 27, 'z', 17)) });
    const g = kit(34, 48, 27);
    pics.push({ id: 'gold', title: 'Gold and progress cards', text: 'Gold tiles pay resources, never commodities. Progress cards for roads work on ships too.', svg: draw('Gold pays a resource, not a commodity', SEA + g.hex(0, 0, 'url(#xpGold)', 6) + g.city(0, 0, 1) + res(84, 30, 0) + res(106, 30, 4) + card(95, 70, COMM(E, 1)) + no(108, 80, 6)) });
    pics.push({ id: 'win', title: 'How you win', text: `First to ${n} points: the goal of the Seafarers map and 2 more. Metropolis, best defender and new islands all count.`, svg: winArt(n, word(100, 44, n - 2, 20) + word(100, 68, '+ 2', 20, GOLD)) });
    return { id: 'mix', name: 'Together', lead: 'Only what changes when both are on. New to one of them? Tap its name.', pics, more: ['Seafarers maps with rules of their own can\'t be picked together with Cities & Knights.'], n };
  }

  // ============================================================ Traders & Barbarians
  const tbTile = (E, k, q, r, code) => { const t = safe(() => E.X.uis.tb.tiles[code], () => null), [x, y] = k.c(q, r); return k.hex(q, r, (t && t.fill) || { '-30': '#3f8fb8', '-31': '#6d7a45', '-32': '#e6cc8b', '-33': '#8fae6b', '-34': '#9a9c93', '-35': '#c7a878' }[code]) + (t && t.svg ? t.svg(x, y, k.U) : ''); };
  const fishTok = (x, y, n, r) => `${look('plate', x, y, r) || `<circle cx="${x}" cy="${y}" r="${r}" fill="#2f7ba6" stroke="#dff3fb" stroke-width="1.600"/>`}${n === 1 ? icon(x, y, r * 1.25, I.fish) : n === 2 ? icon(x, y - r * .35, r * .95, I.fish) + icon(x, y + r * .35, r * .95, I.fish) : icon(x, y - r * .45, r * .85, I.fish) + icon(x - r * .42, y + r * .3, r * .85, I.fish) + icon(x + r * .42, y + r * .3, r * .85, I.fish)}`;
  function tb(E, opts) {
    const M = E.X.mods.tb, D = M.data, C = M.costs, names = Object.assign({ none: 'Small rules' }, D.NAME), hm = opts.harbour ? { harbour: true } : {}, goal = s => M.goal(Object.assign({ scenario: s }, hm)), bridges = M.pieces.bridge.limit;
    const win = (s, text, art) => ({ id: 'win', title: 'How you win', text: `First to ${goal(s)} points${opts.harbour ? ', 1 more because Harbour master is on' : ''}. ${text}`, svg: winArt(goal(s), art) }), G = {};
    let k = kit(34, 50, 27);
    const goldCards = { id: 'spend', title: 'Spending gold', text: '2 gold buy any 1 card from the bank, twice a turn at most. You can also sell cards for 1 gold, at your trading rate.', svg: draw('Two gold for a card', FELT + icon(24, 48, 30, I.gold) + icon(48, 48, 30, I.gold) + arrow([68, 48], [86, 48]) + any(106, 48, 26)) };
    // the small rules
    { const [x, y] = k.c(0, 0), h = kit(40, 40, 28), F = kit(30, 54, 26);
      G.none = { lead: 'Four small rules. Switch on as many as you like, also together with a scenario.', pics: [
        { id: 'friendly', title: 'Friendly robber', text: 'The robber can\'t go next to a town of a player who has only 2 points.', svg: draw('The robber may not go to a tile beside a new town', FELT + k.hex(0, 0, 3, 6) + k.hex(1, 0, 0, 9) + k.town(0, 0, 0, FOE) + k.ring(0, 0, '#ffe9a8', 1) + robber(x + 82, y + 4, 34) + arrow([102, 74], [44, 80]) + no(30, 78, 6)) },
        { id: 'harbour', title: 'Harbour master', text: 'A town on a harbour counts 1, a city 2. The first with 3 gets 2 points. Whoever has more later takes them. You play to 1 point more.', svg: draw('Towns on harbours count', SEA + h.hex(0, 0, 2, 5) + h.hex(1, 0, 1, 10) + h.city(0, 0, 3) + h.town(1, 0, 3) + icon(40, 86, 17, `${plate()}${I.anchor}`) + icon(88, 86, 17, `${plate()}${I.anchor}`) + word(56, 77, '2', 14) + word(104, 77, '1', 14) + plus(118, 14, '+2', 11)) },
        { id: 'events', title: 'Event cards', text: `Roll turns over one of ${D.EVENTS.length} cards instead of dice, with the same odds. Some bring an event too: an earthquake damages one road of every player.`, svg: draw('Cards with numbers instead of dice', FELT + [[34, '5', ''], [66, '8', 'Epidemic'], [98, '9', '']].map(([a, t, s], i) => `<rect x="${a - 15}" y="${22 + (i % 2 ? -4 : 4)}" width="30" height="42" rx="4" fill="${PAPER}" stroke="${INK}" stroke-width="1.400"/><text x="${a}" y="${49 + (i % 2 ? -4 : 4)}" class="ex-num${t === '8' ? ' red' : ''}" style="font-size:20px">${t}</text>`).join('') + word(66, 84, '8 + an event', 12)) },
        { id: 'two', title: 'Two players', text: 'You roll twice a turn. After each road or town of yours, a neutral colour gets one too. Tokens buy a card swap or send the robber to the desert.', svg: draw('Two players and a neutral colour', FELT + F.hex(0, 0, 2, 4) + F.hex(1, 0, 4, 8) + F.road(0, 0, 0) + F.town(0, 0, 0) + F.road(1, 0, 2, NEUTRAL) + F.town(1, 0, 2, NEUTRAL) + F.town(1, 0, 0, FOE) + seven(104, 14, 14) + icon(117, 52, 24, I.token)) },
        win('none', opts.harbour ? 'Everything else stays as in the base game.' : 'With Harbour master on it is 1 point more. Everything else stays as in the base game.', icon(100, 48, 40, I.star)),
      ], more: ['Friendly robber is off in Barbarian attack and Traders: they have no robber.', 'Two players needs exactly 2 players.'] }; }
    // Fishermen
    { const q = kit(44, 28, 29), c = D.FISH_COST, cell = (i, n, art) => `<g data-n="${n}"><rect x="${5 + (i % 3) * 42}" y="${6 + (i > 2 ? 43 : 0)}" width="38" height="40" rx="5" fill="rgba(0,0,0,.28)"/>${word(16 + (i % 3) * 42, 23 + (i > 2 ? 43 : 0), n, 14, '#a9d8ea')}${icon(31 + (i % 3) * 42, 17 + (i > 2 ? 43 : 0), 13, I.fish)}${art(24 + (i % 3) * 42, 34 + (i > 2 ? 43 : 0))}</g>`;
      G.fish = { lead: 'Towns by the water catch fish, and fish buy help.', pics: [
        { id: 'catch', title: 'Fishing', text: 'When the number of a fishing ground or of the lake is rolled, a town beside it catches 1 fish token, a city 2.', svg: draw('A town beside a fishing ground', SEA + q.hex(0, 0, 0, 5) + q.hex(1, 0, 3, 10) + `<path d="M${q.pt(0, 0, 3).map(f1).join(' ')}L${q.pt(0, 0, 2).map(f1).join(' ')}L${q.pt(1, 0, 3).map(f1).join(' ')}L${f1(q.pt(1, 0, 3)[0] - 6)} 84H${f1(q.pt(0, 0, 3)[0] + 6)}Z" fill="${look('fishery', 0) || '#8fd3e8'}" fill-opacity="${look('fishery', 0) ? '.7' : '.5'}" stroke="${look('fishery', 1) || '#dff3fb'}" stroke-width="1.500"/>` + `<circle cx="69" cy="62" r="9.500" class="ex-tok"/><text x="69" y="67" class="ex-num red" style="font-size:13px">8</text>` + icon(69, 78, 14, I.fish) + q.town(0, 0, 2) + fishTok(116, 76, 1, 12)) },
        { id: 'tokens', title: 'Fish tokens', text: 'A token shows 1, 2 or 3 fish. You can hold 7 tokens. No change is given when you pay.', svg: draw('Tokens with one, two and three fish', FELT + fishTok(24, 48, 1, 17) + fishTok(66, 48, 2, 17) + fishTok(108, 48, 3, 17)) },
        { id: 'buy', title: 'What fish buy', text: `On your turn: ${c.fishRobber} send the robber away, ${c.fishSteal} take a card from a player, ${c.fishCard} a card from the bank, ${c.fishRoad} a road, ${c.fishDev} a development card.`, svg: draw('Prices in fish', FELT + cell(0, c.fishRobber, (x, y) => robber(x, y, 24)) + cell(1, c.fishSteal, (x, y) => any(x + 6, y, 13) + `<circle cx="${x - 8}" cy="${y}" r="5" fill="${FOE}" stroke="${INK}"/>`) + cell(2, c.fishCard, (x, y) => any(x, y, 13)) + cell(3, c.fishRoad, (x, y) => kit(0, 0, 32).line([x - 16, y], [x + 16, y], ME)) + cell(4, c.fishDev, (x, y) => deck(x, y, 13))) },
        { id: 'boot', title: 'The old boot', text: 'It is in the pile too. Its owner needs 1 point more to win, and may pass it on to a player with at least as many points.', svg: draw('The boot moves to another player', FELT + `<circle cx="28" cy="50" r="17" fill="${ME}" stroke="${INK}" stroke-width="1.500"/><circle cx="104" cy="50" r="17" fill="${FOE}" stroke="${INK}" stroke-width="1.500"/>` + icon(28, 50, 24, I.boot) + arrow([50, 50], [82, 50]) + word(38, 86, '+1 to win', 11)) },
        win('fish', 'Fish give no points themselves.', icon(100, 34, 30, I.fish) + no(100, 34, 10)),
      ] }; }
    // Rivers
    { const q = kit(38, 40, 26), river = look('river', 'M-4 14Q26 34 38 40T84 54Q104 62 136 84', -60, -60) || `<path d="M-4 14Q26 34 38 40T84 54Q104 62 136 84" fill="none" stroke="#1d5777" stroke-width="13"/><path d="M-4 14Q26 34 38 40T84 54Q104 62 136 84" fill="none" stroke="#5fb0d6" stroke-width="9"/>`, x = q.pt(1, 0, 4), y = q.pt(1, 0, 5);
      const ground = FELT + q.hex(0, 0, 4) + q.hex(1, 0, 1) + q.hex(1, 1, 2) + q.hex(0, 1, 0) + q.hex(1, -1, 3) + q.hex(2, 0, 2) + river;
      G.rivers = { lead: 'Rivers cross the island, and building along them earns gold.', pics: [
        { id: 'river', title: 'Gold from the river', text: 'You get 1 gold for each road and each new town you build beside a river.', svg: draw('Roads and a town beside a river', ground + q.road(1, -1, 3) + q.road(1, 0, 0) + q.town(1, 0, 0) + icon(20, 78, 20, I.gold) + icon(40, 78, 20, I.gold) + icon(60, 78, 20, I.gold)) },
        { id: 'bridge', title: 'Bridges', cost: [C.bridge], text: `A bridge over the river gives 3 gold and counts as a road. You have ${bridges} bridges.`, svg: draw('A bridge over a river', ground + (look('bridge', x[0], x[1] + 5, y[0], y[1] - 5, ME, 30) || q.line([x[0], x[1] + 4], [y[0], y[1] - 4], ME) + `<path d="M${f1(x[0] - 6)} ${f1(x[1])}V${f1(y[1])}M${f1(x[0] + 6)} ${f1(x[1])}V${f1(y[1])}" stroke="${INK}" stroke-width="2"/>`) + [0, 1, 2].map(i => icon(18 + i * 18, 80, 18, I.gold)).join('')) },
        goldCards,
        { id: 'rich', title: 'Richest and poorest', text: 'The player with the most gold has 1 point more. Those with the least have 2 points less.', svg: draw('Most gold plus one, least gold minus two', FELT + [0, 1, 2, 3].map(i => icon(36, 72 - i * 9, 26, I.gold)).join('') + icon(94, 72, 26, I.gold) + plus(36, 20, '+1', 12) + `<circle cx="94" cy="20" r="12" fill="#c8432f" stroke="${INK}" stroke-width="1.600"/>${word(94, 24.500, '-2', 13)}`) },
        win('rivers', 'Your gold can give or cost you points until the end.', icon(100, 48, 40, I.gold)),
      ] }; }
    // Caravans
    { const q = kit(34, 48, 26), w = (a, b) => icon(a, b, 21, I.wagon);
      G.caravans = { lead: 'Caravans grow from the oasis, and everybody pays to steer them past their own towns.', pics: [
        { id: 'wagons', title: 'Caravans', text: 'Lines of wagons grow from the oasis along the paths. You may build where they stand.', svg: draw('Wagons leave the oasis', FELT + tbTile(E, q, 0, 0, -32) + q.hex(1, 0, 2, 5) + q.hex(1, -1, 0, 9) + q.hex(0, 1, 4, 10) + q.hex(2, -1, 3) + q.hex(1, 1, 1) + w(...q.mid(1, 0, 5)) + w(...q.mid(1, 0, 0)) + w(...q.mid(0, 0, 2))) },
        { id: 'bid', title: 'Who steers?', text: 'After a turn with a new town or city, everybody bids sheep and wheat. Each card is a vote for where the next wagon goes. Bids are always paid.', svg: draw('Cards are votes', FELT + `<circle cx="22" cy="28" r="9" fill="${ME}" stroke="${INK}"/><circle cx="22" cy="70" r="9" fill="${FOE}" stroke="${INK}"/>` + res(46, 28, 2, 18) + res(66, 28, 3, 18) + res(86, 28, 3, 18) + res(46, 70, 2, 18) + word(110, 33, '3', 18, GOLD) + word(110, 75, '1', 18)) },
        { id: 'beside', title: 'Towns by a caravan', text: 'A town or city with 2 wagons beside it is worth 1 point more.', svg: draw('A town between two wagons', FELT + q.hex(0, 0, 3, 4) + q.hex(1, 0, 0, 8) + q.hex(1, -1, 2) + w(...q.mid(0, 0, 0)) + w(...q.mid(1, 0, 0)) + q.town(0, 0, 1) + plus(112, 76, '+1', 12)) },
        { id: 'double', title: 'Roads by a caravan', text: 'A road with a wagon on it counts double for the longest road.', svg: draw('A road under a wagon counts two', FELT + q.hex(0, 0, 1, 6) + q.hex(1, 0, 4, 3) + q.road(0, 0, 0) + q.road(1, 0, 5) + q.road(1, 0, 0) + w(...q.mid(1, 0, 5)) + word(112, 80, 'x 2', 17, GOLD)) },
        win('caravans', 'New points come from towns with 2 wagons beside them.', icon(100, 48, 42, I.wagon)),
      ] }; }
    // Barbarian attack
    { const q = kit(40, 36, 27), b = (x, y) => icon(x, y, 17, I.barb), [cx, cy] = q.c(0, 0);
      G.attack = { lead: 'Barbarians land on the coast and stop tiles from paying, until your knights drive them off.', pics: [
        { id: 'land', title: 'They land', text: 'Every new town or city brings one barbarian to each of 3 coast tiles, by the numbers you roll.', svg: draw('Barbarians land on coast tiles', SEA + (() => { const z = kit(24, 36, 24); return [[2, 5], [3, 9], [0, 4]].map(([t, n], i) => { const [x, y] = z.c(i, 0); return z.hex(i, 0, t, n) + b(x, y - 16) + arrow([x, 88], [x, 66]); }).join(''); })()) },
        { id: 'conquer', title: 'A conquered tile', text: 'With 3 barbarians on it a tile pays nothing. A town with only conquered tiles around it counts no points until one is free again.', svg: draw('Three barbarians on a tile, the town beside it is grey', SEA + q.hex(1, 0, 0, 10) + q.hex(0, 0, '#6b6257', 5) + b(cx - 11, cy - 16) + b(cx + 11, cy - 16) + b(cx, cy + 19) + q.town(0, 0, 4, '#8b8b8b') + word(20, 84, '0', 15)) },
        { id: 'card', title: 'Cards bring knights', cost: [E.COST.dev], text: 'A development card is played the moment you buy it. Most of them put a knight on the board.', svg: draw('A card becomes a knight at the castle', FELT + deck(26, 48, 28) + arrow([46, 48], [62, 48]) + (() => { const z = kit(96, 48, 30); return tbTile(E, z, 0, 0, -33) + icon(z.pt(0, 0, 5)[0], z.pt(0, 0, 5)[1], 21, I.knight); })()) },
        { id: 'march', title: 'Knights march', text: 'At the end of your turn each of your knights moves up to 3 paths, or up to 5 if you pay 1 wheat.', svg: draw('A knight moves three paths', FELT + q.hex(0, 0, 0, 4) + q.hex(1, 0, 2, 8) + q.hex(0, 1, 3) + q.hex(-1, 1, 1) + (() => { const L = [q.mid(0, 0, 4), q.pt(0, 0, 4), q.pt(0, 0, 3), q.pt(0, 0, 2), q.mid(1, 0, 3)], d = 'M' + L.map(z => z.map(f1).join(' ')).join('L'); return `<path d="${d}" fill="none" stroke="${INK}" stroke-width="6"/><path d="${d}" fill="none" stroke="#ffe9a8" stroke-width="3" stroke-dasharray="5 3"/>` + icon(...L[0], 20, I.knight) + icon(...L[4], 22, I.knight); })()) },
        { id: 'fight', title: 'Fighting', text: 'More knights than barbarians around a tile: they become prisoners. A die then shows if knights are lost. You get 3 gold for each.', svg: draw('Two knights beat one barbarian', FELT + q.hex(0, 0, 3, 9) + b(cx, cy - 17) + icon(...q.mid(0, 0, 1), 19, I.knight) + icon(...q.mid(0, 0, 3), 19, I.knight) + arrow([72, 38], [88, 38]) + icon(108, 38, 28, I.barb) + `<path d="M98 24V54M105 24V54M112 24V54M119 24V54" stroke="#dfe4ec" stroke-width="2"/>`) },
        win('attack', '2 prisoners are 1 point. You start with a town and a city.', icon(90, 36, 25, I.barb) + icon(112, 36, 25, I.barb) + plus(101, 70, '+1', 12)),
      ], more: ['There is no robber. A 7 lets you take a card from a player.', 'Gold buys cards: 2 gold for 1 card, twice a turn at most.', 'There is no Largest Army.'] }; }
    // Traders
    { const q = kit(30, 50, 24), t = D.TRACK, L = t.mp.length - 1, dash = L2 => `<path d="M${L2.map(z => z.map(f1).join(' ')).join('L')}" fill="none" stroke="#ffe9a8" stroke-width="3" stroke-dasharray="4 3"/>`;
      const good = (x, y, k) => icon(x, y, 17, I[k]);
      G.traders = { lead: 'Your wagon carries goods between the castle, the quarries and the glassworks.', pics: [
        { id: 'wagon', title: 'Your wagon', text: `It drives at the end of your turn, with ${t.mp[1]} moves at first. A step costs 1 on a road and 2 without one. Another player's road also costs 1 gold.`, svg: draw('A wagon drives along roads', FELT + q.hex(0, 0, 0, 5) + q.hex(1, 0, 3, 8) + q.hex(2, 0, 2, 4) + q.road(0, 0, 0) + q.road(1, 0, 5) + dash([q.pt(1, 0, 0), q.pt(1, 0, 1), q.pt(2, 0, 0)]) + icon(q.pt(0, 0, 0)[0], q.pt(0, 0, 0)[1], 22, I.wagon) + word(q.pt(0, 0, 1)[0] - 2, 24, '1', 13) + word(q.pt(1, 0, 1)[0] + 1, 24, '2', 13) + arrow([98, 18], [116, 18])) },
        { id: 'load', title: 'Deliveries', text: 'The castle wants glass and marble, a quarry wants tools, the glassworks want sand. A delivery is 1 point and gold, and you load something new.', svg: draw('Castle, quarry and glassworks with the goods they want', FELT + (() => { const z = kit(23, 36, 23); return [-33, -34, -35].map((c, i) => tbTile(E, z, i * 1.08, 0, c)).join(''); })() + good(14, 78, 'glass') + good(33, 78, 'marble') + good(66, 78, 'tools') + good(109, 78, 'sand')) },
        { id: 'upgrade', title: 'A better wagon', cost: [t.cost[2]], text: `${L} levels: more moves, more gold for a delivery, and it can drive barbarians off. Levels 4 and 5 cost 1 wood more. Level 5 is 1 point.`, svg: draw('Moves and gold by level', FELT + word(66, 15, 'moves and gold', 11.5) + Array.from({ length: L }, (_, i) => `<rect x="${8 + i * 24}" y="23" width="20" height="64" rx="4" fill="#8a5a30" stroke="${INK}"/>${word(18 + i * 24, 43, t.mp[i + 1], 15)}${icon(18 + i * 24, 68, 18, I.gold)}${look('plateInk') ? word(18 + i * 24, 73, t.gold[i + 1], 13) : dark(18 + i * 24, 71.500, t.gold[i + 1], 10)}`).join('')) },
        { id: 'barbarians', title: 'Barbarians on the paths', text: 'Passing one costs 2 moves more. There is no robber: a 7 or a knight moves a barbarian. Put it on a player\'s road to take a card from them.', svg: draw('A barbarian stands on a road', FELT + q.hex(0, 0, 4, 9) + q.hex(1, 0, 1, 6) + q.hex(2, 0, 0, 10) + q.road(0, 0, 0, FOE) + q.road(1, 0, 5, FOE) + q.road(1, 0, 0, FOE) + icon(...q.mid(1, 0, 5), 24, I.barb) + any(112, 78, 17)) },
        win('traders', 'Every delivery is 1 point. You start with a town and a city.', icon(100, 34, 34, I.wagon) + plus(100, 70, '+1', 12)),
      ], more: ['1 wheat gives your wagon 2 more moves, once a turn.', 'You start with 5 gold. 2 gold buy 1 card, twice a turn at most.', 'There is no longest road. Largest Army stays.'] }; }
    const groups = D.SCENARIOS.map(s => Object.assign({ id: s, name: names[s] }, G[s])), at = Math.max(0, D.SCENARIOS.indexOf(opts.scenario));
    return { lead: 'Small extra rules and five scenarios, each with its own twist on the base game.', start: at, groups };
  }

  // ============================================================ Explorers & Pirates
  function ep(E, opts) {
    const M = E.X.mods.ep, A = M.api, C = M.costs, id = A.SCEN[opts.scenario] ? opts.scenario : 's1', S = A.SCEN[id], goals = Object.values(A.SCEN).map(q => q.goal), lo = Math.min(...goals), hi = Math.max(...goals), lim = k => M.pieces[k].limit;
    const fogged = (k, q, r) => { const [x, y] = k.c(q, r), t = safe(() => E.X.uis.ep.tiles['-3'].svg(x, y, k.U), () => ''); return t || k.hex(q, r, 'url(#xpHidden)') + word(x, y + 7, '?', 20); };
    const tile = (k, q, r, code, or) => { const t = safe(() => E.X.uis.ep.tiles[A[code]], () => null), [x, y] = k.c(q, r); return (t && t.fill ? k.hex(q, r, t.fill) : '') + (t && t.svg ? t.svg(x, y, k.U) : '') || k.hex(q, r, or); };
    const vessel = (x, y, w) => at(x, y, look('ship', ME, w)) || put(x, y, w, boat(ME)), cargo = (x, y, w, what) => at(x, y + w * .14, look('hull', ME, w * 1.05, [what])) || put(x, y, w, boat(ME)) + icon(x + w * .02, y - w * .1, w * .5, I[what]);
    const port = (k, q, r, i) => { const [x, y] = k.pt(q, r, i); return k.city(q, r, i) + icon(x, y + k.U * .1, k.U * .42, `${plate()}${I.anchor}`); };
    let k = kit(40, 60, 28); const pics = [], sea2 = kit(16, 50, 22);
    pics.push({ id: 'port', title: 'Port towns', cost: [C.port], text: `A coast town grows into a port town: 2 points, and still 1 card per tile. Ships start there. You have ${lim('port')}.`, svg: draw('A port town on the coast', SEA + k.hex(0, 0, 0, 6) + k.hex(1, 0, 3, 9) + port(k, 0, 0, 1) + vessel(65, 23, 27) + plus(118, 16, '2', 11)) });
    pics.push({ id: 'ship', title: 'Ships', cost: [C.ship], text: `Every ship sails up to 4 steps each turn. 1 sheep gives it 2 more. You have ${lim('ship')} ships.`, svg: draw('A ship sails four steps', SEA + sea2.hex(0, 0, 2, 4) + (() => { const L = [sea2.pt(0, 0, 1), sea2.pt(1, 0, 0), sea2.pt(1, 0, 1), sea2.pt(2, 0, 0), sea2.pt(2, 0, 1)]; return `<path d="M${L.map(z => z.map(f1).join(' ')).join('L')}" fill="none" stroke="#ffe9a8" stroke-width="2.600" stroke-dasharray="4 3"/>` + L.slice(1).map((z, i) => word(z[0], z[1] + (i % 2 ? 17 : -5), i + 1, 13)).join('') + port(sea2, 0, 0, 1) + vessel(L[4][0] + 9, L[4][1] - 7, 24) + vessel((L[0][0] + L[1][0]) / 2, (L[0][1] + L[1][1]) / 2, 22); })()) });
    const x = kit(30, 48, 26);
    pics.push({ id: 'explore', title: 'Exploring', text: 'The sea to the west and east is hidden. A ship that reaches a hidden tile turns it over and stops. Land gives you its card, anything else 2 gold.', svg: draw('A ship beside hidden tiles', SEA + fogged(x, 2, 0) + fogged(x, 2, -1) + fogged(x, 1, 1) + x.hex(3, -1, 4) + x.ship(1, 0, 5) + arrow([44, 38], [58, 38]) + res(16, 70, 4, 18) + word(34, 76, 'or', 11) + icon(52, 72, 17, I.gold) + icon(64, 72, 17, I.gold)) });
    const y = kit(104, 50, 27);
    pics.push({ id: 'settler', title: 'Settlers', cost: [C.settler], text: 'A ship carries a settler to any free coast corner and founds a town there. That uses up the ship. This is the only way to new land.', svg: draw('A settler on a ship becomes a town', SEA + y.hex(0, 0, 3, 10) + y.hex(0, 1, 1) + cargo(28, 52, 44, 'settler') + arrow([50, 40], [70, 40]) + y.town(0, 0, 5)) });
    pics.push({ id: 'gold', title: 'Gold', text: 'If a roll brings you no card, you get 1 gold. 2 gold buy any 1 card, twice a turn at most.', svg: draw('Two gold for a card', FELT + icon(24, 48, 30, I.gold) + icon(48, 48, 30, I.gold) + arrow([68, 48], [86, 48]) + any(106, 48, 26)) });
    const win = where => ({ id: 'win', title: 'How you win', text: `First to ${S.goal} points on this map (${lo} to ${hi}, depending on the map).${where}`, svg: winArt(S.goal, (look('town', 92, 32, ME, 34) || `<path d="${Art().houseD(92, 32, 10)}" fill="${ME}" class="ex-b"/>`) + word(116, 37, '1', 16) + (look('city', 92, 66, ME, 32) || `<path d="${Art().cityD(92, 66, 12)}" fill="${ME}" class="ex-b"/>`) + icon(92, 69, 12, `${plate()}${I.anchor}`) + word(116, 71, '2', 16)) });
    pics.push(win(' A town is 1 point, a port town 2.'));
    // the missions of the bigger maps
    const N = { s1: 'First crossing', s2: 'Pirate hideouts', s3: 'Hideouts and fish', s4: 'Fish and spice', s5: 'Everything' }, z = kit(66, 50, 27), [px, py] = z.c(0, 0), h = kit(46, 50, 30), top = Math.max(...Object.values(A.TRACK).map(q => Math.max(...q)));
    const dots = (row, col, at) => { const L = A.TRACK[row]; return L.map((v, i) => { const pt = i && v > L[i - 1], cx = 29 + i * 12.8; return `<circle cx="${f1(cx)}" cy="${at}" r="${pt ? 5.4 : 2.8}" fill="${i <= col ? GOLD : '#4a5268'}" stroke="${INK}"/>`; }).join('') + icon(12, at, 17, I[row]); };
    const guild = kit(100, 48, 28), ms = [
      { id: 'pirate', title: 'The pirate', text: 'On a 7 you put your pirate on a sea tile and rob a ship beside it. Others pay 1 gold to sail past, or roll a 6 to chase it off.', svg: draw('A pirate beside a ship', SEA + z.hex(-1, 0, 2, 5) + pirate(px, py, 27) + z.ship(0, 0, 1, FOE, 1) + seven(100, 80, 14)) },
      { id: 'lair', title: 'Pirate hideouts', cost: [C.crew], costNames: ['crew'], text: 'Bring crews beside a hideout. With 3 there it falls at the end of the turn. All who helped get 2 gold, and the gold field pays from then on.', svg: draw('Three crews around a hideout', SEA + tile(h, 0, 0, 'FIELD', 'url(#xpGold)') + icon(46, 50, 30, I.lair) + [1, 2, 4].map(i => { const m = h.pt(0, 0, i); return icon(m[0], m[1] - 3, 21, I.crew); }).join('') + icon(104, 46, 20, I.gold) + icon(118, 46, 20, I.gold)) },
      { id: 'fish', title: 'Fish', text: 'Once a turn you cast nets: a die shows which fishing ground gets fish. Take them aboard and deliver them at the island in the middle.', svg: draw('A ship brings fish to the island in the middle', SEA + tile(guild, 0, 0, 'GUILD', '#e3c98d') + cargo(26, 54, 42, 'fish') + arrow([50, 44], [70, 44])) },
      { id: 'spice', title: 'Spice', text: 'Leave a crew at a village and you get a sack of spice to deliver the same way. The village also helps you from then on, with more steps for your ships for example.', svg: draw('A crew at a village gets spice', SEA + (() => { const v = kit(40, 48, 29), m = v.pt(0, 0, 1); return tile(v, 0, 0, 'VILLAGE', '#b9683a') + icon(m[0], m[1] - 2, 22, I.crew) + arrow([76, 48], [90, 48]) + icon(110, 47, 32, I.spice); })()) },
      { id: 'row', title: 'Mission points', text: `Each delivery or fight moves you up that mission's row. Big dots are points, up to ${top} points a row. Whoever is furthest gets 1 more.`, svg: draw('Three rows of dots', FELT + dots('lair', 4, 20) + dots('fish', 2, 48) + dots('spice', 1, 76)) },
      win(S.missions.length ? ' Missions give points here, next to towns and port towns.' : ' On the other maps missions give points too.'),
    ];
    const has = S.missions.map(q => ({ lair: 'hideouts', fish: 'fish', spice: 'spice' }[q]));
    return { lead: 'You start on one known island and sail out to find the rest of the map.', start: 0, groups: [
      { id: 'basics', name: 'The basics', lead: `The map ${N[id]} is picked.`, pics, more: ['Every turn: roll, trade and build, then sail with all your ships.', `The bank trades 3 equal cards for 1. There are no harbours, cities, development cards or longest road.`, 'A 7 still halves hands of more than 7 cards.'] },
      { id: 'missions', name: 'Missions', lead: has.length ? `${N[id]} has the pirate, and: ${has.join(', ')}.` : `${N[id]} has none of these. The other four maps have the pirate and one to three missions.`, pics: ms },
    ] };
  }

  // ============================================================ put together
  const LEAD = { sea: 'Catan over the water: you build ships, settle new islands and watch out for a pirate.', ck: 'Cities now earn commodities for improvements, and everybody\'s knights must hold off the barbarians.', mix: 'Both games at once: ships and islands, and the barbarians sail for all of them.' };
  /** Everything the sheet says, as data. keys: the expansions of that game; null when there is nothing to explain. */
  function page(E, keys, optsOf) {
    const get = k => (optsOf && optsOf(k)) || {}, key = keys.slice().sort((a, b) => ['sea', 'ck', 'tb', 'ep'].indexOf(a) - ['sea', 'ck', 'tb', 'ep'].indexOf(b)).join('+');
    if (key === 'sea' || key === 'ck') { const g = (key === 'sea' ? sea : ck)(E, get(key), [key]); return { lead: LEAD[key], start: 0, groups: [g] }; }
    if (key === 'tb') return tb(E, get('tb'));
    if (key === 'ep') return ep(E, get('ep'));
    if (key === 'sea+ck') { const m = mix(E, get), o = E.X.mods.sea.tools.scenariosWith({ ck: 1 }).includes(get('sea').scenario) ? get('sea') : { scenario: 'shores' }; return { lead: LEAD.mix, start: 0, groups: [m, sea(E, o, ['sea', 'ck'], m.n), ck(E, get('ck'), ['sea', 'ck'], m.n)] }; }
    return null;
  }
  const costHTML = (c, name) => `<span class="ex-c" role="img" aria-label="${name ? name + ': ' : ''}${costText(c)}">${name ? `<i>${name}</i>` : ''}${c.map((n, r) => `<svg viewBox="0 0 20 20">${Art().RES_ICON[r]}</svg>`.repeat(n)).join('')}</span>`;
  function html(E, keys, optsOf) {
    const q = page(E, keys, optsOf); if (!q) return '';
    const defs = Art().patterns(Art().XDEFS + ['tb', 'ep'].map(k => (keys.includes(k) && E.X.uis[k] && E.X.uis[k].defs) || '').join(''));
    const row = p => `<li class="ex-r" data-ex="${p.id}">${p.svg}<div><b>${p.title}</b><p>${p.text}</p>${p.cost ? `<div class="ex-cs">${p.cost.map((c, i) => costHTML(c, p.costNames ? p.costNames[i] : 'cost')).join('')}</div>` : ''}</div></li>`;
    const part = (g, i) => `<section class="ex-g" data-exg="${g.id}"${i === q.start ? '' : ' hidden'}>${g.lead ? `<p class="ex-gl">${g.lead}</p>` : ''}<ul class="ex-l">${g.pics.map(row).join('')}</ul>${g.more ? `<div class="ex-more"><b>Also different</b><ul>${g.more.map(t => `<li>${t.replace(/&(?!amp;)/g, '&amp;')}</li>`).join('')}</ul></div>` : ''}</section>`;
    const tabs = q.groups.length > 1 ? `<div class="ex-t" role="group" aria-label="Parts">${q.groups.map((g, i) => `<button type="button" data-extab="${g.id}" aria-pressed="${i === q.start}">${g.name.replace(/&(?!amp;)/g, '&amp;')}</button>`).join('')}</div>` : '';
    const body = `<svg class="ex-defs" width="0" height="0" aria-hidden="true">${defs}</svg><p class="ex-lead">${q.lead}</p>${tabs}${q.groups.map(part).join('')}`;
    // the board behind the sheet has tile prints under the same ids: these get names of their own
    const ids = [...new Set([...defs.matchAll(/\bid="([^"]+)"/g)].map(m => m[1]))], own = new RegExp(`(\\bid="|url\\(#|href="#)(${ids.join('|')})(?=["')])`, 'g');
    return `<div class="ex">${body.replace(own, '$1ex-$2')}</div>`;
  }
  if (root.document) root.document.addEventListener('click', e => { // the parts of one game
    const b = e.target.closest && e.target.closest('[data-extab]'), box = b && b.closest('.ex'); if (!box) return;
    box.querySelectorAll('[data-extab]').forEach(q => q.setAttribute('aria-pressed', q === b)); box.querySelectorAll('[data-exg]').forEach(q => { q.hidden = q.dataset.exg !== b.dataset.extab; });
  });
  const api = { page, html, costText };
  if (typeof module !== 'undefined' && module.exports) module.exports = api; else root.CatanExplain = api;
})(typeof window !== 'undefined' ? window : globalThis);
