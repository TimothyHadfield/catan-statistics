// The clock of the look-ahead (js/own/look-clock.js) and the page's side of it (look-client.js, expert-client.js): a round stays under 15 s however many
// questions come up and however slow the machine is; no answer, a crash or a wrong move = Expert v5.1's move, quickly.
// FAULT=nolimit | nofallback | today | share plants a fault these tests must catch.
'use strict';
const test = require('node:test'), assert = require('node:assert');
const K = require('../tools/look/kit.js'), Clock = require('../js/own/look-clock.js'), LC = require('../js/own/look-client.js'), Client = require('../js/expert-client.js'), Site = require('./site-expert.js');
const XP = require('../js/expert.js'), AI = require('../js/ai.js'), { E, X } = K, FAULT = process.env.FAULT || '', J = x => JSON.parse(JSON.stringify(x));
const table = seed => { const st = E.newGame([0, 1, 2, 3].map(i => ({ name: 'P' + i, kind: i ? 'cpu' : 'human', level: 'expert' })), {}, seed); st.players.forEach((P, i) => { if (i) P.ahead = 1; }); return st; };

test('Master keeps its own network, offer limits and tag, whatever version today\'s Expert is', () => {
  assert.deepStrictEqual(LC.MASTER, { weights: 'v5.0', limits: [2, 99], form: 'today', tag: 'expert@v5.1-ahead/s30m', rest: 'v5.1' }); assert.strictEqual(X.weights(LC.MASTER.rest), LC.MASTER.weights, 'what it can\'t give is played by that same network');
  const app = require('fs').readFileSync(require('path').join(__dirname, '../js/app.js'), 'utf8'), make = app.match(/CatanLookClient\.make\(\{.*\}\)/)[0];
  assert.match(make, /weights: MASTER\.weights, limits: MASTER\.limits/); assert.ok(!/XO\./.test(make), 'nothing of it comes from today\'s Expert'); assert.ok(!app.includes('XO.AHEAD') && app.includes('MASTER.tag'));
});

