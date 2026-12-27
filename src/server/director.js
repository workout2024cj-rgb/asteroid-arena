// ---------- Freighter ----------
function breakDerelict(l, att) {
  const f = l.freighter;
  if (!f) return;
  const value = 650 + 150 * l.phase, n = 10;
  for (let i = 0; i < n; i++) {
    dropLoot(l, f.x, f.y, value / n / 15, value / n, pick([2, 3, 3, 4, 4, 5]), null, 'npc', 1, { crate: true, speed: [90, 280] });
  }
  for (let i = 0; i < 2; i++) {
    const a = Math.random() * Math.PI * 2, sp = rand(80, 200);
    l.pickups.push({ id: l.nextId++, x: f.x, y: f.y, vx: Math.cos(a) * sp, vy: Math.sin(a) * sp, kind: 'decoy', expire: l.t + 45 });
  }
  l.fx.push(['x', Math.round(f.x), Math.round(f.y), 5, -1]);
  l.fx.push(att ? ['m', 'derelictBy', { name: att.name }] : ['m', 'derelict']);
  const e = l.events.find(ev => ev.id === f.ev);
  if (e) e.state = 'done';
  l.freighter = null;
}
function damageFreighter(l, amt, att) {
  const f = l.freighter;
  if (!f) return;
  if (f.kind === 'boss') { // remember who hurt it how much: the reward is shared by damage
    if (att) f.dmg.set(att.id, (f.dmg.get(att.id) || 0) + Math.min(amt, f.hull));
    f.hull -= amt;
    if (f.hull <= 0) bossKilled(l, att);
    return;
  }
  f.hull -= amt;
  if (f.hull <= 0 && f.kind === 'derelict') { breakDerelict(l, att); return; }
  if (f.hull <= 0) {
    const value = 600 + 100 * l.phase, units = value / 20;
    dropLoot(l, f.x, f.y, units, value, 4, att ? att.team : null, 'npc', 8);
    l.pickups.push({ id: l.nextId++, x: f.x, y: f.y, vx: rand(-80, 80), vy: rand(-80, 80), kind: 'decoy', expire: l.t + 45 });
    l.fx.push(['x', Math.round(f.x), Math.round(f.y), 5, -1]);
    l.fx.push(att ? ['m', 'freighterDown', { name: att.name }] : ['m', 'freighterDownAnon']);
    const e = l.events.find(ev => ev.id === f.ev);
    if (e) e.state = 'done';
    l.freighter = null;
  }
}

// ---------- Alien Mothership ----------
const BOSS_SHIP = { hull: 1200, perShip: 260, speed: 40, r: 80 };
function bossKilled(l, att) {
  const f = l.freighter;
  l.fx.push(['x', Math.round(f.x), Math.round(f.y), 5, -1], ['x', Math.round(f.x + 50), Math.round(f.y - 30), 5, -1], ['x', Math.round(f.x - 45), Math.round(f.y + 35), 5, -1]);
  if (typeof bossDown === 'function') bossDown(l, f, att); // rewards (combat.js)
  l.fx.push(att ? ['m', 'bossDown', { name: att.name }] : ['m', 'The mothership is down!']);
  const e = l.events.find(ev => ev.id === f.ev);
  if (e) e.state = 'done';
  l.freighter = null;
}

// ---------- Supply drop ----------
const SUPPLY_HOLD_S = 4;
// Stay in the zone with no enemy in it to crack the pod open. Contested = paused, left alone = slowly closes again.
function updateSupply(l, e) {
  let holder = null, contested = false, stillThere = false;
  for (const p of l.players.values()) {
    if (!p.alive || (!p.bot && !p.ws) || Math.hypot(p.x - e.x, p.y - e.y) > e.r) continue;
    if (p.id === e.holder) stillThere = true;
    if (!holder) holder = p; else if (p.team !== holder.team) contested = true;
  }
  if (contested) return;
  if (!holder) { e.prog = Math.max(0, e.prog - DT * 25); if (!e.prog) e.holder = 0; return; }
  if (!stillThere) {
    const was = l.players.get(e.holder);
    if (!was || was.team !== holder.team) e.prog = 0; // someone else starts from scratch
    e.holder = holder.id;
  }
  e.prog += DT / SUPPLY_HOLD_S * 100;
  if (e.prog < 100) return;
  const p = l.players.get(e.holder) || holder;
  if (typeof giveSupply === 'function') giveSupply(l, p);
  l.fx.push(['pk', p.id, 2], ['x', Math.round(e.x), Math.round(e.y), 3, -1], ['m', 'supplyCracked', { name: p.name }]);
  endEvent(l, e);
}

