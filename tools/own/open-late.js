// Reads the finished late-offers run at the Open table (one v5.1 vs 3 v5.0, 16,000 games, seed 3131) and applies the rule fixed before it.
//   node tools/own/open-late.js [run id=52864174597] [download folder]
const { execFileSync } = require('child_process'), fs = require('fs'), os = require('os'), path = require('path');
const R = 'TimothyHadfield/catan-statistics', id = process.argv[2] || '52864174597', dir = process.argv[3] || path.join(os.tmpdir(), 'catan-arena-' + id);
const gh = (...a) => execFileSync('gh', a, { encoding: 'utf8' }), s = JSON.parse(gh('run', 'view', id, '-R', R, '--json', 'status,conclusion'));
if (s.status !== 'completed' || s.conclusion !== 'success') { console.log(id, s.status, s.conclusion || '', '- not a complete result, nothing to read'); process.exit(1); }
if (!fs.existsSync(path.join(dir, 'arena-report.json'))) gh('run', 'download', id, '-R', R, '-n', 'arena-report', '-D', dir);
const j = JSON.parse(fs.readFileSync(path.join(dir, 'arena-report.json'), 'utf8')), n = j.raw.games, p = j.raw.wins / n, z = 1.96, d = 1 + z * z / n, c = p + z * z / (2 * n), h = z * Math.sqrt(p * (1 - p) / n + z * z / (4 * n * n));
const [low, high] = [(c - h) / d, (c + h) / d];
console.log(`${id}: ${j.raw.wins}/${n} = ${(100 * p).toFixed(2)}% (${(100 * low).toFixed(2)}-${(100 * high).toFixed(2)}), seed ${j.seed}, rules ${JSON.stringify(j.rules)}`);
console.log(n !== 16000 ? 'NOT 16,000 games: not the planned run' : low > 0.25 ? 'lower end above 25%: Open ships as v5.1' : 'lower end not above 25%: Open ships with the limits [2, 8] and the label v5.0');
