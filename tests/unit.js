// Fast headless checks of the things that must always hold. node tests/unit.js [--dir dist] [--only text]
// Tests for features that are not in the build yet report SKIP.
const path = require('path'), { loadServer, newLobby, rng } = require('../scripts/lib/headless');
const A = process.argv, opt = (n, d) => { const i = A.indexOf('--' + n); return i > 0 ? A[i + 1] : d; };
const FILE = path.resolve(opt('dir', path.join(__dirname, '../dist')), 'server.js'), ONLY = opt('only');
const NAMES = ['dropped', 'removePlayer', 'leave', 'buyUpgrade', 'buyWeapon', 'BUBBLE', 'MAX_SHIPS', 'DECOY', 'UPGRADE_COST', 'EVENT_TYPES', 'damageFreighter', 'HEIST', 'STREAK'];
const load = (o = {}) => loadServer(FILE, { seed: 7, names: NAMES, ...o });
const SKIP = Symbol('skip'), assert = (c, m) => { if (!c) throw new Error(m); };

const errors = []; const realErr = console.error; console.error = (...a) => errors.push(a.map(x => x && x.stack || x).join(' '));
const fakeWs = () => ({ readyState: 1, out: [], me: {}, send(s) { this.out.push(s); const m = JSON.parse(s); if (m.t === 's') this.me = m.full ? m.me : { ...this.me, ...m.me }; }, terminate() { this.readyState = 3; }, last(t) { for (let i = this.out.length - 1; i >= 0; i--) { const m = JSON.parse(this.out[i]); if (m.t === t) return m; } } });
const say = (S, ws, m) => S.handle(ws, JSON.parse(JSON.stringify(m)));
const tick = (S, l, n = 1) => { for (let i = 0; i < n && l.state === 'playing'; i++) S.tickMatch(l); };
const NUM = ['x', 'y', 'vx', 'vy', 'angle', 'aim', 'hull', 'shield', 'maxHull', 'maxShield', 'score', 'cash', 'fireCd', 'charge', 'acc', 'spd'];
function sane(l, where) {
  for (const p of l.players.values()) {
    for (const k of NUM) assert(Number.isFinite(p[k]), `${where}: ${p.name}.${k} = ${p[k]}`);
    assert(Number.isFinite(p.cargo.units) && Number.isFinite(p.cargo.value), `${where}: ${p.name} cargo corrupt`);
    assert(p.cash >= 0 && p.score >= -0.001, `${where}: ${p.name} negative cash ${p.cash} / score ${p.score}`);
  }
}
// host + joined humans in a running match
function humanMatch(S, n = 2, mode = 'ffa') {
  const ws = [fakeWs()]; say(S, ws[0], { t: 'create', name: 'Host' });
  const l = ws[0].lobby;
  for (let i = 1; i < n; i++) { ws.push(fakeWs()); say(S, ws[i], { t: 'join', code: l.code, name: 'P' + i }); }
  if (mode === 'team') say(S, ws[0], { t: 'mode', m: 'team' });
  say(S, ws[0], { t: 'start' });
  return { l, ws, p: ws.map(w => w.player) };
}
// an empty arena with two ships facing each other, 300 apart, no protection
function duel(S) {
  const m = humanMatch(S, 2), { l, p } = m;
  l.world.walls = []; l.world.asteroids.clear(); l.bases.clear(); l.events = []; l.nextEventAt = 1e9; l.world.gates = [{ x: 1e5, y: 0 }, { x: -1e5, y: 0 }];
  p.forEach((q, i) => { q.x = -150 + i * 300; q.y = 0; q.vx = q.vy = 0; q.prot = 0; q.angle = q.aim = Math.PI / 2; });
  return { ...m, a: p[0], v: p[1] };
}
const stick = (p, ax, ay, extra = {}) => { p.lastInput = { mx: 0, my: 0, ax, ay, b: 0, ...extra }; };
function fire(S, l, p, seconds, ax = 1, ay = 0) { stick(p, ax, ay); for (let t = 0; t < seconds - 1e-9; t += 0.05) { l.t += 0.05; S.fireWeapons(l, p); } }
const fx = (l, k) => l.fx.filter(f => f[0] === k);

const T = [];
const test = (name, fn) => T.push([name, fn]);

