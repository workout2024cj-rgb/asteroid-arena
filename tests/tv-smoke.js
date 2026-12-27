// Party Mode in a real browser: one TV and two phones play a whole evening in short: party -> match -> replay -> end -> next match
// by itself. node tests/tv-smoke.js [--dir dist] [--size 1080|768] [--shots .team/tmp/Tester/tv] [--port 4860] [--seconds 50]
// Without --size both TV sizes run, one after the other (about 2.5 minutes each). Buttons are found by their words in strings.js.
const path = require('path'), fs = require('fs'), os = require('os');
const A = process.argv, opt = (n, d) => { const i = A.indexOf('--' + n); return i > 0 ? A[i + 1] : d; };
const DIR = path.resolve(opt('dir', path.join(__dirname, '../dist'))), SHOTS = path.resolve(opt('shots', path.join(__dirname, '../.team/tmp/Tester/tv'))), PORT = +opt('port', 4860), SECONDS = +opt('seconds', 50);
const SIZES = { 1080: [1920, 1080], 768: [1366, 768] }, sleep = ms => new Promise(r => setTimeout(r, ms)), QR = require('./qr');
const TV = new Function(fs.readFileSync(path.join(__dirname, '../src/client/strings.js'), 'utf8') + ';return STRINGS.tv;')();

