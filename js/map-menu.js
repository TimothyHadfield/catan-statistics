// What the new-game screens say about a map, worked out from the map itself, never from a list kept by hand:
//   changes(deal, more)  which parts of the board another deal really changes, by dealing a few and comparing them
//   say(list)            the words on the shuffle button: "Shuffle tiles, numbers, ports"
// Used by js/app.js (window.CatanMaps) and tests/map-menu.test.js.
(function (root, make) { if (typeof module === 'object' && module.exports) module.exports = make(); else root.CatanMaps = make(); })(typeof self !== 'undefined' ? self : this, function () {
  const PARTS = [['shapes', 'islands'], ['tiles', 'tiles'], ['numbers', 'numbers'], ['ports', 'ports']];
  const DEALS = 5;
  /** What a player sees of a dealt board, part by part. more(g) = harbours an expansion draws itself: { edge: type }. */
  function parts(g, more) {
    const ports = g.ports.map(p => p.e + ':' + p.type).concat(Object.entries((more && more(g)) || {}).map(([e, t]) => e + ':' + t)).sort();
    return { shapes: JSON.stringify(g.desc || 0) + g.hexRes.map(r => (r === -2 ? 0 : 1)).join(''), tiles: g.hexRes.join(), numbers: g.hexNum.join(), ports: ports.join() };
  }
  /** deal(seed) -> a new game of this map, for these players and options. */
  function changes(deal, more) {
    const L = Array.from({ length: DEALS }, (_, i) => parts(deal(101 + i * 7919), more));
    return PARTS.map(p => p[0]).filter(k => L.some(q => q[k] !== L[0][k]));
  }
  const words = list => PARTS.filter(p => list.includes(p[0])).map(p => p[1]).join(', ');
  /** The words on the shuffle button. */
  const say = list => (list.length ? 'Shuffle ' + words(list) : 'This map can\'t be shuffled');
  return { changes, words, say, parts };
});
