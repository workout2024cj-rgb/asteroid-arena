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
  if (l.mode === 'gun' && GUN_BOOST[opts.w]) amt *= GUN_BOOST[opts.w];
  if (v.wt > 0 && !v.decoy) { v.wt = 0; l.fx.push(['wp', v.id, Math.round(v.x), Math.round(v.y), 2]); } // a hit cancels the warp
  if (opts.kill && !v.decoy) amt = v.shield + v.hull + 1; // full sniper charge
  if (opts.ion) { v.shield = Math.max(0, v.shield - opts.ion.drain); if (!(v.stallAt > l.t && v.stallAt - l.t <= opts.ion.dis + DISABLE_IMMUNE_S)) { v.dis = Math.max(v.dis, opts.ion.dis); v.stallAt = l.t + opts.ion.dis + DISABLE_IMMUNE_S; } }
  if (att && att.id !== v.id) { // who really did the work (for "third party" kills)
    const by = v.dmgBy || (v.dmgBy = {}), e = by[att.id], did = Math.min(amt, v.shield + v.hull);
    by[att.id] = [did + (e && l.t - e[1] < 10 ? e[0] : 0), l.t];
  }
  if (l.party && typeof statsHit === 'function') statsHit(att, v, Math.min(amt, opts.hullOnly ? v.hull : v.shield + v.hull), opts.w); // TV numbers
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
  const wasWanted = v.streak >= STREAK.wanted;
  // third party: in the last 10 s somebody else hurt them more than the killer did
  const by = v.dmgBy || {}, mine = k && by[k.id] ? by[k.id][0] : 0;
  v.stolenKill = k && Object.keys(by).some(id => +id !== k.id && l.t - by[id][1] < 10 && by[id][0] > mine) ? 1 : 0;
  v.dmgBy = null;
  v.alive = false; v.hull = 0; v.shield = 0; v.streak = 0;
  if (k) { v.dryDeaths = (v.dryDeaths || 0) + 1; v.revengeOn = k.id; } // revenge target = who killed you last
  v.respawnAt = l.t + (l.mode === 'gun' ? GUN_RESPAWN_S : RESPAWN_S); v.deaths++;
  v.mineTarget = 0; v.beamLen = 0; v.dock = false; v.charge = 0; v.bub = 0; v.oc = 0; setSlow(v, 0); unhook(l, v, 0);
  v.killerId = k ? k.id : 0;
  // Cargo Insurance: that share of the cargo becomes your cash, only the rest spills out
  let kept = 0;
  if (v.ins && v.cargo.units > 0.5) { kept = INSURANCE.share; v.ins = 0; v.cash += Math.round(v.cargo.value * kept); }
  v.wt = 0;
  dropLoot(l, v.x, v.y, v.cargo.units * (1 - kept), v.cargo.value * (1 - kept), v.cargo.ti, k ? k.team : null, v.team);
  v.cargo = { units: 0, value: 0, ti: 0 };
  l.fx.push(['x', Math.round(v.x), Math.round(v.y), 3, -1, v.id]);
  // kill feed: which weapon did it (-2 = turret, -1 = the world)
  let wi = WEAPON_IDS.indexOf(v.cause);
  if (k && wi < 0) wi = WEAPON_IDS.indexOf(v.lastHitW);
  l.fx.push(['k', k ? k.id : 0, v.id, wi >= 0 ? wi : v.cause === 'turret' ? -2 : -1]);
  v.cause = v.lastHitW = undefined;
  if (l.mode === 'gun') { if (k) gunKill(l, k, v); }
  else if (k) {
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
    const stolen = Math.min(v.score, Math.round(Math.max(v.score * frac, matchEconomy(l.dur).killMin) * (killerLeads ? 0.5 : 1) * (revenge ? 1 + REVENGE_STEAL : 1) * (l.t > l.dur - l.fin ? FINAL_STEAL : 1)));
    v.score -= stolen; k.score += stolen;
    const cash = Math.round(((leader ? bounty : KILL_BOUNTY) + (revenge ? REVENGE_CASH : 0)) * (l.cashMul || 1));
    k.cash += cash;
    if (revenge) { k.revengeOn = 0; l.fx.push(['m', 'revenge', { name: k.name, victim: v.name, cash: REVENGE_CASH }]); }
    if (k.underdog) l.fx.push(['m', 'backInFight', { name: k.name }]);
    k.dryDeaths = 0; k.underdog = 0;
    if (wasWanted) { k.cash += Math.round(STREAK.bounty * (l.cashMul || 1)); l.fx.push(['m', 'wantedDown', { name: k.name, victim: v.name }]); }
    if (k.streak === STREAK.fire) l.fx.push(['m', 'onFire', { name: k.name }]);
    if (k.streak === STREAK.wanted) l.fx.push(['m', 'wanted', { name: k.name, cash: STREAK.bounty }]);
    if (k.ct && k.ct[0] === 'kill2' && wi >= 0 && WEAPON_IDS[wi] === k.slots[1]) k.ct[1] = 1;
    l.fx.push(['kb', k.id, v.id, cash, stolen, leader ? 1 : 0, k.streak, v.stolenKill]);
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
  p.lastHitBy = 0; p.stallAt = 0; fullDrones(p);
  if (l.mode === 'gun') { gunSetup(l, p); p.underdog = 0; return; }
  p.underdog = (p.dryDeaths || 0) >= 3 ? 2 : (p.dryDeaths || 0) >= 2 ? 1 : 0;
  if (p.underdog) p.hull = p.maxHull * UNDERDOG[p.underdog].hull; // extra hull (over max) until it's shot off
}
// Reward for cracking the supply drop (called by the director)
function giveSupply(l, p) {
  p.cash += SUPPLY.cash * (l.cashMul || 1); p.bub = 1; p.oc = SUPPLY.overchargeS; p.en = 1; p.bl = 0;
}
// ---- Mothership attacks and reward (the director moves it) ----
function bossShot(l, f, a, speed, life) {
  if (l.proj.filter(b => b.team === 'npc').length >= 16) return;
  addProj(l, { kind: 't', owner: 0, team: 'npc', x: f.x + Math.cos(a) * f.r, y: f.y + Math.sin(a) * f.r, vx: Math.cos(a) * speed, vy: Math.sin(a) * speed, life, dmg: BOSS_ATK.dmg, r: 8 });
}
function bossTick(l, f) {
  const c = BOSS_ATK;
  if (!f.atk) { // first tick: size the hull for this match
    const k = (0.45 + 0.35 * Math.min(1.33, l.dur / 900)) * BOSS_HULL * (0.55 + 0.45 * l.players.size / 8);
    f.hull *= k; f.max *= k;
  }
  if (!f.atk) f.atk = { wait: 3, kind: 1, warn: 0, left: 0, gap: 0, angle: 0 };
  const s = f.atk;
  let near = null, nd = c.range;
  for (const q of combatants(l)) { if (q.prot > 0) continue; const d = dist(f, q); if (d < nd) { nd = d; near = q; } }
  if (s.warn > 0) {
    s.warn -= DT;
    if (s.warn > 0) return;
    if (s.kind === 1) {
      const step = Math.PI * 2 / c.ringSlots;
      for (let i = c.ringGap; i < c.ringSlots; i++) bossShot(l, f, s.angle + i * step - (c.ringGap - 1) * step / 2, c.ringSpeed, 4);
    } else { s.left = c.bursts; s.gap = 0; }
  } else if (s.left > 0) {
    s.gap -= DT;
    if (s.gap > 0) return;
    s.gap = 0.3; s.left--;
    if (near) s.angle = Math.atan2(near.y - f.y, near.x - f.x);
    for (let i = -1; i <= 1; i++) bossShot(l, f, s.angle + i * 0.16, c.volleySpeed, 2.4);
  } else if ((s.wait -= DT) <= 0 && near) {
    s.wait = c.every; s.kind = 1 - s.kind; s.warn = c.warn;
    s.angle = s.kind === 1 ? Math.random() * Math.PI * 2 : Math.atan2(near.y - f.y, near.x - f.x); // ring: where the gap is
    l.fx.push(['bw', s.kind, c.warn, r2(s.angle)]);
  }
}
function bossDown(l, f, att) {
  let total = 0;
  for (const d of f.dmg.values()) total += d;
  for (const [id, d] of f.dmg) {
    const p = l.players.get(id), share = d / (total || 1);
    if (!p || share < BOSS_PRIZE.minShare) continue;
    const pts = Math.round(BOSS_PRIZE.points * share);
    p.score += pts; p.cash += Math.round(BOSS_PRIZE.cash * share * (l.cashMul || 1));
    l.fx.push(['d', Math.round(p.x), Math.round(p.y), pts, p.id, ...(l.party ? [1] : [])]); // 1 = a prize, not a delivery (stats.js)
  }
  if (att && att.alive) { att.bub = 1; att.oc = SUPPLY.overchargeS; att.en = 1; att.bl = 0; }
}
// ---- Base robbery and contracts, run once a tick for every living ship ----
function missionTick(l, p) {
  if (p.ctWorld !== l.world) { p.ctWorld = l.world; p.ct = 0; p.ctAt = l.t + CONTRACT_FIRST_S; p.heist = null; p.ctPrev = null; }
  if (p.wt > 0) warpTick(l, p);
  if (l.mode === 'gun') return; // Gun Game: no robbery, no contracts
  heistTick(l, p);
  if (!p.bot) contractTick(l, p);
}
function heistTick(l, p) {
  let base = null;
  if (p.prot <= 0) for (const b of l.bases.values()) if (b.team !== p.team && dist(p, b) < b.r) base = b;
  if (!base || l.t - (base.robbedAt === undefined ? -999 : base.robbedAt) < HEIST.again) { p.heist = null; return; }
  const all = [...l.players.values()], owners = all.filter(q => q.team === base.team);
  if (!owners.length || owners.some(q => q.alive && dist(q, base) < base.r * 1.5)) { p.heist = null; return; }
  const victim = owners.sort((a, b) => b.score - a.score)[0];
  const sum = team => all.filter(q => q.team === team).reduce((s, q) => s + q.score, 0);
  const pts = Math.floor(victim.score * HEIST.share);
  if (pts < 1 || all.every(q => sum(q.team) >= sum(base.team))) { p.heist = null; return; } // last place is left alone
  if (!p.heist || p.heist.base !== base) p.heist = { base, t: 0 };
  if ((p.heist.t += DT) < HEIST.hold) return;
  p.heist = null; base.robbedAt = l.t;
  victim.score -= pts; p.score += pts; p.cash += Math.round(HEIST.cash * (l.cashMul || 1));
  if (p.ct && p.ct[0] === 'rob') p.ct[1] = 1;
  l.fx.push(['ht', p.id, victim.id, pts]);
}
function contractTick(l, p) {
  const prev = p.ctPrev, now = p.ctPrev = { mined: p.mined, score: p.score, cu: p.cargo.units, kills: p.kills, boss: (l.freighter && l.freighter.dmg && l.freighter.dmg.get(p.id)) || 0 };
  const c = p.ct;
  if (!c) {
    if (l.t < p.ctAt) return;
    const boss = l.freighter && l.freighter.kind === 'boss';
    const keys = ['mine', 'bank', 'kill'].concat(p.slots[1] ? ['kill2'] : [], l.t > 90 ? ['rob'] : [], boss ? ['boss', 'boss', 'boss'] : []).filter(k => k !== p.ctLast);
    const key = pick(keys);
    p.ct = [key, 0, CONTRACTS[key][0], Math.round(CONTRACTS[key][1] * (l.cashMul || 1))];
    return;
  }
  if (prev) {
    if (c[0] === 'mine') c[1] = Math.min(c[2], r1(c[1] + Math.max(0, now.mined - prev.mined)));
    else if (c[0] === 'bank' && p.dock && prev.cu > 0.5 && now.cu <= 0.5) c[1] = Math.min(c[2], Math.max(c[1], Math.round(now.score - prev.score)));
    else if (c[0] === 'kill' && now.kills > prev.kills) c[1] = 1;
    else if (c[0] === 'boss') c[1] = Math.min(c[2], Math.round(c[1] + Math.max(0, now.boss - prev.boss)));
  }
  const bossGone = c[0] === 'boss' && !(l.freighter && l.freighter.kind === 'boss');
  if (c[1] >= c[2]) { p.cash += c[3]; l.fx.push(['cd', p.id, c[0], c[3]]); }
  else if (!bossGone) return;
  p.ctLast = c[0]; p.ct = 0; p.ctAt = l.t + CONTRACT_NEXT_S;
}
// ---- Warp Home ----
function startWarp(l, p) {
  const b = l.bases.get(p.team);
  if (l.mode === 'gun' || !p.alive || !p.wh || p.wt > 0 || !b || dist(p, b) <= b.r) return false;
  p.wt = WARP.charge; p.mineTarget = 0;
  l.fx.push(['wp', p.id, Math.round(p.x), Math.round(p.y), 0]);
  return true;
}
function warpTick(l, p) {
  if ((p.wt -= DT) > 0) return;
  p.wt = 0; p.wh = 0; unhook(l, p, 0);
  spawnAtBase(l, p);
  l.fx.push(['wp', p.id, Math.round(p.x), Math.round(p.y), 1]);
}
// ---- Gun Game ----
function gunArm(p) { // hand the ship the weapon of its current step
  const w = GUN_ORDER[Math.min(p.gunStep || 0, GUN_ORDER.length - 1)];
  p.owned = new Set([w]); p.slots = [w, null]; p.active = 0; p.weapon = w;
  p.charge = 0; p.fireCd = 0.3; p.hook = null; p.score = p.gunStep || 0;
}
function gunSetup(l, p) { // full loadout at match start, late join and respawn
  if (l.t <= 0 || p.gunMatch !== l.world) { p.gunMatch = l.world; p.gunKills = 0; }
  for (const k of UPGRADES) p.upg[k] = GUN_LEVEL;
  applyStats(p, true);
  p.cash = 0; fullDrones(p); gunArm(p);
}
function gunKill(l, k, v) {
  k.kills++; k.streak++;
  // being beaten by whoever is in last place sends you back a step
  const alone = [...l.players.values()].every(q => q === k || (q.gunStep || 0) > (k.gunStep || 0)); // alone in last place
  if (alone && (v.gunStep || 0) > 0) { v.gunStep--; v.score = v.gunStep; v.gunKills = 0; }
  k.gunKills = (k.gunKills || 0) + 1;
  const up = k.gunKills >= gunNeed(l.players.size, k.gunStep || 0);
  if (up) { k.gunKills = 0; k.gunStep = (k.gunStep || 0) + 1; k.score = k.gunStep; }
  l.fx.push(['kb', k.id, v.id, 0, 0, 0, k.streak, v.stolenKill]);
  if (!up) return;
  if (k.gunStep >= GUN_ORDER.length) l.gunWinner = k.id;
  else gunArm(k);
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
