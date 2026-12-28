// The browser version of Good Settler as a table entry for tools/match/match.js and tests/arena.js:
//   tools/gs-web/player.js:expert:int8      knobs: int8 | f32, then /js for the plain-JavaScript kernel
//   tools/gs-web/player.js:expert:int8/s40far/c15      with search (js/gs/gs-search.js): 40 net calls a decision, played to the
//                                           next player's roll (near = judged right after the move), 1.5 points per e-fold less likely
// The weights come from $GSWEB_DIR/gs-int8.bin or gs-f32.bin (made on the runner by convert.py, never in the repo).
'use strict';
const fs = require('fs'), path = require('path');
const Net = require('../../js/gs/gs-net.js'), Player = require('../../js/gs/gs-player.js'), Search = require('../../js/gs/gs-search.js');
const loaded = {};
function options(knobs) {
  const o = { kind: 'int8', simd: true, search: null };
  for (const k of (knobs || 'int8').split('/')) {
    let m;
    if (/^(int8|f32|row|b\d+(in)?)$/.test(k)) o.kind = k; // the last two: formats tried by convert.py --try
    else if (k === 'js') o.simd = false;
    else if ((m = /^s(\d+)(far|near)$/.exec(k))) o.search = Object.assign(o.search || {}, { calls: +m[1], far: m[2] === 'far' });
    else if ((m = /^c(\d+)$/.exec(k))) o.search = Object.assign(o.search || {}, { prior: +m[1] / 1000 });
    else throw new Error('unknown knob ' + k);
  }
  return o;
}
function net(knobs) {
  const { kind, simd } = options(knobs), key = kind + simd;
  if (!loaded[key]) {
    const b = fs.readFileSync(path.join(process.env.GSWEB_DIR || '', `gs-${kind}.bin`));
    loaded[key] = Net.load(b.buffer.slice(b.byteOffset, b.byteOffset + b.length), { simd });
  }
  return loaded[key];
}
function withKnobs(k) {
  const s = options(k).search, p = s ? Search.make(net(k), s) : Player.make(net(k));
  if (s) process.on('exit', () => console.error('search ' + k + ' ' + JSON.stringify(p.stats)));
  return Object.assign(p, { tag: () => 'good-settler-web/' + (k || 'int8') });
}
module.exports = { net, options, withKnobs };
