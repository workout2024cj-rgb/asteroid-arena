// Boost bar checks on the real step(). node tests/gameplay-boost.js [--file path/server.js]
const path = require('path'), { loadServer } = require('../scripts/lib/headless');
const i = process.argv.indexOf('--file'), S = loadServer(i > 0 ? process.argv[i + 1] : path.join(__dirname, '../dist/server.js'));
const DT = 0.05, ship = () => ({ x: 0, y: -1000, vx: 0, vy: 0, angle: 0, aim: 0, boostT: 0, dis: 0, acc: 700, spd: 340 });
let bad = 0; const ok = (c, m) => { console.log((c ? 'PASS ' : 'FAIL ') + m); if (!c) bad++; };
const run = (s, b, secs, mx = 1) => { let lit = 0; for (let t = 0; t < Math.round(secs / DT); t++) { S.step(s, { mx, my: 0, ax: 0, ay: 0, b }, DT, [], null); if (s.boostT > 0) lit += DT; } return lit; };
let s = ship(); run(s, 0, 2); const cruise = s.vx;
let lit = run(s, 1, 1); ok(s.vx > cruise * 1.4, `holding boost is fast (${Math.round(cruise)} -> ${Math.round(s.vx)})`);
lit += run(s, 1, 1); ok(s.bl === 1 && lit > 1.4 && lit < 1.8, `full bar lasts ${lit.toFixed(2)} s then locks`);
ok(run(s, 1, 0.5) === 0, 'locked bar does not boost');
let t = 0; while (s.bl && t < 10) { run(s, 0, DT); t += DT; } ok(!s.bl && s.en >= 0.25, `unlocks at 25% after ${(t + 0.5).toFixed(2)} s`);
while (s.en < 1 && t < 10) { run(s, 0, DT); t += DT; } ok(t + 0.5 < 5, `full again ${(t + 0.5).toFixed(2)} s after running dry`);
s = ship(); run(s, 0, 2); S.step(s, { mx: 1, my: 0, ax: 0, ay: 0, b: 1 }, DT, [], null); lit = DT + run(s, 0, 1);
ok(lit >= 0.15 && lit <= 0.3, `tap = ${lit.toFixed(2)} s dash using ${Math.round((1 - s.en) * 100)}% or less of the bar`);
s = ship(); s.dis = 1; ok(run(s, 1, 0.5) === 0, 'ion-disabled ships cannot boost');
s = ship(); s.oc = 3; run(s, 1, 2.5); ok(s.en === 1, 'overcharge: boost does not drain');
process.exit(bad ? 1 : 0);
