// The picture of each game on the first screen and on its own menu (Tim 2026-12-29: "the expansion decision at the very
// beginning with rules and different themes"). Original art, drawn here; colours of the pages: css/editions.css.
// CatanScene(key) -> an svg that fills its box. key: '' = base game, 'sea', 'ck', 'tb', 'ep', 'sea+ck'.
(function (root) {
  'use strict';
  let uid = 0;
  const sky = (id, a, b, c) => `<linearGradient id="${id}" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="${a}"/><stop offset=".6" stop-color="${b}"/><stop offset="1" stop-color="${c}"/></linearGradient>`;
  const house = (x, y, s, wall, roof) => `<g transform="translate(${x} ${y}) scale(${s})"><path d="M0 0h16v-11H0z" fill="${wall}"/><path d="M16 0h7v-9l-3-5-4 3z" fill="#000" opacity=".22"/><path d="M-2-10L8-20l10 10z" fill="${roof}"/><path d="M6 0v-6h4v6z" fill="#3a2414"/></g>`;
  const tree = (x, y, s, c) => `<g transform="translate(${x} ${y}) scale(${s})"><path d="M-1.5 0h3v5h-3z" fill="#4a3018"/><path d="M0-22l8 12H4l7 10h-22l7-10h-4z" fill="${c}"/></g>`;
  const palm = (x, y, s) => `<g transform="translate(${x} ${y}) scale(${s})"><path d="M0 0c1-8 0-14 4-20" fill="none" stroke="#7a5228" stroke-width="2.6" stroke-linecap="round"/><path d="M4-20c-7-5-12-2-14 2 5-2 9-2 14-2zm0 0c7-5 12-2 14 2-5-2-9-2-14-2zm0 0c-5 0-9 5-8 10 2-4 5-7 8-10zm0 0c5 0 9 5 8 10-2-4-5-7-8-10zm0 0c0-5 3-8 7-8-3 2-5 5-7 8z" fill="#2f8f55"/></g>`;
  const ship = (x, y, s, sail, mark) => `<g transform="translate(${x} ${y}) scale(${s})"><path d="M-20 0h42c-2 7-6 11-11 11h-20c-6 0-10-5-11-11z" fill="#6b3f1f"/><path d="M-20 0h42l-.8 2.6h-40.5z" fill="#a8703a"/><path d="M1 0v-36" stroke="#4a2c14" stroke-width="2"/><path d="M-14-6c5-8 5-18 1-26h13v26zM3-32c9 5 14 15 15 26H3z" fill="${sail}"/><path d="M3-32c9 5 14 15 15 26H3z" fill="#000" opacity=".1"/>${mark || ''}<path d="M1-36l9 3-9 3z" fill="#d8433a"/></g>`;
  const waves = (y, c, o) => `<path d="M-10 ${y}q10-5 20 0t20 0 20 0 20 0 20 0 20 0 20 0 20 0 20 0 20 0 20 0" fill="none" stroke="${c}" stroke-width="1.8" opacity="${o}" stroke-linecap="round"/>`;
  const castle = (x, y, s, a, b, flag) => `<g transform="translate(${x} ${y}) scale(${s})"><path d="M-32 0v-26h5v5h5v-5h5v5h5v-5h24v5h5v-5h5v5h5v-5h5v26z" fill="${b}"/>
    <path d="M-15 0v-44h4v5h5v-5h5v5h5v-5h5v5h5v-5h4v44z" fill="${a}"/><path d="M-40 0v-36h4v4h4v-4h4v4h4v-4h4v36zM20 0v-36h4v4h4v-4h4v4h4v-4h4v36z" fill="${a}"/>
    <path d="M9 0v-44h9v44zM34 0v-36h6v36zM-26 0v-36h6v36z" fill="#000" opacity=".16"/><path d="M-6 0v-10a7 7 0 0 1 14 0v10z" fill="#24141a"/><path d="M-32-24h4v7h-4zM28-24h4v7h-4zM-1-31h4v8h-4z" fill="#ffd98a"/>
    <path d="M1-44v-16M-30-36v-12M30-36v-12" stroke="#2a1a20" stroke-width="1.6"/><path d="M1-60l14 4-14 5zM-30-48l10 3-10 4zM30-48l10 3-10 4z" fill="${flag}"/></g>`;
  const shield = (x, y, s, a, b) => `<g transform="translate(${x} ${y}) scale(${s})"><path d="M-16-18c6 0 11-2 16-6 5 4 10 6 16 6 0 20-4 32-16 40-12-8-16-20-16-40z" fill="#e9e2d2" stroke="#2a1a20" stroke-width="2"/><path d="M-12-14c5-.5 8-2 12-5v36c-9-7-12-17-12-31z" fill="${a}"/><path d="M12-14c-5-.5-8-2-12-5v36c9-7 12-17 12-31z" fill="${b}"/></g>`;
  const hex = (x, y, r, f, o) => `<path transform="translate(${x} ${y})" d="M0 ${-r}l${r * .866} ${r / 2}v${r}l${-r * .866} ${r / 2}l${-r * .866} ${-r / 2}v${-r}z" fill="${f}" opacity="${o == null ? 1 : o}"/>`;
  const stars = [[14, 14], [36, 30], [58, 10], [88, 22], [112, 9], [146, 26], [168, 12], [188, 32], [24, 46], [128, 38], [72, 40], [180, 52]].map(([x, y], i) => `<circle cx="${x}" cy="${y}" r="${i % 3 ? .8 : 1.3}" fill="#fff" opacity="${i % 2 ? .6 : .9}"/>`).join('');
  const SCENE = {
    '': i => `<defs>${sky(i, '#f0a94e', '#f7cf83', '#fbe6b4')}</defs><path fill="url(#${i})" d="M0 0h200v120H0z"/><circle cx="146" cy="36" r="13" fill="#fff3cf"/>
      <path d="M0 66l26-24 18 16 26-30 30 34 20-16 28 22 24-16 28 18v50H0z" fill="#8d7f8f"/><path d="M70 28l11 13-8 3-6-5-7 4zM26 42l8 8-7 2-9-3z" fill="#f6efe6"/>
      <path d="M0 78c30-12 62-12 98-2s70 4 102-6v50H0z" fill="#5f9a45"/><path d="M0 96c40-14 84-10 120-4s56 0 80-6v34H0z" fill="#d9a93a"/>
      ${[8, 22, 36, 50, 64, 152, 166, 180, 194].map(x => `<path d="M${x} 112v-9m0 3l-3-3m3 3l3-3m-3 7l-3-3m3 3l3-3" stroke="#8a6414" stroke-width="1.3" fill="none"/>`).join('')}
      <path d="M96 120c-2-12 14-16 10-26s-14-10-10-16" fill="none" stroke="#f3e0b0" stroke-width="5" stroke-linecap="round"/>
      ${tree(20, 82, .8, '#2f6b35')}${tree(32, 85, 1, '#2a6231')}${tree(178, 80, .95, '#2f6b35')}${tree(190, 83, .75, '#2a6231')}${house(72, 90, 1.05, '#f0dcc0', '#c4412f')}${house(114, 92, 1.3, '#f0dcc0', '#2f6db8')}`,
    sea: i => `<defs>${sky(i, '#3aa7c9', '#8fdbe0', '#e4f7ea')}${sky(i + 'w', '#1c8fa6', '#13708c', '#0c4d68')}</defs><path fill="url(#${i})" d="M0 0h200v120H0z"/><circle cx="40" cy="24" r="11" fill="#fff6cf"/>
      <path d="M120 22c4-6 13-6 16 0 6-2 10 2 9 6h-31c-1-4 2-7 6-6zM66 14c3-4 9-4 11 0 4-1 7 1 7 4H60c-1-3 2-5 6-4z" fill="#fff" opacity=".8"/>
      <path d="M126 62c8-14 22-20 34-14s18 8 32 14z" fill="#3f9a5b"/><path fill="url(#${i}w)" d="M0 60h200v60H0z"/><path d="M120 62c18-5 54-5 74 0-12 6-60 6-74 0z" fill="#ecd28e"/>${palm(150, 60, .95)}${palm(168, 61, .7)}
      ${waves(74, '#bff1f0', .5)}${waves(88, '#bff1f0', .35)}<path d="M-6 108c16-10 44-10 58 0 6 4 6 12 6 12H-6z" fill="#ecd28e"/>${palm(20, 106, 1.25)}<circle cx="38" cy="108" r="3" fill="#ffc933"/><circle cx="44" cy="110" r="2.4" fill="#ffd95c"/>
      ${ship(92, 86, 1.35, '#fff7e6')}${waves(104, '#d8fbf6', .55)}`,
    ck: i => `<defs>${sky(i, '#3b1730', '#9c3140', '#f09a55')}</defs><path fill="url(#${i})" d="M0 0h200v120H0z"/><circle cx="48" cy="58" r="14" fill="#ffd08a" opacity=".9"/>
      <path d="M0 82l34-22 26 16 34-26 40 28 30-16 36 20v38H0z" fill="#4c1f33"/><path d="M0 98c40-14 80-16 116-12s62 6 84 0v34H0z" fill="#2c1522"/>
      ${castle(120, 92, 1.25, '#c9b8a8', '#a3907f', '#ffc64a')}${shield(40, 88, 1.05, '#c8323f', '#f0b354')}<path d="M22 112l38-46m-4-2l7 5M58 112L20 66m4-2l-7 5" stroke="#d9d3c6" stroke-width="0"/>`,
    tb: i => `<defs>${sky(i, '#6fc3e6', '#c5ebdc', '#eef7d2')}</defs><path fill="url(#${i})" d="M0 0h200v120H0z"/><path d="M0 60c26-16 54-16 82-4s70 8 118-8v72H0z" fill="#6cae50"/><path d="M0 76c40-12 70-4 110-4s60-8 90-10v58H0z" fill="#4c9142"/>
      <path d="M150 57c-10 5 4 11-14 19s-70 14-76 44h72c2-20 42-24 40-42-1-10-18-13-22-21z" fill="#3b9fd1"/><path d="M86 108q8-4 16 0t16 0M112 90q7-3 14 0t14 0" fill="none" stroke="#c8f0ff" stroke-width="1.8" stroke-linecap="round" opacity=".8"/>
      <path d="M62 92c22-22 74-22 98 0v8h-14c-6-14-20-18-35-18s-30 4-36 18H62z" fill="#a8703f"/><path d="M60 91c22-23 78-23 102 0" fill="none" stroke="#7a4b24" stroke-width="4" stroke-linecap="round"/><path d="M78 82v-9M96 76v-9M126 76v-9M144 82v-9M78 74c18-9 48-9 66 0" fill="none" stroke="#7a4b24" stroke-width="2.6"/>
      ${tree(18, 80, 1.1, '#2e7038')}${tree(32, 86, .85, '#357a3e')}${house(36, 104, 1.05, '#f3e2c4', '#d8842c')}${tree(184, 78, 1, '#2e7038')}
      <g transform="translate(176 104) rotate(-24)"><path d="M-15 0c7-9 19-9 25 0-6 9-18 9-25 0z" fill="#ffb84a"/><path d="M9 0l10-7v14z" fill="#f08f2e"/><circle cx="-8" cy="-1.6" r="1.5" fill="#3a2414"/></g>`,
    ep: i => `<defs>${sky(i, '#1a1446', '#4a3390', '#c07ab8')}${sky(i + 'w', '#3b2f7e', '#251f5c', '#15123a')}</defs><path fill="url(#${i})" d="M0 0h200v120H0z"/>${stars}
      <path fill="url(#${i}w)" d="M0 70h200v50H0z"/>${hex(166, 66, 17, '#8a7bd0', .55)}${hex(137, 66, 17, '#a294e0', .4)}${hex(151.5, 92, 17, '#8a7bd0', .4)}${hex(180.5, 92, 17, '#a294e0', .55)}
      ${[[166, 72], [137, 72], [151.5, 98], [180.5, 98]].map(([x, y]) => `<text x="${x}" y="${y}" dy="6.5" text-anchor="middle" font-family="Georgia,serif" font-weight="700" font-size="17" fill="#fff" opacity=".85">?</text>`).join('')}
      <g transform="translate(34 34)"><circle r="17" fill="none" stroke="#ffe0a3" stroke-width="1.4" opacity=".7"/><path d="M0-23L4-4 0 0l-4-4zM0 23l4-19L0 0l-4 4zM-23 0l19-4L0 0l-4 4zM23 0L4-4 0 0l4 4z" fill="#ffe0a3"/><path d="M0-23L4-4 0 0z" fill="#e0533f"/></g>
      ${waves(82, '#cdbcff', .35)}${ship(84, 90, 1.35, '#ffe9c2')}${waves(108, '#cdbcff', .45)}`,
    'sea+ck': i => `<defs>${sky(i, '#20315e', '#7c4a78', '#f0a06a')}${sky(i + 'w', '#1f6f8a', '#164f6c', '#0d3048')}</defs><path fill="url(#${i})" d="M0 0h200v120H0z"/><circle cx="64" cy="50" r="12" fill="#ffd9a0"/><path fill="url(#${i}w)" d="M0 66h200v54H0z"/>
      <path d="M92 74c10-14 84-14 100 0-20 9-84 9-100 0z" fill="#3c7a4c"/>${castle(142, 70, .95, '#d0c2b4', '#a8988a', '#ffc64a')}${waves(82, '#c7eef0', .4)}${ship(46, 88, 1.3, '#fff1dc')}${waves(104, '#c7eef0', .5)}`,
  };
  const art = key => { const i = 'ed' + (++uid); return `<svg class="ed-art" viewBox="0 0 200 120" preserveAspectRatio="xMidYMid slice" aria-hidden="true">${(SCENE[key] || SCENE[''])(i)}</svg>`; };
  root.CatanScene = art;
})(window);