// ---------- Events ----------
function eventSpot(l, minR, maxR) {
  minR = Math.max(minR, CORE_R + 150);
  for (let i = 0; i < 40; i++) {
    const a = Math.random() * Math.PI * 2, r = rand(minR, maxR);
    const x = Math.cos(a) * r, y = Math.sin(a) * r;
    if (farFromBases(l, x, y, 800)) return { x, y };
  }
  const a = Math.random() * Math.PI * 2, r = rand(minR, maxR);
  return { x: Math.cos(a) * r, y: Math.sin(a) * r };
}
function addEvent(l, type, spot) {
  const e = { id: l.nextId++, type, state: 'warn', x: 0, y: 0, r: 0, startsAt: l.t, endsAt: 0, ast: [] };
  const loc = LOCATION_EVENTS.has(type);
  if (loc) e.startsAt = l.t + 10;
  if (type === 'ore2x') { Object.assign(e, eventSpot(l, 400, 1300)); e.r = 350; }
  if (type === 'shower') { Object.assign(e, eventSpot(l, 400, 1300)); e.r = 280; }
  if (type === 'giant') { Object.assign(e, eventSpot(l, 300, 1100)); e.r = 120; }
  if (type === 'blackhole') { Object.assign(e, eventSpot(l, 450, 1100)); e.r = 750; }
  if (type === 'derelict') { Object.assign(e, eventSpot(l, 500, 1350)); e.r = 220; }
  if (type === 'meteor') { Object.assign(e, eventSpot(l, 500, 1350)); e.r = 330; e.meteors = []; e.nextM = 0; }
  if (type === 'freighter') {
    const a = Math.random() * Math.PI * 2;
    e.x = Math.cos(a) * 1600; e.y = Math.sin(a) * 1600;
    const b = a + Math.PI + rand(-0.5, 0.5);
    e.ex = Math.cos(b) * 1600; e.ey = Math.sin(b) * 1600;
    e.r = 60;
  }
  if (type === 'supply') { Object.assign(e, eventSpot(l, 350, 1200)); e.r = 140; e.prog = 0; e.holder = 0; }
  if (type === 'boss') { // flies in from one side, through the middle, out the other
    const a = Math.random() * Math.PI * 2, b = a + Math.PI + rand(-0.3, 0.3);
    e.x = Math.cos(a) * 1500; e.y = Math.sin(a) * 1500; e.ex = Math.cos(b) * 1500; e.ey = Math.sin(b) * 1500;
    e.r = BOSS_SHIP.r;
  }
  if (spot) { e.x = spot.x; e.y = spot.y; if (spot.r) e.r = spot.r; e.big = !!spot.big; }
  l.events.push(e);
  l.lastEvent = type;
  if (!loc) activateEvent(l, e);
  return e;
}
function activateEvent(l, e) {
  e.state = 'active';
  const dur = { ore2x: 75, shower: 150, giant: 180, rush: 60, freighter: 140, blackhole: 70, golden: 9999, derelict: 90, meteor: 25, supply: 45, boss: 110 }[e.type];
  e.endsAt = l.t + dur;
  if (e.type === 'shower') {
    const types = e.big ? ['gold', 'gold', 'gold', 'gold', 'plasma', 'plasma', 'plasma', 'void', 'void', 'void']
      : ['gold', 'gold', 'gold', 'plasma', 'plasma', 'plasma', 'void'];
    for (const t of types) e.ast.push(spawnAsteroid(l, t, { x: e.x, y: e.y, spread: e.r - 60, event: e.id }).id);
  }
  if (e.type === 'giant') {
    e.ast.push(spawnAsteroid(l, 'void', { x: e.x, y: e.y, spread: 1, amount: 60, r: 78, mineMul: 0.4, event: e.id }).id);
  }
  if (e.type === 'blackhole') {
    for (let i = 0; i < 10; i++) {
      const a = (i / 10) * Math.PI * 2, d = rand(230, 330);
      e.ast.push(spawnAsteroid(l, 'plasma', { x: e.x + Math.cos(a) * d, y: e.y + Math.sin(a) * d, spread: 10, event: e.id }).id);
    }
  }
  if (e.type === 'derelict') {
    l.freighter = { kind: 'derelict', x: e.x, y: e.y, vx: 0, vy: 0, ang: rand(0, Math.PI * 2), hull: 260, max: 260, ev: e.id };
    e.breakAt = l.t + 25; // it falls apart by itself if nobody cracks it
  }
  if (e.type === 'boss') {
    const old = l.freighter && l.events.find(ev => ev.id === l.freighter.ev);
    if (old) endEvent(l, old);
    const d = Math.hypot(e.ex - e.x, e.ey - e.y), hull = BOSS_SHIP.hull + BOSS_SHIP.perShip * l.players.size;
    l.freighter = { kind: 'boss', x: e.x, y: e.y, vx: (e.ex - e.x) / d * BOSS_SHIP.speed, vy: (e.ey - e.y) / d * BOSS_SHIP.speed,
      ang: Math.atan2(e.ey - e.y, e.ex - e.x), r: BOSS_SHIP.r, hull, max: hull, ev: e.id, dmg: new Map() };
  }
  if (e.type === 'freighter') {
    const d = Math.hypot(e.ex - e.x, e.ey - e.y);
    l.freighter = { x: e.x, y: e.y, vx: (e.ex - e.x) / d * 40, vy: (e.ey - e.y) / d * 40, hull: 700, max: 700, ev: e.id };
  }
}
function endEvent(l, e) {
  e.state = 'done';
  for (const id of e.ast) {
    if (l.world.asteroids.has(id)) {
      l.world.asteroids.delete(id);
      l.astChanged.add(id);
      for (const p of l.players.values()) if (p.mineTarget === id) p.mineTarget = 0;
    }
  }
  if (l.freighter && l.freighter.ev === e.id) l.freighter = null;
}
function activeEvent(l, type) { return l.events.find(e => e.type === type && e.state === 'active'); }
function meteorImpact(l, x, y) {
  for (const p of l.players.values()) if (p.alive && Math.hypot(p.x - x, p.y - y) < METEOR.radius) damage(l, p, METEOR.dmg, null);
  for (const a of l.world.asteroids.values()) {
    if (a.dead || Math.hypot(a.x - x, a.y - y) > astRadius(a) + 45) continue;
    if (a.type === 'volatile') { hitRock(l, a, 999, null); continue; }
    // the meteor smashes the asteroid open: its ore spills out as loose loot
    const units = Math.min(a.amount, 30);
    dropLoot(l, a.x, a.y, units, units * a.value, a.ti, null, 'npc', 3, { speed: [60, 160] });
    depleteAsteroid(l, a);
  }
  if (Math.random() < 0.35) dropLoot(l, x, y, 5, 5 * pick([10, 18]), pick([3, 4]), null, 'npc', 1);
  l.fx.push(['mi', Math.round(x), Math.round(y)]);
}
function directorPhase(l) {
  const el = l.t * 900 / l.dur;
  const i = DIRECTOR.findIndex(ph => el < ph.until);
  return i < 0 ? DIRECTOR.length - 1 : i;
}
function pickWeighted(entries) {
  let total = 0;
  for (const [, w] of entries) total += w;
  let r = Math.random() * total;
  for (const [t, w] of entries) { if ((r -= w) <= 0) return t; }
  return entries[entries.length - 1][0];
}
// ---------- Room vote: twice a match the TV offers three events and the room shouts one out ----------
function voteTick(l) {
  if (!l.party) { l.vote = null; return; }
  if (l.voteWorld !== l.world) { l.voteWorld = l.world; l.voteN = 0; l.vote = null; } // new match
  const v = l.vote;
  if (v) {
    if (l.t < v.until) return;
    const room = v.pick >= 0, type = v.types[room ? v.pick : Math.floor(Math.random() * v.types.length)];
    l.vote = null;
    l.fx.push(['rv', EVENT_TYPES.indexOf(type), room ? 1 : 0]);
    if (room) l.fx.push(['m', 'roomPick']);
    addEvent(l, type);
    return;
  }
  const at = ROOM_VOTE.at[l.voteN] * l.dur;
  if (!(l.t >= at)) return;
  l.voteN++;
  if (l.t > at + 5 || l.dur - l.t < l.fin + 30) return;
  const pool = (l.mode === 'gun' ? ROOM_VOTE.gun : ROOM_VOTE.types).filter(t => !(t === 'meteor' && l.twist === 'storm') && !l.events.some(e => e.type === t && e.state !== 'done'));
  const types = [];
  while (types.length < 3 && pool.length) types.push(pool.splice(Math.floor(Math.random() * pool.length), 1)[0]);
  if (types.length < 2) return;
  l.vote = { types, until: l.t + ROOM_VOTE.open, pick: -1 };
  l.nextEventAt = Math.max(l.nextEventAt, l.t + ROOM_VOTE.open + 40 * l.dur / 900); // the director holds back
}
// for g.vt: [seconds left, event, event, event], 0 = no vote open
function voteState(l) { return l.vote ? [Math.max(0, Math.ceil(l.vote.until - l.t)), ...l.vote.types.map(t => EVENT_TYPES.indexOf(t))] : 0; }
function voteCast(l, i) { if (l.vote && Number.isInteger(i) && i >= 0 && i < l.vote.types.length) l.vote.pick = i; } // the last press counts
function updateEvents(l) {
  const left = l.dur - l.t;
  voteTick(l);
  // fixed appointments: two supply drops and one mothership per match, whatever its length
  for (const s of l.schedule) if (!s.done && l.t >= s.at) { s.done = true; addEvent(l, s.type); }
  if (l.twist === 'storm' && left > 20 && !l.events.some(e => e.type === 'meteor')) { const was = l.lastEvent; addEvent(l, 'meteor').storm = true; l.lastEvent = was; }
  // Gun Game is about kills: no golden phase, no final delivery, and only the events that are a hazard
  const gun = l.mode === 'gun';
  if (!gun && !l.goldenStarted && left <= l.fin) {
    l.goldenStarted = true;
    addEvent(l, 'golden');
    // a huge rare shower lands in the core
    addEvent(l, 'shower', { x: 0, y: 0, r: 330, big: true });
  } else if (!gun && !l.finalGiant && left <= l.fin / 2) {
    l.finalGiant = true;
    addEvent(l, 'giant', { x: 0, y: 0 });
  } else if (l.t >= l.nextEventAt && left > l.fin + l.dur / 30) {
    // Match Director: pick from this phase's weighted pool; never repeat, never two location events at once
    l.phase = directorPhase(l);
    const ph = DIRECTOR[l.phase], sc = l.dur / 900, often = l.twist === 'rich' ? 0.7 : 1;
    const busy = l.events.some(e => LOCATION_EVENTS.has(e.type) && e.state !== 'done' && !e.storm && e.type !== 'supply');
    const options = Object.entries(ph.pool).filter(([t]) => t !== l.lastEvent && !(busy && LOCATION_EVENTS.has(t)) && !(l.twist === 'storm' && t === 'meteor') && !(t === 'rush' && activeEvent(l, 'rush')) && !(gun && t !== 'meteor' && t !== 'blackhole'));
    if (options.length) { addEvent(l, pickWeighted(options)); l.nextEventAt = l.t + rand(ph.gap[0], ph.gap[1]) * sc * often; }
    else l.nextEventAt = l.t + 15 * sc;
  }
  // Final Delivery: in the last 30s the richest unbanked cargo is revealed
  if (!gun && left <= FINAL_DELIVERY_S && l.tick % 10 === 0) {
    if (!l.fdStarted) { l.fdStarted = true; l.fx.push(['m', 'fdStart']); }
    let best = null;
    for (const p of l.players.values()) if (p.alive && p.cargo.value >= 60 && (!best || p.cargo.value > best.cargo.value)) best = p;
    if (best && best.id !== l.fdId) l.fx.push(['m', 'fdCarry', { name: best.name, cash: Math.round(best.cargo.value) }]);
    l.fdId = best ? best.id : 0; l.fdVal = best ? Math.round(best.cargo.value) : 0;
  }
  for (const e of l.events) {
    if (e.state === 'warn' && l.t >= e.startsAt) activateEvent(l, e);
    if (e.state !== 'active') continue;
    if (e.type === 'freighter' && l.freighter) {
      const f = l.freighter;
      f.x += f.vx * DT; f.y += f.vy * DT;
      e.x = f.x; e.y = f.y;
      if (Math.hypot(f.x - e.ex, f.y - e.ey) < 60) { l.fx.push(['m', 'freighterEscaped']); endEvent(l, e); }
    }
    if ((e.type === 'shower' || e.type === 'giant') && !e.ast.some(id => l.world.asteroids.has(id))) endEvent(l, e);
    if (e.type === 'supply') updateSupply(l, e);
    if (e.type === 'boss' && l.freighter && l.freighter.ev === e.id) {
      const f = l.freighter;
      f.x += f.vx * DT; f.y += f.vy * DT; e.x = f.x; e.y = f.y;
      if (typeof bossTick === 'function') bossTick(l, f, e); // its attacks (combat.js)
      if (Math.hypot(f.x - e.ex, f.y - e.ey) < 60 || l.t >= e.endsAt) { l.fx.push(['m', 'bossEscaped']); endEvent(l, e); }
    }
    if (e.state !== 'active') continue;
    if (e.type === 'derelict' && l.freighter && l.freighter.ev === e.id && l.t >= e.breakAt) breakDerelict(l, null);
    if (e.type === 'meteor') {
      e.nextM -= DT;
      if (e.nextM <= 0 && l.t < e.endsAt - METEOR.warn) {
        e.nextM = METEOR.every;
        const a = Math.random() * Math.PI * 2, d = Math.sqrt(Math.random()) * e.r;
        e.meteors.push({ x: e.x + Math.cos(a) * d, y: e.y + Math.sin(a) * d, t: METEOR.warn });
      }
      for (const m of e.meteors) { m.t -= DT; if (m.t <= 0) meteorImpact(l, m.x, m.y); }
      e.meteors = e.meteors.filter(m => m.t > 0);
    }
    if (e.state === 'active' && l.t >= e.endsAt) endEvent(l, e);
  }
  l.events = l.events.filter(e => e.state !== 'done');
}

