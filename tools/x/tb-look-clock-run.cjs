// A TEST, not on the site: plays and judges the counted games of step 8 (docs/expansions/tb-look-log.md), one after the other, by the rules written there.
//   node tools/x/tb-look-clock-run.cjs --out <folder> [--until 03:30] [--judge]      --judge only reads what is there
//   --page: step 10, the same rules for games in a headless browser (tb-look-page.mjs) on seeds 920 to 925; a refused move or a page error is a miss too
//   --rehearse: one caravans game on seed 916 with rules that make it miss and be replayed (load free, 2 s limit): is the script itself right?
// A file of a game that counts is <board>-<seed>.json; thrown-out ones and first results that were replayed stay beside it with -out1, -first.
'use strict';
const fs = require('fs'), os = require('os'), path = require('path'), { spawn, spawnSync } = require('child_process');
const arg = (k, d) => { const i = process.argv.indexOf('--' + k); return i < 0 ? d : process.argv[i + 1]; }, OUT = arg('out'), nap = ms => new Promise(f => setTimeout(f, ms)), at = () => new Date().toTimeString().slice(0, 8), s = x => (x / 1000).toFixed(1), pc = x => (100 * x).toFixed(0) + '%';
// board, seed, the person's seat
const PAGE = process.argv.includes('--page'), TRY = process.argv.includes('--rehearse'), GAMES = TRY ? [['caravans', PAGE ? 926 : 916, 0]] : PAGE ? [['traders', 920, 0], ['traders', 921, 1], ['traders', 922, 2], ['attack', 923, 0], ['attack', 924, 1], ['attack', 925, 2], ['fish', 920, 0], ['fish', 921, 1], ['fish', 922, 2], ['none', 923, 0], ['rivers', 924, 1], ['caravans', 925, 2]] : [['traders', 903, 0], ['traders', 904, 1], ['traders', 905, 2], ['attack', 906, 0], ['attack', 907, 1], ['attack', 908, 2], ['fish', 903, 0], ['fish', 904, 1], ['fish', 905, 2], ['none', 906, 0], ['rivers', 907, 1], ['caravans', 908, 2]], BOARDS = TRY ? ['caravans'] : ['traders', 'attack', 'fish', 'none', 'rivers', 'caravans'];
const file = (g, x) => path.join(OUT, `${g[0]}-${g[1]}${x || ''}.json`), read = f => JSON.parse(fs.readFileSync(f, 'utf8')), longest = r => Math.max(...r.waits.map(w => w.over)), LOAD = TRY ? 1 : 0.3, SLOW = TRY ? 999 : 80, LIMIT = TRY ? 2000 : 15000;
const shell = c => spawnSync('powershell', ['-NoProfile', '-Command', c], { windowsHide: true, encoding: 'utf8' }).stdout.trim();
const mains = () => shell('(Get-CimInstance -Namespace root/wmi -ClassName BatteryStatus | Select-Object -First 1).PowerOnline') === 'True', free = () => +shell('(Get-CimInstance Win32_OperatingSystem).FreeVirtualMemory') / 1048576;
const cpu = () => os.cpus().reduce((a, c) => { const t = c.times; a[0] += t.user + t.nice + t.sys + t.idle + t.irq; a[1] += t.idle; return a; }, [0, 0]);

function judge(b) { // one board on the games that stand
  const R = GAMES.filter(g => g[0] === b && fs.existsSync(file(g))).map(g => Object.assign(read(file(g)), { g })), T = [].concat(...R.map(r => r.seen.map(x => x[2]))).sort((x, y) => x - y), W = [].concat(...R.map(r => r.waits)), full = W.filter(w => w.kind !== 'cut').map(w => w.over).sort((x, y) => x - y), of = k => T.filter(x => x === k).length / T.length;
  return { R, long: R.length ? Math.max(...R.map(longest)) : 0, mean: full.reduce((x, y) => x + y, 0) / full.length, p95: full[Math.ceil(full.length * 0.95) - 1], sum: R.length ? Math.max(...W.map(w => w.sum)) : 0, looks: T.length, t8: of(8), t4: of(4), t0: of(0), mid: T[Math.floor((T.length - 1) / 2)] };
}
function table() {
  let ok = true; for (const b of BOARDS) { const j = judge(b), want = GAMES.filter(g => g[0] === b).length; if (!j.R.length) { console.log(b, 'not timed'); ok = false; continue; } const pass = [j.long < LIMIT, j.mid === 8, j.t0 <= 0.25, !PAGE || j.R.every(r => !r.refused && !r.errors.length)]; ok = ok && pass.every(Boolean) && j.R.length === want;
    console.log(`${b}: ${j.R.length}/${want} games; longest ${s(j.long)} (${j.R.map(r => `${r.g[1]} ${s(longest(r))} at ${r.speed.toFixed(0)}%`).join(', ')}), mean ${s(j.mean)}, 95% ${s(j.p95)}, longest plain sum ${s(j.sum)}; ${j.looks} looks: 8 tables ${(100 * j.t8).toFixed(1)}%, 4 ${(100 * j.t4).toFixed(1)}%, none ${(100 * j.t0).toFixed(1)}%, middle ${j.mid}; refused ${j.R.reduce((x, r) => x + r.refused, 0)}; ${pass.every(Boolean) ? 'passes' : 'MISSES ' + ['longest wait', 'middle look', 'looks without tables', 'refused moves or page errors'].filter((_, i) => !pass[i]).join(', ')}`); }
  console.log(ok ? 'PASSED' : 'NOT PASSED (missed or not complete)');
}

