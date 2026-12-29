// ---------- Main match tick ----------
function tickMatch(l, quiet) { // quiet: a catch-up tick, its news goes out with the next snapshot
  l.t += DT; l.tick++;
  updateEvents(l);
  updateRocks(l);
  const walls = l.world.walls;
  const rocks = [];
  for (const a of l.world.asteroids.values()) if (!a.dead && a.amount > 0) rocks.push({ x: a.x, y: a.y, r: astRadius(a) });
  l.rocks = rocks;
  const bh = activeEvent(l, 'blackhole');

  for (const p of l.players.values()) {
    if (!p.alive) { if (l.t >= p.respawnAt) respawn(l, p); continue; }
    if (p.bot) { const inp = botThink(l, p); if (p.bl) inp.b = 0; step(p, inp, DT, walls, rocks); p.lastInput = inp; }
    else {
      let n = 0;
      // one input per tick on average (bursts after a network hiccup are fine), so nobody can fly faster by sending more
      const now = performance.now(), dtIn = now - (p.budgetAt || now);
      p.budgetAt = now;
      p.budget = Math.min(8, (p.budget === undefined ? 3 : p.budget) + Math.max(1.05, dtIn * 0.021));
      while (p.queue.length && n < 3 && p.budget >= 1) {
        p.budget--;
        const inp = p.queue.shift();
        step(p, inp, DT, walls, rocks);
        p.lastSeq = inp.seq; p.lastInput = inp; p.lastInputAt = l.t; n++;
        // a quick tap on fire: press and release can arrive together, and the shot must still count
        if (p.queue.length && Math.hypot(inp.ax, inp.ay) >= 0.7 && Math.hypot(p.queue[0].ax, p.queue[0].ay) < 0.7) break;
      }
      if (l.t - p.lastInputAt > 0.5) p.lastInput = { mx: 0, my: 0, ax: 0, ay: 0, b: 0 };
    }
    // warp gates
    p.warpCd = Math.max(0, p.warpCd - DT);
    const g = l.world.gates;
    for (let i = 0; i < 2 && p.warpCd <= 0; i++) {
      if (Math.hypot(p.x - g[i].x, p.y - g[i].y) < 40) {
        const o = g[1 - i], sp = Math.hypot(p.vx, p.vy) || 1;
        const ox = sp > 20 ? p.vx / sp : -o.x / Math.hypot(o.x, o.y), oy = sp > 20 ? p.vy / sp : -o.y / Math.hypot(o.x, o.y);
        p.x = o.x + ox * 90; p.y = o.y + oy * 90; p.warpCd = 3;
        l.fx.push(['w', Math.round(g[i].x), Math.round(g[i].y)], ['w', Math.round(o.x), Math.round(o.y)]);
      }
    }
    // black hole pull and core
    if (bh) {
      const dx = bh.x - p.x, dy = bh.y - p.y, d = Math.hypot(dx, dy);
      if (d < bh.r && d > 1) {
        const a = 300 * (1 - d / bh.r) + 40;
        p.vx += dx / d * a * DT; p.vy += dy / d * a * DT;
      }
      if (d < 90) damage(l, p, 70 * DT, null, { hullOnly: true });
    }
  }
  updateDecoys(l);
  for (const p of l.players.values()) if (p.alive) fireWeapons(l, p);
  updateProjectiles(l);
  // two bubble shields lie around the map; a taken one comes back somewhere else
  if (l.t >= l.bubbleAt && l.pickups.filter(k => k.kind === 'bubble').length < 2) {
    l.pickups.push({ id: l.nextId++, ...eventSpot(l, 450, 1500), vx: 0, vy: 0, kind: 'bubble', expire: 1e9 });
    l.bubbleAt = l.t + (l.tick > 2 ? 40 : 0);
  }
  // pickups: decoys and bubble shields
  for (const k of l.pickups) {
    const f = Math.pow(0.3, DT);
    k.vx *= f; k.vy *= f; k.x += k.vx * DT; k.y += k.vy * DT;
    for (const p of l.players.values()) {
      const bubble = k.kind === 'bubble';
      if (k.taken || !p.alive || (bubble ? p.bub : p.decoys >= DECOY.max) || dist(p, k) > 45) continue;
      if (bubble) { p.bub = 1; l.bubbleAt = Math.max(l.bubbleAt, l.t + 30); } else p.decoys++;
      k.taken = true;
      if (p.ws) l.fx.push(['pk', p.id, bubble ? 1 : 0]);
    }
  }
  l.pickups = l.pickups.filter(k => !k.taken && l.t < k.expire);

  // mining
  const z = activeEvent(l, 'ore2x');
  for (const p of l.players.values()) {
    if (!p.alive || !p.mineTarget) continue;
    const a = l.world.asteroids.get(p.mineTarget);
    if (!a || a.dead || a.type === 'volatile' || dist(p, a) > p.mineRange + astRadius(a) + 10) { p.mineTarget = 0; continue; }
    const free = p.cap - p.cargo.units;
    if (free <= 0.01) continue;
    const mult = z && Math.hypot(a.x - z.x, a.y - z.y) < z.r ? 2 : 1;
    const take = Math.min(p.mineRate * ORE[a.type].mine * a.mineMul * DT, a.amount);
    const gained = Math.min(take * mult, free);
    a.amount -= gained / mult;
    p.cargo.units += gained; p.cargo.value += gained * a.value; p.cargo.ti = Math.max(p.cargo.ti, a.ti);
    p.mined += gained;
    l.astMined.add(a.id);
    if (a.amount <= 0.01) depleteAsteroid(l, a);
  }

  // catch-up: players (or the team) behind earn more per delivery
  if (l.tick % 20 === 1) {
    if (l.mode === 'team') {
      const ts = [0, 0];
      for (const p of l.players.values()) ts[p.teamIdx] += p.score;
      for (const p of l.players.values()) p.catchup = ts[p.teamIdx] < ts[1 - p.teamIdx] - 100 ? 1 + CATCHUP_MAX / 2 : 1;
    } else {
      const ranked = [...l.players.values()].sort((a, b) => b.score - a.score), n = ranked.length;
      ranked.forEach((p, i) => { p.catchup = n > 1 && ranked[0].score > 0 ? 1 + CATCHUP_MAX * i / (n - 1) : 1; });
    }
  }
  // bases: docking, deposits, repairs, turrets
  const golden = activeEvent(l, 'golden'), rush = activeEvent(l, 'rush');
  for (const p of l.players.values()) p.dock = false;
  for (const b of l.bases.values()) {
    if (l.mode === 'gun') break; // Gun Game: bases are only where you appear (no banking, repairs or turrets)
    b.alarm = 0;
    let target = null, best = 0;
    for (const p of l.players.values()) {
      if (!p.alive) { b.intr.delete(p.id); continue; }
      const d = dist(p, b);
      if (p.team === b.team) {
        if (d < b.r) {
          p.dock = true;
          if (p.cargo.units > 0.5) {
            const v = p.cargo.value;
            const fd = l.fdId === p.id ? 1.5 : 1; // banking the final delivery pays extra
            const pts = v * (golden ? 2 : 1) * (rush ? 1.5 : 1) * p.catchup * fd, cash = v * (rush ? 1.5 : 1) * p.catchup * (l.cashMul || 1);
            if (fd > 1) { l.fx.push(['m', 'fdBanked', { name: p.name, pts: Math.round(pts) }]); l.fdId = 0; }
            p.score += pts; p.cash += cash;
            l.fx.push(['d', Math.round(p.x), Math.round(p.y), Math.round(pts), p.id]);
            p.cargo = { units: 0, value: 0, ti: 0 };
          }
          if (p.hull < p.maxHull) p.hull = Math.min(p.maxHull, p.hull + p.maxHull * 0.4 * DT); // never trims underdog hull
        }
      } else if (d < b.r * 1.35 && p.prot <= 0) {
        const t = (b.intr.get(p.id) || 0) + DT;
        b.intr.set(p.id, t);
        if (t > 1) b.alarm = 1;
        if (t > TURRET.warnS && t > best) { best = t; target = p; }
      } else b.intr.delete(p.id);
    }
    b.turretCd -= DT;
    if (target && b.turretCd <= 0) {
      b.turretCd = l.mode === 'team' ? TURRET.cdTeam : TURRET.cdSolo;
      const d = dist(b, target), tt = d / TURRET.speed;
      const tx = target.x + target.vx * tt, ty = target.y + target.vy * tt;
      const a = Math.atan2(ty - b.y, tx - b.x);
      addProj(l, { kind: 't', owner: 0, team: b.team, x: b.x, y: b.y, vx: Math.cos(a) * TURRET.speed, vy: Math.sin(a) * TURRET.speed, life: 2.5, dmg: TURRET.dmg, r: 8 });
    }
  }

  // loot
  const keep = [];
  for (const c of l.loot) {
    const k = Math.pow(0.3, DT);
    c.vx *= k; c.vy *= k;
    if (bh) {
      const dx = bh.x - c.x, dy = bh.y - c.y, d = Math.hypot(dx, dy);
      if (d < bh.r && d > 1) { c.vx += dx / d * 120 * DT; c.vy += dy / d * 120 * DT; }
      if (d < 60) continue;
    }
    c.x += c.vx * DT; c.y += c.vy * DT;
    for (const k of l.rocks) {
      const ox = c.x - k.x, oy = c.y - k.y, dd = Math.hypot(ox, oy);
      if (dd < k.r + 6 && dd > 0.001) { c.x = k.x + ox / dd * (k.r + 6); c.y = k.y + oy / dd * (k.r + 6); }
    }
    if (l.t > c.expire) continue;
    for (const p of l.players.values()) {
      if (!p.alive || c.units < 0.01) continue;
      if (c.claimTeam && c.claimTeam !== p.team && l.t < c.claimUntil) continue;
      const free = p.cap - p.cargo.units;
      if (free < 0.5 || dist(p, c) > 45) continue;
      const take = Math.min(c.units, free), frac = take / c.units, val = c.value * frac;
      p.cargo.units += take; p.cargo.value += val; p.cargo.ti = Math.max(p.cargo.ti, c.ti);
      if (c.from !== 'npc' && c.from !== p.team) p.stolen += val;
      c.units -= take; c.value -= val;
    }
    if (c.units >= 0.5) keep.push(c);
  }
  l.loot = keep;

  // shields, timers
  for (const p of l.players.values()) {
    if (!p.alive) continue;
    p.prot = Math.max(0, p.prot - DT);
    if (!p.bot && !p.ws) p.prot = Math.max(p.prot, 1); // dropped: shields up until they rejoin
    rebuildDrones(p);
    if (p.shieldDelay > 0) p.shieldDelay -= DT;
    else if (p.dis <= 0) p.shield = Math.min(p.maxShield, p.shield + p.shRegen * DT);
  }
  // asteroid respawns
  for (const a of l.world.asteroids.values()) if (a.dead && !a.event && l.t >= a.respawnAt) respawnAsteroid(l, a);

  if (l.party && typeof statsTick === 'function') statsTick(l);
  if (l.t >= l.dur || l.gunWinner) endMatch(l);
  else if (!quiet) sendSnapshots(l);
}

