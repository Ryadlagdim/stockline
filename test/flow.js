const puppeteer = require('puppeteer-core'); const http = require('http'); const fs = require('fs'); const path = require('path');
const root = path.join(__dirname, '..'); const types = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.svg': 'image/svg+xml' };
const srv = http.createServer((q, r) => { let f = path.join(root, q.url.split('?')[0]); if (f.endsWith('/')) f += 'index.html'; fs.readFile(f, (e, d) => { if (e) { r.writeHead(404); r.end(); } else { r.writeHead(200, { 'content-type': types[path.extname(f)] || 'application/octet-stream' }); r.end(d); } }); });
const sleep = ms => new Promise(r => setTimeout(r, ms));
(async () => {
  await new Promise(r => srv.listen(0, r)); const base = process.argv[2] || 'http://localhost:' + srv.address().port + '/';
  const shots = process.argv[3] || '/tmp';
  const b = await puppeteer.launch({ executablePath: '/usr/bin/google-chrome', args: ['--no-sandbox'], headless: 'new' });
  const errs = [], fails = []; const ok = (c, m) => { if (!c) fails.push(m); };
  const p = await b.newPage(); await p.setViewport({ width: 1280, height: 800 });
  p.on('console', m => { if (['error', 'warning'].includes(m.type())) errs.push(m.text()); }); p.on('pageerror', e => errs.push(e.message));
  await p.goto(base + '#/products'); await p.evaluate(() => localStorage.clear()); await p.reload();
  const txt = () => p.evaluate(() => document.body.innerText);
  const click = async (sel, text) => { await p.evaluate((s, t) => { const el = [...document.querySelectorAll(s)].find(e => !t || e.textContent.trim() === t); if (!el) throw new Error('no ' + s + ' ' + t); el.click(); }, sel, text); await sleep(120); };
  const type = async (name, v) => { await p.evaluate((n, v) => { const e = document.querySelector('dialog [name=' + n + ']'); e.value = v; }, name, v); };
  // create invalid then valid
  await click('button', 'Add product'); await type('name', 'Test Widget'); await type('sku', 'bad sku'); await click('dialog button[type=submit]');
  ok((await p.evaluate(() => document.querySelector('.form-err').textContent)).includes('SKU'), 'sku error shown');
  await type('sku', 'tw-1'); await type('qty', '5'); await type('min', '2'); await type('price', '9.99'); await click('dialog button[type=submit]');
  ok((await txt()).includes('TW-1'), 'product created');
  // XSS
  await click('button', 'Add product'); await type('name', '<img src=x onerror=window.__x=1>'); await type('sku', 'xss-1'); await type('qty', '1'); await type('min', '0'); await type('price', '1'); await click('dialog button[type=submit]');
  ok(!(await p.evaluate(() => window.__x)) && (await p.evaluate(() => !document.querySelector('img[src=x]'))), 'xss safe');
  // search
  await p.type('[data-keep=q]', 'widget'); await sleep(200); ok(!(await txt()).includes('Thermal label'), 'search filters');
  // codes dialog
  await click('button', 'Codes'); ok(await p.evaluate(() => !!document.querySelector('dialog svg.qr') && !!document.querySelector('dialog svg.bar')), 'codes render');
  await p.screenshot({ path: shots + '/desktop-codes.png' }); await click('dialog button', 'Close');
  // stock out too much
  await click('button', 'Stock'); await type('type', 'out'); await type('amount', '99'); await click('dialog button[type=submit]');
  ok((await p.evaluate(() => document.querySelector('.form-err').textContent)).includes('Only 5'), 'overdraw blocked'); await click('dialog button', 'Cancel');
  // assign
  await click('button', 'Assign'); await type('qty', '2'); await click('dialog button[type=submit]');
  await p.goto(base + '#/assignments'); ok((await txt()).includes('Test Widget'), 'assignment listed');
  await p.screenshot({ path: shots + '/desktop-assign.png' });
  await click('button', 'Return'); await sleep(100);
  // scan lookup
  await p.goto(base + '#/scan'); await p.type('[data-keep=code]', 'tw-1'); await p.keyboard.press('Enter'); await sleep(150);
  ok((await txt()).includes('5 in stock'), 'scan lookup by sku (case-insens, qty restored)');
  await p.evaluate(() => { const i = document.querySelector('[data-keep=code]'); i.value = '5901234123457'; }); await p.keyboard.press('Enter'); await sleep(150);
  ok((await txt()).includes('Thermal label roll'), 'scan lookup by EAN');
  await p.screenshot({ path: shots + '/desktop-scan.png' });
  // csv export/import round trip via store
  const csv = await p.evaluate(() => StockStore.toCSV(window.__stockline.state)); ok(csv.split('\n').length >= 10, 'csv export');
  // persistence
  await p.reload(); await p.goto(base + '#/products'); ok((await txt()).includes('TW-1'), 'persists after reload');
  // delete
  await click('button', 'Delete'); await sleep(100); ok((await txt()).includes('cannot be undone'), 'confirm shown'); await click('dialog button', 'Cancel');
  // print flow
  await p.goto(base + '#/labels'); await click('.pick input'); 
  await p.evaluate(() => { window.print = () => { window.__printed = document.querySelectorAll('#print-root .label').length; }; });
  await click('button', 'Print selected'); await sleep(200); ok((await p.evaluate(() => window.__printed)) === 1, 'print labels invoked with 1 label');
  await p.emulateMediaType('print'); await p.pdf({ path: '/tmp/labels.pdf', width: '210mm', height: '297mm' }).catch(e => fails.push('pdf ' + e.message));
  console.log(errs.length ? 'CONSOLE: ' + errs.join('|') : 'console clean'); console.log(fails.length ? 'FAILS: ' + fails.join('; ') : 'all flow checks pass');
  await b.close(); srv.close(); process.exit(errs.length || fails.length ? 1 : 0);
})();
