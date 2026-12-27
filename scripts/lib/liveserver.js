// Runs a built server.js for real (port, sockets, timers) inside the test process, plus run(js): executes code inside the
// server's own scope, so tests can hand out cash/weapons or start events. The shipped server.js has no such door.
const fs = require('fs'), path = require('path'), Module = require('module');
module.exports = function live(file, { port, matchSeconds = 60, simSpeed = 1 } = {}) {
  file = path.resolve(file);
  const base = Module.createRequire(path.join(__dirname, '../../package.json'));
  const env = { ...process.env, PORT: String(port), MATCH_SECONDS: String(matchSeconds), SIM_SPEED: String(simSpeed) }, errors = [];
  const proc = new Proxy(process, { get: (t, k) => k === 'env' ? env : k === 'on' || k === 'once' ? () => proc : typeof t[k] === 'function' ? t[k].bind(t) : t[k] });
  const con = { ...console, log() {}, error: (...a) => errors.push(a.map(x => x && x.stack || x).join(' ')) };
  const code = fs.readFileSync(file, 'utf8') + '\n;return { run: js => eval(js), close: () => { for (const c of wss.clients) c.terminate(); server.close(); } };';
  const S = new Function('require', '__dirname', 'process', 'console', code)(base, path.dirname(file), proc, con);
  return { ...S, errors, url: `http://localhost:${port}/` };
};
