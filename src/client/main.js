// ---------- Main loop ----------
let last = performance.now(), acc = 0, idleT = 0;
let lowBeepAt = 0;
function loopSounds(list) {
  for (const s of list) {
    if (!(s.flags & 1)) continue;
    if (s.beam > 0 && s.w === 1) SND.play('laser', s.id === myId ? 1 : 0.7, s.x, s.y, (s.ch || 0) / 10);
    if (s.mine && s.id === myId) SND.play('mine');
  }
  sniperSounds(list, renderMe);
  if (info && info.al && info.mh && info.h / info.mh < 0.3 && time - lowBeepAt > 0.9) { lowBeepAt = time; SND.play('lowhp'); }
}
// Title screen: pairs of pixel ships chase each other across the background
const menuShips = [];
let menuSpawn = 0.5;
const MENU_COLORS = ['#5ff2f2', '#ff5c7a', '#ffd166', '#b79dff', '#3ee8a0', '#ff8cf0'];
function drawMenuShips(dt) {
  menuSpawn -= dt;
  if (menuSpawn <= 0 && menuShips.filter(m => !m.bolt).length < 6) {
    menuSpawn = 2.2 + Math.random() * 2;
    const fromLeft = Math.random() < 0.5, y = H * (0.15 + Math.random() * 0.7), vy = (Math.random() - 0.5) * 60;
    const vx = (fromLeft ? 1 : -1) * (150 + Math.random() * 70), x = fromLeft ? -40 : W + 40;
    const c1 = MENU_COLORS[Math.floor(Math.random() * 6)];
    let c2 = MENU_COLORS[Math.floor(Math.random() * 6)]; if (c2 === c1) c2 = MENU_COLORS[(MENU_COLORS.indexOf(c1) + 2) % 6];
    menuShips.push({ x, y, vx, vy, c: c1, t: 0, wob: Math.random() * 6 });
    menuShips.push({ x: x - Math.sign(vx) * 90, y: y + 10, vx, vy, c: c2, t: 0, wob: Math.random() * 6, chase: true, shot: 0.3 });
  }
  for (let i = menuShips.length - 1; i >= 0; i--) {
    const m = menuShips[i];
    if (m.bolt) {
      m.t += dt; m.x += m.vx * dt; m.y += m.vy * dt;
      if (m.t > 0.6) { menuShips.splice(i, 1); continue; }
      const a = Math.atan2(m.vy, m.vx);
      for (let k = 0; k < 4; k++) {
        ctx.fillStyle = k === 0 ? '#ffffff' : m.c;
        ctx.fillRect(Math.round((m.x - Math.cos(a) * k * PIX) / PIX) * PIX, Math.round((m.y - Math.sin(a) * k * PIX) / PIX) * PIX, PIX, PIX);
      }
      continue;
    }
    m.t += dt; m.x += m.vx * dt; m.y += (m.vy + Math.sin(m.t * 2 + m.wob) * 40) * dt;
    if (m.x < -120 || m.x > W + 120) { menuShips.splice(i, 1); continue; }
    const ang = Math.atan2(m.vy + Math.cos(m.t * 2 + m.wob) * 80, m.vx);
    // engine flame
    ctx.fillStyle = Math.random() < 0.5 ? '#ff9f43' : '#ffd166';
    const fx = m.x - Math.cos(ang) * 8 * PIX, fy = m.y - Math.sin(ang) * 8 * PIX, fl = 1 + Math.floor(Math.random() * 3);
    for (let k = 0; k < fl; k++) ctx.fillRect(Math.round((fx - Math.cos(ang) * k * PIX) / PIX) * PIX, Math.round((fy - Math.sin(ang) * k * PIX) / PIX) * PIX, PIX, PIX);
    drawShipSprite(m.c, m.x, m.y, ang, 1);
    if (m.chase) { // pew pew
      m.shot -= dt;
      if (m.shot <= 0) { m.shot = 0.35 + Math.random() * 0.4; menuShips.push({ bolt: true, x: m.x + Math.cos(ang) * 8 * PIX, y: m.y + Math.sin(ang) * 8 * PIX, vx: Math.cos(ang) * 520, vy: Math.sin(ang) * 520, c: m.c, t: 0 }); }
    }
  }
}
function frame(now) {
  const dt = Math.min(0.1, (now - last) / 1000);
  if (phase === 'playing') watchFrameRate((now - last) / 1000);
  else if (lowQ) setLowQ(false);
  last = now; time += dt;
  SND.update();
  ctx.setTransform(DPR, 0, 0, DPR, 0, 0);
  scale = Math.min(W, H) / 600;

  if (phase !== 'playing' && (emotes.size || tethers.size || killMarks.length)) resetFx();
  if (phase === 'playing') {
    acc += dt;
    while (acc >= DT) { fixedTick(); acc -= DT; }
    if (acc > 0.25) acc = 0;
    const decay = Math.pow(0.0002, dt);
    offset.x *= decay; offset.y *= decay;
    const ip = interpPair();
    const list = shipsNow(ip);
    const mineArr = myShipArr();
    renderMe = null;
    if (me && mePrev && info && info.al) {
      const a = acc / DT;
      renderMe = {
        id: myId, x: mePrev.x + (me.x - mePrev.x) * a + offset.x, y: mePrev.y + (me.y - mePrev.y) * a + offset.y,
        vx: me.vx, vy: me.vy, angle: me.angle, aim: me.aim,
        flags: mineArr ? mineArr[7] : 1, beam: mineArr ? mineArr[8] : 0, mine: mineArr ? mineArr[9] : 0,
        hull: 100, shield: 100, cargo: mineArr ? mineArr[12] : 0,
        w: info.w, ch: mineArr ? mineArr[14] : 0, dn: mineArr ? mineArr[15] : 0,
      };
      if (me.boostT > 0) renderMe.flags |= 4;
      cam.x = renderMe.x; cam.y = renderMe.y;
    } else if (info && !info.al) {
      const killer = list.find(s => s.id === info.k && (s.flags & 1));
      if (killer) { cam.x += (killer.x - cam.x) * Math.min(1, dt * 4); cam.y += (killer.y - cam.y) * Math.min(1, dt * 4); }
    }
    const others = list.filter(s => s.id !== myId);
    const all = renderMe ? others.concat([renderMe]) : others;
    loopSounds(all);
    shake *= Math.pow(0.004, dt); if (shake < 0.2) shake = 0;
    const shX = (Math.random() * 2 - 1) * shake / scale, shY = (Math.random() * 2 - 1) * shake / scale;
    cam.x += shX; cam.y += shY;
    // hit-stop: effects crawl for a few frames and the view punches in. Input, physics and networking carry on.
    const fxDt = hitStop > 0 ? dt * 0.15 : dt;
    hitStop -= dt; punch *= Math.pow(0.002, dt);
    scale *= 1 + 0.05 * punch;
    tags = [];
    updateParticles(fxDt);
    beginWorld();
    drawBackground();
    drawMapEdge();
    drawCore();
    drawEvents();
    drawWalls();
    drawGates();
    drawBases();
    drawAsteroids(renderMe ? renderMe.mine : 0);
    drawSupply();
    drawLoot();
    drawPickups();
    drawMeteors();
    drawBeams(all);
    drawBossTells();
    drawProjectiles(ip, all);
    drawFreighter(ip);
    for (const s of others) drawShip(s, false);
    drawDrones(all);
    drawTethers(all);
    drawWarps(all);
    drawTraps();
    drawShots(fxDt);
    drawParticles();
    drawFxExtras(fxDt);
    drawKillMarks(dt);
    drawReticle(list, ip);
    drawFinalDelivery(list);
    drawNebulae();
    if (renderMe) drawShip(renderMe, true); // your own ship goes on top of blasts, smoke and flames
    drawEmotes();
    drawHitFeedback(dt);
    drawTwist();
    cam.x -= shX; cam.y -= shY;
    drawScreenEffects(dt);
    drawHeistAlarm(dt);
    const aimedBy = renderMe && sniperOn(list, renderMe);
    if (aimedBy) drawAimedWarning(aimedBy, renderMe);
    if (activeType('golden')) vignette('#ffd166', 0.45, 0.75, 0.16);
    if (info && !info.al) { ctx.fillStyle = 'rgba(12,10,38,0.4)'; ctx.fillRect(0, 0, W, H); }
    endWorld();
    drawMinimap(list.concat(renderMe ? [] : []));
    drawHud(list);
    drawStickGhosts();
    drawStick(sticks.L); drawStick(sticks.R);
    drawCrosshair();
  } else {
    idleT += dt;
    cam.x = Math.cos(idleT * 0.05) * 600; cam.y = Math.sin(idleT * 0.04) * 400;
    beginWorld();
    drawBackground();
    drawMenuShips(dt);
    endWorld();
  }
  requestAnimationFrame(frame);
}
setInputMode(inputMode);
requestAnimationFrame(frame);
connect();
