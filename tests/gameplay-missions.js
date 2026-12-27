// Mothership, base robbery, streak and contract checks. node tests/gameplay-missions.js [--file path/server.js]
const path = require('path'), { loadServer, newLobby } = require('../scripts/lib/headless');
const i = process.argv.indexOf('--file'), S = loadServer(i > 0 ? process.argv[i + 1] : path.join(__dirname, '../dist/server.js'), { names: ["bossTick", "bossDown", "BOSS_PRIZE"] });
let bad = 0; const ok = (c, m) => { console.log((c ? 'PASS ' : 'FAIL ') + m); if (!c) bad++; };
const DT = 0.05;
const setup = () => {
  const l = newLobby(S); S.addBot(l, 1); S.addBot(l, 1); S.addBot(l, 1); S.startMatch(l);
  const [a, v, z] = [...l.players.values()];
  l.world.walls = []; l.world.asteroids.clear(); l.events = []; l.t = 100;
  for (const p of [a, v, z]) { p.prot = 0; p.x = p.y = 0; p.lastInput = { mx: 0, my: 0, ax: 0, ay: 0, b: 0 }; }
  v.x = 600; z.x = -600; l.fx = [];
  return { l, a, v, z };
};
const run = (l, p, s) => { for (let t = 0; t < s - 1e-9; t += DT) { l.t += DT; S.fireWeapons(l, p); } };
const fx = (l, k) => l.fx.filter(f => f[0] === k);
{ // robbery
  const { l, a, v, z } = setup(), b = l.bases.get(v.team);
  v.score = 1000; z.score = 10; a.score = 500; v.x = 0; v.y = 0; b.x = 800; b.y = 800; a.x = 800; a.y = 800;
  run(l, a, 3.8); ok(v.score === 1000, 'no robbery before 4 s');
  run(l, a, 0.4); ok(v.score === 960 && a.score === 540 && fx(l, 'ht').length === 1, `robbed 4% (${1000 - v.score} points)`);
  run(l, a, 5); ok(v.score === 960, 'same base is safe for 60 s');
  b.robbedAt = -999; v.score = 5; run(l, a, 5); ok(v.score === 5, 'last place cannot be robbed');
}
{ // streaks
  const { l, a, v } = setup(); v.streak = 5; a.streak = 2;
  S.damage(l, v, 999, a, { w: 'pulse' }); ok(a.cash >= 400, `WANTED bounty paid ($${a.cash})`); ok(l.fx.some(f => f[1] === 'onFire') && l.fx.some(f => f[1] === 'wantedDown'), 'streak messages');
}
{ // mothership
  const { l, a, v } = setup(), f = { kind: 'boss', x: 300, y: 300, ang: 0, r: 80, hull: 0, max: 2000, dmg: new Map([[a.id, 1500], [v.id, 500]]) };
  let max = 0; for (let t = 0; t < 30; t += DT) { l.t += DT; S.bossTick(l, f); S.updateProjectiles(l); max = Math.max(max, l.proj.length); v.hull = a.hull = 999; }
  ok(fx(l, 'bw').length >= 4 && max > 5 && max <= 16, `attacks are warned, at most ${max} shots alive`);
  S.bossDown(l, f, a); ok(a.score === Math.round(S.BOSS_PRIZE.points * 0.75) && v.score === Math.round(S.BOSS_PRIZE.points * 0.25) && a.cash === 1350 && a.bub === 1 && a.oc > 0, `reward split by damage ($${a.cash}/$${v.cash}), bubble to the finisher`);
}
{ // contracts
  const { l, a } = setup(); a.bot = false; a.ws = { readyState: 0 }; run(l, a, DT); l.t += 30; run(l, a, DT);
  ok(Array.isArray(a.ct) && a.ct.length === 4, 'a contract is handed out: ' + JSON.stringify(a.ct));
  a.ct = ['mine', 0, 60, 200]; run(l, a, DT); const cash = a.cash; a.mined += 61; run(l, a, DT * 2);
  ok(a.cash === cash + 200 && !a.ct && fx(l, 'cd').length === 1, 'finishing it pays');
}
process.exit(bad ? 1 : 0);
