// The notice in the middle on the real page (js/notice.js + app.js), headless WebKit at 393x659 and 1280x800.
//   node tests/ui.notice.mjs <baseUrl> [outDir] [phone|laptop] [wide]     (serve the project folder first; wide = Verdana letters)
// Computers' games are played here until something happens to seat 1 (a person on the page); the page then gets that very move.
import { createRequire } from 'node:module';
import fs from 'node:fs';
import path from 'node:path';
import os from 'node:os';
const require = createRequire(import.meta.url), pw = require(path.join(os.homedir(), '.claude/tools/node_modules/playwright'));
const E = require('../js/engine.js'), CG = require('../js/adapter.js'); for (const k of ['ck', 'tb', 'ep', 'sea']) { require(`../js/x/${k}.js`); require(`../js/x/${k}-ai.js`); }
const [base, out, only, wide] = process.argv.slice(2);
const rng = a => () => { a = (a + 0x6d2b79f5) | 0; let t = Math.imul(a ^ (a >>> 15), 1 | a); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
const NAMES = ['Alexandra', 'Me', 'Bartholomew', 'Chris', 'Dee', 'Edward'], copy = o => JSON.parse(JSON.stringify(o));
const has = (st, from, f) => st.log.some(e => e.n > from && f(e));
const robCloth = (st, p) => (st.x && st.x.sea && st.x.sea.cloth && p !== 1 ? E.legal(st, p).find(m => m.cloth && m.from === 1) : null); // computers hardly do it
function find(x, n, want) { // the state before a move of somebody else that does `want` to seat 1, and the move
  const play = (seed, f) => { // E.apply changes the game in place: a copy per move is slow, so a hit is played again up to there
    const r = rng(seed); let st = E.newGame(NAMES.slice(0, n).map(name => ({ name, kind: 'cpu', level: 'medium' })), x ? { vp: x.ck ? 13 : 10, x } : {}, seed);
    for (let i = 0; i < 1600 && st.phase !== 'over'; i++) { const p = E.actors(st)[0], mv = robCloth(st, p) || CG.game.bot({ state: st }, p, r), from = st.logN, got = f(st, i, p, mv); if (got) return got; st = E.apply(st, p, mv); if (p !== 1 && st.phase !== 'over' && want(st, from)) return { i }; }
  };
  for (let seed = 1; seed < 80; seed++) {
    const hit = play(seed, () => null); if (!hit) continue;
    return play(seed, (st, i, p, mv) => { if (i < hit.i) return null; const was = copy(st); was.players[1].kind = 'human'; was.gid = 'n' + seed; was.v = 1; return { was, p, mv }; });
  }
  throw new Error('no such game found');
}
// looking takes a while: `node tests/ui.notice.mjs find` keeps the games in a file of the Temp folder, no browser needed
const KEEP = path.join(os.tmpdir(), 'catan-ui-notice-games.json'), kept = fs.existsSync(KEEP) ? JSON.parse(fs.readFileSync(KEEP, 'utf8')) : {};
function look(s) { const t = Date.now(), k = s[0] + s[3]; if (!kept[k]) { kept[k] = find(s[1], s[2], s[3]); fs.writeFileSync(KEEP, JSON.stringify(kept)); console.log(s[0], Date.now() - t, 'ms'); } return kept[k]; }
const SCENES = [
  ['robbed', null, 3, (st, n) => st.turn !== 1 && has(st, n, e => e.k === 'robber' && e.from === 1 && e.r >= 0), /robbed you/],
  ['seven', null, 4, (st, n) => st.phase === 'discard' && has(st, n, e => e.k === 'roll') && st.discard[1], /rolled a 7/],
  ['attack-lost', { ck: {} }, 4, (st, n) => has(st, n, e => e.k === 'ck.attack' && !e.win) && has(st, n, e => e.k === 'ck.fall' && e.p === 1), /barbarians attacked/],
  ['attack-pick', { ck: {} }, 5, (st, n) => st.phase === 'ck.pillage' && has(st, n, e => e.k === 'ck.attack') && E.actors(st).includes(1), /must give up a city/],
  ['attack-won', { ck: {} }, 6, (st, n) => has(st, n, e => e.k === 'ck.attack' && e.win), /The knights won/],
  ['attack-2p', { ck: {} }, 2, (st, n) => has(st, n, e => e.k === 'ck.attack'), /barbarians attacked/],
  ['driven', { ck: {} }, 3, (st, n) => has(st, n, e => e.k === 'ck.displace' && e.q === 1), /drove yours away/],
  ['card', { ck: {} }, 4, (st, n) => st.phase === 'ck.pay' && has(st, n, e => e.k === 'ck.play') && E.actors(st).includes(1), /played/],
  ['landed', { tb: { scenario: 'attack' } }, 4, (st, n) => has(st, n, e => e.k === 'tb.attack' && e.hit.length > 1), /Barbarians landed/],
  ['raid', { sea: { scenario: 'pirates' } }, 4, (st, n) => has(st, n, e => e.k === 'sea.raid' && e.p === 1 && e.c < 0), /pirates attacked you.*You lost/],
  ['cloth', { sea: { scenario: 'cloth' } }, 3, (st, n) => has(st, n, e => e.k === 'sea.robcloth' && e.from === 1), /robbed you with the pirate You lost 1 cloth/],
  ['fort', { sea: { scenario: 'pirates' } }, 3, (st, n) => has(st, n, e => e.k === 'sea.fort'), /fortress back/],
  ['ships', { sea: {}, ck: {} }, 4, (st, n) => has(st, n, e => e.k === 'ck.attack'), /barbarians attacked/],
];
let bad = 0; const check = (ok, msg, x) => { console.log((ok ? 'PASS ' : 'FAIL ') + msg + (ok || x === undefined ? '' : ' ' + JSON.stringify(x))); if (!ok) bad++; };
const G = SCENES.map(s => ({ name: s[0], x: s[1], n: s[2], see: s[4], ...look(s) })); console.log('games ready'); if (base === 'find') process.exit(0);
const b = await pw.webkit.launch({ headless: true });
try {
  for (const [tag, opts] of [['phone', { ...pw.devices['iPhone 15'], viewport: { width: 393, height: 659 } }], ['laptop', { viewport: { width: 1280, height: 800 } }]].filter(q => !only || only === 'both' || only === q[0])) {
    const start = async (s, set) => { // the page with the game just before the move, and then the move
      const ctx = await b.newContext(opts), errs = [];
      await ctx.route(/js\/net\.js/, r => r.fulfill({ contentType: 'text/javascript', body: '' }));
      await ctx.addInitScript(([g, st]) => { localStorage.setItem('catan.game', g); localStorage.setItem('catan.settings', st); }, [JSON.stringify(s.was), JSON.stringify(Object.assign({ speed: 'fast' }, set))]);
      const p = await ctx.newPage(); p.on('pageerror', e => errs.push(e.message)); p.errs = errs; p.setDefaultTimeout(6000);
      await p.goto(base + '#play'); await p.waitForFunction(() => window.__catan && __catan.current()); if (wide) await p.addStyleTag({ content: '*{font-family:Verdana !important}' });
      await p.evaluate(([g, who, mv]) => { const C = __catan; clearTimeout(C.app.botTimer); if (window.CatanNotice) CatanNotice.clear(); C.app.st = JSON.parse(g); C.app.logN = C.app.st.logN; C.render(); C.app.st = C.E.apply(C.app.st, who, mv); C.changed(); }, [JSON.stringify(s.was), s.p, s.mv]);
      return p;
    };
    const at = p => p.evaluate(() => {
      const q = document.querySelector('#notice'), R = e => { const r = e && !e.hidden && e.getBoundingClientRect(); return r && r.width ? { l: r.left, t: r.top, r: r.right, b: r.bottom } : null; }, n = R(q), hit = (a, z) => !!a && !!z && a.l < z.r - 1 && a.r > z.l + 1 && a.t < z.b - 1 && a.b > z.t + 1, bw = R(document.querySelector('#boardWrap'));
      const bt = q ? [...q.querySelectorAll('button')].map(R) : [];
      return { on: !!q, text: q ? q.innerText.replace(/\s+/g, ' ') : '', inside: !!n && n.l >= bw.l - 1 && n.r <= bw.r + 1 && n.t >= bw.t - 1 && n.b <= bw.b + 1, panel: hit(n, R(document.querySelector('#panel'))), hand: hit(n, R(document.querySelector('#mine'))), buttons: bt.length, tall: bt.every(z => z.b - z.t >= 40), cut: q ? Math.max(q.scrollWidth - q.clientWidth, ...[...q.querySelectorAll('.nt-l, .nt-1')].map(z => z.scrollWidth - z.clientWidth)) : 0, scrolls: q && q.querySelector('.nt-l') ? q.querySelector('.nt-l').scrollHeight - q.querySelector('.nt-l').clientHeight : 0, side: document.documentElement.scrollWidth - innerWidth, h: n ? Math.round(n.b - n.t) : 0, min: !!q && q.classList.contains('min'), logN: __catan.app.st.logN, toast: document.querySelector('#toast').hidden ? '' : document.querySelector('#toast').textContent };
    });
    for (const s of G) {
      const p = await start(s); let a = null;
      try { await p.waitForSelector('#notice'); await p.waitForTimeout(700); a = await at(p); } catch (e) { check(false, `${tag} ${s.name}: a notice in the middle`); await p.context().close(); continue; }
      if (out) await p.screenshot({ path: path.join(out, `${s.name}-${tag}${wide ? '-wide' : ''}.png`) });
      check(s.see.test(a.text) && a.inside && !a.panel && !a.hand && a.buttons === 2 && a.tall && a.cut <= 0 && a.side <= 0 && a.scrolls <= 1, `${tag} ${s.name}: whole, over the board only, two buttons`, a);
      await p.waitForTimeout(1600); const w = await at(p); check(w.on && w.logN === a.logN, `${tag} ${s.name}: the computers wait`, [a.logN, w.logN]);
      await p.click('[data-nt="see"]'); const m = await at(p); check(m.min && m.h <= 60 && m.inside && m.logN === a.logN, `${tag} ${s.name}: one line, the board is free`, m);
      if (out && s.name === 'attack-lost') await p.screenshot({ path: path.join(out, `${s.name}-min-${tag}${wide ? '-wide' : ''}.png`) });
      await p.click('[data-nt="ok"]'); check(!(await at(p)).on, `${tag} ${s.name}: OK closes it`);
      if (await p.evaluate(() => !__catan.E.actors(__catan.app.st).includes(1))) { await p.waitForTimeout(1500); check((await p.evaluate(() => __catan.app.st.logN)) > a.logN, `${tag} ${s.name}: and the game goes on`); }
      check(!p.errs.length, `${tag} ${s.name}: no page errors ${p.errs.join(' | ')}`); await p.context().close();
    }
    if (wide) continue;
    let p = await start(G[0], { wait: 'never' }); await p.waitForSelector('#notice'); let a = await at(p); await p.waitForTimeout(1500); let z = await at(p);
    check(/robbed you/.test(a.text) && !a.buttons && z.logN > a.logN, `${tag} Never: it still shows in the middle, and nobody waits`, [a, z.logN]); await p.context().close();
    p = await start(G[0], { wait: 'all' }); await p.waitForSelector('#notice'); await p.click('[data-nt="ok"]'); await p.waitForSelector('#notice', { timeout: 15000 }).catch(() => {}); a = await at(p);
    check(a.on && a.buttons === 2 && !/robbed you/.test(a.text), `${tag} Everything: the next move waits too`, a); if (out) await p.screenshot({ path: path.join(out, `everything-${tag}.png`) }); await p.context().close();
    p = await start(G[1]); await p.waitForSelector('#notice'); await p.waitForTimeout(1200); // an answer can be given with the notice open
    a = await p.evaluate(() => { const c = __catan.current(), n = c.g.discard[c.seat], r = c.g.players[c.seat].res.slice(), cards = r.map(() => 0); let k = n; r.forEach((q, i) => { const t = Math.min(q, k); cards[i] = t; k -= t; }); const m = __catan.E.legal(c.g, c.seat).find(q => q.t === 'discard') || { t: 'discard' }; __catan.act(Object.assign({}, m, { t: 'discard', cards })); return !document.querySelector('#notice'); });
    check(a && !(await p.evaluate(() => __catan.E.actors(__catan.app.st).includes(1) && __catan.app.st.phase === 'discard')), `${tag}: cards given back with the notice open, and that closes it`, a); await p.context().close();
    p = await start(G[0]); await p.evaluate(() => __catan.goTab('settings')); await p.waitForTimeout(300); a = await p.evaluate(() => { const q = document.querySelector('[data-set="wait"]'), r = q && q.getBoundingClientRect(); return q ? { t: q.innerText.replace(/\s+/g, ' '), on: q.querySelector('[aria-pressed="true"]').textContent, side: document.documentElement.scrollWidth - innerWidth, r: r.right <= innerWidth, notice: !!document.querySelector('#notice') } : null; });
    check(a && a.on === 'Big moments' && a.side <= 0 && a.r && !a.notice, `${tag} Settings: Wait for me, Big moments lit`, a); if (out) { await p.evaluate(() => { const q = document.querySelector('[data-set="wait"]'); if (q) q.scrollIntoView({ block: 'center' }); }); await p.screenshot({ path: path.join(out, `settings-${tag}.png`) }); } await p.context().close();
  }
} finally { await b.close(); }
console.log(bad ? `${bad} FAILED` : 'ALL PASS'); process.exit(bad ? 1 : 0);