// whole rounds on a clock of numbers: moves and looks drawn at random, a question takes as long as "slow" says
function rounds(slow, moves, looks, n) {
  const rng = K.mulberry(9), out = { longest: 0, worlds: [], none: 0 }, st = J(table(3)); st.phase = 'main'; let t = 0;
  for (let r = 0; r < n; r++) {
    const c = Clock.make(); st.turn = 0; c.stop(st, t); const t0 = t;
    for (st.turn = 1; st.turn < 4; st.turn++) for (let k = 0, m = 1 + Math.floor(rng() * 2 * moves); k < m; k++) {
      c.go(st, t); const pause = c.pause(k ? 260 : 610, t), B = c.budget(st, st.turn, pause, t); let gone = 0, rate = 2 / slow;
      for (let l = Math.floor(rng() * 2 * looks); l > 0; l--) {
        const y = FAULT === 'nolimit' ? { worlds: 32, ms: 1e9 } : Clock.plan(B, ['build', 'offer', 'answer'][l % 3], 2 + l % 3, 2, 28, gone); if (!y) { out.none++; continue; } // it thinks it makes 2 questions a ms
        gone += Math.min(y.ms, Clock.games(2 + l % 3, y.worlds) * 28 / rate) + 5; out.worlds.push(y.worlds);
      }
      t += Math.max(gone, pause) + 25; // 25 = drawing the table
    }
    st.turn = 0; c.stop(st, t); out.longest = Math.max(out.longest, t - t0);
  }
  out.average = out.worlds.reduce((a, b) => a + b, 0) / Math.max(1, out.worlds.length); return out;
}
test('a round never takes over 15 s: usual, very long and very busy rounds, also when the machine is 5 times slower than it was', () => {
  const usual = rounds(1, 4, 0.7, 400), long = rounds(1, 9, 1, 400), slow = rounds(5, 9, 1, 400), mad = rounds(5, 9, 4, 400);
  if (process.env.SHOW) console.log(Object.entries({ usual, long, slow, mad }).map(([k, r]) => [k, Math.round(r.longest), r.average.toFixed(1), r.none].join(' ')));
  for (const [k, r] of Object.entries({ usual, long, slow, mad })) assert.ok(r.longest < 15000, k + ': ' + Math.round(r.longest));
  assert.ok(usual.average > 24, 'usual rounds: many worlds: ' + usual.average); assert.ok(usual.none < 20);
});
test('budgets: towns get the most, later seats keep their share, answers to my own offer are quick', () => {
  const st = table(3), plan = (B, k, C) => (Clock.plan(B, k, C, 2, 28, 0) || {}).worlds; st.order = [1, 2, 3, 0, 0, 3, 2, 1];
  let c = Clock.make(); c.go(st, 0); const B = c.budget(st, 1, 260, 0); assert.strictEqual(plan(B, 'town1', 4), 32); assert.ok(B.left > 9000 && Math.abs(B.ahead - 8.1) < 0.01, JSON.stringify(B));
  const main = J(st); main.phase = 'main'; main.turn = 3; c = Clock.make(); main.turn = 1; c.go(main, 0); const first = c.budget(main, 1, 260, 4000); main.turn = 3; const last = c.budget(main, 3, 260, 4000);
  assert.ok(first.ahead > last.ahead && first.left < last.left);
  const mine = J(main); mine.turn = 0; mine.phase = 'trade'; c.stop(mine, 9000); c.go(mine, 9100); const r = c.budget(mine, 1, 260, 9100); assert.ok(r.left <= Clock.REPLY && r.left > 2000); assert.strictEqual(c.pause(260, 9100), 260);
  c.go(main, 20000); assert.ok(c.spent(20000) === 0, 'a new round starts at 0'); assert.ok(c.pause(260, 20000 + 13900) < 90); assert.strictEqual(Clock.plan({ free: 260, left: 0, ahead: 3 }, 'build', 4, 0.5, 28, 0), null);
  c.longer(5000); assert.strictEqual(c.spent(26000), 1000, 'Normal: the longer pauses don\'t count');
});
test('a wait for OK while the clock stands still adds no time to the round', () => {
  const st = table(3), c = Clock.make(); st.phase = 'main'; st.turn = 1; c.go(st, 0); c.stop(st, 3000); c.longer(20000); c.go(st, 23000); assert.strictEqual(c.spent(23000), 3000);
  c.longer(500); assert.strictEqual(c.spent(24000), 3500, 'while it runs the wait is taken off');
});