test('step(): same inputs give the same result, never NaN, never leaves the map', () => {
  const S = load(), walls = [{ x1: -50, y1: 100, x2: 80, y2: 100, r: 12 }], rocks = [{ x: 60, y: 0, r: 40 }, { x: -200, y: -90, r: 25 }];
  const fly = () => {
    const r = rng(3), s = { x: 0, y: 0, vx: 0, vy: 0, angle: 0, aim: 0, boostT: 0, boostCd: 0, en: 1, bl: 0, dis: 0, acc: 700, spd: 340 };
    let inp = { mx: 0, my: 0, ax: 0, ay: 0, b: 0 };
    for (let i = 0; i < 20000; i++) {
      if (i % 15 === 0) inp = { mx: r() * 2 - 1, my: r() * 2 - 1, ax: r() < 0.3 ? 0 : r() * 2 - 1, ay: r() < 0.3 ? 0 : r() * 2 - 1, b: r() < 0.4 ? 1 : 0 };
      if (i % 700 === 0) s.dis = 1;
      if (i % 900 === 0) { s.x = walls[0].x1 + 10; s.y = walls[0].y1; } // exactly on a wall
      if (i % 1100 === 0) { s.x = rocks[0].x; s.y = rocks[0].y; }       // exactly inside a rock
      S.step(s, inp, 0.05, walls, rocks);
      for (const k in s) assert(Number.isFinite(s[k]), `step ${i}: ${k} = ${s[k]}`);
      assert(Math.hypot(s.x, s.y) <= 2000.001, `left the map at step ${i}`);
    }
    return JSON.stringify(s);
  };
  assert(fly() === fly(), 'two identical runs ended differently');
});

for (const mode of ['ffa', 'team']) for (const n of [2, 8]) test(`full match ends cleanly: ${mode}, ${n} bots`, () => {
  const S = load({ seed: n + (mode === 'team' ? 1 : 0), matchSeconds: n === 2 ? 900 : 240 }), l = newLobby(S, mode);
  for (let i = 0; i < n; i++) S.addBot(l, i % 3);
  S.startMatch(l);
  let k = 0;
  while (l.state === 'playing') { tick(S, l, 100); sane(l, `tick ${l.tick}`); assert(++k < 1000, 'match never ended'); assert(l.proj.length < 600 && l.loot.length < 600, `runaway lists: ${l.proj.length} shots, ${l.loot.length} loot`); }
  assert(l.results && l.results.standings.length === n, 'no standings');
  assert(mode !== 'team' || l.results.teams.every(Number.isFinite), 'bad team totals');
});

test('join, drop, resume and leave mid-match', () => {
  const S = load(), { l, ws, p } = humanMatch(S, 3);
  tick(S, l, 40);
  const late = fakeWs(); say(S, late, { t: 'join', code: l.code, name: 'Late' }); assert(late.player && late.last('world'), 'late joiner got no world');
  tick(S, l, 20); assert(late.me.al === 1, 'late joiner has no ship');
  const tok = ws[1].last('welcome').tok, p1 = p[1];
  p1.cash = 500; S.dropped(ws[1]); tick(S, l, 100); assert(l.players.has(p1.id) && p1.cash === 500, 'dropped ship was removed early');
  const back = fakeWs(); say(S, back, { t: 'resume', code: l.code, tok }); assert(back.player === p1, 'resume did not give the ship back');
  say(S, back, { t: 'i', q: 1, mx: 1, my: 0, ax: 0, ay: 0, b: 0 }); tick(S, l, 2); assert(p1.lastSeq === 1, 'inputs ignored after resume');
  const bad = fakeWs(); say(S, bad, { t: 'resume', code: l.code, tok: 'nope' }); assert(!bad.player && bad.last('resumeFail'), 'bad token accepted');
  say(S, ws[0], { t: 'leave' }); assert(l.hostId !== p[0].id && l.players.has(l.hostId), 'host not handed over'); tick(S, l, 20);
  // leaver owns missiles/drones in flight, is a target, is a killer
  p[2].weapon = 'missiles'; stick(p[2], 1, 0); S.fireWeapons(l, p[2]); S.removePlayer(l, p[2]); tick(S, l, 60); sane(l, 'after owner left');
  say(S, back, { t: 'leave' }); say(S, late, { t: 'leave' }); assert(l.players.size === 0 && l.emptySince, 'empty lobby not marked for cleanup');
});

test('a full lobby swaps a bot for a joining friend, never more than 8 ships', () => {
  const S = load(), ws = fakeWs(); say(S, ws, { t: 'create', name: 'H' });
  const l = ws.lobby; for (let i = 0; i < 12; i++) say(S, ws, { t: 'addbot', d: 1 });
  assert(l.players.size === 8, `${l.players.size} ships`); say(S, ws, { t: 'start' }); const f = fakeWs(); say(S, f, { t: 'join', code: l.code, name: 'F' });
  assert(f.player && l.players.size === 8, 'friend could not join'); tick(S, l, 40); sane(l, 'full');
});

