// One game with our engine as referee and Good Settler's engine as a mirror checked after every move
// (docs/outside-match-plan.md). Used by match.js; talks to gs_server.py through `srv.ask(command)`.
'use strict';
const E = require('../../js/engine.js');
const { mulberry } = require('../../tests/arena.js');
const M = require('./map.js');

const RT = [1, 0, 2, 3, 4];                                   // our wood brick sheep wheat ore <-> their brick lumber wool grain ore
const DT = { K: 0, V: 1, R: 2, P: 3, M: 4 };                  // dev card types
const PT = { brick: 0, wood: 1, sheep: 2, wheat: 3, ore: 4, any: 5 };
const A = { settle: 0, city: 54, road: 108, roll: 180, end: 181, discard: 182, robber: 187, steal: 206, bank: 210, buy: 235, knight: 236, roads: 237, yop: 238, mono: 263, give: 268, want: 273, open: 278, yes: 279, no: 280, deal: 281, cancel: 285 };
const TRADES = []; for (let a = A.give; a <= A.open; a++) TRADES.push(a);
const NOBODY = 255, SEATS = 4, GHOST = 3; // the mirror always has four seats; with three players the last one is empty
const sum = a => a.reduce((x, y) => x + y, 0);
const bump = (o, k, n) => { o[k] = (o[k] || 0) + (n === undefined ? 1 : n); };

class Mismatch extends Error {}

function decode(b64, O) { // the mirror's 384 state bytes as plain numbers
  const b = Buffer.from(b64, 'base64'), arr = (k, n) => Array.from(b.subarray(O[k], O[k] + n)), one = k => b[O[k]];
  const rows = k => { const a = arr(k, 20); return [0, 1, 2, 3].map(p => a.slice(p * 5, p * 5 + 5)); };
  const mask = []; for (let a = 0; a < 286; a++) if (b[O.action_mask + (a >> 3)] >> (a & 7) & 1) mask.push(a);
  return {
    node: arr('node', 54), edge: arr('edge', 72), robber: one('robber_hex'), dice: one('dice_roll'), turns: b.readUInt16LE(O.turn_count), phase: one('phase'), flag: one('flag'),
    res: rows('player_resources'), dev: rows('player_dev'), fresh: rows('player_dev_bought_this_turn'), vp: arr('player_vp', 4), ports: arr('player_ports', 4), knights: arr('player_knights_played', 4),
    len: arr('player_road_length', 4), towns: arr('player_settlement_count', 4), cities: arr('player_city_count', 4), roads: arr('player_road_count', 4), longest: one('longest_road_owner'), army: one('largest_army_owner'),
    devUsed: one('dev_card_played'), cur: one('current_player'), discarder: one('discarding_player'), free: one('free_roads_remaining'), hand: arr('player_handsize', 4), devs: arr('player_total_dev', 4), pub: arr('player_vp_without_dev', 4),
    owed: arr('player_discard_remaining', 4), bank: arr('bank', 5), deck: arr('dev_deck', 5), give: arr('trade_give', 5), want: arr('trade_want', 5), start: one('start_player'), mask,
  };
}

