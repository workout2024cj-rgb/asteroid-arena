// ---------- HTTP + WebSocket ----------
const INDEX = fs.readFileSync(path.join(__dirname, 'index.html'));
// Compressed once at startup, never per request (the server only has 0.1 CPU). Brotli saves just 2% more on this
// page (fonts and sounds are already packed) and costs far more time, so gzip it is.
const INDEX_GZ = require('zlib').gzipSync(INDEX, { level: 9 });
// 'no-cache' = the browser keeps the page but asks every time, so a new deploy shows up at once (else a tiny 304)
const hashTag = buf => '"' + require('crypto').createHash('sha1').update(buf).digest('base64').slice(0, 20) + '"';
const INDEX_TAG = 'W/' + hashTag(INDEX);
const notModified = (req, tag) => String(req.headers['if-none-match'] || '').split(',').some(t => t.trim().replace(/^W\//, '') === tag.replace(/^W\//, ''));
const MANIFEST = JSON.stringify({
  name: 'Asteroid Arena', short_name: 'Asteroids', start_url: '/', display: 'fullscreen', orientation: 'landscape',
  background_color: '#05070d', theme_color: '#05070d',
  icons: [{ src: '/icon.png', sizes: '192x192', type: 'image/png', purpose: 'any' }],
});
const server = http.createServer((req, res) => {
  let pathname = '/';
  try { pathname = new URL(req.url, 'http://localhost').pathname; } catch (e) { /* default */ }
  if (pathname === '/' || pathname === '/index.html') {
    const head = { 'Content-Type': 'text/html; charset=utf-8', 'Cache-Control': 'no-cache', ETag: INDEX_TAG, Vary: 'Accept-Encoding' };
    if (notModified(req, INDEX_TAG)) { res.writeHead(304, head); return res.end(); }
    const gz = /\bgzip\b/.test(req.headers['accept-encoding'] || ''), body = gz ? INDEX_GZ : INDEX;
    if (gz) head['Content-Encoding'] = 'gzip';
    head['Content-Length'] = body.length;
    res.writeHead(200, head);
    res.end(body);
  } else if (pathname === '/icon.png' || pathname === '/apple-touch-icon.png' || pathname === '/favicon.ico') {
    res.writeHead(200, { 'Content-Type': 'image/png', 'Cache-Control': 'max-age=86400' });
    res.end(ICON);
  } else if (pathname === '/manifest.json') {
    res.writeHead(200, { 'Content-Type': 'application/manifest+json' });
    res.end(MANIFEST);
  } else if (/^\/music-(menu|match|final|end)\.mp3$/.test(pathname)) {
    const file = findMusic()[pathname.slice(7, -4)];
    if (!file) { res.writeHead(404, { 'Content-Type': 'text/plain' }); return res.end('Not found'); }
    serveAudio(req, res, file);
  } else if (pathname === '/music-check') { // open this page to see which music files the server found
    const found = findMusic(true), all = listMp3s();
    res.writeHead(200, { 'Content-Type': 'text/plain; charset=utf-8', 'Cache-Control': 'no-cache' });
    res.end(['menu', 'match', 'final', 'end'].map(k => `${k}: ${found[k] ? path.relative(__dirname, found[k]) : 'MISSING'}`).join('\n') +
      `\n\nAll mp3 files in the repo (${all.length}):\n` + (all.map(f => path.relative(__dirname, f)).join('\n') || '(none)'));
  } else if (pathname === '/healthz') {
    res.writeHead(200, { 'Content-Type': 'text/plain' }); res.end('ok');
  } else {
    res.writeHead(404, { 'Content-Type': 'text/plain' }); res.end('Not found');
  }
});
// Music: the server looks through the whole repo for the four tracks, so exact names and folders don't matter.
// It matches the names music-menu/match/final/end.mp3, or words from ElevenLabs' download names.
const MUSIC_WORDS = {
  menu: [/music[-_ ]?menu/i, /chill/i, /menu/i, /lobby/i],
  match: [/music[-_ ]?match/i, /steady/i, /match/i, /groove/i],
  final: [/music[-_ ]?final/i, /intense/i, /final/i],
  end: [/music[-_ ]?end/i, /triumph/i, /victory/i, /\bend\b/i],
};
function listMp3s() {
  const out = [];
  const walk = (dir, depth) => {
    let items = [];
    try { items = fs.readdirSync(dir, { withFileTypes: true }); } catch (e) { return; }
    for (const it of items) {
      if (it.name === 'node_modules' || it.name.startsWith('.')) continue;
      const f = path.join(dir, it.name);
      if (it.isDirectory() && depth < 4) walk(f, depth + 1);
      else if (it.isFile() && /\.mp3$/i.test(it.name)) out.push(f);
    }
  };
  walk(__dirname, 0);
  return out;
}
let musicCache = null, musicAt = 0;
function findMusic(fresh) {
  if (!fresh && musicCache && Date.now() - musicAt < 60000) return musicCache;
  const files = listMp3s(), found = {}, used = new Set();
  for (const k of ['menu', 'match', 'final', 'end']) {
    for (const re of MUSIC_WORDS[k]) {
      const f = files.find(x => !used.has(x) && re.test(path.basename(x)));
      if (f) { found[k] = f; used.add(f); break; }
    }
  }
  musicCache = found; musicAt = Date.now();
  return found;
}
// Music files are served with range requests, which iPhone audio needs. Each file's tag is hashed once, so phones
// keep the tracks across deploys and only download again when a track really changes.
const musicTags = new Map();
function musicTag(file, st) {
  const key = file + ':' + st.size + ':' + st.mtimeMs;
  if (!musicTags.has(key)) musicTags.set(key, hashTag(fs.readFileSync(file)));
  return musicTags.get(key);
}
function sendFile(res, file, range) {
  const s = fs.createReadStream(file, range);
  s.on('error', () => res.destroy());
  res.on('close', () => s.destroy()); // phones often drop range requests half way
  s.pipe(res);
}
function serveAudio(req, res, file) {
  fs.stat(file, (err, st) => {
    if (err || !st.isFile()) { res.writeHead(404, { 'Content-Type': 'text/plain' }); return res.end('Not found'); }
    let tag;
    try { tag = musicTag(file, st); } catch (e) { res.writeHead(404, { 'Content-Type': 'text/plain' }); return res.end('Not found'); }
    const head = { 'Content-Type': 'audio/mpeg', 'Accept-Ranges': 'bytes', 'Cache-Control': 'max-age=86400', ETag: tag };
    let range = req.headers.range;
    if (req.headers['if-range'] && req.headers['if-range'] !== tag) range = '';
    if (!range && notModified(req, tag)) { res.writeHead(304, head); return res.end(); }
    const m = /bytes=(\d*)-(\d*)/.exec(range || '');
    if (m && (m[1] || m[2])) {
      let start = m[1] ? Number(m[1]) : st.size - Number(m[2]);
      let end = m[1] && m[2] ? Number(m[2]) : st.size - 1;
      start = Math.max(0, start); end = Math.min(st.size - 1, end);
      if (start > end) { res.writeHead(416, { 'Content-Range': `bytes */${st.size}` }); return res.end(); }
      res.writeHead(206, { ...head, 'Content-Range': `bytes ${start}-${end}/${st.size}`, 'Content-Length': end - start + 1 });
      if (req.method === 'HEAD') return res.end();
      sendFile(res, file, { start, end });
    } else {
      res.writeHead(200, { ...head, 'Content-Length': st.size });
      if (req.method === 'HEAD') return res.end();
      sendFile(res, file);
    }
  });
}
const wss = new WebSocketServer({ server, maxPayload: 1024 });
const lobbies = new Map();
const MAX_LOBBIES = 150; // far more than 0.1 CPU can play; stops a script from filling the memory
const REJOIN_MS = 30000; // how long a dropped player's ship waits for them on the map
const SEAT_MS = (Number(process.env.SEAT_KEEP_S) || 180) * 1000; // their seat, points, cash and gear wait this long
const newToken = () => require('crypto').randomBytes(12).toString('hex');
let nextPlayerId = 1;

function send(ws, obj) {
  if (ws && ws.readyState === 1) ws.send(typeof obj === 'string' ? obj : JSON.stringify(obj));
}
// client values can be anything: only strings and numbers may be turned into text
const str = v => typeof v === 'string' || typeof v === 'number' ? String(v) : '';
function cleanName(n) {
  n = str(n).replace(/[^\p{L}\p{N} _\-.]/gu, '').trim().slice(0, 12);
  return n || 'Pilot';
}
function clampIn(v) { v = Number(str(v)); return Number.isFinite(v) ? Math.max(-1, Math.min(1, v)) : 0; }
function newCode() {
  for (let i = 0; i < 50; i++) {
    const c = String(100000 + Math.floor(Math.random() * 900000));
    if (!lobbies.has(c)) return c;
  }
  return null;
}
const humans = l => [...l.players.values()].filter(p => !p.bot);

const PICKUP_KINDS = ['decoy', 'bubble', 'overcharge'];
const MATCH_MINUTES = [5, 10, 15, 20];
const TWISTS = ['turbo', 'glass', 'rich', 'heavy', 'storm'];
// supply drop on the map: [x, y, radius, progress 0..100, who is cracking it]
function supplyState(l) {
  const e = l.events.find(ev => ev.type === 'supply' && ev.state !== 'done');
  return e ? [Math.round(e.x), Math.round(e.y), e.r, Math.round(e.prog), e.holder] : 0;
}
// Gun Game: [my step, how many steps, the weapon after this one]
function gunState(l, p) {
  if (l.mode !== 'gun' || typeof GUN_ORDER === 'undefined') return 0;
  const step = p.gunStep || 0;
  return [step, GUN_ORDER.length, WEAPON_IDS.indexOf(GUN_ORDER[step + 1]), p.gunKills || 0, gunNeed(l.players.size, step)];
}
// Bandwidth: a player's snapshot only carries what changed since the one before (TCP keeps them in order).
// sendWorld() clears p.sent, so a new match, a late joiner or a rejoin gets everything once.
function sendSnapshots(l) {
  const list = [...l.players.values()];
  const rows = list.map(p => {
    let flags = 0;
    if (p.alive) flags |= 1;
    if (p.prot > 0) flags |= 2;
    if (p.boostT > 0) flags |= 4;
    if (p.dis > 0) flags |= 32;
    if (!p.bot && !p.ws) flags |= 64; // reconnecting
    if (p.bub > 0) flags |= 128;
    if (p.oc > 0) flags |= 256;
    if (p.streak >= 5) flags |= 1024; // wanted
    else if (p.streak >= 3) flags |= 512; // on fire
    if (l.world.nebulae.some(n => Math.hypot(n.x - p.x, n.y - p.y) < n.r)) flags |= 16;
    return [p.id, Math.round(p.x), Math.round(p.y), Math.round(p.vx), Math.round(p.vy), r2(p.angle), r2(p.aim), flags, Math.round(p.beamLen),
      p.mineTarget || 0, Math.round(100 * Math.max(0, p.hull) / p.maxHull), Math.round(100 * p.shield / p.maxShield),
      Math.round(10 * p.cargo.units / p.cap), WEAPON_IDS.indexOf(p.weapon), sniperFull(p.charge) ? 10 : Math.min(9, Math.round(p.charge * 10)), droneBits(p), 0]; // 10 = truly full
  });
  const coarse = rows.map(a => JSON.stringify(a));
  const extra = l.decoys.map(d => JSON.stringify([d.id, Math.round(d.x), Math.round(d.y), Math.round(d.vx), Math.round(d.vy), r2(d.angle), r2(d.aim), 1, 0, 0, 100, 100, d.cargo, d.w, 0, d.dn, d.owner]));
  const ad = [];
  for (const id of l.astChanged) { const a = l.world.asteroids.get(id); ad.push(a ? astArr(a) : [id]); }
  for (const id of l.astMined) { const a = l.world.asteroids.get(id); if (a && !l.astChanged.has(id)) ad.push([id, r1(a.amount)]); } // mining: only the amount moved
  l.astChanged.clear(); l.astMined.clear();
  const bases = JSON.stringify([...l.bases.values()].map(b => [b.key, Math.round(b.x), Math.round(b.y), b.r, b.alarm, b.color, b.name]));
  const f = l.freighter;
  const fr = f ? JSON.stringify([Math.round(f.x), Math.round(f.y), r2(f.kind ? f.ang : Math.atan2(f.vy, f.vx)), Math.round(100 * f.hull / f.max), f.kind === 'boss' ? 2 : f.kind === 'derelict' ? 1 : 0]) : '0';
  const mt = [];
  for (const e of l.events) if (e.type === 'meteor' && e.meteors) for (const m of e.meteors) mt.push([Math.round(m.x), Math.round(m.y), Math.round(m.t * 10)]);
  let g = '';
  if (l.tick - l.gAt >= 5 || !(l.gAt <= l.tick)) { // 4 times a second (not a fixed tick: catch-up ticks send nothing)
    l.gAt = l.tick;
    const ts = [0, 0];
    for (const p of l.players.values()) ts[p.teamIdx] += p.score;
    const lb = [...l.players.values()].map(p => [p.id, Math.round(p.score), p.kills, p.deaths]);
    const ev = l.events.map(e => [e.id, EVENT_TYPES.indexOf(e.type), Math.round(e.x), Math.round(e.y), e.r,
      Math.max(0, Math.ceil((e.state === 'warn' ? e.startsAt : e.endsAt) - l.t)), e.state === 'warn' ? 1 : 0]);
    g = `,"g":${JSON.stringify({ tl: Math.max(0, Math.ceil(l.dur - l.t)), lb, ev, ts: l.mode === 'team' ? ts.map(Math.round) : 0, fin: l.fin, fd: l.fdId ? [l.fdId, l.fdVal] : 0, sp: supplyState(l), bty: leaderBounty(l),
      vt: l.party && typeof voteState === 'function' ? voteState(l) || undefined : undefined })}`;
  }
  const common = `"st":${r2(l.t)},${mt.length ? `"mt":${JSON.stringify(mt)},` : ''}"ad":${JSON.stringify(ad)},"fx":${JSON.stringify(l.fx)}${g}`;
  if (l.viewers && l.viewers.size) viewerSnapshots(l, coarse.concat(extra).join(','), mt, ad, g, bases, fr);
  l.fx = [];
  for (let i = 0; i < list.length; i++) {
    const p = list[i];
    if (!p.ws) continue;
    // a phone on a bad connection: stop piling data up for it, and hand it the whole world again once it catches up
    if (p.ws.bufferedAmount > 40000) { p.lagging = true; continue; }
    if (p.lagging) { p.lagging = false; sendWorld(l, p); }
    const full = !p.sent, sent = p.sent || (p.sent = { me: {} });
    // my own ship keeps full precision: the phone replays its inputs on top of it
    const own = rows[i].slice();
    own[1] = r1(p.x); own[2] = r1(p.y); own[3] = r1(p.vx); own[4] = r1(p.vy);
    const sh = coarse.map((s, j) => j === i ? JSON.stringify(own) : s).concat(extra).join(',');
    let cx = p.x, cy = p.y;
    if (!p.alive) { const k = l.players.get(p.killerId); if (k && k.alive) { cx = k.x; cy = k.y; } }
    const pj = [], mn = []; // mines sit still for a long time, so they travel apart from the flying shots
    for (const b of l.proj) {
      if (Math.abs(b.x - cx) < VIEW_R && Math.abs(b.y - cy) < VIEW_R) (b.kind === 'n' ? mn : pj).push([b.id, PROJ_KINDS.indexOf(b.kind), Math.round(b.x), Math.round(b.y), b.owner]);
    }
    const lt = [];
    for (const c of l.loot) {
      if (Math.abs(c.x - cx) < VIEW_R && Math.abs(c.y - cy) < VIEW_R) {
        const can = !c.claimTeam || c.claimTeam === p.team || l.t >= c.claimUntil;
        lt.push([c.id, Math.round(c.x), Math.round(c.y), Math.max(1, Math.round(c.units)), c.ti, can ? 1 : 0, c.crate ? 1 : 0]);
      }
    }
    const pk = [];
    for (const k of l.pickups) if (Math.abs(k.x - cx) < VIEW_R && Math.abs(k.y - cy) < VIEW_R) pk.push([k.id, Math.round(k.x), Math.round(k.y), Math.max(0, PICKUP_KINDS.indexOf(k.kind))]);
    const me = {
      c: Math.floor(p.cash), sc: Math.round(p.score), cu: r1(p.cargo.units), cv: Math.round(p.cargo.value), cap: p.cap,
      h: Math.ceil(Math.max(0, p.hull)), mh: Math.round(p.maxHull), s: Math.ceil(p.shield), ms: Math.round(p.maxShield),
      acc: r1(p.acc), spd: r1(p.spd), bt: r2(p.boostT), en: p.en === undefined ? undefined : tidy(p.en, 1e4), bl: p.bl ? 1 : 0, bb: p.bub ? 1 : 0,
      bc: p.en === undefined ? r2(p.boostCd) : undefined, bd: p.bd > 0 ? r2(p.bd) : 0, oc: p.oc > 0 ? r2(p.oc) : 0, rg: p.rg || 1, hv: p.hv || 0, dis: r2(p.dis), pr: r1(p.prot),
      al: p.alive ? 1 : 0, rs: p.alive ? 0 : Math.max(0, Math.ceil(p.respawnAt - l.t)), k: p.killerId, dk: p.dock ? 1 : 0,
      own: [...p.owned].map(x => WEAPON_IDS.indexOf(x)), cm: r2(p.catchup), stk: p.streak, dc: p.decoys,
      w: WEAPON_IDS.indexOf(p.weapon), sl: p.slots.map(x => x ? WEAPON_IDS.indexOf(x) : -1), act: p.active, lk: p.lockId, u: UPGRADES.map(k => p.upg[k]), mr: Math.round(p.mineRange), tm: p.team,
      rv: p.revengeOn || 0, ud: p.underdog || 0, ct: p.ct || 0, // ct = contract [key, have, need, reward]
      hs: p.heist ? Math.round(100 * p.heist.t / HEIST.hold) : 0, // robbery progress
      ins: p.ins ? 1 : 0, wh: p.wh ? 1 : 0, wt: p.wt > 0 ? r2(p.wt) : 0, gs: gunState(l, p),
    };
    let out = `"t":"s","a":${p.lastSeq},"sh":[${sh}],${common}`;
    let diff = '';
    for (const k in me) {
      const v = JSON.stringify(me[k]);
      if (v !== undefined && sent.me[k] !== v) { sent.me[k] = v; diff += `${diff ? ',' : ''}"${k}":${v}`; }
    }
    if (diff) out += `,"me":{${diff}}`;
    if (full) out += ',"full":1';
    for (const [k, v] of [['bs', bases], ['lt', JSON.stringify(lt)], ['pk', JSON.stringify(pk)], ['fr', fr], ['pj', JSON.stringify(pj)], ['mn', JSON.stringify(mn)]]) {
      if (sent[k] !== v) { sent[k] = v; out += `,"${k}":${v}`; }
    }
    send(p.ws, `{${out}}`);
  }
}

// A TV gets 10 snapshots a second (every other one) with everything on the map in them. Effects and rock changes of
// the skipped ones wait for the next. No `me`, no cash, no items: only what may be shown to the whole room.
function viewerSnapshots(l, sh, mt, ad, g, bases, fr) {
  l.tvTurn = !l.tvTurn;
  const due = [];
  for (const v of viewers(l)) {
    if (!v.ws) continue;
    if (v.ws.bufferedAmount > 40000) { v.lagging = true; continue; }
    if (v.lagging) { v.lagging = false; sendWorld(l, v); } // the new world already holds this tick's rocks
    v.fx.push(...l.fx); v.ad.push(...ad);
    if (g) v.g = g;
    if (l.tvTurn) due.push(v);
  }
  l.tvLast = `"sh":[${sh}],"st":${r2(l.t)}`;
  if (!due.length) return;
  const pj = [], mn = [];
  for (const b of l.proj) (b.kind === 'n' ? mn : pj).push([b.id, PROJ_KINDS.indexOf(b.kind), Math.round(b.x), Math.round(b.y), b.owner]);
  const lt = l.loot.map(c => [c.id, Math.round(c.x), Math.round(c.y), Math.max(1, Math.round(c.units)), c.ti, 1, c.crate ? 1 : 0]);
  const pk = l.pickups.map(k => [k.id, Math.round(k.x), Math.round(k.y), Math.max(0, PICKUP_KINDS.indexOf(k.kind))]);
  const parts = [['bs', bases], ['lt', JSON.stringify(lt)], ['pk', JSON.stringify(pk)], ['fr', fr], ['pj', JSON.stringify(pj)], ['mn', JSON.stringify(mn)]];
  let rows = '';
  for (const v of due) {
    const full = !v.sent, sent = v.sent || (v.sent = {});
    let out = `"t":"s","a":0,${l.tvLast},${mt.length ? `"mt":${JSON.stringify(mt)},` : ''}"ad":${JSON.stringify(v.ad)},"fx":${JSON.stringify(v.fx)}`;
    if (v.g) out += v.g + (rows = rows || `,"v":${JSON.stringify([...l.players.values()].map(viewerRow, l))}`);
    if (full) out += ',"full":1';
    for (const [k, s] of parts) if (sent[k] !== s) { sent[k] = s; out += `,"${k}":${s}`; }
    v.fx = []; v.ad = []; v.g = '';
    send(v.ws, `{${out}}`);
  }
}
// [id, cargo value, heist %, docked, respawn s, revenge target, underdog, slot, slot, upgrades, damage dealt, best trip, best streak]
function viewerRow(p) {
  const s = p.st || {}, w = i => p.slots[i] ? WEAPON_IDS.indexOf(p.slots[i]) : -1, n = x => Math.round(x || 0);
  return [p.id, n(p.cargo.value), p.heist ? n(100 * p.heist.t / HEIST.hold) : 0, p.dock ? 1 : 0, p.alive || p.parked ? 0 : Math.max(0, Math.ceil(p.respawnAt - this.t)),
    p.revengeOn || 0, p.underdog || 0, w(0), w(1), UPGRADES.reduce((s, k) => s + (p.upg[k] || 0), 0), n(s.dealt), n(s.trip), n(s.streak)];
}
function flushViewers(l) {
  for (const v of viewers(l)) {
    v.fx.push(...l.fx);
    if (v.ws && v.sent && l.tvLast && v.fx.length) send(v.ws, `{"t":"s","a":0,${l.tvLast},"ad":${JSON.stringify(v.ad)},"fx":${JSON.stringify(v.fx)}}`);
    v.fx = []; v.ad = [];
  }
  l.tvLast = '';
}

// ---------- Messages ----------
const PLAYER_ONLY = new Set(['i', 'm', 'em', 'dc', 'buy', 'wh', 'sw', 'eq', 'team']); // a TV has no ship
function handle(ws, m) {
  if (!m || typeof m.t !== 'string') return;
  const l = ws.lobby, p = ws.player, v = ws.viewer;
  const isHost = l && (p || v) && l.hostId === (p || v).id, tvOwner = l && v && l.party === v.id;
  if (v && PLAYER_ONLY.has(m.t)) return;
  switch (m.t) {
    case 'create': {
      if (l) return;
      if (lobbies.size >= MAX_LOBBIES) for (const [c, q] of lobbies) if (!q.players.size && !viewers(q).length) lobbies.delete(c);
      let code = lobbies.size < MAX_LOBBIES ? newCode() : null;
      if (code && m.tv && /^[1-9]\d{5}$/.test(str(m.want))) { // after a restart the TV asks for its old code
        const q = lobbies.get(str(m.want));
        if (!q || (!q.players.size && !viewers(q).length)) code = str(m.want);
      }
      if (!code) return send(ws, { t: 'error', k: 'serverBusy', msg: 'Server is busy, try again.' });
      const lobby = { code, players: new Map(), hostId: null, state: 'lobby', mode: 'ffa', emptySince: null, bases: new Map(), dur: MATCH_SECONDS, twistPick: 'none', re: new Set() };
      lobbies.set(code, lobby);
      if (m.tv) { addViewer(ws, lobby, true); return; }
      addHuman(ws, lobby, m.name, m.sk);
      if (m.practice) { // practice: three easy bots, start right away
        for (let i = 0; i < 3; i++) addBot(lobby, 0);
        startMatch(lobby);
      }
      break;
    }
    case 'resume':
      if (l) return;
      resume(ws, m.code, m.tok);
      break;
    case 'join': {
      if (l) return;
      const code = str(m.code).replace(/\D/g, '');
      const lobby = lobbies.get(code);
      if (!lobby) return send(ws, { t: 'error', k: 'noLobby', msg: 'No lobby with that code.' });
      if (m.tv) {
        if (viewers(lobby).length >= MAX_VIEWERS) { // a TV that dropped out makes room, unless it owns the party
          const old = viewers(lobby).find(q => !q.ws && q.id !== lobby.party);
          if (!old) return send(ws, { t: 'error', k: 'tvFull', msg: 'Two TVs are already watching that lobby.' });
          lobby.viewers.delete(old.id);
        }
        addViewer(ws, lobby, false);
        return;
      }
      if (lobby.players.size >= MAX_SHIPS) {
        const bot = [...lobby.players.values()].find(q => q.bot);
        if (!bot) return send(ws, { t: 'error', k: 'lobbyFull', msg: 'That lobby is full (8 ships).' });
        removePlayer(lobby, bot);
      }
      addHuman(ws, lobby, m.name, m.sk);
      break;
    }
    case 'mode':
      if (!isHost || l.state !== 'lobby') return;
      l.mode = m.m === 'team' ? 'team' : m.m === 'gun' ? 'gun' : 'ffa';
      if (!l.lenPicked) l.dur = l.mode === 'gun' ? Math.min(600, MATCH_SECONDS) : MATCH_SECONDS; // Gun Game is shorter
      if (l.mode === 'team') { let i = 0; for (const q of l.players.values()) q.teamIdx = i++ % 2; }
      recolor(l); broadcastLobby(l);
      break;
    case 'len': { // match length, host only, in the lobby
      if (!isHost || l.state !== 'lobby') return;
      const min = Number(str(m.m));
      if (!MATCH_MINUTES.includes(min)) return;
      l.dur = min * 60; l.lenPicked = true; broadcastLobby(l);
      break;
    }
    case 'twist': {
      if (!isHost || l.state !== 'lobby') return;
      const k = str(m.k);
      if (k !== 'none' && k !== 'random' && !TWISTS.includes(k)) return;
      l.twistPick = k; broadcastLobby(l);
      break;
    }
    case 'em': { // quick chat bubble over your ship
      if (!l || l.state !== 'playing' || !p.alive || l.t < (p.emAt || 0)) return;
      const e = Number(str(m.e));
      if (!Number.isInteger(e) || e < 0 || e > 5) return;
      p.emAt = l.t + 2; l.fx.push(['em', p.id, e]);
      break;
    }
    case 're': // end screen: vote for a rematch (the host can force it with now: 1)
      if (!l || l.state !== 'ended') return;
      if (v) { // the TV starts the next match by itself
        if (tvOwner && isHost && m.now && l.players.size >= 2 && humans(l).some(q => q.ws)) startMatch(l);
        return;
      }
      l.re = l.re || new Set(); l.re.add(p.id);
      if (isHost && m.now) startMatch(l); else if (!rematchIfReady(l)) broadcastLobby(l);
      break;
    case 'addbot':
      if (!isHost || l.state !== 'lobby' || l.players.size >= MAX_SHIPS) return;
      addBot(l, Math.max(0, Math.min(2, Number(str(m.d)) | 0)));
      broadcastLobby(l);
      break;
    case 'kick': {
      if (!isHost || l.state !== 'lobby') return;
      const q = l.players.get(Number(str(m.id)));
      if (q && q.bot) removePlayer(l, q);
      break;
    }
    case 'team': {
      if (!l || l.state !== 'lobby' || l.mode !== 'team') return;
      const want = 1 - p.teamIdx;
      const count = [...l.players.values()].filter(q => q.teamIdx === want).length;
      if (count >= 4) return;
      p.teamIdx = want; recolor(l); broadcastLobby(l);
      break;
    }
    case 'start':
      if (!isHost || l.state !== 'lobby' || (l.party && l.players.size < 2)) return;
      startMatch(l);
      break;
    case 'soon': // the TV runs its intro: phones show "Look up"
      if (!tvOwner || !isHost || l.state === 'playing') return;
      l.soon = m.on ? Date.now() : 0; broadcastLobby(l);
      break;
    case 'stop':
      if (tvOwner && l.state === 'playing') endMatch(l);
      break;
    case 'vote': // room vote: which map event comes next
      if (tvOwner && l.state === 'playing' && Number.isInteger(m.i) && m.i >= 0 && m.i <= 2 && typeof voteCast === 'function') voteCast(l, m.i);
      break;
    case 'again':
      if (!isHost || l.state !== 'ended') return;
      l.state = 'lobby'; l.soon = 0;
      for (const q of l.players.values()) resetForMatch(q);
      broadcastLobby(l);
      break;
    case 'i': {
      if (!l || l.state !== 'playing') return;
      const q = Math.floor(Number(str(m.q)));
      if (!Number.isFinite(q) || q <= p.lastSeq) return;
      p.queue.push({ seq: q, mx: clampIn(m.mx), my: clampIn(m.my), ax: clampIn(m.ax), ay: clampIn(m.ay), b: m.b ? 1 : 0 });
      if (p.queue.length > 10) p.queue.shift();
      break;
    }
    case 'm': { // lock or unlock mining laser
      if (!l || l.state !== 'playing' || !p.alive) return;
      const id = Number(str(m.id)) | 0;
      if (!id) { p.mineTarget = 0; return; }
      const a = l.world.asteroids.get(id);
      if (a && !a.dead && a.type !== 'volatile' && dist(p, a) < p.mineRange + astRadius(a) + 60) p.mineTarget = id;
      break;
    }
    case 'dc': // deploy a holo decoy
      if (!l || l.state !== 'playing' || !p.alive || p.decoys <= 0 || l.t < (p.decoyAt || 0)) return;
      p.decoys--; p.decoyAt = l.t + 1;
      spawnDecoy(l, p);
      break;
    case 'buy':
      if (!l || l.state !== 'playing') return;
      if (m.i) { if (typeof buyInsurance === 'function') buyInsurance(p); return; }
      if (m.h) { if (typeof buyWarp === 'function') buyWarp(p); return; }
      if (m.b) { if (typeof buyBubble === 'function') buyBubble(p); return; }
      if (m.d) { if (p.dock && p.alive && p.decoys < DECOY.max && p.cash >= DECOY.price) { p.cash -= DECOY.price; p.decoys++; } return; }
      if (m.u) buyUpgrade(p, str(m.u));
      else if (m.w) buyWeapon(p, str(m.w));
      break;
    case 'wh': // use Warp Home
      if (l && l.state === 'playing' && p.alive && typeof startWarp === 'function') startWarp(l, p);
      break;
    case 'sw':
      if (l && l.state === 'playing') swapWeapon(p);
      break;
    case 'eq':
      if (l && l.state === 'playing' && p.dock) equipWeapon(p, str(m.w));
      break;
    case 'p':
      send(ws, { t: 'P', c: m.c });
      break;
    case 'leave':
      leave(ws);
      break;
  }
}

wss.on('connection', ws => {
  ws.isAlive = true; ws.msgs = 0;
  ws.on('pong', () => { ws.isAlive = true; });
  ws.on('message', raw => {
    if (++ws.msgs > 60) return;
    let m;
    try { m = JSON.parse(raw); } catch (e) { return; }
    try { handle(ws, m); } catch (e) { console.error('handle error', e); }
  });
  ws.on('close', () => dropped(ws));
  ws.on('error', () => {});
});

