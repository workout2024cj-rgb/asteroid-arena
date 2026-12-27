// The team dashboard on this computer only: http://localhost:4000. Not part of the game, never deployed.
const http = require('http'), fs = require('fs'), path = require('path'), { collect } = require('./state');
const listeners = new Set(); let last = '';
http.createServer((req, res) => {
  if (req.url === '/events') {
    res.writeHead(200, { 'Content-Type': 'text/event-stream', 'Cache-Control': 'no-cache' });
    res.write(`data: ${JSON.stringify(collect())}\n\n`);
    listeners.add(res); res.on('close', () => listeners.delete(res));
  } else if (req.url === '/') {
    res.writeHead(200, { 'Content-Type': 'text/html; charset=utf-8', 'Cache-Control': 'no-cache' });
    res.end(fs.readFileSync(path.join(__dirname, 'index.html')));
  } else { res.writeHead(404); res.end(); }
}).listen(4000, '127.0.0.1', () => console.log('dashboard on http://localhost:4000'));
setInterval(() => {
  const now = JSON.stringify(collect());
  if (now === last) return;
  last = now; for (const r of listeners) r.write(`data: ${now}\n\n`);
}, 1000);
