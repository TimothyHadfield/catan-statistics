// Traders & Barbarians and Explorers & Pirates in the drawn themes (js/themes-tb.js, js/themes-ep.js): no Classic piece is left, no two
// themes share one, and owned pieces show their player's colour. Classic's own drawing of the same moment is what each theme is held against.
const test = require('node:test'), assert = require('node:assert');
const E = globalThis.CatanEngine = require('../js/engine.js'), CG = require('../js/adapter.js');
require('../js/board-art.js'); require('../js/themes-more.js'); require('../js/themes-tb.js'); require('../js/themes-ep.js'); require('../js/themes.js'); require('../js/looks.js');
['tb', 'tb-ai', 'ep', 'ep-ai'].forEach(f => require('../js/x/' + f + '.js'));
globalThis.window = globalThis; globalThis.document = { createElement: () => ({}), head: { append() {} }, addEventListener() {}, querySelector: () => null }; // the page files put their styles in the page
['tb-ui', 'ep-ui'].forEach(f => require('../js/x/' + f + '.js'));
const L = globalThis.CatanLooks, THEMES = globalThis.CatanThemes, U = 40, hex = Object.fromEntries(E.COLORS.map(c => [c.id, c.hex]));
const rnd = a => () => { a = (a + 0x6d2b79f5) | 0; let t = Math.imul(a ^ (a >>> 15), 1 | a); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
function play(x, n) { const R = rnd(1); let st = E.newGame([0, 1, 2, 3].map(i => ({ name: E.COLORS[i].name, kind: 'cpu', level: 'easy' })), { x, first: 0 }, 1); for (let i = 0; i < n && st.phase !== 'over'; i++) { const p = E.actors(st)[0]; st = E.apply(st, p, CG.game.bot({ state: st }, p, R)); } return JSON.parse(JSON.stringify(st)); }
const STATES = {};
for (const s of ['fish', 'rivers', 'caravans', 'attack', 'traders']) STATES['tb ' + s] = play({ tb: { scenario: s } }, 420);
STATES['tb small'] = play({ tb: { scenario: 'none', harbour: true, events: true } }, 300);
{ const g = STATES['tb rivers']; E.X.mods.tb.fn.sites(g).forEach((e, i) => { if (g.eOwner[e] < 0) { g.eOwner[e] = i % 4; g.x.tb.rivers.bridges.push(e); } }); const q = STATES['tb small']; q.x.tb.ev.broken = q.eOwner.map((o, e) => (o >= 0 ? e : -1)).filter(e => e >= 0).slice(0, 2); }
STATES['ep s5'] = play({ ep: { scenario: 's5' } }, 1500);
{ const D = STATES['ep s5'].x.ep; [['settler'], ['fish'], ['crew', 'spice'], [], ['crew', 'crew']].forEach((h, i) => { if (D.ships[i]) D.ships[i].hold = h; }); if (D.pirate.p < 0) { D.pirate.p = 0; D.pirate.h = +Object.keys(D.shoal)[0]; } }

function draw(st) { // all its page file draws: the board's layers and tiles, the seats' lines, the goods
  const k = st.x.on[0], ui = E.X.uis[k], G = E.geo(st), at = q => [q.x * U, q.y * U], c = { g: st, seat: -1, toAct: [], review: false };
  const T = { U, S: {}, pt: v => at(G.V[v]), hexAt: h => at(G.HEXES[h]), hexPts: h => [0, 1, 2, 3, 4, 5].map(i => { const [x, y] = at(G.HEXES[h]), a = Math.PI / 3 * i + Math.PI / 6; return [x + Math.cos(a) * 39.4, y + Math.sin(a) * 39.4]; }), edgeAt: e => G.E[e].v.map(v => at(G.V[v])), colorOf: p => hex[st.players[p].color] || E.COLORS[p].hex, esc: s => String(s), name: p => 'P' + p, resIcon: () => '', costHTML: () => '', pref: () => undefined };
  return [ui.under(c, T), ui.over(c, T), ...Object.values(ui.tiles).map(q => (q.fill || '') + (q.svg ? q.svg(-80, 0, U) + q.svg(80, 0, U) : '')), ui.defs, ...Object.values(ui.goods).map(q => q.icon), ...st.players.map((_, p) => (ui.seat ? ui.seat(c, T, p) || '' : ''))].join('\n');
}
const parts = s => s.match(/<(path|circle|ellipse|rect|line|polygon)\b[^>]*>/g) || [], withLook = (id, f) => { L.set(id); try { return f(); } finally { L.set('classic'); } };
// the same in every look on purpose, as they tell something and are no pieces: dotted lines, a +1 tag and the arrow of a wagon's way, a conquered tile's shade and cross, the ends of a damaged road (in its player's colour)
const SIGNS = [/stroke-dasharray/, /fill="#f5d76e" stroke="#2b190c"/, /fill="#1a0705" fill-opacity="\.5"/, /^<path d="[^"]*m0 -16l-16 16" stroke="#(15110d|e5432f)"/, /^<line[^>]* stroke="#\w{6}" stroke-width="4"\/>$/];
const sign = s => SIGNS.some(r => r.test(s));

test('the moments shown have every piece: fish, bridges, wagons, barbarians and knights, traders, crews, cargo, hideouts, villages, shoals, mist', () => {
  const X = k => STATES['tb ' + k].x.tb, D = STATES['ep s5'].x.ep, sum = a => a.reduce((x, y) => x + y, 0);
  assert.ok(X('rivers').rivers.bridges.length > 3); assert.ok(X('caravans').caravans.wagons.length); assert.ok(sum(X('attack').attack.barb) && X('attack').attack.knights.length); assert.ok(X('small').ev.broken.length);
  assert.ok(D.ships.length > 4); assert.ok(Object.keys(D.lairs).length && Object.keys(D.village).length && Object.values(D.shoal).some(s => s.fish) && D.pirate.p >= 0);
});
for (const k of Object.keys(STATES)) test(`${k}: no Classic piece is left in a drawn theme, and no theme has another's`, () => {
  const old = new Set(parts(draw(STATES[k]))), seen = new Map(); assert.ok(old.size > 8, 'Classic draws something');
  for (const T of THEMES) { const s = withLook(T.id, () => draw(STATES[k])), own = new Set(parts(s)); assert.ok(!/NaN|undefined/.test(s), T.id);
    const left = [...own].filter(q => old.has(q) && !sign(q)); assert.deepStrictEqual(left, [], `${T.name} still draws Classic's`);
    (s.match(/url\(#((?:tb|ep)\w+)/g) || []).forEach(u => assert.ok(s.includes(`id="${u.slice(5)}"`), `${T.name}: ${u}) is drawn`));
    const sig = [...own].filter(q => !sign(q)).join(''); assert.ok(!seen.has(sig), T.name); seen.set(sig, 1); }
});
test('owned pieces show their player\'s colour, in all six colours; a loaded ship shows what it carries', () => {
  for (const T of THEMES) withLook(T.id, () => { for (const c of E.COLORS) { const P = [L.art('crew', 0, 0, 20, c.hex), L.art('hull', c.hex, 40, ['fish']), L.art('hull', c.hex, 40, ['crew']), L.art('bridge', 0, 0, 40, 0, c.hex, 40)]; P.forEach((s, i) => assert.ok(s.includes(c.hex) && !/NaN|undefined/.test(s), `${T.name} ${c.id} ${i}`)); }
    const H = [[], ['fish'], ['spice'], ['crew'], ['settler'], ['crew', 'spice'], ['crew', 'crew']].map(h => L.art('hull', '#d8433b', 40, h)); assert.strictEqual(new Set(H).size, H.length, T.name);
    assert.strictEqual(H[3].split('#d8433b').length, H[0].split('#d8433b').length + 1, T.name + ': the crew on board wears it too'); });
});
test('the picture rules show the theme\'s pieces too', () => {
  const X = require('../js/explain.js'), html = () => ['fish', 'rivers', 'caravans', 'attack', 'traders'].map(s => ['tb', s]).concat([['ep', 's5']]).map(([k, scenario]) => X.html(E, [k], () => ({ scenario }))).join(''), all = html();
  const old = { fish: 'fill="#a9d8ea"', river: '#5fb0d6', wagon: 'fill="#9a6a3c"', barbarian: 'fill="#8e2f23"', knight: 'fill="#c9d3df"', gold: 'fill="#e9bd48"', boot: 'fill="#c98a4b"', marble: 'fill="#eceff3"', sand: 'fill="#ecd08a"', settler: 'stroke="#b3402c"', crew: 'fill="#f2cfa6"', spice: 'fill="#e07b28"', hideout: 'fill="#6b5a50"', boat: 'stroke-width=".055"' };
  for (const k in old) assert.ok(all.includes(old[k]), 'Classic draws its ' + k);
  for (const T of THEMES) { const s = withLook(T.id, html); for (const k in old) assert.ok(!s.includes(old[k]), `${T.name}: Classic's ${k}`); assert.ok(!/NaN|undefined/.test(s), T.id); }
});
test('a tap tells both names', () => {
  for (const T of THEMES) withLook(T.id, () => { for (const w of ['settler', 'crew', 'pirate hideout', 'trade island', 'gold field', 'spice', 'bridge', 'wagon']) assert.match(L.title(w), new RegExp(`^.+ \\(${w}\\)$`), T.name + ' ' + w); });
});
