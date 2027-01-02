// The net, player and look-ahead of js/own for tables of 5 and 6 (docs/big-seats-plan.md), without touching the files the 4-player page uses:
// each file is loaded a second time, with js/own/big-encode.js in place of own-encode.js and room for 128 tokens in place of 100.
//   const B = require('./big-load.js');   B.N  B.Net  B.Player  B.Deep   as own-encode, own-net, own-player, own-deep
// For node only. A page that seats this network needs the same two changes as settings in the files themselves (plan, step 5).
'use strict';
const fs = require('fs'), path = require('path'), Module = require('module'), OWN = path.join(__dirname, '../../js/own'), TOKENS = 128;
const N = require('../../js/own/big-encode.js'), made = { './own-encode.js': N };
function again(name, change) {
  const file = path.join(OWN, name), m = new Module(file, null), req = Module.createRequire(file); let src = fs.readFileSync(file, 'utf8'); m.filename = file;
  for (const [a, b] of change || []) { if (src.split(a).length !== 2) throw new Error(`big-load: "${a}" must be in ${name} exactly once`); src = src.replace(a, b); }
  m.paths = Module._nodeModulePaths(OWN); new Function('module', 'exports', 'require', '__filename', '__dirname', src)(m, m.exports, q => made[q] || req(q), file, OWN);
  return (made['./' + name] = m.exports);
}
const Net = again('own-net.js', [['MAXT = 100', 'MAXT = ' + TOKENS]]), Player = again('own-player.js'), Deep = again('own-deep.js');
const buffer = file => { const b = fs.readFileSync(path.resolve(file)); return b.buffer.slice(b.byteOffset, b.byteOffset + b.length); };
module.exports = { N, Net, Player, Deep, buffer, TOKENS };
