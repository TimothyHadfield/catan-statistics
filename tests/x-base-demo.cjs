// A tiny made-up expansion that goes through EVERY hook of docs/expansions/API.md. Tests only: the page never lists it.
// Copy from it. Rules: an own sea board with hidden tiles; a sixth hand card (shells); boats on sea edges that count for
// the longest route; when a 6 or 8 falls every OTHER player with a town picks a free card; a gift the next player must
// answer; a pirate instead of the robber; a lucky card in the deck; a secret number per player.
(function (root) {
  'use strict';
  const node = typeof module !== 'undefined' && module.exports;
  const E = node ? require('../js/engine.js') : root.CatanEngine;
  const calls = {}; // which hooks ran (the test checks that all did)
  const hit = k => { calls[k] = (calls[k] || 0) + 1; };
  const SHELL = 5;
  const X = st => st.x.demo;
  const boatEdges = (st, p) => {
    const g = E.geo(st), D = X(st);
    return g.E.map((_, e) => e).filter(e => st.eOwner[e] < 0 && D.boat[e] === undefined && E.seaEdge(st, e) && g.E[e].hexes.some(h => E.isSea(st, h))
      && g.E[e].v.some(v => st.vOwner[v] === p || (st.vOwner[v] < 0 && g.V[v].edges.some(f => D.boat[f] === p))));
  };
  // turning over the hidden tiles next to a new piece
  function explore(st, p, e) {
    const D = X(st), g = E.geo(st), near = new Set([].concat(...g.E[e].v.map(v => g.V[v].hexes)));
    for (const h of near) if (st.hexRes[h] === E.TILE.HIDDEN) {
      const [res, num] = D.hid[h]; delete D.hid[h]; D.seen++;
      E.setTile(st, h, res, num); const got = res >= 0 ? E.give(st, p, res, 1) : 0;
      E.log(st, { k: 'demo.found', p, h, res, got });
    }
  }
  const on = {
    rules(R, n, seats) { if (R.x.demo.vp) R.vp = R.x.demo.vp; if (R.x.demo.ghost && n < 6) seats.push({ name: 'Ghost', kind: 'none' }); },
    setup(st) { X(st).count = st.players.map(() => 0); },
    placed(st, p, v, step) { if (step >= st.n) E.give(st, p, SHELL, 1); },
    ready(st) { X(st).started = true; },
    turnStart(st, p) { X(st).count[p]++; X(st).swapped = false; },
    rolled(st, t) { if (t === 6 || t === 8) { const left = {}; st.players.forEach((P, i) => { if (i !== st.turn && P.kind !== 'none' && st.vOwner.includes(i)) left[i] = 1; }); E.ask(st, 'demo.pick', { left }); } },
    produced(st, t, got) { got.forEach((g, p) => { if (g && Array.isArray(g) && E.sum(g) >= 3) E.give(st, p, SHELL, 1); }); },
    built(st, p, what, at) { if (what === 'road' || what === 'demo.boat') explore(st, p, at); if (what === 'city') X(st).coin[p]++; },
    robbed(st, p, h, from) { if (from >= 0) X(st).coin[from]++; },
    turnEnd(st, p) { if (X(st).coin[p] >= 3) { X(st).coin[p] -= 3; E.ask(st, 'demo.gift', { from: p, to: (p + 1) % st.n }); } },
    won(st, p) { X(st).winner = p; },
  };
  const wrap = {
    board(next, st, n, R) {
      if (R.x.demo.plain) { const b = next(); b.res = b.res.slice(); b.res[0] = E.TILE.GOLD; return b; } // the base board with one gold tile
      const m = E.mapBoard([' ~ ~ ~ ~ ~ ', '~ a a a a ~', ' a a a a a ~ ', '~ a a a a ~ ~', ' ~ a a ~ ? ~ ', '~ ~ ~ ~ ? ? ~']);
      const g = E.geoOf(m.desc), res = m.chars.map(c => (c === '~' ? E.TILE.SEA : c === '?' ? E.TILE.HIDDEN : 0)), nums = m.chars.map(() => 0);
      const bag = E.shuffle(st, [0, 0, 0, 1, 1, 1, 2, 2, 2, 3, 3, 3, 4, 4, E.TILE.DESERT]), num = E.shuffle(st, [2, 3, 3, 4, 4, 5, 5, 6, 8, 9, 9, 10, 10, 11, 12]);
      let robber = -1; m.at.a.forEach((h, i) => { res[h] = bag[i]; if (bag[i] >= 0) nums[h] = num[i]; else robber = h; });
      const hid = {}; E.shuffle(st, [[0, 5], [E.TILE.GOLD, 0], [E.TILE.SEA, 0]]).forEach((t, i) => { hid[m.at['?'][i]] = t; });
      const ports = []; for (let e = 0; e < g.E.length && ports.length < 6; e++) { const H = g.E[e].hexes, a = H.find(h => res[h] === E.TILE.SEA), b = H.find(h => res[h] >= 0); if (a !== undefined && b !== undefined && !ports.some(q => g.E[q.e].v.some(v => g.E[e].v.some(u => u === v || g.V[u].adj.includes(v))))) ports.push({ e, type: ['any', 'wood', 'brick', 'sheep', 'wheat', 'ore'][ports.length], h: a }); }
      return { desc: m.desc, res, nums, ports, robber, keep: { demo: { hid } } };
    },
    order(next, st) { return st.rules.x.demo.rounds === 3 ? next().concat(next().slice(0, st.players.filter(P => P.kind !== 'none').length)) : next(); },
    setupSpots(next, st) { const g = E.geo(st); return next().filter(v => g.V[v].hexes.some(h => st.hexRes[h] >= 0)); },
    setupPays: next => next(),
    deck(next) { return next().concat(['demo.luck', 'demo.luck', 'demo.luck']); },
    actors: next => next(),
    can(next, st, p, t) { return t === 'offer' && X(st).swapped ? 'No offers after a swap' : next(); },
    cost(next, st, p, what) { return what === 'dev' ? [0, 0, 1, 1, 1] : next(); },
    limit(next, st, p, what) { return what === 'settle' ? 6 : next(); },
    road(next, st, p, e) { return X(st).boat[e] === undefined && next(); },
    town(next, st, p, v) { const g = E.geo(st); return next() || (E.farEnough(st, v) && g.V[v].edges.some(e => X(st).boat[e] === p)); },
    city: next => next(),
    free: next => next(),
    pass: next => next(),
    routes(next, st, p) { return next().concat(Object.keys(X(st).boat).filter(e => X(st).boat[e] === p).map(e => ({ e: +e, k: 'demo.boat', w: 1 }))); },
    dice: next => next(),
    nextSeat: next => next(),
    yields(next, st, h, v) { const y = next(); if (st.vLevel[v] === 2 && st.hexRes[h] === 2) { y[2]--; y[SHELL]++; } return y; },
    hits(next, st, h, t) { return next() || (t === 2 && st.hexNum[h] === 12); }, // 12s also pay on a 2
    rollAgain(next, st, t) { return t === 12 || next(); }, // a 12: roll once more
    blocked(next, st, h) { return h === X(st).pirate || next(); },
    seven: next => next(),
    handLimit(next, st, p) { return next() + Math.min(2, X(st).coin[p]); },
    robberOn: next => next(),
    robber: next => next(),
    robberTo: next => next(),
    victims: next => next(),
    rate(next, st, p, r) { return r === SHELL ? 2 : next(); },
    wins: next => next(),
    extraBuild: next => next(),
  };
  for (const [T, tag] of [[on, 'on.'], [wrap, 'wrap.']]) for (const k of Object.keys(T)) { const f = T[k]; T[k] = (...a) => { hit(tag + k); return f(...a); }; }

  E.X.add('demo', {
    kinds: [{ id: 'shell', bank: 12, bankBig: 18 }],
    costs: { boat: [1, 0, 1, 0, 0] },
    tiles: { '-91': 'sea' }, // the harbour bar: an own kind of tile that counts as sea
    goods: { coin: { on: st => !X(st).noCoins, have: (st, p) => X(st).coin[p], move(st, from, to, n) { hit('goods'); X(st).coin[from] -= n; X(st).coin[to] += n; } } }, // coins may be part of an offer
    pieces: { boat: { limit: 6, used: (st, p) => Object.values(X(st).boat).filter(o => o === p).length } },
    init(st, opts, keep) { hit('init'); return { boat: {}, hid: (keep && keep.hid) || {}, seen: 0, coin: st.players.map(() => 0), secret: st.players.map(() => 1 + Math.floor(E.rnd(st) * 100)), pirate: -1, count: [], swapped: false, started: false }; },
    points: (st, p) => { const n = Object.values(X(st).boat).filter(o => o === p).length; return n >= 3 ? [['Boats', Math.floor(n / 3)]] : []; },
    hide(g, st) { hit('hide'); const D = g.x.demo; if (st.phase === 'over') return; delete D.secret; D.hid = Object.keys(D.hid).map(Number); },
    mine(st, seat) { hit('mine'); return { secret: X(st).secret[seat] }; },
    players: () => [2, 3, 4, 5, 6],
    cards: { 'demo.luck': { ok: st => st.phase === 'main', play(st, p) { hit('card'); E.give(st, p, SHELL, 2); E.log(st, { k: 'demo.luck', p }); } } },
    moves: {
      boat: { // also in the setup, in place of the road
        in: ['main', 'build', 'setup', 'roads'], undo: true, // with the Road Building card a boat may take a road's place
        list(st, p) { if (st.phase === 'setup') return st.sub === 'road' ? boatEdges(st, p).filter(e => E.geo(st).E[e].v.includes(st.lastV)).map(e => ({ e })) : []; return E.left(st, p, 'demo.boat') > 0 && (st.phase === 'roads' || E.affords(st, p, 'demo.boat')) ? boatEdges(st, p).map(e => ({ e })) : []; },
        apply(st, p, a) { hit('boat'); if (st.phase === 'main' || st.phase === 'build') E.payFor(st, p, 'demo.boat'); X(st).boat[a.e] = p; E.log(st, { k: 'demo.boat', p, e: a.e }); E.built(st, p, 'demo.boat', a.e); E.updateLongest(st); if (st.phase === 'setup') { hit('setupNext'); E.setupNext(st); } if (st.phase === 'roads') { hit('freeRoad'); E.freeRoadUsed(st, p); } },
      },
      swap: { // the extra move: a shell for any card
        list(st, p) { return X(st).swapped || !st.players[p].res[SHELL] ? [] : [0, 1, 2, 3, 4].filter(r => st.bank[r] > 0).map(r => ({ r })); },
        apply(st, p, a) { hit('swap'); E.take(st, p, SHELL, 1); E.give(st, p, a.r, 1); X(st).swapped = true; E.log(st, { k: 'demo.swap', p, r: a.r }); },
      },
      pirate: { // the pirate goes to sea instead of the robber moving
        in: ['robber'], free: true,
        list(st) { return st.hexRes.map((r, h) => h).filter(h => E.isSea(st, h) && h !== X(st).pirate).map(h => ({ h })); },
        apply(st, p, a) { hit('pirate'); if (!(a.h >= 0) || !E.isSea(st, a.h) || a.h === X(st).pirate) E.fail('The pirate sails to a sea tile'); X(st).pirate = a.h; E.log(st, { k: 'demo.pirate', p, h: a.h }); E.robberDone(st); },
      },
      sail: { list: () => [{}], apply(st) { E.ask(st, 'demo.sea'); } }, // "done building": a last step of the turn
      drift: { in: ['demo.sea'], list(st, p) { return st.robber >= 0 && E.victims(st, p, st.robber).length ? E.robberHexes(st, p).slice(0, 2).map(h => ({ h, from: E.victims(st, p, h).concat([-1])[0] })) : []; }, apply(st, p, a) { hit('robberTake'); E.robberTake(st, p, a.h, a.from); E.done(st); E.endTurn(st); } },
      dock: { in: ['demo.sea'], list: () => [{}], apply(st) { hit('endTurn'); E.done(st); E.endTurn(st); } },
      wink: { in: ['demo.gift'], list(st, p) { return X(st).winked ? [] : [{}]; }, apply(st) { hit('wink'); X(st).winked = true; } }, // a move inside a phase
    },
    phases: {
      sea: {}, // no who = the turn player; no list or apply = only moves with in: ['demo.sea']
      pick: { // several seats at once, none of them the turn player
        who: (st, d) => Object.keys(d.left).map(Number),
        list: st => [0, 1, 2, 3, 4, SHELL].filter(r => st.bank[r] > 0).map(r => ({ r })).concat([{ r: -1 }]),
        apply(st, p, a, d) { hit('pick'); const got = a.r < 0 ? 0 : E.give(st, p, a.r, 1); E.log(st, { k: 'demo.pick', p, r: a.r, got }); delete d.left[p]; if (!Object.keys(d.left).length) E.done(st); },
      },
      gift: { // the next player answers; saying yes asks the giver at once (a question inside a question)
        who: (st, d) => (st.players[d.to].kind === 'none' ? [] : [d.to]), list: () => [{ yes: true }, { yes: false }],
        apply(st, p, a, d) { hit('gift'); E.done(st); X(st).winked = false; if (a.yes) { E.ask(st, 'demo.pick', { left: { [d.from]: 1 } }, { now: true }); hit('asknow'); } },
      },
    },
    on, wrap,
  });

  E.X.ai('demo', {
    choose(next, st, seat, rng) {
      const L = E.legal(st, seat), t = k => L.filter(m => m.t === k), any = a => a[Math.floor(rng() * a.length)];
      if (st.phase === 'demo.pick') return t('demo.pick').find(m => m.r === 4) || L[0];
      if (st.phase === 'demo.gift') return { t: 'demo.gift', yes: true };
      if (st.phase === 'main' && t('demo.swap').length) return t('demo.swap')[0];
      if (st.phase === 'main' && t('demo.boat').length && rng() < 0.5) return any(t('demo.boat'));
      return next();
    },
  });
  if (node) module.exports = { calls, on: Object.keys(on), wrap: Object.keys(wrap) };
})(typeof window !== 'undefined' ? window : globalThis);
