// "What's new if you know Catan" (js/explain.js): every game with an expansion has an explanation of 4 to 6 pictures, in
// every scenario, and its numbers are the ones a real game is played with. node --test tests/explain.test.js
// How it looks: tests/ui.explain.mjs.
const { test } = require('node:test'), assert = require('node:assert/strict'), fs = require('node:fs'), path = require('node:path');
const E = require('../js/engine.js');
for (const k of ['sea', 'ck', 'tb', 'ep']) require(`../js/x/${k}.js`);
const LIST = require('../js/x/list.js'), X = require('../js/explain.js');

const seats = n => Array.from({ length: n }, (_, i) => ({ kind: 'computer', name: 'P' + i, level: 'medium' }));
const game = (x, n = 4) => E.newGame(seats(n), { x }, 7);
const page = (keys, opts = {}) => X.page(E, keys, k => opts[k] || {});
const words = p => p.title + '. ' + p.text.replace(/<[^>]+>/g, ' ').replace(/&amp;/g, '&') + (p.more || '');
const all = P => P.groups.map(g => [g.lead || '', ...g.pics.map(words), ...(g.more || []).map(t => t.replace(/<[^>]+>/g, ' '))].join('\n')).join('\n');
const pic = (P, id) => { const q = [].concat(...P.groups.map(g => g.pics)).find(p => p.id === id); assert.ok(q, 'no picture ' + id); return q; };
const SEA = Object.keys(E.X.mods.sea.tools.SC), TB = E.X.mods.tb.data.SCENARIOS, EP = Object.keys(E.X.mods.ep.api.SCEN);
const MODES = [['ck', {}], ...SEA.map(s => ['sea', { sea: { scenario: s } }]), ...TB.map(s => ['tb', { tb: { scenario: s } }]), ...EP.map(s => ['ep', { ep: { scenario: s } }]),
  ...E.X.mods.sea.tools.scenariosWith({ ck: 1 }).map(s => ['sea+ck', { sea: { scenario: s }, ck: {} }])];