// every budget and every look's share over many tables and times; the sum is that of the clock before it knew forms (look-clock.js ?v=1)
function sheet(C, form) {
  const out = [], kinds = ['town1', 'town2', 'openroad1', 'build', 'offer', 'offer cards', 'end', 'tile', 'discard', 'answer', 'bank'];
  for (const humans of [[0], [1], [0, 2], [3]]) for (const phase of ['setup', 'main', 'trade']) for (let s = 0; s < 8; s++) {
    const st = table(3); st.order = [1, 2, 3, 0, 0, 3, 2, 1]; st.players.forEach((P, i) => { P.kind = humans.includes(i) ? 'human' : 'cpu'; }); st.phase = phase; st.step = s; st.sub = s % 2 ? 'road' : 'settle'; st.turn = s % 4; const me = phase === 'setup' ? st.order[s] : phase === 'trade' ? (s + 1) % 4 : s % 4; if (st.players[me].kind === 'human') continue;
    for (const t of [0, 3100, 9000, 13500]) { const c = C.make(form && { form }); c.go(st, 0); const B = c.budget(st, me, 260, t); out.push(c.pause(610, t), B); for (const k of kinds) for (const n of [2, 3, 4]) for (const [rate, per, gone] of [[2, 28, 0], [0.6, 41, 300], [1.3, 19, 900]]) out.push(form ? C.plan(B, k, n, rate, per, gone, C.FORMS[form]) : C.plan(B, k, n, rate, per, gone)); }
  }
  return require('crypto').createHash('sha256').update(JSON.stringify(out)).digest('hex').slice(0, 16) + ' ' + out.length;
}
test('today\'s form: every budget and share is what it was before there were forms', () => {
  const WAS = '43167425bbfc22e3 26664'; if (process.env.OLD_CLOCK) { console.log(sheet(require(process.env.OLD_CLOCK))); return; }
  assert.strictEqual(sheet(Clock, FAULT === 'today' ? 'more' : 'today'), WAS); assert.strictEqual(sheet(Clock), WAS, 'also when no form is named'); assert.notStrictEqual(sheet(Clock, 'more'), WAS);
});
// whole rounds with the other form: kinds drawn as they come up, openings and building dear, the rest cheap
function shared(slow, n, form) {
  const rng = K.mulberry(4), F = Clock.FORMS[form], out = { longest: 0, big: [], rest: [] }, st = J(table(3)); let t = 0;
  for (let r = 0; r < n; r++) {
    const c = Clock.make({ form }); st.phase = 'main'; st.turn = 0; c.stop(st, t); const t0 = t, setup = r % 10 === 0, todo = []; // one round in ten is the whole setup: six towns and six roads
    if (setup) { st.order = [0, 1, 2, 3, 3, 2, 1, 0]; for (let s = 1; s < 7; s++) for (const sub of ['settle', 'road']) todo.push({ s, sub }); } else for (let p = 1; p < 4; p++) for (let k = 0, m = 2 + Math.floor(rng() * 6); k < m; k++) todo.push({ p });
    for (const x of todo) {
      let kinds; if (setup) { st.phase = 'setup'; st.step = x.s; st.sub = x.sub; kinds = [(x.sub === 'settle' ? 'town' : 'openroad') + (x.s < 4 ? 1 : 2)]; } else { st.turn = x.p; kinds = Array.from({ length: Math.floor(rng() * 2) }, () => ['build', 'offer', 'end', 'tile', 'offer cards'][Math.floor(rng() * 5)]); }
      const me = setup ? st.order[x.s] : x.p; c.go(st, t); const pause = c.pause(260, t), B = c.budget(st, me, pause, t); let gone = 0;
      for (const k of kinds) { const big = F.most(k) === 32, C = k[0] === 't' ? 10 : k[0] === 'o' && k !== 'offer' ? 3 : 5, per = form === 'today' || big ? 28 : 14, y = Clock.plan(B, k, C, 2, per, gone, FAULT === 'share' && big ? { ...F, weight: () => 0.2 } : F), w = y ? y.worlds : 0; (k === 'build' || setup ? out.big : out.rest).push(w); if (y) gone += Math.min(y.ms, F.games(C, w) * per / (2 / slow)) + 5; }
      t += Math.max(gone, pause) + 25;
    }
    st.phase = 'main'; st.turn = 0; c.stop(st, t); out.longest = Math.max(out.longest, t - t0);
  }
  const mid = l => l.sort((a, b) => a - b)[l.length >> 1]; return { longest: Math.round(out.longest), big: mid(out.big), rest: mid(out.rest) };
}
test('the form with more looking: a round stays under 15 s, also on a machine 5 times slower than it was, and openings and building get at least 24 worlds on a usual one', () => {
  const usual = shared(1, 400, 'more'), slow = shared(5, 400, 'more'); if (process.env.SHOW) console.log(usual, slow);
  assert.ok(usual.longest < 15000 && slow.longest < 15000, JSON.stringify([usual, slow])); assert.ok(usual.big >= 24, 'openings and building: ' + usual.big); assert.ok(usual.rest >= 12 && usual.rest <= 16, 'the rest: ' + usual.rest);
});

