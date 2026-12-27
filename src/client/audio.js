// ---------- Sound: effects from Kenney's free CC0 packs (kenney.nl), music from MP3 files ----------
// Volume: music and effects sliders, 0..1 each (remembered on this device)
const SND = (() => {
  let ac = null, sfx = null, unlocked = false, keeper = null, silent = null, sprite = null;
  let volM = 0.7, volS = 0.8;
  try {
    const v = JSON.parse(localStorage.getItem('aa_vol') || 'null');
    if (v) { volM = v.m; volS = v.s; }
    else { const old = Number(localStorage.getItem('aa_sound')) || 0; if (old >= 1) volM = 0; if (old >= 2) volS = 0; }
  } catch (_) {}
  const lastAt = {};
  const GAP = { pulse: 0.06, scatter: 0.08, missile: 0.07, ion: 0.08, turret: 0.07, drone: 0.07, laser: 0.16, charge: 0.11, aimed: 0.45, bigshot: 0.1, mineTick: 0.45, disc: 0.06, bounce: 0.04, heist: 0.8,
    hit: 0.06, hm: 0.04, hmHull: 0.04, rock: 0.06, rockBig: 0.08, droneDown: 0.05, chain: 0.1, boom: 0.08, mine: 0.3, blip: 0.1, click: 0.05, coin: 0.1, hurt: 0.08 };
  // Measured levels (each sound at its real pitch and volume): explosions are turned down,
  // warnings and hit feedback up, so nothing is painful and nothing important gets lost.
  const TRIM = { boom: 0.65, mineBoom: 0.65, gblast: 0.7, bigshot: 0.75, sniper: 0.85, meteor: 0.85, death: 0.9,
    aimed: 2.5, mineTick: 2, lock: 1.8, hm: 2, hit: 2.2, bubblePop: 1.8, pop: 1.8, mineDrop: 1.8, mine: 2, droneDown: 1.6,
    charge: 1.6, snap: 1.5, laser: 1.3, blip: 1.6, click: 1.8, emote: 2 };
  // soft ceiling for big fights: untouched below 0.7, then eases toward 0.98 instead of crackling
  function ceiling() {
    const w = ac.createWaveShaper(), c = new Float32Array(2049);
    for (let i = 0; i < 2049; i++) { const y = (i - 1024) / 512, a = Math.abs(y); c[i] = a < 0.7 ? y : Math.sign(y) * (0.7 + 0.28 * Math.tanh((a - 0.7) / 0.28)); }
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
    applyLevel();
    loadSprite();
  }
  function applyLevel() {
    if (sfx) sfx.gain.value = 2 * volS;
    if (curDeck >= 0 && decks[curDeck]) { clearInterval(decks[curDeck].fade); setDeckVol(decks[curDeck], MUSIC_VOL * volM); }
  }
  // play a sound; pass x,y to fade it with distance from the camera
  function play(name, v = 1, x, y, extra) {
    if (!ac || volS <= 0) return;
    if (ac.state !== 'running') { ac.resume().catch(() => {}); return; }
    if (x !== undefined) { const d = Math.hypot(x - cam.x, y - cam.y); v *= Math.max(0, 1 - d / 1150); if (v < 0.06) return; }
    let key = name, rate = 0.95 + Math.random() * 0.1; // small pitch wobble so repeats don't sound robotic
    if (name === 'charge') { key = 'laser'; rate = 0.55 + 1.6 * (extra || 0); } // sniper charge: rising whine
    else if (name === 'aimed') { key = 'lock'; rate = 0.7; }                     // someone is aiming at you
    else if (name === 'bubbleUp') { key = 'warp'; rate = 1.5; }
    else if (name === 'bubblePop') { key = 'pop'; rate = 0.55; }
    else if (name === 'emote') { key = 'blip'; rate = 1.4; }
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
    else if (name === 'bigshot') { key = 'gblast'; rate = 1.7; }                 // the crack of a full-charge shot
    if (name === 'hm' && extra) key = 'hmHull';
    if (name === 'laser' && extra) rate = 0.85 + 0.75 * extra; // pitch climbs as the beam heats up
    if (name === 'kill') rate = Math.pow(2, Math.min(4, (extra || 1) - 1) / 12 * 2); // climbs on multi-kills
    const now = ac.currentTime, gap = GAP[name] || GAP[key] || 0.03;
    if (lastAt[name] && now - lastAt[name] < gap) return;
    lastAt[name] = now;
    const m = SFX_MAP[key];
    if (!sprite || !m) return;
    const src = ac.createBufferSource(), g = ac.createGain();
    src.buffer = sprite; src.playbackRate.value = rate; g.gain.value = Math.min(1.5, v) * (TRIM[name] || 1);
    src.connect(g); g.connect(sfx); src.start(0, m[0], m[1] + 0.02);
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
    if (d.g) d.g.gain.value = d.vol; else if (canFade) d.a.volume = d.vol;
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
    fade(d, MUSIC_VOL * volM, secs);
  }
  function update() {
    if (!unlocked) return;
    if (phase !== 'ended') endDone = false;
    const want = volM > 0 && document.visibilityState === 'visible' ? wanted() : null;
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
    else if (curDeck >= 0 && decks[curDeck].a.paused && volM > 0) decks[curDeck].a.play().catch(() => {});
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
    volM = m; volS = sv;
    try { localStorage.setItem('aa_vol', JSON.stringify({ m: volM, s: volS })); } catch (_) {}
    applyLevel();
    if (keeper) { if (volM > 0 || volS > 0) keeper.play().catch(() => {}); else keeper.pause(); }
    update();
  }
  return { play, update, setVol, get music() { return volM; }, get sfxVol() { return volS; } };
})();

function updateMuteBtn() {
  const b = $('muteBtn'), m = SND.music, s = SND.sfxVol;
  b.innerHTML = iconSVG(m <= 0 && s <= 0 ? 'soundOff' : m <= 0 || s <= 0 ? 'soundHalf' : 'sound', 3);
  b.setAttribute('aria-label', 'Volume');
  $('volM').value = Math.round(m * 100); $('volS').value = Math.round(s * 100);
  $('volMv').textContent = Math.round(m * 100); $('volSv').textContent = Math.round(s * 100);
}

