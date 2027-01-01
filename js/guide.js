// The guide: how to use this site, for somebody who already knows the game (Tim 2027-01-01: "make guides on our catan
// game that show a user how to use the cite assuming they've played the game before ... The expansions should have this
// guide too, but they assume that you already know how to play the basic version first").
// It only makes html: js/app.js puts it in the sheet, so closing it is closing a sheet and the game is never touched.
// The rules themselves are in the rules sheet (js/explain.js, WHY.game), not here.
// Pictures are the page's own controls and drawings, made inert: no ids and no data- names, so nothing in them can be
// tapped or found by the code that looks for the real ones.
//   CatanGuide.html(E, keys, { names, x, optsOf })   keys: [] = the basic guide, else the expansions of this game;
//   x = the table's own st.x (during a game); optsOf(k) = the options picked for the next one
(function (root) {
  'use strict';
  const A = () => root.CatanArt, INK = '#15110d';
  const esc = s => String(s).replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
  const inert = h => String(h || '').replace(/\s(?:data-[\w-]+|id|title|aria-pressed|tabindex)="[^"]*"/g, '').replace(/<(\/?)button\b/g, '<$1span');

  // ------------------------------------------------------------ the page's own controls
  const col = (E, p) => E.COLORS[p].hex;
  const icon = r => `<svg viewBox="0 0 20 20" class="ri" aria-hidden="true">${A().RES_ICON[r]}</svg>`;
  const dots = (cost, cols) => `<span class="cost">${(cost || []).map((n, r) => Array(n).fill(`<i class="cdot" style="background:${cols[r] || '#8a7fb0'}"></i>`).join('')).join('')}</span>`;
  const bld = (label, under, left, cls) => `<span class="bld-btn gd-bld${cls ? ' ' + cls : ''}"><span>${label}</span>${under ? (/^</.test(under) ? under : `<span class="cost tr">${under}</span>`) : ''}${left != null ? `<span class="left">${left}</span>` : ''}</span>`;
  const btn = (label, cls) => `<span class="btn sm${cls ? ' ' + cls : ''}">${label}</span>`;
  const card = (r, n, more) => `<span class="rc gd-rc" style="--rc:${A().RES_COL[r]}">${icon(r)}<b>${n}</b>${more || ''}</span>`;
  const tile = d => `<svg viewBox="0 0 24 24" class="gd-ic" aria-hidden="true">${d}</svg>`;
  const pic = (body, w, h) => `<svg viewBox="0 0 ${w || 88} ${h || 52}" class="gd-pic" aria-hidden="true">${body}</svg>`;
  const land = (c, w, h) => `<rect width="${w || 88}" height="${h || 52}" rx="8" fill="${c || '#8fbf5a'}"/>`, sea = land('#2f6d92');
  const road = (E, x1, y1, x2, y2, p) => `<path d="M${x1} ${y1}L${x2} ${y2}" stroke="${INK}" stroke-width="9" stroke-linecap="round"/><path d="M${x1} ${y1}L${x2} ${y2}" stroke="${col(E, p || 0)}" stroke-width="6" stroke-linecap="round"/>`;
  const house = (E, x, y, p) => `<path d="${A().houseD(x, y, 9)}" fill="${col(E, p || 0)}" stroke="${INK}" stroke-width="1.5" stroke-linejoin="round"/>`;
  const city = (E, x, y, p) => `<path d="${A().cityD(x, y, 11)}" fill="${col(E, p || 0)}" stroke="${INK}" stroke-width="1.5" stroke-linejoin="round"/>`;
  const glow = (E, x1, y1, x2, y2) => `<path d="M${x1} ${y1}L${x2} ${y2}" stroke="${INK}" stroke-opacity=".45" stroke-width="9" stroke-linecap="round"/><path d="M${x1} ${y1}L${x2} ${y2}" stroke="${col(E, 0)}" stroke-width="5" stroke-dasharray="5 5" stroke-linecap="round"/>`;
  const ring = (x, y, r, c, dash) => `<circle cx="${x}" cy="${y}" r="${r}" fill="none" stroke="${INK}" stroke-width="5"/><circle cx="${x}" cy="${y}" r="${r}" fill="none" stroke="${c || '#fff'}" stroke-width="3"${dash === 0 ? '' : ` stroke-dasharray="${dash || '4 3'}"`}/>`;
  const odds = (x, y, n) => `<circle cx="${x}" cy="${y}" r="10" fill="${A().oddsFill(n)}" stroke="${INK}"/><text x="${x}" y="${y + 4.5}" text-anchor="middle" class="gd-n">${n}</text>`;
  const BLOCK = '<svg viewBox="0 0 24 24" class="gd-ic" aria-hidden="true"><circle cx="12" cy="12" r="9" fill="none" stroke="#e5432f" stroke-width="3"/><path d="M5.6 5.6l12.800 12.800" stroke="#e5432f" stroke-width="3"/></svg>';
  // another player's card, as it is above the board. o.off: what this game doesn't show; o.more: the expansion's own line
  const opp = (E, o) => `<div class="opp gd-opp${o.on ? ' on' : ''}" style="--pc:${col(E, 1)}"><div class="opp-n"><i class="pc"></i><span class="nm">Ben</span><span class="lv">${o.lv || 'M'}</span></div><div class="opp-s"><span class="st"><b class="vp">${o.pts}</b></span><span class="st"><span class="sv"><i class="ic-card"></i><b>${o.cards}</b></span></span>${o.off && o.off.includes('dev') ? '' : `<span class="st"><span class="sv"><i class="ic-dev"></i><b>2</b></span></span>`}${o.off && o.off.includes('knights') ? '' : '<span class="st"><span class="sv">⚔<b>1</b></span></span>'}${o.lr ? '<span class="gd-aw aw">LR</span>' : ''}</div>${o.more || ''}</div>`;

  // ------------------------------------------------------------ a page: parts that fold, each a list of rows
  const row = (p, title, text) => `<li class="gd-r${p ? '' : ' gd-no'}">${p ? `<div class="gd-p">${p}</div>` : ''}<div><b>${title}</b><p>${text}</p></div></li>`;
  const keyList = L => `<ul class="gd-k">${L.map(([i, t]) => `<li><span class="gd-i">${i}</span><span>${t}</span></li>`).join('')}</ul>`;
  const rows = L => `<ul class="gd-l">${L.join('')}</ul>`;
  const parts = (L, open) => L.map(([id, name, body]) => `<details class="gd-s" data-gd="${id}"${(open || [L[0][0]]).includes(id) ? ' open' : ''}><summary>${name}</summary>${body}</details>`).join('');

  // ------------------------------------------------------------ the basic guide
  function basics(E) {
    const C = A().RES_COL, cost = k => dots(E.costOf({}, 0, k), C), red = '<b class="gd-red">9</b>';
    return parts([
      ['start', 'Start a game', rows([
        row(btn('Play', 'primary'), 'Play starts at once', 'It uses the players and level written on the button.'),
        row(btn('Change'), 'Change the players or the board', 'Each seat is a person, an online friend or a computer.'),
        row(btn('I\'m Ben', 'primary'), 'Sharing one phone', 'With more than one Person, hands stay hidden until you tap your name.'),
        row(btn('Continue', 'primary'), 'Stop whenever you like', 'Unfinished games are saved on this device. The back arrow is safe too.'),
      ])],
      ['online', 'Play online', rows([
        row(btn('Make room', 'primary'), 'Be the host', 'Set a seat to Online friend, then make the room. Friends need its number.'),
        row(btn('Join'), 'Join a friend', 'Tap Online, type the room number, then Join.'),
        row(btn('Start', 'primary'), 'The host starts', 'Seats nobody took become computers.'),
        row('<span class="opp-n gd-nm"><span>Ben</span><span class="lv">away</span></span>', 'Lost the page?', 'Open the site again in the same browser. You go straight back to the table.'),
        row('', 'Away on your turn', 'After a while a computer plays for you. You get your seat back when you return.'),
        row(btn('Leave', 'ghost'), 'Leave is for good', 'A computer plays on in your seat.'),
      ])],
      ['table', 'What everything means', `<div class="cap">Another player</div>${opp(E, { on: 1, pts: 5, cards: 6, lr: 1 })}${keyList([
        ['<b class="gd-v">5</b>', 'Points you can see'], ['<i class="ic-card"></i>', 'Cards in hand'], ['<i class="ic-dev"></i>', 'Development cards'], ['⚔', 'Knights played'],
        ['<span class="aw">LR</span>', 'Longest Road'], ['<span class="aw">LA</span>', 'Largest Army'], ['<span class="gd-lv">M</span>', 'Computer: Easy, Medium, Hard, Expert'], ['<span class="gd-glow"></span>', 'Lit up: their turn'],
        ['⊘', 'Tap it: their offers are declined for you'], ['<i class="ic-road"></i>', 'Longest road they have (on a laptop)'],
      ])}<div class="cap">You</div>${keyList([
        [red, 'Cards in hand. Red: a 7 costs you half'], ['<b class="gd-v">6</b>', 'Your points, hidden ones included'],
        ['★', 'Pick the cards you want. Other offers are declined'], ['<span class="gd-lv">auto</span>', 'The page picks those for you (☆)'],
      ])}<div class="cap">The board</div>${rows([
        row(pic(land() + odds(28, 26, 11) + odds(60, 26, 8)), 'Numbers on corners', 'The dots of the tiles around it. Green is good.'),
        row(pic(land() + ring(20, 26, 10, A().GOLD, 0) + ring(44, 26, 10, A().SILVER, 0) + ring(68, 26, 10, col(E, 1), '3.2 2.4')), 'Advisor rings', 'Gold is best, silver is next. Dashed: where that player will likely build.'),
        row(BLOCK, 'Beside the dice', 'The robber blocked that number.'),
        row('', 'Not sure what it is? Tap it', 'The name of anything on the board shows at the top. Pinch to zoom.'),
      ])}`],
      ['build', 'Your turn and building', rows([
        row(btn('Roll', 'warm'), 'Roll first', '"Knight first" is beside it when you can play one.'),
        row(bld('Road', cost('road'), 13), 'A build button', 'Dots are the cost, in card colours. The corner number is what you have left.'),
        row(bld('Road', cost('road'), 13, 'on') + pic(land() + house(E, 16, 28) + glow(E, 30, 28, 74, 28)), 'Tap it, then the glowing spot', 'Tap the button again to cancel.'),
        row(pic(land() + house(E, 44, 27) + ring(44, 26, 18)), 'City', 'Tap City, then a town with a ring.'),
        row(bld('End', 'turn', null, 'end'), 'End your turn', 'With 5 or 6 players others may build then. Done passes.'),
        row(btn('Undo'), 'Undo', 'Takes back your last road, town, city or bank trade. Only right away, and not online.'),
      ])],
      ['trade', 'Trade with players', rows([
        row(bld('Trade', '⇄'), 'Send an offer', 'Roll first. Tap Trade, set Give and Get, then Offer.'),
        row(btn('Ben') + btn('Mia'), 'Who gets the deal?', 'Everybody answers. Tap one who said yes, or Cancel.'),
        row(btn('Accept', 'primary') + btn('Decline'), 'Answer an offer', 'It shows in the box with your buttons.'),
        row('', 'Want other terms?', 'Decline it, then send your own offer on your turn.'),
        row(btn('Name a price', 'primary'), 'Somebody only asks', 'Pick what you want for it, or Pass.'),
        row('', 'How many offers', 'You get 3 each turn. Trading in Settings changes that, or lets you ask for prices.'),
      ])],
      ['bank', 'Bank and harbours', rows([
        row(card(0, 5) + '<span class="gd-rate">4:1</span>', 'Same Trade button', 'Under Bank & harbours, tap the card you give. It shows your best rate.'),
        row(card(4, 1), 'Then tap what you get', 'The small number is how many the bank has left.'),
        row('', 'Harbours count by themselves', 'The rate turns to 3:1 or 2:1 when you have one.'),
      ])],
      ['robber', 'A 7 and the robber', rows([
        row(card(3, 2, '<em>−1</em>'), 'Give back', 'With too many cards, tap the ones to lose, then Give.'),
        row(btn('Ben · 6'), 'Move the robber', 'Tap a tile. If more than one player is there, pick who. The number is their cards.'),
      ])],
      ['dev', 'Development cards', rows([
        row(bld('Card', cost('dev'), 21), 'Buy one', 'The corner number is how many are left.'),
        row('<span class="devc">Knight</span>', 'Play one', 'They sit beside your cards. Tap one to play it.'),
        row('<span class="devc gd-dim">Knight <small>next turn</small></span>', 'Just bought', 'It lights up on your next turn.'),
      ])],
      ['settings', 'Settings that matter', `<p class="gd-t">The gear on the menu. Your game waits while you change them.</p>${rows([
        row('', 'Computer speed', 'Normal or Fast.'), row('', 'Wait for me', 'Stops for an OK so you don\'t miss things. Not online.'),
        row('', 'Help', 'Spot odds, Advisor and Card counting. The last two are for the base game only.'),
        row('<span class="et-btn gd-et">⇄</span><span class="et-btn gd-et">4:1</span>', 'Easy trade', 'Trade by tapping your own cards. These buttons sit beside your hand.'),
        row('', 'House rules', 'Points to win, trading, friendly robber. They count from the next game.'),
      ])}`],
    ]);
  }

  // ------------------------------------------------------------ the expansions: only what each one adds to the page
  // a small game to take real costs, chips and bars from; never the one on the table
  const made = {};
  function sample(E, key, opt) {
    const id = key + JSON.stringify(opt || {}); if (made[id]) return made[id];
    const x = {}; x[key] = opt || {};
    return (made[id] = E.newGame([{}, {}, {}], { board: 'random', x, layout: { seed: 7 } }, 7));
  }
  const kindCols = (E, g) => { const c = A().RES_COL.slice(0, 5); g.x.on.forEach(k => (E.X.mods[k].kinds || []).forEach(q => c.push((((E.X.uis[k] || {}).kinds || {})[q.id] || {}).col))); return c; };
  const ctx = (g, p) => ({ g, seat: p, toAct: [], online: false, review: true });
  const tools = E => ({ U: 26, pt: () => [0, 0], colorOf: p => col(E, p), esc, name: p => ['You', 'Ben', 'Mia'][p], S: {}, pref: () => undefined, resIcon: icon, costHTML: () => '' });
  const line = (E, k, g, p) => inert(E.X.uis[k].seat(ctx(g, 0), tools(E), p));
  const own = (E, k, g) => inert(E.X.uis[k].mine(ctx(g, 0), tools(E)));

  const PAGES = {
    sea(E) {
      const g = sample(E, 'sea', {}), C = kindCols(E, g), ship = dots(E.costOf(g, 0, 'sea.ship'), C);
      // the same ship and pirate as on the board (js/x/sea-ui.js: boat, pirateArt)
      const ship3 = (x, y, k, c, sail) => { const n = v => +(v * k).toFixed(1), d = (q, fill) => `<path d="${q.map(v => (typeof v === 'number' ? n(v) : v)).join(' ')}" fill="${fill}" stroke="${INK}" stroke-width="1.6" stroke-linejoin="round"/>`;
        return `<g transform="translate(${x},${y})">${d(['M', -.06, .1, 'V', -.3, 'L', -.26, .04, 'H', -.06, 'Z'], sail)}${d(['M', 0, .08, 'V', -.42, 'Q', .3, -.2, .3, .04, 'H', 0, 'Z'], c)}${d(['M', -.38, .1, 'H', .38, 'Q', .32, .34, .18, .34, 'H', -.18, 'Q', -.32, .34, -.38, .1, 'Z'], c)}${sail === c ? `<path d="M${n(.07)} ${n(-.21)}l${n(.14)} ${n(.14)}m0 ${n(-.14)}l${n(-.14)} ${n(.14)}" stroke="#fff" stroke-width="2.2" stroke-linecap="round"/>` : ''}</g>`; };
      const boat = (x, y) => ship3(x, y, 34, col(E, 0), '#fff8e6'), pirate = (x, y) => ship3(x, y, 50, '#2a2730', '#2a2730');
      return parts([
        ['map', 'Pick a map', rows([
          row('', 'Maps come first', 'Each card shows the map, how many can play and the points to win.'),
          row('', 'Changed your mind?', 'Tap Change on the menu. Map is in that box too.'),
        ])],
        ['ships', 'Ships', rows([
          row(bld('Ship', ship, 15), 'Build a ship', 'Tap Ship, then a glowing edge on the water.'),
          row(pic(sea + boat(26, 26) + ring(26, 26, 18) + glow(E, 54, 26, 78, 26)), 'Move a ship', 'Tap Ship, then a ship with a ring, then where it goes. Once a turn.'),
          row(btn('Road') + btn('Ship'), 'On the coast', 'For a free piece the page asks: road or ship.'),
        ])],
        ['pirate', 'Robber or pirate', rows([
          row(pic(sea + pirate(44, 27)), 'After a 7', 'Tap land to move the robber. On most maps you can tap water instead, to move the pirate.'),
        ])],
        ['marks', 'New marks', keyList([
          ['<span class="gd-lv">?</span>', 'A hidden tile. It turns over when you reach it'], ['⚑', 'Island points, on a player\'s card'],
          ['<b class="gd-v">+2</b>', 'On an island: points for your first town there'], ['<b class="gd-v">of 14</b>', 'Beside your points: how many win on this map'],
        ]) + rows([row('', 'Gold', 'When gold pays you, tap the card you want.'), row('', 'Special maps', 'Tokens, villages and wonders: tap one on the board to see what it does.')])],
      ]);
    },
    ck(E) {
      const g = sample(E, 'ck', {}), D = g.x.ck, K = E.X.uis.ck, W = K.draw, C = kindCols(E, g), c = k => dots(E.costOf(g, 0, 'ck.' + k), C), T = tools(E);
      D.lvl[0] = [2, 1, 1]; D.lvl[1] = [1, 3, 0]; D.ship = 3;
      const kn = (x, on, s, rest) => `<g transform="translate(${x},28)">${inert(W.knightSVG(T, { v: 0, p: 0, s, on, rest }))}</g>`;
      const good = id => `<svg viewBox="0 0 20 20" class="ri gd-ri" aria-hidden="true">${K.kinds[id].icon}</svg>`, tr = k => `<span class="gd-tr" style="color:${W.TRACK[k].col}">${W.ic(W.ICON[k])}</span>`;
      return parts([
        ['bar', 'The bar at your hand', `<div class="gd-bar">${own(E, 'ck', g)}</div>${rows([
          row('', 'The ship', 'Steps until the barbarians land. Red: you would lose a city. Tap it for more. On a laptop it sails in the corner of the board.'),
          row('', 'Improve', 'Your three tracks. A gold edge means you can pay for one.'),
          row('', 'Progress', 'Your progress cards. Tap to read and play them.'),
        ])}`],
        ['improve', 'Improve your cities', keyList([0, 1, 2].map(k => [tr(k) + good(['paper', 'cloth', 'coin'][k]), `${W.TRACK[k].name}, paid with ${['paper', 'cloth', 'coins'][k]}`])) + rows([
          row(btn('Build', 'primary'), 'Tap Improve, then Build', 'The next level has a gold frame.'),
          row('<span class="ck-rd">1–3</span>', 'Red numbers', 'The red dice that bring you a card when that colour is rolled.'),
          row(btn('Auto'), 'Auto', 'Light it, and End turn first builds what you can pay for.'),
        ])],
        ['knights', 'Knights', rows([
          row(bld('Knight', c('recruit')), 'Place one', 'Tap Knight, then a glowing corner.'),
          row(pic(land() + kn(26, 1, 2) + kn(62, 0, 1)), 'Awake or asleep', 'Standing is awake, lying is asleep. The number is its strength.'),
          row(bld('Wake', c('activate')) + bld('Stronger', c('promote')), 'Tap your knight', 'The buttons change to what it can do. Back returns.'),
          row(bld('Move', 'or push') + bld('Chase', 'robber'), 'Use it', 'A ringed corner pushes a weaker knight away.'),
          row(pic(land() + kn(44, 1, 1, 1)), 'A small clock', 'It woke this turn, so it can act from your next one.'),
        ])],
        ['rest', 'Walls, dice and cards', rows([
          row(bld('Wall', c('wall'), 3), 'City wall', 'Tap Wall, then a city with a ring. Each lets you hold 2 more cards on a 7.'),
          row(`<div class="ck-die gd-die" style="color:#ff9d8a">${W.ic(W.SHIP)}</div><div class="ck-die gd-die" style="color:${W.TRACK[0].col}">${W.ic(W.ICON[0])}</div>`, 'The third die', 'A ship: the barbarians sail a step. A colour: that track may bring cards.'),
          row('', 'Cards played before the roll', 'A card that sets the dice shows as a button under Roll.'),
          row('', 'Too many cards', 'You may keep 4. The page asks which one to put back.'),
        ])],
        ['seat', 'The other players', `${opp(E, { pts: 6, cards: 5, off: ['dev', 'knights'], more: line(E, 'ck', g, 1) })}${keyList([
          ['<span class="gd-bars">' + W.barsSVG(g, 1) + '</span>', 'Their three tracks'], [W.ic(W.SHIELD), 'Strength of their awake knights'], [W.ic(W.CARD), 'Progress cards'], [W.ic(W.WALL), 'Walls'],
        ])}`],
      ]);
    },
    tb(E, o) {
      const S5 = ['fish', 'rivers', 'caravans', 'attack', 'traders'], now = o.x && o.x.tb, s = now ? S5.find(k => now[k]) : S5.find(k => k === (o.optsOf ? o.optsOf('tb').scenario : null)), G = x => sample(E, 'tb', x); // the one in play opens by itself
      const more = (opt, pts, off) => { const g = G(opt); return opp(E, { pts: pts || 4, cards: 5, off, more: line(E, 'tb', g, 1) }); }, cost = (opt, k) => { const g = G(opt); return dots(E.costOf(g, 0, k), kindCols(E, g)); };
      return parts([
        ['setup', 'Set it up', rows([
          row(btn('Change'), 'Pick a scenario', 'One at a time. The switches under it add small rules to any of them.'),
          row('', 'Your own line', 'What you hold in this game shows under your cards.'),
        ])],
        ['small', 'Small rules', rows([
          row('', 'Harbour master', 'The anchor on a card is harbour strength. +2 means they have the points.'),
          row('<span class="tb-ev gd-ev"><b>8</b></span>', 'Event cards', 'This card takes the place of the dice. Tap it to see what is left.'),
          row(bld('Repair'), 'A broken road', 'Repair takes the place of Road until you fixed it.'),
          row(bld('Tokens', '5'), 'Two players', 'You roll twice. Your roads and towns each bring one for a neutral colour. Tokens opens the list of tricks.'),
        ])],
        ['fish', 'Fishermen', more({ scenario: 'fish' }) + rows([
          row('', 'The fish on a card', 'How many fish tokens they hold. A boot: they need 1 point more.'),
          row(bld('Fish', '4'), 'Spend fish', 'Tap Fish for the list with prices. You get no change.'),
        ])],
        ['rivers', 'Rivers', more({ scenario: 'rivers' }) + rows([
          row(bld('Bridge', cost({ scenario: 'rivers' }, 'tb.bridge')), 'Bridges', 'Use the Road button. It says Bridge when only a bridge fits.'),
          row(bld('Gold', '3'), 'Gold', 'Buy and sell cards there.'),
          row('', '+1 and −2 beside the gold', 'Points for the richest and the poorest players.'),
        ])],
        ['caravans', 'Caravans', more({ scenario: 'caravans' }) + rows([
          row(btn('−') + btn('+'), 'Bid', 'Set sheep and wheat, then Bid. Or Pass.'),
          row('', 'Place the wagon', 'Tap where it goes. If it can go both ways, tap the corner it drives to.'),
          row('', 'The wagon on a card', 'Points from towns between two wagons.'),
        ])],
        ['attack', 'Barbarian attack', more({ scenario: 'attack' }, 4, ['dev']) + rows([
          row(bld('Card', cost({ scenario: 'attack' }, 'dev')), 'Cards work at once', 'What you buy is played right away. The page asks where.'),
          row(btn('Done'), 'Knights move at the end', 'After End turn, tap a knight, then where it goes. Gold edges cost 1 wheat.'),
          row('<b class="gd-x">✕</b>', 'A red cross', 'That tile is conquered, or that town has no tiles left.'),
          row('', 'The barbarian on a card', 'Prisoners they took. Two are worth 1 point.'),
        ])],
        ['traders', 'Traders', more({ scenario: 'traders' }) + rows([
          row(btn('Go', 'primary'), 'Drive at the end', 'After End turn, tap where the wagon goes. You see the price, then tap Go.'),
          row(btn('Chase 6+'), 'A barbarian in the way', 'Chase rolls for it. The number is what you need.'),
          row(bld('Shop', '5 gold'), 'Shop', 'Make your wagon better, and buy or sell cards.'),
          row('', 'The wagon on a card', 'Their deliveries. It turns into the goods they carry.'),
        ])],
      ], ['setup'].concat(s || []));
    },
    ep(E) {
      const g = sample(E, 'ep', { scenario: 's5' }), C = kindCols(E, g), c = k => dots(E.costOf(g, 0, 'ep.' + k), C);
      return parts([
        ['setup', 'Start', rows([
          row(btn('Change'), 'Pick a map', 'First crossing is the short one. The others add missions.'),
          row(btn('Place here', 'primary'), 'First pieces', 'Tap a spot to try it, then Place here.'),
        ])],
        ['build', 'Build', rows([
          row(bld('Port', c('port')), 'Port town', 'Tap Port, then a ringed town on the coast.'),
          row(bld('Ship', c('ship')), 'Ship', 'You have 3. A fourth one asks which to replace.'),
          row(bld('Settler', c('settler')) + bld('Crew', c('crew')), 'Settler and crew', 'They go aboard by themselves. The page asks when there is a choice.'),
        ])],
        ['sail', 'Sail', rows([
          row(bld('Sail', '2 ships'), 'Build first, then Sail', 'After Sail you can\'t trade or build any more this turn.'),
          row('<span class="btn ep-ship gd-hull"><i class="ep-hull" style="background:' + col(E, 0) + '"></i><span class="st"><b>4</b><small>steps</small></span></span>', 'Pick a ship', 'It shows what is aboard and the steps left.'),
          row(btn('Sail 3 steps', 'primary'), 'Tap where to, then Sail', 'The box shows the steps, and a toll if the pirate wants one.'),
          row(btn('Settle') + btn('Cargo'), 'What a ship can do here', 'These buttons show up by themselves, like Settle, Attack or Deliver.'),
          row(btn('End anyway'), 'End turn', 'It warns you once when there is still something to do.'),
        ])],
        ['gold', 'Gold', rows([row(bld('Gold', '4 gold'), 'Buy and sell', 'Tap Gold for the prices.'), row('', 'In trades too', 'You can put gold in an offer to other players.')])],
        ['seat', 'The other players', `${opp(E, { pts: 5, cards: 4, off: ['dev', 'knights'], more: line(E, 'ep', g, 1) })}${rows([
          row('', 'Under the name', 'Their gold, then points for each mission. Lit up: they lead it.'),
          row('', 'Your own missions', 'A row of dots under your hand. Big dots give a point.'),
        ])}`],
      ]);
    },
  };

  /** The whole sheet. keys = the expansions of this game; o.names(keys) = their names. */
  function html(E, keys, o) {
    const head = t => `<div class="sheet-h"><span class="h">${t}</span><button class="btn sm ghost" data-close>Close</button></div>`;
    if (!keys.length) return `${head('Guide')}<div class="gd"><p class="gd-lead">You know Catan. This is how this site works.</p>${basics(E)}</div>`;
    const tab = (id, name, on) => `<button data-gdtab="${id}" aria-pressed="${!!on}">${name}</button>`;
    return `${head('Guide')}<div class="gd"><div class="ex-t">${tab('', 'Basics')}${keys.map((k, i) => tab(k, esc(o.names([k])), !i)).join('')}</div>
      <section data-gdpage="" hidden>${basics(E)}</section>${keys.map((k, i) => `<section data-gdpage="${k}"${i ? ' hidden' : ''}><p class="gd-lead">Only what ${esc(o.names([k]))} adds. The rest is in Basics.</p>${PAGES[k](E, o)}</section>`).join('')}</div>`;
  }
  if (typeof document !== 'undefined') document.addEventListener('click', e => {
    const b = e.target.closest && e.target.closest('[data-gdtab]'); if (!b) return; const G = b.closest('.gd');
    G.querySelectorAll('[data-gdtab]').forEach(q => q.setAttribute('aria-pressed', q === b));
    G.querySelectorAll('[data-gdpage]').forEach(q => { q.hidden = q.dataset.gdpage !== b.dataset.gdtab; });
    const sh = b.closest('.sheet'); if (sh) sh.scrollTop = 0;
  });
  root.CatanGuide = { html, inert };
})(typeof window !== 'undefined' ? window : globalThis);
