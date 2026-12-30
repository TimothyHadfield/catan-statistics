// The bridge to Longroad's agents (docs/apex-match-plan.md). Its program only runs on GitHub, so a stand-in answers here; the same
// questions next to Longroad's own are checked there by tools/apex/twin.py.
'use strict';
const test = require('node:test'), assert = require('node:assert'), fs = require('fs'), os = require('os'), path = require('path');
const E = require('../js/engine.js'), Hard = require('./hard-2026-12.js'), M = require('../tools/match/map.js'), T = require('../tools/own/teacher.js');
const B = require('../tools/apex/bridge.js'), G = require('../tools/apex/games.js'), Ask = require('../tools/apex/ask.js'), { mulberry } = require('./arena.js');
const hard = { choose: (st, p, rng) => Hard.choose(st, p, rng), level: 'hard' };

// says any legal move, and often an offer; everything it was asked is kept
function standIn(seed, seen) {
  const rng = mulberry(seed);
  return (seat, line) => {
    const q = JSON.parse(line), p = q.position, hand = p.players[p.me].hand; if (seen) seen.push(q);
    if (p.phase === 'main' && p.offers_left > 0 && rng() < 0.5) { const give = hand.map((c, r) => (c ? r : -1)).filter(r => r >= 0), g = give[Math.floor(rng() * give.length)], w = (g + 1 + Math.floor(rng() * 4)) % 5; if (g !== undefined) return `offer 1${E.RES[g]} for ${1 + Math.floor(rng() * 2)}${E.RES[w]}`; }
    if (p.phase === 'trade answers' && q.legal.includes('accept') && rng() < 0.7) return 'accept';
    const build = q.legal.filter(m => /^(city|settlement|buy|knight|plenty|monopoly|roadbuilding)/.test(m)), l = build.length && rng() < 0.8 ? build : q.legal; return l[Math.floor(rng() * l.length)];
  };
}

test('places: the turned board of Longroad lies on ours, and its harbours are the ones our net also learned on', () => {
  // spot checks with the numbers printed in its examples/geometry.json
  const at = (l, i) => [l[i].x, l[i].y].map(x => +x.toFixed(3)), near = (a, b) => assert.ok(Math.hypot(a[0] - b[0], a[1] - b[1]) < 0.01, a + ' ' + b);
  for (const [k, p] of [[0, [0, -1]], [10, [1.732, 2]], [25, [4.330, -0.5]], [38, [-3.464, 2]], [45, [-1.732, -4]], [53, [3.464, -2]]]) near(at(E.G.V, B.MAP.v[k]), p);
  for (const [k, p] of [[3, [-0.866, 1.5]], [7, [3.464, 0]], [10, [0, 3]], [15, [-1.732, -3]], [18, [2.598, -1.5]]]) near(at(E.G.HEXES, B.MAP.h[k]), p);
  B.HEXV.forEach((l, h) => assert.deepStrictEqual(l.map(v => B.MAP.v[v]).sort((a, b) => a - b), E.G.hexVerts[B.MAP.h[h]].slice().sort((a, b) => a - b)));
  B.EDGES.forEach((p, e) => assert.deepStrictEqual(p.map(v => B.MAP.v[v]).sort((a, b) => a - b), E.G.E[B.MAP.e[e]].v));
  assert.deepStrictEqual(B.MAP.ports.slice().sort((a, b) => a - b), M.ports.slice().sort((a, b) => a - b));
});

test('the table here plays the same games as tools/own/teacher.js', () => {
  const chancy = { choose: (st, p, rng) => { const l = E.legal(st, p).filter(a => a.t !== 'cancel'); return rng() < 0.2 && l.length ? l[Math.floor(rng() * l.length)] : Hard.choose(st, p, rng); }, level: 'hard' };
  { const a = T.table([chancy, hard, hard, chancy], 5, 'theirs'), b = G.table([chancy, hard, hard, chancy], 5, { ports: 'theirs' }); assert.deepStrictEqual(b, a); }
  for (const seed of [3, 4]) for (const ports of ['ours', 'theirs']) { const a = T.table([hard, hard, hard, hard], seed, ports), b = G.table([hard, hard, hard, hard], seed, { ports }); assert.deepStrictEqual(b, a); }
});

