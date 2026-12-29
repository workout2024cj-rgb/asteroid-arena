// Phones get a smaller particle budget and less shake; past the cap new particles replace old ones
const LOWFX = window.matchMedia && window.matchMedia('(pointer: coarse)').matches;
const MAX_PARTICLES = LOWFX ? 260 : 480;
let pRing = 0;
function addParticle(x, y, vx, vy, life, color, size, extra) {
  const p = { x, y, vx, vy, life, max: life, color, size };
  if (extra) Object.assign(p, extra);
  const cap = lowQ ? MAX_PARTICLES >> 1 : MAX_PARTICLES;
  if (particles.length < cap) particles.push(p);
  else particles[pRing = (pRing + 1) % cap] = p;
}
// Ships blow apart: flash, shockwave, hull shards in the ship's color, fire and smoke
function shipExplosion(x, y, vid) {
  const color = pcolor(vid);
  addParticle(x, y, 0, 0, 0.3, 'flash', 70);
  rings.push({ x, y, r0: 10, r1: 150, life: 0.5, max: 0.5, color: '#ffd9a0', w: 5 });
  rings.push({ x, y, r0: 4, r1: 90, life: 0.3, max: 0.3, color, w: 7 });
  for (let i = 0; i < 9; i++) { // hull chunks cut out of the sprite
    const a = i / 9 * Math.PI * 2 + Math.random(), sp = 70 + Math.random() * 180;
    addParticle(x, y, Math.cos(a) * sp, Math.sin(a) * sp, 0.9 + Math.random() * 0.7, color, 5,
      { chunk: true, cx: 1 + (i % 3) * 5, cy: 2 + (i / 3 | 0) * 4, rot: Math.random() * 6, vr: (Math.random() - 0.5) * 13 });
  }
  for (let i = 0; i < 30; i++) {
    const a = Math.random() * Math.PI * 2, sp = 40 + Math.random() * 270;
    addParticle(x, y, Math.cos(a) * sp, Math.sin(a) * sp, 0.3 + Math.random() * 0.6, i % 3 === 0 ? color : i % 2 ? '#ffd166' : '#ff5d3d', 0, { block: 2 + (i % 2) });
  }
  for (let i = 0; i < 8; i++) {
    const a = Math.random() * Math.PI * 2, sp = 20 + Math.random() * 55;
    addParticle(x, y, Math.cos(a) * sp, Math.sin(a) * sp, 1 + Math.random() * 0.8, 'rgba(140,145,160,0.32)', 8, { smoke: true });
  }
  if (vid !== myId && Math.hypot(x - cam.x, y - cam.y) < 700) addShake(4);
}
let bannerTimer = null, bannerBox = null;
// is this screen point underneath the big banner right now?
const underBanner = (x, y) => !!bannerBox && performance.now() < bannerBox.until && x > bannerBox.x0 && x < bannerBox.x1 && y > bannerBox.y0 && y < bannerBox.y1;
function banner(top, main, sub) {
  if (tv) return; // the broadcast has its own words
  const b = $('banner');
  $('bannerTop').textContent = top || ''; $('bannerMain').textContent = main; $('bannerSub').textContent = sub || '';
  b.classList.remove('hidden', 'pop'); void b.offsetWidth; b.classList.add('pop');
  const range = document.createRange(); range.selectNodeContents(b);
  const box = range.getBoundingClientRect();
  bannerBox = { x0: box.left - 14, x1: box.right + 14, y0: box.top - 14, y1: box.bottom + 14, until: performance.now() + 2000 };
  clearTimeout(bannerTimer);
  bannerTimer = setTimeout(() => b.classList.add('hidden'), 2000);
}

// ---------- Toast ----------
let toastTimer = null;
function toast(text) {
  if (tv) return;
  const el = $('toast');
  el.textContent = text;
  el.classList.add('show');
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => el.classList.remove('show'), 3200);
}

