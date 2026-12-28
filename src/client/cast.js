// ---------- The broadcast (TV mode) ----------
// The TV plays everything 1.4 s late. This file has already read what is waiting, so the camera can be there first.
// Contract: .team/PARTY_MODE.md sections 2 and 4. Every name here starts with "cast".
const CAST_DELAY = 1400, CAST_REC_MS = 10000;
const CAST_REPLAYS = 1, CAST_STORIES = 0, CAST_BEST = 0; // 0 = switched off (stories and Play of the match come in version 2)
let castQ = [], castOff = null, castPrevDue = 0, castTick = 0, castStart0 = 0, castUiAt = 0;
let castNow = null;                 // newest state received: what the director knows
let castRec = [], castMoments = [], castBest = null, castLastClip = null, castClip = null, castClipAt = -99, castClipWait = null;
let castCam = null, castSeenAt = new Map(), castMapAt = 0, castBusyAt = 0, castStay = 0, castManual = null;
let castDrawn = new Map();          // id -> where a ship was last seen alive on screen
const castLogOn = /[?&]castlog/.test(location.search);
const castLog = (...a) => { if (castLogOn) (window.__castLog = window.__castLog || []).push([+castTick.toFixed(2), ...a]); };
const castClamp = (v, a, b) => Math.max(a, Math.min(b, v));
const castTellUi = s => { if (typeof castUiStory === 'function') castUiStory(s); };
const castPlate = (on, r) => { SND.play('tvSting'); if (typeof castUiReplay === 'function') castUiReplay(on, r); };

function castStart() {
  castReset(); cast.on = 1;
  if (typeof castUiStart === 'function') castUiStart();
}
function castStop() {
  if (!cast.on) return;
  castEndClip(); castReset(); cast.on = 0;
  if (typeof castUiStop === 'function') castUiStop();
}
function castReset() {
  castQ = []; castOff = null; castPrevDue = castTick = castStart0 = castUiAt = 0;
  castNow = { st: 0, ships: new Map(), hurt: new Map(), stats: new Map(), bases: [], fr: 0, g: null, kills: [], evAt: new Map() };
  castRec = []; castMoments = []; castBest = castLastClip = castClip = castClipWait = null; castClipAt = -99;
  castCam = castManual = null; castMapAt = castBusyAt = castStay = 0; castSeenAt = new Map(); castDrawn = new Map();
  castAirState = castNewAir();
  Object.assign(cast, { replay: 0, rate: 1, auto: 1, board: [], stats: new Map(), vote: null, seen: new Map() });
  cast.shot = { kind: 'map', ids: [], x: 0, y: 0, view: 4300, at: 0, key: 'map' };
}

// ---------- The queue: messages wait until their moment ----------
function castIn(m) {
  if (!cast.on) castStart();
  const now = performance.now();
  if (m.t === 's' && m.st !== undefined) {
    const d = now - m.st * 1000;
    if (castOff === null || Math.abs(d - castOff) > 1500) castOff = d;
    else castOff += (d - castOff) * (d < castOff ? 0.2 : 0.02);
    castPrevDue = Math.max(castPrevDue, m.st * 1000 + castOff + CAST_DELAY);
    castRead(m, castPrevDue);
  } else if (m.t === 'world' && !castNow.ships.size) { airMsg(m); return; } // the match has just begun: show the map at once
  castQ.push({ m, due: m.t === 's' || castQ.length ? castPrevDue : now });
  if (document.hidden && now - castQ[0].due > 3000) castPump(now); // nobody is looking: keep up without drawing
}
function castPump(now) {
  if (!castQ.length || castQ[0].due > now) return;
  const late = now - castQ[0].due > 3000; // the tab was hidden: catch up in one go, without noise
  if (late || cast.replay) SND.quiet(1);
  while (castQ.length && castQ[0].due <= now) castAir(castQ.shift());
  if (late) resetFx();
  if (late && !cast.replay) SND.quiet(0);
}

