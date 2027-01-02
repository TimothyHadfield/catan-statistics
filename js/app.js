// Catan: the page. Local games run here (you + computers, or pass-the-phone);
// online games go through js/net.js (shared online.js). Rules live in js/engine.js.
// ONLINE is on (Tim 2026-10-27: "enable it to all games for now and we can disable it later").
// One online game costs ~500 Firestore writes with online.js v2 (_online/test/cost.mjs). false hides it.
const ONLINE = true;
if (ONLINE) import('./net.js?v=9');
const E =window.CatanEngine, AI = window.CatanAI, CG = window.CatanGame, W = window.TrackerWeights;
const RES = E.RES.slice(), COST = E.COST; // RES, RES_NAME, RES_COL, RES_ICON: the kinds of cards in hand (setKinds() adds an expansion's)
const zero = () => RES.map(() => 0);
let G = E.G; // the board shown now (E.G for 3-4 players, E.BIG for 5-6); set by useGeo()
const $ = s => document.querySelector(s);
const esc = s => String(s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const U = 40; // svg units per hex radius

// ------------------------------------------------------------ storage + settings
const store = {
  get(k, d) { try { const v = JSON.parse(localStorage.getItem(k)); return v == null ? d : v; } catch (e) { return d; } },
  set(k, v) { try { localStorage.setItem(k, JSON.stringify(v)); } catch (e) {} },
  del(k) { try { localStorage.removeItem(k); } catch (e) {} },
};
const S = Object.assign({ n: 4, seats: ['human', 'medium', 'medium', 'medium', 'medium', 'medium'], board: 'random', speed: 'normal', spotOdds: true, oddsAll: false, weighted: false, mine: false, advisor: false, count: false, netName: '', assists: {},
  friendly: false, balanced: false, spread: false, vp: 10, trade: 'standard', liveChart: 'vp', wait: 'big' }, store.get('catan.settings', {}));
while (S.seats.length < 6) S.seats.push('medium');
if (![2, 3, 4, 5, 6].includes(S.n)) S.n = 4; // 2 only with an expansion that allows it (seatsN())
if (!(S.vp >= 8 && S.vp <= 13)) S.vp = 10;
if (!ONLINE) S.seats = S.seats.map(s => (s === 'online' ? 'medium' : s));
// the rules a new game starts with (house rules are off by default, set in Settings)
const gameRules = () => xRules(Object.assign({ board: S.board, vp: S.vp, friendly: !!S.friendly, balanced: !!S.balanced, spread: !!S.spread }, tradeRule(), assistsRule()));
// Trading (Tim 2026-12-30: "3 trade actions and for each action you can offer a specific trade, or you can just ask for a
// specific combination ... and the other players can offer what they'd want in return"). Standard is never written in the rules.
const TRADES = [['none', 'No trades', 'Bank and harbours only.'], ['standard', 'Standard', '3 exact offers a turn, yes or no.'], ['ask', 'Ask or offer', '3 a turn: offer, or ask their price.'], ['open', 'Open table', 'Ask or offer as often as you like.']];
const tradeNow = () => TRADES.find(t => t[0] === S.trade) || TRADES[1];
const tradeRule = () => (tradeNow()[0] === 'standard' ? {} : { trade: S.trade });
// "Allowed" helpers, chosen when a new game starts and the same for every player (Tim 2026-11-25: "select if the
// players (including you) can turn on each specific setting ... so that if you wanted to play a non-assisted game
// you could"). Stored in the game's rules (rules.assists, only the ones switched off), so online rooms enforce it
// for everyone. Each player's own switches still decide what they see among the allowed ones.
const ASSISTS = [['odds', 'Odds'], ['weighted', 'Weighted'], ['advisor', 'Advisor'], ['count', 'Card counting'], ['table', 'Table'], ['chart', 'Dice chart']];
const assistsRule = () => { const off = {}; ASSISTS.forEach(([k]) => { if (S.assists && S.assists[k] === false) off[k] = false; }); return Object.keys(off).length ? { assists: off } : {}; };
const PF = window.Profile, CL = window.CatanLog, MM = window.CatanMaps;
// game log: the local game, a benchmark game and the online room are kept apart
// each benchmark level has its own slot ('bench' = Hard, as it always was) so a game set aside in one level
// isn't ended by starting another
const benchSlot = lv => (lv === 'hard' ? 'bench' : 'bench-' + lv);
// games on this device: 'g', and 'g2', 'g3' … (st.sl) for one started while another is set aside unfinished
const slot = () => (app.net ? 'online' : app.bench ? benchSlot(app.bench.level) : (app.st && app.st.sl) || 'g');
// Benchmark (js/bench.js): fixed deals and dice vs one computer level; build tag = level@<ai.js ?v=> (Expert: its tag)
const BN = window.CatanBench, RV = window.CatanReview || null;
// yardsticks by level id: Hard in js/bench-data.js, the others in js/bench-data-<level>.js (none yet = "pending")
const YARD = Object.assign({}, window.CatanBenchYard || {}, window.CatanBenchData ? { hard: window.CatanBenchData } : {});
const yardOf = lv => YARD[lv] || null;
const AIV = ((document.querySelector('script[src*="js/ai.js"]') || {}).src || '').match(/[?&]v=(\d+)/);
const benchBuild = lv => (XO && XO.has(BN.version(lv)) ? XO.tag(BN.version(lv)) : BN.version(lv) && window.CatanExpert ? window.CatanExpert.tag(((BN.KEPT[BN.version(lv)] || []).includes('v3')) ? { budget: 32 } : {}).replace('@' + window.CatanExpert.VERSION + '/', '@' + BN.version(lv) + '/') : lv + '@' + (AIV ? AIV[1] : '?'));
// Expert computer (js/expert.js, plan phase 1): thinks in a Web Worker; Hard plays the move if it fails or is too slow.
// The worker loads the same scripts; keep these versions in step with index.html (ai 5.2 = ai.js with Hard's parts exported, 5.3 = expansion games).
// Expert v5.2 (js/own/own-expert.js, our own network) plays the games it covers, v4.2 (js/expert.js) all the others.
const XP = window.CatanExpert, XO = (XP && window.CatanOwnExpert) || null, XP_WORKER = 'js/expert-worker.js?v=5&engine=18&ai=5.4&adapter=8&weights=4&net=4&big=1&netw=18&expert=23&own=5';
// The look-ahead (js/own/look-*.js, docs/look-live-plan.md): v5.1 that plays its best moves on before it chooses, for seats with players[i].ahead.
// People see it as "Master" (Tim 2026-12-31; "Grandmaster" is kept for the final version). Everything stored still says "ahead".
// Only on a computer that a short timing found fast enough (farFit); all computers' turns between two of yours share one clock.
// Its network is named in look-client.js (MASTER), so a new Expert doesn't change it.
const MASTER = (window.CatanLookClient || {}).MASTER, XA = XO && MASTER && window.CatanLookClock ? window.CatanLookClient.make({ worker: () => new Worker('js/own/look-lead.js?v=look2'), weights: MASTER.weights, limits: MASTER.limits, cores: navigator.hardwareConcurrency || 0 }) : null;
const XPC = XP && window.CatanExpertClient ? window.CatanExpertClient.make({ Expert: XP, Own: XO, Ahead: XA, AI, E, worker: () => new Worker(XP_WORKER), timeoutMs: 6000, capMs: 2500, key: s => s.gid || 'g' }) : null;
const xmem = new Map(); // Expert's card-counting notes, per game (key = game id) and seat
// which Expert plays this game (ver = the one a benchmark names); xPlayed = the one that made a seat's last move, if it wasn't that one
const xVer = (st, ver) => (XPC && XPC.owns(st, ver) ? ver || XO.VERSION : ver || XP.VERSION), xPlayed = new Map();
const xNext = n => xVer({ players: Array(n).fill({ kind: 'cpu' }), rules: gameRules() }); // the next new game
// its notes follow every move; the last few games' are kept on this device, so a reload doesn't lose what it has counted
function ownFollow(st) {
  if (!XPC || !XPC.owns(st, app.bench ? BN.version(app.bench.level) : null)) return;
  const key = st.gid || 'g', ver = app.bench ? BN.version(app.bench.level) : null, all = store.get('catan.own', []), was = all.find(q => q.key === key), seats = {};
  st.players.forEach((P, i) => { if (P.kind === 'cpu' && P.level === 'expert') XPC.warm(XPC.version(st, i, ver)), seats[i] = XO.observe(st, i, { memory: xmem, key, saved: was && was.seats, pub: XPC.aheads(st, i) }); });
  store.set('catan.own', (st.phase === 'over' ? [] : [{ key, seats }]).concat(all.filter(q => q.key !== key)).slice(0, 4));
}
// is this device fast enough for the look-ahead? Asked once, when a new game for 4 is set up on a computer with a mouse; the answer is kept
let farAsked = false, farSlow = false; const FAR = 'catan.ahead', farMouse = () => matchMedia('(hover: hover) and (pointer: fine)').matches, farRules = () => xNext(4) === XO.VERSION && !gameRules().trade, // Standard trading only: it wasn't tested at an Open table
  farCan = () => !!XA && store.get(FAR, 0) === 1 && XA.ok();
function farFit() {
  if (!XA || farAsked || farCan() || seatsN() !== 4 || xPicked().length || !farRules() || !farMouse()) return; farAsked = true;
  const show = () => { if (document.activeElement && document.activeElement.tagName === 'SELECT') { farOptions(); setTimeout(show, 1000); return; } if (app.setup || !app.st) render(); }; // never under an open list
  setTimeout(() => XA.fit().then(ok => { if (!hasAhead(app.st)) XA.close(); farSlow = !ok; if (ok) store.set(FAR, 1); else setTimeout(() => { farAsked = false; }, 30000); show(); }), 800); // too slow: perhaps only busy just now, so the next look at this screen asks again
}
// why Master can't be picked for the next game ('' = it can). The seat list says so: Tim couldn't find Master when it was just left out (1-1)
const farWhy = () => { const R = gameRules(); return farHere() ? '' : !farMouse() ? 'computer only' : seatsN() !== 4 ? '4 players only' : R.vp !== 10 ? '10 points only' : R.trade ? 'Standard trading only' : R.friendly ? 'no friendly robber' : !farRules() ? 'not with these rules' : farSlow || !XA.ok() ? 'computer too slow or busy' : 'checking speed'; };
const farName = () => { const y = farWhy(); return 'Computer · Master' + (y ? ` (${y})` : ''); };
const farOptions = () => document.querySelectorAll('[data-seat] option[value="ahead"]').forEach(o => { o.disabled = !!farWhy(); o.textContent = farName(); }); // also while a seat's list has the focus
const farHere = () => farCan() && seatsN() === 4 && !xPicked().length && farRules(), hasAhead = st => !!st && st.players.some(P => P.ahead);
const hasExpert = st => st.players.some(P => P.kind === 'cpu' && P.level === 'expert');
const challenge = () => !!PF && PF.isChallenge(slot());
// a challenge game has no Weighted / Mine / Advisor / Card counting (help with the choice); the plain odds on the board stay
const allowed = k => !((k === 'advisor' || k === 'count') && app.xg) && !(app.allow && app.allow[k] === false) && !((k === 'weighted' || k === 'advisor' || k === 'count') && challenge());
const LEVER_ASSIST = { spotOdds: 'odds', weighted: 'weighted', mine: 'weighted', advisor: 'advisor' };
const opt = k => !!S[k] && allowed(LEVER_ASSIST[k] || k); // a personal switch, if this game allows it
const saveSettings = () => store.set('catan.settings', S);
// In-person play (iframe) can flip "Advisor" and "Odds" too: pick them up so a later save here doesn't undo them
addEventListener('storage', e => {
  if (e.key !== 'catan.settings') return;
  const now = store.get('catan.settings', {}), a = !!now.advisor, o = now.spotOdds !== false;
  if (a === !!S.advisor && o === !!S.spotOdds) return;
  S.advisor = a; S.spotOdds = o;
  if (typeof render === 'function' && app.tab !== 'tracker') render();
});

// ------------------------------------------------------------ app state
const app = {
  tab: 'play', st: null, viewer: 0, coverFor: -1, mode: null, robHex: -1, logN: 0, prevRes: null,
  net: null, netBusy: false, botTimer: null, busyAnim: false, bench: null, rec: [], give: [0, 0, 0, 0, 0], get: [0, 0, 0, 0, 0], discard: [0, 0, 0, 0, 0],
};
const RES_NAME = ['Wood', 'Brick', 'Sheep', 'Wheat', 'Ore'];
const ART = window.CatanArt; // shared board art (js/board-art.js), also used by In-person play
const RES_COL = ART.RES_COL.slice();
const LOOK = window.CatanLooks; S.look = LOOK.get(); // Settings > Theme (js/looks.js): this device's drawings only
const DEV_NAME = { K: 'Knight', V: 'Victory point', R: 'Road building', P: 'Year of plenty', M: 'Monopoly' };
const colorOf = p => E.COLORS[p].hex;

// ------------------------------------------------------------ expansions (docs/expansions/API.md, section 8)
// js/x/list.js names them; an expansion's three files load only when it is switched on (Settings) or a game with it is
// opened. S.x = { on: { key: true }, opt: { key: { id: value } } } = what the next new game uses.
// Nothing here runs in a base game: every use sits behind g.x, or behind "is any expansion offered / picked".
const XL = window.CatanXList || {}, XALL = /[?&]x=all\b/.test(location.search); // ?x=all shows the ones that aren't ready
const xOffered = () => E.X.keysOf(Object.fromEntries(Object.keys(XL).map(k => [k, XL[k].ready || XALL])));
const xPicked = () => (S.x && S.x.on ? xOffered().filter(k => S.x.on[k]) : []);
const xLoaded = keys => keys.every(k => E.X.mods[k] && E.X.ais[k] && E.X.uis[k]);
const xNames = keys => keys.map(k => (XL[k] || {}).name || k).join(' + ');
const xSorry = keys => toast('Couldn\'t load ' + xNames(keys));
const xLoading = {};
async function xLoad(k) {
  for (const part of ['', '-ai', '-ui']) {
    const ok = await new Promise(res => { const s = document.createElement('script'); s.src = `js/x/${k}${part}.js?v=${XL[k].v}`; s.onload = () => res(true); s.onerror = () => res(false); document.head.append(s); });
    if (!ok) return false;
  }
  if (!E.X.ais[k]) E.X.ai(k, {}); if (!E.X.uis[k]) E.X.ui(k, {}); // an empty file is fine
  return xLoaded([k]);
}
function needX(keys) { // -> true when every file of these expansions is here
  return Promise.all(keys.map(k => (xLoaded([k]) ? true : !XL[k] ? false : xLoading[k] || (xLoading[k] = xLoad(k).then(ok => { delete xLoading[k]; return ok; }))))).then(a => a.every(Boolean));
}
function xTry(keys) { // load what is picked, once, and draw again
  if (xLoaded(keys) || app.xTried === keys.join()) return;
  app.xTried = keys.join();
  needX(keys).then(ok => { if (ok) { app.xTried = null; render(); } else { xSorry(keys); if (app.tab === 'maps') render(); } });
}
// ---- the options of the next game
function xOptsOf(k, n, on = xPicked()) { // on: the game it is asked for (a card's rules on the first screen may not be the picked one's)
  if (n == null) n = seatsN();
  const own = (S.x && S.x.opt && S.x.opt[k]) || {}, L = (E.X.uis[k] || {}).options || [], out = {};
  L.forEach(o => { out[o.id] = own[o.id] !== undefined ? own[o.id] : o.def !== undefined ? o.def : o.values ? undefined : false; });
  L.forEach(o => {
    if (o.show && !o.show(n, out, on)) { const v = o.off !== undefined ? o.off : o.def; if (v === undefined) delete out[o.id]; else out[o.id] = v; return; }
    if (!o.values) return;
    const V = xValues(o, n, out, on).filter(v => v[2] !== false);
    if (V.length && !V.some(v => v[0] === out[o.id])) out[o.id] = V[0][0]; // the choice doesn't fit any more
  });
  return out;
}
const xValues = (o, n, opts, on = xPicked()) => (typeof o.values === 'function' ? o.values(n, opts, on) : o.values); // the third value: what is switched on, for an option that depends on another expansion
function xCounts(strict) { // how many players the picked expansions allow
  const on = xPicked(), base = [3, 4, 5, 6]; if (!on.length || !xLoaded(on)) return base;
  const a = on.reduce((L, k) => { const f = E.X.mods[k].players, ok = f ? f(xOptsOf(k, S.n)) : base; return L.filter(n => ok.includes(n)); }, [2, 3, 4, 5, 6]);
  return a.length || strict ? a : base;
}
function seatsN() { const a = xCounts(); return a.includes(S.n) ? S.n : a.reduce((b, n) => (Math.abs(n - S.n) < Math.abs(b - S.n) ? n : b)); }
const seatOf = i => { let v = S.seats[i] || 'medium'; if (v === 'ahead' && !farHere()) v = 'expert'; return v === 'expert' && xPicked().length ? 'hard' : v; }; // Expert knows only the base game
const xOwn = (k, f, on = xPicked()) => { const v = (E.X.uis[k] || {})[f]; return typeof v === 'function' ? v(xOptsOf(k, null, on), on) : v; };
const xOff = id => { const on = xPicked(); return on.length > 0 && xLoaded(on) && on.some(k => (xOwn(k, 'off') || []).includes(id)); };
const xVp = () => { const on = xPicked(), v = on.length && xLoaded(on) ? on.map(k => xOwn(k, 'vp')).filter(x => x != null) : []; return v.length ? Math.max(...v) : null; };
function xRules(R) { // the rules of the next game, with the picked expansions once their files are here
  const on = xPicked(); if (!on.length || !xLoaded(on)) return R;
  R.x = {}; on.forEach(k => { R.x[k] = xOptsOf(k); });
  if (xOff('board')) R.board = 'random';
  ['friendly', 'balanced', 'spread'].forEach(id => { if (xOff(id)) R[id] = false; }); if (xOff('trade')) delete R.trade;
  if (xVp() != null) R.vp = xVp();
  return R;
}
// Which game to play is the first screen (Tim 2026-12-29: "I'd rather have the expansion decision at the very beginning
// with rules and different themes and whatnot with each one"): a card for the base game and for each expansion. A card
// opens that game's own menu, in its own look (css/editions.css, js/editions.js). S.x remembers the last one.
// Two that work together (neither lists the other under clash) are a game of their own.
function xGames() {
  const L = xOffered(), fits = (a, b) => !(XL[a].clash || []).includes(b) && !(XL[b].clash || []).includes(a), out = [[]].concat(L.map(k => [k]));
  L.forEach((a, i) => L.slice(i + 1).forEach(b => { if (fits(a, b)) out.push([a, b]); }));
  return out;
}
const xGameName = keys => (keys.length ? keys.map(k => XL[k].name).join(' + ') : 'Base game');
const xGameSub = keys => (!keys.length ? 'Towns, trades and the robber' : keys.length > 1 ? 'Both at once' : XL[keys[0]].sub); // in one line, behind the card's ?
// the one kind of on/off button (Tim 2026-12-31: "buttons that either lighten or are crossed off"): lit = on, crossed off = off
const tog = (at, label, on) => `<label class="tog"><input type="checkbox" ${at} ${on ? 'checked' : ''}><span>${label}</span></label>`;
const togRow = (at, label, on, sub) => `<div class="set-row">${tog(at, label, on)}<span class="grow">${sub ? `<span class="sub">${sub}</span>` : ''}</span></div>`; // with a line that says what it does
// the shared kits' own on/off controls in the same shape; the kits still read and set them (data-pf-chal, data-fx)
const chalHTML = () => `<label class="pf-chal"><span class="tog"><input type="checkbox" role="switch" data-pf-chal ${PF.challengeOn() ? 'checked' : ''}><span>Challenge game</span></span><small>${esc(CL.LOG.note)}</small></label>`;
function fxButtons(box) {
  const rows = [...box.querySelectorAll('[data-row]')].filter(r => r.querySelector('.switch')); if (!rows.length) return;
  rows.forEach(r => {
    const sw = r.querySelector('.switch'), lab = r.querySelector('label.fx-lab, .fx-lab label'), q = r.querySelector('.q');
    sw.className = 'tog'; sw.querySelector('span').textContent = lab.textContent; r.replaceChildren(sw, ...(q ? [q] : []));
  });
  const wrap = document.createElement('div'); wrap.className = 'set-row togs'; rows[1].before(wrap); // Sound stays above Volume, the rest share a row
  rows.slice(1).forEach(r => { r.classList.remove('set-row', 'fx-row'); wrap.append(r); });
}
function xPicker() {
  const on = xPicked(), n = seatsN();
  const row = (name, sub, ctl) => `<div class="set-row"><span class="grow">${name}${sub ? `<span class="sub">${esc(sub)}</span>` : ''}</span>${ctl}</div>`;
  const opts = on.filter(k => xLoaded([k])).map(k => {
    const now = xOptsOf(k, n);
    return (E.X.uis[k].options || []).map(o => (o.at || (o.show && !o.show(n, now, on)) ? '' : !o.values ? togRow(`data-xopt="${k}:${o.id}"`, esc(o.label), now[o.id], o.sub && esc(o.sub)) : row(esc(o.label), o.sub,
      `<select class="inp" style="min-width:5em" data-xopt="${k}:${o.id}" aria-label="${esc(o.label)}">${xValues(o, n, now).map(([v, l, ok], i) => `<option value="${i}" ${v === now[o.id] ? 'selected' : ''} ${ok === false ? 'disabled' : ''}>${esc(l)}</option>`).join('')}</select>`))).join('');
  }).join('');
  return `<div id="xBox">${on.map(k => `<div class="small muted x-sub">${esc(XL[k].sub)} ${why('x:' + k)}</div>`).join('')}${opts}</div>`;
}
// key: 'sea', 'sea+ck', '' = the base game
function pickGame(key) {
  if (key === xPicked().join('+')) return;
  app.xTried = null; app.mapPick = false; S.x = { on: Object.fromEntries(key.split('+').filter(Boolean).map(k => [k, true])), opt: Object.assign({}, S.x && S.x.opt) }; saveSettings();
}
// the look of the page: the game on the table, else the one picked; the first screen and Benchmark keep the plain one
function themeKey() {
  if (['home', 'bench', 'series', 'review'].includes(app.tab)) return 'base';
  const net = app.net && app.net.status !== 'none' ? app.net : null;
  if (['play', 'online'].includes(app.tab)) { if (net) return xKeysOfNet(net).join('+') || 'base'; if (app.bench) return 'base'; if (app.st) return app.st.x ? app.st.x.on.join('+') : 'base'; }
  return xPicked().join('+') || 'base';
}
// the rules of one game. An expansion: what is new for somebody who knows Catan, in pictures (js/explain.js), and under
// "Full rules" its whole text, then the base game's
function rulesSheet(key) {
  const keys = key.split('+').filter(Boolean);
  needX(keys).then(ok => {
    if (!ok) { xSorry(keys); return; }
    const news = keys.length && window.CatanExplain ? window.CatanExplain.html(E, keys, k => xOptsOf(k, null, keys)) : '', [a, z] = news ? [`${news}<details class="ex-full"><summary>Full rules</summary>`, '</details>'] : ['', ''];
    openSheet(`<div class="sheet-h"><span class="h">${esc(keys.length ? xGameName(keys) : 'How to play')}</span><button class="btn sm ghost" data-close>Close</button></div><div class="small muted ed-sub">${esc(xGameSub(keys))}</div>${a}${keys.map((k, i) => `${i || keys.length > 1 ? `<div class="cap" style="margin-top:12px">${esc(xNames([k]))}</div>` : ''}<div class="why">${xOwn(k, 'rules', keys) || ''}</div>`).join('')}${keys.length ? '<p class="why">No Expert, Advisor or Card counting in expansion games.</p><div class="cap" style="margin-top:12px">Base game</div>' : ''}<p class="why">${WHY.game[1]}</p>${rulesExtra()}${z}`);
  });
}
// how to use this site (js/guide.js), for the game on screen: a sheet, so closing it leaves the table as it was
function guideSheet() {
  const keys = themeKey().split('+').filter(k => XL[k]), g = ['play', 'online'].includes(app.tab) ? (app.net && app.net.pub) || app.st : null;
  needX(keys).then(ok => { if (ok) openSheet(window.CatanGuide.html(E, keys, { names: xNames, x: g && g.x, optsOf: k => xOptsOf(k, null, keys) }), sh => { sh.scrollTop = 0; }); else xSorry(keys); });
}
function bindXPicker(on) {
  const save = x => { S.x = x; saveSettings(); render(); };
  document.querySelectorAll('[data-xopt]').forEach(el => el.addEventListener('change', () => {
    const [k, id] = el.dataset.xopt.split(':'), o = E.X.uis[k].options.find(q => q.id === id), opt = Object.assign({}, S.x.opt);
    opt[k] = Object.assign({}, opt[k], { [id]: o.values ? xValues(o, seatsN(), xOptsOf(k))[+el.value][0] : el.checked });
    save({ on: S.x.on, opt });
  }));
}
const xRulesHTML = keys => (xLoaded(keys) ? keys : []).map(k => `<div class="cap" style="margin-top:12px">${esc(xNames([k]))}</div><div class="why">${xOwn(k, 'rules') || ''}</div>`).join('');
const xRulesSheet = k => needX([k]).then(ok => { if (ok) openSheet(`<div class="sheet-h"><span class="h">${esc(xNames([k]))}</span><button class="btn sm ghost" data-close>Close</button></div><div class="why">${xOwn(k, 'rules') || ''}<p>No Expert, Advisor or Card counting in expansion games.</p></div>`); else xSorry([k]); });
// ---- saved and online games
const xSaved = sv => !!(sv && sv.x && sv.phase && sv.phase !== 'over' && sv.v === 1 && !xLoaded(sv.x.on)); // its files aren't here yet
function xResume(sv) {
  app.xBad = null;
  needX(sv.x.on).then(ok => {
    if (!ok) { app.xBad = sv.x.on; render(); return; }
    if (app.st || app.bench || app.net || app.setup) return;
    loadLocal(); render(); scheduleBots();
  });
}
function xWaitPanel() {
  const n = esc(xNames(savedLocal().x.on));
  return app.xBad ? `<div class="phase"><div class="h">Couldn't load ${n}</div><div class="row" style="margin-top:10px"><button class="btn primary grow" id="xAgain">Try again</button><button class="btn" id="quitBtn">Quit game</button></div></div>`
    : `<div class="phase"><div class="h">Loading ${n}…</div></div>`;
}
const xKeysOfNet = s => (s.pub ? (s.pub.x ? s.pub.x.on : []) : E.X.keysOf(((s.options || {}).rules || {}).x));
// the game log: names the expansions, and no level, so "Vs each level" stays about the base game
function xLog(g, d, me) {
  if (!g.x) return d;
  const real = g.players.map((P, i) => i).filter(i => g.players[i].kind !== 'none');
  Object.assign(d, { players: real.length, level: null, opp: null, variant: [g.x.on.map(k => CL.STORED[k] || xNames([k])).join(' + '), d.variant !== 'Standard' && d.variant].filter(Boolean).join(', ') });
  if (d.others) d.others = real.filter(i => i !== me).map(i => E.publicVP(g, i) + (g.players[i].vpCards || 0)).sort((a, b) => b - a);
  if (d.x) delete d.x.luck;
  return d;
}
// ---- the page files (E.X.ui) and their tools
let kindsKey = '';
function setKinds(g) { // the cards in hand of this game: wood brick sheep wheat ore, then the expansions' own
  const on = g.x ? g.x.on : [], key = on.join(); if (key === kindsKey) return; kindsKey = key;
  [RES, RES_COL, RES_NAME, RES_ICON].forEach(a => { a.length = 5; });
  on.forEach(k => (E.X.mods[k].kinds || []).forEach(q => { const u = ((E.X.uis[k] || {}).kinds || {})[q.id] || {}, name = u.name || q.id;
    RES.push(name.toLowerCase()); RES_NAME.push(name); RES_COL.push(u.col || '#8a7fb0'); RES_ICON.push(u.icon || '<circle cx="10" cy="10" r="6" fill="#fff"/>'); }));
  Object.assign(app, { give: zero(), get: zero(), discard: zero(), gx: {}, wx: {}, et: null });
}
const xMem = { game: null, m: {} }; // T.S: each expansion's page memory, for the game and seat on screen
function xTools(k, c) {
  const game = (app.net ? 'net' + app.net.code : (app.st && app.st.gid) || '') + ':' + c.seat;
  if (c.seat >= 0 && xMem.game !== game) { xMem.game = game; xMem.m = {}; }
  return {
    U, pt, hexPts, colorOf, resIcon, costHTML, esc, FX, act, render, toast, tell, get frame() { return GI; },
    hexAt: h => [G.HEXES[h].x * U, G.HEXES[h].y * U], edgeAt: e => G.E[e].v.map(pt),
    name: p => (p === c.seat ? 'You' : (c.g.players[p] || {}).name || ''),
    sheet: xSheet, closeSheet: then => closeSheet(false, typeof then === 'function' ? then : undefined),
    get mode() { return app.mode; }, setMode: xMode, pref: (id, v) => { const P = S.xp || {}; if (v === undefined) return P[k + '.' + id]; S.xp = Object.assign({}, P, { [k + '.' + id]: v }); return saveSettings(); }, /* kept with the settings of this device */ mark: xMark, pickCards: o => xPick(c, o), S: c.seat < 0 ? {} : xMem.m[k] || (xMem.m[k] = {}),
  };
}
const xUis = c => (c.g.x ? c.g.x.on.filter(k => E.X.uis[k]).map(k => Object.assign(Object.create(E.X.uis[k]), { k, T: xTools(k, c) })) : []);
// a mistake in one page file must not take the table down
const xSafe = (u, f) => { try { return f(u); } catch (err) { console.error('Expansion ' + u.k, err); return undefined; } };
const xAsk = (c, f) => { for (const u of xUis(c)) { const r = xSafe(u, f); if (r != null) return r; } return undefined; };
const xHtml = (c, f) => xUis(c).map(u => xSafe(u, f) || '').join('');
const xEach = (g, f) => g.x.on.map(k => f(E.X.uis[k] || {}) || '').join('');
const xList = (g, f) => [].concat(...g.x.on.map(k => (E.X.uis[k] || {})[f] || []));
const xRun = (k, c, what) => { if (typeof what === 'function') { what(c, xTools(k, c)); return; } if (what) act(what); };
function xMode(id) { app.mode = id || null; if (id) pushUndo({ mode: id }); render(); }
document.addEventListener('click', e => { // data-xdo="name:arg" in an expansion's own html
  const q = e.target.closest('[data-xdo]'), c = q && !q.disabled && current(); if (!c || !c.g.x) return;
  const [name, ...arg] = q.dataset.xdo.split(':'), u = xUis(c).find(x => x.actions && x.actions[name]);
  if (u) u.actions[name](c, u.T, arg.join(':'));
});
function xSheet(html, onMount) {
  const sh = $('#sheet'); if (sh.hidden) { openSheet(html, onMount); return; }
  sh.innerHTML = html; sh.querySelectorAll('[data-close]').forEach(b => b.addEventListener('click', () => closeSheet()));
  if (onMount) onMount(sh);
}
function xPick(c, o) { // pick exactly o.count cards (o.any: up to that many)
  const from = o.from || c.g.players[c.seat].res, got = from.map(() => 0);
  const draw = () => {
    const n = E.sum(got), ok = o.any ? n <= o.count : n === o.count;
    xSheet(`<div class="sheet-h"><span class="h">${esc(o.title || 'Pick cards')}</span><button class="btn sm ghost" data-close>Close</button></div>
      <div class="steps"${xCols(from.length)}>${from.map((k, r) => stepper('pk', r, got[r], n >= o.count ? got[r] : k)).join('')}</div>
      <button class="btn primary block" id="xPicked" style="margin-top:8px" ${ok ? '' : 'disabled'}>Done ${n}/${o.count}</button>`, sh => {
      sh.querySelectorAll('[data-st="pk"]').forEach(b => b.addEventListener('click', () => { got[+b.dataset.r] += +b.dataset.d; draw(); }));
      sh.querySelector('#xPicked').addEventListener('click', () => closeSheet(false, () => o.onDone(got)));
    });
  };
  draw();
}
function xMark(what, id) {
  if (what === 'h') { markHex(id); return; }
  if (what === 'e') { const [[ax, ay], [bx, by]] = G.E[id].v.map(pt), l = `x1="${ax}" y1="${ay}" x2="${bx}" y2="${by}"`; addMark(`<line ${l} class="mk-glow"/><line ${l} class="mk-line" style="stroke:#f2c14e"/>`); return; }
  const [x, y] = pt(id); addMark(`<circle cx="${x}" cy="${y}" r="${0.62 * U}" class="mk-glow"/><circle cx="${x}" cy="${y}" r="${0.62 * U}" class="mk-ring" style="stroke:#f2c14e"/>`);
}
// ---- board
const xLayer = (c, f) => xHtml(c, u => (typeof u[f] === 'function' ? u[f](c, u.T) : ''));
function xTile(g, r, h, P) { // a tile the base game doesn't have
  const x = G.HEXES[h].x * U, y = G.HEXES[h].y * U, own = g.x.on.map(k => ((E.X.uis[k] || {}).tiles || {})[r]).find(Boolean);
  const land = fill => `<polygon points="${P}" fill="${fill}"/><polygon points="${P}" fill="url(#tileShade)" class="hedge"/>`;
  let s;
  const kind = own ? '' : r === E.TILE.GOLD ? 'gold' : E.tileIs(g, h) === 'hidden' ? 'fog' : '', pic = kind && LOOK.art('tile', kind, x, y, U, G.rot === 0, 0), th = own && LOOK.art('xart', r); // Realistic; a drawn theme's own tile
  if (pic) s = `${pic}<polygon points="${P}" fill="transparent"/>${kind === 'fog' ? `<text x="${x}" y="${y + 0.16 * U}" class="tokn" style="fill:#22303f">?</text>` : ''}`;
  else if (th) s = (own.fill ? land(LOOK.art('xfill', r) || own.fill) : '') + `<g transform="translate(${x},${y}) scale(${U / 40})">${th}</g>`;
  else if (own) s = (own.fill ? land(own.fill) : '') + (own.svg ? own.svg(x, y, U) : '');
  else if (E.isSea(g, h)) s = `<polygon points="${P}" fill="none" stroke="#dff1fb" stroke-opacity=".16" stroke-width="1.2"/>`;
  else if (E.tileIs(g, h) === 'hidden') s = `${land('url(#xpHidden)')}<text x="${x}" y="${y + 0.16 * U}" class="tokn" style="fill:#d5dfec;opacity:.75">?</text>`;
  else s = land(r === E.TILE.GOLD ? 'url(#xpGold)' : 'url(#pt5)');
  return `<g class="hex" data-h="${h}">${s}</g>`;
}
function xPortSide(g, p, mx, my) { // which side of its edge a harbour lies on
  if (G.HEXES[p.h]) return [G.HEXES[p.h].x * U - mx, G.HEXES[p.h].y * U - my];
  const l = G.E[p.e].hexes.find(h => E.isLand(g, h));
  return l === undefined ? [mx, my] : [mx - G.HEXES[l].x * U, my - G.HEXES[l].y * U];
}
const xBuilding = (g, level, x, y, col) => { const u = g.x.on.map(k => ((E.X.uis[k] || {}).buildings || {})[level]).find(Boolean); return u ? u(x, y, U, col) : city(x, y, col); };
function xTapsSVG(c) { // what the expansions let this seat tap now
  app.xTaps = [];
  if (!c.toAct.includes(c.seat) || app.coverFor >= 0 || c.review) return '';
  xUis(c).forEach(u => { if (u.taps) (xSafe(u, () => u.taps(c, u.T)) || []).forEach(t => app.xTaps.push(Object.assign({ k: u.k }, t))); });
  return app.xTaps.map((t, i) => {
    if (t.at === 'h') return `<polygon points="${hexPts(t.id).map(q => q.join(',')).join(' ')}" class="hl-hex" data-x="${i}"/>`;
    const ends = t.at === 'e' ? G.E[t.id].v.map(pt) : null, [x, y] = ends ? [(ends[0][0] + ends[1][0]) / 2, (ends[0][1] + ends[1][1]) / 2] : pt(t.id);
    if (ends && !t.ring) { const l = `x1="${ends[0][0]}" y1="${ends[0][1]}" x2="${ends[1][0]}" y2="${ends[1][1]}"`; return `<line ${l} class="hl-edge" style="stroke:${colorOf(c.seat)}"/><line ${l} class="hit-edge" data-x="${i}"/>`; }
    return `<g class="hl-v" data-x="${i}"><circle cx="${x}" cy="${y}" r="${(t.ring ? 0.42 : 0.11) * U}" class="${t.ring ? 'hl-city' : 'hl-dot'}"/><circle cx="${x}" cy="${y}" r="${(t.ring ? 0.45 : 0.42) * U}" class="hit"/></g>`;
  }).join('');
}
// small tiles on a wide map: a tap beside the marks counts for the nearest one within 22 px
function xNearest(e) {
  if (!GI.poly || e.target.closest('#live [data-x],[data-v],[data-e],.hl-hex')) return e.target;
  let best = e.target, near = 22;
  document.querySelectorAll('#live [data-v], #live [data-e], #live [data-x]:not(.hl-hex)').forEach(el => {
    const r = el.getBoundingClientRect(), d = Math.hypot(r.left + r.width / 2 - e.clientX, r.top + r.height / 2 - e.clientY);
    if (d < near) { near = d; best = el; }
  });
  return best;
}
// ---- moves
const xDef = (what, t) => { const i = t.indexOf('.'), m = i > 0 && E.X.mods[t.slice(0, i)]; return m ? (m[what] || {})[t.slice(i + 1)] : null; };
// Back may take a move back only if it told nobody anything new: no random draw, no tile turned over, no question opened
const xUndo = (a, b, s) => (UNDO_GAME.includes(a.t) || !!(xDef('moves', a.t) || {}).undo) && b.seed === s.seed && b.dseed === s.dseed && b.hexRes.join() === s.hexRes.join() && (s.phase === b.phase || !s.phase.includes('.'));
function xCanMake(t) { const c = current(); try { return !!c && E.legal(c.g, c.seat).some(m => m.t === t); } catch (err) { return false; } }
const xCardOk = (g, seat, k) => { const i = k.indexOf('.'), d = i > 0 && ((E.X.mods[k.slice(0, i)] || {}).cards || {})[k]; return E.can(g, seat, 'play') === true && !(d && d.ok && !d.ok(g, seat)); };
const xGoods = g => (!g.x ? [] : [].concat(...g.x.on.map(k => Object.keys(E.X.mods[k].goods || {}).filter(id => { const f = E.X.mods[k].goods[id].on; return !f || f(g); }).map(id => { const u = ((E.X.uis[k] || {}).goods || {})[id] || {}; return { id: k + '.' + id, have: E.X.mods[k].goods[id].have, name: u.name || id, icon: `<svg viewBox="0 0 20 20" class="ri" aria-hidden="true">${u.icon || '<circle cx="10" cy="10" r="7" fill="#e2b845"/>'}</svg>` }; }))));
function xOfferGoods() { const pick = o => Object.fromEntries(Object.entries(o || {}).filter(q => q[1] > 0)), gx = pick(app.gx), wx = pick(app.wx), out = {}; if (Object.keys(gx).length) out.gx = gx; if (Object.keys(wx).length) out.wx = wx; return out; }
// ---- texts and boxes
const devName = (g, k) => DEV_NAME[k] || (g.x && g.x.on.map(q => ((E.X.uis[q] || {}).cards || {})[k]).filter(Boolean).map(q => q.name)[0]) || k;
const xPace = (st, k) => (st.x ? st.x.on.map(q => ((E.X.uis[q] || {}).pace || {})[k]).find(Boolean) : 0);
function xDice(g, d) { // a class per die and html after them
  const out = { cls: ['', ''], html: '' }; if (!g || !g.x) return out;
  g.x.on.forEach(k => { const f = (E.X.uis[k] || {}).dice, r = f && f(g, d); if (!r) return; (r.cls || []).forEach((q, i) => { if (q) out.cls[i] = ' ' + q; }); out.html += r.html || ''; });
  return out;
}
const xCols = n => (n > 5 ? ` style="grid-template-columns:repeat(${n > 6 ? Math.ceil(n / 2) : n},1fr)"` : '');
function xWaiting(c) {
  const s = xAsk(c, u => (u.waiting && c.g.phase.startsWith(u.k + '.') ? u.waiting(c, u.T) : undefined)); if (s) return s;
  const L = c.toAct.map(p => (c.g.players[p] || {}).name).filter(Boolean);
  return L.length === 1 ? L[0] + ' decides' : 'Waiting for ' + L.join(', ');
}
function xPanel(c, head) { // an expansion's question to this seat
  const u = xUis(c).find(q => c.g.phase.startsWith(q.k + '.')), p = (u && u.panel && xSafe(u, () => u.panel(c, u.T))) || {}, B = p.buttons || [];
  app.xBtn = B.map(q => Object.assign({}, q, { k: u.k }));
  return `<div class="phase">${head(esc(p.title || 'Your move'), undoTop() ? undoBtn() : '')}${p.text ? `<div class="small muted">${esc(p.text)}</div>` : ''}${p.html || ''}${B.length ? `<div class="row wrap" style="margin-top:8px">${B.map((q, i) => `<button class="btn grow${q.primary ? ' primary' : ''}" data-xb="${i}" ${q.ok === false ? 'disabled' : ''}>${esc(q.label)}</button>`).join('')}</div>` : ''}</div>`;
}
function xBuilds(c, { left, can, extra, hint }) { // the build buttons, changed by the expansions
  const { g, seat } = c, may = t => E.can(g, seat, t) === true, cost = k => E.costOf(g, seat, k);
  let L = [{ id: 'road', label: 'Road', cost: cost('road'), left: left.road, ok: can.road }, { id: 'settle', label: 'Town', cost: cost('settle'), left: left.settle, ok: can.settle }, { id: 'city', label: 'City', cost: cost('city'), left: left.city, ok: can.city }];
  if (left.buy > 0 || (g.stats || []).some(s => s.buy)) L.push({ id: 'buy', label: 'Card', cost: cost('dev'), left: left.buy, ok: can.buy }); // no deck, no button
  if (!extra && (!S.easyTrade || xGoods(g).length)) L.push({ id: 'trade', label: 'Trade', sub: '⇄', ok: may('bank') || may('offer') });
  L.push({ id: 'end', label: extra ? 'Done' : 'End', sub: extra ? 'pass' : 'turn', ok: may('end') });
  xUis(c).forEach(u => {
    if (!u.buttons) return;
    const was = new Map(L.map(q => [q, q.do])), r = xSafe(u, () => u.buttons(c, u.T, L));
    if (Array.isArray(r)) L = r.filter(Boolean).map(q => (was.has(q) && was.get(q) === q.do ? q : Object.assign({}, q, { k: u.k })));
  });
  app.xBtn = L;
  const btn = (q, i) => {
    const out = q.left != null && q.left <= 0, at = q.do ? `data-xb="${i}"` : q.id === 'trade' ? 'id="tradeBtn"' : q.id === 'end' ? 'id="endBtn"' : ['road', 'settle', 'city', 'buy'].includes(q.id) ? `data-build="${q.id}"` : `data-xb="${i}"`;
    return `<button class="bld-btn${app.mode === q.id ? ' on' : ''}${out ? ' out' : ''}${q.id === 'end' ? ' end' : ''}" style="position:relative" ${at} ${q.ok === false || out || (q.ok == null && q.cost) ? 'disabled' : ''}><span>${esc(q.label)}</span>${out ? '<span class="none-left" aria-label="none left">✕ none</span>' : q.sub != null ? `<span class="cost tr">${esc(q.sub)}</span>` : `<span class="cost">${costHTML(q.cost || [])}</span>`}${!out && q.left != null ? `<span class="left" aria-label="${q.left} left">${q.left}</span>` : ''}</button>`;
  };
  return `<div class="phase"><div class="row">${diceHTML(g)}<div class="grow">${hint}</div>${undoBtn()}</div>
        <div class="builds" style="grid-template-columns:repeat(${L.length > 7 ? Math.ceil(L.length / 2) : L.length},minmax(0,1fr))">${L.map(btn).join('')}</div></div>`;
}

// ------------------------------------------------------------ the game the screen shows
function current() { // { g, seat, toAct, online, isHost }
  if (app.net && app.net.pub) {
    const s = app.net;
    const g = CG.merge(s.pub, s.mine, s.mySeat); useGeo(g);
    return { g, seat: s.mySeat, toAct: s.toAct || [], online: true };
  }
  if (!app.st) return null;
  const st = app.st, seat = app.viewer;
  const g = CG.merge(CG.game.publicView(st), CG.game.privateView(st, seat), seat); useGeo(g);
  return { g, seat, toAct: E.actors(st), online: false };
}
// switch the drawn board (and its zoom frame) when a 5-6 player game is shown, and back
function useGeo(g) {
  setKinds(g);
  const want = E.geo(g), info = infoOf(want, g);
  if (want === G && info === GI) return;
  G = want; GI = info; FIT = GI.fit; view.sig = '';
  setVB(Object.assign({}, FIT));
}
const humans = st => st.players.map((P, i) => (P.kind === 'human' ? i : -1)).filter(i => i >= 0);

// ------------------------------------------------------------ sections, sheet, toast
// Main menu (Tim 2026-12-16: "there should be a main menu for catan that splits the cite into different sections
// ... so everything is clear"). It replaces the old tab bar (Online play / In-person play / Settings): every
// section is one tap from the menu, and the top-left back arrow always leads back to it.
// Sections: menu, play (vs computer, the table), online (join + make a room), bench (Benchmark), series-<n> (a
// series review), review-<deal> (one benchmark game: board + replay), tracker (In-person), stats (vs each level), settings.
// home (2026-12-29) = the first screen, which game; menu = that game's own menu.
// maps (2026-12-31) = between the two for a game with maps of its own (Seafarers): a picture card per map.
const SECTIONS = ['home', 'maps', 'menu', 'play', 'online', 'bench', 'series', 'review', 'tracker', 'stats', 'settings'];
const ICON = {
  play: '<path d="M12 3l8 4.6v8.8L12 21l-8-4.6V7.6z" fill="none" stroke="currentColor" stroke-width="2" stroke-linejoin="round"/>',
  bench: '<circle cx="12" cy="12" r="8.5" fill="none" stroke="currentColor" stroke-width="2"/><circle cx="12" cy="12" r="4.5" fill="none" stroke="currentColor" stroke-width="2"/><circle cx="12" cy="12" r="1.4" fill="currentColor"/>',
  online: '<circle cx="12" cy="12" r="8.5" fill="none" stroke="currentColor" stroke-width="2"/><path d="M3.5 12h17M12 3.5c3 3.2 3 13.8 0 17M12 3.5c-3 3.2-3 13.8 0 17" fill="none" stroke="currentColor" stroke-width="1.8"/>',
  tracker: '<rect x="3" y="9" width="11" height="11" rx="2.6" fill="none" stroke="currentColor" stroke-width="2"/><path d="M10.5 6.2l1.2-1.6a2.4 2.4 0 0 1 3.4-.5l5 3.8a2.4 2.4 0 0 1 .5 3.4l-3.3 4.4" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"/><g fill="currentColor"><circle cx="6.4" cy="12.4" r="1.2"/><circle cx="10.6" cy="16.6" r="1.2"/><circle cx="6.4" cy="16.6" r="1.2"/><circle cx="10.6" cy="12.4" r="1.2"/></g>',
  stats: '<path d="M4 19l5-6 4 3 7-9" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"/>',
  settings: '<circle cx="12" cy="12" r="3.2" fill="none" stroke="currentColor" stroke-width="2"/><path d="M12 2.8v3M12 18.2v3M2.8 12h3M18.2 12h3M5.5 5.5l2.1 2.1M16.4 16.4l2.1 2.1M5.5 18.5l2.1-2.1M16.4 7.6l2.1-2.1" stroke="currentColor" stroke-width="2" stroke-linecap="round"/>',
  guide: '<circle cx="12" cy="12" r="8.5" fill="none" stroke="currentColor" stroke-width="2"/><path d="M9.3 9.6a2.7 2.7 0 1 1 4 2.400c-.9.5-1.300 1-1.300 1.900" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"/><circle cx="12" cy="16.800" r="1.200" fill="currentColor"/>',
  rules: '<path d="M4 5.5c3-1.4 5.6-1 8 .8 2.4-1.8 5-2.2 8-.8v13c-3-1.4-5.6-1-8 .8-2.4-1.8-5-2.2-8-.8zM12 6.3v13" fill="none" stroke="currentColor" stroke-width="2" stroke-linejoin="round"/>',
  resume: '<path d="M8 5l11 7-11 7z" fill="currentColor"/>',
};
// series / review args name their benchmark level: "expert-v3.2:1" (a bare number = the level picked)
const parseHash = h => { const m = /^([a-z]+)(?:-((?:[a-z][a-z0-9.-]*:)?\d+))?$/.exec(h || ''); return m && SECTIONS.includes(m[1]) ? { tab: m[1], arg: m[2] ? (m[2].includes(':') ? m[2] : +m[2]) : null } : null; };
const hashOf = (tab, arg) => '#' + tab + (arg != null ? '-' + arg : '');
// app.trail mirrors the browser history of sections (index = history depth d), so a step can go back
// instead of stacking a copy of where you were
const trail = [];
function goTab(id, push = true, arg = null) {
  if (app.tab === id && app.arg === arg) return;
  app.tab = id; app.arg = arg;
  const d = (history.state && history.state.d) || 0;
  if (push === 'replace') { history.replaceState({ tab: id, arg, d }, '', hashOf(id, arg)); trail[d] = { tab: id, arg }; }
  else if (push) { history.pushState({ tab: id, arg, d: d + 1 }, '', hashOf(id, arg)); trail.length = d + 1; trail[d + 1] = { tab: id, arg }; }
  render();
}
// to a section: one step back if that is where you came from, otherwise this entry becomes it
function goBackTo(id, arg = null) {
  const d = (history.state && history.state.d) || 0, prev = trail[d - 1];
  if (d > 0 && prev && prev.tab === id && prev.arg === arg) history.back();
  else goTab(id, 'replace', arg);
}
// header back with nothing left to take back here: where you were before, or the menu
function navBack() {
  if (app.tab === 'home') return;
  if (history.state && history.state.d > 0) history.back(); else goTab(app.tab === 'maps' || (app.tab === 'menu' && !hasMaps()) ? 'home' : app.tab === 'menu' ? 'maps' : 'menu', 'replace');
}
addEventListener('popstate', e => {
  if (!$('#sheet').hidden) { closeSheet(true); return; }
  const s = (e.state && e.state.tab ? e.state : null) || parseHash(location.hash.slice(1)) || { tab: 'home', arg: null };
  if (e.state && e.state.d != null) trail[e.state.d] = { tab: s.tab, arg: s.arg ?? null };
  app.tab = s.tab; app.arg = s.arg ?? null; render();
  const f = app.afterPop; app.afterPop = null; if (f) f();
});
function openSheet(html, onMount) {
  const sh = $('#sheet'); sh.innerHTML = html; sh.hidden = false; $('#sheetBack').hidden = false;
  history.pushState(Object.assign({}, history.state, { sheet: 1 }), '', location.hash || '#play');
  sh.querySelectorAll('[data-close]').forEach(b => b.addEventListener('click', () => closeSheet()));
  if (onMount) onMount(sh);
  updateBack();
}
// then: runs once the sheet's history step is gone (so a move to another section isn't undone by that step)
function closeSheet(fromPop, then) {
  $('#sheet').hidden = true; $('#sheetBack').hidden = true; app.price = null;
  if (!fromPop && history.state && history.state.sheet) { app.afterPop = then || null; history.back(); } else if (then) then();
  updateBack();
}
$('#sheetBack').addEventListener('click', () => closeSheet());
let toastT = 0;
let toastHold = 0; // what must be read first keeps the place at the top until then
function toast(msg, ms) { if (app.hush) return; if (toastHold > Date.now()) { clearTimeout(toastT); toastT = setTimeout(() => toast(msg, ms), toastHold - Date.now()); return; } const t = $('#toast'); t.textContent = msg; t.classList.remove('tell'); t.hidden = false; clearTimeout(toastT); toastT = setTimeout(() => { t.hidden = true; }, ms || 2400); }
// what you tapped on the board: its name, then the detail
function tell(title, detail) { const t = $('#toast'); toastHold = 0; toast(title, 5000); if (app.hush || !detail) return; t.innerHTML = `<b>${esc(title)}</b> ${esc(detail)}`; t.classList.add('tell'); }
// Online: this device's save of the game failed (online.js snap.problem). It stays said until a save gets
// through; online.js tries again every 5 s. Being offline or a lost room are not failed saves.
let unsaved = '';
function sayUnsaved(s) {
  const p = (s && s.isHost && s.problem) || '', msg = /^(No internet connection\.|Lost the connection to the room)/.test(p) ? '' : p;
  const t = $('#toast'), up = !!unsaved && !t.hidden && t.textContent === unsaved;
  if (msg && !(up && msg === unsaved)) { toast(msg); clearTimeout(toastT); }
  if (!msg && up) t.hidden = true;
  unsaved = msg;
}
const why = key => `<button class="q" data-why="${key}" aria-label="Why?">?</button>`;
const WHY = {
  bench: ['Benchmark', 'Same 10 boards and dice for everyone, so only skill differs. You can change speed, sound, zoom, odds dots, table and dice chart; nothing else.'],
  // the level on screen (app.yLv): "Expert v3.2 in your seat"
  get yard() { const lv = app.yLv || 'hard', nm = BN ? BN.label(lv) : 'Hard', y = yardOf(lv); return [nm + ' in your seat', y ? `What ${nm} would score playing your seat on the same board and dice: ${y.n} computer games per deal. Beat it and you played better than ${nm} would have.` : `What ${nm} would score playing your seat on the same board and dice. Its computer games are still being played (yardstick pending).`]; },
  get even() { const nm = BN ? BN.label(app.yLv || 'hard') : 'Hard'; return ['Even', `If everyone at the table were equally good: 1 win in 4 games, 2.5th place on average, and the average points of a ${nm} player over all benchmark deals.`]; },
  luck: ['Dice luck', 'Cards the dice gave you divided by what your towns would get on average. Over 100% = lucky dice.'],
  vsl: ['Vs each level', 'Every finished game against computers in your game log. Even = what you would win if you were exactly as good as them: 1 in 3 at a 3-player table, 1 in 4 at 4, and so on. Mixed = computers of different levels (or people too) at one table. Challenge counts benchmark games too; a challenge game you quit is a loss, a regular game you left is not counted. Games from before the game log have no player count and are left out.'],
  get skill() { return ['By skill level', window.CatanSkill.WHY]; },
  assists: ['Allowed', 'Helpers anyone in this game may turn on, the same for every player and every online friend. Switch them all off for a game with no help. Each player still chooses which allowed ones they see.'],
  game: ['How to play', 'Roll, collect from tiles next to your towns, build. Road = wood + brick. Town = wood, brick, sheep, wheat. City = 2 wheat + 3 ore. Card = sheep, wheat, ore. First to 10 points wins. A 7 moves the robber: anyone with more than 7 cards gives back half.'],
  oddsAll: ['Red odds', 'Off: corners under 7 dots show no number, since they are rarely worth a town, unless they are among the best 20% of open corners (at least 5 always show). On: every open corner shows its number. Applies to In-person play too.'],
  odds: ['Spot odds', 'Numbers on open corners add up the dots of the tiles around them (a 6 or 8 is 5 dots, a 2 or 12 is 1). Each dot is one roll in 36, the same count as In-person play.'],
  weighted: ['Weighted', 'Corner numbers count a dot of a scarce resource for more and a common one for less. Each resource weighs (average dots per resource) ÷ (its dots on this board), between 0.5 and 2.'],
  mine: ['Mine', 'With Weighted on, weights fit you: a resource counts more the less of it you already get compared with what building needs (2 roads + town + city + card: wheat and ore 4, wood and brick 3, sheep 2). Being scarce on corners still open only nudges it up a little.'],
  advisor: ['Advisor', 'Corner numbers become a score for you: your Mine value, plus a bonus for resources and numbers you lack, plus what the corner is worth to the opponent who could reach it soonest, plus good corners next to it that an opponent\'s roads were heading for. Scaled so an average corner keeps its usual dots. Applies to In-person play too (selected colour). In Online play, rings show suggestions: gold = best, silver = next, a player\'s colour = where they will likely place a town first.'],
  count: ['Card counting', 'Under each player: the cards they are certain to hold, worked out from what everyone at the table can see (dice, costs, trades, the bank) and the steals you were in. A ? card is one you can\'t be sure of, usually after a steal you didn\'t see; what is spent or traded later can clear it up. Tap the cards for what the ? cards can be, and which development cards are left. It never looks at anyone\'s hand. Base game only (3-6 players).'],
  online: ['Online','Make a room with an "Online friend" seat, then friends type its code here. Seats nobody takes become computers.'],
  get trade() {
    const c = current(), t = c ? c.g.rules.trade : undefined;
    return ['Trading', 'Bank: 4 of one for 1. A 3:1 harbour or a 2:1 harbour of that kind is cheaper once you have a town on it. ' + (t === 'none' ? 'This game has no trades between players.' : 'Offers to players: computers say yes when the deal helps them and you are not about to win.' + (t ? ` Or ask: pick only what you want to get. Everyone who has it can name what they want for it, and you take one answer or none. ${t === 'open' ? 'No limit, but the same offer or ask only once a turn.' : 'Three offers or asks a turn in all.'}` : ''))];
  },
  strong: ['How strong?', 'Measured in computer-only games in node; see Settings.'],
  extra: ['Extra build', 'With 5 or 6 players, after each turn everyone else gets a build step in turn order: build or buy a card, but no trading and no playing cards. It keeps the waits short. Players who can\'t afford anything are skipped.'],
  big: ['5-6 players', 'A 30-tile board (2 deserts, 11 harbours), 34 development cards, 24 of each resource, and an extra build step for everyone after each turn.'],
};
// Learn: real videos, each checked with YouTube's oEmbed (title matches) on 2026-10-28
const VIDEOS = [
  ['How to play · Watch It Played', 'https://www.youtube.com/watch?v=oiQ6SgBzfqY'],
  ['Rules in 4 minutes · The Rules Girl', 'https://www.youtube.com/watch?v=4fUa_ZJ7beM'],
  ['Strategy guide · Colonist', 'https://www.youtube.com/watch?v=p6qsFP168Nc'],
  ['5-6 players · Cardboard Crash Course', 'https://www.youtube.com/watch?v=EMWmMAw43ic'],
];
const videosHTML = () => `<div class="cap" style="margin-top:12px">Videos</div><ul class="vids">${VIDEOS.map(([t, u]) => `<li><a href="${u}" target="_blank" rel="noopener">${esc(t)}</a></li>`).join('')}</ul>`;
const rulesExtra = () => `<p class="why small muted">5-6 players: bigger board and an extra build step after each turn. House rules (friendly robber, balanced board, trading, points to win) are in Settings.</p>${videosHTML()}`;
document.addEventListener('click', e => {
  const q = e.target.closest('[data-why]'); if (!q) return;
  if (q.dataset.why === 'guide') { guideSheet(); return; }
  if (q.dataset.why.startsWith('ed:')) { rulesSheet(q.dataset.why.slice(3)); return; }
  if (q.dataset.why.startsWith('x:')) { xRulesSheet(q.dataset.why.slice(2)); return; }
  const [t, b] = WHY[q.dataset.why] || ['', ''];
  openSheet(`<div class="sheet-h"><span class="h">${t}</span><button class="btn sm ghost" data-close>Close</button></div><p class="why">${b}</p>${q.dataset.why === 'strong' ? strengthTable() : ''}${q.dataset.why === 'game' ? xRulesHTML(xPicked()) + rulesExtra() : ''}`);
});

// ------------------------------------------------------------ board drawing
const pt = v => [G.V[v].x * U, G.V[v].y * U];
const hexPts = h => [0, 1, 2, 3, 4, 5].map(i => { const a = Math.PI / 180 * (60 * i + G.rot); return [(G.HEXES[h].x + Math.cos(a) * 0.985) * U, (G.HEXES[h].y + Math.sin(a) * 0.985) * U]; });
// the whole-board frame; the 5-6 player board is bigger, so it gets a wider frame of the same shape
const fitFor = g => (g === E.BIG ? { x: -7.5 * U, y: -6.5 * U, w: 15 * U, h: 13 * U } : { x: -5.6 * U, y: -4.85 * U, w: 11.2 * U, h: 9.7 * U });
// GI = the drawn board's frame { fit, poly, big }: poly (its outline) only for a board an expansion made
const BASE_INFO = [E.G, E.BIG].map(g => ({ fit: fitFor(g), poly: null, big: g === E.BIG }));
const INFO = new WeakMap();
function infoOf(geom, g) {
  if (geom === E.G) return BASE_INFO[0]; if (geom === E.BIG) return BASE_INFO[1];
  const rim = g.ports.some(p => geom.E[p.e].hexes.length === 1) ? 1 : 0; // a harbour outside the tiles needs a wider edge
  let L = INFO.get(geom); if (!L) INFO.set(geom, L = []);
  return L[rim] || (L[rim] = xFrame(geom, rim ? 1.25 : 0.3));
}
// the frame of any board: the hull round its tiles, m tile radii wider, in a view box of the board's usual shape
function xFrame(geom, m) {
  const P = geom.V.map(v => [v.x, v.y]).sort((a, b) => a[0] - b[0] || a[1] - b[1]), cross = (o, a, b) => (a[0] - o[0]) * (b[1] - o[1]) - (a[1] - o[1]) * (b[0] - o[0]);
  const half = Q => { const h = []; for (const p of Q) { while (h.length > 1 && cross(h[h.length - 2], h[h.length - 1], p) <= 1e-6) h.pop(); h.push(p); } h.pop(); return h; };
  const H = half(P).concat(half(P.slice().reverse())), n = H.length;
  const out = (a, b) => { const x = b[1] - a[1], y = a[0] - b[0], l = Math.hypot(x, y); return [x / l, y / l]; }; // outward side of an edge
  const poly = H.map((p, i) => { const a = out(H[(i + n - 1) % n], p), b = out(p, H[(i + 1) % n]), k = m / (1 + a[0] * b[0] + a[1] * b[1]); return [p[0] + (a[0] + b[0]) * k, p[1] + (a[1] + b[1]) * k]; });
  const X = poly.map(p => p[0]), Y = poly.map(p => p[1]), x0 = Math.min(...X) - 0.12, x1 = Math.max(...X) + 0.12, y0 = Math.min(...Y) - 0.12, y1 = Math.max(...Y) + 0.12;
  const w = Math.max(x1 - x0, (y1 - y0) * 448 / 388), h = w * 388 / 448;
  return { fit: { x: ((x0 + x1) / 2 - w / 2) * U, y: ((y0 + y1) / 2 - h / 2) * U, w: w * U, h: h * U }, poly, big: w > 13 };
}
let GI = BASE_INFO[0], FIT = GI.fit;
const TK = () => (GI.big ? 1.22 : 1); // number tokens a little larger on the big board so they stay readable
const view = { vb: Object.assign({}, FIT), sig: '' };
// original tile prints: pines, brick courses, grazing dots, wheat rows, rock facets, dunes (js/board-art.js)
const patterns = ART.patterns;
function drawStatic(g) {
  const sig = g.hexRes.join() + '|' + g.hexNum.join() + '|' + g.ports.map(p => p.type).join() + (g.x ? '|' + g.ports.map(p => p.e + ',' + p.h).join() + g.x.on : '');
  if (view.sig === sig) return;
  view.sig = sig;
  $('#board').classList.toggle('big', GI.big);
  $('#static').innerHTML = staticHTML(g);
}
function portAt(g, p) { // where the token of a harbour lies
  const [a, b] = G.E[p.e].v, [ax, ay] = pt(a), [bx, by] = pt(b), mx = (ax + bx) / 2, my = (ay + by) / 2;
  // the token sits square out from its coast edge, so both corners are equally far from it and the
  // corner markers (spot odds) never cover it (pointing it from the board centre put it on one corner)
  let ox = ay - by, oy = bx - ax; const len = Math.hypot(ox, oy); ox /= len; oy /= len;
  if (GI.poly) { const [sx, sy] = xPortSide(g, p, mx, my); if (ox * sx + oy * sy < 0) { ox = -ox; oy = -oy; } }
  else if (ox * mx + oy * my < 0) { ox = -ox; oy = -oy; }
  return [mx + ox * 0.76 * U, my + oy * 0.76 * U]; // far enough out that the piers show between token and corners
}
// the empty board as SVG (also the picture on the main menu); needs G set to the board of g
function staticHTML(g) {
  const big = GI.big, tk = TK();
  const sea = (GI.poly || (big ? [[7.05, 0], [7.05, 3.3], [1.2, 6.45], [-1.2, 6.45], [-7.05, 3.3], [-7.05, 0], [-7.05, -3.3], [-1.2, -6.45], [1.2, -6.45], [7.05, -3.3]]
    : [0, 1, 2, 3, 4, 5].map(i => { const a = Math.PI / 3 * i; return [Math.cos(a) * 5.55, Math.sin(a) * 5.55]; })))
    .map(([x, y]) => (x * U).toFixed(1) + ',' + (y * U).toFixed(1)).join(' ');
  let h = patterns(g.x ? ART.XDEFS + xEach(g, u => u.defs) : '');
  h += `<polygon class="frame" points="${sea}" /><polygon points="${sea}" fill="url(#seaG)"/><polygon points="${sea}" fill="url(#waves)"/>`;
  const real = LOOK.real(), flat = G.rot === 0, P0 = i => hexPts(i).map(q => q.map(x => x.toFixed(1)).join(',')).join(' '); let tops = '';
  if (real) h += LOOK.art('shore', g.hexRes.map((_, i) => i).filter(i => !g.x || E.isLand(g, i)).map(P0)) + LOOK.art('tray', sea);
  // harbours: two piers and a token
  g.ports.forEach(p => {
    const [a, b] = G.E[p.e].v, [ax, ay] = pt(a), [bx, by] = pt(b), [tx, ty] = portAt(g, p);
    const r = E.kinds(g).indexOf(p.type);
    if (real) { h += LOOK.art('pier', ax, ay, tx, ty, U) + LOOK.art('pier', bx, by, tx, ty, U); tops += `<g class="port">${LOOK.art('port', r, tx, ty, U)}</g>`; return; } // the token over the tiles
    h += `<g class="port"><path d="M${ax},${ay}L${tx},${ty}M${bx},${by}L${tx},${ty}" class="pier"/>
      ${LOOK.art('disc', tx, ty, 0.38 * U, `class="ptok" ${r >= 0 ? `style="stroke:${RES_COL[r]}"` : ''}`) || `<circle cx="${tx}" cy="${ty}" r="${0.38 * U}" class="ptok" ${r >= 0 ? `style="stroke:${RES_COL[r]}"` : ''}/>`}
      ${r >= 0 ? `<svg x="${tx - 0.15 * U}" y="${ty - 0.35 * U}" width="${0.3 * U}" height="${0.3 * U}" viewBox="0 0 20 20" aria-hidden="true">${RES_ICON[r]}</svg>` : ''}
      <text x="${tx}" y="${ty + (r >= 0 ? 0.19 : 0.13) * U}" class="ptxt">${r >= 0 ? '2:1' : '3:1'}</text></g>`;
  });
  const order = g.hexRes.map((_, i) => i); if (real) order.sort((a, b) => G.HEXES[a].y - G.HEXES[b].y); // mountains and trees stand up over the tile behind
  order.forEach(i => {
    const r = g.hexRes[i], P = P0(i), pic = real && r >= -1 && LOOK.art('tile', r, G.HEXES[i].x * U, G.HEXES[i].y * U, U, flat, g.hexRes.slice(0, i).filter(q => q === r).length);
    if (pic) { h += `<g class="hex" data-h="${i}">${pic}<polygon points="${P}" fill="transparent"/></g>`; return; }
    if (g.x && r < -1) { h += xTile(g, r, i, P); return; }
    h += `<g class="hex" data-h="${i}"><polygon points="${P}" fill="url(#pt${r < 0 ? 5 : r})"/><polygon points="${P}" fill="url(#tileShade)" class="hedge"/></g>`;
  });
  h += tops;
  g.hexNum.forEach((n, i) => {
    if (!n) return;
    const cx = G.HEXES[i].x * U, cy = G.HEXES[i].y * U, pp = E.pips(n), red = n === 6 || n === 8;
    if (real) { h += `<g class="tok${red ? ' red' : ''}" data-num="${i}">${LOOK.art('token', n, cx, cy, U, tk)}</g>`; return; }
    let dots = ''; for (let k = 0; k < pp; k++) dots += `<circle cx="${cx + (k - (pp - 1) / 2) * 0.1 * tk * U}" cy="${cy + 0.25 * tk * U}" r="${0.034 * tk * U}" />`;
    h += `<g class="tok${red ? ' red' : ''}" data-num="${i}"><circle cx="${cx}" cy="${cy}" r="${0.4 * tk * U}" class="tokc"/><text x="${cx}" y="${cy + 0.1 * tk * U}" class="tokn">${n}</text><g class="pips">${dots}</g></g>`;
  });
  return h;
}
function house(x, y, s, cls, col) {
  const k = s * U;
  return `<path class="${cls}" style="fill:${col}" d="${ART.houseD(x, y, k)}"/>`;
}
function city(x, y, col) {
  const k = 0.36 * U;
  return `<path class="bld" style="fill:${col}" d="${ART.cityD(x, y, k)}"/>`; // shape shared with In-person play (js/board-art.js)
}
// roads, robber and buildings (the table and the picture on the main menu)
function piecesHTML(g, c) {
  const lc = g.x ? c || { g, seat: -1, toAct: [], online: false } : null;
  let h = lc ? xLayer(lc, 'under') : '';
  g.eOwner.forEach((o, e) => {
    if (o < 0) return;
    const [a, b] = G.E[e].v, [ax, ay] = pt(a), [bx, by] = pt(b), t = 0.17;
    const pic = LOOK.art('road', ax, ay, bx, by, colorOf(o), U, G.rot === 0); if (pic) { h += pic; return; }
    const x1 = ax + (bx - ax) * t, y1 = ay + (by - ay) * t, x2 = bx - (bx - ax) * t, y2 = by - (by - ay) * t;
    h += `<line x1="${x1}" y1="${y1}" x2="${x2}" y2="${y2}" class="road-u"/><line x1="${x1}" y1="${y1}" x2="${x2}" y2="${y2}" class="road" style="stroke:${colorOf(o)}"/>`;
  });
  // robber
  const rh = G.HEXES[g.robber]; // -1: beside the board (expansions)
  const rx = rh && rh.x * U - (0.52 + (TK() - 1) * 0.4) * U, ry = rh && rh.y * U + 0.05 * U;
  let rob = '';
  if (rh && (!g.x || E.robberOn(g))) rob = `<g class="robber" transform="translate(${rx},${ry})">${LOOK.art('robber', U) || `<ellipse cx="0" cy="${0.36 * U}" rx="${0.2 * U}" ry="${0.07 * U}" fill="rgba(0,0,0,.35)"/><path d="M${-0.17 * U},${0.36 * U}Q${-0.2 * U},${0.02 * U} ${-0.09 * U},${-0.1 * U}A${0.12 * U},${0.12 * U} 0 1 1 ${0.09 * U},${-0.1 * U}Q${0.2 * U},${0.02 * U} ${0.17 * U},${0.36 * U}Z" fill="#3b3640" stroke="#16131a" stroke-width="1.5"/>`}</g>`;
  if (!LOOK.art('robber', U)) { h += rob; rob = ''; } // the tall buildings of Realistic and the drawn themes would hide him: there he stands in front of them
  // buildings
  const vs = g.vOwner.map((_, v) => v); if (LOOK.real()) vs.sort((a, b) => pt(a)[1] - pt(b)[1]);
  vs.forEach(v => {
    const o = g.vOwner[v]; if (o < 0) return;
    const [x, y] = pt(v), pic = g.vLevel[v] < 3 && LOOK.art(g.vLevel[v] === 2 ? 'city' : 'town', x, y, colorOf(o), U); if (pic) { h += pic; return; }
    h += g.vLevel[v] > 2 ? xBuilding(g, g.vLevel[v], x, y, colorOf(o)) : g.vLevel[v] === 2 ? city(x, y, colorOf(o)) : house(x, y, 0.27, 'bld', colorOf(o));
  });
  h += rob;
  return lc ? h + xLayer(lc, 'over') : h;
}
function drawLive(c) {
  const { g } = c, me = c.seat;
  let h = piecesHTML(g, c);
  // what I may tap now
  const hl = targets(c), wNow = weightsFor(g, me), adv = opt('spotOdds') ? advisorFor(g, me) : null;
  const spotVal = v => (adv && adv[v] != null ? Math.round(adv[v]) : spotPips(g, v, wNow));
  // Odds on: when not placing a town, every open corner still shows its number (look-only, taps pass through)
  // badges are small and have no coloured ring (Tim 2026-11-24: "making the odds circles smaller and removing the red circle")
  // the best ones always show (top 20%, at least 5: ART.oddsCut), counted among the corners that can show a number:
  // every open corner, or while placing a town the open ones you may pick
  const oddsOn = opt('spotOdds'), cand = !oddsOn ? [] : hl.kind === 'settle' ? hl.verts.filter(v => openCorner(g, v)) : g.vOwner.map((_, v) => v).filter(v => openCorner(g, v));
  const cut = oddsOn && !S.oddsAll ? ART.oddsCut(cand.map(spotVal)) : null;
  if (oddsOn && hl.kind !== 'settle') cand.forEach(v => {
    const [x, y] = pt(v), odds = spotVal(v);
    if (!ART.oddsShown(odds, S.oddsAll, cut)) return; // summarized: red corners hidden (Tim 2026-11-25), but never the best few
    h += `<g class="odds-p">${ART.oddsBadge(x, y, U, odds)}</g>`;
  });
  hl.hexes.forEach(i => { const P = hexPts(i).map(q => q.join(',')).join(' '); h += `<polygon points="${P}" class="hl-hex" data-h="${i}"/>`; });
  hl.edges.forEach(e => {
    const [a, b] = G.E[e].v, [ax, ay] = pt(a), [bx, by] = pt(b);
    h += `<line x1="${ax}" y1="${ay}" x2="${bx}" y2="${by}" class="hl-edge" style="stroke:${colorOf(me)}"/><line x1="${ax}" y1="${ay}" x2="${bx}" y2="${by}" class="hit-edge" data-e="${e}"/>`;
  });
  hl.verts.forEach(v => {
    const [x, y] = pt(v);
    // a number only where a town may really go: empty corner, no building one road away
    // Odds off: a small soft dot marks the spot instead of an empty white circle; the tap circle stays full size
    let odds = opt('spotOdds') && hl.kind === 'settle' && openCorner(g, v) ? spotVal(v) : '';
    if (odds !== '' && !ART.oddsShown(odds, S.oddsAll, cut)) odds = ''; // red corners: just the dot
    h += `<g class="hl-v" data-v="${v}">${odds !== '' ? ART.oddsBadge(x, y, U, odds) : `<circle cx="${x}" cy="${y}" r="${0.11 * U}" class="hl-dot"/>`}<circle cx="${x}" cy="${y}" r="${0.42 * U}" class="hit"/></g>`;
  });
  hl.cities.forEach(v => { const [x, y] = pt(v); h += `<g class="hl-v" data-v="${v}"><circle cx="${x}" cy="${y}" r="${0.42 * U}" class="hl-city"/><circle cx="${x}" cy="${y}" r="${0.45 * U}" class="hit"/></g>`; });
  if (g.x) h += xTapsSVG(c);
  const sug = adviceFor(c);
  if (sug) h += ringsSVG(sug);
  $('#live').innerHTML = h;
}
// ------------------------------------------------------------ Advisor suggestion rings (js/advice.js)
// Tim 2026-11-25: "a gold circle around a odds number showing high suggestion ... and a silver circle around to
// show less suggestion". Gold = #1, silver = #2, a player's colour (dashed) = where that player will likely put a
// setup town before your next one. Thin strokes over a dark hairline, no fill, never take taps.
const advice = { key: '', val: null };
function canBuild(g, seat) {
  const ok = (what, t) => E.affords(g, seat, what) && E.can(g, seat, t || what) === true;
  return {
    road: !!(ok('road') && E.roadsLeft(g, seat) > 0 && E.legalRoads(g, seat).length),
    settle: !!(ok('settle') && E.settlesLeft(g, seat) > 0 && E.legalSettles(g, seat).length),
    city: !!(ok('city') && E.citiesLeft(g, seat) > 0 && g.vOwner.some((o, v) => o === seat && E.cityOk(g, seat, v))),
    buy: !!(ok('dev', 'buy') && g.deck > 0),
  };
}
function adviceFor(c) {
  const { g, seat } = c, AD = window.CatanAdvice;
  if (!opt('advisor') || seat < 0 || !AD || !g.players[seat] || g.phase === 'over') return null;
  const P = g.players[seat];
  const key = [g.logN, seat, g.phase, g.sub, g.step, g.turn, app.mode, g.vOwner.join(), g.vLevel.join(), g.eOwner.join(), String(P.res), g.deck, g.freeRoads].join('|');
  if (advice.key === key) return advice.val;
  const out = { gold: [], silver: [], opp: [], goldEdges: [], silverEdges: [], goldCity: [], silverCity: [], btn: [] };
  try {
    if (g.phase === 'setup') Object.assign(out, AD.setup(g, seat));
    else {
      const ups = AD.upgrades(g, seat);
      ups.slice(0, 2).forEach((u, i) => { const k = (i ? 'silver' : 'gold') + (u.kind === 'city' ? 'City' : ''); out[k].push(u.v); });
      const mine = buildingNow(g, seat), can = mine ? canBuild(g, seat) : null;
      const roadMode = (g.phase === 'roads' && g.turn === seat) || (mine && app.mode === 'road');
      const r = roadMode || (can && can.road) ? AD.roads(g, seat, E.legalRoads(g, seat)) : [];
      if (roadMode) { if (r[0]) out.goldEdges.push(r[0].e); if (r[1]) out.silverEdges.push(r[1].e); }
      if (can) out.btn = AD.buttons(g, seat, can, ups, r[0] ? r[0].score : 0);
    }
  } catch (err) { console.warn('advice', err); }
  advice.key = key; advice.val = out;
  return out;
}
// the drawing is shared with In-person play (js/board-art.js adviceRings)
const ringsSVG = a => ART.adviceRings(a, { pt, ends: e => G.E[e].v.map(pt), U, colorOf });
// a corner's dots; with "Weighted" on, each dot counts by how scarce its resource is on this board
// (maths shared with In-person play in js/weights.js; engine resources are 0..4 in the same order as W.RES)
// "Mine" (with Weighted): weights for one seat from what it already gets and what is left on open corners.
// The robber's tile always counts (it moves too often to matter; Tim 2026-11-24).
const boardTot = g => W.totals(g.hexRes.map((r, h) => ({ resource: W.RES[r], number: g.hexNum[h] })));
const cornerHexes = (g, v) => G.V[v].hexes.filter(h => g.hexRes[h] >= 0).map(h => ({ resource: W.RES[g.hexRes[h]], pips: E.pips(g.hexNum[h]) }));
const townLand = (g, v) => !g.x || (E.landCorner(g, v) && !g.x.on.some(k => { const f = (E.X.uis[k] || {}).noTown; return f && f(g, v); }));
const openCorner = (g, v) => g.vOwner[v] < 0 && townLand(g, v) &&G.V[v].edges.every(e => G.E[e].v.every(u => g.vOwner[u] < 0));
function ownDots(g, seat) {
  const own = { wood: 0, brick: 0, sheep: 0, wheat: 0, ore: 0 };
  g.vOwner.forEach((o, v) => { if (o === seat) cornerHexes(g, v).forEach(h => { own[h.resource] += h.pips * (g.vLevel[v] === 2 ? 2 : 1); }); });
  return own;
}
function weightsFor(g, seat) {
  if (!opt('weighted')) return null;
  if (!opt('mine') || seat < 0) return W.weights(boardTot(g));
  const open = W.openDots(g.vOwner.map((_, v) => ({ open: openCorner(g, v), hexes: cornerHexes(g, v) })));
  return W.personal(ownDots(g, seat), open, boardTot(g));
}
const spotPips = (g, v, w) => (w ? Math.round(W.weightedSum(cornerHexes(g, v), w)) : G.V[v].hexes.reduce((a, h) => a + E.pips(g.hexNum[h]), 0));
// "Advisor" (js/advisor.js): each open corner's score for this seat (your value + new resources/numbers +
// denying opponents + cutting their roads), on the dot scale; null when off. Replaces the corner numbers.
// the board before Start shows the same corner numbers the game will (Odds / Weighted / Mine / Advisor, as you),
// so a board can be judged before committing to it (Tim 2026-11-25: "allow the weighted or odds displays to be
// shown on the board before you actually start the game")
function previewOdds(g) {
  if (!opt('spotOdds')) return '';
  const w = weightsFor(g, 0), adv = advisorFor(g, 0);
  let h = '';
  const val = v => (adv && adv[v] != null ? Math.round(adv[v]) : spotPips(g, v, w)), cut = ART.oddsCut(g.vOwner.map((_, v) => v).filter(v => townLand(g, v)).map(val));
  g.vOwner.forEach((o, v) => {
    if (!townLand(g, v)) return;
    const [x, y] = pt(v), odds = val(v);
    if (ART.oddsShown(odds, S.oddsAll, cut)) h += `<g class="odds-p">${ART.oddsBadge(x, y, U, odds)}</g>`;
  });
  return h;
}
function advisorFor(g, seat) {
  if (!opt('advisor') || seat < 0 || !window.CatanAdvisor) return null;
  const A = window.CatanAdvisor;
  return A.scores(Object.assign(A.fromEngine(g, G, E.pips), { me: seat })).score;
}

// my own turn after the roll, or my extra build step (5-6 players) on someone else's turn
const buildingNow = (g, seat) => (g.phase === 'main' && g.turn === seat) || (g.phase === 'build' && g.build && g.build.queue[0] === seat);
// what the viewer can tap on the board right now
function targets(c) {
  const out = { verts: [], edges: [], hexes: [], cities: [], kind: '' };
  const { g, seat } = c;
  if (!c.toAct.includes(seat) || app.coverFor >= 0) return out;
  if (g.phase === 'setup') {
    if (g.sub === 'settle') { out.verts = E.setupSpots(g); out.kind = 'settle'; }
    else out.edges = G.V[g.lastV].edges.filter(e => g.eOwner[e] < 0 && (!g.x || E.roadOk(g, seat, e)));
  } else if (g.phase === 'robber' && g.turn === seat) {
    out.hexes = E.robberHexes(g, seat);
  } else if (g.phase === 'roads' && g.turn === seat) out.edges = E.legalRoads(g, seat);
  else if (buildingNow(g, seat)) {
    if (app.mode === 'road') out.edges = E.legalRoads(g, seat);
    if (app.mode === 'settle') { out.verts = E.legalSettles(g, seat); out.kind = 'settle'; }
    if (app.mode === 'city') g.vOwner.forEach((o, v) => { if (o === seat && E.cityOk(g, seat, v)) out.cities.push(v); });
  }
  return out;
}

// ------------------------------------------------------------ zoom + pan (viewBox)
function setVB(vb) {
  const z = Math.max(0.32, Math.min(1, vb.w / FIT.w));
  const w = FIT.w * z, h = FIT.h * z;
  const x = Math.max(FIT.x, Math.min(FIT.x + FIT.w - w, vb.x + (vb.w - w) / 2 * (vb.w === w ? 0 : 0)));
  const y = Math.max(FIT.y, Math.min(FIT.y + FIT.h - h, vb.y));
  view.vb = { x: z === 1 ? FIT.x : x, y: z === 1 ? FIT.y : y, w, h };
  $('#board').setAttribute('viewBox', `${view.vb.x} ${view.vb.y} ${view.vb.w} ${view.vb.h}`);
  $('#fitBtn').classList.toggle('lit', z < 0.999);
}
function zoomBy(f, cx, cy) {
  const vb = view.vb;
  if (cx == null) { cx = vb.x + vb.w / 2; cy = vb.y + vb.h / 2; }
  const w = Math.max(FIT.w * 0.32, Math.min(FIT.w, vb.w * f)), h = w * FIT.h / FIT.w;
  setVB({ x: cx - (cx - vb.x) * (w / vb.w), y: cy - (cy - vb.y) * (h / vb.h), w, h });
}
function toSvg(clientX, clientY) {
  const r = $('#board').getBoundingClientRect(), vb = view.vb;
  const k = Math.min(r.width / vb.w, r.height / vb.h); // the picture is centred in its box: a margin at the sides or above and below
  return [vb.x + vb.w / 2 + (clientX - r.left - r.width / 2) / k, vb.y + vb.h / 2 + (clientY - r.top - r.height / 2) / k];
}
(function panZoom() {
  const svg = $('#board'), pts = new Map();
  let start = null, moved = false, pinch = null;
  svg.addEventListener('pointerdown', e => { pts.set(e.pointerId, [e.clientX, e.clientY]); moved = false; start = { x: e.clientX, y: e.clientY, vb: Object.assign({}, view.vb) };
    if (pts.size === 2) { const [a, b] = [...pts.values()]; pinch = { d: Math.hypot(a[0] - b[0], a[1] - b[1]), vb: Object.assign({}, view.vb), c: toSvg((a[0] + b[0]) / 2, (a[1] + b[1]) / 2) }; } });
  svg.addEventListener('pointermove', e => {
    if (!pts.has(e.pointerId)) return;
    pts.set(e.pointerId, [e.clientX, e.clientY]);
    if (pinch && pts.size === 2) {
      const [a, b] = [...pts.values()], d = Math.hypot(a[0] - b[0], a[1] - b[1]);
      view.vb = Object.assign({}, pinch.vb); zoomBy(pinch.d / d, pinch.c[0], pinch.c[1]); moved = true; return;
    }
    if (!start) return;
    const dx = e.clientX - start.x, dy = e.clientY - start.y;
    if (!moved && Math.hypot(dx, dy) < 8) return;
    if (view.vb.w >= FIT.w - 0.5) return; // nothing to pan at full fit
    moved = true;
    const r = svg.getBoundingClientRect();
    setVB({ x: start.vb.x - dx / r.width * start.vb.w, y: start.vb.y - dy / r.height * start.vb.h, w: start.vb.w, h: start.vb.h });
  });
  const up = e => { pts.delete(e.pointerId); if (pts.size < 2) pinch = null; if (!pts.size) start = null; };
  svg.addEventListener('pointerup', up); svg.addEventListener('pointercancel', up);
  svg.addEventListener('wheel', e => { e.preventDefault(); const [x, y] = toSvg(e.clientX, e.clientY); zoomBy(e.deltaY > 0 ? 1.15 : 0.87, x, y); }, { passive: false });
  svg.addEventListener('click', e => { if (moved) { moved = false; return; } onBoardTap(e); });
  $('#zoomIn').addEventListener('click', () => zoomBy(0.75));
  $('#zoomOut').addEventListener('click', () => zoomBy(1 / 0.75));
  $('#fitBtn').addEventListener('click', () => setVB(Object.assign({}, FIT)));
})();

function onBoardTap(e) {
  if (app.tab !== 'play') return; // the review board only looks
  const c = current(); if (!c) return;
  const g = c.g, at = g.x ? xNearest(e) : e.target;
  const xt = g.x && at.closest('#live [data-x]'); /* not <body data-x>, the look */ if (xt) { const t = app.xTaps[+xt.dataset.x]; if (t) xRun(t.k, c, t.do); return; }
  const v = at.closest('[data-v]'), ed = at.closest('[data-e]'), hx = at.closest('.hl-hex');
  if (v) {
    const id = +v.dataset.v;
    if (g.phase === 'setup') return act({ t: 'settle', v: id });
    if (app.mode === 'settle') return act({ t: 'settle', v: id });
    if (app.mode === 'city') return act({ t: 'city', v: id });
  }
  if (ed) return act({ t: 'road', e: +ed.dataset.e });
  if (hx) {
    const h = +hx.dataset.h, vs = E.victims(g, c.seat, h);
    if (vs.length <= 1) return act({ t: 'robber', h, from: vs.length ? vs[0] : -1 });
    app.robHex = h; render(); return;
  }
  if (!e.target.closest('[data-xdo]')) whatIs(c, e); // not a legal spot: say what it is (a knight or the barbarians' way answers by itself)
}
// Tim 2026-12-31: "when you click on anything on the catan board there should be a message at the top as to what it is and any
// detail about it". The texts: js/board-info.js. It only looks, it never plays a move.
function whatIs(c, e) {
  const g = c.g, uis = xUis(c), off = uis.map(u => u.seatOff || []), name = uis.map(u => u.cityName).find(Boolean);
  const q = window.CatanInfo.at(c, xTools('', c), toSvg(e.clientX, e.clientY), { res: RES, tok: TK(), uis, ports: g.ports.map(p => ({ type: p.type, e: p.e, at: portAt(g, p) })), cityName: name && name[0], noRoute: off.some(L => L.includes('road')) });
  if (q) tell(LOOK.title(q.t), q.d);
}
// a theme with its own names says what a card in your hand is: "Crystal (ore)"
$('#mine').addEventListener('click', e => { const q = e.target.closest('div.rc'), n = q && RES_NAME[+q.dataset.r], t = n && LOOK.title(n); if (t && t !== n) tell(t, `You have ${q.querySelector('b').textContent}.`); });

// ------------------------------------------------------------ moves
function act(a) {
  const c = current(); if (!c) return;
  if (NT && NT.seen() > 1000) NT.done(c.seat); // you moved on: what it said was read
  if (c.online) {
    if (app.net.sending) return;
    app.net.sending = true;
    window.CatanNet.act(StandIn.act(a, app.net, () => PF.log(), true)).then(r => { if (app.net) app.net.sending = false; if (!r.ok) { if (app.ending) { app.ending = app.endSaid = null; toastHold = 0; } toast(r.message); } });
    afterMyMove(a); return;
  }
  const before = app.st;
  try { app.st = E.apply(JSON.parse(JSON.stringify(app.st)), c.seat, a); }
  catch (err) { toast(err.message); FX.play('error'); return; }
  if (app.bench) app.rec.push([c.seat, a]); // benchmark replay: every applied move
  if ((app.st.x ? xUndo(a, before, app.st) : UNDO_GAME.includes(a.t)) && app.st.phase !== 'over' && !challenge()) pushUndo({ before, after: app.st, inMode: app.mode });
  afterMyMove(a);
  changed();
}

// ------------------------------------------------------------ End turn
// An expansion may have something to do first, one move at a time (atEnd: auto improve). Every move is an ordinary one of this
// seat, said at the top. Online each waits until the table has it, and then onNet() comes back here.
function endTurn() {
  const c = current(); app.mode = null; app.ending = null; if (!c) return;
  const first = c.g.x && c.g.phase === 'main' && c.g.turn === c.seat && c.toAct.includes(c.seat) ? xAsk(c, u => (u.atEnd ? u.atEnd(c, u.T) : null)) : null;
  if (!first) { act({ t: 'end' }); return; }
  if (first.say) { const L = app.endSaid && app.endSaid.turn === c.g.turns ? app.endSaid.L : []; L.push(first.say); app.endSaid = { turn: c.g.turns, L }; tell(first.title, L.join(' ')); toastHold = Date.now() + 3500; }
  if (!first.do) { if (first.then) first.then(); return; } // it needs you first
  const n = c.g.logN; act(first.do);
  if (c.online) { app.ending = { turns: c.g.turns, n, until: Date.now() + 15000 }; return; }
  const z = current(); if (z && z.g.logN !== n && z.g.phase === 'main' && z.g.turn === c.seat && z.seat === c.seat) endTurn();
}
function endOn() { // online: the move before the end is in
  const q = app.ending, c = q && current(); if (!q) return;
  if (!c || !c.online || c.g.turns !== q.turns || c.g.phase !== 'main' || Date.now() > q.until) { app.ending = null; return; }
  if (c.g.log.some(e => e.n > q.n && e.p === c.seat)) endTurn(); // mine, not somebody's answer to a trade
}

// ------------------------------------------------------------ Undo (at the table) and Back (top left)
// Two buttons since 2026-12-31 (Tim: "I want to make it only game-wide back button. Basically bringing you to the menu
// previously ... make a second back button that will make the decision go back"). Back closes the box on top, then
// leaves. Undo, at the right end of the dice row, takes back your own last step while nothing else has happened since:
// a build button you picked, or, in a game on this device, a town / road / city / bank trade before anyone else moves.
// Rolls, bought cards, robbing and offers reveal new information, and online moves are
// already shared with the other phones (online.js has no take-back), so those can't be undone.
const UNDO_GAME = ['settle', 'road', 'city', 'bank'];
const undo = [];
const undoOn = () => !app.net && !challenge(); // the only tables with an Undo button; it is grey with nothing to take back
const undoBtn = () => (undoOn() ? `<button class="btn sm undo-btn" id="undoBtn" ${undoTop() || app.mode ? '' : 'disabled'}>Undo</button>` : '');
function pushUndo(u) { undo.push(u); if (undo.length > 60) undo.shift(); }
function setSetting(key, val) {
  if (S[key] === val) return;
  S[key] = val; saveSettings(); if (key === 'look') { LOOK.set(val); return; } render();
}
function undoTop() { // the newest step that can still be taken back; game steps go stale once the game moves on
  while (undo.length) {
    const u = undo[undo.length - 1];
    if ((u.mode && app.mode === u.mode) || (u.after && !app.net && app.st && app.st === u.after)) return u;
    undo.pop();
  }
  return null;
}
const sheetOpen = () => !$('#sheet').hidden;
// On the In-person play tab the arrow belongs to that page (tracker.html in the iframe): it says whether it has
// a step to take back, and takes one back when asked. (Before 2026-11-30 the arrow did nothing on that tab.)
let trackerBack = false;
addEventListener('message', e => {
  const f = $('#trackerFrame');
  if (!f || e.source !== f.contentWindow || !e.data || e.data.catanTracker !== 'canBack') return;
  trackerBack = !!e.data.on; updateBack();
});
function canBack() { return sheetOpen() || app.tab !== 'home'; }
function updateBack() { const b = $('#backBtn'); if (b) b.disabled = !canBack(); }
function goBack() {
  if (app.tab === 'tracker') { if (!trackerBack) { navBack(); return; } const f = $('#trackerFrame'); if (f && f.contentWindow) f.contentWindow.postMessage({ catanTracker: 'back' }, '*'); return; }
  if (sheetOpen()) closeSheet(); else navBack();
}
function undoStep() {
  if (!undoOn()) return;
  const u = undoTop(); if (!u) { if (app.mode) { app.mode = null; render(); } return; }
  undo.pop();
  if (u.mode) { app.mode = null; render(); return; }
  clearTimeout(app.botTimer); if (NT) NT.clear(); // what it told may be taken back
  if (PF) PF.used('undo', slot());
  app.st = u.before; app.mode = u.inMode || null; app.robHex = -1; // back where you were: Town still chosen, tap again
  FX.play('slide');
  changed();
}
$('#backBtn').addEventListener('click', goBack);
function afterMyMove(a) {
  if (['road', 'settle', 'city'].includes(a.t)) {
    const c = current();
    const still = c && buildingNow(c.g, c.seat) && a.t !== 'city' && E.affords(c.g, c.seat, a.t === 'settle' ? 'settle' : 'road');
    if (!still) app.mode = null;
  }
  else if (a.t.includes('.') && app.mode === a.t && !xCanMake(a.t)) app.mode = null;
  if (a.t === 'robber') app.robHex = -1;
  if (a.t === 'discard') app.discard = zero();
  if (a.t === 'offer' || a.t === 'ask' || a.t === 'bank') { app.give = zero(); app.get = zero(); app.gx = {}; app.wx = {}; }
}
// ---- game log (My stats, js/profile.js + js/gamelog.js) ----
function logBegin(s) { // s = online snapshot, or null for the game on this device; safe to call on every redraw
  if (!PF) return;
  if (s) { if (s.status === 'playing' && s.pub && s.mySeat >= 0) { const g = CG.merge(s.pub, s.mine, s.mySeat); if (g.phase !== 'over') PF.begin(Object.assign(xLog(g, CL.start(g, s.mySeat)), { slot: 'online', key: s.code, mode: 'online' })); } }
  else if (app.st && app.bench) PF.begin(Object.assign(CL.start(app.st, 0), { slot: benchSlot(app.bench.level), key: 'b' + app.bench.level + app.bench.deal + '.' + (app.st.gid || ''), mode: 'benchmark', challenge: true }));
  else if (app.st) PF.begin(Object.assign(xLog(app.st, CL.start(app.st, 0)), { slot: app.st.sl || 'g', key: app.st.gid || 'c0', mode: humans(app.st).length > 1 ? 'friends' : 'computer' }));
  const m = document.querySelector('[data-pf-mark]'); if (m && m.dataset.pfMark !== slot()) { m.dataset.pfMark = slot(); PF.refreshChallenge(); }
}
function logEnd(s) {
  const sl = s ? 'online' : slot();
  if (!PF || !PF.openGame(sl)) return; // already written down
  const g = s ? CG.merge(s.pub, s.mine, s.mySeat) : CG.merge(CG.game.publicView(app.st), CG.game.privateView(app.st, 0), 0), me = s ? s.mySeat : 0;
  if (g.phase !== 'over') return;
  const d = xLog(g, CL.details(g, me, s ? null : app.st.lk), me), many = !s && humans(app.st).length > 1, help = [S.weighted && 'weighted', S.advisor && 'advisor', S.count && 'count'].filter(Boolean).join(',');
  const bsl = !s && !!app.bench && sl === benchSlot(app.bench.level);
  if (bsl) Object.assign(d.x, { bench: app.bench.deal, build: app.bench.build }); // which deal, which computers
  else if (!s && XP && hasExpert(app.st)) d.x.build = xVer(app.st) === XP.VERSION ? XP.tag({}) : hasAhead(app.st) && MASTER ? MASTER.tag : XO.tag(); // which Expert (version / budget / slip / style)
  PF.recordResult({ mode: s ? 'online' : bsl ? 'benchmark' : many ? 'friends' : 'computer', level: d.level, won: many ? null : g.winner === me, score: d.score, log: Object.assign(d, { slot: sl, help: challenge() || many ? null : help || null }) });
}
// local game loop: save, draw, then let computers move
function changed() {
  const st = app.st;
  if (!st) return;
  if (CL) CL.track(st);
  if (XP && hasExpert(st)) st.players.forEach((P, i) => { if (P.kind === 'cpu' && P.level === 'expert') XP.observe(st, i, { memory: xmem, key: st.gid || 'g' }); }); // card counting follows every move
  if (XO && hasExpert(st)) ownFollow(st);
  if (!app.bench) humans(st).forEach(i => ccLook(CG.seatView(st, i), i, st.gid)); // the "Card counting" aid too, even while off, so it can be switched on mid-game
  if (app.bench) store.set(BN.gameKey(app.bench.level), { deal: app.bench.deal, level: app.bench.level, build: app.bench.build, st, actions: app.rec });
  else store.set('catan.game', st);
  if (st.phase === 'over') { if (app.bench) benchDone(false); logEnd(null); }
  const hs = humans(st), act = E.actors(st).filter(i => st.players[i].kind === 'human');
  const next = act.length ? act[0] : (hs.includes(app.viewer) ? app.viewer : hs[0] ?? 0);
  if (next !== app.viewer && hs.length > 1) app.coverFor = next;
  app.viewer = next;
  render();
  scheduleBots();
}
// Normal speed: how long (ms) the table pauses after each kind of move before a computer moves again
const PACE = { roll: 1900, settle: 1200, city: 1200, road: 1000, buy: 1100, play: 1300, robber: 1500, bank: 1300, deal: 1400,
  offer: 1300, ask: 1300, nodeal: 1000, discard: 1100, end: 900, pass: 600, longest: 1500, army: 1500 };
function scheduleBots() {
  clearTimeout(app.botTimer);
  const st = app.st; if (!st || st.phase === 'over' || app.net) return;
  const bots = E.actors(st).filter(i => st.players[i].kind === 'cpu');
  if (bots.length && ntHolds()) { app.held = app.held || performance.now(); return; } // render() goes on once it is confirmed
  const held = app.held ? performance.now() - app.held : 0; app.held = 0; if (held && app.clock) app.clock.longer(held); // reading it is nobody's thinking time
  if (!bots.length) { if (app.clock) app.clock.stop(st, performance.now()); return; }
  const fast = S.speed === 'fast';
  const lastE = st.log.length ? st.log[st.log.length - 1] : null, lastRoll = lastE && lastE.k === 'roll';
  // Normal: each action stays on screen long enough to follow (Tim 2026-11-24); a roll waits for its dice + card flights
  let delay = S.speed === 'test' ? 1 : fast ? 260 + (lastRoll ? 350 : 0) // 'test' = headless soak runs only
    : Math.max(lastE ? PACE[lastE.k] || xPace(st, lastE.k) || 900 : 900, (app.fxUntil || 0) - Date.now() + 250);
  if (held) delay = Math.min(delay, 400);
  // the look-ahead thinks from now on, during the pause (one question at a time: a redraw doesn't ask again)
  const far = !app.bench && bots.some(b => XPC && XPC.aheads(st, b)); let job = null;
  if (far) {
    const now = performance.now(), ck = app.clock || (app.clock = window.CatanLookClock.make(S.speed === 'test' ? { limit: 1500 } : {})); ck.go(st, now);
    const short = ck.pause(260 + (lastRoll ? 350 : 0), now); if (fast) delay = short;
    if (!app.farJob || app.farJob.st !== st) { if (S.speed === 'normal') ck.longer(delay - short); app.farJob = { st, p: XPC.aheads(st, bots[0]) ? XPC.move(st, bots[0], xmem, undefined, undefined, ck.budget(st, bots[0], delay, now)) : null }; } job = app.farJob;
  }
  app.botTimer = setTimeout(async () => {
    if (app.st !== st || app.net) return;
    let s = st; const moves = [];
    try {
      for (const b of bots) if (E.actors(s).includes(b)) {
        let a;
        if (s.x) a = CG.game.bot({ state: s }, b, Math.random); // the expansions' computers, then the base one
        else if (s.players[b].level === 'expert') { // async: the worker thinks; Hard's move if it can't
          let r = job && job.p && s === st && b === bots[0] ? await job.p : far && XPC.aheads(s, b) ? await XPC.move(s, b, xmem, undefined, undefined, app.clock.budget(s, b, 0, performance.now())) : null;
          if (r && r.gone) r = null; if (app.st !== st || app.net) return;
          if (!r) r = XPC ? await XPC.move(s, b, xmem, app.bench ? BN.expertKnobs(app.bench.level) || undefined : undefined) : null; // a benchmark game: its own Expert version
          if (app.st !== st || app.net) return; // the game changed while it thought (undo, new game, quit): drop this move
          a = r && r.a; if (r) xPlayed.set((s.gid || 'g') + ':' + b, r.by !== 'expert' ? 'H' : r.ahead ? 'Master' : 'E ' + r.ver);
          try { E.apply(JSON.parse(JSON.stringify(s)), b, a); } catch (e) { if (r) console.warn('Expert move refused, Hard plays it', e.message, r.error || ''); a = XPC ? XPC.hard(s, b) : AI.choose(Object.assign({}, s, { players: s.players.map((P, i) => (i === b ? Object.assign({}, P, { level: 'hard' }) : P)) }), b, Math.random); }
          if (r && r.by !== 'expert') console.warn('Expert fell back to Hard:', r.error);
        } else a = AI.choose(s, b, Math.random);
        s = E.apply(JSON.parse(JSON.stringify(s)), b, a); moves.push([b, a]);
      }
    } catch (err) { console.error(err); toast('Computer error: ' + err.message); return; }
    if (app.bench) app.rec.push(...moves);
    app.st = s; changed();
  }, delay);
}

// ------------------------------------------------------------ the notice in the middle (js/notice.js)
// "Wait for me" in Settings (Tim 2026-12-31: "maybe this should be a setting you can set so that you need to confirm all
// attacks or big moments before it automatically moves by them"). Against computers the game waits for OK; the moves
// themselves stay the same. Online it is only on your own screen and nobody waits for it.
const NT = window.CatanNotice || null, WAITS = [['big', 'Big moments'], ['all', 'Everything'], ['never', 'Never']];
const waitMode = () => (S.speed === 'test' ? 'never' : WAITS.some(w => w[0] === S.wait) ? S.wait : 'big'); // 'test' = headless runs
const ntHolds = () => !!NT && !app.net && waitMode() !== 'never' && NT.open(app.viewer);
if (NT) NT.setup({ over: () => (app.tab === 'play' && app.coverFor < 0 && document.body.classList.contains('at-table') ? $('#boardWrap').getBoundingClientRect() : null), ok: () => render() });
const SMALL_NOT = ['roll', 'gain', 'end', 'ask', 'offer', 'answer', 'nodeal', 'pass', 'win']; // never worth an OK, even with Everything
function ntNote(c, e, newer, lost) { // what this entry says in the middle, or null
  const { g, seat } = c, o = { res: RES, card: k => devName(g, k), lost, acts: c.toAct };
  const big = (g.x && xAsk(c, u => (u.notice ? u.notice(c, u.T, e, newer, o) : undefined))) || NT.base(g, seat, e, newer, o); if (big) return big;
  if (waitMode() !== 'all' || seat < 0 || !(e.p >= 0) || e.p === seat || SMALL_NOT.includes(e.k)) return null;
  const s = describe(g, e, seat); return s ? { t: s, small: 1 } : null;
}
function ntOthers(c, from, mono) { // pass-the-phone: what happened to the other people here waits until they have the phone
  if (app.net || humans(app.st).length < 2) return; const was = [xMem.game, xMem.m];
  humans(app.st).filter(i => i !== c.seat).forEach(i => {
    const g = CG.seatView(app.st, i), newer = g.log.filter(e => e.n > from), lost = mono && g.stats ? g.stats[i].monoLost - mono[i] : 0;
    NT.add(i, newer.map(e => ntNote({ g, seat: i, toAct: E.actors(app.st), online: false }, e, newer, lost)).filter(q => q && !q.small));
  });
  [xMem.game, xMem.m] = was;
}
function ntDraw() {
  if (!NT) return; NT.setup({ wait: waitMode() !== 'never' });
  const c = current(); if (!c || c.g.phase === 'over') NT.clear(); else NT.show(c.seat, app.ntAt || 0);
  if (app.held && !ntHolds()) scheduleBots();
}

// ------------------------------------------------------------ effects from what changed
function fxStep(c) {
  const g = c.g, newer = g.log.filter(e => e.n > app.logN);
  const first = app.logN === 0 && g.log.length && !app.freshGame;
  const from = app.logN; app.logN = g.logN || 0; app.freshGame = false;
  if (NT) { NT.game(c.online ? 'net' + app.net.code : slot() + ((app.st || {}).gid || '')); NT.setup({ wait: waitMode() !== 'never' }); }
  // "Lost to monopoly" counts the screen last saw, per seat (the −N mark compares with them)
  const mono = app.monoSeen; app.monoSeen = g.stats ? g.stats.map(s => s.monoLost) : null;
  if (first || !newer.length) return;
  if (window.CatanSteals && app.coverFor < 0) window.CatanSteals.handMarks(g, c.seat, newer, mono ? mono[c.seat] : null).forEach(m => handMark(m.r, m.d));
  const slow = S.speed === 'normal'; // Fast (and the headless 'test' speed) keep the quick effects
  const lastRoll = newer.map(e => e.k).lastIndexOf('roll'); // after a catch-up, only the newest roll plays
  const lost = mono && g.stats && c.seat >= 0 ? g.stats[c.seat].monoLost - mono[c.seat] : 0, notes = [];
  newer.forEach((e, i) => { // what the middle says isn't said again at the top
    const q = NT ? ntNote(c, e, newer, lost) : null; if (q) notes.push(q);
    app.hush = !!q; try { effect(e, i); } finally { app.hush = false; }
  });
  if (NT) { if (notes.length) { NT.add(c.seat, notes); app.ntAt = lastRoll < 0 ? 0 : slow ? app.fxUntil - 600 : Date.now() + 700; } ntOthers(c, from, mono); }
  function effect(e, i) {
    const other = e.p !== c.seat;
    if (g.x && xAsk(c, u => (u.fx && u.fx(c, u.T, e) === true ? true : undefined))) return;
    if (e.k === 'gain') { // the cards of a roll that had to wait for a question
      app.fxUntil = Date.now() + (slow ? Math.max(0, countGains(g, e.gain, e.t) - 1) * FLY_GAP + FLY_MS : 0);
      if (slow) { if (flyGains(g, c.seat, e.gain, e.t)) FX.play('cardDeal'); } else showGains(g, c.seat, e.gain, e.t);
    } else if (e.k === 'roll') {
      if (i !== lastRoll) return;
      FX.play('diceRoll');
      const t = e.d[0] + e.d[1];
      if (!slow) {
        diceFx(e, false, robbed(g, t), g);
        if (t === 7) { setTimeout(() => FX.play('stamp'), 500); return; }
        setTimeout(() => flashNumber(t), 600);
        if (e.gain) setTimeout(() => showGains(g, c.seat, e.gain, t), 650);
        return;
      }
      const land = diceFx(e, true, robbed(g, t), g);
      app.fxUntil = Date.now() + land.ms + 700;
      land.done.then(() => {
        if (t === 7) { FX.play('stamp'); return; }
        if (robbed(g, t)) markHex(g.robber);
        flashNumber(t);
        if (e.gain) { const n = flyGains(g, c.seat, e.gain, t); if (n) FX.play('cardDeal'); }
      });
      if (t !== 7 && e.gain) app.fxUntil += Math.max(0, countGains(g, e.gain, t) - 1) * FLY_GAP + FLY_MS - 700;
    } else if (e.k === 'settle' || e.k === 'city' || e.k === 'road') {
      FX.play(e.k === 'road' ? 'slide' : 'place', { pitch: e.k === 'city' ? 0.8 : 1 });
      if (slow && other) markPiece(e);
    } else if (e.k === 'robber') {
      FX.play('stamp'); if (e.from === c.seat) toast(`${nm(g, e.p)} robbed you`);
      if (slow && other) { markHex(e.h); if (e.from >= 0) flySteal(e.from, e.p, c.seat); }
    } else if (e.k === 'buy') { FX.play('cardFlip'); if (slow && other) flashSeat(e.p); }
    else if (e.k === 'play') { FX.play('cardSlide'); if (other) toast(`${nm(g, e.p)} played ${devName(g, e.card)}${e.card === 'M' ? ': all ' + RES[e.r] : ''}`); if (slow && other) flashSeat(e.p); }
    else if (e.k === 'bank' || e.k === 'discard') { if (slow && other) flashSeat(e.p); }
    else if (e.k === 'deal') { FX.play('cardDeal'); if (slow) { flashSeat(e.p); flashSeat(e.with); } }
    else if (e.k === 'longest' && e.p >= 0) { FX.play('ding'); toast(`${nm(g, e.p)} take${e.p === c.seat ? '' : 's'} Longest Road`); }
    else if (e.k === 'army') { FX.play('ding'); toast(`${nm(g, e.p)} take${e.p === c.seat ? '' : 's'} Largest Army`); }
    else if (e.k === 'win') {
      // the winning piece glows for the whole finale and a small burst comes off the winner's seat
      // (no full-screen confetti: Tim 2026-11-25 "it doesn't cover the screen or anything")
      const mine = e.p === c.seat, piece = newer.filter(x => x.p === e.p && (x.k === 'settle' || x.k === 'city' || x.k === 'road')).pop();
      const ms = S.speed === 'fast' ? FINALE_FAST : FINALE_MS;
      if (piece) markPiece(piece, ms);
      FX.play(mine ? 'win' : 'lose', { cat: 'celebrations' });
      const at = mine ? $('#mine') : document.querySelector(`.opp[data-p="${e.p}"]`);
      if (at) setTimeout(() => FX.celebrate({ kind: 'big', at, colors: [colorOf(e.p), '#f5d76e', '#fff'] }), 350);
    } else if (e.k === 'end' && g.turn === c.seat && g.players[c.seat].kind !== 'cpu') FX.play('turn');
  }
}
// ---- Normal-speed table effects: overlay layers only (nothing in the page moves or resizes), taps pass through
const still = () => !FX.settings.animations || matchMedia('(prefers-reduced-motion: reduce)').matches; // fade only
const FLY_GAP = 130, FLY_MS = 950;
// big dice tumbling beside the board, landing on the real roll, then fading; returns when they land.
// They sit over the action panel (phone: below the board; laptop: top of the right column), never over
// the tiles (Tim 2026-11-24: "make the dice rolling slightly off the board")
// the roll hit the robber's tile and someone has a town there: they get nothing (Tim 2026-11-25: "show a little blocked sign with the roll")
const robbed = (g, t) => t !== 7 && g.robber >= 0 && (g.x ? E.hits(g, g.robber, t) && E.blocked(g, g.robber) : g.hexNum[g.robber] === t) && G.hexVerts[g.robber].some(v => g.vOwner[v] >= 0);
const BLOCK_SVG = '<svg viewBox="0 0 20 20" class="blk" aria-label="Blocked by the robber"><circle cx="10" cy="10" r="8" fill="#fff" stroke="#d33" stroke-width="3"/><path d="M4.6 15.4L15.4 4.6" stroke="#d33" stroke-width="3"/></svg>';
function diceFx(e, slow, blocked, g) {
  const spot = $('#panel') && $('#panel').firstElementChild;
  if (!spot || app.tab !== 'play') return { ms: 0, done: Promise.resolve() };
  let box = $('#diceFx');
  if (!box) { box = document.createElement('div'); box.id = 'diceFx'; box.className = 'dice-fx'; box.setAttribute('aria-hidden', 'true'); document.body.appendChild(box); }
  const gen = (box.gen || 0) + 1; box.gen = gen;
  (box.getAnimations ? box.getAnimations() : []).forEach(a => a.cancel());
  const dx = xDice(g, e.d), t = e.d[0] + e.d[1], tumble = slow ? 850 : 450, hold = slow ? 750 : 350, fadeIn = slow ? 150 : 100, fadeOut = slow ? 300 : 200;
  const pr = $('#panel').getBoundingClientRect(), sr = spot.getBoundingClientRect();
  // laptop: a taller box (it may reach over the top of the dots table for the moment the dice show)
  const top = Math.max(pr.top, sr.top), hgt = Math.max(innerWidth >= 900 ? 150 : 72, Math.min(sr.bottom, pr.bottom) - top);
  // room for a die tumbling corner-up (about 1.4x its size) inside the box
  box.style.cssText = `left:${sr.left}px;top:${top}px;width:${sr.width}px;height:${hgt}px;--die-size:${Math.round(Math.max(36, Math.min(84, (hgt - 16) / 1.5)))}px`;
  box.innerHTML = `<div class="dfx-in" style="--pc:${colorOf(e.p)}"><div class="dfx-dice"><div class="tbl-die${dx.cls[0]}"></div><div class="tbl-die${dx.cls[1]}"></div>${dx.html}</div><b class="dfx-sum${t === 7 ? ' seven' : ''}">${t}${blocked ? BLOCK_SVG : ''}</b></div>`;
  box.hidden = false;
  const dice = box.querySelectorAll('.tbl-die'), sum = box.querySelector('.dfx-sum');
  TABLE.die(dice[0], 1 + Math.floor(Math.random() * 6)); TABLE.die(dice[1], 1 + Math.floor(Math.random() * 6));
  const anim = (el, f, o) => { try { return el.animate(f, Object.assign({ fill: 'forwards' }, o)); } catch (x) { return null; } };
  anim(box, [{ opacity: 0 }, { opacity: 1 }], { duration: fadeIn });
  const ms = fadeIn + tumble; // reduced motion: same timing, the dice just show their faces (no tumble)
  const done = new Promise(res => {
    if (still()) { TABLE.die(dice[0], e.d[0]); TABLE.die(dice[1], e.d[1]); setTimeout(res, ms); return; }
    setTimeout(() => Promise.all([TABLE.roll(dice[0], e.d[0], { duration: tumble }), TABLE.roll(dice[1], e.d[1], { duration: tumble })]).then(res), fadeIn);
  }).then(() => {
    if (box.gen !== gen) return;
    sum.classList.add('on');
    setTimeout(() => {
      if (box.gen !== gen) return;
      const a = anim(box, [{ opacity: 1 }, { opacity: 0 }], { duration: fadeOut });
      const hide = () => { if (box.gen === gen) { box.hidden = true; box.innerHTML = ''; } };
      if (a) a.onfinish = hide; else hide();
    }, hold);
  });
  return { ms, done };
}
// one card per resource card paid (cities 2), capped by what the bank really gave
function gainCards(g, gain, num) {
  const left = gain.map(a => (a ? a.slice() : zero())), out = [];
  if (g.x) { // asked of the rules: which tiles pay, and what each building gets there
    g.hexRes.forEach((_, h) => { if (E.hits(g, h, num) && !E.blocked(g, h)) G.hexVerts[h].forEach(v => {
      const o = g.vOwner[v]; if (o < 0 || !left[o]) return;
      E.yields(g, h, v).forEach((n, r) => { for (let k = Math.min(n, left[o][r]); k > 0; k--) { left[o][r]--; out.push({ h, r, o }); } });
    }); });
    return out;
  }
  g.hexNum.forEach((n, h) => {
    if (n !== num || h === g.robber) return;
    const r = g.hexRes[h];
    G.hexVerts[h].forEach(v => {
      const o = g.vOwner[v]; if (o < 0 || !left[o]) return;
      const k = Math.min(g.vLevel[v] === 2 ? 2 : 1, left[o][r]); left[o][r] -= k;
      for (let j = 0; j < k; j++) out.push({ h, r, o });
    });
  });
  return out;
}
const countGains = (g, gain, num) => gainCards(g, gain, num).length;
// each card pops out of its tile, then flies to the player's seat (your own cards: to that card in your hand)
function flyGains(g, me, gain, num) {
  const cards = gainCards(g, gain, num), fade = still();
  cards.forEach(({ h, r, o }, i) => {
    const [sx, sy] = svgToScreen(G.HEXES[h].x * U, G.HEXES[h].y * U);
    const to = o === me ? document.querySelector(`#mine .rc[data-r="${r}"]`) : document.querySelector(`.opp[data-p="${o}"]`);
    const el = document.createElement('div'); el.className = 'res-fly'; el.dataset.r = r; el.style.cssText = `--rc:${RES_COL[r]};left:${sx - 14}px;top:${sy - 18}px;opacity:0`;
    el.innerHTML = resIcon(r);
    document.body.appendChild(el);
    let frames;
    if (fade || !to) frames = [{ opacity: 0 }, { opacity: 1, offset: 0.2 }, { opacity: 1, offset: 0.75 }, { opacity: 0 }];
    else {
      const b = to.getBoundingClientRect(), dx = b.left + b.width / 2 - sx, dy = b.top + b.height / 2 - sy;
      frames = [{ transform: 'translate(0,0) scale(.4)', opacity: 0 }, { transform: 'translate(0,-6px) scale(1.15)', opacity: 1, offset: 0.18 },
        { transform: 'translate(0,-6px) scale(1.15)', opacity: 1, offset: 0.32 }, { transform: `translate(${dx}px,${dy}px) scale(.8)`, opacity: 0.9 }];
    }
    let a = null;
    try { a = el.animate(frames, { duration: FLY_MS, delay: i * FLY_GAP, easing: 'cubic-bezier(.45,.05,.35,1)', fill: 'both' }); } catch (x) { /* no animations */ }
    if (a) a.onfinish = a.oncancel = () => el.remove(); else setTimeout(() => el.remove(), 10);
  });
  return cards.length;
}
// a ring on another player's new road / town / city, and on the robber's new tile
function fxLayer() {
  let l = $('#fxg');
  if (!l) { $('#board').insertAdjacentHTML('beforeend', '<g id="fxg" style="pointer-events:none"></g>'); l = $('#fxg'); }
  return l;
}
function addMark(svg, ms) {
  const l = fxLayer(), id = 'm' + Math.random().toString(36).slice(2);
  l.insertAdjacentHTML('beforeend', `<g class="fx-mark${ms ? ' long' : ''}" id="${id}">${svg}</g>`);
  setTimeout(() => { const m = document.getElementById(id); if (m) m.remove(); }, ms || 1300);
}
function markPiece(e, ms) {
  const col = colorOf(e.p);
  if (e.k === 'road') {
    const [a, b] = G.E[e.e].v, [ax, ay] = pt(a), [bx, by] = pt(b);
    addMark(`<line x1="${ax}" y1="${ay}" x2="${bx}" y2="${by}" class="mk-glow"/><line x1="${ax}" y1="${ay}" x2="${bx}" y2="${by}" class="mk-line" style="stroke:${col}"/>`, ms);
  } else {
    const [x, y] = pt(e.v);
    addMark(`<circle cx="${x}" cy="${y}" r="${0.62 * U}" class="mk-glow"/><circle cx="${x}" cy="${y}" r="${0.62 * U}" class="mk-ring" style="stroke:${col}"/>`, ms);
  }
}
function markHex(h) {
  const P = hexPts(h).map(q => q.join(',')).join(' ');
  addMark(`<polygon points="${P}" class="mk-glow"/><polygon points="${P}" class="mk-ring" style="stroke:#1b1410"/>`);
}
function flashSeat(p) { const el = document.querySelector(`.opp[data-p="${p}"]`); if (el) FX.flash(el, colorOf(p)); }
// robber steal: a face-down card goes from the victim to the thief
function flySteal(from, to, me) {
  const src = from === me ? $('#mine') : document.querySelector(`.opp[data-p="${from}"]`);
  const dst = to === me ? $('#mine') : document.querySelector(`.opp[data-p="${to}"]`);
  if (!src || !dst) return;
  const a = src.getBoundingClientRect(), b = dst.getBoundingClientRect();
  const el = document.createElement('div'); el.className = 'res-fly back'; el.style.cssText = `left:${a.left + a.width / 2 - 14}px;top:${a.top + a.height / 2 - 18}px;opacity:0`;
  document.body.appendChild(el);
  const dx = b.left + b.width / 2 - (a.left + a.width / 2), dy = b.top + b.height / 2 - (a.top + a.height / 2);
  const frames = still() ? [{ opacity: 0 }, { opacity: 1, offset: 0.3 }, { opacity: 0 }]
    : [{ transform: 'translate(0,0)', opacity: 0 }, { transform: 'translate(0,0)', opacity: 1, offset: 0.2 }, { transform: `translate(${dx}px,${dy}px)`, opacity: 0.9 }];
  let an = null;
  try { an = el.animate(frames, { duration: 900, delay: 350, easing: 'cubic-bezier(.45,.05,.35,1)', fill: 'both' }); } catch (x) { /* no animations */ }
  if (an) an.onfinish = an.oncancel = () => el.remove(); else el.remove();
}
// "−1" (or "−N" after a Monopoly) floating over the card of yours that was taken, "+1" over one you took; an
// overlay on the page (the hand never moves or resizes), gone after ~2.5 s (Tim 2026-12-17)
function handMark(r, d) {
  const m = $('#mine'), card = m && !m.hidden ? m.querySelector(`.rc[data-r="${r}"]`) : null;
  if (!card || !d) return;
  const b = card.getBoundingClientRect();
  const el = document.createElement('div'); el.className = 'hand-mark' + (d > 0 ? ' plus' : '');
  el.dataset.r = r; el.textContent = (d > 0 ? '+' : '−') + Math.abs(d);
  el.style.cssText = `left:${b.left + b.width / 2}px;top:${b.top + b.height * 0.42}px`;
  document.body.appendChild(el);
  const up = still() ? 0 : 1;
  // starts fully shown (a pop, not a fade-in), so it reads at once even on a busy, slow frame
  const frames = [{ opacity: 1, transform: `translate(-50%,-50%) scale(${up ? 1.35 : 1})` }, { opacity: 1, transform: 'translate(-50%,-50%) scale(1)', offset: 0.08 },
    { opacity: 1, transform: `translate(-50%,${up ? -80 : -50}%)`, offset: 0.8 }, { opacity: 0, transform: `translate(-50%,${up ? -110 : -50}%)` }];
  let an = null;
  try { an = el.animate(frames, { duration: 2500, easing: 'ease-out', fill: 'both' }); } catch (x) { /* no animations */ }
  if (an) an.onfinish = an.oncancel = () => el.remove();
  setTimeout(() => el.remove(), 2700); // also when the animation never ran (a stalled or background tab)
}
const nm = (g, p) => (p === current()?.seat && !current()?.online && humans(app.st || g).length === 1 ? 'You' : g.players[p].name);
function flashNumber(n) {
  document.querySelectorAll('#static .tok').forEach(t => { if (+t.querySelector('.tokn').textContent === n) { t.classList.remove('hit-num'); void t.getBBox(); t.classList.add('hit-num'); } });
}
function svgToScreen(x, y) {
  const r = $('#board').getBoundingClientRect(), vb = view.vb;
  return [r.left + (x - vb.x) / vb.w * r.width, r.top + (y - vb.y) / vb.h * r.height];
}
function showGains(g, me, gain, num) {
  if (!FX.settings.animations) return;
  if (g.x) { if (flyGains(g, me, gain, num)) FX.play('cardDeal'); return; }
  g.hexNum.forEach((n, h) => {
    if (n !== num || h === g.robber) return;
    const [sx, sy] = svgToScreen(G.HEXES[h].x * U, G.HEXES[h].y * U);
    G.hexVerts[h].forEach(v => {
      const o = g.vOwner[v]; if (o < 0 || !gain[o][g.hexRes[h]]) return;
      const r = g.hexRes[h];
      const chip = document.createElement('div'); chip.className = 'fly-card'; chip.style.background = RES_COL[r]; chip.style.left = sx - 9 + 'px'; chip.style.top = sy - 12 + 'px';
      document.body.appendChild(chip);
      const to = o === me ? document.querySelector(`.rc[data-r="${r}"]`) : document.querySelector(`.opp[data-p="${o}"]`);
      (to ? FX.flyTo(chip, to, { clone: false, duration: 520 }) : Promise.resolve()).then(() => chip.remove());
    });
  });
  if (gain[me] && E.sum(gain[me])) FX.play('cardDeal');
}

// ------------------------------------------------------------ small art
const resIcon = r => `<svg viewBox="0 0 20 20" class="ri" aria-hidden="true">${RES_ICON[r]}</svg>`;
const RES_ICON = ART.RES_ICON.slice();
const costHTML = cost => cost.map((n, r) => Array(n).fill(`<i class="cdot" style="background:${RES_COL[r]}"></i>`).join('')).join('');
const vpOf = (g, p, mine) => E.publicVP(g, p) + (mine || g.phase === 'over' ? g.players[p].vpCards || 0 : 0);

// ------------------------------------------------------------ "Card counting" (js/card-count.js, Tim 2026-12-30): each
// opponent's confirmed cards by kind and how many are a mystery, from what this seat has seen. Saved, so a reload goes on.
const CC = window.CatanCount || null, ccT = new Map();
let ccSaved = null;
function ccLook(g, seat, id) { // the report for this seat now, or null
  if (!CC || !g || g.x || !(seat >= 0)) return null;
  const k = CC.keyOf(g, seat, id); ccSaved = ccSaved || store.get('catan.count', []);
  if (!ccT.has(k)) { const o = ccSaved.find(q => q.k === k); ccT.set(k, CC.load(o && o.s)); }
  const T = ccT.get(k), was = T.key, rep = CC.observe(T, g, seat);
  if (T.key !== was) { ccSaved = [{ k, s: CC.save(T) }].concat(ccSaved.filter(q => q.k !== k)).slice(0, 8); store.set('catan.count', ccSaved); }
  return rep;
}
function ccReport(c) {
  if (!CC || !opt('count') || app.coverFor >= 0) return null; // "Pass to ...": the next player's counts wait for them
  if (!c.review) return app.net ? ccLook(c.g, c.seat, app.net.code) : ccLook(CG.seatView(app.st, c.seat), c.seat, app.st.gid);
  const rv = app.rv; // a replay: counted turn by turn from its start
  if (!rv.cc) { const T = CC.create(); rv.cc = rv.steps.map(s => CC.observe(T, RV ? RV.view(CG, s, 0) : CG.seatView(s.st, 0), 0)); }
  return rv.cc[rv.i];
}
// up to 25 little icons on every redraw: as pictures (one per kind, drawn once) they cost far less than as inline drawings
let ccPics = null;
function ccIcon(r) {
  if (!ccPics) { const st = ccPics = document.createElement('style'); st.textContent = [0, 1, 2, 3, 4].map(k => `.cc-i${k} { background-image: url("data:image/svg+xml,${encodeURIComponent(`<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 20 20">${LOOK.DRAWN[k]}</svg>`)}"); }`).join('\n'); document.head.append(st); }
  return `<i class="cc-i cc-i${r}"></i>`;
}
function ccRow(g, i, R) { // always the same six places, so nothing moves as cards come and go
  const at = (n, html, cls, lb) => `<span class="cc-c${cls}${n ? '' : ' zero'}" aria-label="${lb}">${html}<b>${R ? n : '–'}</b></span>`;
  return `<button class="cc" data-cc="${i}" ${R ? '' : 'disabled'} title="Card counting: confirmed cards, and ? cards you can't be sure of. Tap for more">${RES.map((r, k) => at(R ? R.known[k] : 0, ccIcon(k), '', `${RES_NAME[k]} ${R ? R.known[k] : ''}`)).join('')}${at(R ? R.mystery : 0, '<i class="cc-q">?</i>', ' my', `Mystery ${R ? R.mystery : ''}`)}</button>`;
}
const ccPct = p => (p < 0.01 ? '<1%' : p > 0.99 ? '>99%' : pct(p));
function ccSheetHTML(c, i) {
  const rep = ccReport(c), R = rep && rep.players[i], P = c.g.players[i]; if (!R) return '';
  const dev = typeof P.dev === 'number' ? P.dev : P.dev.length, one = R.mystery === 1;
  return `<div class="cap">Confirmed</div>
    <div class="cc-l">${R.known.map((n, r) => `<span class="cc-c${n ? '' : ' zero'}" aria-label="${RES_NAME[r]} ${n}">${resIcon(r)}<b>${n}</b></span>`).join('')}</div>
    <div class="cap cc-h">Mystery: ${R.mystery}</div>
    ${R.mystery ? `<div class="small muted">${one ? 'What it can be' : `What they can be, with the chance of at least one`}${rep.about ? ' (rough)' : ''}:</div>
    <table class="cc-t">${R.kinds.map(k => `<tr><td>${resIcon(k.r)}</td><td>${RES_NAME[k.r]}</td><td class="num">${ccPct(k.p)}</td></tr>`).join('')}</table>` : '<div class="small muted">Every card is known.</div>'}
    <div class="cap cc-h">Development cards: ${dev} hidden</div>
    <div class="small muted">Not seen yet, in the pile and in other players' hands:</div>
    <table class="cc-t">${['K', 'V', 'R', 'P', 'M'].map(k => `<tr><td></td><td>${devName(c.g, k)}</td><td class="num">${rep.dev[k]}</td></tr>`).join('')}</table>`;
}
function ccSheet(i) {
  const c = app.tab === 'review' ? rvCurrent() : current(), h = c && ccSheetHTML(c, i); if (!h) return;
  openSheet(`<div class="sheet-h"><i class="pc" style="background:${colorOf(i)}"></i><span class="h">${esc(c.g.players[i].name)}</span><button class="btn sm ghost" data-close>Close</button></div><div id="ccLive" data-p="${i}">${h}</div>`);
}

// ------------------------------------------------------------ seats + hand
const verChip = (g, i) => { const rv = app.tab === 'review' && app.rv, k = app.st && !rv ? (app.st.gid || 'g') + ':' + i : ''; return (k && xPlayed.get(k)) || (!rv && g.players[i].ahead ? 'Master' : '') || 'E ' + xVer(g, rv ? BN.version(rv.lv) : app.bench ? BN.version(app.bench.level) : null); };
function seatsHTML(c) {
  const { g, seat } = c;
  const off = g.x ? xList(g, 'seatOff') : [], cols = off.length ? ` style="grid-template-columns:repeat(${5 - ['dev', 'knights', 'road'].filter(k => off.includes(k)).length},minmax(0,1fr))"` : '';
  const cell = (k, html) => (off.includes(k) ? '' : html);
  const cc = CC && opt('count'), ccR = cc ? ccReport(c) : null;
  document.body.classList.toggle('cc-on', !!cc); // phone: the board gives up the row's height, so the panel under it still fits
  return g.players.map((P, i) => {
    if (i === seat || P.kind === 'none') return '';
    const on = c.toAct.includes(i), lr = g.longest.p === i, la = g.army.p === i;
    const away = app.net && app.net.seats && app.net.seats[i] && app.net.seats[i].kind === 'human' && !app.net.seats[i].online;
    // phone: one compact card per player in the top row; laptop: the same card, bigger, in a column
    // beside the board with small labels under each number (CSS shows the labels only there)
    const won = g.phase === 'over' && g.winner === i && document.body.classList.contains('finale');
    return `<div class="opp${on ? ' on' : ''}${won ? ' won' : ''}" data-p="${i}" style="--pc:${colorOf(i)}">
      <div class="opp-n"><i class="pc"></i><span class="nm">${esc(P.name)}</span>${P.kind === 'cpu' ? `<span class="lv">${P.level === 'expert' && !app.net ? verChip(g, i) : P.level[0].toUpperCase()}</span>` : ''}${away ? '<span class="lv">away</span>' : ''}${g.phase !== 'over' && !c.review && g.rules.trade !== 'none' ? `<button class="blk${isBlocked(seat, i) ? ' on' : ''}" data-block="${i}" aria-pressed="${isBlocked(seat, i)}" aria-label="${isBlocked(seat, i) ? 'Unblock' : 'Block'} trade offers from ${esc(P.name)}" title="${isBlocked(seat, i) ? 'Trades from this player are declined. Tap to unblock' : 'Block trade offers from this player'}">⊘</button>` : ''}</div>
      <div class="opp-s"${cols}><span class="st pts" title="Points"><b class="vp">${vpOf(g, i, false)}</b><small>points</small></span><span title="Cards" class="st ct"><span class="sv"><i class="ic-card"></i><b>${P.res}</b></span><small>cards</small></span>${cell('dev', `<span title="Development cards" class="st ct"><span class="sv"><i class="ic-dev"></i><b>${P.dev}</b></span><small>dev</small></span>`)}${cell('knights', `<span title="Knights played" class="st ct kn${P.knights ? '' : ' none'}"><span class="sv">⚔<b>${P.knights}</b></span><small>knights</small></span>`)}${cell('road', `<span title="Longest consecutive road" class="st ct rd"><span class="sv"><i class="ic-road"></i><b>${(g.roadLen || [])[i] || 0}</b></span><small>road</small></span>`)}${lr ? '<span class="aw" title="Longest Road"><span class="ab">LR</span><span class="af">Longest road</span></span>' : ''}${la ? '<span class="aw" title="Largest Army"><span class="ab">LA</span><span class="af">Largest army</span></span>' : ''}</div>${g.x ? xHtml(c, u => u.seat && u.seat(c, u.T, i)) : ''}${cc ? ccRow(g, i, ccR && ccR.players[i]) : ''}
    </div>`;
  }).join('');
}
function mineHTML(c) {
  const { g, seat } = c, P = g.players[seat];
  if (!P || typeof P.res === 'number') return '';
  const devs = {}; P.dev.forEach(k => { devs[k] = (devs[k] || 0) + 1; });
  const fresh = {}; (P.fresh || []).forEach(k => { fresh[k] = (fresh[k] || 0) + 1; });
  const myTurn = g.turn === seat && (g.phase === 'main' || (g.phase === 'roll')) && c.toAct.includes(seat);
  const devBtns = Object.keys(devs).sort((a, b) => 'KRPMV'.indexOf(a) - 'KRPMV'.indexOf(b)).map(k => {
    const can = k !== 'V' && myTurn && !g.devUsed && devs[k] - (fresh[k] || 0) > 0 && (!g.x || xCardOk(g, seat, k));
    return `<button class="devc${k === 'V' ? ' vp' : ''}" data-dev="${k}" ${can ? '' : 'disabled'} aria-label="${devName(g, k)}"><span>${devName(g, k)}</span>${devs[k] > 1 ? `<b>×${devs[k]}</b>` : ''}${k !== 'V' && devs[k] - (fresh[k] || 0) <= 0 ? '<small>next turn</small>' : ''}</button>`;
  }).join('');
  // while giving cards back, the hand itself is the picker: tap a card to give one of it
  const dis = g.phase === 'discard' && g.discard && g.discard[seat] && c.toAct.includes(seat) && app.coverFor < 0;
  const full = dis && E.sum(app.discard) >= g.discard[seat];
  // Easy trade (Settings, Tim 2026-12-03): a small trade button and a 4:1 button left of the cards. Tap one,
  // tap your cards to give, "for", tap the cards you want, then "offer" (players) or "trade" (bank).
  const etOn = !!S.easyTrade;
  const etLive = etOn && g.phase === 'main' && g.turn === seat && c.toAct.includes(seat) && app.coverFor < 0;
  if (!etLive) app.et = null;
  const et = app.et, offersLeft = E.offersLeft(g), noTrades = g.rules.trade === 'none';
  const card = (n, r) => {
    if (r > 4 && !n && !(dis || app.wantPick || et)) return ''; // an expansion's kinds show once you hold one
    const k = dis ? app.discard[r] : 0, left = n - k, at = `data-r="${r}" style="--rc:${RES_COL[r]}"`;
    const wt = wantsOf(seat, g)[r], wAuto = !pickedWants(seat)[r]; // auto-only stars are hollow
    const star = wt ? `<i class="wt-star${wAuto ? ' auto' : ''}" title="${wAuto ? 'Auto-preference wants this' : 'You want this'}">${wAuto ? '☆' : '★'}</i>` : '';
    if (app.wantPick && !et && !dis) return `<button class="rc pick wt${!wAuto ? ' wt-on' : ''}${n ? '' : ' zero'}" ${at} data-wantr="${r}" aria-pressed="${!wAuto}" aria-label="Want ${RES[r]}">${resIcon(r)}<b>${n}</b>${star}</button>`;
    if (et) {
      const giving = et.step === 'give', gv = et.give[r], gt = et.get[r];
      const rate = et.kind === 'b' ? E.rate(g, seat, r) : 1;
      const ok = giving ? (et.kind === 'b' ? n >= rate : gv < n) : (!et.give[r] && (et.kind === 'p' || g.bank[r] > 0));
      return `<button class="rc pick et${n ? '' : ' zero'}${gv ? ' et-g' : ''}${gt ? ' et-w' : ''}" ${at} data-et="${r}" ${ok ? '' : 'disabled'} aria-label="${giving ? 'Give' : 'Want'} ${RES[r]}">${resIcon(r)}<b>${n}</b>${gv ? `<em>−${gv}</em>` : ''}${gt ? `<em class="plus">+${gt}</em>` : ''}${giving && et.kind === 'b' && n >= rate && !gv ? `<i class="et-rate">${rate}:1</i>` : ''}</button>`;
    }
    if (!dis) return `<div class="rc${n ? '' : ' zero'}" ${at} aria-label="${RES_NAME[r]} ${n}${wt ? ', wanted' : ''}">${resIcon(r)}<b>${n}</b>${star}</div>`;
    return `<button class="rc pick${left ? '' : ' zero'}" ${at} data-pick="${r}" ${!left || full ? 'disabled' : ''} aria-label="Give back 1 ${RES[r]} (${left} left)">${resIcon(r)}<b>${left}</b>${k ? `<em>−${k}</em>` : ''}</button>`;
  };
  // cards in hand, always on show so you know when a 7 would cost you half (Tim 2026-12-03); red over 7
  const held = E.sum(P.res) - (dis ? E.sum(app.discard) : 0);
  let etCol = '';
  if (etOn) {
    const stepBtn = (kind, idle, idleLabel) => {
      if (!et || et.kind !== kind) return `<button class="et-btn${kind === 'p' ? ' et-p' : ''}" data-etgo="${kind}" ${etLive && !et && (kind === 'b' || offersLeft) ? '' : 'disabled'} aria-label="${idleLabel}" title="${idleLabel}">${idle}${kind === 'p' && offersLeft < 9 ? `<sup class="et-n" aria-label="${offersLeft} offers left">${offersLeft}</sup>` : ''}</button>`;
      const label = et.step === 'give' ? 'for' : kind === 'p' ? (E.sum(et.give) ? 'offer' : 'ask') : 'trade';
      const ready = et.step === 'give' ? E.sum(et.give) > 0 || (kind === 'p' && E.asking(g)) : E.sum(et.get) > 0;
      return `<button class="et-btn on" data-etnext ${ready ? '' : 'disabled'}>${label}</button>`;
    };
    // while one is in use, the other turns into a cancel ✕
    etCol = `<div class="et-col">${et && et.kind === 'b' ? '<button class="et-btn et-x" data-etx aria-label="Cancel trade">✕</button>' : noTrades ? '<span class="et-btn" style="visibility:hidden"></span>' : stepBtn('p', '⇄', 'Trade with players')}${et && et.kind === 'p' ? '<button class="et-btn et-x" data-etx aria-label="Cancel trade">✕</button>' : stepBtn('b', '4:1', 'Trade with the bank')}</div>`;
  }
  // "want" button: tap, tap the kinds you want (★), "done"; offers giving none of them are declined for you
  if (et || dis || noTrades) app.wantPick = false;
  const wOn = wantsOn(seat, g);
  // ★ want on top, "auto" (the Auto-preference setting, Tim 2026-12-03) under it; the cards show ★ / ☆
  const picked = pickedWants(seat).some(Boolean);
  const wantBtn = `<div class="want-col"><button class="want-btn${app.wantPick ? ' picking' : picked ? ' on' : ''}" data-want ${et || dis ? 'disabled' : ''} aria-pressed="${!!app.wantPick}" title="${app.wantPick ? 'Done' : 'Only show trades that give you these'}">${app.wantPick ? 'done' : '<span>★</span>'}</button><button class="want-btn auto-btn${S.autoWant ? ' on' : ''}" data-autowant aria-pressed="${!!S.autoWant}" title="Auto-preference: only offers giving what you lack or need to build">auto</button></div>`;
  // laptop: the trade buttons move to the row under the cards (with the dev cards) so the cards keep their size
  // (Tim 2026-12-03: "it's condensed the resources so you can hardly see them"); phone: left of the cards
  const tools = (noTrades ? '' : wantBtn) + etCol, xm = g.x ? xHtml(c, u => u.mine && u.mine(c, u.T)) : '';
  if (wideTable()) return `<div class="hand">${P.res.map(card).join('')}
    <div class="mycards${held > E.handLimit(g, seat) ? ' over' : ''}" title="Cards in your hand"><b>${held}</b><span>cards</span></div>
    <div class="myvp" style="--pc:${colorOf(seat)}" title="Your points"><b>${vpOf(g, seat, true)}</b><span>${g.rules.vp !== 10 ? 'of ' + g.rules.vp : 'pts'}</span><span class="mykn myrd">${P.knights ? `<span title="Knights played">⚔${P.knights}</span> ` : ''}${g.x && xList(g, 'seatOff').includes('road') ? '' : `<span title="Your longest consecutive road"><i class="ic-road"></i>${(g.roadLen || [])[seat] || 0}</span>`}</span></div>
  </div>
  <div class="row2"><div class="tools">${tools}</div>${devBtns ? `<div class="devs">${devBtns}</div>` : ''}</div>${xm}`;
  return `<div class="hand">
    ${tools}${P.res.map(card).join('')}
    <div class="mycards${held > E.handLimit(g, seat) ? ' over' : ''}" title="Cards in your hand"><b>${held}</b><span>cards</span></div>
    <div class="myvp" style="--pc:${colorOf(seat)}" title="Your points"><b>${vpOf(g, seat, true)}</b><span>${g.rules.vp !== 10 ? 'of ' + g.rules.vp : 'pts'}</span><span class="mykn myrd">${P.knights ? `<span title="Knights played">⚔${P.knights}</span> ` : ''}${g.x && xList(g, 'seatOff').includes('road') ? '' : `<span title="Your longest consecutive road"><i class="ic-road"></i>${(g.roadLen || [])[seat] || 0}</span>`}</span></div>
  </div>
  ${devBtns ? `<div class="devs">${devBtns}</div>` : ''}${xm}`;
}

// ------------------------------------------------------------ the action panel
function diceHTML(g) {
  const d = g.dice || [g.lastDice ? g.lastDice[0] : 1, 1];
  const dx = xDice(g, d);
  return `<div id="dice" class="dice${g.dice ? '' : ' idle'}"><div class="tbl-die${dx.cls[0]}" data-v="${d[0]}"></div><div class="tbl-die${dx.cls[1]}" data-v="${d[1]}"></div>${dx.html}${g.dice && robbed(g, d[0] + d[1]) ? BLOCK_SVG : ''}</div>`;
}
function lastLine(c) {
  const { g } = c;
  for (let i = g.log.length - 1; i >= 0; i--) { const s = describe(g, g.log[i], c.seat); if (s) return s; }
  return '';
}
// a road that cost no cards says why: the card played last, or what was paid instead
function freeBy(g, e) {
  const q = g.log.filter(x => x.n < e.n && x.p === e.p && ['play', 'ck.play', 'tb.fish', 'roll', 'end'].includes(x.k)).pop();
  return !q ? ' (free)' : q.k === 'tb.fish' ? ' (paid with fish)' : q.card ? ` (free: ${devName(g, q.card)})` : ' (free)';
}
function describe(g, e, me) {
  const who = e.p === me ? 'You' : (g.players[e.p] || {}).name;
  if (g.x) { const s = xAsk({ g, seat: me, toAct: [], online: false }, u => (u.describe ? u.describe(g, e, me, who) : undefined)); if (s != null) return s; }
  switch (e.k) {
    case 'gain': { const m = e.gain && e.gain[me] ? e.gain[me].map((n, r) => (n ? n + ' ' + RES[r] : '')).filter(Boolean).join(', ') : ''; return m ? 'You got ' + m : ''; }
    case 'roll': { const t = e.d[0] + e.d[1]; const mine = e.gain && e.gain[me] ? e.gain[me].map((n, r) => (n ? n + ' ' + RES[r] : '')).filter(Boolean).join(', ') : '';
      return `${who} rolled ${t}${t === 7 ? ': robber!' : ''}${mine ? ` · you got ${mine}` : ''}`; }
    case 'settle': return `${who} built a town`;
    case 'city': return `${who} built a city`;
    case 'road': return e.setup ? '' : `${who} built a road${e.free ? freeBy(g, e) : ''}`;
    case 'buy': return `${who} bought a card`;
    case 'play': return `${who} played ${devName(g, e.card)}`;
    case 'robber': return `${who} moved the robber${e.from >= 0 ? ' and robbed ' + (e.from === me ? 'you' : g.players[e.from].name) + (e.r >= 0 ? ` (1 ${RES[e.r]})` : '') : ''}`;
    case 'bank': return `${who} traded ${e.c} ${RES[e.give]} for 1 ${RES[e.get]}`;
    case 'deal': return `${who} traded with ${e.with === me ? 'you' : g.players[e.with].name}`;
    case 'ask': return `${who} asked for ${e.get.map((n, r) => (n ? n + ' ' + RES[r] : '')).filter(Boolean).join(', ')}`;
    case 'answer': return `${who} would take ${e.get.map((n, r) => (n ? n + ' ' + RES[r] : '')).filter(Boolean).join(', ')}`;
    case 'nodeal': if (e.ask) return who === 'You' ? 'You asked, no deal' : `${who} asked, no deal`; return who === 'You' ? 'Nobody took your offer' : `Nobody took ${who}'s offer`;
    case 'discard': return `${who} gave back ${e.c} card${e.c === 1 ? '' : 's'}`;
    case 'win': return `${who} won${e.timeout ? ' on points' : ''}!`;
    default: return '';
  }
}
function stepper(kind, r, v, max) {
  return `<div class="stp" style="--rc:${RES_COL[r]}">${resIcon(r)}<button data-st="${kind}" data-r="${r}" data-d="-1" ${v <= 0 ? 'disabled' : ''} aria-label="Less ${RES[r]}">−</button><output>${v}</output><button data-st="${kind}" data-r="${r}" data-d="1" ${v >= max ? 'disabled' : ''} aria-label="More ${RES[r]}">+</button></div>`;
}
// Trade offer as a picture (Tim 2026-12-03): You + what you give on the left, the other player (points)
// + what they give on the right, arrows between. On Accept the two piles swap sides (tradeSwap).
function offerText(g, o, me) {
  const mine = o.from === me, other = mine ? -1 : o.from;
  const youGive = mine ? o.give : o.get, youGet = mine ? o.get : o.give;
  const chips = h => (o.ask && h === o.give && !E.sum(h) ? '<span class="tv-c" style="--rc:var(--line)" aria-label="to be named"><b>&nbsp;?&nbsp;</b></span>' : '') + h.map((n, r) => (n ? `<span class="tv-c" style="--rc:${RES_COL[r]}" aria-label="${n} ${RES_NAME[r]}">${resIcon(r)}<b>${n}</b></span>` : '')).join('');
  const xc = x => xGoods(g).map(q => (x && x[q.id] ? `<span class="tv-c" style="--rc:#c9a227" aria-label="${x[q.id]} ${esc(q.name)}">${q.icon}<b>${x[q.id]}</b></span>` : '')).join('');
  const who = other < 0 ? '<span class="tv-nm">Anyone</span>'
    : `<i class="pc" style="background:${colorOf(other)}"></i><span class="tv-nm">${esc(g.players[other].name)}</span><span class="tv-pts">(${E.publicVP(g, other)})</span>`;
  return `<div class="tv" role="group" aria-label="Trade: you give, you get">
    <div class="tv-side"><div class="tv-who"><i class="pc" style="background:${colorOf(me)}"></i><span class="tv-nm">You</span></div><div class="tv-res tv-give">${chips(youGive)}${xc(mine ? o.gx : o.wx)}</div></div>
    <div class="tv-arr" aria-hidden="true"><span>→</span><span>←</span></div>
    <div class="tv-side tv-r"><div class="tv-who">${who}</div><div class="tv-res tv-get">${chips(youGet)}${xc(mine ? o.wx : o.gx)}</div></div></div>`;
}
// Accept: the piles slide across and swap places, then the answer is sent
function tradeSwap(btn, done) {
  const box = btn.closest('.phase'), give = box && box.querySelector('.tv-give'), get = box && box.querySelector('.tv-get');
  if (!give || !get || S.speed === 'test' || matchMedia('(prefers-reduced-motion: reduce)').matches) return done();
  box.querySelectorAll('[data-ans]').forEach(b => { b.disabled = true; });
  const a = give.getBoundingClientRect(), b = get.getBoundingClientRect();
  const dx = (b.left + b.width / 2) - (a.left + a.width / 2), dy = (b.top + b.height / 2) - (a.top + a.height / 2);
  const fly = (el, x, y) => el.animate([{ transform: 'translate(0,0)' }, { transform: `translate(${x}px, ${y}px)` }], { duration: 650, easing: 'cubic-bezier(.5,0,.3,1)', fill: 'forwards' });
  fly(give, dx, dy); fly(get, -dx, -dy); box.querySelector('.tv').classList.add('tv-done');
  setTimeout(done, 750);
}
// spot odds on/off right where you place a town (same setting as the Settings switch)
// plus "Weighted": the same numbers counted by how scarce each resource is (also in Settings)
const lever = (key, label) => !allowed(LEVER_ASSIST[key] || key) ? '' : `<label class="odds-lever">${label}<span class="switch sm"><input type="checkbox" data-lever="${key}" ${S[key] ? 'checked' : ''}><span></span></span></label>`;
// "Mine" shows only while Weighted is on
// "Advisor" sits after them (its own setting; it does not need Weighted). The one-line strip beside the dice
// in road/town mode has no room for a fourth switch, so it leaves Advisor out (Settings and the dots table have it).
const wLevers = (adv = true) => `${lever('weighted', 'Weighted')}${opt('weighted') ? lever('mine', 'Mine') : ''}${adv ? lever('advisor', 'Advisor') : ''}`;
const levers = (adv = true) => `${lever('spotOdds', 'Odds')}${wLevers(adv)}`;
// the few seconds between the winning play and the end screen: the table stays as it was
const FINALE_MS = 5000, FINALE_FAST = 2500;
function finaleHTML(c) {
  const { g, seat } = c, w = g.winner;
  let last = '';
  for (let i = g.log.length - 1; i >= 0 && !last; i--) { const e = g.log[i]; if (e.k !== 'win' && e.p === w) last = describe(g, e, seat); }
  const vp = E.publicVP(g, w) + (g.players[w].vpCards || 0);
  return `<div class="phase finale" style="--pc:${colorOf(w)}"><div class="h">${w === seat ? 'You win!' : esc(g.players[w].name) + ' wins!'}</div><div class="small">${esc(last)}${last ? ' · ' : ''}<b>${vp} points</b></div></div>`;
}
function panelHTML(c) {
  const { g, seat } = c, P = g.players[seat], mineTurn = c.toAct.includes(seat) && app.coverFor < 0;
  const head = (t, extra) => `<div class="head"><span class="h">${t}</span>${extra || ''}</div>`;
  const status = `<button class="last small muted${g.phase === 'over' ? '' : ' fit fit-w'}" data-feed aria-label="What happened lately"><span>${esc(lastLine(c))}<span class="more" aria-hidden="true">›</span></span></button>`;
  if (g.phase === 'over') {
    const w = g.winner, rows = endRowsHTML(g);
    // the table log stays one tap away after the end (Tim 2026-12-09: "see how everything went ... if any mistakes were made")
    // a finished benchmark (game 10) puts "Benchmark complete" first (Tim 2026-12-16: "It was unclear when I was done")
    const br = app.bench && BN ? benchResultHTML() : '', top = br && br.includes('bench-done');
    return `<div class="phase">${top ? br : ''}${head(w === seat ? 'You win!' : esc(g.players[w].name) + ' wins', `<button class="btn sm" id="statsBtn">Stats</button><button class="btn ${app.bench ? '' : 'primary '}sm" id="againBtn">New game</button>`)}${top ? '' : br}${status}${rows}</div>`;
  }
  return panelPlayHTML(c, mineTurn, head, status);
}
// the end screen's standings: points, what each player built, and what they held at the end
function endRowsHTML(g) {
  { // (block kept from when this sat inside panelHTML)
    const w = g.winner;
    const city = (g.x && xList(g, 'cityName')) || [], [one, many] = city.length ? city : ['city', 'cities'], noDev = g.x && xList(g, 'seatOff').includes('dev');
    const parts = i => {
      const t = g.vLevel.filter((l, v) => l === 1 && g.vOwner[v] === i).length, ci = g.vLevel.filter((l, v) => l === 2 && g.vOwner[v] === i).length;
      return [t && `${t} town${t > 1 ? 's' : ''}`, ci && `${ci} ${ci > 1 ? many : one} (${ci * 2})`, g.longest.p === i && 'Longest road (2)', g.army.p === i && 'Largest army (2)', ...E.pointRows(g, i).filter(r => r[1]).map(r => `${esc(r[0])} (${r[1]})`)].filter(Boolean).join(' · ');
    };
    // what each player was holding when it ended: hidden points, cards, dev cards (Tim 2026-11-25:
    // "show how many hidden victory points each player had and what was in each player's hand")
    const held = i => {
      const h = g.hands && g.hands[i], hv = g.players[i].vpCards || 0;
      const ef = E.efficiency(g, i), eff = ef == null ? '' : `<span class="eff">Card efficiency ${Math.round(ef * 100)}%</span>`;
      const hid = (noDev ? '' : `<span class="hv${hv ? '' : ' zero'}" title="Hidden point cards">${hv} hidden</span>`) + eff;
      if (!h) return hid;
      const res = h.res.some(n => n) ? h.res.map((n, r) => n ? `<span class="hc" aria-label="${RES_NAME[r]} ${n}">${resIcon(r)}<b>${n}</b></span>` : '').join('') : '<span>no cards</span>';
      const cnt = {}; h.dev.filter(k => k !== 'V').forEach(k => { cnt[k] = (cnt[k] || 0) + 1; });
      const dev = Object.keys(cnt).map(k => `<span class="dv">${devName(g, k)}${cnt[k] > 1 ? ' ×' + cnt[k] : ''}</span>`).join('');
      return hid + res + dev;
    };
    return g.players.map((Q, i) => ({ i, vp: E.publicVP(g, i) + (Q.vpCards || 0) })).filter(x => g.players[x.i].kind !== 'none').sort((a, b) => b.vp - a.vp)
      .map(x => `<div class="seat endrow"><i style="background:${colorOf(x.i)}"></i><span class="grow">${esc(g.players[x.i].name)}${x.i === w ? ' · winner' : ''}<span class="small muted bd">${parts(x.i)}</span><span class="eh small">${held(x.i)}</span></span><b class="num">${x.vp}</b></div>`).join('');
  }
}
function panelPlayHTML(c, mineTurn, head, status) {
  const h = panelPlay0(c, mineTurn, head, status), x = c.g.x && mineTurn ? xHtml(c, u => u.extra && u.extra(c, u.T)) : '';
  return x ? h.replace(/<\/div>\s*$/, x + '</div>') : h;
}
function panelPlay0(c, mineTurn, head, status) {
  const { g, seat } = c, P = g.players[seat];
  if (!mineTurn) {
    let t = '';
    const o = g.offer;
    if (g.phase === 'trade' && o && o.from === seat) t = 'Waiting for answers…';
    else if (g.phase === 'discard') t = 'Robber! Big hands give back half…';
    else if (g.phase.includes('.')) t = esc(xWaiting(c));
    else if (g.phase === 'build' && g.players[c.toAct[0]]) t = `${esc(g.players[c.toAct[0]].name)}: extra build`;
    else t = `${esc(g.players[c.toAct[0]] ? g.players[c.toAct[0]].name : '')}'s turn`;
    return `<div class="phase"><div class="row">${diceHTML(g)}<div class="grow"><div class="h hs">${t}</div></div>${undoBtn()}</div>${status}${o ? `<div class="offer small">${offerText(g, o, seat)}</div>` : ''}</div>`;
  }
  if (g.phase.includes('.')) return xPanel(c, head);
  switch (g.phase) {
    case 'setup': return `<div class="phase">${head(g.sub === 'settle' ? 'Place a town' : 'Place a road', `<span class="levers">${levers()}</span>`)}<div class="row"><div class="small muted grow">${g.sub === 'settle' ? (g.step >= (g.x ? g.players.filter(P => P.kind !== 'none').length : g.n) ? 'Your second town pays its tiles now.' : opt('spotOdds') ? (opt('advisor') ? 'Numbers show Advisor scores.' : 'Numbers show each corner\'s dots.') :'Tap a glowing corner.') : 'Next to the town you just placed.'}${g.sub === 'settle' ? why('odds') : ''}</div>${undoBtn()}</div></div>`;
    case 'roll': {
      const kn = E.playable(g, seat, 'K') > 0 && !g.devUsed && E.can(g, seat, 'play') === true;
      return `<div class="phase"><div class="row">${diceHTML(g)}<button class="btn warm grow big-btn" id="rollBtn"${E.can(g, seat, 'roll') === true ? '' : ' disabled'}>Roll</button>${kn ? '<button class="btn" data-dev="K">Knight first</button>' : ''}</div>${status}</div>`;
    }
    case 'discard': {
      const need = g.discard[seat], picked = E.sum(app.discard);
      return `<div class="phase">${head(`Give back ${need}`, `${picked ? '<button class="btn sm ghost" id="unpickAll">Reset</button>' : ''}<button class="btn primary sm" id="discardBtn" ${picked === need ? '' : 'disabled'}>Give ${picked}/${need}</button>`)}
        <div class="small muted">Tap your cards below to pick them.</div></div>`;
    }
    case 'robber': {
      if (app.robHex >= 0) {
        const vs = E.victims(g, seat, app.robHex);
        return `<div class="phase">${head('Rob who?', '<button class="btn sm ghost" id="robBack">Back</button>')}<div class="row wrap">${vs.map(v => `<button class="btn" data-rob="${v}" style="border-color:${colorOf(v)}"><i class="pc" style="background:${colorOf(v)}"></i>${esc(g.players[v].name)} · ${g.players[v].res}</button>`).join('')}</div></div>`;
      }
      const q = (g.x && xAsk(c, u => (u.robbing ? u.robbing(c, u.T) : undefined))) || ['Move the robber', 'Tap a tile. You steal a card from someone there.'];
      return `<div class="phase">${head(q[0])}<div class="small muted">${q[1]}</div></div>`;
    }
    case 'roads': return `<div class="phase">${head(`Place ${g.freeRoads} free road${g.freeRoads > 1 ? 's' : ''}`, undoBtn() + '<button class="btn sm ghost" id="stopRoads">Done</button>')}<div class="small muted">${DEV_NAME.R} card, no resources. Tap a glowing edge.</div></div>`;
    case 'trade': {
      const o = g.offer;
      if (o.stage === 'ask' && o.from !== seat && filtered(g, seat, o)) return `<div class="phase">${head('Trade offer')}<div class="small muted">Declined for you: ${isBlocked(seat, o.from) ? 'you blocked ' + esc(g.players[o.from].name) : 'it gives none of what you want'}.</div></div>`;
      if (o.ask && o.stage === 'ask') return `<div class="phase">${head('What do you want for it?')}<div class="offer">${offerText(g, o, seat)}</div><div class="row" style="margin-top:8px"><button class="btn primary grow" id="priceBtn">Name a price</button><button class="btn grow" data-ans="0">Pass</button></div></div>`;
      if (o.stage === 'ask') return `<div class="phase">${head('Trade offer')}<div class="offer">${offerText(g, o, seat)}</div><div class="row" style="margin-top:8px"><button class="btn primary grow" data-ans="1">Accept</button><button class="btn grow" data-ans="0">Decline</button></div></div>`;
      const yes = o.resp.map((r, i) => (r === true ? i : -1)).filter(i => i >= 0);
      const no = o.resp.map((r, i) => (r === false && i !== o.from ? i : -1)).filter(i => i >= 0);
      if (o.ask) {
        const L = yes.map(v => ({ v, ok: E.canPay(P.res, o.want[v]) })).sort((a, b) => b.ok - a.ok), chip = (n, r) => (n ? `<span class="tv-c" style="--rc:${RES_COL[r]}" aria-label="${n} ${RES_NAME[r]}">${resIcon(r)}<b>${n}</b></span>` : '');
        return `<div class="phase">${head(`<span class="row" style="gap:6px">For ${o.get.map(chip).join('')} they want</span>`, '<button class="btn sm ghost" id="cancelDeal">No deal</button>')}<div class="row wrap" style="margin-top:6px">${L.map(({ v, ok }) => `<button class="btn" data-deal="${v}" ${ok ? '' : 'disabled title="You don\'t have those"'}><i class="pc" style="background:${colorOf(v)}"></i>${esc(g.players[v].name)} <span class="tv-res">${o.want[v].map(chip).join('')}</span></button>`).join('')}</div><div class="small muted" style="margin-top:4px">${[L.some(q => !q.ok) && 'Grey: you don\'t have those cards', no.length && 'Passed: ' + no.map(v => esc(g.players[v].name)).join(', ')].filter(Boolean).join(' · ')}</div></div>`;
      }
      return `<div class="phase">${head('Who gets the deal?', '<button class="btn sm ghost" id="cancelDeal">Cancel</button>')}<div class="offer small">${offerText(g, o, seat)}</div><div class="row wrap" style="margin-top:6px">${yes.map(v => `<button class="btn" data-deal="${v}"><i class="pc" style="background:${colorOf(v)}"></i>${esc(g.players[v].name)}</button>`).join('')}</div>${no.length ? `<div class="small muted" style="margin-top:4px">Said no: ${no.map(v => esc(g.players[v].name)).join(', ')}</div>` : ''}</div>`;
    }
    case 'main':
    case 'build': {
      const extra = g.phase === 'build';
      // Advisor on: gold / silver outline on the #1 / #2 suggested purchase (js/advice.js buttons())
      const sug = adviceFor(c), pick = sug ? sug.btn : [];
      const ring = id => (pick[0] === id ? ' adv-g' : pick[1] === id ? ' adv-s' : '');
      // pieces left (15 roads, 5 towns, 4 cities; cards = deck): small corner number, "none left" at 0
      const left = { road: E.roadsLeft(g, seat), settle: E.settlesLeft(g, seat), city: E.citiesLeft(g, seat), buy: typeof g.deck === 'number' ? g.deck : (g.deck || []).length };
      const b = (id, label, cost, ok) => { const n = left[id], out = n <= 0;
        return `<button class="bld-btn${app.mode === id ? ' on' : ''}${ring(id)}${out ? ' out' : ''}" data-build="${id}" ${ok && !out ? '' : 'disabled'} title="${out ? 'None left' : n + ' left'}"><span>${label}</span>${out ? '<span class="none-left" aria-label="none left">✕ none</span>' : `<span class="cost">${costHTML(cost)}</span><span class="left" aria-label="${n} left">${n}</span>`}</button>`; };
      const can = canBuild(g, seat), canR = can.road, canS = can.settle, canC = can.city, canD = can.buy;
      // placing a town: the two switches take the hint's place (the corners glow; Town again or Undo cancels)
      const hint = app.mode === 'settle' || app.mode === 'road' ?`<div class="last small levers-line"><span class="levers">${levers(false)}</span><button class="link" id="cancelMode">cancel</button></div>`
        : g.x && app.mode && !['city'].includes(app.mode) ? '<div class="last small fit"><span>Tap a glowing spot · <button class="link" id="cancelMode">cancel</button></span></div>'
        : app.mode ? `<div class="last small fit"><span>Tap a ${app.mode === 'road' ? 'glowing edge' : app.mode === 'city' ? 'ringed town' : 'glowing corner'} · <button class="link" id="cancelMode">cancel</button></span></div>`
        : app.et && app.et.kind === 'p' && E.asking(g) && !E.sum(app.et.give) ? `<div class="last small muted fit"><span>${app.et.step === 'give' ? 'Tap cards to give, or "for" to just ask.' : 'Ask: tap the cards you want.'}</span></div>`
        : extra ? `<div class="last small"><b>Extra build</b> ${why('extra')}</div>` : `<div class="last small muted fit"><span>${esc(lastLine(c))}</span></div>`;
      // extra build step (5-6 players): no trading or cards, so the Trade slot stays empty
      // Easy trade: the buttons beside your cards replace the Trade button
      if (g.x) return xBuilds(c, { b, left, can, extra, hint });
      const trade = extra || S.easyTrade ? '<span></span>' : '<button class="bld-btn" id="tradeBtn"><span>Trade</span><span class="cost tr">⇄</span></button>';
      return `<div class="phase"><div class="row">${diceHTML(g)}<div class="grow">${hint}</div>${undoBtn()}</div>
        <div class="builds">${b('road', 'Road', COST.road, canR)}${b('settle', 'Town', COST.settle, canS)}${b('city', 'City', COST.city, canC)}${b('buy', 'Card', COST.dev, canD)}${trade}<button class="bld-btn end" id="endBtn"><span>${extra ? 'Done' : 'End'}</span><span class="cost tr">${extra ? 'pass' : 'turn'}</span></button></div></div>`;
    }
  }
  return '';
}

