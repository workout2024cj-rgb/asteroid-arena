// ---------- Networking ----------
// Session kept for 30 s so a dropped phone (lock screen, app switch, bad signal) can rejoin its own ship
const REJOIN_MS = 30000;
let droppedAt = 0, lastMsgAt = 0;
function getSess() {
  try { const o = JSON.parse(localStorage.getItem('aa_sess') || 'null'); return o && Date.now() - o.at < REJOIN_MS ? o : null; } catch (_) { return null; }
}
function saveSess(tok) {
  try {
    const o = tok ? { code: lobbyCode, tok, at: Date.now() } : getSess();
    if (o && lobbyCode) { o.code = lobbyCode; o.at = Date.now(); localStorage.setItem('aa_sess', JSON.stringify(o)); }
  } catch (_) {}
}
function clearSess() { try { localStorage.removeItem('aa_sess'); } catch (_) {} }
function showReconn(on) {
  $('reconn').classList.toggle('hidden', !on);
  if (on) $('reconnT').textContent = `Your ship is waiting with shields up · ${Math.max(0, Math.ceil((REJOIN_MS - (Date.now() - droppedAt)) / 1000))}s`;
}
function giveUp(msg) { droppedAt = 0; showReconn(false); clearSess(); showMenu(msg); }
function connect() {
  setMenuStatus(everConnected ? 'Reconnecting…' : 'Connecting… (a sleeping server can take about a minute to wake up)');
  try { ws = new WebSocket((location.protocol === 'https:' ? 'wss://' : 'ws://') + location.host); }
  catch (e) { setTimeout(connect, 3000); return; }
  ws.onopen = () => {
    connected = true; everConnected = true; lastMsgAt = Date.now(); setMenuStatus(''); updateButtons();
    const sess = getSess();
    if (sess) { setMenuStatus('Rejoining your match…'); sendMsg({ t: 'resume', code: sess.code, tok: sess.tok }); }
    else if (phase !== 'menu') giveUp('Lost connection to the lobby.');
  };
  ws.onmessage = e => { lastMsgAt = Date.now(); let m; try { m = JSON.parse(e.data); } catch (_) { return; } onMsg(m); };
  ws.onclose = () => {
    const was = connected;
    connected = false; updateButtons();
    if (phase !== 'menu') {
      if (!droppedAt) droppedAt = Date.now();
      if (Date.now() - droppedAt > REJOIN_MS) giveUp('Lost connection to the lobby.');
      else showReconn(true);
    }
    setTimeout(connect, was || droppedAt ? 500 : 3000);
  };
  ws.onerror = () => {};
}
function sendMsg(o) { if (ws && ws.readyState === 1) ws.send(JSON.stringify(o)); }
setInterval(() => {
  if (connected) sendMsg({ t: 'p', c: performance.now() });
  if (connected && phase !== 'menu') saveSess();
  if (droppedAt) { if (Date.now() - droppedAt > REJOIN_MS) giveUp('Lost connection to the lobby.'); else showReconn(true); }
}, 1000);
// Phones freeze the page in the background; a socket that went quiet is replaced right away on return
document.addEventListener('visibilitychange', () => {
  if (document.visibilityState === 'visible' && ws && connected && Date.now() - lastMsgAt > 3000) { try { ws.close(); } catch (_) {} }
});

function onMsg(m) {
  switch (m.t) {
    case 'welcome':
      myId = m.id; lobbyCode = m.code; saveSess(m.tok);
      if (m.resumed) { droppedAt = 0; showReconn(false); me = null; pending = []; snaps = []; setMenuStatus(''); }
      break;
    case 'resumeFail':
      clearSess();
      if (phase !== 'menu') giveUp('Could not rejoin: the match moved on without you.'); else setMenuStatus('');
      break;
    case 'lobby':
      hostId = m.hostId; lobbyCode = m.code; mode = m.mode;
      players = new Map(m.players.map(p => [p.id, p]));
      if (m.state === 'playing') { if (phase !== 'playing') enterGame(); }
      else if (m.state === 'ended') { results = m.results; showEnd(); }
      else { if (phase !== 'lobby') showLobby(); renderLobby(); }
      break;
    case 'world': onWorld(m); break;
    case 'error': setMenuStatus(m.msg); break;
    case 's': onSnapshot(m); break;
    case 'P': rtt = rtt ? rtt * 0.7 + (performance.now() - m.c) * 0.3 : performance.now() - m.c; break;
  }
}

