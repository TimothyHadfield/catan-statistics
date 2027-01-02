// A TEST, not on the site: how long a person waits between two turns against three look-ahead computers with workers (docs/expansions/tb-look-log.md, step 7).
//   node tools/x/tb-look-wait.cjs --scen traders --seed 917 --me 0 --workers 6 --out file.json
//   --clock: step 8, the page's clock (look-tables.cjs): at most 8 tables a look, shorter pauses in a long round; without it form B as in step 7
// The person's seat is plain Hard, its own thinking not counted. The loop is js/app.js scheduleBots at Fast: 260 ms before the computers
// who have to move, 350 more after a roll. Counted twice: over = THE BAR, as the page's Master: the first computer of a batch
// thinks during the pause (lines 1051 to 1066), so the longer of the two, others of the batch after it; sum = pause + thinking, to compare.
'use strict';
const fs = require('fs'), path = require('path'), ROOT = path.join(__dirname, '../..'), os = require('os');
const arg = (k, d) => { const i = process.argv.indexOf('--' + k); return i < 0 ? d : process.argv[i + 1]; };
const E = require(path.join(ROOT, 'js/engine.js')), CG = require(path.join(ROOT, 'js/adapter.js')), x = arg('x', 'tb'); require(path.join(ROOT, `js/x/${x}.js`)); // --x ep --look "mover=...,worlds=..." = Explorers with that form
const KIT = require('./kits.cjs').kits[x], { mulberry } = require(path.join(ROOT, 'tests/x-base-kit.cjs')), { crew } = require('./tb-look-crew.cjs');
const { timer } = require('./look-tables.cjs'), CLOCK = process.argv.includes('--clock'), X = require(`./${x}-look.cjs`); // an expansion's own numbers and starting phase for the clock: COST and clockView in its look file
const FORM = Object.assign({ x }, arg('look') ? Object.fromEntries(arg('look').split(',').map(s => { const [k, v] = s.split('='); return [k, isNaN(+v) ? v : +v]; })) : { mover: 'light', worlds: CLOCK ? 8 : 16, top: 4, rounds: 1 }), scen = arg('scen'), seed = +arg('seed'), me = +arg('me', 0), N = +arg('workers', 6);
const cpu = () => os.cpus().reduce((a, c) => { const t = c.times; a.all += t.user + t.nice + t.sys + t.idle + t.irq; a.idle += t.idle; return a; }, { all: 0, idle: 0 });
const load = (a, b) => 1 - (b.idle - a.idle) / (b.all - a.all), nap = ms => new Promise(k => setTimeout(k, ms));
// what a computer's turn costs at 4 players: looks and ms of usual pauses a turn, ms of 6 workers for one made-up game (log, step 8). Only where the clock starts from: it follows what it sees
const COST = { none: [11, 3.4, 2000], fish: [13, 3.8, 1800], rivers: [14, 4.1, 2100], caravans: [10, 3.3, 2100], attack: [13, 3.7, 2600], traders: [22, 4.1, 3300] }[scen];
async function main() {
  const C = await crew(N, FORM), HARD = require(path.join(ROOT, KIT.ai)); E.X.ai(x, HARD);
  // no warm-up: the first looks of a fresh process are a bit slower, and they count
  await nap(1500); const q0 = cpu(); await nap(4000); const before = load(q0, cpu());
  const G = KIT.game({ g: seed, n: 4, seed, scen }), rng = mulberry(seed * 7919); let st = E.newGame([0, 1, 2, 3].map(k => ({ name: 'P' + k, kind: 'cpu', level: 'hard' })), Object.assign({ first: G.first }, G.rules), seed * 1000003 >>> 0); st.stats = null;
  const fresh = () => ({ sum: 0, over: 0, think: 0, crew: 0, pause: 0, moves: 0, rolls: 0, looks: 0, seats: {}, steps: [], longest: 0 }), W = [], R = { scen, seed, me, workers: N, refused: 0, before }; let w = fresh(), mine = false;
  const T = CLOCK ? timer(X.COST ? X.COST(scen, FORM.mover) : { round: COST[0], looks: COST[1], pause: COST[2], weight: { setup: 3, robber: 0.7 }, times: { setup: 2 } }) : null, page = s => X.clockView ? X.clockView(s, me) :Object.assign({}, s, { players: s.players.map((_, i) => ({ kind: i === me ? 'human' : 'cpu' })) }); let now = 0; // now = the page's time: thinking runs while the pause does
  const close = kind => { w.kind = kind; w.turns = st.turns; W.push(w); w = fresh(); }, c0 = cpu(), p0 = process.cpuUsage(), t0 = performance.now(), ownCpu = () => { const u = process.cpuUsage(p0); return (u.user + u.system) / 1000; };
  const setup = () => st.phase === 'setup' || st.phase === 'ep.setup', onTurn = () => (setup() ? E.actors(st)[0] : st.turn) === me;
  while (st.phase !== 'over') {
    if (onTurn() && !mine && (setup() || st.phase === 'roll')) { mine = true; if (w.moves) close(setup() ? 'setup' : 'turn'); else w = fresh(); } // his turn begins
    const act = E.actors(st), bots = act.filter(p => p !== me), person = !bots.length;
    if (!person) { const e = st.log.length ? st.log[st.log.length - 1] : null, usual = 260 + (e && e.k === 'roll' ? 350 : 0); let d = usual, ms = 0, first = null; if (T) { T.go(page(st), now); d = T.pause(usual, now); }
      for (const p of bots) if (E.actors(st).includes(p)) {
        const b0 = C.busy.ms, l0 = C.ai.stats.looks, t = performance.now(); const ctx = T ? T.look(page(st), p, first === null ? d : 0, first === null ? now : now + Math.max(d, first) + ms - first) : undefined; let m = await C.choose(() => KIT.next(st, p, rng), st, p, rng, ctx), a = null; try { a = E.apply(JSON.parse(JSON.stringify(st)), p, m); } catch (x) { R.refused++; m = CG.game.bot({ state: st }, p, rng); a = E.apply(JSON.parse(JSON.stringify(st)), p, m); } const z = performance.now() - t; st = a; ms += z; if (first === null) first = z;
        if (!mine) { w.crew += C.busy.ms - b0; w.looks += C.ai.stats.looks - l0; w.moves++; w.longest = Math.max(w.longest, z); w.seats[p] = (w.seats[p] || 0) + z; if (m.t === 'roll') w.rolls++; } if (st.phase === 'over') break; }
      now += Math.max(d, first) + ms - first; if (!mine) { w.sum += d + ms; w.full = (w.full || 0) + usual; w.over += Math.max(d, first) + ms - first; w.pause += d; w.think += ms; w.steps.push([d, first, ms - first]); } }
    else { if (T) T.stop(page(st), now); st = E.apply(st, me, CG.game.bot({ state: st }, me, rng)); }
    if (mine && !onTurn()) { mine = false; w = fresh(); } // his turn is over: the wait begins
  }
  if (!mine && w.moves) close('cut'); R.load = load(c0, cpu()); R.cores = os.cpus().length; R.wall = performance.now() - t0; R.own = ownCpu() / R.wall / R.cores; R.others = R.load - R.own; R.turns = st.turns; R.winner = st.winner; R.waits = W; R.look = C.ai.stats; if (T) { R.seen = T.seen; R.per = T.per; R.costs = T.costs(); } await C.close();
  if (arg('out')) fs.writeFileSync(arg('out'), JSON.stringify(R)); const top = W.slice().sort((a, b) => b.over - a.over)[0];
  const pc = x => (100 * x).toFixed(0) + '%', s = x => (x / 1000).toFixed(1); console.log(`${scen} ${seed} seat ${me} workers ${N}: load before ${pc(before)}, during ${pc(R.load)} of which others ${pc(R.others)}; ${W.length} waits, turns ${st.turns}, refused ${R.refused}, broken ${C.ai.stats.broken}; LONGEST ${s(top.over)} s (${top.kind}: thinking ${s(top.think)}, in the crew ${s(top.crew)}, pauses ${s(top.pause)}, ${top.moves} moves, ${top.looks} looks, longest move ${s(top.longest)}), longest as a plain sum ${s(Math.max(...W.map(x => x.sum)))}; all: ${W.map(x => s(x.over)).join(' ')}`);
  if (T) { const n = T.seen.length, of = k => T.seen.filter(x => x[2] === k).length; console.log(`  looks ${n}: 8 tables ${pc(of(8) / n)}, 4 ${pc(of(4) / n)}, none ${pc(of(0) / n)}, cut short ${T.seen.filter(x => x[4]).length}; ms a made-up game ${JSON.stringify(R.per)}, a turn ${JSON.stringify(R.costs.turn)}`); }
}
main().catch(e => { console.error(e); process.exit(1); });
