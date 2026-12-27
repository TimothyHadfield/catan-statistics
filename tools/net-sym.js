// The 12 symmetries of the base board (6 turns x mirror) as index maps for tiles, corners and edges (js/expert-net.js
// symmetries, from the engine's own geometry). tools/net-train.py uses them to show the net each position in a random one
// of its 12 equal forms (who wins doesn't change when the whole table is turned or mirrored).   node tools/net-sym.js [tiles] > sym.json
// tiles 30 = the 5-6 player board (4 forms).
'use strict';
const maps = nt => require('../js/expert-net.js').symmetries(nt);
module.exports = { maps };
if (require.main === module) process.stdout.write(JSON.stringify(maps(+process.argv[2] || 19)));
