// Puts a trained net into js/x/ck-ai.js or js/x/sea-ai.js (its line "const TRAINED = ..."), as 16-bit whole numbers in base64.
//   node tools/x/ck-embed.cjs nets/x.json [--x ck|sea]
'use strict';
const fs = require('fs'), path = require('path'), i = process.argv.indexOf('--x'), x = i < 0 ? 'ck' : process.argv[i + 1], f = path.join(__dirname, '../..', require('./kits.cjs').kits[x].ai), o = JSON.parse(fs.readFileSync(process.argv[2], 'utf8'));
const big = o.w.reduce((a, x) => Math.max(a, Math.abs(x)), 0); if (big > 32767) throw new Error('a weight of ' + big / 1000 + ' does not fit');
const b = Buffer.alloc(2 * o.w.length); o.w.forEach((x, i) => b.writeInt16LE(x, 2 * i));
const s = fs.readFileSync(f, 'utf8'), re = /^ {2}const TRAINED = .*$/m; if (!re.test(s)) throw new Error('no line for the net');
fs.writeFileSync(f, s.replace(re, () => `  const TRAINED = { nf: ${o.nf}, h: [${o.h}], b: '${b.toString('base64')}' };`));
console.log(o.w.length + ' weights, largest ' + big / 1000 + ', ' + Math.round(b.length * 4 / 3 / 1024) + ' KB');