async function run(size) {
  const [W, H] = SIZES[size], minText = size === '1080' ? 28 : 20, out = { errors: [], checks: [] };
  const ok = (name, v, info) => { out.checks.push([name, !!v, info]); console.log(`${v ? 'ok  ' : 'FAIL'} ${size} ${name}${info ? '  (' + info + ')' : ''}`); return !!v; };
  // the same page with one extra line, so the test can look inside (camera, replay); the build itself is not touched
  const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'tv-')); fs.cpSync(DIR, tmp, { recursive: true });
  const html = path.join(tmp, 'index.html'), page = fs.readFileSync(html, 'utf8'), hook = page.replace(/setInterval\(updatePanels, ?150\);?/, m => m + 'window.__peek=s=>eval(s);');
  if (hook === page) throw new Error('could not add the test hook'); fs.writeFileSync(html, hook);
  const S = require('../scripts/lib/liveserver')(path.join(tmp, 'server.js'), { port: PORT, matchSeconds: SECONDS });
  const srv = js => S.run(`(() => { const l = [...lobbies.values()].pop(), P = l ? [...l.players.values()] : [], H = P.filter(p => !p.bot); ${js} })()`);
  const b = await require('playwright').chromium.launch({ args: ['--autoplay-policy=no-user-gesture-required'] });
  const watch = (pg, who) => {
    pg.setDefaultTimeout(8000); pg.on('pageerror', e => out.errors.push(`${who}: ${e.stack || e}`));
    pg.on('console', m => { if (m.type() === 'error' && !/favicon/.test(m.text())) out.errors.push(`${who} console: ${m.text()}`); });
    return pg;
  };
  try {
    const tv = watch(await (await b.newContext({ viewport: { width: W, height: H } })).newPage(), 'TV'), peek = js => tv.evaluate(s => window.__peek(s), js);
    const shot = (n, pg = tv) => pg.screenshot({ path: path.join(SHOTS, `${size}-${n}.png`) });
    const btn = (text, pg = tv) => pg.locator('button:visible', { hasText: text }).first();
    const waitFor = async (f, ms, step = 200) => { const t = Date.now(); for (;;) { const v = await f().catch(() => false); if (v) return v; if (Date.now() - t > ms) return false; await sleep(step); } };
    const looks = async (name, root) => { // small or cut-off words, and blocks lying on top of each other
      const r = await tv.evaluate(([root, min]) => {
        const bad = [], blocks = [], seen = e => { const c = getComputedStyle(e); return c.visibility !== 'hidden' && +c.opacity > 0.1 && e.getClientRects().length; };
        for (const e of document.querySelectorAll(root + ' *')) {
          const own = [...e.childNodes].some(n => n.nodeType === 3 && n.data.trim()); if (!own || !seen(e)) continue;
          const c = getComputedStyle(e), q = e.getBoundingClientRect(), t = e.textContent.trim().slice(0, 24); let zoom = 1; for (let p = e; p && p !== document.documentElement; p = p.parentElement) zoom *= +getComputedStyle(p).zoom || 1;
          const px = parseFloat(c.fontSize) * (e.currentCSSZoom ? e.currentCSSZoom : zoom); if (px < min - 0.5) bad.push(`"${t}" is ${px.toFixed(0)} px`);
          if (q.right > innerWidth + 1 || q.bottom > innerHeight + 1 || q.left < -1 || q.top < -1) bad.push(`"${t}" is off the screen`);
        }
        const top = document.querySelector(root); if (top) for (const e of top.children) if (seen(e) && e.tagName !== 'CANVAS') { const q = e.getBoundingClientRect(); if (q.width * q.height > 100 && q.width * q.height < innerWidth * innerHeight * 0.6) blocks.push([e.id || e.className || e.tagName, q]); }
        for (let i = 0; i < blocks.length; i++) for (let j = 0; j < i; j++) { const p = blocks[i][1], q = blocks[j][1], w = Math.min(p.right, q.right) - Math.max(p.left, q.left), h = Math.min(p.bottom, q.bottom) - Math.max(p.top, q.top); if (w > 4 && h > 4) bad.push(`${blocks[i][0]} lies on ${blocks[j][0]}`); }
        return { bad: [...new Set(bad)], any: !!top && seen(top) };
      }, [root, minText]);
      ok(`${name}: readable, nothing overlaps`, r.any && !r.bad.length, r.any ? r.bad.slice(0, 6).join('; ') : root + ' is not on screen');
    };

    // ---- the PC opens TV mode, starts a party
    await tv.goto(S.url); await tv.waitForFunction(() => !document.getElementById('practiceBtn').disabled);
    await shot('01-menu'); ok('the menu has a TV mode button', await btn(TV.menu).isVisible().catch(() => false));
    await tv.goto(S.url + '?tv=1&castlog=1'); await sleep(1200); await shot('02-ask');
    if (!ok('?tv=1 asks: party or running game', await btn(TV.party).isVisible().catch(() => false) && await btn(TV.watchGo).isVisible().catch(() => false))) throw new Error('no way to start a party yet');
    await btn(TV.party).click(); await waitFor(async () => srv('return l && l.party'), 4000);
    const code = srv('return l.code'); await tv.waitForSelector('#tvLobby', { state: 'visible' }); await sleep(900); await shot('03-lobby-empty');
    const digits = await tv.evaluate(code => { const e = [...document.querySelectorAll('#tvLobby *')].filter(e => e.textContent.replace(/\s/g, '') === code && e.getClientRects().length).pop(); return e ? { h: parseFloat(getComputedStyle(e).fontSize) * (e.currentCSSZoom || 1) } : null; }, code);
    ok('the code is big', digits && digits.h >= (size === '1080' ? 120 : 85), digits ? digits.h.toFixed(0) + ' px' : 'code not found');
    ok('the QR code can be scanned', ...await scan(tv, b, code, size));

    // ---- two phones come in by the link, one of them locks up a bit later
    const phones = [];
    for (const [i, w, h] of [[0, 844, 390], [1, 667, 375]]) {
      const pg = watch(await (await b.newContext({ viewport: { width: w, height: h }, hasTouch: true, isMobile: true })).newPage(), 'phone ' + (i + 1)); phones.push(pg);
      await pg.goto(`${S.url}?code=${code}`); await pg.waitForFunction(() => !document.getElementById('joinBtn').disabled); await pg.fill('#nameInput', i ? 'Alexandrinax' : 'Sam');
      if (!i) await shot('04-phone-menu', pg);
      await pg.locator('button:visible', { hasText: /join/i }).first().tap(); await pg.waitForSelector('#lobby:not(.hidden)');
    }
    for (let i = 0; i < 6; i++) { await btn(TV.addBot).click().catch(() => {}); await sleep(120); }
    ok('8 ships and the TV is none of them', await waitFor(async () => srv('return P.length') === 8, 3000), srv('return P.length') + ' ships'); await sleep(700);
    await shot('05-lobby-full'); await shot('06-phone-lobby', phones[0]); await looks('TV lobby', '#tvLobby');
    ok('phones say the TV starts it', (await phones[0].locator('#lobby').innerText()).includes(TV.phoneWait));

    // ---- start: intro on the TV, "look up" on the phones, then the match
    const asked = Date.now(); await btn(new RegExp('^\\s*' + TV.start + '\\s*$')).click(); await sleep(2500); await shot('07-intro'); await shot('08-phone-soon', phones[0]);
    ok('phones say look up', (await phones[0].locator('body').innerText()).includes(TV.phoneSoon));
    if (!ok('the match starts by itself after the intro', await waitFor(async () => srv('return l.state') === 'playing', 20000), ((Date.now() - asked) / 1000).toFixed(1) + ' s after Start')) throw new Error('no match');
    for (const pg of phones) { const s = pg.locator('#tutSkip'); if (await s.isVisible().catch(() => false)) await s.tap(); }
    ok('the broadcast graphics are up', await waitFor(() => tv.isVisible('#tvAir'), 6000)); ok('the camera is running', await waitFor(() => peek('cast.on'), 4000));
    const late = await peek('(global ? global.tl : null)').catch(() => null); if (late !== null) ok('the TV runs a little behind', Math.abs(late - srv('return l.dur - l.t') - 1.4) < 1.6, `${(late - srv('return l.dur - l.t')).toFixed(1)} s, whole seconds only`);
    await sleep(2500); await shot('09-air'); await looks('on air', '#tvAir'); await shot('10-phone-match', phones[0]);
    // something happens: the leader is shot down with a revenge and a full-charge sniper flavour
    const kill = () => srv('const v = H[0], k = P.find(p => p.bot && p.alive); if (!v.alive || !k) return 0; v.prot = 0; v.bub = 0; v.score += 3000; k.revengeOn = v.id; k.x = v.x + 250; k.y = v.y; damage(l, v, 9999, k, { w: "sniper" }); return 1;');
    await waitFor(async () => kill(), 5000); await sleep(1900); await shot('11-kill');
    const onAir = await waitFor(() => peek('cast.replay'), 9000, 100); if (onAir) { await sleep(500); await shot('12-replay'); }
    ok('the leader going down gets a replay', onAir); if (onAir) ok('and it ends by itself', await waitFor(async () => !(await peek('cast.replay')), 9000));
    await looks('on air after a replay', '#tvAir');
    const frames = await tv.evaluate(() => new Promise(r => { let n = 0; const t = performance.now(), f = () => { n++; performance.now() - t > 2000 ? r(n / 2) : requestAnimationFrame(f); }; f(); })); out.fps = frames;
    // TV refresh in the middle of the match
    await tv.reload(); ok('refresh: the TV is back on the match and still the host', await waitFor(async () => await peek('cast.on') && srv('return l.hostId === l.party && viewers(l).length === 1'), 6000)); await sleep(2000); await shot('13-after-refresh');

    // ---- the end, then the next match without a single click
    srv('l.t = Math.max(l.t, l.dur - 3);'); await waitFor(async () => srv('return l.state') === 'ended', 6000); const ended = Date.now();
    ok('the end show comes', await waitFor(() => tv.isVisible('#tvEnd'), 20000));
    for (let i = 0; i < 8 && srv('return l.state') === 'ended'; i++) { await shot(`14-end-${i}`); if (i === 3) await shot('15-phone-end', phones[0]); if (i === 4) await looks('end show', '#tvEnd'); await sleep(4000); }
    ok('the next match starts by itself', await waitFor(async () => srv('return l.state') === 'playing', 50000), ((Date.now() - ended) / 1000).toFixed(0) + ' s after the whistle');
    ok('the TV shows it too', await waitFor(() => tv.isVisible('#tvAir'), 8000)); await sleep(2500); await shot('16-second-match');
    const log = await tv.evaluate(() => window.__castLog || []); if (log.length) { const gaps = log.slice(1).map((e, i) => e[0] - log[i][0]); out.cuts = log.length; console.log('     camera cuts:', log.length, 'shortest shot', Math.min(...gaps).toFixed(1)); }
  } catch (e) { out.errors.push('test stopped: ' + e.message.split('\n').slice(0, 3).join(' ')); }
  out.errors.push(...S.errors.map(e => 'server: ' + e)); await b.close(); S.close(); fs.rmSync(tmp, { recursive: true, force: true });
  ok('no errors anywhere', !out.errors.length); for (const e of out.errors.slice(0, 8)) console.log('     ' + e.slice(0, 500));
  console.log(`     ${size}: ${out.checks.filter(c => c[1]).length} of ${out.checks.length} ok, frames per second here: ${out.fps || '-'} (this machine draws without a graphics card)`);
  return out.checks.every(c => c[1]);
}

