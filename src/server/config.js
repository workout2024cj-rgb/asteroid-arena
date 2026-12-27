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

