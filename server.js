'use strict';
// Asteroid Arena - game server (full game)
// Serves index.html and runs every match. Phones send only their inputs;
// the server decides everything that happens.
const http = require('http');
const fs = require('fs');
const path = require('path');
const { WebSocketServer } = require('ws');

// ===================== TUNING (safe to edit) =====================
// Change a number, save, run `npm run build`. Where things are, top to bottom:
//   match and map | comebacks | ore | points and upgrades | WEAPONS | turret and events | items and shields
//   mothership, robbery, streaks, contracts | Gun Game | twists | names and colors
// Elsewhere: boost bar (src/shared/step.js), volatile rock blast (ROCK in world.js), mothership hull (BOSS_SHIP in director.js).
// cd = seconds between shots, dmg = damage per hit, dps = damage per second, range and speed are in map units.
const PORT = process.env.PORT || 3000;
const MATCH_SECONDS = Number(process.env.MATCH_SECONDS) || 15 * 60;
const TICK_HZ = 20;
const DT = 1 / TICK_HZ;
const MAP_R = 2000;          // map radius
const BASE_RING = 1750;     // bases sit on this ring
const MAX_SHIPS = 8;        // players + bots
const RESPAWN_S = 3;
const SPAWN_PROT_S = 3;
const LOOT_CLAIM_S = 5;     // killer's private pickup window
const LOOT_LIFE_S = 45;
const SHIELD_DELAY_S = 4;
const KILL_BOUNTY = 75;     // cash for every kill (cash only, not points)
// Comebacks
const REVENGE_CASH = 250, REVENGE_STEAL = 0.5;          // killing whoever last killed you: +$250 and 50% more points stolen
const UNDERDOG = [null, { dmg: 1.2, hull: 1.25 }, { dmg: 1.35, hull: 1.5 }]; // after 2 / 3+ deaths in a row without a kill
// Leader bounty grows with the leader's lead over 2nd place
function leaderBounty(l) {
  const r = [...l.players.values()].sort((a, b) => b.score - a.score);
  if (!r[0] || r[0].score <= 0) return 0;
  const lead = r[0].score - (r[1] ? r[1].score : 0);
  return Math.min(2500, Math.round((300 + lead * 0.12 + r[0].score * 0.02) / 25) * 25);
}
const VIEW_R = 1400;        // bullets/loot are only sent to phones within this range
const SIM_SPEED = Number(process.env.SIM_SPEED) || 1; // testing only: runs the game faster