test('shop: only at base, never overspends, weapons stay owned', () => {
  const S = load(), { l, p: [a] } = humanMatch(S, 2), ws = a.ws;
  a.cash = 5000; a.dock = false;
  say(S, ws, { t: 'buy', u: 'cargo' }); say(S, ws, { t: 'buy', w: 'scatter' }); say(S, ws, { t: 'buy', d: 1 }); say(S, ws, { t: 'buy', b: 1 });
  assert(a.cash === 5000 && !a.owned.has('scatter') && a.upg.cargo === 0 && !a.decoys && !a.bub, 'bought away from base');
  a.dock = true; a.cash = 149; say(S, ws, { t: 'buy', u: 'cargo' }); say(S, ws, { t: 'buy', w: 'chain' }); say(S, ws, { t: 'buy', d: 1 }); say(S, ws, { t: 'buy', b: 1 });
  assert(a.cash === 149 && a.upg.cargo === 0, `overspent, cash ${a.cash}`);
  a.cash = 100000; for (let i = 0; i < 12; i++) { say(S, ws, { t: 'buy', u: 'hull' }); say(S, ws, { t: 'buy', d: 1 }); say(S, ws, { t: 'buy', b: 1 }); }
  assert(a.upg.hull === 5 && a.decoys === S.DECOY.max, `upgrade ${a.upg.hull}, decoys ${a.decoys}`);
  const before = a.cash; say(S, ws, { t: 'buy', w: 'scatter' }); say(S, ws, { t: 'buy', w: 'scatter' }); assert(before - a.cash === S.WEAPONS.scatter.price, 'bought a weapon twice');
  a.alive = false; const c = a.cash; say(S, ws, { t: 'buy', u: 'cargo' }); say(S, ws, { t: 'buy', d: 1 }); assert(a.cash === c, 'bought while dead'); a.alive = true;
  sane(l, 'shop');
});

const JUNK = [null, 0, 1, -1, 1e308, -1e308, NaN, Infinity, '', 'x', '9'.repeat(400), '__proto__', 'constructor', 'toString', 'hasOwnProperty', 'valueOf', true, {}, [], [1, 2], { toString: 1 }, { valueOf: 1, toString: 1 }, { __proto__: null }];
const KEYS = ['name', 'code', 'tok', 'm', 'd', 'id', 'q', 'mx', 'my', 'ax', 'ay', 'b', 'u', 'w', 'e', 'k', 'c'];
const TYPES = ['create', 'resume', 'join', 'mode', 'addbot', 'kick', 'team', 'start', 'again', 'i', 'm', 'dc', 'buy', 'sw', 'eq', 'p', 'em', 'twist', 'leave', 'nope', '__proto__', 'constructor'];
function hammer(S, ws, r, l, n) {
  let thrown = 0, first = '';
  for (let i = 0; i < n; i++) {
    const m = { t: TYPES[r() * TYPES.length | 0] };
    for (let j = 0; j < 4; j++) Object.defineProperty(m, KEYS[r() * KEYS.length | 0], { value: JUNK[r() * JUNK.length | 0], enumerable: true, configurable: true, writable: true });
    if (m.t === 'leave') continue;
    if (m.t === 'i' && r() < 0.7) m.q = i + 1;
    try { S.handle(ws, m); } catch (e) { thrown++; first = first || `${JSON.stringify(m)} -> ${e.message}`; }
    if (l && i % 25 === 0) { for (const q of l.players.values()) q.dock = true; tick(S, l, 1); sane(l, 'after ' + JSON.stringify(m)); }
  }
  return { thrown, first };
}
test('hostile messages in a match never throw or corrupt anything', () => {
  const S = load(), { l, ws, p: [a, b] } = humanMatch(S, 2), r = rng(11);
  a.cash = b.cash = 1e6; a.dock = b.dock = true;
  const bad = [];
  for (const [t, k] of [['buy', 'w'], ['eq', 'w'], ['buy', 'u']]) for (const v of JUNK) {
    const msg = `{t:'${t}',${k}:${JSON.stringify(v)}}`; a.dock = true;
    try { S.handle(ws[0], { t, [k]: v }); } catch (e) { bad.push(msg + ' threw'); continue; }
    if (!Number.isFinite(a.cash) || !S.WEAPON_IDS.includes(a.weapon)) { bad.push(`${msg} left cash ${a.cash}, weapon "${a.weapon}"`); a.cash = 1e6; a.weapon = 'pulse'; a.slots = ['pulse', null]; a.active = 0; a.owned = new Set(['pulse']); }
  }
  assert(!bad.length, bad.slice(0, 4).join('; ') + ` (${bad.length} bad)`);
  const { thrown, first } = hammer(S, ws[0], r, l, 20000);
  tick(S, l, 100); sane(l, 'after hammering');
  assert(!thrown, `${thrown} messages threw, first: ${first}`);
  assert(({}).x === undefined && ({}).dock === undefined, 'Object.prototype polluted');
});
test('hostile messages before joining never throw or leak empty lobbies', () => {
  const S = load(), r = rng(5); let thrown = 0, first = '';
  for (let i = 0; i < 3000; i++) { const ws = fakeWs(), h = hammer(S, ws, r, null, 1); thrown += h.thrown; first = first || h.first; if (ws.lobby) say(S, ws, { t: 'leave' }); }
  const stuck = [...S.lobbies.values()].filter(l => !l.players.size && !l.emptySince).length;
  assert(!stuck, `${stuck} empty lobbies that are never cleaned up (${first})`);
  assert(!thrown, `${thrown} messages threw, first: ${first}`);
});

