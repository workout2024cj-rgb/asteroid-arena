// Leader: node team/dashboard/move.js <task id> <todo|doing|judge|done> [fail]   moves a card, then writes sync.json
const fs = require('fs'), path = require('path'), f = path.join(__dirname, '../tasks.json'), t = JSON.parse(fs.readFileSync(f, 'utf8'));
const [id, col, fail] = process.argv.slice(2), x = t.find(x => x.id === +id);
if (x && col) { x.col = col; if (fail) x.fails = (x.fails || 0) + 1; }
fs.writeFileSync(f, '[\n ' + t.map(x => JSON.stringify(x)).join(',\n ') + '\n]\n');
require('./sync');