function endMatch(l) {
  const list = [...l.players.values()].sort((a, b) => (b.id === l.gunWinner) - (a.id === l.gunWinner) || b.score - a.score || b.kills - a.kills);
  const ts = [0, 0];
  for (const p of list) ts[p.teamIdx] += p.score;
  let winner;
  if (l.mode === 'team') winner = ts[0] === ts[1] ? 'Draw' : TEAM_NAMES[ts[0] > ts[1] ? 0 : 1];
  else winner = list[0] ? list[0].name : '';
  const top = key => { // [name, number]; the phone writes the words around it (STRINGS.awards)
    const p = list.slice().sort((a, b) => b[key] - a[key])[0];
    return p && p[key] > 0 ? [p.name, Math.round(p[key])] : ['-', null];
  };
  const surv = list.filter(p => p.score > 0).sort((a, b) => a.deaths - b.deaths || b.score - a.score)[0];
  l.results = {
    mode: l.mode, winner,
    teams: l.mode === 'team' ? ts.map(Math.round) : null,
    standings: list.map(p => [p.id, p.name, p.color, p.teamIdx, Math.round(p.score), p.kills, p.deaths, p.bot ? 1 : 0, Math.round(p.mined)]),
    awards: [
      ['topMiner', ...top('mined')],
      ['pirate', ...top('stolen')],
      ['survivor', surv ? surv.name : '-', surv ? surv.deaths : null],
    ],
  };
  if (l.party && typeof statsEnd === 'function') l.results.tv = statsEnd(l);
  flushViewers(l); // the last blow of the match still reaches the TV
  l.state = 'ended'; l.endedAt = Date.now(); l.soon = 0;
  l.proj = []; l.loot = []; l.decoys = []; l.pickups = [];
  broadcastLobby(l);
}