// Reading ahead: the state as the server last told it
const castStat = r => ({ cv: r[1], heist: r[2], dock: r[3], rs: r[4], rv: r[5], ud: r[6], slots: [r[7], r[8]], upg: r[9], dealt: r[10], trip: r[11], streak: r[12] });
function castRead(m, due) {
  const S = castNow, ships = new Map();
  S.st = m.st;
  for (const a of m.sh) {
    const o = S.ships.get(a[0]);
    ships.set(a[0], a);
    if (o && (a[7] & 1) && (o[7] & 1) && a[10] + a[11] < o[10] + o[11] - 0.5) S.hurt.set(a[0], m.st);
  }
  S.ships = ships;
  if (m.bs) S.bases = m.bs;
  if (m.fr !== undefined) S.fr = m.fr;
  if (m.v) for (const r of m.v) S.stats.set(r[0], castStat(r));
  if (m.g) {
    S.g = m.g;
    for (const e of m.g.ev) { const k = e[0] + ':' + e[6]; if (!S.evAt.has(k)) S.evAt.set(k, m.st); }
  }
  for (const f of m.fx) if (f[0] === 'k' && ships.has(f[2])) {
    const v = ships.get(f[2]);
    S.kills.push({ due, k: ships.has(f[1]) ? f[1] : 0, v: f[2], w: f[3], x: v[1], y: v[2] });
  }
}

// ---------- On air: one message is played now ----------
function castAir({ m }) {
  if (m.t === 'lobby') castPeople(m);
  airMsg(m);
  if (m.t !== 's' || !snaps.length) return;
  const snap = snaps[snaps.length - 1];
  if (castLogOn) window.__castLag = performance.now() - (m.st * 1000 + castOff);
  castRec.push({ t: snap.t, st: m.st, snap, loot, pickups, bases, meteors, global, fx: m.fx });
  while (castRec[0].t < snap.t - CAST_REC_MS) castRec.shift();
  if (m.v) for (const r of m.v) cast.stats.set(r[0], castStat(r));
  castTick = m.st;
  if (!castStart0) castStart0 = castAirState.said = m.st;
  castFindMoments(m, snap); // before the stories: it still needs to know a Mothership was there
  if (global) castStories(m, snap);
  if (m.g) castBoard(m.st, snap);
}

// ---------- Leaderboard rows ----------
const castNewAir = () => ({ cool: new Map(), hist: [], ranks: new Map(), moved: new Map(), pairs: new Map(), dry: new Map(), haul: new Map(), haulAt: -99, top: 0, topNew: 0, topAt: 0, ev: new Set(), said: 0, boss: 0, fin: 0, closing: 0, names: null });
let castAirState = castNewAir();
const castRanked = g => g.lb.slice().sort((a, b) => b[1] - a[1] || a[0] - b[0]);
function castBoard(st, snap) {
  const A = castAirState, rows = castRanked(global);
  A.hist.push({ st, s: new Map(rows.map(r => [r[0], r[1]])), r: new Map(rows.map((r, i) => [r[0], i + 1])) });
  while (A.hist[0].st < st - 120) A.hist.shift();
  const ago = A.hist.find(h => h.st >= st - 60);
  cast.board = rows.map((r, i) => {
    const id = r[0], rank = i + 1, was = A.ranks.get(id), s = snap.ships.get(id), p = players.get(id), stat = cast.stats.get(id);
    if (was && was !== rank) A.moved.set(id, { by: was - rank, st });
    A.ranks.set(id, rank);
    const mv = A.moved.get(id), then = ago.s.get(id);
    return { id, rank, move: mv && st - mv.st < 5 ? mv.by : 0, score: r[1], gain: then === undefined ? 0 : Math.max(0, r[1] - then), kills: r[2], deaths: r[3],
      flags: s ? s[7] : 0, dead: s && s[7] & 1 ? 0 : Math.max(1, stat ? stat.rs : 1), away: p && p.away ? 1 : 0 };
  });
  const vt = global.vt;
  cast.vote = vt ? { left: vt[0], types: vt.slice(1), picked: cast.vote ? cast.vote.picked : -1 } : null;
}

