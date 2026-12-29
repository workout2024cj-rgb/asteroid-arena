// ---------- Drawing helpers ----------
// Pixel starfield: 3 parallax layers; the nearest layer has some twinkling "+" stars
const STAR_COLORS = ['#f5e6c4', '#c9ad84', '#8a6a7c', '#a5a2ad'];
const starLayers = [0.12, 0.3, 0.55].map((f, li) => ({
  f, li,
  stars: Array.from({ length: li === 2 ? 50 : 130 }, () => ({
    x: Math.random() * 1024, y: Math.random() * 1024, a: 0.35 + Math.random() * 0.6,
    c: STAR_COLORS[Math.floor(Math.random() * STAR_COLORS.length)], plus: li === 2 && Math.random() < 0.35,
    big: li === 2 && Math.random() < 0.3, tw: Math.random() * 6.28,
  })),
}));
const bgNebulae = [
  { x: -900, y: -600, r: 950, c: '#5a3f62' }, { x: 1100, y: 700, r: 1050, c: '#3a4264' },
  { x: 250, y: 1350, r: 750, c: '#66395a' }, { x: -1300, y: 900, r: 700, c: '#31505a' },
];
// a flat cloud in three lumpy steps with hard edges (no smooth gradient), drawn once per color
function dustSprite(color) {
  const key = 'dust' + color;
  let c = sprites.get(key);
  if (c) return c;
  c = document.createElement('canvas'); c.width = c.height = 192;
  const g = c.getContext('2d');
  g.fillStyle = color;
  [1, 0.72, 0.42].forEach((r, i) => {
    g.globalAlpha = 0.3;
    g.beginPath();
    for (let a = 0; a < 6.28; a += 0.12) { const k = r * 92 * (0.86 + 0.14 * Math.sin(a * 3 + i * 2) * Math.cos(a * 5 + i)); g.lineTo(96 + Math.cos(a) * k + i * 5, 96 + Math.sin(a) * k - i * 4); }
    g.fill();
  });
  sprites.set(key, c);
  return c;
}
function drawDust(x, y, r, color, alpha) {
  ctx.imageSmoothingEnabled = false; ctx.globalAlpha = alpha;
  ctx.drawImage(dustSprite(color), x - r, y - r, r * 2, r * 2);
  ctx.imageSmoothingEnabled = true; ctx.globalAlpha = 1;
}
let cam = { x: 0, y: 0 }, scale = 1, renderMe = null, time = 0;
const SX = x => (x - cam.x) * scale + W / 2;
const SY = y => (y - cam.y) * scale + H / 2;
const onScreen = (x, y, r) => { const sx = SX(x), sy = SY(y), rr = r * scale; return sx + rr > 0 && sy + rr > 0 && sx - rr < W && sy - rr < H; };

function drawBackground() {
  ctx.fillStyle = '#2a2036';
  ctx.fillRect(0, 0, W, H);
  for (const n of bgNebulae) if (onScreen(n.x, n.y, n.r)) drawDust(SX(n.x), SY(n.y), n.r * scale, n.c, 0.55);
  const T = 1024, P = PIX; // P = one game pixel
  for (const L of starLayers) {
    const ox = ((-cam.x * scale * L.f) % T + T) % T, oy = ((-cam.y * scale * L.f) % T + T) % T;
    for (let tx = ox - T; tx < W; tx += T) for (let ty = oy - T; ty < H; ty += T) {
      for (const s of L.stars) {
        const x = Math.round((tx + s.x) / P) * P, y = Math.round((ty + s.y) / P) * P;
        if (x < -8 || y < -8 || x > W + 8 || y > H + 8) continue;
        ctx.fillStyle = s.c;
        if (s.plus) { // twinkling plus star
          const tw = 0.55 + 0.45 * Math.sin(time * 2.2 + s.tw), arm = (s.big ? 2 : 1) * P;
          ctx.globalAlpha = s.a * tw; ctx.fillRect(x, y, P, P);
          ctx.globalAlpha = s.a * tw * 0.55;
          ctx.fillRect(x - arm, y, arm, P); ctx.fillRect(x + P, y, arm, P);
          ctx.fillRect(x, y - arm, P, arm); ctx.fillRect(x, y + P, P, arm);
        } else {
          ctx.globalAlpha = s.a * (L.li === 0 ? 0.6 : 1); ctx.fillRect(x, y, P, P);
        }
      }
    }
  }
  ctx.globalAlpha = 1;
}
function circle(x, y, r) { ctx.beginPath(); ctx.arc(x, y, r, 0, Math.PI * 2); }

function drawMapEdge() {
  const cx = SX(0), cy = SY(0);
  ctx.strokeStyle = '#94402f'; ctx.lineWidth = PIX * 2; ctx.setLineDash([22, 14]);
  circle(cx, cy, MAP_R * scale); ctx.stroke();
  ctx.setLineDash([]);
}

