// Statistics of the game on the table (Tim 2026-12-31: "clean it up quite a lot, and also add many more statistics ...
// make it easier to see and use"): groups across the top, one graph, one short table for that group. A tap on a row draws
// it and says in one line what it is. A number kept turn by turn is a line per player; one that is only a count so far
// (g.stats) is a bar per player. Earlier asks still in here: 2026-12-03 (time charts, details of a turn on hover / tap),
// 2026-12-16 (Robber, Total), 2026-12-17 and 12-31 (the small live chart).
// Reads only the public view (g.stats, g.hist from js/engine.js); g.histVp (hidden point cards) exists only at game over,
// so mid-game "Points" are the points everyone can see. Neutral seats (kind 'none') are left out everywhere.
// g.rec (js/engine.js, docs/statistics-plan.md) = more numbers for every turn: a game that has it draws those rows as lines,
// an older one keeps its bars.
(function (root) {
  'use strict';
  const E = root.CatanEngine;
  const esc = s => String(s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const sum = a => a.reduce((x, y) => x + y, 0);
  // everything with a value for every turn: what the graph can draw as lines, and what the small live chart can show
  const MEASURES = [
    ['vp', 'Points'], ['got', 'Collected'], ['hand', 'Cards in hand'], ['blk', 'Blocked by robber'], ['stolen', 'Cards stolen'],
    ['disc', 'Discarded on 7s'], ['robber', 'Robber'], ['total', 'Total'],
    ['road', 'Roads'], ['town', 'Towns'], ['city', 'Cities'], ['kn', 'Knights'], ['buy', 'Dev cards bought'], ['len', 'Road length'],
    ['rate', 'Cards per turn'], ['best', 'Best turn'], ['dry', 'Empty turns'], ['share', 'Share of all cards'], ['pp10', 'Points per 10 cards'],
    ['lead', 'Lead'], ['big', 'Biggest lead'], ['front', 'Turns in the lead'],
  ];
  const isM = k => MEASURES.some(m => m[0] === k);
  const label = k => (MEASURES.find(m => m[0] === k) || MEASURES[0])[1];
  const real = g => g.players.map((_, p) => p).filter(p => g.players[p].kind !== 'none');
  const PCT = ['share', 'eff', 'luck'], TENTH = ['rate', 'pp10'];
  const ADDS = ['rate', 'best', 'dry', 'big', 'front']; // built up turn by turn: only as old as the first kept turn
  const fmt = (k, v) => (v == null ? '–' : PCT.includes(k) ? Math.round(v) + '%' : TENTH.includes(k) ? v.toFixed(1) : String(v));

  // ------------------------------------------------------------ the numbers of a turn
  // Derived (Tim 2026-12-16): "robber that is cards blocked+cards stollen+cards discarded", "total wich is
  // collected -robber". "Stolen" is the same count as the "Cards stolen" measure (robber steals + monopoly losses).
  function val(g, i, p, k) {
    if (k === 'robber') return val(g, i, p, 'blk') + val(g, i, p, 'stolen') + val(g, i, p, 'disc');
    if (k === 'total') return val(g, i, p, 'got') - val(g, i, p, 'robber');
    const H = E.HIST, at = H.indexOf(k);
    if (at < 0) return inRec(g, k) ? recVal(g, i, p, k) : derived(g, k)[i][p];
    let v = g.hist[i][2 + p * H.length + at];
    if (k === 'vp' && g.histVp && g.histVp[i]) v += g.histVp[i][p] || 0;
    return v;
  }
  // Worked out from the rows (2026-12-31). A row is one finished turn; the first is the end of setup (in a game saved before
  // charts existed: the first turn that was kept). hist.now = the last row is a turn still being played.
  const kept = new WeakMap(); // hist -> its derived series, worked out once
  function derived(g, k) {
    let C = kept.get(g.hist); if (!C || C.vp !== g.histVp || C.n !== g.hist.length) kept.set(g.hist, C = { vp: g.histVp, n: g.hist.length });
    return C[k] || (C[k] = derive(g, k));
  }
  function derive(g, k) {
    const who = real(g), out = [], N = g.hist.length, all = g.players.map(() => 0);
    const got = (i, p) => val(g, i, p, 'got'), pts = (i, p) => val(g, i, p, 'vp'), lead = (i, p) => pts(i, p) - Math.max(...who.filter(q => q !== p).map(q => pts(i, q)));
    for (let i = 0; i < N; i++) {
      const row = all.slice(), was = out[i - 1] || all, open = g.hist.now && i === N - 1, turn = i > 0 || g.hist[0][0] !== -1; // a row that ends a turn
      const each = f => who.forEach(p => { row[p] = f(p); });
      if (k === 'rate') each(p => (i ? (got(i, p) - got(0, p)) / i : 0));
      else if (k === 'best') each(p => (i ? Math.max(was[p], got(i, p) - got(i - 1, p)) : 0));
      else if (k === 'dry') each(p => was[p] + (i && !open && got(i, p) === got(i - 1, p) ? 1 : 0));
      else if (k === 'share') { const t = sum(who.map(p => got(i, p))); each(p => (t ? got(i, p) / t * 100 : 0)); }
      else if (k === 'pp10') each(p => (got(i, p) ? pts(i, p) / got(i, p) * 10 : 0));
      else if (who.length > 1 && k === 'lead') each(p => lead(i, p));
      else if (who.length > 1 && k === 'big') each(p => Math.max(was[p], lead(i, p)));
      else if (who.length > 1 && k === 'front') each(p => was[p] + (turn && !open && lead(i, p) > 0 ? 1 : 0));
      out.push(row);
    }
    return out;
  }

  // ---- the record (g.rec): rec.d has one entry per finished turn with only what changed, unpacked here once per game
  const FROM = { trades: ['bank', 'port', 'deal'], gain: ['gave', 'took'], luck: ['exp', 'dice'], eff: ['spent', 'got0'], dots: ['dot0'] }; // worked out from these columns
  const inRec = (g, k) => !!g.rec && (FROM[k] || [k]).every(c => g.rec.k.includes(c));
  const opened = new WeakMap(); // rec.d -> its rows in full
  function recRows(R) {
    let L = opened.get(R.d); if (!L || L.length > R.d.length) opened.set(R.d, L = []);
    for (let i = L.length; i < R.d.length; i++) { const row = i ? L[i - 1].slice() : [], e = R.d[i]; for (let j = 0; j < e.length; j += 2) row[e[j]] = e[j + 1]; L.push(row); }
    return L;
  }
  // the same numbers at this moment
  function recNow(g) {
    const R = g.rec, D = E.dots(g), out = [];
    g.players.forEach((_, p) => R.k.forEach(k => { const m = /^(got|dot)(\d+)$/.exec(k); out.push((m ? (m[1] === 'got' ? g.stats[p].got : D[p])[+m[2]] : k in R.c[p] ? R.c[p][k] : g.stats[p][k]) || 0); }));
    return out;
  }
  function recVal(g, i, p, k) {
    const R = g.rec, L = recRows(R), row = i < L.length ? L[i] : g.recNow || recNow(g), n = R.k.length;
    const at = c => row[p * n + R.k.indexOf(c)] || 0, all = w => R.k.reduce((a, c, j) => a + (c.startsWith(w) && c.length > 3 && c[3] <= '9' ? row[p * n + j] || 0 : 0), 0);
    if (k === 'trades') return at('bank') + at('port') + at('deal');
    if (k === 'gain') return at('took') - at('gave');
    if (k === 'dots') return all('dot');
    if (k === 'luck') return at('exp') > 3 * 36 ? at('dice') / at('exp') * 3600 : null; // too few cards expected yet: no number
    if (k === 'eff') { const got = all('got'); return got ? at('spent') / got * 100 : null; }
    return at(k);
  }

  // The moment on the table as a row of numbers, built like the engine's snap() from the public view
  function nums(g) {
    const S = g.stats, H = E.HIST, cnt = (p, l) => g.vLevel.reduce((a, lv, v) => a + (g.vOwner[v] === p && lv === l ? 1 : 0), 0);
    const row = [g.dice ? g.turn : -1, g.dice ? g.dice[0] + g.dice[1] : 0];
    g.players.forEach((P, i) => {
      const s = S[i]; if (!s) { H.forEach(() => row.push(0)); return; }
      const m = { vp: E.publicVP(g, i), got: sum(s.got), hand: Array.isArray(P.res) ? sum(P.res) : P.res, blk: sum(s.blk), stolen: s.robbed + s.monoLost, disc: s.disc,
        road: g.eOwner.filter(o => o === i).length, town: cnt(i, 1), city: cnt(i, 2), kn: P.knights, buy: s.buy, len: (g.roadLen || [])[i] || 0 };
      H.forEach(k => row.push(m[k] || 0));
    });
    return row;
  }
  const nowRow = g => (g.stats && g.hist && g.hist.length ? nums(g) : null);
  // the finished turns, plus "now" while the game goes on (if anything changed)
  function liveRows(g) {
    const H = g.hist || []; if (!H.length || g.phase === 'over') return H;
    const r = nowRow(g), last = H[H.length - 1];
    const kept = () => { const a = recRows(g.rec)[H.length - 1], b = a && recNow(g); return !!b && b.some((v, j) => v !== (a[j] || 0)); }; // only the record moved on: a roll that paid nobody, a card for a card
    if (!r || !(r.slice(2).some((v, j) => v !== last[2 + j]) || (g.rec && kept()))) return H;
    const L = H.concat([r]); L.now = true; return L;
  }
  // the game with those rows; before the first one (setup) the moment itself is the only row and there is no graph yet
  function shown(g) {
    const R = g.stats && g.rec && g.rec.d.length === (g.hist || []).length ? g.rec : undefined, now = R && recNow(g), more = { rec: R, recNow: now };
    const H = liveRows(g);
    if (H.length) return Object.assign({}, g, more, { hist: H });
    return g.stats ? Object.assign({}, g, more, { hist: [nums(g)], histVp: g.phase === 'over' ? [g.players.map(P => P.vpCards || 0)] : undefined, noGraph: true }) : null;
  }
  // the number of the turn in row i (0 = after setup)
  function turnNo(g, done, i) {
    if (g.hist[0][0] === -1) return i;
    const won = g.phase === 'over' && !g.log.some(e => e.k === 'win' && e.timeout);
    return Math.max(1, g.turns + (won ? 1 : 0) - (done - 1)) + i;
  }

  // ------------------------------------------------------------ groups and their rows
  // A row: k, name, what it is, value of player i (none = the measure k, a line graph), look ('b' sum, 'sub' part of the row over it).
  // o: { res(r) = name of a kind of card, resIcon(r), off = what this game doesn't have ('dev', 'knights', 'road'), city = its word for cities }
  function groupsOf(g, o) {
    const S = g.stats, X = g.x || {}, off = o.off || [], dev = !off.includes('dev'), any = f => real(g).some(p => f(p) > 0);
    const count = (a, f) => i => a.filter(x => f(x) === i).length;
    const last = g.hist.length - 1, some = k => any(p => val(g, last, p, k)), devs = dev || some('buy') || some('kn'); // what a game doesn't have is left out, unless it was counted after all
    const kinds = E.kinds(g).map((id, r) => [r, (o.res && o.res(r)) || id[0].toUpperCase() + id.slice(1)]);
    const per = (key, what, word) => kinds.map(([r, n]) => [key + r, `${o.resIcon ? o.resIcon(r) + ' ' : ''}${esc(n)}${word || ''}`, `${esc(n)} ${what}`, i => S[i][key][r] || 0, 'sub']);
    const R = g.rec, end = k => i => val(g, last, i, k); // end(k) = the record's number now
    const trades = i => S[i].bank + S[i].port + S[i].deal, lk = !g.x && g.lk, luck = R ? end('luck') : i => (lk && lk.exp[i] > 3 ? lk.got[i] / lk.exp[i] * 100 : null);
    const eff = R ? end('eff') : i => { const e = E.efficiency(g, i); return e == null ? null : e * 100; };
    const noGold = X.sea || X.ep, only = X.ck ? ' Swaps by a special card are not counted.' : X.tb || X.ep ? ' Trades for gold are not counted.' : '';
    const ck = X.ck, ships = X.sea ? count(X.sea.ship, x => x) : X.ep ? count(X.ep.ships, x => x.p) : null, gold = (X.tb && X.tb.gold) || (X.ep && X.ep.gold), cloth = X.sea && X.sea.cloth;
    const G = [
      ['overview', 'Overview', [
        ['vp', 'Points', g.phase === 'over' ? 'Victory points, hidden point cards included.' : 'Points everyone can see. Hidden point cards join in when the game is over.'],
        ['total', 'Total', 'Collected minus Robber: the cards left after what was blocked, stolen or discarded.', null, 'b'],
        ['hand', 'Cards in hand', 'Cards held.'],
        (!off.includes('road') || some('len')) && ['len', 'Road length', X.sea ? 'The longest line of roads and ships without a gap.' : 'The longest road without a gap.'],
        S && any(i => eff(i) != null) && ['eff', 'Card efficiency', g.x ? 'Cards spent on anything built, bought or used ÷ cards collected.' : 'Cards spent on roads, towns, cities and dev cards ÷ cards collected.', eff],
        any(i => luck(i) != null) && ['luck', 'Dice luck', 'Cards the dice gave ÷ the average for the same towns. 100% is average, more is lucky.' + (ck ? ' Rolls set by a card are left out.' : ''), luck],
        gold && ['gold', 'Gold', 'Gold coins held.', i => gold[i]],
        cloth && ['cloth', 'Cloth', 'Cloth from the villages. 2 cloth = 1 point.', i => cloth.have[i]],
      ]],
      ['income', 'Income', [
        ['got', 'Collected', 'Cards from the dice and from the starting towns.', null, 'b'],
        ...(S ? per('got', 'collected, starting towns included.') : []),
        R && ['dots', 'Probability', noGold ? 'The dots next to this player\'s towns: cards 36 average rolls give. Without robber and gold tiles.' : 'The dots next to this player\'s towns, added up: the cards 36 average rolls would give. The robber is ignored.', null, 'b'],
        ...(R ? per('dot', 'cards that 36 average rolls would give. The robber is ignored.', ' dots') : []),
        ['stole', 'Stole', 'Cards taken from others with the robber.', i => S[i].stole],
        (dev || ck) && ['monoGot', 'Took by monopoly', 'Cards taken from others with Monopoly.', i => S[i].monoGot],
      ]],
      ['trades', 'Trades', [
        ['trades', 'All trades', 'Bank trades + harbour trades + player trades.', trades, 'b'],
        ['bank', 'Bank trades 4:1', 'Trades with the bank at the normal rate, 4 cards for 1.', i => S[i].bank],
        ['port', 'Harbour trades', 'Trades with the bank at a better rate, 3:1 or 2:1.', i => S[i].port],
        ['deal', 'Player trades', 'Trades with another player. Each one counts for both of them.', i => S[i].deal],
        ['offer', 'Offers made', 'Times this player offered or asked the others for a trade.', i => S[i].offer],
        R && ['acc', 'Offers accepted', 'Offers and asks of this player that ended in a trade.', null, 'sub'],
        R && ['gave', 'Cards given', 'Cards paid in trades with the bank, harbours and players.' + only],
        R && ['took', 'Cards received', 'Cards got in trades with the bank, harbours and players.' + only],
        R && ['gain', 'Trade gain', 'Cards received − cards given. Below 0: trading cost more cards than it brought.'],
      ]],
      ['losses', 'Losses', [
        ['robber', 'Robber', 'Blocked + stolen + discarded: all cards lost that way.', null, 'b'],
        ['blk', 'Blocked by robber', 'Cards the dice would have paid if the tile had not been blocked.'],
        ...(S ? per('blk', 'not paid because the tile was blocked.') : []),
        ['stolen', 'Cards stolen', 'Robbed + lost to monopoly.'],
        ['robbed', 'Robbed (cards lost)', 'Cards others took with the robber, one each time.', i => S[i].robbed, 'sub'],
        (dev || ck) && ['monoLost', 'Lost to monopoly', 'Cards others took with Monopoly.', i => S[i].monoLost, 'sub'],
        ['disc', 'Discarded on 7s', 'Cards given back for holding too many when a 7 was rolled.'],
        ['discN', 'Times discarded', 'How often this player had to give back cards on a 7.', i => S[i].discN || 0, 'sub'],
        R && (E.robberOn(g) || some('hurt')) && ['hurt', 'Damage your robber did', 'Cards the others lost to the robber where this player put it: blocked + stolen.'],
      ]],
      ['building', 'Building', [
        ['road', 'Roads', 'Roads on the board, starting roads included.'],
        ['town', 'Towns', 'Towns on the board. A town that became a city counts as a city.'],
        ['city', o.city ? o.city[1][0].toUpperCase() + o.city[1].slice(1) : 'Cities', `${o.city ? esc(o.city[1][0].toUpperCase() + o.city[1].slice(1)) : 'Cities'} on the board.`],
        ships && ['ships', 'Ships', 'Ships on the board.', ships],
        ck && ['ckKn', 'Knights', 'Knights standing on the board, asleep ones too.', count(ck.kn, k => k.p)],
        ck && ['ckOn', 'Knight strength', 'Strength of the awake knights, added up: what counts against the barbarians.', i => sum(ck.kn.filter(k => k.p === i && k.on).map(k => k.s))],
        ck && ['ckLvl', 'City improvements', 'Levels bought on the three improvement tracks, added up.', i => sum(ck.lvl[i])],
        ck && ['ckWall', 'City walls', 'Walls under cities.', count(ck.walls, v => g.vOwner[v])],
        ...(!devs ? [] : [
          ['buy', 'Dev cards bought', 'Development cards bought.'],
          (!off.includes('knights') || some('kn')) &&['kn', 'Knights', 'Knight cards played.'],
          ['pR', 'Road building', 'Road building cards played (2 free roads).', i => S[i].play.R],
          ['pP', 'Year of plenty', 'Year of plenty cards played (2 cards from the bank).', i => S[i].play.P],
          ['pM', 'Monopoly', 'Monopoly cards played (all cards of one kind).', i => S[i].play.M],
        ]),
      ]],
      ['dice', 'Dice', [
        o.chart && ['rolls', 'All rolls', 'How often each number was rolled, next to what is expected.', null, 'b'],
        ['sev', 'Rolled 7', 'Sevens this player rolled.', i => S[i].sev],
      ]],
      ['creative', 'Creative', [
        ['rate', 'Cards per turn', "Cards collected ÷ turns so far, everybody's turns. Starting cards are left out."],
        ['best', 'Best turn', 'The most cards collected in one turn.'],
        ['dry', 'Empty turns', "Turns, everybody's included, that gave this player no cards."],
        ['share', 'Share of all cards', 'Of all cards collected at the table, the part that went to this player.'],
        ['pp10', 'Points per 10 cards', 'Points for every 10 cards collected: who does the most with the least.'],
        ['lead', 'Lead', 'Points ahead of the best other player. Below 0 is behind.'],
        ['big', 'Biggest lead', 'The most points ahead of everybody else at the end of any turn.'],
        ['front', 'Turns in the lead', 'Turns that ended with this player alone in front. Ties count for nobody.'],
      ]],
    ];
    const lost = g.noGraph && g.turns > 0; // no turn was kept: what adds up over the turns isn't known, so it isn't shown
    return G.map(([id, name, rows]) => ({ id, name, rows: rows.filter(r => r && !(lost && ADDS.includes(r[0])) &&(S || (!r[3] && r[0] !== 'rolls'))).map(([k, l, tip, f, cls]) => ({ k, l, tip, f: inRec(g, k) ? null : f, cls })) })); // kept turn by turn: a line
  }
  const homeOf = { overview: ['vp', 'total', 'hand', 'len'], income: ['got'], losses: ['robber', 'blk', 'stolen', 'disc'], building: ['road', 'town', 'city', 'buy', 'kn'], creative: ['rate', 'best', 'dry', 'share', 'pp10', 'lead', 'big', 'front'] };
  /** All groups with every player's number now: [{ id, name, rows: [{ k, l, tip, v: [value of player 0, 1, ...] }] }] (null = not known). */
  function values(g, o) {
    const V = shown(g); if (!V) return [];
    const last = V.hist.length - 1;
    return groupsOf(V, o || {}).map(G => ({ id: G.id, name: G.name, rows: G.rows.filter(r => r.k !== 'rolls').map(r => Object.assign({}, r, { v: g.players.map((P, i) => (P.kind === 'none' ? null : r.f ? r.f(i) : val(V, last, i, r.k))) })) }));
  }

  // ------------------------------------------------------------ the sheet
  let grp = 'overview'; const picks = {}; // the group on screen and the row drawn in each group (as long as the page is open)
  let cur = null;                          // the sheet on screen: { el, g, V, seat, colorOf, o, G, at }
  const setPick = k => { if (!isM(k)) return; grp = Object.keys(homeOf).find(q => homeOf[q].includes(k)); picks[grp] = k; };
  const orderOf = (g, seat) => [seat, ...real(g).filter(i => i !== seat)].filter(i => i >= 0 && g.players[i] && g.players[i].kind !== 'none');
  const dot = (c, p) => `<i class="pc" style="background:${c.colorOf(p)}"></i>`;
  const rowNow = c => { const L = (c.G.find(q => q.id === grp) || c.G[0]).rows; return L.find(r => r.k === picks[grp]) || L[0]; };

  function context(g, seat, colorOf, o) { const V = shown(g); return { g, V, seat, colorOf, o, G: V ? groupsOf(V, o) : [], order: orderOf(g, seat) }; }
  // o: see groupsOf, and chart(g) = the dice chart, extra = more for under the tables (#diceLive), onPick(k) = a measure was chosen
  function sheetHTML(g, seat, colorOf, resIcon, o) {
    const c = context(g, seat, colorOf, Object.assign({ resIcon }, o)), extra = (o && o.extra) || '';
    if (!c.V) return `<div class="stats"><div class="small muted">No counts yet.</div>${extra}</div>`;
    return `<div class="stats st-full" data-grp="${grp}"><div class="seg st-groups" role="group" aria-label="Statistics">${c.G.map(q => `<button type="button" data-grp="${q.id}" aria-pressed="${q.id === grp}">${q.name}</button>`).join('')}</div>
      <div class="st-chart"><div class="st-top"><b class="st-name"></b><span class="small muted st-note"></span></div><div class="st-tipline small muted"></div><div class="st-plot"></div><div class="st-legend"></div></div>
      <div class="st-side"><div class="st-tabs">${tablesHTML(c)}</div>${extra}</div></div>`;
  }
  function tablesHTML(c) {
    const { g, V, order } = c, last = V.hist.length - 1;
    const head = `<tr><th>Tap a row to draw it</th>${order.map(i => `<th title="${esc(g.players[i].name)}">${dot(c, i)}<span>${esc(g.players[i].name)}</span></th>`).join('')}</tr>`;
    return c.G.map(q => `<table class="st-tab" data-of="${q.id}"${q.id === grp ? '' : ' hidden'}>${head}${q.rows.map(r => {
      const cells = r.k === 'rolls' ? `<td colspan="${order.length}">${sum(g.rolls)}</td>` : order.map(i => { const v = r.f ? r.f(i) : val(V, last, i, r.k); return `<td class="${v || (v === 0 && PCT.includes(r.k)) ? '' : 'zero'}">${fmt(r.k, v)}</td>`; }).join('');
      return `<tr class="${r.cls || ''}" data-k="${r.k}" tabindex="0"><td>${r.l}${c.o.onStar && isM(r.k) ? starHTML(c, r.k) : ''}</td>${cells}</tr>`;
    }).join('')}</table>`).join('');
  }

  // starred rows are the ones the small live chart cycles through (js/app.js liveStar)
  const starHTML = (c, k) => { const on = (c.o.favs || []).includes(k); return `<button type="button" class="st-star" data-star="${k}" aria-pressed="${on}" aria-label="Favorite ${esc(label(k))}">${on ? '★' : '☆'}</button>`; };

  // fills the sheet and wires it: groups, rows (tap, or Enter), the graph's hover / tap
  function mount(sh, g, seat, colorOf, o) {
    const el = sh.querySelector('.st-full'); cur = null; if (!el) return;
    cur = Object.assign(context(g, seat, colorOf, Object.assign({}, o)), { el, at: -1 });
    const c = cur;
    el.addEventListener('click', e => {
      const s = e.target.closest('[data-star]');
      if (s) { c.o.favs = c.o.onStar(s.dataset.star); el.querySelectorAll('[data-star]').forEach(q => { const on = c.o.favs.includes(q.dataset.star); q.textContent = on ? '★' : '☆'; q.setAttribute('aria-pressed', on); }); return; }
      const b = e.target.closest('.st-groups [data-grp]'), r = e.target.closest('.st-tab tr[data-k]');
      if (b) { grp = b.dataset.grp; c.at = -1; draw(c); el.querySelector('.st-side').scrollTop = 0; } else if (r) choose(c, r.dataset.k);
    });
    el.addEventListener('keydown', e => { if (e.target.closest('[data-star]')) return; const r = e.target.closest('.st-tab tr[data-k]'); if (r && (e.key === 'Enter' || e.key === ' ')) { e.preventDefault(); choose(c, r.dataset.k); } });
    draw(c);
  }
  function choose(c, k) { picks[grp] = k; c.at = -1; draw(c); if (isM(k) && c.o.onPick) c.o.onPick(k); }
  /** The game went on while the sheet is open: same place, new numbers. */
  function refresh(g, seat) {
    const c = cur, key = JSON.stringify([g.phase, g.stats, nowRow(g), g.stats && g.rec && recNow(g), (g.hist || []).length, g.rolls, g.x, seat]); if (!c || !c.el.isConnected || c.el.closest('[hidden]') || c.key === key) return;
    c.key = key;
    const focus = document.activeElement && c.el.contains(document.activeElement) && document.activeElement.dataset.k;
    Object.assign(c, context(g, seat, c.colorOf, c.o)); if (!c.V) return;
    c.el.querySelector('.st-tabs').innerHTML = tablesHTML(c); draw(c);
    if (focus) { const r = c.el.querySelector(`.st-tab:not([hidden]) tr[data-k="${focus}"]`); if (r) r.focus({ preventScroll: true }); }
  }

  function draw(c) {
    const { el, g, V, order } = c, q = s => el.querySelector(s), r = rowNow(c), box = q('.st-plot'), early = V.noGraph;
    el.dataset.grp = grp; el.dataset.k = r.k;
    el.querySelectorAll('.st-groups button').forEach(b => b.setAttribute('aria-pressed', b.dataset.grp === grp));
    el.querySelectorAll('.st-tab').forEach(t => { t.hidden = t.dataset.of !== grp; });
    el.querySelectorAll('.st-tab tr[data-k]').forEach(t => { if (t.dataset.k === r.k) t.setAttribute('aria-current', 'true'); else t.removeAttribute('aria-current'); });
    q('.st-name').innerHTML = r.l; q('.st-tipline').textContent = plain(r.tip);
    q('.st-note').textContent = !early && ADDS.includes(r.k) && V.hist[0][0] !== -1 ? `since turn ${turnNo(V, g.hist.length, 0)}` : r.f || r.k === 'rolls' ?(g.phase === 'over' ? 'whole game' : 'so far') : 'turn by turn';
    q('.st-legend').innerHTML = r.k === 'rolls' ? lastRolls(c) : r.f ? '' : order.map(p => `<span>${dot(c, p)}${esc(g.players[p].name)}</span>`).join('');
    if (r.k === 'rolls') box.innerHTML = c.o.chart(g);
    else if (r.f) box.innerHTML = barsHTML(c, r);
    else if (early) box.innerHTML = `<div class="small muted">${g.phase === 'over' ? 'No graph: this game is from before turns were kept.' : g.turns > 0 ? 'No graph yet: this game is from before turns were kept. It starts next turn.' : 'Graphs start once setup is done.'}</div>`;
    else lines(c, box, r);
  }
  const plain = s => { const t = document.createElement('i'); t.innerHTML = s; return t.textContent; };

  // one bar per player, for a count that is only known as it stands now
  function barsHTML(c, r) {
    const v = c.order.map(r.f), max = Math.max(1, ...v.map(x => x || 0));
    return `<div class="st-bars">${c.order.map((p, j) => `<div class="st-bar"><span>${esc(c.g.players[p].name)}</span><div><i style="width:${(v[j] || 0) / max * 100}%;background:${c.colorOf(p)}"></i></div><b>${fmt(r.k, v[j])}</b></div>`).join('')}</div>`;
  }
  // the last 20 rolls, the newest at the right, each over its player's colour
  function rollList(g) {
    const L = (g.hist || []).filter(h => h[1] > 0).map(h => [h[0], h[1]]); if (g.phase !== 'over' && g.dice) L.push([g.turn, g.dice[0] + g.dice[1]]);
    return { all: L, exact: L.length === sum(g.rolls) }; // a row keeps one roll: not exact where a turn can have two
  }
  function lastRolls(c) {
    const R = rollList(c.g), L = R.all.slice(-20); if (!L.length) return '';
    return `<span class="st-rl">${R.exact ? `Last ${L.length} rolls` : `Last roll of the last ${L.length} turns`}, newest at the right</span><div class="st-rolls">${L.map(([p, n]) => `<b class="${n === 7 ? 'sev' : ''}" style="--pc:${c.g.players[p] ? c.colorOf(p) : 'transparent'}">${n}</b>`).join('')}</div>`;
  }

  // what the turn's player did in row i (from the change since the row before)
  function didText(g, i, city) {
    const p = g.hist[i][0]; if (p < 0 || i < 1) return '';
    const d = k => val(g, i, p, k) - val(g, i - 1, p, k), out = [];
    const n = (x, one, many) => (x === 1 ? one : x + ' ' + many);
    if (d('got') > 0) out.push('collected ' + d('got'));
    if (d('town') > 0) out.push('built ' + n(d('town'), 'a town', 'towns'));
    if (d('city') > 0) out.push('built ' + n(d('city'), 'a ' + city[0], city[1]));
    if (d('road') > 0) out.push(n(d('road'), 'a road', 'roads'));
    if (d('buy') > 0) out.push('bought ' + n(d('buy'), 'a card', 'cards'));
    if (d('kn') > 0) out.push('played a knight');
    if (d('blk') > 0) out.push(d('blk') + ' blocked');
    if (d('stolen') > 0) out.push('lost ' + d('stolen') + ' to theft');
    return out.join(', ');
  }

  // the line graph of the picked measure at the box's real width, with hover / tap
  function lines(c, box, r) {
    const { seat, colorOf, order: who } = c, g = c.V, k = r.k, H = g.hist, N = H.length, done = c.g.hist.length;
    const W = Math.max(260, box.clientWidth || 340), Hh = Math.max(120, box.clientHeight || 170);
    const L = PCT.includes(k) ? 36 : 30, R = 10, T = 10, B = 24, pw = W - L - R, ph = Hh - T - B;
    let max = TENTH.includes(k) ? 0.5 : 1, min = 0; for (let i = 0; i < N; i++) for (const p of who) { const v = val(g, i, p, k); max = Math.max(max, v); min = Math.min(min, v); }
    const step = (TENTH.includes(k) ? [0.1, 0.2, 0.5] : []).concat([1, 2, 5, 10, 20, 25, 50, 100, 200, 500]).find(s => (max - min) / s <= 5) || 1000, top = Math.ceil(max / step - 1e-9), bot = Math.floor(min / step + 1e-9);
    const x = i => L + (N > 1 ? i / (N - 1) : 0.5) * pw, y = v => T + ph - (v / step - bot) / (top - bot) * ph;
    let grid = '';
    for (let s = bot; s <= top; s++) grid += `<line x1="${L}" x2="${W - R}" y1="${y(s * step)}" y2="${y(s * step)}" class="st-grid"/><text x="${L - 5}" y="${y(s * step) + 3.5}" class="st-ax" text-anchor="end">${+(s * step).toFixed(1)}${PCT.includes(k) ? '%' : ''}</text>`;
    const xs = [1, 2, 5, 10, 20, 25, 50, 100, 200].find(s => (N - 1) / s <= Math.floor(pw / 46)) || 500, no = i => turnNo(g, done, i);
    for (let i = 0; i < N; i += xs) grid += `<text x="${x(i)}" y="${Hh - 7}" class="st-ax" text-anchor="middle">${no(i) === 0 ? 'Start' : no(i)}</text>`;
    // the viewer's line last so it sits on top
    const order = who.filter(p => p !== seat).concat(who.includes(seat) ? [seat] : []);
    // (a percentage has no value in the first turns: the line starts with the first one)
    const pl = order.map(p => `<polyline class="st-line" fill="none" stroke="${colorOf(p)}" points="${H.map((_, i) => [i, val(g, i, p, k)]).filter(q => q[1] != null).map(([i, v]) => x(i).toFixed(1) + ',' + y(v).toFixed(1)).join(' ')}"/>`).join('');
    box.innerHTML = `<svg class="st-svg" width="${W}" height="${Hh}" viewBox="0 0 ${W} ${Hh}" role="img" aria-label="${esc(plain(r.l))} by turn">${grid}${pl}<g class="st-hov"></g><rect class="st-hit" x="${L - 8}" y="0" width="${pw + 16}" height="${Hh}" fill="transparent"/></svg><div class="st-tip" hidden></div>`;
    const svg = box.querySelector('svg'), hov = svg.querySelector('.st-hov'), tip = box.querySelector('.st-tip');
    const show = i => {
      c.at = i; const tp = H[i][0], roll = H[i][1], open = H.now && i === N - 1;
      hov.innerHTML = `<line x1="${x(i)}" x2="${x(i)}" y1="${T}" y2="${T + ph}" class="st-cross"/>` + order.filter(p => val(g, i, p, k) != null).map(p => `<circle cx="${x(i)}" cy="${y(val(g, i, p, k))}" r="4.5" fill="${colorOf(p)}" class="st-dot"/>`).join('');
      const rows = who.map(p => ({ p, v: val(g, i, p, k), d: i && val(g, i - 1, p, k) != null ? +(val(g, i, p, k) - val(g, i - 1, p, k)).toFixed(TENTH.includes(k) ? 1 : 0) : 0 })).sort((a, b) => b.v - a.v);
      const did = didText(g, i, c.o.city || ['city', 'cities']);
      const head = no(i) === 0 ? 'After setup' : `Turn ${no(i)}${open ? ', now' : ''}${tp >= 0 ? ` · ${esc(g.players[tp].name)}${roll ? ' rolled ' + roll : ''}` : ''}`;
      tip.innerHTML = `<div class="st-th">${head}</div>${did ? `<div class="st-did">${esc(did)}</div>` : ''}${rows.map(q => `<div class="st-tr">${dot(c, q.p)}<span>${esc(g.players[q.p].name)}</span><b>${fmt(k, q.v)}</b><em>${q.d ? (q.d > 0 ? '+' : '') + q.d : ''}</em></div>`).join('')}`;
      tip.hidden = false;
      const tw = tip.offsetWidth, bw = box.clientWidth;
      let left = x(i) + 12; if (left + tw > bw) left = x(i) - 12 - tw; if (left < 0) left = Math.max(0, Math.min(bw - tw, x(i) - tw / 2));
      tip.style.left = left + 'px';
    };
    const at = ev => show(Math.max(0, Math.min(N - 1, Math.round((ev.clientX - svg.getBoundingClientRect().left - L) / pw * (N - 1)))));
    const hit = svg.querySelector('.st-hit');
    hit.addEventListener('pointermove', at); hit.addEventListener('pointerdown', at);
    hit.addEventListener('pointerleave', e => { if (e.pointerType === 'mouse') { c.at = -1; tip.hidden = true; hov.innerHTML = ''; } });
    if (c.at >= 0 && c.at < N) show(c.at); // the game went on under an open tip
  }

  // ------------------------------------------------------------ the small live chart
  // Live mini chart in the top bar (Tim 2026-12-17: "show one of the graphs in the top left cornor in small and
  // have it constantly be live while you play"). Same public numbers as the sheet, with the "now" point.
  // Its window (Tim 2026-12-31: "I think the X axis should only show maybe the last 20 rolls?"): the last
  // MINI turns and where they started from; the Y axis fits those turns only. The Stats sheet keeps the whole game.
  const MINI = 20;
  // Everything the mini chart shows, as numbers: rows = the window, lo/hi = its Y range, order = players greatest to
  // least by the last FINISHED turn, so nobody changes place in the middle of a turn (the values themselves are live).
  function miniData(g, k) {
    const all = liveRows(g), done = g.hist.length - 1, gg = Object.assign({}, g, { hist: all }), N = all.length, first = Math.max(0, N - 1 - MINI);
    const who = real(g), at = [];
    for (let i = first; i < N; i++) at.push(g.players.map((_, p) => val(gg, i, p, k)));
    const seen = [].concat(...at.map(r => who.map(p => r[p])));
    let lo = Math.min(...seen), hi = Math.max(...seen);
    if (lo === hi) { hi += 1; if (lo) lo -= 1; } // all the same: a flat line in the middle (on the floor at 0)
    const rank = who.map(p => [p, val(gg, done, p, k)]).sort((a, b) => b[1] - a[1] || a[0] - b[0]).map(o => o[0]);
    return { at, lo, hi, order: rank, now: at[at.length - 1], cut: first > 0 };
  }
  // thin lines in player colours (yours on top), the lowest and highest value at the left, the measure's name in small
  // type, and beside the lines the players' latest values, greatest first (Tim 2026-12-31: "stacked virtically next to it")
  function miniHTML(g, seat, colorOf, k) {
    if (!g.hist || !g.hist.length || !isM(k)) return '';
    const D = miniData(g, k), N = D.at.length, W = 100, Hh = 60, P = 4;
    const x = i => P + (N > 1 ? i / (N - 1) : 1) * (W - 2 * P), y = v => P + (1 - (v - D.lo) / (D.hi - D.lo)) * (Hh - 2 * P);
    const lines = D.order.filter(p => p !== seat).concat(D.order.includes(seat) ? [seat] : []).map(p => `<polyline fill="none" stroke="${colorOf(p)}" stroke-width="${p === seat ? 2 : 1.5}" vector-effect="non-scaling-stroke" stroke-linejoin="round" stroke-linecap="round" points="${D.at.map((r, i) => x(i).toFixed(1) + ',' + y(r[p]).toFixed(1)).join(' ')}"/>`).join('');
    const vals = D.order.map(p => `<b${p === seat ? ' class="me"' : ''} data-p="${p}"><i style="background:${colorOf(p)}"></i>${fmt(k, D.now[p])}</b>`).join('');
    return `<span class="lc-k"${D.cut ? ` data-n=" · last ${MINI}"` : ''}>${esc(label(k))}</span><span class="lc-y"><i>${fmt(k, D.hi)}</i><i>${fmt(k, D.lo)}</i></span><svg class="lc-svg" viewBox="0 0 ${W} ${Hh}" preserveAspectRatio="none" aria-hidden="true">${lines}</svg><span class="lc-v">${vals}</span>`;
  }

  root.CatanStats = { sheetHTML, mount, refresh, MEASURES, val, values, nowRow, liveRows, rollList, miniData, miniHTML, setPick, label };
})(window);
