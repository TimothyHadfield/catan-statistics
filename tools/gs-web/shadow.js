// Does the browser version of Good Settler answer like the original? (docs/gs-web-plan.md, bar 1.) Runner only.
//   node tools/gs-web/shadow.js --table "gs:online*4" --boards 20 --seed 1209 [--from 0] [--procs 4] [--only f32,int8] --json out.json
//   node tools/gs-web/shadow.js --merge dir [--md file]
// The original plays whole games through tools/match/bridge.js. Beside every one of its seats sit several browser versions. Each
// gets our engine's state only, keeps its own memory all game, and is told the original's pick after each question so that it
// stays in the same game. Compared: which questions come and in what order, legal moves, input, scores, top legal move, the pick
// after the online rules, the finished move. Two versions are broken on purpose and must fail: `shift` (input one place off)
// and `nomem` (memory not carried on).
'use strict';
const fs = require('fs'), path = require('path'), { fork } = require('child_process');
const E = require('../../js/engine.js'), Player = require('../../js/gs/gs-player.js');
const { expand } = require('../../tests/arena.js'), { Server, checkMap, seatOfTable } = require('../match/match.js'), { playGame } = require('../match/bridge.js'), W = require('./player.js');
const VARIANTS = ['f32', 'int8', 'plain', 'shift', 'nomem'];

function netOf(v) {
  if (/^(f32|int8|row|b\d+(in)?)$/.test(v)) return W.net(v); if (v === 'plain') return W.net('int8/js');
  const n = W.net('f32');
  if (v === 'shift') return Object.assign({}, n, { run: (x, h, p) => { const y = new Float32Array(x.length); y.set(x.subarray(0, x.length - 1), 1); return n.run(y, h, p); } });
  if (v === 'nomem') return Object.assign({}, n, { run: (x, h, p) => n.run(x, new Float32Array(h.length), p) });
  throw new Error('unknown version ' + v);
}
const blank = () => ({ asked: 0, open: 0, top: 0, pick: 0, moves: 0, moveSame: 0, inputMax: 0, inputOff: 0, legalOff: 0, scoreMax: 0, scoreMaxLegal: 0, scoreSum: 0, valueMax: 0, misses: [], first5000: 0 });
function add(r, x) {
  for (const k in x) if (k === 'misses') r.misses = r.misses.concat(x.misses).slice(0, 60); else if (/Max/.test(k)) r[k] = Math.max(r[k], x[k]); else r[k] += x[k];
  return r;
}
const f32 = s => { const b = Buffer.from(s, 'base64'); return new Float32Array(b.buffer.slice(b.byteOffset, b.byteOffset + b.length)); };
const top = (l, ids) => ids.reduce((a, b) => (l[b] > l[a] ? b : a));
const flat = a => JSON.stringify(Object.keys(a).sort().map(k => [k, a[k]]));