// ---------- Stories ----------
function castTell(key, cool, d, who = '') {
  const A = castAirState, k = key + who;
  if (A.cool.has(k) && castTick - A.cool.get(k) < cool) return false;
  A.cool.set(k, castTick); A.said = castTick;
  if (CAST_STORIES) castTellUi({ key, a: 0, b: 0, n: 0, pri: 1, tera: 0, ...d });
  castLog('story', key, d.a || 0, d.b || 0, d.n || 0);
  if (key === 'lead') SND.play('tvLead');
  return true;
}
function castPeople(m) { // who joined, who dropped out
  const A = castAirState, here = new Map(m.players.map(p => [p.id, p]));
  if (A.names) {
    for (const [id, p] of here) {
      const o = A.names.get(id);
      if (!p.bot && !o) castTell('join', 0, { a: id, name: p.name }, id);
      else if (o && p.away && !o.away) castTell('gone', 5, { a: id, name: p.name }, id);
    }
    for (const [id, p] of A.names) if (!p.bot && !here.has(id) && !p.away) castTell('gone', 5, { a: id, name: p.name }, id);
  }
  A.names = here;
}
const castFoe = (a, b) => { const p = players.get(a), q = players.get(b); return a !== b && (mode !== 'team' || !p || !q || p.ti !== q.ti); };
const castNear = (x, y, r, ships) => { let n = 0; for (const s of ships.values()) if (!s[16] && (s[7] & 1) && Math.hypot(s[1] - x, s[2] - y) < r) n++; return n; };
// who stands in this sniper's beam (rows as the server sends them)
function castAimedAt(a, ships) {
  const dx = Math.cos(a[6]), dy = Math.sin(a[6]);
  let best = null, bd = 130;
  for (const s of ships.values()) {
    if (s[16] || !(s[7] & 1) || !castFoe(a[0], s[0])) continue;
    const rx = s[1] - a[1], ry = s[2] - a[2], t = rx * dx + ry * dy, off = Math.abs(rx * dy - ry * dx);
    if (t > 0 && t < a[8] + 60 && off < bd) { bd = off; best = s; }
  }
  return best;
}
const castBaseOf = b => { const k = String(b[0]); return k[0] === 'p' ? +k.slice(1) : 0; }; // team bases belong to nobody in particular
function castRobbed(a, list) { // the base this thief is in
  let best = null, bd = 700;
  for (const b of list) { const d = Math.hypot(b[1] - a[1], b[2] - a[2]); if (d < bd && castBaseOf(b) !== a[0]) { bd = d; best = b; } }
  return best;
}
function castStories(m, snap) {
  const A = castAirState, G = global, st = m.st, lb = castRanked(G), top = lb[0], lead = top ? top[1] : 0;
  for (const f of m.fx) {
    if (f[0] === 'ht') castTell('robbed', 0, { a: f[1], b: f[2], n: f[3], pri: 3, tera: 1 });
    else if (f[0] === 'd') {
      A.haul.delete(f[4]);
      if (f[3] >= 0.12 * Math.max(lead, 3000)) castTell('bigbank', 15, { a: f[4], n: f[3], pri: 2 });
    } else if (f[0] === 'k') {
      const [, k, v, w] = f;
      if (typeof castUiKill === 'function') castUiKill(k, v, w);
      castLog('kill', k, v, castOnScreen(v));
      if (A.haul.has(v)) { castTell('hauldead', 0, { a: v, b: k, n: A.haul.get(v), pri: 3, tera: k ? 1 : 0 }); A.haul.delete(v); }
      A.dry.set(v, (A.dry.get(v) || 0) + 1); if (k) A.dry.set(k, 0);
      if (A.dry.get(v) === 4) castTell('unlucky', 90, { a: v, n: 4, tera: 1 });
      if (k) {
        const pk = k + '>' + v, n = (A.pairs.get(pk) || 0) + 1; A.pairs.set(pk, n);
        if (n === 3 || n === 5 || n === 7) castTell('rival', 0, { a: k, b: v, n, pri: 2, tera: 1 });
      }
    } else if (f[0] === 'kb') {
      const [, k, v, , , wasTop, streak] = f;
      if (wasTop) castTell('leaderdown', 0, { a: v, b: k, pri: 3, tera: 1 });
      if (streak === 3) castTell('streak', 0, { a: k, n: 3, pri: 2 });
      if (streak === 5) castTell('wanted', 0, { a: k, n: 5, pri: 3, tera: 1 });
      if (m.fx.some(g => g[0] === 'm' && g[1] === 'revenge')) castTell('revenge', 0, { a: k, b: v, pri: 2 });
    }
  }
  for (const [id, s] of cast.stats) {
    const a = snap.ships.get(id);
    if (!a || !(a[7] & 1)) continue;
    if (s.heist >= 25) { const b = castRobbed(a, bases); castTell('robbing', 20, { a: id, b: b ? castBaseOf(b) : 0, n: s.heist, pri: 3 }); }
    if (s.cv >= 0.12 * Math.max(lead, 2500) && !s.dock) {
      if (!A.haul.has(id) && st - A.haulAt > 12 && castTell('haul', 40, { a: id, n: s.cv, pri: 2 }, id)) A.haulAt = st;
      A.haul.set(id, s.cv);
    }
  }
  for (const a of snap.ships.values()) if (a[13] === W_SNIPER && a[14] >= 7 && a[8] > 0 && !a[16] && (a[7] & 1)) {
    const t = castAimedAt(a, snap.ships);
    if (t) castTell('snipe', 20, { a: a[0], b: t[0], pri: 2 });
  }
  const boss = snap.fr && snap.fr[4] === 2 ? 1 : 0;
  if (boss && !A.boss) castTell('boss', 0, { pri: 2 });
  A.boss = boss;
  if (!m.g) return;
  if (mode !== 'team' && top) {
    if (!A.top) A.top = lead > 0 ? top[0] : 0;
    else if (top[0] === A.top) A.topNew = 0;
    else if (top[0] !== A.topNew) { A.topNew = top[0]; A.topAt = st; }
    else if (st - A.topAt >= 1.5) {
      A.top = top[0]; A.topNew = 0;
      if (st - castStart0 > 60) castTell('lead', 15, { a: top[0], n: lead - (lb[1] ? lb[1][1] : 0), pri: 3, tera: 1 });
    }
    const old = A.hist[0];
    if (old && st - castStart0 > 150) for (let i = 0; i < lb.length; i++) if (lb[i][1] > 0 && old.r.get(lb[i][0]) - (i + 1) >= 3) castTell('comeback', 60, { a: lb[i][0], n: i + 1, pri: 2, tera: 1 });
  }
  for (const e of G.ev) if (e[6] && !A.ev.has(e[0])) { A.ev.add(e[0]); castTell('event', 0, { n: e[5], type: EVENT_TYPES[e[1]] }); } // UI's cast-ui.js announces events itself: drop this line when CAST_STORIES goes on
  if (G.sp && G.sp[3] > 0 && castNear(G.sp[0], G.sp[1], G.sp[2] * 1.5, snap.ships) >= 2) castTell('supply', 60, { pri: 2 });
  if (!A.fin && G.tl <= G.fin) { A.fin = 1; castTell('final', 0, { pri: 3, tera: 1 }); }
  if (!A.closing && G.tl <= 60 && G.tl > 50 && G.fin > 70 && lb[1]) { A.closing = 1; castTell('closing', 0, { a: top[0], b: lb[1][0], n: lead - lb[1][1], pri: 3 }); }
  if (st - A.said > 40) castTell('quiet', 40, { tera: 1 });
}
const castOnScreen = id => { const s = castDrawn.get(id); if (!s) return 0; const x = SX(s.x), y = SY(s.y); return x > 0 && y > 0 && x < W && y < H ? 1 : 0; };

