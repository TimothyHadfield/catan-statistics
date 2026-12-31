// A test file must pass, and must fail with each planted fault.   node tools/own/faults.js tests/c1.test.js limits,order,half,hole
'use strict';
const { spawnSync } = require('child_process'), [file, list] = process.argv.slice(2); let bad = 0;
for (const f of ['', ...list.split(',')]) {
  const t0 = Date.now(), env = { ...process.env, FAULT: f }; if (!f) delete env.FAULT; const r = spawnSync(process.execPath, ['--test', file], { env, encoding: 'utf8' }), n = k => +((r.stdout.match(new RegExp('^\\S+ ' + k + ' (\\d+)', 'm')) || [])[1] || 0), ok = f ? n('fail') > 0 && n('pass') > 0 : r.status === 0 && n('pass') > 0;
  console.log(`${ok ? 'as it should' : 'WRONG'}: ${f || 'no fault'}: ${n('pass')} pass, ${n('fail')} fail, ${((Date.now() - t0) / 1000).toFixed(0)} s`); if (!ok) { bad = 1; console.log(r.stdout, r.stderr); }
}
process.exitCode = bad;
