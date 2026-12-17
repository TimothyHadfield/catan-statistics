// Which of your cards just went to someone else, or came from them (Tim 2026-12-17: "when people steal from you
// it's hard to tell which card got stollen. could you like a -1 or something on or by that resource for a few
// seconds"). Pure: reads only the view the screen already has for this seat. A robber steal names its card only
// in the thief's and the victim's views (js/engine.js view() hides it, js/adapter.js gives it back to those two),
// so a third seat gets nothing here. Monopoly is public: the kind is in the log, and what each player lost is the
// public "Lost to monopoly" count (stats.monoLost), compared with the count the screen last saw.
(function (root) {
  'use strict';
  // entries: the log entries new since the screen last looked; prevMonoLost: stats[seat].monoLost then (or null)
  // returns [{ r, d }]: d < 0 = cards of kind r taken from you, d > 0 = cards of kind r you took
  function handMarks(g, seat, entries, prevMonoLost) {
    const out = [];
    if (!g || !(seat >= 0) || !g.players[seat] || !Array.isArray(g.players[seat].res)) return out;
    const monos = entries.filter(e => e.k === 'play' && e.card === 'M' && e.p !== seat);
    const lost = g.stats && g.stats[seat] && typeof prevMonoLost === 'number' ? g.stats[seat].monoLost - prevMonoLost : 0;
    for (const e of entries) {
      if (e.k === 'robber' && e.from >= 0 && e.r >= 0 && e.r < 5) {
        if (e.from === seat) out.push({ r: e.r, d: -1 });
        else if (e.p === seat) out.push({ r: e.r, d: 1 });
      } else if (e.k === 'play' && e.card === 'M' && e.r >= 0 && e.r < 5) {
        if (e.p === seat) { if (e.c > 0) out.push({ r: e.r, d: e.c }); }
        else if (e === monos[monos.length - 1] && lost > 0) out.push({ r: e.r, d: -lost });
      }
    }
    return out;
  }
  const api = { handMarks };
  if (typeof module !== 'undefined' && module.exports) module.exports = api; else root.CatanSteals = api;
})(typeof window !== 'undefined' ? window : globalThis);