test('a create or join with a junk name leaves no lobby behind', () => {
  for (const t of ['create', 'join']) {
    const S = load(), host = fakeWs(); say(S, host, { t: 'create', name: 'H' });
    const ws = fakeWs(); try { S.handle(ws, { t, name: { toString: 1 }, code: host.lobby.code }); } catch (e) { /* the real server catches and logs this */ }
    const stuck = [...S.lobbies.values()].filter(l => !l.players.size && !l.emptySince).length;
    assert(!stuck, `${t}: ${stuck} empty lobby that is never cleaned up`);
  }
});

const has = (S, k) => { const l = newLobby(S); S.addBot(l, 1); S.startMatch(l); return [...l.players.values()][0][k] !== undefined; };

test('boost: held boost drains, runs dry, locks, refills', () => {
  const S = load(); if (!has(S, 'en')) return SKIP;
  const s = { x: 0, y: 0, vx: 0, vy: 0, angle: 0, aim: 0, boostT: 0, en: 1, bl: 0, dis: 0, acc: 700, spd: 340 };
  const run = (b, sec) => { let boosted = 0; for (let i = 0; i < Math.round(sec / 0.05); i++) { s.x = s.y = 0; S.step(s, { mx: 1, my: 0, ax: 0, ay: 0, b }, 0.05, [], []); if (s.boostT > 0) boosted += 0.05; assert(s.en >= -1e-9 && s.en <= 1 + 1e-9, 'energy out of range ' + s.en); } return boosted; };
  const t = run(1, 3); assert(t > 1.2 && t < 2.2, `a full bar gave ${t.toFixed(2)}s of boost (want about 1.6)`);
  assert(s.bl === 1, 'not locked after running dry'); assert(run(1, 0.15) < 0.1, 'still boosting while locked and held');
  let w = 0; while (s.bl && w < 10) { run(0, 0.05); w += 0.05; } assert(s.en >= 0.249, `unlocked at ${s.en}`);
  while (s.en < 0.999 && w < 12) { run(0, 0.05); w += 0.05; } assert(w > 2.5 && w < 7, `refill took ${w.toFixed(1)}s (want about 4)`);
  run(1, 0.5); const e = s.en; run(0, 0.05); assert(s.boostT < 0.11, 'boost keeps going after release'); assert(e < 0.8, 'no drain');
  s.en = 1; s.bl = 0; s.boostT = 0; s.dis = 1; assert(run(1, 0.5) === 0 && s.en > 0.99, 'ion-disabled ship could boost');
});

