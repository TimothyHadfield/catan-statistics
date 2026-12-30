// In-person play: playing colours with names, finished games ("Past games") kept on this device, and
// recent player names. Tim 2026-11-29: "save the finished games to the user's account so that they can go
// to past history and whatnot? Also let the user name each color by the specific user."
// Pure + localStorage only (the account side is js/account.js). Every storage call is wrapped:
// private mode or blocked storage just means "nothing saved".
//
// A game record: { id, at (ms), players: [{c, name}] in turn order, winner: colour,
//   board: {hexes: [{resource, number, x, y}], ports}, start: {settlements, roads} (first 2 of each colour),
//   odds: {colour: whole %} at the start (or null), rolls: [dice sums], dots: {colour: {wood..ore, all}},
//   towns: {colour: towns placed by the end} }
(function (root) {
  'use strict';
  const HIST_KEY = 'catan.history', NAMES_KEY = 'catan.names', MAX_GAMES = 300, MAX_NAMES = 12, NAME_LEN = 16;
  const ALL = ['red', 'blue', 'white', 'orange', 'green', 'brown'];
  const DEFAULT = ['red', 'blue', 'white', 'orange'];
  const store = s => { try { return s || (typeof localStorage !== 'undefined' ? localStorage : null); } catch (e) { return null; } };
  const read = (k, s) => { try { const st = store(s); const v = st && st.getItem(k); return v ? JSON.parse(v) : null; } catch (e) { return null; } };
  const write = (k, v, s) => { try { const st = store(s); if (!st) return false; st.setItem(k, JSON.stringify(v)); return true; } catch (e) { return false; } };

  const cleanName = n => String(n == null ? '' : n).replace(/[\u0000-\u001f<>]/g, '').trim().slice(0, NAME_LEN);
  // colours: [{c, name}] in turn order; unknown colours and repeats dropped
  function cleanColors(list) {
    if (!Array.isArray(list)) return null;
    const seen = new Set(), out = [];
    list.forEach(x => { const c = x && (typeof x === 'string' ? x : x.c); if (ALL.includes(c) && !seen.has(c)) { seen.add(c); out.push({ c, name: cleanName(x.name) }); } });
    return out;
  }
  // tap a colour: off -> on (added at the end = next in turn order), on -> off
  function toggleColor(list, c) {
    if (!ALL.includes(c)) return list;
    return list.some(x => x.c === c) ? list.filter(x => x.c !== c) : list.concat([{ c, name: '' }]);
  }
  const label = (p, nice) => (p.name || nice);

  // the first 2 towns and roads of each playing colour (the starting position)
  function startOf(settlements, roads, colors) {
    const s = [], r = [];
    colors.forEach(({ c }) => { s.push(...settlements.filter(x => x.player === c).slice(0, 2)); r.push(...roads.filter(x => x.player === c).slice(0, 2)); });
    return { settlements: s, roads: r };
  }

  function makeRecord({ id, at, colors, winner, hexes, ports, settlements, roads, odds, rolls, dots, ck }) {
    const towns = {};
    colors.forEach(({ c }) => { towns[c] = settlements.filter(x => x.player === c).length; });
    return {
      id: id || newId(at), at: at || Date.now(), players: colors.map(({ c, name }) => ({ c, name: cleanName(name) })), winner,
      board: { hexes: hexes.map(h => ({ resource: h.resource, number: h.number, x: Math.round(h.x * 10) / 10, y: Math.round(h.y * 10) / 10 })), ports: ports.map(p => ({ vertex: p.vertex, type: p.type })) },
      start: startOf(settlements, roads, colors), odds: odds || null, rolls: rolls.slice(), dots: dots || {}, towns,
      ...(ck ? { ck } : {}), // Cities and Knights: {points: {colour: n}, lvl: {colour: [3 levels]}, landed} (js/tracker-ck.js summary)
    };
  }
  function newId(at) { return (at || Date.now()).toString(36) + Math.random().toString(36).slice(2, 8); }
  const okRecord = g => g && typeof g.id === 'string' && /^[A-Za-z0-9_-]{1,40}$/.test(g.id) && Number.isFinite(g.at) && Array.isArray(g.players) && typeof g.winner === 'string';

  // device list, newest first; `synced` = also on the account
  function list(s) { const a = read(HIST_KEY, s); return Array.isArray(a) ? a.filter(okRecord).sort((x, y) => y.at - x.at) : []; }
  function add(rec, s) {
    const a = list(s).filter(g => g.id !== rec.id);
    a.unshift(rec);
    return write(HIST_KEY, a.slice(0, MAX_GAMES), s);
  }
  function markSynced(ids, s) { const set = new Set(ids); return write(HIST_KEY, list(s).map(g => (set.has(g.id) ? Object.assign({}, g, { synced: true }) : g)), s); }
  // account list + device list, one row per game id (account copy wins), newest first
  function merge(account, device) {
    const m = new Map();
    (device || []).forEach(g => m.set(g.id, g));
    (account || []).forEach(g => { if (okRecord(g)) m.set(g.id, Object.assign({}, g, { synced: true })); });
    return [...m.values()].sort((x, y) => y.at - x.at);
  }

  // recent names: most recent first, no repeats (case-insensitive)
  function names(s) { const a = read(NAMES_KEY, s); return Array.isArray(a) ? a.filter(n => typeof n === 'string' && n) : []; }
  function rememberNames(list, s) {
    const out = [];
    list.concat(names(s)).map(cleanName).forEach(n => { if (n && !out.some(o => o.toLowerCase() === n.toLowerCase())) out.push(n); });
    return write(NAMES_KEY, out.slice(0, MAX_NAMES), s);
  }

  const api = { ALL, DEFAULT, NAME_LEN, cleanName, cleanColors, toggleColor, label, startOf, makeRecord, okRecord, list, add, markSynced, merge, names, rememberNames, HIST_KEY, NAMES_KEY };
  if (typeof module !== 'undefined' && module.exports) module.exports = api; else root.TrackerHistory = api;
})(typeof window !== 'undefined' ? window : globalThis);
