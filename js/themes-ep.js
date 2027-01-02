// Explorers & Pirates in the drawn themes (Tim 2027-01-02: "for all the unique themes, make different artwork and everything shown to match the theme"):
// crews, settlers, cargo ships, spice, hideouts, villages, the trade island and the unexplored tiles. Loaded after js/themes-tb.js (its drawing tools, its fish,
// anchors and number plates), before js/themes.js; adds to each theme what js/x/ep-ui.js asks for. Our own drawings only.
// Measures: icons 20 x 20; a hull's deck lies at y 0 in a board with a radius of 40; a tile stands round 0,0 in 70 x 80.
// A crew is drawn for every player: its clothes are #3f7fc4, once, and ep-ui.js puts the player's colour there.
(function (root) {
  'use strict';
  const { INK, f, l, o, e, both, star, J, crisp, box, body, px } = root.CatanThemeDraw, K = root.CatanThemeKit, ME = '#3f7fc4';
  const themeOf = id => (root.CatanThemes || []).find(T => T.id === id);
  // a crew: the player's colour as broad shoulders, a smaller head above
  const crew = (head, over = '') => { const H = rim => `<g transform="translate(1.700,-.4) scale(.83)">${body(head, over, 1.300, rim)}</g>`; return H(3.400) + body([['M1.400 19.200C1.200 12.400 4.400 9.800 10 9.800S18.800 12.400 18.600 19.200Z', ME]], '', 1.200, 3) + H(0); };
  const mesh = (rope, over = '') => J(l('M2.600 5Q10 9 17.400 5C17 12 14 17.600 10 17.600S3 12 2.600 5Z', INK, 3.200) + l('M2.600 5Q10 9 17.400 5C17 12 14 17.600 10 17.600S3 12 2.600 5ZM4 9.600Q10 13 16 9.600M5.800 13.600Q10 16 14.200 13.600M7 6.600L8.800 17.400M13 6.600L11.200 17.400', rope, 1.400) + over);
  // the trade island: its shore and ground, then what stands on it
  const isle = (shore, ground, art) => [shore, f('M0-31L27-15.500V15.500L0 31-27 15.500V-15.500Z', ground, 1.200) + art];

  const ALL = {
    // ============================================================ Wizard School
    wizard: {
      fog: [['#24346e', '#4a63b0', '#dbe7ff'], ['#5c2b62', '#8f5496', '#ffe1f5']], village: ['#7d5a3c', l('M-30-22h8M-4-31h9M17-24h10M-31 9h7M20 12h9M-12 31h9M10 29h7', '#a87d55', 2.400) + star(-26, -6, 2.600, '#ffe08a') + star(27, -3, 2.200, '#ffe08a')],
      hull: [['M-18 0H13C14-3.500 16.500-5.500 19-6 18.500 5 13 11.500 7 11.500H-8C-13 11.500-17.500 7-18 0Z'], l('M-15.600 4H13.600', '#fff', 1.300, ' stroke-opacity=".75"') + star(0, 7.600, 2.700, '#ffe08a', .7)],
      ico: {
        crew: crew([['M10 2.600A5 5 0 1 1 9.900 2.600Z', '#f2c79a']], f('M4.600 8.400C3.400 2.800 7 1 10 1S16.600 2.800 15.400 8.400C14.400 6.400 13.400 5.400 11.800 5 9 6.400 6.200 6 4.600 8.400Z', '#7a4526', .9) + l('M5.600 12.800Q10 14.800 14.400 12.800', INK, 3.400) + l('M5.600 12.800Q10 14.800 14.400 12.800', '#ffe08a', 1.900)),
        spice: body([['M6.400 6.400C2 9 1.800 18 6 18.200H14C18.200 18 18 9 13.600 6.400L15.600 2.600 12.200 3.600 10 2.200 7.800 3.600 4.400 2.600Z', '#8a3f9c']], l('M6 6.600H14', '#ffe08a', 1.800) + star(10, 12.600, 4, '#ff9a3d', .7) + o(5.400, 14.600, .8, '#ffd9a0') + o(14.400, 15, .8, '#ffd9a0')),
        lair: body([['M3.600 18.600L4.800 10.800 2.200 11.200 5.400 5.600 8 6.200 8.600 2.600 11 2.400 10.800 5 15.400 4.400 18.200 10.400 15.800 10.200 16.600 18.600Z', '#4a3550']], f('M2.200 11.200L5.400 5.600 15.400 4.400 18.200 10.400 10 11.600Z', '#2c1f3a', .7) + f('M8.200 18.600V14.400L10 13 11.800 14.400V18.600Z', '#15100d', .6) + f('M5.600 12.800H7.400V15H5.600ZM12.900 12.600H14.700V14.800H12.900Z', '#9dff7a', .6) + o(10.200, 8.200, 1.300, '#9dff7a', .6), .8, 2),
        wind: body([['M13.400 7.800L17 2.800 18.200 3.800 14.600 8.800Z', '#8a5226'], ['M13 7.200L15 9C13.600 14 9 17.800 2 18.200 2.800 11.800 7.400 7.800 13 7.200Z', '#e0a13c']], l('M12 10L5 16M10.400 9.400L4.600 13.600M12.400 12L8 15.800', '#8a5226', 1) + l('M12 7L15.200 10', '#c0392b', 1.700)),
        guard: body([['M10 1.400L12 3 17.600 2.600V9.600C17.600 14 14.600 16.800 10 18.800 5.400 16.800 2.400 14 2.400 9.600V2.600L8 3Z', '#8f6fe0']], f('M4 4.600L8 4.800 10 3.400 12 4.800 16 4.600V9.600C16 13.200 13.600 15.400 10 17 6.400 15.400 4 13.200 4 9.600Z', '#f3eeff', .7)),
        sale: J(both('M10 4V16.400M6 17h8M3.600 6Q10 3.400 16.400 6', '#ffd866', 1.500) + f('M1 11.600L3.600 6 6.200 11.600Q3.600 14.400 1 11.600ZM13.800 11.600L16.400 6 19 11.600Q16.400 14.400 13.800 11.600Z', '#c9b6ff', 1) + star(10, 3, 2.700, '#ffe08a', .7)),
        net: mesh('#d9c9ff', star(4, 3.600, 2.400, '#ffe08a', .6) + star(16, 3.600, 2.400, '#ffe08a', .6)),
      },
      guild: isle('#c9b074', '#5f7f58', f('M-17 18V-5L0-18 17-5V18Z', '#d8d2ea', 1.400) + f('M-21-3L0-21 21-3 17-9 9-17 0-25-9-17-17-9Z', '#4a3a8f', 1.400) + f('M-11 18V3H-3V18ZM3 18V3H11V18Z', '#5a2f1a', 1.100) + f('M-13 3H13L10-3H-10Z', '#c0392b', 1.100) + l('M-5-3V3M5-3V3', '#ffe08a', 2) + star(0, -9, 3.800, '#ffe08a', .8) + f('M-24 18V11H-17V18ZM17 18V13H24V18Z', '#8a5226', 1)),
      names: { 'port town': 'ferry cottage', settler: 'young wizard', crew: 'apprentice', 'pirate hideout': 'haunted shack', 'trade island': 'wizard market', 'gold field': 'goblin coin field', 'wind village': 'broom village', 'lookout village': 'house shield village', 'trading village': 'potion scales village', spice: 'magic herbs' },
    },

    // ============================================================ Star Battles
    battle: {
      fog: [['#1c3352', '#3f678f', '#d4ecff'], ['#4d2338', '#85425e', '#ffd9e4']], village: ['#6d6250', l('M-34-20H-18L-12-26H12L18-20H34M-34 20H-18L-12 26H12L18 20H34', '#8f826a', 2.200) + [[-27, 0], [27, 0]].map(q => o(q[0], q[1], 2.400, '#ffc83a', .8)).join('')],
      hull: [['M19 3.600L12 0H-17L-19 3V8.500L-14.500 11.500H9Z'], l('M-13 4H8M-13 7.600H4', '#fff', 1.300, ' stroke-opacity=".75"') + f('M9.600 2.600H13L15.400 4.400H9.600Z', '#a8f0ff', .8) + l('M-20.500 3.600V8', '#57e6ff', 2.600)],
      ico: {
        crew: crew([['M4.800 10.400C4.400 4.600 6.600 2 10 2S15.600 4.600 15.200 10.400L13.400 13H6.600Z', '#eef2f8']], f('M5.800 6.400H14.200L13.600 9.600 11 10.400H9L6.400 9.600Z', '#ff9a2e', .9) + l('M7.600 7.800H9.400', '#fff', 1) + l('M10 2V4.600', '#c0392b', 1.800)),
        spice: body([['M5 5.400H15V14.600H5Z', '#ff8a1f']], f('M3.800 2.400H16.200V5.800H3.800ZM3.800 14.200H16.200V17.600H3.800Z', '#59647a', 1) + l('M7.400 12.600Q8.600 9.600 10 11T12.800 8.400', '#ffe3a0', 1.500) + o(7.600, 7.800, .9, '#ffe3a0') + l('M6.600 4.100H10M6.600 15.900H10', '#aab4c4', 1)),
        lair: body([['M1.400 18.600L4 10.200H16L18.600 18.600Z', '#4d4440'], ['M4.600 10.200C4.600 4.400 15.400 4.400 15.400 10.200Z', '#6b5f58']], f('M10.200 18.600V13H15V18.600Z', '#15100d', .7) + l('M11.400 15.600H13.800', '#ff5347', 1.100) + f('M4.800 13H7.800V15.200H4.800Z', '#ffc83a', .6) + l('M6.400 9.400C6.600 7.600 8 6.800 9.600 6.600', '#8f8178', 1.100) + l('M14 6V1.800', INK, 1) + o(14, 1.600, 1, '#ff5347', .5), .8, 2),
        wind: body([['M8 4.600H16.400L18.400 7V13L16.400 15.400H8Z', '#aab4c4']], f('M8 5.400L4.600 4V16L8 14.600Z', '#59647a', 1) + f('M4.600 5.600L.8 10 4.600 14.400Z', '#57e6ff', .8) + l('M10.600 7.400H15.400M10.600 10H15.400M10.600 12.600H15.400', '#4c5668', 1.200)),
        guard: body([['M10 1.400L17 4.600V11.600L10 18.600 3 11.600V4.600Z', '#2f9fd0']], f('M10 3.200L15.500 5.700V11L10 16.500 4.500 11V5.700Z', '#eefbff', .7)),
        sale: body([['M4.400 1.800H15.600V18.200H4.400Z', '#59647a']], f('M6 3.600H14V11.400H6Z', '#14202e', .7) + l('M7.400 6H12L10.800 4.800M12.600 9H8L9.200 10.200', '#57e6ff', 1.100) + [[7.400, 14], [10, 14], [12.600, 14]].map((q, i) => o(q[0], q[1], 1, ['#ff5347', '#ffc83a', '#7dff8a'][i])).join('') + l('M7.400 16.400H12.600', '#aab4c4', 1)),
        net: mesh('#8fe9ff', o(2.800, 4.800, 1.900, '#ff8a1f', .9) + o(17.200, 4.800, 1.900, '#ff8a1f', .9)),
      },
      guild: isle('#8f97a8', '#565f70', f('M-22 18L-17-2H17L22 18Z', '#aab4c6', 1.400) + f('M-13-2C-13-17 13-17 13-2Z', '#dfe6f0', 1.400) + f('M-8 18V7H8V18Z', '#1d212c', 1.200) + l('M-5 11H5M-5 15H5', '#ffc83a', 1.700) + l('M-16 4H-10M10 4H16M-7-7H7', '#57e6ff', 2.200) + l('M0-13V-24', INK, 2) + f('M0-25L11-21.500 0-18Z', '#ff8a1f', 1.100) + f('M-28 18V11H-20V18ZM20 18V9H28V18Z', '#ffc83a', 1.100)),
      names: { 'port town': 'landing base', settler: 'outpost kit', crew: 'pilot', 'pirate hideout': 'smuggler bunker', 'trade island': 'trade station', 'gold field': 'ingot field', 'wind village': 'engine village', 'lookout village': 'shield village', 'trading village': 'terminal village', spice: 'glow dust' },
    },

    // ============================================================ Ring Quest
    quest: {
      fog: [['#40656f', '#7099a3', '#e6fbff'], ['#7a464c', '#ad757a', '#ffe9e4']], village: ['#8a9a4f', l('M-30-20q4-4 8 0M-4-31q4-4 8 0M19-22q4-4 8 0M-31 10q4-4 8 0M21 12q4-4 8 0M-12 31q4-4 8 0M8 30q4-4 8 0', '#b9c77a', 2) + [[-27, -6], [27, -4], [0, 33]].map(q => o(q[0], q[1], 1.700, '#fff6df')).join('')],
      hull: [['M-19-9C-14-9-13.500 0-9 0H8C13 0 13.500-7 15.500-11 18.500-12.500 20.500-10 17.800-8.500 17.500 4 13 11.500 5 11.500H-4C-12 11.500-17 4-19-9Z'], l('M-11.500 5Q0 9 12 5', '#fff', 1.300, ' stroke-opacity=".75"') + o(15.800, -9.800, .9, INK)],
      ico: {
        crew: crew([['M10 3A4.700 4.700 0 1 1 9.900 3Z', '#f0c294']], [[6, 6, 2.300], [7.600, 3.400, 2.300], [10.400, 2.600, 2.400], [13, 3.800, 2.300], [14.200, 6.400, 2]].map(q => o(q[0], q[1], q[2], '#8a4f22', .7)).join('') + f('M7.800 4.600H12.800V6.200H7.800Z', '#8a4f22', 0) + f('M10 11.400L12 14 10 16.800 8 14Z', '#9fd06a', .8)),
        spice: body([['M8.800 12.600C4 12.600 1.600 8.600 2.200 3.400 6.400 4.400 9 7.400 8.800 12.600ZM11.200 12.600C16 12.600 18.400 8.600 17.800 3.400 13.600 4.400 11 7.400 11.200 12.600Z', '#8fae4a'], ['M10 12.600C6.800 9.400 7 4.800 10 1.400 13 4.800 13.200 9.400 10 12.600Z', '#a9c85f'], ['M8.400 12H11.600L14 18.600H6Z', '#7d9a3f']], l('M10 4V11.600M4 5.400L8 10.600M16 5.400L12 10.600M9.400 14.400L8.600 18M10.600 14.400L11.400 18', '#55702a', 1) + l('M7.600 12.800H12.400', INK, 3.400) + l('M7.600 12.800H12.400', '#e08a3c', 1.900)),
        lair: body([['M1.200 18.600L3.400 9.600 6.600 7.400 8 3 11 5.200 13.600 2.600 15 8 17.400 10 18.800 18.600Z', '#5a5048']], f('M5.800 18.600C5.400 12 7.400 10.200 10 10.200S14.600 12 14.200 18.600Z', '#15100d', .7) + f('M6.600 11.800L7.600 14.200 8.600 10.800ZM11.400 10.800L12.400 14.200 13.400 11.800Z', '#efe3cd', .5) + o(8.600, 15.400, .8, '#ffcf3a') + o(11.400, 15.400, .8, '#ffcf3a') + l('M4.200 9.400V5.400M16 9V5', INK, 1) + f('M4.200 5.800C2.800 4.400 4 3.400 4.200 2 5.600 3.400 5.600 4.800 4.200 5.800ZM16 5.400C14.600 4 15.800 3 16 1.600 17.400 3 17.400 4.400 16 5.400Z', '#ff9a2e', .5), .8, 2),
        wind: body([['M2 18.200C4 9 9 3 18.200 1.800 18 9 13 14.600 6.600 14.400Z', '#f4efe0']], l('M2.600 17.600C6.400 11.600 10.400 7.600 15.600 4.400', '#7a5a34', 1.200) + l('M8 11.400L7.600 7.600M10.600 8.800L10.600 5M9.600 10L13.800 11M12.400 7.200L16 7.400', '#b9a67c', 1.100)),
        guard: body([['M10 1.400A8.600 8.600 0 1 0 10.100 1.400Z', '#a8713d']], o(10, 10, 6.600, '#f7ebcd', .8) + [0, 1, 2, 3, 4, 5].map(i => o(+(10 + 7.600 * Math.cos(i * Math.PI / 3)).toFixed(1), +(10 + 7.600 * Math.sin(i * Math.PI / 3)).toFixed(1), .8, '#ffe3a0')).join('')),
        sale: J(both('M10 3V16.400M6 17h8M3.600 5.600H16.400', '#a8713d', 1.700) + f('M1 11.400L3.600 5.600 6.200 11.400Q3.600 14.200 1 11.400ZM13.800 11.400L16.400 5.600 19 11.400Q16.400 14.200 13.800 11.400Z', '#e0c08a', 1) + o(10, 2.800, 1.600, '#ffc531', .8)),
        net: mesh('#e0c08a', o(2.800, 4.800, 1.900, '#b9652f', .9) + o(17.200, 4.800, 1.900, '#b9652f', .9)),
      },
      guild: isle('#d9c28a', '#7f9a5a', f('M-20 18V0H20V18Z', '#e6d3a8', 1.400) + f('M-25 1L-15-16H15L25 1Z', '#a9743a', 1.400) + l('M-19-5H19M-16-11H16M-9-16L-12 1M0-16V1M9-16L12 1', '#7d5226', 1.200) + f('M-7 18V11A7 7 0 0 1 7 11V18Z', '#5f7f3a', 1.200) + o(3.600, 12, 1, '#ffc531') + [-14, 14].map(x => o(x, 9, 3.400, '#fff0b0', 1.100)).join('') + l('M15-16V-27', INK, 1.800) + f('M15-27L26-23.500 15-20Z', '#9b2402', 1) + o(-23, 16, 3.600, '#96602f', 1) + o(24, 16, 3.600, '#96602f', 1)),
      names: { 'port town': 'haven', settler: 'homestead', crew: 'halfling', 'pirate hideout': 'raider cave', 'trade island': 'market hall', 'gold field': 'dwarf gold field', 'wind village': 'feather village', 'lookout village': 'round shield village', 'trading village': 'market village', spice: 'herb bundle' },
    },

    // ============================================================ Block World
    block: {
      fog: [['#53669c', '#7c90c9', '#f0f5ff'], ['#6a2f7a', '#9a55ab', '#ffe4ff']], village: ['#b98a52', crisp(f('M-35-30h15v4h-15zM-5-35h15v4h-15zM20-28h15v4h-15zM-35 10h10v4h-10zM22 14h13v4h-13zM-15 30h12v4h-12zM8 32h14v4h-14z', '#8a5e30', 0) + f('M-30-12h5v5h-5zM26-8h5v5h-5z', '#ffd028', 0))],
      hull: [[box(-18, 0, 36, 6) + box(-14, 6, 28, 5.500)], crisp(f('M-18 0h36v1.800h-36z', '#fff', 0) + f('M-14 9h28v2.500h-28z', '#000', 0).replace('/>', ' opacity=".35"/>') + f('M-9 3h4v2.400h-4zM-2 3h4v2.400h-4zM5 3h4v2.400h-4z', INK, 0))],
      ico: {
        crew: px(['..kkkkkk..', '.kyyyyyyk.', '.kkkkkkkk.', '..ksesek..', '..kssssk..', '.kkkkkkkk.', 'kcccccccck', 'kcccccccck', 'kcckcckcck', 'kkkkkkkkkk'], { k: '#10131c', y: '#e0b04a', s: '#f0c08c', e: '#2b56c8', c: ME }),
        spice: px(['......kkk.', '.....kgGk.', '...kkkGkk.', '..krrrrrrk', '.krwrrrrrk', '.krrrrrrk.', 'krwrrrrk..', 'krrrrkk...', 'kRrkk.....', '.kk.......'], { k: '#3a0c06', r: '#ff6a2a', w: '#ffd0a0', R: '#c93c12', g: '#6fd24a', G: '#3f8f2c' }),
        lair: px(['k.kk.kk.kk.k', 'kkggkggkggkk', 'kggggggggggk', 'kgsggggggsgk', 'kggrrggrrggk', 'kggrrggrrggk', 'kgggggggGggk', 'kgsgddddgggk', 'kggddddddgsk', 'kGgdddddDggk', 'kggddddddgGk', 'kkkkkkkkkkkk'], { k: '#17181d', g: '#5c5f69', s: '#7d818d', G: '#45474f', r: '#ff3b30', d: '#0c0d11', D: '#1c1e26' }, 1.500, 1, 1),
        wind: px(['.......kkk', '.....kkwwk', '...kkwwwwk', '..kwwwwwk.', '.kwwwwgk..', '.kwwwgkk..', 'kwwwgk....', 'kwwgk.....', 'kggk......', 'kkk.......'], { k: '#23283a', w: '#ffffff', g: '#a9b8d8' }),
        guard: px(['kkkkkkkkkk', 'kbbbbbbbbk', 'kbwwwwwwbk', 'kbwwwwwwbk', 'kbwwwwwwbk', 'kbwwwwwwbk', 'kbbwwwwbbk', '.kbbwwbbk.', '..kkbbkk..', '....kk....'], { k: '#1c1410', b: '#a86a34', w: '#f3e7c9' }),
        sale: px(['..........', 'kkkkkkkkkk', 'kbbbbbbbbk', 'kbbbbbbbbk', 'kkkkyykkkk', 'kbbbyybbbk', 'kbbbbbbbbk', 'kdbbbbbbdk', 'kkkkkkkkkk', '..........'], { k: '#2a1606', b: '#c9843a', d: '#8a5522', y: '#ffe169' }),
        net: px(['.......kkk', '......kbkw', '.....kbkkw', '....kbk..w', '...kbk...w', '..kbk....w', '.kbk....rr', 'kbk.....rr', 'kk......w.', '..........'], { k: '#1c0e06', b: '#c98a4a', w: '#eef4ff', r: '#ff4a3a' }),
      },
      guild: isle('#f0dc9a', '#5fa13f', crisp(f('M-20 18V-4H20V18Z', '#c98f52', 1.500) + f('M-25-4V-10H-15V-15H15V-10H25V-4Z', '#d8343c', 1.500) + f('M-15-10h6v6h-6zM-3-10h6v6h-6zM9-10h6v6h-6zM-9-15h6v5h-6zM3-15h6v5h-6z', '#fff', 0) + f('M-5 18V5H5V18Z', '#5a3413', 1.200) + f('M-16 2h7v7h-7zM9 2h7v7h-7z', '#aef4ff', 1.200) + f('M-27 18V11H-20V18ZM20 18V11H27V18Z', '#8a5226', 1.200) + f('M-1-27h2v12h-2z', INK, 0) + f('M1-27h10v7H1z', '#ffd028', 1))),
      names: { 'port town': 'dock hut', settler: 'builder', crew: 'miner', 'pirate hideout': 'monster den', 'trade island': 'market stall', 'gold field': 'gold block field', 'wind village': 'feather village', 'lookout village': 'plank shield village', 'trading village': 'chest village', spice: 'hot pepper' },
    },

    // ============================================================ Night City
    night: {
      fog: [['#263f8c', '#4d7ae0', '#d3faff'], ['#4c1644', '#a32f86', '#ffd3ef']], village: ['#3a3d5c', l('M-34-20H-22L-16-27H-4M34-20H24L18-27M-34 14H-25M34 16H24M-10 32H10', '#62efff', 1.600) + [[-22, -20], [24, -20], [-25, 14], [24, 16]].map(q => o(q[0], q[1], 2, '#ff3da6')).join('')],
      hull: [['M-18 3L-15 0H13L19 4.500 14 9H-14L-18 6.500Z'], l('M-13 4.500H12', '#ffe95c', 1.700) + l('M-12 12.500H-4M4 12.500H12', '#62efff', 2.400) + l('M-12 12.500H-4M4 12.500H12', '#fff', .8)],
      ico: {
        crew: crew([['M10 3A4.900 4.900 0 1 1 9.900 3Z', '#c98f6a']], f('M4.800 7C4.400 2.600 7.400 1 10.600 1.200 14 1.400 15.800 3.800 15.200 7L13 4.800H7Z', '#ff3da6', .9) + f('M5.200 6.600H14.800V9.400H5.200Z', '#14152a', .6) + l('M6.800 8H13.200', '#62efff', 1.400) + l('M7 14.600L9 17M13 14.600L11 17', '#fff', 1.100)),
        spice: body([['M5.400 7H14.600L15.600 18.400H4.400Z', '#ff3da6'], ['M6 7C6 1 14 1 14 7Z', '#dff6ff']], o(8.400, 4.800, .7, INK) + o(10, 3.800, .7, INK) + o(11.600, 4.800, .7, INK) + f('M6.600 10H13.400V15.600H6.600Z', '#14152a', .6) + l('M8.200 14.200Q8.600 11.400 10.400 12.800 11.400 13.400 12 11.400', '#ffe95c', 1.300)),
        lair: body([['M1.400 18.400V8.200H18.600V18.400Z', '#3e4166']], l('M4.200 10V17M7 10V12M13 10V12M15.800 10V17', '#262a48', 1.100) + f('M6.800 18.400V12.600H13.200V18.400Z', '#0b0c18', .7) + l('M8 15H12', '#ff3b30', 1.200) + f('M3.400 7.600V2.200H16.600V7.600Z', '#14152a', .8) + l('M5.400 6L7 3.600 8.600 6 10 3.600 11.400 6 13 3.600 14.600 6', '#ff3da6', 1.200) + l('M1.400 8.200H18.600', '#62efff', .9), .8, 2),
        wind: body([['M10 1.400A8.600 8.600 0 1 0 10.100 1.400Z', '#2b2e58']], [0, 90, 180, 270].map(a => `<path d="M10 10C8 7 8.600 3.800 11 3.200 13.400 4.400 12.800 8 10 10Z" transform="rotate(${a} 10 10)" fill="#62efff" stroke="${INK}" stroke-width=".7"/>`).join('') + o(10, 10, 1.800, '#ff3da6', .8)),
        guard: body([['M4 1.800H16L17.600 4V13L14 18.200H6L2.400 13V4Z', '#ff3da6']], f('M4.800 3.400H15.200L16 4.600V12.600L13.200 16.600H6.800L4 12.600V4.600Z', '#effdff', .7)),
        sale: body([['M4 2H16V18.200H4Z', '#3e4166']], f('M5.600 3.600H14.400V9.200H5.600Z', '#14152a', .6) + l('M7 7.400L9 5.200 10.800 7.200 13 5', '#6dff9c', 1.200) + f('M5.600 11H14.400V13.400H5.600Z', '#62efff', .6) + l('M7.400 15.800H12.600', '#ff3da6', 1.500) + f('M12.600 10.400H19V13.800H12.600Z', '#ffd34a', .8)),
        net: mesh('#62efff', o(2.800, 4.800, 1.900, '#ff3da6', .9) + o(17.200, 4.800, 1.900, '#ff3da6', .9)),
      },
      guild: isle('#565b8c', '#23264a', f('M-22 18V-8H22V18Z', '#3e4166', 1.400) + f('M-22-8V-20H22V-8Z', '#14152a', 1.400) + l('M-14-16.500H12L8-18.500M12-16.500L8-14.500', '#ff3da6', 1.700) + l('M14-11.500H-12L-8-13.500M-12-11.500L-8-9.500', '#62efff', 1.700) + f('M-25-2L-22-8H22L25-2Z', '#ffd34a', 1.200) + f('M-16 18V3H-3V18Z', '#62efff', 1.100) + f('M3 18V3H16V18Z', '#15172b', 1.100) + l('M5.500 7.500H13.500M5.500 11.500H13.500', '#6dff9c', 1.500) + l('M-9.500 3V18', INK, 1) + l('M0-20V-28', INK, 1.800) + o(0, -28, 2, '#ff3b30', .8)),
      names: { 'port town': 'harbour pod', settler: 'pod kit', crew: 'hacker', 'pirate hideout': 'gang den', 'trade island': 'night market', 'gold field': 'credit field', 'wind village': 'turbo village', 'lookout village': 'riot shield village', 'trading village': 'kiosk village', spice: 'neon spice' },
    },

    // ============================================================ Deep Sea
    deep: {
      fog: [['#0f3f5c', '#2b7093', '#d3f6ff'], ['#4c2a58', '#805092', '#ffe0fb']], village: ['#b98f78', l('M-31-20q5-4 9 0M18-26q5-4 9 0M-5-32q5-4 9 0M-32 12q5-4 9 0M21 14q5-4 9 0M-5 32q5-4 9 0', '#e0bda6', 2) + l('M-26-2C-29-7-23-9-26-14M27 2C30-3 24-5 27-10', '#6fd24a', 2.400)],
      hull: [['M-12 0H12C17 0 19 3 19 5.700S17 11.500 12 11.500H-12C-17 11.500-19 8.500-19 5.700S-17 0-12 0Z', 'M-17 5.700L-21 1V10.500Z'], [-7, 1, 9].map(x => o(x, 6, 2.300, '#fff3b8', 1)).join('') + l('M-12 2.300H11', '#fff', 1.200, ' stroke-opacity=".75"')],
      ico: {
        crew: crew([['M10 1.600A6 6 0 1 1 9.900 1.600Z', '#e0a13c']], o(10, 7.400, 3.700, '#a9e6f5', 1) + l('M8.400 7.400Q8.600 5.800 10 5.600', '#fff', 1.200) + l('M5.600 13H14.400', '#8a5a1c', 1.900) + l('M6.400 7.400H6.500M13.600 7.400H13.700', '#8a5a1c', 1)),
        spice: body([['M10 .8L11.600 4.400 15 2.800 14.800 6.600 18.800 7 16 10 18.800 13 14.800 13.400 15 17.200 11.600 15.600 10 19.200 8.400 15.600 5 17.200 5.200 13.400 1.200 13 4 10 1.200 7 5.200 6.600 5 2.800 8.400 4.400Z', '#ff8a3c']], o(10, 10, 4.200, '#ffcf8a', .8) + [[10, 7.600], [7.900, 9.200], [12.100, 9.200], [8.700, 11.800], [11.300, 11.800]].map(q => o(q[0], q[1], .7, '#c9501c')).join('')),
        lair: body([['M1.600 18.600C2 13 1.800 9 4.400 6L6.200 8.800 8 4.600 10 7.800 12.400 3 14 7.400 16.200 5.200C18.200 9 18 13.600 18.400 18.600Z', '#5a4436']], l('M4.400 9.600L4.800 18M8 7.600V12M12.400 6.600V11M15.800 8.600L15.600 18', '#3a2a20', 1) + f('M6.800 18.600C6.600 13.800 8 12.400 10 12.400S13.400 13.800 13.200 18.600Z', '#0a1c28', .7) + o(9, 15.800, .9, '#ffe34d') + o(11.200, 15.800, .9, '#ffe34d') + l('M2.600 18C.8 15 4 13.600 2.600 10.400M17.600 18C19.400 15.600 16.400 14.400 17.800 12', '#6fd24a', 1.300), .8, 2),
        wind: body([['M10 9.400C6.800 8 5.600 4.200 8 1.800 11.600 1.400 13 5.600 10 9.400ZM10.600 10.200C13.400 8 17.400 8.800 18.200 12 16.600 15.200 12.200 14.600 10.600 10.200ZM9.400 10.400C10 14 7.400 17.400 4 16.600 2 13.800 4.600 10.200 9.400 10.400Z', '#ffd45a']], o(10, 10, 2.300, '#b98a2b', .9) + o(9.500, 9.500, .7, '#fff3d0')),
        guard: body([['M10 1.600C15.400 1.600 18 6 17.400 10.600 16.800 15 13.600 18.400 10 18.400S3.200 15 2.600 10.600C2 6 4.600 1.600 10 1.600Z', '#4fa37a']], f('M10 3.600L15.600 6.800V13L10 16.400 4.400 13V6.800Z', '#eefbe4', .9) + l('M10 3.600V2M15.600 6.800L17 5.800M15.600 13L16.600 13.800M10 16.400V18M4.400 13L3.400 13.800M4.400 6.800L3 5.800', INK, .9)),
        sale: body([['M1.800 9C3 3.600 6.600 1.800 10 1.800S17 3.600 18.200 9L10 11Z', '#f08cbc'], ['M1.800 12.400L10 11 18.200 12.400C17 16.600 13.600 18.400 10 18.400S3 16.600 1.800 12.400Z', '#ffb7cc']], l('M10 2.400V9.400M6 3.400L7.800 9.400M14 3.400L12.200 9.400', '#b94f86', 1) + o(10, 11.400, 2.700, '#fff', .9) + o(9.200, 10.600, .8, '#d6e6ff')),
        net: mesh('#9fe0b0', o(2.800, 4.800, 1.900, '#ff8fb0', .9) + o(17.200, 4.800, 1.900, '#ff8fb0', .9)),
      },
      guild: isle('#f0dcae', '#3f8f86', f('M-22 18C-24 0-12-16 0-16S24 0 22 18Z', '#ffb7cc', 1.500) + l('M0-16V4M-9-13L-6 4M9-13L6 4M-16-6L-11 6M16-6L11 6', '#d76aa2', 1.500) + f('M-8 18V10A8 8 0 0 1 8 10V18Z', '#0c2b44', 1.200) + o(0, 14, 3, '#fff59a', .9) + o(-14, 11, 2.800, '#a9e6f5', 1) + o(14, 11, 2.800, '#a9e6f5', 1) + o(0, -18, 3.600, '#fff', 1.100) + l('M-25 18C-29 11-22 7-26 0M25 18C29 11 22 7 26 0', '#6fd24a', 2.400)),
      names: { 'port town': 'sub bay', settler: 'bubble home', crew: 'diver', 'pirate hideout': 'sunken wreck', 'trade island': 'pearl market', 'gold field': 'sand dollar field', 'wind village': 'propeller village', 'lookout village': 'turtle shield village', 'trading village': 'clam village', spice: 'fire urchin' },
    },

    // ============================================================ Far Stars
    stars: {
      fog: [['#1f2f78', '#4a68cf', '#dbe7ff'], ['#54246a', '#9048b0', '#ffe1f5']], village: ['#6a6f92', e(-25, -19, 6, 4, '#4b5074') + e(26, -8, 5, 3.400, '#4b5074') + e(-27, 12, 5, 3.400, '#4b5074') + e(6, 32, 7, 3.400, '#4b5074') + e(10, -33, 5, 2.600, '#4b5074') + star(-9, -30, 2.200, '#fffbe2') + star(25, 15, 2.200, '#fffbe2')],
      hull: [['M19 4.500L12 0H-10L-16-5H-19L-16.500 3V7.500L-19 14H-15L-10 10H11Z'], f('M10 2.200H12.600L15.600 4.600 12 7.400H10Z', '#a9d8f5', .9) + l('M-9 5H6', '#fff', 1.400, ' stroke-opacity=".8"') + l('M-20 3.500L-22.500 5.500-20 7.500', '#ffb13b', 2)],
      ico: {
        crew: crew([['M5.600 3.600H14.400Q16.400 3.600 16.400 5.600V10.400Q16.400 12.400 14.400 12.400H5.600Q3.600 12.400 3.600 10.400V5.600Q3.600 3.600 5.600 3.600Z', '#dfe7f2']], f('M5.600 5.800H14.400V10.200H5.600Z', '#10142e', .6) + o(8, 8, 1.100, '#8dff7a') + o(12, 8, 1.100, '#8dff7a') + l('M10 3.600V1.600', INK, 1.300) + o(10, 1.400, 1.200, '#ff8a3c', .6) + l('M7.600 16H12.400', '#fff', 1.300)),
        spice: body([['M10 4.400C15.400 4.400 17.800 8 17 12 16.200 16 13.200 18.400 10 18.400S3.800 16 3 12C2.200 8 4.600 4.400 10 4.400Z', '#ff7a3c'], ['M10 5.400C8.600 3.800 6.400 3.600 4.600 4.200 6 2 8.600 1.600 10 3.400 11.400 1.600 14 2 15.400 4.200 13.600 3.600 11.400 3.800 10 5.400Z', '#7be07a']], [[7, 9, 1.200], [12.800, 8.600, 1.400], [9.800, 12.400, 1.500], [6.400, 13.600, 1], [13.800, 13.400, 1.100]].map(q => o(q[0], q[1], q[2], '#ffe08a')).join('')),
        lair: body([['M1.600 12.600C1.400 7 5 3.400 9 4 13.600 1.800 18.800 5.600 18.400 11 18.800 15.400 15 18.600 10 18.400 5 18.800 1.800 16.400 1.600 12.600Z', '#6d6480']], e(5, 8, 1.700, 1.200, '#4b4460') + e(14.400, 6.600, 1.500, 1, '#4b4460') + e(4.800, 15, 1.300, .9, '#4b4460') + f('M6.800 14.400V10.800L8.600 9H11.400L13.200 10.800V14.400L11.400 16.200H8.600Z', '#120d2b', .8) + l('M8.600 12.600H11.400', '#8dff7a', 1.300) + o(6, 11, .7, '#ff5d5d') + o(14, 11, .7, '#ff5d5d') + l('M16 5L17.800 1.800', INK, .9) + o(17.900, 1.700, .8, '#ff5d5d', .4), .8, 2),
        wind: body([['M10 1.400L18.600 10 10 18.600 1.400 10Z', '#ffd45a']], l('M5.700 5.700L14.300 14.300M14.300 5.700L5.700 14.300M10 1.800V18.200M1.800 10H18.200', '#b98a2b', .9) + o(10, 10, 2.300, '#8fd0ff', .9)),
        guard: body([['M10 1.400L12.600 3.400 16.800 3.600 17.600 9.600C17.400 14 14 17.200 10 18.800 6 17.200 2.600 14 2.400 9.600L3.200 3.600 7.400 3.400Z', '#5b8cff']], f('M10 3.400L12.200 4.900 15.400 5.100 16 9.600C15.800 13 13.200 15.600 10 17 6.800 15.600 4.200 13 4 9.600L4.600 5.100 7.800 4.900Z', '#f0f4ff', .7)),
        sale: body([['M4.600 5.200H15.400V14.600H4.600Z', '#c3cdec']], o(7.800, 8.400, 1.500, '#8dff7a', .7) + o(12.200, 8.400, 1.500, '#8dff7a', .7) + f('M7 11.400H13V12.800H7Z', '#10142e', .4) + f('M3.600 15.400H16.400V18.400H3.600Z', '#5b6494', .9) + l('M10 5.200V2.600', INK, 1.300) + o(10, 2.200, 1.300, '#ffb13b', .7) + o(17.400, 10.800, 2, '#ffd45a', .8) + l('M15.400 10.800H16', INK, 1.300)),
        net: mesh('#b9f7ff', o(2.800, 4.800, 1.900, '#ffb13b', .9) + o(17.200, 4.800, 1.900, '#ffb13b', .9)),
      },
      guild: isle('#aab4d6', '#4f5788', f('M-23 18V9H23V18Z', '#8a93b8', 1.400) + f('M-19 9C-19-13 19-13 19 9Z', '#c9efff', 1.500) + l('M-13 3C-12-3-8-6-4-7', '#fff', 2) + f('M-8 9V0H8V9Z', '#5b6494', 1.100) + f('M-10 0L-6-5H6L10 0Z', '#ff8a3c', 1.100) + f('M-4 18V12H4V18Z', '#1b2a66', 1) + l('M-18 13.500H-9M9 13.500H18', '#fffbe2', 2, ' stroke-dasharray="2.500 2"') + `<ellipse cx="0" cy="-16" rx="13" ry="3.600" fill="none" stroke="${INK}" stroke-width="4.600"/><ellipse cx="0" cy="-16" rx="13" ry="3.600" fill="none" stroke="#ffb13b" stroke-width="2.200"/>` + l('M0-8V-25', INK, 2) + o(0, -25, 2.200, '#ff5d5d', .8)),
      names: { 'port town': 'launch dome', settler: 'dome kit', crew: 'helper robot', 'pirate hideout': 'asteroid den', 'trade island': 'trade dome', 'gold field': 'gold meteor field', 'wind village': 'solar sail village', 'lookout village': 'force shield village', 'trading village': 'trade robot village', spice: 'star fruit' },
    },
  };

  const SIZE = { settler: 23, fish: 24 }; // on a deck: one big thing, or one or two small ones
  Object.keys(ALL).forEach(id => {
    const Q = ALL[id], part = root.CatanThemeParts[id], g = (s, x, y, k) => `<g transform="translate(${x},${y}) scale(${k})">${s}</g>`, ico = k => themeOf(id).ico[k];
    const pat = (n, c, art) => `<pattern id="epT${n}" width="1" height="1" viewBox="-35 -40 70 80" preserveAspectRatio="xMidYMid slice"><rect x="-35" y="-40" width="70" height="80" fill="${c}"/>${J(art)}</pattern>`;
    part.names = Object.assign({}, Q.names, part.names);
    K.add(id, { ico: Q.ico, art: {
      epTile: n => `url(#epT${n})`, epFog: w => Q.fog[w],
      epDefs: () => { const T = themeOf(id), fog = (n, c) => `<pattern id="epT${n}" width="36" height="36" patternUnits="userSpaceOnUse"><rect width="36" height="36" fill="${c[0]}"/>${T.fog.replace(/"H"/g, `"${c[1]}"`)}</pattern>`;
        return fog('W', Q.fog[0]) + fog('E', Q.fog[1]) + pat(40, T.gold, `<g transform="translate(-35,-40)">${T.goldGround}</g>`) + pat(42, ...Q.village) + pat(43, ...Q.guild); },
      // a ship with cargo: what it carries stands on its deck; an empty one is the ship of js/themes-more.js
      hull: (col, U, hold) => { const n = hold.length, s = n > 1 ? 17 : SIZE[hold[0]] || 21;
        return `<g transform="scale(${(U / 40).toFixed(4)})" stroke-linejoin="round" stroke-linecap="round">${hold.map((k, i) => g(k === 'crew' ? ico(k).replace(ME, K.hexOf(col)) : ico(k), ((n > 1 ? (i ? 8.500 : -8.500) : -1) - s / 2).toFixed(1), (-s * .9).toFixed(1), s / 20)).join('')}${K.piece(col, ...Q.hull)}</g>`; },
      crew: (x, y, s, col) => g(ico('crew').replace(ME, K.hexOf(col)), (x - s / 2).toFixed(1), (y - s / 2).toFixed(1), (s / 20).toFixed(3)),
    } });
    // pieces there already, as icons: read when asked for, since js/themes.js isn't here yet
    const icon = (k, f) => Object.defineProperty(part.ico, k, { get: f, enumerable: false, configurable: true });
    icon('settler', () => g(themeOf(id).art.town(0, 0, '#fff1cf', 40), 10, 10.600, .7)); icon('ship', () => g(part.art.ship('#d8a45c', 40), 10, 10.500, .47)); icon('pirate', () => g(part.art.pirate(40), 10, 10, .44));
  });
})(typeof window !== 'undefined' ? window : globalThis);
