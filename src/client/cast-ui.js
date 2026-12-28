// ---------- Hangar TV: everything written on the big screen (Party Mode). Owner: UI ----------
// The world behind it is drawn by cast.js; this file only reads `cast`, `global`, `players` and `snaps`.
const castUiT = STRINGS.tv, castUiOff = [0, 9, 3, 12, 5, 14, 2, 8]; // paper strips are not pinned up in a straight line
let castUi = null; // what is on air right now, null when nothing is
const castUiNow = () => performance.now() / 1000;
const tvParty = () => !!(party && party.party && hostId === party.party), // a phone in a party the TV runs
  tvHost = () => tv && hostId === myId;
const tvFly = (cls, ...kids) => { const e = el('div', cls); e.append(...kids); return e; };
const tvPic = (rows, px) => { const s = el('i', 'pic'); s.innerHTML = bitsSVG(rows, px); return s; };
const tvInk = p => { const i = el('i', 'chip'); i.style.background = p ? p.color : 'var(--S)'; return i; };
const tvSay = (line, vals) => say(line, vals).replace(/(^|\s)1 (kill|death|base|respawn|second|point|win)s\b/g, '$11 $2'); // "1 deaths" -> "1 death"
function tvText(e, text) { if (e.textContent !== text) e.textContent = text; }
function tvShip(p, big) { // the pilot's own ship, in its own paint
  const pix = (big ? ART.shipSide : ART.shipSmall)(p.color, (p.sk || [0])[0]), c = pix.canvas();
  c.className = 'ship'; c.style.aspectRatio = pix.w + '/' + pix.h; return c;
}
function castUiStart() {
  const air = $('tvAir'); air.innerHTML = '';
  const u = castUi = { ev: new Set(), rows: new Map(), queue: [], kills: [], story: 0, teraAt: -99, teraTill: 0, clock: '', graphics: 1, card: 0, cardAt: 0, vote: '' };
  u.clockEl = el('div', 'clock'); u.word = el('div', 'word'); u.blue = el('div', 'ts blue'); u.red = el('div', 'ts red'); u.code = el('div', 'code');
  u.bug = tvFly('tvBug', el('i', 'stripes'), u.blue, tvFly('mid', u.clockEl, u.word), u.red, u.code);
  u.logo = tvFly('tvLogo', el('b', '', castUiT.channel), tvFly('on', el('i'), document.createTextNode(castUiT.live)));
  u.board = el('div', 'tvBoard'); u.low = el('div', 'tvLow hidden'); u.cardEl = el('div', 'tvCard hidden'); u.feed = el('div', 'tvFeed');
  u.say = el('p'); u.desk = el('div', 'desk'); u.tera = tvFly('tvTera hidden', u.say, u.desk);
  u.votes = el('div', 'tvVote hidden'); u.plate = el('div', 'tvReplay hidden', castUiT.replay); u.wipe = tvFly('tvWipe hidden', el('b', '', castUiT.channel));
  u.help = tvFly('tvKeys hidden', ...castUiT.keys.map(([k, v]) => tvFly('', el('b', '', k), document.createTextNode(v))));
  air.append(u.bug, u.logo, u.board, u.feed, u.low, u.cardEl, u.tera, u.votes, u.plate, u.help, u.wipe);
  air.classList.remove('hidden', 'bare', 'replaying');
  ART.show(u.desk, 'desk', {});
  castUiTick();
}
function castUiStop() { castUi = null; $('tvAir').classList.add('hidden'); tvMenu(false); }
function castUiTick() {
  const u = castUi; if (!u) return;
  const now = castUiNow(), g = global, S = castUiT;
  // the clock; the last ten seconds tick
  const clock = fmtTime(g ? g.tl : 0), left = g ? Math.floor(g.tl) : 99;
  if (clock !== u.clock) { u.clock = clock; tvText(u.clockEl, clock); if (left > 0 && left <= 10) SND.play('tvTick'); }
  const double = activeType('golden');
  tvText(u.word, cast.replay ? S.replay : double ? S.double : S[mode] || S.ffa);
  u.bug.classList.toggle('hot', !!double); u.bug.classList.toggle('end', left <= 30); u.bug.classList.toggle('teams', mode === 'team');
  if (mode === 'team' && g && g.ts) { tvText(u.blue, g.ts[0].toLocaleString()); tvText(u.red, g.ts[1].toLocaleString()); }
  const room = [...players.values()].filter(p => !p.bot).length < 8 && lobbyCode;
  tvText(u.code, room ? say(S.code, { code: lobbyCode }) : ''); u.code.classList.toggle('hidden', !room);
  castUiBoard(u);
  if (g) for (const e of g.ev) if (e[6] && !u.ev.has(e[0])) { u.ev.add(e[0]); castUiStory({ key: 'event', n: e[5], type: EVENT_TYPES[e[1]], pri: 2 }); } // announced here, also while the other stories are off
  while (u.kills.length && now - u.kills[0].at > 7) u.kills.shift().e.remove();
  if (u.story && now > u.story) { u.story = 0; u.low.classList.add('hidden'); }
  if (u.teraTill && now > u.teraTill) { u.teraTill = 0; u.tera.classList.add('hidden'); }
  u.queue = u.queue.filter(s => now - s.at < 6);
  castUiVote(u);
  if (!u.story && u.queue.length && !cast.vote) castUiLow(u, u.queue.shift());
  castUiCard(u, now);
}
// ---- leaderboard: paper strips that slide to their new place ----
function castUiBoard(u) {
  const seen = new Set(), on = cast.shot.ids || [];
  cast.board.slice(0, 8).forEach((r, i) => {
    const p = players.get(r.id); if (!p) return;
    seen.add(r.id);
    let e = u.rows.get(r.id);
    if (!e) {
      e = { box: el('div', 'tvRow'), rank: el('b', 'rk'), name: el('span', 'nm'), pts: el('span', 'pts'), ic: el('i', 'pic'), gain: el('em') };
      e.chip = tvInk(p); e.box.append(e.rank, e.chip, e.name, e.ic, e.pts, e.gain); u.rows.set(r.id, e); u.board.append(e.box);
    }
    const y = `translate(calc(${castUiOff[p.slot & 7]} * var(--u)),calc(${i * 70} * var(--u)))`;
    if (e.y !== y) e.box.style.transform = e.y = y;
    if (e.ink !== p.color) e.chip.style.background = e.ink = p.color;
    tvText(e.rank, String(i + 1)); tvText(e.name, p.name); e.name.classList.toggle('long', p.name.length > 9);
    tvText(e.pts, mode === 'gun' ? say(castUiT.step, { n: Math.min(12, r.score + 1), total: 12 }) : Math.round(r.score).toLocaleString());
    tvText(e.gain, r.gain > 0 && mode !== 'gun' ? '+' + Math.round(r.gain).toLocaleString() : '');
    const f = r.flags || 0, ic = r.away ? 'away' : r.dead ? 'skull' : r.move > 0 ? 'up' : r.move < 0 ? 'down' : f & 1024 ? 'wanted' : f & 512 ? 'fire' : i === 0 && r.score > 0 ? 'crown' : '';
    if (e.icon !== ic) {
      e.icon = ic; e.ic.className = 'pic ' + ic;
      const bits = { away: STATUS_BITS.bolt, skull: ICONS.skull, up: ICONS.up, down: [...ICONS.up].reverse(), wanted: STATUS_BITS.wanted, fire: STATUS_BITS.fire, crown: ICONS.crown }[ic];
      e.ic.innerHTML = bits ? bitsSVG(bits, 4) : '';
    }
    e.box.classList.toggle('air', on.includes(r.id)); e.box.classList.toggle('dead', !!(r.dead || r.away));
  });
  for (const [id, e] of u.rows) if (!seen.has(id)) { e.box.remove(); u.rows.delete(id); }
}
// ---- kill feed ----
function castUiKill(k, v, w) {
  const u = castUi; if (!u) return;
  const name = id => { const s = el('span', '', pname(id)); s.style.color = pcolor(id); return s; };
  const killer = k && players.has(k) ? name(k) : el('span', '', w === -2 ? STRINGS.hud.turret : STRINGS.hud.space);
  const e = tvFly('kill', killer, tvPic(weaponIcon(w === undefined ? 0 : w), 4), name(v));
  u.feed.append(e); u.kills.push({ e, at: castUiNow() });
  while (u.kills.length > 4) u.kills.shift().e.remove();
}
// ---- stories: Tera says the big ones, the rest go on a taped strip ----
const castUiMood = { robbed: 'thrilled', hauldead: 'unimpressed', leaderdown: 'thrilled', rival: 'thrilled', wanted: 'thrilled', unlucky: 'bored', final: 'thrilled', quiet: 'bored', podium: 'thrilled' };
function castUiStory(s) { // { key, a, b, n, pri, tera, type: event name, name: a pilot who may have left the list }
  const u = castUi; if (!u || !castUiT.stories[s.key]) return;
  const now = castUiNow();
  if (s.tera && castUiT.tera[s.key] && now - u.teraAt > 12 && !cast.vote && !cast.replay) return castUiTera(s.key, s);
  s.at = now; u.queue.push(s); u.queue.sort((x, y) => (y.pri || 1) - (x.pri || 1) || x.at - y.at);
  if (u.queue.length > 2) u.queue.length = 2;
}
const castUiWords = s => ({ a: s.name || pname(s.a), b: pname(s.b), n: typeof s.n === 'number' ? Math.round(s.n).toLocaleString() : s.n, e: castUiT.eventNames[s.type] || '' });
function castUiTera(key, s) {
  const u = castUi, now = castUiNow();
  u.teraAt = now; u.teraTill = now + 4.5;
  tvText(u.say, tvSay(pick(castUiT.tera[key]), castUiWords(s))); u.tera.classList.remove('hidden');
  ART.talk(2600, castUiMood[key] || '');
}
function castUiLow(u, s) {
  const [head, sub] = castUiT.stories[s.key], w = castUiWords(s), p = players.get(s.a);
  u.low.innerHTML = '';
  if (p) u.low.append(tvInk(p));
  u.low.append(el('b', '', tvSay(head, w)), el('span', '', tvSay(sub, w)));
  u.low.classList.remove('hidden'); u.story = castUiNow() + 4;
}
// ---- who are we looking at ----
function castUiCard(u, now) {
  const id = cast.shot.kind === 'follow' ? cast.shot.ids[0] : 0, p = players.get(id), last = snaps[snaps.length - 1], a = last && last.ships.get(id);
  if (id !== u.card) { u.card = id; u.cardAt = now; u.cardEl.innerHTML = ''; }
  const show = p && a && now - u.cardAt > 2 && !u.story && !cast.vote && !cast.replay;
  u.cardEl.classList.toggle('hidden', !show);
  if (!show) return;
  if (!u.cardEl.firstChild) {
    const bar = k => { const f = el('i'); u['c_' + k] = f; return tvFly('bar ' + k, f); };
    u.cWep = el('i', 'pic'); u.cKd = el('span', 'kd'); u.cSub = el('span', 'cv'); u.cW = -1;
    u.cardEl.append(tvShip(p), tvFly('txt', tvFly('top', tvInk(p), el('b', '', p.name), u.cWep), tvFly('bars', bar('sh'), bar('hu'), bar('ca')), tvFly('bot', u.cKd, u.cSub)));
  }
  const st = cast.stats.get(id) || {}, row = cast.board.find(r => r.id === id) || { kills: 0, deaths: 0 };
  u.c_sh.style.width = a[11] + '%'; u.c_hu.style.width = Math.min(100, a[10]) + '%'; u.c_hu.classList.toggle('low', a[10] < 40); u.c_ca.style.width = Math.min(100, a[12] * 10) + '%';
  if (u.cW !== a[13]) { u.cW = a[13]; u.cWep.innerHTML = bitsSVG(weaponIcon(a[13]), 5); }
  tvText(u.cKd, tvSay(castUiT.kd, { k: row.kills, d: row.deaths }));
  tvText(u.cSub, st.rs > 0 ? say(castUiT.down, { n: st.rs }) : st.dock ? castUiT.docked : st.cv > 0 ? say(castUiT.cargo, { n: st.cv.toLocaleString() }) : '');
}
// ---- the room picks the next event ----
function castUiVote(u) {
  const v = cast.vote; u.votes.classList.toggle('hidden', !v); $('tvAir').classList.toggle('voting', !!v);
  if (!v) { u.vote = ''; return; }
  const key = v.types.join() + '|' + v.picked;
  if (key !== u.vote) {
    u.vote = key; u.votes.innerHTML = ''; u.bar = el('i');
    u.votes.append(tvFly('ask', el('b', '', castUiT.vote), el('span', '', castUiT.voteSub), tvFly('time', u.bar)),
      ...v.types.map((t, i) => tvFly('opt' + (v.picked === i ? ' on' : ''), el('b', '', String(i + 1)), el('span', '', castUiT.eventNames[EVENT_TYPES[t]] || ''))));
  }
  u.bar.style.width = Math.max(0, Math.min(100, v.left / 15 * 100)) + '%';
}
// ---- replay plate, with a steel shutter across the picture going in and out ----
function castUiReplay(on, r) {
  const u = castUi; if (!u) return;
  u.wipe.classList.remove('hidden', 'go'); void u.wipe.offsetWidth; u.wipe.classList.add('go');
  $('tvAir').classList.toggle('replaying', !!on); u.plate.classList.toggle('hidden', !on);
  tvText(u.plate, r && r.best ? castUiT.best : castUiT.replay);
  u.story = 0; u.low.classList.add('hidden');
  if (!on || !r || !r.v) return;
  const k = players.get(r.k), killer = k ? k.name : r.w === -2 ? STRINGS.hud.turret : STRINGS.hud.space;
  u.low.innerHTML = ''; u.low.append(tvInk(k), tvFly('who', el('b', '', killer), tvPic(weaponIcon(r.w === undefined ? 0 : r.w), 5), el('b', '', pname(r.v))));
  u.low.classList.remove('hidden'); u.story = castUiNow() + 7; u.queue = []; u.teraTill = 1;
}

