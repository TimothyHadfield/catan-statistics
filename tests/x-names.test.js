// The expansions carry their official names (Tim 2026-12-30: "we should make the expansion names their official names"),
// and game records saved under the first names still work. node --test tests/x-names.test.js
const { test } = require('node:test'), assert = require('node:assert/strict'), fs = require('node:fs'), path = require('node:path');
const LIST = require('../js/x/list.js'), L = require('../js/gamelog.js');
const read = f => fs.readFileSync(path.join(__dirname, '..', f), 'utf8');

test('the four names, on the same ids as before', () => {
  assert.deepEqual(Object.entries(LIST).map(([k, x]) => [k, x.name]), [['sea', 'Seafarers'], ['ck', 'Cities & Knights'], ['tb', 'Traders & Barbarians'], ['ep', 'Explorers & Pirates']]);
});

test('no page or rules file still says a first name (comments aside)', () => {
  const files = ['index.html', 'tracker.html', 'js/app.js', 'js/tracker-ck.js', ...fs.readdirSync(path.join(__dirname, '../js/x')).map(f => 'js/x/' + f)];
  for (const f of files) {
    const code = read(f).replace(/<!--[\s\S]*?-->/g, '').replace(/\/\*[\s\S]*?\*\//g, '').replace(/(^|\s)\/\/.*$/gm, '$1');
    assert.ok(!/Cities and Knights/i.test(code), f + ': Cities and Knights');
    const old = (code.match(/['">`](Islands|Variants|Explorers)\b(?! & Pirates).{0,40}/g) || []).filter(q => !/^'Islands', X\.each/.test(q)); // the points for new islands
    assert.deepEqual(old, [], f);
  }
});

test('saved records: old names show as the new ones, everything else stays as it is', () => {
  const show = v => L.shownRules(v, LIST);
  assert.equal(show('Islands'), 'Seafarers');
  assert.equal(show('Islands + Cities and Knights, To 14, Balanced'), 'Seafarers + Cities & Knights, To 14, Balanced');
  assert.equal(show('Variants, Friendly robber'), 'Traders & Barbarians, Friendly robber');
  assert.equal(show('Explorers, To 17'), 'Explorers & Pirates, To 17');
  for (const v of ['Standard', 'To 12, Beginner board', 'Computer', 'Seafarers', 'Islands of fire', 'Towns: 3', '']) assert.equal(show(v), v);
  for (const k of Object.keys(LIST)) assert.equal(show(L.STORED[k]), LIST[k].name);
});
