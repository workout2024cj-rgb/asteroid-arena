// Proof that two server builds behave the same: plays the same seeded bot matches on both and compares every ship, every second.
// node scripts/lossless.js original/server.js dist/server.js
const { loadServer, newLobby } = require('./lib/headless'), crypto = require('crypto');
const run = (file, seed, mode) => {
  const S = loadServer(file, { seed, matchSeconds: 900 }), l = newLobby(S, mode), h = crypto.createHash('sha1');
  for (let i = 0; i < 8; i++) S.addBot(l, 2 - i % 2);
  S.startMatch(l);
  while (l.state === 'playing') { S.tickMatch(l); if (l.tick % 20 === 0) h.update(JSON.stringify([...l.players.values()].map(p => [p.x, p.y, p.hull, p.score, p.cash, p.kills]))); }
  return h.digest('hex').slice(0, 16) + ' ' + [...l.players.values()].map(p => Math.round(p.score) + '/' + p.kills).join(' ');
};
let ok = true;
for (const [seed, mode] of [[1, 'ffa'], [2, 'ffa'], [3, 'team']]) {
  const a = run(process.argv[2], seed, mode), b = run(process.argv[3], seed, mode);
  console.log(a === b ? 'SAME' : 'DIFFERENT', mode, 'seed', seed, '\n  ', a, a === b ? '' : '\n   ' + b);
  ok = ok && a === b;
}
process.exit(ok ? 0 : 1);
