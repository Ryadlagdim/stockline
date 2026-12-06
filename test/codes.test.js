const test = require('node:test'); const assert = require('node:assert');
const qrcode = require('../vendor/qrcode.js'); const jsQR = require('../vendor/jsqr.js');
test('generated QR codes decode back to the SKU (round trip with the scanner library)', () => {
  for (const text of ['TS-1001', 'ABC.def_9-Z', 'X'.repeat(32)]) {
    const q = qrcode(0, 'M'); q.addData(text); q.make(); const n = q.getModuleCount(), s = 6, m = 4, W = (n + 2 * m) * s;
    const d = new Uint8ClampedArray(W * W * 4).fill(255);
    for (let r = 0; r < n; r++) for (let c = 0; c < n; c++) if (q.isDark(r, c)) for (let y = 0; y < s; y++) for (let x = 0; x < s; x++) { const i = (((r + m) * s + y) * W + (c + m) * s + x) * 4; d[i] = d[i + 1] = d[i + 2] = 0; }
    const res = jsQR(d, W, W); assert.ok(res, 'decoded ' + text); assert.equal(res.data, text);
  }
});
