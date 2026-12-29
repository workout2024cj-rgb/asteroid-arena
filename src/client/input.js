// ---------- Input ----------
const sticks = { L: { id: null, ox: 0, oy: 0, x: 0, y: 0 }, R: { id: null, ox: 0, oy: 0, x: 0, y: 0 } };
const taps = new Map();
const keys = {};
const mouse = { x: 0, y: 0, active: false, down: false };
// 'pc' (keyboard + mouse) or 'touch'. Starts from the device type and follows whatever input you actually use.
let inputMode = matchMedia('(hover: hover) and (pointer: fine)').matches ? 'pc' : 'touch';
function setInputMode(m) {
  if (m === inputMode && document.body.classList.contains(m === 'pc' ? 'pc' : 'touch')) return;
  inputMode = m;
  document.body.classList.toggle('pc', m === 'pc');
  document.body.classList.toggle('touch', m === 'touch');
  for (const e of document.querySelectorAll('.pcOnly')) e.classList.toggle('hidden', m !== 'pc');
  for (const e of document.querySelectorAll('.touchOnly')) e.classList.toggle('hidden', m === 'pc');
  if (tutStep >= 0) showTut(tutStep);
}

// Boost is held: the button (any finger), the left stick after a double tap, or Space / Shift
const boostPtrs = new Set();
let lastLeftTap = -1000;
const boostHeld = () => boostPtrs.size > 0 || (sticks.L.id !== null && sticks.L.boost) || !!(keys[' '] || keys.shift);
canvas.addEventListener('pointerdown', e => {
  if (phase !== 'playing' || tv) return;
  e.preventDefault();
  taps.set(e.pointerId, { x: e.clientX, y: e.clientY, t: performance.now(), moved: 0 });
  setInputMode(e.pointerType === 'mouse' ? 'pc' : 'touch');
  if (e.pointerType === 'mouse') {
    mouse.active = true; mouse.x = e.clientX; mouse.y = e.clientY;
    if (e.button === 0) { mouse.down = true; tickNow(); }
    if (e.button === 2) handleTap(e.clientX, e.clientY); // right-click an asteroid to mine
    return;
  }
  const s = e.clientX < W / 2 ? sticks.L : sticks.R;
  if (s.id !== null) return;
  touchedOnce = true;
  // second way to boost: tap the left side, then touch again and hold
  s.boost = s === sticks.L && performance.now() - lastLeftTap < 300;
  if (s.boost) boostQueued = true;
  s.id = e.pointerId; s.ox = e.clientX; s.oy = e.clientY; s.x = 0; s.y = 0;
  try { canvas.setPointerCapture(e.pointerId); } catch (_) {}
}, { passive: false });
canvas.addEventListener('pointermove', e => {
  const tp = taps.get(e.pointerId);
  if (tp) tp.moved = Math.max(tp.moved, Math.hypot(e.clientX - tp.x, e.clientY - tp.y));
  if (e.pointerType === 'mouse') { if (fakeMouse()) return; mouse.active = true; mouse.x = e.clientX; mouse.y = e.clientY; return; }
  for (const s of [sticks.L, sticks.R]) {
    if (s.id !== e.pointerId) continue;
    const right = s === sticks.R, R = right ? AIM_R : STICK_R;
    let dx = (e.clientX - s.ox) / R, dy = (e.clientY - s.oy) / R;
    const len = Math.hypot(dx, dy);
    if (right && len > AIM_SLACK) { const k = (len - AIM_SLACK) * R / len; s.ox += dx * k; s.oy += dy * k; }
    if (len > 1) { dx /= len; dy /= len; }
    s.x = dx; s.y = dy;
    if (right && !s.fire && len >= 0.7) { s.fire = true; tickNow(); }
    else if (right && len < 0.6) s.fire = false;
  }
});
function endPointer(e) {
  const tp = taps.get(e.pointerId);
  taps.delete(e.pointerId);
  const letGo = (e.pointerType === 'mouse' && e.button === 0 && mouse.down) || (sticks.R.id === e.pointerId && sticks.R.fire);
  if (e.pointerType === 'mouse' && e.button === 0) mouse.down = false;
  if (tp && e.type === 'pointerup' && sticks.L.id === e.pointerId && tp.moved < 20 && performance.now() - tp.t < 220) lastLeftTap = performance.now();
  for (const s of [sticks.L, sticks.R]) if (s.id === e.pointerId) { s.id = null; s.x = 0; s.y = 0; s.boost = s.fire = false; }
  if (letGo && info && info.w === W_SNIPER) tickNow(); // a sniper fires when you let go
  if (tp && e.pointerType !== 'mouse' && e.type === 'pointerup' && tp.moved < 14 && performance.now() - tp.t < 300) handleTap(e.clientX, e.clientY);
}
canvas.addEventListener('pointerup', endPointer);
canvas.addEventListener('pointercancel', endPointer);
window.addEventListener('contextmenu', e => e.preventDefault());
window.addEventListener('keydown', e => {
  if (e.target && e.target.tagName === 'INPUT') return;
  if (tv) { if (tvKey(e)) e.preventDefault(); return; } // a TV has no ship: keys steer the show (cast-ui.js)
  const k = e.key.toLowerCase();
  keys[k] = true;
  if (['w', 'a', 's', 'd', 'arrowup', 'arrowdown', 'arrowleft', 'arrowright', ' '].includes(k)) setInputMode('pc');
  if (phase === 'playing') {
    if (k === ' ' || k === 'shift') { if (!e.repeat) boostQueued = true; e.preventDefault(); }
    if (k === 'e' && !e.repeat) lockNearest();
    if (k === 'q' && !e.repeat) sendMsg({ t: 'sw' });
    if (k === 'r' && !e.repeat) sendMsg({ t: 'dc' });
    if (k === 't' && !e.repeat) toggleEmotes();
    if (k === 'h' && !e.repeat && info && info.wh) sendMsg({ t: 'wh' });
    if (k >= '1' && k <= '6' && !$('emotes').classList.contains('hidden')) $('emotes').children[k - 1].click();
    if (k === 'tab') { boardOpen = !boardOpen; e.preventDefault(); }
    if (k === 'b' && info && info.dk) { if ($('shop').classList.contains('hidden')) $('shopBtn').click(); else shopDismissed = true; }
    if (k === 'f') { if (fsElement()) (document.exitFullscreen || document.webkitExitFullscreen || (() => {})).call(document); else goFullscreen(); }
    if (k === 'escape') { $('emotes').classList.add('hidden'); boardOpen = false; shopDismissed = true; if (tutStep >= 0) showTut(-1); }
    if (k.startsWith('arrow')) e.preventDefault();
  }
});
let lastWheel = 0;
canvas.addEventListener('wheel', e => {
  e.preventDefault();
  if (phase !== 'playing' || tv || performance.now() - lastWheel < 250) return;
  lastWheel = performance.now();
  sendMsg({ t: 'sw' });
}, { passive: false });
// phones fake mouse events right after a touch: those must not switch the screen into computer mode
let lastTouchAt = -5000;
for (const type of ['pointerdown', 'pointerup', 'pointercancel']) window.addEventListener(type, e => { if (e.pointerType !== 'mouse') lastTouchAt = performance.now(); }, true);
const fakeMouse = () => performance.now() - lastTouchAt < 1000;
window.addEventListener('mousemove', () => { if (phase === 'playing' && !mouse.active && !fakeMouse()) setInputMode('pc'); }, { passive: true });
window.addEventListener('keyup', e => { keys[e.key.toLowerCase()] = false; });
window.addEventListener('blur', () => { for (const k in keys) keys[k] = false; mouse.down = false; boostPtrs.clear(); });

