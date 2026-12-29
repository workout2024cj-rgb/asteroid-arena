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
// Everything in the world, at `cam` and `scale`: ships in `list`, your own on top when renderMe is set. The TV draws with it too.
function drawWorld(list, ip, dt, fxDt) {
  const others = list.filter(s => s.id !== myId);
  const all = renderMe ? others.concat([renderMe]) : others;
  shake *= Math.pow(0.004, dt); if (shake < 0.2) shake = 0;
  const shX = (Math.random() * 2 - 1) * shake / scale, shY = (Math.random() * 2 - 1) * shake / scale;
  cam.x += shX; cam.y += shY;
  punch *= Math.pow(0.002, dt);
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
  drawBubblePops(all);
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
}
function frame(now) {
  requestAnimationFrame(frame); // first, so one drawing error can never freeze the picture
  const dt = Math.min(0.1, (now - last) / 1000);
  if (phase === 'playing') watchFrameRate((now - last) / 1000);
  else if (lowQ) setLowQ(false);
  last = now; time += dt * (tv ? cast.rate : 1); // a slow-motion replay slows everything that moves by the clock
  SND.update();
  ctx.setTransform(DPR, 0, 0, DPR, 0, 0);
  scale = Math.min(W, H) / 600;

  if (phase !== 'playing' && (emotes.size || tethers.size || killMarks.length)) resetFx();
  if (tv && cast.on && typeof castFrame === 'function') castFrame(dt);
  else if (phase === 'playing') {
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
      liveAim(renderMe);
      cam.x = renderMe.x; cam.y = renderMe.y;
    } else if (info && !info.al) {
      const killer = list.find(s => s.id === info.k && (s.flags & 1));
      if (killer) { cam.x += (killer.x - cam.x) * Math.min(1, dt * 4); cam.y += (killer.y - cam.y) * Math.min(1, dt * 4); }
    }
    loopSounds(renderMe ? list.filter(o => o.id !== myId).concat([renderMe]) : list.filter(o => o.id !== myId));
    // hit-stop: effects crawl for a few frames and the view punches in. Input, physics and networking carry on.
    const fxDt = hitStop > 0 ? dt * 0.15 : dt;
    hitStop -= dt;
    drawWorld(list, ip, dt, fxDt);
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
    endWorld();
  }
}
setInputMode(inputMode);
requestAnimationFrame(frame);
connect();
