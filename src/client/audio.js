// ---------- Sound: effects from Kenney's free CC0 packs (kenney.nl) plus home-made ones (SYNTH in assets.js), music from MP3 files ----------
// Volume: music and effects sliders, 0..1 each (remembered on this device)
const SND = (() => {
  let ac = null, sfx = null, fight = null, unlocked = false, keeper = null, silent = null, sprite = null;
  let volM = 0.7, volS = 0.8;
  try {
    const v = JSON.parse(localStorage.getItem('aa_vol') || 'null');
    if (v) { volM = v.m; volS = v.s; }
    else { const old = Number(localStorage.getItem('aa_sound')) || 0; if (old >= 1) volM = 0; if (old >= 2) volS = 0; }
  } catch (_) {}
  const lastAt = {};
  const GAP = { pulse: 0.06, scatter: 0.08, missile: 0.07, ion: 0.08, turret: 0.07, drone: 0.07, laser: 0.16, bigshot: 0.1, boost: 0.25, boostDry: 0.5, boostReady: 0.5, bubbleUp: 0.3, bubblePop: 0.08, tvHorn: 3, tvSting: 0.3, tvLead: 2, tvTick: 0.6, mineTick: 0.45, disc: 0.06, bounce: 0.04, heist: 0.8,
    hit: 0.06, hm: 0.04, hmHull: 0.04, rock: 0.06, rockBig: 0.08, droneDown: 0.05, chain: 0.1, boom: 0.08, mine: 0.3, blip: 0.1, click: 0.05, coin: 0.1, hurt: 0.08 };
  // Measured levels (each sound at its real pitch and volume): explosions are turned down,
  // warnings and hit feedback up, so nothing is painful and nothing important gets lost.
  const TRIM = { boom: 0.65, mineBoom: 0.65, gblast: 0.7, meteor: 0.85, death: 0.9,
    mineTick: 2, lock: 1.8, hm: 2, hit: 2.2, pop: 1.8, mineDrop: 1.8, mine: 2, droneDown: 1.6,
    snap: 1.5, laser: 1.3, blip: 1.6, click: 1.8, emote: 2,
    // home-made ones: rendered much louder than the pack, so they are turned down here
    charge: 0.17, thrust: 0.17, full: 0.5, fizzle: 0.5, sniper: 0.5, bigshot: 0.32, aimed: 0.6, boost: 0.3, boostDry: 0.45, boostReady: 0.32,
    bubbleUp: 0.32, bubblePop: 0.45, bubbleSave: 0.42, tvHorn: 0.42, tvSting: 0.42, tvLead: 0.42, tvTick: 0.5 };
  // pack sounds played underneath a home-made one, so it sits in the same world: [sound, speed, volume]
  const UNDER = { sniper: ['sniper', 1.35, 0.6], bigshot: ['gblast', 1.7, 0.8], boost: ['boost', 1.25, 0.9], bubblePop: ['pop', 0.55, 1.4] };
  const HOT = new Set(['full', 'bigshot', 'aimed', 'bubbleSave', 'bubblePop', 'bubbleUp', 'boostDry', 'tvHorn', 'tvSting', 'tvLead', 'tvTick']); // never turned down by duck()
  // make the home-made sounds one by one right after the page loads, so nothing stutters
  const made = {}, todo = Object.keys(SYNTH);
  (function next() { const k = todo.shift(); if (k) { made[k] = SYNTH[k](); setTimeout(next, 40); } })();
  function madeBuf(k) {
    const d = made[k];
    if (!d || d.getChannelData) return d;
    const b = ac.createBuffer(1, d.length, SYNTH_SR); b.getChannelData(0).set(d);
    return made[k] = b;
  }
  // soft ceiling for big fights: untouched below 0.6, then eases toward 0.85 instead of crackling (the rest is left for the music)
  function ceiling() {
    const w = ac.createWaveShaper(), c = new Float32Array(2049);
    for (let i = 0; i < 2049; i++) { const y = (i - 1024) / 512, a = Math.abs(y); c[i] = a < 0.6 ? y : Math.sign(y) * (0.6 + 0.25 * Math.tanh((a - 0.6) / 0.25)); }
    w.curve = c; w.connect(ac.destination);
    const pre = ac.createGain(); pre.gain.value = 0.5; pre.connect(w);
    return pre;
  }
  function silentUrl() { // tiny silent wav, used to unlock audio and keep iPhone audio awake
    const n = 4000, b = new ArrayBuffer(44 + n), v = new DataView(b), w = (o, s) => { for (let i = 0; i < s.length; i++) v.setUint8(o + i, s.charCodeAt(i)); };
    w(0, 'RIFF'); v.setUint32(4, 36 + n, true); w(8, 'WAVEfmt '); v.setUint32(16, 16, true); v.setUint16(20, 1, true); v.setUint16(22, 1, true);
    v.setUint32(24, 8000, true); v.setUint32(28, 8000, true); v.setUint16(32, 1, true); v.setUint16(34, 8, true); w(36, 'data'); v.setUint32(40, n, true);
    for (let i = 0; i < n; i++) v.setUint8(44 + i, 128);
    return URL.createObjectURL(new Blob([b], { type: 'audio/wav' }));
  }
  function loadSprite() {
    const bin = atob(SFX_MP3), bytes = new Uint8Array(bin.length);
    for (let i = 0; i < bin.length; i++) bytes[i] = bin.charCodeAt(i);
    const ok = buf => { sprite = buf; }, bad = () => {};
    try { const pr = ac.decodeAudioData(bytes.buffer, ok, bad); if (pr && pr.catch) pr.catch(bad); } catch (_) {}
  }
  function init() {
    if (ac) return;
    // iPhone: play sound even when the ring/silent switch is on silent
    try { if (navigator.audioSession) navigator.audioSession.type = 'playback'; } catch (_) {}
    const AC = window.AudioContext || window.webkitAudioContext;
    if (!AC) return;
    ac = new AC();
    const comp = ac.createDynamicsCompressor(); // glues the mix and keeps stacked explosions from clipping
    comp.threshold.value = -14; comp.ratio.value = 4; comp.attack.value = 0.003; comp.release.value = 0.15;
    const out = ac.createGain(); out.gain.value = 0.65; // the compressor adds its own boost; take it back
    comp.connect(out); out.connect(ceiling());
    sfx = ac.createGain(); sfx.connect(comp);
    fight = ac.createGain(); fight.connect(sfx);
    applyLevel();
    loadSprite();
  }
  function applyLevel() {
    if (sfx) sfx.gain.value = 2 * volS;
    if (curDeck >= 0 && decks[curDeck]) { clearInterval(decks[curDeck].fade); setDeckVol(decks[curDeck], MUSIC_VOL * music()); }
  }
  // ---- Party Mode ----
  // The TV plays the music for the whole room, so phones in its party start with music off. Their slider still works for
  // that party (partyM) and their saved setting (volM) stays as it was.
  let partyM = 0, partyId = 0;
  const inParty = () => !tv && !!(party && party.party);
  const music = () => inParty() ? partyM : volM;
  let mute = false; // while a replay runs, the live match goes on without sound
  // How much of a sound at x,y you hear. A phone hears 1150 units round its ship. The TV hears what is in the picture and a
  // bit beyond; the wider the shot, the softer each sound, so the whole map at once isn't a wall of noise.
  function near(x, y) {
    const view = tv ? cast.shot.view : 0, range = tv ? Math.max(900, view * 1.3) : 1150;
    return Math.max(0, 1 - Math.hypot(x - cam.x, y - cam.y) / range) * (tv ? Math.max(0.4, Math.min(1, Math.sqrt(1000 / view))) : 1);
  }
  const slow = () => tv && cast.replay ? 0.55 + 0.45 * cast.rate : 1; // slow motion sounds deeper
  // the TV has no ship of its own: play the boost of the ships it is showing
  const shown = new Set();
  function tvShips(list) {
    for (const s of list) {
      if (!(s.flags & 1) || !(s.flags & 4) || !cast.shot.ids.includes(s.id)) { shown.delete(s.id); continue; }
      if (!shown.has(s.id)) { shown.add(s.id); play('boost', 0.8, s.x, s.y); }
      hold('thrust', s.id, 0.8, s.x, s.y, 0.6);
    }
  }
  // play a sound; pass x,y to fade it with distance from the camera
  function play(name, v = 1, x, y, extra) {
    const tvSound = name.startsWith('tv');
    if (!ac || volS <= 0 || (mute && !tvSound)) return;
    if (ac.state !== 'running') { ac.resume().catch(() => {}); return; }
    if (x !== undefined) { v *= near(x, y); if (v < 0.06) return; }
    let key = name, rate = 0.95 + Math.random() * 0.1; // small pitch wobble so repeats don't sound robotic
    if (name === 'bubblePop' && extra) name = key = 'bubbleSave'; // it stopped a full sniper shot
    if (name === 'emote') { key = 'blip'; rate = 1.4; }
    else if (name === 'drop') { key = 'meteor'; rate = 1.3; }
    else if (name === 'mineDrop') { key = 'pop'; rate = 0.7; }
    else if (name === 'mineTick') { key = 'lock'; rate = 1.7; }
    else if (name === 'mineBoom') { key = 'boom'; rate = 1.45; }
    else if (name === 'disc') { key = 'drone'; rate = 0.6; }
    else if (name === 'bounce') { key = 'hmHull'; rate = 1 + 0.2 * (extra || 0); }
    else if (name === 'hook') { key = 'missile'; rate = 1.7; }
    else if (name === 'latch') { key = 'hmHull'; rate = 0.6; }
    else if (name === 'snap') { key = 'hit'; rate = 0.55; }
    else if (name === 'bossCharge') { key = 'alarm'; rate = 1.35; }
    else if (name === 'heist') { key = 'alarm'; rate = 1.7; }
    else if (name === 'warpUp') { key = 'warp'; rate = 0.5; }
    else if (name === 'sniper') rate = 1.35 - 0.45 * (extra || 0); // small charge = thin and high
    else if (name === 'aimed') rate = extra >= 1 ? 1.15 : 1;
    if (name === 'hm' && extra) key = 'hmHull';
    if (name === 'laser' && extra) rate = 0.85 + 0.75 * extra; // pitch climbs as the beam heats up
    if (tvSound) rate = 1;
    if (name === 'kill') rate = Math.pow(2, Math.min(4, (extra || 1) - 1) / 12 * 2); // climbs on multi-kills
    if (!tvSound) rate *= slow();
    const now = ac.currentTime, gap = name === 'aimed' ? 0.55 - 0.3 * (extra || 0) : GAP[name] || GAP[key] || 0.03; // the alarm hurries as they charge
    if (lastAt[name] && now - lastAt[name] < gap) return;
    lastAt[name] = now;
    v = Math.min(1.5, v);
    if (DUCK[name] && v > 0.4) duck(0.35, DUCK[name]);
    const u = UNDER[name];
    if (u) sound(null, u[0], u[1] * rate, v * u[2], name);
    const g = sound(madeBuf(name), key, rate, v * (TRIM[name] || 1), name);
    if (name === 'bigshot') big = g;
    if ((name === 'bigshot' || name === 'bubbleSave') && big && Math.abs(lastAt.bubbleSave - lastAt.bigshot) < 0.1) big.gain.setTargetAtTime(0, now + 0.05, 0.03); // the crack, then room for the bubble's gong
  }
  function sound(buf, key, rate, vol, name) {
    const m = SFX_MAP[key];
    if (!buf && (!sprite || !m)) return;
    const src = ac.createBufferSource(), g = ac.createGain();
    src.buffer = buf || sprite; src.playbackRate.value = rate; g.gain.value = vol;
    src.connect(g); g.connect(HOT.has(name) ? sfx : fight);
    if (buf) src.start(); else src.start(0, m[0], m[1] + 0.02);
    return g;
  }
  // a big moment: the fight and the music step back, then return
  const DUCK = { bigshot: 0.25, bubbleSave: 0.6, tvHorn: 1, tvLead: 0.6, tvSting: 0.35 };
  let dipUntil = 0, dip = 1, big = null;
  function duck(to, secs) {
    const t = ac.currentTime; dipUntil = t + secs;
    fight.gain.cancelScheduledValues(t); fight.gain.setTargetAtTime(to, t, 0.01); fight.gain.setTargetAtTime(1, t + secs, 0.12);
  }
  // the sniper shot, heard from the spot where the beam passes closest to you
  let myShotAt = -9;
  function shot(x1, y1, x2, y2, mine, full, k) {
    const dx = x2 - x1, dy = y2 - y1, t = Math.max(0, Math.min(1, ((cam.x - x1) * dx + (cam.y - y1) * dy) / (dx * dx + dy * dy || 1)));
    if (mine && ac) myShotAt = ac.currentTime;
    play(full ? 'bigshot' : 'sniper', (mine ? 1.2 : 0.9) * (full ? 1 : 0.6 + 0.5 * k), x1 + dx * t, y1 + dy * t, k);
  }

  // ---- held sounds: call hold() every frame, they stop by themselves when you stop calling ----
  const held = new Map();
  let frame = 0;
  function hold(name, id, v, x, y, extra = 0) {
    if (!ac || volS <= 0 || mute || ac.state !== 'running') return;
    if (x !== undefined && id !== myId) v *= near(x, y);
    const key = name + id, full = extra >= 1;
    let h = held.get(key), rate = 1;
    if (name === 'charge') { rate = 0.8 * Math.pow(2, 1.9 * extra); v *= full && id === myId ? 0.45 : 0.55 + 0.45 * extra; } // yours goes calm once it is ready
    else if (name === 'thrust') rate = 0.8 + 0.35 * extra; // sinks as the bar empties
    rate *= slow();
    if (!h) {
      const buf = madeBuf(name);
      if (!buf || v < 0.06 || (id !== myId && held.size >= 4)) return;
      h = { name, id, src: ac.createBufferSource(), g: ac.createGain() };
      h.src.buffer = buf; h.src.loop = true; h.src.playbackRate.value = rate; h.g.gain.value = 0;
      h.src.connect(h.g); h.g.connect(fight); h.src.start(); held.set(key, h);
    }
    h.frame = frame;
    h.src.playbackRate.setTargetAtTime(rate, ac.currentTime, 0.04);
    h.g.gain.setTargetAtTime(v * TRIM[name], ac.currentTime, 0.03);
  }
  function dropHeld() {
    for (const [key, h] of held) if (h.frame < frame) {
      held.delete(key); h.g.gain.setTargetAtTime(0, ac.currentTime, 0.025); h.src.stop(ac.currentTime + 0.2);
      // your charge ended without a shot, and you are still there holding the sniper: it fizzled
      if (h.name === 'charge' && h.id === myId && ac.currentTime - myShotAt > 0.3 && info && info.al && info.w === W_SNIPER) play('fizzle');
    }
    frame++;
  }
  // your own boost, straight from the predicted ship, so it sounds the moment you press
  let was = null;
  function boostSounds() {
    const s = phase === 'playing' && info && info.al ? me : null;
    if (s && was) {
      if (s.boostT > 0 && !was.on) play('boost');
      if (s.bl && !was.dry) play('boostDry');
      if (!s.bl && was.dry) play('boostReady');
    }
    if (s && s.boostT > 0) hold('thrust', myId, 1, undefined, undefined, s.en);
    was = s && { on: s.boostT > 0, dry: !!s.bl };
  }

  // ---- music: plain audio players (iPhones don't silence these) ----
  const TRACKS = { menu: '/music-menu.mp3', match: '/music-match.mp3', final: '/music-final.mp3', end: '/music-end.mp3' };
  const MUSIC_VOL = 0.5;
  const missing = new Set();
  let decks = [], curDeck = -1, curTrack = null, endDone = false, canFade = true;
  function makeDeck() {
    const a = new Audio(); a.preload = 'auto'; a.setAttribute('playsinline', '');
    const d = { a, track: null, fade: null, g: null, vol: 0 };
    if (!canFade && ac) { // iPhone: route through a gain node so the music slider works
      try { d.g = ac.createGain(); d.g.gain.value = 0; ac.createMediaElementSource(a).connect(d.g); d.g.connect(ac.destination); } catch (_) { d.g = null; }
    }
    a.addEventListener('error', () => { if (d.track && a.src.indexOf('blob:') !== 0) { missing.add(d.track); if (curTrack === d.track) curTrack = null; } });
    a.addEventListener('ended', () => { if (d.track === 'end') { endDone = true; curTrack = null; } });
    a.src = silent; a.play().catch(() => {});
    return d;
  }
  function setDeckVol(d, v) {
    d.vol = Math.max(0, Math.min(1, v));
    if (d.g) d.g.gain.value = d.vol * dip; else if (canFade) d.a.volume = d.vol * dip;
  }
  function fade(d, to, secs, done) {
    clearInterval(d.fade);
    if (!canFade && !d.g) { if (done) done(); return; }
    const from = d.vol, t0 = performance.now();
    d.fade = setInterval(() => {
      const k = Math.min(1, (performance.now() - t0) / (secs * 1000));
      setDeckVol(d, from + (to - from) * k);
      if (k >= 1) { clearInterval(d.fade); if (done) done(); }
    }, 50);
  }
  function wanted() {
    if (phase === 'playing') return global && global.tl <= global.fin ? 'final' : 'match';
    if (phase === 'ended') return endDone ? 'menu' : 'end';
    return 'menu';
  }
  function switchTo(track) {
    curTrack = track;
    const secs = track === 'final' ? 0.8 : 1.5;
    if (curDeck >= 0) { const old = decks[curDeck]; fade(old, 0, secs, () => old.a.pause()); }
    if (!track || missing.has(track)) { curDeck = -1; return; }
    curDeck = curDeck === 0 ? 1 : 0;
    const d = decks[curDeck];
    clearInterval(d.fade);
    d.track = track; d.a.loop = track !== 'end'; d.a.src = TRACKS[track];
    setDeckVol(d, 0);
    d.a.play().catch(() => {});
    fade(d, MUSIC_VOL * music(), secs);
  }
  let wasParty = false;
  function update() {
    if (!unlocked) return;
    if (ac) {
      dropHeld(); boostSounds();
      const to = ac.currentTime < dipUntil ? 0.45 : 1;
      if (dip !== to) { dip = to < dip ? to : Math.min(1, dip + 0.04); if (decks[curDeck]) setDeckVol(decks[curDeck], decks[curDeck].vol); }
    }
    if (phase !== 'ended') endDone = false;
    if (inParty() !== wasParty || (party && party.party && party.party !== partyId)) {
      wasParty = inParty(); if (wasParty && party.party !== partyId) { partyId = party.party; partyM = 0; }
      applyLevel(); updateMuteBtn();
    }
    const want = music() > 0 && document.visibilityState === 'visible' ? wanted() : null;
    if (want !== curTrack) switchTo(want);
  }
  // first touch / click / key unlocks audio (browsers block sound until then)
  function unlock() {
    init();
    if (ac && ac.state !== 'running') ac.resume().catch(() => {});
    if (!silent) silent = silentUrl();
    if (!keeper) { keeper = new Audio(silent); keeper.loop = true; keeper.setAttribute('playsinline', ''); }
    if (keeper.paused && (volM > 0 || volS > 0)) keeper.play().catch(() => {});
    if (!decks.length) {
      const probe = new Audio(); probe.volume = 0.5; canFade = Math.abs(probe.volume - 0.5) < 0.01; // iPhones ignore volume
      decks = [makeDeck(), makeDeck()];
    }
    if (!unlocked) { unlocked = true; curTrack = undefined; update(); }
    else if (curDeck >= 0 && decks[curDeck].a.paused && music() > 0) decks[curDeck].a.play().catch(() => {});
  }
  for (const ev of ['touchend', 'click', 'pointerup', 'mousedown', 'keydown']) document.addEventListener(ev, unlock, true);
  document.addEventListener('visibilitychange', () => {
    if (document.visibilityState === 'hidden') {
      for (const d of decks) d.a.pause();
      if (keeper) keeper.pause();
      curTrack = null;
      if (ac) ac.suspend().catch(() => {});
    } else if (ac) ac.resume().catch(() => {});
  });
  function setVol(m, sv) {
    if (inParty()) partyM = m; else volM = m;
    volS = sv;
    try { localStorage.setItem('aa_vol', JSON.stringify({ m: volM, s: volS })); } catch (_) {}
    applyLevel();
    if (keeper) { if (volM > 0 || volS > 0) keeper.play().catch(() => {}); else keeper.pause(); }
    update();
  }
  return { play, hold, shot, update, setVol, quiet: on => { mute = !!on; }, tvShips, get music() { return music(); }, get sfxVol() { return volS; } };
})();

function updateMuteBtn() {
  const b = $('muteBtn'), m = SND.music, s = SND.sfxVol;
  b.innerHTML = iconSVG(m <= 0 && s <= 0 ? 'soundOff' : m <= 0 || s <= 0 ? 'soundHalf' : 'sound', 3);
  b.setAttribute('aria-label', 'Volume');
  $('volM').value = Math.round(m * 100); $('volS').value = Math.round(s * 100);
  $('volMv').textContent = Math.round(m * 100); $('volSv').textContent = Math.round(s * 100);
}