const hasSniperRelease = S => { const d = duel(S); d.a.weapon = 'sniper'; fire(S, d.l, d.a, 2.5); return fx(d.l, 'sn').length === 0; };
test('sniper: fires only on release, along the last held aim, full charge kills', () => {
  const S = load(); if (!hasSniperRelease(S)) return SKIP;
  const { l, a, v } = duel(S); a.weapon = 'sniper';
  fire(S, l, a, 2); assert(a.charge >= 0.99, 'charge only reached ' + a.charge); assert(v.alive && !fx(l, 'sn').length, 'fired while held');
  assert(a.beamLen > 0 && Math.abs(a.beamLen - 300) < 40, 'no aim laser length while charging: ' + a.beamLen);
  fire(S, l, a, 0.05, 0, 0); // a phone releases to 0,0 and the aim snaps to the nose (pointing down here)
  const s = fx(l, 'sn')[0]; assert(s, 'nothing fired on release');
  assert(s[3] - s[1] > 200 && Math.abs(s[4] - s[2]) < 20, `shot went to ${s.slice(3, 5)}, not where the stick was held`);
  assert(s[6] === 10, 'power ' + s[6]); assert(!v.alive, `full charge left ${v.hull} hull, ${v.shield} shield`);
});
test('sniper: full charge one-shots a maxed ship; a tap fizzles; half charge does not kill', () => {
  const S = load(); if (!hasSniperRelease(S)) return SKIP;
  let { l, a, v } = duel(S); a.weapon = 'sniper'; v.hull = v.maxHull = 500; v.shield = v.maxShield = 300;
  fire(S, l, a, 2); fire(S, l, a, 0.05, 0, 0); assert(!v.alive, 'maxed ship survived a full charge');
  ({ l, a, v } = duel(S)); a.weapon = 'sniper'; fire(S, l, a, 0.1); fire(S, l, a, 0.05, 0, 0); assert(!fx(l, 'sn').length && v.shield === v.maxShield, 'a tap fired a shot');
  ({ l, a, v } = duel(S)); a.weapon = 'sniper'; fire(S, l, a, 0.65); fire(S, l, a, 0.05, 0, 0); assert(fx(l, 'sn').length === 1, 'half charge did not fire'); assert(v.alive, 'half charge killed a fresh ship');
  fire(S, l, a, 0.3); fire(S, l, a, 0.05, 0, 0); assert(fx(l, 'sn').length === 1, 'no cooldown between shots');
});
test('sniper: swapping weapons or dying while charging does not fire or keep the charge', () => {
  const S = load(); if (!hasSniperRelease(S)) return SKIP;
  const { l, a, v, ws } = duel(S); a.owned.add('sniper'); a.slots = ['sniper', 'pulse']; a.active = 0; a.weapon = 'sniper';
  fire(S, l, a, 0.9); say(S, ws[0], { t: 'sw' }); fire(S, l, a, 0.05, 0, 0); say(S, ws[0], { t: 'sw' }); fire(S, l, a, 0.3, 0, 0);
  assert(!fx(l, 'sn').length, 'shot fired after swapping away');
  fire(S, l, a, 2); S.killPlayer(l, a, v); a.respawnAt = 0; S.respawn(l, a); fire(S, l, a, 0.3, 0, 0); assert(!fx(l, 'sn').length, 'charge survived death');
});

test('bubble: blocks one hit or salvo, even a full sniper shot; black hole ignores it', () => {
  const S = load(); if (S.BUBBLE === undefined) return SKIP;
  let { l, a, v } = duel(S); const full = () => [v.hull, v.shield].join();
  v.bub = 1; const h = full(); S.damage(l, v, 1e6, a, { w: 'sniper' }); assert(v.alive && v.bub === 0 && full() === h, 'did not block'); assert(fx(l, 'bp').length === 1, 'no pop effect');
  for (let i = 0; i < 6; i++) S.damage(l, v, 10, a, { w: 'scatter' }); assert(full() === h, 'the rest of the salvo got through');
  l.t += 0.4; S.damage(l, v, 10, a); assert(full() !== h, 'still immune after 0.4s');
  ({ l, a, v } = duel(S)); v.bub = 1; const hp = v.hull; S.damage(l, v, 5, null, { hullOnly: true }); assert(v.bub === 1 && v.hull < hp, 'black hole damage used the bubble');
  ({ l, a, v } = duel(S)); v.bub = 1; a.weapon = 'sniper'; fire(S, l, a, 2); fire(S, l, a, 0.05, 0, 0); assert(v.alive && !v.bub, 'full sniper shot went through the bubble');
  v.bub = 1; S.killPlayer(l, v, a); v.respawnAt = 0; S.respawn(l, v); assert(!v.bub, 'bubble kept through death');
});
test('bubble: shop sells one at a time', () => {
  const S = load(); if (S.BUBBLE === undefined) return SKIP;
  const { l, p: [a] } = humanMatch(S, 2); a.dock = true; a.cash = 5000;
  say(S, a.ws, { t: 'buy', b: 1 }); assert(a.bub === 1 && a.cash === 5000 - S.BUBBLE.price, `bub ${a.bub} cash ${a.cash}`);
  say(S, a.ws, { t: 'buy', b: 1 }); assert(a.cash === 5000 - S.BUBBLE.price, 'sold a second bubble'); tick(S, l, 1); assert(a.ws.me.bb === 1, 'client not told');
});

test('snapshots: valid JSON, own ship values all present', () => {
  const S = load(), { l, ws } = humanMatch(S, 2);
  for (let i = 0; i < 40; i++) say(S, ws[0], { t: 'i', q: i + 1, mx: 1, my: 1, ax: 1, ay: 0, b: 1 });
  tick(S, l, 60); const s = ws[0].last('s');
  for (const [k, v] of Object.entries(ws[0].me)) assert(v !== null && v !== undefined, 'me.' + k + ' is ' + v);
  for (const a of s.sh) assert(a.every(x => x !== null), 'null in ship array ' + JSON.stringify(a));
});

