// ---------- HUD ----------
// Computers with room draw the whole HUD bigger: it is laid out on a smaller sheet, then scaled up.
// Phones and tablets stay at 1. HZ also drives the CSS var --h for the HUD's buttons and alerts.
let HZ = 1;
function syncHudScale() {
  const z = tv ? H / 450 : inputMode !== 'pc' || W < 1000 || H < 600 ? 1 : H >= 950 && W >= 1500 ? 1.9 : 1.45;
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
// ---------- Boost: a row of arrows that burns down under your ship, and the button drains with it ----------
const CHEV = [0, 1, 2, 1, 0], BOOST_COL = '#d9692f';
function arrowBar(x, y, n, frac, color, locked) { // n arrows of 2 px pixels, 8 px apart
  x = Math.round(x); y = Math.round(y);
  const cut = x + frac * (n * 8 + 4), left = x;
  ctx.fillStyle = locked === 2 ? '#fffaf0' : locked ? '#c9333d' : '#191320'; ctx.fillRect(x - 4, y - 4, n * 8 + 10, 18); // locked: red rim (2 = blink)
  if (locked) { ctx.fillStyle = '#191320'; ctx.fillRect(x - 2, y - 2, n * 8 + 6, 14); }
  for (let i = 0; i < n; i++) CHEV.forEach((o, r) => {
    const px = left + i * 8 + o * 2, w = Math.max(0, Math.min(6, Math.round(cut - px)));
    if (w < 6) { ctx.fillStyle = locked === 2 ? '#c9333d' : locked ? '#69677c' : '#43314d'; ctx.fillRect(px, y + r * 2, 6, 2); }
    if (w) { ctx.fillStyle = color; ctx.fillRect(px, y + r * 2, w, 2); }
  });
  if (locked) { ctx.fillStyle = '#efb144'; ctx.fillRect(x + Math.round((n * 8 + 4) * BOOST_UNLOCK) - 1, y - 4, 2, 18); } // boost comes back at this post
}
let boostLook = '', boostWas = 0, boostReadyAt = -9;
function boostState() {
  const s = me || {}, locked = !!s.bl, oc = info.oc > 0;
  let en = s.en === undefined ? (info.en === undefined ? 1 : info.en) : s.en;
  if (mePrev && mePrev.en !== undefined && s.en !== undefined) en = mePrev.en + (en - mePrev.en) * Math.min(1, acc / DT); // smooth between ticks
  if (boostWas && !locked) boostReadyAt = time;
  boostWas = locked;
  const ready = time - boostReadyAt < 0.3, held = locked && boostHeld(), blink = held && time * 5 % 1 < 0.5; // still pressing an empty bar: everything blinks until you let go
  return { en, locked: blink ? 2 : locked ? 1 : 0, held, oc, ready, color: oc ? '#efb144' : locked ? '#fffaf0' : ready ? '#fffaf0' : BOOST_COL };
}
function drawBoost(b) {
  const pct = Math.round(b.en * 50) * 2, look = pct + b.color + b.locked + b.held;
  if (look !== boostLook) {
    boostLook = look;
    const fill = b.oc ? '#efb144' : b.locked ? '#a5a2ad' : b.ready ? '#efb144' : '#d9692f', mark = Math.round(BOOST_UNLOCK * 100);
    // a solid key that empties from the top with a hard edge. Locked: grey, with a line where boost comes back
    $('boostBtn').style.background = (b.locked ? `linear-gradient(to top, transparent ${mark}%, #efb144 ${mark}% ${mark + 4}%, transparent ${mark + 4}%), ` : '') + `linear-gradient(to top, ${fill} ${pct}%, ${b.locked === 2 ? '#c9333d' : b.locked ? '#94402f' : '#2a2036'} ${pct}%)`;
    $('boostLabel').textContent = b.held ? STRINGS.hud.boostLetGo : b.locked ? STRINGS.hud.boostEmpty : STRINGS.hud.boost;
  }
  if (renderMe && (b.en < 0.995 || b.oc)) {
    const x = Math.round(SX(renderMe.x) / HZ - 22), fd = global && global.fd && global.fd[0] === myId ? 22 : 0; // below the Final Delivery line
    const y = Math.round((SY(renderMe.y) + 24 * scale) / HZ + 13 + fd);
    arrowBar(x, y, 5, b.en, b.color, b.locked);
  }
}
// Computer: nobody clicks a boost button there, so it is a small bar with its key beside the health bars
function drawBoostKey(x, y, b) {
  arrowBar(x, y - 2, 9, b.en, b.color, b.locked);
  ctx.font = '400 15px "Jersey 10", monospace'; ctx.textAlign = 'left';
  shadowText(`${b.held ? STRINGS.hud.boostLetGo : b.locked ? STRINGS.hud.boostEmpty : STRINGS.hud.boost} · ${STRINGS.hud.boostKey}`, x, y - 9, b.locked ? '#c9333d' : '#f5e6c4');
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
const BUBBLE_BITS = ICONS.bubble; // Art's icon, also on the How to Play page
function drawBits(rows, x, y, px, color) {
  ctx.fillStyle = color;
  rows.forEach((row, iy) => { for (let ix = 0; ix < row.length; ix++) if (row[ix] === '#') ctx.fillRect(x + ix * px, y + iy * px, px, px); });
}
// ---------- Sniper charge: a dial of ten pips, around your ship on phones, around the crosshair on computers ----------
let chargeShown = 0, snipeShots = 0, spillFrom = 0, spillAt = -9;
try { snipeShots = Number(localStorage.getItem('aa_snipes')) || 0; } catch (_) {}
function myCharging() {
  const mine = info && info.al && info.w === W_SNIPER ? myShipArr() : null, target = mine ? mine[14] / 10 : 0;
  if (!target) {
    if (chargeShown >= 0.99 && snipeShots < 3) { snipeShots++; try { localStorage.setItem('aa_snipes', snipeShots); } catch (_) {} }
    chargeShown = 0;
    spillAt = -9;
  } else if (target < chargeShown - 0.05) { spillFrom = chargeShown; spillAt = time; chargeShown = target; } // swung the aim too fast: it drops at once
  else chargeShown = target >= 1 ? 1 : Math.max(chargeShown + (target - chargeShown) * 0.3, target - 0.1);
  return chargeShown;
}
let fullAt = -9;
function drawChargeDial(cx, cy, r, c) {
  const full = c >= 0.99;
  if (!full) fullAt = -9; else if (fullAt < 0) fullAt = time;
  const on = full && (time - fullAt < 0.12 || Math.sin(time * 22) > 0), R = full ? r + (time - fullAt < 0.12 ? 8 : 3) : r;
  for (let i = 0; i < 10; i++) { // open at the bottom, where the boost arrows are
    const a = Math.PI * (0.8 + 1.4 * i / 9), lit = c * 10 > i + 0.5, lost = !lit && time - spillAt < 0.3 && spillFrom * 10 > i + 0.5, z = lit || lost ? 8 : 4;
    const x = Math.round((cx + Math.cos(a) * R) / 2) * 2 - z / 2, y = Math.round((cy + Math.sin(a) * R) / 2) * 2 - z / 2;
    ctx.fillStyle = '#191320'; ctx.fillRect(x - 2, y - 2, z + 4, z + 4);
    ctx.fillStyle = lost ? '#c9333d' : lit ? full ? on ? '#fffaf0' : '#c9333d' : '#efb144' : '#a5a2ad'; ctx.fillRect(x, y, z, z);
  }
  if (full) stickLabel(STRINGS.hud.release, cx, cy - r - 13, on ? '#fffaf0' : '#efb144', 15);
  else if (snipeShots < 3) stickLabel(STRINGS.hud.charging, cx, cy - r - 11, '#efb144', 11);
}
// ---------- Bubble shield: jumps in when you get one, breaks into pieces when it is gone ----------
let bubHad = 0, bubAt = -9;
function drawBubbleIcon(x, y) { // x, y = middle
  const bb = info.bb ? 1 : 0, t = time - bubAt;
  if (bb !== bubHad) { bubHad = bb; bubAt = time; return; }
  const n = BUBBLE_BITS.length;
  if (bb) {
    const px = t < 0.12 ? 5 : t < 0.24 ? 4 : 3, half = Math.round(n * px / 2);
    ctx.fillStyle = '#191320'; // a dark round backing keeps it readable over rocks and fire
    ctx.fillRect(x - half - 2, y - half + 2 * px, n * px + 4, (n - 4) * px); ctx.fillRect(x - half + 2 * px, y - half - 2, (n - 4) * px, n * px + 4);
    ctx.fillRect(x - half + px - 2, y - half + px - 2, (n - 2) * px + 4, (n - 2) * px + 4);
    drawBits(BUBBLE_BITS, x - half, y - half, px, t < 0.5 && Math.sin(t * 40) > 0 ? '#fffaf0' : '#86c9a4');
    ctx.fillStyle = '#fffaf0'; ctx.fillRect(x - half + 2 * px, y - half + 2 * px, px, px);
  } else if (t < 0.7) {
    const out = 1 + Math.floor(t * 12) / 5;
    BUBBLE_BITS.forEach((row, iy) => { for (let ix = 0; ix < n; ix++) if (row[ix] === '#' && (t < 0.35 || (ix + iy) % 2)) {
      const px = Math.round(x + (ix - n / 2) * 3 * out), py = Math.round(y + (iy - n / 2) * 3 * out);
      ctx.fillStyle = '#191320'; ctx.fillRect(px - 1, py - 1, 5, 5);
      ctx.fillStyle = t < 0.15 ? '#fffaf0' : '#c9333d'; ctx.fillRect(px, py, 3, 3);
    } });
  }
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
  if (!info || !info.al) { bubHad = boostWas = 0; bubAt = -9; return; }
  // bottom bars
  const bw = 220, bx = W / 2 - bw / 2, by = H - 20;
  const cf = Math.min(1, info.cu / info.cap), hf = info.h / info.mh;
  if (mode !== 'gun') pixBar(bx, by, bw, 8, cf, cf >= 0.999 ? '#efb144' : '#c9ad84', 12);                              // cargo
  pixBar(bx, by - 17, bw / 2 - 5, 8, info.s / info.ms, '#f5e6c4', 6);                              // shield
  pixBar(bx + bw / 2 + 5, by - 17, bw / 2 - 5, 8, Math.min(1, hf), hf > 0.4 ? '#86c9a4' : '#c9333d', 6); // hull
  ctx.font = '400 15px "Jersey 10", monospace'; ctx.textAlign = 'center';
  if (mode !== 'gun') shadowText(say(cf >= 0.999 ? STRINGS.hud.cargoFull : STRINGS.hud.cargo, { units: Math.floor(info.cu), cap: info.cap, value: info.cv }), W / 2, by - 27, '#f5e6c4');
  const boost = boostState();
  drawBoost(boost);
  if (inputMode === 'pc') drawBoostKey(bx + bw + 16, by, boost);
  else if (renderMe) { const c = myCharging(); if (c > 0) drawChargeDial(SX(renderMe.x), SY(renderMe.y), 24 * scale + 24, c); }
  drawStatus(bx, by);
  drawBubbleIcon(bx - 26, by - 8);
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
    if (ay > H - 250) ax = Math.min(ax, W - SAR - (info.wh ? 236 : 172)); // keep clear of the BOOST / DECOY / swap buttons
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
// The TV's radar: where everybody is, and the piece of it that is on screen
function drawTvRadar(list, x, y, r) {
  if (!castUi || !castUi.graphics || cast.vote) return;
  const f = (r - 6) / MAP_R, k = r / 115, dot = (px, py, d) => ctx.fillRect(Math.round(x + px * f - d * k / 2), Math.round(y + py * f - d * k / 2), Math.round(d * k), Math.round(d * k));
  ctx.save();
  ctx.fillStyle = '#191320'; circle(x, y, r); ctx.fill();
  ctx.fillStyle = '#2a2036'; circle(x, y, r - 5 * k); ctx.fill();
  ctx.fillStyle = '#43314d'; for (const n of world.neb) { circle(x + n[0] * f, y + n[1] * f, n[2] * f); ctx.fill(); }
  if (global) { ctx.strokeStyle = '#efb144'; ctx.lineWidth = 3 * k; for (const e of global.ev) if (e[4] && time * 2 % 1 < 0.7) { circle(x + e[2] * f, y + e[3] * f, Math.max(8 * k, Math.min(e[4], 300) * f)); ctx.stroke(); } }
  for (const b of bases) { ctx.fillStyle = b[5]; dot(b[1], b[2], 12); ctx.fillStyle = '#2a2036'; dot(b[1], b[2], 6); }
  const on = cast.shot.ids || [];
  for (const s of list) {
    if (!(s.flags & 1) || s.owner) continue;
    const p = players.get(s.id);
    if (on.includes(s.id)) { ctx.fillStyle = '#fffaf0'; dot(s.x, s.y, 16); }
    ctx.fillStyle = p ? p.color : '#f5e6c4'; dot(s.x, s.y, 10);
  }
  circle(x, y, r - 5 * k); ctx.clip(); // the camera's frame
  const w = W / scale * f, h = H / scale * f;
  ctx.strokeStyle = '#f5e6c4'; ctx.lineWidth = 2 * k; ctx.strokeRect(x + cam.x * f - w / 2, y + cam.y * f - h / 2, w, h);
  ctx.restore();
}
function stickLabel(text, x, y, color, size = 12) {
  ctx.font = `400 ${size + 3}px "Jersey 10", monospace`; ctx.textAlign = 'center';
  ctx.lineWidth = 3; ctx.strokeStyle = 'rgba(25,19,32,0.85)'; ctx.lineJoin = 'round';
  ctx.strokeText(text, x, y); ctx.fillStyle = color; ctx.fillText(text, x, y);
}
function drawStick(s) {
  if (s.id === null) return;
  const right = s === sticks.R, mag = Math.hypot(s.x, s.y), firing = right && mag >= 0.7, boosting = !right && s.boost;
  ctx.strokeStyle = firing || boosting ? 'rgba(217,105,47,0.7)' : 'rgba(245,230,196,0.28)'; ctx.lineWidth = 2;
  circle(s.ox, s.oy, STICK_R); ctx.stroke();
  if (right) { // fire threshold ring
    ctx.strokeStyle = firing ? 'rgba(217,105,47,0.6)' : 'rgba(217,105,47,0.35)'; ctx.setLineDash([4, 5]);
    circle(s.ox, s.oy, STICK_R * 0.7); ctx.stroke(); ctx.setLineDash([]);
  }
  ctx.fillStyle = firing || boosting ? 'rgba(217,105,47,0.6)' : 'rgba(245,230,196,0.35)';
  circle(s.ox + s.x * STICK_R, s.oy + s.y * STICK_R, 22); ctx.fill();
  if (firing && info && info.w !== W_SNIPER) stickLabel(STRINGS.hud.fire, s.ox, s.oy - STICK_R - 10, '#d9692f', 13); // a sniper fires when you let go
  else if (right && !firing && aimHold > 0.8 && !usedStick.R && inputMode === 'touch') stickLabel(STRINGS.hud.pushFurther, s.ox, s.oy - STICK_R - 10, '#efb144');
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
  if (charge > 0) drawChargeDial(x, y, 32, charge);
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

