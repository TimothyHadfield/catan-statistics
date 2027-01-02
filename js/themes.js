// The themes drawn in code (Tim 2027-01-02: Harry Potter, Star Wars, Lord of the Rings and "other more cool ones"; own names and drawings, because the site is public). Loaded before js/looks.js, which puts the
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

  // ---- helpers of the themes below
  const ol = (ink, w = 1.1) => `stroke="${ink}" stroke-width="${w}" stroke-linejoin="round" stroke-linecap="round"`;
  // a road drawn lying down from 0 to L (units of a 40-unit tile) in the player's colour c
  const lane = draw => (ax, ay, bx, by, col, U) => {
    const t = .17, k = U / 40, f = n => n.toFixed(1), x = ax + (bx - ax) * t, y = ay + (by - ay) * t, L = Math.hypot(bx - ax, by - ay) * (1 - 2 * t) / k;
    return `<g transform="translate(${f(x)},${f(y)}) rotate(${f(Math.atan2(by - ay, bx - ax) * 180 / Math.PI)}) scale(${k})">${draw(L, hexOf(col), f)}</g>`;
  };
  const bar = (L, c, f, cap = 'round', rim = '#eef4ff', ink = '#0b0f26') => [[rim, 10.8], [ink, 8.8], [c, 6.2]].map(([s, w], i) => `<line x1="${cap === 'round' ? 0 : i ? -(1 - i) : -1}" y1="0" x2="${f(L)}" y2="0" stroke="${s}" stroke-width="${w}" stroke-linecap="${cap}"/>`).join('');
  const steps = (L, n, d) => Array.from({ length: n }, (_, i) => d((i + .5) * L / n, i)).join('');
  const build = (shapes, over) => (x, y, col, U) => piece(x, y, U / 40, col, shapes, over);
  const robber = s => U => `<g transform="translate(${-.08 * U},0) scale(${U / 43})" stroke-linejoin="round" stroke-linecap="round">${s}</g>`;
  // pixel pictures: one letter = one square of size s, '.' = nothing
  const px = (rows, pal, s = 1, x0 = 0, y0 = 0) => { const by = {}; rows.forEach((r, y) => r.replace(/([^.])\1*/g, (m, c, x) => { (by[c] = by[c] || []).push(`M${x0 + x * s} ${y0 + y * s}h${m.length * s}v${s}h${-m.length * s}z`); return m; }));
    return `<g shape-rendering="crispEdges">${Object.keys(by).map(c => `<path fill="${pal[c]}" d="${by[c].join('')}"/>`).join('')}</g>`; };

  // ---- Deep Sea
  const D = ol('#0a1c33');
  const deep = {
    id: 'deep', name: 'Deep Sea',
    col: ['#046616', '#e58627', '#f1fafc', '#f9ca3b', '#7c2ba1', '#8b7ca0'], sea: ['#203863', '#0c294c'], gold: '#b27053', hidden: ['#1c3f63', '#2b5680'],
    icon: [
      `<path d="M10 19C7 15 13 12.5 10 8.5S11 3 9.5 1" fill="none" stroke="#0a1c33" stroke-width="3.6" stroke-linecap="round"/><path d="M10 19C7 15 13 12.5 10 8.5S11 3 9.5 1" fill="none" stroke="#9be86a" stroke-width="1.7" stroke-linecap="round"/><g fill="#6fd24a" ${D}><path d="M9.4 15.6C5.4 16 3 13.8 2.4 10.8 6 10.6 9 12.4 9.4 15.6z"/><path d="M11 11.8C15 12 17.4 9.6 17.8 6.6 14.4 6.6 11.6 8.4 11 11.8z"/><path d="M9.6 7.4C6.4 7.4 4.6 5.4 4.4 2.6 7.4 2.8 9.4 4.6 9.6 7.4z"/></g>`,
      `<path d="M8.3 18.8V13.6C4.6 13.4 2.2 11 2.2 7.4V4.8a1.5 1.5 0 0 1 3 0V7.4c0 1.7 1 2.8 3.1 3.1V2.9a1.7 1.7 0 0 1 3.4 0V9c2-.3 3-1.5 3-3.3V4a1.5 1.5 0 0 1 3 0V6c0 3.6-2.3 6-6 6.4V18.8z" fill="#ff5f6d" ${D}/><path d="M10 4v11M3.7 5.6v2M16.2 4.8v1.6" stroke="#ffc2c0" stroke-width="1.1" stroke-linecap="round"/>`,
      `<path d="M10 12.6L1.2 9.4C.8 7 2 5.4 3.6 5 4 3 5.8 2 7.2 2.4 8.4 .8 11.6 .8 12.8 2.4 14.2 2 16 3 16.4 5 18 5.4 19.2 7 18.8 9.4z" fill="#f08cbc" ${D}/><path d="M10 11.6V2.6M9 11.4L5.6 4.4M11 11.4L14.4 4.4M8.4 11.4L2.8 7.6M11.6 11.4L17.2 7.6" stroke="#b34a80" stroke-width="1" stroke-linecap="round"/><path d="M1.4 11.8H18.6C18.4 16 14.8 18.8 10 18.8S1.6 16 1.4 11.8z" fill="#d76aa2" ${D}/><path d="M3.6 14.4q6.4 3 12.8 0" stroke="#8f3264" stroke-width="1" fill="none" stroke-linecap="round"/><circle cx="10" cy="10.8" r="3.5" fill="#e6efff" ${D}/><circle cx="8.9" cy="9.7" r="1.2" fill="#fff"/>`,
      `<path d="M4 18.4C1.4 15 2.8 12 3.2 9 3.6 5.4 5 2 8.4 2c2.2 0 2.4 1.6 4 1.8 3.6.4 4.6 3.8 4.4 7-.2 2.8 1.2 5-.8 7.6z" fill="#f08a2c" ${D}/><g fill="#8a3f0c"><circle cx="7.4" cy="6.6" r="1.4"/><circle cx="12.6" cy="8.4" r="1.7"/><circle cx="7" cy="12" r="1.7"/><circle cx="11.8" cy="14" r="1.3"/><circle cx="6.6" cy="16" r=".8"/></g>`,
      `<g ${D}><path d="M6.6 18.4L1.8 12.8l2.4-4L8 11z" fill="#e5b6ff"/><path d="M13.4 18.4L18.2 12l-2.4-3.6L12 10.6z" fill="#b674ee"/><path d="M10 1.2L13.8 6 13 18.4H7L6.2 6z" fill="#f0d5ff"/></g><path d="M10 2L13.1 6.1 12.4 17.8H10z" fill="#c58cf5"/>`,
    ],
    ground: [
      '<g fill="none" stroke="#0d8a28" stroke-width="2.6" stroke-linecap="round"><path d="M6 80C1 66 11 56 6 44S10 28 6 18M63 80C69 66 58 58 64 44S59 28 64 16M35 80c-4-6 3-10 0-14"/></g><g fill="#0d8a28"><path d="M6 44c6 0 9-3 10-8-6 0-10 3-10 8zM64 46c-6 0-9-3-10-8 6 0 10 3 10 8zM6 64c5 1 9-1 11-5-5-1-9 1-11 5z"/></g><g fill="none" stroke="#5fc46c"><circle cx="20" cy="30" r="1.4"/><circle cx="53" cy="26" r="1"/></g>',
      '<g fill="#cf6f16"><path d="M0 80V62q6-8 12 0t11 4 12-4 12 4 11-6 12 2V80z"/><circle cx="8" cy="36" r="4"/><circle cx="62" cy="38" r="5"/><circle cx="57" cy="29" r="2.4"/></g><g fill="#f6b067"><circle cx="8" cy="36" r="1.5"/><circle cx="62" cy="38" r="2"/><circle cx="14" cy="28" r="1.4"/></g>',
      '<path d="M-4 30q10 8 20 0t20 0 20 0 20 0M-4 50q10 8 20 0t20 0 20 0 20 0M-4 74q10 8 20 0t20 0 20 0 20 0" fill="none" stroke="#cfe3ec" stroke-width="2"/><g fill="#dcebf2"><circle cx="59" cy="36" r="2.4"/><circle cx="10" cy="40" r="2"/><circle cx="60" cy="60" r="1.4"/></g>',
      '<g fill="#e3ab1d"><circle cx="8" cy="30" r="3.4"/><circle cx="15" cy="40" r="2"/><circle cx="7" cy="48" r="2.6"/><circle cx="62" cy="31" r="2.6"/><circle cx="56" cy="40" r="1.8"/><circle cx="63" cy="48" r="3.4"/><circle cx="35" cy="74" r="2.6"/><circle cx="22" cy="24" r="1.6"/><circle cx="50" cy="23" r="1.4"/><circle cx="6" cy="64" r="2"/><circle cx="64" cy="64" r="2"/></g>',
      '<path d="M0 24L14 34 8 50-2 46zM70 22L57 33 62 50 72 46zM8 50L20 76H0V58zM62 50L50 78H70V56z" fill="#5f1a80"/><path d="M14 34L0 24 10 12zM57 33L70 22 60 12z" fill="#9a46c2"/>',
      '<path d="M-2 22q12 7 24 0t24 0 26 0M-2 40q12 7 24 0t24 0 26 0M-2 58q12 7 24 0t24 0 26 0" fill="none" stroke="#a798ba" stroke-width="2.2"/><path d="M17 62l2.4 5 5.6.6-4.2 3.8 1.2 5.6-5-2.8-5 2.8 1.2-5.6L9 67.6l5.6-.6z" fill="#ef8d6a" stroke="#5d4b73" stroke-width="1"/><path d="M44 16l10-4M46 20l10-3" stroke="#e7e0ee" stroke-width="2" stroke-linecap="round"/>',
    ],
    sky: [110, '<g fill="none" stroke="#7fd0ee" stroke-width="1" opacity=".55"><circle cx="14" cy="20" r="2.6"/><circle cx="20" cy="12" r="1.4"/><circle cx="74" cy="34" r="3.2"/><circle cx="82" cy="24" r="1.6"/><circle cx="40" cy="78" r="2.2"/><circle cx="98" cy="92" r="2.6"/><circle cx="46" cy="70" r="1.2"/></g><g fill="#63b6dc" opacity=".55"><path d="M50 26c4-4 9-4 13 0-4 4-9 4-13 0zM50 26l-4-3v6zM20 92c3-3 7-3 10 0-3 3-7 3-10 0zM30 92l3-2.4v4.8z"/></g>'],
    art: {
      road: lane((L, c, f) => bar(L, c, f) + `<line x1="1" y1="-1.6" x2="${f(L - 1)}" y2="-1.6" stroke="#fff" stroke-opacity=".75" stroke-width="1.3" stroke-linecap="round"/>` + steps(L, 4, x => `<path d="M${f(x)}-4.4V4.4" stroke="#0b1c33" stroke-width="1.5"/>`)),
      town: build(['M-11.5 8.6C-14-2-7-10.5 0-10.5S14-2 11.5 8.6Z'], '<path d="M0-9.6V2M-5.6-7.8L-3.6 2.6M5.6-7.8L3.6 2.6M-9.8-2.6L-6.8 4M9.8-2.6L6.8 4" stroke="#0b0f26" stroke-width="1.2" fill="none"/><path d="M-3.4 8.6V6a3.4 3.4 0 0 1 6.8 0V8.6Z" fill="#fff3b8" stroke="#0b0f26" stroke-width="1.1"/>'),
      city: build(['M-16 9.6V6H16V9.6Z', 'M-14-3L0-9 14-3V0H-14Z', 'M-5-8C-5-13-2-15 0-17 2-15 5-13 5-8L0-9Z', 'M-13 0H-8.6V6H-13Z', 'M-6 0H-1.6V6H-6Z', 'M1.6 0H6V6H1.6Z', 'M8.6 0H13V6H8.6Z'], '<path d="M-8-3.4L0-6.6" stroke="#fff" stroke-opacity=".8" stroke-width="1.6" stroke-linecap="round"/>'),
      robber: robber('<g fill="none" stroke="#f1f4ff" stroke-width="5.6"><path d="M-6 4C-8 9-12 9-11.5 14M-2.5 5C-3 10-6 12-4.5 16.5M2.5 5C3 10 6 12 4.5 16.5M6 4C8 9 12 9 11.5 14"/></g><path d="M0-17C6-12 9.5-7 8.5-1 8 3 6 6.5 0 6.5S-8-3-8.5-1C-9.5-7-6-12 0-17Z" fill="#a3253f" stroke="#f1f4ff" stroke-width="2"/><g fill="none" stroke="#a3253f" stroke-width="3.2"><path d="M-6 4C-8 9-12 9-11.5 14M-2.5 5C-3 10-6 12-4.5 16.5M2.5 5C3 10 6 12 4.5 16.5M6 4C8 9 12 9 11.5 14"/></g><g fill="#fff6c9" stroke="#3a0715" stroke-width="1"><circle cx="-3.6" cy=".4" r="2.7"/><circle cx="3.6" cy=".4" r="2.7"/></g><path d="M-3.2-.9V1.7M3.2-.9V1.7" stroke="#14060a" stroke-width="1.8"/>'),
    },
    names: { wood: 'kelp', brick: 'coral', sheep: 'pearl', wheat: 'sponge', ore: 'amethyst', desert: 'bare silt', robber: 'giant squid', road: 'glass tunnel', town: 'shell house', city: 'sunken palace' },
  };

  // ---- Wizard School: a castle on a night lake
  const W = ol('#1a1026');
  const wizard = {
    id: 'wizard', name: 'Wizard School',
    col: ['#045d4a', '#a90307', '#efeaf7', '#efb828', '#7047b1', '#8d8a93'], sea: ['#1a2550', '#0d1430'], gold: '#a96b18', hidden: ['#332a55', '#473b72'],
    icon: [
      `<path d="M2 18.2L12.6 7.6" stroke="#1a1026" stroke-width="4.2" stroke-linecap="round"/><path d="M2 18.2L12.6 7.6" stroke="#d99a55" stroke-width="2.2" stroke-linecap="round"/><path d="M2 18.2L6 14.2" stroke="#7a431b" stroke-width="2.6" stroke-linecap="round"/><path d="M14.6 .8l1.3 3.3 3.3 1.3-3.3 1.3-1.3 3.3-1.3-3.3L10 5.4l3.3-1.3z" fill="#fff3a6" ${ol('#1a1026', .9)}/><circle cx="7.6" cy="4" r="1" fill="#fff3a6"/><circle cx="17" cy="12.6" r="1" fill="#fff3a6"/>`,
      `<path d="M3 4.2C3 2.8 4 2 5.2 2H16.8V15.4H5.2C4 15.4 3 16.2 3 17z" fill="#3f6fd1" ${W}/><path d="M5.2 15.4H16.8V18.2H5.2a1.4 1.4 0 0 1 0-2.8z" fill="#fff2cf" ${W}/><path d="M6.2 2.4V15" stroke="#ffd866" stroke-width="1.1"/><path d="M11.6 4.8l1.1 2.6 2.7.2-2.1 1.8.7 2.7-2.4-1.5-2.4 1.5.7-2.7-2.1-1.8 2.7-.2z" fill="#ffd866"/>`,
      `<path d="M4 3l2.8 1.4C8.8 3.4 11.2 3.4 13.2 4.4L16 3C16.6 6 17 8 16.8 11.4 16.6 15.8 14 18.6 10 18.6S3.4 15.8 3.2 11.4C3 8 3.4 6 4 3z" fill="#a8754a" ${W}/><path d="M10 9.6c3 0 4.4 2 4.2 4.4-.2 2.2-1.8 4-4.2 4S6 16.2 5.8 14C5.6 11.6 7 9.6 10 9.6z" fill="#f3dfc2"/><g fill="#fff7dc" ${ol('#1a1026', .9)}><circle cx="6.9" cy="7.8" r="2.6"/><circle cx="13.1" cy="7.8" r="2.6"/></g><circle cx="7.3" cy="7.9" r="1.2" fill="#1a1026"/><circle cx="12.7" cy="7.9" r="1.2" fill="#1a1026"/><path d="M9 9.4h2L10 11.8z" fill="#f2a01f" ${ol('#1a1026', .7)}/>`,
      `<path d="M7.8 2.4h4.4V7.2L17 15.4C17.8 17 16.8 18.4 15.2 18.4H4.8C3.2 18.4 2.2 17 3 15.4L7.8 7.2z" fill="#e9f6ff" ${W}/><path d="M6.2 11.2h7.6L16 15c.7 1.3 0 2.3-1.2 2.3H5.2C4 17.3 3.3 16.3 4 15z" fill="#d0267c"/><rect x="6.8" y="1" width="6.4" height="2.4" rx=".8" fill="#8a5226" ${W}/><g fill="#ffc6e4"><circle cx="8.4" cy="14.4" r="1.1"/><circle cx="11.8" cy="13" r=".8"/><circle cx="12" cy="15.8" r=".7"/></g>`,
      `<g fill="#8df06e" ${ol('#1a1026', .9)}><circle cx="7" cy="4.6" r="1.9"/><circle cx="12.6" cy="3.4" r="1.5"/><circle cx="10.6" cy="6" r="1.3"/></g><path d="M4 16.4L2.8 19M16 16.4L17.2 19" stroke="#1a1026" stroke-width="2.2" stroke-linecap="round"/><path d="M2.4 8.4H17.6C18.6 14 16 18 10 18S1.4 14 2.4 8.4z" fill="#3b3a4a" ${W}/><rect x="1.4" y="6.8" width="17.2" height="3" rx="1.5" fill="#62607a" ${W}/><path d="M5.2 12.2c.2 1.8 1 3 2.4 3.8" stroke="#a5a3c0" stroke-width="1.4" fill="none" stroke-linecap="round"/>`,
    ],
    ground: [
      '<g fill="#03493b"><path d="M7 18L16 42H11L18 60H-4L3 42H-2zM63 18L72 42H67L74 60H52L59 42H54zM35 58L42 72H48L52 80H18L22 72H28z"/></g><g fill="#ffe98a"><circle cx="12" cy="50" r=".9"/><circle cx="15.4" cy="50" r=".9"/><circle cx="58" cy="36" r="1"/><circle cx="24" cy="26" r=".8"/><circle cx="49" cy="26" r=".8"/></g>',
      '<path d="M0 26h70M0 49h70M0 78h70" stroke="#5d0104" stroke-width="2.6"/><g stroke="#1a1026" stroke-opacity=".35" stroke-width=".6"><path d="M2 30h5v18H2zM59 31h5v17h-5z" fill="#d8a13a"/><path d="M7 33h4v15H7zM64 29h5v19h-5z" fill="#3a7d63"/><path d="M11 29h5v19h-5zM55 34h4v14h-4z" fill="#d9644f"/><path d="M3 9h5v16H3zM60 10h5v15h-5z" fill="#4465ad"/><path d="M8 12h4v13H8zM55 8h5v17h-5z" fill="#d9644f"/></g>',
      '<g fill="none" stroke="#d3c9e6" stroke-width="2"><path d="M6 26q9 3 8 14M4 32q5 2 5 9M64 26q-9 3-8 14M66 32q-5 2-5 9M35 80q-3-7 0-12"/></g><path d="M0 52h12M58 52h12" stroke="#c2a98f" stroke-width="3" stroke-linecap="round"/><g fill="#d3c9e6"><circle cx="20" cy="28" r="1.2"/><circle cx="50" cy="28" r="1.2"/></g>',
      '<path d="M0 30h17M53 30h17M0 52h14M56 52h14" stroke="#b97d10" stroke-width="2.6"/><g stroke="#9a6508" stroke-width=".8"><path d="M3 21h4v3l2 5H1l2-5z" fill="#63b6a0"/><path d="M62 21h4v3l2 5h-8l2-5z" fill="#c9549a"/><path d="M4 42h5v9H4z" fill="#7a63c9"/><path d="M60 42h6v9h-6z" fill="#63b6a0"/></g><g fill="#ffe08a"><circle cx="35" cy="72" r="2"/><circle cx="31" cy="76" r="1.3"/><circle cx="22" cy="40" r="1.2"/><circle cx="50" cy="42" r="1.3"/></g>',
      '<path d="M0 22h70M0 38h16M54 38h16M0 54h70M0 72h70M10 22v16M60 22v16M4 38v16M66 38v16M35 54v18M12 54v18M58 54v18" stroke="#55308f" stroke-width="2"/><g fill="#ffcf5a"><path d="M11 27q3 4 0 7-3-3 0-7zM59 27q3 4 0 7-3-3 0-7z"/></g>',
      '<path d="M8 80V44a11 11 0 0 1 22 0v8h-5v-8a6 6 0 0 0-12 0v36zM44 30V16h5l2 4 3-5 2 6 4-3V46h-5V30a4 4 0 0 0-8 0z" fill="#6c6873"/><g fill="none" stroke="#c3c1ca" stroke-width="3.2" stroke-linecap="round" opacity=".75"><path d="M2 62q12-6 24 0t24 0 22-2M10 74q12-5 24 0t26-2M38 50q9-5 18 0t16-1"/></g>',
    ],
    sky: [110, '<g fill="#fff"><circle cx="9" cy="14" r=".8"/><circle cx="71" cy="20" r="1"/><circle cx="98" cy="39" r=".7" opacity=".8"/><circle cx="22" cy="50" r=".7" opacity=".7"/><circle cx="84" cy="74" r=".7" opacity=".7"/><circle cx="43" cy="96" r=".8"/></g><g><path d="M34 22h4v9h-4zM88 50h4v8h-4zM56 74h4v9h-4z" fill="#f7ecd0"/><path d="M36 14q3.6 4.6 0 7.4-3.6-2.8 0-7.4zM90 42q3.6 4.6 0 7.4-3.6-2.8 0-7.4zM58 66q3.6 4.6 0 7.4-3.6-2.8 0-7.4z" fill="#ffc64d"/><g fill="#ffc64d" opacity=".16"><circle cx="36" cy="18" r="9"/><circle cx="90" cy="46" r="9"/><circle cx="58" cy="70" r="9"/></g></g>'],
    art: {
      road: lane((L, c, f) => bar(L, c, f, 'butt') + steps(L, 6, x => `<path d="M${f(x)}-3.1V3.1" stroke="#0b0f26" stroke-width="1.3"/><path d="M${f(x + 1.2)}-2.6V2.6" stroke="#fff" stroke-opacity=".6" stroke-width="1"/>`)),
      town: build(['M-6 8.6V-1H6V8.6Z', 'M-9.6 .2C-5.6-3-3.4-8-2.4-11.6-1.6-14 2-15.4 5-14 3-12.6 3-11 3.4-9 4.2-5 6.6-2.4 9.6 .2Z'], '<path d="M-2.2 8.6V4.6a2.2 2.2 0 0 1 4.4 0V8.6Z" fill="#fff3b8" stroke="#0b0f26" stroke-width="1"/><path d="M-4-2.4C-2.2-5-1-8-.4-10.6" fill="none" stroke="#fff" stroke-opacity=".8" stroke-width="1.6" stroke-linecap="round"/>'),
      city: build(['M-15.5 9.6V-1H-7.5V9.6Z', 'M-17-1L-11.5-10.5-6-1Z', 'M7.5 9.6V-1H15.5V9.6Z', 'M6-1L11.5-10.5 17-1Z', 'M-8 9.6V2H8V9.6Z', 'M-4.6 9.6V-6.5H4.6V9.6Z', 'M-6.4-6.5L0-18 6.4-6.5Z'], '<path d="M-2.4 9.6V6.6a2.4 2.4 0 0 1 4.8 0V9.6Z" fill="#fff3b8" stroke="#0b0f26" stroke-width="1"/><path d="M0-3.6V-.4M-11.5 2.6v2.4M11.5 2.6v2.4" stroke="#fff3b8" stroke-width="2.2" stroke-linecap="round"/>'),
      robber: robber('<path d="M0-17C6.5-16 8-10 7.5-5L12.5 4 9 5.5 11 12 7 11 6.5 16.5 2.8 12.5 0 17-2.8 12.5-6.5 16.5-7 11-11 12-9 5.5-12.5 4-7.5-5C-8-10-6.5-16 0-17Z" fill="#15131f" stroke="#eef1ff" stroke-width="1.9"/><path d="M0-13C4-12.5 5.2-9 4.4-5.4 3.4-2 1.6-.8 0-.8S-3.4-2-4.4-5.4C-5.2-9-4-12.5 0-13Z" fill="#05040a"/><path d="M-3-7.8L-.9-6.6M3-7.8L.9-6.6" stroke="#7df0ff" stroke-width="1.9"/><path d="M-5 3C-4 7-5 10-5 12M5 3C4 7 5 10 5 12" stroke="#3b3752" stroke-width="1.2" fill="none"/>'),
    },
    names: { wood: 'wands', brick: 'spell books', sheep: 'owls', wheat: 'potions', ore: 'cauldrons', desert: 'misty ruins', robber: 'dark wraith', road: 'moving staircase', town: 'wizard tower', city: 'castle' },
  };

  // ---- Star Battles: every tile is another world
  const B = ol('#0a0a12');
  const battle = {
    id: 'battle', name: 'Star Battles',
    col: ['#225721', '#c65e14', '#a8dcf4', '#eed652', '#8d2771', '#c9b087'], sea: ['#15151f', '#08090f'], gold: '#957272', hidden: ['#2b2c3c', '#3d3f55'],
    icon: [
      `<path d="M8.4 19V6h3.2V19z" fill="#a9673a" ${B}/><g fill="#7fd05a" ${B}><path d="M3 13.4L10 8.6 17 13.4z"/><path d="M4.2 9.6L10 5 15.8 9.6z"/><path d="M5.6 5.8L10 1 14.4 5.8z"/></g>`,
      `<path d="M10 4.4V1.8" stroke="#0a0a12" stroke-width="1.6"/><circle cx="10" cy="1.8" r="1.5" fill="#ff5d4a" ${ol('#0a0a12', .9)}/><rect x="1" y="8.4" width="18" height="4.6" rx="1.6" fill="#8a97a6" ${B}/><rect x="3" y="4.4" width="14" height="12" rx="3" fill="#dfe7ee" ${B}/><circle cx="7" cy="9" r="2.3" fill="#1c2733"/><circle cx="13" cy="9" r="2.3" fill="#1c2733"/><circle cx="7" cy="9" r="1.1" fill="#ffd94a"/><circle cx="13" cy="9" r="1.1" fill="#ffd94a"/><path d="M6.6 13.6h6.8" stroke="#1c2733" stroke-width="1.3" stroke-dasharray="1.4 1"/>`,
      `<path d="M4.4 2.6H15.6L14.2 17c-.1 1-.8 1.6-1.8 1.6H7.6c-1 0-1.7-.6-1.8-1.6z" fill="#f4fbff" ${B}/><path d="M5.2 6.4H14.8L13.7 16.6c0 .6-.5 1-1.1 1H7.4c-.6 0-1.1-.4-1.1-1z" fill="#2f86e8"/><path d="M5.2 6.4H14.8L14.6 8.4H5.4z" fill="#8cc4ff"/><path d="M7.4 10l.4 5" stroke="#cfe6ff" stroke-width="1.2" stroke-linecap="round"/>`,
      `<rect x="4.6" y="3.6" width="10.8" height="14.8" rx="2" fill="#4b5563" ${B}/><rect x="7.4" y="1.2" width="5.2" height="3" rx=".8" fill="#9aa5b1" ${B}/><rect x="6.6" y="6" width="6.8" height="10" rx="1" fill="#1b212b"/><path d="M7.4 12.6h5.2v2.6H7.4zM7.4 9.4h5.2V12H7.4z" fill="#ff8a1f"/><path d="M7.4 6.8h5.2v2H7.4z" fill="#6a3c14"/>`,
      `<path d="M6.6 13.4L17.4 2.6" stroke="#0a0a12" stroke-width="5" stroke-linecap="round"/><path d="M6.6 13.4L17.4 2.6" stroke="#57e6ff" stroke-width="3.4" stroke-linecap="round"/><path d="M7 13L17 3" stroke="#fff" stroke-width="1.5" stroke-linecap="round"/><path d="M1.8 18.2L6.8 13.2" stroke="#0a0a12" stroke-width="4.8" stroke-linecap="round"/><path d="M1.8 18.2L6.6 13.4" stroke="#b8c2cf" stroke-width="2.8" stroke-linecap="round"/><path d="M3.4 15l1.8 1.8" stroke="#0a0a12" stroke-width="1.1"/>`,
    ],
    ground: [
      '<g fill="#173f18"><path d="M3 0h9l2 80H0zM58 0h8l3 80H55zM26 0h4l1 80h-6zM43 0h4l1 80h-6z"/></g><g fill="#3d8037"><path d="M0 80q5-9 11-3 5-8 11 0 6-7 12 0 6-8 12 0 6-6 12 0 6-7 12 1v2z"/></g><path d="M14 30q9 6 18 0M42 36q8 5 15 0" stroke="#5b3b22" stroke-width="1.6" fill="none"/>',
      '<path d="M0 26L18 30 14 50-2 54zM70 28L54 32 58 52 72 54zM24 80L30 66 46 68 48 80z" fill="#a54a0b"/><g fill="none" stroke="#e58a47" stroke-width="2"><circle cx="8" cy="40" r="5"/><circle cx="62" cy="42" r="4.4"/></g><g fill="#e58a47"><circle cx="8" cy="40" r="1.6"/><circle cx="62" cy="42" r="1.4"/><circle cx="21" cy="25" r="1.1"/><circle cx="50" cy="26" r="1.1"/><circle cx="35" cy="74" r="1.2"/></g>',
      '<path d="M-2 38L9 24 16 34 22 28 30 38zM44 38L54 26 60 32 66 24 74 38z" fill="#d9f2fd"/><path d="M-2 56q18-7 36 0t38 0V80H-2z" fill="#c3e8f8"/><path d="M4 48h10M56 48h10M30 72h10" stroke="#7bbbd9" stroke-width="1.6" stroke-linecap="round"/>',
      '<g fill="none" stroke="#cfae1d" stroke-width="1.8"><path d="M9 22l8 4.6v9L9 40.2l-8-4.6v-9zM61 22l8 4.6v9L61 40.2l-8-4.6v-9zM9 44l8 4.6M61 44l-8 4.6M35 66l8 4.6v9M35 66l-8 4.6v9"/></g><g fill="#fff6bd"><circle cx="9" cy="31" r="2"/><circle cx="61" cy="31" r="2"/></g>',
      '<path d="M0 18L9 36 0 46zM70 20L60 36 70 48zM0 80V62L14 80zM70 80V60L57 80zM28 80L35 64 42 80z" fill="#6a1754"/><g fill="#8ff0ff"><path d="M9 26l2.6 5L9 38l-2.6-7zM62 50l2.4 4-2.4 6-2.4-6zM10 54l1.8 3-1.8 4.4L8.2 57z"/></g><g fill="#c65ba7"><path d="M60 24l2 4-2 5-2-5z"/></g>',
      '<circle cx="24" cy="15" r="6" fill="#fff3d2"/><circle cx="38" cy="19" r="4.4" fill="#ffb27a"/><path d="M-2 40Q16 26 36 40T72 36V82H-2z" fill="#b99a6c"/><path d="M-2 58Q20 44 40 58T72 54V82H-2z" fill="#a58556"/><path d="M4 70q12-5 24 0M42 68q12-5 24 0" stroke="#d9c39d" stroke-width="1.6" fill="none"/>',
    ],
    sky: [130, '<g fill="#fff"><circle cx="9" cy="14" r=".9"/><circle cx="38" cy="6" r=".6" opacity=".7"/><circle cx="71" cy="20" r="1.1"/><circle cx="118" cy="39" r=".8" opacity=".8"/><circle cx="22" cy="60" r=".7" opacity=".7"/><circle cx="84" cy="74" r=".7" opacity=".7"/><circle cx="12" cy="103" r="1"/><circle cx="63" cy="115" r=".8" opacity=".8"/></g><g stroke-linecap="round" stroke-width="1.7"><path d="M26 30l9-5M40 40l9-5" stroke="#ff5347"/><path d="M104 108l-9 5M92 98l-9 5" stroke="#5dff7c"/></g><path d="M98 14l-9 4 9 4-2.4-4z" fill="#aab4cf"/><path d="M40 86l10 4-10 4 2.6-4z" fill="#aab4cf"/>'],
    art: {
      road: lane((L, c, f) => bar(L, c, f) + `<line x1="1" y1="0" x2="${f(L - 1)}" y2="0" stroke="#fff" stroke-width="1.8" stroke-linecap="round" stroke-dasharray="5 3.4"/>`),
      town: build(['M4-7.5V-14.5H6V-5Z', 'M-12 8.6C-12-2-7.5-8-1-8S10-2 10 8.6Z', 'M-5.5 8.6V4.5A4.5 4.5 0 0 1 3.5 4.5V8.6Z'], '<path d="M-3 8.6V5a2 2 0 0 1 4 0V8.6Z" fill="#1a1a26"/><circle cx="5" cy="-15" r="1.6" fill="#ff5347" stroke="#0b0f26" stroke-width=".8"/><path d="M-8.6 .6C-7.4-3-5-5-2.4-5.6" fill="none" stroke="#fff" stroke-opacity=".85" stroke-width="1.8" stroke-linecap="round"/>'),
      city: build(['M-17-.5C-17-4.5 17-4.5 17-.5L7 4.5 3 12.5H-3L-7 4.5Z', 'M-12-3V-8.5H-6.5V-3.5Z', 'M6.5-3.5V-10H11.5V-3Z', 'M-5-3.5V-11C-5-14.5-3-16.5 0-16.5S5-14.5 5-11V-3.5Z'], '<path d="M-12.5 .6H12.5" stroke="#fffbe2" stroke-width="1.7" stroke-dasharray="2 2"/><path d="M-2-11.5V-6M2-11.5V-6" stroke="#fffbe2" stroke-width="1.7"/>'),
      robber: robber('<path d="M10.5 3.5V-16" stroke="#f1f4ff" stroke-width="5.4"/><path d="M10.5 3.5V-16" stroke="#ff2b2b" stroke-width="3.4"/><path d="M10.5 2V-15.6" stroke="#ffd9d4" stroke-width="1.2"/><path d="M0-15C5-15 6.5-11 6-6.5L9.5 1 11 16H-11L-9.5 1-6-6.5C-6.5-11-5-15 0-15Z" fill="#14141b" stroke="#f1f4ff" stroke-width="1.9"/><path d="M-4-9.4C-2.6-10.4 2.6-10.4 4-9.4L3-5 0-3-3-5Z" fill="#3a3c49"/><path d="M-3-8.2L-.9-7.2M3-8.2L.9-7.2" stroke="#ff4b3e" stroke-width="1.6"/><path d="M0-1V15M-5 3L-6 15M5 3L6 15" stroke="#3a3c49" stroke-width="1.3"/><path d="M10.5 8V3.5" stroke="#f1f4ff" stroke-width="4"/><path d="M10.5 7.6V3.8" stroke="#59606f" stroke-width="2.4"/>'),
    },
    names: { wood: 'giant trees', brick: 'robot parts', sheep: 'blue milk', wheat: 'fuel cells', ore: 'laser swords', desert: 'two-sun desert', robber: 'dark warrior', road: 'hyperspace lane', town: 'hideout', city: 'sky city' },
  };

  // ---- Ring Quest: the map at the front of an old book
  const R = ol('#2a1a0e');
  const quest = {
    id: 'quest', name: 'Ring Quest',
    col: ['#015d4f', '#9b2402', '#aee670', '#e79f01', '#617ea4', '#362d34'], sea: ['#f7e6d0', '#c4b797'], gold: '#9b6c32', hidden: ['#b9a67c', '#a08c60'],
    icon: [
      `<path d="M8 19C8.8 15.6 8.6 13 7 10.6L3.6 9M12 19c-.6-3.6-.2-6 1.6-8.4L16.6 9" fill="none" stroke="#2a1a0e" stroke-width="2.6" stroke-linecap="round"/><path d="M7.4 19C8.6 15.4 8.4 12 7.4 9.4H12.8C11.8 12 11.6 15.4 12.8 19z" fill="#a8713d" ${R}/><path d="M10 1C13 1 14.6 2.4 15 4c2.4.2 3.8 1.8 3.6 3.8-.2 2-2 3.2-4.2 3-1.2 1-2.8 1.2-4.4.8-1.6.4-3.2.2-4.4-.8C3.4 11 1.6 9.8 1.4 7.8 1.2 5.8 2.6 4.2 5 4 5.4 2.4 7 1 10 1z" fill="#8ed25b" ${R}/><path d="M6 6.4q1.6-1.6 3.2 0M11.4 5.6q1.6-1.6 3.2 0" stroke="#3d7d2b" stroke-width="1.1" fill="none" stroke-linecap="round"/>`,
      `<path d="M2 9.4H6.2V8H18.4C18 11 15.6 12.4 13.4 12.6V14.8L16 17V18.6H5V17L7.6 14.8V12.8C4.6 12.6 2.6 11.6 2 9.4z" fill="#aeb9c6" ${R}/><path d="M6.6 9.4H16.6" stroke="#eff4f8" stroke-width="1.2"/><path d="M12.6 7L8 2.4" stroke="#2a1a0e" stroke-width="3.4" stroke-linecap="round"/><path d="M12.6 7L8.6 3" stroke="#d99a55" stroke-width="1.8" stroke-linecap="round"/><path d="M4.4 3.8L8.6 .4 10.8 2.8 6.6 6.2z" fill="#ffd05a" ${R}/>`,
      `<path d="M5 18.6C4.8 14.6 6 12 6.4 10.2L2.8 12.4C1.6 12.8 .8 11.2 1.6 10.2L5.6 5.2C6.8 3.6 8.4 3.2 10 3L10.6 .8 12.4 3C16 4.2 18 8.4 17.6 18.6z" fill="#a8622c" ${R}/><path d="M12.4 3C16 4.2 18 8.4 17.6 18.6H14.8C15.4 13 14.6 8 10.4 4.2z" fill="#fff0c8" ${ol('#2a1a0e', .8)}/><circle cx="7.6" cy="6.8" r="1" fill="#2a1a0e"/>`,
      `<path d="M13.6 7.6h2.2C17.6 7.6 18.6 8.8 18.6 10.6V12.6C18.6 14.6 17.4 15.8 15.6 15.8H13.6" fill="none" stroke="#2a1a0e" stroke-width="3.6"/><path d="M13.6 7.6h2.2C17.6 7.6 18.6 8.8 18.6 10.6V12.6C18.6 14.6 17.4 15.8 15.6 15.8H13.6" fill="none" stroke="#8a5226" stroke-width="1.6"/><path d="M2.6 5.4H14V18.4H2.6z" fill="#8a5226" ${R}/><path d="M6.4 6v12M10.2 6v12" stroke="#5a3113" stroke-width="1"/><path d="M2.6 9h11.4M2.6 15.6h11.4" stroke="#d8dde2" stroke-width="1.5"/><path d="M1.6 6.6C.6 3.6 3 2.2 4.8 2.8 5.8 .6 9.4 .6 10.2 2.6 12.6 1.4 15.4 3 14.8 6.2 13.6 7.8 12.2 7 11.4 6.4 10.4 8.6 8.4 8 7.8 6.8 6.4 8.2 3 8.2 1.6 6.6z" fill="#fffaf0" ${R}/>`,
      `<ellipse cx="10" cy="11.4" rx="7" ry="6" fill="none" stroke="#2a1a0e" stroke-width="5.4"/><ellipse cx="10" cy="11.4" rx="7" ry="6" fill="none" stroke="#ffc531" stroke-width="3.2"/><path d="M3.6 9.4C4.6 7 7 5.6 10 5.6" fill="none" stroke="#fff6cf" stroke-width="1.2" stroke-linecap="round"/><path d="M4.6 14.6l1.4.4M7.6 17l1-.8 1 .9M12 17l1.4-1M15 15.2l.6-1.4" stroke="#b02c00" stroke-width="1" stroke-linecap="round" fill="none"/><path d="M15.6 .8l.9 2.3 2.3.9-2.3.9-.9 2.3-.9-2.3-2.3-.9 2.3-.9z" fill="#fff"/>`,
    ],
    ground: [
      '<g fill="#01493e"><circle cx="6" cy="28" r="7"/><circle cx="15" cy="38" r="5.6"/><circle cx="4" cy="46" r="7"/><circle cx="64" cy="28" r="7"/><circle cx="56" cy="38" r="5.6"/><circle cx="66" cy="46" r="7"/><circle cx="35" cy="76" r="7"/><circle cx="8" cy="66" r="6"/><circle cx="62" cy="66" r="6"/></g><g fill="none" stroke="#2f8d78" stroke-width="1.1"><path d="M2 26q4-4 8 0M60 26q4-4 8 0M1 44q4-4 8 0M62 44q4-4 8 0M31 74q4-4 8 0"/></g>',
      '<path d="M0 30L10 26 16 36 8 46 0 44zM70 28L60 26 53 36 62 48 70 46zM20 80L30 68 42 70 50 80z" fill="#701700"/><g fill="none" stroke="#ff8a2b" stroke-width="1.7" stroke-linejoin="round"><path d="M-2 22L10 26 16 36 8 46 14 54-2 58M72 20L60 26 53 36 62 48 56 56 72 60M16 82L30 68 42 70 54 82"/></g>',
      '<path d="M-2 34q12-10 24-2t26-2 26 0V82H-2z" fill="#9ad659"/><path d="M-2 56q18-8 36 0t38-2V82H-2z" fill="#87c746"/><path d="M6 44l1.4-4 1.6 4M58 46l1.4-4 1.6 4M34 74l1.4-4 1.6 4M10 30l1.2-3 1.4 3M56 28l1.2-3 1.4 3" stroke="#548c22" stroke-width="1.3" fill="none" stroke-linecap="round"/>',
      '<path d="M-2 24q18-7 37 0t37 0M-2 33q18-7 37 0t37 0M-2 42q18-7 37 0t37 0M-2 51q18-7 37 0t37 0M-2 74q18-7 37 0t37 0" fill="none" stroke="#b87a00" stroke-width="2"/><g stroke="#ffd877" stroke-width="1.5" stroke-linecap="round"><path d="M6 30v-5M12 40v-5M5 49v-5M62 29v-5M57 39v-5M65 49v-5M35 73v-5"/></g>',
      '<g stroke="#33475f" stroke-width="1.3" stroke-linejoin="round"><path d="M-6 50L8 22 20 50z" fill="#7f99ba"/><path d="M50 50L62 22 76 50z" fill="#7f99ba"/><path d="M22 84L35 62 48 84z" fill="#7f99ba"/></g><g fill="#fff"><path d="M8 22l5 11-3.6-2L7 35l-2.6-4L2.6 33zM62 22l5 11-3.6-2L61 35l-2.6-4-2.4 2zM35 62l4.6 8-3-1.4L35 72l-2-3-2.8 1.2z"/></g>',
      '<path d="M10 72L28 24H42L60 72z" fill="#5a4a52"/><path d="M28 24H42L39 28 36 26 32 29z" fill="#ffb13b"/><path d="M33 27Q30 40 36 48T32 72M39 28Q44 42 41 54" fill="none" stroke="#ff6a1f" stroke-width="2.4" stroke-linecap="round"/><path d="M30 20Q24 12 33 8T36 0M39 20q7-5 2-11" fill="none" stroke="#85737c" stroke-width="3" stroke-linecap="round"/><path d="M-2 72h74v10H-2z" fill="#231c21"/>',
    ],
    sky: [130, '<g fill="none" stroke="#a88c5c" stroke-width="1.1" stroke-linecap="round" opacity=".8"><path d="M8 20q4-5 8 0t8 0M70 12q4-5 8 0t8 0M100 62q4-5 8 0t8 0M14 92q4-5 8 0t8 0M78 112q4-5 8 0t8 0"/><circle cx="52" cy="62" r="9"/><path d="M52 47v30M37 62h30"/></g><path d="M52 50l2.6 9.4L64 62l-9.4 2.6L52 74l-2.6-9.4L40 62l9.4-2.6z" fill="#b2552f" opacity=".7"/><path d="M92 34q5-7 10 0 4-4 7 1M92 34q-3 4-7 2" fill="none" stroke="#a88c5c" stroke-width="1.3" opacity=".8"/>'],
    art: {
      road: lane((L, c, f) => `<line x1="0" y1="0" x2="${f(L)}" y2="0" stroke="#3a2415" stroke-width="10" stroke-linecap="round"/>` + steps(L, 4, (x, i) => `<rect x="${f(x - L / 8 + .5)}" y="${i % 2 ? -3.3 : -3.9}" width="${f(L / 4 - 1)}" height="7.2" rx="2.4" fill="${c}"/><path d="M${f(x - 1.8)} ${i % 2 ? -1.8 : -2.3}h2.6" stroke="#fff" stroke-opacity=".7" stroke-width="1.2" stroke-linecap="round"/>`)),
      town: build(['M5-4V-12.5H9V-1Z', 'M-14 8.6C-14-3-7.5-8.5 0-8.5S14-3 14 8.6Z'], '<circle cx="-1.5" cy="2.8" r="4.7" fill="#ffd766" stroke="#0b0f26" stroke-width="1.3"/><path d="M-1.5-1.9V7.5" stroke="#8a5a14" stroke-width="1"/><circle cx=".3" cy="2.8" r=".8" fill="#0b0f26"/><circle cx="8" cy="3" r="2" fill="#fff3b8" stroke="#0b0f26" stroke-width="1"/><path d="M-10.6 1C-9.4-2.6-7-4.8-4-5.7" fill="none" stroke="#fff" stroke-opacity=".8" stroke-width="1.7" stroke-linecap="round"/>'),
      city: build(['M-16 9.6V3H16V9.6Z', 'M-11.5 3V-3.5H11.5V3Z', 'M-7 -3.5V-9H7V-3.5Z', 'M-2.6-9V-12L0-18.5 2.6-12V-9Z'], '<path d="M-3 9.6V7.4a3 3 0 0 1 6 0V9.6Z" fill="#fff3b8" stroke="#0b0f26" stroke-width="1"/><path d="M-8 .8V-1.4M-4 .8V-1.4M0 .8V-1.4M4 .8V-1.4M8 .8V-1.4M-3.6-5.2V-7M0-5.2V-7M3.6-5.2V-7" stroke="#fff3b8" stroke-width="1.5"/><path d="M-14.6 4.6H-6" stroke="#fff" stroke-opacity=".7" stroke-width="1.3"/>'),
      robber: robber('<path d="M-4-2C-9-12-15-12-17.5-9-14-7-14.5-3-14 2-11 0-8.5 1-7 5L0 8 7 5C8.5 1 11 0 14 2 14.5-3 14-7 17.5-9 15-12 9-12 4-2Z" fill="#8c1717" stroke="#fff4e0" stroke-width="1.9"/><path d="M-15.5-8.8C-12-8-9-4-7 4M15.5-8.8C12-8 9-4 7 4" fill="none" stroke="#4d0808" stroke-width="1.2"/><path d="M-5-10L-7.5-17-2.5-13.5H2.5L7.5-17 5-10C6.5-6 4.5-3.5 4-1 7 3 7 9 3.5 12.5 5.5 14.5 8 14 9.5 12 9.5 17 2 18-2 14.5-7 11-7 3-4-1-4.5-3.5-6.5-6-5-10Z" fill="#c22a1e" stroke="#2a0505" stroke-width="1.3"/><path d="M-3.6-8.8L-1.4-7.6M3.6-8.8L1.4-7.6" stroke="#ffe34d" stroke-width="2"/><path d="M-1.6-3.6h.1M1.6-3.6h.1" stroke="#2a0505" stroke-width="1.6"/><path d="M-2.6 3H2.6M-3 6.4H2.6M-2.4 9.6H2" stroke="#ffb56b" stroke-width="1.5"/>'),
    },
    names: { wood: 'old forest', brick: 'dwarf steel', sheep: 'horses', wheat: 'ale', ore: 'magic rings', desert: 'fire mountain', robber: 'dragon', road: 'stone path', town: 'hill house', city: 'high city' },
  };

  // ---- Block World: all in squares
  const block = {
    id: 'block', name: 'Block World',
    col: ['#68401f', '#b94e42', '#f5f4f3', '#ecbb04', '#2fc1cb', '#c5d29f'], sea: ['#2f56c7', '#24439f'], gold: '#c18206', hidden: ['#3a3f4d', '#4b5161'],
    icon: [
      px(['.kkkkkkkk.', 'kllllllllk', 'klddddddlk', 'kldlllldlk', 'kldlddldlk', 'kldlddldlk', 'kldlllldlk', 'klddddddlk', 'kllllllllk', '.kkkkkkkk.'], { k: '#2b1808', l: '#dcae6c', d: '#a87338' }, 2),
      px(['..........', '.kkkkkkkk.', 'kooookoook', 'kooookoook', 'kkkkkkkkkk', 'kookooookk', 'kookooookk', 'kkkkkkkkkk', 'kooookoook', '.kkkkkkkk.'], { k: '#4a1710', o: '#ff9a7a' }, 2),
      px(['..kkkkkk..', '.kwwwwwwk.', 'kwwwwwwwwk', 'kwwddddwwk', 'dddddddddd', 'kddeddeddk', '.kddddddk.', '.kwdppdwk.', 'kwwwddwwwk', '.kkkkkkkk.'], { k: '#8d8899', w: '#ffffff', d: '#4a4552', e: '#ffe9a8', p: '#e89a9a' }, 2),
      px(['..........', '...kkkkkk.', '..kbbbbbbk', '.kbbhbbhbk', 'kbbhbbhbbk', 'kbhbbhbbbk', 'kbbbbbbbk.', 'kdddddddk.', '.kkkkkkk..', '..........'], { k: '#4b2506', b: '#c9792b', h: '#ffd28c', d: '#8d4b14' }, 2),
      px(['...kkkk...', '..kwwcck..', '.kwwccccdk', 'kwwccccddk', 'kwcccccddk', 'kccccccddk', '.kccccddk.', '..kccddk..', '...kddk...', '....kk....'], { k: '#093b45', w: '#ffffff', c: '#a6fbff', d: '#4fdce8' }, 2),
    ],
    ground: [
      `<g shape-rendering="crispEdges"><path d="M5 0h5v20H5zM10 30h5v25h-5zM0 40h5v30H0zM20 0h5v15h-5zM45 0h5v20h-5zM55 25h5v30h-5zM65 5h5v25h-5zM65 50h5v30h-5zM15 65h5v15h-5zM35 70h5v10h-5zM50 65h5v15h-5z" fill="#4d2d13"/><path d="M15 5h5v20h-5zM0 10h5v20H0zM60 0h5v20h-5zM50 30h5v15h-5zM5 55h5v20H5zM60 60h5v15h-5z" fill="#835530"/></g>`,
      '<path d="M0 10h70M0 25h70M0 40h70M0 55h70M0 70h70M10 10v15M45 10v15M62 25v15M27 25v15M10 40v15M45 40v15M62 55v15M27 55v15M35 70v10M8 70v10" stroke="#8a3229" stroke-width="2.5" shape-rendering="crispEdges"/><g fill="#d06a5c" shape-rendering="crispEdges"><path d="M13 14h6v3h-6zM50 44h6v3h-6zM3 29h6v3H3zM65 29h5v3h-5zM31 60h6v3h-6z"/></g>',
      '<g fill="#dddbe0" shape-rendering="crispEdges"><path d="M5 20h10v5H5zM15 30h5v5h-5zM0 35h5v10H0zM50 20h10v5H50zM60 35h10v5H60zM55 45h5v5h-5zM10 50h5v5h-5zM30 70h10v5H30zM0 60h5v5H0zM65 60h5v10h-5zM45 75h5v5h-5z"/></g>',
      '<g shape-rendering="crispEdges"><path d="M5 20h3v20H5zM14 25h3v25h-3zM0 45h3v20H0zM55 25h3v25h-3zM63 18h3v22h-3zM67 45h3v20h-3zM34 65h3v15h-3zM10 55h3v8h-3zM60 53h3v10h-3z" fill="#b38700"/><path d="M3 16h7v6H3zM12 22h7v5h-7zM53 21h7v6h-7zM61 14h7v6h-7zM32 62h7v5h-7z" fill="#ffe169"/></g>',
      '<g shape-rendering="crispEdges"><path d="M0 20h15v5H0zM5 35h10v5H5zM0 50h10v5H0zM55 20h15v5H55zM50 40h10v5H50zM60 55h10v5H60zM25 70h15v5H25zM0 70h10v5H0z" fill="#1f99a6"/><path d="M5 27h5v5H5zM60 30h5v5h-5zM62 46h5v5h-5zM5 43h5v5H5zM40 64h5v5h-5z" fill="#c9fbff"/></g>',
      px(['..............', '..............', '......gG......', '......gG......', '...gG.gG......', '...gG.gG.gG...', '...gggggG.gG..', '......gGggG...', '......gGgG....', '......gG......', '......gG......', '......gG......', 'ssssssssssssss', 'sSSsssSSSsssSs', 'sssSSsssssSSss', 'SssssssSssssss'], { g: '#4f9a3c', G: '#35722a', s: '#b3c088', S: '#9fac76' }, 5),
    ],
    sky: [120, '<g shape-rendering="crispEdges"><path d="M10 15h20v5H10zM25 20h15v5H25zM75 40h25v5H75zM65 45h15v5H65zM20 80h20v5H20zM35 85h15v5H35zM90 100h20v5H90z" fill="#5f86ea" opacity=".75"/><path d="M60 10h10v5H60zM5 55h10v5H5zM105 70h10v5h-10zM60 105h10v5H60z" fill="#1d3a8c" opacity=".7"/></g>'],
    art: {
      road: lane((L, c, f) => `<g shape-rendering="crispEdges"><rect x="-1" y="-5.4" width="${f(L + 2)}" height="10.8" fill="#eef4ff"/><rect x="0" y="-4.4" width="${f(L)}" height="8.8" fill="#0b0f26"/>` + steps(L, 4, x => { const w = L / 4 - 1.3, a = x - w / 2; return `<rect x="${f(a)}" y="-3.3" width="${f(w)}" height="6.6" fill="${c}"/><rect x="${f(a)}" y="-3.3" width="${f(w)}" height="1.7" fill="#fff" fill-opacity=".5"/><rect x="${f(a)}" y="1.6" width="${f(w)}" height="1.7" fill="#000" fill-opacity=".28"/>`; }) + '</g>'),
      town: build(['M-9 9V-1H-12V-4H-9V-7H-6V-10H6V-7H9V-4H12V-1H9V9Z'], '<g shape-rendering="crispEdges"><path d="M-12-1H12V-2.5H-12Z" fill="#000" fill-opacity=".35"/><path d="M-6-8.5H6V-7H-6Z" fill="#fff" fill-opacity=".55"/><path d="M-1.5 9V2H3V9Z" fill="#5a3413"/><path d="M-7 2H-4V5H-7ZM5 2H7.5V5H5Z" fill="#bff3ff"/></g>'),
      city: build(['M-16 10V-8H-12.5V-5H-10V-8H-6.5V-3H-5V-13H-2V-10H2V-13H5V-3H6.5V-8H10V-5H12.5V-8H16V10Z'], '<g shape-rendering="crispEdges"><path d="M-3 10V3H3V10Z" fill="#5a3413"/><path d="M-12.5-1.5H-10V2H-12.5ZM10-1.5H12.5V2H10ZM-1.3-6H1.3V-2H-1.3Z" fill="#bff3ff"/><path d="M-16 6H-3V7.5H-16ZM3 6H16V7.5H3Z" fill="#000" fill-opacity=".28"/></g>'),
      robber: robber(px(['.wwwwwwwwww.', '.wgggggggGw.', '.wgggGggggw.', '.wggggggGgw.', '.wkkggggkkw.', '.wkrggggrkw.', '.wgggkkgggw.', '.wGgkkkkggw.', 'wwwwwwwwwwww', 'wgtttttttTgw', 'wgttTtttttgw', 'wGtttttTttGw', 'wgtttttttTgw', 'wwwbbbbbbwww', '..wbbwwbbw..', '..wbbwwbbw..', '..wwwwwwww..'], { w: '#f1f4ff', g: '#5fa13f', G: '#417a2a', k: '#10200a', r: '#ff3b30', t: '#256a7c', T: '#1a4e5c', b: '#39327a' }, 2, -12, -17)),
    },
    names: { wood: 'oak logs', brick: 'clay bricks', sheep: 'wool', wheat: 'bread', ore: 'diamonds', desert: 'cactus sand', robber: 'zombie', road: 'block path', town: 'block hut', city: 'block fort' },
  };

  // ---- Night City: neon in the rain
  const N = ol('#0b0c18');
  const night = {
    id: 'night', name: 'Night City',
    col: ['#2dca6a', '#ca103e', '#88ecfe', '#f0f223', '#732bc0', '#4b819e'], sea: ['#14152a', '#0e0f1b'], gold: '#c37700', hidden: ['#2b2d4a', '#3e4166'],
    icon: [
      `<path d="M6.6 2.6h6.8V16a3.4 3.4 0 0 1-6.8 0z" fill="#eafff1" ${N}/><path d="M7.5 8.4c1.7-1.2 3.3 1 5 0V16a2.5 2.5 0 0 1-5 0z" fill="#0c7a3a"/><rect x="5.4" y="1.2" width="9.2" height="2.6" rx="1" fill="#2a2d4a" ${N}/><circle cx="9.2" cy="12" r=".9" fill="#b6ffd0"/><circle cx="11" cy="15" r=".7" fill="#b6ffd0"/>`,
      `<rect x="2" y="2" width="16" height="16" rx="2" fill="#1a1c33" ${N}/><path d="M5 5h4v4h6M5 10v5h5v-3M15 5h-3M13 15h2v-3" fill="none" stroke="#5ff7ff" stroke-width="1.4" stroke-linecap="round" stroke-linejoin="round"/><g fill="#ffe95c"><circle cx="5" cy="5" r="1.2"/><circle cx="15" cy="9" r="1.2"/><circle cx="15" cy="5" r="1"/><circle cx="10" cy="12" r="1.2"/><circle cx="13" cy="15" r="1"/><circle cx="5" cy="10" r="1"/></g>`,
      `<path d="M4.6 4.4C4.6 2 15.4 2 15.4 4.4V16C15.4 18.6 4.6 18.6 4.6 16z" fill="#2d5bd0" ${N}/><ellipse cx="10" cy="4.4" rx="5.4" ry="1.8" fill="#b9c9f2" ${N}/><g stroke="#fff" stroke-width="1.4" stroke-linecap="round"><path d="M10 7.6v7.2M6.9 9.4l6.2 3.6M13.1 9.4l-6.2 3.6"/></g>`,
      `<path d="M12.4 .8L3.4 11.4H8.8L6.6 19.2 16.6 7.8H10.8z" fill="#ff3d9a" ${N}/><path d="M11 3.8L6 10h4.4L9 15" fill="none" stroke="#ffd0e6" stroke-width="1.3" stroke-linecap="round" stroke-linejoin="round"/>`,
      `<path d="M6 1.6v3M10 1.6v3M14 1.6v3M6 15.4v3M10 15.4v3M14 15.4v3M1.6 6h3M1.6 10h3M1.6 14h3M15.4 6h3M15.4 10h3M15.4 14h3" stroke="#0b0c18" stroke-width="2.6" stroke-linecap="round"/><path d="M6 1.6v3M10 1.6v3M14 1.6v3M6 15.4v3M10 15.4v3M14 15.4v3M1.6 6h3M1.6 10h3M1.6 14h3M15.4 6h3M15.4 10h3M15.4 14h3" stroke="#ffd34a" stroke-width="1.2" stroke-linecap="round"/><rect x="4" y="4" width="12" height="12" rx="1.6" fill="#1a1c33" ${N}/><rect x="6.8" y="6.8" width="6.4" height="6.4" rx="1" fill="#ff5fd2"/><path d="M8.2 8.2h2" stroke="#fff" stroke-width="1.2" stroke-linecap="round"/>`,
    ],
    ground: [
      '<g fill="none" stroke="#159a48" stroke-width="2"><path d="M0 24h10l6 8v14l-6 8H0M70 24H60l-6 8v14l6 8h10M35 80V68"/></g><g fill="#c8ffdb"><circle cx="16" cy="38" r="1.6"/><circle cx="54" cy="38" r="1.6"/><circle cx="35" cy="68" r="1.6"/><circle cx="6" cy="39" r="2.6"/><circle cx="64" cy="39" r="2.6"/></g>',
      '<g fill="none" stroke="#7c0322" stroke-width="2.4"><path d="M0 30h8v10h8M0 50h12v8M70 28h-9v9h-7M70 50H58v8M28 80v-8h14v8"/></g><g fill="#ff8ba4"><circle cx="16" cy="40" r="2"/><circle cx="12" cy="58" r="1.8"/><circle cx="54" cy="37" r="2"/><circle cx="58" cy="58" r="1.8"/><circle cx="28" cy="72" r="1.4"/><circle cx="42" cy="72" r="1.4"/></g>',
      '<path d="M0 28h16v22H0M70 28H54v22h16M28 80V68h14v12" fill="none" stroke="#3fb4d0" stroke-width="3.4"/><path d="M0 28h16v22H0M70 28H54v22h16M28 80V68h14v12" fill="none" stroke="#e2fbff" stroke-width="1.1"/><g fill="#3fb4d0"><circle cx="16" cy="39" r="2.6"/><circle cx="54" cy="39" r="2.6"/></g>',
      '<path d="M-2 22L8 32H-2zM-2 42L12 56H4L-2 50zM72 22L62 32H72zM72 42L58 56H66L72 50zM26 80L35 70 44 80z" fill="#1b1c22"/><path d="M18 20l-4 8 5-1-4 9M54 24l-4 8 5-1-4 9" fill="none" stroke="#c2b700" stroke-width="1.7" stroke-linejoin="round"/>',
      '<g fill="#511a8e"><path d="M0 26h14v26H0zM56 22h14v30H56zM26 68h18v12H26z"/></g><g fill="#ff7be0"><path d="M3 30h3v3H3zM9 36h3v3H9zM59 27h3v3h-3zM65 33h3v3h-3zM59 41h3v3h-3z"/></g><g fill="#7df3ff"><path d="M9 30h3v3H9zM3 42h3v3H3zM65 27h3v3h-3zM59 34h3v3h-3zM31 72h3v3h-3zM37 72h3v3h-3z"/></g>',
      '<g fill="#2f566c"><path d="M2 30h16v52H2zM22 14h13v68H22zM38 26h14v56H38zM55 38h13v44H55z"/></g><g fill="#1e3a4b"><path d="M5 35h4v4H5zM11 35h4v4h-4zM5 44h4v4H5zM11 53h4v4h-4zM25 19h3v4h-3zM30 28h3v4h-3zM25 64h3v4h-3zM42 32h3v4h-3zM47 64h3v4h-3zM58 44h3v4h-3zM63 53h3v4h-3zM58 62h3v4h-3z"/></g><path d="M30 64h3v4h-3z" fill="#ffd34a"/>',
    ],
    sky: [100, '<path d="M0 12.5H100M0 37.5H100M0 62.5H100M0 87.5H100M12.5 0V100M37.5 0V100M62.5 0V100M87.5 0V100" stroke="#ff3da6" stroke-opacity=".24" stroke-width="1"/><g stroke="#62efff" stroke-opacity=".5" stroke-width="1.1" stroke-linecap="round"><path d="M20 20l-2 8M52 8l-2 8M78 46l-2 8M30 70l-2 8M92 80l-2 8M58 52l-2 8"/></g>'],
    art: {
      road: lane((L, c, f) => `<g stroke-linecap="round"><line x1="0" y1="0" x2="${f(L)}" y2="0" stroke="${c}" stroke-opacity=".4" stroke-width="13"/>` + bar(L, c, f) + `<line x1="1" y1="0" x2="${f(L - 1)}" y2="0" stroke="#fff" stroke-opacity=".9" stroke-width="1.3"/></g>`),
      town: build(['M-11 9V-3.5C-11-8.5-7-10.5 0-10.5S11-8.5 11-3.5V9Z'], '<rect x="-7.8" y="-6" width="15.6" height="5.6" rx="2.4" fill="#8ff6ff" stroke="#0b0f26" stroke-width="1.1"/><path d="M-5-3.4H1" stroke="#fff" stroke-width="1.5" stroke-linecap="round"/><path d="M-2.6 9V2.6H2.6V9Z" fill="#15172b"/><path d="M-8.6 3.5V7M8.6 3.5V7" stroke="#ffe95c" stroke-width="1.9" stroke-linecap="round"/>'),
      city: build(['M-16 10V-5L-8-8V10Z', 'M8 10V-10H16V10Z', 'M-.8-13V-19H.8V-13Z', 'M-7 10V-10L0-15 7-10V10Z'], '<path d="M-3.6-7.5V7M0-9.5V7M3.6-7.5V7" stroke="#8ff6ff" stroke-width="1.7" stroke-dasharray="2.6 1.6"/><path d="M-12-2.5V7M12-6.5V7" stroke="#ffe95c" stroke-width="2.2" stroke-dasharray="2.2 2"/>'),
      robber: robber('<path d="M-11-6L-4 1M11-6L4 1M-11 11L-4 4M11 11L4 4" stroke="#eef1ff" stroke-width="5"/><path d="M-11-6L-4 1M11-6L4 1M-11 11L-4 4M11 11L4 4" stroke="#1a1c2c" stroke-width="2.8"/><g fill="#1a1c2c" stroke="#eef1ff" stroke-width="1.7"><ellipse cx="-11.5" cy="-7.5" rx="5.6" ry="2.8"/><ellipse cx="11.5" cy="-7.5" rx="5.6" ry="2.8"/><ellipse cx="-11.5" cy="11" rx="5.6" ry="2.8"/><ellipse cx="11.5" cy="11" rx="5.6" ry="2.8"/><path d="M-7.5-2.5L-4-7H4L7.5-2.5V6L4 11H-4L-7.5 6Z"/></g><circle cx="0" cy="2" r="4.3" fill="#ff2450" stroke="#ffb4c2" stroke-width="1"/><circle cx="-1.2" cy=".8" r="1.3" fill="#fff"/>'),
    },
    names: { wood: 'bio-gel', brick: 'circuits', sheep: 'coolant', wheat: 'power', ore: 'chips', desert: 'blackout block', robber: 'rogue drone', road: 'light rail', town: 'pod', city: 'skyscraper' },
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

  const LIST = [wizard, battle, quest, block, night, deep, stars];
  LIST.forEach(T => { T.defs = defs(T); T.xdefs = xdefs(T); T.title = s => title(T, s); });
  root.CatanThemes = LIST;
})(typeof window !== 'undefined' ? window : globalThis);
