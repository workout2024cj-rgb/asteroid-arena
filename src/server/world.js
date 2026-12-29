// ---------- World ----------
function resetForMatch(p) {
  p.upg = { cargo: 0, mining: 0, engines: 0, shields: 0, hull: 0, dmg: 0, sys: 0 };
  p.cash = 0; p.score = 0; p.kills = 0; p.deaths = 0; p.mined = 0; p.stolen = 0;
  p.weapon = 'pulse'; p.slots = ['pulse', null]; p.active = 0; p.owned = new Set(['pulse']);
  p.streak = 0; p.catchup = 1; p.decoys = 0; p.dryDeaths = 0; p.underdog = 0; p.revengeOn = 0;
  p.charge = 0; p.lockId = 0; p.droneCd = []; fullDrones(p);
  p.cargo = { units: 0, value: 0, ti: 0 };
  p.maxShield = 0; p.maxHull = 0;
  applyStats(p, true);
  p.x = 0; p.y = 0; p.vx = 0; p.vy = 0; p.angle = 0; p.aim = 0;
  p.boostT = 0; p.boostCd = 0; p.en = 1; p.bl = 0; p.bd = 0; p.oc = 0; p.rg = 1; p.hv = 0; p.bub = 0; p.charge = 0; p.dis = 0;
  p.alive = true; p.respawnAt = 0; p.prot = SPAWN_PROT_S; p.killerId = 0;
  p.shieldDelay = 0; p.fireCd = 0; p.emAt = 0; p.gunStep = 0; p.ins = 0; p.wh = 0; p.wt = 0; p.heist = null; p.beamLen = 0; p.mineTarget = 0;
  p.dock = false; p.warpCd = 0; p.grief = new Map(); p.griefProt = false;
  p.lastHitBy = 0; p.lastHitAt = -99; p.queue = [];
  p.ai = { think: Math.random() * 0.5, goal: 'mine', tgt: null, react: 0, aimX: 0, aimY: 0, strafe: 1, strafeT: 0,
    stuckT: 0, jitterT: 0, jx: 0, jy: 0, shopT: 0, wish: null };
}
function applyStats(p, full) {
  const u = p.upg;
  p.cap = Math.round(60 * (1 + 0.2 * u.cargo));
  p.mineRate = 2.5 * (1 + 0.15 * u.mining);
  p.mineRange = 180 * (1 + 0.1 * u.mining);
  p.spd = 340 * (1 + 0.08 * u.engines);
  p.acc = 700 * (1 + 0.12 * u.engines);
  const ms = 40 * (1 + 0.15 * u.shields), mh = 75 * (1 + 0.12 * u.hull);
  if (full) { p.shield = ms; p.hull = mh; }
  else { p.shield += ms - p.maxShield; p.hull += mh - p.maxHull; }
  p.maxShield = ms; p.maxHull = mh;
  p.shRegen = 14 * (1 + 0.1 * u.shields);
  p.dmgMul = 1 + 0.12 * u.dmg;
  p.cdMul = Math.pow(0.9, u.sys);
  p.pspdMul = 1 + 0.1 * u.sys;
}

