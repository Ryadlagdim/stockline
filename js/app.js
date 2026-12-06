(function () {
  'use strict';
  var S = window.StockStore;
  var KEY = 'stockline.v1';
  var state, persistOK = true;

  /* ---------- helpers ---------- */
  function h(tag, attrs) {
    var el = document.createElement(tag);
    if (attrs) Object.keys(attrs).forEach(function (k) {
      var v = attrs[k];
      if (v == null || v === false) return;
      if (k === 'class') el.className = v;
      else if (k.slice(0, 2) === 'on' && typeof v === 'function') el.addEventListener(k.slice(2), v);
      else if (k === 'value') el.value = v;
      else if (k === 'checked' || k === 'disabled' || k === 'selected' || k === 'required') el[k] = !!v;
      else if (k.slice(0, 2) !== 'on') el.setAttribute(k, v === true ? '' : v);
    });
    for (var i = 2; i < arguments.length; i++) add(el, arguments[i]);
    return el;
  }
  function add(el, c) {
    if (c == null || c === false) return;
    if (Array.isArray(c)) c.forEach(function (x) { add(el, x); });
    else if (c.nodeType) el.appendChild(c);
    else el.appendChild(document.createTextNode(String(c)));
  }
  function $(s, r) { return (r || document).querySelector(s); }
  function clear(el) { while (el.firstChild) el.removeChild(el.firstChild); }
  function money(n) { return new Intl.NumberFormat(undefined, { style: 'currency', currency: 'USD' }).format(n); }
  function dt(iso) { var d = new Date(iso); return isNaN(d) ? '' : d.toLocaleString(undefined, { dateStyle: 'medium', timeStyle: 'short' }); }
  function day(iso) { var d = new Date(iso); return isNaN(d) ? '' : d.toLocaleDateString(undefined, { dateStyle: 'medium' }); }
  function prod(id) { return S.find(state.products, id); }
  function emp(id) { return S.find(state.employees, id); }

  function load() {
    try {
      var raw = localStorage.getItem(KEY);
      if (raw) { state = S.normalize(JSON.parse(raw)); return; }
    } catch (e) { banner('Saved data could not be read, starting with demo data.'); }
    state = S.seed(); save();
  }
  function save() {
    try { localStorage.setItem(KEY, JSON.stringify(state)); persistOK = true; }
    catch (e) { persistOK = false; banner('Your browser blocked saving. Changes will be lost on reload. Export a backup.'); }
  }
  function banner(msg) { var b = $('#banner'); b.textContent = msg; b.hidden = !msg; }
  function toast(msg, kind) {
    var t = h('div', { class: 'toast ' + (kind || '') }, msg);
    $('#toasts').appendChild(t);
    setTimeout(function () { t.remove(); }, 3600);
  }
  /* run a mutation, show validation errors, rerender */
  function run(fn, okMsg, errTarget) {
    try { var r = fn(); save(); if (okMsg) toast(okMsg, 'ok'); render(); return r === undefined ? true : r; }
    catch (e) {
      if (e && e.name === 'ValidationError') { if (errTarget) { errTarget.textContent = e.message; errTarget.hidden = false; } else toast(e.message, 'err'); return false; }
      console.error(e); toast('Something went wrong.', 'err'); return false;
    }
  }

  /* ---------- codes ---------- */
  function codeText(p) { return p.sku; }
  function barValue(p) { return p.barcode || p.sku; }
  function barFormat(p) { return S.ean13Valid(barValue(p)) ? 'EAN13' : 'CODE128'; }
  function qrSvg(text) {
    var q = qrcode(0, 'M'); q.addData(text); q.make();
    var n = q.getModuleCount(), d = '';
    for (var r = 0; r < n; r++) for (var c = 0; c < n; c++) if (q.isDark(r, c)) d += 'M' + c + ' ' + r + 'h1v1h-1z';
    var NS = 'http://www.w3.org/2000/svg';
    var svg = document.createElementNS(NS, 'svg');
    svg.setAttribute('viewBox', '-2 -2 ' + (n + 4) + ' ' + (n + 4));
    svg.setAttribute('role', 'img'); svg.setAttribute('aria-label', 'QR code for ' + text);
    svg.setAttribute('shape-rendering', 'crispEdges'); svg.setAttribute('class', 'qr');
    var bg = document.createElementNS(NS, 'rect'); bg.setAttribute('x', -2); bg.setAttribute('y', -2); bg.setAttribute('width', n + 4); bg.setAttribute('height', n + 4); bg.setAttribute('fill', '#fff');
    var p = document.createElementNS(NS, 'path'); p.setAttribute('d', d); p.setAttribute('fill', '#000');
    svg.appendChild(bg); svg.appendChild(p);
    svg._q = q; return svg;
  }
  function barSvg(p, opts) {
    var NS = 'http://www.w3.org/2000/svg', svg = document.createElementNS(NS, 'svg');
    svg.setAttribute('class', 'bar'); svg.setAttribute('role', 'img'); svg.setAttribute('aria-label', 'Barcode ' + barValue(p));
    try { JsBarcode(svg, barValue(p), Object.assign({ format: barFormat(p), displayValue: true, fontSize: 14, margin: 6, height: 54, width: 2, background: '#ffffff' }, opts || {})); }
    catch (e) { return h('p', { class: 'muted' }, 'Barcode could not be drawn for this value.'); }
    svg.removeAttribute('width'); svg.removeAttribute('height'); return svg;
  }
  function downloadBlob(blob, name) {
    var a = h('a', { href: URL.createObjectURL(blob), download: name }); document.body.appendChild(a); a.click();
    setTimeout(function () { URL.revokeObjectURL(a.href); a.remove(); }, 500);
  }
  function qrPng(p) {
    var q = qrcode(0, 'M'); q.addData(codeText(p)); q.make();
    var n = q.getModuleCount(), s = 10, m = 2, c = document.createElement('canvas'); c.width = c.height = (n + m * 2) * s;
    var x = c.getContext('2d'); x.fillStyle = '#fff'; x.fillRect(0, 0, c.width, c.height); x.fillStyle = '#000';
    for (var r = 0; r < n; r++) for (var k = 0; k < n; k++) if (q.isDark(r, k)) x.fillRect((k + m) * s, (r + m) * s, s, s);
    c.toBlob(function (b) { downloadBlob(b, p.sku + '-qr.png'); });
  }
  function barPng(p) {
    var c = document.createElement('canvas');
    try { JsBarcode(c, barValue(p), { format: barFormat(p), displayValue: true, fontSize: 18, margin: 12, height: 80, width: 3, background: '#ffffff' }); }
    catch (e) { toast('Barcode could not be drawn.', 'err'); return; }
    c.toBlob(function (b) { downloadBlob(b, p.sku + '-barcode.png'); });
  }

  /* ---------- dialog ---------- */
  var dlg;
  function openDialog(title, body, actions, wide) {
    clear(dlg); dlg.className = 'dlg' + (wide ? ' wide' : '');
    var err = h('p', { class: 'form-err', role: 'alert', hidden: true });
    dlg.appendChild(h('div', { class: 'dlg-head' }, h('h2', { id: 'dlg-title' }, title), h('button', { class: 'icon-btn', type: 'button', 'aria-label': 'Close', onclick: closeDialog }, '×')));
    dlg.appendChild(h('div', { class: 'dlg-body' }, body, err));
    if (actions) dlg.appendChild(h('div', { class: 'dlg-foot' }, actions));
    dlg.setAttribute('aria-labelledby', 'dlg-title');
    if (!dlg.open) dlg.showModal();
    var f = dlg.querySelector('input,select,textarea'); if (f) f.focus();
    return err;
  }
  function closeDialog() { if (dlg.open) dlg.close(); }
  function confirmBox(title, msg, okLabel, fn) {
    openDialog(title, h('p', null, msg), [
      h('button', { class: 'btn', type: 'button', onclick: closeDialog }, 'Cancel'),
      h('button', { class: 'btn danger', type: 'button', onclick: function () { closeDialog(); fn(); } }, okLabel)
    ]);
  }
  function field(label, input, hint) {
    return h('label', { class: 'field' }, h('span', null, label), input, hint ? h('small', null, hint) : null);
  }
  function form(fields, onSubmit, submitLabel, title, extraBody) {
    var errBox;
    var f = h('form', { novalidate: true, class: 'form', onsubmit: function (e) {
      e.preventDefault(); errBox.hidden = true;
      var data = {}; fields.forEach(function (x) { data[x.name] = f.elements[x.name].value; });
      onSubmit(data, errBox, f);
    } }, h('div', { class: 'grid2' }, fields.map(function (x) {
      var input;
      if (x.options) input = h('select', { name: x.name }, x.options.map(function (o) { return h('option', { value: o[0], selected: String(o[0]) === String(x.value) }, o[1]); }));
      else if (x.area) input = h('textarea', { name: x.name, rows: 2, maxlength: x.max || 140, value: x.value || '' });
      else input = h('input', { name: x.name, type: x.type || 'text', value: x.value == null ? '' : x.value, maxlength: x.max || 80, min: x.min, step: x.step, inputmode: x.inputmode, autocomplete: 'off', placeholder: x.ph, required: x.required });
      var w = field(x.label, input, x.hint); if (x.full) w.classList.add('full'); return w;
    })), extraBody, h('div', { class: 'dlg-foot inline' }, h('button', { class: 'btn', type: 'button', onclick: closeDialog }, 'Cancel'), h('button', { class: 'btn primary', type: 'submit' }, submitLabel)));
    errBox = openDialog(title, f, null);
    return f;
  }

  /* ---------- routing ---------- */
  var ROUTES = [
    ['dashboard', 'Dashboard', 'M3 13h8V3H3zm0 8h8v-6H3zm10 0h8V11h-8zm0-18v6h8V3z'],
    ['products', 'Products', 'M20 7l-8-4-8 4v10l8 4 8-4zM12 12L4.5 8M12 12l7.5-4M12 12v9'],
    ['scan', 'Scan', 'M4 7V4h3M20 7V4h-3M4 17v3h3M20 17v3h-3M4 12h16'],
    ['assignments', 'Assignments', 'M16 11a4 4 0 10-8 0 4 4 0 008 0zM4 21c0-4 4-6 8-6s8 2 8 6'],
    ['employees', 'Employees', 'M17 20v-2a4 4 0 00-4-4H7a4 4 0 00-4 4v2M10 10a4 4 0 100-8 4 4 0 000 8zM21 20v-2a4 4 0 00-3-3.9M16 2.1a4 4 0 010 7.8'],
    ['labels', 'Print labels', 'M6 9V3h12v6M6 18H4a1 1 0 01-1-1v-6a1 1 0 011-1h16a1 1 0 011 1v6a1 1 0 01-1 1h-2M6 14h12v7H6z'],
    ['movements', 'History', 'M12 8v4l3 2M3 12a9 9 0 109-9 9 9 0 00-7 3.4M3 4v4h4']
  ];
  function icon(d) {
    var NS = 'http://www.w3.org/2000/svg', s = document.createElementNS(NS, 'svg');
    s.setAttribute('viewBox', '0 0 24 24'); s.setAttribute('width', 20); s.setAttribute('height', 20); s.setAttribute('fill', 'none'); s.setAttribute('stroke', 'currentColor'); s.setAttribute('stroke-width', '1.8'); s.setAttribute('stroke-linecap', 'round'); s.setAttribute('stroke-linejoin', 'round'); s.setAttribute('aria-hidden', 'true');
    var p = document.createElementNS(NS, 'path'); p.setAttribute('d', d); s.appendChild(p); return s;
  }
  function current() { var r = (location.hash || '').replace(/^#\/?/, ''); return ROUTES.some(function (x) { return x[0] === r; }) ? r : 'dashboard'; }
  function buildNav() {
    ['nav', 'tabbar'].forEach(function (id) {
      var el = $('#' + id); clear(el);
      ROUTES.forEach(function (r) {
        el.appendChild(h('a', { href: '#/' + r[0], 'data-route': r[0] }, icon(r[2]), h('span', null, r[1])));
      });
    });
  }
  var ui = { q: '', cat: '', st: '', page: 1, mv: '', asg: 'active', lab: {}, labSize: 'md', labCopies: 1, stopScan: null };

  function render() {
    var r = current(), v = $('#view');
    document.querySelectorAll('[data-route]').forEach(function (a) { if (a.dataset.route === r) a.setAttribute('aria-current', 'page'); else a.removeAttribute('aria-current'); });
    if (r !== 'scan' && ui.stopScan) { ui.stopScan(); ui.stopScan = null; }
    var keepScroll = v.dataset.r === r ? window.scrollY : 0;
    var active = document.activeElement, focusName = active && active.dataset && active.dataset.keep;
    clear(v); v.dataset.r = r;
    ({ dashboard: viewDashboard, products: viewProducts, scan: viewScan, assignments: viewAssignments, employees: viewEmployees, labels: viewLabels, movements: viewMovements })[r](v);
    document.title = ROUTES.filter(function (x) { return x[0] === r; })[0][1] + ' · StockLine';
    if (keepScroll) window.scrollTo(0, keepScroll);
    if (focusName) { var f = v.querySelector('[data-keep="' + focusName + '"]'); if (f) { f.focus(); if (f.setSelectionRange && f.type === 'search') f.setSelectionRange(f.value.length, f.value.length); } }
  }
  function head(title, sub, actions) {
    return h('header', { class: 'page-head' }, h('div', null, h('h1', null, title), sub ? h('p', { class: 'muted' }, sub) : null), h('div', { class: 'head-actions' }, actions));
  }
  function badge(p) {
    var s = S.status(p);
    return h('span', { class: 'pill ' + s }, s === 'out' ? 'Out of stock' : s === 'low' ? 'Low stock' : 'In stock');
  }
  function empty(msg, action) { return h('div', { class: 'empty' }, h('p', null, msg), action); }

  /* ---------- dashboard ---------- */
  function viewDashboard(v) {
    var st = S.stats(state);
    var low = state.products.filter(function (p) { return S.status(p) !== 'ok'; }).sort(function (a, b) { return a.qty - b.qty; });
    function card(l, val, sub, cls) { return h('div', { class: 'stat ' + (cls || '') }, h('span', { class: 'stat-l' }, l), h('strong', null, val), h('small', null, sub)); }
    v.appendChild(head('Dashboard', 'Stock levels, alerts and what employees hold right now.', [
      h('a', { class: 'btn', href: '#/scan' }, 'Scan a code'), h('button', { class: 'btn primary', type: 'button', onclick: function () { productForm(); } }, 'Add product')
    ]));
    v.appendChild(h('section', { class: 'stats' },
      card('Products', st.products, st.units + ' units on shelf'),
      card('Stock value', money(st.value), 'at unit price'),
      card('Needs attention', st.low + st.out, st.out + ' out, ' + st.low + ' low', st.low + st.out ? 'warn' : ''),
      card('With employees', st.assigned, 'units across ' + state.assignments.filter(function (a) { return !a.returnedAt; }).length + ' assignments')
    ));
    var cols = h('div', { class: 'cols' });
    var lowBox = h('section', { class: 'panel' }, h('h2', null, 'Restock list'));
    if (!low.length) lowBox.appendChild(empty('Everything is above its minimum level.'));
    else lowBox.appendChild(h('ul', { class: 'list' }, low.slice(0, 7).map(function (p) {
      return h('li', null, h('div', null, h('strong', null, p.name), h('small', { class: 'mono' }, p.sku + (p.location ? ' · ' + p.location : ''))), h('div', { class: 'right' }, badge(p), h('small', null, p.qty + ' / min ' + p.min)),
        h('button', { class: 'btn sm', type: 'button', onclick: function () { stockForm(p, 'in'); } }, 'Add stock'));
    })));
    var mvBox = h('section', { class: 'panel' }, h('h2', null, 'Recent activity'));
    if (!state.movements.length) mvBox.appendChild(empty('No movements yet.'));
    else mvBox.appendChild(h('ul', { class: 'list' }, state.movements.slice(0, 7).map(function (m) {
      var p = prod(m.productId);
      return h('li', null, h('div', null, h('strong', null, p ? p.name : 'Deleted product'), h('small', null, m.note + ' · ' + dt(m.ts))), h('span', { class: 'delta ' + (m.delta >= 0 ? 'up' : 'down') }, (m.delta >= 0 ? '+' : '') + m.delta));
    })));
    cols.appendChild(lowBox); cols.appendChild(mvBox); v.appendChild(cols);
  }

  /* ---------- products ---------- */
  function productForm(p) {
    var cats = {}; state.products.forEach(function (x) { cats[x.category] = 1; });
    var dl = h('datalist', { id: 'cats' }, Object.keys(cats).map(function (c) { return h('option', { value: c }); }));
    var fields = [
      { name: 'name', label: 'Name', value: p && p.name, full: true, required: true },
      { name: 'sku', label: 'SKU (encoded in the QR code)', value: p ? p.sku : nextSku(), hint: '3 to 32 letters, digits, . _ -', required: true },
      { name: 'barcode', label: 'Barcode (optional)', value: p && p.barcode, hint: '13 digits makes a retail EAN-13, otherwise Code 128', inputmode: 'text' },
      { name: 'category', label: 'Category', value: p && p.category },
      { name: 'location', label: 'Shelf / location', value: p && p.location, ph: 'A1-03' },
      { name: 'qty', label: 'Quantity', value: p ? p.qty : 0, type: 'number', min: 0, step: 1, inputmode: 'numeric' },
      { name: 'min', label: 'Minimum level', value: p ? p.min : 5, type: 'number', min: 0, step: 1, inputmode: 'numeric' },
      { name: 'price', label: 'Unit price (USD)', value: p ? p.price : '', type: 'number', min: 0, step: '0.01', inputmode: 'decimal' }
    ];
    var f = form(fields, function (d, err) {
      var ok = run(function () { return p ? S.updateProduct(state, p.id, d) : S.createProduct(state, d); }, p ? 'Product updated' : 'Product added', err);
      if (ok) closeDialog();
    }, p ? 'Save changes' : 'Add product', p ? 'Edit product' : 'New product', dl);
    f.elements.category.setAttribute('list', 'cats');
  }
  function nextSku() {
    var max = 1000; state.products.forEach(function (p) { var m = /^TS-(\d+)$/.exec(p.sku); if (m) max = Math.max(max, Number(m[1])); });
    return 'TS-' + (max + 1);
  }
  function stockForm(p, type) {
    var f = form([
      { name: 'type', label: 'Movement', value: type, options: [['in', 'Stock in (received)'], ['out', 'Stock out (used or sold)']] },
      { name: 'amount', label: 'Amount', value: 1, type: 'number', min: 1, step: 1, inputmode: 'numeric' },
      { name: 'note', label: 'Note (optional)', area: true, full: true }
    ], function (d, err) { if (run(function () { return S.moveStock(state, p.id, d.type, d.amount, d.note); }, 'Stock updated', err)) closeDialog(); }, 'Save', p.name + ' · ' + p.qty + ' in stock');
  }
  function codesDialog(p) {
    var body = h('div', { class: 'codes' },
      h('div', { class: 'code-box' }, h('h3', null, 'QR code'), qrSvg(codeText(p)), h('small', { class: 'mono' }, codeText(p)), h('button', { class: 'btn sm', type: 'button', onclick: function () { qrPng(p); } }, 'Download PNG')),
      h('div', { class: 'code-box' }, h('h3', null, barFormat(p) === 'EAN13' ? 'Barcode (EAN-13)' : 'Barcode (Code 128)'), barSvg(p), h('button', { class: 'btn sm', type: 'button', onclick: function () { barPng(p); } }, 'Download PNG'))
    );
    openDialog(p.name, body, [h('button', { class: 'btn', type: 'button', onclick: closeDialog }, 'Close'), h('button', { class: 'btn primary', type: 'button', onclick: function () { printLabels([p], 'md', 1); } }, 'Print label')], true);
  }
  function filtered() {
    var q = ui.q.toLowerCase();
    return state.products.filter(function (p) {
      return (!q || (p.name + ' ' + p.sku + ' ' + p.barcode + ' ' + p.location).toLowerCase().indexOf(q) >= 0) && (!ui.cat || p.category === ui.cat) && (!ui.st || S.status(p) === ui.st);
    }).sort(function (a, b) { return a.name.localeCompare(b.name); });
  }
  function viewProducts(v) {
    var cats = []; state.products.forEach(function (p) { if (cats.indexOf(p.category) < 0) cats.push(p.category); }); cats.sort();
    v.appendChild(head('Products', state.products.length + ' items in the catalogue.', [
      h('button', { class: 'btn', type: 'button', onclick: importDialog }, 'Import CSV'),
      h('button', { class: 'btn', type: 'button', onclick: function () { downloadBlob(new Blob([S.toCSV(state)], { type: 'text/csv' }), 'stockline-products.csv'); } }, 'Export CSV'),
      h('button', { class: 'btn', type: 'button', onclick: function () { printReport(); } }, 'Print list'),
      h('button', { class: 'btn primary', type: 'button', onclick: function () { productForm(); } }, 'Add product')
    ]));
    v.appendChild(h('div', { class: 'toolbar' },
      h('input', { type: 'search', 'data-keep': 'q', placeholder: 'Search name, SKU, barcode, shelf', 'aria-label': 'Search products', value: ui.q, oninput: function (e) { ui.q = e.target.value; ui.page = 1; render(); } }),
      h('select', { 'aria-label': 'Category', onchange: function (e) { ui.cat = e.target.value; ui.page = 1; render(); } }, h('option', { value: '' }, 'All categories'), cats.map(function (c) { return h('option', { value: c, selected: c === ui.cat }, c); })),
      h('select', { 'aria-label': 'Status', onchange: function (e) { ui.st = e.target.value; ui.page = 1; render(); } }, [['', 'Any status'], ['ok', 'In stock'], ['low', 'Low stock'], ['out', 'Out of stock']].map(function (o) { return h('option', { value: o[0], selected: o[0] === ui.st }, o[1]); }))
    ));
    var list = filtered(), per = 10, pages = Math.max(1, Math.ceil(list.length / per));
    if (ui.page > pages) ui.page = pages;
    var rows = list.slice((ui.page - 1) * per, ui.page * per);
    if (!rows.length) { v.appendChild(empty(state.products.length ? 'No product matches these filters.' : 'No products yet.', h('button', { class: 'btn primary', type: 'button', onclick: function () { productForm(); } }, 'Add your first product'))); return; }
    var tbl = h('table', { class: 'tbl' }, h('thead', null, h('tr', null, ['Product', 'SKU', 'Location', 'Qty', 'Price', 'Status', ''].map(function (t) { return h('th', { scope: 'col' }, t); }))),
      h('tbody', null, rows.map(function (p) {
        return h('tr', null,
          h('td', { 'data-label': 'Product', class: 'main-cell' }, h('strong', null, p.name), h('small', null, p.category)),
          h('td', { 'data-label': 'SKU', class: 'mono' }, p.sku),
          h('td', { 'data-label': 'Location' }, p.location || '·'),
          h('td', { 'data-label': 'Qty', class: 'num' }, h('strong', null, p.qty), h('small', null, ' / min ' + p.min)),
          h('td', { 'data-label': 'Price', class: 'num' }, money(p.price)),
          h('td', { 'data-label': 'Status' }, badge(p)),
          h('td', { class: 'actions' },
            h('button', { class: 'btn sm', type: 'button', onclick: function () { codesDialog(p); } }, 'Codes'),
            h('button', { class: 'btn sm', type: 'button', onclick: function () { stockForm(p, 'in'); } }, 'Stock'),
            h('button', { class: 'btn sm', type: 'button', onclick: function () { assignForm(p.id); } }, 'Assign'),
            h('button', { class: 'btn sm', type: 'button', onclick: function () { productForm(p); } }, 'Edit'),
            h('button', { class: 'btn sm danger-o', type: 'button', onclick: function () { confirmBox('Delete product', 'Delete ' + p.name + ' and its history? This cannot be undone.', 'Delete', function () { run(function () { S.deleteProduct(state, p.id); }, 'Product deleted'); }); } }, 'Delete')));
      })));
    v.appendChild(h('div', { class: 'tbl-wrap' }, tbl));
    if (pages > 1) v.appendChild(h('div', { class: 'pager' },
      h('button', { class: 'btn sm', type: 'button', disabled: ui.page <= 1, onclick: function () { ui.page--; render(); } }, 'Previous'),
      h('span', null, 'Page ' + ui.page + ' of ' + pages),
      h('button', { class: 'btn sm', type: 'button', disabled: ui.page >= pages, onclick: function () { ui.page++; render(); } }, 'Next')));
  }
  function importDialog() {
    var file = h('input', { type: 'file', accept: '.csv,text/csv' });
    var err = openDialog('Import products from CSV', h('div', null,
      h('p', null, 'Columns: sku, name, qty (required). Optional: barcode, category, location, min, price. Each row is validated. Bad rows are skipped and listed.'), field('CSV file', file)),
      [h('button', { class: 'btn', type: 'button', onclick: closeDialog }, 'Cancel'), h('button', { class: 'btn primary', type: 'button', onclick: function () {
        var f = file.files[0]; if (!f) { err.textContent = 'Choose a file first.'; err.hidden = false; return; }
        if (f.size > 2e6) { err.textContent = 'File is larger than 2 MB.'; err.hidden = false; return; }
        var rd = new FileReader();
        rd.onerror = function () { err.textContent = 'Could not read the file.'; err.hidden = false; };
        rd.onload = function () {
          var res; var ok = run(function () { res = S.importCSV(state, String(rd.result)); }, null, err);
          if (ok) { closeDialog(); if (res.errors.length) openDialog('Import finished', h('div', null, h('p', null, res.added + ' added, ' + res.errors.length + ' skipped.'), h('ul', { class: 'errs' }, res.errors.slice(0, 20).map(function (e) { return h('li', null, e); }))), [h('button', { class: 'btn primary', type: 'button', onclick: closeDialog }, 'OK')]); else toast(res.added + ' products imported', 'ok'); }
        };
        rd.readAsText(f);
      } }, 'Import')]);
  }

  /* ---------- employees & assignments ---------- */
  function employeeForm(e) {
    form([
      { name: 'name', label: 'Full name', value: e && e.name, full: true, required: true },
      { name: 'role', label: 'Role', value: e && e.role },
      { name: 'department', label: 'Department', value: e && e.department },
      { name: 'badge', label: 'Badge ID', value: e && e.badge, ph: 'EMP-004' },
      { name: 'email', label: 'Email', value: e && e.email, type: 'email', inputmode: 'email' }
    ], function (d, err) { if (run(function () { return e ? S.updateEmployee(state, e.id, d) : S.createEmployee(state, d); }, e ? 'Employee updated' : 'Employee added', err)) closeDialog(); }, e ? 'Save changes' : 'Add employee', e ? 'Edit employee' : 'New employee');
  }
  function holdings(eid) { return state.assignments.filter(function (a) { return a.employeeId === eid && !a.returnedAt; }); }
  function viewEmployees(v) {
    v.appendChild(head('Employees', 'Who works with the stock and what they hold.', h('button', { class: 'btn primary', type: 'button', onclick: function () { employeeForm(); } }, 'Add employee')));
    if (!state.employees.length) { v.appendChild(empty('No employees yet.', h('button', { class: 'btn primary', type: 'button', onclick: function () { employeeForm(); } }, 'Add an employee'))); return; }
    v.appendChild(h('div', { class: 'cards' }, state.employees.map(function (e) {
      var hold = holdings(e.id);
      return h('article', { class: 'card' },
        h('div', { class: 'avatar', 'aria-hidden': 'true' }, e.name.split(/\s+/).slice(0, 2).map(function (w) { return w[0]; }).join('').toUpperCase()),
        h('h3', null, e.name), h('p', { class: 'muted' }, [e.role, e.department].filter(Boolean).join(' · ') || 'No role set'),
        h('p', { class: 'mono small' }, e.badge || 'No badge'), e.email ? h('p', { class: 'small' }, e.email) : null,
        h('p', null, h('strong', null, hold.reduce(function (s, a) { return s + a.qty; }, 0)), ' units held in ' + hold.length + ' assignment(s)'),
        h('div', { class: 'row-actions' },
          h('button', { class: 'btn sm primary', type: 'button', onclick: function () { assignForm(null, e.id); } }, 'Assign item'),
          h('button', { class: 'btn sm', type: 'button', onclick: function () { printSlip(e); } }, 'Print slip'),
          h('button', { class: 'btn sm', type: 'button', onclick: function () { employeeForm(e); } }, 'Edit'),
          h('button', { class: 'btn sm danger-o', type: 'button', onclick: function () { confirmBox('Delete employee', 'Delete ' + e.name + '?', 'Delete', function () { run(function () { S.deleteEmployee(state, e.id); }, 'Employee deleted'); }); } }, 'Delete')));
    })));
  }
  function assignForm(pid, eid) {
    if (!state.employees.length) { toast('Add an employee first.', 'err'); location.hash = '#/employees'; return; }
    var avail = state.products.filter(function (p) { return p.qty > 0 || p.id === pid; });
    if (!avail.length) { toast('Nothing in stock to assign.', 'err'); return; }
    form([
      { name: 'productId', label: 'Product', value: pid, full: true, options: avail.map(function (p) { return [p.id, p.name + ' (' + p.qty + ' in stock)']; }) },
      { name: 'employeeId', label: 'Employee', value: eid, full: true, options: state.employees.map(function (e) { return [e.id, e.name]; }) },
      { name: 'qty', label: 'Quantity', value: 1, type: 'number', min: 1, step: 1, inputmode: 'numeric' },
      { name: 'note', label: 'Note (optional)', area: true, full: true }
    ], function (d, err) { if (run(function () { return S.assign(state, d); }, 'Assigned. Stock reduced.', err)) closeDialog(); }, 'Assign', 'Assign to employee');
  }
  function viewAssignments(v) {
    v.appendChild(head('Assignments', 'Items handed to employees. Assigning reduces stock, returning adds it back.', h('button', { class: 'btn primary', type: 'button', onclick: function () { assignForm(); } }, 'New assignment')));
    v.appendChild(h('div', { class: 'seg', role: 'group', 'aria-label': 'Filter' }, [['active', 'Active'], ['returned', 'Returned'], ['all', 'All']].map(function (o) {
      return h('button', { type: 'button', 'aria-pressed': String(ui.asg === o[0]), onclick: function () { ui.asg = o[0]; render(); } }, o[1]);
    })));
    var list = state.assignments.filter(function (a) { return ui.asg === 'all' || (ui.asg === 'active') === !a.returnedAt; });
    if (!list.length) { v.appendChild(empty('No assignments here.')); return; }
    v.appendChild(h('div', { class: 'tbl-wrap' }, h('table', { class: 'tbl' }, h('thead', null, h('tr', null, ['Product', 'Employee', 'Qty', 'Assigned', 'State', ''].map(function (t) { return h('th', { scope: 'col' }, t); }))),
      h('tbody', null, list.map(function (a) {
        var p = prod(a.productId), e = emp(a.employeeId);
        return h('tr', null,
          h('td', { 'data-label': 'Product', class: 'main-cell' }, h('strong', null, p ? p.name : 'Deleted'), h('small', { class: 'mono' }, p ? p.sku : '')),
          h('td', { 'data-label': 'Employee' }, e ? e.name : 'Deleted'),
          h('td', { 'data-label': 'Qty', class: 'num' }, a.qty),
          h('td', { 'data-label': 'Assigned' }, day(a.date), a.note ? h('small', null, a.note) : null),
          h('td', { 'data-label': 'State' }, a.returnedAt ? h('span', { class: 'pill ok' }, 'Returned ' + day(a.returnedAt)) : h('span', { class: 'pill low' }, 'With employee')),
          h('td', { class: 'actions' }, e ? h('button', { class: 'btn sm', type: 'button', onclick: function () { printSlip(e); } }, 'Print slip') : null,
            a.returnedAt ? null : h('button', { class: 'btn sm primary', type: 'button', onclick: function () { run(function () { S.returnAssignment(state, a.id); }, 'Returned to stock'); } }, 'Return')));
      })))));
  }

  /* ---------- history ---------- */
  function viewMovements(v) {
    v.appendChild(head('History', 'Every stock change, newest first.'));
    v.appendChild(h('div', { class: 'toolbar' }, h('select', { 'aria-label': 'Type', onchange: function (e) { ui.mv = e.target.value; render(); } }, [['', 'All types'], ['in', 'Stock in'], ['out', 'Stock out'], ['adjust', 'Adjustments'], ['assign', 'Assigned'], ['return', 'Returned']].map(function (o) { return h('option', { value: o[0], selected: o[0] === ui.mv }, o[1]); }))));
    var list = state.movements.filter(function (m) { return !ui.mv || m.type === ui.mv; }).slice(0, 200);
    if (!list.length) { v.appendChild(empty('Nothing recorded.')); return; }
    v.appendChild(h('div', { class: 'tbl-wrap' }, h('table', { class: 'tbl' }, h('thead', null, h('tr', null, ['When', 'Product', 'Type', 'Change', 'Note'].map(function (t) { return h('th', { scope: 'col' }, t); }))),
      h('tbody', null, list.map(function (m) {
        var p = prod(m.productId);
        return h('tr', null, h('td', { 'data-label': 'When' }, dt(m.ts)), h('td', { 'data-label': 'Product', class: 'main-cell' }, p ? p.name : 'Deleted'), h('td', { 'data-label': 'Type' }, m.type), h('td', { 'data-label': 'Change', class: 'num' }, h('span', { class: 'delta ' + (m.delta >= 0 ? 'up' : 'down') }, (m.delta >= 0 ? '+' : '') + m.delta)), h('td', { 'data-label': 'Note' }, m.note));
      })))));
  }

  /* ---------- labels & printing ---------- */
  function labelEl(p, size) {
    return h('div', { class: 'label ' + size },
      h('div', { class: 'label-top' }, h('strong', null, p.name), h('span', { class: 'mono' }, p.sku + (p.location ? ' · ' + p.location : ''))),
      h('div', { class: 'label-codes' }, qrSvg(codeText(p)), barSvg(p, { height: 40, fontSize: 12, margin: 2, width: 1.6 })));
  }
  function printNow(node, cls) {
    var root = $('#print-root'); clear(root); root.className = cls || ''; root.appendChild(node);
    document.body.classList.add('printing');
    var done = function () { document.body.classList.remove('printing'); clear(root); window.removeEventListener('afterprint', done); };
    window.addEventListener('afterprint', done);
    setTimeout(function () { window.print(); }, 60);
  }
  function printLabels(list, size, copies) {
    if (!list.length) { toast('Select at least one product.', 'err'); return; }
    closeDialog();
    var sheet = h('div', { class: 'sheet' });
    list.forEach(function (p) { for (var i = 0; i < copies; i++) sheet.appendChild(labelEl(p, size)); });
    printNow(sheet, 'labels');
  }
  function printReport() {
    var list = filtered();
    var doc = h('div', { class: 'report' }, h('h1', null, 'Stock list'), h('p', null, new Date().toLocaleString() + ' · ' + list.length + ' products · value ' + money(S.stats(state).value)),
      h('table', null, h('thead', null, h('tr', null, ['SKU', 'Product', 'Location', 'Qty', 'Min', 'Price'].map(function (t) { return h('th', null, t); }))),
        h('tbody', null, list.map(function (p) { return h('tr', null, h('td', null, p.sku), h('td', null, p.name), h('td', null, p.location), h('td', null, p.qty), h('td', null, p.min), h('td', null, money(p.price))); }))));
    printNow(doc, 'doc');
  }
  function printSlip(e) {
    var hold = holdings(e.id);
    var doc = h('div', { class: 'report' }, h('h1', null, 'Equipment assignment slip'),
      h('p', null, h('strong', null, e.name), ' · ' + [e.role, e.department, e.badge].filter(Boolean).join(' · ')), h('p', null, 'Printed ' + new Date().toLocaleString()),
      hold.length ? h('table', null, h('thead', null, h('tr', null, ['SKU', 'Item', 'Qty', 'Assigned'].map(function (t) { return h('th', null, t); }))),
        h('tbody', null, hold.map(function (a) { var p = prod(a.productId); return h('tr', null, h('td', null, p ? p.sku : ''), h('td', null, p ? p.name : 'Deleted'), h('td', null, a.qty), h('td', null, day(a.date))); }))) : h('p', null, 'No items currently assigned.'),
      h('div', { class: 'sign' }, h('div', null, 'Employee signature'), h('div', null, 'Date')));
    printNow(doc, 'doc');
  }
  function viewLabels(v) {
    var sel = ui.lab;
    var allOn = state.products.length && state.products.every(function (p) { return sel[p.id]; });
    v.appendChild(head('Print labels', 'Pick products, choose a size, print. Each label has a QR code and a barcode.', h('button', { class: 'btn primary', type: 'button', onclick: function () { printLabels(state.products.filter(function (p) { return sel[p.id]; }), ui.labSize, ui.labCopies); } }, 'Print selected')));
    v.appendChild(h('div', { class: 'toolbar' },
      h('label', { class: 'inline-check' }, h('input', { type: 'checkbox', checked: allOn, onchange: function (e) { state.products.forEach(function (p) { sel[p.id] = e.target.checked; }); render(); } }), 'Select all'),
      h('select', { 'aria-label': 'Label size', onchange: function (e) { ui.labSize = e.target.value; render(); } }, [['sm', 'Small (50 x 30 mm)'], ['md', 'Medium (70 x 40 mm)'], ['lg', 'Large (100 x 60 mm)']].map(function (o) { return h('option', { value: o[0], selected: o[0] === ui.labSize }, o[1]); })),
      h('label', { class: 'inline-check' }, 'Copies', h('input', { type: 'number', min: 1, max: 50, value: ui.labCopies, 'aria-label': 'Copies', class: 'narrow', onchange: function (e) { var n = Math.max(1, Math.min(50, parseInt(e.target.value, 10) || 1)); ui.labCopies = n; e.target.value = n; } }))));
    if (!state.products.length) { v.appendChild(empty('Add products first.')); return; }
    v.appendChild(h('div', { class: 'label-grid' }, state.products.map(function (p) {
      return h('label', { class: 'pick' + (sel[p.id] ? ' on' : '') }, h('input', { type: 'checkbox', checked: !!sel[p.id], onchange: function (e) { sel[p.id] = e.target.checked; render(); } }), labelEl(p, ui.labSize));
    })));
  }

  /* ---------- scan ---------- */
  function viewScan(v) {
    v.appendChild(head('Scan', 'Scan a QR code or barcode with the camera, a USB scanner, or type the code.'));
    var result = h('div', { class: 'scan-result', 'aria-live': 'polite' }, h('p', { class: 'muted' }, 'Nothing scanned yet.'));
    var video = h('video', { playsinline: true, muted: true, 'aria-label': 'Camera preview' });
    var status = h('p', { class: 'muted' }, 'Camera is off.');
    var input = h('input', { type: 'text', 'data-keep': 'code', 'aria-label': 'Code', placeholder: 'Type or scan with a USB scanner, then Enter', autocomplete: 'off', maxlength: 64 });
    function show(code) {
      clear(result);
      var p = S.lookup(state, code);
      if (!p) { result.appendChild(h('div', { class: 'miss' }, h('strong', null, 'No product for this code'), h('p', { class: 'mono' }, String(code).slice(0, 64)), h('button', { class: 'btn sm primary', type: 'button', onclick: function () { productForm(); } }, 'Create a product'))); return; }
      result.appendChild(h('div', { class: 'hit' }, h('div', null, h('strong', null, p.name), h('p', { class: 'mono small' }, p.sku + (p.location ? ' · ' + p.location : ''))), badge(p), h('p', { class: 'big' }, p.qty + ' in stock'),
        h('div', { class: 'row-actions' },
          h('button', { class: 'btn sm', type: 'button', onclick: function () { run(function () { S.moveStock(state, p.id, 'in', 1, 'Scanned in'); }, '+1 ' + p.name); show(code); } }, '+1'),
          h('button', { class: 'btn sm', type: 'button', onclick: function () { run(function () { S.moveStock(state, p.id, 'out', 1, 'Scanned out'); }, '-1 ' + p.name); show(code); } }, '-1'),
          h('button', { class: 'btn sm', type: 'button', onclick: function () { assignForm(p.id); } }, 'Assign'),
          h('button', { class: 'btn sm', type: 'button', onclick: function () { codesDialog(p); } }, 'Codes'),
          h('button', { class: 'btn sm', type: 'button', onclick: function () { productForm(p); } }, 'Edit'))));
    }
    var stream = null, raf = 0, last = '', lastAt = 0, active = false;
    function stop() { active = false; cancelAnimationFrame(raf); if (stream) stream.getTracks().forEach(function (t) { t.stop(); }); stream = null; video.srcObject = null; status.textContent = 'Camera is off.'; startBtn.textContent = 'Start camera'; }
    ui.stopScan = stop;
    function found(code) { var n = Date.now(); if (code === last && n - lastAt < 2500) return; last = code; lastAt = n; if (navigator.vibrate) navigator.vibrate(40); show(code); }
    var startBtn = h('button', { class: 'btn primary', type: 'button', onclick: function () {
      if (active) { stop(); return; }
      if (!navigator.mediaDevices || !navigator.mediaDevices.getUserMedia) { status.textContent = 'This browser has no camera access (it needs HTTPS). Use the box below.'; return; }
      status.textContent = 'Asking for camera…';
      navigator.mediaDevices.getUserMedia({ video: { facingMode: { ideal: 'environment' } }, audio: false }).then(function (s) {
        stream = s; active = true; video.srcObject = s; video.play(); startBtn.textContent = 'Stop camera';
        var det = null;
        if ('BarcodeDetector' in window) { try { det = new BarcodeDetector({ formats: ['qr_code', 'code_128', 'ean_13', 'ean_8', 'upc_a', 'code_39'] }); } catch (e) { det = null; } }
        status.textContent = det ? 'Point at a QR code or barcode.' : 'Point at a QR code. (This browser only reads QR codes. Use a USB scanner or typing for barcodes.)';
        var cv = document.createElement('canvas'), cx = cv.getContext('2d', { willReadFrequently: true }), busy = false;
        (function tick() {
          if (!active) return;
          raf = requestAnimationFrame(tick);
          if (busy || video.readyState < 2) return;
          if (det) { busy = true; det.detect(video).then(function (r) { if (r.length) found(r[0].rawValue); }).catch(function () {}).then(function () { busy = false; }); }
          else {
            var w = video.videoWidth, hh = video.videoHeight; if (!w) return;
            var sc = Math.min(1, 640 / w); cv.width = Math.round(w * sc); cv.height = Math.round(hh * sc);
            cx.drawImage(video, 0, 0, cv.width, cv.height);
            var img = cx.getImageData(0, 0, cv.width, cv.height), r = jsQR(img.data, img.width, img.height);
            if (r && r.data) found(r.data);
          }
        })();
      }).catch(function (e) { active = false; status.textContent = e && e.name === 'NotAllowedError' ? 'Camera permission was denied. Use the box below instead.' : 'No camera available. Use the box below instead.'; });
    } }, 'Start camera');
    v.appendChild(h('div', { class: 'cols' },
      h('section', { class: 'panel' }, h('h2', null, 'Camera'), h('div', { class: 'viewfinder' }, video, h('div', { class: 'reticle', 'aria-hidden': 'true' })), status, startBtn),
      h('section', { class: 'panel' }, h('h2', null, 'Code lookup'),
        h('form', { class: 'lookup', onsubmit: function (e) { e.preventDefault(); var c = input.value.trim(); if (c) { show(c); input.select(); } } }, input, h('button', { class: 'btn', type: 'submit' }, 'Find')),
        result)));
  }

  /* ---------- backup ---------- */
  function wire() {
    dlg = $('#dlg');
    dlg.addEventListener('click', function (e) { if (e.target === dlg) closeDialog(); });
    $('#btn-backup').addEventListener('click', function () { downloadBlob(new Blob([JSON.stringify(state, null, 2)], { type: 'application/json' }), 'stockline-backup.json'); toast('Backup downloaded', 'ok'); });
    var fr = $('#file-restore');
    $('#btn-restore').addEventListener('click', function () { fr.value = ''; fr.click(); });
    fr.addEventListener('change', function () {
      var f = fr.files[0]; if (!f) return;
      if (f.size > 5e6) { toast('Backup file is too large.', 'err'); return; }
      var rd = new FileReader(); rd.onerror = function () { toast('Could not read the file.', 'err'); };
      rd.onload = function () {
        try { var n = S.normalize(JSON.parse(String(rd.result))); confirmBox('Restore backup', 'Replace all current data with this backup (' + n.products.length + ' products)?', 'Restore', function () { state = n; save(); render(); toast('Backup restored', 'ok'); }); }
        catch (e) { toast(e.name === 'ValidationError' ? e.message : 'This file is not a valid backup.', 'err'); }
      };
      rd.readAsText(f);
    });
    $('#btn-reset').addEventListener('click', function () { confirmBox('Reset demo data', 'Delete everything and reload the demo data?', 'Reset', function () { state = S.seed(); save(); ui.lab = {}; render(); toast('Demo data loaded', 'ok'); }); });
    window.addEventListener('hashchange', function () { render(); window.scrollTo(0, 0); $('#view').focus({ preventScroll: true }); });
  }

  buildNav(); load(); wire(); render();
  window.__stockline = { get state() { return state; } };
})();
