// Every mode x match length x twist, played to the end with bots. node tests/sweep.js [--dir dist] [--jobs 3]
const path = require('path'), { fork } = require('child_process'), { loadServer } = require('../scripts/lib/headless');
const A = process.argv, opt = (n, d) => { const i = A.indexOf('--' + n); return i > 0 ? A[i + 1] : d; };
const DIR = path.resolve(opt('dir', path.join(__dirname, '../dist'))), JOBS = +opt('jobs', 3);
const combos = [];
for (const mode of ['ffa', 'team', 'gun']) for (const len of [5, 10, 15, 20]) for (const tw of ['none', 'random', 'turbo', 'glass', 'rich', 'heavy', 'storm']) combos.push([mode, len, tw]);

function play([mode, len, tw], i) {
  const logged = [], real = console.error; console.error = (...a) => logged.push(a.map(x => x && x.stack || x).join(' '));
  const bad = [];
  try {
    const S = loadServer(path.join(DIR, 'server.js'), { seed: i + 1, matchSeconds: null });
    const ws = { readyState: 1, out: null, send(s) { this.out = s; }, terminate() {} };
    S.handle(ws, { t: 'create', name: 'Sweep' }); const l = ws.lobby;
    S.handle(ws, { t: 'mode', m: mode }); S.handle(ws, { t: 'len', m: len }); S.handle(ws, { t: 'twist', k: tw });
    if (l.mode !== mode || l.dur !== len * 60 || l.twistPick !== tw) bad.push(`lobby kept ${l.mode}/${l.dur}/${l.twistPick}`);
    for (let k = 0; k < 7; k++) S.handle(ws, { t: 'addbot', d: k % 3 });
    S.handle(ws, { t: 'start' });
    let maxMsg = 0;
    while (l.state === 'playing' && l.t < l.dur + 5) {
      S.tickMatch(l); if (ws.out) { maxMsg = Math.max(maxMsg, ws.out.length); }
      if (l.tick % 100 === 0) {
        for (const p of l.players.values()) for (const k of ['x', 'y', 'vx', 'vy', 'hull', 'shield', 'score', 'cash']) if (!Number.isFinite(p[k])) bad.push(`${p.name}.${k}=${p[k]} at ${l.t | 0}s`);
        if (l.proj.length > 500 || l.loot.length > 500 || l.events.length > 40) bad.push(`piling up: ${l.proj.length} shots ${l.loot.length} loot ${l.events.length} events`);
        if (bad.length) break;
      }
    }
    if (l.state !== 'ended' || !l.results) bad.push('did not end, t=' + (l.t | 0));
    else if (/NaN|undefined|null,null/.test(JSON.stringify(l.results))) bad.push('bad results ' + JSON.stringify(l.results).slice(0, 200));
    if (mode !== 'gun' && l.t < l.dur - 1) bad.push('ended early at ' + (l.t | 0));
    if (maxMsg > 20000) bad.push('huge snapshot ' + maxMsg);
  } catch (e) { bad.push(e.stack.split('\n').slice(0, 3).join(' | ')); }
  console.error = real;
  if (logged.length) bad.push('logged: ' + logged[0].slice(0, 200));
  return bad.slice(0, 3);
}

if (process.env.SWEEP) {
  const [k, n] = process.env.SWEEP.split('/').map(Number), fails = [];
  combos.forEach((c, i) => { if (i % n === k) { const b = play(c, i); if (b.length) fails.push(c.join(' ') + ': ' + b.join('; ')); } });
  process.send(fails, () => process.exit(0));
} else {
  const t0 = Date.now();
  Promise.all(Array.from({ length: JOBS }, (_, k) => new Promise(r => { const c = fork(__filename, A.slice(2), { env: { ...process.env, SWEEP: `${k}/${JOBS}` } }); let got; c.on('message', m => { got = m; }); c.on('exit', () => r(got || ['worker crashed'])); }))).then(rs => {
    const fails = rs.flat(); fails.forEach(f => console.log('FAIL ' + f));
    console.log(`${combos.length} combinations, ${fails.length} failed, ${((Date.now() - t0) / 1000).toFixed(0)}s`); process.exit(fails.length ? 1 : 0);
  });
}
