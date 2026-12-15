// Exploiter bots (tests/bots/, Expert plan phase 0): each plays legal whole games at a table of frozen Hard
// and really shows its one habit.
'use strict';
const test = require('node:test');
const assert = require('node:assert');
const E = require('../js/engine.js');
const H = require('./hard-2026-12.js');
const { mulberry } = require('./arena.js');

// one 4-player game, bot in seat 0, frozen Hard elsewhere; target = seat 1. onMove sees every bot move.
function play(bot, seed, onMove) {
  let st = E.newGame(Array.from({ length: 4 }, (_, i) => ({ name: 'P' + i, kind: 'cpu', level: 'hard' })), {}, seed);
  const ctx = { target: 1 }, rng = mulberry(seed);
  let moves = 0;
  while (st.phase !== 'over') {
    const p = E.actors(st)[0];
    const a = p === 0 ? bot.choose(st, p, rng, ctx) : H.choose(st, p, rng);
    if (p === 0) onMove(st, a);
    st = E.apply(st, p, a); // throws on an illegal move
    assert.ok(++moves < 60000, 'game finishes');
  }
  return st;
}

test('trade spammer: makes the engine maximum of 3 offers in a turn, and trades', () => {
  const bot = require('./bots/trade-spammer.js');
  let offers = 0, three = 0, deals = 0;
  for (const seed of [3, 8]) {
    const st = play(bot, seed, (s, a) => { if (a.t === 'offer') { offers++; if (s.offers === 2) three++; } if (a.t === 'deal') deals++; });
    assert.ok(st.winner >= 0);
  }
  assert.ok(three >= 5, 'third offers in a turn: ' + three);
  assert.ok(offers >= 60 && deals >= 1, 'offers ' + offers + ', deals ' + deals); // Hard accepts few (measured 12-15: 113 offers, 1 deal in these 2 games)
});

test('robber-hater: every robber move it makes hits the target when the target has a tile', () => {
  const bot = require('./bots/robber-hater.js');
  let moved = 0, hit = 0, stoleTarget = 0;
  for (const seed of [3, 8, 21]) play(bot, seed, (s, a) => {
    if (a.t !== 'robber') return;
    moved++;
    const targetHas = E.robberHexes(s, 0).some(h => E.geo(s).hexVerts[h].some(v => s.vOwner[v] === 1));
    if (targetHas) { assert.ok(E.geo(s).hexVerts[a.h].some(v => s.vOwner[v] === 1), 'robber on a target tile'); hit++; }
    if (E.victims(s, 0, a.h).includes(1)) { assert.strictEqual(a.from, 1, 'steals from the target'); stoleTarget++; }
  });
  assert.ok(moved >= 3 && hit === moved, 'robber moves ' + moved + ', on target ' + hit);
  assert.ok(stoleTarget >= 1);
});

test('7-hoarder: never builds or pays the bank below 8 cards, but does build', () => {
  const bot = require('./bots/seven-hoarder.js');
  let builds = 0;
  for (const seed of [3, 8]) play(bot, seed, (s, a) => {
    if ((s.phase === 'main' || s.phase === 'build') && ['road', 'settle', 'city', 'buy', 'bank'].includes(a.t)) {
      assert.ok(E.sum(s.players[0].res) >= 8, 'built with ' + E.sum(s.players[0].res) + ' cards');
      builds++;
    }
  });
  assert.ok(builds >= 5, 'builds: ' + builds);
});