function myShip() { return info && info.al && me ? renderMe : null; }
function handleTap(sx, sy) {
  if (!info || !info.al || !me) return;
  const wx = (sx - W / 2) / scale + cam.x, wy = (sy - H / 2) / scale + cam.y;
  let best = null, bd = Infinity;
  for (const a of world.ast.values()) {
    if (a.amount <= 0) continue;
    const d = Math.hypot(a.x - wx, a.y - wy) - astR(a);
    if (d < 34 / scale && d < bd) { bd = d; best = a; }
  }
  if (!best) return;
  const mine = myShipArr();
  if (mine && mine[9] === best.id) { sendMsg({ t: 'm', id: 0 }); return; }
  if (Math.hypot(best.x - me.x, best.y - me.y) > info.mr + astR(best) + 40) {
    floaters.push({ x: best.x, y: best.y - astR(best) - 10, text: STRINGS.hud.tooFar, life: 1, max: 1, color: '#8a97b8', size: 13 });
    return;
  }
  sendMsg({ t: 'm', id: best.id });
}
function lockNearest() {
  if (!info || !info.al || !me) return;
  let best = null, bd = Infinity;
  for (const a of world.ast.values()) {
    if (a.amount <= 0) continue;
    const d = Math.hypot(a.x - me.x, a.y - me.y) - astR(a);
    if (d < info.mr && d < bd) { bd = d; best = a; }
  }
  sendMsg({ t: 'm', id: best ? best.id : 0 });
}
function myShipArr() { const s = snaps[snaps.length - 1]; return s ? s.ships.get(myId) : null; }

