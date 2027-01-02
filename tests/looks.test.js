// Theme (js/looks.js): Classic stays exactly today's drawings, Clear colors keeps every pair of tiles apart for normal
// eyes and for the three kinds of colour blindness, and both pages load it.
const test = require('node:test'), assert = require('node:assert'), fs = require('fs'), path = require('path');
const root = path.join(__dirname, '..'), read = f => fs.readFileSync(path.join(root, f), 'utf8');
require('../js/board-art.js'); const ART = globalThis.CatanArt;
const snap = () => JSON.stringify([ART.RES_COL, ART.RES_ICON, ART.DEFS, ART.XDEFS, ART.patterns(ART.XDEFS)]), before = snap();
globalThis.CatanEngine = globalThis.CatanEngine || require('../js/engine.js'); require('../js/themes-more.js'); require('../js/themes.js'); require('../js/looks.js'); const L = globalThis.CatanLooks, THEMES = globalThis.CatanThemes;

// colour maths: OKLab, and colour blindness after Machado et al. 2009 (full strength)
const lin = c => (c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4), cl = x => Math.max(0, Math.min(1, x));
const rgb = h => [1, 3, 5].map(i => lin(parseInt(h.slice(i, i + 2), 16) / 255));
const lab = ([r, g, b]) => { const l = Math.cbrt(0.4122214708 * r + 0.5363325363 * g + 0.0514459929 * b), m = Math.cbrt(0.2119034982 * r + 0.6806995451 * g + 0.1073969566 * b), s = Math.cbrt(0.0883024619 * r + 0.2817188376 * g + 0.6299787005 * b);
  return [0.2104542553 * l + 0.793617785 * m - 0.0040720468 * s, 1.9779984951 * l - 2.428592205 * m + 0.4505937099 * s, 0.0259040371 * l + 0.7827717662 * m - 0.808675766 * s]; };
const EYES = { normal: [[1, 0, 0], [0, 1, 0], [0, 0, 1]], protan: [[0.152286, 1.052583, -0.204868], [0.114503, 0.786281, 0.099216], [-0.003882, -0.048116, 1.051998]],
  deutan: [[0.367322, 0.860646, -0.227968], [0.280085, 0.672501, 0.047413], [-0.01182, 0.04294, 0.968881]], tritan: [[1.255528, -0.076749, -0.178779], [-0.078411, 0.930809, 0.147602], [0.004733, 0.691367, 0.3039]] };
const fills = () => [0, 1, 2, 3, 4, 5].map(k => ART.DEFS.match(new RegExp(`id="pt${k}"[^>]*><rect[^>]*fill="(#\\w{6})"`))[1]).concat(ART.XDEFS.match(/id="xpGold"[^>]*><rect[^>]*fill="(#\w{6})"/)[1], ART.DEFS.match(/id="seaG".*?stop-color="(#\w{6})"/)[1], ART.DEFS.match(/id="seaG".*?stop-color="#\w{6}".*?stop-color="(#\w{6})"/)[1]);
const closest = F => { let d = 99, who = ''; for (const e in EYES) { const P = F.map(h => lab(EYES[e].map(r => cl(r.reduce((a, k, i) => a + k * rgb(h)[i], 0))))); P.forEach((a, i) => P.slice(0, i).forEach((b, j) => { if (i === 8 && j === 7) return; /* the sea's own two blues */ const q = 100 * Math.hypot(a[0] - b[0], a[1] - b[1], a[2] - b[2]); if (q < d) { d = q; who = `${e}: ${F[j]} ${F[i]}`; } })); } return [d, who]; };

