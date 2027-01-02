// The expansions the page may offer (docs/expansions/API.md). Each builder edits only its own line.
// name: the official names (Tim 2026-12-30: "we should make the expansion names their official names"); plain text, so escape it in HTML.
// Game records keep the first names: STORED in js/gamelog.js.
// ready: false = never shown (open the page with ?x=all to try it). v = the ?v= of its files: raise it with every change.
// maps: true = its card on the first screen leads to a menu of its maps (the option with a `card` in its page file).
(function (root) {
  'use strict';
  const LIST = {
    sea: { name: 'Seafarers', sub: 'Ships, new islands and gold', v: 14, ready: true, maps: true, clash: ['tb', 'ep'] },
    ck: { name: 'Cities & Knights', sub: 'Better cities, knights and a barbarian ship', v: 13, ready: true, clash: ['tb', 'ep'] },
    tb: { name: 'Traders & Barbarians', sub: 'Small extra rules and 5 scenarios', v: 10, ready: true, clash: ['sea', 'ck', 'ep'] },
    ep: { name: 'Explorers & Pirates', sub: 'Sail out and discover the map', v: 10, ready: true, clash: ['sea', 'ck', 'tb'] },
  };
  if (typeof module !== 'undefined' && module.exports) module.exports = LIST; else root.CatanXList = LIST;
})(typeof window !== 'undefined' ? window : globalThis);
