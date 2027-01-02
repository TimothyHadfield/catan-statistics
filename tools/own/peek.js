// Does the look-ahead see anything it can't know? Asked in the arena's own games (tools/own/teacher.js: table, player), not in a unit test
// (docs/own-deep-plan.md). At every move of the look-ahead player the REAL table is changed in all it can't know (other hands, cards,
// deck order, seeds of dice and deck, who can pay an offer, stolen cards in the log) and it is asked again with the same search numbers:
//   legal  = hands and cards dealt from what is publicly possible; random = the others' cards simply mixed.
// Its notes come from changed tables too, all game long. Everything must be the same: the move, every score of every answer.
// Streams: the game and the made-up tables use one generator, whose numbers lie on a single circle; "steps" = how far the numbers of a
// made-up table lie from those the real table will use next. Dice and next card must agree no more often than by chance.
//   node tools/own/peek.js --name own@t16:net.bin --seed 5024 --games 24 --procs 4 --json out.json        ($OWN_PLAYERS as for games.js)
// Two planted faults run after it: the made-up table is the real one (peek), or it gets the real seed (seed). Both must be caught.
'use strict';
const fs = require('fs'), path = require('path'), pool = require('./pool.js');
const { mulberry } = require('../../tests/arena.js'), STEP = 0x6d2b79f5, NEAR = 5000;
const inverse = (() => { let x = 1n; for (let i = 0; i < 6; i++) x = BigInt.asUintN(32, x * (2n - BigInt(STEP) * x)); return Number(x); })(); // STEP * inverse = 1 on 32 bits
const steps = (from, to) => Math.imul(to - from | 0, inverse); // how many numbers after "from" the generator stands at "to"