function farFromBases(l, x, y, min) {
  for (const b of l.bases.values()) if (Math.hypot(b.x - x, b.y - y) < min) return false;
  return true;
}
function makeWorld(l) {
  const w = { asteroids: new Map(), walls: [], nebulae: [], gates: [] };
  l.world = w;
  const ga = Math.random() * Math.PI * 2;
  w.gates = [{ x: Math.cos(ga) * 650, y: Math.sin(ga) * 650 }, { x: -Math.cos(ga) * 650, y: -Math.sin(ga) * 650 }];
  // Broken debris ring around the core: 6 walls with gaps = chokepoints
  const ro = Math.random() * Math.PI;
  for (let i = 0; i < 6; i++) {
    const a = ro + i * Math.PI / 3, cx = Math.cos(a) * 480, cy = Math.sin(a) * 480, o = a + Math.PI / 2;
    w.walls.push({ x1: cx - Math.cos(o) * 100, y1: cy - Math.sin(o) * 100, x2: cx + Math.cos(o) * 100, y2: cy + Math.sin(o) * 100, r: 12 });
  }
  for (let i = 0, tries = 0; i < 4 && tries < 200; tries++) {
    const a = Math.random() * Math.PI * 2, r = rand(800, 1450);
    const cx = Math.cos(a) * r, cy = Math.sin(a) * r;
    if (w.walls.some(o => Math.hypot((o.x1 + o.x2) / 2 - cx, (o.y1 + o.y2) / 2 - cy) < 450)) continue;
    if (w.gates.some(g => Math.hypot(g.x - cx, g.y - cy) < 300)) continue;
    const o = Math.random() * Math.PI, len = rand(200, 300);
    w.walls.push({ x1: cx - Math.cos(o) * len / 2, y1: cy - Math.sin(o) * len / 2, x2: cx + Math.cos(o) * len / 2, y2: cy + Math.sin(o) * len / 2, r: 12 });
    i++;
  }
  for (let i = 0; i < 3; i++) {
    const a = (i / 3) * Math.PI * 2 + rand(-0.4, 0.4), r = rand(600, 1300);
    w.nebulae.push({ x: Math.cos(a) * r, y: Math.sin(a) * r, r: rand(220, 300) });
  }
}
function placeAsteroid(l, a, cx, cy, spread) {
  const w = l.world;
  for (let i = 0; i < 25; i++) {
    let x, y;
    if (cx !== undefined) {
      const ang = Math.random() * Math.PI * 2, d = Math.random() * spread;
      x = cx + Math.cos(ang) * d; y = cy + Math.sin(ang) * d;
    } else {
      const z = ORE[a.type].zone, ang = Math.random() * Math.PI * 2, d = rand(z[0], z[1]);
      x = Math.cos(ang) * d; y = Math.sin(ang) * d;
    }
    if (Math.hypot(x, y) > MAP_R - a.r) continue;
    if (!farFromBases(l, x, y, 260 + a.r)) continue;
    if (w.walls.some(wl => segDist(x, y, wl) < wl.r + a.r + 30)) continue;
    if (w.gates.some(g => Math.hypot(g.x - x, g.y - y) < 110 + a.r)) continue;
    let ok = true;
    for (const o of w.asteroids.values()) {
      if (o === a || o.dead) continue;
      if (Math.hypot(o.x - x, o.y - y) < o.r + a.r + 15) { ok = false; break; }
    }
    if (!ok && i < 24) continue;
    a.x = x; a.y = y;
    return;
  }
}
function spawnAsteroid(l, type, opts = {}) {
  const o = ORE[type];
  const max = opts.amount || Math.round(rand(o.min, o.max));
  const a = {
    id: l.nextId++, type, ti: ORE_TYPES.indexOf(type), x: 0, y: 0, amount: max, max,
    r: opts.r || Math.round(16 + Math.sqrt(max) * 4.5), value: (opts.value || o.value) * (l.twist === 'rich' ? TWIST.richValue : 1), mineMul: opts.mineMul || 1,
    event: opts.event || 0, dead: false, respawnAt: 0, hp: ROCK.hp, fuse: 0, by: 0,
  };
  l.world.asteroids.set(a.id, a);
  placeAsteroid(l, a, opts.x, opts.y, opts.spread || 0);
  l.astChanged.add(a.id);
  return a;
}
function respawnAsteroid(l, a) {
  const o = ORE[a.type];
  a.max = Math.round(rand(o.min, o.max)); a.amount = a.max;
  a.r = Math.round(16 + Math.sqrt(a.max) * 4.5);
  a.dead = false; a.hp = ROCK.hp; a.fuse = 0; a.by = 0;
  placeAsteroid(l, a);
  l.astChanged.add(a.id);
}
function depleteAsteroid(l, a) {
  a.dead = true; a.amount = 0;
  l.fx.push(['x', Math.round(a.x), Math.round(a.y), 1, a.ti]);
  for (const p of l.players.values()) if (p.mineTarget === a.id) p.mineTarget = 0;
  if (a.event) l.world.asteroids.delete(a.id);
  else a.respawnAt = l.t + (a.type === 'volatile' ? ROCK.back : rand(60, 120));
  l.astChanged.add(a.id);
}
// Volatile rocks: shoot one and it blows up, hurting every ship nearby and setting off its neighbours.
const ROCK = { hp: 40, radius: 170, dmg: 70, chain: 0.3, back: 40 };
function hitRock(l, a, dmg, att) {
  if (!a || a.dead || a.type !== 'volatile') return;
  if (att) a.by = att.id;
  if ((a.hp -= dmg) <= 0) explodeRock(l, a);
}
function explodeRock(l, a) {
  const x = a.x, y = a.y, att = l.players.get(a.by) || null;
  a.dead = true; a.amount = 0; a.fuse = 0; a.respawnAt = l.t + ROCK.back;
  for (const p of l.players.values()) if (p.mineTarget === a.id) p.mineTarget = 0;
  l.astChanged.add(a.id);
  l.fx.push(['vx', Math.round(x), Math.round(y), ROCK.radius]);
  for (const o of l.world.asteroids.values()) { // neighbours light a short fuse, so a chain can be seen (and fled)
    if (o.type !== 'volatile' || o.dead || o.fuse || Math.hypot(o.x - x, o.y - y) > ROCK.radius + o.r) continue;
    o.fuse = l.t + ROCK.chain; o.by = a.by;
    l.fx.push(['vf', Math.round(o.x), Math.round(o.y), ROCK.chain]);
  }
  if (typeof detonateMinesAt === 'function') detonateMinesAt(l, x, y, ROCK.radius);
  for (const v of combatants(l)) {
    const d = Math.hypot(v.x - x, v.y - y);
    // everyone gets hurt; only hurting an enemy counts for whoever set it off
    if (d < ROCK.radius + SHIP_R) damage(l, v, ROCK.dmg * (1 - 0.5 * Math.min(1, d / ROCK.radius)), att && att.id !== v.id && att.team !== v.team ? att : null, { w: 'rock' });
  }
  dropLoot(l, x, y, 12, 12 * ORE.gold.value, ORE_TYPES.indexOf('gold'), null, 'npc', 3, { speed: [70, 180] });
}
function updateRocks(l) {
  for (const a of l.world.asteroids.values()) if (a.fuse && !a.dead && l.t >= a.fuse) explodeRock(l, a);
}
function astArr(a) { return [a.id, a.ti, Math.round(a.x), Math.round(a.y), a.r, a.dead ? 0 : r1(a.amount), a.max]; }

