// ---------- QR code for the TV's join link ----------
// qrMatrix(text) -> rows of 0/1 (1 = dark), no quiet zone: whoever draws it adds 4 light modules all round.
// Byte mode, error correction M, the smallest version (1 to 6, up to 106 bytes) that fits. null = text too long.
const QR_M = [[16, 10, 1], [28, 16, 1], [44, 26, 1], [32, 18, 2], [43, 24, 2], [27, 16, 4]]; // data bytes, check bytes, blocks
const QR_MASK = [(r, c) => (r + c) % 2, r => r % 2, (r, c) => c % 3, (r, c) => (r + c) % 3, (r, c) => ((r >> 1) + (c / 3 | 0)) % 2,
  (r, c) => r * c % 2 + r * c % 3, (r, c) => (r * c % 2 + r * c % 3) % 2, (r, c) => ((r + c) % 2 + r * c % 3) % 2]; // 0 = flip
function qrMul(a, b) { let r = 0; for (; b; b >>= 1) { if (b & 1) r ^= a; a = a << 1 ^ (a & 128 ? 285 : 0); } return r; }
function qrCheck(data, n) { // Reed-Solomon check bytes
  let gen = [1], root = 1;
  for (let i = 0; i < n; i++) {
    const next = [...gen, 0];
    gen.forEach((g, j) => { next[j + 1] ^= qrMul(g, root); });
    gen = next; root = qrMul(root, 2);
  }
  const rem = [...data, ...Array(n).fill(0)];
  for (let i = 0; i < data.length; i++) { const f = rem[i]; if (f) for (let j = 0; j <= n; j++) rem[i + j] ^= qrMul(gen[j], f); }
  return rem.slice(data.length);
}
function qrPenalty(m) {
  const n = m.length; let p = 0, dark = 0;
  for (const g of [m, m[0].map((_, c) => m.map(row => row[c]))]) for (const row of g) {
    for (let i = 0, run = 1; i < n; i++, run++) if (row[i] !== row[i + 1]) { if (run >= 5) p += run - 2; run = 0; }
    const s = row.join('');
    for (let i = 0; i <= n - 11; i++) { const t = s.substr(i, 11); if (t === '10111010000' || t === '00001011101') p += 40; }
  }
  for (let r = 0; r < n; r++) for (let c = 0; c < n; c++) {
    dark += m[r][c];
    if (r && c && m[r][c] === m[r - 1][c] && m[r][c] === m[r][c - 1] && m[r][c] === m[r - 1][c - 1]) p += 3;
  }
  return p + 10 * Math.floor(Math.abs(dark * 20 - n * n * 10) / (n * n));
}
function qrMatrix(text) {
  const bytes = [...new TextEncoder().encode(text)], v = QR_M.findIndex(q => q[0] * q[2] >= bytes.length + 2) + 1;
  if (!v) return null;
  const [dn, en, blocks] = QR_M[v - 1], total = dn * blocks, n = 17 + 4 * v;
  // mode 4 (bytes), length, text, then padding
  let bits = '0100' + [bytes.length, ...bytes].map(b => b.toString(2).padStart(8, '0')).join('') + '0000';
  const data = bits.match(/.{8}/g).map(b => parseInt(b, 2));
  for (let i = 0; data.length < total; i++) data.push(i % 2 ? 17 : 236);
  const parts = [...Array(blocks)].map((_, i) => data.slice(i * dn, (i + 1) * dn)), checks = parts.map(d => qrCheck(d, en)), all = [];
  for (let i = 0; i < dn; i++) for (const d of parts) all.push(d[i]);
  for (let i = 0; i < en; i++) for (const d of checks) all.push(d[i]);
  bits = all.map(b => b.toString(2).padStart(8, '0')).join('');
  // fixed patterns
  const base = [...Array(n)].map(() => Array(n).fill(-1)), at = (r, c, x) => { if (r >= 0 && c >= 0 && r < n && c < n) base[r][c] = x; };
  for (const [y, x] of [[3, 3], [3, n - 4], [n - 4, 3]]) for (let r = -4; r <= 4; r++) for (let c = -4; c <= 4; c++) { const d = Math.max(Math.abs(r), Math.abs(c)); at(y + r, x + c, d === 2 || d === 4 ? 0 : 1); }
  for (let i = 8; i < n - 8; i++) base[6][i] = base[i][6] = 1 - i % 2;
  if (v > 1) for (let r = -2; r <= 2; r++) for (let c = -2; c <= 2; c++) base[n - 7 + r][n - 7 + c] = Math.max(Math.abs(r), Math.abs(c)) === 1 ? 0 : 1;
  const format = (m, k) => { // level M is 00, then the mask number and its check bits
    let rem = k << 10;
    for (let i = 14; i >= 10; i--) if (rem >> i & 1) rem ^= 0x537 << (i - 10);
    const f = (k << 10 | rem) ^ 0x5412;
    for (let i = 0; i < 15; i++) {
      const b = f >> i & 1;
      m[i < 6 ? i : i < 8 ? i + 1 : n - 15 + i][8] = b;
      m[8][i < 8 ? n - 1 - i : i < 9 ? 7 : 14 - i] = b;
    }
    m[n - 8][8] = 1;
  };
  format(base, 0); // reserves the spots
  let best = null, low = Infinity;
  for (let k = 0; k < 8; k++) {
    const m = base.map(row => row.slice()); let i = 0;
    for (let c = n - 1, up = true; c > 0; c -= 2, up = !up) {
      if (c === 6) c--;
      for (let s = 0; s < n; s++) for (const x of [c, c - 1]) { const r = up ? n - 1 - s : s; if (base[r][x] < 0) m[r][x] = (bits[i++] === '1' ? 1 : 0) ^ (QR_MASK[k](r, x) ? 0 : 1); }
    }
    format(m, k);
    const p = qrPenalty(m);
    if (p < low) { low = p; best = m; }
  }
  return best;
}
