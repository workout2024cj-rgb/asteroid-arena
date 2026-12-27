// New weapon checks: mines, ricochet, harpoon. node tests/gameplay-weapons.js [--file path/server.js]
const path = require('path'), { loadServer, newLobby } = require('../scripts/lib/headless');
const i = process.argv.indexOf('--file'), S = loadServer(i > 0 ? process.argv[i + 1] : path.join(__dirname, '../dist/server.js'));
let bad = 0; const ok = (c, m) => { console.log((c ? 'PASS ' : 'FAIL ') + m); if (!c) bad++; };
const DT = 0.05;
const setup = weapon => {
  const l = newLobby(S); S.addBot(l, 1); S.addBot(l, 1); S.startMatch(l);
  const [a, v] = [...l.players.values()];
  l.world.walls = []; l.world.asteroids.clear(); l.rocks = []; l.bases.clear(); l.events = [];
  a.x = -150; v.x = 150; a.y = v.y = 0; a.vx = a.vy = v.vx = v.vy = 0; a.prot = v.prot = 0; a.angle = a.aim = 0; a.weapon = weapon; l.t = 10; l.fx = [];
  return { l, a, v };
};
const run = (l, p, secs, fire) => { p.lastInput = { mx: 0, my: 0, ax: fire ? 1 : 0, ay: 0, b: 0 }; for (let t = 0; t < secs - 1e-9; t += DT) { l.t += DT; S.fireWeapons(l, p); S.updateProjectiles(l); } };
const fx = (l, k) => l.fx.filter(f => f[0] === k);
const mines = l => l.proj.filter(b => b.kind === 'n');

{ // mines
  let { l, a, v } = setup('mines');
  run(l, a, 10, true); ok(mines(l).length === S.WEAPONS.mines.max, `mines are capped (${mines(l).length})`);
  ok(mines(l).every(b => b.x < a.x), 'mines drop behind the ship');
  ({ l, a, v } = setup('mines')); run(l, a, DT, true); run(l, a, 1.2, false);
  const m = mines(l)[0], hp = v.shield + v.hull; v.x = m.x + 60; v.y = m.y; run(l, a, 0.1, false);
  ok(fx(l, 'mnt').length === 1 && v.shield + v.hull === hp, 'an armed mine warns before it blows');
  run(l, a, 0.5, false); ok(fx(l, 'mx').length === 1 && v.shield + v.hull < hp, `blast hurts (${Math.round(hp - v.shield - v.hull)} damage)`);
  ({ l, a, v } = setup('mines')); run(l, a, DT, true); run(l, a, 1.2, false);
  const n = mines(l)[0], h2 = v.shield + v.hull; v.x = n.x + 60; v.y = n.y; run(l, a, 0.1, false); v.x = n.x + 200; run(l, a, 0.6, false);
  ok(v.shield + v.hull === h2, 'a fast pilot can get out during the fuse');
  ({ l, a, v } = setup('mines')); run(l, a, DT, true); run(l, a, 1.2, false);
  const q = mines(l)[0]; a.y = 600; v.weapon = 'pulse'; v.x = q.x + 200; v.y = q.y; v.aim = Math.PI; v.lastInput = { mx: 0, my: 0, ax: -1, ay: 0, b: 0 };
  for (let t = 0; t < 0.5; t += DT) { l.t += DT; S.fireWeapons(l, v); S.updateProjectiles(l); }
  ok(!mines(l).length && fx(l, 'mx').length === 0, 'shooting a mine destroys it safely');
}
{ // ricochet
  const { l, a, v } = setup('ricochet');
  v.x = -600; l.world.walls = [{ x1: 200, y1: -100, x2: 200, y2: 100, r: 12 }]; // shoot the wall, the disc comes back past us
  a.y = 0; const hp = v.shield + v.hull;
  run(l, a, DT, true); a.y = 500; run(l, a, 1.5, false);
  ok(fx(l, 'rb').length >= 1, 'the disc bounces off a wall');
  ok(Math.round(hp - v.shield - v.hull) === Math.round(S.WEAPONS.ricochet.dmg * S.WEAPONS.ricochet.grow), `and hits harder after the bounce (${Math.round(hp - v.shield - v.hull)})`);
}
{ // harpoon
  let { l, a, v } = setup('harpoon');
  v.cargo = { units: 40, value: 400, ti: 3 }; const d0 = v.x - a.x;
  run(l, a, DT, true); run(l, a, 0.4, false); ok(fx(l, 'hk').length === 1 && a.hook, 'harpoon hooks a ship');
  run(l, a, 1, false); ok(v.vx < -200, `and reels it in (speed ${Math.round(-v.vx)})`);
  ok(a.cargo.units > 8 && Math.abs(a.cargo.units + v.cargo.units - 40) < 0.01, `cargo flows to the hook owner (${a.cargo.units.toFixed(1)})`);
  run(l, a, 1.5, false); ok(!a.hook && fx(l, 'hx').length === 1, 'line lets go after 2.5 s');
  ({ l, a, v } = setup('harpoon')); run(l, a, DT, true); run(l, a, 0.4, false); v.boostT = 1; run(l, a, 0.4, false); ok(!a.hook && fx(l, 'hx')[0][2] === 1, 'boosting snaps the line');
  ({ l, a, v } = setup('harpoon')); v.bub = 1; run(l, a, DT, true); run(l, a, 0.4, false); ok(!a.hook && !v.bub, 'a bubble shield stops the hook');
}
process.exit(bad ? 1 : 0);
