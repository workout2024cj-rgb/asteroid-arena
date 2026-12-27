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
  draw(ctx) { for (let y = 0; y < this.h; y++) for (let x = 0; x < this.w; x++) { const c = this.d[y * this.w + x]; if (c) { ctx.fillStyle = PAL[c] || c; ctx.fillRect(x, y, 1, 1); } } }
}
let seed = 7; const rnd = () => (seed = (seed * 16807) % 2147483647) / 2147483647;

function shipSide(col = 'o') { // the gunship from the side, parked on its landing legs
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
  p.rect(60, 21, 6, 1, 'w'); p.shade('L', 'w', null, 1, 3); return p.outline();
}
function keeper() { // the shopkeeper: a big four-eyed toad mechanic with welding goggles and an apron
  const p = new Pix(84, 84);
  p.ell(42, 74, 36, 28, 'm');                         // body
  p.ell(42, 38, 28, 22, 'm').ell(24, 20, 9, 9, 'm').ell(60, 20, 9, 9, 'm'); // head, eye bumps
  p.shade('m', 'g', 't', 1, 3);
  p.ell(42, 47, 22, 9, 'b').shade('b', 'c', 'B', 1, 2);     // pale mouth area
  p.line(24, 45, 34, 48, 'k').line(34, 48, 52, 48, 'k').line(52, 48, 62, 43, 'k'); // crooked grin
  p.rect(54, 48, 3, 3, 'y');                           // gold tooth
  p.line(60, 46, 71, 42, 'c').ell(74, 40, 4, 4, 'R').rect(72, 38, 2, 1, 'w'); // lollipop
  for (const x of [24, 60]) p.ell(x, 20, 6, 6, 'y').rect(x - 1, 16, 3, 9, 'k').set(x + 2, 17, 'w');
  p.rect(16, 17, 17, 3, 'm').rect(16, 19, 17, 1, 't');    // one sleepy eyelid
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

function hangar(w, h) {
  seed = 11; const p = new Pix(w, h), fy = h - 62; wall(p, fy);
  // the bay door: a big window onto the belt
  const wx = 14, wy = 24, ww = Math.min(226, w * .54 | 0), wh = fy - 32;
  p.rect(wx - 5, wy - 5, ww + 10, wh + 10, 'k').rect(wx - 4, wy - 4, ww + 8, wh + 8, 'S').rect(wx - 4, wy - 4, ww + 8, 1, 'L').rect(wx - 1, wy - 1, ww + 2, wh + 2, 'k'); space(p, wx, wy, ww, wh);
  const v = new Pix(ww, wh); v.ell(ww - 44, wh * .74, 27, 27, 'r').shade('r', null, 'n', 1, 14); for (const [o, c] of [[-13, 'o'], [-4, 'o'], [-2, 'B'], [8, 'o']]) for (let x = 0; x < ww; x++) if (v.get(x, wh * .74 + o) === 'r') v.set(x, wh * .74 + o, c);
  for (let a = 0; a < 6.283; a += .008) { const x = ww - 44 + Math.cos(a) * 43, y = wh * .74 + Math.sin(a) * 9 - Math.cos(a) * 7; if (Math.sin(a) > -.1 || Math.hypot(x - ww + 44, y - wh * .74) > 27) v.set(x, y, 'b').set(x, y + 1, 'B'); }
  p.put(v, wx, wy); for (const [r, x, y] of [[6, 14, 10], [3, 40, 6], [9, 74, wh - 26], [4, 104, 12], [2, 124, 30]]) if (y + 34 + r * 2 < wh) p.put(rock(r), wx + x, wy + y + 34);
  for (let i = 0; i < 3; i++) p.rect(wx + ww * (i + 1) / 4 | 0, wy, 2, wh, 'k').rect((wx + ww * (i + 1) / 4 | 0) - 1, wy, 1, wh, 'S');
  // pipes and a poster
  
  floor(p, fy); lamp(p, 250, 26, .8, 80);
  p.dither(56, h - 27, 104, 8, 'k', (u, q) => 1.1 - Math.hypot((u - .5) * 2, (q - .5) * 2)); p.put(shipSide('o'), 58, h - 66);
  p.put(crate(30, 24, 1), 10, h - 44).put(crate(20, 17), 14, h - 60); p.put(new Pix(16, 8).str(0, 0, CAT), 17, h - 67);
  const br = new Pix(16, 22).ell(8, 4, 7, 3, 'r').rect(1, 4, 15, 14, 'r').ell(8, 18, 7, 3, 'r').shade('r', 'o', null, 1, 2).rect(1, 9, 15, 2, 'y').outline(); p.put(br, 168, h - 46); 
  p.line(160, h - 24, 190, h - 20, 'k', 2).line(190, h - 20, 214, h - 26, 'k', 2);
  return p;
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
function shopScene(w, h) {
  seed = 5; const p = new Pix(w, h); wall(p, h); lamp(p, 62, 10, 1.1, 90);
  const cy = h - 40; p.put(keeper(), 18, cy - 78);
  // shelves
  const sx = 142, sw = w - sx - 10; for (let i = 0; i < 3; i++) { const y = 50 + i * 40; p.rect(sx, y, sw, 5, 'B').rect(sx, y, sw, 1, 'b').rect(sx, y + 5, sw, 2, 'k').dither(sx, y + 7, sw, 7, 'k', (u, v) => .9 - v); for (const bx of [sx + 8, sx + sw - 12]) p.poly([[bx, y + 6], [bx + 5, y + 6], [bx, y + 12]], 'r'); }
  // counter
  p.rect(0, cy, w, 40, 'B').rect(0, cy, w, 3, 'b').rect(0, cy, w, 1, 'c').rect(0, cy + 3, w, 1, 'k'); for (let y = cy + 12; y < h; y += 10) p.rect(0, y, w, 1, 'r'); for (let i = 0; i < 26; i++) p.rect(rnd() * w | 0, cy + 5 + rnd() * 33 | 0, 3 + rnd() * 9 | 0, 1, 'r');
  const jar = new Pix(14, 18).rect(1, 4, 12, 13, 't').rect(2, 6, 10, 9, 'g').rect(2, 1, 10, 3, 'R').rect(4, 9, 3, 3, 'y').rect(8, 11, 2, 2, 'o').outline(); p.put(jar, 112, cy - 16);
  return p;
}
// logo: any name, cut from rock. Letters come from a pixel font, then get lumpy edges, a lit top and a chunky side.
function logo(text, S = 3) {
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
return { PAL, Pix, shipSide, keeper, crate, rock, hangar, gun, shopScene, logo, CAT };
})();
