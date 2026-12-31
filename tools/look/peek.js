// Does the look-ahead, as the site plays it, see anything it can't know? After tools/own/peek.js of branch own-deep, but on the page's own way:
// js/expert-client.js -> js/own/look-client.js -> the leading worker (own-look.js lead) -> the playing workers, all in this process.
// At every move of the look-ahead player the REAL table is changed in all it can't know (other hands, cards, deck order, seeds of dice and deck,
// who can pay an offer, stolen cards in the log) and it is asked again with the same search numbers:
//   legal = hands and cards dealt from what is publicly possible; random = the others' cards simply mixed.
// Its notes and card counting come from changed tables too, all game long. Everything must be the same: the question that leaves the page, the
// move, every score of every answer. The made-up dice and next card must agree with the real ones no more often than by chance.
//   node tools/look/peek.js --games 24 --procs 4 --seed 5090 --json out.json
// Planted faults, which must all be caught: peek = the made-up table is the real one; seed = it gets the real seed; view = the page sends the
// whole table instead of the seat's view.
'use strict';
const fs = require('fs'), os = require('os'), path = require('path'), { fork } = require('child_process');
const K = require('./kit.js'), L = require('../../js/own/own-look.js'), Fast = require('../../js/own/own-fast.js'), LC = require('../../js/own/look-client.js'), Client = require('../../js/expert-client.js'), Clock = require('../../js/own/look-clock.js'), XP = require('../../js/expert.js'), AI = require('../../js/ai.js');
const { E, X, P, D, mulberry, LIMITS } = K, STEP = 0x6d2b79f5, NEAR = 5000, copy = x => JSON.parse(JSON.stringify(x));
const inverse = (() => { let x = 1n; for (let i = 0; i < 6; i++) x = BigInt.asUintN(32, x * (2n - BigInt(STEP) * x)); return Number(x); })(), steps = (from, to) => Math.imul(to - from | 0, inverse); // how many numbers after "from" the generator stands at "to"

