// How fast your own gun answers on a phone with a real connection's delay: node tests/snappy.js [--dir dist] [--lag 80] [--port 4880]
// Times are from the thumb crossing the fire ring to the first own shot on screen (it plays its sound in the same moment), and
// how far the gun on screen is behind a thumb that keeps circling.
const path = require('path'), { spawn } = require('child_process'), WebSocket = require('ws'), http = require('http');
const A = process.argv, opt = (n, d) => { const i = A.indexOf('--' + n); return i > 0 ? A[i + 1] : d; };
const DIR = path.resolve(opt('dir', path.join(__dirname, '../dist'))), LAG = +opt('lag', 80), PORT = +opt('port', 4880);
const sleep = ms => new Promise(r => setTimeout(r, ms));
(async () => {
  const srv = spawn('node', [path.join(DIR, 'server.js')], { env: { ...process.env, PORT: PORT + 1 }, stdio: 'ignore' }); await sleep(1200);
  // the slow connection: every message waits LAG / 2 plus up to 15 ms, never out of order
  const web = http.createServer((q, s) => { if (q.url === '/') { s.setHeader('content-type', 'text/html'); s.end(require('fs').readFileSync(path.join(DIR, 'index.html'), 'utf8').replace(/setInterval\(updatePanels, ?150\);?/, m => m + 'window.__peek=s=>eval(s);')); return; }
    http.get({ port: PORT + 1, path: q.url }, r => { s.writeHead(r.statusCode, r.headers); r.pipe(s); }); }).listen(PORT);
  const slow = fn => { let at = 0; const Q = []; return m => { Q.push(m); at = Math.max(at, Date.now() + LAG / 2 + Math.random() * 15); setTimeout(() => fn(Q.shift()), at - Date.now()); }; };
  new WebSocket.Server({ server: web }).on('connection', c => {
    const u = new WebSocket('ws://localhost:' + (PORT + 1)), wait = []; const up = slow(m => u.readyState === 1 && u.send(m)), down = slow(m => c.readyState === 1 && c.send(m));
    c.on('message', m => u.readyState === 1 ? up(String(m)) : wait.push(String(m))); u.on('open', () => wait.forEach(up)); u.on('message', m => down(String(m))); c.on('close', () => u.close()); u.on('error', () => {});
  });
  const pw = require('playwright'), b = await pw.chromium.launch(); let bad = 0;
  try {
    const ctx = await b.newContext({ viewport: { width: 844, height: 390 }, deviceScaleFactor: 2, hasTouch: true, isMobile: true }), p = await ctx.newPage(), errs = [];
    const run = f => p.evaluate(s => window.__peek(s), '(' + f + ')()'); // the game's variables are private, so run inside it
    p.on('pageerror', e => errs.push(e.message)); await p.goto('http://localhost:' + PORT); await sleep(1500);
    await run(() => { localStorage.setItem('aa_tut', '1'); sendMsg({ t: 'create', name: 'Snap' }); }); await sleep(700);
    await run(() => sendMsg({ t: 'start' })); await p.waitForFunction(() => window.__peek("phase === 'playing' && info && info.al && !!renderMe"), null, { timeout: 15000 }); await sleep(1500);
    await run(() => {
      window.T = { ids: new Set(), shots: [], err: [], jump: [] }; const old = SND.play; SND.play = function (n, v, ...r) { if (n === 'pulse' && v === 1) T.shots.push(performance.now()); return old.call(this, n, v, ...r); };
      window.fire = (type, x, y) => canvas.dispatchEvent(new PointerEvent(type, { pointerId: 7, pointerType: 'touch', clientX: x, clientY: y, bubbles: true, cancelable: true }));
      canvas.setPointerCapture = () => {}; setInterval(() => { for (const n of snaps) for (const q of n.shots) if (q[4] === myId) T.ids.add(q[0]); }, 100);
    });
    const wait = [];
    for (let i = 0; i < 12; i++) { // separate presses, at every moment of the 1/20 s step
      await sleep(620 + i * 7);
      wait.push(await run(() => new Promise(done => { T.shots = []; const t = performance.now(); fire('pointerdown', 640, 250); fire('pointermove', 640 + 58, 250); setTimeout(() => fire('pointerup', 698, 250), 30); setTimeout(() => done(T.shots.length ? T.shots[0] - t : null), 560); })));
    }
    // the server must have fired them too, or they are only for show
    const served = await run(() => T.ids ? T.ids.size : 0);
    const turn = await run(() => new Promise(done => { // the thumb circles once a second while firing
      const t0 = performance.now(), err = [], back = [], track = new Map(); fire('pointerdown', 640, 250);
      const go = () => {
        const t = (performance.now() - t0) / 1000, a = t * 6.28; fire('pointermove', 640 + 58 * Math.cos(a), 250 + 58 * Math.sin(a));
        if (T.a !== undefined && renderMe) err.push(Math.abs(Math.atan2(Math.sin(renderMe.aim - T.a), Math.cos(renderMe.aim - T.a)))); T.a = a;
        if (typeof myShotsNow === 'function') for (const [id, , x, y, vx, vy] of myShotsNow([])) { const o = track.get(id); if (o) back.push(((x - o[0]) * vx + (y - o[1]) * vy) / (Math.hypot(vx, vy) || 1)); track.set(id, [x, y]); }
        if (t < 4) requestAnimationFrame(go); else { fire('pointerup', 640, 250); done({ err: err.reduce((s, v) => s + v, 0) / err.length * 57.3, back: back.length ? Math.min(...back) : null, frames: err.length, left: typeof ghosts === 'object' ? ghosts.length : null }); }
      }; go();
    }));
    for (let w = 0; w < 12; w++) { await run(`() => { info.w = ${w}; gunCd = 0; fire('pointerdown', 640, 250); fire('pointermove', 698, 262); }`).catch(() => {}); await sleep(260); await run(() => fire('pointerup', 698, 262)); }
    const ok = wait.filter(v => v !== null).sort((x, y) => x - y);
    console.log(JSON.stringify({ lag: LAG, presses: wait.length, answered: ok.length, firedByServer: served, medianMs: Math.round(ok[ok.length >> 1]), worstMs: Math.round(ok[ok.length - 1]), gunBehindThumbDeg: +turn.err.toFixed(1), shotStepBack: turn.back, frames: turn.frames, errors: errs }));
    if (opt('shots')) await p.screenshot({ path: opt('shots') }); if (errs.length || ok.length < wait.length || served < wait.length) bad = 1;
  } finally { await b.close(); srv.kill(); }
  process.exit(bad);
})().catch(e => { console.log('FAIL', e.message); process.exit(1); });
