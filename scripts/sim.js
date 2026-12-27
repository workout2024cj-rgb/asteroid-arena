// Headless bot matches with balance stats.
// node scripts/sim.js [--file dist/server.js] [--matches 9] [--seconds 900] [--mode even|shop] [--diff 2] [--team] [--seed 1] [--json]
//   even: weapons are handed out evenly from the first second (fair weapon comparison)
//   shop: bots buy weapons themselves, like in a real match
const path = require('path'), { loadServer, newLobby } = require('./lib/headless');
const A = process.argv, opt = (n, d) => { const i = A.indexOf('--' + n); return i > 0 ? A[i + 1] : d; }, has = n => A.includes('--' + n);
const file = opt('file', path.join(__dirname, '../dist/server.js')), N = +opt('matches', 9), SEC = +opt('seconds', 900), MODE = opt('mode', 'even'), DIFF = +opt('diff', 2), SEED = +opt('seed', 1);

const W = {}; const w = k => W[k] || (W[k] = { kills: 0, dmg: 0, held: 0, ttk: [] });
const T = { matches: 0, kills: 0, errors: [], spread: [], leadChanges: [], comeback: 0, halfLeaderWon: 0, lastAtHalfTop3: 0, winnerScore: [], deathsPerShip: [], tickMs: [] };
const realErr = console.error;
for (let m = 0; m < N; m++) {
  let S; const first = new Map(); // victim -> time the current damage streak started
  const hooks = {
    damage(o, l, v, amt, att, opts = {}) {
      const k = opts.w || (att ? 'other' : 'world');
      const before = v.decoy ? 0 : v.hull + v.shield;
      if (!v.decoy && v.alive && v.prot <= 0) { v._w = k; if (!first.has(v.id) || l.t - v._ht > 3) first.set(v.id, l.t); v._ht = l.t; }
      o(l, v, amt, att, opts);
      if (!v.decoy) w(k).dmg += Math.max(0, before - Math.max(0, v.hull + v.shield));
    },
    killPlayer(o, l, v, k) {
      if (!v.alive) return;
      const by = v._w || 'world'; w(by).kills++; T.kills++;
      if (first.has(v.id)) { w(by).ttk.push(l.t - first.get(v.id)); first.delete(v.id); }
      v._w = null; o(l, v, k);
    },
  };
  S = loadServer(file, { matchSeconds: SEC, seed: SEED + m, hooks });
  const l = newLobby(S, has('team') ? 'team' : 'ffa');
  for (let i = 0; i < 8; i++) S.addBot(l, DIFF);
  S.startMatch(l);
  if (MODE === 'even') [...l.players.values()].forEach((p, i) => {
    const id = S.WEAPON_IDS[(i + m * 8) % S.WEAPON_IDS.length];
    p.owned.add(id); p.slots = [id, null]; p.active = 0; p.weapon = id;
    p.ai.wish = ['cargo', 'mining', 'engines', 'shields', 'cargo', 'dmg', 'mining', 'hull', 'sys', 'shields', 'cargo', 'engines', 'dmg', 'mining', 'hull', 'sys'];
  });
  console.error = (...a) => T.errors.push(a.join(' '));
  let leader = 0, changes = 0, half = null; const t0 = process.hrtime.bigint();
  while (l.state === 'playing') {
    try { S.tickMatch(l); } catch (e) { T.errors.push(e.stack.split('\n').slice(0, 3).join(' | ')); if (T.errors.length > 20) break; }
    if (l.tick % 20 === 0) {
      const r = [...l.players.values()].sort((a, b) => b.score - a.score);
      for (const p of r) w(p.weapon).held++;
      if (r[0].score > 0 && r[0].id !== leader) { leader = r[0].id; changes++; }
      if (!half && l.t >= SEC / 2) half = r.map(p => p.id);
      for (const p of r) if (![p.x, p.y, p.hull, p.score, p.cash].every(Number.isFinite)) T.errors.push(`NaN on ${p.name} at ${l.t}`);
    }
  }
  console.error = realErr;
  T.tickMs.push(Number(process.hrtime.bigint() - t0) / 1e6 / l.tick);
  const end = [...l.players.values()].sort((a, b) => b.score - a.score), ids = end.map(p => p.id);
  T.matches++; T.leadChanges.push(changes); T.winnerScore.push(end[0].score); T.spread.push(end[0].score / Math.max(1, end[end.length - 1].score));
  T.deathsPerShip.push(end.reduce((s, p) => s + p.deaths, 0) / end.length);
  if (half) { if (half[0] === ids[0]) T.halfLeaderWon++; if (half.indexOf(ids[0]) >= 3) T.comeback++; if (half.slice(-2).some(id => ids.indexOf(id) < 3)) T.lastAtHalfTop3++; }
  S.lobbies.clear();
}
const avg = a => a.length ? a.reduce((x, y) => x + y, 0) / a.length : 0, med = a => a.length ? a.slice().sort((x, y) => x - y)[a.length >> 1] : 0;
const totD = Object.values(W).reduce((s, x) => s + x.dmg, 0), held = Object.values(W).reduce((s, x) => s + x.held, 0);
const rows = Object.entries(W).map(([k, x]) => ({ weapon: k, kills: x.kills, killPct: +(100 * x.kills / T.kills).toFixed(1), dmgPct: +(100 * x.dmg / totD).toFixed(1), pickPct: +(100 * x.held / held).toFixed(1),
  perPick: x.held ? +((x.kills / T.kills) / (x.held / held)).toFixed(2) : null, ttk: +med(x.ttk).toFixed(1) })).sort((a, b) => b.kills - a.kills);
const sum = { matches: T.matches, killsPerMatch: +(T.kills / T.matches).toFixed(1), deathsPerShip: +avg(T.deathsPerShip).toFixed(1), leadChanges: +avg(T.leadChanges).toFixed(1), winnerScore: Math.round(avg(T.winnerScore)), firstVsLastRatio: +avg(T.spread).toFixed(2),
  halfLeaderWonPct: Math.round(100 * T.halfLeaderWon / T.matches), comebackWinPct: Math.round(100 * T.comeback / T.matches), bottom2AtHalfReachTop3Pct: Math.round(100 * T.lastAtHalfTop3 / T.matches), msPerTick: +avg(T.tickMs).toFixed(3), errors: T.errors.length };
if (has('json')) console.log(JSON.stringify({ sum, rows })); else { console.log(`${MODE} weapons, bots diff ${DIFF}, ${SEC}s matches (perPick: 1.00 = exactly its fair share of kills; ttk = median s from first hit to kill)`); console.table(rows); console.log(sum); }
if (T.errors.length) { console.log([...new Set(T.errors)].slice(0, 5).join('\n')); process.exitCode = 1; }
