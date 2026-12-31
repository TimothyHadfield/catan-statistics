// The expansions the page may offer (docs/expansions/API.md). Each builder edits only its own line.
// name: the official names (Tim 2026-12-30: "we should make the expansion names their official names"); plain text, so escape it in HTML.
// Game records keep the first names: STORED in js/gamelog.js.
// ready: false = never shown (open the page with ?x=all to try it). v = the ?v= of its files: raise it with every change.
(function (root) {
  'use strict';
  const LIST = {
    sea: { name: 'Seafarers', sub: 'Ships, new islands and gold', v: 7, ready: true, clash: ['ck', 'tb', 'ep'] },
    ck: { name: 'Cities & Knights', sub: 'Better cities, knights and a raider ship', v: 6, ready: true, clash: ['sea', 'tb', 'ep'] },
    tb: { name: 'Traders & Barbarians', sub: 'Small extra rules and 5 scenarios', v: 4, ready: true, clash: ['sea', 'ck', 'ep'] },
    ep: { name: 'Explorers & Pirates', sub: 'Sail out and discover the map', v: 6, ready: true, clash: ['sea', 'ck', 'tb'] },
  };
  if (typeof module !== 'undefined' && module.exports) module.exports = LIST; else root.CatanXList = LIST;
})(typeof window !== 'undefined' ? window : globalThis);
