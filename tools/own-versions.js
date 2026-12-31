// Moves of our own network's versions (js/own/own-expert.js), recorded from the code they shipped with, so a later version can't
// change an older one that a benchmark series is still played against. tests/own-expert.test.js plays them again.
//   node tools/own-versions.js v5.0 [games=3]      adds that version to tests/own-versions-fixture.json; run it when the version ships
'use strict';
const fs = require('fs'), path = require('path');
const E = require('../js/engine.js'), AD = require('../js/adapter.js'), N = require('../js/own/own-encode.js'), Own = require('../js/own/own-expert.js');
const FILE = path.join(__dirname, '..', 'tests', 'own-versions-fixture.json'), SEED = 9100;
const newGame = g => E.newGame([0, 1, 2, 3].map(i => ({ name: 'P' + i, kind: 'cpu', level: 'expert' })), {}, SEED + g);

/** One game of four of that version. each(st, seat, move, notes before the choice) sees every move before it is made. */
function play(ai, ver, g, each) {
  let st = newGame(g); const notes = [0, 1, 2, 3].map(() => N.freshNotes(4)), moves = [];
  while (st.phase !== 'over') {
    const p = E.actors(st)[0], was = each && JSON.stringify(notes[p]), a = JSON.parse(JSON.stringify(ai.choose(AD.seatView(st, p), p, notes[p], ver).a));
    if (each) each(st, p, a, JSON.parse(was)); moves.push([p, a]); st = E.apply(st, p, a); for (let q = 0; q < 4; q++) N.follow(st, q, notes[q]);
  }
  return moves;
}
module.exports = { play, newGame, FILE };
if (require.main === module) {
  const ver = process.argv[2], games = +process.argv[3] || 3, was = fs.existsSync(FILE) ? JSON.parse(fs.readFileSync(FILE, 'utf8')) : {};
  if (!/^v\d+(\.\d+)*$/.test(ver || '')) throw new Error('which version? e.g. v5.0');
  if (!(Own.VERSIONS ? Own.VERSIONS.includes(ver) : ver === Own.VERSION)) throw new Error('js/own/own-expert.js does not play ' + ver);
  if (was[ver]) throw new Error(ver + ' is recorded already: a shipped version must not change');
  const ai = Own.player(require('../js/nets/expert-net-w-' + Own.weights(ver) + '.js')); was[ver] = Array.from({ length: games }, (_, g) => play(ai, ver, g));
  fs.writeFileSync(FILE, '{\n' + Object.keys(was).map(v => JSON.stringify(v) + ': [\n' + was[v].map(m => JSON.stringify(m)).join(',\n') + '\n]').join(',\n') + '\n}\n');
  console.log(ver, was[ver].map(m => m.length + ' moves').join(', '));
}
