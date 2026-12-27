// ---------- HUD ----------
// Computers with room draw the whole HUD bigger: it is laid out on a smaller sheet, then scaled up.
// Phones and tablets stay at 1. HZ also drives the CSS var --h for the HUD's buttons and alerts.
let HZ = 1;
function syncHudScale() {
  const z = inputMode !== 'pc' || W < 1000 || H < 600 ? 1 : H >= 950 && W >= 1500 ? 1.9 : 1.45;
  if (z !== HZ) { HZ = z; document.documentElement.style.setProperty('--h', z); }
}
function fmtTime(s) { s = Math.max(0, s | 0); return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`; }
function activeType(type) { return global && global.ev.some(e => EVENT_TYPES[e[1]] === type && !e[6]); }
// Pixel-style bar: dark frame, purple border, lit segments with a highlight row
function pixBar(x, y, w, h, frac, color, segs) {
  x = Math.round(x); y = Math.round(y);
  ctx.fillStyle = '#191320'; ctx.fillRect(x - 3, y - 3, w + 6, h + 6);
  ctx.fillStyle = '#43314d'; ctx.fillRect(x, y, w, h);
  const gap = 2, sw = (w - gap * (segs - 1)) / segs, lit = frac * segs;
  for (let i = 0; i < segs; i++) {
    const sx = Math.round(x + i * (sw + gap)), f = Math.max(0, Math.min(1, lit - i));
    if (f <= 0) continue;
    const ww = Math.max(1, Math.round(sw * f));
    ctx.fillStyle = color; ctx.fillRect(sx, y, ww, h);
    ctx.fillStyle = 'rgba(25,19,32,0.3)'; ctx.fillRect(sx, y + h - 2, ww, 2);
  }
}
function shadowText(t, x, y, color) { ctx.fillStyle = '#191320'; ctx.fillText(t, x + 2, y + 2); ctx.fillStyle = color; ctx.fillText(t, x, y); }
// ---------- Boost bar: the button fills and drains; a small bar under your ship shows it where you're looking ----------
let boostLook = '';
function drawBoost() {
  const s = me || {}, en = s.en === undefined ? (info.en === undefined ? 1 : info.en) : s.en;
  const locked = !!s.bl, oc = info.oc > 0, pct = Math.round(en * 50) * 2;
  const color = oc ? '#efb144' : locked ? '#c9333d' : '#86c9a4';
  const look = pct + color;
  if (look !== boostLook) {
    boostLook = look;
    const b = $('boostBtn');
    // a solid key that empties from the top: a hard edge, no gradient fade
    b.style.background = `linear-gradient(to top, ${oc ? '#d9692f' : locked ? '#94402f' : '#2f6f73'} ${pct}%, #2a2036 ${pct}%)`;
    $('boostLabel').textContent = locked ? STRINGS.hud.boostEmpty : STRINGS.hud.boost;
  }
  if (renderMe && (en < 0.995 || oc)) {
    const w = 40, x = Math.round(SX(renderMe.x) / HZ - w / 2), y = Math.round((SY(renderMe.y) + 24 * scale) / HZ + 10);
    ctx.fillStyle = '#191320'; ctx.fillRect(x - 2, y - 2, w + 4, 8);
    ctx.fillStyle = color; ctx.fillRect(x, y, Math.round(w * en), 4);
    if (locked) ctx.fillRect(x + Math.round(w * BOOST_UNLOCK), y - 3, 2, 10); // boost comes back at this mark
  }
}
// Computer: nobody clicks a boost button there, so it is a small bar with its key beside the health bars
function drawBoostKey(x, y) {
  const s = me || {}, en = s.en === undefined ? (info.en === undefined ? 1 : info.en) : s.en, locked = !!s.bl;
  const color = info.oc > 0 ? '#efb144' : locked ? '#c9333d' : '#86c9a4';
  pixBar(x, y, 74, 8, en, color, 5);
  if (locked) { ctx.fillStyle = color; ctx.fillRect(Math.round(x + 74 * BOOST_UNLOCK), y - 3, 2, 14); }
  ctx.font = '400 15px "Jersey 10", monospace'; ctx.textAlign = 'left';
  shadowText(`${locked ? STRINGS.hud.boostEmpty : STRINGS.hud.boost} · ${STRINGS.hud.boostKey}`, x, y - 7, locked ? color : '#f5e6c4');
}
// 9x7 pixel icon for each weapon, used in the shop, on the swap button and in the kill feed
const WEAPON_ICONS = {
  pulse: ['.........', '##..##...', '.........', '....##.##', '.........', '##..##...', '.........'],
  laser: ['.........', '##.......', '####.....', '#########', '####.....', '##.......', '.........'],
  scatter: ['......##.', '....##...', '..##...##', '####.##..', '..##...##', '....##...', '......##.'],
  missiles: ['.........', '##.......', '.######..', '########.', '.######..', '##.......', '.........'],
  ion: ['....##...', '...##....', '..##.....', '.#######.', '.....##..', '....##...', '...##....'],
  sniper: ['...###...', '..#.#.#..', '.#..#..#.', '####.####', '.#..#..#.', '..#.#.#..', '...###...'],
  drones: ['##.....##', '##.....##', '...###...', '...###...', '...###...', '##.....##', '##.....##'],
  gravity: ['..#####..', '.#.....#.', '#..###..#', '#.#.#.#.#', '#..###..#', '.#.....#.', '..#####..'],
  chain: ['###......', '...##....', '..##.....', '.######..', '.....##..', '....##...', '......###'],
  mines: ['....#....', '.#.###.#.', '..#####..', '####.####', '..#####..', '.#.###.#.', '....#....'],
  ricochet: ['..####...', '.######..', '###..###.', '###..###.', '.######..', '..####..#', '.......##'],
  harpoon: ['......###', '.......##', '......#.#', '.....#...', '....#....', '#.#......', '##.......'],
};
const weaponIcon = i => i < 0 ? ICONS.skull : WEAPON_ICONS[WEAPONS[i] && WEAPONS[i][0]] || WEAPON_ICONS.pulse;
function bitsSVG(rows, px) {
  let r = '';
  rows.forEach((row, y) => { for (let x = 0; x < row.length; x++) if (row[x] === '#') r += `<rect x="${x}" y="${y}" width="1" height="1"/>`; });
  return `<svg class="pxi" viewBox="0 0 ${rows[0].length} ${rows.length}" width="${rows[0].length * px}" height="${rows.length * px}" fill="currentColor" shape-rendering="crispEdges">${r}</svg>`;
}
const BUBBLE_BITS = ['..###..', '.#...#.', '#.....#', '#.....#', '#.....#', '.#...#.', '..###..'];
function drawBits(rows, x, y, px, color) {
  ctx.fillStyle = color;
  rows.forEach((row, iy) => { for (let ix = 0; ix < row.length; ix++) if (row[ix] === '#') ctx.fillRect(x + ix * px, y + iy * px, px, px); });
}
// ---------- Sniper charge bar: around the right stick on phones, under the crosshair on computers ----------
let chargeShown = 0, snipeShots = 0;
try { snipeShots = Number(localStorage.getItem('aa_snipes')) || 0; } catch (_) {}
function myCharging() {
  const mine = info && info.al && info.w === W_SNIPER ? myShipArr() : null, target = mine ? mine[14] / 10 : 0;
  if (!target) {
    if (chargeShown >= 0.99 && snipeShots < 3) { snipeShots++; try { localStorage.setItem('aa_snipes', snipeShots); } catch (_) {} }
    chargeShown = 0;
  } else chargeShown = target >= 1 ? 1 : Math.max(chargeShown + (target - chargeShown) * 0.3, target - 0.1);
  return chargeShown;
}
function drawChargeBar(cx, y, c) {
  const full = c >= 0.99, flash = full && Math.sin(time * 22) > 0;
  pixBar(cx - 60, y, 120, 10, c, full ? (flash ? '#ffffff' : '#c9333d') : '#efb144', 10);
  if (full) stickLabel(STRINGS.hud.release, cx, y - 9, flash ? '#ffffff' : '#c9333d', 15);
  else if (snipeShots < 3) stickLabel(STRINGS.hud.charging, cx, y - 9, '#efb144', 11);
}

