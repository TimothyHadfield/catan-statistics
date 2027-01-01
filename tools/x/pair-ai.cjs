// Seafarers and Cities & Knights played together, for the tools ck-data, ck-train, ck-arena and ck-trick (--x pair): js/x/ck-ai.js as they
// know it from the other expansions, with the inputs (feats, NF) and the net (tune({ net })) of that game. Each side of an arena loads
// this file anew, so it gets a copy of ck-ai.js of its own. Behind it js/x/sea-ai.js answers, as on the page. The Hard of before is tests/pair-ai-old.js.
'use strict';
for (const f of ['sea', 'sea-ai', 'ck']) require(`../../js/x/${f}.js`);
const f = require.resolve('../../js/x/ck-ai.js'), was = require.cache[f]; delete require.cache[f]; const M = require(f); if (was) require.cache[f] = was; else delete require.cache[f];
module.exports = Object.assign({}, M, { feats: M.featsP, NF: M.NFP, tune(o) { const q = Object.assign({}, o); if ('net' in q) { q.pair = q.net; delete q.net; } M.tune(q); } });
