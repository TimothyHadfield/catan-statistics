// Benchmark series (Tim 2026-12-15: "build something in the catan site that is just a "benchmark ___ AI" ... saves my
// progress ... so that we can analyze the game and see how well I performed"; "after we train AI's we can benchmark
// them again and see how it changes"; "don't make optional games ... If they want to continue, they can do another
// full benchmark themselves").
// Pure: the page passes its storage ({get, set, del}) in. Tested in tests/bench.test.js.
//   catan.bench.<level>            { v, level, series: [{ n, games: [game] }] }   series n plays deals (n-1)*10+1 .. n*10
//   catan.bench.<level>.game       the game going on: { deal, level, build, st, actions }
//   catan.bench.<level>.r<deal>    its replay once over: { deal, level, build, actions, result } (engine rebuilds it)
//   catan.bench.active             level whose game was on screen (a reload goes back to it)
//   catan.bench.pick               level picked in the Benchmark section (js/app.js)
// <level> = easy | medium | hard | expert-<version> (catan.bench.expert-v3.2) | master-<version>: Hard's keys are the first ones, unchanged.
// A series is exactly 10 games. A new one starts only when the last is finished (no restarting to drop a bad run).
// Quitting a game counts as a loss and uses up its deal.
(function (root) {
  'use strict';
  const node = typeof module !== 'undefined' && module.exports;
  const D = node ? require('./bench-deals.js') : root.CatanBenchDeals;
  const N = D.SERIES;
  // Levels (Tim 2026-12-16: "allow me to choose which AI difficulty to benchmark ... differentiate which Expert
  // version"). A level id is easy / medium / hard, or expert-<version> (expert-v3.2): an Expert series is kept under
  // the version it was played against, so it never mixes with a newer one. 'hard' keeps its first keys and format.
  const LEVELS = { easy: 'Easy', medium: 'Medium', hard: 'Hard', expert: 'Expert' };
  const XRE = /^expert-(v\d+(?:\.\d+)*)$/;
  /** Expert's version in a level id ('expert-v3.2' -> 'v3.2'), else null. */
  const version = id => { const m = XRE.exec(id || ''); return m ? m[1] : null; };
  // Master (js/own/look-*.js, the look-ahead; docs/master-plan.md): master-<version>, a series for each version like Expert's. Its computers
  // are Expert seats marked ahead: 1, and always play out WORLDS made-up tables a look: by the clock a slower computer would be a weaker Master.
  const MRE = /^master-(v\d+(?:\.\d+)*)$/, WORLDS = 16;
  /** Master's version in a level id ('master-v5.1' -> 'v5.1'), else null. */
  const master = id => { const m = MRE.exec(id || ''); return m ? m[1] : null; };
  /** Its level id and build tag, from the tag of a game against it (js/own/look-client.js MASTER.tag 'expert@v5.1-ahead/s30m'). */
  const masterId = tag => 'master-' + /^expert@(v\d+(?:\.\d+)*)-ahead(\/|$)/.exec(tag)[1], masterTag = tag => tag + '/w' + WORLDS;
  /** The computers' level in the game ('expert-v3.2' -> 'expert'). */
  const cpuLevel = id => (version(id) || master(id) ? 'expert' : id);
  const expertId = ver => 'expert-' + ver;
  const valid = id => !!version(id) || !!master(id) || (id !== 'expert' && Object.prototype.hasOwnProperty.call(LEVELS, id));
  /** What the page shows: 'Hard', 'Expert v3.2', 'Master'. */
  const label = id => (master(id) ? 'Master' : version(id) ? 'Expert ' + version(id) : LEVELS[id] || id);
  /** The yardstick file a level's data lives in (tools/bench-baseline.js writes it). */
  const dataFile = id => (id === 'hard' ? 'js/bench-data.js' : 'js/bench-data-' + id + '.js');
  /** Expert level ids that have a series in storage, from its key names (oldest version first). */
  const expertIds = keys => idsOf(keys, version), masterIds = keys => idsOf(keys, master); // masterIds: the same for Master
  function idsOf(keys, ver) {
    const out = [];
    (keys || []).forEach(k => { const id = k.startsWith('catan.bench.') ? k.slice(12) : ''; if (ver(id) && !out.includes(id)) out.push(id); });
    const num = id => ver(id).slice(1).split('.').map(Number);
    return out.sort((a, b) => { const x = num(a), y = num(b); for (let i = 0; i < Math.max(x.length, y.length); i++) { const d = (x[i] || 0) - (y[i] || 0); if (d) return d; } return 0; });
  }
  // Older Experts kept for the benchmark (Tim 2026-12-20: a series started against one version is finished against
  // it). Each one = today's js/expert.js code + its own net weights, js/nets/expert-net-w-<ver>.js (loaded by the
  // worker only when that version's game is played) + the knobs that make today's code play exactly like it
  // (v3.2 had no trading brain: 'notrade'). tests/expert-versions.test.js checks each one move for move against
  // moves recorded from its own shipped code. Every new Expert ship adds the version it replaces here.
  // v5.0 is another computer (our own network, js/own/): it needs no switches and is always on the site beside v4.2.
  const KEPT = { 'v3.2': ['v3', 'notrade'], 'v3.4': ['v3'], 'v3.5': ['v3'], 'v3.6': ['v3'], 'v3.7': ['v3'], 'v3.8': ['v3'], 'v3.9': ['v3'], 'v3.10': ['v3'], 'v3.11': ['v3'], 'v3.12': ['v3'], 'v3.13': ['v3'], 'v3.14': ['v3'], 'v3.15': ['v3'], 'v4.0': [], 'v4.1': [], 'v4.2': [] };
  const kept = ver => Object.prototype.hasOwnProperty.call(KEPT, ver || '');
  /** An Expert series can be played against the version on the site or a kept older one. */
  const playable = (id, expertNow) => !master(id) && (!version(id) || version(id) === expertNow || kept(version(id))); // Master: the page knows (only its own version, on a fast enough computer)
  /** The knobs an Expert benchmark level's computers play with ({ ver, exp }: which version, its switches), else null. */
  const expertKnobs = id => { const v = version(id); if (!v) return null; const k = { ver: v }; if (kept(v) && KEPT[v].length) k.exp = KEPT[v].slice(); return k; };
  const key = level => 'catan.bench.' + level;
  const gameKey = level => key(level) + '.game';
  const replayKey = (level, deal) => key(level) + '.r' + deal;

  function load(store, level) {
    const s = store.get(key(level), null);
    return s && Array.isArray(s.series) ? s : { v: 1, level, series: [] };
  }
  const save = (store, S) => store.set(key(S.level), S);
  /** The series still being played (fewer than 10 games), or null. */
  const open = S => { const s = S.series[S.series.length - 1]; return s && s.games.length < N ? s : null; };
  /** The deal the next game uses, or null when a new series must be started first. */
  function nextDeal(S) { const s = open(S); return s ? (s.n - 1) * N + s.games.length + 1 : null; }
  /** Start the next full series of 10. Refused while one is unfinished. */
  function startSeries(store, level) {
    const S = load(store, level);
    if (open(S)) return S;
    S.series.push({ n: S.series.length + 1, games: [] });
    save(store, S); return S;
  }

  // ---- one game ----
  // 4 players, you in seat 0 (Red) + 3 computers of `level`; standard random board, 10 points, no house rules.
  // first = the seat that starts, so seat 0 is pos-th in the turn order. Weighted / Advisor are not allowed.
  function setup(deal, level) {
    const d = typeof deal === 'number' ? D.deal(deal) : deal, n = 4;
    const first = (n - (d.pos - 1)) % n;
    const lv = cpuLevel(level);
    const seats = [{ name: 'You', kind: 'human', level: 'medium' }].concat(['Blue', 'White', 'Orange'].map(name => ({ name, kind: 'cpu', level: lv })));
    const rules = { board: 'random', vp: 10, friendly: false, balanced: false, spread: false, assists: { weighted: false, advisor: false }, first, diceSeed: d.dice };
    return { seats, rules, seed: d.seed };
  }
  function newGame(E, deal, level) {
    const s = setup(deal, level), st = E.newGame(s.seats, s.rules, s.seed);
    if (master(level)) st.players.forEach(P => { if (P.kind === 'cpu') P.ahead = 1; });
    return st;
  }
  /** Rebuild a game from its deal and every move: { deal, level, actions: [[seat, action], ...] } */
  function replay(E, rec) {
    let st = newGame(E, rec.deal, rec.level);
    for (const [p, a] of rec.actions) st = E.apply(st, p, a);
    return st;
  }
  /** Place at the end: the winner is 1st, the rest by points (ties share the better place). */
  function place(E, st, seat) {
    const vp = i => E.vp(st, i), me = vp(seat);
    if (st.winner === seat) return 1;
    return 1 + st.players.filter((_, i) => i !== seat && (i === st.winner || vp(i) > me)).length;
  }

  /** Writes the finished (or quit) game into its series and keeps its replay. det = gamelog details (x stats). */
  function finish(store, level, o) {
    const S = load(store, level), s = open(S);
    if (!s || nextDeal(S) !== o.deal) return null; // already written, or not this series' next deal
    const quit = !!o.quit;
    const g = { deal: o.deal, build: o.build, won: !quit && o.st.winner === 0, place: quit ? 4 : place(o.E, o.st, 0), vp: o.E.vp(o.st, 0), t: o.t || 0 };
    if (o.fell) g.fell = o.fell; // Master's moves that its plain Expert had to play (a worker that failed)
    if (quit) g.quit = 1;
    else if (o.det) { g.x = o.det.x || {}; g.turns = o.det.rounds; }
    s.games.push(g); save(store, S);
    store.set(replayKey(level, o.deal), { deal: o.deal, level, build: o.build, actions: o.actions || [], result: { won: g.won, place: g.place, vp: g.vp, quit } });
    store.del(gameKey(level));
    return g;
  }

  // ---- how it went: you vs Hard in your seat (js/bench-data.js) ----
  const STATS = [['got', 'Cards collected'], ['town', 'Towns'], ['city', 'Cities'], ['road', 'Road length'], ['dev', 'Dev cards'], ['kn', 'Knights'], ['deal', 'Trades'], ['robbed', 'Times robbed']];
  /** One series against the yardstick. final only at 10/10 (Tim: no stopping when it looks good). */
  function summary(series, data) {
    const games = series ? series.games : [], deals = (data && data.deals) || {};
    const out = { played: games.length, of: N, final: games.length === N, wins: 0, exp: 0, vp: 0, expVp: 0, place: 0, expPlace: 0, missing: 0, stats: [] };
    const sums = {}, hs = {}, cnt = {}, hn = {};
    games.forEach(g => {
      out.wins += g.won ? 1 : 0; out.vp += g.vp; out.place += g.place;
      const y = deals[g.deal];
      if (g.x) STATS.forEach(([k]) => { if (typeof g.x[k] === 'number') { sums[k] = (sums[k] || 0) + g.x[k]; cnt[k] = (cnt[k] || 0) + 1; } });
      if (!y) { out.missing++; return; }
      out.exp += y.win; out.expVp += y.vp; out.expPlace += y.place;
      // the yardstick's stats on the same deals as your games that have stats (quit games have none)
      if (g.x) STATS.forEach(([k]) => { if (typeof g.x[k] === 'number' && y.x && typeof y.x[k] === 'number') { hs[k] = (hs[k] || 0) + y.x[k]; hn[k] = (hn[k] || 0) + 1; } });
    });
    const n = games.length, m = n - out.missing;
    out.vp = n ? out.vp / n : 0; out.place = n ? out.place / n : 0;
    out.expVp = m ? out.expVp / m : 0; out.expPlace = m ? out.expPlace / m : 0;
    // hard = null until the yardstick exists for those deals (js/bench-data.js may come later: then it fills in)
    out.stats = STATS.filter(([k]) => cnt[k]).map(([k, name]) => ({ k, name, you: sums[k] / cnt[k], hard: hn[k] ? hs[k] / hn[k] : null }));
    return out;
  }

  const api = { N, LEVELS, WORLDS, version, master, masterId, masterTag, masterIds, cpuLevel, expertId, valid, label, dataFile, expertIds, playable, KEPT, kept, expertKnobs, key, gameKey, replayKey, load, save, open, nextDeal, startSeries, setup, newGame, replay, place, finish, summary, STATS, deal: D.deal };
  if (node) module.exports = api; else root.CatanBench = api;
})(typeof window !== 'undefined' ? window : globalThis);
