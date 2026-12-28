// Check 1 of docs/outside-match-plan.md: did the bridge give the same winner as tests/arena.js in every game?
//   node tools/match/same.js <arena-report.json> <match-report.json> <run name>
'use strict';
const fs = require('fs'), read = f => JSON.parse(fs.readFileSync(f, 'utf8'));
const line = who => { const a = []; for (const k in who) [...who[k]].forEach((c, i) => { a[+k + i] = c; }); return a; };
const A = line(read(process.argv[2]).raw.who), run = read(process.argv[3]).find(x => x.report.name === process.argv[4]), B = line(run.raw.who);
let same = 0; const diff = [], n = B.length;
for (let g = 0; g < n; g++) if (B[g] !== undefined) { if (A[g] === B[g]) same++; else diff.push(`${g}:${A[g]}/${B[g]}`); }
console.log(`${same} of ${n} games have the same winner; first differences ${diff.slice(0, 12).join(' ') || 'none'}`);
const w = L => L.slice(0, n).filter(c => c === '0').length;
console.log(`entry 0 wins these games: arena ${w(A)}, bridge ${w(B)}`);
process.exit(diff.length || !n ? 1 : 0);
