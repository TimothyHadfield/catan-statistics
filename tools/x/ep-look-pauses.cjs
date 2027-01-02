// A TEST, not on the site: how much of a person's wait in Explorers is only the page's pauses, and how many made-up tables the page's clock could
// then give a look (docs/expansions/ep-look-log.md, "Pauses first"). Counting, not timing: no made-up game is played, every ms comes from a table of costs.
//   node tools/x/ep-look-pauses.cjs --scen s4,s5 --games 10 --seed 934 --out file.json [--own 1]     --own 1: Hard's own thinking counts too
// Everybody plays plain Hard. The three computers are asked through ep-look.cjs, only to learn where a look would be and how many answers it has:
// it always keeps Hard's own answer. Pauses: js/app.js scheduleBots at Fast, 260 ms before every batch of computer moves, 350 more if the last entry of the log is a roll.
'use strict';
const fs = require('fs'), path = require('path'), ROOT = path.join(__dirname, '../..'), arg = (k, d) => { const i = process.argv.indexOf('--' + k); return i < 0 ? d : process.argv[i + 1]; };
let V = 0; Object.defineProperty(performance, 'now', { value: () => V, configurable: true }); // look-tables.cjs reads the time here: ours, moved by hand
const E = require(path.join(ROOT, 'js/engine.js')); require(path.join(ROOT, 'js/adapter.js')); require(path.join(ROOT, 'js/x/ep.js')); const HARD = require(path.join(ROOT, 'js/x/ep-ai.js')), { mulberry } = require(path.join(ROOT, 'tests/x-base-kit.cjs'));
const KIT = require('./kits.cjs').kits.ep, { make, FORMS, COST, clockView } = require('./ep-look.cjs'), LT = require('./look-tables.cjs'), K = require('../../js/own/look-clock.js');
// measured 2027-01-01, one core (ep-look-time.cjs): a made-up round of form A; Hard's own thinking a turn, over 6 looks a turn
const ONE = { s1: 23.2, s2: 25.3, s3: 28.1, s4: 35.3, s5: 47.6 }, TURN = { s1: 236, s2: 291, s3: 415, s4: 508, s5: 721 }, OWN = +arg('own', 0), FORM = FORMS.A;
HARD.tune({ MS: 1e12 }); // never by the clock: the same seed gives the same game

