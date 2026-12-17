// Asteroid Arena - game server (full game)
// Serves index.html and runs every match. Phones send only their inputs;
// the server decides everything that happens.
'use strict';
const http = require('http');
const fs = require('fs');
const path = require('path');
const { WebSocketServer } = require('ws');

// ===================== TUNING (safe to edit) =====================
const PORT = process.env.PORT || 3000;
const MATCH_SECONDS = Number(process.env.MATCH_SECONDS) || 15 * 60;
const TICK_HZ = 20;
const DT = 1 / TICK_HZ;
const MAP_R = 2000;          // map radius
const BASE_RING = 1750;     // bases sit on this ring
const MAX_SHIPS = 8;        // players + bots
const RESPAWN_S = 5;
const SPAWN_PROT_S = 3;
const LOOT_CLAIM_S = 5;     // killer's private pickup window
const LOOT_LIFE_S = 45;
const SHIELD_DELAY_S = 4;
const KILL_BOUNTY = 75;     // cash for every kill (cash only, not points)
const VIEW_R = 1400;        // bullets/loot are only sent to phones within this range
const SIM_SPEED = Number(process.env.SIM_SPEED) || 1; // testing only: runs the game faster

const ORE_TYPES = ['iron', 'copper', 'ice', 'gold', 'plasma', 'void'];
const ORE = {
  iron:   { value: 2,  mine: 1.2, min: 40, max: 70, count: 30, zone: [1250, 1950] },
  copper: { value: 4,  mine: 1.0, min: 35, max: 60, count: 22, zone: [950, 1450] },
  ice:    { value: 6,  mine: 1.0, min: 30, max: 50, count: 18, zone: [900, 1450] },
  gold:   { value: 10, mine: 0.8, min: 25, max: 40, count: 14, zone: [400, 950] },
  plasma: { value: 18, mine: 0.8, min: 20, max: 35, count: 10, zone: [400, 950], burn: 3 },
  void:   { value: 40, mine: 0.5, min: 12, max: 20, count: 4,  zone: [80, 380] },
};
const UPGRADES = ['cargo', 'mining', 'engines', 'shields', 'hull', 'dmg', 'sys'];
const UPGRADE_COST = [150, 300, 550, 900, 1400];
const WEAPON_IDS = ['pulse', 'laser', 'scatter', 'missiles', 'ion', 'bolt', 'sniper', 'drones'];
const WEAPONS = {
  pulse:    { price: 0,   cd: 0.2,  dmg: 13,  speed: 1150, range: 780 },
  laser:    { price: 400, dps: 65, range: 320 },
  scatter:  { price: 450, cd: 0.65, dmg: 9,   speed: 850,  range: 400, pellets: 6, spread: 0.32 },
  missiles: { price: 600, cd: 1.4,  dmg: 18,  speed: 600,  range: 1300, count: 3, turn: 3.6 },
  ion:      { price: 800, cd: 2.0,  dmg: 22,  speed: 1200, range: 900, disable: 2 },
  bolt:     { price: 350, cd: 0.1,  dmg: 7,   speed: 1600, range: 820 },             // Rapid Laser
  sniper:   { price: 750, charge: 0.8, cd: 1.4, dmg: 80, range: 1200 },             // Sniper Beam
  drones:   { price: 700, cd: 0.5,  dmg: 7,   speed: 1200, range: 480, focusRange: 650, orbit: 46 },
};
const MISSILE_LOCK_RANGE = 1000;
const TURRET = { dmg: 30, speed: 520, cdSolo: 1.2, cdTeam: 0.6, warnS: 3 };
const EVENT_TYPES = ['ore2x', 'shower', 'giant', 'rush', 'freighter', 'blackhole', 'golden'];
const LOCATION_EVENTS = new Set(['ore2x', 'shower', 'giant', 'freighter', 'blackhole']);
const FFA_COLORS = ['#4fc3ff', '#ff6b6b', '#ffd166', '#06d6a0', '#c77dff', '#ff9f1c', '#f15bb5', '#9ef01a'];
const TEAM_COLORS = ['#4fc3ff', '#ff6b6b'];
const TEAM_NAMES = ['Blue Team', 'Red Team'];
const BOT_NAMES = ['Nova', 'Rook', 'Vega', 'Orion', 'Juno', 'Kestrel', 'Rigel', 'Talon', 'Lyra', 'Cobalt', 'Halley', 'Ember'];
const PROJ_KINDS = ['p', 's', 'm', 'i', 't', 'b', 'd'];

// ===== Shared physics: keep IDENTICAL to the copy in index.html =====
const BOOST_T = 0.5, BOOST_CD = 4, SHIP_R = 14;
function step(s, inp, dt, walls) {
  let mx = inp.mx, my = inp.my;
  const m = Math.hypot(mx, my);
  if (m > 1) { mx /= m; my /= m; }
  const dis = s.dis > 0;
  if (dis) { mx = 0; my = 0; }
  if (inp.b && s.boostCd <= 0 && !dis) { s.boostT = BOOST_T; s.boostCd = BOOST_CD; }
  const boosting = s.boostT > 0;
  if (boosting && m < 0.15) { mx = Math.cos(s.angle); my = Math.sin(s.angle); }
  const acc = s.acc * (boosting ? 2.5 : 1), maxSp = s.spd * (boosting ? 1.7 : 1);
  s.vx += mx * acc * dt; s.vy += my * acc * dt;
  const damp = Math.pow(0.4, dt);
  s.vx *= damp; s.vy *= damp;
  const sp = Math.hypot(s.vx, s.vy);
  if (sp > maxSp) { const k = Math.max(maxSp / sp, 1 - 3 * dt); s.vx *= k; s.vy *= k; }
  s.x += s.vx * dt; s.y += s.vy * dt;
  for (const w of walls) {
    const dx = w.x2 - w.x1, dy = w.y2 - w.y1, L2 = dx * dx + dy * dy;
    let t = ((s.x - w.x1) * dx + (s.y - w.y1) * dy) / L2;
    t = t < 0 ? 0 : t > 1 ? 1 : t;
    const cx = w.x1 + dx * t, cy = w.y1 + dy * t;
    let ox = s.x - cx, oy = s.y - cy;
    const min = w.r + SHIP_R;
    if (ox * ox + oy * oy < min * min) {
      if (Math.abs(ox) + Math.abs(oy) < 0.001) { ox = -dy; oy = dx; }
      const L = Math.hypot(ox, oy), nx = ox / L, ny = oy / L;
      s.x = cx + nx * min; s.y = cy + ny * min;
      const vn = s.vx * nx + s.vy * ny;
      if (vn < 0) { s.vx -= vn * nx * 1.3; s.vy -= vn * ny * 1.3; }
    }
  }
  const d = Math.hypot(s.x, s.y);
  if (d > MAP_R) {
    const nx = s.x / d, ny = s.y / d;
    s.x = nx * MAP_R; s.y = ny * MAP_R;
    const out = s.vx * nx + s.vy * ny;
    if (out > 0) { s.vx -= out * nx; s.vy -= out * ny; }
  }
  s.boostT = Math.max(0, s.boostT - dt);
  s.boostCd = Math.max(0, s.boostCd - dt);
  s.dis = Math.max(0, s.dis - dt);
  if (m > 0.15) s.angle = Math.atan2(inp.my, inp.mx);
  const am = Math.hypot(inp.ax, inp.ay);
  s.aim = am > 0.25 ? Math.atan2(inp.ay, inp.ax) : s.angle;
}
// ====================================================================