function drawEvents() {
  if (!global) return;
  for (const e of global.ev) {
    const type = EVENT_TYPES[e[1]], x = e[2], y = e[3], r = e[4], left = e[5], warn = e[6];
    if (!r || !onScreen(x, y, r + 60)) continue;
    const sx = SX(x), sy = SY(y), rr = r * scale;
    if (warn) {
      ctx.strokeStyle = `rgba(255,209,102,${0.45 + 0.35 * Math.sin(time * 6)})`; ctx.lineWidth = 2;
      ctx.setLineDash([10, 10]); circle(sx, sy, Math.max(rr, 40)); ctx.stroke(); ctx.setLineDash([]);
      ctx.fillStyle = '#ffd166'; ctx.font = '700 14px "Jersey 10", monospace'; ctx.textAlign = 'center';
      ctx.fillText(say(STRINGS.world.incoming, { s: left }), sx, sy + 5);
      continue;
    }
    if (type === 'ore2x') {
      ctx.fillStyle = 'rgba(255,209,102,0.05)'; circle(sx, sy, rr); ctx.fill();
      ctx.strokeStyle = 'rgba(255,209,102,0.55)'; ctx.lineWidth = 2;
      ctx.setLineDash([14, 10]); ctx.lineDashOffset = -time * 20; circle(sx, sy, rr); ctx.stroke(); ctx.setLineDash([]);
      ctx.fillStyle = 'rgba(255,209,102,0.35)'; ctx.font = `700 ${Math.max(18, 60 * scale)}px "Jersey 10", monospace`; ctx.textAlign = 'center';
      ctx.fillText(STRINGS.world.doubleOre, sx, sy + 10);
    } else if (type === 'blackhole') {
      ctx.strokeStyle = 'rgba(199,125,255,0.18)'; ctx.lineWidth = 1.5;
      ctx.setLineDash([6, 12]); circle(sx, sy, rr); ctx.stroke(); ctx.setLineDash([]);
      const hr = 260 * scale;
      ctx.drawImage(radialSprite('hole', [[0, 'rgba(0,0,0,1)'], [0.3, 'rgba(10,0,25,0.95)'], [0.55, 'rgba(120,60,220,0.25)'], [1, 'rgba(120,60,220,0)']], 128), sx - hr, sy - hr, hr * 2, hr * 2);
      ctx.strokeStyle = 'rgba(210,170,255,0.5)'; ctx.lineWidth = 2;
      for (let i = 0; i < 4; i++) {
        const a0 = time * (1.5 + i * 0.3) + i * 1.6, rad = (110 + i * 40) * scale;
        ctx.beginPath(); ctx.arc(sx, sy, rad, a0, a0 + 1.4); ctx.stroke();
      }
      ctx.strokeStyle = 'rgba(255,80,80,0.6)'; ctx.setLineDash([4, 6]); circle(sx, sy, 90 * scale); ctx.stroke(); ctx.setLineDash([]);
    } else if (type === 'shower' || type === 'giant') {
      ctx.strokeStyle = 'rgba(199,125,255,0.3)'; ctx.lineWidth = 1.5;
      ctx.setLineDash([8, 10]); circle(sx, sy, rr); ctx.stroke(); ctx.setLineDash([]);
    }
  }
}

