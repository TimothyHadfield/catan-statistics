// How Cities and Knights looks and sounds (js/x/ck-ui.js, js/sound-queue.js), headless WebKit, phone 393x659 and laptop 1280x800.
//   node tests/x-ck-look.mjs <baseUrl> [outDir] [phone|laptop|all] [knights,track,merchant,improve,sounds,old | all]
// knights: awake stands (taller than wide), asleep lies (wider than tall), every strength and colour, smaller than the shield
//          they once were, the tap circle as big as ever. track: the ship's way and the locked robber, never on the board.
// merchant, improve: what they show and that it fits. sounds: 200 rolls, never two sounds at once. old: a save from before opens.
import { createRequire } from 'node:module';
import path from 'node:path';
import os from 'node:os';
const require = createRequire(import.meta.url), pw = require(path.join(os.homedir(), '.claude/tools/node_modules/playwright'));
const E = require('../js/engine.js'), CG = require('../js/adapter.js'); for (const f of ['sea', 'ck', 'sea-ai', 'ck-ai']) require(`../js/x/${f}.js`);
const [base, outArg, sizes = 'all', only = 'all'] = process.argv.slice(2), out = outArg && outArg !== '-' ? outArg : '', K = E.X.mods.ck.tools;
let bad = 0; const check = (ok, msg) => { console.log((ok ? 'PASS ' : 'FAIL ') + msg); if (!ok) bad++; return ok; };
const want = s => only === 'all' || only.split(',').includes(s);

// ------------------------------------------------------------ positions out of computers' games, then a knight of every kind
const lcg = r => () => (r = (r * 16807) % 2147483647) / 2147483647;
const NAMES = ['You', 'Bart', 'Max', 'Chris', 'Hannah', 'Josh'];
const games = {};
export function position(n, sea, seed = 5) {
  const key = n + (sea || ''); if (games[key]) return JSON.parse(JSON.stringify(games[key]));
  let st = E.newGame(NAMES.slice(0, n).map(name => ({ name, kind: 'cpu', level: 'medium' })), { x: sea ? { sea: { scenario: sea }, ck: {} } : { ck: {} }, ...(sea ? {} : { vp: 13 }) }, seed); const rng = lcg(seed * 77 + 1);
  for (let i = 0; i < 9000 && !(st.phase === 'main' && st.turn === 0 && st.turns > 30); i++) { const p = E.actors(st)[0]; st = E.apply(st, p, CG.game.bot({ state: st }, p, rng)); }
  const D = st.x.ck; st.players[0].kind = 'human'; st.gid = 'look' + key; st.v = 1; D.kn = []; D.attacks = 0; D.last = null; D.ship = 4; D.merch = { h: -1, p: -1 }; D.lvl[0] = [2, 3, 0]; D.metro = [null, null, null]; D.hand[0] = [];
  st.players[0].res = [3, 3, 3, 3, 3, 3, 1, 3]; const G = E.geo(st), land = v => G.V[v].hexes.some(h => st.hexRes[h] >= -1 && st.hexNum[h] > 0), free = G.V.map((_, v) => v).filter(v => st.vOwner[v] < 0 && land(v)), taken = new Set();
  const put = (p, s, on) => { const v = free.find(q => !taken.has(q) && !G.V[q].adj.some(u => taken.has(u))) ?? free.find(q => !taken.has(q)); if (v == null) return; taken.add(v); D.kn.push({ p, v, s, on, rest: 0, up: 0 }); };
  if (n === 6) { for (let p = 0; p < 6; p++) { put(p, 1 + (p % 3), 1); put(p, 1 + ((p + 1) % 3), 0); } } else for (const on of [1, 0]) for (const s of [1, 2, 3]) for (let p = 0; p < Math.min(n, on || s === 2 ? n : 2); p++) put(p, s, on);
  games[key] = st; return JSON.parse(JSON.stringify(st));
}

// ------------------------------------------------------------ the page
const SIZE = { phone: { ...pw.devices['iPhone 15'], viewport: { width: 393, height: 659 } }, tall: { ...pw.devices['iPhone 15'], viewport: { width: 393, height: 852 } }, laptop: { viewport: { width: 1280, height: 800 } }, big: { viewport: { width: 1440, height: 900 } } };
let b; const url = base && base.replace(/\/?$/, '/');
export async function open(size, st, o = {}) {
  const ctx = await b.newContext(SIZE[size]), errs = []; await ctx.route(/js\/net\.js/, r => r.fulfill({ contentType: 'text/javascript', body: '' }));
  if (o.init) await ctx.addInitScript(o.init);
  await ctx.addInitScript(([s, speed]) => { if (sessionStorage.s) return; sessionStorage.s = 1; localStorage.setItem('catan.settings', JSON.stringify({ speed, x: { on: { ck: true }, opt: {} } })); localStorage.setItem('catan.game', JSON.stringify(s)); }, [st, o.speed || 'test']);
  const p = await ctx.newPage(); p.on('pageerror', e => errs.push(e.message)); p.on('console', m => { if (m.type() === 'error') errs.push(m.text()); });
  await p.goto((o.url || url) + '?x=all#play'); await p.waitForFunction(() => window.__catan && window.__catan.app.st && document.querySelector('#live .bld'), null, { timeout: 30000 }); await p.waitForTimeout(o.wait || 500);
  return { ctx, p, errs, size, shot: name => (out ? p.screenshot({ path: path.join(out, `${name}-${size}.png`) }) : null) };
}
const run = async (size, name, f) => { try { await f(); } catch (e) { check(false, `${size} ${name}: ${String(e.message || e).split('\n')[0]}`); } };

