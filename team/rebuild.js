// node team/rebuild.js <name>   builds src/ for one agent; the Leader's dev servers then restart that agent's own game.
const { execFileSync } = require('child_process'), fs = require('fs'), path = require('path'), { whoIs, NAMES } = require('./dashboard/state');
const ROOT = path.join(__dirname, '..'), name = whoIs(process.argv[2]);
if (!name) { console.error(`usage: node team/rebuild.js <${NAMES.join('|')}>`); process.exit(1); }
const dir = path.join(ROOT, '.team/tmp', name, 'dist');
try { execFileSync('node', [path.join(ROOT, 'scripts/build.js'), '--out', dir], { stdio: 'inherit' }); } catch (e) { process.exit(1); }
fs.writeFileSync(path.join(dir, '.built'), String(Date.now()));
console.log(`your game: http://localhost:${3100 + NAMES.indexOf(name)} (restarts within a second)`);
