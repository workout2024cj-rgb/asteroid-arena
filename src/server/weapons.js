function addProj(l, o) { o.id = l.nextId++; l.proj.push(o); }

const droneCount = p => 2 + (p.upg.sys >= 2 ? 1 : 0) + (p.upg.sys >= 4 ? 1 : 0);
// Drones can be shot down. Each has DRONE_HP; a wrecked drone is rebuilt after DRONE_REBUILD_S, one at a time.
const DRONE_HP = 20, DRONE_REBUILD_S = 5, DRONE_R = 11;
const droneUp = (p, i) => !(p.droneHp && p.droneHp[i] !== undefined && p.droneHp[i] <= 0);
function fullDrones(p) { p.droneHp = [DRONE_HP, DRONE_HP, DRONE_HP, DRONE_HP]; p.droneReb = 0; }
// count in the low 3 bits, which drones are alive in the bits above (for the snapshot)
function droneBits(p) {
  const n = droneCount(p); let m = 0;
  for (let i = 0; i < n; i++) if (droneUp(p, i)) m |= 1 << i;
  return n | (m << 3);
}
function rebuildDrones(p) {
  if (!p.droneHp) fullDrones(p);
  const n = droneCount(p), down = [];
  for (let i = 0; i < n; i++) if (p.droneHp[i] <= 0) down.push(i);
  if (!down.length) { p.droneReb = 0; return; }
  if (p.droneReb <= 0) p.droneReb = DRONE_REBUILD_S;
  p.droneReb -= DT;
  if (p.droneReb <= 0) { p.droneHp[down[0]] = DRONE_HP; p.droneReb = down.length > 1 ? DRONE_REBUILD_S : 0; }
}
function hurtDrone(l, q, i, amt, att) {
  if (!droneUp(q, i)) return;
  q.droneHp[i] -= amt;
  const pos = dronePos(l, q, i, droneCount(q));
  if (att && att.ws) l.fx.push(['hm', att.id, Math.round(pos.x), Math.round(pos.y), r1(amt), 0]);
  if (q.droneHp[i] <= 0) l.fx.push(['dk', Math.round(pos.x), Math.round(pos.y), q.id]);
}
// Enemy drones along a line from (x,y) in direction (dx,dy) for len units: calls fn(owner, index) for each
function dronesOnLine(l, team, x, y, dx, dy, len, rad, fn) {
  for (const q of l.players.values()) {
    if (!q.alive || q.weapon !== 'drones' || !enemyOf(team, q)) continue;
    if (Math.abs(q.x - x) > len + 80 && Math.abs(q.x - (x + dx * len)) > 80) continue;
    const n = droneCount(q);
    for (let i = 0; i < n; i++) {
      if (!droneUp(q, i)) continue;
      const pos = dronePos(l, q, i, n);
      if (rayCircle(x, y, dx, dy, len, pos.x, pos.y, DRONE_R + rad) < len) fn(q, i);
    }
  }
}
function dronePos(l, p, i, n) {
  const a = l.t * 2.2 + i * Math.PI * 2 / n;
  return { x: p.x + Math.cos(a) * WEAPONS.drones.orbit, y: p.y + Math.sin(a) * WEAPONS.drones.orbit };
}
// The enemy closest to where this ship is aiming (used by missile lock and drone focus)
// Is the straight line between two points free of walls and asteroids?
function lineClear(l, x1, y1, x2, y2) {
  const len = Math.hypot(x2 - x1, y2 - y1);
  if (len < 1) return true;
  const dx = (x2 - x1) / len, dy = (y2 - y1) / len, end = len - 20; // ignore the last bit (the target itself)
  for (const wl of l.world.walls) if (rayWall(x1, y1, dx, dy, end, wl, 2) < end) return false;
  for (const a of l.world.asteroids.values()) {
    if (a.dead || Math.abs(a.x - (x1 + x2) / 2) > len / 2 + a.r || Math.abs(a.y - (y1 + y2) / 2) > len / 2 + a.r) continue;
    if (rayCircle(x1, y1, dx, dy, end, a.x, a.y, astRadius(a)) < end) return false;
  }
  return true;
}
// opts: { base, grow } narrows the lock cone; { los: true } skips targets behind rocks/walls
function aimTarget(l, p, maxD, opts) {
  const dx = Math.cos(p.aim), dy = Math.sin(p.aim);
  const base = opts && opts.base !== undefined ? opts.base : 120, grow = opts && opts.grow !== undefined ? opts.grow : 0.35;
  let best = 0, bs = Infinity;
  const consider = (id, x, y) => {
    const rx = x - p.x, ry = y - p.y, fwd = rx * dx + ry * dy;
    if (fwd < 0 || fwd > maxD) return;
    const perp = Math.abs(rx * dy - ry * dx);
    if (perp > base + fwd * grow) return;
    if (opts && opts.los && !lineClear(l, p.x, p.y, x, y)) return;
    const sc = perp + fwd * 0.08;
    if (sc < bs) { bs = sc; best = id; }
  };
  for (const q of combatants(l)) if (enemyOf(p.team, q) && q.prot <= 0) consider(q.id, q.x, q.y);
  if (l.freighter) consider(-1, l.freighter.x, l.freighter.y);
  return best;
}
function castRay(l, p, dx, dy, range, shipR = SHIP_R * 1.5) {
  let best = range, hit = null, rock = null;
  for (const wl of l.world.walls) { const t = rayWall(p.x, p.y, dx, dy, best, wl, 2); if (t < best) { best = t; hit = null; } }
  for (const a of l.world.asteroids.values()) {
    if (a.dead || Math.abs(a.x - p.x) > best + a.r || Math.abs(a.y - p.y) > best + a.r) continue;
    const t = rayCircle(p.x, p.y, dx, dy, best, a.x, a.y, astRadius(a));
    if (t < best) { best = t; hit = null; rock = a; }
  }
  for (const q of combatants(l)) {
    if (!enemyOf(p.team, q) || q.prot > 0) continue;
    const t = rayCircle(p.x, p.y, dx, dy, best, q.x, q.y, shipR);
    if (t < best) { best = t; hit = q; rock = null; }
  }
  if (l.freighter) {
    const t = rayCircle(p.x, p.y, dx, dy, best, l.freighter.x, l.freighter.y, l.freighter.r || 42);
    if (t < best) { best = t; hit = 'f'; rock = null; }
  }
  return { dist: best, hit, rock };
}
function dronesTick(l, p, firing) {
  const w = WEAPONS.drones, n = droneCount(p);
  let target = null;
  if (firing && p.lockId) target = findTarget(l, p.lockId);
  if (target && target.alive === false) target = null;
  if (!target && (p.prot <= 0 || firing)) {
    let bd = w.range;
    for (const q of combatants(l)) {
      if (!enemyOf(p.team, q) || q.prot > 0) continue;
      const d = dist(p, q);
      if (d < bd) { bd = d; target = q; }
    }
  }
  for (let i = 0; i < n; i++) {
    if (p.droneCd[i] === undefined) p.droneCd[i] = rand(0, w.cd);
    p.droneCd[i] -= p.oc > 0 ? DT * SUPPLY.fireRate : DT;
    if (!droneUp(p, i) || !target || p.droneCd[i] > 0) continue;
    const pos = dronePos(l, p, i, n);
    if (Math.hypot(target.x - pos.x, target.y - pos.y) > w.focusRange) continue;
    const spd = w.speed * p.pspdMul, tt = Math.hypot(target.x - pos.x, target.y - pos.y) / spd;
    const a = Math.atan2(target.y + (target.vy || 0) * tt - pos.y, target.x + (target.vx || 0) * tt - pos.x);
    addProj(l, { kind: 'd', owner: p.id, team: p.team, x: pos.x, y: pos.y, vx: Math.cos(a) * spd, vy: Math.sin(a) * spd,
      life: w.focusRange / w.speed + 0.1, dmg: w.dmg * p.dmgMul, r: 3 });
    p.droneCd[i] = w.cd * p.cdMul * rand(0.9, 1.1);
  }
}
function fireWeapons(l, p) {
  const rate = p.oc > 0 ? SUPPLY.fireRate : 1; // Overcharge shoots faster
  p.fireCd -= DT * rate; p.beamLen = 0;
  // twists that change how ships fly (step() reads these; the phone gets them in `me`)
  p.rg = l.twist === 'turbo' ? TWIST.turboRefill : 1; p.hv = l.twist === 'heavy' ? TWIST.heavyPull : 0;
  p.boostRun = p.boostT > 0 ? (p.boostRun || 0) + DT : 0; // how long this boost has been running (for missile locks)
  const inp = p.lastInput, am = Math.hypot(inp.ax, inp.ay);
  if (p.weapon === 'missiles' || p.weapon === 'drones') {
    p.lockId = am > 0.25 ? aimTarget(l, p, p.weapon === 'missiles' ? MISSILE_LOCK_RANGE : WEAPONS.drones.focusRange) : 0;
  } else p.lockId = 0;
  const firing = am >= 0.7;
  missionTick(l, p); // base robbery and contracts
  if (p.hook) harpoonTick(l, p);
  if (p.weapon !== 'sniper') setSlow(p, 0); // swapped away mid-charge: full speed again
  if (p.weapon === 'drones') { if (firing && p.prot > 0) p.prot = 0; dronesTick(l, p, firing); return; }
  if (p.weapon === 'sniper') { sniperTick(l, p, am); return; }
  if (p.weapon === 'laser' && !firing) p.charge = Math.max(0, p.charge - DT * WEAPONS.laser.coolDown);
  if (!firing) return;
  if (p.prot > 0) p.prot = 0;
  const w = WEAPONS[p.weapon], a = p.aim, dx = Math.cos(a), dy = Math.sin(a);
  if (p.weapon === 'laser') { laserTick(l, p, dx, dy, w); return; }
  if (p.fireCd > 0) return;
  p.fireCd = w.cd * p.cdMul;
  const sx = p.x + dx * 20, sy = p.y + dy * 20, spd = w.speed * p.pspdMul, life = w.range / w.speed;
  const base = { owner: p.id, team: p.team, x: sx, y: sy, dmg: w.dmg * p.dmgMul };
  if (p.weapon === 'pulse') {
    addProj(l, { ...base, kind: 'p', vx: dx * spd + p.vx * 0.3, vy: dy * spd + p.vy * 0.3, life, r: 4 });
  } else if (p.weapon === 'gravity') {
    addProj(l, { ...base, kind: 'g', vx: dx * spd + p.vx * 0.3, vy: dy * spd + p.vy * 0.3, life, r: 10, pull: w.pull, pullForce: w.pullForce, blast: w.blast, debrisR: w.debrisR, debrisDps: w.debrisDps * p.dmgMul });
  } else if (p.weapon === 'chain') {
    chainLightning(l, p, sx, sy, dx, dy, w);
  } else if (p.weapon === 'scatter') {
    for (let i = 0; i < w.pellets; i++) {
      const ang = a + (i / (w.pellets - 1) - 0.5) * 2 * w.spread + rand(-0.04, 0.04);
      const s = spd * rand(0.9, 1.05);
      addProj(l, { ...base, kind: 's', vx: Math.cos(ang) * s + p.vx * 0.3, vy: Math.sin(ang) * s + p.vy * 0.3, life, r: 3 });
    }
  } else if (p.weapon === 'missiles') {
    const target = p.lockId || 0; // locked: the enemy closest to where you aim
    for (let i = 0; i < w.count; i++) {
      const ang = a + (i - 1) * 0.25;
      addProj(l, { ...base, kind: 'm', vx: Math.cos(ang) * spd, vy: Math.sin(ang) * spd, life, r: 5, target, turn: w.turn });
    }
  } else if (p.weapon === 'mines') {
    const mine = l.proj.filter(b => b.kind === 'n' && b.owner === p.id && !b.gone);
    if (mine.length >= w.max) mine[0].gone = true; // the oldest one fizzles out
    const back = p.angle + Math.PI;
    addProj(l, { ...base, kind: 'n', x: p.x + Math.cos(back) * 30, y: p.y + Math.sin(back) * 30,
      vx: 0, vy: 0, life: w.life, age: 0, fuse: 0, r: 12 });
  } else if (p.weapon === 'ricochet') {
    addProj(l, { ...base, kind: 'r', vx: dx * spd + p.vx * 0.3, vy: dy * spd + p.vy * 0.3, life, r: w.r, bounce: 0 });
  } else if (p.weapon === 'harpoon') {
    if (p.hook) { p.fireCd = 0.2; return; } // one line at a time
    addProj(l, { ...base, kind: 'k', vx: dx * spd, vy: dy * spd, life, r: 8 });
  } else if (p.weapon === 'ion') {
    addProj(l, { ...base, kind: 'i', vx: dx * spd, vy: dy * spd, life, r: 7, ion: { drain: w.drain, dis: w.disable } });
  }
}
// Slows a ship to `mul` of its top speed (0 = back to normal). The phone gets the new speed in `me`, so prediction agrees.
function setSlow(p, mul) {
  const slowed = p.slowSpd !== undefined && p.spd === p.slowSpd; // an upgrade bought meanwhile resets spd by itself
  if (mul && !slowed) { p.fastSpd = p.spd; p.spd = p.slowSpd = p.spd * mul; }
  else if (!mul && slowed) { p.spd = p.fastSpd; p.slowSpd = undefined; }
}
// Sniper: holding the stick charges, letting go fires along the last direction you were holding.
// Once charging, a thumb that drifts inward keeps the charge: only really letting go (or the mouse button, 0.5) fires.
const SNIPE_HOLD = 0.55;
const sniperFull = c => c >= 0.99; // the one meaning of "full": the snapshot (net.js) uses it too, so a bar that shows full always kills
function sniperTick(l, p, am) {
  const w = WEAPONS.sniper, firing = am >= (p.charge > 0 ? SNIPE_HOLD : 0.7);
  // a dropped or badly lagging player must not fire by accident
  if (!p.bot && (!p.ws || (p.lastSeq > 0 && p.lastInput.seq === undefined))) { p.charge = 0; setSlow(p, 0); return; }
  if (firing) {
    if (p.prot > 0) p.prot = 0;
    if (p.fireCd <= 0) {
      const a = Math.atan2(p.lastInput.ay, p.lastInput.ax);
      if (p.charge <= 0) p.steady = p.prevAim = p.prevAim2 = p.holdAim = a;
      // the steady point follows the aim at a limited speed; whatever it cannot follow spills charge
      const gap = angDiff(p.steady, a), step = w.track * DT, over = Math.abs(gap) - step - w.slack;
      p.steady = over > 0 ? a : p.steady + Math.max(-step, Math.min(step, gap));
      p.charge = Math.min(1, p.charge + DT * (p.oc > 0 ? SUPPLY.fireRate : 1) / w.charge);
      if (over > 0) p.charge = Math.max(Math.min(p.charge, w.keep), p.charge - over * w.spill);
      p.prevAim2 = p.prevAim; p.prevAim = p.holdAim; p.holdAim = a;
    }
  } else if (p.charge > 0) {
    // a lifting thumb often rolls the stick in its last moment: if the aim was still until then, that roll does not count
    const rolled = Math.abs(angDiff(p.holdAim, p.prevAim)) > 0.05 && Math.abs(angDiff(p.prevAim, p.prevAim2)) < 0.04;
    if (p.charge >= w.minCharge) sniperShot(l, p, rolled ? p.prevAim : p.holdAim);
    p.charge = 0;
  }
  setSlow(p, p.charge > 0 ? w.slow : 0);
  // while charging, beamLen tells every phone how long to draw the warning laser
  if (p.charge > 0) p.beamLen = Math.max(20, castRay(l, p, Math.cos(p.holdAim), Math.sin(p.holdAim), w.range, w.hitR).dist);
}
function sniperShot(l, p, aim) {
  const w = WEAPONS.sniper, c = p.charge, full = sniperFull(c), dx = Math.cos(aim), dy = Math.sin(aim);
  const dmg = (full ? w.fullDmg : w.minDmg + (w.maxDmg - w.minDmg) * Math.pow(c, 1.5)) * p.dmgMul;
  p.fireCd = w.cd * (full ? 1 : w.cdMin + (1 - w.cdMin) * c * c) * p.cdMul;
  const r = castRay(l, p, dx, dy, w.range, w.hitR);
  dronesOnLine(l, p.team, p.x, p.y, dx, dy, r.dist, 3, (q, i) => hurtDrone(l, q, i, dmg, p));
  shootMines(l, p.team, p.x, p.y, dx, dy, r.dist, 3);
  if (r.hit === 'f') damageFreighter(l, dmg, p);
  else if (r.hit) damage(l, r.hit, dmg, p, { w: 'sniper', kill: full });
  else if (r.rock) shootRock(l, r.rock, dmg, p);
  const ex = p.x + dx * r.dist, ey = p.y + dy * r.dist;
  l.fx.push(['sn', Math.round(p.x), Math.round(p.y), Math.round(ex), Math.round(ey), p.id, full ? 10 : Math.min(9, Math.round(c * 10))]);
  if (r.hit) l.fx.push(['h', Math.round(ex), Math.round(ey), 7]);
}
// Chain Lightning: zaps the enemy closest to your aim, then arcs to nearby enemies
function chainLightning(l, p, sx, sy, dx, dy, w) {
  const pts = [Math.round(sx), Math.round(sy)];
  const first = aimTarget(l, p, w.range, { base: w.coneBase, grow: w.coneGrow, los: true });
  if (!first) { // fizzle: the bolt stops at the first rock/wall in the way
    const r = castRay(l, p, dx, dy, w.range * 0.6);
    pts.push(Math.round(p.x + dx * r.dist), Math.round(p.y + dy * r.dist));
    l.fx.push(['ch', p.id, ...pts]);
    return;
  }
  let cur = findTarget(l, first);
  const hit = new Set();
  let dmg = w.dmg * p.dmgMul;
  for (let j = 0; j <= w.jumps && cur; j++) {
    pts.push(Math.round(cur.x), Math.round(cur.y));
    hit.add(cur);
    if (cur === l.freighter) damageFreighter(l, dmg, p); else damage(l, cur, dmg, p, { w: 'chain' });
    dmg *= w.falloff;
    let next = null, bd = w.jump;
    for (const q of combatants(l)) {
      if (!enemyOf(p.team, q) || q.prot > 0 || hit.has(q)) continue;
      const d = Math.hypot(q.x - cur.x, q.y - cur.y);
      if (d < bd) { bd = d; next = q; }
    }
    cur = next;
  }
  l.fx.push(['ch', p.id, ...pts]);
}
// Gravity Well detonation: damage falls off from the center
function gravityBlast(l, b) {
  const att = l.players.get(b.owner) || null;
  for (const q of combatants(l)) {
    if (!enemyOf(b.team, q) || q.prot > 0) continue;
    const d = Math.hypot(q.x - b.x, q.y - b.y);
    if (d < b.blast) damage(l, q, b.dmg * (1 - 0.5 * d / b.blast), att, { w: 'gravity' });
  }
  if (l.freighter && Math.hypot(l.freighter.x - b.x, l.freighter.y - b.y) < b.blast + (l.freighter.r || 42)) damageFreighter(l, b.dmg, att);
  for (const q of l.players.values()) {
    if (!q.alive || q.weapon !== 'drones' || !enemyOf(b.team, q)) continue;
    const n = droneCount(q);
    for (let i = 0; i < n; i++) { const pos = dronePos(l, q, i, n); if (Math.hypot(pos.x - b.x, pos.y - b.y) < b.blast) hurtDrone(l, q, i, b.dmg, att); }
  }
  blastRocks(l, b.x, b.y, b.blast, b.dmg, att);
  l.fx.push(['gx', Math.round(b.x), Math.round(b.y), b.owner]);
}
function laserTick(l, p, dx, dy, w) {
  const r = castRay(l, p, dx, dy, w.range);
  const best = r.dist, hit = r.hit;
  p.beamLen = Math.max(20, best);
  let onDrone = false;
  dronesOnLine(l, p.team, p.x, p.y, dx, dy, best, 2, () => { onDrone = true; });
  // heat builds while the beam is on something, cools when it slips off
  if (hit || onDrone) p.charge = Math.min(1, p.charge + DT / w.heatUp);
  else p.charge = Math.max(0, p.charge - DT * w.coolDown);
  const amt = w.dps * (w.cold + (w.hot - w.cold) * p.charge * p.charge) * p.dmgMul * (p.oc > 0 ? SUPPLY.fireRate : 1) * DT;
  dronesOnLine(l, p.team, p.x, p.y, dx, dy, best, 2, (q, i) => hurtDrone(l, q, i, amt, p));
  shootMines(l, p.team, p.x, p.y, dx, dy, best, 2);
  if (hit === 'f') damageFreighter(l, amt, p);
  else if (hit) damage(l, hit, amt, p, { w: 'laser' });
  else if (r.rock) shootRock(l, r.rock, amt, p);
  if (hit && l.tick % 3 === 0) l.fx.push(['h', Math.round(p.x + dx * best), Math.round(p.y + dy * best)]);
}
// ---- Ricochet Disc: mirror the flight off whatever it touched, and hit harder ----
function bounceDisc(l, b, dx, dy, t, solid) {
  const hx = b.x + dx * t, hy = b.y + dy * t;
  let cx = solid.x, cy = solid.y; // asteroid center, or the closest point of a wall
  if (solid.x1 !== undefined) {
    const sx = solid.x2 - solid.x1, sy = solid.y2 - solid.y1;
    const k = Math.max(0, Math.min(1, ((hx - solid.x1) * sx + (hy - solid.y1) * sy) / (sx * sx + sy * sy)));
    cx = solid.x1 + sx * k; cy = solid.y1 + sy * k;
  }
  let nx = hx - cx, ny = hy - cy; const n = Math.hypot(nx, ny) || 1; nx /= n; ny /= n;
  const vn = b.vx * nx + b.vy * ny;
  if (vn < 0) { b.vx -= 2 * vn * nx; b.vy -= 2 * vn * ny; }
  const clear = (solid.x1 !== undefined ? solid.r : astRadius(solid)) + b.r + 1; // step right out, or it bounces twice
  b.x = cx + nx * clear; b.y = cy + ny * clear;
  b.bounce++; b.dmg *= WEAPONS.ricochet.grow; b.life -= DT;
  l.fx.push(['rb', Math.round(hx), Math.round(hy), b.bounce]);
}
// ---- Volatile rocks (the blow-up itself is hitRock/explodeRock in world.js) ----
function shootRock(l, a, dmg, att) { if (a.type === 'volatile' && typeof hitRock === 'function') hitRock(l, a, dmg, att); }
function blastRocks(l, x, y, radius, dmg, att) {
  for (const a of l.world.asteroids.values()) if (!a.dead && a.type === 'volatile' && Math.hypot(a.x - x, a.y - y) < radius + a.r) shootRock(l, a, dmg, att);
}
function detonateMinesAt(l, x, y, radius) { // a rock blast sets off nearby mines a moment later
  for (const b of l.proj) if (b.kind === 'n' && !b.gone && !b.fuse && Math.hypot(b.x - x, b.y - y) < radius) b.fuse = 0.15;
}
// ---- Harpoon line: reel in, siphon cargo, snap ----
function unhook(l, p, why) { if (p.hook) { p.hook = null; l.fx.push(['hx', p.id, why]); } }
function harpoonTick(l, p) {
  const w = WEAPONS.harpoon, h = p.hook, q = l.players.get(h.id);
  h.t += DT;
  if (!q || !q.alive || !p.alive || p.weapon !== 'harpoon' || h.t > w.hold) return unhook(l, p, 0);
  h.boost = q.boostT > 0 ? h.boost + DT : 0;
  const dx = p.x - q.x, dy = p.y - q.y, d = Math.hypot(dx, dy) || 1;
  if (h.boost >= w.breakBoost || d > w.snap || !lineClear(l, p.x, p.y, q.x, q.y)) return unhook(l, p, 1);
  if (d > 110) { q.vx += dx / d * w.pull * DT; q.vy += dy / d * w.pull * DT; }
  // cargo flows down the line while there is room in your hold
  const take = Math.min(w.siphon * DT, q.cargo.units, Math.max(0, p.cap - p.cargo.units));
  if (take > 0) {
    const val = q.cargo.value * (take / q.cargo.units);
    q.cargo.units -= take; q.cargo.value -= val;
    p.cargo.units += take; p.cargo.value += val; p.cargo.ti = Math.max(p.cargo.ti, q.cargo.ti); p.stolen += val;
  }
  damage(l, q, w.dps * p.dmgMul * DT, p, { w: 'harpoon' });
}
// ---- Mines ----
function mineTick(l, b) { // returns false once the mine is finished
  const w = WEAPONS.mines;
  b.age += DT; b.life -= DT;
  if (b.fuse > 0) {
    b.fuse -= DT;
    if (b.fuse > 0) return true;
    mineBlast(l, b); return false;
  }
  if (b.age >= w.arm) for (const q of combatants(l)) {
    if (!enemyOf(b.team, q) || q.prot > 0 || Math.hypot(q.x - b.x, q.y - b.y) > w.trigger) continue;
    b.fuse = w.fuse; l.fx.push(['mnt', Math.round(b.x), Math.round(b.y)]);
    break;
  }
  return b.life > 0;
}
function mineBlast(l, b) {
  const w = WEAPONS.mines, att = l.players.get(b.owner) || null;
  for (const q of combatants(l)) {
    if (!enemyOf(b.team, q) || q.prot > 0) continue;
    const d = Math.hypot(q.x - b.x, q.y - b.y);
    if (d < w.blast) damage(l, q, b.dmg * (1 - 0.5 * d / w.blast), att, { w: 'mines' });
  }
  if (l.freighter && Math.hypot(l.freighter.x - b.x, l.freighter.y - b.y) < w.blast + (l.freighter.r || 42)) damageFreighter(l, b.dmg, att);
  blastRocks(l, b.x, b.y, w.blast, b.dmg, att);
  l.fx.push(['mx', Math.round(b.x), Math.round(b.y), b.owner]);
}
// Shots and beams destroy enemy mines in their path (no blast)
function shootMines(l, team, x, y, dx, dy, len, rad) {
  for (const b of l.proj) {
    if (b.kind !== 'n' || b.gone || b.team === team) continue;
    if (rayCircle(x, y, dx, dy, len, b.x, b.y, b.r + rad) > len) continue;
    b.gone = true; l.fx.push(['dk', Math.round(b.x), Math.round(b.y), b.owner]);
  }
}
function updateProjectiles(l) {
  const keep = [];
  for (const b of l.proj) {
    if (b.gone) continue;
    if (b.kind === 'n') { if (mineTick(l, b)) keep.push(b); continue; }
    if (b.kind === 'm' && b.target) {
      const tg = findTarget(l, b.target);
      // Counterplay: a real burst of boost, or an asteroid between missile and target, breaks the lock
      if (!tg || tg.alive === false || tg.boostRun >= MISSILE_BREAK_S) b.target = 0;
      else {
        const ox = tg.x - b.x, oy = tg.y - b.y, dd = Math.hypot(ox, oy);
        if (dd > 1) for (const k of l.rocks) {
          if (Math.abs(k.x - b.x) > dd + k.r || Math.abs(k.y - b.y) > dd + k.r) continue;
          if (rayCircle(b.x, b.y, ox / dd, oy / dd, dd, k.x, k.y, k.r) < dd) { b.target = 0; break; }
        }
      }
      if (b.target) {
        const want = Math.atan2(tg.y - b.y, tg.x - b.x), cur = Math.atan2(b.vy, b.vx);
        const d = angDiff(cur, want), turn = Math.max(-b.turn * DT, Math.min(b.turn * DT, d));
        const sp = Math.hypot(b.vx, b.vy), na = cur + turn;
        b.vx = Math.cos(na) * sp; b.vy = Math.sin(na) * sp;
      }
    }
    if (b.kind === 'g') {
      for (const q of combatants(l)) {
        if (!enemyOf(b.team, q) || q.prot > 0) continue;
        const ox = b.x - q.x, oy = b.y - q.y, d = Math.hypot(ox, oy);
        if (d < b.pull && d > 1) { const a = b.pullForce * (1 - d / b.pull) + 250; q.vx += ox / d * a * DT; q.vy += oy / d * a * DT; }
        if (d < b.debrisR) damage(l, q, b.debrisDps * DT, l.players.get(b.owner) || null, { w: 'gravity' }); // orbiting debris grinds you
      }
      for (const c of l.loot) {
        const ox = b.x - c.x, oy = b.y - c.y, d = Math.hypot(ox, oy);
        if (d < b.pull && d > 1) { c.vx += ox / d * 300 * DT; c.vy += oy / d * 300 * DT; }
      }
      // The orb drifts through asteroids and ships, slowing down so it lingers, and stops at walls.
      const k = Math.pow(0.35, DT);
      b.vx *= k; b.vy *= k;
      const nx = b.x + b.vx * DT, ny = b.y + b.vy * DT;
      if (l.world.walls.some(wl => segDist(nx, ny, wl) < wl.r + b.r) || Math.hypot(nx, ny) > MAP_R) { b.vx = 0; b.vy = 0; }
      else { b.x = nx; b.y = ny; }
      b.life -= DT;
      if (b.life <= 0) gravityBlast(l, b); else keep.push(b);
      continue;
    }
    const sp = Math.hypot(b.vx, b.vy), len = sp * DT, dx = b.vx / sp, dy = b.vy / sp;
    let best = len, hit = null, solid = null;
    for (const wl of l.world.walls) { const t = rayWall(b.x, b.y, dx, dy, best, wl, b.r); if (t < best) { best = t; hit = 'wall'; solid = wl; } }
    for (const a of l.world.asteroids.values()) {
      if (a.dead || Math.abs(a.x - b.x) > a.r + len + 10 || Math.abs(a.y - b.y) > a.r + len + 10) continue;
      const t = rayCircle(b.x, b.y, dx, dy, best, a.x, a.y, astRadius(a) + b.r);
      if (t < best) { best = t; hit = 'ast'; solid = a; }
    }
    for (const q of combatants(l)) {
      if (!enemyOf(b.team, q) || q.prot > 0) continue;
      if (Math.abs(q.x - b.x) > len + 40 || Math.abs(q.y - b.y) > len + 40) continue;
      const t = rayCircle(b.x, b.y, dx, dy, best, q.x, q.y, SHIP_R * 1.5 + b.r);
      if (t < best) { best = t; hit = q; }
    }
    if (l.freighter && b.team !== 'npc') {
      const t = rayCircle(b.x, b.y, dx, dy, best, l.freighter.x, l.freighter.y, (l.freighter.r || 42) + b.r);
      if (t < best) { best = t; hit = 'f'; }
    }
    if (b.kind !== 'g' && b.team !== 'npc') { // shots chew through enemy drones on the way (and keep going)
      const att = l.players.get(b.owner) || null;
      dronesOnLine(l, b.team, b.x, b.y, dx, dy, best, b.r, (q, i) => {
        const key = q.id * 8 + i;
        if (!b.droneHits) b.droneHits = new Set();
        if (b.droneHits.has(key)) return;
        b.droneHits.add(key); hurtDrone(l, q, i, b.dmg, att);
      });
      shootMines(l, b.team, b.x, b.y, dx, dy, best, b.r);
    }
    if (hit === 'ast') shootRock(l, solid, b.dmg, l.players.get(b.owner) || null);
    if (b.kind === 'r' && (hit === 'wall' || hit === 'ast') && b.bounce < WEAPONS.ricochet.bounces) { bounceDisc(l, b, dx, dy, best, solid); keep.push(b); continue; }
    if (hit && b.kind === 'g') { b.x += dx * best; b.y += dy * best; gravityBlast(l, b); continue; }
    if (hit) {
      const hx = b.x + dx * best, hy = b.y + dy * best;
      const att = l.players.get(b.owner) || null;
      if (hit === 'f') damageFreighter(l, b.dmg, att);
      else if (typeof hit === 'object') {
        const bubbled = hit.bub || hit.popT > l.t;
        damage(l, hit, b.dmg, att, { ion: b.ion, w: KIND_WEAPON[b.kind] });
        if (b.kind === 'k' && att && !bubbled && !hit.decoy && hit.alive && att.alive && att.weapon === 'harpoon') {
          att.hook = { id: hit.id, t: 0, boost: 0 }; l.fx.push(['hk', att.id, hit.id]);
        }
      }
      l.fx.push(['h', Math.round(hx), Math.round(hy), PROJ_KINDS.indexOf(b.kind)]);
      continue;
    }
    b.x += b.vx * DT; b.y += b.vy * DT;
    b.life -= DT;
    if (b.kind === 'g' && b.life <= 0) { gravityBlast(l, b); continue; }
    if (b.life > 0 && Math.hypot(b.x, b.y) < MAP_R + 100) keep.push(b);
  }
  l.proj = keep.filter(b => !b.gone);
}

