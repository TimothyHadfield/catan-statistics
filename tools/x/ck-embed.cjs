// Puts a trained net into js/x/ck-ai.js or js/x/sea-ai.js (its line "const TRAINED = ..."), as 16-bit whole numbers in base64.
//   node tools/x/ck-embed.cjs nets/x.json [nets/y.json ...] [--x ck|sea|pair]     (several: sea only, their mean counts; pair: the net of Seafarers + Cities & Knights, TRAINED_PAIR in js/x/ck-ai.js)
'use strict';
const fs = require('fs'), path = require('path'), A = process.argv.slice(2), i = A.indexOf('--x'), x = i < 0 ? 'ck' : A.splice(i, 2)[1], f = path.join(__dirname, '../..', x === 'pair' ? 'js/x/ck-ai.js' : require('./kits.cjs').kits[x].ai), name = x === 'pair' ? 'TRAINED_PAIR' : 'TRAINED', single = x === 'ck' || x === 'pair';
if (single && A.length > 1) throw new Error(x + ' takes one net');
const one = file => {
  const o = JSON.parse(fs.readFileSync(file, 'utf8')), big = o.w.reduce((a, x) => Math.max(a, Math.abs(x)), 0); if (big > 32767) throw new Error('a weight of ' + big / 1000 + ' does not fit');
  const b = Buffer.alloc(2 * o.w.length); o.w.forEach((x, i) => b.writeInt16LE(x, 2 * i)); console.log(o.w.length + ' weights, largest ' + big / 1000 + ', ' + Math.round(b.length * 4 / 3 / 1024) + ' KB');
  return `{ nf: ${o.nf}, h: [${o.h}], b: '${b.toString('base64')}' }`;
};
const s = fs.readFileSync(f, 'utf8'), re = new RegExp('^ {2}const ' + name + ' = .*$', 'm'); if (!re.test(s)) throw new Error('no line for the net');
const N = A.map(one); fs.writeFileSync(f, s.replace(re, () => `  const ${name} = ${single ? N[0] : `[${N.join(', ')}]`};`));