function makeBase(l, team, color, name, x, y, r) {
  const b = { key: team, team, color, name, x, y, r, turretCd: 0, alarm: 0, intr: new Map() };
  l.bases.set(team, b);
  return b;
}
const baseRing = l => l.mode === 'gun' ? 1000 : BASE_RING; // Gun Game spawns closer in: straight to the fight
function ffaBaseSpot(l, preferAngle) {
  const ring = baseRing(l);
  for (let i = 0; i < 60; i++) {
    const a = i === 0 && preferAngle !== undefined ? preferAngle : Math.random() * Math.PI * 2;
    const x = Math.cos(a) * ring, y = Math.sin(a) * ring;
    if (farFromBases(l, x, y, 500)) return { x, y };
  }
  const a = Math.random() * Math.PI * 2;
  return { x: Math.cos(a) * ring, y: Math.sin(a) * ring };
}
function makeBases(l) {
  l.bases = new Map();
  if (l.mode === 'team') {
    makeBase(l, 't0', TEAM_COLORS[0], TEAM_NAMES[0], -BASE_RING + 20, 0, 130);
    makeBase(l, 't1', TEAM_COLORS[1], TEAM_NAMES[1], BASE_RING - 20, 0, 130);
  } else {
    for (const p of l.players.values()) {
      const s = ffaBaseSpot(l, p.slot * Math.PI / 4);
      makeBase(l, p.team, p.color, p.name, s.x, s.y, 95);
    }
  }
}
function relocateBase(l, p) {
  const b = l.bases.get(p.team), ring = baseRing(l);
  if (!b) return;
  for (let i = 0; i < 60; i++) {
    const a = Math.random() * Math.PI * 2;
    const x = Math.cos(a) * ring, y = Math.sin(a) * ring;
    if (Math.hypot(x - b.x, y - b.y) < 1200) continue;
    let ok = true;
    for (const o of l.bases.values()) if (o !== b && Math.hypot(o.x - x, o.y - y) < 450) ok = false;
    if (!ok) continue;
    b.x = x; b.y = y; b.intr.clear();
    return;
  }
}
function spawnAtBase(l, p) {
  const b = l.bases.get(p.team);
  const a = Math.random() * Math.PI * 2;
  p.x = (b ? b.x : 0) + Math.cos(a) * 40; p.y = (b ? b.y : 0) + Math.sin(a) * 40;
  p.vx = 0; p.vy = 0;
  p.angle = Math.atan2(-p.y, -p.x); p.aim = p.angle;
  p.wt = 0; p.en = 1; p.bl = 0; p.bd = 0; p.oc = 0; p.bub = 0; // fresh boost bar; bubble and overcharge are lost on death
}
function joinMidMatch(l, p) {
  recolor(l);
  resetForMatch(p);
  if (l.state === 'playing') p.cash = l.startCash || 0;
  if (l.mode !== 'team') {
    const s = ffaBaseSpot(l);
    makeBase(l, p.team, p.color, p.name, s.x, s.y, 95);
  }
  spawnAtBase(l, p);
  if (l.mode === 'gun' && typeof gunSetup === 'function') gunSetup(l, p);
}

