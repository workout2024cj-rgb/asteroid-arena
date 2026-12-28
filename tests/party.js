// Party Mode over raw sockets: a TV that watches, checked against the contract in .team/PARTY_MODE.md (sections 1 and 3).
// node tests/party.js [--dir dist] [--port 4840] [--only words from a test name]     about 50 s, no browser
const path = require('path'), WebSocket = require('ws'), assert = require('assert');
const A = process.argv, opt = (n, d) => { const i = A.indexOf('--' + n); return i > 0 ? A[i + 1] : d; };
const DIR = path.resolve(opt('dir', path.join(__dirname, '../dist'))), PORT = +opt('port', 4840), ONLY = opt('only', '');
Object.assign(process.env, { TV_GONE_S: '2', TV_KEEP_S: '6', TV_IDLE_S: '3', TV_ALONE_S: '2' }); // short waits
const S = require('../scripts/lib/liveserver')(path.join(DIR, 'server.js'), { port: PORT, matchSeconds: 300 });
const sleep = ms => new Promise(r => setTimeout(r, ms));
const eq = assert.deepStrictEqual, ok = assert.ok;
const L = (code, js) => S.run(`(() => { const l = lobbies.get('${code}'); ${js} })()`);

const all = new Set();
class Client {
  constructor() { this.msgs = []; this.info = {}; this.fx = []; all.add(this); }
  static async open(hello) { const c = new Client(); await c.connect(); if (hello) { c.send(hello); await c.until(m => ['welcome', 'error', 'resumeFail'].includes(m.t)); } return c; }
  connect() {
    return new Promise((res, rej) => {
      const ws = this.ws = new WebSocket('ws://localhost:' + PORT);
      ws.on('open', res); ws.on('error', rej);
      ws.on('message', d => {
        const raw = String(d), m = JSON.parse(raw); m.raw = raw; m.at = performance.now(); this.msgs.push(m);
        if (m.t === 'welcome') { this.id = m.id; this.code = m.code; this.tok = m.tok; this.welcome = m; }
        if (m.t === 'lobby') this.lobby = m;
        if (m.t === 's') this.fx.push(...m.fx.map(f => JSON.stringify(f)));
      });
    });
  }
  send(o) { this.ws.send(JSON.stringify(o)); }
  of(t) { return this.msgs.filter(m => m.t === t); }
  last(t) { return this.of(t).pop(); }
  async until(f, ms = 3000, what = f) { const t = Date.now(); for (;;) { const m = this.msgs.find(f); if (m) return m; if (Date.now() - t > ms) throw new Error('waited ' + ms + ' ms for ' + what); await sleep(15); } }
  async lobbyIs(f, ms = 3000) { const t = Date.now(); while (!(this.lobby && f(this.lobby))) { if (Date.now() - t > ms) throw new Error(`waited ${ms} ms for ${f}, lobby is ${JSON.stringify({ ...this.lobby, raw: 0, players: this.lobby && this.lobby.players.length })}`); await sleep(15); } return this.lobby; }
  drop() { this.ws.terminate(); }              // the connection dies
  leave() { this.send({ t: 'leave' }); }       // the Leave button
}
const tvParty = extra => Client.open({ t: 'create', tv: 1, ...extra }), phone = (code, name = 'Sam') => Client.open({ t: 'join', code, name });
const ids = c => c.lobby.players.map(p => p.id);
async function party(humans = 1, bots = 1) { // a TV with a party going, still in the lobby
  const tv = await tvParty(), P = [];
  for (let i = 0; i < humans; i++) P.push(await phone(tv.code, 'P' + i));
  for (let i = 0; i < bots; i++) tv.send({ t: 'addbot', d: 0 });
  await tv.lobbyIs(l => l.players.length === humans + bots);
  return [tv, ...P];
}
const start = async tv => { tv.send({ t: 'start' }); await tv.until(m => m.t === 'world'); await tv.until(m => m.t === 's'); };
const finish = async tv => { const n = tv.of('lobby').length; tv.send({ t: 'stop' }); await tv.lobbyIs(l => l.state === 'ended' && tv.of('lobby').length > n); };

