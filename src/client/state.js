
const DT = 1 / 20;
const STICK_R = 60;
const ORE_COLORS = [ // fill = the rock, edge = its lit rim, lo = its shadow side, spec = the ore showing through
  { fill: '#565566', edge: '#a5a2ad', lo: '#3d3b4f', spec: '#d8d6e0' },   // iron
  { fill: '#7a4830', edge: '#d9824a', lo: '#4e2c28', spec: '#ff9a4d' },   // copper
  { fill: '#3f687c', edge: '#9fdcf0', lo: '#2b4357', spec: '#e4faff' },   // ice
  { fill: '#7c642a', edge: '#efc044', lo: '#4f3d26', spec: '#ffdd55' },   // gold
  { fill: '#6e2a58', edge: '#ee55aa', lo: '#461c40', spec: '#ff8ad2' },   // plasma
  { fill: '#48307a', edge: '#a77dff', lo: '#2c1f50', spec: '#d3b4ff' },   // void
  { fill: '#62202a', edge: '#ff5d3d', lo: '#3c141f', spec: '#ffb15a' },   // volatile (explodes)
];
const ORE_NAMES = ['Iron', 'Copper', 'Ice', 'Gold', 'Plasma', 'Void Crystal', 'Volatile Rock'];
const VOLATILE = 6;
// Ship looks unlocked by career level (index = id sent as sk:[paint, trail]). Names are in STRINGS.
const PAINT_LEVELS = [1, 2, 4, 6, 9, 12, 16, 22];   // stock, stripes, split, chevron, camo, circuit, gold, void
const TRAIL_LEVELS = [1, 3, 5, 8, 14, 20];          // standard, twin, sparks, bubbles, ember, rainbow
const TRAIL_SWATCH = [['#ffb15a'], ['#5ff2f2'], ['#ffd166', '#ffffff'], ['#9fe8ff'], ['#ff7a2f', '#ff3b5c'], ['#ff5c7a', '#ffd166', '#3ee8a0', '#5ff2f2', '#b79dff']];
const EVENT_TYPES = ['ore2x', 'shower', 'giant', 'rush', 'freighter', 'blackhole', 'golden', 'derelict', 'meteor', 'supply', 'boss'];
const UPGRADES = [
  ['cargo', 'Cargo Hold', '+20% capacity'], ['mining', 'Mining Laser', '+15% speed, +10% range'],
  ['engines', 'Engines', '+8% speed, +12% accel'], ['shields', 'Shields', '+15% shields'],
  ['hull', 'Hull Plating', '+12% hull'], ['dmg', 'Weapon Damage', '+12% damage'], ['sys', 'Weapon Systems', '−10% cooldown'],
];
const UPGRADE_COST = [150, 300, 550, 900, 1400];
// Order matches WEAPON_IDS in server.js
const WEAPONS = [
  ['pulse', 'Pulse Cannon', 'Reliable all-rounder', 0, 'PULSE'],
  ['laser', 'Heat Laser', 'Beam heats up the longer you hold it on a target', 1400, 'HEAT'],
  ['scatter', 'Scatter Gun', 'Shotgun blast up close', 1200, 'SCAT'],
  ['missiles', 'Swarm Missiles', 'Lock on to who you aim at', 1800, 'MSL'],
  ['ion', 'Ion Lance', 'Drains shields, stalls engines', 2800, 'ION'],
  ['sniper', 'Sniper Beam', 'Hold to charge, long range', 2600, 'SNIPE'],
  ['drones', 'Combat Drones', 'Orbit you and auto-shoot', 2000, 'DRONE'],
  ['gravity', 'Gravity Well', 'Sucks ships into grinding debris, then explodes', 2400, 'GRAV'],
  ['chain', 'Chain Lightning', 'Arcs between nearby enemies', 2200, 'ZAP'],
  ['mines', 'Mine Layer', 'Drop blinking mines behind you', 1500, 'MINE'],
  ['ricochet', 'Ricochet Disc', 'Bounces off rocks and hits harder', 1900, 'DISC'],
  ['harpoon', 'Harpoon', 'Hook a ship and siphon its cargo', 2300, 'HOOK'],
];
const W_MISSILES = 3, W_SNIPER = 5, W_DRONES = 6;
const CORE_R = 420;