// ---------- Keys and the menu while the TV is on ----------
let tvIdleT = 0;
function tvAwake() { // the mouse pointer hides itself after 3 s
  if (!tv) return;
  document.body.classList.remove('tvIdle'); clearTimeout(tvIdleT); tvIdleT = setTimeout(() => document.body.classList.add('tvIdle'), 3000);
}
addEventListener('mousemove', tvAwake, { passive: true });
function tvMenu(on) {
  $('tvMenu').classList.toggle('hidden', !on);
  tvArm($('tvStop'), 0); tvArm($('tvQuit'), 0); $('tvStop').classList.toggle('hidden', !tvHost() || phase !== 'playing');
  if (on) $('tvResume').focus();
}
function tvArm(b, on) { b.dataset.arm = on ? '1' : ''; b.textContent = on ? castUiT.sure : castUiT[b.id === 'tvStop' ? 'stop' : 'leave']; }
function tvSure(b, fn) { b.onclick = () => { if (b.dataset.arm) fn(); else tvArm(b, 1); }; }
tvSure($('tvStop'), () => { sendMsg({ t: 'stop' }); tvMenu(false); });
tvSure($('tvQuit'), () => { tvLeave(); showMenu(''); });
$('tvResume').onclick = () => tvMenu(false); $('tvMenuBtn').onclick = () => tvMenu(true);
function tvKey(e) { // true = used
  const k = e.key.toLowerCase(), box = !$('tvMenu').classList.contains('hidden') ? $('tvMenu') : phase === 'lobby' ? $('tvLobby') : phase === 'ended' ? $('tvEnd') : null;
  if (tvRun && tvRun.skip && (k === 'enter' || k === 'escape')) { tvRun.skip(); return true; }
  if (k === 'f') { if (fsElement()) (document.exitFullscreen || document.webkitExitFullscreen || (() => {})).call(document); else goFullscreen(); return true; }
  if (k === 'escape' && phase !== 'menu') { tvMenu($('tvMenu').classList.contains('hidden')); return true; }
  if (box && k.startsWith('arrow')) {
    const list = [...box.querySelectorAll('button:not(:disabled)')].filter(b => b.offsetParent), at = list.indexOf(document.activeElement), d = k === 'arrowleft' || k === 'arrowup' ? -1 : 1;
    if (list.length) list[at < 0 ? 0 : (at + d + list.length) % list.length].focus();
    return true;
  }
  if (box && box.contains(document.activeElement) && (k === 'enter' || k === ' ')) return false; // the browser presses the focused button
  if (phase === 'ended') { if (k === 'enter') { tvAgain(); return true; } if (k === ' ') { tvHold(); return true; } }
  if (phase !== 'playing' || !castUi) return false;
  if (k === 'h') { castUi.graphics ^= 1; $('tvAir').classList.toggle('bare', !castUi.graphics); return true; }
  if (k === 'k') { castUi.help.classList.toggle('hidden'); return true; }
  return typeof castKey === 'function' ? !!castKey(k) : false;
}
async function tvStayAwake() { try { if (navigator.wakeLock) await navigator.wakeLock.request('screen'); } catch (_) {} }
document.addEventListener('visibilitychange', () => { if (tv && document.visibilityState === 'visible') tvStayAwake(); });

