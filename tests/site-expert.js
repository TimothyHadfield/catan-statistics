// Expert exactly as the site plays it, for the arena and the tools: the real js/expert-worker.js, started in a sandbox
// with the page's own ?query (js/app.js XP_WORKER), asked with the seat's view and the notes js/expert-client.js sends.
//   node tests/arena.js 400 4 --cand tests/site-expert.js:expert --base js/expert.js:expert
// Our own network (v5.1; ctx.knobs.ver names an older one) plays the games it covers, v4.2 the rest. A move it can't give or that breaks the rules stops the run, so a
// finished run had none. tests/own-expert.test.js checks that the page's client gets the same moves.
'use strict';
const fs = require('fs'), path = require('path'), vm = require('vm');
const XP = require('../js/expert.js'), Own = require('../js/own/own-expert.js'), AD = require('../js/adapter.js'), E = require('../js/engine.js');
const JS = path.join(__dirname, '..', 'js'), plain = o => JSON.parse(JSON.stringify(o));

/** The worker as the page starts it. files(name) may replace or refuse a script (tests). ask(message) -> its answer. */
function startWorker(files) {
  const url = /XP_WORKER = '([^']+)'/.exec(fs.readFileSync(path.join(JS, 'app.js'), 'utf8'))[1], out = [], loaded = [];
  const ctx = { URLSearchParams, performance, console, Math, atob, TextDecoder, location: { search: url.slice(url.indexOf('?')) } }; ctx.self = ctx;
  ctx.postMessage = m => out.push(m);
  ctx.importScripts = (...l) => l.forEach(f => { const p = f.split('?')[0], own = files && files(p); loaded.push(p); vm.runInContext(own || fs.readFileSync(path.join(JS, p), 'utf8'), ctx, { filename: p }); });
  vm.createContext(ctx); vm.runInContext(fs.readFileSync(path.join(JS, 'expert-worker.js'), 'utf8'), ctx, { filename: 'expert-worker.js' });
  return { ask(m) { out.length = 0; ctx.onmessage({ data: plain(m) }); return out[0] && plain(out[0]); }, loaded };
}

// TEST BRANCH ONLY: tests/site-expert.js:expert:A = the same worker with net A's weights in place of the page's
const WA = path.join(__dirname, 'net-a', 'expert-net-w-v5.0.js'), files = { A: p => (p === 'nets/expert-net-w-v5.0.js' ? fs.readFileSync(WA, 'utf8') : null) }, workers = {}; const count = { own: 0, old: 0 };
function choose(st, seat, rng, ctx) {
  const memory = ctx.memory, key = 'g', at = key + ':' + seat, view = XP.seatView(st, seat), net = (ctx.knobs && ctx.knobs.net) || 'page', W = workers[net] || (workers[net] = startWorker(files[net]));
  const seed = Math.floor(rng() * 2147483647);
  if (!Own.covers(st)) {
    if (net === 'A') throw new Error('net A does not cover this table');
    XP.observe(st, seat, { memory, key }); count.old++;
    const d = W.ask({ id: 1, view, seat, knobs: null, key, tracker: memory.get(at) || null, capMs: 1e9, seed }); if (!d.a) throw new Error('v4.2: ' + d.error);
    if (d.tracker) memory.set(at, d.tracker); return d.a;
  }
  const notes = Own.observe(st, seat, { memory, key }), ver = (ctx.knobs && ctx.knobs.ver) || Own.VERSION, d = W.ask({ id: 1, own: true, ver, view, seat, notes, knobs: null, key, tracker: null, capMs: 1e9, seed });
  if (!d.a || d.ver !== ver) throw new Error(ver + ' did not play: ' + (d.fell || d.error));
  try { E.apply(plain(st), seat, d.a); } catch (e) { throw new Error(ver + ' broke the rules: ' + JSON.stringify(d.a) + ' ' + e.message); }
  Own.keep(memory, key, seat, d.notes); count.own++; return d.a;
}
function observe(st, seat, ctx) { if (Own.covers(st)) Own.observe(st, seat, { memory: ctx.memory, key: 'g' }); else XP.observe(st, seat, { memory: ctx.memory, key: 'g' }); }
/** An older version in the arena: tests/site-expert.js:expert:v5.0 */
function withKnobs(ver) {
  if (!ver) return module.exports;
  if (ver === 'A') return { choose: (st, seat, rng, ctx) => choose(st, seat, rng, Object.assign({}, ctx, { knobs: { net: 'A' } })), observe, tag: () => 'net A/site' };
  if (!Own.has(ver)) throw new Error('no version ' + ver);
  return { choose: (st, seat, rng, ctx) => choose(st, seat, rng, Object.assign({}, ctx, { knobs: { ver } })), observe, tag: () => Own.tag(ver) + '/site' };
}
module.exports = { choose, observe, startWorker, count, withKnobs, tag: () => Own.tag() + '/site', seatView: AD.seatView };
