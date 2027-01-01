// Benchmark review + "vs each level" (Tim 2026-12-16: "I want to review my benchmark and be able to look into each
// of the 10 games I played to see how I did and everything. Be able to show how I do against each level AI and
// what's expected if It's perfectly even").
// Pure and read-only: it never writes storage. Reads the saved formats of js/bench.js and the game log
// (js/profile.js "gamelog:catan") as they are. Tested in tests/review.test.js.
(function (root) {
  'use strict';
  const node = typeof module !== 'undefined' && module.exports;
  const B = node ? require('./bench.js') : root.CatanBench;
  const D = node ? require('./bench-deals.js') : root.CatanBenchDeals;
  const PLAYERS = 4; // a benchmark table: you + 3 computers
  const f1 = v => (Math.round(v * 10) / 10).toFixed(1);

  /** One short sentence: your wins against the yardstick (Hard in your seat), or against even when it is missing. */
  function verdict(wins, hardWins, evenWins, name) {
    const vsHard = hardWins != null, d = wins - (vsHard ? hardWins : evenWins), who = vsHard ? `${name}'s level` : 'even';
    if (Math.abs(d) < 0.05) return vsHard ? `At ${name}'s level` : 'Exactly even';
    return `${d > 0 ? 'Above' : 'Below'} ${who}: ${d > 0 ? '+' : '−'}${f1(Math.abs(d))} wins`;
  }

  /** A series against the yardstick (per deal) and against perfectly even (every player equally good). */
  function seriesReview(series, data, level) {
    const m = B.summary(series, data), deals = (data && data.deals) || {}, games = series ? series.games : [];
    const all = Object.values(deals).map(y => y.vp);
    const name = B.label(level);
    const hardOk = m.played > 0 && m.missing === 0;   // the yardstick only counts when every game has one
    const out = {
      n: series ? series.n : 0, played: m.played, of: m.of, final: m.final, wins: m.wins, place: m.place, vp: m.vp, stats: m.stats,
      hard: { wins: hardOk ? m.exp : null, place: hardOk ? m.expPlace : null, vp: hardOk ? m.expVp : null },
      even: { wins: m.played / PLAYERS, place: (PLAYERS + 1) / 2, vp: all.length ? all.reduce((a, b) => a + b, 0) / all.length : null },
      rows: games.map((g, k) => {
        const y = deals[g.deal], d = D.deal(g.deal);
        return { k: k + 1, deal: g.deal, pos: d ? d.pos : null, place: g.place, vp: g.vp, won: !!g.won, quit: !!g.quit,
          hardWin: y ? y.win : null, luck: g.x && typeof g.x.luck === 'number' ? g.x.luck : null };
      }),
    };
    out.verdict = m.played ? verdict(out.wins, out.hard.wins, out.even.wins, name) : '';
    return out;
  }

  // ---- replay: the saved moves, cut into steps (each setup placement, each turn, the win) ----
  // A step's log lines are what seat `me` saw: a steal between two others shows no card (as E.view does).
  const seen = (e, me) => { const c = Object.assign({}, e); if (c.k === 'robber' && c.p !== me && c.from !== me) c.r = c.from >= 0 ? -2 : -1; return c; };
  function steps(E, rec, me) {
    let st = B.newGame(E, rec.deal, rec.level);
    const copy = s => JSON.parse(JSON.stringify(s));
    const out = [{ st: copy(st), lines: [], label: 'Start', p: -1 }];
    let lines = [], lastN = st.logN || 0, turn = 0;
    for (const [p, a] of rec.actions || []) {
      st = E.apply(st, p, a);
      const fresh = st.log.filter(e => e.n > lastN); lastN = st.logN || lastN;
      fresh.forEach(e => lines.push(seen(e, me)));
      const end = fresh.find(e => e.k === 'end'), win = fresh.find(e => e.k === 'win'), setup = fresh.find(e => e.k === 'road' && e.setup);
      if (end || win || setup) {
        if (end) turn++;
        const who = (end || win || setup).p;
        out.push({ st: copy(st), lines, label: setup ? 'Setup' : 'Turn ' + (turn + (end ? 0 : 1)), p: who });
        lines = [];
      }
    }
    if (lines.length) out.push({ st: copy(st), lines, label: 'Turn ' + (turn + 1), p: st.turn });
    return out;
  }
  /** What seat `me` could see at that step (the end reveals everything, like the end screen). */
  const view = (CG, step, me) => { const g = CG.seatView(step.st, me); if (step.st.rec) g.rec = step.st.rec; return g; }; // the record for the Stats sheet: seatView leaves it out

  // ---- vs each level, from the game log ----
  const LV = [['easy', 'Easy'], ['medium', 'Medium'], ['hard', 'Hard'], ['expert', 'Expert'], ['mixed', 'Mixed']];
  // Expert is split by version (Tim 2026-12-16: "differentiate which Expert version"): the version comes from the
  // game's build tag (x.build "expert@v3.2/b32/..."), written for every finished Expert game. A game without one
  // (given up before the end, or older) stays under plain "Expert".
  const xver = q => { const m = q && q.x && typeof q.x.build === 'string' && /^expert@(v\d+(?:\.\d+)*(?:-ahead)?)/.exec(q.x.build); return m ? m[1] : null; };
  const vnum = v => (v.slice(1).replace('-ahead', '.1')).split('.').map(Number);
  const vcmp = (a, b) => { const x = vnum(a), y = vnum(b); for (let i = 0; i < Math.max(x.length, y.length); i++) { const d = (x[i] || 0) - (y[i] || 0); if (d) return d; } return 0; };
  /** filter: 'all' | 'challenge' (challenge + benchmark games) | 'regular'. Even = sum over games of 1 / players. */
  function vsLevels(records, filter) {
    const acc = {}; let skipped = 0;
    (records || []).forEach(q => {
      if (!q) return;
      if (filter === 'challenge' && !q.c) return;
      if (filter === 'regular' && q.c) return;
      // a win or a loss; a challenge game given up (or a game whose rule makes leaving a loss) is a loss;
      // a regular game left, a game with no winner of mine (same-screen friends) is not counted
      const won = q.r === 'w', lost = q.r === 'l' || q.r === 'd' || (q.r === 'a' && (q.c || q.b));
      if (!won && !lost) return;
      let id = LV.some(([k]) => k === q.l) ? q.l : null;
      if (!id && Array.isArray(q.o) && q.o.some(x => x !== 'person')) id = 'mixed';
      if (!id) return;                 // only people at the table: not a game against a computer
      if (!(q.n >= 2)) { skipped++; return; }   // the old list of recent games has no player count
      if (id === 'expert' && xver(q)) id = 'expert-' + xver(q);
      const a = acc[id] || (acc[id] = { games: 0, wins: 0, even: 0 });
      a.games++; if (won) a.wins++; a.even += 1 / q.n;
    });
    const row = (id, name, a) => ({ id, name, games: a.games, wins: a.wins, pct: a.wins / a.games, even: a.even, diff: a.wins - a.even });
    const vers = Object.keys(acc).filter(k => k.startsWith('expert-')).map(k => k.slice(7)).sort(vcmp);
    const order = [];
    LV.forEach(([id, name]) => { if (id === 'expert') vers.forEach(v => order.push(['expert-' + v, v.endsWith('-ahead') ? 'Master' : 'Expert ' + v])); order.push([id, name]); });
    const rows = order.filter(([id]) => acc[id]).map(([id, name]) => row(id, name, acc[id]));
    const t = rows.reduce((s, r) => ({ games: s.games + r.games, wins: s.wins + r.wins, even: s.even + r.even }), { games: 0, wins: 0, even: 0 });
    return { rows, total: t.games ? row('all', 'All', t) : null, skipped };
  }

  const api = { verdict, seriesReview, steps, view, vsLevels, LV };
  if (node) module.exports = api; else root.CatanReview = api;
})(typeof window !== 'undefined' ? window : globalThis);
