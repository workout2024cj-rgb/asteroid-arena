// Prints how long the team has been working, as h:mm and total minutes.
const fs = require('fs'), path = require('path');
const start = +fs.readFileSync(path.join(__dirname, '../.team/start'), 'utf8').trim();
const m = Math.floor((Date.now() / 1000 - start) / 60);
console.log(`${Math.floor(m / 60)}:${String(m % 60).padStart(2, '0')} (${m} minutes)`);
