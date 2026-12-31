// Game stats sheet: a time chart (one line per player, a measure picked from a list, hover / tap a turn for
// details) and a table of counts per player. Tim 2026-12-03: "Add data on more things like total resources
// blocked by rober, times stollen, etc. As well as time charts where you can see how a variety of things and
// quantity changed/grew for each player throughout the game (and if you hover over a specific point it maybe
// shows details on it."
// Reads only the public view (g.stats, g.hist from js/engine.js); g.histVp (hidden point cards) exists only at
// game over, so mid-game "Points" are the points everyone can see.
(function (root) {
  'use strict';
  const E = root.CatanEngine;
  const esc = s => String(s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const MEASURES = [
    ['vp', 'Points'], ['got', 'Collected'], ['hand', 'Cards in hand'], ['blk', 'Blocked by robber'], ['stolen', 'Cards stolen'],
    ['disc', 'Discarded on 7s'], ['robber', 'Robber'], ['total', 'Total'],
    ['road', 'Roads'], ['town', 'Towns'], ['city', 'Cities'], ['kn', 'Knights'], ['buy', 'Dev cards bought'], ['len', 'Road length'],
  ];
  let pick = 'vp';

  // Derived (Tim 2026-12-16): "robber that is cards blocked+cards stollen+cards discarded", "total wich is
  // collected -robber". "Stolen" is the same count as the "Cards stolen" measure (robber steals + monopoly losses).
  function val(g, i, p, k) {
    if (k === 'robber') return val(g, i, p, 'blk') + val(g, i, p, 'stolen') + val(g, i, p, 'disc');
    if (k === 'total') return val(g, i, p, 'got') - val(g, i, p, 'robber');
    const H = E.HIST, row = g.hist[i];
    let v = row[2 + p * H.length + H.indexOf(k)];
    if (k === 'vp' && g.histVp && g.histVp[i]) v += g.histVp[i][p] || 0;
    return v;
  }
  // what the turn's player did in row i (from the change since the row before)
  function didText(g, i) {
    const p = g.hist[i][0]; if (p < 0 || i < 1) return '';
    const d = k => val(g, i, p, k) - val(g, i - 1, p, k), out = [];
    const n = (x, one, many) => (x === 1 ? one : x + ' ' + many);
    if (d('got') > 0) out.push('collected ' + d('got'));
    if (d('town') > 0) out.push('built ' + n(d('town'), 'a town', 'towns'));
    if (d('city') > 0) out.push('built ' + n(d('city'), 'a city', 'cities'));
    if (d('road') > 0) out.push(n(d('road'), 'a road', 'roads'));
    if (d('buy') > 0) out.push('bought ' + n(d('buy'), 'a card', 'cards'));
    if (d('kn') > 0) out.push('played a knight');
    if (d('blk') > 0) out.push(d('blk') + ' blocked');
    if (d('stolen') > 0) out.push('lost ' + d('stolen') + ' to theft');
    return out.join(', ');
  }

  function sheetHTML(g, seat, colorOf, resIcon) {
    if (!g.hist || !g.hist.length) return `<div class="stats"><div class="small muted">Charts start once setup is done.</div>${tableHTML(g, seat, colorOf, resIcon)}</div>`;
    const sel = `<select class="inp st-pick" aria-label="Measure">${MEASURES.map(([k, l]) => `<option value="${k}" ${k === pick ? 'selected' : ''}>${l}</option>`).join('')}</select>`;
    return `<div class="stats"><div class="st-chart"><div class="st-top">${sel}<span class="small muted st-note">${g.phase === 'over' ? '' : 'shown points only'}</span></div>
      <div class="st-plot"></div><div class="st-legend"></div></div>${tableHTML(g, seat, colorOf, resIcon)}</div>`;
  }

  function tableHTML(g, seat, colorOf, resIcon) {
    const S = g.stats; if (!S) return '<div class="small muted">No counts yet.</div>';
    const order = [seat, ...g.players.map((_, i) => i).filter(i => i !== seat)].filter(i => i >= 0 && g.players[i]);
    const tot = a => a.reduce((x, y) => x + y, 0);
    const robber = i => tot(S[i].blk) + S[i].robbed + S[i].monoLost + S[i].disc;
    const rows = [
      ['Collected', i => tot(S[i].got), 'b'],
      ...[0, 1, 2, 3, 4].map(r => [resIcon(r), i => S[i].got[r], 'sub']),
      ['Blocked by robber', i => tot(S[i].blk)],
      ['Robbed (cards lost)', i => S[i].robbed],
      ['Stole', i => S[i].stole],
      ['Lost to monopoly', i => S[i].monoLost],
      ['Discarded on 7s', i => S[i].disc],
      ['Robber', i => robber(i), 'b'],
      ['Total', i => tot(S[i].got) - robber(i), 'b'],
      ...(order.some(i => E.efficiency(g, i) != null) ? [['Card efficiency', i => { const e = E.efficiency(g, i); return e == null ? '–' : Math.round(e * 100) + '%'; }]] : []),
      ['Rolled 7', i => S[i].sev],
      ['Bank trades 4:1', i => S[i].bank],
      ['Harbour trades', i => S[i].port],
      ['Player trades', i => S[i].deal],
      ['Offers made', i => S[i].offer],
      ['Dev cards bought', i => S[i].buy],
      ['Knights', i => S[i].play.K],
      ['Road building', i => S[i].play.R],
      ['Year of plenty', i => S[i].play.P],
      ['Monopoly', i => S[i].play.M],
      ['Took by monopoly', i => S[i].monoGot],
      ['Road length', i => (g.roadLen || [])[i] || 0],
    ];
    const head = `<tr><th></th>${order.map(i => `<th title="${esc(g.players[i].name)}"><i class="pc" style="background:${colorOf(i)}"></i><span>${esc(g.players[i].name)}</span></th>`).join('')}</tr>`;
    const body = rows.map(([l, f, cls]) => `<tr class="${cls || ''}"><td>${l}</td>${order.map(i => { const v = f(i); return `<td class="${v ? '' : 'zero'}">${v}</td>`; }).join('')}</tr>`).join('');
    return `<table class="st-tab">${head}${body}</table>`;
  }

  // draws the chart for the picked measure at the box's real width, and wires hover / tap
  function mount(sh, g, seat, colorOf) {
    const sel = sh.querySelector('.st-pick'); if (!sel) return;
    sel.addEventListener('change', () => { pick = sel.value; draw(sh, g, seat, colorOf); });
    draw(sh, g, seat, colorOf);
  }

  function draw(sh, g, seat, colorOf) {
    const box = sh.querySelector('.st-plot'), k = pick, H = g.hist, N = H.length, n = g.players.length;
    const W = Math.max(260, box.clientWidth || 340), Hh = root.matchMedia && root.matchMedia('(min-width: 900px)').matches ? 380 : 190;
    const L = 30, R = 10, T = 10, B = 24, pw = W - L - R, ph = Hh - T - B;
    let max = 1, min = 0; for (let i = 0; i < N; i++) for (let p = 0; p < n; p++) { const v = val(g, i, p, k); max = Math.max(max, v); min = Math.min(min, v); }
    const step = [1, 2, 5, 10, 20, 25, 50, 100].find(s => (max - min) / s <= 5) || 100, top = Math.ceil(max / step) * step, bot = Math.floor(min / step) * step;
    const x = i => L + (N > 1 ? i / (N - 1) : 0.5) * pw, y = v => T + ph - (v - bot) / (top - bot) * ph;
    let grid = '';
    for (let v = bot; v <= top; v += step) grid += `<line x1="${L}" x2="${W - R}" y1="${y(v)}" y2="${y(v)}" class="st-grid"/><text x="${L - 5}" y="${y(v) + 3.5}" class="st-ax" text-anchor="end">${v}</text>`;
    const xs = [1, 2, 5, 10, 20, 25, 50, 100].find(s => (N - 1) / s <= Math.floor(pw / 46)) || 100;
    for (let i = 0; i < N; i += xs) grid += `<text x="${x(i)}" y="${Hh - 7}" class="st-ax" text-anchor="middle">${i === 0 ? 'Start' : i}</text>`;
    // the viewer's line last so it sits on top
    const order = g.players.map((_, p) => p).filter(p => p !== seat).concat(seat >= 0 && seat < n ? [seat] : []);
    const lines = order.map(p => `<polyline class="st-line" fill="none" stroke="${colorOf(p)}" points="${H.map((_, i) => x(i).toFixed(1) + ',' + y(val(g, i, p, k)).toFixed(1)).join(' ')}"/>`).join('');
    box.innerHTML = `<svg class="st-svg" width="${W}" height="${Hh}" viewBox="0 0 ${W} ${Hh}" role="img" aria-label="${esc(MEASURES.find(m => m[0] === k)[1])} by turn">${grid}${lines}<g class="st-hov"></g><rect class="st-hit" x="${L - 8}" y="0" width="${pw + 16}" height="${Hh}" fill="transparent"/></svg><div class="st-tip" hidden></div>`;
    const last = N - 1, note = sh.querySelector('.st-note'); if (note) note.hidden = k !== 'vp';
    sh.querySelector('.st-legend').innerHTML = g.players.map((P, p) => `<span><i class="pc" style="background:${colorOf(p)}"></i>${esc(P.name)} <b>${val(g, last, p, k)}</b></span>`).join('');
    const svg = box.querySelector('svg'), hov = svg.querySelector('.st-hov'), tip = box.querySelector('.st-tip');
    const show = ev => {
      const r = svg.getBoundingClientRect(), mx = ev.clientX - r.left;
      const i = Math.max(0, Math.min(N - 1, Math.round((mx - L) / pw * (N - 1))));
      const tp = H[i][0], roll = H[i][1];
      hov.innerHTML = `<line x1="${x(i)}" x2="${x(i)}" y1="${T}" y2="${T + ph}" class="st-cross"/>` + order.map(p => `<circle cx="${x(i)}" cy="${y(val(g, i, p, k))}" r="4.5" fill="${colorOf(p)}" class="st-dot"/>`).join('');
      const rows = g.players.map((P, p) => ({ p, v: val(g, i, p, k), d: i ? val(g, i, p, k) - val(g, i - 1, p, k) : 0 })).sort((a, b) => b.v - a.v);
      const did = didText(g, i);
      const head = i === 0 ? 'After setup' : `Turn ${i} · ${tp >= 0 ? esc(g.players[tp].name) : ''}${roll ? ' rolled ' + roll : ''}`;
      tip.innerHTML = `<div class="st-th">${head}</div>${did ? `<div class="st-did">${esc(did)}</div>` : ''}${rows.map(o => `<div class="st-tr"><i class="pc" style="background:${colorOf(o.p)}"></i><span>${esc(g.players[o.p].name)}</span><b>${o.v}</b><em>${o.d ? (o.d > 0 ? '+' : '') + o.d : ''}</em></div>`).join('')}`;
      tip.hidden = false;
      const tw = tip.offsetWidth, bw = box.clientWidth;
      let left = x(i) + 12; if (left + tw > bw) left = x(i) - 12 - tw; if (left < 0) left = Math.max(0, Math.min(bw - tw, x(i) - tw / 2));
      tip.style.left = left + 'px';
    };
    const hit = svg.querySelector('.st-hit');
    hit.addEventListener('pointermove', show); hit.addEventListener('pointerdown', show);
    hit.addEventListener('pointerleave', e => { if (e.pointerType === 'mouse') { tip.hidden = true; hov.innerHTML = ''; } });
  }

  // Live mini chart in the top bar (Tim 2026-12-17: "show one of the graphs in the top left cornor in small and
  // have it constantly be live while you play"). Same public numbers as the sheet; mid-game a "now" point is
  // added after the last finished turn (built like the engine's snap(), from the public view) so it moves with
  // every play, not only at the end of a turn.
  function nowRow(g) {
    const S = g.stats, H = E.HIST; if (!S || !g.hist || !g.hist.length) return null;
    const sum = a => a.reduce((x, y) => x + y, 0);
    const cnt = (p, l) => g.vLevel.reduce((a, lv, v) => a + (g.vOwner[v] === p && lv === l ? 1 : 0), 0);
    const row = [-1, 0];
    g.players.forEach((P, i) => {
      const s = S[i]; if (!s) { H.forEach(() => row.push(0)); return; }
      const m = { vp: E.publicVP(g, i), got: sum(s.got), hand: Array.isArray(P.res) ? sum(P.res) : P.res, blk: sum(s.blk), stolen: s.robbed + s.monoLost, disc: s.disc,
        road: g.eOwner.filter(o => o === i).length, town: cnt(i, 1), city: cnt(i, 2), kn: P.knights, buy: s.buy, len: (g.roadLen || [])[i] || 0 };
      H.forEach(k => row.push(m[k] || 0));
    });
    return row;
  }
  // the rows the mini chart draws: the finished turns, plus "now" while the game goes on (if anything changed)
  function liveRows(g) {
    const H = g.hist || []; if (!H.length || g.phase === 'over') return H;
    const r = nowRow(g), last = H[H.length - 1];
    return r && r.slice(2).some((v, j) => v !== last[2 + j]) ? H.concat([r]) : H;
  }
  const label = k => (MEASURES.find(m => m[0] === k) || MEASURES[0])[1];
  // The mini chart's window (Tim 2026-12-31: "I think the X axis should only show maybe the last 20 rolls?"): the last
  // MINI turns and where they started from; the Y axis fits those turns only. The Stats sheet keeps the whole game.
  const MINI = 20;
  // Everything the mini chart shows, as numbers: rows = the window, lo/hi = its Y range, order = players greatest to
  // least by the last FINISHED turn, so nobody changes place in the middle of a turn (the values themselves are live).
  function miniData(g, k) {
    const all = liveRows(g), done = g.hist.length - 1, gg = Object.assign({}, g, { hist: all }), N = all.length, first = Math.max(0, N - 1 - MINI);
    const who = g.players.map((P, p) => p).filter(p => g.players[p].kind !== 'none'), at = [];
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
    if (!g.hist || !g.hist.length || !MEASURES.some(m => m[0] === k)) return '';
    const D = miniData(g, k), N = D.at.length, W = 100, Hh = 60, P = 4;
    const x = i => P + (N > 1 ? i / (N - 1) : 1) * (W - 2 * P), y = v => P + (1 - (v - D.lo) / (D.hi - D.lo)) * (Hh - 2 * P);
    const lines = D.order.filter(p => p !== seat).concat(D.order.includes(seat) ? [seat] : []).map(p => `<polyline fill="none" stroke="${colorOf(p)}" stroke-width="${p === seat ? 2 : 1.5}" vector-effect="non-scaling-stroke" stroke-linejoin="round" stroke-linecap="round" points="${D.at.map((r, i) => x(i).toFixed(1) + ',' + y(r[p]).toFixed(1)).join(' ')}"/>`).join('');
    const vals = D.order.map(p => `<b${p === seat ? ' class="me"' : ''} data-p="${p}"><i style="background:${colorOf(p)}"></i>${D.now[p]}</b>`).join('');
    return `<span class="lc-k"${D.cut ? ` data-n=" · last ${MINI}"` : ''}>${esc(label(k))}</span><span class="lc-y"><i>${D.hi}</i><i>${D.lo}</i></span><svg class="lc-svg" viewBox="0 0 ${W} ${Hh}" preserveAspectRatio="none" aria-hidden="true">${lines}</svg><span class="lc-v">${vals}</span>`;
  }
  const setPick = k => { if (MEASURES.some(m => m[0] === k)) pick = k; };

  root.CatanStats = { sheetHTML, mount, MEASURES, val, nowRow, liveRows, miniData, miniHTML, setPick, label };
})(window);
