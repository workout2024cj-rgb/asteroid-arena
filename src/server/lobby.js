// ---------- TV viewers (Party Mode, contract in .team/PARTY_MODE.md section 3) ----------
// A TV watches: it lives in l.viewers, never in l.players, so it takes no ship slot. l.party = id of the TV that owns the lobby.
const envS = (k, d) => (Number(process.env[k]) || d) * 1000; // testing only: shorter waits
const TV_GONE_MS = envS('TV_GONE_S', 10);    // the TV may be gone this long before a player gets the host buttons
const TV_KEEP_MS = envS('TV_KEEP_S', 300);   // and this long before it loses its place
const TV_IDLE_MS = envS('TV_IDLE_S', 1200);  // a TV alone in a lobby or on the end screen is sent home
const TV_ALONE_MS = envS('TV_ALONE_S', 60);  // every human left: the match goes on this long
const TV_SOON_MS = 20000, TV_REMATCH_MS = 25000, MAX_VIEWERS = 2;
const viewers = l => l.viewers ? [...l.viewers.values()] : [];
const everyone = l => [...l.players.values(), ...viewers(l)];
// is someone at the host buttons? (a TV that just dropped out keeps them for a moment)
function hostHere(l) {
  const h = l.players.get(l.hostId), v = l.viewers && l.viewers.get(l.hostId);
  return h ? !!h.ws : !!v && (!!v.ws || Date.now() - v.awayAt < TV_GONE_MS);
}
function passHost(l) {
  const v = l.viewers && l.viewers.get(l.party), h = humans(l).find(q => q.ws) || (v ? null : humans(l)[0]);
  l.hostId = v && v.ws ? v.id : h ? h.id : v ? v.id : null;
}
function addViewer(ws, l, owner) {
  const v = { id: nextPlayerId++, tv: 1, ws, tok: newToken(), awayAt: 0, sent: null, fx: [], ad: [], g: '' };
  l.viewers = l.viewers || new Map(); l.viewers.set(v.id, v);
  if (owner) l.party = l.hostId = v.id;
  l.emptySince = null;
  ws.viewer = v; ws.lobby = l;
  send(ws, { t: 'welcome', id: v.id, code: l.code, tok: v.tok, tv: 1 });
  broadcastLobby(l);
  if (l.state === 'playing') sendWorld(l, v);
}
function removeViewer(l, v) {
  l.viewers.delete(v.id);
  if (l.party === v.id) { l.party = 0; l.soon = 0; }
  if (l.hostId === v.id) passHost(l);
  if (!wipeIfEmpty(l)) broadcastLobby(l);
}
function wipeIfEmpty(l) {
  if (humans(l).length || viewers(l).length) return false;
  l.players.clear();
  l.state = 'lobby'; l.hostId = null; l.party = 0; l.soon = 0;
  l.world = null; l.proj = []; l.loot = []; l.events = []; l.decoys = []; l.pickups = []; l.bases = new Map(); l.freighter = null;
  l.emptySince = Date.now();
  return true;
}
// once a second, for lobbies with a TV in them
function tvTimers(l, now) {
  for (const v of viewers(l)) if (!v.ws && now - v.awayAt > TV_KEEP_MS) removeViewer(l, v);
  if (!viewers(l).length) return;
  if (!hostHere(l) && humans(l).some(q => q.ws)) { passHost(l); broadcastLobby(l); }
  if (l.soon && now - l.soon > TV_SOON_MS) { l.soon = 0; broadcastLobby(l); }
  const n = humans(l);
  if (n.length) l.aloneAt = 0;
  else if (l.state === 'playing' && l.hadHumans) {
    l.aloneAt = l.aloneAt || now;
    if (now - l.aloneAt > TV_ALONE_MS) endMatch(l);
  }
  if (l.state === 'playing' || n.some(q => q.ws)) l.idleAt = 0;
  else if (now - (l.idleAt = l.idleAt || now) > TV_IDLE_MS) {
    for (const v of viewers(l)) if (v.ws) { send(v.ws, { t: 'closed', k: 'tvIdle' }); v.ws.lobby = v.ws.viewer = null; }
    lobbies.delete(l.code);
    return;
  }
  if (l.party) rematchIfReady(l); // the votes may have been in before the rematch was allowed
}