// ---------- Camera director ----------
// Every candidate: { key, kind, ids, x, y, view, score }. Same key = same story, so the shot goes on.
const castPair = (a, b) => 'd' + Math.min(a, b) + ':' + Math.max(a, b);
function castCandidates() {
  const S = castNow, out = [], now = performance.now(), G = S.g, live = [];
  for (const a of S.ships.values()) if (!a[16] && (a[7] & 1)) live.push(a);
  const add = (key, kind, ids, score, o) => out.push({ key, kind, ids, score, x: 0, y: 0, view: 0, ...o });
  S.kills = S.kills.filter(k => now < k.due + 200);
  for (const k of S.kills) add(k.k ? castPair(k.k, k.v) : 'f' + k.v, k.k ? 'duel' : 'follow', k.k ? [k.k, k.v] : [k.v], 100, { kill: 1, wide: k.w === W_SNIPER, x: k.x, y: k.y });
  if (!G) return out;
  const top = castRanked(G)[0], lead = top ? top[1] : 0, leader = lead > 0 ? top[0] : 0;
  if (G.fd) add('f' + G.fd[0], 'follow', [G.fd[0]], 80);
  const enemyNear = (a, r) => { let best = null; for (const b of live) { const d = Math.hypot(a[1] - b[1], a[2] - b[2]); if (d < r && castFoe(a[0], b[0])) { r = d; best = b; } } return best; };
  const hurt = id => S.hurt.has(id) && S.st - S.hurt.get(id) < 2, none = { cv: 0, heist: 0, dock: 0, rv: 0 };
  live.forEach((a, i) => {
    const id = a[0], s = S.stats.get(id) || none, p = players.get(id);
    if (a[13] === W_SNIPER && a[14] >= 5 && a[8] > 0) {
      const t = castAimedAt(a, S.ships);
      if (t) add(castPair(id, t[0]), 'duel', [id, t[0]], 55 + 3 * a[14], { wide: 1 });
    }
    for (let j = i + 1; j < live.length; j++) {
      const b = live[j], bs = S.stats.get(b[0]) || none;
      if (Math.hypot(a[1] - b[1], a[2] - b[2]) > 550 || !castFoe(id, b[0]) || !(hurt(id) || hurt(b[0]))) continue;
      add(castPair(id, b[0]), 'duel', [id, b[0]], 40 + 0.3 * (100 - Math.min(a[10], b[10])) + (id === leader || b[0] === leader ? 15 : 0) + (s.rv === b[0] || bs.rv === id ? 15 : 0));
    }
    if (s.heist > 0) { const b = castRobbed(a, S.bases); if (b) add('h' + id, 'base', [id], 50 + 0.4 * s.heist, { x: b[1], y: b[2] }); }
    const rich = Math.max(lead, 2000); // early on everybody is poor: that is no story yet
    if (s.cv >= 0.075 * rich && !s.dock) {
      const e = enemyNear(a, 600);
      add('f' + id, e ? 'duel' : 'follow', e ? [id, e[0]] : [id], 30 + 30 * Math.min(1, s.cv / (0.3 * rich)) + (e ? 15 : 0));
    }
    let q = a[7] & 1024 ? 30 : a[7] & 512 ? 20 : id === leader ? 18 : 0;
    if (p && !p.bot && !(a[7] & 64)) q = Math.max(q, 10 + Math.min(74, (castTick - (castSeenAt.has(id) ? castSeenAt.get(id) : castStart0)) / 1.5)); // everybody gets on TV
    if (q) add('f' + id, 'follow', [id], q);
  });
  if (G.sp && G.sp[3] > 0) add('supply', 'event', [], 45 + 0.3 * G.sp[3] + (castNear(G.sp[0], G.sp[1], G.sp[2] * 1.6, S.ships) > 1 ? 20 : 0), { x: G.sp[0], y: G.sp[1], view: 950 });
  if (S.fr) {
    const near = castNear(S.fr[0], S.fr[1], 700, S.ships), at = { x: S.fr[0], y: S.fr[1], view: 1200, fr: 1 };
    if (S.fr[4] === 2) add('boss', 'event', [], 40 + (near > 1 ? 15 : 0) + (S.fr[3] < 15 ? 30 : 0), at);
    else if (near) add('boss', 'event', [], 24 + 4 * Math.min(3, near), at);
  }
  for (const e of G.ev) { // storms, black holes and rich zones, when somebody is in there as they begin
    if (['golden', 'supply', 'boss', 'freighter', 'derelict'].includes(EVENT_TYPES[e[1]]) || !e[4]) continue;
    if (S.st - S.evAt.get(e[0] + ':' + e[6]) < 6 && castNear(e[2], e[3], e[4], S.ships)) add('e' + e[0], 'event', [], 32, { x: e[2], y: e[3], view: castClamp(e[4] * 2.4, 900, 1700) });
  }
  if (out.some(c => c.score > 25)) castBusyAt = castTick;
  add('map', 'map', [], cast.shot.key === 'map' && castTick - cast.shot.at > 5 ? 0 : 12 + (castTick - castBusyAt > 8 && castTick - castMapAt > 60 ? 20 : 0), { view: 4300 });
  return out;
}
function castDirect() { // 5 times a second. Returns the strongest candidate
  const best = new Map();
  let top = null;
  for (const c of castCandidates()) {
    const o = best.get(c.key);
    if (!o || c.score > o.score) best.set(c.key, c);
    if (!top || c.score > top.score) top = c;
  }
  if (!top || castClip) return top; // during a replay it only looks, it does not touch the picture
  const shot = cast.shot, mine = best.get(shot.key), held = castTick - shot.at, urgent = top.score >= 85;
  if (mine) castAim(mine); // same story: keep its cast and framing up to date
  if (castManual) { if (castTick < castManual) return top; castManual = null; cast.auto = 1; }
  if (!castCam) { castCut(top); return top; }
  const cur = mine ? mine.score - 3 * Math.max(0, held - (shot.kind === 'duel' ? 20 : 12)) : 0;
  if (top.key === shot.key || held < (urgent ? 1.5 : 3.5) || (castTick < castStay && !urgent)) return top;
  if (top.score > Math.max(0, cur) * 1.25 + 8 || (top.kill && !(mine && mine.kill))) castCut(top); // a kill is coming: always worth it
  return top;
}
function castAim(c) {
  const s = cast.shot, swap = castCam && (c.ids.join() !== s.ids.join() || c.kind !== s.kind), o = swap && castTarget();
  Object.assign(s, { kind: c.kind, ids: c.ids, wide: s.wide || c.wide, x: c.x || s.x, y: c.y || s.y, base: c.view || s.base, fr: c.fr });
  if (swap) castGlide(o, castTarget());
}
const castGlide = (o, n) => { castCam.ox += o.x - n.x; castCam.oy += o.y - n.y; castCam.tk = ''; }; // the old place becomes an offset that fades out
function castCut(c) {
  const from = castCam && castTarget();
  cast.shot = { kind: c.kind, ids: c.ids, x: c.x, y: c.y, view: c.view || 900, at: castTick, key: c.key, base: c.view, wide: c.wide, fr: c.fr };
  if (c.key === 'map') castMapAt = castTick;
  const to = castTarget(), pan = from && Math.hypot(to.x - from.x - castCam.ox, to.y - from.y - castCam.oy) < 900 && Math.abs(to.view / castCam.view - 1) < 0.4;
  if (pan) castGlide(from, to); else castCam = null; // null = a hard cut on the next frame
  castLog(c.kind, c.ids.slice(), Math.round(c.score), pan ? 'pan' : 'cut');
}
const castLeadOf = id => { // look ahead of a flying ship
  const s = castDrawn.get(id), v = s && !s.dead ? Math.hypot(s.vx, s.vy) : 0, k = v < 40 ? 0 : Math.min(250, v * 0.6) / v;
  return k ? { x: s.vx * k, y: s.vy * k } : { x: 0, y: 0 };
};
// The part of the picture no graphics cover, as fractions of the screen
const CAST_BOX = { x: 0.61, y: 0.465, w: 0.74, h: 0.71 };
function castFit(p, q, lo, hi, room) { // both in the picture; past `hi` it stays with p
  const need = Math.max((Math.abs(p.y - q.y) + 110) / CAST_BOX.h, (Math.abs(p.x - q.x) + 110) / (CAST_BOX.w * W / H)) * room, k = 0.5 * Math.min(1, hi / need);
  return { x: p.x + (q.x - p.x) * k, y: p.y + (q.y - p.y) * k, view: castClamp(need, lo, hi) };
}
function castTarget() {
  const s = cast.shot, a = castDrawn.get(s.ids[0]), b = castDrawn.get(s.ids[1]);
  if (s.kind === 'map') return { x: 0, y: 0, view: 4300 };
  if (s.kind === 'event') { const f = s.fr && snaps.length ? snaps[snaps.length - 1].fr : 0; return { x: f ? f[0] : s.x, y: f ? f[1] : s.y, view: s.base || 1200 }; }
  if (!a) return { x: s.x, y: s.y, view: 900 };
  if (s.kind === 'base') return castFit(a, s, 900, 1100, 1.1);
  if (s.kind === 'duel' && b && !b.dead && !s.wide && Math.hypot(a.x - b.x, a.y - b.y) > 900) return { x: a.x, y: a.y, view: 850, lead: 1 }; // the other one is long gone
  if (s.kind === 'duel' && b) { const weak = b.dead || (!a.dead && b.hp < a.hp) ? b : a; return castFit(weak, weak === a ? b : a, 620, s.wide ? 1500 : 1250, 1.2); }
  return { x: a.x, y: a.y, view: 850, lead: 1 };
}
function castMoveCam(dt) {
  const t = castTarget(), L = t.lead ? castLeadOf(cast.shot.ids[0]) : { x: 0, y: 0 };
  const c = castCam = castCam || { ox: 0, oy: 0, vx: 0, vy: 0, lx: L.x, ly: L.y, view: t.view, tk: '' }, k = 1 - Math.exp(-dt / 0.6);
  c.lx += (L.x - c.lx) * k; c.ly += (L.y - c.ly) * k;
  const jx = t.x - c.tx, jy = t.y - c.ty, j = Math.hypot(jx, jy); // the subject jumped (warp, a new partner): glide after it
  if (c.tk === cast.shot.key && j > 60 + 1500 * dt && j < 900) { c.ox -= jx; c.oy -= jy; }
  c.tx = t.x; c.ty = t.y; c.tk = cast.shot.key;
  const w = 5.5, ease = (o, v) => { const nv = castClamp(v + (-w * w * o - 2 * w * v) * dt, -1500, 1500); return [o + nv * dt, nv]; }; // critically damped: there in about 0.7 s
  [c.ox, c.vx] = ease(c.ox, c.vx); [c.oy, c.vy] = ease(c.oy, c.vy);
  const lim = Math.pow(1.35, dt);
  c.view = castClamp(t.view, c.view / lim, c.view * lim);
  cast.shot.view = c.view; scale = H / c.view;
  cam.x = t.x + c.ox + c.lx - (CAST_BOX.x - 0.5) * W / scale; cam.y = t.y + c.oy + c.ly + (0.5 - CAST_BOX.y) * H / scale;
}
function castNote(list, dt) { // where everyone is in the picture being drawn
  for (const s of list) {
    const o = castDrawn.get(s.id);
    if (s.flags & 1) castDrawn.set(s.id, { x: s.x, y: s.y, vx: s.vx, vy: s.vy, hp: s.hull + s.shield, dead: 0 });
    else if (o && !o.dead) { o.dead = 1; if (cast.shot.ids.includes(s.id)) castStay = castTick + 1.8; } // stay on the wreck for a moment
  }
  if (!cast.replay) for (const id of cast.shot.ids) { castSeenAt.set(id, castTick); cast.seen.set(id, (cast.seen.get(id) || 0) + dt); }
}

