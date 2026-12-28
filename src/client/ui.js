// ---------- Words (all of them live in strings.js) ----------
const lookup = path => path.split('.').reduce((o, k) => o[k], STRINGS);
for (const e of document.querySelectorAll('[data-s]')) e.innerHTML = say(lookup(e.dataset.s));
for (const e of document.querySelectorAll('[data-ph]')) e.placeholder = say(lookup(e.dataset.ph));
document.title = STRINGS.gameName;
$('iosTip').innerHTML = say(STRINGS.menu.iosTip, { share: '<span id="shareIcon"></span>' });

// ---------- Screens ----------
function setMenuStatus(t) { $('menuStatus').textContent = $('tvStatus').textContent = t; }
function updateButtons() { for (const id of ['createBtn', 'joinBtn', 'practiceBtn', 'howPractice', 'tvStart', 'tvWatch']) $(id).disabled = !connected; }
function hideAll() { for (const id of ['menu', 'lobby', 'end', 'howto', 'tvAsk', 'tvLobby', 'tvEnd', 'tvMenu']) $(id).classList.add('hidden'); $('ui').classList.add('hidden'); document.body.classList.remove('playing'); }
function resetGame() {
  me = null; mePrev = null; info = null; global = null; pending = []; snaps = [];
  bases = []; loot = []; particles = []; floaters = []; killfeed = []; shots = []; pjSeen.clear();
  arcs = []; rings = []; hitMarks = []; dmgNums = []; shake = 0; hurt = 0; prevHp = -1; lostPts = 0; multi = 0;
  world = { ast: new Map(), walls: [], neb: [], gates: [] };
  seenEvents.clear(); boardOpen = false; shopDismissed = false;
}
function tvOff() { if (typeof castStop === 'function') castStop(); castUiStop(); tvStopShow(); } // the broadcast and its shows end
function showMenu(msg) {
  phase = 'menu';
  if (tv) tvMode(0);
  tvOff();
  if (party && party.party && lobbyCode) inviteMenu(lobbyCode); // the party goes on: one tap brings you back
  party = null;
  myId = null; lobbyCode = null; hostId = null; players = new Map();
  resetGame(); hideAll();
  $('menu').classList.remove('hidden');
  renderCareer($('menuCareer'));
  showHangar();
  setMenuStatus(msg || '');
}
function showLobby() {
  phase = 'lobby'; resetGame(); hideAll();
  if (tv) { tvOff(); tvShown = ''; if (tvRestarted) { tvRestarted = 0; tvNotice(STRINGS.tv.restarted); } return; }
  $('lobby').classList.remove('hidden');
  $('lobbyStatus').textContent = '';
}
function enterGame() {
  phase = 'playing'; resetGame(); hideAll();
  if (tv) { tvStopShow(); tvShown = ''; if (typeof castStart === 'function') castStart(); else castUiStart(); return; }
  careerDue = true; careerGain = null;
  gameStartAt = performance.now(); twistShown = false; ctSeen = ''; ctAt = 0;
  $('emotes').classList.add('hidden');
  document.body.classList.add('playing');
  $('ui').classList.remove('hidden');
  let seenTut = false;
  try { seenTut = !!localStorage.getItem('aa_tut'); } catch (_) {}
  if (!seenTut || forceTut) showTut(0);
  forceTut = false;
  if (document.activeElement) document.activeElement.blur();
}
function el(tag, cls, text) { const e = document.createElement(tag); if (cls) e.className = cls; if (text !== undefined) e.textContent = text; return e; }
function renderLobby() {
  if (tv) return tvLobby();
  $('lobbyCode').textContent = lobbyCode || '------';
  const list = [...players.values()].sort((a, b) => (mode === 'team' ? a.ti - b.ti : 0) || a.slot - b.slot);
  const isHost = hostId === myId;
  const ul = $('playerList'); ul.innerHTML = '';
  const art = ART.show($('lobby'), 'lobby', { ships: list.map(p => ({ color: p.color, paint: (p.sk || [0])[0] })) });
  art.onresize = () => { if (phase === 'lobby') renderLobby(); };
  for (const p of list) {
    const li = el('li'), spot = art.spots[list.indexOf(p)];
    if (spot) { li.style.left = Math.max(SAL, Math.min(innerWidth - SAR - spot.w, Math.round(spot.x))) + 'px'; li.style.top = Math.round(spot.y + 4) + 'px'; li.style.width = Math.floor(spot.w) + 'px'; }
    const dot = el('span', 'dot'); dot.style.background = p.color;
    const tags = [];
    const L = STRINGS.lobby;
    if (p.bot) tags.push(say(L.botTag, { level: [L.easy, L.normal, L.hard][p.diff] }));
    if (p.id === hostId) tags.push(L.host);
    if (p.id === myId) tags.push(L.you);
    if (p.away) tags.push(L.away);
    const who = el('div', 'who');
    who.append(dot, el('span', '', p.name));
    li.append(who, el('span', 'tag', tags.join(' · ')));
    if (isHost && p.bot) {
      const x = el('button', 'x', ''); x.innerHTML = iconSVG('close', 2);
      x.onclick = () => sendMsg({ t: 'kick', id: p.id });
      who.append(x);
    }
    if (spot && spot.w < (innerHeight >= 600 ? 200 : 140)) li.classList.add('narrow');
    ul.append(li);
    if (spot && li.offsetHeight) li.style.top = Math.min(innerHeight - li.offsetHeight - 2, Math.round(spot.y + 4)) + 'px';
  }
  $('lobbyCount').textContent = say(STRINGS.lobby.ships, { n: list.length });
  $('modeFfa').classList.toggle('on', mode !== 'team' && mode !== 'gun');
  $('modeTeam').classList.toggle('on', mode === 'team');
  $('modeGun').classList.toggle('on', mode === 'gun');
  $('modeFfa').disabled = $('modeTeam').disabled = $('modeGun').disabled = !isHost;
  $('gunNote').classList.toggle('hidden', mode !== 'gun');
  $('teamBtn').classList.toggle('hidden', mode !== 'team');
  $('botBox').classList.toggle('hidden', !isHost);
  $('addBotBtn').disabled = list.length >= 8;
  $('startBtn').classList.toggle('hidden', !isHost);
  $('waitMsg').classList.toggle('hidden', isHost);
  $('waitMsg').textContent = tvParty() ? STRINGS.tv[party.soon ? 'phoneSoon' : 'phoneWait'] : STRINGS.lobby.waiting;
  renderPickers(isHost);
}
// ---------- Match length and twist: the host picks, everyone sees ----------
const TWISTS = ['none', 'random', 'turbo', 'glass', 'rich', 'heavy', 'storm'];
let prefsSentFor = null;
const pref = (k, v) => { try { if (v === undefined) return localStorage.getItem(k); localStorage.setItem(k, v); } catch (_) {} return null; };
function renderPickers(isHost) {
  if (isHost && prefsSentFor !== lobbyCode) { // a new lobby of mine starts with what I picked last time
    prefsSentFor = lobbyCode;
    const m = Number(pref('aa_len')), k = pref('aa_twist');
    if (m && m !== lobbyOpts.len) sendMsg({ t: 'len', m });
    if (TWISTS.includes(k) && k !== lobbyOpts.tw) sendMsg({ t: 'twist', k });
  }
  for (const b of $('lenSeg').querySelectorAll('button')) {
    b.textContent = say(STRINGS.lobby.min, { n: b.dataset.m });
    b.classList.toggle('on', Number(b.dataset.m) === lobbyOpts.len);
    b.disabled = !isHost;
  }
  const t = STRINGS.twists[lobbyOpts.tw] || STRINGS.twists.none;
  $('twName').textContent = lobbyOpts.tw && lobbyOpts.tw !== 'none' ? t[0] : STRINGS.lobby.twistNone; $('twDesc').textContent = t[1];
  $('twPrev').disabled = $('twNext').disabled = !isHost;
}
function stepTwist(d) {
  const k = TWISTS[(TWISTS.indexOf(lobbyOpts.tw) + d + TWISTS.length) % TWISTS.length];
  pref('aa_twist', k); sendMsg({ t: 'twist', k });
}
$('twPrev').onclick = () => stepTwist(-1);
$('twNext').onclick = () => stepTwist(1);
for (const b of $('lenSeg').querySelectorAll('button')) b.onclick = () => { pref('aa_len', b.dataset.m); sendMsg({ t: 'len', m: Number(b.dataset.m) }); };
function showEnd() {
  phase = 'ended'; hideAll();
  $('end').classList.remove('hidden');
  const r = results;
  if (!r) return;
  if (tv) return tvEnd(r);
  $('endTitle').textContent = r.winner === 'Draw' ? STRINGS.end.draw : say(STRINGS.end.wins, { name: r.teams ? (r.teams[0] > r.teams[1] ? STRINGS.end.blue : STRINGS.end.red) : r.winner });
  const teams = $('endTeams');
  teams.classList.toggle('hidden', !r.teams);
  teams.innerHTML = '';
  if (r.teams) {
    const a = el('span', '', say(STRINGS.board.blue, { n: r.teams[0].toLocaleString() })); a.style.color = '#4fc3ff';
    const b = el('span', '', say(STRINGS.board.red, { n: r.teams[1].toLocaleString() })); b.style.color = '#ff6b6b';
    teams.append(a, b);
  }
  const top = r.standings[0], winner = top && players.get(top[0]);
  if (top) ART.show($('end'), 'end', { color: top[2], paint: ((winner && winner.sk) || [0])[0] });
  const rows = $('endRows'); rows.innerHTML = '';
  r.standings.forEach((s, i) => {
    const row = el('div', 'lbRow' + (s[0] === myId ? ' me' : ''));
    const dot = el('span', 'dot'); dot.style.background = s[2];
    row.append(el('span', 'rk', String(i + 1)), dot, el('span', 'who', s[1] + (s[7] ? ' ' + STRINGS.end.bot : '')),
      el('span', 'sc', mode === 'gun' ? say(STRINGS.end.step, { n: s[4] }) : s[4].toLocaleString()), el('span', 'kd', `${s[5]}/${s[6]}`));
    if (i < 3) row.classList.add('p' + (i + 1));
    if (i === 0) { const c = el('span', 'crown'); c.innerHTML = iconSVG('crown', 2); row.insertBefore(c, row.children[3]); }
    rows.append(row);
  });
  const aw = $('endAwards'); aw.innerHTML = '';
  for (const a of r.awards) {
    if (a[1] === '-') continue; // nobody earned it (Gun Game has no mining)
    const row = el('div', 'award');
    // a = [key, name, number], or an already written [title, name, detail]
    const def = STRINGS.awards[a[0] === 'survivor' && a[2] === 1 ? 'survivorOne' : a[0]];
    const left = el('span'); left.append(el('b', '', def ? def[0] : a[0]), document.createTextNode('  ' + a[1]));
    row.append(left, el('span', 'tag', !def ? a[2] : a[2] == null ? '' : say(def[1], { n: a[2].toLocaleString() })));
    aw.append(row);
  }
  endCareer(r);
  renderRematch();
}
function renderRematch() {
  const isHost = hostId === myId, re = lobbyOpts.re || [];
  const humans = [...players.values()].filter(p => !p.bot && !p.away).length, ready = re.includes(myId);
  $('againBtn').textContent = isHost ? STRINGS.end.again : STRINGS.end.rematch;
  $('againBtn').disabled = !isHost && ready;
  $('toLobbyBtn').classList.toggle('hidden', !isHost);
  $('endWait').textContent = re.length ? say(STRINGS.end.wantRematch, { n: re.length, total: humans }) : ready ? STRINGS.end.ready : '';
  $('againBtn').classList.toggle('hidden', tvParty());
  if (tvParty()) $('endWait').textContent = STRINGS.tv[party.soon ? 'phoneSoon' : 'phoneRematch'];
}

