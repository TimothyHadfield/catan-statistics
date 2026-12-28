// tools/gs-web/shadow.js without the original: a stand-in with random weights and our own player's answers plays the original's
// part through the same hooks, so the bookkeeping (which question belongs to which) and the planted faults can be tried here.
'use strict';
const test = require('node:test'), assert = require('node:assert'), fs = require('fs'), os = require('os'), path = require('path');
const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'gsweb-')); process.env.GSWEB_DIR = dir;
const { fakeFile } = require('../tools/gs-web/fake.js');
fs.writeFileSync(path.join(dir, 'gs-f32.bin'), Buffer.from(fakeFile(32, 5))); fs.writeFileSync(path.join(dir, 'gs-int8.bin'), Buffer.from(fakeFile(8, 5)));
const E = require('../js/engine.js'), Player = require('../js/gs/gs-player.js'), W = require('../tools/gs-web/player.js'), { shadow } = require('../tools/gs-web/shadow.js');
test.after(() => fs.rmSync(dir, { recursive: true, force: true }));

test('the check passes an equal player and catches a shifted input and a lost memory', () => {
  const out = {}, sh = shadow(['f32', 'shift', 'nomem'], out), seats = [0, 1, 2, 3], enc = a => Buffer.from(a.buffer, a.byteOffset, a.byteLength).toString('base64');
  let st = E.newGame(seats.map(i => ({ name: 'P' + i, kind: 'cpu', level: 'hard' })), {}, 77); const ai = Player.make(W.net('f32')); let k = 0;
  // random scores pick badly, so the stand-in sometimes takes a random legal move to get the game going
  const ctx = seats.map(s => ({ memory: new Map(), trace: t => { const a = ++k % 3 ? t.legal[(k * 7919) % t.legal.length] : t.pick; sh.asked(s, { a, legal: t.legal, x: enc(t.x), l: enc(t.logits), v: t.value }); return a; } }));
  sh.start(0, seats);
  for (let i = 0; k < 150 && st.phase !== 'over'; i++) {
    const p = E.actors(st)[0], a = ai.choose(st, p, Math.random, ctx[p]); sh.before(st, p, a); st = E.apply(st, p, a); sh.after(st); for (const s of seats) ai.observe(st, s, ctx[s]);
  }
  sh.end(); const f = out.f32; assert.ok(f.open > 80); assert.strictEqual(f.top, f.open); assert.strictEqual(f.scoreMax, 0); assert.strictEqual(f.moveSame, f.moves); assert.strictEqual(f.asked, k);
  for (const v of ['shift', 'nomem']) assert.ok(out[v].top / out[v].open < 0.995, `${v}: ${out[v].top} of ${out[v].open}`);
});
