// ===== Shared physics: this is the only copy, the build puts it in both client and server =====
const BOOST_T = 0.5, BOOST_CD = 4, SHIP_R = 14;
function step(s, inp, dt, walls, rocks) {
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
  // asteroids are solid: ships bump off them instead of hiding inside
  if (rocks) {
    for (const k of rocks) {
      const ox = s.x - k.x, oy = s.y - k.y, min = k.r + SHIP_R;
      if (Math.abs(ox) > min || Math.abs(oy) > min) continue;
      const dd = Math.hypot(ox, oy);
      if (dd >= min) continue;
      const nx = dd > 0.001 ? ox / dd : 1, ny = dd > 0.001 ? oy / dd : 0;
      s.x = k.x + nx * min; s.y = k.y + ny * min;
      const vn = s.vx * nx + s.vy * ny;
      if (vn < 0) { s.vx -= vn * nx * 1.4; s.vy -= vn * ny * 1.4; }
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
