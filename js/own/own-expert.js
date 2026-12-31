// Catan Expert v5.2: our own trained network (js/own/own-encode.js, own-net.js, own-player.js) as the site's Expert.
// It plays only the games it was trained on (covers); every other game, and any move it can't give, is Expert v4.2's
// (js/expert.js). The page uses covers, tag and observe; js/expert-worker.js uses player + the weights
// (js/nets/expert-net-w-<name>.js, made by tools/own-weights.js, loaded the first time it has to play).
// Versions: v5.0 made no offers once somebody else had 8 points; v5.1 (2026-12-30) is the same network and does. v5.2 (2026-12-31) = v5.1
// with a network that also learned what the look-ahead chooses (docs/own-deep-plan.md, net A). The older ones stay playable for a
// benchmark series that was started against them (tests/own-versions-fixture.json: their moves, from the code they shipped with).
(function (root) {
  'use strict';
  const node = typeof module !== 'undefined' && module.exports;
  const N = node ? require('./own-encode.js') : root.CatanOwnEncode;
  const VERSION = 'v5.2', KEEP = 14, NETS = { 'v5.0': 'v5.0', 'v5.1': 'v5.0', 'v5.2': 'v5.2' }; // NETS = the name of each version's weights file
  const LIMITS = { 'v5.0': [2, 8], 'v5.1': [2, 99], 'v5.2': [2, 99] }, VERSIONS = Object.keys(LIMITS); // offers a turn; none when somebody else has so many points

  const PLAYERS = [3, 4]; // trained at 4; at 3 it was measured against v4.2 (docs/ai-strength.md)
  /**
   * Trained on: base game, 10 points, Standard trading, and nothing its input can't show (the friendly robber). An Open table
   * with 4 players it never learned, but it was measured there. 13 points and No trades missed their bar against Hard: v4.2's.
   */
  function covers(st) {
    const R = (st && st.rules) || {}, n = st && st.players.length;
    return !!st && PLAYERS.includes(n) && st.players.every(P => P.kind !== 'none') && !st.x && !R.x && !R.big && R.vp === 10 && !R.friendly && (!R.trade || (R.trade === 'open' && n === 4));
  }

  // ---- a seat's notes (own-encode.js follow), one entry per game and seat in the page's Map: { cur, past }.
  // The log only keeps its last lines, so the page follows it after every move. past = the notes before the last few
  // moves: "back" takes a move off the log, and the notes go back with it.
  const keyOf = (key, seat) => 'own:' + (key || 'game') + ':' + seat, copy = o => JSON.parse(JSON.stringify(o));
  const logAt = st => st.logN || (st.log.length ? st.log[st.log.length - 1].n : 0);
  function observe(st, seat, ctx) {
    const k = keyOf(ctx.key, seat), at = logAt(st); let m = ctx.memory.get(k);
    if (!m) { const s = ctx.saved && ctx.saved[seat]; ctx.memory.set(k, m = { cur: s && s.est && s.est.length === st.n ? copy(s) : N.freshNotes(st.n), past: [] }); }
    if (m.cur.seen > at) { let b = null; while (m.past.length && (!b || b.seen > at)) b = JSON.parse(m.past.pop()); m.cur = b && b.seen <= at ? b : N.freshNotes(st.n); }
    if (m.cur.seen < at) { m.past.push(JSON.stringify(m.cur)); if (m.past.length > KEEP) m.past.shift(); N.follow(st, seat, m.cur); m.cur.seen = at; }
    if (ctx.pub) { const all = m.cur.pub || (m.cur.pub = Array.from({ length: st.n }, () => N.freshNotes(st.n))); for (let q = 0; q < st.n; q++) if (q !== seat) N.followAs(st, seat, q, all[q]); } // the look-ahead: what this seat knows of the others' notes
    return m.cur;
  }
  /** The notes as they came back with a move (what it offered this turn), unless the table has moved on since. */
  function keep(memory, key, seat, notes) { const m = memory.get(keyOf(key, seat)); if (m && notes && notes.seen >= m.cur.seen) m.cur = notes; }

  // ---- the weights file (16-bit numbers as text) -> the flat 32-bit file js/own/own-net.js reads
  function half(h) { const s = h & 0x8000 ? -1 : 1, e = (h >> 10) & 31, f = h & 1023; return e === 0 ? s * f * Math.pow(2, -24) : e === 31 ? (f ? NaN : s * Infinity) : s * (1 + f / 1024) * Math.pow(2, e - 15); }
  function buffer(W) {
    const bin = atob(W.f16), n = bin.length / 2, head = JSON.stringify(W.head), base = (8 + head.length + 3) & ~3, buf = new ArrayBuffer(base + n * 4), u = new Uint8Array(buf), F = new Float32Array(buf, base);
    if (n !== W.meta.numbers) throw new Error('weights file cut short');
    'OWN1'.split('').forEach((c, i) => { u[i] = c.charCodeAt(0); }); new DataView(buf).setUint32(4, head.length, true);
    for (let i = 0; i < head.length; i++) u[8 + i] = head.charCodeAt(i);
    for (let i = 0; i < n; i++) F[i] = half(bin.charCodeAt(2 * i) | (bin.charCodeAt(2 * i + 1) << 8));
    return buf;
  }
  /**
   * W = the weights of that version (NETS). choose(view, seat, notes, ver) -> { a, notes }; ver = an older version, else today's.
   * Needs own-net.js and own-player.js.
   * At an Open table the layer every computer has (js/ai.js trading) stands between: the network never learned asks, so it isn't
   * shown one. It is asked "would you take this exact offer?" for a few prices; the first yes is its answer, no yes = a pass.
   * Its own asks are made for it by the same layer.
   */
  function player(W, opts) {
    const Net = node ? require('./own-net.js') : root.CatanOwnNet, P = node ? require('./own-player.js') : root.CatanOwnPlayer;
    const net = Net.load(buffer(W), Object.assign({ simd: true }, opts)), brain = P.brain(net), ais = {}; for (const v of VERSIONS) ais[v] = P.make(brain, LIMITS[v]);
    return { net, choose(view, seat, notes, ver) {
      if (!ais[ver || VERSION]) throw new Error('no version ' + ver);
      const m = notes || N.freshNotes(view.n), memory = new Map([['own:' + seat, m]]), mine = v => ais[ver || VERSION].choose(v, seat, null, { memory });
      const a = view.rules && view.rules.trade ? (node ? require('../ai.js') : root.CatanAI).trading(view, seat, null, 'expert', mine) : mine(view);
      return { a, notes: m };
    }, /** The network asked n times about one view, for speed.html. */ ask(view, seat, n) { const m = N.freshNotes(view.n); for (let i = 0; i < n; i++) brain.ask(view, seat, { draft: m.draft }, m); } };
  }

  const api = { VERSION, VERSIONS, NETS, LIMITS, weights: ver => NETS[ver || VERSION], covers, has: ver => VERSIONS.includes(ver), tag: ver => 'expert@' + (ver || VERSION) + '/s30m', observe, keep, keyOf, buffer, player };
  if (node) module.exports = api; else root.CatanOwnExpert = api;
})(typeof window !== 'undefined' ? window : globalThis);