function makeShape(id) {
  let s = id * 9301 + 49297;
  const rnd = () => { s = (s * 9301 + 49297) % 233280; return s / 233280; };
  const n = 9 + Math.floor(rnd() * 4), pts = [];
  for (let i = 0; i < n; i++) { const a = (i / n) * Math.PI * 2; pts.push([Math.cos(a), Math.sin(a), 0.78 + rnd() * 0.32]); }
  const specks = [];
  for (let i = 0; i < 4; i++) specks.push([rnd() * 1.2 - 0.6, rnd() * 1.2 - 0.6, 0.08 + rnd() * 0.1]);
  return { pts, specks, rot: rnd() * Math.PI * 2 };
}
function setAst(a) {
  const old = world.ast.get(a[0]);
  world.ast.set(a[0], { id: a[0], ti: a[1], x: a[2], y: a[3], r: a[4], amount: a[5], max: a[6], shape: old ? old.shape : makeShape(a[0]) });
}
function onWorld(m) {
  MAP_R = m.mapR;
  world = { ast: new Map(), walls: m.walls.map(w => ({ x1: w[0], y1: w[1], x2: w[2], y2: w[3], r: w[4] })), neb: m.neb, gates: m.gates };
  for (const a of m.ast) setAst(a);
}
const astR = a => a.r * (0.55 + 0.45 * Math.sqrt(Math.max(0, a.amount) / a.max));
function rockList() {
  const out = [];
  for (const a of world.ast.values()) if (a.amount > 0) out.push({ x: a.x, y: a.y, r: astR(a) });
  return out;
}

function onSnapshot(m) {
  const now = performance.now();
  const ships = new Map(); for (const a of m.sh) ships.set(a[0], a);
  const pj = new Map(); for (const b of m.pj) pj.set(b[0], b);
  snaps.push({ t: now, ships, pj, fr: m.fr });
  if (m.st !== undefined) srvClock = { st: m.st, at: now };
  if (snaps.length > 40) snaps.shift();
  for (const d of m.ad) { if (d.length === 1) world.ast.delete(d[0]); else setAst(d); }
  bases = m.bs; loot = m.lt; pickups = m.pk || [];
  meteors = (m.mt || []).map(a => ({ x: a[0], y: a[1], t: a[2] / 10, at: now }));
  const wasAlive = info && info.al;
  const prevInfo = info;
  info = m.me;
  if (prevInfo && phase === 'playing') {
    if (info.al && !prevInfo.al) {
      SND.play('respawn');
      if (info.ud) toast(`UNDERDOG: +${info.ud === 2 ? 35 : 20}% damage & extra hull until your next kill`);
      if (info.rv && players.get(info.rv)) setTimeout(() => toast(`REVENGE: get ${players.get(info.rv).name} for +$250`), info.ud ? 2600 : 0);
    }
    if (info.lk && info.lk !== prevInfo.lk) SND.play('lock');
    if (info.bt > 0 && !(prevInfo.bt > 0)) SND.play('boost');
    if (info.dc < prevInfo.dc && info.al) SND.play('decoy');
    if (info.c < prevInfo.c - 0.5 && info.al) SND.play('cash');
  }
  if (info.al) {
    const hp = info.h + info.s;
    if (prevHp >= 0 && hp < prevHp - 0.5) {
      const d = prevHp - hp;
      SND.play('hurt', Math.min(1.2, 0.5 + d / 30));
      addShake(Math.min(7, 2 + d / 6));
      hurt = Math.min(0.55, hurt + 0.12 + d / 60);
    }
    prevHp = hp;
  } else {
    if (wasAlive) addShake(14);
    prevHp = -1;
  }
  if (m.g) onGlobal(m.g);
  for (const f of m.fx) onFx(f);

  if (!info.al) {
    me = null; pending = [];
    if (wasAlive) { boardOpen = true; }
    return;
  }
  if (wasAlive === 0) boardOpen = false;
  const mine = ships.get(myId);
  if (!mine) return;
  const srv = { x: mine[1], y: mine[2], vx: mine[3], vy: mine[4], angle: mine[5], aim: mine[6],
    boostT: info.bt, boostCd: info.bc || 0, en: info.en, bl: info.bl, bd: info.bd || 0, oc: info.oc || 0, rg: info.rg || 1, hv: info.hv || 0, dis: info.dis, acc: info.acc, spd: info.spd };
  pending = pending.filter(p => p.seq > m.a);
  if (!me) { me = { ...srv }; mePrev = { ...srv }; offset.x = 0; offset.y = 0; return; }
  const ox = me.x, oy = me.y;
  me = { ...srv };
  const rocks = rockList();
  for (const p of pending) step(me, p.inp, DT, world.walls, rocks);
  const dx = me.x - ox, dy = me.y - oy;
  if (Math.hypot(dx, dy) > 250) { offset.x = 0; offset.y = 0; mePrev = { ...me }; }
  else { offset.x -= dx; offset.y -= dy; mePrev.x += dx; mePrev.y += dy; }
}

