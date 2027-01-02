// The live net of Cities & Knights as a starting point for the net of Seafarers + Cities & Knights together: the same weights, and 0 for
// the inputs it never had, so before training it judges every position exactly as today.
//   node tools/x/pair-pad.cjs nets/ck-pad.json
'use strict';
const fs = require('fs'), path = require('path'), ROOT = path.join(__dirname, '../..'), A = require('./pair-ai.cjs'), CK = require(path.join(ROOT, 'js/x/ck-ai.js')).NF;
function pad(fill) { // fill: the weight of a new input (the tests use small random ones), 0 without it
  const L = /^ {2}const TRAINED = \{ nf: (\d+), h: \[([\d,]+)\], b: '([^']+)' \};$/m.exec(fs.readFileSync(path.join(ROOT, 'js/x/ck-ai.js'), 'utf8')); if (!L || +L[1] !== CK) throw new Error('no net of ' + CK + ' inputs found');
  const h = L[2].split(',').map(Number), b = Buffer.from(L[3], 'base64'), w = []; let i = 0; for (let j = 0; j < h[0]; j++) { for (let k = 0; k <= CK; k++) w.push(b.readInt16LE(2 * i++)); for (let k = CK; k < A.NF; k++) w.push(fill ? fill() : 0); } while (2 * i < b.length) w.push(b.readInt16LE(2 * i++));
  return { nf: A.NF, h, w };
}
module.exports = { pad };
if (require.main === module) { const o = pad(); fs.mkdirSync(path.dirname(path.resolve(process.argv[2])), { recursive: true }); fs.writeFileSync(process.argv[2], JSON.stringify(o)); console.log(`${CK} -> ${o.nf} inputs, ${o.w.length} weights`); }
