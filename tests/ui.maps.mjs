// The new-game screens of Seafarers (Tim 2026-12-31), headless WebKit.
//   node tests/ui.maps.mjs <baseUrl> [outDir] [393|small|1440|all] [cases: shuffle | all]      (serve the folder first)
// shuffle: the button names what it changes: every map, 3 to 6 players, tapped until the drawn board really changed (or never does)
import { createRequire } from 'node:module';
import path from 'node:path';
import os from 'node:os';
const require = createRequire(import.meta.url);
const pw = require(path.join(os.homedir(), '.claude/tools/node_modules/playwright'));
const [base, out = '', sizes = 'all', only = 'all'] = process.argv.slice(2);
let bad = 0; const check = (ok, msg) => { console.log((ok ? 'PASS ' : 'FAIL ') + msg); if (!ok) bad++; return ok; };
const SIZE = { 393: { ...pw.devices['iPhone 15'], viewport: { width: 393, height: 659 } }, small: { ...pw.devices['iPhone 15'], viewport: { width: 320, height: 568 } }, 1440: { viewport: { width: 1440, height: 900 } } };
const b = await pw.webkit.launch({ headless: true });
async function open(size, settings, hash, more = {}) {
  const ctx = await b.newContext(SIZE[size]), errs = [];
  await ctx.addInitScript(([s, m]) => { if (sessionStorage.s) return; sessionStorage.s = 1; localStorage.setItem('catan.settings', JSON.stringify(Object.assign({ speed: 'test' }, s))); Object.entries(m).forEach(([k, v]) => localStorage.setItem(k, JSON.stringify(v))); }, [settings, more]);
  const p = await ctx.newPage(); p.setDefaultTimeout(20000); p.on('pageerror', e => errs.push(e.message)); p.on('console', m => { if (m.type() === 'error') errs.push(m.text()); });
  await p.goto(base.replace(/\/?$/, '/') + hash); await p.waitForTimeout(500); return { ctx, p, errs, size };
}
const shot = (o, name) => (out ? o.p.screenshot({ path: path.join(out, `maps-${name}-${o.size}.png`) }) : null);
const wide = p => p.evaluate(() => document.documentElement.scrollWidth > innerWidth + 1);
const sea = (scenario, more) => ({ x: { on: { sea: true }, opt: { sea: Object.assign({ scenario }, more) } } });
const MAPS = ['shores', 'four', 'fog', 'desert', 'world', 'tribe', 'cloth', 'wonders', 'pirates'], SMALL = ['tribe', 'cloth', 'wonders', 'pirates'];

const CASES = {
  async shuffle(size) {
    const o = await open(size, { n: 4, ...sea('shores') }, '#play'), { p } = o; await p.waitForSelector('[data-xopt="sea:scenario"]');
    for (const id of MAPS) for (const n of SMALL.includes(id) ? [3, 4] : [3, 4, 5, 6]) for (const mixed of [false, true]) {
      const r = await p.evaluate(([id, n, mixed]) => { // what the board on the page shows, before and after 8 taps
        const $ = s => document.querySelector(s), name = window.CatanEngine.X.mods.sea.tools.SC[id].name, seat = k => { const q = $(`#nPl [data-n="${k}"]`); if (q) q.click(); };
        seat(4); const sel = $('[data-xopt="sea:scenario"]'); sel.selectedIndex = [...sel.options].findIndex(q => q.textContent.startsWith(name)); sel.dispatchEvent(new Event('change', { bubbles: true })); seat(n);
        const mx = $('[data-xopt="sea:mixed"]'); if (mx && mx.checked !== mixed) mx.click();
        const see = () => { const q = s => [...document.querySelectorAll(s)], html = L => L.map(e => e.outerHTML).join();
          return { islands: q('#static .hex').map(e => (e.querySelector('polygon[fill="none"]') ? 0 : 1)).join(''), tiles: q('#static .hex').map(e => { const k = e.querySelector('polygon'); return k ? k.getAttribute('fill') : ''; }).join(), numbers: q('#static .tok').map(e => e.dataset.num + ':' + e.querySelector('text').textContent).join(),
            ports: html(q('#static .port')) + html(q('#live circle[fill="#f6ecd2"], #live svg')) }; }; // the harbours at sea of Lost tribe are drawn by js/x/sea-ui.js
        const a = see(), diff = new Set(), btn = () => document.querySelector('#boardSeg button'), says = btn().textContent.replace('↻', '').trim(), off = btn().disabled;
        for (let i = 0; i < 8 && !btn().disabled; i++) { btn().click(); const c = see(); Object.keys(c).forEach(k => { if (c[k] !== a[k]) diff.add(k); }); }
        return { says, off, diff: ['islands', 'tiles', 'numbers', 'ports'].filter(k => diff.has(k)), n: document.querySelector('#nPl [aria-pressed="true"]').dataset.n, wide: document.documentElement.scrollWidth > innerWidth + 1 };
      }, [id, n, mixed]);
      const want = r.diff.length ? 'Shuffle ' + r.diff.join(', ') : 'This map can\'t be shuffled';
      check(r.says === want && +r.n === n && r.off === !r.diff.length && !r.wide, `${size}: ${id}, ${n} players${mixed ? ', mixed' : ''}: "${r.says}"${r.says === want ? '' : ` but it changes: ${r.diff.join(', ') || 'nothing'}`}`);
    }
    await shot(o, 'shuffle'); return o;
  },
};
for (const size of sizes === 'all' ? Object.keys(SIZE) : [sizes]) for (const id of only === 'all' ? Object.keys(CASES) : only.split(',')) {
  try { const o = await CASES[id](size); check(!o.errs.length, `${size}: ${id}, no page errors ${o.errs.slice(0, 3)}`); await o.ctx.close(); } catch (e) { check(false, `${size}: ${id}: ${e.message.split('\n')[0]}`); }
}
await b.close(); console.log(bad ? bad + ' FAILED' : 'all passed'); process.exit(bad ? 1 : 0);