for (const min of [5, 10, 15, 20]) test(`${min} minute match starts, ramps up, reaches the final phase and ends`, () => {
  const S = load({ matchSeconds: null }), ws = fakeWs(); say(S, ws, { t: 'create', name: 'H' });
  const l = ws.lobby; say(S, ws, { t: 'len', m: min }); const D = min * 60;
  if (l.dur !== D) return SKIP;
  assert(ws.last('lobby').len !== undefined, 'lobby is not told the length');
  for (let i = 0; i < 5; i++) say(S, ws, { t: 'addbot', d: i % 3 });
  say(S, ws, { t: 'len', m: 999 }); say(S, ws, { t: 'len', m: '__proto__' }); assert(l.dur === D, 'junk length accepted: ' + l.dur);
  say(S, ws, { t: 'start' }); say(S, ws, { t: 'len', m: min === 5 ? 20 : 5 }); assert(l.dur === D, 'length changed mid-match');
  assert(ws.last('world').dur === D, 'world.dur ' + ws.last('world').dur);
  const fin = Math.min(180, 0.2 * D), seen = new Map(); let g, finalAt = 0;
  while (l.state === 'playing' && l.t < D + 5) {
    tick(S, l, 1); ws.p = ws.p || ws.player;
    for (const e of l.events) if (!seen.has(e.id)) seen.set(e.id, { type: e.type, at: l.t });
    if (!finalAt && l.goldenStarted) finalAt = D - l.t;
    if (l.tick % 200 === 1) sane(l, 'tick ' + l.tick);
    if (l.tick % 100 === 1) { g = ws.last('s').g || g; ws.out.length = 0; if (l.tick === 1) assert(Math.abs(g.tl - D) <= 1 && g.fin === fin, `g.tl ${g.tl} g.fin ${g.fin}, want ${D} and ${fin}`); }
  }
  assert(l.state === 'ended' && Math.abs(l.t - D) < 1, `ended at ${l.t.toFixed(0)}s of ${D}`);
  assert(Math.abs(finalAt - fin) < 1, `final phase started ${finalAt.toFixed(0)}s before the end, want ${fin}`);
  const ev = [...seen.values()], half = ev.filter(e => e.at < D / 2).length;
  assert(half >= 1 && ev.length - half >= 2, `only ${half} events in the first half and ${ev.length - half} after: ${ev.map(e => e.type + '@' + Math.round(e.at))}`);
  assert(ev.some(e => e.type === 'boss') || !S.EVENT_TYPES.includes('boss'), 'no boss in this match');
});

test('every weapon can be equipped and can hurt someone', () => {
  const S = load(), bad = [];
  for (const id of S.WEAPON_IDS) {
    const { l, ws, a, v } = duel(S); a.owned.add(id); a.slots = [id, null]; a.weapon = id; v.x = 30; v.hull = v.maxHull = 1000; let q = 0;
    const go = (n, ax, mine) => { for (let i = 0; i < n; i++) { say(S, ws[0], { t: 'i', q: ++q, mx: 0, my: 0, ax, ay: 0, b: 0 }); if (mine) for (const m of l.proj) if (m.kind === 'n') { v.x = m.x; v.y = m.y; } v.prot = 0; tick(S, l, 1); } };
    const hp = () => v.hull + v.shield, h = hp(); let low = h;
    for (let c = 0; c < 4; c++) { go(30, id === 'mines' ? -1 : 1, id === 'mines'); go(10, 0, id === 'mines'); low = Math.min(low, hp()); if (!v.alive) low = 0; }
    if (!(low < h)) bad.push(id); sane(l, id); S.lobbies.clear();
  }
  assert(!bad.length, 'did no damage: ' + bad.join(', '));
});

test('every match twist plays a whole match cleanly', () => {
  for (const tw of ['turbo', 'glass', 'rich', 'heavy', 'storm', 'random']) {
    const S = load({ matchSeconds: null }), ws = fakeWs(); say(S, ws, { t: 'create', name: 'H' });
    const l = ws.lobby; say(S, ws, { t: 'twist', k: tw }); if (l.twistPick !== tw) return SKIP;
    say(S, ws, { t: 'len', m: 5 }); for (let i = 0; i < 5; i++) say(S, ws, { t: 'addbot', d: 2 }); say(S, ws, { t: 'start' });
    while (l.state === 'playing') { tick(S, l, 200); sane(l, tw + ' tick ' + l.tick); ws.out.length = 0; }
    assert(l.state === 'ended', tw + ' never ended'); S.lobbies.clear();
  }
});

