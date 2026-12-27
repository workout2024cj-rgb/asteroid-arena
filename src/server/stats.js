// ---------- Match numbers for the TV (party lobbies only) ----------
// main/world call statsStart, statsTick and statsEnd; damage() calls statsHit. Each ship's numbers live on p.st.
const STAT_AWARDS = [ // [key, number, least worth a prize], most fun first
  ['hunter', p => p.kills, 2], ['robber', p => p.st.heists, 1], ['longshot', p => p.st.snipe, 400], ['bigtrip', p => p.st.trip, 50],
  ['pirate', p => p.stolen, 50], ['topMiner', p => p.mined, 30], ['punchbag', p => p.st.taken, 200], ['unlucky', p => p.deaths, 2], ['boss', p => p.st.lead, 10],
];
const statsOf = p => p.st || (p.st = { dealt: 0, taken: 0, trip: 0, streak: 0, heists: 0, snipe: 0, lead: 0 });
function statsStart(l) {
  for (const p of l.players.values()) { p.st = null; statsOf(p); }
  l.stats = { fx: null, at: 0, leader: null, leads: 0 };
}
// did = what really came off shield and hull
function statsHit(att, v, did, w) {
  statsOf(v).taken += did;
  if (!att || att.id === v.id) return;
  const s = statsOf(att);
  s.dealt += did;
  if (w === 'sniper') s.snipe = Math.max(s.snipe, dist(att, v));
}
function statsTick(l) {
  const S = l.stats;
  if (!S) return;
  if (S.fx !== l.fx) { S.fx = l.fx; S.at = 0; } // the snapshot starts a new list; on catch-up ticks the old one goes on
  for (; S.at < l.fx.length; S.at++) {
    const f = l.fx[S.at], who = l.players.get(f[0] === 'd' ? f[4] : f[1]);
    if (!who) continue;
    if (f[0] === 'd' && !f[5]) statsOf(who).trip = Math.max(statsOf(who).trip, f[3]);
    else if (f[0] === 'ht') statsOf(who).heists++;
    else if (f[0] === 'kb') statsOf(who).streak = Math.max(statsOf(who).streak, f[6]);
  }
  // who leads (a tie keeps the old leader); teams: which team
  let first = null;
  for (const p of l.players.values()) if (p.score > 0 && (!first || p.score > first.score || (p.score === first.score && p.id === S.first))) first = p;
  if (!first) return;
  S.first = first.id;
  statsOf(first).lead += DT;
  let leader = first.id;
  if (l.mode === 'team') {
    const ts = [0, 0];
    for (const p of l.players.values()) ts[p.teamIdx] += p.score;
    leader = ts[0] === ts[1] ? S.leader : ts[0] > ts[1] ? 0 : 1;
  }
  if (leader !== S.leader) { if (S.leader !== null) S.leads++; S.leader = leader; }
}
// results.tv: { mvp: [id, rating] or 0, awards: [[key, id, n], ...], stats: [[id, dealt, mined, stolen, trip, streak, heists, snipe, leadS], ...], leads }
function statsEnd(l) {
  const all = [...l.players.values()], n = Math.round;
  for (const p of all) statsOf(p);
  const top = Math.max(1, ...all.map(p => p.score));
  const rate = p => 100 * p.score / top + 8 * p.kills + 10 * p.st.heists + 5 * p.st.streak - 3 * p.deaths;
  const mvp = all.slice().sort((a, b) => rate(b) - rate(a) || b.score - a.score)[0];
  // every prize goes to whoever really was best at it (people before bots in a tie); then pick 5, sharing them out
  const won = [];
  for (const [key, num, least] of STAT_AWARDS) {
    const p = all.slice().sort((a, b) => num(b) - num(a) || !!a.bot - !!b.bot)[0];
    if (p && num(p) >= least) won.push([key, p, n(num(p))]);
  }
  won.sort((a, b) => !!a[1].bot - !!b[1].bot);
  const got = new Set(), fresh = [], more = [];
  for (const w of won) if (got.has(w[1])) more.push(w); else { got.add(w[1]); fresh.push(w); }
  return {
    mvp: mvp && rate(mvp) > 0 ? [mvp.id, n(rate(mvp))] : 0,
    awards: fresh.concat(more).slice(0, 5).map(([key, p, v]) => [key, p.id, v]),
    stats: all.map(p => [p.id, n(p.st.dealt), n(p.mined), n(p.stolen), n(p.st.trip), p.st.streak, p.st.heists, n(p.st.snipe), n(p.st.lead)]),
    leads: l.stats ? l.stats.leads : 0,
  };
}
