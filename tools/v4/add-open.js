// Ship step: puts an opening net (net-train.py's <name>-w.js) inside js/expert-net-w.js as W.open. One file for both nets, so
// the page and the worker load nothing new, and tools/expert-versions.js keeps each version's own opening net with it.
//   node tools/v4/add-open.js <opening net -w.js>       then bump netw in js/app.js and speed.html
'use strict';
const fs = require('fs'), path = require('path');
const f = path.join(__dirname, '..', '..', 'js', 'expert-net-w.js'), src = process.argv[2];
if (!src) { console.error('usage: node tools/v4/add-open.js <opening net -w.js>'); process.exit(1); }
const W = require(f), O = require(path.resolve(src)), NET = require('../../js/expert-net.js');
NET.loadW(O); // throws if it isn't a net
const L = fs.readFileSync(f, 'utf8').split('\n'), head = '(function (root) { const W = ';
if (!L[1].startsWith(head)) throw new Error('js/expert-net-w.js: unexpected format');
L[1] = head + JSON.stringify(Object.assign({}, W, { open: { meta: O.meta, t: O.t } })) + ';';
fs.writeFileSync(f, L.join('\n'));
console.log('js/expert-net-w.js now carries', path.basename(src), '-', Math.round(fs.statSync(f).size / 1024), 'KB');