function shadow(list, out) {
  const V = list.map(name => ({ name, ai: Player.make(netOf(name)), r: out[name] = blank() }));
  let seats = [], game = 0, orig = {};
  function compare(v, q, t, seat, i) {
    const r = v.r, two = q.legal.length > 1; r.asked++;
    let dx = 0, at = -1; for (let k = 0; k < q.x.length; k++) { const d = Math.abs(q.x[k] - t.x[k]); if (!(d <= dx)) { dx = d; at = k; } } r.inputMax = Math.max(r.inputMax, dx); if (dx > 1e-6) r.inputOff++;
    const legal = String(q.legal) === String(t.legal); if (!legal) r.legalOff++;
    let d = 0, dl = 0; for (let k = 0; k < 286; k++) d = Math.max(d, Math.abs(q.l[k] - t.logits[k])); for (const k of q.legal) dl = Math.max(dl, Math.abs(q.l[k] - t.logits[k]));
    r.scoreMax = Math.max(r.scoreMax, d); r.scoreMaxLegal = Math.max(r.scoreMaxLegal, dl); r.scoreSum += dl; r.valueMax = Math.max(r.valueMax, Math.abs(q.v - t.value));
    if (!two) return;
    r.open++; const a = top(q.l, q.legal), b = top(t.logits, t.legal); if (a === b) r.top++; if (q.a === t.pick) r.pick++;
    if ((a !== b || q.a !== t.pick || !legal || dx > 1e-6) && r.misses.length < 60) r.misses.push({ game, seat, i, theirs: a, ours: b, gap: +(q.l[a] - q.l[b]).toFixed(5), pick: [q.a, t.pick], input: +dx.toFixed(6), at, off: q.legal.filter(k => !t.legal.includes(k)).concat(t.legal.filter(k => !q.legal.includes(k)).map(k => -k)).slice(0, 8), scores: +dl.toFixed(5) });
  }
  const tracer = (v, s) => t => {
    const S = v.seat[s], i = S.at++, q = orig[s][i], c = { x: t.x, legal: t.legal.slice(), logits: t.logits, value: t.value, pick: t.pick };
    if (q) { compare(v, q, c, s, i); return q.a; }
    if (t.legal.length > 1) throw new Error(`Error: ${v.name} seat ${s} asks a question the original never got (${i})`);
    S.wait[i] = c; // can only decline; the original is asked in a moment
  };
  return {
    start(g, l) { game = g; seats = l; orig = {}; for (const s of l) orig[s] = []; for (const v of V) { v.seat = {}; for (const s of l) v.seat[s] = { at: 0, wait: {}, ctx: { memory: new Map(), trace: tracer(v, s) } }; } },
    asked(p, r) { const i = orig[p].length, q = { a: r.a, legal: r.legal, x: f32(r.x), l: f32(r.l), v: r.v }; orig[p].push(q); for (const v of V) { const S = v.seat[p]; if (S.wait[i]) { compare(v, q, S.wait[i], p, i); delete S.wait[i]; } } },
    before(st, p, a) {
      if (!seats.includes(p)) return;
      for (const v of V) {
        const S = v.seat[p], b = v.ai.choose(st, p, Math.random, S.ctx); v.r.moves++; if (flat(a) === flat(b)) v.r.moveSame++; else throw new Error(`Error: ${v.name} seat ${p} ends in another move: ${flat(a)} / ${flat(b)}`);
        if (S.at !== orig[p].length) throw new Error(`Error: ${v.name} seat ${p} was asked ${S.at} questions, the original ${orig[p].length}`);
      }
    },
    after(st) {
      // an offer of one of ours that nobody can have the cards for is never opened in the mirror: nobody is asked there
      const l = st.log[st.log.length - 1]; if (!l || (st.phase !== 'trade' && l.k !== 'nodeal')) return;
      const o = st.phase === 'trade' ? st.offer : st.log.slice().reverse().find(e => e.k === 'offer'), from = o.from === undefined ? o.p : o.from;
      if (!seats.includes(from) && !st.players.some((Q, q) => q !== from && E.sum(Q.res) >= E.sum(o.get))) return;
      for (const v of V) for (const s of seats) v.ai.observe(st, s, v.seat[s].ctx);
    },
    end() { for (const v of V) for (const s of seats) if (v.seat[s].at !== orig[s].length || Object.keys(v.seat[s].wait).length) throw new Error(`Error: ${v.name} seat ${s} finished with ${v.seat[s].at} questions, the original ${orig[s].length}`); },
  };
}

