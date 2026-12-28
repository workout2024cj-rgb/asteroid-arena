// Hangar look: palette, pixel toolkit and scenes. Wrapped so its short names stay private. Owner: fx.
const ART = (() => {
// Hand-built pixel art toolkit + scenes. Everything is drawn from one 17-colour palette onto a low-res canvas.
const PAL = { k: '#191320', n: '#2a2036', d: '#43314d', p: '#6b4a63', r: '#94402f', o: '#d9692f', y: '#efb144', c: '#f5e6c4', b: '#c9ad84', B: '#8a6a52',
  m: '#55704a', t: '#2f6f73', g: '#86c9a4', s: '#3d3b4f', S: '#69677c', L: '#a5a2ad', R: '#c9333d', w: '#fffaf0' };
class Pix {
  constructor(w, h) { this.w = w; this.h = h; this.d = new Array(w * h).fill(null); }
  set(x, y, c) { x |= 0; y |= 0; if (x >= 0 && y >= 0 && x < this.w && y < this.h) this.d[y * this.w + x] = c; return this; }
  get(x, y) { return x >= 0 && y >= 0 && x < this.w && y < this.h ? this.d[y * this.w + x] : null; }
  rect(x, y, w, h, c) { for (let j = 0; j < h; j++) for (let i = 0; i < w; i++) this.set(x + i, y + j, c); return this; }
  ell(cx, cy, rx, ry, c) { for (let y = Math.floor(cy - ry); y <= cy + ry; y++) for (let x = Math.floor(cx - rx); x <= cx + rx; x++) if (((x - cx) / rx) ** 2 + ((y - cy) / ry) ** 2 <= 1) this.set(x, y, c); return this; }
  poly(pts, c) { const ys = pts.map(p => p[1]); for (let y = Math.min(...ys); y <= Math.max(...ys); y++) { const xs = []; for (let i = 0; i < pts.length; i++) { const [x1, y1] = pts[i], [x2, y2] = pts[(i + 1) % pts.length]; if ((y1 <= y + .5) !== (y2 <= y + .5)) xs.push(x1 + (y + .5 - y1) / (y2 - y1) * (x2 - x1)); } xs.sort((a, b) => a - b); for (let i = 0; i + 1 < xs.length; i += 2) for (let x = Math.round(xs[i]); x < Math.round(xs[i + 1]); x++) this.set(x, y, c); } return this; }
  line(x1, y1, x2, y2, c, t = 1) { const n = Math.max(Math.abs(x2 - x1), Math.abs(y2 - y1), 1); for (let i = 0; i <= n; i++) this.rect(Math.round(x1 + (x2 - x1) * i / n), Math.round(y1 + (y2 - y1) * i / n), t, t, c); return this; }
  str(x, y, rows) { rows.forEach((r, j) => [...r].forEach((ch, i) => { if (ch !== '.') this.set(x + i, y + j, ch); })); return this; }
  // light from the top left: pixels near the top edge of a colour get lighter, near the bottom edge darker
  shade(col, light, dark, a = 1, b = 2) { const src = this.d.slice(), at = (x, y) => x >= 0 && y >= 0 && x < this.w && y < this.h ? src[y * this.w + x] : null; for (let y = 0; y < this.h; y++) for (let x = 0; x < this.w; x++) { if (at(x, y) !== col) continue; if (light && (at(x, y - a) !== col || at(x - a, y) !== col) && at(x, y + b) === col) this.set(x, y, light); else if (dark && (at(x, y + b) !== col || at(x + b, y) !== col)) this.set(x, y, dark); } return this; }
  outline(c = 'k') { const s = this.d.slice(), at = (x, y) => x >= 0 && y >= 0 && x < this.w && y < this.h ? s[y * this.w + x] : null; for (let y = 0; y < this.h; y++) for (let x = 0; x < this.w; x++) if (!at(x, y) && (at(x + 1, y) || at(x - 1, y) || at(x, y + 1) || at(x, y - 1))) this.set(x, y, c); return this; }
  put(o, x, y, flip) { for (let j = 0; j < o.h; j++) for (let i = 0; i < o.w; i++) { const c = o.d[j * o.w + (flip ? o.w - 1 - i : i)]; if (c) this.set(x + i, y + j, c); } return this; }
  dither(x, y, w, h, c, f) { const M = [0, 8, 2, 10, 12, 4, 14, 6, 3, 11, 1, 9, 15, 7, 13, 5]; for (let j = 0; j < h; j++) for (let i = 0; i < w; i++) if (f(i / w, j / h) * 16 > M[((y + j) & 3) * 4 + ((x + i) & 3)]) this.set(x + i, y + j, c); return this; }
  draw(ctx, ox = 0, oy = 0) { const d = this.d; for (let y = 0; y < this.h; y++) for (let x = 0; x < this.w;) { const c = d[y * this.w + x]; let n = 1; while (x + n < this.w && d[y * this.w + x + n] === c) n++; if (c) { ctx.fillStyle = PAL[c] || c; ctx.fillRect(ox + x, oy + y, n, 1); } x += n; } } // whole runs at once
  canvas() { const c = document.createElement('canvas'); c.width = this.w; c.height = this.h; this.draw(c.getContext('2d')); return c; }
  big(k) { const p = new Pix(this.w * k, this.h * k); for (let y = 0; y < p.h; y++) for (let x = 0; x < p.w; x++) p.d[y * p.w + x] = this.d[(y / k | 0) * this.w + (x / k | 0)]; return p; }
}
let seed = 7; const rnd = () => (seed = (seed * 16807) % 2147483647) / 2147483647;

function shipSide(col = PAL.o, paint = 0) { // the gunship from the side, parked on its landing legs
  const p = new Pix(96, 46);
  p.rect(26, 34, 3, 8, 's').rect(22, 41, 11, 2, 'S').rect(58, 34, 3, 8, 's').rect(54, 41, 11, 2, 'S');
  p.poly([[8, 17], [22, 11], [62, 11], [76, 20], [82, 26], [76, 32], [20, 34], [8, 30]], 'L');
  p.poly([[8, 25], [78, 25], [80, 28], [74, 32], [20, 34], [8, 30]], 'S');
  p.poly([[18, 11], [10, 1], [22, 1], [36, 11]], col);
  p.poly([[50, 11], [58, 5], [66, 7], [76, 19], [54, 19]], 't').poly([[54, 12], [59, 7], [63, 8], [60, 13]], 'g');
  p.rect(26, 15, 20, 7, col).rect(30, 17, 3, 3, 'c').rect(34, 17, 3, 3, 'c'); // stripe with tally marks
  p.rect(2, 16, 7, 6, 's').rect(2, 24, 7, 6, 's').rect(1, 17, 2, 4, 'o').rect(1, 25, 2, 4, 'o');
  p.rect(44, 28, 34, 4, 's').rect(76, 27, 14, 2, 'S').rect(76, 31, 14, 2, 'S').rect(89, 27, 3, 6, 's');
  for (const [x, y] of [[14, 20], [14, 28], [48, 23], [40, 27], [30, 27], [68, 23]]) p.set(x, y, 's');
  p.line(20, 24, 52, 24, 's').line(50, 20, 50, 24, 's');
  p.rect(60, 21, 6, 1, 'w'); p.shade('L', 'w', null, 1, 3); paintOn(p, col, paint, 8, 11, 4.4, 1.6); return p.outline();
}
// the same paint jobs as in the match, stretched over a side view
function paintOn(p, col, paint, ox, oy, kx, ky) { if (paint) for (let y = oy; y < p.h; y++) for (let x = ox; x < p.w; x++) { const c = p.get(x, y); if (c === 'L' || c === 'S') { const n = paintPixel(paint, c === 'L' ? 'L' : 'M', (x - ox) / kx | 0, (y - oy) / ky | 0, col); if (n) p.set(x, y, n); } } }
function shipSmall(col = PAL.o, paint = 0) { // for the line-up: same ship, fewer pixels
  const p = new Pix(40, 22);
  p.rect(12, 15, 2, 5, 's').rect(10, 19, 6, 1, 'S').rect(25, 15, 2, 5, 's').rect(23, 19, 6, 1, 'S');
  p.poly([[3, 7], [9, 5], [27, 5], [34, 9], [37, 12], [33, 15], [9, 16], [3, 14]], 'L').poly([[3, 12], [35, 12], [33, 15], [9, 16], [3, 14]], 'S');
  p.poly([[8, 5], [4, 0], [10, 0], [16, 5]], col).poly([[22, 5], [26, 2], [29, 3], [34, 9], [24, 9]], 't').rect(26, 3, 2, 2, 'g');
  p.rect(11, 7, 9, 3, col).rect(0, 7, 3, 3, 's').rect(0, 11, 3, 3, 's').rect(20, 13, 16, 2, 's').rect(35, 13, 4, 1, 'S');
  paintOn(p, col, paint, 3, 5, 2, .75); return p.outline();
}
function laugh() { // pointing and crying with laughter: Tera shows it when you can't pay
  const p = new Pix(46, 32), T = '#8fd3ff';
  p.ell(28, 17, 13, 13, 'y').shade('y', 'c', 'o', 1, 2);
  p.poly([[20, 16], [37, 14], [36, 22], [31, 27], [25, 26], [21, 22]], 'k').poly([[22, 16], [36, 15], [35, 18], [23, 19]], 'w').ell(28, 24, 3, 2, 'R'); // open mouth, teeth, tongue
  p.line(19, 12, 22, 10, 'k', 2).line(22, 10, 25, 12, 'k', 2).line(31, 11, 34, 8, 'k', 2).line(34, 8, 37, 10, 'k', 2); // eyes squeezed shut
  const hand = new Pix(18, 12).rect(1, 4, 9, 3, 'y').ell(12, 6, 4, 4, 'y').rect(9, 8, 5, 1, 'o').rect(1, 6, 8, 1, 'o').outline();
  const slap = new Pix(12, 12).ell(6, 7, 4, 3, 'y').rect(3, 1, 2, 5, 'y').rect(6, 0, 2, 5, 'y').rect(9, 2, 2, 5, 'y').outline();
  p.outline().put(hand, 0, 13).put(slap, 34, 0);
  for (const [x, y] of [[14, 7], [16, 4], [41, 17], [43, 21]]) p.rect(x, y, 2, 2, T);
  return p;
}
function keeper(blink, talk, mood) { // the shopkeeper: a big four-eyed toad mechanic with welding goggles and an apron. mood = she is on TV: '', bored, thrilled or unimpressed
  const p = new Pix(84, 84), air = mood !== undefined, wide = mood === 'thrilled' ? 1 : 0, look = { bored: -3, unimpressed: 3 }[mood] || 0;
  p.ell(42, 74, 36, 28, 'm');                         // body
  p.ell(42, 38, 28, 22, 'm').ell(24, 20, 9, 9, 'm').ell(60, 20, 9, 9, 'm'); // head, eye bumps
  p.shade('m', 'g', 't', 1, 3);
  p.ell(42, 47, 22, 9, 'b').shade('b', 'c', 'B', 1, 2);     // pale mouth area
  if (air && talk) p.ell(42, 48, 6 + talk * 4, talk * 3, 'k').rect(36, 47 + talk * 2, 12, 2, 'R').rect(48, 48 - talk * 2, 3, 3, 'y');
  else if (wide) p.poly([[24, 42], [60, 42], [52, 52], [32, 52]], 'k').rect(27, 43, 30, 2, 'w').rect(36, 49, 12, 2, 'R').rect(48, 43, 3, 3, 'y');
  else if (look) p.line(27, 48 + (look > 0) * 3, 36, 48, 'k').line(36, 48, 50, 48, 'k').line(50, 48, 58, 48 + (look > 0) * 3, 'k').rect(50, 49, 3, 3, 'y');
  else { p.line(24, 45, 34, 48, 'k').line(34, 48, 52, 48, 'k').line(52, 48, 62, 43, 'k'); if (talk) p.ell(42, 50, 9, 3, 'k').rect(38, 51, 8, 2, 'R'); p.rect(54, 48, 3, 3, 'y'); } // crooked grin, gold tooth
  if (!air) p.line(60, 46, 71, 42, 'c').ell(74, 40, 4, 4, 'R').rect(72, 38, 2, 1, 'w'); // lollipop
  for (const x of [24, 60]) {
    p.ell(x, 20, 6 + wide, 6 + wide, 'y').rect(x - 1 + look - wide, 16, 3 + wide * 2, 9, 'k').rect(x + 2 + look - wide, 17, 1 + wide, 1 + wide, 'w');
    // one eyelid for every mood: skin over all of the eye above it, never outside the eye, lower at the sides so it follows the eyeball
    const lid = look > 0 ? x < 30 ? 22 : 18 : look ? 21 : !wide && x < 30 ? 19 : 0;
    if (lid) for (let i = -6; i < 7; i++) for (let y = 14, l = lid + (Math.abs(i) > 3); y <= l; y++) if ('ykw'.includes(p.get(x + i, y) || '-')) p.set(x + i, y, y < l ? 'm' : 't');
    if (blink) p.ell(x, 20, 6, 6, 'm').rect(x - 5, 21, 11, 1, 'k');
  }
  p.rect(20, 28, 44, 4, 'B').ell(33, 30, 7, 6, 's').ell(33, 30, 5, 4, 'o').ell(51, 30, 7, 6, 's').ell(51, 30, 5, 4, 'o').line(30, 29, 33, 27, 'y').line(48, 29, 51, 27, 'y'); // goggles
  p.poly([[26, 60], [58, 60], [66, 84], [18, 84]], 'r').shade('r', 'o', null, 1, 2); // apron
  p.rect(34, 68, 16, 10, 'B').rect(35, 69, 14, 8, 'r').line(38, 64, 38, 72, 'L', 2).rect(36, 62, 6, 3, 'L').line(45, 65, 45, 72, 'y', 2);
  p.line(27, 60, 23, 54, 'B', 2).line(57, 60, 61, 54, 'B', 2);
  for (const [x, y] of [[17, 40], [20, 44], [66, 36], [63, 33], [14, 66], [70, 68], [74, 73]]) p.rect(x, y, 2, 2, 't');
  return p.outline();
}
const CAT = ['..k..k..........', '.kokkok.........', '.koooookkkkkk...', '.kkokkooroorook.', '.koooooooooooook', '..kkkooooooroook', '.....kkkkkkkkook', '..........kkkkk.'];
function crate(w, h, mark) { const p = new Pix(w, h); p.rect(1, 1, w - 2, h - 2, 'B'); for (let y = 1; y < h - 1; y += 5) p.rect(1, y, w - 2, 1, 'r'); p.rect(1, 1, 3, h - 2, 'b').rect(w - 4, 1, 3, h - 2, 'b').rect(1, 1, w - 2, 1, 'c'); if (mark) p.rect((w >> 1) - 4, (h >> 1) - 3, 8, 6, 'c').rect((w >> 1) - 2, (h >> 1) - 1, 4, 2, 'r'); return p.outline(); }
function rock(r, a = 'B', hi = 'b', lo = 'd') { const p = new Pix(r * 2 + 4, r * 2 + 4), pts = []; for (let i = 0; i < 9; i++) { const t = i / 9 * 6.283, q = r * (0.72 + rnd() * 0.3); pts.push([Math.round(r + 2 + Math.cos(t) * q), Math.round(r + 2 + Math.sin(t) * q)]); } p.poly(pts, a).shade(a, hi, lo, 1, Math.max(2, r >> 1)); for (let i = 0; i < r / 3; i++) { const x = r + rnd() * r * .7 | 0, y = r + rnd() * r * .7 | 0; if (p.get(x, y)) p.rect(x, y, 2, 1, lo).set(x, y + 1, hi); } return p.outline(); }

function space(p, x, y, w, h) {
  p.rect(x, y, w, h, 'k').dither(x, y, w, h, 'n', (u, v) => 1.25 - Math.hypot(u - .35, (v - .7) * .8) * 1.9).dither(x, y, w, h, 'd', (u, v) => .85 - Math.hypot(u - .3, (v - .85) * .8) * 2.1);
  for (let i = 0; i < w * h / 190; i++) p.set(x + rnd() * w, y + rnd() * h, rnd() < .2 ? 'c' : rnd() < .5 ? 'p' : 'b');
}
function wall(p, floorY) {
  p.rect(0, 0, p.w, floorY, 'd');
  for (let x = 0; x < p.w; x += 44) { p.rect(x, 0, 1, floorY, 'n').rect(x + 1, 0, 1, floorY, 'p'); for (let y = 8; y < floorY; y += 26) p.set(x + 4, y, 'p').set(x + 40, y, 'p').set(x + 4, y + 1, 'n').set(x + 40, y + 1, 'n'); }
  p.dither(0, floorY - 40, p.w, 40, 'n', (u, v) => v * .75).dither(0, 0, p.w, 26, 'n', (u, v) => .8 - v);
}
function floor(p, y) { p.rect(0, y, p.w, p.h - y, 's').rect(0, y, p.w, 1, 'k').rect(0, y + 1, p.w, 1, 'S'); for (let i = 0; i < p.w; i += 12) p.poly([[i, y + 3], [i + 6, y + 3], [i + 3, y + 7], [i - 3, y + 7]], 'y'); p.rect(0, y + 7, p.w, 1, 'k'); for (let i = -12; i < 26; i++) p.line(p.w / 2 + (i - 7) * 26, y + 8, p.w / 2 + (i - 7) * 52, p.h, 'n'); p.rect(0, y + 22, p.w, 1, 'n').rect(0, y + 42, p.w, 1, 'n').dither(0, y + 8, p.w, p.h - y - 8, 'n', (u, v) => v * .7); }
function lamp(p, x, len, spread, h) { p.rect(x, 0, 1, len, 'k').poly([[x - 9, len + 6], [x - 4, len], [x + 5, len], [x + 10, len + 6]], 'm').rect(x - 9, len + 6, 19, 1, 'k').rect(x - 4, len + 7, 9, 2, 'c'); const P = p; for (let j = 0; j < h; j++) { const w = 6 + j * spread | 0; for (let i = -w; i <= w; i++) { const xx = x + i, yy = len + 9 + j; if (((xx + yy * 2) & 3) === 0 && rnd() < .8 * (1 - j / h)) { const c = P.get(xx, yy); const up = { n: 'd', d: 'p', s: 'S', k: 'n', B: 'b' }[c]; if (up) P.set(xx, yy, up); } } } }

// ---- scenes: {base picture, anchors (art px), frame(t) -> a key, draw(ctx, t) for the moving bits} ----
const still = (base, anchors) => ({ base, anchors, frame: () => 0, draw() {} });
function floorShadow(p, x, y, w) { p.dither(x, y, w, 8, 'k', (u, q) => 1.1 - Math.hypot((u - .5) * 2, (q - .5) * 2)); }
function barrel(p, x, y) { p.put(new Pix(16, 22).ell(8, 4, 7, 3, 'r').rect(1, 4, 15, 14, 'r').ell(8, 18, 7, 3, 'r').shade('r', 'o', null, 1, 2).rect(1, 9, 15, 2, 'y').outline(), x, y); }
// the cat's tail flicks now and then, the lamp flickers
function hangarTail(g, base, w, h, t) {
  const up = [0, 1, 0, 0, 1, 1][(t >> 2) % 6], lx = 14 + Math.min(226, w * .54 | 0) + 10;
  g.drawImage(base, 31, h - 68, 3, 6, 31, h - 68, 3, 6);
  g.fillStyle = PAL.k; g.fillRect(31, h - 66 - up * 2, 3, 3 + up * 2); g.fillStyle = PAL.o; g.fillRect(32, h - 65 - up * 2, 1, 2 + up * 2);
  g.drawImage(base, lx - 4, 33, 9, 2, lx - 4, 33, 9, 2);
  if (t % 47 === 3 || t % 47 === 5) { g.fillStyle = PAL.B; g.fillRect(lx - 4, 33, 9, 2); }
}
// Out of the window: two pilots chase and shoot each other past the rocks, and now and then one blows up.
// Everything follows from the frame number t, one pass every 6 seconds.
const CHASERS = ['#5ff2f2', '#ff5c7a', '#ffd166', '#b79dff', '#3ee8a0', '#ff8cf0'];
function chase(g, t, x0, y0, w, h) {
  t += 14; // the first frame (and the still one) already has them in view
  const n = t / 48 | 0, f = t % 48, dir = n & 1 ? -1 : 1, lane = y0 + Math.round(h * 0.72 + n * 37 % Math.max(1, h * 0.18)) /* low enough to pass under the name and pitch */, dies = n % 3 === 2, boom = 20;
  const at = (i, back) => { const u = i * 8 - 16 - back; return [Math.round(dir > 0 ? x0 + u : x0 + w - u), lane + Math.round(Math.sin((i - back / 8) / 3 + n) * 5)]; };
  const ship = (p, color) => { g.drawImage(shipSprite(color, 0, dir > 0 ? 0 : 16), p[0] - 12, p[1] - 12); g.fillStyle = f & 1 ? PAL.y : PAL.o; g.fillRect(p[0] - dir * 12 - 1, p[1] - 1, 3, 2); };
  const lead = CHASERS[n % 6], tail = CHASERS[(n + 2 + n % 3) % 6];
  if (!dies || f < boom) ship(at(f, 0), lead);
  else if (f < boom + 9) { // it blows up: a flash, then bits flying apart
    const [x, y] = at(boom, 0), k = f - boom;
    if (k < 2) { g.fillStyle = PAL.w; g.fillRect(x - 6, y - 4, 12, 8); g.fillRect(x - 4, y - 6, 8, 12); }
    for (let i = 0; i < 10; i++) { const a = i * 0.63 + n, r = 3 + k * (2 + i % 3); g.fillStyle = [lead, PAL.y, PAL.o][i % 3]; g.fillRect(Math.round(x + Math.cos(a) * r), Math.round(y + Math.sin(a) * r), k < 5 ? 3 : 2, k < 5 ? 3 : 2); }
  }
  ship(at(f, 36), tail);
  if (!dies || f <= boom) for (let i = f - 2; i <= f; i++) if (i % 3 === 0) { const p = at(i, 36), x = p[0] + dir * (13 + (f - i) * 11); if ((x - at(f, 0)[0]) * dir < -6) { g.fillStyle = tail; g.fillRect(x - 2, p[1], 5, 1); } }
}
function hangarScene(w, h, d) {
  seed = 11; const p = new Pix(w, h), fy = h - 62; wall(p, fy);
  // the bay door: a big window onto the belt
  const wx = 14, wy = 24, ww = Math.min(226, w * .54 | 0), wh = fy - 32;
  p.rect(wx - 5, wy - 5, ww + 10, wh + 10, 'k').rect(wx - 4, wy - 4, ww + 8, wh + 8, 'S').rect(wx - 4, wy - 4, ww + 8, 1, 'L').rect(wx - 1, wy - 1, ww + 2, wh + 2, 'k'); space(p, wx, wy, ww, wh);
  const v = new Pix(ww, wh); v.ell(ww - 44, wh * .74, 27, 27, 'r').shade('r', null, 'n', 1, 14); for (const [o, c] of [[-13, 'o'], [-4, 'o'], [-2, 'B'], [8, 'o']]) for (let x = 0; x < ww; x++) if (v.get(x, wh * .74 + o) === 'r') v.set(x, wh * .74 + o, c);
  for (let a = 0; a < 6.283; a += .008) { const x = ww - 44 + Math.cos(a) * 43, y = wh * .74 + Math.sin(a) * 9 - Math.cos(a) * 7; if (Math.sin(a) > -.1 || Math.hypot(x - ww + 44, y - wh * .74) > 27) v.set(x, y, 'b').set(x, y + 1, 'B'); }
  p.put(v, wx, wy);
  floor(p, fy); lamp(p, wx + ww + 10, 26, .8, 80);
  if (d.ship !== false) { floorShadow(p, 56, h - 27, 104); p.put(shipSide(d.color, d.paint), 58, h - 66); }
  p.put(crate(30, 24, 1), 10, h - 44).put(crate(20, 17), 14, h - 60); p.put(new Pix(16, 8).str(0, 0, CAT), 17, h - 67);
  barrel(p, 168, h - 46); p.line(160, h - 24, 190, h - 20, 'k', 2).line(190, h - 20, 214, h - 26, 'k', 2);
  const rocks = [[6, 14, 44, 9], [3, 90, 40, 5], [9, 150, wh + 8, 14], [4, 40, 46, 7], [2, 190, 64, 3]].map(([r, x, y, sp]) => ({ c: rock(r).canvas(), far: r < 5, x, y: Math.max(2, Math.min(wh - r * 2 - 4, y)), sp }));
  const planet = v.canvas();
  const bars = [1, 2, 3].map(i => wx + ww * i / 4 | 0);
  return {
    base: p, anchors: { ship: [58, h - 66, 96, 46], window: [wx, wy, ww, wh], floorY: fy },
    frame: t => t, draw(g, t, base) {
      g.save(); g.beginPath(); g.rect(wx, wy, ww, wh); g.clip();
      const put = r => g.drawImage(r.c, wx + ((r.x + (t * r.sp / 40 | 0)) % (ww + 24)) - 20, wy + r.y);
      for (const r of rocks) if (r.far) put(r);
      g.drawImage(planet, wx, wy); chase(g, t, wx, wy, ww, wh); // small rocks are far behind the planet, big ones pass in front
      for (const r of rocks) if (!r.far) put(r);
      g.restore();
      for (const x of bars) { g.fillStyle = PAL.k; g.fillRect(x, wy, 2, wh); g.fillStyle = PAL.S; g.fillRect(x - 1, wy, 1, wh); }
      hangarTail(g, base, w, h, t);
    },
  };
}
// ships parked at the launch line, one per player
function lobbyScene(w, h, d) {
  seed = 31; const p = new Pix(w, h), fy = Math.min(h - 34, h * (d.floor || .74) | 0); wall(p, fy);
  const dw = Math.min(260, w - 60), dx = (w - dw) >> 1; p.rect(dx - 4, 20, dw + 8, fy - 20, 'k').rect(dx - 3, 21, dw + 6, fy - 21, 'S'); space(p, dx, 26, dw, fy - 26);
  for (let i = 1; i < 4; i++) p.rect(dx + dw * i / 4 | 0, 26, 2, fy - 26, 'k');
  floor(p, fy); lamp(p, 30, 14, .7, 70); lamp(p, w - 30, 14, .7, 70);
  const ships = d.ships || [], n = ships.length, cell = Math.min(64, (w - 16) / Math.max(1, n)), x0 = (w - cell * n) / 2, spots = [];
  ships.forEach((s, i) => { const x = Math.round(x0 + cell * i + (cell - 40) / 2), y = fy + 4 + (cell < 41 && i & 1 ? 8 : 0); floorShadow(p, x, y + 17, 40); p.put(shipSmall(s.color, s.paint), x, y); spots.push([Math.round(x0 + cell * i), y + 22, Math.floor(cell)]); });
  return still(p, { spots, floorY: fy });
}
function paintScene(w, h, d) {
  seed = 19; const p = new Pix(w, h), fy = h - 56; wall(p, fy); floor(p, fy); lamp(p, w * .3 | 0, 16, 1.1, h - 70);
  const ship = shipSide(d.color, d.paint), big = w > 360 ? ship.big(2) : ship, x = Math.max(6, (w * .34 | 0) - (big.w >> 1)), y = h - 24 - big.h;
  floorShadow(p, x, y + big.h - 6, big.w); p.put(big, x, y); barrel(p, x + big.w - 8, h - 34); p.put(crate(20, 17), 8, h - 24);
  return still(p, { ship: [x, y, big.w, big.h], floorY: fy });
}
// ---- Hangar TV: a scrappy station built from what was lying around ----
function hazard(p, x, y, w, h) { for (let j = 0; j < h; j++) for (let i = 0; i < w; i++) p.set(x + i, y + j, (i + j) % 10 < 5 ? 'y' : 'k'); return p; }
function steel(w, h) { const p = new Pix(w, h).rect(1, 1, w - 2, h - 2, 'S').rect(1, 1, w - 2, 1, 'L').rect(1, h - 3, w - 2, 2, 's'); for (const x of [4, w - 6]) p.rect(x, 4, 2, 2, 's').rect(x, h - 6, 2, 2, 's'); return p.outline(); }
function paper(w, h) { const p = new Pix(w, h).rect(1, 3, w - 2, h - 4, 'c').rect(1, h - 2, w - 2, 1, 'b').outline(); for (const x of [6, w - 18]) p.rect(x, 0, 12, 5, 'b').rect(x, 0, 12, 1, 'y'); return p; } // held up with tape
// Tera at her commentator desk, 100 x 98 art pixels
const TALKING = [0, 1, 2, 1, 2, 0, 1, 2, 2, 1];
function deskScene(w, h) {
  const heads = {}, x0 = w - 100 >> 1, y0 = h - 98;
  const head = (mood, blink, mouth) => heads[[mood, blink, mouth]] = heads[[mood, blink, mouth]] || (() => {
    const p = new Pix(90, 88), cup = new Pix(12, 20).ell(6, 10, 4, 8, 'r').shade('r', 'o', null, 1, 2).rect(5, 6, 2, 7, 'y').outline();
    for (let a = 3.1; a < 6.3; a += .01) p.rect(45 + Math.cos(a) * 32, 38 + Math.sin(a) * 26, 3, 3, a < 4.7 ? 'L' : 'S'); // headset
    p.outline().put(keeper(blink, mouth, mood), 3, 4).put(cup, 9, 31).put(cup, 69, 31);
    return p.line(16, 50, 20, 57, 'k', 3).line(20, 57, 27, 59, 'k', 3).line(17, 50, 21, 58, 'L').line(21, 58, 27, 60, 'L').put(new Pix(9, 8).ell(4, 4, 3, 2, 'R').set(3, 3, 'w').outline(), 27, 56).canvas();
  })();
  const front = hazard(new Pix(100, 34).put(crate(98, 25), 1, 9).put(steel(100, 7), 0, 6), 2, 14, 96, 4).rect(37, 17, 26, 15, 'k').rect(38, 18, 24, 13, 'c').rect(44, 22, 12, 7, 'k').rect(45, 23, 8, 5, 't').rect(46, 24, 2, 1, 'w').set(54, 24, 'R').line(47, 19, 49, 21, 'k').line(53, 19, 51, 21, 'k') // the station's sign: a little TV
    .put(new Pix(22, 7).rect(3, 1, 18, 4, 'c').rect(1, 3, 18, 3, 'w').rect(4, 4, 9, 1, 'B').outline(), 34, 0).canvas();
  const mug = new Pix(18, 22).line(8, 9, 11, 4, 'c').ell(11, 4, 3, 3, 'R').set(10, 3, 'w').rect(12, 12, 4, 6, 't').rect(12, 14, 2, 2, 'k').rect(3, 10, 9, 10, 'c').rect(3, 13, 9, 3, 'o').outline().canvas(); // her lollipop waits in the mug
  const hand = new Pix(18, 11).ell(8, 4, 6, 3, 'm').rect(2, 5, 3, 4, 'm').rect(7, 6, 3, 4, 'm').rect(12, 5, 3, 4, 'm').shade('m', 'g', 't', 1, 1).outline().canvas();
  const now = t => { const left = talkUntil - Date.now(), mood = left > -1500 ? talkMood : '', on = left > 0; return [mood, t % 34 < 2 && mood !== 'thrilled' ? 1 : 0, on ? TALKING[t % 10] : 0, on && t & 2 ? 1 : 0, mood === 'thrilled' ? 1 + (t >> 1 & 1) : 0]; };
  return {
    clear: 1, base: new Pix(1, 1), anchors: { tera: [x0 + 8, y0 + 8, 84, 58], desk: [x0, y0 + 64, 100, 34] },
    frame: t => now(t).join(), draw(g, t) {
      const [mood, blink, mouth, bob, up] = now(t);
      g.drawImage(head(mood, blink, mouth), x0 + 5, y0 + 1 + bob + (mood === 'bored' ? 3 : 0));
      g.drawImage(front, x0, y0 + 64); g.drawImage(mug, x0 + 82, y0 + 50);
      g.drawImage(hand, x0 + 8, y0 + 62 - (up ? up * 9 - 9 : bob * 2)); g.drawImage(hand, x0 + 62, y0 + 62 - (up ? 18 - up * 9 : 0)); // she taps while she talks and waves when thrilled
    },
  };
}
// Left the join ticket, right the hangar filling up, four pilots to a row, below a plate for the settings
let parked = 0; const rolled = [];
function tvlobbyScene(w, h, d) {
  seed = 37; const p = new Pix(w, h), by = h - 32, fy = by - 78, tw = Math.min(124, w * .34 | 0), x0 = tw + 14, rw = w - x0 - 6, wx = x0 + 10, ww = rw - 20, wh = fy - 32, cell = rw / 4;
  wall(p, fy); p.rect(wx - 4, 16, ww + 8, wh + 10, 'k').rect(wx - 3, 17, ww + 6, wh + 6, 'S').rect(wx - 3, 17, ww + 6, 1, 'L'); hazard(p, wx - 3, 20 + wh, ww + 6, 5); space(p, wx, 20, ww, wh); floor(p, fy);
  for (const u of [1, 3]) lamp(p, x0 + cell * u | 0, 8, .8, 60);
  hazard(p.put(steel(tw + 4, by - 10), 3, 5), 4, 7, tw + 2, 3); p.put(paper(tw - 8, by - 22), 9, 11); hazard(p.put(steel(w, 32), 0, by), 1, by + 1, 12, 30);
  const ships = (d.ships || []).slice(0, 8), n = ships.length, at = ships.map((s, i) => [Math.round(x0 + cell * (i & 3)), fy + 9 + (i >> 2) * 37]), pics = ships.map(s => shipSmall(s.color, s.paint).canvas());
  for (let i = parked; i < n; i++) rolled[i] = calm.matches ? -99 : tick; parked = n; // new pilots roll in from the right
  const cam = new Pix(44, 50).line(20, 24, 6, 47, 's', 2).line(22, 24, 22, 47, 'S', 2).line(24, 24, 38, 47, 's', 2).put(crate(26, 18), 13, 7).rect(4, 10, 10, 11, 'S').rect(4, 10, 10, 2, 'L').rect(1, 8, 4, 15, 's').rect(1, 11, 2, 8, 't').ell(20, 4, 4, 3, 's').ell(31, 4, 4, 3, 's').outline().canvas();
  return {
    base: p, anchors: { ticket: [15, 18, tw - 20, by - 38], strip: [18, by + 4, w - 24, 24], spots: at.map(([x, y]) => [x, y + 22, cell | 0]), floorY: fy },
    frame: t => t, draw(g, t) {
      g.save(); g.beginPath(); g.rect(wx, 20, ww, wh); g.clip(); chase(g, t, wx, 20, ww, wh); g.restore();
      g.fillStyle = PAL.k; for (let i = 1; i < 4; i++) g.fillRect(wx + ww * i / 4 | 0, 20, 2, wh);
      if (n < 8) { g.drawImage(cam, w - 50, by - 52); if (t & 4) { g.fillStyle = PAL.R; g.fillRect(w - 22, by - 41, 3, 3); } } // the studio camera stands on the last free place
      pics.forEach((c, i) => { const k = Math.max(0, 14 - t + rolled[i]), x = at[i][0] + (cell - 40 >> 1) + k * k; g.drawImage(c, x, at[i][1] - (k & 1)); });
    },
  };
}
const NUM = ['.##.###..##..##..##..##.####', '###...##..##.##.##..##..####', '###...##..##.##...##..#####.']; // 1 2 3, four pixels to a row
function podiumScene(w, h, d) { // first in the middle, on whatever could be stacked
  seed = 43; const p = new Pix(w, h), fy = h - 34, bw = Math.min(112, (w - 12) / 3 | 0), mid = w >> 1, anchors = { floorY: fy }, sag = x => 13 + Math.sin(x / w * 9.42) ** 2 * 7 | 0; wall(p, fy);
  for (let x = 0; x < w; x++) p.set(x, sag(x), 'k'); for (let x = 8, i = 0; x < w - 8; x += 15) p.poly([[x, sag(x)], [x + 9, sag(x)], [x + 4, sag(x) + 9]], 'coyRg'[i++ % 5]); // paper scraps on a string
  floor(p, fy); lamp(p, mid, 18, 1.2, fy - 40);
  (d.ships || []).slice(0, 3).forEach((s, i) => {
    const x = mid - (bw >> 1) + [0, -bw, bw][i], bh = [86, 64, 50][i], y = fy + 8 - bh, ph = Math.min(44, bh - 13), sx = x + (bw - 96 >> 1);
    p.put(crate(bw, bh), x, y).put(steel(bw, 9), x, y); if (!i) hazard(p, x + 1, y + 9, bw - 2, 5);
    p.put(paper(bw - 10, ph), x + 5, y + bh - ph - 3).put(new Pix(6, 9).str(1, 1, NUM[i].replace(/#/g, i ? 'c' : 'y').match(/.{4}/g)).outline().big(2), x + 2, y - 4).put(shipSide(s.color, s.paint), sx, y - 43);
    anchors['p' + (i + 1)] = [x + 9, y + bh - ph + 3, bw - 18, ph - 9]; anchors['s' + (i + 1)] = [sx, y - 43, 96, 46];
  });
  const bits = Array.from({ length: 60 }, () => [rnd() * w | 0, rnd() * h | 0, 1 + rnd() * 2, 'oyRgc'[rnd() * 5 | 0]]); // confetti
  return { base: p, anchors, frame: t => t, draw(g, t) { for (const [x, y, v, c] of bits) { const f = t + x & 2 ? 1 : 0; g.fillStyle = PAL[c]; g.fillRect(x + f, (y + t * v | 0) % h, 1 + f, 2 - f); } } };
}
// the shop without the toad and the counter, which are drawn on top
function shopParts(w, h) {
  seed = 5; const p = new Pix(w, h); wall(p, h); lamp(p, 62, 10, 1.1, 90);
  const cy = h - 40, sx = 142, sw = w - sx - 10, shelves = [0, 1, 2].map(i => Math.round(cy * (.33 + .26 * i)));
  for (const y of shelves) { p.rect(sx, y, sw, 5, 'B').rect(sx, y, sw, 1, 'b').rect(sx, y + 5, sw, 2, 'k').dither(sx, y + 7, sw, 7, 'k', (u, v) => .9 - v); for (const bx of [sx + 8, sx + sw - 12]) p.poly([[bx, y + 6], [bx + 5, y + 6], [bx, y + 12]], 'r'); }
  const front = new Pix(w, 58), c = 18;
  front.rect(0, c, w, 40, 'B').rect(0, c, w, 3, 'b').rect(0, c, w, 1, 'c').rect(0, c + 3, w, 1, 'k'); for (let y = c + 12; y < c + 40; y += 10) front.rect(0, y, w, 1, 'r'); for (let i = 0; i < 26; i++) front.rect(rnd() * w | 0, c + 5 + rnd() * 33 | 0, 3 + rnd() * 9 | 0, 1, 'r');
  front.put(new Pix(14, 18).rect(1, 4, 12, 13, 't').rect(2, 6, 10, 9, 'g').rect(2, 1, 10, 3, 'R').rect(4, 9, 3, 3, 'y').rect(8, 11, 2, 2, 'o').outline(), 112, c - 16);
  return { p, front, cy, c, shelves, sx, sw };
}
function shopScene(w, h) { const q = shopParts(w, h); return q.p.put(keeper(), 18, q.cy - 78).put(q.front, 0, q.cy - q.c); }
function shopLive(w, h) {
  const q = shopParts(w, h), { cy, c } = q;
  const toads = [keeper(), keeper(true), keeper(false, true), keeper(true, true)].map(k => k.canvas()), fc = q.front.canvas();
  const face = t => (t % 34 < 2 ? 1 : 0) + (Date.now() < talkUntil && t & 1 ? 2 : 0);
  return {
    base: q.p, anchors: { counterY: cy, shelves: q.shelves, shelfX: q.sx, shelfW: q.sw, bubble: [18, cy - 80] },
    frame: face, draw(g, t) { g.drawImage(toads[face(t)], 18, cy - 78); g.drawImage(fc, 0, cy - c); },
  };
}
function board(w, h) { // cork notice board
  seed = 13; const p = new Pix(w, h); p.rect(1, 1, w - 2, h - 2, 'B').shade('B', 'b', 'r', 1, 1); for (let i = 0; i < w * h / 76; i++) p.set(3 + rnd() * (w - 7), 3 + rnd() * (h - 7), rnd() < .5 ? 'b' : 'r');
  return p.rect(1, 1, w - 2, 3, 'r').rect(1, h - 4, w - 2, 3, 'r').rect(1, 1, 3, h - 2, 'r').rect(w - 4, 1, 3, h - 2, 'r').rect(1, 1, w - 2, 1, 'o').outline();
}
function endScene(w, h, d) {
  seed = 41; const p = new Pix(w, h), fy = h - 56; wall(p, fy); floor(p, fy);
  const bx = Math.max(128, w * .4 | 0), bw = w - bx - 8, bh = h - 24; p.put(board(bw, bh), bx, 10);
  const x = Math.max(8, (bx - 96) >> 1), y = h - 62; lamp(p, x + 48, 12, .9, y - 26); floorShadow(p, x, y + 40, 100); p.put(shipSide(d.color, d.paint), x, y);
  for (let i = 0; i < 70; i++) p.rect(x - 4 + rnd() * 108 | 0, h - 20 + rnd() * 17 | 0, 2, 1, 'oyRgc'[rnd() * 5 | 0]); // confetti
  return still(p, { ship: [x, y, 96, 46], board: [bx, 10, bw, bh] });
}
const GUNS = { // one little drawing per weapon
  pulse: p => p.rect(4, 6, 14, 5, 'L').rect(16, 7, 9, 3, 'S').rect(7, 11, 4, 5, 'B').rect(8, 7, 5, 2, 'o'),
  scatter: p => p.rect(3, 6, 10, 6, 'B').rect(12, 5, 11, 3, 'L').rect(12, 9, 11, 3, 'S').rect(22, 4, 3, 9, 's').rect(6, 12, 4, 4, 'B'),
  laser: p => p.rect(3, 6, 12, 6, 'R').rect(5, 7, 6, 2, 'y').rect(15, 7, 8, 4, 'S').ell(24, 9, 2, 3, 'o').rect(6, 12, 4, 4, 's'),
  mines: p => p.ell(14, 9, 7, 6, 's').shade('s', 'S', null).rect(13, 1, 3, 3, 'L').rect(5, 8, 3, 3, 'L').rect(21, 8, 3, 3, 'L').rect(13, 14, 3, 3, 'L').rect(12, 7, 5, 4, 'R').set(13, 8, 'w'),
  missiles: p => { for (const y of [3, 8, 13]) p.rect(5, y, 13, 3, 'c').poly([[18, y], [22, y + 1], [22, y + 2], [18, y + 3]], 'R').rect(3, y - 1, 3, 5, 'o'); return p; },
  ricochet: p => p.ell(14, 9, 9, 7, 'y').shade('y', 'c', 'o').ell(14, 9, 4, 3, 'k').rect(13, 1, 2, 2, 'L').rect(23, 9, 2, 2, 'L').rect(4, 7, 2, 2, 'L'),
  drones: p => p.ell(9, 7, 5, 4, 'L').rect(7, 6, 4, 2, 't').rect(2, 2, 14, 1, 'S').ell(20, 12, 4, 3, 'L').rect(19, 11, 3, 2, 't').rect(14, 8, 12, 1, 'S'),
  chain: p => p.poly([[14, 0], [6, 9], [12, 9], [9, 17], [21, 7], [14, 7], [19, 0]], 'y').shade('y', 'c', 'o'),
  harpoon: p => p.line(3, 14, 18, 5, 'B', 2).poly([[16, 2], [25, 1], [21, 9]], 'L').line(3, 15, 9, 16, 'b').line(9, 16, 15, 14, 'b'),
  gravity: p => p.ell(14, 9, 9, 7, 'p').ell(14, 9, 6, 5, 'd').ell(14, 9, 3, 3, 'k').rect(4, 6, 3, 1, 'c').rect(20, 12, 4, 1, 'c').rect(15, 2, 3, 1, 'b'),
  sniper: p => p.rect(1, 8, 26, 3, 's').rect(3, 7, 9, 5, 'm').rect(9, 3, 9, 3, 'S').rect(17, 3, 2, 3, 't').rect(6, 12, 4, 4, 'B'),
  ion: p => p.rect(4, 5, 11, 8, 't').rect(6, 6, 7, 3, 'g').rect(15, 7, 5, 4, 'L').rect(20, 4, 2, 10, 'S').rect(23, 6, 2, 6, 'g').rect(7, 13, 4, 3, 's') };
function gun(id) { return GUNS[id](new Pix(28, 18)).outline(); }
// upgrades and items for the shop shelves
Object.assign(GUNS, {
  cargo: p => p.put(crate(20, 14, 1), 4, 3),
  mining: p => p.rect(3, 7, 9, 6, 'y').rect(12, 8, 6, 4, 'S').poly([[18, 5], [26, 10], [18, 15]], 'L').rect(5, 13, 4, 4, 's'),
  engines: p => p.poly([[8, 4], [18, 4], [21, 14], [5, 14]], 'S').rect(10, 1, 6, 3, 'L').rect(7, 14, 12, 2, 's').poly([[9, 16], [17, 16], [13, 18]], 'o'),
  shields: p => p.poly([[5, 2], [23, 2], [21, 11], [14, 17], [7, 11]], 't').poly([[9, 4], [19, 4], [18, 10], [14, 13], [10, 10]], 'g'),
  hull: p => p.rect(4, 3, 20, 13, 'S').rect(5, 4, 18, 5, 'L').rect(6, 5, 2, 2, 's').rect(20, 5, 2, 2, 's').rect(6, 12, 2, 2, 's').rect(20, 12, 2, 2, 's'),
  dmg: p => p.poly([[14, 1], [17, 6], [24, 4], [20, 10], [25, 15], [17, 13], [13, 17], [11, 12], [3, 14], [8, 9], [5, 3], [12, 6]], 'R').ell(14, 9, 3, 3, 'y'),
  sys: p => p.ell(14, 9, 7, 7, 'L').ell(14, 9, 3, 3, 'k').rect(13, 0, 3, 3, 'L').rect(13, 15, 3, 3, 'L').rect(5, 8, 3, 3, 'L').rect(21, 8, 3, 3, 'L'),
  decoy: p => p.poly([[6, 9], [12, 4], [22, 9], [12, 14]], 't').rect(9, 8, 8, 2, 'g').rect(2, 5, 3, 1, 'g').rect(1, 9, 4, 1, 'g').rect(2, 13, 3, 1, 'g'),
  insurance: p => p.rect(7, 1, 14, 16, 'c').rect(9, 4, 10, 1, 'B').rect(9, 7, 10, 1, 'B').rect(9, 10, 6, 1, 'B').ell(18, 13, 3, 3, 'R'),
  warp: p => p.ell(14, 9, 10, 8, 'p').ell(14, 9, 7, 6, 'c').ell(14, 9, 5, 4, 'p').ell(14, 9, 2, 2, 'w'),
});
// The bubble shield: you, in a bubble. A tiny ship floats in a glass globe on a brass clamp. The same drawing on the shelf and on the map.
// 4 idle frames: the ship bobs, its engines flicker, the lamp blinks. Glass colors are shared with the bubble around ships (fx.js).
const MINI = ['.....w.....', '....cwc....', '....ctc....', '...cctcb...', '...ccwcb...', '..cccwcbb..', '.cccLwLbbb.', '.cc.LsL.bb.'];
function bubbleItem(f = 0) {
  const p = new Pix(23, 25).ell(11, 10, 9.4, 9.4, 'g').ell(11, 10, 8.4, 8.4, 't');
  for (let y = 0; y < 12; y++) for (let x = 0; x < 13 - y; x++) if (p.get(x, y) === 'g') p.set(x, y, '#d8fff2'); // lit rim
  const y = f === 1 || f === 2 ? 5 : 6;
  p.str(6, y, MINI).rect(10, y + 8, 1, f & 1 ? 1 : 2, 'o').rect(12, y + 8, 1, f & 1 ? 2 : 1, 'y');
  p.rect(5, 4, 3, 2, 'w').rect(4, 6, 2, 2, 'w').set(4, 10, 'w').line(17, 14, 15, 16, 'g'); // gloss, loose dot, counter-gleam
  return p.str(2, 14, ['y.................o', 'yy...............oo', 'yy...............oo', '.yy.............oo.', '.yyy...........ooo.', '..yyyyyyyyyyooooo..', '....yyyooooooor....', '.....rrr' + (f & 1 ? 'www' : 'RRR') + 'rrr.....', '....yyyyooooooo....']).outline();
}
const good = id => id === 'bubble' ? bubbleItem() : gun(id);
function paintCan(paint = 0, col = PAL.o) { // the can shows the paint job on its label
  const p = new Pix(20, 22).rect(2, 5, 16, 15, 'L').rect(2, 9, 16, 7, 'S').ell(9.5, 5, 8, 3, 'S').ell(9.5, 5, 6, 2, col).rect(13, 5, 3, 8, col).rect(2, 19, 16, 1, 'S');
  if (paint) for (let y = 10; y < 16; y++) for (let x = 3; x < 17; x++) if (p.get(x, y) === 'S') { const n = paintPixel(paint, y > 12 ? 'M' : 'L', x - 3, y - 5, col); if (n) p.set(x, y, n); }
  return p.outline();
}
// logo: any name, cut from rock. Letters come from a pixel font, then get lumpy edges, a lit top and a chunky side.
function logoPix(text, S = 3) {
  const c = document.createElement('canvas'), lines = text.toUpperCase().split(' '), cw = Math.max(...lines.map(l => l.length)) * 9 + 2; c.width = cw; c.height = lines.length * 10; const g = c.getContext('2d', { willReadFrequently: true });
  g.font = "8px 'Press Start 2P'"; g.textBaseline = 'top'; g.fillStyle = '#fff'; lines.forEach((l, i) => [...l].forEach((ch, j) => g.fillText(ch, 1 + ((cw - 2 - l.length * 9) >> 1) + j * 9, i * 10 + 1)));
  const im = g.getImageData(0, 0, c.width, c.height).data, p = new Pix(c.width * S + 6, c.height * S + 10); seed = 23;
  const jig = Array.from({ length: 40 }, () => Math.round(rnd() * 3 - 1.5));
  for (let y = 0; y < c.height; y++) for (let x = 0; x < c.width; x++) if (im[(y * c.width + x) * 4 + 3] > 110) p.rect(x * S + 2, y * S + 3 + jig[(x / 9 | 0) + (y / 10 | 0) * 17], S, S, 'c');
  const q = p.d.slice(); for (let y = 0; y < p.h; y++) for (let x = 0; x < p.w; x++) if (q[y * p.w + x]) { const e = !p.get(x - 1, y) + !p.get(x + 1, y) + !p.get(x, y - 1) + !p.get(x, y + 1); if (e >= 2 && rnd() < .55) p.set(x, y, null); }
  const o = new Pix(p.w, p.h + 3); for (let k = 3; k > 0; k--) for (let y = 0; y < p.h; y++) for (let x = 0; x < p.w; x++) if (p.get(x, y)) o.set(x, y + k, 'r');
  for (let y = 0; y < p.h; y++) for (let x = 0; x < p.w; x++) if (p.get(x, y)) o.set(x, y, ((y - 3) % (10 * S)) > 4.6 * S ? 'o' : 'y'); 
  for (let y = 0; y < p.h; y++) for (let x = 0; x < p.w; x++) if (p.get(x, y) && !p.get(x, y - 1)) o.set(x, y, 'c'); for (let i = 0; i < 70; i++) { const x = rnd() * o.w | 0, y = rnd() * o.h | 0; if (o.get(x, y) === 'o') o.rect(x, y, 2, 1, 'r'); }
  return o.outline();
}
function logo(text, maxW = 600) { // a <canvas> at the biggest whole scale that fits, redrawn once the pixel font has loaded
  const c = document.createElement('canvas'), make = () => { const p = logoPix(text), k = Math.max(1, Math.floor(maxW / p.w)); c.width = p.w; c.height = p.h; c.style.cssText = `width:${p.w * k}px;height:${p.h * k}px;image-rendering:pixelated`; p.draw(c.getContext('2d')); };
  make(); if (document.fonts && !document.fonts.check("8px 'Press Start 2P'")) document.fonts.load("8px 'Press Start 2P'").then(make);
  return c;
}
// ---- show(host, kind, data): a scene that fills an element, sized and animated by itself ----
const BUILD = { hangar: hangarScene, lobby: lobbyScene, paint: paintScene, shop: shopLive, end: endScene, desk: deskScene, tvlobby: tvlobbyScene, podium: podiumScene };
const calm = window.matchMedia ? matchMedia('(prefers-reduced-motion: reduce)') : { matches: false };
const shown = new Set(), cache = new Map();
let timer = 0, tick = 0, talkUntil = 0, talkMood = '';
function render(a) {
  const host = a.host, cw = host.clientWidth || window.innerWidth, ch = host.clientHeight || window.innerHeight; if (!cw || !ch) return false; // hidden: size for the window, so the anchors always exist
  const S = crisp(Math.max(1, a.kind === 'desk' ? Math.floor(Math.min(cw / 100, ch / 98)) : Math.min(Math.round(ch / 200), Math.floor(cw / 330)))), w = Math.ceil(cw / S), h = Math.ceil(ch / S);
  const key = a.kind + w + 'x' + h + JSON.stringify(a.data), size = key + S; a.canvas.style.position = getComputedStyle(host).position === 'fixed' ? 'fixed' : 'absolute'; // fixed: the last cut-off pixels must not make the screen scroll
  if (size === a.key) return false;
  let sc = cache.get(key);
  if (!sc) { sc = BUILD[a.kind](w, h, a.data); sc.base = sc.base.canvas(); cache.set(key, sc); if (cache.size > 8) cache.delete(cache.keys().next().value); }
  a.key = size; a.scene = sc; a.last = -1;
  const c = a.canvas; c.width = w; c.height = h; c.style.width = w * S + 'px'; c.style.height = h * S + 'px';
  const L = a.L, box = ([x, y, bw, bh]) => ({ x: x * S, y: y * S, w: bw * S, h: bh * S });
  for (const k in L) if (k !== 'onresize') delete L[k]; // no places left over from another scene
  L.S = S; L.w = w * S; L.h = h * S;
  for (const k in sc.anchors) { const v = sc.anchors[k]; L[k] = k === 'spots' ? v.map(([x, y, sw]) => ({ x: x * S, y: y * S, w: sw * S })) : k === 'shelves' ? v.map(y => y * S) : k === 'bubble' ? { x: v[0] * S, y: v[1] * S } : Array.isArray(v) ? box(v) : v * S; }
  paint(a, true);
  return true;
}
function paint(a, force) {
  const t = calm.matches ? 2 : tick, f = a.scene.frame(t);
  if (!force && f === a.last) return;
  a.last = f; const g = a.canvas.getContext('2d'); if (a.scene.clear) g.clearRect(0, 0, a.canvas.width, a.canvas.height); g.drawImage(a.scene.base, 0, 0); a.scene.draw(g, t, a.scene.base);
}
function tock() {
  tick++;
  for (const a of shown) {
    if (!a.host.isConnected) shown.delete(a);
    else if (a.scene && !document.hidden && a.host.getClientRects().length) paint(a);
  }
}
function show(host, kind, data = {}) {
  let a = host._art;
  if (!a) {
    const canvas = document.createElement('canvas'); canvas.style.cssText = 'position:absolute;left:0;top:0;pointer-events:none;image-rendering:pixelated';
    host.insertBefore(canvas, host.firstChild); a = host._art = { host, canvas, L: {} }; shown.add(a);
    // also runs when a hidden screen opens or the window changes size
    if (window.ResizeObserver) new ResizeObserver(() => { if (!a.kind || !host.clientWidth) return; render(a); if (a.told !== a.key) { a.told = a.key; if (a.L.onresize) a.L.onresize(a.L); } }).observe(host);
  }
  a.kind = kind; a.data = data; render(a);
  if (!timer) timer = setInterval(tock, 125);
  return a.L;
}
const talk = (ms = 1400, mood = '') => { talkUntil = Date.now() + ms; talkMood = mood; };
return { PAL, Pix, show, talk, hangar: (w, h, d) => hangarScene(w, h, d || {}).base, shopScene, board, shipSide, shipSmall, keeper, laugh, crate, rock, gun, good, bubbleItem, paintCan, logo, logoPix, CAT };
})();
