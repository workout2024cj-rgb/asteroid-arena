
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
// Ship sprite (points right): heavy gunship, gunmetal hull with the player's color on the core, stripes and engines.
// K dark metal, M metal, L light metal, A player color, a dark player color, C cockpit, W glint, E engine glow
const SHIP_ART = [
  '...AAA...........',
  '..AAAAA..........',
  '.KMAAAMKKKKKKK...',
  'EKMAAAAAAAALLLK..',
  '.KMMMMMKKKKKKK...',
  '..KMMMMLLLK......',
  'EKMMaAAAMLLLLK...',
  'EKMaAAACCWLLLLLK.',
  'EKMMaAAAMLLLLK...',
  '..KMMMMLLLK......',
  '.KMMMMMKKKKKKK...',
  'EKMAAAAAAAALLLLK.',
  '.KMAAAMKKKKKKK...',
  '..AAAAA..........',
  '...AAA...........',
];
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
function shipSprite(color, paint = 0) {
  const key = paint ? color + paint : color;
  if (shipSprites.has(key)) return shipSprites.get(key);
  const h = SHIP_ART.length, w = SHIP_ART[0].length, c = document.createElement('canvas');
  c.width = w + 2; c.height = h + 2;
  const g = c.getContext('2d');
  // light hull, brighter on the upper half, so a ship stands out from space; a rim in the player's color
  const pal = { K: '#85839a', M: '#b9b6c6', L: '#e6e3ea', A: color, a: mixHex(color, '#191320', 0.25), C: mixHex(color, '#ffffff', 0.6), W: '#ffffff', E: mixHex(color, '#ffffff', 0.55) };
  const filled = (x, y) => y >= 0 && y < h && x >= 0 && x < w && SHIP_ART[y][x] !== '.';
  const rim = color, rimLow = mixHex(color, '#191320', 0.28); // outline: any empty pixel touching the ship
  for (let y = -1; y <= h; y++) for (let x = -1; x <= w; x++) {
    if (filled(x, y)) continue;
    if (filled(x + 1, y) || filled(x - 1, y) || filled(x, y + 1) || filled(x, y - 1)) { g.fillStyle = y < 7 ? rim : rimLow; g.fillRect(x + 1, y + 1, 1, 1); }
  }
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
    const ch = SHIP_ART[y][x];
    if (ch === '.') continue;
    g.fillStyle = (paint && paintPixel(paint, ch, x, y, color)) || pal[ch]; g.fillRect(x + 1, y + 1, 1, 1);
    if (y > 7 && 'KML'.includes(ch)) { g.fillStyle = 'rgba(25,19,32,0.24)'; g.fillRect(x + 1, y + 1, 1, 1); } // shadow side
  }
  shipSprites.set(key, c);
  return c;
}
// draw the sprite centred at screen (sx,sy) rotated by angle, snapped to 32 directions and to the pixel grid
function drawShipSprite(color, sx, sy, angle, alpha, paint = 0) {
  const spr = shipSprite(color, paint), step = Math.PI / 16;
  const a = Math.round(angle / step) * step;
  ctx.save();
  ctx.imageSmoothingEnabled = false;
  ctx.globalAlpha *= alpha;
  ctx.translate(Math.round(sx / PIX) * PIX, Math.round(sy / PIX) * PIX);
  ctx.rotate(a);
  ctx.drawImage(spr, -spr.width / 2 * PIX, -spr.height / 2 * PIX, spr.width * PIX, spr.height * PIX);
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
  const c = mainCtx;
  for (const t of worldText) {
    c.save();
    c.setTransform(t.m.a * PIX * DPR, t.m.b * PIX * DPR, t.m.c * PIX * DPR, t.m.d * PIX * DPR, t.m.e * PIX * DPR, t.m.f * PIX * DPR);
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
let W = 0, H = 0, DPR = 1, SAL = 0, SAR = 0;
function resize() {
  DPR = Math.min(2, window.devicePixelRatio || 1);
  W = window.innerWidth; H = window.innerHeight;
  canvas.width = Math.round(W * DPR); canvas.height = Math.round(H * DPR);
  PIX = Math.max(2, Math.round(Math.min(W, H) / 190)); // medium pixels: ~190 game pixels top to bottom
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
const pjSeen = new Set();
const seenEvents = new Set();
let botDiff = 1;
let lastCam = { x: 0, y: 0 };
let srvClock = { st: 0, at: 0 }; // server match time, so drones orbit where the server has them