// ---------- Pixel art: icons + ship sprite ----------
// Icons are tiny bitmaps: '#' = lit pixel. Used as crisp SVG in buttons and drawn straight onto the canvas in game.
const ICONS = {
  sound: ['....#....', '...##..#.', '####.#..#', '####.#..#', '####.#..#', '...##..#.', '....#....'],
  soundHalf: ['....#....', '...##....', '####.#...', '####.#...', '####.#...', '...##....', '....#....'],
  soundOff: ['....#....', '...##....', '####.#.#.', '####..#..', '####.#.#.', '...##....', '....#....'],
  board: ['...##....', '...##....', '##.##....', '##.##.##.', '##.##.##.', '##.##.##.', '#########'],
  full: ['###...###', '#.......#', '#.......#', '.........', '#.......#', '#.......#', '###...###'],
  swap: ['......#..', '########.', '......#..', '.........', '..#......', '.########', '..#......'],
  close: ['#.....#', '.#...#.', '..#.#..', '...#...', '..#.#..', '.#...#.', '#.....#'],
  crown: ['#..#..#', '##.#.##', '#######', '#######'],
  swords: ['#.....#', '.#...#.', '..#.#..', '...#...', '..#.#..', '##...##', '##...##'],
  skull: ['.#####.', '#######', '#..#..#', '#######', '.##.##.', '.#.#.#.'],
  bubble: ['..#####..', '.#.....#.', '#...#...#', '#..###..#', '#..###..#', '#.#####.#', '#.#.#.#.#', '.#.....#.', '..#####..'], // you, in a bubble
  up: ['...#...', '..###..', '.#.#.#.', '...#...', '...#...', '...#...'],
};
function iconSVG(name, px = 3) {
  const rows = ICONS[name], h = rows.length, w = rows[0].length;
  let r = '';
  rows.forEach((row, y) => { for (let x = 0; x < w; x++) if (row[x] === '#') r += `<rect x="${x}" y="${y}" width="1" height="1"/>`; });
  return `<svg class="pxi" viewBox="0 0 ${w} ${h}" width="${w * px}" height="${h * px}" fill="currentColor" shape-rendering="crispEdges">${r}</svg>`;
}
// draw an icon on the canvas; x,y = top-left in screen px, px = screen px per icon pixel
function drawIcon(name, x, y, px, color) {
  const rows = ICONS[name];
  ctx.fillStyle = color;
  rows.forEach((row, iy) => { for (let ix = 0; ix < row.length; ix++) if (row[ix] === '#') ctx.fillRect(x + ix * px, y + iy * px, px, px); });
}
// The gunship seen from above (the same ship that stands in the hangar): long nose, teal cockpit, two guns,
// player-colored fins and stripe, two engines. It is a few flat shapes, drawn straight into pixels at each of
// 32 directions, so no angle turns into pixel mush. x = forward, y = to the right, in game pixels.
const both = p => [p, p.map(([x, y]) => [x, -y])]; // a part and its mirror image
const box = (x0, y0, x1, y1) => [[x0, y0], [x1, y0], [x1, y1], [x0, y1]];
const SHIP_SHAPES = [ // later ones lie on top
  ['G', both(box(-2, 3.6, 5.5, 5.6))], ['A', both([[-2, 3], [-9, 9.5], [-11.5, 9.5], [-8, 3]])],
  ['K', both(box(-10, 0.8, -7, 3.6))], ['F', both(box(-11.8, 1.2, -10, 3.2))],
  ['H', [[[-8, -4.4], [0, -4.4], [12.5, -0.8], [12.5, 0.8], [0, 4.4], [-8, 4.4]]]],
  ['A', [box(-5, -4.4, -2, 4.4)]],
  ['C', [Array.from({ length: 14 }, (_, i) => [2.2 + Math.cos(i * 0.4488) * 3.4, Math.sin(i * 0.4488) * 2.3])]], ['c', [box(2.5, -1.7, 4.8, -0.2)]],
].flatMap(([ch, parts]) => parts.map(p => [ch, p.map(([x, y]) => [x * 0.9, y * 0.9])]));
function insideShape(p, x, y) {
  let r = false;
  for (let i = 0, j = p.length - 1; i < p.length; j = i++) {
    const [a, b] = p[i], [c, d] = p[j];
    if ((b > y) !== (d > y) && x < (c - a) * (y - b) / (d - b) + a) r = !r;
  }
  return r;
}
const SHIP_N = 25; // sprite canvas size; the ship is centred in it
const shipSprites = new Map();
function mixHex(hex, to, k) {
  const a = parseInt(hex.slice(1), 16), b = parseInt(to.slice(1), 16);
  const c = i => Math.round(((a >> i) & 255) * (1 - k) + ((b >> i) & 255) * k);
  return `rgb(${c(16)},${c(8)},${c(0)})`;
}
// Paint jobs: only the hull metal changes, so the player's color stays on the core and you can still tell who is who
function paintPixel(paint, ch, x, y, color) {
  if (ch !== 'K' && ch !== 'M' && ch !== 'L') return null;
  const light = ch === 'L', k = ch === 'K', h = ((x >> 1) * 7 + (y >> 1) * 13 + (x >> 1) * (y >> 1)) % 5;
  if (paint === 1) return !k && x % 4 === 2 ? color : null;
  if (paint === 2) return !k && y > 7 ? mixHex(color, '#191320', light ? 0.1 : 0.3) : null;
  if (paint === 3) return !k && [6, 7, 10].includes(x + Math.abs(y - 7)) ? '#ffffff' : null;
  if (paint === 4) return k ? '#55704a' : ['#86a860', '#a8c474', '#688a50', '#cfc88e', '#86a860'][h];
  if (paint === 5) return k ? '#2f8086' : (x * 3 + y * 5) % 7 === 0 ? '#d8fff2' : light ? '#58c8c0' : '#3aa0a0';
  if (paint === 6) return k ? '#a87818' : (x + y) % 6 === 0 ? '#fff6cf' : light ? '#ffe08a' : '#e0a830';
  if (paint === 7) return k ? '#6440b0' : (x * 5 + y * 11) % 17 === 0 ? '#fff4ff' : light ? '#b88cff' : '#8a58e0';
  return null;
}
const shipGrids = []; // which part covers each pixel, worked out once per direction
function shipGrid(dir) {
  if (shipGrids[dir]) return shipGrids[dir];
  const N = SHIP_N, m = N / 2, cs = Math.cos(dir * Math.PI / 16), sn = Math.sin(dir * Math.PI / 16), grid = shipGrids[dir] = [];
  for (let py = 0; py < N; py++) for (let px = 0; px < N; px++) { // a pixel belongs to the shape that covers most of it
    if (Math.hypot(px + 0.5 - m, py + 0.5 - m) > 14) continue;
    const count = {}; let hit = 0, best = '';
    for (let j = 0; j < 4; j++) for (let i = 0; i < 4; i++) {
      const x = px + (i + 0.5) / 4 - m, y = py + (j + 0.5) / 4 - m, u = x * cs + y * sn, v = y * cs - x * sn;
      for (let k = SHIP_SHAPES.length - 1; k >= 0; k--) if (insideShape(SHIP_SHAPES[k][1], u, v)) {
        const ch = SHIP_SHAPES[k][0]; count[ch] = (count[ch] || 0) + 1; hit++;
        if (!best || count[ch] > count[best]) best = ch;
        break;
      }
    }
    if (hit >= 7) grid[py * N + px] = best;
  }
  return grid;
}
function shipSprite(color, paint = 0, dir = 0) {
  const key = color + paint + ':' + dir;
  let c = shipSprites.get(key);
  if (c) return c;
  const N = SHIP_N, m = N / 2, cs = Math.cos(dir * Math.PI / 16), sn = Math.sin(dir * Math.PI / 16), grid = shipGrid(dir);
  c = document.createElement('canvas'); c.width = c.height = N;
  const g = c.getContext('2d'), shade = mixHex(color, '#191320', 0.25), rimLow = mixHex(color, '#191320', 0.28);
  for (let py = 0; py < N; py++) for (let px = 0; px < N; px++) {
    const ch = grid[py * N + px], low = px + py - N + 1 > 3; // light falls from the top left whichever way it points
    let col = null;
    if (ch) {
      col = { H: low ? '#b9b6c6' : '#e6e3ea', G: '#8b899c', K: '#4a4760', F: '#efb144', A: low ? shade : color, C: '#2f6f73', c: '#86c9a4' }[ch];
      if (paint && ch === 'H') { // paint jobs follow the ship as it turns
        const x = px + 0.5 - m, y = py + 0.5 - m;
        col = paintPixel(paint, low ? 'M' : 'L', Math.floor((x * cs + y * sn + 9) / 1.6), Math.floor(y * cs - x * sn + 7.5), color) || col;
      }
    } else if ((px < N - 1 && grid[py * N + px + 1]) || (px && grid[py * N + px - 1]) || grid[(py + 1) * N + px] || grid[(py - 1) * N + px]) col = low ? rimLow : color; // rim in the player's color
    if (col) { g.fillStyle = col; g.fillRect(px, py, 1, 1); }
  }
  shipSprites.set(key, c);
  return c;
}
// draw the ship centred at screen (sx,sy), snapped to 32 directions and to the pixel grid
function drawShipSprite(color, sx, sy, angle, alpha, paint = 0) {
  const spr = shipSprite(color, paint, ((Math.round(angle / (Math.PI / 16)) % 32) + 32) % 32), half = SHIP_N / 2 * PIX;
  ctx.save();
  ctx.imageSmoothingEnabled = false;
  ctx.globalAlpha *= alpha;
  ctx.drawImage(spr, Math.round(sx / PIX) * PIX - half, Math.round(sy / PIX) * PIX - half, half * 2, half * 2);
  ctx.restore();
}