let finalPlayed = false;
function onGlobal(g) {
  if (g.tl <= g.fin && g.tl > 0 && !finalPlayed && global) SND.play('final');
  finalPlayed = g.tl <= g.fin;
  global = g;
  for (const e of g.ev) {
    const type = EVENT_TYPES[e[1]], key = e[0] + ':' + e[6];
    if (seenEvents.has(key)) continue;
    seenEvents.add(key);
    const txt = (EVENT_TEXT[type] || [])[e[6] ? 0 : 1];
    if (txt) { toast(txt); SND.play('alarm'); }
  }
}
function leaderId() {
  if (!global) return 0;
  let best = null;
  for (const r of global.lb) if (r[1] > 0 && (!best || r[1] > best[1])) best = r;
  return best ? best[0] : 0;
}
function pname(id) { const p = players.get(id); return p ? p.name : '?'; }
function pcolor(id) { const p = players.get(id); return p ? p.color : '#ffffff'; }
function onFx(f) {
  const [type] = f;
  if (type === 'x' && f[5]) { shipExplosion(f[1], f[2], f[5]); SND.play('boom', f[5] === myId ? 1.2 : 1, f[1], f[2]); return; }
  if (type === 'x') {
    const [, x, y, size, ti] = f;
    SND.play(size >= 3 ? 'rockBig' : 'rock', 1, x, y);
    const color = ti >= 0 ? ORE_COLORS[ti].spec : null;
    const n = size >= 5 ? 70 : size >= 3 ? 40 : 14;
    for (let i = 0; i < n; i++) {
      const a = Math.random() * Math.PI * 2, s = (size >= 3 ? 60 : 30) + Math.random() * (size * 60);
      addParticle(x, y, Math.cos(a) * s, Math.sin(a) * s, 0.5 + Math.random() * 0.7,
        color || (Math.random() < 0.5 ? '#ffb15a' : '#ff6b3d'), size >= 3 ? 3 : 2);
    }
    if (size >= 3) addParticle(x, y, 0, 0, 0.35, 'flash', size * 22);
  } else if (type === 'h') {
    const [, x, y, k] = f;
    SND.play('hit', 0.8, x, y);
    const c = k === 3 ? '#7df9ff' : k === 4 ? '#ff4d4d' : k === 7 ? '#ffffff' : '#fff3c4';
    for (let i = 0; i < 6; i++) { const a = Math.random() * Math.PI * 2, s = 60 + Math.random() * 120; addParticle(x, y, Math.cos(a) * s, Math.sin(a) * s, 0.25, c, 2); }
  } else if (type === 'd') {
    const [, x, y, pts, pid] = f;
    if (pid === myId) { floaters.push({ x, y, text: `+${pts.toLocaleString()}`, life: 1.6, max: 1.6, color: '#ffd166', size: 18 }); SND.play('coin'); }
  } else if (type === 'k') {
    killfeed.push({ k: f[1], v: f[2], w: f[3], t: performance.now() });
    if (killfeed.length > 4) killfeed.shift();
  } else if (type === 'w') {
    SND.play('warp', 1, f[1], f[2]);
    for (let i = 0; i < 20; i++) { const a = Math.random() * Math.PI * 2, s = 80 + Math.random() * 120; addParticle(f[1], f[2], Math.cos(a) * s, Math.sin(a) * s, 0.5, '#c77dff', 2); }
  } else if (type === 'm') {
    toast(f[1]); SND.play('blip');
  } else if (type === 'sn') {
    shots.push({ x1: f[1], y1: f[2], x2: f[3], y2: f[4], color: pcolor(f[5]), life: 0.4, max: 0.4 });
    addParticle(f[1], f[2], 0, 0, 0.15, 'flash', 14);
    SND.play('sniper', f[5] === myId ? 1 : 0.9, f[1], f[2]);
    if (f[5] === myId) addShake(3);
  } else if (type === 'hm') { // my shot landed
    if (f[1] !== myId) return;
    const [, , x, y, amt, hull] = f;
    hitMarks.push({ x, y, life: 0.22, hull });
    SND.play('hm', 1, undefined, undefined, hull);
    const near = dmgNums.find(d => Math.hypot(d.x - x, d.y - y) < 70 && d.age < 0.45);
    if (near) { near.amt += amt; near.x = x; near.y = y; near.age = 0; near.life = 0.8; near.hull = near.hull || hull; }
    else dmgNums.push({ x, y, amt, life: 0.8, age: 0, hull, rise: 0 });
  } else if (type === 'kb') { // a kill with its rewards
    const [, kid, vid, cash, stolen, leader, streak] = f;
    if (kid === myId) {
      const now = performance.now();
      multi = now - lastKillAt < 4500 ? multi + 1 : 1;
      lastKillAt = now;
      const multiTxt = ['', '', 'DOUBLE KILL', 'TRIPLE KILL', 'QUAD KILL'][multi] || (multi > 4 ? 'RAMPAGE' : '');
      const streakTxt = streak >= 8 ? `GODLIKE · ${streak} STREAK` : streak >= 5 ? `UNSTOPPABLE · ${streak} STREAK` : streak >= 3 ? `${streak} KILL STREAK` : '';
      banner(multiTxt || streakTxt, leader ? 'LEADER DOWN' : 'ELIMINATED',
        `${pname(vid)} · +$${cash}${stolen ? ` · +${stolen.toLocaleString()} pts` : ''}`);
      addShake(5);
      SND.play('kill', 1, undefined, undefined, multi);
      setTimeout(() => SND.play('cash', 0.8), 260);
    }
    if (vid === myId) { lostPts = stolen; SND.play('death'); }
  } else if (type === 'ch') { // chain lightning path
    const pts = [];
    for (let i = 2; i + 1 < f.length; i += 2) pts.push([f[i], f[i + 1]]);
    arcs.push({ pts, color: pcolor(f[1]), life: 0.28, max: 0.28 });
    if (pts.length) SND.play('chain', 1, pts[0][0], pts[0][1]);
    for (let i = 1; i < pts.length; i++) for (let j = 0; j < 5; j++) {
      const a = Math.random() * Math.PI * 2, sp = 50 + Math.random() * 100;
      addParticle(pts[i][0], pts[i][1], Math.cos(a) * sp, Math.sin(a) * sp, 0.3, '#bfe9ff', 2);
    }
    if (f[1] === myId) addShake(2);
  } else if (type === 'gx') { // gravity well detonation
    const [, x, y, owner] = f;
    rings.push({ x, y, r0: 20, r1: 200, life: 0.5, max: 0.5, color: '#c77dff', w: 8 });
    SND.play('gblast', 1, x, y);
    rings.push({ x, y, r0: 40, r1: 200, life: 0.4, max: 0.4, color: '#ffffff', w: 3 });
    rings.push({ x, y, r0: 240, r1: 10, life: 0.3, max: 0.3, color: '#7df9ff', w: 3 });
    addParticle(x, y, 0, 0, 0.35, 'flash', 70);
    for (let i = 0; i < 60; i++) { const a = Math.random() * Math.PI * 2, sp = 100 + Math.random() * 320; addParticle(x, y, Math.cos(a) * sp, Math.sin(a) * sp, 0.7, Math.random() < 0.5 ? '#c77dff' : '#ffffff', 3); }
    for (let i = 0; i < 9; i++) { const a = Math.random() * Math.PI * 2, sp = 150 + Math.random() * 200; addParticle(x, y, Math.cos(a) * sp, Math.sin(a) * sp, 1, '#8a6cb8', 6, { shard: true, rot: Math.random() * 6, vr: (Math.random() - 0.5) * 14 }); }
    if (Math.hypot(x - cam.x, y - cam.y) < 700) addShake(owner === myId ? 8 : 5);
  } else if (type === 'mi') { // meteor impact
    const [, x, y] = f;
    rings.push({ x, y, r0: 10, r1: 110, life: 0.45, max: 0.45, color: '#ff9f43', w: 6 });
    SND.play('meteor', 1, x, y);
    addParticle(x, y, 0, 0, 0.25, 'flash', 34);
    for (let i = 0; i < 26; i++) { const a = Math.random() * Math.PI * 2, sp = 60 + Math.random() * 240; addParticle(x, y, Math.cos(a) * sp, Math.sin(a) * sp, 0.6, Math.random() < 0.5 ? '#ff9f43' : '#ffd166', 3); }
    for (let i = 0; i < 6; i++) { const a = Math.random() * Math.PI * 2, sp = 100 + Math.random() * 160; addParticle(x, y, Math.cos(a) * sp, Math.sin(a) * sp, 0.9, '#7a5a40', 5, { shard: true, rot: Math.random() * 6, vr: (Math.random() - 0.5) * 12 }); }
    if (Math.hypot(x - cam.x, y - cam.y) < 500) addShake(4);
  } else if (type === 'dp') { // holo decoy pops
    const [, x, y, owner] = f;
    rings.push({ x, y, r0: 5, r1: 60, life: 0.35, max: 0.35, color: '#7df9ff', w: 3 });
    SND.play('pop', 1, x, y);
    for (let i = 0; i < 18; i++) { const a = Math.random() * Math.PI * 2, sp = 50 + Math.random() * 150; addParticle(x, y, Math.cos(a) * sp, Math.sin(a) * sp, 0.5, i % 2 ? '#7df9ff' : pcolor(owner), 2); }
  } else if (type === 'dk') { // a drone was shot down
    const [, x, y, owner] = f;
    rings.push({ x, y, r0: 4, r1: 34, life: 0.3, max: 0.3, color: pcolor(owner), w: 3 });
    addParticle(x, y, 0, 0, 0.15, 'flash', 16);
    for (let i = 0; i < 12; i++) { const a = Math.random() * Math.PI * 2, sp = 60 + Math.random() * 160; addParticle(x, y, Math.cos(a) * sp, Math.sin(a) * sp, 0.45, i % 2 ? '#ffffff' : pcolor(owner), 2); }
    SND.play('droneDown', 1, x, y);
  } else if (type === 'pk') { // you picked something up: 0 decoy, 1 bubble, 2 overcharge
    if (f[1] === myId) { toast(['Holo Decoy +1', 'Bubble shield up', 'Overcharge!'][f[2] || 0]); SND.play('pickup'); }
  } else if (type === 'fl') { // core solar flare
    rings.push({ x: 0, y: 0, r0: 40, r1: CORE_R, life: 0.6, max: 0.6, color: '#ff8a3d', w: 18 });
    if (Math.hypot(cam.x, cam.y) < CORE_R + 300) addShake(8);
  }
}
