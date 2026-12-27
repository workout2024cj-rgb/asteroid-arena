// Load test: starts the real server, joins fake players over real WebSockets, and measures tick time, CPU, memory and bandwidth.
// node scripts/load.js [--file dist/server.js] [--clients 8] [--bots 0] [--lobbies 1] [--seconds 60] [--port 4710] [--prof] [--tv 1]   (--tv: a TV hosts each lobby and watches)
//   full house: --clients 8      typical night: --clients 4 --bots 4
const { fork } = require('child_process'), path = require('path'), WebSocket = require('ws'), http = require('http'), zlib = require('zlib');
const A = process.argv, opt = (n, d) => { const i = A.indexOf('--' + n); return i > 0 ? A[i + 1] : d; };
const file = path.resolve(opt('file', path.join(__dirname, '../dist/server.js'))), C = +opt('clients', 8), B = +opt('bots', 0), L = +opt('lobbies', 1), SEC = +opt('seconds', 60), PORT = +opt('port', 4710), TV = +opt('tv', 0);
const sleep = ms => new Promise(r => setTimeout(r, ms));
const args = ['--expose-gc']; if (A.includes('--prof')) args.push('--cpu-prof', '--cpu-prof-dir=' + path.join(__dirname, '../.team/tmp/prof'));
const srv = fork(file, [], { execArgv: [...args, '-r', path.join(__dirname, 'lib/probe.js')], env: { ...process.env, PORT, MATCH_SECONDS: String(SEC + 60) }, stdio: ['ignore', 'inherit', 'inherit', 'ipc'] });
const ask = q => new Promise(r => { srv.once('message', r); srv.send(q); });
const get = (url, headers = {}) => new Promise((r, j) => http.get({ port: PORT, path: url, headers }, s => { const b = []; s.on('data', d => b.push(d)); s.on('end', () => r({ status: s.statusCode, headers: s.headers, bytes: Buffer.concat(b).length })); }).on('error', j));

class Client {
  constructor(i) { this.i = i; this.bytes = 0; this.msgs = 0; this.gaps = []; this.seq = 0; this.big = 0; this.errs = 0; }
  open(join, tv) { this.tv = tv;
    return new Promise((res, rej) => {
      this.ws = new WebSocket('ws://localhost:' + PORT);
      this.ws.on('open', () => this.ws.send(JSON.stringify(tv ? { t: 'create', tv: 1 } : join ? { t: 'join', code: join, name: 'Load' + this.i } : { t: 'create', name: 'Load' + this.i })));
      this.ws.on('error', rej);
      this.ws.on('message', (d, bin) => {
        this.bytes += d.length; this.msgs++; this.big = Math.max(this.big, d.length);
        if (this.last) this.gaps.push(performance.now() - this.last); this.last = performance.now();
        if (bin) return;
        const m = JSON.parse(d);
        if (m.t === 'welcome') { this.id = m.id; res(m.code); }
        if (m.t === 'error') { this.errs++; rej(new Error(m.msg)); }
        if (m.t === 's') this.pilot = m.full ? m.me : { ...this.pilot, ...m.me };
        if (m.t === 's' && this.pilot && this.pilot.dk && this.pilot.c > 150 && Math.random() < 0.1) this.ws.send(JSON.stringify({ t: 'buy', u: ['cargo', 'mining', 'dmg', 'engines'][Math.random() * 4 | 0] }));
      });
    });
  }
  play() { // wander, aim around, shoot most of the time, boost now and then
    let mv = Math.random() * 6, aim = Math.random() * 6;
    this.timer = setInterval(() => {
      mv += (Math.random() - 0.5) * 0.5; aim += (Math.random() - 0.5) * 0.6;
      this.ws.send(JSON.stringify({ t: 'i', q: ++this.seq, mx: +Math.cos(mv).toFixed(2), my: +Math.sin(mv).toFixed(2), ax: +Math.cos(aim).toFixed(2), ay: +Math.sin(aim).toFixed(2), b: Math.random() < 0.05 ? 1 : 0 }));
    }, 50);
  }
}
(async () => {
  await sleep(700);
  const all = [], page = await get('/'), gz = await get('/', { 'accept-encoding': 'gzip, br' });
  for (let k = 0; k < L; k++) {
    let code; const mine = [];
    if (TV) { const c = new Client('tv'); code = await c.open(null, 1); all.push(c); mine.push(c); }
    for (let i = 0; i < C; i++) { const c = new Client(all.length); const r = await c.open(code); code = code || r; all.push(c); mine.push(c); }
    for (let i = 0; i < B; i++) mine[0].ws.send(JSON.stringify({ t: 'addbot', d: 2 }));
    mine[0].ws.send(JSON.stringify({ t: 'start' })); mine.forEach(c => c.tv || c.play());
  }
  await sleep(3000);
  const mem0 = (await ask('mem')).mem; srv.send('reset'); all.forEach(c => { c.bytes = 0; c.msgs = 0; c.gaps = []; c.big = 0; });
  await sleep(SEC * 1000);
  const s = await ask('stats'), mem1 = (await ask('mem')).mem;
  const t = s.ticks.sort((a, b) => a - b), q = p => +(t[Math.min(t.length - 1, Math.floor(t.length * p))] || 0).toFixed(2), gaps = all.flatMap(c => c.gaps).sort((a, b) => a - b);
  const ph = all.filter(c => !c.tv), kb = list => +(list.reduce((a, c) => a + c.bytes, 0) / list.length / SEC / 1024).toFixed(1);
  console.log(JSON.stringify({ setup: `${L} lobby x (${C} players + ${B} bots), ${SEC}s`, tickAvgMs: +(t.reduce((a, b) => a + b, 0) / t.length).toFixed(3), tickP95Ms: q(.95), tickP99Ms: q(.99), tickMaxMs: q(1), cpuPctOfOneCore: +s.cpuPct.toFixed(1),
    KBperSecPerPlayer: kb(ph), msgsPerSec: +(ph.reduce((a, c) => a + c.msgs, 0) / ph.length / SEC).toFixed(1), ...(TV ? { KBperSecPerTV: kb(all.filter(c => c.tv)) } : null), biggestMsgBytes: Math.max(...all.map(c => c.big)), gapP99Ms: Math.round(gaps[Math.floor(gaps.length * .99)]),
    rssMB: Math.round(s.mem.rss / 1048576), heapStartMB: +(mem0.heapUsed / 1048576).toFixed(1), heapEndMB: +(mem1.heapUsed / 1048576).toFixed(1), pageKB: Math.round(page.bytes / 1024), pageGzipKB: gz.headers['content-encoding'] ? Math.round(gz.bytes / 1024) : 'not compressed', serverAlive: srv.exitCode === null }, null, 1));
  all.forEach(c => { clearInterval(c.timer); c.ws.close(); });
  await sleep(300); srv.kill('SIGINT'); await sleep(500); process.exit(0);
})().catch(e => { console.error('LOAD TEST FAILED', e); srv.kill(); process.exit(1); });
