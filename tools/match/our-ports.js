// Table B on our harbours (docs/outside-match-plan.md, "Diagnosis"): on the runner, before Good Settler is built, puts our nine
// harbour spots into the two harbour tables of its source (engine and python side). Its network reads harbours through the second one.
//   node tools/match/our-ports.js <folder of the fetched source>
'use strict';
const fs = require('fs'), path = require('path');
const { G } = require('../../js/engine.js'), M = require('./map.js');
const OURS = G.portEdges.map(e => G.E[e].v.map(v => M.vT[v]).sort((a, b) => a - b)); // in their numbering, in the order of our state's harbour list
module.exports = { OURS };
if (require.main === module) {
  const put = (f, re, text) => { const p = path.join(process.argv[2], f), t = fs.readFileSync(p, 'utf8'); if ((t.match(new RegExp(re, 'g')) || []).length !== 1) throw new Error('harbour table not found once in ' + f); fs.writeFileSync(p, t.replace(re, (_, a, b) => a + text + b)); };
  put('csrc/core/topology.hpp', /(port_to_node\[NUM_PORTS\]\[2\] = \{)[^;]*?(\};)/, OURS.map(p => `{ ${p.join(', ')} }`).join(', '));
  put('src/goodsettler/topology.py', /(\nPORT_TO_NODE = \()[\s\S]*?(\n\)\r?\n)/, OURS.map(p => `(${p.join(', ')})`).join(', ') + ',');
  console.log('harbours now ' + JSON.stringify(OURS));
}