const IS_IPHONE = /iPhone|iPod/.test(navigator.userAgent);
const isStandalone = () => navigator.standalone === true || matchMedia('(display-mode: standalone)').matches || matchMedia('(display-mode: fullscreen)').matches;
const fsElement = () => document.fullscreenElement || document.webkitFullscreenElement;
const canFullscreen = () => { const d = document.documentElement; return !!(d.requestFullscreen || d.webkitRequestFullscreen); };
function lockLandscape() {
  if (screen.orientation && screen.orientation.lock) screen.orientation.lock('landscape').catch(() => {});
}
function goFullscreen() {
  if (fsElement() || isStandalone()) return;
  const d = document.documentElement;
  try {
    const r = d.requestFullscreen ? d.requestFullscreen({ navigationUI: 'hide' }) : d.webkitRequestFullscreen ? d.webkitRequestFullscreen() : null;
    if (r && r.then) r.then(lockLandscape).catch(() => {}); else lockLandscape();
  } catch (_) {}
}
if (IS_IPHONE && !isStandalone()) $('iosTip').classList.remove('hidden');
$('fsBtn').onclick = () => { if (canFullscreen()) goFullscreen(); else $('installHelp').classList.remove('hidden'); };
$('installOk').onclick = () => $('installHelp').classList.add('hidden');

