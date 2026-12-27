// ---------- HUD ----------
function fmtTime(s) { s = Math.max(0, s | 0); return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`; }
function activeType(type) { return global && global.ev.some(e => EVENT_TYPES[e[1]] === type && !e[6]); }
// Pixel-style bar: dark frame, purple border, lit segments with a highlight row
function pixBar(x, y, w, h, frac, color, segs) {
  x = Math.round(x); y = Math.round(y);
  ctx.fillStyle = '#0c0a26'; ctx.fillRect(x - 3, y - 3, w + 6, h + 6);
  ctx.fillStyle = '#3b338a'; ctx.fillRect(x - 2, y - 2, w + 4, h + 4);
  ctx.fillStyle = '#120f33'; ctx.fillRect(x, y, w, h);
  const gap = 2, sw = (w - gap * (segs - 1)) / segs, lit = frac * segs;
  for (let i = 0; i < segs; i++) {
    const sx = Math.round(x + i * (sw + gap)), f = Math.max(0, Math.min(1, lit - i));
    if (f <= 0) continue;
    const ww = Math.max(1, Math.round(sw * f));
    ctx.fillStyle = color; ctx.fillRect(sx, y, ww, h);
    ctx.fillStyle = 'rgba(255,255,255,0.35)'; ctx.fillRect(sx, y, ww, 2);
    ctx.fillStyle = 'rgba(0,0,0,0.25)'; ctx.fillRect(sx, y + h - 2, ww, 2);
  }
}
function shadowText(t, x, y, color) { ctx.fillStyle = '#1d1850'; ctx.fillText(t, x + 2, y + 2); ctx.fillStyle = color; ctx.fillText(t, x, y); }
function drawHud(shipList) {
  const x0 = SAL + 14;
  ctx.textAlign = 'left';
  if (info) {
    ctx.font = '400 14px "Press Start 2P", monospace';
    const golden = activeType('golden'), rush = activeType('rush');
    const parts = [[`${info.sc.toLocaleString()} PTS`, '#d6f9ff'], [`$${info.c.toLocaleString()}`, '#ffd166'],
      [fmtTime(global ? global.tl : 0), golden ? '#ffd166' : rush ? '#06d6a0' : '#5ff2f2']];
    let x = x0;
    for (const [t, c] of parts) { shadowText(t, x, 28, c); x += ctx.measureText(t).width + 18; }
    ctx.font = '400 8px "Press Start 2P", monospace'; ctx.fillStyle = '#8d88d6';
    const tags = [];
    if (golden) tags.push('FINAL 3 MIN: 2X POINTS'); else if (rush) tags.push('RUSH +50%');
    if (info.cm > 1.01) tags.push(`CATCH-UP +${Math.round((info.cm - 1) * 100)}%`);
    if (info.al && leaderId() === myId) tags.push(`$${global && global.bty || ''} BOUNTY ON YOU`);
    if (info.ud) tags.push(`UNDERDOG +${info.ud === 2 ? 35 : 20}% DMG`);
    if (info.al) tags.push(WEAPONS[info.w][1].toUpperCase());
    ctx.fillText(tags.filter(Boolean).join(' · '), x0, 47);
  }
  // kill feed
  const nowMs = performance.now();
  killfeed = killfeed.filter(k => nowMs - k.t < 5000);
  ctx.font = '400 12px "Jersey 10", monospace';
  killfeed.forEach((k, i) => {
    const y = (info && !info.al ? 96 : 64) + i * 17;
    const kn = k.k ? pname(k.k) : 'Space', vn = pname(k.v);
    const kw = ctx.measureText(kn).width, mid = '  >  ', mw = ctx.measureText(mid).width, vw = ctx.measureText(vn).width;
    let x = W / 2 - (kw + mw + vw) / 2;
    ctx.textAlign = 'left';
    ctx.fillStyle = k.k ? pcolor(k.k) : '#8a97b8'; ctx.fillText(kn, x, y); x += kw;
    ctx.fillStyle = '#8a97b8'; ctx.fillText(mid, x, y); x += mw;
    ctx.fillStyle = pcolor(k.v); ctx.fillText(vn, x, y);
  });
  if (!info || !info.al) return;
  // bottom bars
  const bw = 220, bx = W / 2 - bw / 2, by = H - 20;
  const cf = Math.min(1, info.cu / info.cap), hf = info.h / info.mh;
  pixBar(bx, by, bw, 8, cf, cf >= 0.999 ? '#ffd166' : '#b79dff', 12);                              // cargo
  pixBar(bx, by - 17, bw / 2 - 5, 8, info.s / info.ms, '#5ff2f2', 6);                              // shield
  pixBar(bx + bw / 2 + 5, by - 17, bw / 2 - 5, 8, Math.min(1, hf), hf > 0.4 ? '#3ee8a0' : '#ff5c7a', 6); // hull
  ctx.font = '400 8px "Press Start 2P", monospace'; ctx.textAlign = 'center';
  shadowText(cf >= 0.999 ? `CARGO FULL · $${info.cv} · HEAD HOME` : `CARGO ${Math.floor(info.cu)}/${info.cap} · $${info.cv}`, W / 2, by - 27, '#d6f9ff');
  // status
  ctx.font = '700 13px "Silkscreen", monospace';
  if (info.dis > 0) { ctx.fillStyle = '#7df9ff'; ctx.fillText('ENGINES OFFLINE', W / 2, H / 2 - 50); }
  if (info.h / info.mh < 0.35) { ctx.fillStyle = '#ff5d5d'; ctx.fillText('HULL CRITICAL · REPAIR AT BASE', W / 2, by - 46); }
  if (renderMe) {
    for (const b of bases) {
      if (b[0] === info.tm) continue;
      if (Math.hypot(b[1] - renderMe.x, b[2] - renderMe.y) < b[3] * 1.35) { ctx.fillStyle = '#ff4d4d'; ctx.fillText(b[4] ? 'TURRET LOCKING ON!' : 'ENEMY BASE', W / 2, H / 2 + 60); }
    }
  }
  // boost button cooldown
  const bb = $('boostBtn');
  const ready = info.bc <= 0;
  bb.style.background = ready ? 'rgba(125,249,255,0.22)' : `conic-gradient(rgba(125,249,255,0.25) ${(1 - info.bc / BOOST_CD) * 360}deg, rgba(255,255,255,0.06) 0)`;
  // edge arrows
  const targets = [];
  const home = bases.find(b => b[0] === info.tm);
  if (home) targets.push([home[1], home[2], home[5], 'H']);
  if (global && global.fd && global.fd[0] !== myId) {
    const c = shipList.find(s => s.id === global.fd[0] && (s.flags & 1));
    if (c) targets.push([c.x, c.y, '#ffd166', '$']);
  }
  if (global) for (const e of global.ev) if (e[4]) targets.push([e[2], e[3], '#ffd166', '!']);
  for (const [x, y, color, label] of targets) {
    const sx = SX(x), sy = SY(y);
    if (sx > 40 && sy > 40 && sx < W - 40 && sy < H - 40) continue;
    const ang = Math.atan2(sy - H / 2, sx - W / 2);
    const hw = W / 2 - 34, hh = H / 2 - 34;
    const t = Math.min(hw / Math.abs(Math.cos(ang) || 1e-6), hh / Math.abs(Math.sin(ang) || 1e-6));
    const ay = Math.max(70, Math.min(H - 84, H / 2 + Math.sin(ang) * t));
    let ax = W / 2 + Math.cos(ang) * t;
    if (ay > H - 250) ax = Math.min(ax, W - SAR - 175); // keep clear of the BOOST / DECOY / swap buttons
    ctx.save(); ctx.translate(ax, ay); ctx.rotate(ang);
    ctx.fillStyle = color; ctx.globalAlpha = 0.9;
    ctx.beginPath(); ctx.moveTo(12, 0); ctx.lineTo(-6, 8); ctx.lineTo(-6, -8); ctx.closePath(); ctx.fill();
    ctx.restore();
    ctx.font = '400 10px "Jersey 10", monospace'; ctx.fillStyle = color; ctx.textAlign = 'center';
    ctx.fillText(label, ax - Math.cos(ang) * 16, ay - Math.sin(ang) * 16 + 4);
  }
}
function drawMinimap(shipList) {
  const R = 48, cx = W - SAR - R - 14, cy = R + 14;
  ctx.save();
  ctx.fillStyle = 'rgba(8,12,24,0.72)'; ctx.strokeStyle = 'rgba(140,170,255,0.3)'; ctx.lineWidth = 1;
  circle(cx, cy, R); ctx.fill(); ctx.stroke();
  const f = (R - 3) / MAP_R;
  for (const n of world.neb) { ctx.fillStyle = 'rgba(120,90,220,0.25)'; circle(cx + n[0] * f, cy + n[1] * f, n[2] * f); ctx.fill(); }
  if (global) for (const e of global.ev) {
    if (!e[4]) continue;
    ctx.strokeStyle = '#ffd166'; ctx.globalAlpha = 0.6 + 0.4 * Math.sin(time * 5); ctx.lineWidth = 1.5;
    circle(cx + e[2] * f, cy + e[3] * f, Math.max(4, Math.min(e[4], 300) * f)); ctx.stroke();
  }
  ctx.globalAlpha = 1;
  for (const b of bases) { ctx.fillStyle = b[5]; ctx.fillRect(cx + b[1] * f - 3, cy + b[2] * f - 3, 6, 6); }
  const ip = interpPair();
  if (ip && ip.s1.fr) { ctx.fillStyle = '#ffd166'; ctx.fillRect(cx + ip.s1.fr[0] * f - 2, cy + ip.s1.fr[1] * f - 2, 5, 5); }
  let leader = null;
  leader = leaderId(); // the leader is always shown: there's a bounty on them
  const myTeamIdx = players.get(myId) ? players.get(myId).ti : -1;
  for (const s of shipList) {
    if (!(s.flags & 1) || s.id === myId) continue;
    const pid = s.owner || s.id, p = players.get(pid);
    const ally = mode === 'team' && p && p.ti === myTeamIdx;
    if ((s.flags & 16) && !ally && pid !== leader) continue; // hidden in a nebula
    ctx.fillStyle = p ? p.color : '#fff';
    ctx.globalAlpha = s.owner === myId ? 0.4 : 1;
    circle(cx + s.x * f, cy + s.y * f, 2.4); ctx.fill();
    ctx.globalAlpha = 1;
    if (global && global.fd && global.fd[0] === pid && !s.owner) { ctx.strokeStyle = '#ffd166'; ctx.lineWidth = 2; circle(cx + s.x * f, cy + s.y * f, 6 + 2 * Math.sin(time * 8)); ctx.stroke(); }
    if (pid === leader) { ctx.strokeStyle = '#ffd166'; ctx.lineWidth = 1.5; circle(cx + s.x * f, cy + s.y * f, 5); ctx.stroke(); }
  }
  if (renderMe) { ctx.fillStyle = '#fff'; circle(cx + renderMe.x * f, cy + renderMe.y * f, 3); ctx.fill(); }
  ctx.restore();
}
function stickLabel(text, x, y, color, size = 12) {
  ctx.font = `700 ${size}px "Silkscreen", monospace`; ctx.textAlign = 'center';
  ctx.lineWidth = 3; ctx.strokeStyle = 'rgba(5,7,13,0.85)'; ctx.lineJoin = 'round';
  ctx.strokeText(text, x, y); ctx.fillStyle = color; ctx.fillText(text, x, y);
}
function drawStick(s) {
  if (s.id === null) return;
  const right = s === sticks.R, mag = Math.hypot(s.x, s.y), firing = right && mag >= 0.7;
  ctx.strokeStyle = firing ? 'rgba(255,107,107,0.7)' : 'rgba(255,255,255,0.22)'; ctx.lineWidth = 2;
  circle(s.ox, s.oy, STICK_R); ctx.stroke();
  if (right) { // fire threshold ring
    ctx.strokeStyle = firing ? 'rgba(255,107,107,0.6)' : 'rgba(255,107,107,0.35)'; ctx.setLineDash([4, 5]);
    circle(s.ox, s.oy, STICK_R * 0.7); ctx.stroke(); ctx.setLineDash([]);
  }
  ctx.fillStyle = firing ? 'rgba(255,107,107,0.6)' : 'rgba(255,255,255,0.28)';
  circle(s.ox + s.x * STICK_R, s.oy + s.y * STICK_R, 22); ctx.fill();
  if (firing) stickLabel('FIRE', s.ox, s.oy - STICK_R - 10, '#ff6b6b', 13);
  else if (right && aimHold > 0.8 && learned.fire < 99 && inputMode === 'touch') stickLabel('push further to fire', s.ox, s.oy - STICK_R - 10, '#ffd166');
}
// Computer: a small key legend until you've moved and fired a bit
function drawKeyLegend() {
  if (learned.move >= 30 && learned.fire >= 30) return;
  const lines = [['WASD', 'fly'], ['MOUSE', 'aim'], ['HOLD CLICK', 'fire'], ['SPACE', 'boost'], ['Q / SCROLL', 'swap'], ['RIGHT-CLICK / E', 'mine'], ['R', 'decoy'], ['B', 'shop'], ['TAB', 'scores']];
  const x = SAL + 14, y0 = H - 20 - lines.length * 17;
  ctx.textAlign = 'left';
  lines.forEach(([k, v], i) => {
    const y = y0 + i * 17;
    ctx.font = '400 11px "Jersey 10", monospace'; ctx.fillStyle = 'rgba(232,238,252,0.9)'; ctx.fillText(k, x, y);
    ctx.font = '400 11px "Jersey 10", monospace'; ctx.fillStyle = 'rgba(138,151,184,0.95)'; ctx.fillText(v, x + 112, y);
  });
}
function drawCrosshair() {
  if (inputMode !== 'pc' || !mouse.active || !info || !info.al) return;
  const x = mouse.x, y = mouse.y, firing = mouse.down, c = firing ? '#ff6b6b' : 'rgba(232,238,252,0.9)';
  ctx.strokeStyle = c; ctx.lineWidth = 2;
  circle(x, y, 9); ctx.stroke();
  for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) strokeLine(x + dx * 13, y + dy * 13, x + dx * 19, y + dy * 19);
  ctx.fillStyle = c; ctx.fillRect(x - 1, y - 1, 2, 2);
}
// Ghost sticks that show where to put your thumbs until you've used them
function drawStickGhosts() {
  if (!info || !info.al) return;
  if (inputMode === 'pc') { drawKeyLegend(); return; }
  const pulse = 0.55 + 0.25 * Math.sin(time * 4);
  const y = H * 0.66;
  if (sticks.L.id === null && learned.move < 30) {
    const x = Math.max(SAL + 90, W * 0.15);
    ctx.globalAlpha = pulse; ctx.strokeStyle = 'rgba(255,255,255,0.5)'; ctx.lineWidth = 2; ctx.setLineDash([6, 6]);
    circle(x, y, STICK_R); ctx.stroke(); ctx.setLineDash([]);
    ctx.fillStyle = 'rgba(255,255,255,0.18)'; circle(x, y, 22); ctx.fill(); ctx.globalAlpha = 1;
    stickLabel('MOVE', x, y - STICK_R - 26, '#e8eefc', 13);
    stickLabel('drag here', x, y - STICK_R - 10, 'rgba(232,238,252,0.8)', 11);
  }
  if (sticks.R.id === null && learned.fire < 30) {
    const x = Math.min(W - SAR - 190, W * 0.68);
    ctx.globalAlpha = pulse; ctx.strokeStyle = 'rgba(255,107,107,0.6)'; ctx.lineWidth = 2; ctx.setLineDash([6, 6]);
    circle(x, y, STICK_R); ctx.stroke();
    ctx.strokeStyle = 'rgba(255,107,107,0.4)'; circle(x, y, STICK_R * 0.7); ctx.stroke(); ctx.setLineDash([]);
    const k = (time * 0.8) % 1, a = -Math.PI / 4;
    ctx.fillStyle = 'rgba(255,107,107,0.4)'; circle(x + Math.cos(a) * STICK_R * k, y + Math.sin(a) * STICK_R * k, 20); ctx.fill();
    ctx.globalAlpha = 1;
    stickLabel('AIM + FIRE', x, y - STICK_R - 26, '#ff8f8f', 13);
    stickLabel('push to edge to fire', x, y - STICK_R - 10, 'rgba(232,238,252,0.8)', 11);
  }
}

