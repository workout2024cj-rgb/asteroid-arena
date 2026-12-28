// ---------- Bots ----------
const BOT_SKILL = [
  { err: 0.44, react: 0.7, chase: 450, lead: false },
  { err: 0.21, react: 0.4, chase: 750, lead: false },
  { err: 0.09, react: 0.2, chase: 1100, lead: true },
];
function botWishlist(diff) {
  const core = ['cargo', 'mining', 'engines', 'shields', 'cargo', 'dmg', 'mining', 'hull', 'sys', 'shields', 'cargo', 'engines', 'dmg', 'mining', 'hull', 'sys'];
  const list = core.slice();
  if (diff === 2) { list.splice(3, 0, 'w:' + pick(['missiles', 'drones', 'chain', 'gravity', 'ricochet', 'harpoon'])); list.splice(10, 0, 'w:' + pick(['laser', 'scatter', 'sniper', 'mines'])); }
  if (diff === 1) list.splice(5, 0, 'w:' + pick(['scatter', 'drones', 'chain', 'ricochet', 'harpoon']));
  return list;
}
function bestAsteroid(l, p, near) {
  const bh = activeEvent(l, 'blackhole');
  let best = null, bestScore = -1;
  for (const a of l.world.asteroids.values()) {
    if (a.dead || a.amount < 2 || a.type === 'volatile') continue;
    if (p.diff === 0 && a.ti > 1) continue;
    if (bh && Math.hypot(a.x - bh.x, a.y - bh.y) < 200) continue;
    let enemyBase = false;
    for (const b of l.bases.values()) if (b.team !== p.team && Math.hypot(b.x - a.x, b.y - a.y) < b.r * 2.5) enemyBase = true;
    if (enemyBase) continue;
    const ox = near ? near.x : p.x, oy = near ? near.y : p.y;
    const d = Math.hypot(a.x - ox, a.y - oy);
    let s = a.value / (d + 400);
    const z = activeEvent(l, 'ore2x');
    if (z && Math.hypot(a.x - z.x, a.y - z.y) < z.r) s *= 2;
    if (s > bestScore) { bestScore = s; best = a; }
  }
  return best;
}
// The range each bot likes to fight at, per weapon
const BOT_RANGE = { laser: 200, scatter: 200, pulse: 360, missiles: 450, ion: 480, sniper: 700, drones: 170, chain: 280, gravity: 380, mines: 30, ricochet: 330, harpoon: 380 };
// With only one person in the match (practice), do not let every bot jump them at once
function dogpile(l, p, q) {
  if (q.bot) return false;
  let others = 0, humans = 0;
  for (const o of l.players.values()) {
    if (!o.bot) humans++;
    else if (o !== p && o.alive && o.ai.goal === 'fight' && o.ai.tgt === q.id) others++;
  }
  return humans === 1 && others >= (p.diff === 2 ? 2 : 1);
}
// Now and then a nearby bot robs a base whose owner is far from home
function botRaid(l, p) {
  if (l.t < 90 || l.t < (p.ai.raidAt || 0) && p.ai.goal !== 'raid') return null;
  for (const b of l.bases.values()) {
    if (b.team === p.team || dist(p, b) > 900 || l.t - (b.robbedAt === undefined ? -999 : b.robbedAt) < HEIST.again) continue;
    if ([...l.players.values()].some(q => q.team === b.team && q.alive && dist(q, b) < 1100)) continue;
    if (p.ai.goal !== 'raid') { p.ai.raidAt = l.t + 60; if (Math.random() > 0.35) return null; }
    return b;
  }
  return null;
}
function chooseGoal(l, p) {
  const ai = p.ai, sk = BOT_SKILL[p.diff];
  const hullF = p.hull / p.maxHull, cargoF = p.cargo.units / p.cap;
  let nearest = null, nd = Infinity;
  for (const q of l.players.values()) {
    if (!enemyOf(p.team, q)) continue;
    const d = dist(p, q);
    if (d < nd) { nd = d; nearest = q; }
  }
  if (l.mode === 'gun') { // Gun Game: nothing to do but hunt
    ai.flee = false;
    if (nearest) { ai.goal = 'fight'; ai.tgt = nearest.id; } else ai.goal = 'home';
    return;
  }
  // badly hurt with someone close: run home
  const hpF = (p.hull + p.shield) / (p.maxHull + p.maxShield);
  if (nd < 500 && (hullF < 0.3 || (p.diff >= 1 && hpF < 0.3))) { ai.goal = 'home'; ai.flee = true; return; }
  ai.flee = false;
  const attacker = l.players.get(p.lastHitBy);
  if (attacker && attacker.alive && l.t - p.lastHitAt < 3 && dist(p, attacker) < sk.chase) { ai.goal = 'fight'; ai.tgt = attacker.id; return; }
  if (p.diff >= 1) {
    const harp = p.weapon === 'harpoon'; // pirates go looking for full holds
    const team = l.mode === 'team'; // teams start far apart, so they go looking for each other
    const huntR = team ? 1400 : harp ? 700 : p.diff === 2 ? 650 : 350, huntF = team ? 0.15 : harp ? 0.4 : p.diff === 2 ? 0.55 : 0.6;
    for (const q of l.players.values()) {
      if (!enemyOf(p.team, q) || q.prot > 0 || dogpile(l, p, q)) continue;
      if (dist(p, q) < huntR && q.cargo.units / q.cap > huntF) { ai.goal = 'fight'; ai.tgt = q.id; return; }
    }
    const big = l.freighter && l.freighter.kind === 'boss';
    if (l.freighter && dist(p, l.freighter) < (big ? 2600 : 1300) && (!big || hullF > 0.3)) { ai.goal = 'fight'; ai.tgt = -1; return; }
  }
  ai.hunt = false;
  if (p.diff >= 1 && l.t > l.dur - l.fin && (l.dur > 360 ? p.id % 5 < 2 : p.id % 3 === 0) && cargoF < 0.55 && hullF > 0.4) { // finale: go after whoever is worth it
    let prey = null, worth = 0;
    for (const q of l.players.values()) {
      if (!enemyOf(p.team, q) || q.prot > 0 || dogpile(l, p, q)) continue;
      const w = (q.cargo.units / q.cap * 2 + (q.score >= p.score ? 1 : 0.4)) / (500 + dist(p, q));
      if (w > worth) { worth = w; prey = q; }
    }
    if (prey) { ai.goal = 'fight'; ai.tgt = prey.id; ai.hunt = true; return; }
  }
  const raid = p.diff >= 1 && hullF > 0.6 && botRaid(l, p);
  if (raid) { ai.goal = 'raid'; ai.tgt = raid.key; return; }
  if (p.cap - p.cargo.units > 5) {
    let bl = null, bd = 600;
    for (const c of l.loot) {
      if (c.claimTeam && c.claimTeam !== p.team && l.t < c.claimUntil) continue;
      const d = dist(p, c);
      if (d < bd) { bd = d; bl = c; }
    }
    if (bl) { ai.goal = 'loot'; ai.tgt = bl.id; return; }
  }
  const supply = p.diff >= 1 && l.events.find(e => e.type === 'supply' && e.state !== 'done');
  if (supply && dist(p, supply) < (p.diff === 2 ? 1800 : 1000) && hullF > 0.5) { ai.goal = 'supply'; ai.tgt = supply.id; return; }
  let item = null, itemD = 600;
  for (const k of l.pickups) {
    const useful = k.kind === 'bubble' ? !p.bub : p.decoys < DECOY.max;
    if (useful && dist(p, k) < itemD) { itemD = dist(p, k); item = k; }
  }
  if (item) { ai.goal = 'item'; ai.tgt = item.id; return; }
  const bonus = activeEvent(l, 'rush') || activeEvent(l, 'golden');
  if (cargoF >= 0.85 || (bonus && cargoF > 0.4)) { ai.goal = 'home'; return; }
  let near = null;
  if (p.diff >= 1) {
    const ev = l.events.find(e => e.state !== 'done' && ['ore2x', 'shower', 'giant'].includes(e.type));
    if (ev && dist(p, ev) < 1500) near = ev;
  }
  const a = bestAsteroid(l, p, near);
  if (a) { ai.goal = 'mine'; ai.tgt = a.id; } else { ai.goal = 'home'; }
}
function steer(p, tx, ty, stop, inp) {
  const dx = tx - p.x, dy = ty - p.y, d = Math.hypot(dx, dy);
  if (d > stop) {
    const k = Math.min(1, (d - stop) / 160 + 0.25);
    inp.mx = dx / d * k; inp.my = dy / d * k;
  } else {
    const sp = Math.hypot(p.vx, p.vy);
    if (sp > 20) { inp.mx = -p.vx / sp * Math.min(1, sp / 150); inp.my = -p.vy / sp * Math.min(1, sp / 150); }
  }
  return d;
}
// Sniper bots hold until their chosen charge and a clear line, then let go (which fires).
function botSniper(l, p, tg, d, inp) {
  const ai = p.ai, sk = BOT_SKILL[p.diff], clear = lineClear(l, p.x, p.y, tg.x, tg.y);
  // they aim at where you were a moment ago, flying on straight: a late swerve or boost beats them
  if (ai.seenOf !== tg) { ai.seenOf = tg; ai.seen = []; }
  const seen = ai.seen;
  seen.push([tg.x, tg.y, tg.vx || 0, tg.vy || 0]); if (seen.length > [8, 7, 5][p.diff]) seen.shift();
  if (p.charge <= 0) {
    ai.want = [rand(0.4, 0.8), rand(0.6, 1), 1][p.diff]; ai.holdT = 0; ai.steadyT = rand(0.05, 0.45); ai.err = rand(-sk.err, sk.err) * 0.85;
    // good bots let go early when a part charge is already enough to finish the target off
    const w = WEAPONS.sniper, need = ((tg.hull + tg.shield) / p.dmgMul - w.minDmg) / (w.maxDmg - w.minDmg);
    if (p.diff >= 1 && need < 0.9 && !tg.bub) ai.want = Math.max(w.minCharge + 0.1, Math.pow(Math.max(0, need), 2 / 3) + 0.05);
    if (p.fireCd > 0 || d > WEAPONS.sniper.range * 0.95 || !clear) { inp.ax *= 0.5; inp.ay *= 0.5; return; }
  }
  // the line settles onto the target while the charge builds
  const s = seen[0], t = seen.length * DT, a = Math.atan2(s[1] + s[3] * t - p.y, s[0] + s[2] * t - p.x) + ai.err * (2 - p.charge);
  ai.aimX = inp.ax = Math.cos(a); ai.aimY = inp.ay = Math.sin(a);
  if (p.charge >= ai.want - 0.001) {
    ai.holdT += DT;
    if ((clear && ai.holdT > ai.steadyT) || ai.holdT > 2) { inp.ax = 0; inp.ay = 0; }
  }
}
// Step out of the way of an enemy's charging sniper laser (easy bots do not notice it)
function dodgeSniper(l, p, inp) {
  if (p.diff < 1) return;
  const ai = p.ai, noticed = ai.aimedT || 0; ai.aimedT = 0;
  for (const q of l.players.values()) {
    if (!q.alive || q.team === p.team || q.weapon !== 'sniper' || q.charge < (p.diff === 2 ? 0.45 : 0.65)) continue;
    const a = q.holdAim, dx = Math.cos(a), dy = Math.sin(a), rx = p.x - q.x, ry = p.y - q.y;
    const fwd = rx * dx + ry * dy, side = ry * dx - rx * dy;
    if (fwd < 0 || fwd > WEAPONS.sniper.range || Math.abs(side) > 75) continue;
    ai.aimedT = noticed + DT;
    if (ai.aimedT < (p.diff === 2 ? 0.25 : 0.45)) return; // needs a moment to react, like a person
    const s = side >= 0 ? 1 : -1;
    inp.mx = -dy * s; inp.my = dx * s;
    if (q.charge > 0.75) inp.b = 1;
    return;
  }
}
// Mine layers drop them when someone is on their tail, and leave them on loot and around their base
function botMines(l, p, inp) {
  const other = p.slots[1] === null ? null : p.slots[1 - p.active];
  if (p.weapon !== 'mines' && other !== 'mines') return;
  let foe = null, fd = 900;
  for (const q of l.players.values()) if (enemyOf(p.team, q) && dist(p, q) < fd) { fd = dist(p, q); foe = q; }
  if (!foe) return;
  // chased = someone close who is behind the way we are flying
  const chased = fd < 500 && Math.hypot(p.vx, p.vy) > 80 && (foe.x - p.x) * p.vx + (foe.y - p.y) * p.vy < 0;
  if (p.weapon !== 'mines') { if (chased && l.t - p.lastHitAt < 1.5) swapWeapon(p); return; }
  const base = l.bases.get(p.team);
  const guard = (base && dist(p, base) < base.r + 120) || l.loot.some(c => Math.abs(c.x - p.x) < 130 && Math.abs(c.y - p.y) < 130);
  if ((chased || guard || fd < 260) && Math.hypot(inp.ax, inp.ay) < 0.7) { inp.ax = 1; inp.ay = 0; }
}
// Steer clear of enemy mines (easy bots blunder into them)
function avoidMines(l, p, inp) {
  if (p.diff < 1) return;
  const near = p.diff === 2 ? 150 : 115;
  for (const b of l.proj) {
    if (b.kind !== 'n' || b.team === p.team || Math.abs(b.x - p.x) > near || Math.abs(b.y - p.y) > near) continue;
    const dx = p.x - b.x, dy = p.y - b.y, d = Math.hypot(dx, dy) || 1;
    if (d > near) continue;
    inp.mx = dx / d; inp.my = dy / d;
    if (b.fuse > 0 && p.diff === 2) inp.b = 1;
    return;
  }
}
function botThink(l, p) {
  const ai = p.ai, sk = BOT_SKILL[p.diff];
  const inp = { mx: 0, my: 0, ax: 0, ay: 0, b: 0 };
  ai.think -= DT;
  if (ai.think <= 0) { ai.think = 0.5; chooseGoal(l, p); }
  if (ai.goal !== 'mine' && p.mineTarget) p.mineTarget = 0;

  if (ai.goal === 'mine') {
    const a = l.world.asteroids.get(ai.tgt);
    if (!a || a.dead) { ai.think = 0; }
    else {
      const rr = astRadius(a), d = dist(p, a);
      if (d < p.mineRange + rr - 10) { p.mineTarget = a.id; steer(p, p.x, p.y, 999, inp); }
      else steer(p, a.x, a.y, p.mineRange * 0.6 + rr, inp);
      if (p.cargo.units >= p.cap - 0.5) ai.think = 0;
    }
  } else if (ai.goal === 'home') {
    const b = l.bases.get(p.team);
    if (b) steer(p, b.x, b.y, 10, inp);
    if (ai.flee) inp.b = 1;
  } else if (ai.goal === 'loot') {
    const c = l.loot.find(o => o.id === ai.tgt);
    if (!c) ai.think = 0; else steer(p, c.x, c.y, 0, inp);
  } else if (ai.goal === 'raid') {
    const b = l.bases.get(ai.tgt);
    if (!b) ai.think = 0; else steer(p, b.x, b.y, b.r * 0.4, inp);
  } else if (ai.goal === 'item') {
    const k = l.pickups.find(o => o.id === ai.tgt);
    if (!k || k.taken) ai.think = 0; else steer(p, k.x, k.y, 0, inp);
  } else if (ai.goal === 'supply') {
    const e = l.events.find(o => o.id === ai.tgt && o.state !== 'done');
    if (!e) ai.think = 0;
    else {
      steer(p, e.x, e.y, e.r * 0.4, inp);
      // shoot whoever contests the pod
      let foe = null, fd = 500;
      for (const q of l.players.values()) if (enemyOf(p.team, q) && q.prot <= 0 && dist(p, q) < fd) { fd = dist(p, q); foe = q; }
      if (foe) { const a = Math.atan2(foe.y - p.y, foe.x - p.x) + rand(-sk.err, sk.err); inp.ax = Math.cos(a); inp.ay = Math.sin(a); if (p.weapon === 'sniper') botSniper(l, p, foe, fd, inp); }
    }
  } else if (ai.goal === 'fight') {
    const tg = ai.tgt === -1 ? l.freighter : l.players.get(ai.tgt);
    if (!tg || (ai.tgt !== -1 && !tg.alive)) { ai.think = 0; }
    else {
      const d = dist(p, tg);
      if (d > sk.chase * 1.3 && ai.tgt !== -1 && l.mode !== 'gun' && !ai.hunt) ai.think = 0;
      // carrying two weapons: use the one that suits the distance (not mid sniper charge)
      ai.swapCd = (ai.swapCd || 0) - DT;
      if (p.diff >= 1 && p.slots[1] && ai.swapCd <= 0 && !(p.weapon === 'sniper' && p.charge > 0)) {
        const other = p.slots[1 - p.active];
        if (Math.abs(BOT_RANGE[other] - d) + 80 < Math.abs(BOT_RANGE[p.weapon] - d)) { swapWeapon(p); ai.swapCd = 2.5; }
      }
      let want = BOT_RANGE[p.weapon];
      if (p.weapon === 'mines') { // rush in past them, then run so they chase you across the mines
        ai.minePhase = ((ai.minePhase || 0) + DT) % 4;
        want = ai.minePhase < 1.5 ? 30 : 420;
      }
      if (ai.tgt === -1) want += 90; // the freighter and the mothership are wide
      const dx = (tg.x - p.x) / (d || 1), dy = (tg.y - p.y) / (d || 1);
      ai.strafeT -= DT;
      if (ai.strafeT <= 0) { ai.strafeT = rand(1.5, 3); ai.strafe = Math.random() < 0.5 ? -1 : 1; }
      let fwd = d > want + 60 ? 1 : d < want - 60 ? -0.7 : 0;
      inp.mx = dx * fwd - dy * ai.strafe * 0.6; inp.my = dy * fwd + dx * ai.strafe * 0.6;
      if (p.diff >= 1 && d > 500 && p.en > 0.35) inp.b = 1;
      for (const b of l.bases.values()) {
        if (l.mode !== 'gun' && b.team !== p.team && Math.hypot(b.x - p.x, b.y - p.y) < b.r * 1.7) { ai.goal = 'home'; ai.think = 2; }
      }
      ai.react -= DT;
      if (ai.react <= 0) {
        ai.react = sk.react;
        let tx = tg.x, ty = tg.y;
        if (sk.lead) {
          const bs = (WEAPONS[p.weapon].speed || 2000) * p.pspdMul, tt = d / bs;
          tx += (tg.vx || 0) * tt; ty += (tg.vy || 0) * tt;
        }
        const ang = Math.atan2(ty - p.y, tx - p.x) + rand(-sk.err, sk.err);
        ai.aimX = Math.cos(ang); ai.aimY = Math.sin(ang);
      }
      const range = WEAPONS[p.weapon].range;
      inp.ax = ai.aimX; inp.ay = ai.aimY;
      if (p.weapon === 'sniper') botSniper(l, p, tg, d, inp);
      else if (p.weapon === 'mines') { if (d > 480) { inp.ax *= 0.5; inp.ay *= 0.5; } } // lay them while weaving close
      else if (d > range * 1.05) { inp.ax *= 0.5; inp.ay *= 0.5; }
    }
  }
  ai.decoyCd = (ai.decoyCd || 0) - DT;
  if (p.decoys > 0 && ai.decoyCd <= 0 && (ai.flee || (l.t - p.lastHitAt < 1 && p.hull / p.maxHull < 0.5))) {
    p.decoys--; ai.decoyCd = 5; spawnDecoy(l, p);
  }
  for (const e of l.events) {
    if (e.type !== 'meteor' || !e.meteors) continue;
    for (const m of e.meteors) {
      const dx = p.x - m.x, dy = p.y - m.y, d = Math.hypot(dx, dy);
      if (m.t < 1 && d < METEOR.radius + 30 && d > 1) { inp.mx = dx / d; inp.my = dy / d; break; }
    }
  }
  const bh = activeEvent(l, 'blackhole');
  if (bh) {
    const d = Math.hypot(p.x - bh.x, p.y - bh.y);
    if (d < 330) { inp.mx = (p.x - bh.x) / d; inp.my = (p.y - bh.y) / d; if (d < 200) inp.b = 1; }
  }
  dodgeSniper(l, p, inp);
  avoidMines(l, p, inp);
  botMines(l, p, inp);
  // items: warp home with a fat hold when far away and left alone
  if (p.wh && !(p.wt > 0) && p.cargo.units > p.cap * 0.7 && l.t - p.lastHitAt > 2) { const b = l.bases.get(p.team); if (b && dist(p, b) > 1100) startWarp(l, p); }
  if (p.wt > 0) { inp.mx = 0; inp.my = 0; inp.b = 0; }
  // unstick
  const thrust = Math.hypot(inp.mx, inp.my), sp = Math.hypot(p.vx, p.vy);
  if (ai.jitterT > 0) { ai.jitterT -= DT; inp.mx = ai.jx; inp.my = ai.jy; }
  else if (thrust > 0.5 && sp < 30) {
    ai.stuckT += DT;
    if (ai.stuckT > 1) { ai.stuckT = 0; ai.jitterT = 0.8; const a = Math.random() * Math.PI * 2; ai.jx = Math.cos(a); ai.jy = Math.sin(a); }
  } else ai.stuckT = 0;
  if (p.dock) {
    ai.shopT -= DT;
    if (ai.shopT <= 0) { ai.shopT = 0.6; botShop(l, p); }
  }
  if (p.diff === 0) { inp.mx *= 0.75; inp.my *= 0.75; } // easy bots dawdle, so a new player can keep up
  inp.mx = r2(Math.max(-1, Math.min(1, inp.mx))); inp.my = r2(Math.max(-1, Math.min(1, inp.my)));
  inp.ax = r2(inp.ax); inp.ay = r2(inp.ay);
  return inp;
}
function botShop(l, p) {
  if (p.diff >= 1 && !p.ins && p.cash >= INSURANCE.price + 900) buyInsurance(p);
  if (p.diff === 2 && !p.wh && p.cash >= WARP.price + 1500) buyWarp(p);
  // medium and hard bots top up a bubble shield when they can spare the cash
  if (p.diff >= 1 && !p.bub && l.t >= (p.ai.bubbleAt || 0) && p.cash >= BUBBLE.price + (p.diff === 2 ? 500 : 900) && buyBubble(p)) p.ai.bubbleAt = l.t + 90;
  if (!p.ai.wish) p.ai.wish = botWishlist(p.diff);
  const next = p.ai.wish[0];
  if (!next) return;
  const ok = next.startsWith('w:') ? buyWeapon(p, next.slice(2)) : buyUpgrade(p, next);
  if (ok || (next.startsWith('w:') ? p.owned.has(next.slice(2)) : p.upg[next] >= 5)) p.ai.wish.shift();
}

