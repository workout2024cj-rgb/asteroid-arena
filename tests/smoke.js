// Browser smoke test: menu -> how to play -> practice -> play -> shop -> weapons -> death -> end screen, on phone and PC sizes.
// node tests/smoke.js [--dir dist] [--only phone|pc] [--shots .team/tmp/shots] [--port 4800] [--throttle 4]
const path = require('path'), fs = require('fs'), { fork } = require('child_process');
const A = process.argv, opt = (n, d) => { const i = A.indexOf('--' + n); return i > 0 ? A[i + 1] : d; };
const DIR = path.resolve(opt('dir', path.join(__dirname, '../dist'))), SHOTS = path.resolve(opt('shots', path.join(__dirname, '../.team/tmp/shots'))), PORT = +opt('port', 4800), only = opt('only'), THROTTLE = +opt('throttle', 0);
const sleep = ms => new Promise(r => setTimeout(r, ms));

async function run(kind) {
  const { chromium } = require('playwright'), live = require('../scripts/lib/liveserver');
  const S = live(path.join(DIR, 'server.js'), { port: PORT + (kind === 'pc' ? 1 : 0), matchSeconds: 45 });
  const out = { kind, errors: [], checks: {}, fps: null }, ok = (n, v) => { out.checks[n] = !!v; };
  const b = await chromium.launch({ args: ['--autoplay-policy=no-user-gesture-required'] });
  try {
    const ctx = await b.newContext(kind === 'phone' ? { viewport: { width: 844, height: 390 }, hasTouch: true, isMobile: true, deviceScaleFactor: 2 } : { viewport: { width: 1366, height: 768 } });
    const pg = await ctx.newPage(); pg.setDefaultTimeout(8000);
    pg.on('pageerror', e => out.errors.push('pageerror: ' + (e.stack || e)));
    pg.on('console', m => { if (m.type() === 'error' && !/favicon/.test(m.text())) out.errors.push('console: ' + m.text()); });
    await pg.addInitScript(() => { // measures the time each frame's own code takes
      const raf = window.requestAnimationFrame.bind(window); window.__f = [];
      window.requestAnimationFrame = fn => raf(t => { const a = performance.now(); fn(t); window.__f.push([a, performance.now() - a]); if (window.__f.length > 5000) window.__f.shift(); });
      const NW = window.WebSocket; window.__ws = []; window.WebSocket = class extends NW { constructor(...a) { super(...a); window.__ws.push(this); } };
    });
    const shot = n => pg.screenshot({ path: path.join(SHOTS, `${kind}-${n}.png`) });
    const tap = async s => { await (kind === 'phone' ? pg.tap(s) : pg.click(s)); };
    const srv = js => S.run(`(() => { const l = [...lobbies.values()].pop(), p = l && [...l.players.values()].find(q => !q.bot); ${js} })()`);
    const vis = s => pg.isVisible(s);
    await pg.goto(S.url);
    await pg.waitForFunction(() => !document.getElementById('practiceBtn').disabled); await sleep(800);
    await shot('1-menu'); ok('menu', await vis('#createBtn'));
    await tap('#menuHowBtn'); await sleep(300); await shot('2-howto'); ok('howto', await vis('#howBack')); await tap('#howBack');
    await tap('#createBtn'); await pg.waitForSelector('#lobby:not(.hidden)'); await tap('#addBotBtn'); await tap('#addBotBtn'); await sleep(500); await shot('3-lobby');
    ok('lobby bots', await pg.locator('#playerList li').count() >= 3);
    await tap('#leaveBtn'); await pg.waitForSelector('#menu:not(.hidden)');
    await tap('#practiceBtn'); await pg.waitForSelector('#ui:not(.hidden)'); await sleep(1200); await shot('4-tutorial');
    if (await vis('#tutSkip')) await tap('#tutSkip');
    srv(`p.cash = 9000;`); await sleep(400);
    if (!(await vis('#shop'))) await tap('#shopBtn');
    await pg.waitForSelector('#shop:not(.hidden)'); await sleep(250); await shot('5-shop-upgrades');
    await tap('#tabWp'); await sleep(250); await shot('6-shop-weapons');
    ok('shop lists weapons', (await pg.locator('#shopList > *').count()) >= 8);
    await tap('#shopClose');
    // fly and shoot with every weapon next to a bot
    const clear = `p.x = -300; p.y = 1000; p.vx = p.vy = 0; for (const [id, r] of l.world.asteroids) if (Math.hypot(r.x + 200, r.y - 1000) < 330) { r.x = 1500; r.y = 1500; l.astChanged.add(id); }`;
    srv(clear); await sleep(300); const from = srv('return [p.x, p.y];'); // open space, so walls and rocks can't block the check
    let cdp, hold = async () => {}, release = async () => {};
    if (kind === 'phone') {
      cdp = await ctx.newCDPSession(pg);
      const T = (type, pts) => cdp.send('Input.dispatchTouchEvent', { type, touchPoints: pts });
      hold = async (ax = 1, ay = 0) => { await T('touchStart', [{ x: 120, y: 280, id: 1 }]); await T('touchStart', [{ x: 120, y: 280, id: 1 }, { x: 600, y: 230, id: 2 }]); await T('touchMove', [{ x: 170, y: 265, id: 1 }, { x: 600 + ax * 58, y: 230 + ay * 58, id: 2 }]); };
      release = () => T('touchEnd', []);
    } else {
      hold = async (ax = 1, ay = 0) => { await pg.mouse.move(683 + ax * 250, 384 + ay * 250); await pg.keyboard.down('d'); await pg.mouse.down(); };
      release = async () => { await pg.keyboard.up('d'); await pg.mouse.up(); };
    }
    if (THROTTLE) await (cdp || (cdp = await ctx.newCDPSession(pg))).send('Emulation.setCPUThrottlingRate', { rate: THROTTLE });
    await hold(); await sleep(1500); ok('ship moves', (([x, y]) => Math.hypot(x - from[0], y - from[1]) > 60)(srv('return [p.x, p.y];')));
    const ids = S.run('WEAPON_IDS.slice()');
    await pg.evaluate(() => { window.__f.length = 0; });
    for (const w of ids) {
      srv(`p.alive || respawn(l, p); p.prot = 0; ${clear} p.hull = p.maxHull = 400; p.owned.add('${w}'); p.slots[0] = '${w}'; p.active = 0; p.weapon = '${w}'; p.charge = 0; p.fireCd = 0; let i = 0; for (const q of l.players.values()) if (q !== p) { q.alive || respawn(l, q); q.prot = 0; q.x = p.x + 170; q.y = p.y + (i++ - 1) * 70; q.vx = q.vy = 0; q.hull = 200; }`);
      await sleep(w === 'gravity' ? 1500 : 850); await shot('7-weapon-' + w);
    }
    out.fps = await pg.evaluate(() => { const f = window.__f, n = f.length; if (n < 2) return null; const c = f.map(x => x[1]).sort((a, b) => a - b); return { fps: +(1000 * (n - 1) / (f[n - 1][0] - f[0][0])).toFixed(1), frameCodeAvgMs: +(c.reduce((a, b) => a + b, 0) / n).toFixed(2), frameCodeP95Ms: +c[Math.floor(n * .95)].toFixed(2) }; });
    await release();
    ok('health', srv('return p.lastSeq;') > 50);
    srv(`p.prot = 0; const q = [...l.players.values()].find(z => z !== p); damage(l, p, 9999, q);`); await sleep(700); await shot('8-death'); ok('death screen', await vis('#death'));
    await tap('#lbBtn').catch(() => {}); await sleep(400); await shot('9-leaderboard'); await tap('#boardClose').catch(() => {});
    srv('l.t = MATCH_SECONDS - 0.5;'); await pg.waitForSelector('#end:not(.hidden)'); await sleep(900); await shot('10-end'); ok('end screen', await vis('#endLeaveBtn'));
    await tap('#endLeaveBtn'); await sleep(500); ok('back to menu', await vis('#menu'));
  } catch (e) { out.errors.push('test: ' + e.message.split('\n').slice(0, 3).join(' ')); }
  out.errors.push(...S.errors.map(e => 'server: ' + e));
  await b.close(); S.close();
  out.pass = !out.errors.length && Object.values(out.checks).every(Boolean);
  return out;
}
if (process.env.SMOKE_KIND) run(process.env.SMOKE_KIND).then(r => { process.send(r); setTimeout(() => process.exit(0), 100); });
else {
  fs.mkdirSync(SHOTS, { recursive: true });
  Promise.all((only ? [only] : ['phone', 'pc']).map(k => new Promise(r => { const c = fork(__filename, A.slice(2), { env: { ...process.env, SMOKE_KIND: k } }); let got; c.on('message', m => { got = m; }); c.on('exit', () => r(got || { kind: k, pass: false, errors: ['test process crashed'] })); }))).then(rs => {
    for (const r of rs) { console.log(`${r.pass ? 'PASS' : 'FAIL'} ${r.kind}`, JSON.stringify(r.checks), r.fps ? JSON.stringify(r.fps) : ''); for (const e of r.errors.slice(0, 8)) console.log('   ' + e.slice(0, 600)); }
    console.log('screenshots: ' + SHOTS); process.exit(rs.every(r => r.pass) ? 0 : 1);
  });
}