// ---------- First-time tutorial ----------
const tutList = () => STRINGS.tutorial[inputMode === 'pc' ? 'pc' : 'touch'].slice(0, mode === 'gun' ? 2 : 5); // Gun Game: just fly and shoot
let tutStep = -1;
let tutFrom = null, tutDoneAt = 0, tutShop = false; // what things looked like when this step began
function showTut(i) {
  tutStep = i; tutFrom = null; tutDoneAt = 0; tutShop = false;
  const TUT = tutList();
  if (i < 0 || i >= TUT.length) {
    $('tut').classList.add('hidden'); tutStep = -1;
    try { localStorage.setItem('aa_tut', '1'); } catch (_) {}
    return;
  }
  $('tutStep').textContent = say(STRINGS.tutorial.step, { n: i + 1, total: TUT.length });
  $('tutText').innerHTML = say(TUT[i]);
  $('tutNext').textContent = STRINGS.tutorial.next;
  $('tutNext').classList.add('hidden');
  $('tut').classList.remove('hidden');
}
function finishTut() {
  const all = tutStep >= 4 || mode === 'gun';
  showTut(-1);
  if (all) toast(STRINGS.tutorial.ready);
}
// Each step moves on by itself once you have done the thing
function tutTick(shopOpen) {
  if (tutStep < 0 || !info.al || !renderMe) return;
  const now = performance.now(), f = tutFrom || (tutFrom = { t: now, x: renderMe.x, y: renderMe.y, far: 0, fired: firedTicks, cu: info.cu, sc: info.sc });
  if (tutStep === 4) { // the shop: the hint moves inside it, and closing it ends the lesson
    if (shopOpen) tutShop = true;
    $('tut').classList.toggle('hidden', shopOpen);
    if (tutShop && !shopOpen) finishTut();
    return;
  }
  if (tutDoneAt) { if (now - tutDoneAt > 900) { if (tutStep + 1 >= tutList().length) finishTut(); else showTut(tutStep + 1); } return; }
  f.far += Math.min(60, Math.hypot(renderMe.x - f.x, renderMe.y - f.y)); f.x = renderMe.x; f.y = renderMe.y;
  if (tutStep === 3 && info.cu < 0.5 && info.sc <= f.sc) return showTut(2); // lost the cargo on the way: mine again
  const done = [f.far > 200, firedTicks - f.fired > 12, info.cu - f.cu >= 8 || info.cu >= info.cap - 0.5, info.cu < 0.5 && info.sc > f.sc][tutStep];
  if (done) { tutDoneAt = now; $('tutText').textContent = STRINGS.tutorial.good; }
  else if (now - f.t > 25000) $('tutNext').classList.remove('hidden'); // stuck? let them move on
}
$('tutNext').onclick = () => showTut(tutStep + 1);
$('tutSkip').onclick = () => showTut(-1);
$('howBtn').onclick = () => { boardOpen = false; showTut(0); };
let learned = { move: 0, fire: 0 };
try { if (localStorage.getItem('aa_learned')) learned = { move: 99, fire: 99 }; } catch (_) {}
function getName() {
  const n = $('nameInput').value.trim() || STRINGS.menu.defaultName;
  try { localStorage.setItem('aa_name', n); } catch (_) {}
  return n;
}
$('createBtn').onclick = () => { goFullscreen(); sendMsg({ t: 'create', name: getName(), sk: myLooks() }); };
function startPractice() { forceTut = true; goFullscreen(); sendMsg({ t: 'create', name: getName(), practice: true, sk: myLooks() }); }
$('practiceBtn').onclick = startPractice;
$('howPractice').onclick = () => { $('howto').classList.add('hidden'); startPractice(); };
$('menuHowBtn').onclick = () => { $('menu').classList.add('hidden'); $('howto').classList.remove('hidden'); ART.show($('howto'), 'hangar', { color: ART.PAL.o, paint: myLooks()[0] }); renderHow(0); };
// ---------- How to Play: 4 short pages of picture boxes ----------
const HOW_BITS = {
  aim: ['...#...', '.#####.', '.#.#.#.', '###.###', '.#.#.#.', '.#####.', '...#...'],
  ore: ['..###..', '.#####.', '##.####', '####.##', '#.#####', '.#####.', '..###..'],
  skull: ['.#####.', '#######', '#..#..#', '#######', '.##.##.', '.#####.', '.#.#.#.'],
  swap: ['..#....', '.######', '..#....', '.......', '....#..', '######.', '....#..'],
  cash: ['...#...', '.#####.', '##.#...', '.#####.', '...#.##', '.#####.', '...#...'],
  warp: ['..###..', '.#...#.', '#..#..#', '#.###.#', '#..#..#', '.#...#.', '..###..'],
  star: ['...#...', '...#...', '#######', '.#####.', '..###..', '.##.##.', '##...##'],
  bomb: ['.....#.', '....#..', '..###..', '.#####.', '.#####.', '.#####.', '..###..'],
  double: ['.......', '##..##.', '.##..##', '..##..#', '.##..##', '##..##.', '.......'],
  crown: ['.......', '#..#..#', '##.#.##', '#######', '#######', '.......', '#######'],
  shield: ['#######', '#.....#', '#.###.#', '#.###.#', '.#.#.#.', '..#.#..', '...#...'],
};
let howAt = 0;
function howPicture(key) {
  if (key === 'ship') {
    const art = shipSprite('#4fc3ff', 0), c = document.createElement('canvas'); c.width = art.width; c.height = art.height; c.className = 'howShip';
    c.getContext('2d').drawImage(art, 0, 0); return c;
  }
  const bits = HOW_BITS[key] || { home: STATUS_BITS.home, bolt: STATUS_BITS.bolt, gun: STATUS_BITS.gun, bubble: BUBBLE_BITS }[key] || HOW_BITS.star;
  const s = el('span'); s.innerHTML = bitsSVG(bits, 4); return s;
}
function renderHow(i) {
  const pages = STRINGS.how.pages;
  howAt = Math.max(0, Math.min(pages.length - 1, i));
  const tabs = $('howTabs'); tabs.innerHTML = '';
  pages.forEach((pg, k) => { const b = el('button', k === howAt ? 'on' : '', pg.name); b.onclick = () => renderHow(k); tabs.append(b); });
  const box = $('howPage'); box.innerHTML = '';
  for (const [key, head, touch, pc] of pages[howAt].boxes) {
    const tile = el('div', 'howBox'), words = el('div'), p = el('p');
    p.innerHTML = say(inputMode === 'pc' && pc ? pc : touch, { name: STRINGS.toad.name }); // our own strings only
    words.append(el('h3', '', head), p); tile.append(howPicture(key), words); box.append(tile);
  }
  $('howPrev').disabled = howAt === 0; $('howNext').disabled = howAt === pages.length - 1;
}
$('howPrev').onclick = () => renderHow(howAt - 1);
$('howNext').onclick = () => renderHow(howAt + 1);
$('howBack').onclick = () => { $('howto').classList.add('hidden'); $('menu').classList.remove('hidden'); };
$('joinBtn').onclick = () => {
  const code = $('codeInput').value.replace(/\D/g, '');
  if (code.length !== 6) { setMenuStatus(STRINGS.menu.badCode); return; }
  goFullscreen(); sendMsg({ t: 'join', code, name: getName(), sk: myLooks() });
};
$('codeInput').addEventListener('input', e => { e.target.value = e.target.value.replace(/\D/g, '').slice(0, 6); });
$('codeInput').addEventListener('keydown', e => { if (e.key === 'Enter') $('joinBtn').click(); });
$('nameInput').addEventListener('focus', () => { if (inputMode === 'touch') document.querySelector('#menu .nametag').classList.add('typing'); });
$('nameInput').addEventListener('blur', () => document.querySelector('#menu .nametag').classList.remove('typing'));
$('nameInput').addEventListener('keydown', e => { if (e.key === 'Enter') $('codeInput').focus(); });
$('modeFfa').onclick = () => sendMsg({ t: 'mode', m: 'ffa' });
$('modeTeam').onclick = () => sendMsg({ t: 'mode', m: 'team' });
$('modeGun').onclick = () => sendMsg({ t: 'mode', m: 'gun' });
$('teamBtn').onclick = () => sendMsg({ t: 'team' });
for (const b of $('diffSeg').querySelectorAll('button')) {
  b.onclick = () => { botDiff = Number(b.dataset.d); for (const o of $('diffSeg').querySelectorAll('button')) o.classList.toggle('on', o === b); };
}
$('addBotBtn').onclick = () => sendMsg({ t: 'addbot', d: botDiff });
$('startBtn').onclick = () => { goFullscreen(); sendMsg({ t: 'start' }); };
$('leaveBtn').onclick = () => { clearSess(); sendMsg({ t: 'leave' }); showMenu(''); };
$('endLeaveBtn').onclick = () => { clearSess(); sendMsg({ t: 'leave' }); showMenu(''); };
// Leaving a match asks first, and "Stay" takes the place of the button you just pressed: a double tap never quits
function askLeave(on) { $('boardBtns').classList.toggle('hidden', on); $('boardAsk').classList.toggle('hidden', !on); }
$('quitBtn').onclick = () => askLeave(true);
$('quitNo').onclick = () => askLeave(false);
$('quitYes').onclick = () => { clearSess(); sendMsg({ t: 'leave' }); showMenu(''); };
$('againBtn').onclick = () => sendMsg(hostId === myId ? { t: 're', now: 1 } : { t: 're' });
$('toLobbyBtn').onclick = () => sendMsg({ t: 'again' });
$('shareBtn').onclick = () => {
  const url = `${location.origin}/?code=${lobbyCode}`;
  if (navigator.share) navigator.share({ title: STRINGS.gameName, text: say(STRINGS.lobby.shareText, { code: lobbyCode }), url }).catch(() => {});
  else if (navigator.clipboard) navigator.clipboard.writeText(url).then(() => { $('lobbyStatus').textContent = STRINGS.lobby.copied; }).catch(() => {});
};
$('boostBtn').addEventListener('pointerdown', e => {
  e.preventDefault(); boostQueued = true; boostPtrs.add(e.pointerId);
  try { $('boostBtn').setPointerCapture(e.pointerId); } catch (_) {} // keeps boosting if the thumb slides off
});
for (const type of ['pointerup', 'pointercancel', 'lostpointercapture']) $('boostBtn').addEventListener(type, e => boostPtrs.delete(e.pointerId));
$('swapBtn').addEventListener('pointerdown', e => { e.preventDefault(); sendMsg({ t: 'sw' }); });
$('lbBtn').onclick = () => { boardOpen = !boardOpen; };
$('decoyBtn').addEventListener('pointerdown', e => { e.preventDefault(); sendMsg({ t: 'dc' }); });
$('warpBtn').addEventListener('pointerdown', e => { e.preventDefault(); sendMsg({ t: 'wh' }); });
$('boardClose').onclick = () => { boardOpen = false; };
let crtOn = true;
try { crtOn = localStorage.getItem('aa_crt') !== '0'; } catch (_) {}
document.body.classList.toggle('nocrt', !crtOn); $('crtChk').checked = crtOn;
$('crtChk').onchange = () => { crtOn = $('crtChk').checked; document.body.classList.toggle('nocrt', !crtOn); try { localStorage.setItem('aa_crt', crtOn ? '1' : '0'); } catch (_) {} };
$('muteBtn').onclick = e => { e.stopPropagation(); $('volParty').classList.toggle('hidden', tv || !tvParty()); $('volPanel').classList.toggle('hidden'); };
for (const id of ['volM', 'volS']) {
  $(id).oninput = () => { SND.setVol($('volM').value / 100, $('volS').value / 100); updateMuteBtn(); };
  $(id).onchange = () => { if (id === 'volS') SND.play('coin'); };
}
document.addEventListener('pointerdown', e => {
  if (!$('volPanel').classList.contains('hidden') && !e.target.closest('#volPanel') && e.target.id !== 'muteBtn') $('volPanel').classList.add('hidden');
}, true);
updateMuteBtn();
$('lbBtn').innerHTML = iconSVG('board', 3); $('fsBtn').innerHTML = iconSVG('full', 3);
$('boardClose').innerHTML = iconSVG('close', 2); $('shareIcon').innerHTML = iconSVG('up', 2);
document.addEventListener('click', e => { if (e.target.closest && e.target.closest('button') && e.target.id !== 'muteBtn' && !e.target.closest('#boostBtn')) SND.play('click'); });
$('shopClose').onclick = () => { shopDismissed = true; };
$('shopBtn').onclick = () => { shopDismissed = false; shopForced = true; shopKey = ''; };
$('tabUp').onclick = () => { shopTab = 'up'; shopKey = ''; };
$('tabWp').onclick = () => { shopTab = 'wp'; shopKey = ''; };
$('tabIt').onclick = () => { shopTab = 'it'; shopKey = ''; };
try { $('nameInput').value = localStorage.getItem('aa_name') || ''; } catch (_) {}
const urlCode = new URLSearchParams(location.search).get('code');
// Invited (a link or a QR code with a lobby code): Join becomes the big button, making your own lobby the small one
function inviteMenu(code) {
  $('codeInput').value = code.replace(/\D/g, '').slice(0, 6);
  const cork = document.querySelector('.cork'), join = $('joinNote');
  if ($('codeInput').value.length !== 6 || join.parentNode === cork) return;
  join.replaceWith($('createBtn')); cork.prepend(join); cork.classList.add('invited');
  $('createBtn').className = 'pin'; $('joinBtn').className = 'plate';
}
if (urlCode) inviteMenu(urlCode);

