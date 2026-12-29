// ---------- Snappy guns ----------
// The server decides every hit, but its answer takes a moment to come back. So your own gun does not wait for it:
//  - it points where your thumb (or mouse) is right now, on every frame (liveAim)
//  - pressing fire is sent the same instant instead of with the next 1/20 s step (tickNow)
//  - your shot shows and sounds at once, then slides onto the server's copy of it as soon as that arrives (ghosts)
//  - your own shots are drawn where they are now, not where they were a moment ago like everyone else's
const AIM_R = 46;       // right stick radius: fires after about 32 px of thumb travel
const AIM_SLACK = 1.6;  // a thumb further out than this drags the stick along, so turning around answers at once
let gunInfo = null;     // from the server: { r: overcharge fire rate, w: [[projectile kind, cd, speed, range, count, spread], ...] by weapon number }
let gunCd = 0, ghosts = [], ghostN = 0, ownShots = new Map(); // server shot id -> { vx, vy, ox, oy, at, dur }
function gunReset(g) { if (g) gunInfo = g; gunCd = 0; ghosts = []; ownShots.clear(); hitSpots.length = 0; }
const gunOf = w => gunInfo && gunInfo.w[w];
const isOwnShot = b => !tv && b[4] === myId && (b[1] <= 3 || b[1] === 5 || b[1] === 8);