// ---------- small helpers ----------
const rand = (a, b) => a + Math.random() * (b - a);
const pick = arr => arr[Math.floor(Math.random() * arr.length)];
const dist = (a, b) => Math.hypot(a.x - b.x, a.y - b.y);
const r1 = v => Math.round(v * 10) / 10;
const r2 = v => Math.round(v * 100) / 100;
function angDiff(a, b) { let d = b - a; while (d > Math.PI) d -= 2 * Math.PI; while (d < -Math.PI) d += 2 * Math.PI; return d; }
function rayCircle(ox, oy, dx, dy, len, cx, cy, r) {
  const fx = ox - cx, fy = oy - cy;
  const c = fx * fx + fy * fy - r * r;
  if (c <= 0) return 0;
  const b = fx * dx + fy * dy;
  if (b > 0) return Infinity;
  const disc = b * b - c;
  if (disc < 0) return Infinity;
  const t = -b - Math.sqrt(disc);
  return t <= len ? t : Infinity;
}
function segDist(px, py, w) {
  const dx = w.x2 - w.x1, dy = w.y2 - w.y1, L2 = dx * dx + dy * dy;
  let t = ((px - w.x1) * dx + (py - w.y1) * dy) / L2;
  t = t < 0 ? 0 : t > 1 ? 1 : t;
  return Math.hypot(px - (w.x1 + dx * t), py - (w.y1 + dy * t));
}
function rayWall(ox, oy, dx, dy, len, w, pad) {
  for (let t = 0; t <= len + 0.01; t += 8) {
    if (segDist(ox + dx * t, oy + dy * t, w) < w.r + pad) return t;
  }
  return Infinity;
}
function astRadius(a) { return a.r * (0.55 + 0.45 * Math.sqrt(Math.max(0, a.amount) / a.max)); }

// ---------- HTTP + WebSocket ----------
const INDEX = fs.readFileSync(path.join(__dirname, 'index.html'));
const server = http.createServer((req, res) => {
  let pathname = '/';
  try { pathname = new URL(req.url, 'http://localhost').pathname; } catch (e) { /* default */ }
  if (pathname === '/' || pathname === '/index.html') {
    res.writeHead(200, { 'Content-Type': 'text/html; charset=utf-8', 'Cache-Control': 'no-cache' });
    res.end(INDEX);
  } else if (pathname === '/healthz') {
    res.writeHead(200, { 'Content-Type': 'text/plain' }); res.end('ok');
  } else {
    res.writeHead(404, { 'Content-Type': 'text/plain' }); res.end('Not found');
  }
});
const wss = new WebSocketServer({ server, maxPayload: 1024 });
const lobbies = new Map();
let nextPlayerId = 1;

function send(ws, obj) {
  if (ws && ws.readyState === 1) ws.send(typeof obj === 'string' ? obj : JSON.stringify(obj));
}
function cleanName(n) {
  n = String(n || '').replace(/[^\p{L}\p{N} _\-.]/gu, '').trim().slice(0, 12);
  return n || 'Pilot';
}
function clampIn(v) { v = Number(v); return Number.isFinite(v) ? Math.max(-1, Math.min(1, v)) : 0; }
function newCode() {
  for (let i = 0; i < 50; i++) {
    const c = String(100000 + Math.floor(Math.random() * 900000));
    if (!lobbies.has(c)) return c;
  }
  return null;
}
const humans = l => [...l.players.values()].filter(p => !p.bot);

// ---------- Lobby ----------
function teamKey(l, p) { return l.mode === 'team' ? 't' + p.teamIdx : 'p' + p.id; }
function recolor(l) {
  for (const p of l.players.values()) {
    p.color = l.mode === 'team' ? TEAM_COLORS[p.teamIdx] : FFA_COLORS[p.slot];
    p.team = teamKey(l, p);
  }
}
function smallerTeam(l, exclude) {
  const c = [0, 0];
  for (const p of l.players.values()) if (p !== exclude) c[p.teamIdx]++;
  return c[0] <= c[1] ? 0 : 1;
}
function lobbyMsg(l) {
  return JSON.stringify({
    t: 'lobby', code: l.code, hostId: l.hostId, state: l.state, mode: l.mode,
    players: [...l.players.values()].map(p => ({
      id: p.id, name: p.name, color: p.color, slot: p.slot, ti: p.teamIdx, bot: p.bot ? 1 : 0, diff: p.diff,
    })),
    results: l.state === 'ended' ? l.results : null,
  });
}
function broadcastLobby(l) {
  const msg = lobbyMsg(l);
  for (const p of l.players.values()) send(p.ws, msg);
}
function freeSlot(l) {
  const used = new Set([...l.players.values()].map(p => p.slot));
  let s = 0; while (used.has(s)) s++;
  return s;
}
function makePlayer(l, name, ws, bot, diff) {
  const names = new Set([...l.players.values()].map(p => p.name));
  if (names.has(name)) {
    const base = name.slice(0, 10); let i = 2;
    while (names.has(base + i)) i++;
    name = base + i;
  }
  const p = {
    id: nextPlayerId++, name, ws, bot: !!bot, diff: diff || 0, slot: freeSlot(l), teamIdx: 0,
    queue: [], lastSeq: 0, lastInput: { mx: 0, my: 0, ax: 0, ay: 0, b: 0 }, lastInputAt: 0,
  };
  p.teamIdx = smallerTeam(l, p);
  l.players.set(p.id, p);
  recolor(l);
  resetForMatch(p);
  return p;
}
function addHuman(ws, l, rawName) {
  const p = makePlayer(l, cleanName(rawName), ws, false, 0);
  l.emptySince = null;
  if (l.hostId === null) l.hostId = p.id;
  ws.player = p; ws.lobby = l;
  send(ws, { t: 'welcome', id: p.id, code: l.code });
  if (l.state === 'playing') joinMidMatch(l, p);
  broadcastLobby(l);
  if (l.state === 'playing') sendWorld(l, p);
}
function addBot(l, diff) {
  const used = new Set([...l.players.values()].map(p => p.name));
  const name = BOT_NAMES.find(n => !used.has(n)) || 'Bot';
  const p = makePlayer(l, name, null, true, diff);
  if (l.state === 'playing') joinMidMatch(l, p);
  return p;
}
function removePlayer(l, p) {
  l.players.delete(p.id);
  if (l.state === 'playing') {
    if (l.mode !== 'team') l.bases.delete(p.team);
    for (const q of l.players.values()) if (q.killerId === p.id) q.killerId = 0;
  }
  if (l.hostId === p.id) {
    const h = humans(l)[0];
    l.hostId = h ? h.id : null;
  }
  if (humans(l).length === 0) {
    l.players.clear();
    l.state = 'lobby';
    l.emptySince = Date.now();
  } else {
    broadcastLobby(l);
  }
}
function leave(ws) {
  const l = ws.lobby, p = ws.player;
  ws.lobby = null; ws.player = null;
  if (l && p) removePlayer(l, p);
}

