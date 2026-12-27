// Items, volatile rocks and Gun Game checks. node tests/gameplay-round3.js [--file path/server.js]
const path = require('path'), { loadServer, newLobby } = require('../scripts/lib/headless');
const i = process.argv.indexOf('--file'), file = i > 0 ? process.argv[i + 1] : path.join(__dirname, '../dist/server.js');
const S = loadServer(file, { names: ['startWarp', 'buyInsurance', 'buyWarp', 'GUN_ORDER', 'hitRock', 'spawnAsteroid'] });
let bad = 0; const ok = (c, m) => { console.log((c ? 'PASS ' : 'FAIL ') + m); if (!c) bad++; };
const setup = mode => {
  const l = newLobby(S, mode || 'ffa'); S.addBot(l, 1); S.addBot(l, 1); S.startMatch(l);
  const [a, v] = [...l.players.values()]; l.world.walls = []; a.prot = v.prot = 0; a.x = -150; v.x = 150; a.y = v.y = 0; l.t = 10; l.fx = [];
  return { l, a, v };
};
const run = (l, p, s) => { p.lastInput = { mx: 0, my: 0, ax: 0, ay: 0, b: 0 }; for (let t = 0; t < s - 1e-9; t += 0.05) { l.t += 0.05; S.fireWeapons(l, p); } };
{ // items
  const { l, a, v } = setup();
  a.dock = true; a.cash = 1000; ok(S.buyInsurance(a) && S.buyWarp(a) && a.cash === 400 && !S.buyInsurance(a), 'insurance and warp: one each');
  a.cargo = { units: 20, value: 200, ti: 2 }; l.loot = []; S.killPlayer(l, a, v);
  ok(a.cash === 500 && !a.ins && Math.round(l.loot.reduce((s, c) => s + c.value, 0)) === 100, 'insurance pays half the cargo, half spills');
  S.respawn(l, a); a.wh = 1; a.prot = 0; a.x = 0; a.y = 0; ok(S.startWarp(l, a) && a.wt > 0, 'warp starts away from base');
  const s = { ...a, vx: 0, vy: 0, x: 0, y: 0 }; S.step(s, { mx: 1, my: 0, ax: 0, ay: 0, b: 1 }, 0.05, [], null); ok(s.vx === 0 && !(s.boostT > 0), 'you stand still while it charges');
  S.damage(l, a, 1, v, { w: 'pulse' }); ok(a.wt === 0 && a.wh === 1, 'a hit cancels it and keeps the item');
  S.startWarp(l, a); run(l, a, 2.1); const b = l.bases.get(a.team); ok(!a.wh && Math.hypot(a.x - b.x, a.y - b.y) < 60, 'after 2 s you are home');
}
{ // no ion stun lock
  const { l, a, v } = setup(); v.hull = v.maxHull = 500; const ion = { w: 'ion', ion: { drain: 50, dis: 1 } };
  S.damage(l, v, 5, a, ion); v.dis = 0; l.t += 1.3; S.damage(l, v, 5, a, ion); ok(!(v.dis > 0), 'a second ion hit cannot stall again right away');
  l.t += 2; S.damage(l, v, 5, a, ion); ok(v.dis > 0, 'but can after the immunity');
}
{ // volatile rock
  const { l, a, v } = setup(); l.world.asteroids.clear();
  const r = S.spawnAsteroid(l, 'volatile'); r.x = 150; r.y = 60; a.x = -250;
  const hp = v.hull + v.shield; for (let k = 0; k < 4; k++) S.hitRock(l, r, 15, a);
  ok(r.dead && v.hull + v.shield < hp && v.lastHitBy === a.id, 'shooting a volatile rock blows it up and credits the shooter');
}
{ // gun game
  const { l, a, v } = setup('gun');
  ok(a.weapon === S.GUN_ORDER[0] && a.upg.hull === 2, 'gun game: same first weapon, level 2 ship');
  S.killPlayer(l, v, a); ok(a.weapon === S.GUN_ORDER[1] && a.score === 1, 'a kill gives the next weapon (2-3 ships)');
  S.respawn(l, v); v.prot = 0; S.killPlayer(l, a, v); ok(v.gunStep === 1 && a.gunStep === 0, 'losing to last place sends you back a step');
  S.respawn(l, a); a.prot = v.prot = 0; a.gunStep = S.GUN_ORDER.length - 1; S.killPlayer(l, v, a); ok(l.gunWinner === a.id, 'the last kill wins');
}
{ // a whole bot gun game
  const l = newLobby(S, 'gun'); for (let k = 0; k < 8; k++) S.addBot(l, 2); l.dur = 600; S.startMatch(l);
  while (l.state === 'playing') S.tickMatch(l);
  const top = Math.max(...[...l.players.values()].map(p => p.gunStep));
  ok(top >= 6, `8 bots play gun game: best reached step ${top}/${S.GUN_ORDER.length} after ${Math.round(l.t)} s`);
}
process.exit(bad ? 1 : 0);
