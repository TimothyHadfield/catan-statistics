// Queue entries of docs/master-plan.md (branch master-look), printed for keep-busy/queue.json: C1 (the leaks of Master and v5.2), A4 (more looking).
//   node tools/own/entries.js BASE c1|a4|c1-try old|new      BASE = commit; old = A2 left Master on v5.0's network (look16), new = net A (lookA)
'use strict';
const L = [2, 99], RUN = 52555582770, A_NET = { run: 52916520136, artifact: 'net-A', sha256: '1a945372bf5ae6b5d960965470962e89bcac90fbb3d7d78c9b8ea5eb7975f64c' };
const today = { top: 4, min: 0.02, sure: 0.9, worlds: 16, rounds: 2, c: 0.01, halve: true }, some = { top: 10, min: 0.01, sure: 0.95, worlds: 16, rounds: 1, c: 0.003, halve: true }, more = { ...some, worlds: 32, rounds: 2 };
function entries(base, what, net) {
  if (!/^[0-9a-f]{7}/.test(base) || !['old', 'new'].includes(net)) throw new Error('see the top of this file');
  const A = net === 'new' ? { net: 'A' } : {}, M = net === 'new' ? 'lookA' : 'look16', D = net === 'new' ? 'lookDA' : 'lookD', form = plans => ({ ...A, limits: L, everyone: L, looks: 12, plans });
  const nets = net === 'new' || what === 'c1' ? { nets: { A: A_NET } } : {}, players = { plain: { limits: L }, ...(what === 'c1' ? { v52: { net: 'A', limits: L } } : {}), [M]: form({ all: today }), ...(what === 'a4' ? { [D]: form({ all: some, town1: more, town2: more, openroad1: more, openroad2: more, build: more }) } : {}) };
  const E = (n, ...parts) => ({ run: 'deep-run/' + n, base, file: '.github/deep-run.json', config: { name: n, netFrom: RUN, net: `net-${RUN}-3`, ...nets, players, parts }, jobs: parts.reduce((a, p) => a + p.jobs, 0) });
  const map = (id, who, seed, games, jobs) => ({ id, kind: 'leak', player: 'own@' + who, seed, games, jobs, minutes: 320, worlds: 0.5, scale: 1 }), G = (id, a, b, seed, games, from) => ({ id, kind: 'games', a: 'own@' + a, b, seed, games, jobs: 4, minutes: 320, step: 2, ...(from ? { from } : {}) });
  if (what === 'c1-try') return [E('c1-try', map('try-master', M, 5199, 8, 1)), E('c1-try2', map('try-v51', 'plain', 5199, 4, 1))];
  if (what === 'c1') return [E('c1-master1', map('master1', M, 5150, 172, 4)), E('c1-master2', map('master2', M, 5151, 172, 4)), E('c1-v52', { ...map('v52', 'v52', 5152, 120, 2), want: { town1: 2, town2: 2, build: 5, 'offer cards': 6, bank: 2.5 } })]; // v5.2 (net A, no look-ahead): only the five on the list from v5.1's older maps
  if (what !== 'a4') throw new Error('see the top of this file');
  const out = []; for (const [w, p] of [['today', M], ['more', D]]) for (const [id, b, seed, cuts] of [['v51', 'own@plain', 5120, [0, 3000, 6000, 8000]], ['gs', 'gs', 5121, [0, 2000, 4000]], ['v42', 'v42', 5122, [0, 2000, 4000]]]) for (let i = 1; i < cuts.length; i++) out.push(E(`a4-${w}-${id}-${i}`, G(`${w}-${id}`, p, b, seed, cuts[i] - cuts[i - 1], cuts[i - 1])));
  return out;
}
module.exports = { entries };
if (require.main === module) console.log(entries(...process.argv.slice(2)).map(x => '    ' + JSON.stringify(x)).join(',\n') + ',');