const $ = id => document.getElementById(id);
const canvas = $('game');
const mainCtx = canvas.getContext('2d');
let ctx = mainCtx; // points at the low-res pixel canvas while the world is drawn
// Pixel look: the world is drawn on a small canvas (1 game pixel = PIX screen px), then scaled up with hard edges.
// Text drawn in the world is collected and written afterwards at full resolution so it stays readable.
const pixCanvas = document.createElement('canvas');
const pixCtx = pixCanvas.getContext('2d', { alpha: false });
// The browser scales the small canvas up (crisp, and off the main thread); #game on top holds text and HUD.
pixCanvas.id = 'world';
pixCanvas.style.cssText = 'right:auto;bottom:auto;pointer-events:none';
canvas.parentNode.insertBefore(pixCanvas, canvas);
let PIX = 2;
const worldText = [];
for (const fn of ['fillText', 'strokeText']) {
  pixCtx[fn] = function (text, x, y, maxW) {
    worldText.push({ fn, text, x, y, maxW, m: this.getTransform(), font: this.font, align: this.textAlign, base: this.textBaseline,
      fill: this.fillStyle, stroke: this.strokeStyle, lw: this.lineWidth, alpha: this.globalAlpha, join: this.lineJoin });
  };
}
function flushWorldText() {
  const c = mainCtx, z = typeof HZ === 'number' ? HZ : 1; // computers with room draw the HUD bigger; small world text grows with it
  for (const t of worldText) {
    c.save();
    c.setTransform(t.m.a * PIX * DPR, t.m.b * PIX * DPR, t.m.c * PIX * DPR, t.m.d * PIX * DPR, t.m.e * PIX * DPR, t.m.f * PIX * DPR);
    const px = z > 1 && Math.abs(t.m.a * PIX - 1) < 0.01 && !t.m.b && /(\d+(?:\.\d+)?)px/.exec(t.font), k = px && px[1] <= 20 ? z : 1; // grown around the text's own anchor point
    if (k > 1) { c.translate(t.x, t.y); c.scale(k, k); c.translate(-t.x, -t.y); }
    c.font = t.font; c.textAlign = t.align; c.textBaseline = t.base; c.globalAlpha = t.alpha; c.lineJoin = t.join;
    if (t.fn === 'fillText') { c.fillStyle = t.fill; c.fillText(t.text, t.x, t.y, t.maxW); }
    else { c.strokeStyle = t.stroke; c.lineWidth = t.lw; c.strokeText(t.text, t.x, t.y, t.maxW); }
    c.restore();
  }
  worldText.length = 0;
}
function beginWorld() {
  ctx = pixCtx;
  pixCtx.setTransform(1, 0, 0, 1, 0, 0);
  pixCtx.setTransform(1 / PIX, 0, 0, 1 / PIX, 0, 0); // world code keeps drawing in screen px
}
function endWorld() {
  ctx = mainCtx;
  mainCtx.setTransform(DPR, 0, 0, DPR, 0, 0);
  mainCtx.clearRect(0, 0, W, H);
  flushWorldText();
}
// ---------- TV mode (party) ----------
let tv = 0;            // 1 = this screen is a TV: it watches, it has no ship (info and me stay null)
let party = null;      // { party, tv, soon } from the lobby message, null when no TV is involved
const cast = {         // written by cast.js, read by cast-ui.js / fx.js / audio.js / render-hud.js
  on: 0,               // 1 while the broadcast runs
  replay: 0,           // 1 while a replay is on screen
  rate: 1,             // speed of what is on screen (replay < 1)
  auto: 1,             // 0 = the host steers the camera
  shot: { kind: 'map', ids: [], x: 0, y: 0, view: 4300, at: 0 },
  board: [],           // rows, best first: { id, rank, move, score, gain, kills, deaths, flags, dead, away }  move = +2 up two, -1 down one, 0
  stats: new Map(),    // id -> { cv, heist, dock, rs, rv, ud, slots: [a, b], upg, dealt, trip, streak }
  vote: null,          // { left, types: [typeIdx, ...], picked: -1 }
  seen: new Map(),     // id -> seconds on camera
};
function tvMode(on) { tv = on ? 1 : 0; document.body.classList.toggle('tv', !!tv); resize(); }
let W = 0, H = 0, DPR = 1, SAL = 0, SAR = 0;
// A game pixel has to cover a whole number of monitor pixels, or it looks smeared (Windows at 125% or 150%, browser zoom). Phones are sharp enough as they are.
function crisp(v) { const d = window.devicePixelRatio || 1; return d <= 2 ? Math.max(1, Math.round(v * d)) / d : v; }
function resize() {
  DPR = Math.min(2, window.devicePixelRatio || 1);
  W = window.innerWidth; H = window.innerHeight;
  canvas.width = Math.round(W * DPR); canvas.height = Math.round(H * DPR);
  canvas.style.width = DPR === window.devicePixelRatio ? canvas.width / DPR + 'px' : ''; canvas.style.height = DPR === window.devicePixelRatio ? canvas.height / DPR + 'px' : ''; // never stretched by a fraction
  PIX = crisp(Math.max(2, Math.round(tv ? H / 360 : Math.min(W, H) / 190))); // medium pixels: ~190 game pixels top to bottom, a TV shows more of the map
  pixCanvas.width = Math.ceil(W / PIX); pixCanvas.height = Math.ceil(H / PIX);
  pixCanvas.style.width = pixCanvas.width * PIX + 'px'; pixCanvas.style.height = pixCanvas.height * PIX + 'px';
  const cs = getComputedStyle(document.documentElement);
  SAL = parseFloat(cs.getPropertyValue('--sal')) || 0;
  SAR = parseFloat(cs.getPropertyValue('--sar')) || 0;
}
window.addEventListener('resize', resize);
resize();
if (document.fonts) for (const f of ['400 12px "Press Start 2P"', '700 12px Silkscreen', '400 12px Silkscreen', '400 12px "Jersey 10"']) document.fonts.load(f).catch(() => {});