// Runs one step early, and the next one that much later: the pace stays 20 a second, the picture does not jump
function tickNow() {
  if (phase !== 'playing' || tv || acc <= 0) return;
  fixedTick(); acc -= DT;
}
function liveAim(ship) {
  const i = readInput();
  if (Math.hypot(i.mx, i.my) > 0.15) ship.angle = Math.atan2(i.my, i.mx);
  const am = Math.hypot(i.ax, i.ay);
  ship.aim = am > 0.25 ? Math.atan2(i.ay, i.ax) : ship.angle;
  if (ship.w !== 1) return;
  // Beam Laser: on and off with your thumb; the server's length is used as soon as there is one
  const g = gunOf(1);
  if (am < 0.7) ship.beam = 0;
  else if (!ship.beam && g) ship.beam = clearPath(ship.x, ship.y, Math.cos(ship.aim), Math.sin(ship.aim), g[3]);
}
// how far a shot gets before a rock or a wall
function clearPath(x, y, dx, dy, len) {
  for (const a of world.ast.values()) {
    if (a.amount <= 0) continue;
    const ox = a.x - x, oy = a.y - y, t = ox * dx + oy * dy, r = astR(a);
    if (t < 0 || t - r > len) continue;
    const off = ox * ox + oy * oy - t * t;
    if (off < r * r) len = Math.max(0, Math.min(len, t - Math.sqrt(r * r - off)));
  }
  for (const w of world.walls) {
    const wx = w.x2 - w.x1, wy = w.y2 - w.y1, L2 = wx * wx + wy * wy || 1;
    if (Math.hypot((w.x1 + w.x2) / 2 - x, (w.y1 + w.y2) / 2 - y) > len + Math.sqrt(L2) / 2 + w.r) continue;
    for (let d = 0; d < len; d += 10) {
      const px = x + dx * d, py = y + dy * d, t = Math.max(0, Math.min(1, ((px - w.x1) * wx + (py - w.y1) * wy) / L2));
      if (Math.hypot(px - w.x1 - wx * t, py - w.y1 - wy * t) < w.r) { len = d; break; }
    }
  }
  return len;
}
// Called once per step, with the same rules as fireWeapons() on the server
function gunTick(inp) {
  const g = gunOf(info.w), am = Math.hypot(inp.ax, inp.ay);
  gunCd -= DT * (me.oc > 0 ? gunInfo ? gunInfo.r : 1 : 1);
  if (!g || g[0] < 0 || am < 0.7 || gunCd > 1e-6) return;
  const sys = (info.u && info.u[6]) || 0, [kind, cd, speed, range, count, spread] = g;
  gunCd = cd * Math.pow(0.9, sys);
  const s = renderMe || me, v0 = speed * (1 + 0.1 * sys), push = kind === 2 || kind === 3 ? 0 : 0.3;
  for (let i = 0; i < count; i++) {
    const a = me.aim + (count > 1 ? (i / (count - 1) - 0.5) * 2 * spread : 0), dx = Math.cos(a), dy = Math.sin(a);
    const x = s.x + Math.cos(me.aim) * 20, y = s.y + Math.sin(me.aim) * 20;
    ghosts.push({ id: 'g' + ++ghostN, kind, a, x, y, vx: dx * v0 + me.vx * push, vy: dy * v0 + me.vy * push, at: performance.now(), reach: kind === 5 ? 1e9 : clearPath(x, y, dx, dy, range) });
  }
  if (ghosts.length > 30) ghosts.splice(0, ghosts.length - 30);
}
function ghostPos(g, now) {
  let t = (now - g.at) / 1000;
  if (g.kind === 5) t = (1 - Math.pow(0.35, t)) / 1.0498; // the gravity orb slows down as it flies
  const k = Math.min(1, g.reach / (Math.hypot(g.vx, g.vy) * t || 1));
  return { x: g.x + g.vx * t * k, y: g.y + g.vy * t * k, end: k < 1 };
}
// a new snapshot: pair new shots of mine with the ones already on screen
function gunSnapshot() {
  const s = snaps[snaps.length - 1], now = performance.now(), here = new Set();
  for (const b of s.shots) {
    if (!isOwnShot(b)) continue;
    here.add(b[0]);
    if (ownShots.has(b[0])) continue;
    let best = null, bd = 0.6;
    for (const g of ghosts) {
      if (g.kind !== b[1]) continue;
      const off = Math.abs(Math.atan2(Math.sin(Math.atan2(b[3] - g.y, b[2] - g.x) - g.a), Math.cos(Math.atan2(b[3] - g.y, b[2] - g.x) - g.a)));
      const d = off + (now - g.at < 60 ? 0.05 : 0); // the older volley first
      if (d < bd) { bd = d; best = g; }
    }
    if (!best) { ownShots.set(b[0], { vx: 0, vy: 0, ox: 0, oy: 0, at: now, dur: 1 }); continue; }
    ghosts.splice(ghosts.indexOf(best), 1);
    const p = ghostPos(best, now), o = { vx: best.vx, vy: best.vy, ox: 0, oy: 0, at: now, dur: 1 };
    const q = ownPos(b, o, now); o.ox = p.x - q.x; o.oy = p.y - q.y;
    // the lead melts away slowly enough that the shot never looks like it brakes
    o.dur = Math.max(250, Math.min(900, Math.hypot(o.ox, o.oy) / (Math.hypot(o.vx, o.vy) || 1) * 3000));
    ownShots.set(b[0], o); pjSeen.add(b[0]);
  }
  let gone = 0;
  for (const id of ownShots.keys()) if (!here.has(id)) { ownShots.delete(id); gone++; }
  gunHits(gone);
}
function ownPos(b, o, now) {
  const n = snaps.length, s = snaps[n - 1], prev = n > 1 && snaps[n - 2], p = prev && prev.pj.get(b[0]), gap = prev ? s.t - prev.t : 0;
  if (p && gap >= 25) { o.vx = (b[2] - p[2]) / gap * 1000; o.vy = (b[3] - p[3]) / gap * 1000; }
  const sp = Math.hypot(o.vx, o.vy), ahead = Math.max(0, Math.min(120, now - s.t)) / 1000;
  if (sp < 1 || !ahead) return { x: b[2], y: b[3] };
  const d = b[1] === 5 ? sp * ahead : clearPath(b[2], b[3], o.vx / sp, o.vy / sp, sp * ahead);
  return { x: b[2] + o.vx / sp * d, y: b[3] + o.vy / sp * d };
}
// [id, snapshot-style shot, x, y, vx, vy] of everything you fired
function myShotsNow(list) {
  const now = performance.now(), out = [], s = snaps[snaps.length - 1];
  if (tv || !s) return out;
  for (const b of s.shots) {
    const o = ownShots.get(b[0]); if (!o) continue;
    const q = ownPos(b, o, now), k = Math.max(0, 1 - (now - o.at) / o.dur);
    out.push([b[0], b, q.x + o.ox * k, q.y + o.oy * k, o.vx, o.vy]);
  }
  // still unanswered: the server said no, or the shot already hit something
  ghosts = ghosts.filter(g => now - g.at < Math.min(900, rtt + 220));
  for (const g of ghosts) {
    const p = ghostPos(g, now);
    if (!g.stop) g.stop = p.end || (g.kind !== 5 && list.some(e => e.id !== myId && (e.flags & 1) && !sameTeam(e.id) && Math.hypot(e.x - p.x, e.y - p.y) < 24));
    if (!g.stop) out.push([g.id, [g.id, g.kind, g.x, g.y, myId], p.x, p.y, g.vx, g.vy]);
  }
  return out;
}
const sameTeam = id => { const a = players.get(id), b = players.get(myId); return mode === 'team' && a && b && a.team === b.team; };
// A reported hit belongs to a shot that just vanished from the server's list. If none did, the shot landed before the
// server ever showed it to us (point blank): then the one on this phone's screen that flew that way is the one that hit.
const hitSpots = [];
function gunHit(x, y) { hitSpots.push([x, y]); }
function gunHits(gone) {
  const now = performance.now();
  for (const [x, y] of hitSpots.splice(0)) {
    if (gone-- > 0) continue;
    const i = ghosts.findIndex(g => {
      const dx = x - g.x, dy = y - g.y, c = Math.cos(g.a), n = Math.sin(g.a);
      return now - g.at > rtt * 0.8 && Math.abs(dx * n - dy * c) < 45 && dx * c + dy * n > -30 && Math.hypot(dx, dy) < g.reach + 60;
    });
    if (i >= 0) ghosts.splice(i, 1);
  }
}
