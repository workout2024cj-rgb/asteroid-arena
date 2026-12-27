// Makes the listening page: node team/sounds/build.js <commit with the old sounds> <music clip mp3>
const fs = require('fs'), path = require('path'), { execFileSync } = require('child_process');
const root = path.join(__dirname, '../..'), old = process.argv[2], clip = fs.readFileSync(process.argv[3]).toString('base64');
const esc = s => JSON.stringify(s).replace(/<\//g, '<\\/');
const src = f => fs.readFileSync(path.join(root, 'src/client', f), 'utf8').replace(/\nfunction updateMuteBtn[\s\S]*/, '\n');
const oldAudio = execFileSync('git', ['show', old + ':src/client/audio.js'], { cwd: root, encoding: 'utf8' }).replace(/\nfunction updateMuteBtn[\s\S]*/, '\n');
const cards = [ // id, title, when you hear it, today, scene, has a "before"
  ['SNIPER'],
  ['charge', 'Charging up', 'You hold the stick. The tone climbs with your charge, then a hard ping tells you it is full. Here you don\'t shoot.', 'charge', [1, 0.9, false], 1],
  ['tap', 'Fizzle', 'You let go too early. No shot. (Before: silence.)', 'tap', [], 0],
  ['small', 'Small shot', 'You let go at less than half charge.', 'charge', [0.4], 1],
  ['full', 'Full charge shot', 'You charge all the way and fire. This one kills.', 'charge', [1, 0.5], 1],
  ['aimed', 'Someone aims at you', 'An alarm that gets faster as they charge. Then they fire.', 'aimed', ['shot'], 1],
  ['BOOST'],
  ['quick', 'Quick boost', 'A short press.', 'boost', [false], 1],
  ['boost', 'Boost until empty', 'Start, held (it sinks as the bar empties), three coughs when it runs dry, then two soft notes when it works again.', 'boost', [true], 1],
  ['BUBBLE SHIELD'],
  ['up', 'You get a bubble', 'From the map or the shop.', 'up', [], 1],
  ['pop', 'Bubble pops', 'It blocked a normal hit.', 'pop', [], 1],
  ['save', 'Bubble stops a full sniper shot', 'The big save. It should feel like you just survived something.', 'save', [], 1],
  ['PARTY MODE, ON THE TV'],
  ['lead', 'New leader', 'Somebody takes first place.', 'one', ['tvLead'], 0],
  ['sting', 'Replay', 'Plays when an instant replay starts, and again when it ends.', 'one', ['tvSting'], 0],
  ['horn', 'Last five seconds', 'The clock ticks, then the final horn.', 'countdown', [], 0],
];
const html = `<!DOCTYPE html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>Asteroid Arena: new sounds</title><style>
*{box-sizing:border-box}body{margin:0;background:#0c0a26;color:#e8e6ff;font:17px/1.45 system-ui,sans-serif}main{max-width:680px;margin:0 auto;padding:20px 16px 60px}
h1{font-size:26px;margin:0 0 6px}h2{font-size:15px;letter-spacing:.12em;color:#7df9ff;margin:30px 0 8px}p{margin:4px 0 12px;color:#b9b5e0}
.c{border:2px solid #2c2766;background:#15123a;padding:14px;margin:0 0 12px}.c b{font-size:19px}.r{display:flex;gap:10px}
button{flex:2;min-height:60px;border:0;background:#7df9ff;color:#0c0a26;font:700 18px system-ui,sans-serif;cursor:pointer}button.o{flex:1;background:#2c2766;color:#e8e6ff}
button.on{outline:4px solid #ff4fd8}button:focus-visible{outline:4px solid #fff}.f{border-color:#ff4fd8}#now{min-height:1.5em;color:#fff}
</style></head><body><main><h1>New sounds: sniper, boost, bubble</h1>
<p>Listen on your phone speaker with the volume you normally play at. <b>NEW</b> is the new sound, <b>BEFORE</b> is what the game has now. Then tell the Leader which ones you don't like.</p>
<div class="c f"><b>In a fake 8-ship fight</b><p>15 seconds of shooting with the match music, at the volumes the game uses. All the sounds below happen in it.</p><div class="r"><button data-f="new">PLAY THE FIGHT</button><button class="o" data-f="old">BEFORE</button></div><p id="now"></p></div>
${cards.map(c => c.length === 1 ? `<h2>${c[0]}</h2>` : `<div class="c"><b>${c[1]}</b><p>${c[2]}</p><div class="r"><button data-s="${c[0]}" data-w="new">NEW</button>${c[5] ? `<button class="o" data-s="${c[0]}" data-w="old">BEFORE</button>` : ''}</div></div>`).join('\n')}
</main><script>
const ASSETS = ${esc(src('assets.js'))};
const NEW_AUDIO = ${esc(src('audio.js'))};
const OLD_AUDIO = ${esc(oldAudio)};
const CLIP = 'data:audio/mpeg;base64,${clip}';
${fs.readFileSync(path.join(__dirname, 'sim.js'), 'utf8')}
const CARDS = ${JSON.stringify(Object.fromEntries(cards.filter(c => c[1]).map(c => [c[0], [c[3], ...c[4]]])))};
const NAMES = { up: 'You get a bubble', boost: 'Boost', charge: 'You charge and shoot', aimed: 'Someone aims at you', pop: 'Your bubble pops' };
const AC = window.AudioContext || window.webkitAudioContext;
const S = { new: makeSnd(ASSETS, NEW_AUDIO, AC, CLIP), old: makeSnd(ASSETS, OLD_AUDIO, AC, CLIP) };
const W = { new: NEW_WAY, old: OLD_WAY };
let run = null;
function stop() { if (run) { S[run.w].info.al = 1; S[run.w].music(false); S[run.w].me.boostT = 0; run.b.classList.remove('on'); } run = null; document.getElementById('now').textContent = ''; }
document.addEventListener('click', e => {
  const b = e.target.closest('button'); if (!b) return;
  const same = run && run.b === b; stop(); if (same) return;
  const w = b.dataset.f || b.dataset.w; b.classList.add('on');
  setTimeout(() => { // the very first tap has to wake the sound up
    stop(); b.classList.add('on');
    if (b.dataset.f) S[w].music(true);
    run = { b, w, t0: performance.now(), f: b.dataset.f ? fight(S[w], W[w]) : SCENES[CARDS[b.dataset.s][0]](S[w], W[w], ...CARDS[b.dataset.s].slice(1)), fight: !!b.dataset.f };
  }, S[w].awake ? 0 : 500);
  S[w].awake = true;
});
(function frame() {
  S.new.SND.update(); S.old.SND.update();
  if (run) {
    const t = (performance.now() - run.t0) / 1000, over = run.f(t);
    if (run.fight) { const p = FIGHT_PLAN.filter(p => p[0] <= t).pop(); document.getElementById('now').textContent = p ? 'Now: ' + (p[2] === 'save' ? 'Someone snipes your bubble' : NAMES[p[1]]) : ''; }
    if (over) stop();
  }
  requestAnimationFrame(frame);
})();
</script></body></html>`;
fs.writeFileSync(path.join(__dirname, 'index.html'), html);
console.log('listening page:', (html.length / 1024).toFixed(0), 'KB');
