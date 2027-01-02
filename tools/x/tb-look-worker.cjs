// A TEST, not on the site: the Node twin of js/own/look-worker.js for tb-look.cjs. Plays made-up tables on and says how they went.
// workerData = the options of make(). In: { job, at, S: { me }, g: { w, forced, rounds, seed } } -> { job, at, v, calls: moves refused in it } or
// { job, at, error }. Nothing here ever holds the real table.
'use strict';
const { parentPort, workerData } = require('worker_threads'), ai = require(`./${workerData.x || 'tb'}-look.cjs`).make(workerData);
parentPort.on('message', d => {
  try { const b = ai.stats.broken, v = ai.playout(d.g.w, d.S.me, d.g.forced, d.g.rounds, d.g.seed); parentPort.postMessage({ job: d.job, at: d.at, v, calls: ai.stats.broken - b }); } catch (e) { parentPort.postMessage({ job: d.job, at: d.at, error: String((e && e.stack) || e) }); }
});
parentPort.postMessage({ ready: true });
