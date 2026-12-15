// Benchmark deals (Tim 2026-12-15: "benchmark ___ AI ... the more games hopefully lowers the amount of luck").
// A deal = board/deck seed, its own dice seed (engine rules.diceSeed: the k-th roll is fixed), and your place in
// the turn order (1-4, rotating 1,2,3,4,1,... so turn-order luck evens out). A benchmark is exactly 10 games:
// series 1 = deals 1-10, series 2 = 11-20, and so on (Tim: "If they want to continue, they can do another full
// benchmark themselves"). Deals come from one fixed stream, so any number can be made; the first 20 are listed
// (they have yardsticks in js/bench-data.js). Never change a deal once games were played on it.
(function (root) {
  'use strict';
  const SERIES = 10;
  const LIST = [[1451340726, 3653005263], [652566481, 735804199], [3088951134, 3658520617], [1751399304, 2309737219],
    [2791319232, 4272512090], [3727485920, 3592323429], [1911342682, 1980366626], [147966872, 2196039728],
    [1323661907, 2744476256], [1317727210, 1316308787], [3908599067, 1748560017], [403476643, 1829243950],
    [423932289, 2789385261], [3449222505, 232124521], [347226254, 3691541832], [1825971830, 2204795003],
    [1745475944, 3662871847], [723388669, 935406904], [1790318205, 2760674993], [2115709889, 3366118363]];
  function stream(count) { // the generator LIST was made with (base 20261215), for deals past the list
    let a = 20261215; const out = [];
    const r = () => { a = (a + 0x6d2b79f5) | 0; let t = Math.imul(a ^ (a >>> 15), 1 | a); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) || 1; };
    for (let i = 0; i < count; i++) out.push([r(), r()]);
    return out;
  }
  let more = null;
  /** Deal number id (1, 2, ...): { id, seed, dice, pos } */
  function deal(id) {
    if (!(Number.isInteger(id) && id >= 1)) return null;
    let s = LIST[id - 1];
    if (!s) { if (!more || more.length < id) more = stream(Math.max(id, 2 * (more ? more.length : 0))); s = more[id - 1]; }
    return { id, seed: s[0], dice: s[1], pos: ((id - 1) % 4) + 1 };
  }
  const api = { SERIES, LIST, deal, stream };
  if (typeof module !== 'undefined' && module.exports) module.exports = api; else root.CatanBenchDeals = api;
})(typeof window !== 'undefined' ? window : globalThis);
