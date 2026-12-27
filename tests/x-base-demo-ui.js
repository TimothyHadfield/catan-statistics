// The page file of the demo expansion (tests/x-base-demo.cjs): goes through every field of docs/expansions/API.md
// section 8. Tests only (tests/x-base-ui.mjs serves it as js/x/demo-ui.js); copy from it. __xui counts what ran.
(function (root) {
  'use strict';
  const E = root.CatanEngine, ran = root.__xui = {}, hit = k => { ran[k] = (ran[k] || 0) + 1; };
  const D = g => g.x.demo, SHELL = 5;
  const boat = (T, e, p) => { const [[ax, ay], [bx, by]] = T.edgeAt(e); return `<line x1="${ax * .75 + bx * .25}" y1="${ay * .75 + by * .25}" x2="${ax * .25 + bx * .75}" y2="${ay * .25 + by * .75}" stroke="${T.colorOf(p)}" stroke-width="9" stroke-dasharray="7 4"/>`; };
  const ui = {
    kinds: { shell: { name: 'Shell', col: '#c98fb8', icon: '<path d="M10 3c5 0 8 5 8 9l-8 5-8-5c0-4 3-9 8-9z" fill="#f3d6ea"/>' } },
    goods: { coin: { name: 'Coin', icon: '<circle cx="10" cy="10" r="7" fill="#e2b845"/>' } },
    cards: { 'demo.luck': { name: 'Luck', play(c, T) { T.act({ t: 'play', card: 'demo.luck' }); } } },
    tiles: { '-91': { fill: 'url(#demoBar)', svg: (x, y, U) => `<circle cx="${x}" cy="${y}" r="${U * .2}" fill="#fff"/>` } },
    defs: '<pattern id="demoBar" width="8" height="8" patternUnits="userSpaceOnUse"><rect width="8" height="8" fill="#2b5f80"/></pattern>',
    buildings: { 3: (x, y, U, col) => `<circle cx="${x}" cy="${y}" r="${U * .3}" fill="${col}" class="demo-b3"/>` },
    under: (c, T) => Object.keys(D(c.g).boat).map(e => boat(T, +e, D(c.g).boat[e])).join(''),
    over: (c, T) => { const h = D(c.g).pirate; if (h < 0) return ''; const [x, y] = T.hexAt(h); return `<circle cx="${x}" cy="${y}" r="${T.U * .3}" fill="#222" class="demo-pirate"/>`; },
    taps(c, T) {
      const g = c.g, L = E.legal(g, c.seat);
      if (T.mode === 'demo.boat' || (g.phase === 'setup' && g.sub === 'road') || g.phase === 'roads') return L.filter(m => m.t === 'demo.boat').map(m => ({ at: 'e', id: m.e, do: m }));
      if (g.phase === 'robber') return L.filter(m => m.t === 'demo.pirate').map(m => ({ at: 'h', id: m.h, do: m }));
      if (g.phase === 'demo.gift') return L.filter(m => m.t === 'demo.gift' && m.yes).map(m => ({ at: 'v', id: g.vOwner.indexOf(c.seat), ring: true, do: m }));
      return [];
    },
    buttons(c, T, list) {
      const L = E.legal(c.g, c.seat), at = list.findIndex(q => q.id === 'end');
      list.splice(at, 0, { id: 'demo.boat', label: 'Boat', cost: E.costOf(c.g, c.seat, 'demo.boat'), left: E.left(c.g, c.seat, 'demo.boat'), ok: L.some(m => m.t === 'demo.boat') },
        { id: 'demo.sail', label: 'Sail', sub: 'end', ok: L.some(m => m.t === 'demo.sail'), do: { t: 'demo.sail' } });
      return list;
    },
    panel(c, T) {
      const L = E.legal(c.g, c.seat);
      if (c.g.phase === 'demo.pick') return { title: 'Pick a card', html: `<div class="row wrap">${L.filter(m => m.r >= 0).map(m => `<button class="btn sm" data-xdo="demoPick:${m.r}">${T.resIcon(m.r)}</button>`).join('')}</div>`, buttons: [{ label: 'None', do: { t: 'demo.pick', r: -1 } }] };
      if (c.g.phase === 'demo.gift') return { title: 'A gift?', text: 'The giver picks a card too.', buttons: [{ label: 'Yes', primary: true, do: { t: 'demo.gift', yes: true } }, { label: 'No', do: (cc, t) => t.act({ t: 'demo.gift', yes: false }) }] };
      return { title: 'At sea', buttons: L.map(m => ({ label: m.t === 'demo.dock' ? 'Dock' : 'Drift', do: m })) };
    },
    extra(c, T) { T.S.seen = (T.S.seen || 0) + 1; return E.legal(c.g, c.seat).some(m => m.t === 'demo.swap') ? '<button class="btn sm" data-xdo="demoSwap">Swap a shell</button>' : ''; },
    waiting: (c, T) => `${c.toAct.map(T.name).join(', ')} at sea`,
    seat: (c, T, p) => `<span class="small muted">${D(c.g).coin[p]} coins</span>`,
    mine: (c, T) => (D(c.g).me ? `<span class="small muted demo-mine">Secret ${D(c.g).me.secret}</span>` : ''),
    seatOff: ['knights'],
    dice: (g, d) => ({ cls: ['', 'red'], html: '<span class="demo-die">+</span>' }),
    describe(g, e, me, who) { return e.k === 'demo.boat' ? `${who} built a boat` : e.k === 'demo.found' ? `${who} found land` : e.k === 'demo.pick' || e.k === 'demo.swap' || e.k === 'demo.luck' || e.k === 'demo.pirate' ? '' : undefined; },
    fx: (c, T, e) => e.k === 'demo.boat',
    pace: { 'demo.boat': 400 },
    options: [
      { id: 'plain', label: 'Base board', sub: 'One gold tile' },
      { id: 'vp', label: 'Points', values: (n, o) => [[5, '5'], [8, '8'], [12, '12', n > 3]], def: 8 },
      { id: 'ghost', label: 'Ghost', show: n => n < 6, def: false },
    ],
    off: o => (o.plain ? [] : ['board', 'balanced', 'spread']),
    vp: o => o.vp,
    rules: '<p>Boats run on sea edges. Shells swap for any card.</p>',
    actions: {
      demoPick(c, T, r) { T.act({ t: 'demo.pick', r: +r }); },
      demoSwap(c, T) { T.pickCards({ title: 'Swap for', count: 1, from: [1, 1, 1, 1, 1], onDone: got => T.act({ t: 'demo.swap', r: got.findIndex(k => k > 0) }) }); },
    },
  };
  for (const k of ['under', 'over', 'taps', 'buttons', 'panel', 'extra', 'waiting', 'seat', 'mine', 'dice', 'describe', 'fx', 'off', 'vp']) { const f = ui[k]; ui[k] = (...a) => { hit(k); return f(...a); }; }
  for (const k of Object.keys(ui.actions)) { const f = ui.actions[k]; ui.actions[k] = (...a) => { hit(k); return f(...a); }; }
  E.X.ui('demo', ui);
})(window);
