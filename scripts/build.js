// Builds the single-file game: src/ -> dist/index.html + dist/server.js. Plain Node, no packages.
//   node scripts/build.js               builds into dist/
//   node scripts/build.js --out DIR     builds somewhere else (use this while your work is unfinished)
//   node scripts/build.js --src DIR     reads the sources from another checkout
const fs = require('fs'), path = require('path'), vm = require('vm');
const arg = (n, d) => { const i = process.argv.indexOf(n); return i > 0 ? path.resolve(process.argv[i + 1]) : d; };
const ROOT = path.join(__dirname, '..');
const SRC = arg('--src', ROOT), OUT = arg('--out', path.join(SRC, 'dist'));
const read = f => fs.readFileSync(path.join(SRC, 'src', f), 'utf8').replace(/\n+$/, '\n');

// Order matters: a file may use constants from the files above it (functions can be used from anywhere).
const CLIENT = ['client/state.js', 'client/assets.js', 'client/audio.js', 'client/net.js', 'client/fx.js', 'client/input.js',
  'client/ui.js', 'client/render-world.js', 'client/render-hud.js', 'client/main.js'];
const SERVER = ['server/config.js', 'server/util.js', 'server/assets.js', 'server/net.js', 'server/lobby.js', 'server/world.js',
  'server/combat.js', 'server/weapons.js', 'server/director.js', 'server/bots.js', 'server/shop.js', 'server/main.js'];
const optional = (list, f, at) => { if (fs.existsSync(path.join(SRC, 'src', f))) list.splice(at, 0, f); };
optional(CLIENT, 'client/art.js', 1); // hangar and shop scenes
optional(CLIENT, 'client/strings.js', 0);
optional(CLIENT, 'client/feel.js', CLIENT.indexOf('client/input.js')); // your own gun answers at once
// TV mode (Party Mode)
optional(CLIENT, 'client/qr.js', CLIENT.indexOf('client/render-world.js'));
optional(CLIENT, 'client/cast-ui.js', CLIENT.indexOf('client/render-world.js'));
optional(CLIENT, 'client/cast.js', CLIENT.indexOf('client/main.js'));
optional(SERVER, 'server/stats.js', SERVER.indexOf('server/main.js'));

const step = read('shared/step.js'); // the one copy of the ship physics, injected into both sides
const clientJs = "(() => {\n'use strict';\n\nlet MAP_R = 2000;\n" + step + CLIENT.map(read).join('') + '})();\n';
const gameName = JSON.stringify(((/^\s*gameName:\s*(['"`])(.+?)\1/m.exec(read('client/strings.js')) || [])[2]) || 'Asteroid Arena');
const serverJs = ("'use strict';\n" + read(SERVER[0]) + step + SERVER.slice(1).map(read).join('')).replace(/name: 'Asteroid Arena', short_name: 'Asteroids'/, () => `name: ${gameName}, short_name: ${gameName}`);
for (const [name, code] of [['client', clientJs], ['server', serverJs]]) {
  try { new vm.Script(name === 'server' ? `(function(require,__dirname,module){${code}\n})` : code, { filename: name + '.js' }); }
  catch (e) { console.error(`BUILD FAILED: syntax error in the ${name} bundle\n` + e.stack.split('\n').slice(0, 5).join('\n')); process.exit(1); }
}
const css = read('client/styles.css').replace('/*@FONTS*/\n', () => read('client/fonts.css'));
// One place for the game's name: gameName in src/client/strings.js also names the page, the home-screen app and the manifest.
const name = (/^\s*gameName:\s*(['"`])(.+?)\1/m.exec(read('client/strings.js')) || [])[2];
if (!name) { console.error('BUILD FAILED: gameName not found in src/client/strings.js'); process.exit(1); }
const nameHtml = name.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/"/g, '&quot;');
const shell = read('client/index.html').replace(/<title>.*?<\/title>/, () => `<title>${nameHtml}</title>`)
  .replace(/(name="apple-mobile-web-app-title" content=")[^"]*/, (m, a) => a + nameHtml);
const html = shell.replace('/*@CSS*/\n', () => css).replace('/*@JS*/\n', () => clientJs);
if (html.includes('/*@') ) { console.error('BUILD FAILED: a /*@...*/ marker was not filled in'); process.exit(1); }

fs.mkdirSync(OUT, { recursive: true });
fs.writeFileSync(path.join(OUT, 'index.html'), html);
fs.writeFileSync(path.join(OUT, 'server.js'), serverJs);
fs.copyFileSync(path.join(SRC, 'package.json'), path.join(OUT, 'package.json'));
for (const f of fs.readdirSync(SRC)) if (/^music-.*\.mp3$/.test(f)) {
  const to = path.join(OUT, f);
  if (!fs.existsSync(to) || fs.statSync(to).size !== fs.statSync(path.join(SRC, f)).size) fs.copyFileSync(path.join(SRC, f), to);
}
console.log(`built ${path.relative(process.cwd(), OUT) || '.'}: index.html ${(html.length / 1024).toFixed(0)} KB, server.js ${(serverJs.length / 1024).toFixed(0)} KB`);
