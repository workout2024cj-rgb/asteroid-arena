// Loads a built server.js without opening a port, so matches can be ticked directly (a 15 min match takes seconds).
const fs = require('fs'), path = require('path'), { EventEmitter } = require('events');
const Module = require('module');

function rng(seed) { return () => { seed |= 0; seed = seed + 0x6D2B79F5 | 0; let t = Math.imul(seed ^ seed >>> 15, 1 | seed); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; }; }

// hooks: { damage(orig, l, v, amt, att, opts), killPlayer(orig, l, v, k) } wrap the server's own functions.
function loadServer(file, { matchSeconds = 900, seed, hooks = {}, names = [] } = {}) {
  file = path.resolve(file);
  const base = Module.createRequire(path.join(__dirname, '../../package.json'));
  const fakeHttp = { createServer: () => Object.assign(new EventEmitter(), { listen() {}, close() {} }) };
  class FakeWss extends EventEmitter { constructor() { super(); this.clients = new Set(); } }
  const req = n => n === 'http' ? fakeHttp : n === 'ws' ? { WebSocketServer: FakeWss } : base(n);
  const env = { ...process.env, MATCH_SECONDS: String(matchSeconds) };
  if (matchSeconds === null) delete env.MATCH_SECONDS; // the lobby's own match length applies
  const proc = new Proxy(process, { get: (t, k) => k === 'env' ? env : k === 'on' || k === 'once' ? () => proc : typeof t[k] === 'function' ? t[k].bind(t) : t[k] });
  const MathS = Object.create(Math); for (const k of Object.getOwnPropertyNames(Math)) MathS[k] = Math[k];
  if (seed !== undefined) MathS.random = rng(seed);
  const want = ['lobbies', 'makePlayer', 'addBot', 'addHuman', 'startMatch', 'tickMatch', 'handle', 'WEAPONS', 'WEAPON_IDS', 'UPGRADES', 'applyStats', 'respawn', 'step',
    'fireWeapons', 'updateProjectiles', 'damage', 'killPlayer', 'updateEvents', 'sendSnapshots', 'botThink', 'combatants', ...names];
  let code = fs.readFileSync(file, 'utf8') + '\n;';
  for (const h of Object.keys(hooks)) code += `{ const o = ${h}; ${h} = (...a) => __hooks.${h}(o, ...a); }\n`;
  code += `return { ${[...new Set(want)].map(n => `get ${n}() { return typeof ${n} === 'undefined' ? undefined : ${n}; }`).join(', ')} };`;
  const none = () => ({ unref() { return this; } });
  return new Function('require', '__dirname', '__hooks', 'process', 'Math', 'setInterval', 'setTimeout', 'setImmediate', code)(req, path.dirname(file), hooks, proc, MathS, none, none, none);
}
function newLobby(S, mode = 'ffa') {
  const l = { code: '000000', players: new Map(), hostId: null, state: 'lobby', mode, emptySince: null, bases: new Map() };
  S.lobbies.set(l.code, l);
  return l;
}
module.exports = { loadServer, newLobby, rng };
