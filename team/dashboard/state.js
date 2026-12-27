// Collects everything the dashboard shows into one object. Used by the local server and by sync.js.
const fs = require('fs'), path = require('path');
const TEAM = path.join(__dirname, '..');
const NAMES = ['Leader', 'Judge', 'Tester', 'UI', 'FX', 'Art', 'Sound', 'Gameplay', 'Server'];
const STATUSES = ['planning', 'coding', 'reviewing', 'testing', 'submitted', 'blocked', 'idle'];
const readJson = (f, d) => { try { return JSON.parse(fs.readFileSync(path.join(TEAM, f), 'utf8')); } catch (e) { return d; } };
const readLines = (f, n) => {
  let t = ''; try { t = fs.readFileSync(path.join(TEAM, f), 'utf8'); } catch (e) { return []; }
  return t.split('\n').filter(Boolean).slice(-n).map(x => { try { return JSON.parse(x); } catch (e) { return null; } }).filter(Boolean);
};
function collect() {
  const agents = NAMES.map(name => ({ name, status: 'idle', task: '', file: '', at: 0, ...readJson(`status/${name}.json`, {}) }));
  const activity = {}; for (const n of NAMES) activity[n] = readLines(`activity/${n}.jsonl`, 15);
  return { agents, chat: readLines('chat.jsonl', 150), tasks: readJson('tasks.json', []), activity };
}
// exact name, however it was typed ("ui" -> "UI")
const whoIs = n => NAMES.find(x => x.toLowerCase() === String(n || '').toLowerCase());
module.exports = { collect, whoIs, NAMES, STATUSES, TEAM };