// ---------- Lobby ----------
function teamKey(l, p) { return l.mode === 'team' ? 't' + p.teamIdx : 'p' + p.id; }
function recolor(l) {
  for (const p of l.players.values()) {
    p.color = l.mode === 'team' ? TEAM_COLORS[p.teamIdx] : FFA_COLORS[p.slot];
    p.team = teamKey(l, p);
  }
}
function smallerTeam(l, exclude) {
  const c = [0, 0];
  for (const p of l.players.values()) if (p !== exclude) c[p.teamIdx]++;
  return c[0] <= c[1] ? 0 : 1;
}
function lobbyMsg(l) {
  return JSON.stringify({
    t: 'lobby', code: l.code, hostId: l.hostId, state: l.state, mode: l.mode,
    len: (l.dur || MATCH_SECONDS) / 60, tw: l.twistPick || 'none', re: l.state === 'ended' && l.re ? [...l.re] : [],
    players: [...l.players.values()].map(p => ({
      id: p.id, name: p.name, sk: p.sk, color: p.color, slot: p.slot, ti: p.teamIdx, bot: p.bot ? 1 : 0, diff: p.diff, away: !p.bot && !p.ws ? 1 : 0,
    })),
    results: l.state === 'ended' ? l.results : null,
    ...(l.party || viewers(l).length ? { party: l.party || 0, tv: viewers(l).filter(v => v.ws).length, soon: l.soon ? 1 : 0 } : null),
  });
}
function broadcastLobby(l) {
  const msg = lobbyMsg(l);
  for (const p of everyone(l)) send(p.ws, msg);
}
// everyone who is still connected tapped Rematch: straight into the next match
function rematchIfReady(l) {
  const here = humans(l).filter(q => q.ws);
  if (l.state !== 'ended' || !here.length || !l.re || !here.every(q => l.re.has(q.id))) return false;
  if (l.party && (l.players.size < 2 || Date.now() - l.endedAt < TV_REMATCH_MS)) return false; // the TV shows the end first
  startMatch(l);
  return true;
}
function freeSlot(l) {
  const used = new Set([...l.players.values()].map(p => p.slot));
  let s = 0; while (used.has(s)) s++;
  return s;
}
function makePlayer(l, name, ws, bot, diff) {
  const names = new Set([...l.players.values()].map(p => p.name));
  if (names.has(name)) {
    const base = name.slice(0, 10); let i = 2;
    while (names.has(base + i)) i++;
    name = base + i;
  }
  const p = {
    id: nextPlayerId++, name, sk: [0, 0], ws, bot: !!bot, tok: bot ? null : newToken(), awayAt: 0, diff: diff || 0, slot: freeSlot(l), teamIdx: 0,
    queue: [], lastSeq: 0, lastInput: { mx: 0, my: 0, ax: 0, ay: 0, b: 0 }, lastInputAt: 0,
  };
  p.teamIdx = smallerTeam(l, p);
  l.players.set(p.id, p);
  recolor(l);
  resetForMatch(p);
  return p;
}
// ship look chosen on the phone: [paint 0-7, trail 0-5]; looks only, so anything odd is just the plain ship
function cleanLook(v) {
  const n = (x, max) => Number.isInteger(x) && x >= 0 && x <= max ? x : 0;
  return Array.isArray(v) ? [n(v[0], 7), n(v[1], 5)] : [0, 0];
}
function addHuman(ws, l, rawName, look) {
  const p = makePlayer(l, cleanName(rawName), ws, false, 0);
  p.sk = cleanLook(look);
  l.emptySince = null; l.hadHumans = true;
  if (l.hostId === null) l.hostId = p.id;
  ws.player = p; ws.lobby = l;
  send(ws, { t: 'welcome', id: p.id, code: l.code, tok: p.tok });
  if (l.state === 'playing') joinMidMatch(l, p);
  broadcastLobby(l);
  if (l.state === 'playing') sendWorld(l, p);
}
function addBot(l, diff) {
  const used = new Set([...l.players.values()].map(p => p.name));
  const name = BOT_NAMES.find(n => !used.has(n)) || 'Bot';
  const p = makePlayer(l, name, null, true, diff);
  if (l.state === 'playing') joinMidMatch(l, p);
  return p;
}
function removePlayer(l, p) {
  l.players.delete(p.id);
  if (l.state === 'playing') {
    if (l.mode !== 'team') l.bases.delete(p.team);
    for (const q of l.players.values()) if (q.killerId === p.id) q.killerId = 0;
  }
  if (l.hostId === p.id) {
    passHost(l); // someone who is actually there, if possible
  }
  if (!wipeIfEmpty(l) && !rematchIfReady(l)) broadcastLobby(l);
}
function leave(ws) {
  const l = ws.lobby, p = ws.player, v = ws.viewer;
  ws.lobby = null; ws.player = null; ws.viewer = null;
  if (l && p) removePlayer(l, p);
  if (l && v) removeViewer(l, v);
}
// Connection dropped without pressing Leave: keep the ship for REJOIN_MS so the player can come back
function dropped(ws) {
  const l = ws.lobby, p = ws.player, v = ws.viewer;
  ws.lobby = null; ws.player = null; ws.viewer = null;
  if (l && v && v.ws === ws) { v.ws = null; v.awayAt = Date.now(); v.fx = []; v.ad = []; v.g = ''; broadcastLobby(l); return; }
  if (!l || !p || p.ws !== ws) return;
  p.ws = null; p.awayAt = Date.now(); p.queue = []; p.mineTarget = 0; p.boostT = 0;
  p.lastInput = { mx: 0, my: 0, ax: 0, ay: 0, b: 0 };
  if (l.hostId === p.id) { // hand host to someone still connected
    if (humans(l).some(q => q.ws) || l.party) passHost(l);
  }
  if (!rematchIfReady(l)) broadcastLobby(l); // on the end screen they may have been the last one still undecided
}
// Away for longer: the ship and its base leave the map so nobody can farm them, the seat stays (points, cash, gear)
function parkShip(l, p) {
  p.parked = true; p.alive = false; p.respawnAt = Infinity; p.killerId = 0;
  p.cargo = { units: 0, value: 0, ti: 0 }; p.mineTarget = 0; p.beamLen = 0; p.dock = false; p.wt = 0; p.heist = null; p.hook = null;
  if (l.fdId === p.id) l.fdId = 0;
  if (l.mode !== 'team') l.bases.delete(p.team);
}
function unparkShip(l, p) {
  if (!p.parked) return;
  p.parked = false;
  if (l.state !== 'playing') return;
  if (l.mode !== 'team') { const s = ffaBaseSpot(l); makeBase(l, p.team, p.color, p.name, s.x, s.y, 95); }
  respawn(l, p);
}
function resume(ws, code, tok) {
  const l = lobbies.get(str(code));
  const p = l && tok ? [...l.players.values()].find(q => !q.bot && q.tok === str(tok)) : null;
  const v = l && tok ? viewers(l).find(q => q.tok === str(tok)) : null;
  if (v) {
    if (v.ws && v.ws !== ws) { const old = v.ws; old.viewer = null; old.lobby = null; try { old.terminate(); } catch (e) { /* ignore */ } }
    v.ws = ws; v.awayAt = 0; ws.viewer = v; ws.lobby = l;
    if (l.party === v.id) l.hostId = v.id; // the party's TV gets its buttons back
    send(ws, { t: 'welcome', id: v.id, code: l.code, tok: v.tok, tv: 1, resumed: 1 });
    broadcastLobby(l);
    if (l.state === 'playing') sendWorld(l, v);
    return;
  }
  if (!p) return send(ws, { t: 'resumeFail' });
  if (p.ws && p.ws !== ws) { // an old socket that never closed properly
    const old = p.ws; old.player = null; old.lobby = null;
    try { old.terminate(); } catch (e) { /* ignore */ }
  }
  p.ws = ws; p.awayAt = 0; p.queue = []; p.lastSeq = 0;
  ws.player = p; ws.lobby = l;
  unparkShip(l, p);
  if (!hostHere(l)) l.hostId = p.id; // never leave the buttons with someone who isn't there
  send(ws, { t: 'welcome', id: p.id, code: l.code, tok: p.tok, resumed: 1 });
  broadcastLobby(l);
  if (l.state === 'playing') sendWorld(l, p);
}

