// Writes mixed.json (A4: about today's questions) and light.json (A3: at most those of 8 worlds). node tools/own/sets/make.js
'use strict';
const fs = require('fs'), path = require('path'), T = { top: 4, min: 0.02, sure: 0.9, worlds: 16, rounds: 2, c: 0.01, halve: true }, W = { top: 10, min: 0.01, sure: 0.95 };
const TOWNS = ['town1', 'town2', 'openroad1', 'openroad2'], K = [...TOWNS, 'build'], R = z => ({ from: 4, step: 2, z, sd: 0.1 });
// small = every other kind, big = openings and building, B2 = other numbers for building alone
const mix = (small, big, build) => ({ ...T, ...small, by: Object.fromEntries(K.map(k => [k, { ...W, rounds: 2, c: small.c, ...big, ...(k === 'build' ? build : {}) }])) });
const write = (f, o) => { fs.writeFileSync(path.join(__dirname, f), '{\n' + Object.entries(o).map(([k, v]) => '  ' + JSON.stringify(k) + ': ' + JSON.stringify(v)).join(',\n') + '\n}\n'); };
const m = { today: T }, l = { '8 worlds': { ...T, worlds: 8 } };
for (const c of [0.005, 0.003]) {
  m[`16, c ${c}`] = { ...T, c };
  m[`A: big 32, rest 16 at 1 turn, c ${c}`] = mix({ c, rounds: 1 }, { worlds: 32 });
  m[`B: big 32, rest 12, c ${c}`] = mix({ c, worlds: 12 }, { worlds: 32 });
  m[`C: big 32, rest 8, c ${c}`] = mix({ c, worlds: 8 }, { worlds: 32 });
  m[`D: big 32, rest 16 at 1 turn and wide, c ${c}`] = mix({ c, rounds: 1, ...W }, { worlds: 32 });
  m[`E: big 32, rest 12 wide, c ${c}`] = mix({ c, worlds: 12, ...W }, { worlds: 32 });
  m[`E2: big 32, rest 8 wide, c ${c}`] = mix({ c, worlds: 8, ...W }, { worlds: 32 });
  m[`F: choosy 1.5, big to 32, rest to 16, c ${c}`] = mix({ c, race: R(1.5) }, { worlds: 32, race: R(1.5) });
  m[`G: choosy 1, all to 32, c ${c}`] = mix({ c, worlds: 32, race: R(1) }, { worlds: 32, race: R(1) });
  m[`H: choosy 1, big to 32, rest to 16 wide, c ${c}`] = mix({ c, race: R(1), ...W }, { worlds: 32, race: R(1) });
  l[`8, c ${c}`] = { ...T, worlds: 8, c };
  l[`big 16, rest 8 at 1 turn, c ${c}`] = mix({ c, worlds: 8, rounds: 1 }, { worlds: 16 });
  l[`openings 32, building 16, rest 8 at 1 turn, c ${c}`] = mix({ c, worlds: 8, rounds: 1 }, { worlds: 32 }, { worlds: 16 });
  l[`openings 32, building 16, rest 4, c ${c}`] = mix({ c, worlds: 4 }, { worlds: 32 }, { worlds: 16 });
  l[`openings 16, building 8, rest 4, c ${c}`] = mix({ c, worlds: 4 }, { worlds: 16 }, { worlds: 8 });
  l[`openings 32, building 16, rest 4 at 1 turn, c ${c}`] = mix({ c, worlds: 4, rounds: 1 }, { worlds: 32 }, { worlds: 16 });
  l[`openings 16, building 8, no others, c ${c}`] = { ...mix({ c }, { worlds: 16 }, { worlds: 8 }), worlds: 0 };
  l[`choosy 1, openings to 32, building to 16, rest to 8, c ${c}`] = mix({ c, worlds: 8, race: R(1) }, { worlds: 32, race: R(1) }, { worlds: 16 });
}
write('mixed.json', m); write('light.json', l);