// ---------- TV lobby: ticket with the QR code, ships rolling in, controls on the steel strip ----------
const tvBtn = (id, text, fn, cls) => { const b = el('button', cls || '', text); b.dataset.k = id; b.onclick = fn; return b; };
const tvPlace = (e, r) => { for (const [k, v] of [['left', r.x], ['top', r.y], ['width', r.w], ['height', r.h]]) if (v !== undefined) e.style[k] = Math.round(v) + 'px'; return e; };
const tvClear = box => { for (const e of [...box.children]) if (e.tagName !== 'CANVAS') e.remove(); };
let tvNote = '', tvNoteT = 0, tvBots = 1, tvPrefs = null;
function tvNotice(text) { // a line in the TV lobby for 12 s
  tvNote = text; clearTimeout(tvNoteT); tvNoteT = setTimeout(() => { tvNote = ''; if (tv && phase === 'lobby') tvLobby(); }, 12000);
  if (tv && phase === 'lobby') tvLobby();
}
function tvQr(text, size) {
  const m = (typeof qrMatrix === 'function' && qrMatrix(text)) || [], c = el('canvas', 'qr'), n = m.length + 8, g = (c.width = c.height = n, c.getContext('2d'));
  g.fillStyle = '#fffaf0'; g.fillRect(0, 0, n, n); g.fillStyle = '#191320';
  m.forEach((row, y) => { for (let x = 0; x < row.length; x++) if (Number(row[x])) g.fillRect(x + 4, y + 4, 1, 1); });
  c.style.width = c.style.height = Math.max(1, Math.floor(size / n)) * n + 'px'; // whole pixels per square, or phones struggle
  return tvFly('qrBox', c);
}
function tvLobby() {
  const box = $('tvLobby'), T = castUiT, L = STRINGS.lobby, list = [...players.values()].sort((a, b) => a.slot - b.slot);
  const had = document.activeElement && box.contains(document.activeElement) ? document.activeElement.dataset.k : '';
  $('lobby').classList.add('hidden'); box.classList.remove('hidden');
  const art = ART.show(box, 'tvlobby', { ships: list.map(p => ({ color: p.color, paint: (p.sk || [0])[0] })) });
  art.onresize = () => { if (tv && phase === 'lobby') tvLobby(); };
  tvClear(box);
  const u = Math.min(art.ticket.w / 520, art.ticket.h / 730);
  const tick = tvPlace(tvFly('tvTicket', el('b', '', T.scan), tvQr(`${location.origin}/?code=${lobbyCode}`, 420 * u), el('span', '', say(T.typeIt, { host: location.host })), el('div', 'digits', lobbyCode || '')), art.ticket);
  tick.style.setProperty('--u', u + 'px'); box.append(tick);
  list.forEach((p, i) => {
    const s = art.spots[i]; if (!s) return;
    const e = tvPlace(tvFly('tvName', tvFly('', tvInk(p), el('span', '', p.name))), s);
    if (mode === 'team') e.classList.add(p.ti ? 'red' : 'blue');
    const tag = list.length > 4 ? '' : p.away ? L.away : p.bot ? say(L.botTag, { level: [L.easy, L.normal, L.hard][p.diff] }) : ''; // two rows of ships leave no room for it
    if (tag) e.append(el('small', '', tag));
    box.append(e);
  });
  const note = tvNote || (!list.length ? T.empty : list.length < 2 ? T.min : '');
  if (note) box.append(el('div', 'tvEmpty', note));
  const bar = tvPlace(el('div', 'tvStrip'), art.strip); bar.style.setProperty('--u', Math.min(art.strip.h / 110, art.strip.w / 1770) + 'px'); box.append(bar);
  if (!tvHost()) { bar.append(el('span', '', L.waiting)); return; }
  if (tvPrefs !== lobbyCode) { // a new party starts with what this screen picked last time
    tvPrefs = lobbyCode;
    const m = Number(pref('aa_len')), k = pref('aa_twist');
    if (m && m !== lobbyOpts.len) sendMsg({ t: 'len', m });
    if (TWISTS.includes(k) && k !== lobbyOpts.tw) sendMsg({ t: 'twist', k });
  }
  const seg = (...b) => tvFly('tvSeg', ...b), bots = list.filter(p => p.bot), tw = STRINGS.twists[lobbyOpts.tw];
  bar.append(
    seg(...[['ffa', T.ffa], ['team', T.team], ['gun', T.gun]].map(([m, t]) => tvBtn('m' + m, t, () => sendMsg({ t: 'mode', m }), mode === m ? 'on' : ''))),
    seg(...[5, 10, 15, 20].map(m => tvBtn('l' + m, String(m), () => { pref('aa_len', m); sendMsg({ t: 'len', m }); }, lobbyOpts.len === m ? 'on' : '')), el('span', '', T.min1)),
    seg(tvBtn('tw', tw && lobbyOpts.tw !== 'none' ? tw[0] : L.twistNone, () => stepTwist(1), 'tw')),
    seg(tvBtn('b-', T.dropBot, () => sendMsg({ t: 'kick', id: bots[bots.length - 1].id })), tvBtn('bd', [L.easy, L.normal, L.hard][tvBots], () => { tvBots = (tvBots + 1) % 3; tvLobby(); }), tvBtn('b+', T.addBot, () => sendMsg({ t: 'addbot', d: tvBots }))),
    tvBtn('go', T.start, () => tvIntro(), 'plate'));
  const by = k => bar.querySelector(`[data-k="${k}"]`);
  by('b-').disabled = !bots.length; by('b+').disabled = list.length >= 8; by('go').disabled = list.length < 2;
  const f = (had && by(had)) || by('go'); if ($('tvMenu').classList.contains('hidden')) (f.disabled ? by('b+') : f).focus({ preventScroll: true });
}

