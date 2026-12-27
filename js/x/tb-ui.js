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
  const r1 = x => Math.round(x * 10) / 10;

  const I = {
    anchor: '<circle cx="10" cy="4" r="2" fill="none" stroke="#d9e4f2" stroke-width="1.8"/><path d="M10 6v11M6 9h8M3 11q1 6 7 6t7-6" fill="none" stroke="#d9e4f2" stroke-width="1.8" stroke-linecap="round"/>',
    token: '<circle cx="10" cy="10" r="7.5" fill="#c98a4b" stroke="#6b4a2b" stroke-width="1.5"/><path d="M6 8.5h7l-2-2M14 11.5H7l2 2" fill="none" stroke="#3a2614" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round"/>',
  };
  const css = document.createElement('style'); css.textContent = `
    /* my questions: the box is as low as it can be, so all of it is in view on a phone */
    .phase:has(.tb-b, .tb-cards, .tb-seats) { padding-top: 5px; padding-bottom: 5px; } .phase:has(.tb-b, .tb-cards, .tb-seats) .head { min-height: 22px; margin-bottom: 4px; }
    .tb-cards, .tb-seats, .tb-b { display: flex; gap: 6px; } .tb-cards .btn, .tb-seats .btn, .tb-b .btn { flex: 1 1 0; min-width: 42px; min-height: 44px; padding: 2px 4px; }
    .tb-cards .btn { gap: 4px; } .tb-cards .ri { width: 22px; height: 22px; } .tb-seats .btn { flex-direction: column; gap: 0; line-height: 1.15; }
    .tb-seats .btn span { max-width: 100%; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; } .tb-seats .btn .pc { margin-right: 5px; } .tb-seats small { font-size: 11px; opacity: .8; }
    .tb-i { flex: none; vertical-align: -3px; }
    .tb-line { display: flex; flex-wrap: wrap; align-items: center; gap: 2px 10px; font-size: 12.5px; }
    .tb-chip { display: inline-flex; align-items: center; gap: 3px; white-space: nowrap; font-size: 12.5px; font-variant-numeric: tabular-nums; } .tb-chip.on { color: #f5d76e; }
    .opp .tb-line { gap: 0 7px; } .mine .tb-line { margin-top: 3px; padding: 0 2px; gap: 0 10px; font-size: 12px; line-height: 14px; } .mine .tb-line .tb-chip { font-size: 12px; } .mine .tb-line .tb-i { height: 13px; } body.at-table .mine .tb-line { justify-content: flex-end; }
    .phase:has(> .tb-foot) { position: relative; } .phase:has(> .tb-foot) > .row { padding-right: 88px; } .tb-foot { position: absolute; right: 11px; top: 9px; } .tb-foot .btn { width: 80px; min-height: 48px; padding: 2px; flex-direction: column; gap: 0; }
    .tb-nodie { position: absolute !important; opacity: 0 !important; pointer-events: none; }
    .tb-ev { display: inline-flex; flex-direction: column; align-items: center; justify-content: center; width: 58px; height: 44px; padding: 0 2px; border-radius: 7px; border: 2px solid #9b8457; background: #f3e7c9; color: #22190f; line-height: 1; font: inherit; }
    .tb-ev b { font: 800 19px/20px Georgia, "Times New Roman", serif; } .tb-ev.red b { color: #b8321f; } .tb-ev small { font-size: 9.5px; font-weight: 700; line-height: 11px; white-space: normal; }
    @media (max-width: 899px) and (orientation: portrait) { /* a phone: my line under the hand must not push the buttons out of view */
      .panel-col:has(~ .mine .tb-line) { padding: 2px 10px; } .mine:has(.tb-line) { padding-top: 3px; padding-bottom: 3px; }
      .panel-col:has(~ .mine .tb-line) .phase:has(.builds) { padding-top: 4px; padding-bottom: 4px; } .panel-col:has(~ .mine .tb-line) .builds { margin-top: 4px; } .panel-col:has(~ .mine .tb-line) .bld-btn { min-height: 46px; }
      .phase .tb-ev { height: 40px; margin: -4px 0; } .phase .tb-ev b { line-height: 18px; } .phase .tb-ev small { line-height: 10px; font-size: 9px; white-space: nowrap; letter-spacing: -.2px; } .phase .tb-ev { width: auto; min-width: 58px; }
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
  const evCard = (g, tap) => { const k = S(g).ev.card, t = k && evText(g)[k.k]; return `<${tap ? 'button data-xdo="tbEvent"' : 'span'} class="tb-ev${k && (k.n === 6 || k.n === 8 || k.n === 7) ? ' red' : ''}" aria-label="${k ? `Event card ${k.n}, ${t[0]}` : 'Event cards'}">${k ? `<b>${k.n}</b>${k.k && k.k !== 'seven' ? `<small>${t[0]}</small>` : ''}` : '<small>Event cards</small>'}</${tap ? 'button' : 'span'}>`; };
  actions.tbEvent = (c, T) => {
    const V = S(c.g).ev, k = V.card, t = k && evText(c.g)[k.k], left = Math.max(0, V.deck - 6);
    const want = [0, 0, 1, 2, 3, 4, 5, 6, 5, 4, 3, 2, 1];
    T.sheet(`${sheetHead(k ? `${k.n} · ${t[0]}` : 'Event cards')}${k ? `<p class="why">${t[1]}</p>` : ''}
      <div class="cap">Still in the pile</div><div class="tb-left">${want.map((w, n) => (n < 2 ? '' : `<span><b>${w - V.out[n]}</b><small>${n}</small></span>`)).join('')}</div>
      <p class="small muted">${left ? `New shuffle after ${plural(left, 'more card')}.` : 'New shuffle with the next card.'} The last 5 cards are never seen.</p>`);
  };
  css.textContent += '.tb-left { display: grid; grid-template-columns: repeat(11, 1fr); text-align: center; } .tb-left span { display: flex; flex-direction: column; } .tb-left small { color: var(--muted); }';
  const quakeRoad = (T, g, e) => { // a damaged road: a gap where it lay, the plank turned across it
    const [[ax, ay], [bx, by]] = T.edgeAt(e), x = (ax + bx) / 2, y = (ay + by) / 2, dx = (bx - ax) * .23, dy = (by - ay) * .23, k = .33;
    return `<line x1="${ax + (bx - ax) * .15}" y1="${ay + (by - ay) * .15}" x2="${bx - (bx - ax) * .15}" y2="${by - (by - ay) * .15}" stroke="#2a1d12" stroke-width="10" stroke-linecap="round"/><line x1="${ax + (bx - ax) * k}" y1="${ay + (by - ay) * k}" x2="${ax + (bx - ax) * .2}" y2="${ay + (by - ay) * .2}" stroke="${T.colorOf(g.eOwner[e])}" stroke-width="4"/><line x1="${bx - (bx - ax) * k}" y1="${by - (by - ay) * k}" x2="${bx - (bx - ax) * .2}" y2="${by - (by - ay) * .2}" stroke="${T.colorOf(g.eOwner[e])}" stroke-width="4"/><g transform="rotate(90 ${x} ${y})"><line x1="${x - dx}" y1="${y - dy}" x2="${x + dx}" y2="${y + dy}" class="road-u"/><line x1="${x - dx}" y1="${y - dy}" x2="${x + dx}" y2="${y + dy}" class="road" style="stroke:${T.colorOf(g.eOwner[e])}"/></g>`;
  };
  const pickWhy = { joust: 'Tournament', calm: 'Calm seas', plenty: 'Plentiful year' };
  const stealWhy = (g, w) => ({ trade: evText(g).trade[0], war: 'Conflict', seven: 'Seven' }[w]);
  parts.push({
    on: s => !!s.ev,
    over: (c, T) => S(c.g).ev.broken.map(e => quakeRoad(T, c.g, e)).join(''),
    spots: (c, T) => (c.g.phase === 'tb.quake' ? all(c, 'tb.quake') : T.mode === 'tb.repair' ? all(c, 'tb.repair') : []).map(m => ({ e: m.e, do: m, ring: true })),
    buttons(c, T, L) { if (F.brokenOf(c.g, c.seat).length) L.splice(0, 1, { id: 'tb.repair', label: 'Repair', cost: E.costOf(c.g, c.seat, 'tb.repair'), ok: !!one(c, 'tb.repair') }); },
    panel: {
      quake: () => ({ title: 'Earthquake: tap a road of yours', text: 'It gets damaged.' }),
      give: (c, T) => ({ title: `Give ${T.name(nextSeat(c))} a card`, html: cardBtns(T, all(c, 'tb.give'), m => c.g.players[c.seat].res[m.r]) }),
    },
    wait: { quake: (c, who) => `Earthquake: waiting for ${who}`, give: (c, who) => `Good neighbours: waiting for ${who}` },
    log: {
      'tb.year': () => 'The event cards were shuffled again', 'tb.event': (g, e) => evText(g)[e.ev].join(': '),
      'tb.quake': (g, e, me, who) => `${who} had a road damaged`, 'tb.repair': (g, e, me, who) => `${who} repaired a road`,
      'tb.give': (g, e, me, who) => `${who} gave ${nm(g, e.to, me)} a card`, 'tb.help': (g, e, me, who) => `${who} gave ${nm(g, e.to, me)} 1 ${RES[e.r]}`,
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
      roads: (c, T) => { const n = data(c).left; return { title: `${plural(n, 'free road')}: ${all(c, 'tb.roads').some(m => m.fix !== undefined) ? 'build or repair' : 'tap an edge'}`, html: `<div class="tb-b"><button class="btn" ${mv(T, { t: 'tb.roads', stop: 1 })}>Done</button></div>` }; },
    },
    wait: { pick: (c, who) => `${who} takes a card`, steal: (c, who) => `${who} takes a card from somebody`, help: (c, who) => `${who} gives a card`, roads: (c, who) => `${who} builds free roads` },
    log: {
      'tb.pick': (g, e, me, who) => `${who} took 1 ${RES[e.r]} from the bank`,
      'tb.steal'(g, e, me, who) { // which card: only for the two of them
        const L = S(g).me && S(g).me.last, c = L && L.n === e.n && (me === e.p || me === e.from) ? ` (${L.cards.map(r => RES[r]).join(', ')})` : '';
        return `${who} took ${plural(e.c, 'card')} from ${nm(g, e.from, me)}${c}`;
      },
    },
    fx(c, T, e) { if (e.k === 'tb.steal') { T.FX.play('cardSlide'); if (e.from === c.seat) T.toast(`${T.name(e.p)} took ${plural(e.c, 'card')} from you`); return true; } },
  });
  actions.tbTo = (c, T, a) => { T.S.to = +a; T.render(); };

  // ============================================================ 4. two players
  const two = g => S(g).two && !S(g).fish; // fishermen: the fish take the place of the tokens
  const chaseLabel = g => (S(g).attack || S(g).traders ? ['Move a barbarian', 'Any barbarian, to another place'] : ['Robber to the desert', 'Nobody is robbed']);
  const tokenMoves = c => ['tb.force', 'tb.chase', 'tb.sellKnight'].filter(t => one(c, t));
  actions.tbTokens = (c, T) => {
    const g = c.g, A = S(g).two, n = F.price(g, c.seat), cost = plural(n, 'token'), at = !!(S(g).attack || S(g).traders);
    T.sheet(`${sheetHead(`Tokens: ${A.tokens[c.seat]}`)}
      ${row(T, 'Swap 2 cards', `Take 2 at random from ${T.esc(T.name(F.other(g, c.seat)))}, give 2 back`, doBtn(T, one(c, 'tb.force'), cost))}
      ${row(T, chaseLabel(g)[0], chaseLabel(g)[1], at ? `<button class="btn primary" data-xdo="tbChase" ${one(c, 'tb.chase') ? '' : 'disabled'}>${cost}</button>` : doBtn(T, one(c, 'tb.chase'), cost))}
      ${S(g).attack ? '' : row(T, 'Give up a played knight', 'Once a turn', doBtn(T, one(c, 'tb.sellKnight'), '+2 tokens'))}
      <p class="small muted">One use a turn. It costs 2 while you lead. Towns by the sea give 1 token, by the desert 2.</p>`);
  };
  actions.tbChase = (c, T) => T.closeSheet(() => { T.S.from = undefined; T.setMode('tb.chase'); });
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
    mine: c => (two(c.g) ? chip(ico(I.token), 'Tokens ' + S(c.g).two.tokens[c.seat], 'Tokens') : '') + (c.g.phase === 'roll' && mine(c) ? chip('', `Roll ${S(c.g).two.rolls.length + 1} of 2`, 'You roll twice') : ''),
    panel: {
      neutral(c, T) {
        const N = neutralNow(c, T), w = N.L[0] && N.L[0].v !== undefined ? 'town' : data(c).what === 'bridge' && N.L.some(m => S(c.g).rivers && F.sites(c.g).includes(m.e)) ? 'bridge' : 'road';
        return { title: `Now a ${w} for a neutral colour`, html: `<div class="tb-seats">${N.P.map(p => seatBtn(T, p, `data-xdo="tbNeutral:${p}"`, '', p === N.p)).join('')}</div>` };
      },
      back: c => ({ title: `Give back ${plural(data(c).c, 'card')}`, html: '<div class="tb-b"><button class="btn primary" data-xdo="tbBack">Choose</button></div>' }),
    },
    wait: { neutral: (c, who) => `${who} builds for a neutral colour`, back: (c, who) => `${who} gives cards back` },
    log: {
      'tb.token': (g, e, me, who) => `${who} got ${plural(e.c, 'token')}`, 'tb.force': (g, e, me, who) => `${who} paid ${plural(e.c, 'token')} to swap cards with ${nm(g, e.from, me)}`,
      'tb.chase': (g, e, me, who) => `${who} paid ${plural(e.c, 'token')} to move the ${S(g).attack || S(g).traders ? 'barbarians' : 'robber'}`, 'tb.home': () => 'The robber went back to the desert',
      'tb.sellKnight': (g, e, me, who) => `${who} gave up a knight for tokens`, 'tb.back': (g, e, me, who) => `${who} gave ${nm(g, e.to, me)} ${plural(e.c, 'card')} back`,
      'tb.neutral': (g, e) => `${g.players[e.own].name} got a ${e.v !== undefined ? 'town' : S(g).rivers && S(g).rivers.bridges.includes(e.e) ? 'bridge' : 'road'}`,
    },
  });

  // ============================================================ How to play
  const RULES = {
    base: '<p><b>Mix as you like.</b> The small variants work together and with one scenario. Not with the other expansions yet.</p>',
    friendly: '<p><b>Friendly robber.</b> The robber can\'t stand next to a town of a player who has only 2 points, and can\'t rob them. If no tile is left, it goes to the desert.</p>',
    harbour: '<p><b>Harbour master.</b> A town on a harbour counts 1, a city 2. The first with 3 gets 2 points. Whoever gets more takes them over. You play to 1 point more.</p>',
    events: '<p><b>Event cards.</b> Roll turns over a card instead of dice. The 36 cards hold every number as often as two dice would. Some also have an event, played before the cards are paid. Tap the card to read it and to see which numbers are left.</p><p>After an earthquake you must repair your damaged road (wood + brick) before you can build another road.</p>',
    two: '<p><b>Two players.</b> You roll twice each turn, never the same number twice. Two neutral colours also stand on the board: after each road or town you build, one of them gets one too, where you choose.</p><p>Tokens buy a swap of 2 cards or send the robber to the desert, once a turn, for 1 token, or 2 while you lead. You get them for towns by the sea or the desert, or for giving up a played knight.</p>',
  };

  // ============================================================ put together
  const part = (c, f, ...a) => on(c.g).map(q => (q[f] ? q[f](c, ...a) || '' : '')).join('');
  const inPhase = (c, table) => { const k = c.g.phase.slice(3); for (const q of on(c.g)) if (q[table] && q[table][k]) return q[table][k]; return null; };
  E.X.ui('tb', {
    cards: { 'tb.road': { name: 'Road building' } },
    under: (c, T) => part(c, 'under', T),
    over: (c, T) => part(c, 'over', T),
    taps: (c, T) => spots(c, T).map(q => ({ at: q.v !== undefined ? 'v' : q.h !== undefined ? 'h' : 'e', id: q.v !== undefined ? q.v : q.h !== undefined ? q.h : q.e, do: q.do, ring: q.ring })),
    buttons(c, T, L) { on(c.g).forEach(q => { if (q.buttons) q.buttons(c, T, L); }); return L; },
    panel(c, T) { const f = inPhase(c, 'panel'); return f ? f(c, T) : {}; },
    extra: (c, T) => part(c, 'extra', T),
    waiting(c, T) { const f = inPhase(c, 'wait'); return f ? f(c, c.toAct.map(T.name).join(', ')) : undefined; },
    seat(c, T, p) { const h = part(c, 'seat', T, p); return h ? `<div class="tb-line">${h}</div>` : ''; },
    mine(c, T) { const h = part(c, 'mine', T); return h ? `<div class="tb-line">${h}</div>` : ''; },
    dice: (g, d) => (g.x && S(g).ev ? { cls: ['tb-nodie', 'tb-nodie'], html: evCard(g, true) } : null),
    describe(g, e, me, who) { for (const q of on(g)) if (q.log && q.log[e.k]) return q.log[e.k](g, e, me, who); return e.k.startsWith('tb.') ? '' : undefined; },
    fx(c, T, e) { for (const q of on(c.g)) if (q.fx) { const r = q.fx(c, T, e); if (r) return true; } return undefined; },
    pace: { 'tb.event': 1600, 'tb.steal': 1200, 'tb.neutral': 1000, 'tb.quake': 900 },
    options: [
      { id: 'two', label: 'Two players', sub: 'You and one other, with two neutral colours', def: false },
      { id: 'friendly', label: 'Friendly robber', sub: 'On 2 points you are safe', def: false },
      { id: 'harbour', label: 'Harbour master', sub: '2 points for the most towns on harbours', def: false },
      { id: 'events', label: 'Event cards', sub: 'Cards instead of dice', def: false },
    ],
    off: ['friendly'],
    vp: o => M.goal(o),
    rules: o => ['base', 'friendly', 'harbour', 'events', 'two'].map(k => RULES[k]).join(''),
    actions,
  });
})(window);