// ---------- Neon effects ----------
function rgba(hex, a) {
  const h = hex.replace('#', '');
  const n = parseInt(h.length === 3 ? h.split('').map(c => c + c).join('') : h, 16);
  return `rgba(${(n >> 16) & 255},${(n >> 8) & 255},${n & 255},${a})`;
}
function strokeLine(x1, y1, x2, y2) { ctx.beginPath(); ctx.moveTo(x1, y1); ctx.lineTo(x2, y2); ctx.stroke(); }
// Glowing line in screen space: soft outer glow, colored body, white-hot core
function neonLine(x1, y1, x2, y2, color, width, alpha = 1) {
  ctx.save();
  ctx.globalCompositeOperation = 'lighter'; ctx.lineCap = 'round';
  ctx.strokeStyle = color;
  ctx.globalAlpha = 0.14 * alpha; ctx.lineWidth = width * 3.2; strokeLine(x1, y1, x2, y2);
  ctx.globalAlpha = 0.45 * alpha; ctx.lineWidth = width * 1.5; strokeLine(x1, y1, x2, y2);
  ctx.strokeStyle = '#ffffff'; ctx.globalAlpha = 0.95 * alpha; ctx.lineWidth = Math.max(1, width * 0.45); strokeLine(x1, y1, x2, y2);
  ctx.restore();
}
// Glows and soft discs are drawn once into small sprites and stamped from then on (no per-frame gradients or shadowBlur)
const sprites = new Map();
function radialSprite(key, stops, size = 64) {
  let c = sprites.get(key);
  if (c) return c;
  c = document.createElement('canvas'); c.width = c.height = size;
  const g = c.getContext('2d'), h = size / 2, gr = g.createRadialGradient(h, h, 0, h, h, h);
  for (const [at, col] of stops) gr.addColorStop(at, col);
  g.fillStyle = gr; g.fillRect(0, 0, size, size);
  sprites.set(key, c);
  return c;
}
function glow(x, y, r, color, alpha = 1) {
  if (r <= 0 || alpha <= 0 || (lowQ && alpha < 0.6) || x + r < 0 || y + r < 0 || x - r > W || y - r > H) return;
  const spr = sprites.get(color) || radialSprite(color, [[0, 'rgba(255,255,255,0.9)'], [0.25, rgba(color, 0.75)], [1, rgba(color, 0)]]);
  const op = ctx.globalCompositeOperation, ga = ctx.globalAlpha;
  ctx.globalCompositeOperation = 'lighter'; ctx.globalAlpha = ga * Math.min(1, alpha);
  ctx.drawImage(spr, x - r, y - r, r * 2, r * 2);
  ctx.globalCompositeOperation = op; ctx.globalAlpha = ga;
}
// screen-edge tint (hurt, golden minutes): one cached picture per color and screen size
function vignette(color, inner, outer, alpha) {
  const w = pixCanvas.width, h = pixCanvas.height, key = 'v' + color + w + 'x' + h;
  let c = sprites.get(key);
  if (!c) {
    c = document.createElement('canvas'); c.width = w; c.height = h;
    const g = c.getContext('2d'), gr = g.createRadialGradient(w / 2, h / 2, Math.min(w, h) * inner, w / 2, h / 2, Math.max(w, h) * outer);
    gr.addColorStop(0, rgba(color, 0)); gr.addColorStop(1, rgba(color, 1));
    g.fillStyle = gr; g.fillRect(0, 0, w, h);
    sprites.set(key, c);
  }
  ctx.globalAlpha = Math.min(1, alpha); ctx.drawImage(c, 0, 0, W, H); ctx.globalAlpha = 1;
}
function drawBeams(list) {
  for (const s of list) {
    if (!(s.flags & 1)) continue;
    const p = players.get(s.owner || s.id), color = p ? p.color : '#ffffff';
    const nx = s.x + Math.cos(s.angle) * 16, ny = s.y + Math.sin(s.angle) * 16;
    // Mining laser: pulsing beam, a crackling energy strand, ore flowing back into the ship
    if (s.mine) {
      const a = world.ast.get(s.mine);
      if (a && a.amount > 0) {
        const oc = ORE_COLORS[a.ti].spec;
        const dx = a.x - nx, dy = a.y - ny, d = Math.hypot(dx, dy) || 1, er = astR(a) * 0.7;
        const ex = a.x - dx / d * er, ey = a.y - dy / d * er;
        const x1 = SX(nx), y1 = SY(ny), x2 = SX(ex), y2 = SY(ey);
        const pulse = 0.85 + 0.15 * Math.sin(time * 18 + s.id);
        neonLine(x1, y1, x2, y2, color, (2.6 * scale + 1.4) * pulse, 0.9);
        // crackling strand
        const len = Math.hypot(x2 - x1, y2 - y1), ux = (x2 - x1) / len, uy = (y2 - y1) / len;
        ctx.save(); ctx.globalCompositeOperation = 'lighter';
        ctx.strokeStyle = rgba(oc, 0.7); ctx.lineWidth = 1.2;
        ctx.beginPath();
        const segs = Math.max(6, Math.floor(len / 14));
        for (let i = 0; i <= segs; i++) {
          const t = i / segs, amp = Math.sin(t * Math.PI) * (4 + 3 * Math.sin(time * 9 + i)) * scale;
          const off = Math.sin(t * 22 - time * 26 + s.id) * amp;
          ctx.lineTo(x1 + ux * len * t - uy * off, y1 + uy * len * t + ux * off);
        }
        ctx.stroke(); ctx.restore();
        // ore flowing to the ship
        for (let k = 0; k < 4; k++) {
          const t = 1 - ((time * 1.1 + k / 4 + s.id * 0.13) % 1);
          glow(x1 + (x2 - x1) * t, y1 + (y2 - y1) * t, 5 * scale + 3, oc, 0.9);
        }
        glow(x2, y2, (16 + 4 * Math.sin(time * 14)) * scale + 6, oc, 0.95);
        glow(x1, y1, 7 * scale + 3, color, 0.8);
        if (Math.random() < 0.35) {
          const ang = Math.atan2(-dy, -dx) + (Math.random() - 0.5) * 2.2, sp = 40 + Math.random() * 90;
          addParticle(ex, ey, Math.cos(ang) * sp, Math.sin(ang) * sp, 0.45, oc, 2);
        }
      }
    }
    // Beam Laser
    if (s.beam > 0 && s.w !== W_SNIPER) {
      const ex = s.x + Math.cos(s.aim) * s.beam, ey = s.y + Math.sin(s.aim) * s.beam;
      const flick = 0.8 + Math.random() * 0.25, heat = Math.min(1, (s.ch || 0) / 10);
      neonLine(SX(s.x), SY(s.y), SX(ex), SY(ey), color, (4.5 * scale + 2) * flick * (1 + 1.4 * heat), 1);
      if (heat > 0.15) neonLine(SX(s.x), SY(s.y), SX(ex), SY(ey), '#ffffff', (2 * scale + 1) * (0.5 + heat) * flick, heat); // white-hot core
      glow(SX(ex), SY(ey), (20 * flick) * scale * (1 + heat) + 8, heat > 0.6 ? '#ffffff' : color, 1);
      if (heat > 0.5 && Math.random() < heat) { const ang = Math.random() * Math.PI * 2, sp = 90 + Math.random() * 200; addParticle(ex, ey, Math.cos(ang) * sp, Math.sin(ang) * sp, 0.35, '#ffd166', 2); }
      glow(SX(s.x), SY(s.y), 10 * scale + 4, color, 0.9);
      if (Math.random() < 0.5) { const ang = Math.random() * Math.PI * 2, sp = 60 + Math.random() * 120; addParticle(ex, ey, Math.cos(ang) * sp, Math.sin(ang) * sp, 0.3, color, 2); }
    }
    if (s.w === W_SNIPER && s.ch > 0) drawSniperAim(s, color);
  }
}
// ---------- Sniper ----------
const AIM_WARN = '#ff3b5c';
const nose = (s, d) => [s.x + Math.cos(s.aim) * d, s.y + Math.sin(s.aim) * d];
// While a sniper charges everyone sees the thin aim line: it steadies and brightens, and turns warning red when full
function drawSniperAim(s, color) {
  const c = Math.min(1, s.ch / 10), full = s.ch >= 10, col = full ? AIM_WARN : color;
  const [mx, my] = nose(s, 22), gx = SX(mx), gy = SY(my);
  if (s.beam > 0) {
    const [ex, ey] = nose(s, s.beam), x2 = SX(ex), y2 = SY(ey);
    const wob = (1 - c) * 7 * Math.sin(time * 37 + s.id);
    const nx = -Math.sin(s.aim) * wob * scale, ny = Math.cos(s.aim) * wob * scale;
    ctx.save(); ctx.globalCompositeOperation = 'lighter';
    ctx.strokeStyle = col;
    ctx.globalAlpha = 0.1 + 0.2 * c; ctx.lineWidth = PIX * (full ? 4 : 2.5); strokeLine(gx, gy, x2 + nx, y2 + ny);
    ctx.globalAlpha = full ? (Math.sin(time * 30) > -0.3 ? 1 : 0.6) : 0.35 + 0.45 * c; ctx.lineWidth = PIX;
    if (!full) { ctx.setLineDash([3 + 14 * c, 6 - 4 * c]); ctx.lineDashOffset = -time * 90; }
    strokeLine(gx, gy, x2 + nx, y2 + ny);
    ctx.setLineDash([]); ctx.globalAlpha = 1;
    ctx.restore();
    ctx.fillStyle = col; ctx.fillRect(x2 + nx - PIX, y2 + ny - PIX, PIX * 2, PIX * 2);
    glow(x2 + nx, y2 + ny, (8 + 8 * c) * scale + 3, col, 0.4 + 0.5 * c);
  }
  // energy gathering at the muzzle
  glow(gx, gy, (8 + 26 * c) * scale + 2, col, 0.55 + 0.45 * c);
  if (full) { ctx.strokeStyle = '#ffffff'; ctx.lineWidth = PIX; circle(gx, gy, (13 + 3 * Math.sin(time * 24)) * scale); ctx.stroke(); }
  for (let i = 0; i < 5; i++) { // pixel motes spiralling in
    const t = (time * (1.4 + c * 2) + i / 5) % 1, a = i * 1.26 + time * 3, r = (1 - t) * (24 + 22 * c) * scale;
    ctx.fillStyle = i % 2 ? '#ffffff' : col; ctx.globalAlpha = t * (0.4 + 0.6 * c);
    ctx.fillRect(gx + Math.cos(a) * r, gy + Math.sin(a) * r, PIX, PIX);
  }
  ctx.globalAlpha = 1;
}
// Is an enemy's aim line on my ship? Returns that sniper (the most charged one).
function sniperOn(list, me) {
  let best = null;
  const mine = players.get(myId);
  for (const s of list) {
    if (s.id === myId || s.owner === myId || s.w !== W_SNIPER || !(s.ch > 0) || !(s.beam > 0) || !(s.flags & 1)) continue;
    const p = players.get(s.owner || s.id);
    if (mode === 'team' && p && mine && p.ti === mine.ti) continue;
    const dx = Math.cos(s.aim), dy = Math.sin(s.aim), rx = me.x - s.x, ry = me.y - s.y, t = rx * dx + ry * dy;
    if (t < 0 || t > s.beam + 40 || Math.abs(rx * dy - ry * dx) > 34) continue;
    if (!best || s.ch > best.ch) best = s;
  }
  return best;
}
// Big unmistakable warning over your own ship, pointing back at the shooter
function drawAimedWarning(sn, me) {
  const sx = SX(me.x), sy = SY(me.y), full = sn.ch >= 10, on = Math.sin(time * (full ? 30 : 16)) > 0;
  vignette(AIM_WARN, 0.3, 0.68, 0.18 + 0.2 * (sn.ch / 10) + (on ? 0.12 : 0));
  const r = (34 - 8 * (sn.ch / 10)) * scale + 6;
  ctx.strokeStyle = on ? '#ffffff' : AIM_WARN; ctx.lineWidth = PIX;
  for (let i = 0; i < 4; i++) { ctx.beginPath(); ctx.arc(sx, sy, r, i * Math.PI / 2 + time * 3, i * Math.PI / 2 + time * 3 + 0.7); ctx.stroke(); }
  const a = Math.atan2(sn.y - me.y, sn.x - me.x), ax = sx + Math.cos(a) * (r + 14), ay = sy + Math.sin(a) * (r + 14);
  ctx.save(); ctx.translate(ax, ay); ctx.rotate(a);
  ctx.fillStyle = on ? '#ffffff' : AIM_WARN;
  ctx.beginPath(); ctx.moveTo(10, 0); ctx.lineTo(-4, -8); ctx.lineTo(-4, 8); ctx.closePath(); ctx.fill();
  ctx.restore();
}
// charge whine for every sniper in earshot, a tick when yours is ready, a warning beep when one points at you
let myCharge = 0;
function sniperSounds(list, me) {
  let mine = 0;
  for (const s of list) {
    if (s.w !== W_SNIPER || !(s.ch > 0) || !(s.flags & 1)) continue;
    if (s.id === myId) mine = s.ch;
    SND.hold('charge', s.id, s.id === myId ? 1 : 0.55, s.x, s.y, s.ch / 10);
  }
  if (mine >= 10 && myCharge < 10) SND.play('full');
  myCharge = mine;
  const by = me && sniperOn(list, me);
  if (by) SND.play('aimed', 1, undefined, undefined, by.ch / 10);
}
// The shot itself: the harder it was charged the fatter the beam; a full one is huge
function sniperShot(x1, y1, x2, y2, owner, power, blocked) {
  const full = power >= 10, k = power / 10, color = pcolor(owner), life = full ? 0.6 : 0.22 + 0.15 * k;
  shots.push({ x1, y1, x2, y2, color, life, max: life, k, full, blocked });
  const len = Math.hypot(x2 - x1, y2 - y1), ux = (x2 - x1) / (len || 1), uy = (y2 - y1) / (len || 1);
  addParticle(x1, y1, 0, 0, 0.15, 'flash', 12 + 26 * k);
  const n = Math.round((full ? 36 : 6 + 10 * k));
  for (let i = 0; i < n; i++) {
    const t = Math.random() * len, side = (Math.random() - 0.5) * (full ? 220 : 90);
    addParticle(x1 + ux * t, y1 + uy * t, -uy * side, ux * side, 0.25 + Math.random() * 0.4, i % 3 ? color : '#ffffff', full ? 4 : 2);
  }
  if (full) {
    rings.push({ x: x1, y: y1, r0: 8, r1: 90, life: 0.35, max: 0.35, color: '#ffffff', w: 5 });
    if (!blocked) { // a bubble brings its own ending
      rings.push({ x: x2, y: y2, r0: 8, r1: 130, life: 0.45, max: 0.45, color, w: 7 });
      addParticle(x2, y2, 0, 0, 0.25, 'flash', 40);
    }
  }
  SND.shot(x1, y1, x2, y2, owner === myId, full, k);
  if (owner === myId) addShake(full ? 7 : 2 + 2 * k);
}
function drawSniperShot(b) {
  const a = b.life / b.max, x1 = SX(b.x1), y1 = SY(b.y1), x2 = SX(b.x2), y2 = SY(b.y2);
  if (!b.full) {
    neonLine(x1, y1, x2, y2, b.color, (3 + 5 * b.k) * a * (scale + 0.4) + 1, a);
  } else {
    ctx.save(); ctx.globalCompositeOperation = 'lighter'; ctx.lineCap = 'butt';
    const w = PIX * Math.max(1, Math.round(9 * a));
    ctx.strokeStyle = b.color; ctx.globalAlpha = 0.3 * a; ctx.lineWidth = w * 2.6; strokeLine(x1, y1, x2, y2);
    ctx.globalAlpha = 0.85 * Math.min(1, a * 1.5); ctx.lineWidth = w * 1.4; strokeLine(x1, y1, x2, y2);
    ctx.strokeStyle = '#ffffff'; ctx.globalAlpha = Math.min(1, a * 2); ctx.lineWidth = Math.max(PIX, w * 0.6); strokeLine(x1, y1, x2, y2);
    // pixel blocks jittering along both edges
    const len = Math.hypot(x2 - x1, y2 - y1) || 1, ux = (x2 - x1) / len, uy = (y2 - y1) / len;
    ctx.fillStyle = '#ffffff'; ctx.globalAlpha = a;
    for (let d = (time * 900) % 26; d < len; d += 26) {
      const off = (Math.random() < 0.5 ? -1 : 1) * (w * 0.9 + Math.random() * 6);
      ctx.fillRect(x1 + ux * d - uy * off, y1 + uy * d + ux * off, PIX * 2, PIX * 2);
    }
    ctx.restore();
  }
  if (!b.blocked) glow(x2, y2, (b.full ? 60 : 24) * a * scale + 6, b.color, a);
  glow(x1, y1, (b.full ? 40 : 16) * a * scale + 4, b.color, a);
}
function drawDrones(list) {
  for (const s of list) {
    if (!(s.flags & 1) || s.w !== W_DRONES || !s.dn) continue;
    const p = players.get(s.owner || s.id), color = p ? p.color : '#ffffff';
    const n = s.dn & 7, alive = s.dn >> 3;
    const st = srvClock.st + (performance.now() - srvClock.at) / 1000 - (s.id === myId ? 0 : 0.11);
    for (let i = 0; i < n; i++) {
      if (!(alive & (1 << i))) continue; // wrecked, rebuilding
      const a = st * 2.2 + i * Math.PI * 2 / n;
      const x = SX(s.x + Math.cos(a) * 46), y = SY(s.y + Math.sin(a) * 46), r = 5 * scale + 2;
      glow(x, y, r * 3, color, 0.6);
      ctx.save(); ctx.translate(x, y); ctx.rotate(a + Math.PI / 2);
      ctx.fillStyle = '#0b1020'; ctx.strokeStyle = color; ctx.lineWidth = 1.5;
      ctx.beginPath(); ctx.moveTo(0, -r * 1.3); ctx.lineTo(r, 0); ctx.lineTo(0, r * 1.3); ctx.lineTo(-r, 0); ctx.closePath();
      ctx.fill(); ctx.stroke();
      ctx.fillStyle = '#ffffff'; ctx.fillRect(-1, -1, 2, 2);
      ctx.restore();
    }
  }
}
function drawShots(dt) {
  shots = shots.filter(b => (b.life -= dt) > 0);
  for (const b of shots) drawSniperShot(b);
}
function drawFxExtras(dt) {
  // shockwaves
  rings = rings.filter(r => (r.life -= dt) > 0);
  ctx.save(); ctx.globalCompositeOperation = 'lighter';
  for (const r of rings) {
    const t = 1 - r.life / r.max, rad = (r.r0 + (r.r1 - r.r0) * t) * scale;
    ctx.globalAlpha = r.life / r.max; ctx.strokeStyle = r.color; ctx.lineWidth = r.w * (1 - t) + 1;
    circle(SX(r.x), SY(r.y), Math.max(1, rad)); ctx.stroke();
  }
  ctx.restore();
  // chain lightning
  arcs = arcs.filter(a => (a.life -= dt) > 0);
  for (const a of arcs) {
    const k = a.life / a.max;
    for (let i = 0; i + 1 < a.pts.length; i++) {
      const [x1, y1] = a.pts[i], [x2, y2] = a.pts[i + 1];
      const pts = [[SX(x1), SY(y1)]], n = 7, len = Math.hypot(x2 - x1, y2 - y1) || 1;
      for (let j = 1; j < n; j++) {
        const t = j / n, off = (Math.random() - 0.5) * 26 * scale;
        pts.push([SX(x1 + (x2 - x1) * t - (y2 - y1) / len * off), SY(y1 + (y2 - y1) * t + (x2 - x1) / len * off)]);
      }
      pts.push([SX(x2), SY(y2)]);
      for (let j = 0; j + 1 < pts.length; j++) neonLine(pts[j][0], pts[j][1], pts[j + 1][0], pts[j + 1][1], '#7fd4ff', 2.4 * scale + 1, k);
      glow(SX(x2), SY(y2), 16 * scale + 5, '#7fd4ff', k);
    }
  }
}
function drawHitFeedback(dt) {
  hitMarks = hitMarks.filter(h => (h.life -= dt) > 0);
  for (const h of hitMarks) {
    const x = SX(h.x), y = SY(h.y), z = 7 + (1 - h.life / 0.22) * 4;
    if (underBanner(x, y)) continue;
    ctx.strokeStyle = h.hull ? '#ff5d5d' : '#ffffff'; ctx.lineWidth = 2.5; ctx.globalAlpha = Math.min(1, h.life * 6);
    for (const [sx, sy] of [[1, 1], [1, -1], [-1, 1], [-1, -1]]) strokeLine(x + sx * z * 0.5, y + sy * z * 0.5, x + sx * z * 1.3, y + sy * z * 1.3);
  }
  ctx.globalAlpha = 1;
  dmgNums = dmgNums.filter(d => (d.life -= dt) > 0);
  ctx.textAlign = 'center';
  for (const d of dmgNums) {
    d.age += dt; d.rise += 40 * dt;
    const pop = d.age < 0.1 ? 1.35 - d.age * 3.5 : 1;
    ctx.globalAlpha = Math.min(1, d.life * 2.5);
    ctx.font = `700 ${Math.round(15 * pop)}px "Silkscreen", monospace`;
    ctx.lineWidth = 3; ctx.strokeStyle = 'rgba(5,7,13,0.9)';
    const t = String(Math.round(d.amt)), x = SX(d.x) + 18, y = SY(d.y) - 22 - d.rise;
    if (underBanner(x, y)) continue;
    ctx.strokeText(t, x, y); ctx.fillStyle = d.hull ? '#ffb15a' : '#9fe8ff'; ctx.fillText(t, x, y);
  }
  ctx.globalAlpha = 1;
}
function drawScreenEffects(dt) {
  hurt = Math.max(0, hurt - dt * 1.6);
  let a = hurt;
  if (info && info.al) {
    const hf = info.h / info.mh;
    if (hf < 0.35) {
      const k = 1 - hf / 0.35, beat = Math.pow(0.5 + 0.5 * Math.sin(time * (5 + 6 * k)), 3);
      a = Math.max(a, (0.12 + 0.3 * beat) * (0.5 + 0.5 * k));
    }
  }
  if (a > 0.01) vignette('#ff1e1e', 0.32, 0.7, a);
}
function updateParticles(dt) {
  let n = 0;
  for (let i = 0; i < particles.length; i++) {
    const p = particles[i];
    p.life -= dt;
    if (p.life <= 0) continue;
    p.x += p.vx * dt; p.y += p.vy * dt; p.vx *= 0.96; p.vy *= 0.96;
    particles[n++] = p;
  }
  particles.length = n;
  for (const f of floaters) { f.life -= dt; f.y -= 30 * dt; }
  floaters = floaters.filter(f => f.life > 0);
}
function drawParticles() {
  for (const p of particles) {
    if (!onScreen(p.x, p.y, 40)) continue;
    const a = p.life / p.max;
    if (p.color === 'flash') {
      ctx.globalAlpha = a * 0.8; ctx.fillStyle = '#fff2c4';
      circle(SX(p.x), SY(p.y), p.size * scale * (1.5 - a)); ctx.fill();
    } else if (p.block) { // chunky pixel fire: shrinks as it burns out
      const z = PIX * Math.max(1, Math.round(p.block * Math.min(1, a * 1.6)));
      ctx.globalAlpha = 1; ctx.fillStyle = p.color; ctx.fillRect(SX(p.x) - z / 2, SY(p.y) - z / 2, z, z);
    } else if (p.bubble) {
      ctx.globalAlpha = a; ctx.strokeStyle = p.color; ctx.lineWidth = PIX; circle(SX(p.x), SY(p.y), p.bubble * scale * (2 - a) + PIX); ctx.stroke();
    } else if (p.chunk) {
      p.rot += p.vr * 0.016;
      ctx.globalAlpha = Math.min(1, a * 2);
      ctx.save(); ctx.translate(SX(p.x), SY(p.y)); ctx.rotate(p.rot); ctx.imageSmoothingEnabled = false;
      ctx.drawImage(shipSprite(p.color), p.cx + 3, p.cy + 4, 6, 5, -3 * PIX, -2.5 * PIX, 6 * PIX, 5 * PIX);
      ctx.restore();
    } else if (p.shard) {
      p.rot += p.vr * 0.016;
      ctx.globalAlpha = Math.min(1, a * 1.5); ctx.fillStyle = p.color;
      ctx.save(); ctx.translate(SX(p.x), SY(p.y)); ctx.rotate(p.rot);
      const z = p.size * scale + 1;
      ctx.beginPath(); ctx.moveTo(z, 0); ctx.lineTo(-z * 0.6, z * 0.5); ctx.lineTo(-z * 0.4, -z * 0.6); ctx.closePath(); ctx.fill();
      ctx.restore();
    } else if (p.smoke) {
      ctx.globalAlpha = a * 0.8; ctx.fillStyle = p.color;
      circle(SX(p.x), SY(p.y), (p.size + (1 - a) * 22) * scale + 2); ctx.fill();
    } else {
      ctx.globalAlpha = a; ctx.fillStyle = p.color;
      ctx.fillRect(SX(p.x) - p.size / 2, SY(p.y) - p.size / 2, p.size, p.size);
    }
  }
  ctx.globalAlpha = 1;
  ctx.textAlign = 'center';
  for (const f of floaters) {
    if (underBanner(SX(f.x), SY(f.y))) continue;
    ctx.globalAlpha = Math.min(1, f.life / f.max * 2);
    ctx.font = `700 ${f.size}px "Silkscreen", monospace`;
    ctx.lineWidth = 3; ctx.strokeStyle = 'rgba(5,7,13,0.8)';
    ctx.strokeText(f.text, SX(f.x), SY(f.y)); ctx.fillStyle = f.color; ctx.fillText(f.text, SX(f.x), SY(f.y));
  }
  ctx.globalAlpha = 1;
}

