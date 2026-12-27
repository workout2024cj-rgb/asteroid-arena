// Bubble, overcharge, kill-feed weapon and twist checks. node tests/gameplay-bubble.js [--file path/server.js]
const path = require('path'), { loadServer, newLobby } = require('../scripts/lib/headless');
const i = process.argv.indexOf('--file'), S = loadServer(i > 0 ? process.argv[i + 1] : path.join(__dirname, '../dist/server.js'), { names: ['giveSupply'] });
let bad = 0; const ok = (c, m) => { console.log((c ? 'PASS ' : 'FAIL ') + m); if (!c) bad++; };
const setup = () => {
  const l = newLobby(S); S.addBot(l, 1); S.addBot(l, 1); S.startMatch(l);
  const [a, v] = [...l.players.values()]; l.world.walls = []; l.world.asteroids.clear(); a.prot = v.prot = 0; l.t = 10; l.fx = [];
  return { l, a, v };
};
let { l, a, v } = setup();
v.bub = 1; const hp = v.hull + v.shield; S.damage(l, v, 999, null, { w: 'turret' }); ok(!v.bub && v.hull + v.shield === hp, 'bubble blocks a turret shot');
S.damage(l, v, 10, a, { w: 'pulse' }); ok(v.hull + v.shield === hp, 'grace: nothing else lands for 0.35 s');
({ l, a, v } = setup()); v.bub = 1; S.damage(l, v, 28, null); ok(v.bub === 1 && v.shield < v.maxShield, 'meteors go through the bubble');
({ l, a, v } = setup()); S.damage(l, v, 999, a, { w: 'sniper' }); let k = l.fx.find(f => f[0] === 'k'); ok(k && k[1] === a.id && k[3] === S.WEAPON_IDS.indexOf('sniper'), 'kill feed names the weapon');
({ l, a, v } = setup()); S.damage(l, v, 999, null, { w: 'turret' }); k = l.fx.find(f => f[0] === 'k'); ok(k && k[1] === 0 && k[3] === -2, 'kill feed: turret');
({ l, a, v } = setup()); l.twist = 'glass'; const s = v.shield; S.damage(l, v, 10, a, { w: 'pulse' }); ok(Math.abs(s - v.shield - 16) < 0.01, 'glass twist: 1.6x damage');
({ l, a, v } = setup()); S.giveSupply(l, v); ok(v.bub === 1 && v.oc === 12 && v.cash === 400, 'supply reward: bubble, overcharge, cash');
S.killPlayer(l, v, a); ok(!v.bub && !v.oc, 'both lost on death');
process.exit(bad ? 1 : 0);
