// A TEST, not on the site: puts the Node test's own files, unchanged, into one script for an empty browser page and its Web Workers
// (docs/expansions/tb-look-log.md, step 10). No page of the site is touched or loaded.
//   bundle() -> text; on a page it gives window.TBTEST (tb-look-page-game.cjs), in a worker with self.TBWORKER = true it plays made-up tables on
'use strict';
const fs = require('fs'), path = require('path'), ROOT = path.join(__dirname, '../..');
const START = ['tools/x/tb-look-page-game.cjs', 'js/x/tb.js', 'js/x/tb-ai.js'];

function files() { // everything that is asked for by a fixed name, from START on; what only a tool on disk would load is left out
  const all = new Map(), todo = START.slice();
  while (todo.length) {
    const f = todo.pop(); if (all.has(f) || !fs.existsSync(path.join(ROOT, f)) || !/\.c?js$/.test(f)) continue; const src = fs.readFileSync(path.join(ROOT, f), 'utf8'); all.set(f, src);
    for (const m of src.matchAll(/require\('(\.[^']+)'\)/g)) todo.push(path.posix.join(path.posix.dirname(f), m[1]));
    for (const m of src.matchAll(/path\.join\(ROOT, '([^']+)'\)/g)) todo.push(m[1]);
  }
  return all;
}
// a small require(): one store of loaded files that can be emptied (tb-look.cjs loads tb-ai.js several times), paths with /
function boot(SRC, start) {
  const norm = p => { const o = []; for (const x of p.split('/')) { if (x === '..') o.pop(); else if (x && x !== '.') o.push(x); } return o.join('/'); }, join = (...a) => norm(a.join('/')), dirname = p => p.slice(0, Math.max(0, p.lastIndexOf('/'))), cache = {};
  const given = { path: { join, dirname, resolve: (...a) => norm(a.join('/')), posix: { join, dirname } }, fs: {}, 'node:assert': () => { throw new Error('no assert here'); } };
  const process = { env: {}, argv: [], hrtime: { bigint: () => BigInt(Math.round(performance.now() * 1e6)) } };
  const from = dir => {
    const at = p => (p[0] === '.' ? join(dir, p) : norm(p));
    const req = p => { if (p in given) return given[p]; const f = at(p); if (cache[f]) return cache[f].exports; if (!(f in SRC)) throw new Error('not in the bundle: ' + f); const m = cache[f] = { exports: {} }; SRC[f](m, m.exports, from(dirname(f)), dirname(f), process); return m.exports; };
    req.resolve = at; req.cache = cache; return req;
  };
  return from('')(start);
}
function bundle() {
  const src = [...files()].map(([f, s]) => `${JSON.stringify(f)}: function (module, exports, require, __dirname, process) {\n${s}\n}`).join(',\n');
  return `(function () {\nconst SRC = {\n${src}\n};\n${boot}\nconst T = boot(SRC, '${START[0]}');\nif (self.TBWORKER) T.worker(self); else self.TBTEST = T;\n})();\n`;
}
module.exports = { bundle, files };
