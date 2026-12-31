// js/standin.js: a player leaves an online game and a computer of their strength plays on. The same file in every game;
// it finds this game's own adapter. The wiring itself is checked on real pages (progress.md).
const { test } = require('node:test');
const assert = require('node:assert');
const fs = require('fs'), path = require('path');
const js = f => path.join(__dirname, '../js', f), has = f => fs.existsSync(js(f));
const SI = require('../js/standin.js');

// 40 finished games look like the profile kit's log: l the computers' level, n players, r w/l/d/p/a, h help, c challenge
const games = (l, w, lost, more) => [...Array(w).fill('w'), ...Array(lost).fill('l')].map(r => Object.assign({ l, n: 2, r }, more));

test('level: the strongest computer they win their even share against, over 10 games', () => {
  assert.equal(SI.level([]), 'medium');
  assert.equal(SI.level(null), 'medium');
  assert.equal(SI.level(games('hard', 9, 0)), 'medium', '9 games are too few');
  assert.equal(SI.level(games('hard', 5, 5)), 'hard');
  assert.equal(SI.level(games('hard', 4, 6)), 'medium');
  assert.equal(SI.level([...games('expert', 5, 5), ...games('medium', 20, 0)]), 'expert');
  assert.equal(SI.level([...games('expert', 1, 20), ...games('hard', 12, 6)]), 'hard');
  assert.equal(SI.level(games('easy', 9, 1)), 'easy', 'only ever beat Easy');
  assert.equal(SI.level(games('easy', 2, 10)), 'easy');
  assert.equal(SI.level([...games('easy', 10, 0), ...games('medium', 1, 11)]), 'easy');
  assert.equal(SI.level(games('mixed', 20, 0)), 'medium', 'a table of mixed computers says nothing');
});
test('level: four players make 1 in 4 an even share; draws are half', () => {
  assert.equal(SI.level(games('hard', 3, 9, { n: 4 })), 'hard');
  assert.equal(SI.level(games('hard', 2, 10, { n: 4 })), 'medium');
  assert.equal(SI.level(Array(10).fill({ l: 'hard', n: 2, r: 'd' })), 'hard');
});
test('level: help counts only where the game counts it; given-up games only as a lost challenge', () => {
  assert.equal(SI.level(games('hard', 10, 0, { h: 1 })), 'medium');
  assert.equal(SI.level(games('hard', 10, 0, { h: 1 }), true), 'hard');
  assert.equal(SI.level([...games('hard', 6, 4), ...Array(9).fill({ l: 'hard', n: 2, r: 'a' })]), 'hard');
  assert.equal(SI.level([...games('hard', 6, 4), ...Array(9).fill({ l: 'hard', n: 2, r: 'a', c: 1 })]), 'medium');
});

const snap = (o) => Object.assign({ code: '12', status: 'playing', mySeat: 0, pub: {}, seats: [{ kind: 'human', name: 'Ann' }, { kind: 'human', name: 'Ben' }] }, o);
test('act: only the level name goes along, once, and Medium when there are no stats', () => {
  const a = { type: 'x', k: 1 }, rec = () => games('hard', 20, 0);
  assert.deepEqual(SI.act(a, snap({ code: 'a1' }), rec), { type: 'x', k: 1, lv: 'hard' });
  assert.deepEqual(a, { type: 'x', k: 1 }, 'the caller keeps its own move');
  assert.equal(SI.act(a, snap({ code: 'a1', pub: { lv: { 0: 'hard' } } }), rec), a, 'known: nothing more is sent');
  assert.equal(SI.act(a, snap({ code: 'a2' }), () => { throw new Error('no stats'); }).lv, 'medium');
  assert.equal(SI.act(a, snap({ code: 'a3' }), () => []).lv, 'medium');
});
test('left: the text, for the others only, once', () => {
  const gone = lv => snap({ pub: { lv }, seats: [{ kind: 'human', name: 'Ann' }, { kind: 'computer', name: 'Ben (computer)' }] });
  assert.equal(SI.left(snap(), gone({ 1: 'hard' })), 'Ben left. A Hard computer is playing now.');
  assert.equal(SI.left(snap(), gone({ 1: 'expert' })), 'Ben left. A Hard computer is playing now.', 'Expert plays as Hard here, and says so');
  assert.equal(SI.left(snap(), gone({ 1: 'easy' })), 'Ben left. An Easy computer is playing now.');
  assert.equal(SI.left(snap(), gone(undefined)), 'Ben left. A Medium computer is playing now.');
  assert.equal(SI.left(gone({}), gone({})), '');
  assert.equal(SI.left(gone({}), snap()), null, 'coming back');
  assert.equal(SI.left(null, gone({})), '');
  assert.equal(SI.left(snap({ status: 'lobby' }), gone({})), '', 'seats filled at Start');
  assert.equal(SI.left(snap({ code: '99' }), gone({})), '', 'another room');
  assert.equal(SI.left(snap({ mySeat: 1 }), Object.assign(gone({}), { mySeat: 1 })), '', 'my own seat while I was away');
});

