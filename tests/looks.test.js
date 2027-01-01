// Theme (js/looks.js): Classic stays exactly today's drawings, Clear colors keeps every pair of tiles apart for normal
// eyes and for the three kinds of colour blindness, and both pages load it.
const test = require('node:test'), assert = require('node:assert'), fs = require('fs'), path = require('path');
const root = path.join(__dirname, '..'), read = f => fs.readFileSync(path.join(root, f), 'utf8');
require('../js/board-art.js'); const ART = globalThis.CatanArt;
const snap = () => JSON.stringify([ART.RES_COL, ART.RES_ICON, ART.DEFS, ART.XDEFS, ART.patterns(ART.XDEFS)]), before = snap();
require('../js/looks.js'); const L = globalThis.CatanLooks;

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
test('a change is told once, and not when nothing changes', () => {
  const got = [], off = L.on(x => got.push(x)); L.set('clear'); L.set('clear'); L.set('classic'); off(); L.set('clear'); L.set('classic'); assert.deepStrictEqual(got, ['clear', 'classic']);
});
test('both pages load it right after the board art, and Settings has the choice', () => {
  for (const f of ['index.html', 'tracker.html']) assert.match(read(f), /board-art\.js\?v=\d+"><\/script>\s*(<!--.*?-->\s*)?<script src="js\/looks\.js\?v=\d+"/, f);
  assert.match(read('js/app.js'), /seg\('look', /);
});
