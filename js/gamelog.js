// Game log + challenge games (My stats, shared kit js/profile.js 2.0): what Catan writes down for each game.
// Tim 2026-12-14: "record all relevant details to each game such as number of players, starting turn, etc.",
// "similarly to how we have a variety of statistics with the catan game during the game".
// Pure: works on the local state and on the public view (online). Tested in tests/gamelog.test.js.
(function (root) {
  'use strict';
  const E = root.CatanEngine || (typeof require === 'function' ? require('./engine.js') : null);
  const sum = a => a.reduce((x, y) => x + y, 0);

  const LOG = {
    scoreName: 'Points', othersName: 'Best opponent', roundsName: 'Turns',
    note: 'No undo or advisor. Quitting is a loss.',
    x: {
      luck: { name: 'Dice luck', pct: true }, got: { name: 'Cards collected' }, blk: { name: 'Blocked by robber' }, robbed: { name: 'Times robbed' },
      town: { name: 'Towns' }, city: { name: 'Cities' }, road: { name: 'Road length' }, dev: { name: 'Dev cards' }, kn: { name: 'Knights' }, deal: { name: 'Player trades' },
    },
  };

  // Dice luck: cards the dice gave you / cards your towns would give on average. Kept in st.lk as the game goes
  // (the board changes every turn, so it can't be worked out at the end). Call after every move.
  function track(st) {
    if (!st || !st.stats) { if (st && !st.lk && st.phase === 'setup') st.lk = { n: st.logN || 0, exp: st.players.map(() => 0), got: st.players.map(() => 0), was: st.players.map(() => 0) }; if (!st || !st.stats) return; }
    const now = st.stats.map(s => sum(s.got));
    if (!st.lk) { st.lk = null; return; }   // a game saved before this existed: no luck number rather than a wrong one
    const L = st.lk;
    if (st.log.some(e => e.k === 'roll' && e.n > L.n)) {
      const V = E.geo(st);
      st.hexNum.forEach((num, h) => {
        if (!num || h === st.robber) return;
        for (const v of V.hexVerts[h]) if (st.vOwner[v] >= 0) L.exp[st.vOwner[v]] += st.vLevel[v] * E.pips(num) / 36;
      });
      now.forEach((g, p) => { L.got[p] += g - L.was[p]; });
    }
    L.n = st.logN || 0; L.was = now;
  }

  const TRADE = { none: 'No trades', ask: 'Ask or offer', open: 'Open table' }; // the house rule "Trading"; Standard is not written down
  const ruleName = R => [R.vp && R.vp !== 10 ? `To ${R.vp}` : '', R.board === 'beginner' && !R.big ? 'Beginner board' : '', R.balanced ? 'Balanced' : '', R.spread ? 'Spread' : '', R.friendly ? 'Friendly robber' : '', TRADE[R.trade] || ''].filter(Boolean).join(', ') || 'Standard';

  // The expansions in a game record (its `variant`). Records keep the first names, so games from before and after
  // 2026-12-30 stay one kind of game in My stats and nothing saved is rewritten; shownRules() gives the text to show.
  const STORED = { sea: 'Islands', ck: 'Cities and Knights', tb: 'Variants', ep: 'Explorers' };
  /** "Islands + Cities and Knights, To 14" -> "Seafarers + Cities & Knights, To 14". names = js/x/list.js; other text comes back as it is. */
  function shownRules(v, names) {
    const cut = v.indexOf(', '), head = cut < 0 ? v : v.slice(0, cut);
    const keys = head.split(' + ').map(q => Object.keys(STORED).find(k => STORED[k] === q && names[k]));
    return keys.every(Boolean) ? keys.map(k => names[k].name).join(' + ') + v.slice(head.length) : v;
  }

  /** The words of a game's row in My stats: "Expert" becomes "Master" if its build tag (x.build) says the look-ahead played.
      The record keeps level 'expert'. With several Expert seats at a mixed table it can't tell which one it was: left as it is. */
  function shownFoe(q, text) {
    if (!q || !/^expert@[^/]*-ahead(\/|$)/.test((q.x && q.x.build) || '')) return text;
    return q.l === 'expert' || (!q.l && (q.o || []).filter(l => l === 'expert').length === 1) ? text.replace(/\bExpert\b/, 'Master') : text;
  }

  /** What is known at the start: players, your place in the turn order, the computers' levels, the rules. */
  function start(g, seat) {
    const cpu = g.players.filter((P, i) => i !== seat && P.kind === 'cpu').map(P => P.level);
    const same = cpu.length === g.players.length - 1 && cpu.every(l => l === cpu[0]);
    return { players: g.players.length, seat: g.order ? g.order.indexOf(seat) + 1 : null, variant: ruleName(g.rules || {}),
      level: same ? cpu[0] : null, opp: same || !cpu.length ? null : g.players.filter((P, i) => i !== seat).map(P => (P.kind === 'cpu' ? P.level : 'person')) };
  }
  /** The finished game (phase "over"), for Profile.recordResult({ log }). */
  function details(g, seat, lk) {
    const pts = g.players.map((P, i) => E.publicVP(g, i) + (P.vpCards || 0)), s = g.stats && g.stats[seat];
    const cnt = l => g.vLevel.filter((v, i) => v === l && g.vOwner[i] === seat).length;
    const x = { town: cnt(1), city: cnt(2), road: (g.roadLen || [])[seat] || 0, kn: g.players[seat].knights || 0 };
    if (s) Object.assign(x, { got: sum(s.got), blk: sum(s.blk), robbed: s.robbed, dev: s.buy, deal: s.deal });
    if (lk && lk.exp[seat] > 3) x.luck = lk.got[seat] / lk.exp[seat];
    return Object.assign(start(g, seat), { score: pts[seat], others: pts.filter((v, i) => i !== seat).sort((a, b) => b - a), rounds: g.turns, x });
  }

  const LEVELS = [{ id: 'easy', name: 'Easy', rating: 1000 }, { id: 'medium', name: 'Medium', rating: 1200 }, { id: 'hard', name: 'Hard', rating: 1400 }, { id: 'expert', name: 'Expert', rating: 1600 }];
  const api = { LOG, LEVELS, track, start, details, ruleName, TRADE, STORED, shownRules, shownFoe };
  if (typeof module !== 'undefined' && module.exports) module.exports = api; else root.CatanLog = api;
})(typeof window !== 'undefined' ? window : globalThis);