// ---------- Moments and replays ----------
function castFindMoments(m, snap) {
  const prev = castRec.length > 1 ? castRec[castRec.length - 2].snap : snap, final = global && global.tl <= global.fin;
  const said = key => m.fx.some(g => g[0] === 'm' && g[1] === key);
  if (prev.fr && prev.fr[4] === 2 && !snap.fr && m.fx.some(f => f[0] === 'x' && f[3] >= 5)) castMoment({ t: snap.t, k: 0, v: 0, w: -1, x: prev.fr[0], y: prev.fr[1], weight: 50, big: 1 });
  for (const f of m.fx) {
    if (f[0] !== 'k') continue;
    const [, k, v, w] = f, kb = m.fx.find(g => g[0] === 'kb' && g[2] === v) || [], row = prev.ships.get(v), at = snap.ships.get(v) || row;
    if (!at) continue;
    let weight = 5 + Math.min(30, 200 * (kb[4] || 0) / Math.max(1, global ? castRanked(global)[0][1] : 1)), big = 0;
    for (const [is, n] of [[kb[5], 40], [row && row[7] & 1024, 35], [row && row[7] & 512, 25], [said('revenge'), 20], [said('fdStopped'), 45],
      [k && w === W_SNIPER && m.fx.some(g => g[0] === 'sn' && g[5] === k && g[6] >= 10), 35], [k && castMoments.some(o => o.k === k && snap.t - o.t < 5000), 30]]) if (is) { weight += n; big = 1; }
    if (final) { weight = (weight + 10) * 1.5; big = 1; }
    castMoment({ t: snap.t, k, v, w, x: at[1], y: at[2], weight, big });
  }
}
function castMoment(o) {
  castMoments.push(o); if (castMoments.length > 12) castMoments.shift();
  if (o.big && (!castClipWait || o.weight > castClipWait.weight)) castClipWait = o;
}
const castCutClip = o => ({ ...o, rec: castRec.filter(r => r.t > o.t - 2300 && r.t < o.t + 900) });
function castClips(top) { // keep clips once they are complete, start a replay when nothing better is on
  const air = snaps[snaps.length - 1].t, o = castClipWait;
  for (const q of castMoments) if (!q.done && air > q.t + 850) { q.done = 1; if (!castBest || q.weight > castBest.weight) castBest = castCutClip(q); }
  if (!o || air < o.t + 1200) return;
  if (!o.cut) { o.cut = 1; castLastClip = castCutClip(o); }
  if (air > o.t + 5000) castClipWait = null;
  else if (castTick - castClipAt >= 25 && global && global.tl > 20 && !castNow.kills.length && !(top && top.score >= 80) && !castManual) castPlay(castLastClip, 0);
}
const castRate = d => d < -600 || d > 200 ? 0.6 : 0.3; // slow, and slower around the hit (d = ms after it)
function castPlay(clip, best) { // returns how many seconds it takes
  if (!clip || clip.rec.length < 3 || castClip || (!best && !CAST_REPLAYS)) return 0;
  const ids = [clip.k, clip.v].filter(Boolean), from = Math.max(clip.t - 2000, clip.rec[0].t + 1), to = Math.min(clip.t + 700, clip.rec[clip.rec.length - 1].t);
  castClip = { clip, best, t: from, to, i: clip.rec.findIndex(r => r.t >= from), keepCam: castCam, keepShot: cast.shot, keepDrawn: castDrawn };
  castClipAt = castTick; castClipWait = null;
  cast.replay = 1; castCam = null; castDrawn = new Map();
  cast.shot = { kind: ['event', 'follow', 'duel'][ids.length], ids, x: clip.x, y: clip.y, view: 900, at: castTick, key: 'replay', base: 1100, wide: clip.w === W_SNIPER };
  castPlate(1, { k: clip.k, v: clip.v, w: clip.w, best });
  castLog('replay', ids, Math.round(clip.weight), best ? 'best' : 'live');
  let secs = 0; for (let t = from; t < to; t += 10) secs += 0.01 / castRate(t - clip.t);
  return secs;
}
function castEndClip() {
  if (!castClip) return;
  const c = castClip; castClip = null;
  cast.replay = 0; cast.rate = 1; castCam = c.keepCam; cast.shot = c.keepShot; castDrawn = c.keepDrawn;
  fxBank(0); fxReplayDone(); SND.quiet(0);
  castPlate(0);
  castLog('replay end');
}
const castClock = () => castClip ? castClip.t : 0;
const castPlayBest = () => CAST_BEST ? castPlay(castBest, 1) : 0;
function castReplayFrame(dt) {
  const c = castClip, rec = c.clip.rec, real = performance.now(), live = { snaps, loot, pickups, bases, meteors, global, srvClock };
  cast.rate = castRate(c.t - c.clip.t);
  c.t += dt * 1000 * cast.rate;
  if (c.t >= c.to) { castEndClip(); return false; }
  let r = rec[0]; for (const e of rec) if (e.t <= c.t) r = e;
  fxBank(1); SND.quiet(0);
  try {
    snaps = rec.map(e => e.snap); ({ loot, pickups, bases, global } = r);
    meteors = r.meteors.map(o => ({ ...o, at: real - (c.t - r.t) }));
    srvClock = { st: r.st + (c.t - r.t) / 1000, at: real };
    for (; c.i < rec.length && rec[c.i].t <= c.t; c.i++) for (const f of rec[c.i].fx) onFx(f);
    castDraw(dt, dt * cast.rate);
  } finally {
    ({ snaps, loot, pickups, bases, meteors, global, srvClock } = live);
    fxBank(0);
  }
  return true;
}