// ---------- Pilot career: XP, rank and personal bests, saved on this device only ----------
let career = { xp: 0, m: 0, k: 0, bp: 0, bk: 0 }, careerDue = false, careerGain = null;
try { Object.assign(career, JSON.parse(localStorage.getItem('aa_career') || '{}')); } catch (_) {}
const levelNeed = lv => 250 + (lv - 1) * 100; // XP from this level to the next
function levelOf(xp) {
  let lv = 1;
  while (xp >= levelNeed(lv)) { xp -= levelNeed(lv); lv++; }
  return { lv, have: Math.floor(xp), need: levelNeed(lv) };
}
const rankOf = lv => STRINGS.career.ranks.reduce((name, r) => lv >= r[0] ? r[1] : name, '');
function renderCareer(box) {
  box.classList.toggle('hidden', !career.m);
  if (!career.m) return;
  const C = STRINGS.career, l = levelOf(career.xp);
  box.innerHTML = '';
  const head = el('div', 'chead'); head.append(el('b', '', say(C.level, { n: l.lv })), el('span', '', rankOf(l.lv)), el('em', '', say(C.xp, l)));
  const bar = el('div', 'xpbar'), fill = el('i'); fill.style.width = 100 * l.have / l.need + '%'; bar.append(fill);
  box.append(head, bar, el('div', 'cfoot', say(C.totals, { matches: career.m, kills: career.k, best: career.bp.toLocaleString() })));
}
// Adds this match to the career (once), then shows the bar filling up
function endCareer(r) {
  const mine = r.standings.findIndex(s => s[0] === myId), box = $('endCareer');
  let fresh = false;
  if (careerDue && mine >= 0) {
    careerDue = false; fresh = true;
    const s = r.standings[mine], C = STRINGS.career, before = career.xp;
    const parts = [[C.xpMatch, Math.round(10 * (lobbyOpts.len || 15))], [C.xpKills, 20 * s[5]], [C.xpPoints, Math.round(mode === 'gun' ? s[4] * 25 : s[4] / 20)], [C.xpPlace, [150, 90, 50][mine] || 0]];
    const gain = parts.reduce((a, p) => a + p[1], 0);
    const best = career.m > 0 && ((mode !== 'gun' && s[4] > career.bp) || s[5] > career.bk);
    career.xp += gain; career.m++; career.k += s[5]; if (mode !== 'gun') career.bp = Math.max(career.bp, s[4]); career.bk = Math.max(career.bk, s[5]);
    try { localStorage.setItem('aa_career', JSON.stringify(career)); } catch (_) {}
    careerGain = { gain, best, parts, from: levelOf(before), up: levelOf(career.xp).lv > levelOf(before).lv };
  }
  if (!careerGain) { box.classList.add('hidden'); return; }
  renderCareer(box);
  const C = STRINGS.career, g = careerGain, head = el('div', 'cgain');
  head.append(el('b', '', say(C.xpGain, { n: g.gain })), el('span', '', g.parts.filter(p => p[1]).map(p => `${p[0]} ${p[1]}`).join(' · ')));
  box.querySelector('.cfoot').replaceWith(head);
  if (g.up || g.best) box.append(el('div', 'cflag', [g.up ? C.levelUp : '', g.best ? C.newBest : ''].filter(Boolean).join('  ')));
  if (!fresh) return;
  const fill = box.querySelector('.xpbar i'), to = fill.style.width;
  fill.style.width = 100 * g.from.have / g.from.need + '%';
  const go = w => { void fill.offsetWidth; fill.style.transition = 'width .9s ease-out'; fill.style.width = w; };
  setTimeout(() => {
    go(g.up ? '100%' : to);
    SND.play('coin');
    if (g.up) setTimeout(() => { fill.style.transition = 'none'; fill.style.width = '0%'; go(to); SND.play('final'); }, 950);
  }, 500);
}
renderCareer($('menuCareer'));