test('every mode: one sentence, then 4 to 6 pictures, each with a short line', () => {
  assert.equal(MODES.length, 1 + 9 + 6 + 5 + 5);
  for (const [key, opts] of MODES) {
    const P = page(key.split('+'), opts), at = key + ' ' + JSON.stringify(opts);
    assert.ok(/^[^.]+\.$/.test(P.lead) && P.lead.length < 150, at + ': ' + P.lead);
    assert.ok(P.groups[P.start], at + ': which part is open first');
    for (const g of P.groups) {
      assert.ok(g.pics.length >= 4 && g.pics.length <= 6, `${at} ${g.id}: ${g.pics.length} pictures`);
      for (const p of g.pics) {
        assert.ok(/^<svg[^>]+viewBox/.test(p.svg) && p.svg.length > 200 && !/undefined|NaN/.test(p.svg), `${at} ${p.id}: picture`);
        assert.ok(p.title && words(p).length <= 215 && !/undefined|NaN|\[object/.test(words(p)), `${at} ${p.id}: ${words(p).length} ${words(p)}`);
      }
      assert.ok(g.pics.some(p => p.id === 'win'), at + ' ' + g.id + ': how you win');
    }
    assert.ok(!/undefined|NaN/.test(X.html(E, key.split('+'), k => opts[k] || {})));
  }
});

test('the part of the picked scenario is open first', () => {
  for (const s of TB) assert.equal((P => P.groups[P.start].id)(page(['tb'], { tb: { scenario: s } })), s);
  assert.equal(page(['ep'], { ep: { scenario: 's1' } }).start, 0); assert.equal(page(['sea', 'ck']).start, 0);
});

test('points to win are those of a real game', () => {
  const says = (P, id, n) => { const g = P.groups.find(q => q.id === id), t = words(g.pics.find(p => p.id === 'win')); assert.ok(new RegExp(`\\bFirst to ${n} points\\b`).test(t), `${id}: ${n} in "${t}"`); };
  says(page(['ck']), 'ck', +/vp: \(\) => (\d+)/.exec(fs.readFileSync(path.join(__dirname, '../js/x/ck-ui.js'), 'utf8'))[1]); // alone, the page sets it
  for (const s of SEA) says(page(['sea'], { sea: { scenario: s } }), 'sea', game({ sea: { scenario: s } }).rules.vp);
  // these two get their goal from the page (xVp in js/app.js), which asks the same function; so the numbers of the spec here
  const G = { none: 10, fish: 10, rivers: 10, caravans: 12, attack: 12, traders: 13 }, Q = { s1: 8, s2: 12, s3: 15, s4: 15, s5: 17 };
  for (const s of TB) { says(page(['tb'], { tb: { scenario: s } }), s, G[s]); says(page(['tb'], { tb: { scenario: s, harbour: true } }), s, G[s] + 1); assert.equal(E.X.mods.tb.goal({ scenario: s, harbour: true }), G[s] + 1); }
  for (const s of EP) { says(page(['ep'], { ep: { scenario: s } }), 'basics', Q[s]); says(page(['ep'], { ep: { scenario: s } }), 'missions', E.X.mods.ep.api.SCEN[s].goal); }
  for (const s of E.X.mods.sea.tools.scenariosWith({ ck: 1 })) for (const id of ['mix', 'sea', 'ck']) says(page(['sea', 'ck'], { sea: { scenario: s } }), id, game({ sea: { scenario: s }, ck: {} }).rules.vp);
});

test('costs are those of a real game', () => {
  const g = { sea: game({ sea: {} }), ck: game({ ck: {} }), tb: game({ tb: { scenario: 'rivers' } }), ep: game({ ep: {} }) };
  const same = (keys, id, k, what) => assert.deepEqual(pic(page(keys, { tb: { scenario: 'rivers' } }), id).cost[0], E.costOf(g[k], 0, what), id);
  same(['sea'], 'ship', 'sea', 'sea.ship'); same(['tb'], 'bridge', 'tb', 'tb.bridge');
  same(['ep'], 'port', 'ep', 'ep.port'); same(['ep'], 'ship', 'ep', 'ep.ship'); same(['ep'], 'settler', 'ep', 'ep.settler'); same(['ep'], 'lair', 'ep', 'ep.crew');
  const kn = pic(page(['ck']), 'knight').cost; assert.deepEqual(kn, ['recruit', 'activate', 'promote'].map(w => E.costOf(g.ck, 0, 'ck.' + w)));
  // and the words name what the icons show
  assert.equal(X.costText([1, 0, 1, 0, 0]), '1 wood, 1 sheep'); assert.equal(X.costText([0, 0, 0, 2, 2]), '2 wheat, 2 ore');
});

test('Seafarers: gold, pirate, longest road and new islands as the map has them', () => {
  const { SC } = E.X.mods.sea.tools;
  for (const s of SEA) {
    const P = page(['sea'], { sea: { scenario: s } }), ids = P.groups[0].pics.map(p => p.id), t = all(P);
    assert.equal(ids.includes('pirate'), !SC[s].noPirate, s);
    assert.equal(/no longest road/i.test(t), !!SC[s].noRoute, s);
    if (['shores', 'four', 'desert', 'world'].includes(s)) assert.ok(new RegExp(`${SC[s].each} extra point`).test(words(pic(P, 'map'))), s);
  }
});

test('Cities & Knights: steps, improvements, cards', () => {
  const K = E.X.mods.ck.tools, P = page(['ck']), t = all(P), g = game({ ck: {} });
  assert.ok(new RegExp(`${K.STEPS} steps`).test(t)); assert.ok(new RegExp(`at most ${K.KEEP} `).test(t));
  assert.ok(new RegExp(`${E.left(g, 0, 'ck.wall')} walls`).test(t));
});

test('Traders & Barbarians: what fish buy, the wagon, the bridges, the cards', () => {
  const D = E.X.mods.tb.data, fish = pic(page(['tb'], { tb: { scenario: 'fish' } }), 'buy'), t = words(fish);
  assert.deepEqual([...fish.svg.matchAll(/data-n="(\d+)"/g)].map(m => +m[1]), Object.values(D.FISH_COST)); assert.ok(t);
  const T = page(['tb'], { tb: { scenario: 'traders' } }), w = words(pic(T, 'wagon')), up = pic(T, 'upgrade');
  assert.ok(new RegExp(`${D.TRACK.mp[1]} moves`).test(w)); assert.deepEqual(up.cost[0], D.TRACK.cost[2]);
  assert.ok(new RegExp(`${E.left(game({ tb: { scenario: 'rivers' } }), 0, 'tb.bridge')} bridges`).test(words(pic(T, 'bridge'))));
  assert.ok(new RegExp(`${D.EVENTS.length} cards`).test(words(pic(T, 'events'))));
  const goods = words(pic(T, 'load')).toLowerCase(); for (const k of [].concat(...Object.values(D.WANTS))) assert.ok(goods.includes(k), k);
});

test('Explorers & Pirates: the points of a mission row', () => {
  const A = E.X.mods.ep.api, t = words(pic(page(['ep']), 'row')); assert.ok(new RegExp(`${Math.max(...A.TRACK.lair)} points`).test(t), t);
});

test('the names are the official ones, and the words are the app\'s', () => {
  for (const [key, opts] of MODES) {
    const t = all(page(key.split('+'), opts)) + X.html(E, key.split('+'), k => opts[k] || {}).replace(/<[^>]+>/g, '\n');
    assert.ok(!/Cities and Knights|\bVariants\b|\bExplorers\b(?! &)|\bIslands\b|settlement|lumber|\bwool\b|\bgrain\b|raider/i.test(t.replace(/islands/g, '')), key + ': ' + (t.match(/.{0,20}(Cities and Knights|\bVariants\b|settlement|lumber|\bwool\b|\bgrain\b|raider).{0,20}/i) || [''])[0]);
  }
  const P = page(['sea', 'ck']); assert.deepEqual(P.groups.slice(1).map(g => g.name), [LIST.sea.name, LIST.ck.name]);
});

test('the page uses it: rulesSheet shows it with the full rules under it, the base game keeps its text', () => {
  const app = fs.readFileSync(path.join(__dirname, '../js/app.js'), 'utf8'), at = app.indexOf('function rulesSheet'), fn = app.slice(at, app.indexOf('\n}', at));
  assert.ok(/CatanExplain/.test(fn) && /Full rules/.test(fn) && /'rules', keys/.test(fn) && /rulesExtra\(\)/.test(fn));
  const html = fs.readFileSync(path.join(__dirname, '../index.html'), 'utf8'); assert.ok(/js\/explain\.js\?v=/.test(html) && /css\/explain\.css\?v=/.test(html));
});
