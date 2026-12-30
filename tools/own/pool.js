// Small pieces of work handed to worker processes as they get free.   run(__filename, pieces, procs) -> the answers, in order.
// In the file itself: if (child()) serve(piece => answer).
// more.minutes: no new piece is handed out after that time, those under way are finished (so which ones are missing has nothing to do
// with how they went; their places stay empty). more.each(answer): called as every answer comes in, to save it at once.
'use strict';
const { fork } = require('child_process');
const child = () => process.argv[2] === '--child';
function serve(f) { process.on('message', m => { let out; try { out = f(m); } catch (e) { console.error(e); process.exit(1); } process.send(out); }); }
async function run(file, todo, procs, more) {
  const { minutes, each } = more || {}, out = new Array(todo.length), t0 = Date.now(), late = () => minutes && Date.now() - t0 > minutes * 60000; let next = 0, done = 0;
  await Promise.all(Array.from({ length: Math.min(procs, todo.length) }, () => new Promise((ok, no) => {
    const ch = fork(file, ['--child']); let at = -1, end = false;
    const give = () => { if (next < todo.length && !late()) { at = next++; ch.send(todo[at]); } else { end = true; ch.disconnect(); ok(); } };
    ch.on('message', m => { out[at] = m; if (each) each(m); if (++done % 25 === 0) console.log(`${done}/${todo.length} (${((Date.now() - t0) / 60000).toFixed(1)} min)`); give(); });
    ch.on('error', no); ch.on('exit', c => { if (!end) no(new Error('worker exit ' + c)); }); give();
  })));
  return out;
}
module.exports = { child, serve, run };
