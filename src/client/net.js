// ---------- Networking ----------
// Session kept for 3 minutes, like the seat on the server: a phone that was locked or put down gets its ship, points
// and cash back by itself (the ship itself waits on the map for 30 s)
const REJOIN_MS = 180000, TV_REJOIN_MS = 300000; // a TV keeps its place for 5 minutes
const rejoinMs = () => tv ? TV_REJOIN_MS : REJOIN_MS;
let droppedAt = 0, lastMsgAt = 0;
function getSess() {
  try { const o = JSON.parse(localStorage.getItem('aa_sess') || 'null'); return o && Date.now() - o.at < (o.tv ? TV_REJOIN_MS : REJOIN_MS) ? o : null; } catch (_) { return null; }
}
function saveSess(tok) {
  try {
    const o = tok ? { code: lobbyCode, tok, at: Date.now() } : getSess();
    if (o && tv) { o.tv = 1; if (tvSet) o.set = tvSet; }
    if (o && lobbyCode) { o.code = lobbyCode; o.at = Date.now(); localStorage.setItem('aa_sess', JSON.stringify(o)); }
  } catch (_) {}
}
function clearSess() { try { localStorage.removeItem('aa_sess'); } catch (_) {} }
function showReconn(on) {
  $('reconn').classList.toggle('hidden', !on);
  if (on) $('reconnT').textContent = say(STRINGS.misc.reconnSub, { s: Math.max(0, Math.ceil((rejoinMs() - (Date.now() - droppedAt)) / 1000)) });
}
// For the menu's Rejoin button: the seat still waiting for this phone, or null
function lastSeat() { const o = getSess(); return o && !o.tv ? { code: o.code, left: Math.ceil((REJOIN_MS - (Date.now() - o.at)) / 1000) } : null; }
function rejoinSeat() { const o = getSess(); if (o && connected) sendMsg({ t: 'resume', code: o.code, tok: o.tok }); } // not connected: it happens by itself on connecting
let joinInstead = null; // typed the code of a lobby we still have a seat in: try the seat first
// ---------- This screen as a TV (Party Mode) ----------
// tvSet: the rules of the party this TV owns, kept with the session, so after a server restart it can open the same
// party again under the same code. null = not our party (a second TV that only watches).
let tvSet = null, tvRemake = null, tvRestarted = 0;
function tvCreate() { tvRestarted = 0; sendMsg({ t: 'create', tv: 1 }); }
function tvJoin(code) { sendMsg({ t: 'join', tv: 1, code }); }
function tvLeave() { clearSess(); tvSet = tvRemake = null; tvRestarted = 0; sendMsg({ t: 'leave' }); tvMode(0); }
// what the party looks like now; settings are sent back one by one once the new lobby stands
function tvRemember(m) {
  if (!tv) return;
  if (tvRemake) {
    const s = tvRemake; tvRemake = null;
    if (m.party !== myId || m.players.length) return;
    sendMsg({ t: 'mode', m: s.mode }); sendMsg({ t: 'len', m: s.len }); sendMsg({ t: 'twist', k: s.tw });
    for (const d of s.bots) sendMsg({ t: 'addbot', d });
    return;
  }
  tvSet = m.party === myId ? { mode: m.mode, len: m.len, tw: m.tw, bots: m.players.filter(p => p.bot).map(p => p.diff) } : null;
}
function giveUp(msg) { droppedAt = 0; showReconn(false); clearSess(); tvSet = tvRemake = null; if (tv) tvMode(0); showMenu(msg); }
// The free server sleeps when unused and can restart at any time, so connecting keeps retrying (1, 2, 3, then every 5 s)
let tries = 0, notice = '';
const waking = () => setMenuStatus(notice || (everConnected ? STRINGS.menu.reconnecting : STRINGS.menu.connecting));
function connect() {
  if (!everConnected && !tries) setMenuStatus(''); else waking();
  let sock, slow, stuck;
  const retry = () => setTimeout(connect, droppedAt ? 500 : Math.min(5000, 1000 * Math.max(1, tries++)));
  try { sock = ws = new WebSocket((location.protocol === 'https:' ? 'wss://' : 'ws://') + location.host); }
  catch (e) { retry(); return; }
  slow = setTimeout(waking, 1500); // an awake server answers well within this: only then say it is waking up
  stuck = setTimeout(() => { try { sock.close(); } catch (_) {} }, 20000);
  ws.onopen = () => {
    clearTimeout(slow); clearTimeout(stuck);
    connected = true; everConnected = true; tries = 0; lastMsgAt = Date.now(); setMenuStatus(phase === 'menu' ? notice : ''); updateButtons();
    const sess = getSess();
    if (sess) { setMenuStatus(STRINGS.menu.rejoining); sendMsg({ t: 'resume', code: sess.code, tok: sess.tok }); }
    else if (phase !== 'menu') giveUp(STRINGS.menu.lostLobby);
    notice = '';
  };
  ws.onmessage = e => { lastMsgAt = Date.now(); let m; try { m = JSON.parse(e.data); } catch (_) { return; } onMsg(m); };
  ws.onclose = () => {
    clearTimeout(slow); clearTimeout(stuck);
    const was = connected;
    connected = false; updateButtons();
    if (phase !== 'menu') {
      if (!droppedAt) droppedAt = Date.now();
      if (Date.now() - droppedAt > rejoinMs()) giveUp(STRINGS.menu.lostLobby);
      else showReconn(true);
    } else if (was) waking();
    if (was) tries = 0;
    retry();
  };
  ws.onerror = () => {};
}
function sendMsg(o) {
  if (o.t === 'join' && !o.tv && !joinInstead) {
    const s = getSess();
    if (s && !s.tv && String(s.code) === String(o.code)) { joinInstead = o; o = { t: 'resume', code: s.code, tok: s.tok }; }
  } if (ws && ws.readyState === 1) ws.send(JSON.stringify(o)); }