// the page with a leading worker that misbehaves
function page(lead) {
  let made = 0; const Ahead = LC.make({ weights: LC.MASTER.weights, limits: K.LIMITS, cores: 8, worker: () => { made++; const w = { terminate() {}, postMessage(d) { d = J(d); setImmediate(() => { if (d.open) { const r = lead.open ? lead.open() : { ok: true, rate: 2 }; if (r) w.onmessage({ data: { id: d.id, ...r } }); return; } lead.move(d, r => w.onmessage({ data: { id: d.id, ...r } }), w); }); } }; return w; } });
  const W = Site.startWorker(), C = Client.make({ Expert: XP, Own: X, Ahead, AI, E, timeoutMs: 60000, capMs: 1e9, key: () => 'g', worker: () => { const w = { postMessage(m) { setImmediate(() => { if (FAULT !== 'nofallback') w.onmessage({ data: W.ask(m) }); }); } }; return w; } }); C.warm(); return { Ahead, C, made: () => made };
}
const quiet = async f => { const w = console.warn; console.warn = () => {}; try { return await f(); } finally { console.warn = w; } }, B = { free: 50, left: 100, ahead: 1 };
test('no answer, an error, a crash, a move against the rules: v5.1 plays the very move it plays without the look-ahead', { timeout: 60000 }, () => quiet(async () => {
  const st = table(5); st.order = [1, 2, 3, 0, 0, 3, 2, 1]; const own = X.player(require('../js/nets/expert-net-w-v5.0.js')).choose(XP.seatView(st, 1), 1, null).a;
  const bad = { silent: { move() {} }, error: { move(d, say) { say({ error: 'x' }); } }, crash: { move(d, say, w) { w.onerror(); } }, broken: { move(d, say, w) { w.onmessage({ data: { broken: 'worker' } }); } }, rules: { move(d, say) { say({ a: { t: 'end' }, notes: d.notes, looks: [], rate: 1 }); } }, 'no start': { open: () => ({ error: 'no' }), move() {} } };
  for (const k in bad) {
    const { Ahead, C } = page(bad[k]), t = Date.now(); await Ahead.open(); const r = await C.move(st, 1, new Map(), null, null, B); assert.deepStrictEqual(r.a, own, k); assert.strictEqual(r.ver, 'v5.1', k); assert.ok(!r.ahead, k); assert.ok(Date.now() - t < 6000, k + ' took ' + (Date.now() - t));
    const st2 = J(st); delete st2.players[1].ahead; assert.strictEqual((await C.move(st2, 1, new Map())).ver, X.VERSION, 'the seat beside it: today\'s Expert'); assert.deepStrictEqual([C.version(st, 1), C.version(st2, 1), C.version(st, 1, 'v5.0')], ['v5.1', X.VERSION, 'v5.0']);
    if (k === 'silent') { await C.move(st, 1, new Map(), null, null, B); await C.move(st, 1, new Map(), null, null, B); const t2 = Date.now(); await C.move(st, 1, new Map(), null, null, B); assert.ok(!Ahead.ok() && Date.now() - t2 < 400, 'after three in a row it isn\'t asked any more'); }
  }
}));
test('only a seat marked for it, at four, in a game the Expert covers, and never where a version of the Expert is named (its Benchmark levels); the question holds the seat\'s view and nothing more', () => quiet(async () => {
  const seen = [], { Ahead, C } = page({ move(d, say) { seen.push(d); say({ a: { t: 'settle', v: 20 }, notes: d.notes, looks: [], rate: 2 }); } }); await Ahead.open(); const st = table(5); st.order = [1, 2, 3, 0, 0, 3, 2, 1];
  assert.deepStrictEqual([C.aheads(st, 1), C.aheads(st, 0), C.aheads(st, 1, 'v5.1')], [true, false, false]); const f = J(st); f.rules.friendly = true; assert.ok(!C.aheads(f, 1)); const open = J(st); open.rules.trade = 'open'; assert.ok(C.owns(open) && !C.aheads(open, 1), 'an Open table is plain v5.1\'s'); const three = E.newGame([0, 1, 2].map(i => ({ kind: 'cpu', level: 'expert' })), {}, 5); three.players[1].ahead = 1; assert.ok(!C.aheads(three, 1));
  const memory = new Map(), r = await C.move(st, 1, memory, null, null, B); assert.ok(r.ahead); assert.strictEqual(seen.length, 1); const q = seen[0]; assert.strictEqual(typeof q.view.deck, 'number'); assert.ok(!('seed' in q.view) && !('hist' in q.view)); assert.ok(q.view.players.every((P, i) => i === 1 || typeof P.res === 'number')); assert.strictEqual(q.notes.pub.length, 4);
  assert.deepStrictEqual(Object.keys(q).sort(), ['budget', 'id', 'notes', 'seat', 'seed', 'tracker', 'view']);
}));
test('a wait for OK while the clock stands still adds no time to the round', () => {
  const st = table(3), c = Clock.make(); st.phase = 'main'; st.turn = 1; c.go(st, 0); c.stop(st, 3000); c.longer(20000); c.go(st, 23000); assert.strictEqual(c.spent(23000), 3000);
  c.longer(500); assert.strictEqual(c.spent(24000), 3500, 'while it runs the wait is taken off');
});
