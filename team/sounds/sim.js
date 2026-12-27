// Runs the game's real sound code outside the game, plus one scripted 8-ship fight. Used by the listening page and by the measuring script.
// makeSnd(assets source, audio source, AudioContext class, music clip): the sound code with a tiny pretend game around it.
function makeSnd(assets, audio, AC, clip) {
  audio = audio.replace(/\nfunction updateMuteBtn[\s\S]*/, '\n').replace("'/music-match.mp3'", JSON.stringify(clip || ''));
  return new Function('AC', 'pageDoc', assets + `
    const window = { AudioContext: AC }, localStorage = { getItem: () => null, setItem() {} };
    const document = { visibilityState: 'hidden', addEventListener: (...a) => pageDoc.addEventListener(...a) };
    const cam = { x: 0, y: 0 }, myId = 1, W_SNIPER = 5, global = { tl: 600, fin: 180 };
    const tv = 0, party = null, cast = { shot: { view: 850, ids: [] }, rate: 1, replay: 0 }, updateMuteBtn = () => {};
    let phase = 'playing', info = { al: 1, w: W_SNIPER }, me = { boostT: 0, bl: 0, en: 1 };
    ` + audio + `
    return { SND, me, info, music: on => { document.visibilityState = on ? 'visible' : 'hidden'; } };`)(AC, document);
}
// The two ways the game starts these sounds: today's build, and the new one
const NEW_WAY = {
  charge: (S, id, c) => { S.SND.hold('charge', id, id === 1 ? 1 : 0.55, id === 1 ? 0 : 300, 0, c); },
  full: S => S.SND.play('full'), aimed: (S, c) => S.SND.play('aimed', 1, undefined, undefined, c),
  shot: (S, mine, full, k) => S.SND.shot(mine ? 0 : 700, 0, mine ? 600 : 60, 40, mine, full, k),
  pop: (S, save) => S.SND.play('bubblePop', 1.4, 60, 40, save ? 1 : 0), up: S => S.SND.play('bubbleUp', 1),
  boost: () => {},
};
const OLD_WAY = {
  charge: (S, id, c) => { if (c < 1) S.SND.play('charge', id === 1 ? 0.55 : 0.35, id === 1 ? 0 : 300, 0, c); },
  full: S => S.SND.play('lock', 1.3), aimed: S => S.SND.play('aimed', 1),
  shot: (S, mine, full) => { const x = mine ? 0 : 700; if (full) S.SND.play('bigshot', 0.9, x, 0); S.SND.play('sniper', mine ? 1.2 : 0.9, x, 0); },
  pop: S => { S.SND.play('bubblePop', 1.4, 60, 40); S.SND.play('hm', 1.2, 60, 40); }, up: S => { S.SND.play('pickup'); S.SND.play('bubbleUp', 1); },
  boost: S => S.SND.play('boost'),
};
// Little scenes: each returns a function called every frame with the time since it started; it returns true when over
const once = fn => { let done = false; return () => { if (!done) { done = true; fn(); } }; };
const SCENES = {
  tap: (S, W) => t => { if (t < 0.1) W.charge(S, 1, 0.1); return t > 0.6; },
  charge: (S, W, to = 1, hold = 0.5, shoot = true) => { // charge to `to`, wait, fire
    const end = 1.4 * to + (to >= 1 ? hold : 0), full = once(() => W.full(S)), fire = once(() => shoot && W.shot(S, true, to >= 1, to));
    return t => { const c = Math.min(to, Math.round(t / 1.4 * 10) / 10); if (t < end) { if (c > 0) W.charge(S, 1, c); if (c >= 1) full(); } else fire(); S.info.al = shoot || t < end ? 1 : 0; return t > end + 1.1; }; // al 0: no fizzle, this demo just stops
  },
  aimed: (S, W, hit = 'shot') => { // somebody charges at you: a full shot, or a full shot into your bubble
    const fire = once(() => { if (hit === 'save') W.pop(S, true); if (hit) W.shot(S, false, true, 1); });
    return t => { const c = Math.min(1, Math.round(t / 1.4 * 10) / 10); if (t < 1.7) { if (c > 0) { W.charge(S, 2, c); W.aimed(S, c); } } else fire(); return t > 3; };
  },
  boost: (S, W, dry = true) => { // hold until empty, let go, ready again
    const go = once(() => W.boost(S));
    return t => {
      const m = S.me, stop = dry ? 1.6 : 0.5;
      if (t < stop) { go(); m.boostT = 0.1; m.en = 1 - t / 1.6; m.bl = 0; } else { m.boostT = 0; m.bl = dry && t < stop + 1.5 ? 1 : 0; }
      return t > stop + (dry ? 2 : 0.6);
    };
  },
  pop: (S, W) => { const p = once(() => W.pop(S, false)); return t => { p(); return t > 0.7; }; },
  save: (S, W) => { const p = once(() => { W.pop(S, true); W.shot(S, false, true, 1); }); return t => { p(); return t > 1.5; }; },
  one: (S, W, name) => { const p = once(() => S.SND.play(name)); return t => { p(); return t > 1.5; }; },
  countdown: S => { let n = 0; return t => { if (n < 5 && t >= n) { S.SND.play('tvTick'); n++; } if (n === 5 && t >= 5) { S.SND.play('tvHorn'); n++; } return t > 6.5; }; },
  up: (S, W) => { const p = once(() => W.up(S)); return t => { p(); return t > 0.7; }; },
};
// 15 seconds of 8 ships shooting, at the volumes the game uses. Same every time.
const FIGHT_S = 15;
function fightEvents(seedStart = 3) {
  let seed = seedStart; const r = () => (seed = seed * 16807 % 2147483647) / 2147483647;
  const ev = [], add = (t, ...a) => ev.push([t, ...a]);
  const gun = (name, every, spread, v) => { for (let t = r() * every; t < FIGHT_S; t += every * (0.8 + 0.4 * r())) if (Math.sin(t * 1.3 + spread) > -0.4) { add(t, name, v, 150 + r() * 500, r() * 300); if (r() < 0.5) add(t + 0.15, 'hit', 0.8, 100 + r() * 400, 0); } };
  gun('pulse', 0.22, 0, 1); gun('pulse', 0.22, 2, 0.7); gun('pulse', 0.25, 4, 0.7); gun('scatter', 0.8, 1, 0.7); gun('missile', 1.3, 3, 0.7); gun('chain', 1.6, 5, 1); gun('turret', 0.6, 2, 0.7);
  for (let t = 0.5; t < FIGHT_S; t += 0.9 + r()) { add(t, 'rock', 1, 200 + r() * 400, 0); if (r() < 0.5) add(t + 0.2, 'hm', 1); }
  for (const t of [2.2, 5.1, 8.8, 11.9]) { add(t, 'boom', 1, 300, 100); add(t + 0.02, 'kill', 1); }
  for (const t of [3.4, 7.1, 9.7, 12.6]) add(t, 'hurt', 0.9);
  return ev.sort((a, b) => a[0] - b[0]);
}
const FIGHT_PLAN = [[0.8, 'up'], [1.6, 'boost', false], [2.8, 'charge', 0.4], [4.2, 'charge', 1], [7.2, 'aimed', 'save'], [9.4, 'boost', true], [11.2, 'pop'], [12, 'aimed', 'shot']];
// returns a function to call every frame with the fight's time
function fight(S, W, opts = {}) {
  const ev = opts.bg === false ? [] : fightEvents(), plan = opts.plan === undefined ? FIGHT_PLAN.slice() : opts.plan.slice(); let live = [];
  return t => {
    while (ev.length && ev[0][0] <= t) S.SND.play(...ev.shift().slice(1));
    while (plan.length && plan[0][0] <= t) { const [at, name, ...a] = plan.shift(); live.push([at, SCENES[name](S, W, ...a)]); }
    live = live.filter(([at, f]) => !f(t - at));
    return t > FIGHT_S && !live.length;
  };
}