async function main() {
  if (process.argv.includes('--judge')) return table();
  fs.mkdirSync(OUT, { recursive: true }); const speed = [], T = spawn('powershell', ['-NoProfile', '-Command', "Get-Counter '\\Processor Information(_Total)\\% Processor Performance' -SampleInterval 5 -Continuous | ForEach-Object { [Console]::Out.WriteLine([math]::Round($_.CounterSamples[0].CookedValue, 1)); [Console]::Out.Flush() }"], { windowsHide: true }); T.stdout.on('data', d => { for (const l of String(d).split(/\r?\n/)) { const m = l.match(/^([\d.]+)$/); if (m) speed.push([Date.now(), +m[1]]); } });
  const [h, m] = arg('until', '23:59').split(':').map(Number), end = new Date(); end.setHours(h, m, 0, 0); if (end < new Date()) end.setDate(end.getDate() + 1);
  async function play(g) { // until a game counts: only load and mains decide, never its numbers. false = out of time
    for (let k = 1; ; k++) {
      for (;;) { if (new Date() > end) { console.log(at(), 'out of time at', g[0], g[1]); return false; } const a = cpu(); await nap(12000); const b = cpu(), l = 1 - (b[1] - a[1]) / (b[0] - a[0]), on = mains(), f = free(); if (l <= LOAD && on && f >= 4) break; console.log(`${at()} waiting: load ${pc(l)}, mains ${on}, free commit ${f.toFixed(1)} GB`); await nap(15000); }
      if (!speed.length || Date.now() - speed[speed.length - 1][0] > 20000) throw new Error('no processor speed is coming in'); const tmp = file(g, '-now'), t0 = Date.now(); if (fs.existsSync(tmp)) fs.unlinkSync(tmp); console.log(at(), g.join(' '), 'try', k);
      await new Promise(f => spawn(process.execPath, [path.join(__dirname, PAGE ? 'tb-look-page.mjs' : 'tb-look-wait.cjs'), '--clock', '--scen', g[0], '--seed', g[1], '--me', g[2], '--workers', 6, '--out', tmp].map(String), { windowsHide: true, stdio: ['ignore', 'inherit', 'inherit'] }).on('exit', f));
      if (!fs.existsSync(tmp)) throw new Error('the game did not finish'); const r = read(tmp), v = speed.filter(x => x[0] > t0 + 11000).map(x => x[1]); r.speed = v.reduce((x, y) => x + y, 0) / v.length; r.speeds = v.map(Math.round); r.mains = mains(); const ok = r.mains && r.before <= LOAD && r.others <= LOAD && v.length;
      fs.unlinkSync(tmp); let n = 1; while (fs.existsSync(file(g, '-out' + n))) n++; fs.writeFileSync(ok ? file(g) : file(g, '-out' + n), JSON.stringify(r)); console.log(`  processor speed ${r.speed.toFixed(0)}% of base (${Math.min(...r.speeds)}-${Math.max(...r.speeds)}): ${ok ? 'counts' : `THROWN OUT: mains ${r.mains}, before ${pc(r.before)}, others ${pc(r.others)}`}`); if (ok) return true;
    }
  }
  const again = async g => { if (fs.existsSync(file(g, '-first'))) return true; console.log(at(), g[0], g[1], 'missed at', read(file(g)).speed.toFixed(0) + '% speed: replayed once, the second result stands'); fs.renameSync(file(g), file(g, '-first')); return play(g); }, slow = g => read(file(g)).speed < SLOW;
  try {
    for (const b of BOARDS) {
      const L = GAMES.filter(g => g[0] === b); for (const g of L) if (!fs.existsSync(file(g)) && !(await play(g))) return;
      for (const g of L) if (longest(read(file(g))) >= LIMIT && slow(g) && !(await again(g))) return;
      const j = judge(b); if (j.mid !== 8 || j.t0 > 0.25) for (const g of L) if (slow(g) && !(await again(g))) return;
    }
  } finally { T.kill(); table(); console.log(at(), 'end'); }
}
main().catch(e => { console.error(e); process.exit(1); });