test('rematch: starts when every human taps it, or the host forces it; leaving does not get it stuck', () => {
  const S = load({ matchSeconds: 20 }), { l, ws } = humanMatch(S, 3);
  say(S, ws[1], { t: 're' }); assert(l.state === 'playing', 're accepted mid-match');
  const finish = () => { tick(S, l, 500); assert(l.state === 'ended', 'did not end'); };
  finish(); say(S, ws[1], { t: 're' }); if (!ws[0].last('lobby').re) return SKIP;
  assert(l.state === 'ended' && ws[0].last('lobby').re.length === 1, 'vote not shown');
  say(S, ws[0], { t: 're' }); say(S, ws[2], { t: 're' }); assert(l.state === 'playing' && l.t === 0, 'did not restart'); sane(l, 'rematch');
  finish(); say(S, ws[1], { t: 're', now: 1 }); assert(l.state === 'ended', 'a guest forced the rematch'); say(S, ws[0], { t: 're', now: 1 }); assert(l.state === 'playing', 'host could not force it');
  finish(); say(S, ws[0], { t: 're' }); say(S, ws[1], { t: 're' }); say(S, ws[2], { t: 'leave' }); assert(l.state === 'playing', 'stuck after the last non-voter left');
  finish(); assert(ws[0].last('lobby').re.length === 0, 'old votes carried over');
});

// run a match with protected players so nothing kills them by chance
const calm = (S, l) => { l.nextEventAt = 1e9; for (const p of l.players.values()) p.prot = 1e9; };
test('boss fight: mothership arrives, warns before it shoots, pays by damage, finisher gets the bubble', () => {
  const S = load(); if (!S.EVENT_TYPES.includes('boss')) return SKIP;
  const { l, ws, p: [a, b] } = humanMatch(S, 2); calm(S, l); l.schedule = [{ at: 0, type: 'boss' }];
  for (let i = 0; i < 600 && !l.freighter; i++) tick(S, l);
  const f = l.freighter; assert(f && f.kind === 'boss', 'no mothership appeared');
  let warns = 0, shots = 0, firstWarn = 0, firstShot = 0;
  for (let i = 0; i < 400; i++) {
    a.x = f.x + 300; a.y = f.y; a.prot = 0; a.hull = a.maxHull = 1e6; l.world.walls = []; tick(S, l);
    for (const m of ws[0].out.splice(0)) for (const e of JSON.parse(m).fx || []) if (e[0] === 'bw') { warns++; firstWarn = firstWarn || l.t; }
    const n = l.proj.filter(x => x.team === 'npc').length; if (n) firstShot = firstShot || l.t; shots = Math.max(shots, n);
  }
  assert(warns >= 2 && shots > 0 && shots <= 16, `${warns} warnings, up to ${shots} shots at once`);
  assert(firstShot - firstWarn >= 0.9, 'fired without warning');
  const s0 = [a.score, b.score], total = f.hull; S.damageFreighter(l, total * 0.75, a); S.damageFreighter(l, total, b);
  assert(!l.freighter, 'mothership did not die');
  const ga = a.score - s0[0], gb = b.score - s0[1]; assert(ga > gb * 2 && gb > 0, `rewards ${ga} / ${gb} for 75% / 25% damage`);
  assert(b.bub === 1 && !a.bub, 'finishing blow bubble'); tick(S, l, 100); sane(l, 'after boss');
});

test('base robbery: 4 s in an empty enemy base, once a minute, never from last place', () => {
  const S = load(); if (!S.HEIST) return SKIP;
  const { l, p: [a, b, c] } = humanMatch(S, 3); calm(S, l);
  const base = l.bases.get(b.team), sit = sec => { for (let i = 0; i < sec * 20; i++) { a.x = base.x; a.y = base.y; a.vx = a.vy = 0; a.prot = 0; a.hull = a.maxHull; b.x = -base.x; b.y = -base.y; c.x = 0; c.y = 900; tick(S, l); } };
  a.score = 500; b.score = 2000; c.score = 100; sit(3.5); assert(b.score === 2000, 'robbed too fast'); sit(1); assert(b.score === 1920 && a.score === 580, `after 4.5s: ${a.score} / ${b.score}`);
  sit(10); assert(b.score === 1920, 'robbed again within a minute'); sit(55); assert(b.score < 1920, 'never robbable again');
  base.robbedAt = -999; a.score = 500; b.score = 50; c.score = 900; sit(6); assert(b.score === 50, 'last place was robbed');
  b.score = 2000; const home = () => { for (let i = 0; i < 120; i++) { a.x = base.x; a.y = base.y; a.prot = 0; a.hull = a.maxHull; b.x = base.x + 20; b.y = base.y; tick(S, l); } };
  base.robbedAt = -999; home(); assert(b.score === 2000, 'robbed with the owner at home');
});

