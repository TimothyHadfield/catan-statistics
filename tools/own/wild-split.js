// Games at wild tables, split by what was wild about them: node tools/own/wild-split.js part-a.json [part-b.json ...]   (files of games.js --wild)
// Wins of the lone seat in %, with half the width of the 95% interval (boards, not games, count as draws).
'use strict';
const fs = require('fs'), { wild } = require('./wild.js');
const RULES = { goal: w => (w.vp < 8 ? '5-7' : w.vp < 10 ? '8-9' : w.vp === 10 ? '10' : w.vp < 14 ? '11-13' : '14-15'), harbours: w => w.tags.ports, land: w => w.tags.land, numbers: w => w.tags.numbers, trade: w => (w.trade === 'standard' ? 'offers ' + w.limit : w.trade), robber: w => (w.friendly ? 'friendly' : 'usual') };
const files = process.argv.slice(2).map(f => JSON.parse(fs.readFileSync(f, 'utf8'))), by = {};
files.forEach((x, k) => { const P = x.n || 4, B = {}; for (const r of x.rows) { const b = Math.floor(r[0] / P); (B[b] = B[b] || [0, 0]); B[b][0] += r[1]; B[b][1]++; }
  for (const b in B) { const seed = (x.seed * 100003 + +b) >>> 0, w = wild(seed, { n: P, gs: x.wild !== 'any', held: x.wild === 'held' }); for (const q in RULES) { const key = q + '|' + RULES[q](w); by[key] = by[key] || files.map(() => []); by[key][k].push(B[b]); } } });
const cell = l => { const n = l.reduce((a, b) => a + b[1], 0), m = l.reduce((a, b) => a + b[0], 0) / n, se = Math.sqrt(l.reduce((a, [w, c]) => a + (w - m * c) ** 2, 0)) / n; return n ? `${(100 * m).toFixed(1)} +-${(196 * se).toFixed(1)} (${n})` : ''; };
console.log('| setting | | ' + files.map(x => `${x.id}`).join(' | ') + ' |\n|---|---|' + files.map(() => '---|').join('')); for (const k of Object.keys(by).sort()) console.log(`| ${k.replace('|', ' | ')} | ${by[k].map(cell).join(' | ')} |`);