// o: { ports: 'ours'|'theirs'|'built' (ours, Good Settler's engine built with them: our-ports.js), trades: bool, fair: bool, break: null|kind, breakAt }
// T: one entry per seat of the table: { gs: 'raw'|'online'|'random' } or { ai, level } or a mix of both, { ai, level, mix: { base: 'ai'|'gs', parts: Set } }:
// `base` decides everything but `parts`, which the other one decides: open (setup), trade (offers, answers, partner), rob (tile, victim, discards),
// main (the rest: roll, builds, cards, bank, end). Both keep their notes through every move, also the ones the other one picks.
// o.rules.vp other than 10: Good Settler is shown everyone's points moved by 10 - vp (not under 0 or the points of its titles) from the first roll on, so its 10 is the
// real target. T of three entries: three players, the mirror's fourth seat never moves (it is passed over and declines every offer).
async function playGame(o, T, g, srv, offsets) {
  const n = T.length, goal = (o.rules && o.rules.vp) || 10, rot = g % n, seed = (o.seed * 100003 + Math.floor(g / n)) >>> 0 || 1; // same numbering as tests/arena.js
  const entryAt = Array.from({ length: n }, (_, s) => (s - rot + n) % n), seatOf = j => (j + rot) % n;
  const who = s => T[entryAt[s]], anyGS = T.some(t => t.gs || t.mix);
  const brain = (s, part) => { const w = who(s); return w.mix ? (w.mix.parts.has(part) ? (w.mix.base === 'gs' ? 'ai' : 'gs') : w.mix.base) : w.gs ? 'gs' : 'ai'; }, isGS = (s, part) => brain(s, part) === 'gs';
  let st = E.newGame(Array.from({ length: n }, (_, i) => ({ name: 'P' + i, kind: 'cpu', level: who(i).level || 'hard' })), Object.assign({}, o.rules || {}), seed);
  if (o.ports === 'theirs') st.ports = st.ports.map((p, i) => ({ e: M.ports[i], type: p.type }));
  const rngs = Array.from({ length: n }, (_, i) => mulberry(seed * 31 + i * 7919 + 5)), memory = new Map();
  const ctx = Array.from({ length: n }, (_, i) => ({ target: seatOf(0), entry: entryAt[i], seats: entryAt.slice(), memory }));
  if (o.target) ctx.forEach(c => { c.target = seatOf(o.target); });
  const watchers = [0, 1, 2, 3].slice(0, n).filter(i => who(i).ai && typeof who(i).ai.observe === 'function');
  const count = {}, entry = Array.from({ length: n }, () => ({ ms: 0, dec: 0, slow: 0, bite: 0, compose: 0 }));
  let m = null, checks = 0, planted = false, roadsMoved = false, moves = 0, trail = [];
  let off = [0, 0, 0, 0], offPub = [0, 0, 0, 0]; // points shown in the mirror minus real points
  const four = (f, empty) => [0, 1, 2, 3].map(p => (p < n ? f(p) : empty));

  // ---- the mirror
  const ask = async c => { const r = await srv.ask(c); if (r.err) throw new Mismatch('server: ' + r.err); if (r.s) m = decode(r.s, offsets); return r; };
  const step = list => { for (const x of list) trail.push(x[0]); return ask({ c: 'step', m: list }); };
  const put = (k, i, v) => [offsets[k] + i, Array.isArray(v) ? v : [v]];
  const bad = msg => { throw new Mismatch(msg); };

  // ---- the referee
  function apply(p, a) {
    st = E.apply(st, p, a);
    if (!o.trades) st.offers = 3; // no player trades: the offer counter is always used up
    for (const i of watchers) who(i).ai.observe(st, i, ctx[i]);
    if (++moves > 60000) bad('stuck');
  }
  function choose(p, view) { // view: a changed copy of the state to decide from
    const e = entry[entryAt[p]], t0 = process.hrtime.bigint(), a = who(p).ai.choose(view || st, p, rngs[p], ctx[p]), d = Number(process.hrtime.bigint() - t0) / 1e6;
    e.ms += d; e.dec++; if (d > e.slow) e.slow = d; return a;
  }
  async function actGS(p, deny) {
    const e = entry[entryAt[p]], r = await ask({ c: 'act', seat: p, deny: deny || [] });
    e.ms += r.us / 1000; e.dec++; if (r.us / 1000 > e.slow) e.slow = r.us / 1000; e.bite += r.bit; return r.a;
  }

  // ---- comparison: our legal moves in their numbers
  function legalIds(p) {
    const out = new Set();
    for (const a of E.legal(st, p)) {
      if (a.t === 'settle') out.add(A.settle + M.vT[a.v]); else if (a.t === 'city') out.add(A.city + M.vT[a.v]); else if (a.t === 'road') out.add(A.road + M.eT[a.e]);
      else if (a.t === 'roll') out.add(A.roll); else if (a.t === 'end') out.add(A.end); else if (a.t === 'buy') out.add(A.buy); else if (a.t === 'robber') out.add(A.robber + M.hT[a.h]);
      else if (a.t === 'bank') out.add(A.bank + RT[a.give] * 5 + RT[a.get]);
      else if (a.t === 'play') {
        if (a.card === 'K') out.add(A.knight); else if (a.card === 'R') out.add(A.roads); else if (a.card === 'M') out.add(A.mono + RT[a.r1]);
        else { out.add(A.yop + RT[a.r1] * 5 + RT[a.r2]); out.add(A.yop + RT[a.r2] * 5 + RT[a.r1]); }
      }
    }
    return out;
  }
  const roadsOpen = p => E.roadsLeft(st, p) > 0 && E.legalRoads(st, p).length > 0;
  const foe = (v, p) => st.vOwner[v] >= 0 && st.vOwner[v] !== p;
  const roadInto = p => E.G.E.some((x, e) => st.eOwner[e] === p && x.v.some(v => foe(v, p)));               // a road of p that touches an opponent's town
  const pastFoe = (e, p) => E.G.E[e].v.some(v => foe(v, p) && E.G.V[v].edges.some(f => st.eOwner[f] === p)); // spot e only joins p's roads through such a corner

  // returns the ids Good Settler may not use now (moves only its own engine allows)
  let extra = [];
  function compareMoves(p) {
    extra = [];
    const ours = legalIds(p), theirs = m.mask.filter(a => !(a >= A.give && a <= A.open) && a !== A.cancel), has = new Set(theirs);
    for (const a of theirs) if (!ours.has(a)) {
      if (a >= A.road && a < A.roll && pastFoe(M.e[a - A.road], p)) extra.push(a); else bad(`legal moves: ${a} only in the mirror`);
    }
    for (const a of ours) if (!has.has(a) && !(a === A.roads && !roadsOpen(p))) bad(`legal moves: ${a} only in the referee`);
    if (extra.length) bump(count, 'roadExtra');
  }

  // full comparison after a move; `ev` = what just happened, for the differences that may only follow from it
  async function sync(ev) {
    const w = [], eq = (what, a, b) => { if (JSON.stringify(a) !== JSON.stringify(b)) bad(`${what}: referee ${JSON.stringify(a)} mirror ${JSON.stringify(b)}`); };
    if (o.break && !planted && ++checks >= o.breakAt && ['main', 'roll'].includes(st.phase)) { planted = true; await plant(o.break); }
    const P = st.players, over = st.phase === 'over', all = [0, 1, 2, 3];
    // board
    eq('buildings', M.v.map(v => (st.vOwner[v] < 0 ? 0 : st.vLevel[v] | st.vOwner[v] << 2)), m.node);
    eq('roads', M.e.map(e => (st.eOwner[e] < 0 ? NOBODY : st.eOwner[e])), m.edge);
    eq('robber', M.hT[st.robber], m.robber);
    eq('pieces left', four(p => [E.settlesLeft(st, p), E.citiesLeft(st, p), E.roadsLeft(st, p)], [5, 4, 15]), all.map(p => [m.towns[p], m.cities[p], m.roads[p]]));
    // hands and bank
    const hands = four(p => RT.map(r => P[p].res[r]), [0, 0, 0, 0, 0]), bank = RT.map(r => st.bank[r]);
    if (JSON.stringify(hands) !== JSON.stringify(m.res)) {
      if (!(ev && ev.t === 'roll')) eq('hands', hands, m.res);
      for (let r = 0; r < 5; r++) { // only a lone taker of a bank that ran out may differ
        const d = all.map(p => hands[p][r] - m.res[p][r]), k = d.filter(x => x);
        if (!k.length) continue;
        if (k.length !== 1 || k[0] < 1 || bank[r] !== 0 || m.bank[r] !== k[0]) eq('hands', hands, m.res);
        bump(count, 'shortBank'); m.bank[r] = 0;
      }
      w.push(put('player_resources', 0, hands.flat()), put('player_handsize', 0, hands.map(sum)), put('bank', 0, bank));
    } else eq('hand sizes', hands.map(sum), m.hand);
    eq('bank', bank, m.bank);
    // dev cards
    const types = l => { const c = [0, 0, 0, 0, 0]; for (const k of l) c[DT[k]]++; return c; };
    const young = four(p => types(P[p].fresh.filter(k => k !== 'V')), [0, 0, 0, 0, 0]);
    eq('just bought', young, m.fresh);
    eq('dev cards', four(p => types(P[p].dev).map((c, i) => c - young[p][i]), [0, 0, 0, 0, 0]), m.dev);
    eq('dev counts', four(p => P[p].dev.length, 0), m.devs);
    eq('deck', types(st.deck), m.deck);
    eq('knights', four(p => P[p].knights, 0), m.knights);
    eq('largest army', st.army.p < 0 ? NOBODY : st.army.p, m.army);
    if (st.phase !== 'setup' && !over) eq('dev card used', !!st.devUsed, !!m.devUsed);
    // harbours
    const ports = four(p => { let b = 0; for (const t of E.portsOf(st, p)) b |= 1 << PT[t]; return b; }, 0);
    if (o.ports !== 'ours') eq('harbours', ports, m.ports); else if (String(ports) !== String(m.ports)) w.push(put('player_ports', 0, ports));
    // longest road: their count skips a road that runs into a town already there; ties are settled differently
    const len = four(p => st.roadLen[p], 0), title = st.longest.p < 0 ? NOBODY : st.longest.p, shown = m.longest;
    let lenOff = false;
    if (roadsMoved) for (const p of all) if (len[p] !== m.len[p]) {
      if (!(len[p] > m.len[p] && roadInto(p))) bad(`road length of ${p}: referee ${len[p]} mirror ${m.len[p]}`);
      lenOff = true; w.push(put('player_road_length', p, len[p]));
    }
    if (lenOff) bump(count, 'roadLen');
    if (title !== shown) {
      const top = Math.max(...len), tie = top >= 5 && len.filter(x => x === top).length > 1;
      if (!lenOff && !tie) bad(`longest road: referee ${title} mirror ${shown}`);
      bump(count, 'roadTitle'); w.push(put('longest_road_owner', 0, title));
    }
    const bonus = (t, p) => (t === p ? 2 : 0), vps = four(p => E.vp(st, p), 0), pub = four(p => E.publicVP(st, p), 0);
    eq('points', vps.map((x, p) => x + off[p] - bonus(title, p)), m.vp.map((x, p) => x - bonus(shown, p)));
    eq('points shown', pub.map((x, p) => x + offPub[p] - bonus(title, p)), m.pub.map((x, p) => x - bonus(shown, p)));
    const held = p => bonus(title, p) + bonus(m.army, p); // never shown fewer than its titles bring, or losing one would go under 0
    const move = l => l.map((x, p) => (goal === 10 || st.phase === 'setup' ? 0 : Math.max(held(p), x + 10 - goal) - x)), o1 = move(vps), o2 = move(pub), moved = String([o1, o2]) !== String([off, offPub]);
    off = o1; offPub = o2;
    if (title !== shown || moved) w.push(put('player_vp', 0, vps.map((x, p) => x + off[p])), put('player_vp_without_dev', 0, pub.map((x, p) => x + offPub[p])));
    if (over) { if (m.phase !== 3) bump(count, 'endOurs'); return; }
    // whose move and what for
    const setup = st.phase === 'setup', dice = st.dice ? sum(st.dice) : 0;
    let phase = m.phase;
    if (phase === 3) {
      if (!vps.some((x, p) => x >= goal && p !== st.turn) && !m.vp.some(x => x >= 10)) bad('the mirror ended the game');
      if (title === shown && !vps.some((x, p) => x >= goal && p !== st.turn)) bad('the mirror ended the game on the turn player');
      bump(count, 'endOther'); phase = 2; w.push(put('phase', 0, 2));
    }
    if (n < SEATS && m.cur === GHOST) { // the empty seat's turn is passed over
      bump(count, 'emptySeat'); m.cur = setup ? st.order[st.step] : st.turn; w.push(put('current_player', 0, m.cur));
      if (setup && phase === 0 && st.step >= n) { phase = 1; w.push(put('phase', 0, 1)); }
    }
    eq('phase', setup ? (st.step < n ? 0 : 1) : 2, phase);
    eq('turn', [setup ? st.order[st.step] : st.turn, st.turns, dice], [m.flag === 7 && ev && ev.t === 'offer' ? st.turn : m.cur, m.turns, m.dice]);
    if (!setup) {
      const flag = { roll: 0, main: 0, discard: 1, robber: 2, roads: 6, trade: 7 }[st.phase];
      let mf = m.flag;
      if (flag === 0 && mf === 6) { bump(count, 'freeRoads'); mf = 0; w.push(put('flag', 0, 0), put('free_roads_remaining', 0, 0)); }
      eq('what is due', flag, mf);
      if (flag === 6 && st.freeRoads === 1 && m.free === 2 && E.roadsLeft(st, st.turn) === 1) { bump(count, 'lastRoad'); w.push(put('free_roads_remaining', 0, 1)); } // one road piece left
      else if (flag === 6) eq('free roads', st.freeRoads, m.free);
      if (flag === 1) eq('cards to discard', four(p => st.discard[p] || 0, 0), m.owed);
    }
    if (w.length) await ask({ c: 'patch', w });
    if (goal !== 10) eq('points shown to Good Settler', [vps.map((x, p) => x + off[p]), pub.map((x, p) => x + offPub[p])], [m.vp, m.pub]);
    if (['setup', 'roll', 'main', 'robber', 'roads'].includes(st.phase)) compareMoves(E.actors(st)[0]);
  }
  async function plant(kind) { // check 2: a mirror gone wrong on purpose must be caught
    const p = m.hand.findIndex(x => x > 0), r = p < 0 ? 0 : m.res[p].findIndex(x => x > 0), e = m.edge.findIndex(x => x !== NOBODY), d = m.deck.findIndex(x => x > 0);
    const W = {
      card: () => [put('player_resources', p * 5 + r, m.res[p][r] + 1), put('player_handsize', p, m.hand[p] + 1)],
      robber: () => [put('robber_hex', 0, (m.robber + 1) % 19)], road: () => [put('edge', e, (m.edge[e] + 1) % 4)], point: () => [put('player_vp', 1, m.vp[1] + 1)],
      dev: () => [put('dev_deck', d, m.deck[d] - 1), put('dev_deck', (d + 1) % 5, m.deck[(d + 1) % 5] + 1)], legal: () => [],
    }[kind]();
    await ask({ c: 'patch', w: W, mask: kind !== 'legal' });
  }

  // ---- moves
  const robbed = () => { for (let i = st.log.length - 1; i >= 0; i--) if (st.log[i].k === 'robber') return st.log[i]; return null; };
  const stealWant = (from, r) => ({ victim: from, res: RT[r] });

  async function robber(p, h, from, tileDone) { // referee moves robber and steals; the mirror repeats it
    const many = E.victims(st, p, h).length > 1;
    apply(p, { t: 'robber', h, from });
    const got = robbed(), list = [], want = from >= 0 ? stealWant(from, got.r) : null;
    if (!tileDone) list.push([A.robber + M.hT[h], many ? null : want]);
    if (many) list.push([A.steal + (from - p + SEATS) % SEATS - 1, want]);
    await step(list); return sync({ t: 'robber' });
  }

  async function offer(p, give, get, mine) { // cards in our order; mine: Good Settler's own draft, already built up in the mirror
    const can = [0, 1, 2, 3].map(q => q < n && q !== p && E.canPay(st.players[q].res, get));
    if (mine && st.offers >= 3) { st.offers = 2; bump(count, 'capLifted'); }
    const open = mine || st.players.some((Q, q) => q !== p && sum(Q.res) >= sum(get));
    apply(p, { t: 'offer', give, get });
    if (!open) { bump(count, 'unopenable'); return sync({ t: 'offer' }); }
    const list = [];
    if (!mine) { give.forEach((c, r) => { for (let i = 0; i < c; i++) list.push([A.give + RT[r], null]); }); get.forEach((c, r) => { for (let i = 0; i < c; i++) list.push([A.want + RT[r], null]); }); }
    list.push([A.open, null]); await step(list);
    const yes = [false, false, false, false];
    const answer = q => { const a = choose(q); yes[q] = !!a.yes; apply(q, a); };
    if (!anyGS) while (st.phase === 'trade' && st.offer.stage === 'ask') answer(E.actors(st)[0]); // arena order
    for (let i = 1; i < SEATS; i++) {
      const q = (p + i) % SEATS;
      if (q >= n) { await step([[A.no, null]]); continue; }
      if (isGS(q, 'trade')) {
        const a = await actGS(q); yes[q] = a === A.yes;
        if (can[q]) apply(q, { t: 'answer', yes: yes[q] }); else if (yes[q]) bad('accepted without the cards');
      } else if (anyGS && can[q]) answer(q);
      await step([[yes[q] ? A.yes : A.no, null]]);
    }
    if (st.phase !== 'trade') return sync({ t: 'offer' });
    await sync({ t: 'offer' });
    if (mine) { const a = await actGS(p); apply(p, a === A.cancel ? { t: 'cancel' } : { t: 'deal', with: a - A.deal }); await step([[a, null]]); }
    else { const a = choose(p); apply(p, a); await step([[a.t === 'cancel' ? A.cancel : A.deal + a.with, null]]); }
    return sync({ t: 'deal' });
  }

  async function discards() {
    const order = [0, 1, 2, 3].slice(0, n).map(i => (st.turn + i) % n).filter(q => st.discard[q]);
    const singles = cards => { const l = []; cards.forEach((c, r) => { for (let i = 0; i < c; i++) l.push([A.discard + RT[r], null]); }); return l; };
    if (!anyGS) { // arena order for the referee, the mirror catches up afterwards
      const by = {}; while (st.phase === 'discard') { const q = E.actors(st)[0], a = choose(q); by[q] = a.cards; apply(q, a); }
      for (const q of order) await step(singles(by[q]));
      return sync({ t: 'discard' });
    }
    for (const q of order) {
      if (isGS(q, 'rob')) {
        const cards = [0, 0, 0, 0, 0];
        for (let k = st.discard[q]; k > 0; k--) { const a = await actGS(q); cards[RT[a - A.discard]]++; await step([[a, null]]); }
        apply(q, { t: 'discard', cards });
      } else { const a = choose(q); apply(q, a); await step(singles(a.cards)); }
      await sync({ t: 'discard' });
    }
  }

  async function plain(p, a) { // one referee move that is one mirror step; a = our move
    if (a.t === 'stop') { apply(p, a); return sync({ t: 'stop' }); }
    if (a.t === 'offer') return offer(p, a.give, a.get);
    if (a.t === 'robber') return robber(p, a.h, a.from === undefined ? -1 : a.from);
    const inSetup = st.phase === 'setup', used = st.deck[st.deck.length - 1];
    apply(p, a);
    let id = -1, want = null;
    switch (a.t) {
      case 'settle': id = A.settle + M.vT[a.v]; break; case 'city': id = A.city + M.vT[a.v]; break; case 'road': id = A.road + M.eT[a.e]; break;
      case 'end': id = A.end; break; case 'bank': id = A.bank + RT[a.give] * 5 + RT[a.get]; break;
      case 'buy': id = A.buy; want = { seat: p, card: DT[used] }; break;
      case 'roll': if (st.phase === 'over' && !st.dice) return; id = A.roll; want = { dice: sum(st.dice) }; break; // won before rolling
      case 'play': id = a.card === 'K' ? A.knight : a.card === 'R' ? A.roads : a.card === 'M' ? A.mono + RT[a.r1] : A.yop + RT[a.r1] * 5 + RT[a.r2]; break;
      default: bad('unknown move ' + JSON.stringify(a));
    }
    if (!inSetup && (a.t === 'road' || a.t === 'settle')) roadsMoved = true;
    if (id === A.roads && !m.mask.includes(id)) { // our rules let the card be wasted, theirs don't let it be played
      if (st.phase === 'roads') bad('road card not playable in the mirror');
      bump(count, 'roadsWasted'); await ask({ c: 'patch', w: [put('player_dev', p * 5 + DT.R, m.dev[p][DT.R] - 1), put('player_total_dev', p, m.devs[p] - 1), put('dev_card_played', 0, 1)] });
    } else await step([[id, want]]);
    if (st.phase === 'over' && st.turns >= st.rules.maxTurns) return; // our turn limit: the mirror plays on
    return sync({ t: a.t });
  }

  function denied(p) { // moves taken off Good Settler's list
    const d = extra.slice();
    if (m.mask.includes(A.roads) && !roadsOpen(p)) d.push(A.roads);
    if (!o.trades) d.push(...TRADES); else for (let r = 0; r < 5; r++) { if (m.give[r]) d.push(A.want + r); if (m.want[r]) d.push(A.give + r); }
    return d.filter(a => m.mask.includes(a));
  }
  const isTrade = a => (a >= A.give && a <= A.open) || a === A.cancel;
  async function move(p) {
    const part = st.phase === 'setup' ? 'open' : st.phase === 'robber' ? 'rob' : 'main', b = brain(p, part), t = st.phase === 'main' && o.trades ? brain(p, 'trade') : b;
    if (b === t) return b === 'gs' ? playGS(p, await actGS(p, denied(p))) : plain(p, choose(p));
    if (t === 'gs') { // its next move is asked for: if that is part of an offer it happens, else Expert moves, with its own offers used up
      const a = await actGS(p, denied(p)); if (isTrade(a)) return playGS(p, a);
      const x = choose(p, Object.assign({}, st, { offers: 3 })); if (x.t === 'offer') bad('offer from the wrong half'); return plain(p, x);
    }
    const x = choose(p); if (x.t === 'offer') return plain(p, x);
    return playGS(p, await actGS(p, denied(p).concat(TRADES.filter(a => m.mask.includes(a)))));
  }
  async function playGS(p, a) {
    if ((a >= A.give && a < A.open) || a === A.cancel) { entry[entryAt[p]].compose++; await step([[a, null]]); return sync({ t: 'compose' }); }
    if (a === A.open) return offer(p, RT.map(r => m.give[r]), RT.map(r => m.want[r]), true);
    if (a >= A.robber && a < A.steal) {
      const h = M.h[a - A.robber], v = E.victims(st, p, h);
      if (v.length < 2) return robber(p, h, v.length ? v[0] : -1);
      await step([[a, null]]);
      const s = await actGS(p); return robber(p, h, (p + s - A.steal + 1) % SEATS, true);
    }
    let b;
    if (a < A.city) b = { t: 'settle', v: M.v[a] }; else if (a < A.road) b = { t: 'city', v: M.v[a - A.city] }; else if (a < A.roll) b = { t: 'road', e: M.e[a - A.road] };
    else if (a === A.roll) b = { t: 'roll' }; else if (a === A.end) b = { t: 'end' }; else if (a === A.buy) b = { t: 'buy' };
    else if (a >= A.bank && a < A.buy) b = { t: 'bank', give: RT[Math.floor((a - A.bank) / 5)], get: RT[(a - A.bank) % 5] };
    else if (a === A.knight) b = { t: 'play', card: 'K' }; else if (a === A.roads) b = { t: 'play', card: 'R' };
    else if (a >= A.yop && a < A.mono) b = { t: 'play', card: 'P', r1: RT[Math.floor((a - A.yop) / 5)], r2: RT[(a - A.yop) % 5] };
    else if (a >= A.mono && a < A.give) b = { t: 'play', card: 'M', r1: RT[a - A.mono] };
    else bad('unexpected move of theirs ' + a);
    return plain(p, b);
  }

  // ---- the game
  let error = null;
  try {
    const seats = {}; for (let s = 0; s < n; s++) if (who(s).gs) seats[s] = who(s).gs; else if (who(s).mix) seats[s] = 'online';
    await ask({ c: 'new', seed, res: M.h.map(h => (st.hexRes[h] < 0 ? 5 : RT[st.hexRes[h]])), num: M.h.map(h => st.hexNum[h] || 0), ports: st.ports.map(p => PT[p.type]), start: st.order[0], seats, shadow: [0, 1, 2, 3].slice(0, n).filter(s => who(s).mix), fair: o.fair });
    await sync({ t: 'new' });
    while (st.phase !== 'over') {
      if (st.phase === 'discard') { await discards(); continue; }
      const p = E.actors(st)[0];
      await move(p);
    }
  } catch (e) { if (e instanceof Mismatch || /Error/.test(e.name)) error = `game ${g} turn ${st.turns} ${st.phase}: ${e.message} | last ${trail.slice(-6).join(' ')}`; else throw e; }
  const vps = st.players.map((_, i) => E.vp(st, i)), S = E.stats(st) || [];
  return { error, winEntry: error ? -1 : entryAt[st.winner], seat: st.winner, lone: seatOf(0), turns: st.turns, timeout: !error && st.turns >= st.rules.maxTurns ? 1 : 0, count, entry,
    vp: [0, 1, 2, 3].slice(0, n).map(j => vps[seatOf(j)]), stat: [0, 1, 2, 3].slice(0, n).map(j => { const s = S[seatOf(j)]; return { deal: s.deal, offer: s.offer, bank: s.bank + s.port, buy: s.buy, got: sum(s.got) }; }) };
}

module.exports = { playGame, decode, RT, A };
