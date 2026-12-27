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
  });
}
function broadcastLobby(l) {
  const msg = lobbyMsg(l);
  for (const p of l.players.values()) send(p.ws, msg);
}
// everyone who is still connected tapped Rematch: straight into the next match
function rematchIfReady(l) {
  const here = humans(l).filter(q => q.ws);
  if (l.state !== 'ended' || !here.length || !l.re || !here.every(q => l.re.has(q.id))) return false;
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
  l.emptySince = null;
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
    const h = humans(l).find(q => q.ws) || humans(l)[0]; // someone who is actually there, if possible
    l.hostId = h ? h.id : null;
  }
  if (humans(l).length === 0) {
    l.players.clear();
    l.state = 'lobby';
    l.world = null; l.proj = []; l.loot = []; l.events = []; l.decoys = []; l.pickups = []; l.bases = new Map(); l.freighter = null;
    l.emptySince = Date.now();
  } else if (!rematchIfReady(l)) {
    broadcastLobby(l);
  }
}
function leave(ws) {
  const l = ws.lobby, p = ws.player;
  ws.lobby = null; ws.player = null;
  if (l && p) removePlayer(l, p);
}
// Connection dropped without pressing Leave: keep the ship for REJOIN_MS so the player can come back
function dropped(ws) {
  const l = ws.lobby, p = ws.player;
  ws.lobby = null; ws.player = null;
  if (!l || !p || p.ws !== ws) return;
  p.ws = null; p.awayAt = Date.now(); p.queue = []; p.mineTarget = 0; p.boostT = 0;
  p.lastInput = { mx: 0, my: 0, ax: 0, ay: 0, b: 0 };
  if (l.hostId === p.id) { // hand host to someone still connected
    const h = humans(l).find(q => q.ws);
    if (h) l.hostId = h.id;
  }
  if (!rematchIfReady(l)) broadcastLobby(l); // on the end screen they may have been the last one still undecided
}
function resume(ws, code, tok) {
  const l = lobbies.get(str(code));
  const p = l && tok ? [...l.players.values()].find(q => !q.bot && q.tok === str(tok)) : null;
  if (!p) return send(ws, { t: 'resumeFail' });
  if (p.ws && p.ws !== ws) { // an old socket that never closed properly
    const old = p.ws; old.player = null; old.lobby = null;
    try { old.terminate(); } catch (e) { /* ignore */ }
  }
  p.ws = ws; p.awayAt = 0; p.queue = []; p.lastSeq = 0;
  ws.player = p; ws.lobby = l;
  const host = l.players.get(l.hostId);
  if (!host || !host.ws) l.hostId = p.id; // never leave the buttons with someone who isn't there
  send(ws, { t: 'welcome', id: p.id, code: l.code, tok: p.tok, resumed: 1 });
  broadcastLobby(l);
  if (l.state === 'playing') sendWorld(l, p);
}