// ---------- Ship extras ----------
let emotes = new Map(), trails = new Map(), shipHp = new Map();
let killMarks = [];
// Boost trail: a fat tapering ribbon behind a boosting ship
function drawTrail(s, color) {
  if (lowQ) return;
  let t = trails.get(s.id);
  const on = (s.flags & 4) && !(s.flags & 32);
  if (!t) { if (!on) return; trails.set(s.id, t = []); }
  if (on) t.push({ x: s.x - Math.cos(s.angle) * 14, y: s.y - Math.sin(s.angle) * 14, at: time });
  while (t.length && (time - t[0].at > 0.26 || Math.hypot(t[0].x - s.x, t[0].y - s.y) > 260)) t.shift();
  if (!t.length) { trails.delete(s.id); return; }
  ctx.save(); ctx.globalCompositeOperation = 'lighter'; ctx.lineCap = 'round';
  const over = s.flags & 256;
  for (let i = 1; i < t.length; i++) {
    const k = 1 - (time - t[i].at) / 0.26, a = t[i - 1], b = t[i];
    ctx.globalAlpha = 0.45 * k; ctx.strokeStyle = over ? '#ffd166' : color; ctx.lineWidth = 15 * k * scale + 1; strokeLine(SX(a.x), SY(a.y), SX(b.x), SY(b.y));
    ctx.globalAlpha = 0.85 * k; ctx.strokeStyle = '#c4fdff'; ctx.lineWidth = 5 * k * scale + 1; ctx.stroke();
  }
  ctx.restore();
  if (on && Math.random() < 0.5) addParticle(s.x - Math.cos(s.angle) * 18, s.y - Math.sin(s.angle) * 18, (Math.random() - 0.5) * 80, (Math.random() - 0.5) * 80, 0.3, '#7df9ff', 0, { block: 2 });
}
// white copy of the ship sprite, for the flash when it takes a hit
function flashShip(s, sx, sy) {
  const hp = s.hull + s.shield, h = shipHp.get(s.id);
  if (!h) { shipHp.set(s.id, { hp, until: 0 }); return; }
  if (hp < h.hp) h.until = time + 0.09;
  h.hp = hp;
  if (time < h.until) drawShipSprite('#ffffff', sx, sy, s.angle, 0.75);
}
// ---------- Bubble shield: round pixel glass, light from the top left (look shared with the pickup, see team/CONTRACTS.md) ----------
const GLASS = { ink: '#191320', lit: '#d8fff2', rim: '#86c9a4', dark: '#2f6f73', gloss: '#fffaf0' };
const BUB_R = 13; // game pixels: ships are a fixed 25 px sprite, so this always just clears the hull
const BUB_WOBBLE = [[13, 13], [14, 12], [13, 13], [12, 14]], BUB_GROW = [[5, 5], [10, 9], [16, 14], [13, 16], [14, 12]], BUB_STEP = 0.06;
const stillPlease = window.matchMedia ? matchMedia('(prefers-reduced-motion: reduce)') : { matches: false };
function bakeSprite(key, half, paint) { // drawn once on a small canvas, then only stamped
  let c = sprites.get(key);
  if (c) return c;
  c = document.createElement('canvas'); c.width = c.height = half * 2 + 1;
  const g = c.getContext('2d');
  paint((x, y, col, w = 1, h = 1) => { g.fillStyle = col; g.fillRect(x + half, y + half, w, h); });
  sprites.set(key, c);
  return c;
}
function bubbleSprite(rx, ry, hit) {
  return bakeSprite('bub' + rx + '_' + ry + (hit ? 'h' : ''), Math.max(rx, ry) + 2, px => {
    const inside = (x, y, k = 0) => (x / (rx + 0.4 - k)) ** 2 + (y / (ry + 0.4 - k)) ** 2 <= 1;
    const edge = (x, y, k) => !inside(x + 1, y, k) || !inside(x - 1, y, k) || !inside(x, y + 1, k) || !inside(x, y - 1, k);
    for (let y = -ry - 1; y <= ry + 1; y++) for (let x = -rx - 1; x <= rx + 1; x++) {
      const side = x / rx + y / ry; // below 0 faces the light
      if (!inside(x, y)) { if (inside(x + 1, y) || inside(x - 1, y) || inside(x, y + 1) || inside(x, y - 1)) px(x, y, GLASS.ink); }
      else if (edge(x, y, 0)) px(x, y, hit || side < -0.75 ? GLASS[hit ? 'gloss' : 'lit'] : GLASS.rim);
      else if (hit) px(x, y, edge(x, y, 1) ? GLASS.gloss : 'rgba(216,255,242,0.6)');
      else if (edge(x, y, 1)) px(x, y, side < -0.75 || (side > 1.15 && side < 1.38) ? GLASS.rim : GLASS.dark);
      else px(x, y, 'rgba(134,201,164,0.13)');
    }
    if (hit || rx < 9) return;
    const gx = -Math.round(rx * 0.62), gy = -Math.round(ry * 0.62); // bent gloss streak and its loose dot
    px(gx + 1, gy - 1, GLASS.gloss, 4, 2); px(gx - 1, gy + 1, GLASS.gloss, 2, 3); px(gx, gy, GLASS.gloss, 2, 2); px(gx - 1, gy + 6, GLASS.gloss, 1, 2);
  });
}
// one frame of the burst: the rim in pieces, flying out and wearing down
function burstSprite(r, left, n) {
  return bakeSprite('burst' + r + '_' + n, r + 3, px => {
    const dots = new Map();
    for (let i = 0; i < n; i++) {
      const mid = (i + (i % 3) * 0.12) / n * Math.PI * 2, half = Math.PI / n * left * (i % 2 ? 0.7 : 1), rr = r - (i % 3);
      for (let a = -half; a <= half; a += 0.5 / r) for (let k = 0; k < (left > 0.4 ? 2 : 1); k++)
        dots.set(Math.round(Math.cos(mid + a) * (rr - k)) + ',' + Math.round(Math.sin(mid + a) * (rr - k)), k);
    }
    const all = [...dots].map(([p, k]) => [...p.split(',').map(Number), k]);
    for (const [x, y] of all) px(x - 1, y - 1, GLASS.ink, 3, 3);
    for (const [x, y, k] of all) px(x, y, k ? GLASS.rim : x + y < 0 ? GLASS.gloss : GLASS.lit);
  });
}
const snapPx = v => Math.round(v / PIX) * PIX;
function stamp(spr, sx, sy) {
  const w = spr.width * PIX;
  ctx.imageSmoothingEnabled = false; ctx.globalAlpha = 1;
  ctx.drawImage(spr, snapPx(sx) - (spr.width >> 1) * PIX, snapPx(sy) - (spr.width >> 1) * PIX, w, w);
}
let bubbles = new Map(); // ship id -> { on, last: when it was last drawn, t: when the bubble started growing }
let pops = [];
function drawShipBubble(s, sx, sy, isMe) {
  const up = !!(s.flags & 128) && !pops.some(p => p.id === s.id && time - p.t < 0.3); // others are drawn a moment behind: never a bubble after its pop
  let b = bubbles.get(s.id);
  if (!b) bubbles.set(s.id, b = { on: up, last: time, t: -9 });
  if (up && !b.on && time - b.last < 0.3) { // got it just now (not: flew into view with one)
    b.t = time;
    if (isMe) SND.play('bubbleUp', 1);
    for (let i = 0; i < 8; i++) { const a = i / 8 * 6.28 + 0.4; addParticle(s.x, s.y, Math.cos(a) * 190 + s.vx, Math.sin(a) * 190 + s.vy, 0.3, i % 2 ? GLASS.rim : GLASS.lit, 0, { block: 2 }); }
  }
  b.on = up; b.last = time;
  if (!up) return;
  const grow = Math.floor((time - b.t) / BUB_STEP);
  const [rx, ry] = BUB_GROW[grow] || BUB_WOBBLE[stillPlease.matches ? 0 : Math.floor(time * 5 + s.id) & 3];
  stamp(bubbleSprite(rx, ry), sx, sy);
}
// The pop. Ordinary hit: 5 frames of 60 ms. Full sniper shot: 100 ms frozen white, then 6 frames of 80 ms, and the shot shatters back.
const POP_SMALL = [[16, 0.8], [19, 0.6], [22, 0.4], [24, 0.2]], POP_BIG = [[17, 0.85], [23, 0.7], [28, 0.55], [32, 0.42], [35, 0.28], [37, 0.14]];
const SPLINTERS = [-2.75, -2.2, -1.7, 1.7, 2.2, 2.75], SPLINTER_AT = [[3, 20], [12, 34], [26, 46], [40, 54], [50, 58]];
setTimeout(() => { // draw every frame ahead of time, while the menu is up, so the first pop never stutters
  for (const [x, y] of BUB_WOBBLE.concat(BUB_GROW)) bubbleSprite(x, y);
  for (const f of [0, 2, -2]) bubbleSprite(BUB_R - f, BUB_R + f, true);
  for (const f of POP_SMALL) burstSprite(f[0], f[1], 8);
  for (const f of POP_BIG) burstSprite(f[0], f[1], 10);
}, 1000);
function startPop(p) {
  p.t = time;
  const mine = p.id === myId || p.att === myId, a0 = p.dir === undefined ? 0 : p.dir + Math.PI;
  SND.play('bubblePop', 1.4, p.x, p.y, p.big ? 1 : 0); // Sound's file leans on the last argument: 1 = it stopped a full sniper shot
  for (let i = 0, n = p.big ? 26 : 14; i < n; i++) {
    const back = p.big && i % 2, a = back ? a0 + (Math.random() - 0.5) * 2.4 : Math.random() * 6.28, sp = (p.big ? 170 : 110) + Math.random() * 170;
    addParticle(p.x + Math.cos(a) * 26, p.y + Math.sin(a) * 26, Math.cos(a) * sp, Math.sin(a) * sp, 0.35 + Math.random() * 0.4, back ? p.color : i % 3 ? GLASS.rim : GLASS.lit, 0, { block: 2 + (i % 2) });
  }
  if (p.big) {
    const word = STRINGS.world.blocked;
    if (word) floaters.push({ x: p.x, y: p.y - 82, text: word, life: 1.1, max: 1.1, color: GLASS.lit, size: 20 });
    if (p.shot) { p.shot.x2 = p.x - Math.cos(p.dir) * 34; p.shot.y2 = p.y - Math.sin(p.dir) * 34; p.shot.life = p.shot.max = 0.3; } // the beam ends on the glass
  }
  if (mine) { addShake(p.big ? 8 : 5); hitStop = p.big ? 0.1 : 0.07; if (p.big) punch = 1; }
}
function drawBubblePops(list) {
  if (!pops.length) return;
  for (const p of pops) {
    const s = list.find(o => o.id === p.id && (o.flags & 1));
    if (s) { p.x = s.x; p.y = s.y; } // the pop sits on the ship you see, not where the server had it
    if (p.t < 0) startPop(p);
    if (!onScreen(p.x, p.y, 90)) continue;
    const sx = SX(p.x), sy = SY(p.y), age = time - p.t, hold = p.big ? 0.1 : BUB_STEP, step = p.big ? 0.08 : BUB_STEP, n = Math.floor((age - hold) / step);
    if (age < hold) { // dented on the side it was hit
      const flat = p.dir === undefined ? 0 : Math.abs(Math.cos(p.dir)) > 0.7 ? 1 : -1;
      stamp(bubbleSprite(BUB_R - flat * 2, BUB_R + flat * 2, true), sx, sy);
    } else { const f = (p.big ? POP_BIG : POP_SMALL)[n]; if (f) stamp(burstSprite(f[0], f[1], p.big ? 10 : 8), sx, sy); }
    if (!p.big) continue;
    const cx = sx - Math.cos(p.dir) * BUB_R * PIX, cy = sy - Math.sin(p.dir) * BUB_R * PIX;
    if (n < 1) for (const [w, h] of n < 0 ? [[13, 3], [3, 13], [7, 7]] : [[17, 1], [1, 17], [3, 3]]) { // impact star on the glass
      ctx.fillStyle = GLASS.gloss; ctx.fillRect(snapPx(cx) - (w >> 1) * PIX, snapPx(cy) - (h >> 1) * PIX, w * PIX, h * PIX);
    }
    const seg = SPLINTER_AT[n];
    if (seg) SPLINTERS.forEach((off, i) => { // the beam breaks into splinters that fly back at the shooter
      const a = p.dir + off, reach = i % 2 ? 1 : 0.75, z = n < 3 ? 2 : 1;
      ctx.fillStyle = i % 2 ? p.color : GLASS.gloss;
      for (let d = seg[0] * reach; d < seg[1] * reach; d += n < 2 ? z : z * 2) ctx.fillRect(snapPx(cx + Math.cos(a) * d * PIX), snapPx(cy + Math.sin(a) * d * PIX), z * PIX, z * PIX);
    });
  }
  pops = pops.filter(p => time - p.t < 0.6);
}
function drawShipExtras(s, sx, sy, isMe) {
  if (s.flags & 256) { // overcharge: gold sparks circling the hull
    glow(sx, sy, 40 * scale + 6, '#ffd166', 0.45);
    ctx.fillStyle = '#ffe9a8';
    for (let i = 0; i < 6; i++) {
      const a = time * 7 + i * Math.PI / 3, r = (25 + 7 * Math.sin(time * 13 + i * 2)) * scale + 3;
      ctx.fillRect(sx + Math.cos(a) * r - PIX, sy + Math.sin(a) * r - PIX, PIX * 2, PIX);
    }
  }
  drawShipBubble(s, sx, sy, isMe);
  // badly damaged ships trail smoke and sparks
  const hull = isMe && info ? 100 * info.h / info.mh : s.hull;
  if (hull < 35 && Math.random() < 0.25) {
    addParticle(s.x, s.y, (Math.random() - 0.5) * 30, (Math.random() - 0.5) * 30, 0.7, 'rgba(120,120,135,0.35)', 3, { smoke: true });
    if (Math.random() < 0.4) addParticle(s.x, s.y, (Math.random() - 0.5) * 140, (Math.random() - 0.5) * 140, 0.3, '#ff9f43', 0, { block: 2 });
  }
  // your own boost ran dry: the engine coughs
  if (isMe && me && me.bl && Math.random() < 0.18) {
    const bx = s.x - Math.cos(s.angle) * 17, by = s.y - Math.sin(s.angle) * 17;
    addParticle(bx, by, -Math.cos(s.angle) * 50 + (Math.random() - 0.5) * 60, -Math.sin(s.angle) * 50 + (Math.random() - 0.5) * 60, 0.45, 'rgba(160,165,190,0.45)', 2, { smoke: true });
    addParticle(bx, by, (Math.random() - 0.5) * 90, (Math.random() - 0.5) * 90, 0.2, '#ff9f43', 0, { block: 1 });
  }
}
// Quick chat bubbles are drawn after all ships and tags, stacked above whatever name tag is in the way
let emoteQueue = [];
function drawEmotes() {
  for (const [id, sx, sy] of emoteQueue) drawEmote(id, sx, sy);
  emoteQueue = [];
}
function drawEmote(id, sx, sy) {
  const m = emotes.get(id);
  if (!m || time > m.until) return;
  const text = STRINGS.emotes[m.e];
  if (!text) return;
  const pop = Math.min(1, (2.6 - (m.until - time)) * 9);
  ctx.font = '400 14px "Jersey 10", monospace';
  const w = ctx.measureText(text).width + 14, h = 20 * pop, x = Math.round(sx - w / 2), z = typeof HZ === 'number' ? HZ : 1;
  let base = sy;
  for (let n = 0; n < 6; n++) {
    const t = tags.find(o => Math.abs(o.x - sx) < o.w + w / 2 * z && o.y - 12 * z < base - 3 && o.y + 6 * z > base - (h + 8) * z);
    if (!t) break;
    base = t.y - 14 * z;
  }
  const y = Math.round(base - h - 8);
  tags.push({ x: sx, y: base - (h - 8) * z, w: w / 2 * z });
  ctx.save(); ctx.translate(sx, base); ctx.scale(z, z); ctx.translate(-sx, -base); // the whole bubble grows together
  ctx.globalAlpha = Math.min(1, (m.until - time) * 3);
  ctx.fillStyle = '#0c0a26'; ctx.fillRect(x - 2, y, w + 4, h); ctx.fillRect(x, y - 2, w, h + 4);
  ctx.fillStyle = '#f2fdff'; ctx.fillRect(x, y, w, h); ctx.fillRect(sx - 4, y + h, 8, 3); ctx.fillRect(sx - 2, y + h + 3, 4, 3);
  if (pop >= 1) { ctx.fillStyle = '#0c0a26'; ctx.textAlign = 'center'; ctx.fillText(text, sx, y + 15); }
  ctx.restore(); // also resets the alpha
}
// skull popping up where your victim died
function drawKillMarks(dt) {
  killMarks = killMarks.filter(m => (m.life -= dt) > 0);
  for (const m of killMarks) {
    const t = 0.9 - m.life, z = PIX * (t < 0.1 ? 4 : 3), rows = ICONS.skull, w = rows[0].length * z;
    const x = Math.round((SX(m.x) - w / 2) / PIX) * PIX, y = Math.round((SY(m.y) - 30 - t * 30) / PIX) * PIX;
    if (underBanner(x + w / 2, y)) continue;
    ctx.globalAlpha = Math.min(1, m.life * 3);
    drawIcon('skull', x + PIX, y + PIX, z, '#0c0a26'); drawIcon('skull', x, y, z, '#ff5c7a');
    ctx.globalAlpha = 1;
  }
}

