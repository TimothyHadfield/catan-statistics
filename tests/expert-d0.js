// Test-only Expert for the derived-inputs ablation (plan phase 2): js/expert.js with the net trained WITHOUT the
// derived inputs (tests/net-d0-w.js, raw board + raw numbers only). Arena entry: "tests/expert-d0.js:expert:b16/net".
'use strict';
const XP = require('../js/expert.js');
module.exports = XP.make(require('../js/engine.js'), require('../js/ai.js'), require('../js/adapter.js'), XP.VERSION + '-d0',
  require('../js/expert-net.js'), () => require('./net-d0-w.js'));
