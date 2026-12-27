// 1v1 duel table: every weapon against every other, in an empty arena with a scripted pilot on both ships.
// node scripts/duel.js [--file dist/server.js] [--rounds 100] [--seed 1] [--err 0.08] [--upg 0] [--json]
// The pilot aims with a 0.15 s reaction delay and some error, leads moving targets, strafes, sidesteps a charging
// sniper, boosts when a missile closes in, and holds the sniper until fully charged. Half the rounds are held at each weapon's preferred range.
const path = require('path'), { loadServer, newLobby, rng } = require('./lib/headless');
const A = process.argv, opt = (n, d) => { const i = A.indexOf('--' + n); return i > 0 ? A[i + 1] : d; };
const file = path.resolve(opt('file', path.join(__dirname, '../dist/server.js'))), ROUNDS = +opt('rounds', 100), ERR = +opt('err', 0.08), UPG = +opt('upg', 0), MAX_T = 25;
const RANGE = { pulse: 350, laser: 280, scatter: 170, missiles: 600, ion: 450, sniper: 700, drones: 320, gravity: 420, chain: 300, mines: 150, ricochet: 350, harpoon: 250 };

const R = rng(+opt('seed', 1) + 99), gauss = () => Math.sqrt(-2 * Math.log(R() || 1e-9)) * Math.cos(6.283 * R());
let range = 300, pilots = new Map();
function pilot(S, l, p) {
  const c = pilots.get(p.id), q = [...l.players.values()].find(z => z !== p);
  c.seen.push([q.x, q.y, q.vx, q.vy]); if (c.seen.length > 4) c.seen.shift();
  const [sx, sy, svx, svy] = c.seen[0], w = S.WEAPONS[p.weapon];
  const lead = p.weapon === 'sniper' || p.weapon === 'laser' || p.weapon === 'chain' || !w.speed ? 0 : Math.hypot(sx - p.x, sy - p.y) / w.speed;
  if (l.t >= c.errAt) { c.err = gauss() * ERR; c.errAt = l.t + 0.25; }
  if (l.t >= c.flip) { c.side = R() < 0.5 ? -1 : 1; c.flip = l.t + 0.4 + R(); }
  const a = Math.atan2(sy + svy * (0.15 + lead) - p.y, sx + svx * (0.15 + lead) - p.x) + c.err;
  const dx = q.x - p.x, dy = q.y - p.y, d = Math.hypot(dx, dy) || 1, ux = dx / d, uy = dy / d;
  const push = Math.max(-1, Math.min(1, (d - range) / 80));
  let mx = ux * push - uy * c.side, my = uy * push + ux * c.side, b = 0;
  if (q.weapon === 'sniper' && (q.charge || 0) > 0.75) b = 1; // sidestep the shot
  if (d > range + 250) b = 1;
  if (l.proj.some(m => m.kind === 'm' && m.target === p.id && Math.hypot(m.x - p.x, m.y - p.y) < 420)) b = 1; // boosting shakes off a missile lock
  if (p.weapon === 'mines') { mx = -uy * c.side - ux * 0.5; my = ux * c.side - uy * 0.5; } // kite, so the chaser runs over them
  let fire = true;
  if (p.weapon === 'sniper' && p.charge >= 0.999) fire = false; // let go
  return { mx, my, ax: fire ? Math.cos(a) : 0, ay: fire ? Math.sin(a) : 0, b };
}
let S; S = loadServer(file, { seed: +opt('seed', 1), names: ['rebuildDrones'], hooks: { botThink: (o, l, p) => pilot(S, l, p) } });

function round(wa, wb, r, swap) {
  const l = newLobby(S); S.addBot(l, 2); S.addBot(l, 2); S.startMatch(l);
  l.world.walls = []; l.world.asteroids.clear(); l.world.nebulae = []; l.world.gates = [{ x: 1e5, y: 0 }, { x: -1e5, y: 0 }]; l.bases.clear(); l.nextEventAt = 1e9;
  const ps = [...l.players.values()]; if (swap) ps.reverse(); // who is updated first must not matter
  range = r; pilots = new Map();
  for (const w of [wa, wb]) if (!(w in RANGE)) RANGE[w] = 350;
  [wa, wb].forEach((w, i) => {
    const p = ps[i]; p.owned.add(w); p.slots = [w, null]; p.weapon = w; p.fireCd = R() * 0.4; p.prot = 0;
    for (const k in p.upg) p.upg[k] = UPG; S.applyStats(p, true);
    p.x = (i ? 1 : -1) * r / 2; p.y = 0; p.vx = p.vy = 0; p.angle = p.aim = i ? Math.PI : 0;
    pilots.set(p.id, { seen: [], err: 0, errAt: 0, flip: 0, side: 1 });
  });
  const [a, b] = ps;
  while (l.t < MAX_T && a.alive && b.alive) { S.tickMatch(l); l.fx.length = 0; }
  S.lobbies.clear();
  return { win: a.alive === b.alive ? 0.5 : a.alive ? 1 : 0, t: l.t, draw: a.alive && b.alive };
}

const ids = S.WEAPON_IDS, win = {}, stats = {}; ids.forEach(a => { win[a] = {}; stats[a] = { wins: 0, n: 0, ttk: [], draws: 0 }; });
const note = (w, won, t, draw) => { const s = stats[w]; s.n++; s.wins += won; if (won === 1) s.ttk.push(t); if (draw) s.draws++; };
const t0 = Date.now();
for (let i = 0; i < ids.length; i++) for (let j = i + 1; j < ids.length; j++) {
  const a = ids[i], b = ids[j]; let sum = 0;
  for (let k = 0; k < ROUNDS; k++) {
    const o = round(a, b, RANGE[k % 2 ? a : b], k % 4 > 1); sum += o.win;
    note(a, o.win, o.t, o.draw); note(b, 1 - o.win, o.t, o.draw);
  }
  win[a][b] = Math.round(100 * sum / ROUNDS); win[b][a] = 100 - win[a][b];
}
const med = a => a.length ? +a.sort((x, y) => x - y)[a.length >> 1].toFixed(1) : null;
const sum = ids.map(w => ({ weapon: w, winPct: Math.round(100 * stats[w].wins / stats[w].n), ttkWhenWinning: med(stats[w].ttk), drawPct: Math.round(100 * stats[w].draws / stats[w].n) })).sort((a, b) => b.winPct - a.winPct);
if (A.includes('--json')) console.log(JSON.stringify({ sum, win }));
else {
  console.log(`duels, ${ROUNDS} rounds per pair, aim error ${ERR} rad, upgrades ${UPG}: row's win % against column (draw = half)`);
  console.log(' '.repeat(9) + ids.map(w => w.slice(0, 6).padStart(7)).join(''));
  for (const a of ids) console.log(a.padEnd(9) + ids.map(b => String(a === b ? '-' : win[a][b]).padStart(7)).join(''));
  console.table(sum); console.log(((Date.now() - t0) / 1000).toFixed(1) + 's');
}