// ---------- World ----------
function resetForMatch(p) {
  p.upg = { cargo: 0, mining: 0, engines: 0, shields: 0, hull: 0, dmg: 0, sys: 0 };
  p.cash = 0; p.score = 0; p.kills = 0; p.deaths = 0; p.mined = 0; p.stolen = 0;
  p.weapon = 'pulse'; p.slots = ['pulse', null]; p.active = 0;
  p.charge = 0; p.lockId = 0; p.droneCd = [];
  p.cargo = { units: 0, value: 0, ti: 0 };
  p.maxShield = 0; p.maxHull = 0;
  applyStats(p, true);
  p.x = 0; p.y = 0; p.vx = 0; p.vy = 0; p.angle = 0; p.aim = 0;
  p.boostT = 0; p.boostCd = 0; p.dis = 0;
  p.alive = true; p.respawnAt = 0; p.prot = SPAWN_PROT_S; p.killerId = 0;
  p.shieldDelay = 0; p.fireCd = 0; p.beamLen = 0; p.mineTarget = 0;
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
  for (let i = 0, tries = 0; i < 6 && tries < 200; tries++) {
    const a = Math.random() * Math.PI * 2, r = rand(550, 1400);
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
    r: opts.r || Math.round(16 + Math.sqrt(max) * 4.5), value: opts.value || o.value, mineMul: opts.mineMul || 1,
    event: opts.event || 0, dead: false, respawnAt: 0,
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
  a.dead = false;
  placeAsteroid(l, a);
  l.astChanged.add(a.id);
}
function depleteAsteroid(l, a) {
  a.dead = true; a.amount = 0;
  l.fx.push(['x', Math.round(a.x), Math.round(a.y), 1, a.ti]);
  for (const p of l.players.values()) if (p.mineTarget === a.id) p.mineTarget = 0;
  if (a.event) l.world.asteroids.delete(a.id);
  else a.respawnAt = l.t + rand(60, 120);
  l.astChanged.add(a.id);
}
function astArr(a) { return [a.id, a.ti, Math.round(a.x), Math.round(a.y), a.r, a.dead ? 0 : r1(a.amount), a.max]; }

function makeBase(l, team, color, name, x, y, r) {
  const b = { key: team, team, color, name, x, y, r, turretCd: 0, alarm: 0, intr: new Map() };
  l.bases.set(team, b);
  return b;
}
function ffaBaseSpot(l, preferAngle) {
  for (let i = 0; i < 60; i++) {
    const a = i === 0 && preferAngle !== undefined ? preferAngle : Math.random() * Math.PI * 2;
    const x = Math.cos(a) * BASE_RING, y = Math.sin(a) * BASE_RING;
    if (farFromBases(l, x, y, 500)) return { x, y };
  }
  const a = Math.random() * Math.PI * 2;
  return { x: Math.cos(a) * BASE_RING, y: Math.sin(a) * BASE_RING };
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
  const b = l.bases.get(p.team);
  if (!b) return;
  for (let i = 0; i < 60; i++) {
    const a = Math.random() * Math.PI * 2;
    const x = Math.cos(a) * BASE_RING, y = Math.sin(a) * BASE_RING;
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
}
function joinMidMatch(l, p) {
  recolor(l);
  resetForMatch(p);
  if (l.mode !== 'team') {
    const s = ffaBaseSpot(l);
    makeBase(l, p.team, p.color, p.name, s.x, s.y, 95);
  }
  spawnAtBase(l, p);
}

function startMatch(l) {
  l.state = 'playing';
  l.t = 0; l.tick = 0; l.nextId = 1;
  l.proj = []; l.loot = []; l.events = []; l.fx = []; l.astChanged = new Set();
  l.nextEventAt = 60; l.lastEvent = null; l.goldenStarted = false; l.freighter = null;
  l.results = null;
  recolor(l);
  for (const p of l.players.values()) resetForMatch(p);
  makeBases(l);
  makeWorld(l);
  for (const t of ORE_TYPES) for (let i = 0; i < ORE[t].count; i++) spawnAsteroid(l, t);
  for (const p of l.players.values()) spawnAtBase(l, p);
  broadcastLobby(l);
  for (const p of l.players.values()) sendWorld(l, p);
}
function sendWorld(l, p) {
  if (!p.ws) return;
  const w = l.world;
  send(p.ws, {
    t: 'world', mode: l.mode, mapR: MAP_R, dur: MATCH_SECONDS,
    ast: [...w.asteroids.values()].map(astArr),
    walls: w.walls.map(o => [Math.round(o.x1), Math.round(o.y1), Math.round(o.x2), Math.round(o.y2), o.r]),
    neb: w.nebulae.map(n => [Math.round(n.x), Math.round(n.y), Math.round(n.r)]),
    gates: w.gates.map(g => [Math.round(g.x), Math.round(g.y)]),
  });
}

// ---------- Combat ----------
function damage(l, v, amt, att, opts = {}) {
  if (!v.alive || v.prot > 0) return;
  if (opts.ion) { v.shield = 0; v.dis = Math.max(v.dis, opts.ion); }
  let rest = amt;
  if (!opts.hullOnly && v.shield > 0) { const s = Math.min(v.shield, rest); v.shield -= s; rest -= s; }
  if (rest > 0) v.hull -= rest;
  if (!opts.hullOnly) {
    v.shieldDelay = SHIELD_DELAY_S;
    if (v.shield <= 0 && v.mineTarget) v.mineTarget = 0;
  }
  if (att && att.id !== v.id) { v.lastHitBy = att.id; v.lastHitAt = l.t; }
  if (v.hull <= 0) killPlayer(l, v, att);
}
function dropLoot(l, x, y, units, value, ti, claimTeam, fromTeam, pieces) {
  if (units < 0.5) return;
  const n = pieces || Math.max(1, Math.min(6, Math.ceil(units / 12)));
  for (let i = 0; i < n; i++) {
    const a = Math.random() * Math.PI * 2, s = rand(40, 100);
    l.loot.push({
      id: l.nextId++, x: x + Math.cos(a) * 10, y: y + Math.sin(a) * 10, vx: Math.cos(a) * s, vy: Math.sin(a) * s,
      units: units / n, value: value / n, ti, claimTeam, claimUntil: claimTeam ? l.t + LOOT_CLAIM_S : 0,
      expire: l.t + LOOT_LIFE_S, from: fromTeam,
    });
  }
}
function killPlayer(l, v, k) {
  if (!v.alive) return;
  if ((!k || k === v) && v.lastHitBy && l.t - v.lastHitAt < 4) k = l.players.get(v.lastHitBy) || null;
  if (k === v) k = null;
  v.alive = false; v.hull = 0; v.shield = 0;
  v.respawnAt = l.t + RESPAWN_S; v.deaths++;
  v.mineTarget = 0; v.beamLen = 0; v.dock = false;
  v.killerId = k ? k.id : 0;
  dropLoot(l, v.x, v.y, v.cargo.units, v.cargo.value, v.cargo.ti, k ? k.team : null, v.team);
  v.cargo = { units: 0, value: 0, ti: 0 };
  l.fx.push(['x', Math.round(v.x), Math.round(v.y), 3, -1]);
  l.fx.push(['k', k ? k.id : 0, v.id]);
  if (k) {
    k.kills++;
    k.cash += KILL_BOUNTY;
    l.fx.push(['d', Math.round(v.x), Math.round(v.y), 0, k.id, KILL_BOUNTY]);
    const log = (v.grief.get(k.id) || []).filter(t => l.t - t < 120);
    log.push(l.t);
    if (log.length >= 3) { v.griefProt = true; v.grief.set(k.id, []); } else v.grief.set(k.id, log);
  }
  if (l.mode !== 'team') relocateBase(l, v);
}
function respawn(l, p) {
  spawnAtBase(l, p);
  p.alive = true; p.hull = p.maxHull; p.shield = p.maxShield;
  p.prot = SPAWN_PROT_S * (p.griefProt ? 2 : 1); p.griefProt = false;
  p.killerId = 0; p.dis = 0; p.boostT = 0; p.queue = []; p.shieldDelay = 0; p.charge = 0; p.lockId = 0;
  p.lastHitBy = 0;
}
function enemyOf(team, p) { return p.alive && p.team !== team; }
function addProj(l, o) { o.id = l.nextId++; l.proj.push(o); }

const droneCount = p => 2 + (p.upg.sys >= 2 ? 1 : 0) + (p.upg.sys >= 4 ? 1 : 0);
function dronePos(l, p, i, n) {
  const a = l.t * 2.2 + i * Math.PI * 2 / n;
  return { x: p.x + Math.cos(a) * WEAPONS.drones.orbit, y: p.y + Math.sin(a) * WEAPONS.drones.orbit };
}
// The enemy closest to where this ship is aiming (used by missile lock and drone focus)
function aimTarget(l, p, maxD) {
  const dx = Math.cos(p.aim), dy = Math.sin(p.aim);
  let best = 0, bs = Infinity;
  const consider = (id, x, y) => {
    const rx = x - p.x, ry = y - p.y, fwd = rx * dx + ry * dy;
    if (fwd < 0 || fwd > maxD) return;
    const perp = Math.abs(rx * dy - ry * dx);
    if (perp > 120 + fwd * 0.35) return;
    const sc = perp + fwd * 0.08;
    if (sc < bs) { bs = sc; best = id; }
  };
  for (const q of l.players.values()) if (enemyOf(p.team, q) && q.prot <= 0) consider(q.id, q.x, q.y);
  if (l.freighter) consider(-1, l.freighter.x, l.freighter.y);
  return best;
}
function castRay(l, p, dx, dy, range) {
  let best = range, hit = null;
  for (const wl of l.world.walls) { const t = rayWall(p.x, p.y, dx, dy, best, wl, 2); if (t < best) { best = t; hit = null; } }
  for (const a of l.world.asteroids.values()) {
    if (a.dead || Math.abs(a.x - p.x) > best + a.r || Math.abs(a.y - p.y) > best + a.r) continue;
    const t = rayCircle(p.x, p.y, dx, dy, best, a.x, a.y, astRadius(a));
    if (t < best) { best = t; hit = null; }
  }
  for (const q of l.players.values()) {
    if (!enemyOf(p.team, q) || q.prot > 0) continue;
    const t = rayCircle(p.x, p.y, dx, dy, best, q.x, q.y, SHIP_R * 1.5);
    if (t < best) { best = t; hit = q; }
  }
  if (l.freighter) {
    const t = rayCircle(p.x, p.y, dx, dy, best, l.freighter.x, l.freighter.y, 42);
    if (t < best) { best = t; hit = 'f'; }
  }
  return { dist: best, hit };
}
function dronesTick(l, p, firing) {
  const w = WEAPONS.drones, n = droneCount(p);
  let target = null;
  if (firing && p.lockId) target = p.lockId === -1 ? l.freighter : l.players.get(p.lockId);
  if (target && target.alive === false) target = null;
  if (!target && (p.prot <= 0 || firing)) {
    let bd = w.range;
    for (const q of l.players.values()) {
      if (!enemyOf(p.team, q) || q.prot > 0) continue;
      const d = dist(p, q);
      if (d < bd) { bd = d; target = q; }
    }
  }
  for (let i = 0; i < n; i++) {
    if (p.droneCd[i] === undefined) p.droneCd[i] = rand(0, w.cd);
    p.droneCd[i] -= DT;
    if (!target || p.droneCd[i] > 0) continue;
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
  p.fireCd -= DT; p.beamLen = 0;
  const inp = p.lastInput, am = Math.hypot(inp.ax, inp.ay);
  if (p.weapon === 'missiles' || p.weapon === 'drones') {
    p.lockId = am > 0.25 ? aimTarget(l, p, p.weapon === 'missiles' ? MISSILE_LOCK_RANGE : WEAPONS.drones.focusRange) : 0;
  } else p.lockId = 0;
  const firing = am >= 0.7;
  if (p.weapon === 'drones') { if (firing && p.prot > 0) p.prot = 0; dronesTick(l, p, firing); return; }
  if (p.weapon === 'sniper' && !firing) p.charge = Math.max(0, p.charge - DT * 2);
  if (!firing) return;
  if (p.prot > 0) p.prot = 0;
  const w = WEAPONS[p.weapon], a = p.aim, dx = Math.cos(a), dy = Math.sin(a);
  if (p.weapon === 'laser') { laserTick(l, p, dx, dy, w); return; }
  if (p.weapon === 'sniper') {
    if (p.fireCd > 0) return;
    p.charge += DT / w.charge;
    if (p.charge < 1) return;
    p.charge = 0; p.fireCd = w.cd * p.cdMul;
    const r = castRay(l, p, dx, dy, w.range);
    if (r.hit === 'f') damageFreighter(l, w.dmg * p.dmgMul, p);
    else if (r.hit) damage(l, r.hit, w.dmg * p.dmgMul, p);
    const ex = p.x + dx * r.dist, ey = p.y + dy * r.dist;
    l.fx.push(['sn', Math.round(p.x), Math.round(p.y), Math.round(ex), Math.round(ey), p.id]);
    if (r.hit) l.fx.push(['h', Math.round(ex), Math.round(ey), 6]);
    return;
  }
  if (p.fireCd > 0) return;
  p.fireCd = w.cd * p.cdMul;
  const sx = p.x + dx * 20, sy = p.y + dy * 20, spd = w.speed * p.pspdMul, life = w.range / w.speed;
  const base = { owner: p.id, team: p.team, x: sx, y: sy, dmg: w.dmg * p.dmgMul };
  if (p.weapon === 'pulse') {
    addProj(l, { ...base, kind: 'p', vx: dx * spd + p.vx * 0.3, vy: dy * spd + p.vy * 0.3, life, r: 4 });
  } else if (p.weapon === 'bolt') {
    const ang = a + rand(-0.025, 0.025);
    addProj(l, { ...base, kind: 'b', vx: Math.cos(ang) * spd + p.vx * 0.2, vy: Math.sin(ang) * spd + p.vy * 0.2, life, r: 3 });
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
  } else if (p.weapon === 'ion') {
    addProj(l, { ...base, kind: 'i', vx: dx * spd, vy: dy * spd, life, r: 7, ion: w.disable });
  }
}
function laserTick(l, p, dx, dy, w) {
  const r = castRay(l, p, dx, dy, w.range);
  const best = r.dist, hit = r.hit;
  p.beamLen = Math.max(20, best);
  const amt = w.dps * p.dmgMul * DT;
  if (hit === 'f') damageFreighter(l, amt, p);
  else if (hit) damage(l, hit, amt, p);
  if (hit && l.tick % 3 === 0) l.fx.push(['h', Math.round(p.x + dx * best), Math.round(p.y + dy * best)]);
}
function updateProjectiles(l) {
  const keep = [];
  for (const b of l.proj) {
    if (b.kind === 'm' && b.target) {
      const tg = b.target === -1 ? l.freighter : l.players.get(b.target);
      if (tg && (b.target === -1 || tg.alive)) {
        const want = Math.atan2(tg.y - b.y, tg.x - b.x), cur = Math.atan2(b.vy, b.vx);
        const d = angDiff(cur, want), turn = Math.max(-b.turn * DT, Math.min(b.turn * DT, d));
        const sp = Math.hypot(b.vx, b.vy), na = cur + turn;
        b.vx = Math.cos(na) * sp; b.vy = Math.sin(na) * sp;
      }
    }
    const sp = Math.hypot(b.vx, b.vy), len = sp * DT, dx = b.vx / sp, dy = b.vy / sp;
    let best = len, hit = null;
    for (const wl of l.world.walls) { const t = rayWall(b.x, b.y, dx, dy, best, wl, b.r); if (t < best) { best = t; hit = 'wall'; } }
    for (const a of l.world.asteroids.values()) {
      if (a.dead || Math.abs(a.x - b.x) > a.r + len + 10 || Math.abs(a.y - b.y) > a.r + len + 10) continue;
      const t = rayCircle(b.x, b.y, dx, dy, best, a.x, a.y, astRadius(a) + b.r);
      if (t < best) { best = t; hit = 'ast'; }
    }
    for (const q of l.players.values()) {
      if (!enemyOf(b.team, q) || q.prot > 0) continue;
      if (Math.abs(q.x - b.x) > len + 40 || Math.abs(q.y - b.y) > len + 40) continue;
      const t = rayCircle(b.x, b.y, dx, dy, best, q.x, q.y, SHIP_R * 1.5 + b.r);
      if (t < best) { best = t; hit = q; }
    }
    if (l.freighter && b.team !== 'npc') {
      const t = rayCircle(b.x, b.y, dx, dy, best, l.freighter.x, l.freighter.y, 42 + b.r);
      if (t < best) { best = t; hit = 'f'; }
    }
    if (hit) {
      const hx = b.x + dx * best, hy = b.y + dy * best;
      const att = l.players.get(b.owner) || null;
      if (hit === 'f') damageFreighter(l, b.dmg, att);
      else if (typeof hit === 'object') damage(l, hit, b.dmg, att, { ion: b.ion });
      l.fx.push(['h', Math.round(hx), Math.round(hy), PROJ_KINDS.indexOf(b.kind)]);
      continue;
    }
    b.x += b.vx * DT; b.y += b.vy * DT;
    b.life -= DT;
    if (b.life > 0 && Math.hypot(b.x, b.y) < MAP_R + 100) keep.push(b);
  }
  l.proj = keep;
}

// ---------- Freighter ----------
function damageFreighter(l, amt, att) {
  const f = l.freighter;
  if (!f) return;
  f.hull -= amt;
  if (f.hull <= 0) {
    const value = 600, units = value / 20;
    dropLoot(l, f.x, f.y, units, value, 4, att ? att.team : null, 'npc', 8);
    l.fx.push(['x', Math.round(f.x), Math.round(f.y), 5, -1]);
    l.fx.push(['m', `${att ? att.name : 'Someone'} destroyed the freighter!`]);
    const e = l.events.find(ev => ev.id === f.ev);
    if (e) e.state = 'done';
    l.freighter = null;
  }
}

// ---------- Events ----------
function eventSpot(l, minR, maxR) {
  for (let i = 0; i < 40; i++) {
    const a = Math.random() * Math.PI * 2, r = rand(minR, maxR);
    const x = Math.cos(a) * r, y = Math.sin(a) * r;
    if (farFromBases(l, x, y, 800)) return { x, y };
  }
  const a = Math.random() * Math.PI * 2, r = rand(minR, maxR);
  return { x: Math.cos(a) * r, y: Math.sin(a) * r };
}
function addEvent(l, type) {
  const e = { id: l.nextId++, type, state: 'warn', x: 0, y: 0, r: 0, startsAt: l.t, endsAt: 0, ast: [] };
  const loc = LOCATION_EVENTS.has(type);
  if (loc) e.startsAt = l.t + 10;
  if (type === 'ore2x') { Object.assign(e, eventSpot(l, 400, 1300)); e.r = 350; }
  if (type === 'shower') { Object.assign(e, eventSpot(l, 400, 1300)); e.r = 280; }
  if (type === 'giant') { Object.assign(e, eventSpot(l, 300, 1100)); e.r = 120; }
  if (type === 'blackhole') { Object.assign(e, eventSpot(l, 450, 1100)); e.r = 750; }
  if (type === 'freighter') {
    const a = Math.random() * Math.PI * 2;
    e.x = Math.cos(a) * 1600; e.y = Math.sin(a) * 1600;
    const b = a + Math.PI + rand(-0.5, 0.5);
    e.ex = Math.cos(b) * 1600; e.ey = Math.sin(b) * 1600;
    e.r = 60;
  }
  l.events.push(e);
  l.lastEvent = type;
  if (!loc) activateEvent(l, e);
  return e;
}
function activateEvent(l, e) {
  e.state = 'active';
  const dur = { ore2x: 75, shower: 150, giant: 180, rush: 60, freighter: 140, blackhole: 70, golden: 9999 }[e.type];
  e.endsAt = l.t + dur;
  if (e.type === 'shower') {
    const types = ['gold', 'gold', 'gold', 'plasma', 'plasma', 'plasma', 'void'];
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
function updateEvents(l) {
  const left = MATCH_SECONDS - l.t;
  if (!l.goldenStarted && left <= 120) {
    l.goldenStarted = true;
    addEvent(l, 'golden');
  } else if (l.t >= l.nextEventAt && left > 140) {
    const busy = l.events.some(e => LOCATION_EVENTS.has(e.type) && e.state !== 'done');
    let options = EVENT_TYPES.filter(t => t !== 'golden' && t !== l.lastEvent);
    if (busy) options = options.filter(t => !LOCATION_EVENTS.has(t));
    if (options.length) addEvent(l, pick(options));
    l.nextEventAt = l.t + rand(80, 100);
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
    if (e.state === 'active' && l.t >= e.endsAt) endEvent(l, e);
  }
  l.events = l.events.filter(e => e.state !== 'done');
}

// ---------- Bots ----------
const BOT_SKILL = [
  { err: 0.44, react: 0.7, chase: 450, lead: false },
  { err: 0.21, react: 0.4, chase: 750, lead: false },
  { err: 0.09, react: 0.2, chase: 1100, lead: true },
];
function botWishlist(diff) {
  const core = ['cargo', 'mining', 'engines', 'shields', 'cargo', 'dmg', 'mining', 'hull', 'sys', 'shields', 'cargo', 'engines', 'dmg', 'mining', 'hull', 'sys'];
  const list = core.slice();
  if (diff === 2) { list.splice(2, 0, 'w:' + pick(['missiles', 'sniper', 'drones'])); list.splice(9, 0, 'w:' + pick(['bolt', 'laser', 'scatter'])); }
  if (diff === 1) list.splice(4, 0, 'w:' + pick(['scatter', 'bolt', 'drones']));
  return list;
}
function bestAsteroid(l, p, near) {
  const bh = activeEvent(l, 'blackhole');
  let best = null, bestScore = -1;
  for (const a of l.world.asteroids.values()) {
    if (a.dead || a.amount < 2) continue;
    if (p.diff === 0 && a.ti > 1) continue;
    if (bh && Math.hypot(a.x - bh.x, a.y - bh.y) < 200) continue;
    let enemyBase = false;
    for (const b of l.bases.values()) if (b.team !== p.team && Math.hypot(b.x - a.x, b.y - a.y) < b.r * 2.5) enemyBase = true;
    if (enemyBase) continue;
    const ox = near ? near.x : p.x, oy = near ? near.y : p.y;
    const d = Math.hypot(a.x - ox, a.y - oy);
    let s = a.value / (d + 400);
    const z = activeEvent(l, 'ore2x');
    if (z && Math.hypot(a.x - z.x, a.y - z.y) < z.r) s *= 2;
    if (s > bestScore) { bestScore = s; best = a; }
  }
  return best;
}
function chooseGoal(l, p) {
  const ai = p.ai, sk = BOT_SKILL[p.diff];
  const hullF = p.hull / p.maxHull, cargoF = p.cargo.units / p.cap;
  let nearest = null, nd = Infinity;
  for (const q of l.players.values()) {
    if (!enemyOf(p.team, q)) continue;
    const d = dist(p, q);
    if (d < nd) { nd = d; nearest = q; }
  }
  if (hullF < 0.3 && nd < 500) { ai.goal = 'home'; ai.flee = true; return; }
  ai.flee = false;
  const attacker = l.players.get(p.lastHitBy);
  if (attacker && attacker.alive && l.t - p.lastHitAt < 3 && dist(p, attacker) < sk.chase) { ai.goal = 'fight'; ai.tgt = attacker.id; return; }
  if (p.diff >= 1) {
    const huntR = p.diff === 2 ? 900 : 350, huntF = p.diff === 2 ? 0.45 : 0.6;
    for (const q of l.players.values()) {
      if (!enemyOf(p.team, q) || q.prot > 0) continue;
      if (dist(p, q) < huntR && q.cargo.units / q.cap > huntF) { ai.goal = 'fight'; ai.tgt = q.id; return; }
    }
    if (l.freighter && dist(p, l.freighter) < 1300) { ai.goal = 'fight'; ai.tgt = -1; return; }
  }
  if (p.cap - p.cargo.units > 5) {
    let bl = null, bd = 600;
    for (const c of l.loot) {
      if (c.claimTeam && c.claimTeam !== p.team && l.t < c.claimUntil) continue;
      const d = dist(p, c);
      if (d < bd) { bd = d; bl = c; }
    }
    if (bl) { ai.goal = 'loot'; ai.tgt = bl.id; return; }
  }
  const bonus = activeEvent(l, 'rush') || activeEvent(l, 'golden');
  if (cargoF >= 0.85 || (bonus && cargoF > 0.4)) { ai.goal = 'home'; return; }
  let near = null;
  if (p.diff >= 1) {
    const ev = l.events.find(e => e.state !== 'done' && ['ore2x', 'shower', 'giant'].includes(e.type));
    if (ev && dist(p, ev) < 1500) near = ev;
  }
  const a = bestAsteroid(l, p, near);
  if (a) { ai.goal = 'mine'; ai.tgt = a.id; } else { ai.goal = 'home'; }
}
function steer(p, tx, ty, stop, inp) {
  const dx = tx - p.x, dy = ty - p.y, d = Math.hypot(dx, dy);
  if (d > stop) {
    const k = Math.min(1, (d - stop) / 160 + 0.25);
    inp.mx = dx / d * k; inp.my = dy / d * k;
  } else {
    const sp = Math.hypot(p.vx, p.vy);
    if (sp > 20) { inp.mx = -p.vx / sp * Math.min(1, sp / 150); inp.my = -p.vy / sp * Math.min(1, sp / 150); }
  }
  return d;
}
function botThink(l, p) {
  const ai = p.ai, sk = BOT_SKILL[p.diff];
  const inp = { mx: 0, my: 0, ax: 0, ay: 0, b: 0 };
  ai.think -= DT;
  if (ai.think <= 0) { ai.think = 0.5; chooseGoal(l, p); }
  if (ai.goal !== 'mine' && p.mineTarget) p.mineTarget = 0;

  if (ai.goal === 'mine') {
    const a = l.world.asteroids.get(ai.tgt);
    if (!a || a.dead) { ai.think = 0; }
    else {
      const rr = astRadius(a), d = dist(p, a);
      if (d < p.mineRange + rr - 10) { p.mineTarget = a.id; steer(p, p.x, p.y, 999, inp); }
      else steer(p, a.x, a.y, p.mineRange * 0.6 + rr, inp);
      if (p.cargo.units >= p.cap - 0.5) ai.think = 0;
    }
  } else if (ai.goal === 'home') {
    const b = l.bases.get(p.team);
    if (b) steer(p, b.x, b.y, 10, inp);
    if (ai.flee && p.boostCd <= 0) inp.b = 1;
  } else if (ai.goal === 'loot') {
    const c = l.loot.find(o => o.id === ai.tgt);
    if (!c) ai.think = 0; else steer(p, c.x, c.y, 0, inp);
  } else if (ai.goal === 'fight') {
    const tg = ai.tgt === -1 ? l.freighter : l.players.get(ai.tgt);
    if (!tg || (ai.tgt !== -1 && !tg.alive)) { ai.think = 0; }
    else {
      const d = dist(p, tg);
      if (d > sk.chase * 1.3) ai.think = 0;
      const want = { laser: 200, scatter: 200, pulse: 360, missiles: 450, ion: 480, bolt: 380, sniper: 700, drones: 170 }[p.weapon];
      const dx = (tg.x - p.x) / (d || 1), dy = (tg.y - p.y) / (d || 1);
      ai.strafeT -= DT;
      if (ai.strafeT <= 0) { ai.strafeT = rand(1.5, 3); ai.strafe = Math.random() < 0.5 ? -1 : 1; }
      let fwd = d > want + 60 ? 1 : d < want - 60 ? -0.7 : 0;
      inp.mx = dx * fwd - dy * ai.strafe * 0.6; inp.my = dy * fwd + dx * ai.strafe * 0.6;
      if (p.diff === 2 && d > 600 && p.boostCd <= 0) inp.b = 1;
      for (const b of l.bases.values()) {
        if (b.team !== p.team && Math.hypot(b.x - p.x, b.y - p.y) < b.r * 1.7) { ai.goal = 'home'; ai.think = 2; }
      }
      ai.react -= DT;
      if (ai.react <= 0) {
        ai.react = sk.react;
        let tx = tg.x, ty = tg.y;
        if (sk.lead) {
          const bs = (WEAPONS[p.weapon].speed || 2000) * p.pspdMul, tt = d / bs;
          tx += (tg.vx || 0) * tt; ty += (tg.vy || 0) * tt;
        }
        const ang = Math.atan2(ty - p.y, tx - p.x) + rand(-sk.err, sk.err);
        ai.aimX = Math.cos(ang); ai.aimY = Math.sin(ang);
      }
      const range = WEAPONS[p.weapon].range;
      inp.ax = ai.aimX; inp.ay = ai.aimY;
      if (d > range * 1.05) { inp.ax *= 0.5; inp.ay *= 0.5; }
    }
  }
  const bh = activeEvent(l, 'blackhole');
  if (bh) {
    const d = Math.hypot(p.x - bh.x, p.y - bh.y);
    if (d < 330) { inp.mx = (p.x - bh.x) / d; inp.my = (p.y - bh.y) / d; if (d < 200 && p.boostCd <= 0) inp.b = 1; }
  }
  // unstick
  const thrust = Math.hypot(inp.mx, inp.my), sp = Math.hypot(p.vx, p.vy);
  if (ai.jitterT > 0) { ai.jitterT -= DT; inp.mx = ai.jx; inp.my = ai.jy; }
  else if (thrust > 0.5 && sp < 30) {
    ai.stuckT += DT;
    if (ai.stuckT > 1) { ai.stuckT = 0; ai.jitterT = 0.8; const a = Math.random() * Math.PI * 2; ai.jx = Math.cos(a); ai.jy = Math.sin(a); }
  } else ai.stuckT = 0;
  if (p.dock) {
    ai.shopT -= DT;
    if (ai.shopT <= 0) { ai.shopT = 0.6; botShop(l, p); }
  }
  inp.mx = r2(Math.max(-1, Math.min(1, inp.mx))); inp.my = r2(Math.max(-1, Math.min(1, inp.my)));
  inp.ax = r2(inp.ax); inp.ay = r2(inp.ay);
  return inp;
}
function botShop(l, p) {
  if (!p.ai.wish) p.ai.wish = botWishlist(p.diff);
  const next = p.ai.wish[0];
  if (!next) return;
  const ok = next.startsWith('w:') ? buyWeapon(p, next.slice(2)) : buyUpgrade(p, next);
  if (ok || (next.startsWith('w:') ? p.slots.includes(next.slice(2)) : p.upg[next] >= 5)) p.ai.wish.shift();
}

// ---------- Shop ----------
function buyUpgrade(p, k) {
  if (!UPGRADES.includes(k) || !p.dock || !p.alive) return false;
  const lvl = p.upg[k];
  if (lvl >= 5 || p.cash < UPGRADE_COST[lvl]) return false;
  p.cash -= UPGRADE_COST[lvl];
  p.upg[k]++;
  applyStats(p, false);
  return true;
}
// A new weapon fills the empty second slot, otherwise it replaces the weapon in your hands
function buyWeapon(p, w) {
  if (!WEAPONS[w] || !p.dock || !p.alive || p.slots.includes(w)) return false;
  if (p.cash < WEAPONS[w].price) return false;
  p.cash -= WEAPONS[w].price;
  const slot = p.slots[1] === null ? 1 : p.active;
  p.slots[slot] = w; p.active = slot; p.weapon = w;
  p.fireCd = 0; p.charge = 0;
  return true;
}
function swapWeapon(p) {
  if (!p.alive || !p.slots[1]) return;
  p.active = 1 - p.active; p.weapon = p.slots[p.active];
  p.charge = 0; p.fireCd = Math.max(p.fireCd, 0.2);
}

// ---------- Main match tick ----------
function tickMatch(l) {
  l.t += DT; l.tick++;
  updateEvents(l);
  const walls = l.world.walls;
  const bh = activeEvent(l, 'blackhole');

  for (const p of l.players.values()) {
    if (!p.alive) { if (l.t >= p.respawnAt) respawn(l, p); continue; }
    if (p.bot) { const inp = botThink(l, p); step(p, inp, DT, walls); p.lastInput = inp; }
    else {
      let n = 0;
      while (p.queue.length && n < 3) {
        const inp = p.queue.shift();
        step(p, inp, DT, walls);
        p.lastSeq = inp.seq; p.lastInput = inp; p.lastInputAt = l.t; n++;
      }
      if (l.t - p.lastInputAt > 0.5) p.lastInput = { mx: 0, my: 0, ax: 0, ay: 0, b: 0 };
    }
    // warp gates
    p.warpCd = Math.max(0, p.warpCd - DT);
    const g = l.world.gates;
    for (let i = 0; i < 2 && p.warpCd <= 0; i++) {
      if (Math.hypot(p.x - g[i].x, p.y - g[i].y) < 40) {
        const o = g[1 - i], sp = Math.hypot(p.vx, p.vy) || 1;
        const ox = sp > 20 ? p.vx / sp : -o.x / Math.hypot(o.x, o.y), oy = sp > 20 ? p.vy / sp : -o.y / Math.hypot(o.x, o.y);
        p.x = o.x + ox * 90; p.y = o.y + oy * 90; p.warpCd = 3;
        l.fx.push(['w', Math.round(g[i].x), Math.round(g[i].y)], ['w', Math.round(o.x), Math.round(o.y)]);
      }
    }
    // black hole pull and core
    if (bh) {
      const dx = bh.x - p.x, dy = bh.y - p.y, d = Math.hypot(dx, dy);
      if (d < bh.r && d > 1) {
        const a = 300 * (1 - d / bh.r) + 40;
        p.vx += dx / d * a * DT; p.vy += dy / d * a * DT;
      }
      if (d < 90) damage(l, p, 70 * DT, null, { hullOnly: true });
    }
  }
  for (const p of l.players.values()) if (p.alive) fireWeapons(l, p);
  updateProjectiles(l);

  // mining
  const z = activeEvent(l, 'ore2x');
  for (const p of l.players.values()) {
    if (!p.alive || !p.mineTarget) continue;
    const a = l.world.asteroids.get(p.mineTarget);
    if (!a || a.dead || dist(p, a) > p.mineRange + astRadius(a) + 10) { p.mineTarget = 0; continue; }
    const free = p.cap - p.cargo.units;
    if (free <= 0.01) continue;
    const mult = z && Math.hypot(a.x - z.x, a.y - z.y) < z.r ? 2 : 1;
    const take = Math.min(p.mineRate * ORE[a.type].mine * a.mineMul * DT, a.amount);
    const gained = Math.min(take * mult, free);
    a.amount -= gained / mult;
    p.cargo.units += gained; p.cargo.value += gained * a.value; p.cargo.ti = Math.max(p.cargo.ti, a.ti);
    p.mined += gained;
    l.astChanged.add(a.id);
    if (a.type === 'plasma') damage(l, p, ORE.plasma.burn * DT, null, { hullOnly: true });
    if (a.amount <= 0.01) depleteAsteroid(l, a);
  }

  // bases: docking, deposits, repairs, turrets
  const golden = activeEvent(l, 'golden'), rush = activeEvent(l, 'rush');
  for (const p of l.players.values()) p.dock = false;
  for (const b of l.bases.values()) {
    b.alarm = 0;
    let target = null, best = 0;
    for (const p of l.players.values()) {
      if (!p.alive) { b.intr.delete(p.id); continue; }
      const d = dist(p, b);
      if (p.team === b.team) {
        if (d < b.r) {
          p.dock = true;
          if (p.cargo.units > 0.5) {
            const v = p.cargo.value;
            const pts = v * (golden ? 2 : 1) * (rush ? 1.5 : 1), cash = v * (rush ? 1.5 : 1);
            p.score += pts; p.cash += cash;
            l.fx.push(['d', Math.round(p.x), Math.round(p.y), Math.round(pts), p.id]);
            p.cargo = { units: 0, value: 0, ti: 0 };
          }
          p.hull = Math.min(p.maxHull, p.hull + p.maxHull * 0.4 * DT);
        }
      } else if (d < b.r * 1.35 && p.prot <= 0) {
        const t = (b.intr.get(p.id) || 0) + DT;
        b.intr.set(p.id, t);
        if (t > 1) b.alarm = 1;
        if (t > TURRET.warnS && t > best) { best = t; target = p; }
      } else b.intr.delete(p.id);
    }
    b.turretCd -= DT;
    if (target && b.turretCd <= 0) {
      b.turretCd = l.mode === 'team' ? TURRET.cdTeam : TURRET.cdSolo;
      const d = dist(b, target), tt = d / TURRET.speed;
      const tx = target.x + target.vx * tt, ty = target.y + target.vy * tt;
      const a = Math.atan2(ty - b.y, tx - b.x);
      addProj(l, { kind: 't', owner: 0, team: b.team, x: b.x, y: b.y, vx: Math.cos(a) * TURRET.speed, vy: Math.sin(a) * TURRET.speed, life: 2.5, dmg: TURRET.dmg, r: 8 });
    }
  }

  // loot
  const keep = [];
  for (const c of l.loot) {
    const k = Math.pow(0.3, DT);
    c.vx *= k; c.vy *= k;
    if (bh) {
      const dx = bh.x - c.x, dy = bh.y - c.y, d = Math.hypot(dx, dy);
      if (d < bh.r && d > 1) { c.vx += dx / d * 120 * DT; c.vy += dy / d * 120 * DT; }
      if (d < 60) continue;
    }
    c.x += c.vx * DT; c.y += c.vy * DT;
    if (l.t > c.expire) continue;
    for (const p of l.players.values()) {
      if (!p.alive || c.units < 0.01) continue;
      if (c.claimTeam && c.claimTeam !== p.team && l.t < c.claimUntil) continue;
      const free = p.cap - p.cargo.units;
      if (free < 0.5 || dist(p, c) > 45) continue;
      const take = Math.min(c.units, free), frac = take / c.units, val = c.value * frac;
      p.cargo.units += take; p.cargo.value += val; p.cargo.ti = Math.max(p.cargo.ti, c.ti);
      if (c.from !== 'npc' && c.from !== p.team) p.stolen += val;
      c.units -= take; c.value -= val;
    }
    if (c.units >= 0.5) keep.push(c);
  }
  l.loot = keep;

  // shields, timers
  for (const p of l.players.values()) {
    if (!p.alive) continue;
    p.prot = Math.max(0, p.prot - DT);
    if (p.shieldDelay > 0) p.shieldDelay -= DT;
    else if (p.dis <= 0) p.shield = Math.min(p.maxShield, p.shield + p.shRegen * DT);
  }
  // asteroid respawns
  for (const a of l.world.asteroids.values()) if (a.dead && !a.event && l.t >= a.respawnAt) respawnAsteroid(l, a);

  if (l.t >= MATCH_SECONDS) endMatch(l);
  else sendSnapshots(l);
}

function sendSnapshots(l) {
  const ships = JSON.stringify([...l.players.values()].map(p => {
    let flags = 0;
    if (p.alive) flags |= 1;
    if (p.prot > 0) flags |= 2;
    if (p.boostT > 0) flags |= 4;
    if (p.dis > 0) flags |= 32;
    if (l.world.nebulae.some(n => Math.hypot(n.x - p.x, n.y - p.y) < n.r)) flags |= 16;
    return [p.id, r1(p.x), r1(p.y), r1(p.vx), r1(p.vy), r2(p.angle), r2(p.aim), flags, Math.round(p.beamLen),
      p.mineTarget || 0, Math.round(100 * Math.max(0, p.hull) / p.maxHull), Math.round(100 * p.shield / p.maxShield),
      Math.round(10 * p.cargo.units / p.cap), WEAPON_IDS.indexOf(p.weapon), Math.round(p.charge * 10), droneCount(p)];
  }));
  const ad = [];
  for (const id of l.astChanged) { const a = l.world.asteroids.get(id); ad.push(a ? astArr(a) : [id]); }
  l.astChanged.clear();
  const bases = JSON.stringify([...l.bases.values()].map(b => [b.key, Math.round(b.x), Math.round(b.y), b.r, b.alarm, b.color, b.name]));
  const f = l.freighter;
  const fr = f ? JSON.stringify([Math.round(f.x), Math.round(f.y), r2(Math.atan2(f.vy, f.vx)), Math.round(100 * f.hull / f.max)]) : '0';
  let g = '';
  if (l.tick % 5 === 1) {
    const ts = [0, 0];
    for (const p of l.players.values()) ts[p.teamIdx] += p.score;
    const lb = [...l.players.values()].map(p => [p.id, Math.round(p.score), p.kills, p.deaths]);
    const ev = l.events.map(e => [e.id, EVENT_TYPES.indexOf(e.type), Math.round(e.x), Math.round(e.y), e.r,
      Math.max(0, Math.ceil((e.state === 'warn' ? e.startsAt : e.endsAt) - l.t)), e.state === 'warn' ? 1 : 0]);
    g = `,"g":${JSON.stringify({ tl: Math.max(0, Math.ceil(MATCH_SECONDS - l.t)), lb, ev, ts: l.mode === 'team' ? ts.map(Math.round) : 0 })}`;
  }
  const common = `"sh":${ships},"ad":${JSON.stringify(ad)},"bs":${bases},"fr":${fr},"fx":${JSON.stringify(l.fx)}${g}`;
  l.fx = [];
  for (const p of l.players.values()) {
    if (!p.ws) continue;
    let cx = p.x, cy = p.y;
    if (!p.alive) { const k = l.players.get(p.killerId); if (k && k.alive) { cx = k.x; cy = k.y; } }
    const pj = [];
    for (const b of l.proj) {
      if (Math.abs(b.x - cx) < VIEW_R && Math.abs(b.y - cy) < VIEW_R) pj.push([b.id, PROJ_KINDS.indexOf(b.kind), Math.round(b.x), Math.round(b.y), b.owner]);
    }
    const lt = [];
    for (const c of l.loot) {
      if (Math.abs(c.x - cx) < VIEW_R && Math.abs(c.y - cy) < VIEW_R) {
        const can = !c.claimTeam || c.claimTeam === p.team || l.t >= c.claimUntil;
        lt.push([c.id, Math.round(c.x), Math.round(c.y), Math.max(1, Math.round(c.units)), c.ti, can ? 1 : 0]);
      }
    }
    const me = {
      c: Math.floor(p.cash), sc: Math.round(p.score), cu: r1(p.cargo.units), cv: Math.round(p.cargo.value), cap: p.cap,
      h: Math.ceil(Math.max(0, p.hull)), mh: Math.round(p.maxHull), s: Math.ceil(p.shield), ms: Math.round(p.maxShield),
      acc: r1(p.acc), spd: r1(p.spd), bt: r2(p.boostT), bc: r2(p.boostCd), dis: r2(p.dis), pr: r1(p.prot),
      al: p.alive ? 1 : 0, rs: p.alive ? 0 : Math.max(0, Math.ceil(p.respawnAt - l.t)), k: p.killerId, dk: p.dock ? 1 : 0,
      w: WEAPON_IDS.indexOf(p.weapon), sl: p.slots.map(x => x ? WEAPON_IDS.indexOf(x) : -1), act: p.active, lk: p.lockId, u: UPGRADES.map(k => p.upg[k]), mr: Math.round(p.mineRange), tm: p.team,
    };
    send(p.ws, `{"t":"s","a":${p.lastSeq},"me":${JSON.stringify(me)},"pj":${JSON.stringify(pj)},"lt":${JSON.stringify(lt)},${common}}`);
  }
}

function endMatch(l) {
  const list = [...l.players.values()].sort((a, b) => b.score - a.score);
  const ts = [0, 0];
  for (const p of list) ts[p.teamIdx] += p.score;
  let winner;
  if (l.mode === 'team') winner = ts[0] === ts[1] ? 'Draw' : TEAM_NAMES[ts[0] > ts[1] ? 0 : 1];
  else winner = list[0] ? list[0].name : '';
  const top = (key, fmt) => {
    const p = list.slice().sort((a, b) => b[key] - a[key])[0];
    return p && p[key] > 0 ? [p.name, fmt(p[key])] : ['-', ''];
  };
  const surv = list.filter(p => p.score > 0).sort((a, b) => a.deaths - b.deaths || b.score - a.score)[0];
  l.results = {
    mode: l.mode, winner,
    teams: l.mode === 'team' ? ts.map(Math.round) : null,
    standings: list.map(p => [p.id, p.name, p.color, p.teamIdx, Math.round(p.score), p.kills, p.deaths, p.bot ? 1 : 0]),
    awards: [
      ['Top Miner', ...top('mined', v => `${Math.round(v)} ore mined`)],
      ['Pirate', ...top('stolen', v => `${Math.round(v)} value stolen`)],
      ['Survivor', surv ? surv.name : '-', surv ? `${surv.deaths} death${surv.deaths === 1 ? '' : 's'}` : ''],
    ],
  };
  l.state = 'ended';
  l.proj = []; l.loot = [];
  broadcastLobby(l);
}

// ---------- Messages ----------
function handle(ws, m) {
  if (!m || typeof m.t !== 'string') return;
  const l = ws.lobby, p = ws.player;
  const isHost = l && p && l.hostId === p.id;
  switch (m.t) {
    case 'create': {
      if (l) return;
      const code = newCode();
      if (!code) return send(ws, { t: 'error', msg: 'Server is busy, try again.' });
      const lobby = { code, players: new Map(), hostId: null, state: 'lobby', mode: 'ffa', emptySince: null, bases: new Map() };
      lobbies.set(code, lobby);
      addHuman(ws, lobby, m.name);
      break;
    }
    case 'join': {
      if (l) return;
      const code = String(m.code || '').replace(/\D/g, '');
      const lobby = lobbies.get(code);
      if (!lobby) return send(ws, { t: 'error', msg: 'No lobby with that code.' });
      if (lobby.players.size >= MAX_SHIPS) {
        const bot = [...lobby.players.values()].find(q => q.bot);
        if (!bot) return send(ws, { t: 'error', msg: 'That lobby is full (8 ships).' });
        removePlayer(lobby, bot);
      }
      addHuman(ws, lobby, m.name);
      break;
    }
    case 'mode':
      if (!isHost || l.state !== 'lobby') return;
      l.mode = m.m === 'team' ? 'team' : 'ffa';
      if (l.mode === 'team') { let i = 0; for (const q of l.players.values()) q.teamIdx = i++ % 2; }
      recolor(l); broadcastLobby(l);
      break;
    case 'addbot':
      if (!isHost || l.state !== 'lobby' || l.players.size >= MAX_SHIPS) return;
      addBot(l, Math.max(0, Math.min(2, Number(m.d) | 0)));
      broadcastLobby(l);
      break;
    case 'kick': {
      if (!isHost || l.state !== 'lobby') return;
      const q = l.players.get(Number(m.id));
      if (q && q.bot) removePlayer(l, q);
      break;
    }
    case 'team': {
      if (!l || l.state !== 'lobby' || l.mode !== 'team') return;
      const want = 1 - p.teamIdx;
      const count = [...l.players.values()].filter(q => q.teamIdx === want).length;
      if (count >= 4) return;
      p.teamIdx = want; recolor(l); broadcastLobby(l);
      break;
    }
    case 'start':
      if (!isHost || l.state !== 'lobby') return;
      startMatch(l);
      break;
    case 'again':
      if (!isHost || l.state !== 'ended') return;
      l.state = 'lobby';
      for (const q of l.players.values()) resetForMatch(q);
      broadcastLobby(l);
      break;
    case 'i': {
      if (!l || l.state !== 'playing') return;
      const q = Math.floor(Number(m.q));
      if (!Number.isFinite(q) || q <= p.lastSeq) return;
      p.queue.push({ seq: q, mx: clampIn(m.mx), my: clampIn(m.my), ax: clampIn(m.ax), ay: clampIn(m.ay), b: m.b ? 1 : 0 });
      if (p.queue.length > 10) p.queue.shift();
      break;
    }
    case 'm': { // lock or unlock mining laser
      if (!l || l.state !== 'playing' || !p.alive) return;
      const id = Number(m.id) | 0;
      if (!id) { p.mineTarget = 0; return; }
      const a = l.world.asteroids.get(id);
      if (a && !a.dead && dist(p, a) < p.mineRange + astRadius(a) + 60) p.mineTarget = id;
      break;
    }
    case 'buy':
      if (!l || l.state !== 'playing') return;
      if (m.u) buyUpgrade(p, String(m.u));
      else if (m.w) buyWeapon(p, String(m.w));
      break;
    case 'sw':
      if (l && l.state === 'playing') swapWeapon(p);
      break;
    case 'p':
      send(ws, { t: 'P', c: m.c });
      break;
    case 'leave':
      leave(ws);
      break;
  }
}

wss.on('connection', ws => {
  ws.isAlive = true; ws.msgs = 0;
  ws.on('pong', () => { ws.isAlive = true; });
  ws.on('message', raw => {
    if (++ws.msgs > 60) return;
    let m;
    try { m = JSON.parse(raw); } catch (e) { return; }
    try { handle(ws, m); } catch (e) { console.error('handle error', e); }
  });
  ws.on('close', () => leave(ws));
  ws.on('error', () => {});
});

setInterval(() => {
  for (const l of lobbies.values()) {
    if (l.state !== 'playing') continue;
    try { tickMatch(l); } catch (e) { console.error('tick error', e); }
  }
}, 1000 / TICK_HZ / SIM_SPEED);
setInterval(() => { for (const ws of wss.clients) ws.msgs = 0; }, 1000);
setInterval(() => {
  const now = Date.now();
  for (const [code, l] of lobbies) if (humans(l).length === 0 && l.emptySince && now - l.emptySince > 60000) lobbies.delete(code);
}, 10000);
setInterval(() => {
  for (const ws of wss.clients) {
    if (!ws.isAlive) { ws.terminate(); continue; }
    ws.isAlive = false;
    try { ws.ping(); } catch (e) { /* ignore */ }
  }
}, 25000);

server.listen(PORT, () => console.log(`Asteroid Arena running on port ${PORT}`));
