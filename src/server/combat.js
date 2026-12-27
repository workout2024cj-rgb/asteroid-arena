// ---------- Combat ----------
function damage(l, v, amt, att, opts = {}) {
  if (v.decoy) { // decoys show hit markers like a real ship, then pop
    if (att && att.ws) l.fx.push(['hm', att.id, Math.round(v.x), Math.round(v.y), r1(amt), 1]);
    v.hp -= amt;
    if (v.hp <= 0) popDecoy(l, v);
    return;
  }
  if (!v.alive || v.prot > 0) return;
  // Bubble shield: eats one hit from a weapon or turret. Black hole and meteors go straight through it.
  if (!opts.hullOnly && (att || opts.w)) {
    if (v.popT > l.t && v.popT - l.t <= BUBBLE.grace) return;
    if (v.bub) {
      v.bub = 0; v.popT = l.t + BUBBLE.grace;
      if (att && att.id !== v.id) { v.lastHitBy = att.id; v.lastHitAt = l.t; v.lastHitW = opts.w; }
      l.fx.push(['bp', Math.round(v.x), Math.round(v.y), v.id, att ? att.id : 0]);
      return;
    }
  }
  if (att && att.underdog && UNDERDOG[att.underdog]) amt *= UNDERDOG[att.underdog].dmg;
  if (l.twist === 'glass') amt *= TWIST.glassDmg;
  if (opts.kill && !v.decoy) amt = v.shield + v.hull + 1; // full sniper charge
  if (opts.ion) { v.shield = Math.max(0, v.shield - opts.ion.drain); v.dis = Math.max(v.dis, opts.ion.dis); }
  let rest = amt;
  if (!opts.hullOnly && v.shield > 0) { const s = Math.min(v.shield, rest); v.shield -= s; rest -= s; }
  if (rest > 0) v.hull -= rest;
  if (!opts.hullOnly) {
    v.shieldDelay = SHIELD_DELAY_S;
    if (v.shield <= 0 && v.mineTarget) v.mineTarget = 0;
  }
  if (att && att.id !== v.id) {
    v.lastHitBy = att.id; v.lastHitAt = l.t; v.lastHitW = opts.w;
    if (att.ws) l.fx.push(['hm', att.id, Math.round(v.x), Math.round(v.y), r1(amt), rest > 0 ? 1 : 0]);
  }
  if (v.hull <= 0) { v.cause = opts.w; killPlayer(l, v, att); }
}
function dropLoot(l, x, y, units, value, ti, claimTeam, fromTeam, pieces, opts = {}) {
  if (units < 0.5) return;
  const n = pieces || Math.max(1, Math.min(6, Math.ceil(units / 12)));
  for (let i = 0; i < n; i++) {
    const a = Math.random() * Math.PI * 2, s = opts.speed ? rand(opts.speed[0], opts.speed[1]) : rand(40, 100);
    l.loot.push({
      id: l.nextId++, x: x + Math.cos(a) * 10, y: y + Math.sin(a) * 10, vx: Math.cos(a) * s, vy: Math.sin(a) * s,
      units: units / n, value: value / n, ti, claimTeam, claimUntil: claimTeam ? l.t + LOOT_CLAIM_S : 0,
      expire: l.t + LOOT_LIFE_S, from: fromTeam, crate: !!opts.crate,
    });
  }
}
function killPlayer(l, v, k) {
  if (!v.alive) return;
  if ((!k || k === v) && v.lastHitBy && l.t - v.lastHitAt < 4) k = l.players.get(v.lastHitBy) || null;
  if (k === v) k = null;
  v.alive = false; v.hull = 0; v.shield = 0; v.streak = 0;
  if (k) { v.dryDeaths = (v.dryDeaths || 0) + 1; v.revengeOn = k.id; } // revenge target = who killed you last
  v.respawnAt = l.t + RESPAWN_S; v.deaths++;
  v.mineTarget = 0; v.beamLen = 0; v.dock = false; v.charge = 0; v.bub = 0; v.oc = 0; setSlow(v, 0); unhook(l, v, 0);
  v.killerId = k ? k.id : 0;
  dropLoot(l, v.x, v.y, v.cargo.units, v.cargo.value, v.cargo.ti, k ? k.team : null, v.team);
  v.cargo = { units: 0, value: 0, ti: 0 };
  l.fx.push(['x', Math.round(v.x), Math.round(v.y), 3, -1, v.id]);
  // kill feed: which weapon did it (-2 = turret, -1 = the world)
  let wi = WEAPON_IDS.indexOf(v.cause);
  if (k && wi < 0) wi = WEAPON_IDS.indexOf(v.lastHitW);
  l.fx.push(['k', k ? k.id : 0, v.id, wi >= 0 ? wi : v.cause === 'turret' ? -2 : -1]);
  v.cause = v.lastHitW = undefined;
  if (k) {
    k.kills++;
    k.streak++;
    // Points move from victim to killer. The higher the victim ranks, the more they lose.
    const ranked = [...l.players.values()].sort((a, b) => b.score - a.score);
    const rank = ranked.indexOf(v), n = ranked.length;
    const leader = rank === 0 && v.score > 0;
    const frac = n > 1 ? KILL_LOSS_TOP - (KILL_LOSS_TOP - KILL_LOSS_LAST) * rank / (n - 1) : KILL_LOSS_TOP;
    const killerLeads = ranked[0] === k && k.score > 0; // the leader steals half as much, to stop snowballing
    const revenge = k.revengeOn === v.id;
    const bounty = leader ? leaderBounty(l) : 0; // read before points move
    const stolen = Math.min(v.score, Math.round(v.score * frac * (killerLeads ? 0.5 : 1) * (revenge ? 1 + REVENGE_STEAL : 1)));
    v.score -= stolen; k.score += stolen;
    const cash = Math.round(((leader ? bounty : KILL_BOUNTY) + (revenge ? REVENGE_CASH : 0)) * (l.cashMul || 1));
    k.cash += cash;
    if (revenge) { k.revengeOn = 0; l.fx.push(['m', 'revenge', { name: k.name, victim: v.name, cash: REVENGE_CASH }]); }
    if (k.underdog) l.fx.push(['m', 'backInFight', { name: k.name }]);
    k.dryDeaths = 0; k.underdog = 0;
    l.fx.push(['kb', k.id, v.id, cash, stolen, leader ? 1 : 0, k.streak]);
    if (leader) l.fx.push(['m', 'leaderDown', { name: k.name, victim: v.name }]);
    if (l.fdId === v.id) { k.cash += 200 * (l.cashMul || 1); l.fdId = 0; l.fx.push(['m', 'fdStopped', { name: k.name, cash: 200 }]); }
    const log = (v.grief.get(k.id) || []).filter(t => l.t - t < 120);
    log.push(l.t);
    if (log.length >= 3) { v.griefProt = true; v.grief.set(k.id, []); } else v.grief.set(k.id, log);
  }
  if (l.mode !== 'team') relocateBase(l, v);
}
function respawn(l, p) {
  spawnAtBase(l, p);
  p.alive = true; p.hull = p.maxHull; p.shield = p.maxShield;
  p.prot = SPAWN_PROT_S * (p.griefProt ? 2 : 1); p.griefProt = false;
  p.killerId = 0; p.dis = 0; p.boostT = 0; p.boostRun = 0; p.en = 1; p.bl = 0; p.bd = 0; p.queue = []; p.shieldDelay = 0; p.charge = 0; p.lockId = 0; p.hook = null; setSlow(p, 0);
  p.lastHitBy = 0; fullDrones(p);
  p.underdog = (p.dryDeaths || 0) >= 3 ? 2 : (p.dryDeaths || 0) >= 2 ? 1 : 0;
  if (p.underdog) p.hull = p.maxHull * UNDERDOG[p.underdog].hull; // extra hull (over max) until it's shot off
}
// Reward for cracking the supply drop (called by the director)
function giveSupply(l, p) {
  p.cash += SUPPLY.cash * (l.cashMul || 1); p.bub = 1; p.oc = SUPPLY.overchargeS; p.en = 1; p.bl = 0;
}
function enemyOf(team, p) { return p.alive && p.team !== team; }
// Everything that can be shot: living ships plus holo decoys
function combatants(l) {
  const out = [];
  for (const q of l.players.values()) if (q.alive) out.push(q);
  for (const d of l.decoys) out.push(d);
  return out;
}
function findTarget(l, id) {
  if (id === -1) return l.freighter;
  if (id >= DECOY_BASE) return l.decoys.find(d => d.id === id) || null;
  return l.players.get(id) || null;
}
function spawnDecoy(l, p) {
  const sp = Math.max(Math.hypot(p.vx, p.vy), 230), a = p.angle;
  const d = {
    id: DECOY_BASE + l.nextId++, decoy: true, owner: p.id, team: p.team, alive: true, prot: 0, hp: DECOY.hp, life: DECOY.life,
    x: p.x + Math.cos(a) * 6, y: p.y + Math.sin(a) * 6, vx: Math.cos(a) * sp, vy: Math.sin(a) * sp, angle: a, aim: p.aim, heading: a,
    boostT: 0, dis: 0, acc: p.acc, spd: Math.max(p.spd, sp), w: WEAPON_IDS.indexOf(p.weapon), dn: droneBits(p),
    cargo: Math.round(10 * p.cargo.units / p.cap), wob: Math.random() * 6,
  };
  l.decoys.push(d);
  // missiles chasing you get fooled by the decoy
  for (const b of l.proj) if (b.kind === 'm' && b.target === p.id && dist(b, p) < 700) b.target = d.id;
}
function popDecoy(l, d) {
  if (!d.alive) return;
  d.alive = false;
  l.fx.push(['dp', Math.round(d.x), Math.round(d.y), d.owner]);
}
function updateDecoys(l) {
  for (const d of l.decoys) {
    d.wob += DT;
    d.heading += Math.sin(d.wob * 1.7) * 0.6 * DT;
    const inp = { mx: Math.cos(d.heading), my: Math.sin(d.heading), ax: 0, ay: 0, b: 0 };
    step(d, inp, DT, l.world.walls, l.rocks);
    d.aim = d.angle;
    d.life -= DT;
    if (d.life <= 0) popDecoy(l, d);
  }
  l.decoys = l.decoys.filter(d => d.alive);
}