function drawWalls() {
  ctx.lineCap = 'round';
  for (const w of world.walls) {
    const mx = (w.x1 + w.x2) / 2, my = (w.y1 + w.y2) / 2;
    if (!onScreen(mx, my, 200)) continue;
    const x1 = SX(w.x1), y1 = SY(w.y1), x2 = SX(w.x2), y2 = SY(w.y2), t = w.r * 2 * scale;
    ctx.strokeStyle = '#191320'; ctx.lineWidth = t + PIX * 2; strokeLine(x1, y1, x2, y2);
    ctx.strokeStyle = '#69677c'; ctx.lineWidth = t; strokeLine(x1, y1, x2, y2);
    ctx.strokeStyle = '#3d3b4f'; ctx.lineWidth = t * 0.6; strokeLine(x1, y1 + t * 0.18, x2, y2 + t * 0.18); // shadow side
    ctx.strokeStyle = '#efb144'; ctx.lineWidth = PIX; ctx.setLineDash([7, 11]); strokeLine(x1, y1, x2, y2); ctx.setLineDash([]);
  }
  ctx.lineCap = 'butt';
}
function drawGates() {
  for (const g of world.gates) {
    if (!onScreen(g[0], g[1], 60)) continue;
    const sx = SX(g[0]), sy = SY(g[1]);
    ctx.fillStyle = '#2a2036'; circle(sx, sy, 38 * scale); ctx.fill();
    ctx.lineWidth = PIX * 2;
    ctx.strokeStyle = '#a77dff'; ctx.beginPath(); ctx.arc(sx, sy, 38 * scale, time * 2, time * 2 + Math.PI * 1.5); ctx.stroke();
    ctx.strokeStyle = '#86c9a4'; ctx.beginPath(); ctx.arc(sx, sy, 26 * scale, -time * 3, -time * 3 + Math.PI * 1.3); ctx.stroke();
  }
}
function drawBases() {
  const myTeam = info ? info.tm : null;
  for (const b of bases) {
    const [key, x, y, r, alarm, color, name] = b;
    if (!onScreen(x, y, r + 40)) continue;
    const sx = SX(x), sy = SY(y), rr = r * scale, mine = key === myTeam;
    ctx.fillStyle = color; ctx.globalAlpha = 0.07; circle(sx, sy, rr); ctx.fill();
    ctx.globalAlpha = 0.7; ctx.strokeStyle = color; ctx.lineWidth = 2;
    ctx.setLineDash([10, 8]); ctx.lineDashOffset = -time * 15; circle(sx, sy, rr); ctx.stroke(); ctx.setLineDash([]);
    if (alarm) {
      ctx.globalAlpha = 0.5 + 0.4 * Math.sin(time * 12); ctx.strokeStyle = '#ff4d4d'; ctx.lineWidth = 3;
      circle(sx, sy, rr * 1.35); ctx.stroke();
    }
    ctx.globalAlpha = 1;
    // platform
    ctx.fillStyle = '#2a2036'; ctx.strokeStyle = color; ctx.lineWidth = PIX * 1.5;
    ctx.beginPath();
    for (let i = 0; i < 6; i++) { const a = i / 6 * Math.PI * 2 + Math.PI / 6; ctx.lineTo(sx + Math.cos(a) * 26 * scale, sy + Math.sin(a) * 26 * scale); }
    ctx.closePath(); ctx.fill(); ctx.stroke();
    ctx.fillStyle = color; circle(sx, sy, 6 * scale); ctx.fill();
    ctx.font = '400 11px "Jersey 10", monospace'; ctx.textAlign = 'center';
    ctx.fillStyle = 'rgba(245,230,196,0.8)';
    if (mode !== 'gun') ctx.fillText(mine ? STRINGS.world.home : name.toUpperCase(), sx, sy + rr + 14);
  }
}
const rockPts = [];
function rockPath(n, k, x, y) {
  ctx.beginPath();
  for (let i = 0; i < n; i += 2) ctx.lineTo(x + rockPts[i] * k, y + rockPts[i + 1] * k);
  ctx.closePath();
}
function drawAsteroids(myMine) {
  for (const a of world.ast.values()) {
    if (a.amount <= 0) continue;
    const vol = a.ti === VOLATILE, rr = astR(a);
    if (!onScreen(a.x, a.y, rr + 10)) continue;
    const sx = SX(a.x), sy = SY(a.y), c = ORE_COLORS[a.ti], sr = rr * scale;
    const rot = a.shape.rot + time * 0.05 * ((a.id % 2) ? 1 : -1), cs = Math.cos(rot), sn = Math.sin(rot);
    let n = 0;
    for (const p of a.shape.pts) { const x = p[0] * p[2] * sr, y = p[1] * p[2] * sr; rockPts[n++] = x * cs - y * sn; rockPts[n++] = x * sn + y * cs; }
    ctx.fillStyle = c.lo; ctx.strokeStyle = '#191320'; ctx.lineWidth = PIX * 2;
    rockPath(n, 1, sx, sy); ctx.stroke(); ctx.fill();
    ctx.fillStyle = c.edge; rockPath(n, 0.87, sx - sr * 0.08, sy - sr * 0.08); ctx.fill(); // lit rim
    ctx.fillStyle = c.fill; rockPath(n, 0.8, sx + sr * 0.02, sy + sr * 0.02); ctx.fill();
    for (const s of a.shape.specks) { // chunks of ore with a shadow under them
      const x = s[0] * sr, y = s[1] * sr, px = sx + x * cs - y * sn, py = sy + x * sn + y * cs, z = Math.max(PIX * 1.5, s[2] * sr * 1.5);
      ctx.fillStyle = '#191320'; ctx.fillRect(px - z / 2 + PIX, py - z / 2 + PIX, z, z);
      ctx.fillStyle = c.spec; ctx.fillRect(px - z / 2, py - z / 2, z, z);
    }
    if (a.ti >= 4 && !vol && Math.sin(time * 4 + a.id * 2) > 0.3) { // the rare ones twinkle
      ctx.fillStyle = '#fffaf0';
      const px = sx + sr * 0.75, py = sy - sr * 0.75;
      ctx.fillRect(px - PIX * 2, py, PIX * 5, PIX); ctx.fillRect(px, py - PIX * 2, PIX, PIX * 5);
    }
    if (vol) drawVolatile(a, sx, sy, sr);
    if (a.id === myMine) {
      ctx.strokeStyle = '#f5e6c4'; ctx.lineWidth = PIX; ctx.setLineDash([4, 5]); ctx.lineDashOffset = time * 10;
      circle(sx, sy, sr + 8); ctx.stroke(); ctx.setLineDash([]);
    }
  }
}
function drawLoot() {
  for (const c of loot) {
    const [, x, y, units, ti, can, crate] = c;
    if (!onScreen(x, y, 20)) continue;
    if (crate) { // derelict cargo crate
      const sx = SX(x), sy = SY(y), z = 9 * scale + 3, col = ORE_COLORS[ti].spec;
      ctx.save(); ctx.translate(sx, sy); ctx.rotate(Math.sin(time * 1.5 + x) * 0.4);
      ctx.fillStyle = '#8a6a52'; ctx.strokeStyle = '#191320'; ctx.lineWidth = PIX * 2;
      ctx.strokeRect(-z, -z, z * 2, z * 2); ctx.fillRect(-z, -z, z * 2, z * 2);
      ctx.fillStyle = '#c9ad84'; ctx.fillRect(-z, -z, z * 2, PIX);
      ctx.fillStyle = col; ctx.fillRect(-z, -z * 0.25, z * 2, z * 0.5);
      ctx.restore();
      continue;
    }
    const sx = SX(x), sy = SY(y), s = Math.min(12, 5 + units / 3) * scale + 2, col = ORE_COLORS[ti].spec;
    const bob = Math.sin(time * 3 + x) * 2;
    ctx.save();
    ctx.globalAlpha = can ? 1 : 0.4;
    ctx.fillStyle = col; ctx.strokeStyle = '#191320'; ctx.lineWidth = PIX * 2;
    ctx.beginPath(); ctx.moveTo(sx, sy - s + bob); ctx.lineTo(sx + s * 0.7, sy + bob); ctx.lineTo(sx, sy + s + bob); ctx.lineTo(sx - s * 0.7, sy + bob); ctx.closePath(); ctx.stroke(); ctx.fill();
    ctx.fillStyle = '#fffaf0'; ctx.fillRect(sx - PIX, sy - s * 0.5 + bob, PIX, PIX * 2);
    ctx.restore();
    if (!can) { ctx.strokeStyle = 'rgba(255,255,255,0.35)'; ctx.lineWidth = 1; circle(sx, sy, s + 5); ctx.stroke(); }
  }
}