function startMatch(l) {
  l.state = 'playing';
  l.t = 0; l.tick = 0; l.nextId = 1;
  l.proj = []; l.loot = []; l.events = []; l.fx = []; l.astChanged = new Set(); l.astMined = new Set();
  l.lastEvent = null; l.goldenStarted = false; l.finalGiant = false; l.freighter = null;
  l.decoys = []; l.pickups = []; l.fdId = 0; l.fdVal = 0; l.fdStarted = false; l.phase = 0; l.rocks = [];
  l.results = null; l.re = new Set(); l.gunWinner = 0; l.soon = 0; l.aloneAt = 0; l.hadHumans = humans(l).length > 0;
  // length, final phase (last 3 minutes, or the last fifth of a short match), head start for short matches, twist
  l.dur = l.dur || MATCH_SECONDS;
  l.fin = Math.min(FINAL_SECONDS, l.dur * 0.2);
  const eco = typeof matchEconomy === 'function' ? matchEconomy(l.dur) : { start: 0, mult: 1 };
  l.startCash = eco.start; l.cashMul = eco.mult;
  l.twist = l.twistPick === 'random' ? pick(TWISTS) : l.twistPick || 'none';
  l.nextEventAt = 60 * l.dur / 900;
  l.schedule = [['supply', 0.25], ['boss', 0.55], ['supply', 0.7]].filter(([t]) => EVENT_TYPES.includes(t) && !(l.mode === 'gun' && t === 'boss'))
    .map(([type, at]) => ({ type, at: l.dur * at - 10, done: false }));
  l.bubbleAt = 0;
  recolor(l);
  for (const p of l.players.values()) { resetForMatch(p); p.cash = l.startCash; p.parked = false; }
  makeBases(l);
  makeWorld(l);
  for (const t of ORE_TYPES) for (let i = 0; i < ORE[t].count; i++) spawnAsteroid(l, t);
  for (const p of l.players.values()) { spawnAtBase(l, p); if (l.mode === 'gun' && typeof gunSetup === 'function') gunSetup(l, p); }
  if (l.party && typeof statsStart === 'function') statsStart(l);
  broadcastLobby(l);
  for (const p of everyone(l)) sendWorld(l, p);
}
// what a phone needs to show its own shots at once: [projectile kind or -1, seconds between shots, speed, range, shots at once, spread] per weapon
const GUN_KINDS = { pulse: 'p', scatter: 's', missiles: 'm', ion: 'i', gravity: 'g', ricochet: 'r' };
const gunSheet = { r: SUPPLY.fireRate, w: WEAPON_IDS.map(k => { const w = WEAPONS[k]; return [PROJ_KINDS.indexOf(GUN_KINDS[k]), w.cd || 0, w.speed || 0, w.range || 0, w.pellets || w.count || 1, w.spread || (k === 'missiles' ? 0.25 : 0)]; }) };
function sendWorld(l, p) {
  if (!p.ws) return;
  p.sent = null; // next snapshot is a full one
  if (p.tv) { p.fx = []; p.ad = []; p.g = ''; }
  const w = l.world;
  send(p.ws, {
    t: 'world', mode: l.mode, mapR: MAP_R, dur: l.dur, fin: l.fin, tw: l.twist,
    ast: [...w.asteroids.values()].map(astArr),
    walls: w.walls.map(o => [Math.round(o.x1), Math.round(o.y1), Math.round(o.x2), Math.round(o.y2), o.r]),
    neb: w.nebulae.map(n => [Math.round(n.x), Math.round(n.y), Math.round(n.r)]),
    gates: w.gates.map(g => [Math.round(g.x), Math.round(g.y)]),
    gun: p.tv ? undefined : gunSheet,
  });
}