// ---------- Mines, ricochet disc, harpoon ----------
let pjBorn = new Map(), discs = new Map(), tethers = new Map();
let mineTrips = [], heistT = 0;
function born(id) {
  let t = pjBorn.get(id);
  if (t === undefined) { pjBorn.set(id, t = time); if (pjBorn.size > 200) pjBorn.delete(pjBorn.keys().next().value); }
  return t;
}
const friendly = owner => owner === myId || (mode === 'team' && players.get(owner) && players.get(myId) && players.get(owner).ti === players.get(myId).ti);
// Numbers mirror WEAPONS.mines in server/config.js
const MINE_ARM = 0.7, MINE_TRIGGER = 100, MINE_FUSE = 0.4, MINE_BLAST = 140;
// A mine: dim while arming, then a blinking light. Enemy mines show their danger circle.
function drawMine(id, x, y, owner, color) {
  const sx = SX(x), sy = SY(y), armed = time - born(id) >= MINE_ARM, mine = friendly(owner), z = 9 * scale + 3;
  const blink = armed && (time * 2.4 + id * 0.37) % 1 < 0.3;
  if (armed && !mine) {
    ctx.fillStyle = 'rgba(255,59,92,0.11)'; circle(sx, sy, MINE_TRIGGER * scale); ctx.fill();
    ctx.strokeStyle = blink ? 'rgba(255,110,110,1)' : 'rgba(255,80,100,0.75)'; ctx.lineWidth = PIX; ctx.setLineDash([6, 8]); ctx.lineDashOffset = time * 14;
    circle(sx, sy, MINE_TRIGGER * scale); ctx.stroke(); ctx.setLineDash([]);
  }
  ctx.fillStyle = color; // four prongs in the owner's color
  ctx.fillRect(sx - PIX / 2, sy - z - PIX * 2, PIX, PIX * 2); ctx.fillRect(sx - PIX / 2, sy + z, PIX, PIX * 2);
  ctx.fillRect(sx - z - PIX * 2, sy - PIX / 2, PIX * 2, PIX); ctx.fillRect(sx + z, sy - PIX / 2, PIX * 2, PIX);
  ctx.fillStyle = '#191320'; ctx.strokeStyle = color; ctx.lineWidth = PIX; circle(sx, sy, z); ctx.fill(); ctx.stroke();
  if (blink) glow(sx, sy, z * 2.6, mine ? color : '#ff3b5c', 0.9);
  ctx.fillStyle = !armed ? '#ffd166' : blink ? '#ffffff' : '#7a2038';
  ctx.fillRect(sx - PIX, sy - PIX, PIX * 2, PIX * 2);
  if (!armed) { ctx.strokeStyle = '#ffd166'; ctx.beginPath(); ctx.arc(sx, sy, z + PIX * 2, -1.57, -1.57 + 6.28 * (time - born(id)) / MINE_ARM); ctx.stroke(); }
  else if (blink && !mine && Math.hypot(x - cam.x, y - cam.y) < 420) SND.play('mineTick', 0.6, x, y);
}
function drawTraps() { // triggered mines: a quick flashing fuse
  mineTrips = mineTrips.filter(m => time < m.until);
  for (const m of mineTrips) {
    const k = Math.max(0, Math.min(1, 1 - (m.until - time) / (m.dur || MINE_FUSE))), on = Math.sin(time * 60) > 0, sx = SX(m.x), sy = SY(m.y), r = (m.r || MINE_BLAST) * scale;
    ctx.fillStyle = on ? 'rgba(255,59,92,0.28)' : 'rgba(255,200,80,0.16)'; circle(sx, sy, r); ctx.fill();
    ctx.strokeStyle = '#ffffff'; ctx.lineWidth = PIX * 2; circle(sx, sy, r); ctx.stroke();
    ctx.fillStyle = 'rgba(255,255,255,0.3)'; circle(sx, sy, r * k); ctx.fill();
  }
}
// Spinning disc; runs hotter with every bounce
const DISC_HEAT = [null, '#ffd166', '#ff9f43', '#ff5d3d', '#ffffff'];
function drawDisc(id, x, y, color) {
  let d = discs.get(id);
  if (!d) { discs.set(id, d = { n: 0, x, y }); if (discs.size > 60) discs.delete(discs.keys().next().value); }
  const col = DISC_HEAT[Math.min(4, d.n)] || color, sx = SX(x), sy = SY(y), z = (11 + d.n * 1.5) * scale + 3;
  if (Math.hypot(x - d.x, y - d.y) > 4) { neonLine(sx, sy, SX(d.x), SY(d.y), col, 3 * scale + 1 + d.n * 0.5, 0.6); }
  d.x += (x - d.x) * 0.35; d.y += (y - d.y) * 0.35;
  glow(sx, sy, z * 2.2, col, 0.55 + d.n * 0.1);
  ctx.save(); ctx.translate(sx, sy); ctx.rotate(time * (16 + d.n * 5));
  ctx.fillStyle = col; ctx.beginPath();
  for (let i = 0; i < 8; i++) { const a = i * Math.PI / 4, r = i % 2 ? z * 0.6 : z; ctx.lineTo(Math.cos(a) * r, Math.sin(a) * r); }
  ctx.closePath(); ctx.fill();
  ctx.fillStyle = '#0c0a26'; ctx.fillRect(-PIX, -PIX, PIX * 2, PIX * 2);
  ctx.restore();
}
// a chain of square links between two screen points; gold beads run back along it while cargo is being siphoned
function chain(x1, y1, x2, y2, color, siphon) {
  const len = Math.hypot(x2 - x1, y2 - y1), n = Math.min(80, Math.floor(len / (PIX * 3)));
  for (let i = 0; i <= n; i++) {
    const t = n ? i / n : 0;
    ctx.fillStyle = i % 2 ? '#c3cad4' : color;
    ctx.fillRect(Math.round((x1 + (x2 - x1) * t) / PIX) * PIX, Math.round((y1 + (y2 - y1) * t) / PIX) * PIX, PIX * (i % 2 ? 1 : 2), PIX * (i % 2 ? 1 : 2));
  }
  if (siphon) for (let k = 0; k < 4; k++) { const t = 1 - (time * 1.6 + k / 4) % 1; glow(x1 + (x2 - x1) * t, y1 + (y2 - y1) * t, 7 * scale + 4, '#ffd166', 1); }
}
function drawHook(id, x, y, ang, owner, color, list) {
  const sx = SX(x), sy = SY(y), o = list && list.find(s => s.id === owner && (s.flags & 1)), z = 8 * scale + 3;
  if (o) chain(SX(o.x), SY(o.y), sx, sy, color, false);
  ctx.save(); ctx.translate(sx, sy); ctx.rotate(ang);
  ctx.strokeStyle = '#e8eefc'; ctx.lineWidth = PIX * 1.5;
  ctx.beginPath(); ctx.moveTo(-z * 0.4, -z); ctx.lineTo(z, 0); ctx.lineTo(-z * 0.4, z); ctx.moveTo(z, 0); ctx.lineTo(-z, 0); ctx.stroke();
  ctx.restore();
}
function drawTethers(list) {
  for (const [owner, target] of tethers) {
    const a = list.find(s => s.id === owner && (s.flags & 1)), b = list.find(s => s.id === target && (s.flags & 1));
    if (!a || !b) continue;
    const x2 = SX(b.x), y2 = SY(b.y), col = pcolor(owner);
    chain(SX(a.x), SY(a.y), x2, y2, col, true);
    ctx.strokeStyle = col; ctx.lineWidth = PIX; circle(x2, y2, (20 + 3 * Math.sin(time * 18)) * scale + 3); ctx.stroke();
  }
}
// ---------- Streaks ----------
function drawOnFire(s, sx, sy) { // a tail of flame strictly behind the engines: the hull and nose stay clear
  const c = Math.cos(s.angle), n = Math.sin(s.angle);
  glow(sx - c * 30 * scale, sy - n * 30 * scale, 18 * scale + 4, '#ff7a2f', 0.4);
  for (let i = 0; i < 2; i++) if (Math.random() < 0.55) {
    const back = 24 + Math.random() * 6, side = (Math.random() - 0.5) * 12, v = 60 + Math.random() * 70;
    addParticle(s.x - c * back - n * side, s.y - n * back + c * side, -c * v + (Math.random() - 0.5) * 24, -n * v + (Math.random() - 0.5) * 24,
      0.22 + Math.random() * 0.22, Math.random() < 0.5 ? '#ffd166' : '#ff5d3d', 0, { block: 2 + (Math.random() < 0.3) });
  }
}
function drawWanted(sx, sy) { // pulsing gold target around a wanted pilot
  const r = (38 + 4 * Math.sin(time * 6)) * scale + 6, l = PIX * 4;
  ctx.fillStyle = Math.sin(time * 9) > 0 ? '#ffd166' : '#ff5c7a';
  for (const [dx, dy] of [[0, -1], [0, 1], [-1, 0], [1, 0]]) ctx.fillRect(sx + dx * r - (dx ? l / 2 : PIX), sy + dy * r - (dy ? l / 2 : PIX), dx ? l : PIX * 2, dy ? l : PIX * 2);
}
// ---------- Alien Mothership ----------
let boss = { x: 0, y: 0, at: -9 }, bossTells = [];
function mothershipSprite() {
  let c = sprites.get('boss');
  if (c) return c;
  const w = 61, h = 41;
  c = document.createElement('canvas'); c.width = w; c.height = h;
  const g = c.getContext('2d');
  const ell = (x, y, cx, cy, rx, ry) => ((x - cx) / rx) ** 2 + ((y - cy) / ry) ** 2;
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
    const hull = ell(x, y, 30, 23, 30, 14), dome = ell(x, y, 30, 14, 14, 13), belly = ell(x, y, 30, 29, 17, 10);
    let col = null;
    if (belly <= 1) col = belly > 0.82 ? '#0c0a26' : '#2a1f46';
    if (hull <= 1) col = hull > 0.88 ? '#0c0a26' : y < 20 ? '#8a7cc0' : y < 25 ? '#5a4a8e' : '#3a2f66';
    if (dome <= 1 && y < 22) col = dome > 0.8 ? '#0c0a26' : ell(x, y, 26, 9, 5, 4) <= 1 ? '#e6fff4' : '#3ee8a0';
    if (hull <= 0.86 && (y === 22 || (y > 24 && (x % 8 === 2)))) col = '#1d1840';
    if (col) { g.fillStyle = col; g.fillRect(x, y, 1, 1); }
  }
  sprites.set('boss', c);
  return c;
}
function drawMothership(x, y, hull) {
  boss = { x, y, at: time };
  const k = scale, sx = SX(x), sy = SY(y) + Math.sin(time * 1.4) * 4 * k;
  const w = 190 * k, h = w * 41 / 61;
  glow(sx, sy + 26 * k, 130 * k, '#3ee8a0', 0.28);
  ctx.save(); ctx.imageSmoothingEnabled = false; ctx.drawImage(mothershipSprite(), sx - w / 2, sy - h / 2, w, h); ctx.restore();
  for (let i = 0; i < 9; i++) { // running lights round the rim
    const a = i / 9 * Math.PI, lit = (i + Math.floor(time * 8)) % 3 === 0;
    ctx.fillStyle = lit ? '#ffd166' : '#ff5c7a';
    ctx.fillRect(sx - Math.cos(a) * 84 * k - PIX, sy + 6 * k + Math.sin(a) * 26 * k, PIX * 2, PIX * 2);
  }
  if (hull < 35 && Math.random() < 0.5) { // badly hurt: smoke and sparks
    addParticle(x + (Math.random() - 0.5) * 140, y + (Math.random() - 0.5) * 60, 0, -40, 0.8, 'rgba(120,120,135,0.4)', 7, { smoke: true });
    addParticle(x + (Math.random() - 0.5) * 140, y + (Math.random() - 0.5) * 60, (Math.random() - 0.5) * 200, (Math.random() - 0.5) * 200, 0.35, '#ffd166', 0, { block: 2 });
  }
  if (bossTells.length) glow(sx, sy + 20 * k, (40 + 30 * Math.sin(time * 30)) * k + 10, '#ff3b5c', 0.8);
  const bw = 120 * k + 30, by = sy - h / 2 - 8;
  ctx.fillStyle = '#0c0a26'; ctx.fillRect(sx - bw / 2 - PIX, by - PIX, bw + PIX * 2, 4 * PIX);
  ctx.fillStyle = '#ff5c7a'; ctx.fillRect(sx - bw / 2, by, bw * hull / 100, 2 * PIX);
}
// attack warnings: red spokes for an aimed volley, a closing ring with a gap for the ring attack
function drawBossTells() {
  bossTells = bossTells.filter(t => time < t.until);
  if (time - boss.at > 0.5) return;
  const sx = SX(boss.x), sy = SY(boss.y);
  for (const t of bossTells) {
    const p = 1 - (t.until - time) / t.secs, on = Math.sin(time * (14 + 26 * p)) > 0;
    ctx.strokeStyle = on ? 'rgba(255,255,255,0.85)' : 'rgba(255,59,92,0.85)'; ctx.lineWidth = PIX;
    if (t.kind === 1) {
      ctx.fillStyle = 'rgba(255,59,92,0.08)'; circle(sx, sy, 300 * scale); ctx.fill();
      ctx.setLineDash([10, 9]); ctx.beginPath(); ctx.arc(sx, sy, (340 - 230 * p) * scale, t.angle + 0.7, t.angle - 0.7 + Math.PI * 2); ctx.stroke(); ctx.setLineDash([]);
      ctx.strokeStyle = 'rgba(62,232,160,0.9)'; // green edges = the safe gap
      for (const e of [-0.7, 0.7]) strokeLine(sx + Math.cos(t.angle + e) * 90 * scale, sy + Math.sin(t.angle + e) * 90 * scale, sx + Math.cos(t.angle + e) * 330 * scale, sy + Math.sin(t.angle + e) * 330 * scale);
    } else {
      for (const off of [-0.28, 0, 0.28]) {
        const a = t.angle + off;
        ctx.setLineDash([12, 8]); ctx.lineDashOffset = -time * 90;
        strokeLine(sx + Math.cos(a) * 70 * scale, sy + Math.sin(a) * 70 * scale, sx + Math.cos(a) * (200 + 360 * p) * scale, sy + Math.sin(a) * (200 + 360 * p) * scale);
        ctx.setLineDash([]);
      }
    }
  }
}
// ---------- Match twists: a small standing reminder of which rules are on ----------
function drawTwist() {
  const k = matchTw;
  if (k === 'heavy') { // rings falling into the core
    ctx.strokeStyle = '#c77dff'; ctx.lineWidth = PIX;
    for (let i = 0; i < 4; i++) { const t = (time * 0.12 + i / 4) % 1; ctx.globalAlpha = 0.3 * t; circle(SX(0), SY(0), (1 - t) * 1900 * scale + 40); ctx.stroke(); }
  } else if (k === 'storm') { // grit streaking past
    ctx.fillStyle = '#ffb36b'; ctx.globalAlpha = 0.45;
    for (let i = 0; i < 14; i++) { const x = (i * 197 + time * 520) % (W + 60) - 30, y = (i * 131 + time * 300) % (H + 60) - 30; ctx.fillRect(x, y, PIX, PIX); ctx.fillRect(x - PIX, y - PIX, PIX, PIX); ctx.fillRect(x - PIX * 2, y - PIX * 2, PIX, PIX); }
  } else if (k === 'rich') { // gold glints
    ctx.fillStyle = '#ffd166';
    for (let i = 0; i < 12; i++) { const t = (time * 0.7 + i * 0.37) % 1, c = Math.floor(time * 0.7 + i * 0.37), x = ((i * 311 + c * 173) % 997) / 997 * W, y = ((i * 547 + c * 89) % 991) / 991 * H, a = Math.sin(t * Math.PI); ctx.globalAlpha = a * 0.6; ctx.fillRect(x - PIX * 2, y, PIX * 5, PIX); ctx.fillRect(x, y - PIX * 2, PIX, PIX * 5); }
  } else if (k === 'glass') vignette('#ff5c7a', 0.5, 0.8, 0.14);
  else if (k === 'turbo') vignette('#5ff2f2', 0.5, 0.8, 0.14);
  ctx.globalAlpha = 1;
}
// ---------- Heist alarm: your base is being robbed ----------
function drawHeistAlarm(dt) {
  if (heistT <= 0) return;
  heistT -= dt;
  const on = Math.sin(time * 14) > 0;
  vignette(on ? '#ff1e1e' : '#ffd166', 0.3, 0.66, Math.min(0.55, heistT * 0.4));
  SND.play('heist', 0.8);
}

