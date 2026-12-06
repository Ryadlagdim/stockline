const puppeteer = require('puppeteer-core'); const http = require('http'); const fs = require('fs'); const path = require('path');
const root = path.join(__dirname, '..'); const types = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.svg': 'image/svg+xml' };
const srv = http.createServer((q, r) => { let f = path.join(root, q.url.split('?')[0]); if (f.endsWith('/')) f += 'index.html'; fs.readFile(f, (e, d) => { if (e) { r.writeHead(404); r.end(); } else { r.writeHead(200, { 'content-type': types[path.extname(f)] || 'application/octet-stream' }); r.end(d); } }); });
(async () => {
  await new Promise(r => srv.listen(0, r)); const base = process.argv[2] || 'http://localhost:' + srv.address().port + '/';
  const b = await puppeteer.launch({ executablePath: '/usr/bin/google-chrome', args: ['--no-sandbox'], headless: 'new' });
  const errors = []; let bad = 0;
  const sizes = [[375, 812], [768, 1024], [1280, 800]];
  const routes = ['dashboard', 'products', 'scan', 'assignments', 'employees', 'labels', 'movements'];
  const shots = process.argv[3];
  for (const [w, hh] of sizes) {
    const p = await b.newPage(); await p.setViewport({ width: w, height: hh, deviceScaleFactor: 1 });
    p.on('console', m => { if (['error', 'warning'].includes(m.type())) errors.push(w + ' console ' + m.type() + ': ' + m.text()); });
    p.on('pageerror', e => errors.push(w + ' pageerror: ' + e.message)); p.on('requestfailed', r => errors.push(w + ' reqfail ' + r.url()));
    for (const r of routes) {
      await p.goto(base + '#/' + r, { waitUntil: 'load' }); await p.reload({ waitUntil: 'load' });
      const m = await p.evaluate(() => ({ sw: document.documentElement.scrollWidth, cw: document.documentElement.clientWidth, small: [...document.querySelectorAll('button,a.btn,select,input:not([type=checkbox]):not([hidden])')].filter(e => e.offsetParent && e.getBoundingClientRect().height < 32 && e.getBoundingClientRect().height > 0).length, svg: document.querySelectorAll('svg.qr,svg.bar').length }));
      if (m.sw > m.cw) { bad++; errors.push(`${w} ${r}: horizontal overflow ${m.sw}>${m.cw}`); }
      if (m.small) errors.push(`${w} ${r}: ${m.small} controls under 32px`);
      if (shots && (w === 375 || w === 1280)) await p.screenshot({ path: `${shots}/${w === 375 ? 'mobile' : 'desktop'}-${r}.png`, fullPage: false });
    }
    await p.close();
  }
  console.log(errors.length ? errors.join('\n') : 'ALL CLEAN'); await b.close(); srv.close(); process.exit(errors.length ? 1 : 0);
})();
