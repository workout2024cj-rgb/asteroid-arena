// Where do the winner's points come from? node tests/gameplay-income.js [--file path/server.js] [--matches 6]
const path = require('path'), { loadServer, newLobby } = require('../scripts/lib/headless');
const A = process.argv, opt = (n, d) => { const i = A.indexOf('--' + n); return i > 0 ? A[i + 1] : d; };
const file = opt('file', path.join(__dirname, '../dist/server.js')), N = +opt('matches', 6);
const tot = { hauled: 0, stolen: 0, heist: 0, boss: 0 }; let kills = 0, halfWon = 0;
for (let m = 0; m < N; m++) {
  const inc = new Map(), add = (id, k, v) => { if (!inc.has(id)) inc.set(id, { hauled: 0, stolen: 0, heist: 0, boss: 0 }); inc.get(id)[k] += v; };
  let inBoss = false;
  const S = loadServer(file, { seed: 100 + m, names: ['bossDown'], hooks: {
    sendSnapshots(o, l) {
      for (const f of l.fx) { if (f[0] === 'd') add(f[4], 'hauled', f[3]); else if (f[0] === 'kb') { add(f[1], 'stolen', f[4]); kills++; } else if (f[0] === 'ht') add(f[1], 'heist', f[3]); }
      o(l);
    },
    bossDown(o, l, f, att) { // its reward also shows as a delivery popup, so count it as boss money
      const before = new Map([...l.players.values()].map(p => [p.id, p.score])); o(l, f, att);
      for (const p of l.players.values()) { const d = p.score - before.get(p.id); if (d) { add(p.id, 'boss', d); add(p.id, 'hauled', -d); } }
    },
  } });
  const l = newLobby(S); for (let i = 0; i < 8; i++) S.addBot(l, 2); S.startMatch(l);
  let half = 0;
  while (l.state === 'playing') { S.tickMatch(l); if (!half && l.t >= 450) half = [...l.players.values()].sort((a, b) => b.score - a.score)[0].id; }
  const win = [...l.players.values()].sort((a, b) => b.score - a.score)[0];
  if (win.id === half) halfWon++;
  for (const k in tot) tot[k] += (inc.get(win.id) || {})[k] || 0;
}
const all = Object.values(tot).reduce((a, b) => a + b, 0);
console.log('winner points by source:', Object.entries(tot).map(([k, v]) => `${k} ${Math.round(100 * v / all)}%`).join(', '));
console.log(`kills per match ${Math.round(kills / N)}, half-time leader won ${halfWon}/${N}`);