function play(m) {
  const big = m.name.startsWith('big@'), n = (m.table && m.table.players) || 4, ALL = Array.from({ length: n }, (_, q) => q); // big: big-player.js, tables of 5 and 6
  const T = require('./teacher.js'), E = require('../../js/engine.js'), D = big ? require('./big-load.js').Deep : require('../../js/own/own-deep.js');
  const [, k, f] = m.name.match(/^(?:own|big)@([\w-]+):(.*)$/), copy = x => JSON.parse(JSON.stringify(x)); let now = null; // the table as it lies before the player in this call
  const fault = { peek: () => JSON.stringify({ ...copy(now), log: [], hist: undefined, histVp: undefined }), seed: (S, rng) => { const w = JSON.parse(D.world(S, rng)); w.dseed = now.seed; return JSON.stringify(w); } }[m.fault];
  const ai = fault ? D.make(big ? require('./big-player.js').net(f) : T.own(f), { ...JSON.parse(fs.readFileSync(process.env.OWN_PLAYERS, 'utf8'))[k], world: fault }) : T.player(m.name), plain = T.player(big ? 'big:' + f : 'own@plain:' + f), seat = m.g % n, rng = mulberry(m.seed * 77 + m.g);
  const r = { g: m.g, moves: 0, looks: 0, kinds: {}, asked: 0, different: 0, first: null, hands: 0, decks: 0, seeds: 0, near: 0, closest: 2 ** 31, dice: [], card: [] };
  const mix = l => { for (let j = l.length - 1; j > 0; j--) { const z = Math.floor(rng() * (j + 1)); [l[j], l[z]] = [l[z], l[j]]; } return l; };
  // the same table with other hidden cards; w = a table dealt from public knowledge, or null = simply mixed
  function changed(st, p, w) {
    const k = copy(st), others = ALL.filter(q => q !== p);
    if (w) { for (const q of others) for (const x of ['res', 'dev', 'fresh', 'vpCards']) k.players[q][x] = copy(w.players[q][x]); k.deck = w.deck.slice(); }
    else {
      const cards = mix(others.flatMap(q => k.players[q].res.flatMap((c, i) => Array(c).fill(i)))), dev = mix(others.flatMap(q => k.players[q].dev).concat(k.deck));
      for (const q of others) { const Q = k.players[q], n = E.sum(Q.res), d = Q.dev.length, f = Q.fresh.length; Q.res = [0, 0, 0, 0, 0]; cards.splice(0, n).forEach(c => { Q.res[c]++; }); Q.dev = dev.splice(0, d); Q.vpCards = Q.dev.filter(c => c === 'V').length; Q.fresh = Q.dev.slice(0, f); } k.deck = dev;
    }
    for (const e of k.log) if (e.k === 'robber' && e.p !== p && e.from !== p && e.from >= 0) e.r = Math.floor(rng() * 5);
    if (k.phase === 'trade' && k.offer.stage === 'ask') { const o = k.offer, d = q => (q - o.from + n) % n; o.resp = o.resp.map((x, q) => (d(q) > d(p) ? (E.canPay(k.players[q].res, o.get) ? null : false) : x)); }
    k.seed = Math.floor(rng() * 4294967296) | 0; return k;
  }
  const memo = mem => new Map([...mem].map(([a, b]) => [a, copy(b)]));
  const ask = (st, p, s, memory) => { const got = []; now = st; const a = ai.choose(st, p, mulberry(s), { memory, key: 'g', look: x => got.push(x) }); return { a, got, text: JSON.stringify([a, got.map(x => [x.kind, x.C, x.q, x.best])]) }; };
  const shadow = ctx => ctx.shadow || (ctx.shadow = new Map());
  const guarded = {
    level: 'expert',
    choose(st, p, rng0, ctx) {
      const s = Math.floor(rng0() * 2147483647), sh = shadow(ctx), was = memo(sh), S = D.start(st, p, { memory: memo(sh) }), real = ask(st, p, s, ctx.memory); r.moves++;
      const tries = [[changed(st, p, JSON.parse(D.world(S, rng))), sh], [changed(st, p, null), was]];
      if (!real.got.length) { ask(tries[0][0], p, s, sh); return real.a; } // no look-ahead at this move: only the notes go on
      r.looks += real.got.length; for (const x of real.got) r.kinds[x.kind] = (r.kinds[x.kind] || 0) + 1;
      for (const [t, mem] of tries) {
        const o = ask(t, p, s, mem); r.asked += real.got.length; if (o.text !== real.text) { r.different++; r.first = r.first || { turn: st.turns, phase: st.phase, real: real.a, other: o.a }; }
        if (JSON.stringify(t.players) !== JSON.stringify(st.players)) r.hands++; if (t.deck.join() !== st.deck.join()) r.decks++; if (t.seed !== st.seed) r.seeds++;
      }
      const roll = seed => { const x = mulberry(seed); return 2 + Math.floor(x() * 6) + Math.floor(x() * 6); }, unseen = st.deck.concat(...st.players.map((Q, q) => (q === p ? [] : Q.dev))), top = st.deck[st.deck.length - 1];
      for (const x of real.got) {
        let d = 0, c = 0; for (const t of x.W) { const w = JSON.parse(t); for (const y of [w.seed, w.dseed]) { const n = Math.abs(steps(st.seed, y)); r.closest = Math.min(r.closest, n); if (n < NEAR) r.near++; } if (roll(w.dseed) === roll(st.seed)) d++; if (top !== undefined && w.deck[w.deck.length - 1] === top) c++; }
        const v = roll(st.seed); r.dice.push(d / x.W.length - (6 - Math.abs(v - 7)) / 36); if (top !== undefined) r.card.push(c / x.W.length - unseen.filter(y => y === top).length / unseen.length);
      }
      return real.a;
    },
    observe(st, p, ctx) { ai.observe(st, p, ctx); ai.observe(changed(st, p, null), p, { memory: shadow(ctx) }); },
  };
  T.table(ALL.map(q => (q === seat ? guarded : plain)), (m.seed * 100003 + Math.floor(m.g / n)) >>> 0, 'ours', null, null, (m.table || {}).rules); return r;
}
const over = l => { const n = l.length, a = l.reduce((x, y) => x + y, 0) / Math.max(1, n), s = Math.sqrt(l.reduce((x, y) => x + (y - a) ** 2, 0) / Math.max(1, n - 1) / Math.max(1, n)); return { points: +(100 * a).toFixed(2), z: +(s ? a / s : 0).toFixed(1) }; }; // more often than by chance
function sum(l) {
  const add = k => l.reduce((a, r) => a + r[k], 0), kinds = {}; for (const r of l) for (const k in r.kinds) kinds[k] = (kinds[k] || 0) + r.kinds[k];
  return { games: l.length, moves: add('moves'), looks: add('looks'), askedAgain: add('asked'), movesDifferent: add('different'), first: l.map(r => r.first).find(Boolean) || null, handsChanged: add('hands'), decksChanged: add('decks'), seedsChanged: add('seeds'), seedsNear: add('near'), closestSteps: Math.min(...l.map(r => r.closest)), diceAboveChance: over(l.flatMap(r => r.dice)), cardAboveChance: over(l.flatMap(r => r.card)), kinds };
}
const clean = s => s.looks > 0 && s.movesDifferent === 0 && s.seedsNear === 0 && Math.abs(s.diceAboveChance.z) < 4 && Math.abs(s.cardAboveChance.z) < 4;
// the search numbers of the arena's own players against the numbers of their boards: boards on which one runs into the other within a game
function arena(seeds, games) { const { searchSeed } = require('./teacher.js'); let near = 0, n = 0, closest = 2 ** 31; for (const s of seeds) for (let b = 0; b < games / 4; b++) for (let q = 0; q < 4; q++) { const seed = (s * 100003 + b) >>> 0, d = Math.abs(steps(seed, searchSeed(seed, q))); n++; closest = Math.min(closest, d); if (d < 1e6) near++; } return { boards: n / 4, players: n, withinAMillion: near, closest }; }
async function main(o) {
  const go = async (fault, games) => sum(await pool.run(__filename, Array.from({ length: games }, (_, g) => ({ name: o.name, seed: o.seed, table: o.table, g, fault })), o.procs, {})); if (o.table && (o.table.players !== 4) !== o.name.startsWith('big@')) throw new Error('own@ sits at tables of 4, big@ at 5 and 6');
  const out = { kind: 'peek', id: o.id || 'peek', name: o.name.replace(/:.*/, ''), seed: o.seed, real: await go('', o.games), peek: await go('peek', o.faults || 2), seedFault: await go('seed', o.faults || 2), arena: arena(o.check || [5050, 5051], 2000) };
  out.pass = clean(out.real); out.caught = out.peek.movesDifferent > 0 && out.seedFault.seedsNear > 0 && out.seedFault.diceAboveChance.z > 4;
  if (o.json) { fs.mkdirSync(path.dirname(path.resolve(o.json)), { recursive: true }); fs.writeFileSync(o.json, JSON.stringify(out)); } console.log(text(out)); if (!out.pass || !out.caught) throw new Error('the hidden-information check failed'); return out;
}
const text = x => `**Hidden information, ${x.name}, seed ${x.seed}: ${x.pass ? 'clean' : 'NOT CLEAN'}; planted faults ${x.caught ? 'both caught' : 'NOT CAUGHT'}**\n\n\`real ${JSON.stringify(x.real)}\`\n\n\`fault peek ${JSON.stringify(x.peek)}\`\n\n\`fault seed ${JSON.stringify(x.seedFault)}\`\n\n\`the arena's search numbers against its boards ${JSON.stringify(x.arena)}\`\n`;
module.exports = { main, text, play, sum, steps, arena };
if (require.main === module) {
  if (pool.child()) pool.serve(play);
  else { const o = { seed: 5024, games: 4, procs: 1 }, v = process.argv.slice(2); for (let i = 0; i < v.length; i++) { const k = v[i].slice(2); o[k] = /^\d+$/.test(v[i + 1]) ? +v[++i] : v[++i]; } main(o).catch(e => { console.error(e); process.exit(1); }); }
}
