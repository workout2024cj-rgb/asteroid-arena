// Third party kills: the killer is flagged (kb[7] = 1) only if somebody else hurt the victim more in the last 10 s.
// node tests/gameplay-thirdparty.js [--file path/server.js]
const path = require('path'), { loadServer, newLobby } = require('../scripts/lib/headless');
const i = process.argv.indexOf('--file'), file = i > 0 ? process.argv[i + 1] : path.join(__dirname, '../dist/server.js');
const S = loadServer(file, { names: ['damage'] });
let bad = 0; const ok = (c, m) => { console.log((c ? 'PASS ' : 'FAIL ') + m); if (!c) bad++; };
const kill = (mode, first, wait, own) => { // z does `first` of the health, `wait` seconds pass, k does `own`, then k finishes
  const l = newLobby(S, mode); for (let n = 0; n < 3; n++) S.addBot(l, 1); S.startMatch(l);
  const [k, z, v] = [...l.players.values()]; l.t = 100; l.fx = []; for (const p of [k, z, v]) { p.prot = 0; p.bub = 0; }
  const hp = v.shield + v.hull;
  if (first) S.damage(l, v, hp * first, z, { w: 'pulse' });
  l.t += wait; if (own) S.damage(l, v, hp * own, k, { w: 'pulse' });
  S.damage(l, v, 99999, k, { w: 'pulse' });
  const e = l.fx.find(f => f[0] === 'kb'); return e && e[7];
};
for (const mode of ['ffa', 'gun']) {
  ok(kill(mode, 0, 0, 0) === 0, mode + ': a clean kill is not a steal');
  ok(kill(mode, 0.7, 1, 0) === 1, mode + ": finishing somebody else's work is");
  ok(kill(mode, 0.2, 1, 0) === 0, mode + ': doing most of the damage yourself is not');
  ok(kill(mode, 0.7, 12, 0) === 0, mode + ': old damage does not count');
}
process.exit(bad ? 1 : 0);
