// node team/say.js "<name>" "<message>"   posts one line in the group chat
const fs = require('fs'), path = require('path'), { whoIs, NAMES } = require('./dashboard/state');
const name = whoIs(process.argv[2]), text = process.argv.slice(3).join(' ').trim();
if (!name || !text) { console.error(`usage: node team/say.js "<${NAMES.join('|')}>" "<message>"`); process.exit(1); }
fs.appendFileSync(path.join(__dirname, 'chat.jsonl'), JSON.stringify({ at: Date.now(), name, text: text.slice(0, 600) }) + '\n');
