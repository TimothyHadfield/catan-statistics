// Questions to another program, one line there and one line back, for code that can't wait (choose() of a player is synchronous).
// A worker thread talks to the programs, one for every seat, since Apex remembers what it did earlier in a turn.
//   const ask = open([command, arguments...]);  ask(seat, line) -> the answer; throws when the program stops or takes over 60 s
'use strict';
const { Worker, isMainThread, workerData, parentPort } = require('worker_threads');
const SIZE = 1 << 16, WAIT = 60000;

function open(cmd, wait) {
  let w = null, sab, flag, len, bytes, no = 0;
  const start = () => { no = 0; sab = ask.sab = new SharedArrayBuffer(16 + SIZE); flag = new Int32Array(sab, 0, 1); len = new Int32Array(sab, 4, 2); bytes = new Uint8Array(sab, 16); w = new Worker(__filename, { workerData: { cmd, sab } }); w.unref(); };
  // The flag holds the number of the question answered last. A wait can also end without a new answer (the wake-up of the answer before
  // comes late: seen once in about 3 million questions, that seat then stayed one answer behind), so only the right number counts.
  const ask = (seat, line) => {
    if (!w) start();
    const n = ++no, end = Date.now() + (wait || WAIT); w.postMessage([seat, line, n]);
    for (let got; (got = Atomics.load(flag, 0)) !== n;) if (Date.now() >= end || Atomics.wait(flag, 0, got, end - Date.now()) === 'timed-out') { w.terminate(); w = null; const e = new Error('no answer in time'); e.late = true; throw e; }
    const s = Buffer.from(bytes.slice(0, len[0])).toString(); if (len[1]) throw new Error(s); return s;
  };
  return ask;
}
module.exports = { open };

if (!isMainThread && workerData && workerData.cmd) {
  const { spawn } = require('child_process'), { cmd, sab } = workerData, flag = new Int32Array(sab, 0, 1), len = new Int32Array(sab, 4, 2), bytes = new Uint8Array(sab, 16), seats = {};
  let now = 0; const reply = (s, bad) => { const b = Buffer.from(s).subarray(0, SIZE); bytes.set(b); len[0] = b.length; len[1] = bad ? 1 : 0; Atomics.store(flag, 0, now); Atomics.notify(flag, 0); };
  const sit = seat => {
    const p = spawn(cmd[0], cmd.slice(1), { stdio: ['pipe', 'pipe', 'pipe'] }), s = seats[seat] = { p, open: false }; let text = '', err = '';
    s.extra = () => text.includes('\n');
    const gone = why => { if (seats[seat] === s) delete seats[seat]; if (s.open) { s.open = false; reply('the program stopped (' + why + '): ' + err.trim().slice(0, 500), true); } };
    p.stdout.on('data', d => { text += d; const i = text.indexOf('\n'); if (i >= 0 && s.open) { const a = text.slice(0, i).trim(); text = text.slice(i + 1); s.open = false; reply(a); } });
    p.stderr.on('data', d => { err += d; }); p.stdin.on('error', () => {}); p.on('error', e => gone(e.message)); p.on('close', c => gone('exit ' + c)); return s;
  };
  parentPort.on('message', ([seat, line, n]) => { now = n; const s = seats[seat] || sit(seat); if (s.extra()) { s.p.kill(); delete seats[seat]; return reply('the program said something unasked', true); } s.open = true; s.p.stdin.write(line + '\n'); });
}
