// The page's side of the Expert computer: asks js/expert-worker.js (a Web Worker) for a move so the screen never
// freezes, and falls back to Hard when the worker is missing, fails or takes too long. The card-counting notes
// (Expert's tracker) live here, in the caller's Map, and travel to the worker with each question.
//   const XC = CatanExpertClient.make({ Expert, Own, AI, E, worker: () => new Worker('js/expert-worker.js?v=1'), timeoutMs: 4000 });
//   XC.move(st, seat, memory, knobs).then(({ a, by, ver, ms }) => ...)   by = 'expert' | 'hard' (fallback), ver = which Expert
// Own (js/own/own-expert.js) = Expert v5.2: asked when knobs.ver names one of its versions, or no version is named and it covers the game. A move
// it can't give, or that breaks the rules, is v4.2's (Expert); XC.own counts both. XC.warm(ver) loads that version's weights ahead of time.
// Ahead (js/own/look-client.js) = the look-ahead, for a seat marked players[seat].ahead: asked when move() gets a budget; what it can't give is
// played by the Expert it is made of (Ahead.rest, v5.1), so a new Expert doesn't change that computer.
(function (root) {
  'use strict';
  const FIRST = 20000; // its weights may still be on their way: wait longer until they are here
  function make(o) {
    const { Expert, Own, AI, Ahead } = o, timeoutMs = o.timeoutMs || 4000, capMs = o.capMs || 2500;
    let w = null, broken = false, seq = 0; const ready = {}, warmed = {}; // by the name of the weights
    const waiting = new Map(), own = { moves: 0, fell: 0, last: null };
    function worker() {
      if (w || broken || !o.worker) return w;
      try {
        w = o.worker();
        w.onmessage = ev => { const d = ev.data || {}, f = waiting.get(d.id); if (f) { waiting.delete(d.id); f(d); } };
        w.onerror = () => { broken = true; for (const f of waiting.values()) f({ error: 'worker error' }); waiting.clear(); };
      } catch (e) { broken = true; w = null; }
      return w;
    }
    // Hard plays the seat when Expert can't (same table, the seat counted as a Hard computer for this move)
    function hard(st, seat, rng) {
      const s = Object.assign({}, st, { players: st.players.map((P, i) => (i === seat ? Object.assign({}, P, { level: 'hard' }) : P)) });
      return AI.choose(s, seat, rng || Math.random);
    }
    // one question to the worker -> its answer, or { error }
    function ask(msg, wait) {
      return new Promise(res => {
        const ww = worker(); if (!ww) { res({ error: 'no worker' }); return; }
        const id = ++seq, timer = setTimeout(() => { waiting.delete(id); res({ error: 'timeout' }); }, wait);
        waiting.set(id, d => { clearTimeout(timer); res(d); });
        try { ww.postMessage(Object.assign({ id }, msg)); } catch (e) { waiting.delete(id); clearTimeout(timer); res({ error: 'post failed' }); }
      });
    }
    const legal = (st, seat, a) => { try { o.E.apply(JSON.parse(JSON.stringify(st)), seat, a); return true; } catch (e) { return false; } };
    /** Does our own network play this game? ver = the version a benchmark names, if any. */
    const owns = (st, ver) => !!Own && (ver ? Own.has(ver) : Own.covers(st));
    /** Which of its versions plays this seat: the one a benchmark names, the look-ahead's own, or today's. */
    const version = (st, seat, ver) => ver || (Ahead && Ahead.rest && st.players[seat].ahead ? Ahead.rest : Own.VERSION);
    function warm(ver) {
      const n = Own && Own.weights(ver); if (!n || ready[n] || warmed[n]) return;
      warmed[n] = ask({ warm: true, ver: ver || Own.VERSION }, 60000).then(d => { ready[n] = ready[n] || !!d.ok; warmed[n] = null; });
    }
    /** Does this seat look ahead in this game? */
    // the seat's view for it; the engine's list of answers to an offer says beforehand who can't pay: nobody may know that of those who answer later
    function farView(st, seat) {
      const v = Expert.seatView(Object.assign({}, st, { hist: undefined, histVp: undefined }), seat), O = v.offer, turn = q => (q - O.from + st.n) % st.n;
      if (O && O.stage === 'ask' && O.resp) v.offer = Object.assign({}, O, { resp: O.resp.map((x, q) => (turn(q) > turn(seat) ? null : x)) }); return v;
    }
    const aheads = (st, seat, ver) => !!Ahead && !ver && !!st.players[seat].ahead && st.n === 4 && !(st.rules && st.rules.trade) && Ahead.ok() && owns(st); // Standard trading only
    async function move(st, seat, memory, knobs, rng, budget) {
      const ctx = { memory, knobs, key: o.key ? o.key(st) : 'game' }, mine = owns(st, knobs && knobs.ver), ver = mine && version(st, seat, knobs && knobs.ver), net = mine && Own.weights(ver), t0 = Date.now();
      const far = !!budget && aheads(st, seat, knobs && knobs.ver); ctx.pub = far;
      if (mine) ctx.knobs = knobs = null; // if it can't, today's v4.2 can
      Expert.observe(st, seat, ctx); // the tracker follows the log on this side
      const view = Expert.seatView(st, seat), key = ctx.key + ':' + seat, notes = mine && memory ? Own.observe(st, seat, ctx) : null;
      const done = more => Object.assign({ ms: Date.now() - t0 }, more), stop = error => done({ a: hard(st, seat, rng), by: 'hard', error });
      const fell = why => { own.fell++; own.last = why; if (typeof console !== 'undefined') console.warn('Expert ' + ver + ' did not play a move:', why); };
      if (far) {
        const d = await Ahead.move({ view: farView(st, seat), seat, notes, tracker: memory.get(key) || null, budget, seed: Math.floor(Math.random() * 2147483647) });
        if (d.gone) return done({ gone: true }); // a newer question took its place
        if (d.a && legal(st, seat, d.a)) { Own.keep(memory, ctx.key, seat, d.notes); return done({ a: d.a, by: 'expert', ver, ahead: true, think: d.ms, looks: d.looks }); }
        if (d.a) Ahead.fell++; if (typeof console !== 'undefined') console.warn('The look-ahead did not play a move:', d.error || 'move refused ' + JSON.stringify(d.a));
      }
      if (!worker()) { // no worker (old browser / Node): think here, with the time cap as a safety net
        if (mine) fell('no worker');
        try { return done({ a: Expert.decide(view, seat, rng || Math.random, Object.assign({}, ctx, { deadline: now() + capMs })), by: 'expert', ver: Expert.VERSION }); }
        catch (e) { return stop(String(e && e.message || e)); }
      }
      const q = { view, seat, knobs: knobs || null, key: ctx.key, tracker: memory ? memory.get(key) || null : null, capMs, seed: Math.floor(Math.random() * 2147483647) };
      let d = await ask(mine ? Object.assign({ own: true, notes, ver }, q) : q, mine && !ready[net] ? Math.max(FIRST, timeoutMs) : timeoutMs);
      if (mine) {
        if (d.a && d.ver === ver) {
          ready[net] = true;
          if (legal(st, seat, d.a)) { own.moves++; if (memory) Own.keep(memory, ctx.key, seat, d.notes); return done({ a: d.a, by: 'expert', ver: d.ver, think: d.ms }); }
          fell('move refused ' + JSON.stringify(d.a)); d = await ask(q, timeoutMs);
        } else { fell(d.fell || d.error || 'no move'); if (!d.a && d.error !== 'timeout') d = await ask(q, timeoutMs); }
      }
      if (d.error || !d.a) return stop(d.error || 'no move');
      if (d.tracker && memory) memory.set(key, d.tracker);
      return done({ a: d.a, by: 'expert', ver: (knobs && knobs.ver) || Expert.VERSION, think: d.ms });
    }
    const now = () => (typeof performance !== 'undefined' ? performance.now() : Date.now());
    return { move, hard, owns, aheads, version, warm, own, terminate() { if (w) w.terminate(); w = null; } };
  }
  const api = { make };
  if (typeof module !== 'undefined' && module.exports) module.exports = api; else root.CatanExpertClient = api;
})(typeof self !== 'undefined' ? self : typeof window !== 'undefined' ? window : globalThis);
