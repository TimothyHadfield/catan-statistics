// The first screen's pictures (js/editions.js Classic, js/menu-art.js the drawn themes; Tim 2027-01-02: "for all the unique
// themes, make different artwork"). What covers what on a real screen: tests/ui.home-look.mjs.
const test = require('node:test'), assert = require('node:assert'), fs = require('fs'), path = require('path'), vm = require('vm');
const root = path.join(__dirname, '..'), read = f => fs.readFileSync(path.join(root, f), 'utf8');
const w = { console }; w.window = w; vm.createContext(w); let look = 'classic'; w.CatanLooks = { get: () => look };
for (const f of ['js/themes-more.js', 'js/themes.js', 'js/editions.js', 'js/menu-art.js']) vm.runInContext(read(f), w);
const KEYS = ['', 'sea', 'ck', 'tb', 'ep', 'sea+ck'], THEMES = w.CatanThemes.map(t => t.id), draw = (l, k, t) => { look = l; return w.CatanScene(k, t).replace(/ed\d+/g, 'ID'); };
const ALL = ['classic'].concat(THEMES).flatMap(l => KEYS.map(k => [l, k, draw(l, k)]).concat([[l, 'tall', draw(l, '', 'tall')]]));

test('every drawn theme has its own picture for every game, no two alike', () => {
  assert.ok(THEMES.length >= 7); THEMES.forEach(l => assert.deepStrictEqual(Object.keys(w.CatanMenuArt[l] || {}), KEYS, l));
  const seen = new Map(); ALL.forEach(([l, k, s]) => { const body = s.replace(/^<svg[^>]*>/, ''); assert.ok(!seen.has(body), `${l} ${k} = ${seen.get(body)}`); seen.set(body, l + ' ' + k); });
});
test('each is sound, marks what must stay in sight, and fetches nothing', () => {
  ALL.forEach(([l, k, s]) => { assert.doesNotMatch(s, /NaN|undefined|null|\[object/, `${l} ${k}`); assert.doesNotMatch(s, /<image|href|url\((?!#)/, `${l} ${k}`); assert.match(s, /<g data-s="">/, `${l} ${k}`);
    const n = {}; for (const m of s.matchAll(/<(\/?)([a-zA-Z]+)[^>]*?(\/?)>/g)) if (!m[3]) n[m[2]] = (n[m[2]] || 0) + (m[1] ? -1 : 1); assert.ok(Object.values(n).every(x => x === 0), `${l} ${k}: every tag closed ${JSON.stringify(n)}`); });
});
test('Clear colors and Realistic use the Classic pictures; two pictures on one page never share a name', () => {
  KEYS.forEach(k => { assert.strictEqual(draw('clear', k), draw('classic', k)); assert.strictEqual(draw('real', k), draw('classic', k)); });
  look = 'night'; const ids = [w.CatanScene(''), w.CatanScene('', 'tall')].join('').match(/ id="[^"]+"/g); assert.strictEqual(new Set(ids).size, ids.length);
});
test('every drawn theme has its page colours, and words on them read well (4.5 or more)', () => {
  const css = read('css/menu-themes.css'), lum = h => { const c = [1, 3, 5].map(i => parseInt(h.slice(i, i + 2), 16) / 255).map(v => (v <= .04045 ? v / 12.92 : ((v + .055) / 1.055) ** 2.4)); return .2126 * c[0] + .7152 * c[1] + .0722 * c[2]; }, full = h => (h.length === 4 ? '#' + [...h.slice(1)].map(c => c + c).join('') : h);
  const ratio = (a, b) => { const [x, y] = [lum(full(a)), lum(full(b))].sort((p, q) => q - p); return (x + .05) / (y + .05); };
  THEMES.forEach(l => {
    const line = css.split('\n').find(q => q.startsWith(`:root[data-look="${l}"] body[data-tab] {`)); assert.ok(line, l); const v = n => line.match(new RegExp(`--${n}: ([^;]+);`))[1];
    const pairs = [[v('tint'), v('tint-ink')], [v('muted'), v('bg-soft')], [v('muted'), v('card')], ['#e8eaf0', v('card-hover')]].concat(v('plate-bg').match(/#[0-9a-f]{3,6}/g).map(c => [c, v('plate-ink')]));
    pairs.forEach(([a, b]) => assert.ok(ratio(a, b) >= 4.5, `${l}: ${a} on ${b} = ${ratio(a, b).toFixed(1)}`));
  });
});
