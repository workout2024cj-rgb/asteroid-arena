
// ---------- small helpers ----------
const rand = (a, b) => a + Math.random() * (b - a);
const pick = arr => arr[Math.floor(Math.random() * arr.length)];
const dist = (a, b) => Math.hypot(a.x - b.x, a.y - b.y);
const r1 = v => Math.round(v * 10) / 10;
const r2 = v => Math.round(v * 100) / 100;
const r3 = v => Math.round(v * 1000) / 1000;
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