// A phone that switched from wifi to mobile keeps a socket that looks open but is dead, and closing it politely can
// take minutes: walk away from it and start a new one (the ship is kept for 30 s).
function abandon() {
  const sock = ws, closed = sock && sock.onclose;
  if (!closed) return;
  sock.onopen = sock.onmessage = sock.onclose = null;
  try { sock.close(); } catch (_) {}
  closed();
}
setInterval(() => {
  // the server answers a ping every second, so 5 silent seconds mean the connection is gone
  if (connected && document.visibilityState === 'visible' && Date.now() - lastMsgAt > 5000) abandon();
  if (connected) sendMsg({ t: 'p', c: performance.now() });
  if (connected && phase !== 'menu') saveSess();
  if (droppedAt) { if (Date.now() - droppedAt > rejoinMs()) giveUp(STRINGS.menu.lostLobby); else showReconn(true); }
}, 1000);
// Phones freeze the page in the background; a socket that went quiet is replaced right away on return
document.addEventListener('visibilitychange', () => {
  if (document.visibilityState === 'visible' && connected && Date.now() - lastMsgAt > 3000) abandon();
});

// On a TV the match goes through the broadcast first, which airs it a moment later (castIn, then airMsg)
function onMsg(m) {
  if (tv && phase === 'playing' && (m.t === 's' || m.t === 'world' || m.t === 'lobby') && typeof castIn === 'function') castIn(m);
  else airMsg(m);
}
function airMsg(m) {
  switch (m.t) {
    case 'welcome':
      if (!!m.tv !== !!tv) tvMode(m.tv);
      myId = m.id; lobbyCode = m.code;
      if (m.tv) { // a TV has no ship
        info = me = null; pending = []; droppedAt = 0; showReconn(false); setMenuStatus('');
        if (!m.resumed) { tvSet = tvRemake; if (phase !== 'menu') showLobby(); } // opened again after a restart: the old match is gone
      } else tvSet = tvRemake = null;
      saveSess(m.tok); joinInstead = null;
      if (m.resumed) { droppedAt = 0; showReconn(false); me = null; pending = []; snaps = []; setMenuStatus(''); }
      break;
    case 'resumeFail': {
      const s = getSess();
      clearSess();
      if (s && s.tv) { // the server restarted (or let go of us): open the party again, or watch the same lobby again
        if (s.set) { tvRemake = s.set; tvRestarted = 1; sendMsg({ t: 'create', tv: 1, want: s.code }); }
        else tvJoin(s.code);
        break;
      }
      if (joinInstead) { sendMsg(joinInstead); joinInstead = null; break; }
      if (phase !== 'menu') giveUp(STRINGS.menu.rejoinFail); else setMenuStatus(STRINGS.menu.rejoinFail);
      break;
    }
    case 'lobby':
      party = m.party || m.tv ? { party: m.party || 0, tv: m.tv || 0, soon: m.soon || 0 } : null;
      tvRemember(m);
      hostId = m.hostId; lobbyCode = m.code; mode = m.mode;
      lobbyOpts = { len: m.len, tw: m.tw, re: m.re || [] };
      players = new Map(m.players.map(p => [p.id, p]));
      if (m.state === 'playing') { if (phase !== 'playing') enterGame(); }
      else if (m.state === 'ended') { results = m.results; showEnd(); }
      else { if (phase !== 'lobby') showLobby(); renderLobby(); }
      break;
    case 'world': onWorld(m); break;
    case 'closed': giveUp(serverSay('errors', m.k)); break; // nobody came for a long time
    case 'error':
      if (tv && phase !== 'menu') { giveUp(serverSay('errors', m.k || m.msg)); break; } // the lobby we watched is gone
      setMenuStatus(serverSay('errors', m.k || m.msg)); break;
    case 'bye': // the server is restarting: every match on it is gone, so go back to the menu right away
      if (tv && tvSet) break; // a party TV waits for it and opens the same party again
      if (tv) tvMode(0);
      notice = STRINGS.menu.restarted || 'The server restarted, so that match ended.';
      droppedAt = 0; showReconn(false); clearSess();
      if (phase !== 'menu') showMenu(notice); else setMenuStatus(notice);
      break;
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
let lobbyOpts = { len: 15, tw: 'none', re: [] }, matchTw = 'none'; // lobby choices; the twist of the running match
function onWorld(m) {
  MAP_R = m.mapR; matchTw = m.tw || 'none';
  world = { ast: new Map(), walls: m.walls.map(w => ({ x1: w[0], y1: w[1], x2: w[2], y2: w[3], r: w[4] })), neb: m.neb, gates: m.gates };
  for (const a of m.ast) setAst(a);
  gunReset(m.gun);
}
const astR = a => a.r * (0.55 + 0.45 * Math.sqrt(Math.max(0, a.amount) / a.max));
function rockList() {
  const out = [];
  for (const a of world.ast.values()) if (a.amount > 0) out.push({ x: a.x, y: a.y, r: astR(a) });
  return out;
}

// ---------- Other ships' timeline ----------
// Ships are drawn a little in the past, between two snapshots. Snapshots are placed by the server's clock (so uneven
// arrival doesn't make ships speed up and slow down), and how far in the past follows the connection: about 100 ms
// when it is good, up to 250 ms when snapshots come late, changing too gently to notice.
let clockOff = null, lastSt = 0, lastSnapT = 0, lateness = [], interpWant = 110, interpDelay = 110, delayAt = 0;
function snapTime(st, now) {
  const d = now - st * 1000;
  if (clockOff === null || Math.abs(d - clockOff) > 1500) { clockOff = d; lateness = []; lastSnapT = 0; }
  else {
    clockOff += (d - clockOff) * (d < clockOff ? 0.2 : 0.02);
    // how far behind we had to be to still have a newer snapshot to move towards when this one arrived
    lateness.push(now - clockOff - lastSt * 1000);
    if (lateness.length > 60) lateness.shift();
    const worst = lateness.slice().sort((a, b) => b - a)[Math.min(2, lateness.length - 1)]; // one hiccup alone is ignored
    const target = Math.max(100, Math.min(250, worst + 15));
    interpWant = target > interpWant ? target : Math.max(target, interpWant - 0.5);
  }
  lastSt = st;
  return (lastSnapT = Math.max(lastSnapT + 1, st * 1000 + clockOff));
}
function interpTime() { // the moment to draw the other ships at
  if (tv) return cast.replay && typeof castClock === 'function' ? castClock() : performance.now() - 160; // snapshots come every 100 ms
  const now = performance.now(), dt = Math.max(0, Math.min(100, now - delayAt));
  delayAt = now;
  interpDelay += Math.max(-0.03 * dt, Math.min(0.1 * dt, interpWant - interpDelay));
  return now - interpDelay;
}

function onSnapshot(m) {
  const now = performance.now();
  const ships = new Map(); for (const a of m.sh) ships.set(a[0], a);
  // the server leaves out whatever has not changed since its last snapshot
  const last = !m.full && snaps.length ? snaps[snaps.length - 1] : null;
  const shots = m.pj || (last ? last.shots : []), mines = m.mn || (last ? last.mines : []);
  let pj = last && !m.pj && !m.mn ? last.pj : new Map();
  if (!pj.size) { for (const b of shots) pj.set(b[0], b); for (const b of mines) pj.set(b[0], b); }
  if (m.full) clockOff = null;
  snaps.push({ t: m.st !== undefined ? snapTime(m.st, now) : now, ships, pj, shots, mines, fr: m.fr !== undefined ? m.fr : last ? last.fr : 0 });
  if (m.st !== undefined) srvClock = { st: m.st, at: now };
  if (snaps.length > 40) snaps.shift();
  for (const d of m.ad) {
    if (d.length === 1) world.ast.delete(d[0]);
    else if (d.length === 2) { const a = world.ast.get(d[0]); if (a) a.amount = d[1]; }
    else setAst(d);
  }
  if (m.bs) bases = m.bs; if (m.lt) loot = m.lt; if (m.pk) pickups = m.pk;
  meteors = (m.mt || []).map(a => ({ x: a[0], y: a[1], t: a[2] / 10, at: now }));
  if (tv) { // no ship of our own: nothing below this applies
    if (m.g) onGlobal(m.g);
    for (const f of m.fx) onFx(f);
    return;
  }
  const wasAlive = info && info.al;
  const prevInfo = info;
  info = m.full ? m.me : { ...info, ...m.me };
  if (prevInfo && phase === 'playing') {
    if (info.al && !prevInfo.al) {
      SND.play('respawn');
      if (info.ud) toast(say(STRINGS.toast.underdog, { n: info.ud === 2 ? 35 : 20 }));
      const hunted = info.rv && players.get(info.rv); // the name now: they may have left by the time the toast shows
      if (hunted) { const name = hunted.name; setTimeout(() => toast(say(STRINGS.toast.revengeHunt, { name })), info.ud ? 2600 : 0); }
    }
    if (info.lk && info.lk !== prevInfo.lk) SND.play('lock');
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

  gunSnapshot();
  if (!info.al) {
    me = null; pending = []; gunCd = 0;
    if (wasAlive) { boardOpen = true; }
    return;
  }
  if (wasAlive === 0) boardOpen = false;
  const mine = ships.get(myId);
  if (!mine) return;
  mine[7] &= ~4; // your own flame follows your thumb (main.js adds it back from `me`), not the server's late answer
  const srv = { x: mine[1], y: mine[2], vx: mine[3], vy: mine[4], angle: mine[5], aim: mine[6],
    boostT: info.bt, boostCd: info.bc || 0, en: info.en, bl: info.bl, bd: info.bd || 0, oc: info.oc || 0, rg: info.rg || 1, hv: info.hv || 0, wt: info.wt || 0, dis: info.dis, acc: info.acc, spd: info.spd };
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
    const fin = g.fin || 180; // {time} = length of the final phase, e.g. 3:00 or 1:00
    const txt = say((STRINGS.events[type] || [])[e[6] ? 0 : 1] || '', { time: `${Math.floor(fin / 60)}:${String(Math.round(fin % 60)).padStart(2, '0')}` });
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