let net = null;
function play(m) {
  net = net || Fast.best(K.weights()); const seat = m.g % 4, rng = mulberry(m.seed * 77 + m.g), size = mulberry(m.seed * 13 + m.g); let now = null, got = null, question = null, seed = 0, worlds = 8;
  const fault = { peek: () => JSON.stringify({ ...copy(now), log: [], hist: undefined, histVp: undefined }), seed: (S, r) => { const w = JSON.parse(D.world(S, r)); w.dseed = now.seed; return JSON.stringify(w); } }[m.fault];
  const player = () => { const ai = D.make(net, {}), w = { postMessage(d) { d = copy(d); setImmediate(() => { const c = ai.counter.calls, r = ai.playout(d.g.w, { me: d.S.me, notes: d.S.notes, vw: { phase: d.S.setup ? 'setup' : 'main' } }, d.g.forced, [d.g.rounds], false); w.onmessage({ data: { job: d.job, at: d.at, v: r.v[0], calls: ai.counter.calls - c } }); }); } }; return w; };
  const lead = L.lead(net, L.pool([player(), player()]), { limits: LIMITS, world: fault, worlds: () => worlds, look: x => got.push(x) });
  const leading = () => { const w = { terminate() {}, postMessage(d) { d = copy(d); if (d.open) { setImmediate(() => w.onmessage({ data: { id: d.id, ok: true, rate: 2 } })); return; } question = JSON.stringify([d.view, d.seat, d.notes, d.tracker, d.budget]); d.seed = seed; lead.move(d).then(r => w.onmessage({ data: { id: d.id, ...r } }), e => w.onmessage({ data: { id: d.id, error: String(e.stack || e) } })); } }; return w; };
  const Ahead = LC.make({ worker: leading, weights: K.MASTER.weights, limits: LIMITS, cores: 8, slack: 3e6 }), fell = [], cut = m.fault === 'view' ? { ...XP, seatView: st => copy(st) } : XP;
  const C = Client.make({ Expert: cut, Own: X, Ahead, AI, E, worker: () => ({ postMessage(d) { setImmediate(() => { throw new Error('the look-ahead gave no move: ' + JSON.stringify(Ahead.last) + ' ' + d.seat); }); } }), key: () => 'g' });
  const plain = P.make(P.brain(net), { quick: true, limits: LIMITS }), ctx = [0, 1, 2, 3].map(() => ({ memory: new Map() })), real = new Map(), shadow = new Map();
  const r = { g: m.g, moves: 0, looks: 0, kinds: {}, asked: 0, different: 0, questions: 0, first: null, hands: 0, decks: 0, seeds: 0, near: 0, closest: 2 ** 31, dice: [], card: [] };
  const mix = l => { for (let j = l.length - 1; j > 0; j--) { const z = Math.floor(rng() * (j + 1)); [l[j], l[z]] = [l[z], l[j]]; } return l; };
  // the same table with other hidden cards; w = a table dealt from public knowledge, or null = simply mixed
  function changed(st, w) {
    const p = seat, k = copy(st), others = [0, 1, 2, 3].filter(q => q !== p);
    if (w) { for (const q of others) for (const x of ['res', 'dev', 'fresh', 'vpCards']) k.players[q][x] = copy(w.players[q][x]); k.deck = w.deck.slice(); }
    else {
      const cards = mix(others.flatMap(q => k.players[q].res.flatMap((c, i) => Array(c).fill(i)))), dev = mix(others.flatMap(q => k.players[q].dev).concat(k.deck));
      for (const q of others) { const Q = k.players[q], n = E.sum(Q.res), d = Q.dev.length, f = Q.fresh.length; Q.res = [0, 0, 0, 0, 0]; cards.splice(0, n).forEach(c => { Q.res[c]++; }); Q.dev = dev.splice(0, d); Q.vpCards = Q.dev.filter(c => c === 'V').length; Q.fresh = Q.dev.slice(0, f); } k.deck = dev;
    }
    for (const e of k.log) if (e.k === 'robber' && e.p !== p && e.from !== p && e.from >= 0) e.r = Math.floor(rng() * 5);
    if (k.phase === 'trade' && k.offer.stage === 'ask') { const o = k.offer, d = q => (q - o.from + 4) % 4; o.resp = o.resp.map((x, q) => (d(q) > d(p) ? (E.canPay(k.players[q].res, o.get) ? null : false) : x)); }
    k.seed = Math.floor(rng() * 4294967296) | 0; return k;
  }
  const memo = mem => new Map([...mem].map(([a, b]) => [a, copy(b)])), budget = (st, x) => { const c = Clock.make(); c.go(st, 0); return c.budget(st, x, 260, 0); };
  async function ask(st, memory) { got = []; now = st; question = null; const a = await C.move(st, seat, memory, null, null, budget(st, seat)); if (!a.ahead) throw new Error('not played by the look-ahead'); return { a: a.a, got, question, text: JSON.stringify([a.a, got.map(x => [x.kind, x.C, x.q, x.best])]) }; }
  const follow = (st, memory) => { XP.observe(st, seat, { memory, key: 'g' }); X.observe(st, seat, { memory, key: 'g', pub: true }); };
  async function guarded(st) {
    seed = Math.floor(rng() * 2147483647); worlds = 8 + 4 * Math.floor(size() * 3); const was = memo(shadow), S = D.start(st, seat, { memory: new Map() }), one = await ask(st, real); r.moves++;
    const tries = [[changed(st, JSON.parse(D.world(S, rng))), shadow], [changed(st, null), was]]; if (!one.got.length) tries.pop(); else { r.looks += one.got.length; for (const x of one.got) r.kinds[x.kind] = (r.kinds[x.kind] || 0) + 1; }
    for (const [t, mem] of tries) {
      const o = await ask(t, mem); r.asked++; if (o.question !== one.question) r.questions++; if (o.text !== one.text) r.different++; if (o.question !== one.question || o.text !== one.text) r.first = r.first || { turn: st.turns, phase: st.phase, real: one.a, other: o.a };
      if (JSON.stringify(t.players) !== JSON.stringify(st.players)) r.hands++; if (t.deck.join() !== st.deck.join()) r.decks++; if (t.seed !== st.seed) r.seeds++;
    }
    const roll = s => { const x = mulberry(s); return 2 + Math.floor(x() * 6) + Math.floor(x() * 6); }, unseen = st.deck.concat(...st.players.map((Q, q) => (q === seat ? [] : Q.dev))), top = st.deck[st.deck.length - 1];
    for (const x of one.got) {
      let d = 0, c = 0; for (const t of x.W) { const w = JSON.parse(t); for (const y of [w.seed, w.dseed]) { const n = Math.abs(steps(st.seed, y)); r.closest = Math.min(r.closest, n); if (n < NEAR) r.near++; } if (roll(w.dseed) === roll(st.seed)) d++; if (top !== undefined && w.deck[w.deck.length - 1] === top) c++; }
      const v = roll(st.seed); r.dice.push(d / x.W.length - (6 - Math.abs(v - 7)) / 36); if (top !== undefined) r.card.push(c / x.W.length - unseen.filter(y => y === top).length / unseen.length);
    }
    return one.a;
  }
  return (async () => {
    await Ahead.open(); // the time it takes to start would come off the first question's budget, a few ms more or less each time
    let st = K.newGame((m.seed * 100003 + Math.floor(m.g / 4)) >>> 0); st.players[seat].ahead = 1;
    while (st.phase !== 'over' && (!m.most || r.moves < m.most)) {
      const p = D.actor(st), a = p === seat ? await guarded(st) : plain.choose(st, p, null, ctx[p]); st = E.apply(st, p, a);
      for (let q = 0; q < 4; q++) if (q !== seat) plain.observe(st, q, ctx[q]); follow(st, real); follow(changed(st, null), shadow);
    }
    return r;
  })();
}
const over = l => { const n = l.length, a = l.reduce((x, y) => x + y, 0) / Math.max(1, n), s = Math.sqrt(l.reduce((x, y) => x + (y - a) ** 2, 0) / Math.max(1, n - 1) / Math.max(1, n)); return { points: +(100 * a).toFixed(2), z: +(s ? a / s : 0).toFixed(1) }; };
function sum(l) {
  const add = k => l.reduce((a, r) => a + r[k], 0), kinds = {}; for (const r of l) for (const k in r.kinds) kinds[k] = (kinds[k] || 0) + r.kinds[k];
  return { games: l.length, moves: add('moves'), looks: add('looks'), askedAgain: add('asked'), movesDifferent: add('different'), questionsDifferent: add('questions'), first: l.map(r => r.first).find(Boolean) || null, handsChanged: add('hands'), decksChanged: add('decks'), seedsChanged: add('seeds'), seedsNear: add('near'), closestSteps: Math.min(...l.map(r => r.closest)), diceAboveChance: over(l.flatMap(r => r.dice)), cardAboveChance: over(l.flatMap(r => r.card)), kinds };
}
const clean = s => s.looks > 0 && s.movesDifferent === 0 && s.questionsDifferent === 0 && s.seedsNear === 0 && Math.abs(s.diceAboveChance.z) < 4 && Math.abs(s.cardAboveChance.z) < 4;
function pool(jobs, procs) { // one game after the other to each child
  return new Promise((ok, no) => { const out = []; let at = 0, open = 0; for (let i = 0; i < Math.min(procs, jobs.length); i++) { const c = fork(__filename, ['--child']); open++; const next = () => { if (at < jobs.length) c.send(jobs[at++]); else c.disconnect(); }; c.on('message', d => { if (d.error) no(new Error(d.error)); else { out.push(d); console.log(`game ${d.g}: ${d.moves} moves, ${d.looks} looks, ${d.different} different, ${d.questions} questions different`); next(); } }); c.on('exit', code => { if (code) no(new Error('child stopped: ' + code)); if (!--open) ok(out); }); next(); } });
}
async function main(o) {
  const go = async (fault, games, most) => { console.log(fault || 'real'); return sum(await pool(Array.from({ length: games }, (_, g) => ({ seed: +o.seed, g, fault, most })), +o.procs)); }, save = x => { if (o.json) fs.writeFileSync(o.json, JSON.stringify(x)); };
  const out = { seed: +o.seed, faults: {} }; for (const f of ['peek', 'seed', 'view']) { out.faults[f] = await go(f, 2, 25); save(out); } out.real = await go('', +o.games, +o.most || 0);
  const F = out.faults; out.caught = { peek: F.peek.movesDifferent > 0, seed: F.seed.seedsNear > 0 && F.seed.diceAboveChance.z > 4, view: F.view.questionsDifferent > 0 }; out.pass = clean(out.real); save(out);
  console.log(JSON.stringify(out, null, 1)); console.log(out.pass ? 'CLEAN' : 'NOT CLEAN', JSON.stringify(out.caught)); if (!out.pass || Object.values(out.caught).includes(false)) process.exitCode = 1;
}
if (process.argv.includes('--child')) process.on('message', m => play(m).then(r => process.send(r), e => process.send({ error: String(e.stack || e) })));
else if (require.main === module) { const o = { seed: 5090, games: 4, procs: 1 }, v = process.argv.slice(2); for (let i = 0; i < v.length; i += 2) o[v[i].slice(2)] = v[i + 1]; main(o).catch(e => { console.error(e); process.exit(1); }); }
module.exports = { play, sum, clean };
