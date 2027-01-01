// How Cities and Knights looks and sounds (js/x/ck-ui.js, js/sound-queue.js), headless WebKit, phone 393x659 and laptop 1280x800.
//   node tests/x-ck-look.mjs <baseUrl> [outDir] [phone,laptop,tall,big | all = phone,laptop] [knights,track,merchant,improve,sounds,old | all]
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
  if (o.init) await ctx.addInitScript(o.init); if (o.clock) await ctx.clock.install();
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
      const mean = L.reduce((a, k) => a + k.w * k.h, 0) / L.length; check(mean < 0.55,`${size} ${n} players: smaller than the old shield (0.60 without its rims): ${mean.toFixed(2)} on average`);
      check(L.every(k => k.text === String(k.s)), `${size} ${n} players: each shows its strength`); check([1, 2, 3].every(s => up.some(k => k.s === s) && flat.some(k => k.s === s)), `${size} ${n} players: every strength is there, awake and asleep`);
      check(L.every(k => Math.abs(k.tap - 0.5) < 0.01 && k.mid < 3 && k.off < 0.2), `${size} ${n} players: the tap circle is as big as ever, in the middle`); check(!o.errs.length, `${size} ${n} players: no page errors ${o.errs}`); await o.ctx.close();
    }
  },
  async track(size) {
    const look = p => p.evaluate(() => {
      const $ = s => document.querySelector(s), shown = e => !!e && e.getBoundingClientRect().width > 0 && getComputedStyle(e).display !== 'none', tr = $('#live .ck-track, #board .ck-track'), sea = $('#board polygon.frame'), box = (sea.ownerSVGElement || sea).getBoundingClientRect(), way = $('#mine .ck-ship svg.way');
      const out = { board: shown(tr), bar: shown(way), robber: !!$('#board .robber:not([data-xdo])'), left: tr && tr.dataset.left, text: ($('#mine .ck-ship') || {}).innerText || '', pic: way ? way.textContent.trim() : '', hits: 0, outside: false, wayH: way ? way.getBoundingClientRect().height : 0, sideways: document.documentElement.scrollWidth - innerWidth, cut: [...document.querySelectorAll('#mine .ck-b')].filter(b => { const r = b.getBoundingClientRect(); return r.right > innerWidth || [...b.querySelectorAll('span, b')].some(e => { const q = e.getBoundingClientRect(); return q.width && (q.right > r.right - 1 || q.left < r.left + 1); }); }).map(b => b.dataset.xdo).join() };
      if (out.board) {
        const f = tr.querySelector('.ck-tf'), r = f.getBoundingClientRect(), q = box.width ? box : r, m = f.getScreenCTM().inverse(), ms = sea.getScreenCTM().inverse(); out.size = [r.width, r.height].map(Math.round); out.outside = r.left < q.left - 6 || r.right > q.right + 6 || r.top < q.top - 6;
        const tiles = [...document.querySelectorAll('#board .tok, #board .ck-kn, #board .port')].map(e => e.getBoundingClientRect());
        for (let i = 0; i <= 24; i++) for (let j = 0; j <= 24; j++) { const x = r.left + r.width * i / 24, y = r.top + r.height * j / 24; if (!f.isPointInFill(new DOMPoint(x, y).matrixTransform(m))) continue; if (sea.isPointInFill(new DOMPoint(x, y).matrixTransform(ms)) || tiles.some(t => x > t.left && x < t.right && y > t.top && y < t.bottom)) out.hits++; }
        const s = [...tr.querySelectorAll('svg')].map(e => e.getBoundingClientRect()); out.pics = s.map(b => Math.round(b.width)); const zoom = [...document.querySelectorAll('.zoom-bar button')].map(e => e.getBoundingClientRect()); out.zoom = zoom.some(z => z.width && z.right > r.left && z.left < r.right && z.bottom > r.top && z.top < r.bottom);
      }
      return out;
    });
    const wide = size === 'laptop' || size === 'big';
    for (const [n, sea] of [[4], [6], [2], [4, 'shores'], [6, 'shores']]) {
      const name = `${size} ${n} players${sea ? ' with islands' : ''}`, st = position(n, sea), o = await open(size, st), a = await look(o.p); await o.shot(`track-${n}${sea ? '-sea' : ''}`);
      check(wide ? a.board && !a.bar : !a.board && a.bar, `${name}: the track is ${wide ? 'beside the board' : 'the bar'} ${JSON.stringify(a.size || a.wayH)}`);
      check(wide ? a.left === '3' && /3 steps/.test(a.text) : a.pic === '3', `${name}: 3 steps to go can be read`); check(!a.cut, `${name}: the bar's words fit in their buttons ${a.cut}`); check(!a.robber, `${name}: the robber is not on the tiles yet`);
      check(!a.hits && !a.outside && !a.zoom && a.sideways <= 0, `${name}: nothing covered, nothing sticks out ${JSON.stringify([a.hits, a.outside, a.zoom, a.sideways, a.pics])}`); check(!/raider/i.test(a.text), `${name}: barbarians, not raiders`); check(!o.errs.length, `${name}: no page errors ${o.errs}`);
      if (n === 4) {
        await o.p.click(wide ? '#board .ck-track' : '#mine .ck-ship'); await o.p.waitForTimeout(400); check(/Barbarians/.test(await o.p.innerText('.sheet')), `${name}: a tap opens the details`);
      }
      await o.ctx.close();
      if (n === 4) { st.x.ck.attacks = 1; st.x.ck.ship = 0; const q = await open(size, st), c = await look(q.p); await q.shot(`track-free-${n}${sea ? '-sea' : ''}`); check(c.robber && (wide ? c.left === '7' : c.pic === '7'), `${name}: after the first attack the robber is on the tiles and the ship starts again`); await q.ctx.close(); }
    }
  },
  async merchant(size) {
    for (const [n, p] of [[4, 0], [6, 4], [2, 1]]) {
      const st = position(n), G = E.geo(st), D = st.x.ck, h = G.HEXES.findIndex((_, i) => st.hexNum[i] > 0 && st.hexRes[i] >= 0 && i > 5); D.merch = { h, p }; D.kn = D.kn.slice(0, 4);
      const o = await open(size, st), a = await o.p.evaluate(hex => {
        const g = document.querySelector('#board .ck-stall, #live .ck-stall'); if (!g) return null; const col = getComputedStyle(document.documentElement), tok = document.querySelector('#board [data-num="' + hex + '"] circle').getBoundingClientRect(), man = g.querySelector('g'), r = man && man.getBoundingClientRect(), rim = [...g.querySelectorAll('polygon')].map(q => q.getAttribute('stroke'));
        return { h: g.dataset.h, label: g.getAttribute('aria-label'), rim, man: !!man, over: r ? Math.max(0, Math.min(r.right, tok.right) - Math.max(r.left, tok.left)) / tok.width : 1, tall: r ? r.height / tok.height : 0 };
      }, h); await o.shot('merchant-' + n);
      check(a && a.man && a.label === 'Merchant' && a.tall > 0.7, `${size} ${n} players: the merchant is a figure ${JSON.stringify(a)}`); check(a && a.h === String(h) && a.rim.includes(E.COLORS[p].hex), `${size} ${n} players: his tile has a rim in his owner's colour`);
      check(a && a.over < 0.35, `${size} ${n} players: the number stays readable`); check(!o.errs.length, `${size} ${n} players: no page errors ${o.errs}`); await o.ctx.close();
    }
  },
  async improve(size) {
    const st = position(4), D = st.x.ck, mine = K.buildings(st, 0).filter(v => st.vLevel[v] === 2)[0] ?? K.buildings(st, 0)[0], his = K.buildings(st, 2).filter(v => st.vLevel[v] === 2)[0] ?? K.buildings(st, 2)[0];
    st.vLevel[mine] = 2; st.vLevel[his] = 2; D.lvl[0] = [2, 4, 0]; D.lvl[2][2] = 4; D.metro = [null, { p: 0, v: mine }, { p: 2, v: his }]; st.players[0].res = [2, 2, 2, 2, 2, 1, 1, 1]; st.players[0].res[E.kindAt(st, 'paper')] = 4;
    const o = await open(size, st); await o.p.click('[data-xdo=ckImprove]'); await o.p.waitForTimeout(500); await o.shot('improve');
    const a = await o.p.evaluate(() => { const box = document.querySelector('.sheet'), R = box.getBoundingClientRect(); return { fits: R.top >= 0 && R.bottom <= innerHeight + 1 && box.scrollHeight <= box.clientHeight + 1, cut: [...box.querySelectorAll('.ck-imp *')].filter(e => e.children.length === 0 && e.textContent.trim() && !e.closest('svg') && (e.scrollWidth > e.clientWidth + 1 && getComputedStyle(e).display !== 'inline' || e.getBoundingClientRect().right > e.closest('.ck-col').getBoundingClientRect().right + 1)).map(e => e.textContent), small: Math.min(...[...box.querySelectorAll('.ck-l *')].filter(e => e.textContent.trim() && !e.closest('svg')).map(e => parseFloat(getComputedStyle(e).fontSize))),
      cols: [...box.querySelectorAll('.ck-col')].map(c => ({ rows: [...c.querySelectorAll('.ck-l')].map(l => [l.dataset.l, l.classList.contains('on') ? 'on' : l.classList.contains('next') ? 'next' : '', l.innerText.replace(/\s+/g, ' ').trim(), !!l.querySelector('svg.ck-bl')]), text: c.innerText.replace(/\s+/g, ' '), btn: c.querySelector('.btn').getBoundingClientRect().height, dis: c.querySelector('.btn').disabled })) }; });
    const rows = a.cols.map(c => c.rows); check(rows.length === 3 && rows.every(r => r.map(x => x[0]).join('') === '54321' && r.every(x => x[3])), `${size}: three columns of five levels, 5 at the top, each with its own drawing`);
    check(rows.length && rows.map(r => r.filter(x => x[1] === 'on').length + ':' + (r.find(x => x[1] === 'next') || [])[0]).join(' ') === '2:3 4:5 0:1', `${size}: what is built and what comes next ${rows.map(r => r.map(x => x[1] || '-'))}`);
    check(rows.every(r => r.length && r.every(x => (x[1] === 'on' ? /built/ : new RegExp('\\b' + x[0] + '\\b')).test(x[2]) && x[2].includes('1–' + (+x[0] + 1)))), `${size}: each level says its price and its numbers on the red die`);
    check(rows.length && /Yours/.test(rows[1][1][2]) && /Max has it/.test(rows[2][1][2]) && /Takes it over/.test(rows[2][0][2]) && /Metropolis/.test(rows[0][1][2]), `${size}: who has the metropolis`); check(a.cols.every((c, i) => c.btn >= 43 && c.dis === (i === 1)), `${size}: science and politics can be paid, trade not ${JSON.stringify(a.cols.map(c => [c.btn, c.dis]))}`);
    check(a.fits, `${size}: the board fits without scrolling`); check(!a.cut.length, `${size}: no text is cut off ${a.cut}`); check(a.small >= 11, `${size}: smallest text ${a.small} px`);
    await o.p.click('[data-xdo="ckDoImp:0"]'); await o.p.waitForTimeout(300); check(await o.p.evaluate(() => window.__catan.app.st.x.ck.lvl[0][0]) === 3, `${size}: Build builds it`); check(!o.errs.length, `${size}: no page errors ${o.errs}`); await o.ctx.close();
  },
  async sounds(size) { // 200 rolls of computers at Fast on a hurried clock, then a minute at Normal on the real one: every sound's start and end
    for (const [speed, want] of size === 'phone' ? [['fast', 200], ['normal', 8]] : [['fast', 40]]) {
      const st = position(4); st.players[0].kind = 'cpu'; st.players[0].level = 'medium';
      const o = await open(size, st, { speed, clock: speed === 'fast', init: () => {
        const L = window.__sounds = []; let master = null, cur = null; const now = () => performance.now() / 1000, param = () => ({ value: 0, setValueAtTime() {}, linearRampToValueAtTime() {}, exponentialRampToValueAtTime() {}, setTargetAtTime() {} });
        const node = x => Object.assign({ connect(to) { if (to === master && x === 'gain') { cur = { at: now(), from: 1e9, to: 0, vol: 0 }; L.push(cur); } }, frequency: param(), gain: param(), Q: param(), pan: param() }, x === 'src' ? { start(t) { if (t && (this.g = cur)) /* 0 = the silent one that unlocks the sound on a tap */ cur.from = Math.min(cur.from, t || 0); }, stop(t) { if (this.g) this.g.to = Math.max(this.g.to, t); } } : {});
        window.AudioContext = window.webkitAudioContext = class { constructor() { this.state = 'running'; this.sampleRate = 8000; this.destination = {}; } get currentTime() { return now(); } createGain() { const g = node('gain'); if (!master) master = g; return g; } createDynamicsCompressor() { return node('c'); } createOscillator() { return node('src'); } createBufferSource() { return node('src'); } createBiquadFilter() { return node('f'); } createStereoPanner() { return node('p'); } createBuffer(c, n) { return { getChannelData: () => new Float32Array(n) }; } resume() { return Promise.resolve(); } };
      } });
      await o.p.evaluate(() => { window.FX.unlock(); window.__names = []; const f = window.FX.play; window.FX.play = (n, q) => { window.__names.push(n); return f(n, q); }; window.__sounds.length = 0; });
      let rolls = 0, turn = await o.p.evaluate(() => window.__catan.app.st.turns); const end = Date.now() + 420000, first = JSON.stringify(st);
      while (rolls < want && Date.now() < end) {
        if (speed === 'fast') await o.p.clock.runFor(4000); else await o.p.waitForTimeout(1500);
        const q = await o.p.evaluate(s => { const ok = document.querySelector('[data-nt="ok"]'); if (ok) ok.click(); const C = window.__catan, a = { t: C.app.st.turns, over: C.app.st.phase === 'over' }; if (a.over) { C.app.st = JSON.parse(s); C.app.st.gid += 'x' + a.t; C.app.logN = C.app.st.logN; C.changed(); } return a; }, first); rolls += q.t - turn; turn = q.over ? st.turns : q.t;
      }
      const r = await o.p.evaluate(() => { const S = window.__sounds.filter(s => s.to > 0).map(s => [s.from, s.to]).sort((a, b) => a[0] - b[0]); let n = 0, most = 0; for (let i = 1; i < S.length; i++) if (S[i][0] < S[i - 1][1]) { n++; most = Math.max(most, S[i - 1][1] - S[i][0]); } return { sounds: S.length, both: n, most: +most.toFixed(2), long: +Math.max(...S.map(s => s[1] - s[0])).toFixed(2), kinds: [...new Set(window.__names)].join(' ') }; });
      check(rolls >= want && r.sounds >= want, `${size} ${speed}: ${rolls} rolls, ${r.sounds} sounds (${r.kinds})`); check(r.both === 0, `${size} ${speed}: never two sounds at once: ${r.both} times, ${r.most} s at most`); check(r.long < 1.25, `${size} ${speed}: the longest sound ${r.long} s`); check(!o.errs.length, `${size} ${speed}: no page errors ${o.errs}`); await o.ctx.close();
    }
  },
  async old(size) { // games out of the first published Cities and Knights, 12-27 (tests/data/ck-saves.json), opened and played on
    const S = JSON.parse(require('node:fs').readFileSync(new URL('./data/ck-saves.json', import.meta.url), 'utf8'));
    for (const k of Object.keys(S)) {
      const o = await open(size, S[k]), before = await o.p.evaluate(() => { const s = window.__catan.app.st; return [s.phase, s.turns, s.x.ck.kn.length, document.querySelectorAll('#live .ck-kn').length]; }); await o.shot('old-' + k);
      check(before[1] === S[k].turns && before[2] === before[3], `${size} saved game ${k} opens: ${before}`); await o.p.evaluate(() => { const C = window.__catan; C.app.st.players.forEach(p => { p.kind = 'cpu'; p.level = 'medium'; }); C.changed(); }); await o.p.waitForTimeout(2500);
      check(await o.p.evaluate(t => window.__catan.app.st.turns > t || window.__catan.app.st.phase === 'over', before[1]) && !o.errs.length, `${size} saved game ${k} goes on ${o.errs}`); await o.ctx.close();
    }
  },
};
export const parts = PARTS;

if (!base) { console.error('usage: node tests/x-ck-look.mjs <baseUrl> [outDir] [phone|laptop|all] [parts]'); process.exit(2); }
for (const size of sizes === 'all' ? ['phone', 'laptop'] : sizes.split(',')) {
  b = await pw.webkit.launch();
  for (const k of Object.keys(PARTS)) if (want(k) && !(size in { tall: 1, big: 1 } && ['sounds', 'old'].includes(k))) await run(size, k, () => PARTS[k](size));
  await b.close();
}
console.log(bad ? `${bad} FAILED` : 'all passed'); process.exit(bad ? 1 : 0);
