// Sits at Longroad's own table as `bot:node tools/apex/relay.js AGENT DIR`: hands every question to `longroad bot AGENT`, passes the
// answer on, and writes both down in DIR, so that its real questions can be compared with the ones of bridge.js. Runner only.
'use strict';
const fs = require('fs'), path = require('path'), { spawn } = require('child_process'), rl = require('readline');
const [agent, dir] = process.argv.slice(2), out = fs.createWriteStream(path.join(dir, `q-${process.pid}.jsonl`)), wait = [];
const bot = spawn(process.env.LONGROAD || 'longroad', ['bot', agent], { stdio: ['pipe', 'pipe', 'inherit'] });
rl.createInterface({ input: bot.stdout }).on('line', a => { const q = wait.shift(); out.write(JSON.stringify({ q: JSON.parse(q), a }) + '\n'); process.stdout.write(a + '\n'); });
rl.createInterface({ input: process.stdin }).on('line', q => { wait.push(q); bot.stdin.write(q + '\n'); }).on('close', () => bot.stdin.end());