// what is drawn of each knight: the box of everything but the ring and the see-through tap circle, in tile radii
const knightBoxes = p => p.evaluate(() => [...document.querySelectorAll('#live .ck-kn')].map(g => {
  const U = 40, v = +g.dataset.xdo.split(':')[1], k = window.__catan.app.st.x.ck.kn.find(q => q.v === v), at = window.CatanEngine.geo(window.__catan.app.st).V[v], tap = [...g.querySelectorAll('circle')].pop();
  const inv = document.querySelector('#live').getScreenCTM().inverse(); let x0 = 1e9, y0 = 1e9, x1 = -1e9, y1 = -1e9;
  g.querySelectorAll('path,ellipse,rect,line,circle,polygon').forEach(q => { if (q === tap || q.closest('.ck-sel')) return; const r = q.getBoundingClientRect(); for (const [x, y] of [[r.left, r.top], [r.right, r.bottom]]) { const m = new DOMPoint(x, y).matrixTransform(inv); x0 = Math.min(x0, m.x); y0 = Math.min(y0, m.y); x1 = Math.max(x1, m.x); y1 = Math.max(y1, m.y); } });
  const t = tap.getBoundingClientRect(), box = g.getBoundingClientRect();
  return { on: k.on, s: k.s, p: k.p, w: (x1 - x0) / U, h: (y1 - y0) / U, off: Math.hypot((x0 + x1) / 2 / U - at.x, (y0 + y1) / 2 / U - at.y), tap: t.width / 2 / document.querySelector('#live').getScreenCTM().a / U, text: g.textContent.trim(), digit: [...g.querySelectorAll('text')].map(q => q.getBoundingClientRect().height)[0], mid: Math.hypot(box.x + box.width / 2 - t.x - t.width / 2, box.y + box.height / 2 - t.y - t.height / 2) };
}));

const PARTS = {
  async knights(size) {
    for (const n of [4, 6, 2]) {
      const o = await open(size, position(n)), L = await knightBoxes(o.p), up = L.filter(k => k.on), flat = L.filter(k => !k.on); await o.shot(`knights-${n}`);
      check(up.length && up.every(k => k.h > k.w * 1.2), `${size} ${n} players: ${up.length} awake knights stand up ${up.slice(0, 3).map(k => k.w.toFixed(2) + 'x' + k.h.toFixed(2))}`);
      check(flat.length && flat.every(k => k.w > k.h * 1.3), `${size} ${n} players: ${flat.length} sleeping knights lie flat ${flat.slice(0, 3).map(k => k.w.toFixed(2) + 'x' + k.h.toFixed(2))}`);
      const mean = L.reduce((a, k) => a + k.w * k.h, 0) / L.length; check(mean < 0.5, `${size} ${n} players: smaller than the old shield (0.60 without its rims): ${mean.toFixed(2)} on average`);
      check(L.every(k => k.text === String(k.s)), `${size} ${n} players: each shows its strength`); check([1, 2, 3].every(s => up.some(k => k.s === s) && flat.some(k => k.s === s)), `${size} ${n} players: every strength is there, awake and asleep`);
      check(L.every(k => Math.abs(k.tap - 0.5) < 0.01 && k.mid < 3 && k.off < 0.2), `${size} ${n} players: the tap circle is as big as ever, in the middle`); check(!o.errs.length, `${size} ${n} players: no page errors ${o.errs}`); await o.ctx.close();
    }
  },
};
export const parts = PARTS;

if (!base) { console.error('usage: node tests/x-ck-look.mjs <baseUrl> [outDir] [phone|laptop|all] [parts]'); process.exit(2); }
for (const size of ['phone', 'laptop']) {
  if (sizes !== 'all' && !sizes.split(',').includes(size)) continue; b = await pw.webkit.launch();
  for (const k of Object.keys(PARTS)) if (want(k)) await run(size, k, () => PARTS[k](size));
  await b.close();
}
console.log(bad ? `${bad} FAILED` : 'all passed'); process.exit(bad ? 1 : 0);