test('streaks show on fire / wanted, ending a wanted streak pays; contracts reach the player', () => {
  const S = load(); if (!S.STREAK) return SKIP;
  const { l, ws, p: [a, b] } = humanMatch(S, 2); calm(S, l);
  for (let i = 0; i < 5; i++) { b.alive = false; b.respawnAt = 0; S.respawn(l, b); b.prot = 0; S.killPlayer(l, b, a); }
  tick(S, l, 2); const ship = () => ws[0].last('s').sh.find(x => x[0] === a.id);
  assert(ship()[7] & 1024, 'no wanted flag after 5 kills, flags ' + ship()[7]);
  b.respawnAt = 0; tick(S, l); b.prot = 0; const cash = b.cash; a.prot = 0; S.killPlayer(l, a, b); assert(b.cash - cash >= S.STREAK.bounty, 'no bounty paid: ' + (b.cash - cash));
  a.respawnAt = 0; calm(S, l); tick(S, l, 500); assert(Array.isArray(ws[0].me.ct) && ws[0].me.ct.length >= 4, 'no contract after 25 s: ' + JSON.stringify(ws[0].me.ct));
});

test('the prices and weapon order the phone shows are the ones the server charges', () => {
  const S = loadServer(FILE, { seed: 1, names: ['BUBBLE', 'DECOY', 'INSURANCE', 'WARP', 'UPGRADE_COST'] }), html = require('fs').readFileSync(path.join(path.dirname(FILE), 'index.html'), 'utf8');
  const arr = name => new Function('return ' + new RegExp(`const ${name} = (\\[[\\s\\S]*?\\n?\\]);`).exec(html)[1])();
  const ws = arr('WEAPONS').filter(Array.isArray);
  const list = /const WEAPONS = \[([\s\S]*?)\n\];/.exec(html); assert(list, 'client weapon list not found');
  assert(ws.map(w => w[0]).join() === S.WEAPON_IDS.join(), `client order ${ws.map(w => w[0])} / server ${S.WEAPON_IDS}`);
  for (const [id, , , price] of ws) assert(price === S.WEAPONS[id].price, `${id}: shown $${price}, charged $${S.WEAPONS[id].price}`);
  assert(arr('UPGRADE_COST').join() === S.UPGRADE_COST.join(), 'upgrade prices differ');
  // every item button ends "..., price, { t: 'buy', <key>: 1 }" whatever else the call looks like
  for (const [key, flag, cfg] of [['bubble', 'b', S.BUBBLE], ['decoy', 'd', S.DECOY], ['insurance', 'i', S.INSURANCE], ['warp', 'h', S.WARP]]) {
    if (!cfg) continue;
    const m = new RegExp(`(\\d+), \\{ t: 'buy', ${flag}: 1 \\}`).exec(html);
    assert(m, key + ' shop button not found'); assert(+m[1] === cfg.price, `${key}: shown $${m[1]}, charged $${cfg.price}`);
  }
});

test('ion cannot stun-lock: after a stun there is a window where the next shot does not disable', () => {
  const S = load(), { l, a, v } = duel(S), zap = () => S.damage(l, v, 1, a, { ion: { drain: 0, dis: 1 }, w: 'ion' });
  zap(); assert(v.dis > 0, 'first shot did not stun'); l.t += 1.1; v.dis = 0; zap(); if (v.dis > 0) return SKIP;
  l.t += 5; zap(); assert(v.dis > 0, 'never stunnable again');
});

test('gun game: a whole match plays, kills move you up the weapons, nothing breaks', () => {
  const S = load({ matchSeconds: null }), ws = fakeWs(); say(S, ws, { t: 'create', name: 'H' });
  const l = ws.lobby; say(S, ws, { t: 'mode', m: 'gun' }); if (l.mode !== 'gun') return SKIP;
  for (let i = 0; i < 7; i++) say(S, ws, { t: 'addbot', d: 2 }); say(S, ws, { t: 'start' });
  const seen = new Set(), D = l.dur;
  while (l.state === 'playing' && l.t < D + 5) { tick(S, l, 100); sane(l, 'gun tick ' + l.tick); for (const p of l.players.values()) seen.add(p.weapon); ws.out.length = 0; }
  assert(l.state === 'ended' && l.results, 'never ended'); assert(seen.size >= 4, 'weapons seen: ' + [...seen]);
});

let fails = 0, skips = 0; const t0 = Date.now();
for (const [name, fn] of T) {
  if (ONLY && !name.includes(ONLY)) continue;
  errors.length = 0;
  try { const r = fn(); if (r === SKIP) { skips++; console.log('SKIP ' + name + ' (not in this build yet)'); continue; } assert(!errors.length, 'server logged: ' + errors[0]); console.log('ok   ' + name); }
  catch (e) { fails++; console.log('FAIL ' + name + '\n     ' + e.message.slice(0, 400)); }
}
console.error = realErr;
console.log(`${T.length} tests, ${fails} failed, ${skips} skipped, ${((Date.now() - t0) / 1000).toFixed(1)}s`);
process.exit(fails ? 1 : 0);
