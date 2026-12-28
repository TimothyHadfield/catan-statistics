// The browser version of Good Settler as a table entry for tools/match/match.js and tests/arena.js:
//   tools/gs-web/player.js:expert:int8      knobs: int8 | f32, then /js for the plain-JavaScript kernel
// The weights come from $GSWEB_DIR/gs-int8.bin or gs-f32.bin (made on the runner by convert.py, never in the repo).
'use strict';
const fs = require('fs'), path = require('path');
const Net = require('../../js/gs/gs-net.js'), Player = require('../../js/gs/gs-player.js');
const loaded = {};
function net(knobs) {
  const [kind, kernel] = (knobs || 'int8').split('/');
  if (!/^(int8|f32|row|b\d+(in)?)$/.test(kind)) // the last two: formats tried by convert.py --try
 throw new Error('unknown weights ' + kind);
  if (!loaded[knobs]) {
    const b = fs.readFileSync(path.join(process.env.GSWEB_DIR || '', `gs-${kind}.bin`));
    loaded[knobs] = Net.load(b.buffer.slice(b.byteOffset, b.byteOffset + b.length), { simd: kernel !== 'js' });
  }
  return loaded[knobs];
}
module.exports = { net, withKnobs: k => { const p = Player.make(net(k || 'int8')); return Object.assign(p, { tag: () => 'good-settler-web/' + (k || 'int8') }); } };