// ---------- Contract: shown for a few seconds when it is new or moves on (always in the leaderboard) ----------
let ctSeen = '', ctAt = 0;
function drawContract(x) {
  const ct = info.ct;
  if (!ct) return;
  const look = ct[0] + ':' + ct[2] + ':' + Math.floor(4 * ct[1] / ct[2]);
  if (look !== ctSeen) { ctSeen = look; ctAt = time; }
  if (time - ctAt < 6) { ctx.font = '400 15px "Jersey 10", monospace'; ctx.textAlign = 'left'; shadowText(`${STRINGS.contracts.title}: ${contractText(ct)}`, x, 64, '#f5e6c4'); }
}
// ---------- Status texts: big for 2 s, then a small icon by the health bar. Never more than 2 big texts at once ----------
const STATUS_BITS = {
  wanted: ['#.....#', '.#...#.', '..#.#..', '...#...', '..#.#..', '##...##', '##...##'],
  fire: ['...#...', '..##...', '..###..', '.####.#', '##.####', '##..###', '.####..'],
  home: ['...#...', '..###..', '.#####.', '#######', '.#...#.', '.#.#.#.', '.#.#.#.'],
  bolt: ['....##.', '...##..', '..##...', '.#####.', '...##..', '..##...', '.##....'],
  hull: ['..###..', '..###..', '#######', '#######', '#######', '..###..', '..###..'],
  gun: ['.......', '..####.', '.##..##', '.#.##.#', '.##..##', '..####.', '#######'],
};
const statusSeen = new Map();
function drawStatus(bx, by) {
  const mine = myShipArr(), fl = mine ? mine[7] : 0, home = bases.find(b => b[0] === info.tm), H_ = STRINGS.hud;
  const near = renderMe && bases.find(b => b[0] !== info.tm && Math.hypot(b[1] - renderMe.x, b[2] - renderMe.y) < b[3] * 1.35);
  const robbing = info.hs > 0, warping = info.wt > 0;
  let slots = 2 - !$('banner').classList.contains('hidden') - $('toast').classList.contains('show') - robbing - warping;
  if (robbing || warping) { // progress bar under the ship
    const y = H / HZ / 2 + 62, f = robbing ? info.hs / 100 : 1 - info.wt / 2;
    const W = window.innerWidth / HZ; // the HUD sheet
    pixBar(W / 2 - 70, y, 140, 10, Math.max(0, Math.min(1, f)), robbing ? '#efb144' : '#c9ad84', 10);
    ctx.textAlign = 'center'; stickLabel(robbing ? H_.robbing : H_.warping, W / 2, y - 9, robbing ? '#efb144' : '#fffaf0', 13);
  }
  const blink = Math.sin(time * 9) > 0, vw = W / HZ, vh = H / HZ;
  let chipX = bx - (info.bb ? 72 : 34), big = 0;
  for (const [key, on, text, color] of [
    ['home', home && home[4], H_.intruder, blink ? '#c9333d' : '#efb144'],
    ['bolt', info.dis > 0, H_.enginesOffline, '#86c9a4'],
    ['gun', !robbing && near && near[4], H_.turretLock, '#c9333d'],
    ['wanted', fl & 1024, H_.youWanted, '#c9333d'],
    ['hull', info.h / info.mh < 0.35, H_.hullCritical, '#c9333d'],
    ['fire', fl & 512 && !(fl & 1024), H_.youOnFire, '#d9692f'],
  ]) {
    let st = statusSeen.get(key);
    if (!on) { if (st && time - st.on > 3) statusSeen.delete(key); continue; } // a short gap does not make it shout again
    if ((!st || time - st.at < 2) && slots > 0) {
      if (!st) statusSeen.set(key, st = { at: time });
      slots--;
      const ty = big++ ? vh / 2 + (robbing || warping ? 92 : 64) : vh / 2 - 64;
      ctx.textAlign = 'center'; if (!underBanner(W / 2, (ty - 5) * HZ)) stickLabel(text, vw / 2, ty, color, 13); // never through the kill banner
    } else if (!underBanner((chipX + 10) * HZ, (by - 11) * HZ)) {
      ctx.fillStyle = '#191320'; ctx.fillRect(chipX - 2, by - 22, 24, 22);
      ctx.fillStyle = color; ctx.globalAlpha = 0.5; ctx.fillRect(chipX - 2, by - 2, 24, 2); ctx.globalAlpha = 1;
      drawBits(STATUS_BITS[key], chipX + 3, by - 19, 2, color);
      chipX -= 28;
    }
    if (st) st.on = time;
  }
}

