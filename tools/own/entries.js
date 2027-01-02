// Queue entries of docs/master-plan.md (branch master-look), printed for keep-busy/queue.json: C1 (the leaks of Master and v5.2), A4 (more looking).
//   node tools/own/entries.js BASE c1|c1-try old|new      BASE = commit; old = A2 left Master on v5.0's network (look16), new = net A (lookA)
//   node tools/own/entries.js BASE a4-try|a4-1|a4-2       A4 (A2 failed, so v5.0's network): a rehearsal on a spare seed, its first and its second stage
//   node tools/own/entries.js BASE yard|yard-try          C2: Master's yardstick for the Benchmark (tools/own/yard.js)
//   node tools/own/entries.js BASE a6-TABLE|a6-try        A6: Master at another table (master.js A6: three, balanced, ...); try = a few games of three and friendly on the spare seed 5129
'use strict';
const L = [2, 99], RUN = 52555582770, A_NET = { run: 52916520136, artifact: 'net-A', sha256: '1a945372bf5ae6b5d960965470962e89bcac90fbb3d7d78c9b8ea5eb7975f64c' };
const today = { top: 4, min: 0.02, sure: 0.9, worlds: 16, rounds: 2, c: 0.01, halve: true }, some = { top: 10, min: 0.01, sure: 0.95, worlds: 16, rounds: 1, c: 0.003, halve: true }, more = { ...some, worlds: 32, rounds: 2 };
// A4's games by stage: [id, against, seed, first game, games]; the sizes the reader wants (master.js A4_FIRST and A4)
const STAGES = { 'a4-1': [['v51', 'own@plain', 5120, 0, 3000], ['gs', 'gs', 5121, 0, 2000], ['v42', 'v42', 5122, 0, 2000]], 'a4-2': [['v51a', 'own@plain', 5120, 3000, 2500], ['v51b', 'own@plain', 5120, 5500, 2500], ['gs', 'gs', 5121, 2000, 2000], ['v42', 'v42', 5122, 2000, 2000]] };
function entries(base, what, net) {
  const yard = /^yard(-try)?$/.test(what); if (yard) net = 'old'; const a4 = /^a4-(1|2|try)$/.test(what); if (a4) net = 'old'; const a6 = /^a6-/.test(what); if (a6) net = 'old';
  if (!/^[0-9a-f]{7}/.test(base) || !['old', 'new'].includes(net)) throw new Error('see the top of this file');
  const A = net === 'new' ? { net: 'A' } : {}, M = net === 'new' ? 'lookA' : 'look16', form = plans => ({ ...A, limits: L, everyone: L, looks: 12, plans });
  const nets = net === 'new' || what === 'c1' ? { nets: { A: A_NET } } : {}, players = { plain: { limits: L }, ...(what === 'c1' ? { v52: { net: 'A', limits: L } } : {}), ...(a4 ? { look24: form({ all: { ...today, worlds: 24 } }), lookD: form({ all: some, town1: more, town2: more, openroad1: more, openroad2: more, build: more }) } : { [M]: form({ all: today }) }) };
  const E = (n, ...parts) => ({ run: 'deep-run/' + n, base, file: '.github/deep-run.json', config: { name: n, netFrom: RUN, net: `net-${RUN}-3`, ...nets, ...(a4 || a6 ? { sealed: true } : {}), players, parts }, jobs: parts.reduce((a, p) => a + p.jobs, 0) }); // sealed: the run says which games it played, not how they went
  const map = (id, who, seed, games, jobs) => ({ id, kind: 'leak', player: 'own@' + who, seed, games, jobs, minutes: 320, worlds: 0.5, scale: 1 }), G = (id, a, b, seed, games, from, jobs) => ({ id, kind: 'games', a: 'own@' + a, b, seed, games, jobs: jobs || 4, minutes: 320, step: 2, ...(from ? { from } : {}) });
  if (yard) { const n = what === 'yard' ? 100 : 1; return [E(what + '-v5.1', { id: 'yard', kind: 'yard', player: 'own@look16', level: 'master-v5.1', deals: 10, n, games: 10 * n, keep: 10, jobs: n > 1 ? 4 : 1, minutes: 320 })]; } // C2
  if (a6) {
    const T = require('./master.js').A6, name = what.slice(3), file = b => (b === 'plain' ? 'own@plain' : b), pair = (id, s, seed, games, j1, j2) => [{ ...G('master-' + id, 'look16', file(s.against || s.base), seed, games, 0, j1), table: s.table }, { ...G('now-' + id, 'plain', file(s.against || s.base), seed, games, 0, j2), a: file(s.base), table: s.table }];
    if (name === 'try') return [E('a6-try', ...pair('three', T.three, 5129, 6, 1, 1), ...pair('friendly', { ...T.friendly }, 5129, 4, 1, 1))];
    if (name === 'open-try') return [E('a6-open-try', ...pair('open', T.open, 5129, 8, 1, 1))];
    if (name === 'two-try') return [E('a6-two-try', ...pair('points13', T.points13, 5129, 8, 1, 1), ...pair('notrades', T.notrades, 5129, 8, 1, 1))];
    const odd = ['noports', 'sheepports', 'rocks', 'points8']; // docs/big-look-plan.md: a rehearsal of 4 games a side, and the hidden-card check at these tables
    if (name === 'odd-try') return [E('a6-odd-try', ...odd.flatMap(k => pair(k, T[k], 5129, 4, 1, 1)))];
    if (name === 'odd-peek') return [E('a6-odd-peek', ...odd.map(k => ({ id: 'peek-' + k, kind: 'peek', a: 'own@look16', seed: 5129, games: 8, jobs: 1, minutes: 320, table: T[k].table })))];
    if (!T[name]) throw new Error('see the top of this file'); if ((T[name].table.rules || {}).trade && !require('../../js/engine.js').asking) throw new Error('this branch\'s engine does not know the rule "Trading"');
    return [E(what, ...pair(name, T[name], T[name].seed, T[name].games, T[name].jobs || 3, 1))];
  }
  if (what === 'c1-try') return [E('c1-try', map('try-master', M, 5199, 8, 1)), E('c1-try2', map('try-v51', 'plain', 5199, 4, 1))];
  if (what === 'c1') return [E('c1-master1', map('master1', M, 5150, 128, 4)), E('c1-master2', map('master2', M, 5151, 128, 4)), E('c1-v52', { ...map('v52', 'v52', 5152, 80, 2), want: { town1: 2, town2: 2, build: 5, 'offer cards': 6, bank: 2.5 } })]; // v5.2 (net A, no look-ahead): only the five on the list from v5.1's older maps
  if (what === 'a4-try') return [E('a4-try', G('try-today', 'look24', 'gs', 5198, 8, 0, 1), G('try-more', 'lookD', 'own@plain', 5198, 8, 0, 1))];
  if (!a4) throw new Error('see the top of this file');
  return [['today', 'look24'], ['more', 'lookD']].flatMap(([w, p]) => STAGES[what].map(([id, b, seed, from, games]) => E(`${what}-${w}-${id}`, G(`${w}-${id}`, p, b, seed, games, from))));
}
module.exports = { entries };
if (require.main === module) console.log(entries(...process.argv.slice(2)).map(x => '    ' + JSON.stringify(x)).join(',\n') + ',');