// 20 ticks a second by the clock, not by the timer: on a slow shared CPU the timer runs late, and the game would
// run slow. Missed ticks are made up (3 at most per turn), and only the newest one is sent to the phones.
const TICK_MS = 1000 / TICK_HZ / SIM_SPEED;
let tickDue = performance.now() + TICK_MS;
setInterval(() => {
  const now = performance.now();
  let n = 0;
  while (n < 3 && now >= tickDue - TICK_MS * 0.3) { tickDue += TICK_MS; n++; }
  if (now - tickDue > 500) tickDue = now; // a long freeze: don't replay it
  for (let i = 0; i < n; i++) for (const l of lobbies.values()) {
    if (l.state !== 'playing') continue;
    try { tickMatch(l, i < n - 1); } catch (e) { console.error('tick error', e); }
  }
}, TICK_MS);
setInterval(() => { for (const ws of wss.clients) ws.msgs = 0; }, 1000);
setInterval(() => { // players who did not come back in time are removed
  const now = Date.now();
  for (const l of lobbies.values()) {
    for (const p of [...l.players.values()]) {
      if (p.bot || p.ws || !p.awayAt) continue;
      if (now - p.awayAt > SEAT_MS) removePlayer(l, p);
      else if (now - p.awayAt > REJOIN_MS && l.state === 'playing' && !p.parked) parkShip(l, p);
    }
    if (l.viewers && l.viewers.size) try { tvTimers(l, now); } catch (e) { console.error('tv timer error', e); }
  }
}, 1000);
setInterval(() => {
  const now = Date.now();
  for (const [code, l] of lobbies) if (humans(l).length === 0 && !viewers(l).length && l.emptySince && now - l.emptySince > 60000) lobbies.delete(code);
}, 10000);
setInterval(() => {
  for (const ws of wss.clients) {
    if (!ws.isAlive) { ws.terminate(); continue; }
    ws.isAlive = false;
    try { ws.ping(); } catch (e) { /* ignore */ }
  }
}, 25000);

// Render stops the old server on every deploy or restart: tell the phones, so they don't wait for a match that is gone
process.once('SIGTERM', () => {
  for (const ws of wss.clients) { send(ws, { t: 'bye' }); try { ws.close(1012); } catch (e) { /* ignore */ } }
  setTimeout(() => process.exit(0), 300);
});

server.listen(PORT, () => console.log(`Asteroid Arena running on port ${PORT}`));
