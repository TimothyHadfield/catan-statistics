// Merge arena JSON results (tests/arena.js --json, e.g. one per GitHub Actions job) into one report:
// sums the raw wins/games across files and recomputes every 95% Wilson interval.
//   node tests/arena-merge.js part-0.json part-1.json ... [--out report.json] [--md summary.md]
//   (a folder may be given instead of files: every *.json in it, recursively)
// Refuses to merge files from different tables, rules, seeds or player counts, or overlapping game ranges.
'use strict';
const fs = require('fs');
const path = require('path');
const A = require('./arena.js');

function listJson(p) {
  const st = fs.statSync(p);
  if (!st.isDirectory()) return [p];
  return fs.readdirSync(p).flatMap(f => listJson(path.join(p, f))).filter(f => f.endsWith('.json'));
}

function merge(parts) {
  if (!parts.length) throw new Error('no arena JSON files');
  const p0 = parts[0], key = x => JSON.stringify([x.table, x.players, x.rules, x.seed, x.target || 0]);
  for (const x of parts) {
    if (x.kind !== 'catan-arena') throw new Error('not an arena result');
    if (key(x) !== key(p0)) throw new Error('different tables/rules/seeds cannot be merged: ' + key(x) + ' vs ' + key(p0));
  }
  const ranges = parts.map(x => x.gameRange).sort((a, b) => a[0] - b[0]);
  for (let i = 1; i < ranges.length; i++) if (ranges[i][0] < ranges[i - 1][1]) throw new Error('overlapping game ranges ' + JSON.stringify(ranges[i - 1]) + ' and ' + JSON.stringify(ranges[i]));
  const o = { table: p0.table, n: p0.players, rules: p0.rules, seed: p0.seed, target: p0.target || 0 };
  const r = parts.reduce((acc, x) => A.add(acc, x.raw), A.blank(o.n));
  const cpuSec = parts.reduce((s, x) => s + x.seconds * x.procs, 0), wall = Math.max(...parts.map(x => x.seconds));
  const commits = [...new Set(parts.map(x => x.commit))];
  const rep = A.report(o, r);
  return {
    kind: 'catan-arena-merged', version: 1, commit: commits.join(','), date: new Date().toISOString(),
    table: o.table, tags: p0.tags || null, players: o.n, rules: o.rules, seed: o.seed, target: o.target,
    games: r.games, gameRanges: ranges, boardSeeds: [Math.min(...parts.map(x => x.boardSeeds[0])), Math.max(...parts.map(x => x.boardSeeds[1]))],
    jobs: parts.length, procsPerJob: [...new Set(parts.map(x => x.procs))], cpuSeconds: Math.round(cpuSec), slowestJobSeconds: wall,
    gamesPerSecPerProc: +(r.games / cpuSec).toFixed(3), hosts: [...new Set(parts.map(x => (x.host && x.host.cpu) || '?'))],
    raw: r, report: rep,
  };
}

function markdown(m) {
  const L = [];
  L.push('## Arena: ' + m.report.table, '');
  L.push(`${m.games} games, ${m.players} players, seed ${m.seed}, commit ${m.commit}, ${m.jobs} job(s); ${m.gamesPerSecPerProc} games/s per process`, '');
  L.push('| Entry | Computer | Wins | Win rate | 95% interval | Avg points |', '|---|---|---|---|---|---|');
  for (const e of m.report.entries) L.push(`| ${e.entry} | ${(m.tags && m.tags[e.entry]) || e.spec} | ${e.wins} | ${e.winRate} | ${e.interval95} | ${e.avgPoints} |`);
  L.push('', `Fair share ${m.report.fairShare}. Entry 0 by seat: ${m.report.bySeat}. Wins by seat position: ${m.report.winsBySeatPosition}. Avg turns ${m.report.avgTurns}, timeouts ${m.report.timeouts}, entry-0 ms/decision ${m.report.msPerDecision}.`);
  return L.join('\n') + '\n';
}

module.exports = { merge, markdown };
if (require.main === module) {
  const argv = process.argv.slice(2), files = []; let out = null, md = null;
  for (let i = 0; i < argv.length; i++) { if (argv[i] === '--out') out = argv[++i]; else if (argv[i] === '--md') md = argv[++i]; else files.push(...listJson(argv[i])); }
  const m = merge(files.map(f => JSON.parse(fs.readFileSync(f, 'utf8'))));
  if (out) fs.writeFileSync(out, JSON.stringify(m, null, 1));
  if (md) fs.appendFileSync(md, markdown(m));
  console.log(JSON.stringify(m.report, null, 1));
}
