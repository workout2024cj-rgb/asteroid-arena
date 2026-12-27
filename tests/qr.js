// Reads QR codes back the way a phone does, written from the QR standard and separate from src/client/qr.js on purpose.
// node tests/qr.js      checks 20 random lobby codes on 3 addresses.      require('./qr').read(rows of 0/1) -> text
const fs = require('fs'), path = require('path');
const BLOCKS = [[16, 10, 1], [28, 16, 1], [44, 26, 1], [32, 18, 2], [43, 24, 2], [27, 16, 4]]; // level M: data, check, blocks
const FLIP = [(y, x) => (y + x) % 2 === 0, y => y % 2 === 0, (y, x) => x % 3 === 0, (y, x) => (y + x) % 3 === 0, (y, x) => (Math.floor(y / 2) + Math.floor(x / 3)) % 2 === 0,
  (y, x) => y * x % 2 + y * x % 3 === 0, (y, x) => (y * x % 2 + y * x % 3) % 2 === 0, (y, x) => ((y + x) % 2 + y * x % 3) % 2 === 0];
const EXP = [], LOG = []; for (let i = 0, x = 1; i < 255; i++) { EXP[i] = x; LOG[x] = i; x <<= 1; if (x > 255) x ^= 285; }

function read(m) {
  const n = m.length, v = (n - 17) / 4;
  if (!Number.isInteger(v) || v < 1 || v > 6 || m.some(r => r.length !== n)) throw new Error('not a QR size: ' + n);
  for (const [y0, x0] of [[0, 0], [0, n - 7], [n - 7, 0]]) for (let y = 0; y < 7; y++) for (let x = 0; x < 7; x++) {
    const ring = Math.max(Math.abs(y - 3), Math.abs(x - 3)); if (m[y0 + y][x0 + x] !== (ring === 2 ? 0 : 1)) throw new Error('corner square is broken');
  }
  for (let i = 8; i < n - 8; i++) if (m[6][i] !== (i + 1) % 2 || m[i][6] !== (i + 1) % 2) throw new Error('dotted line is broken');
  if (m[n - 8][8] !== 1) throw new Error('fixed dark dot is missing');
  // both copies of the format bits, highest bit first
  const a = [[8, 0], [8, 1], [8, 2], [8, 3], [8, 4], [8, 5], [8, 7], [8, 8], [7, 8], [5, 8], [4, 8], [3, 8], [2, 8], [1, 8], [0, 8]].map(([y, x]) => m[y][x]).join('');
  const b = [...[...Array(7)].map((_, i) => m[n - 1 - i][8]), ...[...Array(8)].map((_, i) => m[8][n - 8 + i])].join('');
  if (a !== b) throw new Error('the two format strips differ');
  const f = parseInt(a, 2) ^ 0x5412; let rem = f; for (let i = 14; i >= 10; i--) if (rem >> i & 1) rem ^= 0x537 << (i - 10);
  if (rem) throw new Error('format check bits are wrong');
  if (f >> 13) throw new Error('not error level M'); const flip = FLIP[f >> 10 & 7];
  const fixed = (y, x) => (y < 9 && x < 9) || (y < 9 && x >= n - 8) || (y >= n - 8 && x < 9) || y === 6 || x === 6 || (v > 1 && Math.abs(y - (n - 7)) < 3 && Math.abs(x - (n - 7)) < 3);
  let bits = '';
  for (let right = n - 1, up = 1; right > 0; right -= 2, up ^= 1) { if (right === 6) right = 5; for (let i = 0; i < n; i++) for (const x of [right, right - 1]) { const y = up ? n - 1 - i : i; if (!fixed(y, x)) bits += m[y][x] ^ (flip(y, x) ? 1 : 0); } }
  const [d, e, k] = BLOCKS[v - 1], raw = [...Array((d + e) * k)].map((_, i) => parseInt(bits.substr(i * 8, 8), 2));
  const data = [];
  for (let j = 0; j < k; j++) {
    const word = [...Array(d + e)].map((_, i) => raw[i * k + j]);
    for (let s = 0; s < e; s++) { let sum = 0; for (const c of word) sum = (sum ? EXP[(LOG[sum] + s) % 255] : 0) ^ c; if (sum) throw new Error('error correction bytes are wrong'); }
    data.push(...word.slice(0, d));
  }
  const s = data.map(c => c.toString(2).padStart(8, '0')).join(''); if (s.slice(0, 4) !== '0100') throw new Error('not text');
  const len = parseInt(s.substr(4, 8), 2); return Buffer.from([...Array(len)].map((_, i) => parseInt(s.substr(12 + i * 8, 8), 2))).toString('utf8');
}
module.exports = { read };

if (require.main === module) {
  const make = new Function(fs.readFileSync(path.join(__dirname, '../src/client/qr.js'), 'utf8') + ';return qrMatrix;')(); let bad = 0, n = 0;
  const check = t => { n++; try { const got = read(make(t)); if (got !== t) throw new Error('read back as ' + got); } catch (e) { bad++; console.log('FAIL', t, e.message); } };
  for (let i = 0; i < 20; i++) for (const host of ['https://asteroid-arena.onrender.com', 'http://192.168.178.123:3000', 'http://localhost:3102']) check(`${host}/?code=${100000 + Math.random() * 900000 | 0}`);
  for (let len = 1; len <= 106; len++) check('x'.repeat(len)); // every size up to version 6
  console.log(bad ? `${bad} of ${n} FAILED` : `all ${n} codes read back correctly`); process.exit(bad ? 1 : 0);
}
