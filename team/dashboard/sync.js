// Writes the current dashboard data to one file, which the Leader copies to the private web page.
const fs = require('fs'), path = require('path');
const out = path.join(__dirname, 'sync.json');
fs.writeFileSync(out, JSON.stringify({ ...require('./state').collect(), synced: Date.now() }));
console.log(out, fs.statSync(out).size, 'bytes');
