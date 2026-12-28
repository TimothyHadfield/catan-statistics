// Catan "Expert" computer, v1 (docs/expert-computer-plan.md, phase 1 = option B).
// Built on Hard's evaluation (js/ai.js), plus:
//  - it sees only its seat: the public table, its own hand, and the card of every steal it was in
//    (CatanGame.seatView); a full game state passed in is cut down to that first;
//  - card counting: a tracker (owned by the caller, in ctx.memory, a Map) follows the public log
//    (production, builds, bank trades, deals, steals, discards, monopolies) and keeps, per opponent, the
//    cards known to be in hand + a number of unknown ones. The bank count makes the totals exact: every
//    card not in the bank and not in my hand is in an opponent's hand. Gaps or rewinds in the log
//    (40 entries kept, undo) drop it back to hand counts only until it has followed the log again;
//  - sampled worlds: opponents' hands, dev cards and the deck are dealt from those beliefs into a copy
//    with a fresh seed (the live state is never touched);
//  - turn-plan search: Hard's best few turn plans (a build + the bank trades it needs, or ending) are
//    played out in each world, the others then take one cheap turn each (expected dice, build what they
//    can afford), and the plan with the best average of my score minus the best opponent's wins;
//  - robber + steal by the same search (every seat alike, never "the human") plus Hard's steal value (v1.1:
//    a one-turn look misses what a lost card costs a big hand later), Monopoly and Year of Plenty
//    by exact counts, trade answers = Hard's plus "the partner must gain less than me".
// v2 (phase 2): each turn line's score is half v1's score and half the value net's opinion of who wins from there
// (js/expert-net.js, trained on 600k Hard / Hard+v1 games; log of my win chance x NETKL, same scale as v1's score) on
// 3-4 player base-board 10-point tables; other tables and the robber keep v1's score.
// v3 (phase 3): the net retrained on self-play league games (Expert Iteration: the winner + the search's own values),
// and the setup judged by the net: each candidate town / road is placed, Hard's setup rule plays the rest of the
// setup for every seat, and the net's chance at the first roll picks (3-4 player base-board 10-point tables).
// Knobs: budget (lines searched per decision), slip (chance of a close second-best move), style (weight
// nudges). Max difficulty = default budget, slip 0, neutral.
// choose(state, seat, rng, ctx) like the other computers; ctx = { memory: Map, knobs, deadline }.
(function (root) {
  'use strict';
  const node = typeof module !== 'undefined' && module.exports;

  function make(E, AI, AD, VERSION, NET, NETW, NETBIG) { // NETBIG = the weights for 5-6 players (left out: those tables play v3's search, as up to v4.2)
    const H = AI._x, X = H.X;
    const { COST, sum, canPay } = E;
    // v1: budget 16 = the smallest that passed every phase-1 gate. v2 (value net): budget 8. v3.2: budget 32 (beat b8 with the v3.1 net, docs/ai-strength.md 4e)
    const V3_BUDGET = 32;
    // v4.0: budget 180 with the real look-ahead (docs/expert-v4-plan.md); 360 lines gave no more
    const DEFAULT = { budget: 180, slip: 0, style: 'neutral', count: true };
    // Expert's own tuning (styles nudge these and Hard's X)
    // ROB: 'search' = robber by the sampled-world search; 'hard' = Hard's robber heuristic (leaders and big hands).
    // MEANW: weight of the average opponent beside the best one in a line's score (0 = best opponent only).
    // v4.0's look-ahead: ROLL (real dice), ROLLGO, ROLLROB, ROLLDEV, ROLLDISC, SH, TRROLL: see EXP. Tables the net doesn't cover play by EXP.v3.
    const Q0 = { ROLL: 1, ROLLGO: 1, ROLLROB: 1, ROLLDEV: 1, ROLLDISC: 1, SH: 1, TRROLL: 1, TOP: 12, TOPR: 6, OPPW: 1.0, PARTNER: 1.0, GRUDGE: 0, CLAMP: 400, ROB: 'search', MEANW: 0, ROBV: 'search', STEALW: 1, // STEALW 1 since v1.1 (v1.0 = 0 let a 7-hoarder gain)
      BIGNET: 1, ROLLBUILD: 1, // 5-6 players: their own net; the extra build phase judged by the look-ahead
      NET: 1, NETK: 300, NETF: 'log', NETKL: 40, NETSETUP: 1, NETROAD: 1, OPENNET: 1, OPENPART: 0, OPENFIN: 0, MINE: 0, PICK: 0, OFR: 0, ANS: 0, ANSMIN: 0.005, // OPENNET: setup by the opening net, if the weights file carries one (W.open)
      NETTRADE: 1, TMIN: 0.002, TLEAD: 1.5, TOFFER: 0.004, TOPT: 6 }; // phase 4 trading brain (switch nettrade): min gain, leader factor, min offer score, offers judged // v3: setup towns and roads judged by the net // NET: share of the value net in a turn line's score (0 = v1's evalX score, v2 = 0.5); NETF 'lin': NETK per 100% win chance, 'log': NETKL per log unit
    // test-only switches for arena experiments ("robhard", "robsearch", "mean25"): change Q, show in the tag
    const EXP = { robhard: { ROB: 'hard' }, robsearch: { ROB: 'search' }, mean25: { MEANW: 0.25 }, mean0: { MEANW: 0 },
      robvictim: { ROBV: 'hard' }, stealw1: { STEALW: 1 }, stealw0: { STEALW: 0 },
      net: { NET: 1 }, nonet: { NET: 0 }, netlog: { NET: 1, NETF: 'log' }, nb25: { NET: 0.25, NETF: 'log' }, nb50: { NET: 0.5, NETF: 'log' }, nb75: { NET: 0.75, NETF: 'log' },
      // v4 phase 0/1 (docs/expert-v4-plan.md): income = every seat gets n-1 rolls of average income, not one;
      // roll = real look-ahead (playRound); rollpure = the same, judged by the net alone; rollgo = my own turn goes on after the candidate build
      income: { INC: 1 }, roll: { ROLL: 1 }, rollpure: { ROLL: 1, NET: 1 }, rollgo: { ROLL: 1, ROLLGO: 1 },
      // rg = rollpure + rollgo, the best of phase 0; on top of it: t8 / t12 = more plans looked at; r2 = two rounds; rob = robber and steal by the
      // look-ahead; dev = card plays compared with builds by the look-ahead (not Hard's rules); kn = knight before the roll or not, the same way
      rg: { ROLL: 1, NET: 1, ROLLGO: 1 }, t8: { TOP: 8 }, t12: { TOP: 12 }, r2: { ROUNDS: 2 }, rob: { ROLLROB: 1 }, dev: { ROLLDEV: 1 }, kn: { ROLLKN: 1 },
      // v3 = the search every v3.x played with (KEPT in js/bench.js uses it, with V3_BUDGET lines): must restore each default v4 changes
      v3: { ROLL: 0, ROLLGO: 0, ROLLROB: 0, ROLLDEV: 0, ROLLDISC: 0, SH: 0, POLICY: '', TRROLL: 0, SETR: 0, OPENNET: 0, NET: 0.5, TOP: 5, BIGNET: 0, ROLLBUILD: 0 },
      nobig: { BIGNET: 0 }, oldbuild: { ROLLBUILD: 0 }, // 5-6 players without their net = Expert up to v4.2 there; their build phase by the old formula
      mine: { MINE: 1 }, // test opponent (docs/expert-v4-plan.md, seventh audit 2): offers picked by simulating how v4.2 would answer them, up to 3 a turn, repeats allowed
      // eighth audit: pick = my accepted offer isn't cancelled just because the partner gains more; ofr = pick + the miner's search, inside the normal
      // limits (MAXOFF a turn, no repeats, 1:1 2:1 1:2); ans = a yes must hold on 108 fresh lines and gain ANSMIN. They combine (ofr/ans)
      pick: { PICK: 1 }, ofr: { PICK: 1, OFR: 1 }, ans: { ANS: 1 },
      fin: { OPENFIN: 1 }, // the first town: the opening net's best 4, each with everybody's setup finished by the opening net, judged by the value net
      noopen: { OPENNET: 0 }, opentown: { OPENPART: 1 }, openroad: { OPENPART: 2 }, openfirst: { OPENPART: 3 }, // the opening net for towns only / roads only / the first town only
      // sh = every plan gets a short look, the better half a longer one, and so on; ph = every seat builds by Hard's evaluation in the lines
      // (slower, truer); tr = trades judged by the look-ahead
      sh: { SH: 1 }, ph: { POLICY: 'hard' }, tr: { TRROLL: 1 },
      // su<R> = opening towns and roads judged by playing R rounds on with real dice (SETR rounds, SETB lines in all), then the net
      // suj = opening towns judged by whole games of the old fast search, as in tools/v4/lossmap.js (minutes a move: experiments only)
      suj: { SETJ: 480 },
      su3: { SETR: 3, SETB: 480 }, su6: { SETR: 6, SETB: 240 }, su12: { SETR: 12, SETB: 240 }, su25: { SETR: 25, SETB: 240 },
      // r0 = no dice at all: the net judges the table as my turn ends; disc = discards by the look-ahead; all = the winners of round 2 together
      r0: { ROUNDS: 0 }, disc: { ROLLDISC: 1 }, all: { ROLL: 1, NET: 1, ROLLGO: 1, ROLLROB: 1, ROLLDEV: 1, TOP: 8 },
      now: { NETNOW: 1 }, netrob: { ROBNET: 1 }, netsetup: { NETSETUP: 1 }, netsetup2: { NETSETUP: 2 }, netroad: { NETROAD: 1 }, nettrade: { NETTRADE: 1 }, notrade: { NETTRADE: 0 }, hardsetup: { NETSETUP: 0, NETROAD: 0 } }; // hardsetup = v2's setup (Hard's rule)
    const STYLES = {
      neutral: {},
      aggressive: { X: { KNIGHT: 2.6, ARMY: 1.3, RSTEAL: 8, RL: 0.8 }, Q: { OPPW: 1.25 } }, // robber, army, blocks the leader
      builder: { X: { ROAD: 0.4, PROG: 2.0, KNIGHT: 1.6 } },                              // board first, fewer cards
      trader: { X: { ACC: 0.15, OPP: 0.05 }, Q: { PARTNER: 0.8 } },                       // offers more, accepts closer deals
      cautious: { X: { RSTEAL: 4, SYN: 0.5 }, Q: { OPPW: 0.75 } },                        // spends early, less conflict
      grudge: { Q: { GRUDGE: 6 } },                                                       // robs back whoever robbed it last
    };
    let Q = Q0, cutoff = 0; // cutoff = this decision's deadline, for the trade look-ahead

    // ---------------------------------------------------------------- knobs + build tag
    function knobs(k) {
      if (typeof k === 'string') k = parseKnobs(k);
      const o = Object.assign({}, DEFAULT, k && k.exp && k.exp.includes('v3') ? { budget: V3_BUDGET } : null, k || {});
      if (!STYLES[o.style]) o.style = 'neutral';
      o.budget = Math.max(1, Math.round(+o.budget || DEFAULT.budget)); o.slip = Math.max(0, Math.min(1, +o.slip || 0));
      return o;
    }
    function parseKnobs(s) { // "b48/s0.1/builder[/nocount]"
      const o = {};
      for (const x of String(s || '').split('/').filter(Boolean)) {
        if (/^b\d+$/.test(x)) o.budget = +x.slice(1); else if (/^s[\d.]+$/.test(x)) o.slip = +x.slice(1);
        else if (x === 'nocount') o.count = false; else if (STYLES[x]) o.style = x;
        else if (EXP[x]) o.exp = (o.exp || []).concat(x);
        else if (/^o[\w-]+$/.test(x)) o.o = x.slice(1); // Node only: an opening net (towns and roads of the setup), nets/<name>-w.js
        else if (/^w[\w-]+$/.test(x)) o.w = x.slice(1); // Node only (arena / training league): other net weights, nets/<name>-w.js
      }
      return o;
    }
    const tag = k => { k = knobs(k); return `expert@${VERSION}/b${k.budget}/s${k.slip}/${k.style}` + (k.count ? '' : '/nocount') + (k.exp ? '/' + k.exp.join('/') : '') + (k.w ? '/w' + k.w : '') + (k.o ? '/o' + k.o : ''); };
    function withStyle(style, fn, exp) {
      const S = STYLES[style] || {}, saved = {};
      for (const key in S.X || {}) { saved[key] = X[key]; X[key] = S.X[key]; }
      const q0 = Q; Q = Object.assign({}, Q0, ...(exp || []).map(x => EXP[x]), S.Q || {});
      try { return fn(); } finally { Object.assign(X, saved); Q = q0; }
    }

    // ---------------------------------------------------------------- card counting
    const zeros = () => [0, 0, 0, 0, 0];
    const cntOf = Q1 => (typeof Q1.res === 'number' ? Q1.res : sum(Q1.res));
    const TOTAL = st => (st.rules && st.rules.big ? 24 : 19);
    function newTracker(n) { return { v: 1, last: 0, sig: '', ok: false, known: Array.from({ length: n }, zeros), unk: new Array(n).fill(0), robbedMe: -1, resets: 0, gaps: 0, fixes: 0 }; }
    function resetTracker(T, counts, lastE, why) {
      T.known = T.known.map(zeros); T.unk = counts.slice(); T.ok = false; T.resets++; if (why === 'gap') T.gaps++;
      T.last = lastE ? lastE.n : 0; T.sig = lastE ? sigOf(lastE, T.me) : '';
    }
    // the parts of a log entry this seat may see (a steal it wasn't in hides the card)
    const sigOf = (e, me) => (e.k === 'robber' && e.p !== me && e.from !== me ? JSON.stringify(Object.assign({}, e, { r: -2 })) : JSON.stringify(e));
    function takeKnown(T, q, r, k) { const a = Math.min(T.known[q][r], k); T.known[q][r] -= a; if (k > a) T.unk[q] = Math.max(0, T.unk[q] - (k - a)); }
    function pay(T, q, cost, k) { for (let r = 0; r < 5; r++) if (cost[r]) takeKnown(T, q, r, cost[r] * (k || 1)); }
    function add(T, q, got) { for (let r = 0; r < 5; r++) T.known[q][r] += got[r] || 0; }
    function dropUnknown(T, q, k) { // k cards of unknown kinds leave q's hand: unknown ones first, then the biggest known piles
      const u = Math.min(T.unk[q], k); T.unk[q] -= u; k -= u;
      while (k > 0) { const K = T.known[q]; let r = 0; for (let i = 1; i < 5; i++) if (K[i] > K[r]) r = i; if (!K[r]) break; K[r]--; k--; }
    }
    function track(T, e, me) {
      const opp = q => q >= 0 && q !== me;
      switch (e.k) {
        case 'settle': if (opp(e.p)) { if (e.setup) { if (e.gain) add(T, e.p, e.gain); } else pay(T, e.p, COST.settle); } break;
        case 'road': if (opp(e.p) && !e.setup && !e.free) pay(T, e.p, COST.road); break;
        case 'city': if (opp(e.p)) pay(T, e.p, COST.city); break;
        case 'buy': if (opp(e.p)) pay(T, e.p, COST.dev); break;
        case 'roll': if (e.gain) e.gain.forEach((g, q) => { if (opp(q)) add(T, q, g); }); break;
        case 'bank': if (opp(e.p)) { takeKnown(T, e.p, e.give, e.c || 4); T.known[e.p][e.get]++; } break;
        case 'discard': if (opp(e.p)) dropUnknown(T, e.p, e.c || 0); break;
        case 'robber': {
          if (e.from < 0) break;
          if (e.from === me) T.robbedMe = e.p;
          const seen = (e.p === me || e.from === me) && e.r >= 0;
          if (seen) { if (opp(e.from)) takeKnown(T, e.from, e.r, 1); if (opp(e.p)) T.known[e.p][e.r]++; }
          else { if (opp(e.from)) dropUnknown(T, e.from, 1); if (opp(e.p)) T.unk[e.p]++; }
          break;
        }
        case 'play':
          if (e.card === 'P' && opp(e.p) && e.got) e.got.forEach(r => { T.known[e.p][r]++; });
          if (e.card === 'M') { // everyone else lost all of that kind; the thief got e.c of them
            T.known.forEach((K, q) => { if (q !== e.p && opp(q)) K[e.r] = 0; });
            if (opp(e.p)) { if (Number.isInteger(e.c)) T.known[e.p][e.r] += e.c; else T.unk[e.p] += 0; }
          }
          break;
        case 'deal':
          if (opp(e.p)) { pay(T, e.p, e.give); add(T, e.p, e.get); }
          if (opp(e.with)) { pay(T, e.with, e.get); add(T, e.with, e.give); }
          break;
      }
    }
    // follow the log of what this seat may see; `log` = the state's log (entries in order, e.n rising)
    function observeLog(T, log, counts, me) {
      T.me = me;
      const lastE = log.length ? log[log.length - 1] : null;
      if (!lastE) { if (T.last === 0) T.ok = true; return fixCounts(T, counts, me); }
      if (T.last === lastE.n && T.sig === sigOf(lastE, me)) return fixCounts(T, counts, me);
      const reset = why => { resetTracker(T, counts, lastE, why); return fixCounts(T, counts, me); };
      if (T.last === 0) { if (log[0].n !== 1) return reset('late'); T.ok = true; }
      else {
        const at = log.find(e => e.n === T.last);
        if (lastE.n < T.last || (at && sigOf(at, me) !== T.sig)) return reset('rewind');
        if (!at && log[0].n > T.last + 1) return reset('gap');
      }
      for (const e of log) if (e.n > T.last) track(T, e, me);
      T.last = lastE.n; T.sig = sigOf(lastE, me);
      return fixCounts(T, counts, me);
    }
    function fixCounts(T, counts, me) { // hand counts are public: the tracker always adds up to them
      for (let q = 0; q < counts.length; q++) {
        if (q === me) { T.known[q] = zeros(); T.unk[q] = 0; continue; }
        const s = sum(T.known[q]) + T.unk[q], c = counts[q];
        if (s === c) continue;
        T.fixes++;
        if (s < c) T.unk[q] += c - s; else dropUnknown(T, q, s - c);
      }
      return T;
    }
    function trackerFor(ctx, me, n) {
      const m = ctx && ctx.memory; if (!m) return null;
      const key = (ctx.key || 'game') + ':' + me;
      let T = m.get(key);
      if (!T || T.known.length !== n) { T = newTracker(n); m.set(key, T); }
      return T;
    }
    // keep the tracker up to date between decisions (the arena / page call it after every move; cheap)
    function observe(st, me, ctx) {
      const T = trackerFor(ctx, me, st.players.length); if (!T) return null;
      return observeLog(T, st.log || [], st.players.map(cntOf), me);
    }

    // what this seat believes: per opponent known cards + unknown count, the pool of unseen cards (exact by
    // the bank), and the unseen dev cards
    function beliefs(vw, me, T) {
      const n = vw.players.length, tot = TOTAL(vw), mine = vw.players[me].res;
      const known = [], unk = [];
      for (let q = 0; q < n; q++) {
        const P = vw.players[q];
        if (q === me) { known.push(zeros()); unk.push(0); continue; }
        if (Array.isArray(P.res)) { known.push(P.res.slice()); unk.push(0); continue; } // only a full state (a peeking test computer)
        known.push(T ? T.known[q].slice() : zeros()); unk.push(T ? T.unk[q] : P.res);
      }
      // an open offer shows the offerer holds what it gives
      // and whoever said yes holds what was asked for
      const o = vw.offer;
      const holds = (q, cards) => { if (q === me || !cards) return; for (let r = 0; r < 5; r++) { const need = cards[r] - known[q][r]; if (need > 0) { const k = Math.min(need, unk[q]); known[q][r] += k; unk[q] -= k; } } };
      if (o) { holds(o.from, o.give); if (o.resp) o.resp.forEach((x, q) => { if (x === true) holds(q, o.get); }); }
      const pool = [];
      for (let r = 0; r < 5; r++) {
        let left = tot - vw.bank[r] - mine[r];
        for (let q = 0; q < n; q++) if (q !== me) left -= known[q][r];
        while (left < 0) { // the tracker claims too many of this kind: turn the biggest claim back into unknown
          let b = -1; for (let q = 0; q < n; q++) if (q !== me && known[q][r] > 0 && (b < 0 || known[q][r] > known[b][r])) b = q;
          if (b < 0) break; known[b][r]--; unk[b]++; left++;
        }
        pool.push(Math.max(0, left));
      }
      // unknown counts must match the pool exactly (they do when the bank and counts are consistent)
      let diff = sum(pool) - sum(unk);
      for (let q = 0; q < n && diff !== 0; q++) { if (q === me) continue; if (diff > 0) { unk[q] += diff; diff = 0; } else { const k = Math.min(unk[q], -diff); unk[q] -= k; diff += k; } }
      const prior = vw.players.map((_, q) => H.prodX(vw, q).map(x => 1 + x / 2));
      // dev cards nobody has shown: all cards - mine - every played card
      const devPool = [], comp = {};
      for (const k in E.DEV) comp[k] = E.DEV[k] + (vw.rules && vw.rules.big ? E.DEV_BIG[k] : 0);
      for (const c of vw.players[me].dev) comp[c]--;
      vw.players.forEach((P, q) => {
        const pl = vw.stats && vw.stats[q] && vw.stats[q].play;
        if (pl) for (const k of ['K', 'R', 'P', 'M']) comp[k] -= pl[k] || 0; else comp.K -= P.knights || 0;
      });
      for (const k in comp) for (let i = 0; i < Math.max(0, comp[k]); i++) devPool.push(k);
      const unseenDev = vw.players.reduce((a, P, q) => a + (q === me ? 0 : (Array.isArray(P.dev) ? P.dev.length : P.dev)), 0) + (Array.isArray(vw.deck) ? vw.deck.length : vw.deck);
      while (devPool.length > unseenDev) devPool.splice(devPool.indexOf('K') >= 0 ? devPool.indexOf('K') : 0, 1);
      while (devPool.length < unseenDev) devPool.push('K');
      return { known, unk, pool, prior, devPool };
    }
    function cloneW(st) { // a copy the engine may change freely (own arrays for everything it writes)
      return {
        ...st,
        players: st.players.map(P => ({ ...P, res: Array.isArray(P.res) ? P.res.slice() : P.res, dev: Array.isArray(P.dev) ? P.dev.slice() : P.dev, fresh: Array.isArray(P.fresh) ? P.fresh.slice() : P.fresh })),
        vOwner: st.vOwner.slice(), vLevel: st.vLevel.slice(), eOwner: st.eOwner.slice(), bank: st.bank.slice(),
        longest: { ...st.longest }, army: { ...st.army }, roadLen: (st.roadLen || []).slice(),
        deck: Array.isArray(st.deck) ? st.deck.slice() : st.deck, log: [], offered: (st.offered || []).slice(), rolls: (st.rolls || []).slice(),
        build: st.build ? { queue: st.build.queue.slice() } : st.build, discard: st.discard ? { ...st.discard } : st.discard,
        stats: null, hist: null, histVp: null,
      };
    }
    // one world: the seat view with every hidden thing dealt from the beliefs
    function sampleWorld(vw, me, B, rng) {
      const s = cloneW(vw), n = s.players.length;
      s.seed = (Math.floor(rng() * 2147483647) | 0) || 7;
      const pool = B.pool.slice(), order = [];
      for (let q = 0; q < n; q++) if (q !== me) order.push(q);
      for (let i = order.length - 1; i > 0; i--) { const j = Math.floor(rng() * (i + 1)); [order[i], order[j]] = [order[j], order[i]]; }
      order.forEach((q, i) => {
        const P = s.players[q], h = B.known[q].slice(), last = i === order.length - 1;
        for (let k = 0; k < B.unk[q]; k++) {
          let tw = 0; for (let r = 0; r < 5; r++) tw += pool[r] * (last ? 1 : B.prior[q][r]);
          if (tw <= 0) break;
          let x = rng() * tw, r = 0;
          for (; r < 4; r++) { const wr = pool[r] * (last ? 1 : B.prior[q][r]); if (x < wr) break; x -= wr; }
          while (!pool[r]) r = (r + 1) % 5;
          pool[r]--; h[r]++;
        }
        P.res = h;
      });
      const dp = B.devPool.slice();
      for (let i = dp.length - 1; i > 0; i--) { const j = Math.floor(rng() * (i + 1)); [dp[i], dp[j]] = [dp[j], dp[i]]; }
      for (const q of order) {
        const P = s.players[q];
        if (Array.isArray(P.dev)) continue; // full state (test only)
        const nd = P.dev, nf = P.fresh;
        P.dev = dp.splice(0, nd); P.fresh = P.dev.slice(0, nf); P.vpCards = P.dev.filter(c => c === 'V').length;
      }
      if (!Array.isArray(s.deck)) s.deck = dp.splice(0, s.deck);
      return s;
    }

    // ---------------------------------------------------------------- search
    function tryApply(s, p, a) { try { return E.apply(s, p, a); } catch (e) { return null; } }
    const clampV = v => Math.max(-Q.CLAMP * 10, Math.min(Q.CLAMP, v));
    // the score of a line: my evaluation minus the best opponent's (each capped so a sampled win can't swamp the average)
    function lineScore(s, me, w, look) { // look = H.look(s), if known
      if (!look) look = H.look(s);
      let opp = -1e9;
      let tot = 0;
      for (let q = 0; q < s.players.length; q++) if (q !== me) { const v = clampV(H.evalX(s, q, w, { endTurn: true, look })); tot += v; opp = Math.max(opp, v); }
      if (Q.MEANW) opp = (1 - Q.MEANW) * opp + Q.MEANW * tot / (s.players.length - 1);
      return clampV(H.evalX(s, me, w, { endTurn: true, look })) - Q.OPPW * opp;
    }
    function avgRoll(s) { for (let i = 0; i < s.players.length; i++) { const pr = H.prodX(s, i), R = s.players[i].res; for (let r = 0; r < 5; r++) R[r] += pr[r] / 36; } } // one average roll for every seat
    function cheapTurn(s, q, w) { // an opponent's turn in a world: expected dice, then build what it can afford
      const pr = H.prodX(s, q), P = s.players[q];
      if (Q.INC) avgRoll(s); else for (let r = 0; r < 5; r++) P.res[r] += pr[r] / 36;
      s.turn = q; s.phase = 'main'; s.offer = null; s.devUsed = false;
      for (let guard = 0; guard < 4 && s.phase === 'main'; guard++) {
        let a = null;
        if (canPay(P.res, COST.city) && E.citiesLeft(s, q)) { let bv = -1, bs = -1; for (let v = 0; v < s.vOwner.length; v++) if (s.vOwner[v] === q && s.vLevel[v] === 1) { const x = H.spotProd(s, v, w); if (x > bs) { bs = x; bv = v; } } if (bv >= 0) a = { t: 'city', v: bv }; }
        if (!a && canPay(P.res, COST.settle) && E.settlesLeft(s, q)) { let bv = -1, bs = -1; for (const v of E.legalSettles(s, q)) { const x = H.spotProd(s, v, w); if (x > bs) { bs = x; bv = v; } } if (bv >= 0) a = { t: 'settle', v: bv }; }
        if (!a && canPay(P.res, COST.dev) && s.deck.length) a = { t: 'buy' };
        if (!a || !tryApply(s, q, a)) break;
      }
    }
    // ---- value net (phase 2): my win chance from the net, as Hard-score-sized units (NETK per 100%)
    let netW = null, openW = false, bigW = null, bigOpen = false, wName = '', oName = '', lastCh = null, qSink = null, probe = null; // probe: experiments only (tools/v4)
    const netOther = {}; // Node only: other weights by name (knob w<name>, file nets/<name>-w.js), for arena and training leagues
    function namedNet(name) {
      if (!node) return false;
      if (!(name in netOther)) { // a missing or broken file stops the run: playing on with another net would make an arena result a lie
        try { netOther[name] = NET.loadW(require(require('path').join(__dirname, '..', 'nets', name + '-w.js'))); } catch (e) { throw new Error(`Expert: net "${name}" (nets/${name}-w.js) can't be loaded: ${e.message}`); }
      }
      return netOther[name];
    }
    const isBig = st => !!(st.rules && st.rules.big);
    // the opening net, if there is one for this table: the knob's (Node only), else the one inside the shipped weights file
    function openModel(st) { const M = NET && (oName ? namedNet(oName) : Q.OPENNET && Q.NET > 0 && (isBig(st) ? Q.BIGNET && bigNet() && bigOpen : ownNet() && openW)); return M && NET.covers(st, M) ? M : null; }
    function netModel(st) { // the value net for this table
      return wName ? namedNet(wName) : isBig(st) ? Q.BIGNET && bigNet() : ownNet();
    }
    function bigNet() { // the 5-6 player net; the page loads its file only when such a table needs it, so "not there" is asked again
      if (bigW) return bigW;
      const f = NETBIG && NETBIG(); if (!f) return false;
      bigW = NET.loadW(f); bigOpen = f.open ? NET.loadW(f.open) : false;
      return bigW;
    }
    function openPart(st, me) { // which setup picks the opening net makes (OPENPART: 0 all, 1 towns, 2 roads, 3 the first town)
      const town = st.sub === 'settle';
      return !Q.OPENPART || (Q.OPENPART === 2 ? !town : town && (Q.OPENPART === 1 || !st.vOwner.includes(me)));
    }
    function ownNet() {
      if (netW !== null) return netW;
      try { const f = NETW(); netW = f ? NET.loadW(f) : false; openW = f && f.open ? NET.loadW(f.open) : false; } catch (e) { netW = openW = false; }
      return netW;
    }
    const useNet = s => { const M = Q.NET > 0 && NET && netModel(s); return M && NET.covers(s, M) && M; };
    const oneHot = (n, k) => { const a = new Float64Array(n); a[k] = 1; return a; };
    let rec = null; // the last net input, overwritten by the next one
    function chances(s, me, est, turnSeat, look) { rec = NET.encode(s, me, est, turnSeat, look, rec); return NET.forward(rec, netModel(s)); }
    const allKnown = s => s.players.map(P => ({ k: P.res, u: 0 }));
    function netValue(s, me, turnSeat, look) { // s = a sampled world after my line: opponents' hands are the sampled ones (as card-count estimates)
      const est = s.players.map(P => ({ k: Array.isArray(P.res) ? P.res : [0, 0, 0, 0, 0], u: Array.isArray(P.res) ? 0 : P.res }));
      const ch = chances(s, me, est, turnSeat == null ? me : turnSeat, look);
      lastCh = ch;
      // 'log': NETK x log(chance) is on the same scale as v1's score (Hard's evalX softmax fits ~NETK evalX per log unit),
      // so it blends with it; 'lin': NETK x chance (win-only utility)
      return Q.NETF === 'log' ? Q.NETKL * Math.log(Math.max(1e-6, ch[0])) : Q.NETK * ch[0];
    }
    function playLineNet(world, me, w, pl) { // the same line, scored by the net (a bought card is really drawn from the sampled deck)
      let s = lineState = cloneW(world);
      for (const t of pl.tr) { s = tryApply(s, me, t); if (!s) return null; }
      if (pl.a.t !== 'end') { s = tryApply(s, me, pl.a); if (!s) return null; }
      const log = Q.NETF === 'log';
      const n = s.players.length;
      if (s.winner === me) { lastCh = oneHot(n, 0); return log ? Q.CLAMP * 2 : Q.NETK; }
      if (Q.NETNOW) { // the net judges the table as my turn ends (the next seat about to roll), as in its training positions
        const look = H.look(s), v = netValue(s, me, (me + 1) % n, look);
        return Q.NET >= 1 ? v : Q.NET * v + (1 - Q.NET) * lineScore(s, me, w, look);
      }
      for (let j = 1; j < n; j++) { const q = (me + j) % n; cheapTurn(s, q, w); if (s.winner === q) { lastCh = oneHot(n, j); return log ? Q.NETKL * Math.log(1e-3) : 0; } }
      if (!Q.INC) { const P = s.players[me], pr = H.prodX(s, me); for (let r = 0; r < 5; r++) P.res[r] += pr[r] / 36; }
      const look = H.look(s), v = netValue(s, me, me, look);
      return Q.NET >= 1 ? v : Q.NET * v + (1 - Q.NET) * lineScore(s, me, w, look);
    }
    // ---- real look-ahead (v4 phase 1, switch roll): the round is played by the real rules with real dice (sevens,
    // discards, robber, steals) and a fast rule for every seat, up to my next roll, where the net judges the table
    const DICE = []; // DICE[k] = a dice seed whose next roll is the k-th of the 36 (d1, d2) pairs
    function diceSeeds() {
      for (let sd = 1, left = 36; left; sd++) { const o = { seed: sd }, a = Math.floor(E.rnd(o) * 6), b = Math.floor(E.rnd(o) * 6), k = a * 6 + b; if (DICE[k] === undefined) { DICE[k] = sd; left--; } }
      return DICE;
    }
    // dice for W worlds x R rolls: per roll each block of 36 worlds sees every pair once (far less noise than free dice)
    function dicePlan(W, R, rng) {
      if (!DICE.length) diceSeeds();
      const out = Array.from({ length: W }, () => new Array(R));
      for (let j = 0; j < R; j++) for (let b = 0; b < W; b += 36) {
        const o = Array.from({ length: 36 }, (_, i) => i);
        for (let i = 35; i > 0; i--) { const x = Math.floor(rng() * (i + 1)); [o[i], o[x]] = [o[x], o[i]]; }
        for (let i = 0; i < 36 && b + i < W; i++) out[b + i][j] = DICE[o[i]];
      }
      return out;
    }
    // 5-6 players: after each turn every other seat may build once more (phase 'build', no trades or cards), in turn order
    const canGoOn = (s, q) => s.phase === 'main' || (s.phase === 'build' && s.build.queue[0] === q);
    function buildPhase(s, w) {
      for (let guard = 0; s.phase === 'build' && guard < 12; guard++) {
        const q = s.build.queue[0];
        fastBuild(s, q, w);
        if (s.phase === 'build' && s.build.queue[0] === q && !tryApply(s, q, { t: 'end' })) return;
      }
    }
    function hardBuild(s, q, w) { // Hard's builds (its evaluation of every affordable build + its bank trades), no offers
      for (let guard = 0; guard < 5 && canGoOn(s, q); guard++) {
        const dOpp = H.distFrom(s, o => o !== q);
        let best = null, bs = H.evalX(s, q, w, { endTurn: true, dOpp }) + X.EPS;
        for (const pl of H.hardCandidates(s, q, s.phase === 'build')) { const v = H.scorePlan(s, q, w, pl, dOpp); if (v > bs) { bs = v; best = pl; } }
        if (!best) return;
        for (const t of best.tr) if (!tryApply(s, q, t)) return;
        if (!tryApply(s, q, best.a)) return;
      }
    }
    function fastBuild(s, q, w) { // builds by a fast rule: city, town, a road to a corner two or less away, card; bank trades for points only
      if (Q.POLICY === 'hard') return hardBuild(s, q, w);
      const P = s.players[q], trades = s.phase === 'build' ? () => null : H.tradesFor;
      for (let guard = 0; guard < 6 && canGoOn(s, q); guard++) {
        let a = null, tr = null;
        if (E.citiesLeft(s, q) && (tr = canPay(P.res, COST.city) ? [] : trades(s, q, COST.city))) { let bs = -1; for (let v = 0; v < s.vOwner.length; v++) if (s.vOwner[v] === q && s.vLevel[v] === 1) { const x = H.spotProd(s, v, w); if (x > bs) { bs = x; a = { t: 'city', v }; } } }
        let spots = null;
        if (!a && E.settlesLeft(s, q)) {
          spots = E.legalSettles(s, q);
          if (spots.length && (tr = canPay(P.res, COST.settle) ? [] : trades(s, q, COST.settle))) { let bs = -1; for (const v of spots) { const x = H.spotProd(s, v, w); if (x > bs) { bs = x; a = { t: 'settle', v }; } } }
          if (!a && !spots.length && canPay(P.res, COST.road)) { const e = roadTo(s, q, w); if (e >= 0) { a = { t: 'road', e }; tr = []; } }
        }
        if (!a && canPay(P.res, COST.dev) && s.deck.length) { a = { t: 'buy' }; tr = []; }
        if (!a) return;
        for (const t of tr) if (!tryApply(s, q, t)) return;
        if (!tryApply(s, q, a)) return;
      }
    }
    function roadTo(s, q, w) { // the first road toward the best open corner at most 2 roads away
      if (!E.roadsLeft(s, q)) return -1;
      const g = E.geo(s), d = H.distFrom(s, o => o === q); let best = -1, bs = -1;
      for (let v = 0; v < d.length; v++) { if (d[v] < 1 || d[v] > 2 || !E.farEnough(s, v)) continue; const x = H.spotProd(s, v, w) / d[v]; if (x > bs) { bs = x; best = v; } }
      if (best < 0) return -1;
      for (const e of g.V[best].edges) {
        if (s.eOwner[e] >= 0) continue;
        const u = g.E[e].v[0] === best ? g.E[e].v[1] : g.E[e].v[0];
        if (d[best] === 1 ? E.roadOk(s, q, e) : d[u] === 1) {
          if (d[best] === 1) return e;
          for (const f of g.V[u].edges) if (f !== e && E.roadOk(s, q, f)) return f;
        }
      }
      return -1;
    }
    function fastTurn(s, q, w, dice, noKnight) { // one whole turn by the real rules; true when the game goes on
      if (!noKnight && !s.devUsed && E.playable(s, q, 'K') > 0) { if (!tryApply(s, q, { t: 'play', card: 'K' })) return false; if (s.phase === 'robber') tryApply(s, q, H.hardRobber(s, q)); }
      if (s.phase === 'over') return false;
      s.dseed = dice;
      tryApply(s, q, { t: 'roll' });
      return finishTurn(s, q, w);
    }
    function finishTurn(s, q, w) { // the rest of q's turn after its roll (discards, robber, builds, end)
      for (let guard = 0; s.phase === 'discard' && guard < 8; guard++) { const p = E.actors(s)[0]; if (!tryApply(s, p, H.hardDiscard(s, p))) return false; }
      if (s.phase === 'robber') tryApply(s, q, H.hardRobber(s, q));
      if (s.phase === 'main') fastBuild(s, q, w);
      if (s.phase === 'main') tryApply(s, q, { t: 'end' });
      if (s.phase === 'build') buildPhase(s, w);
      return s.phase === 'roll';
    }
    // one line: { p: my win chance at my next roll (ROUNDS 2: the one after), h: Hard's score there }.
    // pl.a: a build, 'end', a card play, a robber move, or 'roll' (= roll without a knight first)
    function playRound(world, me, w, pl, dice) {
      let s = cloneW(world);
      const n = s.players.length, a = pl.a, roll = a.t === 'roll', trade = a.t === 'swap' || a.t === 'keep', extra = s.phase === 'build'; // extra: my build after someone else's turn (5-6 players)
      if (trade) { // a.q gives a.give to a.p for a.get (or nobody does); then the turn goes on
        s.phase = 'main'; s.offer = null;
        if (a.t === 'swap') { const A = s.players[a.q].res, C = s.players[a.p].res; if (!canPay(A, a.give) || !canPay(C, a.get)) return null; for (let r = 0; r < 5; r++) { A[r] += a.get[r] - a.give[r]; C[r] += a.give[r] - a.get[r]; } }
      }
      for (const t of pl.tr) { s = tryApply(s, me, t); if (!s) return null; }
      if ((a.t !== 'end' || extra) && !roll && !trade) { s = tryApply(s, me, a); if (!s) return null; }
      if (s.phase === 'discard' || s.turn !== me) finishTurn(s, s.turn, w); // I discarded: the player who rolled the 7 goes on
      if (s.phase === 'robber') tryApply(s, me, H.hardRobber(s, me));
      for (let guard = 0; s.phase === 'roads' && guard < 3; guard++) tryApply(s, me, H.hardRoads(s, me));
      if (s.phase === 'main') { if (Q.ROLLGO && a.t !== 'end') fastBuild(s, me, w); if (s.phase === 'main') tryApply(s, me, { t: 'end' }); if (s.phase === 'build') buildPhase(s, w); }
      else if (s.phase === 'roll' && s.turn === me && !extra) fastTurn(s, me, w, dice[0], true); // a move before my own roll
      const rounds = Q.ROUNDS == null ? 1 : Q.ROUNDS;
      if (rounds) for (let j = 1, seen = 0; s.phase === 'roll'; j++) { if (s.turn === me && ++seen >= rounds) break; if (!fastTurn(s, s.turn, w, dice[j])) break; }
      if (s.phase === 'over') return s.winner === me ? { p: 1, h: Q.CLAMP * 2, ch: oneHot(n, 0) } : { p: 0, h: -Q.CLAMP, ch: oneHot(n, (s.winner - me + n) % n) };
      if (s.phase !== 'roll' || (rounds && s.turn !== me)) return null; // stuck line: should not happen
      if (rounds && E.vp(s, me) >= s.rules.vp) return { p: 1, h: Q.CLAMP * 2, ch: oneHot(n, 0) }; // points gained on another's turn win at my roll
      const look = H.look(s); netValue(s, me, s.turn, look);
      return { p: lastCh[0], h: Q.NET < 1 ? lineScore(s, me, w, look) : 0, ch: lastCh };
    }
    function searchRound(vw, me, rng, K, B, cands, w, deadline, raw) { // raw: experiments only, gets every line
      if (Q.SH && !raw && cands.length > 3) return searchHalving(vw, me, rng, K, B, cands, w, deadline);
      const W = Math.max(1, Math.round(K.budget / cands.length)), n = vw.players.length, dice = dicePlan(W, n * (Q.ROUNDS || 1) + 1, rng);
      const p = cands.map(() => 0), h = cands.map(() => 0), qs = qSink ? cands.map(() => new Float64Array(n)) : null; let k = 0; // qs: training only, every seat's chance (search value target)
      for (; k < W; k++) {
        if (k > 0 && deadline && now() > deadline) break;
        const world = sampleWorld(vw, me, B, rng);
        cands.forEach((c, i) => { const x = playRound(world, me, w, c, dice[k]); if (raw) raw(k, i, x); if (!x) p[i] = -1e9; else { p[i] += x.p; h[i] += x.h; if (qs) for (let j = 0; j < n; j++) qs[i][j] += x.ch[j]; } });
      }
      // the chance is averaged first and only then put on Hard's scale: averaging logs would overrate a few bad rolls
      return cands.map((c, i) => ({ c, v: p[i] < 0 ? -1e9 : Q.NET * Q.NETKL * Math.log(Math.max(1e-6, p[i] / k)) + (1 - Q.NET) * h[i] / k, q: qs && p[i] >= 0 ? Array.from(qs[i], x => x / k) : null }));
    }
    function searchHalving(vw, me, rng, K, B, cands, w, deadline) { // the same lines in all, but more of them on the plans that look good
      const n = vw.players.length, st = cands.map(c => ({ c, p: 0, h: 0, k: 0, v: 0, qs: qSink ? new Float64Array(n) : null })), stages = Math.max(1, Math.ceil(Math.log2(cands.length / 2)));
      const score = x => (x.p < 0 ? -1e9 : Q.NET * Q.NETKL * Math.log(Math.max(1e-6, x.p / x.k)) + (1 - Q.NET) * x.h / x.k);
      let alive = st.slice(), late = false;
      for (let g = 0; g < stages && !late; g++) {
        const W = Math.max(1, Math.round(K.budget / stages / alive.length)), dice = dicePlan(W, n * (Q.ROUNDS || 1) + 1, rng);
        for (let k = 0; k < W; k++) {
          if ((g || k) && deadline && now() > deadline) { late = true; break; }
          const world = sampleWorld(vw, me, B, rng);
          for (const x of alive) { const y = playRound(world, me, w, x.c, dice[k]); x.k++; if (!y) x.p = -1e9; else { x.p += y.p; x.h += y.h; if (x.qs) for (let j = 0; j < n; j++) x.qs[j] += y.ch[j]; } }
        }
        for (const x of alive) x.v = score(x);
        if (g < stages - 1 && !late) { alive.sort((a, b) => b.v - a.v); for (const x of alive.splice(Math.ceil(alive.length / 2))) x.v = Math.max(-1e9, x.v - 1e4); }
      }
      return st.map(x => ({ c: x.c, v: x.v, q: x.qs && x.p >= 0 ? Array.from(x.qs, y => y / x.k) : null }));
    }
    // a swap against no swap by the look-ahead, same worlds and dice: change in every seat's chance (relative to me)
    function swapDelta(vw, me, B, rng, q, p, give, get, W, rows) { // rows: every line's change is put in it too
      const n = vw.players.length, w = AI.weights(vw, 'hard'), dice = dicePlan(W, n + 1, rng), d = new Float64Array(n), keep = { a: { t: 'keep' }, tr: [] }, swap = { a: { t: 'swap', q, p, give, get }, tr: [] };
      let k = 0;
      for (let i = 0; i < W; i++) {
        if (cutoff && now() > cutoff) { if (k < W / 2) return null; break; } // out of time (slow phone): too few lines = no trade
        const world = sampleWorld(vw, me, B, rng), b = playRound(world, me, w, swap, dice[i]); if (!b) continue;
        const a = playRound(world, me, w, keep, dice[i]); if (!a) continue;
        for (let j = 0; j < n; j++) d[j] += b.ch[j] - a.ch[j];
        if (rows) rows.push(Array.from({ length: n }, (_, j) => b.ch[j] - a.ch[j]));
        k++;
      }
      return k ? d.map(x => x / k) : null;
    }
    function playLine(world, me, w, pl, inBuild) {
      if (!inBuild && useNet(world)) return playLineNet(world, me, w, pl);
      let s = lineState = cloneW(world), bonus = 0;
      for (const t of pl.tr) { s = tryApply(s, me, t); if (!s) return null; }
      if (pl.a.t === 'buy') { const P = s.players[me]; for (let r = 0; r < 5; r++) { P.res[r] -= COST.dev[r]; s.bank[r] += COST.dev[r]; } bonus = H.devEV(s); }
      else if (pl.a.t !== 'end') { s = tryApply(s, me, pl.a); if (!s) return null; }
      if (s.winner === me) return Q.CLAMP * 2;
      const n = s.players.length;
      if (!inBuild) for (let j = 1; j < n; j++) { const q = (me + j) % n; cheapTurn(s, q, w); if (s.winner === q) return lineScore(s, me, w) + bonus; }
      const P = s.players[me], pr = H.prodX(s, me); for (let r = 0; r < 5; r++) P.res[r] += pr[r] / 36;
      return lineScore(s, me, w) + bonus;
    }
    // Sampled worlds often repeat (few unknown cards, few ways to deal them). A turn line reads nothing of a world but
    // the hands, the dev cards and the deck cards it draws (no dice, no steals), so in a world that matches an earlier one
    // in all of those it would do and score exactly the same: remember instead of replaying. One of these per decision.
    let lineState = null; // the copy the last line was played on
    function lineMemo(me, w, inBuild) {
      const done = new Map(); // line -> [{ world, drew, v, ch }]
      const same = (a, b) => { if (a.length !== b.length) return false; for (let i = 0; i < a.length; i++) if (a[i] !== b[i]) return false; return true; };
      const alike = (a, b, drew) => {
        if (a.deck.length !== b.deck.length) return false;
        for (let q = 0; q < a.players.length; q++) if (!same(a.players[q].res, b.players[q].res) || !same(a.players[q].dev, b.players[q].dev)) return false;
        for (let i = a.deck.length - drew; i < a.deck.length; i++) if (a.deck[i] !== b.deck[i]) return false; // drawn from the end
        return true;
      };
      return (world, pl) => {
        let list = done.get(pl); if (!list) done.set(pl, list = []);
        for (const x of list) if (alike(x.world, world, x.drew)) { lastCh = x.ch; return x.v; }
        const v = playLine(world, me, w, pl, inBuild);
        if (v !== null) list.push({ world, drew: world.deck.length - lineState.deck.length, v, ch: lastCh });
        return v;
      };
    }
    // average score of each candidate over W sampled worlds (common worlds for all candidates)
    function search(vw, me, rng, K, B, cands, playFn, deadline) {
      const W = Math.max(1, Math.round(K.budget / cands.length)), tot = cands.map(() => 0), seen = cands.map(() => 0);
      const qs = qSink ? cands.map(() => null) : null; // training only: the net's chances at each line's end (search value target)
      for (let k = 0; k < W; k++) {
        if (k > 0 && deadline && now() > deadline) break; // page safety net: best move so far
        const world = sampleWorld(vw, me, B, rng);
        cands.forEach((c, i) => {
          lastCh = null;
          const v = playFn(world, c);
          if (v !== null) { tot[i] += v; seen[i]++; if (qs && lastCh) { if (!qs[i]) qs[i] = { s: new Float64Array(lastCh.length), k: 0 }; for (let j = 0; j < lastCh.length; j++) qs[i].s[j] += lastCh[j]; qs[i].k++; } }
        });
      }
      // a line the engine refused counts as impossible (my own moves are legal in every world or in none)
      const most = Math.max(...seen);
      return cands.map((c, i) => ({ c, v: seen[i] && seen[i] === most ? tot[i] / seen[i] : -1e9, q: qs && qs[i] ? Array.from(qs[i].s, x => x / qs[i].k) : null }));
    }
    function pickSlip(scored, K, rng) { // max difficulty: the best; with slip, sometimes a close 2nd/3rd
      scored.sort((a, b) => b.v - a.v);
      if (!K.slip || scored.length < 2 || rng() >= K.slip) return scored[0].c;
      const alt = scored.slice(1, 3).filter(x => x.v > -1e5), ws = alt.map(x => Math.exp(-(scored[0].v - x.v) / 4));
      let t = rng() * ws.reduce((a, b) => a + b, 0);
      for (let i = 0; i < alt.length; i++) { if (t < ws[i]) return alt[i].c; t -= ws[i]; }
      return scored[0].c;
    }
    const now = () => (typeof performance !== 'undefined' ? performance.now() : Date.now());

    // ---------------------------------------------------------------- the turn
    function onePlyBest(s, me, w) { // Hard's one-ply value of my best turn plan in s (ending included)
      const dOpp = H.distFrom(s, o => o !== me);
      let best = H.evalX(s, me, w, { endTurn: true, dOpp });
      for (const pl of H.hardCandidates(s, me, false)) best = Math.max(best, H.scorePlan(s, me, w, pl, dOpp));
      return best;
    }
    function devStep(vw, me, w) {
      if (vw.devUsed) return null;
      const P = vw.players[me], has = k => E.playable(vw, me, k) > 0;
      if (has('K')) { // Hard's knight rule: my tile is blocked, or it wins the army
        const myOnRobber = E.geo(vw).hexVerts[vw.robber].some(v => vw.vOwner[v] === me);
        const armyGain = P.knights + 1 >= 3 && P.knights + 1 > vw.army.size && vw.army.p !== me;
        if (myOnRobber || armyGain) return { t: 'play', card: 'K' };
      }
      if (vw.phase !== 'main') return null;
      const pl0 = H.plans(vw, me, w, 'hard');
      if (has('R') && pl0.tgt && pl0.tgt.path.len > 0 && E.roadsLeft(vw, me) >= 1) return { t: 'play', card: 'R' };
      if (!has('M') && !has('P')) return null;
      const base = onePlyBest(vw, me, w);
      let best = null, bv = base;
      const drop = (s, c) => { const D = s.players[me].dev; D.splice(D.indexOf(c), 1); };
      if (has('M')) { // exact: every card of a kind outside the bank and my hand is in someone else's hand
        const tot = TOTAL(vw);
        for (let r = 0; r < 5; r++) {
          const got = tot - vw.bank[r] - P.res[r]; if (got <= 0) continue;
          const s = H.cloneLite(vw); s.players[me].res[r] += got; drop(s, 'M');
          const v = onePlyBest(s, me, w); if (v > bv) { bv = v; best = { t: 'play', card: 'M', r1: r }; }
        }
      }
      if (has('P')) {
        for (let r1 = 0; r1 < 5; r1++) for (let r2 = r1; r2 < 5; r2++) {
          if (vw.bank[r1] < 1 + (r1 === r2 ? 1 : 0) || vw.bank[r2] < 1) continue;
          const s = H.cloneLite(vw); s.players[me].res[r1]++; s.players[me].res[r2]++; s.bank[r1]--; s.bank[r2]--; drop(s, 'P');
          const v = onePlyBest(s, me, w); if (v > bv) { bv = v; best = { t: 'play', card: 'P', r1, r2 }; }
        }
      }
      return best;
    }
    function cardPlays(vw, me, w) { // the card plays worth a look: knight, roads, the best 2 monopolies and 3 Year of Plenty picks by Hard's one-ply value
      const P = vw.players[me], out = [], has = k => E.playable(vw, me, k) > 0;
      if (has('K')) out.push({ t: 'play', card: 'K' });
      if (has('R') && E.roadsLeft(vw, me) > 0 && E.legalRoads(vw, me).length) out.push({ t: 'play', card: 'R' });
      const best = (list, k) => list.sort((a, b) => b.v - a.v).slice(0, k).forEach(x => out.push(x.a));
      if (has('M')) {
        const l = [];
        for (let r = 0; r < 5; r++) { const got = TOTAL(vw) - vw.bank[r] - P.res[r]; if (got <= 0) continue; const s = H.cloneLite(vw); s.players[me].res[r] += got; l.push({ a: { t: 'play', card: 'M', r1: r }, v: onePlyBest(s, me, w) }); }
        best(l, 2);
      }
      if (has('P')) {
        const l = [];
        for (let r1 = 0; r1 < 5; r1++) for (let r2 = r1; r2 < 5; r2++) {
          if (vw.bank[r1] < 1 + (r1 === r2 ? 1 : 0) || vw.bank[r2] < 1) continue;
          const s = H.cloneLite(vw); s.players[me].res[r1]++; s.players[me].res[r2]++; s.bank[r1]--; s.bank[r2]--; l.push({ a: { t: 'play', card: 'P', r1, r2 }, v: onePlyBest(s, me, w) });
        }
        best(l, 3);
      }
      return out;
    }
    function discardMove(vw, me, rng, K, B, deadline) { // Hard's discard, or the best of the 6 hands Hard likes most by the look-ahead
      const hard = H.hardDiscard(vw, me);
      if (!(Q.ROLL && Q.ROLLDISC && useNet(vw))) return hard;
      const w = AI.weights(vw, 'hard'), R = vw.players[me].res, k = vw.discard[me], list = [], out = zeros();
      (function deal(r, left) {
        if (r === 5) { if (!left) list.push({ cards: out.slice(), v: H.handValue(vw, me, R.map((c, i) => c - out[i]), w, false) }); return; }
        for (let c = 0; c <= Math.min(left, R[r]); c++) { out[r] = c; deal(r + 1, left - c); }
        out[r] = 0;
      })(0, k);
      const key = hard.cards.join(), top = list.filter(x => x.cards.join() !== key).sort((a, b) => b.v - a.v).slice(0, 5);
      const cands = [hard].concat(top.map(x => ({ t: 'discard', cards: x.cards }))).map(a => ({ a, tr: [] }));
      return cands.length === 1 ? hard : pickSlip(searchRound(vw, me, rng, K, B(), cands, w, deadline), K, rng).a;
    }
    function rollMove(vw, me, rng, K, B, deadline) { // knight before the roll, or keep it
      if (vw.devUsed || E.playable(vw, me, 'K') < 1) return { t: 'roll' };
      const kn = { t: 'play', card: 'K' };
      if (!(Q.ROLL && Q.ROLLKN && useNet(vw))) return kn;
      const sc = searchRound(vw, me, rng, K, B, [{ a: kn, tr: [] }, { a: { t: 'roll' }, tr: [] }], AI.weights(vw, 'hard'), deadline);
      return pickSlip(sc, K, rng).a;
    }
    function noBuildMove(vw, me, w) { // Hard's move when nothing is worth building: ask for a missing card, or a better swap
      const P = vw.players[me];
      const wish = [{ c: COST.city, ok: E.citiesLeft(vw, me) && vw.vOwner.some((o, v) => o === me && vw.vLevel[v] === 1) }, { c: COST.settle, ok: E.settlesLeft(vw, me) && E.legalSettles(vw, me).length }];
      for (const x of wish) if (x.ok) { const o = H.hardOffer(vw, me, w, { c: x.c, tr: [1] }); if (o) return o; }
      if (X.OPP && vw.offers < X.MAXOFF && vw.players.some((Q1, i) => i !== me && cntOf(Q1) > 0)) {
        const made = vw.offered || [], h0 = H.handValue(vw, me, P.res, w, true);
        let bo = null, bg = X.OPP;
        for (let g = 0; g < 5; g++) { if (!P.res[g]) continue; for (let r = 0; r < 5; r++) { if (r === g) continue;
          const give = zeros(), get = zeros(); give[g] = 1; get[r] = 1;
          if (made.includes(E.offerKey(give, get))) continue;
          const h = P.res.slice(); h[g]--; h[r]++; const gain = H.handValue(vw, me, h, w, true) - h0;
          if (gain > bg) { bg = gain; bo = { t: 'offer', give, get }; } } }
        if (bo) return bo;
      }
      return { t: 'end' };
    }
    function mainMove(vw, me, rng, K, B, inBuild, deadline) {
      const w = AI.weights(vw, 'hard'), P = vw.players[me];
      const look = Q.ROLL && (!inBuild || Q.ROLLBUILD) && useNet(vw), cards = look && !inBuild && Q.ROLLDEV && !vw.devUsed;
      if (!inBuild && !cards) { const d = devStep(vw, me, w); if (d) return d; }
      const dOpp = H.distFrom(vw, o => o !== me);
      const all = H.hardCandidates(vw, me, inBuild).map(pl => ({ pl, v: H.scorePlan(vw, me, w, pl, dOpp) }));
      all.push({ pl: { a: { t: 'end' }, tr: [] }, v: H.evalX(vw, me, w, { endTurn: true, dOpp }) + X.EPS, end: true });
      if (!inBuild && sum(P.res) > 7) for (let g = 0; g < 5; g++) { // a plain bank trade to get under the 7-card line
        const k = E.rate(vw, me, g); if (P.res[g] < k) continue;
        for (let r = 0; r < 5; r++) { if (r === g || vw.bank[r] < 1) continue; const a = { t: 'bank', give: g, get: r }, s1 = tryApply(H.cloneLite(vw), me, a); if (s1) all.push({ pl: { a, tr: [] }, v: H.evalX(s1, me, w, { endTurn: true, dOpp }) }); }
      }
      all.sort((a, b) => b.v - a.v);
      const top = all.slice(0, Q.TOP); if (!top.some(x => x.end)) top.push(all.find(x => x.end));
      if (cards) for (const a of cardPlays(vw, me, w)) top.push({ pl: { a, tr: [] } });
      let pl;
      if (top.length === 1) pl = top[0].pl;
      else {
        const sc = look ? searchRound(vw, me, rng, K, B, top.map(x => x.pl), w, deadline)
          : search(vw, me, rng, K, B, top.map(x => x.pl), lineMemo(me, w, inBuild), deadline);
        if (probe) probe({ vw, me, B, w, top: top.map(x => x.pl), sc: sc.slice() });
        pl = pickSlip(sc, K, rng);
        if (qSink) { const x = sc.find(y => y.c === pl); if (x && x.q) qSink(x.q, me, vw); }
      }
      if (pl.a.t === 'end') {
        if (inBuild) return { t: 'end' };
        if (useTrade(vw)) { const see = probe && probe.offers, t0 = see && now(), o = netOffer(vw, me, rng, B); if (see) see(o, now() - t0); if (o) return o; }
        return noBuildMove(vw, me, w);
      }
      if (pl.tr.length) { const o = H.hardOffer(vw, me, w, pl); if (o) return o; return pl.tr[0]; }
      return pl.a;
    }

    // ---------------------------------------------------------------- setup by the net (switch netsetup, phase 3)
    // Each candidate town (Hard's pick + the best few by Hard's spot value) is placed, the rest of the setup is played
    // out by Hard's setup rule for every seat, and the net judges the table at the first roll; the best chance wins.
    // the setup by the opening net: it was trained on tables right after a setup town or road (tools/net-data.js --setup),
    // so each pick is simply made and judged, with nobody's later picks guessed. Towns: only the kind it was trained on (the
    // OPENK best-looking spots and Hard's pick; a spot it never saw could get any score). Each is judged on all 12 forms of the board.
    const OPENK = 10; // = oddOpening in tools/net-data.js
    function openSpots(vw, me, hard) {
      const w = AI.weights(vw, 'hard'), have = AI.prodOf(vw, me), first = have.every(x => x === 0);
      const l = E.setupSpots(vw).map(v => ({ v, s: AI.spotValue(vw, v, w, first ? null : have, 'hard') })).sort((a, b) => b.s - a.s).slice(0, OPENK).map(x => x.v);
      return l.includes(hard.v) ? l : l.concat(hard.v);
    }
    function openForms(s, me, turn, M) { // the net's chance for me, mean over all forms of the board
      const x = NET.encode(s, me, allKnown(s), turn), forms = NET.symmetries(x.tRes.length).hex.length; let p = 0; // 12 on the base board, 4 on the big one
      for (let f = 0; f < forms; f++) p += NET.forward(f ? NET.turned(x, f) : x, M)[0] / forms;
      return p;
    }
    function openPick(vw, world, me, M) { // { best, sc: every pick's chance }
      const hard = H.hardSetup(vw, me), town = vw.sub === 'settle';
      const acts = town ? openSpots(vw, me, hard).map(v => ({ t: 'settle', v })) : E.geo(vw).V[vw.lastV].edges.filter(e => vw.eOwner[e] < 0).map(e => ({ t: 'road', e }));
      let best = hard, bv = -1; const sc = [];
      for (const a of acts) {
        const s = tryApply(cloneW(world), me, a); if (!s) continue;
        const p = openForms(s, me, me, M);
        if (p > bv) { bv = p; best = a; }
        sc.push({ v: p, c: { a } });
      }
      return { best, sc };
    }
    const FINK = 4;
    function openMove(vw, me, rng, B, M) {
      const world = sampleWorld(vw, me, B, rng), r = openPick(vw, world, me, M), V = Q.OPENFIN && vw.sub === 'settle' && !vw.vOwner.includes(me) && useNet(vw);
      if (V && r.sc.length > 1) {
        let bv = -1;
        for (const x of r.sc.slice().sort((a, b) => b.v - a.v).slice(0, FINK)) {
          let s = tryApply(cloneW(world), me, x.c.a);
          for (let g = 0; s && s.phase === 'setup' && g < 40; g++) { const q = E.actors(s)[0]; s = tryApply(s, q, openPick(s, s, q, M).best); }
          if (!s || s.phase !== 'roll') continue;
          x.end = openForms(s, me, s.turn, V);
          if (x.end > bv) { bv = x.end; r.best = x.c.a; }
        }
      }
      if (probe) probe({ open: true, sc: r.sc });
      return r.best;
    }
    function setupChance(s, me) { // play the rest of the setup by Hard's rule, then the net's chance for me at the first roll
      for (let guard = 0; s && s.phase === 'setup' && guard < 40; guard++) { const p = E.actors(s)[0]; s = tryApply(s, p, H.hardSetup(s, p)); }
      if (!s || s.phase !== 'roll') return -1;
      return chances(s, me, allKnown(s), s.turn)[0];
    }
    // opening moves by the look-ahead: place it, finish the setup by Hard's rule, play SETR rounds with real dice, ask the net.
    // Same dice and cards for every option; the better half goes on to the next stage.
    function setupRounds(vw, me, rng, B, acts, deadline) {
      const n = vw.players.length, w = AI.weights(vw, 'hard'), first = sampleWorld(vw, me, B, rng), R = n * Q.SETR;
      let alive = [];
      for (const a of acts) {
        let s = tryApply(cloneW(first), me, a);
        for (let guard = 0; s && s.phase === 'setup' && guard < 40; guard++) { const p = E.actors(s)[0]; s = tryApply(s, p, H.hardSetup(s, p)); }
        if (s && s.phase === 'roll') alive.push({ a, s, p: 0, k: 0 });
      }
      const stages = Math.max(1, Math.ceil(Math.log2(alive.length / 2)) + 1);
      let late = false;
      for (let g = 0; g < stages && alive.length > 1 && !late; g++) {
        const W = Math.max(1, Math.round(Q.SETB / stages / alive.length)), dice = dicePlan(W, R, rng);
        for (let k = 0; k < W; k++) {
          if ((g || k) && deadline && now() > deadline) { late = true; break; }
          const deck = sampleWorld(vw, me, B, rng).deck;
          for (const x of alive) {
            const s = cloneW(x.s); s.deck = deck.slice();
            for (let j = 0; j < R && s.phase === 'roll'; j++) if (!fastTurn(s, s.turn, w, dice[k][j])) break;
            x.k++;
            if (s.phase === 'over') x.p += s.winner === me ? 1 : 0;
            else if (s.phase === 'roll') x.p += chances(s, me, allKnown(s), s.turn, H.look(s))[0];
          }
        }
        alive.sort((a, b) => b.p / b.k - a.p / a.k);
        if (g < stages - 1) alive.length = Math.ceil(alive.length / 2);
      }
      return alive.length ? alive[0].a : null;
    }
    function setupGames(vw, me, rng, B, acts) { // SETJ whole games shared out, the better half going on to the next stage
      const save = [wName, qSink, cutoff], kn = knobs('b8/v3/nocount');
      let alive = acts.map(a => ({ a, w: 0, k: 0 }));
      const total = Q.SETJ, stages = Math.max(1, Math.ceil(Math.log2(alive.length)));
      for (let g = 0; g < stages && alive.length > 1; g++) {
        const W = Math.max(1, Math.round(total / stages / alive.length));
        for (let k = 0; k < W; k++) {
          const world = sampleWorld(vw, me, B, rng), ds = Math.floor(rng() * 2147483647), rs = Math.floor(rng() * 2147483647);
          for (const x of alive) {
            let z = rs, s = cloneW(world); s.dseed = ds;
            const r = () => { z = (z + 0x6d2b79f5) | 0; let t = Math.imul(z ^ (z >>> 15), 1 | z); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
            s = E.apply(s, me, x.a);
            for (let i = 0; s.phase !== 'over' && i < 5000; i++) { const q = E.actors(s)[0]; s = E.apply(s, q, decide(AD.seatView(s, q), q, r, { memory: new Map(), knobs: kn })); }
            x.k++; if (s.winner === me) x.w++;
          }
        }
        alive.sort((a, b) => b.w / b.k - a.w / a.k); alive.length = Math.ceil(alive.length / 2);
      }
      [wName, qSink, cutoff] = save;
      return alive[0].a;
    }
    function netSetupRoad(vw, me, rng, B, deadline) { // switch netroad: the setup road by the same look
      const hard = H.hardSetup(vw, me), opts = E.geo(vw).V[vw.lastV].edges.filter(e => vw.eOwner[e] < 0);
      if (opts.length < 2) return hard;
      if (Q.SETR) return setupRounds(vw, me, rng, B, opts.map(e => ({ t: 'road', e })), deadline) || hard;
      const world = sampleWorld(vw, me, B, rng);
      let best = hard.e, bv = -1;
      for (const e of opts) { if (deadline && bv >= 0 && now() > deadline) break; const v = setupChance(tryApply(cloneW(world), me, { t: 'road', e }), me); if (v > bv + (e === hard.e ? -0.005 : 0)) { bv = v; best = e; } }
      return { t: 'road', e: best };
    }
    function netSetup(vw, me, rng, B, deadline) { // deadline: the page's safety net (best so far)
      const hard = H.hardSetup(vw, me), w = AI.weights(vw, 'hard');
      const have = AI.prodOf(vw, me), first = have.every(x => x === 0);
      const K = Q.NETSETUP >= 2 || Q.SETR ? 10 : Q.SETJ ? 8 : 6;
      const cands = E.setupSpots(vw).map(v => ({ v, s: AI.spotValue(vw, v, w, first ? null : have, 'hard') })).sort((a, b) => b.s - a.s).slice(0, K).map(x => x.v);
      if (!cands.includes(hard.v)) cands.push(hard.v);
      if (Q.SETJ) return setupGames(vw, me, rng, B, cands.map(v => ({ t: 'settle', v })));
      if (Q.SETR) return setupRounds(vw, me, rng, B, cands.map(v => ({ t: 'settle', v })), deadline) || hard;
      const world = sampleWorld(vw, me, B, rng);
      let best = hard.v, bv = -1;
      for (const v of cands) {
        if (deadline && bv >= 0 && now() > deadline) break;
        let s = tryApply(cloneW(world), me, { t: 'settle', v });
        for (let guard = 0; s && s.phase === 'setup' && guard < 40; guard++) { const p = E.actors(s)[0]; s = tryApply(s, p, H.hardSetup(s, p)); }
        if (!s || s.phase !== 'roll') continue;
        const ch = chances(s, me, allKnown(s), s.turn);
        if (ch[0] > bv + (v === hard.v ? -0.005 : 0)) { bv = ch[0]; best = v; } // a small tie edge to Hard's own pick
      }
      return { t: 'settle', v: best };
    }

    // ---------------------------------------------------------------- robber: same search, every seat alike
    function robberMove(vw, me, rng, K, B, T, deadline) {
      const w = AI.weights(vw, 'hard'), g = E.geo(vw), goal = vw.rules.vp;
      const lf = o => { const v = E.publicVP(vw, o) + Math.min(2, (typeof vw.players[o].dev === 'number' ? vw.players[o].dev : vw.players[o].dev.length) * 0.3); return 1 + X.RL * v + (v >= goal - 3 ? X.RN : 0); };
      const grudge = T && T.robbedMe >= 0 ? T.robbedMe : -1;
      const cands = [];
      for (const h of E.robberHexes(vw, me)) {
        const r = vw.hexRes[h], pv = r < 0 ? 0 : E.pips(vw.hexNum[h]) * w[r];
        let s = 0;
        for (const v of g.hexVerts[h]) { const o = vw.vOwner[v]; if (o < 0) continue; s += o === me ? -X.RMINE * pv * vw.vLevel[v] : pv * vw.vLevel[v] * lf(o); }
        const vs = E.victims(vw, me, h);
        if (!vs.length) cands.push({ a: { t: 'robber', h, from: -1 }, v: s, st: 0 });
        const vc = vs.map(o => ({ a: { t: 'robber', h, from: o }, st: X.RSTEAL * lf(o) * Math.min(1, 0.4 + 0.1 * cntOf(vw.players[o])) + (o === grudge ? Q.GRUDGE : 0) }));
        if (Q.ROBV === 'hard' && vc.length) { vc.sort((a, b) => b.st - a.st); vc.length = 1; } // the steal by Hard's rule: leaders and big hands
        for (const c of vc) { c.v = s + c.st; cands.push(c); }
      }
      cands.sort((a, b) => b.v - a.v);
      if (Q.ROB === 'hard') return cands[0].a; // Hard's robber (+ the grudge style's bonus)
      const top = cands.slice(0, Q.TOPR);
      if (top.length === 1) return top[0].a;
      if (Q.ROLL && Q.ROLLROB && useNet(vw)) return pickSlip(searchRound(vw, me, rng, K, B, top.map(c => ({ a: c.a, tr: [] })), w, deadline), K, rng).a;
      // a one-turn look can't see what a lost card costs a big hand later (its 7-risk makes cards look worthless):
      // STEALW adds Hard's steal value back into the search's score
      const bonus = c => (c.a.from === grudge && grudge >= 0 ? Q.GRUDGE : 0) + (Q.STEALW && c.a.from >= 0 ? Q.STEALW * (c.st - (c.a.from === grudge ? Q.GRUDGE : 0)) : 0);
      // ROBNET: the value net's share also in the robber's score (log scale, blended like a turn line)
      const robNet = Q.ROBNET && Q.NET > 0 && Q.NETF === 'log' && useNet(vw);
      const robScore = (s, c) => { const v = lineScore(s, me, w) + bonus(c); return robNet ? Q.NET * netValue(s, me, me) + (1 - Q.NET) * v : v; };
      const scored = search(vw, me, rng, K, B, top, (world, c) => { const s = tryApply(cloneW(world), me, c.a); return s ? (s.winner === me ? Q.CLAMP * 2 : robScore(s, c)) : null; }, deadline);
      return pickSlip(scored, K, rng).a;
    }

    // ---------------------------------------------------------------- trading
    function partnerGain(vw, me, q, give, get, B, rng, w) { // q gives `give`, gets `get`: average gain to q's evaluation
      let t = 0, k = 0;
      for (let i = 0; i < 4; i++) {
        const s = sampleWorld(vw, me, B, rng), R = s.players[q].res;
        if (!canPay(R, give)) continue;
        const before = H.evalX(s, q, w, { endTurn: true });
        for (let r = 0; r < 5; r++) R[r] += get[r] - give[r];
        t += H.evalX(s, q, w, { endTurn: true }) - before; k++;
      }
      return k ? t / k : 0;
    }
    function myGain(vw, me, give, get, w) {
      const s = H.cloneLite(vw), R = s.players[me].res;
      for (let r = 0; r < 5; r++) R[r] += get[r] - give[r];
      return H.evalX(s, me, w, { endTurn: true }) - H.evalX(vw, me, w, { endTurn: true });
    }
    // ---- trading brain (phase 4, switch nettrade): win chances from the net, before and after a swap
    // q gives `give` and gets `get` from p: change in each seat's chance (relative to me), mean over a few sampled worlds
    function tradeDelta(vw, me, B, rng, q, p, give, get, nw) {
      if (Q.ROLL && Q.TRROLL) return swapDelta(vw, me, B, rng, q, p, give, get, 36);
      const n = vw.players.length, d = new Float64Array(n);
      let k = 0;
      for (let i = 0; i < (nw || 3); i++) {
        const s = sampleWorld(vw, me, B, rng), Rq = s.players[q].res, Rp = s.players[p].res;
        if (!canPay(Rq, give) || !canPay(Rp, get)) continue;
        const look = H.look(s); // a swap moves cards only, so the board is read once
        const a = chances(s, me, allKnown(s), vw.turn, look);
        for (let r = 0; r < 5; r++) { Rq[r] += get[r] - give[r]; Rp[r] += give[r] - get[r]; }
        const b = chances(s, me, allKnown(s), vw.turn, look);
        for (let j = 0; j < n; j++) d[j] += b[j] - a[j];
        k++;
      }
      if (!k) return null;
      for (let j = 0; j < n; j++) d[j] /= k;
      return d; // d[(seat - me + n) % n]
    }
    function myNetDelta(vw, me, B, rng, give, get) { // my chance after the swap minus before (my cards only), mean of 2 worlds
      let t = 0;
      for (let i = 0; i < 2; i++) {
        const s = sampleWorld(vw, me, B, rng), R = s.players[me].res, look = H.look(s);
        const a = chances(s, me, allKnown(s), vw.turn, look)[0];
        for (let r = 0; r < 5; r++) R[r] += get[r] - give[r];
        t += chances(s, me, allKnown(s), vw.turn, look)[0] - a;
      }
      return t / 2;
    }
    const leads = (vw, q, me) => E.publicVP(vw, q) > E.publicVP(vw, me);
    const useTrade = vw => Q.NETTRADE && useNet(vw);
    function netAnswer(vw, me, rng, B) { // yes only if my chance rises, and by at least as much as the offerer's
      const o = vw.offer, n = vw.players.length;
      if (!canPay(vw.players[me].res, o.get)) return { t: 'answer', yes: false };
      const d = tradeDelta(vw, me, B, rng, o.from, me, o.give, o.get);
      if (!d) return { t: 'answer', yes: false };
      if (probe) probe({ trade: true, from: o.from, lead: leads(vw, o.from, me), d, more: (W, r, res) => { let v = vw, b = B; if (res) { v = { ...vw, players: vw.players.map((P, i) => ({ ...P, res: res[i].slice() })) }; b = beliefs(v, me, null); } return swapDelta(v, me, b, r, o.from, me, o.give, o.get, W); } }); // res: everybody's real cards
      const says = (x, min) => x[0] > min && x[0] >= x[(o.from - me + n) % n] * (leads(vw, o.from, me) ? Q.TLEAD : 1);
      let yes = says(d, Q.TMIN);
      if (yes && Q.ANS) { const f = swapDelta(vw, me, B, rng, o.from, me, o.give, o.get, 108); yes = !!f && says(f, Q.ANSMIN); }
      return { t: 'answer', yes };
    }
    function netPick(vw, me, rng, B) { // my offer was accepted: the partner who gains least; cancel if all gain more than me
      const o = vw.offer, n = vw.players.length;
      const yes = o.resp.map((r, i) => (r ? i : -1)).filter(i => i >= 0);
      let best = -1, bg = Infinity, mine = 0;
      for (const q of yes) {
        const d = tradeDelta(vw, me, B, rng, me, q, o.give, o.get); if (!d) continue;
        const g = d[(q - me + n) % n] * (leads(vw, q, me) ? Q.TLEAD : 1);
        if (g < bg) { bg = g; best = q; mine = d[0]; }
      }
      if (best < 0 || mine <= Q.TMIN || (mine < bg && !Q.MINE && !Q.PICK)) return { t: 'cancel' };
      return { t: 'deal', with: best };
    }
    // an offer of my own: 1:1, 2:1 or 1:2, scored by my gain x the chance someone takes it (someone who, in the
    // sampled worlds, holds the cards and gains by Hard's evaluation); at most MAXOFF a turn, each offer once
    const phi = x => { const t = 1 / (1 + 0.2316419 * Math.abs(x)), y = Math.exp(-x * x / 2) * 0.3989423 * t * (0.3193815 + t * (-0.3565638 + t * (1.781478 + t * (-1.821256 + t * 1.330274)))); return x > 0 ? 1 - y : y; };
    // MINE: every small offer, tried on every opponent: my gain x the chance that netAnswer (36 noisy lines) says yes
    // OFR: the same inside Expert's own limits
    function mineOffer(vw, me, rng, B) {
      if (vw.offers >= (Q.MINE ? 3 : X.MAXOFF)) return null;
      const made = Q.MINE ? [] : vw.offered || [], sizes = [[1, 1], [2, 1], [1, 2]].concat(Q.MINE ? [[2, 2], [3, 1], [1, 3]] : []);
      const P =vw.players[me], n = vw.players.length, w = AI.weights(vw, 'hard'), worlds = []; for (let i = 0; i < 12; i++) worlds.push(sampleWorld(vw, me, B, rng));
      const judge = (give, get, W) => {
        let ev = 0, left = 1; const l = [];
        for (let q = 0; q < n; q++) {
          if (q === me) continue;
          const has = worlds.filter(s => canPay(s.players[q].res, get)).length / worlds.length; if (!has) continue;
          const rows = [], d = swapDelta(vw, me, B, rng, me, q, give, get, W, rows); if (!d || rows.length < 4) continue;
          const j = (q - me + n) % n, f = E.publicVP(vw, me) > E.publicVP(vw, q) ? Q.TLEAD : 1, sd = g => { const x = rows.map(g), m = x.reduce((a, b) => a + b, 0) / x.length; return Math.sqrt(x.reduce((a, b) => a + (b - m) ** 2, 0) / (x.length - 1) / 36) + 1e-6; };
          const yes = Math.min(phi((d[j] - Q.TMIN) / sd(r => r[j])), phi((d[j] - f * d[0]) / sd(r => r[j] - f * r[0])));
          if (d[0] > 0) l.push({ g: d[0], p: has * yes });
        }
        l.sort((a, b) => b.g - a.g); for (const x of l) { ev += left * x.p * x.g; left *= 1 - x.p; }
        return ev;
      };
      const c = [];
      for (let g = 0; g < 5; g++) for (let r = 0; r < 5; r++) if (g !== r) for (const [kg, kr] of sizes) {
        if (P.res[g] < kg) continue;
        const give = zeros(), get = zeros(); give[g] = kg; get[r] = kr;
        if (made.includes(E.offerKey(give, get))) continue;
        const h = P.res.slice(); h[g] -= kg; h[r] += kr; c.push({ give, get, pre: H.handValue(vw, me, h, w, true) });
      }
      c.sort((a, b) => b.pre - a.pre);
      const top = c.slice(0, 14); for (const x of top) x.v = judge(x.give, x.get, 12);
      let best = null, bs = 0.002;
      for (const x of top.sort((a, b) => b.v - a.v).slice(0, 4)) { const v = judge(x.give, x.get, 72); if (v > bs) { bs = v; best = { t: 'offer', give: x.give, get: x.get }; } }
      return best;
    }
    function netOffer(vw, me, rng, B) {
      if (Q.MINE || Q.OFR) return mineOffer(vw, me, rng, B);
      if (vw.offers >= X.MAXOFF) return null;
      const P = vw.players[me], n = vw.players.length, made = vw.offered || [], w = AI.weights(vw, 'hard');
      const opps = []; for (let q = 0; q < n; q++) if (q !== me && cntOf(vw.players[q]) > 0) opps.push(q);
      if (!opps.length) return null;
      const cands = [];
      for (let g = 0; g < 5; g++) for (let r = 0; r < 5; r++) {
        if (g === r) continue;
        for (const [kg, kr] of [[1, 1], [2, 1], [1, 2]]) {
          if (P.res[g] < kg) continue;
          const give = zeros(), get = zeros(); give[g] = kg; get[r] = kr;
          if (made.includes(E.offerKey(give, get))) continue;
          const h = P.res.slice(); h[g] -= kg; h[r] += kr;
          cands.push({ give, get, pre: H.handValue(vw, me, h, w, true) });
        }
      }
      if (!cands.length) return null;
      cands.sort((a, b) => b.pre - a.pre);
      let best = null, bs = Q.TOFFER;
      for (const c of cands.slice(0, Q.TOPT)) { // the few best by Hard's hand value, then the net
        const s = sampleWorld(vw, me, B, rng);
        let pAcc = 1;
        for (const q of opps) {
          const R = s.players[q].res; if (!canPay(R, c.get)) continue;
          const before = H.evalX(s, q, w, { endTurn: true }); for (let r = 0; r < 5; r++) R[r] += c.give[r] - c.get[r];
          const gain = H.evalX(s, q, w, { endTurn: true }) - before; for (let r = 0; r < 5; r++) R[r] -= c.give[r] - c.get[r];
          if (gain > 0) pAcc *= 0.5;
        }
        pAcc = 1 - pAcc; if (pAcc <= 0) continue;
        const v = myNetDelta(vw, me, B, rng, c.give, c.get) * pAcc;
        if (v > bs) { bs = v; best = { t: 'offer', give: c.give, get: c.get }; }
      }
      return best;
    }

    function answerMove(vw, me, rng, B) {
      if (useTrade(vw)) return netAnswer(vw, me, rng, B);
      const h = H.hardAnswer(vw, me); if (!h.yes) return h;
      const o = vw.offer, w = AI.weights(vw, 'hard');
      const mine = myGain(vw, me, o.get, o.give, w), theirs = partnerGain(vw, me, o.from, o.give, o.get, B, rng, w);
      return { t: 'answer', yes: mine > Q.PARTNER * theirs };
    }
    function pickMove(vw, me, rng, B) { // my offer was accepted: deal with whoever gains least from it
      if (useTrade(vw)) return netPick(vw, me, rng, B);
      const o = vw.offer, w = AI.weights(vw, 'hard');
      const yes = o.resp.map((r, i) => (r ? i : -1)).filter(i => i >= 0);
      if (!yes.length) return { t: 'cancel' };
      let best = yes[0], bg = Infinity;
      for (const q of yes) { const gq = partnerGain(vw, me, q, o.get, o.give, B, rng, w) + 0.01 * E.publicVP(vw, q); if (gq < bg) { bg = gq; best = q; } }
      return { t: 'deal', with: best };
    }

    // ---------------------------------------------------------------- entry points
    // decide from a seat view (or, for the peeking test computer only, a full state)
    function decide(vw, me, rng, ctx) {
      rng = rng || Math.random; ctx = ctx || {};
      let K = knobs(ctx.knobs);
      const T = K.count ? trackerFor(ctx, me, vw.players.length) : null;
      if (T) observeLog(T, vw.log || [], vw.players.map(cntOf), me);
      const deadline = cutoff = ctx.deadline || 0;
      wName = K.w || ''; oName = K.o || ''; qSink = typeof ctx.qOut === 'function' ? ctx.qOut : null;
      // no net for this table (other point goals, 5-6 players without their net, ...) or net switched off: v3's search and budget, as before v4
      const X0 = K.exp || [], off = X0.includes('nonet') || (isBig(vw) && X0.includes('nobig'));
      if (!X0.includes('v3') && (off || !(NET && netModel(vw) && NET.covers(vw, netModel(vw))))) {
        const k = typeof ctx.knobs === 'string' ? parseKnobs(ctx.knobs) : ctx.knobs || {};
        K = knobs(Object.assign({}, k, { exp: ['v3'].concat(k.exp || []) }));
      }
      return withStyle(K.style, () => {
        const B = () => beliefs(vw, me, T);
        switch (vw.phase) {
          case 'setup':
            { const M = openPart(vw, me) && openModel(vw); if (M) return openMove(vw, me, rng, B(), M); }
            if (Q.NETSETUP && vw.sub === 'settle' && useNet(vw)) return netSetup(vw, me, rng, B(), deadline);
            if (Q.NETROAD && vw.sub !== 'settle' && useNet(vw)) return netSetupRoad(vw, me, rng, B(), deadline);
            return H.hardSetup(vw, me);
          case 'main': return mainMove(vw, me, rng, K, B(), false, deadline);
          case 'build': return mainMove(vw, me, rng, K, B(), true, deadline);
          case 'discard': return discardMove(vw, me, rng, K, B, deadline);
          case 'robber': return robberMove(vw, me, rng, K, B(), T, deadline);
          case 'roll': return rollMove(vw, me, rng, K, Q.ROLLKN ? B() : null, deadline);
          case 'roads': return H.hardRoads(vw, me);
          case 'trade': return vw.offer.stage === 'ask' ? answerMove(vw, me, rng, B()) : pickMove(vw, me, rng, B());
        }
        return { t: 'end' };
      }, K.exp);
    }
    // like the other computers: choose(state, seat, rng, ctx). A full game state is cut to the seat view first;
    // seats that aren't 'expert' play Hard (so one module can run a whole test table).
    function choose(st, p, rng, ctx) {
      if (st.players[p].level !== 'expert' && !(ctx && ctx.force)) return AI.choose(st, p, rng);
      const vw = Array.isArray(st.deck) ? AD.seatView({ ...st, hist: undefined, histVp: undefined }, p) : st; // the chart history is never read here: don't copy it
      return decide(vw, p, rng, ctx);
    }
    // a computer with fixed knobs (arena table entries "js/expert.js:expert:b48/s0/neutral")
    function withKnobs(k) {
      const kn = knobs(k);
      return { choose: (st, p, rng, ctx) => choose(st, p, rng, Object.assign({}, ctx || {}, { knobs: kn })), observe, tag: () => tag(kn), knobs: kn };
    }

    return { VERSION, DEFAULT, STYLES, choose, decide, observe, withKnobs, knobs, parseKnobs, tag: k => tag(k), seatView: AD.seatView,
      _t: { newTracker, observeLog, beliefs, sampleWorld, track, searchRound, search, playRound, playLine, knobs, withStyle, setProbe: f => { probe = f; } } };
  }

  // v3.0 = v2's search with a net retrained on self-play league games (winner + the search's own values) and the
  // setup (towns and roads) judged by the net; v2.0 = switch 'hardsetup' with v2's weights; v1.1 = switch 'nonet' + b16
  // v3.1 = v3.0's code with the net retrained after a second league round (net run i2); v3.2 = v3.1 with budget 32
  // v3.3 = v3.2 + the trading brain (answers, partner pick and own offers judged by the net; switch notrade = v3.2)
  // v3.4 = v3.3's code with the net retrained longer (net run i5: 16 epochs, lr 1e-3)
  // v3.5 = v3.4's code with the net retrained after a league round with trading on (net run i6)
  // v3.6 = v3.5's code with the net retrained after another league round (net run i7, 24 epochs)
  // v3.7 = v3.6's code with the net retrained after another league round (net run i8, 32 epochs)
  // v3.8 = v3.7's code with the net retrained after another league round (net run i9, 32 epochs)
  // v3.9 = v3.8's code with the net retrained after another league round (net run i10, 32 epochs)
  // v3.10 = v3.9's code with the net retrained after another league round (net run i11, 32 epochs)
  // v3.11 = v3.10's code with the net retrained after a 30k-game league round (net run i13, 32 epochs)
  // v3.12 = v3.11's code with the net retrained after another league round (net run i14, 32 epochs, variant q2)
  // v3.13 = v3.12's code with the net retrained after another league round (net run i15, 32 epochs, variant q2)
  // v3.14 = v3.13's code with the net retrained after another league round (net run i16, 32 epochs, variant q2)
  // v3.15 = v3.14's code with the net retrained after another league round (net run i17, 32 epochs, variant q2)
  // v4.0 = v3.15's net with a real look-ahead: the next round played out with real dice, for builds, cards, robber, discards and
  // trades (switch v3 = v3.15's search)
  // v4.1 = v4.0's search with the net trained on (net run v5p, v5f5): 50,000 games by v4.0-level players, search values from the
  // look-ahead, points to win as an input (8-13 points play by the full search now)
  // v4.2 = v4.1 with an opening net (net run op2) that picks the first towns and roads; it sits in the weights file (W.open)
  const VERSION = 'v4.2';
  // the value net (js/expert-net.js) and its weights (js/expert-net-w.js) are optional: without them Expert plays v1's score
  const netW = () => (node ? require('./expert-net-w.js') : root.CatanExpertNetW);
  // the 5-6 player weights (js/expert-net-big-w.js): Node takes the file if it exists, the worker loads it when such a table comes up
  let bigFile; // undefined = not looked yet
  const netBig = () => {
    if (!node) return root.CatanExpertNetBigW;
    if (bigFile === undefined) { const f = require('path').join(__dirname, 'expert-net-big-w.js'); bigFile = require('fs').existsSync(f) ? require(f) : null; }
    return bigFile;
  };
  const api = node ? make(require('./engine.js'), require('./ai.js'), require('./adapter.js'), VERSION, require('./expert-net.js'), netW, netBig)
    : make(root.CatanEngine, root.CatanAI, root.CatanGame, VERSION, root.CatanExpertNet, netW, netBig);
  api.make = make;
  if (node) module.exports = api; else root.CatanExpert = api;
})(typeof self !== 'undefined' ? self : typeof window !== 'undefined' ? window : globalThis);