// ---------- Cosmetic engine trails (career unlocks): 1 twin, 2 sparks, 3 bubbles, 4 ember, 5 rainbow ----------
function drawSkinTrail(s, kind, color) {
  if (lowQ || (s.flags & 32) || Math.random() > 0.55) return;
  const c = Math.cos(s.angle), n = Math.sin(s.angle), x = s.x - c * 19, y = s.y - n * 19, j = () => (Math.random() - 0.5) * 24;
  if (kind === 1) for (const o of [-9, 9]) addParticle(x - n * o, y + c * o, 0, 0, 0.35, color, 0, { block: 2 });
  else if (kind === 2) addParticle(x, y, -c * 80 + j() * 6, -n * 80 + j() * 6, 0.35, Math.random() < 0.5 ? '#ffd166' : '#ffffff', 0, { block: 1 });
  else if (kind === 3) addParticle(x + j() / 3, y + j() / 3, j(), j(), 0.7, '#9fe8ff', 0, { bubble: 2 + Math.random() * 3 });
  else if (kind === 4) addParticle(x, y, j(), j() - 45, 0.6, Math.random() < 0.5 ? '#ff7a2f' : '#ff3b5c', 0, { block: 2 });
  else if (kind === 5) addParticle(x, y, 0, 0, 0.6, TRAIL_SWATCH[5][Math.floor(time * 12) % 5], 0, { block: 3 });
}
// ---------- Warp Home ----------
let warps = new Map();
// while charging: rings closing in on the pilot and a column of light, so everyone can see it (and shoot them)
function drawWarps(list) {
  for (const [id, w] of warps) {
    const s = list.find(o => o.id === id && (o.flags & 1)), p = (time - w.t) / 2;
    if (p > 1.3 || (!s && p > 0.2)) { warps.delete(id); continue; }
    if (!s) continue;
    w.x = s.x; w.y = s.y;
    const sx = SX(s.x), sy = SY(s.y), col = pcolor(id), bw = (8 + 34 * Math.min(1, p)) * scale + 3;
    ctx.globalAlpha = 0.14 + 0.2 * Math.min(1, p); ctx.fillStyle = col; ctx.fillRect(sx - bw / 2, sy - 260 * scale, bw, 290 * scale);
    ctx.globalAlpha = 0.9; ctx.strokeStyle = col; ctx.lineWidth = PIX;
    for (let i = 0; i < 3; i++) { const t = (time * 1.7 + i / 3) % 1; ctx.beginPath(); ctx.ellipse(sx, sy + (14 - t * 40) * scale, (1 - t * 0.6) * 46 * scale + 4, (1 - t * 0.6) * 18 * scale + 2, 0, 0, 6.29); ctx.stroke(); }
    ctx.fillStyle = '#ffffff'; // countdown pips
    for (let i = 0; i < 4; i++) if (p * 4 > i) ctx.fillRect(sx - 11 * PIX / 2 + i * PIX * 3, sy + 28 * scale + 6, PIX * 2, PIX * 2);
    ctx.globalAlpha = 1;
    if (Math.random() < 0.6) addParticle(s.x + (Math.random() - 0.5) * 50, s.y + 20, 0, -120 - Math.random() * 100, 0.4, col, 0, { block: 2 });
  }
}
function warpFlash(x, y, color) {
  rings.push({ x, y, r0: 80, r1: 6, life: 0.3, max: 0.3, color, w: 6 }, { x, y, r0: 6, r1: 90, life: 0.4, max: 0.4, color: '#ffffff', w: 3 });
  for (let i = 0; i < 24; i++) addParticle(x + (Math.random() - 0.5) * 28, y + (Math.random() - 0.5) * 30, 0, -80 - Math.random() * 340, 0.3 + Math.random() * 0.3, i % 3 ? color : '#ffffff', 0, { block: 2 });
}
// ---------- Volatile rocks: glowing, pulsing cracks. Don't stand next to one ----------
function drawVolatile(a, sx, sy, sr) {
  const beat = 0.5 + 0.5 * Math.sin(time * 3.5 + a.id);
  glow(sx, sy, sr * (1.5 + 0.4 * beat), '#ff5d3d', 0.3 + 0.35 * beat);
  ctx.strokeStyle = beat > 0.6 ? '#ffd166' : '#ff7a2f'; ctx.lineWidth = PIX;
  const rot = a.shape.rot + time * 0.05 * ((a.id % 2) ? 1 : -1);
  for (let i = 0; i < 5; i++) {
    const t = rot + i * 1.257, len = sr * 0.72;
    ctx.beginPath(); ctx.moveTo(sx, sy);
    ctx.lineTo(sx + Math.cos(t + 0.35) * len * 0.55, sy + Math.sin(t + 0.35) * len * 0.55);
    ctx.lineTo(sx + Math.cos(t) * len, sy + Math.sin(t) * len);
    ctx.stroke();
  }
  ctx.fillStyle = '#fff2c4'; ctx.fillRect(sx - PIX, sy - PIX, PIX * 2, PIX * 2);
}
function volatileBlast(x, y, r) {
  rings.push({ x, y, r0: 20, r1: r, life: 0.5, max: 0.5, color: '#ff9f43', w: 12 }, { x, y, r0: 10, r1: r * 0.65, life: 0.3, max: 0.3, color: '#ffffff', w: 6 });
  addParticle(x, y, 0, 0, 0.3, 'flash', r * 0.55);
  for (let i = 0; i < 36; i++) { const a = Math.random() * 6.28, sp = 90 + Math.random() * 380; addParticle(x, y, Math.cos(a) * sp, Math.sin(a) * sp, 0.4 + Math.random() * 0.5, i % 3 ? '#ff7a2f' : '#ffd166', 0, { block: i % 3 ? 2 : 4 }); }
  for (let i = 0; i < 10; i++) { const a = Math.random() * 6.28, sp = 70 + Math.random() * 190; addParticle(x, y, Math.cos(a) * sp, Math.sin(a) * sp, 1 + Math.random() * 0.5, '#5a2a30', 7, { shard: true, rot: Math.random() * 6, vr: (Math.random() - 0.5) * 12 }); }
  SND.play('boom', 1.3, x, y); SND.play('meteor', 0.8, x, y);
  const d = Math.hypot(x - cam.x, y - cam.y);
  if (d < 600) { addShake(d < r + 60 ? 10 : 5); if (d < r + 60) hitStop = 0.08; }
}
// ---------- Mothership shots ----------
let bossShots = new Map();
function isBossShot(id, x, y, owner) {
  let v = bossShots.get(id);
  if (v === undefined) {
    bossShots.set(id, v = !owner && time - boss.at < 0.5 && Math.hypot(x - boss.x, y - boss.y) < 170);
    if (bossShots.size > 300) bossShots.delete(bossShots.keys().next().value);
  }
  return v;
}
function drawBossShot(sx, sy) {
  const z = 6 * scale + 3;
  glow(sx, sy, z * 2.8, '#3ee8a0', 0.8);
  ctx.fillStyle = '#3ee8a0'; ctx.beginPath(); ctx.moveTo(sx, sy - z); ctx.lineTo(sx + z, sy); ctx.lineTo(sx, sy + z); ctx.lineTo(sx - z, sy); ctx.closePath(); ctx.fill();
  ctx.fillStyle = Math.sin(time * 22) > 0 ? '#ffffff' : '#d6ffe9'; ctx.fillRect(sx - PIX, sy - PIX, PIX * 2, PIX * 2);
}
// ---------- Quality fallback: a phone that can't hold 50 fps quietly gets fewer effects, and gets them back ----------
let lowQ = false, qFrames = 0, qTime = 0, qBad = 0, qGood = 0, qNeed = 8;
function watchFrameRate(seconds) {
  if (seconds > 0.5 || document.visibilityState !== 'visible') { qFrames = qTime = 0; return; } // it was in the background
  qFrames++; qTime += seconds;
  if (qTime < 1) return;
  const fps = qFrames / qTime; qFrames = qTime = 0;
  qBad = fps < 50 ? qBad + 1 : 0; qGood = fps > 56 ? qGood + 1 : 0;
  if (!lowQ && qBad >= 3) setLowQ(true);
  else if (lowQ && qGood >= qNeed) { setLowQ(false); qNeed *= 2; } // wait longer each time so it can't flicker
}
function setLowQ(on) {
  lowQ = on; qBad = qGood = 0;
  $('crt').style.display = on ? 'none' : ''; // the player's own scanline setting is left alone
  if (on && particles.length > MAX_PARTICLES / 2) particles.length = MAX_PARTICLES >> 1;
}

