// scratch only: ui.bench-master.mjs must fail with each planted fault
import { spawnSync } from 'node:child_process'; import { fileURLToPath } from 'node:url';
let bad = 0;
for (const f of ['phone', 'worlds', 'moves']) {
  const r = spawnSync(process.execPath, [fileURLToPath(new URL('./ui.bench-master.mjs', import.meta.url)), process.argv[2], process.argv[3] + '/' + f], { env: { ...process.env, FAULT: f }, encoding: 'utf8', timeout: 400000 }), l = (r.stdout || '').split('\n').filter(x => /^FAIL/.test(x));
  console.log(f, 'exit', r.status, l.length, 'failed:', l.slice(0, 3).join(' / ')); if (!l.length) { bad++; console.log((r.stdout || '').slice(-600), (r.stderr || '').slice(-600)); }
}
process.exit(bad ? 1 : 0);