// ---------- The hangar: fx draws the room (art.js), we place the name and the notice board on it ----------
// an art.js picture as a canvas, k screen pixels to one art pixel
function artCanvas(pix, k) {
  const c = pix.canvas();
  c.style.width = c.width * k + 'px'; c.style.height = c.height * k + 'px';
  return c;
}
// The window stays clear for the chase: the pitch sits low on its sill, your name tag stands on the floor by your ship
function placeMenuText(l, right) {
  const sub = document.querySelector('#menu .sub'), tag = document.querySelector('#menu .nametag'), win = l.window, ship = l.ship;
  const left = Math.max(SAL + 10, Math.round(win.x) + 6);
  const z = Number(getComputedStyle(document.documentElement).getPropertyValue('--z')) || 1;
  sub.style.left = left + 'px'; sub.style.maxWidth = Math.min(right - left - 10, Math.round(win.w) - 12) + 'px';
  sub.style.top = Math.round(Math.min(ship.y - 2, win.y + win.h) - sub.offsetHeight) + 'px';
  const tall = innerHeight >= 600; // room for the whole tag under the ship; a phone gets one row
  const beside = right - (ship.x + ship.w) - 14, roomy = !tall && beside >= 190;
  tag.classList.toggle('row1', !tall && !roomy);
  tag.style.width = (roomy ? Math.min(250, beside) : Math.min(250 * z, right - Math.max(SAL + 8, ship.x) - 8)) + 'px';
  tag.style.left = Math.round(roomy ? ship.x + ship.w + 6 : Math.max(SAL + 8, ship.x)) + 'px';
  tag.style.top = Math.round(tall ? Math.min(ship.y + ship.h + 8, innerHeight - tag.offsetHeight - 5) : innerHeight - tag.offsetHeight - 5) + 'px';
}
function showHangar() {
  const L = ART.show($('menu'), 'hangar', { color: ART.PAL.o, paint: myLooks()[0] });
  const place = l => {
    const cork = document.querySelector('#menu .cork'), room = Math.max(220, cork.getBoundingClientRect().left - SAL - 24);
    // the name is the biggest thing on the left: as wide as the wall allows, without pushing the ship's side of things off
    const box = $('menuTitle'); box.innerHTML = '';
    const logo = ART.logo(STRINGS.gameName, 999), w = Math.min(room, 640, innerHeight * (innerHeight < 500 ? 0.28 : 0.31) * logo.width / logo.height);
    const k = crisp(w / logo.width); logo.style.width = logo.width * k + 'px'; logo.style.height = logo.height * k + 'px';
    box.append(logo);
    placeMenuText(l, cork.getBoundingClientRect().left);
  };
  L.onresize = place;
  place(L);
}
document.fonts.load("8px 'Press Start 2P'").then(showHangar);
addEventListener('resize', () => setTimeout(() => { if (!$('menu').classList.contains('hidden')) showHangar(); }, 60)); // the logo is cut from this font

