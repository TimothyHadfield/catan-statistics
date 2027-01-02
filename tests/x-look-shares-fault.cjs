// Planted faults for x-look-shares.test.js, loaded into the arena's own process too. share: 4 and 0 tables swapped; seed: another generator every
// time; hard: a look without tables ends the turn instead of playing Hard's own move. (Taking a number from the generator all seats share would
// change nothing: Hard never uses it, only Easy and Medium do.)
'use strict';
const LT = require('../tools/x/look-tables.cjs'), F = process.env.FAULT, was = LT.drawn;
if (F === 'share') LT.drawn = (S, seed) => was([S[0], S[2], S[1]], seed);
if (F === 'seed') LT.drawn = S => was(S, Date.now() ^ (process.pid * 7919));
if (F === 'hard') { const L = require('../tools/x/tb-look.cjs'), make = L.make; L.make = o => { const A = make(o), choose = A.choose; A.choose = (next, st, p, rng, ctx) => { const n = A.stats.none || 0, m = choose(next, st, p, rng, ctx); return (A.stats.none || 0) > n && st.phase === 'main' ? { t: 'end' } : m; }; return A; }; }