test('whole games: every question is a possible position, every kind comes up, nothing is refused, offers go both ways', () => {
  const kinds = {}, count = [0, 1, 2, 3].map(() => ({})), bad = []; let offers = 0;
  for (let g = 0; g < 8; g++) {
    const seen = [], lone = g % 4, p = B.make(standIn(g, seen)); G.table([0, 1, 2, 3].map(q => (q === lone || g > 3 ? p : hard)), 40 + g, { ports: 'theirs', count, bad: x => bad.push(x) });
    for (const q of seen) {
      const s = q.position, P = s.players, all = a => a.reduce((x, y) => x + y, 0); kinds[s.phase] = (kinds[s.phase] || 0) + 1; assert.strictEqual(new Set(q.legal).size, q.legal.length);
      assert.strictEqual(all(s.bank) + all(P.map(x => x.cards)), 95); assert.strictEqual(all(s.unseen), s.deck + all(P.filter((_, i) => i !== s.me).map(x => x.development)));
      for (const x of P) assert.ok(Math.abs(all(x.expected) - x.cards) < 0.01, 'expected adds up'); for (let r = 0; r < 5; r++) assert.ok(Math.abs(all(P.map(x => x.expected[r])) + s.bank[r] - 19) < 0.01, 'expected and bank');
      assert.ok(P.every((x, i) => (x.hand === null) === (i !== s.me))); assert.deepStrictEqual(P[s.me].expected, P[s.me].hand); assert.ok(q.board.harbours.every(h => h.trades));
      assert.ok(P[s.me].playable.every((c, i) => c <= P[s.me].development_hand[i] - P[s.me].bought[i])); if (s.phase === 'trade answers') assert.strictEqual(P[s.turn_player].cards >= all(s.offer.give), true); offers += s.phase === 'trade choice' ? 1 : 0;
    }
  }
  for (const k of ['setup settlement', 'setup road', 'before the roll', 'main', 'discard', 'robber', 'road building', 'trade answers', 'trade choice']) assert.ok(kinds[k] > 3, k + ' ' + kinds[k]);
  const all = k => count.reduce((a, c) => a + (c[k] || 0), 0); assert.deepStrictEqual([bad.length, all('illegal'), all('offerLost'), all('refused'), all('discardUnclear')], [0, 0, 0, 0, 0]); assert.ok(offers > 20 && all('dealsOwn') > 20 && all('dealsOwn') === all('dealsOther'));
});