// run a drawing on the scaled HUD sheet
function onSheet(fn) { syncHudScale(); ctx.save(); ctx.scale(HZ, HZ); fn(); ctx.restore(); }
function drawHud(shipList) { onSheet(() => hudSheet(shipList)); }
function hudSheet(shipList) {
  const W = window.innerWidth / HZ, H = window.innerHeight / HZ; // the sheet's own size
  const x0 = SAL + 14;
  ctx.textAlign = 'left';
  if (info) {
    const gun = mode === 'gun';
    ctx.font = '400 24px "Jersey 10", monospace';
    const golden = activeType('golden'), rush = activeType('rush');
    const parts = [[say(STRINGS.hud.pts, { n: info.sc.toLocaleString() }), '#f5e6c4'], [`$${info.c.toLocaleString()}`, '#efb144'],
      [fmtTime(global ? global.tl : 0), golden ? '#efb144' : rush ? '#86c9a4' : '#f5e6c4']];
    if (gun) { // gun game: your step on the ladder instead of points and cash
      const [n, total, next] = info.gs || [0, 12, 0];
      parts.splice(0, 2, [say(n >= total - 1 ? STRINGS.hud.gunLast : STRINGS.hud.gunStep, { n: n + 1, total, weapon: (STRINGS.weapons[(WEAPONS[next] || [])[0]] || [''])[0] }), '#efb144']);
      ctx.font = '400 20px "Jersey 10", monospace';
    }
    let x = x0;
    for (const [t, c] of parts) { shadowText(t, x, 28, c); x += ctx.measureText(t).width + 18; }
    const gs = gun && info.gs;
    if (gs && gs[4] > 1) for (let i = 0; i < gs[4]; i++) { // this weapon needs more than one kill
      ctx.fillStyle = '#191320'; ctx.fillRect(x + i * 14, 16, 12, 12); // one pip per kill, at the end of the top line
      ctx.fillStyle = i < gs[3] ? '#efb144' : '#69677c'; ctx.fillRect(x + 2 + i * 14, 18, 8, 8);
    }
    ctx.font = '400 15px "Jersey 10", monospace'; ctx.fillStyle = '#c9ad84';
    const tags = [];
    if (golden) tags.push(say(STRINGS.hud.goldenTag, { time: fmtTime(global && global.fin || 180) })); else if (rush) tags.push(STRINGS.hud.rushTag);
    if (info.cm > 1.01) tags.push(say(STRINGS.hud.catchUpTag, { n: Math.round((info.cm - 1) * 100) }));
    if (info.al && mode !== 'gun' && leaderId() === myId) tags.push(say(STRINGS.hud.bountyOnYou, { n: global && global.bty || '' }));
    if (info.ud) tags.push(say(STRINGS.hud.underdogTag, { n: info.ud === 2 ? 35 : 20 }));
    if (info.oc > 0) tags.push(`${STRINGS.hud.overchargeTag} ${Math.ceil(info.oc)}s`);
    if (info.al) tags.push(weaponText(info.w)[0]);
    ctx.fillText(tags.filter(Boolean).join(' · '), x0, 47);
    drawContract(x0);
  }
  // kill feed
  const nowMs = performance.now();
  killfeed = killfeed.filter(k => nowMs - k.t < 5000);
  ctx.font = '400 15px "Jersey 10", monospace';
  const covered = HZ > 1 && !$('board').classList.contains('hidden'); // the big death scoreboard lies over this corner
  if (!covered) killfeed.forEach((k, i) => {
    const y = 84 + i * 19; // top left, clear of the alerts and kill banners in the middle
    const kn = k.k ? pname(k.k) : k.w === -2 ? STRINGS.hud.turret : STRINGS.hud.space, vn = pname(k.v);
    const kw = ctx.measureText(kn).width, mw = 30, vw = ctx.measureText(vn).width;
    let x = x0;
    ctx.textAlign = 'left';
    shadowText(kn, x, y, k.k ? pcolor(k.k) : '#c9ad84'); x += kw;
    drawBits(weaponIcon(k.w === undefined ? 0 : k.w), x + 6, y - 11, 2, '#f5e6c4'); x += mw;
    shadowText(vn, x, y, pcolor(k.v));
  });
  if (!info || !info.al) return;
  // bottom bars
  const bw = 220, bx = W / 2 - bw / 2, by = H - 20;
  const cf = Math.min(1, info.cu / info.cap), hf = info.h / info.mh;
  if (mode !== 'gun') pixBar(bx, by, bw, 8, cf, cf >= 0.999 ? '#efb144' : '#c9ad84', 12);                              // cargo
  pixBar(bx, by - 17, bw / 2 - 5, 8, info.s / info.ms, '#f5e6c4', 6);                              // shield
  pixBar(bx + bw / 2 + 5, by - 17, bw / 2 - 5, 8, Math.min(1, hf), hf > 0.4 ? '#86c9a4' : '#c9333d', 6); // hull
  ctx.font = '400 15px "Jersey 10", monospace'; ctx.textAlign = 'center';
  if (mode !== 'gun') shadowText(say(cf >= 0.999 ? STRINGS.hud.cargoFull : STRINGS.hud.cargo, { units: Math.floor(info.cu), cap: info.cap, value: info.cv }), W / 2, by - 27, '#f5e6c4');
  drawBoost();
  if (inputMode === 'pc') drawBoostKey(bx + bw + 16, by);
  drawStatus(bx, by);
  if (info.bb) { // bubble shield is up: it takes the next hit for you
    drawBits(BUBBLE_BITS, bx - 40, by - 22, 4, '#86c9a4');
    ctx.fillStyle = '#fffaf0'; ctx.fillRect(bx - 32, by - 14, 4, 4);
  }
  // edge arrows
  const targets = [];
  const home = bases.find(b => b[0] === info.tm);
  if (home && mode !== 'gun') targets.push([home[1], home[2], home[4] ? '#c9333d' : home[5], 'H']);
  if (global && global.fd && global.fd[0] !== myId) {
    const c = shipList.find(s => s.id === global.fd[0] && (s.flags & 1));
    if (c) targets.push([c.x, c.y, '#efb144', '$']);
  }
  if (global) for (const e of global.ev) if (e[4]) targets.push([e[2], e[3], '#efb144', '!']);
  for (const [x, y, color, label] of targets) {
    const sx = SX(x) / HZ, sy = SY(y) / HZ;
    if (sx > 40 && sy > 40 && sx < W - 40 && sy < H - 40) continue;
    const ang = Math.atan2(sy - H / 2, sx - W / 2);
    const hw = W / 2 - 34, hh = H / 2 - 34;
    const t = Math.min(hw / Math.abs(Math.cos(ang) || 1e-6), hh / Math.abs(Math.sin(ang) || 1e-6));
    const ay = Math.max(70, Math.min(H - 84, H / 2 + Math.sin(ang) * t));
    let ax = W / 2 + Math.cos(ang) * t;
    if (ay > H - 250) ax = Math.min(ax, W - SAR - 175); // keep clear of the BOOST / DECOY / swap buttons
    ctx.save(); ctx.translate(ax, ay); ctx.rotate(ang);
    ctx.fillStyle = color; ctx.globalAlpha = 0.9;
    ctx.beginPath(); ctx.moveTo(12, 0); ctx.lineTo(-6, 8); ctx.lineTo(-6, -8); ctx.closePath(); ctx.fill();
    ctx.restore();
    ctx.font = '400 10px "Jersey 10", monospace'; ctx.fillStyle = color; ctx.textAlign = 'center';
    ctx.fillText(label, ax - Math.cos(ang) * 16, ay - Math.sin(ang) * 16 + 4);
  }
}
function drawMinimap(shipList) { onSheet(() => minimapSheet(shipList)); }
function minimapSheet(shipList) {
  const W = window.innerWidth / HZ;
  const R = 48, cx = W - SAR - R - 14, cy = R + 14;
  ctx.save();
  ctx.fillStyle = 'rgba(25,19,32,0.82)'; ctx.strokeStyle = '#8a6a52'; ctx.lineWidth = 1;
  circle(cx, cy, R); ctx.fill(); ctx.stroke();
  const f = (R - 3) / MAP_R;
  for (const n of world.neb) { ctx.fillStyle = 'rgba(107,74,99,0.4)'; circle(cx + n[0] * f, cy + n[1] * f, n[2] * f); ctx.fill(); }
  if (global) for (const e of global.ev) {
    if (!e[4]) continue;
    ctx.strokeStyle = '#efb144'; ctx.globalAlpha = 0.6 + 0.4 * Math.sin(time * 5); ctx.lineWidth = 1.5;
    circle(cx + e[2] * f, cy + e[3] * f, Math.max(4, Math.min(e[4], 300) * f)); ctx.stroke();
  }
  ctx.globalAlpha = 1;
  for (const b of bases) { ctx.fillStyle = b[5]; ctx.fillRect(cx + b[1] * f - 3, cy + b[2] * f - 3, 6, 6); }
  const ip = interpPair();
  if (ip && ip.s1.fr) { ctx.fillStyle = '#efb144'; ctx.fillRect(cx + ip.s1.fr[0] * f - 2, cy + ip.s1.fr[1] * f - 2, 5, 5); }
  let leader = null;
  leader = leaderId(); // the leader is always shown: there's a bounty on them
  const myTeamIdx = players.get(myId) ? players.get(myId).ti : -1;
  for (const s of shipList) {
    if (!(s.flags & 1) || s.id === myId) continue;
    const pid = s.owner || s.id, p = players.get(pid);
    const ally = mode === 'team' && p && p.ti === myTeamIdx;
    if ((s.flags & 16) && !ally && pid !== leader && !(s.flags & 1024)) continue; // hidden in a nebula
    ctx.fillStyle = p ? p.color : '#fff';
    ctx.globalAlpha = s.owner === myId ? 0.4 : 1;
    circle(cx + s.x * f, cy + s.y * f, 2.4); ctx.fill();
    ctx.globalAlpha = 1;
    if (global && global.fd && global.fd[0] === pid && !s.owner) { ctx.strokeStyle = '#efb144'; ctx.lineWidth = 2; circle(cx + s.x * f, cy + s.y * f, 6 + 2 * Math.sin(time * 8)); ctx.stroke(); }
    if (s.flags & 1024 && !s.owner) { const q = 6 + 2 * Math.sin(time * 9); ctx.strokeStyle = '#c9333d'; ctx.lineWidth = 2; ctx.strokeRect(cx + s.x * f - q, cy + s.y * f - q, q * 2, q * 2); }
    if (pid === leader) { ctx.strokeStyle = '#efb144'; ctx.lineWidth = 1.5; circle(cx + s.x * f, cy + s.y * f, 5); ctx.stroke(); }
  }
  if (renderMe) { ctx.fillStyle = '#fff'; circle(cx + renderMe.x * f, cy + renderMe.y * f, 3); ctx.fill(); }
  ctx.restore();
}
function stickLabel(text, x, y, color, size = 12) {
  ctx.font = `400 ${size + 3}px "Jersey 10", monospace`; ctx.textAlign = 'center';
  ctx.lineWidth = 3; ctx.strokeStyle = 'rgba(25,19,32,0.85)'; ctx.lineJoin = 'round';
  ctx.strokeText(text, x, y); ctx.fillStyle = color; ctx.fillText(text, x, y);
}
function drawStick(s) {
  const right = s === sticks.R, charge = right ? myCharging() : 0;
  if (s.id === null) return;
  const mag = Math.hypot(s.x, s.y), firing = right && mag >= 0.7;
  ctx.strokeStyle = firing ? 'rgba(217,105,47,0.7)' : 'rgba(245,230,196,0.28)'; ctx.lineWidth = 2;
  circle(s.ox, s.oy, STICK_R); ctx.stroke();
  if (right) { // fire threshold ring
    ctx.strokeStyle = firing ? 'rgba(217,105,47,0.6)' : 'rgba(217,105,47,0.35)'; ctx.setLineDash([4, 5]);
    circle(s.ox, s.oy, STICK_R * 0.7); ctx.stroke(); ctx.setLineDash([]);
  }
  ctx.fillStyle = firing ? 'rgba(217,105,47,0.6)' : 'rgba(245,230,196,0.35)';
  circle(s.ox + s.x * STICK_R, s.oy + s.y * STICK_R, 22); ctx.fill();
  if (charge > 0 && inputMode === 'touch') {
    ctx.strokeStyle = charge >= 0.99 ? '#c9333d' : '#efb144'; ctx.lineWidth = 7;
    ctx.beginPath(); ctx.arc(s.ox, s.oy, STICK_R + 9, -Math.PI / 2, -Math.PI / 2 + charge * Math.PI * 2); ctx.stroke();
    drawChargeBar(Math.max(70, Math.min(W - SAR - 70, s.ox)), Math.max(80, s.oy - STICK_R - 34), charge);
  } else if (firing) stickLabel(STRINGS.hud.fire, s.ox, s.oy - STICK_R - 10, '#d9692f', 13);
  else if (right && aimHold > 0.8 && !usedStick.R && inputMode === 'touch') stickLabel(STRINGS.hud.pushFurther, s.ox, s.oy - STICK_R - 10, '#efb144');
}
// Computer: a small key legend until you've moved and fired a bit
function drawKeyLegend() {
  if (learned.move >= 30 && learned.fire >= 30) return;
  const lines = STRINGS.hud.keys;
  const x = SAL + 14, y0 = window.innerHeight / HZ - 20 - lines.length * 18;
  ctx.textAlign = 'left';
  lines.forEach(([k, v], i) => {
    const y = y0 + i * 18;
    ctx.font = '400 16px "Jersey 10", monospace'; ctx.fillStyle = 'rgba(245,230,196,0.9)'; ctx.fillText(k, x, y);
    ctx.font = '400 16px "Jersey 10", monospace'; ctx.fillStyle = 'rgba(201,173,132,0.95)'; ctx.fillText(v, x + 112, y);
  });
}
function drawCrosshair() {
  if (inputMode !== 'pc' || !mouse.active || !info || !info.al) return;
  ctx.save(); ctx.translate(mouse.x, mouse.y); ctx.scale(HZ, HZ);
  const x = 0, y = 0, firing = mouse.down, c = firing ? '#d9692f' : 'rgba(245,230,196,0.9)';
  ctx.strokeStyle = c; ctx.lineWidth = 2;
  circle(x, y, 9); ctx.stroke();
  for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) strokeLine(x + dx * 13, y + dy * 13, x + dx * 19, y + dy * 19);
  ctx.fillStyle = c; ctx.fillRect(x - 1, y - 1, 2, 2);
  const charge = myCharging();
  if (charge > 0) drawChargeBar(x, y + 40, charge);
  ctx.restore();
}
// Ghost sticks that show where to put your thumbs until you've used them
function drawStickGhosts() {
  if (!info || !info.al) return;
  if (inputMode === 'pc') { onSheet(drawKeyLegend); return; }
  const pulse = 0.55 + 0.25 * Math.sin(time * 4);
  const y = H * 0.66;
  if (sticks.L.id === null && !usedStick.L) {
    const x = Math.max(SAL + 90, W * 0.15);
    ctx.globalAlpha = pulse; ctx.strokeStyle = 'rgba(245,230,196,0.5)'; ctx.lineWidth = 2; ctx.setLineDash([6, 6]);
    circle(x, y, STICK_R); ctx.stroke(); ctx.setLineDash([]);
    ctx.fillStyle = 'rgba(245,230,196,0.22)'; circle(x, y, 22); ctx.fill(); ctx.globalAlpha = 1;
    stickLabel(STRINGS.hud.move, x, y - STICK_R - 26, '#f5e6c4', 13);
    stickLabel(STRINGS.hud.dragHere, x, y - STICK_R - 10, 'rgba(245,230,196,0.8)', 11);
  }
  if (sticks.R.id === null && !usedStick.R) {
    const x = Math.min(W - SAR - 240, W * 0.68); // leaves room for DECOY and WARP
    ctx.globalAlpha = pulse; ctx.strokeStyle = 'rgba(217,105,47,0.6)'; ctx.lineWidth = 2; ctx.setLineDash([6, 6]);
    circle(x, y, STICK_R); ctx.stroke();
    ctx.strokeStyle = 'rgba(217,105,47,0.4)'; circle(x, y, STICK_R * 0.7); ctx.stroke(); ctx.setLineDash([]);
    const k = (time * 0.8) % 1, a = -Math.PI / 4;
    ctx.fillStyle = 'rgba(217,105,47,0.4)'; circle(x + Math.cos(a) * STICK_R * k, y + Math.sin(a) * STICK_R * k, 20); ctx.fill();
    ctx.globalAlpha = 1;
    stickLabel(STRINGS.hud.aimFire, x, y - STICK_R - 10, '#d9692f', 13);
    stickLabel(STRINGS.hud.pushEdge, Math.max(x, W / 2 + 126), y + STICK_R * 0.6, '#f5e6c4', 11); // inside the ring: clear of your ship
  }
}

