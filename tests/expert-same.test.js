// 3-4 player play is move for move v4.2's: whole games with today's js/ and v4.2's weights against what the frozen v4.2 code
// (commit 3f86663) did, recorded in tests/expert-v42-games.json: every move, the end state, the search's own values, and a hash
// over EVERY net input and output while thinking (exact bits). The net code got its sizes from the board after that
// (docs/big-net-plan.md) and this keeps the base board as it was. A new version that plays differently ON PURPOSE: freeze its js/ and
// record again:  node tools/speed-check.js record tests/expert-v42-games.json --js <its js folder> --set test
'use strict';
const test = require('node:test');
const assert = require('node:assert');
const fs = require('fs'), path = require('path'), crypto = require('crypto');
const { runGames } = require('../tools/speed-check.js');

const JS = path.join(__dirname, '..', 'js'), OLD = JSON.parse(fs.readFileSync(path.join(__dirname, 'expert-v42-games.json'), 'utf8'));
const WEIGHTS = 'aba4b163'; // start of the SHA-1 of v4.2's weights file (line ends as LF); it moves to js/nets/ when a newer net ships
const sha = f => crypto.createHash('sha1').update(fs.readFileSync(f, 'utf8').replace(/\r\n/g, '\n')).digest('hex');

test('whole 3-4 player games = frozen v4.2, bit for bit', () => {
  const files = [path.join(JS, 'expert-net-w.js')].concat(fs.readdirSync(path.join(JS, 'nets')).map(f => path.join(JS, 'nets', f)));
  const file = files.find(f => sha(f).startsWith(WEIGHTS));
  assert.ok(file, 'v4.2\'s weights are in js/ or js/nets/ (now ' + sha(files[0]).slice(0, 8) + ')');
  const now = runGames(JS, OLD.map(x => x.g), null, 40, require(file)).games;
  assert.ok(OLD.length === 4 && OLD.every(x => x.recs > 1000), 'the recorded games asked the net');
  now.forEach((x, i) => { for (const k of ['recs', 'moves', 'end', 'search', 'net', 'evals']) assert.strictEqual(x[k], OLD[i][k], `game ${i} ${JSON.stringify(x.g)}: ${k} changed`); });
});