// swap what the seat can't see: the other hands among themselves (same sizes), their dev cards with the deck, cards stolen between others
function swapHidden(st, p, rng) {
  const k = JSON.parse(JSON.stringify(st)), o = [0, 1, 2, 3].filter(q => q !== p), pool = o.flatMap(q => k.players[q].res.flatMap((c, r) => Array(c).fill(r))), dev = o.flatMap(q => k.players[q].dev).concat(k.deck);
  const mix = l => { for (let j = l.length - 1; j > 0; j--) { const z = Math.floor(rng() * (j + 1)); [l[j], l[z]] = [l[z], l[j]]; } }; mix(pool); mix(dev);
  for (const q of o) { const Q = k.players[q], s = E.sum(Q.res), d = Q.dev.length, f = Q.fresh.length; Q.res = [0, 0, 0, 0, 0]; pool.splice(0, s).forEach(r => { Q.res[r]++; }); Q.dev = dev.splice(0, d); Q.vpCards = Q.dev.filter(c => c === 'V').length; Q.fresh = Q.dev.slice(0, f); }
  k.deck = dev; for (const e of k.log) if (e.k === 'robber' && e.p !== p && e.from !== p && e.from >= 0) e.r = (e.r + 1 + Math.floor(rng() * 4)) % 5;
  k.seed = Math.floor(rng() * 1e9); return k;
}
// leak = a planted fault: what a question would look like if it looked at the real table
function questionsAgree(leak) {
  const rng = mulberry(6); let swaps = 0, steals = 0; const kinds = {};
  for (let g = 0; g < 4; g++) {
    let st = E.newGame([0, 1, 2, 3].map(i => ({ name: 'P' + i, kind: 'cpu', level: 'hard' })), {}, 60 + g); st.ports = st.ports.map((x, i) => ({ e: M.ports[i], type: x.type }));
    const mine = [0, 1, 2, 3].map(() => B.fresh(4)), other = [0, 1, 2, 3].map(() => B.fresh(4));
    for (let i = 0; st.phase !== 'over' && i < 700; i++) {
      for (let p = 0; p < 4; p++) { // the notes of `other` are kept from swapped tables only
        const k = swapHidden(st, p, rng), a = B.cut(st, p), b = B.cut(k, p), l = st.log[st.log.length - 1]; if (JSON.stringify(k.players) !== JSON.stringify(st.players)) swaps++; if (l && l.k === 'robber' && l.from >= 0 && l.p !== p && l.from !== p) steals++;
        B.follow(a, p, mine[p]); B.follow(b, p, other[p]); if (!E.actors(st).includes(p)) continue; kinds[st.phase] = 1;
        const x = B.question(a, p, mine[p]), y = B.question(b, p, other[p]); if (leak) { leak(x, st, p); leak(y, k, p); } if (JSON.stringify(x) !== JSON.stringify(y)) return { same: false };
      }
      const p = T.actor(st); st = E.apply(st, p, Hard.choose(st, p, rng));
    }
  }
  return { same: true, swaps, steals, kinds };
}
test('seat-fair: swapping the hidden cards of the others leaves every question as it was, and a planted leak is caught', () => {
  const r = questionsAgree(); assert.strictEqual(r.same, true); assert.ok(r.swaps > 1000 && r.steals > 20, JSON.stringify(r)); for (const k of ['setup', 'roll', 'main', 'robber', 'trade', 'discard']) assert.ok(r.kinds[k], k);
  const next = p => (p + 1) % 4;
  assert.strictEqual(questionsAgree((q, st, p) => { q.position.players[next(p)].expected = st.players[next(p)].res; }).same, false, 'a leaked hand');
  assert.strictEqual(questionsAgree((q, st, p) => { q.position.players[next(p)].points += st.players[next(p)].vpCards; }).same, false, 'a leaked point card');
  assert.strictEqual(questionsAgree((q, st) => { q.position.unseen[0] = st.deck.filter(c => c === 'K').length; }).same, false, 'the real deck');
});

test('the count of the others\' cards: exact until a card is stolen unseen, close afterwards', () => {
  const rng = mulberry(3); let exact = 0, err = 0, base = 0;
  for (let g = 0; g < 4; g++) {
    let st = E.newGame([0, 1, 2, 3].map(i => ({ name: 'P' + i, kind: 'cpu', level: 'hard' })), {}, 90 + g), hidden = false; const m = B.fresh(4);
    for (let i = 0; st.phase !== 'over' && i < 900; i++) {
      const vw = B.cut(st, 0), l = st.log[st.log.length - 1]; if (l && l.k === 'robber' && l.from > 0 && l.p > 0) hidden = true; B.follow(vw, 0, m);
      const left = [0, 1, 2, 3, 4].map(r => 19 - st.bank[r] - st.players[0].res[r]), all = left.reduce((a, b) => a + b, 0);
      for (let p = 1; p < 4; p++) { const R = st.players[p].res, s = E.sum(R); if (!hidden) { assert.ok(R.every((c, r) => Math.abs(c - m.est[p][r]) < 1e-6), JSON.stringify([R, m.est[p]])); exact++; } else R.forEach((c, r) => { err += Math.abs(c - m.est[p][r]); base += Math.abs(c - (all ? left[r] / all * s : 0)); }); }
      const p = T.actor(st); st = E.apply(st, p, Hard.choose(st, p, rng));
    }
  }
  assert.ok(exact > 100, String(exact)); assert.ok(err < base * 0.3, `off by ${(err / base).toFixed(3)} of a guess by hand size`);
});