// ---------- A little show is a list of [seconds, what to do]; anything new stops the old one ----------
let tvRun = null;
function tvHalt() { if (tvRun) { clearTimeout(tvRun.timer); tvRun = null; } $('tvIntro').classList.add('hidden'); }
function tvPlay(steps, done, skip) {
  tvHalt();
  const run = tvRun = { timer: 0, skip: skip && (() => { clearTimeout(run.timer); skip(); }) };
  const next = i => {
    if (tvRun !== run) return;
    if (i >= steps.length) { tvRun = null; if (done) done(); return; }
    const more = steps[i][1](); if (tvRun === run) run.timer = setTimeout(next, (more || steps[i][0]) * 1000, i + 1); // a step may say how long it really takes
  };
  next(0);
}
const tvCard = (...kids) => { const b = $('tvIntro'); b.innerHTML = ''; b.classList.remove('hidden'); b.append(...kids); };
const tvCount = [3, 2, 1].map(n => [1, () => { tvCard(tvFly('count', el('b', '', String(n)))); SND.play('tvTick'); }]);
function tvIntro(short) { // title, every pilot, 3-2-1, go
  const again = phase === 'ended', T = castUiT, list = [...players.values()].sort((a, b) => a.slot - b.slot);
  if (!tvHost() || list.length < 2) return;
  const count = () => tvPlay([...tvCount, [3, () => { sendMsg(again ? { t: 're', now: 1 } : { t: 'start' }); }]], tvHalt); // the match itself takes this card down
  sendMsg({ t: 'soon', on: 1 });
  if (short) return count();
  const night = tvNight(), tw = lobbyOpts.tw !== 'none' && STRINGS.twists[lobbyOpts.tw];
  tvPlay([[1.8, () => {
    tvCard(tvFly('title', el('b', '', T.channel), el('span', '', [T[mode], say(STRINGS.lobby.min, { n: lobbyOpts.len }), tw && tw[0]].filter(Boolean).join(', ')), el('p', '', pick(T.tera.intro)))); SND.play('tvSting');
  }], ...list.map(p => [0.9, () => {
    const w = (night[p.name] || {}).w || 0;
    tvCard(tvFly('pilot', tvShip(p, 1), tvFly('strip', tvInk(p), el('b', '', p.name)), el('span', '', p.bot ? T.botCard : w > 1 ? say(T.wins, { n: w }) : w ? T.win1 : T.rookie))); SND.play('blip');
  }])], count, count);
}