// ---- Ore: value per unit, mining speed, rock size, how many, and how far from the center (zone) ----
const ORE_TYPES = ['iron', 'copper', 'ice', 'gold', 'plasma', 'void', 'volatile'];
const ORE = {
  iron:   { value: 2,  mine: 1.2, min: 40, max: 70, count: 34, zone: [1250, 1950] },
  copper: { value: 4,  mine: 1.0, min: 35, max: 60, count: 26, zone: [800, 1450] },
  ice:    { value: 6,  mine: 1.0, min: 30, max: 50, count: 20, zone: [650, 1250] },
  // Rare ore lives only in the core (inside the debris ring)
  gold:   { value: 10, mine: 0.8, min: 25, max: 40, count: 8,  zone: [150, 420] },
  plasma: { value: 18, mine: 0.7, min: 20, max: 35, count: 5,  zone: [120, 400] },
  void:   { value: 40, mine: 0.45, min: 12, max: 20, count: 3, zone: [40, 250] },
  // glowing rock that blows up when shot; cannot be mined (its blast numbers are ROCK in world.js)
  volatile: { value: 0, mine: 0, min: 30, max: 30, count: 6, zone: [500, 1500] },
};
const CORE_R = 420;              // the rich core
const KILL_LOSS_TOP = 0.1, KILL_LOSS_LAST = 0.045; // share of points a killed player loses, by rank
const CATCHUP_MAX = 0.15;       // last place earns +15% per delivery
const FINAL_SECONDS = 180;      // final phase: deliveries score double + big core events
// ---- Upgrades (price of each of the 5 levels) ----
const UPGRADES = ['cargo', 'mining', 'engines', 'shields', 'hull', 'dmg', 'sys'];
const UPGRADE_COST = [150, 300, 550, 900, 1400];
// ---- Weapons ----
const WEAPON_IDS = ['pulse', 'laser', 'scatter', 'missiles', 'ion', 'sniper', 'drones', 'gravity', 'chain', 'mines', 'ricochet', 'harpoon'];
const WEAPONS = {
  pulse:    { price: 0,    cd: 0.2,  dmg: 14,  speed: 1200, range: 800 },
  scatter:  { price: 1200, cd: 0.6,  dmg: 11,  speed: 880,  range: 420, pellets: 6, spread: 0.32 },
  // Heat Laser: damage climbs the longer the beam stays on a target (heatUp s to max), cools off fast when it slips
  laser:    { price: 1400, dps: 92, range: 400, cold: 0.6, hot: 3.0, heatUp: 1.2, coolDown: 1.6 },
  missiles: { price: 1800, cd: 1.7,  dmg: 17,  speed: 650,  range: 1300, count: 3, turn: 3.8 },
  drones:   { price: 2000, cd: 0.55, dmg: 7,   speed: 1250, range: 500, focusRange: 680, orbit: 46 },
  // Chain Lightning: lock cone = coneBase + coneGrow x distance on each side of your aim; asteroids/walls block the lock
  chain:    { price: 2200, cd: 0.75, dmg: 22,  range: 450, jump: 250, jumps: 3, falloff: 0.75, coneBase: 40, coneGrow: 0.12 },
  // Gravity Well: big pull, a ring of orbiting debris that grinds anyone caught in it, then a huge blast
  gravity:  { price: 2400, cd: 2.8,  dmg: 38,  speed: 520,  range: 1150, pull: 340, pullForce: 1300, blast: 180, debrisR: 110, debrisDps: 18 },
  // Sniper: hold to charge (seconds), let go to fire. Below minCharge = nothing. Damage grows from minDmg to maxDmg;
  // a FULL charge destroys any ship (bubble shield blocks it) and does fullDmg to the freighter and drones.
  // cd = wait after a full shot (cdMin of it after a tiny one). slow = your top speed while charging. hitR = how close to the line hits.
  // steady: swinging the aim faster than `track` rad/s (plus `slack` rad) spills `spill` charge per extra rad, never below `keep`:
  // nobody can charge up facing away and snap onto you for a free kill.
  sniper:   { price: 2600, charge: 1.4, minCharge: 0.15, minDmg: 20, maxDmg: 100, fullDmg: 160, cd: 3.0, cdMin: 0.2, slow: 0.6, range: 1200, hitR: 28,
    track: 2.2, slack: 0.06, spill: 2.5, keep: 0.55 },
  ion:      { price: 2800, cd: 1.35, dmg: 33,  speed: 1400, range: 900, drain: 50, disable: 1 },
  // Mine Layer: drops behind you, arms after `arm` s, lights a short fuse when a ship gets within `trigger`, then blasts.
  // Shooting a mine destroys it harmlessly. At most `max` of yours at once.
  mines: { price: 1500, cd: 0.9, dmg: 65, max: 5, arm: 0.7, trigger: 95, fuse: 0.3, blast: 150, life: 30 },
  // Ricochet Disc: bounces off rocks and walls up to `bounces` times, each bounce multiplies its damage by `grow`.
  // Range is long (speed x life) so trick shots around cover have room to work.
  ricochet: { price: 1900, cd: 0.55, dmg: 25, speed: 900, range: 1400, bounces: 4, grow: 1.25, r: 9 },
  // Harpoon: hooks a ship, reels it in and drains its cargo into yours for up to `hold` s. Low damage, big piracy.
  // The line snaps if the victim boosts for `breakBoost` s, gets a rock between you, or gets `snap` away. cd starts on firing.
  harpoon: { price: 2300, cd: 2.8, dmg: 30, dps: 28, speed: 1100, range: 560, hold: 2.5, pull: 900, siphon: 13, breakBoost: 0.3, snap: 750 },
};
const MISSILE_LOCK_RANGE = 1000;
const MISSILE_BREAK_S = 0.4;   // boost this long without a break to shake missiles off (a quick tap is not enough)
// Boost bar numbers live at the top of src/shared/step.js (the phone needs them too).
// ---- Turrets and map events ----
const TURRET = { dmg: 30, speed: 520, cdSolo: 1.2, cdTeam: 0.6, warnS: 3 };
const EVENT_TYPES = ['ore2x', 'shower', 'giant', 'rush', 'freighter', 'blackhole', 'golden', 'derelict', 'meteor', 'supply', 'boss'];
const LOCATION_EVENTS = new Set(['ore2x', 'shower', 'giant', 'freighter', 'blackhole', 'derelict', 'meteor', 'supply', 'boss']);
// Match Director: calm start, events ramp up mid-match, rewards grow. Times are for a 15-minute match.
const DIRECTOR = [
  { until: 180, gap: [95, 110], pool: { ore2x: 3, rush: 2, shower: 2, derelict: 1 } },
  { until: 360, gap: [80, 90],  pool: { derelict: 3, shower: 2, freighter: 2, ore2x: 2, meteor: 2 } },
  { until: 540, gap: [65, 75],  pool: { derelict: 3, meteor: 3, blackhole: 2, shower: 2, freighter: 2, giant: 1, rush: 1 } },
  { until: 900, gap: [55, 65],  pool: { meteor: 3, blackhole: 3, derelict: 3, giant: 2, freighter: 2, rush: 1 } },
];
// Room vote (only when a TV runs the party): at which share of the match it opens, and for how many seconds
const ROOM_VOTE = { at: [0.36, 0.62], open: 15, types: ['meteor', 'blackhole', 'shower', 'ore2x', 'rush', 'giant'], gun: ['meteor', 'blackhole'] };
const FINAL_DELIVERY_S = 30;   // last 30s: the richest unbanked cargo is revealed to everyone
const DECOY = { price: 300, max: 2, life: 6, hp: 25 };
// Bubble shield: blocks one whole hit (even a full sniper shot), then pops. Hold one at a time; lost on death.
const BUBBLE = { price: 400, grace: 0.35 }; // grace = seconds nothing hurts after it pops, so one shotgun blast = one hit
// Supply drop reward: cash + bubble + Overcharge (fireRate = how much faster you shoot; boost does not drain)
const SUPPLY = { cash: 400, overchargeS: 12, fireRate: 1.4 };
// Short matches start richer and earn cash faster, so you still get to the fun weapons (cash only, not points).
// killMin = fewest points a kill moves (never more than the victim has): short matches have few kills and small scores.
function matchEconomy(sec) {
  return sec <= 360 ? { start: 800, mult: 1.8, killMin: 250 } : sec <= 660 ? { start: 300, mult: 1.3, killMin: 220 } : { start: 0, mult: 1, killMin: 40 };
}
// Mothership attacks: warns, then either aimed bursts or a slow ring of shots with a gap to slip through
const BOSS_HULL = 1.15;       // mothership toughness (also scales with match length and number of ships)
const BOSS_ATK = { every: 5.5, warn: 1.1, range: 950, dmg: 16, bursts: 3, volleySpeed: 430, ringSlots: 14, ringGap: 3, ringSpeed: 250 };
// Mothership reward: cash and points split by share of damage; the last shot also gets a bubble + overcharge
const BOSS_PRIZE = { cash: 1800, points: 1000, minShare: 0.03 };
// Base robbery: stand in an enemy base for `hold` s while the owner is away (the turret wakes at 3 s)
const HEIST = { hold: 4, share: 0.04, cash: 150, again: 60 };
// Streaks: kills without dying. WANTED players are worth a bounty. Streaks never make you stronger.
const STREAK = { fire: 3, wanted: 5, bounty: 400 };
// Contracts: small side missions for human players: [how much is needed, cash reward]
const CONTRACTS = { mine: [60, 200], bank: [250, 250], kill: [1, 250], kill2: [1, 350], rob: [1, 400], boss: [250, 300] };
const CONTRACT_FIRST_S = 20, CONTRACT_NEXT_S = 8;
// Items: insurance pays out half your cargo when you die; warp home = stand still `charge` s, a hit cancels it
const INSURANCE = { price: 250, share: 0.5 };
const WARP = { price: 350, charge: 2 };
// ---- Gun Game ----
// the weapon order (every kill moves you one on), the free ship level, and extra damage for slow killers
const GUN_ORDER = ['scatter', 'missiles', 'drones', 'chain', 'gravity', 'laser', 'ion', 'harpoon', 'ricochet', 'mines', 'sniper', 'pulse'];
const GUN_LEVEL = 2, GUN_RESPAWN_S = 2;
// Kills needed to move to the next weapon: 6+ ships need 2, 4-5 ships need 2 on every other weapon, 2-3 ships need 1.
// This keeps a game at about 6 to 10 minutes.
const gunNeed = (ships, step) => ships >= 6 || (ships >= 4 && step % 2 === 0) ? 2 : 1;
const GUN_BOOST = { harpoon: 1.6, mines: 1.5 };
// ---- Other fight rules ----
const FINAL_STEAL = 1.25;  // final phase: kills move this many times more points (still never more than the victim has)
const DISABLE_IMMUNE_S = 2; // after an ion stall wears off you cannot be stalled again this long
// Match twists the host can pick
const TWIST = {
  turboRefill: 2,    // turbo: the boost bar refills this many times faster
  glassDmg: 1.6,     // glass: all weapon damage times this
  richValue: 1.5,    // rich: ore is worth this many times more
  heavyPull: 90,     // heavy: constant pull toward the core
};
const DECOY_BASE = 100000;     // decoy ids start here so they never clash with player ids
const METEOR = { every: 0.3, warn: 1.4, radius: 75, dmg: 28 };
// ---- Names and colors ----
const FFA_COLORS = ['#4fc3ff', '#ff6b6b', '#ffd166', '#06d6a0', '#c77dff', '#ff9f1c', '#f15bb5', '#9ef01a'];
const TEAM_COLORS = ['#4fc3ff', '#ff6b6b'];
const TEAM_NAMES = ['Blue Team', 'Red Team'];
// Christian's names come first, the rest fill up bigger lobbies
const BOT_NAMES = ['nolarp32', 'Teralover43', 'rockeater_8', '_lazerboy_', 'afk_andy', 'bigrocks99', 'lagspike7', 'mine_craig', 'crashalot', 'zero_aim', 'toadfan12', 'iron_lung'];
const PROJ_KINDS = ['p', 's', 'm', 'i', 't', 'g', 'd', 'n', 'r', 'k'];
const KIND_WEAPON = { p: 'pulse', s: 'scatter', m: 'missiles', i: 'ion', t: 'turret', g: 'gravity', d: 'drones', n: 'mines', r: 'ricochet', k: 'harpoon' };
// ===== Shared physics: this is the only copy, the build puts it in both client and server =====
const SHIP_R = 14;
// Boost bar (safe to tweak; used by both the server and the phone's prediction)
const BOOST_DRAIN_S = 1.6;   // seconds a full bar lasts while boost is held
const BOOST_REFILL_S = 4;    // seconds to refill from empty to full
const BOOST_DELAY_S = 0.55;  // pause after boosting before the bar refills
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
// App icon and manifest, so the game can be added to a phone's home screen and open fullscreen
const ICON = Buffer.from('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', 'base64');
// ---------- HTTP + WebSocket ----------
const INDEX = fs.readFileSync(path.join(__dirname, 'index.html'));
// Compressed once at startup, never per request (the server only has 0.1 CPU). Brotli saves just 2% more on this
// page (fonts and sounds are already packed) and costs far more time, so gzip it is.
const INDEX_GZ = require('zlib').gzipSync(INDEX, { level: 9 });
// 'no-cache' = the browser keeps the page but asks every time, so a new deploy shows up at once (else a tiny 304)
const hashTag = buf => '"' + require('crypto').createHash('sha1').update(buf).digest('base64').slice(0, 20) + '"';
const INDEX_TAG = 'W/' + hashTag(INDEX);
const notModified = (req, tag) => String(req.headers['if-none-match'] || '').split(',').some(t => t.trim().replace(/^W\//, '') === tag.replace(/^W\//, ''));
const MANIFEST = JSON.stringify({
  name: "Asteroid Arena", short_name: "Asteroid Arena", start_url: '/', display: 'fullscreen', orientation: 'landscape',
  background_color: '#05070d', theme_color: '#05070d',
  icons: [{ src: '/icon.png', sizes: '192x192', type: 'image/png', purpose: 'any' }],
});
const server = http.createServer((req, res) => {
  let pathname = '/';
  try { pathname = new URL(req.url, 'http://localhost').pathname; } catch (e) { /* default */ }
  if (pathname === '/' || pathname === '/index.html') {
    const head = { 'Content-Type': 'text/html; charset=utf-8', 'Cache-Control': 'no-cache', ETag: INDEX_TAG, Vary: 'Accept-Encoding' };
    if (notModified(req, INDEX_TAG)) { res.writeHead(304, head); return res.end(); }
    const gz = /\bgzip\b/.test(req.headers['accept-encoding'] || ''), body = gz ? INDEX_GZ : INDEX;
    if (gz) head['Content-Encoding'] = 'gzip';
    head['Content-Length'] = body.length;
    res.writeHead(200, head);
    res.end(body);
  } else if (pathname === '/icon.png' || pathname === '/apple-touch-icon.png' || pathname === '/favicon.ico') {
    res.writeHead(200, { 'Content-Type': 'image/png', 'Cache-Control': 'max-age=86400' });
    res.end(ICON);
  } else if (pathname === '/manifest.json') {
    res.writeHead(200, { 'Content-Type': 'application/manifest+json' });
    res.end(MANIFEST);
  } else if (/^\/music-(menu|match|final|end)\.mp3$/.test(pathname)) {
    const file = findMusic()[pathname.slice(7, -4)];
    if (!file) { res.writeHead(404, { 'Content-Type': 'text/plain' }); return res.end('Not found'); }
    serveAudio(req, res, file);
  } else if (pathname === '/music-check') { // open this page to see which music files the server found
    const found = findMusic(true), all = listMp3s();
    res.writeHead(200, { 'Content-Type': 'text/plain; charset=utf-8', 'Cache-Control': 'no-cache' });
    res.end(['menu', 'match', 'final', 'end'].map(k => `${k}: ${found[k] ? path.relative(__dirname, found[k]) : 'MISSING'}`).join('\n') +
      `\n\nAll mp3 files in the repo (${all.length}):\n` + (all.map(f => path.relative(__dirname, f)).join('\n') || '(none)'));
  } else if (pathname === '/healthz') {
    res.writeHead(200, { 'Content-Type': 'text/plain' }); res.end('ok');
  } else {
    res.writeHead(404, { 'Content-Type': 'text/plain' }); res.end('Not found');
  }
});
// Music: the server looks through the whole repo for the four tracks, so exact names and folders don't matter.
// It matches the names music-menu/match/final/end.mp3, or words from ElevenLabs' download names.
const MUSIC_WORDS = {
  menu: [/music[-_ ]?menu/i, /chill/i, /menu/i, /lobby/i],
  match: [/music[-_ ]?match/i, /steady/i, /match/i, /groove/i],
  final: [/music[-_ ]?final/i, /intense/i, /final/i],
  end: [/music[-_ ]?end/i, /triumph/i, /victory/i, /\bend\b/i],
};
function listMp3s() {
  const out = [];
  const walk = (dir, depth) => {
    let items = [];
    try { items = fs.readdirSync(dir, { withFileTypes: true }); } catch (e) { return; }
    for (const it of items) {
      if (it.name === 'node_modules' || it.name.startsWith('.')) continue;
      const f = path.join(dir, it.name);
      if (it.isDirectory() && depth < 4) walk(f, depth + 1);
      else if (it.isFile() && /\.mp3$/i.test(it.name)) out.push(f);
    }
  };
  walk(__dirname, 0);
  return out;
}
let musicCache = null, musicAt = 0;
function findMusic(fresh) {
  if (!fresh && musicCache && Date.now() - musicAt < 60000) return musicCache;
  const files = listMp3s(), found = {}, used = new Set();
  for (const k of ['menu', 'match', 'final', 'end']) {
    for (const re of MUSIC_WORDS[k]) {
      const f = files.find(x => !used.has(x) && re.test(path.basename(x)));
      if (f) { found[k] = f; used.add(f); break; }
    }
  }
  musicCache = found; musicAt = Date.now();
  return found;
}
// Music files are served with range requests, which iPhone audio needs. Each file's tag is hashed once, so phones
// keep the tracks across deploys and only download again when a track really changes.
const musicTags = new Map();
function musicTag(file, st) {
  const key = file + ':' + st.size + ':' + st.mtimeMs;
  if (!musicTags.has(key)) musicTags.set(key, hashTag(fs.readFileSync(file)));
  return musicTags.get(key);
}
function sendFile(res, file, range) {
  const s = fs.createReadStream(file, range);
  s.on('error', () => res.destroy());
  res.on('close', () => s.destroy()); // phones often drop range requests half way
  s.pipe(res);
}
function serveAudio(req, res, file) {
  fs.stat(file, (err, st) => {
    if (err || !st.isFile()) { res.writeHead(404, { 'Content-Type': 'text/plain' }); return res.end('Not found'); }
    let tag;
    try { tag = musicTag(file, st); } catch (e) { res.writeHead(404, { 'Content-Type': 'text/plain' }); return res.end('Not found'); }
    const head = { 'Content-Type': 'audio/mpeg', 'Accept-Ranges': 'bytes', 'Cache-Control': 'max-age=86400', ETag: tag };
    let range = req.headers.range;
    if (req.headers['if-range'] && req.headers['if-range'] !== tag) range = '';
    if (!range && notModified(req, tag)) { res.writeHead(304, head); return res.end(); }
    const m = /bytes=(\d*)-(\d*)/.exec(range || '');
    if (m && (m[1] || m[2])) {
      let start = m[1] ? Number(m[1]) : st.size - Number(m[2]);
      let end = m[1] && m[2] ? Number(m[2]) : st.size - 1;
      start = Math.max(0, start); end = Math.min(st.size - 1, end);
      if (start > end) { res.writeHead(416, { 'Content-Range': `bytes */${st.size}` }); return res.end(); }
      res.writeHead(206, { ...head, 'Content-Range': `bytes ${start}-${end}/${st.size}`, 'Content-Length': end - start + 1 });
      if (req.method === 'HEAD') return res.end();
      sendFile(res, file, { start, end });
    } else {
      res.writeHead(200, { ...head, 'Content-Length': st.size });
      if (req.method === 'HEAD') return res.end();
      sendFile(res, file);
    }
  });
}
const wss = new WebSocketServer({ server, maxPayload: 1024 });
const lobbies = new Map();
const MAX_LOBBIES = 150; // far more than 0.1 CPU can play; stops a script from filling the memory
const REJOIN_MS = 30000; // how long a dropped player's ship waits for them on the map
const SEAT_MS = (Number(process.env.SEAT_KEEP_S) || 180) * 1000; // their seat, points, cash and gear wait this long
const newToken = () => require('crypto').randomBytes(12).toString('hex');
let nextPlayerId = 1;

function send(ws, obj) {
  if (ws && ws.readyState === 1) ws.send(typeof obj === 'string' ? obj : JSON.stringify(obj));
}
// client values can be anything: only strings and numbers may be turned into text
const str = v => typeof v === 'string' || typeof v === 'number' ? String(v) : '';
function cleanName(n) {
  n = str(n).replace(/[^\p{L}\p{N} _\-.]/gu, '').trim().slice(0, 12);
  return n || 'Pilot';
}
function clampIn(v) { v = Number(str(v)); return Number.isFinite(v) ? Math.max(-1, Math.min(1, v)) : 0; }
function newCode() {
  for (let i = 0; i < 50; i++) {
    const c = String(100000 + Math.floor(Math.random() * 900000));
    if (!lobbies.has(c)) return c;
  }
  return null;
}
const humans = l => [...l.players.values()].filter(p => !p.bot);

const PICKUP_KINDS = ['decoy', 'bubble', 'overcharge'];
const MATCH_MINUTES = [5, 10, 15, 20];
const TWISTS = ['turbo', 'glass', 'rich', 'heavy', 'storm'];
// supply drop on the map: [x, y, radius, progress 0..100, who is cracking it]
function supplyState(l) {
  const e = l.events.find(ev => ev.type === 'supply' && ev.state !== 'done');
  return e ? [Math.round(e.x), Math.round(e.y), e.r, Math.round(e.prog), e.holder] : 0;
}
// Gun Game: [my step, how many steps, the weapon after this one]
function gunState(l, p) {
  if (l.mode !== 'gun' || typeof GUN_ORDER === 'undefined') return 0;
  const step = p.gunStep || 0;
  return [step, GUN_ORDER.length, WEAPON_IDS.indexOf(GUN_ORDER[step + 1]), p.gunKills || 0, gunNeed(l.players.size, step)];
}
// Bandwidth: a player's snapshot only carries what changed since the one before (TCP keeps them in order).
// sendWorld() clears p.sent, so a new match, a late joiner or a rejoin gets everything once.
function sendSnapshots(l) {
  const list = [...l.players.values()];
  const rows = list.map(p => {
    let flags = 0;
    if (p.alive) flags |= 1;
    if (p.prot > 0) flags |= 2;
    if (p.boostT > 0) flags |= 4;
    if (p.dis > 0) flags |= 32;
    if (!p.bot && !p.ws) flags |= 64; // reconnecting
    if (p.bub > 0) flags |= 128;
    if (p.oc > 0) flags |= 256;
    if (p.streak >= 5) flags |= 1024; // wanted
    else if (p.streak >= 3) flags |= 512; // on fire
    if (l.world.nebulae.some(n => Math.hypot(n.x - p.x, n.y - p.y) < n.r)) flags |= 16;
    return [p.id, Math.round(p.x), Math.round(p.y), Math.round(p.vx), Math.round(p.vy), r2(p.angle), r2(p.aim), flags, Math.round(p.beamLen),
      p.mineTarget || 0, Math.round(100 * Math.max(0, p.hull) / p.maxHull), Math.round(100 * p.shield / p.maxShield),
      Math.round(10 * p.cargo.units / p.cap), WEAPON_IDS.indexOf(p.weapon), sniperFull(p.charge) ? 10 : Math.min(9, Math.round(p.charge * 10)), droneBits(p), 0]; // 10 = truly full
  });
  const coarse = rows.map(a => JSON.stringify(a));
  const extra = l.decoys.map(d => JSON.stringify([d.id, Math.round(d.x), Math.round(d.y), Math.round(d.vx), Math.round(d.vy), r2(d.angle), r2(d.aim), 1, 0, 0, 100, 100, d.cargo, d.w, 0, d.dn, d.owner]));
  const ad = [];
  for (const id of l.astChanged) { const a = l.world.asteroids.get(id); ad.push(a ? astArr(a) : [id]); }
  for (const id of l.astMined) { const a = l.world.asteroids.get(id); if (a && !l.astChanged.has(id)) ad.push([id, r1(a.amount)]); } // mining: only the amount moved
  l.astChanged.clear(); l.astMined.clear();
  const bases = JSON.stringify([...l.bases.values()].map(b => [b.key, Math.round(b.x), Math.round(b.y), b.r, b.alarm, b.color, b.name]));
  const f = l.freighter;
  const fr = f ? JSON.stringify([Math.round(f.x), Math.round(f.y), r2(f.kind ? f.ang : Math.atan2(f.vy, f.vx)), Math.round(100 * f.hull / f.max), f.kind === 'boss' ? 2 : f.kind === 'derelict' ? 1 : 0]) : '0';
  const mt = [];
  for (const e of l.events) if (e.type === 'meteor' && e.meteors) for (const m of e.meteors) mt.push([Math.round(m.x), Math.round(m.y), Math.round(m.t * 10)]);
  let g = '';
  if (l.tick - l.gAt >= 5 || !(l.gAt <= l.tick)) { // 4 times a second (not a fixed tick: catch-up ticks send nothing)
    l.gAt = l.tick;
    const ts = [0, 0];
    for (const p of l.players.values()) ts[p.teamIdx] += p.score;
    const lb = [...l.players.values()].map(p => [p.id, Math.round(p.score), p.kills, p.deaths]);
    const ev = l.events.map(e => [e.id, EVENT_TYPES.indexOf(e.type), Math.round(e.x), Math.round(e.y), e.r,
      Math.max(0, Math.ceil((e.state === 'warn' ? e.startsAt : e.endsAt) - l.t)), e.state === 'warn' ? 1 : 0]);
    g = `,"g":${JSON.stringify({ tl: Math.max(0, Math.ceil(l.dur - l.t)), lb, ev, ts: l.mode === 'team' ? ts.map(Math.round) : 0, fin: l.fin, fd: l.fdId ? [l.fdId, l.fdVal] : 0, sp: supplyState(l), bty: leaderBounty(l),
      vt: l.party && typeof voteState === 'function' ? voteState(l) || undefined : undefined })}`;
  }
  const common = `"st":${r2(l.t)},${mt.length ? `"mt":${JSON.stringify(mt)},` : ''}"ad":${JSON.stringify(ad)},"fx":${JSON.stringify(l.fx)}${g}`;
  if (l.viewers && l.viewers.size) viewerSnapshots(l, coarse.concat(extra).join(','), mt, ad, g, bases, fr);
  l.fx = [];
  for (let i = 0; i < list.length; i++) {
    const p = list[i];
    if (!p.ws) continue;
    // a phone on a bad connection: stop piling data up for it, and hand it the whole world again once it catches up
    if (p.ws.bufferedAmount > 40000) { p.lagging = true; continue; }
    if (p.lagging) { p.lagging = false; sendWorld(l, p); }
    const full = !p.sent, sent = p.sent || (p.sent = { me: {} });
    // my own ship keeps full precision: the phone replays its inputs on top of it
    const own = rows[i].slice();
    own[1] = r1(p.x); own[2] = r1(p.y); own[3] = r1(p.vx); own[4] = r1(p.vy);
    const sh = coarse.map((s, j) => j === i ? JSON.stringify(own) : s).concat(extra).join(',');
    let cx = p.x, cy = p.y;
    if (!p.alive) { const k = l.players.get(p.killerId); if (k && k.alive) { cx = k.x; cy = k.y; } }
    const pj = [], mn = []; // mines sit still for a long time, so they travel apart from the flying shots
    for (const b of l.proj) {
      if (Math.abs(b.x - cx) < VIEW_R && Math.abs(b.y - cy) < VIEW_R) (b.kind === 'n' ? mn : pj).push([b.id, PROJ_KINDS.indexOf(b.kind), Math.round(b.x), Math.round(b.y), b.owner]);
    }
    const lt = [];
    for (const c of l.loot) {
      if (Math.abs(c.x - cx) < VIEW_R && Math.abs(c.y - cy) < VIEW_R) {
        const can = !c.claimTeam || c.claimTeam === p.team || l.t >= c.claimUntil;
        lt.push([c.id, Math.round(c.x), Math.round(c.y), Math.max(1, Math.round(c.units)), c.ti, can ? 1 : 0, c.crate ? 1 : 0]);
      }
    }
    const pk = [];
    for (const k of l.pickups) if (Math.abs(k.x - cx) < VIEW_R && Math.abs(k.y - cy) < VIEW_R) pk.push([k.id, Math.round(k.x), Math.round(k.y), Math.max(0, PICKUP_KINDS.indexOf(k.kind))]);
    const me = {
      c: Math.floor(p.cash), sc: Math.round(p.score), cu: r1(p.cargo.units), cv: Math.round(p.cargo.value), cap: p.cap,
      h: Math.ceil(Math.max(0, p.hull)), mh: Math.round(p.maxHull), s: Math.ceil(p.shield), ms: Math.round(p.maxShield),
      acc: r1(p.acc), spd: r1(p.spd), bt: r2(p.boostT), en: p.en === undefined ? undefined : tidy(p.en, 1e4), bl: p.bl ? 1 : 0, bb: p.bub ? 1 : 0,
      bc: p.en === undefined ? r2(p.boostCd) : undefined, bd: p.bd > 0 ? r2(p.bd) : 0, oc: p.oc > 0 ? r2(p.oc) : 0, rg: p.rg || 1, hv: p.hv || 0, dis: r2(p.dis), pr: r1(p.prot),
      al: p.alive ? 1 : 0, rs: p.alive ? 0 : Math.max(0, Math.ceil(p.respawnAt - l.t)), k: p.killerId, dk: p.dock ? 1 : 0,
      own: [...p.owned].map(x => WEAPON_IDS.indexOf(x)), cm: r2(p.catchup), stk: p.streak, dc: p.decoys,
      w: WEAPON_IDS.indexOf(p.weapon), sl: p.slots.map(x => x ? WEAPON_IDS.indexOf(x) : -1), act: p.active, lk: p.lockId, u: UPGRADES.map(k => p.upg[k]), mr: Math.round(p.mineRange), tm: p.team,
      rv: p.revengeOn || 0, ud: p.underdog || 0, ct: p.ct || 0, // ct = contract [key, have, need, reward]
      hs: p.heist ? Math.round(100 * p.heist.t / HEIST.hold) : 0, // robbery progress
      ins: p.ins ? 1 : 0, wh: p.wh ? 1 : 0, wt: p.wt > 0 ? r2(p.wt) : 0, gs: gunState(l, p),
    };
    let out = `"t":"s","a":${p.lastSeq},"sh":[${sh}],${common}`;
    let diff = '';
    for (const k in me) {
      const v = JSON.stringify(me[k]);
      if (v !== undefined && sent.me[k] !== v) { sent.me[k] = v; diff += `${diff ? ',' : ''}"${k}":${v}`; }
    }
    if (diff) out += `,"me":{${diff}}`;
    if (full) out += ',"full":1';
    for (const [k, v] of [['bs', bases], ['lt', JSON.stringify(lt)], ['pk', JSON.stringify(pk)], ['fr', fr], ['pj', JSON.stringify(pj)], ['mn', JSON.stringify(mn)]]) {
      if (sent[k] !== v) { sent[k] = v; out += `,"${k}":${v}`; }
    }
    send(p.ws, `{${out}}`);
  }
}

// A TV gets 10 snapshots a second (every other one) with everything on the map in them. Effects and rock changes of
// the skipped ones wait for the next. No `me`, no cash, no items: only what may be shown to the whole room.
function viewerSnapshots(l, sh, mt, ad, g, bases, fr) {
  l.tvTurn = !l.tvTurn;
  const due = [];
  for (const v of viewers(l)) {
    if (!v.ws) continue;
    if (v.ws.bufferedAmount > 40000) { v.lagging = true; continue; }
    if (v.lagging) { v.lagging = false; sendWorld(l, v); } // the new world already holds this tick's rocks
    v.fx.push(...l.fx); v.ad.push(...ad);
    if (g) v.g = g;
    if (l.tvTurn) due.push(v);
  }
  l.tvLast = `"sh":[${sh}],"st":${r2(l.t)}`;
  if (!due.length) return;
  const pj = [], mn = [];
  for (const b of l.proj) (b.kind === 'n' ? mn : pj).push([b.id, PROJ_KINDS.indexOf(b.kind), Math.round(b.x), Math.round(b.y), b.owner]);
  const lt = l.loot.map(c => [c.id, Math.round(c.x), Math.round(c.y), Math.max(1, Math.round(c.units)), c.ti, 1, c.crate ? 1 : 0]);
  const pk = l.pickups.map(k => [k.id, Math.round(k.x), Math.round(k.y), Math.max(0, PICKUP_KINDS.indexOf(k.kind))]);
  const parts = [['bs', bases], ['lt', JSON.stringify(lt)], ['pk', JSON.stringify(pk)], ['fr', fr], ['pj', JSON.stringify(pj)], ['mn', JSON.stringify(mn)]];
  let rows = '';
  for (const v of due) {
    const full = !v.sent, sent = v.sent || (v.sent = {});
    let out = `"t":"s","a":0,${l.tvLast},${mt.length ? `"mt":${JSON.stringify(mt)},` : ''}"ad":${JSON.stringify(v.ad)},"fx":${JSON.stringify(v.fx)}`;
    if (v.g) out += v.g + (rows = rows || `,"v":${JSON.stringify([...l.players.values()].map(viewerRow, l))}`);
    if (full) out += ',"full":1';
    for (const [k, s] of parts) if (sent[k] !== s) { sent[k] = s; out += `,"${k}":${s}`; }
    v.fx = []; v.ad = []; v.g = '';
    send(v.ws, `{${out}}`);
  }
}
// [id, cargo value, heist %, docked, respawn s, revenge target, underdog, slot, slot, upgrades, damage dealt, best trip, best streak]
function viewerRow(p) {
  const s = p.st || {}, w = i => p.slots[i] ? WEAPON_IDS.indexOf(p.slots[i]) : -1, n = x => Math.round(x || 0);
  return [p.id, n(p.cargo.value), p.heist ? n(100 * p.heist.t / HEIST.hold) : 0, p.dock ? 1 : 0, p.alive || p.parked ? 0 : Math.max(0, Math.ceil(p.respawnAt - this.t)),
    p.revengeOn || 0, p.underdog || 0, w(0), w(1), UPGRADES.reduce((s, k) => s + (p.upg[k] || 0), 0), n(s.dealt), n(s.trip), n(s.streak)];
}
function flushViewers(l) {
  for (const v of viewers(l)) {
    v.fx.push(...l.fx);
    if (v.ws && v.sent && l.tvLast && v.fx.length) send(v.ws, `{"t":"s","a":0,${l.tvLast},"ad":${JSON.stringify(v.ad)},"fx":${JSON.stringify(v.fx)}}`);
    v.fx = []; v.ad = [];
  }
  l.tvLast = '';
}

// ---------- Messages ----------
const PLAYER_ONLY = new Set(['i', 'm', 'em', 'dc', 'buy', 'wh', 'sw', 'eq', 'team']); // a TV has no ship
function handle(ws, m) {
  if (!m || typeof m.t !== 'string') return;
  const l = ws.lobby, p = ws.player, v = ws.viewer;
  const isHost = l && (p || v) && l.hostId === (p || v).id, tvOwner = l && v && l.party === v.id;
  if (v && PLAYER_ONLY.has(m.t)) return;
  switch (m.t) {
    case 'create': {
      if (l) return;
      if (lobbies.size >= MAX_LOBBIES) for (const [c, q] of lobbies) if (!q.players.size && !viewers(q).length) lobbies.delete(c);
      let code = lobbies.size < MAX_LOBBIES ? newCode() : null;
      if (code && m.tv && /^[1-9]\d{5}$/.test(str(m.want))) { // after a restart the TV asks for its old code
        const q = lobbies.get(str(m.want));
        if (!q || (!q.players.size && !viewers(q).length)) code = str(m.want);
      }
      if (!code) return send(ws, { t: 'error', k: 'serverBusy', msg: 'Server is busy, try again.' });
      const lobby = { code, players: new Map(), hostId: null, state: 'lobby', mode: 'ffa', emptySince: null, bases: new Map(), dur: MATCH_SECONDS, twistPick: 'none', re: new Set() };
      lobbies.set(code, lobby);
      if (m.tv) { addViewer(ws, lobby, true); return; }
      addHuman(ws, lobby, m.name, m.sk);
      if (m.practice) { // practice: three easy bots, start right away
        for (let i = 0; i < 3; i++) addBot(lobby, 0);
        startMatch(lobby);
      }
      break;
    }
    case 'resume':
      if (l) return;
      resume(ws, m.code, m.tok);
      break;
    case 'join': {
      if (l) return;
      const code = str(m.code).replace(/\D/g, '');
      const lobby = lobbies.get(code);
      if (!lobby) return send(ws, { t: 'error', k: 'noLobby', msg: 'No lobby with that code.' });
      if (m.tv) {
        if (viewers(lobby).length >= MAX_VIEWERS) { // a TV that dropped out makes room, unless it owns the party
          const old = viewers(lobby).find(q => !q.ws && q.id !== lobby.party);
          if (!old) return send(ws, { t: 'error', k: 'tvFull', msg: 'Two TVs are already watching that lobby.' });
          lobby.viewers.delete(old.id);
        }
        addViewer(ws, lobby, false);
        return;
      }
      if (lobby.players.size >= MAX_SHIPS) {
        const bot = [...lobby.players.values()].find(q => q.bot);
        if (!bot) return send(ws, { t: 'error', k: 'lobbyFull', msg: 'That lobby is full (8 ships).' });
        removePlayer(lobby, bot);
      }
      addHuman(ws, lobby, m.name, m.sk);
      break;
    }
    case 'mode':
      if (!isHost || l.state !== 'lobby') return;
      l.mode = m.m === 'team' ? 'team' : m.m === 'gun' ? 'gun' : 'ffa';
      if (!l.lenPicked) l.dur = l.mode === 'gun' ? Math.min(600, MATCH_SECONDS) : MATCH_SECONDS; // Gun Game is shorter
      if (l.mode === 'team') { let i = 0; for (const q of l.players.values()) q.teamIdx = i++ % 2; }
      recolor(l); broadcastLobby(l);
      break;
    case 'len': { // match length, host only, in the lobby
      if (!isHost || l.state !== 'lobby') return;
      const min = Number(str(m.m));
      if (!MATCH_MINUTES.includes(min)) return;
      l.dur = min * 60; l.lenPicked = true; broadcastLobby(l);
      break;
    }
    case 'twist': {
      if (!isHost || l.state !== 'lobby') return;
      const k = str(m.k);
      if (k !== 'none' && k !== 'random' && !TWISTS.includes(k)) return;
      l.twistPick = k; broadcastLobby(l);
      break;
    }
    case 'em': { // quick chat bubble over your ship
      if (!l || l.state !== 'playing' || !p.alive || l.t < (p.emAt || 0)) return;
      const e = Number(str(m.e));
      if (!Number.isInteger(e) || e < 0 || e > 5) return;
      p.emAt = l.t + 2; l.fx.push(['em', p.id, e]);
      break;
    }
    case 're': // end screen: vote for a rematch (the host can force it with now: 1)
      if (!l || l.state !== 'ended') return;
      if (v) { // the TV starts the next match by itself
        if (tvOwner && isHost && m.now && l.players.size >= 2 && humans(l).some(q => q.ws)) startMatch(l);
        return;
      }
      l.re = l.re || new Set(); l.re.add(p.id);
      if (isHost && m.now) startMatch(l); else if (!rematchIfReady(l)) broadcastLobby(l);
      break;
    case 'addbot':
      if (!isHost || l.state !== 'lobby' || l.players.size >= MAX_SHIPS) return;
      addBot(l, Math.max(0, Math.min(2, Number(str(m.d)) | 0)));
      broadcastLobby(l);
      break;
    case 'kick': {
      if (!isHost || l.state !== 'lobby') return;
      const q = l.players.get(Number(str(m.id)));
      if (q && q.bot) removePlayer(l, q);
      break;
    }
    case 'team': {
      if (!l || l.state !== 'lobby' || l.mode !== 'team') return;
      const want = 1 - p.teamIdx;
      const count = [...l.players.values()].filter(q => q.teamIdx === want).length;
      if (count >= 4) return;
      p.teamIdx = want; recolor(l); broadcastLobby(l);
      break;
    }
    case 'start':
      if (!isHost || l.state !== 'lobby' || (l.party && l.players.size < 2)) return;
      startMatch(l);
      break;
    case 'soon': // the TV runs its intro: phones show "Look up"
      if (!tvOwner || !isHost || l.state === 'playing') return;
      l.soon = m.on ? Date.now() : 0; broadcastLobby(l);
      break;
    case 'stop':
      if (tvOwner && l.state === 'playing') endMatch(l);
      break;
    case 'vote': // room vote: which map event comes next
      if (tvOwner && l.state === 'playing' && Number.isInteger(m.i) && m.i >= 0 && m.i <= 2 && typeof voteCast === 'function') voteCast(l, m.i);
      break;
    case 'again':
      if (!isHost || l.state !== 'ended') return;
      l.state = 'lobby'; l.soon = 0;
      for (const q of l.players.values()) resetForMatch(q);
      broadcastLobby(l);
      break;
    case 'i': {
      if (!l || l.state !== 'playing') return;
      const q = Math.floor(Number(str(m.q)));
      if (!Number.isFinite(q) || q <= p.lastSeq) return;
      p.queue.push({ seq: q, mx: clampIn(m.mx), my: clampIn(m.my), ax: clampIn(m.ax), ay: clampIn(m.ay), b: m.b ? 1 : 0 });
      if (p.queue.length > 10) p.queue.shift();
      break;
    }
    case 'm': { // lock or unlock mining laser
      if (!l || l.state !== 'playing' || !p.alive) return;
      const id = Number(str(m.id)) | 0;
      if (!id) { p.mineTarget = 0; return; }
      const a = l.world.asteroids.get(id);
      if (a && !a.dead && a.type !== 'volatile' && dist(p, a) < p.mineRange + astRadius(a) + 60) p.mineTarget = id;
      break;
    }
    case 'dc': // deploy a holo decoy
      if (!l || l.state !== 'playing' || !p.alive || p.decoys <= 0 || l.t < (p.decoyAt || 0)) return;
      p.decoys--; p.decoyAt = l.t + 1;
      spawnDecoy(l, p);
      break;
    case 'buy':
      if (!l || l.state !== 'playing') return;
      if (m.i) { if (typeof buyInsurance === 'function') buyInsurance(p); return; }
      if (m.h) { if (typeof buyWarp === 'function') buyWarp(p); return; }
      if (m.b) { if (typeof buyBubble === 'function') buyBubble(p); return; }
      if (m.d) { if (p.dock && p.alive && p.decoys < DECOY.max && p.cash >= DECOY.price) { p.cash -= DECOY.price; p.decoys++; } return; }
      if (m.u) buyUpgrade(p, str(m.u));
      else if (m.w) buyWeapon(p, str(m.w));
      break;
    case 'wh': // use Warp Home
      if (l && l.state === 'playing' && p.alive && typeof startWarp === 'function') startWarp(l, p);
      break;
    case 'sw':
      if (l && l.state === 'playing') swapWeapon(p);
      break;
    case 'eq':
      if (l && l.state === 'playing' && p.dock) equipWeapon(p, str(m.w));
      break;
    case 'p':
      send(ws, { t: 'P', c: m.c });
      break;
    case 'leave':
      leave(ws);
      break;
  }
}

wss.on('connection', ws => {
  ws.isAlive = true; ws.msgs = 0;
  ws.on('pong', () => { ws.isAlive = true; });
  ws.on('message', raw => {
    if (++ws.msgs > 60) return;
    let m;
    try { m = JSON.parse(raw); } catch (e) { return; }
    try { handle(ws, m); } catch (e) { console.error('handle error', e); }
  });
  ws.on('close', () => dropped(ws));
  ws.on('error', () => {});
});
// ---------- TV viewers (Party Mode, contract in .team/PARTY_MODE.md section 3) ----------
// A TV watches: it lives in l.viewers, never in l.players, so it takes no ship slot. l.party = id of the TV that owns the lobby.
const envS = (k, d) => (Number(process.env[k]) || d) * 1000; // testing only: shorter waits
const TV_GONE_MS = envS('TV_GONE_S', 10);    // the TV may be gone this long before a player gets the host buttons
const TV_KEEP_MS = envS('TV_KEEP_S', 300);   // and this long before it loses its place
const TV_IDLE_MS = envS('TV_IDLE_S', 1200);  // a TV alone in a lobby or on the end screen is sent home
const TV_ALONE_MS = envS('TV_ALONE_S', 60);  // every human left: the match goes on this long
const TV_SOON_MS = 20000, TV_REMATCH_MS = 25000, MAX_VIEWERS = 2;
const viewers = l => l.viewers ? [...l.viewers.values()] : [];
const everyone = l => [...l.players.values(), ...viewers(l)];
// is someone at the host buttons? (a TV that just dropped out keeps them for a moment)
function hostHere(l) {
  const h = l.players.get(l.hostId), v = l.viewers && l.viewers.get(l.hostId);
  return h ? !!h.ws : !!v && (!!v.ws || Date.now() - v.awayAt < TV_GONE_MS);
}
function passHost(l) {
  const v = l.viewers && l.viewers.get(l.party), h = humans(l).find(q => q.ws) || (v ? null : humans(l)[0]);
  l.hostId = v && v.ws ? v.id : h ? h.id : v ? v.id : null;
}
function addViewer(ws, l, owner) {
  const v = { id: nextPlayerId++, tv: 1, ws, tok: newToken(), awayAt: 0, sent: null, fx: [], ad: [], g: '' };
  l.viewers = l.viewers || new Map(); l.viewers.set(v.id, v);
  if (owner) l.party = l.hostId = v.id;
  l.emptySince = null;
  ws.viewer = v; ws.lobby = l;
  send(ws, { t: 'welcome', id: v.id, code: l.code, tok: v.tok, tv: 1 });
  broadcastLobby(l);
  if (l.state === 'playing') sendWorld(l, v);
}
function removeViewer(l, v) {
  l.viewers.delete(v.id);
  if (l.party === v.id) { l.party = 0; l.soon = 0; }
  if (l.hostId === v.id) passHost(l);
  if (!wipeIfEmpty(l)) broadcastLobby(l);
}
function wipeIfEmpty(l) {
  if (humans(l).length || viewers(l).length) return false;
  l.players.clear();
  l.state = 'lobby'; l.hostId = null; l.party = 0; l.soon = 0;
  l.world = null; l.proj = []; l.loot = []; l.events = []; l.decoys = []; l.pickups = []; l.bases = new Map(); l.freighter = null;
  l.emptySince = Date.now();
  return true;
}
// once a second, for lobbies with a TV in them
function tvTimers(l, now) {
  for (const v of viewers(l)) if (!v.ws && now - v.awayAt > TV_KEEP_MS) removeViewer(l, v);
  if (!viewers(l).length) return;
  if (!hostHere(l) && humans(l).some(q => q.ws)) { passHost(l); broadcastLobby(l); }
  if (l.soon && now - l.soon > TV_SOON_MS) { l.soon = 0; broadcastLobby(l); }
  const n = humans(l);
  if (n.length) l.aloneAt = 0;
  else if (l.state === 'playing' && l.hadHumans) {
    l.aloneAt = l.aloneAt || now;
    if (now - l.aloneAt > TV_ALONE_MS) endMatch(l);
  }
  if (l.state === 'playing' || n.some(q => q.ws)) l.idleAt = 0;
  else if (now - (l.idleAt = l.idleAt || now) > TV_IDLE_MS) {
    for (const v of viewers(l)) if (v.ws) { send(v.ws, { t: 'closed', k: 'tvIdle' }); v.ws.lobby = v.ws.viewer = null; }
    lobbies.delete(l.code);
    return;
  }
  if (l.party) rematchIfReady(l); // the votes may have been in before the rematch was allowed
}

// ---------- Lobby ----------
function teamKey(l, p) { return l.mode === 'team' ? 't' + p.teamIdx : 'p' + p.id; }
function recolor(l) {
  for (const p of l.players.values()) {
    p.color = l.mode === 'team' ? TEAM_COLORS[p.teamIdx] : FFA_COLORS[p.slot];
    p.team = teamKey(l, p);
  }
}
function smallerTeam(l, exclude) {
  const c = [0, 0];
  for (const p of l.players.values()) if (p !== exclude) c[p.teamIdx]++;
  return c[0] <= c[1] ? 0 : 1;
}
function lobbyMsg(l) {
  return JSON.stringify({
    t: 'lobby', code: l.code, hostId: l.hostId, state: l.state, mode: l.mode,
    len: (l.dur || MATCH_SECONDS) / 60, tw: l.twistPick || 'none', re: l.state === 'ended' && l.re ? [...l.re] : [],
    players: [...l.players.values()].map(p => ({
      id: p.id, name: p.name, sk: p.sk, color: p.color, slot: p.slot, ti: p.teamIdx, bot: p.bot ? 1 : 0, diff: p.diff, away: !p.bot && !p.ws ? 1 : 0,
    })),
    results: l.state === 'ended' ? l.results : null,
    ...(l.party || viewers(l).length ? { party: l.party || 0, tv: viewers(l).filter(v => v.ws).length, soon: l.soon ? 1 : 0 } : null),
  });
}
function broadcastLobby(l) {
  const msg = lobbyMsg(l);
  for (const p of everyone(l)) send(p.ws, msg);
}
// everyone who is still connected tapped Rematch: straight into the next match
function rematchIfReady(l) {
  const here = humans(l).filter(q => q.ws);
  if (l.state !== 'ended' || !here.length || !l.re || !here.every(q => l.re.has(q.id))) return false;
  if (l.party && (l.players.size < 2 || Date.now() - l.endedAt < TV_REMATCH_MS)) return false; // the TV shows the end first
  startMatch(l);
  return true;
}
function freeSlot(l) {
  const used = new Set([...l.players.values()].map(p => p.slot));
  let s = 0; while (used.has(s)) s++;
  return s;
}
function makePlayer(l, name, ws, bot, diff) {
  const names = new Set([...l.players.values()].map(p => p.name));
  if (names.has(name)) {
    const base = name.slice(0, 10); let i = 2;
    while (names.has(base + i)) i++;
    name = base + i;
  }
  const p = {
    id: nextPlayerId++, name, sk: [0, 0], ws, bot: !!bot, tok: bot ? null : newToken(), awayAt: 0, diff: diff || 0, slot: freeSlot(l), teamIdx: 0,
    queue: [], lastSeq: 0, lastInput: { mx: 0, my: 0, ax: 0, ay: 0, b: 0 }, lastInputAt: 0,
  };
  p.teamIdx = smallerTeam(l, p);
  l.players.set(p.id, p);
  recolor(l);
  resetForMatch(p);
  return p;
}
// ship look chosen on the phone: [paint 0-7, trail 0-5]; looks only, so anything odd is just the plain ship
function cleanLook(v) {
  const n = (x, max) => Number.isInteger(x) && x >= 0 && x <= max ? x : 0;
  return Array.isArray(v) ? [n(v[0], 7), n(v[1], 5)] : [0, 0];
}
function addHuman(ws, l, rawName, look) {
  const p = makePlayer(l, cleanName(rawName), ws, false, 0);
  p.sk = cleanLook(look);
  l.emptySince = null; l.hadHumans = true;
  if (l.hostId === null) l.hostId = p.id;
  ws.player = p; ws.lobby = l;
  send(ws, { t: 'welcome', id: p.id, code: l.code, tok: p.tok });
  if (l.state === 'playing') joinMidMatch(l, p);
  broadcastLobby(l);
  if (l.state === 'playing') sendWorld(l, p);
}
function addBot(l, diff) {
  const used = new Set([...l.players.values()].map(p => p.name));
  const name = BOT_NAMES.find(n => !used.has(n)) || 'Bot';
  const p = makePlayer(l, name, null, true, diff);
  if (l.state === 'playing') joinMidMatch(l, p);
  return p;
}
function removePlayer(l, p) {
  l.players.delete(p.id);
  if (l.state === 'playing') {
    if (l.mode !== 'team') l.bases.delete(p.team);
    for (const q of l.players.values()) if (q.killerId === p.id) q.killerId = 0;
  }
  if (l.hostId === p.id) {
    passHost(l); // someone who is actually there, if possible
  }
  if (!wipeIfEmpty(l) && !rematchIfReady(l)) broadcastLobby(l);
}
function leave(ws) {
  const l = ws.lobby, p = ws.player, v = ws.viewer;
  ws.lobby = null; ws.player = null; ws.viewer = null;
  if (l && p) removePlayer(l, p);
  if (l && v) removeViewer(l, v);
}
// Connection dropped without pressing Leave: keep the ship for REJOIN_MS so the player can come back
function dropped(ws) {
  const l = ws.lobby, p = ws.player, v = ws.viewer;
  ws.lobby = null; ws.player = null; ws.viewer = null;
  if (l && v && v.ws === ws) { v.ws = null; v.awayAt = Date.now(); v.fx = []; v.ad = []; v.g = ''; broadcastLobby(l); return; }
  if (!l || !p || p.ws !== ws) return;
  p.ws = null; p.awayAt = Date.now(); p.queue = []; p.mineTarget = 0; p.boostT = 0;
  p.lastInput = { mx: 0, my: 0, ax: 0, ay: 0, b: 0 };
  if (l.hostId === p.id) { // hand host to someone still connected
    if (humans(l).some(q => q.ws) || l.party) passHost(l);
  }
  if (!rematchIfReady(l)) broadcastLobby(l); // on the end screen they may have been the last one still undecided
}
// Away for longer: the ship and its base leave the map so nobody can farm them, the seat stays (points, cash, gear)
function parkShip(l, p) {
  p.parked = true; p.alive = false; p.respawnAt = Infinity; p.killerId = 0;
  p.cargo = { units: 0, value: 0, ti: 0 }; p.mineTarget = 0; p.beamLen = 0; p.dock = false; p.wt = 0; p.heist = null; p.hook = null;
  if (l.fdId === p.id) l.fdId = 0;
  if (l.mode !== 'team') l.bases.delete(p.team);
}
function unparkShip(l, p) {
  if (!p.parked) return;
  p.parked = false;
  if (l.state !== 'playing') return;
  if (l.mode !== 'team') { const s = ffaBaseSpot(l); makeBase(l, p.team, p.color, p.name, s.x, s.y, 95); }
  respawn(l, p);
}
function resume(ws, code, tok) {
  const l = lobbies.get(str(code));
  const p = l && tok ? [...l.players.values()].find(q => !q.bot && q.tok === str(tok)) : null;
  const v = l && tok ? viewers(l).find(q => q.tok === str(tok)) : null;
  if (v) {
    if (v.ws && v.ws !== ws) { const old = v.ws; old.viewer = null; old.lobby = null; try { old.terminate(); } catch (e) { /* ignore */ } }
    v.ws = ws; v.awayAt = 0; ws.viewer = v; ws.lobby = l;
    if (l.party === v.id) l.hostId = v.id; // the party's TV gets its buttons back
    send(ws, { t: 'welcome', id: v.id, code: l.code, tok: v.tok, tv: 1, resumed: 1 });
    broadcastLobby(l);
    if (l.state === 'playing') sendWorld(l, v);
    return;
  }
  if (!p) return send(ws, { t: 'resumeFail' });
  if (p.ws && p.ws !== ws) { // an old socket that never closed properly
    const old = p.ws; old.player = null; old.lobby = null;
    try { old.terminate(); } catch (e) { /* ignore */ }
  }
  p.ws = ws; p.awayAt = 0; p.queue = []; p.lastSeq = 0;
  ws.player = p; ws.lobby = l;
  unparkShip(l, p);
  if (!hostHere(l)) l.hostId = p.id; // never leave the buttons with someone who isn't there
  send(ws, { t: 'welcome', id: p.id, code: l.code, tok: p.tok, resumed: 1 });
  broadcastLobby(l);
  if (l.state === 'playing') sendWorld(l, p);
}
// ---------- World ----------
function resetForMatch(p) {
  p.upg = { cargo: 0, mining: 0, engines: 0, shields: 0, hull: 0, dmg: 0, sys: 0 };
  p.cash = 0; p.score = 0; p.kills = 0; p.deaths = 0; p.mined = 0; p.stolen = 0;
  p.weapon = 'pulse'; p.slots = ['pulse', null]; p.active = 0; p.owned = new Set(['pulse']);
  p.streak = 0; p.catchup = 1; p.decoys = 0; p.dryDeaths = 0; p.underdog = 0; p.revengeOn = 0;
  p.charge = 0; p.lockId = 0; p.droneCd = []; fullDrones(p);
  p.cargo = { units: 0, value: 0, ti: 0 };
  p.maxShield = 0; p.maxHull = 0;
  applyStats(p, true);
  p.x = 0; p.y = 0; p.vx = 0; p.vy = 0; p.angle = 0; p.aim = 0;
  p.boostT = 0; p.boostCd = 0; p.en = 1; p.bl = 0; p.bd = 0; p.oc = 0; p.rg = 1; p.hv = 0; p.bub = 0; p.charge = 0; p.dis = 0;
  p.alive = true; p.respawnAt = 0; p.prot = SPAWN_PROT_S; p.killerId = 0;
  p.shieldDelay = 0; p.fireCd = 0; p.emAt = 0; p.gunStep = 0; p.ins = 0; p.wh = 0; p.wt = 0; p.heist = null; p.beamLen = 0; p.mineTarget = 0;
  p.dock = false; p.warpCd = 0; p.grief = new Map(); p.griefProt = false;
  p.lastHitBy = 0; p.lastHitAt = -99; p.queue = [];
  p.ai = { think: Math.random() * 0.5, goal: 'mine', tgt: null, react: 0, aimX: 0, aimY: 0, strafe: 1, strafeT: 0,
    stuckT: 0, jitterT: 0, jx: 0, jy: 0, shopT: 0, wish: null };
}
function applyStats(p, full) {
  const u = p.upg;
  p.cap = Math.round(60 * (1 + 0.2 * u.cargo));
  p.mineRate = 2.5 * (1 + 0.15 * u.mining);
  p.mineRange = 180 * (1 + 0.1 * u.mining);
  p.spd = 340 * (1 + 0.08 * u.engines);
  p.acc = 700 * (1 + 0.12 * u.engines);
  const ms = 40 * (1 + 0.15 * u.shields), mh = 75 * (1 + 0.12 * u.hull);
  if (full) { p.shield = ms; p.hull = mh; }
  else { p.shield += ms - p.maxShield; p.hull += mh - p.maxHull; }
  p.maxShield = ms; p.maxHull = mh;
  p.shRegen = 14 * (1 + 0.1 * u.shields);
  p.dmgMul = 1 + 0.12 * u.dmg;
  p.cdMul = Math.pow(0.9, u.sys);
  p.pspdMul = 1 + 0.1 * u.sys;
}

function farFromBases(l, x, y, min) {
  for (const b of l.bases.values()) if (Math.hypot(b.x - x, b.y - y) < min) return false;
  return true;
}
function makeWorld(l) {
  const w = { asteroids: new Map(), walls: [], nebulae: [], gates: [] };
  l.world = w;
  const ga = Math.random() * Math.PI * 2;
  w.gates = [{ x: Math.cos(ga) * 650, y: Math.sin(ga) * 650 }, { x: -Math.cos(ga) * 650, y: -Math.sin(ga) * 650 }];
  // Broken debris ring around the core: 6 walls with gaps = chokepoints
  const ro = Math.random() * Math.PI;
  for (let i = 0; i < 6; i++) {
    const a = ro + i * Math.PI / 3, cx = Math.cos(a) * 480, cy = Math.sin(a) * 480, o = a + Math.PI / 2;
    w.walls.push({ x1: cx - Math.cos(o) * 100, y1: cy - Math.sin(o) * 100, x2: cx + Math.cos(o) * 100, y2: cy + Math.sin(o) * 100, r: 12 });
  }
  for (let i = 0, tries = 0; i < 4 && tries < 200; tries++) {
    const a = Math.random() * Math.PI * 2, r = rand(800, 1450);
    const cx = Math.cos(a) * r, cy = Math.sin(a) * r;
    if (w.walls.some(o => Math.hypot((o.x1 + o.x2) / 2 - cx, (o.y1 + o.y2) / 2 - cy) < 450)) continue;
    if (w.gates.some(g => Math.hypot(g.x - cx, g.y - cy) < 300)) continue;
    const o = Math.random() * Math.PI, len = rand(200, 300);
    w.walls.push({ x1: cx - Math.cos(o) * len / 2, y1: cy - Math.sin(o) * len / 2, x2: cx + Math.cos(o) * len / 2, y2: cy + Math.sin(o) * len / 2, r: 12 });
    i++;
  }
  for (let i = 0; i < 3; i++) {
    const a = (i / 3) * Math.PI * 2 + rand(-0.4, 0.4), r = rand(600, 1300);
    w.nebulae.push({ x: Math.cos(a) * r, y: Math.sin(a) * r, r: rand(220, 300) });
  }
}
function placeAsteroid(l, a, cx, cy, spread) {
  const w = l.world;
  for (let i = 0; i < 25; i++) {
    let x, y;
    if (cx !== undefined) {
      const ang = Math.random() * Math.PI * 2, d = Math.random() * spread;
      x = cx + Math.cos(ang) * d; y = cy + Math.sin(ang) * d;
    } else {
      const z = ORE[a.type].zone, ang = Math.random() * Math.PI * 2, d = rand(z[0], z[1]);
      x = Math.cos(ang) * d; y = Math.sin(ang) * d;
    }
    if (Math.hypot(x, y) > MAP_R - a.r) continue;
    if (!farFromBases(l, x, y, 260 + a.r)) continue;
    if (w.walls.some(wl => segDist(x, y, wl) < wl.r + a.r + 30)) continue;
    if (w.gates.some(g => Math.hypot(g.x - x, g.y - y) < 110 + a.r)) continue;
    let ok = true;
    for (const o of w.asteroids.values()) {
      if (o === a || o.dead) continue;
      if (Math.hypot(o.x - x, o.y - y) < o.r + a.r + 15) { ok = false; break; }
    }
    if (!ok && i < 24) continue;
    a.x = x; a.y = y;
    return;
  }
}
function spawnAsteroid(l, type, opts = {}) {
  const o = ORE[type];
  const max = opts.amount || Math.round(rand(o.min, o.max));
  const a = {
    id: l.nextId++, type, ti: ORE_TYPES.indexOf(type), x: 0, y: 0, amount: max, max,
    r: opts.r || Math.round(16 + Math.sqrt(max) * 4.5), value: (opts.value || o.value) * (l.twist === 'rich' ? TWIST.richValue : 1), mineMul: opts.mineMul || 1,
    event: opts.event || 0, dead: false, respawnAt: 0, hp: ROCK.hp, fuse: 0, by: 0,
  };
  l.world.asteroids.set(a.id, a);
  placeAsteroid(l, a, opts.x, opts.y, opts.spread || 0);
  l.astChanged.add(a.id);
  return a;
}
function respawnAsteroid(l, a) {
  const o = ORE[a.type];
  a.max = Math.round(rand(o.min, o.max)); a.amount = a.max;
  a.r = Math.round(16 + Math.sqrt(a.max) * 4.5);
  a.dead = false; a.hp = ROCK.hp; a.fuse = 0; a.by = 0;
  placeAsteroid(l, a);
  l.astChanged.add(a.id);
}
function depleteAsteroid(l, a) {
  a.dead = true; a.amount = 0;
  l.fx.push(['x', Math.round(a.x), Math.round(a.y), 1, a.ti]);
  for (const p of l.players.values()) if (p.mineTarget === a.id) p.mineTarget = 0;
  if (a.event) l.world.asteroids.delete(a.id);
  else a.respawnAt = l.t + (a.type === 'volatile' ? ROCK.back : rand(60, 120));
  l.astChanged.add(a.id);
}
// Volatile rocks: shoot one and it blows up, hurting every ship nearby and setting off its neighbours.
const ROCK = { hp: 40, radius: 170, dmg: 70, chain: 0.3, back: 40 };
function hitRock(l, a, dmg, att) {
  if (!a || a.dead || a.type !== 'volatile') return;
  if (att) a.by = att.id;
  if ((a.hp -= dmg) <= 0) explodeRock(l, a);
}
function explodeRock(l, a) {
  const x = a.x, y = a.y, att = l.players.get(a.by) || null;
  a.dead = true; a.amount = 0; a.fuse = 0; a.respawnAt = l.t + ROCK.back;
  for (const p of l.players.values()) if (p.mineTarget === a.id) p.mineTarget = 0;
  l.astChanged.add(a.id);
  l.fx.push(['vx', Math.round(x), Math.round(y), ROCK.radius]);
  for (const o of l.world.asteroids.values()) { // neighbours light a short fuse, so a chain can be seen (and fled)
    if (o.type !== 'volatile' || o.dead || o.fuse || Math.hypot(o.x - x, o.y - y) > ROCK.radius + o.r) continue;
    o.fuse = l.t + ROCK.chain; o.by = a.by;
    l.fx.push(['vf', Math.round(o.x), Math.round(o.y), ROCK.chain]);
  }
  if (typeof detonateMinesAt === 'function') detonateMinesAt(l, x, y, ROCK.radius);
  for (const v of combatants(l)) {
    const d = Math.hypot(v.x - x, v.y - y);
    // everyone gets hurt; only hurting an enemy counts for whoever set it off
    if (d < ROCK.radius + SHIP_R) damage(l, v, ROCK.dmg * (1 - 0.5 * Math.min(1, d / ROCK.radius)), att && att.id !== v.id && att.team !== v.team ? att : null, { w: 'rock' });
  }
  dropLoot(l, x, y, 12, 12 * ORE.gold.value, ORE_TYPES.indexOf('gold'), null, 'npc', 3, { speed: [70, 180] });
}
function updateRocks(l) {
  for (const a of l.world.asteroids.values()) if (a.fuse && !a.dead && l.t >= a.fuse) explodeRock(l, a);
}
function astArr(a) { return [a.id, a.ti, Math.round(a.x), Math.round(a.y), a.r, a.dead ? 0 : r1(a.amount), a.max]; }

function makeBase(l, team, color, name, x, y, r) {
  const b = { key: team, team, color, name, x, y, r, turretCd: 0, alarm: 0, intr: new Map() };
  l.bases.set(team, b);
  return b;
}
const baseRing = l => l.mode === 'gun' ? 1000 : BASE_RING; // Gun Game spawns closer in: straight to the fight
function ffaBaseSpot(l, preferAngle) {
  const ring = baseRing(l);
  for (let i = 0; i < 60; i++) {
    const a = i === 0 && preferAngle !== undefined ? preferAngle : Math.random() * Math.PI * 2;
    const x = Math.cos(a) * ring, y = Math.sin(a) * ring;
    if (farFromBases(l, x, y, 500)) return { x, y };
  }
  const a = Math.random() * Math.PI * 2;
  return { x: Math.cos(a) * ring, y: Math.sin(a) * ring };
}
function makeBases(l) {
  l.bases = new Map();
  if (l.mode === 'team') {
    makeBase(l, 't0', TEAM_COLORS[0], TEAM_NAMES[0], -BASE_RING + 20, 0, 130);
    makeBase(l, 't1', TEAM_COLORS[1], TEAM_NAMES[1], BASE_RING - 20, 0, 130);
  } else {
    for (const p of l.players.values()) {
      const s = ffaBaseSpot(l, p.slot * Math.PI / 4);
      makeBase(l, p.team, p.color, p.name, s.x, s.y, 95);
    }
  }
}
function relocateBase(l, p) {
  const b = l.bases.get(p.team), ring = baseRing(l);
  if (!b) return;
  for (let i = 0; i < 60; i++) {
    const a = Math.random() * Math.PI * 2;
    const x = Math.cos(a) * ring, y = Math.sin(a) * ring;
    if (Math.hypot(x - b.x, y - b.y) < 1200) continue;
    let ok = true;
    for (const o of l.bases.values()) if (o !== b && Math.hypot(o.x - x, o.y - y) < 450) ok = false;
    if (!ok) continue;
    b.x = x; b.y = y; b.intr.clear();
    return;
  }
}
function spawnAtBase(l, p) {
  const b = l.bases.get(p.team);
  const a = Math.random() * Math.PI * 2;
  p.x = (b ? b.x : 0) + Math.cos(a) * 40; p.y = (b ? b.y : 0) + Math.sin(a) * 40;
  p.vx = 0; p.vy = 0;
  p.angle = Math.atan2(-p.y, -p.x); p.aim = p.angle;
  p.wt = 0; p.en = 1; p.bl = 0; p.bd = 0; p.oc = 0; p.bub = 0; // fresh boost bar; bubble and overcharge are lost on death
}
function joinMidMatch(l, p) {
  recolor(l);
  resetForMatch(p);
  if (l.state === 'playing') p.cash = l.startCash || 0;
  if (l.mode !== 'team') {
    const s = ffaBaseSpot(l);
    makeBase(l, p.team, p.color, p.name, s.x, s.y, 95);
  }
  spawnAtBase(l, p);
  if (l.mode === 'gun' && typeof gunSetup === 'function') gunSetup(l, p);
}

function startMatch(l) {
  l.state = 'playing';
  l.t = 0; l.tick = 0; l.nextId = 1;
  l.proj = []; l.loot = []; l.events = []; l.fx = []; l.astChanged = new Set(); l.astMined = new Set();
  l.lastEvent = null; l.goldenStarted = false; l.finalGiant = false; l.freighter = null;
  l.decoys = []; l.pickups = []; l.fdId = 0; l.fdVal = 0; l.fdStarted = false; l.phase = 0; l.rocks = [];
  l.results = null; l.re = new Set(); l.gunWinner = 0; l.soon = 0; l.aloneAt = 0; l.hadHumans = humans(l).length > 0;
  // length, final phase (last 3 minutes, or the last fifth of a short match), head start for short matches, twist
  l.dur = l.dur || MATCH_SECONDS;
  l.fin = Math.min(FINAL_SECONDS, l.dur * 0.2);
  const eco = typeof matchEconomy === 'function' ? matchEconomy(l.dur) : { start: 0, mult: 1 };
  l.startCash = eco.start; l.cashMul = eco.mult;
  l.twist = l.twistPick === 'random' ? pick(TWISTS) : l.twistPick || 'none';
  l.nextEventAt = 60 * l.dur / 900;
  l.schedule = [['supply', 0.25], ['boss', 0.55], ['supply', 0.7]].filter(([t]) => EVENT_TYPES.includes(t) && !(l.mode === 'gun' && t === 'boss'))
    .map(([type, at]) => ({ type, at: l.dur * at - 10, done: false }));
  l.bubbleAt = 0;
  recolor(l);
  for (const p of l.players.values()) { resetForMatch(p); p.cash = l.startCash; p.parked = false; }
  makeBases(l);
  makeWorld(l);
  for (const t of ORE_TYPES) for (let i = 0; i < ORE[t].count; i++) spawnAsteroid(l, t);
  for (const p of l.players.values()) { spawnAtBase(l, p); if (l.mode === 'gun' && typeof gunSetup === 'function') gunSetup(l, p); }
  if (l.party && typeof statsStart === 'function') statsStart(l);
  broadcastLobby(l);
  for (const p of everyone(l)) sendWorld(l, p);
}
// what a phone needs to show its own shots at once: [projectile kind or -1, seconds between shots, speed, range, shots at once, spread] per weapon
const GUN_KINDS = { pulse: 'p', scatter: 's', missiles: 'm', ion: 'i', gravity: 'g', ricochet: 'r' };
const gunSheet = { r: SUPPLY.fireRate, w: WEAPON_IDS.map(k => { const w = WEAPONS[k]; return [PROJ_KINDS.indexOf(GUN_KINDS[k]), w.cd || 0, w.speed || 0, w.range || 0, w.pellets || w.count || 1, w.spread || (k === 'missiles' ? 0.25 : 0)]; }) };
function sendWorld(l, p) {
  if (!p.ws) return;
  p.sent = null; // next snapshot is a full one
  if (p.tv) { p.fx = []; p.ad = []; p.g = ''; }
  const w = l.world;
  send(p.ws, {
    t: 'world', mode: l.mode, mapR: MAP_R, dur: l.dur, fin: l.fin, tw: l.twist,
    ast: [...w.asteroids.values()].map(astArr),
    walls: w.walls.map(o => [Math.round(o.x1), Math.round(o.y1), Math.round(o.x2), Math.round(o.y2), o.r]),
    neb: w.nebulae.map(n => [Math.round(n.x), Math.round(n.y), Math.round(n.r)]),
    gates: w.gates.map(g => [Math.round(g.x), Math.round(g.y)]),
    gun: p.tv ? undefined : gunSheet,
  });
}
// ---------- Combat ----------
function damage(l, v, amt, att, opts = {}) {
  if (v.decoy) { // decoys show hit markers like a real ship, then pop
    if (att && att.ws) l.fx.push(['hm', att.id, Math.round(v.x), Math.round(v.y), r1(amt), 1]);
    v.hp -= amt;
    if (v.hp <= 0) popDecoy(l, v);
    return;
  }
  if (!v.alive || v.prot > 0) return;
  // Bubble shield: eats one hit from a weapon or turret. Black hole and meteors go straight through it.
  if (!opts.hullOnly && (att || opts.w)) {
    if (v.popT > l.t && v.popT - l.t <= BUBBLE.grace) return;
    if (v.bub) {
      v.bub = 0; v.popT = l.t + BUBBLE.grace;
      if (att && att.id !== v.id) { v.lastHitBy = att.id; v.lastHitAt = l.t; v.lastHitW = opts.w; }
      l.fx.push(['bp', Math.round(v.x), Math.round(v.y), v.id, att ? att.id : 0]);
      return;
    }
  }
  if (att && att.underdog && UNDERDOG[att.underdog]) amt *= UNDERDOG[att.underdog].dmg;
  if (l.twist === 'glass') amt *= TWIST.glassDmg;
  if (l.mode === 'gun' && GUN_BOOST[opts.w]) amt *= GUN_BOOST[opts.w];
  if (v.wt > 0 && !v.decoy) { v.wt = 0; l.fx.push(['wp', v.id, Math.round(v.x), Math.round(v.y), 2]); } // a hit cancels the warp
  if (opts.kill && !v.decoy) amt = v.shield + v.hull + 1; // full sniper charge
  if (opts.ion) { v.shield = Math.max(0, v.shield - opts.ion.drain); if (!(v.stallAt > l.t && v.stallAt - l.t <= opts.ion.dis + DISABLE_IMMUNE_S)) { v.dis = Math.max(v.dis, opts.ion.dis); v.stallAt = l.t + opts.ion.dis + DISABLE_IMMUNE_S; } }
  if (att && att.id !== v.id) { // who really did the work (for "third party" kills)
    const by = v.dmgBy || (v.dmgBy = {}), e = by[att.id], did = Math.min(amt, v.shield + v.hull);
    by[att.id] = [did + (e && l.t - e[1] < 10 ? e[0] : 0), l.t];
  }
  if (l.party && typeof statsHit === 'function') statsHit(att, v, Math.min(amt, opts.hullOnly ? v.hull : v.shield + v.hull), opts.w); // TV numbers
  let rest = amt;
  if (!opts.hullOnly && v.shield > 0) { const s = Math.min(v.shield, rest); v.shield -= s; rest -= s; }
  if (rest > 0) v.hull -= rest;
  if (!opts.hullOnly) {
    v.shieldDelay = SHIELD_DELAY_S;
    if (v.shield <= 0 && v.mineTarget) v.mineTarget = 0;
  }
  if (att && att.id !== v.id) {
    v.lastHitBy = att.id; v.lastHitAt = l.t; v.lastHitW = opts.w;
    if (att.ws) l.fx.push(['hm', att.id, Math.round(v.x), Math.round(v.y), r1(amt), rest > 0 ? 1 : 0]);
  }
  if (v.hull <= 0) { v.cause = opts.w; killPlayer(l, v, att); }
}
function dropLoot(l, x, y, units, value, ti, claimTeam, fromTeam, pieces, opts = {}) {
  if (units < 0.5) return;
  const n = pieces || Math.max(1, Math.min(6, Math.ceil(units / 12)));
  for (let i = 0; i < n; i++) {
    const a = Math.random() * Math.PI * 2, s = opts.speed ? rand(opts.speed[0], opts.speed[1]) : rand(40, 100);
    l.loot.push({
      id: l.nextId++, x: x + Math.cos(a) * 10, y: y + Math.sin(a) * 10, vx: Math.cos(a) * s, vy: Math.sin(a) * s,
      units: units / n, value: value / n, ti, claimTeam, claimUntil: claimTeam ? l.t + LOOT_CLAIM_S : 0,
      expire: l.t + LOOT_LIFE_S, from: fromTeam, crate: !!opts.crate,
    });
  }
}
function killPlayer(l, v, k) {
  if (!v.alive) return;
  if ((!k || k === v) && v.lastHitBy && l.t - v.lastHitAt < 4) k = l.players.get(v.lastHitBy) || null;
  if (k === v) k = null;
  const wasWanted = v.streak >= STREAK.wanted;
  // third party: in the last 10 s somebody else hurt them more than the killer did
  const by = v.dmgBy || {}, mine = k && by[k.id] ? by[k.id][0] : 0;
  v.stolenKill = k && Object.keys(by).some(id => +id !== k.id && l.t - by[id][1] < 10 && by[id][0] > mine) ? 1 : 0;
  v.dmgBy = null;
  v.alive = false; v.hull = 0; v.shield = 0; v.streak = 0;
  if (k) { v.dryDeaths = (v.dryDeaths || 0) + 1; v.revengeOn = k.id; } // revenge target = who killed you last
  v.respawnAt = l.t + (l.mode === 'gun' ? GUN_RESPAWN_S : RESPAWN_S); v.deaths++;
  v.mineTarget = 0; v.beamLen = 0; v.dock = false; v.charge = 0; v.bub = 0; v.oc = 0; setSlow(v, 0); unhook(l, v, 0);
  v.killerId = k ? k.id : 0;
  // Cargo Insurance: that share of the cargo becomes your cash, only the rest spills out
  let kept = 0;
  if (v.ins && v.cargo.units > 0.5) { kept = INSURANCE.share; v.ins = 0; v.cash += Math.round(v.cargo.value * kept); }
  v.wt = 0;
  dropLoot(l, v.x, v.y, v.cargo.units * (1 - kept), v.cargo.value * (1 - kept), v.cargo.ti, k ? k.team : null, v.team);
  v.cargo = { units: 0, value: 0, ti: 0 };
  l.fx.push(['x', Math.round(v.x), Math.round(v.y), 3, -1, v.id]);
  // kill feed: which weapon did it (-2 = turret, -1 = the world)
  let wi = WEAPON_IDS.indexOf(v.cause);
  if (k && wi < 0) wi = WEAPON_IDS.indexOf(v.lastHitW);
  l.fx.push(['k', k ? k.id : 0, v.id, wi >= 0 ? wi : v.cause === 'turret' ? -2 : -1]);
  v.cause = v.lastHitW = undefined;
  if (l.mode === 'gun') { if (k) gunKill(l, k, v); }
  else if (k) {
    k.kills++;
    k.streak++;
    // Points move from victim to killer. The higher the victim ranks, the more they lose.
    const ranked = [...l.players.values()].sort((a, b) => b.score - a.score);
    const rank = ranked.indexOf(v), n = ranked.length;
    const leader = rank === 0 && v.score > 0;
    const frac = n > 1 ? KILL_LOSS_TOP - (KILL_LOSS_TOP - KILL_LOSS_LAST) * rank / (n - 1) : KILL_LOSS_TOP;
    const killerLeads = ranked[0] === k && k.score > 0; // the leader steals half as much, to stop snowballing
    const revenge = k.revengeOn === v.id;
    const bounty = leader ? leaderBounty(l) : 0; // read before points move
    const stolen = Math.min(v.score, Math.round(Math.max(v.score * frac, matchEconomy(l.dur).killMin) * (killerLeads ? 0.5 : 1) * (revenge ? 1 + REVENGE_STEAL : 1) * (l.t > l.dur - l.fin ? FINAL_STEAL : 1)));
    v.score -= stolen; k.score += stolen;
    const cash = Math.round(((leader ? bounty : KILL_BOUNTY) + (revenge ? REVENGE_CASH : 0)) * (l.cashMul || 1));
    k.cash += cash;
    if (revenge) { k.revengeOn = 0; l.fx.push(['m', 'revenge', { name: k.name, victim: v.name, cash: REVENGE_CASH }]); }
    if (k.underdog) l.fx.push(['m', 'backInFight', { name: k.name }]);
    k.dryDeaths = 0; k.underdog = 0;
    if (wasWanted) { k.cash += Math.round(STREAK.bounty * (l.cashMul || 1)); l.fx.push(['m', 'wantedDown', { name: k.name, victim: v.name }]); }
    if (k.streak === STREAK.fire) l.fx.push(['m', 'onFire', { name: k.name }]);
    if (k.streak === STREAK.wanted) l.fx.push(['m', 'wanted', { name: k.name, cash: STREAK.bounty }]);
    if (k.ct && k.ct[0] === 'kill2' && wi >= 0 && WEAPON_IDS[wi] === k.slots[1]) k.ct[1] = 1;
    l.fx.push(['kb', k.id, v.id, cash, stolen, leader ? 1 : 0, k.streak, v.stolenKill]);
    if (leader) l.fx.push(['m', 'leaderDown', { name: k.name, victim: v.name }]);
    if (l.fdId === v.id) { k.cash += 200 * (l.cashMul || 1); l.fdId = 0; l.fx.push(['m', 'fdStopped', { name: k.name, cash: 200 }]); }
    const log = (v.grief.get(k.id) || []).filter(t => l.t - t < 120);
    log.push(l.t);
    if (log.length >= 3) { v.griefProt = true; v.grief.set(k.id, []); } else v.grief.set(k.id, log);
  }
  if (l.mode !== 'team') relocateBase(l, v);
}
function respawn(l, p) {
  spawnAtBase(l, p);
  p.alive = true; p.hull = p.maxHull; p.shield = p.maxShield;
  p.prot = SPAWN_PROT_S * (p.griefProt ? 2 : 1); p.griefProt = false;
  p.killerId = 0; p.dis = 0; p.boostT = 0; p.boostRun = 0; p.en = 1; p.bl = 0; p.bd = 0; p.queue = []; p.shieldDelay = 0; p.charge = 0; p.lockId = 0; p.hook = null; setSlow(p, 0);
  p.lastHitBy = 0; p.stallAt = 0; fullDrones(p);
  if (l.mode === 'gun') { gunSetup(l, p); p.underdog = 0; return; }
  p.underdog = (p.dryDeaths || 0) >= 3 ? 2 : (p.dryDeaths || 0) >= 2 ? 1 : 0;
  if (p.underdog) p.hull = p.maxHull * UNDERDOG[p.underdog].hull; // extra hull (over max) until it's shot off
}
// Reward for cracking the supply drop (called by the director)
function giveSupply(l, p) {
  p.cash += SUPPLY.cash * (l.cashMul || 1); p.bub = 1; p.oc = SUPPLY.overchargeS; p.en = 1; p.bl = 0;
}
// ---- Mothership attacks and reward (the director moves it) ----
function bossShot(l, f, a, speed, life) {
  if (l.proj.filter(b => b.team === 'npc').length >= 16) return;
  addProj(l, { kind: 't', owner: 0, team: 'npc', x: f.x + Math.cos(a) * f.r, y: f.y + Math.sin(a) * f.r, vx: Math.cos(a) * speed, vy: Math.sin(a) * speed, life, dmg: BOSS_ATK.dmg, r: 8 });
}
function bossTick(l, f) {
  const c = BOSS_ATK;
  if (!f.atk) { // first tick: size the hull for this match
    const k = (0.45 + 0.35 * Math.min(1.33, l.dur / 900)) * BOSS_HULL * (0.55 + 0.45 * l.players.size / 8);
    f.hull *= k; f.max *= k;
  }
  if (!f.atk) f.atk = { wait: 3, kind: 1, warn: 0, left: 0, gap: 0, angle: 0 };
  const s = f.atk;
  let near = null, nd = c.range;
  for (const q of combatants(l)) { if (q.prot > 0) continue; const d = dist(f, q); if (d < nd) { nd = d; near = q; } }
  if (s.warn > 0) {
    s.warn -= DT;
    if (s.warn > 0) return;
    if (s.kind === 1) {
      const step = Math.PI * 2 / c.ringSlots;
      for (let i = c.ringGap; i < c.ringSlots; i++) bossShot(l, f, s.angle + i * step - (c.ringGap - 1) * step / 2, c.ringSpeed, 4);
    } else { s.left = c.bursts; s.gap = 0; }
  } else if (s.left > 0) {
    s.gap -= DT;
    if (s.gap > 0) return;
    s.gap = 0.3; s.left--;
    if (near) s.angle = Math.atan2(near.y - f.y, near.x - f.x);
    for (let i = -1; i <= 1; i++) bossShot(l, f, s.angle + i * 0.16, c.volleySpeed, 2.4);
  } else if ((s.wait -= DT) <= 0 && near) {
    s.wait = c.every; s.kind = 1 - s.kind; s.warn = c.warn;
    s.angle = s.kind === 1 ? Math.random() * Math.PI * 2 : Math.atan2(near.y - f.y, near.x - f.x); // ring: where the gap is
    l.fx.push(['bw', s.kind, c.warn, r2(s.angle)]);
  }
}
function bossDown(l, f, att) {
  let total = 0;
  for (const d of f.dmg.values()) total += d;
  for (const [id, d] of f.dmg) {
    const p = l.players.get(id), share = d / (total || 1);
    if (!p || share < BOSS_PRIZE.minShare) continue;
    const pts = Math.round(BOSS_PRIZE.points * share);
    p.score += pts; p.cash += Math.round(BOSS_PRIZE.cash * share * (l.cashMul || 1));
    l.fx.push(['d', Math.round(p.x), Math.round(p.y), pts, p.id, ...(l.party ? [1] : [])]); // 1 = a prize, not a delivery (stats.js)
  }
  if (att && att.alive) { att.bub = 1; att.oc = SUPPLY.overchargeS; att.en = 1; att.bl = 0; }
}
// ---- Base robbery and contracts, run once a tick for every living ship ----
function missionTick(l, p) {
  if (p.ctWorld !== l.world) { p.ctWorld = l.world; p.ct = 0; p.ctAt = l.t + CONTRACT_FIRST_S; p.heist = null; p.ctPrev = null; }
  if (p.wt > 0) warpTick(l, p);
  if (l.mode === 'gun') return; // Gun Game: no robbery, no contracts
  heistTick(l, p);
  if (!p.bot) contractTick(l, p);
}
function heistTick(l, p) {
  let base = null;
  if (p.prot <= 0) for (const b of l.bases.values()) if (b.team !== p.team && dist(p, b) < b.r) base = b;
  if (!base || l.t - (base.robbedAt === undefined ? -999 : base.robbedAt) < HEIST.again) { p.heist = null; return; }
  const all = [...l.players.values()], owners = all.filter(q => q.team === base.team);
  if (!owners.length || owners.some(q => q.alive && dist(q, base) < base.r * 1.5)) { p.heist = null; return; }
  const victim = owners.sort((a, b) => b.score - a.score)[0];
  const sum = team => all.filter(q => q.team === team).reduce((s, q) => s + q.score, 0);
  const pts = Math.floor(victim.score * HEIST.share);
  if (pts < 1 || all.every(q => sum(q.team) >= sum(base.team))) { p.heist = null; return; } // last place is left alone
  if (!p.heist || p.heist.base !== base) p.heist = { base, t: 0 };
  if ((p.heist.t += DT) < HEIST.hold) return;
  p.heist = null; base.robbedAt = l.t;
  victim.score -= pts; p.score += pts; p.cash += Math.round(HEIST.cash * (l.cashMul || 1));
  if (p.ct && p.ct[0] === 'rob') p.ct[1] = 1;
  l.fx.push(['ht', p.id, victim.id, pts]);
}
function contractTick(l, p) {
  const prev = p.ctPrev, now = p.ctPrev = { mined: p.mined, score: p.score, cu: p.cargo.units, kills: p.kills, boss: (l.freighter && l.freighter.dmg && l.freighter.dmg.get(p.id)) || 0 };
  const c = p.ct;
  if (!c) {
    if (l.t < p.ctAt) return;
    const boss = l.freighter && l.freighter.kind === 'boss';
    const keys = ['mine', 'bank', 'kill'].concat(p.slots[1] ? ['kill2'] : [], l.t > 90 ? ['rob'] : [], boss ? ['boss', 'boss', 'boss'] : []).filter(k => k !== p.ctLast);
    const key = pick(keys);
    p.ct = [key, 0, CONTRACTS[key][0], Math.round(CONTRACTS[key][1] * (l.cashMul || 1))];
    return;
  }
  if (prev) {
    if (c[0] === 'mine') c[1] = Math.min(c[2], r1(c[1] + Math.max(0, now.mined - prev.mined)));
    else if (c[0] === 'bank' && p.dock && prev.cu > 0.5 && now.cu <= 0.5) c[1] = Math.min(c[2], Math.max(c[1], Math.round(now.score - prev.score)));
    else if (c[0] === 'kill' && now.kills > prev.kills) c[1] = 1;
    else if (c[0] === 'boss') c[1] = Math.min(c[2], Math.round(c[1] + Math.max(0, now.boss - prev.boss)));
  }
  const bossGone = c[0] === 'boss' && !(l.freighter && l.freighter.kind === 'boss');
  if (c[1] >= c[2]) { p.cash += c[3]; l.fx.push(['cd', p.id, c[0], c[3]]); }
  else if (!bossGone) return;
  p.ctLast = c[0]; p.ct = 0; p.ctAt = l.t + CONTRACT_NEXT_S;
}
// ---- Warp Home ----
function startWarp(l, p) {
  const b = l.bases.get(p.team);
  if (l.mode === 'gun' || !p.alive || !p.wh || p.wt > 0 || !b || dist(p, b) <= b.r) return false;
  p.wt = WARP.charge; p.mineTarget = 0;
  l.fx.push(['wp', p.id, Math.round(p.x), Math.round(p.y), 0]);
  return true;
}
function warpTick(l, p) {
  if ((p.wt -= DT) > 0) return;
  p.wt = 0; p.wh = 0; unhook(l, p, 0);
  spawnAtBase(l, p);
  l.fx.push(['wp', p.id, Math.round(p.x), Math.round(p.y), 1]);
}
// ---- Gun Game ----
function gunArm(p) { // hand the ship the weapon of its current step
  const w = GUN_ORDER[Math.min(p.gunStep || 0, GUN_ORDER.length - 1)];
  p.owned = new Set([w]); p.slots = [w, null]; p.active = 0; p.weapon = w;
  p.charge = 0; p.fireCd = 0.3; p.hook = null; p.score = p.gunStep || 0;
}
function gunSetup(l, p) { // full loadout at match start, late join and respawn
  if (l.t <= 0 || p.gunMatch !== l.world) { p.gunMatch = l.world; p.gunKills = 0; }
  for (const k of UPGRADES) p.upg[k] = GUN_LEVEL;
  applyStats(p, true);
  p.cash = 0; fullDrones(p); gunArm(p);
}
function gunKill(l, k, v) {
  k.kills++; k.streak++;
  // being beaten by whoever is in last place sends you back a step
  const alone = [...l.players.values()].every(q => q === k || (q.gunStep || 0) > (k.gunStep || 0)); // alone in last place
  if (alone && (v.gunStep || 0) > 0) { v.gunStep--; v.score = v.gunStep; v.gunKills = 0; }
  k.gunKills = (k.gunKills || 0) + 1;
  const up = k.gunKills >= gunNeed(l.players.size, k.gunStep || 0);
  if (up) { k.gunKills = 0; k.gunStep = (k.gunStep || 0) + 1; k.score = k.gunStep; }
  l.fx.push(['kb', k.id, v.id, 0, 0, 0, k.streak, v.stolenKill]);
  if (!up) return;
  if (k.gunStep >= GUN_ORDER.length) l.gunWinner = k.id;
  else gunArm(k);
}
function enemyOf(team, p) { return p.alive && p.team !== team; }
// Everything that can be shot: living ships plus holo decoys
function combatants(l) {
  const out = [];
  for (const q of l.players.values()) if (q.alive) out.push(q);
  for (const d of l.decoys) out.push(d);
  return out;
}
function findTarget(l, id) {
  if (id === -1) return l.freighter;
  if (id >= DECOY_BASE) return l.decoys.find(d => d.id === id) || null;
  return l.players.get(id) || null;
}
function spawnDecoy(l, p) {
  const sp = Math.max(Math.hypot(p.vx, p.vy), 230), a = p.angle;
  const d = {
    id: DECOY_BASE + l.nextId++, decoy: true, owner: p.id, team: p.team, alive: true, prot: 0, hp: DECOY.hp, life: DECOY.life,
    x: p.x + Math.cos(a) * 6, y: p.y + Math.sin(a) * 6, vx: Math.cos(a) * sp, vy: Math.sin(a) * sp, angle: a, aim: p.aim, heading: a,
    boostT: 0, dis: 0, acc: p.acc, spd: Math.max(p.spd, sp), w: WEAPON_IDS.indexOf(p.weapon), dn: droneBits(p),
    cargo: Math.round(10 * p.cargo.units / p.cap), wob: Math.random() * 6,
  };
  l.decoys.push(d);
  // missiles chasing you get fooled by the decoy
  for (const b of l.proj) if (b.kind === 'm' && b.target === p.id && dist(b, p) < 700) b.target = d.id;
}
function popDecoy(l, d) {
  if (!d.alive) return;
  d.alive = false;
  l.fx.push(['dp', Math.round(d.x), Math.round(d.y), d.owner]);
}
function updateDecoys(l) {
  for (const d of l.decoys) {
    d.wob += DT;
    d.heading += Math.sin(d.wob * 1.7) * 0.6 * DT;
    const inp = { mx: Math.cos(d.heading), my: Math.sin(d.heading), ax: 0, ay: 0, b: 0 };
    step(d, inp, DT, l.world.walls, l.rocks);
    d.aim = d.angle;
    d.life -= DT;
    if (d.life <= 0) popDecoy(l, d);
  }
  l.decoys = l.decoys.filter(d => d.alive);
}
function addProj(l, o) { o.id = l.nextId++; l.proj.push(o); }

const droneCount = p => 2 + (p.upg.sys >= 2 ? 1 : 0) + (p.upg.sys >= 4 ? 1 : 0);
// Drones can be shot down. Each has DRONE_HP; a wrecked drone is rebuilt after DRONE_REBUILD_S, one at a time.
const DRONE_HP = 20, DRONE_REBUILD_S = 5, DRONE_R = 11;
const droneUp = (p, i) => !(p.droneHp && p.droneHp[i] !== undefined && p.droneHp[i] <= 0);
function fullDrones(p) { p.droneHp = [DRONE_HP, DRONE_HP, DRONE_HP, DRONE_HP]; p.droneReb = 0; }
// count in the low 3 bits, which drones are alive in the bits above (for the snapshot)
function droneBits(p) {
  const n = droneCount(p); let m = 0;
  for (let i = 0; i < n; i++) if (droneUp(p, i)) m |= 1 << i;
  return n | (m << 3);
}
function rebuildDrones(p) {
  if (!p.droneHp) fullDrones(p);
  const n = droneCount(p), down = [];
  for (let i = 0; i < n; i++) if (p.droneHp[i] <= 0) down.push(i);
  if (!down.length) { p.droneReb = 0; return; }
  if (p.droneReb <= 0) p.droneReb = DRONE_REBUILD_S;
  p.droneReb -= DT;
  if (p.droneReb <= 0) { p.droneHp[down[0]] = DRONE_HP; p.droneReb = down.length > 1 ? DRONE_REBUILD_S : 0; }
}
function hurtDrone(l, q, i, amt, att) {
  if (!droneUp(q, i)) return;
  q.droneHp[i] -= amt;
  const pos = dronePos(l, q, i, droneCount(q));
  if (att && att.ws) l.fx.push(['hm', att.id, Math.round(pos.x), Math.round(pos.y), r1(amt), 0]);
  if (q.droneHp[i] <= 0) l.fx.push(['dk', Math.round(pos.x), Math.round(pos.y), q.id]);
}
// Enemy drones along a line from (x,y) in direction (dx,dy) for len units: calls fn(owner, index) for each
function dronesOnLine(l, team, x, y, dx, dy, len, rad, fn) {
  for (const q of l.players.values()) {
    if (!q.alive || q.weapon !== 'drones' || !enemyOf(team, q)) continue;
    if (Math.abs(q.x - x) > len + 80 && Math.abs(q.x - (x + dx * len)) > 80) continue;
    const n = droneCount(q);
    for (let i = 0; i < n; i++) {
      if (!droneUp(q, i)) continue;
      const pos = dronePos(l, q, i, n);
      if (rayCircle(x, y, dx, dy, len, pos.x, pos.y, DRONE_R + rad) < len) fn(q, i);
    }
  }
}
function dronePos(l, p, i, n) {
  const a = l.t * 2.2 + i * Math.PI * 2 / n;
  return { x: p.x + Math.cos(a) * WEAPONS.drones.orbit, y: p.y + Math.sin(a) * WEAPONS.drones.orbit };
}
// The enemy closest to where this ship is aiming (used by missile lock and drone focus)
// Is the straight line between two points free of walls and asteroids?
function lineClear(l, x1, y1, x2, y2) {
  const len = Math.hypot(x2 - x1, y2 - y1);
  if (len < 1) return true;
  const dx = (x2 - x1) / len, dy = (y2 - y1) / len, end = len - 20; // ignore the last bit (the target itself)
  for (const wl of l.world.walls) if (rayWall(x1, y1, dx, dy, end, wl, 2) < end) return false;
  for (const a of l.world.asteroids.values()) {
    if (a.dead || Math.abs(a.x - (x1 + x2) / 2) > len / 2 + a.r || Math.abs(a.y - (y1 + y2) / 2) > len / 2 + a.r) continue;
    if (rayCircle(x1, y1, dx, dy, end, a.x, a.y, astRadius(a)) < end) return false;
  }
  return true;
}
// opts: { base, grow } narrows the lock cone; { los: true } skips targets behind rocks/walls
function aimTarget(l, p, maxD, opts) {
  const dx = Math.cos(p.aim), dy = Math.sin(p.aim);
  const base = opts && opts.base !== undefined ? opts.base : 120, grow = opts && opts.grow !== undefined ? opts.grow : 0.35;
  let best = 0, bs = Infinity;
  const consider = (id, x, y) => {
    const rx = x - p.x, ry = y - p.y, fwd = rx * dx + ry * dy;
    if (fwd < 0 || fwd > maxD) return;
    const perp = Math.abs(rx * dy - ry * dx);
    if (perp > base + fwd * grow) return;
    if (opts && opts.los && !lineClear(l, p.x, p.y, x, y)) return;
    const sc = perp + fwd * 0.08;
    if (sc < bs) { bs = sc; best = id; }
  };
  for (const q of combatants(l)) if (enemyOf(p.team, q) && q.prot <= 0) consider(q.id, q.x, q.y);
  if (l.freighter) consider(-1, l.freighter.x, l.freighter.y);
  return best;
}
function castRay(l, p, dx, dy, range, shipR = SHIP_R * 1.5) {
  let best = range, hit = null, rock = null;
  for (const wl of l.world.walls) { const t = rayWall(p.x, p.y, dx, dy, best, wl, 2); if (t < best) { best = t; hit = null; } }
  for (const a of l.world.asteroids.values()) {
    if (a.dead || Math.abs(a.x - p.x) > best + a.r || Math.abs(a.y - p.y) > best + a.r) continue;
    const t = rayCircle(p.x, p.y, dx, dy, best, a.x, a.y, astRadius(a));
    if (t < best) { best = t; hit = null; rock = a; }
  }
  for (const q of combatants(l)) {
    if (!enemyOf(p.team, q) || q.prot > 0) continue;
    const t = rayCircle(p.x, p.y, dx, dy, best, q.x, q.y, shipR);
    if (t < best) { best = t; hit = q; rock = null; }
  }
  if (l.freighter) {
    const t = rayCircle(p.x, p.y, dx, dy, best, l.freighter.x, l.freighter.y, l.freighter.r || 42);
    if (t < best) { best = t; hit = 'f'; rock = null; }
  }
  return { dist: best, hit, rock };
}
function dronesTick(l, p, firing) {
  const w = WEAPONS.drones, n = droneCount(p);
  let target = null;
  if (firing && p.lockId) target = findTarget(l, p.lockId);
  if (target && target.alive === false) target = null;
  if (!target && (p.prot <= 0 || firing)) {
    let bd = w.range;
    for (const q of combatants(l)) {
      if (!enemyOf(p.team, q) || q.prot > 0) continue;
      const d = dist(p, q);
      if (d < bd) { bd = d; target = q; }
    }
  }
  for (let i = 0; i < n; i++) {
    if (p.droneCd[i] === undefined) p.droneCd[i] = rand(0, w.cd);
    p.droneCd[i] -= p.oc > 0 ? DT * SUPPLY.fireRate : DT;
    if (!droneUp(p, i) || !target || p.droneCd[i] > 0) continue;
    const pos = dronePos(l, p, i, n);
    if (Math.hypot(target.x - pos.x, target.y - pos.y) > w.focusRange) continue;
    const spd = w.speed * p.pspdMul, tt = Math.hypot(target.x - pos.x, target.y - pos.y) / spd;
    const a = Math.atan2(target.y + (target.vy || 0) * tt - pos.y, target.x + (target.vx || 0) * tt - pos.x);
    addProj(l, { kind: 'd', owner: p.id, team: p.team, x: pos.x, y: pos.y, vx: Math.cos(a) * spd, vy: Math.sin(a) * spd,
      life: w.focusRange / w.speed + 0.1, dmg: w.dmg * p.dmgMul, r: 3 });
    p.droneCd[i] = w.cd * p.cdMul * rand(0.9, 1.1);
  }
}
function fireWeapons(l, p) {
  const rate = p.oc > 0 ? SUPPLY.fireRate : 1; // Overcharge shoots faster
  p.fireCd -= DT * rate; p.beamLen = 0;
  // twists that change how ships fly (step() reads these; the phone gets them in `me`)
  p.rg = l.twist === 'turbo' ? TWIST.turboRefill : 1; p.hv = l.twist === 'heavy' ? TWIST.heavyPull : 0;
  p.boostRun = p.boostT > 0 ? (p.boostRun || 0) + DT : 0; // how long this boost has been running (for missile locks)
  const inp = p.lastInput, am = Math.hypot(inp.ax, inp.ay);
  if (p.weapon === 'missiles' || p.weapon === 'drones') {
    p.lockId = am > 0.25 ? aimTarget(l, p, p.weapon === 'missiles' ? MISSILE_LOCK_RANGE : WEAPONS.drones.focusRange) : 0;
  } else p.lockId = 0;
  const firing = am >= 0.7;
  missionTick(l, p); // base robbery and contracts
  if (p.hook) harpoonTick(l, p);
  if (p.weapon !== 'sniper') setSlow(p, 0); // swapped away mid-charge: full speed again
  if (p.weapon === 'drones') { if (firing && p.prot > 0) p.prot = 0; dronesTick(l, p, firing); return; }
  if (p.weapon === 'sniper') { sniperTick(l, p, am); return; }
  if (p.weapon === 'laser' && !firing) p.charge = Math.max(0, p.charge - DT * WEAPONS.laser.coolDown);
  if (!firing) return;
  if (p.prot > 0) p.prot = 0;
  const w = WEAPONS[p.weapon], a = p.aim, dx = Math.cos(a), dy = Math.sin(a);
  if (p.weapon === 'laser') { laserTick(l, p, dx, dy, w); return; }
  if (p.fireCd > 0) return;
  p.fireCd = w.cd * p.cdMul;
  const sx = p.x + dx * 20, sy = p.y + dy * 20, spd = w.speed * p.pspdMul, life = w.range / w.speed;
  const base = { owner: p.id, team: p.team, x: sx, y: sy, dmg: w.dmg * p.dmgMul };
  if (p.weapon === 'pulse') {
    addProj(l, { ...base, kind: 'p', vx: dx * spd + p.vx * 0.3, vy: dy * spd + p.vy * 0.3, life, r: 4 });
  } else if (p.weapon === 'gravity') {
    addProj(l, { ...base, kind: 'g', vx: dx * spd + p.vx * 0.3, vy: dy * spd + p.vy * 0.3, life, r: 10, pull: w.pull, pullForce: w.pullForce, blast: w.blast, debrisR: w.debrisR, debrisDps: w.debrisDps * p.dmgMul });
  } else if (p.weapon === 'chain') {
    chainLightning(l, p, sx, sy, dx, dy, w);
  } else if (p.weapon === 'scatter') {
    for (let i = 0; i < w.pellets; i++) {
      const ang = a + (i / (w.pellets - 1) - 0.5) * 2 * w.spread + rand(-0.04, 0.04);
      const s = spd * rand(0.9, 1.05);
      addProj(l, { ...base, kind: 's', vx: Math.cos(ang) * s + p.vx * 0.3, vy: Math.sin(ang) * s + p.vy * 0.3, life, r: 3 });
    }
  } else if (p.weapon === 'missiles') {
    const target = p.lockId || 0; // locked: the enemy closest to where you aim
    for (let i = 0; i < w.count; i++) {
      const ang = a + (i - 1) * 0.25;
      addProj(l, { ...base, kind: 'm', vx: Math.cos(ang) * spd, vy: Math.sin(ang) * spd, life, r: 5, target, turn: w.turn });
    }
  } else if (p.weapon === 'mines') {
    const mine = l.proj.filter(b => b.kind === 'n' && b.owner === p.id && !b.gone);
    if (mine.length >= w.max) mine[0].gone = true; // the oldest one fizzles out
    const back = p.angle + Math.PI;
    addProj(l, { ...base, kind: 'n', x: p.x + Math.cos(back) * 30, y: p.y + Math.sin(back) * 30,
      vx: 0, vy: 0, life: w.life, age: 0, fuse: 0, r: 12 });
  } else if (p.weapon === 'ricochet') {
    addProj(l, { ...base, kind: 'r', vx: dx * spd + p.vx * 0.3, vy: dy * spd + p.vy * 0.3, life, r: w.r, bounce: 0 });
  } else if (p.weapon === 'harpoon') {
    if (p.hook) { p.fireCd = 0.2; return; } // one line at a time
    addProj(l, { ...base, kind: 'k', vx: dx * spd, vy: dy * spd, life, r: 8 });
  } else if (p.weapon === 'ion') {
    addProj(l, { ...base, kind: 'i', vx: dx * spd, vy: dy * spd, life, r: 7, ion: { drain: w.drain, dis: w.disable } });
  }
}
// Slows a ship to `mul` of its top speed (0 = back to normal). The phone gets the new speed in `me`, so prediction agrees.
function setSlow(p, mul) {
  const slowed = p.slowSpd !== undefined && p.spd === p.slowSpd; // an upgrade bought meanwhile resets spd by itself
  if (mul && !slowed) { p.fastSpd = p.spd; p.spd = p.slowSpd = p.spd * mul; }
  else if (!mul && slowed) { p.spd = p.fastSpd; p.slowSpd = undefined; }
}
// Sniper: holding the stick charges, letting go fires along the last direction you were holding.
// Once charging, a thumb that drifts inward keeps the charge: only really letting go (or the mouse button, 0.5) fires.
const SNIPE_HOLD = 0.55;
const sniperFull = c => c >= 0.99; // the one meaning of "full": the snapshot (net.js) uses it too, so a bar that shows full always kills
function sniperTick(l, p, am) {
  const w = WEAPONS.sniper, firing = am >= (p.charge > 0 ? SNIPE_HOLD : 0.7);
  // a dropped or badly lagging player must not fire by accident
  if (!p.bot && (!p.ws || (p.lastSeq > 0 && p.lastInput.seq === undefined))) { p.charge = 0; setSlow(p, 0); return; }
  if (firing) {
    if (p.prot > 0) p.prot = 0;
    if (p.fireCd <= 0) {
      const a = Math.atan2(p.lastInput.ay, p.lastInput.ax);
      if (p.charge <= 0) p.steady = p.prevAim = p.prevAim2 = p.holdAim = a;
      // the steady point follows the aim at a limited speed; whatever it cannot follow spills charge
      const gap = angDiff(p.steady, a), step = w.track * DT, over = Math.abs(gap) - step - w.slack;
      p.steady = over > 0 ? a : p.steady + Math.max(-step, Math.min(step, gap));
      p.charge = Math.min(1, p.charge + DT * (p.oc > 0 ? SUPPLY.fireRate : 1) / w.charge);
      if (over > 0) p.charge = Math.max(Math.min(p.charge, w.keep), p.charge - over * w.spill);
      p.prevAim2 = p.prevAim; p.prevAim = p.holdAim; p.holdAim = a;
    }
  } else if (p.charge > 0) {
    // a lifting thumb often rolls the stick in its last moment: if the aim was still until then, that roll does not count
    const rolled = Math.abs(angDiff(p.holdAim, p.prevAim)) > 0.05 && Math.abs(angDiff(p.prevAim, p.prevAim2)) < 0.04;
    if (p.charge >= w.minCharge) sniperShot(l, p, rolled ? p.prevAim : p.holdAim);
    p.charge = 0;
  }
  setSlow(p, p.charge > 0 ? w.slow : 0);
  // while charging, beamLen tells every phone how long to draw the warning laser
  if (p.charge > 0) p.beamLen = Math.max(20, castRay(l, p, Math.cos(p.holdAim), Math.sin(p.holdAim), w.range, w.hitR).dist);
}
function sniperShot(l, p, aim) {
  const w = WEAPONS.sniper, c = p.charge, full = sniperFull(c), dx = Math.cos(aim), dy = Math.sin(aim);
  const dmg = (full ? w.fullDmg : w.minDmg + (w.maxDmg - w.minDmg) * Math.pow(c, 1.5)) * p.dmgMul;
  p.fireCd = w.cd * (full ? 1 : w.cdMin + (1 - w.cdMin) * c * c) * p.cdMul;
  const r = castRay(l, p, dx, dy, w.range, w.hitR);
  dronesOnLine(l, p.team, p.x, p.y, dx, dy, r.dist, 3, (q, i) => hurtDrone(l, q, i, dmg, p));
  shootMines(l, p.team, p.x, p.y, dx, dy, r.dist, 3);
  if (r.hit === 'f') damageFreighter(l, dmg, p);
  else if (r.hit) damage(l, r.hit, dmg, p, { w: 'sniper', kill: full });
  else if (r.rock) shootRock(l, r.rock, dmg, p);
  const ex = p.x + dx * r.dist, ey = p.y + dy * r.dist;
  l.fx.push(['sn', Math.round(p.x), Math.round(p.y), Math.round(ex), Math.round(ey), p.id, full ? 10 : Math.min(9, Math.round(c * 10))]);
  if (r.hit) l.fx.push(['h', Math.round(ex), Math.round(ey), 7]);
}
// Chain Lightning: zaps the enemy closest to your aim, then arcs to nearby enemies
function chainLightning(l, p, sx, sy, dx, dy, w) {
  const pts = [Math.round(sx), Math.round(sy)];
  const first = aimTarget(l, p, w.range, { base: w.coneBase, grow: w.coneGrow, los: true });
  if (!first) { // fizzle: the bolt stops at the first rock/wall in the way
    const r = castRay(l, p, dx, dy, w.range * 0.6);
    pts.push(Math.round(p.x + dx * r.dist), Math.round(p.y + dy * r.dist));
    l.fx.push(['ch', p.id, ...pts]);
    return;
  }
  let cur = findTarget(l, first);
  const hit = new Set();
  let dmg = w.dmg * p.dmgMul;
  for (let j = 0; j <= w.jumps && cur; j++) {
    pts.push(Math.round(cur.x), Math.round(cur.y));
    hit.add(cur);
    if (cur === l.freighter) damageFreighter(l, dmg, p); else damage(l, cur, dmg, p, { w: 'chain' });
    dmg *= w.falloff;
    let next = null, bd = w.jump;
    for (const q of combatants(l)) {
      if (!enemyOf(p.team, q) || q.prot > 0 || hit.has(q)) continue;
      const d = Math.hypot(q.x - cur.x, q.y - cur.y);
      if (d < bd) { bd = d; next = q; }
    }
    cur = next;
  }
  l.fx.push(['ch', p.id, ...pts]);
}
// Gravity Well detonation: damage falls off from the center
function gravityBlast(l, b) {
  const att = l.players.get(b.owner) || null;
  for (const q of combatants(l)) {
    if (!enemyOf(b.team, q) || q.prot > 0) continue;
    const d = Math.hypot(q.x - b.x, q.y - b.y);
    if (d < b.blast) damage(l, q, b.dmg * (1 - 0.5 * d / b.blast), att, { w: 'gravity' });
  }
  if (l.freighter && Math.hypot(l.freighter.x - b.x, l.freighter.y - b.y) < b.blast + (l.freighter.r || 42)) damageFreighter(l, b.dmg, att);
  for (const q of l.players.values()) {
    if (!q.alive || q.weapon !== 'drones' || !enemyOf(b.team, q)) continue;
    const n = droneCount(q);
    for (let i = 0; i < n; i++) { const pos = dronePos(l, q, i, n); if (Math.hypot(pos.x - b.x, pos.y - b.y) < b.blast) hurtDrone(l, q, i, b.dmg, att); }
  }
  blastRocks(l, b.x, b.y, b.blast, b.dmg, att);
  l.fx.push(['gx', Math.round(b.x), Math.round(b.y), b.owner]);
}
function laserTick(l, p, dx, dy, w) {
  const r = castRay(l, p, dx, dy, w.range);
  const best = r.dist, hit = r.hit;
  p.beamLen = Math.max(20, best);
  let onDrone = false;
  dronesOnLine(l, p.team, p.x, p.y, dx, dy, best, 2, () => { onDrone = true; });
  // heat builds while the beam is on something, cools when it slips off
  if (hit || onDrone) p.charge = Math.min(1, p.charge + DT / w.heatUp);
  else p.charge = Math.max(0, p.charge - DT * w.coolDown);
  const amt = w.dps * (w.cold + (w.hot - w.cold) * p.charge * p.charge) * p.dmgMul * (p.oc > 0 ? SUPPLY.fireRate : 1) * DT;
  dronesOnLine(l, p.team, p.x, p.y, dx, dy, best, 2, (q, i) => hurtDrone(l, q, i, amt, p));
  shootMines(l, p.team, p.x, p.y, dx, dy, best, 2);
  if (hit === 'f') damageFreighter(l, amt, p);
  else if (hit) damage(l, hit, amt, p, { w: 'laser' });
  else if (r.rock) shootRock(l, r.rock, amt, p);
  if (hit && l.tick % 3 === 0) l.fx.push(['h', Math.round(p.x + dx * best), Math.round(p.y + dy * best)]);
}
// ---- Ricochet Disc: mirror the flight off whatever it touched, and hit harder ----
function bounceDisc(l, b, dx, dy, t, solid) {
  const hx = b.x + dx * t, hy = b.y + dy * t;
  let cx = solid.x, cy = solid.y; // asteroid center, or the closest point of a wall
  if (solid.x1 !== undefined) {
    const sx = solid.x2 - solid.x1, sy = solid.y2 - solid.y1;
    const k = Math.max(0, Math.min(1, ((hx - solid.x1) * sx + (hy - solid.y1) * sy) / (sx * sx + sy * sy)));
    cx = solid.x1 + sx * k; cy = solid.y1 + sy * k;
  }
  let nx = hx - cx, ny = hy - cy; const n = Math.hypot(nx, ny) || 1; nx /= n; ny /= n;
  const vn = b.vx * nx + b.vy * ny;
  if (vn < 0) { b.vx -= 2 * vn * nx; b.vy -= 2 * vn * ny; }
  const clear = (solid.x1 !== undefined ? solid.r : astRadius(solid)) + b.r + 1; // step right out, or it bounces twice
  b.x = cx + nx * clear; b.y = cy + ny * clear;
  b.bounce++; b.dmg *= WEAPONS.ricochet.grow; b.life -= DT;
  l.fx.push(['rb', Math.round(hx), Math.round(hy), b.bounce]);
}
// ---- Volatile rocks (the blow-up itself is hitRock/explodeRock in world.js) ----
function shootRock(l, a, dmg, att) { if (a.type === 'volatile' && typeof hitRock === 'function') hitRock(l, a, dmg, att); }
function blastRocks(l, x, y, radius, dmg, att) {
  for (const a of l.world.asteroids.values()) if (!a.dead && a.type === 'volatile' && Math.hypot(a.x - x, a.y - y) < radius + a.r) shootRock(l, a, dmg, att);
}
function detonateMinesAt(l, x, y, radius) { // a rock blast sets off nearby mines a moment later
  for (const b of l.proj) if (b.kind === 'n' && !b.gone && !b.fuse && Math.hypot(b.x - x, b.y - y) < radius) b.fuse = 0.15;
}
// ---- Harpoon line: reel in, siphon cargo, snap ----
function unhook(l, p, why) { if (p.hook) { p.hook = null; l.fx.push(['hx', p.id, why]); } }
function harpoonTick(l, p) {
  const w = WEAPONS.harpoon, h = p.hook, q = l.players.get(h.id);
  h.t += DT;
  if (!q || !q.alive || !p.alive || p.weapon !== 'harpoon' || h.t > w.hold) return unhook(l, p, 0);
  h.boost = q.boostT > 0 ? h.boost + DT : 0;
  const dx = p.x - q.x, dy = p.y - q.y, d = Math.hypot(dx, dy) || 1;
  if (h.boost >= w.breakBoost || d > w.snap || !lineClear(l, p.x, p.y, q.x, q.y)) return unhook(l, p, 1);
  if (d > 110) { q.vx += dx / d * w.pull * DT; q.vy += dy / d * w.pull * DT; }
  // cargo flows down the line while there is room in your hold
  const take = Math.min(w.siphon * DT, q.cargo.units, Math.max(0, p.cap - p.cargo.units));
  if (take > 0) {
    const val = q.cargo.value * (take / q.cargo.units);
    q.cargo.units -= take; q.cargo.value -= val;
    p.cargo.units += take; p.cargo.value += val; p.cargo.ti = Math.max(p.cargo.ti, q.cargo.ti); p.stolen += val;
  }
  damage(l, q, w.dps * p.dmgMul * DT, p, { w: 'harpoon' });
}
// ---- Mines ----
function mineTick(l, b) { // returns false once the mine is finished
  const w = WEAPONS.mines;
  b.age += DT; b.life -= DT;
  if (b.fuse > 0) {
    b.fuse -= DT;
    if (b.fuse > 0) return true;
    mineBlast(l, b); return false;
  }
  if (b.age >= w.arm) for (const q of combatants(l)) {
    if (!enemyOf(b.team, q) || q.prot > 0 || Math.hypot(q.x - b.x, q.y - b.y) > w.trigger) continue;
    b.fuse = w.fuse; l.fx.push(['mnt', Math.round(b.x), Math.round(b.y)]);
    break;
  }
  return b.life > 0;
}
function mineBlast(l, b) {
  const w = WEAPONS.mines, att = l.players.get(b.owner) || null;
  for (const q of combatants(l)) {
    if (!enemyOf(b.team, q) || q.prot > 0) continue;
    const d = Math.hypot(q.x - b.x, q.y - b.y);
    if (d < w.blast) damage(l, q, b.dmg * (1 - 0.5 * d / w.blast), att, { w: 'mines' });
  }
  if (l.freighter && Math.hypot(l.freighter.x - b.x, l.freighter.y - b.y) < w.blast + (l.freighter.r || 42)) damageFreighter(l, b.dmg, att);
  blastRocks(l, b.x, b.y, w.blast, b.dmg, att);
  l.fx.push(['mx', Math.round(b.x), Math.round(b.y), b.owner]);
}
// Shots and beams destroy enemy mines in their path (no blast)
function shootMines(l, team, x, y, dx, dy, len, rad) {
  for (const b of l.proj) {
    if (b.kind !== 'n' || b.gone || b.team === team) continue;
    if (rayCircle(x, y, dx, dy, len, b.x, b.y, b.r + rad) > len) continue;
    b.gone = true; l.fx.push(['dk', Math.round(b.x), Math.round(b.y), b.owner]);
  }
}
function updateProjectiles(l) {
  const keep = [];
  for (const b of l.proj) {
    if (b.gone) continue;
    if (b.kind === 'n') { if (mineTick(l, b)) keep.push(b); continue; }
    if (b.kind === 'm' && b.target) {
      const tg = findTarget(l, b.target);
      // Counterplay: a real burst of boost, or an asteroid between missile and target, breaks the lock
      if (!tg || tg.alive === false || tg.boostRun >= MISSILE_BREAK_S) b.target = 0;
      else {
        const ox = tg.x - b.x, oy = tg.y - b.y, dd = Math.hypot(ox, oy);
        if (dd > 1) for (const k of l.rocks) {
          if (Math.abs(k.x - b.x) > dd + k.r || Math.abs(k.y - b.y) > dd + k.r) continue;
          if (rayCircle(b.x, b.y, ox / dd, oy / dd, dd, k.x, k.y, k.r) < dd) { b.target = 0; break; }
        }
      }
      if (b.target) {
        const want = Math.atan2(tg.y - b.y, tg.x - b.x), cur = Math.atan2(b.vy, b.vx);
        const d = angDiff(cur, want), turn = Math.max(-b.turn * DT, Math.min(b.turn * DT, d));
        const sp = Math.hypot(b.vx, b.vy), na = cur + turn;
        b.vx = Math.cos(na) * sp; b.vy = Math.sin(na) * sp;
      }
    }
    if (b.kind === 'g') {
      for (const q of combatants(l)) {
        if (!enemyOf(b.team, q) || q.prot > 0) continue;
        const ox = b.x - q.x, oy = b.y - q.y, d = Math.hypot(ox, oy);
        if (d < b.pull && d > 1) { const a = b.pullForce * (1 - d / b.pull) + 250; q.vx += ox / d * a * DT; q.vy += oy / d * a * DT; }
        if (d < b.debrisR) damage(l, q, b.debrisDps * DT, l.players.get(b.owner) || null, { w: 'gravity' }); // orbiting debris grinds you
      }
      for (const c of l.loot) {
        const ox = b.x - c.x, oy = b.y - c.y, d = Math.hypot(ox, oy);
        if (d < b.pull && d > 1) { c.vx += ox / d * 300 * DT; c.vy += oy / d * 300 * DT; }
      }
      // The orb drifts through asteroids and ships, slowing down so it lingers, and stops at walls.
      const k = Math.pow(0.35, DT);
      b.vx *= k; b.vy *= k;
      const nx = b.x + b.vx * DT, ny = b.y + b.vy * DT;
      if (l.world.walls.some(wl => segDist(nx, ny, wl) < wl.r + b.r) || Math.hypot(nx, ny) > MAP_R) { b.vx = 0; b.vy = 0; }
      else { b.x = nx; b.y = ny; }
      b.life -= DT;
      if (b.life <= 0) gravityBlast(l, b); else keep.push(b);
      continue;
    }
    const sp = Math.hypot(b.vx, b.vy), len = sp * DT, dx = b.vx / sp, dy = b.vy / sp;
    let best = len, hit = null, solid = null;
    for (const wl of l.world.walls) { const t = rayWall(b.x, b.y, dx, dy, best, wl, b.r); if (t < best) { best = t; hit = 'wall'; solid = wl; } }
    for (const a of l.world.asteroids.values()) {
      if (a.dead || Math.abs(a.x - b.x) > a.r + len + 10 || Math.abs(a.y - b.y) > a.r + len + 10) continue;
      const t = rayCircle(b.x, b.y, dx, dy, best, a.x, a.y, astRadius(a) + b.r);
      if (t < best) { best = t; hit = 'ast'; solid = a; }
    }
    for (const q of combatants(l)) {
      if (!enemyOf(b.team, q) || q.prot > 0) continue;
      if (Math.abs(q.x - b.x) > len + 40 || Math.abs(q.y - b.y) > len + 40) continue;
      const t = rayCircle(b.x, b.y, dx, dy, best, q.x, q.y, SHIP_R * 1.5 + b.r);
      if (t < best) { best = t; hit = q; }
    }
    if (l.freighter && b.team !== 'npc') {
      const t = rayCircle(b.x, b.y, dx, dy, best, l.freighter.x, l.freighter.y, (l.freighter.r || 42) + b.r);
      if (t < best) { best = t; hit = 'f'; }
    }
    if (b.kind !== 'g' && b.team !== 'npc') { // shots chew through enemy drones on the way (and keep going)
      const att = l.players.get(b.owner) || null;
      dronesOnLine(l, b.team, b.x, b.y, dx, dy, best, b.r, (q, i) => {
        const key = q.id * 8 + i;
        if (!b.droneHits) b.droneHits = new Set();
        if (b.droneHits.has(key)) return;
        b.droneHits.add(key); hurtDrone(l, q, i, b.dmg, att);
      });
      shootMines(l, b.team, b.x, b.y, dx, dy, best, b.r);
    }
    if (hit === 'ast') shootRock(l, solid, b.dmg, l.players.get(b.owner) || null);
    if (b.kind === 'r' && (hit === 'wall' || hit === 'ast') && b.bounce < WEAPONS.ricochet.bounces) { bounceDisc(l, b, dx, dy, best, solid); keep.push(b); continue; }
    if (hit && b.kind === 'g') { b.x += dx * best; b.y += dy * best; gravityBlast(l, b); continue; }
    if (hit) {
      const hx = b.x + dx * best, hy = b.y + dy * best;
      const att = l.players.get(b.owner) || null;
      if (hit === 'f') damageFreighter(l, b.dmg, att);
      else if (typeof hit === 'object') {
        const bubbled = hit.bub || hit.popT > l.t;
        damage(l, hit, b.dmg, att, { ion: b.ion, w: KIND_WEAPON[b.kind] });
        if (b.kind === 'k' && att && !bubbled && !hit.decoy && hit.alive && att.alive && att.weapon === 'harpoon') {
          att.hook = { id: hit.id, t: 0, boost: 0 }; l.fx.push(['hk', att.id, hit.id]);
        }
      }
      l.fx.push(['h', Math.round(hx), Math.round(hy), PROJ_KINDS.indexOf(b.kind)]);
      continue;
    }
    b.x += b.vx * DT; b.y += b.vy * DT;
    b.life -= DT;
    if (b.kind === 'g' && b.life <= 0) { gravityBlast(l, b); continue; }
    if (b.life > 0 && Math.hypot(b.x, b.y) < MAP_R + 100) keep.push(b);
  }
  l.proj = keep.filter(b => !b.gone);
}
// ---------- Freighter ----------
function breakDerelict(l, att) {
  const f = l.freighter;
  if (!f) return;
  const value = 650 + 150 * l.phase, n = 10;
  for (let i = 0; i < n; i++) {
    dropLoot(l, f.x, f.y, value / n / 15, value / n, pick([2, 3, 3, 4, 4, 5]), null, 'npc', 1, { crate: true, speed: [90, 280] });
  }
  for (let i = 0; i < 2; i++) {
    const a = Math.random() * Math.PI * 2, sp = rand(80, 200);
    l.pickups.push({ id: l.nextId++, x: f.x, y: f.y, vx: Math.cos(a) * sp, vy: Math.sin(a) * sp, kind: 'decoy', expire: l.t + 45 });
  }
  l.fx.push(['x', Math.round(f.x), Math.round(f.y), 5, -1]);
  l.fx.push(att ? ['m', 'derelictBy', { name: att.name }] : ['m', 'derelict']);
  const e = l.events.find(ev => ev.id === f.ev);
  if (e) e.state = 'done';
  l.freighter = null;
}
function damageFreighter(l, amt, att) {
  const f = l.freighter;
  if (!f) return;
  if (f.kind === 'boss') { // remember who hurt it how much: the reward is shared by damage
    if (att) f.dmg.set(att.id, (f.dmg.get(att.id) || 0) + Math.min(amt, f.hull));
    f.hull -= amt;
    if (f.hull <= 0) bossKilled(l, att);
    return;
  }
  f.hull -= amt;
  if (f.hull <= 0 && f.kind === 'derelict') { breakDerelict(l, att); return; }
  if (f.hull <= 0) {
    const value = 600 + 100 * l.phase, units = value / 20;
    dropLoot(l, f.x, f.y, units, value, 4, att ? att.team : null, 'npc', 8);
    l.pickups.push({ id: l.nextId++, x: f.x, y: f.y, vx: rand(-80, 80), vy: rand(-80, 80), kind: 'decoy', expire: l.t + 45 });
    l.fx.push(['x', Math.round(f.x), Math.round(f.y), 5, -1]);
    l.fx.push(att ? ['m', 'freighterDown', { name: att.name }] : ['m', 'freighterDownAnon']);
    const e = l.events.find(ev => ev.id === f.ev);
    if (e) e.state = 'done';
    l.freighter = null;
  }
}

// ---------- Alien Mothership ----------
const BOSS_SHIP = { hull: 1200, perShip: 260, speed: 40, r: 80 };
function bossKilled(l, att) {
  const f = l.freighter;
  l.fx.push(['x', Math.round(f.x), Math.round(f.y), 5, -1], ['x', Math.round(f.x + 50), Math.round(f.y - 30), 5, -1], ['x', Math.round(f.x - 45), Math.round(f.y + 35), 5, -1]);
  if (typeof bossDown === 'function') bossDown(l, f, att); // rewards (combat.js)
  l.fx.push(att ? ['m', 'bossDown', { name: att.name }] : ['m', 'The mothership is down!']);
  const e = l.events.find(ev => ev.id === f.ev);
  if (e) e.state = 'done';
  l.freighter = null;
}

// ---------- Supply drop ----------
const SUPPLY_HOLD_S = 4;
// Stay in the zone with no enemy in it to crack the pod open. Contested = paused, left alone = slowly closes again.
function updateSupply(l, e) {
  let holder = null, contested = false, stillThere = false;
  for (const p of l.players.values()) {
    if (!p.alive || (!p.bot && !p.ws) || Math.hypot(p.x - e.x, p.y - e.y) > e.r) continue;
    if (p.id === e.holder) stillThere = true;
    if (!holder) holder = p; else if (p.team !== holder.team) contested = true;
  }
  if (contested) return;
  if (!holder) { e.prog = Math.max(0, e.prog - DT * 25); if (!e.prog) e.holder = 0; return; }
  if (!stillThere) {
    const was = l.players.get(e.holder);
    if (!was || was.team !== holder.team) e.prog = 0; // someone else starts from scratch
    e.holder = holder.id;
  }
  e.prog += DT / SUPPLY_HOLD_S * 100;
  if (e.prog < 100) return;
  const p = l.players.get(e.holder) || holder;
  if (typeof giveSupply === 'function') giveSupply(l, p);
  l.fx.push(['pk', p.id, 2], ['x', Math.round(e.x), Math.round(e.y), 3, -1], ['m', 'supplyCracked', { name: p.name }]);
  endEvent(l, e);
}

// ---------- Events ----------
function eventSpot(l, minR, maxR) {
  minR = Math.max(minR, CORE_R + 150);
  for (let i = 0; i < 40; i++) {
    const a = Math.random() * Math.PI * 2, r = rand(minR, maxR);
    const x = Math.cos(a) * r, y = Math.sin(a) * r;
    if (farFromBases(l, x, y, 800)) return { x, y };
  }
  const a = Math.random() * Math.PI * 2, r = rand(minR, maxR);
  return { x: Math.cos(a) * r, y: Math.sin(a) * r };
}
function addEvent(l, type, spot) {
  const e = { id: l.nextId++, type, state: 'warn', x: 0, y: 0, r: 0, startsAt: l.t, endsAt: 0, ast: [] };
  const loc = LOCATION_EVENTS.has(type);
  if (loc) e.startsAt = l.t + 10;
  if (type === 'ore2x') { Object.assign(e, eventSpot(l, 400, 1300)); e.r = 350; }
  if (type === 'shower') { Object.assign(e, eventSpot(l, 400, 1300)); e.r = 280; }
  if (type === 'giant') { Object.assign(e, eventSpot(l, 300, 1100)); e.r = 120; }
  if (type === 'blackhole') { Object.assign(e, eventSpot(l, 450, 1100)); e.r = 750; }
  if (type === 'derelict') { Object.assign(e, eventSpot(l, 500, 1350)); e.r = 220; }
  if (type === 'meteor') { Object.assign(e, eventSpot(l, 500, 1350)); e.r = 330; e.meteors = []; e.nextM = 0; }
  if (type === 'freighter') {
    const a = Math.random() * Math.PI * 2;
    e.x = Math.cos(a) * 1600; e.y = Math.sin(a) * 1600;
    const b = a + Math.PI + rand(-0.5, 0.5);
    e.ex = Math.cos(b) * 1600; e.ey = Math.sin(b) * 1600;
    e.r = 60;
  }
  if (type === 'supply') { Object.assign(e, eventSpot(l, 350, 1200)); e.r = 140; e.prog = 0; e.holder = 0; }
  if (type === 'boss') { // flies in from one side, through the middle, out the other
    const a = Math.random() * Math.PI * 2, b = a + Math.PI + rand(-0.3, 0.3);
    e.x = Math.cos(a) * 1500; e.y = Math.sin(a) * 1500; e.ex = Math.cos(b) * 1500; e.ey = Math.sin(b) * 1500;
    e.r = BOSS_SHIP.r;
  }
  if (spot) { e.x = spot.x; e.y = spot.y; if (spot.r) e.r = spot.r; e.big = !!spot.big; }
  l.events.push(e);
  l.lastEvent = type;
  if (!loc) activateEvent(l, e);
  return e;
}
function activateEvent(l, e) {
  e.state = 'active';
  const dur = { ore2x: 75, shower: 150, giant: 180, rush: 60, freighter: 140, blackhole: 70, golden: 9999, derelict: 90, meteor: 25, supply: 45, boss: 110 }[e.type];
  e.endsAt = l.t + dur;
  if (e.type === 'shower') {
    const types = e.big ? ['gold', 'gold', 'gold', 'gold', 'plasma', 'plasma', 'plasma', 'void', 'void', 'void']
      : ['gold', 'gold', 'gold', 'plasma', 'plasma', 'plasma', 'void'];
    for (const t of types) e.ast.push(spawnAsteroid(l, t, { x: e.x, y: e.y, spread: e.r - 60, event: e.id }).id);
  }
  if (e.type === 'giant') {
    e.ast.push(spawnAsteroid(l, 'void', { x: e.x, y: e.y, spread: 1, amount: 60, r: 78, mineMul: 0.4, event: e.id }).id);
  }
  if (e.type === 'blackhole') {
    for (let i = 0; i < 10; i++) {
      const a = (i / 10) * Math.PI * 2, d = rand(230, 330);
      e.ast.push(spawnAsteroid(l, 'plasma', { x: e.x + Math.cos(a) * d, y: e.y + Math.sin(a) * d, spread: 10, event: e.id }).id);
    }
  }
  if (e.type === 'derelict') {
    l.freighter = { kind: 'derelict', x: e.x, y: e.y, vx: 0, vy: 0, ang: rand(0, Math.PI * 2), hull: 260, max: 260, ev: e.id };
    e.breakAt = l.t + 25; // it falls apart by itself if nobody cracks it
  }
  if (e.type === 'boss') {
    const old = l.freighter && l.events.find(ev => ev.id === l.freighter.ev);
    if (old) endEvent(l, old);
    const d = Math.hypot(e.ex - e.x, e.ey - e.y), hull = BOSS_SHIP.hull + BOSS_SHIP.perShip * l.players.size;
    l.freighter = { kind: 'boss', x: e.x, y: e.y, vx: (e.ex - e.x) / d * BOSS_SHIP.speed, vy: (e.ey - e.y) / d * BOSS_SHIP.speed,
      ang: Math.atan2(e.ey - e.y, e.ex - e.x), r: BOSS_SHIP.r, hull, max: hull, ev: e.id, dmg: new Map() };
  }
  if (e.type === 'freighter') {
    const d = Math.hypot(e.ex - e.x, e.ey - e.y);
    l.freighter = { x: e.x, y: e.y, vx: (e.ex - e.x) / d * 40, vy: (e.ey - e.y) / d * 40, hull: 700, max: 700, ev: e.id };
  }
}
function endEvent(l, e) {
  e.state = 'done';
  for (const id of e.ast) {
    if (l.world.asteroids.has(id)) {
      l.world.asteroids.delete(id);
      l.astChanged.add(id);
      for (const p of l.players.values()) if (p.mineTarget === id) p.mineTarget = 0;
    }
  }
  if (l.freighter && l.freighter.ev === e.id) l.freighter = null;
}
function activeEvent(l, type) { return l.events.find(e => e.type === type && e.state === 'active'); }
function meteorImpact(l, x, y) {
  for (const p of l.players.values()) if (p.alive && Math.hypot(p.x - x, p.y - y) < METEOR.radius) damage(l, p, METEOR.dmg, null);
  for (const a of l.world.asteroids.values()) {
    if (a.dead || Math.hypot(a.x - x, a.y - y) > astRadius(a) + 45) continue;
    if (a.type === 'volatile') { hitRock(l, a, 999, null); continue; }
    // the meteor smashes the asteroid open: its ore spills out as loose loot
    const units = Math.min(a.amount, 30);
    dropLoot(l, a.x, a.y, units, units * a.value, a.ti, null, 'npc', 3, { speed: [60, 160] });
    depleteAsteroid(l, a);
  }
  if (Math.random() < 0.35) dropLoot(l, x, y, 5, 5 * pick([10, 18]), pick([3, 4]), null, 'npc', 1);
  l.fx.push(['mi', Math.round(x), Math.round(y)]);
}
function directorPhase(l) {
  const el = l.t * 900 / l.dur;
  const i = DIRECTOR.findIndex(ph => el < ph.until);
  return i < 0 ? DIRECTOR.length - 1 : i;
}
function pickWeighted(entries) {
  let total = 0;
  for (const [, w] of entries) total += w;
  let r = Math.random() * total;
  for (const [t, w] of entries) { if ((r -= w) <= 0) return t; }
  return entries[entries.length - 1][0];
}
// ---------- Room vote: twice a match the TV offers three events and the room shouts one out ----------
function voteTick(l) {
  if (!l.party) { l.vote = null; return; }
  if (l.voteWorld !== l.world) { l.voteWorld = l.world; l.voteN = 0; l.vote = null; } // new match
  const v = l.vote;
  if (v) {
    if (l.t < v.until) return;
    const room = v.pick >= 0, type = v.types[room ? v.pick : Math.floor(Math.random() * v.types.length)];
    l.vote = null;
    l.fx.push(['rv', EVENT_TYPES.indexOf(type), room ? 1 : 0]);
    if (room) l.fx.push(['m', 'roomPick']);
    addEvent(l, type);
    return;
  }
  const at = ROOM_VOTE.at[l.voteN] * l.dur;
  if (!(l.t >= at)) return;
  l.voteN++;
  if (l.t > at + 5 || l.dur - l.t < l.fin + 30) return;
  const pool = (l.mode === 'gun' ? ROOM_VOTE.gun : ROOM_VOTE.types).filter(t => !(t === 'meteor' && l.twist === 'storm') && !l.events.some(e => e.type === t && e.state !== 'done'));
  const types = [];
  while (types.length < 3 && pool.length) types.push(pool.splice(Math.floor(Math.random() * pool.length), 1)[0]);
  if (types.length < 2) return;
  l.vote = { types, until: l.t + ROOM_VOTE.open, pick: -1 };
  l.nextEventAt = Math.max(l.nextEventAt, l.t + ROOM_VOTE.open + 40 * l.dur / 900); // the director holds back
}
// for g.vt: [seconds left, event, event, event], 0 = no vote open
function voteState(l) { return l.vote ? [Math.max(0, Math.ceil(l.vote.until - l.t)), ...l.vote.types.map(t => EVENT_TYPES.indexOf(t))] : 0; }
function voteCast(l, i) { if (l.vote && Number.isInteger(i) && i >= 0 && i < l.vote.types.length) l.vote.pick = i; } // the last press counts
function updateEvents(l) {
  const left = l.dur - l.t;
  voteTick(l);
  // fixed appointments: two supply drops and one mothership per match, whatever its length
  for (const s of l.schedule) if (!s.done && l.t >= s.at) { s.done = true; addEvent(l, s.type); }
  if (l.twist === 'storm' && left > 20 && !l.events.some(e => e.type === 'meteor')) { const was = l.lastEvent; addEvent(l, 'meteor').storm = true; l.lastEvent = was; }
  // Gun Game is about kills: no golden phase, no final delivery, and only the events that are a hazard
  const gun = l.mode === 'gun';
  if (!gun && !l.goldenStarted && left <= l.fin) {
    l.goldenStarted = true;
    addEvent(l, 'golden');
    // a huge rare shower lands in the core
    addEvent(l, 'shower', { x: 0, y: 0, r: 330, big: true });
  } else if (!gun && !l.finalGiant && left <= l.fin / 2) {
    l.finalGiant = true;
    addEvent(l, 'giant', { x: 0, y: 0 });
  } else if (l.t >= l.nextEventAt && left > l.fin + l.dur / 30) {
    // Match Director: pick from this phase's weighted pool; never repeat, never two location events at once
    l.phase = directorPhase(l);
    const ph = DIRECTOR[l.phase], sc = l.dur / 900, often = l.twist === 'rich' ? 0.7 : 1;
    const busy = l.events.some(e => LOCATION_EVENTS.has(e.type) && e.state !== 'done' && !e.storm && e.type !== 'supply');
    const options = Object.entries(ph.pool).filter(([t]) => t !== l.lastEvent && !(busy && LOCATION_EVENTS.has(t)) && !(l.twist === 'storm' && t === 'meteor') && !(t === 'rush' && activeEvent(l, 'rush')) && !(gun && t !== 'meteor' && t !== 'blackhole'));
    if (options.length) { addEvent(l, pickWeighted(options)); l.nextEventAt = l.t + rand(ph.gap[0], ph.gap[1]) * sc * often; }
    else l.nextEventAt = l.t + 15 * sc;
  }
  // Final Delivery: in the last 30s the richest unbanked cargo is revealed
  if (!gun && left <= FINAL_DELIVERY_S && l.tick % 10 === 0) {
    if (!l.fdStarted) { l.fdStarted = true; l.fx.push(['m', 'fdStart']); }
    let best = null;
    for (const p of l.players.values()) if (p.alive && p.cargo.value >= 60 && (!best || p.cargo.value > best.cargo.value)) best = p;
    if (best && best.id !== l.fdId) l.fx.push(['m', 'fdCarry', { name: best.name, cash: Math.round(best.cargo.value) }]);
    l.fdId = best ? best.id : 0; l.fdVal = best ? Math.round(best.cargo.value) : 0;
  }
  for (const e of l.events) {
    if (e.state === 'warn' && l.t >= e.startsAt) activateEvent(l, e);
    if (e.state !== 'active') continue;
    if (e.type === 'freighter' && l.freighter) {
      const f = l.freighter;
      f.x += f.vx * DT; f.y += f.vy * DT;
      e.x = f.x; e.y = f.y;
      if (Math.hypot(f.x - e.ex, f.y - e.ey) < 60) { l.fx.push(['m', 'freighterEscaped']); endEvent(l, e); }
    }
    if ((e.type === 'shower' || e.type === 'giant') && !e.ast.some(id => l.world.asteroids.has(id))) endEvent(l, e);
    if (e.type === 'supply') updateSupply(l, e);
    if (e.type === 'boss' && l.freighter && l.freighter.ev === e.id) {
      const f = l.freighter;
      f.x += f.vx * DT; f.y += f.vy * DT; e.x = f.x; e.y = f.y;
      if (typeof bossTick === 'function') bossTick(l, f, e); // its attacks (combat.js)
      if (Math.hypot(f.x - e.ex, f.y - e.ey) < 60 || l.t >= e.endsAt) { l.fx.push(['m', 'bossEscaped']); endEvent(l, e); }
    }
    if (e.state !== 'active') continue;
    if (e.type === 'derelict' && l.freighter && l.freighter.ev === e.id && l.t >= e.breakAt) breakDerelict(l, null);
    if (e.type === 'meteor') {
      e.nextM -= DT;
      if (e.nextM <= 0 && l.t < e.endsAt - METEOR.warn) {
        e.nextM = METEOR.every;
        const a = Math.random() * Math.PI * 2, d = Math.sqrt(Math.random()) * e.r;
        e.meteors.push({ x: e.x + Math.cos(a) * d, y: e.y + Math.sin(a) * d, t: METEOR.warn });
      }
      for (const m of e.meteors) { m.t -= DT; if (m.t <= 0) meteorImpact(l, m.x, m.y); }
      e.meteors = e.meteors.filter(m => m.t > 0);
    }
    if (e.state === 'active' && l.t >= e.endsAt) endEvent(l, e);
  }
  l.events = l.events.filter(e => e.state !== 'done');
}
// ---------- Bots ----------
const BOT_SKILL = [
  { err: 0.44, react: 0.7, chase: 450, lead: false },
  { err: 0.21, react: 0.4, chase: 750, lead: false },
  { err: 0.09, react: 0.2, chase: 1100, lead: true },
];
function botWishlist(diff) {
  const core = ['cargo', 'mining', 'engines', 'shields', 'cargo', 'dmg', 'mining', 'hull', 'sys', 'shields', 'cargo', 'engines', 'dmg', 'mining', 'hull', 'sys'];
  const list = core.slice();
  if (diff === 2) { list.splice(3, 0, 'w:' + pick(['missiles', 'drones', 'chain', 'gravity', 'ricochet', 'harpoon'])); list.splice(10, 0, 'w:' + pick(['laser', 'scatter', 'sniper', 'mines'])); }
  if (diff === 1) list.splice(5, 0, 'w:' + pick(['scatter', 'drones', 'chain', 'ricochet', 'harpoon']));
  return list;
}
function bestAsteroid(l, p, near) {
  const bh = activeEvent(l, 'blackhole');
  let best = null, bestScore = -1;
  for (const a of l.world.asteroids.values()) {
    if (a.dead || a.amount < 2 || a.type === 'volatile') continue;
    if (p.diff === 0 && a.ti > 1) continue;
    if (bh && Math.hypot(a.x - bh.x, a.y - bh.y) < 200) continue;
    let enemyBase = false;
    for (const b of l.bases.values()) if (b.team !== p.team && Math.hypot(b.x - a.x, b.y - a.y) < b.r * 2.5) enemyBase = true;
    if (enemyBase) continue;
    const ox = near ? near.x : p.x, oy = near ? near.y : p.y;
    const d = Math.hypot(a.x - ox, a.y - oy);
    let s = a.value / (d + 400);
    const z = activeEvent(l, 'ore2x');
    if (z && Math.hypot(a.x - z.x, a.y - z.y) < z.r) s *= 2;
    if (s > bestScore) { bestScore = s; best = a; }
  }
  return best;
}
// The range each bot likes to fight at, per weapon
const BOT_RANGE = { laser: 200, scatter: 200, pulse: 360, missiles: 450, ion: 480, sniper: 700, drones: 170, chain: 280, gravity: 380, mines: 30, ricochet: 330, harpoon: 380 };
// With only one person in the match (practice), do not let every bot jump them at once
function dogpile(l, p, q) {
  if (q.bot) return false;
  let others = 0, humans = 0;
  for (const o of l.players.values()) {
    if (!o.bot) humans++;
    else if (o !== p && o.alive && o.ai.goal === 'fight' && o.ai.tgt === q.id) others++;
  }
  return humans === 1 && others >= (p.diff === 2 ? 2 : 1);
}
// Now and then a nearby bot robs a base whose owner is far from home
function botRaid(l, p) {
  if (l.t < 90 || l.t < (p.ai.raidAt || 0) && p.ai.goal !== 'raid') return null;
  for (const b of l.bases.values()) {
    if (b.team === p.team || dist(p, b) > 900 || l.t - (b.robbedAt === undefined ? -999 : b.robbedAt) < HEIST.again) continue;
    if ([...l.players.values()].some(q => q.team === b.team && q.alive && dist(q, b) < 1100)) continue;
    if (p.ai.goal !== 'raid') { p.ai.raidAt = l.t + 60; if (Math.random() > 0.35) return null; }
    return b;
  }
  return null;
}
function chooseGoal(l, p) {
  const ai = p.ai, sk = BOT_SKILL[p.diff];
  const hullF = p.hull / p.maxHull, cargoF = p.cargo.units / p.cap;
  let nearest = null, nd = Infinity;
  for (const q of l.players.values()) {
    if (!enemyOf(p.team, q)) continue;
    const d = dist(p, q);
    if (d < nd) { nd = d; nearest = q; }
  }
  if (l.mode === 'gun') { // Gun Game: nothing to do but hunt
    ai.flee = false;
    if (nearest) { ai.goal = 'fight'; ai.tgt = nearest.id; } else ai.goal = 'home';
    return;
  }
  // badly hurt with someone close: run home
  const hpF = (p.hull + p.shield) / (p.maxHull + p.maxShield);
  if (nd < 500 && (hullF < 0.3 || (p.diff >= 1 && hpF < 0.3))) { ai.goal = 'home'; ai.flee = true; return; }
  ai.flee = false;
  const attacker = l.players.get(p.lastHitBy);
  if (attacker && attacker.alive && l.t - p.lastHitAt < 3 && dist(p, attacker) < sk.chase) { ai.goal = 'fight'; ai.tgt = attacker.id; return; }
  if (p.diff >= 1) {
    const harp = p.weapon === 'harpoon'; // pirates go looking for full holds
    const team = l.mode === 'team'; // teams start far apart, so they go looking for each other
    const huntR = team ? 1400 : harp ? 700 : p.diff === 2 ? 650 : 350, huntF = team ? 0.15 : harp ? 0.4 : p.diff === 2 ? 0.55 : 0.6;
    for (const q of l.players.values()) {
      if (!enemyOf(p.team, q) || q.prot > 0 || dogpile(l, p, q)) continue;
      if (dist(p, q) < huntR && q.cargo.units / q.cap > huntF) { ai.goal = 'fight'; ai.tgt = q.id; return; }
    }
    const big = l.freighter && l.freighter.kind === 'boss';
    if (l.freighter && dist(p, l.freighter) < (big ? 2600 : 1300) && (!big || hullF > 0.3)) { ai.goal = 'fight'; ai.tgt = -1; return; }
  }
  ai.hunt = false;
  if (p.diff >= 1 && l.t > l.dur - l.fin && (l.dur > 360 ? p.id % 5 < 2 : p.id % 3 === 0) && cargoF < 0.55 && hullF > 0.4) { // finale: go after whoever is worth it
    let prey = null, worth = 0;
    for (const q of l.players.values()) {
      if (!enemyOf(p.team, q) || q.prot > 0 || dogpile(l, p, q)) continue;
      const w = (q.cargo.units / q.cap * 2 + (q.score >= p.score ? 1 : 0.4)) / (500 + dist(p, q));
      if (w > worth) { worth = w; prey = q; }
    }
    if (prey) { ai.goal = 'fight'; ai.tgt = prey.id; ai.hunt = true; return; }
  }
  const raid = p.diff >= 1 && hullF > 0.6 && botRaid(l, p);
  if (raid) { ai.goal = 'raid'; ai.tgt = raid.key; return; }
  if (p.cap - p.cargo.units > 5) {
    let bl = null, bd = 600;
    for (const c of l.loot) {
      if (c.claimTeam && c.claimTeam !== p.team && l.t < c.claimUntil) continue;
      const d = dist(p, c);
      if (d < bd) { bd = d; bl = c; }
    }
    if (bl) { ai.goal = 'loot'; ai.tgt = bl.id; return; }
  }
  const supply = p.diff >= 1 && l.events.find(e => e.type === 'supply' && e.state !== 'done');
  if (supply && dist(p, supply) < (p.diff === 2 ? 1800 : 1000) && hullF > 0.5) { ai.goal = 'supply'; ai.tgt = supply.id; return; }
  let item = null, itemD = 600;
  for (const k of l.pickups) {
    const useful = k.kind === 'bubble' ? !p.bub : p.decoys < DECOY.max;
    if (useful && dist(p, k) < itemD) { itemD = dist(p, k); item = k; }
  }
  if (item) { ai.goal = 'item'; ai.tgt = item.id; return; }
  const bonus = activeEvent(l, 'rush') || activeEvent(l, 'golden');
  if (cargoF >= 0.85 || (bonus && cargoF > 0.4)) { ai.goal = 'home'; return; }
  let near = null;
  if (p.diff >= 1) {
    const ev = l.events.find(e => e.state !== 'done' && ['ore2x', 'shower', 'giant'].includes(e.type));
    if (ev && dist(p, ev) < 1500) near = ev;
  }
  const a = bestAsteroid(l, p, near);
  if (a) { ai.goal = 'mine'; ai.tgt = a.id; } else { ai.goal = 'home'; }
}
function steer(p, tx, ty, stop, inp) {
  const dx = tx - p.x, dy = ty - p.y, d = Math.hypot(dx, dy);
  if (d > stop) {
    const k = Math.min(1, (d - stop) / 160 + 0.25);
    inp.mx = dx / d * k; inp.my = dy / d * k;
  } else {
    const sp = Math.hypot(p.vx, p.vy);
    if (sp > 20) { inp.mx = -p.vx / sp * Math.min(1, sp / 150); inp.my = -p.vy / sp * Math.min(1, sp / 150); }
  }
  return d;
}
// Sniper bots hold until their chosen charge and a clear line, then let go (which fires).
function botSniper(l, p, tg, d, inp) {
  const ai = p.ai, sk = BOT_SKILL[p.diff], clear = lineClear(l, p.x, p.y, tg.x, tg.y);
  // they aim at where you were a moment ago, flying on straight: a late swerve or boost beats them
  if (ai.seenOf !== tg) { ai.seenOf = tg; ai.seen = []; }
  const seen = ai.seen;
  seen.push([tg.x, tg.y, tg.vx || 0, tg.vy || 0]); if (seen.length > [8, 7, 5][p.diff]) seen.shift();
  if (p.charge <= 0) {
    ai.want = [rand(0.4, 0.8), rand(0.6, 1), 1][p.diff]; ai.holdT = 0; ai.steadyT = rand(0.05, 0.45); ai.err = rand(-sk.err, sk.err) * 0.85;
    // good bots let go early when a part charge is already enough to finish the target off
    const w = WEAPONS.sniper, need = ((tg.hull + tg.shield) / p.dmgMul - w.minDmg) / (w.maxDmg - w.minDmg);
    if (p.diff >= 1 && need < 0.9 && !tg.bub) ai.want = Math.max(w.minCharge + 0.1, Math.pow(Math.max(0, need), 2 / 3) + 0.05);
    if (p.fireCd > 0 || d > WEAPONS.sniper.range * 0.95 || !clear) { inp.ax *= 0.5; inp.ay *= 0.5; return; }
  }
  // the line settles onto the target while the charge builds
  const s = seen[0], t = seen.length * DT, a = Math.atan2(s[1] + s[3] * t - p.y, s[0] + s[2] * t - p.x) + ai.err * (2 - p.charge);
  ai.aimX = inp.ax = Math.cos(a); ai.aimY = inp.ay = Math.sin(a);
  if (p.charge >= ai.want - 0.001) {
    ai.holdT += DT;
    if ((clear && ai.holdT > ai.steadyT) || ai.holdT > 2) { inp.ax = 0; inp.ay = 0; }
  }
}
// Step out of the way of an enemy's charging sniper laser (easy bots do not notice it)
function dodgeSniper(l, p, inp) {
  if (p.diff < 1) return;
  const ai = p.ai, noticed = ai.aimedT || 0; ai.aimedT = 0;
  for (const q of l.players.values()) {
    if (!q.alive || q.team === p.team || q.weapon !== 'sniper' || q.charge < (p.diff === 2 ? 0.45 : 0.65)) continue;
    const a = q.holdAim, dx = Math.cos(a), dy = Math.sin(a), rx = p.x - q.x, ry = p.y - q.y;
    const fwd = rx * dx + ry * dy, side = ry * dx - rx * dy;
    if (fwd < 0 || fwd > WEAPONS.sniper.range || Math.abs(side) > 75) continue;
    ai.aimedT = noticed + DT;
    if (ai.aimedT < (p.diff === 2 ? 0.25 : 0.45)) return; // needs a moment to react, like a person
    const s = side >= 0 ? 1 : -1;
    inp.mx = -dy * s; inp.my = dx * s;
    if (q.charge > 0.75) inp.b = 1;
    return;
  }
}
// Mine layers drop them when someone is on their tail, and leave them on loot and around their base
function botMines(l, p, inp) {
  const other = p.slots[1] === null ? null : p.slots[1 - p.active];
  if (p.weapon !== 'mines' && other !== 'mines') return;
  let foe = null, fd = 900;
  for (const q of l.players.values()) if (enemyOf(p.team, q) && dist(p, q) < fd) { fd = dist(p, q); foe = q; }
  if (!foe) return;
  // chased = someone close who is behind the way we are flying
  const chased = fd < 500 && Math.hypot(p.vx, p.vy) > 80 && (foe.x - p.x) * p.vx + (foe.y - p.y) * p.vy < 0;
  if (p.weapon !== 'mines') { if (chased && l.t - p.lastHitAt < 1.5) swapWeapon(p); return; }
  const base = l.bases.get(p.team);
  const guard = (base && dist(p, base) < base.r + 120) || l.loot.some(c => Math.abs(c.x - p.x) < 130 && Math.abs(c.y - p.y) < 130);
  if ((chased || guard || fd < 260) && Math.hypot(inp.ax, inp.ay) < 0.7) { inp.ax = 1; inp.ay = 0; }
}
// Steer clear of enemy mines (easy bots blunder into them)
function avoidMines(l, p, inp) {
  if (p.diff < 1) return;
  const near = p.diff === 2 ? 150 : 115;
  for (const b of l.proj) {
    if (b.kind !== 'n' || b.team === p.team || Math.abs(b.x - p.x) > near || Math.abs(b.y - p.y) > near) continue;
    const dx = p.x - b.x, dy = p.y - b.y, d = Math.hypot(dx, dy) || 1;
    if (d > near) continue;
    inp.mx = dx / d; inp.my = dy / d;
    if (b.fuse > 0 && p.diff === 2) inp.b = 1;
    return;
  }
}
function botThink(l, p) {
  const ai = p.ai, sk = BOT_SKILL[p.diff];
  const inp = { mx: 0, my: 0, ax: 0, ay: 0, b: 0 };
  ai.think -= DT;
  if (ai.think <= 0) { ai.think = 0.5; chooseGoal(l, p); }
  if (ai.goal !== 'mine' && p.mineTarget) p.mineTarget = 0;

  if (ai.goal === 'mine') {
    const a = l.world.asteroids.get(ai.tgt);
    if (!a || a.dead) { ai.think = 0; }
    else {
      const rr = astRadius(a), d = dist(p, a);
      if (d < p.mineRange + rr - 10) { p.mineTarget = a.id; steer(p, p.x, p.y, 999, inp); }
      else steer(p, a.x, a.y, p.mineRange * 0.6 + rr, inp);
      if (p.cargo.units >= p.cap - 0.5) ai.think = 0;
    }
  } else if (ai.goal === 'home') {
    const b = l.bases.get(p.team);
    if (b) steer(p, b.x, b.y, 10, inp);
    if (ai.flee) inp.b = 1;
  } else if (ai.goal === 'loot') {
    const c = l.loot.find(o => o.id === ai.tgt);
    if (!c) ai.think = 0; else steer(p, c.x, c.y, 0, inp);
  } else if (ai.goal === 'raid') {
    const b = l.bases.get(ai.tgt);
    if (!b) ai.think = 0; else steer(p, b.x, b.y, b.r * 0.4, inp);
  } else if (ai.goal === 'item') {
    const k = l.pickups.find(o => o.id === ai.tgt);
    if (!k || k.taken) ai.think = 0; else steer(p, k.x, k.y, 0, inp);
  } else if (ai.goal === 'supply') {
    const e = l.events.find(o => o.id === ai.tgt && o.state !== 'done');
    if (!e) ai.think = 0;
    else {
      steer(p, e.x, e.y, e.r * 0.4, inp);
      // shoot whoever contests the pod
      let foe = null, fd = 500;
      for (const q of l.players.values()) if (enemyOf(p.team, q) && q.prot <= 0 && dist(p, q) < fd) { fd = dist(p, q); foe = q; }
      if (foe) { const a = Math.atan2(foe.y - p.y, foe.x - p.x) + rand(-sk.err, sk.err); inp.ax = Math.cos(a); inp.ay = Math.sin(a); if (p.weapon === 'sniper') botSniper(l, p, foe, fd, inp); }
    }
  } else if (ai.goal === 'fight') {
    const tg = ai.tgt === -1 ? l.freighter : l.players.get(ai.tgt);
    if (!tg || (ai.tgt !== -1 && !tg.alive)) { ai.think = 0; }
    else {
      const d = dist(p, tg);
      if (d > sk.chase * 1.3 && ai.tgt !== -1 && l.mode !== 'gun' && !ai.hunt) ai.think = 0;
      // carrying two weapons: use the one that suits the distance (not mid sniper charge)
      ai.swapCd = (ai.swapCd || 0) - DT;
      if (p.diff >= 1 && p.slots[1] && ai.swapCd <= 0 && !(p.weapon === 'sniper' && p.charge > 0)) {
        const other = p.slots[1 - p.active];
        if (Math.abs(BOT_RANGE[other] - d) + 80 < Math.abs(BOT_RANGE[p.weapon] - d)) { swapWeapon(p); ai.swapCd = 2.5; }
      }
      let want = BOT_RANGE[p.weapon];
      if (p.weapon === 'mines') { // rush in past them, then run so they chase you across the mines
        ai.minePhase = ((ai.minePhase || 0) + DT) % 4;
        want = ai.minePhase < 1.5 ? 30 : 420;
      }
      if (ai.tgt === -1) want += 90; // the freighter and the mothership are wide
      const dx = (tg.x - p.x) / (d || 1), dy = (tg.y - p.y) / (d || 1);
      ai.strafeT -= DT;
      if (ai.strafeT <= 0) { ai.strafeT = rand(1.5, 3); ai.strafe = Math.random() < 0.5 ? -1 : 1; }
      let fwd = d > want + 60 ? 1 : d < want - 60 ? -0.7 : 0;
      inp.mx = dx * fwd - dy * ai.strafe * 0.6; inp.my = dy * fwd + dx * ai.strafe * 0.6;
      if (p.diff >= 1 && d > 500 && p.en > 0.35) inp.b = 1;
      for (const b of l.bases.values()) {
        if (l.mode !== 'gun' && b.team !== p.team && Math.hypot(b.x - p.x, b.y - p.y) < b.r * 1.7) { ai.goal = 'home'; ai.think = 2; }
      }
      ai.react -= DT;
      if (ai.react <= 0) {
        ai.react = sk.react;
        let tx = tg.x, ty = tg.y;
        if (sk.lead) {
          const bs = (WEAPONS[p.weapon].speed || 2000) * p.pspdMul, tt = d / bs;
          tx += (tg.vx || 0) * tt; ty += (tg.vy || 0) * tt;
        }
        const ang = Math.atan2(ty - p.y, tx - p.x) + rand(-sk.err, sk.err);
        ai.aimX = Math.cos(ang); ai.aimY = Math.sin(ang);
      }
      const range = WEAPONS[p.weapon].range;
      inp.ax = ai.aimX; inp.ay = ai.aimY;
      if (p.weapon === 'sniper') botSniper(l, p, tg, d, inp);
      else if (p.weapon === 'mines') { if (d > 480) { inp.ax *= 0.5; inp.ay *= 0.5; } } // lay them while weaving close
      else if (d > range * 1.05) { inp.ax *= 0.5; inp.ay *= 0.5; }
    }
  }
  ai.decoyCd = (ai.decoyCd || 0) - DT;
  if (p.decoys > 0 && ai.decoyCd <= 0 && (ai.flee || (l.t - p.lastHitAt < 1 && p.hull / p.maxHull < 0.5))) {
    p.decoys--; ai.decoyCd = 5; spawnDecoy(l, p);
  }
  for (const e of l.events) {
    if (e.type !== 'meteor' || !e.meteors) continue;
    for (const m of e.meteors) {
      const dx = p.x - m.x, dy = p.y - m.y, d = Math.hypot(dx, dy);
      if (m.t < 1 && d < METEOR.radius + 30 && d > 1) { inp.mx = dx / d; inp.my = dy / d; break; }
    }
  }
  const bh = activeEvent(l, 'blackhole');
  if (bh) {
    const d = Math.hypot(p.x - bh.x, p.y - bh.y);
    if (d < 330) { inp.mx = (p.x - bh.x) / d; inp.my = (p.y - bh.y) / d; if (d < 200) inp.b = 1; }
  }
  dodgeSniper(l, p, inp);
  avoidMines(l, p, inp);
  botMines(l, p, inp);
  // items: warp home with a fat hold when far away and left alone
  if (p.wh && !(p.wt > 0) && p.cargo.units > p.cap * 0.7 && l.t - p.lastHitAt > 2) { const b = l.bases.get(p.team); if (b && dist(p, b) > 1100) startWarp(l, p); }
  if (p.wt > 0) { inp.mx = 0; inp.my = 0; inp.b = 0; }
  // unstick
  const thrust = Math.hypot(inp.mx, inp.my), sp = Math.hypot(p.vx, p.vy);
  if (ai.jitterT > 0) { ai.jitterT -= DT; inp.mx = ai.jx; inp.my = ai.jy; }
  else if (thrust > 0.5 && sp < 30) {
    ai.stuckT += DT;
    if (ai.stuckT > 1) { ai.stuckT = 0; ai.jitterT = 0.8; const a = Math.random() * Math.PI * 2; ai.jx = Math.cos(a); ai.jy = Math.sin(a); }
  } else ai.stuckT = 0;
  if (p.dock) {
    ai.shopT -= DT;
    if (ai.shopT <= 0) { ai.shopT = 0.6; botShop(l, p); }
  }
  if (p.diff === 0) { inp.mx *= 0.75; inp.my *= 0.75; } // easy bots dawdle, so a new player can keep up
  inp.mx = r2(Math.max(-1, Math.min(1, inp.mx))); inp.my = r2(Math.max(-1, Math.min(1, inp.my)));
  inp.ax = r2(inp.ax); inp.ay = r2(inp.ay);
  return inp;
}
function botShop(l, p) {
  if (p.diff >= 1 && !p.ins && p.cash >= INSURANCE.price + 900) buyInsurance(p);
  if (p.diff === 2 && !p.wh && p.cash >= WARP.price + 1500) buyWarp(p);
  // medium and hard bots top up a bubble shield when they can spare the cash
  if (p.diff >= 1 && !p.bub && l.t >= (p.ai.bubbleAt || 0) && p.cash >= BUBBLE.price + (p.diff === 2 ? 500 : 900) && buyBubble(p)) p.ai.bubbleAt = l.t + 90;
  if (!p.ai.wish) p.ai.wish = botWishlist(p.diff);
  const next = p.ai.wish[0];
  if (!next) return;
  const ok = next.startsWith('w:') ? buyWeapon(p, next.slice(2)) : buyUpgrade(p, next);
  if (ok || (next.startsWith('w:') ? p.owned.has(next.slice(2)) : p.upg[next] >= 5)) p.ai.wish.shift();
}
// ---------- Shop ----------
function buyUpgrade(p, k) {
  if (!UPGRADES.includes(k) || !p.dock || !p.alive) return false;
  const lvl = p.upg[k];
  if (lvl >= 5 || p.cash < UPGRADE_COST[lvl]) return false;
  p.cash -= UPGRADE_COST[lvl];
  p.upg[k]++;
  applyStats(p, false);
  return true;
}
// Weapons you buy are yours to keep. Two are equipped; a new or re-equipped weapon fills the
// empty second slot, otherwise it replaces the one in your hands (which stays owned).
function equipWeapon(p, w) {
  if (!p.owned.has(w) || !p.alive) return false;
  const other = 1 - p.active;
  if (p.slots[p.active] === w) return true;
  if (p.slots[other] === w) { p.active = other; }
  else { const slot = p.slots[1] === null ? 1 : p.active; p.slots[slot] = w; p.active = slot; }
  p.weapon = p.slots[p.active]; p.fireCd = Math.max(p.fireCd, 0.2); p.charge = 0;
  return true;
}
function buyWeapon(p, w) {
  if (!WEAPON_IDS.includes(w) || !p.dock || !p.alive || p.owned.has(w)) return false;
  if (p.cash < WEAPONS[w].price) return false;
  p.cash -= WEAPONS[w].price;
  p.owned.add(w);
  return equipWeapon(p, w);
}
function buyBubble(p) {
  if (!p.dock || !p.alive || p.bub || p.cash < BUBBLE.price) return false;
  p.cash -= BUBBLE.price; p.bub = 1;
  return true;
}
function buyInsurance(p) {
  if (!p.dock || !p.alive || p.ins || p.cash < INSURANCE.price) return false;
  p.cash -= INSURANCE.price; p.ins = 1;
  return true;
}
function buyWarp(p) {
  if (!p.dock || !p.alive || p.wh || p.cash < WARP.price) return false;
  p.cash -= WARP.price; p.wh = 1;
  return true;
}
function swapWeapon(p) {
  if (!p.alive || !p.slots[1]) return;
  p.active = 1 - p.active; p.weapon = p.slots[p.active];
  p.charge = 0; p.fireCd = Math.max(p.fireCd, 0.2);
}
// ---------- Match numbers for the TV (party lobbies only) ----------
// main/world call statsStart, statsTick and statsEnd; damage() calls statsHit. Each ship's numbers live on p.st.
const STAT_AWARDS = [ // [key, number, least worth a prize], most fun first
  ['hunter', p => p.kills, 2], ['robber', p => p.st.heists, 1], ['longshot', p => p.st.snipe, 400], ['bigtrip', p => p.st.trip, 50],
  ['pirate', p => p.stolen, 50], ['topMiner', p => p.mined, 30], ['punchbag', p => p.st.taken, 200], ['unlucky', p => p.deaths, 2], ['boss', p => p.st.lead, 10],
];
const statsOf = p => p.st || (p.st = { dealt: 0, taken: 0, trip: 0, streak: 0, heists: 0, snipe: 0, lead: 0 });
function statsStart(l) {
  for (const p of l.players.values()) { p.st = null; statsOf(p); }
  l.stats = { fx: null, at: 0, leader: null, leads: 0 };
}
// did = what really came off shield and hull
function statsHit(att, v, did, w) {
  statsOf(v).taken += did;
  if (!att || att.id === v.id) return;
  const s = statsOf(att);
  s.dealt += did;
  if (w === 'sniper') s.snipe = Math.max(s.snipe, dist(att, v));
}
function statsTick(l) {
  const S = l.stats;
  if (!S) return;
  if (S.fx !== l.fx) { S.fx = l.fx; S.at = 0; } // the snapshot starts a new list; on catch-up ticks the old one goes on
  for (; S.at < l.fx.length; S.at++) {
    const f = l.fx[S.at], who = l.players.get(f[0] === 'd' ? f[4] : f[1]);
    if (!who) continue;
    if (f[0] === 'd' && !f[5]) statsOf(who).trip = Math.max(statsOf(who).trip, f[3]);
    else if (f[0] === 'ht') statsOf(who).heists++;
    else if (f[0] === 'kb') statsOf(who).streak = Math.max(statsOf(who).streak, f[6]);
  }
  // who leads (a tie keeps the old leader); teams: which team
  let first = null;
  for (const p of l.players.values()) if (p.score > 0 && (!first || p.score > first.score || (p.score === first.score && p.id === S.first))) first = p;
  if (!first) return;
  S.first = first.id;
  statsOf(first).lead += DT;
  let leader = first.id;
  if (l.mode === 'team') {
    const ts = [0, 0];
    for (const p of l.players.values()) ts[p.teamIdx] += p.score;
    leader = ts[0] === ts[1] ? S.leader : ts[0] > ts[1] ? 0 : 1;
  }
  if (leader !== S.leader) { if (S.leader !== null) S.leads++; S.leader = leader; }
}
// results.tv: { mvp: [id, rating] or 0, awards: [[key, id, n], ...], stats: [[id, dealt, mined, stolen, trip, streak, heists, snipe, leadS], ...], leads }
function statsEnd(l) {
  const all = [...l.players.values()], n = Math.round;
  for (const p of all) statsOf(p);
  const top = Math.max(1, ...all.map(p => p.score));
  const rate = p => 100 * p.score / top + 8 * p.kills + 10 * p.st.heists + 5 * p.st.streak - 3 * p.deaths;
  const mvp = all.slice().sort((a, b) => rate(b) - rate(a) || b.score - a.score)[0];
  // every prize goes to whoever really was best at it (people before bots in a tie); then pick 5, sharing them out
  const won = [];
  for (const [key, num, least] of STAT_AWARDS) {
    const p = all.slice().sort((a, b) => num(b) - num(a) || !!a.bot - !!b.bot)[0];
    if (p && num(p) >= least) won.push([key, p, n(num(p))]);
  }
  won.sort((a, b) => !!a[1].bot - !!b[1].bot);
  const got = new Set(), fresh = [], more = [];
  for (const w of won) if (got.has(w[1])) more.push(w); else { got.add(w[1]); fresh.push(w); }
  return {
    mvp: mvp && rate(mvp) > 0 ? [mvp.id, n(rate(mvp))] : 0,
    awards: fresh.concat(more).slice(0, 5).map(([key, p, v]) => [key, p.id, v]),
    stats: all.map(p => [p.id, n(p.st.dealt), n(p.mined), n(p.stolen), n(p.st.trip), p.st.streak, p.st.heists, n(p.st.snipe), n(p.st.lead)]),
    leads: l.stats ? l.stats.leads : 0,
  };
}
// ---------- Main match tick ----------
function tickMatch(l, quiet) { // quiet: a catch-up tick, its news goes out with the next snapshot
  l.t += DT; l.tick++;
  updateEvents(l);
  updateRocks(l);
  const walls = l.world.walls;
  const rocks = [];
  for (const a of l.world.asteroids.values()) if (!a.dead && a.amount > 0) rocks.push({ x: a.x, y: a.y, r: astRadius(a) });
  l.rocks = rocks;
  const bh = activeEvent(l, 'blackhole');

  for (const p of l.players.values()) {
    if (!p.alive) { if (l.t >= p.respawnAt) respawn(l, p); continue; }
    if (p.bot) { const inp = botThink(l, p); if (p.bl) inp.b = 0; step(p, inp, DT, walls, rocks); p.lastInput = inp; }
    else {
      let n = 0;
      // one input per tick on average (bursts after a network hiccup are fine), so nobody can fly faster by sending more
      const now = performance.now(), dtIn = now - (p.budgetAt || now);
      p.budgetAt = now;
      p.budget = Math.min(8, (p.budget === undefined ? 3 : p.budget) + Math.max(1.05, dtIn * 0.021));
      while (p.queue.length && n < 3 && p.budget >= 1) {
        p.budget--;
        const inp = p.queue.shift();
        step(p, inp, DT, walls, rocks);
        p.lastSeq = inp.seq; p.lastInput = inp; p.lastInputAt = l.t; n++;
        // a quick tap on fire: press and release can arrive together, and the shot must still count
        if (p.queue.length && Math.hypot(inp.ax, inp.ay) >= 0.7 && Math.hypot(p.queue[0].ax, p.queue[0].ay) < 0.7) break;
      }
      if (l.t - p.lastInputAt > 0.5) p.lastInput = { mx: 0, my: 0, ax: 0, ay: 0, b: 0 };
    }
    // warp gates
    p.warpCd = Math.max(0, p.warpCd - DT);
    const g = l.world.gates;
    for (let i = 0; i < 2 && p.warpCd <= 0; i++) {
      if (Math.hypot(p.x - g[i].x, p.y - g[i].y) < 40) {
        const o = g[1 - i], sp = Math.hypot(p.vx, p.vy) || 1;
        const ox = sp > 20 ? p.vx / sp : -o.x / Math.hypot(o.x, o.y), oy = sp > 20 ? p.vy / sp : -o.y / Math.hypot(o.x, o.y);
        p.x = o.x + ox * 90; p.y = o.y + oy * 90; p.warpCd = 3;
        l.fx.push(['w', Math.round(g[i].x), Math.round(g[i].y)], ['w', Math.round(o.x), Math.round(o.y)]);
      }
    }
    // black hole pull and core
    if (bh) {
      const dx = bh.x - p.x, dy = bh.y - p.y, d = Math.hypot(dx, dy);
      if (d < bh.r && d > 1) {
        const a = 300 * (1 - d / bh.r) + 40;
        p.vx += dx / d * a * DT; p.vy += dy / d * a * DT;
      }
      if (d < 90) damage(l, p, 70 * DT, null, { hullOnly: true });
    }
  }
  updateDecoys(l);
  for (const p of l.players.values()) if (p.alive) fireWeapons(l, p);
  updateProjectiles(l);
  // two bubble shields lie around the map; a taken one comes back somewhere else
  if (l.t >= l.bubbleAt && l.pickups.filter(k => k.kind === 'bubble').length < 2) {
    l.pickups.push({ id: l.nextId++, ...eventSpot(l, 450, 1500), vx: 0, vy: 0, kind: 'bubble', expire: 1e9 });
    l.bubbleAt = l.t + (l.tick > 2 ? 40 : 0);
  }
  // pickups: decoys and bubble shields
  for (const k of l.pickups) {
    const f = Math.pow(0.3, DT);
    k.vx *= f; k.vy *= f; k.x += k.vx * DT; k.y += k.vy * DT;
    for (const p of l.players.values()) {
      const bubble = k.kind === 'bubble';
      if (k.taken || !p.alive || (bubble ? p.bub : p.decoys >= DECOY.max) || dist(p, k) > 45) continue;
      if (bubble) { p.bub = 1; l.bubbleAt = Math.max(l.bubbleAt, l.t + 30); } else p.decoys++;
      k.taken = true;
      if (p.ws) l.fx.push(['pk', p.id, bubble ? 1 : 0]);
    }
  }
  l.pickups = l.pickups.filter(k => !k.taken && l.t < k.expire);

  // mining
  const z = activeEvent(l, 'ore2x');
  for (const p of l.players.values()) {
    if (!p.alive || !p.mineTarget) continue;
    const a = l.world.asteroids.get(p.mineTarget);
    if (!a || a.dead || a.type === 'volatile' || dist(p, a) > p.mineRange + astRadius(a) + 10) { p.mineTarget = 0; continue; }
    const free = p.cap - p.cargo.units;
    if (free <= 0.01) continue;
    const mult = z && Math.hypot(a.x - z.x, a.y - z.y) < z.r ? 2 : 1;
    const take = Math.min(p.mineRate * ORE[a.type].mine * a.mineMul * DT, a.amount);
    const gained = Math.min(take * mult, free);
    a.amount -= gained / mult;
    p.cargo.units += gained; p.cargo.value += gained * a.value; p.cargo.ti = Math.max(p.cargo.ti, a.ti);
    p.mined += gained;
    l.astMined.add(a.id);
    if (a.amount <= 0.01) depleteAsteroid(l, a);
  }

  // catch-up: players (or the team) behind earn more per delivery
  if (l.tick % 20 === 1) {
    if (l.mode === 'team') {
      const ts = [0, 0];
      for (const p of l.players.values()) ts[p.teamIdx] += p.score;
      for (const p of l.players.values()) p.catchup = ts[p.teamIdx] < ts[1 - p.teamIdx] - 100 ? 1 + CATCHUP_MAX / 2 : 1;
    } else {
      const ranked = [...l.players.values()].sort((a, b) => b.score - a.score), n = ranked.length;
      ranked.forEach((p, i) => { p.catchup = n > 1 && ranked[0].score > 0 ? 1 + CATCHUP_MAX * i / (n - 1) : 1; });
    }
  }
  // bases: docking, deposits, repairs, turrets
  const golden = activeEvent(l, 'golden'), rush = activeEvent(l, 'rush');
  for (const p of l.players.values()) p.dock = false;
  for (const b of l.bases.values()) {
    if (l.mode === 'gun') break; // Gun Game: bases are only where you appear (no banking, repairs or turrets)
    b.alarm = 0;
    let target = null, best = 0;
    for (const p of l.players.values()) {
      if (!p.alive) { b.intr.delete(p.id); continue; }
      const d = dist(p, b);
      if (p.team === b.team) {
        if (d < b.r) {
          p.dock = true;
          if (p.cargo.units > 0.5) {
            const v = p.cargo.value;
            const fd = l.fdId === p.id ? 1.5 : 1; // banking the final delivery pays extra
            const pts = v * (golden ? 2 : 1) * (rush ? 1.5 : 1) * p.catchup * fd, cash = v * (rush ? 1.5 : 1) * p.catchup * (l.cashMul || 1);
            if (fd > 1) { l.fx.push(['m', 'fdBanked', { name: p.name, pts: Math.round(pts) }]); l.fdId = 0; }
            p.score += pts; p.cash += cash;
            l.fx.push(['d', Math.round(p.x), Math.round(p.y), Math.round(pts), p.id]);
            p.cargo = { units: 0, value: 0, ti: 0 };
          }
          if (p.hull < p.maxHull) p.hull = Math.min(p.maxHull, p.hull + p.maxHull * 0.4 * DT); // never trims underdog hull
        }
      } else if (d < b.r * 1.35 && p.prot <= 0) {
        const t = (b.intr.get(p.id) || 0) + DT;
        b.intr.set(p.id, t);
        if (t > 1) b.alarm = 1;
        if (t > TURRET.warnS && t > best) { best = t; target = p; }
      } else b.intr.delete(p.id);
    }
    b.turretCd -= DT;
    if (target && b.turretCd <= 0) {
      b.turretCd = l.mode === 'team' ? TURRET.cdTeam : TURRET.cdSolo;
      const d = dist(b, target), tt = d / TURRET.speed;
      const tx = target.x + target.vx * tt, ty = target.y + target.vy * tt;
      const a = Math.atan2(ty - b.y, tx - b.x);
      addProj(l, { kind: 't', owner: 0, team: b.team, x: b.x, y: b.y, vx: Math.cos(a) * TURRET.speed, vy: Math.sin(a) * TURRET.speed, life: 2.5, dmg: TURRET.dmg, r: 8 });
    }
  }

  // loot
  const keep = [];
  for (const c of l.loot) {
    const k = Math.pow(0.3, DT);
    c.vx *= k; c.vy *= k;
    if (bh) {
      const dx = bh.x - c.x, dy = bh.y - c.y, d = Math.hypot(dx, dy);
      if (d < bh.r && d > 1) { c.vx += dx / d * 120 * DT; c.vy += dy / d * 120 * DT; }
      if (d < 60) continue;
    }
    c.x += c.vx * DT; c.y += c.vy * DT;
    for (const k of l.rocks) {
      const ox = c.x - k.x, oy = c.y - k.y, dd = Math.hypot(ox, oy);
      if (dd < k.r + 6 && dd > 0.001) { c.x = k.x + ox / dd * (k.r + 6); c.y = k.y + oy / dd * (k.r + 6); }
    }
    if (l.t > c.expire) continue;
    for (const p of l.players.values()) {
      if (!p.alive || c.units < 0.01) continue;
      if (c.claimTeam && c.claimTeam !== p.team && l.t < c.claimUntil) continue;
      const free = p.cap - p.cargo.units;
      if (free < 0.5 || dist(p, c) > 45) continue;
      const take = Math.min(c.units, free), frac = take / c.units, val = c.value * frac;
      p.cargo.units += take; p.cargo.value += val; p.cargo.ti = Math.max(p.cargo.ti, c.ti);
      if (c.from !== 'npc' && c.from !== p.team) p.stolen += val;
      c.units -= take; c.value -= val;
    }
    if (c.units >= 0.5) keep.push(c);
  }
  l.loot = keep;

  // shields, timers
  for (const p of l.players.values()) {
    if (!p.alive) continue;
    p.prot = Math.max(0, p.prot - DT);
    if (!p.bot && !p.ws) p.prot = Math.max(p.prot, 1); // dropped: shields up until they rejoin
    rebuildDrones(p);
    if (p.shieldDelay > 0) p.shieldDelay -= DT;
    else if (p.dis <= 0) p.shield = Math.min(p.maxShield, p.shield + p.shRegen * DT);
  }
  // asteroid respawns
  for (const a of l.world.asteroids.values()) if (a.dead && !a.event && l.t >= a.respawnAt) respawnAsteroid(l, a);

  if (l.party && typeof statsTick === 'function') statsTick(l);
  if (l.t >= l.dur || l.gunWinner) endMatch(l);
  else if (!quiet) sendSnapshots(l);
}

function endMatch(l) {
  const list = [...l.players.values()].sort((a, b) => (b.id === l.gunWinner) - (a.id === l.gunWinner) || b.score - a.score || b.kills - a.kills);
  const ts = [0, 0];
  for (const p of list) ts[p.teamIdx] += p.score;
  let winner;
  if (l.mode === 'team') winner = ts[0] === ts[1] ? 'Draw' : TEAM_NAMES[ts[0] > ts[1] ? 0 : 1];
  else winner = list[0] ? list[0].name : '';
  const top = key => { // [name, number]; the phone writes the words around it (STRINGS.awards)
    const p = list.slice().sort((a, b) => b[key] - a[key])[0];
    return p && p[key] > 0 ? [p.name, Math.round(p[key])] : ['-', null];
  };
  const surv = list.filter(p => p.score > 0).sort((a, b) => a.deaths - b.deaths || b.score - a.score)[0];
  l.results = {
    mode: l.mode, winner,
    teams: l.mode === 'team' ? ts.map(Math.round) : null,
    standings: list.map(p => [p.id, p.name, p.color, p.teamIdx, Math.round(p.score), p.kills, p.deaths, p.bot ? 1 : 0, Math.round(p.mined)]),
    awards: [
      ['topMiner', ...top('mined')],
      ['pirate', ...top('stolen')],
      ['survivor', surv ? surv.name : '-', surv ? surv.deaths : null],
    ],
  };
  if (l.party && typeof statsEnd === 'function') l.results.tv = statsEnd(l);
  flushViewers(l); // the last blow of the match still reaches the TV
  l.state = 'ended'; l.endedAt = Date.now(); l.soon = 0;
  l.proj = []; l.loot = []; l.decoys = []; l.pickups = [];
  broadcastLobby(l);
}

// 20 ticks a second by the clock, not by the timer: on a slow shared CPU the timer runs late, and the game would
// run slow. Missed ticks are made up (3 at most per turn), and only the newest one is sent to the phones.
const TICK_MS = 1000 / TICK_HZ / SIM_SPEED;
let tickDue = performance.now() + TICK_MS;
setInterval(() => {
  const now = performance.now();
  let n = 0;
  while (n < 3 && now >= tickDue - TICK_MS * 0.3) { tickDue += TICK_MS; n++; }
  if (now - tickDue > 500) tickDue = now; // a long freeze: don't replay it
  for (let i = 0; i < n; i++) for (const l of lobbies.values()) {
    if (l.state !== 'playing') continue;
    try { tickMatch(l, i < n - 1); } catch (e) { console.error('tick error', e); }
  }
}, TICK_MS);
setInterval(() => { for (const ws of wss.clients) ws.msgs = 0; }, 1000);
setInterval(() => { // players who did not come back in time are removed
  const now = Date.now();
  for (const l of lobbies.values()) {
    for (const p of [...l.players.values()]) {
      if (p.bot || p.ws || !p.awayAt) continue;
      if (now - p.awayAt > SEAT_MS) removePlayer(l, p);
      else if (now - p.awayAt > REJOIN_MS && l.state === 'playing' && !p.parked) parkShip(l, p);
    }
    if (l.viewers && l.viewers.size) try { tvTimers(l, now); } catch (e) { console.error('tv timer error', e); }
  }
}, 1000);
setInterval(() => {
  const now = Date.now();
  for (const [code, l] of lobbies) if (humans(l).length === 0 && !viewers(l).length && l.emptySince && now - l.emptySince > 60000) lobbies.delete(code);
}, 10000);
setInterval(() => {
  for (const ws of wss.clients) {
    if (!ws.isAlive) { ws.terminate(); continue; }
    ws.isAlive = false;
    try { ws.ping(); } catch (e) { /* ignore */ }
  }
}, 25000);

// Render stops the old server on every deploy or restart: tell the phones, so they don't wait for a match that is gone
process.once('SIGTERM', () => {
  for (const ws of wss.clients) { send(ws, { t: 'bye' }); try { ws.close(1012); } catch (e) { /* ignore */ } }
  setTimeout(() => process.exit(0), 300);
});

server.listen(PORT, () => console.log(`Asteroid Arena running on port ${PORT}`));