// ------------------------------------------------------------ new game + online lobby
function seatChoice(i) {
  const v = seatOf(i);
  if (i === 0) return '<span class="you">You</span>';
  return `<select data-seat="${i}" aria-label="${E.COLORS[i].name} seat">
    <option value="human" ${v === 'human' ? 'selected' : ''}>Person</option>
    ${ONLINE ? `<option value="online" ${v === 'online' ? 'selected' : ''}>Online friend</option>` : ''}
    <option value="easy" ${v === 'easy' ? 'selected' : ''}>Computer · Easy</option>
    <option value="medium" ${v === 'medium' ? 'selected' : ''}>Computer · Medium</option>
    <option value="hard" ${v === 'hard' ? 'selected' : ''}>Computer · Hard</option>
    ${XP && !xPicked().length ? `<option value="expert" ${v === 'expert' ? 'selected' : ''}>Computer · Expert ${xNext(seatsN())}</option>` : ''}${XA && !xPicked().length ? `<option value="ahead" ${v === 'ahead' ? 'selected' : ''} ${farWhy() ? 'disabled' : ''}>${farName()}</option>` : ''}</select>`;
}
const houseLine = () => [S.friendly && !xOff('friendly') && 'friendly robber', S.balanced && !xOff('balanced') && 'balanced board', S.spread && !xOff('spread') && 'spread resources', tradeNow()[0] !== 'standard' && !xOff('trade') && tradeNow()[1].toLowerCase(), S.vp !== 10 && xVp() == null && S.vp + ' points'].filter(Boolean).join(' · ');
// The board of an expansion's map: the button says what another deal really changes on it, for these players, or that
// nothing can (Tim 2026-12-31: "some maps the randomizing doesn't even do anything. I think the randomize button should
// specify what it's randomizing"). js/map-menu.js deals a few and compares them; the answer is kept.
const shuffles = {};
function shuffleOf() {
  const n = seatsN(), on = xPicked(), key = n + JSON.stringify(xRules({}).x);
  if (!shuffles[key]) {
    const more = g => Object.assign({}, ...on.map(k => { const f = E.X.uis[k].ports; return (f && f(g)) || {}; }));
    try { shuffles[key] = MM.changes(seed => E.newGame(Array.from({ length: n }, () => ({})), Object.assign(gameRules(), { layout: { seed } }), seed), more); }
    catch (err) { return []; } // these can't be played together: demoBoard() says why
  }
  return shuffles[key];
}
function shuffleHTML() {
  const L = shuffleOf(), t = MM.say(L), n = seatsN(), on = xPicked();
  // the switches that change what it does sit beside it (options with at: 'board')
  const beside = on.map(k => { const now = xOptsOf(k, n); return (E.X.uis[k].options || []).filter(o => o.at === 'board' && !(o.show && !o.show(n, now, on))).map(o => tog(`data-xopt="${k}:${o.id}"`, esc(o.label), now[o.id])).join(''); }).join('');
  return `<div class="ng-bd"><div class="seg" id="boardSeg" aria-label="Board">${L.length ? `<button aria-pressed="true" data-board="big">${t} <span class="reroll" aria-hidden="true">↻</span></button>` : `<button disabled>${t}</button>`}</div>${beside}</div>`;
}
// what you see yourself, of what is allowed (the same settings as the switches at the table); Mine last, so nothing moves when it comes
function shownHTML() {
  const L = [['spotOdds', 'Odds'], ['weighted', 'Weighted'], ['advisor', 'Advisor'], ['count', 'Card counting'], ['mine', 'Mine']].filter(([k]) => allowed(LEVER_ASSIST[k] || k) && (k !== 'mine' || opt('weighted')));
  return L.length ? `<div class="ng-al"><span class="small muted">Shown to you</span>${L.map(([k, l]) => tog(`data-lever="${k}"`, l, S[k])).join('')}</div>` : '';
}
function newGamePanel() {
  farFit();
  const n = seatsN(), net = S.seats.slice(1, n).includes('online'), bal = S.balanced && !xOff('balanced');
  const rows = Array.from({ length: n }, (_, i) => `<div class="seat"><i style="background:${colorOf(i)}"></i><span>${E.COLORS[i].name}</span>${seatChoice(i)}</div>`).join('');
  return `<div class="phase">
    <div class="head"><span class="h">New game</span>${why('game')}<button class="btn primary sm" id="startBtn" style="min-width:96px" ${app.netBusy ? 'disabled' : ''}>${net ? 'Make room' : 'Start'}</button></div>
    ${xPicker()}${PF ? chalHTML() : ''}
    <div class="seg" id="nPl" aria-label="Players">${xCounts().map(k => `<button aria-pressed="${k === n}" data-n="${k}" aria-label="${k} players">${k}<span class="pl"> players</span></button>`).join('')}</div>
    <div style="margin-top:6px">${rows}</div>
    ${xOff('board') ? shuffleHTML()
      : n >= 5 ? `<div class="seg" id="boardSeg" style="margin-top:8px" aria-label="Board"><button aria-pressed="true" data-board="big" aria-label="Deal a new random board">${bal ? 'Balanced board' : 'Random board'} <span class="reroll" aria-hidden="true">↻</span></button></div>
      <div class="small muted" style="margin-top:6px">Big board · extra build step after each turn ${why('big')}</div>`
      : `<div class="seg" id="boardSeg" style="margin-top:8px" aria-label="Board">${[['random', bal ? 'Balanced board' : 'Random board'], ['beginner', 'Beginner board']].map(([k, l]) => `<button aria-pressed="${S.board === k}" data-board="${k}"${k === 'random' && S.board === k ? ' aria-label="Deal a new random board"' : ''}>${l}${k === 'random' && S.board === k ? ' <span class="reroll" aria-hidden="true">↻</span>' : ''}</button>`).join('')}</div>`}
    <div class="ng-al"><span class="small muted">Allowed ${why('assists')}</span>${ASSISTS.filter(([k]) => (k !== 'advisor' && k !== 'count') || !xPicked().length).map(([k, l]) => `<button class="chip" data-assist="${k}" aria-pressed="${!(S.assists && S.assists[k] === false)}">${l}</button>`).join('')}</div>
    ${shownHTML()}
    ${houseLine() ? `<div class="small muted" style="margin-top:6px">House rules: ${houseLine()} · <button class="link" data-tab-go="settings">change</button></div>` : ''}
  </div>`;
}
// Online section: join a friend's room on top; the New game box under it makes a room ("Online friend" seats)
const onlineBox = () => (ONLINE ? `<div class="phase" style="margin-bottom:10px">
    <div class="head"><span class="h">Online</span>${why('online')}</div>
    <div class="row"><input class="inp grow" id="netName" maxlength="20" placeholder="Your name" autocomplete="nickname" value="${esc(S.netName || '')}"></div>
    <div class="row" style="margin-top:8px"><input class="inp grow" id="netCode" maxlength="8" placeholder="Room code" autocapitalize="characters" autocomplete="off"><button class="btn sm" id="joinBtn">Join</button></div>
  </div>` : '');