// ---------- After the match: horn, best play, podium, awards, table, next match ----------
let tvLast = '', tvLeft = 0, tvHeld = 0, tvShown = '', tvTableT = 0;
function tvNight(set) { // who won what tonight, forgotten 12 h after the last match
  try {
    if (set) { localStorage.setItem('aa_night', JSON.stringify({ at: Date.now(), who: set, last: tvLast })); return set; }
    const o = JSON.parse(localStorage.getItem('aa_night') || 'null');
    if (o && Date.now() - o.at < 43200000) { tvLast = tvLast || o.last; return o.who; }
  } catch (_) {}
  return {};
}
const tvWon = (r, s) => r.winner !== 'Draw' && (r.teams ? s[3] === (r.teams[0] > r.teams[1] ? 0 : 1) : s === r.standings[0]);
const tvPts = s => mode === 'gun' ? say(STRINGS.end.step, { n: s[4] }) : s[4].toLocaleString();
const tvPodium = r => ART.show($('tvEnd'), 'podium', { ships: r.standings.slice(0, 3).map(s => ({ color: s[2], paint: ((players.get(s[0]) || {}).sk || [0])[0] })) });
const tvPapers = (r, L) => r.standings.slice(0, 3).filter((s, i) => L['p' + (i + 1)]).map((s, i) => tvPlace(tvFly('tvBox b' + (i + 1), el('b', '', s[1]), el('span', '', tvPts(s))), L['p' + (i + 1)]));
function tvStopShow() { clearInterval(tvTableT); tvTableT = 0; tvHalt(); }
function tvEnd(r) {
  const sig = lobbyCode + JSON.stringify(r.standings); $('end').classList.add('hidden');
  if (tvShown === sig) { if (castUi) $('tvAir').classList.remove('hidden'); else $('tvEnd').classList.remove('hidden'); if (tvTableT && !tvRun) tvTable(r); return; } // somebody joined or voted: the show goes on
  tvStopShow(); tvShown = sig; tvHeld = 0;
  const night = tvNight();
  if (tvLast !== sig) { // every match counts once, also when the TV is refreshed
    tvLast = sig;
    for (const s of r.standings) if (!s[7]) { const n = night[s[1]] || (night[s[1]] = { w: 0, m: 0, k: 0 }); n.m++; n.k += s[5]; if (tvWon(r, s)) n.w++; }
    tvNight(night);
  }
  const box = $('tvEnd'), T = castUiT, stage = (...k) => { tvClear(box); box.append(...k); box.classList.remove('hidden'); };
  const off = () => { if (typeof castStop === 'function') castStop(); castUiStop(); $('tvIntro').classList.add('hidden'); };
  const who = r.winner === 'Draw' ? T.draw : r.teams ? say(T.winnerTeam, { a: STRINGS.end[r.teams[0] > r.teams[1] ? 'blue' : 'red'] }) : say(T.winner, { a: r.winner });
  const steps = [], row = id => r.standings.find(s => s[0] === id);
  if (castUi) {
    $('tvAir').classList.remove('hidden');
    steps.push([3, () => { SND.play('tvHorn'); tvCard(tvFly('title over', el('b', '', T.over), el('p', '', pick(T.tera.over)))); }],
      [0.01, () => { $('tvIntro').classList.add('hidden'); return typeof castPlayBest === 'function' ? castPlayBest() : 0; }]);
  }
  steps.push([8, () => {
    off();
    const L = tvPodium(r);
    stage(el('div', 'tvHead', who), ...tvPapers(r, L),
      ...(r.winner === 'Draw' || r.teams ? [] : [el('div', 'tvQuote', say(pick(T.tera.podium), { a: r.winner }))]));
  }]);
  // awards as [key, pilot id, number]
  const aw = (r.tv ? [['mvp', ...(r.tv.mvp || [])], ...(r.tv.awards || [])] : r.awards.map(([k, name, n]) => [k, (r.standings.find(s => s[1] === name) || [])[0], n])).filter(a => T.awards[a[0]] && row(a[1]));
  const cam = [...cast.seen].filter(([id]) => row(id)).sort((a, b) => b[1] - a[1])[0];
  if (cam && cam[1] > 20) aw.push(['camera', cam[0], cam[1]]);
  const sheet = el('div', 'tvAwards');
  aw.slice(0, 6).forEach(([k, id, n], i, all) => steps.push([i === all.length - 1 ? 3 : 1.5, () => {
    if (!i) stage(...tvPapers(r, tvPodium(r)), el('div', 'tvShade'), el('div', 'tvHead', T.awardsHead), sheet);
    const s = row(id), e = tvFly('aw', tvFly('t', el('b', '', T.awards[k][0]), el('span', '', tvSay(T.awards[k][1], { n: Math.round(n || 0).toLocaleString() }))), tvFly('w', tvInk({ color: s[2] }), el('b', '', s[1])));
    e.style.marginLeft = `calc(${castUiOff[i] * 3} * var(--u))`; sheet.append(e); SND.play('blip');
  }]));
  const table = () => { off(); tvStopShow(); tvLeft = 25; tvTable(r); tvTableT = setInterval(tvCountdown, 1000); };
  tvPlay(steps, table, table);
}
const tvReady = () => players.size >= 2 && [...players.values()].some(p => !p.bot && !p.away);
function tvCountdown() {
  if (!tv || phase !== 'ended') return tvStopShow();
  if (tvHost() && !tvHeld && tvReady() && !tvRun && --tvLeft <= 3) return tvAgain();
  tvNextLine();
}
function tvAgain() { if (tvTableT && !tvRun && tvReady() && tvHost()) { tvLeft = 8; tvIntro(true); } } // if the server says no, it tries again in 5 s
function tvHold() { if (tvTableT) { tvHeld ^= 1; if (!tvHeld) tvLeft = Math.max(tvLeft, 8); tvNextLine(); } }
function tvNextLine() {
  const e = $('tvNext'); if (!e) return;
  tvText(e, !tvHost() ? '' : !tvReady() ? castUiT.nobody : tvHeld ? castUiT.hold : say(castUiT.next, { n: tvLeft }));
  const h = $('tvEnd').querySelector('[data-k=hold]'); if (h) tvText(h, tvHeld ? castUiT.unwait : castUiT.wait);
}
function tvTable(r) {
  const box = $('tvEnd'), T = castUiT, night = Object.entries(tvNight()).sort((a, b) => b[1].w - a[1].w || b[1].k - a[1].k).slice(0, 8);
  const had = document.activeElement && box.contains(document.activeElement) ? document.activeElement.dataset.k : '';
  box.classList.remove('hidden'); tvPodium(r); tvClear(box);
  const line = (n, color, name, val) => tvFly('ln', el('b', '', String(n)), tvInk({ color }), el('span', '', name), el('em', '', val));
  const col = name => ([...players.values()].find(p => p.name === name) || { color: 'var(--S)' }).color;
  const next = el('div'); next.id = 'tvNext';
  const foot = tvFly('tvFoot', next);
  if (tvHost()) foot.append(tvBtn('change', T.change, () => { tvStopShow(); sendMsg({ t: 'again' }); }), tvBtn('hold', T.wait, tvHold), tvBtn('now', T.now, tvAgain, 'plate'));
  box.append(el('div', 'tvShade'), tvFly('tvSheet', el('h2', '', T.table), ...r.standings.map((s, i) => line(i + 1, s[2], s[1], tvPts(s)))));
  if (night.length) box.append(tvFly('tvSheet night', el('h2', '', T.tonight), ...night.map(([n, v], i) => line(i + 1, col(n), n, v.w === 1 ? T.oneWin : say(T.nWins, { n: v.w })))));
  box.append(foot); tvNextLine();
  const f = had && foot.querySelector(`[data-k=${had}]`); if (f) f.focus();
}

