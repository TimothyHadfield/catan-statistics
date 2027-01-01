// The notice in the middle (Tim 2026-12-31: "A lot of the time something happens to you specifically like an attack or steal
// ... there should be a notice on the screen in the middle that says what happened ... not on the side and have it skipped by
// quickly"). Two parts:
// - base(): which new log entries are big for this seat, and what to say. Pure; expansions add theirs with their ui's notice().
// - box: one card over the board. What happens while it is open joins it. It never covers the panel or the hand, so an answer
//   can always be given; "See the board" makes it one line. The page decides whether the computers wait for it (app.js).
// A note = { t: title, d: [lines], nums: [[label, number, colour]], good, small }. All plain text.
(function (root) {
  'use strict';
  const node = typeof module !== 'undefined' && module.exports;
  const some = (n, what) => `${n} ${what}${n === 1 ? '' : 's'}`;
  // how somebody came to rob: the last thing they did that allows it
  function robbedHow(g, e, o) {
    for (let i = g.log.length - 1; i >= 0; i--) {
      const q = g.log[i]; if (q.n >= e.n || q.p !== e.p) continue;
      if (q.k === 'roll') return q.d && q.d[0] + q.d[1] !== 7 ? '' : 'They rolled a 7.';
      if (q.k === 'play' || q.k === 'ck.play') return `They played ${o.card(q.card)}.`;
      if (q.k === 'ck.chase') return `Their knight chased the ${q.pirate ? 'pirate' : 'robber'}.`;
      if (q.k === 'end') return '';
    }
    return '';
  }
  // g = the table as this seat sees it. newer = the log entries since the last look. o = { res: names of the cards, card(id): name of
  // a played card, lost: cards just lost to a Monopoly (or null), acts: seats that must act now }
  function base(g, seat, e, newer, o) {
    if (!(seat >= 0) || !g.players[seat]) return null;
    const who = (g.players[e.p] || {}).name, me = e.p === seat;
    if (e.k === 'robber' && e.from === seat && !me) return { t: `${who} robbed you${e.pirate ? ' with the pirate' : ''}`, d: [e.r >= 0 ? `You lost 1 ${o.res[e.r]}.` : 'You had no cards to take.', robbedHow(g, e, o)].filter(Boolean) };
    if (e.k === 'roll' && g.phase === 'discard' && g.discard && g.discard[seat] && o.acts.includes(seat)) {
      const R = g.players[seat].res, n = Array.isArray(R) ? R.reduce((a, b) => a + b, 0) : R;
      return { t: `${me ? 'You' : who} rolled a 7`, d: [`You hold ${some(n, 'card')}: too many.`, `Give back ${g.discard[seat]}.`] };
    }
    if (e.k === 'play' && e.card === 'M' && !me && o.lost > 0) return { t: `${who} played ${o.card('M')}: all ${o.res[e.r]}`, d: [`You lost ${o.lost} ${o.res[e.r]}.`] };
    if ((e.k === 'longest' || e.k === 'army') && e.from === seat && !me) return { t: e.p >= 0 ? `${who} took ${e.k === 'army' ? 'Largest Army' : 'Longest Road'} from you` : `You lost ${e.k === 'army' ? 'Largest Army' : 'Longest Road'}`, d: ['You lose its 2 points.'] };
    return null;
  }

  // ---- the box. L[seat] = notes waiting for that seat (pass-the-phone: each player gets their own)
  const SHOWN = 4500; // ms on screen when nobody is asked to confirm it
  let L = {}, key = '', small = false, wake = 0, gone = 0, shown = '', since = 0;
  const opts = { wait: true, over: () => null, ok: () => {} };
  const esc = s => String(s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const nums = N => `<div class="nt-n">${N.map(([l, n, col]) => `<span><strong${col ? ` style="color:${col}"` : ''}>${esc(n)}</strong>${esc(l)}</span>`).join('<i>against</i>')}</div>`;
  const noteHTML = q => `<div class="nt-1${q.small ? ' sm' : ''}"><b>${esc(q.t)}</b>${q.nums ? nums(q.nums) : ''}${(q.d || []).map(s => `<div>${esc(s)}</div>`).join('')}</div>`;
  const box = () => document.getElementById('notice'), list = seat => L[seat] || [], open = seat => list(seat).length > 0;
  const setup = o => Object.assign(opts, o);
  function hide() { clearTimeout(wake); clearTimeout(gone); shown = ''; since = 0; if (typeof document !== 'undefined' && box()) box().remove(); }
  function clear() { L = {}; small = false; hide(); }
  function game(k) { if (k !== key) { key = k; clear(); } } // another game: the old one's notes go
  function add(seat, notes) {
    if (!notes.length) return; const A = opts.wait ? list(seat).concat(notes) : notes.slice(); // nobody confirms: only the newest
    L[seat] = A.slice(-30); small = false;
  }
  function done(seat) { delete L[seat]; small = false; hide(); }
  const seen = () => (since ? Date.now() - since : 0); // how long it has been on screen
  function tap(e) {
    const q = e.target.closest('[data-nt]'), s = +e.currentTarget.dataset.seat; if (!q) return;
    if (q.dataset.nt === 'ok') { done(s); opts.ok(s); } else { small = !small; show(s, 0); }
  }
  // draw it for this seat over the board; at = the moment (ms) it may appear: the dice land first
  function show(seat, at) {
    const N = list(seat), r = N.length ? opts.over() : null; clearTimeout(wake);
    if (!r || !r.width) { hide(); return; }
    let b = box(); if (!b && at > Date.now()) { wake = setTimeout(() => show(seat, 0), at - Date.now()); return; }
    if (!b) { b = document.createElement('div'); b.id = 'notice'; b.setAttribute('role', 'alertdialog'); b.setAttribute('aria-label', 'What happened'); b.addEventListener('click', tap); document.body.appendChild(b); since = Date.now(); }
    const sig = [seat, small, opts.wait, JSON.stringify(N)].join('|');
    if (sig !== shown) { // drawn again only when it says something else, so a redraw of the table never takes the button from under a finger
      shown = sig; b.dataset.seat = seat; b.className = 'notice' + (small ? ' min' : '') + (opts.wait ? '' : ' pass') + (N.every(q => q.good || q.small) ? ' calm' : '');
      b.innerHTML = small ? `<button class="nt-line" data-nt="see" aria-label="Show it again">${esc(N[N.length - 1].t)}</button><button class="btn sm primary" data-nt="ok">OK</button>`
        : `<div class="nt-l">${N.map(noteHTML).join('')}</div>${opts.wait ? '<div class="nt-b"><button class="btn" data-nt="see">See the board</button><button class="btn primary" data-nt="ok">OK</button></div>' : ''}`;
      const l = b.querySelector('.nt-l'); if (l) l.scrollTop = l.scrollHeight;
      clearTimeout(gone); if (!opts.wait) gone = setTimeout(() => done(seat), SHOWN);
    }
    const w = Math.min(r.width - 12, 340);
    Object.assign(b.style, { width: w + 'px', left: r.left + (r.width - w) / 2 + 'px', maxHeight: r.height - 8 + 'px', top: (small ? r.top + 4 : r.top + r.height / 2) + 'px' });
  }
  const api = { base, robbedHow, setup, game, clear, add, open, done, seen, show, list };
  if (node) module.exports = api; else root.CatanNotice = api;
})(typeof window !== 'undefined' ? window : globalThis);