const r2 = v => Math.round(v * 100) / 100;
let firedTicks = 0;
const usedStick = { L: false, R: false }, usedTicks = { L: 0, R: 0 };
try { for (const s of ['L', 'R']) usedStick[s] = !!localStorage.getItem('aa_stick' + s); } catch (_) {}
function markUsed(s) { usedStick[s] = true; try { localStorage.setItem('aa_stick' + s, '1'); } catch (_) {} }
let aimHold = 0;
function readInput() {
  let mx = 0, my = 0, ax = 0, ay = 0;
  if (sticks.L.id !== null) { mx = sticks.L.x; my = sticks.L.y; }
  else {
    if (keys.a || keys.arrowleft) mx -= 1;
    if (keys.d || keys.arrowright) mx += 1;
    if (keys.w || keys.arrowup) my -= 1;
    if (keys.s || keys.arrowdown) my += 1;
  }
  if (sticks.R.id !== null) { ax = sticks.R.x; ay = sticks.R.y; }
  else if (mouse.active) {
    const dx = mouse.x - W / 2, dy = mouse.y - H / 2, len = Math.hypot(dx, dy) || 1, k = mouse.down ? 1 : 0.5;
    ax = dx / len * k; ay = dy / len * k;
  }
  return { mx: r2(mx), my: r2(my), ax: r2(ax), ay: r2(ay), b: 0 };
}
function fixedTick() {
  if (phase !== 'playing' || !me || !connected || !info || !info.al) { boostQueued = false; return; }
  const inp = readInput();
  if (boostQueued || boostHeld()) inp.b = 1;
  boostQueued = false;
  if (learned.move < 30 && Math.hypot(inp.mx, inp.my) > 0.5) learned.move++;
  if (Math.hypot(inp.ax, inp.ay) >= 0.7) firedTicks++; // the first-match tutorial watches this
  if (learned.fire < 30 && Math.hypot(inp.ax, inp.ay) >= 0.7) learned.fire++;
  // a stick you have really used never shows its hint again
  if (sticks.L.id !== null && Math.hypot(inp.mx, inp.my) > 0.5 && !usedStick.L && ++usedTicks.L > 6) markUsed('L');
  if (sticks.R.id !== null && Math.hypot(inp.ax, inp.ay) >= 0.7 && !usedStick.R && ++usedTicks.R > 4) markUsed('R');
  if (learned.move >= 30 && learned.fire >= 30 && learned.move < 99) {
    learned = { move: 99, fire: 99 };
    try { localStorage.setItem('aa_learned', '1'); } catch (_) {}
  }
  aimHold = sticks.R.id !== null && Math.hypot(inp.ax, inp.ay) > 0.25 && Math.hypot(inp.ax, inp.ay) < 0.7 ? aimHold + DT : 0;
  seq++;
  sendMsg({ t: 'i', q: seq, mx: inp.mx, my: inp.my, ax: inp.ax, ay: inp.ay, b: inp.b });
  pending.push({ seq, inp });
  if (pending.length > 60) pending.shift();
  mePrev = { ...me };
  step(me, inp, DT, world.walls, rockList());
  gunTick(inp);
  if (me.bl) sticks.L.boost = false; // ran dry: the steering thumb lets go of boost, so the bar can refill
}

