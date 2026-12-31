// Shared by the look-ahead's tools: the shipped net, the reference player (t32p of docs/own-deep-plan.md) and a table of four.
'use strict';
const path = require('path'), J = f => path.join(__dirname, '../../js', f);
const E = require(J('engine.js')), X = require(J('own/own-expert.js')), Net = require(J('own/own-net.js')), P = require(J('own/own-player.js')), D = require(J('own/own-deep.js'));
const { mulberry } = require('../../tests/arena.js');
const { MASTER } = require(J('own/look-client.js')), LIMITS = MASTER.limits, T32P = { top: 4, min: 0.02, sure: 0.9, worlds: 32, rounds: 2, c: 0.01, z: 0, halve: true };
const SETUP = { plans: { all: T32P }, limits: LIMITS, everyone: LIMITS, looks: 12 };
const weights = () => X.buffer(require(J('nets/expert-net-w-' + MASTER.weights + '.js')));
const newGame = seed => E.newGame([0, 1, 2, 3].map(i => ({ name: 'P' + i, kind: 'cpu', level: 'expert' })), {}, seed);
module.exports = { MASTER, E, X, Net, P, D, mulberry, LIMITS, T32P, SETUP, weights, newGame };
