// A mean player: three real browser clients in one lobby who mash buttons, lock their phones, reload, leave and rejoin.
// Fails on any page error, server error, stuck screen or "undefined"/"NaN"/"{x}" text. node tests/mean.js [--dir dist] [--port 4840] [--seed 1] [--rounds 3]
const path = require('path'), fs = require('fs'), live = require('../scripts/lib/liveserver'), { rng } = require('../scripts/lib/headless'), { chromium } = require('playwright');
const A = process.argv, opt = (n, d) => { const i = A.indexOf('--' + n); return i > 0 ? A[i + 1] : d; };
const DIR = path.resolve(opt('dir', path.join(__dirname, '../dist'))), PORT = +opt('port', 4840), R = rng(+opt('seed', 1)), ROUNDS = +opt('rounds', 3);
const SHOTS = path.join(__dirname, '../.team/tmp/qa/mean'); fs.mkdirSync(SHOTS, { recursive: true });
const sleep = ms => new Promise(r => setTimeout(r, ms)), pick = a => a[R() * a.length | 0];
const problems = new Set(), bad = m => problems.add(m);

(async () => {
  const S = live(path.join(DIR, 'server.js'), { port: PORT, matchSeconds: 25 });
  const b = await chromium.launch(), who = [['Ann', { width: 844, height: 390 }, true], ['B<i>&"o', { width: 667, height: 375 }, true], ['Cyd_LongName', { width: 1366, height: 768 }, false]];
  const P = [];
  for (const [name, viewport, touch] of who) {
    const ctx = await b.newContext(touch ? { viewport, hasTouch: true, isMobile: true } : { viewport }), pg = await ctx.newPage(); pg.setDefaultTimeout(5000);
    pg.on('pageerror', e => bad(`${name} pageerror: ${String(e.stack || e).slice(0, 400)}`));
    pg.on('console', m => { if (m.type() === 'error' && !/favicon|ERR_|Failed to load/.test(m.text())) bad(`${name} console: ${m.text().slice(0, 200)}`); });
    await pg.addInitScript(() => { try { localStorage.setItem('aa_tut', '1'); } catch (_) {} });
    await pg.goto(S.url); P.push({ name, pg, touch, viewport });
  }
  const srv = js => S.run(`(() => { const l = [...lobbies.values()].pop(); if (!l) return; const hs = [...l.players.values()].filter(q => !q.bot); ${js} })()`);
  const shown = (c, s) => c.pg.isVisible(s).catch(() => false);
  const hit = (c, s) => c.pg.locator(s).first().click({ timeout: 800, force: false }).then(() => true, () => false);
  const text = async (c, where) => {
    const t = await c.pg.evaluate(() => document.body.innerText).catch(() => '');
    const m = t.match(/.{0,30}(undefined|\bNaN\b|\[object|\{[a-zA-Z]+\}).{0,30}/); if (m) bad(`${c.name} ${where}: odd text "${m[0].replace(/\n/g, ' ')}"`);
  };
  const shot = (c, n) => c.pg.screenshot({ path: path.join(SHOTS, `${c.name.slice(0, 3)}-${n}.png`) }).catch(() => {});
  async function join(c, code) {
    await c.pg.waitForFunction(() => !document.getElementById('joinBtn').disabled, null, { timeout: 8000 });
    await c.pg.fill('#nameInput', c.name); await c.pg.fill('#codeInput', code); await c.pg.click('#joinBtn');
  }
  async function mash(c, seconds) {
    const end = Date.now() + seconds * 1000, { width: w, height: h } = c.viewport;
    const cdp = c.touch ? await c.pg.context().newCDPSession(c.pg) : null;
    const T = (type, pts) => cdp.send('Input.dispatchTouchEvent', { type, touchPoints: pts }).catch(() => {});
    while (Date.now() < end) {
      const r = R();
      if (r < 0.35) { // fly and shoot
        if (cdp) { const x = w * 0.75, y = h * 0.6, a = R() * 6.28; await T('touchStart', [{ x: w * 0.15, y: h * 0.7, id: 1 }]); await T('touchStart', [{ x: w * 0.15, y: h * 0.7, id: 1 }, { x, y, id: 2 }]); await T('touchMove', [{ x: w * 0.15 + Math.cos(a) * 50, y: h * 0.7 + Math.sin(a) * 50, id: 1 }, { x: x + Math.cos(a) * 60, y: y + Math.sin(a) * 60, id: 2 }]); await sleep(200 + R() * 900); if (R() < 0.3) await hit(c, '#swapBtn'); await T('touchEnd', []); }
        else { await c.pg.mouse.move(R() * w, R() * h); const k = pick(['w', 'a', 's', 'd']); await c.pg.keyboard.down(k); await c.pg.mouse.down(); await sleep(200 + R() * 900); if (R() < 0.3) await c.pg.keyboard.press('q'); await c.pg.mouse.up(); await c.pg.keyboard.up(k); }
      } else if (r < 0.6) await hit(c, pick(['#shopBtn', '#shopBtn', '#tabUp', '#tabWp', '#tabIt', '#shopClose', '#shopList button:not([disabled])', '#shopList button:not([disabled])']));
      else if (r < 0.72) await hit(c, pick(['#boostBtn', '#decoyBtn', '#swapBtn', '#warpBtn', '#emBtn', '#emotes button', '#lbBtn', '#boardClose', '#muteBtn']));
      else if (r < 0.78 && !c.touch) await c.pg.keyboard.press(pick([' ', 'e', 'q', 'r', 'b', 'h', 'Tab', 'Escape', '1', '2']));
      else if (r < 0.84) await c.pg.mouse.click(R() * w, R() * h).catch(() => {});
      else srv(`for (const p of hs) { p.cash = 9000; const b = l.bases.get(p.team); if (b && p.alive && Math.random() < 0.3) { p.x = b.x; p.y = b.y; } if (Math.random() < 0.15 && p.alive && l.state === 'playing') { p.prot = 0; damage(l, p, 9999, [...l.players.values()].find(q => q !== p)); } }`);
      await sleep(40);
    }
    if (cdp) await cdp.detach().catch(() => {});
  }
  const [a, c2, c3] = P;
  try {
    for (let round = 0; round < ROUNDS; round++) {
      const host = P[round % 3];
      for (const c of P) if (!(await shown(c, '#menu'))) { await c.pg.reload(); }
      await sleep(500);
      for (const c of P) if (await shown(c, '#howto')) await hit(c, '#howBack');
      await host.pg.waitForFunction(() => !document.getElementById('createBtn').disabled, null, { timeout: 8000 });
      await host.pg.fill('#nameInput', host.name); await host.pg.click('#createBtn'); await host.pg.waitForSelector('#lobby:not(.hidden)');
      const code = S.run('[...lobbies.values()].pop().code');
      for (const c of P) if (c !== host) await join(c, code);
      await sleep(400);
      await hit(host, pick(['#modeFfa', '#modeTeam', '#modeGun'])); await hit(host, `#lenSeg [data-m="${pick([5, 10, 20])}"]`); for (let i = R() * 6 | 0; i > 0; i--) await hit(host, '#twNext');
      for (let i = R() * 7 | 0; i > 0; i--) await hit(host, '#addBotBtn');
      for (const c of P) { if (R() < 0.6) await hit(c, '#teamBtn'); await text(c, 'lobby'); await shot(c, `r${round}-lobby`); }
      await hit(host, '#startBtn'); await sleep(800);
      for (const c of P) if (!(await shown(c, '#ui'))) bad(`${c.name} round ${round}: did not enter the match`);
      await Promise.all(P.map(c => mash(c, 5)));
      for (const c of P) { await text(c, 'match'); await shot(c, `r${round}-match`); }
      // one locks the phone and comes back, one reloads the page, one leaves and types the code again
      const [x, y, z] = [P[(round + 1) % 3], P[(round + 2) % 3], P[round % 3]];
      await x.pg.evaluate(() => { Object.defineProperty(document, 'visibilityState', { configurable: true, get: () => 'hidden' }); document.dispatchEvent(new Event('visibilitychange')); for (const w of []) w; });
      await y.pg.reload(); await sleep(2500);
      await x.pg.evaluate(() => { Object.defineProperty(document, 'visibilityState', { configurable: true, get: () => 'visible' }); document.dispatchEvent(new Event('visibilitychange')); });
      if (!(await shown(y, '#ui'))) { bad(`${y.name} round ${round}: reload did not rejoin the match`); await shot(y, `r${round}-reload`); }
      if (await shown(z, '#lbBtn')) { await hit(z, '#lbBtn'); if (await hit(z, '#quitBtn')) { await hit(z, '#quitBtn'); await sleep(600); if (await shown(z, '#menu')) await join(z, code).catch(e => bad(`${z.name} could not rejoin after leaving: ${e.message.split('\n')[0]}`)); } }
      await sleep(600);
      await Promise.all(P.map(c => mash(c, 4)));
      srv('l.t = l.dur - 0.3;'); await sleep(1500);
      for (const c of P) if (!(await shown(c, '#end'))) { bad(`${c.name} round ${round}: no end screen`); await shot(c, `r${round}-noend`); }
      for (const c of P) { await text(c, 'end'); await shot(c, `r${round}-end`); }
      // rematch: two vote, then the third leaves; the match must restart
      const voters = [P[0], P[1]];
      for (const c of voters) await hit(c, '#againBtn');
      if (await shown(P[2], '#end')) await hit(P[2], '#endLeaveBtn');
      await sleep(1200);
      for (const c of voters) if (!(await shown(c, '#ui')) || await shown(c, '#end')) { bad(`${c.name} round ${round}: rematch did not start`); await shot(c, `r${round}-rematch`); }
      await Promise.all(voters.map(c => mash(c, 2)));
      for (const c of P) { if (await shown(c, '#ui')) { await c.pg.reload(); await sleep(300); await c.pg.evaluate(() => localStorage.removeItem('aa_sess')); await c.pg.reload(); } else if (await shown(c, '#end')) await hit(c, '#endLeaveBtn'); else if (await shown(c, '#lobby')) await hit(c, '#leaveBtn'); }
      await sleep(500);
      console.log(`round ${round + 1}/${ROUNDS} done, ${problems.size} problems so far`);
    }
  } catch (e) { bad('test script: ' + e.message.split('\n').slice(0, 4).join(' ')); for (const c of P) await shot(c, 'stuck'); }
  for (const e of S.errors) bad('server: ' + String(e).slice(0, 400));
  for (const m of problems) console.log('PROBLEM ' + m);
  console.log(`${problems.size} problems; screenshots in ${SHOTS}`);
  await b.close(); S.close(); process.exit(problems.size ? 1 : 0);
})();