// ---------- Server effect events (fx list in each snapshot) ----------
function resetFx() { warps.clear(); bossShots.clear(); emotes.clear(); trails.clear(); shipHp.clear(); bubbles.clear(); pops = []; tethers.clear(); discs.clear(); pjBorn.clear(); mineTrips = []; bossTells = []; killMarks = []; heistT = 0; hitStop = 0; punch = 0; }
// Two sets of running effects: 0 = the live match, 1 = a replay. While a replay is drawn the live set waits untouched.
let fxNow = 0, fxLive = null;
const fxGrab = () => ({ particles, floaters, shots, arcs, rings, hitMarks, dmgNums, pops, bubbles, emotes, emoteQueue, trails, shipHp, killMarks, pjBorn, discs, tethers, mineTrips, bossTells, boss, warps, bossShots, pjSeen, coreFlare, shake, punch, hitStop, heistT });
function fxPut(b) {
  ({ particles, floaters, shots, arcs, rings, hitMarks, dmgNums, pops, bubbles, emotes, emoteQueue, trails, shipHp, killMarks, pjBorn, discs, tethers, mineTrips, bossTells, boss, warps, bossShots, pjSeen, coreFlare, shake, punch, hitStop, heistT } = b);
}
const fxBlank = () => ({ particles: [], floaters: [], shots: [], arcs: [], rings: [], hitMarks: [], dmgNums: [], pops: [], emoteQueue: [], killMarks: [], shake: 0, punch: 0, hitStop: 0, heistT: 0 });
let fxReplay = null;
function fxBank(k) {
  if (k === fxNow) return;
  if (k) {
    fxLive = fxGrab();
    fxPut(fxReplay || { ...fxLive, ...fxBlank(), bubbles: new Map(), emotes: new Map(), trails: new Map(), shipHp: new Map(), pjBorn: new Map(), discs: new Map(), tethers: new Map(), mineTrips: [], bossTells: [], warps: new Map(), bossShots: new Map(), pjSeen: new Set(), coreFlare: 99 });
  } else { fxReplay = fxGrab(); fxPut(fxLive); fxLive = null; }
  fxNow = k;
}
function fxReplayDone() { fxReplay = null; fxPut({ ...fxGrab(), ...fxBlank(), trails: new Map(), shipHp: new Map(), pops: [] }); } // call in bank 0: what piled up unseen is dropped, lasting things stay
function onFx(f) {
  const [type] = f;
  if (type === 'x' && f[5]) { shipExplosion(f[1], f[2], f[5]); SND.play('boom', f[5] === myId ? 1.2 : 1, f[1], f[2]); return; }
  if (type === 'x') {
    const [, x, y, size, ti] = f;
    SND.play(size >= 3 ? 'rockBig' : 'rock', 1, x, y);
    const color = ti >= 0 ? ORE_COLORS[ti].spec : null;
    if (size >= 5 && time - boss.at < 0.6 && Math.hypot(x - boss.x, y - boss.y) < 90) { // the mothership going down
      rings.push({ x, y, r0: 20, r1: 320, life: 0.8, max: 0.8, color: '#3ee8a0', w: 12 }, { x, y, r0: 10, r1: 200, life: 0.5, max: 0.5, color: '#ffffff', w: 6 });
      addShake(11); hitStop = 0.12;
    }
    const n = size >= 5 ? 70 : size >= 3 ? 40 : 14;
    for (let i = 0; i < n; i++) {
      const a = Math.random() * Math.PI * 2, s = (size >= 3 ? 60 : 30) + Math.random() * (size * 60);
      addParticle(x, y, Math.cos(a) * s, Math.sin(a) * s, 0.5 + Math.random() * 0.7,
        color || (Math.random() < 0.5 ? '#ffb15a' : '#ff6b3d'), size >= 3 ? 3 : 2);
    }
    if (size >= 3) addParticle(x, y, 0, 0, 0.35, 'flash', size * 22);
  } else if (type === 'h') {
    const [, x, y, k] = f;
    if (!tv) gunHit(x, y);
    SND.play('hit', 0.8, x, y);
    const c = k === 3 ? '#7df9ff' : k === 4 ? '#ff4d4d' : k === 7 ? '#ffffff' : '#fff3c4';
    for (let i = 0; i < 6; i++) { const a = Math.random() * Math.PI * 2, s = 60 + Math.random() * 120; addParticle(x, y, Math.cos(a) * s, Math.sin(a) * s, 0.25, c, 2); }
  } else if (type === 'd') {
    const [, x, y, pts, pid] = f;
    if (tv || pid === myId) {
      floaters.push({ x, y, text: `+${pts.toLocaleString()}`, life: 1.6, max: 1.6, color: '#ffd166', size: 18 }); SND.play('coin', 1, tv ? x : undefined, y);
      rings.push({ x, y, r0: 90, r1: 8, life: 0.35, max: 0.35, color: '#ffd166', w: 4 });
      for (let i = 0; i < 22; i++) { // gold pixels pouring into the base
        const a = Math.random() * Math.PI * 2, r = 50 + Math.random() * 60;
        addParticle(x + Math.cos(a) * r, y + Math.sin(a) * r, -Math.cos(a) * r * 2.6, -Math.sin(a) * r * 2.6, 0.55, i % 3 ? '#ffd166' : '#fff2c4', 0, { block: 2 });
      }
    }
  } else if (type === 'k') {
    if (tv) { // everyone sees where it happened
      const last = snaps[snaps.length - 1], v = last && last.ships.get(f[2]);
      if (v) killMarks.push({ x: v[1], y: v[2], life: 0.9 });
      addShake(4); return;
    }
    killfeed.push({ k: f[1], v: f[2], w: f[3], t: performance.now() });
    if (killfeed.length > 4) killfeed.shift();
  } else if (type === 'w') {
    SND.play('warp', 1, f[1], f[2]);
    for (let i = 0; i < 20; i++) { const a = Math.random() * Math.PI * 2, s = 80 + Math.random() * 120; addParticle(f[1], f[2], Math.cos(a) * s, Math.sin(a) * s, 0.5, '#c77dff', 2); }
  } else if (type === 'm') {
    if (f[1] === 'heist') return; // the 'ht' event words it for thief, victim and everyone else
    toast(serverSay('toast', f[1], f[2])); SND.play('blip');
  } else if (type === 'sn') {
    const power = f[6] === undefined ? 6 : f[6], p = pops.find(o => o.t < 0 && o.att === f[5] && Math.hypot(o.x - f[3], o.y - f[4]) < 60);
    sniperShot(f[1], f[2], f[3], f[4], f[5], power, !!p);
    if (p) { p.dir = Math.atan2(f[4] - f[2], f[3] - f[1]); p.big = power >= 10; p.color = pcolor(f[5]); p.shot = shots[shots.length - 1]; }
  } else if (type === 'hm') { // my shot landed
    if (f[1] !== myId) return;
    const [, , x, y, amt, hull] = f;
    hitMarks.push({ x, y, life: 0.22, hull });
    SND.play('hm', 1, undefined, undefined, hull);
    const near = dmgNums.find(d => Math.hypot(d.x - x, d.y - y) < 70 && d.age < 0.45);
    if (near) { near.amt += amt; near.x = x; near.y = y; near.age = 0; near.life = 0.8; near.hull = near.hull || hull; }
    else dmgNums.push({ x, y, amt, life: 0.8, age: 0, hull, rise: 0 });
  } else if (type === 'kb') { // a kill with its rewards
    const [, kid, vid, cash, stolen, leader, streak, third] = f;
    if (kid === myId) {
      const now = performance.now();
      multi = now - lastKillAt < 4500 ? multi + 1 : 1;
      lastKillAt = now;
      const K = STRINGS.kill;
      const multiTxt = multi > 1 ? pick(K.multi[Math.min(multi, 5) - 2]) : '';
      const streakTxt = streak >= 3 ? say(streak >= 8 ? K.streak8 : streak >= 5 ? K.streak5 : K.streak3, { n: streak }) : '';
      banner(multiTxt || streakTxt, third ? pick(K.thirdParty) : leader && mode !== 'gun' ? K.leaderDown : pick(K.titles),
        mode === 'gun' ? pname(vid) : say(K.cash, { name: pname(vid), cash }) + (stolen ? say(K.stolen, { n: stolen.toLocaleString() }) : ''));
      addShake(6); hitStop = 0.09; punch = 1;
      const last = snaps[snaps.length - 1], v = last && last.ships.get(vid);
      if (v) killMarks.push({ x: v[1], y: v[2], life: 0.9 });
      SND.play('kill', 1, undefined, undefined, multi);
      setTimeout(() => SND.play('cash', 0.8), 260);
    }
    if (vid === myId) { lostPts = stolen; SND.play('death'); }
  } else if (type === 'ch') { // chain lightning path
    const pts = [];
    for (let i = 2; i + 1 < f.length; i += 2) pts.push([f[i], f[i + 1]]);
    arcs.push({ pts, color: pcolor(f[1]), life: 0.28, max: 0.28 });
    if (pts.length) SND.play('chain', 1, pts[0][0], pts[0][1]);
    for (let i = 1; i < pts.length; i++) for (let j = 0; j < 5; j++) {
      const a = Math.random() * Math.PI * 2, sp = 50 + Math.random() * 100;
      addParticle(pts[i][0], pts[i][1], Math.cos(a) * sp, Math.sin(a) * sp, 0.3, '#bfe9ff', 2);
    }
    if (f[1] === myId) addShake(2);
  } else if (type === 'gx') { // gravity well detonation
    const [, x, y, owner] = f;
    rings.push({ x, y, r0: 20, r1: 200, life: 0.5, max: 0.5, color: '#c77dff', w: 8 });
    SND.play('gblast', 1, x, y);
    rings.push({ x, y, r0: 40, r1: 200, life: 0.4, max: 0.4, color: '#ffffff', w: 3 });
    rings.push({ x, y, r0: 240, r1: 10, life: 0.3, max: 0.3, color: '#7df9ff', w: 3 });
    addParticle(x, y, 0, 0, 0.35, 'flash', 70);
    for (let i = 0; i < 60; i++) { const a = Math.random() * Math.PI * 2, sp = 100 + Math.random() * 320; addParticle(x, y, Math.cos(a) * sp, Math.sin(a) * sp, 0.7, Math.random() < 0.5 ? '#c77dff' : '#ffffff', 3); }
    for (let i = 0; i < 9; i++) { const a = Math.random() * Math.PI * 2, sp = 150 + Math.random() * 200; addParticle(x, y, Math.cos(a) * sp, Math.sin(a) * sp, 1, '#8a6cb8', 6, { shard: true, rot: Math.random() * 6, vr: (Math.random() - 0.5) * 14 }); }
    if (Math.hypot(x - cam.x, y - cam.y) < 700) addShake(owner === myId ? 8 : 5);
  } else if (type === 'mi') { // meteor impact
    const [, x, y] = f;
    rings.push({ x, y, r0: 10, r1: 110, life: 0.45, max: 0.45, color: '#ff9f43', w: 6 });
    SND.play('meteor', 1, x, y);
    addParticle(x, y, 0, 0, 0.25, 'flash', 34);
    for (let i = 0; i < 26; i++) { const a = Math.random() * Math.PI * 2, sp = 60 + Math.random() * 240; addParticle(x, y, Math.cos(a) * sp, Math.sin(a) * sp, 0.6, Math.random() < 0.5 ? '#ff9f43' : '#ffd166', 3); }
    for (let i = 0; i < 6; i++) { const a = Math.random() * Math.PI * 2, sp = 100 + Math.random() * 160; addParticle(x, y, Math.cos(a) * sp, Math.sin(a) * sp, 0.9, '#7a5a40', 5, { shard: true, rot: Math.random() * 6, vr: (Math.random() - 0.5) * 12 }); }
    if (Math.hypot(x - cam.x, y - cam.y) < 500) addShake(4);
  } else if (type === 'dp') { // holo decoy pops
    const [, x, y, owner] = f;
    rings.push({ x, y, r0: 5, r1: 60, life: 0.35, max: 0.35, color: '#7df9ff', w: 3 });
    SND.play('pop', 1, x, y);
    for (let i = 0; i < 18; i++) { const a = Math.random() * Math.PI * 2, sp = 50 + Math.random() * 150; addParticle(x, y, Math.cos(a) * sp, Math.sin(a) * sp, 0.5, i % 2 ? '#7df9ff' : pcolor(owner), 2); }
  } else if (type === 'dk') { // a drone was shot down
    const [, x, y, owner] = f;
    rings.push({ x, y, r0: 4, r1: 34, life: 0.3, max: 0.3, color: pcolor(owner), w: 3 });
    addParticle(x, y, 0, 0, 0.15, 'flash', 16);
    for (let i = 0; i < 12; i++) { const a = Math.random() * Math.PI * 2, sp = 60 + Math.random() * 160; addParticle(x, y, Math.cos(a) * sp, Math.sin(a) * sp, 0.45, i % 2 ? '#ffffff' : pcolor(owner), 2); }
    SND.play('droneDown', 1, x, y);
  } else if (type === 'pk') { // you picked something up: 0 decoy, 1 bubble, 2 overcharge
    const T = STRINGS.toast;
    if (f[1] === myId) { toast([T.decoyPickup, T.bubblePickup, T.overchargePickup][f[2] || 0]); if (f[2] !== 1) SND.play('pickup'); }
  } else if (type === 'bp') { // a bubble shield took a hit and popped
    pops.push({ x: f[1], y: f[2], id: f[3], att: f[4], t: -1 }); // starts on the next frame: a sniper's 'sn' event follows in the same message
  } else if (type === 'em') { // quick chat bubble
    emotes.set(f[1], { e: f[2], until: time + 2.6 });
    SND.play('emote', f[1] === myId ? 0.8 : 0.6);
  } else if (type === 'mnt') { // a mine was tripped: half a second to get out
    mineTrips.push({ x: f[1], y: f[2], until: time + MINE_FUSE });
    SND.play('mineTick', 1.4, f[1], f[2]);
  } else if (type === 'mx') {
    const [, x, y, owner] = f;
    rings.push({ x, y, r0: 15, r1: MINE_BLAST, life: 0.35, max: 0.35, color: '#ff9f43', w: 8 });
    rings.push({ x, y, r0: 5, r1: 80, life: 0.25, max: 0.25, color: pcolor(owner), w: 5 });
    addParticle(x, y, 0, 0, 0.2, 'flash', 50);
    for (let i = 0; i < 26; i++) { const a = Math.random() * Math.PI * 2, sp = 80 + Math.random() * 260; addParticle(x, y, Math.cos(a) * sp, Math.sin(a) * sp, 0.3 + Math.random() * 0.4, i % 2 ? '#ffd166' : '#ff5d3d', 0, { block: 2 + (i % 3 === 0) }); }
    SND.play('mineBoom', 1.2, x, y);
    mineTrips = mineTrips.filter(m => Math.hypot(m.x - x, m.y - y) > 30);
    if (Math.hypot(x - cam.x, y - cam.y) < 250) addShake(6);
  } else if (type === 'rb') { // disc bounce
    const [, x, y, n] = f;
    let best = null, bd = 120;
    for (const d of discs.values()) { const dd = Math.hypot(d.x - x, d.y - y); if (dd < bd) { bd = dd; best = d; } }
    if (best) best.n = n;
    const col = DISC_HEAT[Math.min(4, n)] || '#c4fdff';
    rings.push({ x, y, r0: 3, r1: 30 + n * 6, life: 0.22, max: 0.22, color: col, w: 4 });
    for (let i = 0; i < 5 + n * 2; i++) { const a = Math.random() * Math.PI * 2, sp = 90 + Math.random() * 180; addParticle(x, y, Math.cos(a) * sp, Math.sin(a) * sp, 0.25, col, 0, { block: 2 }); }
    SND.play('bounce', 0.9, x, y, n);
  } else if (type === 'hk') {
    tethers.set(f[1], f[2]); SND.play('latch', f[1] === myId || f[2] === myId ? 1.4 : 0.6);
    if (f[2] === myId) addShake(6);
  } else if (type === 'hx') {
    const target = tethers.get(f[1]); tethers.delete(f[1]);
    const last = snaps[snaps.length - 1], t = last && last.ships.get(target);
    if (t && f[2] === 1) { // snapped: links fly apart
      for (let i = 0; i < 14; i++) { const a = Math.random() * Math.PI * 2, sp = 60 + Math.random() * 180; addParticle(t[1], t[2], Math.cos(a) * sp, Math.sin(a) * sp, 0.45, i % 2 ? '#ffffff' : '#c3cad4', 0, { block: 2 }); }
      SND.play('snap', 1.3, t[1], t[2]);
    }
  } else if (type === 'bw') {
    const [, kind, secs, angle] = f;
    bossTells.push({ kind, secs, angle, until: time + secs });
    SND.play('bossCharge', 0.9, boss.x, boss.y);
  } else if (type === 'ht') { // a base was robbed
    const [, thief, owner, pts] = f, T = STRINGS.toast;
    if (owner === myId) toast(say(T.heistYou, { name: pname(thief), n: pts }));
    else if (thief === myId) toast(say(T.heistMe, { n: pts }));
    else toast(say(T.heist, { name: pname(thief), victim: pname(owner) }));
    if (owner === myId) { heistT = 2.5; addShake(6); }
    else if (thief === myId) { SND.play('cash', 1); hitStop = 0.06; }
    const last = snaps[snaps.length - 1], t = last && last.ships.get(thief);
    if (t) for (let i = 0; i < 20; i++) { const a = Math.random() * Math.PI * 2, r = 70 + Math.random() * 50; addParticle(t[1] + Math.cos(a) * r, t[2] + Math.sin(a) * r, -Math.cos(a) * r * 2.4, -Math.sin(a) * r * 2.4, 0.55, '#ffd166', 0, { block: 2 }); }
  } else if (type === 'cd') { // a contract was completed
    if (f[1] === myId) { toast(say(STRINGS.toast.contractDone, { reward: f[3] })); SND.play('cash', 1); }
  } else if (type === 'wp') { // warp home: 0 charging, 1 jumped (x,y = where to), 2 interrupted
    const [, pid, x, y, stage] = f, w = warps.get(pid);
    if (!stage) { warps.set(pid, { t: time, x, y }); SND.play('warpUp', pid === myId ? 1 : 0.8, x, y); return; }
    warps.delete(pid);
    if (stage === 1) { if (w) warpFlash(w.x, w.y, pcolor(pid)); warpFlash(x, y, pcolor(pid)); SND.play('warp', 1.2, x, y); if (pid === myId) SND.play('respawn'); }
    else { rings.push({ x, y, r0: 40, r1: 8, life: 0.25, max: 0.25, color: '#8a86b8', w: 4 }); SND.play('snap', 1.2, x, y); }
  } else if (type === 'vf') { // volatile rock about to go
    mineTrips.push({ x: f[1], y: f[2], until: time + f[3], dur: f[3], r: 170 });
    SND.play('mineTick', 1.3, f[1], f[2]);
  } else if (type === 'vx') {
    volatileBlast(f[1], f[2], f[3] || 170);
    mineTrips = mineTrips.filter(m => Math.hypot(m.x - f[1], m.y - f[2]) > 30);
  } else if (type === 'fl') { // core solar flare
    rings.push({ x: 0, y: 0, r0: 40, r1: CORE_R, life: 0.6, max: 0.6, color: '#ff8a3d', w: 18 });
    if (Math.hypot(cam.x, cam.y) < CORE_R + 300) addShake(8);
  }
}
