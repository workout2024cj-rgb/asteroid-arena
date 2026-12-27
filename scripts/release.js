// The qa gate. Takes the committed code (not anyone's half-finished files), builds it in a clean folder, runs the
// unit tests, smoke tests and a quick bot sim, and only if everything passes copies the build into dist/ and commits it.
// node scripts/release.js            test HEAD and release it to dist/
// node scripts/release.js --check    test HEAD only
const { execSync, spawn } = require('child_process'), fs = require('fs'), path = require('path');
const ROOT = path.join(__dirname, '..'), TMP = path.join(ROOT, '.team/tmp/release'), sh = (c, o = {}) => execSync(c, { cwd: ROOT, encoding: 'utf8', stdio: ['ignore', 'pipe', 'inherit'], ...o }).trim();
const rev = sh('git rev-parse --short HEAD'), OUT = path.join(TMP, 'dist');
fs.rmSync(TMP, { recursive: true, force: true }); fs.mkdirSync(TMP, { recursive: true });
sh(`git archive HEAD | tar -x -C ${TMP}`); // committed files only
fs.rmSync(OUT, { recursive: true, force: true }); fs.symlinkSync(path.join(ROOT, 'node_modules'), path.join(TMP, 'node_modules'));
const run = (name, args) => new Promise(r => { let o = ''; const c = spawn('node', args, { cwd: TMP }); c.stdout.on('data', d => o += d); c.stderr.on('data', d => o += d); c.on('exit', code => { console.log(`--- ${name}: ${code ? 'FAIL' : 'ok'}\n${o.trim()}`); r(code === 0); }); });
(async () => {
  if (!await run('build', ['scripts/build.js'])) process.exit(1);
  const ok = (await Promise.all([run('unit', ['tests/unit.js', '--dir', OUT]), run('smoke', ['tests/smoke.js', '--port', '4990', '--shots', path.join(ROOT, '.team/tmp/shots')]), run('sim even', ['scripts/sim.js', '--matches', '3']), run('sim team/shop', ['scripts/sim.js', '--matches', '2', '--mode', 'shop', '--team'])])).every(Boolean);
  if (!ok) { console.log(`\nRELEASE ${rev}: FAIL. dist/ was left alone.`); process.exit(1); }
  if (process.argv.includes('--check')) return console.log(`\nCHECK ${rev}: PASS`);
  for (const f of fs.readdirSync(OUT)) { const to = path.join(ROOT, 'dist', f); fs.mkdirSync(path.dirname(to), { recursive: true }); fs.copyFileSync(path.join(OUT, f), to + '.new'); fs.renameSync(to + '.new', to); }
  sh('git add dist'); if (sh('git status --porcelain dist')) sh(`git commit -q -m "dist: tested build of ${rev}" -- dist`);
  console.log(`\nRELEASE ${rev}: PASS, dist/ updated and committed.`);
})();
