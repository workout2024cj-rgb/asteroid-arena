
const DT = 1 / 20;
const INTERP_DELAY = 110;
const STICK_R = 60;
const ORE_COLORS = [
  { fill: '#40454d', edge: '#8a929c', spec: '#c3cad4' },   // iron
  { fill: '#4b3627', edge: '#b06c3c', spec: '#ff9a4d' },   // copper
  { fill: '#2b4655', edge: '#7fc6e6', spec: '#d4f4ff' },   // ice
  { fill: '#4a4020', edge: '#d1a832', spec: '#ffdd55' },   // gold
  { fill: '#46203f', edge: '#d8489f', spec: '#ff6cc8' },   // plasma
  { fill: '#2a1f46', edge: '#9d6dff', spec: '#d3b4ff' },   // void
];
const ORE_NAMES = ['Iron', 'Copper', 'Ice', 'Gold', 'Plasma', 'Void Crystal'];
const EVENT_TYPES = ['ore2x', 'shower', 'giant', 'rush', 'freighter', 'blackhole', 'golden', 'derelict', 'meteor'];
const EVENT_TEXT = {
  ore2x: ['Double Ore Zone opens in 10s', 'Double Ore Zone is open!'],
  shower: ['Rare asteroid shower incoming', 'Rare asteroids have landed!'],
  giant: ['A giant Void Crystal is coming', 'Giant Void Crystal spotted!'],
  rush: ['', 'Resource Rush! Deliveries pay +50%'],
  freighter: ['Cargo freighter arriving in 10s', 'Freighter in range: blow it up!'],
  blackhole: ['Black hole forming in 10s', 'Black hole! Rich plasma on its edge'],
  golden: ['', 'FINAL 3 MINUTES: deliveries score double!'],
  derelict: ['A derelict ship is drifting in: 10s', 'Derelict ship! Shoot it open for crates'],
  meteor: ['Meteor storm incoming in 10s', 'Meteor storm! Dodge the red markers, grab the ore'],
};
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
  '...KKK...........',
  '..KMLMK..........',
  '.KMMAMMKKKKKKK...',
  'EKMMAMMLLLLLLLK..',
  '.KMMMMMKKKKKKK...',
  '..KMMMMLLLK......',
  'EKMMaAAAMLLLLK...',
  'EKMaAAACCWLLLLLK.',
  'EKMMaAAAMLLLLK...',
  '..KMMMMLLLK......',
  '.KMMMMMKKKKKKK...',
  'EKMMAMMLLLLLLLK..',
  '.KMMAMMKKKKKKK...',
  '..KMLMK..........',
  '...KKK...........',
];
const shipSprites = new Map();
function mixHex(hex, to, k) {
  const a = parseInt(hex.slice(1), 16), b = parseInt(to.slice(1), 16);
  const c = i => Math.round(((a >> i) & 255) * (1 - k) + ((b >> i) & 255) * k);
  return `rgb(${c(16)},${c(8)},${c(0)})`;
}
function shipSprite(color) {
  if (shipSprites.has(color)) return shipSprites.get(color);
  const h = SHIP_ART.length, w = SHIP_ART[0].length, c = document.createElement('canvas');
  c.width = w + 2; c.height = h + 2;
  const g = c.getContext('2d');
  const pal = { K: '#2a2850', M: '#545680', L: '#9699c8', A: color, a: mixHex(color, '#0c0a26', 0.45), C: '#0c0a26', W: '#c4fdff', E: mixHex(color, '#ffffff', 0.55) };
  const filled = (x, y) => y >= 0 && y < h && x >= 0 && x < w && SHIP_ART[y][x] !== '.';
  g.fillStyle = '#0c0a26'; // outline: any empty pixel touching the ship
  for (let y = -1; y <= h; y++) for (let x = -1; x <= w; x++) {
    if (filled(x, y)) continue;
    if (filled(x + 1, y) || filled(x - 1, y) || filled(x, y + 1) || filled(x, y - 1)) g.fillRect(x + 1, y + 1, 1, 1);
  }
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
    const ch = SHIP_ART[y][x];
    if (ch === '.') continue;
    g.fillStyle = pal[ch]; g.fillRect(x + 1, y + 1, 1, 1);
  }
  shipSprites.set(color, c);
  return c;
}
// draw the sprite centred at screen (sx,sy) rotated by angle, snapped to 32 directions and to the pixel grid
function drawShipSprite(color, sx, sy, angle, alpha) {
  const spr = shipSprite(color), step = Math.PI / 16;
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
let hitStop = 0, punch = 0, twist = 'none';
const pjSeen = new Set();
const seenEvents = new Set();
let botDiff = 1;
let lastCam = { x: 0, y: 0 };
let srvClock = { st: 0, at: 0 }; // server match time, so drones orbit where the server has them