// ---------- State ----------
let ws = null, connected = false, everConnected = false;
let phase = 'menu';              // menu | lobby | playing | ended
let myId = null, lobbyCode = null, hostId = null, mode = 'ffa', results = null;
let players = new Map();
let world = { ast: new Map(), walls: [], neb: [], gates: [] };
let me = null, mePrev = null, info = null, global = null;
let pending = [], seq = 0;
let snaps = [];
let bases = [], loot = [];
const offset = { x: 0, y: 0 };
let rtt = 0, gameStartAt = 0, touchedOnce = false;
let boostQueued = false, shopDismissed = false, shopForced = false, shopTab = 'up', boardOpen = false;
let particles = [], floaters = [], killfeed = [], shots = [];
let arcs = [], rings = [], hitMarks = [], dmgNums = [];
let pickups = [], meteors = [];
let shake = 0, hurt = 0, prevHp = -1, coreFlare = 99, lostPts = 0;
let lastKillAt = 0, multi = 0, forceTut = false;
// phones shake less, and nothing shakes past the cap. hitStop slows the effects for a moment (never input or physics).
const addShake = a => { shake = Math.max(shake, Math.min(11, a) * (matchMedia('(pointer: coarse)').matches ? 0.65 : 1)); };
let hitStop = 0, punch = 0;
let pjSeen = new Set(); // a replay swaps in its own
const seenEvents = new Set();
let botDiff = 1;
let lastCam = { x: 0, y: 0 };
let srvClock = { st: 0, at: 0 }; // server match time, so drones orbit where the server has them

