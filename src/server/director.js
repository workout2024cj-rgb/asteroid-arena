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
  l.fx.push(['m', att ? `${att.name} cracked the derelict open! Grab the crates!` : 'The derelict broke apart! Grab the crates!']);
  const e = l.events.find(ev => ev.id === f.ev);
  if (e) e.state = 'done';
  l.freighter = null;
}
function damageFreighter(l, amt, att) {
  const f = l.freighter;
  if (!f) return;
  f.hull -= amt;
  if (f.hull <= 0 && f.kind === 'derelict') { breakDerelict(l, att); return; }
  if (f.hull <= 0) {
    const value = 600 + 100 * l.phase, units = value / 20;
    dropLoot(l, f.x, f.y, units, value, 4, att ? att.team : null, 'npc', 8);
    l.pickups.push({ id: l.nextId++, x: f.x, y: f.y, vx: rand(-80, 80), vy: rand(-80, 80), kind: 'decoy', expire: l.t + 45 });
    l.fx.push(['x', Math.round(f.x), Math.round(f.y), 5, -1]);
    l.fx.push(['m', `${att ? att.name : 'Someone'} destroyed the freighter!`]);
    const e = l.events.find(ev => ev.id === f.ev);
    if (e) e.state = 'done';
    l.freighter = null;
  }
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
  if (spot) { e.x = spot.x; e.y = spot.y; if (spot.r) e.r = spot.r; e.big = !!spot.big; }
  l.events.push(e);
  l.lastEvent = type;
  if (!loc) activateEvent(l, e);
  return e;
}
function activateEvent(l, e) {
  e.state = 'active';
  const dur = { ore2x: 75, shower: 150, giant: 180, rush: 60, freighter: 140, blackhole: 70, golden: 9999, derelict: 90, meteor: 25 }[e.type];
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
    // the meteor smashes the asteroid open: its ore spills out as loose loot
    const units = Math.min(a.amount, 30);
    dropLoot(l, a.x, a.y, units, units * a.value, a.ti, null, 'npc', 3, { speed: [60, 160] });
    depleteAsteroid(l, a);
  }
  if (Math.random() < 0.35) dropLoot(l, x, y, 5, 5 * pick([10, 18]), pick([3, 4]), null, 'npc', 1);
  l.fx.push(['mi', Math.round(x), Math.round(y)]);
}
function directorPhase(l) {
  const el = l.t * 900 / MATCH_SECONDS;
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
function updateEvents(l) {
  const left = MATCH_SECONDS - l.t;
  if (!l.goldenStarted && left <= FINAL_SECONDS) {
    l.goldenStarted = true;
    addEvent(l, 'golden');
    // a huge rare shower lands in the core
    addEvent(l, 'shower', { x: 0, y: 0, r: 330, big: true });
  } else if (!l.finalGiant && left <= 90) {
    l.finalGiant = true;
    addEvent(l, 'giant', { x: 0, y: 0 });
  } else if (l.t >= l.nextEventAt && left > FINAL_SECONDS + 30) {
    // Match Director: pick from this phase's weighted pool; never repeat, never two location events at once
    l.phase = directorPhase(l);
    const ph = DIRECTOR[l.phase], sc = MATCH_SECONDS / 900;
    const busy = l.events.some(e => LOCATION_EVENTS.has(e.type) && e.state !== 'done');
    const options = Object.entries(ph.pool).filter(([t]) => t !== l.lastEvent && !(busy && LOCATION_EVENTS.has(t)));
    if (options.length) { addEvent(l, pickWeighted(options)); l.nextEventAt = l.t + rand(ph.gap[0], ph.gap[1]) * sc; }
    else l.nextEventAt = l.t + 15 * sc;
  }
  // Final Delivery: in the last 30s the richest unbanked cargo is revealed
  if (left <= FINAL_DELIVERY_S && l.tick % 10 === 0) {
    if (!l.fdStarted) { l.fdStarted = true; l.fx.push(['m', 'FINAL DELIVERY: the richest cargo is marked. Stop it or bank it!']); }
    let best = null;
    for (const p of l.players.values()) if (p.alive && p.cargo.value >= 60 && (!best || p.cargo.value > best.cargo.value)) best = p;
    if (best && best.id !== l.fdId) l.fx.push(['m', `${best.name} is carrying $${Math.round(best.cargo.value)}: stop them!`]);
    l.fdId = best ? best.id : 0; l.fdVal = best ? Math.round(best.cargo.value) : 0;
  }
  for (const e of l.events) {
    if (e.state === 'warn' && l.t >= e.startsAt) activateEvent(l, e);
    if (e.state !== 'active') continue;
    if (e.type === 'freighter' && l.freighter) {
      const f = l.freighter;
      f.x += f.vx * DT; f.y += f.vy * DT;
      e.x = f.x; e.y = f.y;
      if (Math.hypot(f.x - e.ex, f.y - e.ey) < 60) { l.fx.push(['m', 'The freighter escaped.']); endEvent(l, e); }
    }
    if ((e.type === 'shower' || e.type === 'giant') && !e.ast.some(id => l.world.asteroids.has(id))) endEvent(l, e);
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

