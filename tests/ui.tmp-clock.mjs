// scratch only: one whole game as the site plays it, each form of the look-ahead
import { spawnSync } from 'node:child_process'; import { fileURLToPath } from 'node:url';
for (const form of ['more', 'today']) { const r = spawnSync(process.execPath, [fileURLToPath(new URL('../tools/look/bench.mjs', import.meta.url)), '--runs', 'site/0:7001/all', '--form', form], { encoding: 'utf8', timeout: 1500000 }); console.log(form, r.status, r.stdout, (r.stderr || '').slice(-800)); }