// ---------- Ship looks: unlocked by career level, only for show ----------
// a small picture of each boost trail, in fx's colours (twin uses your own colour)
function trailCss(i) {
  const c = (TRAIL_SWATCH[i] || []).length ? TRAIL_SWATCH[i] : ['#5ff2f2'], a = c[0];
  if (i === 1) return `linear-gradient(${a} 30%, transparent 30% 70%, ${a} 70%)`;
  if (i === 2) return `repeating-linear-gradient(90deg, ${a} 0 4px, transparent 4px 9px)`;
  if (i === 3) return `radial-gradient(circle, ${a} 3px, transparent 4px) 0 0 / 12px 100%`;
  return c.length > 1 ? `linear-gradient(90deg, ${c.join(',')})` : a;
}
function myLooks() {
  const lv = levelOf(career.xp).lv;
  let s = []; try { s = JSON.parse(localStorage.getItem('aa_sk') || '[]'); } catch (_) {}
  const ok = (v, list) => list[v] <= lv ? v : 0;
  return [ok(s[0] | 0, PAINT_LEVELS), ok(s[1] | 0, TRAIL_LEVELS)];
}
function renderLooks() {
  const lv = levelOf(career.xp).lv, sel = myLooks(), L = STRINGS.looks, color = ART.PAL.o;
  const art = ART.show($('looks'), 'paint', { color, paint: sel[0] });
  const fit = l => {
    if (!l.ship) return;
    const bench = document.querySelector('.bench'), z = Number(getComputedStyle(bench).zoom) || 1; // bigger on big screens
    bench.style.width = Math.max(280, Math.min(440, (innerWidth - SAR - 18 - l.ship.x - l.ship.w) / z)) + 'px';
  };
  art.onresize = fit; fit(art);
  [[$('paintRow'), L.paints, PAINT_LEVELS, 0], [$('trailRow'), L.trails, TRAIL_LEVELS, 1]].forEach(([row, names, need, part]) => {
    row.innerHTML = '';
    names.forEach((name, i) => {
      const locked = need[i] > lv, b = el('button', 'look' + (sel[part] === i ? ' on' : ''));
      let art;
      if (part === 0) art = artCanvas(ART.paintCan(i, color), 2);
      else { art = el('i'); art.style.background = trailCss(i); }
      b.append(art, el('span', '', locked ? say(L.locked, { n: need[i] }) : name));
      b.disabled = locked;
      b.onclick = () => { sel[part] = i; try { localStorage.setItem('aa_sk', JSON.stringify(sel)); } catch (_) {} renderLooks(); };
      row.append(b);
    });
  });
}
$('looksBtn').onclick = () => { $('looks').classList.remove('hidden'); renderLooks(); };
$('looksOk').onclick = () => { $('looks').classList.add('hidden'); showHangar(); };

// ---------- Quick chat ----------
ICONS.chat = ['#########', '#.......#', '#.#.#.#.#', '#.......#', '#########', '..##.....', '..#......'];
let emoteAt = 0;
$('emBtn').innerHTML = iconSVG('chat', 3);
STRINGS.emotes.forEach((text, e) => {
  const b = el('button', 'ghost', text);
  b.onclick = () => {
    $('emotes').classList.add('hidden');
    if (performance.now() - emoteAt < 2000) return;
    emoteAt = performance.now(); sendMsg({ t: 'em', e });
  };
  $('emotes').append(b);
});
const toggleEmotes = () => { if (phase === 'playing') $('emotes').classList.toggle('hidden'); };
$('emBtn').onclick = toggleEmotes;
canvas.addEventListener('pointerdown', () => $('emotes').classList.add('hidden'));

