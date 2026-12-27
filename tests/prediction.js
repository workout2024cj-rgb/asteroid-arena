// Rubber-banding check: a headless client with fake lag predicts its own ship exactly like the game client does, while
// flying, boosting and bumping into rocks. A "correction" is how far the predicted ship moves when a server update
// arrives. node tests/prediction.js [--dir dist] [--lag 120] [--jitter 40] [--seconds 30] [--port 4820]
const path = require('path'), fs = require('fs'), WebSocket = require('ws');
const live = require('../scripts/lib/liveserver'), { loadServer, rng } = require('../scripts/lib/headless');
const A = process.argv, opt = (n, d) => { const i = A.indexOf('--' + n); return i > 0 ? A[i + 1] : d; };
const DIR = path.resolve(opt('dir', path.join(__dirname, '../dist'))), LAG = +opt('lag', 120), JIT = +opt('jitter', 40), SEC = +opt('seconds', 30), PORT = +opt('port', 4820);
const { step } = loadServer(path.join(DIR, 'server.js')); // the build injects the same step() into both sides
const src = /const srv = (\{[\s\S]*?\});/.exec(fs.readFileSync(path.join(DIR, 'index.html'), 'utf8'));
const srvState = new Function('mine', 'info', 'return ' + src[1]); // the client's own way of reading its ship from a snapshot
const DT = 0.05, R = rng(4);

const S = live(path.join(DIR, 'server.js'), { port: PORT, matchSeconds: 600 });
const ws = new WebSocket('ws://localhost:' + PORT);
// timers with different delays can fire swapped, so each one releases the oldest message: a real connection never reorders
const line = () => { let at = 0; const Q = []; return fn => { Q.push(fn); at = Math.max(at, Date.now() + (LAG + (R() * 2 - 1) * JIT) / 2); setTimeout(() => Q.shift()(), at - Date.now()); }; };
const up = line(), down = line();
const send = o => up(() => ws.readyState === 1 && ws.send(JSON.stringify(o)));
let myId, walls = [], ast = new Map(), me = null, info = null, pending = [], seq = 0, t = 0, heading = 0, boost = 0, on = false;
const corr = [];
const rocks = () => [...ast.values()].filter(a => a[5] > 0).map(a => ({ x: a[2], y: a[3], r: a[4] * (0.55 + 0.45 * Math.sqrt(Math.max(0, a[5]) / a[6])) }));
ws.on('open', () => send({ t: 'create', name: 'Lag' }));
ws.on('message', d => { const m = JSON.parse(d); down(() => {
  if (m.t === 'welcome') { myId = m.id; send({ t: 'start' }); }
  if (m.t === 'world') { walls = m.walls.map(w => ({ x1: w[0], y1: w[1], x2: w[2], y2: w[3], r: w[4] })); for (const a of m.ast) ast.set(a[0], a); }
  if (m.t !== 's') return;
  for (const a of m.ad) a.length === 1 ? ast.delete(a[0]) : ast.set(a[0], a);
  info = m.full ? m.me : { ...info, ...m.me }; const mine = m.sh.find(x => x[0] === myId);
  if (!info.al || !mine) { me = null; pending = []; return; }
  const srv = srvState(mine, info);
  pending = pending.filter(p => p.seq > m.a);
  if (!me) { me = { ...srv }; return; }
  const ox = me.x, oy = me.y, r = rocks();
  me = { ...srv };
  for (const p of pending) step(me, p.inp, DT, walls, r);
  const e = Math.hypot(me.x - ox, me.y - oy);
  if (on && e < 250) corr.push(e); // bigger jumps are warps, which the client snaps
}); });

const fly = setInterval(() => {
  if (!me) return;
  t += DT;
  if (R() < DT / 0.8) { // change course: mostly straight at a nearby rock, to bump into things
    const near = rocks().map(k => [Math.hypot(k.x - me.x, k.y - me.y), k]).sort((a, b) => a[0] - b[0]).slice(0, 3);
    const k = near.length && R() < 0.7 ? near[R() * near.length | 0][1] : null;
    heading = k ? Math.atan2(k.y - me.y, k.x - me.x) : R() * 6.283;
    boost = R() < 0.45 ? 1 : 0;
  }
  const inp = { mx: +Math.cos(heading).toFixed(2), my: +Math.sin(heading).toFixed(2), ax: 0, ay: 0, b: boost };
  seq++; send({ t: 'i', q: seq, ...inp }); pending.push({ seq, inp });
  if (pending.length > 60) pending.shift();
  step(me, inp, DT, walls, rocks());
}, DT * 1000);
const safe = setInterval(() => S.run('for (const l of lobbies.values()) { l.nextEventAt = 1e9; for (const p of l.players.values()) { p.prot = 30; p.hull = p.maxHull; } }'), 500);
setTimeout(() => { on = true; }, 2000);
setTimeout(() => {
  clearInterval(fly); clearInterval(safe); ws.close(); S.close();
  const c = corr.sort((a, b) => a - b), q = p => +(c[Math.floor((c.length - 1) * p)] || 0).toFixed(1);
  console.log(JSON.stringify({ lagMs: LAG, jitterMs: JIT, updates: c.length, avgPx: +(c.reduce((a, b) => a + b, 0) / (c.length || 1)).toFixed(2), p95Px: q(0.95), p99Px: q(0.99), maxPx: q(1), over10pxPct: +(100 * c.filter(x => x > 10).length / (c.length || 1)).toFixed(1) }));
  if (S.errors.length) console.log(S.errors.slice(0, 3));
  process.exit(c.length > SEC * 8 && !S.errors.length ? 0 : 1);
}, (SEC + 2) * 1000);
