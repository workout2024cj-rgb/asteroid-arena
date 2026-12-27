// Preloaded into the real server by load.js (node -r). Times the game loop and reports memory over IPC. Never shipped.
const real = global.setInterval, ticks = [];
global.setInterval = (fn, ms, ...a) => real(ms <= 60 ? () => { const t = process.hrtime.bigint(); fn(); ticks.push(Number(process.hrtime.bigint() - t) / 1e6); } : fn, ms, ...a);
process.on('message', m => {
  if (m === 'reset') { ticks.length = 0; global.__cpu = process.cpuUsage(); global.__at = Date.now(); }
  if (m === 'mem') { if (global.gc) global.gc(); process.send({ mem: process.memoryUsage() }); }
  if (m === 'stats') { const c = process.cpuUsage(global.__cpu); process.send({ ticks: ticks.slice(), cpuPct: (c.user + c.system) / 10 / (Date.now() - global.__at), mem: process.memoryUsage() }); }
});
