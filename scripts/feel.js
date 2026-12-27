// How a match feels: minute-by-minute timeline and where the winner's points came from. 8 bots, headless.
// node scripts/feel.js [--file dist/server.js] [--minutes 10] [--matches 6] [--seed 1] [--team]
const path = require('path'), { loadServer, newLobby } = require('./lib/headless');
const A = process.argv, opt = (n, d) => { const i = A.indexOf('--' + n); return i > 0 ? A[i + 1] : d; };
const file = path.resolve(opt('file', path.join(__dirname, '../dist/server.js'))), MIN = +opt('minutes', 10), N = +opt('matches', 6), SEED = +opt('seed', 1);
const rows = [], src = { banking: 0, kills: 0, boss: 0, heists: 0, lostToKills: 0 }, T = { kills: 0, deaths: 0, dead: 0, alive: 0, lonely: 0, samples: 0, ttfk: 0, halfWon: 0, margin: 0, quiet: 0, bossKilled: 0, boss: 0, win: 0, timeline: null };
for (let m = 0; m < N; m++) {
  let S, got = {}, mins = Array.from({ length: MIN }, () => ({ kills: 0, banked: 0, heists: 0, events: [] })), firstKill = 0, lastBig = 0, longest = 0, seen = new Set();
  const bag = id => got[id] || (got[id] = { banking: 0, kills: 0, boss: 0, heists: 0, lostToKills: 0 });
  S = loadServer(file, { seed: SEED + m, matchSeconds: null, hooks: {
    sendSnapshots(o, l) {
      const i = Math.min(MIN - 1, l.t / 60 | 0);
      for (const f of l.fx) {
        if (f[0] === 'd') { bag(f[4]).banking += f[3]; mins[i].banked++; }
        if (f[0] === 'kb') { bag(f[1]).kills += f[4]; bag(f[2]).lostToKills -= f[4]; mins[i].kills++; T.kills++; firstKill = firstKill || l.t; }
        if (f[0] === 'ht') { bag(f[1]).heists += f[3]; mins[i].heists++; }
      }
      return o(l);
    },
    bossDown(o, l, f, att) { // its points arrive as 'd' effects too: move them to their own column
      const before = new Map([...l.players.values()].map(p => [p.id, p.score])); o(l, f, att); T.bossKilled++;
      for (const p of l.players.values()) { const g = p.score - before.get(p.id); bag(p.id).boss += g; bag(p.id).banking -= g; }
    },
  } });
  const l = newLobby(S, A.includes('--team') ? 'team' : 'ffa'); l.dur = MIN * 60;
  for (let i = 0; i < 8; i++) S.addBot(l, i % 3 === 0 ? 2 : 1);
  S.startMatch(l); if (l.dur !== MIN * 60) throw new Error('this build has no match length');
  let half = null;
  while (l.state === 'playing') {
    S.tickMatch(l);
    const i = Math.min(MIN - 1, l.t / 60 | 0);
    for (const e of l.events) if (!seen.has(e.id)) { seen.add(e.id); mins[i].events.push(e.type); if (e.type === 'boss') T.boss++; longest = Math.max(longest, l.t - lastBig); lastBig = l.t; }
    if (l.tick % 20 === 0) {
      const ps = [...l.players.values()];
      for (const p of ps) { T.samples++; if (!p.alive) { T.dead++; continue; } if (!ps.some(q => q !== p && q.alive && q.team !== p.team && Math.hypot(q.x - p.x, q.y - p.y) < 600)) T.lonely++; }
      if (!half && l.t >= l.dur / 2) half = ps.slice().sort((a, b) => b.score - a.score)[0].id;
    }
  }
  const end = [...l.players.values()].sort((a, b) => b.score - a.score), w = bag(end[0].id);
  for (const k in src) src[k] += w[k] || 0;
  T.deaths += end.reduce((s, p) => s + p.deaths, 0) / end.length; T.ttfk += firstKill; T.quiet += longest; T.win += end[0].score;
  T.margin += (end[0].score - end[1].score) / Math.max(1, end[0].score); if (half === end[0].id) T.halfWon++;
  if (!T.timeline) T.timeline = mins.map((x, i) => ({ min: i + 1, kills: x.kills, banked: x.banked, heists: x.heists, events: x.events.join(' ') }));
  else mins.forEach((x, i) => { T.timeline[i].kills += x.kills; T.timeline[i].banked += x.banked; T.timeline[i].heists += x.heists; });
  S.lobbies.clear();
}
for (const t of T.timeline) { t.kills = +(t.kills / N).toFixed(1); t.banked = +(t.banked / N).toFixed(1); t.heists = +(t.heists / N).toFixed(1); }
console.log(`${MIN} minute match, ${N} matches, 8 bots (timeline: per-match averages; event names are from the first match)`);
console.table(T.timeline);
const tot = src.banking + src.kills + src.boss + src.heists;
const pct = v => Math.round(100 * v / tot);
console.log({ winnerScore: Math.round(T.win / N), winnerPointsFrom: { miningPct: pct(src.banking), killStealsPct: pct(src.kills), bossPct: pct(src.boss), heistPct: pct(src.heists), lostWhenKilledPct: pct(src.lostToKills) },
  deathsPerShipPerMin: +(T.deaths / N / MIN).toFixed(2), timeDeadPct: Math.round(100 * T.dead / T.samples), noEnemyNearbyPct: Math.round(100 * T.lonely / T.samples), firstKillAtS: Math.round(T.ttfk / N),
  longestGapBetweenEventsS: Math.round(T.quiet / N), winnerLeadOver2ndPct: Math.round(100 * T.margin / N), halfTimeLeaderWonPct: Math.round(100 * T.halfWon / N), mothershipKilled: `${T.bossKilled} of ${T.boss}` });
