// Ship step 1 for a weights-only Expert version: bumps VERSION, cache versions, the frozen-test tag and KEPT.
//   node tools/phase3/ship.js <old> <new> <netRun>        e.g.  node tools/phase3/ship.js 3.14 3.15 i17
// Run from the repo root AFTER copying the net into js/expert-net-w.js and its check into tests/expert-net-check.json;
// then run `node tools/expert-versions.js` (writes js/nets/expert-net-w-v<new>.js + records its moves).
// Fails loudly if any expected text is missing (nothing is half-written: every file is checked first).
const fs = require('fs');
const [oldV, newV, run] = process.argv.slice(2);
if (!oldV || !newV || !run) throw new Error('usage: ship.js <old> <new> <netRun>');
const read = f => fs.readFileSync(f, 'utf8');
const num = (t, re) => { const m = t.match(re); if (!m) throw new Error('not found: ' + re); return +m[1]; };
const app = read('js/app.js');
const netw = num(app, /netw=(\d+)&/), exp = num(app, /&expert=(\d+)'/), bench = num(read('index.html'), /js\/bench\.js\?v=(\d+)/), appv = num(read('index.html'), /js\/app\.js\?v=(\d+)/);
const edits = [
  ['js/app.js', `netw=${netw}&expert=${exp}`, `netw=${netw + 1}&expert=${exp + 1}`],
  ['js/expert-worker.js', `netw=${netw}&expert=${exp}`, `netw=${netw + 1}&expert=${exp + 1}`],
  ['speed.html', `netw=${netw}&expert=${exp}`, `netw=${netw + 1}&expert=${exp + 1}`],
  ['speed.html', `js/expert.js?v=${exp}`, `js/expert.js?v=${exp + 1}`],
  ['index.html', `js/expert.js?v=${exp}`, `js/expert.js?v=${exp + 1}`],
  ['index.html', `js/bench.js?v=${bench}`, `js/bench.js?v=${bench + 1}`],
  ['index.html', `js/app.js?v=${appv}`, `js/app.js?v=${appv + 1}`],
  ['js/expert.js', `  const VERSION = 'v${oldV}';`, `  // v${newV} = v${oldV}'s code with the net retrained after another league round (net run ${run}, 32 epochs, variant q2)\n  const VERSION = 'v${newV}';`],
  ['tests/expert-frozen.test.js', `'expert@v${oldV}/b32/s0/neutral'`, `'expert@v${newV}/b32/s0/neutral'`],
  ['js/bench.js', `'v${oldV}': [] };`, `'v${oldV}': [], 'v${newV}': [] };`],
];
const files = {};
for (const [f, a] of edits) { files[f] = files[f] || read(f); if (!files[f].includes(a)) throw new Error(f + ': missing ' + a); }
for (const [f, a, b] of edits) files[f] = files[f].split(a).join(b);
for (const f in files) fs.writeFileSync(f, files[f]);
console.log(`v${oldV} -> v${newV}: netw ${netw + 1}, expert ${exp + 1}, bench ${bench + 1}, app ${appv + 1}`);
