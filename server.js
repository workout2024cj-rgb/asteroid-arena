// Asteroid Arena - game server (Stage 1: lobbies + flying together)
// Serves index.html and runs every match. Phones send only inputs;
// the server decides where every ship really is.
'use strict';
const http = require('http');
const fs = require('fs');
const path = require('path');
const { WebSocketServer } = require('ws');

const PORT = process.env.PORT || 3000;
const TICK_HZ = 20;
const DT = 1 / TICK_HZ;
const MAP_R = 2000;      // map is a circle this many units across (radius)
const BASE_R = 1750;     // bases sit on this ring
const MAX_PLAYERS = 8;
const COLORS = ['#4fc3ff', '#ff6b6b', '#ffd166', '#06d6a0', '#c77dff', '#ff9f1c', '#f15bb5', '#9ef01a'];

// ---- Shared physics: keep IDENTICAL to the copy in index.html ----
const PHYS = { ACCEL: 700, MAX_SPEED: 340, DAMP: 0.4 };
function step(s, inp, dt) {
  let mx = inp.mx, my = inp.my;
  const m = Math.hypot(mx, my);
  if (m > 1) { mx /= m; my /= m; }
  s.vx += mx * PHYS.ACCEL * dt;
  s.vy += my * PHYS.ACCEL * dt;
  const damp = Math.pow(PHYS.DAMP, dt);
  s.vx *= damp; s.vy *= damp;
  const sp = Math.hypot(s.vx, s.vy);
  if (sp > PHYS.MAX_SPEED) { s.vx *= PHYS.MAX_SPEED / sp; s.vy *= PHYS.MAX_SPEED / sp; }
  s.x += s.vx * dt; s.y += s.vy * dt;
  const d = Math.hypot(s.x, s.y);
  if (d > MAP_R) {
    const nx = s.x / d, ny = s.y / d;
    s.x = nx * MAP_R; s.y = ny * MAP_R;
    const out = s.vx * nx + s.vy * ny;
    if (out > 0) { s.vx -= out * nx; s.vy -= out * ny; }
  }
  if (m > 0.15) s.angle = Math.atan2(my, mx);
  const am = Math.hypot(inp.ax, inp.ay);
  s.aim = am > 0.25 ? Math.atan2(inp.ay, inp.ax) : s.angle;
}
// -------------------------------------------------------------------

const INDEX = fs.readFileSync(path.join(__dirname, 'index.html'));

const server = http.createServer((req, res) => {
  let pathname = '/';
  try { pathname = new URL(req.url, 'http://localhost').pathname; } catch (e) { /* keep default */ }
  if (pathname === '/' || pathname === '/index.html') {
    res.writeHead(200, { 'Content-Type': 'text/html; charset=utf-8', 'Cache-Control': 'no-cache' });
    res.end(INDEX);
  } else if (pathname === '/healthz') {
    res.writeHead(200, { 'Content-Type': 'text/plain' });
    res.end('ok');
  } else {
    res.writeHead(404, { 'Content-Type': 'text/plain' });
    res.end('Not found');
  }
});

const wss = new WebSocketServer({ server, maxPayload: 1024 });
const lobbies = new Map(); // code -> lobby
let nextId = 1;

function send(ws, obj) {
  if (ws && ws.readyState === 1) ws.send(typeof obj === 'string' ? obj : JSON.stringify(obj));
}
function cleanName(n) {
  n = String(n || '').replace(/[^\p{L}\p{N} _\-.]/gu, '').trim().slice(0, 12);
  return n || 'Pilot';
}
function clampIn(v) {
  v = Number(v);
  return Number.isFinite(v) ? Math.max(-1, Math.min(1, v)) : 0;
}
function newCode() {
  for (let i = 0; i < 50; i++) {
    const c = String(100000 + Math.floor(Math.random() * 900000));
    if (!lobbies.has(c)) return c;
  }
  return null;
}
function spawn(p) {
  const a = p.slot * Math.PI / 4;
  p.x = Math.cos(a) * (BASE_R - 120);
  p.y = Math.sin(a) * (BASE_R - 120);
  p.vx = 0; p.vy = 0;
  p.angle = a + Math.PI; // face the middle of the map
  p.aim = p.angle;
  p.queue = [];
}
function lobbyMsg(l) {
  return JSON.stringify({
    t: 'lobby', code: l.code, hostId: l.hostId, state: l.state,
    players: [...l.players.values()].map(p => ({ id: p.id, name: p.name, color: p.color, slot: p.slot })),
  });
}
function broadcastLobby(l) {
  const msg = lobbyMsg(l);
  for (const p of l.players.values()) send(p.ws, msg);
}

