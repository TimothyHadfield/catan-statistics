// Questions to another program, one line there and one line back, for code that can't wait (choose() of a player is synchronous).
// A worker thread talks to the programs, one for every seat, since Apex remembers what it did earlier in a turn.
//   const ask = open([command, arguments...]);  ask(seat, line) -> the answer; throws when the program stops or takes over 60 s
'use strict';
const { Worker, isMainThread, workerData, parentPort } = require('worker_threads');
const SIZE = 1 << 16, WAIT = 60000;

function open(cmd, wait) {
  let w = null, sab, flag, len, bytes;
  const start = () => { sab = new SharedArrayBuffer(16 + SIZE); flag = new Int32Array(sab, 0, 1); len = new Int32Array(sab, 4, 2); bytes = new Uint8Array(sab, 16); w = new Worker(__filename, { workerData: { cmd, sab } }); w.unref(); };
  return (seat, line) => {
    if (!w) start();
    Atomics.store(flag, 0, 0); w.postMessage([seat, line]);
    if (Atomics.wait(flag, 0, 0, wait || WAIT) === 'timed-out') { w.terminate(); w = null; const e = new Error('no answer in time'); e.late = true; throw e; }
    const s = Buffer.from(bytes.slice(0, len[0])).toString(); if (len[1]) throw new Error(s); return s;
  };
}
module.exports = { open };

if (!isMainThread && workerData && workerData.cmd) {
  const { spawn } = require('child_process'), { cmd, sab } = workerData, flag = new Int32Array(sab, 0, 1), len = new Int32Array(sab, 4, 2), bytes = new Uint8Array(sab, 16), seats = {};
  const reply = (s, bad) => { const b = Buffer.from(s).subarray(0, SIZE); bytes.set(b); len[0] = b.length; len[1] = bad ? 1 : 0; Atomics.store(flag, 0, 1); Atomics.notify(flag, 0); };
  const sit = seat => {
    const p = spawn(cmd[0], cmd.slice(1), { stdio: ['pipe', 'pipe', 'pipe'] }), s = seats[seat] = { p, open: false }; let text = '', err = '';
    const gone = why => { if (seats[seat] === s) delete seats[seat]; if (s.open) { s.open = false; reply('the program stopped (' + why + '): ' + err.trim().slice(0, 500), true); } };
    p.stdout.on('data', d => { text += d; const i = text.indexOf('\n'); if (i >= 0 && s.open) { const a = text.slice(0, i).trim(); text = text.slice(i + 1); s.open = false; reply(a); } });
    p.stderr.on('data', d => { err += d; }); p.stdin.on('error', () => {}); p.on('error', e => gone(e.message)); p.on('close', c => gone('exit ' + c)); return s;
  };
  parentPort.on('message', ([seat, line]) => { const s = seats[seat] || sit(seat); s.open = true; s.p.stdin.write(line + '\n'); });
}
