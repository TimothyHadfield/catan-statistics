// Online: a player leaves and a computer of THEIR strength plays on (Tim 2026-12-30: "say the player left and a ___
// computer is playing now, and make the computer corrisponding to the strength of the user, maybe medium as default").
// The same file in every game; nothing here knows a game's rules. Four steps, for any game on js/online.js whose
// computers read state.players[seat].level:
//   1. createOnline({ game: StandIn.wrap(game), ... })          the host keeps each player's level in state.lv
//   2. room.act(StandIn.act(action, snap, () => Profile.log())) my level's name travels once, with my first move
//   3. StandIn.left(before, snap)                               the text when a seat went from a player to a computer
//   4. StandIn.say(text, { toast, el, sheet })                  shows it, never over an open sheet
// Whoever leaves before their first move, has too few games, or runs an old page counts as Medium.
(function (root) {
  'use strict';
  const LV = ['easy', 'medium', 'hard', 'expert'], NAME = { easy: 'Easy', medium: 'Medium', hard: 'Hard', expert: 'Expert' };
  const MIN = 10; // finished games against a level before it says anything
  // online.js asks for a computer's move and needs it at once, on the host's page. Expert thinks in a worker and
  // answers later, so there it is Hard, and it is called Hard.
  const plays = lv => (lv === 'expert' ? 'hard' : LV.includes(lv) ? lv : 'medium');

  /** A player's level from the game log (Profile.log()): the strongest computer they win their even share against
   *  (1 in 2 with two players, 1 in 4 with four). help: also count games played with help. */
  function level(records, help) {
    const acc = {};
    for (const q of records || []) {
      if (!q || !LV.includes(q.l) || !(q.n >= 2) || (q.h && !help)) continue;
      const pts = q.r === 'w' ? 1 : q.r === 'd' ? 0.5 : q.r === 'l' || (q.r === 'a' && (q.c || q.b)) ? 0 : null; // a: given up, a loss where the game says so
      if (pts == null) continue;
      const a = acc[q.l] || (acc[q.l] = { g: 0, w: 0, even: 0 });
      a.g++; a.w += pts; a.even += 1 / q.n;
    }
    for (const lv of LV.slice().reverse()) if (acc[lv] && acc[lv].g >= MIN && acc[lv].w >= acc[lv].even - 1e-9) return lv;
    return acc.easy && acc.easy.g >= MIN ? 'easy' : 'medium';
  }

  /** The same game, with each player's level remembered and used when a computer has to play their seat. */
  function wrap(game) {
    return Object.assign({}, game, {
      apply(st, seat, action, rng) {
        const a = Object.assign({}, action), lv = a.lv; delete a.lv;
        const next = game.apply(st, seat, a, rng);
        if (LV.includes(lv)) next.lv = Object.assign({}, next.lv, { [seat]: lv });
        return next;
      },
      publicView(st) { const v = game.publicView(st); if (st.lv) v.lv = st.lv; return v; },
      bot(ctx, seat, rng) {
        const st = ctx.state, lv = st && st.lv && st.lv[seat];
        if (!lv) return game.bot(ctx, seat, rng);
        const players = st.players.map((P, i) => (i === seat ? Object.assign({}, P, { level: plays(lv) }) : P));
        return game.bot(Object.assign({}, ctx, { state: Object.assign({}, st, { players }) }), seat, rng);
      },
    });
  }

  /** My move, with my level's name on it until the table knows it. Nothing else about me is sent. */
  let mine = null;
  function act(action, snap, log, help) {
    const known = snap && snap.pub && snap.pub.lv;
    if (!snap || (known && known[snap.mySeat])) return action;
    if (!mine || mine.code !== snap.code) { let lv = 'medium'; try { lv = level(log(), help); } catch (e) { /* no stats here: Medium */ } mine = { code: snap.code, lv }; }
    return Object.assign({}, action, { lv: mine.lv });
  }

  /** What to say between two snapshots: "Ben left. A Hard computer is playing now.", '' for nothing new, or null when
   *  somebody has their seat back (what still waits to be said about them is out of date then). */
  let home = []; // names of the players who got their seat back in the snapshot just looked at
  function left(was, snap) {
    home = [];
    if (!was || !snap || was.status !== 'playing' || snap.status !== 'playing' || was.code !== snap.code) return '';
    const known = (snap.pub && snap.pub.lv) || {};
    home = snap.seats.filter((s, i) => s.kind === 'human' && was.seats[i] && was.seats[i].kind === 'computer').map(s => s.name);
    return snap.seats.map((s, i) => {
      const q = was.seats[i]; if (i === snap.mySeat || s.kind !== 'computer' || !q || q.kind !== 'human') return '';
      const nm = NAME[plays(known[i])];
      return `${q.name} left. ${/^[AEIOU]/.test(nm) ? 'An' : 'A'} ${nm} computer is playing now.`;
    }).filter(Boolean).join(' ') || (home.length ? null : '');
  }

  /** Shows text in the game's own small message. With a sheet open it sits above the sheet, and where there is no
   *  room it waits for the sheet to close. o = { toast(text), el() the message, sheet() the open sheet or null }. */
  let timer = null, since = 0; // since: when it came on screen, 0 = still waiting
  let words = []; // one sentence for each player; while they wait, a new one joins them and a returned player's goes
  function say(news, o) {
    if (!since) words = words.filter(q => !home.some(n => q.startsWith(n + ' left. ')));
    home = [];
    if (!news) { if (news === null && !since && !words.length) clearInterval(timer); return; }
    clearInterval(timer); words = (since ? [] : words).concat(news.match(/.+? is playing now\.(?= |$)/g) || news).map(q => q.trim()); since = 0;
    const asked = Date.now(); let seen = false, need = 90; // need: the height it takes, a guess until it has been measured
    // the kits' own My stats and Rules fill the screen, so with those open it always waits
    const box = () => { const s = [...document.querySelectorAll('.pf-ov, .coach-rules-back'), o.sheet()].find(e => e && e.getClientRects().length); return s ? s.getBoundingClientRect() : null; };
    const set = (t, top, bottom, vis, taps) => Object.assign(t.style, { top, bottom, visibility: vis, pointerEvents: taps });
    const place = t => {
      set(t, '', '', '', 'none');
      const s = box(), r = t.getBoundingClientRect(); need = r.height + 30; // 24 under it: Ticket to Ride's message slides 20 px while it fades
      if (!s || r.right <= s.left || r.left >= s.right || r.bottom <= s.top || r.top >= s.bottom) return true;
      const fits = s.top >= need;
      set(t, 'auto', innerHeight - s.top + 24 + 'px', fits ? '' : 'hidden', 'none');
      return fits;
    };
    const tick = () => {
      const text = words.join(' ');
      const t = o.el(), up = t && t.getClientRects().length && getComputedStyle(t).opacity > 0.05 ? t.textContent : '';
      if (!since) {
        if (Date.now() - asked < 800) return; // a host whose save is refused gets the player back at once: then nothing is said yet
        const s = box(); if (up || (s && s.top < need)) return; // waits for the game's own message to go, or the sheet to close
        if (t) t.hidden = false;
        o.toast(text); since = Date.now(); seen = false; place(o.el()); return;
      }
      if (up === text) seen = true;
      const over = !t || t.hidden || t.textContent !== text, age = Date.now() - since;
      if (!over && age < 5000 && place(t)) return;
      if (t) set(t, '', '', '', '');
      if (seen && (age >= 1500 || (over && !up))) { clearInterval(timer); since = 0; words = []; return; } // it has been read (a computer thinking hard on this page can hold up the screen until its time is over)
      if (!over) { if (t.classList.contains('show')) t.classList.remove('show'); else t.hidden = true; }
      since = 0; // a sheet or another message came over it: again after that
    };
    timer = setInterval(tick, 60); tick();
  }

  const api = { LV, level, plays, wrap, act, left, say };
  if (typeof module !== 'undefined' && module.exports) module.exports = api; else root.StandIn = api;
})(typeof window !== 'undefined' ? window : globalThis);