// Finds the QR code in a screenshot of the TV lobby and reads it, like a phone camera would
async function scan(tv, browser, code, size) {
  const png = (await tv.screenshot()).toString('base64'), pg = await (await browser.newContext()).newPage();
  const q = await pg.evaluate(async src => {
    const im = new Image(); im.src = 'data:image/png;base64,' + src; await im.decode(); const c = document.createElement('canvas'); c.width = im.width; c.height = im.height; const x = c.getContext('2d'); x.drawImage(im, 0, 0);
    const d = x.getImageData(0, 0, c.width, c.height).data, W = c.width, H = c.height, dark = (px, py) => { const i = (py * W + px) * 4; return d[i] + d[i + 1] + d[i + 2] < 300 ? 1 : 0; };
    // a corner square seen along a line is dark light dark light dark in the ratio 1 1 3 1 1
    const hits = []; for (let y = 0; y < H; y += 2) { const runs = []; let s = 0; for (let px = 1; px <= W; px++) if (px === W || dark(px, y) !== dark(px - 1, y)) { runs.push([dark(px - 1, y), s, px - s]); s = px; }
      for (let i = 2; i < runs.length - 2; i++) { const w = runs.slice(i - 2, i + 3), u = w.reduce((a, r) => a + r[2], 0) / 7; if (w[2][0] && u >= 4 && [1, 1, 3, 1, 1].every((k, j) => Math.abs(w[j][2] - k * u) < u * 0.4)) hits.push([w[0][1], y, u]); } }
    if (!hits.length) return null;
    const u = hits.map(h => h[2]).sort((a, b) => a - b)[hits.length >> 1], ok = hits.filter(h => Math.abs(h[2] - u) < u * 0.15), left = Math.min(...ok.map(h => h[0])), right = Math.max(...ok.map(h => h[0])) + 7 * u; let top = Math.min(...ok.map(h => h[1])); 
    const mid = Math.round(left + 3.5 * u); while (top > 0 && !(dark(mid, top) && !dark(mid, top - 1) && top < Math.min(...ok.map(h => h[1])) - u)) top--; // up to the outer edge
    const n = Math.round((right - left) / u), m = (right - left) / n; return { n, m, rows: [...Array(n)].map((_, r) => [...Array(n)].map((_, k) => dark(Math.round(left + (k + 0.5) * m), Math.round(top + (r + 0.5) * m)))) };
  }, png); await pg.context().close();
  if (!q) return [false, 'no QR code found on the screen'];
  try { const text = QR.read(q.rows), good = text.includes('code=' + code) && q.n * q.m >= (size === '1080' ? 230 : 160) && q.m >= (size === '1080' ? 8 : 5); return [good, `${text}, ${Math.round(q.n * q.m)} px wide, dots of ${q.m.toFixed(1)} px`]; } catch (e) { return [false, `found one of ${q.n}x${q.n}, but: ${e.message}`]; }
}
(async () => {
  fs.mkdirSync(SHOTS, { recursive: true }); let good = true;
  for (const s of opt('size') ? [opt('size')] : ['1080', '768']) good = await run(s) && good;
  console.log((good ? 'PASS' : 'FAIL') + '   pictures: ' + SHOTS); process.exit(good ? 0 : 1);
})();
