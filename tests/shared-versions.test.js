// Every page asks for the same ?v= of a file they share. A page that asks for an older number may run a stale copy
// from the browser's cache (2026-12-31: tracker.html asked for js/x/ck.js?v=7 while Online play asked for ?v=8).
const test = require('node:test'), assert = require('node:assert');
const fs = require('fs'), path = require('path');
const root = path.join(__dirname, '..'), read = f => fs.readFileSync(path.join(root, f), 'utf8');
const LIST = require('../js/x/list.js');
const X = LIST.LIST || LIST;

const asked = {}; // file -> { version -> [who asks] }
const add = (file, v, who) => { const f = asked[file] = asked[file] || {}; (f[v] = f[v] || []).push(who); };
const PAGES = fs.readdirSync(root).filter(f => f.endsWith('.html'));
PAGES.forEach(p => { for (const m of read(p).replace(/<!--[\s\S]*?-->/g, '').matchAll(/(?:src|href)="((?:js|css)\/[^"?]+)(?:\?v=([^"]+))?"/g)) add(m[1], m[2] || 'none', p); });
// what the scripts load themselves
const scripts = fs.readdirSync(path.join(root, 'js')).filter(f => f.endsWith('.js'));
scripts.forEach(f => { for (const m of read('js/' + f).matchAll(/['"`](?:\.\/|js\/)([\w/-]+\.js)\?v=([\w.]+)['"`]/g)) add('js/' + m[1], m[2], 'js/' + f); });
// the expansions' files: js/app.js loads them with the number in js/x/list.js
fs.readdirSync(path.join(root, 'js/x')).forEach(f => { const k = f.replace(/(-\w+)?\.js$/, ''); if (X[k] && X[k].v) add('js/x/' + f, String(X[k].v), 'js/x/list.js'); });

test('the pages and lists are read', () => {
  assert.ok(PAGES.includes('index.html') && PAGES.includes('tracker.html'));
  for (const f of ['js/engine.js', 'js/board-art.js', 'js/x/ck.js', 'js/x/ck-ui.js', 'css/style.css']) assert.ok(Object.values(asked[f] || {}).flat().length >= 2, `${f} is asked for by two places`);
  assert.ok(Object.values(asked['js/x/ck.js']).flat().includes('js/x/list.js'));
});
test('a shared file has one version number everywhere', () => {
  const bad = Object.entries(asked).filter(([, v]) => Object.keys(v).length > 1).map(([f, v]) => `${f}: ` + Object.entries(v).map(([n, who]) => `v=${n} (${who.join(', ')})`).join(' / '));
  assert.deepStrictEqual(bad, []);
});
