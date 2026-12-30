// Card counting (Tim 2026-12-30: "play with the same information a computer would see with the card countings visually in
// each player's hand (and if they'res certain mystery cards and whatnot ... just tracking where everything is that's
// confirmed (stealing complicates it) so that you have an advantage"). Pure, no page code.
//
// It reads only what one seat may see (CatanGame.seatView / the online view): the log, hand sizes, the bank, that seat's own
// hand and the cards of the steals it was in. It keeps every hand the table could be holding ("worlds"): a hidden steal
// splits each world by the kinds the victim could have lost, and whatever is seen later (a cost paid, a trade, an offer or a
// yes, the bank after a discard, Monopoly) throws out the worlds it contradicts. Confirmed = the same in every world.
// Too many worlds, or a piece of the log missing: only a lower and an upper bound per player and kind are kept. Bounds are
// wide but never wrong, so the cards in doubt turn into mystery cards, never into false confirmed ones; the worlds come back
// once few enough fit the bounds. A "no" to an offer is never used (it can be automatic: that player can't pay).
// Base game only (3-6 players). An expansion game gives null. A log entry it does not know = everything a mystery again.
(function (root) {
  'use strict';
  const node = typeof module !== 'undefined' && module.exports;
  const E = node ? require('./engine.js') : root.CatanEngine;
  const COST = E.COST;
  const LIMIT = { cap: 4000, back: 1500, nodes: 30000 }; // most worlds kept; most to go back from bounds to worlds; search steps for that
  const KEEP = 48;   // states kept for going back (the log itself holds 40 entries)
  // entries that move no cards
  const QUIET = { offer: 1, ask: 1, answer: 1, nodeal: 1, end: 1, pass: 1, longest: 1, army: 1, win: 1 };
  const isHand = a => Array.isArray(a) && a.length === 5;
  const sum = a => { let s = 0; for (let i = 0; i < a.length; i++) s += a[i]; return s; };
  const sizeOf = P => (typeof P.res === 'number' ? P.res : sum(P.res));
  const total = g => (g.rules && g.rules.big ? 24 : 19);
  // what identifies an entry, without a stolen card's kind (this seat may learn it later, or not at all)
  const sigOf = e => JSON.stringify(e.k === 'robber' ? Object.assign({}, e, { r: 0 }) : e);

  // ------------------------------------------------------------ worlds: m rows of (n + 1) * 5 counts (the last 5 = cards given back in this batch)
  const newWorlds = n => ({ n, dim: (n + 1) * 5, m: 1, A: new Uint8Array((n + 1) * 5), w: Float64Array.of(1) });
  const copyWorlds = S => ({ n: S.n, dim: S.dim, m: S.m, A: S.A.slice(0, S.m * S.dim), w: S.w.slice(0, S.m) });
  function keepIf(S, ok) { // in place
    const { A, w, dim } = S; let k = 0;
    for (let i = 0; i < S.m; i++) if (ok(i * dim)) { if (k !== i) { A.copyWithin(k * dim, i * dim, i * dim + dim); w[k] = w[i]; } k++; }
    S.m = k;
  }
  // collects worlds, equal ones joined; add() is false once there are more than `cap`
  function collector(S, cap) {
    const dim = S.dim; let room = Math.min(cap + 1, Math.max(64, S.m * 4)), A = new Uint8Array(room * dim), w = new Float64Array(room), m = 0;
    let bits = 8; while ((1 << bits) < room * 2) bits++;
    let T = new Int32Array(1 << bits);
    const hash = at => { let h = 2166136261; for (let i = 0; i < dim; i++) h = Math.imul(h ^ A[at + i], 16777619); return (h ^ (h >>> 15)) >>> 0; };
    const same = (a, b) => { for (let i = 0; i < dim; i++) if (A[a + i] !== A[b + i]) return false; return true; };
    function grow() {
      room = Math.min(cap + 1, room * 2); const B = new Uint8Array(room * dim); B.set(A); A = B; const v = new Float64Array(room); v.set(w); w = v;
      while ((1 << bits) < room * 2) bits++;
      T = new Int32Array(1 << bits); for (let i = 0; i < m; i++) { let h = hash(i * dim) & (T.length - 1); while (T[h]) h = (h + 1) & (T.length - 1); T[h] = i + 1; }
    }
    return {
      add(src, at, edit, weight) { // copy one row, change it, keep it if new
        const to = m * dim; for (let i = 0; i < dim; i++) A[to + i] = src[at + i];
        edit(A, to);
        let h = hash(to) & (T.length - 1);
        while (T[h]) { const j = T[h] - 1; if (same(j * dim, to)) { w[j] += weight; return true; } h = (h + 1) & (T.length - 1); }
        w[m] = weight; T[h] = ++m;
        if (m > cap) return false;
        if (m >= room) grow();
        return true;
      },
      done() { S.A = A; S.w = w; S.m = m; return true; },
    };
  }

  // One kind of table, two ways to hold it. Every method changes it to what is true after the event, or returns false when it
  // got too big (worlds only). `need` = this player held at least these cards.
  const Worlds = {
    need(S, q, v) { const A = S.A, o = q * 5; keepIf(S, a => { for (let r = 0; r < 5; r++) if (A[a + o + r] < v[r]) return false; return true; }); return true; },
    change(S, q, v) { // cards come or go, kinds known
      const A = S.A, o = q * 5;
      Worlds.need(S, q, v.map(x => Math.max(0, -x)));
      for (let i = 0, a = o; i < S.m; i++, a += S.dim) for (let r = 0; r < 5; r++) A[a + r] += v[r];
      return true;
    },
    steal(S, from, to) { // one card, any the victim holds; the more of a kind, the likelier
      const C = collector(S, LIMIT.cap), A = S.A, f = from * 5, t = to * 5;
      for (let i = 0; i < S.m; i++) {
        const a = i * S.dim; let n = 0; for (let r = 0; r < 5; r++) n += A[a + f + r];
        for (let r = 0; r < 5; r++) { const c = A[a + f + r]; if (c && !C.add(A, a, (B, b) => { B[b + f + r]--; B[b + t + r]++; }, S.w[i] * c / n)) return false; }
      }
      return C.done();
    },
    mono(S, p, r, c) { // everyone's cards of one kind go to p: c in all
      const C = collector(S, LIMIT.cap), A = S.A;
      for (let i = 0; i < S.m; i++) {
        const a = i * S.dim; let n = 0; for (let q = 0; q < S.n; q++) if (q !== p) n += A[a + q * 5 + r];
        if (n === c) C.add(A, a, (B, b) => { for (let q = 0; q < S.n; q++) if (q !== p) B[b + q * 5 + r] = 0; B[b + p * 5 + r] += c; }, S.w[i]);
      }
      return C.done();
    },
    // k cards go back to the bank; D = what the bank took in from everyone who gave cards back since the last look
    discard(S, q, k, D) {
      const C = collector(S, LIMIT.cap), A = S.A, o = q * 5, pile = S.n * 5, v = [0, 0, 0, 0, 0];
      for (let i = 0; i < S.m; i++) {
        const a = i * S.dim;
        const pick = (r, left) => {
          if (r === 5) return left > 0 || C.add(A, a, (B, b) => { for (let j = 0; j < 5; j++) { B[b + o + j] -= v[j]; B[b + pile + j] += v[j]; } }, S.w[i]);
          const most = Math.min(left, A[a + o + r], D[r] - A[a + pile + r]);
          for (let x = 0; x <= most; x++) { v[r] = x; if (!pick(r + 1, left - x)) return false; }
          v[r] = 0; return true;
        };
        if (!pick(0, k)) return false;
      }
      return C.done();
    },
    end(S, counts, me, mine, D) { // the hand sizes, this seat's own hand and the bank are known
      const A = S.A, n = S.n, pile = n * 5;
      keepIf(S, a => {
        for (let q = 0; q < n; q++) { const o = a + q * 5; if (A[o] + A[o + 1] + A[o + 2] + A[o + 3] + A[o + 4] !== counts[q]) return false; }
        for (let r = 0; r < 5; r++) if (A[a + me * 5 + r] !== mine[r] || A[a + pile + r] !== D[r]) return false;
        return true;
      });
      let t = 0; for (let i = 0; i < S.m; i++) { t += S.w[i]; A.fill(0, i * S.dim + pile, i * S.dim + pile + 5); }
      for (let i = 0; i < S.m; i++) S.w[i] /= t;
      S.A = A.slice(0, S.m * S.dim); S.w = S.w.slice(0, S.m);
      return S.m > 0;
    },
  };
  const Bounds = { // { n, lo, hi }: n * 5 cells
    need(S, q, v) { for (let r = 0; r < 5; r++) S.lo[q * 5 + r] = Math.max(S.lo[q * 5 + r], v[r]); return true; },
    change(S, q, v) { Bounds.need(S, q, v.map(x => Math.max(0, -x))); for (let r = 0; r < 5; r++) { S.lo[q * 5 + r] += v[r]; S.hi[q * 5 + r] += v[r]; } return true; },
    steal(S, from, to) { for (let r = 0; r < 5; r++) { const f = from * 5 + r; if (S.hi[f] > 0) S.hi[to * 5 + r]++; S.lo[f] = Math.max(0, S.lo[f] - 1); } return true; },
    mono(S, p, r, c) { for (let q = 0; q < S.n; q++) if (q !== p) S.lo[q * 5 + r] = S.hi[q * 5 + r] = 0; S.lo[p * 5 + r] += c; S.hi[p * 5 + r] += c; return true; },
    discard(S, q, k, D) { for (let r = 0; r < 5; r++) S.lo[q * 5 + r] = Math.max(0, S.lo[q * 5 + r] - Math.min(k, D[r])); return true; },
    end(S, counts, me, mine, D, out) { // out[r] = cards of a kind in all hands together
      for (let r = 0; r < 5; r++) { S.lo[me * 5 + r] = Math.max(S.lo[me * 5 + r], mine[r]); S.hi[me * 5 + r] = Math.min(S.hi[me * 5 + r], mine[r]); }
      return tighten(S, counts, out);
    },
  };
  // each hand has its size and each kind its number out of the bank: squeeze every cell between what the others leave it
  function tighten(S, counts, out) {
    const { n, lo, hi } = S;
    const line = (cells, all) => {
      let a = 0, b = 0, moved = false; for (const c of cells) { a += lo[c]; b += hi[c]; }
      for (const c of cells) {
        const l = Math.max(lo[c], all - (b - hi[c])), h = Math.min(hi[c], all - (a - lo[c]));
        if (l > h) return null;
        if (l !== lo[c] || h !== hi[c]) { a += l - lo[c]; b += h - hi[c]; lo[c] = l; hi[c] = h; moved = true; }
      }
      return a > all || b < all ? null : moved;
    };
    for (let go = true; go;) {
      go = false;
      for (let q = 0; q < n; q++) { const m = line([0, 1, 2, 3, 4].map(r => q * 5 + r), counts[q]); if (m === null) return false; go = go || m; }
      for (let r = 0; r < 5; r++) { const L = []; for (let q = 0; q < n; q++) L.push(q * 5 + r); const m = line(L, out[r]); if (m === null) return false; go = go || m; }
    }
    return true;
  }
  function boundsOf(W) { // the bounds of a set of worlds
    const k = W.n * 5, lo = new Array(k).fill(99), hi = new Array(k).fill(0);
    for (let i = 0; i < W.m; i++) for (let c = 0; c < k; c++) { const x = W.A[i * W.dim + c]; if (x < lo[c]) lo[c] = x; if (x > hi[c]) hi[c] = x; }
    return { n: W.n, lo, hi };
  }
  // every world inside the bounds, as if the unseen cards were dealt at random; null = too many
  const FACT = [1]; for (let i = 1; i < 30; i++) FACT.push(FACT[i - 1] * i);
  function worldsOf(S, counts, out) {
    const { n, lo, hi } = S, k = n * 5, dim = k + 5, rows = [], ws = [], cur = new Uint8Array(dim), left = counts.slice(), col = out.slice(); let steps = 0;
    for (let c = 0; c < k; c++) { left[(c / 5) | 0] -= lo[c]; col[c % 5] -= lo[c]; } // what is still to be placed on top of the lower bounds
    const free = lo.map((l, c) => hi[c] - l);
    const roomRow = c => { let s = 0; for (let j = c + 1; j % 5; j++) s += free[j]; return s; }, roomCol = c => { let s = 0; for (let j = c + 5; j < k; j += 5) s += free[j]; return s; };
    const RR = free.map((_, c) => roomRow(c)), RC = free.map((_, c) => roomCol(c));
    const go = c => {
      if (++steps > LIMIT.nodes) return false;
      if (c === k) { if (rows.length >= LIMIT.back) return false; rows.push(cur.slice()); let w = 1; for (let i = 0; i < k; i++) w /= FACT[cur[i]]; ws.push(w); return true; }
      const q = (c / 5) | 0, r = c % 5, a = Math.max(0, left[q] - RR[c], col[r] - RC[c]), b = Math.min(free[c], left[q], col[r]);
      for (let x = a; x <= b; x++) { cur[c] = lo[c] + x; left[q] -= x; col[r] -= x; const ok = go(c + 1); left[q] += x; col[r] += x; if (!ok) return false; }
      return true;
    };
    if (!go(0) || !rows.length) return null;
    const A = new Uint8Array(rows.length * dim); rows.forEach((x, i) => A.set(x, i * dim));
    const t = sum(ws); return { n, dim, m: rows.length, A, w: Float64Array.from(ws, x => x / t) };
  }

  // ------------------------------------------------------------ from one look at the table to the next
  // state = { n: last log entry, sig, bank, W: worlds } or { ..., B: bounds }. States are never changed once made.
  const blank = g => ({ n: 0, sig: '', bank: new Array(5).fill(total(g)), W: newWorlds(g.players.length) }); // before the first town: empty hands
  function unknown(g, me) { // nothing but this look (fresh); null = the hands and the bank don't add up
    const n = g.players.length, counts = g.players.map(sizeOf), out = g.bank.map(b => total(g) - b), B = { n, lo: new Array(n * 5).fill(0), hi: [] };
    for (let q = 0; q < n; q++) for (let r = 0; r < 5; r++) B.hi.push(Math.min(counts[q], out[r]));
    return Bounds.end(B, counts, me, g.players[me].res, null, out) ? { B, fresh: 1 } : null;
  }
  function blind(g) { // this seat's own hand can't be trusted either: only the hand sizes
    const n = g.players.length, counts = g.players.map(sizeOf), hi = []; for (let q = 0; q < n; q++) for (let r = 0; r < 5; r++) hi.push(Math.min(counts[q], total(g)));
    return { B: { n, lo: new Array(n * 5).fill(0), hi } };
  }
  // what a run of entries put into the bank, given-back cards apart; null = an entry this file does not know
  function bankMoves(log) {
    const b = [0, 0, 0, 0, 0], put = (v, s) => { for (let r = 0; r < 5; r++) b[r] += s * (v[r] || 0); };
    for (const e of log) switch (e.k) {
      case 'settle': if (!e.setup) put(COST.settle, 1); else if (e.gain) { if (!isHand(e.gain)) return null; put(e.gain, -1); } break;
      case 'road': if (!e.setup && !e.free) put(COST.road, 1); break;
      case 'city': put(COST.city, 1); break;
      case 'buy': put(COST.dev, 1); break;
      case 'roll': if (e.gain) { if (!e.gain.every(isHand)) return null; e.gain.forEach(v => put(v, -1)); } break;
      case 'bank': if (!(e.give < 5 && e.get < 5 && e.c > 0)) return null; b[e.give] += e.c; b[e.get]--; break;
      case 'play': if (e.card === 'P') { if (!e.got) return null; e.got.forEach(r => { b[r]--; }); } else if (!['K', 'R', 'M'].includes(e.card)) return null; break;
      case 'deal': if (!isHand(e.give) || !isHand(e.get) || e.gx || e.wx) return null; break;
      case 'offer': if (!isHand(e.give) || e.gx || e.wx) return null; break;
      case 'answer': if (!isHand(e.give)) return null; break; // give = the cards asked for: only someone who holds them can name a price
      case 'discard': case 'robber': break;
      default: if (!QUIET[e.k]) return null;
    }
    return b;
  }
  const neg = v => v.map(x => -x);
  function play(H, S, e, D, me) { // H = Worlds or Bounds
    switch (e.k) {
      case 'settle': return e.setup ? !e.gain || H.change(S, e.p, e.gain) : H.change(S, e.p, neg(COST.settle));
      case 'road': return e.setup || e.free ? true : H.change(S, e.p, neg(COST.road));
      case 'city': return H.change(S, e.p, neg(COST.city));
      case 'buy': return H.change(S, e.p, neg(COST.dev));
      case 'roll': if (e.gain) e.gain.forEach((v, q) => { if (sum(v)) H.change(S, q, v); }); return true;
      case 'bank': { const a = [0, 0, 0, 0, 0], b = [0, 0, 0, 0, 0]; a[e.give] = -e.c; b[e.get] = 1; H.change(S, e.p, a); return H.change(S, e.p, b); }
      case 'offer': case 'answer': return H.need(S, e.p, e.give);
      case 'deal': H.change(S, e.p, neg(e.give)); H.change(S, e.with, neg(e.get)); H.change(S, e.p, e.get); return H.change(S, e.with, e.give);
      case 'discard': return e.c > 0 ? H.discard(S, e.p, e.c, D) : true;
      case 'robber': {
        if (!(e.from >= 0)) return true;
        if ((e.p === me || e.from === me) && e.r >= 0 && e.r < 5) { const v = [0, 0, 0, 0, 0]; v[e.r] = 1; H.change(S, e.from, neg(v)); return H.change(S, e.p, v); }
        return H.steal(S, e.from, e.p);
      }
      case 'play':
        if (e.card === 'P') { const v = [0, 0, 0, 0, 0]; e.got.forEach(r => { v[r]++; }); return H.change(S, e.p, v); }
        return e.card === 'M' ? H.mono(S, e.p, e.r, e.c) : true;
    }
    return true;
  }
  // the state after `log`, seen in view g; null = it does not fit (an online hand that is a moment behind the table)
  function next(s, log, g, me) {
    const last = g.log.length ? g.log[g.log.length - 1] : null, bank = g.bank.slice(), done = X => Object.assign({ n: last ? last.n : 0, sig: last ? sigOf(last) : '', bank }, X);
    const known = bankMoves(log); if (!known) { const u = unknown(g, me); return u && done(u); }
    const counts = g.players.map(sizeOf), mine = g.players[me].res, out = bank.map(b => total(g) - b), D = bank.map((b, r) => b - s.bank[r] - known[r]);
    if (D.some(x => x < 0) || sum(D) !== log.reduce((a, e) => a + (e.k === 'discard' ? e.c : 0), 0)) return null;
    // an offer everyone has answered: a yes shows the cards asked for (the engine takes none without them; the offerer's own are in the log)
    const o = g.phase === 'trade' && g.offer && g.offer.stage === 'pick' && !g.offer.gx && !g.offer.wx ? g.offer : null, yes = o && isHand(o.get) && o.resp ? o.resp.map((x, q) => (x === true ? q : -1)).filter(q => q >= 0) : [];
    const run = (H, S, from) => { for (let i = from; i < log.length; i++) if (!play(H, S, log[i], D, me)) return i; for (const q of yes) H.need(S, q, o.get); return -1; };
    let W = s.W ? copyWorlds(s.W) : null, B = s.B ? { n: s.B.n, lo: s.B.lo.slice(), hi: s.B.hi.slice() } : null;
    if (W && run(Worlds, W, 0) >= 0) { W = null; B = boundsOf(s.W); } // too many: the bounds of the last look, and over these entries again
    if (W) return Worlds.end(W, counts, me, mine, D) ? done({ W }) : null;
    run(Bounds, B, 0);
    if (!Bounds.end(B, counts, me, mine, D, out)) return null;
    W = worldsOf(B, counts, out);
    return done(W ? { W } : { B });
  }

  // ------------------------------------------------------------ the tracker of one seat in one game
  const create = () => ({ hist: [], key: '', rep: null });
  /** Look at the table: g = what this seat sees, me = the seat. Returns the report (see report()), or null for a game it can't follow. */
  function observe(T, g, me) {
    if (!g || g.x || !(me >= 0) || !g.players[me] || !Array.isArray(g.players[me].res) || g.players[me].res.length !== 5 || !isHand(g.bank)) return null;
    const log = g.log || [], last = log.length ? log[log.length - 1] : null, sig = last ? sigOf(last) : '';
    const o = g.phase === 'trade' && g.offer, key = JSON.stringify([last && last.n, sig, g.players.map(sizeOf), g.bank, g.players[me].res, o ? [o.stage, o.get, o.resp] : 0]);
    if (key === T.key && T.rep) return T.rep;
    // a steal I was in whose card I can't see yet: my own hand is a moment behind (online). Same when the hand doesn't fit.
    let behind = false; for (let i = log.length - 1; i >= 0; i--) { const e = log[i]; if (e.k === 'robber' && e.from >= 0 && (e.p === me || e.from === me)) { behind = !(e.r >= 0); break; } }
    let s = null;
    if (!behind && (!last || Number.isInteger(last.n))) {
      const nr = last ? last.n : 0, first = last ? log[0].n : 1;
      let i = T.hist.length - 1;
      for (; i >= 0; i--) { // the newest state this log goes on from (an undo goes back to an older one)
        const h = T.hist[i]; if (h.n > nr) continue;
        if (h.n === first - 1) break;
        const e = log.find(x => x.n === h.n); if (e && sigOf(e) === h.sig) break;
      }
      const begin = () => { const u = unknown(g, me); return u && Object.assign({ n: nr, sig, bank: g.bank.slice() }, u); };
      const base = i >= 0 ? T.hist[i] : first === 1 ? blank(g) : null;
      s = base ? next(base, log.filter(e => e.n > base.n), g, me) : begin();
      // a start from a single look can have caught my hand a moment behind, and a run of looks that don't fit won't heal: begin again
      if (!s && base && (base.fresh || (T.miss = (T.miss || 0) + 1) > 6)) { i = -1; s = begin(); }
      if (s) { T.miss = 0; T.hist.length = i + 1; if (i >= 0 && T.hist[i].n === s.n) T.hist.pop(); T.hist.push(s); if (T.hist.length > KEEP) T.hist.shift(); }
    }
    T.off = !s; // didn't fit: shown as mystery cards, nothing is kept, the next look tries again from the last good state
    T.key = key; return (T.rep = report(s || blind(g), g, me));
  }
  // { players: [null for me, else { size, known: [5], mystery, kinds: [{ r, p }] }], worlds, about, dev }
  // known = confirmed cards by kind; kinds = what the mystery cards can be, p = the chance they hold at least one (more) of it.
  // about = the chances are estimates (bounds, not worlds). dev = development cards nobody has shown: { K, V, R, P, M }.
  function report(s, g, me) {
    const W = s.W, B = s.B || boundsOf(W), n = g.players.length, out = [], extra = [0, 0, 0, 0, 0];
    if (!W) for (let c = 0; c < n * 5; c++) extra[c % 5] -= B.lo[c];
    if (!W) for (let r = 0; r < 5; r++) extra[r] += total(g) - g.bank[r];
    const all = sum(extra);
    for (let q = 0; q < n; q++) {
      if (q === me) { out.push(null); continue; }
      const known = B.lo.slice(q * 5, q * 5 + 5), size = sizeOf(g.players[q]), mystery = size - sum(known), kinds = [];
      for (let r = 0; r < 5; r++) {
        const c = q * 5 + r; if (B.hi[c] <= B.lo[c]) continue;
        let p = 0;
        if (W) { for (let i = 0; i < W.m; i++) if (W.A[i * W.dim + c] > B.lo[c]) p += W.w[i]; } else { p = 1; for (let i = 0; i < mystery; i++) p *= Math.max(0, all - extra[r] - i) / Math.max(1, all - i); p = 1 - p; }
        kinds.push({ r, p });
      }
      out.push({ size, known, mystery, kinds: kinds.sort((a, b) => b.p - a.p || a.r - b.r) });
    }
    return { players: out, worlds: W ? W.m : 0, about: !W, dev: devLeft(g, me) };
  }
  function devLeft(g, me) {
    const L = {}; for (const k in E.DEV) L[k] = E.DEV[k] + (g.rules && g.rules.big ? E.DEV_BIG[k] : 0);
    const mine = g.players[me].dev; if (Array.isArray(mine)) mine.forEach(k => { L[k]--; });
    g.players.forEach((P, q) => { const pl = g.stats && g.stats[q] && g.stats[q].play; if (pl) for (const k of ['K', 'R', 'P', 'M']) L[k] -= pl[k] || 0; else L.K -= P.knights || 0; });
    return L;
  }
  /** Could the table hold exactly these hands? (tests) */
  function allows(T, hands) {
    const s = T.hist[T.hist.length - 1]; if (!s || T.off) return true;
    const h = hands.flat();
    if (!s.W) return h.every((x, c) => x >= s.B.lo[c] && x <= s.B.hi[c]);
    for (let i = 0; i < s.W.m; i++) { let ok = true; for (let c = 0; c < h.length && ok; c++) ok = s.W.A[i * s.W.dim + c] === h[c]; if (ok) return true; }
    return false;
  }

  // ------------------------------------------------------------ saving (a reload goes on from the last look)
  function save(T) {
    const s = T.hist[T.hist.length - 1]; if (!s) return null;
    const o = { v: 1, n: s.n, sig: s.sig, bank: s.bank };
    if (s.B) o.B = s.B; else { let a = ''; const { A, dim, m } = s.W; for (let i = 0; i < m; i++) for (let c = 0; c < dim - 5; c++) a += String.fromCharCode(48 + A[i * dim + c]); o.p = s.W.n; o.a = a; o.w = Array.from(s.W.w, x => +x.toPrecision(3)); }
    return o;
  }
  function load(o) {
    const T = create(); if (!o || o.v !== 1 || !isHand(o.bank)) return T;
    const s = { n: o.n, sig: o.sig, bank: o.bank };
    if (o.B) s.B = o.B;
    else {
      const n = o.p, dim = (n + 1) * 5, k = n * 5, m = o.w.length; if (!m || o.a.length !== m * k) return T;
      const A = new Uint8Array(m * dim); for (let i = 0; i < m; i++) for (let c = 0; c < k; c++) A[i * dim + c] = o.a.charCodeAt(i * k + c) - 48;
      s.W = { n, dim, m, A, w: Float64Array.from(o.w) };
    }
    T.hist.push(s); return T;
  }
  /** Names one game at one seat, for the saved trackers. */
  const keyOf = (g, me, id) => [id || '', me, g.players.length, g.hexRes.join(''), g.hexNum.join('.')].join('|');

  const api = { create, observe, allows, save, load, keyOf, LIMIT };
  if (node) module.exports = api; else root.CatanCount = api;
})(typeof window !== 'undefined' ? window : globalThis);
