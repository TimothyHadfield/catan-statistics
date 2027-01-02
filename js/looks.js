// The look of the board and cards, picked in Settings ("Theme"): Classic (js/board-art.js as it is), Clear colors, Realistic, and the drawn themes of js/themes.js.
// Only what this device draws: kept in localStorage catan.settings.look, never sent to other players, no rule or
// name depends on it. Loaded by Online play and the In-person page right after board-art.js, whose lists it changes
// in place; Classic puts the very same strings back. Listeners (on) draw again after a change.
// Realistic: pictures in art/real/ (made in Blender), fetched only once it is picked. Every drawing asks art(what, ...): it
// gives the picture, or '' while another look is on or the file is not here yet, and the caller then draws as always.
(function (root) {
  'use strict';
  const ART = root.CatanArt, doc = typeof document !== 'undefined' ? document : null;
  const DREW = root.CatanThemes || [], drawn = () => DREW.find(T => T.id === now); // the themes drawn in code: js/themes.js
  const LIST = [['classic', 'Classic'], ['clear', 'Clear colors'], ['real', 'Realistic']].concat(DREW.map(T => [T.id, T.name])), known = id => (LIST.some(l => l[0] === id) ? id : 'classic');
  const BASE = { col: ART.RES_COL.slice(), icon: ART.RES_ICON.slice(), defs: ART.DEFS, xdefs: ART.XDEFS };
  // ---- Clear colors: the same drawings in colours that stay apart for every kind of colour blindness. Measured
  // (tests/looks.test.js): the two most alike tiles differ 11 or more (OKLab x 100; Classic: 2.5, sheep and wheat).
  const CLEAR = {
    '#3f7d3a': '#05381d', '#2c5f2a': '#2c6a41', // wood: very dark green, lighter pines
    '#b55a3c': '#c65b4c', '#8c3e27': '#8a3527', '#7d3522': '#7d2c20', // brick: red
    '#8fbf5a': '#96f081', '#6f9f42': '#5fb04d', // sheep: light green
    '#e2b845': '#d9ab06', '#b78b26': '#8f6d00', // wheat: strong yellow
    '#8a929b': '#8690a3', '#6c737c': '#59637a', // ore: blue grey
    '#dcc48e': '#f6f2e3', '#c4a76b': '#d6c8a2', // desert: nearly white
    '#4f93b8': '#1c78ae', '#2f6d92': '#0b5485', // sea: deep blue
    '#c9972b': '#7f4905', '#a87817': '#5f3400', // gold: dark bronze with bright coins
  };
  // ---- Realistic
  const DIR = 'art/real/', KIND = ['wood', 'brick', 'sheep', 'wheat', 'ore', 'desert'], CARD = ['#2f5a2a', '#a04a2e', '#6fae48', '#d9a52f', '#77849a'];
  const BASIC = ['sea', 'table', 'res', 'table-bits', 'dice'].concat(KIND.map(k => k + '0')); // what every screen needs: the look starts once these are in
  const files = {}; let waiting = 0; // name -> true: here, false: on its way, null: failed (asked again when Realistic is picked again)
  function need(name) {
    if (files[name] !== undefined || !doc) return files[name] === true;
    files[name] = false; waiting++;
    const atlas = name === 'atlas', el = atlas ? doc.createElement('script') : new root.Image();
    const end = ok => { files[name] = ok ? true : null; if (ok && !atlas) keep.push(el); if (--waiting === 0 && now === 'real') { use(now); tell(); } };
    el.onload = () => end(true); el.onerror = () => end(false); el.src = DIR + (atlas ? 'atlas.js' : name + '.webp'); if (atlas) doc.head.append(el);
    return false;
  }
  const keep = []; // held, so a redrawn piece is there at once
  const ready = () => now === 'real' && ['atlas'].concat(BASIC).map(need).every(Boolean);
  // one picture out of a sheet, its foot at x, y; k = size, 1 = true to a tile of radius U
  function spr(sheet, name, x, y, U, k) {
    const q = (root.REAL_ATLAS[sheet] || {})[name]; if (!q || !need(sheet)) return '';
    const [sx, sy, w, h, ax, ay, ppu] = q, [W, H] = root.REAL_ATLAS[sheet].size, s = U / ppu * k, f = n => n.toFixed(2);
    return `<svg class="rl" x="${f(x - ax * s)}" y="${f(y - ay * s)}" width="${f(w * s)}" height="${f(h * s)}" viewBox="${sx} ${sy} ${w} ${h}"><image href="${DIR}${sheet}.webp" width="${W}" height="${H}"/></svg>`;
  }
  const colour = c => { const q = root.CatanEngine.COLORS.find(z => z.hex === c || z.id === c); return q ? q.id : 'white'; };
  const fit = (sheet, name) => { const [x, y, w, h] = root.REAL_ATLAS[sheet][name], [W, H] = root.REAL_ATLAS[sheet].size, s = 20 / Math.max(w, h), f = n => n.toFixed(2); return `<svg class="rl" x="${f(10 - w * s / 2)}" y="${f(10 - h * s / 2)}" width="${f(w * s)}" height="${f(h * s)}" viewBox="${x} ${y} ${w} ${h}"><image href="${DIR}${sheet}.webp" width="${W}" height="${H}"/></svg>`; }; // as an icon, 20 x 20
  const SEA = 136, WOOD = 120; // sizes of the water and wood prints, in the board's units (a tile's radius is 40)
  const realDefs = () => BASE.defs.replace(/<pattern id="pt(\d)"[^]*?<\/pattern>/g, (_, k) => `<pattern id="pt${k}" width="1" height="1" patternContentUnits="objectBoundingBox"><image href="${DIR}${KIND[k]}0.webp" x="-.0774" y="-.1" width="1.1547" height="1.2" preserveAspectRatio="none"/></pattern>`)
    .replace(/<radialGradient id="seaG"[^]*?<\/radialGradient>/, `<pattern id="seaG" width="${SEA}" height="${SEA}" patternUnits="userSpaceOnUse"><image href="${DIR}sea.webp" width="${SEA}" height="${SEA}"/></pattern>`)
    .replace(/<pattern id="waves"[^]*?<\/pattern>/, '<radialGradient id="waves" r="55%"><stop offset=".62" stop-color="#06202f" stop-opacity="0"/><stop offset="1" stop-color="#041824" stop-opacity=".62"/></radialGradient>')
    + `<radialGradient id="rParch"><stop offset="0" stop-color="#fbf1d8"/><stop offset="1" stop-color="#dcc79b"/></radialGradient>
  <pattern id="rWood" width="${WOOD}" height="${WOOD}" patternUnits="userSpaceOnUse" patternTransform="rotate(8)"><image href="${DIR}table.webp" width="${WOOD}" height="${WOOD}"/><rect width="${WOOD}" height="${WOOD}" fill="#c08a4a" opacity=".28"/></pattern>`;
  const SHORE = [[40, '#2f86a0', .16], [31, '#3a9cae', .22], [23, '#4fb4bb', .3], [16, '#7accc6', .42], [10.5, '#eef7ee', .55], [8, '#d8c190', 1]];
  const A = { // x, y = the spot on the board, U = a tile's radius there; col = a player's colour (id or hex)
    // shallow water, foam and a beach round the land (tiles = their outlines), then the wooden tray round the sea
    shore: tiles => SHORE.map(([w, c, o]) => `<g fill="none" stroke="${c}" stroke-width="${w}" stroke-linejoin="round" opacity="${o}">${tiles.map(p => `<polygon points="${p}"/>`).join('')}</g>`).join(''),
    tray: pts => [['#000', 20, .35], ['#1b0f07', 13, 1], ['url(#rWood)', 10.5, 1], ['#e6b980', 1, .35]].map(([c, w, o]) => `<polygon points="${pts}" fill="none" stroke="${c}" stroke-width="${w}" stroke-opacity="${o}" stroke-linejoin="round"/>`).join(''),
    tile: (r, x, y, U, flat, n) => { const k = typeof r === 'string' ? r + 0 : KIND[r < 0 ? 5 : r] + n % 2, f = k + (flat ? '_flat' : ''); return need(f) ? `<image class="rl" href="${DIR}${f}.webp" x="${(x - U).toFixed(1)}" y="${(y - 1.2 * U).toFixed(1)}" width="${2 * U}" height="${(2.4 * U).toFixed(1)}"/>` : ''; },
    pier: (x, y, tx, ty, U) => { const L = Math.hypot(tx - x, ty - y); return `<g transform="translate(${x},${y}) rotate(${Math.atan2(ty - y, tx - x) * 180 / Math.PI})">${spr('table-bits', 'pier', L * .5, 0, U, L / U)}</g>`; },
    port: (r, x, y, U) => `<circle cx="${x + 1}" cy="${y + 1.6}" r="${.41 * U}" fill="#000" opacity=".35"/><circle cx="${x}" cy="${y}" r="${.4 * U}" class="ptok" style="fill:url(#rParch)"/>${r >= 0 ? spr('res', 'res' + r, x, y, U, .29) : ''}<text x="${x}" y="${y + (r >= 0 ? .29 : .13) * U}" class="ptxt${r >= 0 ? ' s' : ''}">${r >= 0 ? '2:1' : '3:1'}</text>`,
    token: (n, x, y, U, k) => { const pp = 6 - Math.abs(7 - n); // the empty ring is what flashes when the number is rolled
      return `${spr('table-bits', 'token', x, y, U, 1.02 * k)}<circle cx="${x}" cy="${y}" r="${.4 * k * U}" class="tokc"/><text x="${x}" y="${y + .115 * k * U}" class="tokn">${n}</text><g class="pips">${Array.from({ length: pp }, (_, i) => `<circle cx="${x + (i - (pp - 1) / 2) * .108 * k * U}" cy="${y + .25 * k * U}" r="${.0367 * k * U}"/>`).join('')}</g>`; },
    road: (ax, ay, bx, by, col, U, flat) => spr('p-' + colour(col) + (flat ? '-flat' : ''), 'road' + ((Math.round(Math.atan2(ay - by, bx - ax) * 6 / Math.PI) * 30 % 180) + 180) % 180, (ax + bx) / 2, (ay + by) / 2, U, 1),
    town: (x, y, col, U) => spr('p-' + colour(col), 'town', x, y + .14 * U, U, .92),
    city: (x, y, col, U) => spr('p-' + colour(col), 'city', x, y + .14 * U, U, .88),
    robber: U => spr('table-bits', 'robber', -.1 * U, .31 * U, U, .7), // round his own middle, like the next two
    ship: (col, U) => spr('sea-' + colour(col), 'ship', 0, .26 * U, U, .74), // low in the water, so a port beside it can be read
    pirate: U => spr('sea-bits', 'pirate', 0, .3 * U, U, .8),
    knight: (x, y, col, U, on) => spr('ck-' + colour(col), on ? 'knight' : 'knightoff', x, y + .18 * U, U, .82),
    wall: (x, y, U) => spr('ck-bits', 'wall', x, y + .36 * U, U, .82),
    metro: (k, x, y, U) => spr('ck-bits', 'metro' + [2, 0, 1][k], x + .02 * U, y + .3 * U, U, .74), // k = the game's track: science, trade, politics; painted gold (trade), blue (politics), green (science)
    barb: () => spr('ck-bits', 'barb', 12, 21.6, 20, 1), // in a 24 x 24 picture
  };
  const recolour = s => s.replace(/#[0-9a-f]{6}/g, h => CLEAR[h] || h);

  let now = 'classic';
  const subs = [], DRAWN = []; // DRAWN: the five cards as plain drawings, for where a picture file can't be shown
  function use(id) {
    now = known(id); const f = now === 'clear' ? recolour : s => s, real = ready(), T = drawn();
    BASE.col.forEach((c, r) => { ART.RES_COL[r] = real ? CARD[r] : T ? T.col[r] : f(c); });
    BASE.icon.forEach((c, r) => { DRAWN[r] = T ? T.icon[r] : f(c); ART.RES_ICON[r] = real ? fit('res', 'res' + r) : DRAWN[r]; });
    ART.DEFS = real ? realDefs() : T ? T.defs : f(BASE.defs); ART.XDEFS = T ? T.xdefs : f(BASE.xdefs);
    if (doc) { if (now === 'classic') delete doc.documentElement.dataset.look; else doc.documentElement.dataset.look = now;
      const st = doc.documentElement.style || { setProperty() {}, removeProperty() {} }, C = T ? T.card : []; ['--card1', '--card2', '--card3'].forEach((v, i) => (T ? st.setProperty(v, C[i]) : st.removeProperty(v))); // the development cards of a drawn theme (css/looks.css)
      if (T) st.setProperty('--sign', `url("data:image/svg+xml,${encodeURIComponent(`<svg xmlns="http://www.w3.org/2000/svg" viewBox="-15 -15 30 30"><path d="${C[3]}" fill="${C[2]}" fill-rule="evenodd" opacity=".3"/></svg>`)}")`); else st.removeProperty('--sign'); }
  }
  const tell = () => subs.forEach(f => f(now));
  function set(id) { if (known(id) === now) return; Object.keys(files).forEach(k => { if (files[k] === null) delete files[k]; }); use(id); tell(); }
  const saved = () => { try { return known(JSON.parse(root.localStorage.getItem('catan.settings') || '{}').look); } catch (e) { return 'classic'; } };
  if (doc) { use(saved()); root.addEventListener('storage', e => { if (e.key === 'catan.settings' || e.key === null) set(saved()); }); } // In-person sits in its own frame
  const art = (what, ...a) => { const T = drawn(); return T ? (T.art[what] ? T.art[what](...a) : '') : ready() && A[what] ? A[what](...a) : ''; }; // '' = draw it as in Classic
  const title = s => (drawn() ? drawn().title(s) : s); // what a tapped thing is called: "Crystal (ore) tile, 8"
  // a small picture of a theme for the list to pick from: three tiles, a road and a town on its sea
  const sample = id => {
    const T = DREW.find(t => t.id === id), D = (T ? T.defs : id === 'clear' ? recolour(BASE.defs) : BASE.defs), k = 24, h = k * .866, P = [[-h, -k / 2, 0], [h, -k / 2, 1], [0, k, 4]], red = '#d64541', n = `lk-${id}-`;
    const hex = (x, y) => [0, 1, 2, 3, 4, 5].map(i => `${(x + k * Math.sin(Math.PI / 3 * i)).toFixed(1)},${(y - k * Math.cos(Math.PI / 3 * i)).toFixed(1)}`).join(' ');
    const use = D.match(/<(pattern|radialGradient) id="(pt[014]|seaG|waves)"[^]*?<\/\1>/g).join('').replace(/id="/g, `id="${n}`), fill = (a, f) => `<${a} fill="url(#${n}${f})"/>`, sea = 'rect x="-70" y="-44" width="140" height="88"';
    const tiles = id === 'real' ? `<image href="${DIR}sea.webp" x="-70" y="-70" width="140" height="140"/>` + P.map(([x, y, r]) => `<image href="${DIR}${KIND[r]}0.webp" x="${(x - k).toFixed(1)}" y="${(y - 1.2 * k).toFixed(1)}" width="${2 * k}" height="${2.4 * k}"/>`).join('')
      : `<defs>${use}</defs>${fill(sea, 'seaG')}${fill(sea, 'waves')}` + P.map(([x, y, r]) => `<polygon points="${hex(x, y)}" fill="url(#${n}pt${r})" stroke="${T ? '#fff' : '#f3e6c4'}" stroke-width="1.6"/>`).join('');
    const U = 32, by = k, bits = T ? T.art.road(0, 0, h, by / 2, red, U) + T.art.road(0, 0, 0, -by, red, U) + T.art.city(0, 0, red, U) : `<g stroke="#1b1b1b" stroke-width="6" stroke-linecap="round"><path d="M9 5L${h - 3} ${by / 2 - 2}M0-11V${4 - by}"/><path d="M9 5L${h - 3} ${by / 2 - 2}M0-11V${4 - by}" stroke="${red}" stroke-width="4"/></g><path d="${ART.houseD(0, 0, 10)}" fill="${red}" stroke="#1b1b1b" stroke-width="1.4"/>`;
    return `<svg viewBox="-46 -38 92 76" preserveAspectRatio="xMidYMid slice" aria-hidden="true">${tiles}${bits}</svg>`;
  };
  root.CatanLooks = { LIST, CLEAR, DRAWN, sample, get: () => now, real: ready, art, title, set, on: f => { subs.push(f); return () => { const i = subs.indexOf(f); if (i >= 0) subs.splice(i, 1); }; } };
})(typeof window !== 'undefined' ? window : globalThis);
