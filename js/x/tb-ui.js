// Variants and scenarios (key tb): the page (docs/expansions/API.md, section 8). Rules: tb.js, computer player: tb-ai.js.
// Built in parts, as tb.js is. A part = { on(s), under, over, spots, buttons, extra, seat, mine, panel: { phase: f },
// wait: { phase: f }, log: { kind: f } }; `s` = st.x.tb. At the bottom they are put together into one E.X.ui.
(function (root) {
  'use strict';
  const E = root.CatanEngine, M = E.X.mods.tb, D = M.data, F = M.fn;
  const S = g => g.x.tb, O = g => g.rules.x.tb, RES = ['wood', 'brick', 'sheep', 'wheat', 'ore'];
  const parts = [], actions = {}, plural = (n, w) => `${n} ${w}${n === 1 ? '' : 's'}`;

  // ============================================================ tools
  let memo = {};
  const legal = c => { if (memo.g !== c.g || memo.p !== c.seat) memo = { g: c.g, p: c.seat, L: c.seat >= 0 ? E.legal(c.g, c.seat) : [] }; return memo.L; };
  const all = (c, t) => legal(c).filter(m => m.t === t), one = (c, t) => legal(c).find(m => m.t === t);
  const mine = c => c.seat >= 0 && !c.review && c.toAct.includes(c.seat);
  const data = c => E.phaseData(c.g) || {};
  const nm = (g, p, me) => (p === me ? 'you' : (g.players[p] || {}).name || ''); // inside a sentence
  const dot = (T, p) => `<i class="pc" style="background:${T.colorOf(p)}"></i>`;
  // a move as a button: actions.tbDo sends it (and closes the sheet it was in)
  const mv = (T, m) => `data-xdo="tbDo:${T.esc(JSON.stringify(m))}"`;
  actions.tbDo = (c, T, a) => { const m = JSON.parse(a), sh = document.querySelector('#sheet'); if (sh && !sh.hidden) T.closeSheet(() => T.act(m)); else T.act(m); };
  const cardBtns = (T, moves, label) => `<div class="tb-cards">${moves.map(m => `<button class="btn" ${mv(T, m)} aria-label="${RES[m.r]}">${T.resIcon(m.r)}${label ? `<b>${label(m)}</b>` : ''}</button>`).join('')}</div>`;
  const seatBtn = (T, p, at, sub, on) => `<button class="btn${on ? ' primary' : ''}" ${at} aria-pressed="${!!on}" style="border-color:${T.colorOf(p)}"><span>${dot(T, p)}${T.esc(T.name(p))}</span>${sub ? `<small>${sub}</small>` : ''}</button>`;
  const seatBtns = (c, T, moves, key) => `<div class="tb-seats">${moves.map(m => seatBtn(T, m[key], mv(T, m), plural(cardsOf(c, m[key]), 'card'))).join('')}</div>`;
  const cardsOf = (c, p) => { const r = c.g.players[p].res; return Array.isArray(r) ? E.sum(r) : r; };
  const ico = (svg, s) => `<svg viewBox="0 0 20 20" width="${s || 15}" height="${s || 15}" class="tb-i" aria-hidden="true">${svg}</svg>`;
  const chip = (icon, text, title, on) => `<span class="tb-chip${on ? ' on' : ''}" title="${title}" aria-label="${title}">${icon}<b>${text}</b></span>`;
  const sheetHead = t => `<div class="sheet-h"><span class="h">${t}</span><button class="btn sm ghost" data-close>Close</button></div>`;
  // a row of a sheet: what it does, what it costs, a button
  const row = (T, name, sub, btn) => `<div class="set-row"><span class="grow">${name}${sub ? `<span class="sub">${sub}</span>` : ''}</span>${btn}</div>`;
  const doBtn = (T, m, label) => (m ? `<button class="btn primary" ${mv(T, m)}>${label}</button>` : `<button class="btn" disabled>${label}</button>`);
  const mid = (T, e) => { const [[ax, ay], [bx, by]] = T.edgeAt(e); return [(ax + bx) / 2, (ay + by) / 2]; };
  const own = (c, p) => (p === c.seat ? 'Your' : `${c.g.players[p].name}'s`); // for what a part tells about a tapped thing: info(c, T), js/board-info.js
  const r1 = x => Math.round(x * 10) / 10;

  // the drawn themes (js/themes-tb.js): th(what, ...) = that theme's own piece, or '' and the caller draws Classic. I = the icons of the look that is on, I0 = Classic's
  const look = (...a) => (root.CatanLooks ? root.CatanLooks.art(...a) : ''), th = (...a) => (look('plateInk') ? look(...a) : '');
  const I0 = {
    anchor: '<circle cx="10" cy="4" r="2" fill="none" stroke="#d9e4f2" stroke-width="1.8"/><path d="M10 6v11M6 9h8M3 11q1 6 7 6t7-6" fill="none" stroke="#d9e4f2" stroke-width="1.8" stroke-linecap="round"/>',
    token: '<circle cx="10" cy="10" r="7.5" fill="#c98a4b" stroke="#6b4a2b" stroke-width="1.5"/><path d="M6 8.5h7l-2-2M14 11.5H7l2 2" fill="none" stroke="#3a2614" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round"/>',
  };
  const I = new Proxy(I0, { get: (o, k) => th('ico', k === 'gold' ? 'coin' : k) || o[k] });
  const css = document.createElement('style'); css.textContent = `
    @media (min-width: 900px) { .phase:has(.tb-on) .builds:has(> :nth-child(7):last-child) { grid-template-columns: repeat(4, minmax(0, 1fr)) !important; } } /* laptop: 7 do not fit the narrow box */
    /* my questions: the box is as low as it can be, so all of it is in view on a phone */
    .phase:has(.tb-b, .tb-cards, .tb-seats) { padding-top: 5px; padding-bottom: 5px; } .phase:has(.tb-b, .tb-cards, .tb-seats) .head { min-height: 22px; margin-bottom: 4px; }
    .tb-cards, .tb-seats, .tb-b { display: flex; gap: 6px; } .tb-cards .btn, .tb-seats .btn, .tb-b .btn { flex: 1 1 0; min-width: 42px; min-height: 44px; padding: 2px 4px; }
    .tb-cards .btn { gap: 4px; } .tb-cards .ri { width: 22px; height: 22px; } .tb-seats .btn { flex-direction: column; gap: 0; line-height: 1.15; }
    .tb-seats .btn span { max-width: 100%; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; } .tb-seats .btn .pc { margin-right: 5px; } .tb-seats small { font-size: 11px; opacity: .8; }
    .tb-i { flex: none; vertical-align: -3px; }
    .tb-line { display: flex; flex-wrap: wrap; align-items: center; gap: 2px 10px; font-size: 12.5px; }
    .tb-chip { display: inline-flex; align-items: center; gap: 3px; white-space: nowrap; font-size: 12.5px; font-variant-numeric: tabular-nums; } .tb-chip.on { color: #f5d76e; }
    .opp .tb-line { gap: 0 7px; } .opp:not(:only-child) .tb-line { flex-wrap: nowrap; } .opp:not(:only-child) .tb-line:has(> :nth-child(3)) { flex-wrap: wrap; min-height: 32px; align-content: start; } /* the same height all game: the board must not move */
    .seats.many .opp .tb-line { gap: 0 4px; } .seats.many .opp .tb-chip { font-size: 11px; gap: 1px; letter-spacing: -.3px; } .seats.many .opp .tb-i { width: 11px; } .mine .tb-line { margin-top: 3px; padding: 0 2px; gap: 0 10px; font-size: 12px; line-height: 14px; } .mine .tb-line .tb-chip { font-size: 12px; } .mine .tb-line .tb-i { height: 13px; } body.at-table .mine .tb-line { justify-content: flex-end; }
    .phase:has(> .tb-foot) { position: relative; } .phase:has(> .tb-foot) > .row { padding-right: 88px; } .tb-foot { position: absolute; right: 11px; top: 9px; } .tb-foot .btn { width: 80px; min-height: 48px; padding: 2px; flex-direction: column; gap: 0; }
    .tb-nodie { position: absolute !important; opacity: 0 !important; pointer-events: none; }
    .tb-ev { display: inline-flex; flex-direction: column; align-items: center; justify-content: center; width: 58px; height: 44px; padding: 0 2px; border-radius: 7px; border: 2px solid #9b8457; background: #f3e7c9; color: #22190f; line-height: 1; font: inherit; }
    .tb-ev b { font: 800 19px/20px Georgia, "Times New Roman", serif; } .tb-ev.red b { color: #b8321f; } .tb-ev small { font-size: 9.5px; font-weight: 700; line-height: 11px; white-space: normal; }
    @media (max-width: 899px) and (orientation: portrait) { /* a phone: my line under the hand must not push the buttons out of view */
      .panel-col:has(~ .mine .tb-line) { padding: 1px 10px; } .mine:has(.tb-line) { padding-top: 3px; padding-bottom: 3px; }
      .panel-col:has(~ .mine .tb-line) .phase:has(.builds) { padding-top: 4px; padding-bottom: 4px; } .panel-col:has(~ .mine .tb-line) .builds { margin-top: 3px; } .panel-col:has(~ .mine .tb-line) .bld-btn { min-height: 44px; padding: 3px 1px 2px; }
      .phase .tb-ev { height: 40px; margin: -5px 0; } .phase .tb-ev b { line-height: 18px; } .phase .tb-ev small { line-height: 10px; font-size: 9px; white-space: nowrap; letter-spacing: -.2px; } .phase .tb-ev { width: auto; min-width: 58px; }
    }
    /* a short phone: the board leaves the box under it its whole height with development cards in the hand too: one size for the whole game, so nothing jumps.
       tb-none: the barbarian attack keeps no cards in the hand; tb-two: the lines under the names and the hand can take a second row. + 54 with the card count, as in style.css */
    @media (max-width: 899px) and (min-height: 501px) and (orientation: portrait) {
      body.at-table:not(.game-over):not([data-tab="review"]) .play:has(.mine .tb-line) { --tb-low: 310px; } body.at-table:not(.game-over):not([data-tab="review"]) .play:has(.mine .tb-none) { --tb-low: 284px; } body.at-table:not(.game-over):not([data-tab="review"]) .play:has(.mine .tb-two) { --tb-low: 340px; }
      body.at-table:not(.game-over):not([data-tab="review"]) .play:has(.mine .tb-line) .board-wrap { max-height: calc(100dvh - var(--head) - var(--tabh) - var(--tb-low)); }
      body.at-table.cc-on:not(.game-over):not([data-tab="review"]) .play:has(.mine .tb-line) .board-wrap { max-height: calc(100dvh - var(--head) - var(--tabh) - var(--tb-low) - 54px); }
    }
    .dfx-dice .tb-ev { width: 84px; height: 62px; } .dfx-dice .tb-ev b { font-size: 28px; line-height: 30px; }
  `; document.head.append(css);

  // what may be tapped on the board now: [{ e | v | h, do, ring }]. Parts add theirs for their phases and modes.
  const spots = (c, T) => [].concat(...on(c.g).map(q => (q.spots && q.spots(c, T)) || []));
  const on = g => parts.filter(q => q.on(S(g), g));

  // ============================================================ 1. friendly robber
  parts.push({
    on: (s, g) => O(g).friendly,
    extra: c => (c.g.phase === 'robber' ? '<div class="small muted" style="margin-top:4px">Towns of players on 2 points are safe.</div>' : ''),
    log: { 'tb.home': (g, e) => (e.h < 0 ? 'Everybody is safe: the robber left the board' : 'The robber went back to the desert') },
  });

  // ============================================================ 2. harbour master
  parts.push({
    on: s => !!s.harbour,
    seat: (c, T, p) => { const n = F.harbourPoints(c.g, p), best = S(c.g).harbour.p === p; return chip(ico(I.anchor), n + (best ? ' +2' : ''), best ? 'Harbour master: 2 points' : 'Harbour strength', best); },
    mine: c => { const n = F.harbourPoints(c.g, c.seat), best = S(c.g).harbour.p === c.seat; return chip(ico(I.anchor), best ? `Harbours ${n} · +2` : `Harbours ${n}`, best ? 'Harbour master: 2 points' : 'Harbour strength', best); },
    log: { 'tb.harbour': (g, e, me, who) => (e.p < 0 ? 'Nobody is harbour master now' : `${who} became harbour master (+2)`) },
  });

  // ============================================================ 3. event cards
  const EV = {
    '': ['No event', 'Only the number counts.'], seven: ['Robber', 'A normal 7.'], sick: ['Epidemic', 'Cities get 1 card instead of 2 for this number.'],
    quake: ['Earthquake', 'Everybody damages one of their own roads. Repair it (wood + brick) before you build more roads.'],
    give: ['Good neighbours', 'Everybody gives a card of their choice to the next player.'], joust: ['Tournament', 'Most played knights: take a card from the bank.'],
    trade: ['Trade lead', 'The longest road takes a card from any player.'], calm: ['Calm seas', 'Most towns on harbours: take a card from the bank.'],
    flee: ['Robber flees', 'The robber goes back to the desert. Nobody is robbed.'], help: ['Helping hand', 'Whoever leads gives a card to a player with fewer points.'],
    war: ['Conflict', 'The largest army takes a card from any player.'], plenty: ['Plentiful year', 'Everybody takes a card from the bank.'],
  };
  const evText = g => { const s = O(g).scenario; return Object.assign({}, EV, s === 'attack' || s === 'traders' ? { seven: ['Seven', 'A normal 7.'], flee: ['Quiet', 'No robber in this game, so nothing happens.'] } : null, s === 'attack' ? { joust: ['Tournament', 'Most knights on the board: take a card from the bank.'], war: ['Conflict', 'Most knights on the board: take a card from any player.'] } : null, s === 'traders' ? { trade: ['Trade lead', 'Most roads: take a card from any player.'] } : null); };
  const evCard = (g, tap) => { const k = S(g).ev.card, t = k && evText(g)[k.k]; return `<${tap ? 'button data-xdo="tbEvent"' : 'span'} class="tb-ev${k && (k.n === 6 || k.n === 8 || k.n === 7) ? ' red' : ''}"${th('plateInk') ? ` style="background:${th('plateCol', 0)};border-color:${th('plateCol', 1)};color:${th('plateInk')}"` : ''} aria-label="${k ? `Event card ${k.n}, ${t[0]}` : 'Event cards'}">${k ? `<b>${k.n}</b>${k.k && k.k !== 'seven' ? `<small>${t[0]}</small>` : ''}` : '<small>Event cards</small>'}</${tap ? 'button' : 'span'}>`; };
  actions.tbEvent = (c, T) => {
    const V = S(c.g).ev, k = V.card, t = k && evText(c.g)[k.k], left = Math.max(0, V.deck - 6);
    const want = [0, 0, 1, 2, 3, 4, 5, 6, 5, 4, 3, 2, 1];
    T.sheet(`${sheetHead(k ? `${k.n} · ${t[0]}` : 'Event cards')}${k ? `<p class="why">${t[1]}</p>` : ''}
      <div class="cap">Still in the pile</div><div class="tb-left">${want.map((w, n) => (n < 2 ? '' : `<span><b>${w - V.out[n]}</b><small>${n}</small></span>`)).join('')}</div>
      <p class="small muted">${left ? `New shuffle after ${plural(left, 'more card')}.` : 'New shuffle with the next card.'} The last 5 cards are never seen.</p>`);
  };
  css.textContent += '.tb-left { display: grid; grid-template-columns: repeat(11, 1fr); text-align: center; } .tb-left span { display: flex; flex-direction: column; } .tb-left small { color: var(--muted); }';
  const quakeRoad = (T, g, e) => { // a damaged road: a gap where it lay, the plank turned across it
    const [[ax, ay], [bx, by]] = T.edgeAt(e), x = (ax + bx) / 2, y = (ay + by) / 2, dx = (bx - ax) * .23, dy = (by - ay) * .23, k = .33, own = th('road', x - dx * 1.4, y - dy * 1.4, x + dx * 1.4, y + dy * 1.4, T.colorOf(g.eOwner[e]), T.U);
    return `<line x1="${ax + (bx - ax) * .15}" y1="${ay + (by - ay) * .15}" x2="${bx - (bx - ax) * .15}" y2="${by - (by - ay) * .15}" stroke="${th('plateInk') || '#2a1d12'}" stroke-width="10" stroke-linecap="round"/><line x1="${ax + (bx - ax) * k}" y1="${ay + (by - ay) * k}" x2="${ax + (bx - ax) * .2}" y2="${ay + (by - ay) * .2}" stroke="${T.colorOf(g.eOwner[e])}" stroke-width="4"/><line x1="${bx - (bx - ax) * k}" y1="${by - (by - ay) * k}" x2="${bx - (bx - ax) * .2}" y2="${by - (by - ay) * .2}" stroke="${T.colorOf(g.eOwner[e])}" stroke-width="4"/><g transform="rotate(90 ${x} ${y})">${own || `<line x1="${x - dx}" y1="${y - dy}" x2="${x + dx}" y2="${y + dy}" class="road-u"/><line x1="${x - dx}" y1="${y - dy}" x2="${x + dx}" y2="${y + dy}" class="road" style="stroke:${T.colorOf(g.eOwner[e])}"/>`}</g>`;
  };
  const pickWhy = { joust: 'Tournament', calm: 'Calm seas', plenty: 'Plentiful year' };
  const stealWhy = (g, w) => ({ trade: evText(g).trade[0], war: 'Conflict', seven: 'Seven' }[w]);
  parts.push({
    on: s => !!s.ev,
    over: (c, T) => S(c.g).ev.broken.map(e => quakeRoad(T, c.g, e)).join(''),
    info: c => S(c.g).ev.broken.map(e => ({ e, t: `${own(c, c.g.eOwner[e])} damaged road`, d: ['Repair it with 1 wood and 1 brick.'] })),
    spots: (c, T) => (c.g.phase === 'tb.quake' ? all(c, 'tb.quake') : T.mode === 'tb.repair' ? all(c, 'tb.repair') : []).map(m => ({ e: m.e, do: m, ring: true })),
    buttons(c, T, L) { if (F.brokenOf(c.g, c.seat).length) L.splice(0, 1, { id: 'tb.repair', label: 'Repair', cost: E.costOf(c.g, c.seat, 'tb.repair'), ok: !!one(c, 'tb.repair') }); },
    panel: {
      quake: () => ({ title: 'Earthquake: tap a road of yours', text: 'Event card: everybody damages one road.' }),
      give: (c, T) => ({ title: `Good neighbours: give ${T.name(nextSeat(c))} a card`, html: cardBtns(T, all(c, 'tb.give'), m => c.g.players[c.seat].res[m.r]) }),
    },
    wait: { quake: (c, who) => `Earthquake: waiting for ${who}`, give: (c, who) => `Good neighbours: waiting for ${who}` },
    log: {
      'tb.year': () => 'The event cards were shuffled again', 'tb.event': (g, e) => evText(g)[e.ev].join(': '),
      'tb.quake': (g, e, me, who) => `${who} had a road damaged (Earthquake)`, 'tb.repair': (g, e, me, who) => `${who} repaired a road`,
      'tb.give': (g, e, me, who) => `${who} gave ${nm(g, e.to, me)} a card (Good neighbours)`, 'tb.help': (g, e, me, who) => `${who} gave ${nm(g, e.to, me)} 1 ${RES[e.r]} (Helping hand)`,
    },
  });
  const nextSeat = c => { const L = F.real(c.g); return L[(L.indexOf(c.seat) + 1) % L.length]; };
  // questions more than one part asks
  parts.push({
    on: () => true,
    spots(c, T) { // the Road building card of event cards and traders
      if (c.g.phase !== 'tb.roads') return [];
      return all(c, 'tb.roads').filter(m => m.fix !== undefined || m.e !== undefined).map(m => ({ e: m.fix !== undefined ? m.fix : m.e, do: m, ring: m.fix !== undefined }));
    },
    panel: {
      pick: (c, T) => ({ title: `${pickWhy[data(c).why]}: take a card`, html: cardBtns(T, all(c, 'tb.pick')) }),
      steal: (c, T) => ({ title: `${stealWhy(c.g, data(c).why)}: take a card from`, html: seatBtns(c, T, all(c, 'tb.steal'), 'from') }),
      help(c, T) { // to whom (when there is a choice), then the card
        const L = all(c, 'tb.help'), to = [...new Set(L.map(m => m.to))], t = to.length === 1 ? to[0] : to.includes(T.S.to) ? T.S.to : undefined;
        if (t === undefined) return { title: 'Helping hand: give a card to', html: `<div class="tb-seats">${to.map(p => seatBtn(T, p, `data-xdo="tbTo:${p}"`, `${plural(cardsOf(c, p), 'card')}`)).join('')}</div>` };
        const back = to.length > 1 ? '<button class="btn" data-xdo="tbTo:-1" aria-label="Another player">‹</button>' : '';
        return { title: `Give ${T.name(t)} a card`, html: cardBtns(T, L.filter(m => m.to === t), m => c.g.players[c.seat].res[m.r]).replace('<div class="tb-cards">', '<div class="tb-cards">' + back) };
      },
      roads: (c, T) => { const n = data(c).left; return { title: `${plural(n, 'free road')} (card): ${all(c, 'tb.roads').some(m => m.fix !== undefined) ? 'build or repair' : 'tap an edge'}`, html: `<div class="tb-b"><button class="btn" ${mv(T, { t: 'tb.roads', stop: 1 })}>Done</button></div>` }; },
    },
    wait: { pick: (c, who) => `${who} takes a card`, steal: (c, who) => `${who} takes a card from somebody`, help: (c, who) => `${who} gives a card`, roads: (c, who) => `${who} builds free roads` },
    log: {
      'tb.pick': (g, e, me, who) => `${who} took 1 ${RES[e.r]} from the bank${pickWhy[e.why] ? ` (${pickWhy[e.why]})` : ''}`,
      'tb.steal'(g, e, me, who) { // which card: only for the two of them
        const L = S(g).me && S(g).me.last, c = L && L.n === e.n && (me === e.p || me === e.from) ? ` (${L.cards.map(r => RES[r]).join(', ')})` : '';
        const why = { fish: 'paid with fish', force: 'paid with tokens', barb: 'barbarian on the road' }[e.why] || stealWhy(g, e.why);
        return `${who} took ${plural(e.c, 'card')} from ${nm(g, e.from, me)}${c}${why ? ` (${why})` : ''}`;
      },
    },
    fx(c, T, e) { if (e.k === 'tb.steal') { T.FX.play('cardSlide'); if (e.from === c.seat) T.toast(`${T.name(e.p)} took ${plural(e.c, 'card')} from you`); return true; } },
  });
  actions.tbTo = (c, T, a) => { T.S.to = +a; T.render(); };

  // ============================================================ 4. two players
  const two = g => S(g).two && !S(g).fish; // fishermen: the fish take the place of the tokens
  const chaseLabel = g => (S(g).attack || S(g).traders ? ['Move a barbarian', 'Any barbarian, to another place'] : ['Robber to the desert', 'Nobody is robbed']);
  const tokenMoves = c => ['tb.force', 'tb.chase', 'tb.sellKnight'].filter(t => one(c, t));
  actions.tbTokens = (c, T) => T.sheet(`${sheetHead(`Tokens: ${S(c.g).two.tokens[c.seat]}`)}${tokenRows(c, T)}`);
  actions.tbChase = (c, T) => T.closeSheet(() => { T.S.from = undefined; T.S.b = undefined; T.setMode('tb.chase'); });
  const neutrals = L => [...new Set(L.map(m => m.p))];
  const neutralNow = (c, T) => { const L = all(c, 'tb.neutral'), P = neutrals(L), p = P.includes(T.S.neutral) ? T.S.neutral : P[0]; return { L: L.filter(m => m.p === p), P, p }; };
  actions.tbNeutral = (c, T, a) => { T.S.neutral = +a; T.render(); };
  actions.tbBack = (c, T) => { const n = data(c).c; T.pickCards({ title: `Give back ${plural(n, 'card')}`, count: n, onDone: cards => T.act({ t: 'tb.back', cards }) }); };
  parts.push({
    on: s => !!s.two,
    spots: (c, T) => (c.g.phase === 'tb.neutral' ? neutralNow(c, T).L.map(m => (m.v !== undefined ? { v: m.v, do: m } : { e: m.e, do: m })) : []),
    buttons(c, T, L) { if (two(c.g)) L.splice(L.length - 1, 0, { id: 'tb.tokens', label: 'Tokens', sub: S(c.g).two.tokens[c.seat], ok: true, do: actions.tbTokens }); },
    extra(c) {
      const g = c.g; if (g.phase !== 'roll') return '';
      return two(g) && tokenMoves(c).length ? `<div class="tb-foot"><button class="btn" data-xdo="tbTokens"><span>Tokens</span><small>${S(g).two.tokens[c.seat]}</small></button></div>` : '';
    },
    seat: (c, T, p) => (two(c.g) ? chip(ico(I.token), S(c.g).two.tokens[p], 'Tokens') : ''),
    mine: c => (two(c.g) ? chip(ico(I.token), 'Tokens ' + S(c.g).two.tokens[c.seat], 'Tokens') : '') + (c.g.phase === 'roll' && mine(c) ? chip('', `Roll ${S(c.g).two.rolls.length + 1}/2`, 'You roll twice') : ''),
    panel: {
      neutral(c, T) {
        const N = neutralNow(c, T), w = N.L[0] && N.L[0].v !== undefined ? 'town' : data(c).what === 'bridge' && N.L.some(m => S(c.g).rivers && F.sites(c.g).includes(m.e)) ? 'bridge' : 'road';
        return { title: `Now a free ${w} for a neutral colour`, html: `<div class="tb-seats">${N.P.map(p => seatBtn(T, p, `data-xdo="tbNeutral:${p}"`, '', p === N.p)).join('')}</div>` };
      },
      back: c => ({ title: `Your swap: give back ${plural(data(c).c, 'card')}`, html: '<div class="tb-b"><button class="btn primary" data-xdo="tbBack">Choose</button></div>' }),
    },
    wait: { neutral: (c, who) => `${who} builds for a neutral colour`, back: (c, who) => `${who} gives cards back` },
    log: {
      'tb.token': (g, e, me, who) => `${who} got ${plural(e.c, 'token')}`, 'tb.force': (g, e, me, who) => `${who} paid ${plural(e.c, 'token')} to swap cards with ${nm(g, e.from, me)}`,
      'tb.chase': (g, e, me, who) => `${who} paid ${plural(e.c, 'token')} to move the ${S(g).attack || S(g).traders ? 'barbarians' : 'robber'}`, 'tb.home': () => 'The robber went back to the desert',
      'tb.sellKnight': (g, e, me, who) => `${who} gave up a knight for tokens`, 'tb.back': (g, e, me, who) => `${who} gave ${nm(g, e.to, me)} ${plural(e.c, 'card')} back`,
      'tb.neutral': (g, e) => `${g.players[e.own].name} got a ${e.v !== undefined ? 'town' : S(g).rivers && S(g).rivers.bridges.includes(e.e) ? 'bridge' : 'road'}`,
    },
  });

  // ============================================================ the scenarios: what they share
  const geo = g => E.geo(g);
  Object.assign(I0, {
    fish: '<path d="M2 10q5-7 11-2l5-3.5v11l-5-3.5q-6 5-11-2z" fill="#a9d8ea" stroke="#1d4a61" stroke-width="1.3" stroke-linejoin="round"/><circle cx="6.5" cy="9" r="1.1" fill="#1d4a61"/>',
    boot: '<path d="M6 3h6v8l5 3v3H6z" fill="#c98a4b" stroke="#f0d9b8" stroke-width="1.2" stroke-linejoin="round"/>',
    gold: '<circle cx="10" cy="10" r="7.2" fill="#e9bd48" stroke="#7a5512" stroke-width="1.5"/><circle cx="10" cy="10" r="4.2" fill="none" stroke="#a87a1f" stroke-width="1.3"/>',
    wagon: '<path d="M3 11q0-7 7-7t7 7z" fill="#f1ead6" stroke="#2b190c" stroke-width="1.2"/><path d="M2 11h16v3H2z" fill="#9a6a3c" stroke="#2b190c" stroke-width="1.2"/><circle cx="6" cy="15.5" r="2.3" fill="#d8b98a" stroke="#2b190c" stroke-width="1.2"/><circle cx="14" cy="15.5" r="2.3" fill="#d8b98a" stroke="#2b190c" stroke-width="1.2"/>',
    barb: '<path d="M3 18q0-8 7-8t7 8z" fill="#8e2f23" stroke="#1d0d0a" stroke-width="1.2"/><circle cx="10" cy="8" r="3.8" fill="#d2a27c" stroke="#1d0d0a"/><path d="M5.5 7.5q0-5 4.5-5t4.5 5z" fill="#6a7078" stroke="#1d0d0a"/><path d="M6 5L2.5 2M14 5l3.5-3" stroke="#efe6d0" stroke-width="1.8" stroke-linecap="round"/>',
    knight: '<path d="M10 2l7 2.5v5q0 6-7 8.5q-7-2.5-7-8.5v-5z" fill="#c9d3df" stroke="#1b1410" stroke-width="1.4"/><path d="M10 5v9M7 8h6" stroke="#1b1410" stroke-width="1.5"/>',
    marble: '<path d="M3 7l5-3h9v8l-5 4H3z" fill="#eceff3" stroke="#59616c" stroke-width="1.3" stroke-linejoin="round"/><path d="M3 7h9l5-3M12 7v9M5 10l4 3" fill="none" stroke="#8d96a3" stroke-width="1.1"/>',
    glass: '<path d="M8 2h4v4q4 2 4 6v6H4v-6q0-4 4-6z" fill="#8fd6c0" stroke="#1f5c4b" stroke-width="1.3" stroke-linejoin="round"/><path d="M7 11v4" stroke="#e9fff8" stroke-width="1.6" stroke-linecap="round"/>',
    tools: '<path d="M9 7l2 2-7 8-2-2z" fill="#a9713f" stroke="#2b190c" stroke-width="1.1"/><path d="M7 4l5-2 6 6-2 4-3-3z" fill="#aab4c0" stroke="#272d35" stroke-width="1.2" stroke-linejoin="round"/>',
    sand: '<path d="M1.5 16q4-3 8.5-11 4.5 8 8.5 11z" fill="#ecd08a" stroke="#8a6a28" stroke-width="1.3" stroke-linejoin="round"/><path d="M8 12h.1M11 10h.1M12 14h.1" stroke="#8a6a28" stroke-width="1.7" stroke-linecap="round"/>',
  });
  // an icon of 20 x 20 on the board, its middle at x, y, s wide
  const at = (icon, x, y, s) => `<g transform="translate(${r1(x - s / 2)} ${r1(y - s / 2)}) scale(${s / 20})" pointer-events="none">${icon}</g>`;
  const cart = (T, x, y, s, col) => at(I.wagon.replace('#f1ead6', col || '#f1ead6'), x, y, s);
  const badge = (x, y, t, r, red) => `<g pointer-events="none">${th('plate', x, y, r) || `<circle cx="${r1(x)}" cy="${r1(y)}" r="${r}" fill="#f3e7c9" stroke="#6b4a2b" stroke-width="1.3"/>`}<text x="${r1(x)}" y="${r1(y + r * .36)}" text-anchor="middle" style="font:800 ${r1(r * 1.15)}px Georgia,serif;fill:${red ? '#b8321f' : th('plateInk') || '#22190f'}">${t}</text></g>`;
  const isRed = n => n === 6 || n === 8;
  const seg = (a, b, s) => `<line x1="${r1(a[0])}" y1="${r1(a[1])}" x2="${r1(b[0])}" y2="${r1(b[1])}" ${s}/>`;

  // gold, and with it everything that can be bought beside the build buttons: one button, so the buttons stay on one row
  const goldOf = (g, p) => S(g).gold[p];
  const tokenRows = (c, T) => {
    const g = c.g, n = F.price(g, c.seat), cost = plural(n, 'token'), board = !!(S(g).attack || S(g).traders);
    return `${row(T, 'Swap 2 cards', `Take 2 at random from ${T.esc(T.name(F.other(g, c.seat)))}, give 2 back`, doBtn(T, one(c, 'tb.force'), cost))}
      ${row(T, chaseLabel(g)[0], chaseLabel(g)[1], board ? `<button class="btn primary" data-xdo="tbChase" ${one(c, 'tb.chase') ? '' : 'disabled'}>${cost}</button>` : doBtn(T, one(c, 'tb.chase'), cost))}
      ${S(g).attack ? '' : row(T, 'Give up a played knight', 'Once a turn', doBtn(T, one(c, 'tb.sellKnight'), '+2 tokens'))}
      <p class="small muted">One use a turn. It costs 2 while you lead. Towns by the sea give 1 token, by the desert 2.</p>`;
  };
  const allCards = (c, T, t, label) => { const L = all(c, t); return `<div class="tb-cards">${RES.map((n, r) => { const m = L.find(q => q.r === r); return `<button class="btn" ${m ? mv(T, m) : 'disabled'} aria-label="${n}">${T.resIcon(r)}<b>${label(r)}</b></button>`; }).join('')}</div>`; };
  actions.tbShop = (c, T) => {
    const g = c.g, s = S(g), left = 2 - s.goldBuys[c.seat];
    T.sheet(`${sheetHead(`${goldOf(g, c.seat)} gold`)}${s.traders ? upgradeRow(c, T) : ''}
      <div class="cap">Buy a card for 2 gold (${left} left this turn)</div>${allCards(c, T, 'tb.goldBuy', () => 2)}
      <div class="cap" style="margin-top:10px">Sell cards for 1 gold</div>${allCards(c, T, 'tb.goldSell', r => E.rate(g, c.seat, r))}
      ${two(g) ? `<div class="cap" style="margin-top:10px">Tokens: ${s.two.tokens[c.seat]}</div>${tokenRows(c, T)}` : ''}`);
  };
  const wealthTag = (g, p) => (S(g).rivers ? F.wealth(g, p).map(([k, n]) => [k, n > 0 ? '+' + n : '−' + -n]) : []);
  parts.push({
    on: s => !!s.gold,
    buttons(c, T, L) {
      const more = S(c.g).traders || two(c.g), i = L.findIndex(q => q.id === 'tb.tokens'); if (i >= 0) L.splice(i, 1);
      const b = L.findIndex(q => q.id === 'trade' || q.id === 'end');
      L.splice(b, 0, { id: 'tb.shop', label: more ? 'Shop' : 'Gold', sub: more ? goldOf(c.g, c.seat) + ' gold' : goldOf(c.g, c.seat), ok: true, do: actions.tbShop });
    },
    seat: (c, T, p) => { const w = wealthTag(c.g, p); return chip(ico(I.gold), goldOf(c.g, p) + w.map(q => ` <i class="${q[1][0] === '+' ? 'tb-plus' : 'tb-minus'}">${q[1]}</i>`).join(''), `Gold${w.map(q => `, ${q[0]} ${q[1]} points`).join('')}`); },
    mine: c => { const w = wealthTag(c.g, c.seat); return chip(ico(I.gold), `Gold ${goldOf(c.g, c.seat)}${w.map(q => ` · ${q.join(' ')}`).join('')}`, 'Gold'); },
    log: {
      'tb.goldBuy': (g, e, me, who) => `${who} bought 1 ${RES[e.r]} for 2 gold`, 'tb.goldSell': (g, e, me, who) => `${who} sold ${e.c} ${RES[e.r]} for 1 gold`,
    },
  });

  // ============================================================ 5. fishermen
  const tokenCount = (g, p) => { const h = S(g).fish.have[p]; return Array.isArray(h) ? F.tokens(h) : h; };
  const groundBox = (g, T, q) => { // a fishing ground: water along two coast edges, off the corner between them
    const N = geo(g), m = N.E[q.ce[0]].v.find(v => N.E[q.ce[1]].v.includes(v)), P = T.pt(m), [A, B] = q.c.filter(v => v !== m).map(T.pt);
    const c = [A[0] + B[0] - P[0], A[1] + B[1] - P[1]], l = Math.hypot(c[0] - P[0], c[1] - P[1]), d = [(c[0] - P[0]) / l * T.U, (c[1] - P[1]) / l * T.U], to = (a, k) => [a[0] + d[0] * k, a[1] + d[1] * k];
    return { P, A, B, to, z: to(P, .66) };
  };
  const groundArt = (g, T, q, n) => {
    const { P, A, B, to, z } = groundBox(g, T, q), pts = [P, A, to(A, .34), to(P, 1.06), to(B, .34), B].map(a => a.map(r1).join(',')).join(' ');
    return `<polygon points="${pts}" fill="${th('fishery', 0) || '#7cc4de'}" fill-opacity="${th('fishery', 0) ? '.7' : '.5'}" stroke="${th('fishery', 1) || '#d9f1fa'}" stroke-width="1.4" stroke-dasharray="4 3" stroke-linejoin="round"/>${at(I.fish, z[0], z[1] - T.U * .24, T.U * .4)}${badge(z[0], z[1] + T.U * .16, n, T.U * .24, isRed(n))}`;
  };
  const fishView = (c, T) => { // the sheet: what fish buy
    const g = c.g, have = F.fishOf(g, c.seat), cost = k => F.fishCost(g, c.seat, k), btn = (k, go) => { const m = one(c, 'tb.' + k); return go ? `<button class="btn primary" data-xdo="${go}" ${m ? '' : 'disabled'}>${cost(k)} fish</button>` : doBtn(T, m, cost(k) + ' fish'); };
    const boot = S(g).fish.boot === c.seat, v = T.S.fish; T.S.fish = '';
    if (v === 'steal') return `${sheetHead('Take a card from')}${seatBtns(c, T, all(c, 'tb.fishSteal'), 'from')}`;
    if (v === 'card') return `${sheetHead('Take a card')}${cardBtns(T, all(c, 'tb.fishCard'))}`;
    if (v === 'boot') return `${sheetHead('Give the boot to')}${seatBtns(c, T, all(c, 'tb.boot'), 'to')}`;
    return `${sheetHead(`${F.fishSum(have)} fish`)}
      ${row(T, 'Send the robber off the board', '', btn('fishRobber'))}${row(T, 'Take a card from a player', '', btn('fishSteal', 'tbFish:steal'))}${row(T, 'Take a card from the bank', '', btn('fishCard', 'tbFish:card'))}
      ${row(T, 'Build a road', '', btn('fishRoad', 'tbFishRoad'))}${row(T, 'Take a development card', '', btn('fishDev'))}
      ${boot ? row(T, 'Old boot', 'You need 1 point more to win. Give it to a player with at least your points.', `<button class="btn primary" data-xdo="tbFish:boot" ${one(c, 'tb.boot') ? '' : 'disabled'}>Give</button>`) : ''}
      <p class="small muted">Your tokens: ${have.map((n, i) => (n ? `${n} × ${i + 1} fish` : '')).filter(Boolean).join(', ') || 'none'}. You get no change.</p>`;
  };
  actions.tbFish = (c, T, a) => { T.S.fish = typeof a === 'string' ? a : ''; T.sheet(fishView(c, T)); };
  actions.tbFishRoad = (c, T) => T.closeSheet(() => T.setMode('tb.fishRoad'));
  parts.push({
    on: s => !!s.fish,
    under(c, T) {
      const f = S(c.g).fish; return F.grounds(c.g).map((q, i) => groundArt(c.g, T, q, f.spots[i].n)).join('')
        + f.lakes.map(l => { const [x, y] = T.hexAt(l.h), k = l.nums.length; return l.nums.map((n, i) => (k === 2 ? badge(x + (i ? .42 : -.42) * T.U, y, n, T.U * .23) : badge(x + (i % 2 ? .42 : -.42) * T.U, y + (i > 1 ? .38 : -.38) * T.U, n, T.U * .21))).join(''); }).join('');
    },
    info: (c, T) => F.grounds(c.g).map((q, i) => { const n = S(c.g).fish.spots[i].n; return { xy: groundBox(c.g, T, q).z, r: .5, t: `Fishing ground, ${n}`, d: [`On a ${n} a town beside it catches 1 fish token, a city 2.`] }; })
      .concat(S(c.g).fish.lakes.map(l => ({ h: l.h, t: `Lake, ${l.nums.slice().sort((a, b) => a - b).join(' ')}`, only: 1, d: ['On these numbers a town beside it catches 1 fish token, a city 2.'] }))),
    spots: (c, T) => (T.mode === 'tb.fishRoad' ? all(c, 'tb.fishRoad').map(m => ({ e: m.e, do: m })) : []),
    buttons(c, T, L) { L.splice(L.findIndex(q => q.id === 'trade' || q.id === 'end'), 0, { id: 'tb.fish', label: 'Fish', sub: F.fishSum(F.fishOf(c.g, c.seat)), ok: true, do: (c2, T2) => actions.tbFish(c2, T2, '') }); },
    seat: (c, T, p) => chip(ico(I.fish), tokenCount(c.g, p), 'Fish tokens') + (S(c.g).fish.boot === p ? chip(ico(I.boot), '', 'Old boot: needs 1 point more to win') : ''),
    mine: c => { const h = F.fishOf(c.g, c.seat); return chip(ico(I.fish), `${F.fishSum(h)} fish · ${plural(F.tokens(h), 'token')}`, 'Fish') + (S(c.g).fish.boot === c.seat ? chip(ico(I.boot), 'Boot: 1 point more to win', 'Old boot') : ''); },
    panel: { swapFish: (c, T) => ({ title: '7 tokens are the most. Swap one?', html: `<div class="tb-b">${all(c, 'tb.swapFish').map(m => `<button class="btn" ${mv(T, m)}>${m.skip ? 'Keep all' : `${ico(I.fish)}${m.n}`}</button>`).join('')}</div>` }) },
    wait: { swapFish: (c, who) => `${who} may swap a fish token` },
    log: {
      'tb.catch': (g, e, me, who) => (e.c ? `${who} caught ${plural(e.c, 'fish token')}` : `${who} had no room for more fish`),
      'tb.boot': (g, e, me, who) => (e.from < 0 ? `${who} fished up the old boot` : `${who} got the old boot from ${nm(g, e.from, me)}`), 'tb.swapFish': (g, e, me, who) => `${who} swapped a fish token`,
      'tb.fish': (g, e, me, who) => ({ robber: `${who} sent the robber away for fish`, steal: `${who} paid fish to rob ${nm(g, e.from, me)}`, card: `${who} took 1 ${RES[e.r]} for fish`, road: `${who} paid fish for a road`, dev: `${who} took a development card for fish` }[e.what]),
    },
    extra: (c, T) => (T.mode === 'tb.fishRoad' ? `<div class="small muted" style="margin-top:4px">Paid with ${F.fishCost(c.g, c.seat, 'fishRoad')} fish, no resources.</div>` : ''),
    fx(c, T, e) { if (e.k === 'tb.boot' && e.p === c.seat) T.toast('You have the old boot: 1 point more to win'); },
  });

  // ============================================================ 6. rivers
  const riverArt = (g, T, r) => { // from the spring round the number of every tile, over the bridge sites, into the sea
    const U = T.U, M0 = r.sites.map(e => mid(T, e)), C = r.tiles.map(t => T.hexAt(t[0])), un = (a, b) => { const x = b[0] - a[0], y = b[1] - a[1], l = Math.hypot(x, y) || 1; return [x / l, y / l]; };
    const d0 = un(C[0], M0[0]), s = [C[0][0] - d0[1] * U * .62 - d0[0] * U * .2, C[0][1] + d0[0] * U * .62 - d0[1] * U * .2];
    let p = `M${s.map(r1)}Q${r1(C[0][0] - d0[1] * U * .55 + d0[0] * U * .55)} ${r1(C[0][1] + d0[0] * U * .55 + d0[1] * U * .55)} ${M0[0].map(r1)}`;
    for (let i = 1; i < M0.length; i++) {
      const a = M0[i - 1], b = M0[i], m = [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2], off = Math.hypot(m[0] - C[i][0], m[1] - C[i][1]), d = off < U * .2 ? [-un(a, b)[1], un(a, b)[0]] : un(C[i], m), k = off < U * .2 ? 1.25 : 1;
      p += `Q${r1(C[i][0] + d[0] * U * k)} ${r1(C[i][1] + d[1] * U * k)} ${b.map(r1)}`;
    }
    const l = C.length - 1, out = un(C[l], M0[l]); p += `l${r1(out[0] * U * .22)} ${r1(out[1] * U * .22)}`;
    return th('river', p, r1(s[0]), r1(s[1])) || `<g fill="none" stroke-linecap="round" pointer-events="none"><path d="${p}" stroke="#1d5578" stroke-width="11"/><path d="${p}" stroke="#4a9cc9" stroke-width="8"/><path d="${p}" stroke="#b9e1f3" stroke-width="1.5" stroke-dasharray="7 9"/></g><circle cx="${r1(s[0])}" cy="${r1(s[1])}" r="6" fill="#b9e1f3" stroke="#1d5578" stroke-width="1.5"/>`;
  };
  const along = (T, e, k, off) => { const [a, b] = T.edgeAt(e), l = Math.hypot(b[0] - a[0], b[1] - a[1]), n = [-(b[1] - a[1]) / l * off, (b[0] - a[0]) / l * off]; return [[a[0] + (b[0] - a[0]) * k + n[0], a[1] + (b[1] - a[1]) * k + n[1]], [b[0] - (b[0] - a[0]) * k + n[0], b[1] - (b[1] - a[1]) * k + n[1]]]; };
  parts.push({
    on: s => !!s.rivers,
    under: (c, T) => D.RIVERS[c.g.rules.big ? 1 : 0].map(r => riverArt(c.g, T, r)).join('')
      + F.sites(c.g).filter(e => c.g.eOwner[e] < 0).map(e => { const [a, b] = along(T, e, .2, 0); return seg(a, b, 'stroke="#2a1d12" stroke-width="5.5" stroke-linecap="round" stroke-dasharray="1.5 7.5"') + seg(a, b, 'stroke="#f0d9a4" stroke-width="3" stroke-linecap="round" stroke-dasharray="1.5 7.5"'); }).join('')
      + (S(c.g).rivers.twelve >= 0 ? (([x, y]) => badge(x + T.U * .36, y + T.U * .5, 2, T.U * .2))(T.hexAt(S(c.g).rivers.twelve)) : ''),
    over: (c, T) => S(c.g).rivers.bridges.map(e => th('bridge', ...[].concat(...T.edgeAt(e)), T.colorOf(c.g.eOwner[e]), T.U) || [-6, 6].map(o => { const [a, b] = along(T, e, .14, o); return seg(a, b, 'stroke="#15110d" stroke-width="4" stroke-linecap="round"') + seg(a, b, 'stroke="#e7cf9b" stroke-width="2" stroke-linecap="round"'); }).join('')).join(''),
    info(c) {
      const g = c.g, r = S(g).rivers;
      return F.sites(g).map(e => (g.eOwner[e] >= 0 ? { e, t: `${own(c, g.eOwner[e])} bridge`, d: ['Counts as a road.'] } : { e, t: 'Bridge spot', d: ['Only a bridge fits: 1 wood and 2 brick, and you get 3 gold.'] }))
        .concat([].concat(...D.RIVERS[g.rules.big ? 1 : 0].map(q => q.tiles.map(t => t[0]))).map(h => (g.hexRes[h] === D.SWAMP ? { h, t: 'Swamp', only: 1, d: ['Gives no cards. A road or town by the river is worth 1 gold.'] } : { h, d: ['A road or town by the river is worth 1 gold.'] })))
        .concat(r.twelve >= 0 ? { h: r.twelve, d: ['It also pays on a 2.'] } : []);
    },
    spots: (c, T) => (T.mode === 'road' ? all(c, 'tb.bridge').map(m => ({ e: m.e, do: m })) : []),
    buttons(c, T, L) { // Road also builds bridges: they only fit where a road can't go
      const q = L.find(x => x.id === 'road'), b = all(c, 'tb.bridge').length, only = b && !q.ok; if (!q) return;
      if (only) Object.assign(q, { label: 'Bridge', cost: E.costOf(c.g, c.seat, 'tb.bridge'), left: E.left(c.g, c.seat, 'tb.bridge'), ok: true });
    },
    mine: (c, T) => ((c.g.phase === 'main' || c.g.phase === 'build') && T.mode === 'road' && one(c, 'tb.bridge') ? `<span class="tb-chip">Bridge ${T.costHTML(E.costOf(c.g, c.seat, 'tb.bridge'))} +3 gold</span>` : ''),
    log: { 'tb.bridge': (g, e, me, who) => `${who} built a bridge${F.real(g).includes(e.p) ? ' (+3 gold)' : ''}` },
  });
  css.textContent += '.tb-chip i { font-style: normal; font-weight: 700; } .tb-plus { color: #8fe0a0; } .tb-minus { color: #ff8a7a; } .tb-b .btn { font-size: 14px; } .tb-b .ri { width: 18px; height: 18px; } .mine .tb-line:has(> :nth-child(5)) { gap: 0 8px; letter-spacing: -.2px; } .tb-b .btn small { font-size: 11px; }';

  // ============================================================ 7. caravans
  const wagonArt = (T, w) => { const a = T.pt(w.from), b = T.pt(w.to), x = (a[0] + b[0]) / 2, y = (a[1] + b[1]) / 2, k = Math.atan2(b[1] - a[1], b[0] - a[0]) * 180 / Math.PI; return `<path d="M0-5l7 5-7 5z" transform="translate(${r1(a[0] + (b[0] - a[0]) * .82)} ${r1(a[1] + (b[1] - a[1]) * .82)}) rotate(${r1(k)})" fill="#f5d76e" stroke="#2b190c" stroke-width="1.2" pointer-events="none"/>${cart(T, x, y, T.U * .5)}`; };
  const carPoints = (g, p) => g.vOwner.reduce((n, o, v) => n + (o === p && F.wagonsAt(g, v) >= 2 ? 1 : 0), 0);
  const wagonSpots = (c, T, t) => { // an edge; when the wagon could go either way along it, then the corner it drives to
    const L = all(c, t), N = geo(c.g), out = [];
    [...new Set(L.map(m => m.e))].forEach(e => {
      const M2 = L.filter(m => m.e === e); if (M2.length === 1) { out.push({ e, do: M2[0] }); return; }
      if (T.S.wag !== e) { out.push({ e, do: (c2, T2) => { T2.S.wag = e; T2.render(); } }); return; }
      M2.forEach(m => out.push({ v: N.E[e].v.find(v => v !== m.from), do: m, ring: true }));
    });
    return out;
  };
  const bidNow = (c, T) => { if (T.S.bidN !== c.g.logN || !T.S.bid) { T.S.bidN = c.g.logN; T.S.bid = [0, 0]; } return T.S.bid; };
  actions.tbBid = (c, T, a) => { const [i, d] = a.split(':').map(Number), b = bidNow(c, T); b[i] = Math.max(0, Math.min(c.g.players[c.seat].res[i + 2], b[i] + d)); T.render(); };
  const wagTitle = (c, T, t) => (wagonSpots(c, T, t).some(q => q.v !== undefined) ? 'Which way? Tap the corner it drives to' : null);
  parts.push({
    on: s => !!s.caravans,
    under(c, T) { const on2 = new Set(S(c.g).caravans.wagons.map(w => w.e)); return D.STARTS[c.g.rules.big ? 1 : 0].filter(w => !on2.has(w.e)).map(w => { const a = T.pt(w.from), b = T.pt(w.to); return seg(a, [a[0] + (b[0] - a[0]) * .8, a[1] + (b[1] - a[1]) * .8], 'stroke="#7a5512" stroke-width="3" stroke-dasharray="2 6" stroke-linecap="round" opacity=".8"'); }).join(''); },
    over(c, T) {
      const g = c.g, d = g.phase === 'tb.vote' ? data(c) : null, by = {}; if (d) d.on.forEach(o => { by[o.e] = (by[o.e] || 0) + d.votes[o.p]; });
      return S(g).caravans.wagons.map(w => wagonArt(T, w)).join('')
        + g.vOwner.map((o, v) => { if (o < 0 || F.wagonsAt(g, v) < 2) return ''; const [x, y] = T.pt(v); return `<g pointer-events="none"><rect x="${r1(x + 4)}" y="${r1(y - 21)}" width="19" height="13" rx="4" fill="#f5d76e" stroke="#2b190c" stroke-width="1.2"/><text x="${r1(x + 13.5)}" y="${r1(y - 11)}" text-anchor="middle" style="font:800 11px system-ui,sans-serif;fill:#22190f">+1</text></g>`; }).join('')
        + Object.keys(by).map(e => { const [x, y] = mid(T, +e); return badge(x, y - T.U * .3, by[e], T.U * .2); }).join('');
    },
    info: (c, T) => S(c.g).caravans.wagons.map(w => ({ xy: mid(T, w.e), r: .34, t: 'Caravan wagon', d: ['A town or city beside 2 wagons is worth 1 point more. A road here counts double.'] }))
      .concat(c.g.hexRes.map((r, h) => (r === D.OASIS ? { h, t: 'Oasis', only: 1, d: ['The caravans start here. Gives no cards.'] } : null)).filter(Boolean)),
    spots: (c, T) => (c.g.phase === 'tb.vote' ? wagonSpots(c, T, 'tb.vote') : c.g.phase === 'tb.wagon' ? wagonSpots(c, T, 'tb.wagon') : []),
    seat: (c, T, p) => { const b = c.g.phase === 'tb.bid' && data(c).bids[p]; return chip(ico(I.wagon), '+' + carPoints(c.g, p), 'Points beside caravans') + (b ? chip('', `bid ${b[0] + b[1]}`, 'Votes bid') : ''); },
    mine: c => chip(ico(I.wagon), `Beside caravans +${carPoints(c.g, c.seat)}`, 'Points beside caravans') + chip('', plural(S(c.g).caravans.left, 'wagon') + ' left', 'Wagons left'),
    panel: {
      bid(c, T) {
        const b = bidNow(c, T), R = c.g.players[c.seat].res, st = i => `<button class="btn" data-xdo="tbBid:${i}:-1" ${b[i] < 1 ? 'disabled' : ''} aria-label="Less ${RES[i + 2]}">−</button><span class="tb-n">${T.resIcon(i + 2)}<b>${b[i]}</b></span><button class="btn" data-xdo="tbBid:${i}:1" ${b[i] >= R[i + 2] ? 'disabled' : ''} aria-label="More ${RES[i + 2]}">+</button>`;
        return { title: 'Bid to steer the next wagon', html: `<div class="tb-b tb-bid">${st(0)}${st(1)}<button class="btn primary tb-go" ${mv(T, { t: 'tb.bid', s: b[0], w: b[1] })}>${b[0] + b[1] ? 'Bid ' + (b[0] + b[1]) : 'Pass'}</button></div>` };
      },
      vote: (c, T) => ({ title: wagTitle(c, T, 'tb.vote') || `Tap where the wagon goes: ${plural(data(c).votes[c.seat], 'vote')}`, html: '<div class="tb-b"></div>' }),
      wagon: (c, T) => ({ title: wagTitle(c, T, 'tb.wagon') || 'Tap where the wagon goes', html: '<div class="tb-b"></div>' }),
    },
    wait: { bid: (c, who) => `${who} bids for the wagon`, vote: (c, who) => `${who} votes where the wagon goes`, wagon: (c, who) => `${who} places a wagon` },
    log: {
      'tb.bid': (g, e, me, who) => (e.s + e.w ? `${who} bid ${[e.s ? `${e.s} sheep` : '', e.w ? `${e.w} wheat` : ''].filter(Boolean).join(' + ')}` : `${who} didn't bid`),
      'tb.vote': (g, e, me, who) => `${who} voted with ${plural(e.c, 'vote')}`, 'tb.wagon': (g, e, me, who) => (e.p < 0 ? 'The vote placed a wagon' : `${who} placed a wagon`),
    },
  });
  css.textContent += '.tb-bid { align-items: center; gap: 4px; } .tb-bid .btn { flex: 0 0 42px; font-size: 20px; } .tb-bid .tb-go { flex: 1 1 0; font-size: 15px; } .tb-n { display: inline-flex; align-items: center; justify-content: center; gap: 2px; min-width: 38px; } .tb-n .ri { width: 20px; height: 20px; } .phase:has(.tb-b:empty) .head { margin-bottom: 0; }';

  // ============================================================ 8. barbarian attack
  const coast = g => D.ATTACK[g.rules.big ? 1 : 0].coast, BARB3 = [[-.58, .12], [.58, .12], [0, -.62]];
  const cross = (x, y, s) => `<g pointer-events="none" stroke-linecap="round"><path d="M${r1(x - s)} ${r1(y - s)}l${2 * s} ${2 * s}m0 ${-2 * s}l${-2 * s} ${2 * s}" stroke="#15110d" stroke-width="6" fill="none"/><path d="M${r1(x - s)} ${r1(y - s)}l${2 * s} ${2 * s}m0 ${-2 * s}l${-2 * s} ${2 * s}" stroke="#e5432f" stroke-width="3" fill="none"/></g>`;
  const ringAt = (x, y, r) => `<circle cx="${r1(x)}" cy="${r1(y)}" r="${r1(r)}" fill="none" stroke="#f5d76e" stroke-width="3" pointer-events="none"/>`;
  const shield = (T, g, k, dim) => { const [x, y] = mid(T, k.e); return `<g${dim ? ' opacity=".6"' : ''}>${th('knight', x, y + T.U * .06, T.colorOf(k.p), T.U * .72, true) || at(I.knight.replace('#c9d3df', T.colorOf(k.p)), x, y, T.U * .5)}</g>`; };
  const marchNow = (c, T) => { const L = all(c, 'tb.march').filter(m => m.k !== undefined), K = [...new Set(L.map(m => m.k))], k = K.includes(T.S.k) ? T.S.k : K.length === 1 ? K[0] : undefined; return { K, k, to: L.filter(m => m.k === k), done: one(c, 'tb.march') && all(c, 'tb.march').some(m => m.done) }; };
  const pickBarb = (c, T) => { // two players: any barbarian to another place, first which one, then where
    const L = all(c, 'tb.chase'), from = L.some(m => m.from === T.S.from) ? T.S.from : undefined;
    return from === undefined ? [...new Set(L.map(m => m.from))].map(h => ({ h, do: (c2, T2) => { T2.S.from = h; T2.render(); } })) : L.filter(m => m.from === from).map(m => ({ h: m.to, do: m }));
  };
  const prisoners = (g, p) => { const n = S(g).attack.pris[p]; return n + (n > 1 ? ` +${Math.floor(n / 2)}` : ''); };
  const CARDS = { K: 'a knight at the castle', S: 'a knight anywhere', C: 'capture a barbarian', T: 'treason (+2 gold)' };
  parts.push({
    on: s => !!s.attack,
    over(c, T) {
      const g = c.g, A = S(g).attack, d = g.phase === 'tb.march' ? data(c) : null, now = d && mine(c) ? marchNow(c, T) : null; let h = '';
      A.barb.forEach((n, i) => {
        const [x, y] = T.hexAt(i); if (!n) return;
        if (F.conquered(g, i)) h += `<polygon points="${T.hexPts(i).map(q => q.join(',')).join(' ')}" fill="#1a0705" fill-opacity=".5" pointer-events="none"/>${cross(x, y, T.U * .2)}`;
        for (let k = 0; k < n; k++) h += at(I.barb, x + BARB3[k][0] * T.U, y + BARB3[k][1] * T.U, T.U * .5);
      });
      g.vOwner.forEach((o, v) => { if (o >= 0 && F.lost(g, v)) { const [x, y] = T.pt(v); h += cross(x, y, T.U * .16); } });
      if (now) h += now.to.filter(m => m.w).map(m => { const [a, b] = along(T, m.e, .08, 0); return seg(a, b, 'stroke="#f5d76e" stroke-width="13" stroke-linecap="round" opacity=".55"'); }).join('');
      h += A.knights.map(k => shield(T, g, k, d && d.moved.includes(k.e))).join('');
      if (now && now.k !== undefined) { const [x, y] = mid(T, now.k); h += ringAt(x, y, T.U * .34); }
      if (T.mode === 'tb.chase' && T.S.from !== undefined) { const [x, y] = T.hexAt(T.S.from); h += ringAt(x, y, T.U * .8); }
      return h;
    },
    info(c, T) {
      const g = c.g, A = S(g).attack, out = A.knights.map(k => ({ xy: mid(T, k.e), r: .34, t: `${own(c, k.p)} knight`, d: ['Fights barbarians on the tiles beside it. It may move at the end of the turn.'] }));
      g.hexRes.forEach((r, h) => { if (r === D.CASTLE) out.push({ h, t: 'Castle', only: 1, d: ['New knights start here. Gives no cards.'] }); });
      A.barb.forEach((n, h) => { if (n) out.push(F.conquered(g, h) ? { h, t: 'Conquered tile', only: 1, d: [`${plural(n, 'barbarian')}: it gives no cards until the knights win it back.`] } : { h, d: [`${plural(n, 'barbarian')} here. 3 conquer the tile.`] }); });
      g.vOwner.forEach((o, v) => { if (o >= 0 && F.lost(g, v)) out.push({ v, pts: 0, only: 1, d: ['All its tiles are conquered.'] }); });
      return out;
    },
    spots(c, T) {
      if (c.g.phase === 'tb.knight') return all(c, 'tb.knight').map(m => ({ e: m.e, do: m }));
      if (c.g.phase === 'tb.capture') return all(c, 'tb.capture').map(m => ({ h: m.h, do: m }));
      if (c.g.phase === 'tb.treason') return all(c, 'tb.treason').filter(m => m.h >= 0).map(m => ({ h: m.h, do: m }));
      if (c.g.phase === 'tb.march') { const N = marchNow(c, T); return N.to.map(m => ({ e: m.e, do: m })).concat(N.K.filter(k => k !== N.k).map(k => ({ e: k, ring: true, do: (c2, T2) => { T2.S.k = k; T2.render(); } }))); }
      return T.mode === 'tb.chase' ? pickBarb(c, T) : [];
    },
    buttons(c, T, L) {
      const i = L.findIndex(q => q.id === 'buy'); if (i >= 0) L.splice(i, 1);
      const m = one(c, 'tb.card'); L.splice(L.findIndex(q => q.id === 'city') + 1, 0, { id: 'tb.card', label: 'Card', cost: E.costOf(c.g, c.seat, 'dev'), ok: !!m, do: m || (() => {}) });
    },
    seat: (c, T, p) => chip(ico(I.barb), prisoners(c.g, p), 'Prisoners: 1 point for 2'),
    mine: c => chip(ico(I.barb), `Prisoners ${prisoners(c.g, c.seat)}`, 'Prisoners: 1 point for 2'),
    panel: {
      knight(c) { const d = data(c), who = d.own === c.seat ? 'Knight' : `Knight for ${c.g.players[d.own].name}`; return { title: `${who}: tap an edge${d.castle ? ' at the castle' : ''}`, text: 'From the card, no resources.', html: '<div class="tb-b"></div>' }; },
      capture: () => ({ title: 'Take a prisoner: tap a tile', text: 'From your card, without a fight.', html: '<div class="tb-b"></div>' }),
      treason(c, T) {
        const d = data(c), L = all(c, 'tb.treason'), s = L.find(m => m.h === -1), k = L.find(m => m.skip);
        return { title: d.step < 2 ? `Take barbarian ${d.step + 1} of 2 from a tile` : `Put ${plural(d.held, 'barbarian')} on other coast tiles`, text: 'Your treason card.', html: `<div class="tb-b">${s ? `<button class="btn" ${mv(T, s)}>Take one from the supply</button>` : ''}${k ? `<button class="btn" ${mv(T, k)}>Go on</button>` : ''}</div>` };
      },
      march(c, T) { const N = marchNow(c, T); return { title: N.k === undefined ? 'Knights: tap one to move it' : N.to.some(m => m.w) ? 'Tap where it goes (gold: 1 wheat)' : 'Tap where the knight goes', html: `<div class="tb-b"><button class="btn${N.k === undefined ? ' primary' : ''}" ${N.done ? mv(T, { t: 'tb.march', done: 1 }) : 'disabled'}>${N.done ? 'Done' : 'First leave the castle'}</button></div>` }; },
    },
    wait: { knight: (c, who) => `${who} places a knight`, capture: (c, who) => `${who} captures a barbarian`, treason: (c, who) => `${who} moves barbarians`, march: (c, who) => `${who} moves knights` },
    log: {
      'tb.attack': (g, e) => `Barbarians land on ${e.rolls.join(', ')}: ${e.hit.length || 'none'}`, 'tb.conquered': () => 'A coast tile was conquered', 'tb.freed': () => 'A coast tile is free again',
      'tb.card': (g, e, me, who) => `${who} drew ${CARDS[e.card]}`, 'tb.knight': (g, e, me, who) => `${e.own === e.p ? who : g.players[e.own].name} got a knight (free: card)`, 'tb.capture': (g, e, me, who) => `${who} took a prisoner`,
      'tb.treason': (g, e, me, who) => `${who} ${e.on ? 'put a barbarian on the coast' : 'took a barbarian away'}`, 'tb.march': (g, e, me, who) => `${who} moved a knight${e.w ? ' (1 wheat)' : ''}`,
      'tb.victory'(g, e, me) {
        const n = p => (p === me ? 'You' : g.players[p].name), got = Object.keys(e.got).filter(p => e.got[p]).map(p => `${n(+p)} ${e.got[p]}`).join(', ');
        return `Knights won: prisoners for ${got}${e.gone.length ? `. Lost a knight: ${e.gone.map(k => n(k.p)).join(', ')}` : ''}`;
      },
    },
    fx(c, T, e) { if (e.k === 'tb.conquered') T.mark('h', e.h); if (e.k === 'tb.victory') { T.mark('h', e.h); if (e.gone.some(k => k.p === c.seat)) T.toast('One of your knights fell (+gold)'); } },
  });

  // ============================================================ 9. traders
  const GOOD = { marble: 'Marble', glass: 'Glass', tools: 'Tools', sand: 'Sand' }, PLACE = { castle: 'Castle', quarry: 'Quarry', glass: 'Glassworks' };
  const wantedAt = k => Object.keys(D.WANTS).filter(p => D.WANTS[p].includes(k));
  const nodeAt = (g, T, n) => { const N = F.net(g); return n < N.nV ? T.pt(n) : T.hexAt(N.T.tiles[n - N.nV].h); };
  const pathAt = (g, T, id) => F.net(g).ends[id].map(n => nodeAt(g, T, n));
  const pathMid = (g, T, id) => { const [a, b] = pathAt(g, T, id), k = id < F.net(g).nE ? .5 : .42; return [a[0] + (b[0] - a[0]) * k, a[1] + (b[1] - a[1]) * k]; };
  // the cheapest ways of the wagon with what it has left: node -> { gold, mp, path } (least gold, then fewest steps of movement)
  function ways(c) {
    const g = c.g, p = c.seat, d = data(c), N = F.net(g), from = S(g).traders.wagon[p], have = goldOf(g, p), best = new Map(), out = new Map(); if (d.over) return out;
    const q = [{ n: from, mp: 0, gold: 0, path: [] }];
    while (q.length) {
      q.sort((a, b) => a.gold - b.gold || a.mp - b.mp); const x = q.shift(), was = best.get(x.n); if (was !== undefined && was <= x.mp) continue; // dearer and no shorter
      best.set(x.n, x.mp); if (x.n !== from && !out.has(x.n)) out.set(x.n, x); if (x.n >= N.nV && x.n !== from) continue; // a trade place ends the journey
      for (const id of N.at[x.n]) { const s = F.stepCost(g, p, id), to = N.ends[id][0] === x.n ? N.ends[id][1] : N.ends[id][0], mp = x.mp + s.mp, gold = x.gold + s.gold; if (mp <= d.mp && gold <= have) q.push({ n: to, mp, gold, path: x.path.concat(to), ids: (x.ids || []).concat(id) }); }
    }
    return out;
  }
  const waysNow = c => { if (memo.g !== c.g || memo.p !== c.seat) legal(c); return memo.ways || (memo.ways = ways(c)); };
  const nodeSpot = (g, n, q) => { const N = F.net(g); return Object.assign(n < N.nV ? { v: n } : { h: N.T.tiles[n - N.nV].h }, q); };
  const stopWalk = T => { T.S.path = null; };
  actions.tbGo = (c, T) => { const w = waysNow(c).get(T.S.goal); if (!w) return; T.S.path = w.path.slice(1); T.S.turn = c.g.turns; T.S.goal = undefined; T.act({ t: 'tb.wagon2', to: w.path[0] }); };
  function walkOn(c, T) { // the next step of the way chosen, once per state
    const P = T.S.path; if (!P || !P.length) return; if (T.S.turn !== c.g.turns) { stopWalk(T); return; } if (T.S.stepN === c.g.logN) return; const n = P[0];
    T.S.stepN = c.g.logN; if (!all(c, 'tb.wagon2').some(m => m.to === n)) { stopWalk(T); return; }
    setTimeout(() => { if (T.S.path !== P) return; if (T.S.seenN !== T.S.stepN) { stopWalk(T); T.render(); return; } T.S.path = P.slice(1); T.act({ t: 'tb.wagon2', to: n }); }, 260);
    setTimeout(() => { if (T.S.path && T.S.path.length && T.S.seenN === T.S.stepN) { stopWalk(T); T.render(); } }, 6000); // the step never came through: choose again
  }
  // moving a barbarian: which one (when b isn't given), then any free path
  const barbSpots = (c, T, L, b) => {
    const B = S(c.g).traders.barb, k = b !== undefined ? b : T.S.b;
    if (k === undefined) return B.map((id, i) => ({ p: id, ring: true, do: (c2, T2) => { T2.S.b = i; T2.render(); } }));
    return L.filter(m => m.b === undefined || m.b === k).map(m => ({ p: m.e, do: m }));
  };
  const upgradeRow = (c, T) => {
    const X = S(c.g).traders, k = X.col[c.seat], R = D.TRACK, m = one(c, 'tb.upgrade'), cost = R.cost[k + 1];
    return `${row(T, `Wagon level ${k}${k < 5 ? ` → ${k + 1}` : ''}`, k < 5 ? `${R.mp[k + 1]} moves, ${R.gold[k + 1]} gold per delivery, drives barbarians off with ${R.off[k + 1]}+${k === 4 ? ', 1 point' : ''}` : 'The best there is: 1 point', k < 5 ? `<button class="btn primary" ${m ? mv(T, m) : 'disabled'}>${T.costHTML(cost)}</button>` : '')}`;
  };
  parts.push({
    on: s => !!s.traders,
    under(c, T) {
      const g = c.g, N = F.net(g), X = S(g).traders;
      return N.ids.filter(id => id >= N.nE).map(id => {
        const [a, b] = pathAt(g, T, id), z = [a[0] + (b[0] - a[0]) * .58, a[1] + (b[1] - a[1]) * .58], s = [a[0] + (b[0] - a[0]) * .1, a[1] + (b[1] - a[1]) * .1], o = X.inner[id - N.nE];
        return o < 0 ? seg(s, z, 'stroke="#f0e2bd" stroke-width="3" stroke-dasharray="1 6" stroke-linecap="round"') : th('road', ...a, a[0] + (b[0] - a[0]) * .68, a[1] + (b[1] - a[1]) * .68, T.colorOf(o), T.U) || seg(s, z, 'class="road-u"') + seg(s, z, `class="road" style="stroke:${T.colorOf(o)}"`);
      }).join('');
    },
    over(c, T) {
      const g = c.g, N = F.net(g), X = S(g).traders, me = mine(c); let h = '';
      if (me && (T.mode === 'road' || g.phase === 'tb.roads')) h += [...N.closed].map(e => { const [x, y] = mid(T, e); return cross(x, y, 4); }).join('');
      if (me && g.phase === 'tb.wagon2' && !data(c).over) {
        const k = X.load[c.seat], w = waysNow(c).get(T.S.goal); if (k) N.T.tiles.forEach(t => { if (D.WANTS[t.k].includes(k)) { const [x, y] = T.hexAt(t.h); h += ringAt(x, y, T.U * .62); } });
        if (w) h += w.ids.map(id => { const [a, b] = pathAt(g, T, id); return seg(a, b, 'stroke="#f5d76e" stroke-width="7" stroke-linecap="round" opacity=".9" pointer-events="none"'); }).join('') + (([x, y]) => ringAt(x, y, T.U * .3))(nodeAt(g, T, T.S.goal));
      }
      h += X.barb.map(id => { const [x, y] = pathMid(g, T, id); return at(I.barb, x, y, T.U * .56); }).join('');
      const at2 = {}; X.wagon.forEach((n, p) => { if (n >= 0) (at2[n] = at2[n] || []).push(p); });
      Object.keys(at2).forEach(n => { const [x, y] = nodeAt(g, T, +n), L = at2[n]; L.forEach((p, i) => { h += cart(T, x + (i - (L.length - 1) / 2) * T.U * .36, y - T.U * .3, T.U * .52, T.colorOf(p)); }); });
      return h;
    },
    info(c, T) {
      const g = c.g, N = F.net(g), X = S(g).traders, low = L => L.map(k => GOOD[k].toLowerCase()).join(' and '), at2 = {}, out = [];
      N.T.tiles.forEach(t => out.push({ h: t.h, t: PLACE[t.k], only: 1, d: [`Wants ${low(D.WANTS[t.k])}. Wagons load ${low(D.GIVES[t.k]).replace(' and ', ' or ')} here.`] }));
      N.ids.filter(id => id >= N.nE && X.inner[id - N.nE] >= 0).forEach(id => out.push({ line: pathAt(g, T, id), r: .24, t: `${own(c, X.inner[id - N.nE])} road` }));
      X.barb.forEach(id => out.push({ xy: pathMid(g, T, id), r: .36, t: 'Barbarian', d: ['Passing it costs a wagon 2 moves more.'] }));
      X.wagon.forEach((n, p) => { if (n >= 0) (at2[n] = at2[n] || []).push(p); });
      Object.keys(at2).forEach(n => { const [x, y] = nodeAt(g, T, +n), L = at2[n]; L.forEach((p, i) => { const k = X.load[p]; out.push({ xy: [x + (i - (L.length - 1) / 2) * T.U * .36, y - T.U * .3], r: L.length > 1 ? .24 : .32, t: `${own(c, p)} wagon`, d: [k ? `Carries ${GOOD[k].toLowerCase()} to a ${wantedAt(k).map(q => PLACE[q].toLowerCase()).join(' or ')}.` : 'Empty.', `Delivered ${X.done[p]}.`] }); }); });
      return out;
    },
    spots(c, T) {
      const g = c.g, N = F.net(g), inner = m => N.nE + 6 * m.c + m.i;
      if (g.phase === 'tb.wagon2') return T.S.path && T.S.path.length ? [] : [...waysNow(c).keys()].map(n => nodeSpot(g, n, { do: (c2, T2) => { T2.S.goal = n; T2.render(); } }));
      if (g.phase === 'tb.barb') return barbSpots(c, T, all(c, 'tb.barb'));
      if (g.phase === 'tb.push') return barbSpots(c, T, all(c, 'tb.push'), data(c).b);
      if (g.phase === 'tb.roads') return all(c, 'tb.roads').filter(m => m.c !== undefined).map(m => ({ p: inner(m), do: m }));
      if (T.mode === 'road') return all(c, 'tb.path').map(m => ({ p: inner(m), do: m }));
      return T.mode === 'tb.chase' ? barbSpots(c, T, all(c, 'tb.chase')) : [];
    },
    buttons(c, T, L) { const q = L.find(x => x.id === 'road'); if (q && one(c, 'tb.path')) q.ok = true; },
    seat(c, T, p) { const X = S(c.g).traders; return chip(X.load[p] ? ico(I[X.load[p]]) : ico(I.wagon), X.done[p], `${plural(X.done[p], 'delivery').replace('deliverys', 'deliveries')}, wagon level ${X.col[p]}${X.load[p] ? ', carries ' + X.load[p] : ''}`); },
    mine(c) { const X = S(c.g).traders, k = X.load[c.seat]; return chip(k ? ico(I[k]) : ico(I.wagon), k ? `${GOOD[k]} to ${wantedAt(k).map(q => PLACE[q]).join(' or ')}` : 'Empty', 'What your wagon carries') + chip('', `Delivered ${X.done[c.seat]}`, 'Deliveries, 1 point each'); },
    panel: {
      wagon2(c, T) {
        const d = data(c), L = all(c, 'tb.wagon2'), w = d.over ? null : waysNow(c).get(T.S.goal), b = (m, t) => (m ? `<button class="btn" ${mv(T, m)}>${t}</button>` : ''), walking = T.S.path && T.S.path.length;
        T.S.seenN = c.g.logN; walkOn(c, T);
        const title = d.over ? 'Wagon arrived' : w ? `Costs ${plural(w.mp, 'move')}${w.gold ? ` and ${w.gold} gold` : ''}` : `Wagon: ${plural(d.mp, 'move')} left`;
        return { title, html: `<div class="tb-b">${d.over ? '' : `<button class="btn primary" data-xdo="tbGo" ${w && !walking ? '' : 'disabled'}>Go</button>`}${b(L.find(m => m.wheat), `+2 for ${T.resIcon(3)}`)}${L.filter(m => m.off !== undefined).slice(0, 1).map(m => b(m, `Chase ${D.TRACK.off[S(c.g).traders.col[c.seat]]}+`)).join('')}${b(L.find(m => m.swift), 'Swift')}${b(L.find(m => m.stay), 'Stop')}</div>` };
      },
      barb: (c, T) => ({ title: T.S.b === undefined ? 'Tap a barbarian to move' : 'Tap the path it goes to', text: 'On a player\'s road it takes a card from them.', html: '<div class="tb-b"></div>' }),
      push: () => ({ title: 'It fled: tap the path it goes to', html: '<div class="tb-b"></div>' }),
    },
    wait: { wagon2: (c, who) => `${who} drives the wagon`, barb: (c, who) => `${who} moves a barbarian`, push: (c, who) => `${who} moves a barbarian` },
    log: {
      'tb.step': (g, e, me, who) => (e.pay >= 0 && F.real(g).includes(e.pay) ? `${who} paid ${nm(g, e.pay, me)} 1 gold for the road` : e.pay >= 0 ? `${who} paid 1 gold for the road` : ''),
      'tb.arrive': (g, e, me, who) => (e.sold ? `${who} delivered ${GOOD[e.sold]} to the ${PLACE[e.at]} (+${e.gold} gold)${e.took ? `, loaded ${GOOD[e.took]}` : ''}` : e.took ? `${who} loaded ${GOOD[e.took]} at the ${PLACE[e.at]}` : `${who} stopped at the ${PLACE[e.at]}`),
      'tb.feed': (g, e, me, who) => `${who} fed the horses: 2 more moves`, 'tb.drive': (g, e, me, who) => `${who} rolled ${e.die}: the barbarian ${e.ok ? 'flees' : 'stays'}`, 'tb.barb': (g, e, me, who) => `${who} moved a barbarian`,
      'tb.path': (g, e, me, who) => `${who} built a road`, 'tb.upgrade': (g, e, me, who) => `${who} improved the wagon to level ${e.c}`,
    },
    fx(c, T, e) { if (e.k === 'tb.drive' && e.p === c.seat && !e.ok) T.toast(`Rolled ${e.die}: the barbarian stays`); if (e.k === 'tb.barb' || e.k === 'tb.chase') T.S.b = undefined; if (e.k === 'tb.arrive' && e.p === c.seat && e.sold) T.toast(`${GOOD[e.sold]} delivered: 1 point, +${e.gold} gold`); },
  });

  // paths the base board doesn't know (inside the trade places): drawn and tapped here
  const pathTaps = (c, T) => (!S(c.g).traders || !mine(c) ? '' : spots(c, T).filter(q => q.p >= F.net(c.g).nE).map(q => {
    if (q.ring) { const [x, y] = pathMid(c.g, T, q.p); return `<circle cx="${r1(x)}" cy="${r1(y)}" r="${T.U * .42}" class="hl-city"/><circle cx="${r1(x)}" cy="${r1(y)}" r="${T.U * .45}" class="hit" data-x="-" data-xdo="tbPath:${q.p}"/>`; }
    const [a, b] = pathAt(c.g, T, q.p), z = [a[0] + (b[0] - a[0]) * .7, a[1] + (b[1] - a[1]) * .7]; return seg(a, z, `class="hl-edge" style="stroke:${T.colorOf(c.seat)}"`) + seg(a, z, `class="hit-edge" data-x="-" data-xdo="tbPath:${q.p}"`);
  }).join(''));
  actions.tbPath = (c, T, a) => { const q = spots(c, T).find(x => x.p === +a); if (!q) return; if (typeof q.do === 'function') q.do(c, T); else T.act(q.do); };

  // ============================================================ tiles
  const art = f => (x, y, U) => `<g transform="translate(${r1(x)} ${r1(y)}) scale(${U / 40})">${f}</g>`;
  const TILES = {
    '-30': { fill: 'url(#tbLake)', svg: art('<path d="M-22-2q6-4 11 0t11 0 11 0 11 0M-16 8q5-3 10 0t10 0 10 0" fill="none" stroke="#cdeaf5" stroke-width="1.5" stroke-linecap="round" opacity=".7"/><g transform="translate(-10 -10)">' + I0.fish + '</g>') },
    '-31': { fill: '#6d7a45', svg: art('<ellipse cx="-4" cy="4" rx="20" ry="10" fill="#4d6b52"/><ellipse cx="8" cy="-8" rx="10" ry="5" fill="#4d6b52"/><g stroke="#2f3d1e" stroke-width="2" stroke-linecap="round"><path d="M-12 8v-16M-7 9v-12M12-4v-14M17-3v-10M4 14v-12"/></g><g fill="#7a4d27"><ellipse cx="-12" cy="-10" rx="2" ry="4"/><ellipse cx="12" cy="-19" rx="2" ry="4"/><ellipse cx="4" cy="0" rx="2" ry="4"/></g>') },
    '-32': { fill: '#e6cc8b', svg: art('<ellipse cx="1" cy="9" rx="17" ry="8" fill="#4a9cc9" stroke="#8a6a28" stroke-width="1.5"/><g stroke="#7a4d27" stroke-width="3.5" stroke-linecap="round" fill="none"><path d="M-10 6q3-9 0-17M11 4q-2-6 1-12"/></g><g fill="#3f7d3a" stroke="#1f4a1d" stroke-width=".8"><path d="M-10-11q-9-6-14 2 8-3 14-2zM-10-11q9-6 13 3-7-4-13-3zM-10-11q-6-9-11-8 6 2 11 8zM-10-11q3-9 9-8-5 2-9 8z"/><path d="M12-8q-7-5-11 1 6-2 11-1zM12-8q7-5 11 2-6-3-11-2zM12-8q0-7 5-8-3 3-5 8z"/></g>') },
    '-33': { fill: '#8fae6b', svg: art('<path d="M-17 13v-20h4v4h4v-4h4v4h10v-4h4v4h4v-4h4v20z" fill="#c3bba9" stroke="#2f2a22" stroke-width="1.5" stroke-linejoin="round"/><path d="M-6-3v-13h12v13" fill="#d6cfbf" stroke="#2f2a22" stroke-width="1.5"/><path d="M-8-15L0-24l8 9z" fill="#a03c2c" stroke="#2f2a22" stroke-width="1.5" stroke-linejoin="round"/><path d="M-4 13v-6q4-5 8 0v6z" fill="#3b2a1a"/>') },
    '-34': { fill: '#9a9c93', svg: art('<path d="M-20 12l5-15 9-4 4 8 6-13 10 5 6 19z" fill="#d9dce0" stroke="#4b5058" stroke-width="1.5" stroke-linejoin="round"/><path d="M-15-3l4 6-3 9M4-12l3 12-3 12M14-7l-3 8" fill="none" stroke="#8d96a3" stroke-width="1.4"/><path d="M-18 14h9v-6h-9zM10 15h9v-6h-9z" fill="#f1f3f5" stroke="#4b5058" stroke-width="1.3"/>') },
    '-35': { fill: '#c7a878', svg: art('<path d="M-16 13v-15l16-9 16 9v15z" fill="#b5603f" stroke="#2f1a10" stroke-width="1.5" stroke-linejoin="round"/><path d="M7-7v-13h6v16" fill="#8a4630" stroke="#2f1a10" stroke-width="1.5"/><path d="M-6 13v-8q6-7 12 0v8z" fill="#ffb648" stroke="#2f1a10" stroke-width="1.3"/><path d="M12-23q4-3 1-7" fill="none" stroke="#efe9dd" stroke-width="2" stroke-linecap="round"/>') },
  };
  Object.keys(TILES).forEach(k => { const q = TILES[k], own = () => th('tbTile', k); TILES[k] = { get fill() { return own() || q.fill; }, get svg() { return own() ? undefined : q.svg; } }; });
  const DEFS = '<radialGradient id="tbLake" gradientUnits="objectBoundingBox" cx=".5" cy=".5" r=".6"><stop offset="0" stop-color="#5fb0d6"/><stop offset="1" stop-color="#2f7ba6"/></radialGradient>';

  // ============================================================ How to play
  const RULES = {
    fish: '<p><b>Fishermen.</b> Six fishing grounds lie along the coast, eight on the big board, and a lake lies inland. When their number is rolled, a town beside them catches 1 fish token, a city 2. A token shows 1 to 3 fish. You can hold 7.</p><p>Tap Fish on your turn: 2 fish send the robber off the board, 3 take a card from a player, 4 a card from the bank, 5 build a road, 7 give a development card. The old boot is in the pile too: its owner needs 1 point more to win, and can pass it on to a player with at least as many points.</p>',
    rivers: '<p><b>Rivers.</b> You get 1 gold for each road or town beside a river, and 3 for a bridge (1 wood, 2 brick). Cities earn no gold. Bridges go on the dashed spots, 3 per player, and count as roads. The Road button builds them too.</p><p>On your turn 2 gold buy a card, twice at most. You can also sell cards for 1 gold at your trading rate. The player with the most gold has 1 point more. Those with the least have 2 points less.</p>',
    caravans: '<p><b>Caravans.</b> Wagons leave the oasis in three directions, or six on the big board. After a turn with a new town or city, everybody bids sheep and wheat: each card is a vote for where the next wagon goes. The bids are paid either way. With more votes than all others together you decide alone.</p><p>A town or city with 2 wagons beside it is worth 1 point more. A road with a wagon on it counts double for the longest road. You play to 12.</p>',
    attack: '<p><b>Barbarian attack.</b> Every new town or city brings barbarians to three coast tiles. Three of them conquer a tile: it pays nothing, and a town with only conquered tiles around it counts no points until the tile is free again.</p><p>Cards are played as soon as you buy them. Most give you a knight. At the end of your turn each knight may move 3 paths, or 5 for 1 wheat. When more knights than barbarians stand around a tile, the barbarians become prisoners. 2 prisoners are 1 point. A die then decides if knights are lost (you get 3 gold for each). On your turn 2 gold buy a card, twice at most.</p><p>There is no robber: a 7 lets you take a card from a player. You start with a town and a city and play to 12.</p>',
    traders: '<p><b>Traders.</b> Your wagon carries goods between the castle, the quarries and the glassworks. At the end of your turn, tap where it should drive, then Go. A step costs 1 move on a road, 2 without one, and 2 more past a barbarian. Another player\'s road also costs 1 gold.</p><p>The castle wants glass and marble, quarries want tools, glassworks want sand. A ring shows where your load is wanted. A delivery is 1 point and gold, and you load something new. In the Shop you improve the wagon: more moves, more gold per delivery, and it can chase barbarians off. 1 wheat gives 2 more moves, once a turn. On your turn 2 gold buy a card, twice at most.</p><p>There is no robber: a 7 or a knight moves a barbarian. Put it on a player\'s road to take a card from them. You start with a town and a city and play to 13.</p>',
    base: '<p><b>Mix as you like.</b> The small variants work together and with one scenario. Not with the other expansions yet.</p>',
    friendly: '<p><b>Friendly robber.</b> The robber can\'t stand next to a town of a player who has only 2 points, and can\'t rob them. If no tile is left, it goes to the desert.</p>',
    harbour: '<p><b>Harbour master.</b> A town on a harbour counts 1, a city 2. The first with 3 gets 2 points. Whoever gets more takes them over. You play to 1 point more.</p>',
    events: '<p><b>Event cards.</b> Roll turns over a card instead of dice. The 36 cards hold every number as often as two dice would. Some also have an event, played before the cards are paid. Tap the card to read it and to see which numbers are left.</p><p>After an earthquake you must repair your damaged road (wood + brick) before you can build another road.</p>',
    two: '<p><b>Two players.</b> You roll twice each turn, never the same number twice. Two neutral colours also stand on the board: after each road or town you build, one of them gets one too, where you choose.</p><p>Tokens buy a swap of 2 cards or send the robber to the desert, once a turn, for 1 token, or 2 while you lead. You get them for towns by the sea or the desert, or for giving up a played knight.</p>',
  };

  // ============================================================ put together
  const part = (c, f, ...a) => on(c.g).map(q => (q[f] ? q[f](c, ...a) || '' : '')).join('');
  const inPhase = (c, table) => { const k = c.g.phase.slice(3); for (const q of on(c.g)) if (q[table] && q[table][k]) return q[table][k]; return null; };
  // the notice in the middle (js/notice.js): attacks, and what somebody else did to this seat
  function notice(c, T, e, newer) {
    const g = c.g, me = c.seat, D = S(g), nmN = p => (p === me ? 'You' : (g.players[p] || {}).name), N = nmN(e.p);
    const and = L => (L.length > 1 ? L.slice(0, -1).join(', ') + ' and ' + L[L.length - 1] : L[0]);
    if (e.k === 'tb.attack' && D.attack) {
      const now = h => newer.some(q => q.k === 'tb.conquered' && q.h === h), full = e.hit.filter(now), nums = [...new Set(e.hit.map(h => g.hexNum[h]))];
      const mine = E.geo(g).V.map((_, v) => v).filter(v => g.vOwner[v] === me && F.lost(g, v) && E.geo(g).V[v].hexes.some(now)).length;
      return { t: 'Barbarians landed', nums: [[`More on the coast`, e.hit.length, '#ff9d8a']], d: [e.hit.length ? `On the ${nums.length > 1 ? 'tiles' : 'tile'} ${and(nums)}.` : 'No tile had room for them.', full.length ? `${plural(full.length, 'tile')} conquered: no cards from there.` : '', mine ? `You lost the use of ${plural(mine, 'building')}.` : ''].filter(Boolean) };
    }
    if (e.k === 'tb.victory') {
      const got = Object.keys(e.got).filter(p => e.got[p]).map(p => `${nmN(+p)} ${e.got[p]}`), own = e.gone.filter(k => k.p === me).length, rest = [...new Set(e.gone.filter(k => k.p !== me).map(k => nmN(k.p)))];
      return { t: 'The knights won', good: true, nums: [['Barbarians beaten', e.c, '#ff9d8a']], d: [`Prisoners: ${got.join(', ')}.`, own ? `You lost ${plural(own, 'knight')} and got gold for it.` : '', rest.length ? `${and(rest)} lost a knight.` : '', e.freed ? 'The tile is free again.' : ''].filter(Boolean) };
    }
    if (me < 0) return null;
    if (e.k === 'tb.event' && e.ev === 'quake' && g.phase === 'tb.quake' && c.toAct.includes(me)) return { t: evText(g).quake[0], d: ['One of your roads is damaged.', 'Pick which one.'] };
    if (e.p === me) return e.k === 'tb.boot' && e.from >= 0 && e.from !== me ? { t: `${nmN(e.from)} gave you the old boot`, d: ['You need 1 point more to win.'] } : null;
    if (e.k === 'tb.steal' && e.from === me) {
      const L = D.me && D.me.last, q = L && L.n === e.n ? L.cards : null, k = {}; (q || []).forEach(r => { k[r] = (k[r] || 0) + 1; });
      const why = { fish: 'They paid with fish.', force: 'They paid with tokens.', barb: 'They moved a barbarian to your road.' }[e.why] || (stealWhy(g, e.why) ? `Event: ${stealWhy(g, e.why)}.` : '');
      return { t: `${N} took ${plural(e.c, 'card')} from you`, d: [e.c ? `You lost ${q ? and(Object.keys(k).map(r => `${k[r]} ${RES[r]}`)) : plural(e.c, 'card')}.` : 'You had no cards to take.', why].filter(Boolean) };
    }
    return null;
  }
  E.X.ui('tb', {
    notice,
    info: (c, T) => [].concat(...on(c.g).map(q => (q.info && q.info(c, T)) || [])),
    cards: { 'tb.road': { name: 'Road building' }, 'tb.knight': { name: 'Knight' }, 'tb.swift': { name: 'Swift journey' } },
    under: (c, T) => part(c, 'under', T),
    over: (c, T) => part(c, 'over', T) + pathTaps(c, T),
    tiles: TILES, get defs() { return th('tbDefs') || DEFS; },
    goods: { gold: { name: 'Gold', get icon() { return I.gold; } } },
    taps: (c, T) => spots(c, T).filter(q => q.p === undefined || q.p < F.net(c.g).nE).map(q => { const k = ['v', 'h', 'e', 'p'].find(x => q[x] !== undefined); return { at: k === 'p' ? 'e' : k, id: q[k], do: q.do, ring: q.ring }; }),
    buttons(c, T, L) { on(c.g).forEach(q => { if (q.buttons) q.buttons(c, T, L); }); return L; },
    panel(c, T) { const f = inPhase(c, 'panel'); return f ? f(c, T) : {}; },
    extra: (c, T) => '<i class="tb-on" hidden></i>' + part(c, 'extra', T),
    waiting(c, T) { const f = inPhase(c, 'wait'); return f ? f(c, c.toAct.map(T.name).join(', ')) : undefined; },
    seat(c, T, p) { const h = part(c, 'seat', T, p); return h ? `<div class="tb-line">${h}</div>` : ''; },
    mine(c, T) { const h = part(c, 'mine', T), o = O(c.g), low = o.scenario === 'attack' ? ' tb-none' : o.scenario && o.scenario !== 'none' && (o.harbour || o.two) ? ' tb-two' : ''; return h ? `<div class="tb-line${low}">${h}</div>` : ''; },
    dice: (g, d) => (g.x && S(g).ev ? { cls: ['tb-nodie', 'tb-nodie'], html: evCard(g, true) } : null),
    describe(g, e, me, who) { for (const q of on(g)) if (q.log && q.log[e.k]) return q.log[e.k](g, e, me, who); return e.k.startsWith('tb.') ? '' : undefined; },
    fx(c, T, e) { for (const q of on(c.g)) if (q.fx) { const r = q.fx(c, T, e); if (r) return true; } return undefined; },
    pace: { 'tb.event': 1600, 'tb.steal': 1200, 'tb.neutral': 1000, 'tb.quake': 900, 'tb.step': 350, 'tb.arrive': 1200, 'tb.barb': 1000, 'tb.bid': 900, 'tb.wagon': 1100, 'tb.vote': 900, 'tb.attack': 1600, 'tb.victory': 1800, 'tb.card': 1200, 'tb.knight': 900, 'tb.march': 700, 'tb.fish': 900 },
    options: [
      { id: 'scenario', label: 'Scenario', sub: 'One at a time', values: [['none', 'None'], ['fish', 'Fishermen'], ['rivers', 'Rivers'], ['caravans', 'Caravans'], ['attack', 'Barbarian attack'], ['traders', 'Traders']], def: 'none' },
      { id: 'two', label: 'Two players', sub: 'You and one other, with two neutral colours', def: false },
      { id: 'friendly', label: 'Friendly robber', sub: 'On 2 points you are safe', def: false, show: (n, o) => !['attack', 'traders'].includes(o.scenario) },
      { id: 'harbour', label: 'Harbour master', sub: '2 points for the most towns on harbours', def: false },
      { id: 'events', label: 'Event cards', sub: 'Cards instead of dice', def: false },
    ],
    off: o => (o.scenario && o.scenario !== 'none' ? ['friendly', 'board', 'balanced', 'spread'] : ['friendly']),
    vp: o => M.goal(o),
    rules: o => [o && o.scenario !== 'none' && o.scenario, 'base', 'friendly', 'harbour', 'events', 'two'].map(k => RULES[k] || '').join(''),
    actions,
  });
})(window);