// ---------- HTML panels (updated a few times a second) ----------
let shopKey = '', boardKey = '', swapShown = -1, twistShown = false;
function updatePanels() {
  $('boardCode').textContent = lobbyCode ? say(STRINGS.board.code, { code: lobbyCode }) + (rtt ? say(STRINGS.board.ms, { n: Math.round(rtt) }) : '') : '';
  if (phase !== 'playing' || !info) return;
  // death banner
  const dead = !info.al;
  $('death').classList.toggle('hidden', !dead);
  if (dead) {
    $('deathT1').textContent = info.k ? say(STRINGS.death.by, { name: pname(info.k).toUpperCase() }) : STRINGS.death.title;
    $('deathT2').textContent = (lostPts ? say(STRINGS.death.lost, { n: lostPts.toLocaleString() }) : '') + say(STRINGS.death.respawn, { s: info.rs });
  } else lostPts = 0;
  // tell everyone which twist this match has
  if (!twistShown && matchTw !== 'none' && STRINGS.twists[matchTw] && tutStep < 0) {
    twistShown = true;
    shopHoldUntil = Date.now() + 2100; // the shop must not open on top of the twist announcement
    banner(STRINGS.lobby.twist, STRINGS.twists[matchTw][0].toUpperCase(), STRINGS.twists[matchTw][1]);
  }
  // shop
  if (!info.dk) { shopDismissed = false; shopForced = false; }
  const showShop = Date.now() > shopHoldUntil && mode !== 'gun' && info.al && info.dk && !shopDismissed && (tutStep < 0 || tutStep === 4) && (shopForced || info.c >= 150 || tutStep === 4);
  $('shop').classList.toggle('hidden', !showShop);
  tutTick(showShop);
  $('shopBtn').classList.toggle('hidden', !(mode !== 'gun' && info.al && info.dk && !showShop));
  const warping = info.wt > 0, showWarp = info.al && info.wh && (warping || !info.dk) && !showShop;
  $('warpBtn').classList.toggle('hidden', !showWarp);
  if (showWarp) $('warpSub').textContent = warping ? info.wt.toFixed(1) : '';
  $('boostBtn').classList.toggle('hidden', !!showShop);
  $('fsBtn').classList.toggle('hidden', !!(fsElement() || isStandalone() || (!canFullscreen() && !IS_IPHONE)));
  const hasDecoy = info.al && info.dc > 0;
  $('decoyBtn').classList.toggle('hidden', !hasDecoy || !!showShop);
  if (hasDecoy) $('decoyCount').textContent = '\u00D7' + info.dc;
  const two = info.al && info.sl && info.sl[1] >= 0;
  $('swapBtn').classList.toggle('hidden', !two || !!showShop);
  if (two) {
    const w = info.sl[1 - info.act];
    $('swapName').textContent = weaponText(w)[2];
    if (swapShown !== w) { swapShown = w; $('swapIcon').innerHTML = bitsSVG(weaponIcon(w), 3); }
  }
  if (showShop) {
    if (!shopL) openShopScene();
    else if ($('shop').dataset.seen !== '1') openShopScene();
    $('shop').dataset.seen = '1';
    const key = [shopTab, innerWidth, innerHeight, performance.now() < toadSold, tutStep, info.c, info.w, info.dc, info.bb, info.ins, info.wh, info.sl.join(','), info.own.join(','), info.u.join('')].join('|');
    if (key !== shopKey) { shopKey = key; renderShop(); }
  } else { $('shop').dataset.seen = ''; toadText = ''; }
  $('tabUp').classList.toggle('on', shopTab === 'up');
  $('tabWp').classList.toggle('on', shopTab === 'wp');
  $('tabIt').classList.toggle('on', shopTab === 'it');
  // leaderboard
  $('board').classList.toggle('hidden', !boardOpen);
  if (!boardOpen) askLeave(false);
  $('board').classList.toggle('side', dead);
  if (boardOpen && global) {
    const key = JSON.stringify(global.lb) + JSON.stringify(global.ts) + JSON.stringify(info.ct);
    if (key !== boardKey) { boardKey = key; renderBoard(); }
  }
}
const weaponText = i => STRINGS.weapons[WEAPONS[i][0]] || [WEAPONS[i][1], WEAPONS[i][2], WEAPONS[i][4]];
// damage, range and speed of each weapon, 1 to 5 (a rough guide)
const WSTATS = { pulse: [2, 3, 3], laser: [4, 3, 3], scatter: [4, 1, 2], missiles: [3, 4, 2], ion: [2, 3, 2], sniper: [5, 5, 1], drones: [2, 2, 4],
  gravity: [4, 3, 1], chain: [3, 2, 3], mines: [4, 1, 2], ricochet: [3, 4, 3], harpoon: [1, 3, 2] };