test('no player trades: nobody offers, and the question says so', () => {
  const seen = [], count = [0, 1, 2, 3].map(() => ({})); G.table([B.make(standIn(9, seen)), hard, hard, hard], 77, { ports: 'theirs', trades: false, count });
  assert.ok(seen.length > 20 && seen.every(q => q.position.offers_left === 0 && q.setup.rules.max_proposals === 0 && !q.position.phase.startsWith('trade'))); assert.ok(count.every(c => !c.offers && !c.askedToTrade && !c.illegal && !c.offerLost));
});

test('offers: three a turn are told truly, and bad answers are counted, not played', () => {
  let left = [], turn = -1; const greedy = (s, line) => { const q = JSON.parse(line), p = q.position; if (p.phase !== 'main') return p.phase === 'trade answers' ? 'reject' : q.legal[0]; if (p.turn !== turn) { turn = p.turn; left.push([]); } left[left.length - 1].push(p.offers_left); const g = p.players[p.me].hand.findIndex(c => c); return p.offers_left && g >= 0 ? `offer 1${E.RES[g]} for 4${E.RES[(g + 1) % 5]}` : 'end'; };
  const count = [0, 1, 2, 3].map(() => ({})); let st = null; try { G.table([B.make(greedy), hard, hard, hard], 5, { ports: 'theirs', count }); } catch (e) { throw e; }
  const full = left.filter(l => l.length > 1); assert.ok(full.length > 5); for (const l of full) assert.deepStrictEqual(l, [3, 2, 1, 0].slice(0, l.length)); assert.ok(full.some(l => l.length === 4)); assert.ok(!count[0].illegal);
  for (const [say, key] of [['offer 9ore for 1wood', 'offerLost'], ['offer 1wood for 1wood', 'offerLost'], ['jump', 'illegal'], ['settlement 99', 'illegal']]) {
    const c = [0, 1, 2, 3].map(() => ({})), bad = []; G.table([B.make((s, line) => { const q = JSON.parse(line); return q.position.phase === 'main' && q.position.offers_left ? say : q.legal[0]; }), hard, hard, hard], 6, { ports: 'theirs', count: c, bad: x => bad.push(x) }); assert.ok(c[0][key] > 0, say); assert.strictEqual(bad.length, c[0][key]);
  }
});

test('the line to another program: one for every seat, a stop and a silence are noticed', () => {
  const f = path.join(fs.mkdtempSync(path.join(os.tmpdir(), 'apex-')), 'echo.js');
  fs.writeFileSync(f, "let n=0;require('readline').createInterface({input:process.stdin}).on('line',l=>{n++;if(l==='die'){console.error('oh no');process.exit(3);}if(l!=='quiet')console.log(l+' '+n);});");
  const ask = Ask.open([process.execPath, f], 3000); assert.strictEqual(ask(0, 'a'), 'a 1'); assert.strictEqual(ask(0, 'b'), 'b 2'); assert.strictEqual(ask(1, 'c'), 'c 1');
  assert.throws(() => ask(1, 'die'), /exit 3.*oh no/s); assert.strictEqual(ask(1, 'd'), 'd 1'); assert.throws(() => ask(0, 'quiet'), e => e.late === true); assert.strictEqual(ask(0, 'e'), 'e 1');
});

test('the line to another program: a wake-up without an answer never brings back the answer before', () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'apex-')), f = path.join(dir, 'echo.js'), w = path.join(dir, 'wake.js');
  fs.writeFileSync(f, "require('readline').createInterface({input:process.stdin}).on('line',l=>setTimeout(()=>console.log(l),2));");
  fs.writeFileSync(w, "const {workerData:d}=require('worker_threads'),f=new Int32Array(d,0,1),end=Date.now()+20000;while(Date.now()<end&&Atomics.load(f,0)!==-1)Atomics.notify(f,0);"); // wakes the sleeper all the time
  const ask = Ask.open([process.execPath, f], 5000); assert.strictEqual(ask(0, 'first'), 'first'); const sab = ask.sab, waker = new (require('worker_threads').Worker)(w, { workerData: sab }); waker.unref();
  const got = []; for (let i = 0; i < 300; i++) got.push(ask(i % 2, 'q' + i)); waker.terminate(); assert.deepStrictEqual(got, got.map((_, i) => 'q' + i));
});