// ---------- Menu: "What's on tonight?" ----------
function tvAsk(on) {
  $('tvAsk').classList.toggle('hidden', !on); $('menu').classList.toggle('hidden', on);
  if (on) { ART.show($('tvAsk'), 'hangar', { color: ART.PAL.o, paint: 0 }); $('tvStart').focus(); }
}
function tvGo(fn) { goFullscreen(); tvStayAwake(); tvAwake(); fn(); }
$('tvBtn').onclick = () => tvAsk(true);
$('tvBack').onclick = () => tvAsk(false);
$('tvStart').onclick = () => tvGo(() => { if (typeof tvCreate === 'function') tvCreate(); });
$('tvWatch').onclick = () => {
  const code = $('tvCode').value.replace(/\D/g, '');
  if (code.length !== 6) { $('tvStatus').textContent = STRINGS.menu.badCode; $('tvCode').focus(); return; }
  tvGo(() => { if (typeof tvJoin === 'function') tvJoin(code); });
};
$('tvCode').addEventListener('input', e => { e.target.value = e.target.value.replace(/\D/g, '').slice(0, 6); });
$('tvCode').addEventListener('keydown', e => { if (e.key === 'Enter') $('tvWatch').click(); });
if (new URLSearchParams(location.search).has('tv')) tvAsk(true);
