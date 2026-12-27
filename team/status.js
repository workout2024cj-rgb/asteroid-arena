// node team/status.js "<name>" "<status>" "<task>" "<file>"   updates your desk in the office
const fs = require('fs'), path = require('path'), { whoIs, NAMES, STATUSES } = require('./dashboard/state');
const [n, s, task = '', file = ''] = process.argv.slice(2), name = whoIs(n), status = String(s || '').toLowerCase();
if (!name || !STATUSES.includes(status)) { console.error(`usage: node team/status.js "<${NAMES.join('|')}>" "<${STATUSES.join('|')}>" "<task>" "<file>"`); process.exit(1); }
const row = { name, status, task: task.slice(0, 160), file: file.slice(0, 120), at: Date.now() };
for (const d of ['status', 'activity']) fs.mkdirSync(path.join(__dirname, d), { recursive: true });
const f = path.join(__dirname, 'status', name + '.json');
fs.writeFileSync(f + '.tmp', JSON.stringify(row)); fs.renameSync(f + '.tmp', f);
fs.appendFileSync(path.join(__dirname, 'activity', name + '.jsonl'), JSON.stringify(row) + '\n');