const bubbleFrames = [];
function drawBubbleItem(sx, sy, phase) { // the same globe Tera sells, one art pixel = one game pixel
  if (!bubbleFrames.length) for (let f = 0; f < 4; f++) bubbleFrames.push(ART.bubbleItem(f).canvas());
  const c = bubbleFrames[Math.floor(time * 5 + phase) & 3], snap = v => Math.round(v / PIX) * PIX;
  ctx.drawImage(c, snap(sx - c.width * PIX / 2), snap(sy - c.height * PIX / 2), c.width * PIX, c.height * PIX);
}
function drawPickups() {
  for (const k of pickups) {
    const [, x, y, kind] = k;
    if (!onScreen(x, y, 45)) continue;
    const sx = SX(x), sy = SY(y) + Math.sin(time * 4 + x) * 3, z = 9 * scale + 3;
    if (kind === 1) { drawBubbleItem(sx, sy, x); continue; }
    if (kind === 2) { ctx.fillStyle = '#191320'; circle(sx, sy, z * 1.7); ctx.fill(); ctx.strokeStyle = '#efb144'; ctx.lineWidth = PIX; circle(sx, sy, z * (1.7 + 0.25 * (Math.floor(time * 4) % 2))); ctx.stroke(); drawBolt(sx, sy, z * 1.3); continue; }
    ctx.save(); ctx.translate(sx, sy); ctx.rotate(time * 1.2);
    ctx.strokeStyle = '#86c9a4'; ctx.lineWidth = PIX; ctx.fillStyle = '#2f6f73';
    ctx.beginPath(); for (let i = 0; i < 6; i++) { const a = i / 6 * Math.PI * 2; ctx.lineTo(Math.cos(a) * z, Math.sin(a) * z); } ctx.closePath(); ctx.fill(); ctx.stroke();
    ctx.restore();
    ctx.font = '400 11px "Jersey 10", monospace'; ctx.textAlign = 'center'; ctx.fillStyle = '#e8fdff'; ctx.fillText('D', sx, sy + 4);
  }
}
function drawBolt(sx, sy, z) {
  ctx.fillStyle = '#ffd166'; ctx.strokeStyle = '#0c0a26'; ctx.lineWidth = PIX;
  ctx.beginPath();
  for (const [x, y] of [[0.25, -1], [-0.6, 0.15], [-0.05, 0.15], [-0.25, 1], [0.6, -0.2], [0.05, -0.2]]) ctx.lineTo(sx + x * z, sy + y * z);
  ctx.closePath(); ctx.stroke(); ctx.fill();
}
// Supply drop: pod falls in during the warning, then a zone with a ring that fills while one pilot holds it
function drawSupply() {
  if (!global || !global.sp) { supplyAt = 0; return; }
  const [x, y, r, prog, holder] = global.sp;
  if (!onScreen(x, y, r + 60)) return;
  const sx = SX(x), sy = SY(y), rr = r * scale;
  const ev = global.ev.find(e => EVENT_TYPES[e[1]] === 'supply'), warn = ev && ev[6];
  const contested = !holder && prog > 0, col = holder ? pcolor(holder) : '#ffd166';
  ctx.fillStyle = 'rgba(255,209,102,0.07)'; circle(sx, sy, rr); ctx.fill();
  ctx.strokeStyle = 'rgba(255,209,102,0.55)'; ctx.lineWidth = PIX; ctx.setLineDash([12, 10]); ctx.lineDashOffset = -time * 30;
  circle(sx, sy, rr); ctx.stroke(); ctx.setLineDash([]);
  if (prog > 0) {
    ctx.strokeStyle = col; ctx.lineWidth = PIX * 3;
    ctx.beginPath(); ctx.arc(sx, sy, rr, -Math.PI / 2, -Math.PI / 2 + Math.PI * 2 * prog / 100); ctx.stroke();
  }
  const fall = warn ? Math.min(1, ev[5] / 10) : 0, py = sy - fall * 420 * scale, z = 15 * scale + 5;
  if (warn) { neonLine(sx, py - z * 3, sx, py - z, '#ff9f43', 6 * scale + 2, 0.8); }
  glow(sx, py, z * 3.5, '#ffd166', 0.5 + 0.2 * Math.sin(time * 6));
  ctx.fillStyle = '#545680'; ctx.strokeStyle = '#0c0a26'; ctx.lineWidth = PIX;
  ctx.beginPath();
  for (const [dx, dy] of [[-0.6, -1], [0.6, -1], [1, -0.3], [1, 0.7], [0.5, 1], [-0.5, 1], [-1, 0.7], [-1, -0.3]]) ctx.lineTo(sx + dx * z, py + dy * z);
  ctx.closePath(); ctx.fill(); ctx.stroke();
  ctx.fillStyle = '#ffd166'; ctx.fillRect(sx - z, py - PIX, z * 2, PIX * 2);
  ctx.fillStyle = Math.sin(time * 8) > 0 ? '#ff5c7a' : '#5ff2f2'; ctx.fillRect(sx - PIX, py - z * 0.75, PIX * 2, PIX * 2);
  ctx.textAlign = 'center'; ctx.font = '400 13px "Jersey 10", monospace'; ctx.lineWidth = 3; ctx.strokeStyle = 'rgba(5,7,13,0.9)';
  const WS = STRINGS.world, t = warn ? say(WS.incoming, { s: ev[5] }) : contested ? WS.supplyContested : WS.supply;
  ctx.strokeText(t, sx, sy + rr + 16); ctx.fillStyle = contested ? '#ff5c7a' : '#ffd166'; ctx.fillText(t, sx, sy + rr + 16);
}
let supplyAt = 0;
function drawMeteors() {
  const now = performance.now();
  for (const m of meteors) {
    const t = m.t - (now - m.at) / 1000;
    if (t <= 0 || !onScreen(m.x, m.y, 200)) continue;
    const sx = SX(m.x), sy = SY(m.y), r = 75 * scale, k = Math.max(0, Math.min(1, 1 - t / 1.4));
    ctx.fillStyle = `rgba(255,70,50,${0.06 + 0.16 * k})`; circle(sx, sy, r); ctx.fill();
    ctx.strokeStyle = `rgba(255,90,60,${0.5 + 0.5 * k})`; ctx.lineWidth = 2; circle(sx, sy, r); ctx.stroke();
    ctx.fillStyle = 'rgba(255,120,80,0.35)'; circle(sx, sy, r * k); ctx.fill();
    // the meteor falling in from above
    const hx = sx - 420 * t * scale, hy = sy - 560 * t * scale;
    neonLine(hx, hy, hx - 30 * scale, hy - 40 * scale, '#ff9f43', 5 * scale + 2, 0.9);
    glow(hx, hy, 14 * scale + 4, '#ffd166', 1);
  }
}
// ---------- Interpolation ----------
function lerpAngle(a, b, t) { let d = b - a; while (d > Math.PI) d -= Math.PI * 2; while (d < -Math.PI) d += Math.PI * 2; return a + d * t; }
function interpPair() {
  if (!snaps.length) return null;
  const t = interpTime(), n = snaps.length;
  let s0 = snaps[n - 1], s1 = s0;
  // a late snapshot: keep everything gliding along its path for a moment (0.1 s at most) instead of freezing
  if (n > 1 && t > s1.t) {
    const prev = snaps[n - 2], gap = s1.t - prev.t;
    return { s0: prev, s1, a: gap >= 25 ? 1 + Math.min(100, t - s1.t) / gap : 1 };
  }
  for (let i = snaps.length - 1; i > 0; i--) if (snaps[i - 1].t <= t) { s0 = snaps[i - 1]; s1 = snaps[i]; break; }
  const span = s1.t - s0.t;
  return { s0, s1, a: span > 0 ? Math.max(0, Math.min(1, (t - s0.t) / span)) : 1 };
}
function shipsNow(ip) {
  const out = [];
  if (!ip) return out;
  const { s0, s1, a } = ip;
  for (const [id, b] of s1.ships) {
    const p = s0.ships.get(id) || b;
    const jump = Math.hypot(b[1] - p[1], b[2] - p[2]) > 200;
    const k = jump ? 1 : a;
    out.push({
      id, x: p[1] + (b[1] - p[1]) * k, y: p[2] + (b[2] - p[2]) * k, vx: b[3], vy: b[4],
      angle: lerpAngle(p[5], b[5], Math.min(1, k)), aim: lerpAngle(p[6], b[6], Math.min(1, k)), flags: b[7], beam: b[8], mine: b[9],
      hull: b[10], shield: b[11], cargo: b[12], w: b[13], ch: b[14], dn: b[15], owner: b[16] || 0,
    });
  }
  return out;
}