function lobbyPanel() {
  const s = app.net;
  if (s.status === 'joining') return `<div class="phase"><div class="h">Joining ${esc(s.code || '')}…</div><div class="small muted" style="margin-top:6px">${s.askingHost ? 'Waiting for the host to allow you.' : 'Waiting for the host to seat you.'}</div><div class="row" style="margin-top:10px"><button class="btn block" id="leaveBtn">Cancel</button></div></div>`;
  const rows = s.seats.map((q, i) => {
    const who = q.kind === 'computer' ? 'Computer · ' + cap(((s.options || {}).levels || [])[i] || 'medium') : q.kind === 'empty' ? '<span class="muted">Open seat</span>' : esc(q.name) + (i === s.mySeat ? ' <span class="muted">(you)</span>' : '');
    return `<div class="seat"><i style="background:${colorOf(i)}"></i><span>${E.COLORS[i].name}</span><span class="grow" style="text-align:right">${who}</span></div>`;
  }).join('');
  return `<div class="phase"><div class="cap">Room code</div><div class="code">${esc(s.code)}</div>
    <div class="small muted">Friends open this page, type the code and tap Join.</div>
    <div style="margin-top:8px">${rows}</div>${xKeysOfNet(s).length ? `<div class="small muted" style="margin-top:6px">Expansions: ${esc(xNames(xKeysOfNet(s)))}</div>` : ''}
    <div class="row" style="margin-top:10px">${s.isHost ? '<button class="btn primary grow" id="netStart">Start</button>' : '<span class="small muted grow">Waiting for the host to start.</span>'}<button class="btn" id="leaveBtn">Leave</button></div></div>`;
}
const cap = s => s.charAt(0).toUpperCase() + s.slice(1);
function startGame() {
  const pick = xPicked();
  if (!xLoaded(pick)) { needX(pick).then(ok => { if (ok) startGame(); else xSorry(pick); }); return; }
  if (!xCounts(true).length) { toast('These expansions need different numbers of players'); return; }
  app.wants = {}; app.wantPick = false; app.blocked = {}; // trade preferences and blocks are per game
  const n = seatsN(), seats = Array.from({ length: n }, (_, i) => seatOf(i));
  if (seats.includes('online')) { makeRoom(); return; }
  if (app.bench) { clearTimeout(app.botTimer); store.del('catan.bench.active'); app.bench = null; app.rec = []; } // a finished benchmark game was on the table
  if (app.tab === 'online') goTab('play', 'replace'); // a game with no online seats is a game vs computer
  const nH = seats.filter((s, i) => i === 0 || s === 'human').length;
  const def = seats.map((s, i) => (i === 0 || s === 'human' ? { name: nH > 1 ? E.COLORS[i].name : (i === 0 ? 'You' : E.COLORS[i].name), kind: 'human', level: 'medium' } : { name: E.COLORS[i].name, kind: 'cpu', level: s === 'ahead' ? 'expert' : s }));
  let st;
  try { st = E.newGame(def, Object.assign(gameRules(),  { first: Math.floor(Math.random() * n), layout: shownLayout() }), newBoardSeed()); }
  catch (err) { if (!pick.length) throw err; toast(err.message); render(); return; } // expansions that can't be played together say so
  seats.forEach((s, i) => { if (s === 'ahead') st.players[i].ahead = 1; }); if (hasAhead(st)) XA.open();
  // an unfinished game is kept beside the new one; if it can't be saved, no new game starts over it
  const old = savedLocal(); if (old && !keepGame(old)) { toast('No room to save your other game'); return; }
  const sl = freeSlot(old); if (sl !== 'g') st.sl = sl;
  // random starter (Tim 2026-11-24); the board shown before Start
  app.st = st; app.setup = false; app.mapPick = false;
  app.st.gid = Date.now().toString(36); logBegin(null);
  app.boardSeed = newBoardSeed();
  app.viewer = 0; app.coverFor = -1; app.mode = null; app.robHex = -1; app.logN = 0; app.freshGame = true; app.finale = null;
  view.sig = ''; useGeo(app.st); setVB(Object.assign({}, FIT));
  FX.play('shuffle');
  changed();
}
// ---- Benchmark (Tim 2026-12-15: "benchmark ___ AI ... it automatically gives settings so that It tests my
// capabilities against the AI"). Fixed deal + dice (js/bench.js), always a challenge game, settings locked.
// A series is exactly 10 games (Tim: "don't make optional games ... they can do another full benchmark").
// Levels (Tim 2026-12-16: "allow me to choose which AI difficulty to benchmark ... differentiate which Expert
// version"): Easy, Medium, Hard and the Expert on this site (expert-<version>). The pick is kept in
// catan.bench.pick. An Expert series belongs to its version: when a new Expert ships, the new version starts its own
// series 1, and an older version's unfinished series goes on against that version (js/bench.js KEPT, Tim
// 2026-12-20): it keeps its own level button until its 10 games are done. A version not kept shows "incomplete".
// Both Experts on the site can always be picked (Tim 2026-12-30: "I want to benchmark it and see if I can tell a difference").
const XP_IDS = BN && XP ? [XP.VERSION].concat(XO ? [XO.VERSION] : []).map(BN.expertId) : [];
const oldOpen = () => (BN && XP ? expertIdsHere().reverse().filter(id => !XP_IDS.includes(id) && canPlay(id) && !!BN.open(BN.load(store, id))) : []);
const benchLevels = () => ['easy', 'medium', 'hard'].concat(oldOpen(), XP_IDS);
const benchPick = () => { const p = store.get('catan.bench.pick', null); return benchLevels().includes(p) ? p : 'hard'; };
const canPlay = lv => !!BN && BN.valid(lv) && (XP_IDS.includes(lv) || (!!XO && XO.has(BN.version(lv))) || BN.playable(lv, XP ? XP.VERSION : null)) && (!BN.version(lv) || !!XP);
// every Expert version with a series on this device, plus the one on the site (newest first)
function expertIdsHere() {
  const keys = []; try { for (let i = 0; i < localStorage.length; i++) keys.push(localStorage.key(i)); } catch (e) { /* private mode */ }
  const ids = BN.expertIds(keys); XP_IDS.forEach(id => { if (!ids.includes(id)) ids.push(id); });
  return ids.reverse();
}
// a series / review arg: "expert-v3.2:1" or a bare number (the level picked)
const bArg = (lv, n) => lv + ':' + n;
const bParse = a => { const s = String(a == null ? '' : a), i = s.lastIndexOf(':'); return i < 0 ? { lv: benchPick(), n: +s } : { lv: s.slice(0, i), n: +s.slice(i + 1) }; };
const ord = k => k + (k === 1 ? 'st' : k === 2 ? 'nd' : k === 3 ? 'rd' : 'th');
const pct = v => Math.round(v * 100) + '%';
const f1 = v => (Math.round(v * 10) / 10).toString();
function openBench(st, b, actions) {
  clearTimeout(app.botTimer);
  app.wants = {}; app.wantPick = false; app.blocked = {};
  app.bench = b; app.rec = actions || []; app.st = st; app.setup = false;
  store.set('catan.bench.active', b.level);
  app.viewer = 0; app.coverFor = -1; app.mode = null; app.robHex = -1; app.finale = null;
  view.sig = ''; useGeo(st); setVB(Object.assign({}, FIT));
  logBegin(null);
}
function startBench(level) {
  if (!canPlay(level)) return;
  let Sr = BN.load(store, level);
  if (!BN.open(Sr)) Sr = BN.startSeries(store, level); // first series, or the next full one after a finished series
  const deal = BN.nextDeal(Sr); if (!deal) return;
  const st = BN.newGame(E, deal, level); st.gid = Date.now().toString(36);
  openBench(st, { level, deal, build: benchBuild(level) }, []);
  app.logN = 0; app.freshGame = true;
  FX.play('shuffle');
  changed();
}
function resumeBench(level) {
  if (!canPlay(level)) return false; // an older Expert that isn't kept: its game can't go on
  const sv = store.get(BN.gameKey(level), null);
  if (!sv || !sv.st || sv.st.phase === 'over') return false;
  openBench(sv.st, { level, deal: sv.deal, build: sv.build }, sv.actions);
  app.logN = sv.st.logN || 0;
  return true;
}
// the game ended (or was quit): into the series, with its replay
function benchDone(quit) {
  const b = app.bench; if (!b || b.done) return;
  b.done = true;
  BN.finish(store, b.level, { E, st: app.st, deal: b.deal, build: b.build, actions: app.rec, det: quit ? null : CL.details(app.st, 0, app.st.lk), quit, t: Date.now() });
  store.del('catan.bench.active');
}
function leaveBench(later) { // later: the game stays saved for the Resume button
  clearTimeout(app.botTimer);
  if (later) store.del('catan.bench.active');
  app.bench = null; app.rec = []; loadLocal();
  goBackTo('bench');
}
// the game vs computer saved on this device (catan.game), back in memory after a benchmark game was on screen
function loadLocal() {
  app.setup = false;
  const sv = store.get('catan.game', null), wait = xSaved(sv);
  if (wait) xResume(sv);
  app.st = !wait && sv && sv.phase && sv.phase !== 'over' && sv.v === 1 ? sv : null;
  app.viewer = app.st ? (humans(app.st)[0] ?? 0) : 0; app.coverFor = -1; app.mode = null; app.robHex = -1; app.finale = null;
  app.logN = app.st ? app.st.logN || 0 : 0;
  if (app.st) { view.sig = ''; useGeo(app.st); setVB(Object.assign({}, FIT)); logBegin(null); }
}
// ---- several games at once (Tim 2026-12-29: "I want my progress to be saved, but also start a new game unrelated
// to it"). catan.game is the one being played; starting another keeps it under catan.kept.<game id>.
const KEPT = 'catan.kept.', gameId = st => st.gid || 'c0';
const unfinished = st => !!(st && st.phase && st.phase !== 'over' && st.v === 1);
function keepGame(st) {
  const s = JSON.stringify({ t: Date.now(), st });
  try { localStorage.setItem(KEPT + gameId(st), s); return localStorage.getItem(KEPT + gameId(st)) === s; } catch (e) { return false; }
}
function keptGames() { // newest first; never the one being played
  const keys = []; try { for (let i = 0; i < localStorage.length; i++) { const k = localStorage.key(i); if (k.startsWith(KEPT)) keys.push(k); } } catch (e) { /* private mode */ }
  const cur = savedLocal();
  return keys.map(k => store.get(k, null)).filter(q => q && unfinished(q.st) && !(cur && gameId(cur) === gameId(q.st))).sort((a, b) => b.t - a.t);
}
function freeSlot(old) { // game log: the first place no kept game holds (old: the one just being kept)
  const used = keptGames().map(q => q.st).concat(old || []).map(st => st.sl || 'g');
  for (let i = 1; ; i++) { const s = 'g' + (i > 1 ? i : ''); if (!used.includes(s)) return s; }
}
function resumeKept(id) { // swap: the one being played is kept, this one goes on the table
  const q = store.get(KEPT + id, null); if (!q || !unfinished(q.st)) return false;
  setBenchAside(); clearOver();
  const cur = savedLocal();
  if (cur && gameId(cur) !== id && !keepGame(cur)) { toast('No room to save your other game'); return false; }
  clearTimeout(app.botTimer);
  store.set('catan.game', q.st);
  const now = savedLocal(); if (!now || gameId(now) !== id) return false; // couldn't be written: it stays kept
  store.del(KEPT + id); app.st = null; loadLocal();
  return true;
}
// the New game box while other games wait; nothing is put away until Start
function newSetup() {
  const r = resumeInfo(); app.prefer = r ? r.key : null; // Back to the menu: Continue still means this game
  setBenchAside(); clearOver(); clearTimeout(app.botTimer);
  app.st = null; app.setup = true; app.mode = null; app.robHex = -1; app.coverFor = -1; app.finale = null; view.sig = '';
  if (app.tab === 'play') render(); else goTab('play');
}
// a benchmark game on screen is set aside (it stays saved; Resume brings it back) when another section takes the table
function setBenchAside() {
  if (!app.bench) return;
  clearTimeout(app.botTimer); store.del('catan.bench.active');
  app.bench = null; app.rec = []; loadLocal();
}
const benchQuitSheet = () => openSheet(`<div class="sheet-h"><span class="h">Benchmark ${app.bench.deal - (Math.ceil(app.bench.deal / BN.N) - 1) * BN.N}/${BN.N}</span><button class="btn sm ghost" data-close>Keep playing</button></div>
  <button class="btn block" id="benchLater">Finish later</button><button class="btn block" id="benchQuit" style="margin-top:8px">Quit · counts as a loss</button>`, sh => {
  sh.querySelector('#benchLater').addEventListener('click', () => closeSheet(false, () => leaveBench(true)));
  sh.querySelector('#benchQuit').addEventListener('click', () => { clearTimeout(app.botTimer); benchDone(true); if (PF) PF.abandon(benchSlot(app.bench.level)); closeSheet(false, () => leaveBench(false)); });
});
// Benchmark section: the series going on (progress, Start / Resume) on top
function benchState(lv = benchPick()) {
  const Sr = BN.load(store, lv), cur = BN.open(Sr), saved = store.get(BN.gameKey(lv), null);
  const resume = !!(cur && saved && saved.st && saved.st.phase !== 'over' && saved.deal === BN.nextDeal(Sr));
  return { lv, Sr, cur, resume, label: resume ? 'Resume' : cur ? 'Play' : Sr.series.length ? 'Start new' : 'Start', prog: cur ? `${cur.games.length}/${BN.N}` : '' };
}
// the level whose benchmark game was set aside, the picked level first ("Finish later" in one, then another picked)
function benchResumable() {
  const lvs = benchLevels(), p = benchPick();
  return [p].concat(lvs.filter(l => l !== p)).map(lv => benchState(lv)).filter(b => b.resume);
}
function benchBox() {
  if (!BN) return '';
  const b = benchState();
  return `<div class="bench-row"><div class="row"><b class="grow">Benchmark ${BN.label(b.lv)} ${why('bench')}</b>${b.prog ? `<span class="small muted num" id="benchProg">${b.prog}</span>` : ''}<button class="btn ${b.cur || !b.Sr.series.length ? 'primary ' : ''}sm" id="benchBtn" data-bench="${b.resume ? 'resume' : 'start'}">${b.label}</button></div></div>`;
}
// End screen of a benchmark game: this game, Hard in your seat on the same deal, the series so far.
// Game 10: "Benchmark complete" with the final numbers and the way into the full review (Tim 2026-12-16).
function benchResultHTML() {
  const b = app.bench, Sr = BN.load(store, b.level), ser = Sr.series.find(s => s.games.some(g => g.deal === b.deal));
  if (!ser) return '';
  const YD = yardOf(b.level); app.yLv = b.level;
  const k = ser.games.findIndex(g => g.deal === b.deal) + 1, g = ser.games[k - 1], y = YD && YD.deals[g.deal];
  const m = BN.summary({ games: ser.games.slice(0, k) }, YD), fin = k === BN.N;
  if (fin && RV) {
    const rv = RV.seriesReview(ser, YD, b.level), nm = BN.label(b.level);
    return `<div class="bench-res bench-done">
      <div class="row"><b class="grow bd-h">Benchmark complete</b><span class="small muted num">Game 10: ${g.quit ? 'quit' : ord(g.place)} · ${g.vp} pts</span></div>
      <div class="bd-nums"><div><b class="num">${rv.wins}</b><small>${rv.wins === 1 ? 'win' : 'wins'}</small></div><div><b class="num">${rv.hard.wins == null ? '–' : f1(rv.hard.wins)}</b><small>${nm} ${why('yard')}</small></div><div><b class="num">${f1(rv.even.wins)}</b><small>even ${why('even')}</small></div></div>
      <div class="bd-v ${tone(rv)}">${esc(rv.verdict)}</div>
      <div class="row" style="margin-top:8px"><button class="btn primary grow" id="benchReview" data-series="${bArg(b.level, ser.n)}">See full review</button><button class="btn" id="benchNext">Start new</button></div></div>`;
  }
  const tbl = m.stats.length ? `<table class="bench-tbl small"><thead><tr><th></th><th>You</th><th>${BN.label(b.level)}</th></tr></thead><tbody>${m.stats.map(s => `<tr><td>${s.name}</td><td class="num">${f1(s.you)}</td><td class="num">${s.hard == null ? '–' : f1(s.hard)}</td></tr>`).join('')}</tbody></table>` : '';
  return `<div class="bench-res">
    <div class="row"><b class="grow">Benchmark ${k} of ${BN.N}</b><span class="num">${g.quit ? 'quit' : ord(g.place)} · ${g.vp} points</span></div>
    <div class="small muted">${BN.label(b.level)} in your seat: ${y ? `${pct(y.win)} wins · ${f1(y.vp)} points` : 'yardstick pending'}</div>
    <div class="small"><b>${fin ? 'Final' : 'So far'}:</b> ${m.wins} win${m.wins === 1 ? '' : 's'}${m.missing < m.played ? ` · ${f1(m.exp)} expected` : ''} · ${f1(m.vp)} points${m.missing < m.played ? ` vs ${f1(m.expVp)}` : ''}</div>
    <button class="btn primary block" id="benchNext" style="margin-top:6px">${fin ? 'Start new benchmark' : 'Next benchmark game'}</button>
    ${tbl}</div>`;
}
// ------------------------------------------------------------ main menu + pages (Tim 2026-12-16)
const plural = (n, w) => `${n} ${w}${n === 1 ? '' : 's'}`;
const signed = v => (Math.abs(v) < 0.05 ? '±' : v > 0 ? '+' : '−') + f1(Math.abs(v));
const toneOf = d => (Math.abs(d) < 0.05 ? '' : d > 0 ? 'good' : 'bad');
const vsBase = rv => (rv.hard.wins != null ? rv.hard.wins : rv.even.wins); // the yardstick, or even when a deal has none
const tone = rv => toneOf(rv.wins - vsBase(rv));
const benchK = deal => deal - (Math.ceil(deal / BN.N) - 1) * BN.N; // game number in its series (1-10)
// every game that can be picked up again: the one on the table, benchmarks set aside, the game vs computer, kept games.
// The first is the menu's Continue. key names a game.
function resumables() {
  if (app.net && app.net.status !== 'none') return [{ go: 'cur', key: 'net', x: null, sub: `Online · room ${app.net.code || ''}` }];
  const out = [], turn = st => ` · turn ${st.turns + 1}`;
  const game = (go, st) => ({ go, id: gameId(st), key: 'g:' + gameId(st), x: st.x ? st.x.on.join('+') : '', sub: (st.x ? xNames(st.x.on) : 'vs computer') + turn(st) });
  const cur = app.st && app.st.phase !== 'over';
  if (cur) out.push(app.bench ? { go: 'cur', key: 'b:' + app.bench.level, x: '', sub: `Benchmark ${benchK(app.bench.deal)}/${BN.N}${turn(app.st)}` } : game('cur', app.st));
  if (BN) benchResumable().forEach(b => {
    const sv = store.get(BN.gameKey(b.lv), null); if (cur && app.bench && app.bench.level === b.lv) return;
    out.push({ go: 'bench', lv: b.lv, key: 'b:' + b.lv, x: '', sub: `Benchmark ${b.lv === 'hard' ? '' : BN.label(b.lv) + ' '}${benchK(sv.deal)}/${BN.N}${turn(sv.st)}` });
  });
  const sv = savedLocal();
  if (sv && (app.bench || !cur)) out.push(game(!app.bench && xSaved(sv) ? 'x' : 'local', sv));
  keptGames().forEach(q => out.push(game('kept', q.st)));
  const i = cur ? 0 : out.findIndex(r => r.key === app.prefer); if (i > 0) out.unshift(out.splice(i, 1)[0]);
  return out;
}
const resumeInfo = () => resumables()[0] || null;
const ofGame = key => resumables().filter(r => r.x == null || r.x === key); // those of one game (a room shows in every one)
// Redesign (Tim 2026-12-20: "I really don't like the catan main menu right now"; go 2026-12-21): the board you are
// about to play (or left) lies on the table, one big gold Play / Continue under it, then Online, In-person, Stats.
// Settings = the gear in the header; Benchmark is opened from Stats.
const savedLocal = () => { const sv = store.get('catan.game', null); return sv && sv.phase && sv.phase !== 'over' && sv.v === 1 ? sv : null; };
function menuGame(r) { // the game shown on the menu: the one to go on with, else the board Play deals
  if (!r) return demoBoard();
  if (r.go === 'bench') return store.get(BN.gameKey(r.lv), null).st;
  if (r.go === 'local') { const sv = savedLocal(); return xSaved(sv) ? demoBoard() : sv; }
  if (r.go === 'kept') { const sv = (store.get(KEPT + r.id, null) || {}).st; return !sv || xSaved(sv) ? demoBoard() : sv; }
  if (r.go === 'x') return demoBoard();
  const c = current(); return c ? c.g : demoBoard();
}
function boardPic(g, pre = 'mn') { // a still copy of the board; its own ids, because the hidden table's patterns don't draw
  const G0 = G, I0 = GI; setKinds(g); G = E.geo(g); GI = infoOf(G, g);
  const f = GI.fit, h = (staticHTML(g) + (g.eOwner && g.phase ? piecesHTML(g) : '')).replace(/id="/g, `id="${pre}-`).replace(/url\(#/g, `url(#${pre}-`);
  const big = GI.big; G = G0; GI = I0;
  return `<svg class="mn-board${big ? ' big' : ''}" viewBox="${f.x} ${f.y} ${f.w} ${f.h}" aria-hidden="true">${h}</svg>`;
}
// the last setup in a few words: "vs 3 Hard", "vs 2 Hard, 1 Easy", "1 friend, 2 Medium"
function setupLine() {
  const seats = Array.from({ length: seatsN() - 1 }, (_, i) => seatOf(i + 1)), n = k => seats.filter(s => s === k).length, fr = n('human');
  const cpu = ['ahead', 'expert', 'hard', 'medium', 'easy'].filter(n).map(k => `${n(k)} ${k === 'ahead' ? 'Master' : cap(k)}`).join(', ');
  const line = n('online') ? 'Online room' : fr ? [plural(fr, 'friend'), cpu].filter(Boolean).join(', ') : 'vs ' + cpu;
  return line;
}
const goAttr = r => `data-menu="resume" data-go="${r.go}"${r.lv ? ` data-lv="${r.lv}"` : ''}${r.id ? ` data-id="${esc(r.id)}"` : ''}${r.x == null ? '' : ` data-x="${r.x}"`}`;
const gamesSheet = () => openSheet(`<div class="sheet-h"><span class="h">Unfinished games</span><button class="btn sm ghost" data-close>Close</button></div>${ofGame(xPicked().join('+')).slice(freshMap() ? 0 : 1).map((r, i) => `<button class="btn block"${i ? ' style="margin-top:8px"' : ''} ${goAttr(r)}>${esc(r.sub)}</button>`).join('')}`, sh => {
  sh.querySelectorAll('[data-go]').forEach(b => b.addEventListener('click', () => closeSheet(false, () => onMenu(b))));
});
// the first screen: a card per game (its picture, its rules behind the ?), the theme (Tim 2027-01-01: "add the theme selection
// to the main page"; the same choice as in Settings), and the game you left
// Theme: one button with the picked one; it opens a picture of each (ten would not fit in a row)
const lookBtn = cls => `<button class="${cls} look-btn" data-looks><span class="grow">Theme</span><b>${esc(LOOK.LIST.find(l => l[0] === LOOK.get())[1])}</b><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M9 5l7 7-7 7" fill="none" stroke="currentColor" stroke-width="2.6" stroke-linecap="round" stroke-linejoin="round"/></svg></button>`;
const lookSheet = () => openSheet(`<div class="sheet-h"><span class="h">Theme</span><button class="btn sm ghost" data-close>Close</button></div><div class="looks" data-set="look">${LOOK.LIST.map(([v, l]) => `<button aria-pressed="${LOOK.get() === v}" data-v="${v}">${LOOK.sample(v)}<span>${esc(l)}</span></button>`).join('')}</div>`, sh => {
  sh.scrollTop = 0; sh.querySelectorAll('[data-v]').forEach(b => b.addEventListener('click', () => closeSheet(false, () => setSetting('look', b.dataset.v))));
});
function homeHTML() {
  const r = resumeInfo(), G = xGames(), turn = q => cap(q.sub.split(' · ').pop());
  const card = g => {
    const key = g.join('+'), q = resumables().find(z => z.x === key), wide = !g.length || g.length > 1;
    return `<div class="ed${wide ? ' wide' : ''}${g.length ? '' : ' first'}${g.length > 1 ? ' pair' : ''}"><button class="ed-go" data-xgame="${key}">${window.CatanScene(key)}${g.length ? '' : window.CatanScene(key, 'tall') /* the laptop's tall card; css/editions.css shows one of the two */}<span class="ed-tx"><b>${esc(xGameName(g))}</b></span>${q ? `<span class="ed-on">${esc(turn(q))}</span>` : ''}</button><button class="q" data-why="ed:${key}" aria-label="Rules: ${esc(xGameName(g))}"><span>?</span></button></div>`;
  };
  return `<div class="home"><div class="ed-grid">${G.map(card).join('')}</div>${lookBtn('home-look')}${r ? `<button class="mn-go ed-cont" ${goAttr(r)}><svg viewBox="0 0 24 24" aria-hidden="true">${ICON.resume}</svg><span><span class="mn-gl">Continue</span><span class="mn-gs">${esc(r.sub)}</span></span></button>` : ''}</div>`;
}
// ---- the maps of a game (Tim 2026-12-31: "a secondary seafares menu that shows the different map types on them with a few
// small details for each one"). For every expansion with `maps` in js/x/list.js: a card per value of the option that has a
// `card` (js/x/<key>-ui.js); its picture, players and points come from the map itself.
const mapsOf = () => xPicked().find(k => XL[k].maps), hasMaps = () => !!mapsOf();
const freshMap = () => !!app.mapPick && !(app.net && app.net.status !== 'none'); // a map was just picked: the menu is about a new game on it
function mapCards() {
  const on = xPicked(), k = mapsOf(), n = seatsN(), o = E.X.uis[k].options.find(q => q.card), now = xOptsOf(k, n);
  return xValues(o, n, now, on).map(([v]) => {
    const opts = Object.fromEntries(on.map(q => [q, Object.assign(xOptsOf(q, n), q === k ? { [o.id]: v } : {})]));
    const seats = on.reduce((L, q) => { const f = E.X.mods[q].players, ok = f ? f(opts[q]) : [3, 4, 5, 6]; return L.filter(i => ok.includes(i)); }, [2, 3, 4, 5, 6]);
    const goals = on.map(q => { const f = E.X.uis[q].vp; return typeof f === 'function' ? f(opts[q], on) : f; }).filter(x => x != null);
    return Object.assign({ v, k, id: o.id, seats, goal: Math.max(...goals), now: now[o.id] === v, opts }, o.card(v, on));
  });
}
// the map as printed, with its harbours and whatever lies on it; drawn once and kept, a shuffle doesn't change it
const mapPics = {};
function mapPic(c, i) {
  const n = c.seats.includes(seatsN()) ? seatsN() : c.seats[c.seats.length - 1], x = {};
  Object.keys(c.opts).forEach(k => { x[k] = Object.assign({}, c.opts[k]); E.X.uis[k].options && E.X.uis[k].options.forEach(o => { if (o.at === 'board') x[k][o.id] = o.off; }); });
  const key = n + JSON.stringify(x);
  return mapPics[key] || (mapPics[key] = boardPic(E.newGame(Array.from({ length: n }, () => ({})), { board: 'random', x, layout: { seed: 7 } }, 7), 'mp' + i + '-' + n));
}
let mapGrid = { sig: '', el: null };
LOOK.on(look => { // another theme (here or in another tab), or its pictures came in: everything kept is drawn again
  S.look = look; [0, 1, 2, 3, 4].forEach(r => { RES_COL[r] = ART.RES_COL[r]; RES_ICON[r] = ART.RES_ICON[r]; });
  Object.values(E.X.uis).forEach(u => Object.values(u.kinds || {}).forEach(q => { const r = RES_NAME.indexOf(q.name, 5); if (r > 4) { RES_COL[r] = q.col; RES_ICON[r] = q.icon; } })); // the commodities in this game
  view.sig = ''; Object.keys(mapPics).forEach(k => { delete mapPics[k]; }); mapGrid = { sig: '', el: null }; if (ccPics) { ccPics.remove(); ccPics = null; }
  render();
});
function mapsPage(pg) {
  const on = xPicked(), key = on.join('+'), r = ofGame(key)[0];
  pg.innerHTML = `<div class="maps"><div class="mp-h">${esc(xGameName(on))}</div>${r ? `<button class="mn-go ed-cont" ${goAttr(r)}><svg viewBox="0 0 24 24" aria-hidden="true">${ICON.resume}</svg><span><span class="mn-gl">Continue</span><span class="mn-gs">${esc(r.sub)}</span></span></button>` : ''}</div>`;
  const top = pg.querySelector('.mp-h');
  if (!xLoaded(on)) {
    const bad = app.xTried === on.join() && !on.some(k => xLoading[k]);
    top.insertAdjacentHTML('afterend', bad ? '<div class="mp-wait"><button class="btn" id="mapsAgain">Try again</button></div>' : '<div class="mp-wait muted">Loading…</div>');
    if (bad) pg.querySelector('#mapsAgain').addEventListener('click', () => { app.xTried = null; render(); }); else xTry(on);
    return;
  }
  const L = mapCards(), sig = key + seatsN() + L.map(c => c.v + c.goal).join();
  if (mapGrid.sig !== sig) { // the same cards again: the drawn ones are put back
    const el = document.createElement('div'); el.className = 'mp-grid' + (L.length > 6 ? ' many' : '') + (L.length % 2 ? ' odd' : '') + ' r' + L.length % 3; // odd, r1, r2: the last row fills its width
    const say = a => (a.length > 1 ? a[0] + '-' + a[a.length - 1] : a[0]) + ' players';
    el.innerHTML = L.map((c, i) => `<button class="mp" data-map="${i}"><span class="mp-pic">${mapPic(c, i)}</span><span class="mp-tx"><b>${esc(c.name)}</b><small><span>${say(c.seats)}</span><span>${c.goal} points</span></small><small class="mp-n">${esc(c.note)}</small></span></button>`).join('');
    el.addEventListener('click', e => { const b = e.target.closest('[data-map]'); if (b) pickMap(mapCards()[+b.dataset.map]); });
    mapGrid = { sig, el };
  }
  mapGrid.el.querySelectorAll('[data-map]').forEach((b, i) => { b.setAttribute('aria-pressed', L[i].now); });
  top.after(mapGrid.el);
}
function pickMap(c) {
  const opt = Object.assign({}, S.x.opt); opt[c.k] = Object.assign({}, opt[c.k], { [c.id]: c.v });
  if (!c.seats.includes(S.n)) S.n = c.seats.reduce((a, b) => (Math.abs(b - S.n) < Math.abs(a - S.n) ? b : a)); // a map for fewer players
  S.x = { on: S.x.on, opt }; app.mapPick = true; saveSettings(); goTab('menu');
}
const IN_PERSON = ['', 'ck']; // the games the In-person page knows
function menuHTML() {
  const on = xPicked(), key = on.join('+'), all = ofGame(key), fresh = freshMap(), r = (!fresh && all[0]) || null, more = fresh ? all : all.slice(1), net = r && app.net && app.net.status !== 'none';
  const tile = (id, label) => `<button class="mn-tile" data-menu="${id}"><svg viewBox="0 0 24 24" aria-hidden="true">${ICON[id]}</svg><span class="mn-l">${label}</span></button>`;
  const go = r ? goAttr(r) : 'data-menu="start"';
  // beside it: change the setup, or a new game (the unfinished ones stay saved); under it: the other unfinished games
  const side = net ? '' : !r ? '<button class="mn-side" data-menu="setup">Change</button>' : '<button class="mn-side" data-menu="new">New game</button>';
  const others = !more.length ? '' : more.length === 1 ? `<button class="mn-side mn-more" ${goAttr(more[0])}>Continue ${esc(more[0].sub)}</button>` : `<button class="mn-side mn-more" data-menu="games">${more.length} more unfinished games</button>`;
  return `<div class="menu">
    <div class="mn-t">${window.CatanScene(key)}<span class="ed-tx"><b>${esc(xGameName(on))}</b>${!r && hasMaps() && xLoaded(on) ? `<small>${esc(mapCards().find(c => c.now).name)}</small>` : ''}</span></div>
    <button class="mn-pic" ${go} tabindex="-1" aria-hidden="true">${boardPic(menuGame(r))}</button>
    <div class="mn-main"><button class="mn-go" ${go}><svg viewBox="0 0 24 24" aria-hidden="true">${ICON.resume}</svg><span><span class="mn-gl">${r ? 'Continue' : 'Play'}</span><span class="mn-gs">${esc(r ? r.sub : setupLine())}</span></span></button>${side}${others}</div>
    <div class="mn-row">${ONLINE ? tile('online', 'Online') : ''}${IN_PERSON.includes(key) ? tile('tracker', 'In-person') : ''}${tile('guide', 'Guide')}${tile('rules', 'Rules')}${tile('stats', 'Stats')}</div>
  </div>`;
}
// off the table: a finished game (its end screen), so Play / Change start fresh
function clearOver() { if (app.st && app.st.phase === 'over' && !app.bench) { if (PF) PF.abandon(slot()); app.st = null; store.del('catan.game'); } }
function onMenu(b) {
  const id = b.dataset.menu;
  if (id === 'resume') {
    const go = b.dataset.go; app.mapPick = false; if (b.dataset.x != null) pickGame(b.dataset.x); // Back then leads to that game's menu
    if (go === 'bench') { if (!resumeBench(b.dataset.lv || benchPick())) return; }
    else if (go === 'local') { if (app.bench) setBenchAside(); else loadLocal(); }
    else if (go === 'kept') { if (!resumeKept(b.dataset.id)) return; }
    else if (go === 'x') loadLocal(); // its files are still loading, or didn't: once more
    goTab('play'); scheduleBots(); return;
  }
  if (id === 'guide') { guideSheet(); return; }
  if (id === 'rules') { rulesSheet(xPicked().join('+')); return; }
  if (id === 'start' || id === 'setup') {
    setBenchAside(); clearOver();
    if (resumables().length) { newSetup(); if (id === 'start' && !S.seats.slice(1, seatsN()).includes('online')) startGame(); return; } // another game's stays saved
    const ask = id === 'setup' || S.seats.slice(1, seatsN()).includes('online'); // a room is made from the setup box
    goTab('play'); if (!ask && !app.st) startGame(); else scheduleBots(); return;
  }
  if (id === 'new') { newSetup(); return; }
  if (id === 'games') { gamesSheet(); return; }
  goTab(id);
}
// Benchmark section: Start / Resume on top, then every series (newest first) to review
function benchPageHTML() {
  const b = benchState(), lv = b.lv; app.yLv = lv;
  // Expert: this version's series, then older versions' under their own label (an unfinished one there is incomplete)
  const ids = BN.version(lv) ? expertIdsHere() : [lv];
  const rows = ids.map(id => BN.load(store, id).series.slice().reverse().filter(s => s.games.length).map(s => {
    const rv = RV.seriesReview(s, yardOf(id), id), d = rv.wins - vsBase(rv);
    const name = id === lv ? `Series ${s.n}` : `${BN.version(id)} · Series ${s.n}`;
    return `<button class="ser-row" data-series="${bArg(id, s.n)}"><b>${name}</b><span class="small muted num">${rv.final ? 'done' : canPlay(id) ? `${rv.played}/${BN.N}` : 'incomplete'}</span><span class="grow"></span><span class="num">${plural(rv.wins, 'win')}</span><span class="num sr-d ${toneOf(d)}" title="vs ${rv.hard.wins != null ? BN.label(id) + ' in your seat' : 'even'}">${signed(d)}</span><span class="more" aria-hidden="true">›</span></button>`;
  }).join('')).join('');
  const seg = `<div class="seg bench-seg" id="benchSeg" aria-label="Level">${benchLevels().map(id => `<button data-blv="${id}" aria-pressed="${id === lv}">${BN.label(id)}</button>`).join('')}</div>`;
  return `<div class="pg pg-bench">
    <div class="phase">${seg}${benchBox()}<div class="small muted">10 games on fixed boards and dice vs 3 ${BN.label(lv)} computers.${yardOf(lv) ? '' : ' Yardstick pending.'}</div></div>
    <div class="phase"><div class="cap">Reviews</div>${rows || '<div class="small muted">Finish a game to see it here.</div>'}</div>
  </div>`;
}
const placeTxt = r => (r.quit ? 'quit' : ord(r.place));
// one series: wins / place / points vs Hard in your seat and vs even, a verdict, the games (tap one to review it)
function seriesPageHTML(arg) {
  const { lv, n } = bParse(arg), ok = BN.valid(lv), Sr = ok ? BN.load(store, lv) : { series: [] }, ser = Sr.series.find(s => s.n === n);
  if (!ser || !RV) return `<div class="pg"><div class="phase small muted">No series ${esc(n)} on this device.</div></div>`;
  app.yLv = lv;
  const rv = RV.seriesReview(ser, yardOf(lv), lv), nm = BN.label(lv), v = x => (x == null ? '–' : f1(x));
  const sum = `<table class="sr-tbl num"><thead><tr><th></th><th>You</th><th>${nm} ${why('yard')}</th><th>Even ${why('even')}</th></tr></thead><tbody>
    <tr><td>Wins</td><td><b>${rv.wins}</b></td><td>${v(rv.hard.wins)}</td><td>${v(rv.even.wins)}</td></tr>
    <tr><td>Avg place</td><td><b>${v(rv.place)}</b></td><td>${v(rv.hard.place)}</td><td>${v(rv.even.place)}</td></tr>
    <tr><td>Avg points</td><td><b>${v(rv.vp)}</b></td><td>${v(rv.hard.vp)}</td><td>${v(rv.even.vp)}</td></tr></tbody></table>`;
  const games = rv.rows.map(r => `<tr data-review="${bArg(lv, r.deal)}" tabindex="0" role="button" aria-label="Review deal ${r.deal}"${r.won ? ' class="won"' : ''}><td>${r.deal}</td><td>${r.pos ? ord(r.pos) : '–'}</td><td>${placeTxt(r)}</td><td>${r.vp}</td><td>${r.hardWin == null ? '–' : pct(r.hardWin)}</td><td>${r.luck == null ? '–' : pct(r.luck)}</td><td class="more" aria-hidden="true">›</td></tr>`).join('');
  const stats = rv.stats.length ? `<div class="phase sr-st"><div class="cap">Average per game</div><table class="bench-tbl small"><thead><tr><th></th><th>You</th><th>${nm}</th></tr></thead><tbody>${rv.stats.map(s => `<tr><td>${s.name}</td><td class="num">${f1(s.you)}</td><td class="num">${s.hard == null ? '–' : f1(s.hard)}</td></tr>`).join('')}</tbody></table></div>` : '';
  return `<div class="pg pg-series">
    <div class="sr-left"><div class="phase">
      <div class="head"><span class="h">Benchmark ${nm} · series ${ser.n}</span><span class="small muted num">${rv.final ? 'Final' : canPlay(lv) ? `${rv.played}/${BN.N} so far` : `incomplete · ${rv.played}/${BN.N}`}</span></div>
      <div class="bd-v ${tone(rv)}">${esc(rv.verdict)}</div>${sum}</div>${stats}</div>
    <div class="phase sr-games"><table class="sr-list num"><thead><tr><th>Deal</th><th>Turn</th><th>Place</th><th>Pts</th><th>${nm} wins</th><th>Luck ${why('luck')}</th><th></th></tr></thead><tbody>${games}</tbody></table></div>
  </div>`;
}
// My stats section: how you do against each computer level, against what perfectly even would give
function statsPageHTML() {
  const f = app.vsf || 'all', v = RV ? RV.vsLevels(PF ? PF.log() : [], f) : { rows: [], total: null };
  const row = r => `<tr${r.id === 'all' ? ' class="tot"' : ''}><td>${r.name}</td><td>${r.games}</td><td>${r.wins}</td><td>${pct(r.pct)}</td><td>${f1(r.even)}</td><td class="${toneOf(r.diff)}">${signed(r.diff)}</td></tr>`;
  return `<div class="pg pg-stats"><div class="phase">
    <div class="head"><span class="h">Vs each level ${why('vsl')}</span></div>
    <div class="seg" id="vsSeg" aria-label="Games">${[['all', 'All'], ['challenge', 'Challenge'], ['regular', 'Regular']].map(([k, l]) => `<button data-vsf="${k}" aria-pressed="${f === k}">${l}</button>`).join('')}</div>
    ${v.rows.length ? `<table class="sr-tbl vs-tbl num"><thead><tr><th>Level</th><th>Games</th><th>Wins</th><th>Win %</th><th>Even</th><th>±</th></tr></thead><tbody>${v.rows.map(row).join('')}${v.rows.length > 1 ? row(v.total) : ''}</tbody></table>`
      : '<div class="small muted" style="margin-top:10px">No finished games against computers yet.</div>'}
    <div class="row" style="margin-top:12px">${BN ? `<button class="btn grow" data-menu="bench">Benchmark${benchState().prog ? ` <span class="small muted num">${benchState().prog}</span>` : ''}</button>` : ''}${PF ? '<button class="btn grow" id="pfOpen">Game log</button>' : ''}</div>
  </div>${window.CatanSkill ? `<div class="phase"><div class="head"><span class="h">By skill level ${why('skill')}</span></div><div id="skillBox"><div class="small muted">Loading…</div></div></div>` : ''}</div>`;
}
let homeWas = '';
function renderPage() {
  const pg = $('#pageView');
  if (app.tab === 'maps' && !hasMaps()) { goTab('menu', 'replace'); return; } // a link to it while another game is picked
  const home = app.tab === 'home' ? homeHTML() : ''; if (home && home === homeWas && pg.querySelector('.home')) return; // a computer's move in the game left behind: nothing new here, and a tap must not fall on a card being replaced
  homeWas = home;
  if (app.tab === 'maps') mapsPage(pg); else pg.innerHTML = home ? home : app.tab === 'menu' ? menuHTML() : app.tab === 'bench' ? benchPageHTML() : app.tab === 'series' ? seriesPageHTML(app.arg) : statsPageHTML();
  pg.scrollTop = 0;
  const on = (sel, f) => pg.querySelectorAll(sel).forEach(b => b.addEventListener('click', e => f(b, e)));
  on('[data-menu]', onMenu); on('[data-looks]', lookSheet);
  on('[data-xgame]', b => { pickGame(b.dataset.xgame); app.mapPick = false; goTab(hasMaps() ? 'maps' : 'menu'); });
  on('[data-set] [data-v]', b => setSetting(b.closest('[data-set]').dataset.set, b.dataset.v));
  on('#benchBtn', b => { const lv = benchPick(); setBenchAside(); if (b.dataset.bench !== 'resume' || !resumeBench(lv)) startBench(lv); goTab('play'); scheduleBots(); });
  on('[data-blv]', b => { store.set('catan.bench.pick', b.dataset.blv); renderPage(); });
  const sArg = v => (v.includes(':') ? v : +v);
  on('[data-series]', b => goTab('series', true, sArg(b.dataset.series)));
  on('[data-review]', b => goTab('review', true, sArg(b.dataset.review)));
  pg.querySelectorAll('[data-review]').forEach(b => b.addEventListener('keydown', e => { if (e.key === 'Enter') goTab('review', true, sArg(b.dataset.review)); }));
  on('[data-vsf]', b => { app.vsf = b.dataset.vsf; renderPage(); });
  on('#pfOpen', () => PF.openPanel());
  const sk = pg.querySelector('#skillBox'); if (sk) window.CatanSkill.mount(sk);
}

// ---- one benchmark game: the board rebuilt from its saved moves, stepped through turn by turn ----
// During the game steps the computers' hands, cards and hidden points stay hidden (what you could see then);
// the last step is the end screen, where everything is shown.
function reviewData(arg) {
  const { lv: pl, n: deal } = bParse(arg), lv = BN.valid(pl) ? pl : 'hard';
  app.yLv = lv;
  if (app.rv && app.rv.deal === deal && app.rv.lv === lv) return app.rv;
  const Sr = BN.load(store, lv), ser = Sr.series.find(s => s.games.some(x => x.deal === deal));
  const g = ser ? ser.games.find(x => x.deal === deal) : null, rec = store.get(BN.replayKey(lv, deal), null);
  let steps = null;
  try { if (rec && RV) steps = RV.steps(E, rec, 0); } catch (err) { console.warn('replay', err); }
  if (!steps) steps = [{ st: BN.newGame(E, deal, lv), lines: [], label: 'Start', p: -1, none: true }];
  app.rv = { deal, lv, ser, g, k: ser ? ser.games.indexOf(g) + 1 : 0, steps, i: steps.length - 1, y: yardOf(lv) && yardOf(lv).deals[deal] };
  return app.rv;
}
const rvCurrent = () => { const rv = app.rv, s = rv.steps[rv.i]; return { g: RV ? RV.view(CG, s, 0) : CG.seatView(s.st, 0), seat: 0, toAct: [], online: false, review: true }; };
function reviewPanelHTML(rv) {
  const g = rv.g, n = rv.steps.length;
  return `<div class="phase rv" id="rvBox" data-deal="${bArg(rv.lv, rv.deal)}">
    <div class="head"><span class="h">${BN.label(rv.lv)} · ${rv.k ? `game ${rv.k} of ${BN.N}` : 'benchmark game'} · deal ${rv.deal}</span>${g ? `<span class="small muted num">${placeTxt(g)} · ${g.vp} pts</span>` : ''}<button class="btn sm" id="rvStats">Stats</button></div>
    ${n > 1 ? `<div class="rv-ctl"><button class="btn sm" id="rvPrev" aria-label="Previous turn">◀</button><input type="range" id="rvSlider" min="0" max="${n - 1}" step="1" value="${rv.i}" aria-label="Replay turn"><button class="btn sm" id="rvNext" aria-label="Next turn">▶</button></div>` : '<div class="small muted">No replay saved for this game.</div>'}
    <div class="rv-lbl small" id="rvLbl"></div>
    <div id="rvBody"></div></div>`;
}
// you vs Hard in your seat on this deal (its 300 computer games), and the dice luck
function rvStatsHTML(rv) {
  const x = rv.g && rv.g.x, y = rv.y && rv.y.x; if (!x) return '';
  const rows = BN.STATS.concat([['luck', 'Dice luck']]).filter(([k]) => typeof x[k] === 'number')
    .map(([k, name]) => `<tr><td>${name}</td><td class="num">${k === 'luck' ? pct(x[k]) : f1(x[k])}</td><td class="num">${y && typeof y[k] === 'number' ? (k === 'luck' ? pct(y[k]) : f1(y[k])) : '–'}</td></tr>`).join('');
  return `<table class="bench-tbl small rv-st"><thead><tr><th></th><th>You</th><th>${BN.label(rv.lv)} ${why('yard')}</th></tr></thead><tbody>${rows}</tbody></table>`;
}
function paintStep() {
  const rv = app.rv, s = rv.steps[rv.i], c = rvCurrent(), g = c.g, n = rv.steps.length, end = rv.i === n - 1;
  useGeo(g); drawStatic(g); drawLive(c);
  $('#seats').innerHTML = seatsHTML(c); $('#seats').classList.toggle('many', g.n >= 5);
  $('#seats').querySelectorAll('[data-cc]').forEach(b => b.addEventListener('click', () => ccSheet(+b.dataset.cc)));
  const who = s.p >= 0 ? (s.p === 0 ? 'You' : esc(g.players[s.p].name)) : '';
  $('#rvLbl').innerHTML = `${s.p >= 0 ? `<i class="pc" style="background:${colorOf(s.p)}"></i>` : ''}<span class="grow">${esc(s.label)}${who ? ' · ' + who : ''}</span><span class="muted num">you ${vpOf(g, 0, true)} pts${n > 1 ? ` · ${rv.i}/${n - 1}` : ''}</span>`;
  const lines = s.lines.map(e => ({ e, t: describe(g, e, 0) })).filter(x => x.t).map(x => `<li><i class="pc" style="background:${colorOf(x.e.p)}"></i>${esc(x.t)}</li>`).join('');
  $('#rvBody').innerHTML = end && g.phase === 'over' ? `${endRowsHTML(g)}${rvStatsHTML(rv)}`
    : `${lines ? `<ul class="feed rv-lines">${lines}</ul>` : ''}${s.none ? '' : handsHTML(c)}${end && rv.g && rv.g.quit ? '<div class="small muted">You quit here (counts as a loss).</div>' : ''}`;
  const sl = $('#rvSlider'); if (sl && document.activeElement !== sl) sl.value = rv.i;
  const pv = $('#rvPrev'), nx = $('#rvNext'); if (pv) pv.disabled = rv.i <= 0; if (nx) nx.disabled = rv.i >= n - 1;
}
function rvGo(i) { const rv = app.rv; i = Math.max(0, Math.min(rv.steps.length - 1, i)); if (i === rv.i) return; rv.i = i; paintStep(); }
function renderReview() {
  const rv = reviewData(app.arg);
  document.body.classList.add('at-table'); document.body.classList.remove('game-over', 'finale');
  app.allow = (rv.steps[0].st.rules && rv.steps[0].st.rules.assists) || null;
  $('#seats').hidden = false; $('#mine').hidden = true; $('#mine').innerHTML = '';
  const box = $('#rvBox');
  if (!box || box.dataset.deal !== bArg(rv.lv, rv.deal)) {
    view.sig = ''; useGeo(rv.steps[0].st); setVB(Object.assign({}, FIT));
    $('#panel').innerHTML = reviewPanelHTML(rv);
    const on = (sel, f) => { const el = $(sel); if (el) el.addEventListener('click', f); };
    on('#rvPrev', () => rvGo(app.rv.i - 1)); on('#rvNext', () => rvGo(app.rv.i + 1));
    on('#rvStats', () => statsSheet(rvCurrent(), false));
    const sl = $('#rvSlider'); if (sl) sl.addEventListener('input', () => rvGo(+sl.value));
  }
  paintStep();
}
addEventListener('keydown', e => {
  if (app.tab !== 'review' || !app.rv || sheetOpen() || (e.target && /INPUT|SELECT|TEXTAREA/.test(e.target.tagName) && e.target.id !== 'rvSlider')) return;
  if (e.key === 'ArrowLeft' && e.target.id !== 'rvSlider') rvGo(app.rv.i - 1);
  if (e.key === 'ArrowRight' && e.target.id !== 'rvSlider') rvGo(app.rv.i + 1);
});

const netName = () => { const nmEl = $('#netName'); if (nmEl) { S.netName = nmEl.value.trim().slice(0, 20); saveSettings(); } return S.netName || 'Player'; };
function netReady() { if (window.CatanNet) return true; toast('Online is still loading'); return false; }
async function makeRoom() {
  if (!netReady() || app.netBusy) return;
  // Expert isn't in online rooms yet (v1): an Expert seat joins the room as a Hard computer
  const n = seatsN(), seats = Array.from({ length: n }, (_, i) => seatOf(i)).map(s => (s === 'expert' || s === 'ahead' ? 'hard' : s));
  const kinds = seats.map((s, i) => (i === 0 ? 'human' : ['easy', 'medium', 'hard'].includes(s) ? 'computer' : 'empty'));
  app.netBusy = true; render();
  const r = await window.CatanNet.createRoom({ name: netName(), seats: kinds, options: { rules: gameRules(), layout: shownLayout(), levels: seats.map(s => (['easy', 'medium', 'hard'].includes(s) ? s : 'medium')) } });
  app.netBusy = false;
  if (!r.ok) { toast(r.message); render(); }
}
async function joinRoom() {
  if (!netReady() || app.netBusy) return;
  const code = ($('#netCode').value || '').trim().toUpperCase();
  if (!/^([0-9]{2}|[A-Z0-9]{4,8})$/.test(code)) { toast('Type the room code'); return; } // 10-99, or an old long code
  app.netBusy = true; app.leaving = null; render(); // perhaps the room left a moment ago: it may show again
  const r = await window.CatanNet.joinRoom(code, netName());
  app.netBusy = false;
  if (r.left) { render(); return; } // cancelled before the host answered: nothing to say
  if (!r.ok) { toast(r.message); app.net = null; render(); }
}
// the room is gone: the game on this device that waited meanwhile is back
function afterRoom() { app.net = null; app.logN = 0; sayUnsaved(null); view.sig = ''; if (!app.st && !app.bench) loadLocal(); else if (app.st) app.logN = app.st.logN || 0; render(); if (app.tab === 'play') scheduleBots(); }
// online.js says nothing when our own leave() is done, and may still send the room while it says goodbye: this screen is out already
async function leaveRoom() {
  const R = window.CatanNet, code = app.net && app.net.code;
  app.leaving = code; afterRoom(); store.del('catan.netx');
  try { if (R) await R.leave(); } finally { if (app.leaving === code) app.leaving = null; }
}
function onNet(s) {
  if (!s || ['none', 'closed', 'left'].includes(s.status)) {
    if (PF && s && s.status === 'closed') PF.cancel('online'); // the host closed the room: not your loss
    else if (PF && s && s.status === 'left') PF.abandon('online');
    if (app.net && s && s.status !== 'none') toast(s.status === 'closed' ? 'The room was closed' : 'You left the room');
    if (app.net) afterRoom();
    store.del('catan.netx');
    return;
  }
  if (app.leaving && s.code === app.leaving) return;
  sayUnsaved(s);
  const nx = xKeysOfNet(s);
  if (nx.length) { store.set('catan.netx', nx); if (!xLoaded(nx)) { app.netWait = s; needX(nx).then(ok => { if (app.netWait !== s) return; app.netWait = null; if (ok) onNet(s); else xSorry(nx); }); return; } }
  app.netWait = null;
  const key = JSON.stringify([s.status, s.code, s.mySeat, s.toAct, s.isHost, s.seats, s.mine, s.options, s.pub && s.pub.logN, s.pub && s.pub.phase, s.askingHost]);
  if (app.net && app.net.key === key) return;
  const was = app.net;
  StandIn.say(StandIn.left(was, s), { toast, el: () => $('#toast'), sheet: () => $('#sheet') });
  app.net = Object.assign({}, s, { key, sending: was ? was.sending : false });
  logBegin(app.net); if (app.net.pub && app.net.pub.phase === 'over') logEnd(app.net);
  if (s.pub && s.mine) ccLook(CG.merge(s.pub, s.mine, s.mySeat), s.mySeat, s.code); // counted even while off or on another tab
  if (!was || !was.pub) { app.logN = 0; app.freshGame = false; view.sig = ''; }
  if (was && was.pub && s.pub && was.pub.logN !== s.pub.logN) app.net.sending = false;
  if (s.pub && s.pub.x && app.mode && (['road', 'settle', 'city'].includes(app.mode) || xDef('moves', app.mode)) && !xCanMake(app.mode)) app.mode = null; // the move just made used up the cards
  if (s.pub && app.tab === 'online') { goTab('play', 'replace'); return; } // the room's game started: the table
  render(); endOn();
}
function hookNet() {
  const N = window.CatanNet; if (!N || app.netHooked) return;
  app.netHooked = true;
  N.on('change', onNet);
  N.on('error', m => { const t = typeof m === 'string' ? m : (m && m.message) || 'Online error'; if (t !== unsaved) toast(t); }); // sayUnsaved() is already saying a failed save
  const resume = () => N.resume().then(ok => { if (PF) { let key = null; try { key = localStorage.getItem('online.catan'); } catch (e) {} PF.settle(!!key, 'online'); } if (ok) goTab('play', 'replace'); });
  const nx = store.get('catan.netx', null); // a room with expansions: this browser may be the one running the game
  if (Array.isArray(nx) && nx.length) needX(nx).then(resume); else resume();
}
addEventListener('catannet', hookNet);

// ------------------------------------------------------------ trade sheet
// why a card trades at its rate, "Wheat 2:1 (wheat harbour)" (Tim 2026-12-31). Expansions tell theirs with rateWhy(c, r)
function rateWhy(c, r, rate) {
  const P = E.portsOf(c.g, c.seat); if (rate > 3) return '';
  return rate === 2 && P.has(E.RES[r]) ? RES[r] + ' harbour' : (c.g.x && xAsk(c, u => (u.rateWhy ? u.rateWhy(c, r, rate) : null))) || (rate === 3 && P.has('any') ? '3:1 harbour' : '');
}
function rateLine(c, rates) {
  const by = {}; rates.forEach((q, r) => { const y = rateWhy(c, r, q); if (y) (by[q + '|' + y] = by[q + '|' + y] || []).push(r); });
  const L = Object.keys(by).sort(), n = rates.length; let told = 0;
  const T = L.map(k => { const [q, y] = k.split('|'), rs = by[k]; told += rs.length; const name = rs.length > 2 && told === n ? (rs.length === n ? 'Everything' : 'The rest') : rs.map((r, i) => (i ? RES_NAME[r].toLowerCase() : RES_NAME[r])).join(', '); return `<span>${esc(name)} ${q}:1 (${esc(y)})</span>`; });
  return `<div class="bk-why">${T.length ? T.join('') : '<span>Everything 4:1: no harbour yet</span>'}</div>`;
}
function tradeSheet() {
  const c = current(); if (!c) return;
  const { g, seat } = c, P = g.players[seat];
  const rates = RES.map((_, r) => E.rate(g, seat, r));
  const bankRow = RES.map((_, r) => `<button class="bank-g${app.bankGive === r ? ' on' : ''}" data-bg="${r}" ${P.res[r] >= rates[r] && E.can(g, seat, 'bank') === true ? '' : 'disabled'} style="--rc:${RES_COL[r]}">${resIcon(r)}<span>${rates[r]}:1</span></button>`).join('');
  const getRow = RES.map((_, r) => `<button class="bank-g" data-bget="${r}" ${app.bankGive >= 0 && app.bankGive !== r && g.bank[r] > 0 ? '' : 'disabled'} style="--rc:${RES_COL[r]}" title="${g.bank[r]} left in the bank">${resIcon(r)}<span>get <small class="bk-n">${g.bank[r]}</small></span></button>`).join('');
  const goods = xGoods(g), gx = app.gx || (app.gx = {}), wx = app.wx || (app.wx = {}), some = o => goods.some(q => o[q.id] > 0);
  const cols = xCols(RES.length), gcols = xCols(RES.length + goods.length);
  const noBank = E.can(g, seat, 'bank') !== true, noOffer = E.can(g, seat, 'offer');
  const gst = (kind, q, v, max) => `<div class="stp" style="--rc:#c9a227" title="${esc(q.name)}">${q.icon}<button data-st="${kind}" data-r="${q.id}" data-d="-1" ${v <= 0 ? 'disabled' : ''} aria-label="Less ${esc(q.name)}">−</button><output>${v}</output><button data-st="${kind}" data-r="${q.id}" data-d="1" ${v >= max ? 'disabled' : ''} aria-label="More ${esc(q.name)}">+</button></div>`;
  const offerOk = (E.sum(app.give) > 0 || some(gx)) && (E.sum(app.get) > 0 || some(wx)) && E.offersLeft(g) > 0 && noOffer === true;
  const asks = E.asking(g), asking = asks && !E.sum(app.give) && !some(gx), left = E.offersLeft(g); // nothing to give picked = an ask
  const askOk = asking && E.sum(app.get) > 0 && !some(wx) && left > 0 && E.can(g, seat, 'ask') === true;
  const html = `<div class="sheet-h"><span class="h">Trade</span>${why('trade')}<button class="btn sm ghost" data-close>Done</button></div>
    <div class="cap">Bank &amp; harbours</div>
    <div class="bank-row"${cols}>${bankRow}</div>${rateLine(c, rates)}
    <div class="bank-row"${cols}>${getRow}</div>${g.rules.trade === 'none' ? '' : `
    <div class="sep"></div>
    <div class="cap">Offer to players</div>${asks ? '<div class="small muted" style="margin:-2px 0 6px">Pick only "Get" to ask: they name what they want for it.</div>' : ''}
    <div class="trow"><span class="tl">Give</span><div class="steps"${gcols}>${P.res.map((n, r) => stepper('give', r, app.give[r], n)).join('')}${goods.map(q => gst('gx', q, gx[q.id] || 0, q.have(g, seat))).join('')}</div></div>
    <div class="trow"><span class="tl">Get</span><div class="steps"${gcols}>${RES.map((_, r) => stepper('get', r, app.get[r], 9)).join('')}${goods.map(q => gst('wx', q, wx[q.id] || 0, 9)).join('')}</div></div>
    <button class="btn primary block" id="offerBtn" ${offerOk || askOk ? '' : 'disabled'}>${asking && E.sum(app.get) ? 'Ask' : 'Offer'}${g.offers && left < 9 ? ` (${left} left)` : ''}</button>`}`;
  if ($('#sheet').hidden) openSheet(html, bindTrade); else { $('#sheet').innerHTML = html; $('#sheet').querySelectorAll('[data-close]').forEach(b => b.addEventListener('click', () => closeSheet())); bindTrade($('#sheet')); }
}
function bindTrade(sh) {
  sh.querySelectorAll('[data-bg]').forEach(b => b.addEventListener('click', () => { app.bankGive = +b.dataset.bg; tradeSheet(); }));
  sh.querySelectorAll('[data-bget]').forEach(b => b.addEventListener('click', () => { const give = app.bankGive; act({ t: 'bank', give, get: +b.dataset.bget }); const c = current(); app.bankGive = c && c.g.players[c.seat].res[give] >= E.rate(c.g, c.seat, give) ? give : -1; tradeSheet(); }));
  sh.querySelectorAll('[data-st]').forEach(b => b.addEventListener('click', () => {
    if (b.dataset.st === 'gx' || b.dataset.st === 'wx') { const m = b.dataset.st === 'gx' ? app.gx : app.wx, o = m === app.gx ? app.wx : app.gx, id = b.dataset.r; m[id] = Math.max(0, (m[id] || 0) + +b.dataset.d); if (m[id]) o[id] = 0; tradeSheet(); return; }
    const arr = b.dataset.st === 'give' ? app.give : app.get, r = +b.dataset.r;
    arr[r] = Math.max(0, arr[r] + +b.dataset.d);
    if (b.dataset.st === 'give' && arr[r]) app.get[r] = 0; if (b.dataset.st === 'get' && arr[r]) app.give[r] = 0;
    tradeSheet();
  }));
  const ob = sh.querySelector('#offerBtn'); if (ob) ob.addEventListener('click', () => { if (E.asking(current().g) && !E.sum(app.give) && !xOfferGoods().gx) act({ t: 'ask', get: app.get.slice() }); else act(Object.assign({ t: 'offer', give: app.give.slice(), get: app.get.slice() }, xOfferGoods())); closeSheet(); });
}

// answering an ask: the same steppers, for what you want back
const askedMe = c => !!c && c.g.phase === 'trade' && !!c.g.offer.ask && c.g.offer.stage === 'ask' && c.toAct.includes(c.seat) && app.coverFor < 0;
function priceSheet() {
  const c = current(); if (!askedMe(c)) return;
  const { g, seat } = c, o = g.offer, w = app.price || (app.price = zero()), Q = g.players[o.from].res, room = (typeof Q === 'number' ? Q : E.sum(Q)) - E.sum(w);
  const html = `<div class="sheet-h"><span class="h">Name a price</span><button class="btn sm ghost" data-close>Back</button></div>
    <div class="offer">${offerText(g, Object.assign({}, o, E.sum(w) ? { give: w } : {}), seat)}</div>
    <div class="trow" style="margin-top:10px"><span class="tl">Get</span><div class="steps"${xCols(RES.length)}>${RES.map((_, r) => stepper('price', r, w[r], o.get[r] ? 0 : w[r] + Math.max(0, room))).join('')}</div></div>
    <button class="btn primary block" id="priceGo" ${E.sum(w) ? '' : 'disabled'}>Answer</button>`;
  const bind = sh => {
    sh.querySelectorAll('[data-st]').forEach(b => b.addEventListener('click', () => { w[+b.dataset.r] = Math.max(0, w[+b.dataset.r] + +b.dataset.d); priceSheet(); }));
    sh.querySelector('#priceGo').addEventListener('click', () => { const want = w.slice(); closeSheet(false, () => { if (askedMe(current())) act({ t: 'answer', want }); }); });
  };
  if ($('#sheet').hidden) openSheet(html, bind); else { $('#sheet').innerHTML = html; $('#sheet').querySelectorAll('[data-close]').forEach(b => b.addEventListener('click', () => closeSheet())); bind($('#sheet')); }
}

function chartHTML(g) {
  const tot = g.rolls.reduce((a, b) => a + b, 0) || 1, max = Math.max(17, ...g.rolls.map(n => n / tot * 100));
  const N = [2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12];
  const bars = N.map(n => `<i class="a" style="height:${g.rolls[n] / tot * 100 / max * 100}%"></i>`).join('');
  const lbls = N.map(n => `<div class="bar"><b>${n}</b><span>${g.rolls[n]}</span></div>`).join('');
  return `<div class="chart"><div class="plot">${bars}${ART.diceCurve(max)}</div><div class="lbls">${lbls}</div></div><div class="small muted"><i class="key a"></i> rolled % <i class="key t"></i> expected (n/36, as in In-person play) · ${g.rolls.reduce((a, b) => a + b, 0)} rolls</div>`;
}
// The numbers furthest from what's expected, at least one roll off, worst first, three a side (Tim 2027-01-01: "maybe show
// simple details like 'overrolled: 3,4,2 Underrolled: 7, 5,12' or something like that *if there's space*")
function diceSum(g) {
  const tot = g.rolls.reduce((a, b) => a + b, 0), off = ART.DICE_EXP.map((e, i) => [i + 2, g.rolls[i + 2] - tot * e / 100]);
  const top = s => off.filter(x => s * x[1] >= 1).sort((a, b) => s * (b[1] - a[1])).slice(0, 3).map(x => x[0]).join(', ');
  return [['Overrolled', top(1)], ['Underrolled', top(-1)]].filter(x => x[1]).map(x => `<span>${x[0]}: <b>${x[1]}</b></span>`).join(' ');
}
// Laptop: the message box keeps the height of your turn's buttons, so the table and the dice under it never move. A shorter message
// leaves room in it, a taller one (a trade offer) lies over the top of the table while it's there (Tim 2027-01-01: "the table below it
// gets shifted down and kind of slides off")
const SLOT = store.get('catan.slot', {}); // by expansion: the tallest your turn's buttons have been (kept, so a new game starts right)
function keepPanel(c) {
  const b = document.querySelector('#panel > .phase'); if (!b) return; b.style.minHeight = b.style.marginBottom = ''; b.classList.remove('over-side');
  if (!wideTable() || c.g.phase === 'over' || b.classList.contains('side-only')) return;
  const k = c.g.x ? c.g.x.on.join('+') : '', h = b.getBoundingClientRect().height; if (c.toAct.includes(c.seat) && c.g.phase === 'main' && app.coverFor < 0 && h > (SLOT[k] || 0)) { SLOT[k] = h; store.set('catan.slot', SLOT); }
  const s = SLOT[k] || (k ? 159 : 106); b.style.minHeight = s + 'px'; if (h > s) { b.style.marginBottom = s - h + 'px'; b.classList.add('over-side'); }
}
// The laptop's dice box gets the height the table leaves. Too low to read the graph: a short box with the numbers above instead
// (Tim 2027-01-01: "when the table get's condensed enough you can't really see the graph at all"); high enough: both. A click opens it big
const DICE_LOW = 48, DICE_BOTH = 96;
function fitDice() {
  const b = document.querySelector('.side-chart'), col = b && b.closest('.panel-col'); if (!b) return; b.classList.remove('flat', 'both', 'bare');
  const h = b.querySelector('.plot').getBoundingClientRect().height; if (!b.getClientRects().length) return;
  if (h >= DICE_BOTH) b.classList.add('both'); else if (h < DICE_LOW) { b.classList.add('flat'); if (col && col.scrollHeight > col.clientHeight + 1) b.classList.add('bare'); }
}
// The dice part of the Stats sheet (its own Dice button is gone: Tim 2026-12-31, "Remove the dice button entirely,
// because if dice can be shown, they will be on the right side"): the dice chart, the dots table, everyone's cards and
// the Card counting switch; kept current by render() while open. Since the groups (2026-12-31) the dice chart is the Dice
// group's graph (js/stats.js), the cards are under Overview and the dots table under Income (css/stats.css shows them).
function diceLiveHTML(c) {
  return `<div class="dl-cards"><div class="cap">Everyone's cards</div>${handsHTML(c)}${lever('count', 'Card counting')}</div>${allowed('table') ? `<div class="dl-dots"><div class="cap">Dots per resource</div>${dotsHTML(c)}</div>` : ''}`;
}
// game stats: groups, one graph, one table (js/stats.js), from the public view
// The live chart and this sheet show the same measure (Tim 2026-12-17: "if you go into the graph and change the
// category of what it's graphing it should change on the mini board aswell"): Stats opens on the live chart's measure,
// and a row tapped here becomes the "Live chart" setting, unless that is Off (it stays Off).
function statsSheet(c, dice = true) {
  const ST = window.CatanStats; if (!ST) return;
  if (liveKey()) ST.setPick(liveKey());
  const x = c.g.x, city = x ? xList(c.g, 'cityName') : [];
  const o = { res: r => RES_NAME[r], resIcon, off: x ? xList(c.g, 'seatOff') : [], city: city.length ? city : null, chart: allowed('chart') ? chartHTML : null, extra: dice ? `<div id="diceLive">${diceLiveHTML(c)}</div>` : '',
    favs: liveFavs(), onStar: liveStar,
    onPick: k => { if (!liveKey() || S.liveChart === k || S.liveChart === 'cycle') return; S.liveChart = k; saveSettings(); liveChart(current()); } };
  openSheet(`<div class="sheet-h"><span class="h">Stats this game</span><button class="btn sm ghost" data-close>Close</button></div>${ST.sheetHTML(c.g, c.seat, colorOf, resIcon, o)}`, sh => {
    sh.querySelectorAll('[data-lever]').forEach(sw => sw.addEventListener('change', () => setSetting(sw.dataset.lever, sw.checked))); // after a change render() draws and binds it again
    ST.mount(sh, c.g, c.seat, colorOf, o);
  });
}
// Live chart (Tim 2026-12-17: "show one of the graphs in the top left cornor in small and have it constantly be
// live while you play", then "the top left of the entire screen ... as big as it can go above the opponents score
// boards"): a small copy of a Stats chart while a game is on screen; where it sits: livePlace(). Measure picked in
// Settings (Off = none). Public numbers only, like the Stats sheet, and shown wherever the Stats button is
// (benchmark too). Redrawn only when something it shows changed. Tap: the Stats sheet on that measure.
// body.lc-on (chart in the top bar): CSS hides the logo, title and version.
// Cycle (Tim 2027-01-01: "automatically cycled between interesting graphs, or maybe if the user favorited specific things"): a new one
// every 12 s, from the starred rows of the Stats sheet, or from LIVE_SET without stars; one in which nothing differs yet is skipped.
const LIVE_SET = ['vp', 'got', 'robber', 'hand', 'share', 'lead'], liveIs = k => !!window.CatanStats && window.CatanStats.MEASURES.some(m => m[0] === k), liveFavs = () => (Array.isArray(S.liveFavs) ? S.liveFavs.filter(liveIs) : []);
let liveNow = null;
function liveList() {
  const L = liveFavs().length ? liveFavs() : LIVE_SET, c = current(), g = c && c.g; if (!g || !g.hist || !g.hist.length) return L;
  const M = L.filter(k => { const D = window.CatanStats.miniData(g, k); return new Set(D.at.flatMap(row => D.order.map(p => row[p]))).size > 1; }); return M.length ? M : L.slice(0, 1);
}
const liveKey = () => { if (S.liveChart !== 'cycle') return liveIs(S.liveChart) ? S.liveChart : null; if (!window.CatanStats) return null; if (!liveNow || !(liveFavs().length ? liveFavs() : LIVE_SET).includes(liveNow)) liveNow = liveList()[0]; return liveNow; };
setInterval(() => { const el = $('#liveChart'), c = current(); if (S.liveChart !== 'cycle' || document.hidden || !el || el.hidden || !c || !$('#sheet').hidden) return; const L = liveList(); liveNow = L[(L.indexOf(liveNow) + 1) % L.length]; liveChart(c); }, S.speed === 'test' ? 500 : 12000);
// a star on a row of the Stats sheet; the first one turns cycling on (not when the live chart is Off)
function liveStar(k) { const L = liveFavs(); S.liveFavs = L.includes(k) ? L.filter(q => q !== k) : L.concat(k); if (S.liveChart !== 'off' && S.liveFavs.length) { S.liveChart = 'cycle'; liveNow = S.liveFavs.includes(k) ? k : null; } saveSettings(); liveChart(current()); return S.liveFavs; }
function liveHide() { const el = $('#liveChart'); if (el) el.hidden = true; document.body.classList.remove('lc-on'); }
function liveChart(c) {
  let el = $('#liveChart'); const ST = window.CatanStats, k = liveKey();
  const show = !!c && !!k && !!(c.g.hist && c.g.hist.length);
  if (!el) {
    if (!show) return;
    el = document.createElement('button'); el.type = 'button'; el.id = 'liveChart'; el.className = 'live-chart';
    el.addEventListener('click', () => { const d = current(), kk = liveKey(); if (!d || !kk) return; ST.setPick(kk); statsSheet(d); });
    $('#backBtn').after(el);
  }
  el.hidden = !show; if (!show) { document.body.classList.remove('lc-on'); return; }
  const key = [k, c.seat, c.g.logN, c.g.hist.length, c.g.phase, c.g.n].join();
  if (el.dataset.key !== key) {
    el.dataset.key = key;
    el.innerHTML = ST.miniHTML(c.g, c.seat, colorOf, k);
    el.setAttribute('aria-label', `${ST.label(k)} chart: open Stats`);
  }
  const n = c.g.players.filter(P => P.kind !== 'none').length; el.dataset.n = n; el.style.setProperty('--lc-rows', n > 4 ? 3 : n); // phone top bar: one under the other, 5-6 players in two columns
  livePlace();
}
// Where the live chart goes. On the laptop table the opponents' boxes stand at the bottom of the column left of the
// board and the chart takes the room over them (Tim 2026-12-31: "if you have more space on the left side ... move the
// opponent's boxes down and then make the stats graph bigger aswell, but not to the point where it covers the board").
// It is absolute in #playView, so nothing else moves; as wide as the column plus whatever is empty beside the board's
// own box (so a zoomed board isn't covered either), and 1.2 times as tall as wide at most (1.6 with only the column).
// Too little room there (< 80 px, e.g. 6 players on a short screen), the phone, or no column: the top bar.
function livePlace() {
  const el = $('#liveChart'); if (!el || el.hidden) return;
  const pv = $('#playView'), seats = $('#seats'), first = seats && !seats.hidden ? seats.querySelector('.opp') : null;
  let box = null;
  if (first && wideTable() && document.body.classList.contains('at-table') && getComputedStyle(seats).flexDirection === 'column') {
    const P = pv.getBoundingClientRect(), s = seats.getBoundingClientRect(), f = first.getBoundingClientRect();
    const top = s.top - P.top + 10, bot = f.top - P.top - 14; // 14: clear of the Longest road / Largest army tags
    const avail = Math.floor(bot - top);
    if (avail >= 80) {
      const room = Math.max(s.width, $('#boardWrap').getBoundingClientRect().left - s.left - 8), h = Math.min(avail, Math.round(Math.max(s.width * 1.6, room * 1.2)));
      box = { l: s.left - P.left, t: top, w: Math.floor(Math.min(room, Math.max(s.width, h * 1.6))), h };
    }
  }
  if (box) {
    if (el.parentNode !== pv) pv.append(el);
    el.classList.add('lc-side'); document.body.classList.remove('lc-on');
    el.style.setProperty('--lc-fs', Math.max(10, Math.min(18, Math.floor((box.h - 14) / el.dataset.n) - 2)) + 'px'); // one value per line, all in the box's height
    Object.assign(el.style, { left: box.l + 'px', top: box.t + 'px', width: box.w + 'px', height: box.h + 'px' });
  } else {
    if (el.previousElementSibling !== $('#backBtn')) $('#backBtn').after(el);
    el.classList.remove('lc-side'); document.body.classList.add('lc-on');
    Object.assign(el.style, { left: '', top: '', width: '', height: '' });
  }
}
// What just happened, always in full (Tim: nothing ambiguous): its box keeps one height, so the panel never jumps; the text
// wraps in it, and a long one (several cards at once, a raid) gets smaller until it fits.
function fitLast() {
  document.querySelectorAll('#panel .last.fit').forEach(el => {
    const s = el.firstElementChild; el.style.fontSize = el.style.lineHeight = '';
    for (let f = parseFloat(getComputedStyle(el).fontSize); f > 10 && (s.offsetHeight > el.clientHeight - 2 || s.offsetWidth > el.clientWidth); ) { el.style.fontSize = (f -= .5) + 'px'; if (f <= 11) el.style.lineHeight = '1'; }
  });
}
// the table's recent events, for the full log sheet
function feedLines(c, n) {
  const { g, seat } = c;
  return g.log.slice().reverse().map(e => ({ e, s: describe(g, e, seat) })).filter(x => x.s).slice(0, n)
    .map(x => `<li><i class="pc" style="background:${colorOf(x.e.p)}"></i>${esc(x.s)}</li>`).join('');
}
// phone: tap the last-move line to see what everyone did lately
function feedSheet(c) {
  openSheet(`<div class="sheet-h"><span class="h">Table</span><button class="btn sm ghost" data-close>Close</button></div><ul class="feed">${feedLines(c, 30)}</ul>`);
}
// everyone's cards, redrawn from the game state on every render: your own hand by kind; other
// players' hands are secret in the shared state, so they show only their card count
function handsHTML(c) {
  const { g, seat } = c;
  const order = [seat, ...g.players.map((_, i) => i).filter(i => i !== seat && g.players[i].kind !== 'none')];
  return `<ul class="hands">${order.map(i => {
    const P = g.players[i], known = Array.isArray(P.res);
    const cells = known ? P.res.map((n, r) => `<span class="hc${n ? '' : ' zero'}" aria-label="${RES_NAME[r]} ${n}">${resIcon(r)}<b>${n}</b></span>`).join('')
      : `<span class="hc" aria-label="${P.res} cards"><i class="ic-card"></i><b>${P.res}</b></span>`;
    const road = `<span class="hc hrd" title="Longest consecutive road" aria-label="Longest road ${(g.roadLen || [])[i] || 0}"><i class="ic-road"></i><b>${(g.roadLen || [])[i] || 0}</b></span>`;
    return `<li><i class="pc" style="background:${colorOf(i)}"></i><span class="hn">${esc(P.name)}</span>${cells}${road}</li>`;
  }).join('')}</ul>`;
}
// dots (probability points) per resource: the board's totals, then each player's from their towns
// (a city counts twice); the robber's tile counts too. Weighted on: player dots × weight, Table row shows
// weights (with Mine: the viewer's own weights).
function dotsHTML(c, cards) {
  const { g, seat } = c;
  const tot = [0, 0, 0, 0, 0];
  g.hexRes.forEach((r, h) => { if (r >= 0) tot[r] += E.pips(g.hexNum[h]); });
  const w = weightsFor(g, seat);
  // Cities and Knights: cloth, coin and paper get their own columns; each is as scarce as the tile it comes from
  const cols = [0, 1, 2, 3, 4], from = cols.slice(); if (g.x && g.x.ck) E.kinds(g).forEach((k, i) => { if (/^(cloth|coin|paper)$/.test(k)) { cols.push(i); from[i] = { cloth: 2, coin: 4, paper: 0 }[k]; } });
  const pl = g.players.map(() => E.kinds(g).map(() => 0));
  g.vOwner.forEach((o, v) => {
    if (o < 0) return;
    G.V[v].hexes.forEach(h => { const r = g.hexRes[h], n = E.pips(g.hexNum[h]); if (r < 0) return;
      if (cols.length > 5) E.yields(g, h, v).forEach((y, k) => { pl[o][k] += n * y; });
      else pl[o][r] += n * (g.x ? E.yields(g, h, v).reduce((a, b) => a + b, 0) : g.vLevel[v] === 2 ? 2 : 1); });
  });
  // same look as In-person play's table: Weighted switch, icon header, bold Table row, then a row per
  // player (colour dot + towns) with grey zeros and a bold "all"; online adds a cards-held column
  const val = (i, r) => (w ? pl[i][r] * w[W.RES[from[r]]] : pl[i][r]), more = cols.slice(5);
  const cell = (x, cls = '') => `<span class="dc${x ? '' : ' zero'}${cls}">${W.fmt(x)}</span>`;
  const towns = g.players.map(() => 0); g.vOwner.forEach(o => { if (o >= 0) towns[o]++; });
  const held = i => { const r = g.players[i].res; return Array.isArray(r) ? r.reduce((a, b) => a + b, 0) : r; };
  const head = `<div class="dr dh"><span></span>${cols.map(r => `<span class="dc" title="${RES_NAME[r]}">${resIcon(r)}</span>`).join('')}<span class="dc lab">all</span>${cards ? '<span class="dc lab" title="cards in hand"><i class="ic-card"></i></span>' : ''}</div>`;
  const table = `<div class="dr dt"><span class="dn">Table</span>${tot.map((n, r) => (w ? `<span class="dc">×${W.fmt(w[W.RES[r]])}</span>` : cell(n))).join('')}${more.map(() => '<span></span>').join('')}${cell(tot.reduce((a, b) => a + b, 0))}${cards ? '<span></span>' : ''}</div>`;
  // what's left in the game (Tim 2026-12-03): resource cards in the bank (19 each, 24 at 5–6) and, in the
  // cards column, development cards left in the deck. Counts of cards, not dots, so the row is set apart.
  const bk = Array.isArray(g.bank) ? cols.map(r => g.bank[r]) : []; // other expansions' own kinds have no column here
  const deckLeft = typeof g.deck === 'number' ? g.deck : (g.deck || []).length, noDeck = g.x && xList(g, 'seatOff').includes('dev'); // an expansion without development cards: no count
  const bank = Array.isArray(g.bank) ? `<div class="dr db" title="Cards left in the bank${cards && !noDeck ? ' · development cards left' : ''}"><span class="dn">Bank</span>${bk.map(n => `<span class="dc${n ? '' : ' zero'}${n && n <= 3 ? ' low' : ''}">${n}</span>`).join('')}<span class="dc all">${bk.reduce((a, b) => a + b, 0)}</span>${cards ? noDeck ? '<span></span>' : `<span class="dc cards" title="Development cards left">${deckLeft}<i class="ic-dev"></i></span>` : ''}</div>` : '';
  const order = [seat, ...g.players.map((_, i) => i).filter(i => i !== seat && g.players[i].kind !== 'none')];
  const rows = order.map(i => {
    const vs = cols.map(r => val(i, r));
    return `<div class="dr"><span class="dn" title="${esc(g.players[i].name)}"><i class="pc" style="background:${colorOf(i)}"></i><small>${towns[i]}</small></span>${vs.map(x => cell(x)).join('')}${cell(vs.reduce((a, b) => a + b, 0), ' all')}${cards ? `<span class="dc cards" aria-label="cards in hand">${held(i)}</span>` : ''}</div>`;
  }).join('');
  return `<div class="dots${cards ? ' wc' : ''}${w ? ' wt' : ''}${more.length ? ' k8' : ''}"><div class="dw">${lever('spotOdds', 'Odds')}${wLevers()}</div>${head}${table}${rows}${bank}</div>`;
}
// laptop side boxes can be folded to a one-line bar (Tim 2026-12-03: "allow the table or the dice chart to be
// minimized on the side menu"); remembered on this device
const sideMin = k => { try { return !!JSON.parse(localStorage.getItem('catan.sideMin') || '{}')[k]; } catch (e) { return false; } };
function toggleSideMin(k) { try { const m = JSON.parse(localStorage.getItem('catan.sideMin') || '{}'); m[k] = !m[k]; localStorage.setItem('catan.sideMin', JSON.stringify(m)); } catch (e) {} }
const minBtn = (k, label, min) => `<button class="side-tg" data-min="${k}" aria-expanded="${!min}" aria-label="${min ? 'Show' : 'Hide'} ${label}" title="${min ? 'Show' : 'Hide'}">${min ? '▸' : '–'}</button>`;
// laptop column under the action panel: dots table, then the dice chart, which takes whatever height is
// left so the column never scrolls. The history box is gone (Tim 2026-11-24: "I don't think the table
// with past history is necessary"); the one-line latest event in the panel still opens the full log.
function sideHTML(c) {
  const { g } = c;
  const mT = sideMin('table'), mC = sideMin('chart');
  return (allowed('table') ? (mT ? `<div class="phase side-only side-min" id="dotsBox"><span class="cap">Table</span>${minBtn('table', 'table', true)}</div>`
      : `<div class="phase side-only side-box${mC || !allowed('chart') ? ' side-grow' : g.n >= 5 ? ' tight' : ''}" id="dotsBox">${minBtn('table', 'table', false)}${dotsHTML(c, true)}</div>`) : '')
    + (allowed('chart') ? (mC ? `<div class="phase side-only side-min sc-min"><span class="cap">Dice this game</span>${minBtn('chart', 'dice chart', true)}</div>`
      : `<div class="phase side-only side-chart side-box">${minBtn('chart', 'dice chart', false)}<div class="cap">Dice this game</div>${chartHTML(g)}<div class="dice-sum">${diceSum(g)}</div></div>`) : '');
}

// ------------------------------------------------------------ settings
function strengthTable() {
  const rows = window.CATAN_STRENGTH || [];
  return `<table class="str"><tr><th>Table</th><th>Games</th><th>Wins</th></tr>${rows.map(r => `<tr><td>${esc(r[0])}</td><td class="num">${r[1]}</td><td class="num">${esc(r[2])}</td></tr>`).join('')}</table>`;
}
// a row of choices for one setting; whoever draws it wires [data-set] [data-v] to setSetting
const setSeg = (key, opts) => `<div class="seg" data-set="${key}">${opts.map(([v, l]) => `<button aria-pressed="${S[key] === v}" data-v="${v}">${l}</button>`).join('')}</div>`;
function settingsPanel() {
  return `<div class="settings">
    <div class="phase"><div class="head"><span class="h">Game</span></div>
      ${lookBtn('set-row')}
      <div class="set-row"><span class="grow">Computer speed</span>${setSeg('speed', [['normal', 'Normal'], ['fast', 'Fast']])}</div>
      <div class="set-row set-col"><span class="grow">Wait for me<span class="sub">What stays on screen until you tap OK. Big moments: attacks, and anything done to you.</span></span>${setSeg('wait', WAITS)}</div>
      <div class="set-row togs">${[['id="oddsSw"', 'Spot odds', S.spotOdds, 'odds'], ['id="oddsAllSw"', 'Red odds', S.oddsAll, 'oddsAll'], ['data-sw="weighted"', 'Weighted', S.weighted, 'weighted'], ['data-sw="mine"', 'Mine', S.mine, 'mine'], ['data-sw="advisor"', 'Advisor', S.advisor, 'advisor'], ['data-sw="count"', 'Card counting', S.count, 'count']].map(([at, l, v, w]) => `<span>${tog(at, l, v)}${why(w)}</span>`).join('')}</div>
      ${togRow('data-sw="autoWant"', 'Auto-preference', S.autoWant, 'Offers to you are shown only if they give a resource you don\'t have or need more of to build or buy something; the rest are declined. ☆ marks those cards. Adds to your own ★ picks.')}
      ${togRow('data-sw="easyTrade"', 'Easy trade', S.easyTrade, 'Trade from your cards: tap ⇄ (players) or 4:1 (bank), tap what you give, "for", tap what you want, then offer.')}
      <div class="set-row"><span class="grow">Live chart<span class="sub">Small chart on the board. Tap it for Stats.</span></span><select class="inp" id="lcSel" aria-label="Live chart"><option value="off" ${liveKey() ? '' : 'selected'}>Off</option><option value="cycle" ${S.liveChart === 'cycle' ? 'selected' : ''}>Cycle</option>${(window.CatanStats ? window.CatanStats.MEASURES : []).map(([k, l]) => `<option value="${k}" ${S.liveChart === k ? 'selected' : ''}>${l}</option>`).join('')}</select></div>
    </div>
    <div class="phase"><div class="head"><span class="h">House rules</span></div>
      ${xOff('friendly') ? '' : togRow('data-sw="friendly"', 'Friendly robber', S.friendly, 'Robber can\'t touch a player on 2 points or fewer.')}
      ${xOff('balanced') ? '' : togRow('data-sw="balanced"', 'Balanced board', S.balanced, 'Same numbers and same resources never touch.')}
      ${xOff('spread') ? '' : togRow('data-sw="spread"', 'Spread resources', S.spread, 'No 3 or more of one resource touching.')}
      ${xVp() != null ? '' : `<div class="set-row"><span class="grow">Points to win<span class="sub">10 is standard; fewer is a shorter game.</span></span><select class="inp" id="vpSel" style="padding-right:28px" aria-label="Points to win">${[8, 9, 10, 11, 12, 13].map(k => `<option value="${k}" ${S.vp === k ? 'selected' : ''}>${k}</option>`).join('')}</select></div>`}
      ${xOff('trade') ? '' : `<div class="set-row"><span class="grow">Trading<span class="sub">${tradeNow()[2]}</span></span><select class="inp" id="tradeSel" style="padding-right:28px" aria-label="Trading">${TRADES.map(([k, l]) => `<option value="${k}" ${tradeNow()[0] === k ? 'selected' : ''}>${l}</option>`).join('')}</select></div>`}
      <div class="small muted" style="margin-top:6px">New games use these. Computers play by them too.</div>
    </div>
    <div class="phase"><div class="head"><span class="h">Sound &amp; effects</span></div><div id="fxSet"></div></div>
    <div class="phase"><div class="head"><span class="h">How strong are the computers?</span></div>${strengthTable()}<div class="small muted" style="margin-top:6px">Computer-only games in node, seats rotated. A fair share is 33% at a 3-player table, 25% at 4.</div></div>
  </div>`;
}

// ------------------------------------------------------------ render
function render() {
  if (app.price && !askedMe(current())) closeSheet(); // the ask is over while you were naming a price
  renderMain(); updateBack(); ntDraw();
}
// Trade preferences (Tim 2026-12-03): the resources you want, per seat on this device for this game.
// An offer to you that gives you none of them is declined for you and never shown.
// Auto-preference (Settings; Tim 2026-12-03: "only shows offers for resources that you either don't have, or
// need more of to buy something"): a kind counts when you hold fewer than some build you can still make needs
// (road, town, city, card; builds with no pieces / no cards left don't count). Added to your own picks.
const pickedWants = seat => (app.wants && app.wants[seat]) || RES.map(() => false);
function autoWants(g, seat) {
  const P = g && g.players[seat];
  if (!S.autoWant || !P || !Array.isArray(P.res)) return RES.map(() => false);
  const deck = typeof g.deck === 'number' ? g.deck : (g.deck || []).length;
  const cost = k => E.costOf(g, seat, k), builds = [[cost('road'), E.roadsLeft(g, seat)], [cost('settle'), E.settlesLeft(g, seat)], [cost('city'), E.citiesLeft(g, seat)], [cost('dev'), deck]].filter(([, left]) => left > 0);
  return P.res.map((n, r) => n === 0 || builds.some(([cost]) => n < cost[r]));
}
const wantsOf = (seat, g) => { const p = pickedWants(seat), a = autoWants(g, seat); return p.map((x, r) => x || a[r]); };
// filter is on when you picked any kind, or Auto-preference is on (then even "needs nothing" declines all)
const wantsOn = (seat, g) => pickedWants(seat).some(Boolean) || (!!S.autoWant && !!g && Array.isArray(g.players[seat].res));
// Block (Tim 2026-12-03: "a "block" button by each opponent where you can auto decline any trade offers from
// them no matter what"): per viewing seat, this game, memory only
const isBlocked = (seat, p) => !!(app.blocked && app.blocked[seat] && app.blocked[seat][p]);
const filtered = (g, seat, o) => isBlocked(seat, o.from) || (wantsOn(seat, g) && !o.ask && !o.gx && !o.give.some((n, r) => n && wantsOf(seat, g)[r]));
// is an offer waiting on this seat that should be declined for it?
const mustDecline = c => { const { g, seat } = c, o = g.offer; return !!o && g.phase === 'trade' && o.stage === 'ask' && o.from !== seat && c.toAct.includes(seat) && app.coverFor < 0 && filtered(g, seat, o); };
// Tim 2026-12-03: "make sure the game just continues and doesn't wait on you for anything on an auto-decline".
// Runs on every render whatever tab is open (render() calls it first), and keeps retrying every 1.2 s while
// the offer still waits on you (an online send in flight or a busy moment used to drop the one try).
function autoDecline(c) {
  if (!c || !mustDecline(c)) return;
  const o = c.g.offer, key = `${c.g.log.length}:${o.from}:${o.give}:${o.get}`, now = Date.now();
  if (app.autoNo && app.autoNo.key === key && now - app.autoNo.t < 1200) return;
  app.autoNo = { key, t: now };
  setTimeout(() => {
    const d = current(); if (!d || !mustDecline(d)) return;
    act({ t: 'answer', yes: false }); // online with a send in flight, act() skips it; the retry below catches it
    clearTimeout(app.autoNoTimer); app.autoNoTimer = setTimeout(() => autoDecline(current()), 1300);
  }, 0);
}
// Laptop: the hand may reach left into the board column's empty bottom-right corner, but must stay clear of
// the hex frame (flat-top hex: its right side slants out from the bottom edge to the right point). Caps #mine's
// width so its top-left corner keeps 14 px from that slant; cards then shrink to fit (CSS flex).
function fitHand() {
  const m = $('#mine'), fr = document.querySelector('#board .frame');
  if (!m) return;
  m.style.maxWidth = '';
  if (m.hidden || !fr || !document.body.classList.contains('at-table') || getComputedStyle(m).gridColumnStart === 'auto' || innerWidth < 900) return;
  const panel = $('#panel').getBoundingClientRect();
  for (let pass = 0; pass < 2; pass++) {
    const f = fr.getBoundingClientRect(), r = m.getBoundingClientRect();
    const W = f.width, H = f.height, cx = f.left + W / 2;
    const d = f.bottom - r.top; // how far the hand's top reaches up into the frame's height
    let edge = GI.poly ? (d > 0 ? f.right : -Infinity) : d <= 0 ? -Infinity : cx + W / 4 + (W / 4) * Math.min(1, d / (H / 2));
    if (d > 0 && r.top < f.top) edge = f.right; // hand taller than the frame's lower half: keep right of it
    const cap = Math.max(panel.width, r.right - (edge + 14));
    m.style.maxWidth = Math.floor(cap) + 'px';
  }
}
// same test as the CSS laptop layout (@media (min-width: 900px) and (min-height: 501px))
const wideTable = () => matchMedia('(min-width: 900px) and (min-height: 501px)').matches;
let wasWide = null;
addEventListener('resize', () => { try { const w = wideTable(); if (wasWide !== null && w !== wasWide && app.tab === 'play') render(); wasWide = w; fitHand(); livePlace(); fitLast(); if (app.tab === 'play' && current()) keepPanel(current()); fitDice(); ntDraw(); } catch (e) {} });
function renderMain() {
  try { autoDecline(current()); } catch (e) {} // before the tab checks: also when Settings or In-person is open
  document.body.dataset.tab = app.tab; document.body.dataset.x = themeKey();
  liveHide(); $('#statsSlot').innerHTML = $('#quitSlot').innerHTML = ''; // shown again below, at a game's table only
  const page = ['home', 'maps', 'menu', 'bench', 'series', 'stats'].includes(app.tab);
  $('#playView').hidden = !['play', 'online', 'review'].includes(app.tab);
  $('#trackerView').hidden = app.tab !== 'tracker';
  $('#settingsView').hidden = app.tab !== 'settings';
  $('#pageView').hidden = !page;
  if (app.tab !== 'play' && app.tab !== 'review') document.body.classList.remove('at-table', 'game-over', 'finale');
  // location.replace, not src: loading the frame must not add a browser-history step (Back would only empty the frame)
  if (app.tab === 'tracker') { const f = $('#trackerFrame'); if (!f.dataset.on) { f.dataset.on = '1'; f.contentWindow.location.replace(new URL(`tracker.html?v=29&x=${encodeURIComponent(xPicked().join('+'))}`, location.href).href); } else f.contentWindow.postMessage({ catanTracker: 'game', x: xPicked().join('+') }, '*'); return; }
  if (app.tab === 'settings') { renderSettings(); return; }
  if (page) { renderPage(); return; }
  if (app.tab === 'review') { renderReview(); return; }
  // Online section: the join box and making a room, unless a room is already open (then the room shows)
  const c = app.tab === 'online' && !app.net ? null : current();
  const lobby = app.net && (app.net.status === 'lobby' || app.net.status === 'joining');
  app.xg = c && !lobby ? !!c.g.x : xPicked().length > 0; // an expansion game: no Advisor (it knows only the base game)
  app.allow = c && !lobby ? (c.g.rules && c.g.rules.assists) || null : S.assists; // the game's allowed helpers (new-game panel: yours)
  document.body.classList.toggle('at-table', !!c && !lobby);
  // the winning play stays on the normal table for a few seconds before the end screen
  // (Tim 2026-11-25: "it instantly ends and zooms out really far ... slowed down and made the last play a little more dramatic")
  const over = !!c && !lobby && c.g.phase === 'over';
  const winE = over && app.logN > 0 && c.g.log.find(e => e.k === 'win' && e.n > app.logN);
  if (winE && S.speed !== 'test') {
    const ms = S.speed === 'fast' ? FINALE_FAST : FINALE_MS;
    app.finale = { p: winE.p, until: Date.now() + ms };
    clearTimeout(app.finaleTimer); app.finaleTimer = setTimeout(() => { if (app.tab === 'play') render(); }, ms + 20);
  }
  const ending = over && app.finale && app.finale.p === c.g.winner && Date.now() < app.finale.until;
  document.body.classList.toggle('game-over', over && !ending);
  document.body.classList.toggle('finale', !!ending);
  if (!c || lobby) {
    const demo = demoBoard();
    useGeo(demo); drawStatic(demo); $('#live').innerHTML = (demo.x ? xLayer({ g: demo, seat: -1, toAct: [], online: false }, 'under') + xLayer({ g: demo, seat: -1, toAct: [], online: false }, 'over') : '') + previewOdds(demo);
    $('#seats').hidden = true; $('#mine').hidden = true;
    const xWait = !lobby && !app.bench && !app.setup && xSaved(savedLocal()); // a saved expansion game whose files aren't here yet
    $('#panel').innerHTML = lobby ? lobbyPanel() : xWait && app.tab === 'play' ? xWaitPanel() : app.tab === 'online' ? onlineBox() + newGamePanel() : newGamePanel();
    bindPanel(); return;
  }
  drawStatic(c.g);
  const dl = $('#diceLive'); if (dl && !$('#sheet').hidden) { dl.innerHTML = diceLiveHTML(c); window.CatanStats.refresh(c.g, c.seat); }
  const cl = $('#ccLive'); if (cl && !$('#sheet').hidden) { const h = ccSheetHTML(c, +cl.dataset.p); if (h) cl.innerHTML = h; }
  drawLive(c);
  $('#seats').hidden = false; $('#seats').innerHTML = seatsHTML(c); $('#seats').classList.toggle('many', c.g.n >= 5);
  liveChart(c); // after the opponents' boxes: on the laptop it sits in the room above them
  const noHand = app.coverFor >= 0 || (over && !ending); // the end screen needs the room for the scores
  $('#mine').hidden = noHand; $('#mine').innerHTML = noHand ? '' : mineHTML(c);
  $('#mine').classList.toggle('won', !!ending && c.g.winner === c.seat);
  fitHand();
  $('#panel').innerHTML = app.coverFor >= 0 ? `<div class="phase cover"><div class="h">Pass to ${esc(c.g.players[app.coverFor].name)}</div><button class="btn primary block" id="readyBtn" style="margin-top:10px">I'm ${esc(c.g.players[app.coverFor].name)}</button></div>` : ending ? finaleHTML(c) : panelHTML(c);
  if (app.coverFor < 0) $('#panel').insertAdjacentHTML('beforeend', sideHTML(c));
  // Stats at the upper left by the live chart, Quit (Leave online) at the upper right (Tim 2026-12-31); the end panel
  // has its own Stats and New game. The room code, benchmark count or expansion stays under the panel, as text.
  const bar = c.online && !ending ? 'Room ' + esc(app.net.code) : over ? '' : app.bench ? `Benchmark ${app.bench.deal - (Math.ceil(app.bench.deal / BN.N) - 1) * BN.N}/${BN.N}` : c.g.x ? esc(xNames(c.g.x.on)) : '';
  if (bar) $('#panel').insertAdjacentHTML('beforeend', `<div class="row netbar small muted"><span class="grow">${bar}</span></div>`);
  livePlace(); // again: that line lifts the opponents' boxes on the laptop
  fitLast(); if (!ending) keepPanel(c); fitDice();
  if (!over) $('#statsSlot').innerHTML = '<button class="btn sm ghost" id="statsBtn">Stats</button><button class="btn sm ghost gd-btn gd-lap" data-why="guide">Guide</button>';
  $('#quitSlot').innerHTML = c.online && !ending ? '<button class="btn sm ghost" id="leaveBtn">Leave</button>' : over ? '' : '<button class="btn sm ghost" id="quitBtn">Quit<span class="q-game">&nbsp;game</span></button>';
  document.querySelectorAll('#dice .tbl-die').forEach(d => TABLE.die(d, +d.dataset.v));
  bindPanel();
  fxStep(c); // after the panel and seats are drawn: the dice sit over the new panel, cards fly to the new seats
}
let demoCache = null;
// shown behind the new-game panel: the exact board Start will deal (same seed), so a random board can be
// looked at and re-dealt by tapping "Random board" again (Tim 2026-11-25: "be able to be clicked again to
// randomize the board again easily if you don't like the current setup")
const newBoardSeed = () => ((Math.random() * 4294967296) >>> 0) || 1;
app.boardSeed = newBoardSeed();
const shownLayout = () => { const d = demoBoard(); return d.x ? { seed: app.boardSeed } : { res: d.hexRes.slice(), nums: d.hexNum.slice(), ports: d.ports.map(p => p.type) }; };
function demoBoard() {
  xTry(xPicked());
  const n = seatsN(), r = gameRules(), key = [app.boardSeed, n >= 5, r.board, r.balanced, r.spread, r.x ? n + JSON.stringify([r.x, r.vp]) : ''].join();
  if (r.x && !(demoCache && demoCache.key === key)) {
    try { demoCache = E.newGame(Array.from({ length: n }, () => ({})), Object.assign(r, { layout: { seed: app.boardSeed } }), app.boardSeed); demoCache.key = key; } // the same number of players: it can change the map
    catch (err) { delete r.x; delete r.layout; r.vp = S.vp; if (app.xErr !== err.message) { app.xErr = err.message; toast(err.message); } } // these can't be played together: the plain board
  }
  if (!demoCache || demoCache.key !== key) { demoCache = E.newGame(Array.from({ length: n >= 5 ? 5 : 3 }, () => ({})), r, app.boardSeed); demoCache.key = key; }
  return demoCache;
}
function renderSettings() {
  $('#settingsView').innerHTML = settingsPanel();
  FX.renderSettings($('#fxSet')); fxButtons($('#fxSet'));
  document.querySelectorAll('[data-set] [data-v]').forEach(b => b.addEventListener('click', () => setSetting(b.closest('[data-set]').dataset.set, b.dataset.v)));
  $('#settingsView [data-looks]').addEventListener('click', lookSheet);
  $('#oddsSw').addEventListener('change', e => setSetting('spotOdds', e.target.checked));
  $('#oddsAllSw').addEventListener('change', e => setSetting('oddsAll', e.target.checked));
  document.querySelectorAll('[data-sw]').forEach(sw => sw.addEventListener('change', () => setSetting(sw.dataset.sw, sw.checked)));
  if ($('#vpSel')) $('#vpSel').addEventListener('change', e => setSetting('vp', +e.target.value));
  if ($('#tradeSel')) $('#tradeSel').addEventListener('change', e => setSetting('trade', e.target.value));
  $('#lcSel').addEventListener('change', e => setSetting('liveChart', e.target.value));
}
function bindPanel() {
  const on = (sel, f) => document.querySelectorAll(sel).forEach(b => b.addEventListener('click', e => f(b, e)));
  bindXPicker(on);
  on('#nPl [data-n]', b => { S.n = +b.dataset.n; saveSettings(); render(); });
  on('[data-tab-go]', b => { goTab(b.dataset.tabGo, true); const at = b.dataset.to && $('#' + b.dataset.to); if (at) at.scrollIntoView({ block: 'center' }); });
  on('[data-assist]', b => { const k = b.dataset.assist; S.assists = Object.assign({}, S.assists); if (S.assists[k] === false) delete S.assists[k]; else S.assists[k] = false; saveSettings(); render(); });
  on('#boardSeg [data-board]', b => {
    // 5-6 players ("big"): always a random board, every tap re-deals (Tim 2026-12-03); S.board (3-4p choice) stays
    if (b.dataset.board === 'big' || (b.dataset.board === 'random' && S.board === 'random')) { app.boardSeed = newBoardSeed(); FX.play('shuffle'); }
    if (b.dataset.board !== 'big') { S.board = b.dataset.board; saveSettings(); }
    render();
  });
  document.querySelectorAll('[data-seat]').forEach(sel => sel.addEventListener('change', () => { S.seats[+sel.dataset.seat] = sel.value; saveSettings(); render(); }));
  document.querySelectorAll('[data-lever]').forEach(sw => sw.addEventListener('change', () => setSetting(sw.dataset.lever, sw.checked)));
  on('#startBtn', startGame);
  on('#joinBtn', joinRoom);
  const nmEl = $('#netName'); if (nmEl) nmEl.addEventListener('change', () => { S.netName = nmEl.value.trim().slice(0, 20); saveSettings(); });
  on('#netStart', async b => { b.disabled = true; const r = await window.CatanNet.start(); if (!r.ok) { toast(r.message); b.disabled = false; } });
  on('#leaveBtn', async () => { if (PF && !(await PF.confirmQuit('online'))) return; if (PF) PF.abandon('online'); leaveRoom(); });
  on('[data-cc]', b => ccSheet(+b.dataset.cc));
  on('#rollBtn', () => act({ t: 'roll' }));
  on('#endBtn', endTurn);
  on('#tradeBtn', () => { app.bankGive = -1; tradeSheet(); });
  // Easy trade steps
  on('[data-etgo]', b => { app.et = { kind: b.dataset.etgo, step: 'give', give: zero(), get: zero() }; app.mode = null; render(); });
  on('[data-etx]', () => { app.et = null; render(); });
  on('[data-block]', (b, e) => { e.stopPropagation(); const c = current(); if (!c) return; const p = +b.dataset.block; app.blocked = app.blocked || {}; const m = app.blocked[c.seat] = Object.assign({}, app.blocked[c.seat]); m[p] = !m[p]; render(); });
  on('[data-autowant]', () => setSetting('autoWant', !S.autoWant));
  on('[data-want]', () => { app.wantPick = !app.wantPick; render(); });
  on('[data-wantr]', b => { const c = current(); if (!c) return; app.wants = app.wants || {}; const w = pickedWants(c.seat).slice(); w[+b.dataset.wantr] = !w[+b.dataset.wantr]; app.wants[c.seat] = w; render(); });
  on('[data-et]', b => {
    const c = current(), et = app.et, r = +b.dataset.et; if (!c || !et) return;
    const g = c.g, P = g.players[c.seat];
    if (et.step === 'give') {
      if (et.kind === 'b') { et.give = zero(); et.give[r] = E.rate(g, c.seat, r); } // one kind, at your best rate
      else if (et.give[r] < P.res[r]) et.give[r]++;
    } else if (et.kind === 'b') { et.get = zero(); et.get[r] = 1; }
    else et.get[r]++;
    render();
  });
  on('[data-etnext]', () => {
    const et = app.et; if (!et) return;
    if (et.step === 'give') { et.step = 'get'; render(); return; }
    app.et = null;
    if (et.kind === 'p' && !E.sum(et.give)) act({ t: 'ask', get: et.get });
    else if (et.kind === 'p') act({ t: 'offer', give: et.give, get: et.get });
    else act({ t: 'bank', give: et.give.findIndex(n => n > 0), get: et.get.findIndex(n => n > 0) });
  });
  on('[data-min]', (b, e) => { e.stopPropagation(); toggleSideMin(b.dataset.min); render(); });
  on('[data-build]', b => {
    const k = b.dataset.build;
    if (k === 'buy') { act({ t: 'buy' }); return; }
    app.mode = app.mode === k ? null : k;
    if (app.mode) pushUndo({ mode: app.mode });
    render();
  });
  on('[data-xb]', b => { const c = current(), q = app.xBtn[+b.dataset.xb]; if (!c || !q) return; if (q.do) { xRun(q.k, c, q.do); return; } xMode(app.mode === q.id ? null : q.id); });
  on('#xAgain', () => { loadLocal(); render(); });
  on('#undoBtn', undoStep);
  on('#cancelMode', () => { app.mode = null; render(); });
  on('[data-dev]', b => playDev(b.dataset.dev));
  on('[data-pick]', b => { const c = current(), r = +b.dataset.pick; if (!c || !c.g.discard) return; if (E.sum(app.discard) < c.g.discard[c.seat] && app.discard[r] < c.g.players[c.seat].res[r]) app.discard[r]++; render(); });
  on('#unpickAll', () => { app.discard = zero(); render(); });
  on('#discardBtn', () => act({ t: 'discard', cards: app.discard.slice() }));
  on('[data-rob]', b => act({ t: 'robber', h: app.robHex, from: +b.dataset.rob }));
  on('#robBack', () => { app.robHex = -1; render(); });
  on('#stopRoads', () => act({ t: 'stop' }));
  on('[data-ans]', b => { const yes = b.dataset.ans === '1'; if (yes) tradeSwap(b, () => act({ t: 'answer', yes })); else act({ t: 'answer', yes }); });
  on('#priceBtn', () => priceSheet());
  on('[data-deal]', b => act({ t: 'deal', with: +b.dataset.deal }));
  on('#cancelDeal', () => act({ t: 'cancel' }));
  on('#readyBtn', () => { app.coverFor = -1; render(); });
  on('#againBtn', () => { if (app.bench) { leaveBench(false); return; } if (PF) PF.abandon(slot()); if (app.net) { leaveRoom(); return; } app.st = null; store.del('catan.game'); render(); });
  on('#benchNext', () => startBench(app.bench ? app.bench.level : benchPick()));
  on('#benchReview', b => goTab('series', true, b.dataset.series));
  const quitGame = () => { clearTimeout(app.botTimer); if (PF) PF.abandon((savedLocal() || {}).sl || 'g'); app.st = null; store.del('catan.game'); render(); };
  on('#quitBtn', async () => { if (app.bench) { benchQuitSheet(); return; } openSheet(`<div class="sheet-h"><span class="h">Quit this game?</span><button class="btn sm ghost" data-close>Keep playing</button></div><button class="btn block" id="quitLater">Save it · new game</button><button class="btn block" id="quitYes" style="margin-top:8px">Quit${challenge() ? ' · counts as a loss' : ''}</button>`, sh => {
    sh.querySelector('#quitLater').addEventListener('click', () => closeSheet(false, newSetup));
    sh.querySelector('#quitYes').addEventListener('click', () => { closeSheet(); quitGame(); });
  }); });
  on('.side-chart', b => ART.chartPop(b, 'Dice this game'));
  on('#statsBtn', () => { const c = current(); if (c) statsSheet(c); });
  on('[data-feed]', () => { const c = current(); if (c) feedSheet(c); });
}
function playDev(k) {
  if (k.includes('.')) { const c = current(), u = c && xUis(c).find(q => (q.cards || {})[k]); if (u && u.cards[k].play) u.cards[k].play(c, u.T); else act({ t: 'play', card: k }); return; }
  if (k === 'K' || k === 'R') { act({ t: 'play', card: k }); return; }
  const pickN = k === 'P' ? 2 : 1, picks = [];
  const draw = () => {
    const html = `<div class="sheet-h"><span class="h">${DEV_NAME[k]}</span><button class="btn sm ghost" data-close>Cancel</button></div>
      <div class="small muted">${k === 'P' ? 'Take any 2 from the bank.' : 'Everyone gives you all of one kind.'}${picks.length ? ' Picked: ' + picks.map(r => RES[r]).join(', ') : ''}</div>
      <div class="bank-row" style="margin-top:8px">${RES.slice(0, 5).map((_, r) => `<button class="bank-g" data-pick="${r}" style="--rc:${RES_COL[r]}">${resIcon(r)}<span>${RES_NAME[r]}</span></button>`).join('')}</div>`;
    if ($('#sheet').hidden) openSheet(html); else $('#sheet').innerHTML = html;
    $('#sheet').querySelectorAll('[data-close]').forEach(b => b.addEventListener('click', () => closeSheet()));
    $('#sheet').querySelectorAll('[data-pick]').forEach(b => b.addEventListener('click', () => {
      picks.push(+b.dataset.pick);
      if (picks.length < pickN) { draw(); return; }
      closeSheet(); act({ t: 'play', card: k, r1: picks[0], r2: picks[1] });
    }));
  };
  draw();
}

// ------------------------------------------------------------ boot
FX.init({ game: 'catan', accent: '#e2b845' });
if (PF) {
  const me = () => { $('#meBtn').innerHTML = PF.avatarSVG(PF.avatar, 28); };
  PF.init({ game: 'catan', levels: CL.LEVELS, elo: false, modes: { friends: { name: 'Same screen' }, online: { name: 'Online' }, benchmark: { name: 'Benchmark' } }, log: CL.LOG, onChange: w => { if (w === 'me' || w === 'import') me(); } });
  me(); $('#meBtn').addEventListener('click', () => PF.openPanel());
  // My stats (shared kit) prints the rules as they were saved: show the expansions' names of today instead
  const names = () => document.querySelectorAll('.pf-ov [data-pf-filter="variant"] option, .pf-ov .pf-brk td:first-child, .pf-ov .pf-g p').forEach(n => {
    const t = n.textContent.split(' · ').map(q => CL.shownRules(q, XL)).join(' · '); if (t !== n.textContent) n.textContent = t;
  }), foes = () => { // its list of games says "Expert" for a game against Master too: the n-th row is the n-th newest game of the list on screen
    const rows = document.querySelectorAll('.pf-ov .pf-g'); if (!rows.length || !PF._) return; const l = PF._.filterLog(PF.log(), PF._.view).reverse();
    rows.forEach((r, i) => r.querySelectorAll('summary span, p').forEach(n => { const w = document.createTreeWalker(n, 4); for (let x; (x = w.nextNode());) { const t = CL.shownFoe(l[i], x.data); if (t !== x.data) x.data = t; } }));
  }, reword = () => { names(); foes(); };
  let watch = null;
  PF.onChange(w => { if (w !== 'open' || watch) return; watch = new MutationObserver(reword); watch.observe(document.querySelector('.pf-ov'), { childList: true, subtree: true }); reword(); });
}
const saved = store.get('catan.game', null);
// a benchmark game that was on screen comes back first; one set aside ("Finish later") waits for Resume
// (per level; an older Expert's game can't go on, so its open log entry is settled as given up)
if (PF && BN) [...new Set(benchLevels().concat(expertIdsHere()))].forEach(lv => { const sv = store.get(BN.gameKey(lv), null); PF.settle(canPlay(lv) && !!(sv && sv.st && sv.st.phase !== 'over'), benchSlot(lv)); });
// the same for the games vs computer: one whose save is gone was given up, a kept one still waits
if (PF) { const mine = [savedLocal()].concat(keptGames().map(q => q.st)).filter(Boolean).map(st => st.sl || 'g'); for (let i = 1; i <= 40; i++) { const s = 'g' + (i > 1 ? i : ''); if (PF.openGame(s) && !mine.includes(s)) PF.settle(false, s); } }
const benchActive = BN ? store.get('catan.bench.active', null) : null;
if (BN && typeof benchActive === 'string' && BN.valid(benchActive) && resumeBench(benchActive)) { /* resumed */ }
else if (xSaved(saved)) xResume(saved); // an expansion game: its files first
else if (saved && saved.phase && saved.phase !== 'over' && saved.v === 1) { app.st = saved; app.logN = saved.logN || 0; app.viewer = (humans(saved)[0] ?? 0); logBegin(null); }
// the first screen first (a game going on is one tap away: Resume); a link to a section opens that section
const startAt = parseHash(location.hash.slice(1)) || { tab: 'home', arg: null };
app.tab = startAt.tab; app.arg = startAt.arg;
history.replaceState({ tab: app.tab, arg: app.arg, d: 0 }, '', hashOf(app.tab, app.arg)); trail[0] = { tab: app.tab, arg: app.arg };
$('#gearBtn').addEventListener('click', () => goTab('settings'));
setVB(Object.assign({}, FIT));
render();
if (app.st) { app.logN = app.st.logN || 0; scheduleBots(); }
hookNet();
window.__catan = { app, current, act, E, render, changed, goTab, rvGo }; // for headless checks
