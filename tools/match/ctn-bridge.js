// One game with our engine as referee and Catanatron's engine as a mirror checked after every move
// (docs/outside-match-plan.md, "Second"). Used by match.js; talks to ctn_server.py through `srv.ask(command)`.
'use strict';
const E = require('../../js/engine.js');
const { mulberry } = require('../../tests/arena.js');
const KINDS = ['K', 'V', 'R', 'P', 'M'], S = Math.sqrt(3) / 2, n = 4, ALL = [0, 1, 2, 3];
const CORNER = { NORTH: [0, -1], NORTHEAST: [S, -0.5], SOUTHEAST: [S, 0.5], SOUTH: [0, 1], SOUTHWEST: [-S, 0.5], NORTHWEST: [-S, -0.5] };
const sum = a => a.reduce((x, y) => x + y, 0), key = a => a.join(' '), js = JSON.stringify;
const bump = (o, k) => { o[k] = (o[k] || 0) + 1; };
class Mismatch extends Error {}

// their tile coordinates and corner names -> places on our board
function boardMap(hello) {
  const near = (list, x, y) => { const i = list.findIndex(q => Math.hypot(q.x - x, q.y - y) < 1e-3); if (i < 0) throw new Error('board map: a spot has no partner'); return i; };
  const h = [], v = new Array(54).fill(-1);
  hello.hexes.forEach((t, i) => {
    const x = S * (t.at[0] - t.at[1]), y = 1.5 * t.at[2]; h[i] = near(E.G.HEXES, x, y);
    for (const c in CORNER) { const o = near(E.G.V, x + CORNER[c][0], y + CORNER[c][1]), k = t.nodes[c]; if (v[k] >= 0 && v[k] !== o) throw new Error('board map: corner ' + k + ' in two places'); v[k] = o; }
  });
  if (new Set(h).size !== 19 || new Set(v).size !== 54 || v.includes(-1)) throw new Error('board map: not one to one');
  const hT = [], vT = []; h.forEach((o, i) => { hT[o] = i; }); v.forEach((o, i) => { vT[o] = i; });
  const eT = E.G.E.map(x => x.v.map(q => vT[q]).sort((a, b) => a - b)), e = {}; eT.forEach((p, i) => { e[key(p)] = i; });
  return { h, v, e, hT, vT, eT };
}

// what a seat can count of the other hands: public changes are exact, a card stolen between two others is a guess that is
// put right (by a swap that keeps hand sizes and totals) as soon as a public move contradicts it
class Count {
  constructor(me, rnd) { this.me = me; this.rnd = rnd; this.w = ALL.map(() => [0, 0, 0, 0, 0]); }
  pick(row) { let k = Math.floor(this.rnd() * sum(row)); for (let r = 0; r < 5; r++) { if (k < row[r]) return r; k -= row[r]; } return -1; }
  change(before, after, theft, mono) {
    const w = this.w;
    if (theft && theft.p !== this.me && theft.from !== this.me) { const r = this.pick(w[theft.from]); w[theft.from][r]--; w[theft.p][r]++; }
    else ALL.forEach(q => after[q].forEach((c, r) => { w[q][r] += c - before[q][r]; }));
    const others = ALL.filter(q => q !== this.me), swap = (a, b, r) => { // b gives a one card r and gets another kind back
      const row = w[a].map((c, s) => (s !== r && c > 0 ? c : 0)), s = this.pick(row); if (s < 0) throw new Mismatch('card count: nothing to swap');
      w[a][r]++; w[b][r]--; w[a][s]--; w[b][s]++;
    };
    if (mono && mono.p !== this.me) for (const q of others) while (q !== mono.p && w[q][mono.r] > 0) swap(mono.p, q, mono.r);
    for (const q of others) for (let r = 0; r < 5; r++) while (w[q][r] < 0) {
      const from = others.filter(x => x !== q && w[x][r] > 0); if (!from.length) throw new Mismatch('card count: no holder');
      swap(q, from[Math.floor(this.rnd() * from.length)], r);
    }
    for (const q of others) if (sum(w[q]) !== sum(after[q])) throw new Mismatch('card count: hand size');
  }
}

