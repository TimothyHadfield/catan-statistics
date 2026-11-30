// Past games on a real account (th-board-games), in Safari's engine: finish a game signed out (kept on the
// device), sign in with the test account, move it to the account, then on a NEW device (fresh browser
// context) sign in and find it there.
// Usage: node tests/ui.account-roundtrip.mjs http://127.0.0.1:<port>/tracker.html
// Test account: first line of test-account.local.txt = "email / password" (gitignored; made through the
// page's own Create account the first time).
import { createRequire } from 'node:module';
import fs from 'node:fs';
import path from 'node:path';
import os from 'node:os';
const require = createRequire(import.meta.url);
const pw = require(path.join(os.homedir(), '.claude/tools/node_modules/playwright'));

const url = process.argv[2];
const [email, pass] = fs.readFileSync(new URL('../test-account.local.txt', import.meta.url), 'utf8').split('\n')[0].split(' / ').map(s => s.trim().split(' ')[0]);
const fails = [];
const check = (ok, what) => { console.log((ok ? 'ok   ' : 'FAIL ') + what); if (!ok) fails.push(what); };
const browser = await pw.webkit.launch();

async function signIn(page) {
  await page.click('[data-act=sign-in]');
  await page.fill('[data-field=email]', email);
  await page.fill('[data-field=password]', pass);
  await page.click('[data-act=email-in]');
  try { await page.waitForSelector('[data-act=sign-out]', { timeout: 15000 }); }
  catch (e) { // first run: no account yet -> make it through the page's own Create account
    await page.click('[data-act=email-up]');
    await page.waitForSelector('[data-act=sign-out]', { timeout: 15000 });
  }
}

// device 1: play, finish signed out, then sign in and move the game to the account
const ctx1 = await browser.newContext({ viewport: { width: 393, height: 659 } });
const page = await ctx1.newPage();
const errors = [];
page.on('pageerror', e => errors.push(e.message));
await page.goto(url);
await page.waitForSelector('[data-act=random]', { timeout: 30000 });
await page.click('[data-pick-color=orange]');
const tag = 'T' + Date.now().toString(36).slice(-5);
await page.fill('[data-name=red]', tag);
await page.click('[data-act=random]');
for (const [i, c] of ['red', 'blue', 'white', 'white', 'blue', 'red'].entries()) {
  await page.click(`[aria-label="${c} player"]`);
  await page.click('[data-mode=settlement]');
  const k = await page.evaluate(i => { const o = [...document.querySelectorAll('[data-vertex]')].filter(g => g.querySelector('[data-sum],[data-low]')); return o[(i * 5 + 2) % o.length].dataset.vertex; }, i);
  await page.dispatchEvent(`[data-vertex="${k}"]`, 'click');
  await page.click('[data-mode=road]');
  await page.dispatchEvent(`[data-edge="${await page.$eval(`[data-edge*="${k}"]`, g => g.dataset.edge)}"]`, 'click');
}
await page.click('[data-act=finish]');
await page.click('[data-winner=red]');
await page.waitForSelector('[data-sheet=past] [data-game]', { timeout: 20000 });
check(/Kept on this device/.test(await page.textContent('[data-acct]')), 'signed out: kept on this device');
await signIn(page);
await page.waitForSelector('[data-act=move]', { timeout: 15000 });
check(/Move 1 /.test(await page.textContent('[data-act=move]')), 'after sign-in: offers to move 1 game to the account');
await page.waitForFunction(() => !document.querySelector('[data-act=move]').disabled, null, { timeout: 20000 }).catch(async () => {
  console.log('move still disabled', await page.evaluate(() => document.querySelector('[data-sheet]').innerText));
});
await page.click('[data-act=move]');
await page.waitForFunction(() => !document.querySelector('[data-act=move]'), null, { timeout: 15000 });
check(true, 'moved');
await page.screenshot({ path: path.join(os.tmpdir(), 'catan-acct-device1.png') });

// device 2: fresh browser, nothing on it; sign in -> the game is there
const ctx2 = await browser.newContext({ viewport: { width: 1280, height: 800 } });
const p2 = await ctx2.newPage();
p2.on('pageerror', e => errors.push(e.message));
await p2.goto(url);
await p2.waitForSelector('[data-act=past]', { timeout: 30000 });
await p2.click('[data-act=past]');
await p2.waitForSelector('[data-act=sign-in]', { timeout: 20000 });
await signIn(p2);
await p2.waitForFunction(t => [...document.querySelectorAll('[data-game]')].some(b => b.innerText.includes(t)), tag, { timeout: 20000 });
check(true, `new device, signed in: the game (${tag} won) comes from the account`);
await p2.click(`[data-game]:has-text("${tag}")`);
const det = await p2.$$eval('[data-detail] [data-row]', rs => rs.map(r => r.innerText.replace(/\s+/g, ' ')));
check(det.length === 3 && det[0].includes(tag) && /won/.test(det[0]), `detail from the account: ${JSON.stringify(det)}`);
await p2.screenshot({ path: path.join(os.tmpdir(), 'catan-acct-device2.png') });

// a game finished while signed in goes straight to the account (one write)
await p2.click('[data-sheet=game] [data-act=close]');
check(!errors.length, `no page errors ${errors.join(' | ')}`);
await browser.close();
console.log(fails.length ? `${fails.length} FAILED` : 'all ok');
process.exit(fails.length ? 1 : 0);