async function run(o) {
  const T = expand(o.table).map(seatOfTable), srv = new Server('gs_server.py'), hi = await srv.ask({ c: 'hello' }); if (hi.err) throw new Error(hi.err); checkMap(hi);
  const r = { games: 0, errors: 0, errorText: [], count: {}, by: {} };
  for (let b = o.from; b < o.from + o.boards; b++) {
    // seats on a table of four equal players are all the same game, so each board is played once; with one original its seat turns
    const one = {}, sh = shadow(o.only, one), g = b * 4 + b % 4, x = await playGame({ seed: o.seed, ports: 'theirs', trades: true, fair: true, shadow: sh }, T, g, srv, hi.offsets);
    let err = x.error; if (!err) try { sh.end(); } catch (e) { err = e.message; }
    r.games++; if (err) { r.errors++; r.errorText.push(err); console.error(err); }
    for (const v in one) r.by[v] = add(r.by[v] || blank(), one[v]);
    for (const k in x.count) r.count[k] = (r.count[k] || 0) + x.count[k];
  }
  srv.stop(); return r;
}
function sum(list) {
  const r = { games: 0, errors: 0, errorText: [], count: {}, by: {} };
  for (const x of list) { r.games += x.games; r.errors += x.errors; r.errorText = r.errorText.concat(x.errorText).slice(0, 20); for (const k in x.count) r.count[k] = (r.count[k] || 0) + x.count[k]; for (const v in x.by) r.by[v] = add(r.by[v] || blank(), x.by[v]); }
  return r;
}
function report(r) {
  const pc = (a, b) => (100 * a / Math.max(1, b)).toFixed(3) + '%'; let md = `${r.games} games, ${r.errors} with an error\n\n| version | questions | with a choice | same top move | same pick | same whole move | input off | legal moves off | largest score difference (legal moves / all) | average | bar 99.5% |\n|---|---|---|---|---|---|---|---|---|---|---|\n`;
  for (const v in r.by) { const x = r.by[v]; md += `| ${v} | ${x.asked} | ${x.open} | ${pc(x.top, x.open)} | ${pc(x.pick, x.open)} | ${pc(x.moveSame, x.moves)} of ${x.moves} | ${x.inputOff} (max ${x.inputMax.toExponential(1)}) | ${x.legalOff} | ${x.scoreMaxLegal.toFixed(5)} / ${x.scoreMax.toFixed(5)} | ${(x.scoreSum / Math.max(1, x.asked)).toFixed(6)} | ${x.open >= 5000 ? (x.top / x.open >= 0.995 ? 'pass' : 'FAIL') : 'fewer than 5,000: ' + (x.top / Math.max(1, x.open) >= 0.995 ? 'above' : 'below')} |\n`; }
  md += '\nbridge: ' + JSON.stringify(r.count) + '\n' + r.errorText.map(e => '- ' + e).join('\n') + '\n';
  for (const v in r.by) if (r.by[v].misses.length) md += `\nmisses ${v}: ` + r.by[v].misses.slice(0, 10).map(m => JSON.stringify(m)).join('\n') + '\n';
  return md;
}

async function main() {
  const o = { table: 'gs:online*4', boards: 4, from: 0, seed: 1209, procs: 1, only: VARIANTS, json: null, child: false, merge: null, md: null }, argv = process.argv.slice(2);
  for (let i = 0; i < argv.length; i++) { const k = argv[i].slice(2); if (k === 'child') o.child = true; else if (['boards', 'from', 'seed', 'procs'].includes(k)) o[k] = +argv[++i]; else if (k === 'only') o.only = argv[++i].split(','); else if (['table', 'json', 'merge', 'md'].includes(k)) o[k] = argv[++i]; else throw new Error('unknown option ' + argv[i]); }
  if (o.child) { const r = await run(o); process.send(r, () => process.exit(0)); return; }
  let r;
  if (o.merge) {
    const l = []; (function walk(d) { for (const f of fs.readdirSync(d, { withFileTypes: true })) { const p = path.join(d, f.name); if (f.isDirectory()) walk(p); else if (/^shadow-.*\.json$/.test(f.name)) l.push(JSON.parse(fs.readFileSync(p, 'utf8'))); } })(o.merge);
    const tables = [...new Set(l.map(x => x.o.table))]; let md = ''; for (const t of tables) md += `### ${t}\n` + report(sum(l.filter(x => x.o.table === t).map(x => x.r)));
    md = '### Together\n' + report(sum(l.map(x => x.r))) + md; console.log(md); if (o.md) fs.appendFileSync(o.md, md); return;
  }
  const k = Math.min(o.procs, o.boards), jobs = Array.from({ length: k }, (_, i) => [o.from + Math.floor(o.boards * i / k), o.from + Math.floor(o.boards * (i + 1) / k)]);
  r = sum(await Promise.all(jobs.map(([a, b]) => new Promise((ok, no) => {
    const ch = fork(__filename, ['--child', '--table', o.table, '--seed', String(o.seed), '--only', o.only.join(), '--from', String(a), '--boards', String(b - a)]); let got = null;
    ch.on('message', x => { got = x; }); ch.on('error', no); ch.on('exit', c => (got ? ok(got) : no(new Error('worker exit ' + c))));
  }))));
  if (o.json) { fs.mkdirSync(path.dirname(path.resolve(o.json)), { recursive: true }); fs.writeFileSync(o.json, JSON.stringify({ o, r })); }
  console.log(report(r));
}
module.exports = { shadow, blank, report };
if (require.main === module) main().catch(e => { console.error(e); process.exit(1); });