// o: { trades, fair, break, breakAt };  T: one entry per seat of the table: { ctn: kind } or { ai, level }
async function playGame(o, T, g, srv, B) {
  const rot = g % n, seed = (o.seed * 100003 + Math.floor(g / n)) >>> 0 || 1; // same numbering as tests/arena.js
  const entryAt = ALL.map(s => (s - rot + n) % n), seatOf = j => (j + rot) % n, who = s => T[entryAt[s]], isC = s => !!who(s).ctn;
  let st = E.newGame(ALL.map(i => ({ name: 'P' + i, kind: 'cpu', level: who(i).level || 'hard' })), Object.assign({}, o.rules || {}), seed);
  const rngs = ALL.map(i => mulberry(seed * 31 + i * 7919 + 5)), memory = new Map();
  const ctx = ALL.map(i => ({ target: seatOf(0), entry: entryAt[i], seats: entryAt.slice(), memory }));
  const watchers = ALL.filter(i => !isC(i) && typeof who(i).ai.observe === 'function');
  const counts = ALL.map(i => (isC(i) ? new Count(i, mulberry(seed * 53 + i * 104729 + 11)) : null));
  const count = {}, entry = ALL.map(() => ({ ms: 0, dec: 0, slow: 0, bite: 0, compose: 0 }));
  let m = null, checks = 0, planted = false, roadsMoved = false, moves = 0, extra = []; const trail = [];
  const bad = msg => { throw new Mismatch(msg); };
  const ask = async c => { const r = await srv.ask(c); if (r.err) bad('server: ' + r.err); if (r.s) m = r.s; return r; };
  const step = list => { for (const x of list) trail.push(x[0].join('.')); return ask({ c: 'step', m: list }); };
  const robbed = () => { for (let i = st.log.length - 1; i >= 0; i--) if (st.log[i].k === 'robber') return st.log[i]; return null; };
  const hands = () => st.players.map(P => P.res.slice());

  // ---- the referee
  function apply(p, a) {
    const before = hands();
    st = E.apply(st, p, a);
    if (!o.trades) st.offers = 3; // no player trades: the offer counter is always used up
    const theft = a.t === 'robber' && robbed().from >= 0 ? { p, from: robbed().from } : null, mono = a.t === 'play' && a.card === 'M' ? { p, r: a.r1 } : null, after = hands();
    for (const c of counts) if (c) c.change(before, after, theft, mono);
    for (const i of watchers) who(i).ai.observe(st, i, ctx[i]);
    if (++moves > 60000) bad('stuck');
  }
  const timed = (p, d) => { const e = entry[entryAt[p]]; e.ms += d; e.dec++; if (d > e.slow) e.slow = d; };
  function choose(p) { const t0 = process.hrtime.bigint(), a = who(p).ai.choose(st, p, rngs[p], ctx[p]); timed(p, Number(process.hrtime.bigint() - t0) / 1e6); return a; }
  async function act(p) {
    const r = await ask({ c: 'act', seat: p, hands: counts[p].w, deny: extra });
    timed(p, r.us / 1000); for (const k in r.stats) bump(count, k); return r.a;
  }

  // ---- comparison
  const foe = (v, p) => st.vOwner[v] >= 0 && st.vOwner[v] !== p;
  const roadInto = p => E.G.E.some((x, e) => st.eOwner[e] === p && x.v.some(v => foe(v, p)));               // a road of p that touches an opponent's town
  const pastFoe = (e, p) => E.G.E[e].v.some(v => foe(v, p) && E.G.V[v].edges.some(f => st.eOwner[f] === p)); // spot e only joins p's roads through such a corner
  const spotsOpen = p => E.roadsLeft(st, p) > 0 && E.legalRoads(st, p).length > 0;
  const theirs = (p, a) => { // our move in their words
    switch (a.t) {
      case 'settle': case 'city': return [a.t, B.vT[a.v]]; case 'road': return ['road', ...B.eT[a.e]]; case 'roll': case 'end': case 'buy': return [a.t];
      case 'robber': return ['robber', B.hT[a.h], a.from === undefined ? -1 : a.from]; case 'bank': return ['bank', a.give, E.rate(st, p, a.give), a.get];
      case 'play': return a.card === 'K' ? ['knight'] : a.card === 'R' ? ['roads'] : a.card === 'M' ? ['mono', a.r1] : ['yop', Math.min(a.r1, a.r2), Math.max(a.r1, a.r2)];
      default: return bad('unknown move ' + js(a));
    }
  };
  function compareMoves(p) { // fills `extra` = the moves only their engine allows
    extra = [];
    const ours = new Set(E.legal(st, p).filter(a => a.t !== 'stop').map(a => key(theirs(p, a)))), has = new Set(m.legal.map(key));
    for (const a of m.legal) if (!ours.has(key(a))) {
      if (a[0] === 'road' && pastFoe(B.e[a[1] + ' ' + a[2]], p)) extra.push(a); else if (a[0] === 'yop' && a.length === 2) extra.push(a); else bad('legal moves: only in the mirror: ' + key(a));
    }
    for (const k of ours) if (!has.has(k) && !(k === 'roads' && !spotsOpen(p))) bad('legal moves: only in the referee: ' + k);
    if (extra.some(a => a[0] === 'road')) bump(count, 'roadExtra'); if (extra.some(a => a[0] === 'yop')) bump(count, 'yopOne');
    if (m.legal.some(a => a[0] === 'roads') && !spotsOpen(p)) extra.push(['roads']); // their rule lets it be played only for a spot ours refuses
  }

  async function sync(t) { // full comparison after a move; t = the kind of move
    const w = {}, eq = (what, a, b) => { if (js(a) !== js(b)) bad(`${what}: referee ${js(a)} mirror ${js(b)}`); };
    if (o.break && !planted && ++checks >= o.breakAt && ['main', 'roll'].includes(st.phase)) { planted = true; await plant(o.break); }
    const P = st.players, over = st.phase === 'over', byNumber = (a, b) => a[0] - b[0] || a[1] - b[1];
    const towns = st.vOwner.map((p, v) => (p < 0 ? null : [B.vT[v], p, st.vLevel[v]])).filter(x => x).sort(byNumber);
    eq('buildings', towns, m.node);
    eq('building lists', ALL.map(p => [1, 2].map(l => towns.filter(x => x[1] === p && x[2] === l).map(x => x[0]))), m.towns);
    eq('roads', st.eOwner.map((p, e) => (p < 0 ? null : [...B.eT[e], p])).filter(x => x).sort(byNumber), m.road);
    eq('robber', B.hT[st.robber], m.robber);
    eq('pieces left', ALL.map(p => [E.settlesLeft(st, p), E.citiesLeft(st, p), E.roadsLeft(st, p)]), m.left);
    // hands and bank
    const H = hands();
    if (js(H) !== js(m.res)) {
      if (t !== 'roll') eq('hands', H, m.res);
      for (let r = 0; r < 5; r++) { // only a lone taker of a bank that ran out may differ
        const d = ALL.map(p => H[p][r] - m.res[p][r]).filter(x => x); if (!d.length) continue;
        if (d.length !== 1 || d[0] < 1 || st.bank[r] !== 0 || m.bank[r] !== d[0]) eq('hands', H, m.res);
        bump(count, 'shortBank'); m.bank[r] = 0;
      }
      w.hands = H; w.bank = st.bank.slice();
    }
    eq('bank', st.bank, m.bank);
    // dev cards
    eq('dev cards', P.map(Q => KINDS.map(k => Q.dev.filter(c => c === k).length)), m.dev);
    eq('deck', st.deck.map(k => KINDS.indexOf(k)), m.deck);
    eq('knights', P.map(Q => Q.knights), m.knights); eq('largest army', st.army.p, m.army);
    eq('harbours', ALL.map(p => [...E.portsOf(st, p)].map(x => E.RES.indexOf(x)).sort((a, b) => a - b)), m.ports); // any = -1
    // longest road
    const len = st.roadLen, title = st.longest.p, top = Math.max(...len); let lenOff = false;
    if (roadsMoved) for (const p of ALL) if (len[p] !== m.len[p]) {
      if (!roadInto(p)) bad(`road length of ${p}: referee ${len[p]} mirror ${m.len[p]}`);
      lenOff = true; w.roadLen = len;
    }
    if (lenOff) bump(count, 'roadLen');
    const vps = ALL.map(p => E.vp(st, p)), pub = ALL.map(p => E.publicVP(st, p)), bonus = (x, p) => (x === p ? 2 : 0);
    eq('mirror title', m.longest, m.boardRoad[0]);
    if (title !== m.longest) {
      if (!lenOff && !(top >= 5 && len.filter(x => x === top).length > 1) && !(top < 5 && title < 0)) bad(`longest road: referee ${title} mirror ${m.longest}`);
      bump(count, 'roadTitle');
    }
    if (roadsMoved && (title !== m.longest || lenOff || (title >= 0 && m.boardRoad[1] !== len[title]))) Object.assign(w, { title: [title, title >= 0 ? len[title] : top >= 5 ? top : 0], pub, vp: vps });
    eq('points', vps.map((x, p) => x - bonus(title, p)), m.vp.map((x, p) => x - bonus(m.longest, p)));
    eq('points shown', pub.map((x, p) => x - bonus(title, p)), m.pub.map((x, p) => x - bonus(m.longest, p)));
    if (over) return;
    // whose move and what for
    const setup = st.phase === 'setup', first = E.actors(st)[0];
    eq('turn', [setup, first, setup ? st.step - (st.step < n ? 0 : 1) : st.turns + 2 * n - 2], [m.setup, m.cur, m.turns]); // the middle of the setup snake is one turn of theirs
    const due = { setup: st.sub === 'settle' ? 'BUILD_INITIAL_SETTLEMENT' : 'BUILD_INITIAL_ROAD', roll: 'PLAY_TURN', main: 'PLAY_TURN', roads: 'PLAY_TURN', robber: 'MOVE_ROBBER', discard: 'DISCARD' }[st.phase];
    eq('what is due', due, m.prompt);
    if (!setup) {
      eq('turn seat', st.turn, m.turn); eq('dev card used', !!st.devUsed, m.used);
      eq('rolled', !!st.dice, m.rolled);
      eq('cards to discard', ALL.map(p => (st.discard && st.discard[p]) || 0), m.owed);
      const free = st.phase === 'roads' ? st.freeRoads : 0;
      if (free !== m.free) {
        if (free === 1 && m.free === 2 && E.roadsLeft(st, st.turn) === 1) bump(count, 'lastRoad'); else if (free === 0) bump(count, 'freeRoads'); else eq('free roads', free, m.free);
        w.free = free;
      } else eq('building free roads', free > 0, m.building);
    }
    if (Object.keys(w).length) await ask(Object.assign({ c: 'patch' }, w));
    if (st.phase !== 'discard') compareMoves(first); else extra = [];
  }
  async function plant(kind) { // check 2: a mirror gone wrong on purpose must be caught
    const p = m.res.findIndex(x => sum(x) > 0), hs = m.res.map(x => x.slice()), d = m.deck.slice(), other = d.findIndex(x => x !== d[d.length - 1]);
    if (p >= 0) hs[p][hs[p].findIndex(x => x > 0)]++; [d[other], d[d.length - 1]] = [d[d.length - 1], d[other]];
    const [a, b, q] = m.road[0];
    await ask(Object.assign({ c: 'patch' }, { card: { hands: hs }, robber: { robber: (m.robber + 1) % 19 }, road: { recolor: [a, b, (q + 1) % 4] }, point: { ps: { P1_ACTUAL_VICTORY_POINTS: m.vp[1] + 1 } }, dev: { deck: d }, legal: { drop: true } }[kind]));
  }

  // ---- moves
  async function offer(p, a) {
    const yes = [false, false, false, false]; apply(p, a);
    while (st.phase === 'trade' && st.offer.stage === 'ask') {
      const q = E.actors(st)[0]; if (isC(q)) { bump(count, 'declined'); apply(q, { t: 'answer', yes: false }); continue; }
      const b = choose(q); yes[q] = !!b.yes; apply(q, b);
    }
    let w = -1; if (st.phase === 'trade') { const b = choose(p); if (b.t === 'deal') w = b.with; apply(p, b); }
    trail.push('trade'); await ask({ c: 'trade', from: p, give: a.give, get: a.get, yes, with: w }); return sync('trade');
  }
  async function discards() {
    while (st.phase === 'discard') { // both sides ask by seat number, as the arena does
      const q = E.actors(st)[0]; let cards;
      if (isC(q)) { cards = [0, 0, 0, 0, 0]; for (let k = st.discard[q]; k > 0; k--) { const a = await act(q); cards[a[1]]++; await step([[a, null]]); } }
      else cards = choose(q).cards;
      apply(q, { t: 'discard', cards });
      if (!isC(q)) { const l = []; cards.forEach((c, r) => { for (let i = 0; i < c; i++) l.push([['discard', r], null]); }); await step(l); }
      await sync('discard');
    }
  }
  async function plain(p, a) {
    if (a.t === 'offer') return offer(p, a);
    if (a.t === 'stop') { apply(p, a); return sync('stop'); }
    const setup = st.phase === 'setup', card = st.deck[st.deck.length - 1], mv = theirs(p, a);
    apply(p, a);
    if (a.t === 'roll' && st.phase === 'over' && !st.dice) return; // won before rolling
    if (!setup && (a.t === 'road' || a.t === 'settle')) roadsMoved = true;
    if (mv[0] === 'roads' && !m.legal.some(x => x[0] === 'roads')) { // our rules let the card be wasted, theirs don't let it be played
      if (st.phase === 'roads') bad('road card not playable in the mirror');
      bump(count, 'roadsWasted'); await ask({ c: 'patch', ps: { [`P${p}_ROAD_BUILDING_IN_HAND`]: m.dev[p][2] - 1, [`P${p}_HAS_PLAYED_DEVELOPMENT_CARD_IN_TURN`]: true } });
    } else {
      const got = a.t === 'robber' ? robbed() : null;
      await step([[mv, a.t === 'roll' ? st.dice : a.t === 'buy' ? card : got && got.from >= 0 ? got.r : null]]);
    }
    if (st.phase === 'over' && st.turns >= st.rules.maxTurns) return; // our turn limit: the mirror plays on
    return sync(a.t);
  }
  const ours = a => {
    switch (a[0]) {
      case 'settle': case 'city': return { t: a[0], v: B.v[a[1]] }; case 'road': return { t: 'road', e: B.e[a[1] + ' ' + a[2]] }; case 'roll': case 'end': case 'buy': return { t: a[0] };
      case 'robber': return { t: 'robber', h: B.h[a[1]], from: a[2] }; case 'bank': return { t: 'bank', give: a[1], get: a[3] };
      case 'knight': return { t: 'play', card: 'K' }; case 'roads': return { t: 'play', card: 'R' }; case 'mono': return { t: 'play', card: 'M', r1: a[1] }; case 'yop': return { t: 'play', card: 'P', r1: a[1], r2: a[2] };
      default: return bad('unexpected move of theirs ' + key(a));
    }
  };

  // ---- the game
  let error = null;
  try {
    const seats = {}; for (const s of ALL) if (isC(s)) seats[s] = who(s).ctn;
    if (st.order[0] !== 0) bad('seat 0 must start');
    await ask({ c: 'new', seed, res: B.h.map(h => st.hexRes[h]), num: B.h.map(h => st.hexNum[h] || 0), ports: st.ports.map(p => [E.RES.indexOf(p.type), ...B.eT[p.e]]), deck: st.deck, seats, fair: o.fair });
    await sync('new');
    while (st.phase !== 'over') {
      if (st.phase === 'discard') { await discards(); continue; }
      const p = E.actors(st)[0]; await plain(p, isC(p) ? ours(await act(p)) : choose(p));
    }
  } catch (e) { if (e instanceof Mismatch || /Error/.test(e.name)) error = `game ${g} turn ${st.turns} ${st.phase}: ${e.message} | last ${trail.slice(-6).join(' ')}`; else throw e; }
  const vps = st.players.map((_, i) => E.vp(st, i)), Z = E.stats(st) || [];
  return { error, winEntry: error ? -1 : entryAt[st.winner], seat: st.winner, lone: seatOf(0), turns: st.turns, timeout: !error && st.turns >= st.rules.maxTurns ? 1 : 0, count, entry,
    vp: ALL.map(j => vps[seatOf(j)]), stat: ALL.map(j => { const s = Z[seatOf(j)]; return { deal: s.deal, offer: s.offer, bank: s.bank + s.port, buy: s.buy, got: sum(s.got) }; }) };
}

module.exports = { playGame, boardMap, Count };
