// The themes drawn in code: Far Stars (Deep Sea and Candy are meant to follow). Loaded before js/looks.js, which puts the
// picked one on the board and the cards. Our own drawings only; the rules, the log and other players' screens never change.
// A new theme = one more entry in LIST (colours, grounds, icons, pieces, names) and its few colours in css/looks.css.
// Order of everything: wood, brick, sheep, wheat, ore (then the desert). Whatever `art` leaves out is drawn as in Classic.
(function (root) {
  'use strict';
  const hexOf = c => { const q = root.CatanEngine && root.CatanEngine.COLORS.find(z => z.id === c); return q ? q.hex : c; }; // In-person names a colour, Online gives it
  // A piece: a pale rim, so it stands out from any tile and from the dark sea, then the shapes in the player's colour
  const piece = (x, y, k, col, shapes, over) => `<g transform="translate(${x},${y}) scale(${k})"><g fill="none" stroke="#eef4ff" stroke-width="4" stroke-linejoin="round">${shapes.map(d => `<path d="${d}"/>`).join('')}</g><g stroke="#0b0f26" stroke-width="1.7" stroke-linejoin="round" fill="${hexOf(col)}">${shapes.map(d => `<path d="${d}"/>`).join('')}</g>${over}</g>`;

  // ---- Far Stars (names, colours: Tim's yes 2026-12-31)
  const INK = '#120d2b', line = `stroke="${INK}" stroke-width="1.1" stroke-linejoin="round"`;
  const stars = {
    id: 'stars', name: 'Far Stars',
    col: ['#25697b', '#b2240e', '#a9d8f5', '#f2b632', '#9733e1', '#92a1a1'], sea: ['#151d45', '#0d1330'], gold: '#c47400', hidden: ['#39416b', '#4b5586'],
    icon: [
      `<g ${line}><path d="M9.4 18.7C4 17.6 1.3 13 1.8 7.6 6.6 9.3 9.4 13.5 9.4 18.7z" fill="#3fc07a"/><path d="M10.6 18.7C16 17.6 18.7 13 18.2 7.6 13.4 9.3 10.6 13.5 10.6 18.7z" fill="#3fc07a"/><path d="M10 18.9C6.4 14 6.6 6.4 10 1.2 13.4 6.4 13.6 14 10 18.9z" fill="#8df2a6"/></g><path d="M10 6v9.5" stroke="#2a8f5c" stroke-width="1.2" stroke-linecap="round"/>`,
      `<path d="M5.2 2h9.6L18 5.2v9.6L14.8 18H5.2L2 14.8V5.2z" fill="#ffa888" ${line}/><path d="M2.4 11H17.6M10 2.4V11" stroke="#a13a20" stroke-width="1.3"/><g fill="${INK}"><circle cx="5.6" cy="5.8" r="1.1"/><circle cx="14.4" cy="5.8" r="1.1"/><circle cx="5.6" cy="14.5" r="1.1"/><circle cx="14.4" cy="14.5" r="1.1"/></g>`,
      '<g fill="#6dbdf2" stroke="#123f70" stroke-width="1.5"><circle cx="8" cy="11.8" r="6.4"/><circle cx="15.4" cy="4.8" r="3.3"/><circle cx="16.8" cy="13.6" r="1.9"/></g><path d="M4.4 11.6a3.8 3.8 0 0 1 3.4-3.6M14 4.6a1.5 1.5 0 0 1 1.2-1.3" fill="none" stroke="#fff" stroke-width="1.7" stroke-linecap="round"/>',
      `<path d="M4 4.6V15.6C4 18.8 16 18.8 16 15.6V4.6z" fill="#8a4513" ${line}/><path d="M4 8.2C4 10.8 16 10.8 16 8.2V13C16 15.6 4 15.6 4 13z" fill="#fff3d0"/><ellipse cx="10" cy="4.6" rx="6" ry="2.5" fill="#ffe3a0" ${line}/><path d="M8 4.5h3.6" stroke="#8a4513" stroke-width="1.3" stroke-linecap="round"/>`,
      `<g ${line}><path d="M7 18.3L1.6 12l2.9-4.2L8 10.4z" fill="#f2dcff"/><path d="M13 18.3L18.4 13l-2.6-4L12 11z" fill="#c78bff"/><path d="M10 1.2L14 6.2 13 18.4H7L6 6.2z" fill="#e3bdff"/></g><path d="M10 1.9L13.4 6.3 12.5 17.8H10z" fill="#b56cf5"/>`,
    ],
    // what lies under the pictures, in a box of 70 x 80 (a tile with a corner on top)
    ground: [
      '<path d="M0 22q9-6 18 0t18 0 18 0 18 0M0 36q9-6 18 0t18 0 18 0 18 0M0 50q9-6 18 0t18 0 18 0 18 0M0 76q9-6 18 0t18 0 18 0 18 0" fill="none" stroke="#1b5263" stroke-width="2.2"/><g fill="#4ba3b0"><circle cx="58" cy="30" r="1.6"/><circle cx="62" cy="48" r="1.1"/><circle cx="8" cy="28" r="1.3"/><circle cx="52" cy="22" r="1"/></g>',
      '<path d="M0 28h70M0 52h70M23 0v28M47 0v28M12 28v24M58 28v24M35 52v28" stroke="#7c1607" stroke-width="2"/><path d="M0 29.6h70M0 53.6h70" stroke="#d6533a" stroke-width=".9"/><g fill="#e57a61"><circle cx="16" cy="32" r="1"/><circle cx="54" cy="32" r="1"/><circle cx="16" cy="48" r="1"/><circle cx="54" cy="48" r="1"/><circle cx="62" cy="32" r="1"/><circle cx="62" cy="48" r="1"/><circle cx="8" cy="32" r="1"/><circle cx="8" cy="48" r="1"/></g>',
      '<path d="M-4 34q14-10 26-3t24-2 28-3M-4 52q12-7 24-1t26-1 28-4" fill="none" stroke="#cdeafb" stroke-width="5"/><g fill="none" stroke="#78b7e0" stroke-width="1.2"><circle cx="59" cy="33" r="2.6"/><circle cx="63" cy="43" r="1.5"/><circle cx="9" cy="30" r="2"/><circle cx="57" cy="50" r="1.6"/></g>',
      '<path d="M0 27h70M0 53h70M14 27v26M56 27v26M26 0v27M44 0v27M35 53v27" stroke="#cb8c12" stroke-width="1.8"/><path d="M58 34h8M58 38h8M4 34h7M4 46h7M58 46h8" stroke="#cb8c12" stroke-width="1.5"/>',
      '<path d="M0 20L18 30 8 52-4 46zM70 18L54 30 62 54 74 46zM18 30L8 52 26 80H0V60z" fill="#7d24c0"/><path d="M18 30L0 20 14 8zM54 30L70 18 54 6zM62 54L46 80H70V58z" fill="#ab55ee"/>',
      '<g fill="#77878b"><ellipse cx="33" cy="14" rx="9" ry="6.4"/><ellipse cx="17" cy="35" rx="6" ry="4.6"/><ellipse cx="53" cy="33" rx="7.4" ry="5.6"/><ellipse cx="24" cy="58" rx="8" ry="5.8"/><ellipse cx="46" cy="64" rx="6" ry="4.4"/><circle cx="38" cy="45" r="3"/></g><g fill="#a9b7b6"><ellipse cx="34" cy="15.6" rx="7.4" ry="4.6"/><ellipse cx="17.8" cy="36.2" rx="4.8" ry="3.2"/><ellipse cx="54" cy="34.4" rx="6" ry="4"/><ellipse cx="25" cy="59.4" rx="6.6" ry="4.2"/><ellipse cx="46.8" cy="65" rx="4.8" ry="3"/></g>',
    ],
    // the sky between the tiles, repeated
    sky: [110, '<g fill="#fff"><circle cx="9" cy="14" r=".9"/><circle cx="38" cy="6" r=".6" opacity=".7"/><circle cx="71" cy="20" r="1.1"/><circle cx="98" cy="39" r=".7" opacity=".8"/><circle cx="22" cy="47" r=".6" opacity=".7"/><circle cx="55" cy="58" r=".8"/><circle cx="84" cy="74" r=".6" opacity=".7"/><circle cx="12" cy="83" r="1"/><circle cx="43" cy="95" r=".7" opacity=".8"/></g><circle cx="104" cy="98" r="1" fill="#ffd9a0"/><circle cx="62" cy="36" r=".9" fill="#a9c8ff"/><path d="M30 27l.9 2.6 2.6.9-2.6.9-.9 2.6-.9-2.6-2.6-.9 2.6-.9zM88 8l.7 2 2 .7-2 .7-.7 2-.7-2-2-.7 2-.7z" fill="#dfe9ff"/>'],
    art: {
      road(ax, ay, bx, by, col, U) { // a beacon lane: a straight lane with a row of lights
        const c = hexOf(col), t = .17, f = n => n.toFixed(1), k = U / 40, at = q => [f(ax + (bx - ax) * q), f(ay + (by - ay) * q)], [p, q] = [at(t), at(1 - t)], l = `x1="${p[0]}" y1="${p[1]}" x2="${q[0]}" y2="${q[1]}"`;
        return `<g stroke-linecap="round"><line ${l} stroke="#eef4ff" stroke-width="${10.8 * k}"/><line ${l} stroke="#0b0f26" stroke-width="${8.8 * k}"/><line ${l} stroke="${c}" stroke-width="${6.2 * k}"/>${[.3, .5, .7].map(at).map(([x, y]) => `<circle cx="${x}" cy="${y}" r="${1.5 * k}" fill="#fffbe2" stroke="#0b0f26" stroke-width="${.7 * k}"/>`).join('')}</g>`;
      },
      town: (x, y, col, U) => piece(x, y, U / 40, col, ['M-12 8.6V3.6H-10C-10-5-6-9.6 0-9.6S10-5 10 3.6H12V8.6Z'], '<path d="M-10 3.6H10" stroke="#0b0f26" stroke-width="1.5"/><path d="M-6.4 .6C-6-3.4-4.2-5.8-1.4-6.6" fill="none" stroke="#fff" stroke-opacity=".85" stroke-width="1.9" stroke-linecap="round"/>'),
      city: (x, y, col, U) => piece(x, y, U / 40, col, ['M-15 4.6V-9.6L-4.6-15.4V4.6Z', 'M-4.6 4.6C-4.6-3 -1-7.4 5.2-7.4S15-3 15 4.6Z', 'M-17 9.6V4.6H17V9.6Z'], '<path d="M-12-5.8H-7.6M-12-2.2H-7.6M-12 1.4H-7.6" stroke="#fffbe2" stroke-width="2"/><path d="M-1 1.6C-.6-1.8 1-3.8 3.8-4.5" fill="none" stroke="#fff" stroke-opacity=".85" stroke-width="1.9" stroke-linecap="round"/>'),
      robber: U => `<g transform="translate(${-.08 * U},0) scale(${U / 43})" stroke-linejoin="round"><path d="M-3.4 11.5L-2.2 17 0 13.4 2.2 17 3.4 11.5Z" fill="#ff8a3c"/><path d="M0-15L3.8-5 10.4 5.4 9.6 12.4 4 8.6 2.8 12.6H-2.8L-4 8.6-9.6 12.4-10.4 5.4-3.8-5Z" fill="#17141f" stroke="#f1f4ff" stroke-width="1.9"/><path d="M-2.9-.6L-.7 1.4M2.9-.6L.7 1.4" stroke="#ff4b3e" stroke-width="2" stroke-linecap="round"/></g>`,
    },
    // shown with the normal name when something is tapped: "Crystal (ore) tile, 8"
    names: { wood: 'algae', brick: 'plating', sheep: 'air', wheat: 'rations', ore: 'crystal', desert: 'dead moon', robber: 'raider ship', road: 'beacon lane', town: 'dome', city: 'orbital city' },
  };

  // ---- the same for every drawn theme
  const SPOTS = [[35, 15, 18], [23.5, 60.5, 16], [46.5, 60.5, 16]]; // where a tile's picture stands: clear of the number, the corners and the robber
  const pic = (svg, [x, y, s]) => `<g transform="translate(${x - s / 2},${y - s / 2}) scale(${s / 20})">${svg}</g>`;
  const tile = (T, k) => `<pattern id="pt${k}" width="1" height="1" viewBox="0 0 70 80" preserveAspectRatio="xMidYMid slice"><rect width="70" height="80" fill="${T.col[k]}"/>${T.ground[k]}${k < 5 ? SPOTS.map(s => pic(T.icon[k], s)).join('') : ''}</pattern>`;
  const defs = T => [0, 1, 2, 3, 4, 5].map(k => tile(T, k)).join('\n') + `
  <radialGradient id="tileShade" cx="50%" cy="42%" r="62%"><stop offset=".55" stop-color="#000" stop-opacity="0"/><stop offset="1" stop-color="#000" stop-opacity=".2"/></radialGradient>
  <radialGradient id="seaG" cx="50%" cy="45%" r="60%"><stop offset="0" stop-color="${T.sea[0]}"/><stop offset="1" stop-color="${T.sea[1]}"/></radialGradient>
  <pattern id="waves" width="${T.sky[0]}" height="${T.sky[0]}" patternUnits="userSpaceOnUse">${T.sky[1]}</pattern>`;
  const xdefs = T => `<pattern id="xpGold" width="20" height="16" patternUnits="userSpaceOnUse"><rect width="20" height="16" fill="${T.gold}"/><circle cx="6" cy="5" r="2.4" fill="#ffe08a"/><circle cx="15" cy="11" r="1.8" fill="#ffe08a"/></pattern>
  <pattern id="xpHidden" width="16" height="16" patternUnits="userSpaceOnUse"><rect width="16" height="16" fill="${T.hidden[0]}"/><path d="M0 16L16 0" stroke="${T.hidden[1]}" stroke-width="2"/></pattern>`;
  // the last such word of a title is the thing itself ("Gold City's road"); the theme's name goes before it
  const title = (T, s) => { const L = [...s.matchAll(new RegExp(`\\b(${Object.keys(T.names).join('|')})\\b`, 'gi'))], m = L[L.length - 1]; if (!m) return s;
    const w = m[0], n = T.names[w.toLowerCase()]; return s.slice(0, m.index) + (/[A-Z]/.test(w[0]) ? n[0].toUpperCase() + n.slice(1) : n) + ` (${w.toLowerCase()})` + s.slice(m.index + w.length); };

  const LIST = [stars];
  LIST.forEach(T => { T.defs = defs(T); T.xdefs = xdefs(T); T.title = s => title(T, s); });
  root.CatanThemes = LIST;
})(typeof window !== 'undefined' ? window : globalThis);
