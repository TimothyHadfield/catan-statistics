// starter advantage with equal computers (Hard in every seat). args: options n from games
const K = require('../../tests/x-tb-kit.cjs');
const [o, n, from, games] = process.argv.slice(2);
const r = K.many('computers', JSON.parse(o.replace(/'/g, '"')), +n, +from, +games, { levels: Array(6).fill('hard') });
console.log(o, n, 'wins by seat from the starter', JSON.stringify(r.wins), 'median turns', r.turns[r.games >> 1], 'timeouts', r.timeouts);