// ---------- One frame of television ----------
function castDraw(dt, fxDt) {
  syncHudScale(); // names over the ships in TV size
  const ip = interpPair(), list = shipsNow(ip);
  renderMe = null;
  castNote(list, dt);
  castMoveCam(dt);
  loopSounds(list); SND.tvShips(list);
  shake = Math.min(shake, 4); punch = hitStop = 0;
  drawWorld(list, ip, dt, fxDt);
  if (typeof drawTvRadar === 'function' && phase === 'playing' && !cast.replay && cast.shot.kind !== 'map') { const u = H / 1080; drawTvRadar(list, W - 139 * u, 440 * u, 115 * u); }
}
let castFails = 0;
function castFrame(dt) { // whatever goes wrong, the picture stays on
  try { castAirFrame(dt); } catch (e) {
    if (castFails++ < 5) console.error('broadcast', e);
    fxBank(0); castClip = null; cast.replay = 0; cast.rate = 1; castManual = null; castCam = null; castStay = 0;
    cast.shot = { kind: 'map', ids: [], x: 0, y: 0, view: 4300, at: castTick, key: 'map' };
  }
}
function castAirFrame(dt) {
  const now = performance.now();
  castPump(now);
  if (!cast.on) return; // a message sent us back to the menu
  if (!snaps.length) { cam.x = cam.y = 0; scale = H / 4300; renderMe = null; drawWorld([], null, dt, dt); return; }
  if (phase === 'playing' && now - castUiAt >= 200) {
    castUiAt = now;
    const top = castDirect();
    if (!castClip) castClips(top);
    if (typeof castUiTick === 'function') castUiTick();
  }
  if (!castClip || !castReplayFrame(dt)) castDraw(dt, dt);
}

// ---------- The host at the keyboard ----------
function castKey(k) {
  if (!cast.on || phase !== 'playing') return false;
  if (cast.vote && k >= '1' && k <= '3') { if (cast.vote.types[k - 1] !== undefined) { cast.vote.picked = k - 1; sendMsg({ t: 'vote', i: k - 1 }); } return true; }
  if (k === 'a') { castManual = null; cast.auto = 1; return true; }
  if (k === 'r') { castPlay(castLastClip, 0); return true; }
  if (k.length !== 1 || k < '0' || k > '8') return false;
  const row = cast.board[k - 1];
  if (k !== '0' && !row) return true;
  castEndClip();
  castManual = castTick + 20; cast.auto = 0;
  castCut(k === '0' ? { key: 'map', kind: 'map', ids: [], score: 0, x: 0, y: 0, view: 4300 } : { key: 'f' + row.id, kind: 'follow', ids: [row.id], score: 0, x: 0, y: 0, view: 0 });
  return true;
}
