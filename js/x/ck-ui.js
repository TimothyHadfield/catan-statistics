// Cities and Knights (key ck): the page part (docs/expansions/API.md, section 8). Rules: js/x/ck.js.
// One bar above your hand is always there: how far the barbarians are and who would win, your improvements, your cards.
// Names, texts and drawings are our own. T.S (page memory): kn = the knight picked on the board, play = the card being
// aimed, imp = the metropolis being placed, pay = cards picked to give, al = the two dice picked.
(function (root) {
  'use strict';
  const E = root.CatanEngine, K = E.X.mods.ck.tools;
  const X = g => g.x.ck, INK = '#15110d', GOLD = '#f2c14e';

  const look = (...a) => (root.CatanLooks ? root.CatanLooks.art(...a) : ''); // the picture of a Realistic or drawn theme (js/looks.js), else ''
  const KINDS = { // the three commodities, 20x20
    cloth: '<path d="M3 6q3-3 7 0t7 0v9q-3 3-7 0t-7 0z" fill="#f6e3c0" stroke="#7a4d12" stroke-width="1"/><path d="M3 9q3-3 7 0t7 0M3 12q3-3 7 0t7 0" fill="none" stroke="#c0453b" stroke-width="1"/>',
    coin: '<circle cx="12" cy="12" r="5" fill="#c9962a" stroke="#5f430c" stroke-width="1"/><circle cx="8" cy="8" r="5" fill="#f0c64c" stroke="#5f430c" stroke-width="1"/><path d="M8 5l2 2L8 11 5 8z" fill="#a8780f"/>',
    paper: '<path d="M4 2h8l3 3v11H4z" fill="#fbf6e8" stroke="#4d4a3d" stroke-width="1" stroke-linejoin="round"/><path d="M12 2V6H16" fill="#d8d0b8" stroke="#4d4a3d" stroke-width="1"/><path d="M6 8h6M6 11h6M6 13h4" stroke="#5b7f94" stroke-width="1"/>',
  };
  const good = id => look('ico', id) || KINDS[id];
  // what each level builds, 28x24, in the track's colour (var(--k)): [track][level - 1]
  const BLD = [
    [
      `<path d="M4 3h14q3 0 3 3v13q0 3-3 3H7q-3 0-3-3z" fill="#f6ead0"/><path d="M8 9h7M8 12.5h7M8 16h5" fill="none"/><path d="M26.5 1.5Q18 5 15.5 16.5Q24 13 26.5 1.5Z"/>`,
      `<path d="M3.5 22V12h21v10z" fill="#f6ead0"/><path d="M11.5 7V2.5h5V7z" fill="#f6ead0"/><path d="M1.5 13.4L14 5l12.5 8.4z"/><path d="M12 22v-5h4v5z" fill="${INK}"/><path d="M6 16h3v3H6zM19 16h3v3h-3z" fill="#9fd3ea"/>`,
      `<path d="M1.5 7h25v15h-4v-6a3.2 3.2 0 0 0-6.4 0v6h-4.2v-6a3.2 3.2 0 0 0-6.4 0v6h-4z" fill="#f6ead0"/><path d="M1.5 5.5q3.1-3.4 6.2 0t6.2 0 6.2 0 6.4 0V9h-25z" fill="#5fb4e6"/>`,
      `<path d="M5 22v-8h18v8z" fill="#f6ead0"/><path d="M4 14a10 10 0 0 1 20 0z"/><path d="M13.6 10.6l8.6-9 3.2 2.8-8.6 9z" fill="#f6ead0"/><path d="M12 22v-5h4v5z" fill="${INK}"/>`,
      `<path d="M4 9h20v10H4z" fill="#f6ead0"/><path d="M7.5 10v8.5M11.8 10v8.5M16.2 10v8.5M20.5 10v8.5" stroke-width="1.8"/><path d="M1.5 9.4L14 1.6l12.5 7.8zM1.5 19h25v3h-25z"/><circle cx="14" cy="6.4" r="1.6" fill="${GOLD}"/>`,
    ],
    [
      `<path d="M5 10v12M23 10v12" stroke-width="1.8"/><path d="M4 16h20v4H4z" fill="#a9743f"/><circle cx="9" cy="14.2" r="1.9" fill="#d9534a"/><circle cx="14" cy="14.2" r="1.9" fill="#7fbf5a"/><circle cx="19" cy="14.2" r="1.9" fill="#d9534a"/><path d="M5.5 2.5h17l3.5 8H2z"/><path d="M9.8 2.5L8 10.5h4l.6-8zM15.4 2.5l.6 8h4l-1.8-8z" fill="#f6ead0"/>`,
      `<path d="M2.5 22V9.5h23V22z" fill="#f6ead0"/><path d="M1 10.4L14 2.4l13 8z"/><path d="M7.5 22v-8.5h13V22z" fill="#a9743f"/><path d="M7.5 13.5l13 8.5M20.5 13.5L7.5 22" fill="none"/>`,
      `<path d="M3.5 22V9h21v13z" fill="#f6ead0"/><path d="M1.5 9.8L14 1.4l12.5 8.4z"/><path d="M14 11v9M11 20h6M7.5 12.4h13" fill="none"/><path d="M7.5 12.4L5 17.2h5zM20.5 12.4L18 17.2h5z" fill="${GOLD}"/>`,
      `<path d="M14 6V.9l5.4 1.7L14 4.3" fill="#d9534a"/><path d="M2.5 22V11h23v11z" fill="#f6ead0"/><path d="M1 11.6l4-6.2h18l4 6.2z"/><path d="M5 22v-4.6a2.2 2.2 0 0 1 4.4 0V22zM11.8 22v-4.6a2.2 2.2 0 0 1 4.4 0V22zM18.6 22v-4.6a2.2 2.2 0 0 1 4.4 0V22z" fill="${INK}"/>`,
      `<path d="M14 5V.8l5.4 1.6L14 4" fill="#d9534a"/><path d="M3 22v-9h22v9z" fill="#f6ead0"/><path d="M1.2 13.6Q9 11 14 4q5 7 12.8 9.6z"/><path d="M14 4q-1.4 5.4-4.6 9.6h9.2Q15.4 9.4 14 4z" fill="#f6ead0"/><path d="M11 22v-3.600a3 3 0 0 1 6 0V22z" fill="${INK}"/><path d="M6 15v7M22 15v7" stroke-width="1.8"/>`,
    ],
    [
      `<path d="M3 14q0-5.5 4-5.500t4 5.500zM17 14q0-5.5 4-5.500t4 5.500zM10 13q0-6 4-6t4 6z"/><circle cx="7" cy="6.6" r="2.5" fill="#edc9a0"/><circle cx="21" cy="6.6" r="2.5" fill="#edc9a0"/><circle cx="14" cy="4.6" r="2.5" fill="#edc9a0"/><path d="M6 18v4M22 18v4" stroke-width="1.8"/><ellipse cx="14" cy="15.8" rx="12" ry="3.8" fill="#a9743f"/>`,
      `<path d="M5 11h18v8H5z" fill="#f6ead0"/><path d="M9 11.500v7M14 11.500v7M19 11.500v7" stroke-width="2.2"/><path d="M2.5 11.400L14 4l11.5 7.400zM2.5 19h23v3h-23z"/>`,
      `<path d="M3 22V6h4v3h4.500V6h5v3H21V6h4v16z"/><path d="M9.5 12.500l9 7.500M18.5 12.500l-9 7.5" stroke-width="3.4"/><path d="M9.5 12.500l9 7.500M18.5 12.500l-9 7.5" stroke="#eef2f8" stroke-width="1.5"/>`,
      `<path d="M14 8V2l5 1.5-5 1.6" fill="#d9534a"/><path d="M2 22v-9h24v9z" fill="#f6ead0"/><path d="M8 13a6 6 0 0 1 12 0z"/><path d="M5.5 14v7.500M9.8 14v7.500M18.2 14v7.500M22.5 14v7.5" stroke-width="1.6"/><path d="M12.4 22v-5h3.2v5z" fill="${INK}"/>`,
      `<path d="M5 22V12h18v10z" fill="#f6ead0"/><path d="M2 22V9h5v13zM21 22V9h5v13zM10.8 22V7h6.400v15z" fill="#f6ead0"/><path d="M1 9.400l3.5-6 3.5 6zM20 9.400l3.5-6 3.5 6zM9.6 7.400L14 .9l4.4 6.500z"/><path d="M12.4 22v-5h3.2v5z" fill="${INK}"/>`,
    ],
  ];

  // ------------------------------------------------------------ names and texts
  const BASE = ['wood', 'brick', 'sheep', 'wheat', 'ore'];
  const TRACK = [
    { name: 'Science', get col() { return look('col', 0) || '#3fb6a8'; }, levels: ['Scribes', 'School', 'Waterworks', 'Observatory', 'Academy'], third: 'Roll gives nothing? Take a resource' },
    { name: 'Trade', get col() { return look('col', 1) || '#e0a13a'; }, levels: ['Stalls', 'Warehouse', 'Weigh house', 'Auction hall', 'World fair'], third: 'Trade commodities 2:1' },
    { name: 'Politics', get col() { return look('col', 2) || '#a48bea'; }, levels: ['Council', 'Courthouse', 'Barracks', 'Parliament', 'Palace'], third: 'Knights can reach strength 3' },
  ];
  const ICON = [ // 20x20, drawn in currentColor
    '<path d="M8 3h4M9 3v5L4.5 15.5Q4 17 5.6 17h8.8q1 0 1-1L11 8V3" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linejoin="round" stroke-linecap="round"/><path d="M7 12h6l2 3H5z" fill="currentColor"/>',
    '<path d="M10 3v13M6 17h8M4 6h12M4 6l-2 5h5zM16 6l-2 5h5z" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linejoin="round" stroke-linecap="round"/>',
    '<path d="M3 15V6l3 3L10 4l3 5L17 6v9z" fill="currentColor"/>',
  ];
  const SHIP = '<path d="M9 2v10" stroke="currentColor" stroke-width="1"/><path d="M10 2Q17 6 10 11zM8 4Q3 7 8 11z" fill="currentColor"/><path d="M2 13h16l-3 5H5z" fill="currentColor"/>';
  const SHIELD = '<path d="M3 3h14v7q0 5-7 8-7-3-7-8z" fill="currentColor"/>', WALL = '<path d="M2 16V7h3v2h2V7h3v2h2V7H18v9z" fill="currentColor"/>', CARD = '<rect x="5" y="2" width="10" height="15" rx="1" fill="currentColor"/>';
  const ic = (d, cls) => `<svg viewBox="0 0 20 20" class="ck-i${cls ? ' ' + cls : ''}" aria-hidden="true">${d}</svg>`;
  const CARDS = {
    alchemy: ['Alchemy', 'Before you roll: choose both number dice.'],
    crane: ['Crane', 'One city improvement costs 1 less.'],
    engineering: ['Engineering', 'Build one wall for free.'],
    invention: ['Invention', 'Swap two number discs, but not 2, 6, 8 or 12.'],
    irrigation: ['Irrigation', '2 wheat for each wheat field at your buildings.'],
    mining: ['Mining', '2 ore for each mountain at your buildings.'],
    medicine: ['Medicine', 'Turn a town into a city for 2 ore and 1 wheat.'],
    roads: ['Road Building', 'Build 2 roads for free.'],
    smithing: ['Smithing', 'Make up to 2 of your knights stronger for free.'],
    printing: ['Printing', '1 point.'],
    harbor: ['Commercial Harbor', 'Give an opponent a resource, get a commodity back. Once per opponent.'],
    guild: ['Guild Dues', 'See the hand of a player with more points and take 2 cards.'],
    merchant: ['Merchant', 'Put the merchant on a tile of yours: trade it 2:1, and 1 point while he is yours.'],
    fleet: ['Merchant Fleet', 'Trade one kind of card 2:1 this turn.'],
    monoRes: ['Resource Monopoly', 'Everyone gives you up to 2 of one resource.'],
    monoCom: ['Trade Monopoly', 'Everyone gives you 1 of one commodity.'],
    diplomacy: ['Diplomacy', 'Remove any road with an open end. Your own you may build again.'],
    encourage: ['Encouragement', 'Wake all your knights for free.'],
    spy: ['Espionage', 'See a player\'s progress cards and take one.'],
    intrigue: ['Intrigue', 'Drive away an opponent\'s knight that stands at your road.'],
    sabotage: ['Sabotage', 'Everyone with at least your points loses half their hand.'],
    tax: ['Taxation', 'Move the robber and take a card from everyone there.'],
    treason: ['Treason', 'An opponent loses a knight. You get one as strong.'],
    constitution: ['Constitution', '1 point.'],
    wedding: ['Wedding', 'Everyone with more points gives you 2 cards.'],
  };
  // in a game together with Islands these cards work on ships too
  const SEA = g => !!(g && g.x && g.x.sea), AT_SEA = { roads: 'Build 2 roads or ships for free.', diplomacy: 'Remove any road or ship with an open end. Your own you may build again.', intrigue: 'Drive away an opponent\'s knight that stands at your road or ship.' };
  const cText = (id, sea) => (sea && AT_SEA[id]) || CARDS[id][1];
  const cName = id => (CARDS[id] || [id])[0];
  const kindName = (g, r) => BASE[r] || K.PAYS.find(id => E.kindAt(g, id) === r) || 'card';
  const plural = (n, s, p) => n + ' ' + (n === 1 ? s : p || s + 's');
  const cardsText = (g, a) => a.map((n, r) => (n ? n + ' ' + kindName(g, r) : '')).filter(Boolean).join(', ');

  // ------------------------------------------------------------ look (this file brings its own style, all of it named ck-)
  const CSS = `
.ck-i { width: 16px; height: 16px; flex: none; display: block; }
.ck-bar { display: flex; gap: 5px; margin-top: 5px; }
.ck-b { appearance: none; min-height: 42px; border: 1px solid var(--line); border-radius: 9px; background: var(--card); color: var(--text); padding: 3px 7px; display: flex; flex-direction: column; justify-content: center; gap: 3px; font-size: 12px; font-weight: 650; line-height: 1; min-width: 0; white-space: nowrap; font-variant-numeric: tabular-nums; }
.ck-ship { flex: 1; } .ck-ship { padding: 2px 5px; gap: 1px; } .ck-ship svg.way { width: 100%; height: 22px; display: block; } .ck-ship .t { display: flex; gap: 6px; justify-content: space-between; }
.ck-ship.bad { border-color: #e05a4a; background: #3a1c1e; } .ck-ship.bad b.r { color: #ff9d8a; } .ck-ship .t b { font-size: 13px; }
.ck-tr { flex: none; width: 92px; } .ck-tr .t { display: flex; justify-content: space-between; } .ck-cards { flex: none; width: 58px; align-items: center; gap: 1px; } .ck-cards b { font-size: 16px; line-height: 1; } .ck-cards.has { background: linear-gradient(#7f6aa5, #5d4a80); border-color: #9a86c0; color: #fff; }
.ck-b.go { border-color: var(--accent-warm); box-shadow: 0 0 0 1px var(--accent-warm) inset; }
.ck-bars { display: block; width: 100%; height: 15px; }
.ck-seat { display: flex; align-items: center; gap: 6px; font-size: 12px; font-weight: 700; line-height: 15px; padding: 1px 0; color: var(--text); font-variant-numeric: tabular-nums; }
.ck-seat .ck-bars { width: 32px; height: 13px; flex: none; } .ck-seat span { display: inline-flex; align-items: center; gap: 1px; } .ck-seat .ck-i { width: 12px; height: 12px; color: var(--muted); } .ck-seat .zero { opacity: .45; }
.seats.many .ck-seat { gap: 3px; font-size: 11px; } .seats.many .ck-seat .ck-bars { width: 22px; } .seats.many .ck-seat .ck-i { width: 10px; height: 10px; }
.tbl-die.yellow { --die: #eebc3d; --pip: #2a1d05; }
.ck-die { width: var(--die-size); height: var(--die-size); border-radius: 18%; display: grid; place-items: center; flex: none; background: #232838; border: 1px solid currentColor; box-shadow: 0 2px 4px rgba(0,0,0,.45); } .ck-die .ck-i { width: 72%; height: 72%; }
.ck-x { margin: 5px 0 -4px; display: flex; align-items: center; gap: 6px; flex-wrap: wrap; font-size: 13px; line-height: 1.3; } .ck-x .grow { flex: 1; min-width: 8em; }
.ck-x .btn, .ck-row .btn { min-height: 42px; } .ck-row { display: flex; align-items: center; gap: 8px; padding: 6px 0 6px 9px; border-left: 4px solid var(--k); margin-bottom: 6px; background: rgba(255,255,255,.03); border-radius: 6px; } .ck-row .grow { flex: 1; min-width: 0; line-height: 1.3; }
.ck-imp { display: grid; grid-template-columns: repeat(3, minmax(0, 1fr)); gap: 5px; } .ck-col { display: flex; flex-direction: column; gap: 4px; text-align: center; font-size: 12px; line-height: 1.25; min-width: 0; }
.ck-roof { height: 44px; margin-bottom: -4px; display: flex; flex-direction: column; align-items: center; justify-content: flex-end; gap: 1px; padding-bottom: 3px; background: var(--k); color: #14110d; clip-path: polygon(50% 0, 100% 48%, 100% 100%, 0 100%, 0 48%); font-size: 13.5px; line-height: 1; } .ck-roof .ck-i { width: 17px; height: 17px; }
.ck-lvls { border: 2px solid var(--k); border-top: 0; border-radius: 0 0 6px 6px; background: #1a1d28; overflow: hidden; } .ck-l { position: relative; display: grid; grid-template-columns: 28px minmax(0, 1fr); column-gap: 3px; align-content: center; height: 42px; padding: 3px; text-align: left; border-top: 1px solid #39405a; line-height: 1.1; color: #c3c9da; }
.ck-l:first-child { border-top: 0; } .ck-l.l5 { height: 58px; } .ck-l.l3, .ck-l.l4 { height: 71px; } .ck-bl { width: 28px; height: 25px; grid-row: 1 / 3; align-self: center; } .ck-l .nm { font-size: 11px; font-weight: 700; white-space: nowrap; letter-spacing: -.02em; align-self: end; } .ck-l .pr { display: flex; align-items: center; gap: 1px; font-size: 13px; padding-top: 1px; } .ck-l .pr .ri, .ck-col .go .ri, .ck-col .ck-hv .ri { width: 15px; height: 15px; }
.ck-l .mo { grid-column: 1 / 3; font-size: 11px; line-height: 1.15; padding-top: 3px; display: flex; align-items: center; gap: 1px; white-space: nowrap; } .ck-l .mo .ck-who { overflow: hidden; text-overflow: ellipsis; margin-right: 3px; } .ck-l.l3 .mo, .ck-l.l4 .mo { white-space: normal; min-height: 2.3em; } .ck-l .mo .ck-i { flex: none; width: 12px; height: 12px; margin-left: -2px; color: var(--k); }
.ck-rd { background: #c8262f; color: #fff; border-radius: 3px; padding: 2px 4px; font: 700 11px/1 system-ui, sans-serif; white-space: nowrap; } .ck-l .ck-rd { margin-left: auto; } .ck-l.on .ck-rd:not(.now) { opacity: .4; }
.ck-l:not(.on):not(.next) .ck-bl { opacity: .5; } .ck-l.on { background: color-mix(in srgb, var(--k) 34%, #1a1d28); color: #fff; } .ck-l.on .ok { font-size: 11.5px; } .ck-l.next { color: #fff; box-shadow: 0 0 0 2px ${GOLD} inset; background: #2b2718; }
.ck-key { display: flex; align-items: center; gap: 6px; font-size: 12.5px; color: var(--muted); margin: -2px 0 6px; } .ck-col .go { display: flex; align-items: center; gap: 3px; font-size: 14px; } .ck-col .ck-hv { display: flex; align-items: center; justify-content: center; gap: 2px; font-size: 12px; color: var(--muted); min-height: 1.3em; }
.ck-col .btn { padding: 4px 2px; min-height: 44px; width: 100%; flex-direction: column; gap: 2px; } .ck-col .btn.ck-auto { flex-direction: row; min-height: 40px; font-size: 13px; background: var(--bg-soft); border-color: var(--line); color: var(--muted); font-weight: 650; text-decoration: line-through; } .ck-col .btn.ck-auto[aria-pressed="true"] { background: var(--card-hover); border-color: var(--tint); color: var(--text); text-decoration: none; } .ck-col .btn .cost { display: flex; gap: 2px; justify-content: center; }
.ck-kinds { display: grid; grid-template-columns: repeat(4, 1fr); gap: 6px; } .ck-kinds.k3 { grid-template-columns: repeat(3, 1fr); } .ck-kinds.k5 { grid-template-columns: repeat(5, 1fr); } .ck-kinds .btn { min-height: 48px; padding: 4px; flex-direction: column; gap: 1px; font-size: 12px; } .ck-kinds .ri { width: 22px; height: 22px; }
.ck-pick { display: flex; gap: 6px; flex-wrap: wrap; margin-top: 6px; } .ck-pick .btn { min-width: 48px; min-height: 44px; padding: 3px 8px; } .ck-pick .ri { width: 21px; height: 21px; }
.ck-give { display: flex; gap: 4px; margin-top: 2px; } .ck-give .btn { flex: 1 1 0; max-width: 72px; min-width: 0; min-height: 46px; padding: 2px 0; flex-direction: column; gap: 1px; position: relative; font-size: 13px; line-height: 1; } .ck-give .ri { width: 22px; height: 22px; } .ck-give em { position: absolute; top: 2px; right: 3px; font-style: normal; font-weight: 800; color: #ffb0a4; font-size: 12px; }
.ck-dice { display: grid; grid-template-columns: repeat(6, 1fr); gap: 6px; margin: 4px 0 10px; } .ck-dice .btn { padding: 0; min-height: 46px; font-size: 18px; font-weight: 800; } .ck-dice.y .btn.on { background: #eebc3d; color: #2a1d05; } .ck-dice.r .btn.on { background: #c8262f; color: #fff; }
.ck-tab { width: 100%; border-collapse: collapse; font-size: 13px; font-variant-numeric: tabular-nums; } .ck-tab th { font-size: 11px; color: var(--muted); font-weight: 600; } .ck-tab th, .ck-tab td { padding: 5px 3px; text-align: center; border-bottom: 1px solid var(--line); } .ck-tab td:first-child, .ck-tab th:first-child { text-align: left; } .ck-tab .ck-bars { width: 46px; display: inline-block; vertical-align: middle; } .ck-tab .pc { display: inline-block; margin-right: 5px; } .ck-tab .no { color: #ff9d8a; font-weight: 700; }
#board .ck-kn, #board .ck-track { cursor: pointer; } #board .ck-tf { fill: var(--frame, #6b4a2b); stroke: var(--frame-edge, #3a2614); stroke-width: 9; stroke-linejoin: round; } .ck-ship b.left { display: none; }
@media (max-width: 899px), (max-height: 500px) { #board .ck-track { display: none; } }
@media (min-width: 900px) and (min-height: 501px) { #mine .ck-ship svg.way { display: none; } #mine .ck-ship b.left { display: block; } }
#board .ck-kn { cursor: pointer; } body:has(.ck-seat) .hv.zero { display: none; }
.ck-sel { fill: none; stroke: #fff; stroke-width: 2; }
@media (max-width: 899px) { body.at-table:not(.game-over):has(.ck-bar) .board-wrap { max-height: calc(100dvh - var(--head) - var(--tabh) - 346px); } .bld-btn .cost { gap: 1px; } }
@media (min-width: 900px) { .dfx-dice:has(.ck-die) { --die-size: 60px; gap: 12px; } }
@media (min-width: 900px) and (min-height: 501px) { .ck-bar { justify-content: flex-end; } .ck-ship { flex: 0 1 230px; min-width: max-content; } .ck-tr { width: 120px; } .ck-cards { width: 66px; } .ck-seat { gap: 11px; padding-top: 5px; font-size: 14px; } .ck-seat .ck-bars { width: 44px; height: 16px; } .ck-seat .ck-i { width: 14px; height: 14px; } }`;
  if (typeof document !== 'undefined' && !document.getElementById('ckCss')) { const s = document.createElement('style'); s.id = 'ckCss'; s.textContent = CSS; document.head.appendChild(s); }

  // ------------------------------------------------------------ helpers
  const memo = new WeakMap();
  const legal = (g, p) => { let m = memo.get(g); if (!m) memo.set(g, m = {}); return m[p] || (m[p] = E.legal(g, p)); };
  const moves = (c, t) => (c.seat >= 0 && c.toAct.includes(c.seat) ? legal(c.g, c.seat).filter(m => m.t === 'ck.' + t) : []);
  const BUILD = ['main', 'build'];
  const building = c => BUILD.includes(c.g.phase) && c.toAct.includes(c.seat);
  const uniq = (L, f) => { const seen = new Set(); return L.filter(m => { const k = f(m); if (seen.has(k)) return false; seen.add(k); return true; }); };
  // the knight picked on the board, while its owner may do something
  function picked(c, T) {
    if (T.S.kn == null) return null;
    const k = K.knightAt(c.g, T.S.kn);
    if (!k || k.p !== c.seat || !building(c) || (T.mode && !['ck.move', 'ck.chase'].includes(T.mode))) { T.S.kn = null; return null; }
    return k;
  }
  const aiming = T => (T.mode === 'ck.play' ? T.S.play : null);
  function send(T, m) { T.S.kn = T.S.play = T.S.imp = null; if (T.mode) T.setMode(null); T.act(m); } // everything that was being aimed is over
  const head = (title, q) => `<div class="sheet-h"><span class="h">${title}</span>${q || ''}<button class="btn sm ghost" data-close>Close</button></div>`;
  const dot = (T, p) => `<i class="pc" style="background:${T.colorOf(p)}"></i>`;
  const outlook = K.outlook;
  const barsSVG = (g, p) => `<svg class="ck-bars" viewBox="0 0 50 20" preserveAspectRatio="none" aria-hidden="true">${[0, 1, 2].map(k => { const l = X(g).lvl[p][k], m = X(g).metro[k], own = m && m.p === p; return [0, 1, 2, 3, 4].map(i => `<rect x="${i * 10 + .6}" y="${k * 7 + .5}" width="8" height="5" rx="1" fill="${i < l ? TRACK[k].col : '#434b66'}"${own && i === 3 ? ' stroke="#fff" stroke-width="1"' : ''}/>`).join(''); }).join('')}</svg>`;
  const lvlText = (g, p) => TRACK.map((t, k) => t.name + ' ' + X(g).lvl[p][k]).join(', ');

  // ------------------------------------------------------------ on the board
  function knightSVG(T, k, sel) {
    const [x, y] = T.pt(k.v), U = T.U, col = T.colorOf(k.p), on = !!k.on;
    // a small figure, 20 units to a tile radius: helmet, tunic in the player's colour, a taller crest for more strength.
    // Awake: upright with its sword raised. Asleep: the same figure lying on its back, darker, the sword put away.
    const steel = on ? '#dfe4ec' : '#8d95a6', gold = on ? GOLD : '#a58a45';
    const crest = k.s === 1 ? '' : `<path d="${k.s === 2 ? 'M-1.5,-10.2Q-1.7,-13.2 .2,-13.6Q1.9,-12.4 1.5,-10.2Z' : 'M-3.2,-9.3L-3.9,-13.4L-1.6,-11.8L0,-14.4L1.6,-11.8L3.9,-13.4L3.2,-9.3Z'}" fill="${gold}" stroke-width="1"/>`;
    const man = `${crest}<path d="M-5.2,-2Q0,-4.2 5.2,-2L6.8,7.6Q0,9.6 -6.8,7.6Z" fill="${col}"/>${on ? '' : '<path d="M-5.2,-2Q0,-4.2 5.2,-2L6.8,7.6Q0,9.6 -6.8,7.6Z" fill="rgba(12,14,24,.24)" stroke="none"/>'}<path d="M-3.3,-3.4V-7A3.3,3.6 0 0 1 3.3,-7V-3.4Q0,-2 -3.3,-3.4Z" fill="${steel}"/><path d="M-2,-6.3H2M0,-6.3V-3.9" fill="none" stroke-width="1.2"/>`;
    const sword = '<path d="M7,2.6V-9.4" stroke-width="3.2" stroke-linecap="round"/><path d="M7,2.6V-9.4M5.4,-.4H8.6" stroke="#f1f4f9" stroke-width="1.5" stroke-linecap="round"/>';
    const text = (tx, ty) => `<text x="${tx}" y="${ty}" text-anchor="middle" style="font:800 10px system-ui,sans-serif;fill:${on ? '#fff' : '#d3d8e3'};stroke:${INK};stroke-width:2px;paint-order:stroke;stroke-linejoin:round">${k.s}</text>`;
    const fig = on ? `<ellipse cx="0" cy="8.6" rx="7.6" ry="2" fill="rgba(0,0,0,.4)" stroke="none"/>${sword}${man}${text(0, 6.7)}` : `<ellipse cx="0" cy="5.4" rx="10.5" ry="1.8" fill="rgba(0,0,0,.4)" stroke="none"/><g transform="translate(1.4,.4)rotate(-90)">${man}</g>${text(4, 4.3)}`;
    const pic = look('knight', x, y, col, U, on, k.s);
    return `<g class="ck-kn ${on ? 'up' : 'flat'}" data-xdo="ckKnight:${k.v}" aria-label="Knight ${k.s}${on ? ' awake' : ' asleep'}">${sel ? `<circle cx="${x}" cy="${y}" r="${U * .6}" class="ck-sel"/>` : ''}${pic}<g transform="translate(${x},${y})scale(${U * .038})" stroke="${INK}" stroke-width="1.5" stroke-linejoin="round">${pic ? text(on ? 0 : 4, on ? 3.4 : 4.3) : fig}${on && k.rest ? `<circle cx="-7" cy="-7.5" r="3.4" fill="#c9ced6" stroke-width="1"/><path d="M-7,-9.6v2.3h1.7" fill="none" stroke-width="1.1"/>` : ''}</g><circle cx="${x}" cy="${y}" r="${U * .5}" fill="transparent"/></g>`;
  }
  // ------------------------------------------------------------ the barbarians' way to the island (also in the bar, waySVG)
  // the ship, 24 x 24: its sail says how many steps are left; the sail turns red for the last two
  const shipNum = (left, y, col, edge) => `<text x="12" y="${y}" text-anchor="middle" style="font:800 11px system-ui,sans-serif;fill:${col}${edge}">${left}</text>`;
  const shipArt = left => (look('barb') ? look('barb') + shipNum(left, 13, left < 3 ? '#ffb3a3' : '#fff', `;stroke:${INK};stroke-width:2.4px;paint-order:stroke;stroke-linejoin:round`) : `<path d="M12 13v4" stroke="${INK}" stroke-width="2"/><path d="M4.6 1.6Q12 3.6 19.4 1.6Q18.2 7.4 19.4 13.6Q12 12 4.6 13.6Q5.8 7.4 4.6 1.6Z" fill="${left < 3 ? '#ff8d78' : '#f6ead0'}" stroke="${INK}" stroke-width="1.3" stroke-linejoin="round"/><path d="M.9 12.6Q1.6 18.6 5.4 21.2Q12 23.6 18.6 21.2Q22.4 18.6 23.1 12.6Q20.8 16.4 17.4 16.8H6.6Q3.2 16.4 .9 12.6Z" fill="#7d3423" stroke="${INK}" stroke-width="1.3" stroke-linejoin="round"/><path d="M5.6 19.2h12.8" stroke="#e2b27a" stroke-width="1.2" stroke-dasharray="2 2"/>${shipNum(left, 11.6, INK, '')}`);
  // the robber's cell, 24 x 24: he sits behind bars until the first attack, then it stands open and empty
  const cellArt = locked => look('cell', locked) || `<path d="M2 23V8Q2 1.5 12 1.5T22 8V23Z" fill="${locked ? '#aeb6c6' : '#2a3044'}" stroke="${INK}" stroke-width="1.4" stroke-linejoin="round"/>${locked ? `<path d="M7.6 23Q6.8 13.6 9.6 11.2A3.6 3.6 0 1 1 14.4 11.2Q17.2 13.6 16.4 23Z" fill="#26222b"/><path d="M7.4 2.8V23M16.6 2.8V23M2 17h20" stroke="${INK}" stroke-width="2.8"/><path d="M7.4 2.8V23M16.6 2.8V23M2 17h20" stroke="#eef2f8" stroke-width="1.3"/>` : `<path d="M2 23V8Q2 5 4 3.6L8 6V21Z" fill="none" stroke="#dfe4ec" stroke-width="1.3"/><path d="M5 5V22" stroke="#dfe4ec" stroke-width="1.1"/>`}`;
  const locked = g => X(g).attacks === 0;
  // The track as a piece of the board's frame, in the empty top right corner (laptop; on a phone the bar shows it).
  // B = the board: { fit, poly, big } of js/app.js. The hexagon boards have their outline here.
  const HULL = [[-5.55, 0], [-2.775, -4.806]], HULL_BIG = [[-7.05, -3.3], [-1.2, -6.45]];
  function trackAt(T) { // worked out for the top left, then mirrored: the frame's edge that faces that corner, moved out a little, and where it meets the top and the left of the picture
    const B = T.frame, U = T.U; if (!B) return null; const x = -(B.fit.x + B.fit.w) / U, y = B.fit.y / U, s = B.fit.w / U / 11.2; let best = null;
    const P = B.poly && B.poly.map(p => [-p[0], p[1]]), L = P ? P.map((p, i) => [p, P[(i + 1) % P.length]]) : [B.big ? HULL_BIG : HULL];
    for (const [a, b] of L) {
      let nx = b[1] - a[1], ny = a[0] - b[0]; const l = Math.hypot(nx, ny); if (l < 1e-6) continue; nx /= l; ny /= l; if (nx * a[0] + ny * a[1] < 0) { nx = -nx; ny = -ny; }
      if (nx > -.2 || ny > -.2) continue; const d = nx * a[0] + ny * a[1] + .2 * s, x0 = x + .1 * s, y0 = y + .1 * s, A = [(d - ny * y0) / nx, y0], C = [x0, (d - nx * x0) / ny]; // A on the top edge, C on the left edge
      const w = A[0] - x0, h = C[1] - y0; if (w <= 0 || h <= 0) continue; const r = w + h - Math.hypot(w, h); if (!best || r > best.r) best = { r, w, h, x0, y0, A, C, d, nx, ny, s };
    }
    return best && best.r > 1.4 * best.s ? best : null;
  }
  function trackSVG(g, T) {
    const q = trackAt(T); if (!q) return ''; const D = X(g), { s, d, nx, ny, A, C, x0, y0 } = q, U = T.U, f = n => (n * U).toFixed(1), fx = n => f(-n), left = K.STEPS - D.ship;
    // the steps run along the frame, from the narrow tip to the wide part with the cell, everywhere far enough from the edges for the ship
    const c = .4 * s, low = [x0 + c, (d + c - nx * (x0 + c)) / ny], top = [(d + c - ny * (y0 + c)) / nx, y0 + c], [p, z] = q.h > q.w ? [low, top] : [top, low], at = i => [p[0] + (z[0] - p[0]) * i / K.STEPS, p[1] + (z[1] - p[1]) * i / K.STEPS];
    const dots = Array.from({ length: K.STEPS + 1 }, (_, i) => { const [px, py] = at(i); return i === K.STEPS ? `<path d="M${fx(px)},${f(py - .16 * s)}l${f(.16 * s)},${f(.16 * s)}l${f(-.16 * s)},${f(.16 * s)}l${f(-.16 * s)},${f(-.16 * s)}z" fill="#ff8d78" stroke="${INK}" stroke-width="1.5"/>` : `<circle cx="${fx(px)}" cy="${f(py)}" r="${f(.08 * s)}" fill="${i < D.ship ? '#5f86a3' : '#f3e7c9'}" stroke="${INK}" stroke-width="1.2"/>`; }).join('');
    const pic = (art, [px, py], k) => `<svg x="${fx(px + k / 2)}" y="${f(py - k / 2)}" width="${f(k)}" height="${f(k)}" viewBox="0 0 24 24" overflow="visible">${art}</svg>`, tri = `${fx(x0)},${f(y0)} ${fx(A[0])},${f(A[1])} ${fx(C[0])},${f(C[1])}`;
    return `<g class="ck-track" data-xdo="ckShip" data-left="${left}" aria-label="Barbarians: ${plural(left, 'step')} away${locked(g) ? '. The robber is locked up until they land' : ''}"><polygon class="ck-tf" points="${tri}"/><polygon points="${tri}" fill="url(#seaG)"/><polygon points="${tri}" fill="url(#waves)"/>${dots}${pic(cellArt(locked(g)), [x0 + .47 * s, y0 + .5 * s], .8 * s)}${pic(shipArt(left), at(D.ship), .74 * s)}</g>`;
  }
  function wallSVG(T, v) {
    const pic = look('wall', ...T.pt(v), T.U); if (pic) return pic;
    const [x, y] = T.pt(v), U = T.U, a = x - U * .56, b = y + U * .2, w = U * 1, n = 5, s = w / (2 * n - 1);
    let d = `M${a},${b + U * .28}V${b}`; for (let i = 0; i < n; i++) d += `h${s}` + (i < n - 1 ? `v${U * .1}h${s}v${-U * .1}` : ''); d += `V${b + U * .28}Z`;
    return `<path d="${d}" fill="#b7a78e" stroke="${INK}" stroke-width="1" stroke-linejoin="round" class="ck-wall"/>`;
  }
  function metroSVG(T, v, k) { // a tall gate tower in the track's colour
    const pic = look('metro', k, ...T.pt(v), T.U); if (pic) return `<g class="ck-metro">${pic}</g>`;
    const [x, y] = T.pt(v), U = T.U, w = U * .2, t = y - U * .78, b = y + U * .28;
    return `<g class="ck-metro"><path d="M${x - w},${b}V${t + U * .14}h${-U * .06}V${t}h${w * .55}v${U * .08}h${w * .5}V${t}h${w * .5}v${U * .08}h${w * .5}V${t}h${w * .55}v${U * .14}h${-U * .06}V${b}Z" fill="${TRACK[k].col}" stroke="${INK}" stroke-width="1" stroke-linejoin="round"/><path d="M${x - w * .5},${b}v${-U * .2}a${w * .5},${w * .5} 0 0 1 ${w},0v${U * .2}z" fill="${INK}"/><circle cx="${x}" cy="${y - U * .32}" r="${U * .08}" fill="#fff3c4" stroke="${INK}"/></g>`;
  }
  // the merchant: a man in a wide hat and a robe in his owner's colour, a coin in his hand and a sack beside him, right of the
  // number; the tile he trades for has a rim in the same colour
  function stallSVG(T, h, p) {
    const [hx, hy] = T.hexAt(h), U = T.U, col = T.colorOf(p), pic = look('merchant', col, U), f1 = n => n.toFixed(1), rim = T.hexPts(h).map(([a, b]) => (hx + (a - hx) * .86).toFixed(1) + ',' + (hy + (b - hy) * .86).toFixed(1)).join(' ');
    return `<g class="ck-stall" data-h="${h}" aria-label="Merchant"><polygon points="${rim}" fill="none" stroke="${INK}" stroke-width="5.4" stroke-linejoin="round"/><polygon points="${rim}" fill="none" stroke="${col}" stroke-width="3" stroke-linejoin="round"/>
      ${pic ? `<g transform="translate(${f1(hx + U * .57)},${f1(hy + U * .06)})">${pic}</g></g>` : `<g transform="translate(${hx + U * .57},${hy + U * .06})scale(${U * .042})" stroke="${INK}" stroke-width="1.2" stroke-linejoin="round"><ellipse cx="0" cy="9" rx="8.6" ry="1.8" fill="rgba(0,0,0,.4)" stroke="none"/><path d="M-5.6,9Q-9.6,8.6 -8.8,5.2Q-8.2,3 -6.6,2.4L-7.4,.8H-4.4L-5,2.4Z" fill="#c79a5b"/><path d="M-5.2,9Q-5.4,.2 -2.4,-1.4H2.4Q5.4,.2 5.2,9Z" fill="${col}"/><path d="M-4.6,5.2H4.6" stroke="${GOLD}" stroke-width="1.6"/><circle cx="0" cy="-3.6" r="2.9" fill="#edc9a0"/><path d="M-6.6,-5.2Q0,-7.4 6.6,-5.2Q0,-3 -6.6,-5.2Z" fill="#5b3a1e"/><path d="M-3.2,-5.8Q-3,-10.4 0,-10.4Q3,-10.4 3.2,-5.8Q0,-4.8 -3.2,-5.8Z" fill="#5b3a1e"/><path d="M-3,-6.6Q0,-5.6 3,-6.6" fill="none" stroke="${GOLD}" stroke-width="1.3"/><circle cx="6.4" cy="1.4" r="3" fill="#f5cf52"/><path d="M6.4,-.1v3" stroke="#8f640c" stroke-width="1.1"/></g></g>`}`;
  }
  function over(c, T) {
    const g = c.g, D = X(g), sel = picked(c, T), a = aiming(T); let s = trackSVG(g, T);
    if (a && a.h != null) s += `<polygon points="${T.hexPts(a.h).map(q => q.join(',')).join(' ')}" fill="none" stroke="${GOLD}" stroke-width="5"/>`;
    D.metro.forEach((m, k) => { if (m) s += metroSVG(T, m.v, k); });
    D.walls.forEach(v => { s += wallSVG(T, v); });
    D.side.forEach(v => { if (g.vLevel[v] === 1 && g.vOwner[v] >= 0) { const [x, y] = T.pt(v), U = T.U; s += `<path d="M${x - U * .06},${y - U * .24}l${U * .1},${U * .16}l${-U * .12},${U * .1}l${U * .1},${U * .18}" fill="none" stroke="${INK}" stroke-width="2"/>`; } });
    if (T.S.mN !== g.logN) { T.S.merch = T.S.mNow; T.S.mNow = D.merch.p; T.S.mN = g.logN; } // whose it was before what is new (notice())
    if (D.merch.p >= 0) s += stallSVG(T, D.merch.h, D.merch.p);
    D.kn.forEach(k => { s += knightSVG(T, k, !!sel && sel.v === k.v); });
    const b = bothAt(c, T); if (b) { const [[ax, ay], [bx, by]] = T.edgeAt(b.e), q = (m, n) => (m + (n - m) * .28).toFixed(1); s += `<line x1="${q(ax, bx)}" y1="${q(ay, by)}" x2="${q(bx, ax)}" y2="${q(by, ay)}" stroke="#ffe08a" stroke-width="13" stroke-linecap="round"/>`; }
    return s;
  }

  // ------------------------------------------------------------ what can be tapped on the board
  const tapMoves = (L, at, key, ring, f) => uniq(L, m => m[key]).map(m => ({ at, id: m[key], ring, do: (c, T) => (f ? f(c, T, m) : send(T, m)) }));
  // a free piece on the coast (with Islands): the edge that was tapped, until road or ship is chosen
  const bothAt = (c, T) => (c.g.phase === 'ck.roads' && c.toAct.includes(c.seat) && T.S.both && T.S.both.n === c.g.logN ? T.S.both : null);
  function freeTaps(L) {
    const road = L.filter(q => q.e >= 0), ship = L.filter(q => q.s != null), on = s => road.some(q => q.e === s);
    return tapMoves(road.filter(q => !ship.some(m => m.s === q.e)), 'e', 'e').concat(tapMoves(ship, 'e', 's', false, (c, T, m) => { if (on(m.s)) { T.S.both = { n: c.g.logN, e: m.s }; T.render(); } else send(T, m); }));
  }
  const pickKnight = v => (c, T) => { T.S.kn = v; T.setMode(null); };
  function cardTaps(c, T, a) {
    const L = moves(c, 'play').filter(m => m.card === a.card), step = f => (cc, TT, m) => { f(m); TT.render(); };
    switch (a.card) {
      case 'crane': return tapMoves(L.filter(m => m.k === a.k), 'v', 'v', true);
      case 'engineering': case 'medicine': case 'intrigue': return tapMoves(L, 'v', 'v', true);
      case 'merchant': case 'tax': return tapMoves(L, 'h', 'h');
      case 'diplomacy': return tapMoves(L.filter(m => m.s == null), 'e', 'e').concat(tapMoves(L.filter(m => m.s != null), 'e', 's'));
      case 'smithing':
        if (a.v == null) return tapMoves(L.filter(m => m.v2 < 0), 'v', 'v', true, (cc, TT, m) => { if (L.some(q => q.v === m.v && q.v2 >= 0)) { a.v = m.v; TT.render(); } else send(TT, m); });
        return tapMoves(L.filter(m => m.v === a.v && m.v2 >= 0), 'v', 'v2', true);
      case 'invention': {
        if (a.h == null) return uniq([].concat(...L.map(m => [m.h, m.h2])).map(h => ({ h })), q => q.h).map(q => ({ at: 'h', id: q.h, do: () => { a.h = q.h; T.render(); } }));
        return L.filter(m => m.h === a.h || m.h2 === a.h).map(m => ({ at: 'h', id: m.h === a.h ? m.h2 : m.h, do: (cc, TT) => send(TT, m) })).concat([{ at: 'h', id: a.h, do: step(() => { a.h = null; }) }]);
      }
    }
    return [];
  }
  function taps(c, T) {
    const g = c.g, m = T.mode;
    if (BUILD.includes(g.phase)) {
      const sel = picked(c, T);
      if (m === 'ck.recruit') return moves(c, 'recruit').map(q => ({ at: 'v', id: q.v, do: q })).concat(busy(c).map(v => ({ at: 'v', id: v, ring: true, do: pickKnight(v) })));
      if (m === 'ck.wall') return tapMoves(moves(c, 'wall'), 'v', 'v', true, (cc, TT, q) => TT.act(q));
      if (m === 'ck.improve' && T.S.imp) return tapMoves(moves(c, 'improve').filter(q => q.k === T.S.imp.k), 'v', 'v', true);
      if (m === 'ck.move' && sel) return tapMoves(moves(c, 'move').filter(q => q.v === sel.v), 'v', 'to').concat(tapMoves(moves(c, 'displace').filter(q => q.v === sel.v), 'v', 'to', true));
      if (m === 'ck.chase' && sel) {
        const L = moves(c, 'chase').filter(q => q.v === sel.v && q.h >= 0); // (the pirate sent off the board has a button)
        return tapMoves(L, 'h', 'h', false, (cc, TT, q) => { const W = L.filter(x => x.h === q.h); if (W.length === 1) { send(TT, q); return; } TT.S.rob = W; TT.sheet(head('Rob who?') + `<div class="row wrap">${W.map((x, i) => playerBtn(cc, TT, x.from, 'ckRob:' + i)).join('')}</div>`); });
      }
      if (aiming(T)) return cardTaps(c, T, aiming(T));
      return [];
    }
    const L = legal(g, c.seat).filter(q => q.t === g.phase);
    if (g.phase === 'ck.pillage' || g.phase === 'ck.desert') return tapMoves(L, 'v', 'v', true);
    if (g.phase === 'ck.flee') return tapMoves(L, 'v', 'to');
    if (g.phase === 'ck.post') return tapMoves(L.filter(q => q.v >= 0), 'v', 'v'); // the strongest one comes first in the list
    if (g.phase === 'ck.roads') return freeTaps(L);
    return [];
  }
  // own knights that can do something now
  const busy = c => K.knightsOf(c.g, c.seat).map(k => k.v).filter(v => ['activate', 'promote', 'move', 'displace', 'chase'].some(t => moves(c, t).some(m => m.v === v)));

  // who a knight on corner v would chase: with Islands it can also be the pirate
  const foe = (c, v) => { const L = moves(c, 'chase').filter(m => m.v === v); return L.some(m => m.pirate) && !L.some(m => !m.pirate) ? 'pirate' : 'robber'; };

  // ------------------------------------------------------------ buttons
  function buttons(c, T, list) {
    const g = c.g, p = c.seat, k = picked(c, T), has = (t, v) => moves(c, t).some(m => m.v === v), cost = w => E.costOf(g, p, 'ck.' + w);
    if (k) return [ // the knight that was tapped, in place of the build buttons
      { id: 'ck.wake', label: k.on ? 'Awake' : 'Wake', cost: k.on ? undefined : cost('activate'), sub: k.on ? '✓' : undefined, ok: has('activate', k.v), do: (cc, TT) => TT.act({ t: 'ck.activate', v: k.v }) },
      { id: 'ck.up', label: 'Stronger', cost: k.s < 3 ? cost('promote') : undefined, sub: k.s < 3 ? undefined : 'top', ok: has('promote', k.v), do: (cc, TT) => TT.act({ t: 'ck.promote', v: k.v }) },
      { id: 'ck.move', label: 'Move', sub: 'or push', ok: has('move', k.v) || has('displace', k.v) },
      { id: 'ck.chase', label: 'Chase', sub: foe(c, k.v), ok: has('chase', k.v) },
      { id: 'ck.back', label: 'Back', sub: '✕', ok: true, do: (cc, TT) => { TT.S.kn = null; TT.setMode(null); } },
    ];
    const at = list.findIndex(q => q.id === 'trade' || q.id === 'end');
    list.splice(at, 0,
      { id: 'ck.recruit', label: 'Knight', cost: cost('recruit'), ok: moves(c, 'recruit').length > 0 || busy(c).length > 0 },
      { id: 'ck.wall', label: 'Wall', cost: cost('wall'), left: E.left(g, p, 'ck.wall'), ok: moves(c, 'wall').length > 0 });
    return list;
  }
  const playerBtn = (c, T, p, act, note) => (p < 0 ? `<button class="btn" data-xdo="${act}">Nobody</button>` : `<button class="btn" data-xdo="${act}" style="min-height:46px;border-color:${T.colorOf(p)}">${dot(T, p)}${T.esc(c.g.players[p].name)}${note != null ? ` · ${note}` : ''}</button>`);

  function extra(c, T) { // one line under the buttons, only when there is something to say
    const g = c.g, D = X(g), a = aiming(T), row = s => `<div class="ck-x">${s}</div>`;
    if (g.phase === 'setup') return g.sub === 'settle' && K.buildings(g, c.seat).length === 1 ? row('<span class="small muted">This second one starts as a city.</span>') : '';
    if (g.phase === 'roll') return D.force ? row(`<b>${cName('alchemy')} card: dice set to ${D.force[0]} + ${D.force[1]}</b>`) : moves(c, 'alchemy').length ? row(`<button class="btn grow" data-xdo="ckPlay:alchemy">${cName('alchemy')}: choose the dice</button>`) : '';
    if (!BUILD.includes(g.phase)) return '';
    if (a) return row(`<span class="grow"><b>${cName(a.card)} card</b> · ${a.card === 'smithing' && a.v != null ? 'Tap a second knight, also free.' : a.card === 'invention' && a.h != null ? 'Tap the tile to swap with.' : a.card === 'crane' ? 'Tap the city for the metropolis.' : cText(a.card, SEA(g))}</span>${a.card === 'smithing' && a.v != null ? '<button class="btn" data-xdo="ckOne">Only this one</button>' : ''}`);
    if (T.mode === 'ck.improve') return row('<span>Tap the city for the metropolis.</span>');
    if (T.mode === 'ck.chase' && SEA(g)) return moves(c, 'chase').some(m => m.v === T.S.kn && m.h < 0) ? row('<span class="grow small muted">Tap where the pirate goes.</span><button class="btn" data-xdo="ckAway">Pirate away</button>') : '';
    const swaps = uniq(moves(c, 'offer'), m => m.to);
    return swaps.length && !T.mode && !picked(c, T) ? row(`<b>Swap with</b>${swaps.map(m => playerBtn(c, T, m.to, 'ckSwap:' + m.to)).join('')}`) : '';
  }

  // ------------------------------------------------------------ questions
  // cards to pick out of `from`, right in the action box
  function chooser(c, T, from, count) {
    const key = c.g.logN + c.g.phase; if (!T.S.pay || T.S.pay.key !== key) T.S.pay = { key, got: from.map(() => 0) };
    const got = T.S.pay.got, n = E.sum(got);
    return { n, got, html: `<div class="ck-give">${from.map((k, r) => (k ? `<button class="btn" data-xdo="ckGive:${r}" ${got[r] >= k || n >= count ? 'disabled' : ''} aria-label="${kindName(c.g, r)}">${T.resIcon(r)}<b>${k - got[r]}</b>${got[r] ? `<em>−${got[r]}</em>` : ''}</button>` : '')).join('')}</div>` };
  }
  function giving(c, T, title, from, count, word) { // no line of text: cards and buttons must fit above the hand on a phone
    const q = chooser(c, T, from, count), t = c.g.phase;
    return { title, html: q.html, buttons: [{ label: `${word} ${q.n}/${count}`, primary: true, ok: q.n === count, do: (cc, TT) => { const cards = q.got.slice(); TT.S.pay = null; TT.act({ t, cards }); } }, { label: 'Reset', ok: q.n > 0, do: (cc, TT) => { TT.S.pay = null; TT.render(); } }] };
  }
  const freeCard = d => `${cName(d.why || 'roads')} card, no resources.`;
  function panel(c, T) {
    const g = c.g, d = E.phaseData(g), me = c.seat, D = X(g), L = legal(g, me).filter(m => m.t === g.phase), nm = p => T.name(p);
    switch (g.phase) {
      case 'ck.pillage': return { title: 'The barbarians take a city', text: 'Tap the city that becomes a town.' };
      case 'ck.reward': return { title: 'You held the island', text: 'Tied for most knights: take a progress card.', html: `<div class="ck-kinds k3" style="margin-top:6px">${TRACK.map((t, k) => `<button class="btn" data-xdo="ckReward:${k}" style="color:${t.col}" ${L.some(m => m.k === k) ? '' : 'disabled'}>${ic(ICON[k])}${t.name}</button>`).join('')}</div>` };
      case 'ck.toss': return { title: `Put back ${plural(d.left[me], 'card')}`, text: 'You may keep 4 progress cards.', buttons: [{ label: 'Pick a card', primary: true, do: (cc, TT) => cardSheet(cc, TT) }] };
      case 'ck.aqua': return { title: TRACK[0].levels[2], text: 'The roll gave you nothing: take one resource.', html: `<div class="ck-give">${[0, 1, 2, 3, 4].map(r => `<button class="btn" data-xdo="ckAqua:${r}" ${L.some(m => m.r === r) ? '' : 'disabled'} aria-label="${BASE[r]}">${T.resIcon(r)}</button>`).join('')}<button class="btn" data-xdo="ckAqua:-1">None</button></div>` };
      case 'ck.flee': return { title: 'Your knight must leave', text: 'Tap where it goes.' };
      case 'ck.pay': {
        const n = d.left[me], mine = g.players[me].res;
        if (d.why === 'harbor') return { title: `Swap with ${nm(d.to)}`, text: `Their ${cName('harbor')} card: give one commodity, get a hidden resource.`, html: `<div class="ck-pick">${mine.map((k, r) => (r > 4 && k ? `<button class="btn" data-xdo="ckComm:${r}">${T.resIcon(r)}${kindName(g, r)} <b>${k}</b></button>` : '')).join('')}</div>` };
        return d.to < 0 ? giving(c, T, `${cName('sabotage')}: lose ${n}`, mine, n, 'Lose') : giving(c, T, `${cName('wedding')}: give ${nm(d.to)} ${n}`, mine, n, 'Give');
      }
      case 'ck.guild': return giving(c, T, `${cName('guild')}: take ${d.count} from ${nm(d.to)}`, (D.me && D.me.peek && D.me.peek.res) || [], d.count, 'Take');
      case 'ck.spy': return { title: `${nm(d.to)}'s cards`, text: `${cName('spy')} card: you may take one.`, buttons: [{ label: 'Look', primary: true, do: (cc, TT) => cardSheet(cc, TT) }, { label: 'Take none', do: { t: 'ck.spy', i: '' } }] };
      case 'ck.desert': return { title: `${cName('treason')}: lose a knight`, text: 'Tap the knight that goes.' };
      case 'ck.post': return { title: `Place a knight, strength ${Math.max(...L.map(m => m.s))}`, text: `${cName('treason')} card, no resources. It is ${d.on ? 'awake' : 'asleep'}.`, buttons: [{ label: 'No knight', do: { t: 'ck.post', v: -1, s: 0 } }] };
      case 'ck.roads': if (SEA(g)) {
        const what = d.only || (L.some(m => m.s != null) ? 'road or ship' : 'road'), b = bothAt(c, T), done = { label: 'Done', do: { t: 'ck.roads', e: -1 } };
        return { title: `Build ${plural(d.left, 'free ' + what, d.only ? '' : 'free roads or ships')}`, text: `${freeCard(d)} ${b ? 'A road or a ship here?' : L.some(m => m.s != null && L.some(q => q.e === m.s)) ? 'On the coast you choose.' : 'Tap a glowing edge.'}`,
          buttons: b ? [{ label: 'Road', do: { t: 'ck.roads', e: b.e } }, { label: 'Ship', do: { t: 'ck.roads', s: b.e } }, { label: 'Back', do: (cc, TT) => { TT.S.both = null; TT.render(); } }] : [done] };
      }
        return { title: `Build ${plural(d.left, 'free road')}`, text: `${freeCard(d)} Tap a glowing edge.`, buttons: [{ label: 'Done', do: { t: 'ck.roads', e: -1 } }] };
    }
    return null;
  }
  function waiting(c, T) {
    const g = c.g, d = E.phaseData(g), L = c.toAct.map(p => T.name(p)).join(', ');
    return { 'ck.pillage': `${L}: which city falls?`, 'ck.reward': `${L} picks a reward card`, 'ck.toss': `${L}: too many progress cards`, 'ck.aqua': `${L} picks a resource`, 'ck.flee': `${L} moves a knight away`,
      'ck.pay': d && d.why === 'harbor' ? `${L} picks a commodity to swap` : `${L} gives cards`, 'ck.guild': `${L} looks at ${d ? T.name(d.to) : ''}'s hand`, 'ck.spy': `${L} looks at progress cards`, 'ck.desert': `${L}: which knight leaves?`, 'ck.post': `${L} places a knight`, 'ck.roads': `${L} builds free roads${SEA(g) ? ' or ships' : ''}` }[g.phase];
  }

  // ------------------------------------------------------------ sheets
  function shipSheet(c, T) {
    const g = c.g, D = X(g), o = outlook(g), left = K.STEPS - D.ship;
    const end = p => (o.hit.includes(p) ? '<span class="no">loses a city</span>' : o.best.includes(p) ? (o.best.length > 1 ? 'a card' : '1 point') : '');
    T.sheet(`${head('Barbarians')}<p class="small" style="margin:0 0 8px">Every ship on the event die is one step. <b>${plural(left, 'step')} to go.</b><br>Strength ${o.barb}: one for each city. Awake knights: ${o.def}.</p>
      <table class="ck-tab"><tr><th>If they land now</th><th>Awake</th><th>Knights</th><th>Tracks</th><th></th></tr>${K.seats(g).map(p => `<tr><td>${dot(T, p)}${T.esc(T.name(p))}</td><td><b>${o.by[p]}</b></td><td>${K.knightsOf(g, p).reduce((a, k) => a + k.s, 0)}</td><td>${barsSVG(g, p)}</td><td>${end(p)}</td></tr>`).join('')}</table>
      ${D.last ? `<p class="small muted" style="margin:10px 0 0">Last time: ${T.esc(attackText(g, D.last, c.seat).join(' '))}</p>` : '<p class="small muted" style="margin:10px 0 0">The robber is locked up until they have landed once.</p>'}`);
  }
  // the improvement board: one column a track, level 5 at the top. A level shows its building, its price, the numbers of the red die
  // that bring a card from then on, and what else it gives. o = { l: level now, off: cheaper by, own: the metropolis is yours,
  // holder: the name of another player who has it, last: that player is at level 5 }. Also on the In-person page
  const payIcon = k => `<svg viewBox="0 0 20 20" class="ri" aria-hidden="true">${good(K.PAYS[k])}</svg>`;
  const impRoof = k => `<div class="ck-roof">${ic(ICON[k])}<b>${TRACK[k].name}</b></div>`;
  function impRows(k, o) {
    const t = TRACK[k], tower = '<svg viewBox="0 0 20 20" class="ck-i" aria-hidden="true"><path d="M5 18V7H4V2h3v2h2V2h2v2h2V2h3v5h-1v11z" fill="currentColor"/></svg>';
    return '<div class="ck-lvls">' + [5, 4, 3, 2, 1].map(i => {
      const on = i <= o.l, next = i === o.l + 1, more = i === 3 ? t.third : i === 4 ? tower + (o.own ? 'Yours: 2 points' : o.holder ? `<span class="ck-who">${o.holder}</span><span style="flex:none">has it</span>` : 'Metropolis: 2 points') : i === 5 ? (o.own ? (on ? 'Yours for good' : 'Keeps it yours') : o.holder ? (o.last ? '' : tower + 'Takes it over') : tower + 'Keeps it yours') : '';
      return `<div class="ck-l l${i}${on ? ' on' : next ? ' next' : ''}" data-l="${i}"><svg viewBox="0 0 28 24" class="ck-bl" aria-hidden="true"><g fill="var(--k)" stroke="${INK}" stroke-width="1.2" stroke-linejoin="round" stroke-linecap="round">${BLD[k][i - 1]}</g></svg><div class="nm">${t.levels[i - 1]}</div><div class="pr">${on ? '<b class="ok">built</b>' : `<b>${Math.max(0, i - (next ? o.off || 0 : 0))}</b>${payIcon(k)}`}<span class="ck-rd${i === o.l ? ' now' : ''}">1–${i + 1}</span></div>${more ? `<div class="mo">${more}</div>` : ''}</div>`;
    }).join('') + '</div>';
  }
  // auto improve (Tim 2026-12-31: "an auto improve switch where if you get the commodities to improve that type, it automatically
  // pays for it at the end of your turn"): the tracks that are lit, kept with the settings of this device for each player's name
  const autoOf = (c, T) => ((T.pref('auto') || {})[(c.g.players[c.seat] || {}).name] || []);
  function atEnd(c, T) { // the page asks this again and again when End turn is tapped, until there is nothing left to pay for
    const g = c.g, p = c.seat, D = X(g), auto = autoOf(c, T); if (!auto.length) return null;
    const L = moves(c, 'improve').filter(m => auto.includes(m.k));
    for (const k of auto) {
      const W = L.filter(m => m.k === k), l = D.lvl[p][k] + 1; if (!W.length) continue;
      const what = `${TRACK[k].levels[l - 1]} (${TRACK[k].name.toLowerCase()} ${l}) for ${l} ${K.PAYS[k]}.`;
      if (W.length === 1) return { title: 'Auto improve', say: `You built ${what}`, do: W[0] };
      if (T.S.autoAsk === g.turns + ':' + k) continue; // asked already: End turn now ends it
      T.S.autoAsk = g.turns + ':' + k;
      return { title: 'Auto improve', say: `Tap the city for your ${TRACK[k].name.toLowerCase()} metropolis, or End turn to wait.`, then: () => { T.S.kn = T.S.play = null; T.S.imp = { k }; T.setMode('ck.improve'); } };
    }
    return null;
  }
  function rateWhy(c, r, rate) {
    const g = c.g, D = X(g), p = c.seat; if (rate !== 2) return null;
    return D.merch.p === p && g.hexRes[D.merch.h] === r ? 'your merchant' : g.turn === p && D.fleet.includes(r) ? `${cName('fleet')} card` : r >= 5 ? 'trade level 3' : null;
  }
  function improveSheet(c, T, card) { // card = played with Crane, 1 cheaper
    const g = c.g, p = c.seat, D = X(g), off = card ? 1 : 0, L = card ? moves(c, 'play').filter(m => m.card === card) : moves(c, 'improve');
    const col = (t, k) => {
      const l = D.lvl[p][k], next = l + 1, m = D.metro[k], own = m && m.p === p, ok = L.some(q => q.k === k), why = K.improveWhy(g, p, k, off), price = Math.max(0, next - off);
      const rows = impRows(k, { l, off, own, holder: m && !own ? T.esc(T.name(m.p)) : '', last: !!m && D.lvl[m.p][k] > 4 }), have = g.players[p].res[E.kindAt(g, K.PAYS[k])] || 0;
      return `<div class="ck-col" style="--k:${t.col}" data-track="${k}" data-level="${l}">${impRoof(k)}${rows}
        <button class="btn${ok ? ' primary' : ''}" data-xdo="ckDoImp:${k}${card ? ':' + card : ''}" aria-label="${next > 5 ? t.name + ' is complete' : `Build ${t.levels[next - 1]}: ${price} ${K.PAYS[k]}`}" ${ok ? '' : 'disabled'}>${next > 5 ? 'Complete' : `<span class="go">Build <b>${price}</b>${payIcon(k)}</span>`}</button>
        <div class="ck-hv">${ok || next > 5 || !building(c) || !why || /^Need \d/.test(why) ? `You have ${have}${payIcon(k)}` : T.esc(why)}</div>
        ${card || next > 5 ? '' : `<button class="btn ck-auto" data-xdo="ckAuto:${k}" aria-pressed="${auto.includes(k)}" aria-label="Auto improve ${t.name}">Auto</button>`}</div>`;
    }, auto = autoOf(c, T);
    T.sheet(`${head(card ? `${cName(card)} card: 1 cheaper` : 'Improve your cities')}<div class="ck-key"><span class="ck-rd">1–2</span>on the red die, with this colour rolled: a card${building(c) ? '' : ' · build on your turn'}</div><div class="ck-imp">${TRACK.map(col).join('')}</div>${card ? '' : '<div class="ck-key" style="margin:7px 0 0">Auto, when lit: End turn first builds what you can pay for</div>'}`);
  }
  function rowHTML(id, btn, note, sea) { return `<div class="ck-row" style="--k:${TRACK[K.DECK[id]].col}"><div class="grow"><b>${cName(id)}</b><div class="small muted">${cText(id, sea)}${note ? `<br><i>${note}</i>` : ''}</div></div>${btn}</div>`; }
  function cardSheet(c, T) { // own cards to look at and play; or the ones to put back, or a spied hand to take from
    const g = c.g, D = X(g), me = D.me || {}, act = c.toAct.includes(c.seat), toss = act && g.phase === 'ck.toss', spy = act && g.phase === 'ck.spy';
    const H = spy ? (me.peek && me.peek.cards) || [] : K.cardsOf(g, c.seat), can = new Set(moves(c, 'play').map(m => m.card)), ids = [...new Set(H)];
    if (moves(c, 'alchemy').length) can.add('alchemy');
    const row = id => {
      const n = H.filter(x => x === id).length, times = n > 1 ? ` ×${n}` : '';
      if (toss || spy) return rowHTML(id, `<button class="btn primary" data-xdo="${toss ? 'ckToss' : 'ckSpy'}:${id}">${toss ? 'Put back' : 'Take'}</button>`, times, SEA(g));
      const why = can.has(id) ? '' : id === 'alchemy' ? '' : g.phase === 'main' && act ? K.CARDS[id].no : '';
      return rowHTML(id, `<button class="btn${can.has(id) ? ' primary' : ''}" data-xdo="ckPlay:${id}" ${can.has(id) ? '' : 'disabled'}>Play${times}</button>`, why, SEA(g));
    };
    const pts = toss || spy ? [] : D.pts[c.seat] || [];
    T.sheet(`${head(toss ? 'Put one back' : spy ? `${T.esc(T.name(E.phaseData(g).to))}'s progress cards` : 'Your progress cards')}${ids.map(row).join('')}${pts.map(id => rowHTML(id, '<span class="small" style="padding-right:8px">on the table</span>')).join('')}${ids.length || pts.length ? '' : `<p class="small muted">None yet. ${TRACK.map(t => t.name).join(', ')}: improve a city, then the dice bring cards.</p>`}`);
  }
  const kindBtn = (c, T, r, act, note) => `<button class="btn" data-xdo="${act}:${r}">${T.resIcon(r)}<span>${kindName(c.g, r)}${note != null ? ' ' + note : ''}</span></button>`;
  function diceSheet(c, T) {
    const a = T.S.al || (T.S.al = { y: 0, r: 0 }), row = k => `<div class="ck-dice ${k}">${[1, 2, 3, 4, 5, 6].map(i => `<button class="btn${a[k] === i ? ' on' : ''}" data-xdo="ckDie:${k}${i}">${i}</button>`).join('')}</div>`;
    T.sheet(`${head(cName('alchemy'))}<div class="small muted">Yellow die</div>${row('y')}<div class="small muted">Red die (it also decides who draws cards)</div>${row('r')}<button class="btn primary block" data-xdo="ckSet" ${a.y && a.r ? '' : 'disabled'}>${a.y && a.r ? `Set ${a.y} + ${a.r} = ${a.y + a.r}` : 'Pick both'}</button>`);
  }
  function startCard(c, T, id) { // from the list of cards: straight away, a choice in the sheet, or a target on the board
    if (id === 'alchemy') { T.S.al = null; diceSheet(c, T); return; }
    const g = c.g, L = moves(c, 'play').filter(m => m.card === id); if (!L.length) return;
    if (id === 'crane') { improveSheet(c, T, id); return; }
    if (L[0].to != null) { T.sheet(`${head(cName(id))}<p class="small muted" style="margin:0 0 8px">${CARDS[id][1]}</p><div class="row wrap">${L.map(m => playerBtn(c, T, m.to, `ckTo:${id}:${m.to}`, id === 'treason' ? plural(K.knightsOf(g, m.to).length, 'knight') : plural(id === 'spy' ? K.nCards(g, m.to) : K.hand(g, m.to), 'card'))).join('')}</div>`); return; }
    if (L[0].r != null) { T.sheet(`${head(cName(id))}<p class="small muted" style="margin:0 0 8px">${CARDS[id][1]}</p><div class="ck-kinds${L.length < 4 ? ' k3' : L.length === 5 ? ' k5' : ''}">${L.map(m => kindBtn(c, T, m.r, `ckKind:${id}`, id === 'fleet' ? g.players[c.seat].res[m.r] : null)).join('')}</div>`); return; }
    if (L.length === 1 && Object.keys(L[0]).length === 2) { T.closeSheet(() => send(T, L[0])); return; }
    T.closeSheet(() => { T.S.kn = null; T.S.play = { card: id }; T.setMode('ck.play'); });
  }

  // ------------------------------------------------------------ the bar above the hand, the line in the other players' cards
  function waySVG(ship, free) { // the same track in one line: 7 steps over the water, then the robber's cell (free: he is out)
    const x = i => 13 + i * 21, left = K.STEPS - ship;
    return `<svg class="way" viewBox="0 0 190 24" aria-hidden="true"><rect x=".5" y="3.5" width="189" height="20" rx="5" fill="${look('way', 0) || '#1f4f73'}" stroke="${look('way', 1) || '#6b4a2b'}" stroke-width="1"/>${[0, 1, 2, 3, 4, 5, 6].map(i => `<circle cx="${x(i)}" cy="13.5" r="2.6" fill="${i < ship ? '#5f86a3' : '#f3e7c9'}"/>`).join('')}<path d="M${x(7) - 5},13.5l5,-5l5,5l-5,5z" fill="#ff8d78"/><g transform="translate(${x(ship) - 12},0)">${shipArt(left)}</g><g transform="translate(168,2)scale(.88)">${cellArt(!free)}</g></svg>`;
  }
  function mine(c, T) {
    const g = c.g, D = X(g), p = c.seat; if (p < 0 || !g.players[p]) return '';
    const o = outlook(g), n = K.nCards(g, p) + D.pts[p].length, left = K.STEPS - D.ship, way = waySVG(D.ship, !locked(g));
    const go = building(c) && moves(c, 'improve').length > 0, play = moves(c, 'play').length > 0 || moves(c, 'alchemy').length > 0;
    return `<div class="ck-bar"><button class="ck-b ck-ship${o.lose ? ' bad' : ''}" data-xdo="ckShip" aria-label="Barbarians: ${plural(left, 'step')} away, strength ${o.barb} against ${o.def}. Your knights ${o.by[p]}">${way}<b class="left">${plural(left, 'step')} to go</b><span class="t"><span>Barbarians <b class="r">${o.barb}</b></span><span>Knights <b>${o.def}</b></span><span>You <b>${o.by[p]}</b></span></span></button>
      <button class="ck-b ck-tr${go ? ' go' : ''}" data-xdo="ckImprove" aria-label="Improve your cities: ${lvlText(g, p)}">${barsSVG(g, p)}<span>Improve</span></button>
      <button class="ck-b ck-cards${n ? ' has' : ''}${play ? ' go' : ''}" data-xdo="ckCards" aria-label="${plural(n, 'progress card')}"><b>${n}</b><span>Progress</span></button></div>`;
  }
  function seat(c, T, p) {
    const g = c.g, s = K.strength(g, p), all = K.knightsOf(g, p).length, w = K.wallsOf(g, p), n = K.nCards(g, p);
    return `<div class="ck-seat" aria-label="${lvlText(g, p)}. Awake knights ${s}, progress cards ${n}, walls ${w}">${barsSVG(g, p)}<span class="${all ? '' : 'zero'}">${ic(SHIELD)}${s}</span><span class="${n ? '' : 'zero'}">${ic(CARD)}${n}</span>${w ? `<span>${ic(WALL)}${w}</span>` : ''}</div>`;
  }
  function dice(g) {
    const ev = X(g).ev, f = ev ? ev.f : null, col = f === 'ship' ? '#ff9d8a' : f == null ? '#6b7390' : TRACK[f].col;
    return { cls: ['yellow', 'red'], html: `<div class="ck-die" style="color:${col}" aria-label="${f === 'ship' ? 'Barbarians' : f == null ? 'Event die' : TRACK[f].name}">${f == null ? '' : f === 'ship' && look('barb') ? `<svg viewBox="0 0 24 24" class="ck-i" aria-hidden="true">${look('barb')}</svg>` : ic(f === 'ship' ? SHIP : ICON[f])}</div>` };
  }

  // ------------------------------------------------------------ log lines and news
  function attackText(g, a, me) { // [what happened, what came of it]
    const Nm = p => (p === me ? 'You' : g.players[p].name), won = `Knights ${a.def} held off barbarians ${a.barb}.`;
    const list = L => { const N = L.slice().sort((p, q) => (q === me) - (p === me)).map(Nm); return N.length > 1 ? N.slice(0, -1).join(', ') + ' and ' + N[N.length - 1] : N[0]; }; // you first
    if (a.win) return [won, a.hero >= 0 ? `${Nm(a.hero)} fought hardest: 1 point.` : a.tied.length ? `${list(a.tied)} fought hardest: a card each.` : ''];
    const lost = [...new Set((a.lost || []).map(q => q.p))];
    return [`Barbarians ${a.barb} beat knights ${a.def}.`, lost.length ? `${list(lost)} lost a city.` : ''];
  }
  const own = (g, e, k) => ((X(g).me && X(g).me.notes) || []).find(q => q.n === e.n && (!k || q.k === k));
  function describe(g, e, me, who) {
    const of = p => (p === me ? 'you' : (g.players[p] || {}).name), tr = k => TRACK[k].name.toLowerCase();
    const by = id => g.log.some(q => q.n === e.n - 1 && q.k === 'ck.play' && q.p === e.p && q.card === id); // the card it came from
    switch (e.k) {
      case 'ck.event': return e.f === 'ship' ? (e.ship >= K.STEPS ? 'The barbarians land!' : `The barbarians sail closer: ${plural(K.STEPS - e.ship, 'step')} to go`) : '';
      case 'ck.point': return `${who} drew ${cName(e.card)}: 1 point`;
      case 'ck.draw': { const q = own(g, e, 'draw'); return q ? `You drew ${cName(q.card)}` : `${who} drew a ${tr(e.deck)} card`; }
      case 'ck.improve': return `${who} built ${TRACK[e.track].levels[e.lvl - 1]} (${tr(e.track)} ${e.lvl}${by('crane') ? `, ${cName('crane')}: 1 cheaper` : ''})`;
      case 'ck.metro': return `${who} ${e.from >= 0 ? `took the ${tr(e.track)} metropolis from ${of(e.from)}` : `built the ${tr(e.track)} metropolis`}`;
      case 'ck.wall': return `${who} built a wall${e.free ? ` (free: ${cName('engineering')})` : ''}`;
      case 'city': return by('medicine') ? `${who} built a city (${cName('medicine')}: 2 ore, 1 wheat)` : undefined;
      case 'ck.recruit': return `${who} placed a knight`;
      case 'ck.activate': return `${who} woke a knight`;
      case 'ck.promote': return `${who} made a knight stronger: ${e.s}${e.free ? ` (free: ${cName('smithing')})` : ''}`;
      case 'ck.move': return `${who} moved a knight`;
      case 'ck.displace': return `${who} pushed away ${e.q === me ? 'your' : of(e.q) + '\'s'} knight`;
      case 'ck.flee': return e.to < 0 ? `${who} lost a knight: nowhere to go` : `${who} moved a knight away`;
      case 'ck.chase': return `${who} chased the ${e.pirate ? 'pirate' : 'robber'}`;
      case 'ck.fall': return `${who} lost a city to the barbarians`;
      case 'ck.attack': return attackText(g, e, me).join(' ').trim();
      case 'ck.give': { const q = own(g, e), what = q && q.cards ? cardsText(g, q.cards) : plural(e.c, 'card'); return e.to < 0 ? `${who} lost ${what}` : `${who} gave ${of(e.to)} ${what}`; }
      case 'ck.swap': { const q = own(g, e, 'swap'); return !e.ok ? `${who} asked ${of(e.to)}: no commodity` : q ? `You gave ${kindName(g, q.gave)} and got ${kindName(g, q.got)}` : `${who} swapped with ${of(e.to)}`; }
      case 'ck.desert': return `${who} lost a knight, strength ${e.s}`;
      case 'ck.post': return `${who} placed a knight, strength ${e.s} (free: ${cName('treason')})`;
      case 'ck.gain': return `${who} got ${e.c} ${kindName(g, e.r)}${e.why === 'aqua' ? ` (${TRACK[0].levels[2]}: empty roll)` : by('irrigation') ? ` (${cName('irrigation')})` : by('mining') ? ` (${cName('mining')})` : ''}`;
      case 'ck.unroad': return `${who} removed ${e.q === me ? 'your' : e.q === e.p ? 'their' : of(e.q) + '\'s'} ${e.ship ? 'ship' : 'road'}`;
      case 'ck.mono': return `${who} collected ${e.c} ${kindName(g, e.r)} (${cName(e.r > 4 ? 'monoCom' : 'monoRes')})`;
      case 'ck.play': return `${who} played ${cName(e.card)}${e.card === 'alchemy' ? `: ${e.y} + ${e.r}` : e.card === 'fleet' ? `: ${kindName(g, e.r)} 2:1` : e.card === 'encourage' ? ': knights wake for free' : e.to != null ? ` on ${of(e.to)}` : ''}`;
      case 'ck.toss': return `${who} put back a ${tr(e.deck)} card`;
      case 'ck.spy': { const q = own(g, e); return e.c ? `${who} took ${q && q.card ? cName(q.card) : 'a progress card'} from ${of(e.to)}` : `${who} took no card from ${of(e.to)}`; }
    }
    return undefined;
  }
  // ---- the notice in the middle (js/notice.js): every attack, and what is done to this seat. Things this seat chose itself
  // (which city falls, which cards to give) are not told again
  function attackNote(g, a, me) {
    const d = E.phaseData(g), Nm = p => (p === me ? 'You' : g.players[p].name), L = L0 => { const N = L0.slice().sort((p, q) => (q === me) - (p === me)).map(Nm); return N.length > 1 ? N.slice(0, -1).join(', ') + ' and ' + N[N.length - 1] : N[0]; };
    const S = [`${a.win ? 'The knights' : 'The barbarians'} won.`], lost = [...new Set((a.lost || []).map(q => q.p))], due = g.phase === 'ck.pillage' && d ? Object.keys(d.left).map(Number) : [], rest = lost.filter(p => p !== me), wait = due.filter(p => p !== me);
    if (a.win) { if (a.hero >= 0) S.push(`${Nm(a.hero)} fought hardest and ${a.hero === me ? 'get' : 'gets'} 1 point.`); else if ((a.tied || []).length) S.push(`${L(a.tied)} fought hardest: a progress card each.`); } else {
      if (lost.includes(me)) S.push('You lost a city: it is a town again.'); if (due.includes(me)) S.push('You must give up a city. Pick which one next.');
      if (rest.length) S.push(`${L(rest)} lost a city.`); if (wait.length) S.push(`${L(wait)} must give up a city.`); if (!lost.length && !due.length) S.push('Nobody had a city to lose.');
    }
    return { t: 'The barbarians attacked', nums: [['Barbarians', a.barb, '#ff9d8a'], ['Knights', a.def, '#6ee7a8']], d: S, good: a.win };
  }
  // tap anything on the board (js/board-info.js). A knight and the barbarians' way answer their own tap (actions below)
  const ownOf = (c, p) => (p === c.seat ? 'Your' : `${(c.g.players[p] || {}).name}'s`);
  function info(c, T) {
    const g = c.g, D = X(g), U = T.U, out = [];
    D.metro.forEach((m, k) => { if (m) out.push({ v: m.v, t: `${ownOf(c, m.p)} ${TRACK[k].name.toLowerCase()} metropolis`, pts: 4, d: ["Barbarians can't take it."] }); });
    D.walls.forEach(v => out.push({ v, d: ['City wall: 2 more cards are safe from a 7.'] }));
    D.side.forEach(v => { if (g.vLevel[v] === 1 && g.vOwner[v] >= 0) out.push({ v, t: `${ownOf(c, g.vOwner[v])} fallen city`, d: ['Counts as a town until it is built up again.'] }); });
    if (D.merch.p >= 0) { const [x, y] = T.hexAt(D.merch.h), me = D.merch.p === c.seat, r = g.hexRes[D.merch.h]; out.push({ xy: [x + U * .57, y + U * .06], r: .42, t: `${ownOf(c, D.merch.p)} merchant`, d: [r >= 0 ? `${me ? 'You trade' : 'They trade'} ${E.kinds(g)[r]} 2:1 with the bank.` : 'No cards to trade on a desert.', `Worth 1 point to ${me ? 'you' : 'them'}.`] }); }
    return out;
  }
  function notice(c, T, e, newer, o) {
    const g = c.g, me = c.seat, who = p => (g.players[p] || {}).name, here = (k, f) => newer.find(q => q.k === k && f(q)), d = E.phaseData(g), mustI = k => g.phase === k && c.toAct.includes(me);
    if (e.k === 'ck.attack') { const D = X(g).last; return attackNote(g, D && D.barb === e.barb && D.def === e.def ? D : e, me); }
    if (me < 0) return null;
    const left = kn => (!kn ? 'Pick where it goes.' : kn.to < 0 ? 'It had nowhere to go: you lost it.' : 'It moved to another corner.'), mine = q => q.p === me;
    const isM = q => q.k === 'ck.play' && q.card === 'merchant', before = isM(e) ? g.log.filter(q => q.n < e.n && isM(q)).pop() : null, merch = before ? before.p : T.S.merch; // whose the merchant was
    if (e.p === me) { // cards and knights that went without a question
      const by = e.k === 'ck.give' ? (e.why === 'sabotage' ? g.turn : e.to) : g.turn, forced = here('ck.play', q => q.p === by && q.p !== me);
      if (e.k === 'ck.give' && by !== me && (e.why === 'guild' || forced)) { const q = own(g, e, 'gave'); return { t: `${who(by)} played ${cName(e.why)}`, d: [`You lost ${q ? cardsText(g, q.cards) : plural(e.c, 'card')}.`] }; }
      if (e.k === 'ck.desert' && forced) return { t: `${who(by)} played ${cName('treason')}`, d: [`You lost a knight, strength ${e.s}.`] };
      return null;
    }
    const N = who(e.p);
    switch (e.k) {
      case 'ck.displace': return e.q === me ? { t: `${N}'s knight drove yours away`, d: [left(here('ck.flee', mine))] } : null;
      case 'ck.metro': return e.from === me ? { t: `${N} took your ${TRACK[e.track].name.toLowerCase()} metropolis`, d: ['You lose its 2 points.'] } : null;
      case 'ck.unroad': return e.q === me ? { t: `${N} played ${cName('diplomacy')}`, d: [`They removed one of your ${e.ship ? 'ships' : 'roads'}.`] } : null;
      case 'ck.spy': { const q = own(g, e, 'taken'); return e.to === me && e.c ? { t: `${N} played ${cName('spy')}`, d: [`They took ${q ? `your ${cName(q.card)} card` : 'one of your progress cards'}.`] } : null; }
      case 'ck.swap': { const q = own(g, e, 'swap'); return e.to === me && e.ok ? { t: `${N} played ${cName('harbor')}`, d: q ? [`You gave 1 ${kindName(g, q.gave).toLowerCase()} and got 1 ${kindName(g, q.got).toLowerCase()}.`] : ['They swapped a card with you.'] } : null; }
      case 'ck.play': {
        const t = `${N} played ${cName(e.card)}`;
        if (e.card === 'merchant' && merch === me) return { t, d: ['You lose the merchant: its point and its 2:1 trade.'] };
        if (e.card === 'intrigue') { const kn = here('ck.flee', q => q.p === me && q.v === e.v), ask = mustI('ck.flee') && d.from === e.v; return kn || ask ? { t, d: ['Your knight had to leave its corner.', left(kn)] } : null; }
        if (e.card === 'treason' && e.to === me && mustI('ck.desert')) return { t, d: ['One of your knights deserts.', 'Pick which one.'] };
        if ((e.card === 'sabotage' || e.card === 'wedding') && mustI('ck.pay') && d.why === e.card) return { t, d: [e.card === 'sabotage' ? `Give back ${plural(d.left[me], 'card')}: half of your hand.` : `Give them ${plural(d.left[me], 'card')} of your choice.`] };
        if ((e.card === 'monoRes' || e.card === 'monoCom') && o.lost > 0) return { t: `${t}: ${kindName(g, e.r).toLowerCase()}`, d: [`You lost ${o.lost} ${kindName(g, e.r).toLowerCase()}.`] };
      }
    }
    return null;
  }
  // our own three sounds, short and soft: a wave as the ship moves on, two low drums when the barbarians win, two notes when they are held off
  if (root.FX) {
    root.FX.define('ckShip', k => { k.noise({ f: 700, f2: 350, filter: 'lowpass', q: .7, dur: .28, a: .08, vol: .22 }); k.tone({ f: 196, f2: 165, dur: .24, a: .05, vol: .08 }); }, 'moves');
    root.FX.define('ckRaid', k => { [[0, 110, 55, .3], [.16, 90, 45, .26]].forEach(([at, f, f2, vol]) => { k.tone({ at, f, f2, dur: .2, a: .008, vol }); k.noise({ at, f: 500, filter: 'lowpass', dur: .06, vol: .14 }); }); }, 'moves');
    root.FX.define('ckHeld', k => { k.tone({ f: 523, dur: .18, a: .01, vol: .1, type: 'triangle' }); k.tone({ f: 659, dur: .24, a: .01, vol: .1, type: 'triangle', at: .12 }); }, 'moves');
  }
  function fx(c, T, e) {
    if (typeof e.k !== 'string' || !e.k.startsWith('ck.')) return undefined;
    const g = c.g, other = e.p !== c.seat, say = s => { if (s) T.toast(s); }, line = () => describe(g, e, c.seat, other ? (g.players[e.p] || {}).name : 'You');
    const spot = v => { if (other && v >= 0) T.mark('v', v); };
    switch (e.k) {
      case 'ck.event': if (e.f === 'ship') T.FX.play('ckShip'); break;
      case 'ck.attack': T.FX.play(e.win ? 'ckHeld' : 'ckRaid'); T.S.atk = g.logN; break; // the notice says the rest
      case 'ck.fall': T.mark('v', e.v); if (other && T.S.atk !== g.logN) say(line()); break; // the city somebody picked after the attack
      case 'ck.draw': case 'ck.point': if (!other) { T.FX.play('cardFlip'); say(line()); } break;
      case 'ck.metro': T.FX.play('ding'); say(line()); T.mark('v', e.v); break;
      case 'ck.improve': T.FX.play('chip'); break;
      case 'ck.wall': case 'ck.recruit': case 'ck.post': T.FX.play('place'); spot(e.v); break;
      case 'ck.activate': case 'ck.promote': T.FX.play('chip'); spot(e.v); break;
      case 'ck.move': case 'ck.flee': T.FX.play('slide'); spot(e.to); break;
      case 'ck.displace': T.FX.play('capture'); spot(e.to); if (e.q === c.seat) say(line()); break;
      case 'ck.play': T.FX.play('cardSlide'); if (other) say(line()); if (e.h != null && e.card !== 'invention') T.mark('h', e.h); break;
      case 'ck.give': case 'ck.swap': case 'ck.spy': T.FX.play('cardDeal'); if (own(g, e)) say(line()); break;
      case 'ck.gain': case 'ck.mono': T.FX.play('cardDeal'); break;
      case 'ck.desert': T.FX.play('miss'); if (!other) say(line()); break;
      case 'ck.toss': T.FX.play('cardSlide'); break;
    }
    return true;
  }

  // ------------------------------------------------------------ How to play
  const deckText = (k, sea) => `<p><b style="color:${TRACK[k].col}">${TRACK[k].name} cards</b></p><ul>${Object.keys(K.COUNT[k]).map(id => `<li><b>${cName(id)}</b>: ${cText(id, sea)}</li>`).join('')}</ul>`;
  const RULES = `<p><b>13 points win.</b> Your second start building is a city.</p>
<p><b>Cities</b> on wood, sheep and ore give 1 resource and 1 commodity: paper, cloth or coin. On brick and wheat they give 2 as always.</p>
<p><b>Improve.</b> Paper buys science, cloth buys trade, coin buys politics. Level 1 costs 1, level 2 costs 2, up to level 5. At level 3, science gives you a resource whenever a roll brings you nothing, trade lets you trade commodities 2:1, and politics lets knights reach strength 3. The first player at level 4 gets that track's metropolis: 2 more points, and barbarians can't take that city. A player who reaches level 5 first takes it away.</p>
<p><b>Event die.</b> Each roll has a third die: 3 sides show the ship, the others one track each. On a track, everyone whose level is high enough for the red die draws a progress card. You keep at most 4, and you can play as many as you like after your roll.</p>
<p><b>Barbarians.</b> Each ship is one step. At step 7 they land with strength 1 for every city on the island. Awake knights of all players defend together. Too weak: whoever defended least loses a city (it becomes a town). Strong enough: whoever defended most gets 1 point; if tied, a card each. Then all knights fall asleep. The robber is locked up until the first landing.</p>
<p><b>Knights</b> stand on an empty corner at your road. Placing one costs sheep and ore; it starts asleep with strength 1. Wheat wakes it. Sheep and ore make it stronger, once per turn. Tap a knight to use it. A knight woken on an earlier turn can move along your roads, push away a weaker knight, or chase the robber; then it sleeps again. Other players can't build on its corner or past it.</p>
<p><b>Walls</b> cost 2 brick and go under a city, 3 at most. Each lets you hold 2 more cards when a 7 is rolled.</p>
<p><b>Not in this game:</b> development cards and Largest Army.</p>`;

  const actions = {
    ckShip: (c, T) => shipSheet(c, T),
    ckImprove: (c, T) => improveSheet(c, T),
    ckAuto(c, T, k) { const n = c.g.players[c.seat].name, A = autoOf(c, T), on = A.includes(+k) ? A.filter(q => q !== +k) : A.concat(+k).sort(); T.pref('auto', Object.assign({}, T.pref('auto'), { [n]: on })); improveSheet(c, T); },
    ckCards: (c, T) => cardSheet(c, T),
    ckKnight(c, T, v) {
      const k = K.knightAt(c.g, +v); if (!k) return;
      if (k.p === c.seat && building(c)) { T.S.play = null; T.S.kn = T.S.kn === k.v ? null : k.v; T.setMode(null); return; }
      T.tell(`${ownOf(c, k.p)} knight`, `Strength ${k.s}, ${k.on ? 'awake: it fights the barbarians.' : 'asleep: it doesn\'t fight until it is woken with 1 wheat.'}`);
    },
    ckRob(c, T, i) { const m = (T.S.rob || [])[+i]; T.closeSheet(() => { if (m) send(T, m); }); },
    ckAway(c, T) { const m = moves(c, 'chase').find(q => q.v === T.S.kn && q.h < 0); if (m) send(T, m); },
    ckOne(c, T) { const a = aiming(T); if (a) send(T, { t: 'ck.play', card: 'smithing', v: a.v, v2: -1 }); },
    ckDoImp(c, T, arg) {
      const [k, card] = arg.split(':'), L = (card ? moves(c, 'play').filter(m => m.card === card) : moves(c, 'improve')).filter(m => m.k === +k); if (!L.length) return;
      T.closeSheet(() => { if (L.length === 1) { send(T, L[0]); return; } T.S.kn = null; if (card) T.S.play = { card, k: +k }; else T.S.imp = { k: +k }; T.setMode(card ? 'ck.play' : 'ck.improve'); });
    },
    ckPlay: (c, T, id) => startCard(c, T, id),
    ckTo(c, T, arg) { const [card, to] = arg.split(':'); T.closeSheet(() => send(T, { t: 'ck.play', card, to: +to })); },
    ckKind(c, T, arg) { const [card, r] = arg.split(':'); T.closeSheet(() => send(T, { t: 'ck.play', card, r: +r })); },
    ckDie(c, T, a) { T.S.al = Object.assign({ y: 0, r: 0 }, T.S.al, { [a[0]]: +a[1] }); diceSheet(c, T); },
    ckSet(c, T) { const a = T.S.al; if (!a || !a.y || !a.r) return; T.S.al = null; T.closeSheet(() => T.act({ t: 'ck.alchemy', y: a.y, r: a.r })); },
    ckSwap(c, T, to) { const L = moves(c, 'offer').filter(m => m.to === +to); if (L.length) T.sheet(`${head(`${cName('harbor')} with ${T.esc(T.name(+to))}`)}<p class="small muted" style="margin:0 0 8px">Give one resource. They pick a commodity for it, if they have one.</p><div class="ck-kinds${L.length < 4 ? ' k3' : L.length === 5 ? ' k5' : ''}">${L.map(m => kindBtn(c, T, m.r, `ckSwapR:${to}`)).join('')}</div>`); },
    ckSwapR(c, T, arg) { const [to, r] = arg.split(':'); T.closeSheet(() => T.act({ t: 'ck.offer', to: +to, r: +r })); },
    ckGive(c, T, r) { if (T.S.pay) { T.S.pay.got[+r]++; T.render(); } },
    ckComm(c, T, r) { T.act({ t: 'ck.pay', cards: c.g.players[c.seat].res.map((_, i) => (i === +r ? 1 : 0)) }); },
    ckReward: (c, T, k) => T.act({ t: 'ck.reward', k: +k }),
    ckAqua: (c, T, r) => T.act({ t: 'ck.aqua', r: +r }),
    ckToss: (c, T, i) => T.closeSheet(() => T.act({ t: 'ck.toss', i })),
    ckSpy: (c, T, i) => T.closeSheet(() => T.act({ t: 'ck.spy', i })),
  };

  E.X.ui('ck', {
    kinds: {
      cloth: { name: 'Cloth', get col() { return TRACK[1].col; }, get icon() { return good('cloth'); } },
      coin: { name: 'Coin', get col() { return TRACK[2].col; }, get icon() { return good('coin'); } },
      paper: { name: 'Paper', get col() { return TRACK[0].col; }, get icon() { return good('paper'); } },
    },
    draw: { TRACK, ICON, SHIP, SHIELD, WALL, CARD, ic, waySVG, barsSVG, knightSVG, wallSVG, metroSVG, attackText, impRoof, impRows, payIcon }, // for In-person play (tracker.html)
    over, taps, buttons, panel, extra, waiting, seat, mine, dice, describe, fx, notice, info, atEnd, rateWhy, actions,
    cards: Object.fromEntries(Object.keys(CARDS).map(id => [id, { name: cName(id) }])),
    seatOff: ['dev', 'knights'],
    noTown: (g, v) => !!K.knightAt(g, v), // nobody builds where a knight stands: no odds on top of it
    pace: { 'ck.attack': 3600, 'ck.fall': 3600, 'ck.play': 1500, 'ck.recruit': 1200, 'ck.wall': 1100, 'ck.metro': 1900, 'ck.improve': 1200, 'ck.move': 1200, 'ck.displace': 1500, 'ck.flee': 1200, 'ck.chase': 900 },
    vp: () => 13,
    rules: (o, on) => { const sea = (on || []).includes('sea'); return (sea ? RULES.replace('<b>13 points win.</b>', '<b>The map says how many points win.</b>') : RULES) + [0, 1, 2].map(k => deckText(k, sea)).join(''); },
  });
})(window);
