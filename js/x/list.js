// The expansions the page may offer (docs/expansions/API.md). Each builder edits only its own line.
// ready: false = never shown (open the page with ?x=all to try it). v = the ?v= of its files: raise it with every change.
(function (root) {
  'use strict';
  const LIST = {
    sea: { name: 'Islands', sub: 'Ships, new islands and gold', v: 6, ready: true, clash: ['ck', 'tb', 'ep'] },
    ck: { name: 'Cities and Knights', sub: 'Better cities, knights and a raider ship', v: 5, ready: true, clash: ['sea', 'tb', 'ep'] },
    tb: { name: 'Variants', sub: 'Small extra rules and 5 scenarios', v: 3, ready: true, clash: ['sea', 'ck', 'ep'] },
    ep: { name: 'Explorers', sub: 'Sail out and discover the map', v: 5, ready: true, clash: ['sea', 'ck', 'tb'] },
  };
  if (typeof module !== 'undefined' && module.exports) module.exports = LIST; else root.CatanXList = LIST;
})(typeof window !== 'undefined' ? window : globalThis);