test('Classic is the default and exactly what board-art.js draws, also after trying the others', () => {
  assert.strictEqual(L.get(), 'classic'); assert.strictEqual(snap(), before);
  for (const [id] of L.LIST) { L.set(id); assert.strictEqual(L.get(), id); } L.set('classic'); assert.strictEqual(snap(), before);
  L.set('no such look'); assert.strictEqual(L.get(), 'classic');
});
test('Clear colors: any two tiles, gold and the sea differ 10 or more for everybody; Classic does not', () => {
  assert.ok(closest(fills())[0] < 3, 'the old sheep and wheat are alike');
  L.set('clear'); const [d, who] = closest(fills()), col = ART.RES_COL.slice(), F = fills(); assert.ok(ART.patterns().includes(F[2]), 'the board is drawn with them'); L.set('classic');
  assert.ok(d >= 10, `${d.toFixed(1)} ${who}`);
  assert.deepStrictEqual(col, F.slice(0, 5)); // cards, harbours and cost dots have their tile's colour
});
// the themes drawn in code (js/themes.js): every one of them passes the same checks
test('Drawn themes: any two tiles, gold and the sea differ 10 or more for everybody; cards have their tile\'s colour', () => {
  assert.deepStrictEqual(THEMES.map(T => T.id), ['wizard', 'battle', 'quest', 'block', 'night', 'deep', 'stars']);
  for (const T of THEMES) { L.set(T.id); const F = fills(), [d, who] = closest(F), col = ART.RES_COL.slice(), K = [0, 1, 2].map(k => L.art('col', k)); L.set('classic'); assert.ok(d >= 10, `${T.name}: ${d.toFixed(1)} ${who}`); assert.deepStrictEqual(col, F.slice(0, 5));
    const [d8, who8] = closest(col.concat(K)); assert.ok(d8 >= 10, `${T.name}, the eight cards of Cities & Knights: ${d8.toFixed(1)} ${who8}`); } // a hand holds no gold and no sea
});
test('Drawn themes: whole drawings, in every player\'s colour by name or by hex; what a theme lacks stays as it was', () => {
  const seen = new Set(); // no two themes share a piece
  for (const T of THEMES) {
    L.set(T.id); assert.strictEqual(L.real(), false); const D = ART.DEFS + ART.XDEFS + ART.RES_ICON.join('');
    ['seaG', 'waves', 'tileShade', 'pt0', 'pt1', 'pt2', 'pt3', 'pt4', 'pt5', 'xpGold', 'xpHidden'].forEach(id => assert.strictEqual(D.split(`id="${id}"`).length, 2, id)); assert.ok(!/NaN|undefined|\.webp/.test(D));
    for (const C of globalThis.CatanEngine.COLORS) for (const P of [['road', 0, 0, 20, 30], ['town', 5, 5], ['city', 5, 5]]) { const a = L.art(...P, C.id, 40), b = L.art(...P, C.hex, 40); assert.strictEqual(a, b); assert.ok(a.includes(C.hex) && !/NaN|undefined/.test(a), P[0]); }
    assert.ok(L.art('robber', 40)); assert.strictEqual(L.art('tile', 0, 0, 0, 40), ''); // tiles are patterns
    for (const C of globalThis.CatanEngine.COLORS) for (const P of [c => ['ship', c, 40], c => ['merchant', c, 40], c => ['fort', c, 40], ...[1, 2, 3].flatMap(s => [c => ['knight', 5, 5, c, 40, true, s], c => ['knight', 5, 5, c, 40, false, s]])]) { const a = L.art(...P(C.id)); assert.strictEqual(a, L.art(...P(C.hex))); assert.ok(a.includes(C.hex) && !/NaN|undefined/.test(a), P(C.id).join()); }
    const K = [1, 2, 3].flatMap(s => [true, false].map(on => L.art('knight', 0, 0, 'red', 40, on, s))); assert.strictEqual(new Set(K).size, 6, 'strengths and sleep differ');
    const one = [['pirate', 40], ['wall', 0, 0, 40], ...[0, 1, 2].map(k => ['metro', k, 0, 0, 40]), ['barb'], ['cell', true], ['cell', false], ['card', 40], ['roof', 40], ['disc', 0, 0, 16, ''], ...['cloth', 'coin', 'paper'].map(k => ['ico', k])].map(a => { const s = L.art(...a); assert.ok(s && !/NaN|undefined/.test(s), T.id + ' ' + a); return s; }); one.forEach((s, i) => assert.ok(!seen.has(s), T.id + ' ' + i)); one.forEach(s => seen.add(s));
    [0, 1, 2].forEach(k => assert.ok(L.art('metro', k, 0, 0, 40).includes(L.art('col', k))));
    for (const w of ['wood', 'brick', 'sheep', 'wheat', 'ore', 'desert', 'robber', 'road', 'town', 'city', 'ship', 'warship', 'pirate', 'pirates', 'gold', 'unexplored tile', 'knight', 'merchant', 'metropolis', 'village', 'fortress', 'cloth', 'coin', 'paper', 'development card']) assert.match(L.title(w), new RegExp(`^.+ \\(${w}\\)$`), T.id);
    L.set('classic'); assert.strictEqual(snap(), before);
  }
});
test('the list to pick from: a picture of every theme, each with its own ids', () => {
  const S = L.LIST.map(([id]) => L.sample(id)), ids = S.join('').match(/ id="[^"]+"/g); assert.strictEqual(new Set(ids).size, ids.length); assert.strictEqual(new Set(S).size, L.LIST.length);
  S.forEach(s => { assert.ok(!/NaN|undefined/.test(s)); (s.match(/url\(#[^)]+/g) || []).forEach(u => assert.ok(s.includes(`id="${u.slice(5)}"`), u)); });
});
test('Far Stars: a tap tells both names; nothing else is renamed, and no other theme renames', () => {
  const Q = [['Ore tile, 8', 'Crystal (ore) tile, 8'], ['Wood', 'Algae (wood)'], ['Desert', 'Dead moon (desert)'], ['Robber', 'Raider ship (robber)'], ['Your town', 'Your dome (town)'], ["Road Runner's city", "Road Runner's orbital city (city)"], ['Sheep harbour', 'Air (sheep) harbour'], ['3:1 harbour', '3:1 harbour'], ['Gold tile, 5', 'Gold meteors (gold) tile, 5'], ["Blue's knight", "Blue's star ranger (knight)"], ['Your warship', 'Your armed shuttle (warship)'], ['Auto build', 'Auto build']];
  for (const [id] of L.LIST) { L.set(id); Q.forEach(([a, b]) => assert.strictEqual(L.title(a), id === 'stars' ? b : THEMES.some(T => T.id === id) ? L.title(a) : a)); } L.set('classic');
});
test('a change is told once, and not when nothing changes', () => {
  const got = [], off = L.on(x => got.push(x)); L.set('clear'); L.set('clear'); L.set('classic'); off(); L.set('clear'); L.set('classic'); assert.deepStrictEqual(got, ['clear', 'classic']);
});
// Realistic in a pretend page: pictures come in when load() is called
function page(saved) {
  const vm = require('node:vm'), asked = [], late = [], w = { localStorage: { getItem: () => JSON.stringify({ look: saved }) }, addEventListener() {}, CatanEngine: require('../js/engine.js') };
  const item = () => { const el = {}; Object.defineProperty(el, 'src', { set(s) { asked.push(s); late.push([s, el]); } }); return el; };
  w.window = w; w.Image = function () { return item(); }; w.document = { documentElement: { dataset: {} }, createElement: item, head: { append() {} } };
  vm.createContext(w); for (const f of ['js/board-art.js', 'js/looks.js']) vm.runInContext(read(f), w);
  const load = (ok = true) => { while (late.length) { const [s, el] = late.shift(); if (ok && /\.js$/.test(s)) vm.runInContext(read(s), w); ok ? el.onload() : el.onerror(); } };
  return { w, L: w.CatanLooks, asked, load, data: w.document.documentElement.dataset };
}
const ALL = L => [...[0, 1, 2, 3, 4, -1].flatMap(r => [[r, 0, false], [r, 1, false], [r, 0, true], [r, 1, true]]), ['gold', 0, false], ['gold', 0, true], ['fog', 0, false], ['fog', 0, true]].map(([r, n, flat]) => L.art('tile', r, 0, 0, 40, flat, n))
  .concat(['red', 'blue', 'white', 'orange', 'green', 'brown'].flatMap(c => [L.art('town', 0, 0, c, 40), L.art('city', 0, 0, c, 40), L.art('ship', c, 40), L.art('knight', 0, 0, c, 40, true), L.art('knight', 0, 0, c, 40, false),
    ...[30, 90, 150].map(a => L.art('road', 0, 0, Math.cos(a / 57.3), Math.sin(a / 57.3), c, 40, false)), ...[0, 60, 120].map(a => L.art('road', 0, 0, Math.cos(a / 57.3), Math.sin(a / 57.3), c, 40, true))]))
  .concat(L.art('robber', 40), L.art('pirate', 40), L.art('wall', 0, 0, 40), L.art('barb'), [0, 1, 2].map(k => L.art('metro', k, 0, 0, 40)));
test('Realistic: nothing is fetched for the other themes; the drawings stay until the pictures are in, or if they never come', () => {
  for (const look of ['classic', 'clear', undefined]) { const p = page(look); assert.ok(ALL(p.L).every(s => s === '')); assert.deepStrictEqual(p.asked, []); assert.strictEqual(p.data.look, look === 'clear' ? 'clear' : undefined); }
  const p = page('real'), drawn = JSON.stringify(p.w.CatanArt.RES_ICON); let told = 0; p.L.on(() => told++);
  assert.ok(p.asked.length > 5); assert.ok(ALL(p.L).every(s => s === '')); assert.strictEqual(p.L.real(), false);
  p.load(false); assert.strictEqual(p.L.real(), false); assert.strictEqual(JSON.stringify(p.w.CatanArt.RES_ICON), drawn); // no connection: as drawn
  p.L.set('classic'); p.L.set('real'); told = 0; p.load(); assert.ok(p.L.real()); assert.strictEqual(told, 1, 'told once, when all are in');
});
test('Realistic: every piece, tile and number has its picture, every picture exists, and Classic comes back exactly', () => {
  const p = page('real'); p.load(); ALL(p.L); p.load(); const got = ALL(p.L).concat([2, 6, 12].map(n => p.L.art('token', n, 0, 0, 40, 1)), [-1, 0, 1, 2, 3, 4].map(r => p.L.art('port', r, 0, 0, 40)), p.L.art('pier', 0, 0, 30, 0, 40), p.w.CatanArt.DEFS, [...p.w.CatanArt.RES_ICON]);
  got.forEach((s, i) => { assert.ok(s && !/NaN|undefined/.test(s), i + ': ' + s); });
  const used = new Set(got.join('').match(/art\/real\/[\w-]+\.webp/g)); assert.ok(used.size > 50); used.forEach(f => assert.ok(fs.existsSync(path.join(root, f)), f));
  (read('css/looks.css').match(/art\/real\/[\w-]+\.webp/g)).forEach(f => assert.ok(fs.existsSync(path.join(root, f)), f));
  assert.match(p.L.art('token', 8, 0, 0, 40, 1), /class="tokc".*class="tokn">8</); assert.strictEqual(p.L.art('token', 8, 0, 0, 40, 1).split('<circle').length - 1, 6); // the ring that flashes, five dots
  ['seaG', 'waves', 'tileShade', 'pt0', 'pt5'].forEach(id => assert.strictEqual(p.w.CatanArt.DEFS.split(`id="${id}"`).length, 2, id));
  const A = p.w.CatanArt, all = () => JSON.stringify([A.RES_COL, A.RES_ICON, A.DEFS, A.XDEFS]); p.L.set('classic'); assert.strictEqual(all(), JSON.stringify(JSON.parse(before).slice(0, 4)));
});
test('Realistic: a metropolis has the roof of its own track (science green, trade gold, politics blue)', () => {
  const p = page('real'); p.load(); p.L.art('metro', 0, 0, 0, 40); p.load(); const sheet = p.w.REAL_ATLAS['ck-bits'], x = { gold: sheet.metro0[0], blue: sheet.metro1[0], green: sheet.metro2[0] }; // as painted in art/real/ck-bits.webp
  const names = [...read('js/x/ck-ui.js').match(/const TRACK = \[[^]*?\n {2}\];/)[0].matchAll(/name: '(\w+)'/g)].map(m => m[1]); assert.deepStrictEqual(names, ['Science', 'Trade', 'Politics']);
  ['green', 'gold', 'blue'].forEach((c, k) => assert.ok(p.L.art('metro', k, 0, 0, 40).includes(`viewBox="${x[c]} `), `${names[k]} is ${c}`));
});
test('both pages load it right after the board art, and Settings has the choice', () => {
  for (const f of ['index.html', 'tracker.html']) assert.match(read(f), /themes\.js\?v=\d+"><\/script>\s*<script src="js\/board-art\.js/, f);
  for (const f of ['index.html', 'tracker.html']) assert.match(read(f), /board-art\.js\?v=\d+"><\/script>\s*(<!--.*?-->\s*)?<script src="js\/looks\.js\?v=\d+"/, f);
  assert.match(read('js/app.js'), /lookBtn\('home-look'\)[^]*lookBtn\('set-row'\)/);
});
