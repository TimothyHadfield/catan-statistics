// The look of the board and cards, picked in Settings ("Theme"): Classic (js/board-art.js as it is), Clear colors.
// Only what this device draws: kept in localStorage catan.settings.look, never sent to other players, no rule or
// name depends on it. Loaded by Online play and the In-person page right after board-art.js, whose lists it changes
// in place; Classic puts the very same strings back. Listeners (on) draw again after a change.
(function (root) {
  'use strict';
  const ART = root.CatanArt, doc = typeof document !== 'undefined' ? document : null;
  const LIST = [['classic', 'Classic'], ['clear', 'Clear colors']], known = id => (LIST.some(l => l[0] === id) ? id : 'classic');
  const BASE = { col: ART.RES_COL.slice(), icon: ART.RES_ICON.slice(), defs: ART.DEFS, xdefs: ART.XDEFS };
  // ---- Clear colors: the same drawings in colours that stay apart for every kind of colour blindness. Measured
  // (tests/looks.test.js): the two most alike tiles differ 11 or more (OKLab x 100; Classic: 2.5, sheep and wheat).
  const CLEAR = {
    '#3f7d3a': '#05381d', '#2c5f2a': '#2c6a41', // wood: very dark green, lighter pines
    '#b55a3c': '#c65b4c', '#8c3e27': '#8a3527', '#7d3522': '#7d2c20', // brick: red
    '#8fbf5a': '#96f081', '#6f9f42': '#5fb04d', // sheep: light green
    '#e2b845': '#d9ab06', '#b78b26': '#8f6d00', // wheat: strong yellow
    '#8a929b': '#8690a3', '#6c737c': '#59637a', // ore: blue grey
    '#dcc48e': '#f6f2e3', '#c4a76b': '#d6c8a2', // desert: nearly white
    '#4f93b8': '#1c78ae', '#2f6d92': '#0b5485', // sea: deep blue
    '#c9972b': '#7f4905', '#a87817': '#5f3400', // gold: dark bronze with bright coins
  };
  const recolour = s => s.replace(/#[0-9a-f]{6}/g, h => CLEAR[h] || h);

  let now = 'classic';
  const subs = [];
  function use(id) {
    now = known(id); const f = now === 'clear' ? recolour : s => s;
    BASE.col.forEach((c, r) => { ART.RES_COL[r] = f(c); });
    BASE.icon.forEach((c, r) => { ART.RES_ICON[r] = f(c); });
    ART.DEFS = f(BASE.defs); ART.XDEFS = f(BASE.xdefs);
    if (doc) { if (now === 'classic') delete doc.documentElement.dataset.look; else doc.documentElement.dataset.look = now; }
  }
  const tell = () => subs.forEach(f => f(now));
  function set(id) { if (known(id) === now) return; use(id); tell(); }
  const saved = () => { try { return known(JSON.parse(root.localStorage.getItem('catan.settings') || '{}').look); } catch (e) { return 'classic'; } };
  if (doc) { use(saved()); root.addEventListener('storage', e => { if (e.key === 'catan.settings' || e.key === null) set(saved()); }); } // In-person sits in its own frame
  root.CatanLooks = { LIST, CLEAR, get: () => now, set, on: f => { subs.push(f); return () => { const i = subs.indexOf(f); if (i >= 0) subs.splice(i, 1); }; } };
})(typeof window !== 'undefined' ? window : globalThis);