const T = {
  async 'the TV is host but never a ship: 8 humans and a TV'() {
    const tv = await tvParty();
    eq([tv.welcome.tv, tv.lobby.hostId, tv.lobby.party, tv.lobby.tv, tv.lobby.soon, tv.lobby.players.length], [1, tv.id, tv.id, 1, 0, 0]);
    const P = []; for (let i = 0; i < 8; i++) P.push(await phone(tv.code, 'P' + i));
    await tv.lobbyIs(l => l.players.length === 8);
    ok(!ids(tv).includes(tv.id), 'the TV is in the player list');
    ok(P.every(p => !p.welcome.tv), 'a phone was welcomed as a TV');
    const ninth = await phone(tv.code); eq(ninth.last('error').k, 'lobbyFull');
    await start(tv); eq(tv.last('s').sh.filter(s => s[0] < 100000).length, 8);
  },
  async 'a 9th human takes a bot\'s place'() {
    const [tv] = await party(7, 1); await phone(tv.code, 'Last');
    await tv.lobbyIs(l => l.players.length === 8 && l.players.every(p => !p.bot));
  },
  async 'every lobby button works from the TV and none from a phone'() {
    const [tv, p] = await party(1, 1), before = L(tv.code, 'return JSON.stringify([l.mode, l.dur, l.twistPick, l.players.size, l.state, l.soon])');
    const press = [{ t: 'mode', m: 'team' }, { t: 'len', m: 5 }, { t: 'twist', k: 'turbo' }, { t: 'addbot', d: 1 }, { t: 'kick', id: tv.lobby.players.find(q => q.bot).id }, { t: 'soon', on: 1 }, { t: 'start' }, { t: 'stop' }, { t: 'vote', i: 0 }];
    for (const m of press) p.send(m);
    await sleep(150); eq(L(tv.code, 'return JSON.stringify([l.mode, l.dur, l.twistPick, l.players.size, l.state, l.soon])'), before);
    for (const m of press.slice(0, 4)) tv.send(m);
    await tv.lobbyIs(l => l.mode === 'team' && l.len === 5 && l.tw === 'turbo' && l.players.length === 3);
    tv.send(press[4]); await tv.lobbyIs(l => l.players.length === 2);
    tv.send({ t: 'soon', on: 1 }); await p.lobbyIs(l => l.soon === 1);
    tv.send({ t: 'soon', on: 0 }); await p.lobbyIs(l => l.soon === 0);
    tv.send({ t: 'soon', on: 1 }); await start(tv); await p.lobbyIs(l => l.state === 'playing' && l.soon === 0);
    p.send({ t: 'stop' }); await sleep(150); eq(L(tv.code, 'return l.state'), 'playing');
    await finish(tv); await p.lobbyIs(l => l.state === 'ended');
    tv.send({ t: 'again' }); await p.lobbyIs(l => l.state === 'lobby' && l.soon === 0);
  },
  async 'two ships minimum, bots count'() {
    const tv = await tvParty(); tv.send({ t: 'start' }); tv.send({ t: 'addbot', d: 0 }); tv.send({ t: 'start' });
    await sleep(200); eq(tv.lobby.state, 'lobby');
    tv.send({ t: 'addbot', d: 0 }); await start(tv); // bots only is a demo
  },
  async 'ship buttons pressed by a TV do nothing and break nothing'() {
    const [tv] = await party(1, 1); await start(tv);
    for (const t of ['i', 'm', 'em', 'dc', 'buy', 'wh', 'sw', 'eq', 'team']) for (const x of [{}, { q: 1, mx: 1, id: 5, e: 1, w: 'laser', u: 'cargo' }]) tv.send({ t, ...x });
    await sleep(300); eq(tv.of('error').length, 0); eq(L(tv.code, 'return l.players.size'), 2); eq(tv.ws.readyState, 1);
  },
  async 'junk from a TV does not hurt the server'() {
    const [tv] = await party(1, 1); await start(tv);
    const junk = [null, 5, 'x', [], {}, -1, 1e99, NaN, '__proto__', { toString: 1 }];
    for (const m of [...['vote', 'soon', 're', 'stopp', 'resume', 'create', 'join', 'len', 'twist', 'kick', 'mode', 'addbot'].flatMap(t => junk.flatMap(j => [{ t, i: j, on: j, now: j, want: j, code: j, tok: j, m: j, k: j, id: j, d: j, tv: j }]))].slice(0, 100)) tv.send(m);
    await sleep(300); eq(tv.ws.readyState, 1); eq(L(tv.code, 'return l.players.size'), 2);
    for (const j of junk) { const c = await Client.open({ t: 'create', tv: 1, want: j }); ok(/^\d{6}$/.test(c.code), 'no usable code for want ' + JSON.stringify(j)); c.leave(); }
  },
  async 'the TV picture: 10 a second, whole map, no secrets'() {
    const [tv, p] = await party(1, 7); await start(tv); await sleep(500);
    L(tv.code, 'const q = [...l.players.values()].find(q => !q.bot); q.x = 1700; q.y = 0; q.prot = 99; for (let i = 0; i < 3; i++) addProj(l, { kind: "p", owner: 0, team: "x", x: -1500, y: 300 * i, vx: 1, vy: 0, life: 3, dmg: 1, r: 4 }); dropLoot(l, -1500, 100, 20, 50, 0, "someone", "x");');
    const from = tv.of('s').length, t0 = performance.now(), pf = p.of('s').length; await sleep(3000);
    const sec = (performance.now() - t0) / 1000, seen = tv.of('s').slice(from), rate = seen.length / sec, phoneRate = (p.of('s').length - pf) / sec;
    ok(rate > 0.42 * phoneRate && rate < 0.58 * phoneRate, `TV gets ${rate.toFixed(1)} a second, phone ${phoneRate.toFixed(1)}`);
    const far = seen.find(m => m.pj && m.pj.some(b => b[2] < -1400)); ok(far, 'shots far away from every player are missing');
    ok(!p.of('s').slice(pf).some(m => m.pj && m.pj.some(b => b[2] < -1400 && b[4] === 0)), 'test setup: the phone saw them too');
    const lt = tv.of('s').filter(m => m.lt).flatMap(m => m.lt).filter(c => c[1] < -1300 && c[1] > -1700); ok(lt.length && lt.every(c => c[5] === 1), 'loot far away is missing or not marked 1');
    for (const m of tv.of('s')) { ok(!('me' in m), 'a TV got `me`'); eq(m.a, 0); }
    const firstS = tv.of('s')[0]; eq(firstS.full, 1); for (const k of ['bs', 'lt', 'pk', 'pj', 'mn']) ok(k in firstS, `first snapshot has no ${k}`);
    const rows = tv.of('s').filter(m => m.v), g = tv.of('s').filter(m => m.g);
    ok(rows.length && rows.length === g.length, `v came ${rows.length} times, g ${g.length} times`);
    for (const m of rows) { eq(m.v.length, 8); for (const r of m.v) { eq(r.length, 13); ok(r.every(Number.isInteger), 'v has a number that is not whole: ' + r); } }
    ok(!/"(c|ct|own|ins|cash|sl)":/.test(tv.msgs.filter(m => m.t !== 'welcome').map(m => m.raw).join()), 'something private reached the TV');
  },
  async 'effects and rock changes: nothing lost, nothing twice'() {
    const [tv, p] = await party(1, 7); L(tv.code, 'l.nextEventAt = 1;'); await start(tv); await sleep(500);
    // a marker every tick: the TV and the phone must list exactly the same ones in the same order
    L(tv.code, 'let n = 0; l.mark = setInterval(() => { if (l.state === "playing") l.fx.push(["zz", ++n]); }, 20);');
    await sleep(6000); L(tv.code, 'clearInterval(l.mark);'); await sleep(300);
    const z = c => c.fx.filter(f => f.startsWith('["zz"')); ok(z(p).length > 200, 'test setup: only ' + z(p).length + ' markers');
    eq(z(tv), z(p));
    const k = c => c.fx.filter(f => /^\["(k|kb|d|x)"/.test(f)); eq(k(tv), k(p));
    const rocks = c => { let r = new Map(); for (const m of c.msgs) { if (m.t === 'world') r = new Map(m.ast.map(a => [a[0], a[5]])); if (m.t === 's') for (const d of m.ad) d.length === 1 ? r.delete(d[0]) : r.set(d[0], d.length === 2 ? d[1] : d[5]); } return [...r].filter(a => a[1] > 0).sort((a, b) => a[0] - b[0]); };
    L(tv.code, 'l.state = "frozen";'); await sleep(250); // stop the match so both have the same last moment, give or take one skipped snapshot
    const a = rocks(tv), b = rocks(p); ok(Math.abs(a.length - b.length) <= 1, `TV has ${a.length} rocks, phone ${b.length}`);
  },
  async 'the TV costs at most 25% more data than a player'() {
    const [tv, p] = await party(1, 7); await start(tv); await sleep(1000);
    const size = c => c.msgs.reduce((n, m) => n + (m.t === 's' ? m.raw.length : 0), 0), a = size(tv), b = size(p); await sleep(5000);
    const r = (size(tv) - a) / (size(p) - b); note(`TV / player data: ${r.toFixed(2)}`); ok(r <= 1.25, 'ratio ' + r.toFixed(2));
  },
  async 'refresh: same TV, still host, picture starts again'() {
    const [tv, p] = await party(1, 1); await start(tv); tv.drop(); await p.lobbyIs(l => l.tv === 0);
    const back = await Client.open({ t: 'resume', code: tv.code, tok: tv.tok });
    eq([back.welcome.id, back.welcome.tv, back.welcome.resumed], [tv.id, 1, 1]);
    await back.until(m => m.t === 'world'); const s = await back.until(m => m.t === 's'); eq(s.full, 1); eq(back.lobby.hostId, tv.id);
    const two = await Client.open({ t: 'resume', code: tv.code, tok: tv.tok }); eq(two.welcome.id, tv.id); await p.lobbyIs(l => l.tv === 1); // the old socket never closed
    const bad = await Client.open({ t: 'resume', code: tv.code, tok: 'nope' }); ok(bad.last('resumeFail'));
  },
  async 'a long dropout: a phone gets the buttons, the TV takes them back'() {
    const [tv, p] = await party(1, 1); tv.drop(); await sleep(900); eq(p.lobby.hostId, tv.id); // not yet
    await p.lobbyIs(l => l.hostId === p.id, 3500);
    const back = await Client.open({ t: 'resume', code: tv.code, tok: tv.tok }); await p.lobbyIs(l => l.hostId === tv.id); eq(back.lobby.party, tv.id);
  },
  async 'host phone drops or resumes: the TV stays host'() {
    const [tv, p, q] = await party(2, 0); p.drop(); await sleep(200); eq(tv.lobby.hostId, tv.id);
    await Client.open({ t: 'resume', code: tv.code, tok: p.tok }); await sleep(200); eq(q.lobby.hostId, tv.id);
    q.leave(); await tv.lobbyIs(l => l.players.length === 1); eq(tv.lobby.hostId, tv.id);
  },
  async 'gone for good: the lobby becomes a normal one'() {
    const [tv, p] = await party(1, 1); tv.drop(); await p.lobbyIs(l => !l.party && !('tv' in l) && !('soon' in l) && l.hostId === p.id, 9000);
  },
  async 'the TV presses Leave mid match: the match goes on'() {
    const [tv, p] = await party(1, 1); await start(tv); tv.leave();
    await p.lobbyIs(l => l.hostId === p.id && !l.party); const n = p.of('s').length; await sleep(300); ok(p.of('s').length > n); eq(p.lobby.state, 'playing');
  },
  async 'after a restart: same code if it is free'() {
    const a = await tvParty({ want: '654321' }); eq(a.code, '654321');
    const b = await tvParty({ want: '654321' }); ok(b.code !== '654321', 'took a code that is in use');
    await phone('654321'); a.leave();
  },
  async 'late joiner and a TV that joins a running game'() {
    const [tv] = await party(1, 1); await start(tv);
    const late = await phone(tv.code, 'Late'); await tv.lobbyIs(l => l.players.some(p => p.name === 'Late')); await late.until(m => m.t === 's');
    const v = await Client.open({ t: 'join', code: tv.code, tv: 1 }); eq(v.welcome.tv, 1); await v.until(m => m.t === 'world'); await v.until(m => m.t === 's');
    eq([v.lobby.hostId, v.lobby.party, v.lobby.tv], [tv.id, tv.id, 2]);
    v.send({ t: 'stop' }); v.send({ t: 'vote', i: 0 }); await sleep(150); eq(L(tv.code, 'return l.state'), 'playing');
    const third = await Client.open({ t: 'join', code: tv.code, tv: 1 }); eq(third.last('error').k, 'tvFull');
    v.leave(); await tv.lobbyIs(l => l.tv === 1); eq((await Client.open({ t: 'join', code: '100001', tv: 1 })).last('error').k, 'noLobby');
  },
  async 'a TV watching a normal lobby gets no buttons'() {
    const h = await Client.open({ t: 'create', name: 'Host' }), v = await Client.open({ t: 'join', code: h.code, tv: 1 });
    await h.lobbyIs(l => l.tv === 1); eq([h.lobby.party, h.lobby.hostId], [0, h.id]);
    v.send({ t: 'mode', m: 'gun' }); v.send({ t: 'addbot', d: 0 }); v.send({ t: 'soon', on: 1 }); await sleep(150); eq([h.lobby.mode, h.lobby.players.length, h.lobby.soon], ['ffa', 1, 0]);
    h.drop(); await sleep(150); ok(v.lobby.hostId !== v.id, 'the viewer became host');
  },
  async 'end: results for the TV, no rematch in the first 25 s, then by itself'() {
    const [tv, p] = await party(1, 1); await start(tv); await finish(tv);
    const r = tv.lobby.results; ok(r && r.standings.length === 2);
    if (r.tv) { ok(Array.isArray(r.tv.awards) && Array.isArray(r.tv.stats), 'results.tv has no awards or stats'); eq(r.tv.stats.length, 2); for (const s of r.tv.stats) eq(s.length, 9); } else note('results.tv is not there yet (Gameplay\'s stats.js)');
    p.send({ t: 're' }); await sleep(300); eq(p.lobby.state, 'ended');
    L(tv.code, 'l.endedAt -= 24000;'); await sleep(300); eq(p.lobby.state, 'ended'); // 24 s: still showing the podium
    L(tv.code, 'l.endedAt -= 1000;'); await p.lobbyIs(l => l.state === 'playing', 3000); // the vote from before now counts
    await finish(tv); p.send({ t: 're', now: 1 }); await sleep(200); eq(p.lobby.state, 'ended');
    tv.send({ t: 're' }); await sleep(150); eq(p.lobby.state, 'ended'); tv.send({ t: 're', now: 1 }); await p.lobbyIs(l => l.state === 'playing');
  },
  async '8 humans and a TV play to the final whistle'() {
    const [tv, ...P] = await party(8, 0); await start(tv); let q = 0;
    const fly = setInterval(() => { q++; P.forEach((p, i) => p.send({ t: 'i', q, mx: Math.cos(q / 20 + i), my: Math.sin(q / 20 + i), ax: 1, ay: 0, b: q % 40 < 8 ? 1 : 0 })); }, 50);
    await sleep(2500); L(tv.code, 'l.t = l.dur - 1.5;'); await tv.lobbyIs(l => l.state === 'ended', 5000); clearInterval(fly);
    eq(tv.lobby.results.standings.length, 8); ok(P.every(p => p.of('s').length > 40), 'a phone got too few updates'); await Promise.all(P.map(p => p.lobbyIs(l => l.state === 'ended')));
    P.slice(1).forEach(p => p.send({ t: 're' })); L(tv.code, 'l.endedAt = 1;'); await sleep(1300); eq(tv.lobby.state, 'ended'); // one has not voted
    P[0].send({ t: 're' }); await tv.lobbyIs(l => l.state === 'playing');
  },
  async 'a TV that refreshes over and over'() {
    const [tv, p] = await party(1, 3); await start(tv); let c = tv;
    for (let i = 0; i < 12; i++) { if (i % 3) c.drop(); c = await Client.open({ t: 'resume', code: tv.code, tok: tv.tok }); eq(c.welcome.id, tv.id); await c.until(m => m.t === 's' && m.full); await sleep(i * 20); }
    eq(L(tv.code, 'return viewers(l).length'), 1); eq([p.lobby.tv, p.lobby.hostId, p.lobby.state], [1, tv.id, 'playing']);
  },
  async 'no rematch without a human there'() {
    const [tv, p] = await party(1, 1); await start(tv); await finish(tv); p.drop(); await tv.lobbyIs(l => l.players.some(q => q.away));
    tv.send({ t: 're', now: 1 }); await sleep(200); eq(tv.lobby.state, 'ended');
  },
  async 'everybody left mid match: it ends by itself, bots stay'() {
    const [tv, p] = await party(1, 2); await start(tv); p.leave(); await sleep(800); eq(tv.lobby.state, 'playing');
    await tv.lobbyIs(l => l.state === 'ended', 5000); eq(tv.lobby.players.length, 2);
  },
  async 'a bots-only demo plays on'() {
    const tv = await tvParty(); tv.send({ t: 'addbot', d: 0 }); tv.send({ t: 'addbot', d: 0 }); await start(tv); await sleep(3800); eq(tv.lobby.state, 'playing');
  },
  async 'a forgotten TV is sent home'() {
    const tv = await tvParty(), busy = await party(1, 0); const m = await tv.until(m => m.t === 'closed', 6000, 'closed'); eq(m.k, 'tvIdle');
    ok(!S.run(`lobbies.has('${tv.code}')`)); eq(busy[0].of('closed').length, 0);
  },
  async 'a lobby with only a TV is not cleaned up as empty'() { // the server sweeps every 10 s
    const h = await Client.open({ t: 'create', name: 'Gone' }), v = await Client.open({ t: 'join', code: h.code, tv: 1 }), empty = await Client.open({ t: 'create', name: 'Empty' });
    h.leave(); empty.leave(); await v.lobbyIs(l => !l.players.length); const t = setInterval(() => { try { L(v.code, 'l.idleAt = 0;'); } catch (e) {} }, 300); // not the "forgotten TV" rule
    for (const c of [v.code, empty.code]) L(c, 'l.emptySince = 1;'); await sleep(10800); clearInterval(t);
    ok(S.run(`lobbies.has('${v.code}')`), 'the TV lost its lobby'); ok(!S.run(`lobbies.has('${empty.code}')`), 'test setup: the sweep did not run');
  },
  async 'without a TV nothing on the wire changed'() {
    const a = await Client.open({ t: 'create', name: 'A' }), b = await phone(a.code, 'B'); a.send({ t: 'start' }); await b.until(m => m.t === 's' && m.g); await sleep(500);
    for (const m of [...a.msgs, ...b.msgs]) { ok(!/"(party|tv|soon|vt|ot|v)":/.test(m.raw), 'new field on a phone: ' + m.raw.slice(0, 200)); }
    eq([...new Set(a.msgs.map(m => m.t))].sort(), ['lobby', 's', 'welcome', 'world']);
    eq(Object.keys(a.last('lobby')).filter(k => k !== 'raw' && k !== 'at').sort(), ['code', 'hostId', 'len', 'mode', 'players', 're', 'results', 'state', 't', 'tw']);
  },
};

let notes = []; const note = s => notes.push(s);
(async () => {
  await sleep(200); let bad = 0; const names = Object.keys(T).filter(n => n.includes(ONLY));
  for (const n of names) {
    notes = []; const errs = S.errors.length; let why = '';
    try { await T[n](); } catch (e) { why = (e.message || String(e)).split('\n').slice(0, 6).join(' ').slice(0, 400); }
    if (S.errors.length > errs) why += ' SERVER ERROR: ' + S.errors[errs].slice(0, 300);
    for (const c of all) c.drop(); all.clear(); S.run('for (const [k] of lobbies) lobbies.delete(k)'); // a clean server for the next one
    if (why) bad++;
    console.log(`${why ? 'FAIL' : 'ok  '} ${n}${notes.length ? '  (' + notes.join('; ') + ')' : ''}${why ? '\n       ' + why : ''}`);
  }
  console.log(bad ? `${bad} of ${names.length} FAILED` : `all ${names.length} passed`);
  S.close(); process.exit(bad ? 1 : 0);
})();