function statBars(k) {
  const box = el('div', 'stats');
  (WSTATS[k] || []).forEach((v, i) => {
    const s = el('span', '', STRINGS.shop.stats[i]);
    for (let j = 0; j < 5; j++) s.append(el('i', j < v ? 'on' : ''));
    box.append(s);
  });
  return box;
}
let teraWhy = '', teraLine = '', shopHoldUntil = 0, shopSel = {}, shopL = null, toadText = '', toadSold = 0, meeting = false;
// ---------- The shop: goods on the toad's shelves. Tap one to look, Buy is on the counter ----------
function shopGoods() {
  const S = STRINGS.shop, cash = info.c, money = n => '$' + n.toLocaleString();
  // state: what the Buy button can do. tag: what the paper on the shelf says
  const price = (cost, msg) => ({ cost, tag: money(cost), state: cash < cost ? 'poor' : 'buy', msg });
  if (shopTab === 'up') return UPGRADES.map(([k], i) => {
    const lvl = info.u[i], [name, desc] = STRINGS.upgrades[k];
    return { id: k, name, desc, sub: say(S.level, { n: lvl }), say: STRINGS.toad.upgrades,
      ...(lvl >= 5 ? { state: 'max', tag: S.maxTag } : price(UPGRADE_COST[lvl], { t: 'buy', u: k })) };
  });
  if (shopTab === 'it') {
    // prices match BUBBLE, DECOY and the items in the server's config.js
    const item = (id, name, desc, have, max, cost, msg) => ({ id, name: say(name, { n: have }), desc, say: STRINGS.toad.items,
      sub: have ? have + '/' + max : '', ...(have >= max ? { state: 'full', tag: S.fullTag } : price(cost, msg)) });
    return [item('bubble', STRINGS.shop.bubble, S.bubbleDesc, info.bb || 0, 1, 400, { t: 'buy', b: 1 }),
      item('decoy', S.decoy, S.decoyDesc, info.dc, 2, 300, { t: 'buy', d: 1 }),
      item('insurance', S.insurance, S.insuranceDesc, info.ins ? 1 : 0, 1, 250, { t: 'buy', i: 1 }),
      item('warp', S.warp, S.warpDesc, info.wh ? 1 : 0, 1, 350, { t: 'buy', h: 1 })];
  }
  return WEAPONS.map((w, i) => i).sort((a, b) => WEAPONS[a][3] - WEAPONS[b][3]).map(i => {
    const [k, , , cost] = WEAPONS[i], [name, desc] = weaponText(i), slot = info.sl.indexOf(i);
    const g = { id: k, name, desc, stats: k, say: STRINGS.toad.guns[k] };
    if (slot >= 0) return { ...g, state: info.act === slot ? 'hand' : 'equipped', tag: info.act === slot ? S.hand : S.yours };
    if (info.own.includes(i)) return { ...g, state: 'equip', tag: S.yours, msg: { t: 'eq', w: k } };
    return { ...g, ...price(cost, { t: 'buy', w: k }) };
  });
}
// why = the reason she talks: a new line only when that changes, so she doesn't chatter on every redraw
function toadSays(why, line, broke) {
  if (why !== teraWhy || !toadText) { teraWhy = why; teraLine = pick(line); }
  if (teraLine === toadText) return;
  toadText = teraLine; $('toadSay').textContent = teraLine; ART.talk();
  if (broke) $('toadSay').append(artCanvas(ART.laugh(), innerHeight >= 600 ? 3 : 2)); // can't afford it: the laughing guy
}
function renderShop() {
  const S = STRINGS.shop, L = shopL, goods = shopGoods();
  $('shopCash').textContent = '$' + info.c.toLocaleString();
  let sel = goods.find(g => g.id === shopSel[shopTab]) || goods.find(g => g.state === 'buy') || goods[0];
  shopSel[shopTab] = sel.id;
  const list = $('shopList'); list.innerHTML = '';
  const z = Number(getComputedStyle(document.documentElement).getPropertyValue('--z')) || 1; // words grow on big screens
  const cell = (Math.min(L.shelfX + L.shelfW, innerWidth - SAR) - L.shelfX) / 4, scale = Math.max(1, Math.floor(Math.min(Math.round(L.S), cell / 46)));
  goods.forEach((g, i) => {
    const b = el('button', 'good ' + g.state + (g === sel ? ' sel' : '') + (cell < 118 || z > 1 ? ' narrow' : ''));
    b.dataset.id = g.id;
    b.style.left = Math.round(L.shelfX + (i % 4) * cell) + 'px';
    const tall = Math.max(72, 18 * scale + Math.round(34 * z)); // big screens have bigger goods
    b.style.height = tall + 'px'; b.style.top = Math.round(L.shelves[i / 4 | 0] + 10 - tall) + 'px';
    b.style.width = Math.floor(cell - 4) + 'px';
    const tag = el('span', 'ptag', g.tag);
    if (g.sub && g.state !== 'max' && g.state !== 'full') tag.append(el('small', '', g.sub.replace(/^\D+/, '')));
    b.append(artCanvas(ART.good(g.id), scale), tag);
    b.onclick = () => {
      meeting = false;
      const again = shopSel[shopTab] === g.id;
      shopSel[shopTab] = g.id; shopKey = '';
      if (again && (g.state === 'buy' || g.state === 'equip')) buy(g); // second tap on the same thing takes it
      else renderShop();
    };
    list.append(b);
  });
  const box = $('shopInfo'); box.innerHTML = '';
  const words = el('div'); words.append(el('b', '', sel.name), el('p', '', sel.desc));
  box.append(words);
  if (sel.stats) box.append(statBars(sel.stats));
  else if (sel.sub) box.append(el('div', 'stats', sel.sub));
  const btn = $('shopBuy');
  btn.textContent = sel.state === 'buy' ? say(S.buy, { n: sel.cost.toLocaleString() }) : sel.state === 'poor' ? say(S.need, { n: (sel.cost - info.c).toLocaleString() })
    : { max: S.max, full: S.full, equip: S.equip, equipped: S.equipped, hand: S.inHand }[sel.state];
  btn.disabled = sel.state !== 'buy' && sel.state !== 'equip';
  btn.onclick = () => buy(sel);
  // the name plate sits on the apron
  const tag = $('toadName'), who = { name: STRINGS.toad.name };
  tag.textContent = who.name;
  tag.style.left = Math.round(L.bubble.x + ART.keeper().w * L.S / 2) + 'px'; tag.style.top = Math.round(L.counterY - 26 * L.S / 2) + 'px';
  $('shop').querySelector('.counter').style.top = L.counterY + 'px'; // what you picked lies on the counter
  if (tutStep === 4) toadSays('tut', say(STRINGS.tutorial.shopHint, who));
  else if (meeting) toadSays('meet', say(STRINGS.toad.meet, who));
  else if (performance.now() < toadSold) toadSays('sold' + toadSold, STRINGS.toad.sold);
  else if (sel.state === 'poor') toadSays('poor' + sel.id, STRINGS.toad.poor, true);
  else toadSays('good' + sel.id, sel.say);
  placeBubble();
}
// on a big screen Tera's words sit right above her head; on a phone, in the top corner
function placeBubble() {
  const b = $('toadSay'), big = innerHeight >= 600;
  b.style.left = big ? Math.round(shopL.bubble.x) + 'px' : '';
  b.style.top = big ? Math.round(shopL.counterY - 78 * shopL.S - b.offsetHeight - 22) + 'px' : '';
}
function buy(g) { sendMsg(g.msg); if (g.state === 'buy') toadSold = performance.now() + 2000; SND.play('coin'); }
function openShopScene() {
  meeting = !pref('aa_toad'); pref('aa_toad', '1'); // first visit ever: an introduction
  shopL = ART.show($('shop'), 'shop', {});
  shopL.onresize = l => { shopL = l; shopKey = ''; };
}
const contractText = ct => `${say(STRINGS.contracts[ct[0]] || ct[0], { need: ct[2] })} (${Math.floor(ct[1])}/${ct[2]}) · $${ct[3]}`;
function renderBoard() {
  $('boardContract').textContent = info.ct ? `${STRINGS.contracts.title}: ${contractText(info.ct)}` : '';
  const t = $('boardTeams');
  t.classList.toggle('hidden', !global.ts);
  t.innerHTML = '';
  if (global.ts) {
    const a = el('span', '', say(STRINGS.board.blue, { n: global.ts[0].toLocaleString() })); a.style.color = '#4fc3ff';
    const b = el('span', '', say(STRINGS.board.red, { n: global.ts[1].toLocaleString() })); b.style.color = '#ff6b6b';
    t.append(a, b);
  }
  const rows = $('boardRows'); rows.innerHTML = '';
  global.lb.slice().sort((a, b) => b[1] - a[1]).forEach((r, i) => {
    const row = el('div', 'lbRow' + (r[0] === myId ? ' me' : ''));
    const dot = el('span', 'dot'); dot.style.background = pcolor(r[0]);
    row.append(el('span', 'rk', String(i + 1)), dot, el('span', 'who', pname(r[0])), el('span', 'sc', r[1].toLocaleString()), el('span', 'kd', `${r[2]}/${r[3]}`));
    rows.append(row);
  });
}
setInterval(updatePanels, 150);