// ---------- Ships and shots ----------
let tags = []; // name tags already placed this frame
function drawShip(s, isMe) {
  const pid = s.owner || s.id, p = players.get(pid), color = p ? p.color : '#fff';
  if (!(s.flags & 1)) return;
  if (!onScreen(s.x, s.y, 60)) return;
  const sx = SX(s.x), sy = SY(s.y), k = scale;
  const speed = Math.hypot(s.vx, s.vy);
  const prot = s.flags & 2;
  const myDecoy = s.owner && s.owner === myId; // you can tell your own decoys apart; enemies can't
  ctx.save();
  ctx.translate(sx, sy);
  if (prot) ctx.globalAlpha = 0.45 + 0.35 * Math.sin(time * 20);
  if (myDecoy) ctx.globalAlpha = 0.45;
  // aim line
  ctx.save(); ctx.rotate(s.aim);
  ctx.strokeStyle = color; ctx.globalAlpha *= isMe ? 0.5 : 0.25; ctx.lineWidth = 1.5; ctx.setLineDash([4, 6]);
  ctx.beginPath(); ctx.moveTo(28 * k, 0); ctx.lineTo(90 * k, 0); ctx.stroke(); ctx.setLineDash([]);
  ctx.restore();
  ctx.rotate(s.angle);
  if (speed > 30 && !(s.flags & 32)) {
    const boost = s.flags & 4;
    const fl = (10 + Math.random() * 9) * Math.min(1, speed / 340) * (boost ? 2 : 1);
    ctx.fillStyle = boost ? 'rgba(125,249,255,0.95)' : 'rgba(255,190,100,0.9)';
    const bx = -9 * PIX; // flame comes out of the back of the sprite
    ctx.beginPath(); ctx.moveTo(bx, 5 * PIX); ctx.lineTo(bx - fl * k * 1.4, 0); ctx.lineTo(bx, -5 * PIX); ctx.closePath(); ctx.fill();
  }
  ctx.restore();
  drawTrail(s, color);
  if (isMe) { ctx.fillStyle = 'rgba(5,4,18,0.45)'; circle(sx, sy, 21 * k + 4); ctx.fill(); } // contrast behind your own ship in bright fights
  glow(sx, sy, 22 * k + 6, color, isMe ? 0.5 : 0.35);
  const sk = (p && p.sk) || [0, 0];
  drawShipSprite(color, sx, sy, s.angle, prot || myDecoy ? 0.55 : 1, sk[0] | 0);
  if (sk[1] && speed > 60) drawSkinTrail(s, sk[1] | 0, color);
  if (!isMe) flashShip(s, sx, sy);
  if (s.cargo >= 5) { // gold cargo pips on the hull
    ctx.fillStyle = s.cargo >= 9 ? '#ffd166' : 'rgba(255,209,102,0.7)';
    const bx = Math.round((sx - Math.cos(s.angle) * 5 * PIX) / PIX) * PIX, by = Math.round((sy - Math.sin(s.angle) * 5 * PIX) / PIX) * PIX;
    ctx.fillRect(bx - PIX, by - PIX, PIX * 2, PIX * 2);
  }
  if (s.flags & 32) {
    for (let i = 0; i < 2; i++) addParticle(s.x + (Math.random() - 0.5) * 20, s.y + (Math.random() - 0.5) * 20, 0, 0, 0.2, '#7df9ff', 2);
  }
  drawShipExtras(s, sx, sy, isMe);
  if (s.flags & 512) drawOnFire(s, sx, sy);
  if (s.flags & 1024) drawWanted(sx, sy);
  if (isMe) { // white corner brackets: always find your own ship in a pile-up
    const r = s.flags & 128 ? 16 * PIX : 24 * k + 5, l = PIX * 3;
    ctx.fillStyle = 'rgba(255,255,255,0.75)';
    if (inputMode === 'pc' || s.w !== W_SNIPER || !(s.ch > 0)) for (const [dx, dy] of [[-1, -1], [1, -1], [-1, 1], [1, 1]]) { // on phones the charge dial sits here instead
      const x = Math.round((sx + dx * r) / PIX) * PIX, y = Math.round((sy + dy * r) / PIX) * PIX;
      ctx.fillRect(dx < 0 ? x : x - l, y, l, PIX); ctx.fillRect(x, dy < 0 ? y : y - l, PIX, l);
    }
    emoteQueue.push([pid, sx, sy - r]);
  }
  if (!isMe) {
    // name tag, moved up if another ship's tag is already there
    const z = typeof HZ === 'number' ? HZ : 1, z2 = tv ? z : 1; // text is drawn z times bigger; on a TV the bar under it grows too
    let ty = sy - 26 * k - 3 - 5 * z2 - (s.flags & 128 ? 4 * PIX : 0); // clear of the bubble
    ctx.font = '400 12px "Jersey 10", monospace'; ctx.textAlign = 'center';
    ctx.lineWidth = 3; ctx.strokeStyle = 'rgba(5,7,13,0.85)'; ctx.lineJoin = 'round';
    const isLeader = pid === leaderId(), bty = global && global.bty;
    const revenge = info && info.rv === pid && pid !== myId;
    const WS = STRINGS.world;
    const label = myDecoy ? WS.decoyTag : (p ? p.name : '?') + (isLeader && bty && pid !== myId && mode !== 'gun' ? ` $${bty}` : '') + (s.flags & 64 ? ' ' + WS.reconnectingTag : '');
    const half = (ctx.measureText(label).width / 2 + 3) * z;
    for (let n = 0; n < 6; n++) {
      const hitBox = tags.find(t => Math.abs(t.x - sx) < t.w + half && Math.abs(t.y - ty) < 19 * z);
      if (!hitBox) break;
      ty = hitBox.y - 19 * z;
    }
    tags.push({ x: sx, y: ty, w: half });
    ctx.strokeText(label, sx, ty); ctx.fillStyle = revenge ? '#ff5c7a' : color; ctx.fillText(label, sx, ty);
    if (!myDecoy && revenge) { // red ring marks your revenge target without stacking more text
      ctx.strokeStyle = '#ff5c7a'; ctx.lineWidth = PIX; ctx.setLineDash([6, 6]); ctx.lineDashOffset = -time * 20;
      circle(sx, sy, 30 * k + 6); ctx.stroke(); ctx.setLineDash([]);
    }
    emoteQueue.push([pid, sx, ty - (isLeader || revenge ? 30 : 12) * z2]);
    if (!myDecoy && (isLeader || revenge)) { // pixel crown / crossed swords above the name
      const ic = isLeader ? 'crown' : 'swords', rows = ICONS[ic], iw = rows[0].length * PIX;
      const ix = Math.round((sx - iw / 2) / PIX) * PIX, iy = Math.round((ty - 14 * z2 - rows.length * PIX) / PIX) * PIX;
      drawIcon(ic, ix + PIX, iy + PIX, PIX, '#0c0a26');
      drawIcon(ic, ix, iy, PIX, isLeader ? '#ffd166' : '#ff5c7a');
    }
    if (s.hull < 100 || s.shield < 100) {
      const w = 34 * z2, x0 = sx - w / 2, y0 = ty + 4;
      ctx.fillStyle = 'rgba(0,0,0,0.5)'; ctx.fillRect(x0, y0, w, 5 * z2);
      ctx.fillStyle = '#7df9ff'; ctx.fillRect(x0, y0, w * s.shield / 100, 2 * z2);
      ctx.fillStyle = s.hull > 40 ? '#06d6a0' : '#ff6b6b'; ctx.fillRect(x0, y0 + 3 * z2, w * Math.min(1, s.hull / 100), 2 * z2);
    }
  }
}
function drawFinalDelivery(list) {
  if (!global || !global.fd) return;
  const [id, val] = global.fd;
  const c = id === myId ? renderMe : list.find(s => s.id === id && (s.flags & 1));
  if (!c) return;
  const sx = SX(c.x), sy = SY(c.y), r = (30 + 4 * Math.sin(time * 8)) * scale + 6;
  glow(sx, sy, r * 1.4, '#ffd166', 0.3);
  ctx.strokeStyle = '#ffd166'; ctx.lineWidth = 3;
  circle(sx, sy, r); ctx.stroke();
  ctx.font = '400 12px "Jersey 10", monospace'; ctx.textAlign = 'center';
  ctx.lineWidth = 3; ctx.strokeStyle = 'rgba(5,7,13,0.9)';
  const t = say(id === myId ? STRINGS.world.fdYou : STRINGS.world.fdOther, { value: val });
  ctx.strokeText(t, sx, sy + r + 16); ctx.fillStyle = '#ffd166'; ctx.fillText(t, sx, sy + r + 16);
}
function drawReticle(list, ip) {
  if (!info || !info.al || !info.lk || (info.w !== W_MISSILES && info.w !== W_DRONES)) return;
  let t = null;
  if (info.lk === -1) { if (ip && ip.s1.fr) t = { x: ip.s1.fr[0], y: ip.s1.fr[1] }; }
  else t = list.find(s => s.id === info.lk && (s.flags & 1));
  if (!t) return;
  const x = SX(t.x), y = SY(t.y), r = 26 * scale + 8, col = info.w === W_MISSILES ? '#ff4d4d' : '#7df9ff';
  ctx.save(); ctx.translate(x, y); ctx.rotate(time * 1.5);
  ctx.strokeStyle = col; ctx.lineWidth = 2;
  for (let i = 0; i < 4; i++) { ctx.rotate(Math.PI / 2); ctx.beginPath(); ctx.arc(0, 0, r, -0.35, 0.35); ctx.stroke(); }
  ctx.restore();
  ctx.font = '400 10px "Jersey 10", monospace'; ctx.textAlign = 'center'; ctx.fillStyle = col;
  ctx.fillText(info.w === W_MISSILES ? STRINGS.world.locked : STRINGS.world.focus, x, y + r + 12);
}
function drawProjectiles(ip, list) {
  if (!ip) return;
  const { s0, s1, a } = ip;
  const all = [];
  for (const [id, b] of s1.pj) {
    if (isOwnShot(b)) continue; // yours are drawn without the delay (feel.js)
    const p = s0.pj.get(id) || b;
    all.push([id, b, p[2] + (b[2] - p[2]) * a, p[3] + (b[3] - p[3]) * a, b[2] - p[2], b[3] - p[3]]);
  }
  for (let [id, b, x, y, dx, dy] of all.concat(myShotsNow(list))) {
    const kind = b[1];
    if (!pjSeen.has(id)) {
      pjSeen.add(id);
      if (pjSeen.size > 600) pjSeen.delete(pjSeen.values().next().value);
      if (kind !== 4) addParticle(b[2], b[3], 0, 0, 0.1, 'flash', kind === 3 ? 12 : 6);
      const sn = ['pulse', 'scatter', 'missile', 'ion', 'turret', 'gravity', 'drone', 'mineDrop', 'disc', 'hook'][kind];
      if (sn) SND.play(sn, b[4] === myId ? 1 : 0.7, b[2], b[3]);
    }
    if (!onScreen(x, y, 30)) continue;
    const sx = SX(x), sy = SY(y), color = kind === 3 ? '#7df9ff' : kind === 4 ? '#ff4d4d' : pcolor(b[4]);
    const d = Math.hypot(dx, dy);
    if (d > 0) { dx /= d; dy /= d; }
    if (kind === 0) {        // Pulse Cannon: glowing orb with a short trail
      if (d) neonLine(sx, sy, sx - dx * 16 * scale, sy - dy * 16 * scale, color, 3 * scale + 1, 0.8);
      glow(sx, sy, 9 * scale + 3, color, 1);
    } else if (kind === 5) { // Gravity Well: dark swirling orb with its pull radius
      ctx.save();
      ctx.strokeStyle = 'rgba(199,125,255,0.3)'; ctx.lineWidth = 1.5; ctx.setLineDash([4, 8]); ctx.lineDashOffset = -time * 40;
      circle(sx, sy, 340 * scale); ctx.stroke(); ctx.setLineDash([]);
      ctx.restore();
      // orbiting debris that grinds anyone caught inside
      ctx.save(); ctx.translate(sx, sy);
      ctx.fillStyle = 'rgba(199,125,255,0.06)'; circle(0, 0, 110 * scale); ctx.fill();
      for (let i = 0; i < 9; i++) {
        const a = time * (3 + (i % 3)) + i * 0.7, rr = (55 + (i * 23) % 60) * scale;
        const px = Math.cos(a) * rr, py = Math.sin(a) * rr, z = (5 + (i % 3) * 2) * scale + 1;
        glow(sx + px, sy + py, z * 2.2, '#c77dff', 0.5);
        ctx.save(); ctx.translate(px, py); ctx.rotate(a * 2);
        ctx.fillStyle = '#4a3a5e'; ctx.strokeStyle = '#d3b4ff'; ctx.lineWidth = 1;
        ctx.beginPath(); ctx.moveTo(z, 0); ctx.lineTo(-z * 0.6, z * 0.8); ctx.lineTo(-z * 0.8, -z * 0.5); ctx.closePath(); ctx.fill(); ctx.stroke();
        ctx.restore();
      }
      ctx.restore();
      glow(sx, sy, 34 * scale + 8, '#c77dff', 0.9);
      ctx.fillStyle = '#05020c'; circle(sx, sy, 9 * scale + 3); ctx.fill();
      ctx.save(); ctx.globalCompositeOperation = 'lighter'; ctx.lineWidth = 2;
      for (let i = 0; i < 3; i++) {
        const r0 = (16 + i * 7) * scale, a0 = time * (6 - i) + i * 2;
        ctx.strokeStyle = i === 1 ? 'rgba(125,249,255,0.8)' : 'rgba(199,125,255,0.85)';
        ctx.beginPath(); ctx.arc(sx, sy, r0, a0, a0 + 1.8); ctx.stroke();
      }
      ctx.restore();
      for (let j = 0; j < 2; j++) if (Math.random() < 0.7) { const a = Math.random() * Math.PI * 2, r0 = 200 + Math.random() * 150; addParticle(x + Math.cos(a) * r0, y + Math.sin(a) * r0, -Math.cos(a) * r0 * 2.6, -Math.sin(a) * r0 * 2.6, 0.35, '#c77dff', 2); }
    } else if (kind === 6) { // drone shots
      if (d) neonLine(sx, sy, sx - dx * 12 * scale, sy - dy * 12 * scale, color, 1.8 * scale + 0.8, 0.9);
      glow(sx, sy, 5 * scale + 2, color, 0.8);
    } else if (kind === 1) { // scatter pellets
      glow(sx, sy, 6 * scale + 2, color, 1);
    } else if (kind === 2) { // missiles: body, engine glow, smoke trail
      const ang = d ? Math.atan2(dy, dx) : 0;
      ctx.save(); ctx.translate(sx, sy); ctx.rotate(ang);
      ctx.fillStyle = '#e8eefc'; ctx.fillRect(-6 * scale, -2 * scale, 11 * scale, 4 * scale);
      ctx.fillStyle = color; ctx.fillRect(3 * scale, -2 * scale, 3 * scale, 4 * scale);
      ctx.restore();
      glow(sx - dx * 7 * scale, sy - dy * 7 * scale, 8 * scale + 2, '#ff9f1c', 1);
      if (Math.random() < 0.7) addParticle(x - dx * 8, y - dy * 8, (Math.random() - 0.5) * 20, (Math.random() - 0.5) * 20, 0.6, 'rgba(180,190,210,0.5)', 3);
    } else if (kind === 3) { // Ion Lance: crackling cyan orb
      glow(sx, sy, 18 * scale + 5, color, 1);
      ctx.save(); ctx.globalCompositeOperation = 'lighter'; ctx.strokeStyle = rgba(color, 0.8); ctx.lineWidth = 1;
      for (let i = 0; i < 3; i++) { const r0 = (9 + i * 3) * scale; ctx.beginPath(); ctx.arc(sx, sy, r0, time * 8 + i * 2, time * 8 + i * 2 + 1.6); ctx.stroke(); }
      ctx.restore();
    } else if (kind === 7) { drawMine(id, x, y, b[4], color);
    } else if (kind === 8) { drawDisc(id, x, y, color);
    } else if (kind === 9) { drawHook(id, x, y, d ? Math.atan2(dy, dx) : 0, b[4], color, list);
    } else if (kind === 4 && isBossShot(id, b[2], b[3], b[4])) { drawBossShot(sx, sy);
    } else if (kind === 4) { // base turrets
      glow(sx, sy, 16 * scale + 5, color, 1);
    } else {                 // anything newer than this build: a plain dot
      glow(sx, sy, 8 * scale + 3, color, 1);
    }
  }
}
function drawFreighter(ip) {
  if (!ip) return;
  const b = ip.s1.fr, p = ip.s0.fr || b;
  if (!b) return;
  const x = p[0] + (b[0] - p[0]) * ip.a, y = p[1] + (b[1] - p[1]) * ip.a;
  if (!onScreen(x, y, 80)) return;
  const sx = SX(x), sy = SY(y), k = scale;
  if (b[4] === 2) { drawMothership(x, y, b[3]); return; }
  if (b[4] === 1) { // derelict wreck
    ctx.save(); ctx.translate(sx, sy); ctx.rotate(b[2] + Math.sin(time * 0.3) * 0.05);
    ctx.fillStyle = '#2b3140'; ctx.strokeStyle = '#7d8799'; ctx.lineWidth = 2;
    ctx.beginPath(); ctx.moveTo(60 * k, -6 * k); ctx.lineTo(36 * k, -26 * k); ctx.lineTo(-10 * k, -22 * k); ctx.lineTo(-18 * k, -34 * k);
    ctx.lineTo(-52 * k, -20 * k); ctx.lineTo(-62 * k, 8 * k); ctx.lineTo(-30 * k, 28 * k); ctx.lineTo(4 * k, 22 * k); ctx.lineTo(14 * k, 34 * k); ctx.lineTo(48 * k, 18 * k);
    ctx.closePath(); ctx.fill(); ctx.stroke();
    ctx.strokeStyle = '#4a5468'; ctx.lineWidth = 1.5;
    strokeLine(-40 * k, -10 * k, 20 * k, 6 * k); strokeLine(-20 * k, 14 * k, 30 * k, -14 * k);
    for (let i = 0; i < 4; i++) {
      const on = Math.sin(time * (3 + i) + i * 2) > 0.2;
      ctx.fillStyle = on ? (i % 2 ? '#ff6b6b' : '#ffd166') : '#3a4150';
      ctx.fillRect((-40 + i * 24) * k, (-4 + (i % 2) * 8) * k, 6 * k, 6 * k);
    }
    ctx.restore();
    if (Math.random() < 0.3) { const a = Math.random() * Math.PI * 2; addParticle(x + Math.cos(a) * 40, y + Math.sin(a) * 25, Math.cos(a) * 40, Math.sin(a) * 40, 0.4, '#ffd166', 2); }
    const w = 70; ctx.fillStyle = 'rgba(0,0,0,0.5)'; ctx.fillRect(sx - w / 2, sy - 48 * k - 12, w, 5);
    ctx.fillStyle = '#ff9f43'; ctx.fillRect(sx - w / 2, sy - 48 * k - 12, w * b[3] / 100, 5);
    ctx.font = '400 11px "Jersey 10", monospace'; ctx.textAlign = 'center'; ctx.fillStyle = '#ffb36b';
    ctx.fillText(STRINGS.world.derelict, sx, sy - 48 * k - 18);
    return;
  }
  ctx.save(); ctx.translate(sx, sy); ctx.rotate(b[2]);
  ctx.fillStyle = '#3a4252'; ctx.strokeStyle = '#9aa6bd'; ctx.lineWidth = 2;
  ctx.beginPath(); ctx.moveTo(48 * k, 0); ctx.lineTo(30 * k, 18 * k); ctx.lineTo(-44 * k, 18 * k); ctx.lineTo(-44 * k, -18 * k); ctx.lineTo(30 * k, -18 * k); ctx.closePath();
  ctx.fill(); ctx.stroke();
  ctx.fillStyle = '#ffd166';
  for (let i = -2; i <= 1; i++) ctx.fillRect(i * 16 * k, -10 * k, 12 * k, 20 * k);
  ctx.fillStyle = 'rgba(255,190,100,0.9)'; ctx.fillRect(-54 * k, -6 * k, 10 * k, 12 * k);
  ctx.restore();
  const w = 60; ctx.fillStyle = 'rgba(0,0,0,0.5)'; ctx.fillRect(sx - w / 2, sy - 40 * k - 10, w, 5);
  ctx.fillStyle = '#ffd166'; ctx.fillRect(sx - w / 2, sy - 40 * k - 10, w * b[3] / 100, 5);
}
function drawNebulae() {
  for (const n of world.neb) {
    if (!onScreen(n[0], n[1], n[2])) continue;
    const sx = SX(n[0]), sy = SY(n[1]), r = n[2] * scale;
    drawDust(sx, sy, r, '#8a6a7c', 0.8); // the hiding clouds: clearly thicker than the far dust
  }
}
function drawCore() {
  if (!onScreen(0, 0, CORE_R + 40)) return;
  const sx = SX(0), sy = SY(0), r = CORE_R * scale, warn = coreFlare < 3;
  const heat = warn ? 0.1 + 0.12 * (0.5 + 0.5 * Math.sin(time * 18)) : 0.04;
  ctx.fillStyle = `rgba(255,115,50,${heat * 0.7})`; circle(sx, sy, r); ctx.fill();
  ctx.strokeStyle = warn ? 'rgba(255,80,60,0.85)' : 'rgba(255,140,60,0.35)'; ctx.lineWidth = warn ? 3 : 1.5;
  ctx.setLineDash([12, 10]); ctx.lineDashOffset = time * 12; circle(sx, sy, r); ctx.stroke(); ctx.setLineDash([]);
  ctx.textAlign = 'center'; ctx.font = '400 12px "Jersey 10", monospace';
  ctx.fillStyle = warn ? '#ff5d5d' : 'rgba(255,170,110,0.6)';
  if (sy - r - 10 < H - 90 && sy - r - 10 > 60) ctx.fillText(warn ? say(STRINGS.world.flare, { s: Math.max(1, Math.ceil(coreFlare)) }) : STRINGS.world.core, sx, sy - r - 10);
}