function addPlayer(ws, lobby, rawName) {
  let name = cleanName(rawName);
  const names = new Set([...lobby.players.values()].map(p => p.name));
  if (names.has(name)) {
    const base = name.slice(0, 10);
    let i = 2;
    while (names.has(base + i)) i++;
    name = base + i;
  }
  const used = new Set([...lobby.players.values()].map(p => p.slot));
  let slot = 0;
  while (used.has(slot)) slot++;
  const p = { id: nextId++, name, slot, color: COLORS[slot], ws, lastSeq: 0, queue: [] };
  spawn(p);
  lobby.players.set(p.id, p);
  lobby.emptySince = null;
  if (lobby.hostId === null) lobby.hostId = p.id;
  ws.player = p;
  ws.lobby = lobby;
  send(ws, { t: 'welcome', id: p.id, code: lobby.code, mapR: MAP_R, baseR: BASE_R });
  broadcastLobby(lobby);
}

function leave(ws) {
  const l = ws.lobby, p = ws.player;
  if (!l || !p) return;
  l.players.delete(p.id);
  ws.lobby = null;
  ws.player = null;
  if (l.hostId === p.id) {
    const first = l.players.values().next().value;
    l.hostId = first ? first.id : null;
  }
  if (l.players.size === 0) {
    l.emptySince = Date.now();
    l.state = 'lobby';
  } else {
    broadcastLobby(l);
  }
}

function handle(ws, m) {
  if (!m || typeof m.t !== 'string') return;
  switch (m.t) {
    case 'create': {
      if (ws.lobby) return;
      const code = newCode();
      if (!code) return send(ws, { t: 'error', msg: 'Server is busy, try again.' });
      const lobby = { code, players: new Map(), hostId: null, state: 'lobby', emptySince: null };
      lobbies.set(code, lobby);
      addPlayer(ws, lobby, m.name);
      break;
    }
    case 'join': {
      if (ws.lobby) return;
      const code = String(m.code || '').replace(/\D/g, '');
      const lobby = lobbies.get(code);
      if (!lobby) return send(ws, { t: 'error', msg: 'No lobby with that code.' });
      if (lobby.players.size >= MAX_PLAYERS) return send(ws, { t: 'error', msg: 'That lobby is full (8 ships).' });
      addPlayer(ws, lobby, m.name);
      break;
    }
    case 'start': {
      const l = ws.lobby;
      if (!l || l.hostId !== ws.player.id || l.state !== 'lobby') return;
      l.state = 'playing';
      for (const p of l.players.values()) spawn(p);
      broadcastLobby(l);
      break;
    }
    case 'i': { // input
      const l = ws.lobby, p = ws.player;
      if (!l || l.state !== 'playing') return;
      const q = Math.floor(Number(m.q));
      if (!Number.isFinite(q) || q <= p.lastSeq) return;
      p.queue.push({ seq: q, mx: clampIn(m.mx), my: clampIn(m.my), ax: clampIn(m.ax), ay: clampIn(m.ay) });
      if (p.queue.length > 10) p.queue.shift();
      break;
    }
    case 'p': // ping
      send(ws, { t: 'P', c: m.c });
      break;
    case 'leave':
      leave(ws);
      break;
  }
}

wss.on('connection', ws => {
  ws.isAlive = true;
  ws.msgs = 0;
  ws.on('pong', () => { ws.isAlive = true; });
  ws.on('message', raw => {
    if (++ws.msgs > 60) return; // simple flood guard
    let m;
    try { m = JSON.parse(raw); } catch (e) { return; }
    handle(ws, m);
  });
  ws.on('close', () => leave(ws));
  ws.on('error', () => {});
});

// Game loop: 20 times a second
setInterval(() => {
  for (const l of lobbies.values()) {
    if (l.state !== 'playing' || l.players.size === 0) continue;
    for (const p of l.players.values()) {
      let n = 0;
      while (p.queue.length && n < 3) {
        const inp = p.queue.shift();
        step(p, inp, DT);
        p.lastSeq = inp.seq;
        n++;
      }
    }
    const r1 = v => Math.round(v * 10) / 10;
    const ships = JSON.stringify([...l.players.values()].map(p =>
      [p.id, r1(p.x), r1(p.y), r1(p.vx), r1(p.vy), Math.round(p.angle * 100) / 100, Math.round(p.aim * 100) / 100]));
    for (const p of l.players.values()) send(p.ws, `{"t":"s","a":${p.lastSeq},"s":${ships}}`);
  }
}, 1000 / TICK_HZ);

// Reset flood counters every second
setInterval(() => { for (const ws of wss.clients) ws.msgs = 0; }, 1000);

// Remove lobbies that have been empty for a minute
setInterval(() => {
  const now = Date.now();
  for (const [code, l] of lobbies) {
    if (l.players.size === 0 && l.emptySince && now - l.emptySince > 60000) lobbies.delete(code);
  }
}, 10000);

// Drop dead connections (phone lost signal, app closed)
setInterval(() => {
  for (const ws of wss.clients) {
    if (!ws.isAlive) { ws.terminate(); continue; }
    ws.isAlive = false;
    try { ws.ping(); } catch (e) { /* ignore */ }
  }
}, 25000);

server.listen(PORT, () => console.log(`Asteroid Arena running on port ${PORT}`));
