// ===== Shared physics: this is the only copy, the build puts it in both client and server =====
const SHIP_R = 14;
// Boost bar (safe to tweak; used by both the server and the phone's prediction)
const BOOST_DRAIN_S = 1.6;   // seconds a full bar lasts while boost is held
const BOOST_REFILL_S = 4;    // seconds to refill from empty to full
const BOOST_DELAY_S = 0.5;   // pause after boosting before the bar refills
const BOOST_UNLOCK = 0.25;   // after running dry, boost stays locked until the bar is this full
const BOOST_TAP_S = 0.2;     // a quick tap still gives a dash this long
const BOOST_KICK = 0.3;      // instant shove when boost starts, as a share of top speed
const BOOST_CD = 4;          // old cooldown, only still read by the old HUD button
// Boost numbers are kept as round as they are sent, or phone and server end a boost one step apart and the ship twitches
const tidy = (v, k) => Math.round(v * k) / k;
function step(s, inp, dt, walls, rocks) {
  let mx = inp.mx, my = inp.my;
  const m = Math.hypot(mx, my);
  if (m > 1) { mx /= m; my /= m; }
  const dis = s.dis > 0;
  if (dis) { mx = 0; my = 0; }
  // boost state: en = bar 0..1, bl = 1 while locked after running dry, bd = refill pause, oc = overcharge seconds (no drain)
  let en = s.en === undefined ? 1 : s.en, bl = s.bl || 0, bt = dis ? 0 : s.boostT;
  const oc = s.oc > 0;
  if (oc) bl = 0;
  let kick = false;
  if (!inp.b && bt < dt * 0.75) bt = 0; // let go: it stops now, only a tap plays out its short dash
  if (inp.b && !dis && !bl && (bt > 0 || oc || en > 0)) {
    if (bt <= 0) { bt = BOOST_TAP_S; kick = true; }
    bt = Math.max(bt, dt * 1.5); // stays lit for as long as it is held
  }
  if (s.wt > 0) { mx = 0; my = 0; bt = 0; s.vx *= 0.8; s.vy *= 0.8; } // standing by for Warp Home
  const boosting = bt > 0;
  if (boosting && m < 0.15) { mx = Math.cos(s.angle); my = Math.sin(s.angle); }
  if (kick) { const k = s.spd * BOOST_KICK / (Math.hypot(mx, my) || 1); s.vx += mx * k; s.vy += my * k; }
  if (s.hv) { const c = Math.hypot(s.x, s.y); if (c > 1) { s.vx -= s.x / c * s.hv * dt; s.vy -= s.y / c * s.hv * dt; } } // heavy twist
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
  if (boosting) {
    if (!oc) en -= dt / BOOST_DRAIN_S;
    s.bd = BOOST_DELAY_S;
    if (en <= 0) { en = 0; bl = 1; bt = 0; }
  } else if (bl && inp.b) ; // ran dry with the button still down: it refills once you let go, and never restarts by itself
  else if (s.bd > 0) s.bd = tidy(s.bd - dt, 100);
  else en = Math.min(1, en + dt * (s.rg || 1) / BOOST_REFILL_S);
  en = tidy(en, 1e4);
  if (bl && en >= BOOST_UNLOCK) bl = 0;
  s.en = en; s.bl = bl;
  s.boostT = Math.max(0, tidy(bt - dt, 100));
  if (s.oc > 0) s.oc = Math.max(0, tidy(s.oc - dt, 100));
  s.dis = Math.max(0, tidy(s.dis - dt, 100));
  if (m > 0.15) s.angle = Math.atan2(inp.my, inp.mx);
  const am = Math.hypot(inp.ax, inp.ay);
  s.aim = am > 0.25 ? Math.atan2(inp.ay, inp.ax) : s.angle;
}
// ====================================================================
