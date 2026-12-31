// Standard table: main's code (catan-late-offers, checked to be at origin/main) and open-ship give the same move and the same notes,
// with no version named (what the page asks) and v5.0 named; 3 and 4 players. Also: what the two say they cover.
const path = require('path'), wt = 'C:/Users/timha/AppData/Local/Temp/claude/wt/', A = process.argv[2] || 'catan-late-offers';
const load = r => { const R = f => require(path.join(wt, r, f)); return { E: R('js/engine.js'), O: R('js/own/own-expert.js'), N: R('js/own/own-encode.js'), AD: R('js/adapter.js'), W: R('js/nets/expert-net-w-v5.0.js') }; };
const a = load(A), b = load('catan-open-ship'), pa = a.O.player(a.W), pb = b.O.player(b.W);
console.log('versions', a.O.VERSION, b.O.VERSION);
for (const ver of [undefined, 'v5.0']) {
  let k = 0, bad = 0; const kinds = {};
  for (const [n, seed] of [[4, 9201], [4, 9202], [4, 9203], [4, 9204], [3, 9205], [3, 9206]].slice(0, ver ? 3 : 6)) {
    let st = a.E.newGame(Array.from({ length: n }, (_, i) => ({ name: 'P' + i, kind: 'cpu', level: 'expert' })), {}, seed);
    const na = st.players.map(() => a.N.freshNotes(n)), nb = st.players.map(() => b.N.freshNotes(n));
    while (st.phase !== 'over') {
      const p = a.E.actors(st)[0], v = a.AD.seatView(st, p), x = pa.choose(v, p, na[p], ver).a, y = pb.choose(v, p, nb[p], ver).a; k++; kinds[x.t] = (kinds[x.t] || 0) + 1;
      if (JSON.stringify(x) !== JSON.stringify(y) || JSON.stringify(na[p]) !== JSON.stringify(nb[p])) bad++;
      st = a.E.apply(st, p, x); for (let q = 0; q < n; q++) { a.N.follow(st, q, na[q]); b.N.follow(st, q, nb[q]); }
    }
  }
  console.log((ver || 'default') + ': ' + k + ' moves, different: ' + bad + ' ' + JSON.stringify(kinds));
}
