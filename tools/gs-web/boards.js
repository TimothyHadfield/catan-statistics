// Win rate of the first table entry with the four seat turns of a board taken together (they share board and dice, so they are
// not independent), and two runs on the same boards compared.   node tools/gs-web/boards.js <dir of parts> <run> [<other run>]
'use strict';
const fs = require('fs'), path = require('path');
const [dir, ...runs] = process.argv.slice(2), files = fs.readdirSync(dir, { recursive: true }).map(String).filter(f => /^part-.*\.json$/.test(path.basename(f))).map(f => JSON.parse(fs.readFileSync(path.join(dir, f), 'utf8')));
const boards = name => { const b = {}; for (const x of files) if (x.o.name === name) for (const from in x.raw.who) for (let i = 0; i + 4 <= x.raw.who[from].length; i += 4) { const w = x.raw.who[from].slice(i, i + 4); if (!w.includes('x')) b[+from + i] = [...w].filter(c => c === '0').length; } return b; };
const stat = (name, l) => { const m = l.reduce((a, b) => a + b, 0) / l.length, sd = Math.sqrt(l.reduce((a, b) => a + (b - m) ** 2, 0) / (l.length - 1) / l.length); console.log(`${name}: ${l.length} boards, ${(25 * m).toFixed(2)}% (95% ${(25 * (m - 1.96 * sd)).toFixed(2)} to ${(25 * (m + 1.96 * sd)).toFixed(2)})`); };
const all = runs.map(boards); runs.forEach((r, i) => { const l = Object.values(all[i]); stat(r, l); console.log('  boards by wins 0..4: ' + [0, 1, 2, 3, 4].map(k => l.filter(x => x === k).length).join(' ')); });
if (all[1]) stat(`${runs[1]} minus ${runs[0]}`, Object.keys(all[0]).filter(k => k in all[1]).map(k => all[1][k] - all[0][k]));