async function game(scen, g, seed) {
  const me = g % 4, G = KIT.game({ g, n: 4, seed, scen }), rng = mulberry(seed * 7919 + g); let st = E.newGame([0, 1, 2, 3].map(k => ({ name: 'P' + k, kind: 'cpu', level: 'hard' })), Object.assign({ first: G.first }, G.rules), (seed * 1000003 + g * 7907) >>> 0); st.stats = null;
  const ai = make(FORM), round = ONE[scen] / 4, c = Object.assign(COST(scen, FORM.mover), { round }), T = LT.timer(c), plain = K.make(), gone = OWN ? TURN[scen] / 6 : 0; ai.hard.tune({ MS: 1e12 });
  const crew = { run: async (S, L) => Object.assign(Array(L.length).fill(undefined), { calls: 0 }) }; // no answers in time: Hard's own stays, and its whole sailing plan is followed
  const fresh = () => ({ whole: 0, short: 0, real: 0, over: 0, think: 0, moves: 0, steps: 0, rolls: 0, looks: 0, got: [] }), W = []; let w = fresh(), mine = false, now = 0, now2 = 0, refused = 0;
  const setup = () => st.phase === 'setup' || st.phase === 'ep.setup', onTurn = () => (setup() ? E.actors(st)[0] : st.turn) === me, close = kind => { W.push(Object.assign(w, { kind, turns: st.turns })); w = fresh(); };
  while (st.phase !== 'over') {
    if (onTurn() && !mine && (setup() || st.phase === 'roll')) { mine = true; if (w.moves) close(setup() ? 'setup' : 'turn'); else w = fresh(); }
    const bots = E.actors(st).filter(p => p !== me), page = clockView(st, me);
    if (bots.length) {
      const e = st.log.length ? st.log[st.log.length - 1] : null, usual = 260 + (e && e.k === 'roll' ? 350 : 0); T.go(page, now); const d = T.pause(usual, now); plain.go(page, now2); const d2 = plain.pause(usual, now2); let sum = 0, first = null;
      for (const p of bots) if (E.actors(st).includes(p)) {
        let think = 0; const L = T.look(clockView(st, me), p, first === null ? d : 0, first === null ? now : now + Math.max(d, first) + sum - first);
        const ctx = { plan(kind, C) { V += gone; think = gone; const y = L.plan(kind, C); if (!mine) { w.looks++; w.got.push(y ? y.worlds : 0); } if (!y) return null; const n = LT.games(C, y.worlds), ms = n * round * ((c.times && c.times[kind]) || 1); think += ms; L.done(kind, C, { late: false, ms, games: n, tables: y.worlds }); return { worlds: y.worlds, until: undefined }; }, done() {} };
        const m = await ai.chooseWith(crew, () => KIT.next(st, p, rng), st, p, rng, ctx); try { st = E.apply(JSON.parse(JSON.stringify(st)), p, m); } catch (x) { refused++; throw x; }
        sum += think; if (first === null) first = think; if (!mine) { w.moves++; if (m.t === 'ep.step') w.steps++; if (m.t === 'roll') w.rolls++; } if (st.phase === 'over') break;
      }
      const took = Math.max(d, first) + sum - first; now += took; now2 += d2; if (!mine) { w.whole += usual; w.short += d2; w.real += d; w.over += took; w.think += sum; }
    } else { T.stop(page, now); plain.stop(page, now2); st = E.apply(st, me, HARD.choose(() => KIT.next(st, me, rng), st, me, rng)); }
    if (mine && !onTurn()) { mine = false; w = fresh(); }
  }
  if (!mine && w.moves) close('cut'); return { scen, g, me, turns: st.turns, refused, waits: W, seen: T.seen, left: ai.stats.skipped };
}
const at = (a, q) => { const s = a.slice().sort((x, y) => x - y); return s.length ? s[q === 0.5 ? Math.floor((s.length - 1) / 2) : Math.ceil(s.length * q) - 1] : NaN; }, s1 = x => (x / 1000).toFixed(1), pc = x => (100 * x).toFixed(1) + '%';
function tell(scen, R) {
  const all = [].concat(...R.map(r => r.waits)), W = all.filter(w => w.kind === 'turn'), T = [].concat(...R.map(r => r.seen.map(x => x[2]))), row = (name, f) => console.log(`  ${name}: middle ${s1(at(W.map(f), 0.5))}, 95% ${s1(at(W.map(f), 0.95))}, longest ${s1(Math.max(...all.map(f)))} s`), num = (name, f) => console.log(`  ${name}: middle ${at(W.map(f), 0.5)}, 95% ${at(W.map(f), 0.95)}, longest ${Math.max(...all.map(f))}`);
  console.log(`${scen}: ${R.length} games, turns ${(R.reduce((x, r) => x + r.turns, 0) / R.length).toFixed(0)}, ${W.length} waits between turns (+${all.length - W.length} at the start or cut off), refused ${R.reduce((x, r) => x + r.refused, 0)}, looks left out ${R.reduce((x, r) => x + r.left, 0)}`);
  row('pauses whole', w => w.whole); row('pauses shortened, nobody thinking', w => w.short); row('pauses shortened, with the thinking', w => w.real); row('whole wait with the thinking', w => w.over); row('thinking in it', w => w.think); console.log(`  left of 12.8 s after the shortened pauses (nobody thinking): middle ${s1(at(W.map(w => 12800 - w.short), 0.5))}, in the 95% wait ${s1(12800 - at(W.map(w => w.short), 0.95))} s; whole pauses over 15 s in ${pc(W.filter(w => w.whole >= 15000).length / W.length)} of the waits`);
  num('moves', w => w.moves); num('of them ship steps', w => w.steps); num('looks', w => w.looks);
  const of = k => T.filter(x => x === k).length / T.length, mid = at(T, 0.5), stop = mid !== 8 || of(0) > 0.25; console.log(`  ${T.length} looks: 8 tables ${pc(of(8))}, 4 ${pc(of(4))}, none ${pc(of(0))}, middle ${mid} -> ${stop ? 'STOP' : 'goes on'}`); return stop;
}
async function main() {
  const S = arg('scen', 's4,s5').split(','), N = +arg('games', 10), seed = +arg('seed', 934), R = []; for (const scen of S) for (let g = 0; g < N; g++) { R.push(await game(scen, g, seed)); if (arg('out')) fs.writeFileSync(arg('out'), JSON.stringify(R)); }
  console.log(OWN ? 'with Hard\'s own thinking' : 'without Hard\'s own thinking (in favour of the form)'); for (const scen of S) tell(scen, R.filter(r => r.scen === scen));
}
main().catch(e => { console.error(e); process.exit(1); });
