// ---------- Shop ----------
function buyUpgrade(p, k) {
  if (!UPGRADES.includes(k) || !p.dock || !p.alive) return false;
  const lvl = p.upg[k];
  if (lvl >= 5 || p.cash < UPGRADE_COST[lvl]) return false;
  p.cash -= UPGRADE_COST[lvl];
  p.upg[k]++;
  applyStats(p, false);
  return true;
}
// Weapons you buy are yours to keep. Two are equipped; a new or re-equipped weapon fills the
// empty second slot, otherwise it replaces the one in your hands (which stays owned).
function equipWeapon(p, w) {
  if (!p.owned.has(w) || !p.alive) return false;
  const other = 1 - p.active;
  if (p.slots[p.active] === w) return true;
  if (p.slots[other] === w) { p.active = other; }
  else { const slot = p.slots[1] === null ? 1 : p.active; p.slots[slot] = w; p.active = slot; }
  p.weapon = p.slots[p.active]; p.fireCd = Math.max(p.fireCd, 0.2); p.charge = 0;
  return true;
}
function buyWeapon(p, w) {
  if (!WEAPON_IDS.includes(w) || !p.dock || !p.alive || p.owned.has(w)) return false;
  if (p.cash < WEAPONS[w].price) return false;
  p.cash -= WEAPONS[w].price;
  p.owned.add(w);
  return equipWeapon(p, w);
}
function buyBubble(p) {
  if (!p.dock || !p.alive || p.bub || p.cash < BUBBLE.price) return false;
  p.cash -= BUBBLE.price; p.bub = 1;
  return true;
}
function buyInsurance(p) {
  if (!p.dock || !p.alive || p.ins || p.cash < INSURANCE.price) return false;
  p.cash -= INSURANCE.price; p.ins = 1;
  return true;
}
function buyWarp(p) {
  if (!p.dock || !p.alive || p.wh || p.cash < WARP.price) return false;
  p.cash -= WARP.price; p.wh = 1;
  return true;
}
function swapWeapon(p) {
  if (!p.alive || !p.slots[1]) return;
  p.active = 1 - p.active; p.weapon = p.slots[p.active];
  p.charge = 0; p.fireCd = Math.max(p.fireCd, 0.2);
}

