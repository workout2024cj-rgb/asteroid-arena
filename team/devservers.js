// Leader only. One running copy of the game per agent (ports 3100-3108), restarted whenever that agent rebuilds.
const { spawn } = require('child_process'), fs = require('fs'), path = require('path'), { NAMES } = require('./dashboard/state');
const kids = {}, seen = {};
function start(name, i, dir) {
  const c = spawn('node', ['server.js'], { cwd: dir, env: { ...process.env, PORT: String(3100 + i), NODE_PATH: path.join(__dirname, '../node_modules') }, stdio: ['ignore', 'ignore', 'pipe'] });
  c.stderr.on('data', d => fs.appendFileSync(path.join(dir, '../server-errors.log'), d));
  c.on('exit', () => { if (kids[name] === c) { kids[name] = null; seen[name] = ''; } }); // crashed: start again on the next check
  kids[name] = c; console.log(name, 'http://localhost:' + (3100 + i));
}
setInterval(() => NAMES.forEach((name, i) => {
  const dir = path.join(__dirname, '../.team/tmp', name, 'dist');
  let at; try { at = fs.readFileSync(path.join(dir, '.built'), 'utf8'); } catch (e) { return; }
  if (at === seen[name]) return;
  seen[name] = at; const old = kids[name]; kids[name] = null;
  if (old) { old.once('exit', () => start(name, i, dir)); old.kill('SIGKILL'); } else start(name, i, dir);
}), 700);