test("this game: the level stays in the table's state, and that computer is the one that plays", () => {
  let G, O = {}, back;
  if (has('adapter.js')) G = require(js('adapter.js')).game;
  else if (has('skgame.js')) G = require(js('skgame.js')).game;
  else {
    const T = require(js('engine.js')); G = require(js('online-game.js')).game;
    T.register(JSON.parse(fs.readFileSync(path.join(__dirname, '../maps/usa.json'), 'utf8'))); O = { mapId: 'usa' };
  }
  let seen = null;
  const spy = Object.assign({}, G, { bot(ctx, s, rng) { seen = ctx.state.players[s].level; return G.bot(ctx, s, rng); } }), W = SI.wrap(spy);
  let x = 7; const rng = () => (x = (x * 16807) % 2147483647) / 2147483647;
  let st = W.setup(3, O, rng, [{ kind: 'human', name: 'Ann' }, { kind: 'human', name: 'Ben' }, { kind: 'human', name: 'Cat' }]);
  const ctx = s => ({ state: st, pub: W.publicView(st), mine: W.privateView(st, s) });
  const tell = { 0: 'expert', 1: 'easy' }, plays = { 0: 'hard', 1: 'easy' }, sent = {};
  for (let i = 0; i < 40 && !W.isOver(st); i++) {
    const s = W.toAct(st)[0], a = W.bot(ctx(s), s, rng);
    if (sent[s]) assert.equal(seen || 'medium', plays[s] || 'medium'); else if (tell[s]) assert.ok(!seen || seen === 'medium');
    back = JSON.stringify(st.players[s].level);
    st = W.apply(JSON.parse(JSON.stringify(st)), s, tell[s] && !sent[s] ? Object.assign({}, a, { lv: tell[s] }) : a, rng); sent[s] = 1;
    assert.equal(JSON.stringify(st.players[s].level), back, 'the seat itself is not marked as a computer');
  }
  assert.deepEqual(st.lv, tell); assert.deepEqual(W.publicView(st).lv, tell, 'everyone gets it with the table');
  assert.ok(!/"lv":"/.test(JSON.stringify(Object.assign({}, st, { lv: 0 }))), 'the move is stored without it');
  st = W.apply(st, W.toAct(st)[0], Object.assign(W.bot(ctx(W.toAct(st)[0]), W.toAct(st)[0], rng), { lv: 'rubbish' }), rng); assert.deepEqual(st.lv, tell, 'not a level: ignored');
});

// 2026-12-30: a save fails, that message stays up for a while, and meanwhile Ben leaves, Dan is gone and comes back
test('several leave while another message is up: each is said once it goes, except who came back', async () => {
  const wait = ms => new Promise(r => setTimeout(r, ms)), keep = {}; for (const k of ['document', 'getComputedStyle', 'innerHeight']) keep[k] = globalThis[k];
  const box = { textContent: 'The save failed', hidden: false, style: {}, classList: { contains: () => false }, getClientRects() { return this.hidden ? [] : [1]; }, getBoundingClientRect: () => ({ left: 0, right: 9, top: 0, bottom: 9, height: 9 }) };
  Object.assign(globalThis, { document: { querySelectorAll: () => [] }, getComputedStyle: () => ({ opacity: 1 }), innerHeight: 800 });
  const said = [], o = { el: () => box, sheet: () => null, toast: t => { said.push(t); box.textContent = t; box.hidden = false; } };
  const H = n => ({ kind: 'human', name: n }), C = n => ({ kind: 'computer', name: n + ' (computer)' }), snap = (...seats) => ({ status: 'playing', code: '42', mySeat: 0, pub: {}, seats });
  let was = snap(H('Ann'), H('Ben'), H('Cat'), H('Dan')); const next = (...seats) => { const s = snap(...seats); SI.say(SI.left(was, s), o); was = s; };
  try {
    next(H('Ann'), C('Ben'), H('Cat'), H('Dan')); await wait(100); next(H('Ann'), C('Ben'), H('Cat'), C('Dan')); await wait(100); next(H('Ann'), C('Ben'), C('Cat'), C('Dan')); await wait(100);
    next(H('Ann'), C('Ben'), C('Cat'), H('Dan')); await wait(1000); assert.deepEqual(said, [], 'the other message is still up');
    box.hidden = true; await wait(300); assert.deepEqual(said, ['Ben left. A Medium computer is playing now. Cat left. A Medium computer is playing now.']);
    await wait(1600); box.hidden = true; await wait(200); next(H('Ann'), C('Ben'), H('Cat'), H('Dan')); next(H('Ann'), C('Ben'), H('Cat'), C('Dan')); await wait(1100); assert.deepEqual(said.slice(1), ['Dan left. A Medium computer is playing now.'], 'nothing is said again');
    await wait(1600); box.hidden = true; await wait(200);
    next(H('Ann'), C('Ben'), C('Cat'), C('Dan')); next(H('Ann'), C('Ben'), H('Cat'), C('Dan')); await wait(1100); assert.equal(said.length, 2, 'back before it was said: nothing');
  } finally { Object.assign(globalThis, keep); }
});
